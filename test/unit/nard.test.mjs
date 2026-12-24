import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hides, hidesPicture, HIDES, blocks, opening, SHADED, LEVELS, HAIR, lit, flicker } from '../../web/src/pure/nard.js';
import { S, CUP, ASIDE, TABLE, slot } from '../../web/src/games/pure/bglayout.js';
import { newGame } from '../../web/src/games/pure/backgammon.js';
import { PLAQUES, PLAQUE_AT } from '../../web/src/pure/shahnameh.js';

// The share of the sky a block hides, counted ray by ray: straight up and level counts as light does on a level surface.
function counted(d, foot, top, n = 400) {
  let hit = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const s = Math.sqrt((i + 0.5) / n), a = ((j + 0.5) / n) * 2 * Math.PI, x = s * Math.cos(a), y = s * Math.sin(a), z = Math.sqrt(1 - s * s);
    // Where the ray is within the block's circle, by height.
    const A = x * x + y * y, B = -2 * d * x, C = d * d - 1, D = B * B - 4 * A * C;
    if (D <= 0) continue;
    const k0 = Math.max(0, (-B - Math.sqrt(D)) / 2 / A), k1 = (-B + Math.sqrt(D)) / 2 / A;
    if (k1 > k0 && k0 * z < top && k1 * z > foot) hit++;
  }
  return hit / n / n;
}
const hidden = (d, foot, top) => hides(d, top, 200)[0] - hides(d, foot, 200)[1];

test('a block hides as much of the sky as the rays it stands in the way of', () => {
  for (const [d, foot, top] of [[1.3, 0, 0.55], [2, 0, 1.6], [3, 0, 0.55], [0.4, 0.5, 1.05], [0.9, 2, 2.6], [1.6, 1, 2]]) {
    const want = counted(d, foot, top), got = hidden(d, foot, top);
    assert.ok(Math.abs(want - got) < 0.012, `${[d, foot, top]}: ${got.toFixed(4)} for ${want.toFixed(4)}`);
  }
});
test('close to a tall block half the sky is gone, far from it none, and nothing hides what lies above it', () => {
  assert.ok(hidden(1.001, 0, 50) > 0.45 && hidden(1.001, 0, 50) < 0.51);
  assert.ok(hidden(6.5, 0, 0.55) < 0.002);
  assert.deepEqual(hides(2, 0), [0, 0]);
  assert.deepEqual(hides(0.5, 0), [0, 0]);
});
test('the picture of it holds the same numbers, a row at a time', () => {
  const steps = hidesPicture(), { w, h, far, high } = HIDES;
  let rows = 0, r;
  while (!(r = steps.next()).done) rows++;
  assert.equal(rows, h);
  const i = 40, j = 20, want = hides(far * ((i + 0.5) / w) ** 2, high * ((j + 0.5) / h) ** 2);
  assert.ok(Math.abs(r.value[(j * w + i) * 2] - want[0]) < 1e-6 && Math.abs(r.value[(j * w + i) * 2 + 1] - want[1]) < 1e-6);
  assert.ok(r.value.every(v => v >= 0 && v <= 1.0001));
});
test('what stands on the board starts where it lies and ends at its top', () => {
  assert.deepEqual(blocks.checker([0.1, S.FIELD, 0.2], 1), [0.1, 0.2, S.FIELD, S.FIELD + S.CT, S.CR]);
  const [, , foot, top] = blocks.checker([0.1, S.FIELD + S.CR, 0.2], 0.07);
  assert.ok(Math.abs(foot - S.FIELD) < 1e-9 && Math.abs(top - S.FIELD - 2 * S.CR) < 1e-9);
  assert.deepEqual(blocks.die([0, S.FIELD + S.DS / 2, 0]).slice(2, 4).map(v => +v.toFixed(5)), [S.FIELD, S.FIELD + S.DS].map(v => +v.toFixed(5)));
  assert.deepEqual(blocks.cup(CUP.rest, 1).slice(2), [0, CUP.h, CUP.r]);
  // Tipped over it is as deep as it is wide and never below its lowest rim.
  const [, , low, high] = blocks.cup([0, 0.2, 0], 0);
  assert.ok(Math.abs(low - 0.2 + CUP.r) < 1e-9 && Math.abs(high - 0.2 - CUP.r) < 1e-9);
});
test('the shade picture takes in the board and the cup with their shade, and its heights go up', () => {
  const [x0, z0, x1, z1] = SHADED;
  assert.ok(x0 < -S.L / 2 - 0.05 && x1 > CUP.rest[0] + CUP.r + 0.05 && z0 < -S.W / 2 - 0.05 && z1 > S.W / 2 + 0.05);
  assert.ok(LEVELS.every((l, i) => !i || l > LEVELS[i - 1]));
  assert.ok(ASIDE < 0.05);
});
// Regression: a checker's top lay a third of a millimetre over the height its shade was drawn for, so each one was black on top.
test('no checker at rest reaches the height the light on its own top is read at, nor lies far under it', () => {
  for (const side of [0, 1]) for (let i = 0; i < 24; i++) for (let k = 0; k < 9; k++) {
    const [, , , high] = blocks.checker(slot(side, i, k), 1), under = LEVELS[k < 5 ? 2 : 3] - high;
    assert.ok(under > HAIR / 2 && under < 0.001, `the ${k + 1}th on point ${i}: ${(under * 1000).toFixed(2)} mm under`);
  }
});
test('the set stands in the house as a game begins', () => {
  const all = opening(newGame());
  assert.equal(all.length, 30);
  assert.equal(all.filter(([side]) => side === 0).length, 15);
  assert.deepEqual(all.map(([side]) => side), [...all.map(([side]) => side)].sort());
  for (const [i, [, a]] of all.entries()) for (const [, b] of all.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) > 2 * S.CR - 1e-6, 'two in one place');
});
test('the lanterns give a third by day, all of their glow in the evening, and never go out', () => {
  assert.equal(lit(0), 1);
  assert.ok(Math.abs(lit(1) - 0.33) < 1e-9);
  assert.ok(lit(0.4) < 1 && lit(0.4) > 0.33);
  for (let t = 0; t < 200; t += 0.07) assert.ok(Math.abs(flicker(t) - 1) < 0.11);
});

