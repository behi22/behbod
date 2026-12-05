// The referee. A foul is judged from the bodies and the ball at the moment a foot or a slide goes in: whatever it meets
// first, the ball or a player's legs. Where it happened decides the kick (the area gives a penalty). Plain numbers.
import { R, GOAL_W } from './ball.js';

// The area: 6 m out from the goal line between the posts and 6 m round each post. The penalty spot is 6 m out.
export const AREA = 6;
export const SPOT = 6;
export function inArea(x, y, gx) {
  const out = Math.sign(gx) * (gx - x);
  return out >= 0 && Math.hypot(out, Math.max(0, Math.abs(y) - GOAL_W / 2)) <= AREA;
}

// A player's legs as a ring round where he stands; a tackler's foot and how far it reaches, and how far either side of
// where he faces it can go for the ball; a slide's legs, from the hips to the boot, and how wide they sweep.
export const LEGS = 0.22, FOOT = 0.07, POKE = 1.05;
const POKE_ARC = 1.3, SLIDE_LEN = 0.85, SLIDE_W = 0.16;

// How far along a path from `a` (unit direction `u`) a ring of radius `r` round `c` is first met, or null if never.
function meets(ax, ay, ux, uy, cx, cy, r) {
  const wx = cx - ax, wy = cy - ay, along = wx * ux + wy * uy, side2 = wx * wx + wy * wy - along * along;
  if (side2 > r * r) return null;
  const half = Math.sqrt(r * r - side2);
  return along + half < 0 ? null : Math.max(0, along - half);
}

// The first opponent's legs along a path, and how far along.
function firstLegs(t, players, ux, uy, r) {
  let on = null, at = Infinity;
  for (const q of players) {
    if (q.team === t.team) continue;
    const s = meets(t.x, t.y, ux, uy, q.x, q.y, LEGS + r);
    if (s !== null && s < at) { at = s; on = q; }
  }
  return { on, at };
}

// A standing tackle at its contact. The foot goes for the ball when it is low and in front of him, else straight
// ahead, as far as it reaches. Clean when it meets the ball before anyone's legs, a foul when it meets legs first,
// otherwise a miss. `ux, uy`: the way the foot went.
export function judgeTackle(t, players, ball) {
  const bx = ball.x - t.x, by = ball.y - t.y, bd = Math.hypot(bx, by), fx = Math.cos(t.face), fy = Math.sin(t.face);
  const aimed = ball.z < 0.5 && bd > 1e-6 && (bx * fx + by * fy) / bd >= Math.cos(POKE_ARC);
  const ux = aimed ? bx / bd : fx, uy = aimed ? by / bd : fy, toBall = aimed ? Math.max(0, bd - FOOT - R) : Infinity;
  const legs = firstLegs(t, players, ux, uy, FOOT);
  if (toBall <= POKE && toBall <= legs.at) return { call: 'clean', ux, uy, spare: legs.at - toBall };
  if (legs.on && legs.at <= Math.min(POKE, toBall)) return { call: 'foul', on: legs.on, ux, uy };
  return { call: 'miss', ux, uy };
}

// A slide this moment: its legs reach from the hips to the boot along the way he slides. Clean when they meet the ball
// first, a foul when they meet a player's legs first (the one nearer the hips was met earlier), null when neither.
export function judgeSlide(p, players, ball) {
  const ux = Math.cos(p.face), uy = Math.sin(p.face);
  const toBall = ball.z < 0.5 ? meets(p.x, p.y, ux, uy, ball.x, ball.y, SLIDE_W + R) : null;
  const legs = firstLegs(p, players, ux, uy, SLIDE_W);
  const ball1 = toBall !== null && toBall <= SLIDE_LEN ? toBall : Infinity, legs1 = legs.at <= SLIDE_LEN ? legs.at : Infinity;
  if (ball1 === Infinity && legs1 === Infinity) return null;
  return ball1 <= legs1 ? { call: 'clean' } : { call: 'foul', on: legs.on };
}

