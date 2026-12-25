import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as B from '../../web/src/pure/storybook.js';
import { frame, headsCut, tallRoom } from '../../web/src/pure/storyframe.js';
import { TALES } from '../../web/src/pure/tales.js';
import { TALE_PICS } from '../../web/src/pure/talepics.js';
import { parseTales, curly } from '../../blender/shah_tales.mjs';
import { parsePics } from '../../blender/shah_pics.mjs';

const ids = TALES.map(t => t.id);
const tiny = [{ id: 'a', parts: [{ h: 'A1', p: ['x'] }, { h: 'A2', p: ['y'] }] }, { id: 'b', parts: [{ h: 'B1', p: ['z'] }] }, { id: 'c', parts: [{ h: 'C1', p: ['w'] }] }];

test('the stories: fourteen in the book order, 92 parts, every part with words, a line and a short name each, Persian titles', () => {
  assert.deepEqual(ids, ['jamshid', 'zahhak', 'zal', 'rudabeh', 'rakhsh', 'labours', 'kavus', 'sohrab', 'siavash', 'akvan', 'bizhan', 'esfandiyar', 'rostam', 'chess']);
  assert.equal(TALES.reduce((n, t) => n + t.parts.length, 0), 92);
  for (const t of TALES) {
    assert.ok(t.title && t.tab && t.tab.length <= 22 && /[\u0600-\u06ff]/.test(t.fa), t.id);
    assert.ok(t.line.length > 30 && t.line.length < 90 && t.line.endsWith('.'), t.line);
    for (const p of t.parts) assert.ok(p.h && p.p.length && p.p.every(s => s.trim().length > 20), `${t.id} ${p.h}`);
  }
  assert.equal(new Set(TALES.map(t => t.tab)).size, 14);
  assert.ok(!/[\u2013\u2014]/.test(JSON.stringify([TALES, TALE_PICS])), 'no long dashes');
});

