// The five-a-side you join from the TV, with a real ball (./ball.js). The pitch is 40 m by 24 m, x from goal to goal
// (BEHI FC, team 0, attacks +x), y across. Players run with weight (they speed up, slow down and turn, never jump),
// keep a shape, make runs, press, pass, cross, shoot, tackle and slide; keepers set themselves, dive, catch and parry.
// A foot or a slide that meets a player's legs before the ball is a foul (./rules.js): a free kick, or a penalty in the area.
// Offside is watched from every touch and called when a player offside at his side's last touch plays it.
// A referee runs the far touchline and one assistant the near one: they whistle, flag offside and show the cards.
// A penalty is a game of its own (as Striker 22's, ./striker.js): with a person playing, he takes ours (aiming on the
// goal mouth, holding shoot for power) and keeps theirs (on his line, diving his way); a bot keeper reads or guesses, a
// bot taker picks a corner. A match's and a shootout's are one and the same, kick to dead ball (stepPenalty).
// A draw at full time can go to a shootout at one end, the home end (startShootout): five each in turn, then sudden death.
// Keepers guard their own goal, or in a shootout the shootout's (`guard`), and every keeper rule takes that goal.
// One player can be driven by a person through `control`. Plain numbers only: tested and replayed headless.
// A ball out of play goes on until the boards, the dugouts or a fan stop it (./ground.js), then is brought back to its
// restart's spot (bringBall).
// `m.squad` is all ten, always in the same order (drawn and filmed by place); `m.players` those still on the pitch.
import { R, GOAL_W, GOAL_H, POST, makeBall, stepBall, goalFrames, goalPosts, predict, passSpeed, launch } from './ball.js';
import { judgeTackle, judgeSlide, foresee, inArea, cardFor, book, offsideLine, offsideTouch, SPOT, AREA, LEVEL } from './rules.js';
import { keeperPlan, botAim, newShootout, recordKick, nextTurn, outcome, HALF as BIG_W, GOAL_H as BIG_H } from './striker.js';
import { stepDead, reachable, inGround, fromCrowd } from './ground.js';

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
  fall: { dur: 1.2, at: Infinity },
  // A shootout won and lost.
  cheer: { dur: 1.8, at: Infinity }, dejected: { dur: 3.5, at: Infinity },
  // A kick watched: a fist pumped, applause, hands to the hips, hands on the head.
  fist: { dur: 1.4, at: Infinity }, clap: { dur: 1.6, at: Infinity }, hips: { dur: 2.2, at: Infinity }, hands: { dur: 2, at: Infinity },
  // A shootout's end: a wave up to the fans; down on the knees.
  wave: { dur: 1.8, at: Infinity }, kneel: { dur: 3.2, at: Infinity },
  // The booked player's protest and his teammates' word with the referee, and the officials': the whistle, advantage,
  // the card from the pocket and held up (the player reacts as it goes up), the assistant's flag raised for offside or a
  // ball out and passed to his other hand halfway through a swap, the referee's arm out the way a ball out goes.
  booked: { dur: 1.1, at: Infinity }, protest: { dur: 1.6, at: Infinity }, whistle: { dur: 0.9, at: Infinity }, advantage: { dur: 1.1, at: Infinity },
  card: { dur: 1.8, at: 0.6 }, flag: { dur: 2.6, at: Infinity }, swap: { dur: 0.7, at: 0.35 }, point: { dur: 1.5, at: Infinity },
};
// Moves made standing: whoever makes one stops for it and stays put until it is over.
const STAND = new Set(['booked', 'protest', 'cheer', 'dejected', 'fist', 'clap', 'hips', 'hands', 'wave', 'kneel']);
// A reaction a moment from now (each player his own moment, so a side never moves as one).
function cue(m, p, kind, delay) { p.cue = { kind, at: m.clock + delay }; }
function cued(m, p) { const c = p.cue; if (!c || m.clock < c.at) return; if (!p.act && !p.down) { start(p, c.kind); p.cue = null; } else if (m.clock > c.at + 3) p.cue = null; }
// A slide's pace through it: fast off the mark, slowing, then sitting on the grass.
export const slideSpeed = t => (t < 0.6 ? 7 * (1 - t / 0.9) : 0.5);

export function newMatch({ kickoff = 0, level = 1 } = {}) {
  const players = [];
  for (const team of [0, 1]) SHAPE.forEach(([role, fx, fy], i) => {
    const s = team ? -1 : 1;
    players.push({ id: team * 5 + i, team, role, num: NUMS[team][i], x: fx * HALF * s, y: fy * WIDE * s, vx: 0, vy: 0, face: team ? Math.PI : 0,
      hx: fx * HALF * s, hy: fy * WIDE * s, act: null, down: 0, cool: 0, think: 0, plan: null, tx: 0, ty: 0, want: 0 });
  });
  const m = { players, squad: players, ball: makeBall(), owner: null, hands: false, last: null, score: [0, 0], clock: 0, phase: 'play', wait: 0, level, set: null,
    shot: null, callFor: null, pass: null, kickoff, next: null, adv: null, booked: {}, cards: [], call: null, toShow: [], officials: newOfficials(), pen: null, penAims: [], so: null, watch: null, evs: [],
    kick: null, passer: null, hold: false, held: false, back: false, bar: null, bring: null, gathered: null };
  Object.assign(kicker(m, kickoff), { x: -dirOf(kickoff) * MARK, y: 0 });
  kickOff(m, kickoff);
  return m;
}

const goalX = team => (team ? -HALF : HALF);
const ownGoal = team => -goalX(team);
const dirOf = team => (team ? -1 : 1);
// The goal line a keeper guards, and which way along the pitch he faces out from it (1 toward +x).
const guards = k => k.guard ?? ownGoal(k.team);
export const keeperFaces = k => -Math.sign(guards(k));

