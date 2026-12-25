// The sheet music on the piano's desk: each song written out in bars, laid out on pages two at a time (an open book),
// and when each page turn starts, in seconds into the song. Pure, so the layout and the timing can be checked.
import { SONGS, parsePart, barStarts, buildSong, creditOf } from '../audio/pure/songs.js';

// How long a page takes to turn; it lands as the first bar of the next pages starts.
export const TURN = 0.9;
// The note values a page shows, longest first (whole, dotted half, half, dotted quarter, quarter, eighth).
export const VALUES = [4, 3, 2, 1.5, 1, 0.5];
const EPS = 1e-6;

// A length inside one bar as the values a page can show. A rest keeps to the beats (an off-beat eighth first) and a
// rest filling the bar is the one whole-bar rest; a note takes the longest values that fit.
export function pieces(beat, dur, rest, bpb) {
  if (rest && beat < EPS && Math.abs(dur - bpb) < EPS) return [[0, bpb]];
  const out = [];
  let b = beat, d = dur;
  while (d > EPS) {
    let v;
    if (rest) {
      const off = b - Math.floor(b + EPS);
      v = off > EPS ? Math.min(d, 1 - off) : d >= 2 - EPS && Math.round(b) % 2 === 0 ? 2 : d >= 1 - EPS ? 1 : 0.5;
    } else v = VALUES.find(x => x <= d + EPS) || d;
    out.push([b, v]);
    b += v; d -= v;
  }
  return out;
}

// A part cut into bars: [{ beat, dur, midis, tie }] per bar, where `tie` holds the note on into the next piece. A note of
// a triplet or a quick run stays whole, with its `run`; a rolled chord is marked `roll` where it is struck; a silence
// that is not written is one `silent` piece a bar.
export function measures(str, bpb) {
  const bars = [];
  for (const ev of parsePart(str).events) {
    let at = ev.at, left = ev.dur;
    while (left > EPS) {
      const bar = Math.floor(at / bpb + EPS), beat = at - bar * bpb, here = Math.min(left, bpb - beat);
      const ps = ev.run || ev.silent ? [[beat, here]] : pieces(beat, here, !ev.midis.length, bpb);
      (bars[bar] ||= []).push(...ps.map(([b, d]) => ({ beat: b, dur: d, midis: ev.midis, tie: !!ev.midis.length, ...(ev.run && { run: ev.run }), ...(ev.silent && { silent: true }) })));
      if (ev.roll && at === ev.at) bars[bar].at(-ps.length).roll = true;
      at += here; left -= here;
    }
    const last = bars[bars.length - 1].at(-1);
    last.tie = false;
  }
  return bars;
}

// Note names are spelled with sharps (the songs are in C, A minor and D): the staff step (C0 = 0, a step per letter)
// and whether it is sharp.
const LETTER = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6], SHARP = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
export const spell = midi => ({ step: (Math.floor(midi / 12) - 1) * 7 + LETTER[midi % 12], sharp: !!SHARP[midi % 12] });
// The letters a key signature sharpens, in the order they are written: F C G D A E B. Flats come the other way round.
const ORDER = [3, 0, 4, 1, 5, 2, 6];
export const keyLetters = sharps => (sharps < 0 ? [...ORDER].reverse().slice(0, -sharps) : ORDER.slice(0, sharps));

// A key as it is written under a signature: the staff step and its sign, '#', 'b' or none. `flat`: the keys of the octave
// that are flats under any signature.
export function spelled(midi, sharps = 0, flat = []) {
  const { step, sharp } = spell(midi);
  return !sharp ? { step, sign: '' } : sharps < 0 || flat.includes(midi % 12) ? { step: step + 1, sign: 'b' } : { step, sign: '#' };
}

// The sign each notehead needs: '#', 'n' (a natural) or ''. A sign lasts to the end of the bar at that step, and a note
// tied over from the bar before needs none.
export function accidentals(pieceList, sharps) {
  const key = new Set(keyLetters(sharps)), now = new Map();
  return pieceList.map(p => p.midis.map(m => {
    const { step, sharp } = spell(m), was = now.has(step) ? now.get(step) : key.has(step % 7);
    now.set(step, sharp);
    return p.held || was === sharp ? '' : sharp ? '#' : 'n';
  }));
}

// Eighths next to each other are beamed within a beat, or within `span` beats; a lone eighth keeps its flag. A triplet or
// a quick run has a beam of its own.
export function beams(voice, span = 1) {
  const groups = [], eighth = p => p?.midis.length && !p.run && Math.abs(p.dur - 0.5) < EPS, within = p => Math.floor(p.beat / span + EPS);
  for (let i = 0; i < voice.length;) {
    const a = voice[i], joins = p => (a.run ? p.run === a.run : eighth(p) && within(p) === within(a));
    let end = i + 1;
    if (a.run || eighth(a)) while (end < voice.length && joins(voice[end])) end++;
    if (end - i > 1) groups.push(Array.from({ length: end - i }, (_, k) => i + k));
    i = end;
  }
  return groups;
}

