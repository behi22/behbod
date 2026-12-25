import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { makeNav } from '../../web/src/pure/nav.js';
import { makeRoom } from '../../web/src/pure/petclear.js';

// A 10 by 6 room split by a wall with a 1.2 m gap at its north end.
const room = { floors: [{ min: [0, 0], max: [10, 6], z: 0 }], colliders: [{ name: 'wall', min: [4.9, 0, 0], max: [5.1, 4.4, 3], kind: 'structure' }] };

test('a path goes round the wall through the gap', () => {
  const p = makeNav(room).path([1, 1, 0], [9, 1, 0]);
  assert.ok(p, 'no path');
  assert.ok(p.some(([, y]) => y > 4.4), 'the path should pass the gap at the north end');
  for (const [x, y] of p) assert.ok(!(x > 4.6 && x < 5.4 && y < 4.4), `a point lies in the wall: ${x}, ${y}`);
});

test('no path when the way is shut, and one when the door opens', () => {
  const shut = { ...room, colliders: [...room.colliders, { name: 'door', min: [4.9, 4.4, 0], max: [5.1, 6, 2.2], kind: 'structure' }] };
  assert.equal(makeNav(shut).path([1, 1, 0], [9, 1, 0]), null);
  assert.ok(makeNav(shut, { off: n => n === 'door' }).path([1, 1, 0], [9, 1, 0]));
});

test('stairs connect two floors, a sheer edge does not', () => {
  const steps = Array.from({ length: 10 }, (_, i) => ({ min: [6, 0.3 * i], max: [7, 0.3 * (i + 1)], z: 0.2 * (i + 1) }));
  const world = { floors: [{ min: [0, 0], max: [6, 6], z: 0 }, ...steps, { min: [6, 3], max: [10, 6], z: 2.0 }], colliders: [] };
  const up = makeNav(world).path([1, 1, 0], [9, 5, 2.0]);
  assert.ok(up, 'the stairs should lead up');
  assert.ok(up.some(([x]) => x >= 6 && x <= 7), 'the path should use the stairs');
  assert.equal(up.at(-1)[2], 2.0);
  const cliff = { floors: [{ min: [0, 0], max: [5, 6], z: 0 }, { min: [5, 0], max: [10, 6], z: 1.0 }], colliders: [] };
  assert.equal(makeNav(cliff).path([1, 1, 0], [9, 1, 1.0]), null);
});

test('whoever is in a closed place too small to live in steps out of it first, and nobody is sent into one', () => {
  const wall = (n, min, max) => ({ name: n, min: [...min, 0], max: [...max, 1], kind: 'solid' });
  const niche = s => ({ floors: room.floors, colliders: [wall('a', [2, 2], [2.1, 3 + s]), wall('b', [3 + s, 2], [3.1 + s, 3 + s]), wall('c', [2, 1.9], [3.1 + s, 2]), wall('d', [2, 3 + s], [3.1 + s, 3.1 + s])] });
  const small = makeNav(niche(0)), out = small.path([2.55, 2.5, 0], [8, 5, 0]), into = small.path([8, 5, 0], [2.55, 2.5, 0]);
  assert.ok(out && out.length > 2 && out.at(-1)[0] > 7.8, JSON.stringify(out));
  assert.deepEqual(out[0], [2.55, 2.5, 0]); assert.ok(Math.hypot(out[1][0] - 2.55, out[1][1] - 2.5) < 1.1 && !(out[1][0] > 2 && out[1][0] < 3.1 && out[1][1] > 1.9 && out[1][1] < 3.1), JSON.stringify(out));
  assert.equal(into, null);
  const big = makeNav(niche(1.4));
  assert.equal(big.path([3.2, 3.2, 0], [8, 5, 0]), null); assert.ok(big.path([2.7, 2.7, 0], [3.7, 3.7, 0]));
});

test('furniture blocks the cells around it', () => {
  const world = { floors: [{ min: [0, 0], max: [6, 6], z: 0 }], colliders: [{ name: 'sofa', min: [2, 2, 0], max: [4, 4, 0.8], kind: 'solid' }] };
  const nav = makeNav(world);
  assert.equal(nav.walkable(3, 3, 0), true, 'nearest free cell is still found from inside');
  const p = nav.path([1, 3, 0], [5, 3, 0]);
  for (const [x, y] of p) assert.ok(!(x > 1.8 && x < 4.2 && y > 1.8 && y < 4.2), `through the sofa at ${x}, ${y}`);
});

