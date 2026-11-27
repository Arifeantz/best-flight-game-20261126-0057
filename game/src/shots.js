// The screenshot scenes behind ?shot=start|play|end. Each one flies the real
// rules forward from a fresh world, steered by the autopilot, so every frame is
// what a short game really looks like — and the same seed always gives the
// same frame. The end scene flies the whole course and lands, so it shows the
// win panel over the runway at golden hour.

import { STEP } from './config.js';
import { autopilot, resetWorld, SCREEN_LOSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, stepTitle, stepWorld } from './world.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 14;
const END_LIMIT_SECONDS = 420;

/** Fly `seconds` of autopilot; returns the events the flight produced. */
function flyFor(world, seconds) {
  let events = 0;
  for (let t = 0; t < seconds; t += STEP) {
    if (world.screen !== SCREEN_PLAY) break;
    const controls = autopilot(world, STEP);
    events |= stepWorld(world, controls.pitchIn, controls.rollIn, controls.throttleDelta, STEP);
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best score to show. start: the title over a live coastal flight. play: the
 * plane threading the rings mid-course. end: the win panel after a full flight
 * and a landing on the strip (or the lose panel if that flight came down short).
 */
export function stageShot(name, world) {
  resetWorld(world);
  if (name !== 'play' && name !== 'end') {
    world.screen = SCREEN_TITLE;
    for (let t = 0; t < START_SECONDS; t += STEP) stepTitle(world, STEP);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  world.screen = SCREEN_PLAY;
  if (name === 'play') {
    flyFor(world, PLAY_SECONDS);
    return { screen: world.screen === SCREEN_PLAY ? SCREEN_PLAY : world.screen, best: world.score };
  }
  flyFor(world, END_LIMIT_SECONDS);
  if (world.screen === SCREEN_PLAY) {
    // The autopilot ran out of time without landing: show the flight as it is.
    return { screen: SCREEN_PLAY, best: world.score };
  }
  return { screen: world.screen === SCREEN_WIN ? SCREEN_WIN : SCREEN_LOSE, best: world.score };
}
