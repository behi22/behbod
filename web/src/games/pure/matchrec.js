// Saves on film, for the save of the week in 3D: the match is written down thirty times a second (every player's
// place, facing and move, and the ball), and when BEHI FC's keeper saves a shot the seconds round it are kept as a
// clip, with points for how hard it was. Plain numbers only, so a clip packs into storage and plays back anywhere.
// The week runs Monday to Sunday by the calendar in Vancouver (an ISO week, "2026-W47"); the house's save of the week
// comes from a match it plays for that week, and a visitor's own save as keeper takes its place once it is better.
import { newMatch, stepMatch, DT, HALF, WIDE, DIVE_LIFTS } from './football.js';

export const HZ = 30, BEFORE = 2.6, AFTER = 1.4, KEY = 'loft.save';
export const KINDS = ['', 'pass', 'cross', 'shoot', 'header', 'tackle', 'slide', 'dive', 'throw', 'punt', 'fall', 'booked', 'protest', 'cheer', 'fist', 'clap', 'hips', 'hands'];
const r3 = v => Math.round(v * 1000) / 1000 || 0;

// ---------- the week ----------
// A calendar date's ISO week: weeks start on Monday, and week 1 holds the year's first Thursday.
export function isoWeek(y, m, d) {
  const day = 86400000, t = Date.UTC(y, m - 1, d), dow = (new Date(t).getUTCDay() + 6) % 7;
  const thursday = t + (3 - dow) * day, year = new Date(thursday).getUTCFullYear();
  return { year, week: 1 + Math.floor((thursday - Date.UTC(year, 0, 1)) / (7 * day)) };
}
// A date format is slow to make, so each time zone's is made once.
const formats = new Map();
export function weekKey(date = new Date(), timeZone = 'America/Vancouver') {
  if (!formats.has(timeZone)) formats.set(timeZone, new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }));
  const parts = formats.get(timeZone).formatToParts(date);
  const get = type => +parts.find(p => p.type === type).value;
  const { year, week } = isoWeek(get('year'), get('month'), get('day'));
  return `${year}-W${String(week).padStart(2, '0')}`;
}

// ---------- filming saves ----------
// One frame: [ball x, y, z, q0..q3], then per player [x, y, face, vx, vy, move, move time, dive side, dive lift].
function snapshot(m) {
  const b = m.ball;
  return {
    b: [r3(b.x), r3(b.y), r3(b.z), ...b.q.map(r3)],
    p: m.squad.map(p => [r3(p.x), r3(p.y), r3(p.face), r3(p.vx), r3(p.vy), p.act ? KINDS.indexOf(p.act.kind) : 0, p.act ? r3(p.act.t) : 0, p.act?.side || 0, p.act?.lift || 0]),
  };
}

// Points for a save: two for each metre the keeper went from where it stood when the shot was struck, one and a half
// for a dive, up to one for a shot from close in, and one for a ball held rather than pushed away.
export function savePoints({ moved, dived, distance, held }) {
  return Math.round((2 * moved + (dived ? 1.5 : 0) + Math.max(0, Math.min(1, (14 - distance) / 8)) + (held ? 1 : 0)) * 10) / 10;
}

