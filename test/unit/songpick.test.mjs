import test from 'node:test';
import assert from 'node:assert/strict';
import { placeOf, keyTo, clock, loudness } from '../../web/src/pure/songpick.js';
import { SONGS, buildSong } from '../../web/src/audio/pure/songs.js';
import { LOOK, paintSleeve, paintVinyl, paintLabel } from '../../web/src/sleeves.js';

test('the songs stand round the chosen one, each in a place of its own, the smaller half on the left', () => {
  assert.deepEqual([0, 1, 2, 3].map(i => placeOf(i, 3, 4)), [1, 2, -1, 0]);
  for (const n of [1, 2, 3, 4, 5, 9]) for (let cur = 0; cur < n; cur++) {
    const at = Array.from({ length: n }, (_, i) => placeOf(i, cur, n)).sort((a, b) => a - b);
    assert.deepEqual(at, Array.from({ length: n }, (_, i) => i - Math.floor((n - 1) / 2)), `${n} songs, ${cur} chosen`);
    assert.equal(placeOf(cur, cur, n), 0);
  }
});

test('the arrows go round the ring, Home and End to its ends, any other key is left alone', () => {
  assert.equal(keyTo(3, 'ArrowRight', 4), 0);
  assert.equal(keyTo(0, 'ArrowLeft', 4), 3);
  assert.equal(keyTo(1, 'ArrowRight', 4), 2);
  assert.equal(keyTo(2, 'Home', 4), 0);
  assert.equal(keyTo(0, 'End', 4), 3);
  for (const k of ['a', 'Enter', 'Escape', 'Tab', 'ArrowUp']) assert.equal(keyTo(1, k, 4), null, k);
});

test('a length reads as minutes and seconds', () => {
  assert.equal(clock(0), '0:00');
  assert.equal(clock(9.9), '0:09');
  assert.equal(clock(203.4), '3:23');
});

test('the grooves follow the song: its loudest part at 1, a silent one at 0', () => {
  const song = { duration: 4, notes: [{ t: 0, vel: 0.2 }, { t: 1.5, vel: 0.5 }, { t: 1.6, vel: 0.3 }, { t: 4, vel: 0.4 }] };
  assert.deepEqual(loudness(song, 4).map(v => +v.toFixed(3)), [0.25, 1, 0, 0.5]);
  for (const { id } of SONGS) {
    const l = loudness(buildSong(id), 40);
    assert.equal(Math.max(...l), 1);
    assert.ok(l.every(v => v >= 0 && v <= 1) && new Set(l).size > 3, id);
  }
});

// A canvas that writes down what it is told, as wide as its letters roughly are.
function canvas() {
  const said = [], bad = [], g = new Proxy({ font: '10px x' }, {
    get: (o, k) => k in o ? o[k] : k === 'measureText' ? t => ({ width: t.length * parseFloat(/([\d.]+)px/.exec(o.font)[1]) * 0.55 })
      : /^create.*Gradient$/.test(k) ? () => ({ addColorStop(at, c) { if (!(at >= 0 && at <= 1) || /undefined|NaN/.test(c)) bad.push(['stop', at, c]); } })
      : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
      : (...a) => { if (k === 'fillText') said.push(a[0]); if (a.some(v => typeof v === 'number' && !Number.isFinite(v))) bad.push([k, ...a]); },
    set: (o, k, v) => { if (typeof v === 'string' && /undefined|NaN/.test(v)) bad.push([k, v]); o[k] = v; return true; },
  });
  return { said, bad, getContext: () => g };
}
test('every song has a sleeve and a label of its own, drawn whole, with its name on both', () => {
  globalThis.document = { createElement: () => canvas() };
  try {
    for (const s of SONGS) {
      assert.ok(LOOK[s.id], `${s.id} has colours`);
      const name = s.heading || s.title, squash = l => l.join('').replace(/\s/g, '').toLowerCase();
      const sleeve = canvas(), label = canvas(), vinyl = canvas();
      paintSleeve(sleeve, s.id, 300); paintVinyl(vinyl, s.id, 300); paintLabel(label, s.id, name, s.composer.split(',')[0], 100);
      assert.ok(squash(sleeve.said).includes(name.replace(/\s/g, '').toLowerCase()), `${s.id}: ${sleeve.said.join('')}`);
      assert.ok(label.said.includes(name) && label.said.includes(s.composer.split(',')[0]));
      assert.deepEqual([sleeve.bad, vinyl.bad, label.bad], [[], [], []], s.id);
    }
  } finally { delete globalThis.document; }
});
