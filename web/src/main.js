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
import "./styles/filters.css";
import "./styles/detailCard.css";
import "./styles/catalog.css";
import "./styles/launches.css";

import { createViewer } from "./globe/viewer.js";
import { setupLighting } from "./globe/lighting.js";
import { addNightLights } from "./globe/imagery.js";
import { createViewMode } from "./globe/viewMode.js";
import { loadSpaceData } from "./data/loadData.js";
import { createObjectsLayer } from "./layers/objects.js";
import { buildObjectTable } from "./data/objectTable.js";
import { addDataCredits } from "./data/credits.js";
import { watchForNewData } from "./data/freshness.js";
import { computeMask, createFilterState } from "./data/filterObjects.js";
import { setupFilters } from "./ui/filters.js";
import { setupSearch } from "./ui/search.js";
import { readLaunchParam, writeLaunchParam } from "./ui/launchUrl.js";
import { setupCatalog } from "./ui/catalog.js";
import { setupLaunchesMode } from "./ui/launchesMode.js";
import { setupUpcomingMode } from "./ui/upcomingMode.js";
import { createTrackingCamera } from "./camera/tracking.js";
import { createSelectedObjectLayer } from "./layers/selectedObject.js";
import { createNearbyModels } from "./layers/nearbyModels.js";
import { kindOf } from "./layers/spacecraftModel.js";
import { makeSatrec, ommOf, orbitSummary } from "./data/orbitMath.js";
import { loadModelManifest, modelSizeM, modelUrl } from "./data/models.js";
import { config } from "./config.js";
import { setupTopBar } from "./ui/topBar.js";
import { setupLeftPanel } from "./ui/leftPanel.js";
import { setupDetailCard } from "./ui/detailCard.js";
import { setupTimeBar } from "./ui/timeBar.js";
import { setupSelection } from "./ui/selection.js";
import { setUnits } from "./data/units.js";
import { setupLocationPicker } from "./ui/locationPicker.js";
import { createObserverMarker } from "./layers/observer.js";
import { setupPassesList } from "./ui/passesList.js";
import { isTypingInField } from "./ui/controls.js";
import { createLoader } from "./ui/loader.js";
import { setupToast, showToast } from "./ui/toast.js";
import { setupShortcuts } from "./ui/shortcuts.js";
import { setupAbout } from "./ui/about.js";
import { loadJson } from "./data/loadData.js";
import { formatCount } from "./data/labels.js";

// ---- Loading screen ----
const loader = createLoader();
setupToast();

// ---- Globe ----
// Creating the viewer fails if the browser can't do 3D graphics (WebGL);
// say so on the loading screen instead of leaving a blank page.
let viewer;
try {
  viewer = createViewer("globe");
} catch (error) {
  loader.fail(
    "This browser can't show the 3D globe",
    "Space Map needs WebGL (3D graphics). Try an up-to-date Chrome, Edge, Firefox, or Safari, and check that hardware acceleration is on.",
  );
  throw error;
}
setupLighting(viewer);

// Satellite imagery problems (e.g. a missing or restricted Cesium token)
// aren't fatal: tell the user and carry on.
viewer.imageryLayers.get(0).errorEvent.addEventListener(() => {
  showToast("Satellite imagery couldn't load, so the globe looks plain. Everything else still works.");
});
if (!import.meta.env.VITE_CESIUM_ION_TOKEN) {
  showToast("Satellite imagery is unavailable (no Cesium ion token configured).");
}

// The loading screen goes away when the first globe imagery has arrived
// (or after a few seconds, so a slow imagery server can't hold it up).
const globeReady = new Promise((resolve) => {
  const remove = viewer.scene.globe.tileLoadProgressEvent.addEventListener((queued) => {
    if (queued === 0 && viewer.scene.globe.tilesLoaded) {
      remove();
      resolve();
    }
  });
  setTimeout(resolve, 8000);
});
const viewMode = createViewMode(viewer);
const selectedLayer = createSelectedObjectLayer(viewer);
const trackingCamera = createTrackingCamera(viewer);
createObserverMarker(viewer);

// Night lights load in the background (addNightLights is async). Instead of
// `await` (which would hold up everything below), `.then(fn)` says "when it
// finishes, run fn". Meanwhile the rest of this file keeps going.
addNightLights(viewer).then((layer) => {
  if (layer) viewMode.setNightLayer(layer);
});