// ---------- the set as it is packed ----------
const glb = readFileSync(new URL('../../web/assets/nard/nard.glb', import.meta.url)), gltf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString());
const about = gltf.scenes[0].extras, shape = Object.fromEntries(gltf.nodes.map(n => [n.name.replace('nard_', ''), { node: n, prim: gltf.meshes[n.mesh].primitives[0] }]));
test('the set has all its parts in one file of a fair size, standing where the house has them', () => {
  assert.deepEqual(Object.keys(shape).sort(), ['backs', 'board', 'checker0', 'checker1', 'cup', 'deck', 'die', 'lantern', 'lantern_stand', 'panes', 'set', 'stand', 'top', 'words']);
  assert.ok(glb.length < 3.6e6, `${(glb.length / 1e6).toFixed(2)} MB`);
  const faces = Object.values(shape).reduce((n, { prim }) => n + gltf.accessors[prim.indices].count / 3, 0);
  assert.ok(faces < 160000, `${faces} triangles`);
  assert.deepEqual([about.at[0], about.at[1]], [TABLE.at[0], -TABLE.at[2]]);
  const { node: { translation: t, scale: k }, prim } = shape.board, low = about.at[2] + t[1] + k[1] * gltf.accessors[prim.attributes.POSITION].min[1] / 32767;
  assert.ok(Math.abs(low - TABLE.at[1]) < 0.0006, `the board lies at ${low.toFixed(4)}`);
});

test('the deck has its two pictures: what the set takes from its light and what the lanterns give it', () => {
  const deck = gltf.materials[shape.deck.prim.material];
  assert.ok(deck.pbrMetallicRoughness.baseColorTexture && deck.normalTexture);
  assert.ok(about.brighter >= 1 && about.boards.length === 3 && about.boards.every(v => v > 0.01 && v < 0.5), JSON.stringify(about.boards));
});
test('the plate says today\'s words, no smaller than the chess plate does, and faces its reading spot', () => {
  const { title, fa, text } = PLAQUES.plaque_nard, { says } = about, chess = PLAQUE_AT.plaque_chess, minus = (a, b) => a.map((v, k) => v - b[k]), len = v => Math.hypot(...v);
  assert.deepEqual([says.title, says.fa, says.text], [title, fa, text]);
  // The chess plate's letters are 5.6 % of its height (src/shah/index.js).
  const [tl, tr, bl, br] = says.corners, size = says.letters * len(minus(tr, tl)), theirs = 0.056 * len(minus(chess.corners[2], chess.corners[0]));
  assert.ok(size >= theirs, `${(size * 1000).toFixed(1)} mm against ${(theirs * 1000).toFixed(1)}`);
  const e1 = minus(bl, tl), e2 = minus(br, tl), n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const mid = [0, 1].map(k => (tl[k] + tr[k] + bl[k] + br[k]) / 4), to = minus(PLAQUE_AT.plaque_nard.spot.slice(0, 2), mid);
  const off = Math.acos((n[0] * to[0] + n[1] * to[1]) / Math.hypot(n[0], n[1]) / len(to)) * 180 / Math.PI;
  assert.ok(off < 8, `${off.toFixed(1)} degrees off`);
  assert.ok(len(to) > 0.4 && len(to) < 0.9 && tl[2] > bl[2] + 0.15, 'a step away, leaning back');
});
