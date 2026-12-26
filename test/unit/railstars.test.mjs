import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pictureOf, tiltOf, SIDES, TILTS } from '../../web/src/pure/railstars.js';

// A long level stretch, a shorter one round the corner and one that climbs, as the railing has them (three's metres).
const RUNS = [
  { from: [1.3, 3.8, -4.4], to: [11.1, 3.8, -4.4], out: [0, 0, -1], tall: 0.15 },
  { from: [11.1, 3.8, -4.4], to: [11.1, 3.8, 0], out: [1, 0, 0], tall: 0.15 },
  { from: [1.3, 3.8, -4.4], to: [1.3, 0.7, -8.2], out: [1, 0, 0], tall: 0.19 },
];
const picture = pictureOf(RUNS);

test('no two stretches share a dot of the picture, with room between them for its smaller copies', () => {
  const [w, h] = picture.size, band = h / SIDES / TILTS.length;
  assert.equal(band % 1, 0);
  for (const [i, a] of picture.runs.entries()) {
    assert.ok(a.x >= 8 && a.x + a.w <= w - 8 && a.y >= 8 && a.y + a.h <= band - 8, `${a.x} ${a.y} ${a.w} ${a.h}`);
    for (const b of picture.runs.slice(i + 1)) assert.ok(a.x + a.w + 16 <= b.x + 1e-6 || b.x + b.w + 16 <= a.x + 1e-6 || a.y + a.h + 16 <= b.y || b.y + b.h + 16 <= a.y);
  }
});

test('one dot is as wide on every stretch, and fine enough for a slat', () => {
  assert.ok(0.0095 * picture.dots > 2.5, `${1000 / picture.dots} mm a dot`);
  for (const r of picture.runs) assert.ok(Math.abs(r.w / Math.hypot(...r.to.map((v, i) => v - r.from[i])) - picture.dots) < 1e-6);
});

test('a place on the railing has its dot where the flat picture shows it, on the climbing stretch too', () => {
  const at = [0, 0, 0];
  for (const r of picture.runs) for (const [a, b, d] of [[0.02, 0.1, 0], [0.5, 0.5, 0.007], [0.97, 0.9, -0.007]]) {
    const p = r.from.map((v, k) => v + (r.to[k] - v) * a + (k === 1 ? r.tall * b : 0) + r.out[k] * d);
    assert.equal(picture.place(...p, at), r);
    const uv = r.corners[0].uv.map((v, k) => v + (r.corners[1].uv[k] - v) * a + (r.corners[3].uv[k] - v) * b);
    assert.ok(Math.abs(at[0] / picture.size[0] - uv[0]) < 1e-6 && Math.abs(at[1] / picture.size[1] - uv[1]) < 1e-6 && Math.abs(at[2] - d * picture.dots) < 1e-6);
  }
});

test('the slants a band is drawn at even out to nothing, and never lean a slat into its neighbour stretch', () => {
  const sum = Array.from({ length: SIDES * TILTS.length }, () => [0, 0, 0, 0]), band = picture.size[1] / sum.length;
  for (let k = 0; k < 4; k++) for (const [i, b] of picture.bands(k).entries()) {
    [b.shift[0], b.shift[1] - band * i, ...b.lean].forEach((v, j) => { sum[i][j] += v; });
    assert.ok(Math.hypot(...b.lean) * 0.01 * picture.dots <= 8, 'a stud 10 mm deep stays in the empty dots');
    assert.equal(b.side, i < TILTS.length ? 1 : -1);
  }
  for (const s of sum) assert.ok(s.every(v => Math.abs(v) < 1e-9), `${s}`);
});

test('the shader reads the band drawn at the slant it sees', () => {
  const band = new Function('x', 'min', `return ${tiltOf('x')};`);
  TILTS.forEach((t, i) => assert.ok(Math.abs(band(t, Math.min) - i) < 1e-9));
  assert.equal(band(30, Math.min), TILTS.length - 1);
});
