// How BH-22 drives: two wheels side by side, so it can only roll along the way it faces and turn by rolling one wheel
// further than the other. Everything that moves it goes through roll(), and each wheel turns exactly as far as its own
// bit of floor. three's axes; `yaw` 0 faces +z, and a positive turn is to its left. No three.js in here.
export const TRACK = 0.083, WHEEL = 0.045;
// Metres and seconds: how fast it pulls away and brakes, how quickly that push itself builds, and how fast it turns.
export const PACE = { up: 1.5, down: 2.2, ease: 11, spin: 2.7, spinUp: 13, side: 1.0, creep: 0.05 };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const makeBot = (x = 0, z = 0, yaw = 0) => ({ x, z, yaw, v: 0, w: 0, a: 0, left: 0, right: 0, way: 0 });

// Its speed and its turn eased toward what is asked for, then one step along that arc. `may(x, z)`: whether it can be there;
// where it cannot, it turns where it stands. `about` 1 or -1: it swings round one wheel instead, forward or back, that wheel
// standing still.
export function roll(b, v, w, dt, may = null, about = 0) {
  if (dt <= 0) return;
  b.a += (clamp((v - b.v) / 0.1, -PACE.down, PACE.up) * (Math.abs(b.v) < 1e-6 && v === 0 ? 0 : 1) - b.a) * Math.min(1, dt * PACE.ease);
  const was = b.v;
  b.v += b.a * dt;
  // It settles on the speed asked for instead of swinging past it.
  if ((was - v) * (b.v - v) < 0) { b.v = v; b.a = 0; }
  b.w += clamp(w - b.w, -PACE.spinUp * dt, PACE.spinUp * dt);
  if (about) { b.v = about * TRACK * Math.abs(b.w); b.a = clamp((b.v - was) / dt, -PACE.down, PACE.up); }
  let s = b.v * dt;
  const turned = b.w * dt, at = b.yaw + turned / 2;
  if (may && s && !may(b.x + Math.sin(at) * s, b.z + Math.cos(at) * s)) { s = 0; b.v = 0; b.a = 0; }
  b.x += Math.sin(at) * s; b.z += Math.cos(at) * s;
  b.yaw = wrap(b.yaw + turned);
  b.left += (s - TRACK * turned) / WHEEL; b.right += (s + TRACK * turned) / WHEEL;
}

// How fast to turn when `off` is left to turn. In the first half of a turn in two (`b.way` minus where it changes over) it
// comes nearly to rest at the change, then goes on the other way.
function eased(b, off) {
  const turn = Math.abs(off), left = b.way < 0 ? turn + b.way : turn;
  if (b.way < 0 && left < 0.03) b.way = 1;
  return Math.sign(off) * Math.min(PACE.spin, left * 5 + (b.way < 0 ? 0.25 : 0));
}

// Turning to face `yaw` from a stand: never round its own middle, but swinging about one wheel, and a big turn in two halves,
// back about one wheel and then forward about the other, as you turn a car round in a lane. True once it is there.
export function swing(b, yaw, dt, may = null, near = 0.03) {
  const off = wrap(yaw - b.yaw);
  if (Math.abs(off) < near && Math.abs(b.w) < 0.25) { b.way = 0; roll(b, 0, 0, dt, may); return Math.abs(b.v) < 0.01; }
  if (!b.way) b.way = Math.abs(off) > 1.2 ? -Math.abs(off) / 2 : 1;
  const w = eased(b, off);
  roll(b, 0, w, dt, may, Math.sign(b.way));
  return false;
}

