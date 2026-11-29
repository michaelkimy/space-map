// Time bar: play/pause, speed, the ±7-day scrubber, "Back to live", and the
// UTC clock readout.
//
// Cesium's clock (viewer.clock) is the single source of truth for time. These
// controls only read and change it; nothing else keeps its own copy of "now".
//   clock.currentTime  - the time being shown (a Cesium JulianDate)
//   clock.shouldAnimate - true = running, false = paused
//   clock.multiplier   - speed: 1 = real time, 1000 = 1000x faster
//   clock.startTime / stopTime + clockRange - the allowed window
import { ClockRange, JulianDate } from "cesium";
import { config } from "../config.js";
import { setupSegmented } from "./controls.js";

const SECONDS_PER_DAY = 86_400;

export function setupTimeBar(viewer) {
  const clock = viewer.clock;

  const playButton = document.getElementById("play-pause");
  const pauseIcon = playButton.querySelector('[data-icon="pause"]');
  const playIcon = playButton.querySelector('[data-icon="play"]');
  const scrubber = document.getElementById("time-scrubber");
  const liveButton = document.getElementById("back-to-live");
  const clockReadout = document.getElementById("utc-clock");

  const speed = setupSegmented(document.getElementById("speed-toggle"), (value) => {
    clock.multiplier = Number(value); // data-value is text ("10"); Number() converts it
  });

  // ---- Time window: now ± rangeDays, and the clock can't leave it ----
  // CLAMPED means the clock stops at the ends instead of looping around.
  function centerRangeOnNow() {
    const now = JulianDate.now();
    const halfRange = config.time.rangeDays * SECONDS_PER_DAY;
    clock.startTime = JulianDate.addSeconds(now, -halfRange, new JulianDate());
    clock.stopTime = JulianDate.addSeconds(now, halfRange, new JulianDate());
    clock.clockRange = ClockRange.CLAMPED;
    // The slider's value is "seconds since the start of the window".
    scrubber.max = String(halfRange * 2);
    return now;
  }

  // ---- Play / pause ----
  playButton.addEventListener("click", () => {
    clock.shouldAnimate = !clock.shouldAnimate;
  });

  // ---- Scrubber ----
  // While the user drags, the slider controls the clock. Without this flag,
  // the per-frame update below would keep yanking the knob back.
  let scrubbing = false;
  scrubber.addEventListener("pointerdown", () => (scrubbing = true));
  // "change" fires when the drag ends (or after a keyboard step).
  scrubber.addEventListener("change", () => (scrubbing = false));
  // "input" fires continuously while the value changes.
  scrubber.addEventListener("input", () => {
    clock.currentTime = JulianDate.addSeconds(
      clock.startTime,
      Number(scrubber.value),
      new JulianDate(),
    );
  });

  // ---- Back to live ----
  function goLive() {
    clock.currentTime = centerRangeOnNow(); // re-center: "now" has moved on since page load
    clock.shouldAnimate = true;
    speed.select("1"); // also sets clock.multiplier = 1 via the callback
  }
  liveButton.addEventListener("click", goLive);

  // "Live" = running at 1x and within a couple of seconds of real time.
  function isLive() {
    const offset = Math.abs(JulianDate.secondsDifference(clock.currentTime, JulianDate.now()));
    return clock.shouldAnimate && clock.multiplier === 1 && offset <= config.time.liveToleranceSeconds;
  }

  // ---- Keep the UI in sync with the clock ----
  // clock.onTick is a Cesium event that fires once per rendered frame
  // (~60/s). addEventListener subscribes our function to it, the same idea
  // as a button's "click" listener, but for the clock.
  let lastShownSecond = null;
  clock.onTick.addEventListener(() => {
    const playing = clock.shouldAnimate;
    pauseIcon.hidden = !playing;
    playIcon.hidden = playing;
    playButton.setAttribute("aria-label", playing ? "Pause" : "Play");

    if (!scrubbing) {
      scrubber.value = String(JulianDate.secondsDifference(clock.currentTime, clock.startTime));
    }

    liveButton.disabled = isLive();

    // Only rewrite the clock text when the second changes (not 60x/s).
    const date = JulianDate.toDate(clock.currentTime); // JS Date, always UTC inside
    const second = Math.floor(date.getTime() / 1000);
    if (second !== lastShownSecond) {
      lastShownSecond = second;
      // toISOString() gives "2026-11-29T10:35:14.123Z"; tidy it for display.
      clockReadout.textContent = `${date.toISOString().slice(0, 19).replace("T", " ")} UTC`;
    }
  });

  goLive();
}
