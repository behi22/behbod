// The five-a-side you join from the TV, with a real ball (./ball.js). The pitch is 40 m by 24 m, x from goal to goal
// (BEHI FC, team 0, attacks +x), y across. Players run with weight (they speed up, slow down and turn, never jump),
// keep a shape, make runs, press, pass, cross, shoot, tackle and slide; keepers set themselves, dive, catch and parry.
// One player can be driven by a person through `control`. Plain numbers only: tested and replayed headless.
import { R, GOAL_W, GOAL_H, makeBall, stepBall, predict, passSpeed, launch } from './ball.js';

export const HALF = 20, WIDE = 12, DT = 1 / 120;
const RUN = 6.4, JOG = 4.2, DRIBBLE = 5.4, ACC = 13, KEEP_RUN = 5.2, BODY = 0.3, REACH = 0.62;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
// The difficulty is the bots' (team 1): BEHI FC's own bots play the same at every level.
const levelOf = (m, p) => (p.team === 1 ? m.level : 1);

// Where each player stands when the team sets up, as fractions of its own half (BEHI FC's side, x < 0).
const SHAPE = [['keeper', -0.93, 0], ['back', -0.5, -0.36], ['back', -0.5, 0.36], ['fwd', -0.1, -0.34], ['fwd', -0.08, 0.3]];
const NUMS = [[1, 4, 5, 22, 10], [1, 3, 6, 9, 11]];
// How long each action takes, and when the foot (or the hands) meets the ball.
export const ACTS = {
  pass: { dur: 0.42, at: 0.17 }, cross: { dur: 0.6, at: 0.27 }, shoot: { dur: 0.62, at: 0.3 }, header: { dur: 0.5, at: 0.16 },
  tackle: { dur: 0.48, at: 0.2 }, slide: { dur: 1.25, at: 0.25 }, dive: { dur: 1.5, at: 0.12 }, throw: { dur: 0.9, at: 0.45 }, punt: { dur: 0.8, at: 0.4 },
};

export function newMatch({ kickoff = 0, level = 1 } = {}) {
  const players = [];
  for (const team of [0, 1]) SHAPE.forEach(([role, fx, fy], i) => {
    const s = team ? -1 : 1;
    players.push({ id: team * 5 + i, team, role, num: NUMS[team][i], x: fx * HALF * s, y: fy * WIDE * s, vx: 0, vy: 0, face: team ? Math.PI : 0,
      hx: fx * HALF * s, hy: fy * WIDE * s, act: null, down: 0, cool: 0, think: 0, plan: null, tx: 0, ty: 0, want: 0 });
  });
  const m = { players, ball: makeBall(), owner: null, hands: false, last: null, score: [0, 0], clock: 0, phase: 'play', wait: 0, level, set: null,
    shot: null, callFor: null, pass: null, kickoff, evs: [] };
  kickOff(m, kickoff);
  return m;
}

const goalX = team => (team ? -HALF : HALF);
const ownGoal = team => -goalX(team);
const dirOf = team => (team ? -1 : 1);

export function kickOff(m, team) {
  for (const p of m.players) Object.assign(p, { x: p.hx, y: p.hy, vx: 0, vy: 0, face: p.team ? Math.PI : 0, act: null, down: 0, cool: 0, plan: null });
  Object.assign(m.ball, makeBall());
  const f = m.players.find(p => p.team === team && p.num === (team ? 9 : 22));
  f.x = -dirOf(team) * 0.5; f.y = 0; f.face = team ? Math.PI : 0;
  m.owner = f; m.hands = false; m.last = f; m.phase = 'play'; m.shot = null; m.pass = null; m.set = null;
}

// Where the dribbler keeps the ball: just ahead of the stronger foot, further ahead the faster they run.
function carryPoint(p) {
  const s = Math.hypot(p.vx, p.vy), a = p.face, ahead = 0.48 + s * 0.05;
  return { x: p.x + Math.cos(a) * ahead - Math.sin(a) * 0.08, y: p.y + Math.sin(a) * ahead + Math.cos(a) * 0.08 };
}

function start(p, kind, extra = {}) {
  p.act = { kind, t: 0, ...ACTS[kind], ...extra };
}

// The best teammate to pass to, looking along `ax, ay` when a direction is held (or the way they face).
export function pickMate(m, p, ax = Math.cos(p.face), ay = Math.sin(p.face), wantForward = true) {
  let best = null, bestScore = -Infinity;
  for (const q of m.players) {
    if (q.team !== p.team || q === p || q.role === 'keeper' || q.down) continue;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, along = (dx * ax + dy * ay) / d;
    if (d < 3 || d > 30) continue;
    // Open: nobody from the other side close to the line of the pass.
    let open = 3;
    for (const o of m.players) if (o.team !== p.team) {
      const t = clamp(((o.x - p.x) * dx + (o.y - p.y) * dy) / (d * d), 0, 1);
      open = Math.min(open, Math.hypot(o.x - (p.x + dx * t), o.y - (p.y + dy * t)));
    }
    const forward = wantForward ? (dx * dirOf(p.team)) / 12 : 0;
    const score = along * 2.2 + Math.min(open, 2.5) * 0.9 + forward - d / 18;
    if (score > bestScore) { bestScore = score; best = q; }
  }
  return best;
}

