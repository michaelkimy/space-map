// One table of per-object facts, aligned with orbits.json (index i is the
// same object everywhere: points, filters, search).
//
// Built once from orbits.json + catalog.json. Plain arrays, not objects per
// row, because loops over ~30k objects run on every filter change.
import { SEARCH_ALIASES } from "./labels.js";
import { normalizeSearch } from "./textSearch.js";

export function buildObjectTable(orbits, catalog) {
  const field = (name) => catalog.fields.indexOf(name);
  const f = {
    name: field("name"),
    type: field("object_type"),
    owner: field("owner"),
    orbit: field("orbit_class"),
    constellation: field("constellation"),
    launchDate: field("launch_date"),
    launchId: field("launch_id"),
    model: field("model_id"),
    version: field("version"),
    bus: field("bus"),
  };
  const byId = new Map(catalog.records.map((record) => [record[0], record]));

  const count = orbits.records.length;
  const table = {
    count,
    ids: new Array(count),
    names: new Array(count),
    searchNames: new Array(count), // normalised (see textSearch.js), for fast search
    types: new Array(count),
    owners: new Array(count),
    orbitClasses: new Array(count),
    constellations: new Array(count), // null when not part of one
    launchDates: new Array(count), // "1998-11-20" or null
    launchIds: new Array(count), // "1998-067" or null
    modelIds: new Array(count), // "iss", "starlink_v2_mini", "generic_payload", ...
    versions: new Array(count), // "v1.5", "IIF", ... or null
    buses: new Array(count), // spacecraft platform from GCAT, e.g. "A2100", or null
    constellationInfo: catalog.constellations ?? {}, // display name/category per constellation
  };

  orbits.records.forEach((orbit, i) => {
    const id = orbit[0];
    const row = byId.get(id);
    table.ids[i] = id;
    table.names[i] = row?.[f.name] ?? orbit[1] ?? String(id);
    // Search text: the name plus any alias ("hubble" finds HST).
    const alias = SEARCH_ALIASES[id];
    table.searchNames[i] = normalizeSearch(alias ? `${table.names[i]} ${alias}` : table.names[i]);
    table.types[i] = row?.[f.type] ?? "UNKNOWN";
    table.owners[i] = row?.[f.owner] ?? null;
    table.orbitClasses[i] = row?.[f.orbit] ?? null;
    table.constellations[i] = row?.[f.constellation] ?? null;
    table.launchDates[i] = row?.[f.launchDate] ?? null;
    table.launchIds[i] = row?.[f.launchId] ?? null;
    table.modelIds[i] = row?.[f.model] ?? null;
    table.versions[i] = f.version >= 0 ? (row?.[f.version] ?? null) : null;
    table.buses[i] = f.bus >= 0 ? (row?.[f.bus] ?? null) : null;
  });
  return table;
}

// Count how many objects have each value, e.g. { LEO: 16132, GEO: 576 }.
export function countBy(values) {
  const counts = new Map();
  for (const value of values) {
    if (value != null) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}
