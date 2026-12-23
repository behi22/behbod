import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { SOUNDS, PISHI, JESSI, PEN, PURR, HOWL_SECS, howlTimes, vary } from '../../web/src/audio/pure/residentsound.js';
import { residentSounds } from '../../web/src/audio/residents.js';
import { stats } from '../../web/src/audio/core.js';
import { mp3 } from './mp3.mjs';

const WEB = new URL('../../web/', import.meta.url), read = p => readFileSync(new URL(p, WEB), 'utf8');
// His picks (2026-12-21, the paw on the glass 12-23): the moment and the recording it plays. `soon`: no moment in the house yet.
const PICKS = [
  ['pishi', 'treat', 'maow'], ['pishi', 'seat', 'mrrp'], ['pishi', 'pen', 'meh'], ['pishi', 'birds', 'maow-birds'], ['pishi', 'hiss', 'hiss'],
  ['jessi', 'hello', 'woof-soft'], ['jessi', 'throw', 'woof-sharp'], ['jessi', 'drop', 'woof'], ['jessi', 'trick', 'woof'], ['jessi', 'done', 'woof-twice'],
  ['jessi', 'jar', 'woof-twice'], ['jessi', 'biscuit', 'woof'], ['jessi', 'toy', 'woof-twice'], ['jessi', 'tail', 'woof'], ['jessi', 'welcome', 'woof-twice'],
  ['jessi', 'beg', 'whine'], ['jessi', 'door', 'woof-twice', 'soon'], ['jessi', 'tag', 'woof-soft', 'soon'], ['jessi', 'ball', 'woof', 'soon'],
  ['pen', 'floor', 'pen-floor'], ['pen', 'desk', 'pen-desk'], ['pen', 'glass', 'paw-glass', 'soon'],
];
// The ones with a function of their own (the purr is petted, on my lap and kneading).
const OWN = ['purr', 'howl', 'fan', 'jar'];

test('every moment plays the recording he picked for it, and nothing else has one', () => {
  const TABLE = { pishi: PISHI, jessi: JESSI, pen: PEN };
  for (const [who, what, file] of PICKS) assert.equal(TABLE[who][what], file, `${who} ${what}`);
  assert.equal(Object.values(TABLE).flatMap(t => Object.keys(t)).length, PICKS.length);
  assert.deepEqual(Object.keys(SOUNDS).sort(), [...new Set([...PICKS.map(p => p[2]), ...OWN])].sort());
});