// Offside, judged when a teammate plays or touches the ball: in the other side's half and nearer their goal line than
// both the ball and their second-last player (the keeper counts). Depths run toward the goal attacked (team 0 attacks
// +x). Level is onside, and within 10 cm counts as level.
export const LEVEL = 0.1;
export function offsideLine(players, team, ballX) {
  const d = team ? -1 : 1, deep = players.filter(q => q.team !== team).map(q => q.x * d).sort((a, b) => b - a);
  return Math.max(0, ballX * d, deep[1] ?? -Infinity);
}
export function offsideAt(players, team, ball, by) {
  const d = team ? -1 : 1, line = offsideLine(players, team, ball.x);
  return players.filter(q => q.team === team && q !== by && q.x * d > line + LEVEL).map(q => q.id);
}
// The offside watch through a touch by `p` (`watch`: { team, ids, line, was } from his side's last play, or null). One
// of the ids touching it is offside. The other side playing it on purpose ends the watch (a deflection or a save does
// not). Any other touch starts a new watch for the toucher's side from where everyone is now; a restart (a kick-in, a
// goal kick, a corner) starts none.
export function offsideTouch(watch, p, players, ball, { deliberate = true, restart = false } = {}) {
  if (watch && watch.team === p.team && watch.ids.includes(p.id)) return { call: true, watch };
  if (watch && watch.team !== p.team && !deliberate) return { call: false, watch };
  if (restart) return { call: false, watch: null };
  const d = p.team ? -1 : 1, ids = offsideAt(players, p.team, ball, p);
  return { call: false, watch: { team: p.team, ids, line: offsideLine(players, p.team, ball.x), was: Object.fromEntries(players.filter(q => ids.includes(q.id)).map(q => [q.id, q.x * d])) } };
}

// How bad a foul was, from where the tackler came and how fast. Reckless, a yellow: from behind (the fouled player's back
// to him) at 2.5 m/s or more, a slide at 4 m/s or more, or anything at 5 m/s or more. Serious foul play, a red: a slide
// from behind at 5 m/s or more. A clumsy one is no card.
export function cardFor(by, on, slide) {
  const behind = Math.cos(Math.atan2(by.y - on.y, by.x - on.x) - on.face) < -0.34, pace = Math.hypot(by.vx, by.vy);
  if (slide && behind && pace >= 5) return 'red';
  return (behind && pace >= 2.5) || (slide && pace >= 4) || pace >= 5 ? 'yellow' : null;
}
// A card into the book (`booked`: player id to true for a yellow already shown): a second yellow is a red.
export function book(booked, id, card) {
  const second = card === 'yellow' && !!booked[id];
  if (card === 'yellow') booked[id] = true;
  return { card: second ? 'red' : card, second };
}

// Whether a tackle or a slide started now would be clean when it lands, everyone carrying on the way they move: how a
// bot decides whether to go in. A tackle wants its foot on the ball with `spare` metres before any legs, as the player
// on the ball may turn meanwhile. `carrier`: the one on the ball, whose ball keeps pace with him.
export function foresee(kind, p, players, ball, carrier, slideSpeed, spare = 0) {
  const at = (q, t) => ({ ...q, x: q.x + q.vx * t, y: q.y + q.vy * t });
  const ballAt = t => (carrier ? { x: ball.x + carrier.vx * t, y: ball.y + carrier.vy * t, z: ball.z } : { x: ball.x + ball.vx * t, y: ball.y + ball.vy * t, z: ball.z });
  if (kind === 'tackle') {
    const t = 0.2, others = players.filter(q => q !== p).map(q => at(q, t));
    const j = judgeTackle(at(p, t * 0.45), others, ballAt(t));
    return j.call === 'clean' && j.spare >= spare;
  }
  const ux = Math.cos(p.face), uy = Math.sin(p.face);
  for (let t = 0, s = 0; t <= 0.7; t += 0.05) {
    s += slideSpeed(t) * 0.05;
    const j = judgeSlide({ ...p, x: p.x + ux * s, y: p.y + uy * s }, players.filter(q => q !== p).map(q => at(q, t)), ballAt(t));
    if (j) return j.call === 'clean';
  }
  return false;
}