// Films a match step by step: each save BEHI FC's keeper makes becomes a clip of the 2.6 seconds before it and the 1.4
// after. `length`: the match's seconds, for the minute (0 to 90) each save came in, on `clock(m)`: the seconds gone
// as the match's clock shows them (match3d's stands still while they walk back after a goal, the match played on).
export function makeRecorder({ keeperTeam = 0, length = 360, clock = m => m.clock } = {}) {
  const ring = [], keep = Math.ceil((BEFORE + AFTER) * HZ) + 4, waiting = [], clips = [];
  let acc = 0, frame = 0, shot = null;
  const cut = w => {
    let frames = ring.slice(-Math.round((BEFORE + AFTER) * HZ)), at = Math.max(0, Math.min(frames.length - 1, frames.length - 1 - (frame - 1 - w.at)));
    // Never across a ball or players put in place for a restart: the clip ends before one after the save, starts after one before it.
    const end = frames.findIndex((f, i) => i > at && jumped(frames[i - 1], f));
    if (end > 0) frames = frames.slice(0, end);
    for (let i = at; i > 0; i--) if (jumped(frames[i - 1], frames[i])) { frames = frames.slice(i); at -= i; break; }
    clips.push({ frames, saveAt: at, points: savePoints(w.info), ...w.info });
  };
  return {
    clips,
    // After each step of the match, with that step's events.
    step(m, evs) {
      for (const e of evs) {
        const k = m.players.find(p => p.team === keeperTeam && p.role === 'keeper');
        if (e.kind === 'shot' && e.by.team !== keeperTeam) shot = { kx: k.x, ky: k.y, distance: Math.hypot(m.ball.x - k.x, m.ball.y - k.y) };
        if (e.kind === 'save' && e.by.team === keeperTeam && shot) {
          const minute = Math.min(90, Math.floor((clock(m) / length) * 90));
          waiting.push({ until: frame + Math.round(AFTER * HZ), at: frame, info: { moved: Math.hypot(k.x - shot.kx, k.y - shot.ky), dived: k.act?.kind === 'dive', distance: shot.distance, held: !!e.held, minute } });
          shot = null;
        }
        if (e.kind === 'goal' || e.kind === 'kickoff') shot = null;
      }
      acc += DT;
      if (acc + 1e-9 < 1 / HZ) return;
      acc -= 1 / HZ;
      ring.push(snapshot(m)); frame++;
      if (ring.length > keep) ring.shift();
      while (waiting.length && frame >= waiting[0].until) cut(waiting.shift());
    },
    // A save still being filmed when the match ends is kept with what there is of the time after it.
    flush() { while (waiting.length) cut(waiting.shift()); },
  };
}

// ---------- a goal's replay ----------
// The match filmed for its last few seconds (every player, the ball and the two officials); at a goal the five seconds
// before it and the one after are kept, then shown three times: from the broadcast side from the move to just after it
// goes in, from behind the scorer from just before he struck it, and from behind the net from nearer still, the moment
// round the strike at a third of the speed. About twelve seconds in all.
export const GOAL_BEFORE = 5, GOAL_AFTER = 1, REPLAY_SLOW = 1 / 3;
// Put in place between two frames rather than moved there (a ball set for a restart, players for a kickoff): further
// than any kick or run goes in a frame.
const jumped = (a, b) => Math.hypot(a.b[0] - b.b[0], a.b[1] - b.b[1], a.b[2] - b.b[2]) > 1.5 || a.p.some((p, j) => Math.hypot(p[0] - b.p[j][0], p[1] - b.p[j][1]) > 1);
export function makeFilm() {
  const ring = [], keep = Math.ceil((GOAL_BEFORE + GOAL_AFTER) * HZ) + 4;
  // `cut`: the first frame after the last jump (or a ball caught in the crowd); `since`: the last one before the goal. A
  // clip never runs across one.
  let acc = 0, frame = 0, mark = null, cut = -Infinity, since = -Infinity;
  return {
    // After each step of the match.
    step(m) {
      acc += DT;
      if (acc + 1e-9 < 1 / HZ) return;
      acc -= 1 / HZ;
      const f = { ...snapshot(m), o: m.officials.map(o => [r3(o.x), r3(o.y), r3(o.face), r3(o.vx), r3(o.vy)]) };
      // A ball in a fan's hands is drawn there only live: a clip never runs across that either.
      if (m.ball.crowd || (ring.length && jumped(ring.at(-1), f))) cut = frame;
      ring.push(f);
      frame++;
      if (ring.length > keep) ring.shift();
    },
    // A goal now.
    goal() { mark = frame; since = cut; },
    // Once the second after it is filmed: its clip and the goal's frame in it (else null).
    take() {
      if (mark === null || frame - mark < GOAL_AFTER * HZ) return null;
      const first = frame - ring.length, from = Math.max(first, mark - GOAL_BEFORE * HZ, since), to = Math.min(frame, mark + GOAL_AFTER * HZ, cut > mark ? cut : Infinity);
      const clip = { frames: ring.slice(from - first, to - first), goalAt: mark - from };
      mark = null;
      return clip;
    },
  };
}
// The three passes over a clip of `n` frames with the goal at `goalAt` and the strike at `shotAt` (a third of a second
// before the goal when it is not known): { angle, from, to, slow: [from, to] played at REPLAY_SLOW, or null }.
export function replayPlan(n, goalAt, shotAt = null) {
  const shot = Math.min(goalAt, shotAt ?? goalAt - 10), end = Math.min(n - 1, goalAt + HZ / 2);
  return [
    { angle: 'broadcast', from: Math.max(0, goalAt - 4 * HZ), to: end, slow: null },
    { angle: 'scorer', from: Math.max(0, shot - 2 * HZ), to: end, slow: null },
    { angle: 'net', from: Math.max(0, shot - 1.2 * HZ), to: Math.min(n - 1, goalAt + HZ), slow: [Math.max(0, shot - 0.4 * HZ), shot + 0.4 * HZ] },
  ];
}

