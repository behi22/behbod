// The training drone's way in and out of the knight's glass case, only ever through the opening the case has. Points are
// three's [x, y, z] (y up). `box` is the glass: centre, half widths [x, z], top, and `clear`, how far past the glass the
// drone's middle goes before it turns; then by its `kind`:
//   'lift' (or none): the lid rises `lift` straight up; the drone goes up inside, out through the gap on the side
//     facing where it is going, then free.
//   'port': a round port in the top at `port` [x, z]; the drone goes straight up and down its axis to `above` the top.
//   'hinge': the lid swings up from the side opposite `face` (+1 or -1 along x); the drone rises inside to just over
//     the walls and leaves level through that open face, coming round to it if it starts on another side.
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

// Over the glass and its frame, or beside it, closer than `clear`.
const near = (box, p) => Math.abs(p[0] - box.centre[0]) < box.half[0] + box.clear && Math.abs(p[2] - box.centre[2]) < box.half[1] + box.clear;
const lerp = (a, b, k) => [0, 1, 2].map(j => a[j] + (b[j] - a[j]) * k);

function portWay(box, from, to) {
  const [px, pz] = box.port, y = box.top + box.above, legs = [];
  const within = p => inside(box, p) && p[1] < box.top + box.clear, on = p => Math.hypot(p[0] - px, p[2] - pz) < 1e-6;
  if (within(from) && within(to)) return [{ a: from, b: to, time: 0.5, free: false }];
  let at = from;
  const go = (b, time, free = false) => { legs.push({ a: at, b, time, free }); at = b; };
  // A straight way that would skim the glass climbs first, outside it, then crosses high.
  const freeTo = b => {
    let low = false;
    for (let i = 1; i < 24; i++) { const q = lerp(at, b, i / 24); if (near(box, q) && q[1] < box.top + box.clear + 0.03) low = true; }
    if (low) go([at[0], y, at[2]], 0.45, true);
    go(b, 0.75, true);
  };
  // Leaving, it waits a moment for the cover to slide clear.
  if (within(from)) { go(from, 0.15); if (!on(from)) go([px, from[1], pz], 0.3); go([px, y, pz], 0.7); }
  if (within(to)) { freeTo([px, y, pz]); go([px, to[1], pz], 0.7); if (!on(to)) go(to, 0.3); }
  else freeTo(to);
  return legs;
}

function hingeWay(box, from, to) {
  const [cx, , cz] = box.centre, [hx, hz] = box.half, f = box.face, y = box.top + box.clear, legs = [];
  const within = p => inside(box, p) && p[1] < y, open = p => (p[0] - cx) * f >= hx + box.clear - 1e-9;
  const gate = p => [cx + f * (hx + box.clear), y, clamp(p[2], cz - hz + box.clear, cz + hz - box.clear)];
  if (within(from) && within(to)) return [{ a: from, b: to, time: 0.5, free: false }];
  let at = from;
  const go = (b, time, free = false) => { legs.push({ a: at, b, time, free }); at = b; };
  // From any other side it goes out into a lane beside the case, along it, then in front of the open face.
  const toOpen = () => {
    if (open(at)) return;
    const lane = cz + (Math.sign(at[2] - cz) || 1) * (hz + 0.3);
    go([at[0], Math.max(at[1], y), lane], 0.5, true);
    go([cx + f * (hx + 0.3), y, lane], 0.6, true);
  };
  // Leaving, it waits for the lid to swing well up, rises just over the walls, and goes out level.
  if (within(from)) { go(from, 0.35); go([from[0], y, from[2]], 0.5); go(gate(from), 0.35); }
  if (within(to)) { toOpen(); go(gate(to), 0.75, true); go([to[0], y, to[2]], 0.35); go(to, 0.5); }
  else { if (!within(from)) toOpen(); go(to, 0.75, true); }
  return legs;
}

// Legs of the flight from `from` to `to`, each with its time in seconds; `free` marks the legs in the open room.
export function hatchWay(box, from, to) {
  if (box.kind === 'port') return portWay(box, from, to);
  if (box.kind === 'hinge') return hingeWay(box, from, to);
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
