import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FLOORS, TAKES, GAP, LANDS, FILE, floorUnder, stepLoud, nextTake, takeStarts } from '../../web/src/audio/pure/feet.js';
import { STORY, UNDER } from '../../web/src/audio/pure/background.js';
import { makeFeet } from '../../web/src/audio/feet.js';
import { stats } from '../../web/src/audio/core.js';
import { mp3 } from './mp3.mjs';
import { track } from './glbtrack.mjs';

const ROUND = { name: 'rug', min: [2.45, 8.2], max: [7.05, 12.8], z: -0.45, r: 2.3 }, MAT = { name: 'doormat', min: [2.03, 0.11], max: [3.07, 0.73], z: 0 };

test('the floor under my feet, by where I stand', () => {
  const on = (...p) => floorUnder(...p, [ROUND, MAT]);
  assert.equal(on(13, 4, 0), 'wood');
  assert.equal(on(11, -2, 0), 'stone', 'the range behind the bookcase');
  assert.equal(on(8, 17, 0), 'deck', 'the terrace');
  assert.equal(on(0.8, 6, 1.7), 'stair'); assert.equal(on(0.8, 6, 0), 'wood', 'under the stairs'); assert.equal(on(3, 6, 0), 'wood', 'beside them');
});

test('a round rug ends at its edge all round, a mat has corners, and neither is on another storey', () => {
  const on = (...p) => floorUnder(...p, [ROUND, MAT]);
  assert.equal(on(4.75, 10.5, -0.45), 'rug');
  assert.equal(on(4.75 + 2.25, 10.5, -0.45), 'rug'); assert.equal(on(4.75 + 2.35, 10.5, -0.45), 'wood');
  assert.equal(on(2.6, 8.35, -0.45), 'wood', 'the corner a round rug does not have');
  assert.equal(on(2.06, 0.14, 0), 'rug', 'the corner a mat has'); assert.equal(on(2.06, 0.8, 0), 'wood');
  assert.equal(on(4.75, 10.5, -0.436), 'rug', 'lifted by its own thickness');
  assert.equal(on(4.75, 10.5, 0.2), 'wood', 'on something over it');
});

test('every rug in the house is one my feet find', () => {
  const { rugs } = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
  assert.ok(rugs.length >= 3);
  for (const g of rugs) assert.equal(floorUnder((g.min[0] + g.max[0]) / 2, (g.min[1] + g.max[1]) / 2, g.z, rugs), 'rug', g.name);
});

test('a step stays well under my story at any pace, louder the faster I go, and is softest on a rug', () => {
  for (const f of FLOORS) {
    assert.ok(stepLoud(f, 1.9) <= STORY - 32 && stepLoud(f, 5.6) + 3 <= STORY - UNDER.each, f);
    const paces = [1.2, 1.9, 3.4, 5.6].map(v => stepLoud(f, v));
    assert.ok(paces.every((v, i) => !i || v > paces[i - 1]), `${f} ${paces}`);
    if (f !== 'rug') assert.ok(stepLoud('rug', 1.9) <= stepLoud(f, 1.9) - 5, `the rug against ${f}`);
  }
});

test('no step is the one before it or that foot\'s last', () => {
  for (let i = 0, last = []; i < 500; i++) { const t = nextTake(last); assert.ok(t >= 0 && t < TAKES && !last.includes(t)); last = [last.at(-1), t]; }
  assert.deepEqual([nextTake([0, 1], () => 0), nextTake([0, 1], () => 1)], [2, TAKES - 1]);
});

test('each step is found where it starts in its file', () => {
  const sr = 1000, d = new Float32Array(3300);
  for (let i = 0; i < TAKES; i++) for (let k = 0; k < 100; k++) d[i * 400 + 30 + k] = 0.5;
  takeStarts(d, sr).forEach((s, i) => assert.ok(Math.abs(s - (i * GAP + 0.026)) < 0.002, `${i}: ${s}`));
});

test('the steps are the files named, small and as long as the code says', () => {
  const dir = new URL('../../web/assets/feet/', import.meta.url);
  assert.deepEqual(readdirSync(dir).sort(), FLOORS.map(f => `${f}.mp3`).sort());
  for (const f of FLOORS) {
    assert.ok(statSync(new URL(`${f}.mp3`, dir)).size < 45e3, f);
    assert.ok(Math.abs(mp3(readFileSync(new URL(`${f}.mp3`, dir))).secs - TAKES * GAP) < 0.01, f);
  }
});

