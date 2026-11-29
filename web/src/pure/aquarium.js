// The fish tank (blender/zones/lounge.py and aquarium.py), Blender axes (x along the tank, y back toward the wall of
// the hall, z up): the water's inside, the gravel's top as baked (keep GRAVEL in step with gravel_z there), the air
// stone, the plants, the fish and the bubbles.
import { swim, reach } from './fish.js';

export const WATER = { x: [2.63, 4.57], y: [4.33, 4.67], z: [0.88, 1.455] };
export const BED = { x: [2.635, 4.565], y: [4.335, 4.665], base: 0.905 };
export const gravelZ = (x, y) => BED.base + 0.018 * (y - BED.y[0]) / (BED.y[1] - BED.y[0]) + 0.0025 * Math.sin(x * 23 + y * 7) * Math.sin(y * 31 + x * 3);
export const STONE = { x: 4.47, y: 4.62 };
// What stands on the bed, as boxes (min, max) the fish keep out of: the rocks, the driftwood, the airline.
export const OBSTACLES = [
  { name: 'rock', min: [2.98, 4.47, 0.9], max: [3.26, 4.65, 1.08] },
  { name: 'small rock', min: [3.21, 4.55, 0.9], max: [3.33, 4.65, 0.99] },
  { name: 'driftwood log', min: [3.83, 4.45, 0.9], max: [4.1, 4.6, 0.97] },
  { name: 'driftwood log end', min: [4.08, 4.41, 0.9], max: [4.36, 4.5, 0.98] },
  { name: 'driftwood limb', min: [4.04, 4.47, 0.9], max: [4.23, 4.57, 1.14] },
  { name: 'driftwood back limb', min: [3.85, 4.52, 0.9], max: [3.97, 4.66, 1.09] },
  { name: 'driftwood low limb', min: [4.23, 4.39, 0.9], max: [4.37, 4.46, 1.01] },
  { name: 'driftwood twig', min: [4.02, 4.51, 0.9], max: [4.13, 4.58, 1.11] },
  { name: 'airline', min: [4.45, 4.6, 0.9], max: [4.55, 4.66, 1.45] },
];

// Each fish: its kind, length, height and width (fins included), its home in the water and its phase.
export const FISH = [
  { kind: 'tetra', len: 0.046, h: 0.016, w: 0.008, home: [3.15, 4.4, 1.19], ph: 0.0 },
  { kind: 'tetra', len: 0.044, h: 0.015, w: 0.008, home: [3.3, 4.49, 1.23], ph: 0.55 },
  { kind: 'tetra', len: 0.047, h: 0.016, w: 0.008, home: [3.45, 4.4, 1.27], ph: 1.1 },
  { kind: 'platy', len: 0.06, h: 0.026, w: 0.013, home: [3.9, 4.49, 1.4], ph: 2.1 },
  { kind: 'platy', len: 0.058, h: 0.025, w: 0.013, home: [3.0, 4.49, 1.16], ph: 3.4 },
  { kind: 'angel', len: 0.07, h: 0.085, w: 0.01, home: [3.7, 4.42, 1.35], ph: 4.5 },
];
export const SWIM_AMP = 0.55, BOB = 0.01, GAP = 0.015;

// How far a fish swims either way along the tank: its tail included, it stays GAP inside the water at the ends.
export const lane = f => reach(f.home[0], f.len * 0.55, WATER.x[0], WATER.x[1], GAP, SWIM_AMP);

// Where a fish is at time t (Blender axes) and which way it heads (yaw 0 toward +x): it swims end to end, turning
// about its middle, drifting a little toward where its head points, bobbing gently.
export function fishAt(f, t) {
  const s = swim(t, f.ph, lane(f));
  return { x: f.home[0] + s.dx, y: f.home[1] - s.dz, z: f.home[2] + BOB * Math.sin(t * 0.9 + f.ph * 2), yaw: s.yaw, pace: Math.abs(Math.cos(t * 0.4 + f.ph)) };
}

// The plants: clumps of tape grass along the back and two sword plants, each with its height. A blade leans out from
// its clump by `lean` (grass leans half as far toward the front and back), a sword leaf arches out up to lean * 1.4.
export const PLANTS = [
  { kind: 'grass', at: [2.72, 4.61], h: 0.42, n: 9 },
  { kind: 'grass', at: [2.9, 4.62], h: 0.36, n: 7 },
  { kind: 'sword', at: [3.55, 4.55], h: 0.2, n: 8 },
  { kind: 'grass', at: [3.72, 4.62], h: 0.4, n: 8 },
  { kind: 'grass', at: [4.33, 4.62], h: 0.38, n: 8 },
  { kind: 'sword', at: [2.8, 4.5], h: 0.11, n: 6 },
];
export const SHAPE = { grass: { lean: [0.02, 0.05], w: 0.013 }, sword: { lean: [0.035, 0.05], w: 0.034 } };
// How far a plant reaches round its clump (x and y) and how high, at rest; the sway adds SWAY at the top.
export function plantReach(p) {
  const s = SHAPE[p.kind], out = p.kind === 'grass' ? s.lean[1] : s.lean[1] * 1.4, r = 0.006 + out + s.w / 2;
  return { x: r, y: p.kind === 'grass' ? 0.006 + out / 2 + s.w / 2 : r, h: p.h };
}
export const SWAY = 0.014;

// The bubbles from the air stone: a few at a time, each rising at its own pace with a wobble, then a rest.
export const BUBBLES = { count: 5, from: 0.02 };
const frac = x => x - Math.floor(x);
export function bubbleAt(i, t) {
  const r0 = frac(Math.sin(i * 12.9898) * 43758.5453), r1 = frac(Math.sin(i * 78.233) * 12345.678);
  const speed = 0.1 + 0.06 * r0, z0 = gravelZ(STONE.x, STONE.y) + BUBBLES.from, rise = (WATER.z[1] - 0.01 - z0) / speed;
  const period = rise + 2.5 + 5.0 * r1, tau = (t + period * r1 * 3.1) % period;
  if (tau > rise) return null;
  const z = z0 + speed * tau;
  return { x: STONE.x + 0.006 * Math.sin(tau * 5.1 + i), y: STONE.y - 0.004 + 0.004 * Math.cos(tau * 4.3 + 2 * i), z, r: (0.0022 + 0.0018 * r1) * (1 + 0.2 * tau / rise) };
}
