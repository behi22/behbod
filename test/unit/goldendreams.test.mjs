import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { SONGS, buildSong, parsePart, barStarts } from '../../web/src/audio/pure/songs.js';
import { songData } from '../../web/src/audio/pure/songdata.js';
import { makeKeyMap, octaveFor } from '../../web/src/audio/pure/notes.js';

const song = SONGS.find(s => s.id === 'golden-dreams'), played = buildSong('golden-dreams').notes;

test('Golden Dreams plays the notes Behbod approved, every time, length, key and strength', () => {
  assert.equal(played.length, 913);
  const text = played.map(n => [n.t.toFixed(4), n.dur.toFixed(4), n.midi, n.vel.toFixed(3)].join(' ')).join('\n');
  // The approved list, version 2 of 2026-12-19, written the same way. It changes only when he approves another.
  assert.equal(createHash('sha256').update(text).digest('hex'), '0c19197a0bb612a0fa756e35182ba33928be7df261ddeef813ac35b0efba1ffd');
  assert.ok(Math.abs(buildSong('golden-dreams').duration - 203.566) < 1e-9);
  assert.ok(played.every((n, i) => !i || n.t >= played[i - 1].t));
});

test('what is written is what is played: every note on the page once, in its bar, and none left out', () => {
  const starts = barStarts(song), left = [...played];
  for (const [part, str] of Object.entries(song.parts)) {
    for (const e of parsePart(str).events) {
      const at = e.at / 3, bar = Math.floor(at + 1e-9), beat = (starts[bar + 1] - starts[bar]) / 3, t = starts[bar] + (at - bar) * 3 * beat;
      for (const midi of e.midis) {
        const near = left.filter(n => n.midi === midi).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0];
        // A rolled chord and a quick run are free in time, everything else is on its beat.
        assert.ok(near && Math.abs(near.t - t) < beat * (e.roll || e.run ? 0.65 : 0.15), `${part} bar ${bar + 1}: ${midi} at ${t.toFixed(2)} s, played ${near?.t}`);
        left.splice(left.indexOf(near), 1);
      }
    }
  }
  assert.deepEqual(left, []);
});

test('Clair de Lune and Für Elise play the notes Behbod approved, every time, length, key, strength and hand', () => {
  // The approved lists of 2026-12-25, written the same way. One changes only when he approves another.
  const approved = {
    'clair-de-lune': [1497, '20dca1880778e44261b9be2b28e73117e60d472ceacd15b4b4420db66e2139ee'],
    'fur-elise': [1071, 'd22d2e3e2807d9e3447827c9d32726171bc806e32430b37c8020a3b08c8e0b2f'],
  };
  for (const [id, [many, sum]] of Object.entries(approved)) {
    for (const notes of [buildSong(id).notes, songData(id).notes]) {
      assert.equal(notes.length, many, id);
      const text = notes.map(n => [n.t.toFixed(4), n.dur.toFixed(4), n.midi, n.vel.toFixed(3), n.hand].join(' ')).join('\n');
      assert.equal(createHash('sha256').update(text).digest('hex'), sum, id);
      assert.ok(notes.every(n => n.hold > 0 && n.hold <= n.dur + 1e-9), id);
    }
    const { bars, pedal, duration } = songData(id);
    assert.ok(bars.every((t, i) => !i || t > bars[i - 1]) && pedal.every(([a, b], i) => a < b && (!i || a >= pedal[i - 1][1])) && pedal.at(-1)[1] <= duration, id);
  }
});

test('the tune is one note at a time, in order, and Golden Dreams has it where it is written', () => {
  for (const s of SONGS) {
    const tune = songData(s.id).notes.filter(n => n.lead);
    assert.ok(tune.length >= 20 && tune.every((n, i) => n.hand === 'R' && (!i || n.t > tune[i - 1].t)), s.id);
  }
  const lead = parsePart(song.parts.lead).events.filter(e => e.midis.length).map(e => e.midis.at(-1));
  assert.deepEqual(songData('golden-dreams').notes.filter(n => n.lead).map(n => n.midi), lead);
});

test('the letter keys move by an octave when the next note is out of their reach, and not before', () => {
  assert.equal(octaveFor([60], 0), 0);
  assert.equal(octaveFor([76], 0), 0);
  assert.equal(octaveFor([77], 0), 1);
  assert.equal(octaveFor([59], 0), -1);
  assert.equal(octaveFor([64], -1), -1);
  for (const o of [-1, 0, 1]) for (let m = 48; m <= 84; m++) { const i = m - 60 - 12 * octaveFor([m], o); assert.ok(i >= 0 && i <= 16, `${m} from octave ${o}`); }
  // Two keys at once: where both are in reach, if there is such a place.
  assert.equal(octaveFor([52, 64], 0), -1);
});

test('a key held while the letters move an octave still lets go of its own note', () => {
  const keys = makeKeyMap(60);
  assert.equal(keys.keyToMidi('KeyA'), 60);
  keys.setOctave(1);
  assert.equal(keys.keyToMidi('KeyA', 'keyup'), 60);
  assert.equal(keys.keyToMidi('KeyA'), 72);
});
