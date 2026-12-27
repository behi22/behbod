import { test } from 'node:test';
import assert from 'node:assert/strict';

// The page's frames and a graphics context that has caught up with a fence once it has been asked about it `lag` times.
const frames = [];
globalThis.document = { hidden: false };
globalThis.requestAnimationFrame = f => frames.push(f);
// Only frames move the time here: on a busy machine the page's 100 ms rescue for a tab that draws none counted as one.
globalThis.setTimeout = () => 0;
const tick = async () => { for (const f of frames.splice(0)) f(); await new Promise(r => setImmediate(r)); };
const { paceWith, settle, pause, soon, patience, allDone, endPacing, offstage, orStory } = await import('../../web/src/pace.js');
const { whenIdle } = await import('../../web/src/pure/slices.js');
const { makeLaying } = await import('../../web/src/pure/laying.js');
function rig({ lag = 2, lost = false } = {}) {
  const log = [];
  const gl = {
    SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3,
    isContextLost: () => lost,
    fenceSync: () => { log.push('fence'); return { asked: 0 }; },
    flush() {},
    getSyncParameter: s => (++s.asked >= lag ? 3 : 0),
    deleteSync() {},
  };
  return { log, renderer: { getContext: () => gl } };
}
const drain = async () => { for (let i = 0; i < 40; i++) await tick(); };

test('with no story playing the work is done at once and nothing waits', async () => {
  const { log, renderer } = rig();
  paceWith(renderer, () => null);
  soon('a', () => log.push('a'));
  assert.deepEqual(log, ['a']);
  await settle();
  assert.deepEqual(log, ['a']);
});

// Regression: with the story playing, the house's 107 canvases went to the graphics process in one go and the gold's
// shaders were built on the spot behind them, so the film's first frame came 4 s after the key.
test('while the story plays, each piece waits until the graphics process has done the one before, frames apart', async () => {
  const { log, renderer } = rig({ lag: 3 });
  paceWith(renderer, () => 'on');
  for (const k of ['a', 'b', 'c']) soon(k, () => log.push(k));
  assert.deepEqual(log, [], 'nothing done in the same moment');
  let seen = 0;
  for (let i = 0; i < 80 && log.length < 6; i++) { await tick(); seen++; }
  assert.deepEqual(log, ['fence', 'a', 'fence', 'b', 'fence', 'c']);
  // One before the fence, three till the graphics process is done, and two more for the story to catch up.
  assert.ok(seen >= 18, `six frames a piece, ${seen} frames`);
  endPacing();
});

// Regression: a 2D canvas painted in one turn reaches the graphics process only as that turn ends, so a fence placed in
// the same turn was done before the painting, and the house's 40 screens were all painted in under a second.
test('the fence after a piece goes in a frame later, behind what that piece painted', async () => {
  const { log, renderer } = rig({ lag: 1 });
  paceWith(renderer, () => 'on');
  soon('a', () => log.push('a'));
  soon('b', () => log.push('b'));
  for (let i = 0; i < 40 && !log.includes('b'); i++) { await tick(); log.push('frame'); }
  assert.equal(log[log.indexOf('a') + 1], 'frame', JSON.stringify(log));
  endPacing();
});

test('a piece asked for again before its turn is done once, in its first place, with the latest work', async () => {
  const { log, renderer } = rig({ lag: 1 });
  paceWith(renderer, () => 'on');
  soon('a', () => log.push('a1'));
  soon('b', () => log.push('b'));
  soon('a', () => log.push('a2'));
  await drain();
  assert.deepEqual(log.filter(x => x !== 'fence'), ['a2', 'b']);
  endPacing();
});

test('ending the pacing does whatever still waits at once, in order, and the pacing ends', async () => {
  const { log, renderer } = rig({ lag: 1000 });
  paceWith(renderer, () => 'on');
  soon('a', () => log.push('a'));
  soon('b', () => log.push('b'));
  endPacing();
  assert.deepEqual(log.filter(x => x !== 'fence'), ['a', 'b']);
  soon('c', () => log.push('c'));
  assert.deepEqual(log.filter(x => x !== 'fence'), ['a', 'b', 'c']);
});

test('the story skipped part way lets the rest go at once, with no more waiting', async () => {
  const { log, renderer } = rig({ lag: 1 });
  let on = true;
  paceWith(renderer, () => (on ? 'on' : null));
  for (const k of ['a', 'b', 'c']) soon(k, () => { log.push(k); on = false; });
  await drain();
  assert.deepEqual(log, ['fence', 'a', 'b', 'c']);
  endPacing();
});

