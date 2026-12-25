import { test } from 'node:test';
import assert from 'node:assert/strict';
import { penOf, still, stepsOf, soften } from '../../web/src/pure/pen.js';

// Regression: these pictures were painted by the graphics card, which held my story at the door while it learned each kind of
// gradient (23 of its pictures lost).
test('a pen paints with the processor, and a still is painted once, in its size', () => {
  const asked = [], made = [];
  const paper = () => { const c = { getContext: (kind, how) => { asked.push([kind, how]); return { canvas: c }; } }; made.push(c); return c; };
  globalThis.document = { createElement: paper };
  try {
    assert.equal(penOf(paper()).canvas, made[0]);
    let painted = 0;
    const c = still(30, 20, (g, w, h) => { painted++; assert.equal(g.canvas, c0()); assert.ok(w === undefined || (w === 30 && h === 20)); });
    function c0() { return made[1]; }
    assert.equal(c, made[1]); assert.deepEqual([c.width, c.height, painted], [30, 20, 1]);
    for (const [kind, how] of asked) { assert.equal(kind, '2d'); assert.equal(how.willReadFrequently, true); }
  } finally { delete globalThis.document; }
});

// Regression: the desktop painted whole behind my story held the graphics card for 80 ms, two of the story's pictures.
test('a painting taken down in steps paints nothing at first, then the very same strokes in the same order', () => {
  const pen = log => ({
    font: 'a', fillStyle: 'black', kept: [],
    save() { this.kept.push([this.font, this.fillStyle]); log.push('save'); }, restore() { [this.font, this.fillStyle] = this.kept.pop(); log.push('restore'); },
    measureText(s) { return { width: s.length * (this.font === 'big' ? 20 : 10) }; },
    fillText(s, x) { log.push(`${s}@${x} ${this.font} ${this.fillStyle}`); }, fillRect(...a) { log.push(`rect ${a} ${this.fillStyle}`); },
  });
  const paint = g => { g.fillRect(0, 0, 9, 9); g.save(); g.font = 'big'; g.fillStyle = 'red'; g.fillText('hey', g.measureText('hey').width); g.restore(); g.fillText('low', g.measureText('low').width); g.fillStyle = 'blue'; g.fillRect(1, 1, 2, 2); };
  const once = [], bit = [], a = pen(once), b = pen(bit);
  paint(a);
  const steps = stepsOf(b, paint);
  assert.deepEqual(bit.filter(s => !/^(save|restore)$/.test(s)), [], 'nothing painted yet');
  assert.deepEqual([b.font, b.fillStyle], ['a', 'black'], 'the pen as it was');
  bit.length = 0;
  for (const s of steps) s.run();
  assert.deepEqual(bit, once);
  assert.deepEqual([b.font, b.fillStyle], [a.font, a.fillStyle]);
  assert.equal(steps.filter(s => s.first).length, 3, 'a box, and words in two sizes');
});

test('a picture gone soft: an even one stays as it was, a bright dot spreads the same to every side and none of its light is lost', () => {
  const W = 41, H = 31, soft = (put, dots) => {
    const data = new Uint8ClampedArray(W * H * 4).fill(255);
    for (let i = 0; i < W * H; i++) data.set(put(i % W, Math.floor(i / W)), i * 4);
    let back = null;
    soften({ getImageData: () => ({ data }), putImageData: (img, x, y) => { back = img; assert.deepEqual([x, y], [0, 0]); } }, W, H, dots);
    return (x, y) => [...back.data.slice((y * W + x) * 4, (y * W + x) * 4 + 4)];
  };
  const even = soft(() => [90, 40, 200], 1.75);
  for (const [x, y] of [[0, 0], [20, 15], [40, 30]]) assert.deepEqual(even(x, y), [90, 40, 200, 255]);
  const box = soft((x, y) => (Math.abs(x - 20) < 3 && Math.abs(y - 15) < 3 ? [250, 0, 0] : [0, 0, 0]), 1.75);
  assert.deepEqual([box(16, 15), box(20, 11), box(20, 19)], [box(24, 15), box(24, 15), box(24, 15)]);
  assert.ok(box(20, 15)[0] > box(18, 15)[0] && box(18, 15)[0] > box(16, 15)[0] && box(16, 15)[0] > 0);
  let light = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) light += box(x, y)[0];
  assert.ok(Math.abs(light - 25 * 250) < 25 * 250 * 0.03, String(light));
  // The middle of an edge between dark and bright is halfway, and one blur's width off it 84 % of the way.
  const edge = soft(x => (x < 20 ? [0, 0, 0] : [200, 200, 200]), 2);
  assert.ok(Math.abs((edge(19, 9)[0] + edge(20, 9)[0]) / 2 - 100) <= 1 && Math.abs((edge(21, 9)[0] + edge(22, 9)[0]) / 2 - 168) <= 3, `${edge(21, 9)[0]} ${edge(22, 9)[0]}`);
});
