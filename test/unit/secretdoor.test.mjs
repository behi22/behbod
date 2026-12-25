import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLICK, OFF, TIP, inItsWay, isClear, lasts, makeMotion, parts, pickWay, stands, tipped, prompt } from '../../web/src/pure/secretdoor.js';
import { tipFor } from '../../web/src/pure/tips.js';
import { makeNav } from '../../web/src/pure/nav.js';

const fresh = () => JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
const DOOR = fresh().doors.find(d => d.id === 'secret'), WAYS = ['a', 'b'], FRAME = 1 / 60;
const steps = way => Array.from({ length: Math.ceil(lasts(way) * 240) + 1 }, (_, i) => i / 240);

test('either way it starts and stops softly, never jumps, and never goes back on itself', () => {
  for (const way of WAYS) {
    const far = way === 'a' ? Math.PI / 2 * 0.93 : Math.abs(DOOR.ways.b.aside);
    let was = stands(way, 0), speed = 0;
    for (const t of steps(way).slice(1)) {
      const at = stands(way, t), v = (at.gone - was.gone) * far * 240;
      assert.ok(at.gone >= was.gone && at.sunk >= was.sunk, `${way} ${t}`);
      assert.ok(v < 1.9 && Math.abs(v - speed) * 240 < 7.5, `${way} at ${t.toFixed(2)} s: ${v.toFixed(2)} m/s`);
      was = at; speed = v;
    }
    assert.deepEqual([stands(way, 0), stands(way, lasts(way))], [{ sunk: 0, gone: 0 }, { sunk: 1, gone: 1 }]);
  }
});

test('the red book leans out, the latch clicks, and it is back in its row before the case goes anywhere', () => {
  assert.equal(tipped(0), 0);
  assert.equal(tipped(TIP.up), 1);
  assert.ok(CLICK >= TIP.up && CLICK <= TIP.stay);
  for (const way of WAYS) {
    assert.ok(parts(way).sink[0] >= CLICK, `${way}: nothing moves before the click`);
    for (const t of steps(way)) assert.ok(tipped(t) < 0.02 || stands(way, t).gone < 0.002, `${way} ${t}`);
  }
});

test('sliding, it is back behind its neighbour\'s frame before it goes aside', () => {
  const { sink, aside } = DOOR.ways.b, front = DOOR.at[1] + 0.1;
  for (const t of steps('b')) { const { sunk, gone } = stands('b', t); assert.ok(Math.abs(aside) * gone < 0.03 || front - sink * sunk < 0.146, `${t}`); }
});

test('it goes on into the range, never into the room', () => {
  assert.ok(DOOR.ways.a.sink > 0 && DOOR.ways.b.sink > 0 && DOOR.ways.a.turn < 0 && DOOR.ways.a.pivot[0] < DOOR.at[0]);
  // Turned about its back west corner, no part of it comes further north than it was.
  const [px, py] = DOOR.ways.a.pivot, x1 = 2 * DOOR.at[0] - px, y1 = 2 * DOOR.at[1] - py;
  for (const t of steps('a')) {
    const { sunk, gone } = stands('a', t), a = DOOR.ways.a.turn * gone * Math.PI / 180;
    for (const [x, y] of [[px, py], [x1, py], [px, y1], [x1, y1]]) assert.ok(py - DOOR.ways.a.sink * sunk + (x - px) * Math.sin(a) + (y - py) * Math.cos(a) <= y1 + 1e-6, `${t}`);
  }
});

const run = (m, secs, held = () => false, each = () => {}) => { for (let i = 0; i < secs * 60; i++) { m.tick(FRAME, held(i * FRAME)); each(m); } };

test('it opens and shuts in its own time, and a pull half way turns it round without a jump', () => {
  for (const way of WAYS) {
    const m = makeMotion(way);
    assert.ok(m.still && m.k === 0);
    m.toggle(); run(m, lasts(way) + 0.05);
    assert.ok(m.open && m.still && m.k === 1 && m.book === 0);
    m.toggle(); run(m, lasts(way) + 0.05);
    assert.ok(!m.open && m.still && m.k === 0);
    m.toggle(); run(m, 1.4);
    let was = m.t;
    m.toggle();
    run(m, 4, undefined, q => { assert.ok(Math.abs(q.t - was) < 0.02, `${way}: ${q.t - was}`); was = q.t; });
    assert.ok(m.still && m.k === 0 && m.book === 0);
    // Turned round while the book is out, it goes back in and does not come out again.
    m.toggle(); run(m, 0.35); assert.ok(m.book > 0.9); m.toggle(); let book = m.book;
    run(m, 2, undefined, q => { assert.ok(q.book <= book); book = q.book; });
    assert.equal(book, 0);
  }
});

test('it waits for whoever stands in its way and goes on when they are gone', () => {
  for (const way of WAYS) {
    const m = makeMotion(way);
    m.toggle(); run(m, 3); m.toggle();
    run(m, 5, t => t > 0.3); const at = m.t;
    assert.ok(at > 0.5 && !m.still);
    run(m, 1, () => true); assert.equal(m.t, at);
    run(m, 4); assert.ok(m.still && m.k === 0);
  }
});

test('in its way: the doorway while it shuts, the range side while it opens, never me at the red book or walking in after it', () => {
  const at = DOOR.at, late = lasts('a'), here = (x, y, z = 0) => [x, y, z];
  assert.ok(inItsWay('a', 1, false, at, here(8.1, 0.1)) && inItsWay('b', 1, false, at, here(8.1, -0.6)));
  assert.ok(inItsWay('a', 1, true, at, here(8.1, -0.6)));
  assert.ok(!inItsWay('a', late, true, at, here(8.1, 0.1)) && !inItsWay('b', late, true, at, here(8.1, 0.1)));
  for (const open of [true, false]) for (const p of [here(8.1, 0.95), here(8.1, 0.68), here(7.2, 0.6), here(9, -0.5), here(8.1, -1.4), here(8.1, 0.1, 3)]) assert.ok(!inItsWay('b', 0.2, open, at, p), String(p));
});

test('of the two ways the page keeps the one asked for, and what stands in the range only when it swings there', () => {
  for (const [asked, way, leaf] of [['a', 'a', true], ['b', 'b', false], [null, 'b', false], ['constructor', 'b', false]]) {
    const meta = fresh();
    assert.equal(pickWay(meta, asked), way);
    assert.equal(meta.colliders.some(c => c.name === 'secret_leaf'), leaf, String(asked));
    const from = [8.1, 2, 0], to = [8.1, -2.5, 0], shut = makeNav(meta, { off: OFF.shut }), open = makeNav(meta, { off: OFF.open });
    assert.ok(!shut.path(from, to) && open.path(from, to), `${way}: one walks through when it is open, and only then`);
  }
  assert.equal(pickWay({ doors: [{ id: 'secret' }], colliders: [] }, 'a'), null);
});

test('one can walk in well before it has come to rest', () => {
  for (const way of WAYS) { const t = steps(way).find(q => isClear(way, q)); assert.ok(t < 1.95 && t > 1.2, `${way}: ${t}`); }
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
