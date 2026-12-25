import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Sound } from '../../web/sound.js';

// A sound clock and its gains that only remember what they were told.
function fake() {
  const param = value => ({ value, said: [],
    cancelScheduledValues(t) { this.said.push(['cancel', t]); },
    setValueAtTime(v, t) { this.said.push(['set', v, t]); this.value = v; },
    setTargetAtTime(v, t, k) { this.said.push(['to', v, t, k]); } });
  const calls = [];
  const ctx = { currentTime: 5, state: 'running',
    suspend() { calls.push('suspend'); ctx.state = 'suspended'; return Promise.resolve(); },
    resume() { calls.push('resume'); ctx.state = 'running'; return Promise.resolve(); } };
  const s = new Sound();
  Object.assign(s, { ctx, on: true, master: { gain: param(0.9) }, shown: { gain: param(1) } });
  return { s, ctx, calls };
}

test('a hidden page fades out first, then stops the sound; the Sound switch is left alone', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { s, ctx, calls } = fake();
    s.setHidden(true);
    const to = s.shown.gain.said.find(x => x[0] === 'to');
    assert.ok(to && to[1] === 0 && to[3] > 0 && to[3] * 3 < 0.2, `a fade to nothing that is nearly done before the stop: ${JSON.stringify(to)}`);
    assert.deepEqual(calls, [], 'not stopped dead');
    mock.timers.tick(250);
    assert.deepEqual(calls, ['suspend']);
    assert.equal(ctx.state, 'suspended');
    assert.equal(s.master.gain.said.length, 0, 'the master (the Sound switch, the film\'s hush) is never touched');
    assert.equal(s.on, true);
  } finally { mock.timers.reset(); }
});

test('shown again, it starts and fades back in from where it got to', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { s, ctx, calls } = fake();
    s.setHidden(true); mock.timers.tick(250);
    s.shown.gain.value = 0.002;
    s.setHidden(false);
    assert.deepEqual(calls, ['suspend', 'resume']);
    assert.equal(ctx.state, 'running');
    const said = s.shown.gain.said.slice(-3);
    assert.deepEqual(said.slice(0, 2), [['cancel', 5], ['set', 0.002, 5]], 'held where it was, no jump');
    assert.ok(said[2][0] === 'to' && said[2][1] === 1 && said[2][3] > 0, `then up to full: ${JSON.stringify(said[2])}`);
    assert.equal(s.master.gain.said.length, 0);
  } finally { mock.timers.reset(); }
});

test('hidden and shown again within a moment: the fade turns round and the sound never stops', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { s, calls } = fake();
    s.setHidden(true); mock.timers.tick(50);
    s.shown.gain.value = 0.4;
    s.setHidden(false); mock.timers.tick(1000);
    assert.deepEqual(calls, ['resume']);
    assert.deepEqual(s.shown.gain.said.at(-2), ['set', 0.4, 5]);
    assert.equal(s.shown.gain.said.at(-1)[1], 1);
  } finally { mock.timers.reset(); }
});

// Regression: an iPhone can refuse to restart the sound when the page comes back, and nothing ever woke it again.
test('a phone that will not restart the sound on its own gets it back on the next touch or key', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const was = { document: globalThis.document, add: globalThis.addEventListener, remove: globalThis.removeEventListener };
  const on = {};
  globalThis.document = { hidden: false };
  globalThis.addEventListener = (type, f) => { on[type] = f; };
  globalThis.removeEventListener = (type, f) => { if (on[type] === f) delete on[type]; };
  try {
    const { s, ctx, calls } = fake();
    ctx.resume = () => { calls.push('resume'); return Promise.resolve(); };
    s.setHidden(true); mock.timers.tick(250);
    s.setHidden(false); mock.timers.tick(400);
    assert.equal(ctx.state, 'suspended', 'the phone kept it stopped');
    assert.ok(on.pointerdown && on.keydown, 'so the next touch or key is waited for');
    ctx.resume = () => { calls.push('resume'); ctx.state = 'running'; return Promise.resolve(); };
    on.pointerdown();
    assert.equal(ctx.state, 'running');
    assert.ok(!on.pointerdown && !on.keydown, 'and both are let go once it plays');
  } finally {
    mock.timers.reset();
    Object.assign(globalThis, { document: was.document, addEventListener: was.add, removeEventListener: was.remove });
  }
});