// ---- UI panels ----
// Live / Launches / Upcoming. The Launches controller exists once the data
// has loaded; a tab clicked before that is remembered and applied then.
let launchesMode = null;
let upcomingMode = null;
let currentMode = "live";
// Exit the old mode before entering the new one (they share the left panel).
function applyMode(mode) {
  const modes = mode === "launches" ? [upcomingMode, launchesMode] : [launchesMode, upcomingMode];
  for (const m of modes) m?.setMode(mode);
}
const topBar = setupTopBar({
  onModeChange: (mode) => {
    currentMode = mode;
    applyMode(mode);
  },
  onViewModeChange: (mode) => viewMode.setMode(mode),
  onUnitsChange: (units) => setUnits(units), // km | mi, display only
});
setupLeftPanel();
const timeBar = setupTimeBar(viewer);
const about = setupAbout();
const shortcuts = setupShortcuts({ selectMode: (mode) => topBar.selectMode(mode), goLive: () => timeBar.exitReplay() });
setupLocationPicker();
const passesList = setupPassesList(viewer);

// Set once the data has loaded (see below).
let selection = null;
let hideOthers = false; // "Hide other objects" checkbox on the detail card
let applyFilters = () => {};

const detailCard = setupDetailCard({
  viewer,
  onClose: () => selection?.clear(), // `?.` = only if selection exists yet
  onHideOthersChange: (checked) => {
    hideOthers = checked;
    applyFilters();
  },
  onCameraModeChange: (mode) => trackingCamera.setMode(mode),
});

// ---- Tracked objects, filters, search ----
// Load the pipeline's JSON, then draw every object and build the filters.
// The model list is tiny; load it alongside the orbit data.
loader.setStep("Downloading satellite data…");
// version.json (tiny) tells us the download sizes, for a real progress bar.
const sizes = await loadJson("version.json").catch(() => ({}));
const totalBytes = (sizes.orbits_bytes ?? 0) + (sizes.catalog_bytes ?? 0);
const megabytes = (bytes) => (bytes / 1e6).toFixed(1);

