import { test } from 'node:test';
import assert from 'node:assert/strict';
import { songData, finder } from '../../web/src/audio/pure/songdata.js';
import { makeKeyMap, octaveFor } from '../../web/src/audio/pure/notes.js';
import { keyboard, keyAt, rangeOf, windowFor, windowEnd, isBlack, saidName, LOW, HIGH } from '../../web/src/pure/pianokeys.js';
import { makeLesson, PARTS, stepsOf } from '../../web/src/pure/lesson.js';
import { SONGS } from '../../web/src/audio/pure/songs.js';
import { makePiano } from '../../web/src/audio/piano.js';

// A song made up for the tests: long, hard, both hands, from the lowest key to the highest.
const long = (() => {
  const hands = { L: [], R: [] }; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2500; i++) { const L = r() < 0.5, hold = Math.round((0.1 + r() * 0.8) * 1e4); hands[L ? 'L' : 'R'].push(i * 1200, hold, L ? 21 + Math.floor(r() * 40) : 58 + Math.floor(r() * 51), Math.round(200 + r() * 800), hold + 500); }
  return { id: 'long', title: 'Long', by: 'Test', right: hands.R, left: hands.L, pedal: Array.from({ length: 300 }, (_, i) => (i >> 1) * 20000 + (i % 2) * 18000), bars: Array.from({ length: 151 }, (_, i) => i * 20000) };
})();
SONGS.push(long);

test('the keyboard has 88 keys side by side, and a finger on it finds the key it is on', () => {
  const b = keyboard();
  assert.deepEqual([b.keys.length, b.whites, b.lo, b.hi], [88, 52, LOW, HIGH]);
  for (const k of b.keys) assert.equal(keyAt(b, k.x + k.w / 2, k.black ? 0.3 : 0.9), k.m);
  assert.equal(saidName(61), 'C sharp 4');
});

test('a small screen shows whole keys a finger can hit, and moves only when the next ones are out of it', () => {
  const at = windowFor([60, 64, 67], 8, 48);
  assert.ok(!isBlack(at) && at <= 60 && windowEnd(at, 8) >= 67);
  assert.equal(windowFor([60, 64], 8, at), at);
  assert.equal(windowFor([107, 108], 8, 48), windowFor([108], 8, 60));
  const [lo, hi] = rangeOf(28, 100); assert.ok(lo <= 28 && hi >= 100);
});

test('Golden Dreams comes with every note it has, both hands told apart, and its pedal', () => {
  const d = songData('golden-dreams');
  assert.equal(d.notes.length, 913);
  assert.ok(d.notes.filter(n => n.hand === 'L').length > 500 && d.notes.filter(n => n.hand === 'R').length > 250);
  assert.ok(d.pedal.length > 50 && d.low >= LOW && d.high <= HIGH);
  assert.ok(d.pedal.every(([a, b], i) => b > a && (!i || a >= d.pedal[i - 1][1])));
  assert.equal(d.credit.includes('Javad Maroufi') && d.credit.includes('Behbod'), true);
});

test('a long and hard song comes with its hands, pedal, bars and all 2,500 notes, and what sounds is found at any moment', () => {
  const d = songData('long'), f = finder(d.notes);
  assert.equal(d.notes.length, 2500);
  assert.ok(d.low >= 21 && d.high <= 108 && d.bars.length === 151);
  for (const t of [0, 3.21, 77.7, 299]) assert.deepEqual([...f.at(t)].sort((a, b) => a - b), d.notes.map((n, i) => [n, i]).filter(([n]) => n.t <= t && t < n.t + n.hold).map(([, i]) => i), `sounding at ${t}`);
});

