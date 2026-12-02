// Boosters after stage separation, in launch replays (plan.boosters from
// data/replay.js): each one either lands (droneship, back at the launch
// site, or in the sea) or, with no landing data, falls away and is removed.
//
// All positions are Earth-fixed (ECEF) meters, like the rest of the replay.
// Everything is modeled: real landing type, distance and outcome when
// Launch Library has them, a plausible path in between.
import {
  CallbackPositionProperty,
  CallbackProperty,
  Cartesian3,
  JulianDate,
  Matrix3,
  Quaternion,
  ReferenceFrame,
} from "cesium";
import { destination } from "../data/replay.js";
import { modelUrl } from "../data/models.js";
import { MODEL_AXIS_FIX, noseAlong } from "./modelAxes.js";
import { config } from "../config.js";

const GM = 3.986004418e14; // Earth's gravitational parameter, m^3/s^2
const bc = config.replay.booster;
// Booster models: pivot (center of mass) 15 m above the engine exits, and
// the deployed feet 1.2 m below them (models/lib/falcon9.py).
const PIVOT_ABOVE_FEET_M = 16.2;

// ---- Cubic Hermite curve ----
// Blends two end positions and two end velocities over T seconds, so the
// path leaves p0 moving at v0 and arrives at p1 moving at v1 (the same idea
// as the dots' interpolation in layers/objects.js). s = 0..1.
function hermite(p0, v0, p1, v1, T, s, position, velocity) {
  const s2 = s * s;
  const s3 = s2 * s;
  const h = [2 * s3 - 3 * s2 + 1, (s3 - 2 * s2 + s) * T, -2 * s3 + 3 * s2, (s3 - s2) * T];
  const d = [(6 * s2 - 6 * s) / T, 3 * s2 - 4 * s + 1, (-6 * s2 + 6 * s) / T, 3 * s2 - 2 * s]; // d/dt
  for (const axis of ["x", "y", "z"]) {
    position[axis] = h[0] * p0[axis] + h[1] * v0[axis] + h[2] * p1[axis] + h[3] * v1[axis];
    if (velocity) velocity[axis] = d[0] * p0[axis] + d[1] * v0[axis] + d[2] * p1[axis] + d[3] * v1[axis];
  }
}

// Unit vector partway (w = 0..1) from unit a to unit b along the great
// circle ("slerp"). For opposite vectors any path works; turn about `axis`.
function slerpDirection(a, b, w, axis, result) {
  const dot = Math.min(Math.max(Cartesian3.dot(a, b), -1), 1);
  if (dot < -0.9999) {
    const perp = Cartesian3.normalize(Cartesian3.cross(axis, a, new Cartesian3()), new Cartesian3());
    return Cartesian3.add(
      Cartesian3.multiplyByScalar(a, Math.cos(Math.PI * w), result),
      Cartesian3.multiplyByScalar(perp, Math.sin(Math.PI * w), perp),
      result,
    );
  }
  const omega = Math.acos(dot);
  if (omega < 1e-6) return Cartesian3.clone(b, result);
  const wa = Math.sin((1 - w) * omega) / Math.sin(omega);
  const wb = Math.sin(w * omega) / Math.sin(omega);
  return Cartesian3.add(Cartesian3.multiplyByScalar(a, wa, result), Cartesian3.multiplyByScalar(b, wb, new Cartesian3()), result);
}

const toCartesian = (latRad, lonRad, heightM) => Cartesian3.fromRadians(lonRad, latRad, heightM);
const ease = (p) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(Math.max(p, 0), 1)); // smooth 0 -> 1