// The kicks, at the moment the foot meets the ball.
function kickPass(m, p, to) {
  const b = m.ball, lead = 0.55 + dist(p, to) / 22;
  const tx = clamp(to.x + to.vx * lead + dirOf(p.team) * 0.8, -HALF + 0.5, HALF - 0.5), ty = clamp(to.y + to.vy * lead, -WIDE + 0.5, WIDE - 0.5);
  const d = Math.hypot(tx - b.x, ty - b.y) || 1, v = Math.min(19, passSpeed(d, 3.2));
  Object.assign(b, { vx: ((tx - b.x) / d) * v, vy: ((ty - b.y) / d) * v, vz: 0, z: R });
  m.pass = { to, from: p, x: tx, y: ty };
}
function kickCross(m, p, tx, ty) {
  const b = m.ball, d = Math.hypot(tx - b.x, ty - b.y), t = 0.75 + d / 24;
  Object.assign(b, launch(b, tx, ty, 1.5, t, HALF));
  // Whipped in: a little curl away from the keeper.
  b.wz = -Math.sign(ty - b.y || 1) * dirOf(p.team) * 4;
  m.pass = { to: null, from: p, x: tx, y: ty, cross: true };
}
function kickShot(m, p, aimY, aimZ, pace, rand) {
  const b = m.ball, gx = goalX(p.team), d = Math.abs(gx - b.x);
  // Further out and under pressure, the shot strays.
  const err = 0.25 + d * 0.045 + (p.pressed || 0) * 0.5;
  const ty = aimY + (rand() - 0.5) * err * 2, tz = clamp(aimZ + (rand() - 0.5) * err, 0.15, 2.6);
  const t = Math.hypot(gx - b.x, ty - b.y) / pace;
  Object.assign(b, launch(b, gx, ty, tz, t, HALF));
  b.wz = (rand() - 0.5) * 6; b.wx = 0; b.wy = 0;
  m.shot = { team: p.team, by: p, t: 0 };
  m.pass = null;
}

// Aim of a shot: a corner, picked by the held direction (across the goal), or away from the keeper.
function aimFor(m, p, ay, rand) {
  const k = m.players.find(q => q.team !== p.team && q.role === 'keeper'), hw = GOAL_W / 2 - 0.45;
  const side = Math.abs(ay) > 0.3 ? Math.sign(ay) : -(Math.sign(k.y - m.ball.y) || (rand() < 0.5 ? 1 : -1));
  return { y: side * hw * (0.7 + rand() * 0.3), z: rand() < 0.45 ? 0.35 : 0.9 + rand() * 0.8 };
}

function touch(m, p) {
  if (m.last && m.last.team !== p.team) m.shot = null;
  m.last = p;
}

// What a press of pass, cross or shoot does for whoever presses it, person or bot. `ax, ay`: the direction held.
function useBall(m, p, kind, ax, ay, rand) {
  const b = m.ball;
  if (p.act) return false;
  if (m.owner !== p) {
    // Off the ball, shoot is the tackle: a poke when close to the ball, a slide from further out. Pass asks for it.
    if (kind === 'shoot' && p.role !== 'keeper') {
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < 1.6) start(p, 'tackle'); else if (d < 5) { start(p, 'slide'); p.face = Math.atan2(b.y + b.vy * 0.25 - p.y, b.x + b.vx * 0.25 - p.x); }
      else return false;
      return true;
    }
    // A keeper without the ball calls for it: the teammate on the ball plays it back.
    if (kind === 'pass' && p.role === 'keeper') { m.callFor = p; return true; }
    // A ball in the air close by goes for a volley or a header.
    if ((kind === 'shoot' || kind === 'cross') && b.z > 0.5 && Math.hypot(b.x - p.x, b.y - p.y) < 1.4) { start(p, 'header'); return true; }
    return false;
  }
  if (m.hands) {
    start(p, kind === 'pass' ? 'throw' : 'punt', { mode: kind, ax, ay });
    return true;
  }
  start(p, kind, { ax, ay });
  return true;
}

