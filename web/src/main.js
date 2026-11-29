// Entry point: runs once when the page loads and wires the app together.

// Tell Cesium where its static files (copied by vite.config.js) are served.
// This must be set BEFORE Cesium is imported. Imports run before the rest of
// a file, so it's set in its own tiny module that we import first.
import "./globe/cesiumBaseUrl.js";

// Styles, in order: Cesium's own CSS, then ours (later files win ties).
import "cesium/Build/Cesium/Widgets/widgets.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "./styles/tokens.css";
import "./styles/reset.css";
import "./styles/base.css";
import "./styles/controls.css";
import "./styles/panels.css";

import { createViewer } from "./globe/viewer.js";
import { setupLighting } from "./globe/lighting.js";
import { addNightLights } from "./globe/imagery.js";
import { createViewMode } from "./globe/viewMode.js";
import { loadSpaceData } from "./data/loadData.js";
import { createObjectsLayer } from "./layers/objects.js";
import { setupTopBar } from "./ui/topBar.js";
import { setupLeftPanel } from "./ui/leftPanel.js";
import { setupDetailCard } from "./ui/detailCard.js";
import { setupTimeBar } from "./ui/timeBar.js";
import { isTypingInField } from "./ui/controls.js";

// ---- Globe ----
const viewer = createViewer("globe");
setupLighting(viewer);
const viewMode = createViewMode(viewer);

// Night lights load in the background (addNightLights is async). Instead of
// `await` (which would hold up everything below), `.then(fn)` says "when it
// finishes, run fn". Meanwhile the rest of this file keeps going.
addNightLights(viewer).then((layer) => {
  if (layer) viewMode.setNightLayer(layer);
});

// ---- UI panels ----
setupTopBar({
  onViewModeChange: (mode) => viewMode.setMode(mode),
});
setupLeftPanel();
const detailCard = setupDetailCard();
setupTimeBar(viewer);

// ---- Tracked objects ----
// Load the pipeline's JSON, then draw every object. `objects` stays null
// until the data arrives (filters and selection will use it).
let objects = null;
loadSpaceData()
  .then(({ orbits, catalog }) => {
    objects = createObjectsLayer(viewer, orbits, catalog);
    if (import.meta.env.DEV) window.objects = objects;
  })
  .catch((error) => console.error(error.message));

// ---- Dev-only helpers (not included in the built site) ----
if (import.meta.env.DEV) {
  // Lets you poke at the viewer in the browser console
  // (e.g. type `viewer.clock.currentTime`).
  window.viewer = viewer;

  // Press "d" to open/close the detail card until selection exists (Phase 3).
  document.addEventListener("keydown", (event) => {
    if (event.key === "d" && !event.metaKey && !event.ctrlKey && !isTypingInField(event)) {
      detailCard.toggle();
    }
    // Press "f" to show/hide Cesium's frames-per-second meter.
    if (event.key === "f" && !event.metaKey && !event.ctrlKey && !isTypingInField(event)) {
      viewer.scene.debugShowFramesPerSecond = !viewer.scene.debugShowFramesPerSecond;
    }
  });
}
