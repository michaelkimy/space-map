// Units: everything is computed in km and km/s (CLAUDE.md rule) and only
// converted here, for display, based on the km | mi toggle.

const KM_PER_MILE = 1.609344;

let current = "km";
const listeners = new Set();

export function getUnits() {
  return current;
}

export function setUnits(units) {
  if (units === current) return;
  current = units;
  listeners.forEach((listener) => listener(units));
}

// Call `listener(units)` whenever the toggle changes.
export function onUnitsChange(listener) {
  listeners.add(listener);
}

const number = (value, digits) =>
  value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

// 408.2 km -> "408 km" or "254 mi"
export function formatDistance(km, digits = 0) {
  return current === "mi" ? `${number(km / KM_PER_MILE, digits)} mi` : `${number(km, digits)} km`;
}

// 7.66 km/s -> "7.66 km/s" or "4.76 mi/s"
export function formatSpeed(kmPerSec) {
  return current === "mi" ? `${number(kmPerSec / KM_PER_MILE, 2)} mi/s` : `${number(kmPerSec, 2)} km/s`;
}
