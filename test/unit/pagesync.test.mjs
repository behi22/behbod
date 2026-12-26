import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SONGS } from '../../web/src/audio/pure/songs.js';
import { songData, finder } from '../../web/src/audio/pure/songdata.js';
import { score } from '../../web/src/pure/sheet.js';
import { follow, following } from '../../web/src/pure/follow.js';
import { drawSide } from '../../web/src/sheetdraw.js';
import { placeNotes, NOTEPAGE } from '../../web/src/notepage.js';

const pen = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
const HEADS = new Map();
// Every head of every page of a song, with the note it stands for, as the screen has them.
function headsOf(id) {
  if (!HEADS.has(id)) { const d = songData(id), sc = score(id), F = follow(d, sc); HEADS.set(id, { d, sc, F, pages: sc.pages.map((_, n) => { const marks = []; drawSide(pen, sc, n, n % 2 ? 'right' : 'left', 0, marks); return F.heads(marks); }) }); }
  return HEADS.get(id);
}
const find = d => finder(d.notes, n => Math.max(0.06, n.hold - 0.04));

test('all seventeen songs: every note has a head of its own, on the page it is written on, at its own height', () => {
  let notes = 0;
  assert.equal(SONGS.length, 17);
  for (const { id } of SONGS) {
    const { d, F, pages } = headsOf(id), on = new Map(); notes += d.notes.length;
    pages.forEach((heads, n) => { for (const h of heads) if (h.from === -Infinity) { assert.ok(!on.has(h.i), `${id}: note ${h.i} stands twice`); on.set(h.i, n); } });
    assert.equal(on.size, d.notes.length, `${id}: a note without its light`);
    d.notes.forEach((n, i) => assert.equal(on.get(i), F.page[i], `${id}: note ${i} at ${n.t}`));
    for (const heads of pages) for (const a of heads) for (const b of heads) if (Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && a.k === b.k) assert.equal(d.notes[a.i].midi % 12 === d.notes[b.i].midi % 12 || Math.abs(d.notes[a.i].midi - d.notes[b.i].midi) === 1, true, `${id}: one head for two different keys`);
  }
  assert.ok(notes > 20000, String(notes));
});

test('all seventeen songs, at every speed: when a note is struck its pages lie open and still, two at a time or one', () => {
  for (const { id } of SONGS) {
    const { d, F } = headsOf(id);
    for (const [single, part] of [[false, p => p >> 1], [true, p => p]]) d.notes.forEach((n, i) => {
      const now = F.open(n.t, single); assert.ok(now.n === part(F.page[i]) && !now.turn, `${id}: note ${i} at ${n.t.toFixed(2)} on page ${F.page[i]}, open ${now.n} turned ${now.turn}`);
      // At 40 % a picture of the screen is 7 ms of the song, at 100 % 17: still there on the next one.
      const next = F.open(n.t + 0.017, single); assert.ok(next.n === part(F.page[i]) && !next.turn, `${id}: note ${i} is gone a picture later`);
    });
    assert.equal(F.open(0, false).n, 0); assert.equal(F.open(1e6, false).n, score(id).spreads.length - 1);
  }
});

test('the screen and the sheet on the desk ask the same clock, and no two turns follow each other faster than a hand', () => {
  for (const { id } of SONGS) {
    const d = songData(id), F = following(d); assert.equal(following(songData(id)), F, id);
    let was = -Infinity, n = 0; for (let t = 0; t < d.duration; t += 0.01) { const now = F.open(t, false).n; if (now === n) continue; assert.ok(now === n + 1 && t - was > 3, `${id}: ${n} to ${now} at ${t.toFixed(2)}, the last at ${was.toFixed(2)}`); n = now; was = t; }
  }
});

test('what is lit on the page is what sounds: the same notes as the keys that are down, at any moment, whichever way one came there', () => {
  for (const { id } of SONGS) {
    const { d, F, pages } = headsOf(id), f = find(d);
    for (let k = 0; k < 400; k++) {
      const t = (k / 400) * d.duration, sounds = new Set(f.at(t)), { n } = F.open(t, false), lit = new Set([2 * n, 2 * n + 1].flatMap(p => pages[p] || []).filter(h => sounds.has(h.i) && t >= h.from).map(h => h.i));
      for (const i of lit) assert.ok(d.notes[i].t <= t && t < d.notes[i].t + Math.max(0.06, d.notes[i].hold), `${id}: note ${i} lit at ${t}`);
      for (const i of sounds) if (F.page[i] >> 1 === n) assert.ok(lit.has(i), `${id}: note ${i} sounds unlit at ${t}`);
    }
  }
});

test('with BH-22 joining in, the pages follow the same notes', () => {
  for (const { id } of SONGS.filter(s => s.duet)) {
    const d = songData(id, true), sc = score(id), F = follow(d, sc);
    d.notes.forEach((n, i) => { const o = F.open(n.t, false); assert.ok(o.n === F.page[i] >> 1 && !o.turn, `${id}: note ${i}`); });
  }
});

test('played freely, D and D sharp struck together are both to be seen, and so is any chord', () => {
  const at = midis => placeNotes(midis.map(([midi, t = 1]) => ({ midi, t, hold: 0.3 })), 0), clear = list => { for (const [i, a] of list.entries()) for (const b of list.slice(i + 1)) if (a.row === b.row) assert.ok(Math.hypot((a.x - b.x) / 8.7, (a.y - b.y) / 6) > 0.95, JSON.stringify([a, b])); };
  for (const chord of [[[62], [63]], [[63], [62]], [[60], [61], [62]], [[48], [49], [50], [51]], [[62], [63, 1.004]], [[62], [63, 1.03], [62, 1.09]], Array.from({ length: 8 }, (_, i) => [60 + i])]) clear(at(chord));
  const two = at([[62], [63]]); assert.equal(two[0].y, two[1].y); assert.ok(two[1].x - two[0].x > 14, 'the sharp stands between them');
  // Placed once, a head stays where it is as more come.
  const long = Array.from({ length: 60 }, (_, i) => [50 + ((i * 7) % 30), i * 0.13]), all = at(long); for (let n = 1; n < 60; n++) assert.deepEqual(at(long.slice(0, n)).map(p => p.x), all.slice(0, n).map(p => p.x));
  assert.ok(all.every(p => p.x > 60 && p.x < NOTEPAGE.w - 15));
});
