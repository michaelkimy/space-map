// Modeled launch trajectory for replays.
//
// Real ascent trajectories aren't public, so we approximate (PLAN.md §3):
// - The rocket climbs from the pad along a great circle (constant
//   direction on the globe), reaching orbit at tEnd (~8-15 min).
// - Altitude follows an S-curve, h = hEnd * (3s^2 - 2s^3): slow at first
//   (rockets climb nearly straight up, slowly), steepest mid-flight, and
//   level at the end so orbit insertion is horizontal. Gives ~14 km at
//   1 min and ~85 km at stage separation, close to real Falcon 9 flights.
// - Distance downrange grows slowly then fast: d = D * s^2.5
//   (s = t / tEnd; at s = 1 that's ~7.7 km/s along the ground, about
//   orbital speed, so the hand-off looks continuous).
//
// Where it ends ("plan"):
// - HANDOFF (recent launch with a delivered object, whose current orbit
//   data is still valid at launch time): find the moment ~7-15 min after
//   liftoff when the object's real track is a realistic distance (~1,800
//   km) downrange of the pad, and aim the ascent exactly there, at the
//   object's real altitude. After tEnd we follow the object itself (SGP4),
//   so the rocket hands off into the real orbit seamlessly.
// - MODELED (older launches): direction from the orbit's inclination and
//   the pad's latitude; after tEnd, a circular orbit at hEnd.
//
// All positions are { latRad, lonRad, hKm } (geodetic; layers/replay.js
// converts them for Cesium).
import { eciToGeodetic, gstime, propagate } from "satellite.js";

const EARTH_RADIUS_KM = 6378.137;
const MU = 398_600.4418; // km^3/s^2
const EARTH_ROTATION = 7.2921159e-5; // rad/s
const DEG = Math.PI / 180;

export const TYPICAL_DOWNRANGE_KM = 1_800; // ground distance from pad to orbit insertion
const NOMINAL_ASCENT_SEC = 540; // ~9 min (Falcon 9 second-stage cutoff)
const STAGE_SEPARATION_SEC = 160;
const RECENT_DAYS = 30; // object orbit data is trusted this far from launch
// Payload release, modeled: this long after reaching orbit. Real release
// times vary from minutes to hours; Launch Library timelines may give real
// ones later (PLAN.md Phase 9 step 4).
const RELEASE_AFTER_ORBIT_SEC = 60;
const AFTER_RELEASE_SEC = 180; // replay keeps running this long after release
const MAX_REPLAY_SEC = 2 * 3600; // some rideshares release payloads for hours

// Real event times, from the launch's Launch Library timeline (recent
// launches only; older ones have none). Event names as Launch Library
// writes them; the first name found wins.
const TIMELINE_EVENTS = {
  separation: ["Stage 2 Separation", "Stage Separation"],
  orbit: ["SECO-1", "SECO"],
  landing: ["Stage 1 Landing"],
  release: ["Starlink Deployment", "Payload Deployment", "Payload Separation", "Payload Deployment Sequence Start", "Spacecraft Separation"],
};

// { separation, orbit, landing, release } in seconds after liftoff, each
// only if the timeline has it.
export function timelineTimes(launch) {
  const times = {};
  for (const [key, names] of Object.entries(TIMELINE_EVENTS)) {
    for (const name of names) {
      const event = launch.timeline?.find((e) => e.name === name);
      if (event) {
        times[key] = event.sec;
        break;
      }
    }
  }
  return times;
}

// Nominal orbit when nothing better is known: [inclination (deg) or null
// for "due east from the pad", insertion altitude km].
const NOMINAL_ORBITS = {
  SSO: [97.6, 550],
  PO: [90, 550],
  LEO: [null, 400],
  GTO: [null, 250], // parking orbit before the transfer burn
  GEO: [null, 250],
  MEO: [null, 300],
};

// ---- Spherical-Earth helpers (for paths along the globe) ----

