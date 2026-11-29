// City lookup for the location picker, entirely in the browser.
// cities.json (GeoNames, built by pipeline/fetch_cities.py) is only
// downloaded the first time someone uses the location box.
import { loadJson } from "./loadData.js";

let citiesPromise = null;

// Load once; later calls reuse the same promise (and the same data).
export function loadCities() {
  citiesPromise ??= loadJson("cities.json"); // `??=` assigns only if still null
  return citiesPromise;
}

// "Zürich" -> "zurich"
export const normalize = (text) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

// Best matches for what the user typed, biggest cities first.
// "portland, or" -> the name part must match, and the part after the comma
// narrows by region, region code, or country ("Oregon", "OR", "US").
export function searchCities(cities, query, limit = 6) {
  const [namePart, hintPart = ""] = query.split(",");
  const name = normalize(namePart);
  const hint = normalize(hintPart);
  if (name.length < 2) return [];

  const prefix = [];
  const contains = [];
  // Records are already sorted by population, so the first matches are the biggest.
  for (const record of cities.records) {
    const [cityName, region, country, , , , search, regionCode = ""] = record;
    const candidate = search || cityName.toLowerCase();
    const hintMatches =
      normalize(region).startsWith(hint) || country.toLowerCase().startsWith(hint) || regionCode.toLowerCase() === hint;
    if (hint && !hintMatches) continue;
    if (candidate.startsWith(name)) prefix.push(record);
    else if (prefix.length < limit && candidate.includes(name)) contains.push(record);
    if (prefix.length >= limit) break;
  }
  return [...prefix, ...contains].slice(0, limit);
}

// "San Francisco, California, US"
export const cityLabel = ([name, region, country]) => [name, region !== name ? region : "", country].filter(Boolean).join(", ");