Promise.all([
  loadSpaceData({
    onProgress: (bytes) => {
      if (totalBytes > 0) {
        loader.setProgress(bytes / totalBytes);
        loader.setStep(`Downloading satellite data · ${megabytes(bytes)} of ${megabytes(totalBytes)} MB`);
      } else {
        loader.setStep(`Downloading satellite data · ${megabytes(bytes)} MB`);
      }
    },
  }),
  loadModelManifest(),
])
  .then(([{ orbits, catalog }]) => {
    loader.setStep(`Placing ${formatCount(orbits.records.length)} objects in orbit…`);
    loader.setProgress(null);
    const table = buildObjectTable(orbits, catalog);
    const objects = createObjectsLayer(viewer, orbits, table);
    addDataCredits(viewer, orbits);
    about.setUpdated(orbits.generated);

    // Left open for hours? Offer a reload when the pipeline publishes newer data.
    watchForNewData(orbits.generated, () => {
      document.getElementById("new-data-notice").hidden = false;
    });
    document.getElementById("new-data-reload").addEventListener("click", () => location.reload());

    // One filter state shared by the Filters panel and the search box.
    // Any change re-computes which points are shown.
    const state = createFilterState(table);
    const mask = new Uint8Array(table.count);
    const filters = setupFilters(document.getElementById("filters"), table, state, () => applyFilters());

    // Which points are shown: the filters, then focus mode on top
    // (the selected object always shows; "Hide other objects" hides the rest).
    applyFilters = () => {
      const shown = computeMask(table, state, mask);
      const selected = selection?.getSelected() ?? null;
      if (selected !== null) {
        if (hideOthers) mask.fill(0);
        mask[selected] = 1;
      }
      objects.setVisibleMask(mask);
      filters.setSummary(shown);
    };

    selection = setupSelection({
      viewer,
      table,
      objects,
      // In Launches mode, pads get clicks and hovers before satellites.
      clickFirst: (position) => (launchesMode?.handleClick(position) || upcomingMode?.handleClick(position)) ?? false,
      hoverFirst: (position) => (launchesMode?.isPadAt(position) || upcomingMode?.isPadAt(position)) ?? false,
      // Objects with a 3D model hide their dot up close (the model shows there).
      focusOptions: (i) => ({ hideWithinM: modelUrl(table.modelIds[i]) ? config.models.showWithinM : 0 }),
      onChange: (index) => {
        if (index === null) {
          detailCard.close();
          trackingCamera.release(); // pull back to the globe
          selectedLayer.clear();
          passesList.setObject(null);
        } else {
          detailCard.show(table, orbits, index);
          const omm = ommOf(orbits, index);
          selectedLayer.show(makeSatrec(omm), orbitSummary(omm).periodMin, {
            modelUri: modelUrl(table.modelIds[index]),
            objectKind: kindOf(table.types[index]),
            noradId: table.ids[index],
          });
          // Fly in, then follow (Orbit or Chase, per the card's toggle).
          trackingCamera.track({
            entity: selectedLayer.entity,
            stateFor: selectedLayer.stateFor,
            sizeM: modelSizeM(table.modelIds[index]),
          });
          passesList.setObject(omm, table.orbitClasses[index]);
        }
        applyFilters();
      },
    });

    // Spacecraft catalog tab: cards for modeled spacecraft, version chips.
    const catalogTab = setupCatalog({
      container: document.getElementById("catalog"),
      table,
      groups: catalog.catalog_groups ?? [],
      objects,
      onSelect: (i) => selection.select(i),
    });
    // Esc with nothing selected ends a catalog highlight.
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && selection.getSelected() === null && !isTypingInField(event)) {
        catalogTab.clearHighlight();
      }
    });

    // Launches mode (pads, launch lists, launch card).
    // selectMode lets search results and ?launch= links switch the tab.
    const selectMode = (mode) => topBar.selectMode(mode);
    launchesMode = setupLaunchesMode({ viewer, orbits, table, objects, selection, catalogTab, timeBar, selectMode });
    upcomingMode = setupUpcomingMode({ viewer, orbits, table, objects, selection, catalogTab, card: launchesMode.card, selectMode });
    applyMode(currentMode);

    // Opening a shared launch link (?launch=<id>): it's either upcoming or
    // in the history. Upcoming is checked first (a much smaller file).
    const linkedLaunch = readLaunchParam();
    if (linkedLaunch) {
      (async () => {
        if ((await upcomingMode.openById(linkedLaunch)) || (await launchesMode.openById(linkedLaunch))) return;
        console.warn(`?launch=${linkedLaunch}: no such launch in the current data.`);
        writeLaunchParam(null);
      })();
    }

    // Models for other objects close to the camera.
    createNearbyModels(viewer, {
      orbits,
      table,
      objects,
      getSelected: () => selection.getSelected(),
      // One-of-a-kind spacecraft (matched by catalog number, e.g. ISS, Tiangong) are drawn once.
      uniqueModels: new Set((catalog.catalog_groups ?? []).filter((g) => g.unique).map((g) => g.id)),
    });

    setupSearch({
      table,
      state,
      onChange: () => applyFilters(),
      onPick: (i) => selection.select(i),
      sources: [upcomingMode.search, launchesMode.search],
    });

    applyFilters();

    if (import.meta.env.DEV) window.objects = objects;
    globeReady.then(() => {
      loader.done();
      shortcuts.showHint();
    });
  })
  .catch((error) => {
    console.error(error.message);
    const offline = !navigator.onLine;
    loader.fail(
      offline ? "You're offline" : "Couldn't load the satellite data",
      offline
        ? "Space Map needs an internet connection to download the latest orbits. Reconnect and try again."
        : "The orbit data didn't download. This is usually temporary.",
    );
    const status = document.getElementById("filters-status");
    status.querySelector(".empty-state__title").textContent = "Couldn't load objects";
    status.querySelector("p:last-child").textContent = "The orbit data is missing or failed to download.";
  });

// ---- Dev-only helpers (not included in the built site) ----
if (import.meta.env.DEV) {
  // Lets you poke at the viewer in the browser console
  // (e.g. type `viewer.clock.currentTime`).
  window.viewer = viewer;

  document.addEventListener("keydown", (event) => {
    // Press "f" to show/hide Cesium's frames-per-second meter.
    if (event.key === "f" && !event.metaKey && !event.ctrlKey && !isTypingInField(event)) {
      viewer.scene.debugShowFramesPerSecond = !viewer.scene.debugShowFramesPerSecond;
    }
  });
}
