import test from 'node:test';
import assert from 'node:assert/strict';
import { fade, underShoe } from '../../web/src/pure/shade.js';

test('a soft shadow is darkest in the middle, only ever fades outward and is gone at its rim with no edge to see', () => {
  assert.equal(fade(0), 1); assert.equal(fade(1), 0); assert.equal(fade(1.2), 0);
  for (let u = 0.02; u <= 1; u += 0.02) assert.ok(fade(u) <= fade(u - 0.02));
  assert.ok(fade(0.7) < 0.15, 'most of it is gone well before the rim');
  assert.ok(fade(0.95) < 0.002, 'the last of it fades too slowly to draw a circle');
});

test('a shoe on the ground has its whole shadow, and one lifted in a step or a jump loses it', () => {
  assert.equal(underShoe(0.077), 1); assert.equal(underShoe(0.09), 1);
  assert.ok(underShoe(0.15) > 0.5 && underShoe(0.15) < 0.75);
  assert.equal(underShoe(0.25), 0); assert.equal(underShoe(1), 0); assert.equal(underShoe(-0.02), 1);
});