// Play from a kickoff, everyone in his half and the ball on the spot: after a goal they walk back and it is brought
// there (goalBack), never put there.
function kickOff(m, team) {
  for (const p of m.players) Object.assign(p, { act: null, down: 0, cool: 0, plan: null });
  m.passer = null;
  const f = kicker(m, team);
  m.owner = f; m.hands = false; m.last = f; m.phase = 'play'; m.shot = null; m.pass = null; m.set = null; m.adv = null; m.watch = null; m.pen = null; m.call = null; m.bring = null;
}
// After a goal each side has its moment (GOAL_BACK), then everyone walks back to his place for the kickoff (a jog from
// far off) while one of the side kicking off fetches the ball out of the net and brings it to the spot, and the kicker
// goes round it to his mark. Ready to kick off once he stands over it with everyone in his own half and the officials
// off the pitch (or GOAL_MOST seconds on, whoever is still on his way).
const GOAL_WAIT = 3.2, GOAL_BACK = 1.6, GOAL_MOST = 11;
function goalBack(m, dt) {
  const since = GOAL_WAIT - m.wait, team = m.kickoff, f = kicker(m, team), ahead = team ? Math.PI : 0, mark = { x: -dirOf(team) * MARK, y: 0 };
  if (since > GOAL_BACK) bringTo(m, 'kickoff', team, 0, 0);
  for (const p of m.players) {
    if (bringing(m, p)) continue;
    if (since < GOAL_BACK || p.down) {
      // Slowing down; stopped at once for a move made standing.
      const k = p.act && STAND.has(p.act.kind) ? Math.max(0, 1 - dt * 14) : 0.97;
      p.vx *= k; p.vy *= k;
    } else {
      if (p === f && !m.bring) { const w = roundBall(p, m.ball, mark); p.tx = w.x; p.ty = w.y; } else headFor(p, { x: p.hx, y: p.hy });
      p.want = Math.hypot(p.tx - p.x, p.ty - p.y) > 2.5 ? JOG : WALK;
      walk(p, dt);
      if (p === f && dist(p, mark) < 0.3) p.face += clamp(angDiff(ahead, p.face), -8 * dt, 8 * dt); else look(p, m.ball, dt);
    }
    p.x += p.vx * dt; p.y += p.vy * dt; p.down = Math.max(0, p.down - dt);
    if (p.act) { p.act.t += dt; if (p.act.t > p.act.dur) p.act = null; }
    cued(m, p);
  }
  const over = !m.bring && dist(f, mark) < 0.25 && Math.hypot(f.vx, f.vy) < 0.3 && Math.abs(angDiff(ahead, f.face)) < 0.2;
  return over && (since > GOAL_MOST || (m.players.every(p => p === f || p.x * dirOf(p.team) < -0.3) && m.officials.every(o => Math.abs(o.y) >= WIDE)));
}
// Who kicks off: the 22 (or their 9); with him sent off, a forward, or whoever is left. He stands MARK behind the spot.
const MARK = 0.5;
function kicker(m, team) {
  const out = m.players.filter(p => p.team === team && p.role !== 'keeper');
  return out.find(p => p.num === (team ? 9 : 22)) || out.find(p => p.role === 'fwd') || out[0];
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
// A bot never picks one offside; a person's pass goes where it is aimed.
function pickMate(m, p, ax = Math.cos(p.face), ay = Math.sin(p.face), wantForward = true) {
  let best = null, bestScore = -Infinity;
  const line = p === m.controlled ? Infinity : offsideLine(m.players, p.team, m.ball.x) + LEVEL;
  for (const q of m.players) {
    if (q.team !== p.team || q === p || q.role === 'keeper' || q.down || q.x * dirOf(p.team) > line) continue;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, along = (dx * ax + dy * ay) / d;
    if (d < 3 || d > 30) continue;
    const forward = wantForward ? (dx * dirOf(p.team)) / 12 : 0;
    const score = along * 2.2 + Math.min(laneOpen(m, p, q), 2.5) * 1.6 + forward - d / 18;
    if (score > bestScore) { bestScore = score; best = q; }
  }
  return best;
}

// A person's pass goes to the teammate nearest the way it is aimed (within 60 degrees of it), the nearer of two that
// are close to that way.
function aimedMate(m, p, ax, ay) {
  let best = null, bestScore = Infinity;
  for (const q of m.players) {
    if (q.team !== p.team || q === p || q.role === 'keeper' || q.down) continue;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (d < 2 || d > 36) continue;
    const off = Math.acos(clamp((dx * ax + dy * ay) / d, -1, 1)), score = off + d / 60;
    if (off < 1.05 && score < bestScore) { bestScore = score; best = q; }
  }
  return best;
}

// How open the way from `p` to `q` is: how near the nearest of the other side is to the line of a pass (at most 3 m).
// One behind the ball as it goes cannot get to it.
function laneOpen(m, p, q) {
  const dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy || 1;
  let open = 3;
  for (const o of m.players) if (o.team !== p.team) {
    const t = ((o.x - p.x) * dx + (o.y - p.y) * dy) / d2;
    if (t > 0) open = Math.min(open, Math.hypot(o.x - (p.x + dx * Math.min(t, 1)), o.y - (p.y + dy * Math.min(t, 1))));
  }
  return open;
}

// The kicks, at the moment the foot meets the ball.
// A pass along the grass to where the teammate will be as it arrives: firm (arriving at 7 to 11 m/s, more the longer it
// is), so it beats a defender to the spot and is still taken cleanly.
const arrival = d => clamp(6 + d * 0.25, 7, 11);
export function passPace(d) { return Math.min(21, passSpeed(d, arrival(d))); }
function kickPass(m, p, to) {
  const b = m.ball;
  let tx = to.x, ty = to.y, d = 1, v = 0;
  for (let i = 0; i < 3; i++) {
    d = Math.hypot(tx - b.x, ty - b.y) || 1; v = passPace(d);
    const t = Math.min(1.2, d / ((v + Math.max(1, arrival(d))) / 2));
    tx = clamp(to.x + to.vx * t * 0.6, -HALF + 0.5, HALF - 0.5); ty = clamp(to.y + to.vy * t * 0.6, -WIDE + 0.5, WIDE - 0.5);
  }
  d = Math.hypot(tx - b.x, ty - b.y) || 1;
  Object.assign(b, { vx: ((tx - b.x) / d) * v, vy: ((ty - b.y) / d) * v, vz: 0 });
  m.pass = { to, from: p, x: tx, y: ty };
}
// How far a player starting still gets in `t` seconds.
const reach = t => (t < 0.5 ? 6.4 * t * t : RUN * (t - 0.25));
// The one a pass is for comes to meet it, to the first point on its way low enough to take that he can get to in time
// (never waiting for it to run past him), or to where it stops; a cross he meets where it comes down.
function meet(m, p) {
  const ps = m.pass;
  p.want = RUN;
  if (ps.cross) { p.tx = ps.x; p.ty = ps.y; return; }
  if (!ps.path || m.clock - ps.pathAt > 0.2) { ps.path = predict(m.ball, 3, HALF, 1 / 30); ps.pathAt = m.clock; }
  const age = m.clock - ps.pathAt;
  let at = ps.path[ps.path.length - 1];
  for (const s of ps.path) if (s.t >= age && s.z < 0.75 && Math.hypot(s.x - p.x, s.y - p.y) - REACH * 0.5 <= reach(s.t - age) * 0.9) { at = s; break; }
  p.tx = clamp(at.x, -HALF + 0.3, HALF - 0.3); p.ty = clamp(at.y, -WIDE + 0.3, WIDE - 0.3);
}
// A cross: lofted high (it comes down at head height where it was aimed), whipped in with a little curl away from the
// keeper, and for the teammate it was aimed at, who runs to meet it.
function kickCross(m, p, tx, ty, to) {
  const b = m.ball, d = Math.hypot(tx - b.x, ty - b.y), t = 0.75 + d / 24;
  Object.assign(b, launch(b, tx, ty, 1.5, t, HALF));
  b.wz = -Math.sign(ty - b.y || 1) * dirOf(p.team) * 4;
  m.pass = { to, from: p, x: tx, y: ty, cross: true };
}
// Those of the other side close in front of `p` (not behind him): pressing him.
const pressOn = (m, p) => m.players.filter(o => o.team !== p.team && o.role !== 'keeper' && dist(o, p) < 2.4 && (o.x - p.x) * dirOf(p.team) > -0.5).length;
// A shot: further out, under pressure and struck across the body (facing away from the goal) it strays; struck turning
// it is weaker. `spread` scales the straying (a shot held for power is wilder the harder it is hit).
const SHOT_RISE = 9;
function kickShot(m, p, aimY, aimZ, pace, rand, spread = 1) {
  const b = m.ball, gx = goalX(p.team), d = Math.abs(gx - b.x), turn = Math.abs(angDiff(Math.atan2(-b.y, gx - b.x), p.face));
  const err = (0.25 + d * 0.045 + pressOn(m, p) * 0.5 + Math.max(0, turn - 0.9) * 0.6) * spread;
  pace *= 1 - 0.15 * clamp((turn - 0.9) / 1.5, 0, 1);
  const ty = aimY + (rand() - 0.5) * err * 2, tz = clamp(aimZ + (rand() - 0.5) * err, 0.15, 2.6), L = Math.hypot(gx - b.x, ty - b.y);
  // Aimed at the grass, it is rolled along it.
  if (aimZ <= R) Object.assign(b, { vx: ((gx - b.x) / L) * pace, vy: ((ty - b.y) / L) * pace, vz: 0 });
  else Object.assign(b, launch(b, gx, ty, tz, L / pace, HALF));
  // Close in, a high aim timed to the line at this pace left almost straight up and out of the ground; no shot rises
  // faster than a long one into the top corner, so one skied lands behind the goal.
  b.vz = Math.min(b.vz, SHOT_RISE);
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

// A touch of the ball: offside called (false), or the watch carried on from it and the toucher the last to touch it.
function touch(m, p, ev, how) {
  const o = offsideTouch(m.watch, p, m.players, m.ball, how);
  if (o.call) { offside(m, p, ev); return false; }
  m.watch = o.watch;
  if (m.last && m.last.team !== p.team) m.shot = null;
  if (m.passer && m.passer.team !== p.team) m.passer = null;
  // A pass anyone else gets a touch to is no longer that pass.
  if (m.pass && p !== m.pass.from && p !== m.pass.to) m.pass = null;
  m.last = p;
  return true;
}
// The last kick, for a goal's facts: who struck it, from where, how fast and when. A pass or a cross is an assist for a
// goal his side scores until the other side touches the ball.
function struck(m, p, pass) {
  const b = m.ball;
  m.kick = { by: p, x: b.x, y: b.y, speed: Math.hypot(b.vx, b.vy, b.vz), at: m.clock };
  if (pass) m.passer = p;
}
// A goal's facts. Scored by whoever touched it last, or by the attacker who struck it when it went in off one of the
// other side (a save, a block, a body); an own goal when the other side kicked it last. The scorer's strike: its pace
// (m/s) and metres from the goal's middle; for an own goal, or one in off a player who did not kick it, the ball's pace
// over the line.
function goalFacts(m, team, carried = false) {
  // Walked in, it is the carrier's goal (or own goal), with no shot to it.
  const b = m.ball, k = carried ? null : m.kick, by = m.last && m.last.team !== team && k?.by.team === team ? k.by : m.last, own = !!by && by.team !== team, mine = !own && k?.by === by ? k : null;
  return { by, own, assist: !own && m.passer && m.passer !== by && m.passer.team === team ? m.passer : null, penalty: false,
    speed: mine ? mine.speed : Math.hypot(b.vx, b.vy, b.vz), distance: mine ? Math.hypot(goalX(team) - mine.x, mine.y) : null, shotAt: mine ? mine.at : null };
}

// What a press of pass, cross or shoot does for whoever presses it, person or bot. `ax, ay`: the direction held. `extra`
// goes on the kick: `mine` for a person's own press, `to` the teammate a bot picked, and a person's shot's `power`.
function useBall(m, p, kind, ax, ay, extra = {}) {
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
    if ((kind === 'shoot' || kind === 'cross') && !(p.jumpAt > m.clock) && b.z > 0.5 && Math.hypot(b.x - p.x, b.y - p.y) < 1.4) { start(p, 'header', { ay }); return true; }
    return false;
  }
  if (m.hands) {
    start(p, kind === 'pass' ? 'throw' : 'punt', { mode: kind, ax, ay });
    return true;
  }
  start(p, kind, { ax, ay, ...extra });
  return true;
}

// The contact moment of an action.
function strike(m, p, rand, ev) {
  if (m.phase !== 'play') return;
  const b = m.ball, a = p.act, held = m.owner === p, near = Math.hypot(b.x - p.x, b.y - p.y);
  const hasIt = held || (near < 1.1 && b.z < 0.8 && a.kind !== 'header');
  if (a.kind === 'pass' || a.kind === 'cross' || a.kind === 'shoot') {
    if (!hasIt || !touch(m, p, ev, { restart: !!a.restart })) return;
    // Struck where it is (brought to the foot as he wound up, never put there); over the line, it is out and not played.
    if (isOut({ x: b.x, y: b.y, inNet: false })) return;
    m.owner = null; m.hands = false; p.cool = 0.3;
    if (a.kind === 'pass') {
      const aimed = !!(a.ax || a.ay), ax = aimed ? a.ax : Math.cos(p.face), ay = aimed ? a.ay : Math.sin(p.face), al = Math.hypot(ax, ay) || 1;
      const to = (a.to && m.players.includes(a.to) && !a.to.down ? a.to : null) || (m.callFor && m.callFor.team === p.team && m.callFor !== p && !aimed ? m.callFor : null)
        || (a.mine ? aimedMate(m, p, ax / al, ay / al) : pickMate(m, p, ax, ay));
      // With nobody that way, into the space ahead along it.
      if (to) kickPass(m, p, to); else { const v = passPace(10); Object.assign(b, { vx: (ax / al) * v, vy: (ay / al) * v }); }
      struck(m, p, true); m.callFor = null; ev.push({ kind: 'pass', by: p });
    } else if (a.kind === 'cross') {
      const gx = goalX(p.team), d = dirOf(p.team);
      // To a teammate in the box: for a person's, the one it is aimed at (or the most central), else the far post.
      const line = p === m.controlled ? Infinity : offsideLine(m.players, p.team, b.x) + LEVEL, aimed = a.mine && (a.ax || a.ay);
      const off = q => (aimed ? Math.abs(angDiff(Math.atan2(q.y - p.y, q.x - p.x), Math.atan2(a.ay, a.ax))) : Math.abs(q.y) / 10);
      const inBox = m.players.filter(q => q.team === p.team && q !== p && q.role !== 'keeper' && Math.abs(gx - q.x) < (a.mine ? 12 : 9) && Math.abs(q.y) < (a.mine ? 8 : WIDE) && q.x * d <= line && off(q) < 1.2)
        .sort((u, v) => off(u) - off(v))[0];
      const far = -(Math.sign(p.y) || 1);
      const tx = inBox ? inBox.x + d * 0.6 : gx - d * 4, ty = inBox ? inBox.y : far * 1.2;
      kickCross(m, p, tx, ty, inBox || null); struck(m, p, true); ev.push({ kind: 'cross', by: p });
    } else {
      // A person's is held for power: harder, higher and wilder the longer it was held, a tap a soft one along the grass.
      // A bot's power is set for it.
      const aim = aimFor(m, p, a.ay || 0, rand), d = Math.abs(goalX(p.team) - b.x), held = a.power !== undefined;
      kickShot(m, p, aim.y, !held ? aim.z : a.power < 0.2 ? R : 0.25 + a.power ** 2 * 1.9, held ? 14 + 14 * a.power : d > 14 ? 25 : 21, rand, held ? 0.6 + 0.6 * a.power : 1);
      struck(m, p, false); ev.push({ kind: 'shot', by: p });
    }
  } else if (a.kind === 'header') {
    // Never a ball someone else has struck since he went up for it (headed away first, it has gone).
    if (Math.hypot(b.x - p.x, b.y - p.y) > 1.3 || b.z < 0.3 || b.z > 2.4 || (m.kick && m.kick.by !== p && m.kick.at > m.clock - a.t) || !touch(m, p, ev)) return;
    m.owner = null; p.cool = 0.3;
    // Far from the goal he attacks it is headed clear, up the pitch and out wide.
    if (Math.abs(goalX(p.team) - p.x) > 16) {
      Object.assign(b, launch(b, clamp(p.x + dirOf(p.team) * (10 + rand() * 6), -HALF + 2, HALF - 2), clamp(b.y * 1.6 + (rand() - 0.5) * 6, -WIDE + 1, WIDE - 1), R, 1.2, HALF));
      m.shot = null; struck(m, p, false); ev.push({ kind: 'clear', by: p });
      return;
    }
    const aim = aimFor(m, p, a.ay || 0, rand);
    kickShot(m, p, aim.y, Math.min(aim.z, 0.9), b.z > 1.2 ? 13 : 19, rand); struck(m, p, false); ev.push({ kind: 'shot', by: p, header: b.z > 1.2 });
  } else if (a.kind === 'tackle') {
    if (m.hands) return;
    // The foot meets the ball first (it is won), a player's legs first (a foul), or neither.
    const j = judgeTackle(p, m.players, b), o = m.owner;
    if (j.call === 'foul') { foul(m, p, j.on, ev, false); return; }
    if (j.call === 'clean') {
      if (!touch(m, p, ev)) return;
      if (o) { o.cool = 0.7; o.act = null; }
      m.owner = null;
      const v = 5;
      Object.assign(b, { vx: j.ux * v + p.vx * 0.3, vy: j.uy * v + p.vy * 0.3, vz: 0.6 });
      ev.push({ kind: 'tackle', by: p, won: true });
    } else { p.cool = 0.5; ev.push({ kind: 'tackle', by: p, won: false }); }
  } else if (a.kind === 'throw' || a.kind === 'punt') {
    if (m.owner !== p || !touch(m, p, ev)) return;
    // Thrown, or kicked out of his hands, from where he holds it.
    m.owner = null; m.hands = false; m.gathered = null; p.cool = 0.5;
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
    struck(m, p, true);
    ev.push({ kind: a.kind, by: p });
  }
}

// A keeper reading the shot: where and when it crosses the line they guard.
function readShot(m, k) {
  const b = m.ball, gx = guards(k);
  if (m.owner || Math.sign(b.vx) !== Math.sign(gx) || Math.abs(b.vx) < 3) return null;
  const path = predict(b, 1.6, HALF, 1 / 60), plane = gx - Math.sign(gx) * Math.abs(gx - k.x);
  for (const s of path) if (Math.abs(s.x) >= Math.abs(plane)) return { t: s.t, y: s.y, z: s.z, onTarget: Math.abs(s.y) < GOAL_W / 2 + 0.2 && s.z < GOAL_H + 0.2 };
  return null;
}

// Where a keeper stands: on the line from the ball (or where it is to be put) to the middle of the goal, further off it
// the closer the ball.
function keeperSpot(m, k, b = m.ball) {
  const gx = guards(k), s = Math.sign(gx), dx = b.x - gx, dy = b.y, d = Math.hypot(dx, dy) || 1;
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
    if (loose && Math.abs(b.x - guards(p)) < 6 && Math.abs(b.y) < 6 && Math.hypot(b.vx, b.vy) < 9 && b.z < 1.5 && !p.down) { p.tx = b.x; p.ty = b.y; p.want = RUN; }
    return;
  }
  if (m.owner === p) {
    // On the ball: shoot when close and the angle is good, cross from wide and deep, pass when pressed, else run at goal.
    const dg = Math.abs(gx - p.x), angle = Math.abs(p.y) < 7 + (14 - dg) * 0.3, mates = m.players.filter(q => q.team === p.team && q !== p && q.role !== 'keeper');
    const press = pressOn(m, p);
    const boost = levelOf(m, p);
    if (dg < 13 && angle && (dg < 8.5 || rand() < 0.35 * boost)) { useBall(m, p, 'shoot', 0, 0); return; }
    if (dg < 14 && Math.abs(p.y) > 4.5 && mates.some(q => Math.abs(gx - q.x) < 9 && Math.abs(q.y) < 4) && rand() < 0.5) { useBall(m, p, 'cross', 0, 0); return; }
    const called = m.callFor && m.callFor.team === p.team && m.callFor !== p;
    // To the keeper when he calls for it, else to the one picked.
    if (called) { useBall(m, p, 'pass', 0, 0); return; }
    if ((press && rand() < 0.55) || rand() < 0.08) { const to = pickMate(m, p, d, 0); if (to) { useBall(m, p, 'pass', 0, 0, { to }); return; } }
    // Dribble at goal, bending away from the nearest defender.
    const foe = m.players.filter(o => o.team !== p.team && o.role !== 'keeper').sort((u, v) => dist(u, p) - dist(v, p))[0];
    let ty = p.y * 0.6;
    if (foe && dist(foe, p) < 4) ty = p.y + (p.y > foe.y ? 3 : -3);
    p.tx = p.x + d * 5; p.ty = clamp(ty, -WIDE + 1.5, WIDE - 1.5); p.want = DRIBBLE;
    return;
  }
  const mates = m.players.filter(q => q.team === p.team && q.role !== 'keeper'), foes = m.players.filter(q => q.team !== p.team && q.role !== 'keeper');
  // A pass or a cross for me: I go to meet it.
  if (loose && m.pass?.to === p) { meet(m, p); return; }
  // The one nearest the ball (by the time to reach it) goes for it when it is loose or theirs.
  const chaser = mates.filter(q => !q.down && q !== m.controlled).sort((u, v) => reachTime(m, u) - reachTime(m, v))[0];
  if ((loose || !us) && chaser === p && !(m.pass && m.pass.to && m.pass.to.team === p.team && m.pass.to !== p && loose)) {
    const t = Math.min(1.2, reachTime(m, p)), path = loose ? predict(b, t, HALF, t / 2) : [{ x: b.x, y: b.y }];
    const at = path[path.length - 1];
    if (m.owner) { p.tx = m.owner.x - d * 0.2 + m.owner.vx * 0.2; p.ty = m.owner.y + m.owner.vy * 0.2; } else { p.tx = at.x; p.ty = at.y; }
    p.want = RUN;
    return;
  }
  const ballX = b.x, shift = clamp(ballX * 0.55, -HALF * 0.5, HALF * 0.5);
  if (us || (loose && m.last?.team === p.team)) {
    // Attacking: forwards run beyond the ball and into the box, backs stay behind it as an outlet.
    if (p.role === 'fwd') {
      // Runs beyond the ball and into the box, held half a metre onside until the pass.
      const deep = gx - d * (Math.abs(ballX - gx) < 14 ? 4.5 : 9), hold = d * (offsideLine(m.players, p.team, ballX) - 0.5);
      p.tx = clamp(Math.abs(deep) < Math.abs(ballX + d * 6) ? deep : ballX + d * 6, -HALF + 2, HALF - 2);
      p.tx = d > 0 ? Math.min(p.tx, hold) : Math.max(p.tx, hold);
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

// A bot's call to tackle or slide when the ball is theirs and close: only from in front of the player on the ball, and
// only when, everyone moving on as they are, the foot would meet the ball first with 30 cm to spare. It still fouls
// when the player on the ball turns or stops in the meantime.
const TACKLE_SPARE = 0.3, FRONT = 0.2;
function defend(m, p, rand, dt) {
  const o = m.owner;
  if (!o || o.team === p.team || m.hands || p.role === 'keeper' || p.act || p.cool) return;
  const d = Math.hypot(m.ball.x - p.x, m.ball.y - p.y), facing = Math.cos(angDiff(Math.atan2(m.ball.y - p.y, m.ball.x - p.x), p.face));
  const front = Math.cos(angDiff(Math.atan2(p.y - o.y, p.x - o.x), o.face));
  if (d < 1.1 && facing > 0.4 && rand() < dt * 2.2 * levelOf(m, p)) { if (front > FRONT && foresee('tackle', p, m.players, m.ball, o, slideSpeed, TACKLE_SPARE)) start(p, 'tackle'); }
  else if (d > 2 && d < 3.6 && facing > 0.8 && Math.abs(o.x - ownGoal(p.team)) < 16 && rand() < dt * 0.35 * levelOf(m, p)) {
    // Aimed where the ball is going, as a person's slide is.
    const aim = Math.atan2(m.ball.y + o.vy * 0.3 - p.y, m.ball.x + o.vx * 0.3 - p.x);
    if (foresee('slide', { ...p, face: aim }, m.players, m.ball, o, slideSpeed)) { p.face = aim; start(p, 'slide'); }
  }
}

// Where a header goes, before its spread (strike): up the pitch and out wide far from the goal he attacks, else at the
// goal. He turns to it as he winds up, at up to HEAD_TURN (rad/s): a header goes where his head faces.
const HEAD_TURN = 12;
function headAim(m, p) {
  const b = m.ball, gx = goalX(p.team);
  return Math.abs(gx - p.x) > 16 ? Math.atan2(b.y * 0.6, dirOf(p.team) * 13) : Math.atan2(-b.y, gx - b.x);
}
// The body the ball meets: a column to the shoulders, the head above it, and a diving keeper's body as it is drawn.
const CHEST_R = 0.17, CHEST_TOP = 1.32, HEAD_LOW = 1.3, HEAD_TOP = 1.5, HEAD_R = 0.13, HIPS_BACK = 0.05;
// A header's jump: how far over HEAD_TOP the drawn head goes against the move's time, a key each sixtieth of a second
// (the tallest head within a sixtieth of it, from any pace and over many matches, with 2 cm to spare).
const HEAD_RISE = [[0, 0.03], [0.017, 0.03], [0.033, 0.1], [0.05, 0.1], [0.067, 0.16], [0.083, 0.16], [0.1, 0.16], [0.117, 0.15], [0.133, 0.15],
  [0.15, 0.09], [0.167, 0.07], [0.183, 0.07], [0.2, 0.05], [0.217, 0.04], [0.233, 0.04], [0.25, 0.01], [0.267, 0]];
function headRise(p) {
  const t = p.act?.kind === 'header' ? p.act.t : -1, i = HEAD_RISE.findIndex(k => k[0] > t);
  if (t < 0 || i < 1) return 0;
  const [t0, r0] = HEAD_RISE[i - 1], [t1, r1] = HEAD_RISE[i];
  return r0 + (r1 - r0) * (t - t0) / (t1 - t0);
}
function bounceOff(b, nx, ny, nz, e = 0.3) {
  const vn = b.vx * nx + b.vy * ny + b.vz * nz;
  if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; b.vz -= (1 + e) * vn * nz; }
}
export function hitBody(b, p) {
  // Diving or falling, the body is where it is drawn, piece by piece (a dive's head is one of them, a fall's is below).
  const kind = p.act?.kind, pieces = kind === 'dive' ? diveBody(p) : kind === 'fall' ? fallBody(p) : null;
  let hit = false;
  if (pieces) {
    const g = bodyGap(pieces, b);
    if (g.gap < R && g.d >= 1e-6) {
      const min = g.r + R;
      let nx = g.ex / g.d, ny = g.ey / g.d, nz = g.ez / g.d;
      if (g.cz + nz * min < R) {
        // Under a body low over the grass: out along the grass instead of into it.
        const h = Math.hypot(g.ex, g.ey), up = (R - g.cz) / min, out = Math.sqrt(Math.max(0, 1 - up * up));
        const ux = h > 1e-6 ? g.ex / h : -Math.sign(b.vx || 1), uy = h > 1e-6 ? g.ey / h : 0;
        nx = ux * out; ny = uy * out; nz = up;
      }
      b.x = g.cx + nx * min; b.y = g.cy + ny * min; b.z = g.cz + nz * min;
      bounceOff(b, nx, ny, nz);
      hit = true;
    }
    if (kind === 'dive') return hit;
  }
  // Leaning as it runs or moves (the same lean that keeps bodies apart): the chest tilts and the head goes forward; the
  // head bobs between HEAD_LOW and HEAD_TOP with the stride. Drawn, the hips stay over the feet however far he leans,
  // and a move takes the head back as well as forward (a header's wind-up, a cross): so the chest reaches back to the
  // hips, and in a move the head as far behind upright as the move puts it ahead.
  const fx = Math.cos(p.face), fy = Math.sin(p.face), ahead = headAhead(p), lean = ahead - HEAD_OVER, along = (b.x - p.x) * fx + (b.y - p.y) * fy;
  if (!pieces && b.z < CHEST_TOP + R * 0.5) {
    const k = Math.max(0, Math.min(1, b.z / CHEST_TOP)) * 0.85, a = clamp(along, -HIPS_BACK, lean * k), cx = p.x + fx * a, cy = p.y + fy * a, dx = b.x - cx, dy = b.y - cy, h = Math.hypot(dx, dy);
    if (h < CHEST_R + R && h > 1e-6) { const min = CHEST_R + R; b.x = cx + (dx / h) * min; b.y = cy + (dy / h) * min; bounceOff(b, dx / h, dy / h, 0); hit = true; }
  }
  // Falling, his head is where it is drawn (fallHead): out over the grass and down, never in the air over him.
  const fall = p.act?.kind === 'fall' ? fallHead(p) : null;
  const [a0, a1, z0, z1] = fall || [p.act && LEAN.has(p.act.kind) ? HEAD_OVER - MOVE_LEAN : ahead, ahead, HEAD_LOW, HEAD_TOP + headRise(p)];
  const a = clamp(along, a0, a1), side = fall ? clamp((b.y - p.y) * fx - (b.x - p.x) * fy, -FALL_SIDE, FALL_SIDE) : 0;
  const hx = p.x + fx * a - fy * side, hy = p.y + fy * a + fx * side, hz = clamp(b.z, z0, z1), dz = b.z - hz, d = Math.hypot(b.x - hx, b.y - hy, dz);
  if (d < HEAD_R + R && d > 1e-6) {
    const min = HEAD_R + R, nx = (b.x - hx) / d, ny = (b.y - hy) / d, nz = dz / d;
    b.x = hx + nx * min; b.y = hy + ny * min; b.z = hz + nz * min;
    bounceOff(b, nx, ny, nz); hit = true;
  }
  return hit;
}
// A falling body's head as drawn, every head falling from a stand or a sprint: against the fall's time, how far ahead of
// his feet its middle is (from, to) and how high (from, to), never more than 2 cm to a side.
const FALL_HEAD = [[0, 0.03, 0.34, 1.35, 1.57], [0.05, 0.09, 0.28, 1.38, 1.56], [0.1, 0.18, 0.32, 1.34, 1.51], [0.167, 0.3, 0.41, 1.25, 1.39],
  [0.25, 0.37, 0.46, 1.29, 1.39], [0.333, 0.42, 0.5, 1.26, 1.34], [0.4, 0.45, 0.53, 1.18, 1.25], [0.5, 0.48, 0.55, 0.98, 1.06], [0.567, 0.49, 0.57, 0.84, 0.91],
  [0.8, 0.45, 0.53, 0.89, 0.95], [0.85, 0.43, 0.51, 1.04, 1.11], [0.9, 0.41, 0.49, 1.12, 1.19], [1, 0.35, 0.42, 1.15, 1.24], [1.05, 0.3, 0.37, 1.21, 1.32],
  [1.1, 0.21, 0.27, 1.37, 1.46], [1.15, 0.09, 0.16, 1.46, 1.55], [1.2, 0.02, 0.13, 1.48, 1.58]], FALL_SIDE = 0.02;
// The rest of a falling body as drawn, the same way: his toes, his knees, his hips, and the top of his back (on the line
// from his hips to his neck, as high as his shoulders less the trunk's thickness), each along his facing and up.
const FALL_BODY = [[0, -0.11, 0.06, 0.06, 0.47, -0.06, 0.79, 0.08, 1.19], [0.033, -0.08, 0.05, 0.05, 0.48, -0.06, 0.82, 0.07, 1.23],
  [0.067, -0.07, 0.04, 0.04, 0.48, -0.05, 0.81, 0.08, 1.23], [0.1, -0.07, 0.04, 0.05, 0.46, -0.04, 0.78, 0.1, 1.2],
  [0.167, -0.1, 0.07, 0.07, 0.45, -0.02, 0.73, 0.15, 1.1], [0.25, -0.16, 0.12, 0.1, 0.48, -0.01, 0.77, 0.18, 1.09],
  [0.317, -0.22, 0.15, 0.13, 0.47, 0, 0.77, 0.19, 1.05], [0.367, -0.25, 0.15, 0.15, 0.42, 0.01, 0.73, 0.21, 1],
  [0.433, -0.34, 0.17, 0.13, 0.34, 0.01, 0.66, 0.21, 0.9], [0.567, -0.42, 0.17, 0.09, 0.08, 0.01, 0.42, 0.22, 0.63],
  [0.6, -0.42, 0.17, 0.09, 0.08, 0, 0.42, 0.2, 0.63], [0.683, -0.42, 0.16, 0.08, 0.09, 0, 0.42, 0.21, 0.65],
  [0.8, -0.43, 0.16, 0.08, 0.1, -0.01, 0.43, 0.18, 0.66], [0.85, -0.38, 0.24, 0.1, 0.26, -0.02, 0.57, 0.17, 0.82],
  [0.9, -0.3, 0.26, 0.12, 0.36, -0.02, 0.64, 0.17, 0.91], [0.933, -0.25, 0.23, 0.13, 0.38, -0.02, 0.64, 0.16, 0.92],
  [0.983, -0.22, 0.14, 0.11, 0.4, -0.03, 0.64, 0.14, 0.95], [1.03, -0.15, 0.06, 0.09, 0.41, -0.03, 0.63, 0.13, 0.96],
  [1.07, -0.11, 0.06, 0.08, 0.46, -0.04, 0.7, 0.1, 1.04], [1.12, -0.06, 0.04, 0.04, 0.48, -0.05, 0.78, 0.04, 1.14],
  [1.18, 0, 0.02, -0.03, 0.48, -0.07, 0.82, -0.03, 1.2], [1.2, 0, 0.02, -0.02, 0.48, -0.07, 0.82, -0.03, 1.2]];
// Early in a fall his head is where his run left it: the faster he went down (the act's `from`, his speed as he fell), the
// further out; a keeper's crouch puts it as far out as a sprinter's. How far ahead it is (from, to) against the fall's
// time, going down at each of FALL_FROM; from the last row on, FALL_HEAD's for everyone.
const FALL_FROM = [0, 1.2, 2.56], FALL_HEAD_FROM = [[0, 0.03, 0.1, 0.14, 0.25, 0.2, 0.33], [0.05, 0.1, 0.15, 0.14, 0.23, 0.22, 0.28],
  [0.1, 0.18, 0.24, 0.21, 0.28, 0.25, 0.32], [0.15, 0.27, 0.35, 0.29, 0.36, 0.31, 0.4], [0.2, 0.33, 0.4, 0.34, 0.41, 0.35, 0.43],
  [0.25, 0.37, 0.46, 0.37, 0.46, 0.37, 0.46]];
function fallHead(p) {
  const t = p.act.t, head = keyed(FALL_HEAD, t);
  if (t >= FALL_HEAD_FROM.at(-1)[0]) return head;
  const v = keyed(FALL_HEAD_FROM, t), s = p.role === 'keeper' ? FALL_FROM[2] : clamp(p.act.from || 0, 0, FALL_FROM[2]);
  const j = s < FALL_FROM[1] ? 0 : 1, u = (s - FALL_FROM[j]) / (FALL_FROM[j + 1] - FALL_FROM[j]);
  head[0] = v[2 * j] + (v[2 * j + 2] - v[2 * j]) * u; head[1] = v[2 * j + 1] + (v[2 * j + 3] - v[2 * j + 1]) * u;
  return head;
}
function keyed(rows, t) {
  const n = rows.findIndex(k => k[0] > t), i = n < 0 ? rows.length - 1 : Math.max(1, n);
  const [t0, ...from] = rows[i - 1], [t1, ...to] = rows[i], u = clamp((t - t0) / (t1 - t0), 0, 1);
  return from.map((v, j) => v + (to[j] - v) * u);
}
// As pieces on the pitch: the legs as thick as a standing body, the trunk as a diving one's (as wide as the shoulders).
function fallBody(p) {
  const v = keyed(FALL_BODY, p.act.t), fx = Math.cos(p.face), fy = Math.sin(p.face), at = (a, z) => ({ x: p.x + fx * a, y: p.y + fy * a, z });
  const toes = at(v[0], v[1]), knees = at(v[2], v[3]), hips = at(v[4], v[5]);
  return [[toes, knees, CHEST_R], [knees, hips, CHEST_R], [hips, at(v[6], v[7]), TRUNK_R]];
}

// The keepers' dive: reading the shot, then going for it once their reactions let them.
function keeperDive(m, k) {
  k.quick = false;
  if (k.act || k.down || m.owner) return;
  // Read again every twentieth of a second, not every step.
  if (!k.read || m.clock - k.read.at > 0.05) k.read = { at: m.clock, r: readShot(m, k) };
  const r = k.read.r;
  if (!r || !r.onTarget) return;
  const shotAge = m.shot ? m.shot.t : 1;
  const react = 0.15 / Math.max(0.5, levelOf(m, k));
  if (shotAge < react) return;
  const dy = r.y - k.y;
  // One from far out (still more than FAR seconds away when first read): he gets across his line to it and takes it
  // standing (as he saves standing, 55 cm across and up to 2.05 m), and only dives when he cannot get there in time.
  // One from nearer that is still more than DIVE_LEAD seconds away: across toward it first, then the dive timed to be at
  // full stretch as it arrives (a dive is at full pace for its first DIVE_LEAD seconds), not down on the grass before.
  if (r.t > FAR && k.far !== m.shot) k.far = m.shot;
  if (k.far === m.shot && r.z < 2 && (r.t > DIVE_LEAD || Math.abs(dy) - 0.5 < SHUFFLE * (r.t - 0.1))) {
    k.tx = k.x; k.ty = clamp(r.y, -GOAL_W / 2 + 0.4, GOAL_W / 2 - 0.4); k.quick = true; return;
  }
  if (Math.abs(dy) < 0.55 && r.z < 1.7) { k.tx = k.x; k.ty = r.y; return; }
  if (r.t > DIVE_LEAD) { k.tx = k.x; k.ty = clamp(r.y, -GOAL_W / 2 + 0.4, GOAL_W / 2 - 0.4); k.quick = true; return; }
  diveAt(k, dy, r.z, r.t);
}
// How high a dive flies (its drawn heights, footballers.js): along the grass, flat at the waist, or up at the top corner.
export const DIVE_LIFTS = [0, 0.5, 1];
// Across the goal in a dive: at full pace off the mark, then slowing onto the grass.
// A keeper's quick side-step across his line to a shot.
const SHUFFLE = 3.5, FAR = 0.85;
const DIVE_LEAD = 0.45, diveSpeed = a => (a.t < DIVE_LEAD ? a.v : a.v * Math.max(0, 1 - (a.t - DIVE_LEAD) * 5));
// A person's dive: the way held across the goal, else toward the shot; as high as the shot, or before one is read high
// when held toward the play, low when held back toward the goal, at the waist otherwise.
function saveDive(m, you, control, ev) {
  const r = readShot(m, you), toward = control.mx * keeperFaces(you), dy = Math.abs(control.my) > 0.2 ? control.my * 2.2 : r ? r.y - you.y : 0;
  diveAt(you, dy, r ? r.z : toward > 0.3 ? 1.6 : toward < -0.3 ? 0.3 : 0.9, r ? r.t : 0.6);
  ev.push({ kind: 'dive', by: you });
}
function diveAt(k, dy, z, t) {
  const side = Math.sign(dy) || 1, need = Math.max(0, Math.abs(dy) - 0.9);
  start(k, 'dive', { side, lift: z < 0.5 ? 0 : z < 1.25 ? 0.5 : 1, v: clamp(need / Math.max(0.25, t) + 1.2, 2.5, 6.2) });
}

// The dive as it is drawn (footballers.js), measured at times through it from the keeper's spot: the feet, hips,
// head and both hands, across the dive (toward its side), up and forward (feet and hips across and up only). Between
// two rows it moves in a straight line. test/match.js checks the drawn body stays on it.
// [t, feet across, up, hips across, up, head across, up, forward, lead hand across, up, forward, top hand across, up, forward]
const DIVE_START = [
  [0, 0, 0.1, 0, 0.72, 0.01, 1.32, 0.33, 0.48, 0.89, 0.23, -0.47, 0.9, 0.23],
  [0.1, -0.04, 0.11, 0.05, 0.74, 0.24, 1.35, 0.27, 0.53, 0.84, 0.26, -0.39, 1.04, 0.16],
];
const DIVE_DOWN = [
  [0.93, -0.34, 0.32, 0.4, 0.24, 1.12, 0.25, 0.07, 1.34, 0.11, -0.03, 0.4, 0.45, -0.02],
  [0.97, -0.36, 0.31, 0.37, 0.29, 1.09, 0.36, 0.09, 1.3, 0.08, 0.07, 0.36, 0.55, 0],
  [1.02, -0.37, 0.35, 0.34, 0.39, 1.03, 0.56, 0.1, 1.15, 0.08, 0.17, 0.28, 0.72, 0.02],
  [1.07, -0.38, 0.38, 0.3, 0.47, 0.95, 0.74, 0.12, 0.91, 0.13, 0.2, 0.2, 0.85, 0.06],
  [1.13, -0.29, 0.38, 0.24, 0.55, 0.74, 0.98, 0.24, 0.83, 0.31, 0.13, 0, 0.86, 0.1],
  [1.18, -0.2, 0.38, 0.2, 0.56, 0.56, 1.05, 0.32, 0.74, 0.4, 0.06, -0.14, 0.78, 0.09],
  [1.33, -0.14, 0.24, 0.1, 0.68, 0.29, 1.26, 0.32, 0.64, 0.69, 0.16, -0.3, 0.87, 0.18],
  [1.5, 0, 0.1, 0, 0.72, 0, 1.33, 0.32, 0.48, 0.9, 0.23, -0.48, 0.9, 0.23],
];
// Each of DIVE_LIFTS: the start, its own flight and landing, then down on the grass and up again.
const DIVE = new Map([
  [0, [...DIVE_START,
    [0.15, -0.18, 0.2, 0.13, 0.79, 0.52, 1.33, 0.22, 0.76, 0.83, 0.27, -0.21, 1.21, 0.03],
    [0.18, -0.28, 0.27, 0.19, 0.77, 0.72, 1.21, 0.18, 0.95, 0.74, 0.24, -0.03, 1.2, -0.06],
    [0.22, -0.36, 0.33, 0.26, 0.69, 0.89, 0.98, 0.15, 1.12, 0.58, 0.18, 0.14, 1.07, -0.11],
    [0.27, -0.37, 0.39, 0.35, 0.46, 1.07, 0.49, 0.09, 1.29, 0.25, 0.01, 0.34, 0.73, -0.08],
    [0.4, -0.35, 0.34, 0.38, 0.32, 1.1, 0.29, 0.08, 1.32, 0.1, -0.02, 0.39, 0.58, -0.07],
    [0.6, -0.33, 0.38, 0.4, 0.28, 1.12, 0.24, 0.07, 1.33, 0.1, -0.02, 0.42, 0.55, -0.07],
    ...DIVE_DOWN]],
  [0.5, [...DIVE_START,
    [0.17, -0.14, 0.19, 0.14, 0.79, 0.51, 1.35, 0.21, 0.82, 0.89, 0.24, -0.22, 1.23, 0.09],
    [0.23, -0.24, 0.28, 0.25, 0.79, 0.79, 1.22, 0.15, 1.14, 0.9, 0.11, 0.03, 1.3, 0.03],
    [0.28, -0.28, 0.4, 0.33, 0.77, 0.97, 1.07, 0.11, 1.28, 0.9, -0.08, 0.22, 1.3, 0.01],
    [0.3, -0.29, 0.46, 0.36, 0.78, 1.02, 1.04, 0.09, 1.3, 0.93, -0.15, 0.29, 1.32, 0.01],
    [0.52, -0.34, 0.32, 0.39, 0.33, 1.11, 0.37, 0.08, 1.34, 0.24, -0.07, 0.4, 0.69, -0.06],
    [0.58, -0.34, 0.34, 0.4, 0.27, 1.12, 0.25, 0.07, 1.33, 0.11, -0.03, 0.42, 0.56, -0.07],
    [0.63, -0.33, 0.38, 0.4, 0.28, 1.12, 0.24, 0.07, 1.33, 0.11, -0.02, 0.42, 0.55, -0.06],
    ...DIVE_DOWN]],
  [1, [...DIVE_START,
    [0.17, -0.07, 0.16, 0.13, 0.79, 0.43, 1.38, 0.22, 0.79, 0.94, 0.22, -0.26, 1.21, 0.17],
    [0.22, -0.09, 0.29, 0.2, 0.9, 0.58, 1.46, 0.18, 1, 1.13, 0.13, -0.13, 1.42, 0.17],
    [0.27, -0.11, 0.46, 0.26, 1.04, 0.73, 1.57, 0.14, 1.13, 1.39, -0.03, 0.02, 1.67, 0.16],
    [0.32, -0.11, 0.64, 0.33, 1.19, 0.86, 1.66, 0.1, 1.14, 1.63, -0.21, 0.19, 1.9, 0.11],
    [0.33, -0.12, 0.71, 0.35, 1.23, 0.9, 1.69, 0.09, 1.12, 1.7, -0.26, 0.25, 1.97, 0.09],
    [0.35, -0.13, 0.73, 0.37, 1.24, 0.94, 1.67, 0.08, 1.11, 1.7, -0.29, 0.29, 1.98, 0.07],
    [0.47, -0.29, 0.47, 0.39, 0.73, 1.07, 0.95, 0.08, 1.29, 0.92, -0.18, 0.37, 1.29, -0.01],
    [0.57, -0.34, 0.31, 0.4, 0.31, 1.12, 0.34, 0.07, 1.34, 0.23, -0.07, 0.41, 0.67, -0.06],
    [0.6, -0.33, 0.37, 0.4, 0.28, 1.12, 0.24, 0.07, 1.33, 0.11, -0.03, 0.42, 0.56, -0.07],
    ...DIVE_DOWN]],
]);
// How thick each part is: the legs, the body to the head (as wide as the shoulders), the arms with the gloves.
const LEG_R = 0.1, TRUNK_R = 0.22, ARM_R = 0.09;
function diveRow(k) {
  const rows = DIVE.get(k.act.lift), t = clamp(k.act.t, 0, 1.5);
  let i = 1;
  while (i < rows.length - 1 && rows[i][0] < t) i++;
  const a = rows[i - 1], b = rows[i], u = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
  return a.map((v, j) => v + (b[j] - v) * u);
}
// The diving body as pieces from one point to another, each with its thickness, on the pitch.
export function diveBody(k) {
  const v = diveRow(k), s = k.act.side, f = keeperFaces(k);
  const at = (across, up, fwd = 0) => ({ x: k.x + f * fwd, y: k.y + s * across, z: up });
  const feet = at(v[1], v[2]), hips = at(v[3], v[4]), head = at(v[5], v[6], v[7]);
  const shoulders = { x: hips.x + (head.x - hips.x) * 0.65, y: hips.y + (head.y - hips.y) * 0.65, z: hips.z + (head.z - hips.z) * 0.65 };
  return [[feet, hips, LEG_R], [hips, head, TRUNK_R], [shoulders, at(v[8], v[9], v[10]), ARM_R], [shoulders, at(v[11], v[12], v[13]), ARM_R]];
}
// Keepers save what reaches them: diving, the whole body to the fingertips; standing, the body and the arms. Each is
// looked at where he is `u` of the way through the step (from `was`, where he started it). A clean one is held; a hard
// one away from the body is pushed round the post. True when one does.
function keepersSave(m, was, u, rand, ev) {
  const b = m.ball;
  for (const k of m.players) {
    if (k.role !== 'keeper' || k.cool || Math.abs(b.x - guards(k)) >= 7 || Math.abs(b.y) >= 7.5) continue;
    const w = was.get(k), kx = w.x + (k.x - w.x) * u, ky = w.y + (k.y - w.y) * u;
    const hit = k.act?.kind === 'dive' ? bodyGap(diveBody({ ...k, x: kx, y: ky, act: { ...k.act, t: w.t + (k.act.t - w.t) * u } }), b).gap < R && w.t + (k.act.t - w.t) * u < 0.75
      : !k.down && Math.hypot(b.x - kx, b.y - ky) < 0.55 && b.z < 2.05;
    if (!hit) continue;
    const fast = Math.hypot(b.vx, b.vy, b.vz);
    if (Math.sign(b.vx) !== Math.sign(guards(k)) && fast > 4) continue;
    const shot = m.shot && m.shot.team !== k.team;
    if (fast < 15 || (!k.act && fast < 22)) {
      m.owner = k; m.hands = true; touch(m, k, ev, { deliberate: false }); k.heldFor = 0; m.gathered = { x: b.x, y: b.y, z: b.z, t: 0 };
      ev.push({ kind: shot ? 'save' : 'claim', by: k, held: true });
    } else {
      const side = Math.sign(b.y - k.y) || 1;
      b.vx = -b.vx * 0.3; b.vy = side * (3 + rand() * 3); b.vz = 2 + rand() * 2; touch(m, k, ev, { deliberate: false }); k.cool = 0.4;
      ev.push({ kind: 'save', by: k, held: false });
    }
    m.shot = null;
    return true;
  }
  return false;
}
// A diving keeper stops at a post: his drawn body is never let into one (each piece looked at every few centimetres
// against the post standing from the grass to the bar), and he is moved back along his line out of it.
function clearPosts(k) {
  const g = guards(k);
  for (let pass = 0; pass < 4; pass++) {
    let shift = 0;
    for (const [a, b, r] of diveBody(k)) for (let i = 0; i <= 32; i++) {
      const u = i / 32, x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u, z = a.z + (b.z - a.z) * u;
      for (const py of [-GOAL_W / 2, GOAL_W / 2]) {
        // Along the line as far as it takes for this point to clear the post, the rest of the gap being in front or above.
        const need = (r + POST + 2e-3) ** 2 - (x - g) ** 2 - Math.max(0, z - GOAL_H) ** 2, dy = y - py;
        if (need > dy * dy) { const away = Math.sign(dy) || -Math.sign(py), s = away * (Math.sqrt(need) - Math.abs(dy)); if (Math.abs(s) > Math.abs(shift)) shift = s; }
      }
    }
    if (!shift) return;
    k.y += shift;
  }
}
// How far the ball's middle is outside a body in pieces (`gap`), from which point of it, and that piece's thickness.
function bodyGap(pieces, b) {
  let best = null;
  for (const [p, q, r] of pieces) {
    const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, L = dx * dx + dy * dy + dz * dz || 1;
    const t = clamp(((b.x - p.x) * dx + (b.y - p.y) * dy + (b.z - p.z) * dz) / L, 0, 1), cx = p.x + dx * t, cy = p.y + dy * t, cz = p.z + dz * t;
    const ex = b.x - cx, ey = b.y - cy, ez = b.z - cz, d = Math.hypot(ex, ey, ez);
    if (!best || d - r < best.gap) best = { gap: d - r, d, r, cx, cy, cz, ex, ey, ez };
  }
  return best;
}

// The ball in the keeper's hands: held at the chest, gathered into them from where he took it; for a throw raised over
// his head and drawn back up as he throws, for a kick out of his hands dropped to his foot (never a jump: it leaves from
// where it is held).
function inHands(m, dt) {
  const o = m.owner, f = Math.cos(o.face), s = Math.sin(o.face), a = o.act, t = a?.t || 0;
  const lift = 1.05 + (a?.kind === 'throw' ? Math.min(0.45, t * 3) + Math.min(0.5, t) : a?.kind === 'punt' ? -Math.min(0.45, t * 1.2) : 0), ahead = 0.32 + (a?.kind === 'punt' ? Math.min(0.18, t * 0.5) : 0);
  let x = o.x + f * ahead, y = o.y + s * ahead, z = lift;
  const g = m.gathered;
  if (g) {
    g.t += dt;
    const u = Math.min(1, g.t / 0.2), e = u * u * (3 - 2 * u);
    x = g.x + (x - g.x) * e; y = g.y + (y - g.y) * e; z = g.z + (z - g.z) * e;
    if (u >= 1) m.gathered = null;
  }
  Object.assign(m.ball, { x, y, z, vx: o.vx, vy: o.vy, vz: 0, wx: 0, wy: 0, wz: 0 });
}

// One step of DT. `control`: { player, mx, my, pass, cross, shoot, save } (presses are one-step pulses), and `charge`:
// shoot held down.
export function stepMatch(m, rand, control = null) {
  if (m.phase === 'over') return [];
  const ev = play(m, rand, control);
  officiate(m, ev);
  return ev;
}
function play(m, rand, control) {
  const dt = DT, ev = [], b = m.ball, you = control?.player || null;
  m.clock += dt;
  for (const p of m.squad) if (p.off) walkOff(m, p, dt);
  m.controlled = you;
  if (m.shot) m.shot.t += dt;
  // After a goal or a whistle everyone slows down while the moves end, then the kickoff or the set piece.
  if (m.phase === 'goal' || m.phase === 'stop') {
    m.wait -= dt;
    // Brought back to the free kick's or the penalty's spot while play is stopped, a card shown meanwhile.
    if (m.phase === 'stop') bringTo(m, m.next.kind, m.next.team, m.next.x, m.next.y);
    let ready = true;
    if (m.phase === 'goal') ready = goalBack(m, dt); else gather(m, dt);
    separate(m);
    if (m.bring) bringBall(m, dt, ev);
    else { stepDead(b, dt, HALF, WIDE); offBystanders(m, b); }
    // Play goes on once the cards are shown and anyone sent off is over the touchline; after a goal held for its
    // replay (`hold`), not until it is let go: walked back behind it meanwhile, `back` once ready to kick off.
    if (m.wait <= 0 && !m.toShow.length && !m.squad.some(p => p.off && Math.abs(p.y) < WIDE + 0.3)) {
      if (m.phase === 'goal' && m.hold) { m.held = true; m.back = ready; return ev; }
      // Celebrated (and replayed): a penalty's view gives way to the walk back.
      if (m.phase === 'goal') m.pen = null;
      if (m.phase === 'goal' && !ready) return ev;
      m.call = null;
      if (m.phase === 'goal') { kickOff(m, m.kickoff); ev.push({ kind: 'kickoff' }); } else { const n = m.next; m.next = null; setPiece(m, n.kind, n.team, n.x, n.y, ev, n.indirect); }
    }
    return ev;
  }
  if (m.phase === 'set') return stepSet(m, rand, control, ev);
  if (m.phase === 'pen') return stepPenalty(m, rand, ev, control);
  if (m.phase === 'shootout') return stepShootout(m, ev);
  for (const p of m.players) { p.cool = Math.max(0, p.cool - dt); p.down = Math.max(0, p.down - dt); p.think -= dt; }

  // Decide.
  penaltyKeeper(m);
  // A penalty held: its view stays on the keeper for its hold, or until he lets the ball go.
  if (m.pen?.end != null && (m.clock - m.pen.end > PEN_HOLD || !(m.hands && m.owner === m.pen.keeper))) m.pen = null;
  for (const p of m.players) {
    if (p === you) continue;
    if (p.think <= 0) { think(m, p, rand); p.think = 0.12 + rand() * 0.08; }
    defend(m, p, rand, dt);
    if (p.role === 'keeper') keeperDive(m, p);
    // A keeper holding the ball looks up, then throws it out (once a penalty's view is off him).
    if (p.role === 'keeper' && m.owner === p && m.hands && !p.act && !m.pen && (p.heldFor = (p.heldFor || 0) + dt) > 1.3) { p.heldFor = 0; useBall(m, p, rand() < 0.7 ? 'pass' : 'cross', 0, 0); }
    // A bot arriving at a loose ball in the air goes for the header: at goal near the one he attacks, clear near his own.
    if (!m.owner && !p.act && !p.down && !(p.jumpAt > m.clock) && p.role !== 'keeper' && b.z > 1.1 && b.z < 2.3 && Math.hypot(b.x - p.x, b.y - p.y) < 1.0 && (Math.abs(goalX(p.team) - p.x) < 10 || Math.abs(ownGoal(p.team) - p.x) < 12)) start(p, 'header');
  }
  // A pass or a cross on its way to me: I go to meet it on my own until it is mine (in goal, it comes to me).
  const meeting = !!you && you.role !== 'keeper' && !m.owner && m.pass?.to === you;
  if (you) {
    const run = you.role === 'keeper' ? KEEP_RUN : (m.owner === you ? DRIBBLE + 0.4 : RUN);
    const mag = Math.min(1, Math.hypot(control.mx, control.my));
    if (meeting) meet(m, you); else { you.tx = you.x + control.mx * 3; you.ty = you.y + control.my * 3; you.want = mag * run; }
    // A shot is held for power: on the ball the press starts the bar, it fills while held and the shot goes as it is let
    // go (a tap is the softest); losing the ball, or the ball in my hands, drops it.
    const onBall = m.owner === you && !m.hands && !you.act;
    if (m.bar && (m.bar.who !== you || !onBall)) m.bar = null;
    for (const kind of ['pass', 'cross', 'shoot']) {
      if (!control[kind] || m.bar) continue;
      // Shoot (or cross) as a cross comes to me: the header waits for the ball, aimed the way held.
      if (meeting && m.pass.cross && kind !== 'pass') { m.pass.aim = control.my; continue; }
      if (onBall && kind === 'shoot') m.bar = { who: you, power: 0 }; else useBall(m, you, kind, control.mx, control.my, { mine: true });
    }
    if (m.bar) {
      if (control.charge) m.bar.power = Math.min(1, m.bar.power + dt / CHARGE);
      else { const power = m.bar.power; m.bar = null; useBall(m, you, 'shoot', control.mx, control.my, { mine: true, power }); }
    }
    // The cross I am meeting, headed as it reaches me (or as I press shoot by it).
    if (meeting && m.pass.cross && !you.act && !(you.jumpAt > m.clock) && b.z > 1.1 && b.z < 2.3 && Math.hypot(b.x - you.x, b.y - you.y) < 1.0) start(you, 'header', { ay: m.pass.aim ?? 0 });
    if (control.save && you.role === 'keeper' && !you.act && !you.down && !(m.owner === you && m.hands)) saveDive(m, you, control, ev);
  }

  // Where the keepers are as the step starts, for sweeping the ball's path against them.
  const was = new Map(m.players.filter(k => k.role === 'keeper').map(k => [k, { x: k.x, y: k.y, t: k.act?.kind === 'dive' ? k.act.t : 0 }]));
  // Move: each runs toward where they want to be with weight, slower while kicking, flying while sliding or diving.
  for (const p of m.players) {
    const a = p.act;
    let wx = 0, wy = 0;
    if (a?.set && a.t < a.at && m.owner === p) {
      // A set piece's taker steps into the ball on its spot, his foot at it as he strikes it (never still down from a
      // slide before the whistle: he walked to it).
      const left = Math.ceil((a.at - a.t) / dt - 1e-6) * dt, cp = carryPoint(p);
      p.vx = (b.x - cp.x) / left; p.vy = (b.y - cp.y) / left;
    } else if (p.down) { p.vx *= 1 - 6 * dt; p.vy *= 1 - 6 * dt; }
    else if (a && a.kind === 'slide') {
      const s = slideSpeed(a.t);
      p.vx = Math.cos(p.face) * s; p.vy = Math.sin(p.face) * s;
    } else if (a && a.kind === 'dive') {
      p.vx = 0; p.vy = a.side * diveSpeed(a);
    } else {
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
      let want = p.want * (a ? (a.kind === 'throw' || a.kind === 'punt' ? 0 : 0.45) : 1);
      // Easing into his place; a keeper getting across to a shot (quick) only slows for it at the last.
      if (p !== you || meeting) want = p.quick ? Math.min(want, SHUFFLE, d * 8) : Math.min(want, d * 2.2);
      if (d > 0.02) { wx = (dx / d) * want; wy = (dy / d) * want; }
      const ex = wx - p.vx, ey = wy - p.vy, e = Math.hypot(ex, ey), lim = ACC * dt * (Math.hypot(wx, wy) < Math.hypot(p.vx, p.vy) ? 1.4 : 1);
      if (e > lim) { p.vx += (ex / e) * lim; p.vy += (ey / e) * lim; } else { p.vx = wx; p.vy = wy; }
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    // Face where they run; a keeper and anyone standing faces the ball (one sliding or falling keeps his facing).
    const sp = Math.hypot(p.vx, p.vy);
    let goal = p.face;
    if (a && (a.kind === 'slide' || a.kind === 'fall' || (a.set && a.t < a.at))) goal = p.face;
    else if (a && a.kind === 'header' && a.t < a.at) goal = headAim(m, p);
    else if (p.role === 'keeper' && m.owner !== p) goal = Math.atan2(b.y - p.y, b.x - p.x);
    else if (sp > 0.6) goal = Math.atan2(p.vy, p.vx);
    else if (m.owner !== p) goal = Math.atan2(b.y - p.y, b.x - p.x);
    const turn = a && a.kind === 'header' && a.t < a.at ? HEAD_TURN : 9;
    if (!(a && a.kind === 'dive')) p.face += clamp(angDiff(goal, p.face), -turn * dt, turn * dt);
    else p.face = keeperFaces(p) > 0 ? 0 : Math.PI;
    // Actions run their course; the contact comes once.
    if (a) {
      const before = a.t;
      a.t += dt;
      if (before < a.at && a.t >= a.at) strike(m, p, rand, ev);
      // Down from a header he steadies himself a moment before he can go up again (`jumpAt`).
      if (a.t >= a.dur) { if (a.kind === 'slide') p.down = 0.45; if (a.kind === 'header') p.jumpAt = m.clock + 0.25; p.act = null; }
    }
    if (p.act?.kind === 'dive') clearPosts(p);
  }
  if (m.phase !== 'play') return ev;

  // The ball: at the dribbler's feet, in the keeper's hands, or loose.
  const o = m.owner, before = Math.abs(b.x) < HALF + R;
  if (o && m.hands) inHands(m, dt);
  else if (o) {
    // Touched along: the ball is steered to the carry point and rolls there; it is never glued to the foot. As he winds
    // up a kick it is brought to where his foot will be as it meets it (a set piece's stays on its spot: he steps into
    // it). Brought down out of the air, it drops to his foot and does not bounce back up off it.
    const cp = carryPoint(o), k = 9, a = o.act;
    if (a && ['pass', 'cross', 'shoot'].includes(a.kind) && a.t < a.at) {
      const left = Math.ceil((a.at - a.t) / dt - 1e-6) * dt;
      if (a.set) { b.vx = 0; b.vy = 0; } else { b.vx = o.vx + (cp.x - b.x) / left; b.vy = o.vy + (cp.y - b.y) / left; }
    } else { b.vx = o.vx + (cp.x - b.x) * k; b.vy = o.vy + (cp.y - b.y) * k; }
    if (b.z > R + 1e-3) b.vz = Math.min(0, b.vz); else { b.vz = 0; b.z = R; }
    stepBall(b, dt, HALF);
    if (b.vz > 0) b.vz = 0;
  } else {
    // Near a goal it goes a centimetre at a time, each look against the keepers where they are in the step: a fast shot
    // never slips between two looks at an arm, nor past one off the woodwork, nor over the line before he meets it.
    const n = Math.abs(b.x) > HALF - 8 ? Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy, b.vz) * dt) / 0.01)) : 1;
    for (let i = 1; i <= n; i++) {
      for (const e of stepBall(b, dt / n, HALF)) ev.push({ kind: e });
      if (keepersSave(m, was, i / n, rand, ev)) break;
    }
  }
  // Wholly over the line between the posts, struck or walked in (not taken by a keeper as it went): a goal.
  if (m.owner === o && !m.hands && before && Math.abs(b.x) >= HALF + R && Math.abs(b.y) < GOAL_W / 2 && b.z < GOAL_H) {
    const team = b.x > 0 ? 0 : 1;
    m.score[team]++; Object.assign(m, { phase: 'goal', wait: GOAL_WAIT, kickoff: 1 - team, adv: null, owner: null });
    ev.push({ kind: 'goal', team, ...goalFacts(m, team, !!o) });
    return ev;
  }

  // Winning a loose ball: whoever gets to it first and can bring it down. A ball too fast to take hits the body.
  if (!m.owner) {
    let best = null, bd = Infinity;
    for (const p of m.players) {
      if (p.cool || p.down || (p.act && ['slide', 'dive', 'header'].includes(p.act.kind)) || p.role === 'keeper') continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y), mine = m.pass?.to === p;
      if (d > REACH + (mine ? 0.2 : 0) || b.z > 0.75) continue;
      const rel = Math.hypot(b.vx - p.vx, b.vy - p.vy);
      if (rel > (mine ? 20 : 15)) {
        // A block: off the body, losing most of its pace.
        const nx = (b.x - p.x) / (d || 1), ny = (b.y - p.y) / (d || 1), vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          if (!touch(m, p, ev, { deliberate: false })) return ev;
          b.vx -= 1.5 * vn * nx; b.vy -= 1.5 * vn * ny; b.vx *= 0.45; b.vy *= 0.45; p.cool = 0.25; ev.push({ kind: 'block', by: p });
        }
        continue;
      }
      if (d < bd) { bd = d; best = p; }
    }
    if (best) {
      if (!touch(m, best, ev)) return ev;
      m.owner = best; m.hands = false; m.pass = null; m.shot = null; ev.push({ kind: 'control', by: best });
    }
  }
  // A slide's legs meeting a loose or carried ball first knock it on (once; whoever they meet after, the ball came
  // first); meeting a player's legs first, it is a foul.
  for (const p of m.players) {
    const a = p.act;
    if (!a || a.kind !== 'slide' || a.t > 0.7 || a.won || a.fouled || m.hands || m.owner === p) continue;
    const j = judgeSlide(p, m.players, b);
    if (!j) continue;
    if (j.call === 'foul') { a.fouled = true; foul(m, p, j.on, ev, true); if (m.phase !== 'play') return ev; continue; }
    if (!touch(m, p, ev)) return ev;
    if (m.owner) { m.owner.cool = 0.8; m.owner.act = null; m.owner = null; }
    a.won = true; p.cool = 0.4;
    Object.assign(b, { vx: Math.cos(p.face) * 6 + (rand() - 0.5) * 2, vy: Math.sin(p.face) * 6 + (rand() - 0.5) * 2, vz: 0.4 });
    ev.push({ kind: 'tackle', by: p, won: true, slide: true });
  }

  // Keepers stay near their goal, a little off the line (the ball held up for a throw clears the bar); then bodies are
  // kept apart.
  const ps = m.players;
  for (const k of ps) if (k.role === 'keeper') { const g = guards(k), line = g - Math.sign(g) * 0.35; k.x = clamp(k.x, Math.min(line, g * 0.62), Math.max(line, g * 0.62)); }
  separate(m);
  // A loose ball never goes through a body: it comes off a chest, a head or a diving keeper (not off whoever has just
  // struck it, unless he is diving), and a hard one counts as a touch; off an official or a player walking off it only
  // bounces. Knocked into the goal frame, the frame wins.
  if (!m.owner) {
    let off = false;
    for (const p of ps) if (!(m.last === p && p.cool > 0.1 && !(p.act && p.act.kind === 'dive')) && hitBody(b, p)) { off = true; if (Math.hypot(b.vx, b.vy, b.vz) > 2 && !touch(m, p, ev, { deliberate: false })) return ev; }
    if (offBystanders(m, b)) off = true;
    if (off) for (const e of goalFrames(b, HALF)) ev.push({ kind: e });
  }
  for (const p of ps) { p.x = clamp(p.x, -HALF - 1.5, HALF + 1.5); p.y = clamp(p.y, -WIDE - 1, WIDE + 1); }

  // Advantage: the free kick after all when the other side wins the ball within 2 s; played once a shot is taken.
  const adv = m.adv;
  if (adv && m.owner && m.owner.team !== adv.team) { whistle(m, adv.kick, ev); return ev; }
  if (adv && (m.clock > adv.until || m.shot?.team === adv.team)) m.adv = null;
  // Out of play, carried over the line as well (during an advantage, the foul is given instead).
  if (m.owner && !m.hands && m.phase === 'play' && isOut(b)) m.owner = null;
  if (!m.owner && m.phase === 'play' && m.adv && isOut(b)) { whistle(m, m.adv.kick, ev); return ev; }
  if (!m.owner && m.phase === 'play' && isOut(b)) setPiece(m, ...restartFor(m, b), ev);
  if (b.inNet && Math.abs(b.x) < HALF) b.inNet = false;
  return ev;
}