// The contact moment of an action.
function strike(m, p, rand, ev) {
  const b = m.ball, a = p.act, held = m.owner === p, near = Math.hypot(b.x - p.x, b.y - p.y);
  const hasIt = held || (near < 1.1 && b.z < 0.8 && a.kind !== 'header');
  if (a.kind === 'pass' || a.kind === 'cross' || a.kind === 'shoot') {
    if (!hasIt) return;
    m.owner = null; m.hands = false; touch(m, p); p.cool = 0.3;
    // The ball sits at the foot as it is struck.
    const cp = carryPoint(p); b.x = cp.x; b.y = cp.y; b.z = R; b.vz = 0;
    if (a.kind === 'pass') {
      const to = (m.callFor && m.callFor.team === p.team && m.callFor !== p && !a.ax && !a.ay ? m.callFor : null) || pickMate(m, p, a.ax || Math.cos(p.face), a.ay || Math.sin(p.face));
      if (to) kickPass(m, p, to); else { const v = 11; Object.assign(b, { vx: Math.cos(p.face) * v, vy: Math.sin(p.face) * v }); }
      m.callFor = null; ev.push({ kind: 'pass', by: p });
    } else if (a.kind === 'cross') {
      const gx = goalX(p.team), d = dirOf(p.team);
      // To a teammate in the box if there is one, else the far post.
      const inBox = m.players.filter(q => q.team === p.team && q !== p && q.role !== 'keeper' && Math.abs(gx - q.x) < 9).sort((u, v) => Math.abs(u.y) - Math.abs(v.y))[0];
      const far = -(Math.sign(p.y) || 1);
      const tx = inBox ? inBox.x + d * 0.6 : gx - d * 4, ty = inBox ? inBox.y : far * 1.2;
      kickCross(m, p, tx, ty); ev.push({ kind: 'cross', by: p });
    } else {
      const aim = aimFor(m, p, a.ay || 0, rand), d = Math.abs(goalX(p.team) - b.x);
      kickShot(m, p, aim.y, aim.z, d > 14 ? 25 : 21, rand); ev.push({ kind: 'shot', by: p });
    }
  } else if (a.kind === 'header') {
    if (Math.hypot(b.x - p.x, b.y - p.y) > 1.3 || b.z < 0.3 || b.z > 2.4) return;
    m.owner = null; touch(m, p);
    const aim = aimFor(m, p, 0, rand);
    kickShot(m, p, aim.y, Math.min(aim.z, 0.9), b.z > 1.2 ? 13 : 19, rand); ev.push({ kind: 'shot', by: p, header: b.z > 1.2 });
  } else if (a.kind === 'tackle') {
    const o = m.owner;
    if (near > 1.25 || m.hands) return;
    // From the front a tackle mostly wins it; from behind it mostly misses.
    const front = o ? Math.cos(angDiff(Math.atan2(p.y - o.y, p.x - o.x), o.face)) : 1;
    if (!o || rand() < 0.45 + front * 0.25) {
      if (o) { o.cool = 0.7; o.act = null; }
      m.owner = null; touch(m, p);
      const v = 5;
      Object.assign(b, { vx: Math.cos(p.face) * v + p.vx * 0.3, vy: Math.sin(p.face) * v + p.vy * 0.3, vz: 0.6 });
      ev.push({ kind: 'tackle', by: p, won: true });
    } else { p.cool = 0.5; ev.push({ kind: 'tackle', by: p, won: false }); }
  } else if (a.kind === 'throw' || a.kind === 'punt') {
    if (m.owner !== p) return;
    m.owner = null; m.hands = false; touch(m, p); p.cool = 0.5;
    const f = Math.cos(p.face), s = Math.sin(p.face);
    b.x = p.x + f * 0.5; b.y = p.y + s * 0.5; b.z = a.kind === 'throw' ? 1.6 : 0.6;
    const to = pickMate(m, p, a.ax || dirOf(p.team), a.ay || 0, true);
    if (a.kind === 'throw' && to) {
      const d = dist(p, to);
      Object.assign(b, launch(b, to.x + to.vx * 0.6, to.y + to.vy * 0.6, 0.4, 0.35 + d / 22, HALF));
      m.pass = { to, from: p };
    } else {
      // A long kick upfield, toward a forward or simply far.
      const tx = to && a.mode !== 'shoot' ? to.x : p.x + dirOf(p.team) * 24, ty = to && a.mode !== 'shoot' ? to.y : p.y * 0.5;
      Object.assign(b, launch(b, tx, ty, R, 1.9, HALF));
      m.pass = { to: to || null, from: p };
    }
    ev.push({ kind: a.kind, by: p });
  }
}

// A keeper reading the shot: where and when it crosses the line they guard.
function readShot(m, k) {
  const b = m.ball, gx = ownGoal(k.team);
  if (m.owner || Math.sign(b.vx) !== Math.sign(gx) || Math.abs(b.vx) < 3) return null;
  const path = predict(b, 1.6, HALF, 1 / 60), plane = gx - Math.sign(gx) * Math.abs(gx - k.x);
  for (const s of path) if (Math.abs(s.x) >= Math.abs(plane)) return { t: s.t, y: s.y, z: s.z, onTarget: Math.abs(s.y) < GOAL_W / 2 + 0.2 && s.z < GOAL_H + 0.2 };
  return null;
}

// Where a keeper stands: on the line from the ball to the middle of the goal, further off it the closer the ball.
function keeperSpot(m, k) {
  const b = m.ball, gx = ownGoal(k.team), s = Math.sign(gx), dx = b.x - gx, dy = b.y, d = Math.hypot(dx, dy) || 1;
  const off = clamp(0.6 + (26 - d) * 0.08, 0.6, 2.6);
  return { x: gx + (dx / d) * off, y: clamp((dy / d) * off, -GOAL_W / 2 + 0.4, GOAL_W / 2 - 0.4), s };
}

