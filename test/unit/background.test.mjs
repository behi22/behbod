import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { STORY, UNDER, SOUNDS, FILE, HEARTH, DOOR, PRINTER, gainFor, heardAt, soon, cityTop } from '../../web/src/audio/pure/background.js';
import { makeBackground, seamless } from '../../web/src/audio/background.js';
import { stats } from '../../web/src/audio/core.js';
import { mp3 } from './mp3.mjs';

// Standing places all over the house, 50 cm apart: x, north, height of the floor.
const PLACES = [];
for (let x = 0; x <= 22; x += 0.5) for (let n = 0; n <= 15; n += 0.5) PLACES.push([x, n, x >= 2.4 && x <= 9.8 && n >= 7 && n <= 13.6 ? -0.45 : 0]);
for (let x = 0; x <= 11; x += 0.5) for (let n = 0; n <= 4.5; n += 0.5) PLACES.push([x, n, 3]);
for (let x = 3; x <= 19; x += 0.5) for (let n = 15.2; n <= 17.9; n += 0.3) PLACES.push([x, n, 0]);
for (let x = 5.5; x <= 18; x += 0.5) for (let n = -6.5; n <= -0.4; n += 0.5) PLACES.push([x, n, 0]);
const together = heard => 10 * Math.log10(Object.entries(heard).reduce((s, [n, v]) => s + (v * 10 ** (SOUNDS[n].loud / 20)) ** 2, 1e-12));

test('no background sound comes nearer to my story than the rule, alone or all together, anywhere, wet or dry', () => {
  for (const [name, { loud }] of Object.entries(SOUNDS)) assert.ok(loud <= STORY - UNDER.each, name);
  let top = -99, where;
  for (const p of PLACES) for (const wet of [false, true]) {
    const heard = heardAt(...p, wet, true), l = together(heard);
    for (const [name, v] of Object.entries(heard)) assert.ok(v >= 0 && v <= 1 && name in SOUNDS, `${name} ${v} at ${p}`);
    if (l > top) { top = l; where = [...p, wet]; }
  }
  assert.ok(top <= STORY - UNDER.all, `${top.toFixed(1)} LUFS at ${where}`);
  assert.ok(Math.abs(20 * Math.log10(gainFor('fire')) - (SOUNDS.fire.loud - FILE)) < 1e-9);
});

test('nothing jumps as I walk: no sound moves by a tenth in ten centimetres, through the terrace door too', () => {
  const walk = (a, b) => {
    const steps = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
    for (const wet of [false, true]) for (let i = 0, was; i <= steps; i++) {
      const p = a.map((v, k) => v + ((b[k] - v) * i) / steps), h = heardAt(...p, wet, true);
      if (was) for (const n of Object.keys(h)) assert.ok(Math.abs(h[n] - was[n]) < 0.1, `${n} at ${p.map(v => v.toFixed(1))}: ${was[n].toFixed(2)} to ${h[n].toFixed(2)}`);
      was = h;
    }
  };
  walk([11.7, 10, 0], [11.7, 17.9, 0]); walk([11.2, 12, 0], [12.2, 17, 0]);
  walk([2, 10.4, -0.45], [20, 3, 0.45]); walk([17, 3, 0.45], [21.4, 3, 0.45]); walk([2.5, 1.2, 0], [2.6, 10.4, -0.45]); walk([0.8, 8.4, 0], [0.8, 4.5, 3]); walk([11, 2, 0], [11, -6, 0]);
  assert.ok(Math.abs(cityTop(15) - cityTop(15.2)) < 100, 'nor does the glass over the city');
});

