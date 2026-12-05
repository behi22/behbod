import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampAt, keyTo, slot, nearestFirst } from '../../web/src/pure/gameflow.js';

test('the arrows step one game, Home and End go to the ends, and the ends stop rather than wrap', () => {
  assert.equal(keyTo(4, 'ArrowRight', 20), 5);
  assert.equal(keyTo(4, 'ArrowLeft', 20), 3);
  assert.equal(keyTo(0, 'ArrowLeft', 20), 0);
  assert.equal(keyTo(19, 'ArrowRight', 20), 19);
  assert.equal(keyTo(7, 'Home', 20), 0);
  assert.equal(keyTo(7, 'End', 20), 19);
  for (const k of ['Enter', ' ', 'Escape', 'Tab', 'ArrowUp', 'ArrowDown', 'e', 'KeyE']) assert.equal(keyTo(7, k, 20), null, k);
  assert.equal(clampAt(-3, 20), 0);
  assert.equal(clampAt(25, 20), 19);
  assert.equal(keyTo(0, 'ArrowRight', 1), 0);
});

test('the chosen cover faces you in front; the others turn to face it, further back and lower in the stack the further away', () => {
  assert.deepEqual(slot(0), { x: 0, z: 40, turn: 0, layer: 100, shown: true });
  for (let d = 1; d <= 8; d++) {
    const r = slot(d), l = slot(-d);
    assert.equal(r.x, -l.x); assert.equal(r.z, l.z); assert.equal(r.turn, -l.turn); assert.equal(r.layer, l.layer);
    assert.ok(r.x > 0 && r.turn < 0 && r.z < 0, `d ${d}`);
    if (d > 1) { const n = slot(d - 1); assert.ok(r.x > n.x && r.z < n.z && r.layer < n.layer, `d ${d}`); }
    assert.equal(r.shown, d <= 5);
  }
  assert.ok(slot(1).x >= 60, 'the next cover clears most of the chosen one');
});

test('covers paint nearest first, the left one before the right at the same distance', () => {
  assert.deepEqual(nearestFirst(3, 7), [3, 2, 4, 1, 5, 0, 6]);
  assert.deepEqual(nearestFirst(0, 4), [0, 1, 2, 3]);
  assert.deepEqual(nearestFirst(19, 20).slice(0, 3), [19, 18, 17]);
  assert.equal(new Set(nearestFirst(9, 20)).size, 20);
});
