import { test } from 'node:test';
import assert from 'node:assert/strict';
import { songData, finder } from '../../web/src/audio/pure/songdata.js';
import { makeKeyMap, octaveFor } from '../../web/src/audio/pure/notes.js';
import { keyboard, keyAt, rangeOf, windowFor, windowEnd, isBlack, saidName, LOW, HIGH } from '../../web/src/pure/pianokeys.js';
import { makeLesson, PARTS, stepsOf } from '../../web/src/pure/lesson.js';
import { makeRecording, asSong } from '../../web/src/pure/recording.js';
import { choose, DEFAULTS } from '../../web/src/pure/pianolooks.js';

// A song given as plain data: long, hard, both hands, from the lowest key to the highest.
const long = (() => {
  const notes = []; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2500; i++) { const L = r() < 0.5; notes.push([+(i * 0.12).toFixed(3), 0.1 + r() * 0.8, L ? 21 + Math.floor(r() * 40) : 58 + Math.floor(r() * 51), 0.2 + r() * 0.8, L ? 'L' : 'R']); }
  return { id: 'long', title: 'Long', by: 'Test', notes, pedal: Array.from({ length: 150 }, (_, i) => [i * 2, i * 2 + 1.8]), bars: Array.from({ length: 151 }, (_, i) => i * 2) };
})();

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

test('a song given as data works like the others: its hands, pedal, bars and all 2,500 notes', () => {
  const d = songData(long), f = finder(d.notes);
  assert.equal(d.notes.length, 2500);
  assert.ok(d.low >= 21 && d.high <= 108 && d.bars.length === 151);
  for (const t of [0, 3.21, 77.7, 299]) assert.deepEqual([...f.at(t)].sort((a, b) => a - b), d.notes.map((n, i) => [n, i]).filter(([n]) => n.t <= t && t < n.t + n.hold).map(([, i]) => i), `sounding at ${t}`);
  // A key let go under the pedal rings until the pedal comes up.
  assert.ok(d.notes.every(n => n.dur >= n.hold - 1e-9));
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
  for (const data of [songData('fur-elise'), songData('clair-de-lune'), songData('golden-dreams'), songData(long)]) for (const part of PARTS) {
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

test('what you play is recorded with its strengths and its pedal, and only a real recording is taken back in', () => {
  const r = makeRecording(10);
  r.on(60, 0.4, 11); r.pedal(true, 11.2); r.off(60, 11.5); r.on(108, 1, 12); r.pedal(false, 13);
  const s = r.end(14), d = songData(s);
  assert.deepEqual(s.notes.map(n => n[2]), [60, 108]);
  assert.ok(Math.abs(d.notes[0].hold - 0.5) < 0.01 && d.notes[0].dur > d.notes[0].hold && d.notes[1].hold > 0);
  assert.equal(makeRecording(0).end(5), null);
  assert.ok(asSong(JSON.parse(JSON.stringify({ notes: s.notes, pedal: s.pedal }))));
  for (const bad of [null, 5, {}, { notes: 'x' }, { notes: [[0, 1, 300, 1, 'L']] }, { notes: [['a', 1, 60, 1, 'L']] }]) assert.equal(asSong(bad), null, JSON.stringify(bad));
});

test('the page may ask for another look, and anything it does not know is left as it was', () => {
  const ask = q => choose(k => new URLSearchParams(q).get(k));
  assert.deepEqual(ask(''), DEFAULTS);
  assert.deepEqual(ask('way=fall&view=front&leave=2&world=nope&songs=vinyl'), { ...DEFAULTS, way: 'fall', view: 'front', leave: 2, songs: 'vinyl' });
});

test('wherever the letters are moved to, enough of them play, and between them they reach every key', () => {
  for (const rows of [1, 2]) {
    const k = makeKeyMap(), all = new Set(); k.setRows(rows);
    for (let i = 0; i < 12; i++) k.shift(-1);
    for (let i = 0; i < 12; i++, k.shift(1)) { const l = k.letters(); assert.ok(l.size >= 8, `${rows} row(s) at ${k.octaves}: ${l.size}`); for (const m of l.keys()) all.add(m); }
    assert.equal(all.size, 88);
  }
});
