// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play,
// paused, win and lose.
//
// ?seed=N fixes the world. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady so a
// screenshot tool knows the frame is settled.

import { BEST_KEY, STEP } from './config.js';
import { createAudio } from './audio.js';
import { createWorld, EVENT_LOSE, EVENT_RING, EVENT_WIN, resetWorld, SCREEN_LOSE, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, stepTitle, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './render.js';
import { drawHud, drawScreen } from './hud.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  renderer.snap(world.plane);
  let painted = 0;
  function paint() {
    const size = renderer.getSize();
    renderer.draw(world, scene.screen, 0, 1 / 60);
    const ctx = canvas.getContext('2d');
    if (scene.screen === SCREEN_PLAY) drawHud(ctx, size.width, size.height, world, scene.best, 0);
    drawScreen(ctx, size.width, size.height, scene.screen, world, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let nowSeconds = 0;
  let shownHint = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetWorld(world);
    world.screen = SCREEN_PLAY;
    screen = SCREEN_PLAY;
    accumulator = 0;
    shownHint = false;
    audio.unlock();
    audio.click();
    announce('Flying. Thread the rings, then land on the runway.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_LOSE;
    if (world.score > best) {
      best = world.score;
      saveBest(best);
    }
    announce(won ? `Landed. Score ${world.score}. Best ${best}.` : `Flight over. ${world.loseReason} Score ${world.score}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_WIN || screen === SCREEN_LOSE) startGame();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        world.screen = SCREEN_PLAY;
        announce('Flying.');
      }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        world.screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        world.screen = SCREEN_PLAY;
        announce('Flying.');
      }
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_WIN || screen === SCREEN_LOSE)) startGame();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      stepTitle(world, STEP);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const steering = input.steering();
    const throttleDelta = input.throttleDelta(STEP);
    const events = stepWorld(world, steering.pitch, steering.roll, throttleDelta, STEP);
    if (events & EVENT_RING) audio.ring();
    if (events & EVENT_WIN) {
      audio.land();
      endGame(true);
    } else if (events & EVENT_LOSE) {
      audio.crash();
      audio.stopEngine();
      endGame(false);
    }
    if (!shownHint && world.elapsed > 1) {
      shownHint = true;
      world.message = 'Arrows or mouse to steer — Shift for throttle';
      world.messageTime = 4;
    }
  }

  function frame(nowMs) {
    requestAnimationFrame(frame);
    const now = nowMs / 1000;
    const dt = Math.min((nowMs - last) / 1000, MAX_FRAME);
    last = nowMs;
    nowSeconds = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const size = renderer.getSize();
    const ctx = canvas.getContext('2d');
    if (screen === SCREEN_PLAY || screen === SCREEN_TITLE) {
      renderer.draw(world, screen, nowSeconds, dt);
      if (screen === SCREEN_PLAY) drawHud(ctx, size.width, size.height, world, best, nowSeconds);
      if (screen === SCREEN_TITLE) drawScreen(ctx, size.width, size.height, screen, world, best);
      audio.setEngine(world.plane.throttle, world.plane.speed, screen === SCREEN_PLAY);
    } else {
      // Paused, won or lost: the last 3D frame stays on the canvas and the
      // panel draws over it, so the runway stays visible behind the result.
      drawScreen(ctx, size.width, size.height, screen, world, best);
      audio.setEngine(0, 0, false);
    }
  }

  // Leaving the tab pauses a running game rather than letting it fly unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      world.screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Golden Hour Ring Run. Press Space or click to fly.');
  requestAnimationFrame(frame);
}

// A read-only handle for automated playtests (and curious players): the live
// world and the current screen, so a test can steer and watch the real game.
window.__game = {
  world,
  get screen() {
    return world.screen;
  },
};

if (shot) runShot(shot);
else runGame();
