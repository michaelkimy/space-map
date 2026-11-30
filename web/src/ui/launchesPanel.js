// Left panel in Launches mode: the busiest pads, or one pad's launches.
import { formatCount } from "../data/labels.js";
import { launchTitle } from "../data/launches.js";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const dateFormat = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" });

// Status -> badge style (colors in styles/launches.css).
export function statusKind(status) {
  if (!status) return "other";
  const s = status.toLowerCase();
  if (s.startsWith("success")) return "success";
  if (s.includes("partial")) return "partial";
  if (s.includes("fail")) return "failure";
  return "other";
}

const TOP_PADS = 25;

export function setupLaunchesPanel({ container, onPadClick, onLaunchClick }) {
  let index = null;

  function showOverview() {
    const pads = [...index.pads.values()].filter((p) => p.launches.length).sort((a, b) => b.launches.length - a.launches.length);
    const total = index.launches.length;
    container.replaceChildren(
      el("p", "filter-summary", `${formatCount(total)} launches from ${pads.length} pads`),
      el("p", "panel-hint", "Click a pad on the globe, or pick one below."),
      el("h3", "filter-group__title", "Busiest pads"),
    );
    const list = el("div", "launch-list");
    for (const pad of pads.slice(0, TOP_PADS)) {
      const row = el("button", "launch-row");
      const text = el("span", "launch-row__text");
      text.append(el("span", "launch-row__title", pad.name), el("span", "launch-row__meta", pad.location ?? ""));
      row.append(text, el("span", "launch-row__count", formatCount(pad.launches.length)));
      row.addEventListener("click", () => onPadClick(pad));
      list.append(row);
    }
    container.append(list);
  }

  function showPad(pad) {
    const back = el("button", "link-button", "← All pads");
    back.addEventListener("click", () => onPadClick(null));
    container.replaceChildren(
      back,
      el("h3", "launch-pad__name", pad.name),
      el("p", "launch-pad__location", `${pad.location ?? ""} · ${formatCount(pad.launches.length)} launches`),
    );
    const list = el("div", "launch-list");
    for (const i of pad.launches) {
      const launch = index.launches[i];
      const row = el("button", "launch-row");
      const text = el("span", "launch-row__text");
      text.append(
        el("span", "launch-row__title", launchTitle(launch)),
        el("span", "launch-row__meta", `${dateFormat.format(new Date(launch.net))} · ${launch.rocket ?? ""}`),
      );
      const badge = el("span", "badge", launch.status ?? "");
      badge.dataset.kind = statusKind(launch.status);
      row.append(text, badge);
      row.addEventListener("click", () => onLaunchClick(i));
      list.append(row);
    }
    container.append(list);
  }

  return {
    setIndex(newIndex) {
      index = newIndex;
      showOverview();
    },
    showPad(pad) {
      if (!index) return;
      if (pad) showPad(pad);
      else showOverview();
    },
  };
}