// plan: from data/replay.js; separation: the stack's { position, velocity }
// at plan.separationSec; pixelSize(position): the models' minimum on-screen
// size (grows as the camera gets closer, see layers/replay.js). Returns the
// entities to add and what the camera needs to follow the booster.
export function createBoosters(plan, separation, { pixelSize = () => config.replay.minimumPixelSize } = {}) {
  const up0 = Cartesian3.normalize(separation.position, new Cartesian3());
  // Horizontal axis perpendicular to the flight direction (for the flip, and
  // to spread Falcon Heavy's side boosters apart).
  const sideAxis = Cartesian3.normalize(Cartesian3.cross(separation.velocity, up0, new Cartesian3()), new Cartesian3());
  const sepMs = plan.t0 + plan.separationSec * 1000;
  const secondsAfterSeparation = (time) => (JulianDate.toDate(time).getTime() - sepMs) / 1000;

  let sideCount = 0;
  const boosters = plan.boosters.map((planned) => {
    // Side boosters start a little to each side of the core.
    const offset = planned.side ? (sideCount++ % 2 === 0 ? 1 : -1) * bc.sideSpreadM : 0;
    const p0 = Cartesian3.add(separation.position, Cartesian3.multiplyByScalar(sideAxis, offset, new Cartesian3()), new Cartesian3());
    const v0 = Cartesian3.clone(separation.velocity);
    return planned.landing ? landingBooster(planned.landing, p0, v0, offset) : expendedBooster(p0, v0);
  });

  // ---- Landing ----
  // Two curves: from separation to the start of the landing burn (4 km above
  // the landing point, falling at ~280 m/s), then the landing burn itself,
  // slowing to 0 at touchdown. Coming back to the launch site, the first
  // curve carries on downrange, turns and heads back (the boostback burn's
  // effect); to a droneship, it arcs up and down along the flight path.
  function landingBooster(landing, p0, v0, offset) {
    const surface = landingPoint(landing, offset); // deck or ground
    const up = Cartesian3.normalize(surface, new Cartesian3());
    // The model's pivot is its center of mass, ~16 m above its feet, so the
    // path ends that far above the surface (feet on the deck, not sunk in).
    const point = Cartesian3.add(surface, Cartesian3.multiplyByScalar(up, PIVOT_ABOVE_FEET_M, new Cartesian3()), new Cartesian3());
    const burnStart = Cartesian3.add(point, Cartesian3.multiplyByScalar(up, bc.landingBurnHeightM, new Cartesian3()), new Cartesian3());
    const burnVelocity = Cartesian3.multiplyByScalar(up, -bc.landingBurnSpeedMs, new Cartesian3());
    const zero = new Cartesian3();
    const landAfterSep = landing.sec - plan.separationSec;
    const burnAfterSep = landAfterSep - bc.landingBurnSec;
    const scratchVel = new Cartesian3();

    // Position (and velocity) at t seconds after separation.
    function stateAt(t, position, velocity) {
      if (t < burnAfterSep) {
        hermite(p0, v0, burnStart, burnVelocity, burnAfterSep, t / burnAfterSep, position, velocity);
      } else if (t < landAfterSep) {
        hermite(burnStart, burnVelocity, point, zero, bc.landingBurnSec, (t - burnAfterSep) / bc.landingBurnSec, position, velocity);
      } else {
        Cartesian3.clone(point, position);
        if (velocity) Cartesian3.clone(zero, velocity);
      }
      return position;
    }

    const visible = (t) => t >= 0 && (landing.success || t < landAfterSep); // a failed landing ends at the surface
    const position = new CallbackPositionProperty((time, result) => {
      const t = secondsAfterSeparation(time);
      return visible(t) ? stateAt(t, result ?? new Cartesian3()) : undefined;
    }, false, ReferenceFrame.FIXED);

    // Nose along the separation velocity, flip engines-first, then point the
    // engines along the motion (so it's upright, engines down, as it lands).
    const v0Unit = Cartesian3.normalize(v0, new Cartesian3());
    const scratchPos = new Cartesian3();
    const scratchDir = new Cartesian3();
    const orientation = new CallbackProperty((time, result) => {
      const t = secondsAfterSeparation(time);
      if (!visible(t)) return undefined;
      const here = stateAt(t, scratchPos, scratchVel);
      if (t >= landAfterSep) return noseAlong(here, here, result ?? new Quaternion()); // standing up
      const retro = Cartesian3.negate(Cartesian3.normalize(scratchVel, scratchDir), scratchDir);
      const w = ease((t - bc.flipStartSec) / bc.flipSec);
      const nose = slerpDirection(v0Unit, retro, w, sideAxis, new Cartesian3());
      return noseAlong(here, nose, result ?? new Quaternion());
    }, false);

    // Legs and grid fins out for the last seconds (and once landed).
    const legsOut = (time) => secondsAfterSeparation(time) >= landAfterSep - bc.legsSec;
    const entities = [
      { position, orientation, model: boosterModel("falcon9_s1", (time) => !legsOut(time), position) },
      { position, orientation, model: boosterModel("falcon9_s1_landing", legsOut, position) },
    ];
    if (landing.onShip) entities.push(droneship(surface, plan.bearing));

    // Camera target: the booster (or where it came down), once separated.
    const follow = (time, result) => {
      const t = secondsAfterSeparation(time);
      return t >= 0 ? stateAt(t, result ?? new Cartesian3()) : undefined;
    };
    return { entities, follow, side: offset !== 0 };
  }

  // Where it lands: back at the launch site (a landing zone near the pad),
  // or downrange along the flight direction at the reported distance.
  function landingPoint(landing, offset) {
    const sideKm = offset === 0 ? 0 : Math.sign(offset) * bc.sideLandingSpreadKm;
    let base;
    if (landing.toSite) {
      // For these, Launch Library's "downrange distance" is the landing
      // zone's distance from the pad (0.4 km at Vandenberg's LZ-4, ~15 km
      // at the Cape's LZ-1/2). Direction unknown: placed behind the pad.
      const zoneKm = landing.downrangeKm > 0 && landing.downrangeKm < 50 ? landing.downrangeKm : bc.landingZoneKm;
      base = destination(plan.padLat, plan.padLon, plan.bearing + Math.PI, zoneKm);
    } else {
      base = destination(plan.padLat, plan.padLon, plan.bearing, landing.downrangeKm);
    }
    if (sideKm) base = destination(base.lat, base.lon, plan.bearing + Math.PI / 2, sideKm);
    return toCartesian(base.lat, base.lon, 0);
  }

  // ---- Expended (no landing data): ballistic fall, removed after a while ----
  // p(t) = p0 + v0 t + ½ g t², g fixed at its value at separation (fine for
  // a couple of minutes). It flips end over end as it goes.
  function expendedBooster(p0, v0) {
    const r = Cartesian3.magnitude(p0);
    const g = Cartesian3.multiplyByScalar(p0, -GM / (r * r * r), new Cartesian3());
    const scratch = new Cartesian3();
    const visible = (t) => t >= 0 && t <= bc.visibleSec;
    const at = (t, result) => {
      result = Cartesian3.clone(p0, result);
      Cartesian3.add(result, Cartesian3.multiplyByScalar(v0, t, scratch), result);
      return Cartesian3.add(result, Cartesian3.multiplyByScalar(g, 0.5 * t * t, scratch), result);
    };
    const position = new CallbackPositionProperty((time, result) => {
      const t = secondsAfterSeparation(time);
      return visible(t) ? at(t, result ?? new Cartesian3()) : undefined;
    }, false, ReferenceFrame.FIXED);
    const v0Unit = Cartesian3.normalize(v0, new Cartesian3());
    const backwards = Cartesian3.negate(v0Unit, new Cartesian3());
    const scratchPos = new Cartesian3();
    const orientation = new CallbackProperty((time, result) => {
      const t = secondsAfterSeparation(time);
      if (!visible(t)) return undefined;
      const nose = slerpDirection(v0Unit, backwards, ease((t - bc.flipStartSec) / bc.flipSec), sideAxis, new Cartesian3());
      return noseAlong(at(t, scratchPos), nose, result ?? new Quaternion());
    }, false);
    return { entities: [{ position, orientation, model: boosterModel("falcon9_s1", () => true, position) }], follow: null, side: false };
  }

  function boosterModel(id, show, position) {
    return {
      uri: modelUrl(id),
      minimumPixelSize: pixelSize(position),
      maximumScale: config.models.maximumScale,
      show: new CallbackProperty(show, false),
    };
  }

  const followed = boosters.find((b) => b.follow && !b.side) ?? boosters.find((b) => b.follow);
  return {
    entities: boosters.flatMap((b) => b.entities),
    hasLanding: Boolean(followed),
    // Camera target when following the booster (undefined before separation).
    followPosition: followed ? followed.follow : () => undefined,
  };
}

// The droneship, waiting at the landing point, its long side along the
// flight direction. Orientation: model X along the bearing, Z up (plus the
// usual glTF axis fix, see modelAxes.js).
function droneship(point, bearing) {
  const up = Cartesian3.normalize(point, new Cartesian3());
  const east = Cartesian3.normalize(Cartesian3.cross(Cartesian3.UNIT_Z, up, new Cartesian3()), new Cartesian3());
  const north = Cartesian3.cross(up, east, new Cartesian3());
  const forward = Cartesian3.add(
    Cartesian3.multiplyByScalar(north, Math.cos(bearing), new Cartesian3()),
    Cartesian3.multiplyByScalar(east, Math.sin(bearing), new Cartesian3()),
    new Cartesian3(),
  );
  const left = Cartesian3.cross(up, forward, new Cartesian3());
  const rotation = new Matrix3(
    forward.x, left.x, up.x,
    forward.y, left.y, up.y,
    forward.z, left.z, up.z,
  );
  const orientation = Quaternion.multiply(Quaternion.fromRotationMatrix(rotation), MODEL_AXIS_FIX, new Quaternion());
  return { position: point, orientation, model: { uri: modelUrl("droneship"), maximumScale: config.models.maximumScale } };
}
