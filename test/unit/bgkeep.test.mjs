// The backgammon board made ready ahead of the press (web/src/games/pure/bgkeep.js) and its helper off the page
// (web/src/games/bghelper.js), with stand-ins for both.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeKeep, madeWhole } from '../../web/src/games/pure/bgkeep.js';
import { makeHelper } from '../../web/src/games/bghelper.js';

const turn = () => new Promise(r => setTimeout(r, 0));
// A board that is built in `steps` pieces, stops as soon as nobody wants it, and counts how many are being built.
function bench(steps = 5) {
  const log = { building: 0, most: 0, pieces: 0, boards: [], helpers: [] };
  const make = async (room, mine) => {
    log.most = Math.max(log.most, ++log.building);
    try {
      for (let i = 0; i < steps; i++) { await turn(); if (mine.gone) return null; log.pieces++; }
      const board = { room, gone: 0, destroy() { this.gone++; } };
      log.boards.push(board);
      return board;
    } finally { log.building--; }
  };
  const help = () => { const h = { stopped: 0, stop() { this.stopped++; } }; log.helpers.push(h); return h; };
  return { log, keep: makeKeep({ make, help }) };
}

test('near the table one board is made, and every game of the visit gets that one', async () => {
  const { log, keep } = bench(), a = keep.ready('house');
  assert.equal(keep.ready('house'), a);
  const board = await a.view;
  assert.equal(await keep.ready('house', true).view, board);
  assert.deepEqual([log.boards.length, board.room, a.waited], [1, 'house', true]);
});

// Regression: closing while the board was being set up let the whole of it go on, and opening again built two at once.
test('left while it is being made: it stops there, and the next one waits until it has', async () => {
  const { log, keep } = bench(), a = keep.ready('house');
  await turn(); await turn(); await turn();
  keep.giveBack();
  const sofar = log.pieces, b = keep.ready('house');
  assert.equal(await a.view, null);
  assert.equal(log.pieces, sofar);
  assert.ok(await b.view);
  assert.deepEqual([log.most, log.boards.length, log.helpers.map(h => h.stopped)], [1, 1, [1, 0]]);
});

test('left when it is ready: everything is given back, once', async () => {
  const { log, keep } = bench(), a = keep.ready('house');
  await a.view;
  keep.giveBack(); keep.giveBack();
  assert.deepEqual([log.boards[0].gone, log.helpers[0].stopped], [1, 1]);
});

test('left in the very moment it is done: it is given back all the same', async () => {
  let done;
  const board = { gone: 0, destroy() { this.gone++; } }, keep = makeKeep({ make: () => new Promise(r => { done = r; }), help: () => ({ stop() {} }) });
  const a = keep.ready('house');
  await turn();
  done(board); keep.giveBack();
  assert.equal(await a.view, null);
  assert.equal(board.gone, 1);
});

test('one that could not be made is made again at the next press', async () => {
  let tries = 0;
  const keep = makeKeep({ make: async () => { if (!tries++) throw new Error('no'); return { destroy() {} }; }, help: () => ({ stop() {} }) });
  await assert.rejects(keep.ready('house').view, /no/);
  await turn();
  assert.ok(await keep.ready('house').view);
});

// ---------- the helper ----------
const worker = () => ({ asked: [], ended: false, postMessage(q) { this.asked.push(q); }, terminate() { this.ended = true; } });

// Regression: closing a game answered what it was still waiting for as if the helper were broken, and the page then did
// those sums itself, 200 ms and more of them, with the game gone.
test('a closed game gets "never mind", never "work it out yourself"', async () => {
  const w = worker(), h = makeHelper(() => w), waiting = [h.ask({ kind: 'pour' }), h.ask({ kind: 'hint' })];
  h.forget();
  assert.deepEqual(await Promise.all(waiting), [null, null]);
  // The helper is there for the next game, and a late answer to the last one goes nowhere.
  const next = h.ask({ kind: 'toss' });
  w.onmessage({ data: { id: w.asked[0].id, out: 'late' } });
  w.onmessage({ data: { id: w.asked[2].id, out: 'path' } });
  assert.equal(await next, 'path');
  const last = h.ask({ kind: 'bot' });
  h.stop();
  assert.deepEqual([await last, await h.ask({ kind: 'bot' }), w.ended], [null, null, true]);
});

test('a browser the helper cannot run in: the page is told so', async () => {
  const none = makeHelper(() => { throw new Error('no workers'); });
  assert.equal(await none.ask({ kind: 'bot' }), undefined);
  const w = worker(), breaks = makeHelper(() => w), asked = breaks.ask({ kind: 'bot' });
  w.onerror({ preventDefault() {} });
  assert.deepEqual([await asked, await breaks.ask({ kind: 'bot' }), w.ended], [undefined, undefined, true]);
});

// Regression: with the network out of reach the helper failed without a word, and the bot rolled for good.
test('a question nobody answers is given up after a while, and a late answer goes nowhere', async () => {
  const w = worker(), h = makeHelper(() => w, 30), asked = h.ask({ kind: 'bot' });
  assert.equal(await asked, undefined);
  w.onmessage({ data: { id: w.asked[0].id, out: 'late' } });
  const next = h.ask({ kind: 'bot' });
  w.onmessage({ data: { id: w.asked[1].id, out: 'in time' } });
  assert.equal(await next, 'in time');
});

