// Turning a model to face the right way in orbit.
//
// 1. Axis fix. Our models are built in Blender with documented axes
//    (CLAUDE.md "3D model conventions"). But Cesium rotates every glTF model
//    so that glTF's "forward" (+Z) points along Cesium's +X; combined with
//    Blender's own export conversion, Blender +X lands on +Y and Blender +Y
//    on -X (a 90° turn about the vertical axis). MODEL_AXIS_FIX turns it
//    back, so Blender's axes and Cesium's agree exactly. (Verified by
//    running Cesium's own axis-correction matrix; see Phase 5 notes.)
//
// 2. Attitude. Given where an object is and how it's moving, build its
//    body axes in Earth-fixed coordinates:
//    - satellites: -Z toward Earth, +X along the direction of travel
//    - rocket stages (long axis Z, engine at -Z): nose along the direction
//      of travel (spent stages really tumble; this just looks natural)
import { Cartesian3, Math as CesiumMath, Matrix3, Quaternion } from "cesium";

export const MODEL_AXIS_FIX = Quaternion.fromAxisAngle(Cartesian3.UNIT_Z, CesiumMath.toRadians(-90));

const scratch = {
  up: new Cartesian3(),
  forward: new Cartesian3(),
  side: new Cartesian3(),
  matrix: new Matrix3(),
  body: new Quaternion(),
};

// Rotation matrix whose columns are the body's X, Y, Z axes.
function frameToQuaternion(x, y, z, result) {
  const m = scratch.matrix;
  Matrix3.setColumn(m, 0, x, m);
  Matrix3.setColumn(m, 1, y, m);
  Matrix3.setColumn(m, 2, z, m);
  return Quaternion.fromRotationMatrix(m, result);
}

// position, velocity: Cartesian3 in Earth-fixed axes (any units).
// kind: "satellite" (default) or "rocket_body".
// Returns the entity orientation (model axes -> Earth-fixed), axis fix included.
export function attitude(position, velocity, kind, result = new Quaternion()) {
  const up = Cartesian3.normalize(position, scratch.up); // away from Earth's center
  // Direction of travel, made exactly perpendicular to "up".
  const along = Cartesian3.multiplyByScalar(up, Cartesian3.dot(velocity, up), scratch.forward);
  const forward = Cartesian3.normalize(Cartesian3.subtract(velocity, along, scratch.forward), scratch.forward);

  if (kind === "rocket_body") {
    // Z = nose along the direction of travel, X = up, Y completes the frame.
    const y = Cartesian3.cross(forward, up, scratch.side);
    frameToQuaternion(up, y, forward, scratch.body);
  } else {
    // Z = up (so -Z faces Earth), X = direction of travel, Y = Z cross X.
    const y = Cartesian3.cross(up, forward, scratch.side);
    frameToQuaternion(forward, y, up, scratch.body);
  }
  return Quaternion.multiply(scratch.body, MODEL_AXIS_FIX, result);
}

// Rockets in flight: nose (+Z) along the actual direction of motion
// (straight up at liftoff, tipping over as they gain speed), +X kept as
// close to "up" as possible. Falls back to east for straight-up flight.
export function noseAlong(position, direction, result = new Quaternion()) {
  const up = Cartesian3.normalize(position, scratch.up);
  const z = Cartesian3.normalize(direction, scratch.forward);
  // x = up minus its component along z (so x is perpendicular to z).
  const x = Cartesian3.subtract(up, Cartesian3.multiplyByScalar(z, Cartesian3.dot(up, z), scratch.side), scratch.side);
  if (Cartesian3.magnitude(x) < 1e-3) {
    Cartesian3.cross(Cartesian3.UNIT_Z, up, x); // east
  }
  Cartesian3.normalize(x, x);
  const y = Cartesian3.cross(z, x, new Cartesian3()); // right-handed: x cross y = z
  frameToQuaternion(x, y, z, scratch.body);
  return Quaternion.multiply(scratch.body, MODEL_AXIS_FIX, result);
}
