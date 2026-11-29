// The selected object: an exact per-frame position (for the tracking
// camera) and its orbit path, solid ahead and fading behind.
//
// Position: computed on the main thread every frame with SGP4 (CLAUDE.md:
// "propagate the tracked object on the main thread every frame"), so the
// camera follows it smoothly at any clock speed.
//
// 3D model (if the object has one): oriented every frame from its position
// and velocity (layers/modelAxes.js). Cesium keeps it at least
// config.models.minimumPixelSize on screen, so far away it's enlarged and
// up close it blends to true size. Beyond config.models.showWithinM the
// plain highlighted dot is shown instead.
//
// Earth's shadow: Cesium lights models by the Sun even behind the Earth, so
// the model's direct light and ambient fill are scaled every frame by how
// much of the Sun it can see (state.sunlit), with a small floor (sunlight
// reflected off Earth keeps eclipsed objects faintly visible).
//
// Orbit path: one full revolution, half behind and half ahead of "now".
// The points are computed in the TEME frame (fixed to the stars), where an
// orbit is a closed ellipse. Each frame, a single rotation matrix (Earth's
// current angle, GMST) turns the whole line into Earth-fixed coordinates.
// Drawn Earth-fixed point by point instead, Earth's spin would twist the
// orbit into a spiral.
import {
  ArcType,
  CallbackPositionProperty,
  CallbackProperty,
  Cartesian2,
  Cartesian3,
  Color,
  DistanceDisplayCondition,
  ModelGraphics,
  GeometryInstance,
  JulianDate,
  Matrix3,
  Matrix4,
  PolylineColorAppearance,
  PolylineGeometry,
  Primitive,
  Quaternion,
  ReferenceFrame,
} from "cesium";
import { gstime, propagate } from "satellite.js";
import { stateAt } from "../data/orbitMath.js";
import { attitude } from "./modelAxes.js";
import { config } from "../config.js";

function readColor(token) {
  const css = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return Color.fromCssColorString(css) ?? Color.WHITE;
}

