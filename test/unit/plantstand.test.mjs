import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WOOD } from '../../web/src/pure/grand.js';
import { R } from '../../web/src/pure/collide.js';

const meta = JSON.parse(readFileSync('web/assets/world.json'));
// A model's corners in the room (x east, y north, z up) and what each was told (finish.py: tell), and its faces.
function model(name, mesh = m => m.name.startsWith(`${name}_baked`)) {
  const b = readFileSync(`web/assets/zones/${name}.glb`), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  return j.meshes.filter(mesh).map(m => {
    const p = m.primitives[0], at = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView]; return { n: a.count, wide: a.componentType === 5125, o: (v.byteOffset || 0) + (a.byteOffset || 0) }; };
    const P = at(p.attributes.POSITION), T = p.attributes.TEXCOORD_1 === undefined ? null : at(p.attributes.TEXCOORD_1), I = at(p.indices);
    const corners = Array.from({ length: P.n }, (_, i) => [0, 8, 4].map((o, k) => (k === 1 ? -1 : 1) * bin.readFloatLE(P.o + i * 12 + o)));
    return { corners, told: T && corners.map((_, i) => { const o = T.o + i * 4; return { kind: bin[o], run: (bin[o + 2] + 256 * bin[o + 3]) / 8192 }; }),
      faces: Array.from({ length: I.n / 3 }, (_, f) => [0, 1, 2].map(k => (I.wide ? bin.readUInt32LE(I.o + (f * 3 + k) * 4) : bin.readUInt16LE(I.o + (f * 3 + k) * 2)))) };
  });
}
const span = c => [0, 1, 2].map(k => [Math.min(...c.map(p => p[k])), Math.max(...c.map(p => p[k]))]);

test('the plant behind the piano stands on the floor, clear of the wall and of the way between the bench and the wall', () => {
  const [{ corners }] = model('monstera'), [x, y, z] = span(corners), boxes = meta.colliders.filter(c => c.name === 'glass_plant');
  assert.ok(z[0] >= 0 && z[0] < 0.002, `its basket begins ${z[0]} over the floor`);
  assert.ok(x[1] < 21.97 && z[1] < 1.9 && y[0] > 10.8 && y[1] < 12.05, `${x} ${y} ${z}`);
  const [pot, leaves] = boxes;
  assert.equal(boxes.length, 2);
  // BH-22 waters the first box of that name, in its middle.
  assert.ok(corners.filter(p => p[2] < 0.4 && p[2] > 0.1 && (p[0] < pot.min[0] || p[0] > pot.max[0] || p[1] < pot.min[1] || p[1] > pot.max[1])).length === 0, 'the basket is inside its box');
  // I keep my own width off the leaves' box: less than a shoulder of them reaches past it.
  assert.ok(leaves.min[0] - x[0] < 0.1 && leaves.min[0] - R > 20.8 && leaves.min[2] > pot.max[2], `${leaves.min} ${x[0]}`);
});

test('the fish tank stands on its cabinet: no gap, nothing past the glass, and the box that stood there is gone', () => {
  const [{ corners }] = model('tankstand'), [x, y, z] = span(corners), tank = meta.colliders.find(c => c.name === 'aquarium');
  for (const [k, s] of [[0, x], [1, y]]) assert.ok(s[0] >= tank.min[k] - 1e-3 && s[1] <= tank.max[k] + 1e-3, `${k}: ${s}`);
  const inside = p => p[0] > 2.61 && p[0] < 4.59 && p[1] > 4.32 && p[1] < 4.68, over = model('lounge', () => true).flatMap(m => m.corners).filter(inside);
  const from = Math.min(...over.map(p => p[2]));
  assert.ok(z[0] >= 0 && z[0] < 0.002 && from > z[1] && from - z[1] < 0.005, `the cabinet ends at ${z[1]}, the tank begins at ${from}`);
});

test('the grain lies on the cabinet at its true size: up the doors, along the top', () => {
  const [{ corners, told, faces }] = model('tankstand'), seen = [0, 0];
  for (const f of faces) {
    const [a, b, c] = f.map(i => ({ p: corners[i], ...told[i] })), k = [11, 12].indexOf(a.kind);
    if (k < 0 || b.kind !== a.kind || c.kind !== a.kind) continue;
    seen[k]++;
    for (const [u, v] of [[a, b], [b, c]]) {
      const [dx, dy, dz] = u.p.map((q, i) => q - v.p[i]);
      assert.ok(Math.abs(u.run - v.run - (k ? dy + dz : dx + dy)) < 4e-4, 'across the grain');
    }
    assert.ok(a.run < WOOD.wide, 'no board runs over the edge of the picture');
  }
  assert.ok(seen[0] > 100 && seen[1] > 20, seen.join());
});
