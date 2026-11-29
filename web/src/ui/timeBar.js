// Time bar. Step 3: layout only, with the speed buttons switching visually.
// Step 5 connects play/pause, speed, the scrubber, "Back to live", and the
// UTC clock to Cesium's clock.
import { setupSegmented } from "./controls.js";

export function setupTimeBar() {
  setupSegmented(document.getElementById("speed-toggle"));
}
