// Every tracked object drawn as a colored point, moving in real time.
//
// How the pieces fit:
// 1. The Web Worker (workers/propagate.worker.js) computes position AND
//    velocity for all objects at the start and end of a short time window.
// 2. Every frame, we blend between the two ends for the clock's current
//    time (cubic Hermite interpolation, which uses the velocities so points
//    follow the curve of the orbit instead of cutting straight across).
// 3. We rotate from the TEME frame (fixed to the stars) into Earth-fixed
//    coordinates, which is what Cesium draws in.
// 4. Before a window runs out, we already ask the worker for the next one.
//
// Points use one PointPrimitiveCollection (CLAUDE.md performance rule):
// far cheaper than one Cesium Entity per object.
import {
  Cartesian3,
  Cartographic,
  Color,
  JulianDate,
  Math as CesiumMath,
  NearFarScalar,
  PointPrimitiveCollection,
} from "cesium";
import { gstime } from "satellite.js";
import { config } from "../config.js";

const VALUES_PER_OBJECT = 6;
const TYPE_TOKENS = {
  PAYLOAD: "--color-object-payload",
  "ROCKET BODY": "--color-object-rocket-body",
  DEBRIS: "--color-object-debris",
  UNKNOWN: "--color-object-unknown",
};

// Read object colors from the CSS tokens (styles/tokens.css).
function readTypeColors() {
  const styles = getComputedStyle(document.documentElement);
  const colors = {};
  for (const [type, token] of Object.entries(TYPE_TOKENS)) {
    colors[type] = Color.fromCssColorString(styles.getPropertyValue(token).trim()) ?? Color.WHITE;
  }
  return colors;
}

