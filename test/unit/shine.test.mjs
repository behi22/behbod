import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { KINDS, COUNT, WOOD, PAGES, kind } from '../../web/src/pure/shine.js';

const root = new URL('../../', import.meta.url), text = f => readFileSync(new URL(f, root), 'utf8'), reading = text('blender/zones/reading.py');
// Every mesh of a model, with a reader for one of its corners' numbers.
function meshes(zone) {
  const b = readFileSync(new URL(`web/assets/zones/${zone}.glb`, root)), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl)), out = {};
  for (const n of j.nodes) {
    if (n.mesh === undefined) continue;
    const { attributes } = j.meshes[n.mesh].primitives[0];
    const each = (name, size) => {
      const a = j.accessors[attributes[name]], v = j.bufferViews[a.bufferView], wide = { 5121: 1, 5123: 2, 5126: 4 }[a.componentType], count = { SCALAR: 1, VEC2: 2, VEC4: 4 }[a.type];
      return Array.from({ length: a.count }, (_, i) => Array.from({ length: size }, (_, k) => b[{ 1: 'readUInt8', 2: 'readUInt16LE', 4: 'readFloatLE' }[wide]](28 + jl + (v.byteOffset || 0) + (a.byteOffset || 0) + i * (v.byteStride || wide * count) + k * wide)));
    };
    out[n.name] = { has: Object.keys(attributes), each };
  }
  return out;
}

test('every way a thing can shine says all it has to, within what a picture can hold', () => {
  assert.ok(Object.keys(KINDS).every(k => +k < COUNT)); assert.equal(kind(COUNT), KINDS[0]);
  for (const [n, { back, blur, keep, own, deep = 0, even = 0 }] of Object.entries(KINDS)) {
    assert.ok(back.length === 3 && back.every(v => v >= 0 && v < 1), `${n}: back`);
    assert.ok(blur >= 0 && blur <= 9 && keep > 0 && keep <= 1 && own > 0 && own < 1 && deep >= 0 && even >= 0 && even < 1, `${n}: the rest`);
  }
});
test('the corner, the front door and the jade tree ask only for ways to shine that the page knows', () => {
  const asked = [reading, text('blender/zones/jade.py')].flatMap(t => [...t.match(/^FINISH = \{[\s\S]*?\}/m)[0].matchAll(/'(\w+)': \((\d+)/g)]).map(([, name, n]) => [name, +n]);
  assert.ok(asked.length > 15); for (const [name, n] of asked) assert.ok(KINDS[n], name);
  for (const zone of ['reading', 'front_door']) {
    const m = meshes(zone)[`${zone}_baked`], used = new Set(m.each('TEXCOORD_1', 1).flat());
    assert.ok(m.has.includes('NORMAL')); assert.ok([...used].every(n => KINDS[n]), `${zone}: ${[...used]}`); assert.ok(used.has(3), `${zone} has its brass`);
  }
});
test("the grain's picture is laid on at the size it was taken", () => {
  const [, long, wide, mean] = reading.match(/'corner_wood',[^\n]*WALNUT, \(([\d.]+), ([\d.]+)\), \(\d+, \d+\), ([\d.]+)\)/);
  assert.deepEqual([+long, +wide, +mean], [WOOD.long, WOOD.wide, WOOD.mean]); assert.ok(PAGES > 0.0005 && PAGES < 0.004);
  for (const n of ['room', 'glass', 'wood']) assert.ok(existsSync(new URL(`web/assets/zones/corner_${n}.webp`, root)), n);
});
test("the shelves' and the corner's thin lines, bands, gaps and what lies flat carry a colour for afar, the broad faces none", () => {
  for (const zone of ['library', 'secret_door', 'reading']) {
    const codes = meshes(zone)[`${zone}_baked`].each('_FAR', 1).flat(), share = ask => codes.filter(ask).length / codes.length;
    for (const k of [1, 2, 3]) assert.ok(share(c => (c & 3) === k) > 0.002, `${zone}: ${k}`);
    assert.ok(share(c => c && !(c & 3)) > 0.002, `${zone}: flat`); assert.ok(share(c => !c) > 0.1, `${zone}: the broad faces`);
  }
});
test("the range's side of the doorway carries its grain in metres along the wood", () => {
  for (const zone of ['library', 'secret_door']) { const metres = meshes(zone)[`${zone}_grain`].each('TEXCOORD_1', 2).flat(); assert.ok(Math.max(...metres) - Math.min(...metres) > 1.5, zone); }
});
test('the world file says where the picture of the room was taken, inside the walls it is laid on', () => {
  const { shine } = JSON.parse(text('web/assets/world.json')), b = readFileSync(new URL('web/assets/zones/reading.glb', root)), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)));
  for (let k = 0; k < 3; k++) assert.ok(shine.low[k] < shine.from[k] && shine.from[k] < shine.high[k]);
  const lamp = j.nodes.find(n => n.name === 'read_lamp_bulb'), { min, max } = j.accessors[j.meshes[lamp.mesh].primitives[0].attributes.POSITION], [x, y, z] = min.map((v, k) => (v + max[k]) / 2 + (lamp.translation?.[k] || 0));
  assert.ok(Math.hypot(x - shine.bulb[0], -z - shine.bulb[1], y - shine.bulb[2]) < 0.03, `the bulb is at ${[x, -z, y]}`);
});
