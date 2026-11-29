// Detail card: slides in from the right while an object is selected.
//
// Top: live telemetry (latitude, longitude, altitude, speed), recomputed
// once a second for the clock's current time (so it follows speed-ups and
// scrubbing). Below: catalog details and the orbit's shape.
import { JulianDate } from "cesium";
import { OBJECT_TYPE_LABELS, ORBIT_CLASS_LABELS, ownerLabel } from "../data/labels.js";
import { makeSatrec, ommOf, orbitSummary, stateAt } from "../data/orbitMath.js";
import { formatDistance, formatSpeed, onUnitsChange } from "../data/units.js";
import { setupSegmented } from "./controls.js";

const TELEMETRY_INTERVAL_MS = 1000;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// 51.6431 -> "51.64° N"; -122.4 -> "122.40° W"
const formatLat = (deg) => `${Math.abs(deg).toFixed(2)}° ${deg >= 0 ? "N" : "S"}`;
const formatLon = (deg) => `${Math.abs(deg).toFixed(2)}° ${deg >= 0 ? "E" : "W"}`;

// "2026-11-28T21:05:16Z" -> "2026-11-28 21:05 UTC"
const formatUtc = (date) => `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;

function formatAge(ms) {
  const hours = ms / 3_600_000;
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min old`;
  if (hours < 48) return `${Math.round(hours)} h old`;
  return `${Math.round(hours / 24)} days old`;
}

export function setupDetailCard({ viewer, onClose, onHideOthersChange, onCameraModeChange = () => {} }) {
  const card = document.getElementById("detail-card");
  const title = document.getElementById("detail-card-title");
  const subtitle = document.getElementById("detail-card-subtitle");
  const content = document.getElementById("detail-card-content");
  const hideOthers = document.getElementById("hide-others");

  let current = null; // { satrec, summary, telemetry: {lat, lon, alt, speed}, detailRows }
  let timer = null;

  function setOpen(open) {
    card.classList.toggle("is-open", open);
    card.setAttribute("aria-hidden", String(!open));
    card.inert = !open; // closed card can't be tabbed into
  }

  // Both the × button and "Back to globe" exit the selection; the selection
  // module then closes the card (one place decides what "exit" means).
  document.getElementById("detail-card-close").addEventListener("click", onClose);
  document.getElementById("detail-card-back").addEventListener("click", onClose);
  hideOthers.addEventListener("change", () => onHideOthersChange(hideOthers.checked));
  // Orbit | Chase: kept across selections (it's a viewing preference).
  setupSegmented(document.getElementById("camera-mode-toggle"), onCameraModeChange);

  // ---- Telemetry tiles ----
  function tile(label) {
    const box = el("div", "stat");
    const value = el("span", "stat__value", "—");
    box.append(el("span", "stat__label", label), value);
    return { box, value };
  }

  function updateTelemetry() {
    if (!current) return;
    const date = JulianDate.toDate(viewer.clock.currentTime);
    const state = stateAt(current.satrec, date);
    const t = current.telemetry;
    if (!state) {
      for (const key of ["lat", "lon", "alt", "speed"]) t[key].value.textContent = "—";
      current.sunlight.textContent = "";
      return;
    }
    const sunlit = state.sunlit;
    current.sunlight.textContent = sunlit > 0.99 ? "In sunlight" : sunlit < 0.01 ? "In Earth's shadow" : "Entering or leaving Earth's shadow";
    current.sunlight.dataset.state = sunlit > 0.99 ? "sun" : sunlit < 0.01 ? "shadow" : "edge";
    t.lat.value.textContent = formatLat(state.latDeg);
    t.lon.value.textContent = formatLon(state.lonDeg);
    t.alt.value.textContent = formatDistance(state.altKm);
    t.speed.value.textContent = formatSpeed(state.speedKms);
  }

  // ---- Details list ----
  // Rows whose text depends on km/mi are functions, re-run on unit change.
  function renderDetails(list, rows) {
    list.replaceChildren();
    for (const [label, value] of rows) {
      const text = typeof value === "function" ? value() : value;
      if (!text) continue; // skip unknown fields instead of showing blanks
      list.append(el("dt", "details__label", label), el("dd", "details__value", text));
    }
  }

  onUnitsChange(() => {
    if (!current) return;
    renderDetails(current.detailsList, current.detailRows);
    updateTelemetry();
  });

  return {
    // Show object i: `table` from data/objectTable.js, `orbits` = orbits.json.
    show(table, orbits, i) {
      const omm = ommOf(orbits, i);
      const summary = orbitSummary(omm);
      const sourceField = orbits.fields.indexOf("SOURCE");
      const source = orbits.records[i][sourceField] ?? "";

      title.textContent = table.names[i];
      subtitle.textContent = `#${table.ids[i]} · ${OBJECT_TYPE_LABELS[table.types[i]] ?? table.types[i]}`;

      const telemetry = { lat: tile("Latitude"), lon: tile("Longitude"), alt: tile("Altitude"), speed: tile("Speed") };
      const grid = el("div", "stat-grid");
      grid.append(...Object.values(telemetry).map((t) => t.box));
      const sunlight = el("p", "sunlight");

      const constellation = table.constellations[i];
      const launched = [table.launchDates[i], table.launchIds[i]].filter(Boolean).join(" · ");
      const detailRows = [
        ["Owner", table.owners[i] ? ownerLabel(table.owners[i]) : null],
        ["Launched", launched],
        ["Constellation", constellation ? (table.constellationInfo[constellation]?.display_name ?? constellation) : null],
        ["Version", table.versions[i]],
        ["Platform", table.buses[i]], // spacecraft bus (GCAT)
        ["Orbit", ORBIT_CLASS_LABELS[table.orbitClasses[i]] ?? table.orbitClasses[i]],
        ["Perigee", () => formatDistance(summary.perigeeKm)],
        ["Apogee", () => formatDistance(summary.apogeeKm)],
        ["Period", `${summary.periodMin.toFixed(1)} min`],
        ["Inclination", `${summary.inclinationDeg.toFixed(2)}°`],
        ["Orbit data", `${formatUtc(summary.epoch)} · ${formatAge(Date.now() - summary.epoch.getTime())}`],
        ["Source", source.startsWith("sup:") ? "Operator data via CelesTrak" : source === "spacetrack" ? "Space-Track.org" : "CelesTrak"],
      ];
      const detailsList = el("dl", "details");
      renderDetails(detailsList, detailRows);

      content.replaceChildren(
        el("h3", "section-title", "Live position"),
        grid,
        sunlight,
        el("h3", "section-title", "Details"),
        detailsList,
      );

      current = { satrec: makeSatrec(omm), summary, telemetry, sunlight, detailsList, detailRows };
      updateTelemetry();
      clearInterval(timer);
      timer = setInterval(updateTelemetry, TELEMETRY_INTERVAL_MS);
      setOpen(true);
    },

    close() {
      clearInterval(timer);
      current = null;
      setOpen(false);
    },
  };
}
