// Entry point: runs once when the page loads and wires the app together.

// Tell Cesium where its static files (copied by vite.config.js) are served.
// This must be set BEFORE Cesium is imported. Imports run before the rest of
// a file, so it's set in its own tiny module that we import first.
import "./globe/cesiumBaseUrl.js";

// Cesium's own CSS (needed for its canvas and credits area to size correctly).
import "cesium/Build/Cesium/Widgets/widgets.css";
import "./styles/base.css";

import { createViewer } from "./globe/viewer.js";
import { setupLighting } from "./globe/lighting.js";
import { addNightLights } from "./globe/imagery.js";

const viewer = createViewer("globe");
setupLighting(viewer);

// Loads in the background (it's async); the globe shows right away and the
// city lights fade in when they arrive. No `await` needed here.
addNightLights(viewer);

// Handy while developing: lets you poke at the viewer in the browser console
// (e.g. type `viewer.clock.currentTime`). Only in dev, not in the built site.
if (import.meta.env.DEV) {
  window.viewer = viewer;
}
