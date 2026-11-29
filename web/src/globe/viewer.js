// Creates the Cesium Viewer: the object that owns the globe, camera, clock,
// and rendering loop. Everything else in the app hangs off this viewer.
import {
  Cartesian3,
  ImageryLayer,
  Ion,
  IonWorldImageryStyle,
  JulianDate,
  Viewer,
} from "cesium";
import { config } from "../config.js";

export function createViewer(containerId) {
  // Vite exposes variables from web/.env that start with VITE_ as
  // import.meta.env.VITE_... (the value is baked into the built JS).
  const token = import.meta.env.VITE_CESIUM_ION_TOKEN;
  if (!token || token === "paste-your-token-here") {
    console.error(
      "Missing Cesium ion token. Put it in web/.env as VITE_CESIUM_ION_TOKEN=... and restart `npm run dev`.",
    );
  }
  Ion.defaultAccessToken = token;

  const viewer = new Viewer(containerId, {
    // Daytime imagery: Cesium ion's World Imagery (Bing Maps aerial).
    baseLayer: ImageryLayer.fromWorldImagery({
      style: IonWorldImageryStyle.AERIAL,
    }),

    // Turn off Cesium's built-in widgets. Our own top bar, time bar, and
    // detail card replace them in later steps.
    animation: false, // the round clock dial
    timeline: false, // Cesium's timeline (we build our own time bar)
    baseLayerPicker: false,
    geocoder: false, // search box
    homeButton: false,
    sceneModePicker: false, // 3D / 2D / Columbus view switcher
    navigationHelpButton: false,
    fullscreenButton: false,
    infoBox: false, // Cesium's popup when clicking an entity
    selectionIndicator: false, // the green bracket around selected things

    // Keep the clock running in real time. Cesium's clock is the single
    // source of truth for "what time is it" across the whole app.
    shouldAnimate: true,
  });

  // Note: we deliberately keep the small credits line at the bottom.
  // Cesium ion and the imagery providers require attribution to be shown.

  // Start at "now" (UTC), running at 1x real time.
  viewer.clock.currentTime = JulianDate.now();
  viewer.clock.multiplier = 1;

  // Opening camera position: the whole Earth in view.
  const { longitude, latitude, height } = config.initialView;
  viewer.camera.setView({
    destination: Cartesian3.fromDegrees(longitude, latitude, height),
  });

  return viewer;
}
