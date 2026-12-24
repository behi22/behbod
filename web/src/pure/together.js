// Where Pishi, Jessi and BH-22 are together and the small rules of it. Places are Blender axes (x east, y north, z up), in
// metres; headings are three.js's.

// Asleep by the fire, on the floor between the hearth's stone and the lounge's edge: side by side, each with her right side,
// where her head lies, to the other, so neither reaches over the other as she lies down or gets up. Pishi faces the room (her
// tail has the hearth behind it), Jessi the fire. `at`: Pishi's places, the best first; Jessi's are `apart` south of them.
export const FIRE = { x: 1.62, at: [10.9, 11.3, 10.5, 10.1], apart: 0.45, near: 0.6, pishi: Math.PI / 2, jessi: -Math.PI / 2 };
const flat = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// Where `who` ('pishi' or 'jessi') lies down: beside the other if she is there already (`other`, her place, or null), else the
// first place with one left beside it. `taken`: where others stand. Null: nowhere.
export function byTheFire(who, other, taken) {
  const mine = n => [FIRE.x, who === 'pishi' ? n : n - FIRE.apart, 0], hers = n => [FIRE.x, who === 'pishi' ? n - FIRE.apart : n, 0];
  const free = p => taken.every(q => flat(p, q) >= FIRE.near) && (!other || flat(p, other) >= FIRE.apart - 0.02);
  const all = FIRE.at.filter(n => free(mine(n)));
  if (!all.length) return null;
  const n = other ? all.reduce((a, b) => (flat(mine(b), other) < flat(mine(a), other) - 1e-6 || (Math.abs(flat(mine(b), other) - flat(mine(a), other)) < 1e-6 && flat(hers(b), other) < flat(hers(a), other)) ? b : a)) : all.find(n => taken.every(q => flat(hers(n), q) >= FIRE.near)) ?? all[0];
  return mine(n);
}
// How much quicker or slower the two breathe so that one breathes in as the other breathes out: `a`, `b`, how far each is
// through a breath (0 to 1). By at most `most`: [for a, for b].
export function outOfStep(a, b, most = 0.12) {
  const d = ((a - b) % 1 + 1) % 1 - 0.5, k = Math.max(-1, Math.min(1, d * 6)) * most;
  return [1 - k, 1 + k];
}
