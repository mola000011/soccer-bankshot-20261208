// Match simulation: possession, dribbling, passing, charged bank shots off the
// arena walls, pressing AI, keeper dives, stamina, clock and golden goal.
import { PITCH, GOAL, MATCH_SECONDS, PLAYER_R, BALL_R, TEAMS, RULES } from './config.js';
import { moveVector } from './input.js';
import { sfx } from './audio.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pitchX = (f) => PITCH.x + f * PITCH.w;
const pitchY = (f) => PITCH.y + f * PITCH.h;

function makePlayer(team, slot) {
  const [fx, fy] = TEAMS[team].formation[slot];
  return {
    team, slot, number: TEAMS[team].numbers[slot],
    x: pitchX(fx), y: pitchY(fy), vx: 0, vy: 0,
    homeX: pitchX(fx), homeY: pitchY(fy),
    face: TEAMS[team].attack, faceY: 0,
    stamina: 1, cooldown: 0, think: Math.random() * 0.4, dive: 0, kickAnim: 0,
    isKeeper: slot === 0,
  };
}

export function createMatch() {
  const state = {
    phase: 'title', // title | play | goal | end
    time: 0, clock: MATCH_SECONDS, goldenGoal: false,
    score: [0, 0], lastGoal: null, goalTimer: 0, banner: '', bannerTimer: 0,
    players: [], active: 3, charge: 0, charging: false,
    excitement: 0.25, confetti: [], message: '',
    ball: { x: 640, y: 378, vx: 0, vy: 0, owner: null, lastKickTeam: -1, bankArmed: false, bounces: 0, height: 0, trail: [], looseTimer: 0 },
    stats: { shots: [0, 0], banks: [0, 0], passes: [0, 0] },
  };
  resetPlayers(state);
  return state;
}

export function resetPlayers(state, kickoffTeam = 0) {
  state.players = [];
  for (let team = 0; team < 2; team++)
    for (let slot = 0; slot < 5; slot++) state.players.push(makePlayer(team, slot));
  const pivot = state.players[kickoffTeam * 5 + 3];
  pivot.x = 640 - TEAMS[kickoffTeam].attack * 26;
  pivot.y = 378;
  state.ball.x = 640; state.ball.y = 378;
  state.ball.vx = 0; state.ball.vy = 0;
  state.ball.owner = pivot; state.ball.bankArmed = false; state.ball.bounces = 0;
  state.ball.lastKickTeam = kickoffTeam; state.ball.height = 0; state.ball.trail = [];
  state.active = 3;
  state.charge = 0; state.charging = false;
}

export function startMatch(state) {
  state.score = [0, 0];
  state.clock = MATCH_SECONDS;
  state.goldenGoal = false;
  state.stats = { shots: [0, 0], banks: [0, 0], passes: [0, 0] };
  resetPlayers(state, 0);
  state.phase = 'play';
  setBanner(state, 'KICK OFF!', 1.1);
  sfx.whistle(1);
}

function setBanner(state, text, seconds) {
  state.banner = text;
  state.bannerTimer = seconds;
}

function goalCenterX(teamAttacking) {
  return teamAttacking === 0 ? PITCH.x + PITCH.w : PITCH.x;
}

// Predicted aim path for the charge shot: straight ray plus one wall reflection,
// so the player can line up a BANK x2 off the top or bottom rail.
export function aimPath(state, input) {
  const owner = state.ball.owner;
  if (!owner) return null;
  const dx = input.mouse.x - owner.x, dy = input.mouse.y - owner.y;
  const len = Math.hypot(dx, dy) || 1;
  let vx = dx / len, vy = dy / len;
  let x = state.ball.x, y = state.ball.y;
  const points = [{ x, y }];
  let bank = false;
  for (let leg = 0; leg < 2; leg++) {
    let t = 1400;
    if (vx > 0) t = Math.min(t, (PITCH.x + PITCH.w - BALL_R - x) / vx);
    if (vx < 0) t = Math.min(t, (PITCH.x + BALL_R - x) / vx);
    if (vy > 0) t = Math.min(t, (PITCH.y + PITCH.h - BALL_R - y) / vy);
    if (vy < 0) t = Math.min(t, (PITCH.y + BALL_R - y) / vy);
    t = Math.max(0, t);
    x += vx * t; y += vy * t;
    points.push({ x, y });
    const hitSide = Math.abs(y - (PITCH.y + BALL_R)) < 2 || Math.abs(y - (PITCH.y + PITCH.h - BALL_R)) < 2;
    if (leg === 0 && hitSide) { bank = true; vy = -vy; } else break;
  }
  return { points, bank, angle: Math.atan2(dy, dx) };
}

