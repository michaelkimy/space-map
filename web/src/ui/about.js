// About panel: what the site is, accuracy notes, privacy, and credits.
// Opened from the logo; Esc or the close button closes it.

const updatedFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function setupAbout() {
  const panel = document.getElementById("about");
  const setOpen = (open) => {
    panel.hidden = !open;
    if (open) panel.querySelector("button").focus();
  };
  document.getElementById("about-open").addEventListener("click", () => setOpen(panel.hidden));
  document.getElementById("about-close").addEventListener("click", () => setOpen(false));

  // Capture phase: Esc closes this panel before anything else reacts.
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && !panel.hidden) {
        setOpen(false);
        event.stopImmediatePropagation();
        event.preventDefault();
      }
    },
    true,
  );

  return {
    // Fill in when the orbit data was generated (orbits.json "generated").
    setUpdated(isoTime) {
      document.getElementById("about-updated").textContent = `Orbit data last updated: ${updatedFormat.format(new Date(isoTime))}.`;
    },
  };
}
