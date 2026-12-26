import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// What a merge can lose in the Blender sources without anything looking wrong before the night's bake is over.
const here = f => fileURLToPath(new URL(f, import.meta.url)), SRC = process.env.BLENDER_SRC || here('../../blender');
const run = (...more) => {
  const r = spawnSync(process.env.PYTHON || 'python', [here('./bake.py'), SRC, ...more], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};
const got = run();

test('a strip thinner than a texel is lit like the wall it hangs on, in both ways a map is finished', () => {
  for (const [way, m] of [['finish', got.finish], ['finish_lit', got.lit]]) assert.ok(m.wall > 0.4 && Math.abs(m.strip - m.wall) < 0.02, `${way}: the strip has ${m.strip}, the wall ${m.wall}`);
});

test('the white chair at the desk, lit five times too bright, still shows its shape', () => {
  assert.ok(got.finish.white > 0.7 && got.finish.white < 0.95, `${got.finish.white} of 1`);
});

test('the faces of a zone come in one order however Blender made them, so a saved bake can be finished again', () => {
  for (const o of got.order) assert.deepEqual(o, got.order[0]);
  assert.equal(got.order[0].length, 5);
});

test('a lamp kept for one zone is off for the others, and one kept out of a zone is off for that one', () => {
  assert.deepEqual(got.off, { shell: ['hard'], mezz: ['mine'] });
});

test('a lamp close to what it lights is baked by itself, with all else out and put back after, and added to the rest', () => {
  const { own, during, after, added } = got.alone;
  assert.deepEqual(own, [true, []]);
  assert.deepEqual(during, [[false, true, true], [0, 0, 5]]);
  assert.deepEqual(after, [[false, false, true], [8, 0.4, 5]]);
  assert.deepEqual(added, [0.75, 0.5, 0.5, 1, -1, -1, -1, -1]);
});

test('a zone is written without its normals and the corners only they kept apart, its light at 92, not at the exporter\'s own 75', () => {
  const { quality, welded, at, uv } = got.model;
  assert.equal(quality, 92);
  assert.deepEqual(welded, { has: ['POSITION', 'TEXCOORD_0'], count: 4, at, uv, needs: [] });
});

test('a packed zone puts every corner where it was, and tells the page how to read it', () => {
  const { packed, at, uv } = got.model;
  assert.deepEqual(packed, { has: ['POSITION', 'TEXCOORD_0'], count: 4, at, uv, needs: ['KHR_mesh_quantization'] });
});

test('the Blender sources use no name that nothing gives them, such as an import lost in a merge', () => {
  assert.deepEqual(run('names'), []);
});
