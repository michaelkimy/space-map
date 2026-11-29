// Detail card: slides in from the right when something is selected.
// Phase 3 opens it on click; until then, a dev-only shortcut (see main.js).

export function setupDetailCard() {
  const card = document.getElementById("detail-card");
  const closeButton = document.getElementById("detail-card-close");

  function setOpen(open) {
    card.classList.toggle("is-open", open);
    card.setAttribute("aria-hidden", String(!open));
    card.inert = !open; // closed card can't be tabbed into
  }

  const isOpen = () => card.classList.contains("is-open");

  closeButton.addEventListener("click", () => setOpen(false));

  // Esc closes the card (PLAN.md: "Esc or 'Back to globe' exits").
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen()) setOpen(false);
  });

  setOpen(false);

  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!isOpen()),
  };
}
