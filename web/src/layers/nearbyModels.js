// 3D models for objects near the camera (not just the selected one).
//
// About twice a second: find the closest visible objects that have a model,
// within config.nearbyModels.rangeM of the camera, up to
// config.nearbyModels.maxModels. Each gets an entity with the same live
// position, orientation, and shadow lighting as the selected object
// (layers/spacecraftModel.js). Entities for objects that drift out of range
// are removed. Cesium caches each .glb by URL, so 12 Starlinks load the
// Starlink model once.
import { DistanceDisplayCondition, ModelGraphics } from "cesium";
import { makeSatrec, ommOf } from "../data/orbitMath.js";
import { modelUrl } from "../data/models.js";
import { createStateCache, kindOf, spacecraftProperties } from "./spacecraftModel.js";
import { config } from "../config.js";

export function createNearbyModels(viewer, { orbits, table, objects, getSelected }) {
  const { rangeM, maxModels, refreshMs, minimumPixelSize } = config.nearbyModels;
  // Which objects have a model at all (checked once, not every refresh).
  const hasModel = table.modelIds.map((id) => modelUrl(id) !== null);
  const shown = new Map(); // object index -> entity
  const range = new DistanceDisplayCondition(0, rangeM);

  function add(i) {
    const satrec = makeSatrec(ommOf(orbits, i));
    const kind = kindOf(table.types[i]);
    const noradId = table.ids[i];
    const properties = spacecraftProperties(createStateCache(() => satrec), () => kind, () => noradId);
    const entity = viewer.entities.add({
      position: properties.position,
      orientation: properties.orientation,
      model: new ModelGraphics({
        uri: modelUrl(table.modelIds[i]),
        minimumPixelSize,
        maximumScale: config.models.maximumScale,
        distanceDisplayCondition: range,
        lightColor: properties.lightColor,
        imageBasedLightingFactor: properties.imageBasedLightingFactor,
      }),
    });
    shown.set(i, entity);
  }

  function refresh() {
    const selected = getSelected();
    const wanted = new Set(
      objects.nearest(viewer.camera.positionWC, rangeM, maxModels, (i) => hasModel[i] && i !== selected),
    );
    for (const [i, entity] of shown) {
      if (!wanted.has(i)) {
        viewer.entities.remove(entity);
        shown.delete(i);
      }
    }
    for (const i of wanted) if (!shown.has(i)) add(i);
  }

  setInterval(refresh, refreshMs);
}