// Read from my own model, so a new walk cannot slip the steps out of time unnoticed.
test('a step is heard as the heel comes down, at a walk, a jog and a sprint', () => {
  const glb = fileURLToPath(new URL('../../web/assets/behbod_v3.glb', import.meta.url));
  for (const clip of ['Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop']) for (const [foot, land] of [['foot_l', LANDS[0]], ['foot_r', LANDS[1]]]) {
    const y = track(glb, clip, foot).map(p => p[1]), down = y.indexOf(Math.min(...y)) / y.length, late = (down - land + 1) % 1;
    assert.ok(late > 0 && late < 0.07, `${clip} ${foot}: down at ${down}, heard at ${land}`);
  }
});

function house() {
  const param = value => ({ value }), node = extra => ({ outs: [], connect(n) { this.outs.push(n); return n; }, disconnect() { this.cut = true; }, ...extra }), sources = [];
  const ctx = {
    currentTime: 0, state: 'running', createGain: () => node({ gain: param(1) }),
    createBufferSource() { const n = node({ playbackRate: param(1), start(...a) { this.started = a; } }); sources.push(n); return n; },
    decodeAudioData: async name => ({ name, sampleRate: 1000, getChannelData: () => Float32Array.from({ length: 3200 }, (_, i) => (i % 400 > 20 && i % 400 < 120 ? 0.5 : 0)) }),
  };
  globalThis.fetch = async url => ({ ok: true, arrayBuffer: async () => url.match(/^assets\/feet\/([a-z]+)\.mp3$/)[1] });
  const e = { ctx, sfxIn: node() }, env = { on: true, eng: () => e, ready: () => (env.on ? e : null), awake: () => (env.on && ctx.state === 'running' ? e : null) };
  return { ctx, env, sources, feet: makeFeet(env, [ROUND, MAT]) };
}
const at = (x, north, z) => ({ x, y: z, z: -north }), clip = secs => ({ time: 0, getClip: () => ({ duration: secs }) });
// Walks for `secs` at 60 pictures a second.
function walk({ ctx, feet }, action, speed, secs, where = at(13, 4, 0)) {
  for (let i = 0; i < secs * 60; i++) { ctx.currentTime += 1 / 60; action.time = (action.time + 1 / 60) % action.getClip().duration; feet.tick(action, speed, where); }
}

test('two steps a stride in time with the feet, each from its own floor, and none while standing or in the air', async () => {
  const h = house();
  await h.feet.load();
  walk(h, clip(1), 1.9, 5.02);
  assert.equal(h.sources.length, 10);
  assert.ok(h.sources.every(s => s.buffer.name === 'wood'));
  h.feet.rest(); assert.equal(h.sources.length, 10);
  walk(h, clip(1), 1.9, 1.02, at(8, 17, 0));
  assert.ok(h.sources.slice(10).every(s => s.buffer.name === 'deck') && h.sources.length === 12);
  const level = s => 20 * Math.log10(s.outs[0].gain.value) + FILE;
  assert.ok(h.sources.every((s, i) => Math.abs(level(s) - stepLoud(i < 10 ? 'wood' : 'deck', 1.9)) <= 1));
});

test('changing from a walk to a jog never sounds one foot twice', async () => {
  const h = house(), a = clip(1), b = clip(0.7);
  await h.feet.load();
  a.time = 0.4; walk(h, a, 1.9, 0.1);
  assert.equal(h.sources.length, 1);
  b.time = 0.46 * 0.7; h.feet.tick(b, 3.4, at(13, 4, 0)); walk(h, b, 3.4, 0.05);
  assert.equal(h.sources.length, 1);
});

test('jumping, landing, rolling and shuffling use the same shoe on the floor I am on, and nothing sounds with the sound off', async () => {
  const h = house(), before = stats.shots;
  await h.feet.load();
  h.feet.jump(at(8, 17, 0)); h.feet.land(at(8, 17, 0)); h.feet.roll(at(4.75, 10.5, -0.45)); h.feet.shuffle(at(13, 4, 0));
  assert.deepEqual(h.sources.map(s => s.buffer.name), ['deck', 'deck', 'deck', 'rug', 'rug', 'rug', 'wood']);
  for (const s of h.sources) s.onended();
  assert.equal(stats.shots, before);
  h.env.on = false; h.feet.shuffle(at(13, 4, 0));
  assert.equal(h.sources.length, 7);
  h.env.on = true; h.ctx.state = 'suspended';
  h.feet.jump(at(13, 4, 0)); h.feet.land(at(13, 4, 0)); h.feet.step(at(13, 4, 0), 1.9);
  assert.equal(h.sources.length, 7, 'nor are they saved up while a phone holds the clock');
});