test('each moment in the house asks for a sound by a name that exists, and every name but those for moments to come is asked for', () => {
  const src = read('src/creatures.js'), asked = fn => [...src.matchAll(new RegExp(`\\b${fn}\\('(\\w+)'`, 'g'))].map(m => m[1]).sort();
  assert.deepEqual(asked('maow'), Object.keys(PISHI).sort());
  assert.deepEqual(asked('bark'), PICKS.filter(p => p[0] === 'jessi' && !p[3]).map(p => p[1]).sort());
  // A call left over from the made-up voices would throw in the frame loop and stop the picture for good.
  assert.deepEqual(src.match(/\b(?:s?fx\.(?:meow|bark|hiss|woof|chatter)|sfx\.purr|sound\.(?:tone|burst))\b|\bpurr\((?:true|false)\b/g), null);
});

test('the recordings are the ones named, small, and as long as the code says', () => {
  const dir = new URL('assets/residents/', WEB);
  assert.deepEqual(readdirSync(dir).sort(), Object.keys(SOUNDS).map(n => `${n}.mp3`).sort());
  assert.ok(Object.keys(SOUNDS).reduce((sum, n) => sum + statSync(new URL(`${n}.mp3`, dir)).size, 0) < 300e3);
  const secs = n => mp3(readFileSync(new URL(`${n}.mp3`, dir))).secs;
  assert.ok(Math.abs(secs('purr') - (PURR.loop + 2 * PURR.wrap)) < 0.002, `purr ${secs('purr')} s`);
  assert.ok(Math.abs(secs('howl') - HOWL_SECS) < 0.02, `howl ${secs('howl')} s`);
});

test('a sound played again differs a little, never enough to sound unnatural', () => {
  for (const [name, { level, bend }] of Object.entries(SOUNDS)) {
    assert.ok(bend > 0 && bend <= 0.05 && level > 0 && level <= 1.3, name);
    const low = vary(name, () => 0), high = vary(name, () => 1);
    assert.ok(Math.abs(low.rate - (1 - bend)) < 1e-9 && Math.abs(high.rate - (1 + bend)) < 1e-9, name);
    assert.ok(low.gain === level && high.gain >= level * 0.84 && high.gain < level, `${name} never louder than its level`);
    assert.notDeepEqual(vary(name), vary(name), name);
  }
});

test('the next howl waits for this one to end and a breath after it, her head up till just before its end', () => {
  for (const secs of [HOWL_SECS / (1 + SOUNDS.howl.bend), HOWL_SECS / (1 - SOUNDS.howl.bend), undefined]) {
    const { down, next } = howlTimes(100, secs), end = 100 + (secs ?? HOWL_SECS);
    assert.ok(next >= end + 0.5 && next <= end + 1, `next at ${next}, this one ends at ${end}`);
    assert.ok(down < end && down > end - 0.5, `head down at ${down}`);
  }
});

// The sound engine's few nodes these use: each remembers what it is connected to and what it was told.
function engine() {
  const param = value => ({ value, told: [], setTargetAtTime(v, t, fade) { this.told.push([v, t]); this.fade = fade; }, cancelScheduledValues(t) { this.told = this.told.filter(x => x[1] < t); } });
  const node = extra => ({ outs: [], connect(n) { this.outs.push(n); return n; }, disconnect() { this.cut = true; }, ...extra });
  const sources = [], sfxIn = node();
  const ctx = {
    currentTime: 0, state: 'running',
    createGain: () => node({ gain: param(1) }),
    createPanner: () => node({ positionX: param(0), positionY: param(0), positionZ: param(0) }),
    createBufferSource() { const n = node({ playbackRate: param(1), start(...a) { this.started = a; }, stop(t) { this.stopped = t; } }); sources.push(n); return n; },
    decodeAudioData: async b => { if (b.bad) throw new Error('cannot decode'); return { name: b.name, duration: 2 }; },
  };
  return { e: { ctx, sfxIn }, ctx, sources, sfxIn };
}
async function made({ missing = [], bad = [], down = [], hang = [] } = {}) {
  const asked = [], w = engine(), env = { on: false, ready: () => (env.on ? w.e : null), awake: () => (env.on && w.ctx.state === 'running' ? w.e : null) };
  let open = 0;
  globalThis.fetch = async (url, { signal }) => {
    const name = url.match(/^assets\/residents\/([a-z-]+)\.mp3$/)[1];
    asked.push(name);
    if (hang.includes(name)) return new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)));
    assert.equal(++open, 1, 'one at a time');
    await new Promise(r => setImmediate(r));
    open--;
    if (down.includes(name)) throw new TypeError('Failed to fetch');
    return { ok: !missing.includes(name), arrayBuffer: async () => ({ name, bad: bad.includes(name) }) };
  };
  const fx = residentSounds(env);
  return { ...w, env, fx, asked };
}
const placed = src => { let n = src; while (n && !n.positionX) n = n.outs[0]; return n && [n.positionX.value, n.positionY.value, n.positionZ.value]; };

test('nothing is fetched before the sound is on, then each file once, one at a time', async () => {
  const { fx, env, asked } = await made();
  await fx.loadResidents();
  assert.deepEqual(asked, []);
  env.on = true;
  await Promise.all([fx.loadResidents(), fx.loadResidents()]);
  await fx.loadResidents();
  assert.deepEqual(asked, Object.keys(SOUNDS));
  assert.deepEqual(fx.residentsMade(), Object.keys(SOUNDS));
});

