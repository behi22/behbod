import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inTime } from '../../web/src/pure/intime.js';
import { makeNard } from '../../web/src/nard/index.js';

test('a job that answers in time is its answer, or its own error', async () => {
  assert.equal(await inTime(Promise.resolve(7), 50), 7);
  await assert.rejects(inTime(Promise.reject(new Error('mine')), 50), /mine/);
});

test('a job that never answers is given up, and one that comes later still comes', async () => {
  let done; const late = new Promise(yes => { done = yes; });
  await assert.rejects(inTime(late, 20), /no answer in time/);
  done('here');
  assert.equal(await inTime(late, 20), 'here');
});

test('the backgammon set: a download that hangs is given up each time it is waited for, and is one download', async () => {
  let asked = 0, done;
  const nard = makeNard({}, { fetchSet: () => { asked++; return new Promise(yes => { done = yes; }); }, wait: 20 });
  for (let i = 0; i < 2; i++) await assert.rejects(nard.load({ small: false }), e => e.away === true);
  assert.equal(asked, 1);
  done('set');
  assert.equal(await nard.load({ small: false }), 'set');
  assert.equal(nard.set, 'set');
});

test('the backgammon set: a download that failed is begun again by the next who asks', async () => {
  let asked = 0;
  const nard = makeNard({}, { fetchSet: async () => { if (!asked++) throw new Error('gone'); return 'set'; }, wait: 50 });
  await assert.rejects(nard.load({}), e => e.away === true && /gone/.test(e.message));
  assert.equal(await nard.load({}), 'set');
});