const isOut = b => Math.abs(b.y) > WIDE + R || (Math.abs(b.x) > HALF + R && !b.inNet);
// The restart for a ball out: a kick-in off a touchline; over a goal line, a goal kick off an attacker, a corner off a
// defender.
function restartFor(m, b) {
  if (Math.abs(b.y) > WIDE + R) return ['kickin', m.last ? 1 - m.last.team : 0, b.x, Math.sign(b.y) * (WIDE - 0.05)];
  const end = b.x > 0 ? 1 : 0;
  return !m.last || m.last.team !== end ? ['goalkick', end, Math.sign(b.x) * (HALF - 3.5), 0] : ['corner', 1 - end, Math.sign(b.x) * (HALF - 0.4), Math.sign(b.y || 1) * (WIDE - 0.4)];
}

// How far a body's head is out over its feet toward where it faces: 7 cm standing, 6.5 cm more a metre a second running
// (up to 30 cm more), 20 cm more in a move (a kick, a tackle, a slide, a header, falling, down on his knees or bent
// double); a keeper set for a shot crouches it 31 cm out. Drawn, a fall's goes further and lower (up to 0.56 m out, 0.9 m
// up): the 0.6 m between two bodies' feet holds the rest (a fall's head needs 0.73 m to clear a standing chest).
const HEAD_OVER = 0.07, MOVE_LEAN = 0.2, LEAN = new Set(['pass', 'cross', 'shoot', 'tackle', 'slide', 'header', 'punt', 'throw', 'fall', 'kneel', 'dejected']);
function headAhead(p) {
  const s = Math.hypot(p.vx, p.vy);
  if (p.role === 'keeper' && !p.act && !p.down && s < 1.5) return 0.31;
  return HEAD_OVER + Math.min(0.3, s * 0.065) + (p.act && LEAN.has(p.act.kind) ? MOVE_LEAN : 0);
}
// How far a body leans out toward a direction: its head past where it stands; a diving keeper's head along his dive.
const leanToward = (p, ux, uy) => (p.act && p.act.kind === 'dive'
  ? Math.max(0, uy * p.act.side) * diveRow(p)[5]
  : Math.max(0, Math.cos(p.face) * ux + Math.sin(p.face) * uy) * (headAhead(p) - HEAD_OVER));
