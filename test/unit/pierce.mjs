import { matrices, skinned } from './figure.mjs';
import { qrot, vec } from '../../web/src/idle/rig.js';
// Whether a hand or a forearm is inside anything: every surface near it is worked out where it is in this pose, and each
// point of the hand, the fingers and the sleeve looks up the nearest one. Metres, negative inside.
const ARM = s => new RegExp(`^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb).*_${s}$`), HAND = s => new RegExp(`^(hand|index|middle|ring|pinky|thumb).*_${s}$`);
const main = (p, i) => { let b = 0; for (let c = 1; c < 4; c++) if (p.weights[i * 4 + c] > p.weights[i * 4 + b]) b = c; return p.joints[i * 4 + b]; };

// A flat wall is a few big triangles, whose corners are too far apart to be found by: cut up until no side is over 2 cm.
const FINE = 0.02, cut = new Map();
function fine(p) {
  if (cut.has(p)) return cut.get(p);
  // The emoji's screen is drawn from both sides, and its normals point into the head.
  const pos = [...p.pos], nor = p.mat === 'M_Emoji_Screen' ? Array.from(p.nor, x => -x) : [...p.nor], joints = [...p.joints], weights = [...p.weights], idx = [], mids = new Map(), far = (a, b) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
  const mid = (a, b) => {
    const key = a < b ? a * 1e6 + b : b * 1e6 + a; if (mids.has(key)) return mids.get(key);
    const i = pos.length / 3; mids.set(key, i); for (let c = 0; c < 3; c++) { pos.push((pos[a * 3 + c] + pos[b * 3 + c]) / 2); nor.push((nor[a * 3 + c] + nor[b * 3 + c]) / 2); } for (let c = 0; c < 4; c++) { joints.push(joints[a * 4 + c]); weights.push(weights[a * 4 + c]); } return i;
  };
  const todo = []; for (let t = 0; t < p.idx.length; t += 3) todo.push([p.idx[t], p.idx[t + 1], p.idx[t + 2]]);
  while (todo.length) { const [a, b, c] = todo.pop(), x = far(a, b), y = far(b, c), z = far(c, a), m = Math.max(x, y, z); if (m <= FINE) idx.push(a, b, c); else if (m === x) { const q = mid(a, b); todo.push([a, q, c], [q, b, c]); } else if (m === y) { const q = mid(b, c); todo.push([a, b, q], [a, q, c]); } else { const q = mid(c, a); todo.push([a, b, q], [q, b, c]); } }
  const out = pos.length === p.pos.length && p.mat !== 'M_Emoji_Screen' ? p : { ...p, pos: Float64Array.from(pos), nor: Float64Array.from(nor), joints: Uint8Array.from(joints), weights: Float64Array.from(weights), idx: Uint32Array.from(idx) };
  out.drawn = p.pos.length / 3; cut.set(p, out); return out;
}
// The TV's trim is left out: it lies 7 mm proud of the case at most, and its faces point every way.
// `worn`: the names of the meshes he has on. `every`: one point in so many is looked at.
export function makePierce(fig, worn, every = 3) {
  const names = fig.bones.map(b => b.name), at = Object.fromEntries(names.map((n, i) => [n, i])), prims = worn.flatMap(n => fig.meshes[n].filter(p => p.mat !== 'M_TV_Trim').map(p => ({ name: n, p: fine(p) })));
  // Every surface in small patches, each held by one bone, with how far it reaches from its middle.
  const patches = [], probes = { l: [], r: [] }, bone0 = fig.rig(), mats0 = matrices(fig, bone0);
  prims.forEach((q, k) => {
    const { p } = q, n = p.pos.length / 3, own = Uint8Array.from({ length: n }, (_, i) => main(p, i)), by = {};
    q.out = new Float64Array(n * 3); q.nor = new Float64Array(n * 3); q.ring = Array.from({ length: n }, () => []); q.stamp = new Int32Array(n).fill(-1);
    // At a hard edge the file has a point for each side: they share their triangles here.
    const spot = new Map(), one = new Int32Array(n); for (let i = 0; i < n; i++) { const key = [0, 1, 2].map(c => Math.round(p.pos[i * 3 + c] * 1e5)).join(); if (spot.has(key)) q.ring[i] = q.ring[spot.get(key)]; else spot.set(key, i); one[i] = spot.get(key); }
    // The points on a rim, where a surface simply ends.
    const sides = new Map(); for (let t = 0; t < p.idx.length; t += 3) for (let c = 0; c < 3; c++) { const a = one[p.idx[t + c]], b = one[p.idx[t + (c + 1) % 3]], key = a < b ? a * n + b : b * n + a; sides.set(key, (sides.get(key) || 0) + 1); }
    const rim = new Set(); for (const [key, k] of sides) if (k === 1) { rim.add(Math.floor(key / n)); rim.add(key % n); } q.rim = Uint8Array.from(one, i => (rim.has(i) ? 1 : 0));
    for (let t = 0; t < p.idx.length; t += 3) for (let c = 0; c < 3; c++) q.ring[p.idx[t + c]].push(t);
    skinned(fig, bone0, p, q.out, { mats: mats0 });
    for (let i = 0; i < n; i++) (by[[own[i], ...[0, 1, 2].map(c => Math.floor(q.out[i * 3 + c] / 0.07))].join()] ||= []).push(i);
    for (const list of Object.values(by)) {
      const lo = [9, 9, 9], hi = [-9, -9, -9], b = own[list[0]], w = bone0.WQ[b]; for (const i of list) for (let c = 0; c < 3; c++) { const x = q.out[i * 3 + c]; lo[c] = Math.min(lo[c], x); hi[c] = Math.max(hi[c], x); }
      const mid = lo.map((x, c) => (x + hi[c]) / 2), r = Math.max(...list.map(i => Math.hypot(q.out[i * 3] - mid[0], q.out[i * 3 + 1] - mid[1], q.out[i * 3 + 2] - mid[2])));
      patches.push({ k, b, list, r, c: qrot(vec(), [-w[0], -w[1], -w[2], w[3]], mid.map((x, c) => x - bone0.WP[b][c])) });
    }
    for (const s of 'lr') {
      const hand = q.name === 'V3_body' ? thin(own, HAND(s), every) : [], sleeve = q.name === 'V3_hoodie' ? thin(own, new RegExp(`^lowerarm_${s}$`), every * 4) : [];
      // Only points the file has: the ones between are for being looked up.
      const drawn = i => i < p.drawn, put = (what, points) => { const list = points.filter(drawn); if (list.length) probes[s].push({ k, what, list, part: list.map(i => names[own[i]].split('_')[0]) }); }; put('hand', hand); put('sleeve', sleeve);
    }
  });
  function thin(own, re, n) { let c = 0; const out = []; for (let i = 0; i < own.length; i++) if (re.test(names[own[i]]) && c++ % n === 0) out.push(i); return out; }
  let frame = 0;
  const off = [0, 0, 0], away = [0, 0, 0], bests = new Float64Array(prims.length), points = new Int32Array(prims.length);
  const m0 = vec(), TIPS = ['thumb', 'index', 'middle', 'ring', 'pinky'], CELL = 0.02, cell = (x, y, z) => (Math.floor(x / CELL) + 200) * 160000 + (Math.floor(y / CELL) + 200) * 400 + Math.floor(z / CELL) + 200;
  const SEG = [['lowerarm', 'hand']]; for (const f of TIPS) SEG.push(['hand', f + '_01'], [f + '_01', f + '_02'], [f + '_02', f + '_03'], [f + '_03', f + '_04_leaf']);
  const mine = { l: names.map(n => ARM('l').test(n)), r: names.map(n => ARM('r').test(n)) }, segs = Object.fromEntries(['l', 'r'].map(s => [s, SEG.map(([u, v]) => [at[`${u}_${s}`], at[`${v}_${s}`]])]));
  // The deepest a hand and a sleeve of side `s` are inside anything as the rig stands, in millimetres, and in what;
  // `at` and `away`: that point and the way out from it; `gap`: the hand's nearest point's distance to it all (looked for as far as 3 cm); `near`: each
  // finger's and the palm's own, in metres, under nought inside. `shapes`: other places for a
  // mesh's points than the file's; `more(x, y, z)`: the room to something else (an animal, the floor), in metres.
  function look(rig, s, { shapes = {}, more = null, ignore = null, mats = matrices(fig, rig) } = {}) {
    frame++;
    const own = mine[s], res = { hand: 0, sleeve: 0, in: '', gap: 9, near: {}, through: '' };
    const pts = probes[s].map(q => { const p = prims[q.k]; skinned(fig, rig, p.p, p.out, { mats, only: q.list }); const o = new Float64Array(q.list.length * 3); q.list.forEach((i, n) => { for (let c = 0; c < 3; c++) o[n * 3 + c] = p.out[i * 3 + c]; }); return { what: q.what, part: q.part, o }; });
    const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const { o } of pts) for (let i = 0; i < o.length; i++) { lo[i % 3] = Math.min(lo[i % 3], o[i]); hi[i % 3] = Math.max(hi[i % 3], o[i]); }
    const grid = new Map(), inside = [];
    for (const q of patches) {
      if (own[q.b] || (ignore && ignore.test(prims[q.k].name))) continue;
      const w = rig.WP[q.b]; qrot(m0, rig.WQ[q.b], q.c); let d = 0; for (let c = 0; c < 3; c++) { const x = m0[c] + w[c]; d += Math.max(0, lo[c] - x, x - hi[c]) ** 2; }
      if (Math.sqrt(d) > q.r + 0.04) continue;
      const p = prims[q.k];
      skinned(fig, rig, p.p, p.out, { mats, only: q.list, shape: shapes[p.name] }); skinned(fig, rig, p.p, p.nor, { mats, only: q.list, nor: true });
      for (const i of q.list) { p.stamp[i] = frame; const key = cell(p.out[i * 3], p.out[i * 3 + 1], p.out[i * 3 + 2]), g = grid.get(key); if (g) g.push(q.k, i); else grid.set(key, [q.k, i]); }
    }
    for (const { what, part, o } of pts) for (let i = 0; i < o.length; i += 3) {
      const x = o[i], y = o[i + 1], z = o[i + 2]; let any = false; bests.fill(0.0009); points.fill(-1);
      for (let n = 0; n < 3 && !any; n++) for (let u = -n; u <= n; u++) for (let v = -n; v <= n; v++) for (let w = -n; w <= n; w++) {
        const g = grid.get(cell(x + u * CELL, y + v * CELL, z + w * CELL)); if (!g) continue;
        for (let j = 0; j < g.length; j += 2) { const k = g[j], P = prims[k].out, e = g[j + 1] * 3, dx = P[e] - x, dy = P[e + 1] - y, dz = P[e + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < bests[k]) { bests[k] = d; points[k] = g[j + 1]; any = true; } }
      }
      // Each surface's own nearest place, and of those the nearest: a screen lies a millimetre before the wall behind it.
      let d = 0.03, name = '', from = -1; for (let k = 0; k < prims.length; k++) if (points[k] >= 0) { const e = surface(prims[k], points[k], x, y, z); if (Math.abs(e) < Math.abs(d)) { d = e; name = prims[k].name; from = k; away[0] = off[0]; away[1] = off[1]; away[2] = off[2]; } }
      if (more) { const e = more(x, y, z); if (e < d) { d = e; name = 'beside him'; from = -1; } }
      if (what === 'hand') { const n = part[i / 3]; res.near[n] = Math.min(res.near[n] ?? 9, d); }
      if (d < -0.0005) inside.push({ what, name, k: from, d: -d * 1000, at: [x, y, z], away: [...away] }); else if (what === 'hand') res.gap = Math.min(res.gap, d);
    }
    // The nearest surface can be misread round a sharp corner, so the deepest points are counted round once more: how
    // often the whole of that surface goes about the point.
    inside.sort((a, b) => b.d - a.d); full.clear(); let tries = 0;
    for (const q of inside) {
      if (q.d <= res[q.what]) continue;
      if (q.d > 2 && q.k >= 0 && !(tries++ < 60 && about(rig, mats, shapes, q.k, q.at))) continue;
      res[q.what] = q.d; res.in = `${q.what} in ${q.name}`; res.at = q.at; res.away = q.away; if (q.what === 'hand') res.gap = Math.min(res.gap, -q.d / 1000);
    }
    // The pocket is thinner than a finger tip: nothing of a hand that is behind its front may come out before it.
    const k = prims.findIndex(q => q.name === 'V3_pocket' && !(ignore && ignore.test(q.name)));
    if (k >= 0) {
      const P = skinned(fig, rig, prims[k].p, new Float64Array(prims[k].p.pos.length), { mats, shape: shapes.V3_pocket }), front = new Map(), W = 0.008, key = (x, y) => Math.round(x / W) * 1000 + Math.round(y / W);
      for (let i = 0; i < P.length; i += 3) for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) { const c = key(P[i] + u * W, P[i + 1] + v * W); front.set(c, Math.max(front.get(c) ?? -9, P[i + 2])); }
      for (const q of probes[s]) if (q.what === 'hand') { const o = prims[q.k].out, p = prims[q.k].p; for (const i of q.list) { const z = front.get(key(o[i * 3], o[i * 3 + 1])), b = rig.WP[main(p, i)], zb = front.get(key(b[0], b[1])); if (z !== undefined && zb !== undefined && b[2] < zb && (o[i * 3 + 2] - z) * 1000 > res.hand) { res.hand = (o[i * 3 + 2] - z) * 1000; res.in = 'hand before V3_pocket'; res.at = [o[i * 3], o[i * 3 + 1], o[i * 3 + 2]]; res.away = [0, 0, -1]; } } }
    }
    // A thin cloth has an inside too: no bone of the hand may pass through any surface.
    const seen = new Set();
    for (const [u, v] of segs[s]) {
      const a = rig.WP[u], e = rig.WP[v], n = Math.max(1, Math.ceil(Math.hypot(e[0] - a[0], e[1] - a[1], e[2] - a[2]) / 0.015)); seen.clear();
      for (let i = 0; i <= n && !res.through; i++) for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) {
        const f = i / n, g = grid.get(cell(a[0] + (e[0] - a[0]) * f + x * CELL, a[1] + (e[1] - a[1]) * f + y * CELL, a[2] + (e[2] - a[2]) * f + z * CELL)); if (!g) continue;
        for (let j = 0; j < g.length; j += 2) { const p = prims[g[j]]; for (const t of p.ring[g[j + 1]]) { const key = g[j] * 1e6 + t; if (seen.has(key)) continue; seen.add(key); const A = p.p.idx[t], B = p.p.idx[t + 1], C = p.p.idx[t + 2]; if (p.stamp[A] === frame && p.stamp[B] === frame && p.stamp[C] === frame && crosses(a, e, p.out, A * 3, B * 3, C * 3)) res.through = `${names[v]} through ${p.name}`; } }
      }
    }
    return res;
  }
  const full = new Map();
  function about(rig, mats, shapes, k, [x, y, z]) {
    const p = prims[k].p; if (!full.has(k)) full.set(k, skinned(fig, rig, p, new Float64Array(p.pos.length), { mats, shape: prims[k].p === p && fig.meshes[prims[k].name].length === 1 && shapes[prims[k].name]?.length === p.pos.length ? shapes[prims[k].name] : null })); const P = full.get(k); let w = 0;
    for (let t = 0; t < p.idx.length; t += 3) {
      const a = p.idx[t] * 3, b = p.idx[t + 1] * 3, c = p.idx[t + 2] * 3, ax = P[a] - x, ay = P[a + 1] - y, az = P[a + 2] - z, bx = P[b] - x, by = P[b + 1] - y, bz = P[b + 2] - z, cx = P[c] - x, cy = P[c + 1] - y, cz = P[c + 2] - z;
      const la = Math.sqrt(ax * ax + ay * ay + az * az), lb = Math.sqrt(bx * bx + by * by + bz * bz), lc = Math.sqrt(cx * cx + cy * cy + cz * cz);
      w += Math.atan2(ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx), la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb);
    }
    return Math.abs(w) / (2 * Math.PI) > 0.5;
  }
  // The signed distance to the triangles round the nearest point of a surface.
  function surface(q, i, x, y, z) {
    let best = 1e9, sign = 1, sure = 0, edge = 0; const P = q.out, N = q.nor;
    for (const t of q.ring[i]) {
      const a = q.p.idx[t] * 3, b = q.p.idx[t + 1] * 3, c = q.p.idx[t + 2] * 3;
      // The edge where his own sleeve begins: which side of it a point is on says nothing.
      if (q.stamp[a / 3] !== frame || q.stamp[b / 3] !== frame || q.stamp[c / 3] !== frame) return 0.05;
      const [u, v, w] = closest(P, a, b, c, x, y, z), dx = x - (P[a] * u + P[b] * v + P[c] * w), dy = y - (P[a + 1] * u + P[b + 1] * v + P[c + 1] * w), dz = z - (P[a + 2] * u + P[b + 2] * v + P[c + 2] * w), d = dx * dx + dy * dy + dz * dz;
      if (d > best + 1e-9) continue;
      // On an edge, the side that faces the point the squarest says whether it is in or out.
      const n0 = N[a] * u + N[b] * v + N[c] * w, n1 = N[a + 1] * u + N[b + 1] * v + N[c + 1] * w, n2 = N[a + 2] * u + N[b + 2] * v + N[c + 2] * w, e = (dx * n0 + dy * n1 + dz * n2) / Math.hypot(n0, n1, n2);
      if (d < best - 1e-9 || Math.abs(e) > sure) { sign = e; sure = Math.abs(e); edge = (u < 1e-6 || q.rim[a / 3]) && (v < 1e-6 || q.rim[b / 3]) && (w < 1e-6 || q.rim[c / 3]) && (u < 1e-6 || v < 1e-6 || w < 1e-6); } if (d <= best) { off[0] = -dx; off[1] = -dy; off[2] = -dz; best = d; }
    }
    // Past a rim there is no inside.
    return edge ? Math.sqrt(best) : Math.sign(sign || 1) * Math.sqrt(best);
  }
  return { look, points: probes };
}
// The nearest point of a triangle, as its three shares (Ericson, Real-Time Collision Detection 5.1.5).
function closest(P, a, b, c, x, y, z) {
  const ax = P[a], ay = P[a + 1], az = P[a + 2], e0 = P[b] - ax, e1 = P[b + 1] - ay, e2 = P[b + 2] - az, f0 = P[c] - ax, f1 = P[c + 1] - ay, f2 = P[c + 2] - az;
  const d1 = e0 * (x - ax) + e1 * (y - ay) + e2 * (z - az), d2 = f0 * (x - ax) + f1 * (y - ay) + f2 * (z - az); if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const d3 = e0 * (x - P[b]) + e1 * (y - P[b + 1]) + e2 * (z - P[b + 2]), d4 = f0 * (x - P[b]) + f1 * (y - P[b + 1]) + f2 * (z - P[b + 2]); if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [1 - v, v, 0]; }
  const d5 = e0 * (x - P[c]) + e1 * (y - P[c + 1]) + e2 * (z - P[c + 2]), d6 = f0 * (x - P[c]) + f1 * (y - P[c + 1]) + f2 * (z - P[c + 2]); if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [1 - w, 0, w]; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return [0, 1 - w, w]; }
  const k = 1 / (va + vb + vc); return [1 - vb * k - vc * k, vb * k, vc * k];
}
function crosses(p, q, P, a, b, c) {
  const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], e0 = P[b] - P[a], e1 = P[b + 1] - P[a + 1], e2 = P[b + 2] - P[a + 2], f0 = P[c] - P[a], f1 = P[c + 1] - P[a + 1], f2 = P[c + 2] - P[a + 2];
  const hx = dy * f2 - dz * f1, hy = dz * f0 - dx * f2, hz = dx * f1 - dy * f0, det = e0 * hx + e1 * hy + e2 * hz; if (Math.abs(det) < 1e-14) return false;
  const sx = p[0] - P[a], sy = p[1] - P[a + 1], sz = p[2] - P[a + 2], u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) return false;
  const qx = sy * e2 - sz * e1, qy = sz * e0 - sx * e2, qz = sx * e1 - sy * e0, v = (dx * qx + dy * qy + dz * qz) / det; if (v < 0 || u + v > 1) return false;
  const t = (f0 * qx + f1 * qy + f2 * qz) / det; return t > 0 && t < 1;
}
export const HEADS = { hood: ['V3_hood_up', 'V3_head_void'], 'hood down': ['V3_hood_down', 'V3_head_void_full'], tv: ['V3_hood_down', 'V3_head_tv', 'V3_head_tv_neck', 'V3_head_tv_antennas'], 'tv in its hood': ['V3_hood_up_tv', 'V3_head_tv', 'V3_head_tv_neck'], emoji: ['V3_hood_down', 'V3_head_emoji', 'V3_socket'], visor: ['V3_hood_down', 'V3_head_helmet', 'V3_head_visor', 'V3_head_visor_face', 'V3_socket'], mosaic: ['V3_hood_up', 'V3_head_toy', 'V3_head_toy_neck'] };
export const CLOTHES = ['V3_body', 'V3_hoodie', 'V3_pocket', 'V3_pants', 'V3_cargo_l', 'V3_cargo_r', 'V3_flap_l', 'V3_flap_r'];
