import { noteToMidi } from './notes.js';
import { GOLDEN_DREAMS } from './goldendreams.js';

const alt = (n, a, b) => Array.from({ length: n }, (_, i) => (i % 2 ? b : a));
const bars = (...xs) => xs.flat().join(' | ');

const GYM_PHRASE = ['r:1 F#5:1 A5:1', 'G5:1 F#5:1 C#5:1', 'B4:1 C#5:1 D5:1', 'A4:3', 'F#4:12'];

const FE_A = ['E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5', 'A4:1 r:.5 C4:.5 E4:.5 A4:.5', 'B4:1 r:.5 E4:.5 G#4:.5 B4:.5', 'C5:1 r:.5 E4:.5 E5:.5 D#5:.5',
  'E5:.5 D#5:.5 E5:.5 B4:.5 D5:.5 C5:.5', 'A4:1 r:.5 C4:.5 E4:.5 A4:.5', 'B4:1 r:.5 E4:.5 C5:.5 B4:.5'];
const FE_B = ['E5:1.5 G4:.5 F5:.5 E5:.5', 'D5:1.5 F4:.5 E5:.5 D5:.5', 'C5:1.5 E4:.5 D5:.5 C5:.5', 'B4:1 r:.5 E4:.5 E5:.5 D#5:.5'];
const LA = 'A2:.5 E3:.5 A3:.5 r:1.5', LE = 'E2:.5 E3:.5 G#3:.5 r:1.5';
const FE_LA = ['r:3', LA, LE, LA, 'r:3', LA, LE];
const FE_LB = ['C3:.5 G3:.5 C4:.5 r:1.5', 'G2:.5 G3:.5 B3:.5 r:1.5', LA, LE];

const ODE_1 = ['E5:1 E5:1 F5:1 G5:1', 'G5:1 F5:1 E5:1 D5:1', 'C5:1 C5:1 D5:1 E5:1'];
const ODE_L1 = ['C3+G3:4', 'G2+D3:4', 'C3+G3:4'];

// `parts` is the written music: the tune (`lead`), what goes on around it on the same staff (`fill`) and the left hand
// (any other name). A song has a tempo (`bpm`) and is played from its parts, or a `take`: every note with its own time and strength.
// For the sheet music on the piano: `pages`, the bars on each page, every break on a phrase end; `sharps`, the key
// signature; `heading`, `native` and `marking`, the title, the title in its own language and the tempo word as printed;
// `beam`, the beats one beam may join (1 if not given); `gap`, the staff spaces between the two staves (6 if not given);
// `high`, the bars [from, to) written an octave down under an 8va.
export const SONGS = [
  {
    id: 'gymnopedie', title: 'Gymnopedie No. 1', composer: 'Erik Satie, 1888', bpm: 72, beatsPerBar: 3, pedal: true, sharps: 2, pages: [4, 4, 4, 4, 5],
    heading: 'Gymnopédie No. 1', marking: 'Lent et douloureux',
    parts: {
      lead: bars('r:3', 'r:3', 'r:3', 'r:3', GYM_PHRASE, GYM_PHRASE, 'r:3'),
      bass: bars(alt(20, 'G2:3', 'D2:3'), 'G2:3'),
      chords: bars(alt(20, 'r:1 B3+D4+F#4:2', 'r:1 A3+C#4+F#4:2'), 'r:1 B3+D4+F#4:2'),
    },
    vel: { lead: 0.56, bass: 0.44, chords: 0.3 },
    duet: { part: 'lead', fromBar: 12, transpose: 12, vel: 0.42 },
  },
  {
    id: 'fur-elise', title: 'Fur Elise', composer: 'Ludwig van Beethoven, 1810', bpm: 132, beatsPerBar: 3, pedal: true, pages: [5, 4, 4, 4, 4, 4, 4],
    heading: 'Für Elise', marking: 'Poco moto',
    parts: {
      lead: bars('r:2 E5:.5 D#5:.5', FE_A, 'A4:1 r:1 E5:.5 D#5:.5', FE_A, 'A4:1 r:.5 B4:.5 C5:.5 D5:.5', FE_B, FE_A, 'A4:3'),
      left: bars('r:3', FE_LA, LA, FE_LA, LA, FE_LB, FE_LA, 'A2:.5 E3:.5 A3:2'),
    },
    vel: { lead: 0.55, left: 0.4 },
    duet: { part: 'lead', fromBar: 17, transpose: 12, vel: 0.36, minMidi: 69 },
  },
  {
    id: 'ode-to-joy', title: 'Ode to Joy', composer: 'Ludwig van Beethoven, 1824', bpm: 108, beatsPerBar: 4, pedal: false, pages: [4, 4, 4, 4], marking: 'Allegro assai',
    parts: {
      lead: bars(ODE_1, 'E5:1.5 D5:.5 D5:2', ODE_1, 'D5:1.5 C5:.5 C5:2',
        'D5:1 D5:1 E5:1 C5:1', 'D5:1 E5:.5 F5:.5 E5:1 C5:1', 'D5:1 E5:.5 F5:.5 E5:1 D5:1', 'C5:1 D5:1 G4:2',
        ODE_1, 'D5:1.5 C5:.5 C5:2'),
      left: bars(ODE_L1, 'G2+D3:4', ODE_L1, 'G2+D3:2 C3+G3:2',
        'G2+D3:2 C3+G3:2', 'G2+D3:2 C3+G3:2', 'G2+D3:2 C3+G3:2', 'C3+G3:2 G2+D3:2',
        ODE_L1, 'G2+D3:2 C3+G3:2'),
    },
    vel: { lead: 0.58, left: 0.38 },
    duet: { part: 'lead', fromBar: 8, transpose: 12, vel: 0.4 },
  },
  {
    id: 'golden-dreams', title: 'Golden Dreams', composer: 'Javad Maroufi, arranged by Behbod', beatsPerBar: 3, sharps: 1,
    pages: [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 4, 4, 5, 4, 4, 5, 4, 4, 4, 3, 5],
    native: 'خواب\u200cهای طلایی', marking: 'Freely, then flowing', beam: 3, gap: 8.5, high: [[4, 8], [9, 11], [108, 111]],
    ...GOLDEN_DREAMS,
  },
];