// Bodies never pass through each other: their feet kept this far apart, more where they lean toward each other (at
// most a dive's 1.12 m and a move's 0.5 m), pushed apart gently; `STILL` (m/s): the least speed a body takes a share
// of the push by.
const MOST_APART = BODY * 2 + 1.12 + 0.5, STILL = 0.1;
export function minApart(p, q) {
  const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
  return BODY * 2 + leanToward(p, dx / d, dy / d) + leanToward(q, -dx / d, -dy / d);
}
function separate(m) {
  // In a goal's celebration and a shootout: settled twice a step, so a runner pushed off one standing body into another
  // is settled in the same step.
  const ps = m.players, calm = !!m.so || m.phase === 'goal';
  for (let pass = calm ? 2 : 1; pass--;) for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
    const p = ps[i], q = ps[j], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (d < 1e-6 || d >= MOST_APART) continue;
    const ux = dx / d, uy = dy / d, min = minApart(p, q);
    if (d >= min) continue;
    // There, whoever runs into another takes the push (two standing share it), so nobody standing is carried.
    const sp = calm ? Math.max(STILL, Math.hypot(p.vx, p.vy)) : 1, sq = calm ? Math.max(STILL, Math.hypot(q.vx, q.vy)) : 1;
    const a = (min - d) * sp / (sp + sq), c = min - d - a;
    p.x -= ux * a; p.y -= uy * a; q.x += ux * c; q.y += uy * c;
  }
}

