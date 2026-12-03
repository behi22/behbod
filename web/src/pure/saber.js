// Eye space throughout: x right, y up, -z ahead, metres.
export const BLADE = 0.78, REACH = 0.075;
// Tangents of half the view angles, for a view 55 degrees high at 16:10.
export const VIEW = { tanX: 0.8329, tanY: 0.5206 };
const HAND_D = 0.5, TIP_D = 1.12;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const gap = (a, b) => Math.hypot(...sub(a, b));

// The mouse on the window (0 to 1 each way from the top left) to the blade's pointer (-1 to 1, up positive): the blade
// is at its full reach with the mouse EDGE in from each side, so reaching never takes the mouse off the window.
export const EDGE = 0.1;
export function pointerAt(fx, fy) {
  const k = 1 / (1 - 2 * EDGE), f = v => (Number.isFinite(v) ? v : 0.5);
  return { x: clamp((f(fx) * 2 - 1) * k, -1, 1) || 0, y: clamp((1 - f(fy) * 2) * k, -1, 1) || 0 };
}

// The blade leans out with the hand so all of it stays in view on any screen shape.
export function guard(x, y, view = VIEW) {
  const px = clamp(Number.isFinite(x) ? x : 0, -1, 1), py = clamp(Number.isFinite(y) ? y : 0, -1, 1);
  const hx = px * 0.8, hy = -0.85 + (py + 1) * 0.5, tx = clamp(hx + px * 0.25, -0.95, 0.95), ty = Math.min(0.9, hy + 0.75);
  const hand = [hx * view.tanX * HAND_D, hy * view.tanY * HAND_D, -HAND_D], tip = [tx * view.tanX * TIP_D, ty * view.tanY * TIP_D, -TIP_D];
  const d = sub(tip, hand), n = Math.hypot(...d);
  return { hand, dir: d.map(v => v / n) };
}

export function bladeEnds(pose, k = 1, length = BLADE) {
  const a = pose.hand.slice(), L = length * clamp(Number.isFinite(k) ? k : 0, 0, 1);
  return { a, b: [a[0] + pose.dir[0] * L, a[1] + pose.dir[1] * L, a[2] + pose.dir[2] * L], dir: pose.dir.slice() };
}