// Plays a lesson the way someone with the letter keys would, and says who played what.
function through(data, part, waits) {
  const keys = makeKeyMap(), mine = [], house = [];
  keys.setRows(part === 'both' ? 2 : 1);
  const reach = (midis, step) => {
    if (keys.rows === 2) { const h = c => step.notes.filter(i => data.notes[i].hand === c).map(i => data.notes[i].midi), [l, r] = keys.octaves; keys.setOctaves(h('L').length ? octaveFor(h('L'), l) : l, h('R').length ? octaveFor(h('R'), r) : r); } else keys.setOctave(octaveFor(midis, keys.octave));
    const can = keys.letters(); return midis.filter(m => can.has(m));
  };
  const l = makeLesson(data, { part, waits, reach, play: n => house.push(n) });
  for (let i = 0; i < 200000 && !l.ended; i++) { l.tick(1 / 20); if (l.waiting) for (const m of l.need) { mine.push(m); l.press(m); } }
  return { l, mine, house };
}
test('learning any part of a song, every note is played, by you or by the house, and none is dropped', () => {
  for (const data of [songData('fur-elise'), songData('clair-de-lune'), songData('golden-dreams'), songData('long')]) for (const part of PARTS) {
    const { l, mine, house } = through(data, part, true);
    assert.ok(l.ended, `${data.id}, ${part}: it comes to its end`);
    const asked = stepsOf(data.notes, part).reduce((n, s) => n + s.notes.length, 0);
    // Two notes of one key struck together are one press.
    assert.ok(mine.length + house.length >= data.notes.length - 12 && mine.length <= asked, `${data.id}, ${part}: ${mine.length} by you, ${house.length} by the house, of ${data.notes.length}`);
  }
});
test('a lesson waits for you, repeats a part, and when it keeps time counts what you had', () => {
  const d = songData('fur-elise'), l = makeLesson(d, { part: 'right', loop: [0, 4] });
  for (let i = 0; i < 200; i++) l.tick(0.05);
  assert.ok(l.waiting && l.index === 0, 'ten seconds later it is still at the first note');
  assert.equal(l.press(l.need[0] + 1), false);
  const first = l.need[0]; assert.equal(l.press(first), true); assert.equal(l.index, 1);
  let round = 0; const again = makeLesson(d, { part: 'left', waits: false, loop: [0, 4], tell: k => { if (k === 'again') round++; } });
  for (let i = 0; i < 300; i++) again.tick(0.05);
  assert.ok(round >= 3 && !again.ended && again.misses > 0 && again.hits === 0);
});

test('a lesson says from where on its notes are heard: where it began, or was moved to', () => {
  const l = makeLesson(songData('fur-elise'), { waits: false, from: 3 }); assert.equal(l.since, 3); l.tick(1); assert.equal(l.since, 3); l.seek(10); assert.equal(l.since, 10);
});

test('wherever the letters are moved to, enough of them play, and between them they reach every key', () => {
  for (const rows of [1, 2]) {
    const k = makeKeyMap(), all = new Set(); k.setRows(rows);
    for (let i = 0; i < 12; i++) k.shift(-1);
    for (let i = 0; i < 12; i++, k.shift(1)) { const l = k.letters(); assert.ok(l.size >= 8, `${rows} row(s) at ${k.octaves}: ${l.size}`); for (const m of l.keys()) all.add(m); }
    assert.equal(all.size, 88);
  }
});

test('a lesson was played all the way through only from its first note, with none jumped over', () => {
  const d = songData('fur-elise'), play = (l, until = Infinity) => { for (let i = 0; i < 200000 && !l.ended && l.at < until; i++) { l.tick(1 / 20); if (l.waiting) for (const m of l.need) l.press(m); } return l; };
  assert.equal(play(makeLesson(d, { part: 'tune' })).whole, true);
  const jumped = makeLesson(d, { part: 'tune' }); jumped.seek(d.duration - 1); play(jumped);
  assert.deepEqual([jumped.ended, jumped.whole], [true, false]);
  assert.equal(play(makeLesson(d, { part: 'tune', from: d.duration / 2 })).whole, false);
  const back = play(makeLesson(d, { part: 'tune' }), 20); back.seek(5); assert.equal(play(back).whole, true, 'a part played twice is still all of it');
  jumped.seek(0); assert.equal(play(jumped).whole, true, 'and from the start again it counts');
});

