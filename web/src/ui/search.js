// Search box (top bar): type a name or catalog number.
// - The globe narrows to matching objects as you type.
// - A results list shows the best matches; picking one shows only that
//   object and flies the camera to it.
import { searchObjects } from "../data/filterObjects.js";
import { OBJECT_TYPE_LABELS } from "../data/labels.js";

const DEBOUNCE_MS = 120;

export function setupSearch({ table, state, onChange, onPick }) {
  const input = document.getElementById("search-input");
  const results = document.getElementById("search-results");
  let matches = [];
  let timer = null;

  function render() {
    results.replaceChildren();
    matches = searchObjects(table, input.value);
    for (const i of matches) {
      const item = document.createElement("button");
      item.className = "search-result";
      item.setAttribute("role", "option");

      const name = document.createElement("span");
      name.className = "search-result__name";
      name.textContent = table.names[i];
      const meta = document.createElement("span");
      meta.className = "search-result__meta";
      meta.textContent = `${table.ids[i]} · ${OBJECT_TYPE_LABELS[table.types[i]] ?? table.types[i]}`;
      item.append(name, meta);

      // mousedown + preventDefault keeps focus in the input, so the list
      // doesn't close (on blur) before the click registers.
      item.addEventListener("mousedown", (event) => event.preventDefault());
      item.addEventListener("click", () => pick(i));
      results.append(item);
    }
    results.hidden = matches.length === 0 || document.activeElement !== input;
  }

  function pick(i) {
    state.pickedIndex = i;
    state.query = "";
    input.value = table.names[i];
    results.hidden = true;
    onChange();
    onPick(i);
  }

  function clear() {
    input.value = "";
    state.query = "";
    state.pickedIndex = null;
    results.hidden = true;
    onChange();
  }

  input.addEventListener("input", () => {
    state.pickedIndex = null;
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
    if (event.key === "Enter" && matches.length > 0) pick(matches[0]);
    if (event.key === "Escape") clear();
  });

  input.addEventListener("focus", render);
  input.addEventListener("blur", () => (results.hidden = true));

  return { clear };
}
