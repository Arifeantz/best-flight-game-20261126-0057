// Keyboard and mouse, together. The keyboard flies with arrows or WASD and
// Shift/Ctrl for the throttle; the mouse steers by where it sits on the screen
// (up climbs, left banks left), the wheel trims the throttle, and a click or
// Space confirms on the menus. Either device alone can fly the whole game.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;
  let mouseActive = false;
  let wheelDelta = 0;

  function keyOf(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  window.addEventListener('keydown', (event) => {
    const key = keyOf(event);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    if (event.repeat) return;
    keys.add(key);
    if (key === ' ' || key === 'Enter') actions |= ACTION_CONFIRM;
    if (key === 'p' || key === 'Escape') actions |= ACTION_PAUSE;
    if (key === 'r') actions |= ACTION_RESTART;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(keyOf(event));
  });
  window.addEventListener('blur', () => {
    keys.clear();
    mouseActive = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = (event.clientX - rect.left) / rect.width - 0.5;
    mouseY = (event.clientY - rect.top) / rect.height - 0.5;
    mouseActive = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    mouseX = (event.clientX - rect.left) / rect.width - 0.5;
    mouseY = (event.clientY - rect.top) / rect.height - 0.5;
    mouseActive = true;
    actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    wheelDelta += event.deltaY;
  }, { passive: false });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function held(...names) {
    return names.some((name) => keys.has(name));
  }

  return {
    // Pitch: +1 climb, -1 descend. Roll: +1 bank right, -1 bank left.
    // Keyboard wins while a key is held; otherwise the mouse steers.
    steering() {
      let pitch = 0;
      let roll = 0;
      if (held('ArrowUp', 'w')) pitch += 1;
      if (held('ArrowDown', 's')) pitch -= 1;
      if (held('ArrowRight', 'd')) roll += 1;
      if (held('ArrowLeft', 'a')) roll -= 1;
      if (pitch === 0 && mouseActive) pitch = Math.max(-1, Math.min(1, -mouseY * 2.4));
      if (roll === 0 && mouseActive) roll = Math.max(-1, Math.min(1, mouseX * 2.4));
      return { pitch, roll };
    },
    throttleDelta(dt) {
      let delta = 0;
      if (held('Shift')) delta += 0.55 * dt;
      if (held('Control')) delta -= 0.55 * dt;
      if (wheelDelta !== 0) {
        delta -= Math.max(-0.12, Math.min(0.12, wheelDelta * 0.0006));
        wheelDelta = 0;
      }
      return delta;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    anyKey() {
      return keys.size > 0;
    },
  };
}