// The sound engine without a sound: its clock, and how loud each part is at any moment.
function standIn() {
  let now = 0;
  const jobs = new Set(), sources = [];
  const param = (from = 1) => {
    let set = [];
    const at = t => { let v = from, s = null; const till = x => s ? s.to + (v - s.to) * Math.exp(-(x - s.t) / s.tau) : v; for (const e of set) { if (e.t > t) break; v = till(e.t); s = e; } return till(t); };
    return { at, get value() { return at(now); }, set value(v) { from = v; set = []; }, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
      setTargetAtTime(to, t, tau) { set = [...set, { to, t, tau }].sort((a, b) => a.t - b.t); }, cancelScheduledValues(t) { set = set.filter(e => e.t < t); } };
  };
  const node = () => ({ connect: n => n, disconnect() {}, gain: param(), frequency: param(), Q: param(), detune: param() });
  const source = () => { const s = { ...node(), setPeriodicWave() {}, start(t) { s.from = t; }, stop(t) { s.till = t; } }; sources.push(s); return s; };
  const ctx = { get currentTime() { return now; }, createGain: node, createBiquadFilter: node, createOscillator: source, createBufferSource: source, createPeriodicWave: () => ({}) };
  const e = { ctx, pianoIn: node(), pianoLevel: node(), waves: new Map(), noise: { duration: 1 } };
  const env = { eng: () => env.up && e, up: true, sound: { on: true }, clock: { add: j => jobs.add(j), remove: j => jobs.delete(j) } };
  // `sounding`: what still makes a sound at `t`, or starts after it.
  return { env, e, sounding: (t = now) => sources.filter(s => s.from < s.till && s.till > t), get now() { return now; }, on(s) { for (const to = now + s; now < to - 1e-9;) { now += 0.02; for (const j of [...jobs]) j.pump(); } } };
}
test('a paused song takes back the notes set down ahead, and moved or slowed none is heard twice', () => {
  const s = standIn(), piano = makePiano(s.env);
  piano.playSong('golden-dreams'); s.on(6);
  assert.ok(s.sounding().some(x => x.from > s.now), 'some are set down ahead');
  piano.pause();
  assert.deepEqual(s.sounding().filter(x => x.from > s.now), []);
  piano.resume(); s.on(0.2);
  piano.setRate(0.5); const ahead = s.sounding().filter(x => x.from > s.now); assert.deepEqual(ahead, [], 'the new speed sets them down again itself');
  piano.stopSong();
});
test('a song that faded out does not come back as a blip, and the next one starts at its full level', async () => {
  const s = standIn(), piano = makePiano(s.env), level = s.e.pianoLevel.gain;
  piano.setLevel(0.8); piano.playSong('golden-dreams'); s.on(6); assert.ok(Math.abs(level.value - 0.8) < 1e-3);
  piano.fadeSong(0.06); s.on(0.06); await new Promise(r => setTimeout(r, 120));
  assert.equal(piano.playing, false);
  const over = Math.max(...s.sounding().map(x => x.till)) - s.now; assert.ok(over < 0.1, `its strings are still after ${over.toFixed(3)} s`);
  // The damper's own fall under the level coming back: never louder than a fiftieth.
  for (let t = 0; t < 0.3; t += 0.005) assert.ok(level.at(s.now + t) * Math.exp(-Math.max(0, t - 0.004) / 0.012) < 0.8 / 50, `${Math.round(t * 1000)} ms after`);
  piano.playSong('fur-elise'); assert.ok(level.at(s.now + 0.15) > 0.78, 'at its first note');
  piano.stopSong();
});
test('how loud it was left holds even when it was chosen before there was a sound engine', () => {
  const s = standIn(), piano = makePiano(s.env); s.env.up = false;
  piano.setLevel(0.3); s.env.up = true; piano.playSong('fur-elise'); s.on(1);
  assert.equal(s.e.pianoLevel.gain.value, 0.3); piano.stopSong();
});