// Regression: a call or Siri stops the sound with the page in view, and the switch went on saying it was on.
test('sound a phone stops by itself is started by the next press, the switch off until then and no knock saved up', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const h = startWith('running');
  try {
    const { s, on, shown } = h, made = [], source = s.ctx.createBufferSource;
    s.ctx.createBufferSource = () => { made.push(1); return source(); };
    s.ctx.state = 'interrupted'; s.ctx.onstatechange(); mock.timers.tick(400);
    assert.ok(on.pointerdown && s.shownOn === false && shown.at(-1) === false);
    s.chair(); s.key(); assert.equal(made.length, 0);
    on.pointerdown({ type: 'pointerdown' });
    assert.ok(s.ctx.state === 'running' && s.shownOn && shown.at(-1) === true && !on.pointerdown);
  } finally { h.done(); mock.timers.reset(); }
});

// Regression: once clicked the switch keeps the focus, so every key after that was taken for a press on it and none woke the sound.
test('with the focus still on the switch any key brings the sound back but the two that press it', () => {
  const { s, on, done } = startWith('suspended');
  try {
    const target = { closest: () => ({}) };
    for (const e of [{ type: 'pointerdown' }, { type: 'keydown', key: 'Enter' }, { type: 'keydown', key: ' ' }]) { on[e.type]({ ...e, target }); assert.equal(s.ctx.state, 'suspended', e.key || 'a click'); }
    on.keydown({ type: 'keydown', key: 'w', target });
    assert.ok(s.ctx.state === 'running' && s.shownOn);
  } finally { done(); }
});

test('before the sound has ever started, hiding the page does nothing', () => {
  const s = new Sound();
  assert.doesNotThrow(() => { s.setHidden(true); s.setHidden(false); });
  assert.equal(s.ctx, null);
});

// A sound clock the browser holds until it is woken (one set to hold sound started away from a key or a tap), or lets
// run. The page's window, document and listeners stand in until done() puts them back.
function startWith(state, { saved = null, begin = s => s.start(), counts = () => true } = {}) {
  const on = {}, clocks = [], shown = [], kept = { 'home.sound': saved }, was = { window: globalThis.window, document: globalThis.document, add: globalThis.addEventListener, remove: globalThis.removeEventListener };
  const node = () => ({ connect: n => n, start() {}, gain: { value: 0, setTargetAtTime(v) { this.value = v; } }, frequency: { value: 0 } });
  class Clock {
    constructor() { Object.assign(this, { state, sampleRate: 100, destination: {} }); clocks.push(this); }
    createGain() { return node(); } createBufferSource() { return node(); } createBiquadFilter() { return node(); } createOscillator() { return node(); }
    createBuffer(c, len) { return { getChannelData: () => new Float32Array(len) }; }
    resume() { if (counts(now)) { this.state = 'running'; this.onstatechange?.(); } return Promise.resolve(); }
  }
  let now = null;
  Object.assign(globalThis, { window: { AudioContext: Clock }, document: { hidden: false, addEventListener() {} },
    addEventListener: (type, f) => { on[type] = f; }, removeEventListener: (type, f) => { if (on[type] === f) delete on[type]; } });
  const done = () => Object.assign(globalThis, { window: was.window, document: was.document, addEventListener: was.add, removeEventListener: was.remove });
  const store = { get: k => kept[k] ?? null, set: (k, v) => { kept[k] = v; } };
  const s = new Sound(store, v => shown.push(v));
  // A press reaches whoever listens for it, then the switch if it was on one ('#snd', or the match's own '.g-snd').
  const press = (types, spot = null) => {
    for (const type of types) { now = type; on[type]?.({ type, target: { closest: q => (q.split(', ').includes(spot) ? {} : null) } }); }
    if (spot) s.toggle();
    now = null;
  };
  try { begin(s); } catch (e) { done(); throw e; }
  return { s, on, done, clocks, shown, kept, press };
}
const MOUSE = ['pointerdown', 'pointerup', 'click'];

// Regression: the house's sound took half a second or more to start, and my story waited for it at the door. It now starts
// once the story is on screen, after the key, which a browser set to hold sound does not count: there it waits for the
// next touch or key.
test('sound started after the key that asked for it, and held by the browser, gets going on the next touch or key', () => {
  const { s, on, done } = startWith('suspended');
  try {
    assert.ok(on.pointerdown && on.keydown, 'the next touch or key is waited for');
    on.keydown();
    assert.equal(s.ctx.state, 'running');
    assert.deepEqual(Object.keys(on), [], 'and then no longer');
  } finally { done(); }
});

test('sound the browser lets play at once waits for nothing', () => {
  const { s, on, done } = startWith('running');
  try {
    assert.equal(s.ctx.state, 'running');
    assert.deepEqual(Object.keys(on), []);
  } finally { done(); }
});

// Regression: the switch was not kept, so every visit began the same, and a page entered with no key or click before it
// (?auto) stayed without sound until the switch was found.
test('a first visit has the sound on, and the switch says so', () => {
  const { s, done, shown, kept } = startWith('running');
  try {
    assert.equal(s.on, true);
    assert.equal(s.master.gain.value, 0.9);
    assert.deepEqual(shown, [true]);
    assert.equal(kept['home.sound'], null, 'nothing is kept until the switch is used');
  } finally { done(); }
});

