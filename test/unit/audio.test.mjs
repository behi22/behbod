import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng, hashSeed } from '../../web/src/audio/pure/rng.js';
import { midiToFreq, noteToMidi, MODES, degree, inMode, CHORDS, voiceChord, makeKeyMap } from '../../web/src/audio/pure/notes.js';
import { RECORDS, generateRecord } from '../../web/src/audio/pure/records.js';
import { SONGS, parsePart, buildSong } from '../../web/src/audio/pure/songs.js';
import { songData } from '../../web/src/audio/pure/songdata.js';
import { reverbIR } from '../../web/src/audio/pure/reverb.js';
import { makeAudio } from '../../web/src/audio/index.js';
import { LASTS } from '../../web/src/pure/secretdoor.js';
import { stats } from '../../web/src/audio/core.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const KNOWN = new Set(['lkick', 'lsnare', 'lhat', 'rim', 'skick', 'gsnare', 'shat', 'sohat', 'tom', 'bak', 'tik', 'rhodes', 'keys', 'lbass', 'sbass', 'pad', 'arp', 'lead', 'santur', 'drone', 'piano']);
const DRUMS = new Set(['lkick', 'lsnare', 'lhat', 'rim', 'skick', 'gsnare', 'shat', 'sohat', 'tom', 'bak', 'tik']);
const beatOf = (rec, e) => e.t / rec.beatDur;
const onGrid = (x, step, tol) => Math.abs(x / step - Math.round(x / step)) * step < tol;

test('the same seed gives the same numbers, and a different seed does not', () => {
  const a = makeRng('record:x'), b = makeRng('record:x'), c = makeRng('record:y');
  const xs = Array.from({ length: 50 }, () => a.next());
  assert.deepEqual(xs, Array.from({ length: 50 }, () => b.next()));
  assert.notDeepEqual(xs, Array.from({ length: 50 }, () => c.next()));
  assert.ok(xs.every(x => x >= 0 && x < 1));
  assert.equal(hashSeed('abc'), hashSeed('abc'));
  const r = makeRng(7);
  for (let i = 0; i < 200; i++) { const n = r.int(2, 5); assert.ok(n >= 2 && n <= 5 && Number.isInteger(n)); }
});

test('note maths: A4 is 440 Hz, C4 is middle C, and names map to the right keys', () => {
  near(midiToFreq(69), 440);
  near(midiToFreq(60), 261.6255653, 1e-6);
  near(midiToFreq(21), 27.5);
  assert.equal(noteToMidi('C4'), 60);
  assert.equal(noteToMidi('A0'), 21);
  assert.equal(noteToMidi('C8'), 108);
  assert.equal(noteToMidi('F#5'), 78);
  assert.equal(noteToMidi('Bb3'), 58);
  assert.throws(() => noteToMidi('H2'));
});

test('Shur keeps its koron second a quarter tone flat', () => {
  assert.equal(MODES.shur[1], 1.5);
  near(midiToFreq(degree(62, MODES.shur, 1)) / midiToFreq(62), Math.pow(2, 1.5 / 12));
  assert.equal(degree(62, MODES.shur, 7), 74);
  assert.equal(degree(62, MODES.shur, -1), 60);
  assert.ok(inMode(63.5, 62, MODES.shur));
  assert.ok(!inMode(64, 62, MODES.shur));
});

test('chords are voiced close, inside one octave around the centre', () => {
  for (const [q, iv] of Object.entries(CHORDS)) {
    for (const root of [36, 48, 55, 61]) {
      const v = voiceChord(root, iv, 64);
      assert.ok(v.every(n => n >= 58 && n < 70), q + ' ' + v);
      assert.deepEqual(v.map(n => (n - root + 120) % 12).sort((a, b) => a - b), iv.map(n => n % 12).sort((a, b) => a - b));
    }
  }
});

