import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SPOT } from '../../web/src/pure/lamps.js';
import { makeInteract } from '../../web/src/pure/interact.js';

// The entry and hall as built (walkthrough step 2): every thing by the door answers on its own, the ways in are open.
const WORLD = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
const spot = id => (id === SPOT.id ? SPOT : WORLD.interact.find(i => i.id === id));
const col = name => WORLD.colliders.find(c => c.name === name);
const wall = name => WORLD.walls.find(w => w.name === name);
const gap = (a, b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) - a.r - b.r;
const BY_DOOR = ['mailbox', 'light_switch', 'about', 'resume', 'guestbook'];

test('each thing by the door answers on its own: no two of their prompt circles touch', () => {
  for (const [i, a] of BY_DOOR.entries()) {
    for (const b of BY_DOOR.slice(i + 1)) assert.ok(gap(spot(a), spot(b)) >= 0.08, `${a} and ${b}: ${gap(spot(a), spot(b)).toFixed(3)}`);
  }
  const it = makeInteract([...WORLD.interact, { ...SPOT }]);
  for (const id of BY_DOOR) {
    const s = spot(id);
    assert.equal(it.nearest({ x: s.at[0], y: 0, z: -s.at[1] })?.id, id);
  }
});

test('the GitHub frame is gone and the mailbox hangs in the middle of its wall, its plate painted', () => {
  assert.equal(WORLD.screens.qr, undefined);
  assert.equal(wall('qr'), undefined);
  const from = col('front_door').max[0] + 0.07, to = col('wall_entry').min[0], box = wall('mailbox');
  assert.ok(Math.abs((box.u[0] + box.u[1]) / 2 - (from + to) / 2) < 0.005, `${box.u} between ${from} and ${to}`);
  assert.ok(WORLD.screens.mailbox);
  assert.ok(col('mailbox'), 'you cannot walk into it');
});

test('the guestbook is signed from its page side, in the hall, clear of the holiday desk', () => {
  const g = col('guestbook'), s = spot('guestbook');
  assert.ok(s.at[0] - g.max[0] > 0.3 && s.at[1] > g.min[1] && s.at[1] < g.max[1], JSON.stringify(s.at));
  assert.ok(g.min[1] - col('holiday_table').max[1] > 0.4);
});

test('the ways in are open: to the library past the plant, and past the fish tank by BH-22\'s dock', () => {
  const plant = col('entry_plant'), tank = col('aquarium');
  assert.ok(plant.min[1] - col('wall_entry').max[1] >= 1.0, `${(plant.min[1] - col('wall_entry').max[1]).toFixed(2)} m to the library`);
  assert.ok(plant.min[0] >= tank.max[0], 'the plant stands at the tank\'s end, not in front of it');
  // Along the tank's north face, from its west end: how much stays free of BH-22's prompt, 1.1 m round it, while it is
  // docked.
  const edge = tank.max[1], [dx, dy] = WORLD.points.bh22_dock;
  const free = tank.min[0] - (Math.abs(dy - edge) < 1.1 ? dx + Math.sqrt(1.1 ** 2 - (dy - edge) ** 2) : -Infinity);
  assert.ok(free >= 1.5, `${free.toFixed(2)} m free`);
});

// Regression: the dock had a greeting of its own, offered with BH-22 out on its rounds.
test('the residents are greeted where they are, never at a place of theirs', () => {
  assert.deepEqual(WORLD.interact.filter(i => /^(bh22|pishi|jessi)|BH-22|Pishi|Jessi/.test(`${i.id} ${i.label}`)).map(i => i.id), []);
});

test('no painted surface promises something to come', () => {
  const src = readFileSync(new URL('../../web/panels.js', import.meta.url), 'utf8');
  for (const bad of [/coming soon/i, /server is built/i, /'soon'/i, /not yet/i]) assert.ok(!bad.test(src), String(bad));
});

test('the baked models carry no normals, every other piece keeps its own, and each file is whole', () => {
  const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, COUNT = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  for (const zone of ['entry', 'entry_soft', 'shell', 'lounge']) {
    const b = readFileSync(new URL(`../../web/assets/zones/${zone}.glb`, import.meta.url));
    assert.equal(b.readUInt32LE(8), b.length, zone);
    const jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.readUInt32LE(20 + jl);
    assert.equal(j.buffers[0].byteLength, bin, zone);
    for (const v of j.bufferViews) assert.ok((v.byteOffset ?? 0) % 4 === 0 && (v.byteOffset ?? 0) + v.byteLength <= bin, zone);
    for (const a of j.accessors) {
      const v = j.bufferViews[a.bufferView], el = SIZE[a.componentType] * COUNT[a.type];
      assert.ok((a.byteOffset ?? 0) + (a.count - 1) * (v.byteStride ?? el) + el <= v.byteLength, `${zone} accessor`);
    }
    const prims = j.meshes.flatMap(m => m.primitives), baked = p => j.materials[p.material].name.endsWith('_baked');
    assert.ok(prims.some(baked), zone);
    for (const p of prims) assert.equal('NORMAL' in p.attributes, !baked(p), `${zone} ${j.materials[p.material].name}`);
  }
});
