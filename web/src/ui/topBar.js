// Top bar: mode tabs, search box, Photoreal/Data and km/mi toggles.
// Their effects come through the callbacks below.
import { isTypingInField, setupSegmented, setupTabs } from "./controls.js";

export function setupTopBar({ onModeChange, onViewModeChange, onUnitsChange } = {}) {
  const modeTabs = setupTabs(document.getElementById("mode-tabs"), null, onModeChange);
  setupSegmented(document.getElementById("view-mode-toggle"), onViewModeChange);
  setupSegmented(document.getElementById("units-toggle"), onUnitsChange);

  // "/" jumps to the search box (a common web-app shortcut).
  const search = document.getElementById("search-input");
  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && !isTypingInField(event)) {
      event.preventDefault(); // stop the "/" from being typed into the box
      search.focus();
    }
    // Esc while in the search box leaves it.
    if (event.key === "Escape" && event.target === search) {
      search.blur();
    }
  });

  // Lets keyboard shortcuts switch modes as if the tab were clicked.
  return { selectMode: (mode) => modeTabs.select(mode) };
}
