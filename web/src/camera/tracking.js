// Camera for the selected object: two views.
//
// ORBIT view (default): fly to the object, then lock on and move with it.
// Drag to circle around it, scroll to zoom. Uses Cesium's trackedEntity:
// the camera keeps a fixed offset from the entity in its local
// east-north-up frame (east, north, and up as seen from the object), and
// the Earth moves underneath. The fly-in ends at exactly that offset
// (entity.viewFrom), so there's no jump when tracking starts.
//
// CHASE view: every frame, put the camera behind the object along its
// direction of travel and a little above, looking at it with Earth "down".
// Scroll moves the camera nearer/farther. Entering chase glides the camera
// from wherever it is into position over ~1.5 s.
import {
  BoundingSphere,
  Cartesian3,
  HeadingPitchRange,
  Math as CesiumMath,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
} from "cesium";
import { config } from "../config.js";

export function createTrackingCamera(viewer) {
  const { camera, clock, scene } = viewer;
  let flight = 0; // increases per request, so an old fly-in can't start tracking
  let mode = "orbit";
  let target = null; // { entity, stateFor, sizeM }
  let chase = null; // chase state while in chase view (see startChase)

  // ---- Orbit view ----
  const { rangeM, pitchDeg } = config.camera.track;
  const pitch = CesiumMath.toRadians(pitchDeg);
  // Same offset as a vector in the object's east-north-up frame.
  const viewFrom = new Cartesian3(0, -rangeM * Math.cos(pitch), -rangeM * Math.sin(pitch));

  function startOrbit() {
    const id = ++flight;
    viewer.trackedEntity = undefined;
    const { entity } = target;
    const position = entity.position.getValue(clock.currentTime);
    if (!position) return;
    entity.viewFrom = viewFrom;
    camera.flyToBoundingSphere(new BoundingSphere(position, 1), {
      offset: new HeadingPitchRange(0, pitch, rangeM),
      duration: config.camera.flyDurationSec,
      // When the flight lands, lock on (unless something changed meanwhile).
      complete: () => {
        if (id === flight && mode === "orbit") viewer.trackedEntity = entity;
      },
    });
  }

  // ---- Chase view ----
  const scratch = {
    position: new Cartesian3(),
    forward: new Cartesian3(),
    up: new Cartesian3(),
    eye: new Cartesian3(),
    offset: new Cartesian3(),
    direction: new Cartesian3(),
  };

  function startChase() {
    flight++; // cancel any orbit fly-in
    viewer.trackedEntity = undefined;
    camera.cancelFlight();
    scene.screenSpaceCameraController.enableInputs = false; // we drive the camera
    const { distanceFactor, minDistanceM } = config.camera.chase;
    chase = {
      distanceM: Math.max(minDistanceM, (target.sizeM ?? 0) * distanceFactor),
      blendStart: performance.now(),
      fromPosition: Cartesian3.clone(camera.positionWC),
      fromDirection: Cartesian3.clone(camera.directionWC),
      fromUp: Cartesian3.clone(camera.upWC),
    };
  }

  function stopChase() {
    chase = null;
    scene.screenSpaceCameraController.enableInputs = true;
  }

  // Where the chase camera wants to be right now.
  function chasePose() {
    const state = target.stateFor(clock.currentTime);
    if (!state) return null;
    const { x, y, z } = state.ecfKm;
    const position = Cartesian3.fromElements(x * 1000, y * 1000, z * 1000, scratch.position);
    const up = Cartesian3.normalize(position, scratch.up); // away from Earth
    const v = state.velocityEcfKms;
    // Direction of travel, made perpendicular to "up".
    const forward = Cartesian3.fromElements(v.x, v.y, v.z, scratch.forward);
    Cartesian3.subtract(forward, Cartesian3.multiplyByScalar(up, Cartesian3.dot(forward, up), scratch.offset), forward);
    Cartesian3.normalize(forward, forward);

    // Behind and a bit above: eye = position - forward*d + up*(d*height).
    const d = chase.distanceM;
    const eye = Cartesian3.clone(position, scratch.eye);
    Cartesian3.subtract(eye, Cartesian3.multiplyByScalar(forward, d, scratch.offset), eye);
    Cartesian3.add(eye, Cartesian3.multiplyByScalar(up, d * config.camera.chase.heightFactor, scratch.offset), eye);
    const direction = Cartesian3.normalize(Cartesian3.subtract(position, eye, scratch.direction), scratch.direction);
    return { eye, direction, up };
  }

  scene.preRender.addEventListener(() => {
    if (!chase || !target) return;
    const pose = chasePose();
    if (!pose) return;
    // Glide in: blend from where the camera was (ease-out) for the first
    // moments, then follow exactly.
    const t = Math.min((performance.now() - chase.blendStart) / (config.camera.chase.blendSec * 1000), 1);
    const e = 1 - (1 - t) ** 3;
    const destination = Cartesian3.lerp(chase.fromPosition, pose.eye, e, new Cartesian3());
    const direction = Cartesian3.normalize(Cartesian3.lerp(chase.fromDirection, pose.direction, e, new Cartesian3()), new Cartesian3());
    const up = Cartesian3.normalize(Cartesian3.lerp(chase.fromUp, pose.up, e, new Cartesian3()), new Cartesian3());
    camera.setView({ destination, orientation: { direction, up } });
  });

  // Scroll to move the chase camera nearer or farther.
  const wheel = new ScreenSpaceEventHandler(scene.canvas);
  wheel.setInputAction((delta) => {
    if (!chase) return;
    const { minDistanceM, maxDistanceM } = config.camera.chase;
    // Cesium's wheel delta is positive when scrolling up (zoom in).
    chase.distanceM = CesiumMath.clamp(chase.distanceM * Math.exp(-delta / 600), minDistanceM, maxDistanceM);
  }, ScreenSpaceEventType.WHEEL);

  // ---- Public ----
  return {
    // Follow a new object (target: { entity, stateFor, sizeM }).
    track(newTarget) {
      target = newTarget;
      if (mode === "chase") startChase();
      else startOrbit();
    },
    // Stop following, and pull back to a whole-Earth view above the object.
    release() {
      flight++;
      stopChase();
      viewer.trackedEntity = undefined;
      const position = target?.entity.position.getValue(clock.currentTime);
      target = null;
      if (!position) return;
      const surface = scene.globe.ellipsoid.cartesianToCartographic(position);
      camera.flyTo({
        destination: Cartesian3.fromRadians(surface.longitude, surface.latitude, config.initialView.height),
        duration: config.camera.flyDurationSec,
      });
    },
    // "orbit" or "chase" (from the detail card toggle).
    setMode(newMode) {
      if (newMode === mode) return;
      mode = newMode;
      if (!target) return;
      if (mode === "chase") startChase();
      else {
        stopChase();
        startOrbit();
      }
    },
  };
}
