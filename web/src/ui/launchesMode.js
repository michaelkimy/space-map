// Launches mode (top bar "Launches" tab): pads on the globe, the left
// panel's pad/launch lists, and the launch card. Satellites fade into the
// background (an empty highlight fades every dot).
import { Cartesian3, Credit, JulianDate } from "cesium";
import { buildLaunchIndex, loadLaunches } from "../data/launches.js";
import { makeSatrec, ommOf } from "../data/orbitMath.js";
import { planReplay, replayTiming } from "../data/replay.js";
import { formatDistance, formatSpeed } from "../data/units.js";
import { searchItems } from "../data/textSearch.js";
import { createPadsLayer } from "../layers/pads.js";
import { createReplayLayer } from "../layers/replay.js";
import { setupLaunchCard } from "./launchCard.js";
import { setupLaunchesPanel } from "./launchesPanel.js";
import { config } from "../config.js";

const PHASE_LABELS = {
  countdown: "Countdown",
  first_stage: "First stage",
  second_stage: "Second stage",
  orbit: "In orbit",
};

// T-00:42 / T+08:30
function missionClock(seconds) {
  const sign = seconds < 0 ? "−" : "+";
  const s = Math.floor(Math.abs(seconds));
  return `T${sign}${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

const searchDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

// selectMode(mode): switches the top-bar tab (used when search or a link
// opens a launch while another mode is showing).
export function setupLaunchesMode({ viewer, orbits, table, objects, selection, catalogTab, timeBar, selectMode }) {
  const leftPanel = document.getElementById("left-panel");
  const panelElement = document.getElementById("launches-panel");
  const pads = createPadsLayer(viewer);
  const replayLayer = createReplayLayer(viewer);
  let replayTimer = null;
  let replayInfo = null; // { plan, objectName }
  let index = null; // built the first time it's needed (mode, search or link)
  let indexPromise = null;
  let active = false;

  const panel = setupLaunchesPanel({
    container: panelElement,
    onPadClick: (pad) => selectPad(pad),
    onLaunchClick: (i) => openLaunch(i),
  });
  const card = setupLaunchCard({
    onClose: () => {
      if (timeBar.isReplaying()) timeBar.exitReplay();
      card.close();
    },
    onReplay: (launch) => startReplay(launch),
    onObjectClick: (i) => {
      card.close();
      selection.select(i); // the usual detail card, camera, etc.
    },
  });

  // Esc closes the launch card (and ends a replay) when nothing is selected.
  // Selection's own Esc handler runs first and stops the key if it used it.
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && card.isOpen() && !event.target.closest?.("input")) {
      if (timeBar.isReplaying()) timeBar.exitReplay();
      card.close();
    }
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

  // ---- Replay ----
  function startReplay(launch) {
    const pad = index.pads.get(launch.padId);
    if (!pad) return;
    // The delivered object to hand off to: its first payload still in orbit.
    const delivered = index.objectsOf(launch);
    const primary = delivered.find((i) => table.types[i] === "PAYLOAD") ?? delivered[0];
    const satrec = primary !== undefined ? makeSatrec(ommOf(orbits, primary)) : null;
    const plan = planReplay(launch, pad, satrec);
    replayInfo = { plan, objectName: primary !== undefined ? table.names[primary] : null };

    selection.clear();
    const t0 = plan.t0;
    timeBar.enterReplay(new Date(t0 - replayTiming.beforeSec * 1000), new Date(t0 + replayTiming.afterSec * 1000), {
      onExit: stopReplay,
    });
    // Today's orbits only describe the sky around a recent launch.
    objects.setAllShown(plan.mode === "handoff");
    pads.show(false);
    replayLayer.start(plan);
    clearInterval(replayTimer);
    replayTimer = setInterval(updateReplayStatus, 250);
    updateReplayStatus();
  }

  function updateReplayStatus() {
    const state = replayLayer.stateAt(viewer.clock.currentTime);
    if (!state || !replayInfo) return;
    const seconds = (JulianDate.toDate(viewer.clock.currentTime).getTime() - replayInfo.plan.t0) / 1000;
    const note =
      replayInfo.plan.mode === "handoff"
        ? `Modeled ascent, then the real orbit of ${replayInfo.objectName}.`
        : "Modeled ascent and orbit (the exact trajectory isn't public).";
    card.setReplayStatus({
      clock: missionClock(seconds),
      phase: state.phase === "orbit" && replayInfo.plan.mode === "handoff" ? `In orbit: ${replayInfo.objectName}` : PHASE_LABELS[state.phase],
      numbers: `Altitude ${formatDistance(state.altitudeKm)} · Speed ${formatSpeed(state.speedKms)}`,
      note,
    });
  }

  // Called by the time bar when the replay ends ("Back to live", closing
  // the card, or leaving Launches mode).
  function stopReplay() {
    clearInterval(replayTimer);
    replayTimer = null;
    replayInfo = null;
    replayLayer.stop();
    card.setReplayStatus(null);
    objects.setAllShown(true);
    if (active) pads.show(true);
  }

  function openLaunch(i) {
    const launch = index.launches[i];
    selection.clear(); // one card at a time
    card.show(launch, index.pads.get(launch.padId), index.objectsOf(launch), table);
  }

  // Load launches.json once, however it's first needed. Later callers get
  // the same Promise, so it downloads only once. (A failed download is
  // forgotten, so the next attempt tries again.)
  function ensureIndex() {
    indexPromise ??= loadLaunches()
      .then((json) => {
        index = buildLaunchIndex(json, table);
        pads.setPads(index);
        panel.setIndex(index);
        // Credit the source on screen, like the orbit data.
        viewer.creditDisplay.addStaticCredit(
          new Credit('Launch data: <a href="https://thespacedevs.com/llapi" target="_blank" rel="noopener">The Space Devs (Launch Library 2)</a>', true),
        );
        return index;
      })
      .catch((error) => {
        indexPromise = null;
        throw error;
      });
    return indexPromise;
  }

  // Open a pad or a launch from outside the mode (search, a ?launch= link).
  async function showPad(pad) {
    selectMode("launches");
    await ensureIndex();
    selectPad(pad);
  }
  async function showLaunch(i) {
    selectMode("launches");
    await ensureIndex();
    selectPad(index.pads.get(index.launches[i].padId) ?? null);
    openLaunch(i);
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
        await ensureIndex();
      } catch (error) {
        panelElement.replaceChildren(Object.assign(document.createElement("p"), { className: "panel-hint", textContent: "Couldn't load launches." }));
        console.error(error.message);
      }
    }
  }

  function exit() {
    if (!active) return;
    active = false;
    if (timeBar.isReplaying()) timeBar.exitReplay();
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
      else exit();
    },
    card, // shared with Upcoming mode (one launch card on screen)
    // For selection.js: pads get the first chance at clicks and hovers.
    handleClick(position) {
      if (!active || !index) return false;
      const id = pads.pick(position);
      if (id === null) return false;
      selectPad(index.pads.get(id));
      return true;
    },
    isPadAt: (position) => active && pads.pick(position) !== null,

    // ---- For the search box ----
    // query is already normalised (data/textSearch.js).
    search: {
      load: ensureIndex,
      results(query) {
        if (!index) return [];
        const launches = searchItems(index.launches, query, 4, (a, b) => b.net.localeCompare(a.net)).map((launch) => ({
          title: launch.mission ?? launch.name,
          meta: `Launch · ${searchDate.format(new Date(launch.net))} · ${launch.rocket ?? ""}`,
          pick: () => showLaunch(index.byId.get(launch.id)),
        }));
        const withLaunches = [...index.pads.values()].filter((pad) => pad.launches.length);
        const padResults = searchItems(withLaunches, query, 3, (a, b) => b.launches.length - a.launches.length).map((pad) => ({
          title: pad.name,
          meta: `Launch pad · ${pad.location ?? ""}`,
          pick: () => showPad(pad),
        }));
        return [...launches, ...padResults];
      },
    },

    // ?launch=<id> links: open that past launch. Resolves to false if the
    // id isn't in the history (or it failed to load).
    async openById(id) {
      try {
        await ensureIndex();
      } catch {
        return false;
      }
      const i = index.byId.get(id);
      if (i === undefined) return false;
      await showLaunch(i);
      return true;
    },
  };
}
