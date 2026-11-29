// Filter logic: which objects are shown, given the filter panel and search.
//
// Two kinds of filter groups:
// - "include" groups (type, orbit): every option starts checked; unchecking
//   one hides those objects.
// - "narrow" groups (constellation, owner): nothing selected = no limit;
//   selecting options shows only objects matching one of them.
// Groups combine with AND: an object must pass every group.

export function createFilterState(table) {
  return {
    types: new Set(table.types), // include: all types on
    orbits: new Set(table.orbitClasses.filter(Boolean)),
    constellations: new Set(), // narrow: empty = any
    owners: new Set(),
    query: "", // search text
    pickedIndex: null, // a single object chosen from search results
  };
}

// Does object i match the search text? Name contains it, or the catalog
// number starts with it (so "255" finds 25544).
export function matchesQuery(table, i, query) {
  if (!query) return true;
  if (table.searchNames[i].includes(query)) return true;
  return /^\d+$/.test(query) && String(table.ids[i]).startsWith(query);
}

// Fill `mask` (Uint8Array, 1 = show) and return how many objects are shown.
export function computeMask(table, state, mask) {
  if (state.pickedIndex !== null) {
    mask.fill(0);
    mask[state.pickedIndex] = 1;
    return 1;
  }

  const query = state.query.trim().toLowerCase();
  const anyConstellation = state.constellations.size === 0;
  const anyOwner = state.owners.size === 0;
  let shown = 0;

  for (let i = 0; i < table.count; i++) {
    const pass =
      state.types.has(table.types[i]) &&
      (table.orbitClasses[i] === null || state.orbits.has(table.orbitClasses[i])) &&
      (anyConstellation || state.constellations.has(table.constellations[i])) &&
      (anyOwner || state.owners.has(table.owners[i])) &&
      matchesQuery(table, i, query);
    mask[i] = pass ? 1 : 0;
    if (pass) shown++;
  }
  return shown;
}

// Search results list: up to `limit` matches, exact catalog number first,
// then names that start with the query, then names that contain it.
export function searchObjects(table, query, limit = 8) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const exact = [];
  const prefix = [];
  const contains = [];
  for (let i = 0; i < table.count; i++) {
    if (String(table.ids[i]) === q) exact.push(i);
    else if (table.searchNames[i].startsWith(q)) prefix.push(i);
    else if (matchesQuery(table, i, q)) contains.push(i);
    if (exact.length + prefix.length >= limit) break; // enough good matches
  }
  return [...exact, ...prefix, ...contains].slice(0, limit);
}
