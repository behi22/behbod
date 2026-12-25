import { noteToMidi } from './notes.js';
import { GOLDEN_DREAMS } from './goldendreams.js';
import { BOOKS } from './books.js';
import { clairDeLune } from './played/clair-de-lune.js';
import { furElise } from './played/fur-elise.js';
import { idea10 } from './played/idea10.js';
import { idea22 } from './played/idea22.js';
import { idea1 } from './played/idea1.js';
import { mind } from './played/mind.js';
import { careless } from './played/careless.js';
import { hotline } from './played/hotline.js';
import { witcher } from './played/witcher.js';
import { wheresmylove } from './played/wheresmylove.js';
import { beanie } from './played/beanie.js';
import { daylight } from './played/daylight.js';
import { experience } from './played/experience.js';
import { rainOnTheBay } from './played/rain-on-the-bay.js';
import { northShoreLights } from './played/north-shore-lights.js';
import { winterWaltz } from './played/winter-waltz.js';

// The songs that play. Golden Dreams is written out: `parts` is the written music, the tune (`lead`), what goes on around it
// on the same staff (`fill`) and the left hand (any other name), and `take` the playing, every note with its own time and
// strength. The others are the playing alone, in played/, each file as convert.py wrote it.
// For its pages, a song written out has `pages`, the bars on each, every break on a phrase end; `sharps`, the key signature;
// `beam`, the beats one beam may join (1 if not given); `gap`, the staff spaces between the two staves (6 if not given);
// `high`, the bars [from, to) written an octave down under an 8va. One played alone may have `keys`, the key signature from
// a bar on ([[bar, sharps, or flats below nothing]]), and `flat`, the keys of the octave written as flats all the same.
// Both: `marking`, the tempo word as printed, and `meter`. `duet`: between which bars BH-22 plays the tune along, an octave
// up, how loud, and from which key up.
const PLAYED = {
  'winter-waltz': { meter: [3, 4], keys: [[0, -2]], ...winterWaltz },
  'north-shore-lights': { meter: [7, 8], keys: [[0, 2]], ...northShoreLights },
  'rain-on-the-bay': { meter: [4, 4], keys: [[0, -1]], ...rainOnTheBay },
  experience: { meter: [4, 4], keys: [[0, 3]], ...experience },
  daylight: { meter: [4, 4], keys: [[0, -5]], ...daylight },
  beanie: { meter: [3, 4], keys: [[0, 4]], ...beanie },
  wheresmylove: { meter: [4, 4], keys: [[0, -5]], ...wheresmylove },
  witcher: { meter: [4, 4], keys: [[0, -5]], ...witcher },
  hotline: { meter: [4, 4], keys: [[0, 0]], ...hotline },
  careless: { meter: [4, 4], keys: [[0, -3]], ...careless },
  mind: { meter: [4, 4], keys: [[0, 4]], ...mind },
  idea1: { meter: [3, 4], keys: [[0, -3]], ...idea1 },
  idea22: { meter: [3, 4], keys: [[0, 5]], ...idea22 },
  idea10: { meter: [3, 4], keys: [[0, -2]], ...idea10 },
  'fur-elise': { meter: [3, 8], marking: 'Poco moto', flat: [10], duet: { bars: [[7.6, 16], [35.6, 44], [72.6, 80]], vel: 0.36, above: 69 }, ...furElise },
  'clair-de-lune': { meter: [9, 8], marking: 'Andante très expressif', keys: [[0, -5], [36, 4], [42, -5]], ...clairDeLune },
  'golden-dreams': {
    beatsPerBar: 3, sharps: 1, pages: [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 5, 4, 4, 5, 4, 4, 5, 4, 4, 4, 3, 5],
    marking: 'Freely, then flowing', beam: 3, gap: 8.5, high: [[4, 8], [9, 11], [108, 111]], ...GOLDEN_DREAMS,
  },
};
export const SONGS = BOOKS.filter(b => PLAYED[b.id]).map(b => ({ ...b, ...PLAYED[b.id] }));

// The books on the shelves: Behbod's favorites first, then all the others; `whole` for those that do not play yet too.
export function bookList(whole = false) {
  const on = BOOKS.map(b => ({ ...b, plays: !!PLAYED[b.id] })).filter(b => whole || b.plays);
  return [...on.filter(b => b.favorite), ...on.filter(b => !b.favorite)];
}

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

// Who made it, as it is printed: 'Javad Maroufi, arranged by Behbod', 'Ludwig van Beethoven, 1810'.
export const creditOf = s => [s.by, s.year, s.arranged && `arranged by ${s.arranged}`].filter(Boolean).join(', ');

// When each bar starts, in seconds, and after the last one when it ends.
export const barStarts = s => (s.take ? s.take.map(([at]) => at / 1e4) : s.right ? s.bars.map(t => t / 1e4) : s.bars);

// A take is a row for each bar: when it starts, then four numbers a note (goldendreams.js says which). A hand's row is its
// notes alone, five numbers each (played/).
const fours = take => take.flatMap(([, ...v]) => Array.from({ length: v.length / 4 }, (_, i) => {
  const [t, dur, midi, vel] = v.slice(i * 4, i * 4 + 4);
  return { t: t / 1e4, midi, dur: dur / 1e4, vel: vel / 1e3 };
}));
const fives = (v, hand) => Array.from({ length: v.length / 5 }, (_, i) => {
  const [t, hold, midi, vel, dur] = v.slice(i * 5, i * 5 + 5);
  return { t: t / 1e4, midi, dur: dur / 1e4, vel: vel / 1e3, hold: hold / 1e4, hand };
});

// Every note the piano plays, in order: { t, midi, dur, vel }, and with it its `hand` and how long its key is held where the
// song says so.
export function buildSong(id) {
  const s = SONGS.find(x => x.id === id);
  if (!s) return null;
  const notes = (s.take ? fours(s.take) : [...fives(s.right, 'R'), ...fives(s.left, 'L')]).sort((a, b) => a.t - b.t || a.midi - b.midi);
  return { id, title: s.title, duration: Math.max(...notes.map(n => n.t + n.dur)), notes };
}