// The same drive the other way round: `go()` sees it facing where its back is, so it rolls backwards along its way.
const flip = b => { b.yaw = wrap(b.yaw + Math.PI); b.v = -b.v; b.a = -b.a; [b.left, b.right] = [-b.right, -b.left]; };
export function inReverse(b, go) { flip(b); const r = go(); flip(b); return r; }

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Along `route` (points still to come; `from` is where the stretch it is on began). It aims a little way ahead, so a corner
// becomes an arc, slows for the corner and for the end, and swings round when the way is behind it. `cap`: no faster
// than this. Points it has passed are taken off. True at the end.
export function follow(b, route, from, dt, { speed = 0.9, may = null, cap = Infinity } = {}) {
  let to = route[0];
  while (route.length > 1) {
    const lx = to.x - from.x, lz = to.z - from.z, l2 = lx * lx + lz * lz;
    const past = l2 < 1e-6 || ((b.x - from.x) * lx + (b.z - from.z) * lz) / l2 >= 1;
    // The sharper the corner, the sooner it is on its way out of it.
    const n = route[1], bend = Math.abs(wrap(Math.atan2(n.x - to.x, n.z - to.z) - Math.atan2(lx, lz)));
    if (!past && dist(b, to) > 0.04 + 0.05 * Math.min(2, bend)) break;
    from.x = to.x; from.z = to.z; route.shift(); to = route[0];
  }
  const d = dist(b, to), last = route.length === 1;
  const lx = to.x - from.x, lz = to.z - from.z, l = Math.hypot(lx, lz), on = l > 1e-6 ? ((b.x - from.x) * lx + (b.z - from.z) * lz) / l : 0;
  if (last && (d < 0.012 || (d < 0.05 && (l < 1e-6 || on >= l)))) { b.v = Math.min(b.v, 0.12); b.way = 0; return true; }
  // The point to aim at, `ahead` metres on along the way.
  let left = 0.17 + 0.28 * Math.max(0, b.v), px = from.x + (l > 1e-6 ? lx / l * clamp(on, 0, l) : 0), pz = from.z + (l > 1e-6 ? lz / l * clamp(on, 0, l) : 0), i = 0;
  for (; ;) {
    const q = route[i], s = Math.hypot(q.x - px, q.z - pz);
    if (s >= left || i === route.length - 1) { const k = s > 1e-6 ? Math.min(1, left / s) : 1; px += (q.x - px) * k; pz += (q.z - pz) * k; break; }
    left -= s; px = q.x; pz = q.z; i++;
  }
  const off = wrap(Math.atan2(px - b.x, pz - b.z) - b.yaw);
  b.off = off;
  const turn = Math.abs(off);
  // The way is behind it: back about one wheel first, then on about the other.
  if (b.way < 0 || (turn > 1.9 && Math.abs(b.v) < 0.15)) {
    if (b.way >= 0) b.way = -turn * 0.55;
    const w = eased(b, off);
    if (b.way < 0) { roll(b, 0, w, dt, may, -1); return false; }
    b.way = 0;
  }
  let v = Math.min(speed, cap);
  // Slower into a corner the sharper it is, and down to a stop at the end.
  let far = d;
  for (let k = 0; k < route.length && far < 1.6; k++) {
    const p = k ? route[k - 1] : from, q = route[k], n = route[k + 1];
    if (k) far += dist(p, q);
    if (!n) { v = Math.min(v, Math.max(PACE.creep, Math.sqrt(2 * 0.85 * Math.max(0, far - 0.11 * b.v)))); break; }
    const bend = Math.abs(wrap(Math.atan2(n.x - q.x, n.z - q.z) - Math.atan2(q.x - p.x, q.z - p.z)));
    const slow = speed * (1 - 0.68 * Math.min(1, bend / 1.3));
    v = Math.min(v, Math.sqrt(slow * slow + 2 * 1.1 * Math.max(0, far - 0.12)));
  }
  const w = clamp(off * 4.6, -PACE.spin, PACE.spin) * Math.min(1, PACE.side / Math.max(1e-6, Math.abs(b.v * PACE.spin)) + 0.35);
  // Turning hard, it goes only as fast as its outer wheel swings it round the inner one; right beside where it is going it stops
  // for the turn, or it would go round and round the place.
  if (turn > 0.35) v = Math.min(v, Math.max(last && d < 0.2 ? 0 : TRACK * Math.abs(b.w) * 1.05, speed * (1 - turn / 1.1)));
  roll(b, v, w, dt, may);
  return false;
}

// Backing up to `to` (a dock), facing `yaw`: straight onto it, any way it is off to the side steered out on the way. Fills in
// `act`; true once it is there.
export function backUp(b, to, yaw, act, speed = 0.26) {
  const left = -((to.x - b.x) * Math.sin(yaw) + (to.z - b.z) * Math.cos(yaw)), aside = (b.x - to.x) * Math.cos(yaw) - (b.z - to.z) * Math.sin(yaw);
  act.v = -Math.min(speed, Math.sqrt(2 * 0.45 * Math.max(0, left - 0.07 * Math.abs(b.v))) + 0.02);
  act.w = clamp(4 * wrap(yaw + clamp(3 * aside, -0.45, 0.45) - b.yaw), -1.2, 1.2);
  if (left > 0.006) return false;
  act.v = 0; act.w = 0;
  return true;
}