test('each sound is heard where it lives and nowhere else', () => {
  const fire = heardAt(2, 10.6, -0.45), desk = heardAt(19.6, 1.2, 0.45, true), up = heardAt(4, 3.9, 3, true), out = heardAt(11.7, 16.8, 0, true), range = heardAt(11, -4, 0, true);
  assert.ok(fire.fire > 0.95 && desk.fire < 0.002 && up.fire < 0.01 && out.fire === 0 && heardAt(4, 15.3, 0).fire === 0, 'the fire is in the lounge');
  assert.ok(out.sea === 1 && out.wind === 1 && out.rainout === 1, 'the sea, the wind and the rain on the terrace');
  for (const p of [[5, 14.8, 0], [13, 8, 0], [19.6, 1.2, 0.45], [4, 3.9, 3], [11, -4, 0]]) { const h = heardAt(...p, true); assert.ok(h.sea === 0 && h.wind === 0 && h.rainout === 0, `not inside at ${p}`); }
  assert.ok(out.rainin === 0 && range.rainin === 0 && heardAt(13, 14, 0, true).rainin > heardAt(13, 4, 0, true).rainin, 'rain at the glass, none in the range or outside');
  assert.ok(heardAt(13, 14, 0).rainin === 0 && heardAt(11.7, 17, 0).rainout === 0, 'and only when it rains');
  assert.ok(out.hum === 0 && desk.hum === 1, 'the house hums, the terrace does not');
  assert.ok(out.city > heardAt(13, 14.5, 0).city && heardAt(4, 3, 0).city === 0 && cityTop(17) > cityTop(14), 'the city is clear outside and dull through the glass');
});

// "just make sure the 3d printer isnt too loud and noisy and the noise from it is only when u are close to it" (2026-12-22)
test('the printer is heard only close to it, only while it prints, and quieter than anything else but the hum', () => {
  const at = (x, n, z, printing = true) => heardAt(x, n, z, false, printing).printer;
  assert.ok(at(20.72, 3.58, 0.45) > 0.98, 'full where I stand to use it');
  assert.ok(at(19.6, 1.2, 0.45) < 0.1, 'next to nothing at the desk');
  for (const p of PLACES) if (Math.hypot(p[0] - PRINTER[0], p[1] - PRINTER[1]) >= 3 || p[2] === 3 || p[1] > 15.1 || p[1] < 0) assert.equal(at(...p), 0, `none at ${p}`);
  assert.equal(at(21, 3, 3), 0, 'nor on a floor above');
  assert.equal(at(20.72, 3.58, 0.45, false), 0);
  assert.equal(SOUNDS.printer.loud, STORY - 34);
});

test('the hearth, the terrace door and the printer are where the house has them', () => {
  const near = (a, b, by) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < by, `${a} and ${b}`), world = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
  near(HEARTH, world.fire.at, 0.1); near(PRINTER, world.points.print_bed, 0.1); near(DOOR, world.doors.find(d => d.slide).at, 0.2);
});

test('the recordings are the ones named, small, as long and at the rate the code says', () => {
  const dir = new URL('../../web/assets/background/', import.meta.url);
  assert.deepEqual(readdirSync(dir).sort(), Object.keys(SOUNDS).map(n => `${n}.mp3`).sort());
  assert.ok(Object.keys(SOUNDS).reduce((sum, n) => sum + statSync(new URL(`${n}.mp3`, dir)).size, 0) < 1.75e6);
  for (const [name, { secs, rate }] of Object.entries(SOUNDS)) {
    const f = mp3(readFileSync(new URL(`${name}.mp3`, dir)));
    assert.equal(f.rate, rate, name);
    assert.ok(Math.abs(f.secs - (secs + 1.7)) < 0.01, `${name} ${f.secs} s`);
  }
});

test('a loop runs from its end into its start without a step', () => {
  const sr = 1000, secs = 4, long = Float32Array.from({ length: 5700 }, (_, i) => Math.sin(i / 40));
  const ctx = { createBuffer: (n, length, sampleRate) => { const d = new Float32Array(length); return { numberOfChannels: n, length, sampleRate, getChannelData: () => d }; } };
  const out = seamless(ctx, { numberOfChannels: 1, length: 5700, sampleRate: sr, getChannelData: () => long }, secs).getChannelData(0);
  assert.equal(out.length, 4000);
  assert.ok(Math.abs(out[0] - out[3999]) < 0.05, `${out[3999]} into ${out[0]}`);
  assert.equal(out[2500], long[2600], 'past the join it is the recording itself');
});