test('keyboard: A to K plays C4 to C5, Z and X shift the octave, and a key releases the note it started', () => {
  const k = makeKeyMap();
  ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK'].forEach((c, i) => {
    assert.equal(k.keyToMidi(c), 60 + i, c);
    assert.equal(k.keyToMidi(c, 'keyup'), 60 + i, c);
  });
  assert.equal(k.keyToMidi({ code: 'KeyA', type: 'keydown' }), 60);
  assert.equal(k.keyToMidi({ code: 'KeyX', type: 'keydown' }), null);
  assert.equal(k.octave, 1);
  assert.equal(k.keyToMidi({ code: 'KeyA', type: 'keyup' }), 60);
  assert.equal(k.keyToMidi({ code: 'KeyA', type: 'keydown' }), 72);
  assert.equal(k.keyToMidi({ code: 'KeyA', type: 'keydown', repeat: true }), 72);
  k.keyToMidi({ code: 'KeyA', type: 'keyup' });
  k.keyToMidi({ code: 'KeyX', type: 'keydown', repeat: true });
  k.keyToMidi({ code: 'KeyX', type: 'keyup' });
  assert.equal(k.octave, 1);
  // Down to the piano's lowest key and up to its highest, and no further.
  for (let i = 0; i < 10; i++) k.keyToMidi('KeyZ');
  assert.equal(Math.min(...k.letters().keys()), 21);
  assert.equal(k.keyToMidi('KeyA'), null);
  assert.ok(k.holds('KeyA'), 'below the lowest key the letter is still the piano\'s, not a step');
  assert.ok(!k.holds('KeyM') && !k.holds('KeyQ'), 'letters outside the row keep their own work');
  for (let i = 0; i < 12; i++) k.keyToMidi('KeyX');
  assert.equal(Math.max(...k.letters().keys()), 108);
  assert.equal(k.keyToMidi('KeyQ'), null);
  assert.equal(k.keyToMidi({ code: 'KeyB', type: 'keyup' }), null);
});

test('four records, each a 60 to 120 second loop that comes out the same every time', () => {
  assert.equal(RECORDS.length, 4);
  for (const r of RECORDS) {
    const a = generateRecord(r.id);
    assert.deepEqual(a, generateRecord(r.id), r.id);
    assert.ok(a.duration >= 60 && a.duration <= 120, `${r.id} ${a.duration}`);
    assert.ok(a.events.length > 100, r.id);
    let last = 0;
    for (const e of a.events) {
      assert.ok(KNOWN.has(e.i), e.i);
      assert.ok(e.t >= last && e.t < a.duration, `${r.id} ${e.t}`);
      assert.ok(e.v > 0 && e.v <= 1 && e.d > 0, r.id);
      if (!DRUMS.has(e.i)) assert.ok(e.m >= 21 && e.m <= 108, `${r.id} ${e.i} ${e.m}`);
      last = e.t;
    }
  }
  assert.equal(generateRecord('nope'), null);
});

test('the four records use different instruments', () => {
  const kit = id => [...new Set(generateRecord(id).events.map(e => e.i))].sort().join();
  const kits = RECORDS.map(r => kit(r.id));
  assert.equal(new Set(kits).size, 4);
  assert.equal(kit('rain-piano'), 'piano');
});

test('Night Shift: the snare lands on 2 and 4 and the hats swing', () => {
  const r = generateRecord('night-shift');
  const snares = r.events.filter(e => e.i === 'lsnare' && e.v >= 0.8);
  assert.ok(snares.length >= 40);
  for (const s of snares) { const b = beatOf(r, s) % 4; assert.ok(Math.abs(b - 1) < 0.03 || Math.abs(b - 3) < 0.03, String(b)); }
  const off = r.events.filter(e => e.i === 'lhat').map(e => beatOf(r, e) % 1).filter(x => x > 0.3 && x < 0.7);
  assert.ok(off.length > 50 && off.every(x => x > 0.54));
});

test('Lions Gate: four on the floor with the gated snare on 2 and 4', () => {
  const r = generateRecord('lions-gate');
  const kicks = r.events.filter(e => e.i === 'skick');
  assert.ok(kicks.every(k => onGrid(beatOf(r, k), 1, 1e-6)));
  const bars = new Map();
  for (const k of kicks) { const bar = Math.floor(beatOf(r, k) / 4 + 1e-9); bars.set(bar, (bars.get(bar) || 0) + 1); }
  assert.ok([...bars.values()].filter(n => n === 4).length >= 30);
  const loud = r.events.filter(e => e.i === 'gsnare' && e.v >= 0.8);
  assert.ok(loud.every(s => [1, 3].includes(Math.round(beatOf(r, s) % 4))));
});

