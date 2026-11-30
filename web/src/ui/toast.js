// Small non-blocking notice above the time bar for problems that don't
// stop the site from working (e.g. satellite imagery unavailable).
// Shares the look of the "Newer orbit data is available" notice.

let timer = null;

export function showToast(message, { durationMs = 9000 } = {}) {
  const toast = document.getElementById("toast");
  document.getElementById("toast-text").textContent = message;
  toast.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (toast.hidden = true), durationMs);
}

export function setupToast() {
  document.getElementById("toast-close").addEventListener("click", () => {
    document.getElementById("toast").hidden = true;
  });
}
