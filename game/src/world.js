// The game itself: its state (title, flying, paused, won, lost), the rings, the
// fuel and the clock, scoring, crashes and landings — and the autopilot that
// flies the screenshot scenes and proves the course can be won.

import { GAME, PLANE, RING_POINTS, RING_RADIUS, RINGS, RUNWAY, START } from './config.js';
import { createPlane, resetPlane, stepFlight } from './flight.js';
import { heightAt } from './terrain.js';

export const EVENT_RING = 1;
export const EVENT_WIN = 2;
export const EVENT_LOSE = 4;
export const EVENT_FUEL_LOW = 8;

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_LOSE = 'lose';

export function createWorld(seed) {
  return {
    seed,
    plane: createPlane(),
    screen: SCREEN_TITLE,
    score: 0,
    ringsPassed: 0,
    fuel: PLANE.startFuel,
    timeLeft: GAME.timeLimit,
    verticalSpeed: 0,
    message: '',
    messageTime: 0,
    loseReason: '',
    landed: false,
    goldenRun: false,
    fuelWarned: false,
    elapsed: 0,
    ringState: RINGS.map(() => 'later'),
  };
}

export function resetWorld(world) {
  resetPlane(world.plane);
  world.screen = SCREEN_TITLE;
  world.score = 0;
  world.ringsPassed = 0;
  world.fuel = PLANE.startFuel;
  world.timeLeft = GAME.timeLimit;
  world.verticalSpeed = 0;
  world.message = '';
  world.messageTime = 0;
  world.loseReason = '';
  world.landed = false;
  world.goldenRun = false;
  world.fuelWarned = false;
  world.elapsed = 0;
  world.ringState = RINGS.map(() => 'later');
}

function nextRing(world) {
  return world.ringsPassed < RINGS.length ? RINGS[world.ringsPassed] : null;
}

function onRunway(plane) {
  return (
    Math.abs(plane.x - RUNWAY.x) < RUNWAY.width / 2 + 4 &&
    plane.z > RUNWAY.z0 - 20 &&
    plane.z < RUNWAY.z1 + 20
  );
}

function finish(world, won, reason) {
  if (won) {
    world.screen = SCREEN_WIN;
    world.landed = true;
    world.goldenRun = world.ringsPassed === RINGS.length;
    let bonus = GAME.landingBonus;
    if (world.goldenRun) bonus += GAME.goldenBonus;
    bonus += Math.round(world.fuel) * 5 + Math.round(world.timeLeft) * 2;
    world.score += bonus;
    world.message = world.goldenRun ? 'GOLDEN RUN! Every ring, safe on the runway.' : 'Landed safely!';
  } else {
    world.screen = SCREEN_LOSE;
    world.loseReason = reason;
  }
  return won ? EVENT_WIN : EVENT_LOSE;
}

// One fixed step while flying. Returns an event bitmask for the caller to sound.
export function stepWorld(world, pitchIn, rollIn, throttleDelta, dt) {
  const plane = world.plane;
  let events = 0;
  plane.throttle = Math.max(0, Math.min(1, plane.throttle + throttleDelta));
  world.verticalSpeed = stepFlight(plane, pitchIn, rollIn, plane.throttle, dt);
  world.elapsed += dt;
  world.timeLeft -= dt;
  world.fuel -= (PLANE.fuelDrain + plane.throttle * PLANE.fuelDrainThrottle) * dt;
  if (world.messageTime > 0) world.messageTime -= dt;

  if (!world.fuelWarned && world.fuel < 20) {
    world.fuelWarned = true;
    world.message = 'FUEL LOW — head for the runway!';
    world.messageTime = 4;
    events |= EVENT_FUEL_LOW;
  }

  // Rings: passing within the hoop, close to its plane, counts.
  const ring = nextRing(world);
  if (ring) {
    const dx = plane.x - ring.x;
    const dy = plane.y - ring.y;
    const dz = plane.z - ring.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < RING_RADIUS * 0.92) {
      world.ringsPassed += 1;
      world.score += RING_POINTS;
      world.ringState[world.ringsPassed - 1] = 'done';
      world.message = `RING ${world.ringsPassed} OF ${RINGS.length}!  +${RING_POINTS}`;
      world.messageTime = 2.2;
      events |= EVENT_RING;
    }
  }

  const ground = heightAt(plane.x, plane.z);
  if (plane.y <= ground + 1.5) {
    // Touching down on the strip, slow and level, is a landing; anywhere else, a crash.
    if (
      onRunway(plane) &&
      Math.abs(world.verticalSpeed) < GAME.maxLandingSink &&
      plane.speed < GAME.maxLandingSpeed &&
      Math.abs(plane.roll) < 0.3
    ) {
      plane.y = ground + 1.5;
      return finish(world, true, '') | events;
    }
    const reason = ground <= 0.5 ? 'Ditched in the sea.' : 'Crashed into the ground.';
    return finish(world, false, reason) | events;
  }
  if (world.fuel <= 0) {
    world.fuel = 0;
    return finish(world, false, 'Out of fuel — the engine quit over the coast.') | events;
  }
  if (world.timeLeft <= 0) {
    world.timeLeft = 0;
    return finish(world, false, 'Out of time — the sun set on the run.') | events;
  }
  return events;
}

