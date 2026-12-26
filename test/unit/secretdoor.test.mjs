import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLICK, GO, LASTS, OFF, SINK, TIP, inItsWay, isClear, makeMotion, pushed, stands, tipped, prompt } from '../../web/src/pure/secretdoor.js';
import { tipFor } from '../../web/src/pure/tips.js';
import { makeNav } from '../../web/src/pure/nav.js';

const fresh = () => JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
const DOOR = fresh().doors.find(d => d.id === 'secret'), FRAME = 1 / 60;
const STEPS = Array.from({ length: Math.ceil(LASTS * 240) + 1 }, (_, i) => i / 240);

test('it starts and stops softly, never jumps, and never goes back on itself', () => {
  let was = stands(0), speed = 0;
  for (const t of STEPS.slice(1)) {
    const at = stands(t), v = (at.gone - was.gone) * Math.abs(DOOR.aside) * 240;
    assert.ok(at.gone >= was.gone && at.sunk >= was.sunk, `${t}`);
    assert.ok(v < 1.9 && Math.abs(v - speed) * 240 < 7.5, `at ${t.toFixed(2)} s: ${v.toFixed(2)} m/s`);
    was = at; speed = v;
  }
  assert.deepEqual([stands(0), stands(LASTS)], [{ sunk: 0, gone: 0 }, { sunk: 1, gone: 1 }]);
});

test('the red book leans out, the latch clicks, and it is back in its row before the case goes anywhere', () => {
  assert.equal(tipped(0), 0);
  assert.equal(tipped(TIP.up), 1);
  assert.ok(CLICK >= TIP.up && CLICK <= TIP.stay && SINK[0] >= CLICK && GO[0] > SINK[0], 'nothing moves before the click');
  for (const t of STEPS) assert.ok(tipped(t) < 0.02 || stands(t).gone < 0.002, `${t}`);
});

test('it goes back into the wall, never into the room, and is behind its neighbour\'s frame before it goes aside', () => {
  const front = DOOR.at[1] + 0.1;
  assert.ok(DOOR.sink > 0 && DOOR.aside < 0);
  // The lining beside it stands 2 mm off.
  for (const t of STEPS) { const { sunk, gone } = stands(t); assert.ok(Math.abs(DOOR.aside) * gone < 0.0015 || front - DOOR.sink * sunk < 0.146, `${t}`); }
});

test('the board in the pocket\'s mouth keeps ahead of the case, never in it, and ends inside the pocket', () => {
  const { box, gap } = DOOR.flap, west = box[3] + gap;
  let was = 0;
  for (const t of STEPS) {
    const { gone } = stands(t), x = pushed(gone, DOOR.aside, gap);
    assert.ok(x <= was && box[3] + x <= west + DOOR.aside * gone + 1e-6, `${t}`);
    was = x;
  }
  assert.equal(pushed(0, DOOR.aside, gap), 0);
  assert.ok(box[0] + was > 6.664, `the pocket ends at 6.664, the board at ${(box[0] + was).toFixed(4)}`);
});

const run = (m, secs, held = () => false, each = () => {}) => { for (let i = 0; i < secs * 60; i++) { m.tick(FRAME, held(i * FRAME)); each(m); } };

test('it opens and shuts in its own time, and a pull half way turns it round without a jump', () => {
  const m = makeMotion();
  assert.ok(m.still && m.k === 0);
  m.toggle(); run(m, LASTS + 0.05);
  assert.ok(m.open && m.still && m.k === 1 && m.book === 0);
  m.toggle(); run(m, LASTS + 0.05);
  assert.ok(!m.open && m.still && m.k === 0);
  m.toggle(); run(m, 1.4);
  let was = m.t;
  m.toggle();
  run(m, 4, undefined, q => { assert.ok(Math.abs(q.t - was) < 0.02, `${q.t - was}`); was = q.t; });
  assert.ok(m.still && m.k === 0 && m.book === 0);
  // Turned round while the book is out, it goes back in and does not come out again.
  m.toggle(); run(m, 0.35); assert.ok(m.book > 0.9); m.toggle(); let book = m.book;
  run(m, 2, undefined, q => { assert.ok(q.book <= book); book = q.book; });
  assert.equal(book, 0);
});

test('it waits for whoever stands in its way and goes on when they are gone', () => {
  const m = makeMotion();
  m.toggle(); run(m, 3); m.toggle();
  run(m, 5, t => t > 0.3); const at = m.t;
  assert.ok(at > 0.5 && !m.still);
  run(m, 1, () => true); assert.equal(m.t, at);
  run(m, 4); assert.ok(m.still && m.k === 0);
});

test('in its way: the doorway while it shuts, the range side while it opens, never me at the red book or walking in after it', () => {
  const at = DOOR.at, here = (x, y, z = 0) => [x, y, z];
  assert.ok(inItsWay(1, false, at, here(8.1, 0.1)) && inItsWay(1, false, at, here(8.1, -0.6)));
  assert.ok(inItsWay(1, true, at, here(8.1, -0.6)));
  assert.ok(!inItsWay(LASTS, true, at, here(8.1, 0.1)));
  for (const open of [true, false]) for (const p of [here(8.1, 0.95), here(8.1, 0.68), here(7.2, 0.6), here(9, -0.5), here(8.1, -1.4), here(8.1, 0.1, 3)]) assert.ok(!inItsWay(0.2, open, at, p), String(p));
});

test('one walks through when it is open, and only then, and nothing of it stands in the range', () => {
  const meta = fresh(), from = [8.1, 2, 0], to = [8.1, -2.5, 0];
  assert.ok(!makeNav(meta, { off: OFF.shut }).path(from, to) && makeNav(meta, { off: OFF.open }).path(from, to));
  assert.ok(!meta.colliders.some(c => c.name === 'secret_leaf'));
  const t = STEPS.find(isClear); assert.ok(t < 1.95 && t > 1.2, `one can walk in well before it has come to rest: ${t}`);
});

test('the sill\'s top under the shut door is darker than under the open one, and nothing else lies in its box', () => {
  const { box, shut } = DOOR.sill;
  assert.ok(box[1] < 0.316 && box[4] > 0.346 && box[5] < 0.0095 && shut.every(v => v > 0 && v < 1));
});

test('the prompt speaks of the red book while it is there, and of the bookcase once the book has gone with it', () => {
  const spot = fresh().interact.find(i => i.id === 'secret'), it = { ...spot, x: spot.at[0], y: spot.at[2], z: -spot.at[1] };
  assert.equal(spot.label, prompt(false).label, 'the world file and the page say the same');
  const shut = tipFor({ ...it, ...prompt(false) }), { min, max } = DOOR.book;
  assert.ok(shut.x > min[0] && shut.x < max[0] && shut.y > min[2] && shut.y < max[2], 'it points at the red book');
  const open = tipFor({ ...it, ...prompt(true) });
  assert.match(prompt(true).label, /^Close/);
  assert.ok(Math.abs(open.x - 8.6) < 0.048 && Math.abs(-open.z - 0.376) < 0.02, `open it points at the board beside the doorway: ${open.x}, ${-open.z}`);
});