// Bars per page, two systems to a page, with every page break on a phrase end; a turn shows two new pages.
export function systemsOf(n) { return n <= 3 ? [n] : [Math.floor(n / 2), Math.ceil(n / 2)]; }

const cache = new Map();
export function score(id) {
  if (cache.has(id)) return cache.get(id);
  const s = SONGS.find(x => x.id === id);
  if (!s) return null;
  const { pages, starts, ...rest } = s.parts ? writtenOut(s) : asPlayed(s), spreads = [];
  for (let i = 0; i < pages.length; i += 2) spreads.push({ left: i, right: i + 1 < pages.length ? i + 1 : null, from: pages[i].from });
  const out = { id, title: s.title, by: s.by, year: s.year || 0, arranged: s.arranged || '', credit: creditOf(s), marking: s.marking || '', meter: s.meter || null, ...rest, starts, pages, spreads,
    // When the turn into each set of pages starts, in seconds into the song (none for the first).
    turns: spreads.map(sp => (sp.from ? starts[sp.from] - TURN : -Infinity)) };
  cache.set(id, out);
  return out;
}

// A song written out: its parts in bars, on the pages it says.
function writtenOut(s) {
  const bpb = s.beatsPerBar, starts = barStarts(s);
  const mean = list => { const all = list.flatMap(p => p.midis); return all.reduce((a, b) => a + b, 0) / Math.max(1, all.length); };
  const parts = Object.entries(s.parts).map(([name, str]) => {
    const bars = measures(str, bpb), all = bars.flat();
    // A note tied over, in its bar or from the bar before, carries its sign with it.
    all.forEach((p, i) => { if (all[i - 1]?.tie) p.held = true; });
    return { name, bars, mean: mean(all) };
  });
  const nBars = Math.max(...parts.map(p => p.bars.length));
  // The tune and what goes on around it on the upper staff, the rest below, the higher voice first (its stems go up). A
  // voice with nothing written in a bar is left out of it.
  const upper = parts.filter(p => p.name === 'lead' || p.name === 'fill'), lower = parts.filter(p => !upper.includes(p)).sort((a, b) => b.mean - a.mean);
  const voices = (list, i) => list.map(p => p.bars[i] || []).filter(v => !v.length || v.some(p => !p.silent));
  const bars = Array.from({ length: nBars }, (_, i) => ({ treble: voices(upper, i).sort((a, b) => mean(b) - mean(a)), bass: voices(lower, i) }));
  const pages = [];
  let at = 0;
  for (const n of s.pages) { pages.push({ from: at, to: at + n, systems: systemsOf(n) }); at += n; }
  if (at !== nBars) throw new Error(`${s.id}: pages hold ${at} bars, the song has ${nBars}`);
  return { bpb, starts, sharps: s.sharps || 0, beam: s.beam || 1, gap: s.gap || 6, high: s.high || [], bars, pages };
}

