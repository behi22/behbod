// How the reading corner's and the front door's materials throw the room back (web/src/shine.js), by the number a corner of the
// model carries (blender/zones/reading.py FINISH; lib/finish.py knows 1 as what thin edges go over into from afar, 9 as the
// edges of a grained thing). back: how much of the room shows in it, straight on. blur: how softly, in halvings of the room's
// picture. keep: how much of its baked colour stays. own: how light that colour is by itself. deep: what is darker than this in
// the room hardly shows in it. round: how round its thinnest things are, in metres, for one that is made of them.
export const KINDS = {
  0: { back: [0, 0, 0], blur: 9, keep: 1, own: 0.3 },
  1: { back: [0.06, 0.062, 0.06], blur: 1.6, keep: 1, own: 0.04, deep: 0.12, round: 0.14 }, // the shade's enamel
  2: { back: [0.04, 0.04, 0.04], blur: 5.5, keep: 1, own: 0.095, deep: 0.25 },   // the front door's oiled walnut
  3: { back: [0.86, 0.6, 0.26], blur: 2.6, keep: 0.42, own: 0.5, round: 0.012 }, // brass
  4: { back: [0.52, 0.33, 0.12], blur: 4.4, keep: 0.72, own: 0.39 },             // gilt
  5: { back: [0, 0, 0], blur: 9, keep: 1, own: 0.3 },                            // the edges of a book's pages
  7: { back: [0.06, 0.056, 0.054], blur: 5.2, keep: 1, own: 0.045, round: 0.05 }, // leather
  9: { back: [0.04, 0.04, 0.04], blur: 5.5, keep: 1, own: 0.095, deep: 0.25 },   // the walnut's eased edges, without a grain
};
export const COUNT = 10;
export const kind = n => KINDS[n] || KINDS[0];
// The picture of the walnut's grain (blender/zones/reading.py veneer): metres along the grain and across, and how light the
// plain colour in the baked map is in it.
export const WOOD = { long: 1.2, wide: 0.6, mean: 0.35 };
// A book's quires show as lines this far apart along its edges, in metres, its leaves as finer ones between them.
export const PAGES = 0.0026;