// The few browser parts it uses, each remembering what it was told.
function house({ missing = [], hang = [], phone = false } = {}) {
  const param = value => ({ value, told: [], setTargetAtTime(v, t) { this.told.push([v, t]); this.value = v; } });
  const node = extra => ({ outs: [], connect(n) { this.outs.push(n); return n; }, disconnect() { this.cut = true; }, ...extra });
  const buffer = (n, length, sampleRate) => { const d = new Float32Array(length); return { numberOfChannels: n, length, sampleRate, duration: length / sampleRate, getChannelData: () => d }; };
  const sources = [], asked = [];
  const ctx = {
    currentTime: 0, createBuffer: buffer,
    createGain: () => node({ gain: param(1) }), createBiquadFilter: () => node({ frequency: param(0), Q: param(0) }),
    createPanner: () => node({ positionX: param(0), positionY: param(0), positionZ: param(0) }),
    // `opens`: how far its gain is open as it starts.
    createBufferSource() {
      const n = node({ start() { this.started = true; let g = this; while (!g.gain) g = g.outs[0]; this.opens = g.gain.value; }, stop(t) { this.stopped = t; } });
      sources.push(n); return n;
    },
  };
  globalThis.OfflineAudioContext = class { constructor(c, l, rate) { this.rate = rate; } async decodeAudioData(file) { const name = file.pop(); return buffer(1, (SOUNDS[name].secs + 1.7) * this.rate, this.rate); } };
  let open = 0;
  globalThis.fetch = async (url, { signal }) => {
    const name = url.match(/^assets\/background\/([a-z]+)\.mp3$/)[1];
    asked.push(name);
    if (hang.includes(name)) return new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)));
    assert.equal(++open, 1, 'one at a time');
    await new Promise(r => setImmediate(r));
    open--;
    return { ok: !missing.includes(name), arrayBuffer: async () => Object.assign([name], { slice: () => [name] }) };
  };
  const e = { ctx, ambIn: node() }, env = { on: false, eng: () => e, ready: () => (env.on ? e : null) }, bg = makeBackground(env, phone);
  // Standing at p (x, north, height) for a while: ten looks a second.
  const stand = async (p, wet = false, looks = 30, printing = false) => { for (let i = 0; i < looks; i++) { ctx.currentTime += 0.1; bg.follow({ x: p[0], y: p[2], z: -p[1] }, wet, printing); await new Promise(r => setImmediate(r)); } };
  return { ctx, env, bg, sources, asked, stand };
}

test('nothing is fetched before the sound is on, then only what is heard or about to be, one file at a time', async () => {
  const { env, bg, asked, stand } = house();
  await stand([2.5, 1.2, 0]);
  assert.deepEqual(asked, []);
  env.on = true;
  await stand([2.5, 1.2, 0]);
  assert.deepEqual(asked, ['hum'], 'at the front door on a dry day');
  await stand([2.6, 9, -0.45]);
  assert.deepEqual(asked, ['hum', 'fire', 'city']);
  await stand([11.7, 11, 0]);
  assert.deepEqual(asked.slice(3), ['sea', 'wind'], 'on the way to the terrace');
  assert.ok(!('sea' in bg.playing()), 'here, and not heard yet');
  await stand([11.7, 16.8, 0], true);
  assert.deepEqual(asked.slice(5), ['rainout']);
  assert.deepEqual(Object.keys(bg.playing()).sort(), ['city', 'rainout', 'sea', 'wind']);
  assert.deepEqual(soon(4), []);
});

