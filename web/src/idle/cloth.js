import { add, dot, qrot, sub, vec } from './rig.js';

// The hoodie's front pocket over his hands: where its cloth goes to make room for them, worked out once from how the
// hands lie in it. Its top and bottom edges are sewn on and stay; its sides are open.
const FINGERS = ['index', 'middle', 'ring', 'pinky'];
// The hand as rods along its bones, [from, to, radius at each end], in metres: the back of the hand, fingers and thumb.
const RODS = [...FINGERS.flatMap(f => [['hand', f + '_01', 0.019, 0.014], [f + '_01', f + '_02', 0.013, 0.011], [f + '_02', f + '_03', 0.011, 0.0095], [f + '_03', f + '_04_leaf', 0.0095, 0.009]]), ['hand', 'thumb_01', 0.019, 0.017], ['thumb_01', 'thumb_02', 0.017, 0.0135], ['thumb_02', 'thumb_03', 0.0135, 0.011], ['thumb_03', 'thumb_04_leaf', 0.011, 0.01]];
// The room between hand and cloth, how the cloth falls away beside the hand, how thick its hem is, and the width of the
// strip beside a seam where it is held down (metres).
const ROOM = 0.0135, FALL = 14, HEM = 0.0035, SEAM = 0.02;

// Each bone's way from the pose a mesh was made in to the one the rig is in: three columns and a place.
export function matrices(bind, rig, scale) {
  const ax = [vec(), vec(), vec()];
  return bind.map((b, j) => {
    const s = scale(j), o = new Float64Array(12), p = rig.WP[j], q = rig.WQ[j];
    qrot(ax[0], q, [s, 0, 0]); qrot(ax[1], q, [0, s, 0]); qrot(ax[2], q, [0, 0, s]);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = ax[0][r] * b[c * 4] + ax[1][r] * b[c * 4 + 1] + ax[2][r] * b[c * 4 + 2] + (c === 3 ? p[r] : 0);
    return o;
  });
}

