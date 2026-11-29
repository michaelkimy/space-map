// Photoreal / Data view switching.
//
// Photoreal: satellite imagery, night lights, sun lighting, atmosphere.
// Data:      a plain dark globe (no imagery, lighting, or atmosphere) with
//            the stars kept, so satellites and orbits stand out later.
//
// The switch fades the imagery in or out instead of snapping, using
// requestAnimationFrame (see `animateTo` below).
import { Color } from "cesium";
import { config } from "../config.js";

export function createViewMode(viewer) {
  const { scene } = viewer;
  const globe = scene.globe;

  // The imagery layers we fade. The day layer is the base layer created in
  // viewer.js; the night layer arrives later (it loads asynchronously).
  const layers = {
    day: viewer.imageryLayers.get(0),
    night: null,
  };

  // The globe's own color shows wherever imagery is transparent. Read it from
  // the CSS tokens, so every color in the app is defined in styles/.
  const cssColor = getComputedStyle(document.documentElement)
    .getPropertyValue("--color-globe-data")
    .trim();
  // Fallback in case the token is missing (fromCssColorString returns undefined).
  globe.baseColor = Color.fromCssColorString(cssColor) ?? Color.fromCssColorString("#0c1420");

  let mode = "photoreal";
  let mix = 1; // 1 = fully photoreal, 0 = fully Data view
  let frameRequest = null; // ID of the animation frame in progress, if any

  // Set imagery visibility for a given mix value (0..1).
  function applyMix(value) {
    mix = value;
    layers.day.alpha = value;
    // Night lights use nightAlpha (visible on the dark side only).
    if (layers.night) layers.night.nightAlpha = value;
  }

  // Lighting, atmosphere, Sun, and Moon are on/off, not fadeable. Turn them
  // on before fading in (Photoreal), off after fading out (Data), so the
  // switch happens while the imagery hides it.
  function setPhotorealEffects(on) {
    globe.enableLighting = on;
    globe.showGroundAtmosphere = on;
    scene.skyAtmosphere.show = on;
    scene.sun.show = on;
    scene.moon.show = on;
  }

  // Animate `mix` from its current value to `target` over the fade duration.
  //
  // requestAnimationFrame(fn) asks the browser to call fn just before it
  // draws the next frame (~60 times a second). Calling it again from inside
  // fn makes a smooth animation loop that stops when we stop asking.
  function animateTo(target, onDone) {
    if (frameRequest !== null) cancelAnimationFrame(frameRequest); // interrupt any fade in progress

    const start = mix;
    const startTime = performance.now();
    const duration = config.viewMode.fadeMs * Math.abs(target - start); // shorter if already partway

    function step(now) {
      const t = duration > 0 ? Math.min((now - startTime) / duration, 1) : 1;
      const eased = 1 - (1 - t) ** 3; // "ease-out cubic": fast start, gentle stop
      applyMix(start + (target - start) * eased);

      if (t < 1) {
        frameRequest = requestAnimationFrame(step);
      } else {
        frameRequest = null;
        onDone?.(); // `?.` calls onDone only if it was given
      }
    }
    frameRequest = requestAnimationFrame(step);
  }

  function setMode(next) {
    if (next === mode) return;
    mode = next;

    if (mode === "photoreal") {
      setPhotorealEffects(true);
      animateTo(1);
    } else {
      // Only turn effects off if we're still in Data view when the fade ends
      // (the user may have clicked back to Photoreal mid-fade).
      animateTo(0, () => {
        if (mode === "data") setPhotorealEffects(false);
      });
    }
  }

  // Called once the night-lights layer has loaded; matches the current view.
  function setNightLayer(layer) {
    layers.night = layer;
    applyMix(mix);
  }

  return {
    setMode,
    setNightLayer,
    getMode: () => mode,
  };
}
