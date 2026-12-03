import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TIPS, tipFor, SIT, HEIGHT } from '../../web/src/pure/tips.js';
import { makeInteract } from '../../web/src/pure/interact.js';

const meta = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
const items = makeInteract(meta.interact).items;

test('every thing in the house to use has a point for its prompt', () => {
  const missing = items.filter(it => !tipFor(it)).map(it => it.id);
  assert.deepEqual(missing, []);
});

test('no entry in the table is for a thing that is not there', () => {
  const ids = new Set(items.map(it => it.id));
  assert.deepEqual(Object.keys(TIPS).filter(id => !ids.has(id)), []);
});

test('each point is on its thing: near where you stand, above the floor, below the ceiling', () => {
  for (const it of items) {
    const t = tipFor(it), away = Math.hypot(t.x - it.x, t.z - it.z), up = t.y - it.y;
    assert.ok(away <= 2.8, `${it.id} is ${away.toFixed(2)} m from its spot`);
    assert.ok(up >= 0.3 && up <= 2.6, `${it.id} is ${up.toFixed(2)} m up`);
  }
});

test('a seat points just above its cushion', () => {
  const sofa = items.find(it => it.seat);
  assert.deepEqual(tipFor(sofa), { x: sofa.seat[0], y: sofa.seat[2] + SIT, z: -sofa.seat[1] });
});

test('the animals and the ball are aimed at where they are now, BH-22 at his dock only by the dock', () => {
  assert.deepEqual(tipFor({ id: 'pishi', x: 1, y: 0, z: 2 }), { x: 1, y: HEIGHT.pishi, z: 2 });
  assert.deepEqual(tipFor({ id: 'bh22', x: 3, y: 0.45, z: -1 }), { x: 3, y: 0.45 + HEIGHT.bh22, z: -1 });
  const dock = items.find(it => it.id === 'bh22');
  assert.deepEqual(tipFor(dock), { x: dock.x - 1, y: dock.y + 0.5, z: dock.z });
  assert.equal(tipFor({ id: 'keepy', at: [0, 0, 0], x: 2, y: 0.1, z: 3, moving: true }).y, 0.1 + 0.35);
});

test('a thing made in code can carry its own point, and one without any gives none', () => {
  assert.deepEqual(tipFor({ id: 'x', at: [1, 2, 0], x: 1, y: 0, z: -2, tip: [0, 1, 1.2] }), { x: 1, y: 1.2, z: -3 });
  assert.deepEqual(tipFor({ id: 'y', at: [1, 2, 0], x: 1, y: 0, z: -2, mark: { x: 4, y: 1, z: 5 } }), { x: 4, y: 1, z: 5 });
  assert.equal(tipFor({ id: 'nothing', at: [0, 0, 0], x: 0, y: 0, z: 0 }), null);
  assert.equal(tipFor(null), null);
});