// pocket: { pos, nor, idx, joints, weights } as the file has it (joints: places in the rig). The rig stands with both
// hands in it. Returns the same points and normals with the cloth over the hands.
export function overHands(pocket, mats, rig) {
  const { pos, nor, idx, joints, weights } = pocket, n = pos.length / 3, at = new Float64Array(pos.length), M = new Float64Array(9 * n), out = vec();
  for (let i = 0; i < n; i++) {
    const m = M.subarray(i * 9, i * 9 + 9);
    for (let c = 0; c < 4; c++) { const w = weights[i * 4 + c], k = mats[joints[i * 4 + c]]; for (let e = 0; e < 9; e++) m[e] += k[e] * w; for (let r = 0; r < 3; r++) at[i * 3 + r] += k[9 + r] * w; }
    const [x, y, z] = pos.subarray(i * 3, i * 3 + 3); for (let r = 0; r < 3; r++) { at[i * 3 + r] += m[r] * x + m[3 + r] * y + m[6 + r] * z; }
    add(out, out, [m[0] * nor[i * 3] + m[3] * nor[i * 3 + 1] + m[6] * nor[i * 3 + 2], 0, m[2] * nor[i * 3] + m[5] * nor[i * 3 + 1] + m[8] * nor[i * 3 + 2]]);
  }
  // `out`: the way the pocket faces (its lining faces him); height is measured along it. Its front wall is its
  // furthest-out points.
  out[0] = 0; const l = Math.hypot(out[1], out[2]) * Math.sign(out[2]) || 1; for (let r = 0; r < 3; r++) out[r] /= l;
  let lo = 9, hi = -9; const high = new Float64Array(n); for (let i = 0; i < n; i++) { lo = Math.min(lo, pos[i * 3 + 1]); hi = Math.max(hi, pos[i * 3 + 1]); high[i] = dot(at.subarray(i * 3, i * 3 + 3), out); }
  const rods = ['l', 'r'].flatMap(s => RODS.map(([a, b, ra, rb]) => ({ a: rig.WP[rig.at[`${a}_${s}`]], b: rig.WP[rig.at[`${b}_${s}`]], ra, rb }))), p = vec(), e = vec(), f = vec();
  const need = new Float64Array(n).fill(-9);
  for (let i = 0; i < n; i++) for (const { a, b, ra, rb } of rods) {
    // The nearest place along the rod as seen from the front.
    sub(p, at.subarray(i * 3, i * 3 + 3), a); sub(e, b, a); const ph = dot(p, out), eh = dot(e, out); add(p, p, out, -ph); add(f, e, out, -eh);
    const u = Math.min(1, Math.max(0, dot(p, f) / (dot(f, f) || 1))), r = ra + (rb - ra) * u, d = Math.hypot(p[0] - f[0] * u, p[1] - f[1] * u, p[2] - f[2] * u), top = dot(a, out) + eh * u, near = r * 0.6;
    const h = (d < near ? top + Math.sqrt(r * r - d * d) : top + r * 0.8 - (d - near) * 0.35 - (d - near) ** 2 * FALL) + ROOM;
    need[i] = Math.max(need[i], h);
  }
  // Smoothed over its neighbours, never below what the hand needs.
  const next = Array.from({ length: n }, () => new Set()), push = new Float64Array(n);
  const key = i => pos.subarray(i * 3, i * 3 + 3).map(x => Math.round(x * 1e4)).join(), same = new Map(), twin = Int32Array.from({ length: n }, (_, i) => { const k = key(i); if (!same.has(k)) same.set(k, i); return same.get(k); });
  for (let t = 0; t < idx.length; t += 3) for (let c = 0; c < 3; c++) { const a = twin[idx[t + c]], b = twin[idx[t + (c + 1) % 3]]; next[a].add(b); next[b].add(a); }
  const front = Math.max(...pos.filter((_, i) => i % 3 === 2)), held = i => { const y = pos[i * 3 + 1], q = Math.min(1, Math.min(y - lo, hi - y) / (SEAM / 0.9)); return q * q * (3 - 2 * q); };
  // The hem at the sides turns in by HEM at most, so that nothing of it hangs in the hand's way.
  const goal = i => Math.max(0, need[i] - Math.min(HEM, (front - pos[i * 3 + 2]) * 0.9) - high[i]) * held(i);
  for (let i = 0; i < n; i++) push[i] = goal(i);
  for (let k = 0; k < 14; k++) { const was = push.slice(); for (let i = 0; i < n; i++) if (twin[i] === i && next[i].size) { let s = 0; for (const j of next[i]) s += was[j]; push[i] = Math.max(goal(i), (was[i] + s / next[i].size) / 2 * (held(i) > 0 ? 1 : 0)); } }
  const shape = Float64Array.from(pos), turned = new Float64Array(nor.length);
  for (let i = 0; i < n; i++) { const m = M.subarray(i * 9, i * 9 + 9), k = push[twin[i]], s2 = m[0] ** 2 + m[1] ** 2 + m[2] ** 2; for (let c = 0; c < 3; c++) shape[i * 3 + c] += (m[c * 3] * out[0] + m[c * 3 + 1] * out[1] + m[c * 3 + 2] * out[2]) * k / s2; }
  // Its normals: the file's, turned as much as the cloth's own faces turned.
  const faces = P => { const N = new Float64Array(P.length); for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]].map(x => x * 3), x = [0, 1, 2].map(r => P[b + r] - P[a + r]), y = [0, 1, 2].map(r => P[c + r] - P[a + r]), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; for (const v of [a, b, c]) for (let r = 0; r < 3; r++) N[twin[v / 3] * 3 + r] += z[r]; } for (let i = 0; i < n; i++) { const j = twin[i] * 3, q = Math.hypot(N[j], N[j + 1], N[j + 2]) || 1; if (twin[i] === i) for (let r = 0; r < 3; r++) N[j + r] /= q; } return N; };
  const N0 = faces(pos), N1 = faces(shape);
  for (let i = 0; i < n; i++) { const j = twin[i] * 3; let q = 0; for (let r = 0; r < 3; r++) { turned[i * 3 + r] = nor[i * 3 + r] + N1[j + r] - N0[j + r]; q += turned[i * 3 + r] ** 2; } q = Math.sqrt(q) || 1; for (let r = 0; r < 3; r++) turned[i * 3 + r] /= q; }
  return { pos: shape, nor: turned, most: Math.max(...push) };
}