test('each moment plays its own recording from where the animal is, and nothing with the sound off', async () => {
  const { fx, env, sources } = await made();
  env.on = true;
  await fx.loadResidents();
  for (const [who, what, file] of PICKS) {
    fx[who](what, { x: 3, y: 1, z: -7 });
    const src = sources.at(-1);
    assert.equal(src.buffer.name, file, `${who} ${what}`);
    assert.deepEqual(placed(src), [3, 1, -7]);
    assert.ok(Math.abs(src.playbackRate.value - 1) <= SOUNDS[file].bend);
  }
  fx.fan({ x: 1, y: 0, z: 0 }); assert.equal(sources.at(-1).buffer.name, 'fan');
  fx.rattle({ x: 1, y: 0, z: 0 }); assert.equal(sources.at(-1).buffer.name, 'jar');
  const howl = fx.howl({ x: 1, y: 0, z: 0 });
  assert.equal(sources.at(-1).buffer.name, 'howl');
  assert.equal(howl.secs, 2 / sources.at(-1).playbackRate.value, 'as long as this one really lasts');
  const n = sources.length;
  env.on = false;
  fx.jessi('drop', { x: 0, y: 0, z: 0 }); fx.purr({ x: 0, y: 0, z: 0 });
  assert.equal(fx.howl({ x: 0, y: 0, z: 0 }), null);
  assert.equal(sources.length, n);
});

test('while a phone holds the sound\'s clock nothing is saved up for later', async () => {
  const { fx, env, ctx, sources } = await made(), at = { x: 0, y: 0, z: 0 };
  env.on = true;
  await fx.loadResidents();
  ctx.state = 'suspended';
  for (const [who, what] of PICKS) fx[who](what, at);
  fx.fan(at); fx.rattle(at); fx.purr(at);
  assert.equal(fx.howl(at), null);
  assert.equal(sources.length, 0);
  ctx.state = 'running'; fx.pishi('birds', at);
  assert.equal(sources.length, 1);
});

test('a file missing, unreachable or that will not decode is silence for its moment alone', async () => {
  const { fx, env, sources, asked } = await made({ missing: ['woof'], down: ['howl', 'purr'], bad: ['hiss'] });
  env.on = true;
  await fx.loadResidents();
  assert.equal(asked.length, Object.keys(SOUNDS).length);
  fx.jessi('drop', { x: 0, y: 0, z: 0 }); fx.pishi('hiss', { x: 0, y: 0, z: 0 }); fx.purr({ x: 0, y: 0, z: 0 });
  assert.equal(fx.howl({ x: 0, y: 0, z: 0 }), null);
  assert.equal(sources.length, 0);
  fx.jessi('throw', { x: 0, y: 0, z: 0 });
  assert.equal(sources.length, 1);
});

test('a recording that did not come is asked for once more, a while later, and never again', async () => {
  const lost = ['howl', 'purr'], { fx, env, ctx, asked } = await made({ down: lost, bad: ['hiss'] });
  env.on = true;
  await fx.loadResidents();
  const n = Object.keys(SOUNDS).length;
  ctx.currentTime = 25; await fx.loadResidents();
  assert.equal(asked.length, n, 'not yet');
  lost.length = 0;
  ctx.currentTime = 35; await Promise.all([fx.loadResidents(), fx.loadResidents()]);
  assert.deepEqual(asked.slice(n).sort(), ['hiss', 'howl', 'purr']);
  assert.ok(fx.howl({ x: 0, y: 0, z: 0 }), 'back');
  ctx.currentTime = 900; await fx.loadResidents();
  assert.equal(asked.length, n + 3);
});

test('a recording that never answers holds up none of the others, and is given up after five minutes, not before', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { fx, env, ctx, asked } = await made({ hang: ['mrrp'] }), names = Object.keys(SOUNDS), settle = async () => { for (let i = 0; i < 60; i++) await new Promise(r => setImmediate(r)); };
  env.on = true;
  fx.loadResidents();
  await settle(); assert.equal(asked.length, names.indexOf('mrrp') + 1, 'its turn first');
  t.mock.timers.tick(3000);
  await settle(); assert.deepEqual(fx.residentsMade(), names.filter(n => n !== 'mrrp'));
  t.mock.timers.tick(296000);
  await settle(); ctx.currentTime = 57; fx.loadResidents(); await settle(); assert.equal(asked.length, names.length, 'still waited for');
  t.mock.timers.tick(1000);
  await settle(); ctx.currentTime = 90; fx.loadResidents(); assert.deepEqual(asked.slice(names.length), ['mrrp'], 'and asked for once more');
});

