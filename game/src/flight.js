// The aeroplane: an arcade flight model (pitch, roll, throttle, stall) and the
// low-poly bush plane's own mesh — cream fuselage, amber wings, red stripe, a
// spinning propeller — built from plain polygons, never a borrowed model.

import { PALETTE, PLANE, START } from './config.js';

// Basis vectors from heading (0 = north, -z), pitch (nose up positive) and roll
// (bank right positive). forward, right and up are unit and mutually perpendicular.
export function flightBasis(heading, pitch, roll) {
  const cp = Math.cos(pitch);
  const forward = { x: Math.sin(heading) * cp, y: Math.sin(pitch), z: -Math.cos(heading) * cp };
  const right0 = { x: Math.cos(heading), y: 0, z: Math.sin(heading) };
  const up0 = {
    x: -Math.sin(heading) * Math.sin(pitch),
    y: Math.cos(pitch),
    z: Math.cos(heading) * Math.sin(pitch),
  };
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  return {
    forward,
    right: {
      x: right0.x * cr + up0.x * sr,
      y: right0.y * cr + up0.y * sr,
      z: right0.z * cr + up0.z * sr,
    },
    up: {
      x: up0.x * cr - right0.x * sr,
      y: up0.y * cr - right0.y * sr,
      z: up0.z * cr - right0.z * sr,
    },
  };
}

export function createPlane() {
  return {
    x: START.x,
    y: START.y,
    z: START.z,
    heading: START.heading,
    pitch: 0,
    roll: 0,
    speed: START.speed,
    throttle: 0.62,
    propAngle: 0,
  };
}

export function resetPlane(plane) {
  const fresh = createPlane();
  Object.assign(plane, fresh);
}

// One fixed step of flight. pitchIn: -1 descend .. +1 climb; rollIn: -1 left .. +1 right.
// Returns vertical speed, so the world can judge landings and crashes.
export function stepFlight(plane, pitchIn, rollIn, throttle, dt) {
  const p = plane;
  p.throttle = throttle;
  const speedFactor = Math.max(0.35, Math.min(1, p.speed / PLANE.cruiseSpeed));
  p.pitch += pitchIn * PLANE.pitchRate * speedFactor * dt;
  p.roll += rollIn * PLANE.rollRate * dt;
  if (rollIn === 0) p.roll -= p.roll * 0.55 * dt;
  if (pitchIn === 0) p.pitch -= p.pitch * 0.35 * dt;
  p.pitch = Math.max(-PLANE.maxPitch, Math.min(PLANE.maxPitch, p.pitch));
  p.roll = Math.max(-PLANE.maxRoll, Math.min(PLANE.maxRoll, p.roll));
  // Banking right turns the nose right: heading grows toward the east.
  p.heading += Math.sin(p.roll) * PLANE.turnRate * (p.speed / PLANE.cruiseSpeed) * dt;

  const targetSpeed = PLANE.minSpeed + throttle * (PLANE.maxSpeed - PLANE.minSpeed);
  const accel = p.speed < targetSpeed ? PLANE.accel : PLANE.accel * 0.55;
  p.speed += Math.max(-accel * dt, Math.min(accel * dt, targetSpeed - p.speed));

  const basis = flightBasis(p.heading, p.pitch, p.roll);
  let verticalSpeed = p.speed * Math.sin(p.pitch);
  if (p.speed < PLANE.stallSpeed) {
    // Below flying speed the wing gives up: the nose drops and the plane sinks.
    verticalSpeed -= (PLANE.stallSpeed - p.speed) * 0.4;
    p.pitch -= 0.25 * dt;
  }
  p.x += basis.forward.x * p.speed * dt;
  p.y += verticalSpeed * dt;
  p.z += basis.forward.z * p.speed * dt;
  p.propAngle += (6 + throttle * 26) * dt;
  return verticalSpeed;
}

