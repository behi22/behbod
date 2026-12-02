// The training drone's way in and out of the knight's glass case. It leaves and comes back only through the gap the
// raised lid opens: straight up inside the glass, straight out through the gap on the side facing where it is going,
// then free. Points are three's [x, y, z] (y up). `box` is the glass: centre, half widths [x, z], top, the lid's lift,
// and `clear`, how far past the glass the drone's middle goes before it turns.
const smooth = k => k * k * (3 - 2 * k);
const inside = (box, p) => Math.abs(p[0] - box.centre[0]) < box.half[0] && Math.abs(p[2] - box.centre[2]) < box.half[1];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// The spot just outside the gap on the face looking towards `toward`, level with the gap's middle.
function door(box, p, toward) {
  const [cx, , cz] = box.centre, [hx, hz] = box.half;
  const dx = (toward[0] - cx) / hx, dz = (toward[2] - cz) / hz, y = box.top + box.lift / 2;
  if (Math.abs(dx) >= Math.abs(dz)) return [cx + Math.sign(dx || 1) * (hx + box.clear), y, clamp(p[2], cz - hz + box.clear, cz + hz - box.clear)];
  return [clamp(p[0], cx - hx + box.clear, cx + hx - box.clear), y, cz + Math.sign(dz || 1) * (hz + box.clear)];
}

// Legs of the flight from `from` to `to`, each with its time in seconds; `free` marks the leg in the open room.
export function hatchWay(box, from, to) {
  const legs = [], y = box.top + box.lift / 2;
  // Put back before it was out (Esc while it rises): inside the glass both ends, so straight there.
  if (inside(box, from) && inside(box, to)) return [{ a: from, b: to, time: 0.5, free: false }];
  let at = from;
  const go = (b, time, free = false) => { legs.push({ a: at, b, time, free }); at = b; };
  // Leaving the case it waits a moment for the lid to lift clear before it rises.
  if (inside(box, from)) { go(from, 0.15); go([from[0], y, from[2]], 0.5); go(door(box, from, to), 0.3); }
  if (inside(box, to)) { const d = door(box, to, at); go(d, 0.75, true); go([to[0], y, to[2]], 0.3); go(to, 0.5); }
  else go(to, 0.75, true);
  return legs;
}

export const wayTime = legs => legs.reduce((s, l) => s + l.time, 0);

// Where the drone is `t` seconds into the flight; on the free leg it arcs up a little, and `k` is how far along it is.
export function wayAt(legs, t) {
  let left = Math.max(0, t);
  for (let i = 0; i < legs.length; i++) {
    const L = legs[i];
    if (left <= L.time || i === legs.length - 1) {
      const k = smooth(Math.min(1, left / L.time)), arc = L.free ? Math.sin(Math.PI * k) * 0.1 : 0;
      return { p: [0, 1, 2].map(j => L.a[j] + (L.b[j] - L.a[j]) * k + (j === 1 ? arc : 0)), leg: i, free: L.free, k };
    }
    left -= L.time;
  }
}