// The bots' thinking, a few times a second for each: where to be, and what to do with the ball.
function think(m, p, rand) {
  const b = m.ball, d = dirOf(p.team), gx = goalX(p.team), us = m.owner?.team === p.team, loose = !m.owner;
  p.want = JOG;
  if (p.role === 'keeper') {
    const s = keeperSpot(m, p);
    p.tx = s.x; p.ty = s.y; p.want = KEEP_RUN;
    // Off the line to claim a loose ball in the area.
    if (loose && Math.abs(b.x - ownGoal(p.team)) < 6 && Math.abs(b.y) < 6 && Math.hypot(b.vx, b.vy) < 9 && b.z < 1.5 && !p.down) { p.tx = b.x; p.ty = b.y; p.want = RUN; }
    return;
  }
  if (m.owner === p) {
    // On the ball: shoot when close and the angle is good, cross from wide and deep, pass when pressed, else run at goal.
    const dg = Math.abs(gx - p.x), angle = Math.abs(p.y) < 7 + (14 - dg) * 0.3, mates = m.players.filter(q => q.team === p.team && q !== p && q.role !== 'keeper');
    const press = m.players.filter(o => o.team !== p.team && o.role !== 'keeper' && dist(o, p) < 2.4 && (o.x - p.x) * d > -0.5).length;
    p.pressed = press;
    const boost = levelOf(m, p);
    if (dg < 13 && angle && (dg < 8.5 || rand() < 0.35 * boost)) { useBall(m, p, 'shoot', 0, 0, rand); return; }
    if (dg < 14 && Math.abs(p.y) > 4.5 && mates.some(q => Math.abs(gx - q.x) < 9 && Math.abs(q.y) < 4) && rand() < 0.5) { useBall(m, p, 'cross', 0, 0, rand); return; }
    const called = m.callFor && m.callFor.team === p.team && m.callFor !== p;
    if (called || (press && rand() < 0.55) || rand() < 0.08) { const to = pickMate(m, p, d, 0); if (to) { useBall(m, p, 'pass', 0, 0, rand); return; } }
    // Dribble at goal, bending away from the nearest defender.
    const foe = m.players.filter(o => o.team !== p.team && o.role !== 'keeper').sort((u, v) => dist(u, p) - dist(v, p))[0];
    let ty = p.y * 0.6;
    if (foe && dist(foe, p) < 4) ty = p.y + (p.y > foe.y ? 3 : -3);
    p.tx = p.x + d * 5; p.ty = clamp(ty, -WIDE + 1.5, WIDE - 1.5); p.want = DRIBBLE;
    return;
  }
  const mates = m.players.filter(q => q.team === p.team && q.role !== 'keeper'), foes = m.players.filter(q => q.team !== p.team && q.role !== 'keeper');
  // The one nearest the ball (by the time to reach it) goes for it when it is loose or theirs.
  const chaser = mates.filter(q => !q.down && q !== m.controlled).sort((u, v) => reachTime(m, u) - reachTime(m, v))[0];
  if ((loose || !us) && chaser === p && !(m.pass && m.pass.to && m.pass.to.team === p.team && m.pass.to !== p && loose)) {
    const t = Math.min(1.2, reachTime(m, p)), path = loose ? predict(b, t, HALF, t / 2) : [{ x: b.x, y: b.y }];
    const at = path[path.length - 1];
    if (m.owner) { p.tx = m.owner.x - d * 0.2 + m.owner.vx * 0.2; p.ty = m.owner.y + m.owner.vy * 0.2; } else { p.tx = at.x; p.ty = at.y; }
    p.want = RUN;
    return;
  }
  // The pass is for me: go to where it is heading.
  if (loose && m.pass && m.pass.to === p) { p.tx = m.pass.x ?? b.x; p.ty = m.pass.y ?? b.y; p.want = RUN; return; }
  const ballX = b.x, shift = clamp(ballX * 0.55, -HALF * 0.5, HALF * 0.5);
  if (us || (loose && m.last?.team === p.team)) {
    // Attacking: forwards run beyond the ball and into the box, backs stay behind it as an outlet.
    if (p.role === 'fwd') {
      const deep = gx - d * (Math.abs(ballX - gx) < 14 ? 4.5 : 9);
      p.tx = clamp(Math.abs(deep) < Math.abs(ballX + d * 6) ? deep : ballX + d * 6, -HALF + 2, HALF - 2);
      p.ty = p.hy * 0.8 * (Math.abs(ballX - gx) < 12 ? 0.6 : 1);
      p.want = Math.abs(p.x - p.tx) > 3 ? RUN * 0.92 : JOG;
    } else {
      p.tx = clamp(ballX - d * 7, -HALF + 3, HALF - 6); p.ty = p.hy * 0.9 + (b.y - p.hy) * 0.15;
    }
  } else {
    // Defending: drop goal side of the ball and mark the attacker nearest our goal.
    const own = ownGoal(p.team), danger = foes.filter(f => f !== m.owner).sort((u, v) => Math.abs(own - u.x) - Math.abs(own - v.x))[0];
    if (p.role === 'back' && danger && mates.filter(q => q.role === 'back')[0] === p) {
      p.tx = danger.x - d * 1.4; p.ty = danger.y + (0 - danger.y) * 0.25; p.want = RUN * 0.9;
    } else {
      p.tx = clamp(p.hx + shift - d * 2, -HALF + 2, HALF - 2); p.ty = p.hy * 0.75 + (b.y - p.hy) * 0.3;
    }
  }
  // Never in front of their own keeper's spot, and never through the side lines.
  p.tx = clamp(p.tx, -HALF + 1, HALF - 1); p.ty = clamp(p.ty, -WIDE + 1, WIDE - 1);
}