test('a path keeps out of the places it is told to, and leads out of one it starts in', () => {
  const nav = makeNav({ floors: [{ min: [0, 0], max: [10, 6], z: 0 }], colliders: [] });
  const avoid = [[5, 3, 0, 0.6]];
  const near = p => { let m = Infinity; for (let i = 1; i < p.length; i++) for (let t = 0; t <= 1; t += 0.02) m = Math.min(m, Math.hypot(p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t - 5, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t - 3)); return m; };
  assert.ok(near(nav.path([1, 3, 0], [9, 3, 0])) < 0.2, 'straight through without it');
  assert.ok(near(nav.path([1, 3, 0], [9, 3, 0], { avoid })) > 0.55, 'round it');
  const out = nav.path([5.2, 3, 0], [9, 3, 0], { avoid });
  assert.deepEqual(out[0].slice(0, 2), [5.2, 3]);
  assert.ok(near(out) >= 0.199, 'from inside, never deeper in');
  const beside = nav.path([1, 3, 0], [5, 3, 0], { avoid }).at(-1);
  assert.ok(Math.hypot(beside[0] - 5, beside[1] - 3) >= 0.6, 'ends beside it');
  const clear = nav.path([5.2, 3, 0], null, { avoid });
  assert.ok(Math.hypot(clear.at(-1)[0] - 5, clear.at(-1)[1] - 3) >= 0.6 && clear.at(-1)[0] > 5.2, 'the nearest clear cell');
  assert.ok(nav.path([5.2, 3, 3], [9, 3, 0], { avoid: [[5, 3, 3, 0.6]] }) === null, 'a floor that is not there');
  assert.ok(near(nav.path([1, 3, 0], [9, 3, 0], { avoid: [[5, 3, 3, 0.6]] })) < 0.2, 'nor does one upstairs count');
});

test('shut in by a place to keep out of there is no path, and a place that may be passed only keeps its end away', () => {
  const nav = makeNav(room), gapAt = [[5, 5.2, 0, 1.2]];
  assert.equal(nav.path([1, 1, 0], [9, 1, 0], { avoid: gapAt }), null);
  assert.ok(nav.path([1, 1, 0], [9, 1, 0], { avoid: [[5, 5.2, 0, 1.2, 0]] }));
});

test('a path to within reach ends there, never with a wall between', () => {
  const nav = makeNav(room);
  const p = nav.path([1, 1, 0], [3, 1, 0], { reach: 0.8 }).at(-1), d = Math.hypot(p[0] - 3, p[1] - 1);
  assert.ok(d <= 0.8 && d > 0.5, `ends ${d} away`);
  // Just the other side of the wall is nearer than 0.9 m, but not beside it.
  const q = nav.path([1, 1, 0], [5.5, 1, 0], { reach: 1.1 }).at(-1);
  assert.ok(q[0] > 5.1, `ends at ${q}`);
  assert.equal(nav.path([3, 1, 0], [3, 1, 0], { reach: 0.8 }).length, 1, 'there already');
});

const WORLD = new URL('../../web/assets/world.json', import.meta.url);
test('up to BH-22 in its dock I go round the low end of the stairs, which it rolls in under', { skip: !existsSync(WORLD) }, () => {
  const meta = JSON.parse(readFileSync(WORLD, 'utf8')), nav = makeNav(meta, { off: n => n === 'slider_slide' }), dock = meta.points.bh22_dock;
  const treads = meta.floors.filter(f => f.z > 1 && f.z < 1.56 + 0.5 && f.max[0] < 2);
  assert.ok(treads.length > 2);
  const bumps = p => {
    let n = 0;
    for (let i = 1; i < p.length; i++) for (let t = 0; t <= 1; t += 0.02) {
      const x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, y = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t;
      if (p[i][2] < 0.1 && treads.some(f => Math.hypot(Math.max(f.min[0] - x, 0, x - f.max[0]), Math.max(f.min[1] - y, 0, y - f.max[1])) < 0.27)) n++;
    }
    return n;
  };
  const from = [1.7, 6.6, 0];
  assert.ok(bumps(nav.path(from, dock, { reach: 0.7 })) > 0, 'a resident goes straight in');
  const mine = nav.path(from, dock, { reach: 0.7, tall: true });
  assert.equal(bumps(mine), 0);
  assert.ok(Math.hypot(mine.at(-1)[0] - dock[0], mine.at(-1)[1] - dock[1]) <= 0.7);
  assert.ok(nav.path(meta.points.spawn, [6.8, 2.75, 3.0], { tall: true }).some(([x, , z]) => x < 1.4 && z > 1), 'and I still climb them');
});

test('in the loft you can walk from the front door to the desk, the mezzanine, the balcony and the piano', { skip: !existsSync(WORLD) }, () => {
  const meta = JSON.parse(readFileSync(WORLD, 'utf8'));
  const nav = makeNav(meta, { off: n => n === 'slider_slide' });
  const start = meta.points.spawn;
  for (const [name, to] of [['desk', meta.points.desk_use], ['mezzanine', [6.8, 2.75, 3.0]], ['balcony', [11.7, 16.5, 0]], ['piano', [19.1, 9.95, 0.3]], ['lounge', meta.spots.lounge]]) {
    const p = nav.path(start, to);
    assert.ok(p, `no path to the ${name}`);
  }
});

test('from anywhere on the floor of the lounge pit, close under its wall too, a way sets out down there and leaves by the steps', () => {
  const meta = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url))), nav = makeNav(meta, { off: n => n === 'slider_slide' }), free = makeRoom(meta.colliders), over = [];
  let n = 0;
  for (let x = 2.55; x < 9.8; x += 0.15) for (let y = 7.15; y < 13.6; y += 0.15) {
    if (!free(x, -y, -0.45, 0.1) || (x > 9.15 && y > 8.75 && y < 11.85)) continue;
    const p = nav.path([x, y, -0.45], [11.5, 11, 0]); n++;
    if (!p || p[0][2] !== -0.45 || !p.every((q, i) => !i || nav.clear(p[i - 1], q) || (i === 1 && q[2] === -0.45))) over.push([x.toFixed(2), y.toFixed(2)]);
  }
  assert.ok(n > 500, `${n} places`); assert.deepEqual(over, []);
});
