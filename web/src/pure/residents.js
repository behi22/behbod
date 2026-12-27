// Where the residents' new routines happen and the small rules inside them. Places are Blender axes (x east, y north,
// z up), in metres; "reach" spots are ones the 0.2 m walk grid can get to, and the last bit is a short straight walk.
import { throughGlass } from './sunbeams.js';

// The cat tree stands in a pocket between the console shelf, the egg chair and the wall that the walk grid (sized for
// me) cannot enter. Pishi walks to `reach`, then through the gap beside the shelf to the tree's foot, in line with her leap.
// From its foot she leaps onto the corner of the middle deck that the bed above leaves free, and from there to the wall
// shelves (`shelves`: where she stands on each, the length of her clear of the chimney's corner). Hiding, she leaps onto the
// deck's middle (`seat`) and sits there looking out (`out`, three's heading); I pet her there from `before`. `solid`: the
// tree as boxes, for her way through the air (its collider is one box, floor to bed).
export const TREE = {
  before: [0.93, 13.8, 0], seat: [0.68, 14.13, 1.2265], out: 1.5, reach: [1.1, 12.4, 0], gap: [1.1, 13.05, 0], foot: [1.0, 13.33, 0], deck: [0.82, 14.04, 1.2265], shelves: [[0.24, 13.4], [0.2, 12.9], [0.22, 12.3], [0.66, 11.55]],
  solid: [['base', [0.3, 13.93, 0], [0.94, 14.57, 0.4]], ['deck0', [0.32, 14.03, 0.6], [0.92, 14.43, 0.64]], ['deck1', [0.47, 13.95, 1.18], [0.89, 14.31, 1.22]], ...[[0.275, 0.05], [0.254, 0.105], [0.194, 0.194], [0.105, 0.254], [0.05, 0.275]].map(([w, d]) => ['bed', [0.62 - w, 14.25 - d, 1.76], [0.62 + w, 14.25 + d, 1.87]]), ['post', [0.44, 14.31, 0], [0.56, 14.43, 1.76]]].map(([name, min, max]) => ({ name, min, max })),
};
export const inPocket = ([x, y, z]) => x < 1.32 && y > 12.75 && y < 13.95 && z < 0.3;

// The piano: in one straight line, over its round steps from the east (`reach`) to beside the keys (`from`), up onto their
// end, along them and down at the other end (`to`) and off the steps (`off`).
export const PIANO = { reach: [20.55, 10.42, 0], from: [19.56, 10.42, 0.3], keys: { x0: 17.67, x1: 19.03, y: 10.42, z: 1.065 }, to: [17.1, 10.42, 0.3], off: [16.0, 10.42, 0],
  solid: [{ name: 'keybed', min: [17.59, 10.31, -0.7], max: [19.11, 10.56, 1.04] }, { name: 'piano_case', min: [17.59, 10.56, -0.7], max: [19.11, 12.43, 1.3] }] };
// The house's boxes for her way through the air: the tree's and the piano's own shapes in place of the one box each has.
export const airBoxes = colliders => [...colliders.filter(c => c.name !== 'cat_tree' && c.name !== 'piano'), ...TREE.solid, ...PIANO.solid];
// The same for a look at her there: her wall shelves too, the leaning back of the desk chair (its collider ends at the seat)
// and the code screen's foot, behind her as she sits at the pen.
const CHAIR_BACK = [[20.08, 20.2, 1.9], [20.2, 20.3, 1.6]].map(([x0, x1, top]) => ({ name: 'chair_back', min: [x0, 0.88, 1], max: [x1, 1.52, top] }));
const SCREEN_FOOT = { name: 'code_screen', min: [21.5, 2.1, 1.2], max: [21.7, 2.3, 1.226] };
export const sightBoxes = meta => [...airBoxes(meta.colliders), ...CHAIR_BACK, SCREEN_FOOT, ...meta.catwalk.slice(1).map(([x, y, z]) => ({ name: 'shelf', min: [x - 0.15, y - 0.24, z - 0.04], max: [x + 0.15, y + 0.24, z] }))];
// The seats she steals: where she walks to, a last step off the walk grid (`step`) or a jump on the way (`by`), and where
// she curls up. `pet`: where I walk to pet her there.
export const SEATS = {
  chair: { reach: [20.7, 2.0, 0.45], step: [20.95, 1.9, 0.45], seat: [20.47, 1.2, 1.0], pet: [20.55, 1.7, 0.45] },
  bench: { reach: [19.95, 9.35, 0], by: [19.3, 9.8, 0.3], seat: [18.5, 9.83, 0.874], pet: [19.0, 9.77, 0.3] },
};