// A weight on a spring: `s.x` goes to `to` and settles (`hz` how quick, `damp` 1 without a swing past). Small steps inside, so
// a slow frame settles the same way as a quick one.
export const spring = (x = 0) => ({ x, v: 0 });
export function sprung(s, to, dt, hz = 2.5, damp = 0.6) {
  const w = 2 * Math.PI * hz, n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
  for (let i = 0; i < n; i++) { s.v += (w * w * (to - s.x) - 2 * damp * w * s.v) * h; s.x += s.v * h; }
  return s.x;
}

// ---------- stairs: up in hops, down in soft drops ----------
export const HOP = { g: 7, crouch: 0.17, clear: 0.055, tuck: 0.05 };
const SIDES = [-TRACK, TRACK], ENDS = [-WHEEL - 0.012, 0, WHEEL + 0.012];
// The first ledge within `far` metres straight ahead of either wheel: how far off, its height, and how far off it is for each
// wheel. `ground(x, z, y)`.
export function ledge(b, y, ground, far = 0.5, step = 0.02) {
  const sx = Math.sin(b.yaw), sz = Math.cos(b.yaw);
  const at = (s, o) => ground(b.x + sx * s + sz * o, b.z + sz * s - sx * o, y);
  for (let s = 0; s <= far; s += step) for (const o of SIDES) {
    const h = at(s, o);
    if (Math.abs(h - y) < 0.025) continue;
    let far2 = s;
    while (far2 < s + 0.4 && Math.abs(at(far2, -o) - y) < 0.025) far2 += step;
    return { d: s, h, each: [s, far2] };
  }
  return null;
}
// How far to jump so both wheels stand whole on the ledge at height `h`; null when there is no room for them on it.
export function landing(b, h, d, ground, y) {
  const sx = Math.sin(b.yaw), sz = Math.cos(b.yaw);
  for (let s = d + WHEEL; s < d + 0.5; s += 0.01) {
    if (SIDES.every(o => ENDS.every(e => Math.abs(ground(b.x + sx * (s + e) + sz * o, b.z + sz * (s + e) - sx * o, Math.max(y, h)) - h) < 0.012))) return s + 0.01;
  }
  return null;
}
// A hop over `dist` metres to a floor `rise` higher (or lower), `over` metres above the higher of the two.
export function makeHop(dist, rise, over = HOP.clear) {
  const top = Math.max(0, rise) + over, v0 = Math.sqrt(2 * HOP.g * top), T = (v0 + Math.sqrt(Math.max(0, v0 * v0 - 2 * HOP.g * rise))) / HOP.g;
  return { dist, rise, v0, T };
}
// The lowest such hop whose wheels clear the edge, `edges` metres off for each.
export function hopOver(dist, rise, edges) {
  const lip = Math.max(0, rise), p = {};
  for (let over = HOP.clear; ; over += 0.01) {
    const h = makeHop(dist, rise, over);
    let ok = true;
    for (let i = 1; i < 40 && ok; i++) {
      hopAt(h, h.T * i / 40, p);
      for (const d of edges) if (Math.hypot(p.s - d, Math.max(0, p.y + p.tuck + WHEEL - lip)) < WHEEL && Math.abs(p.s - d) < WHEEL) ok = false;
    }
    if (ok || over > 0.2) return h;
  }
}
// Where the hop is at `t` seconds after it leaves the floor: how far along, how high, and how far the wheels are tucked up.
export function hopAt(h, t, out = { s: 0, y: 0, tuck: 0 }) {
  const k = clamp(t / h.T, 0, 1);
  out.s = h.dist * k; out.y = t <= 0 ? 0 : t >= h.T ? h.rise : h.v0 * t - HOP.g * t * t / 2;
  out.tuck = HOP.tuck * Math.sin(Math.PI * Math.min(1, k * 1.0)) ** 0.7;
  return out;
}
