// Dev model viewer: checks that models load, face the right way, and are
// the right size. Open http://localhost:5173/dev/models.html
//
// Models are placed in a row 400 km above the equator (like a satellite),
// each with a label, next to a 10 m scale bar. A "headlight" follows the
// camera so models are always lit from the viewer's side.
import "../src/globe/cesiumBaseUrl.js";
import "cesium/Build/Cesium/Widgets/widgets.css";
import "../src/styles/tokens.css";
import "../src/styles/base.css";
import {
  BoundingSphere,
  Cartesian2,
  Cartesian3,
  Color,
  DirectionalLight,
  HeadingPitchRange,
  Ion,
  LabelStyle,
  Math as CesiumMath,
  Matrix3,
  Matrix4,
  Quaternion,
  Transforms,
  VerticalOrigin,
  Viewer,
} from "cesium";
import { MODEL_AXIS_FIX } from "../src/layers/modelAxes.js";

Ion.defaultAccessToken = import.meta.env.VITE_CESIUM_ION_TOKEN;
const viewer = new Viewer("globe", {
  animation: false,
  timeline: false,
  baseLayerPicker: false,
  geocoder: false,
  homeButton: false,
  sceneModePicker: false,
  navigationHelpButton: false,
  infoBox: false,
  selectionIndicator: false,
});
window.viewer = viewer;

// Headlight: light comes from wherever the camera is looking from.
viewer.scene.light = new DirectionalLight({ direction: new Cartesian3(1, 0, 0) });
viewer.scene.preRender.addEventListener(() => {
  viewer.scene.light.direction = Cartesian3.clone(viewer.camera.directionWC, viewer.scene.light.direction);
});

const BASE = { lon: 0, lat: 0, height: 400_000 };
const GAP_M = 10;

// East offset in meters -> a point on the row (1 deg of longitude at the
// equator, 400 km up, is about 118 km; fine for small offsets).
const metersPerDegree = (2 * Math.PI * (6_378_137 + BASE.height)) / 360;
const pointAt = (eastM, upM = 0) =>
  Cartesian3.fromDegrees(BASE.lon + eastM / metersPerDegree, BASE.lat, BASE.height + upM);

function label(text, position) {
  viewer.entities.add({
    position,
    label: {
      text,
      font: "14px Inter, system-ui, sans-serif",
      fillColor: Color.WHITE,
      outlineColor: Color.BLACK,
      outlineWidth: 3,
      style: LabelStyle.FILL_AND_OUTLINE,
      verticalOrigin: VerticalOrigin.BOTTOM,
      pixelOffset: new Cartesian2(0, -8),
    },
  });
}

// Real models + dev-only ones (e.g. _calibration). Either file may be missing.
async function readManifest(name) {
  const response = await fetch(`/models/${name}`, { cache: "no-store" });
  return response.ok && response.headers.get("content-type")?.includes("json") ? response.json() : {};
}
const manifest = { ...(await readManifest("manifest.dev.json")), ...(await readManifest("manifest.json")) };

// 10 m scale bar at the start of the row (a thin box, 10 m long east-west).
let east = 0;
viewer.entities.add({
  position: pointAt(5),
  box: { dimensions: new Cartesian3(10, 0.3, 0.3), material: Color.YELLOW },
});
label("10 m", pointAt(5, 1));
east = 10 + GAP_M;

for (const [id, info] of Object.entries(manifest)) {
  const [sizeX, , sizeZ] = info.size_m;
  const center = east + sizeX / 2;
  const position = pointAt(center);
  // Line the model's Blender axes up with east (x), north (y), up (z): the
  // local east-north-up frame, plus the same axis fix the globe uses.
  const enu = Matrix4.getMatrix3(Transforms.eastNorthUpToFixedFrame(position), new Matrix3());
  viewer.entities.add({
    position,
    orientation: Quaternion.multiply(Quaternion.fromRotationMatrix(enu), MODEL_AXIS_FIX, new Quaternion()),
    model: { uri: `/models/${info.file}`, minimumPixelSize: 0 },
  });
  label(`${id}\n${info.size_m.join(" × ")} m · ${(info.bytes / 1e6).toFixed(2)} MB`, pointAt(center, sizeZ / 2 + 1));
  east += sizeX + GAP_M;
}

// Frame the whole row, viewed from the south-east, a little above.
const middle = pointAt(east / 2);
viewer.camera.flyToBoundingSphere(new BoundingSphere(middle, east / 2), {
  offset: new HeadingPitchRange(CesiumMath.toRadians(-30), CesiumMath.toRadians(-20), east * 1.2),
  duration: 0,
});
