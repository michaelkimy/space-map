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
  DistanceDisplayCondition,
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

// `table` comes from data/objectTable.js (same object order as orbits.json).
export function createObjectsLayer(viewer, orbits, table) {
  const { clock, scene } = viewer;
  const { count, ids: noradIds, types: objectTypes } = table;
  const indexById = new Map(noradIds.map((id, i) => [id, i]));

  // ---- Points ----
  const colors = readTypeColors();
  // Faded versions, used for everything except the selected object.
  const dimColors = Object.fromEntries(
    Object.entries(colors).map(([type, color]) => [type, color.withAlpha(config.objects.dimAlpha)]),
  );
  // Why several collections: when more than ~10% of a collection's points
  // change in a frame, Cesium rewrites that collection's whole GPU buffer
  // (~7 ms for 32k dots). Moving every dot every frame cost that much each
  // frame. With the dots split into N collections and one collection moved
  // per frame (round-robin), only one buffer is rewritten per frame. Each
  // dot then moves 60/N times a second, smooth at the speeds dots appear to
  // move on screen; the selected object is drawn every frame elsewhere
  // (layers/selectedObject.js).
  const collections = Array.from({ length: config.objects.collections }, () =>
    scene.primitives.add(new PointPrimitiveCollection()),
  );
  const collectionCount = collections.length;
  let allShown = true;
  const pointList = noradIds.map((id, i) =>
    collections[i % collectionCount].add({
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

  // Move the dots of one collection: indices first, first + step, ...
  // (dot i lives in collection i % step).
  function draw(timeMs, first, step) {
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

    // Move dot i to its position at timeMs. Returns true if it moved.
    // (A function inside a function: it can use h00, cosG, ... from above.)
    function moveDot(i) {
      // Hidden by filters (or a replay): skip the work. Once shown again it
      // gets its position on its next turn.
      if (!visible[i] && valid[i]) return false;
      const o = i * VALUES_PER_OBJECT;
      const x0 = start[o];
      if (Number.isNaN(x0) || Number.isNaN(end[o])) {
        if (valid[i]) {
          valid[i] = 0;
          pointList[i].show = false;
        }
        return false;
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
      return true;
    }

    // This frame's collection: all of its dots.
    for (let i = first; i < count; i += step) moveDot(i);

    // The other collections: one dot each. Cesium switches a collection's
    // buffer to "static" after any frame with no position change, then
    // rebuilds it from scratch when positions change again, which costs more
    // than moving every dot. One moved dot (a cheap single-dot update) keeps
    // each buffer in its "changes often" mode. The cursor cycles through the
    // dots so a hidden or invalid one can't stall it.
    for (let c = 0; c < step; c++) {
      if (c === first) continue;
      for (let tries = 0; tries < 50; tries++) {
        keepAliveCursor = (keepAliveCursor + 1) % Math.ceil(count / step);
        const i = c + keepAliveCursor * step;
        if (i < count && moveDot(i)) break;
      }
    }
  }
  let keepAliveCursor = 0;

  let turn = 0;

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
    if (!allShown) return; // nothing to move while all dots are hidden
    turn = (turn + 1) % collectionCount; // whose turn to move: 0, 1, 0, 1, ...
    draw(timeMs, turn, collectionCount);
  });

  // ---- Coloring: selection focus and group highlights ----
  // One rule decides every dot's color, in this order:
  //   1. an object is selected: it keeps its color, everything else fades
  //   2. a group is highlighted (Spacecraft catalog): members get the
  //      group's colors, everything else fades
  //   3. otherwise: the normal color for its type
  let focused = null;
  let highlight = null; // Map: object index -> Color, or null

  const typeColor = (i) => colors[objectTypes[i]] ?? colors.UNKNOWN;
  const dimColor = (i) => dimColors[objectTypes[i]] ?? dimColors.UNKNOWN;

  function colorOf(i) {
    if (focused !== null) return i === focused ? (highlight?.get(i) ?? typeColor(i)) : dimColor(i);
    if (highlight) return highlight.get(i) ?? dimColor(i);
    return typeColor(i);
  }

  function recolor() {
    for (let i = 0; i < count; i++) pointList[i].color = colorOf(i);
  }

  // hideWithinM: hide this object's dot when the camera is closer than this
  // (its 3D model shows there instead).
  function setFocus(index, { hideWithinM = 0 } = {}) {
    if (focused !== null) {
      // Restore the previously highlighted point's size.
      const old = pointList[focused];
      old.pixelSize = config.objects.pixelSize;
      old.outlineWidth = 0;
      old.distanceDisplayCondition = undefined;
    }
    focused = index;
    if (index !== null) {
      const point = pointList[index];
      point.pixelSize = config.objects.selectedPixelSize;
      point.outlineColor = Color.WHITE;
      point.outlineWidth = 2;
      if (hideWithinM > 0) point.distanceDisplayCondition = new DistanceDisplayCondition(hideWithinM, Number.MAX_VALUE);
    }
    recolor();
  }

  // Highlight a group: colorsByIndex is a Map (object index -> Color), or
  // null to clear. Everything not in the map fades.
  function setHighlight(colorsByIndex) {
    highlight = colorsByIndex;
    recolor();
  }

  // Which object is under a screen position? Picks in a small square
  // (not a single pixel) because the dots are tiny.
  function pickIndex(windowPosition) {
    const picked = scene.pick(windowPosition, config.objects.pickSizePx, config.objects.pickSizePx);
    if (!picked || !collections.includes(picked.collection)) return null;
    return indexById.get(picked.id) ?? null;
  }

  // Up to `limit` visible objects within maxDistanceM of `position`
  // (Cartesian3, Earth-fixed), closest first, for which accept(i) is true.
  // A plain scan of ~30k points: about a millisecond, fine twice a second.
  function nearest(position, maxDistanceM, limit, accept) {
    const maxSquared = maxDistanceM * maxDistanceM;
    const found = [];
    for (let i = 0; i < count; i++) {
      if (!valid[i] || !visible[i] || !accept(i)) continue;
      const d2 = Cartesian3.distanceSquared(pointList[i].position, position);
      if (d2 < maxSquared) found.push([d2, i]);
    }
    found.sort((a, b) => a[0] - b[0]);
    return found.slice(0, limit).map(([, i]) => i);
  }

  // ---- Public API (filters, search, selection) ----
  return {
    count,
    indexOf: (noradId) => indexById.get(noradId),
    setFocus,
    setHighlight,
    // Show or hide all dots at once (e.g. during a replay of an old launch,
    // when today's orbits say nothing about where things were back then).
    setAllShown(shown) {
      allShown = shown;
      for (const collection of collections) collection.show = shown;
    },
    pickIndex,
    nearest,
    // Apply a whole filter result at once: mask[i] = 1 to show object i.
    // Only points whose visibility actually changes are touched.
    setVisibleMask(mask) {
      for (let i = 0; i < count; i++) {
        if (mask[i] === visible[i]) continue;
        visible[i] = mask[i];
        pointList[i].show = mask[i] === 1 && valid[i] === 1;
      }
    },
    // Current Earth-fixed position (meters) of object i, or null if it has
    // none yet. (Its dot's position: updated every frame or two.)
    positionOf(i) {
      return valid[i] ? pointList[i].position : null;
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
