// Upcoming mode (top bar "Upcoming" tab): the next launches with live
// countdowns, their pads on the globe, and an approximate planned launch
// direction for the selected launch.
import { ArcType, Cartesian3, Color, PolylineDashMaterialProperty } from "cesium";
import { buildLaunchIndex, launchTitle, loadLaunches } from "../data/launches.js";
import { destination } from "../data/replay.js";
import { buildUpcoming, countdown, hasCountdown, loadUpcoming, plannedAzimuth, plannedInclination, whenLabel } from "../data/upcoming.js";
import { createPadsLayer } from "../layers/pads.js";
import { searchItems } from "../data/textSearch.js";
import { upcomingStatusKind } from "./launchCard.js";
import { config } from "../config.js";
import { isTypingInField } from "./controls.js";

const DEG = Math.PI / 180;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function readColor(token) {
  const css = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return Color.fromCssColorString(css) ?? Color.WHITE;
}


export function setupUpcomingMode({ viewer, orbits, table, objects, selection, catalogTab, card, selectMode }) {
  const leftPanel = document.getElementById("left-panel");
  const panelElement = document.getElementById("launches-panel");
  const pads = createPadsLayer(viewer);
  const arcColor = readColor("--color-replay-path");
  const inclinationField = orbits.fields.indexOf("INCLINATION");
  const inclinationOf = (i) => orbits.records[i][inclinationField];

  let data = null; // { launches, pads }
  let dataPromise = null;
  let history = null; // past launches, for planned directions
  let active = false;
  let arc = null;
  let ticker = null;
  const clocks = []; // [{ element, launch }] list countdowns, refreshed every second
  let cardClock = null; // the open card's countdown
  let selectedPad = null; // pad of the launch last opened (arc showing)

  // Second Esc (the first closes the card, in launchesMode.js): clear the
  // arc and pad highlight and fly back out to whole-Earth height.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !active || card.isOpen() || !selectedPad || isTypingInField(event)) return;
    const pad = selectedPad;
    clearChoice();
    viewer.camera.flyTo({
      destination: Cartesian3.fromDegrees(pad.lon, pad.lat, config.initialView.height),
      duration: config.camera.flyDurationSec,
    });
    document.activeElement?.blur?.();
    event.stopImmediatePropagation();
  });

  function clearChoice() {
    if (arc) viewer.entities.remove(arc);
    arc = null;
    pads.setSelected(null);
    selectedPad = null;
    cardClock = null;
  }

  const label = (launch) => (hasCountdown(launch) ? countdown(Date.parse(launch.net)) : whenLabel(launch));

  function tick() {
    const now = Date.now();
    for (const { element, launch } of cardClock ? [...clocks, cardClock] : clocks) {
      if (!hasCountdown(launch)) continue;
      const net = Date.parse(launch.net);
      // Past T-0: the result arrives with the next data refresh.
      element.textContent = now >= net ? "Launch time reached: waiting for the outcome" : countdown(net, now);
    }
  }

  // ---- Left panel: the list ----
  function renderList() {
    clocks.length = 0;
    const list = el("div", "launch-list");
    for (const launch of data.launches) {
      const pad = data.pads.get(launch.padId);
      const row = el("button", "launch-row");
      const text = el("span", "launch-row__text");
      text.append(
        el("span", "launch-row__title", launchTitle(launch)),
        el("span", "launch-row__meta", [launch.rocket, pad?.location].filter(Boolean).join(" · ")),
      );
      const side = el("span", "launch-row__side");
      const clock = el("span", "launch-row__countdown", label(launch));
      const badge = el("span", "badge", launch.status ?? "");
      badge.dataset.kind = upcomingStatusKind(launch.status);
      side.append(clock, badge);
      row.append(text, side);
      row.addEventListener("click", () => openLaunch(launch));
      list.append(row);
      clocks.push({ element: clock, launch });
    }
    panelElement.replaceChildren(
      el("p", "filter-summary", `Next ${data.launches.length} launches`),
      el("p", "panel-hint", "Countdowns update every second. Far-off launches show their planned month or quarter."),
      list,
    );
  }

  // ---- Planned direction arc ----
  function drawDirection(launch, pad) {
    if (arc) viewer.entities.remove(arc);
    arc = null;
    if (!pad) return null;
    if (history) pad.historyLaunches = history.pads.get(pad.id)?.launches ?? [];
    const inclination = plannedInclination(launch, pad, history, inclinationOf);
    const azimuth = plannedAzimuth(inclination.degrees, pad);
    // Dashed arc rising from the pad along that direction (~2,000 km).
    const positions = [];
    for (let k = 0; k <= 40; k++) {
      const s = k / 40;
      const p = destination(pad.lat * DEG, pad.lon * DEG, azimuth, config.upcoming.arcLengthKm * s);
      positions.push(Cartesian3.fromRadians(p.lon, p.lat, config.upcoming.arcHeightM * Math.sin((s * Math.PI) / 2)));
    }
    arc = viewer.entities.add({
      polyline: {
        positions,
        width: 3,
        arcType: ArcType.NONE,
        material: new PolylineDashMaterialProperty({ color: arcColor, dashLength: 16 }),
      },
    });
    return { azimuthDeg: ((azimuth / DEG) + 360) % 360, basis: inclination.basis };
  }

  function openLaunch(launch) {
    const pad = data.pads.get(launch.padId);
    selection.clear();
    pads.setSelected(pad ?? null);
    selectedPad = pad ?? null;
    const direction = drawDirection(launch, pad);
    cardClock = { element: card.showUpcoming(launch, pad, { when: label(launch), direction }), launch };
    if (pad) {
      viewer.camera.flyTo({
        destination: Cartesian3.fromDegrees(pad.lon, pad.lat, config.pads.flyToHeightM),
        duration: config.camera.flyDurationSec,
      });
    }
  }

  // Load upcoming.json once, however it's first needed (see ensureIndex in
  // launchesMode.js for the pattern).
  function ensureData() {
    dataPromise ??= loadUpcoming()
      .then((json) => {
        data = buildUpcoming(json);
        pads.setPads(data);
        // Past launches give better planned directions; load them quietly.
        loadLaunches()
          .then((json) => (history = buildLaunchIndex(json, table)))
          .catch(() => {});
        return data;
      })
      .catch((error) => {
        dataPromise = null;
        throw error;
      });
    return dataPromise;
  }

  // Open a launch from outside the mode (search, a ?launch= link).
  async function showLaunch(launch) {
    selectMode("upcoming");
    await ensureData();
    openLaunch(launch);
  }

  async function enter() {
    active = true;
    leftPanel.classList.add("is-launches");
    panelElement.hidden = false;
    catalogTab.clearHighlight();
    objects.setHighlight(new Map()); // fade satellites
    pads.show(true);
    if (!data) {
      panelElement.replaceChildren(el("p", "panel-hint", "Loading upcoming launches…"));
      try {
        await ensureData();
      } catch (error) {
        panelElement.replaceChildren(el("p", "panel-hint", "Couldn't load upcoming launches."));
        console.error(error.message);
        return;
      }
    }
    if (!active) return; // left the mode while loading
    renderList();
    clearInterval(ticker);
    ticker = setInterval(tick, 1000);
  }

  function exit() {
    if (!active) return;
    active = false;
    clearInterval(ticker);
    ticker = null;
    leftPanel.classList.remove("is-launches");
    panelElement.hidden = true;
    pads.show(false);
    clearChoice();
    card.close();
    objects.setHighlight(null);
  }

  return {
    // ---- For the search box (query already normalised) ----
    search: {
      load: ensureData,
      results(query) {
        if (!data) return [];
        // data.launches is soonest first; keep that order within a rank.
        return searchItems(data.launches, query, 3).map((launch) => ({
          title: launchTitle(launch),
          meta: `Upcoming · ${label(launch)} · ${launch.rocket ?? ""}`,
          pick: () => showLaunch(launch),
        }));
      },
    },

    // ?launch=<id> links: open that upcoming launch (false if it isn't one).
    async openById(id) {
      try {
        await ensureData();
      } catch {
        return false;
      }
      const launch = data.launches.find((l) => l.id === id);
      if (!launch) return false;
      await showLaunch(launch);
      return true;
    },

    setMode(mode) {
      if (mode === "upcoming") enter();
      else exit();
    },
    handleClick(position) {
      if (!active || !data) return false;
      const id = pads.pick(position);
      if (id === null) return false;
      const pad = data.pads.get(id);
      const next = pad?.launches[0];
      if (next !== undefined) openLaunch(data.launches[next]); // the pad's next launch
      return true;
    },
    isPadAt: (position) => active && pads.pick(position) !== null,
  };
}
