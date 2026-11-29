// The user's location, for pass predictions.
//
// Privacy (CLAUDE.md "User location"): it lives only in the variable below.
// It is never saved (no cookies, no localStorage) and never sent anywhere;
// city lookup happens in the browser against our own cities.json. Reloading
// the page forgets it.

let current = null; // { label, latDeg, lonDeg }
const listeners = new Set();

export const getLocation = () => current;

export function setLocation(location) {
  current = location;
  listeners.forEach((listener) => listener(location));
}

export function onLocationChange(listener) {
  listeners.add(listener);
}
