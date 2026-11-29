// Left panel: Filters / Spacecraft tabs, collapsed and expanded from the
// menu button in the top bar.
import { setupTabs } from "./controls.js";

export function setupLeftPanel() {
  const panel = document.getElementById("left-panel");
  const toggleButton = document.getElementById("left-panel-toggle");

  setupTabs(document.getElementById("left-panel-tabs"), panel);

  function setCollapsed(collapsed) {
    // Adding/removing a CSS class is how JS changes the look: the slide and
    // fade animation itself is defined in panels.css (.is-collapsed).
    panel.classList.toggle("is-collapsed", collapsed);
    // Keep screen readers in sync with what's visible.
    toggleButton.setAttribute("aria-expanded", String(!collapsed));
    panel.inert = collapsed; // collapsed panel can't be tabbed into
  }

  toggleButton.addEventListener("click", () => {
    setCollapsed(!panel.classList.contains("is-collapsed"));
  });

  return { setCollapsed };
}
