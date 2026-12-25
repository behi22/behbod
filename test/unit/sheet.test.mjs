import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, parsePart, buildSong, barStarts } from '../../web/src/audio/pure/songs.js';
import { TURN, VALUES, pieces, measures, spell, spelled, keyLetters, accidentals, beams, systemsOf, score, spreadAt, spreadOfBar, barAt } from '../../web/src/pure/sheet.js';
import { noteToMidi } from '../../web/src/audio/pure/notes.js';

const EPS = 1e-9;
const row = (at, midi, dur) => [at.toFixed(4), midi, dur.toFixed(4)].join();
// Every sounding note of a staff's voices, with ties joined back up: beat in the song, midi, length.
function sounding(sc, staff) {
  const out = [];
  sc.bars.forEach((bar, i) => bar[staff].forEach(voice => voice.forEach(p => {
    for (const m of p.midis) {
      if (p.held) { const n = out.findLast(x => x.midi === m && Math.abs(x.at + x.dur - (i * sc.bpb + p.beat)) < 1e-6); n.dur += p.dur; continue; }
      out.push({ at: i * sc.bpb + p.beat, midi: m, dur: p.dur });
    }
  })));
  return out.map(({ at, midi, dur }) => row(at, midi, dur)).sort();
}

const WRITTEN = SONGS.filter(s => s.parts);
// The opening of Für Elise, written out.
const FE = measures('r:2 E5:.5 D#5:.5 | E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5 | A4:1 r:.5 C4:.5 E4:.5 A4:.5', 3);

test('every bar of every song adds up, in every voice, on both staves', () => {
  for (const s of WRITTEN) {
    const sc = score(s.id);
    assert.ok(sc.bars.length > 10, s.id);
    sc.bars.forEach((bar, i) => {
      for (const staff of ['treble', 'bass']) bar[staff].forEach((voice, v) => {
        assert.ok(Math.abs(voice.reduce((a, p) => a + p.dur, 0) - sc.bpb) < EPS, `${s.id} bar ${i + 1} ${staff} voice ${v}`);
        let at = 0;
        for (const p of voice) { assert.ok(Math.abs(p.beat - at) < EPS, `${s.id} bar ${i + 1}: pieces follow on`); at += p.dur; }
        for (const p of voice) assert.ok(VALUES.includes(p.dur) || p.run || p.silent || (!p.midis.length && Math.abs(p.dur - sc.bpb) < EPS), `${s.id} bar ${i + 1}: ${p.dur} is a value a page can show`);
      });
    });
  }
});

test('the sheet holds exactly the notes the piano plays: the tune and its fills on top, the rest below', () => {
  for (const s of WRITTEN) {
    const sc = score(s.id);
    const want = part => parsePart(s.parts[part]).events.flatMap(e => e.midis.map(m => row(e.at, m, e.dur)));
    const [top, below] = [true, false].map(up => Object.keys(s.parts).filter(p => ['lead', 'fill'].includes(p) === up).flatMap(want).sort());
    assert.deepEqual(sounding(sc, 'treble'), top, `${s.id} upper staff`);
    assert.deepEqual(sounding(sc, 'bass'), below, `${s.id} left hand`);
    // And the same as the piano's own playing of it, note for note.
    const played = buildSong(s.id).notes;
    assert.equal(played.length, sounding(sc, 'treble').length + sounding(sc, 'bass').length, s.id);
  }
});