// After Ericson, Real-Time Collision Detection.
export function segDist(p1, q1, p2, q2) {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2);
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  let s, t;
  if (a < 1e-12 && e < 1e-12) { s = t = 0; }
  else if (a < 1e-12) { s = 0; t = clamp(f / e, 0, 1); }
  else {
    const c = dot(d1, r);
    if (e < 1e-12) { t = 0; s = clamp(-c / a, 0, 1); }
    else {
      const b = dot(d1, d2), den = a * e - b * b;
      s = den > 1e-12 ? clamp((b * f - c * e) / den, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  const c1 = lerp3(p1, q1, s), c2 = lerp3(p2, q2, t);
  return Math.hypot(...sub(c1, c2));
}

// Stepped together, so a fast swing or a fast bolt cannot skip past between frames.
export function meets(from, to, was, now, reach = REACH) {
  const steps = Math.min(32, Math.max(1, Math.ceil(Math.max(gap(was.a, now.a), gap(was.b, now.b), gap(from, to)) / reach)));
  let best = Infinity;
  for (let i = 0; i < steps; i++) {
    const u0 = i / steps, u1 = (i + 1) / steps, um = (i + 0.5) / steps;
    const a = lerp3(was.a, now.a, um), b = lerp3(was.b, now.b, um);
    best = Math.min(best, segDist(lerp3(from, to, u0), lerp3(from, to, u1), a, b));
  }
  return { hit: best <= reach, dist: best };
}

export function hum(speed) {
  const s = clamp(((Number.isFinite(speed) ? speed : 0) - 0.6) / 5.4, 0, 1), k = s * s * (3 - 2 * s);
  return { pitch: 1 + 0.26 * k, swing: k, bright: 700 + 2300 * k };
}

export const LEVELS = [
  { speed: 2.3, gap: 1.7, pair: 0 },
  { speed: 2.8, gap: 1.45, pair: 0 },
  { speed: 3.3, gap: 1.25, pair: 0 },
  { speed: 3.8, gap: 1.1, pair: 0.35 },
  { speed: 4.3, gap: 1.0, pair: 0.5 },
];
export const TELL = 0.55, PAIR_GAP = 0.32, FIRST = 1.4;
const gradeStart = v => Math.min(LEVELS.length - 1, Math.max(0, Math.floor(v) || 0));
// `start`: the level the training opens at (its grade); it still climbs one every four clean blocks.
export const levelOf = (streak, start = 0) => Math.min(LEVELS.length - 1, Math.max(0, Math.floor(start) || 0) + Math.floor(Math.max(0, streak) / 4));
export const GRADES = [{ id: 'padawan', name: 'Padawan', start: 0 }, { id: 'knight', name: 'Knight', start: 2 }, { id: 'master', name: 'Master', start: 3 }];
export const gradeOf = id => GRADES.find(g => g.id === id) || GRADES[0];
// Each grade keeps its own best; Padawan keeps the key the one best always had.
export const bestKey = id => gradeOf(id).id === 'padawan' ? 'home.saber.best' : `home.saber.best.${gradeOf(id).id}`;
// A block scores 1, a bolt sent back into the drone 3; this many blocks in a row earns the red visor.
export const POINTS = { block: 1, back: 3 }, COMBO = 10;

// Seeded so the tests can replay a run.
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function newTraining(seed = 1, best = 0, start = 0) {
  return { t: 0, phase: 'wait', left: FIRST, streak: 0, best: Math.max(0, best | 0), start: gradeStart(start), blocked: 0, stung: 0, returned: 0, perfect: 0, points: 0, shots: 0, last: null, rand: rng(seed) };
}

// Never near the last aim, so the drone makes you move; always inside a rounded field, so no shot comes at a far
// corner the mouse could only reach at the window's very edge.
export function nextAim(tr) {
  const r = tr.rand, far = levelOf(tr.streak, tr.start) >= 2 ? 0.8 : 0.5;
  let aim = null;
  for (let i = 0; i < 12; i++) {
    let x, y;
    do { x = r() * 2 - 1; y = r() * 2 - 1; } while (x * x + y * y > 1);
    aim = [x * 0.85, y * 0.8];
    if (!tr.last || Math.hypot(aim[0] - tr.last[0], aim[1] - tr.last[1]) >= far) break;
  }
  return { aim, along: 0.4 + r() * 0.45 };
}

export function stepTraining(tr, dt) {
  const out = [];
  if (!(dt > 0)) return out;
  tr.t += dt; tr.left -= dt;
  while (tr.left <= 0) {
    const L = LEVELS[levelOf(tr.streak, tr.start)];
    if (tr.phase === 'wait') { tr.phase = 'tell'; tr.left += TELL; out.push({ type: 'tell' }); continue; }
    const second = tr.phase === 'pair', shot = nextAim(tr);
    tr.last = shot.aim; tr.shots++;
    out.push({ type: 'fire', aim: shot.aim, along: shot.along, speed: L.speed });
    if (!second && L.pair && tr.rand() < L.pair) { tr.phase = 'pair'; tr.left += PAIR_GAP; continue; }
    tr.phase = 'wait'; tr.left += L.gap;
  }
  return out;
}

export function blocked(tr) { tr.streak++; tr.blocked++; tr.points += POINTS.block; if (tr.streak > tr.best) tr.best = tr.streak; return tr.streak; }
export function stung(tr) { tr.streak = 0; tr.stung++; return tr.streak; }
export function returned(tr) { tr.returned++; tr.points += POINTS.back; return tr.returned; }

export function rest(tr) { tr.phase = 'wait'; tr.left = FIRST; return tr; }

// Blade colours. `glow` is the light's own colour (linear, its strongest channel 1); `swatch` is the button's.
export const COLOURS = [
  { id: 'red', name: 'Red', glow: [1.0, 0.09, 0.05], swatch: '#ff3b30' },
  { id: 'blue', name: 'Blue', glow: [0.1, 0.38, 1.0], swatch: '#2f8bff' },
  { id: 'green', name: 'Green', glow: [0.16, 1.0, 0.1], swatch: '#38e05a' },
  { id: 'purple', name: 'Purple', glow: [0.62, 0.12, 1.0], swatch: '#a65cff' },
  { id: 'yellow', name: 'Yellow', glow: [1.0, 0.78, 0.06], swatch: '#ffd60a' },
  { id: 'orange', name: 'Orange', glow: [1.0, 0.34, 0.03], swatch: '#ff8a1f' },
  { id: 'white', name: 'White', glow: [0.82, 0.88, 1.0], swatch: '#f1f4ff' },
];
export const colourOf = id => COLOURS.find(c => c.id === id) || COLOURS[0];
export const nextColour = id => COLOURS[(COLOURS.indexOf(colourOf(id)) + 1) % COLOURS.length];
// White hot in the middle, leaning a little to its colour; the sparks whiter still.
export const coreOf = c => c.glow.map(v => 2.4 + 1.2 * v);
export const sparkOf = c => c.glow.map(v => 0.9 + 1.6 * v);
// The lit length over the switch's 0..1: out fast and settling on the way up, slow then quick going back in.
export const reachOf = k => { const q = 1 - Math.min(1, Math.max(0, Number.isFinite(k) ? k : 0)); return 1 - q * q * q; };

// Where along the blade (0 at the emitter, 1 at the tip) the point p is nearest.
export function alongBlade(p, a, b) {
  const d = sub(b, a), n = dot(d, d);
  return n < 1e-12 ? 0 : clamp(dot(sub(p, a), d) / n, 0, 1);
}
// A perfect block: in the middle third of the blade, and the blade only just got there (where it was `ago` seconds
// before, it would have missed). It slows the game to `scale` for `time` seconds of real time.
export const PERFECT = { lo: 1 / 3, hi: 2 / 3, ago: 0.12 }, SLOW = { scale: 0.3, time: 0.4 };
export const isPerfect = (along, late) => late === true && along >= PERFECT.lo && along <= PERFECT.hi;
export function slowStep(left, dt) {
  const l = Number.isFinite(left) && left > 0 ? left : 0, d = Number.isFinite(dt) && dt > 0 ? dt : 0;
  return { scale: l > 0 ? SLOW.scale : 1, left: Math.max(0, l - d) };
}