test('with no press before it, the first one anywhere starts the sound; until then the switch says off', () => {
  for (const types of [MOUSE, ['keydown']]) {
    const { s, on, done, clocks, shown, press } = startWith('running', { begin: s => s.startOnInput() });
    try {
      assert.equal(clocks.length, 0, 'nothing made before it may play');
      assert.equal(s.shownOn, false);
      press(types);
      assert.equal(clocks.length, 1);
      assert.ok(s.on && s.shownOn && shown.at(-1) === true);
      assert.deepEqual(Object.keys(on), [], 'and then no longer');
    } finally { done(); }
  }
});

test('that first press on the switch itself turns the sound on, not on and off again', () => {
  for (const state of ['running', 'suspended']) {
    const { s, done, kept, press } = startWith(state, { begin: s => (state === 'running' ? s.startOnInput() : s.start()) });
    try {
      assert.equal(s.shownOn, false);
      press(MOUSE, '#snd');
      assert.ok(s.on && s.shownOn, state);
      assert.equal(kept['home.sound'], 'on');
      press(MOUSE, '#snd');
      assert.ok(!s.on && !s.shownOn, state);
      assert.equal(s.master.gain.value, 0);
      assert.equal(kept['home.sound'], 'off');
    } finally { done(); }
  }
});

test('a visitor who turned the sound off gets none, whatever they press, until they turn it on again', () => {
  const { s, on, done, clocks, kept, press } = startWith('running', { saved: 'off', begin: s => { s.start(); s.startOnInput(); } });
  try {
    press(MOUSE); press(['keydown']);
    assert.equal(clocks.length, 0, 'nothing is even made');
    assert.deepEqual(Object.keys(on), []);
    assert.equal(s.shownOn, false);
    press(MOUSE, '#snd');
    assert.ok(s.on && s.shownOn);
    assert.equal(kept['home.sound'], 'on');
  } finally { done(); }
});

test('a visitor who left the sound on finds it on', () => {
  const { s, done } = startWith('running', { saved: 'on' });
  try { assert.ok(s.on && s.shownOn); } finally { done(); }
});

// Safari's rule: the start of a touch does not count as asking for sound, its end does.
test('a touch whose start does not count is not used up: the sound starts at its end, and the switch says off till then', () => {
  const { s, done, press, shown } = startWith('suspended', { begin: s => s.startOnInput(), counts: type => type === 'click' || type === 'keydown' });
  try {
    press(['pointerdown', 'pointerup']);
    assert.equal(s.ctx.state, 'suspended');
    assert.equal(s.shownOn, false);
    assert.ok(!shown.includes(true));
    press(['click']);
    assert.equal(s.ctx.state, 'running');
    assert.equal(s.shownOn, true);
  } finally { done(); }
});

// Regression: a match open while the browser held the sound showed it on, and a press on its button woke the sound and
// switched it off again, for good.
test("the match's own switch is told what is heard, and a press on it while the sound is held turns it on, never off", () => {
  const { s, done, kept, press } = startWith('suspended'), told = [];
  try {
    const away = s.watch(v => told.push(v));
    press(MOUSE, '.g-snd');
    assert.ok(s.on && s.shownOn);
    assert.equal(kept['home.sound'], 'on');
    assert.equal(told.at(-1), true);
    press(MOUSE, '.g-snd');
    assert.equal(told.at(-1), false);
    assert.equal(kept['home.sound'], 'off');
    away();
    const n = told.length;
    press(MOUSE, '#snd');
    assert.equal(told.length, n, 'and once the match is closed, no longer');
  } finally { done(); }
});

// Regression: straight in from my story the sound was made, quieted and let come back in one moment. The cancelling took the quiet
// away again, and the house was at full from its first instant.
test('quiet under my story, and up from nothing after it, also when all of it happens in one moment', () => {
  const { s } = fake();
  const heard = () => { let v = 0.9; const at = []; for (const x of s.master.gain.said) { if (x[0] === 'cancel') { at.length = 0; } else at.push(x); } for (const x of at) if (x[0] === 'set') v = x[1]; return [v, at.at(-1)]; };
  s.hush(true); assert.equal(heard()[0], 0);
  s.hush(false); assert.deepEqual(heard(), [0, ['to', 0.9, 5, 0.3]]);
  s.master.gain.said.length = 0; s.hush(false);
  assert.ok(!s.master.gain.said.some(x => x[0] === 'set'), 'already up, it is not put down again');
  s.on = false; s.hush(true); s.hush(false); assert.equal(heard()[1][1], 0, 'switched off it stays off');
});