// A foul: the fouled player goes down, the card if it earns one, then the whistle for a free kick where he was, or a
// penalty when that is in the fouler's own area. Advantage: when his side still has the ball (one of them on it, or
// their pass on its way) play goes on, never after a red card.
function foul(m, by, on, ev, slide) {
  const own = ownGoal(by.team), box = inArea(on.x, on.y, own);
  const kick = box ? { kind: 'penalty', team: on.team, x: own - Math.sign(own) * SPOT, y: 0 }
    : { kind: 'freekick', team: on.team, x: clamp(on.x, -HALF + 0.5, HALF - 0.5), y: clamp(on.y, -WIDE + 0.5, WIDE - 0.5) };
  const { card, second } = book(m.booked, by.id, cardFor(by, on, slide));
  if (card) { const c = m.cards.find(c => c.id === by.id); if (c) Object.assign(c, { card, second }); else m.cards.push({ id: by.id, team: by.team, num: by.num, card, second }); }
  if (on === m.owner) m.owner = null;
  const adv = card !== 'red' && (m.owner ? m.owner.team === on.team : !!m.pass && m.pass.from.team === on.team);
  if (adv) m.adv = { team: on.team, until: m.clock + 2, kick }; else whistle(m, kick, ev);
  ev.push({ kind: 'foul', by, on, x: on.x, y: on.y, penalty: box, card, second, advantage: adv });
  on.vx *= 0.4; on.vy *= 0.4; on.act = { kind: 'fall', t: 0, ...ACTS.fall, from: Math.hypot(on.vx, on.vy) }; on.down = ACTS.fall.dur;
  if (card === 'red') sendOff(m, by, ev);
}
function whistle(m, kick, ev) {
  for (const p of m.players) { p.stopX = p.x + p.vx * 0.3; p.stopY = p.y + p.vy * 0.3; }
  m.phase = 'stop'; m.wait = 1.6; m.owner = null; m.hands = false; m.shot = null; m.pass = null; m.callFor = null; m.adv = null; m.next = kick; m.pen = null;
  ev.push({ kind: 'whistle', for: kick.kind, team: kick.team });
}
// Offside: an indirect free kick to the other side where he played it. `line` and `was`: the line, and how far toward
// their goal he stood, when his side last played it (depths toward the goal they attack). The stop is longer, for the
// flag to go up and then out level.
function offside(m, p, ev) {
  const w = m.watch;
  whistle(m, { kind: 'freekick', team: 1 - p.team, x: clamp(p.x, -HALF + 0.5, HALF - 0.5), y: clamp(p.y, -WIDE + 0.5, WIDE - 0.5), indirect: true }, ev);
  m.wait = ACTS.flag.dur;
  // What the broadcast draws while play is stopped for it: the line, where he stood, and him.
  const d = dirOf(p.team);
  m.call = { x: w.line * d, was: w.was[p.id] * d, by: p };
  ev.push({ kind: 'offside', by: p, x: p.x, y: p.y, line: w.line, was: w.was[p.id] });
}

// A red card: off the pitch to stand just over the nearer touchline (on the near side clear of the assistant). His
// partner at the back or up front moves to the middle. Fewer than three left on a side and the match is abandoned, as
// in futsal.
const OFF_RUN = 5.6;
function sendOff(m, p, ev) {
  m.players = m.players.filter(q => q !== p);
  const side = p.y >= 0 ? 1 : -1;
  Object.assign(p, { off: true, walk: false, act: null, down: 0, offX: clamp(p.x, -HALF + 2, HALF - 2), offY: side * (WIDE + 1.45) });
  if (m.owner === p) m.owner = null;
  for (const q of m.players) if (q.team === p.team && q.role === p.role) q.hy = 0;
  ev.push({ kind: 'off', who: p });
  if (m.players.filter(q => q.team === p.team).length < 3) { m.phase = 'over'; ev.push({ kind: 'abandoned', team: p.team }); }
}
// Once the referee has shown him the card, off at a run, round anyone in the way, then facing the pitch.
function walkOff(m, p, dt) {
  if (p.act) { p.act.t += dt; if (p.act.t >= p.act.dur) p.act = null; }
  const ref = m.officials[0];
  p.tx = p.walk ? p.offX : p.x; p.ty = p.walk ? p.offY : p.y; p.want = OFF_RUN;
  walk(p, dt);
  p.x += p.vx * dt; p.y += p.vy * dt;
  const sp = Math.hypot(p.vx, p.vy), there = Math.hypot(p.offX - p.x, p.offY - p.y) < 0.3;
  const goal = sp > 0.6 ? Math.atan2(p.vy, p.vx) : !p.walk ? Math.atan2(ref.y - p.y, ref.x - p.x) : there ? -Math.sign(p.offY) * Math.PI / 2 : p.face;
  p.face += clamp(angDiff(goal, p.face), -(sp > 0.6 ? 8 : 4) * dt, (sp > 0.6 ? 8 : 4) * dt);
  for (const q of m.players) {
    const ex = p.x - q.x, ey = p.y - q.y, e = Math.hypot(ex, ey), min = minApart(p, q);
    if (e > 1e-6 && e < min) { p.x = q.x + (ex / e) * min; p.y = q.y + (ey / e) * min; }
  }
}
// While play is stopped everyone eases up where they were going and turns to what happens: the referee coming with a
// card, or the ball. For a card the booked player's two nearest teammates walk over to stand by him, off his shoulders
// away from the referee, and have their word as it goes up; anyone far off comes a couple of steps nearer.
function gather(m, dt) {
  const job = m.toShow[0], ref = m.officials[0], who = job?.who, at = who || m.ball;
  const mates = who ? m.players.filter(q => q.team === who.team && q !== who && q.role !== 'keeper' && dist(q, who) < 10).sort((u, v) => dist(u, who) - dist(v, who)).slice(0, 2) : [];
  for (const p of m.players) {
    if (bringing(m, p)) continue;
    p.down = Math.max(0, p.down - dt);
    if (p.act) { p.act.t += dt; if (p.act.t > p.act.dur) p.act = null; }
    let tx = p.stopX ?? p.x, ty = p.stopY ?? p.y;
    const i = mates.indexOf(p);
    if (i >= 0) {
      const ux = who.x - ref.x, uy = who.y - ref.y, u = Math.hypot(ux, uy) || 1, s = i ? 1 : -1;
      tx = who.x + (ux / u) * 0.9 - (uy / u) * s * 1.2; ty = who.y + (uy / u) * 0.9 + (ux / u) * s * 1.2;
      if (!p.act && p.said !== job && ref.act?.kind === 'card' && ref.act.t >= ref.act.at - 0.3) { start(p, 'protest'); p.said = job; }
    } else if (who && p !== who && dist({ x: tx, y: ty }, who) > 8) {
      const d = dist({ x: tx, y: ty }, who); tx += ((who.x - tx) / d) * 2; ty += ((who.y - ty) / d) * 2;
    }
    // Not worth a step, or a keeper (set in his crouch): he stays where he is.
    if (i < 0 && (p.role === 'keeper' || Math.hypot(tx - p.x, ty - p.y) < 0.6)) { tx = p.x; ty = p.y; }
    p.tx = clamp(tx, -HALF + 0.5, HALF - 0.5); p.ty = clamp(ty, -WIDE + 0.5, WIDE - 0.5); p.want = p.down ? 0 : 1.5;
    walk(p, dt);
    p.x += p.vx * dt; p.y += p.vy * dt;
    const sp = Math.hypot(p.vx, p.vy), look = p === who ? ref : job ? ref : at;
    const goal = sp > 0.6 ? Math.atan2(p.vy, p.vx) : Math.atan2(look.y - p.y, look.x - p.x);
    if (!p.down) p.face += clamp(angDiff(goal, p.face), -(sp > 0.6 ? 8 : 3) * dt, (sp > 0.6 ? 8 : 3) * dt);
  }
}
// The officials and anyone walking off are out of the play, but a ball in their way still comes off them.
function offBystanders(m, b) {
  let hit = false;
  for (const o of m.officials) if (hitBody(b, o)) hit = true;
  for (const p of m.squad) if (p.off && hitBody(b, p)) hit = true;
  return hit;
}

// The officials, off the pitch as in futsal: the referee along the far touchline level with the ball, facing the play,
// and one assistant along the near touchline level with the ball too, his back to the camera. The referee whistles,
// signals advantage and shows each card to the player where he is, and play restarts only once he has; the assistant
// raises his flag for offside, in the hand toward that half (he passes the flag across when the play changes halves);
// at a penalty he stands on the goal line by the area until it is over. The whistle, advantage and the flag passed
// across go on as they run; for the card and the flag raised they stop first and stand through it.
const REF_Y = WIDE + 0.95, LINE_Y = WIDE + 0.55, OFF_MOST = WIDE + 1.4, REF_RUN = 6.4, CARD_GAP = 1.6;
function newOfficials() {
  const o = (job, y) => ({ job, x: 0, y, vx: 0, vy: 0, face: -Math.sign(y) * Math.PI / 2, act: null, role: 'official', hand: 'r', due: null });
  return [o('ref', REF_Y), o('line', -LINE_Y)];
}
// The assistant's hand for a half (facing the pitch, his right is toward +x).
const handFor = x => (x >= 0 ? 'r' : 'l');
// A step of the officials after the match's, reacting to its events. Also run on a replay's frames (`m` then needs
// only players, squad, ball, phase, set, toShow and officials).
export function officiate(m, ev, dt = DT) {
  // After a goal they go back to the halfway line for the kickoff, at a jog; at a stop, back to the line once any card
  // is shown.
  const [ref, line] = m.officials, b = m.ball, back = m.phase === 'goal', at = back ? 0 : b.x;
  const follow = m.phase === 'play' || m.phase === 'set' || back || (m.phase === 'stop' && !m.toShow.length);
  // A goal held for its replay keeps m.pen for the penalty's view only: over for him, as when it is not held.
  const pen = m.pen && !m.held ? m.pen.goal : m.phase === 'stop' && m.next?.kind === 'penalty' ? Math.sign(m.next.x) * HALF : null;
  // Along his line (`ly`) level with `x`, up to `edge`; while a ball out past it is brought back, 2 m from where its pass
  // back to the spot crosses his line, on the side it comes from (round the corner flag if need be), never in its way.
  const along = (ly, x, edge) => {
    const br = m.bring;
    if (!br || b.y * Math.sign(ly) <= WIDE) return clamp(x, -edge, edge);
    const xc = b.x + (br.x - b.x) * clamp((ly - b.y) / (br.y - b.y), 0, 1);
    return clamp(xc - (Math.sign(br.x - b.x) || 1) * 2, -HALF - 1.5, HALF + 1.5);
  };
  for (const e of ev) {
    if (ref.act?.kind !== 'card' && e.kind === 'whistle') start(ref, 'whistle');
    else if (ref.act?.kind !== 'card' && e.kind === 'foul' && e.advantage) start(ref, 'advantage');
    if (e.kind === 'offside') { line.hand = handFor(e.x); line.due = { kind: 'flag', hand: line.hand }; if (line.act?.kind === 'swap') line.act = null; }
    // A ball out: the whistle, the referee's arm out the way it goes (a kick-in the way that side attacks, a goal kick or
    // a corner to that end) square to the pitch, and the assistant's flag up, so it is plain play has stopped.
    if (OUT.has(e.kind)) {
      if (ref.act?.kind !== 'card') start(ref, 'whistle');
      if (!ref.due) ref.due = { kind: 'point', hand: handFor(-(e.kind === 'kickin' ? dirOf(e.team) : Math.sign(m.set?.x ?? b.x) || 1)) };
      if (!line.due && line.act?.kind !== 'flag') { line.act = null; line.hand = handFor(b.x); line.due = { kind: 'flag', hand: line.hand }; }
    }
    if (e.kind === 'foul' && e.card) m.toShow.push(...(e.second ? ['yellow', 'red'] : [e.card]).map(card => ({ who: e.by, card })));
  }
  // The flag passed to the other hand when the play is well into the other half.
  if (!line.act && !line.due && Math.abs(b.x) > 6 && handFor(b.x) !== line.hand && m.phase === 'play') start(line, 'swap', { to: handFor(b.x) });
  const job = m.phase === 'play' ? null : m.toShow[0];
  for (const o of m.officials) {
    let tx = o.x, ty = o.y, look = b;
    if (o === ref && job) {
      // To the player, stopping a little short, then the card held up to him.
      const p = job.who, d = Math.hypot(o.x - p.x, o.y - p.y) || 1;
      look = p;
      if (o.act?.kind !== 'card') {
        tx = p.x + ((o.x - p.x) / d) * CARD_GAP; ty = p.y + ((o.y - p.y) / d) * CARD_GAP;
        if (Math.hypot(tx - o.x, ty - o.y) < 0.3 && Math.hypot(o.vx, o.vy) < 1 && !o.due) o.due = { kind: 'card', card: job.card, who: p };
      }
    } else if (o === ref && m.so) {
      // In a shootout he stands by the area at its end.
      tx = m.so.goal - Math.sign(m.so.goal) * 7.5; ty = -4.5;
    } else if (o === ref && follow) {
      tx = along(REF_Y, at, HALF - 1); ty = REF_Y;
    } else if (o === line && pen !== null) {
      tx = pen; ty = -(GOAL_W / 2 + AREA);
    } else if (o === line && follow) {
      tx = along(-LINE_Y, at, HALF - 0.5); ty = -LINE_Y;
    }
    // Back from the pitch (a card, a penalty) straight off it first, then along the line; not while on his way to show
    // one owed at a restart.
    if (follow && !(o === ref && job) && !m.so && !(o === line && pen !== null) && Math.abs(o.y) < WIDE) tx = o.x;
    o.tx = tx; o.ty = ty;
    // The card, the flag and the arm out wait for him to stop (braking hard): his legs are still for them.
    const still = !!o.due || ['card', 'flag', 'point'].includes(o.act?.kind), dx = tx - o.x, dy = ty - o.y, d = Math.hypot(dx, dy), v = still ? 0 : Math.min(back ? JOG : REF_RUN, d * 5);
    const wx = d > 0.02 ? (dx / d) * v : 0, wy = d > 0.02 ? (dy / d) * v : 0, ex = wx - o.vx, ey = wy - o.vy, e = Math.hypot(ex, ey), lim = ACC * (still ? 3 : 1) * dt;
    if (e > lim) { o.vx += (ex / e) * lim; o.vy += (ey / e) * lim; } else { o.vx = wx; o.vy = wy; }
    o.x += o.vx * dt; o.y = clamp(o.y + o.vy * dt, -OFF_MOST, OFF_MOST);
    if (o.due && Math.hypot(o.vx, o.vy) < 0.25 && !(o.due.kind === 'point' && o.act)) { const { kind, ...extra } = o.due; o.due = null; start(o, kind, extra); }
    // Running he looks where he goes; stopped, at the play (or the player he books); the assistant's flag and the
    // referee's arm go up square to the pitch (he turns to it as he stops).
    const a = o.act, sp = Math.hypot(o.vx, o.vy);
    const goal = a?.kind === 'flag' ? Math.PI / 2 : a?.kind === 'point' || o.due?.kind === 'point' ? -Math.PI / 2 : sp > 1.2 || (sp > 0.6 && !a) ? Math.atan2(o.vy, o.vx) : o === line ? Math.PI / 2 + clamp(angDiff(Math.atan2(look.y - o.y, look.x - o.x), Math.PI / 2), -1, 1) : Math.atan2(look.y - o.y, look.x - o.x);
    o.face += clamp(angDiff(goal, o.face), -(sp > 0.6 ? 8 : 4) * dt, (sp > 0.6 ? 8 : 4) * dt);
    if (!a) continue;
    const before = a.t;
    a.t += dt;
    // The card goes up: a protest from him; once it is down a red goes off. The flag changes hands halfway.
    if (a.kind === 'card' && before < a.at && a.t >= a.at && !a.who.act) start(a.who, 'booked');
    if (a.kind === 'swap' && before < a.at && a.t >= a.at) o.hand = a.to;
    if (a.t >= a.dur) { o.act = null; if (a.kind === 'card') { m.toShow.shift(); if (a.card === 'red') a.who.walk = true; } }
  }
  // The officials give way: never inside a player (on the pitch or sent off) or each other, nor back into the boards
  // (along the touchline instead, till clear: a lean is toward where the other is, so the room needed moves with him).
  for (const o of m.officials) for (const q of [...m.squad, ...m.officials]) {
    const ex = o.x - q.x, ey = o.y - q.y, e = Math.hypot(ex, ey), min = q === o ? 0 : minApart(o, q);
    if (e < 1e-6 || e >= min) continue;
    o.x = q.x + (ex / e) * min; o.y = q.y + (ey / e) * min;
    if (Math.abs(o.y) > OFF_MOST) {
      // Each try at least as far along as the last, so it settles clear of him instead of swinging back over him; on till
      // the room needed stops growing (his lean toward him grows as he goes along).
      o.y = Math.sign(o.y) * OFF_MOST;
      let along = 0;
      for (let k = 0; k < 60; k++) {
        const need = Math.sqrt(Math.max(0, (minApart(o, q) + 2e-3) ** 2 - (o.y - q.y) ** 2));
        if (k && need <= along + 1e-3) break;
        along = Math.max(along, need); o.x = q.x + (Math.sign(ex) || 1) * along;
      }
    }
  }
}