// Point `distanceKm` from (lat, lon) heading `bearing` (radians from north).
export function destination(lat, lon, bearing, distanceKm) {
  const delta = distanceKm / EARTH_RADIUS_KM;
  const lat2 = Math.asin(Math.sin(lat) * Math.cos(delta) + Math.cos(lat) * Math.sin(delta) * Math.cos(bearing));
  const lon2 = lon + Math.atan2(Math.sin(bearing) * Math.sin(delta) * Math.cos(lat), Math.cos(delta) - Math.sin(lat) * Math.sin(lat2));
  return { lat: lat2, lon: lon2 };
}

// Initial bearing and great-circle distance from point 1 to point 2.
export function bearingDistance(lat1, lon1, lat2, lon2) {
  const dLon = lon2 - lon1;
  const bearing = Math.atan2(Math.sin(dLon) * Math.cos(lat2), Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon));
  const a = Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return { bearing, distanceKm: 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a))) };
}

// Launch direction (radians from north) to reach `inclination` from a pad
// at `latitude`: sin(azimuth) = cos(inclination) / cos(latitude).
// Each inclination can be reached heading north or south. Prograde orbits
// default to north-east; retrograde (inclination > 90°, e.g. sun-
// synchronous) and preferSouth (pads that only launch south, like
// Vandenberg; polar orbits) take the southward direction. Inclinations
// below the pad's latitude can't be reached directly: due east.
// Which launches head south rather than north-east: Vandenberg's (it only
// launches south, over the Pacific rather than over land) and polar orbits
// (80°+; most launch south). Shared by replays and Upcoming mode.
export const launchesSouth = (pad, inclination) =>
  /Vandenberg/i.test(pad.location ?? "") || inclination >= 80 * DEG;

export function launchAzimuth(inclination, latitude, preferSouth = false) {
  const ratio = Math.cos(inclination) / Math.cos(latitude);
  if (Math.abs(ratio) >= 1) return Math.PI / 2;
  const azimuth = Math.asin(ratio); // north-east (or north-west if retrograde)
  return inclination > Math.PI / 2 || preferSouth ? Math.PI - azimuth : azimuth;
}

function geodeticOf(satrec, timeMs) {
  const date = new Date(timeMs);
  const result = propagate(satrec, date);
  if (!result?.position) return null;
  const geo = eciToGeodetic(result.position, gstime(date));
  return { latRad: geo.latitude, lonRad: geo.longitude, hKm: geo.height };
}

// ---- Planning ----

// launch: { net, orbit }; pad: { lat, lon } in degrees;
// satrec: a delivered object's SGP4 model, or null.
export function planReplay(launch, pad, satrec, nowMs = Date.now()) {
  const times = timelineTimes(launch);
  // Real orbit insertion time, if known and sensible (5-20 min).
  const orbitSec = times.orbit >= 300 && times.orbit <= 1200 ? times.orbit : null;
  const plan = planAscent(launch, pad, satrec, nowMs, orbitSec);
  // Real times where the timeline has them (and they fit in order), else modeled.
  plan.separationSec = times.separation > 60 && times.separation < plan.tEnd ? times.separation : STAGE_SEPARATION_SEC;
  plan.releaseSec = times.release >= plan.tEnd ? times.release : plan.tEnd + RELEASE_AFTER_ORBIT_SEC;
  plan.landingSec = times.landing > plan.separationSec ? times.landing : null;
  plan.realTimes = Object.keys(times).length > 0; // shown on the card
  plan.boosters = plannedBoosters(launch, plan);
  return plan;
}

// ---- Boosters ----
// From Launch Library's landing data (launches since 2015): one entry per
// booster. landing: null = expended (falls away, as before landing data).
// Types: "ASDS" droneship, "RTLS" back at the launch site, "PCL"/"Ocean"
// soft touchdown in the sea (early tests). Modeled times unless the
// timeline gave the core's landing time.
const LANDING_DEFAULT_SEC = { ASDS: 510, RTLS: 465 }; // ~8:30, ~7:45 (typical Falcon 9)
const LANDING_MIN_AFTER_SEPARATION_SEC = 200; // the path needs time to come back down

