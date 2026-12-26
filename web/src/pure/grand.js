// The grand piano as the page draws it over its baked light (blender/zones/grand.py builds it): how each thing it is made of
// shines, with the plant behind it and the stand under the fish tank, which are drawn the same way (monstera.py, tankstand.py), and
// its strings, which are thinner than a dot of the picture from two steps away and so are drawn, not modelled.

// By the number a corner of the model carries: how much of the room it throws back straight on (red, green, blue), how blurred it
// does so (in halvings of the room's picture), how much of its baked colour stays, and how light that colour is by itself. `deep`:
// what is darker than this in the room hardly shows in it and loses its colour, so black stays black over a warm floor.
export const SHINE = [
  { back: [0, 0, 0], blur: 9, keep: 1, own: 0.3 },
  { back: [0.075, 0.075, 0.078], blur: 0.5, keep: 1, own: 0.0061, deep: 0.2 },       // black lacquer
  { back: [0.045, 0.045, 0.045], blur: 5.5, keep: 1, own: 0.077, deep: 0.25 }, // varnished walnut
  { back: [0.86, 0.6, 0.26], blur: 3.2, keep: 0.42, own: 0.5 },         // brass
  { back: [0.52, 0.33, 0.12], blur: 4.4, keep: 0.72, own: 0.39 },       // the gold frame
  { back: [0.045, 0.045, 0.045], blur: 3, keep: 1, own: 0.81 },         // ivory
  { back: [0.04, 0.04, 0.042], blur: 3.4, keep: 1, own: 0.0102 },       // ebony, and small dark things
  { back: [0.035, 0.034, 0.033], blur: 4.8, keep: 1, own: 0.0152 },     // leather
  { back: [0.045, 0.045, 0.045], blur: 5.5, keep: 1, own: 0.077, deep: 0.25 }, // walnut round the inside of the case
  { back: [0.045, 0.045, 0.045], blur: 5.5, keep: 1, own: 0.077, deep: 0.25 }, // the walnut's rounded edges, without a grain
  { back: [0.047, 0.048, 0.048], blur: 4.9, keep: 1, own: 0.06 },       // the monstera's leaves
  { back: [0.036, 0.036, 0.036], blur: 5.5, keep: 1, own: 0.0815 },     // the tank stand's walnut, its grain upright
  { back: [0.036, 0.036, 0.036], blur: 5.5, keep: 1, own: 0.0815 },     // and lying along it
  { back: [0, 0, 0], blur: 9, keep: 1, own: 0.3 },                      // what is woven or wound of strands, the plant's basket, and the undersides of its leaves
];
// The picture of the walnut's grain (blender/zones/grand.py veneer): metres along the grain and across, and how light the plain
// colour in the baked map is in it.
export const WOOD = { long: 2, wide: 1.6, mean: 0.35 };

const FROM = -0.36, IRON = 0.8452;
// The strings and the pins that hold them, from each note's line ([where it starts, how far it runs aside for each metre along, how
// long]): eight numbers each, its two ends (across, along, up), its radius and what it is of (0 steel, 1 copper).
export function strings(lines) {
  const out = [];
  lines.forEach(([x, k, long], i) => {
    const n = i + 1, low = n <= 20, count = n <= 8 ? 1 : low ? 2 : 3, r = n <= 8 ? 0.0021 : low ? 0.0015 : 0.0009, apart = low ? 0.0062 : 0.0046;
    const [bridge, rest, start] = low ? [0.8885, 0.856, 0.8652] : [0.8685, 0.8545, 0.8638], f = low ? 0.94 : 0.8 + 0.08 * (88 - n) / 67, of = low ? 1 : 0;
    for (let j = 0; j < count; j++) {
      const at = x + (j - (count - 1) / 2) * apart, y = -0.397 - j * 0.034 - (n % 2) * 0.014;
      const way = [[at, y, 0.86], [at, FROM, start + r], [at + k * long * f, FROM + long * f, bridge + r], [at + k * long, FROM + long, rest]];
      for (let s = 0; s < 3; s++) out.push(...way[s], ...way[s + 1], r, of);
      out.push(at, y, IRON, at, y, 0.8685, 0.0031, 0, ...way[3].slice(0, 2), IRON, ...way[3].slice(0, 2), 0.859, 0.0017, 0);
    }
  });
  return new Float32Array(out);
}

// What a key turns about as it goes down (its height and how far south, in the page's metres), and how far when it is all the way down.
export const hinge = ({ axle: [ay, az], dip, at: [, gy, gz] }) => ({ y: gz + az, z: -(gy + ay), drop: Math.atan(dip / (ay + 1.04)) });