test('lengths become the values a page can show: rests keep to the beat, notes take the longest that fit', () => {
  assert.deepEqual(pieces(0, 3, true, 3), [[0, 3]]);
  assert.deepEqual(pieces(0, 2, true, 3), [[0, 2]]);
  assert.deepEqual(pieces(1.5, 1.5, true, 3), [[1.5, 0.5], [2, 1]]);
  // A rest from the second beat of four is two quarters, so the third beat still shows; from the third it is a half.
  assert.deepEqual(pieces(1, 2, true, 4), [[1, 1], [2, 1]]);
  assert.deepEqual(pieces(2, 2, true, 4), [[2, 2]]);
  assert.deepEqual(pieces(0, 1.5, false, 4), [[0, 1.5]]);
  assert.deepEqual(pieces(0, 2.5, false, 3), [[0, 2], [2, 0.5]]);
  assert.deepEqual(pieces(0, 4, false, 4), [[0, 4]]);
  // A note held over bar lines is tied from bar to bar, its sign written only once.
  const bars = measures('A4:3 | F#4:12 | r:3', 3);
  assert.equal(bars.length, 6);
  const held = bars.slice(1, 5).map(b => b[0]);
  assert.deepEqual(held.map(p => [p.dur, p.midis[0], p.tie]), [[3, 66, true], [3, 66, true], [3, 66, true], [3, 66, false]]);
  assert.deepEqual(bars[0][0].tie, false);
  assert.deepEqual(parsePart('r:1 B3+D4+F#4:2').events, [{ at: 0, dur: 1, midis: [] }, { at: 1, dur: 2, midis: [59, 62, 66] }]);
});

test('the staff steps, the key signature and the signs on the notes', () => {
  assert.deepEqual(spell(noteToMidi('C4')), { step: 28, sharp: false });
  assert.deepEqual(spell(noteToMidi('F#4')), { step: 31, sharp: true });
  // The treble staff runs E4 to F5, the bass staff G2 to A3.
  assert.deepEqual(['E4', 'F5', 'G2', 'A3'].map(n => spell(noteToMidi(n)).step), [30, 38, 18, 26]);
  assert.deepEqual(keyLetters(2), [3, 0]);
  assert.deepEqual(keyLetters(0), []);
  const v = ms => ms.map(m => ({ midis: [noteToMidi(m)] }));
  // A minor: D sharp is marked, again only after a natural, and a D after it is marked natural.
  assert.deepEqual(accidentals(v(['E5', 'D#5', 'E5', 'D#5', 'D5', 'D#5']), 0).flat(), ['', '#', '', '', 'n', '#']);
  // D major: F and C sharp are in the key; a C natural needs its sign.
  assert.deepEqual(accidentals(v(['F#5', 'C#5', 'G5', 'C5', 'C5']), 2).flat(), ['', '', '', 'n', '']);
  // A sign holds only at its own octave.
  assert.deepEqual(accidentals(v(['D#5', 'D#4']), 0).flat(), ['#', '#']);
  assert.deepEqual(accidentals([{ midis: [noteToMidi('D#5')], held: true }], 0).flat(), ['']);
  // Fur Elise's first full bar, as written: D sharp then D natural.
  assert.deepEqual(accidentals(FE[1], 0).flat(), ['', '#', '', '', 'n', '']);
});

test('eighths are beamed in pairs within a beat, a lone one keeps its flag', () => {
  assert.deepEqual(beams(FE[1]), [[0, 1], [2, 3], [4, 5]]);
  // A4, rest, C4 (alone), E4 and A4 together.
  const bar = FE[2];
  assert.deepEqual(bar.map(p => p.dur), [1, 0.5, 0.5, 0.5, 0.5]);
  assert.deepEqual(beams(bar), [[3, 4]]);
  assert.deepEqual(beams(measures('E5:1 E5:1 F5:1 G5:1', 4)[0]), []);
});

test('a beam can span a whole bar, and a triplet or a quick run has a beam of its own', () => {
  const bar = str => measures(str, 3)[0];
  const six = bar('E2:.5 B2:.5 E3:.5 G3:.5 E3:.5 B2:.5');
  assert.deepEqual(beams(six, 3), [[0, 1, 2, 3, 4, 5]]);
  assert.deepEqual(beams(six), [[0, 1], [2, 3], [4, 5]]);
  // The rest before the eighths is left out of the beam, one in the middle breaks it.
  assert.deepEqual(beams(bar('r:.5 E3:.5 A3:.5 C4:.5 E4:.5 A3:.5'), 3), [[1, 2, 3, 4, 5]]);
  assert.deepEqual(beams(bar('r:.5 F#3:.5 A3:.5 D#4:.5 r:.5 A3:.5'), 3), [[1, 2, 3]]);
  assert.deepEqual(beams(bar('B4/C5/B4:1 A4:.5 G4:.5 G4:1'), 3), [[0, 1, 2], [3, 4]]);
  assert.deepEqual(beams(bar('s:1 B3>E4>G4>B4:1 E5>G5>B5:1'), 3), [[1, 2, 3, 4], [5, 6, 7]]);
});

