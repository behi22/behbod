import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { RUGS, laid, spot } from '../../web/src/pure/rugs.js';
import { makeCollision } from '../../web/src/pure/collide.js';
import { makeFringe, makeLoops, EDGES } from '../../web/src/pure/rugshape.js';
import { TILES, THREADS, makeSurface } from '../../web/src/pure/tufts.js';

const HOUSE = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8')), PICTURES = new URL('../../web/assets/rugs/', import.meta.url);
const near = (a, b, e = 1e-6, m = '') => assert.ok(Math.abs(a - b) < e, `${m} ${a} is not ${b}`);
const inHouse = name => laid(name, HOUSE);
// A lossless WebP says its size in its first bytes.
const sizeOf = name => { const b = readFileSync(new URL(`${name}.webp`, PICTURES)), at = b.indexOf('VP8L') + 9, n = b.readUInt32LE(at); return [(n & 0x3fff) + 1, ((n >>> 14) & 0x3fff) + 1]; };

test('a rug lies the right way round in the house, and back again', () => {
  for (const name of Object.keys(RUGS)) {
    const { p, f } = inHouse(name);
    assert.deepEqual(f.up.map(v => v + 0), p.hung ? [1, 0, 0] : [0, 0, 1], `${name} faces the room, not mirrored`);
    const back = f.toRug(f.toHouse(0.3, -0.2, 0.01));
    near(back[0], 0.3, 1e-9); near(back[1], -0.2, 1e-9); near(back[2], 0.01, 1e-9);
  }
});

test('every rug of the house is made on the page, and every one made has its picture and its light', () => {
  assert.deepEqual(Object.values(RUGS).map(g => g.on).sort(), [...HOUSE.rugs.map(r => r.name), ...Object.keys(HOUSE.hangings)].sort());
  assert.deepEqual(readdirSync(PICTURES).sort(), Object.keys(RUGS).flatMap(n => [`${n}.webp`, `light_${RUGS[n].on}.webp`]).sort());
});

test('a picture fits its rug: its knots are as wide as they are high', () => {
  for (const name of Object.keys(RUGS)) {
    const { g, p } = inHouse(name), size = sizeOf(name), [a, b] = [0, 1].map(i => (p.half[i] - (g.rim || 0)) / size[i]);
    near(a / b, 1, 0.004, name);
  }
});

test('the Gabbeh lies for whoever comes in and sits there: up on its picture is away from the bean bags', () => {
  const { f, p } = inHouse('gabbeh'), bag = HOUSE.interact.find(i => i.id === 'mezz_bean0');
  assert.ok(f.toRug([bag.seat[0], bag.seat[1], p.at[2]])[1] > 0.6 * p.half[1], 'the seat is at its foot');
  assert.ok(p.half[0] > p.half[1], 'and it is a wide picture');
});

test('the Mountain is a map whose top points away from the west, where the studio is entered; the mat is read from inside, facing the door', () => {
  assert.deepEqual(inHouse('contour').f.toHouse(1, 0, 0).map((v, i) => Math.round(v - inHouse('contour').p.at[i])), [1, 0, 0]);
  const { f, p } = inHouse('coir'), door = HOUSE.colliders.find(c => c.name === 'front_door'), top = f.toHouse(0, p.half[1], 0);
  // Its words are pressed on half a turn round from its picture's own top.
  assert.ok(Math.abs(top[1] - door.max[1]) < Math.abs(f.toHouse(0, -p.half[1], 0)[1] - door.max[1]), 'the top of the words is at the door');
});

test('all of them together weigh a phone about what one room does: under 23 MB of pictures there, under 0.4 MB to fetch', () => {
  const dots = Object.keys(RUGS).reduce((s, n) => { const [w, h] = sizeOf(n), [x0, y0, x1, y1] = spot(n, HOUSE).light; return s + w * h + ((x1 - x0) * (y1 - y0)) / 0.015 ** 2; }, (THREADS[0] * THREADS[1]) / 4) + Object.values(TILES).reduce((s, t) => s + (t.size / 2) ** 2, 0);
  assert.ok((dots * 4 * 4) / 3 < 23e6, `${((dots * 16) / 3e6).toFixed(1)} MB`);
  const bytes = readdirSync(PICTURES).reduce((s, f) => s + readFileSync(new URL(f, PICTURES)).length, 0);
  assert.ok(bytes < 400e3, `${bytes} bytes`);
});

test('the light on a rug reaches past its fringe', () => {
  for (const name of Object.keys(RUGS)) {
    const { g, p } = inHouse(name), [x0, y0, x1, y1] = p.light, [u, v] = p.hung ? [p.at[1], p.at[2]] : p.at, [hx, hy] = p.hung || g.right[0] ? p.half : [...p.half].reverse();
    assert.ok(Math.min(u - hx - x0, v - hy - y0, x1 - u - hx, y1 - v - hy) > (g.fringe || 0) * 1.1, name);
  }
});

test('no rug is higher than the ground on it, so no toe is ever in one, nor is it under the floor', () => {
  const ground = makeCollision(HOUSE);
  for (const name of Object.keys(RUGS)) {
    const { p, f, shape } = inHouse(name);
    if (p.hung) continue;
    for (let i = 0; i < shape.pos.length; i += 3) {
      const [x, y, z] = f.toHouse(...shape.pos.slice(i, i + 3)), up = z - p.at[2];
      assert.ok(up <= ground.rugUp(x, -y, p.at[2]) + 1e-9, `${name} at ${x}, ${y}: ${up}`);
      assert.ok(up >= -0.00051, `${name} goes ${up} under the floor`);
    }
  }
});

