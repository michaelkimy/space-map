// Launch replay on the globe: the rocket, its flight path, and a camera
// anchor. Positions come from data/replay.js for the clock's time.
//
// - Full Falcon 9 until stage separation, then the second stage (models
//   swap via their `show` property, evaluated every frame), and the
//   booster(s) as their own entities (layers/boosters.js): landing on a
//   droneship or back at the launch site, or falling away.
// - The camera follows an invisible "anchor" entity at the same position,
//   so switching models doesn't make the camera jump.
// - Payload release (modeled time, just after reaching orbit): the payloads
//   drift off the stage's nose at real-world speeds, the stage backs away,
//   and the camera eases in so the drift is visible.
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
import { positionAt, phaseAt } from "../data/replay.js";
import { modelUrl } from "../data/models.js";
import { attitude, noseAlong } from "./modelAxes.js";
import { createBoosters } from "./boosters.js";
import { zoomedPixelSize } from "./spacecraftModel.js";
import { config } from "../config.js";

function readColor(token) {
  const css = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return Color.fromCssColorString(css) ?? Color.WHITE;
}

const toCartesian = (p, result) => Cartesian3.fromRadians(p.lonRad, p.latRad, p.hKm * 1000, undefined, result);

export function createReplayLayer(viewer) {
  const pathColor = readColor("--color-replay-path");
  let plan = null;
  const entities = [];

  // State at a clock time: position, velocity (m/s), phase.
  // Many entities ask for the same time in one frame (the stage, the
  // camera anchor, up to 30 payloads), so the last answer is remembered.
  const scratchA = new Cartesian3();
  const scratchB = new Cartesian3();
  let cached = { ms: NaN, state: null };
  function stateAt(time) {
    if (!plan) return null;
    const ms = JulianDate.toDate(time).getTime();
    if (ms === cached.ms) return cached.state;
    cached = { ms, state: computeState(ms) };
    return cached.state;
  }
  function computeState(ms) {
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
  const stageSeparated = (time) => plan && (JulianDate.toDate(time).getTime() - plan.t0) / 1000 >= plan.separationSec;

  // Boosters after separation: layers/boosters.js (landings, or a fall).
  let boosters = null;
  let follow = "stage"; // camera target: "stage" (then the payloads) or "booster"
  const scratchHere = new Cartesian3();

  // ---- Payload release ----
  // Offsets are kept in the stage's local frame (forward = direction of
  // travel, side, up) and turned into globe coordinates each frame, so the
  // little group keeps its shape as it travels around the orbit.
  const rc = config.replay.release;
  let release = null; // { ms, payloads: [{ start: [f, s, u], vel: [f, s, u] }] }
  let anchor = null;

  function setUpRelease(payloadModels) {
    release = {
      ms: plan.t0 + plan.releaseSec * 1000,
      payloads: payloadModels.map((modelId, k) => {
        // Fan out: the golden angle (137.5°) spreads directions evenly
        // around the stack without any two lining up.
        const angle = k * 2.39996;
        return {
          modelId,
          start: [rc.noseOffsetM + k * rc.spacingM, 0, 0],
          vel: [rc.driftMs * (1 + 0.04 * k), Math.cos(angle) * rc.spreadMs, Math.sin(angle) * rc.spreadMs * 0.5],
        };
      }),
    };
  }

  function secondsSinceRelease(time) {
    if (!release) return null;
    const dt = (JulianDate.toDate(time).getTime() - release.ms) / 1000;
    return dt >= 0 ? dt : null;
  }

  // Stage position + an offset given in the local frame.
  const frame = { forward: new Cartesian3(), side: new Cartesian3(), up: new Cartesian3() };
  const scratchO = new Cartesian3();
  function offsetFromStage(state, f, sd, u, result) {
    Cartesian3.normalize(state.position, frame.up);
    Cartesian3.normalize(state.velocity, frame.forward);
    Cartesian3.normalize(Cartesian3.cross(frame.forward, frame.up, frame.side), frame.side);
    result = Cartesian3.clone(state.position, result);
    Cartesian3.add(result, Cartesian3.multiplyByScalar(frame.forward, f, scratchO), result);
    Cartesian3.add(result, Cartesian3.multiplyByScalar(frame.side, sd, scratchO), result);
    return Cartesian3.add(result, Cartesian3.multiplyByScalar(frame.up, u, scratchO), result);
  }

  function payloadPositionAt(k, time, result) {
    const dt = secondsSinceRelease(time);
    if (dt === null) return undefined; // still on the stage (inside the fairing): not drawn
    const state = stateAt(time);
    if (!state) return undefined;
    const { start, vel } = release.payloads[k];
    return offsetFromStage(state, start[0] + vel[0] * dt, start[1] + vel[1] * dt, start[2] + vel[2] * dt, result);
  }

  // The second stage: on the flight path until release, then backing away.
  const stagePosition = new CallbackPositionProperty((time, result) => {
    const state = stateAt(time);
    if (!state) return undefined;
    const dt = secondsSinceRelease(time);
    if (dt === null) return Cartesian3.clone(state.position, result);
    return offsetFromStage(state, -rc.stageBackMs * dt, 0, 0, result);
  }, false, ReferenceFrame.FIXED);

  // Camera anchor: the booster when following it (once separated);
  // otherwise the stage until release, then the first payload.
  const anchorPosition = new CallbackPositionProperty((time, result) => {
    if (follow === "booster" && boosters?.hasLanding) {
      const here = boosters.followPosition(time, result);
      if (here) return here;
    }
    if (secondsSinceRelease(time) !== null && release.payloads.length) return payloadPositionAt(0, time, result);
    const state = stateAt(time);
    return state ? Cartesian3.clone(state.position, result) : undefined;
  }, false, ReferenceFrame.FIXED);

  // At release, ease the camera in (from ~20 km to cameraRangeM) so the
  // slow drift is visible. Runs again if you go back before the release.
  let eased = false;
  let cameraMove = 0; // bumped by each new camera move; a running ease-in stops when it changes
  viewer.scene.preRender.addEventListener(() => {
    if (!release || !anchor || viewer.trackedEntity !== anchor || follow !== "stage") return;
    if (secondsSinceRelease(viewer.clock.currentTime) === null) {
      eased = false;
      return;
    }
    if (eased) return;
    eased = true;
    easeCameraIn();
  });

  // Put the camera at its usual offset from the anchor: the follow-camera
  // offset (~20 km) before release, close in (cameraRangeM) after. Called
  // after time jumps (timeline clicks, scrubbing): Cesium's tracking keeps
  // the camera's old offset, which can leave it aimed away from the rocket.
  function aimCamera() {
    if (!anchor || viewer.trackedEntity !== anchor) return;
    // A camera flight still running (e.g. the fly-to when a pad or launch
    // was picked a moment ago) would finish after this and leave the camera
    // parked far away, so stop it first.
    viewer.camera.cancelFlight();
    cameraMove++; // stops an ease-in that's still running
    const here = anchor.position.getValue(viewer.clock.currentTime);
    if (!here) return;
    const released = secondsSinceRelease(viewer.clock.currentTime) !== null;
    const offset = new Cartesian3(...config.replay.cameraOffsetM);
    const range = follow === "booster" ? config.replay.booster.cameraRangeM : released ? rc.cameraRangeM : null;
    if (range) Cartesian3.multiplyByScalar(Cartesian3.normalize(offset, offset), range, offset);
    viewer.camera.lookAt(here, offset);
    eased = released; // already close: no ease-in needed
  }

  // Glide the camera from wherever it is to cameraRangeM from the payloads,
  // in the same direction as the follow camera's usual offset (behind, to
  // one side, a little above). Positions are set explicitly with lookAt
  // (offset in the anchor's local east-north-up frame) rather than by
  // zooming along the current view direction, so it also works when the
  // camera wasn't aimed at the rocket (e.g. after scrubbing the time bar).
  // Cesium's tracking keeps that offset afterwards.
  function easeCameraIn() {
    const target = anchor.position.getValue(viewer.clock.currentTime);
    if (!target) return;
    const from = viewer.camera.position.clone(); // local offset (camera is tracking the anchor)
    const direction = Cartesian3.normalize(new Cartesian3(...config.replay.cameraOffsetM), new Cartesian3());
    const to = Cartesian3.multiplyByScalar(direction, rc.cameraRangeM, new Cartesian3());
    if (Cartesian3.magnitude(from) <= rc.cameraRangeM) return; // already close (you zoomed in)
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const durationMs = reduceMotion ? 0 : rc.cameraEaseSec * 1000;
    const startedAt = performance.now();
    const offset = new Cartesian3();
    const move = ++cameraMove;
    // requestAnimationFrame: run step() before each screen refresh until done.
    function step(now) {
      if (viewer.trackedEntity !== anchor || move !== cameraMove) return; // replay ended, or a newer camera move
      const p = durationMs ? Math.min((now - startedAt) / durationMs, 1) : 1;
      const t = 0.5 - 0.5 * Math.cos(Math.PI * p); // smooth start and stop
      Cartesian3.lerp(from, to, t, offset);
      const here = anchor.position.getValue(viewer.clock.currentTime);
      if (here) viewer.camera.lookAt(here, offset);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function clear() {
    for (const entity of entities) viewer.entities.remove(entity);
    entities.length = 0;
    plan = null;
    boosters = null;
    follow = "stage";
    release = null;
    anchor = null;
    cached = { ms: NaN, state: null };
  }

  return {
    stateAt,
    aimCamera,
    hasLanding: () => Boolean(boosters?.hasLanding),
    // Camera target: "stage" or "booster" (from the card's Follow toggle).
    setFollow(target) {
      follow = target;
      aimCamera();
    },
    // payloadModels: model ids released at the end (empty: nothing released).
    start(newPlan, { payloadModels = [] } = {}) {
      clear();
      plan = newPlan;
      setUpRelease(payloadModels);
      // Rockets: big on screen at the follow distance (~20 km), and bigger
      // still as you scroll in (layers/spacecraftModel.js zoomedPixelSize).
      const followDistanceM = Cartesian3.magnitude(new Cartesian3(...config.replay.cameraOffsetM));
      const rocketSize = (where) => zoomedPixelSize(viewer, where, {
        basePx: config.replay.minimumPixelSize,
        refDistanceM: followDistanceM,
        maxPx: config.replay.maxPixelSize,
      });
      const model = (id, visibleAfterSeparation) => ({
        uri: modelUrl(id),
        minimumPixelSize: rocketSize(visibleAfterSeparation ? stagePosition : position),
        maximumScale: config.models.maximumScale,
        show: new CallbackProperty((time) => stageSeparated(time) === visibleAfterSeparation, false),
      });
      entities.push(viewer.entities.add({ position, orientation, model: model("falcon9", false) }));
      entities.push(viewer.entities.add({ position: stagePosition, orientation, model: model("falcon9_s2", true) }));
      const separation = stateAt(JulianDate.fromDate(new Date(plan.t0 + plan.separationSec * 1000)));
      if (separation) {
        boosters = createBoosters(plan, separation, { pixelSize: rocketSize });
        for (const entity of boosters.entities) entities.push(viewer.entities.add(entity));
      }

      // Flight path: ascent plus a few minutes of orbit, sampled every 5 s.
      const positions = [];
      for (let t = 0; t <= plan.tEnd + config.replay.pathOrbitSec; t += 5) {
        const p = positionAt(plan, plan.t0 + t * 1000);
        if (p) positions.push(toCartesian(p));
      }
      entities.push(viewer.entities.add({
        polyline: { positions, width: 2, material: pathColor.withAlpha(0.8), arcType: ArcType.NONE },
      }));

      // Payloads: hidden until release (their position is undefined before).
      release.payloads.forEach((payload, k) => {
        entities.push(viewer.entities.add({
          position: new CallbackPositionProperty((time, result) => payloadPositionAt(k, time, result), false, ReferenceFrame.FIXED),
          orientation: new CallbackProperty((time, result) => {
            const here = payloadPositionAt(k, time, scratchHere);
            const state = stateAt(time);
            return here && state ? attitude(here, state.velocity, "satellite", result ?? new Quaternion()) : undefined;
          }, false),
          model: { uri: modelUrl(payload.modelId), minimumPixelSize: rc.minimumPixelSize, maximumScale: config.models.maximumScale },
        }));
      });

      // Camera anchor: invisible, followed by the camera.
      anchor = viewer.entities.add({ position: anchorPosition, point: { pixelSize: 1, color: Color.TRANSPARENT } });
      anchor.viewFrom = new Cartesian3(...config.replay.cameraOffsetM);
      entities.push(anchor);
      viewer.trackedEntity = anchor;
      // Tracking alone can keep the camera where it was (e.g. 2,500 km up
      // after flying to the pad) instead of anchor.viewFrom, so place it.
      aimCamera();
    },
    stop() {
      if (viewer.trackedEntity && entities.includes(viewer.trackedEntity)) viewer.trackedEntity = undefined;
      clear();
    },
    isActive: () => plan !== null,
  };
}
