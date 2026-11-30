// Keyboard shortcuts, the "?" shortcuts panel, and the first-visit hint.
//
//   Space  play / pause          L  back to live
//   1 2 3  Live / Launches / Upcoming
//   /      search                Esc  back / close
//   ?      this list
//
// Single-key shortcuts are ignored while typing in a text field, and when
// Cmd/Ctrl/Alt is held (so browser shortcuts like Cmd+L still work).
import { isTypingInField } from "./controls.js";

export function setupShortcuts({ selectMode, goLive }) {
  const panel = document.getElementById("shortcuts");
  const hint = document.getElementById("first-hint");
  const playButton = document.getElementById("play-pause");

  const setPanel = (open) => {
    panel.hidden = !open;
    if (open) panel.querySelector("button").focus();
  };
  document.getElementById("shortcuts-close").addEventListener("click", () => setPanel(false));
  document.getElementById("shortcuts-open").addEventListener("click", () => setPanel(panel.hidden));

  // Capture phase (the `true` below): this runs before the other Esc
  // handlers, so Esc closes the shortcuts panel first and stops there.
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && !panel.hidden) {
        setPanel(false);
        event.stopImmediatePropagation();
        event.preventDefault();
      }
    },
    true,
  );

  document.addEventListener("keydown", (event) => {
    if (isTypingInField(event) || event.metaKey || event.ctrlKey || event.altKey) return;
    const actions = {
      " ": () => playButton.click(),
      l: goLive,
      L: goLive,
      1: () => selectMode("live"),
      2: () => selectMode("launches"),
      3: () => selectMode("upcoming"),
      "?": () => setPanel(panel.hidden),
    };
    const action = actions[event.key];
    if (!action) return;
    // Don't let Space also "click" a focused button or scroll the page.
    event.preventDefault();
    action();
  });

  // ---- First-visit hint ----
  // Shown once the loading screen is gone; fades on the first click on the
  // globe or key press. Nothing is saved, so it shows on every fresh load.
  function dismissHint() {
    hint.classList.add("is-gone");
    window.removeEventListener("pointerdown", dismissHint, true);
    window.removeEventListener("keydown", dismissHint, true);
  }
  return {
    showHint() {
      hint.hidden = false;
      window.addEventListener("pointerdown", dismissHint, true);
      window.addEventListener("keydown", dismissHint, true);
    },
  };
}