test('a hidden page or a lost graphics context is not paced', async () => {
  const lost = rig({ lost: true });
  paceWith(lost.renderer, () => 'on');
  soon('a', () => lost.log.push('a'));
  assert.deepEqual(lost.log, ['a']);
  const hidden = rig();
  paceWith(hidden.renderer, () => 'on');
  document.hidden = true;
  soon('b', () => hidden.log.push('b'));
  await settle();
  document.hidden = false;
  assert.deepEqual(hidden.log, ['b']);
  endPacing();
});

test('nothing goes till the story is on screen, however soon the graphics process is done', async () => {
  const { log, renderer } = rig({ lag: 1 });
  let state = 'starting';
  paceWith(renderer, () => state);
  soon('a', () => log.push('a'));
  let done = false;
  settle().then(() => { done = true; });
  await drain();
  assert.deepEqual(log.filter(x => x !== 'fence'), []);
  assert.equal(done, false);
  state = 'on';
  await drain();
  assert.deepEqual(log.filter(x => x !== 'fence'), ['a']);
  assert.equal(done, true);
  endPacing();
});

// Regression: home was made ready only once the story was left, so 8 % of the line was always still to come.
test('a piece that fails leaves the ones after it their turn, and nobody waits for it for ever', async t => {
  const { log, renderer } = rig({ lag: 1 }), said = t.mock.method(console, 'warn', () => {});
  paceWith(renderer, () => 'on');
  soon('a', () => { throw new Error('no picture'); });
  soon('b', () => log.push('b'));
  let done = false;
  allDone().then(() => { done = true; });
  await drain();
  assert.ok(log.includes('b') && done, JSON.stringify(log));
  assert.equal(said.mock.callCount(), 1);
  endPacing();
});

test('it can be waited for that nothing is waiting its turn', async () => {
  const { log, renderer } = rig({ lag: 1 });
  paceWith(renderer, () => 'on');
  soon('a', () => { log.push('a'); soon('b', () => log.push('b')); });
  allDone().then(() => log.push('done'));
  await drain();
  assert.deepEqual(log.filter(x => x !== 'fence'), ['a', 'b', 'done']);
  endPacing();
});

test('how long a late file is waited for counts only while somebody waits at the door, not while the story plays', async () => {
  const { renderer } = rig(), real = performance.now;
  let story = 'on', now = 0, over = false;
  performance.now = () => now;
  try {
    paceWith(renderer, () => story);
    patience(100).then(() => { over = true; });
    const pass = async ms => { for (let i = 0; i < ms / 10; i++) { now += 10; await tick(); } };
    await pass(1000); assert.equal(over, false, 'the story plays');
    story = null; await pass(70); assert.equal(over, false, '70 ms at the door');
    await pass(60); assert.equal(over, true);
  } finally { performance.now = real; endPacing(); }
});

// Regression: every breath of the loading lasted two frames, with nobody watching any: 13.7 s to the open door in place of 10.4.
test('before the shut door with no story on, a breath is one frame, and only every so often', async () => {
  const { log, renderer } = rig(), real = performance.now;
  let now = 1000, done = 0;
  performance.now = () => now;
  try {
    paceWith(renderer, () => null);
    pause().then(() => { done++; });
    await new Promise(r => setImmediate(r)); assert.equal(done, 0, 'the first waits for a frame');
    await tick(); assert.equal(done, 1);
    now += 30; pause().then(() => { done++; }); await new Promise(r => setImmediate(r)); assert.equal(done, 2, 'none 30 ms on');
    now += 60; pause().then(() => { done++; }); await new Promise(r => setImmediate(r)); assert.equal(done, 2);
    await tick(); assert.equal(done, 3, 'one more after 60 ms');
    assert.deepEqual(log, []);
  } finally { performance.now = real; endPacing(); }
});

test('what nobody waits on goes behind the story one job at a time, the loading over or not', async () => {
  const { log, renderer } = rig({ lag: 1 });
  let story = 'on';
  paceWith(renderer, () => story);
  endPacing();
  for (const k of ['a', 'b']) whenIdle().then(() => log.push(k));
  await drain();
  assert.deepEqual(log, ['fence', 'a', 'fence', 'b']);
  story = null;
  globalThis.requestIdleCallback = f => { log.push('spare'); f(); };
  try { await whenIdle(); } finally { delete globalThis.requestIdleCallback; }
  assert.equal(log.at(-1), 'spare', 'the page\'s own spare time once it is over');
});

