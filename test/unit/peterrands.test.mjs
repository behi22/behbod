// Half an hour of errands for each pet through the real house, from a fixed seed: to every floor at every pace she has, and
// there she waits, spins, circles, turns, sits or lies down, while somebody else walks about the house too. Always on
// floor, never over an edge, in a piece of furniture or stuck.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeNav } from '../../web/src/pure/nav.js';
import { makeCollision } from '../../web/src/pure/collide.js';
import { makeRoom } from '../../web/src/pure/petclear.js';
import { RIM } from '../../web/src/pure/brink.js';
import { makeMoves } from '../../web/src/petmoves.js';

const world = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url)));
const nav = makeNav(world, { off: n => n === 'slider_slide' }), { groundAt } = makeCollision(world), room = makeRoom(world.colliders, n => n === 'slider_slide' || n === 'secret_door');
const PLACES = { floor: [0, 22, 0, 15, 0], studio: [11.4, 22, 0, 6, 0.45], pit: [2.4, 9.8, 7, 13.6, -0.45], brink: [2.4, 9.9, 13.4, 14.4, 0], upstairs: [0, 11.2, 0, 4.5, 3], stairs: [0.15, 1.35, 4.5, 8.4, 1.5], balcony: [0, 22, 15, 18, 0], piano: [16.4, 20.2, 8.8, 13.2, 0.3] };
const HOME = [14.6, 9.4, 0], PACES = { pishi: [0.55, 1.3, 2.2, 3], jessi: [0.6, 1.6, 2.6] };

test('a way that sets off to one side and at once turns back is walked, however near its first corner she stands', () => {
  const way = [[2.15, 8.96], [2.33, 8.38], [2.3, 6.8]].map(([x, y]) => ({ x, y: 0, z: -y }));
  for (const kind of ['pishi', 'jessi']) for (let k = 0; k < 25; k++) {
    const moves = makeMoves({ groundAt, room }), a = { pos: { x: 2.05 + (k % 5) * 0.015, y: 0, z: -8.66 - Math.floor(k / 5) * 0.02 }, facing: k * 0.8, speed: 1.6, route: way.slice(), then: null, pending: null, hop: null, moving: false, onFloor: true, sitK: 0, sleepK: 0, pose: { bow: 0, beg: 0, paw: 0, roll: 0, groom: 0 } };
    moves.join(a, kind); let there = false; a.then = ok => { there = ok; };
    for (let i = 0; i < 12 * 60 && !there; i++) moves.tick(a, 1 / 60);
    assert.ok(there, `${kind} ${k}: at ${a.pos.x.toFixed(2)}, ${(-a.pos.z).toFixed(2)}, ${a.m.mode}`);
  }
});

for (const kind of ['pishi', 'jessi']) for (const fps of [20, 144]) test(`${kind}: half an hour about the house at ${fps} frames a second`, () => {
  let seed = 7, t = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, of = list => list[Math.floor(rnd() * list.length)], page = ([x, y, z]) => ({ x, y: z, z: -y });
  const a = { pos: page(HOME), facing: 0, speed: 0.6, route: [], then: null, pending: null, hop: null, moving: false, onFloor: true, sitK: 0, sleepK: 0, pose: { bow: 0, beg: 0, paw: 0, roll: 0, groom: 0 } };
  const other = { ...page(HOME), x: 12, vx: 0, vz: 0, r: 0.2 }, moves = makeMoves({ groundAt, room, others: () => [other] });
  moves.join(a, kind);
  const seen = new Set();
  let what = '', over = 0;
  const here = () => `${what}: ${a.pos.x.toFixed(2)}, ${(-a.pos.z).toFixed(2)}, ${a.pos.y.toFixed(2)} after ${t.toFixed(0)} s`;
  const live = until => {
    for (const t0 = t; !until(t - t0); t += 1 / fps) {
      stroll(1 / fps); moves.tick(a, 1 / fps);
      const high = a.pos.y - groundAt(a.pos.x, a.pos.z, a.pos.y + 0.06);
      over = Math.abs(high) > 0.24 ? over + 1 / fps : 0;
      assert.ok(over < 0.15, `over an edge, ${high.toFixed(2)} m up, ${here()}`);
      assert.ok(room(a.pos.x, a.pos.z, a.pos.y, 0.03), `inside something, ${here()}`);
    }
  };
  const somewhere = name => { const [x0, x1, y0, y1, z] = PLACES[name]; return nav.path(HOME, [x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0), z], { rim: RIM })?.at(-1); };
  let walk = [];
  const stroll = dt => {
    if (!walk.length) { const to = somewhere(of(Object.keys(PLACES))); walk = to ? nav.path([other.x, -other.z, other.y], to).slice(1).map(page) : []; return; }
    const dx = walk[0].x - other.x, dz = walk[0].z - other.z, d = Math.hypot(dx, dz);
    if (d < 1.4 * dt) { Object.assign(other, walk.shift()); return; }
    other.vx = dx / d * 1.4; other.vz = dz / d * 1.4; other.x += other.vx * dt; other.z += other.vz * dt; other.y = groundAt(other.x, other.z, other.y + 0.06);
  };
  while (t < 1800) {
    const name = of(Object.keys(PLACES)), to = somewhere(name);
    if (!to) continue;
    const way = nav.path([a.pos.x, -a.pos.z, a.pos.y], to, { rim: RIM });
    what = `to the ${name}`; assert.ok(way, `no way, ${here()}`);
    let ends = way.length < 2;
    const far = way.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1]) : 0), 0);
    a.speed = of(PACES[kind]);
    if (!ends) { a.route = way.slice(1).map(page); a.then = ok => { ends = ok; }; }
    live(s => ends || s > 30 + 4 * far / a.speed);
    assert.ok(ends === true, `never got there, ${here()}`);
    seen.add(name); ends = false; what = `at the ${name}`;
    const does = of(['wait', 'spin', 'circle', 'turn', 'sit', 'lie']), done = () => { ends = true; };
    if (does === 'spin') moves.circle(a, 1, 1, 0.18, 0.9, done); else if (does === 'circle') moves.circle(a, 2, -1, 0.17, 0.95, done); else if (does === 'turn') moves.face(a, rnd() * 6.28, done);
    else { ends = true; if (does !== 'wait') moves.rest(a, does); }
    live(s => ends && s > 2 || s > 15); assert.ok(ends, `${does} never ends, ${here()}`);
  }
  assert.equal(seen.size, Object.keys(PLACES).length, [...seen].join());
});