// The autopilot: steers at the next ring, then at the runway threshold, then flares
// onto the strip. It flies the same rules a player does, so the screenshot scenes
// and the win path are real flights, not staged poses.
export function autopilot(world, dt) {
  const plane = world.plane;
  const ring = nextRing(world);
  let target;
  let wantThrottle = 0.68;
  if (ring) {
    target = ring;
  } else if (plane.z < RUNWAY.z0 - 260) {
    // Line up high over the threshold, then descend along the strip.
    target = { x: RUNWAY.x, y: 110, z: RUNWAY.z0 + 40 };
    wantThrottle = 0.55;
  } else {
    // Final: follow the centreline down the strip. The target stays ahead of
    // the plane, so it never flies past a fixed point and turns back for it.
    // It sits below the touchdown height, so the plane is always settling
    // onto the strip rather than hovering just above it.
    const aheadZ = Math.min(plane.z + 220, RUNWAY.z1 - 60);
    target = { x: RUNWAY.x, y: 10, z: aheadZ };
    wantThrottle = 0.3;
  }
  const dx = target.x - plane.x;
  const dz = target.z - plane.z;
  const dy = target.y - plane.y;
  const dist = Math.max(1, Math.hypot(dx, dz));
  // Heading to the target, in the same convention as the flight model.
  let wantHeading = Math.atan2(dx, -dz);
  let headingError = wantHeading - plane.heading;
  while (headingError > Math.PI) headingError -= Math.PI * 2;
  while (headingError < -Math.PI) headingError += Math.PI * 2;
  // Steep turns are flown slower: a tight turn at cruise speed overshoots the
  // next ring and costs a whole circle to come back from.
  if (Math.abs(headingError) > 0.55) wantThrottle = Math.min(wantThrottle, 0.45);
  const wantRoll = Math.max(-0.85, Math.min(0.85, headingError * 1.4));
  let rollIn = Math.max(-1, Math.min(1, (wantRoll - plane.roll) * 2.2));
  // Pitch chases a wanted vertical speed, not the target height directly: climb
  // firmly toward a ring, but hold a gentle glide on the final approach so the
  // touchdown is slow and level enough to count as a landing.
  const maxSink = ring ? 6 : 5.5;
  const maxClimb = ring ? 9 : 4;
  const wantVy = Math.max(-maxSink, Math.min(maxClimb, dy * 0.45));
  const wantPitch = Math.asin(Math.max(-0.45, Math.min(0.45, wantVy / Math.max(20, plane.speed))));
  let pitchIn = Math.max(-1, Math.min(1, (wantPitch - plane.pitch) * 2.4));
  // On final approach, hold the glide: small corrections only.
  if (!ring && plane.z > RUNWAY.z0 - 260) {
    pitchIn = Math.max(-0.6, Math.min(0.6, pitchIn));
    rollIn = Math.max(-0.6, Math.min(0.6, rollIn));
  }
  const throttleDelta = (wantThrottle - plane.throttle) * dt * 1.5;
  return { pitchIn, rollIn, throttleDelta };
}

// Title-screen ambience: the world idles with the plane cruising the coast on
// autopilot, so the title sits over a living scene rather than a still image.
export function stepTitle(world, dt) {
  const controls = autopilot(world, dt);
  stepWorld(world, controls.pitchIn, controls.rollIn, controls.throttleDelta, dt);
  if (world.screen !== SCREEN_TITLE) {
    // A title flight that ends (it flew the whole course) simply restarts itself.
    resetWorld(world);
    world.screen = SCREEN_TITLE;
  }
  world.timeLeft = GAME.timeLimit;
  world.fuel = PLANE.startFuel;
  world.score = 0;
}