// A set piece: the ball is brought to its spot (bringBall), the taker walks to it and plays it on; everyone else takes
// up a shape. A ball out of play is set still on its spot a moment before it is taken.
const OUT = new Set(['kickin', 'goalkick', 'corner']);
function setPiece(m, kind, team, x, y, ev, indirect = false) {
  bringTo(m, kind, team, x, y);
  const taker = m.bring?.taker || takerFor(m, kind, team, x, y);
  m.phase = 'set'; m.set = { kind, team, taker, wait: kind === 'penalty' ? 1 : OUT.has(kind) ? 0.8 : 0.5, age: 0, indirect, x, y }; m.owner = null; m.hands = false; m.shot = null; m.pass = null; m.adv = null; m.watch = null; m.passer = null;
  m.pen = kind === 'penalty' ? newPen(m, team, taker, goalX(team)) : null;
  // A fall plays out: he gets up where he went down, as when play is stopped.
  for (const p of m.players) if (p !== m.bring?.by && p.act?.kind !== 'fall') p.act = null;
  ev.push({ kind, team });
}
// Who takes a set piece: the keeper a goal kick, the kicker a kickoff, else the nearest outfield player of that side.
function takerFor(m, kind, team, x, y) {
  if (kind === 'kickoff') return kicker(m, team);
  return m.players.filter(p => p.team === team && (kind === 'goalkick' ? p.role === 'keeper' : p.role !== 'keeper')).sort((u, v) => Math.hypot(u.x - x, u.y - y) - Math.hypot(v.x - x, v.y - y))[0];
}