export function createObjectsLayer(viewer, orbits, catalog) {
  const { clock, scene } = viewer;
  const count = orbits.records.length;
  const noradIds = orbits.records.map((record) => record[0]);
  const indexById = new Map(noradIds.map((id, i) => [id, i]));

  // Catalog record per object (looked up by catalog number, in orbit order).
  const typeField = catalog.fields.indexOf("object_type");
  const catalogById = new Map(catalog.records.map((record) => [record[0], record]));
  const objectTypes = noradIds.map((id) => catalogById.get(id)?.[typeField] ?? "UNKNOWN");

  // ---- Points ----
  const colors = readTypeColors();
  const points = scene.primitives.add(new PointPrimitiveCollection());
  const pointList = noradIds.map((id, i) =>
    points.add({
      id, // lets clicks identify the object later (Phase 3)
      position: Cartesian3.ZERO,
      color: colors[objectTypes[i]] ?? colors.UNKNOWN,
      pixelSize: config.objects.pixelSize,
      // Slightly bigger when the camera is close, smaller when far away.
      scaleByDistance: new NearFarScalar(1.0e6, 1.4, 4.0e7, 0.7),
      show: false, // shown once its first position is known
    }),
  );
  const visible = new Uint8Array(count).fill(1); // filter state (step 5)
  const valid = new Uint8Array(count); // 1 once a position could be computed

  // ---- Worker ----
  // new URL(..., import.meta.url) lets Vite find and bundle the worker file.
  const worker = new Worker(new URL("../workers/propagate.worker.js", import.meta.url), {
    type: "module",
  });
  worker.postMessage({ type: "init", fields: orbits.fields, records: orbits.records });

  let current = null; // window being drawn: { t0, t1, start, end }
  let next = null; // the following window, fetched ahead of time
  let pendingId = null; // id of the request in flight, if any
  let requestCounter = 0;

  function windowSpanMs() {
    // About one second of wall-clock time per window, in simulated time,
    // capped so interpolation stays accurate at high speeds.
    const span = Math.abs(clock.multiplier) * config.objects.updateIntervalMs;
    return CesiumMath.clamp(span, config.objects.updateIntervalMs, config.objects.maxWindowMs);
  }

  function request(t0) {
    pendingId = ++requestCounter;
    worker.postMessage({ type: "propagate", id: pendingId, t0, t1: t0 + windowSpanMs() });
  }

  worker.onmessage = (event) => {
    const message = event.data;
    if (message.type === "ready") {
      console.info(`Orbits ready: ${message.count} objects (${message.failed} invalid).`);
      return;
    }
    if (message.id !== pendingId) return; // an outdated request (the user jumped in time)
    pendingId = null;
    const win = { t0: message.t0, t1: message.t1, start: message.start, end: message.end };
    if (current && win.t0 === current.t1) next = win;
    else current = win;
  };

  // ---- Per-frame update ----
  const scratch = new Cartesian3();

  function draw(timeMs) {
    const { t0, t1, start, end } = current;
    const dtSec = (t1 - t0) / 1000;
    const s = CesiumMath.clamp((timeMs - t0) / (t1 - t0), 0, 1);

    // Cubic Hermite basis: blends two positions and two velocities so the
    // path matches both ends exactly and curves the way the orbit does.
    const s2 = s * s;
    const s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1;
    const h10 = (s3 - 2 * s2 + s) * dtSec;
    const h01 = -2 * s3 + 3 * s2;
    const h11 = (s3 - s2) * dtSec;

    // Earth's rotation angle at this moment (Greenwich sidereal time).
    // Rotating TEME by it about the z axis gives Earth-fixed coordinates.
    const gmst = gstime(new Date(timeMs));
    const cosG = Math.cos(gmst);
    const sinG = Math.sin(gmst);

    for (let i = 0; i < count; i++) {
      const o = i * VALUES_PER_OBJECT;
      const x0 = start[o];
      if (Number.isNaN(x0) || Number.isNaN(end[o])) {
        if (valid[i]) {
          valid[i] = 0;
          pointList[i].show = false;
        }
        continue;
      }
      const x = h00 * x0 + h10 * start[o + 3] + h01 * end[o] + h11 * end[o + 3];
      const y = h00 * start[o + 1] + h10 * start[o + 4] + h01 * end[o + 1] + h11 * end[o + 4];
      const z = h00 * start[o + 2] + h10 * start[o + 5] + h01 * end[o + 2] + h11 * end[o + 5];

      // km -> m, TEME -> Earth-fixed.
      scratch.x = (cosG * x + sinG * y) * 1000;
      scratch.y = (-sinG * x + cosG * y) * 1000;
      scratch.z = z * 1000;
      pointList[i].position = scratch; // the setter copies the values

      if (!valid[i]) {
        valid[i] = 1;
        pointList[i].show = visible[i] === 1;
      }
    }
  }

  // preRender fires every frame just before Cesium draws.
  scene.preRender.addEventListener(() => {
    const timeMs = JulianDate.toDate(clock.currentTime).getTime();

    // Move on to the prefetched window once we reach it.
    if (current && next && timeMs >= next.t0) {
      current = next;
      next = null;
    }

    const span = windowSpanMs();
    const lost =
      !current || timeMs < current.t0 - span || timeMs > current.t1 + span; // jumped (scrubbed, Back to live)
    if (lost) {
      next = null;
      if (pendingId === null || current) {
        current = null;
        request(timeMs); // replaces any request in flight
      }
      return;
    }
    if (!next && pendingId === null) request(current.t1); // fetch ahead
    draw(timeMs);
  });

  // ---- Public API (filters in step 5, selection in Phase 3) ----
  return {
    count,
    noradIds,
    objectTypes,
    setVisible(index, show) {
      visible[index] = show ? 1 : 0;
      pointList[index].show = show && valid[index] === 1;
    },
    // Current latitude, longitude (degrees) and altitude (km) of one object.
    where(noradId) {
      const i = indexById.get(noradId);
      if (i === undefined || !valid[i]) return null;
      const c = Cartographic.fromCartesian(pointList[i].position);
      return {
        lat: CesiumMath.toDegrees(c.latitude),
        lon: CesiumMath.toDegrees(c.longitude),
        altKm: c.height / 1000,
      };
    },
  };
}