test('the stories: curly quotes that open and close in turn, no straight one left', () => {
  assert.equal(curly('"Who?" he said. "Rostam\'s son."'), '\u201cWho?\u201d he said. \u201cRostam\u2019s son.\u201d');
  assert.equal(curly('("Now," she said)'), '(\u201cNow,\u201d she said)');
  for (const t of TALES) for (const s of [t.title, t.line, ...t.parts.flatMap(p => [p.h, ...p.p])]) {
    assert.ok(!/["']/.test(s), s);
    const marks = s.match(/[\u201c\u201d]/g) || [];
    assert.ok(marks.length % 2 === 0 && marks.every((m, i) => m === (i % 2 ? '\u201d' : '\u201c')), s);
    assert.ok(!/\s[\u2019\u201d]|\u201c\s/.test(s), s);
  }
});

test('the stories: the generator reads the markdown shape and refuses a short or broken book', () => {
  const md = n => Array.from({ length: n }, (_, i) => `## ${i + 1}. Story ${i + 1}\nfa: \u0632\u0627\u0644\n\n### Part\nWords of the part.\n`).join('\n');
  const t = parseTales(md(14));
  assert.equal(t.length, 14);
  assert.deepEqual(t[2], { id: 'zal', tab: 'Zal and the Simorgh', line: TALES[2].line, title: 'Story 3', fa: '\u0632\u0627\u0644', parts: [{ h: 'Part', p: ['Words of the part.'] }] });
  assert.throws(() => parseTales(md(13)), /13 stories/);
  assert.throws(() => parseTales(md(14).replace('### Part\nWords of the part.\n', '### Part\n')), /incomplete/);
  assert.throws(() => parseTales(md(14).replace('Words of', 'Words \u2014 of')), /long dash/);
});

test('where you stopped: bad, unknown and out-of-range saves are cleaned, not trusted', () => {
  assert.deepEqual(B.readShelf(null, tiny), { at: null, done: [] });
  assert.deepEqual(B.readShelf('{not json', tiny), { at: null, done: [] });
  assert.deepEqual(B.readShelf('{"at":{"id":"zz","part":0},"done":["a","zz",5,"a"]}', tiny), { at: null, done: ['a'] });
  assert.deepEqual(B.readShelf('{"at":{"id":"a","part":99}}', tiny), { at: { id: 'a', part: 1 }, done: [] });
  assert.deepEqual(B.readShelf('{"at":{"id":"a","part":-3}}', tiny), { at: { id: 'a', part: 0 }, done: [] });
  assert.deepEqual(B.readShelf('{"at":{"id":"a","part":"1"}}', tiny), { at: { id: 'a', part: 0 }, done: [] });
  const s = { at: { id: 'b', part: 0 }, done: ['a'] };
  assert.deepEqual(B.readShelf(B.writeShelf(s), tiny), s);
});

test('a story read to its end counts once, and only its own place is forgotten', () => {
  const s = B.leftAt({ at: null, done: [] }, 'a', 1);
  assert.deepEqual(s, { at: { id: 'a', part: 1 }, done: [] });
  assert.deepEqual(B.finished(s, 'a'), { at: null, done: ['a'] });
  // Finished in the library, a different one: BH-22 still knows where we stopped.
  assert.deepEqual(B.finished(s, 'b'), { at: { id: 'a', part: 1 }, done: ['b'] });
  assert.deepEqual(B.finished({ at: null, done: ['a'] }, 'a').done, ['a']);
  assert.equal(B.allHeard({ done: ['a', 'b'] }, tiny), false);
  assert.equal(B.allHeard({ done: ['c', 'a', 'b'] }, tiny), true);
});

test("BH-22's pick: the next unheard after the last finished, wrapping, and on round again once all are heard", () => {
  assert.equal(B.nextTale({ done: [] }, tiny), 'a');
  assert.equal(B.nextTale({ done: ['a'] }, tiny), 'b');
  assert.equal(B.nextTale({ done: ['c'] }, tiny), 'a');
  assert.equal(B.nextTale({ done: ['b', 'a'] }, tiny), 'c');
  assert.equal(B.nextTale({ done: ['a', 'b', 'c'] }, tiny), 'a');
  assert.equal(B.nextTale({ done: ['c', 'a', 'b'] }, tiny), 'c');
  assert.equal(B.nextTale({ done: ['a'] }, tiny, 'a'), 'b');
  assert.equal(B.nextTale({ done: [] }, tiny, 'b'), 'c', 'never the one just read');
});

test('the paintings: one for every cover and every part, no file twice, the size the screen can use', () => {
  const slots = TALES.flatMap(t => ['cover', ...t.parts.map((_, i) => i)].map(p => `${t.id}-${p}`));
  assert.deepEqual(TALE_PICS.map(p => p.id), slots);
  assert.equal(B.picOf(TALE_PICS, 'zal', 'cover').id, 'zal-cover');
  assert.equal(B.picOf(TALE_PICS, 'zal', 99), null);
  const p = { id: 'zal-0' };
  assert.deepEqual([200, 415, 416, 1120, 1121, 9999].map(px => B.picFile(p, px).split('/').pop()), ['zal-0-t.webp', 'zal-0-t.webp', 'zal-0-m.webp', 'zal-0-m.webp', 'zal-0.webp', 'zal-0.webp']);
});

test('the paintings: every file has the shape the list gives it, for one cut anew in only one of the two would stand stretched', () => {
  for (const p of TALE_PICS) for (const px of [400, 1080, 2048]) {
    const file = B.picFile(p, px), b = readFileSync(new URL(`../../web/${file}`, import.meta.url)), w = b.readUInt16LE(26) & 0x3fff, h = b.readUInt16LE(28) & 0x3fff, k = Math.min(1, px / Math.max(p.w, p.h));
    assert.equal(b.toString('latin1', 12, 16), 'VP8 ', file);
    assert.ok(Math.abs(w - p.w * k) <= 1 && Math.abs(h - p.h * k) <= 1, `${file} is ${w} by ${h}, the list says ${p.w} by ${p.h}`);
  }
});

test('the list of paintings: put in the book order, and a wrong entry is refused', () => {
  const ok = { story: 'zal', part: 0, id: 'zal-0', w: 100, h: 80, focus: [0.1, 0.1, 0.5, 0.5], faces: [[0.2, 0.2, 0.1, 0.1]], tone: '#101010', what: 'A bird', calm: 'top', source: 'x' };
  const { pics, missing } = parsePics([ok, { ...ok, part: 'cover', id: 'zal-cover' }]);
  assert.deepEqual(pics.map(p => p.id), ['zal-cover', 'zal-0']);
  assert.equal(missing.length, 104);
  assert.deepEqual(Object.keys(pics[0]), ['story', 'part', 'id', 'w', 'h', 'focus', 'faces', 'tone', 'what']);
  for (const [bad, why] of [[{ part: 40, id: 'zal-40' }, /no such/], [{ id: 'zal-1' }, /should be/], [{ w: 0 }, /no size/], [{ focus: [0.8, 0, 0.5, 1] }, /outside/], [{ faces: [[0, 0, 2, 1]] }, /outside/], [{ tone: 'red' }, /tone/], [{ what: 'A \u2014 B' }, /dash/]]) assert.throws(() => parsePics([{ ...ok, ...bad }]), why);
  assert.throws(() => parsePics([ok, ok]), /twice/);
});

// The room storybook.js gives a painting on a screen (its fit()), near enough for the rules below, with its buttons.
const between = (lo, v, hi) => Math.max(lo, Math.min(hi, v));
const view = (W, H, pic) => {
  const tall = H > W, low = !tall && H < 480, c = low ? 1 : tall ? between(1.06, 0.77 + 0.0007 * W, 1.6) : between(1.1, 0.0015 * H, 2.3), right = W - Math.max(18, 0.022 * W);
  const shut = [right - 44 * c, 18 * c, right, 62 * c];
  if (tall) { const room = tallRoom(W, H, pic, H * 0.42); return { W, H: room, full: H, clear: [0, 0, W, room - 60], side: false, pad: 14, over: [shut] }; }
  const bar = low ? 78 : 141 * c, side = low ? Math.max(22, 0.03 * W) : Math.max(20, 0.044 * W), x = side + W * (low ? 0.446 : 0.326), top = low ? H - 54 : H - 99 * c, foot = top + (low ? 46 : 52 * c);
  const row = [[side, side + 144 * c], [W / 2 - 108 * c, W / 2 - 56 * c], [W / 2 + 56 * c, W / 2 + 108 * c], [W - side - 111 * c, W - side]];
  return { W, H: H - bar * 0.5, full: H, clear: [x, 0, W - x, H - bar], side: true, pad: Math.min(24, H * 0.03), over: [shut, ...row.map(([l, r]) => [l, top, r, foot])] };
};
const SCREENS = [[390, 844], [360, 640], [844, 390], [667, 375], [820, 1180], [1280, 720], [1440, 900], [1920, 1080], [2560, 1440]];
const SHAPES = [
  { w: 2560, h: 1100, focus: [0.3, 0.2, 0.4, 0.6], faces: [[0.1, 0.3, 0.05, 0.1], [0.8, 0.3, 0.05, 0.1]] },
  { w: 1400, h: 2560, focus: [0.2, 0.5, 0.6, 0.4], faces: [[0.4, 0.05, 0.1, 0.06], [0.5, 0.8, 0.1, 0.06]] },
  { w: 1800, h: 1800, focus: [0.1, 0.1, 0.3, 0.3], faces: [] },
  { w: 2560, h: 1700, focus: [0.6, 0.3, 0.3, 0.5], faces: [[0.7, 0.35, 0.05, 0.08]] },
];

// Where each head's face is, the middle half of its box, with the painting this far along from one place to the other.
const faces = (pic, { from, to }, t) => pic.faces.map(([x, y, w, h]) => {
  const k = from.k + (to.k - from.k) * t, X = from.x + (to.x - from.x) * t, Y = from.y + (to.y - from.y) * t, at = (v, len) => v * k * len;
  return [X + at(x + w / 4, pic.w), Y + at(y + h / 4, pic.h), X + at(x + w * 3 / 4, pic.w), Y + at(y + h * 3 / 4, pic.h)];
});

test('how a painting stands: every head whole, no face ever under a button, two thirds of it seen at the start, no hard edge, never still', () => {
  for (const [W, H] of SCREENS) for (const pic of [...SHAPES, ...TALE_PICS]) {
    const v = view(W, H, pic), f = frame(pic, v), size = `${W}x${H}`, say = `${pic.id || `${pic.w}x${pic.h}`} at ${size}`;
    for (let t = 0; t <= 1.001; t += 0.1) for (const [l, y0, r, y1] of faces(pic, f, t)) assert.ok(!v.over.some(o => l < o[2] - 0.5 && r > o[0] + 0.5 && y0 < o[3] - 0.5 && y1 > o[1] + 0.5), `${say}: a face is under a button, ${t.toFixed(1)} of the way`);
    for (const p of [f.from, f.to]) {
      const r = p.x + p.k * pic.w, b = p.y + p.k * pic.h;
      // An edge of it inside the screen always melts away. On a wide screen it reaches the top, and the right edge too
      // unless one of its heads would sit under the close button there: then it stands in from the edge by that button's width.
      assert.ok((p.x <= 0.5 || f.bare.l) && (p.y <= 0.5 || f.bare.t) && (r >= W - 0.5 || f.bare.r) && (b >= v.full - 0.5 || f.bare.b), `${say}: a hard edge`);
      if (v.side) assert.ok(r >= (pic.faces.some(([x, y, w, h]) => x + w > 0.75 && y < 0.3) ? v.over[0][0] - 8 : W - 0.5) && p.y <= 0.5, `${say}: a gap at the right or the top, ${W - r} ${p.y}`);
      assert.ok(!headsCut(pic, v, p), `${say}: a head is cut`);
    }
    assert.ok(f.to.k >= f.from.k && f.to.k <= f.from.k * 1.31, `${say}: ${f.to.k / f.from.k}`);
    // On the lowest screen a crowd may have nowhere to go that keeps its faces from under the buttons.
    if (size !== '667x375') assert.ok(f.to.k > f.from.k * 1.03 || Math.hypot(f.to.x - f.from.x, f.to.y - f.from.y) > 6, `${say}: it stands still`);
    const w = f.from.k * pic.w, h = f.from.k * pic.h, seen = (Math.min(W, f.from.x + w) - Math.max(0, f.from.x)) * (Math.min(v.H, f.from.y + h) - Math.max(0, f.from.y)) / (w * h);
    assert.ok(seen > 0.65, `${say}: ${(seen * 100).toFixed(0)}% of it seen at the start`);
  }
});

test('a painting under 1400 pixels is not grown past its real ones, unless the screen would stand half empty', () => {
  const small = TALE_PICS.filter(p => Math.max(p.w, p.h) < 1400);
  assert.equal(small.length, 9);
  for (const [W, H] of SCREENS) for (const pic of small) {
    const v = view(W, H, pic), f = frame(pic, v);
    assert.ok(f.to.k <= Math.max(1, v.H * 0.88 / pic.h) + 1e-6, `${pic.id} at ${W}x${H}: ${f.to.k.toFixed(2)}`);
  }
});
