// Web Worker: predicts passes of one object over the user's location.
//
// Message in:
//   { id, omm, observer: { latDeg, lonDeg }, startMs, days, stepSec,
//     minElevationDeg, maxSunElevationDeg }
// Message out:
//   { id, passes: [...] }  (every pass above minElevationDeg; each has
//   `visible` = the part you can actually see, or null)
//
// A pass is VISIBLE while all three hold:
//   1. the object is at least minElevationDeg above your horizon,
//   2. the object is in sunlight (not in Earth's shadow), and
//   3. your sky is dark: the Sun is below maxSunElevationDeg (-6° = past
//      civil twilight).
// That's when a satellite shows up as a moving point of reflected sunlight.
import {
  ecfToLookAngles,
  eciToEcf,
  gstime,
  jday,
  json2satrec,
  propagate,
  shadowFraction,
  sunPos,
} from "satellite.js";

const AU_KM = 149_597_870.7; // sunPos returns the Sun's position in AU
const DEG = 180 / Math.PI;

function predict({ omm, observer, startMs, days, stepSec, minElevationDeg, maxSunElevationDeg }) {
  const satrec = json2satrec(omm);
  const site = { latitude: observer.latDeg / DEG, longitude: observer.lonDeg / DEG, height: 0 };
  const endMs = startMs + days * 86_400_000;
  const stepMs = stepSec * 1000;

  const passes = [];
  let pass = null; // the pass in progress

  for (let t = startMs; t <= endMs; t += stepMs) {
    const date = new Date(t);
    const result = propagate(satrec, date);
    if (!result?.position) {
      pass = null; // can't compute (e.g. decayed): drop any open pass
      continue;
    }
    const gmst = gstime(date);
    const look = ecfToLookAngles(site, eciToEcf(result.position, gmst));
    const elevation = look.elevation * DEG;
    const azimuth = look.azimuth * DEG;

    if (elevation < minElevationDeg) {
      if (pass) passes.push(pass); // it just set
      pass = null;
      continue;
    }

    // Above the horizon: is it sunlit, and is the observer's sky dark?
    const sun = sunPos(jday(date));
    const sunKm = { x: sun.rsun.x * AU_KM, y: sun.rsun.y * AU_KM, z: sun.rsun.z * AU_KM };
    const sunElevation = ecfToLookAngles(site, eciToEcf(sunKm, gmst)).elevation * DEG;
    const sunlit = shadowFraction(sun.rsun, result.position) < 0.5; // less than half the Sun hidden
    const visible = sunlit && sunElevation <= maxSunElevationDeg;

    if (!pass) {
      pass = { start: t, startAz: azimuth, end: t, endAz: azimuth, peakTime: t, peakElevation: elevation, visible: null };
    }
    pass.end = t;
    pass.endAz = azimuth;
    if (elevation > pass.peakElevation) {
      pass.peakElevation = elevation;
      pass.peakTime = t;
    }
    if (visible) {
      const v = (pass.visible ??= { start: t, startAz: azimuth, peakTime: t, peakElevation: elevation });
      v.end = t;
      v.endAz = azimuth;
      if (elevation > v.peakElevation) {
        v.peakElevation = elevation;
        v.peakTime = t;
      }
    }
  }
  if (pass) passes.push(pass);
  return passes;
}

self.onmessage = (event) => {
  const { id } = event.data;
  try {
    self.postMessage({ id, passes: predict(event.data) });
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
