// Launches mode (top bar "Launches" tab): pads on the globe, the left
// panel's pad/launch lists, and the launch card. Satellites fade into the
// background (an empty highlight fades every dot).
import { Cartesian3 } from "cesium";
import { buildLaunchIndex, loadLaunches } from "../data/launches.js";
import { createPadsLayer } from "../layers/pads.js";
import { setupLaunchCard } from "./launchCard.js";
import { setupLaunchesPanel } from "./launchesPanel.js";
import { config } from "../config.js";

export function setupLaunchesMode({ viewer, table, objects, selection, catalogTab }) {
  const leftPanel = document.getElementById("left-panel");
  const panelElement = document.getElementById("launches-panel");
  const pads = createPadsLayer(viewer);
  let index = null; // built the first time the mode opens
  let active = false;

  const panel = setupLaunchesPanel({
    container: panelElement,
    onPadClick: (pad) => selectPad(pad),
    onLaunchClick: (i) => openLaunch(i),
  });
  const card = setupLaunchCard({
    onClose: () => card.close(),
    onObjectClick: (i) => {
      card.close();
      selection.select(i); // the usual detail card, camera, etc.
    },
  });

  function selectPad(pad) {
    pads.setSelected(pad);
    panel.showPad(pad);
    if (pad) {
      viewer.camera.flyTo({
        destination: Cartesian3.fromDegrees(pad.lon, pad.lat, config.pads.flyToHeightM),
        duration: config.camera.flyDurationSec,
      });
    }
  }

  function openLaunch(i) {
    const launch = index.launches[i];
    selection.clear(); // one card at a time
    card.show(launch, index.pads.get(launch.padId), index.objectsOf(launch), table);
  }

  async function enter() {
    active = true;
    leftPanel.classList.add("is-launches");
    panelElement.hidden = false;
    catalogTab.clearHighlight();
    objects.setHighlight(new Map()); // fade every satellite
    pads.show(true);
    if (!index) {
      panelElement.replaceChildren(Object.assign(document.createElement("p"), { className: "panel-hint", textContent: "Loading launches…" }));
      try {
        index = buildLaunchIndex(await loadLaunches(), table);
      } catch (error) {
        panelElement.replaceChildren(Object.assign(document.createElement("p"), { className: "panel-hint", textContent: "Couldn't load launches." }));
        console.error(error.message);
        return;
      }
      pads.setPads(index);
      panel.setIndex(index);
    }
  }

  function exit() {
    if (!active) return;
    active = false;
    leftPanel.classList.remove("is-launches");
    panelElement.hidden = true;
    pads.show(false);
    pads.setSelected(null);
    if (index) panel.showPad(null);
    card.close();
    objects.setHighlight(null);
  }

  return {
    setMode(mode) {
      if (mode === "launches") enter();
      else exit(); // "live" (and "upcoming" until Phase 7)
    },
    // For selection.js: pads get the first chance at clicks and hovers.
    handleClick(position) {
      if (!active || !index) return false;
      const id = pads.pick(position);
      if (id === null) return false;
      selectPad(index.pads.get(id));
      return true;
    },
    isPadAt: (position) => active && pads.pick(position) !== null,
  };
}
