// Bank Shot FC entry point: canvas scaling, fixed-step loop, screenshot staging.
import { VIEW } from './config.js';
import { createInput, endFrame } from './input.js';
import { createMatch, stepMatch, stageShot } from './world.js';
import { render } from './render.js';
import { unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const input = createInput(canvas);
const state = createMatch();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  stageShot(state, shot);
  // A staged aim line for the play screenshot: mouse toward the top bank rail.
  input.mouse.x = 1060;
  input.mouse.y = 118;
  state.charging = shot === 'play';
  state.charge = 0.68;
  state.time = 3.25;
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
let accumulator = 0;
let announced = '';

function frame(now) {
  requestAnimationFrame(frame);
  const scale = Math.min(canvas.width / VIEW.w, canvas.height / VIEW.h);
  ctx.setTransform(scale, 0, 0, scale,
    (canvas.width - VIEW.w * scale) / 2, (canvas.height - VIEW.h * scale) / 2);

  if (shot) {
    render(ctx, state, input);
    return;
  }

  if (input.anyGesture) unlockAudio();
  accumulator += Math.min(0.1, (now - last) / 1000);
  last = now;
  const step = 1 / 120;
  while (accumulator >= step) {
    stepMatch(state, input, step);
    accumulator -= step;
    endFrame(input);
  }
  render(ctx, state, input);

  const line = `${state.phase} YOU ${state.score[0]} CPU ${state.score[1]}`;
  if (line !== announced) { announced = line; status.textContent = line; }
}
requestAnimationFrame(frame);