// About how long it takes `p` to reach the ball.
function reachTime(m, p) {
  const b = m.ball, d = Math.hypot(b.x + b.vx * 0.3 - p.x, b.y + b.vy * 0.3 - p.y);
  return d / RUN + (p.act ? 0.3 : 0);
}

// A bot's call to tackle or slide when the ball is theirs and close.
function defend(m, p, rand, dt) {
  const o = m.owner;
  if (!o || o.team === p.team || m.hands || p.role === 'keeper' || p.act || p.cool) return;
  const d = Math.hypot(m.ball.x - p.x, m.ball.y - p.y), facing = Math.cos(angDiff(Math.atan2(m.ball.y - p.y, m.ball.x - p.x), p.face));
  if (d < 1.1 && facing > 0.4 && rand() < dt * 2.2 * levelOf(m, p)) start(p, 'tackle');
  else if (d > 2 && d < 3.6 && facing > 0.8 && Math.abs(o.x - ownGoal(p.team)) < 16 && rand() < dt * 0.35 * levelOf(m, p)) start(p, 'slide');
}

// The keepers' dive: reading the shot, then going for it once their reactions let them.
function keeperDive(m, k, rand) {
  if (k.act || k.down || m.owner) return;
  // Read again every twentieth of a second, not every step.
  if (!k.read || m.clock - k.read.at > 0.05) k.read = { at: m.clock, r: readShot(m, k) };
  const r = k.read.r;
  if (!r || !r.onTarget) return;
  const shotAge = m.shot ? m.shot.t : 1;
  const react = 0.2 / Math.max(0.5, levelOf(m, k));
  if (shotAge < react) return;
  const dy = r.y - k.y;
  if (Math.abs(dy) < 0.55 && r.z < 1.7) { k.tx = k.x; k.ty = r.y; return; }
  diveAt(k, dy, r.z, r.t);
}
function diveAt(k, dy, z, t) {
  const side = Math.sign(dy) || 1, need = Math.max(0, Math.abs(dy) - 0.9);
  start(k, 'dive', { side, high: z > 1.15, v: clamp(need / Math.max(0.25, t) + 1.2, 2.5, 6.2) });
}

// The keeper's body while diving, as the dive is drawn: from the feet, through the hips pushed out to the side, to
// the hands stretched past the head; low or up toward the top corner.
function keeperReach(k) {
  const a = k.act, side = a.side, s = Math.min(1, a.t / 0.38), from = a.high ? 1.6 : 1.0, to = a.high ? 2.05 : 0.35;
  return { ax: k.x, ay: k.y - side * 0.55 * s, az: 0.15, bx: k.x, by: k.y + side * (0.35 + 1.2 * s), bz: from + (to - from) * s };
}
function segDist(px, py, pz, s) {
  const dx = s.bx - s.ax, dy = s.by - s.ay, dz = s.bz - s.az, L = dx * dx + dy * dy + dz * dz;
  const t = clamp(((px - s.ax) * dx + (py - s.ay) * dy + (pz - s.az) * dz) / L, 0, 1);
  return Math.hypot(px - s.ax - dx * t, py - s.ay - dy * t, pz - s.az - dz * t);
}

