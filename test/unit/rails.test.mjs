import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { pictureOf } from '../../web/src/pure/railstars.js';

// The mezzanine's railing and the stairs' (blender/zones/rails.py) against the house as it is walked, in Blender's metres.
const here = f => fileURLToPath(new URL(f, import.meta.url));
const all = spawnSync(process.env.PYTHON || 'python', [here('./rails.py'), here('../../blender')], { encoding: 'utf8' });
assert.equal(all.status, 0, all.stderr);
const got = JSON.parse(all.stdout), W = JSON.parse(readFileSync(here('../../web/assets/world.json'), 'utf8'));
const turned = ([x, y, z]) => [x, z, -y];
const steps = W.floors.filter(f => f.min[0] === 0.15 && f.max[0] === 1.35).sort((a, b) => a.z - b.z);
const guards = W.colliders.filter(c => /^(mezz_rail_[ne]|stair_rail\d+)$/.test(c.name));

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

test('nothing of it reaches past what already stops a visitor: at most 4 cm, less than a shoe', () => {
  assert.equal(guards.length, 6);
  const near = 0.04, top = 0.12;
  assert.ok(got.pieces.length > 100 && got.stars.length > 200, `${got.pieces.length} and ${got.stars.length} pieces`);
  for (const [mat, x0, y0, z0, x1, y1, z1] of [...got.pieces, ...got.stars]) {
    const held = guards.some(g => x0 > g.min[0] - near && x1 < g.max[0] + near && y0 > g.min[1] - near && y1 < g.max[1] + near && z1 < g.max[2] + top)
      || (x0 > 1.30 - near && x1 < 1.35 + near && y0 > 4.44 - near && y1 < 8.34 && z0 > 0);      // a long piece spans the stairs' four
    assert.ok(held, `${mat} from ${[x0, y0, z0].map(v => v.toFixed(3))} to ${[x1, y1, z1].map(v => v.toFixed(3))}`);
  }
});

test('every pane of glass is held in wood on all four sides: no bare edge shows, and it stops short of the stars', () => {
  assert.equal(got.panes.length, 8 + 4 + 4);
  const wood = got.pieces.filter(p => p[0] === 'walnut');
  for (const pane of got.panes) for (const [i, a] of pane.entries()) {
    const b = pane[(i + 1) % 4];
    for (const k of [0.05, 0.5, 0.95]) {
      const p = a.map((v, j) => v + (b[j] - v) * k);
      assert.ok(wood.some(w => p.every((v, j) => v > w[1 + j] - 1e-6 && v < w[4 + j] + 1e-6)), `a bare edge at ${p.map(v => v.toFixed(3))}`);
    }
  }
});

test('the page is told where the stars run: every star lies on one of the three stretches of its flat picture', () => {
  assert.equal(W.railing.length, 3);
  const picture = pictureOf(W.railing.map(r => ({ from: turned(r.from), to: turned(r.to), out: turned(r.out), tall: r.tall }))), at = [0, 0, 0], seen = new Set();
  for (const [mat, x0, y0, z0, x1, y1, z1] of got.stars) {
    const r = picture.place(...turned([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]), at);
    seen.add(r);
    assert.ok(at[0] > r.x && at[0] < r.x + r.w && Math.abs(at[1] - r.y - r.h / 2) < 1 && Math.abs(at[2]) < 0.5, `${mat} at ${at}`);
  }
  assert.equal(seen.size, 3);
});
