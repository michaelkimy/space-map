// Tracking camera ("Orbit view"): fly to the selected object, then lock on
// and move with it. Drag to circle around it, scroll to zoom.
//
// How Cesium tracking works: setting viewer.trackedEntity makes the camera
// keep a fixed offset from the entity in its local east-north-up frame
// (east, north, and up as seen from the object). The Earth then moves
// underneath while the object stays centered.
//
// To avoid a jump when tracking starts, the fly-in ends at exactly the
// offset that tracking will use (entity.viewFrom).
import {
  BoundingSphere,
  Cartesian3,
  HeadingPitchRange,
  Math as CesiumMath,
} from "cesium";
import { config } from "../config.js";

export function createTrackingCamera(viewer) {
  const { camera, clock } = viewer;
  let flight = 0; // increases per request, so an old fly-in can't start tracking

  // Camera offset from the object: `range` meters away, looking down at
  // `pitch` degrees from the south (heading 0 = facing north).
  const { rangeM, pitchDeg } = config.camera.track;
  const pitch = CesiumMath.toRadians(pitchDeg);
  // Same offset as a vector in the object's east-north-up frame.
  const viewFrom = new Cartesian3(0, -rangeM * Math.cos(pitch), -rangeM * Math.sin(pitch));

  function track(entity) {
    const id = ++flight;
    viewer.trackedEntity = undefined; // stop following the previous object
    const position = entity.position.getValue(clock.currentTime);
    if (!position) return;

    entity.viewFrom = viewFrom;
    camera.flyToBoundingSphere(new BoundingSphere(position, 1), {
      offset: new HeadingPitchRange(0, pitch, rangeM),
      duration: config.camera.flyDurationSec,
      // When the flight lands, lock on (unless the user picked something else meanwhile).
      complete: () => {
        if (id === flight) viewer.trackedEntity = entity;
      },
    });
  }

  // Stop following, and pull back to a whole-Earth view above where the
  // object is now.
  function release(entity) {
    flight++;
    viewer.trackedEntity = undefined;
    const position = entity?.position.getValue(clock.currentTime);
    if (!position) return;
    const surface = viewer.scene.globe.ellipsoid.cartesianToCartographic(position);
    camera.flyTo({
      destination: Cartesian3.fromRadians(surface.longitude, surface.latitude, config.initialView.height),
      duration: config.camera.flyDurationSec,
    });
  }

  return { track, release };
}