test('a sound goes on at its own level, stops when it is no longer heard, and is told only what changed', async () => {
  const { env, bg, sources, stand } = house(), before = stats.loops;
  env.on = true;
  await stand([2, 10.6, -0.45]);
  const fire = sources.find(s => s.buffer.duration === 24 && s.outs[0].outs.length === 2), g = fire.outs[0].gain;
  assert.ok(Math.abs(g.value - bg.playing().fire * gainFor('fire')) < 1e-9 && fire.started && fire.loop);
  const said = g.told.length;
  await stand([2, 10.6, -0.45]);
  assert.equal(g.told.length, said, 'standing still says nothing new');
  await stand([19.6, 1.2, 0.45], false, 20);
  assert.ok(!('fire' in bg.playing()) && g.value === 0 && !fire.stopped, 'faded out first');
  await stand([19.6, 1.2, 0.45], false, 20);
  assert.ok(fire.stopped > 0);
  fire.onended();
  assert.ok(fire.cut);
  assert.equal(stats.loops, before + Object.keys(bg.playing()).length + sources.filter(s => s.stopped && s !== fire).length);
});

test('in and out of two places again and again, each sound has one loop, at the level of where I am', async () => {
  const { env, bg, sources, stand } = house(), FIRE = [2, 10.6, -0.45], TERRACE = [11.7, 16.8, 0];
  env.on = true;
  await stand(FIRE); await stand([11.7, 11, 0]); await stand(TERRACE); await stand(FIRE);
  const begun = sources.length, alone = bg.playing();
  for (let i = 0; i < 20; i++) { await stand(TERRACE, false, 3); await stand(FIRE, false, 3); }
  assert.ok(sources.length <= begun + 1, `${sources.length - begun} more begun`);
  assert.deepEqual(bg.playing(), alone);
  await stand(FIRE, false, 40);
  assert.equal(sources.filter(s => !s.stopped).length, Object.keys(alone).length, 'and the ones of the other place are let go of');
});

test('with the sound switched off it still follows me, so nothing is loud in the wrong place when it comes back', async () => {
  const { env, bg, stand } = house();
  env.on = true; await stand([2, 10.6, -0.45]); env.on = false;
  await stand([11.7, 16.8, 0]);
  assert.ok(!('fire' in bg.playing()));
});

test('a file that does not come is silence, asked for once more half a minute later and then left alone', async () => {
  const { env, bg, ctx, asked, stand } = house({ missing: ['hum'] });
  env.on = true;
  await stand([2.5, 1.2, 0]); assert.deepEqual(asked, ['hum']);
  ctx.currentTime += 30; await stand([2.5, 1.2, 0]); assert.deepEqual(asked, ['hum', 'hum']);
  ctx.currentTime += 60; await stand([2.5, 1.2, 0]); assert.deepEqual(asked, ['hum', 'hum']);
  assert.deepEqual(bg.here(), []); assert.deepEqual(bg.playing(), {});
});

test('every loop starts closed and is opened over half a second, so none begins with a pop', async () => {
  const { env, bg, sources, stand } = house();
  env.on = true;
  await stand([2, 10.6, -0.45], true, 60); await stand([20.72, 3.58, 0.45], true, 60, true); await stand([11.7, 16.8, 0], true, 60);
  assert.equal(new Set(sources.map(s => s.buffer)).size, Object.keys(SOUNDS).length, 'all eight were heard');
  assert.deepEqual(sources.map(s => s.opens), sources.map(() => 0));
  assert.ok(Object.values(bg.playing()).every(v => v > 0));
});