test('two rugs have a corner that never lay flat, up to 7 mm over the rest: the Tabriz its north west one, the Gabbeh its south west one', () => {
  for (const [name, west, north] of [['tabriz', true, true], ['gabbeh', true, false], ['contour'], ['coir']]) {
    const { p, f, shape } = inHouse(name); let top = [0, 0, -1];
    for (let i = 0; i < shape.pos.length; i += 3) { const at = f.toHouse(...shape.pos.slice(i, i + 3)); if (at[2] > top[2]) top = at; }
    const over = top[2] - p.at[2] - p.thick;
    if (west === undefined) { assert.ok(over <= 0, `${name} lies flat`); continue; }
    assert.ok(over > 0.005 && over < 0.0071, `${name}: ${(over * 1000).toFixed(1)} mm`);
    assert.deepEqual([top[0] < p.at[0], top[1] > p.at[1]], [west, north], `${name}: at its own corner`);
  }
});

test('furniture stands on a rug: its top is a hair under every foot', () => {
  for (const name of Object.keys(RUGS)) {
    const { p, f, shape } = inHouse(name);
    for (const [x, y] of p.feet) {
      const gap = p.thick - shape.height(...f.toRug([x, y, p.at[2]]));
      assert.ok(gap > 0.0001 && gap < 0.0006, `${name}: ${(gap * 1000).toFixed(2)} mm under the foot at ${x}, ${y}`);
    }
  }
  // The sofa's front legs, the armchairs', the table's and a bean bag; the desk chair; two bean bags.
  assert.deepEqual(Object.keys(RUGS).map(name => inHouse(name).p.feet.length), [16, 1, 2, 0, 0]);
});

test('every face looks up, or out at the edge, and none is a sliver of nothing', () => {
  for (const name of Object.keys(RUGS)) {
    const { shape } = inHouse(name), P = i => shape.pos.slice(i * 3, i * 3 + 3);
    for (let i = 0; i < shape.idx.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => P(shape.idx[i + k])), u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]);
      // The picture runs downward, so a face that looks up turns the other way round on it.
      assert.ok(u[0] * v[1] - u[1] * v[0] < 1e-12, `${name}: a face looks down`);
    }
  }
});

test('an edge starts at the floor and reaches the full height', () => {
  for (const [k, e] of Object.entries(EDGES)) { near(e.h(e.at.at(-1)), 1, 0.02, k); for (let i = 1; i < e.at.length; i++) assert.ok(e.at[i] > e.at[i - 1], k); }
});

test('the fringe leaves the edge, comes down, and rests above the floor', () => {
  const { shape, p: { half } } = inHouse('tabriz'), f = makeFringe(shape, { half, long: 0.075 });
  let low = 1;
  for (let i = 0, k = 0; i < f.pos.length; i += 3, k += 2) { low = Math.min(low, f.pos[i + 2]); if (f.uv[k + 1] === 1) assert.ok(Math.abs(f.pos[i + 1]) > half[1] + 0.05); }
  assert.ok(low >= 0.0014 && low < 0.0022, `lowest thread ${low}`);
  assert.equal(makeFringe(shape, { half, ends: [1] }).pos.length * 2, f.pos.length, 'one that hangs has one at its foot only');
});

test('the loops go round the rod, never through it, and the kilim hangs snug on its top', () => {
  const { half, rod } = spot('wallkilim', HOUSE), l = makeLoops({ half, rod }); let over = 1;
  for (let i = 0; i < l.pos.length; i += 3) {
    const [y, z] = [l.pos[i + 1] + half[1] + rod.up, l.pos[i + 2] - rod.out], off = Math.hypot(y, z) - rod.r;
    assert.ok(off > 0.0003, `${(off * 1000).toFixed(2)} mm`); if (Math.abs(z) < 0.004 && y < 0) over = Math.min(over, off);
  }
  assert.ok(over < 0.0015, `${(over * 1000).toFixed(2)} mm of air over the rod`);
});

test('a tile repeats without a seam and is the same every time', () => {
  for (const kind of Object.keys(TILES)) for (const fine of [1, 0.5]) {
    const { data: t } = makeSurface(kind, fine), size = TILES[kind].size * fine;
    assert.equal(t.length, size * size * 4); assert.deepEqual(t, makeSurface(kind, fine).data);
    const jump = (x0, x1) => { let s = 0; for (let y = 0; y < size; y++) s += Math.abs(t[(y * size + x0) * 4 + 2] - t[(y * size + x1) * 4 + 2]); return s / size; };
    let inside = 0; for (let x = 0; x < size - 1; x++) inside += jump(x, x + 1) / (size - 1);
    assert.ok(jump(size - 1, 0) < inside * 2.2 + 1, `${kind}: seam ${jump(size - 1, 0)}, inside ${inside}`);
  }
});

test('threads are threads: gaps between them at the tips, cloth at the root', () => {
  for (const fine of [1, 0.5]) {
    const { data, w, h } = makeSurface('threads', fine), cover = y => { let n = 0; for (let x = 0; x < w; x++) n += data[(y * w + x) * 4 + 3]; return n / w / 255; };
    assert.ok(cover(2) > 0.25 && cover(Math.floor(h * 0.9)) < 0.7 && cover(h - 1) < 0.15, `${w}`);
  }
});
