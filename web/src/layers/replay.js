// Launch replay on the globe: the rocket, its flight path, and a camera
// anchor. Positions come from data/replay.js for the clock's time.
//
// - Full Falcon 9 until stage separation, then the second stage (models
//   swap via their `show` property, evaluated every frame).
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

  function clear() {
    for (const entity of entities) viewer.entities.remove(entity);
    entities.length = 0;
    plan = null;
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