test('the fire burns in its own wall, and its distance is counted once', async () => {
  const { env, sources, stand } = house(), world = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
  env.on = true;
  await stand([2, 10.6, -0.45]);
  const pan = sources.flatMap(s => s.outs[0].outs).flatMap(n => n.outs).find(n => n.positionX), [x, north, height] = world.fire.at;
  const there = [pan.positionX.value, pan.positionY.value, pan.positionZ.value];
  assert.ok(Math.hypot(there[0] - x, there[1] - height, there[2] + north) < 0.5, `${there} and the fire at ${world.fire.at}`);
  assert.equal(pan.rolloffFactor, 0, 'heardAt has already counted it');
});

test('a floor up, over the printer at work, it is not heard', async () => {
  const { env, bg, stand } = house();
  env.on = true;
  await stand([20.72, 3.58, 0.45], false, 60, true); assert.ok(bg.playing().printer > 0.98);
  await stand([20.72, 3.58, 3.4], false, 60, true); assert.ok(!('printer' in bg.playing()));
});

test('a file that never answers holds up none of the others, and is given up after five minutes, not before: a slow line is not a dead one', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { env, bg, ctx, asked, stand } = house({ hang: ['fire'] }), by = [2.6, 9, -0.45];
  env.on = true;
  await stand(by); assert.deepEqual(asked, ['fire'], 'its turn first');
  t.mock.timers.tick(3000);
  await stand(by); assert.deepEqual(asked, ['fire', 'city', 'hum']);
  assert.deepEqual(bg.here(), ['city', 'hum']);
  t.mock.timers.tick(296000);
  await stand(by); ctx.currentTime += 50; await stand(by); assert.equal(asked.length, 3, 'still waited for, not asked for twice');
  t.mock.timers.tick(1000);
  await stand(by); assert.equal(asked.length, 3, 'given up');
  ctx.currentTime += 30; await stand(by); assert.deepEqual(asked.slice(3), ['fire'], 'and asked for once more');
});

test('a phone lets go of a loop a minute out of hearing and has it back without the network, from silence, every time; a computer keeps it', async () => {
  for (const phone of [true, false]) {
    const { env, bg, asked, sources, stand } = house({ phone }), fires = () => sources.filter(s => s.outs[0].outs.length === 2);
    env.on = true;
    await stand([2, 10.6, -0.45]);
    const before = asked.length;
    for (let round = 2; round < 5; round++) {
      await stand([19.6, 1.2, 0.45], false, 550);
      assert.ok(bg.here().includes('fire'), `kept for a while, round ${round}`);
      await stand([19.6, 1.2, 0.45], false, 100);
      assert.equal(bg.here().includes('fire'), !phone);
      assert.ok(bg.here().includes('hum') && 'hum' in bg.playing(), 'never one that is heard');
      await stand([2, 10.6, -0.45], false, 3);
      assert.ok('fire' in bg.playing() && fires().length === round && fires().at(-1).opens === 0, `back within three looks, round ${round}`);
    }
    assert.equal(asked.length, before);
  }
});

test('a phone keeps what is about to be heard as it keeps what is: a minute from when I was last near the terrace', async () => {
  const { env, bg, stand } = house({ phone: true }), kept = () => ['sea', 'wind'].every(n => bg.here().includes(n));
  env.on = true;
  await stand([11.7, 11, 0], false, 650);
  assert.ok(kept() && !('sea' in bg.playing()));
  await stand([11.7, 8, 0], false, 550); assert.ok(kept());
  await stand([11.7, 8, 0], false, 100); assert.ok(!bg.here().includes('sea') && !bg.here().includes('wind'));
});

test('a phone does not wait for another file on its way to have one back that it let go of', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { env, bg, asked, stand } = house({ phone: true, hang: ['rainin'] }), desk = [19.6, 1.2, 0.45];
  env.on = true;
  await stand([2, 10.6, -0.45]); await stand(desk, false, 650); assert.ok(!bg.here().includes('fire'));
  await stand(desk, true, 3); assert.equal(asked.at(-1), 'rainin', 'the rain begins, and is on its way');
  await stand([2, 10.6, -0.45], true, 5);
  assert.ok('fire' in bg.playing());
});
