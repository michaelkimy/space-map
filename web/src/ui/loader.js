// Full-screen loading screen: what's happening, a progress bar, and, if
// something fatal goes wrong, a clear message with "Try again".
// The bar is a native <progress> element: we only set its value (no
// inline styles).

export function createLoader() {
  const root = document.getElementById("loader");
  const step = document.getElementById("loader-step");
  const bar = document.getElementById("loader-progress");
  const errorBox = document.getElementById("loader-error");
  const errorText = document.getElementById("loader-error-text");
  const retry = document.getElementById("loader-retry");
  retry.addEventListener("click", () => location.reload());

  return {
    setStep(text) {
      step.textContent = text;
    },
    // fraction 0..1, or null for "busy, amount unknown" (animated bar).
    setProgress(fraction) {
      if (fraction === null) bar.removeAttribute("value");
      else bar.value = Math.min(1, Math.max(0, fraction));
    },
    // Fade out, then remove from the page so it can't block clicks.
    done() {
      root.classList.add("is-done");
      root.addEventListener("transitionend", () => root.remove(), { once: true });
      setTimeout(() => root.remove(), 1500); // in case the transition doesn't fire
    },
    // Fatal problem: keep the screen up with a message and "Try again".
    fail(title, detail) {
      step.textContent = title;
      bar.hidden = true;
      errorText.textContent = detail;
      errorBox.hidden = false;
    },
  };
}
