// The backgammon board made ready ahead of the press (web/src/games/pure/bgkeep.js) and its helper off the page
// (web/src/games/bghelper.js), with stand-ins for both.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeKeep } from '../../web/src/games/pure/bgkeep.js';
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
