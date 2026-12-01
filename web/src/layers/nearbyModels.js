// 3D models for objects near the camera (not just the selected one).
//
// About twice a second: find the closest visible objects that have a model,
// within config.nearbyModels.rangeM of the camera, up to
// config.nearbyModels.maxModels. Each gets an entity with the same live
// position, orientation, and shadow lighting as the selected object
// (layers/spacecraftModel.js). Entities for objects that drift out of range
// are removed. Cesium caches each .glb by URL, so 12 Starlinks load the
// Starlink model once.
//
// One-of-a-kind spacecraft (uniqueModels: the catalog's single-model cards,
// e.g. the ISS, Tiangong) are drawn at most once. Tiangong's three modules
// are separate catalog objects at (almost) the same spot, each using the
// whole-station model; without this you'd see the station two or three
// times, slightly apart.
import { DistanceDisplayCondition, ModelGraphics } from "cesium";
import { makeSatrec, ommOf } from "../data/orbitMath.js";
import { modelUrl } from "../data/models.js";
import { createStateCache, kindOf, spacecraftProperties } from "./spacecraftModel.js";
import { config } from "../config.js";

export function createNearbyModels(viewer, { orbits, table, objects, getSelected, uniqueModels = new Set() }) {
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
    // Closest first; extra candidates in case some are skipped below.
    const candidates = objects.nearest(viewer.camera.positionWC, rangeM, maxModels * 2, (i) => hasModel[i] && i !== selected);
    const usedUnique = new Set(selected !== null && uniqueModels.has(table.modelIds[selected]) ? [table.modelIds[selected]] : []);
    const wanted = new Set();
    for (const i of candidates) {
      if (wanted.size >= maxModels) break;
      const modelId = table.modelIds[i];
      if (uniqueModels.has(modelId)) {
        if (usedUnique.has(modelId)) continue; // already drawn (selected, or a closer copy)
        usedUnique.add(modelId);
      }
      wanted.add(i);
    }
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
