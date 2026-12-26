import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hiddenBy } from '../../web/src/pure/mirror.js';

const meta = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
const slab = meta.colliders.find(c => c.name === 'mezz_slab'), { center: [x, y, z], w, h } = meta.screens.mirror;
const corners = [-1, 1].flatMap(a => [-1, 1].map(b => [x + a * w / 2, y, z + b * h / 2]));

test('the mirror upstairs rests while the floor hides it, and never while a corner of it can be seen', () => {
  for (const eye of [[8.1, 4.4, 1.9], [8.1, 0.95, 1.6], [6.2, 3.2, 1.2], [10.5, 3, 2.4]]) assert.ok(hiddenBy(slab, eye, corners), `from the library at ${eye}`);
  for (const eye of [[8.4, 3, 4.6], [8.4, 6.5, 3.5], [2, 5, 3.8], [8.4, 6.5, 2.6]]) assert.ok(!hiddenBy(slab, eye, corners), `from ${eye}`);
  // A line followed step by step says the same, wherever the eye is.
  let hidden = 0, seen = 0;
  for (let ex = 0.5; ex < 14; ex += 0.9) for (let ey = 0.3; ey < 8; ey += 0.7) for (let ez = 0.6; ez < 5; ez += 0.4) {
    if (ez > slab.min[2] && ez < slab.max[2]) continue;
    const through = ([cx, cy, cz]) => { for (let t = 0; t <= 1; t += 0.002) { const p = [ex + (cx - ex) * t, ey + (cy - ey) * t, ez + (cz - ez) * t]; if (p.every((v, a) => v > slab.min[a] && v < slab.max[a])) return true; } return false; };
    if (hiddenBy(slab, [ex, ey, ez], corners)) { hidden++; assert.ok(corners.every(through), `${[ex, ey, ez]} sees it`); } else seen++;
  }
  assert.ok(hidden > 100 && seen > 100, `${hidden} and ${seen}`);
});
