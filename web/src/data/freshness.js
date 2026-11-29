// Notices when the pipeline has published newer data while the page is open.
//
// The pipeline writes data/version.json (a few bytes) on every run. We poll
// it, not the multi-megabyte orbits.json, and compare timestamps. ISO-8601
// UTC strings in the same format sort correctly as plain text.
import { config } from "../config.js";

export function watchForNewData(loadedGenerated, onNewData) {
  const url = `${import.meta.env.BASE_URL}data/version.json`;

  const timer = setInterval(async () => {
    try {
      // cache: "no-store" makes the browser fetch a fresh copy every time.
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) return;
      const version = await response.json();
      if (version.orbits_generated > loadedGenerated) {
        clearInterval(timer); // tell the user once
        onNewData();
      }
    } catch {
      // Offline or a hiccup: just try again next time.
    }
  }, config.data.checkIntervalMs);
}
