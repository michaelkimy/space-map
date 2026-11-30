// Search box (top bar): type a name, catalog number, launch, or pad.
// - The globe narrows to matching objects as you type.
// - A results list shows the best matches: objects first, then what the
//   other `sources` find (upcoming launches, past launches, launch pads).
//   Picking an object selects it; picking a launch or pad opens it in its
//   mode. Either way the search clears, so the other objects come back.
//
// A source is { load() -> Promise, results(query) -> [{ title, meta, pick }] }.
// Launch data is only downloaded once you start typing (load), and the list
// refreshes when it arrives.
import { searchObjects } from "../data/filterObjects.js";
import { OBJECT_TYPE_LABELS } from "../data/labels.js";
import { normalizeSearch } from "../data/textSearch.js";

const DEBOUNCE_MS = 120;
const OBJECT_LIMIT = 6;

export function setupSearch({ table, state, onChange, onPick, sources = [] }) {
  const input = document.getElementById("search-input");
  const results = document.getElementById("search-results");
  let picks = []; // one function per result row, in order (Enter takes the first)
  let timer = null;
  let sourcesRequested = false;

  function addRow(title, metaText, onSelect) {
    const item = document.createElement("button");
    item.className = "search-result";
    item.setAttribute("role", "option");

    const name = document.createElement("span");
    name.className = "search-result__name";
    name.textContent = title;
    const meta = document.createElement("span");
    meta.className = "search-result__meta";
    meta.textContent = metaText;
    item.append(name, meta);

    // mousedown + preventDefault keeps focus in the input, so the list
    // doesn't close (on blur) before the click registers.
    item.addEventListener("mousedown", (event) => event.preventDefault());
    item.addEventListener("click", () => pick(onSelect));
    results.append(item);
    picks.push(onSelect);
  }

  function render() {
    results.replaceChildren();
    picks = [];
    for (const i of searchObjects(table, input.value, OBJECT_LIMIT)) {
      addRow(table.names[i], `${table.ids[i]} · ${OBJECT_TYPE_LABELS[table.types[i]] ?? table.types[i]}`, () => onPick(i));
    }
    const query = normalizeSearch(input.value);
    if (query) {
      for (const source of sources) {
        for (const result of source.results(query)) addRow(result.title, result.meta, result.pick);
      }
    }
    results.hidden = picks.length === 0 || document.activeElement !== input;
  }

  // The first time someone types, fetch the launch data in the background;
  // Promise.allSettled waits for every source, even if one fails.
  function loadSources() {
    if (sourcesRequested) return;
    sourcesRequested = true;
    Promise.allSettled(sources.map((source) => source.load())).then((outcomes) => {
      if (outcomes.some((o) => o.status === "rejected")) sourcesRequested = false; // try again next time
      if (input.value) render();
    });
  }

  function pick(onSelect) {
    clearTimeout(timer);
    state.query = "";
    input.value = "";
    results.hidden = true;
    input.blur();
    onChange();
    onSelect();
  }

  function clear() {
    input.value = "";
    state.query = "";
    results.hidden = true;
    onChange();
  }

  input.addEventListener("input", () => {
    loadSources();
    render();
    // "Debounce": wait until typing pauses before re-filtering ~30k points,
    // instead of re-filtering on every single keystroke.
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.query = input.value;
      onChange();
    }, DEBOUNCE_MS);
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && picks.length > 0) pick(picks[0]);
    if (event.key === "Escape") clear();
  });

  input.addEventListener("focus", render);
  input.addEventListener("blur", () => (results.hidden = true));

  return { clear };
}
