import { test } from 'node:test';
import assert from 'node:assert/strict';

// The page's frames and a graphics context that has caught up with a fence once it has been asked about it `lag` times.
const frames = [];
globalThis.document = { hidden: false };
globalThis.requestAnimationFrame = f => frames.push(f);
// Only frames move the time here: on a busy machine the page's 100 ms rescue for a tab that draws none counted as one.
globalThis.setTimeout = () => 0;
const tick = async () => { for (const f of frames.splice(0)) f(); await new Promise(r => setImmediate(r)); };
const { paceWith, settle, soon, endPacing } = await import('../../web/src/pace.js');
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
  await settle();
  await drain();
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

// Regression: the house's biggest pictures (the view, the neon, the desk mat, the post-it, the framed kit, the laptop's
// stickers, the miniature) still cost the story frames painted one at a time, so they wait for its closing card.
test('a piece for the closing card waits out the story, then is done when the pacing ends, after the rest', async () => {
  const { log, renderer } = rig({ lag: 1 });
  paceWith(renderer, () => 'on');
  soon('big', () => log.push('big1'), { atCard: true });
  soon('a', () => log.push('a'));
  soon('big', () => log.push('big2'), { atCard: true });
  await drain();
  assert.deepEqual(log.filter(x => x !== 'fence'), ['a']);
  endPacing();
  assert.deepEqual(log.filter(x => x !== 'fence'), ['a', 'big2']);
});

test('the story skipped, what still waits goes at once, then the closing card\'s pieces, and what they ask for', async () => {
  const { log, renderer } = rig({ lag: 1000 });
  paceWith(renderer, () => 'on');
  soon('a', () => log.push('a'));
  soon('big', () => { log.push('big'); soon('up', () => log.push('up')); }, { atCard: true });
  soon('b', () => log.push('b'));
  endPacing();
  assert.deepEqual(log.filter(x => x !== 'fence'), ['a', 'b', 'big', 'up']);
  soon('big', () => log.push('big again'), { atCard: true });
  assert.deepEqual(log.filter(x => x !== 'fence'), ['a', 'b', 'big', 'up', 'big again']);
});

test('with no story, or a hidden page, a closing-card piece is done at once, and one held from before is dropped', async () => {
  const none = rig();
  paceWith(none.renderer, () => null);
  soon('big', () => none.log.push('big'), { atCard: true });
  assert.deepEqual(none.log, ['big']);
  const { log, renderer } = rig();
  paceWith(renderer, () => 'on');
  soon('big', () => log.push('old'), { atCard: true });
  document.hidden = true;
  soon('big', () => log.push('new'), { atCard: true });
  document.hidden = false;
  endPacing();
  assert.deepEqual(log, ['new']);
});

// A held picture's send waits with its painting (canvastex.js), and the painting asks for it again: sent once, painted.
test('a closing-card piece that asks again for another held one has it done once, there and then', async () => {
  const { log, renderer } = rig();
  paceWith(renderer, () => 'on');
  soon('paint', () => { log.push('paint'); soon('send', () => log.push('send'), { atCard: true }); }, { atCard: true });
  soon('send', () => log.push('blank send'), { atCard: true });
  endPacing();
  assert.deepEqual(log.filter(x => x !== 'fence'), ['paint', 'send']);
});