export function createSelectedObjectLayer(viewer) {
  const { scene, clock } = viewer;
  const pathColor = readColor("--color-orbit-path");

  let satrec = null;
  let kind = "satellite"; // or "rocket_body" (affects how the model is pointed)
  let periodMs = 0;
  let path = null; // Cesium Primitive holding the orbit polyline
  let pathBuiltAt = null; // clock time (ms) the path was last computed for
  const scratchRotation = new Matrix3();

  // ---- State, computed once per clock time ----
  // Position and orientation both need it every frame; SGP4 runs once.
  let cachedTime = new JulianDate(0, 0);
  let cachedState = null;
  function stateFor(time) {
    if (!JulianDate.equals(time, cachedTime)) {
      JulianDate.clone(time, cachedTime);
      cachedState = satrec ? stateAt(satrec, JulianDate.toDate(time)) : null;
    }
    return cachedState;
  }
  const scratchPosition = new Cartesian3();
  const scratchVelocity = new Cartesian3();

  // ---- The tracked entity ----
  // CallbackPositionProperty / CallbackProperty: Cesium calls our function
  // whenever it needs the value (every frame), passing the clock time.
  const entity = viewer.entities.add({
    show: false,
    position: new CallbackPositionProperty(
      (time, result) => {
        const state = stateFor(time);
        if (!state) return undefined;
        const { x, y, z } = state.ecfKm;
        return Cartesian3.fromElements(x * 1000, y * 1000, z * 1000, result);
      },
      false, // not constant: changes with time
      ReferenceFrame.FIXED,
    ),
    orientation: new CallbackProperty((time, result) => {
      const state = stateFor(time);
      if (!state) return undefined;
      const p = state.ecfKm;
      const v = state.velocityEcfKms;
      return attitude(
        Cartesian3.fromElements(p.x, p.y, p.z, scratchPosition),
        Cartesian3.fromElements(v.x, v.y, v.z, scratchVelocity),
        kind,
        result ?? new Quaternion(),
      );
    }, false),
    point: {
      pixelSize: config.objects.selectedPixelSize,
      color: Color.WHITE.withAlpha(0.0),
      outlineColor: Color.WHITE,
      outlineWidth: 2,
    },
  });
  // Light on the model, from how sunlit it is right now.
  const { sunIntensity, eclipseFloor } = config.models;
  const brightness = (time) => {
    const state = stateFor(time);
    const sunlit = state ? state.sunlit : 1;
    return eclipseFloor + (1 - eclipseFloor) * sunlit;
  };
  const lightColor = new CallbackProperty((time, result) => {
    const level = brightness(time) * sunIntensity;
    return Cartesian3.fromElements(level, level, level, result);
  }, false);
  const ambientLight = new CallbackProperty((time, result) => {
    const level = brightness(time);
    return Cartesian2.fromElements(level, level, result); // (diffuse, specular) fill
  }, false);

  const modelRange = new DistanceDisplayCondition(0, config.models.showWithinM);
  const pointRange = new DistanceDisplayCondition(config.models.showWithinM, Number.MAX_VALUE);

  // ---- Orbit path ----
  function buildPath(nowMs) {
    if (path) scene.primitives.remove(path);
    path = null;
    pathBuiltAt = nowMs;

    const samples = config.orbitPath.samples;
    const positions = [];
    const colors = [];
    for (let k = 0; k <= samples; k++) {
      // From half an orbit ago (k = 0) to half an orbit ahead (k = samples).
      const fraction = k / samples - 0.5;
      const result = propagate(satrec, new Date(nowMs + fraction * periodMs));
      if (!result?.position) continue;
      const p = result.position; // TEME, km
      positions.push(new Cartesian3(p.x * 1000, p.y * 1000, p.z * 1000));
      // Behind: fades in from transparent to the "now" point. Ahead: solid.
      const alpha = fraction < 0 ? config.orbitPath.aheadAlpha * (1 + 2 * fraction) : config.orbitPath.aheadAlpha;
      colors.push(pathColor.withAlpha(alpha));
    }
    if (positions.length < 2) return;

    path = scene.primitives.add(
      new Primitive({
        geometryInstances: new GeometryInstance({
          geometry: new PolylineGeometry({
            positions,
            colors,
            colorsPerVertex: true, // blend colors along the line
            width: config.orbitPath.widthPx,
            arcType: ArcType.NONE, // straight segments between points (not following the ground)
          }),
        }),
        appearance: new PolylineColorAppearance({ translucent: true }),
        asynchronous: false, // build right away (no one-frame flicker)
      }),
    );
  }

  // Every frame: rotate the path to match Earth's current angle, and
  // rebuild it once the object has moved on enough (or time jumped).
  scene.preRender.addEventListener(() => {
    if (!satrec) return;
    const nowMs = JulianDate.toDate(clock.currentTime).getTime();
    const stale = pathBuiltAt === null || Math.abs(nowMs - pathBuiltAt) > periodMs / config.orbitPath.rebuildsPerOrbit;
    if (stale) buildPath(nowMs);
    if (path) {
      // TEME -> Earth-fixed is a rotation about the z axis by -GMST.
      Matrix3.fromRotationZ(-gstime(new Date(nowMs)), scratchRotation);
      path.modelMatrix = Matrix4.fromRotationTranslation(scratchRotation, Cartesian3.ZERO, path.modelMatrix);
    }
  });

  return {
    entity,
    // Start following a new object. modelUri: its .glb, or null for none.
    show(newSatrec, periodMinutes, { modelUri = null, objectKind = "satellite" } = {}) {
      satrec = newSatrec;
      kind = objectKind;
      periodMs = periodMinutes * 60_000;
      pathBuiltAt = null; // rebuild on the next frame
      cachedTime = new JulianDate(0, 0); // forget the previous object's state
      entity.model = modelUri
        ? new ModelGraphics({
            uri: modelUri,
            minimumPixelSize: config.models.minimumPixelSize,
            maximumScale: config.models.maximumScale,
            distanceDisplayCondition: modelRange,
            lightColor,
            imageBasedLightingFactor: ambientLight,
          })
        : undefined;
      // With a model, the ring only shows from far away; without, always.
      entity.point.distanceDisplayCondition = modelUri ? pointRange : undefined;
      entity.show = true;
    },
    clear() {
      satrec = null;
      entity.show = false;
      if (path) scene.primitives.remove(path);
      path = null;
    },
  };
}
