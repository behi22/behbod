// A piano song as the piano's screens need it, however it is written down (songs.js): every note with its hand, whether
// it is the tune, how long its key is held (`hold`) and how long it sounds (`dur`), and when the pedal is down.
import { SONGS, buildSong, barStarts, parsePart, creditOf } from './songs.js';

const RIGHT = new Set(['lead', 'fill']);
const SOUNDS = 12;                          // no note rings longer than this under the pedal, in seconds

// How long a key held for `hold` seconds sounds: till the pedal comes up, if it is down when the key is let go.
export function sounding(t, hold, pedal) {
  const end = t + hold, p = pedal.find(([a, b]) => end >= a && end < b);
  return Math.min(SOUNDS, (p ? p[1] : end) - t);
}

// The written notes of a take, each where it falls in the playing.
function written(s, bars) {
  const out = [];
  for (const [part, str] of Object.entries(s.parts)) for (const e of parsePart(str).events) {
    const at = e.at / s.beatsPerBar, i = Math.floor(at + 1e-9), long = bars[i + 1] - bars[i];
    for (const midi of e.midis) out.push({ t: bars[i] + (at - i) * long, hold: (e.dur / s.beatsPerBar) * long, midi, hand: RIGHT.has(part) ? 'R' : 'L', lead: part === 'lead' && midi === e.midis.at(-1), long });
  }
  return out.sort((a, b) => a.t - b.t);
}

// A take has no hands and rings to the pedal: each of its notes is found on the page, the nearest of the same key first.
// One that is not written there goes to the hand that plays nearest to it.
function fromPage(notes, s, bars) {
  const page = written(s, bars), pairs = [];
  notes.forEach((n, i) => page.forEach((w, k) => { const d = Math.abs(w.t - n.t); if (w.midi === n.midi && d < 0.5 * w.long) pairs.push([d, i, k]); }));
  const got = new Map(), used = new Set();
  for (const [, i, k] of pairs.sort((a, b) => a[0] - b[0])) if (!got.has(i) && !used.has(k)) { got.set(i, page[k]); used.add(k); }
  const known = notes.map((n, i) => got.get(i)?.hand);
  return notes.map((n, i) => {
    const w = got.get(i);
    if (w) return { ...n, hand: w.hand, lead: w.lead, hold: Math.min(n.dur, Math.max(0.12, w.hold)) };
    let best = null;
    notes.forEach((o, k) => { if (known[k] && Math.abs(o.t - n.t) < 2) { const d = Math.abs(o.midi - n.midi) + 6 * Math.abs(o.t - n.t); if (!best || d < best[0]) best = [d, known[k]]; } });
    return { ...n, hand: best?.[1] || (n.midi < 60 ? 'L' : 'R'), lead: false, hold: Math.min(n.dur, 0.5) };
  });
}

// Where the pedal comes up in playing that rings: three notes or more stop at one moment, keys let go before then among them.
function pedalOf(notes) {
  const ends = notes.map(n => ({ at: n.t + n.dur, rings: n.dur - n.hold > 0.08 })).sort((a, b) => a.at - b.at), out = [];
  let down = 0;
  for (let i = 0, j; i < ends.length; i = j) {
    for (j = i + 1; j < ends.length && ends[j].at - ends[i].at < 0.06;) j++;
    const here = ends.slice(i, j);
    if (here.length >= 3 && here.some(e => e.rings)) { if (here[0].at - down > 0.1) out.push([down, here[0].at]); down = here[0].at + 0.08; }
  }
  return out;
}

// The tune, where nobody wrote down which it is: the right hand's top note each time it strikes.
function topNotes(notes) {
  const near = (i, d) => { for (let k = i + d; notes[k] && Math.abs(notes[k].t - notes[i].t) < 0.05; k += d) if (notes[k].hand === 'R' && notes[k].midi > notes[i].midi) return true; return false; };
  notes.forEach((n, i) => { n.lead = n.hand === 'R' && !near(i, -1) && !near(i, 1); });
}

// BH-22 plays the tune along, an octave up, where the song says he does; never a key that sounds already.
function joined(notes, { bars: from, vel, above }, bars) {
  const at = b => { const i = Math.min(Math.floor(b), bars.length - 2); return bars[i] + (b - i) * (bars[i + 1] - bars[i]); };
  return notes.filter(n => n.lead && n.midi >= above && n.midi <= 96 && from.some(([a, b]) => n.t >= at(a) && n.t < at(b)))
    .map(n => ({ ...n, midi: n.midi + 12, vel, lead: false, who: 'bh22' }))
    .filter(n => !notes.some(o => o.midi === n.midi && o.t < n.t + n.hold && o.t + o.dur > n.t));
}

const kept = new Map(), inOrder = (a, b) => a.t - b.t || a.midi - b.midi, pairs = v => Array.from({ length: v.length / 2 }, (_, i) => [v[2 * i] / 1e4, v[2 * i + 1] / 1e4]);
// `song`: the id of one of the songs, or a song's own data (what you recorded): `notes`, [start, how long the key is held,
// key, strength, hand] each, and `pedal`, [down, up] each, in seconds.
export function songData(song, duet = false) {
  const s = typeof song === 'string' ? SONGS.find(x => x.id === song) : song;
  if (!s) return null;
  const key = `${s.id}${duet && s.duet ? ' duet' : ''}`, was = kept.get(key);
  if (was?.from === s) return was;
  let notes, pedal, bars;
  if (s.notes) {
    pedal = s.pedal || [];
    notes = s.notes.map(([t, hold, midi, vel, hand]) => ({ t, hold, midi, vel, hand, dur: sounding(t, hold, pedal) })).sort(inOrder);
    bars = s.bars || [0, Math.max(0, ...notes.map(n => n.t + n.dur))];
  } else {
    notes = buildSong(s.id).notes; bars = barStarts(s);
    if (s.take) { notes = fromPage(notes, s, bars); pedal = pedalOf(notes); } else pedal = pairs(s.pedal);
  }
  if (!s.take) topNotes(notes);
  for (const n of notes) n.who = 'piano';
  if (duet && s.duet) notes = [...notes, ...joined(notes, s.duet, bars)].sort(inOrder);
  const keys = notes.map(n => n.midi);
  const out = { from: s, id: s.id, title: s.title, by: s.by || '', credit: creditOf(s),
    duet: !!s.duet, notes, pedal, bars, low: Math.min(...keys), high: Math.max(...keys), duration: Math.max(...notes.map(n => n.t + n.dur)) };
  kept.set(key, out);
  return out;
}

// The notes sounding at a moment, found quickly however long the song is: they are kept by the half second.
export function finder(notes, len = n => n.hold) {
  const slots = [];
  notes.forEach((n, i) => { for (let k = Math.max(0, Math.floor(n.t * 2)); k <= Math.floor((n.t + len(n)) * 2); k++) (slots[k] ||= []).push(i); });
  return { at: t => (slots[Math.floor(t * 2)] || []).filter(i => notes[i].t <= t && t < notes[i].t + len(notes[i])),
    // The first note at or after `t`.
    from(t) { let a = 0, b = notes.length; while (a < b) { const m = (a + b) >> 1; if (notes[m].t < t) a = m + 1; else b = m; } return a; } };
}