// Regression: the shaders' asking, the table, the wall pieces, the desktop and the backgammon set all waited for the same moment, and
// went to the graphics card together in it: two of my story's pictures lost every time.
test('jobs that wait side by side behind the story go one after the other, and all at once when it is over', async () => {
  const { log, renderer } = rig({ lag: 1 });
  let story = 'on';
  paceWith(renderer, () => story);
  const job = async k => { for (let i = 0; i < 3; i++) { await pause(); log.push(k + i); if (k === 'a' && i === 1) story = null; } };
  job('a'); job('b'); soon('c', () => log.push('c'));
  for (let i = 0; i < 30 && !log.includes('b0'); i++) await tick();
  assert.deepEqual(log.slice(0, 4), ['fence', 'a0', 'fence', 'b0']);
  await drain();
  assert.deepEqual(log.filter(x => x !== 'fence').sort(), ['a0', 'a1', 'a2', 'b0', 'b1', 'b2', 'c']);
  endPacing();
});

test('small pictures share a turn, a big one has its own', async () => {
  const { log, renderer } = rig({ lag: 1 });
  paceWith(renderer, () => 'on');
  const pic = (name, width, height) => ({ name, width, height });
  for (const k of [pic('a', 200, 200), pic('b', 200, 200), pic('big', 1024, 512), pic('c', 300, 300), pic('d', 300, 300)]) soon(k, () => log.push(k.name));
  await drain();
  assert.deepEqual(log, ['fence', 'a', 'b', 'fence', 'big', 'fence', 'c', 'fence', 'd']);
  endPacing();
});

// Regression: the coffee table's 8 seconds ran out while the page stood still for the very pictures it waited for, and it was bare
// as the door opened: every time in Firefox, and behind my story on a busy laptop.
test('a page that stands still for its own work does not use up the wait, and my story uses none of the table\'s', async () => {
  const { renderer } = rig(), real = performance.now;
  let story = 'on', now = 0, over = false, laid = null, come;
  performance.now = () => now;
  try {
    paceWith(renderer, () => story);
    const set = () => { over = false; makeLaying({ feast: null, bring: id => (id === 'shelf' ? Promise.resolve({ id }) : new Promise(done => { come = () => done({ id }); })), lay: x => { if (x.id !== 'shelf') laid = x.id; }, clear() {}, seen: () => true, say() {}, wait: patience }).behindTheBar().then(() => { over = true; }); };
    set();
    const pass = async (n, ms) => { for (let i = 0; i < n; i++) { now += ms; await tick(); } };
    await pass(1200, 10); assert.equal(over, false, 'twelve seconds of my story');
    story = null; await pass(5, 3000); assert.equal(over, false, 'five turns of three seconds');
    come(); await drain(); assert.deepEqual([laid, over], ['everyday', true]);
    set(); await pass(790, 10); assert.equal(over, false); await pass(20, 10); assert.equal(over, true, 'a table that never comes holds the door for eight seconds of a page that runs');
  } finally { performance.now = real; endPacing(); }
});

// Regression: the piano's first drawing, made while the story played, cost it 14 to 27 of its first 268 pictures.
test('what would cost the story pictures waits till it is over, and goes at once when none plays', async () => {
  let story = 'on', done = false;
  paceWith(rig().renderer, () => story);
  offstage().then(() => { done = true; });
  await drain();
  assert.equal(done, false);
  story = null;
  await tick();
  assert.equal(done, true);
  done = false; offstage().then(() => { done = true; });
  await new Promise(r => setImmediate(r));
  assert.equal(done, true, 'no story: not a frame of waiting');
});

test('the loading goes on once the job is done or the story begins, and a job that fails holds nobody', async () => {
  let story = null, went = 0, finish;
  paceWith(rig().renderer, () => story);
  const job = new Promise(r => { finish = r; });
  orStory(job).then(() => { went++; });
  await drain();
  assert.equal(went, 0, 'neither yet');
  story = 'starting';
  await tick();
  assert.equal(went, 1, 'the story began');
  story = null;
  orStory(job).then(() => { went++; });
  finish(); await tick(); await tick();
  assert.equal(went, 2, 'the job done');
  orStory(Promise.reject(new Error('no'))).then(() => { went++; });
  await tick(); await tick();
  assert.equal(went, 3, 'the job failed');
});
