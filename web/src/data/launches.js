// Launch history (launches.json, from Launch Library 2 via the pipeline),
// linked to launch pads and to the objects each launch put in orbit.
//
// The links are built here, in the browser, from data already loaded:
// - pads: from each launch's pad id (launches.json "pads" has their
//   names and coordinates)
// - objects: a launch's COSPAR designator (e.g. "2024-047") equals the
//   launch_id of every catalog object it delivered ("2024-047A", "...B")
import { loadJson } from "./loadData.js";
import { normalizeSearch } from "./textSearch.js";

let launchesPromise = null;

// Load once (Launches mode loads it the first time it's opened).
export function loadLaunches() {
  launchesPromise ??= loadJson("launches.json");
  return launchesPromise;
}

// launches.json "flight" column: [landings, timeline] or null.
//   landings: [[stage, attempt, success, type, downrangeKm, location], ...]
//     type: "ASDS" (droneship), "RTLS" (back at the launch site), "Ocean", ...
//   timeline: [[seconds after liftoff, event name], ...], e.g. [500, "Stage 1 Landing"]
function flightOf(flight) {
  if (!flight) return { landings: null, timeline: null };
  const [landings, timeline] = flight;
  return {
    landings: landings.map(([stage, attempt, success, type, downrangeKm, location]) => ({
      stage, attempt, success, type, downrangeKm, location,
    })),
    timeline: timeline.map(([sec, name]) => ({ sec, name })),
  };
}

// launchesJson: launches.json; table: data/objectTable.js.
export function buildLaunchIndex(launchesJson, table) {
  const f = Object.fromEntries(launchesJson.fields.map((name, i) => [name, i]));
  const launches = launchesJson.records.map((r) => ({
    id: r[f.id],
    name: r[f.name],
    net: r[f.net], // launch time, ISO UTC
    status: r[f.status], // "Success", "Failure", "Partial Failure", ...
    statusName: r[f.status_name],
    provider: r[f.provider],
    rocket: r[f.rocket],
    mission: r[f.mission],
    missionType: r[f.mission_type],
    orbit: r[f.orbit], // "LEO", "SSO", "GTO", ...
    orbitName: r[f.orbit_name],
    padId: r[f.pad_id] === null ? null : String(r[f.pad_id]),
    designator: r[f.designator],
    // Flight details (launches since 2015, from Launch Library's detailed
    // data; null if not fetched): booster landings and the event timeline.
    ...flightOf(f.flight === undefined ? null : r[f.flight]),
    // "Long March 6A | Yaogan 50-04" already holds rocket and mission.
    searchName: normalizeSearch(`${r[f.name]} ${r[f.designator] ?? ""}`),
  }));
  const byId = new Map(launches.map((launch, i) => [launch.id, i]));

  // Pads, each with its launches newest first.
  const pads = new Map();
  for (const [id, [name, location, lat, lon, country]] of Object.entries(launchesJson.pads)) {
    pads.set(id, { id, name, location, lat, lon, country, launches: [], searchName: normalizeSearch(`${name} ${location}`) });
  }
  launches.forEach((launch, i) => pads.get(launch.padId)?.launches.push(i));
  for (const pad of pads.values()) pad.launches.sort((a, b) => launches[b].net.localeCompare(launches[a].net));

  // Launch designator -> indices of catalog objects still in orbit.
  const objectsByDesignator = new Map();
  table.launchIds.forEach((launchId, i) => {
    if (!launchId) return;
    if (!objectsByDesignator.has(launchId)) objectsByDesignator.set(launchId, []);
    objectsByDesignator.get(launchId).push(i);
  });

  return {
    launches,
    pads,
    byId, // launch id -> index in `launches`
    // Objects from this launch that are still in orbit (payloads first).
    objectsOf(launch) {
      const indices = (launch.designator && objectsByDesignator.get(launch.designator)) || [];
      const rank = { PAYLOAD: 0, "ROCKET BODY": 1, DEBRIS: 2, UNKNOWN: 3 };
      return [...indices].sort((a, b) => (rank[table.types[a]] ?? 9) - (rank[table.types[b]] ?? 9));
    },
  };
}

// A launch's display title: its mission name, except for placeholders like
// "Unknown Payload", where the rocket says more ("Kinetica 1 launch").
const PLACEHOLDER_MISSION = /^unknown( payload)?$/i;
export function launchTitle(launch) {
  const mission = launch.mission?.trim();
  if (!mission) return launch.name;
  if (PLACEHOLDER_MISSION.test(mission)) return launch.rocket ? `${launch.rocket} launch` : launch.name;
  return mission;
}
