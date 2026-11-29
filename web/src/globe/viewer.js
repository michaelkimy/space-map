// Creates the Cesium Viewer: the object that owns the globe, camera, clock,
// and rendering loop. Everything else in the app hangs off this viewer.
import { Ion, Viewer } from "cesium";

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

  // Step 1: default Viewer with Cesium's standard widgets.
  // Step 2 replaces these defaults with our own imagery, lighting, and UI.
  return new Viewer(containerId);
}
