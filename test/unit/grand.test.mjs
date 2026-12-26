import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHINE, WOOD, strings, hinge } from '../../web/src/pure/grand.js';
import { keyboard, topOf } from '../../web/src/pure/pianokeys.js';
import { onPath } from '../../web/src/pure/sitway.js';

const { grand, interact, points: points_ } = JSON.parse(readFileSync('web/assets/world.json')), way = JSON.parse(readFileSync('web/assets/sitposes.json')).families.piano;
test('every note has its strings, one low down, then two, then three, over the bridge and onto their pins', () => {
  const s = strings(grand.strings), rows = Array.from({ length: s.length / 8 }, (_, i) => [...s.subarray(i * 8, i * 8 + 8)]);
  const count = 8 + 12 * 2 + 68 * 3; assert.equal(grand.strings.length, 88); assert.equal(rows.length, count * 5);
  for (let i = 0; i < rows.length; i += 5) {
    const [a, b, c] = rows.slice(i, i + 3), same = (p, q) => p.slice(3, 6).every((v, k) => Math.abs(v - q[k]) < 1e-6);
    assert.ok(same(a, b) && same(b, c), 'the three lengths of a string meet');
    assert.ok(rows.slice(i, i + 5).every(r => r.every(Number.isFinite) && r[2] > 0.84 && r[5] > 0.84 && r[2] < 0.9 && r[5] < 0.9), 'above the iron frame and under the lid');
  }
});
test('every finish the model names is one the page has', () => {
  const kinds = ['grand', 'monstera', 'tankstand'].flatMap(f => [...readFileSync(`blender/zones/${f}.py`, 'utf8').matchAll(/'(?:(?:gr|pp|ts)_\w+|paper)': \((\d+),/g)].map(m => +m[1]));
  kinds.push(+/^EDGE = (\d)/m.exec(readFileSync('blender/lib/finish.py', 'utf8'))[1]);
  assert.ok(kinds.length >= 36 && kinds.every(k => SHINE[k]) && SHINE.every((_, k) => kinds.includes(k)));
});
test('the walnut carries where its grain runs, so that the picture of it lies on the lid and round the case at its true size', () => {
  const b = readFileSync('web/assets/zones/grand.glb'), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  const at = j.meshes.find(m => m.name.startsWith('grand_baked')).primitives[0].attributes, of = (i, read, size) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], s = (v.byteOffset || 0) + (a.byteOffset || 0); return k => Array.from({ length: 3 + (size === 1) }, (_, c) => bin[read](s + k * (size === 1 ? 4 : 12) + c * size)); };
  const place = of(at.POSITION, 'readFloatLE', 4), told = of(at.TEXCOORD_1, 'readUInt8', 1), [gx, , gz] = grand.at, count = [0, 0]; let marks = 0;
  for (let i = 0; i < j.accessors[at.POSITION].count; i++) {
    const [kind, part, lo, hi] = told(i), p = place(i), run = (lo + 256 * hi) / 8192;
    if (kind === 2) { count[0]++; assert.ok(Math.abs(Math.hypot(p[0] - gx + 0.755, p[1] - gz - 0.9825) - run) < 0.04 && run < WOOD.wide, 'on the lid: how far from its hinges'); }
    else if (kind === 8) { count[1]++; assert.ok(run > 0.1 && run < 7.9 && p[1] - gz > 0.6 && p[1] - gz < 1); }
    else if (lo + 256 * hi > 0) { marks++; assert.ok(!(part > 0 && part < 89) && lo & 3); }
  }
  assert.ok(count[0] > 50 && count[1] > 50 && marks > 5000, `${count} ${marks}`);
});
test('the light on a key lies on the flat top of that very key of the model, all 88 of them, and turns about the same axle', () => {
  const b = readFileSync('web/assets/zones/grand.glb'), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  const at = j.meshes.find(m => m.name.startsWith('grand_baked')).primitives[0].attributes, of = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView]; return [(v.byteOffset || 0) + (a.byteOffset || 0), v.byteStride, a.count]; };
  const [p0, ps = 12, count] = of(at.POSITION), [t0, ts = 4] = of(at.TEXCOORD_1), points = new Map(), [px, py, z0] = points_.piano_seat;
  for (let i = 0; i < count; i++) {
    const part = bin.readUInt8(t0 + i * ts + 1); if (part < 1 || part > 88) continue;
    const p = [0, 4, 8].map(k => bin.readFloatLE(p0 + i * ps + k)); if (!points.has(part)) points.set(part, []);
    points.get(part).push([p[0] - px, p[1] - z0 - 0.7635, p[2] + py + 0.47]);
  }
  for (const { m, black } of keyboard().keys) {
    const mine = points.get(m - 20), up = Math.max(...mine.map(p => p[1])), flat = mine.filter(p => p[1] > up - 0.0012), span = k => [Math.min(...flat.map(p => p[k])), Math.max(...flat.map(p => p[k]))];
    const [l, r, far, near, high] = topOf(m), [x0, x1] = span(0), [z1, z2] = span(2);
    assert.ok(Math.abs(high - up) < 3e-4, `${m}: as high as its key, ${high} ${up}`);
    assert.ok(l > x0 - 2e-4 && r < x1 + 2e-4 && r - l > (x1 - x0) * 0.9, `${m}: ${l} to ${r} on ${x0} to ${x1}`);
    assert.ok(far > z1 && near < z2 + 2e-4 && near > z2 - 0.003, `${m}: ends at ${near} of ${z2}${black ? ', black' : ''}`);
  }
  const { drop, y, z } = hinge(grand), low = Math.sin(drop) * (-(py + 0.47) + 0.16 - z); assert.ok(y < z0 + 0.7635 && low > 0.009 && low < 0.0105, `the front goes ${low} down`);
});
test('the way to the piano begins where I stand at the end of its bench and ends on it, the bench pulled in', () => {
  const it = interact.find(i => i.id === 'piano'), first = onPath(way.path, 0), last = onPath(way.path, 1), hip = way.hip.map(v => v * 0.9);
  assert.deepEqual(last, [0, 0, 1]); assert.equal(first[2], 0);
  // Facing north: out to his left is west, ahead is north.
  assert.ok(Math.abs(it.seat[0] - first[0] - it.at[0]) < 0.002 && Math.abs(it.seat[1] + hip[1] + first[1] - it.at[1]) < 0.002, 'it begins at the stand point');
  let was = first; for (let i = 1; i <= 90; i++) { const now = onPath(way.path, i / 90); assert.ok(now[2] >= was[2] && Math.hypot(now[0] - was[0], now[1] - was[1]) < 0.035); was = now; }
});
