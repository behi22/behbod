import { TRACK } from './drive.js';

// BH-22's little performances, each a function of its own clock: it fills in how to hold itself and how to roll (`act`, see
// bh22moves.js). They only ever roll and swing on its two wheels, the way it really could.
const clamp01 = v => Math.min(1, Math.max(0, v)), smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// In at `a`, out at `b`, each eased over `k` seconds.
export const during = (t, a, b, k = 0.25) => smooth(a, a + k, t) * (1 - smooth(b - k, b, t));

// Waddling: it swings about one wheel and then the other, on for `way` 1, back for -1.
function waddle(act, t, way, beat = 0.5) {
  const w = 2.9 * Math.cos(Math.PI * t / beat);
  act.w = w; act.v = way * TRACK * Math.abs(w); act.headRoll = -0.05 * w;
}
// A tight ring on the floor, leaning well in, back to where it began. `turn`: how long one ring takes.
export const RING = { r: 0.12, w: 4.6 };
function ring(act, k) { act.w = RING.w * k; act.v = RING.r * RING.w * k; act.roll = -0.12 * k; act.headYaw = 0.45 * k; act.y = -0.018 * k; }
const RING_T = 2 * Math.PI / RING.w + 0.22;

// To the music, two beats a second: a bob with a sway as it turns to you (it does by itself while `v` is unset), a waddle up
// and back again, and a ring to finish.
export const DANCE = { time: 6.4, jumps: [5.85], beat: 0.5 };
export function dance(t, act) {
  const b = t * Math.PI / DANCE.beat, hit = Math.abs(Math.cos(b));
  act.hz = 5; act.gazeY = 0;
  if (t < 2) {
    act.y = -0.03 * hit; act.roll = 0.13 * Math.sin(b / 2) * during(t, 0, 2); act.headRoll = 0.2 * Math.sin(b / 2 + 0.5); act.headYaw = 0.3 * Math.sin(b / 4);
  } else if (t < 4) { act.y = -0.016 * hit; act.headYaw = 0; waddle(act, t - 2.25, t < 3 ? 1 : -1); }
  else if (t < 4 + RING_T) ring(act, 1);
  else { act.y = -0.02 * hit; act.headRoll = 0.12 * Math.sin(b / 2); act.headYaw = 0; }
}

// Its celebration (a deploy, the fan switched on, or asked to play): down with a wiggle as it turns to you, two jumps for joy, a
// weaving dash up to you that stops short and rocks it back, a waddle back and one last jump. `jumps`: when it leaves the floor.
export const JOY = { time: 4.3, jumps: [0.42, 0.98, 3.35], dash: 1.6, back: 2.4 };
export function joy(t, act) {
  act.hz = 5.5;
  if (t < 0.42) { act.y = -0.04 * smooth(0, 0.2, t); act.roll = 0.09 * Math.sin(t * 34) * during(t, 0.05, 0.42, 0.1); act.headPitch = -0.12; }
  else if (t < JOY.dash) { act.headPitch = -0.1; act.headRoll = t < 0.98 ? 0.16 : -0.16; }
  else if (t < JOY.back) {
    const u = (t - JOY.dash) / (JOY.back - JOY.dash), v = Math.min(1, u * 5, (1 - u) * 4);
    act.v = 0.5 * v; act.w = 3.4 * Math.cos(2 * Math.PI * u) * v; act.headYaw = -0.12 * act.w; act.headPitch = -0.12;
  } else if (t < 3.2) { act.headPitch = -0.12; act.headYaw = 0; waddle(act, t - JOY.back, -1, 0.4); }
  else { act.headPitch = -0.14; act.headRoll = 0.14 * Math.sin((t - 3.2) * 8) * during(t, 3.2, JOY.time); act.y = -0.02 * Math.abs(Math.sin((t - 3.2) * 8)) * during(t, 3.7, JOY.time); }
}

// Petted: it comes down a little and presses into the hand, its head rolling with each stroke; then a happy shiver.
export const PET = { time: 3.4, stroke: 0.95, shiver: 2.75 };
export function petted(t, act) {
  const k = during(t, 0.15, PET.shiver, 0.45), a = 2 * Math.PI * t / PET.stroke;
  act.hz = 2.2;
  act.y = -0.014 * k - 0.012 * k * (0.5 - 0.5 * Math.cos(a)); act.pitch = 0.07 * k;
  act.headPitch = -0.09 * k + 0.07 * k * Math.sin(a); act.headRoll = 0.13 * k * Math.sin(a / 2 + 0.4);
  if (t > PET.shiver) { const s = during(t, PET.shiver, PET.time, 0.12); act.hz = 7; act.roll = 0.06 * s * Math.sin(t * 40); act.headRoll = 0.1 * s * Math.sin(t * 40 + 1); act.y = -0.012 * s; }
}

// Meeting a pet: it stops short, notices, comes down to the pet's height with a tilt of its head one way and the other, and a
// happy wiggle. Hearts at `heart`.
export const GREET = { time: 3, near: 0.52, heart: 0.55 };
export function greeting(t, act) {
  const down = during(t, 0.35, 2.3, 0.45), w = during(t, 2.1, GREET.time, 0.2);
  act.hz = 3;
  act.y = -0.036 * down - 0.01 * w * Math.abs(Math.sin((t - 2.1) * 15)); act.pitch = 0.09 * down; act.headPitch = 0.1 * down - 0.08 * during(t, 0, 0.5, 0.15);
  act.headRoll = 0.19 * (smooth(0.55, 0.95, t) - 2 * smooth(1.15, 1.7, t) + smooth(1.95, 2.35, t)); act.roll = 0.07 * w * Math.sin((t - 2.1) * 15);
}

// Handing over the tea: the glass on its head stays level, it only comes down for you to take it.
export function offerTea(t, act) { act.hz = 2; act.level = true; act.y = -0.045 * smooth(0, 0.7, t); act.headPitch = -0.02; act.gazeY = 0.004 * smooth(0.4, 0.8, t); }
// Pouring it: it holds still and low, with a little nod at each glug.
export function pourTea(t, act) { act.hz = 3; act.level = true; act.y = -0.024 * smooth(0, 0.4, t) - 0.006 * Math.abs(Math.sin(t * 7)) * during(t, 0.4, 2, 0.2); }

// Talking: a nod or two as it says its word, its head a little to one side as it waits for yours.
export function chat(t, act) { act.hz = 3; act.y = -0.008 * Math.abs(Math.sin(t * 9)) * during(t, 0, 1, 0.15); act.headPitch = -0.06 + 0.06 * Math.sin(t * 9) * during(t, 0, 1, 0.15); act.headRoll = 0.11 * during(t, 1, 3.3, 0.4); }
