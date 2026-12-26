// No browser APIs, so the unit tests can run it. Blender axes (x east, y north, z up), metres.
import { EVENTS, vanTime } from './calendar.js';

// Each place is checked against the house's colliders and wall pieces in test/unit/persia.test.mjs.
export const PLACES = {
  simorgh: { center: [0.0, 7.06, 4.8], r: 1.247 },
  miniature: { center: [5.1, 0.0, 4.55], w: 1.066, h: 1.141, lamp: 0.705 },
  table: { center: [4.5, 10.5, -0.03], size: [0.6, 1.1] },
};

// The stretch of wall round the sun that takes the glow of the strip behind it (blender/build_persia.py), along the wall
// and up it.
export const ROUND_SUN = { u: [2.6, 9.15], z: [1.95, 6.16] };

// `mark`: where the prompt's ring sits, on the piece itself (pure/tips.js).
export const SPOTS = [
  { id: 'simorgh', label: 'Look up at the Simorgh', at: [0.85, 4.15, 3.0], r: 0.6, mark: { x: 0.1, y: 6.05, z: -7.06 } },
  { id: 'miniature', label: 'Look at the painting', at: [5.1, 1.3, 3.0], r: 1, mark: { x: 5.1, y: 5.26, z: -0.1 } },
];
// The pieces on the library's shelves, west to east, and what the prompt says; where each stands is in the world file.
export const LIBRARY = {
  ewer: 'Look at the ewer', bulls: 'Look at the two bulls', bowl: 'Look at the brass bowl', astrolabe: 'Look at the astrolabe',
  folio: 'Look at the open book', cylinder: 'Look at the Cyrus Cylinder',
};
// Beside the goal and the last wall I stand to the west of the piece to look at it.
export const SIDE = { folio: -1, cylinder: -1 };
// At either end of the wall I stand a little in from the corner.
const ENDS = [5.42, 10.76];
const onShelf = ([id, { min, max }]) => {
  const x = (min[0] + max[0]) / 2;
  return { id, label: LIBRARY[id], at: [Math.min(ENDS[1], Math.max(ENDS[0], x)), 0.95, 0], r: 0.5, mark: { x, y: (min[2] + max[2]) / 2, z: -max[1] } };
};

export const FEAST_SPOTS = {
  haftsin: { id: 'haftsin', label: 'Look at the haft-sin', at: [3.85, 10.5, -0.45], r: 0.5 },
  yalda: { id: 'yalda', label: 'Look at the Yalda table', at: [3.85, 10.5, -0.45], r: 0.5 },
};

// What each piece says when pressed.
export const SAYS = {
  simorgh: ['The Simorgh, the wise bird of the Shahnameh, who raised the baby Zal in her nest and gave him a feather to burn if he ever needed her. She is made of 2,660 glazed tiles, each cut to shape and set in mortar, the way the mosques of Isfahan are covered.'],
  cylinder: ['A replica of the Cyrus Cylinder: a clay cylinder from 539 BCE recording Cyrus the Great\'s taking of Babylon and the return of deported peoples to their homes, often described as an early charter of rights. The original is in the British Museum.'],
  bulls: ['The top of a column from the Apadana at Persepolis, the great hall begun by Darius the Great, made small: two bulls back to back, and between them the saddle that held the roof beams.'],
  folio: ['The Shahnameh, the Book of Kings, which Ferdowsi finished around the year 1010 after some thirty years of work. It lies open where Rostam ropes Rakhsh, the horse who carries him for the rest of his life.'],
  astrolabe: ['An astrolabe, a map of the sky you turn by hand to tell the time and find the way by the sun and the stars. In the tenth century al-Sufi, who worked in Isfahan, wrote a long treatise on all it can do.'],
  bowl: ['A brass bowl cut with fine lines by hand. Engraving metal, ghalamzani, is a craft Isfahan is still known for.'],
  ewer: ['A ewer in turquoise glaze, the blue that copper gives, in the manner of the potters of Kashan some eight hundred years ago.'],
  miniature: ['Rostam and the White Div, the last of the Seven Labours: in the dark of his cave Rostam has the giant down at last. Other divs peer over the rocks, the guide Olad waits by the tree, and Rostam\'s horse Rakhsh grazes at the edge of the page.'],
  haftsin: ['The haft-sin for Nowruz, the Persian new year at the spring equinox: seven things whose names begin with the letter sin (س). Sabzeh, sprouts; samanu, a wheat pudding; senjed, oleaster; sir, garlic; sib, apples; somagh, sumac; serkeh, vinegar. With a mirror, goldfish and candles.'],
  yalda: ['Shab-e Yalda, the longest night of the year: up late with family over pomegranates and watermelon, a book of Hafez opened at random for a fortune, waiting for the light to come back.'],
};

// How many metres one dot of a picture covers, `away` metres from the eye, in a picture `dots` high; `lens` is the camera's
// own number for how much it takes in (1 for a quarter turn, more for less).
export const dotSize = (away, lens, dots) => 2 * away / (lens * dots);

// Days are Vancouver's, like the rest of the house; `force` is the ?holiday= preview.
const spanOf = (id, y) => EVENTS.find(e => e.id === id).span(y);
export const FEASTS = {
  haftsin: { holidays: ['suri', 'nowruz', 'sizdah'], from: y => spanOf('suri', y)[0], to: y => spanOf('sizdah', y)[1] },
  yalda: { holidays: ['yalda'], from: y => spanOf('yalda', y)[0], to: y => spanOf('yalda', y)[1] },
};
export function feastAt(date, force = null) {
  if (force) return Object.keys(FEASTS).find(k => FEASTS[k].holidays.includes(force)) || null;
  const v = vanTime(date), t = Date.UTC(v.y, v.m - 1, v.d);
  for (const [id, f] of Object.entries(FEASTS)) for (const y of [v.y, v.y - 1]) if (t >= f.from(y) && t <= f.to(y)) return id;
  return null;
}

// Must run before the things one can press E on are made from meta.
export function addPersia(meta, feast = null) {
  const f = Object.hasOwn(FEAST_SPOTS, feast ?? '') ? feast : null;
  const spots = [...SPOTS, ...Object.entries(meta.pieces || {}).filter(([id]) => Object.hasOwn(LIBRARY, id)).map(onShelf), ...(f ? [FEAST_SPOTS[f]] : [])].map(s => ({ ...s, at: [...s.at] }));
  (meta.interact ||= []).push(...spots);
  return { spots, feast: f };
}

// The most flames a holiday table's surfaces are lit by.
export const FLAMES = 6;

// Pressing E on a piece: its next line, or null for anything that is not one of these.
export function makeSayer() {
  const turn = {};
  return id => {
    const lines = Object.hasOwn(SAYS, id) ? SAYS[id] : null;
    if (!lines) return null;
    const i = turn[id] || 0;
    turn[id] = (i + 1) % lines.length;
    return lines[i];
  };
}
