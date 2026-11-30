// Upcoming launches (upcoming.json, refreshed by the pipeline), plus the
// helpers Upcoming mode needs: countdowns, date precision, and an
// approximate planned launch direction.
import { loadJson } from "./loadData.js";
import { launchAzimuth } from "./replay.js";
import { normalizeSearch } from "./textSearch.js";

let upcomingPromise = null;

export function loadUpcoming() {
  upcomingPromise ??= loadJson("upcoming.json");
  return upcomingPromise;
}

export function buildUpcoming(json) {
  const f = Object.fromEntries(json.fields.map((name, i) => [name, i]));
  const launches = json.records
    .map((r) => ({
      id: r[f.id],
      name: r[f.name],
      net: r[f.net],
      status: r[f.status], // "Go", "TBC", "TBD", "Hold", ...
      statusName: r[f.status_name],
      provider: r[f.provider],
      rocket: r[f.rocket],
      mission: r[f.mission],
      missionType: r[f.mission_type],
      orbit: r[f.orbit],
      orbitName: r[f.orbit_name],
      padId: r[f.pad_id] === null ? null : String(r[f.pad_id]),
      windowStart: r[f.window_start],
      windowEnd: r[f.window_end],
      precision: r[f.net_precision], // "Minute", "Day", "Month", "Quarter (Q1)", ...
      probability: r[f.probability], // weather "go" chance in %, or null
      webcasts: r[f.webcasts] ?? [],
      searchName: normalizeSearch(r[f.name]),
    }))
    .sort((a, b) => a.net.localeCompare(b.net));

  const pads = new Map();
  for (const [id, [name, location, lat, lon, country]] of Object.entries(json.pads)) {
    pads.set(id, { id, name, location, lat, lon, country, launches: [] });
  }
  launches.forEach((launch, i) => pads.get(launch.padId)?.launches.push(i));
  return { launches, pads };
}

// ---- Countdown and date precision ----

// Precisions where the launch time is known well enough for a countdown.
const TIMED = new Set(["Second", "Minute", "Hour"]);

// "T−2d 04:31:07" (or "T+00:12" just after the time passes).
export function countdown(netMs, nowMs = Date.now()) {
  const diff = Math.round((netMs - nowMs) / 1000);
  const sign = diff >= 0 ? "−" : "+";
  let s = Math.abs(diff);
  const days = Math.floor(s / 86_400);
  s -= days * 86_400;
  const hh = String(Math.floor(s / 3600)).padStart(2, "0");
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `T${sign}${days > 0 ? `${days}d ` : ""}${hh}:${mm}:${ss}`;
}

// What to show instead of a countdown when only the day, month, etc. is known.
export function whenLabel(launch) {
  const date = new Date(launch.net);
  if (TIMED.has(launch.precision) || !launch.precision) return null;
  const p = launch.precision;
  const month = date.toLocaleString(undefined, { month: "short", timeZone: "UTC" }); // "Dec": fits the list
  const year = date.getUTCFullYear();
  if (p === "Day" || p.startsWith("Morning") || p.startsWith("Afternoon") || p.startsWith("Night")) {
    return `NET ${date.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })}`;
  }
  if (p === "Week") return `Week of ${date.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })}`;
  if (p === "Month") return `NET ${month} ${year}`;
  // LL2 writes these as "Quarter 4" / "Half 1" (older data: "Q4", "H1").
  const quarter = p.match(/(?:Quarter\s*|Q)([1-4])/);
  if (quarter) return `Q${quarter[1]} ${year}`;
  const half = p.match(/(?:Half\s*|H)([12])/);
  if (half) return `H${half[1]} ${year}`;
  if (p.includes("Year")) return String(year);
  return `NET ${month} ${year}`;
}

export const hasCountdown = (launch) => !launch.precision || TIMED.has(launch.precision);

// ---- Planned launch direction (approximate) ----

// "Starlink Group 11-12" -> "Starlink Group 11"; "Transporter 15" ->
// "Transporter"; "Amazon Leo (LF-04)" -> "Amazon Leo".
export function missionSeries(name) {
  if (!name) return "";
  const base = name.replace(/\s*\([^)]*\)\s*$/, ""); // drop a trailing "(code)"
  if (/-\d+$/.test(base)) return base.replace(/-\d+$/, "");
  return base.replace(/\s+\d+$/, "");
}

// Missions to the ISS (51.6°): crew and cargo flights.
const ISS_PATTERN = /\b(ISS|CRS|Crew-\d|Axiom|Ax-\d|Progress|Soyuz MS|Cygnus|Dragon|Starliner|HTV|Tianzhou)\b/i;
const NOMINAL_INCLINATION = { SSO: 97.6, PO: 90 };
const DEG = Math.PI / 180;

// Inclination (degrees) for an upcoming launch, and where it came from.
// history: data/launches.js index; inclinationOf(objectIndex) -> degrees.
export function plannedInclination(launch, pad, history, inclinationOf) {
  if (history) {
    const series = missionSeries(launch.mission);
    const previous = series
      ? [...pad.historyLaunches ?? []].map((i) => history.launches[i]).find((past) => past.mission?.startsWith(series) && history.objectsOf(past).length > 0)
      : null;
    if (previous) {
      const objects = history.objectsOf(previous);
      const average = objects.reduce((sum, i) => sum + inclinationOf(i), 0) / objects.length;
      return { degrees: average, basis: `like ${previous.mission} from this pad` };
    }
  }
  const isIss = ISS_PATTERN.test(launch.mission ?? "") || ISS_PATTERN.test(launch.name ?? "");
  if (isIss) return { degrees: 51.64, basis: "ISS orbit" };
  if (NOMINAL_INCLINATION[launch.orbit]) return { degrees: NOMINAL_INCLINATION[launch.orbit], basis: `${launch.orbitName ?? launch.orbit}` };
  // The pad's most recent launch with known objects (in the last 5 years).
  if (history) {
    const cutoff = new Date(Date.now() - 5 * 365 * 86_400_000).toISOString();
    const recent = (pad.historyLaunches ?? [])
      .map((i) => history.launches[i])
      .find((past) => past.net >= cutoff && history.objectsOf(past).length > 0);
    if (recent) {
      const objects = history.objectsOf(recent);
      return { degrees: objects.reduce((sum, i) => sum + inclinationOf(i), 0) / objects.length, basis: "like this pad's recent launches" };
    }
  }
  if (onlyLaunchesSouth(pad)) return { degrees: 97.6, basis: "typical for this pad (sun-synchronous)" };
  return { degrees: Math.abs(pad.lat), basis: "due east from the pad" };
}

// Vandenberg only launches south (over the Pacific, not over land).
const onlyLaunchesSouth = (pad) => /Vandenberg/i.test(pad.location ?? "");

// Launch direction (radians from north) for a planned inclination. Polar
// orbits (80°+) and south-only pads take the southward direction.
export const plannedAzimuth = (inclinationDeg, pad) =>
  launchAzimuth(inclinationDeg * DEG, pad.lat * DEG, onlyLaunchesSouth(pad) || inclinationDeg >= 80);
