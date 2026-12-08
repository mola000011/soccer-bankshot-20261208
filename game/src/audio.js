// Tiny synthesized sound: kicks, wall pings, whistle and a crowd swell. No audio files.
let ctx = null;
let master = null;

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

function tone(freq, dur, type = 'sine', gain = 0.2, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, gain, filterFreq, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = filterFreq; filter.Q.value = 0.7;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t);
}

export const sfx = {
  kick(power = 0.5) { tone(120 + power * 60, 0.12, 'sine', 0.35, 55); noiseBurst(0.05, 0.12, 900); },
  pass() { tone(170, 0.09, 'sine', 0.2, 80); },
  wall() { tone(880, 0.09, 'triangle', 0.14, 620); },
  tackle() { noiseBurst(0.1, 0.22, 500); tone(90, 0.1, 'square', 0.08, 60); },
  save() { noiseBurst(0.14, 0.3, 700); tone(220, 0.14, 'triangle', 0.16, 140); },
  whistle(times = 1) { for (let i = 0; i < times; i++) tone(2350, 0.22, 'square', 0.06, null, i * 0.3); },
  goal(bank) {
    noiseBurst(1.4, 0.4, 1200);
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, 'triangle', 0.18, null, i * 0.11));
    if (bank) [1319, 1568].forEach((f, i) => tone(f, 0.4, 'triangle', 0.2, null, 0.45 + i * 0.12));
  },
};