// ---------- the ball brought back ----------
// How a ball out of play (or played on after a foul) comes back to its restart's spot: whoever is nearest it gets it and
// plays it to the taker waiting on the spot (or brings it himself when he is the taker). Behind the boards or in the
// crowd a fan throws it back to the spot first. Nothing is ever put in place: the ball rolls, is carried or flies there,
// and is stopped on the spot.
const CARRY = 4.5, TRAP = 0.3, NEARER = 4;
function bringTo(m, kind, team, x, y, taker = null) {
  if (!m.bring && Math.hypot(m.ball.x - x, m.ball.y - y) > 1e-6) m.bring = { kind, team, x, y, taker: taker || takerFor(m, kind, team, x, y), by: null, state: 'loose', pick: 0 };
}
// The bringer and the taker are moved by bringBall, not the stop's gathering or the set piece's places.
const bringing = (m, p) => !!m.bring && (p === m.bring.by || p === m.bring.taker);
// Round a goal: the frame, the net and the stays kept clear by a body and a ball. The next corner of that box on the
// way from `from` to `end` (in front of it, beside it or behind it), or null when the straight way is clear. Into the
// goal or just in front of its mouth for a ball there, and out of it, only through the mouth.
const GOAL_CLEAR = 0.45;
function roundGoal(from, end) {
  let to = end;
  const sx = Math.sign(Math.abs(end.x) > Math.abs(from.x) ? end.x : from.x) || 1, x0 = HALF - GOAL_CLEAR, x1 = HALF + 1.2 + GOAL_CLEAR, y1 = GOAL_W / 2 + GOAL_CLEAR, hw = GOAL_W / 2;
  const inGoal = q => q.x * sx > x0 - 0.05 && q.x * sx < HALF + 1.2 && Math.abs(q.y) < hw;
  const mouth = q => ({ x: sx * (x0 - 0.1), y: clamp(q.y, -hw + 0.5, hw - 0.5) });
  if (inGoal(to)) {
    // In the mouth already: straight there, kept clear of the side netting.
    if (from.x * sx < HALF + 1.2 && Math.abs(from.y) < hw - 0.25) { const y = clamp(to.y, -hw + 0.35, hw - 0.35); return y === to.y ? null : { x: to.x, y }; }
    to = mouth(to);
  } else if (inGoal(from) && from.x * sx > HALF - 0.3) return mouth(from);
  // Beside the side netting, nearer it than the box's edge: straight there from out beside the net on that side, from
  // anywhere else by that side's front corner (the box's corners alone would leave him there).
  const s = Math.sign(to.y);
  if (to.x * sx > x0 && to.x * sx < HALF + 1.2 && Math.abs(to.y) >= hw && Math.abs(to.y) < y1) {
    if (from.x * sx > x0 - 0.2 && from.x * sx < x1 + 0.05 && from.y * s >= hw) return null;
    to = { x: sx * x0, y: s * y1 };
  }
  // Behind the net is open between it and the boards; anywhere else the box is gone round by its corners, the shortest
  // way. From inside it (in front of the mouth, or beside the net) only the frame and the net themselves are kept clear,
  // and the posts by a ball's width (unless the way goes straight off one from beside it).
  const back = HALF + 1.2, ns = [{ x: from.x * sx, y: from.y }, { x: x0, y: y1 }, { x: x0, y: -y1 }, { x: x1, y: y1 }, { x: x1, y: -y1 }, { x: to.x * sx, y: to.y }];
  const inside = ns[0].x > x0 + 0.02 && ns[0].x < x1 - 0.02 && Math.abs(from.y) < y1 - 0.02;
  const pastPosts = j => [hw, -hw].every(py => {
    const a = ns[0], dx = ns[j].x - a.x, dy = ns[j].y - a.y, u = clamp(((HALF - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return !u || Math.hypot(a.x + dx * u - HALF, a.y + dy * u - py) > POST + R + 0.02;
  });
  const open = (i, j) => (ns[i].x > back && ns[j].x > back) || (i === 0 && inside
    ? !crossesBox(ns[0].x, ns[0].y, ns[j].x, ns[j].y, HALF - 0.25, back + 0.05, -hw - 0.05, hw + 0.05) && pastPosts(j)
    : !crossesBox(ns[i].x, ns[i].y, ns[j].x, ns[j].y, x0 + 0.02, x1 - 0.02, -y1 + 0.02, y1 - 0.02));
  const far = ns.map((_, i) => (i ? Infinity : 0)), via = [], done = [];
  for (let i = 0; i !== 5 && i >= 0; ) {
    done[i] = true;
    for (let j = 1; j < 6; j++) if (!done[j] && open(i, j) && far[i] + dist(ns[i], ns[j]) < far[j]) { far[j] = far[i] + dist(ns[i], ns[j]); via[j] = i; }
    i = -1;
    for (let j = 1; j < 6; j++) if (!done[j] && far[j] < Infinity && (i < 0 || far[j] < far[i])) i = j;
  }
  let k = 5;
  while (via[k] > 0) k = via[k];
  return k === 5 ? (to === end ? null : to) : { x: sx * ns[k].x, y: ns[k].y };
}
// Whether the segment from (ax, ay) to (bx, by) passes through the box (inside it at either end counts).
function crossesBox(ax, ay, bx, by, x0, x1, y0, y1) {
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[ax, bx - ax, x0, x1], [ay, by - ay, y0, y1]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
    let u = (lo - p) / d, v = (hi - p) / d;
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    if (t0 > t1) return false;
  }
  return true;
}
// Where a body may go to reach a ball out of play: up to the boards, behind a goal between its net and the boards.
const LIMIT_X = HALF + 1.75, LIMIT_Y = WIDE + 1.3;
const offLimit = p => { p.tx = clamp(p.tx, -LIMIT_X, LIMIT_X); p.ty = clamp(p.ty, -LIMIT_Y, LIMIT_Y); };
// Where a ball must first be carried before it can be played to the spot: round a goal in the way, or out from the
// boards when there is no room to get behind it; null when it can be played from where it is.
function clearOf(b, spot) {
  const w = roundGoal(b, spot);
  if (w) return w;
  const ux = spot.x - b.x, uy = spot.y - b.y, u = Math.hypot(ux, uy) || 1, bx = b.x - (ux / u) * 0.45, by = b.y - (uy / u) * 0.45;
  if (Math.abs(bx) <= LIMIT_X - 0.1 && Math.abs(by) <= LIMIT_Y - 0.1) return null;
  return { x: b.x + (ux / u) * 0.9, y: b.y + (uy / u) * 0.9 };
}
// Toward `to`, round a goal when it is in the way.
function headFor(p, to) { const w = roundGoal(p, to) || to; p.tx = w.x; p.ty = w.y; offLimit(p); }

// Round a ball at rest: the way to `to` past it, never over it (a body's feet clear it by `r`): out from it and round
// it a step at a time, the short way unless that is against the boards.
function roundBall(p, b, to, r = 0.45) {
  const ex = to.x - p.x, ey = to.y - p.y, e2 = ex * ex + ey * ey || 1, k = clamp(((b.x - p.x) * ex + (b.y - p.y) * ey) / e2, 0, 1);
  if (Math.hypot(p.x + ex * k - b.x, p.y + ey * k - b.y) >= r - 0.05 && dist(p, b) >= r - 0.05) return to;
  const ap = Math.atan2(p.y - b.y, p.x - b.x), da = angDiff(Math.atan2(to.y - b.y, to.x - b.x), ap), long = da - Math.sign(da || 1) * Math.PI * 2;
  const at = d => ({ x: b.x + Math.cos(ap + d) * (r + 0.15), y: b.y + Math.sin(ap + d) * (r + 0.15) });
  const blocked = d => { let n = 0; for (let i = 1; i <= 8; i++) { const w = at((d * i) / 8); if (Math.abs(w.x) > LIMIT_X || Math.abs(w.y) > LIMIT_Y) n++; } return n; };
  return at(clamp(blocked(da) <= blocked(long) ? da : long, -1, 1));
}

// A step of the ball being brought back (during the stop after a foul, then the set piece): the ball, the bringer and
// the taker. Done once it sits on the spot.
function bringBall(m, dt, ev) {
  const br = m.bring, b = m.ball, spot = { x: br.x, y: br.y }, t = br.taker;
  // Gone out of the ground (or, should it ever be, still not brought in twenty seconds): a fan nearest the spot throws one.
  br.t = (br.t || 0) + dt;
  if (!b.crowd && (br.t > 20 || !inGround(b, HALF, WIDE))) { fromCrowd(b, spot, HALF, WIDE); Object.assign(br, { t: 0, state: 'loose', by: null }); }
  const free = br.state === 'loose' && reachable(b, HALF, WIDE) && !b.crowd;
  // A kickoff's is fetched by the side kicking off, a keeper too (from his own net); a shootout's by its taker or the
  // keeper facing it (most often from the net, as the keepers change over); any other by an outfield player. Never by one
  // the referee has a card for.
  const may = p => !m.toShow.some(j => j.who === p) && (br.kind === 'kickoff' ? p.team === br.team : m.so ? p === t || (p.role === 'keeper' && p.team !== br.team) : p.role !== 'keeper' || p === t);
  // Anyone a loose one comes to low and slow enough stops it (on the grass, or out of the air as it drops) and brings it.
  // The taker goes for it himself unless another gets to it well before him, chosen again a few times a second until one
  // is close: on the pitch and rolling, whoever meets it first on its way; otherwise the nearest.
  if (free && !br.rest && b.z < 1.6 && Math.hypot(b.vx, b.vy) < 7) {
    const near = m.players.find(p => !p.down && may(p) && dist(p, b) < 0.5);
    if (near) { br.rest = true; br.by = near; }
  }
  if (br.state === 'loose' && (br.pick -= dt) <= 0 && !(br.by && dist(br.by, b) < 2)) {
    br.pick = 0.25;
    const can = m.players.filter(p => !p.down && !(p.act && STAND.has(p.act.kind)) && may(p));
    const path = Math.abs(b.x) < HALF && Math.abs(b.y) < WIDE && Math.hypot(b.vx, b.vy) > 1 ? predict(b, 3, HALF, 1 / 20).filter(s => Math.abs(s.x) < HALF && Math.abs(s.y) < WIDE) : [];
    const when = p => {
      for (const s of path) if (s.z < 0.75 && Math.hypot(s.vx, s.vy) < 7 && dist(p, s) - 0.5 <= reach(s.t)) return s.t;
      const e = path[path.length - 1] || { t: 0, ...b };
      return e.t + dist(p, e) / RUN;
    };
    const near = can.map(p => [p, when(p)]).sort((u, v) => u[1] - v[1])[0];
    br.by = !free || !near ? null : when(t) < near[1] + NEARER / RUN ? t : near[0];
  }
  const by = br.by;
  if (free && by && dist(by, b) < 0.55 && Math.hypot(b.vx, b.vy) < 7 && b.z < R + 0.05) { br.state = by === t ? 'has' : clearOf(b, spot) ? 'round' : 'stop'; br.rest = false; }
  // The ball: at his feet to the spot (`has`, the taker) or round a goal first (`round`); stopped (`stop`) while he gets
  // behind it to pass, and struck (`kick`); rolling to the spot (`passed`) or loose; settling on the spot (`set`).
  if (br.state === 'has' || br.state === 'round') {
    // Taken round him with the sole as he turns with it (never through his feet), then rolled along at his feet.
    const cp = carryPoint(by), a0 = Math.atan2(b.y - by.y, b.x - by.x), turn = angDiff(Math.atan2(cp.y - by.y, cp.x - by.x), a0);
    if (Math.abs(turn) > 0.5) {
      // (eased out from under him, or in from too far, never jumped there), never through a goal's netting: out of a net
      // only through its mouth.
      const a = a0 + clamp(turn, -9 * dt, 9 * dt), d = dist(b, by), r = d + clamp(clamp(d, 0.4, 0.55) - d, -3 * dt, 3 * dt), x = by.x + Math.cos(a) * r, y = by.y + Math.sin(a) * r;
      Object.assign(b, { vx: (x - b.x) / dt, vy: (y - b.y) / dt, vz: 0, z: R, x, y, inNet: false });
      goalFrames(b, HALF);
    } else {
      b.vx = by.vx + (cp.x - b.x) * 9; b.vy = by.vy + (cp.y - b.y) * 9; b.vz = 0; b.z = R;
      // Let out of the net (never through a post).
      if (b.inNet) { b.inNet = false; b.x += b.vx * dt; b.y += b.vy * dt; goalPosts(b, HALF); } else stepBall(b, dt, HALF);
    }
  } else if (br.state === 'set') {
    const k = Math.min(1, dt * 10);
    Object.assign(b, { x: b.x + (spot.x - b.x) * k, y: b.y + (spot.y - b.y) * k, z: R, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 });
    if (Math.hypot(b.x - spot.x, b.y - spot.y) < 0.003) { Object.assign(b, spot); m.bring = null; return; }
  } else {
    // Stopped, it is kept still under his foot (never bouncing up again, to be struck off the grass).
    if (br.rest || br.state === 'stop' || br.state === 'kick') { const k = Math.max(0, 1 - dt * 10); b.vx *= k; b.vy *= k; if (b.z < R + 0.05) b.vz = Math.min(b.vz, 0); }
    for (const e of stepDead(b, dt, HALF, WIDE, spot)) ev.push({ kind: e });
    // Off any body, whoever goes for it too (one dropping on him is stopped against him, never through him).
    for (const p of m.players) if ((p !== by || br.state === 'loose') && hitBody(b, p) && br.state === 'passed') br.state = 'loose';
    offBystanders(m, b);
  }
  if (br.state === 'passed') {
    // Stopped by the taker as it reaches the spot; one that stops short or goes astray he goes for himself.
    const d = Math.hypot(b.x - spot.x, b.y - spot.y), sp = Math.hypot(b.vx, b.vy), toward = b.vx * (spot.x - b.x) + b.vy * (spot.y - b.y);
    if (d < TRAP || (d < 1 && toward <= 0 && sp < 3)) br.state = 'set';
    else if (sp < 0.1) { br.state = 'loose'; br.by = t; }
  }
  // Carried clear, it is stopped to be passed; rolled back against the boards, carried out again (or gone for afresh).
  if (br.state === 'round' && !clearOf(b, spot)) br.state = 'stop';
  else if (br.state === 'stop' && clearOf(b, spot)) br.state = dist(by, b) < 0.55 ? 'round' : 'loose';
  if (br.state === 'has' && Math.hypot(b.x - spot.x, b.y - spot.y) < 0.2 && Math.hypot(by.vx, by.vy) < 1) br.state = 'set';
  const ux = spot.x - b.x, uy = spot.y - b.y, u = Math.hypot(ux, uy) || 1, behind = { x: b.x - (ux / u) * 0.45, y: b.y - (uy / u) * 0.45 };
  for (const p of new Set([by, t])) {
    if (!p) continue;
    p.want = JOG;
    let face = null;
    if (p === by && br.state === 'loose') {
      // To the ball (where it is going, when it is quick); to the spot to wait while the crowd has it. A step short of
      // where one up in the air comes down (one he has stopped too), never under it.
      const ahead = Math.min(0.6, dist(p, b) / RUN);
      let at = b.crowd || !reachable(b, HALF, WIDE) ? spot : br.rest ? b : { x: b.x + b.vx * ahead, y: b.y + b.vy * ahead };
      if (at !== spot && (br.rest || b.z > 0.5)) {
        const e = dist(p, at), ux = e > 1e-6 ? (p.x - at.x) / e : -Math.cos(p.face), uy = e > 1e-6 ? (p.y - at.y) / e : -Math.sin(p.face);
        at = { x: at.x + ux * 0.45, y: at.y + uy * 0.45 };
      }
      headFor(p, at); p.want = dist(p, at) > 1.5 ? RUN : JOG;
    } else if (p === by && (br.state === 'has' || br.state === 'round')) {
      // With it to the spot, stopping with the ball there (by way of the corner of a goal in the way, or out from the
      // boards first), facing where he takes it.
      const w = roundGoal(p, spot) || (br.state === 'round' && clearOf(b, spot)), to = w || spot, d = dist(p, to) || 1;
      if (w) { p.tx = w.x; p.ty = w.y; } else { p.tx = to.x - ((to.x - p.x) / d) * 0.48; p.ty = to.y - ((to.y - p.y) / d) * 0.48; }
      offLimit(p); p.want = CARRY; face = Math.atan2(to.y - p.y, to.x - p.x);
    } else if (p === by && br.state === 'stop') {
      const w = roundBall(p, b, behind); p.tx = w.x; p.ty = w.y; offLimit(p);
      if (dist(p, behind) < 0.3) face = Math.atan2(uy, ux);
    } else if (p === by && br.state !== 'set') {
      p.tx = p.x; p.ty = p.y; p.want = 0; face = Math.atan2(uy, ux);
    } else if (p === t) {
      // The taker waits facing it on the far side of the spot from the ball, his foot where it is to stop.
      if (u > 0.3) { p.tx = spot.x + (ux / u) * 0.42; p.ty = spot.y + (uy / u) * 0.42; } else { p.tx = p.x; p.ty = p.y; }
      offLimit(p);
    } else { p.tx = p.x; p.ty = p.y; p.want = 0; }
    // Still down from a foul, he gets up where he is first.
    if (p.down) { p.down = Math.max(0, p.down - dt); p.tx = p.x; p.ty = p.y; p.want = 0; }
    walk(p, dt, m);
    p.x += p.vx * dt; p.y += p.vy * dt;
    const sp = Math.hypot(p.vx, p.vy);
    face ??= sp > 0.6 ? Math.atan2(p.vy, p.vx) : Math.atan2(b.y - p.y, b.x - p.x);
    // (Not while he makes a move standing or falls: he turns once it is over.)
    if (!(p.act && (STAND.has(p.act.kind) || p.act.kind === 'fall'))) p.face += clamp(angDiff(face, p.face), -8 * dt, 8 * dt);
    if (p.act) {
      const before = p.act.t;
      p.act.t += dt;
      // The pass struck as the foot gets to the ball, firmer from further, to roll up to the spot.
      if (p === by && br.state === 'kick' && p.act.kind === 'pass' && before < p.act.at && p.act.t >= p.act.at) {
        const v = passSpeed(u, Math.min(4, 2 + u * 0.15));
        Object.assign(b, { vx: (ux / u) * v, vy: (uy / u) * v, vz: 0, z: R });
        br.state = 'passed';
      }
      if (p.act.t > p.act.dur) p.act = null;
    }
  }
  // Behind it, turned to the spot, the ball on the grass: the pass.
  if (br.state === 'stop' && dist(by, behind) < 0.3 && b.z < R + 0.02 && Math.abs(angDiff(Math.atan2(uy, ux), by.face)) < 0.25 && Math.hypot(by.vx, by.vy) < 0.8 && !by.act) { start(by, 'pass'); br.state = 'kick'; }
}

// Where everyone waits at a set piece. Penalty: the keeper on his line, the rest outside the area behind the spot. Free
// kick: the other side 5 m from the ball, those near it in a wall between it and their goal. Otherwise 4 m back.
function setPlace(m, s, p, d) {
  const b = { x: s.x ?? m.ball.x, y: s.y ?? m.ball.y }, pen = s.kind === 'penalty';
  if (p.role === 'keeper') {
    if (pen && p === m.pen.keeper) { const g = guards(p); p.tx = g - Math.sign(g) * 0.35; p.ty = 0; }
    else if (m.so) soWait(m, p);
    else { const k = keeperSpot(m, p, b); p.tx = k.x; p.ty = k.y; }
    p.want = 3;
    return;
  }
  p.want = JOG;
  if (m.so) { lineUp(m, p); return; }
  if (pen) {
    // Out of the lane behind the spot, where the taker's view is.
    const y = clamp(p.hy, -7, 7) * (p.team === s.team ? 0.9 : 0.7);
    p.tx = b.x - d * (4.5 + (p.id % 5) * 0.4); p.ty = Math.abs(y) < LANE + 0.3 ? (Math.sign(y) || (p.id % 2 ? 1 : -1)) * (LANE + 0.3 + (p.id % 3) * 0.7) : y;
    return;
  }
  const at = s.team === p.team ? 1 : -1;
  p.tx = clamp(p.hx + b.x * 0.5 + at * d * 2, -HALF + 2, HALF - 2); p.ty = p.hy * 0.8;
  const back = s.kind === 'freekick' ? 5 : 4;
  if (p.team === s.team || Math.hypot(p.tx - b.x, p.ty - b.y) >= back) return;
  if (s.kind === 'freekick') {
    const gx = ownGoal(p.team), ux = gx - b.x, uy = -b.y, u = Math.hypot(ux, uy) || 1, side = p.id % 2 ? 0.35 : -0.35;
    p.tx = clamp(b.x + (ux / u) * back - (uy / u) * side, -HALF + 0.6, HALF - 0.6); p.ty = clamp(b.y + (uy / u) * back + (ux / u) * side, -WIDE + 0.6, WIDE - 0.6);
  } else p.tx = b.x - d * 4;
}

const RUN_UP = 2.2, LANE = 2.7;
// Where a person may aim a penalty: inside the posts and under the bar by a ball's width and a little; how long shoot is
// held for full power; the pace at none and at full.
const AIM_Y = GOAL_W / 2 - 0.22, AIM_LOW = 0.2, AIM_HIGH = GOAL_H - 0.18, CHARGE = 0.9, PACE = [12, 20];
// How long the view behind the taker takes to come up (the camera's glide down to it) before the penalty is live.
export const VIEW_UP = 0.6;
// How long a penalty's view stays on the ball once it is dead (in, held or gone out), so it is seen.
export const PEN_HOLD = 2;
// A penalty given and not yet taken: the half runs on until it is (the laws add the time it takes).
export const penaltyDue = m => m.phase === 'pen' || (m.phase === 'set' && m.set?.kind === 'penalty') || (m.phase === 'stop' && m.next?.kind === 'penalty');
// Facing: a diving keeper out of his goal; anyone moving where he goes; anyone standing the ball. Not while he makes a
// move standing (a cheer, a fist, his hands on his head): he turns once it is over, never round on a planted foot.
function look(p, b, dt) {
  if (p.act?.kind === 'dive') { p.face = keeperFaces(p) > 0 ? 0 : Math.PI; return; }
  if (p.act && STAND.has(p.act.kind)) return;
  const sp = Math.hypot(p.vx, p.vy);
  p.face += clamp(angDiff(sp > 0.8 ? Math.atan2(p.vy, p.vx) : Math.atan2(b.y - p.y, b.x - p.x), p.face), -(sp > 0.8 ? 8 : 5) * dt, (sp > 0.8 ? 8 : 5) * dt);
}
// Toward where he wants to be at his pace, easing in and out, as players take up a set piece; stopped quickly for a
// move made standing. In a shootout he steps round anyone in his way (wayRound).
function walk(p, dt, m) {
  if (p.act && STAND.has(p.act.kind)) { const k = Math.max(0, 1 - dt * 14); p.vx *= k; p.vy *= k; return; }
  const dx = p.tx - p.x, dy = p.ty - p.y, dd = Math.hypot(dx, dy), v = Math.min(p.want, dd * 2.5);
  if (dd > 0.02) {
    const [ux, uy] = m?.so ? wayRound(m, p, dx / dd, dy / dd, dd) : [dx / dd, dy / dd];
    p.vx += (ux * v - p.vx) * Math.min(1, dt * 6); p.vy += (uy * v - p.vy) * Math.min(1, dt * 6);
  } else { p.vx *= 0.9; p.vy *= 0.9; }
}
// Which way he goes along `u` to his place `dd` off: round the nearest body in his way (ahead of him, within AROUND (m)
// of touching, his place past him and clear of it), on the side away from it, to his own right when they meet head on
// (both then going their own right, they pass).
const AROUND = 0.3;
function wayRound(m, p, ux, uy, dd) {
  let near = null, nd = Infinity;
  for (const q of m.players) {
    if (q === p) continue;
    const rx = q.x - p.x, ry = q.y - p.y, d = Math.hypot(rx, ry), ahead = rx * ux + ry * uy, min = minApart(p, q);
    if (ahead <= 0 || ahead >= dd || d > min + AROUND || d >= nd || Math.abs(ry * ux - rx * uy) >= min) continue;
    if (Math.hypot(p.tx - q.x, p.ty - q.y) < min) continue;
    near = q; nd = d;
  }
  if (!near) return [ux, uy];
  const rx = near.x - p.x, ry = near.y - p.y, r = nd || 1, s = ry * ux - rx * uy < -0.05 ? 1 : -1;
  return [-s * ry / r, s * rx / r];
}
function stepSet(m, rand, control, ev) {
  const dt = DT, s = m.set, b = m.ball, t = s.taker, pen = m.pen, d = pen ? Math.sign(pen.goal) : dirOf(s.team), you = control?.player || null;
  const a = Math.atan2(-b.y * 0.8, d * 6 + (s.kind === 'corner' ? -Math.sign(b.x) * 6 : 0));
  s.age += dt;
  // The taker comes round behind the ball (for a penalty, a run-up back from it, then in to strike it); the rest take
  // their places and wait. A person in goal for a penalty moves along his line, and may dive.
  const back = pen ? RUN_UP : 0.6, bx = b.x - Math.cos(a) * back, by = b.y - Math.sin(a) * back;
  if (m.bring) bringBall(m, dt, ev);
  for (const p of m.players) {
    if (bringing(m, p)) continue;
    p.down = Math.max(0, p.down - dt);
    if (p === t && pen?.go) { p.tx = b.x - Math.cos(a) * 0.45; p.ty = b.y - Math.sin(a) * 0.45; p.want = 5; }
    else if (p === t) { const w = roundBall(p, b, { x: bx, y: by }); p.tx = w.x; p.ty = w.y; p.want = JOG; }
    else if (pen && p === you && p === pen.keeper) {
      // To the middle of my line first (in a shootout from by the area), then along it as I steer, at a step.
      const g = guards(p); p.tx = g - Math.sign(g) * 0.35; p.want = pen.inGoal ? 1.4 : KEEP_RUN;
      if (!pen.inGoal && Math.hypot(p.x - p.tx, p.y) < 0.3) pen.inGoal = true;
      p.ty = pen.inGoal ? clamp(p.y + control.my * 2, -GOAL_W / 2 + 0.4, GOAL_W / 2 - 0.4) : 0;
    }
    else {
      setPlace(m, s, p, d);
      // A ball out: play is dead, and those not bringing it ease back into shape, at a walk (a jog from far off).
      if (OUT.has(s.kind)) p.want = Math.min(p.want, Math.hypot(p.tx - p.x, p.ty - p.y) > 6 ? JOG : WALK);
    }
    // Still down, he gets up where he is, facing as he fell, before he goes anywhere.
    if (p.act?.kind === 'dive') { p.vx = 0; p.vy = p.act.side * diveSpeed(p.act); } else if (p.down) { p.vx *= 1 - 6 * dt; p.vy *= 1 - 6 * dt; } else walk(p, dt, m);
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (!p.down && p !== t) look(p, b, dt);
    else if (!p.down && Math.hypot(p.vx, p.vy) > 0.5) p.face += clamp(angDiff(Math.atan2(p.vy, p.vx), p.face), -8 * dt, 8 * dt);
    if (p.act) {
      const before = p.act.t;
      p.act.t += dt;
      // The penalty taker's foot meets the ball.
      if (pen && p === t && before < p.act.at && p.act.t >= p.act.at) penaltyKick(m, ev);
      if (p.act.t > p.act.dur) p.act = null;
    }
    if (p.act?.kind === 'dive') clearPosts(p);
  }
  separate(m);
  if (m.phase !== 'set' || m.bring) return ev;
  // The taker at his mark and the keeper in the middle of his line (the view behind the taker waits for both); the
  // penalty is live once that view is up, VIEW_UP later (the glide down to it over): only then do aim, power, a dive or the
  // run-up count.
  if (pen && Math.hypot(t.x - bx, t.y - by) < 0.4 && (pen.inGoal || Math.hypot(pen.keeper.x - (pen.goal - d * 0.35), pen.keeper.y) < 0.3)) pen.atMark = true;
  if (pen?.atMark && pen.upAt === null) pen.upAt = m.clock;
  if (pen) pen.live = pen.upAt !== null && m.clock - pen.upAt >= VIEW_UP;
  if (pen) {
    penaltyKeeper(m);
    if (pen.live && you === pen.keeper && control.save && !you.act && !you.down) saveDive(m, you, control, ev);
  }
  // A penalty waits for their keeper on his line (in a shootout the other keeper by the area too), everyone else out of
  // the area and back from the spot, and the officials in their places; a free kick for the other side's outfield
  // players to be back from the ball. Neither waits more than six seconds.
  const ready = p => {
    if (p === t) return true;
    if (s.kind === 'penalty') return p.role === 'keeper' ? Math.hypot(p.x - p.tx, p.y - p.ty) < (p === pen.keeper ? 0.2 : m.so ? 0.6 : Infinity) : !inArea(p.x, p.y, pen.goal) && Math.hypot(p.x - b.x, p.y - b.y) > 3.5;
    return s.kind !== 'freekick' || p.team === s.team || p.role === 'keeper' || Math.hypot(p.x - b.x, p.y - b.y) > 4.7;
  };
  const placed = s.kind !== 'penalty' || m.officials.every(o => Math.hypot(o.x - o.tx, o.y - o.ty) < 0.5);
  const clear = !m.toShow.length && (s.age > 6 || (placed && m.players.every(ready))), inPlace = Math.hypot(t.x - bx, t.y - by) < 0.25 && clear;
  if (pen) {
    // A person taking it aims on the goal mouth (across, and up toward the play), inside the frame, holds shoot for
    // power and lets go to set off once he is in place (a tap is the softest); a bot sets off a moment after. The shot
    // is struck as the foot gets to the ball.
    // Shoot held from before it went live is not his shot until he lets go.
    if (you === t && !pen.go && !pen.live) pen.stale = !!control.charge;
    else if (you === t && !pen.go) {
      if (pen.stale && !control.charge) pen.stale = false;
      pen.aim.y = clamp(pen.aim.y + control.my * 2.6 * dt, -AIM_Y, AIM_Y);
      pen.aim.z = clamp(pen.aim.z + control.mx * d * 1.8 * dt, AIM_LOW, AIM_HIGH);
      if (!pen.stale && control.charge) { pen.ask = true; pen.power = Math.min(1, pen.power + dt / CHARGE); } else if (!pen.stale && control.shoot) pen.ask = true;
    }
    if (!pen.go && inPlace) { t.face += clamp(angDiff(a, t.face), -8 * dt, 8 * dt); if (pen.live && (you === t ? pen.ask && !control.charge : (s.wait -= dt) <= 0)) pen.go = true; }
    if (pen.go && !t.act && Math.hypot(t.x - b.x + Math.cos(a) * 0.45, t.y - b.y + Math.sin(a) * 0.45) <= Math.max(0.25, Math.hypot(t.vx, t.vy) * ACTS.shoot.at)) { start(t, 'shoot'); penaltyAim(m, rand, you); }
    return ev;
  }
  if (inPlace) {
    t.face += clamp(angDiff(a, t.face), -8 * dt, 8 * dt);
    s.wait -= dt;
    if (s.wait <= 0) {
      m.phase = 'play'; m.owner = t; m.hands = false; m.last = t; m.set = null; t.think = 0;
      // An indirect free kick is passed; no offside straight from a kick-in, a goal kick or a corner.
      const dg = Math.abs(goalX(s.team) - b.x), shot = s.kind === 'freekick' && !s.indirect && dg < 13 && Math.abs(b.y) < 7;
      start(t, s.kind === 'corner' ? 'cross' : shot ? 'shoot' : 'pass', { ax: Math.cos(a), ay: Math.sin(a), restart: OUT.has(s.kind), set: true });
    }
  }
  return ev;
}

// The penalty's shot, decided as the taker's kick starts. A person's goes exactly where he aimed at the power he held;
// a bot picks a corner as Striker 22's taker does (rolling it the other way, mostly, from a keeper who has gone early).
// A bot keeper then reads it or guesses as Striker 22's keeper does, leaning toward where the person has put his
// penalties. Its numbers are for the full-size goal, so they are scaled to this one: `across` from the taker's point
// of view, right positive, and up.
function penaltyAim(m, rand, you) {
  const pen = m.pen, t = pen.taker, k = pen.keeper, d = Math.sign(pen.goal), w = GOAL_W / 2 / BIG_W, h = GOAL_H / BIG_H;
  let y, z, pace;
  if (you === t) {
    y = pen.aim.y; z = pen.aim.z; pace = PACE[0] + (PACE[1] - PACE[0]) * pen.power;
    m.penAims.push(-y * d / w);
  } else {
    const early = k.act?.kind === 'dive' ? { x: -k.act.side * d * 2 } : null, shot = botAim(rand, early);
    y = -shot.aim.x * d * w; z = shot.aim.y * h; pace = 17 + shot.power * 8;
  }
  pen.shot = { y, z, pace };
  if (k === you) return;
  const flight = Math.abs(pen.goal - m.ball.x) / pace, plan = keeperPlan({ x: -y * d / w, y: z / h, flight }, m.penAims, rand);
  pen.plan = { at: m.clock + ACTS.shoot.at + plan.start, y: -plan.x * d * w, z: plan.y * h, t: flight - plan.start, done: false };
}
// A penalty to `team`, its taker and the goal it is taken at (the shootout's, or the one they attack).
function newPen(m, team, taker, goal) {
  return { team, taker, keeper: m.players.find(p => p.team !== team && p.role === 'keeper'), goal, aim: { y: 0, z: GOAL_H / 2 }, power: 0, ask: false, go: false, inGoal: false,
    shot: null, plan: null, kickAt: null, t: 0, saved: false, result: null, end: null, restart: null, atMark: false, upAt: null, live: false, stale: false };
}
// The kick: from the spot, at the shot decided; then the ball until it is dead (stepPenalty).
function penaltyKick(m, ev) {
  const pen = m.pen, t = pen.taker, b = m.ball, gx = pen.goal;
  m.phase = 'pen'; m.set = null; m.owner = null; m.hands = false;
  touch(m, t, ev, { restart: true });
  Object.assign(b, launch(b, gx, pen.shot.y, pen.shot.z, Math.abs(gx - b.x) / pen.shot.pace, HALF));
  b.wx = 0; b.wy = 0; b.wz = 0;
  struck(m, t, false);
  m.shot = { team: pen.team, by: t, t: 0 }; m.pass = null; pen.kickAt = m.clock; t.cool = 0.3;
  if (m.so) m.so.state = 'flight';
  ev.push({ kind: 'shot', by: t });
}
// A bot keeper's guess, played when its moment comes: a dive to where he guessed, or up for it where he stands.
function penaltyKeeper(m) {
  const p = m.pen?.plan;
  if (!p || p.done || m.clock < p.at) return;
  p.done = true;
  const k = m.pen.keeper, dy = p.y - k.y;
  if (k.act || k.down) return;
  if (Math.abs(dy) < 0.6) k.ty = p.y; else diveAt(k, dy, p.z, Math.max(0.15, p.t));
}

// ---------- a penalty, from the kick to the dead ball ----------
// The same in a match and a shootout: the keeper goes his way (a bot's guess, or mine with save, before or after the
// kick), everyone else stands and watches, and the ball goes a centimetre at a time against the keepers until it is
// dead: in the net, held, out, stopped, or 2.5 s on; in a match a ball that comes back off the keeper, the frame or
// anyone is live at once. Then everyone reacts, and a shootout counts the kick; a match plays on from it (a goal, the
// keeper's ball, play, or the restart once the view has seen it go out).
function stepPenalty(m, rand, ev, control) {
  const dt = DT, pen = m.pen, b = m.ball, you = control?.player || null;
  pen.t += dt;
  penaltyKeeper(m);
  if (!pen.result && you === pen.keeper && control.save && !you.act && !you.down && !m.owner) saveDive(m, you, control, ev);
  const was = new Map(m.players.filter(k => k.role === 'keeper').map(k => [k, { x: k.x, y: k.y, t: k.act?.kind === 'dive' ? k.act.t : 0 }]));
  for (const p of m.players) {
    p.cool = Math.max(0, p.cool - dt); p.down = Math.max(0, p.down - dt);
    p.tx = p.x; p.ty = p.y; p.want = 0;
    if (p.act?.kind === 'dive') { p.vx = 0; p.vy = p.act.side * diveSpeed(p.act); } else walk(p, dt, m);
    p.x += p.vx * dt; p.y += p.vy * dt;
    look(p, b, dt);
    if (p.act) { p.act.t += dt; if (p.act.t > p.act.dur) p.act = null; }
    if (p.act?.kind === 'dive') clearPosts(p);
  }
  separate(m);
  // Gone out in a match: on out while the view stays on it, then the restart.
  if (pen.result) {
    for (const e of stepDead(b, dt, HALF, WIDE)) ev.push({ kind: e });
    offBystanders(m, b);
    if (m.clock - pen.end >= PEN_HOLD) setPiece(m, ...pen.restart, ev);
    return ev;
  }
  const before = Math.abs(b.x) < HALF + R, n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy, b.vz) * dt) / 0.01));
  for (let i = 1; i <= n; i++) {
    for (const e of stepBall(b, dt / n, HALF)) ev.push({ kind: e });
    if (keepersSave(m, was, i / n, rand, ev)) break;
  }
  if (!m.owner) {
    for (const p of m.players) if ((p !== pen.taker || pen.t > 0.3) && hitBody(b, p) && Math.hypot(b.vx, b.vy, b.vz) > 2 && !touch(m, p, ev, { deliberate: false })) return ev;
    offBystanders(m, b);
  }
  const pushed = ev.some(e => e.kind === 'save');
  if (pushed) pen.saved = true;
  let result = null;
  if (m.owner) result = 'saved';
  else if (before && Math.abs(b.x) >= HALF + R && Math.abs(b.y) < GOAL_W / 2 && b.z < GOAL_H) result = 'goal';
  else if (b.inNet && Math.abs(b.x) < HALF) b.inNet = false;
  else if (!m.so && (pushed || b.vx * Math.sign(pen.goal) < -0.5)) result = pushed ? 'saved' : 'missed';
  else if (Math.abs(b.x) > HALF + R || Math.abs(b.y) > WIDE || Math.hypot(b.vx, b.vy, b.vz) < 1 || pen.t > 2.5) result = pen.saved ? 'saved' : 'missed';
  if (!result) return ev;
  Object.assign(pen, { result, end: m.clock });
  m.shot = null;
  react(m, pen, result);
  if (m.so) {
    // Held, the keeper keeps it in his hands until he throws it out (stepShootout).
    m.so.st = recordKick(m.so.st, m.so.turn, result === 'goal' ? 'goal' : 'miss');
    ev.push({ kind: 'kick', team: pen.team, by: pen.taker, result });
    Object.assign(m.so, { state: 'after', wait: 2.4 }); m.phase = 'shootout';
  } else if (result === 'goal') {
    m.score[pen.team]++; Object.assign(m, { phase: 'goal', wait: GOAL_WAIT, kickoff: 1 - pen.team, adv: null, owner: null });
    ev.push({ kind: 'goal', team: pen.team, ...goalFacts(m, pen.team), by: pen.taker, penalty: true });
  } else if (!m.owner && isOut(b)) pen.restart = restartFor(m, b);
  else { m.phase = 'play'; if (!m.owner) m.pen = null; }
  return ev;
}
// Everyone's reaction to a kick, each in his own moment: the taker's and the keeper's own, and the others' (a third of
// them just watch): fists and applause on the side it went for, hands to the hips and the head on the other. In a match
// only a goal stops play, so only a goal has them.
const GLAD = ['fist', 'clap', 'cheer'], SORRY = ['hips', 'hands'];
function react(m, pen, result) {
  const scored = result === 'goal', t = pen.taker, k = pen.keeper, n = m.so ? m.so.st.kicks.length : m.score[0] + m.score[1];
  if (!m.so && !scored) return;
  cue(m, t, scored ? (t.num % 2 ? 'cheer' : 'fist') : 'hands', 0.15);
  // (A keeper holding a shootout's kick throws it out instead.)
  if (m.owner !== k) cue(m, k, scored ? 'hips' : 'fist', 0.3);
  for (const p of m.players) {
    if (p === t || p === k || (p.id + n) % 3 === 0) continue;
    const list = (p.team === pen.team) === scored ? GLAD : SORRY;
    cue(m, p, list[(p.id + n) % list.length], 0.25 + ((p.id * 37 + n * 11) % 9) * 0.1);
  }
}