// ---------- the same match in every browser ----------
// Math.sin, cos, atan2 and hypot may differ in their last digit between browsers, and a match played for minutes grows
// that into a different match. While the house's match runs they are swapped for versions made of plain arithmetic and
// Math.sqrt, which every browser does alike, and put back straight after (nothing else runs in between).
const HALF_PI = Math.PI / 2, TAU = Math.PI * 2;
export function sinSame(x) {
  let r = x - Math.round(x / TAU) * TAU;
  if (r > HALF_PI) r = Math.PI - r; else if (r < -HALF_PI) r = -Math.PI - r;
  const q = r * r;
  return r * (1 + q * (-1 / 6 + q * (1 / 120 + q * (-1 / 5040 + q * (1 / 362880 + q * (-1 / 39916800 + q * (1 / 6227020800 + q * (-1 / 1307674368000))))))));
}
export const cosSame = x => sinSame(x + HALF_PI);
// The angle halved twice (atan a = 2 atan(a / (1 + sqrt(1 + a^2)))) brings it under 0.2, where the series is exact.
function atanSame(x) {
  let a = Math.abs(x), flip = false;
  if (a > 1) { a = 1 / a; flip = true; }
  a /= 1 + Math.sqrt(1 + a * a); a /= 1 + Math.sqrt(1 + a * a);
  const q = a * a;
  let t = a, sum = a;
  for (let k = 1; k < 12; k++) { t *= -q; sum += t / (2 * k + 1); }
  const r = flip ? HALF_PI - 4 * sum : 4 * sum;
  return x < 0 ? -r : r;
}
export function atan2Same(y, x) {
  if (x > 0) return atanSame(y / x);
  if (x < 0) return atanSame(y / x) + (y >= 0 ? Math.PI : -Math.PI);
  return y > 0 ? HALF_PI : y < 0 ? -HALF_PI : 0;
}
export const hypotSame = (...v) => Math.sqrt(v.reduce((s, x) => s + x * x, 0));
export function same(fn) {
  const { sin, cos, atan2, hypot } = Math;
  Object.assign(Math, { sin: sinSame, cos: cosSame, atan2: atan2Same, hypot: hypotSame });
  try { return fn(); } finally { Object.assign(Math, { sin, cos, atan2, hypot }); }
}

