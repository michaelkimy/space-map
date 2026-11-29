// Detail card: slides in from the right while an object is selected.
// Step 1 shows the name and a short summary; step 2 adds full details and
// live telemetry.
import { OBJECT_TYPE_LABELS } from "../data/labels.js";

export function setupDetailCard({ onClose, onHideOthersChange }) {
  const card = document.getElementById("detail-card");
  const title = document.getElementById("detail-card-title");
  const subtitle = document.getElementById("detail-card-subtitle");
  const hideOthers = document.getElementById("hide-others");

  function setOpen(open) {
    card.classList.toggle("is-open", open);
    card.setAttribute("aria-hidden", String(!open));
    card.inert = !open; // closed card can't be tabbed into
  }

  // Both the × button and "Back to globe" exit the selection; the selection
  // module then closes the card (one place decides what "exit" means).
  document.getElementById("detail-card-close").addEventListener("click", onClose);
  document.getElementById("detail-card-back").addEventListener("click", onClose);
  hideOthers.addEventListener("change", () => onHideOthersChange(hideOthers.checked));

  setOpen(false);

  return {
    // Show object i from the object table.
    show(table, i) {
      title.textContent = table.names[i];
      subtitle.textContent = `#${table.ids[i]} · ${OBJECT_TYPE_LABELS[table.types[i]] ?? table.types[i]}`;
      setOpen(true);
    },
    close: () => setOpen(false),
  };
}