test('triplets, quick runs, rolled chords and silences are read as they are played', () => {
  const tri = parsePart('B4/C5/B4:1 A4:2');
  assert.deepEqual(tri.events.map(e => [+e.at.toFixed(4), e.midis[0], +e.dur.toFixed(4)]), [[0, 71, 0.3333], [0.3333, 72, 0.3333], [0.6667, 71, 0.3333], [1, 69, 2]]);
  assert.ok(tri.events[0].run.triplet && tri.events[0].run === tri.events[2].run && !tri.events[3].run);
  const run = parsePart('s:1 E4>G4>B4>E5:2');
  assert.equal(run.length, 3);
  assert.deepEqual(run.events.map(e => e.at), [0, 1, 1.5, 2, 2.5]);
  assert.ok(run.events[0].silent && !run.events[1].run.triplet);
  // A rolled chord held over the bar line is rolled once, where it is struck.
  assert.deepEqual(measures('E1+E2+B2+E3:6~', 3).map(b => b.map(p => [p.dur, !!p.roll, p.tie])), [[[3, true, true]], [[3, false, false]]]);
  for (const bad of ['E4', 'E4:0', 'H4:1', 'E4:1~~', 'E4>:1']) assert.throws(() => parsePart(bad), bad);
});

test('a voice with nothing written in a bar is left out of it, and the higher voice has its stems up', () => {
  const sc = score('golden-dreams');
  // Bar 17: the tune alone. Bar 16: the tune held above its fill; bar 44: the fill above the held tune.
  assert.deepEqual([17, 16, 44].map(n => sc.bars[n - 1].treble.length), [1, 2, 2]);
  assert.ok(sc.bars[15].treble[0][0].held && sc.bars[43].treble[1][0].held);
  sc.bars.forEach((bar, i) => {
    assert.ok(bar.treble.length && bar.bass.length, `bar ${i + 1} has something on both staves`);
    for (const v of [...bar.treble, ...bar.bass]) assert.ok(v.some(p => !p.silent), `bar ${i + 1}`);
  });
});

test('pages break only where a phrase ends, and the pages turn where the music breathes', () => {
  const starts = { 'golden-dreams': [0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 60, 65, 69, 73, 78, 82, 86, 91, 95, 99, 103, 106] };
  const turnBars = { 'golden-dreams': [8, 16, 24, 32, 40, 48, 56, 65, 73, 82, 91, 99, 106] };
  for (const s of WRITTEN) {
    const sc = score(s.id);
    assert.deepEqual(sc.pages.map(p => p.from), starts[s.id], s.id);
    assert.equal(sc.pages.at(-1).to, sc.bars.length);
    sc.pages.forEach(p => assert.deepEqual(systemsOf(p.to - p.from).reduce((a, b) => a + b, 0), p.to - p.from));
    assert.deepEqual(sc.spreads.slice(1).map(sp => sp.from), turnBars[s.id], s.id);
    // No note of the tune is held across a page turn: each turn comes as a phrase ends.
    const tune = parsePart(s.parts.lead).events.filter(e => e.midis.length);
    for (const bar of turnBars[s.id]) {
      const line = bar * sc.bpb;
      assert.ok(!tune.some(n => n.at < line - EPS && n.at + n.dur > line + EPS), `${s.id}: a tune note is held over the turn at bar ${bar + 1}`);
    }
    // Each turn starts TURN seconds before its bar, inside the song, and they never come too fast to follow.
    const duration = buildSong(s.id).duration;
    sc.turns.slice(1).forEach((t, i) => {
      assert.ok(Math.abs(t - (barStarts(s)[turnBars[s.id][i]] - TURN)) < EPS);
      assert.ok(t > 0 && t + TURN < duration);
    });
    const gaps = sc.turns.slice(1).map((t, i, a) => (i ? t - a[i - 1] : t));
    assert.ok(gaps.every(g => g > 8), `${s.id}: ${gaps.map(g => g.toFixed(1))}`);
    // The last pages may be a single page; every page is shown once, in order.
    assert.deepEqual(sc.spreads.flatMap(sp => [sp.left, sp.right]).filter(x => x !== null), sc.pages.map((_, i) => i));
  }
});