// ---------- the house's save of the week ----------
// A string to a seed, the same everywhere.
function seedOf(text) { let h = 2166136261; for (const c of String(text)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return (h % 2147483646) + 1; }

// Its match for the week (the same seed and the same sums for everyone), played until BEHI FC's keeper has made four
// saves or six minutes have gone (up to twelve while he has made none), the best of them kept. `run(steps)` plays a
// slice; done says when.
export function makeWeekSearch(week, { maxClock = 360, maxSaves = 4 } = {}) {
  let s = seedOf(week);
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const m = newMatch({ kickoff: seedOf(week + 'k') % 2 }), rec = makeRecorder({ length: maxClock });
  return {
    run(steps) {
      return same(() => {
        for (let i = 0; i < steps && !this.done; i++) rec.step(m, stepMatch(m, rand));
        return this.done;
      });
    },
    get done() { return (m.clock >= maxClock && (rec.clips.length || m.clock >= 2 * maxClock)) || m.phase === 'over' || rec.clips.length >= maxSaves; },
    get best() { const c = rec.clips.reduce((a, c) => (!a || c.points > a.points ? c : a), null); return c && { ...c, week, who: 'house' }; },
    get clock() { return m.clock; },
  };
}

// ---------- keeping a visitor's save ----------
export const pack = clip => JSON.stringify({ v: 2, week: clip.week, points: clip.points, saveAt: clip.saveAt, minute: clip.minute, moved: clip.moved, dived: clip.dived, distance: clip.distance, held: clip.held, frames: clip.frames });
const isNum = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const PLAYERS = 10, FAR = HALF + 3, WIDE_OUT = WIDE + 3;
// A frame as filmed: the ball on or round the pitch, ten players on it, each move one the match has.
function frameOk(f) {
  if (!f || typeof f !== 'object' || !Array.isArray(f.b) || f.b.length !== 7 || !Array.isArray(f.p) || f.p.length !== PLAYERS) return false;
  const [x, y, z, ...q] = f.b;
  if (!isNum(x, -FAR, FAR) || !isNum(y, -WIDE_OUT, WIDE_OUT) || !isNum(z, 0, 30) || !q.every(v => isNum(v, -1.01, 1.01))) return false;
  return f.p.every(p => Array.isArray(p) && p.length === 9 && isNum(p[0], -FAR, FAR) && isNum(p[1], -WIDE_OUT, WIDE_OUT) && isNum(p[2], -1000, 1000) && isNum(p[3], -20, 20) && isNum(p[4], -20, 20)
    && Number.isInteger(p[5]) && p[5] >= 0 && p[5] < KINDS.length && isNum(p[6], 0, 5) && [-1, 0, 1].includes(p[7]) && DIVE_LIFTS.includes(p[8]));
}
// A kept save, checked all through (it comes back from the visitor's own storage), or null if it is not this week's.
export function unpack(text, week) {
  if (typeof text !== 'string' || text.length > 300000 || typeof week !== 'string') return null;
  let c;
  try { c = JSON.parse(text); } catch (e) { return null; }
  if (!c || typeof c !== 'object' || c.v !== 2 || c.week !== week) return null;
  const f = c.frames;
  if (!Array.isArray(f) || f.length < 10 || f.length > 200 || !Number.isInteger(c.saveAt) || c.saveAt < 0 || c.saveAt >= f.length) return null;
  if (!isNum(c.points, 0, 100) || !Number.isInteger(c.minute) || c.minute < 0 || c.minute > 90 || !isNum(c.moved, 0, 60) || !isNum(c.distance, 0, 60)) return null;
  if (typeof c.dived !== 'boolean' || typeof c.held !== 'boolean' || !f.every(frameOk)) return null;
  return { week, who: 'you', points: c.points, saveAt: c.saveAt, minute: c.minute, moved: c.moved, dived: c.dived, distance: c.distance, held: c.held, frames: f };
}
// The save of the week: the visitor's own if it is this week's and better than the house's.
export const choose = (house, own, week) => (own && own.week === week && (!house || own.points > house.points) ? own : house || null);