// The pen lying along the desk's front edge, in its one free corner (blender/zones/desklayout.json). `from`, `sit`, `face`,
// `brink`, `off`: where she jumps up from, sits, facing the chair (three's heading), and jumps down from and to. `edge`: how far it goes
// before it falls; `toe`: its middle ahead of her toe as she touches it. `fall`: where it lands between the chair and the
// desk; `reach`, `pick`: where BH-22 rolls in from (on the walk grid) to pick it up and put it back.
export const PEN = { home: [21.172, 2.15, 1.21], from: [20.76, 2.88, 0.45], sit: [21.3, 2.247, 1.21], face: -0.9, brink: [21.24, 2.21, 1.21], off: [20.8, 1.75, 0.45], edge: 0.024, toe: 0.0175, fall: [20.92, 2.045, 0.45], reach: [20.7, 2.4, 0.45], pick: [20.93, 2.285, 0.45] };

// The plants BH-22 waters, by the names of their boxes in world.json, which say where each stands: the height of the floor it
// is on, of its soil above that floor, and how far the soil reaches (blender/lib/core.py potted, lounge_props.py, monstera.py,
// jade.py); the height of the rim where the soil lies deeper than 3 cm under it.
export const PLANTS = [
  { name: 'studio_plant', floor: 0.45, soil: 0.495, r: 0.21 },
  { name: 'studio_plant2', floor: 0.45, soil: 0.545, r: 0.23 },
  { name: 'door_plant', floor: 0, soil: 0.4, r: 0.225 },
  { name: 'piano_plant', floor: 0, soil: 0.495, r: 0.21 },
  { name: 'glass_plant', floor: 0, soil: 0.386, r: 0.187, rim: 0.445 },
  { name: 'entry_plant', floor: 0, soil: 0.32, r: 0.166, rim: 0.362 },
];
export const SCOPE = { stand: [7.5, 15.8, 0], look: [7.5, 16.7, 1.2] };
// Jessi's rope toy lives by her bed. She howls along behind whoever plays, where the player sees her clear of the piano's
// panel from either side, on a laptop too.
export const TOY = [12.9, 13.2, 0], HOWL = [17.95, 6.3, 0];
// The tea bar: within this far of the samovar's spot, I am at the tea bar.
export const TEA = { at: [13.9, 8.85, 0], r: 2.2 };
export const atTea = ([x, y]) => Math.hypot(x - TEA.at[0], y - TEA.at[1]) < TEA.r;
// Jessi brings her toy once I have stood still this long; she wags hardest when I come back after this long away.
export const STILL = 20, AWAY = 60;

// The floor by the glass wall where Pishi may nap in a sunbeam, nearest the glass first.
export const SUN_SPOTS = [[5.4, 13.9, 0], [6.5, 14.0, 0], [4.5, 14.0, 0], [7.9, 14.0, 0], [3.7, 13.6, 0], [8.9, 14.0, 0]];
// The first spot the morning sun `s` (three's axes, toward the sun) reaches straight through the glass wall's panes,
// or null.
export function sunSpot(s, spots = SUN_SPOTS) {
  if (!s || !(s[1] > 0.02) || !(s[2] < 0)) return null;
  for (const p of spots) {
    const [gx, gy] = throughGlass(s, [p[0], p[2], -p[1]]);
    if (gx > 0.4 && gx < 11 && gy > 0.15 && gy < 6.2) return p;
  }
  return null;
}

// The white keys of an 88-key piano (A0 to C8), as MIDI notes, left to right.
const BLACK = new Set([1, 3, 6, 8, 10]);
export const WHITES = Array.from({ length: 88 }, (_, i) => 21 + i).filter(m => !BLACK.has(m % 12));
// The white key under a paw at `x` along the keys.
export function keyUnder(x, keys = PIANO.keys) {
  const k = Math.floor((x - keys.x0) / (keys.x1 - keys.x0) * WHITES.length);
  return WHITES[Math.min(WHITES.length - 1, Math.max(0, k))];
}
// A paw comes down: the key under it, and now and then the one beside it too, a back paw landing.
export function pawNotes(x, rand, keys = PIANO.keys) {
  const m = keyUnder(x, keys), i = WHITES.indexOf(m);
  return rand < 0.35 && i > 0 ? [WHITES[i - 1], m] : [m];
}
