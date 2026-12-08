// Keyboard and mouse input, scaled into the game's 1280x720 logical view.
import { VIEW } from './config.js';

export function createInput(canvas) {
  const input = {
    keys: new Set(), pressed: new Set(),
    mouse: { x: VIEW.w * 0.72, y: VIEW.h / 2, down: false, pressed: false, released: false, rightPressed: false },
    anyGesture: false,
  };
  const toView = (event) => {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW.w, rect.height / VIEW.h);
    const ox = (rect.width - VIEW.w * scale) / 2;
    const oy = (rect.height - VIEW.h * scale) / 2;
    input.mouse.x = (event.clientX - rect.left - ox) / scale;
    input.mouse.y = (event.clientY - rect.top - oy) / scale;
  };
  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
    if (!input.keys.has(key)) input.pressed.add(key);
    input.keys.add(key);
    input.anyGesture = true;
  });
  window.addEventListener('keyup', (event) => input.keys.delete(event.key.toLowerCase()));
  canvas.addEventListener('pointermove', toView);
  canvas.addEventListener('pointerdown', (event) => {
    toView(event);
    input.anyGesture = true;
    if (event.button === 2) input.mouse.rightPressed = true;
    else { input.mouse.down = true; input.mouse.pressed = true; }
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button !== 2 && input.mouse.down) { input.mouse.down = false; input.mouse.released = true; }
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  return input;
}

export function moveVector(input) {
  let x = 0, y = 0;
  if (input.keys.has('a') || input.keys.has('arrowleft')) x -= 1;
  if (input.keys.has('d') || input.keys.has('arrowright')) x += 1;
  if (input.keys.has('w') || input.keys.has('arrowup')) y -= 1;
  if (input.keys.has('s') || input.keys.has('arrowdown')) y += 1;
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len, active: x !== 0 || y !== 0 };
}

export function endFrame(input) {
  input.pressed.clear();
  input.mouse.pressed = false;
  input.mouse.released = false;
  input.mouse.rightPressed = false;
}
