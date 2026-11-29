// Filters tab of the left panel: object type, orbit, constellation, owner,
// with counts and a "Showing X of Y" summary.
//
// The options come from the data (which constellations/owners exist), so
// this module builds the checkboxes in JavaScript with document.createElement
// instead of writing them in index.html. You'll see this pattern whenever
// UI depends on loaded data.
import { countBy } from "../data/objectTable.js";
import { createFilterState } from "../data/filterObjects.js";
import { OBJECT_TYPE_LABELS, ORBIT_CLASS_LABELS, formatCount, ownerLabel } from "../data/labels.js";

const OWNER_PREVIEW = 10; // owners listed before "Show all"

// Small helper: create an element with a class and optional text.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function setupFilters(container, table, state, onChange) {
  container.replaceChildren(); // remove the "Loading…" placeholder
  const syncers = []; // functions that update checkboxes from `state` (used by Reset)

  // ---- Summary + Reset ----
  const header = el("div", "filter-header");
  const summary = el("p", "filter-summary");
  const resetButton = el("button", "link-button", "Reset");
  header.append(summary, resetButton);
  container.append(header);

  // ---- One checkbox row ----
  function checkRow({ label, count, swatch, isChecked, onToggle }) {
    const row = el("label", "check-row");
    const input = el("input", "check-row__input");
    input.type = "checkbox";
    input.checked = isChecked();
    input.addEventListener("change", () => {
      onToggle(input.checked);
      onChange();
    });
    row.append(input, el("span", "check-row__box"));
    if (swatch) {
      const dot = el("span", "swatch");
      dot.dataset.type = swatch; // color comes from CSS: .swatch[data-type="..."]
      row.append(dot);
    }
    row.append(el("span", "check-row__label", label), el("span", "check-row__count", formatCount(count)));
    syncers.push(() => (input.checked = isChecked()));
    return row;
  }

  // ---- One group of rows ----
  // kind "include": a Set of enabled values, all on by default.
  // kind "narrow":  a Set of selected values, empty = any.
  function group({ title, set, kind, options, preview = Infinity }) {
    const section = el("section", "filter-group");
    const heading = el("h3", "filter-group__title", title);
    const hint = el("span", "filter-group__hint");
    heading.append(hint);
    const updateHint = () => (hint.textContent = kind === "narrow" && set.size === 0 ? "Any" : "");
    syncers.push(updateHint);
    updateHint();
    section.append(heading);

    const list = el("div", "filter-group__list");
    options.forEach((option, index) => {
      const row = checkRow({
        label: option.label,
        count: option.count,
        swatch: option.swatch,
        isChecked: () => set.has(option.value),
        onToggle: (checked) => {
          if (checked) set.add(option.value);
          else set.delete(option.value);
          updateHint();
        },
      });
      if (index >= preview) row.classList.add("is-extra"); // hidden until "Show all"
      list.append(row);
    });
    section.append(list);

    if (options.length > preview) {
      const more = el("button", "link-button", `Show all ${options.length}`);
      more.addEventListener("click", () => {
        const expanded = list.classList.toggle("is-expanded");
        more.textContent = expanded ? "Show fewer" : `Show all ${options.length}`;
      });
      section.append(more);
    }
    container.append(section);
  }

  // Options sorted by count, biggest first.
  const sortedOptions = (values, label) =>
    [...countBy(values)].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, count, label: label(value) }));

  const typeCounts = countBy(table.types);
  group({
    title: "Object type",
    set: state.types,
    kind: "include",
    options: Object.keys(OBJECT_TYPE_LABELS)
      .filter((type) => typeCounts.has(type))
      .map((type) => ({ value: type, count: typeCounts.get(type), label: OBJECT_TYPE_LABELS[type], swatch: type })),
  });

  const orbitCounts = countBy(table.orbitClasses);
  group({
    title: "Orbit",
    set: state.orbits,
    kind: "include",
    options: Object.keys(ORBIT_CLASS_LABELS)
      .filter((orbit) => orbitCounts.has(orbit))
      .map((orbit) => ({ value: orbit, count: orbitCounts.get(orbit), label: ORBIT_CLASS_LABELS[orbit] })),
  });

  group({
    title: "Constellation",
    set: state.constellations,
    kind: "narrow",
    options: sortedOptions(table.constellations, (c) => table.constellationInfo[c]?.display_name ?? c),
  });

  group({
    title: "Country / owner",
    set: state.owners,
    kind: "narrow",
    options: sortedOptions(table.owners, ownerLabel),
    preview: OWNER_PREVIEW,
  });

  // ---- Reset: back to defaults ----
  resetButton.addEventListener("click", () => {
    const fresh = createFilterState(table);
    for (const key of ["types", "orbits", "constellations", "owners"]) {
      state[key].clear();
      fresh[key].forEach((value) => state[key].add(value));
    }
    syncers.forEach((sync) => sync());
    onChange();
  });

  return {
    setSummary(shown) {
      summary.textContent = `Showing ${formatCount(shown)} of ${formatCount(table.count)}`;
    },
  };
}
