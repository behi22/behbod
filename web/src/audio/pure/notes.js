export const midiToFreq = m => 440 * Math.pow(2, (m - 69) / 12);

const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function noteToMidi(name) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note "${name}"`);
  return 12 * (+m[3] + 1) + LETTER[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

export const MODES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  majorPent: [0, 2, 4, 7, 9],
  minorPent: [0, 3, 5, 7, 10],
  // Shur: the second degree is koron (about a quarter tone flat), the colour that makes the mode.
  shur: [0, 1.5, 3, 5, 7, 8, 10],
};

export function degree(tonic, mode, d) {
  const n = mode.length, o = Math.floor(d / n), i = ((d % n) + n) % n;
  return tonic + 12 * o + mode[i];
}

export function inMode(midi, tonic, mode) {
  const pc = (((midi - tonic) % 12) + 12) % 12;
  return mode.some(x => Math.abs(x - pc) < 1e-6);
}

export const CHORDS = {
  maj: [0, 4, 7], min: [0, 3, 7],
  maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], dom7: [0, 4, 7, 10],
  maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14], dom9: [0, 4, 7, 10, 14],
};

export function voiceChord(root, intervals, center) {
  return intervals.map(iv => {
    let n = root + iv;
    while (n < center - 6) n += 12;
    while (n >= center + 6) n -= 12;
    return n;
  }).sort((a, b) => a - b);
}

// The letters that play: one row for one hand, or two, the lower for the left hand and the upper for the right, each with
// an octave of its own. Every row runs from a C to the E over the next one.
const HAND = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP', 'Semicolon'];
const LEFT = ['KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM', 'Comma', 'KeyL', 'Period', 'Semicolon', 'Slash'];
const RIGHT = ['KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI', 'Digit9', 'KeyO', 'Digit0', 'KeyP'];
export const ROW = HAND.length;
const SIGNS = { Semicolon: ';', Comma: ',', Period: '.', Slash: '/' };
// What stands on a key of an English keyboard; others are asked for theirs (keysigns.js).
export const sign = code => SIGNS[code] || code.replace(/^(Key|Digit)/, '');
export const LETTER_KEYS = [...new Set([...HAND, ...LEFT, ...RIGHT])];
const LOW = 21, HIGH = 108;
// How far a row moves, in octaves: its C from under the lowest key to the last C but one, so most of its letters always play.
const DOWN = -4, UP = 3;

// The octave one row of letters takes to reach the most of these keys: the one it is in, if that does as well.
export function octaveFor(midis, octave) {
  const reach = o => midis.filter(m => m >= 60 + 12 * o && m < 60 + 12 * o + ROW).length;
  let best = octave;
  for (let o = DOWN; o <= UP; o++) if (reach(o) > reach(best) || (reach(o) === reach(best) && Math.abs(o - octave) < Math.abs(best - octave))) best = o;
  return best;
}

// Pass the KeyboardEvent itself on keydown and keyup: a key releases the note it started even after an octave shift.
export function makeKeyMap(base = 60) {
  // Each row's octave: the one row's, then the two rows'.
  let rows = 1, one = 0, two = [-1, 0];
  const held = new Map(), clamp = o => Math.max(DOWN, Math.min(UP, Math.round(+o) || 0));
  const place = code => {
    if (rows === 1) { const i = HAND.indexOf(code); return i < 0 ? null : base + 12 * one + i; }
    const r = RIGHT.indexOf(code), l = LEFT.indexOf(code);
    return r >= 0 ? base + 12 * two[1] + r : l >= 0 ? base + 12 * two[0] + l : null;
  };
  // `row`: only the left hand's (0) or the right hand's (1) of the two, which stop where they meet; moved together they keep their places beside each other.
  const shift = (d, row = null) => { if (rows === 1) { one = clamp(one + d); return; } if (row === null) { const by = d < 0 ? Math.max(d, DOWN - Math.min(...two)) : Math.min(d, UP - Math.max(...two)); two = two.map(o => o + by); return; } const to = two.map((o, i) => (row === i ? clamp(o + d) : o)); if (to[0] < to[1] || to[1] - to[0] >= two[1] - two[0]) two = to; };
  return {
    get octave() { return rows === 1 ? one : two[1]; },
    get octaves() { return rows === 1 ? [one] : [...two]; },
    setOctave(o) { if (rows === 1) one = clamp(o); else shift(clamp(o) - two[1]); },
    // The two rows apart: the left hand's octave and the right hand's.
    setOctaves(l, r) { two = [clamp(l), clamp(r)]; },
    get rows() { return rows; },
    setRows(n) { rows = n === 2 ? 2 : 1; },
    shift,
    // What each letter plays now: each key with its letter as `say` has it and its row (0 left, 1 right), the right hand's where both reach a key.
    letters(say = sign) { const out = new Map(); for (const code of rows === 1 ? HAND : [...RIGHT, ...LEFT]) { const m = place(code); if (m >= LOW && m <= HIGH && !out.has(m)) out.set(m, { code, letter: say(code), row: rows === 1 || RIGHT.includes(code) ? 1 : 0 }); } return out; },
    // A letter of the rows as they lie now, also past the last key, where it plays nothing.
    holds: code => place(code) !== null,
    keyToMidi(code, type = 'keydown', repeat = false) {
      if (code && typeof code === 'object') { type = code.type || type; repeat = !!code.repeat; code = code.code; }
      const up = type === 'keyup';
      if (rows === 1 && (code === 'KeyZ' || code === 'KeyX')) {
        if (!up && !repeat) shift(code === 'KeyZ' ? -1 : 1);
        return null;
      }
      if (up) {
        const m = held.get(code);
        held.delete(code);
        return m ?? null;
      }
      if (held.has(code)) return held.get(code);
      const m = place(code);
      if (m === null || m < LOW || m > HIGH) return null;
      held.set(code, m);
      return m;
    },
  };
}
