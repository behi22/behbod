import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RIM, brink, level } from '../../web/src/pure/brink.js';
import { makeNav } from '../../web/src/pure/nav.js';
import { makeCollision } from '../../web/src/pure/collide.js';

// A pit 45 cm deep where a > 0, a step of 15 cm up where b > 2.
const floor = (a, b, h) => { const y = a > 0 ? -0.45 : b > 2 ? 0.15 : 0; return y <= h + 0.32 ? y : -Infinity; };

test('over an edge the more the nearer it is, and all the way once past it', () => {
  assert.equal(brink(-0.17, 0, 0, floor), 0);
  const near = [-0.15, -0.12, -0.09, -0.06, -0.03, 0].map(a => brink(a, 0, 0, floor));
  for (let i = 1; i < near.length; i++) assert.ok(near[i] > near[i - 1], near.map(v => v.toFixed(2)).join());
  assert.equal(brink(0.01, 0, 0, floor), 9);
  assert.ok(brink(1, 0, -0.45, floor) === 0 && brink(0.1, 0, -0.45, floor) > 0, 'where there is no floor at all counts too');
  assert.equal(brink(-1, 2, 0, floor), 0, 'a step is no edge');
  for (const [deep, edge] of [[0.3, false], [0.34, true]]) assert.equal(brink(-0.05, 0, 0, a => (a > 0 ? -deep : 0)) > 0, edge, `${deep} m down, and the walk grid steps ${edge ? 'no' : 'down'} that far`);
});

test('level ground is level as far as it is asked about', () => {
  assert.ok(level(-1, 0, 0, floor, 0.03) && level(-1, 1.7, 0, floor, 0.03));
  assert.ok(!level(-1, 1.8, 0, floor, 0.03) && !level(-1, 2.1, 0.15, floor, 0.03) && !level(-0.2, 0, 0, floor, 0.03));
  assert.ok(level(-1, 1.8, 0, floor, 0.2), 'a step of 15 cm, asked about steps of 20');
});

test('the house asks for BH-22\'s ways that way, both on an errand and out of my way', () => {
  const src = readFileSync(new URL('../../web/src/creatures.js', import.meta.url), 'utf8'), asks = [...src.matchAll(/\bfindPath\(tb\(.*/g)].map(m => m[0]);
  assert.ok(asks.length === 2 && asks.every(a => a.includes('rim: RIM')), asks.join('\n'));
});

const W = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url))), nav = makeNav(W, { off: n => n === 'slider_slide' }), { groundAt } = makeCollision(W);

test('a way asked to keep off the edges does, from anywhere to anywhere, and any other way is what it was', () => {
  const spots = [[1.9, 5.75, 0], W.spots.window, W.spots.desk, W.spots.lounge, [12, 12, 0], [1.4, 2, 3], [10, 2, 3], [7.5, 15.8, 0], [10.1, 12.4, 0], [16.9, 9.9, 0.15]];
  let kept = 0;
  for (const a of spots) for (const b of spots) {
    if (a === b) continue;
    const way = nav.path(a, b, { rim: RIM }), name = `${a} to ${b}`;
    assert.ok(way, `${name}: no way`);
    // From the second point on: the first is only the nearest cell to where it stands.
    for (let i = 1; i + 1 < way.length; i++) {
      const [p, q] = [way[i], way[i + 1]], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.05);
      for (let k = 0, h = p[2]; k <= n; k++) {
        const x = p[0] + (q[0] - p[0]) * k / n, y = p[1] + (q[1] - p[1]) * k / n;
        h = groundAt(x, -y, h); kept++;
        assert.ok(brink(x, y, h, (u, v, z) => groundAt(u, -v, z), RIM - 0.02) === 0, `${name}: over the edge at ${x.toFixed(2)}, ${y.toFixed(2)}, ${h.toFixed(2)}`);
      }
    }
    assert.deepEqual(nav.path(a, b, { rim: 0 }), nav.path(a, b), name);
  }
  assert.ok(kept > 5000, `${kept} places looked at`);
  // The walk along the window, which I may take right on the pit's edge.
  assert.ok(nav.path([5.1, 13.6, 0], [9.7, 13.6, 0]).every(p => Math.abs(p[1] - 13.6) < 0.01));
});
