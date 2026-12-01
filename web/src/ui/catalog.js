// Spacecraft catalog (left panel, "Spacecraft" tab).
//
// One card per modeled spacecraft, grouped by category. Clicking:
// - a one-of-a-kind spacecraft (ISS, Hubble) selects it
// - a constellation or a group (Starlink, Falcon 9 stages) highlights its
//   members on the globe and fades everything else; constellation cards
//   then show version chips:
//     All      -> every version in its own color, with a legend of counts
//     a version -> just that version, in the highlight color
// Clicking the active card again (or "Clear") ends the highlight. Clicking
// a highlighted dot selects it as usual; the highlight returns afterwards.
import { Color } from "cesium";
import { formatCount, ownerLabel } from "../data/labels.js";

const VERSION_COLOR_COUNT = 6; // --color-version-1 ... --color-version-6

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const CATEGORY_TITLES = {
  crewed: "Crewed spacecraft & stations",
  constellation: "Constellations",
  navigation: "Navigation",
  earth: "Weather & Earth observation",
  science: "Science",
  rocket_body: "Rocket bodies",
};

function readTokenColor(name) {
  const css = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return Color.fromCssColorString(css) ?? Color.WHITE;
}

// Most common value in a list (e.g. the usual owner of a constellation).
function mostCommon(values) {
  const counts = new Map();
  for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

// Members and display info for each catalog group.
function describeGroups(groups, table) {
  return groups.map((group) => {
    const members = [];
    for (let i = 0; i < table.count; i++) {
      const inGroup = group.kind === "constellation" ? table.constellations[i] === group.id : table.modelIds[i] === group.id;
      if (inGroup) members.push(i);
    }
    let versions = [];
    if (group.kind === "constellation") {
      versions = group.versions
        .map((v) => {
          const indices = members.filter((i) => table.versions[i] === v.version);
          const firstLaunch = indices.reduce((min, i) => (table.launchDates[i] && table.launchDates[i] < min ? table.launchDates[i] : min), "9999");
          return { ...v, indices, firstLaunch };
        })
        .filter((v) => v.indices.length > 0)
        .sort((a, b) => a.firstLaunch.localeCompare(b.firstLaunch)); // oldest first
    }
    // Card thumbnail: the group's own, or the newest version that has one.
    const thumb = group.thumb ?? [...versions].reverse().find((v) => v.thumb)?.thumb ?? null;
    const owner = mostCommon(members.map((i) => table.owners[i]));
    return { ...group, members, versions, thumb, owner };
  });
}

export function setupCatalog({ container, table, groups, objects, onSelect }) {
  const highlightColor = readTokenColor("--color-highlight");
  const versionColors = Array.from({ length: VERSION_COLOR_COUNT }, (_, k) => readTokenColor(`--color-version-${k + 1}`));
  const described = describeGroups(groups, table);
  let active = null; // { group, card, version } while a highlight is on

  container.replaceChildren(); // remove the "Loading…" placeholder

  // ---- Search ----
  const search = el("input", "text-input catalog__search");
  search.type = "search";
  search.placeholder = "Search spacecraft…";
  search.setAttribute("aria-label", "Search spacecraft");
  container.append(search);

  // ---- Highlighting ----
  function highlight(group, version) {
    const map = new Map();
    if (group.kind === "constellation" && version === null) {
      // All: each version in its own color.
      group.versions.forEach((v, k) => {
        const color = versionColors[k % VERSION_COLOR_COUNT];
        for (const i of v.indices) map.set(i, color);
      });
      // Members without a known version keep the highlight color.
      for (const i of group.members) if (!map.has(i)) map.set(i, highlightColor);
    } else {
      const indices = version === null ? group.members : group.versions.find((v) => v.version === version).indices;
      for (const i of indices) map.set(i, highlightColor);
    }
    objects.setHighlight(map);
  }

  function clearHighlight() {
    if (!active) return;
    active.card.classList.remove("is-active");
    active.card.querySelector(".catalog-card__detail")?.remove();
    active = null;
    objects.setHighlight(null);
  }

  // Chips (All + versions) and the legend, shown inside an active card.
  function renderDetail(group, card) {
    card.querySelector(".catalog-card__detail")?.remove();
    const detail = el("div", "catalog-card__detail");

    if (group.kind === "constellation") {
      const chips = el("div", "chips");
      const options = [{ label: "All", version: null }, ...group.versions.map((v) => ({ label: v.version, version: v.version }))];
      for (const option of options) {
        const chip = el("button", "chip", option.label);
        chip.setAttribute("aria-pressed", String(option.version === active.version));
        chip.addEventListener("click", (event) => {
          event.stopPropagation(); // don't toggle the card itself
          active.version = option.version;
          highlight(group, option.version);
          renderDetail(group, card);
        });
        chips.append(chip);
      }
      detail.append(chips);

      // Legend: versions with their colors (All) or the chosen version's count.
      const legend = el("ul", "legend");
      group.versions.forEach((v, k) => {
        if (active.version !== null && active.version !== v.version) return;
        const row = el("li", "legend__row");
        const swatch = el("span", "swatch");
        swatch.dataset.versionColor = active.version === null ? String((k % VERSION_COLOR_COUNT) + 1) : "highlight";
        row.append(swatch, el("span", "legend__label", v.name), el("span", "legend__count", formatCount(v.indices.length)));
        legend.append(row);
      });
      detail.append(legend);
    }

    const clear = el("button", "link-button", "Clear highlight");
    clear.addEventListener("click", (event) => {
      event.stopPropagation();
      clearHighlight();
    });
    detail.append(clear);
    card.append(detail);
  }

  function activate(group, card) {
    if (active?.card === card) {
      clearHighlight(); // clicking the active card again turns it off
      return;
    }
    clearHighlight();
    active = { group, card, version: null };
    card.classList.add("is-active");
    highlight(group, null);
    renderDetail(group, card);
  }

  // ---- Cards ----
  const cards = [];
  let currentCategory = null;
  let section = null;
  for (const group of described) {
    if (group.members.length === 0) continue; // nothing in orbit right now
    if (group.category !== currentCategory) {
      currentCategory = group.category;
      section = el("section", "catalog__section");
      section.append(el("h3", "filter-group__title", CATEGORY_TITLES[group.category] ?? group.category));
      container.append(section);
    }

    const card = el("div", "catalog-card");
    const header = el("button", "catalog-card__header");
    const thumb = el("div", "catalog-card__thumb");
    if (group.thumb) {
      const image = el("img");
      image.src = `${import.meta.env.BASE_URL}${group.thumb}`;
      image.alt = "";
      image.loading = "lazy";
      thumb.append(image);
    }
    const text = el("div", "catalog-card__text");
    const count = group.members.length;
    const meta = [group.owner ? ownerLabel(group.owner) : null, count === 1 ? "in orbit" : `${formatCount(count)} in orbit`]
      .filter(Boolean)
      .join(" · ");
    text.append(el("span", "catalog-card__name", group.name), el("span", "catalog-card__meta", meta));
    header.append(thumb, text);
    card.append(header);

    header.addEventListener("click", () => {
      if (group.kind === "model" && count === 1) {
        clearHighlight();
        onSelect(group.members[0]); // one-of-a-kind: go straight to it
      } else {
        activate(group, card);
      }
    });

    // Text the search box matches against: name plus version names.
    card.dataset.search = [group.name, ...group.versions.map((v) => `${v.version} ${v.name}`)].join(" ").toLowerCase();
    section.append(card);
    cards.push(card);
  }

  search.addEventListener("input", () => {
    const query = search.value.trim().toLowerCase();
    for (const card of cards) card.hidden = query !== "" && !card.dataset.search.includes(query);
    for (const s of container.querySelectorAll(".catalog__section")) {
      s.hidden = [...s.querySelectorAll(".catalog-card")].every((card) => card.hidden);
    }
  });

  return { clearHighlight, hasHighlight: () => active !== null };
}
