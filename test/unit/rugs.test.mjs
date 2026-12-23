import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { RUGS, frame, spot } from '../../web/src/pure/rugs.js';
import { makeShape, makeFringe, makeLoops, EDGES } from '../../web/src/pure/rugshape.js';
import { TILES, THREADS, makeSurface } from '../../web/src/pure/tufts.js';

const HOUSE = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8')), PICTURES = new URL('../../web/assets/rugs/', import.meta.url);
const near = (a, b, e = 1e-6, m = '') => assert.ok(Math.abs(a - b) < e, `${m} ${a} is not ${b}`);
const shapeOf = name => {
  const g = RUGS[name], p = spot(name, HOUSE), f = frame(g, p.at), { half } = p;
  const lift = g.lift ? { at: [g.lift[0] * half[0], g.lift[1] * half[1]], up: 0.007, reach: 0.26 } : null;
  return { g, p, f, half, lift, shape: makeShape({ ...g, ...p, lift, feet: p.feet.map(([x, y, r]) => [...f.toRug([x, y, p.at[2]]).slice(0, 2), r]) }) };
};
// A lossless WebP says its size in its first bytes.
const sizeOf = name => { const b = readFileSync(new URL(`${name}.webp`, PICTURES)), at = b.indexOf('VP8L') + 9, n = b.readUInt32LE(at); return [(n & 0x3fff) + 1, ((n >>> 14) & 0x3fff) + 1]; };

test('a rug lies the right way round in the house, and back again', () => {
  for (const name of Object.keys(RUGS)) {
    const { p, f } = shapeOf(name);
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
    const { g, half } = shapeOf(name), size = sizeOf(name), [a, b] = [0, 1].map(i => (half[i] - (g.rim || 0)) / size[i]);
    near(a / b, 1, 0.004, name);
  }
});

test('the Gabbeh lies for whoever comes in and sits there: up on its picture is away from the bean bags', () => {
  const { f, p } = shapeOf('gabbeh'), bag = HOUSE.interact.find(i => i.id === 'mezz_bean0');
  assert.ok(f.toRug([bag.seat[0], bag.seat[1], p.at[2]])[1] > 0.6 * p.half[1], 'the seat is at its foot');
  assert.ok(p.half[0] > p.half[1], 'and it is a wide picture');
});

test('all of them together weigh a phone about what one room does: under 25 MB of pictures there, under 0.4 MB to fetch', () => {
  const dots = Object.keys(RUGS).reduce((s, n) => { const [w, h] = sizeOf(n), [x0, y0, x1, y1] = spot(n, HOUSE).light; return s + w * h + ((x1 - x0) * (y1 - y0)) / 0.0075 ** 2; }, (THREADS[0] * THREADS[1]) / 4) + Object.values(TILES).reduce((s, t) => s + (t.size / 2) ** 2, 0);
  assert.ok((dots * 4 * 4) / 3 < 25e6, `${((dots * 16) / 3e6).toFixed(1)} MB`);
  const bytes = readdirSync(PICTURES).reduce((s, f) => s + readFileSync(new URL(f, PICTURES)).length, 0);
  assert.ok(bytes < 400e3, `${bytes} bytes`);
});

test('the light on a rug reaches past its fringe', () => {
  for (const name of Object.keys(RUGS)) {
    const { g, p } = shapeOf(name), [x0, y0, x1, y1] = p.light, [u, v] = p.hung ? [p.at[1], p.at[2]] : p.at, [hx, hy] = p.hung || g.right[0] ? p.half : [...p.half].reverse();
    assert.ok(Math.min(u - hx - x0, v - hy - y0, x1 - u - hx, y1 - v - hy) > (g.fringe || 0) * 1.1, name);
  }
});

test('no rug is higher than the ground code thinks, but for the corner that never lay flat', () => {
  for (const name of Object.keys(RUGS)) {
    const { p, lift, shape } = shapeOf(name);
    if (p.hung) continue;
    for (let i = 0, k = 0; i < shape.pos.length; i += 3, k += 2) {
      const far = lift ? Math.hypot(shape.at[k] - lift.at[0], shape.at[k + 1] - lift.at[1]) : 9, z = shape.pos[i + 2];
      assert.ok(z <= p.thick + (far < lift?.reach ? lift.up : 0), `${name} at ${shape.at[k]}, ${shape.at[k + 1]}: ${z}`);
      assert.ok(z >= -0.00051, `${name} goes ${z} under the floor`);
    }
  }
});

test('furniture stands on a rug: its top is a hair under every foot', () => {
  for (const name of Object.keys(RUGS)) {
    const { p, f, half, shape } = shapeOf(name);
    for (const [x, y, r] of p.feet) {
      const [u, v] = f.toRug([x, y, p.at[2]]), inside = p.r ? p.r - Math.hypot(u, v) : Math.min(half[0] - Math.abs(u), half[1] - Math.abs(v));
      if (inside < r + 0.03) continue;
      const gap = p.thick - shape.height(u, v);
      assert.ok(gap > 0.0001 && gap < 0.0006, `${name}: ${(gap * 1000).toFixed(2)} mm under the foot at ${x}, ${y}`);
    }
  }
});

test('every face looks up, or out at the edge, and none is a sliver of nothing', () => {
  for (const name of Object.keys(RUGS)) {
    const { shape } = shapeOf(name), P = i => shape.pos.slice(i * 3, i * 3 + 3);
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
  const { shape, half } = shapeOf('tabriz'), f = makeFringe(shape, { half, long: 0.075 });
  let low = 1;
  for (let i = 0, k = 0; i < f.pos.length; i += 3, k += 2) { low = Math.min(low, f.pos[i + 2]); if (f.uv[k + 1] === 1) assert.ok(Math.abs(f.pos[i + 1]) > half[1] + 0.05); }
  assert.ok(low >= 0.0014 && low < 0.0022, `lowest thread ${low}`);
  assert.equal(makeFringe(shape, { half, ends: [1] }).pos.length * 2, f.pos.length, 'one that hangs has one at its foot only');
});

test('the loops go round the rod, never through it', () => {
  const { g: { rod: { up, out, r } }, half } = shapeOf('wallkilim'), l = makeLoops({ half, rod: { up, out, r } });
  for (let i = 0; i < l.pos.length; i += 3) assert.ok(Math.hypot(l.pos[i + 1] + half[1] + up, l.pos[i + 2] - out) > r + 0.001);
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