// Tokens are NOTE:beats, NOTE+NOTE:beats for a chord (with a ~ after it, rolled), NOTE/NOTE/NOTE:beats for a triplet,
// NOTE>NOTE:beats for a quick run spread over those beats, r:beats for a rest, s:beats for a silence that is not
// written; '|' marks a bar line and must land on one. Out come the events in order and where the bar lines are.
export function parsePart(str) {
  const events = [], marks = [];
  let at = 0;
  for (const tok of str.trim().split(/\s+/)) {
    if (tok === '|') { marks.push(at); continue; }
    const m = /^([^:]+):([\d.]+)(~?)$/.exec(tok);
    if (!m) throw new Error(`bad token "${tok}"`);
    const dur = +m[2];
    if (!(dur > 0)) throw new Error(`bad length "${tok}"`);
    const quick = m[1].split(/[/>]/), n = quick.length;
    if (n > 1) {
      const run = { triplet: m[1].includes('/') };
      quick.forEach((note, i) => events.push({ at: at + (i * dur) / n, dur: dur / n, midis: [noteToMidi(note)], run }));
    } else {
      const e = { at, dur, midis: m[1] === 'r' || m[1] === 's' ? [] : m[1].split('+').map(noteToMidi).sort((a, b) => a - b) };
      if (m[1] === 's') e.silent = true;
      if (m[3]) e.roll = true;
      events.push(e);
    }
    at += dur;
  }
  return { events, marks, length: at };
}

// When each bar starts, in seconds, and after the last one when it ends: steady at a song's tempo, as played in a take.
export function barStarts(s) {
  if (s.take) return s.take.map(([at]) => at / 1e4);
  const bar = (s.beatsPerBar * 60) / s.bpm;
  return Array.from({ length: Math.round(parsePart(s.parts.lead).length / s.beatsPerBar) + 1 }, (_, i) => i * bar);
}

// The tune, to learn: its notes in order (the top one where it is a chord) and when each comes in the song.
export function tuneOf(id) {
  const s = SONGS.find(x => x.id === id);
  if (!s) return [];
  const starts = barStarts(s);
  return parsePart(s.parts.lead).events.filter(e => e.midis.length).map(e => {
    const at = e.at / s.beatsPerBar, bar = Math.floor(at + 1e-9);
    return { t: starts[bar] + (at - bar) * (starts[bar + 1] - starts[bar]), midi: e.midis.at(-1) };
  });
}

// A take is a row for each bar: when it starts, then four numbers a note (goldendreams.js says which).
function played(take) {
  return take.flatMap(([, ...v]) => Array.from({ length: v.length / 4 }, (_, i) => {
    const [t, dur, midi, vel] = v.slice(i * 4, i * 4 + 4);
    return { t: t / 1e4, midi, dur: dur / 1e4, vel: vel / 1e3, part: 'take', who: 'piano' };
  })).sort((a, b) => a.t - b.t || a.midi - b.midi);
}

export function buildSong(id, { duet = false } = {}) {
  const s = SONGS.find(x => x.id === id);
  if (!s) return null;
  if (s.take) {
    const notes = played(s.take);
    return { id: s.id, title: s.title, composer: s.composer, duration: Math.max(...notes.map(n => n.t + n.dur)), notes };
  }
  const beatDur = 60 / s.bpm, bpb = s.beatsPerBar, out = [];
  let length = 0;
  for (const [part, str] of Object.entries(s.parts)) {
    const p = parsePart(str);
    length = Math.max(length, p.length);
    for (const e of p.events) {
      const barEnd = (Math.floor(e.at / bpb + 1e-9) + 1) * bpb;
      const dur = s.pedal ? Math.max(e.dur, barEnd - e.at) : e.dur * 0.92;
      const vel = Math.min(1, s.vel[part] + (Math.abs(e.at % bpb) < 1e-9 ? 0.06 : 0)), D = s.duet;
      for (const midi of e.midis) {
        out.push({ t: e.at * beatDur, midi, dur: dur * beatDur, vel, part, who: 'piano' });
        if (duet && D.part === part && e.at >= D.fromBar * bpb && midi >= (D.minMidi || 0) && midi + D.transpose <= 108) {
          out.push({ t: e.at * beatDur, midi: midi + D.transpose, dur: dur * beatDur, vel: D.vel, part: 'duet', who: 'bh22' });
        }
      }
    }
  }
  out.sort((a, b) => a.t - b.t || a.midi - b.midi);
  const duration = Math.max(length * beatDur, ...out.map(n => n.t + n.dur));
  return { id: s.id, title: s.title, composer: s.composer, bpm: s.bpm, beatsPerBar: bpb, beatDur, duration, notes: out };
}