test('Dastgah: every santur note is in Shur on D, the koron is heard, and the drum keeps 6/8', () => {
  const r = generateRecord('dastgah');
  const notes = r.events.filter(e => e.i === 'santur');
  assert.ok(notes.every(e => inMode(e.m, 62, MODES.shur)), 'outside the mode');
  assert.ok(notes.filter(e => e.m % 1 === 0.5).length >= 5, 'no koron');
  assert.ok(notes.some(e => e.riz) && notes.some(e => !e.riz));
  for (const e of r.events.filter(x => x.i === 'tom')) assert.ok(onGrid(beatOf(r, e), 1 / 3, 1e-6));
  const drones = r.events.filter(e => e.i === 'drone');
  for (let i = 1; i < drones.length; i++) assert.ok(drones[i - 1].t + drones[i - 1].d > drones[i].t, 'drone gap');
  const lastDrone = drones[drones.length - 1];
  assert.ok(lastDrone.t + lastDrone.d > r.duration, 'drone gap at the loop point');
});

test('Rain Piano stays inside the keyboard and ends its loop on a held chord', () => {
  const r = generateRecord('rain-piano');
  assert.ok(r.events.every(e => e.i === 'piano' && e.m >= 36 && e.m <= 96));
  const lastBar = r.events.filter(e => e.t >= (r.bars - 1) * 4 * r.beatDur);
  assert.ok(lastBar.length >= 4 && lastBar.every(e => e.d > 2));
});

test('every bar of every song written out adds up, and all parts are the same length', () => {
  for (const s of SONGS.filter(s => s.parts)) {
    const parts = Object.entries(s.parts).map(([name, str]) => [name, parsePart(str)]);
    for (const [name, p] of parts) {
      for (const m of p.marks) assert.ok(onGrid(m, s.beatsPerBar, 1e-9), `${s.id} ${name} bar line at ${m}`);
      assert.ok(onGrid(p.length, s.beatsPerBar, 1e-9), `${s.id} ${name} length ${p.length}`);
    }
    assert.equal(new Set(parts.map(([, p]) => p.length)).size, 1, s.id);
  }
});

test('the songs open with the right notes', () => {
  const first = songData('fur-elise').notes.filter(n => n.lead).slice(0, 9).map(n => n.midi);
  assert.deepEqual(first, ['E5', 'D#5', 'E5', 'D#5', 'E5', 'B4', 'D5', 'C5', 'A4'].map(noteToMidi));
  assert.equal(buildSong('nope'), null);
  assert.equal(songData('nope'), null);
});

test('a duet adds BH-22 an octave up and leaves the piano part alone', () => {
  for (const s of SONGS) {
    const solo = songData(s.id), duo = songData(s.id, true);
    if (!s.duet) { assert.equal(duo, solo, `${s.id} is his alone`); continue; }
    const piano = duo.notes.filter(n => n.who === 'piano'), bh = duo.notes.filter(n => n.who === 'bh22');
    assert.deepEqual(piano, solo.notes);
    assert.ok(bh.length >= 60, `${s.id}: ${bh.length}`);
    for (const n of bh) {
      assert.ok(solo.notes.some(p => p.lead && p.midi + 12 === n.midi && p.t === n.t));
      assert.ok(!solo.notes.some(p => p.midi === n.midi && p.t < n.t + n.hold && p.t + p.dur > n.t), `${n.midi} at ${n.t} sounds already`);
    }
  }
});