// One step of DT. `control`: { player, mx, my, pass, cross, shoot, save } (presses are one-step pulses).
export function stepMatch(m, rand, control = null) {
  const dt = DT, ev = [], b = m.ball, you = control?.player || null;
  m.clock += dt;
  m.controlled = you;
  if (m.shot) m.shot.t += dt;
  if (m.phase === 'goal') {
    m.wait -= dt;
    for (const p of m.players) { p.vx *= 0.97; p.vy *= 0.97; p.x += p.vx * dt; p.y += p.vy * dt; if (p.act) { p.act.t += dt; if (p.act.t > p.act.dur) p.act = null; } }
    stepBall(b, dt, HALF);
    if (m.wait <= 0) { kickOff(m, m.kickoff); ev.push({ kind: 'kickoff' }); }
    return ev;
  }
  if (m.phase === 'set') return stepSet(m, rand, control, ev);
  for (const p of m.players) { p.cool = Math.max(0, p.cool - dt); p.down = Math.max(0, p.down - dt); p.think -= dt; }

  // Decide.
  for (const p of m.players) {
    if (p === you) continue;
    if (p.think <= 0) { think(m, p, rand); p.think = 0.12 + rand() * 0.08; }
    defend(m, p, rand, dt);
    if (p.role === 'keeper') keeperDive(m, p, rand);
    // A keeper holding the ball looks up, then throws it out.
    if (p.role === 'keeper' && m.owner === p && m.hands && !p.act && (p.heldFor = (p.heldFor || 0) + dt) > 1.3) { p.heldFor = 0; useBall(m, p, rand() < 0.7 ? 'pass' : 'cross', 0, 0, rand); }
    // A bot arriving at a loose ball in the air goes for the header.
    if (!m.owner && !p.act && p.role !== 'keeper' && b.z > 1.1 && b.z < 2.3 && Math.hypot(b.x - p.x, b.y - p.y) < 1.0 && Math.abs(goalX(p.team) - p.x) < 10) start(p, 'header');
  }
  if (you) {
    const run = you.role === 'keeper' ? KEEP_RUN : (m.owner === you ? DRIBBLE + 0.4 : RUN);
    const mag = Math.min(1, Math.hypot(control.mx, control.my));
    you.tx = you.x + control.mx * 3; you.ty = you.y + control.my * 3; you.want = mag * run;
    for (const kind of ['pass', 'cross', 'shoot']) if (control[kind]) useBall(m, you, kind, control.mx, control.my, rand);
    if (control.save && you.role === 'keeper' && !you.act && !you.down && !(m.owner === you && m.hands)) {
      // Dive the way you hold, or toward the shot when nothing is held.
      const r = readShot(m, you), dy = Math.abs(control.my) > 0.2 ? control.my * 2.2 : r ? r.y - you.y : 0;
      diveAt(you, dy, r ? r.z : control.mx * dirOf(you.team) > 0.3 ? 1.6 : 0.6, r ? r.t : 0.6);
      ev.push({ kind: 'dive', by: you });
    }
  }

  // Move: each runs toward where they want to be with weight, slower while kicking, flying while sliding or diving.
  for (const p of m.players) {
    const a = p.act;
    let wx = 0, wy = 0;
    if (p.down) { p.vx *= 1 - 6 * dt; p.vy *= 1 - 6 * dt; }
    else if (a && a.kind === 'slide') {
      const s = a.t < 0.6 ? 7 * (1 - a.t / 0.9) : 0.5;
      p.vx = Math.cos(p.face) * s; p.vy = Math.sin(p.face) * s;
    } else if (a && a.kind === 'dive') {
      const s = a.t < 0.45 ? a.v : a.v * Math.max(0, 1 - (a.t - 0.45) * 5);
      p.vx = 0; p.vy = a.side * s;
    } else {
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
      let want = p.want * (a ? (a.kind === 'throw' || a.kind === 'punt' ? 0 : 0.45) : 1);
      if (p !== you) want = Math.min(want, d * 2.2);
      if (d > 0.02) { wx = (dx / d) * want; wy = (dy / d) * want; }
      const ex = wx - p.vx, ey = wy - p.vy, e = Math.hypot(ex, ey), lim = ACC * dt * (Math.hypot(wx, wy) < Math.hypot(p.vx, p.vy) ? 1.4 : 1);
      if (e > lim) { p.vx += (ex / e) * lim; p.vy += (ey / e) * lim; } else { p.vx = wx; p.vy = wy; }
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    // Face where they run; a keeper and anyone standing faces the ball.
    const sp = Math.hypot(p.vx, p.vy);
    let goal = p.face;
    if (a && (a.kind === 'slide')) goal = p.face;
    else if (p.role === 'keeper' && m.owner !== p) goal = Math.atan2(b.y - p.y, b.x - p.x);
    else if (sp > 0.6) goal = Math.atan2(p.vy, p.vx);
    else if (m.owner !== p) goal = Math.atan2(b.y - p.y, b.x - p.x);
    if (!(a && a.kind === 'dive')) p.face += clamp(angDiff(goal, p.face), -9 * dt, 9 * dt);
    else p.face = p.team ? Math.PI : 0;
    // Actions run their course; the contact comes once.
    if (a) {
      const before = a.t;
      a.t += dt;
      if (before < a.at && a.t >= a.at) strike(m, p, rand, ev);
      if (a.t >= a.dur) { if (a.kind === 'slide') p.down = 0.45; p.act = null; }
    }
  }

  // The ball: at the dribbler's feet, in the keeper's hands, or loose.
  const o = m.owner;
  if (o && m.hands) {
    const f = Math.cos(o.face), s = Math.sin(o.face), lift = o.act?.kind === 'throw' ? 1.5 + Math.min(0.5, o.act.t) : 1.05;
    Object.assign(b, { x: o.x + f * 0.32, y: o.y + s * 0.32, z: lift, vx: o.vx, vy: o.vy, vz: 0, wx: 0, wy: 0, wz: 0 });
  } else if (o) {
    // Touched along: the ball is steered to the carry point and rolls there; it is never glued to the foot.
    const cp = carryPoint(o), k = 9;
    b.vx = o.vx + (cp.x - b.x) * k; b.vy = o.vy + (cp.y - b.y) * k; b.vz = 0; b.z = R;
    stepBall(b, dt, HALF);
  } else {
    const before = Math.abs(b.x) < HALF + R;
    for (const e of stepBall(b, dt, HALF)) ev.push({ kind: e });
    if (before && Math.abs(b.x) >= HALF + R && Math.abs(b.y) < GOAL_W / 2 && b.z < GOAL_H) {
      const team = b.x > 0 ? 0 : 1;
      m.score[team]++; m.phase = 'goal'; m.wait = 3.2; m.kickoff = 1 - team;
      ev.push({ kind: 'goal', team, by: m.last });
      return ev;
    }
  }

  // Keepers save what reaches them: diving, the whole body to the fingertips; standing, the body and the arms.
  if (!m.owner) for (const k of m.players.filter(p => p.role === 'keeper' && !p.cool)) {
    const inArea = Math.abs(b.x - ownGoal(k.team)) < 7 && Math.abs(b.y) < 7.5;
    if (!inArea) continue;
    const fast = Math.hypot(b.vx, b.vy, b.vz);
    let hit = false;
    if (k.act && k.act.kind === 'dive' && k.act.t < 0.75) hit = segDist(b.x, b.y, b.z, keeperReach(k)) < 0.36;
    else if (!k.down) hit = Math.hypot(b.x - k.x, b.y - k.y) < 0.55 && b.z < 2.05;
    if (!hit || (m.last === k && k.cool)) continue;
    const toward = Math.sign(b.vx) === Math.sign(ownGoal(k.team));
    if (!toward && fast > 4) continue;
    const shot = m.shot && m.shot.team !== k.team;
    // A clean one is held; a hard one away from the body is pushed round the post.
    if (fast < 15 || (!k.act && fast < 22)) {
      m.owner = k; m.hands = true; touch(m, k); k.heldFor = 0;
      ev.push({ kind: shot ? 'save' : 'claim', by: k, held: true });
    } else {
      const side = Math.sign(b.y - k.y) || 1;
      b.vx = -b.vx * 0.3; b.vy = side * (3 + rand() * 3); b.vz = 2 + rand() * 2; touch(m, k); k.cool = 0.4;
      ev.push({ kind: 'save', by: k, held: false });
    }
    m.shot = null;
    break;
  }

  // Winning a loose ball: whoever gets to it first and can bring it down. A ball too fast to take hits the body.
  if (!m.owner) {
    let best = null, bd = Infinity;
    for (const p of m.players) {
      if (p.cool || p.down || (p.act && ['slide', 'dive', 'header'].includes(p.act.kind)) || p.role === 'keeper') continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d > REACH || b.z > 0.75) continue;
      const rel = Math.hypot(b.vx - p.vx, b.vy - p.vy);
      if (rel > 15) {
        // A block: off the body, losing most of its pace.
        const nx = (b.x - p.x) / (d || 1), ny = (b.y - p.y) / (d || 1), vn = b.vx * nx + b.vy * ny;
        if (vn < 0) { b.vx -= 1.5 * vn * nx; b.vy -= 1.5 * vn * ny; b.vx *= 0.45; b.vy *= 0.45; touch(m, p); p.cool = 0.25; ev.push({ kind: 'block', by: p }); }
        continue;
      }
      if (d < bd) { bd = d; best = p; }
    }
    if (best) { m.owner = best; m.hands = false; touch(m, best); m.pass = null; m.shot = null; ev.push({ kind: 'control', by: best }); }
  }
  // A slide or a tackle in reach of a loose or carried ball knocks it on.
  for (const p of m.players) {
    const a = p.act;
    if (!a || a.kind !== 'slide' || a.t > 0.7 || m.hands) continue;
    const fx = p.x + Math.cos(p.face) * 0.85, fy = p.y + Math.sin(p.face) * 0.85;
    if (Math.hypot(b.x - fx, b.y - fy) < 0.55 && b.z < 0.5 && m.owner !== p) {
      if (m.owner) { m.owner.cool = 0.8; m.owner = null; }
      touch(m, p); p.cool = 0.4;
      Object.assign(b, { vx: Math.cos(p.face) * 6 + (rand() - 0.5) * 2, vy: Math.sin(p.face) * 6 + (rand() - 0.5) * 2, vz: 0.4 });
      ev.push({ kind: 'tackle', by: p, won: true, slide: true });
    }
  }

  // Bodies never pass through each other: a gentle push apart.
  const ps = m.players;
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const p = ps[i], q = ps[j], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), min = BODY * 2;
    if (d >= min || d < 1e-6) continue;
    const push = (min - d) / 2, ux = dx / d, uy = dy / d;
    p.x -= ux * push; p.y -= uy * push; q.x += ux * push; q.y += uy * push;
  }
  // The ball never sits inside a body either (a loose one is nudged out).
  if (!m.owner) for (const p of ps) {
    const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy), min = BODY * 0.7 + R;
    if (d < min && d > 1e-6 && b.z < 1.6 && !(p.act && p.act.kind === 'dive')) { b.x = p.x + (dx / d) * min; b.y = p.y + (dy / d) * min; }
  }
  for (const p of ps) { p.x = clamp(p.x, -HALF - 1.5, HALF + 1.5); p.y = clamp(p.y, -WIDE - 1, WIDE + 1); }
  // Keepers stay near their goal.
  for (const k of ps) if (k.role === 'keeper') { const g = ownGoal(k.team); k.x = clamp(k.x, Math.min(g, g * 0.62), Math.max(g, g * 0.62)); }

  // Out of play.
  if (!m.owner && m.phase === 'play') {
    if (Math.abs(b.y) > WIDE + R) setPiece(m, 'kickin', m.last ? 1 - m.last.team : 0, b.x, Math.sign(b.y) * (WIDE - 0.05), ev);
    else if (Math.abs(b.x) > HALF + R && !b.inNet) {
      const end = b.x > 0 ? 1 : 0;
      // Off an attacker: a goal kick to the defending side; off a defender: a corner.
      if (!m.last || m.last.team !== end) setPiece(m, 'goalkick', end, Math.sign(b.x) * (HALF - 3.5), 0, ev);
      else setPiece(m, 'corner', 1 - end, Math.sign(b.x) * (HALF - 0.4), Math.sign(b.y || 1) * (WIDE - 0.4), ev);
    }
  }
  if (b.inNet && Math.abs(b.x) < HALF) b.inNet = false;
  return ev;
}