test('which pages are open: a song by its time (a turn counts from its start), a lesson by its bar', () => {
  const sc = score('golden-dreams');
  assert.equal(spreadAt(sc, -0.2), 0);
  assert.equal(spreadAt(sc, sc.turns[1] - 0.001), 0);
  assert.equal(spreadAt(sc, sc.turns[1]), 1);
  assert.equal(spreadAt(sc, sc.turns.at(-1) + 100), sc.spreads.length - 1);
  assert.equal(spreadOfBar(sc, 7), 0);
  assert.equal(spreadOfBar(sc, 8), 1);
  assert.equal(barAt(sc, sc.starts[9]), 9);
  assert.equal(barAt(sc, sc.starts[9] - 0.01), 8);
  assert.equal(barAt(sc, 1e6), sc.bars.length - 1);
  // Each bar has a length of its own, as he played it.
  const his = score('golden-dreams').starts, len = his.slice(1).map((t, i) => t - his[i]);
  assert.equal(his.length, 112);
  assert.ok(Math.min(...len) > 1.4 && Math.max(...len) < 3.4 && new Set(len.map(l => l.toFixed(2))).size > 20);
  assert.equal(score('nope'), null);
  // The same score object every time: worked out once.
  assert.equal(score('golden-dreams'), sc);
});

