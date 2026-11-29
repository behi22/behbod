import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HOOK, SIZE, layout, bounds, shown } from '../../web/src/pure/umbrella.js';

// The umbrella by the front door, out only on rainy days (web/src/umbrella.js).
const WORLD = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
const col = name => WORLD.colliders.find(c => c.name === name);
const wall = name => WORLD.walls.find(w => w.name === name);

test('the umbrella is out only when the day is known to be rainy', () => {
  assert.equal(shown('rain'), true);
  for (const w of ['clear', 'cloudy', 'fog', 'snow', '', undefined]) assert.equal(shown(w), false, String(w));
  assert.equal(shown('rain', false), false);
});

test('it hangs by its crook from the hook by the door, clear of the wall, the bench, the door and the floor', () => {
  const b = bounds(), hook = wall('umbrella_hook');
  assert.ok(HOOK.x > hook.u[0] && HOOK.x < hook.u[1] && HOOK.z > hook.z[0] && HOOK.z < hook.z[1], 'its hook is on the wall there');
  assert.ok(layout().top - SIZE.handle > HOOK.bar.top, 'the crook rests on the hook\'s bar, not through it');
  assert.ok(b.min[1] > 0.002, 'off the wall');
  assert.ok(b.min[0] - col('shoe_bench').max[0] > 0.08, 'clear of the bench');
  assert.ok(col('front_door').min[0] - 0.07 - b.max[0] > 0.08, 'clear of the door\'s casing');
  assert.ok(b.min[2] > 0.2, 'clear of the floor');
  const hooks = wall('coat_hooks');
  assert.ok(b.min[0] > hooks.u[1] || b.max[2] < hooks.z[0], 'clear of the coats');
});
