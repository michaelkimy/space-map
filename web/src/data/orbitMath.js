// Orbit math for ONE object on the main thread (the selected one).
// The Web Worker handles all ~30k objects; this is for the detail card's
// telemetry and, in step 3, the tracking camera.
import { eciToEcf, eciToGeodetic, gstime, jday, json2satrec, propagate, shadowFraction, sunPos } from "satellite.js";

const EARTH_RADIUS_KM = 6378.137;
const MU_KM3_S2 = 398_600.4418; // Earth's gravitational parameter

// orbits.json record i -> OMM object (field name -> value).
export function ommOf(orbits, i) {
  const record = orbits.records[i];
  return Object.fromEntries(orbits.fields.map((field, k) => [field, record[k]]));
}

export function makeSatrec(omm) {
  return json2satrec(omm);
}

// Where the object is at `date`: geodetic position, Earth-fixed position
// (km), speed (km/s, relative to the stars, the usual "orbital speed"),
// and that velocity expressed in Earth-fixed axes (for pointing models).
// Returns null if SGP4 can't compute it (e.g. the object has decayed).
export function stateAt(satrec, date) {
  const result = propagate(satrec, date);
  if (!result?.position || !result?.velocity) return null;
  const gmst = gstime(date);
  const geo = eciToGeodetic(result.position, gmst);
  const v = result.velocity;
  return {
    latDeg: (geo.latitude * 180) / Math.PI,
    lonDeg: (geo.longitude * 180) / Math.PI,
    altKm: geo.height,
    speedKms: Math.hypot(v.x, v.y, v.z),
    ecfKm: eciToEcf(result.position, gmst),
    // Same rotation as the position (eciToEcf only rotates), so this is the
    // velocity relative to the stars, just in Earth-fixed axes.
    velocityEcfKms: eciToEcf(v, gmst),
    // How much of the Sun the object can see: 1 = full sunlight, 0 = inside
    // Earth's full shadow (umbra), in between = the soft edge (penumbra).
    sunlit: 1 - shadowFraction(sunPos(jday(date)).rsun, result.position),
  };
}

// Shape of the orbit from its elements (same math as the pipeline's
// orbit_class): semi-major axis from mean motion (Kepler's third law),
// then perigee/apogee altitudes and period.
export function orbitSummary(omm) {
  const meanMotion = omm.MEAN_MOTION; // revolutions per day
  const e = omm.ECCENTRICITY;
  const nRadPerSec = (meanMotion * 2 * Math.PI) / 86_400;
  const aKm = Math.cbrt(MU_KM3_S2 / (nRadPerSec * nRadPerSec));
  return {
    perigeeKm: aKm * (1 - e) - EARTH_RADIUS_KM,
    apogeeKm: aKm * (1 + e) - EARTH_RADIUS_KM,
    periodMin: 1440 / meanMotion,
    inclinationDeg: omm.INCLINATION,
    eccentricity: e,
    epoch: new Date(`${omm.EPOCH}Z`), // EPOCH is UTC without a "Z"
  };
}
