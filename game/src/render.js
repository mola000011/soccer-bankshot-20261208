// Canvas rendering: striped arena pitch with glowing bank rails, crowd stands,
// readable kits, ball trail and height, scoreboard, clock and banners.
import { VIEW, PITCH, GOAL, PLAYER_R, BALL_R, TEAMS } from './config.js';
import { aimPath } from './world.js';

const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function seeded(i) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function drawCrowd(ctx, state) {
  const colors = ['#ffd23f', '#12d6c3', '#ff4f8b', '#e8f4ff', '#7c5cff', '#ff8a3d'];
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 96; i++) {
      const x = 34 + i * 12.7 + seeded(i * 3 + row) * 5;
      const bounce = Math.abs(Math.sin(state.time * (3 + state.excitement * 7) + i * 0.7 + row)) *
        (2 + state.excitement * 9);
      ctx.fillStyle = colors[(i + row * 2) % colors.length];
      ctx.globalAlpha = 0.55 + seeded(i + row * 40) * 0.45;
      ctx.beginPath();
      ctx.arc(x, 26 + row * 17 - bounce, 4.6, 0, Math.PI * 2);
      ctx.arc(x, VIEW.h - 22 - row * 17 + bounce, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawPitch(ctx, state) {
  // Surround and apron.
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  bg.addColorStop(0, '#0a2036'); bg.addColorStop(0.5, '#071a2c'); bg.addColorStop(1, '#0a2036');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  drawCrowd(ctx, state);

  ctx.fillStyle = '#0d3b2e';
  roundRect(ctx, PITCH.x - 58, PITCH.y - 34, PITCH.w + 116, PITCH.h + 68, 26);
  ctx.fill();

  // Mowing stripes.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? '#12805c' : '#0e7352';
    ctx.fillRect(PITCH.x + (PITCH.w / stripes) * i, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  const sheen = ctx.createRadialGradient(640, 378, 120, 640, 378, 780);
  sheen.addColorStop(0, 'rgba(255,255,220,0.13)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = sheen;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  // Markings.
  ctx.strokeStyle = 'rgba(255,255,255,0.88)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.beginPath(); ctx.moveTo(640, PITCH.y); ctx.lineTo(640, PITCH.y + PITCH.h); ctx.stroke();
  ctx.beginPath(); ctx.arc(640, 378, 82, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(640, 378, 5, 0, Math.PI * 2); ctx.fill();
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(side === 0 ? gx : gx - 150, 228, 150, 300);
    ctx.strokeRect(side === 0 ? gx : gx - 64, 288, 64, 180);
    ctx.beginPath();
    ctx.arc(gx + dir * 108, 378, 54, dir > 0 ? -0.95 : Math.PI - 0.95, dir > 0 ? 0.95 : Math.PI + 0.95);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(gx + dir * 108, 378, 4, 0, Math.PI * 2); ctx.fill();
  }

  drawGoals(ctx);
  drawRails(ctx, state);
}

function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? -1 : 1;
    const x0 = dir < 0 ? gx - GOAL.depth : gx;
    ctx.fillStyle = 'rgba(240,248,255,0.92)';
    ctx.fillRect(x0, GOAL.mouthTop, GOAL.depth, GOAL.mouthBottom - GOAL.mouthTop);
    ctx.strokeStyle = 'rgba(30,60,90,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(x0 + (GOAL.depth / 5) * i, GOAL.mouthTop);
      ctx.lineTo(x0 + (GOAL.depth / 5) * i, GOAL.mouthBottom);
      ctx.stroke();
    }
    for (let i = 1; i < 8; i++) {
      const y = GOAL.mouthTop + ((GOAL.mouthBottom - GOAL.mouthTop) / 8) * i;
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + GOAL.depth, y); ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeRect(x0, GOAL.mouthTop, GOAL.depth, GOAL.mouthBottom - GOAL.mouthTop);
    ctx.fillStyle = side === 0 ? TEAMS[0].kit : TEAMS[1].kit;
    ctx.beginPath(); ctx.arc(gx, GOAL.mouthTop, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(gx, GOAL.mouthBottom, 7, 0, Math.PI * 2); ctx.fill();
  }
}

function drawRails(ctx, state) {
  // The side rails are the bank walls: glowing amber so the mechanic reads instantly.
  const pulse = 0.72 + Math.sin(state.time * 4) * 0.18 + (state.ball.bankArmed ? 0.25 : 0);
  ctx.save();
  ctx.shadowColor = '#ffb703';
  ctx.shadowBlur = 16 * pulse;
  ctx.fillStyle = '#ffb703';
  ctx.fillRect(PITCH.x - 4, PITCH.y - 9, PITCH.w + 8, 9);
  ctx.fillRect(PITCH.x - 4, PITCH.y + PITCH.h, PITCH.w + 8, 9);
  ctx.restore();
  ctx.fillStyle = '#d7e6f2';
  ctx.fillRect(PITCH.x - 9, PITCH.y - 4, 9, GOAL.mouthTop - PITCH.y + 4);
  ctx.fillRect(PITCH.x - 9, GOAL.mouthBottom, 9, PITCH.y + PITCH.h - GOAL.mouthBottom + 4);
  ctx.fillRect(PITCH.x + PITCH.w, PITCH.y - 4, 9, GOAL.mouthTop - PITCH.y + 4);
  ctx.fillRect(PITCH.x + PITCH.w, GOAL.mouthBottom, 9, PITCH.y + PITCH.h - GOAL.mouthBottom + 4);
  ctx.fillStyle = 'rgba(20,16,0,0.85)';
  ctx.font = `800 13px ${FONT}`;
  ctx.textAlign = 'center';
  for (const x of [300, 640, 980]) {
    ctx.fillText('BANK WALL ×2', x, PITCH.y - 1);
    ctx.fillText('BANK WALL ×2', x, PITCH.y + PITCH.h + 8);
  }
}

function drawPlayer(ctx, state, p) {
  const team = TEAMS[p.team];
  const kit = p.isKeeper ? team.keeper : team.kit;
  const dark = p.isKeeper ? '#8a6d00' : team.kitDark;
  const isActive = p.team === 0 && state.players[state.active] === p && state.phase === 'play';
  const bob = Math.hypot(p.vx, p.vy) > 40 ? Math.sin(state.time * 13 + p.slot * 2 + p.team * 5) * 1.6 : 0;

  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + PLAYER_R + 4, PLAYER_R * 0.95, 6, 0, 0, Math.PI * 2); ctx.fill();

  if (isActive) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -state.time * 26;
    ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER_R + 9, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    // Stamina arc.
    ctx.strokeStyle = p.stamina > 0.3 ? '#7CFC9A' : '#ff5964';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 15, -Math.PI / 2, -Math.PI / 2 + p.stamina * Math.PI * 2);
    ctx.stroke();
  }

  const diveStretch = p.dive > 0 ? 1 + p.dive * 0.35 : 1;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  ctx.scale(diveStretch, 1);
  // Legs in stride.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  const stride = Math.sin(state.time * 13 + p.slot * 2) * (Math.hypot(p.vx, p.vy) > 40 ? 7 : 2);
  ctx.beginPath();
  ctx.moveTo(-5, 9); ctx.lineTo(-7 + stride, 19);
  ctx.moveTo(5, 9); ctx.lineTo(7 - stride, 19);
  ctx.stroke();
  // Kit body with a chest stripe.
  const body = ctx.createRadialGradient(-5, -7, 3, 0, 0, PLAYER_R + 3);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.25, kit);
  body.addColorStop(1, dark);
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(0, 0, PLAYER_R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = team.trim;
  ctx.fillRect(-PLAYER_R + 3, -3.5, (PLAYER_R - 3) * 2, 7);
  // Head.
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(p.face * 4, p.faceY * 4 - 1, 7.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#26303a';
  ctx.beginPath(); ctx.arc(p.face * 4, p.faceY * 4 - 3.4, 7.5, Math.PI, Math.PI * 2); ctx.fill();
  // Number.
  ctx.fillStyle = '#10202e';
  ctx.font = `900 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), 0, 8.5);
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
}

function drawBall(ctx, state) {
  const ball = state.ball;
  for (let i = 0; i < ball.trail.length; i++) {
    const t = ball.trail[i];
    ctx.fillStyle = ball.bankArmed ? 'rgba(255,183,3,0.34)' : 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.arc(t.x, t.y - t.h * 16, BALL_R * (0.35 + (i / ball.trail.length) * 0.55), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + BALL_R + 3, BALL_R * (1 - ball.height * 0.3), 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const y = ball.y - ball.height * 20;
  const r = BALL_R * (1 + ball.height * 0.28);
  if (ball.bankArmed) {
    ctx.save();
    ctx.shadowColor = '#ffb703';
    ctx.shadowBlur = 24;
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(ball.x, y, r + 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  const grad = ctx.createRadialGradient(ball.x - 4, y - 5, 2, ball.x, y, r + 2);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(1, '#c9d6e2');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(ball.x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,60,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#17242f';
  const spin = state.time * 3;
  for (let i = 0; i < 5; i++) {
    const a = spin + (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(ball.x, y, r * 0.3, 0, Math.PI * 2); ctx.fill();
}

function drawAim(ctx, state, input) {
  if (state.phase !== 'play' || !state.ball.owner || state.ball.owner.team !== 0) return;
  if (state.players[state.active] !== state.ball.owner) return;
  const path = aimPath(state, input);
  if (!path) return;
  ctx.save();
  ctx.strokeStyle = path.bank ? '#ffb703' : 'rgba(255,255,255,0.85)';
  ctx.lineWidth = state.charging ? 4.5 : 3;
  ctx.setLineDash([11, 9]);
  ctx.lineDashOffset = -state.time * 60;
  ctx.beginPath();
  ctx.moveTo(path.points[0].x, path.points[0].y);
  for (const pt of path.points.slice(1)) ctx.lineTo(pt.x, pt.y);
  ctx.stroke();
  ctx.setLineDash([]);
  if (path.bank && path.points[1]) {
    const b = path.points[1];
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.arc(b.x, b.y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1d1500';
    ctx.font = `900 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('BANK ×2', b.x, b.y + (b.y < 378 ? 34 : -24));
  }
  // Crosshair.
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(input.mouse.x, input.mouse.y, 11, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(input.mouse.x - 17, input.mouse.y); ctx.lineTo(input.mouse.x - 5, input.mouse.y);
  ctx.moveTo(input.mouse.x + 5, input.mouse.y); ctx.lineTo(input.mouse.x + 17, input.mouse.y);
  ctx.moveTo(input.mouse.x, input.mouse.y - 17); ctx.lineTo(input.mouse.x, input.mouse.y - 5);
  ctx.moveTo(input.mouse.x, input.mouse.y + 5); ctx.lineTo(input.mouse.x, input.mouse.y + 17);
  ctx.stroke();
  ctx.restore();

  if (state.charging) {
    const me = state.ball.owner;
    const w = 104;
    ctx.fillStyle = 'rgba(5,18,28,0.78)';
    roundRect(ctx, me.x - w / 2, me.y - 58, w, 15, 7); ctx.fill();
    const grad = ctx.createLinearGradient(me.x - w / 2, 0, me.x + w / 2, 0);
    grad.addColorStop(0, '#12d6c3'); grad.addColorStop(0.65, '#ffd23f'); grad.addColorStop(1, '#ff5964');
    ctx.fillStyle = grad;
    roundRect(ctx, me.x - w / 2 + 2, me.y - 56, (w - 4) * state.charge, 11, 5); ctx.fill();
  }
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function drawScoreboard(ctx, state) {
  const w = 520, x = 640 - w / 2, y = 62;
  ctx.fillStyle = 'rgba(4,17,28,0.92)';
  roundRect(ctx, x, y, w, 58, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, 58, 16); ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = TEAMS[0].kit;
  ctx.font = `900 27px ${FONT}`;
  ctx.fillText('YOU', x + 76, y + 39);
  ctx.fillStyle = TEAMS[1].kit;
  ctx.fillText('CPU', x + w - 76, y + 39);
  ctx.fillStyle = '#fff';
  ctx.font = `900 40px ${FONT}`;
  ctx.fillText(`${state.score[0]} – ${state.score[1]}`, 640, y + 38);
  ctx.font = `800 14px ${FONT}`;
  ctx.fillStyle = state.goldenGoal ? '#ffd23f' : '#bfe3ff';
  ctx.fillText(state.goldenGoal ? 'GOLDEN GOAL' : `CLOCK ${formatClock(state.clock)}`, 640, y + 54);

  ctx.fillStyle = '#ffd23f';
  ctx.font = `900 21px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('BANK SHOT FC', 34, 92);
  ctx.fillStyle = 'rgba(230,244,255,0.85)';
  ctx.font = `700 14px ${FONT}`;
  ctx.fillText('Ricochet wall soccer · bank goals count double', 34, 113);
  ctx.textAlign = 'right';
  ctx.fillText(state.ball.bankArmed ? 'BALL IS BANK-ARMED ×2' : 'First to lead at 0:00 wins', VIEW.w - 34, 92);
  ctx.fillText(`Shots ${state.stats.shots[0]}–${state.stats.shots[1]} · Banks ${state.stats.banks[0]}–${state.stats.banks[1]}`, VIEW.w - 34, 113);
  ctx.textAlign = 'center';
}

function drawBanner(ctx, state) {
  if (!state.banner || state.bannerTimer <= 0) return;
  const scale = state.phase === 'end' ? 1 : 1 + Math.min(0.35, Math.max(0, state.bannerTimer - 1.9) * 0.35);
  ctx.save();
  ctx.translate(640, 246);
  ctx.scale(scale, scale);
  ctx.font = `900 58px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(3,14,24,0.88)';
  ctx.strokeText(state.banner, 0, 0);
  ctx.fillStyle = state.banner.includes('BANK') || state.banner.includes('WIN') ? '#ffd23f' : '#ffffff';
  ctx.fillText(state.banner, 0, 0);
  ctx.restore();
}

function drawOverlay(ctx, state) {
  if (state.phase === 'title') {
    ctx.fillStyle = 'rgba(3,14,24,0.38)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.textAlign = 'center';
    ctx.font = `900 84px ${FONT}`;
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(3,14,24,0.9)';
    ctx.strokeText('BANK SHOT FC', 640, 252);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('BANK SHOT FC', 640, 252);
    ctx.font = `800 30px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Ricochet wall soccer — bank it off the rail for a double goal', 640, 302);
    ctx.font = `700 21px ${FONT}`;
    ctx.fillStyle = '#dff3ff';
    ctx.fillText('WASD move · Shift sprint · Mouse aim · Hold + release shoot · E pass · Space tackle · Q switch', 640, 470);
    ctx.fillText('2:00 match · tied at the whistle goes to golden goal', 640, 504);
    const pulse = 0.75 + Math.sin(state.time * 4) * 0.25;
    ctx.globalAlpha = pulse;
    ctx.font = `900 30px ${FONT}`;
    ctx.fillStyle = '#12d6c3';
    ctx.fillText('CLICK OR PRESS SPACE TO KICK OFF', 640, 574);
    ctx.globalAlpha = 1;
  } else if (state.phase === 'end') {
    ctx.fillStyle = 'rgba(3,14,24,0.45)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.textAlign = 'center';
    ctx.font = `800 27px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(
      `Final ${state.score[0]} – ${state.score[1]} · Shots ${state.stats.shots[0]}–${state.stats.shots[1]} · Bank goals ${state.stats.banks[0]}–${state.stats.banks[1]} · Passes ${state.stats.passes[0]}–${state.stats.passes[1]}`,
      640, 330);
    ctx.font = `900 30px ${FONT}`;
    ctx.fillStyle = '#12d6c3';
    ctx.fillText('PRESS R FOR A REMATCH', 640, 392);
  }
}

function drawFooter(ctx, state) {
  ctx.fillStyle = 'rgba(4,17,28,0.88)';
  roundRect(ctx, 238, VIEW.h - 44, 804, 32, 12); ctx.fill();
  ctx.fillStyle = '#e6f4ff';
  ctx.font = `700 16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('WASD move · Shift sprint · Aim mouse · Hold/release shoot · E pass · Space tackle · Q switch', 640, VIEW.h - 23);
  void state;
}

export function render(ctx, state, input) {
  ctx.clearRect(0, 0, VIEW.w, VIEW.h);
  drawPitch(ctx, state);
  drawAim(ctx, state, input);
  const sorted = [...state.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, state, p);
  drawBall(ctx, state);
  for (const c of state.confetti) {
    ctx.fillStyle = `hsl(${c.hue} 95% 62%)`;
    ctx.globalAlpha = Math.min(1, c.life);
    ctx.fillRect(c.x, c.y, c.size, c.size * 0.62);
  }
  ctx.globalAlpha = 1;
  drawScoreboard(ctx, state);
  drawFooter(ctx, state);
  drawOverlay(ctx, state);
  drawBanner(ctx, state);
}