// A song that is only played, on pages of its own: every note at the moment it is struck in its bar, on the staff it falls
// on, those struck together on one stem. A strike takes the room its heads and signs need and more the longer it is till
// the next one; a line holds as many bars as that leaves room for.
const TOGETHER = 0.058, LINE = 32, BARS = 4;  // seconds; the room on one line of the page, about a head each; bars on it at most
const strikes = notes => {
  const out = [];
  for (const n of notes) { const c = out.at(-1); if (c && n.t - c.last < TOGETHER) { c.notes.push(n); c.last = n.t; } else out.push({ t: n.t, last: n.t, notes: [n] }); }
  for (const c of out) c.notes.sort((a, b) => a.midi - b.midi);
  return out;
};
function asPlayed(s) {
  const notes = buildSong(s.id).notes, end = notes.reduce((a, n) => Math.max(a, n.t + n.hold), 0);
  let starts = barStarts(s).filter(t => t < end - EPS);
  // Nobody said where its bars are: a line every few seconds, with no bar lines.
  const open = starts.length < 2;
  if (open) starts = Array.from({ length: Math.ceil(end / 3) }, (_, i) => i * 3);
  // What comes before the first bar stands in a short one of its own.
  const lead = notes[0].t < starts[0] - 0.05 ? 1 : 0;
  if (lead) starts = [notes[0].t, ...starts];
  const long = starts.slice(1).map((t, i) => t - starts[i]);
  starts.push(Math.max(end, starts.at(-1) + Math.max(...long.slice(-4))));
  const signs = i => (s.keys || []).filter(([b]) => b + lead <= i || !b).at(-1)?.[1] || 0;
  const bars = starts.slice(0, -1).map((from, i) => {
    const to = starts[i + 1], sharps = signs(i), key = new Map(), sign = sharps < 0 ? 'b' : '#', bar = { sharps };
    for (const l of keyLetters(sharps)) key.set(l, sign);
    // A note struck a hair early for the bar it opens belongs to that bar.
    const mine = notes.filter(n => (n.t >= from - 0.03 || !i) && (n.t < to - 0.03 || i === starts.length - 2)), now = new Map();
    for (const staff of ['treble', 'bass']) bar[staff] = strikes(mine.filter(n => n.midi >= 60 === (staff === 'treble'))).map(c => ({ t: c.t, notes: c.notes.map(n => {
      const w = spelled(n.midi, sharps, s.flat), was = now.has(w.step) ? now.get(w.step) : key.get(w.step % 7) || '';
      now.set(w.step, w.sign);
      return { ...n, step: w.step, mark: was === w.sign ? '' : w.sign || 'n' };
    }) }));
    // Where in the bar each moment stands: [time, place], place counted in heads.
    const all = strikes(mine), signed = new Set(['treble', 'bass'].flatMap(k => bar[k].flatMap(c => c.notes.filter(n => n.mark).map(n => n.t))));
    let x = 0; bar.marks = [[from, 0]];
    all.forEach((c, k) => {
      if (c.notes.some(n => signed.has(n.t))) x += k ? 0.7 : 0.4;
      if (c.t > bar.marks.at(-1)[0]) bar.marks.push([c.t, x]); else bar.marks = [[c.t, x]];
      x += 0.95 + 0.55 * Math.min(2.5, (((all[k + 1]?.t ?? to) - c.t) / (to - from)) * all.length);
    });
    bar.marks.push([Math.max(to, bar.marks.at(-1)[0] + 1e-3), x]); bar.many = Math.max(i < lead ? 2.5 : 4, x);
    return bar;
  });
  const lines = [];
  bars.forEach((b, i) => { const l = lines.at(-1); if (l && l.count < BARS && l.many + b.many <= LINE && b.sharps === bars[i - 1].sharps) { l.count++; l.many += b.many; } else lines.push({ from: i, count: 1, many: b.many }); });
  const pages = [];
  for (let i = 0; i < lines.length; i += 2) { const two = lines.slice(i, i + 2); pages.push({ from: two[0].from, to: two[0].from + two.reduce((a, l) => a + l.count, 0), systems: two.map(l => l.count) }); }
  return { played: true, open, lead, gap: 6, starts, bars, pages };
}

// Where in its bar (0 to 1) a moment of a played song stands.
export function placeIn(bar, t) {
  const m = bar.marks, end = m.at(-1)[1] || 1;
  for (let i = 1; i < m.length; i++) if (t < m[i][0]) return Math.max(0, m[i - 1][1] + ((t - m[i - 1][0]) / (m[i][0] - m[i - 1][0])) * (m[i][1] - m[i - 1][1])) / end;
  return 1;
}

// Which pages should be open at `t` seconds into the song, counting a turn as begun.
export function spreadAt(sc, t) {
  let i = 0;
  while (i + 1 < sc.spreads.length && t >= sc.turns[i + 1]) i++;
  return i;
}
// Which pages hold bar `bar`: a lesson turns the page when you reach the first note on the next ones.
export function spreadOfBar(sc, bar) {
  let i = 0;
  while (i + 1 < sc.spreads.length && bar >= sc.spreads[i + 1].from) i++;
  return i;
}
export function barAt(sc, t) {
  let i = 0;
  while (i + 1 < sc.bars.length && t >= sc.starts[i + 1] - EPS) i++;
  return i;
}

// The music desk leans back (blender/zones/piano.py: 12 degrees, its centre 1.5 cm behind and 2 cm below the sheet's,
// 2 cm thick), but the sheet was modelled upright in front of it, so the desk hid its lower half. This lays the sheet
// along the desk's face, as close as it can be while it stays `clear` metres in front of both the desk and the piano's
// body (whose front face is 5 mm behind the sheet's modelled centre, its top 2 cm above): the tilt about the x axis and
// how far the centre moves (Blender axes).
export const DESK = { tilt: -12, at: [0, 0.015, -0.02], thick: 0.02, body: [0.005, 0.02] };
export function onDesk(clear = 0.002) {
  const t = (DESK.tilt * Math.PI) / 180, n = [0, -Math.cos(t), -Math.sin(t)], up = [0, -Math.sin(t), Math.cos(t)];
  const face = DESK.at.map((v, i) => v + n[i] * DESK.thick / 2);
  // How far the modelled centre already is in front of the desk's face.
  const d = -face.reduce((s, v, i) => s + v * n[i], 0);
  // Where the sheet crosses the top of the body it must still be in front of the body's face: e = gap - d.
  const [by, bz] = DESK.body, k = n[1] - (up[1] * n[2]) / up[2];
  const e = Math.max(clear - d, (by - clear - (up[1] * bz) / up[2]) / k);
  return { tilt: t, move: n.map(v => v * e), gap: d + e };
}