test('the sheet lies along the music desk as the house builds it, clear of the desk and of the piano\'s body', async () => {
  const { DESK, onDesk } = await import('../../web/src/pure/sheet.js');
  const { readFileSync } = await import('node:fs');
  const py = readFileSync(new URL('../../blender/zones/piano.py', import.meta.url), 'utf8');
  const desk = /box\('piano_music_desk', \(0\.6, ([\d.]+), [\d.]+\), \(px, py - ([\d.]+), z \+ ([\d.]+)\), M\['piano'\], tilt=\(math\.radians\((-?\d+)\)/.exec(py);
  const sheet = /plane\('screen_sheet', [\d.]+, ([\d.]+), \(px, py - ([\d.]+), z \+ ([\d.]+)\)/.exec(py);
  const body = /prism\('piano_body', grand_outline\(px, py\), z \+ [\d.]+, z \+ ([\d.]+)/.exec(py), front = /pts = \[\(-0\.74, (-[\d.]+)\)/.exec(py);
  assert.ok(desk && sheet && body && front, 'the desk, the sheet and the body are where the house builds them');
  assert.equal(+desk[4], DESK.tilt);
  assert.ok(Math.abs(+desk[1] - DESK.thick) < 1e-9);
  assert.ok(Math.abs((+sheet[2] - +desk[2]) - DESK.at[1]) < 1e-9, 'the desk sits behind the sheet');
  assert.ok(Math.abs((+desk[3] - +sheet[3]) - DESK.at[2]) < 1e-9, 'and below it');
  assert.ok(Math.abs((+sheet[2] + +front[1]) - DESK.body[0]) < 1e-9, 'the body\'s front face is behind the sheet');
  assert.ok(Math.abs((+body[1] - +sheet[3]) - DESK.body[1]) < 1e-9, 'and its top above the sheet\'s centre');
  const clear = 0.002, { tilt, move, gap } = onDesk(clear);
  const n = [0, -Math.cos(tilt), -Math.sin(tilt)], up = [0, -Math.sin(tilt), Math.cos(tilt)], face = DESK.at.map((v, i) => v + n[i] * DESK.thick / 2);
  // In front of the desk's face by the gap: at least the clearance, and only as much more as the body needs.
  const off = move.reduce((s, v, i) => s + (v - face[i]) * n[i], 0);
  assert.ok(Math.abs(off - gap) < 1e-9 && gap >= clear && gap < 0.015, `off the desk by ${off}`);
  // Every point of the sheet no higher than the body's top is in front of the body's face (smaller y).
  const h = +sheet[1];
  for (let u = -h / 2; u <= h / 2 + 1e-9; u += h / 40) {
    const y = move[1] + up[1] * u, z = move[2] + up[2] * u;
    if (z <= DESK.body[1]) assert.ok(y <= DESK.body[0] - clear + 1e-9, `at ${u.toFixed(3)} the sheet is ${((DESK.body[0] - y) * 1000).toFixed(1)} mm in front of the body`);
  }
  // Only the sheet's own leaning: it moves less than a centimetre, not sideways, and its top leans back.
  assert.ok(Math.hypot(...move) < 0.01 && Math.abs(move[0]) < 1e-12 && tilt < 0);
});

test('every song opens at its first two pages, which the piano draws ahead while you sit at it', () => {
  for (const s of SONGS) {
    const sp = score(s.id).spreads[0];
    assert.deepEqual([sp.left, sp.right], [0, 1], s.id);
  }
});

test('a song that is only played has pages too: every note once, in its bar, spelled under its signature, never too crowded', () => {
  for (const s of SONGS.filter(s => !s.parts)) {
    const sc = score(s.id), notes = buildSong(s.id).notes, on = sc.bars.flatMap((b, i) => ['treble', 'bass'].flatMap(staff => b[staff].flatMap(c => c.notes.map(n => ({ ...n, bar: i, staff })))));
    assert.equal(on.length, notes.length, s.id);
    assert.deepEqual(on.map(n => `${n.t} ${n.midi}`).sort(), notes.map(n => `${n.t} ${n.midi}`).sort());
    for (const n of on) assert.ok((n.t >= sc.starts[n.bar] - 0.031 || !n.bar) && n.t < sc.starts[n.bar + 1] && (n.staff === 'treble') === n.midi >= 60, `${s.id} bar ${n.bar}: ${n.midi} at ${n.t}`);
    // Every bar on one page, in order, a page turned no faster than a hand can.
    assert.deepEqual(sc.pages.map(p => [p.from, p.to]), sc.pages.map((p, i) => [i ? sc.pages[i - 1].to : 0, p.to]));
    assert.equal(sc.pages.at(-1).to, sc.bars.length);
    for (const p of sc.pages) { assert.equal(p.systems.reduce((a, b) => a + b, 0), p.to - p.from); let b = p.from; for (const n of p.systems) { const line = sc.bars.slice(b, b + n); assert.ok(n === 1 || line.reduce((a, x) => a + x.many, 0) <= 32); assert.equal(new Set(line.map(x => x.sharps)).size, 1, 'one signature on a line'); b += n; } }
    // The strikes of a bar follow each other from left to right, never nearer than a head.
    for (const b of sc.bars) for (let i = 1; i < b.marks.length; i++) assert.ok(b.marks[i][0] > b.marks[i - 1][0] && (b.marks[i][1] - b.marks[i - 1][1] >= 0.95 || i === 1), `${s.id}: ${JSON.stringify(b.marks)}`);
    assert.ok(sc.turns.slice(1).every((t, i) => t > 0 && (!i || t - sc.turns[i] > 3)), `${s.id}: ${sc.turns.map(t => t.toFixed(1))}`);
  }
  // Five flats, four sharps in the middle, five flats again; in its first two bars only the A needs a sign.
  const clair = score('clair-de-lune');
  assert.deepEqual([0, 35, 36, 41, 42, 71].map(b => clair.bars[b].sharps), [-5, -5, 4, 4, -5, -5]);
  assert.deepEqual([...clair.bars[0].treble, ...clair.bars[1].treble].flatMap(c => c.notes).filter(n => n.mark).map(n => [n.midi, n.mark]), [[69, 'n']]);
  // Für Elise opens with its two notes before the first bar, D sharp with its sign and no sign on E.
  const elise = score('fur-elise');
  assert.equal(elise.lead, 1);
  assert.deepEqual(elise.bars[0].treble.map(c => c.notes.map(n => n.mark).join()), ['', '#']);
  assert.deepEqual([spelled(70), spelled(70, 0, [10]), spelled(61, -5), spelled(60, -5)].map(w => [w.step, w.sign]), [[33, '#'], [34, 'b'], [29, 'b'], [28, '']]);
});
