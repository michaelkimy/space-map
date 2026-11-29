// Web Worker: computes every object's orbit position off the main thread.
//
// A Web Worker is JavaScript running in a separate background thread. It
// can't touch the page or the globe; it only exchanges messages with the
// main thread (postMessage / onmessage). Heavy math here can't make the
// globe stutter.
//
// Messages in:
//   { type: "init", fields, records }        build one SGP4 model per object
//   { type: "propagate", id, t0, t1 }        state at two times (ms since 1970, UTC)
// Messages out:
//   { type: "ready", count, failed }
//   { type: "state", id, t0, t1, start, end }
//     start/end: Float32Array, 6 numbers per object:
//     position x,y,z (km) and velocity vx,vy,vz (km/s) in the TEME frame
//     (Earth-centered, not rotating with Earth). NaN = couldn't compute.
import { json2satrec, propagate } from "satellite.js";

const VALUES_PER_OBJECT = 6;

let satrecs = []; // one per object, same order as the records; null if invalid
let lastEnd = null; // { time, data }: reused when the next window starts there

function init(fields, records) {
  let failed = 0;
  satrecs = records.map((record) => {
    // Turn the compact array back into an OMM object, the shape json2satrec reads.
    const omm = Object.fromEntries(fields.map((field, i) => [field, record[i]]));
    try {
      return json2satrec(omm);
    } catch {
      failed += 1;
      return null;
    }
  });
  lastEnd = null;
  self.postMessage({ type: "ready", count: satrecs.length, failed });
}

// Position + velocity of every object at one moment.
function stateAt(timeMs) {
  const date = new Date(timeMs);
  const data = new Float32Array(satrecs.length * VALUES_PER_OBJECT);
  for (let i = 0; i < satrecs.length; i++) {
    const offset = i * VALUES_PER_OBJECT;
    const result = satrecs[i] ? propagate(satrecs[i], date) : null;
    if (!result || !result.position || !result.velocity) {
      data.fill(NaN, offset, offset + VALUES_PER_OBJECT); // decayed or bad elements
      continue;
    }
    const { position: p, velocity: v } = result;
    data[offset] = p.x;
    data[offset + 1] = p.y;
    data[offset + 2] = p.z;
    data[offset + 3] = v.x;
    data[offset + 4] = v.y;
    data[offset + 5] = v.z;
  }
  return data;
}

function propagateWindow(id, t0, t1) {
  // Consecutive windows share an edge (this one's start = last one's end),
  // so reuse that result instead of computing it twice.
  const start = lastEnd && lastEnd.time === t0 ? lastEnd.data.slice() : stateAt(t0);
  const end = stateAt(t1);
  lastEnd = { time: t1, data: end.slice() };

  // The second argument "transfers" the buffers to the main thread instead
  // of copying them: fast, but this thread can't use them afterwards
  // (which is why we kept copies with .slice() above).
  self.postMessage({ type: "state", id, t0, t1, start, end }, [start.buffer, end.buffer]);
}

self.onmessage = (event) => {
  const message = event.data;
  if (message.type === "init") init(message.fields, message.records);
  else if (message.type === "propagate") propagateWindow(message.id, message.t0, message.t1);
};
