// The arithmetic of the pets' pose layer (see petbody.js), kept free of three.js so the tests can check it: which
// gaits a speed asks for, how clip frames are read and mixed, and how the body sits on the floor under its paws.

// Gaits by speed (m/s): the walk up to the first mark, the trot between the second and third, the run from the
// fourth, crossfading in between. Jessi walks at 0.85, trots at 1.3 to 1.6 and runs for the ball at 2.6; Pishi creeps
// at 0.35, walks at 0.75, trots at 1.3 to 1.4 and runs at 2.2 (away from the hiss) to 3 (the zoomies).
export const GAIT_MARKS = { jessi: [1.0, 1.25, 1.9, 2.3], pishi: [0.9, 1.2, 1.6, 2.0] };

export function gaitMix(speed, marks, out = [0, 0, 0]) {
  const [w, t0, t1, r] = marks;
  out[0] = out[1] = out[2] = 0;
  if (speed <= w) out[0] = 1;
  else if (speed < t0) { const k = (speed - w) / (t0 - w); out[0] = 1 - k; out[1] = k; }
  else if (speed <= t1) out[1] = 1;
  else if (speed < r) { const k = (speed - t1) / (r - t1); out[1] = 1 - k; out[2] = k; }
  else out[2] = 1;
  return out;
}

// out[o..o+3] = a[ao..] mixed toward b[bo..] by w, the shorter way round, kept unit length.
export function nlerp(out, o, a, ao, b, bo, w) {
  const s = a[ao] * b[bo] + a[ao + 1] * b[bo + 1] + a[ao + 2] * b[bo + 2] + a[ao + 3] * b[bo + 3] < 0 ? -w : w, u = 1 - w;
  const x = a[ao] * u + b[bo] * s, y = a[ao + 1] * u + b[bo + 1] * s, z = a[ao + 2] * u + b[bo + 2] * s, q = a[ao + 3] * u + b[bo + 3] * s;
  const l = Math.hypot(x, y, z, q) || 1;
  out[o] = x / l; out[o + 1] = y / l; out[o + 2] = z / l; out[o + 3] = q / l;
  return out;
}

// Which of a clip's times its table's row k is read at: from its first key on, a frame at a time, up to its last.
export const rowTime = (k, times, fps) => Math.min(times[0] + k / fps, times[times.length - 1]);

// Where time t (seconds) falls in a clip of `frames` frames at `fps`: the frame before it, the one after, and how
// far between. A loop wraps (its table holds the first frame again at the end); a one-off holds its last frame.
export function frameAt(t, frames, fps, loop, out = [0, 0, 0]) {
  let f = t * fps;
  if (loop) { f %= frames; if (f < 0) f += frames; } else f = Math.min(Math.max(f, 0), frames - 1);
  const i = Math.min(Math.floor(f), frames - 1);
  out[0] = i; out[1] = loop ? i + 1 : Math.min(i + 1, frames - 1); out[2] = f - i;
  return out;
}

// How the body sits on uneven floor: the line through the floor under each paw, by where the paw is along the body
// (`along`, metres forward of the middle) and the floor's height there over the pet's own (`g`). Gives the lift at
// the middle and the pitch (radians, nose up for a floor rising ahead), the pitch kept within `most`.
export function bodyFit(along, g, n, most = 0.6, out = { lift: 0, pitch: 0 }) {
  let sa = 0, sg = 0;
  for (let i = 0; i < n; i++) { sa += along[i]; sg += g[i]; }
  const ma = sa / n, mg = sg / n;
  let sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { const d = along[i] - ma; sxx += d * d; sxy += d * (g[i] - mg); }
  const slope = sxx > 1e-6 ? sxy / sxx : 0, pitch = Math.max(-most, Math.min(most, Math.atan(slope)));
  out.pitch = pitch;
  out.lift = mg - Math.tan(pitch) * ma;
  return out;
}

// The floor a paw stands on, from the floor under it (`under`) and the floor the pet stands on (`base`): a step up or
// down of more than `step` is an edge the paw does not reach over or down, so it stays at the pet's own floor.
export const pawFloor = (under, base, step = 0.06) => (Math.abs(under - base) > step ? base : under);

// The support points of a cloud of points (flat x, y, z): which points are furthest in each of 26 directions (the
// faces, edges and corners of a cube), each once. Lowest-point checks on the moving skin read these few instead of
// every vertex.
const DIRS = [];
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) { const l = Math.hypot(x, y, z); DIRS.push([x / l, y / l, z / l]); }
export function support(points) {
  const n = points.length / 3, keep = new Set();
  if (!n) return [];
  for (const [dx, dy, dz] of DIRS) {
    let best = -Infinity, at = 0;
    for (let i = 0; i < n; i++) { const d = points[i * 3] * dx + points[i * 3 + 1] * dy + points[i * 3 + 2] * dz; if (d > best) { best = d; at = i; } }
    keep.add(at);
  }
  return [...keep];
}

// The clips laid over her gait, in order, with their weights (flat: name, weight, name, weight...), from what her
// behaviour asks for: sitting, a play bow or a stretch (eating, when there is a treat), begging (Jessi) or washing a
// paw (Pishi), a raised paw, over on her side, and asleep (lying down, then curled up: the only way they sleep).
export function postures(a, kind, out = []) {
  const q = a.pose, eat = a.state === 'treat';
  out.length = 0;
  const add = (clip, w) => { if (w > 0.002) out.push(clip, Math.min(1, w)); };
  add('sit', a.sitK);
  add(eat ? 'eat' : 'bow', eat ? q.bow * 2 : q.bow);
  if (kind === 'jessi') add('beg', q.beg); else add('groom', q.groom);
  add('paw', q.paw);
  add('side', q.roll);
  add('lie', a.sleepK * 2);
  add('curl', a.sleepK * 2 - 1);
  return out;
}
