// "Visible passes" list on the detail card.
//
// Recomputed whenever the selected object or the location changes. Each
// pass has a "Watch" button that jumps the time bar to just before the
// pass, so you can see it happen (the tracking camera follows along).
import { JulianDate } from "cesium";
import { getLocation, onLocationChange } from "../data/location.js";
import { predictPasses } from "../data/passes.js";
import { config } from "../config.js";

const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const compass = (azDeg) => COMPASS[Math.round(azDeg / 22.5) % 16];

// Times in the browser's local time zone, e.g. "Mon, Nov 30" and "6:13 PM".
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" });
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const zoneName =
  new Intl.DateTimeFormat(undefined, { timeZoneName: "short" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")
    ?.value ?? "local time";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function setupPassesList(viewer) {
  const list = document.getElementById("passes-list");
  let object = null; // { omm, orbitClass }
  let requestId = 0;

  function message(text) {
    list.replaceChildren(el("p", "passes__message", text));
  }

  function watch(pass) {
    // Start a minute early so you see it rise into view.
    const startMs = pass.visible.start - config.passes.watchLeadSec * 1000;
    viewer.clock.currentTime = JulianDate.fromDate(new Date(startMs));
    viewer.clock.shouldAnimate = true;
  }

  function render(passes) {
    const visible = passes.filter((p) => p.visible).slice(0, config.passes.maxShown);
    if (visible.length === 0) {
      const others = passes.length;
      message(
        `No visible passes in the next ${config.passes.days} days.` +
          (others ? ` (${others} pass${others === 1 ? "" : "es"} happen in daylight or in Earth's shadow.)` : ""),
      );
      return;
    }
    const items = visible.map((pass) => {
      const v = pass.visible;
      const item = el("div", "pass");
      const when = el("div", "pass__when");
      when.append(
        el("span", "pass__day", dayFormat.format(v.start)),
        el("span", "pass__time", `${timeFormat.format(v.start)} – ${timeFormat.format(v.end)}`),
      );
      const what = el("div", "pass__what", `Max ${Math.round(v.peakElevation)}° · ${compass(v.startAz)} → ${compass(v.endAz)}`);
      const watchButton = el("button", "link-button", "Watch");
      watchButton.addEventListener("click", () => watch(pass));
      const info = el("div", "pass__info");
      info.append(when, what);
      item.append(info, watchButton);
      return item;
    });
    list.replaceChildren(...items, el("p", "passes__message", `Times in ${zoneName}. Max = highest point above the horizon.`));
  }

  async function update() {
    const location = getLocation();
    if (!object) return;
    if (!location) {
      message("Set your location to see when this object passes overhead.");
      return;
    }
    if (object.orbitClass !== "LEO") {
      message("Pass predictions are shown for objects in low Earth orbit.");
      return;
    }
    const id = ++requestId;
    message("Calculating passes…");
    try {
      const passes = await predictPasses(object.omm, location);
      if (id === requestId) render(passes); // ignore answers for an older selection
    } catch {
      if (id === requestId) message("Couldn't calculate passes for this object.");
    }
  }

  onLocationChange(update);

  return {
    // Called when the selection changes (null = nothing selected).
    setObject(omm, orbitClass) {
      object = omm ? { omm, orbitClass } : null;
      requestId++; // cancel any calculation in flight
      if (object) update();
      else list.replaceChildren();
    },
  };
}
