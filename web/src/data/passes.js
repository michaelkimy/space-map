// Asks the pass-prediction worker for passes and returns a Promise.
//
// Each request gets an id; only the answer to the latest request is used
// (if you switch objects quickly, older answers are ignored).
import { config } from "../config.js";

const worker = new Worker(new URL("../workers/passes.worker.js", import.meta.url), { type: "module" });
let nextId = 0;
const pending = new Map(); // id -> { resolve, reject }

worker.onmessage = (event) => {
  const { id, passes, error } = event.data;
  const request = pending.get(id);
  if (!request) return;
  pending.delete(id);
  if (error) request.reject(new Error(error));
  else request.resolve(passes);
};

// A Promise is a placeholder for a result that arrives later; `await` (or
// .then) waits for it. Wrapping the worker this way lets callers write
// `const passes = await predictPasses(...)`.
export function predictPasses(omm, location) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({
      id,
      omm,
      observer: { latDeg: location.latDeg, lonDeg: location.lonDeg },
      startMs: Date.now(), // "next passes" from the real current time
      ...config.passes,
    });
  });
}
