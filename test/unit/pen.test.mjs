import { test } from 'node:test';
import assert from 'node:assert/strict';
import { penOf, still, stepsOf } from '../../web/src/pure/pen.js';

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
