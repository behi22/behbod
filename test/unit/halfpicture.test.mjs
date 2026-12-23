// Pictures at half size: how large, one at a time, the whole one freed, and what happens where a worker or a resize is missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { halfOf, halfPicture } from '../../web/src/halfpicture.js';

test('half each way, and a small picture stays whole', () => {
  assert.deepEqual(halfOf(1536, 1536), [768, 768]);
  assert.deepEqual(halfOf(768, 1286), [384, 643]);
  assert.deepEqual(halfOf(512, 512), [512, 512]);
  assert.deepEqual(halfOf(512, 256), [512, 256]);
  assert.deepEqual(halfOf(4096, 4096), [2048, 2048]);
});

test('and never wider than asked', () => {
  assert.deepEqual(halfOf(2048, 1024, 768), [768, 384]);
  assert.deepEqual(halfOf(1536, 1536, 768), [768, 768]);
  assert.deepEqual(halfOf(768, 1344, 768), [384, 672]);
  assert.deepEqual(halfOf(512, 512, 768), [512, 512]);
});

// A browser of our own: a worker that answers when told, pictures that remember being closed, a page that may resize.
const kept = Object.fromEntries(['Worker', 'createImageBitmap', 'fetch', 'location'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
function browser({ worker = 'works', resizes = true } = {}) {
  const seen = { workers: [], asked: [], bitmaps: [] };
  const set = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  set('location', { href: 'https://house.test/' });
  set('fetch', async url => ({ ok: !url.includes('gone'), status: 404, blob: async () => ({ url }) }));
  set('createImageBitmap', async (from, opts) => {
    if (opts && !resizes) throw new Error('no resize here');
    const bmp = { width: opts?.resizeWidth ?? 1536, height: opts?.resizeHeight ?? 1024, close() { this.closed = true; } };
    seen.bitmaps.push(bmp);
    return bmp;
  });
  set('Worker', worker === 'none' ? undefined : class {
    constructor() { if (worker === 'refused') throw new Error('refused'); seen.workers.push(this); }
    postMessage(url) { seen.asked.push(url); if (worker === 'breaks') queueMicrotask(() => this.onerror(new Error('no module workers'))); }
    answer(data) { this.onmessage({ data }); }
    terminate() { this.gone = true; }
  });
  return seen;
}
test.after(() => { for (const [k, d] of Object.entries(kept)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; });
const settle = () => new Promise(done => setTimeout(done, 5));

test('one worker makes them one at a time, and goes when the last is done', async () => {
  const s = browser(), a = halfPicture('a.webp'), b = halfPicture('b.webp', 768);
  await settle();
  assert.deepEqual(s.asked, [{ url: 'https://house.test/a.webp', most: undefined }], 'the second waits for the first');
  s.workers[0].answer({ bitmap: 'A' });
  assert.equal(await a, 'A');
  await settle();
  assert.deepEqual([s.workers.length, s.asked[1], s.workers[0].gone], [1, { url: 'https://house.test/b.webp', most: 768 }, undefined]);
  s.workers[0].answer({ bitmap: 'B' });
  assert.equal(await b, 'B');
  assert.ok(s.workers[0].gone);
});

for (const worker of ['none', 'refused', 'breaks']) test(`a worker that ${{ none: 'does not exist', refused: 'cannot be made', breaks: 'breaks' }[worker]}: the page makes each picture itself, and frees the whole one`, async () => {
  const s = browser({ worker }), [a, b] = await Promise.all([halfPicture('a.webp'), halfPicture('b.webp')]);
  assert.deepEqual([a.width, a.height, b.width], [768, 512, 768]);
  assert.deepEqual(s.bitmaps.map(x => !!x.closed), [true, false, true, false]);
  assert.ok(s.workers.every(w => w.gone));
});

test('the page keeps to the widest too', async () => {
  browser({ worker: 'none' });
  assert.equal((await halfPicture('a.webp', 384)).width, 384);
});

test('a browser that cannot resize gets the picture whole', async () => {
  browser({ worker: 'none', resizes: false });
  const a = await halfPicture('a.webp');
  assert.deepEqual([a.width, a.closed], [1536, undefined]);
});

test('a picture that is not there says so, and the next one still comes', async () => {
  browser({ worker: 'none' });
  const gone = halfPicture('gone.webp'), next = halfPicture('b.webp');
  await assert.rejects(gone, /gone\.webp \(404\)/);
  assert.equal((await next).width, 768);
});

// Last: once a worker has kept silent, none is asked again.
test('a worker that never begins costs three seconds once, then the page makes them all', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const s = browser(), all = ['a.webp', 'b.webp', 'c.webp'].map(u => halfPicture(u)), turn = () => new Promise(setImmediate);
  await turn(); t.mock.timers.tick(2900); await turn();
  assert.equal(s.bitmaps.length, 0);
  t.mock.timers.tick(200);
  assert.deepEqual((await Promise.all(all)).map(b => b.width), [768, 768, 768]);
  assert.deepEqual([s.workers.length, s.workers[0].gone, s.asked.length], [1, true, 1]);
});