// A sound engine of nothing but nodes that remember what they are connected to and what their gains were told.
function wires() {
  const sources = [], param = () => ({ value: 0, told: [], setTargetAtTime(v) { this.told.push(v); }, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = () => new Proxy({ outs: [], onended: null, connect(n) { this.outs.push(n); return n; }, disconnect() { this.outs.length = 0; }, start() {}, stop() {}, setPeriodicWave() {} }, { get: (t, k) => (k in t ? t[k] : (t[k] = param())) });
  const ctx = new Proxy({ currentTime: 0, state: 'running', sampleRate: 8000, createBuffer: (c, n, sr) => ({ duration: n / sr, copyToChannel() {}, getChannelData: () => new Float32Array(n) }), createPeriodicWave: () => ({}) }, {
    get: (t, k) => (k in t ? t[k] : () => { const n = node(); if (/Source|Oscillator/.test(k)) sources.push(n); return n; }),
  });
  const speakers = node(), through = n => n === speakers || (n.outs?.length > 0 && n.gain.told.at(-1) !== 0 && n.outs.some(through));
  return { ctx, sources, speakers, heard: () => sources.some(through) };
}

test('while the piano plays, nothing of a record is heard, its echo neither, and both come back after', { timeout: 20000 }, async () => {
  const { ctx, speakers, heard } = wires(), audio = makeAudio({ ctx, master: speakers, on: true }), moment = () => new Promise(r => setTimeout(r, 120));
  try {
    assert.ok(audio.music.play('dastgah'));
    ctx.currentTime = 0.4;
    await moment();
    assert.equal(heard(), true, 'the record plays');
    audio.duckMusic(0, 0.9);
    assert.equal(heard(), false, 'silent under the piano');
    audio.duckMusic(1, 3);
    assert.equal(heard(), true, 'and back');
  } finally {
    // Stopped and faded out, or its timer would keep the tests from ending.
    audio.music.stop();
    ctx.currentTime = 100;
    await moment();
  }
  assert.equal(stats.clock, 0, 'nothing left running');
});

test('the house knows a phone: a loop long out of hearing is let go of there, and kept on a computer', async () => {
  const was = { fetch: globalThis.fetch, OfflineAudioContext: globalThis.OfflineAudioContext };
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
  globalThis.OfflineAudioContext = class { async decodeAudioData() { return { sampleRate: 100, length: 100, numberOfChannels: 0 }; } };
  try {
    for (const phone of [true, false]) {
      const { ctx, speakers } = wires(), { background } = makeAudio({ ctx, master: speakers, on: true }, [], phone);
      const stand = async (x, north, secs) => { for (let i = 0; i < secs * 10; i++) { ctx.currentTime += 0.1; background.follow({ x, y: 0, z: -north }); await new Promise(r => setImmediate(r)); } };
      await stand(2, 10.6, 3); await stand(19.6, 1.2, 65);
      assert.ok(background.here().includes('hum'));
      assert.equal(background.here().includes('fire'), !phone);
    }
  } finally { Object.assign(globalThis, was); }
});

const HERE = [1, 1, 1];
test('BH-22 chirps 4 dB softer than it did, every kind of chirp, and speaks as before', () => {
  const { ctx, sources, speakers } = wires(), { sfx } = makeAudio({ ctx, master: speakers, on: true });
  // Every way from a sound to the speakers, as the gains it passes.
  const ways = n => (n === speakers ? [[]] : (n.outs || []).flatMap(o => ways(o).map(way => [n.gain?.value, ...way])));
  const softer = () => sources.splice(0).flatMap(ways).map(way => way.some(v => v && Math.abs(20 * Math.log10(v) + 4) < 0.1));
  for (const kind of ['', 'curious', 'alert', 'sad']) { sfx.bh22(kind, HERE); const s = softer(); assert.ok(s.length && s.every(Boolean), kind || 'happy'); }
  sfx.bh22Word('yay', HERE); const s = softer(); assert.ok(s.length && !s.some(Boolean));
});

test('while a phone holds the sound\'s clock no short sound is saved up to be heard all at once', () => {
  const { ctx, sources, speakers } = wires(), { sfx, saber } = makeAudio({ ctx, master: speakers, on: true }), all = () => { sfx.door('glass', HERE); sfx.bh22('curious', HERE); sfx.click(HERE); saber.clash(HERE); };
  ctx.state = 'suspended'; all(); assert.equal(sources.length, 0);
  ctx.state = 'interrupted'; all(); assert.equal(sources.length, 0);
  ctx.state = 'running'; all(); assert.ok(sources.length > 4);
});

test('the secret door sounds with its case: each sound falls inside the motion that is left, opening, shutting and turned round half way', () => {
  for (const open of [true, false]) for (const from of [0, 1.3, LASTS]) {
    const { ctx, sources, speakers } = wires(), { sfx } = makeAudio({ ctx, master: speakers, on: true });
    sfx.click(HERE); sources.length = 0;
    ctx.currentTime = 10; sfx.door('bookcase', HERE, { open, from });
    // Each source keeps the moment it is due.
    const starts = sources.map(n => n._t0).filter(Number.isFinite);
    const left = open ? LASTS - from : from, name = `${open ? 'opening' : 'shutting'} from ${from}`;
    assert.ok(starts.every(t => t >= 10 - 0.01 && t <= 10 + left + 0.06), `${name}: ${starts.map(t => (t - 10).toFixed(2))}`);
    if (left > 1) assert.ok(starts.length >= 3, `${name}: ${starts.length}`);
  }
});

test('the room reverb decays to silence', () => {
  const [l, r] = reverbIR(8000, 2);
  const energy = (a, from, to) => { let s = 0; for (let i = from; i < to; i++) s += a[i] * a[i]; return s; };
  assert.ok(energy(l, 0, 4000) > 100 * energy(l, 12000, 16000));
  assert.notDeepEqual(l, r);
});