// The aircraft mesh, in local space: nose +z, wings along x, up +y. Each polygon
// is a list of local points plus a colour; the renderer transforms and fills them.
export function aircraftPolygons(propAngle) {
  const cream = PALETTE.planeCream;
  const amber = PALETTE.planeAmber;
  const red = PALETTE.planeRed;
  const glass = PALETTE.planeGlass;
  const dark = '#4a3a28';
  const blade = Math.sin(propAngle);
  const blade2 = Math.cos(propAngle);
  return [
    // Fuselage: a tapered body, cream above the red cheatline, amber below.
    { pts: [[-0.9, 0.2, -3.4], [0.9, 0.2, -3.4], [0.7, 0.9, 1.2], [-0.7, 0.9, 1.2]], colour: cream },
    { pts: [[-0.9, 0.2, -3.4], [-0.7, 0.9, 1.2], [-0.55, 0.9, 3.6], [-0.7, -0.1, 3.4]], colour: cream },
    { pts: [[0.9, 0.2, -3.4], [0.7, -0.1, 3.4], [0.55, 0.9, 3.6], [0.7, 0.9, 1.2]], colour: cream },
    { pts: [[-0.9, 0.2, -3.4], [0.9, 0.2, -3.4], [0.7, -0.1, 3.4], [-0.7, -0.1, 3.4]], colour: amber },
    { pts: [[-0.7, 0.9, 1.2], [0.7, 0.9, 1.2], [0.55, 0.9, 3.6], [-0.55, 0.9, 3.6]], colour: amber },
    { pts: [[-0.55, 0.9, 3.6], [0.55, 0.9, 3.6], [0.35, 0.35, 4.3], [-0.35, 0.35, 4.3]], colour: red },
    { pts: [[-0.7, -0.1, 3.4], [0.7, -0.1, 3.4], [0.35, 0.35, 4.3], [-0.35, 0.35, 4.3]], colour: red },
    // Canopy glass, set into the top of the fuselage.
    { pts: [[-0.5, 0.92, 0.4], [0.5, 0.92, 0.4], [0.42, 1.25, 1.9], [-0.42, 1.25, 1.9]], colour: glass },
    { pts: [[-0.5, 0.92, 0.4], [-0.42, 1.25, 1.9], [-0.35, 1.2, 2.6], [-0.42, 0.95, 2.2]], colour: glass },
    { pts: [[0.5, 0.92, 0.4], [0.42, 0.95, 2.2], [0.35, 1.2, 2.6], [0.42, 1.25, 1.9]], colour: glass },
    // Main wings, amber on top, cream below, with red tips.
    { pts: [[-5.6, 0.55, 0.9], [-0.8, 0.75, 1.5], [-0.8, 0.75, 2.4], [-5.2, 0.55, 2.1]], colour: amber },
    { pts: [[0.8, 0.75, 1.5], [5.6, 0.55, 0.9], [5.2, 0.55, 2.1], [0.8, 0.75, 2.4]], colour: amber },
    { pts: [[-5.6, 0.55, 0.9], [-5.2, 0.55, 2.1], [-4.4, 0.55, 2.0], [-4.7, 0.55, 0.95]], colour: red },
    { pts: [[5.6, 0.55, 0.9], [4.7, 0.55, 0.95], [4.4, 0.55, 2.0], [5.2, 0.55, 2.1]], colour: red },
    // Tailplane and fin.
    { pts: [[-2.1, 0.5, -3.3], [-0.6, 0.6, -3.1], [-0.6, 0.6, -2.4], [-1.9, 0.5, -2.5]], colour: amber },
    { pts: [[0.6, 0.6, -3.1], [2.1, 0.5, -3.3], [1.9, 0.5, -2.5], [0.6, 0.6, -2.4]], colour: amber },
    { pts: [[-0.12, 0.7, -3.4], [0.12, 0.7, -3.4], [0.1, 2.0, -3.1], [-0.1, 2.0, -3.1]], colour: red },
    // Propeller: two blades sweeping as the angle turns, plus the spinner.
    { pts: [[-0.18 * blade2, 1.5 * blade, 4.35], [0.18 * blade2, -1.5 * blade, 4.35], [0.18 * blade2 - 0.35 * blade, -1.5 * blade - 0.35 * blade2, 4.35], [-0.18 * blade2 - 0.35 * blade, 1.5 * blade - 0.35 * blade2, 4.35]], colour: dark },
    { pts: [[-0.3, -0.3, 4.3], [0.3, -0.3, 4.3], [0.3, 0.3, 4.3], [-0.3, 0.3, 4.3]], colour: amber },
    // Fixed landing gear, tucked under the fuselage.
    { pts: [[-0.7, -0.5, 2.2], [-0.5, -0.5, 2.2], [-0.5, -1.1, 2.2], [-0.7, -1.1, 2.2]], colour: dark },
    { pts: [[0.5, -0.5, 2.2], [0.7, -0.5, 2.2], [0.7, -1.1, 2.2], [0.5, -1.1, 2.2]], colour: dark },
  ];
}
