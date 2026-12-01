// Launch replay on the globe: the rocket, its flight path, and a camera
// anchor. Positions come from data/replay.js for the clock's time.
//
// - Full Falcon 9 until stage separation, then the second stage (models
//   swap via their `show` property, evaluated every frame), and the
//   booster as its own entity, falling away on a ballistic path.
// - The camera follows an invisible "anchor" entity at the same position,
//   so switching models doesn't make the camera jump.
// - The path line covers the ascent and the first minutes in orbit.
import {
  ArcType,
  CallbackPositionProperty,
  CallbackProperty,
  Cartesian3,
  Color,
  JulianDate,
  Quaternion,
  ReferenceFrame,
} from "cesium";
import { positionAt, phaseAt, replayTiming } from "../data/replay.js";
import { modelUrl } from "../data/models.js";
import { noseAlong } from "./modelAxes.js";
import { config } from "../config.js";

function readColor(token) {
  const css = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return Color.fromCssColorString(css) ?? Color.WHITE;
}

const GM = 3.986004418e14; // Earth's gravitational parameter, m^3/s^2

const toCartesian = (p, result) => Cartesian3.fromRadians(p.lonRad, p.latRad, p.hKm * 1000, undefined, result);

export function createReplayLayer(viewer) {
  const pathColor = readColor("--color-replay-path");
  let plan = null;
  const entities = [];

  // State at a clock time: position, velocity (m/s), phase.
  const scratchA = new Cartesian3();
  const scratchB = new Cartesian3();
  function stateAt(time) {
    if (!plan) return null;
    const ms = JulianDate.toDate(time).getTime();
    const here = positionAt(plan, ms);
    if (!here) return null;
    const position = toCartesian(here, new Cartesian3());
    // Velocity by central difference over one second.
    const before = toCartesian(positionAt(plan, ms - 500) ?? here, scratchA);
    const after = toCartesian(positionAt(plan, ms + 500) ?? here, scratchB);
    const velocity = Cartesian3.subtract(after, before, new Cartesian3());
    return { position, velocity, altitudeKm: here.hKm, speedKms: Cartesian3.magnitude(velocity) / 1000, phase: phaseAt(plan, ms) };
  }

  const position = new CallbackPositionProperty((time, result) => {
    const state = stateAt(time);
    return state ? Cartesian3.clone(state.position, result) : undefined;
  }, false, ReferenceFrame.FIXED);
  const orientation = new CallbackProperty((time, result) => {
    const state = stateAt(time);
    if (!state) return undefined;
    // Before liftoff (no motion yet), point straight up.
    const direction = Cartesian3.magnitude(state.velocity) > 1 ? state.velocity : state.position;
    return noseAlong(state.position, direction, result ?? new Quaternion());
  }, false);
  const stageSeparated = (time) => plan && (JulianDate.toDate(time).getTime() - plan.t0) / 1000 >= replayTiming.stageSeparationSec;

  // ---- Booster after separation ----
  // Ballistic: it keeps the stack's position and velocity at separation,
  // and from then on only gravity acts on it (no engines, no air: at ~85 km
  // there's almost none). p(t) = p0 + v0 t + ½ g t², with g fixed at its
  // value at separation, which is close enough for a couple of minutes.
  // (Earth-fixed frame, ignoring Earth's rotation effects: a few hundred
  // meters over this time, invisible at replay scale.) Meanwhile the second
  // stage keeps accelerating on the modeled ascent, so the two drift apart.
  let booster = null; // { sepMs, p0, v0, g, side }
  const boosterConfig = config.replay.booster;

  function startBooster() {
    const sepMs = plan.t0 + replayTiming.stageSeparationSec * 1000;
    const state = stateAt(JulianDate.fromDate(new Date(sepMs)));
    if (!state) return;
    const p0 = state.position;
    const r = Cartesian3.magnitude(p0);
    const g = Cartesian3.multiplyByScalar(p0, -GM / (r * r * r), new Cartesian3()); // toward Earth's center
    // Axis for the flip: horizontal, perpendicular to the flight direction.
    const side = Cartesian3.normalize(Cartesian3.cross(state.velocity, p0, new Cartesian3()), new Cartesian3());
    booster = { sepMs, p0, v0: state.velocity, g, side };
  }

  function boosterSecondsAt(time) {
    if (!booster) return null;
    const dt = (JulianDate.toDate(time).getTime() - booster.sepMs) / 1000;
    return dt >= 0 && dt <= boosterConfig.visibleSec ? dt : null;
  }

  const scratchV = new Cartesian3();
  const boosterPosition = new CallbackPositionProperty((time, result) => {
    const dt = boosterSecondsAt(time);
    if (dt === null) return undefined; // not separated yet, or long gone: not drawn
    result = Cartesian3.clone(booster.p0, result);
    Cartesian3.add(result, Cartesian3.multiplyByScalar(booster.v0, dt, scratchV), result);
    return Cartesian3.add(result, Cartesian3.multiplyByScalar(booster.g, 0.5 * dt * dt, scratchV), result);
  }, false, ReferenceFrame.FIXED);

  // Nose along the separation velocity, then a 180° flip (engines first)
  // about the side axis: direction = v cos θ + (side × v) sin θ.
  const scratchDir = new Cartesian3();
  const scratchPerp = new Cartesian3();
  const scratchHere = new Cartesian3();
  const boosterOrientation = new CallbackProperty((time, result) => {
    const dt = boosterSecondsAt(time);
    if (dt === null) return undefined;
    const progress = Math.min(Math.max((dt - boosterConfig.flipStartSec) / boosterConfig.flipSec, 0), 1);
    const theta = Math.PI * (0.5 - 0.5 * Math.cos(Math.PI * progress)); // eases in and out
    const v = Cartesian3.normalize(booster.v0, scratchDir);
    const perp = Cartesian3.cross(booster.side, v, scratchPerp);
    Cartesian3.multiplyByScalar(v, Math.cos(theta), v);
    Cartesian3.add(v, Cartesian3.multiplyByScalar(perp, Math.sin(theta), perp), v);
    const here = boosterPosition.getValue(time, scratchHere);
    return noseAlong(here, v, result ?? new Quaternion());
  }, false);

  function clear() {
    for (const entity of entities) viewer.entities.remove(entity);
    entities.length = 0;
    plan = null;
    booster = null;
  }

  return {
    stateAt,
    start(newPlan) {
      clear();
      plan = newPlan;
      const model = (id, visibleAfterSeparation) => ({
        uri: modelUrl(id),
        minimumPixelSize: config.replay.minimumPixelSize,
        maximumScale: config.models.maximumScale,
        show: new CallbackProperty((time) => stageSeparated(time) === visibleAfterSeparation, false),
      });
      entities.push(viewer.entities.add({ position, orientation, model: model("falcon9", false) }));
      entities.push(viewer.entities.add({ position, orientation, model: model("falcon9_s2", true) }));
      startBooster();
      entities.push(viewer.entities.add({
        position: boosterPosition,
        orientation: boosterOrientation,
        model: { uri: modelUrl("falcon9_s1"), minimumPixelSize: config.replay.minimumPixelSize, maximumScale: config.models.maximumScale },
      }));

      // Flight path: ascent plus a few minutes of orbit, sampled every 5 s.
      const positions = [];
      for (let t = 0; t <= plan.tEnd + config.replay.pathOrbitSec; t += 5) {
        const p = positionAt(plan, plan.t0 + t * 1000);
        if (p) positions.push(toCartesian(p));
      }
      entities.push(viewer.entities.add({
        polyline: { positions, width: 2, material: pathColor.withAlpha(0.8), arcType: ArcType.NONE },
      }));

      // Camera anchor: invisible, followed by the camera.
      const anchor = viewer.entities.add({ position, point: { pixelSize: 1, color: Color.TRANSPARENT } });
      anchor.viewFrom = new Cartesian3(...config.replay.cameraOffsetM);
      entities.push(anchor);
      viewer.trackedEntity = anchor;
    },
    stop() {
      if (viewer.trackedEntity && entities.includes(viewer.trackedEntity)) viewer.trackedEntity = undefined;
      clear();
    },
    isActive: () => plan !== null,
  };
}
