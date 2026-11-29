// Selecting one object ("focus mode").
//
// - Click a dot (or pick a search result) to select it.
// - The selection lives in the URL (?sat=25544), so a link opens the same view.
//   The browser's Back button steps out of the selection again.
// - Esc or "Back to globe" exits.
import { ScreenSpaceEventHandler, ScreenSpaceEventType } from "cesium";
import { isTypingInField } from "./controls.js";

const HOVER_CHECK_MS = 80; // how often to check what's under the mouse

// ---- URL helpers ----
function readSatParam() {
  const value = new URLSearchParams(location.search).get("sat");
  return value && /^\d+$/.test(value) ? Number(value) : null;
}

function writeSatParam(noradId) {
  const url = new URL(location.href);
  if (noradId === null) url.searchParams.delete("sat");
  else url.searchParams.set("sat", String(noradId));
  // pushState changes the address bar without reloading the page, and adds
  // a history entry so Back returns to the previous view.
  history.pushState({ sat: noradId }, "", url);
}

// focusOptions(index) -> { hideWithinM }: lets main.js say when a dot should
// give way to its 3D model.
// clickFirst(position) -> true if something else (e.g. a launch pad) handled
// the click; hoverFirst(position) -> true if something else is under the mouse.
export function setupSelection({
  viewer,
  table,
  objects,
  onChange,
  focusOptions = () => ({ hideWithinM: 0 }),
  clickFirst = () => false,
  hoverFirst = () => false,
}) {
  let selected = null;

  function apply(index, { updateUrl }) {
    if (index === selected) return;
    selected = index;
    objects.setFocus(index, { hideWithinM: index !== null ? focusOptions(index).hideWithinM : 0 });
    if (updateUrl) writeSatParam(index === null ? null : table.ids[index]);
    onChange(index);
  }

  const select = (index) => apply(index, { updateUrl: true });
  const clear = () => apply(null, { updateUrl: true });

  // ---- Clicks on the globe ----
  // ScreenSpaceEventHandler is Cesium's way to listen for mouse/touch input
  // on the 3D canvas (like addEventListener, but it knows about the scene).
  const handler = new ScreenSpaceEventHandler(viewer.scene.canvas);
  handler.setInputAction((click) => {
    if (clickFirst(click.position)) return;
    const index = objects.pickIndex(click.position);
    if (index !== null) select(index);
    // Clicking empty space keeps the selection (easy to do by accident
    // while dragging the globe); Esc or "Back to globe" exits.
  }, ScreenSpaceEventType.LEFT_CLICK);

  // Cesium zooms to/tracks entities on double-click by default; we handle
  // selection ourselves, so turn that off.
  viewer.cesiumWidget.screenSpaceEventHandler.removeInputAction(ScreenSpaceEventType.LEFT_DOUBLE_CLICK);

  // ---- Pointer cursor over dots ----
  // Picking renders a tiny extra frame, so check at most every 80 ms
  // instead of on every mouse movement ("throttling").
  let lastMove = null;
  let hoverTimer = null;
  handler.setInputAction((movement) => {
    lastMove = movement.endPosition;
    if (hoverTimer) return;
    hoverTimer = setTimeout(() => {
      hoverTimer = null;
      viewer.container.classList.toggle("is-pointing", hoverFirst(lastMove) || objects.pickIndex(lastMove) !== null);
    }, HOVER_CHECK_MS);
  }, ScreenSpaceEventType.MOUSE_MOVE);

  // ---- Keyboard and browser history ----
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && selected !== null && !isTypingInField(event)) {
      clear();
      // One Esc does one thing: stop later Esc handlers (e.g. the catalog's
      // "clear highlight") from also running for this key press.
      event.stopImmediatePropagation();
    }
  });

  // Back/Forward buttons: follow whatever the URL now says.
  window.addEventListener("popstate", () => {
    const id = readSatParam();
    apply(id === null ? null : (objects.indexOf(id) ?? null), { updateUrl: false });
  });

  // ---- Opening a shared link (?sat=...) ----
  const initialId = readSatParam();
  if (initialId !== null) {
    const index = objects.indexOf(initialId);
    if (index !== undefined) apply(index, { updateUrl: false });
    else console.warn(`?sat=${initialId}: no such object in the current data.`);
  }

  return {
    select,
    clear,
    getSelected: () => selected,
  };
}