function kickBall(state, player, angle, speed, isShot) {
  const ball = state.ball;
  ball.owner = null;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.lastKickTeam = player.team;
  ball.bankArmed = false;
  ball.bounces = 0;
  ball.looseTimer = 0.16;
  ball.height = isShot ? clamp(speed / 1300, 0.25, 1) : 0.12;
  player.kickAnim = 0.28;
  player.cooldown = 0.35;
  if (isShot) { state.stats.shots[player.team]++; sfx.kick(speed / RULES.shotMaxSpeed); }
  else { state.stats.passes[player.team]++; sfx.pass(); }
}

function bestPassTarget(state, player, aimAngle = null) {
  let best = null, bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== player.team || mate === player || mate.isKeeper) continue;
    const forward = (mate.x - player.x) * TEAMS[player.team].attack;
    let score = forward * 0.9 - dist(player, mate) * 0.25;
    if (aimAngle !== null) {
      const ang = Math.atan2(mate.y - player.y, mate.x - player.x);
      let diff = Math.abs(ang - aimAngle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      score -= diff * 420;
    }
    // Prefer a lane no opponent is standing in.
    for (const opp of state.players) {
      if (opp.team === player.team) continue;
      const d = pointSegmentDistance(opp, player, mate);
      if (d < 46) score -= (46 - d) * 3;
    }
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

function pointSegmentDistance(p, a, b) {
  const abx = b.x - a.x, aby = b.y - a.y;
  const t = clamp(((p.x - a.x) * abx + (p.y - a.y) * aby) / ((abx * abx + aby * aby) || 1), 0, 1);
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
}

function passTo(state, player, target) {
  if (!target) return;
  const lead = 0.32;
  const tx = target.x + target.vx * lead, ty = target.y + target.vy * lead;
  kickBall(state, player, Math.atan2(ty - state.ball.y, tx - state.ball.x),
    clamp(dist(state.ball, target) * 2.1, 380, RULES.passSpeed), false);
}

function nearestOutfield(state, team, point) {
  let best = null, bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== team || p.isKeeper) continue;
    const d = dist(p, point);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function steer(player, tx, ty, speed, dt) {
  const dx = tx - player.x, dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { player.vx *= 0.8; player.vy *= 0.8; return; }
  const want = Math.min(speed, d * 4);
  player.vx += ((dx / d) * want - player.vx) * Math.min(1, dt * 7);
  player.vy += ((dy / d) * want - player.vy) * Math.min(1, dt * 7);
}

function aiThink(state, player, dt) {
  const ball = state.ball;
  const attack = TEAMS[player.team].attack;
  const goalX = goalCenterX(player.team);
  const ownGoalX = goalCenterX(1 - player.team);
  player.think -= dt;

  if (player.isKeeper) {
    const threat = clamp(1 - Math.abs(ball.x - ownGoalX) / 520, 0, 1);
    const tx = ownGoalX - attack * (34 + threat * 26);
    const ty = clamp(378 + (ball.y - 378) * (0.45 + threat * 0.4), GOAL.mouthTop - 26, GOAL.mouthBottom + 26);
    steer(player, tx, ty, 330 + threat * 190, dt);
    if (ball.owner === player && player.think <= 0) {
      passTo(state, player, bestPassTarget(state, player));
      player.think = 0.8;
    }
    return;
  }

  if (ball.owner === player) {
    // CPU carrier (or a human teammate briefly): drive, then shoot or slip a pass.
    const distGoal = Math.abs(goalX - player.x);
    const pressured = state.players.some((o) => o.team !== player.team && dist(o, player) < 74);
    if (player.think <= 0) {
      player.think = 0.55 + Math.random() * 0.45;
      if (distGoal < 470 && (Math.random() < 0.66 || distGoal < 260)) {
        // Aim for a corner; sometimes deliberately bank it off the far rail.
        const bankShot = Math.random() < 0.34 && distGoal > 260;
        let aimY = Math.random() < 0.5 ? GOAL.mouthTop + 22 : GOAL.mouthBottom - 22;
        if (bankShot) {
          const railY = player.y < 378 ? PITCH.y + BALL_R : PITCH.y + PITCH.h - BALL_R;
          aimY = 2 * railY - aimY; // mirror the goal across the rail: true ricochet line
        }
        kickBall(state, player, Math.atan2(aimY - ball.y, goalX - ball.x),
          760 + Math.random() * 330, true);
        return;
      }
      if (pressured && Math.random() < 0.5) { passTo(state, player, bestPassTarget(state, player)); return; }
    }
    const laneY = clamp(player.y + Math.sin(state.time * 1.7 + player.slot * 2.1) * 90, PITCH.y + 60, PITCH.y + PITCH.h - 60);
    steer(player, goalX - attack * 70, laneY, 252, dt);
    return;
  }

  const ownerTeam = ball.owner ? ball.owner.team : -1;
  const chaser = nearestOutfield(state, player.team, ball);
  const secondChaser = state.players
    .filter((p) => p.team === player.team && !p.isKeeper && p !== chaser)
    .sort((a, b) => dist(a, ball) - dist(b, ball))[0];

  if (ownerTeam !== player.team && (player === chaser || player === secondChaser)) {
    // Pressing: nearest hunts the ball, second cuts the return lane.
    if (player === chaser) steer(player, ball.x, ball.y, 292, dt);
    else steer(player, (ball.x + ownGoalX) / 2, ball.y * 0.72 + 378 * 0.28, 262, dt);
    return;
  }

  // Shape: anchor shifted toward the ball, pushed up when we have it.
  const shiftX = (ball.x - 640) * 0.34 + (ownerTeam === player.team ? attack * 58 : -attack * 26);
  const shiftY = (ball.y - 378) * 0.3;
  steer(player,
    clamp(player.homeX + shiftX, PITCH.x + 34, PITCH.x + PITCH.w - 34),
    clamp(player.homeY + shiftY, PITCH.y + 40, PITCH.y + PITCH.h - 40),
    238, dt);
}

function humanControl(state, input, dt) {
  const ball = state.ball;
  if (input.pressed.has('q')) {
    const sorted = state.players
      .filter((p) => p.team === 0 && !p.isKeeper)
      .sort((a, b) => dist(a, ball) - dist(b, ball));
    const current = state.players[state.active];
    const next = sorted.find((p) => p !== current) || sorted[0];
    state.active = state.players.indexOf(next);
  }
  // Auto-switch to the carrier, or to the nearest chaser when defending loose.
  if (ball.owner && ball.owner.team === 0 && !ball.owner.isKeeper)
    state.active = state.players.indexOf(ball.owner);

  const me = state.players[state.active];
  const move = moveVector(input);
  const sprinting = (input.keys.has('shift')) && me.stamina > 0.02 && move.active;
  const speed = sprinting ? 392 : 288;
  if (sprinting) me.stamina = Math.max(0, me.stamina - RULES.sprintStaminaDrain * dt);
  if (move.active) {
    me.vx += (move.x * speed - me.vx) * Math.min(1, dt * 10);
    me.vy += (move.y * speed - me.vy) * Math.min(1, dt * 10);
  } else { me.vx *= Math.pow(0.0015, dt); me.vy *= Math.pow(0.0015, dt); }

  if (ball.owner === me) {
    const aim = aimPath(state, input);
    if (input.mouse.pressed) { state.charging = true; state.charge = 0; }
    if (state.charging && input.mouse.down)
      state.charge = clamp(state.charge + dt / 0.85, 0, 1);
    if (state.charging && input.mouse.released) {
      kickBall(state, me, aim.angle,
        RULES.shotMinSpeed + state.charge * (RULES.shotMaxSpeed - RULES.shotMinSpeed), true);
      state.charging = false; state.charge = 0;
    }
    if (input.pressed.has('e') || input.mouse.rightPressed) {
      passTo(state, me, bestPassTarget(state, me, aim.angle));
      state.charging = false; state.charge = 0;
    }
  } else {
    state.charging = false; state.charge = 0;
    // Slide tackle: lunge at the carrier when close.
    if ((input.pressed.has(' ') || input.mouse.pressed) && me.cooldown <= 0) {
      const carrier = ball.owner;
      if (carrier && carrier.team === 1 && dist(me, carrier) < 92) {
        me.vx += (carrier.x - me.x) * 4.4;
        me.vy += (carrier.y - me.y) * 4.4;
        me.cooldown = 0.7;
        if (Math.random() < 0.78) {
          ball.owner = me;
          ball.lastKickTeam = 0; ball.bankArmed = false;
          sfx.tackle();
          setBanner(state, 'WON IT BACK!', 0.8);
        } else {
          me.stamina = Math.max(0, me.stamina - 0.12);
          sfx.tackle();
        }
      }
    }
  }
}

function integratePlayers(state, dt) {
  for (const p of state.players) {
    if (p.team === 0 && state.players[state.active] !== p && state.phase === 'play') aiThink(state, p, dt);
    if (p.team === 1 && state.phase === 'play') aiThink(state, p, dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = clamp(p.x, PITCH.x + PLAYER_R - 6, PITCH.x + PITCH.w - PLAYER_R + 6);
    p.y = clamp(p.y, PITCH.y + PLAYER_R - 4, PITCH.y + PITCH.h - PLAYER_R + 4);
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > 24) { p.face = p.vx / sp; p.faceY = p.vy / sp; }
    p.stamina = clamp(p.stamina + RULES.staminaRegen * dt * (sp < 200 ? 1 : 0.35), 0, 1);
    p.cooldown = Math.max(0, p.cooldown - dt);
    p.kickAnim = Math.max(0, p.kickAnim - dt);
    p.dive = Math.max(0, p.dive - dt * 2.2);
  }
  // Soft separation so bodies never stack.
  for (let i = 0; i < state.players.length; i++) {
    for (let j = i + 1; j < state.players.length; j++) {
      const a = state.players[i], b = state.players[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 3;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        a.x -= (dx / d) * push; a.y -= (dy / d) * push;
        b.x += (dx / d) * push; b.y += (dy / d) * push;
      }
    }
  }
}

function scoreGoal(state, scoringTeam) {
  const ball = state.ball;
  const bank = ball.bankArmed && ball.lastKickTeam === scoringTeam;
  const points = bank ? RULES.bankGoalPoints : RULES.normalGoalPoints;
  state.score[scoringTeam] += points;
  if (bank) state.stats.banks[scoringTeam]++;
  state.lastGoal = { team: scoringTeam, bank, points };
  state.excitement = 1;
  sfx.goal(bank);
  sfx.whistle(1);
  for (let i = 0; i < 90; i++) {
    state.confetti.push({
      x: ball.x, y: ball.y,
      vx: (Math.random() - 0.5) * 520, vy: -Math.random() * 420 - 60,
      life: 1.4 + Math.random(), hue: [174, 45, 336, 210][i % 4], size: 4 + Math.random() * 5,
    });
  }
  if (state.goldenGoal || state.clock <= 0) {
    state.phase = 'end';
    setBanner(state, scoringTeam === 0 ? 'YOU WIN!' : 'CPU WINS', 99);
    sfx.whistle(3);
  } else {
    state.phase = 'goal';
    state.goalTimer = 2.3;
    setBanner(state, bank ? `BANK SHOT! +${points}` : 'GOAL!', 2.2);
  }
}

function stepBall(state, dt) {
  const ball = state.ball;
  ball.trail.push({ x: ball.x, y: ball.y, h: ball.height });
  if (ball.trail.length > 16) ball.trail.shift();
  ball.height = Math.max(0, ball.height - dt * 0.85);
  ball.looseTimer = Math.max(0, ball.looseTimer - dt);

  if (ball.owner) {
    const o = ball.owner;
    const aimFace = o.team === 0 && state.players[state.active] === o && state.phase === 'play'
      ? null : null;
    void aimFace;
    const fx = o.face, fy = o.faceY;
    const dribbleDist = PLAYER_R + BALL_R + 3 + Math.hypot(o.vx, o.vy) * 0.045;
    ball.x += (o.x + fx * dribbleDist - ball.x) * Math.min(1, dt * 16);
    ball.y += (o.y + fy * dribbleDist - ball.y) * Math.min(1, dt * 16);
    ball.vx = o.vx; ball.vy = o.vy;
    return;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const decay = Math.exp(-RULES.ballFriction * dt);
  ball.vx *= decay; ball.vy *= decay;

  const left = PITCH.x + BALL_R, right = PITCH.x + PITCH.w - BALL_R;
  const top = PITCH.y + BALL_R, bottom = PITCH.y + PITCH.h - BALL_R;
  const inMouth = ball.y > GOAL.mouthTop && ball.y < GOAL.mouthBottom;

  if (ball.y < top) { ball.y = top; ball.vy = Math.abs(ball.vy) * RULES.wallRestitution; wallHit(state, true); }
  if (ball.y > bottom) { ball.y = bottom; ball.vy = -Math.abs(ball.vy) * RULES.wallRestitution; wallHit(state, true); }
  if (ball.x < left && !inMouth) { ball.x = left; ball.vx = Math.abs(ball.vx) * RULES.wallRestitution; wallHit(state, false); }
  if (ball.x > right && !inMouth) { ball.x = right; ball.vx = -Math.abs(ball.vx) * RULES.wallRestitution; wallHit(state, false); }

  if (state.phase === 'play' && inMouth) {
    if (ball.x < PITCH.x - 8) { scoreGoal(state, 1); return; }
    if (ball.x > PITCH.x + PITCH.w + 8) { scoreGoal(state, 0); return; }
  }
  if (ball.x < PITCH.x - GOAL.depth) { ball.x = PITCH.x - GOAL.depth; ball.vx = Math.abs(ball.vx) * 0.3; }
  if (ball.x > PITCH.x + PITCH.w + GOAL.depth) { ball.x = PITCH.x + PITCH.w + GOAL.depth; ball.vx = -Math.abs(ball.vx) * 0.3; }

  // Pickups, interceptions and keeper saves.
  const speed = Math.hypot(ball.vx, ball.vy);
  for (const p of state.players) {
    const d = dist(p, ball);
    const reach = p.isKeeper ? PLAYER_R + BALL_R + 13 : PLAYER_R + BALL_R + 2;
    if (d > reach || p.cooldown > 0.12) continue;
    if (p.isKeeper && speed > 430 && ball.lastKickTeam !== p.team) {
      // A real save: parry it away from goal, sometimes into the wall for a rebound.
      p.dive = 1;
      const away = TEAMS[p.team].attack;
      ball.vx = away * (260 + Math.random() * 220);
      ball.vy = (ball.y < 378 ? -1 : 1) * (180 + Math.random() * 260);
      ball.lastKickTeam = p.team;
      ball.bankArmed = false;
      ball.looseTimer = 0.22;
      p.cooldown = 0.5;
      state.excitement = Math.min(1, state.excitement + 0.35);
      sfx.save();
      setBanner(state, 'SAVED!', 0.8);
      return;
    }
    if (speed < 640 || ball.lastKickTeam === p.team) {
      ball.owner = p;
      p.think = Math.max(p.think, 0.5);
      ball.bankArmed = false;
      ball.bounces = 0;
      if (p.team === 0 && !p.isKeeper) state.active = state.players.indexOf(p);
      return;
    }
    // Too hot to control: deflect off the body.
    const nx = (ball.x - p.x) / (d || 1), ny = (ball.y - p.y) / (d || 1);
    const dot = ball.vx * nx + ball.vy * ny;
    ball.vx = (ball.vx - 2 * dot * nx) * 0.55;
    ball.vy = (ball.vy - 2 * dot * ny) * 0.55;
    ball.lastKickTeam = p.team;
    ball.bankArmed = false;
    p.cooldown = 0.3;
    return;
  }

  // CPU steals by contact when pressing the carrier is handled here for loose
  // balls only; carrier steals happen through the tackle window below.
  if (speed < 26) {
    const chaser = nearestOutfield(state, 0, ball);
    if (chaser && dist(chaser, ball) < 60) state.active = state.players.indexOf(chaser);
  }
}

function wallHit(state, sideWall) {
  const ball = state.ball;
  ball.bounces++;
  if (sideWall && Math.hypot(ball.vx, ball.vy) > 240) {
    if (!ball.bankArmed) setBanner(state, 'BANK ARMED ×2', 0.75);
    ball.bankArmed = true;
  }
  sfx.wall();
}

function carrierSteals(state, dt) {
  const ball = state.ball;
  if (!ball.owner || ball.owner.team !== 0) return;
  for (const opp of state.players) {
    if (opp.team !== 1 || opp.isKeeper || opp.cooldown > 0) continue;
    if (dist(opp, ball.owner) < PLAYER_R * 2 + 4 && Math.random() < dt * 1.15) {
      ball.owner = opp;
      ball.lastKickTeam = 1;
      ball.bankArmed = false;
      opp.cooldown = 0.6;
      sfx.tackle();
      setBanner(state, 'PICKED OFF!', 0.8);
      return;
    }
  }
}

export function stepMatch(state, input, dt) {
  state.time += dt;
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  state.excitement += (0.25 - state.excitement) * Math.min(1, dt * 0.55);
  for (const c of state.confetti) {
    c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 640 * dt; c.life -= dt;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0);

  if (state.phase === 'title') {
    if (input.pressed.has(' ') || input.pressed.has('enter') || input.mouse.pressed) startMatch(state);
    return;
  }
  if (state.phase === 'end') {
    if (input.pressed.has('r') || input.pressed.has(' ') || input.mouse.pressed) startMatch(state);
    integratePlayers(state, dt);
    return;
  }
  if (state.phase === 'goal') {
    state.goalTimer -= dt;
    integratePlayers(state, dt);
    stepBall(state, dt);
    if (state.goalTimer <= 0) {
      resetPlayers(state, 1 - state.lastGoal.team);
      state.phase = 'play';
      setBanner(state, 'KICK OFF', 0.8);
      sfx.whistle(1);
    }
    return;
  }

  // play
  if (!state.goldenGoal) {
    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      if (state.score[0] === state.score[1]) {
        state.goldenGoal = true;
        setBanner(state, 'GOLDEN GOAL — NEXT GOAL WINS!', 2.4);
        sfx.whistle(2);
      } else {
        state.phase = 'end';
        setBanner(state, state.score[0] > state.score[1] ? 'YOU WIN!' : 'CPU WINS', 99);
        sfx.whistle(3);
        return;
      }
    }
  }
  humanControl(state, input, dt);
  integratePlayers(state, dt);
  carrierSteals(state, dt);
  stepBall(state, dt);
}

// Deterministic staged scenes for the maker's screenshots (?shot=cover|play|bank|end).
export function stageShot(state, shot) {
  state.phase = 'play';
  state.score = [3, 2];
  state.clock = 47;
  const place = (team, slot, x, y, face = 1, faceY = 0) => {
    const p = state.players[team * 5 + slot];
    p.x = x; p.y = y; p.face = face; p.faceY = faceY; p.vx = 0; p.vy = 0;
    return p;
  };
  place(0, 0, 150, 378, 1); place(0, 1, 420, 250, 0.8, 0.4); place(0, 2, 400, 520, 0.8, -0.4);
  place(0, 3, 640, 470, 0.9, -0.3);
  const striker = place(0, 4, 820, 300, 0.92, 0.39);
  place(1, 0, 1128, 392, -1); place(1, 1, 930, 520, -0.8, -0.4); place(1, 2, 950, 240, -0.8, 0.4);
  place(1, 3, 730, 400, -0.9, 0.2); place(1, 4, 560, 300, -0.9, 0.3);
  state.active = state.players.indexOf(striker);
  state.ball.owner = striker;
  state.ball.x = 852; state.ball.y = 313;
  state.ball.bankArmed = false;
  state.excitement = 0.55;
  if (shot === 'cover') {
    state.phase = 'title';
    state.score = [0, 0]; state.clock = MATCH_SECONDS;
    setBanner(state, '', 0);
  } else if (shot === 'bank') {
    state.ball.owner = null;
    state.ball.x = 1010; state.ball.y = 196;
    state.ball.vx = 640; state.ball.vy = 520;
    state.ball.bankArmed = true;
    state.ball.lastKickTeam = 0;
    state.ball.height = 0.7;
    state.ball.trail = Array.from({ length: 14 }, (_, i) => ({
      x: 1010 - (14 - i) * 17, y: 196 - (14 - i) * 14 + Math.max(0, 6 - i) * 9, h: 0.7,
    }));
    setBanner(state, 'BANK ARMED ×2', 99);
    state.excitement = 0.9;
  } else if (shot === 'end') {
    state.phase = 'end';
    state.score = [5, 3]; state.clock = 0;
    state.stats = { shots: [11, 8], banks: [2, 0], passes: [24, 19] };
    setBanner(state, 'YOU WIN!', 99);
    state.excitement = 1;
    state.confetti = Array.from({ length: 70 }, (_, i) => ({
      x: 240 + (i * 149) % 820, y: 150 + (i * 83) % 380,
      vx: 0, vy: 0, life: 9, hue: [174, 45, 336, 210][i % 4], size: 5 + (i % 4),
    }));
  } else {
    setBanner(state, '', 0);
  }
  return state;
}
