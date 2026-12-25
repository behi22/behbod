// The numbers of each pet's build and gaits (blender/pets/clips_<pet>.py has the same strides; a test holds them
// together), and what a speed asks of them.
import { LANDS, strideAt } from './petstep.js';

// `stance`: where each paw stands, [to her left, ahead] of her middle, in LEGS order; `hips` and `chest`: how far
// behind and ahead of her middle those joints are; `nose` and `rump`: how far she reaches, for keeping clear; `wide`:
// half her width; `high`: how high the tops of her legs are; `legs`: how far a front and a hind leg push her off in a jump;
// `reach`: how far from her shoulder and from her hip a paw may be on the stairs, [ahead of it, behind it]; `crouch`: how
// far she can sink on her legs. `gaits`: [the longest stride, the share of it a paw is down, the lift, the speed that
// stride is for]. `marks`: walk up to the first speed, trot between the second and third, run from the fourth. `spin`: how
// fast she turns where she stands (radians a second); `up` and `down`: how much lower she carries her hips and her chest
// on the stairs (below 0: higher), so her belly clears their edges.
export const BUILD = {
  jessi: { stance: [[0.052, 0.103], [-0.052, 0.103], [0.057, -0.136], [-0.057, -0.136]], hips: 0.125, chest: 0.085, nose: 0.26, rump: 0.24, wide: 0.1, high: 0.15, legs: [0.145, 0.18], reach: [[0.215, 0.222], [0.21, 0.195]], crouch: 0.05,
    gaits: { walk: [0.27, 0.62, 0.026, 0.6], trot: [0.4, 0.43, 0.034, 1.4], run: [0.6, 0.28, 0.045, 2.4] }, marks: [0.8, 1.05, 1.9, 2.2], spin: 2.7, up: [-0.025, -0.045], down: [-0.035, -0.05] },
  pishi: { stance: [[0.03, 0.1], [-0.03, 0.1], [0.034, -0.155], [-0.034, -0.155]], hips: 0.135, chest: 0.09, nose: 0.28, rump: 0.45, wide: 0.08, high: 0.17, legs: [0.17, 0.195], reach: [[0.25, 0.23], [0.235, 0.24]], crouch: 0.08,
    gaits: { walk: [0.34, 0.63, 0.03, 0.6], trot: [0.5, 0.44, 0.036, 1.4], run: [0.8, 0.27, 0.05, 2.6] }, marks: [0.8, 1.1, 1.6, 2.0], spin: 2.6, up: [-0.02, -0.02], down: [-0.02, -0.025] },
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
export function gaitAt(build, speed, mix, out = { rate: 0, beta: 0, lift: 0, reach: 0, eps: 0.012, lands: [0, 0, 0, 0], lag: [1, 1] }) {
  gaitMix(speed, build.marks, mix);
  let stride = 0;
  out.beta = out.lift = out.reach = 0; out.lands.fill(0); out.lag.fill(1);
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

// The stairs, up and down: a stride is one tread long and keeps step with them, her front paws close after one another and
// her hind paws half a stride later, as cats and small dogs take stairs whose steps are as high as their legs. Counted from
// her middle passing the front of a tread: `lands`: when each paw comes down; `on`: how far past that front, in treads;
// `beta`: the share it stays; `lag`: a front and a hind paw's way through the air (petstep.js); `hop`: how high her chest
// and her hips spring while their two paws are in the air. Worked out so that every leg reaches its tread all the time it
// stands on it, with her belly just clear of the edges.
export const TREAD = 0.24;
export const STAIRS = {
  jessi: { up: { lands: [0.5, 0.63, 0.05, 0.95], beta: 0.45, on: [1.17, 1.28, 0.3, 1.06], lag: [1.24, 0.79], hop: 0.055 }, down: { lands: [0.42, 0.46, 0.05, 0.96], beta: 0.51, on: [0.72, 0.78, -0.3, 0.74], lag: [1.19, 1.15], hop: 0.06 } },
  pishi: { up: { lands: [0.26, 0.39, 0.06, 0.98], beta: 0.45, on: [1.35, 1.26, 0.48, 1.4], lag: [0.92, 0.82], hop: 0.03 }, down: { lands: [0.42, 0.45, 0.12, 0.08], beta: 0.46, on: [0.56, 0.58, -0.42, -0.43], lag: [0.83, 1.2], hop: 0.06 } },
};
// From how far off her stride is the stairs', and how many strides are left from `d` before them, at her walk's `stride`.
export const NEAR = 0.65;
export const strides = (d, tread, stride) => Math.min(d, NEAR) / tread + Math.max(0, d - NEAR) / stride;
// The gait taken over by the stairs, by `w` (0 to 1): `past`: how far past the front of a tread her middle is. Still
// coming up to them, she makes up what is missing to be in step over all the strides that are left.
export function onStairs(g, way, w, v, past, phase, tread, stride) {
  const mix = (a, b) => a + (b - a) * w, off = past / tread - phase;
  for (let i = 0; i < 4; i++) g.lands[i] = mix(g.lands[i], way.lands[i]);
  g.beta = mix(g.beta, way.beta); g.lag[0] = mix(1, way.lag[0]); g.lag[1] = mix(1, way.lag[1]);
  if (past < -tread * 0.6) {
    const left = strides(-past, tread, stride), out = -left - phase, late = out - Math.round(out);
    g.rate = mix(g.rate, v / tread) * (1 + Math.max(-0.25, Math.min(0.25, late / Math.max(0.7, left - 0.3))));
    g.reach = mix(g.reach, 0.08);
    return;
  }
  if (w > 0.5) g.reach = 1;
  const late = off - Math.round(off);
  g.rate = mix(g.rate, Math.max(0.2, v / tread * (1 + Math.max(-0.3, Math.min(0.6, late * 4)))));
}
// How far ahead of her middle paw i stands on the stairs, halfway through its time on the floor; and how far past the front
// of a tread that is, in treads, on treads deeper or shallower than the house's.
export const treadPlace = (way, i) => (way.on[i] - way.lands[i] - way.beta / 2) * TREAD;
export const onTread = (way, i, tread) => way.lands[i] + way.beta / 2 + treadPlace(way, i) / tread;
// How far up her hips (0) or her chest (1) are in their spring, 0 to 1.
export function spring(way, phase, end) {
  const [a, b] = end ? way.lands : way.lands.slice(2), wide = 1 - way.beta + 0.12, off = phase - (a + b) / 2 + (1 - way.beta) / 2, t = off - Math.round(off);
  return Math.abs(t) < wide / 2 ? Math.cos(Math.PI * t / wide) ** 2 : 0;
}

// How hard she speeds up, slows down and takes a bend, and how tightly she turns, at the speed she means to go.
export const push = v => 0.7 + 1.3 * v, brake = v => 1.2 + 1.3 * v, side = v => 2 + 1.6 * v, bend = v => 0.2 + 0.17 * v;