test('an animal has one voice: a new sound from it cuts the last one, the other\'s goes on', async () => {
  const { fx, env, ctx, sources } = await made(), at = { x: 0, y: 0, z: 0 };
  env.on = true;
  await fx.loadResidents();
  fx.howl(at); fx.pishi('birds', at);
  ctx.currentTime = 1;
  fx.jessi('jar', at);
  const [howl, maow, bark] = sources;
  assert.ok(bark.started[0] > 1.2, 'the jar is heard before her answer');
  assert.ok(howl.stopped > bark.started[0] && howl.stopped < bark.started[0] + 0.3, 'the howl gives way as she barks');
  assert.equal(maow.stopped, undefined);
});

test('her purr gives way at once to any other sound of hers, and to her getting up; never to Jessi', async () => {
  const at = { x: 0, y: 0, z: 0 }, stops = [fx => fx.purrOff(), ...Object.keys(PISHI).map(what => fx => fx.pishi(what, at))];
  for (const stop of stops) {
    const { fx, env, ctx, sources } = await made();
    env.on = true;
    await fx.loadResidents();
    fx.purrOff();
    fx.purr(at);
    const [purr] = sources, gain = purr.outs[0].gain;
    ctx.currentTime = 0.4;
    fx.jessi('drop', at);
    assert.ok(purr.stopped > PURR.secs);
    ctx.currentTime = 0.5;
    stop(fx);
    assert.deepEqual(gain.told.filter(x => x[1] >= 0.5), [[0, 0.5]], 'nothing brings it back');
    assert.ok(gain.fade <= 0.06 && purr.stopped > 0.7 && purr.stopped < 0.9, `gone within 0.3 s, let go at ${purr.stopped}`);
    // Petted again straight away: a new purr, which the end of the old one leaves alone.
    fx.purr(at);
    purr.onended();
    const n = sources.length;
    fx.purr(at, 5);
    assert.equal(sources.length, n);
  }
});

test('the purr loops its seamless middle from where she is, carries on while asked, and ends by itself', async () => {
  const { fx, env, ctx, sources } = await made();
  env.on = true;
  await fx.loadResidents();
  const loops = stats.loops;
  fx.purr({ x: 1, y: 0, z: 0 });
  const [src] = sources, gain = src.outs[0].gain;
  assert.ok(src.loop && src.loopStart === PURR.wrap && src.loopEnd === PURR.wrap + PURR.loop);
  assert.ok(src.started[1] >= PURR.wrap && src.started[1] <= PURR.wrap + PURR.loop);
  assert.equal(gain.value, 0, 'faded in from nothing');
  assert.deepEqual(gain.told.map(x => x[1]), [0, PURR.secs]);
  assert.ok(gain.told[0][0] > 0 && gain.told[1][0] === 0);
  assert.ok(src.stopped > PURR.secs + PURR.fadeOut * 5, 'stopped only once faded out');
  // Asked again each frame from my lap: one purr, moving with her, its end moved on.
  for (let t = 0; t < 4; t += 1 / 60) { ctx.currentTime = t; fx.purr({ x: 1 + t, y: 0, z: 0 }, 1); }
  assert.equal(sources.length, 1);
  assert.ok(placed(src)[0] > 4.9);
  assert.ok(src.stopped > 4.8 && src.stopped < 7, `stops at ${src.stopped}`);
  assert.equal(stats.loops, loops + 1);
  src.onended();
  assert.equal(stats.loops, loops);
  assert.ok(src.cut);
  fx.purr({ x: 1, y: 0, z: 0 });
  assert.equal(sources.length, 2, 'the next pet starts a new one');
});