test('the helper itself says so when it cannot work something out', async () => {
  const said = [], warn = console.warn;
  globalThis.postMessage = m => said.push(m); globalThis.onmessage = null;
  console.warn = () => {};
  try {
    await import('../../web/src/games/bgworker.js');
    await globalThis.onmessage({ data: { id: 7, kind: 'toss', st: null, n: 2 } });
    assert.deepEqual(said, [{ id: 7, out: undefined }]);
  } finally { console.warn = warn; delete globalThis.postMessage; delete globalThis.onmessage; }
});

// A graphics card that can be taken away and given back.
const nobody = () => false;
function card() {
  const on = new Set(), back = new Set(), c = { away: false, lost: () => c.away, onLoss(fn) { on.add(fn); return () => on.delete(fn); }, back: () => new Promise(r => back.add(r)),
    take() { c.away = true; for (const fn of on) fn(); }, give() { c.away = false; for (const r of back) r(); back.clear(); }, listeners: on };
  return c;
}
const madeIn = (steps, log, cut) => (async () => { const n = ++log.begun; for (let i = 0; i < steps; i++) { await turn(); if (cut()) return null; } const v = { n, gone: 0, destroy() { this.gone++; } }; log.views.push(v); return v; })();

test('made with the graphics card there all along: once, and nothing listens any more', async () => {
  const c = card(), log = { begun: 0, views: [] }, v = await madeWhole(c, cut => madeIn(3, log, cut), nobody);
  assert.deepEqual([log.begun, v.n, v.gone, c.listeners.size], [1, 1, 0, 0]);
});

// Regression: the reflections made before the loss stayed black for the rest of the visit.
test('the graphics card taken away while it is being made: begun again, but only once the card is back', async () => {
  const c = card(), log = { begun: 0, views: [] }, v = madeWhole(c, cut => madeIn(4, log, cut), nobody);
  await turn(); await turn();
  c.take();
  for (let i = 0; i < 8; i++) await turn();
  assert.deepEqual([log.begun, log.views.length], [1, 0]);
  c.give();
  assert.deepEqual([(await v).n, log.begun, c.listeners.size], [2, 2, 0]);
});

test('taken and given back at once: begun again all the same, and what the first still brings is destroyed', async () => {
  const c = card(), log = { begun: 0, views: [] }, v = madeWhole(c, () => madeIn(3, log, () => false), nobody);
  await turn();
  c.take(); c.give();
  assert.equal((await v).n, 2);
  for (let i = 0; i < 4; i++) await turn();
  assert.deepEqual(log.views.map(w => [w.n, w.gone]), [[1, 1], [2, 0]]);
});

test('a making that waits for ever for what it lost does not hold up the next', async () => {
  const c = card(), log = { begun: 0, views: [] }, v = madeWhole(c, cut => (log.begun ? madeIn(2, log, cut) : (log.begun++, new Promise(() => {}))), nobody);
  await turn();
  c.take(); c.give();
  assert.equal((await v).n, 2);
});

test('an error is passed on, but not one that only comes from the loss', async () => {
  const c = card(), log = { begun: 0, views: [] };
  await assert.rejects(madeWhole(c, async () => { throw new Error('no board'); }, nobody), /no board/);
  let first = true;
  const v = madeWhole(c, async cut => { if (!first) return madeIn(1, log, cut); first = false; c.away = true; throw new TypeError('no shader'); }, nobody);
  await turn();
  c.give();
  assert.equal((await v).n, 1);
});

test('given up by whoever asked, with the card there or away: nothing comes, and it is not begun over and over', async () => {
  const c = card();
  let begun = 0;
  assert.equal(await madeWhole(c, async () => { begun++; return null; }, nobody), null);
  c.away = true;
  const v = madeWhole(c, async () => { begun++; return null; }, nobody);
  await turn();
  assert.equal(begun, 1);
  c.give();
  assert.equal(await v, null);
  assert.equal(begun, 2);
});

// Regression: on a card lost to the making itself it was begun again without end, and the house went black each time.
test('a card lost at every making: begun again once, once more if somebody has pressed, and then it says so', async () => {
  const c = card();
  let begun = 0, pressed = false;
  // `at`: the making during which somebody presses.
  const costs = at => async cut => { if (++begun === at) pressed = true; await turn(); c.take(); c.give(); await turn(); return cut() ? null : { destroy() {} }; };
  for (const [at, first, makings] of [[0, false, 2], [0, true, 2], [2, false, 3]]) {
    begun = 0; pressed = first;
    await assert.rejects(madeWhole(c, costs(at), () => pressed), /lost each time/);
    for (let i = 0; i < 5; i++) await turn();
    assert.deepEqual([begun, c.listeners.size], [makings, 0], `pressed ${first || `while number ${at} is made`}`);
  }
});

test('beside the table the card was lost each time: the press makes the board anew and gets it', async () => {
  const c = card(), log = { begun: 0, views: [] };
  const costly = async () => { log.begun++; c.take(); c.give(); return null; };
  const keep = makeKeep({ help: () => ({ stop() {} }), make: (room, mine) => madeWhole(c, cut => (log.begun < 2 ? costly() : madeIn(3, log, cut)), () => mine.waited) });
  await assert.rejects(keep.ready('house').view, /lost each time/);
  await turn();
  assert.equal(log.begun, 2);
  assert.equal((await keep.ready('house', true).view).n, 3);
});
