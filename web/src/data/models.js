// Which 3D models exist (web/public/models/manifest.json, written by the
// Blender export) and where to load them from.

let manifest = {};

export async function loadModelManifest() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}models/manifest.json`);
    if (response.ok && response.headers.get("content-type")?.includes("json")) manifest = await response.json();
  } catch {
    manifest = {}; // no models: objects just stay points
  }
  return manifest;
}

// A model's largest dimension in meters (e.g. 109 for the ISS), or null.
export function modelSizeM(modelId) {
  const entry = modelId && manifest[modelId];
  return entry ? Math.max(...entry.size_m) : null;
}

// URL of a model's .glb, or null if there's no model with that id (e.g.
// "generic_payload" until generic models exist).
export function modelUrl(modelId) {
  const entry = modelId && manifest[modelId];
  return entry ? `${import.meta.env.BASE_URL}models/${entry.file}` : null;
}
