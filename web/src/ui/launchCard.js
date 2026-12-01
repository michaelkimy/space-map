// Launch details card (Launches mode): slides in on the right, like the
// object detail card. Shows the launch, and the objects it put in orbit
// that are still there (click one to select it).
import { launchTitle } from "../data/launches.js";
import { OBJECT_TYPE_LABELS } from "../data/labels.js";
import { statusKind } from "./launchesPanel.js";
import { writeLaunchParam } from "./launchUrl.js";
import { setupSegmented } from "./controls.js";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });
const OBJECT_LIST_LIMIT = 50;

export function setupLaunchCard({ onClose, onObjectClick, onReplay }) {
  const card = document.getElementById("launch-card");
  const title = document.getElementById("launch-card-title");
  const subtitle = document.getElementById("launch-card-subtitle");
  const body = document.getElementById("launch-card-body");

  // Opening puts the launch in the URL; closing an open card takes it out.
  // (Only an open card clears it, so the initial setOpen(false) below
  // doesn't erase a ?launch= link before main.js has read it.)
  function setOpen(open, launchId = null) {
    const wasOpen = card.classList.contains("is-open");
    if (open) writeLaunchParam(launchId);
    else if (wasOpen) writeLaunchParam(null);
    card.classList.toggle("is-open", open);
    card.setAttribute("aria-hidden", String(!open));
    card.inert = !open;
  }
  document.getElementById("launch-card-close").addEventListener("click", onClose);
  setOpen(false);
  let replayStatus = null; // element, recreated per launch
  // Inside it: the live readout (rebuilt 4x a second) and the event timeline
  // (built once per replay, so its buttons aren't replaced mid-click).
  let replayLive = null;
  let replayFollow = null;
  let replayTimeline = null;

  return {
    // launch: from data/launches.js; pad: its pad; objects: object indices.
    show(launch, pad, objects, table) {
      title.textContent = launchTitle(launch);
      subtitle.textContent = launch.rocket ?? "";

      const badge = el("span", "badge", launch.statusName ?? launch.status ?? "Unknown");
      badge.dataset.kind = statusKind(launch.status);

      const details = el("dl", "details");
      const rows = [
        ["Date", dateTimeFormat.format(new Date(launch.net))],
        ["Provider", launch.provider],
        ["Pad", pad ? `${pad.name}, ${pad.location}` : null],
        ["Mission type", launch.missionType],
        ["Target orbit", launch.orbitName],
        ["COSPAR ID", launch.designator],
      ];
      for (const [label, value] of rows) {
        if (!value) continue;
        details.append(el("dt", "details__label", label), el("dd", "details__value", value));
      }

      const objectsTitle = el("h3", "section-title", `In orbit from this launch (${objects.length})`);
      const list = el("div", "launch-list");
      if (objects.length === 0) {
        list.append(el("p", "passes__message", "None of its objects are in orbit now (or they're classified, or not yet cataloged)."));
      }
      for (const i of objects.slice(0, OBJECT_LIST_LIMIT)) {
        const row = el("button", "launch-row");
        const text = el("span", "launch-row__text");
        text.append(el("span", "launch-row__title", table.names[i]), el("span", "launch-row__meta", `#${table.ids[i]} · ${OBJECT_TYPE_LABELS[table.types[i]] ?? ""}`));
        row.append(text);
        row.addEventListener("click", () => onObjectClick(i));
        list.append(row);
      }
      if (objects.length > OBJECT_LIST_LIMIT) {
        list.append(el("p", "passes__message", `…and ${objects.length - OBJECT_LIST_LIMIT} more.`));
      }

      // Replay: button, then a live readout while it runs.
      const replayButton = el("button", "text-button replay-button", "Replay launch");
      replayButton.addEventListener("click", () => onReplay(launch));
      replayStatus = el("div", "replay-status");
      replayLive = el("div", "replay-status__live");
      replayFollow = el("div", "camera-mode replay-follow");
      replayFollow.hidden = true;
      replayTimeline = el("ol", "replay-timeline");
      replayTimeline.setAttribute("aria-label", "Flight events");
      replayStatus.append(replayLive, replayFollow, replayTimeline);
      replayStatus.hidden = true;

      body.replaceChildren(badge, replayButton, replayStatus, details, objectsTitle, list);
      setOpen(true, launch.id);
    },
    // Live replay readout (null hides it).
    setReplayStatus(status) {
      if (!replayStatus) return;
      replayStatus.hidden = !status;
      if (!status) {
        replayTimeline.replaceChildren();
        replayFollow.hidden = true;
        return;
      }
      replayLive.replaceChildren(
        el("span", "replay-status__clock", status.clock),
        el("span", "replay-status__phase", status.phase),
        el("span", "replay-status__numbers", status.numbers),
        el("span", "replay-status__note", status.note),
      );
    },
    // events: [{ clock: "T+02:40", label: "Stage separation", onClick }].
    // Each row is a button: clicking jumps the replay to just before it.
    setReplayTimeline(events) {
      if (!replayTimeline) return;
      replayTimeline.replaceChildren(
        ...events.map(({ clock, label, onClick }) => {
          const item = el("li", "replay-timeline__item");
          const button = el("button", "replay-timeline__button");
          button.append(el("span", "replay-timeline__clock", clock), el("span", "replay-timeline__label", label));
          button.title = "Jump to this moment";
          button.addEventListener("click", onClick);
          item.append(button);
          return item;
        }),
      );
    },
    // "Follow: Second stage | Booster" (only when a booster lands). Built
    // once per replay, like the timeline. onChange("stage" | "booster").
    setReplayFollow(enabled, onChange) {
      if (!replayFollow) return;
      replayFollow.hidden = !enabled;
      if (!enabled) return;
      const group = el("div", "segmented");
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", "Camera follows");
      for (const [value, label] of [["stage", "Second stage"], ["booster", "Booster"]]) {
        const option = el("button", "segmented__option", label);
        option.dataset.value = value;
        option.setAttribute("aria-pressed", String(value === "stage"));
        group.append(option);
      }
      replayFollow.replaceChildren(el("span", "camera-mode__label", "Follow"), group);
      setupSegmented(group, onChange);
    },
    // Highlight event `current` (index): earlier ones "done", later "next".
    markReplayEvent(current) {
      if (!replayTimeline) return;
      [...replayTimeline.children].forEach((item, i) => {
        item.dataset.state = i < current ? "done" : i === current ? "current" : "next";
        if (i === current) item.setAttribute("aria-current", "step");
        else item.removeAttribute("aria-current");
      });
    },
    // Upcoming launch: big countdown (returned so Upcoming mode can tick it),
    // window, weather, planned direction, and webcast links.
    showUpcoming(launch, pad, { when, direction }) {
      title.textContent = launchTitle(launch);
      subtitle.textContent = launch.rocket ?? "";

      const clock = el("div", "upcoming-countdown", when);
      const badge = el("span", "badge", launch.statusName ?? launch.status ?? "");
      badge.dataset.kind = upcomingStatusKind(launch.status);

      const details = el("dl", "details");
      const windowText =
        launch.windowStart && launch.windowEnd && launch.windowStart !== launch.windowEnd
          ? `${dateTimeFormat.format(new Date(launch.windowStart))} – ${timeFormat.format(new Date(launch.windowEnd))}`
          : null;
      const rows = [
        ["Launch time", dateTimeFormat.format(new Date(launch.net))],
        ["Window", windowText],
        ["Provider", launch.provider],
        ["Pad", pad ? `${pad.name}, ${pad.location}` : null],
        ["Mission type", launch.missionType],
        ["Target orbit", launch.orbitName],
        ["Weather", launch.probability !== null && launch.probability !== undefined ? `${launch.probability}% chance of good weather` : null],
        ["Direction", direction ? `${Math.round(direction.azimuthDeg)}° from north (approximate: ${direction.basis})` : null],
      ];
      for (const [label, value] of rows) {
        if (!value) continue;
        details.append(el("dt", "details__label", label), el("dd", "details__value", value));
      }

      const parts = [clock, badge, details];
      if (launch.webcasts.length) {
        parts.push(el("h3", "section-title", "Watch"));
        const links = el("div", "launch-list");
        for (const url of launch.webcasts) {
          const link = el("a", "launch-row");
          link.href = url;
          link.target = "_blank"; // opens the stream in a new tab
          link.rel = "noopener";
          const text = el("span", "launch-row__text");
          text.append(el("span", "launch-row__title", new URL(url).hostname.replace(/^www\./, "")), el("span", "launch-row__meta", url));
          link.append(text);
          links.append(link);
        }
        parts.push(links);
      }
      body.replaceChildren(...parts);
      replayStatus = null;
      setOpen(true, launch.id);
      return clock;
    },
    close: () => setOpen(false),
    isOpen: () => card.classList.contains("is-open"),
  };
}

// Upcoming status -> badge style: Go = green, TBC = amber, Hold = red.
export function upcomingStatusKind(status) {
  if (status === "Go") return "success";
  if (status === "TBC") return "partial";
  if (status === "Hold") return "failure";
  return "other";
}
