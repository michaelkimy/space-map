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
// It's drawn as straight segments, and a straight segment cuts inside the
// curved orbit (like a chord across a circle): with 2° segments the line
// sags ~1 km below a low-orbit satellite between two corners, which shows
// as "the model floats above the line" when zoomed in close. So the points
// are packed densely around "now" (~0.06° apart: a gap of about a meter)
// over a window wide enough to cover the time until the next rebuild, and
// spread out over the rest of the orbit.
// The points are computed in the TEME frame (fixed to the stars), where an
// orbit is a closed ellipse. Each frame, a single rotation matrix (Earth's
// current angle, GMST) turns the whole line into Earth-fixed coordinates.
// Drawn Earth-fixed point by point instead, Earth's spin would twist the
// orbit into a spiral.
import {
  ArcType,
  Cartesian3,
  Color,
  DistanceDisplayCondition,
  GeometryInstance,
  JulianDate,
  Matrix3,
  Matrix4,
  ModelGraphics,
  PolylineColorAppearance,
  PolylineGeometry,
  Primitive,
} from "cesium";
import { gstime, propagate } from "satellite.js";
import { createStateCache, spacecraftProperties, zoomedPixelSize } from "./spacecraftModel.js";
import { config } from "../config.js";

function readColor(token) {
  const css = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return Color.fromCssColorString(css) ?? Color.WHITE;
}

export function createSelectedObjectLayer(viewer) {
  const { scene, clock } = viewer;
  const pathColor = readColor("--color-orbit-path");

  let satrec = null;
  let kind = "satellite"; // "rocket_body" or "debris" change how the model is pointed
  let seed = 0; // catalog number: sets how debris tumbles
  let periodMs = 0;
  let path = null; // Cesium Primitive holding the orbit polyline
  let pathBuiltAt = null; // clock time (ms) the path was last computed for
  const scratchRotation = new Matrix3();

  // ---- The tracked entity ----
  // Position, orientation, and shadow lighting come from the shared
  // spacecraft helpers (layers/spacecraftModel.js), computed every frame.
  const stateFor = createStateCache(() => satrec);
  const properties = spacecraftProperties(stateFor, () => kind, () => seed);
  const entity = viewer.entities.add({
    show: false,
    position: properties.position,
    orientation: properties.orientation,
    point: {
      pixelSize: config.objects.selectedPixelSize,
      color: Color.WHITE.withAlpha(0.0),
      outlineColor: Color.WHITE,
      outlineWidth: 2,
    },
  });

  const modelRange = new DistanceDisplayCondition(0, config.models.showWithinM);
  const selectedPixelSize = zoomedPixelSize(viewer, properties.position, {
    basePx: config.models.selectedMinimumPixelSize,
    refDistanceM: config.camera.track.rangeM, // base size at the tracking distance
    maxPx: config.models.zoomedMaxPixelSize,
  });
  const pointRange = new DistanceDisplayCondition(config.models.showWithinM, Number.MAX_VALUE);

  // ---- Orbit path ----
  function buildPath(nowMs) {
    if (path) scene.primitives.remove(path);
    path = null;
    pathBuiltAt = nowMs;

    // Fractions of an orbit (-0.5 = half an orbit ago, 0 = now, 0.5 = half
    // ahead): coarse over the whole orbit, fine near now.
    const { samples, fineStepsPerOrbit, rebuildsPerOrbit } = config.orbitPath;
    const fineHalfWidth = 1.2 / rebuildsPerOrbit; // covers the time until the next rebuild, plus margin
    const fractions = [];
    for (let k = 0; k <= samples; k++) {
      const f = k / samples - 0.5;
      if (Math.abs(f) > fineHalfWidth) fractions.push(f);
    }
    const fineCount = Math.ceil(fineHalfWidth * fineStepsPerOrbit);
    for (let k = -fineCount; k <= fineCount; k++) fractions.push((k / fineCount) * fineHalfWidth);
    fractions.sort((a, b) => a - b);

    const positions = [];
    const colors = [];
    for (const fraction of fractions) {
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
    stateFor, // SGP4 state at a clock time (the Chase camera needs the velocity)
    // Start following a new object. modelUri: its .glb, or null for none.
    show(newSatrec, periodMinutes, { modelUri = null, objectKind = "satellite", noradId = 0 } = {}) {
      satrec = newSatrec;
      kind = objectKind;
      seed = noradId;
      periodMs = periodMinutes * 60_000;
      pathBuiltAt = null; // rebuild on the next frame
      entity.model = modelUri
        ? new ModelGraphics({
            uri: modelUri,
            minimumPixelSize: selectedPixelSize, // grows as you zoom in
            maximumScale: config.models.maximumScale,
            distanceDisplayCondition: modelRange,
            lightColor: properties.lightColor,
            imageBasedLightingFactor: properties.imageBasedLightingFactor,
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