function plannedBoosters(launch, plan) {
  const entries = launch.landings?.length ? launch.landings : [{ stage: "Core", attempt: false }];
  return entries.map((entry) => {
    const side = /strap|booster/i.test(entry.stage ?? "") && !/core/i.test(entry.stage ?? "");
    if (!entry.attempt) return { side, landing: null };
    const type = entry.type ?? "ASDS";
    const real = !side ? plan.landingSec : null; // the timeline's "Stage 1 Landing" is the core's
    const sec = Math.max(real ?? LANDING_DEFAULT_SEC[type] ?? 510, plan.separationSec + LANDING_MIN_AFTER_SEPARATION_SEC);
    return {
      side,
      landing: {
        type,
        sec,
        toSite: type === "RTLS",
        onShip: type === "ASDS",
        success: entry.success !== false,
        downrangeKm: entry.downrangeKm || 600, // missing for some: a typical droneship distance
        location: entry.location,
      },
    };
  });
}

function landingLabel(landing, side) {
  const what = side ? "Side boosters land" : landing.onShip ? "Booster lands on droneship" : landing.toSite ? "Booster lands at launch site" : "Booster splashdown";
  return landing.success ? what : `${what} (failed)`;
}

function planAscent(launch, pad, satrec, nowMs, orbitSec) {
  const t0 = Date.parse(launch.net);
  const padLat = pad.lat * DEG;
  const padLon = pad.lon * DEG;
  const recent = Math.abs(nowMs - t0) < RECENT_DAYS * 86_400_000;

  // HANDOFF: aim at where the real object is when it's a realistic
  // distance downrange.
  if (satrec && recent) {
    let best = null;
    // Search near the real insertion time if we know it, else 7-15 min.
    const [from, to] = orbitSec ? [orbitSec - 60, orbitSec + 60] : [420, 900];
    for (let t = from; t <= to; t += 10) {
      const geo = geodeticOf(satrec, t0 + t * 1000);
      if (!geo || geo.hKm < 120) continue;
      const { bearing, distanceKm } = bearingDistance(padLat, padLon, geo.latRad, geo.lonRad);
      const score = Math.abs(distanceKm - TYPICAL_DOWNRANGE_KM);
      if (!best || score < best.score) best = { t, geo, bearing, distanceKm, score };
    }
    if (best && best.score < 1_200) {
      return {
        mode: "handoff", t0, padLat, padLon, satrec,
        tEnd: best.t, bearing: best.bearing, downrangeKm: best.distanceKm, hEnd: best.geo.hKm,
      };
    }
  }

  // MODELED: nominal orbit; inclination from the object if we have one
  // (it barely changes over the years), otherwise from the orbit type.
  const [nominalInc, nominalAlt] = NOMINAL_ORBITS[launch.orbit] ?? NOMINAL_ORBITS.LEO;
  const inclination = satrec ? satrec.inclo : nominalInc !== null ? nominalInc * DEG : Math.abs(padLat);
  // Why there's no hand-off (shown on the launch card):
  // "untracked" = none of its objects are tracked today (decayed,
  //   classified, or not cataloged yet);
  // "old" = tracked, but today's orbit data can't say where it was back then;
  // "mismatch" = recent, but the real orbit isn't near a typical ascent.
  const reason = !satrec ? "untracked" : !recent ? "old" : "mismatch";
  return {
    mode: "modeled", reason, t0, padLat, padLon, satrec: null,
    tEnd: orbitSec ?? NOMINAL_ASCENT_SEC, bearing: launchAzimuth(inclination, padLat, launchesSouth(pad, inclination)),
    downrangeKm: TYPICAL_DOWNRANGE_KM, hEnd: nominalAlt,
  };
}

// ---- Positions ----

