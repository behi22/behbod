import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { flame, embers } from '../../web/src/pure/hearth.js';

test('the flames stay within their bounds, move all the time, and no two flames move together', () => {
  let moved = 0, apart = 0;
  for (let i = 0; i < 4000; i++) {
    const t = i * 0.037;
    for (let k = 0; k < 7; k++) {
      const f = flame(t, k), g = flame(t + 0.05, k);
      assert.ok(f.h >= 0.7 && f.h <= 1.3, `height ${f.h}`);
      assert.ok(f.w >= 0.9 && f.w <= 1.1, `width ${f.w}`);
      assert.ok(Math.abs(f.sway) <= 0.02, `sway ${f.sway}`);
      if (Math.abs(g.h - f.h) > 0.005) moved++;
      if (k && Math.abs(flame(t, k - 1).h - f.h) > 0.02) apart++;
    }
  }
  assert.ok(moved > 4000 * 7 * 0.9, `${moved} of ${4000 * 7} steps moved`);
  assert.ok(apart > 4000 * 6 * 0.8, `${apart} neighbours apart`);
  assert.deepEqual(flame(12.5, 3), flame(12.5, 3));
});

test('the coals breathe between dim and bright, never out', () => {
  let lo = 1, hi = 0;
  for (let i = 0; i < 10000; i++) { const g = embers(i * 0.013); lo = Math.min(lo, g); hi = Math.max(hi, g); }
  assert.ok(lo >= 0.6 && hi <= 1, `${lo} to ${hi}`);
  assert.ok(hi - lo > 0.2, 'it visibly breathes');
});

test('the fire sits on the firebox bed inside the chimney breast, below its top', () => {
  const meta = JSON.parse(fs.readFileSync(new URL('../../web/assets/world.json', import.meta.url)));
  const f = meta.fire, [x, y, z] = f.at;
  assert.ok(x - f.d / 2 >= 0.15 && x + f.d / 2 <= 0.45, 'between the firebox back and its opening');
  assert.ok(Math.abs(y - 10.6) + f.w / 2 <= 0.8, 'within the opening\'s width');
  assert.ok(z > 0.35 && z < 0.42 && f.top === 0.75, 'on the bed, under the opening\'s top');
});
