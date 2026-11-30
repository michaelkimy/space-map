// What every 3D spacecraft model on the globe needs, in one place:
// - a per-frame SGP4 state (computed once per clock time, shared below)
// - position and orientation properties (layers/modelAxes.js)
// - lighting that dims in Earth's shadow (state.sunlit)
//
// Used by the selected object (layers/selectedObject.js) and by the models
// shown for objects near the camera (layers/nearbyModels.js).
import {
  CallbackPositionProperty,
  CallbackProperty,
  Cartesian2,
  Cartesian3,
  Color,
  JulianDate,
  Quaternion,
  ReferenceFrame,
} from "cesium";
import { stateAt } from "../data/orbitMath.js";
import { attitude, tumble } from "./modelAxes.js";
import { config } from "../config.js";

// Returns stateFor(time): SGP4 state for the current satrec, cached per time.
// getSatrec() is read each time, so the object can change (selection).
export function createStateCache(getSatrec) {
  let cachedTime = new JulianDate(0, 0);
  let cachedSatrec = null;
  let cachedState = null;
  return function stateFor(time) {
    const satrec = getSatrec();
    if (satrec !== cachedSatrec || !JulianDate.equals(time, cachedTime)) {
      cachedSatrec = satrec;
      JulianDate.clone(time, cachedTime);
      cachedState = satrec ? stateAt(satrec, JulianDate.toDate(time)) : null;
    }
    return cachedState;
  };
}

// Entity properties for a spacecraft, from stateFor (above), its kind
// ("satellite", "rocket_body", or "debris"; read each frame), and a seed
// (its catalog number) that sets how debris tumbles.
export function spacecraftProperties(stateFor, getKind, getSeed = () => 0) {
  const scratchPosition = new Cartesian3();
  const scratchVelocity = new Cartesian3();
  const { sunIntensity, eclipseFloor } = config.models;

  const brightness = (time) => {
    const state = stateFor(time);
    return eclipseFloor + (1 - eclipseFloor) * (state ? state.sunlit : 1);
  };

  return {
    position: new CallbackPositionProperty(
      (time, result) => {
        const state = stateFor(time);
        if (!state) return undefined;
        const { x, y, z } = state.ecfKm;
        return Cartesian3.fromElements(x * 1000, y * 1000, z * 1000, result);
      },
      false, // changes with time
      ReferenceFrame.FIXED,
    ),
    orientation: new CallbackProperty((time, result) => {
      const state = stateFor(time);
      if (!state) return undefined;
      if (getKind() === "debris") return tumble(getSeed(), JulianDate.toDate(time).getTime(), result ?? new Quaternion());
      const p = state.ecfKm;
      const v = state.velocityEcfKms;
      return attitude(
        Cartesian3.fromElements(p.x, p.y, p.z, scratchPosition),
        Cartesian3.fromElements(v.x, v.y, v.z, scratchVelocity),
        getKind(),
        result ?? new Quaternion(),
      );
    }, false),
    // Direct sunlight on the model, and its ambient fill, both dimmed in
    // Earth's shadow (a small floor = sunlight reflected off Earth).
    // Note: for entity models Cesium expects lightColor as a Color (red,
    // green, blue), not a Cartesian3; values above 1 make it brighter.
    lightColor: new CallbackProperty((time, result) => {
      const level = brightness(time) * sunIntensity;
      const color = result instanceof Color ? result : new Color();
      color.red = color.green = color.blue = level;
      color.alpha = 1;
      return color;
    }, false),
    imageBasedLightingFactor: new CallbackProperty((time, result) => {
      const level = brightness(time);
      return Cartesian2.fromElements(level, level, result);
    }, false),
  };
}

// How a model is pointed: rocket stages nose-forward, debris and unknown
// objects tumble, everything else like a satellite (facing Earth).
export function kindOf(objectType) {
  if (objectType === "ROCKET BODY") return "rocket_body";
  if (objectType === "DEBRIS" || objectType === "UNKNOWN") return "debris";
  return "satellite";
}