// Circular orbit after insertion (modeled plans): rotate the insertion
// point around the orbit's axis, then subtract Earth's rotation.
function circularOrbit(plan, dtSec) {
  const end = destination(plan.padLat, plan.padLon, plan.bearing, plan.downrangeKm);
  // Direction of travel at insertion = final bearing of the great circle.
  const back = bearingDistance(end.lat, end.lon, plan.padLat, plan.padLon).bearing;
  const heading = back + Math.PI;
  const up = [Math.cos(end.lat) * Math.cos(end.lon), Math.cos(end.lat) * Math.sin(end.lon), Math.sin(end.lat)];
  const east = [-Math.sin(end.lon), Math.cos(end.lon), 0];
  const north = [-Math.sin(end.lat) * Math.cos(end.lon), -Math.sin(end.lat) * Math.sin(end.lon), Math.cos(end.lat)];
  const along = north.map((n, k) => Math.cos(heading) * n + Math.sin(heading) * east[k]);
  // Orbit axis = up x along; position after angle a = up*cos(a) + along*sin(a).
  const radius = EARTH_RADIUS_KM + plan.hEnd;
  const angle = Math.sqrt(MU / radius ** 3) * dtSec;
  const p = up.map((u, k) => u * Math.cos(angle) + along[k] * Math.sin(angle));
  // Earth turned by EARTH_ROTATION * dt meanwhile: rotate back about z.
  const spin = -EARTH_ROTATION * dtSec;
  const x = p[0] * Math.cos(spin) - p[1] * Math.sin(spin);
  const y = p[0] * Math.sin(spin) + p[1] * Math.cos(spin);
  return { latRad: Math.asin(p[2]), lonRad: Math.atan2(y, x), hKm: plan.hEnd };
}

export function positionAt(plan, timeMs) {
  const t = (timeMs - plan.t0) / 1000;
  if (t <= 0) return { latRad: plan.padLat, lonRad: plan.padLon, hKm: 0 };
  if (t < plan.tEnd) {
    const s = t / plan.tEnd;
    const point = destination(plan.padLat, plan.padLon, plan.bearing, plan.downrangeKm * s ** 2.5);
    return { latRad: point.lat, lonRad: point.lon, hKm: plan.hEnd * (3 * s * s - 2 * s * s * s) };
  }
  if (plan.mode === "handoff") return geodeticOf(plan.satrec, timeMs);
  return circularOrbit(plan, t - plan.tEnd);
}

export function phaseAt(plan, timeMs) {
  const t = (timeMs - plan.t0) / 1000;
  if (t < 0) return "countdown";
  if (t < plan.separationSec) return "first_stage";
  if (t < plan.tEnd) return "second_stage";
  if (t < plan.releaseSec) return "orbit";
  return "released";
}

// The flight's events, in order, in seconds after launch (all modeled).
// hasPayload: false for a failed launch (nothing released).
export function replayEvents(plan, { hasPayload = true } = {}) {
  const events = [
    { id: "liftoff", sec: 0, label: "Liftoff" },
    { id: "separation", sec: plan.separationSec, label: "Stage separation" },
    { id: "orbit", sec: plan.tEnd, label: "Orbit reached" },
  ];
  if (hasPayload) events.push({ id: "release", sec: plan.releaseSec, label: "Payload released" });
  // One row for the core's landing, one for the side boosters (they land together).
  const core = plan.boosters.find((b) => !b.side && b.landing);
  const side = plan.boosters.find((b) => b.side && b.landing);
  if (core) events.push({ id: "landing", sec: core.landing.sec, label: landingLabel(core.landing, false) });
  if (side) events.push({ id: "side-landing", sec: side.landing.sec, label: landingLabel(side.landing, true) });
  return events.sort((a, b) => a.sec - b.sec);
}

// Seconds after launch when the replay ends: 15 min, or later if the
// payload is released late (so the release is always shown).
export function replayEndSec(plan) {
  return Math.min(Math.max(replayTiming.afterSec, plan.releaseSec + AFTER_RELEASE_SEC), MAX_REPLAY_SEC);
}

export const replayTiming = { beforeSec: 60, afterSec: 15 * 60 };
