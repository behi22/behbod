import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// The mezzanine's railing and the stairs' (blender/zones/rails.py) against the house as it is walked, in Blender's metres.
const here = f => fileURLToPath(new URL(f, import.meta.url));
const run = (...more) => spawnSync(process.env.PYTHON || 'python', [here('./rails.py'), here('../../blender'), ...more], { encoding: 'utf8' });
const all = run();
assert.equal(all.status, 0, all.stderr);
const got = JSON.parse(all.stdout), W = JSON.parse(readFileSync(here('../../web/assets/world.json'), 'utf8'));
const steps = W.floors.filter(f => f.min[0] === 0.15 && f.max[0] === 1.35).sort((a, b) => a.z - b.z);
const guards = W.colliders.filter(c => /^(mezz_rail_[ne]|stair_rail\d+)$/.test(c.name));
const looks = Object.entries(got.looks);

test('the handrail runs parallel to the steps and meets the level one at the corner post', () => {
  assert.equal(steps.length, 16);
  const [a, b] = got.rail, at = y => a[2] + (b[2] - a[2]) * (y - a[1]) / (b[1] - a[1]);
  const over = steps.map(s => at(s.max[1]) - s.z);
  for (const o of over) assert.ok(Math.abs(o - over[0]) < 0.001, `over the noses: ${over.map(v => v.toFixed(3))}`);
  assert.ok(over[0] > 0.8 && over[0] < 0.97, `${over[0]} m over the steps`);
  got.corner[0].forEach((v, i) => assert.ok(Math.abs(v - got.corner[1][i]) < 1e-6, `${got.corner}`));
});

test('every post stands on a floor or a step, at its height', () => {
  assert.equal(got.posts.length, 9 + 5 + 4);
  for (const [x, y, z] of got.posts) {
    const under = W.floors.filter(f => x > f.min[0] && x < f.max[0] && y > f.min[1] && y < f.max[1] && Math.abs(f.z - z) < 0.001);
    assert.ok(under.length, `the post at ${x.toFixed(2)}, ${y.toFixed(2)} stands at ${z}`);
  }
});

test('no look reaches past what already stops a visitor: at most 4 cm, less than a shoe', () => {
  assert.equal(guards.length, 6);
  const near = 0.04, top = 0.12;
  for (const [name, { pieces }] of looks) {
    assert.ok(pieces.length > 100, name);
    for (const [mat, x0, y0, z0, x1, y1, z1] of pieces) {
      const held = guards.some(g => x0 > g.min[0] - near && x1 < g.max[0] + near && y0 > g.min[1] - near && y1 < g.max[1] + near && z1 < g.max[2] + top)
        || (x0 > 1.30 - near && x1 < 1.35 + near && y0 > 4.44 - near && y1 < 8.34 && z0 > 0);      // a long piece spans the stairs' four
      assert.ok(held, `${name}: ${mat} from ${[x0, y0, z0].map(v => v.toFixed(3))} to ${[x1, y1, z1].map(v => v.toFixed(3))}`);
    }
  }
});

test('without a word the house is built as it was, and a word nobody knows stops the build', () => {
  assert.equal(JSON.parse(run('other=1').stdout), 'today');
  assert.equal(JSON.parse(run('rail=girih').stdout), 'girih');
  const bad = run('rail=wood');
  assert.ok(bad.status !== 0 && /rail=wood/.test(bad.stderr), bad.stderr);
});