// ---------- the shootout ----------
// Full time level: a shootout at the home end (the goal in front of BEHI FC's fans, the one the bots defend), as the
// referee picks an end for safety and the crowd. A coin says who kicks first; then five each in turn and sudden death a
// pair at a time (pure/striker.js's rules). Each side's players take theirs in turn, forwards first and the keeper last,
// round again if it goes on. The other keeper waits by the area on the goal line, everyone else in the centre circle.
const KICK_ORDER = [[22, 10, 5, 4, 1], [9, 11, 6, 3, 1]], SO_GOAL = HALF;
export function startShootout(m, rand) {
  const order = [0, 1].map(team => m.players.filter(p => p.team === team).sort((a, b) => KICK_ORDER[team].indexOf(a.num) - KICK_ORDER[team].indexOf(b.num)));
  m.so = { st: newShootout(), first: rand() < 0.5 ? 'you' : 'them', order, taken: [0, 0], goal: SO_GOAL, state: 'walk', wait: 3, turn: null, winner: null, hero: null };
  Object.assign(m, { phase: 'shootout', owner: null, hands: false, shot: null, pass: null, set: null, pen: null, adv: null, next: null, watch: null, call: null, bring: null });
  for (const p of m.players) { p.act = null; p.down = 0; p.cool = 0; p.plan = null; p.cue = null; }
  // The ball is brought to the spot as they gather, never put there.
  const { team, taker } = nextKick(m.so);
  bringTo(m, 'penalty', team, SO_GOAL - SPOT, 0, taker);
  if (m.officials[0].act?.kind !== 'card') start(m.officials[0], 'whistle');
}
// In a shootout a keeper not in the kick waits on the goal line by the area, the two side by side; everyone else in the
// centre circle, a row for each side.
function soWait(m, p) { const g = m.so.goal; p.tx = g - Math.sign(g) * 0.2; p.ty = GOAL_W / 2 + AREA + (p.team ? 1.3 : 0); }
function lineUp(m, p) {
  const mates = m.players.filter(q => q.team === p.team && q.role !== 'keeper'), i = Math.max(0, mates.indexOf(p));
  p.tx = (p.team ? 1 : -1) * 1.1; p.ty = (i - (mates.length - 1) / 2) * 1.4; p.want = JOG;
}
// The end, FINALE seconds of it: the winners run to their hero (their keeper when the last kick was the losers', or the
// winners' last taker) and celebrate round him, each to his own place in the ring, at his own pace and moment, and his
// own run of moves (the hero too). The losers stay in ones and twos: one down on his knees where he stands, one with his
// hands on his head, two walking off together away from that end, their keeper down by his goal or bent double.
const FINALE = 10, GLADDER = ['cheer', 'fist', 'wave', 'clap'];
function finale(m, last) {
  const so = m.so, won = m.players.filter(p => p.team === so.winner), lost = m.players.filter(p => p.team !== so.winner);
  const hero = last && last.team === so.winner ? last.taker : won.find(p => p.role === 'keeper') || won[0];
  so.hero = hero;
  const ring = won.filter(p => p !== hero), home = Math.atan2(-hero.y, -hero.x);
  hero.plan = { x: hero.x, y: hero.y, want: 0, moves: hero.role === 'keeper' ? ['fist', 'cheer', 'wave'] : ['cheer', 'fist', 'wave'], next: m.clock + 0.2, i: 0 };
  ring.forEach((p, i) => {
    const a = home + (i - (ring.length - 1) / 2) * 1.1, r = 1.5 + (i % 2) * 0.35;
    p.plan = { x: clamp(hero.x + Math.cos(a) * r, -HALF + 0.6, HALF - 0.6), y: clamp(hero.y + Math.sin(a) * r, -WIDE + 0.6, WIDE - 0.6), want: 5.6 + (p.id % 3) * 0.4, go: m.clock + 0.15 + i * 0.3,
      moves: GLADDER.slice(i % 4).concat(GLADDER.slice(0, i % 4)), next: 0, i: 0 };
  });
  // Two of those in the circle walk off side by side, away from the shootout's end; the others stay where they are.
  const out = lost.filter(p => p.role !== 'keeper').sort((u, v) => Math.abs(u.x) - Math.abs(v.x)), keeper = lost.find(p => p.role === 'keeper');
  const two = out.slice(1, 3), mid = two.length === 2 && { x: (two[0].x + two[1].x) / 2 - Math.sign(so.goal) * 5, y: (two[0].y + two[1].y) / 2 };
  out.forEach((p, k) => {
    const i = k === 0 ? 0 : k > 2 ? 1 : k + 1;
    p.plan = mid && i >= 2
      ? { x: clamp(mid.x, -HALF + 1, HALF - 1), y: clamp(mid.y, -WIDE + 1.6, WIDE - 1.6) + (i === 2 ? -0.55 : 0.55), want: 1.4, go: m.clock + 1.1, moves: ['hips'], next: 0, i: 0 }
      : { x: p.x, y: p.y, want: 0, moves: [i % 2 ? 'hands' : 'kneel', i % 2 ? 'hips' : 'hands'], next: m.clock + 0.5 + i * 0.7, i: 0 };
  });
  if (keeper) keeper.plan = { x: keeper.x, y: keeper.y, want: 0, moves: [keeper.x > HALF - 3 ? 'kneel' : 'dejected'], next: m.clock + 0.9, i: 0 };
}
// One player through the end: to his place once his moment comes, then his moves, one after another with a breath
// between.
function celebrate(m, p) {
  const c = p.plan;
  if (!c) { p.tx = p.x; p.ty = p.y; p.want = 0; return; }
  const going = c.go === undefined || m.clock >= c.go;
  p.tx = going ? c.x : p.x; p.ty = going ? c.y : p.y; p.want = c.want;
  if (Math.hypot(p.x - c.x, p.y - c.y) > 0.35 || Math.hypot(p.vx, p.vy) > 0.3 || p.act || p.down) return;
  // A breath on getting there, his own length.
  if (!c.there) { c.there = true; c.next = Math.max(c.next, m.clock + 0.1 + (p.id % 5) * 0.13); }
  if (m.clock < c.next || c.i >= c.moves.length * 2) return;
  start(p, c.moves[c.i++ % c.moves.length]);
  c.next = m.clock + ACTS[p.act.kind].dur + 0.25 + (p.id % 4) * 0.15;
}

// The next kick's side and taker: each side's players in turn, round again if it goes on.
function nextKick(so) {
  const turn = nextTurn(so.st, so.first), team = turn === 'you' ? 0 : 1;
  return { turn, team, taker: so.order[team][so.taken[team] % so.order[team].length] };
}
// The next kick: its side's taker to the spot, the other side's keeper into the shootout's goal, and the ball brought to
// the spot (picked out of the net, fetched, or thrown out by the keeper who held it), never put there (stepShootout
// starts that as they react).
function shootoutKick(m) {
  const so = m.so, { turn, team, taker } = nextKick(so);
  so.taken[team]++;
  for (const k of m.players) if (k.role === 'keeper') k.guard = k.team !== team ? so.goal : undefined;
  bringTo(m, 'penalty', team, so.goal - Math.sign(so.goal) * SPOT, 0, taker);
  Object.assign(m, { phase: 'set', set: { kind: 'penalty', team, taker, wait: 1, age: 0 }, pen: newPen(m, team, taker, so.goal), owner: null, hands: false, shot: null });
  Object.assign(so, { state: 'kick', turn });
}
// The shootout between kicks (each kick is a penalty: stepSet, then stepPenalty): everyone back to his place at a walk
// once his reaction is over, the ball rolling on off any body, or held by the keeper who caught it until he is up and
// throws it out. Then the next kick, and at the end the winners celebrating, the losers down, until the whistle.
const WALK = 1.6, FETCH = 1.2;
function stepShootout(m, ev) {
  const dt = DT, so = m.so, b = m.ball, first = so.state === 'walk' && !m.bring && nextKick(so).taker;
  // The next kick's ball is fetched once the reactions are under way (thrown out first if held), unless that was the
  // last kick.
  if (so.state === 'after' && !m.bring && !m.owner && m.clock - m.pen.end > FETCH && !outcome(so.st)) {
    const { team, taker } = nextKick(so);
    bringTo(m, 'penalty', team, so.goal - Math.sign(so.goal) * SPOT, 0, taker);
  }
  for (const p of m.players) {
    p.cool = Math.max(0, p.cool - dt); p.down = Math.max(0, p.down - dt);
    cued(m, p);
    if (bringing(m, p)) continue;
    if (so.state === 'done') celebrate(m, p);
    // The first kick's taker waits where he is once its ball is on the spot; a keeper holding the ball stands to throw.
    else if (p === first || p === m.owner) { p.tx = p.x; p.ty = p.y; }
    else if (p.role === 'keeper') soWait(m, p); else lineUp(m, p);
    if (so.state !== 'done') p.want = so.state === 'walk' ? (p.role === 'keeper' ? RUN : JOG) : WALK;
    if (p.act?.kind === 'dive') { p.vx = 0; p.vy = p.act.side * diveSpeed(p.act); } else walk(p, dt, m);
    p.x += p.vx * dt; p.y += p.vy * dt;
    look(p, b, dt);
    if (p.act) {
      const before = p.act.t;
      p.act.t += dt;
      if (p === m.owner && p.act.kind === 'throw' && before < p.act.at && p.act.t >= p.act.at) throwOut(m);
      if (p.act.t > p.act.dur) p.act = null;
    }
    if (p.act?.kind === 'dive') clearPosts(p);
    if (p === m.owner && !p.act && !p.down && m.clock - m.pen.end > 0.6) start(p, 'throw');
  }
  separate(m);
  if (m.bring) bringBall(m, dt, ev);
  else if (m.owner) inHands(m, dt);
  else {
    for (const e of stepDead(b, dt, HALF, WIDE)) ev.push({ kind: e });
    for (const p of m.players) hitBody(b, p);
    offBystanders(m, b);
  }
  // The first kick once everyone has gathered and its ball is on the spot (a few seconds at least, the keepers running
  // to that end).
  if (so.state === 'walk') {
    so.wait -= dt;
    if (so.wait <= 0 && !m.bring && (so.wait < -10 || m.players.every(p => p === first || Math.hypot(p.x - p.tx, p.y - p.ty) < 1))) shootoutKick(m);
    return ev;
  }
  if (so.state === 'after') {
    if ((so.wait -= dt) > 0 || m.owner) return ev;
    const end = outcome(so.st);
    if (!end) { shootoutKick(m); return ev; }
    so.winner = end === 'win' ? 0 : 1; so.state = 'done'; so.wait = FINALE;
    for (const k of m.players) k.guard = undefined;
    finale(m, m.pen); m.pen = null;
    ev.push({ kind: 'shootout', winner: so.winner });
    start(m.officials[0], 'whistle');
  }
  if (so.state === 'done' && (so.wait -= dt) <= 0) m.phase = 'over';
  return ev;
}
// Out of his hands to the spot, a soft throw to land short of it and roll on toward it.
function throwOut(m) {
  const b = m.ball, to = { x: m.so.goal - Math.sign(m.so.goal) * SPOT, y: 0 }, d = dist(b, to) || 1, land = Math.max(0, d - 2);
  Object.assign(m, { owner: null, hands: false, gathered: null });
  Object.assign(b, launch(b, b.x + ((to.x - b.x) / d) * land, b.y + ((to.y - b.y) / d) * land, R, 0.8, HALF));
}
