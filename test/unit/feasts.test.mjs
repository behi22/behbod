import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLACES, FLAMES, TABLETOP, cutOut } from '../../web/src/pure/persia.js';

const json = b => JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
const file = p => readFileSync(new URL(`../../web/assets/${p}`, import.meta.url));

// The lounge as the page gets it: its baked mesh's places (three's axes) and its triangles.
function lounge() {
  const b = file('zones/lounge.glb'), j = json(b), bin = 20 + b.readUInt32LE(12) + 8;
  const node = j.nodes.find(n => n.name === 'lounge_baked'), prim = j.meshes[node.mesh].primitives[0];
  assert.ok(!node.translation && !node.rotation && !node.scale, 'the baked lounge sits at the house\'s own origin');
  const read = a => {
    const A = j.accessors[a], v = j.bufferViews[A.bufferView], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[A.componentType];
    const at = b.byteOffset + bin + (v.byteOffset || 0) + (A.byteOffset || 0);
    return new T(b.buffer.slice(at, at + A.count * (A.type === 'VEC3' ? 3 : 1) * T.BYTES_PER_ELEMENT));
  };
  const p = read(prim.attributes.POSITION);
  return { index: read(prim.indices), position: { count: p.length / 3, getX: i => p[3 * i], getY: i => p[3 * i + 1], getZ: i => p[3 * i + 2] } };
}
const [w, d] = PLACES.table.size, cz = TABLETOP.y;

test('a holiday table takes away exactly the two books and the bowl, and nothing of the coffee table', () => {
  const { index, position } = lounge(), runs = cutOut(position, index, TABLETOP);
  const gone = new Set(runs.flatMap(([from, n]) => Array.from({ length: n / 3 }, (_, i) => from + i * 3)));
  const middle = i => [0, 1, 2].reduce((s, k) => { const v = index[i + k]; return [s[0] + position.getX(v) / 3, s[1] + position.getY(v) / 3, s[2] + position.getZ(v) / 3]; }, [0, 0, 0]);
  const near = (p, x, z, r) => Math.hypot(p[0] - x, p[2] + z) < r;
  let books = 0, bowl = 0, top = 0;
  for (const i of gone) {
    const p = middle(i);
    if (near(p, 4.545, 10.255, 0.21)) books++; else if (near(p, 4.48, 10.76, 0.1)) bowl++; else assert.fail(`something else was taken from ${p.map(v => v.toFixed(3))}`);
  }
  assert.ok(books > 50 && bowl > 100, `${books} triangles of the books and ${bowl} of the bowl`);
  // What is left over the table's top is only the top itself.
  for (let i = 0; i < index.length; i += 3) {
    if (gone.has(i)) continue;
    const p = middle(i);
    if (p[0] < TABLETOP.min[0] + 0.02 || p[0] > TABLETOP.max[0] - 0.02 || p[2] < TABLETOP.min[1] + 0.02 || p[2] > TABLETOP.max[1] - 0.02 || p[1] < cz - 0.002 || p[1] > cz + 0.2) continue;
    assert.ok(p[1] < cz + 0.002, `left standing on the table at ${p.map(v => v.toFixed(3))}`);
    top++;
  }
  assert.ok(top > 0, 'the table keeps its top');
});

const ON = {
  everyday: ['termeh', 'tray', 'teapot', 'tea_0', 'tea_1', 'sugar', 'vase', 'narcissus', 'hafez', 'khayyam', 'glasses'],
  shelf: ['nard', 'saadi', 'masnavi'],
  yalda: ['quilt', 'termeh', 'fruit', 'loose_pomegranate', 'split_a', 'split_b', 'seeds', 'watermelon', 'slices', 'ajil', 'hafez', 'sweets', 'loose_persimmon', 'teapot', 'tea_0', 'tea_1', 'sugar', 'candlestick_0', 'candlestick_1', 'votive_0', 'votive_1'],
  // The seven that begin with the letter sin, then what goes with them.
  haftsin: ['sabzeh', 'samanu', 'senjed', 'sir', 'sib', 'somaq', 'serkeh', 'termeh', 'mirror', 'candlestick_0', 'candlestick_1', 'eggs', 'fishbowl', 'fish', 'coins', 'hyacinth', 'shahnameh', 'sweets'],
};
// Bytes and triangles each may weigh: a holiday's table is loaded only while its holiday lasts.
const DAILY = [1.5e6, 130000], MOST = { everyday: DAILY, shelf: DAILY, yalda: DAILY, haftsin: [2.1e6, 165000] };
for (const [name, things] of Object.entries(ON)) test(`the ${name} set has everything that belongs to it, in one small file`, () => {
  const b = file(`feasts/${name}.glb`), j = json(b), about = j.scenes[0].extras;
  assert.ok(b.length < MOST[name][0], `${(b.length / 1e6).toFixed(2)} MB`);
  for (const t of things) assert.ok(about.things.includes(t), `${name} has no ${t}`);
  // Candles are for the holidays.
  assert.ok(['everyday', 'shelf'].includes(name) ? !about.flames.length : about.flames.length >= 4 && about.flames.length <= FLAMES);
  // Every flame stands over the cloth, inside the table's edge.
  for (const [x, y, z] of about.flames) assert.ok(Math.abs(x) < w / 2 && Math.abs(y) < d / 2 && z > 0.02 && z < 0.3, `a flame at ${[x, y, z]}`);
  assert.ok(j.extensionsRequired.includes('EXT_meshopt_compression'));
  assert.ok(j.images.every(i => i.mimeType === 'image/webp'));
  const faces = j.meshes.reduce((s, m) => s + m.primitives.reduce((q, p) => q + j.accessors[p.indices].count / 3, 0), 0);
  assert.ok(j.meshes.length <= 6 && faces < MOST[name][1], `${j.meshes.length} meshes, ${faces} triangles`);
  if (name === 'haftsin') { const [x, y, , reach] = about.fish; assert.ok(reach > 0.07 && Math.abs(x) + reach < w / 2 && Math.abs(y) + reach < d / 2); }
});
