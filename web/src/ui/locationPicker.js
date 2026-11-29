// "Your location" control on the detail card: type a city (looked up in
// the browser) or use the browser's location. See data/location.js for
// the privacy rules.
import { cityLabel, loadCities, searchCities } from "../data/cities.js";
import { getLocation, onLocationChange, setLocation } from "../data/location.js";

const formatCoord = (lat, lon) =>
  `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? "E" : "W"}`;

export function setupLocationPicker() {
  const currentRow = document.getElementById("location-current");
  const currentLabel = document.getElementById("location-label");
  const form = document.getElementById("location-form");
  const input = document.getElementById("location-input");
  const results = document.getElementById("location-results");
  const gpsButton = document.getElementById("location-gps");
  const note = document.getElementById("location-note");
  const defaultNote = note.textContent;
  let matches = [];

  // ---- Show either the chosen location or the form ----
  function render() {
    const location = getLocation();
    currentRow.hidden = !location;
    form.hidden = Boolean(location);
    if (location) currentLabel.textContent = location.label;
  }
  onLocationChange(render);

  document.getElementById("location-change").addEventListener("click", () => {
    currentRow.hidden = true;
    form.hidden = false;
    input.value = "";
    input.focus();
  });

  // ---- City search ----
  function choose(record) {
    const [, , , lat, lon] = record;
    setLocation({ label: cityLabel(record), latDeg: lat, lonDeg: lon });
    results.hidden = true;
    note.textContent = defaultNote;
  }

  async function updateResults() {
    const cities = await loadCities(); // downloads cities.json the first time only
    matches = searchCities(cities, input.value);
    results.replaceChildren();
    for (const record of matches) {
      const item = document.createElement("button");
      item.className = "search-result";
      item.setAttribute("role", "option");
      const name = document.createElement("span");
      name.className = "search-result__name";
      name.textContent = cityLabel(record);
      item.append(name);
      item.addEventListener("mousedown", (event) => event.preventDefault()); // keep focus (see search.js)
      item.addEventListener("click", () => choose(record));
      results.append(item);
    }
    results.hidden = matches.length === 0 || document.activeElement !== input;
  }

  input.addEventListener("focus", () => {
    loadCities().catch(() => (note.textContent = "Couldn't load the city list."));
  });
  input.addEventListener("input", () => updateResults().catch(() => {}));
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && matches.length > 0) choose(matches[0]);
    if (event.key === "Escape") results.hidden = true;
  });
  input.addEventListener("blur", () => (results.hidden = true));

  // ---- Browser location ----
  // navigator.geolocation asks the browser, which asks you for permission.
  // (The browser may use its own location service to answer; we only
  // receive the coordinates, and keep them in memory.)
  gpsButton.addEventListener("click", () => {
    if (!navigator.geolocation) {
      note.textContent = "This browser can't share its location. Type a city instead.";
      return;
    }
    note.textContent = "Asking the browser for your location…";
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setLocation({ label: `My location (${formatCoord(latitude, longitude)})`, latDeg: latitude, lonDeg: longitude });
        note.textContent = defaultNote;
      },
      (error) => {
        note.textContent =
          error.code === error.PERMISSION_DENIED
            ? "Location permission was denied. Type a city instead."
            : "Couldn't get your location. Type a city instead.";
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 },
    );
  });

  render();
}