// A set piece: the ball goes on its spot, the taker walks to it and plays it on; everyone else takes up a shape.
function setPiece(m, kind, team, x, y, ev) {
  const b = m.ball;
  Object.assign(b, makeBall(), { x, y });
  const takers = m.players.filter(p => p.team === team && (kind === 'goalkick' ? p.role === 'keeper' : p.role !== 'keeper'));
  const taker = takers.sort((u, v) => Math.hypot(u.x - x, u.y - y) - Math.hypot(v.x - x, v.y - y))[0];
  m.phase = 'set'; m.set = { kind, team, taker, wait: 0.5 }; m.owner = null; m.hands = false; m.shot = null; m.pass = null;
  for (const p of m.players) p.act = null;
  ev.push({ kind, team });
}

function stepSet(m, rand, control, ev) {
  const dt = DT, s = m.set, b = m.ball, t = s.taker, d = dirOf(s.team);
  const a = Math.atan2(-b.y * 0.8 + (s.kind === 'corner' ? 0 : 0), d * 6 + (s.kind === 'corner' ? -Math.sign(b.x) * 6 : 0));
  // The taker comes round behind the ball; the rest keep their places and wait.
  const bx = b.x - Math.cos(a) * 0.6, by = b.y - Math.sin(a) * 0.6;
  for (const p of m.players) {
    if (p === t) { p.tx = bx; p.ty = by; p.want = JOG; }
    else if (p.role === 'keeper') { const k = keeperSpot(m, p); p.tx = k.x; p.ty = k.y; p.want = 3; }
    else {
      const at = s.team === p.team ? 1 : -1;
      p.tx = clamp(p.hx + b.x * 0.5 + at * d * 2, -HALF + 2, HALF - 2); p.ty = p.hy * 0.8; p.want = JOG;
      // Ten metres... five here: the other side keeps back from the ball.
      if (p.team !== s.team && Math.hypot(p.tx - b.x, p.ty - b.y) < 4) { p.tx = b.x - d * 4; }
    }
    const dx = p.tx - p.x, dy = p.ty - p.y, dd = Math.hypot(dx, dy), v = Math.min(p.want, dd * 2.5);
    if (dd > 0.02) { p.vx += ((dx / dd) * v - p.vx) * Math.min(1, dt * 6); p.vy += ((dy / dd) * v - p.vy) * Math.min(1, dt * 6); } else { p.vx *= 0.9; p.vy *= 0.9; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (Math.hypot(p.vx, p.vy) > 0.5) p.face += clamp(angDiff(Math.atan2(p.vy, p.vx), p.face), -8 * dt, 8 * dt);
    if (p.act) { p.act.t += dt; if (p.act.t > p.act.dur) p.act = null; }
  }
  if (Math.hypot(t.x - bx, t.y - by) < 0.25) {
    t.face += clamp(angDiff(a, t.face), -8 * dt, 8 * dt);
    s.wait -= dt;
    if (s.wait <= 0) {
      m.phase = 'play'; m.owner = t; m.hands = false; m.last = t; m.set = null; t.think = 0;
      start(t, s.kind === 'corner' ? 'cross' : 'pass', { ax: Math.cos(a), ay: Math.sin(a) });
    }
  }
  return ev;
}
