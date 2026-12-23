import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JAR, GLASS, INNER_R, INNER_FLOOR, CORE, LID, TOP, pile } from '../../web/src/pure/jar.js';
import { rng } from '../../web/src/pure/outside.js';

const meta = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
const box = name => meta.colliders.find(c => c.name === name);
const inside = ([x, y], c, pad = 0) => x > c.min[0] - pad && x < c.max[0] + pad && y > c.min[1] - pad && y < c.max[1] + pad;

test('the jar stands on the radiator, at the end of Jessi\'s bed', () => {
  const r = box('radiator'), bed = meta.points.jessi_bed, R = 0.06;
  assert.ok(JAR.at[0] - R > r.min[0] && JAR.at[0] + R < r.max[0], 'along it');
  assert.ok(JAR.at[1] - R > r.min[1] - 0.05 && JAR.at[1] + R < box('glass_e').min[1], 'on its top, short of the glass');
  assert.equal(JAR.at[2], r.max[2]);
  assert.ok(Math.abs(JAR.at[0] - bed[0] - 0.485) < 0.25, 'at the bed\'s end');
});

test('where I stand and where the pets eat are clear floor, in reach, and apart', () => {
  const solid = meta.colliders.filter(c => c.max[2] > 0.05 && c.min[2] < 1.8);
  for (const [name, p, pad] of [['me', JAR.stand, 0.3], ['Pishi', JAR.spots.pishi, 0.15], ['Jessi', JAR.spots.jessi, 0.18]]) {
    assert.equal(p[2], 0, `${name} on the floor`);
    const hit = solid.find(c => inside(p, c, pad));
    assert.ok(!hit, `${name} runs into ${hit?.name}`);
  }
  assert.ok(Math.hypot(JAR.stand[0] - JAR.at[0], JAR.stand[1] - JAR.at[1]) < 0.75, 'the jar in reach');
  assert.ok(Math.hypot(JAR.spots.pishi[0] - JAR.spots.jessi[0], JAR.spots.pishi[1] - JAR.spots.jessi[1]) > 1, 'Pishi runs from Jessi under 0.9 m');
  // The balcony door opens for anyone within its reach; shaking the jar must not open it.
  const door = meta.doors.find(d => d.id === 'balcony');
  for (const p of [JAR.stand, JAR.spots.jessi]) assert.ok(Math.hypot(p[0] - door.at[0], p[1] - door.at[1]) > door.auto + 0.2);
});

test('the treats lie inside the glass in a level heap, well under its shoulder, and the lid sits on the neck', () => {
  const heap = pile(rng(5), 300), wall = Math.min(...GLASS.filter(([, z]) => z > INNER_FLOOR && z < 0.12).map(([r]) => r));
  assert.ok(heap.length > 150 && heap.length < 300, `${heap.length} treats, the heap full before they run out`);
  assert.ok(INNER_R < wall - 0.005, 'the glass is at least 5 mm thick');
  for (const t of heap) {
    assert.ok(Math.hypot(t.x, t.y) + t.s <= INNER_R + 1e-9, 'inside the glass');
    assert.ok(t.z >= INNER_FLOOR && t.z + t.s < 0.11, 'on its floor and under its shoulder');
  }
  // The dark core inside the heap is never seen: treats stand all round it at every height, and over its top.
  for (let z = INNER_FLOOR; z < INNER_FLOOR + CORE.h; z += 0.012) for (let q = 0; q < 8; q++) assert.ok(heap.some(t => t.z >= z - 0.004 && t.z < z + 0.016 && Math.floor((Math.atan2(t.y, t.x) + Math.PI) / (Math.PI / 4)) % 8 === q && Math.hypot(t.x, t.y) > CORE.r), `a gap ${(z * 1000).toFixed(0)} mm up, side ${q}`);
  assert.ok(heap.some(t => Math.hypot(t.x, t.y) < 0.012 && t.z >= INNER_FLOOR + CORE.h - 1e-9), 'covered on top');
  // Level: the outer ring of the heap is about as high as its middle.
  const top = ring => Math.max(...heap.filter(t => ring(Math.hypot(t.x, t.y))).map(t => t.z));
  assert.ok(Math.abs(top(r => r < INNER_R / 2) - top(r => r >= INNER_R / 2)) < 0.02);
  const neck = GLASS[GLASS.length - 1];
  assert.ok(LID < neck[1] && TOP > neck[1], 'the lid closes over the neck');
});
