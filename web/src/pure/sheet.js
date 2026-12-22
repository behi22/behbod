// The sheet music on the piano's desk: each song written out in bars, laid out on pages two at a time (an open book),
// and when each page turn starts, in seconds into the song. Pure, so the layout and the timing can be checked.
import { SONGS, parsePart, barStarts } from '../audio/pure/songs.js';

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
// The letters a key signature sharpens, in the order they are written: F C G D A E B.
const ORDER = [3, 0, 4, 1, 5, 2, 6];
export const keyLetters = sharps => ORDER.slice(0, sharps);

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
  if (at !== nBars) throw new Error(`${id}: pages hold ${at} bars, the song has ${nBars}`);
  const spreads = [];
  for (let i = 0; i < pages.length; i += 2) spreads.push({ left: i, right: i + 1 < pages.length ? i + 1 : null, from: pages[i].from });
  const out = { id, title: s.title, heading: s.heading || s.title, native: s.native || '', composer: s.composer, marking: s.marking || '', bpb, starts,
    sharps: s.sharps || 0, beam: s.beam || 1, gap: s.gap || 6, high: s.high || [], bars, pages, spreads,
    // When the turn into each set of pages starts, in seconds into the song (none for the first).
    turns: spreads.map(sp => (sp.from ? starts[sp.from] - TURN : -Infinity)) };
  cache.set(id, out);
  return out;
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
