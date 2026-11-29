// Camera moves.
import { Cartesian3 } from "cesium";

// How far above an object the camera stops, in meters (beyond its altitude).
const VIEW_DISTANCE_M = 4_000_000;

// Fly to a point above a lat/lon/altitude, looking straight down at it, so
// the object sits in the middle of the screen with Earth behind it.
// Phase 3 replaces this with real tracking (the camera follows the object).
export function flyToPosition(viewer, { lat, lon, altKm }) {
  viewer.camera.flyTo({
    destination: Cartesian3.fromDegrees(lon, lat, altKm * 1000 + VIEW_DISTANCE_M),
    duration: 1.8, // seconds
  });
}
