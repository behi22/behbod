// The numbers of each pet's build and gaits (blender/pets/clips_<pet>.py has the same strides; a test holds them
// together), and what a speed asks of them.
import { LANDS, strideAt } from './petstep.js';

// `stance`: where each paw stands, [to her left, ahead] of her middle, in LEGS order; `hips` and `chest`: how far
// behind and ahead of her middle those joints are; `nose` and `rump`: how far she reaches, for keeping clear; `wide`:
// half her width; `high`: how high the tops of her legs are; `legs`: how
// far a front and a hind leg reach; `crouch`: how far she can sink on them. `gaits`: [the longest stride, the share of it a paw is down, the lift, the speed that stride is for].
// `marks`: walk up to the first speed, trot between the second and third, run from the fourth. `spin`: how fast she
// turns where she stands (radians a second); `up` and `down`: how
// much lower she carries her hips and her chest on the stairs, so her back lies a little flatter than they do.
export const BUILD = {
  jessi: { stance: [[0.052, 0.103], [-0.052, 0.103], [0.057, -0.136], [-0.057, -0.136]], hips: 0.125, chest: 0.085, nose: 0.26, rump: 0.24, wide: 0.1, high: 0.15, legs: [0.145, 0.18], crouch: 0.05,
    gaits: { walk: [0.27, 0.62, 0.026, 0.6], trot: [0.4, 0.43, 0.034, 1.4], run: [0.6, 0.28, 0.045, 2.4] }, marks: [0.8, 1.05, 1.9, 2.2], spin: 2.7, up: [-0.02, 0.01], down: [0.0, -0.01] },
  pishi: { stance: [[0.03, 0.1], [-0.03, 0.1], [0.034, -0.155], [-0.034, -0.155]], hips: 0.135, chest: 0.09, nose: 0.28, rump: 0.45, wide: 0.08, high: 0.17, legs: [0.17, 0.195], crouch: 0.08,
    gaits: { walk: [0.34, 0.63, 0.03, 0.6], trot: [0.5, 0.44, 0.036, 1.4], run: [0.8, 0.27, 0.05, 2.6] }, marks: [0.8, 1.1, 1.6, 2.0], spin: 2.6, up: [0.0, 0.05], down: [0.0, -0.01] },
};
const NAMES = ['walk', 'trot', 'run'];

// Which gaits a speed asks for, crossfading in between: out = [walk, trot, run], adding up to 1.
export function gaitMix(speed, marks, out = [0, 0, 0]) {
  const [w, t0, t1, r] = marks;
  out[0] = out[1] = out[2] = 0;
  if (speed <= w) out[0] = 1;
  else if (speed < t0) { const k = (speed - w) / (t0 - w); out[0] = 1 - k; out[1] = k; }
  else if (speed <= t1) out[1] = 1;
  else if (speed < r) { const k = (speed - t1) / (r - t1); out[1] = 1 - k; out[2] = k; }
  else out[2] = 1;
  return out;
}

// What her paws do at a speed: strides a second, the share of one a paw is down, when each lands and how high it lifts.
export function gaitAt(build, speed, mix, out = { rate: 0, beta: 0, lift: 0, reach: 0, eps: 0.012, lands: [0, 0, 0, 0] }) {
  gaitMix(speed, build.marks, mix);
  let stride = 0;
  out.beta = out.lift = out.reach = 0; out.lands.fill(0);
  NAMES.forEach((n, j) => {
    const w = mix[j];
    if (!w) return;
    const [most, beta, lift, at] = build.gaits[n];
    stride += w * strideAt(speed, most, at); out.beta += w * beta; out.lift += w * lift; out.reach += w * (most * beta / 2 + 0.01);
    for (let i = 0; i < 4; i++) out.lands[i] += w * LANDS[n][i];
  });
  out.rate = Math.max(1, speed / stride);
  return out;
}

// The stairs: a stride is one tread long and keeps step with them, so that each paw comes down well onto a tread, never
// over its edge. `lands`: when each lands; `near`: how much nearer the lower side of a tread she steps than its middle,
// which her legs reach more easily.
export const TREAD = 0.24;
const STAIRS = { lands: [0.2, 0.4, 0, 0.2], beta: 0.5, near: 0.035 };
// The phase she must be in as her middle comes over the front of a tread: the one that keeps all four paws furthest from
// the edges, for treads `tread` deep.
export function lockTo(build, tread) {
  let best = -1, lock = 0;
  for (let k = 0; k < 100; k++) {
    const clear = Math.min(...build.stance.map(([, z], i) => { const d = (STAIRS.lands[i] - k / 100 + STAIRS.beta / 2) * tread + z, t = d - tread * Math.floor(d / tread); return Math.min(t, tread - t); }));
    if (clear > best) { best = clear; lock = k / 100; }
  }
  return lock;
}
// The gait taken over by the stairs, by `w` (0 to 1): `past`: how far past the front of a tread her middle is; `up`: 1
// going up, -1 going down.
export function onStairs(g, w, v, past, up, phase, { tread, lock }) {
  const mix = (a, b) => a + (b - a) * w, off = lock + (past + up * STAIRS.near) / tread - phase;
  for (let i = 0; i < 4; i++) g.lands[i] = mix(g.lands[i], STAIRS.lands[i]);
  g.beta = mix(g.beta, STAIRS.beta); g.reach = w > 0.5 ? 1 : g.reach;
  const late = off - Math.floor(off + 0.15);
  g.rate = mix(g.rate, Math.max(0.2, v / tread * (1 + Math.max(-0.3, Math.min(0.6, late * 4)))));
}

// How hard she speeds up, slows down and takes a bend, and how tightly she turns, at the speed she means to go.
export const push = v => 0.7 + 1.3 * v, brake = v => 1.2 + 1.3 * v, side = v => 2 + 1.6 * v, bend = v => 0.2 + 0.17 * v;
