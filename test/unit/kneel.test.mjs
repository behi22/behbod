import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIES, LEGS, kneelAt } from '../../web/src/pure/kneel.js';
import { kneesTo, crouchTo } from '../../web/src/pure/petted.js';
import { reach } from '../../web/src/pure/ik.js';

const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), ways = Object.keys(FAMILIES).flatMap(f => Array.from({ length: 61 }, (_, i) => [f, i / 60]));
// My thigh and my shin, and my hip joints from the middle of my hips as they tip forward.
const THIGH = 0.385, SHIN = 0.413;
function knee(P, side) {
  const f = side > 0 ? P.left : P.right, hip = [P.hips[0] + 0.1 * side, P.hips[1] + 0.02, P.hips[2]], down = [hip[0], hip[1] - THIGH, hip[2]];
  return reach(hip, down, [hip[0], down[1] - SHIN, hip[2]], f.ankle, f.knee);
}

test('going down on my knees my right foot stays where it is and no leg is stretched', () => {
  for (const [f, k] of ways) {
    const P = kneelAt(k, f);
    assert.ok(far(P.right.ball, kneelAt(0, f).right.ball) < 1e-9, `${f} ${k}`);
    assert.ok(Math.abs(far(P.right.ankle, P.right.ball) - 0.144) < 1e-3 && far(P.left.ankle, P.left.ball) < 0.15, `${f} ${k}: a foot is as long as it is`);
    for (const s of [1, -1]) assert.ok(knee(P, s).short < 0.006, `${f} ${k} ${s}: ${knee(P, s).short}`);
  }
});

test('my knees come down on the floor and never go into it', () => {
  for (const [f, k] of ways) for (const s of [1, -1]) assert.ok(knee(kneelAt(k, f), s).mid[1] > 0.06, `${f} ${k} ${s}: ${knee(kneelAt(k, f), s).mid[1]}`);
  const on = (f, s) => knee(kneelAt(1, f), s).mid[1] < 0.11;
  assert.ok(on('Floor', -1) && !on('Floor', 1) && on('Seat', -1) && on('Seat', 1) && !on('Bend', 1) && !on('Bend', -1));
});

test('it is one even movement, there and back', () => {
  for (const f of Object.keys(FAMILIES)) for (const part of [P => P.hips, P => P.left.ankle, P => P.right.ankle, P => [P.pelvis, P.back]]) {
    const at = i => part(kneelAt(i / 120, f)), speeds = Array.from({ length: 120 }, (_, i) => far(at(i + 1), at(i)));
    assert.ok(speeds.every((v, i) => Math.abs(v - (speeds[i - 1] || 0)) < 0.005), `${f}: ${Math.max(...speeds.map((v, i) => Math.abs(v - (speeds[i - 1] || 0))))}`);
  }
});

test('on one knee to a pet on the floor, on both to one on a seat, on my feet to one higher up', () => {
  assert.deepEqual([0, 0.2, 0.45, 0.6, 1.25].map(kneesTo), ['Floor', 'Floor', 'Seat', 'Seat', null]);
  assert.ok(crouchTo(0) === 1 && crouchTo(1.2) === 0);
  assert.ok(Object.keys(FAMILIES).every(f => LEGS[f].every(([x, z]) => Math.abs(x) < 0.3 && Math.abs(z) < 0.35)));
});
