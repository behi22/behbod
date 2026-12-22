import { test } from 'node:test';
import assert from 'node:assert/strict';
import { charging, SEGMENTS } from '../../web/src/pure/bh22charge.js';

const count = o => Array.from({ length: SEGMENTS }, (_, i) => o.lit(i)).filter(Boolean).length;
test('its lights count up to what it has, the next one blinking, amber while it is low', () => {
  assert.equal(count(charging(0, 0.5, false)), 0);
  const seen = new Set();
  for (let t = 1.2; t < 4; t += 0.1) seen.add(count(charging(t, 0.5, false)));
  assert.deepEqual([...seen].sort(), [4, 5]);
  assert.equal(charging(2, 0.2, true).low, true);
  assert.equal(charging(2, 0.6, true).low, false);
  assert.equal(count(charging(5, 1, false)), SEGMENTS);
});
test('nothing jumps: the light, the bands and the runner all move in small steps, by day and by night', () => {
  for (const night of [false, true]) {
    let was = null;
    for (let t = 0; t < 20; t += 1 / 60) {
      const o = charging(t, 0.5, night), now = { run: o.run, breath: o.breath, glow: o.bands.map(b => b.glow), turn: o.turn };
      if (was) {
        assert.ok(Math.abs(now.run - was.run) < 0.06 && Math.abs(now.breath - was.breath) < 0.14 && now.turn >= was.turn, `${t}`);
        now.glow.forEach((g, i) => assert.ok(Math.abs(g - was.glow[i]) < 0.05, `band ${i} at ${t.toFixed(2)}`));
      }
      assert.ok(o.breath > 0.1 && o.breath < 1.6 && o.run >= 0 && o.run <= 1.1);
      was = now;
    }
  }
});
