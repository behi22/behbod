import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { SONGS, buildSong, parsePart, barStarts, tuneOf } from '../../web/src/audio/pure/songs.js';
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

test('the tune to learn is one note at a time, all of it on the keys on screen and within reach of the letters', () => {
  for (const s of SONGS) {
    const tune = tuneOf(s.id), keys = tune.map(n => n.midi), lo = Math.min(...keys), hi = Math.max(...keys);
    assert.ok(tune.length >= 20 && tune.every((n, i) => !i || n.t > tune[i - 1].t), s.id);
    assert.ok(hi - lo <= 36, `${s.id} spans ${hi - lo} keys, the screen has three octaves`);
  }
  assert.deepEqual(tuneOf('nope'), []);
  // In the songs at one tempo a note comes on its beat, as it always has.
  const lead = buildSong('fur-elise').notes.filter(n => n.part === 'lead');
  tuneOf('fur-elise').forEach((n, i) => assert.ok(n.midi === lead[i].midi && Math.abs(n.t - lead[i].t) < 1e-9));
  // In a take, it comes when it is played.
  for (const n of tuneOf('golden-dreams')) assert.ok(played.some(p => p.midi === n.midi && Math.abs(p.t - n.t) < 0.15), `${n.midi} at ${n.t}`);
});

test('the letter keys move by an octave when the next note is out of their reach, and not before', () => {
  assert.equal(octaveFor(60, 0), 0);
  assert.equal(octaveFor(76, 0), 0);
  assert.equal(octaveFor(77, 0), 1);
  assert.equal(octaveFor(59, 0), -1);
  assert.equal(octaveFor(64, -1), -1);
  for (const o of [-1, 0, 1]) for (let m = 48; m <= 84; m++) { const i = m - 60 - 12 * octaveFor(m, o); assert.ok(i >= 0 && i <= 16, `${m} from octave ${o}`); }
});

test('a key held while the letters move an octave still lets go of its own note', () => {
  const keys = makeKeyMap(60);
  assert.equal(keys.keyToMidi('KeyA'), 60);
  keys.setOctave(1);
  assert.equal(keys.keyToMidi('KeyA', 'keyup'), 60);
  assert.equal(keys.keyToMidi('KeyA'), 72);
});
