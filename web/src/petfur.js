import * as THREE from 'three';

// What of her a hand lies on, and what it only keeps out of (her tail gives way).
const BODY = /^(hips|spine|chest|neck|head)/, LIMBS = /^(shoulder|arm|forearm|wrist|paw|thigh|shin|hock|foot)/, EARS = /^ear/;
// One point of her coat for every so many metres (of her ears, which are too thin to have an inside, more, and `THIN` round
// each is ear), how far round a place its points still tell where the fur is, and how
// far over her bones one is surely still in her.
const EVERY = 0.0105, FINE = 0.006, THIN = 0.0065, ROUND = 0.011, NEAR = 0.075, INSIDE = 0.025, STEP = 0.008;

// Her coat as something to be touched: a scatter of its own points, moved with her bones as the graphics card moves them.
//   now(): where all of it is, once a frame; near(at, r): from here on only what is within `r` of that place is asked
//   off(x, y, z): how far outside her fur that is (metres; inside, less than 0); `normal`: the way out of her there
//   top(at, way, out): her fur along `way` from `at`, wherever that is in her: on her back, or on her belly when she lies
//   on that, whatever paw is over it; gives how far that is
export function makeFur(mesh) {
  const { position: P, normal: N, skinIndex: J, skinWeight: W } = mesh.geometry.attributes, bones = mesh.skeleton.bones, taken = new Set(), pick = [], limbs = [], ears = [];
  const v = new THREE.Vector3(), M = new THREE.Matrix4();
  for (let i = 0; i < P.count; i++) {
    let b = 0; for (let k = 1; k < 4; k++) if (W.getComponent(i, k) > W.getComponent(i, b)) b = k;
    const name = bones[J.getComponent(i, b)].name, on = BODY.test(name) ? pick : LIMBS.test(name) ? limbs : EARS.test(name) ? ears : null;
    if (!on) continue;
    v.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix);
    const cell = [v.x, v.y, v.z].map(c => Math.round(c / (on === ears ? FINE : EVERY))).join();
    if (!taken.has(cell)) { taken.add(cell); on.push(i); }
  }
  const trunk = pick.length, solid = trunk + limbs.length; pick.push(...limbs, ...ears);
  const n = pick.length, at = new Float32Array(n * 3), out = new Float32Array(n * 3), J4 = new Uint16Array(n * 4), W4 = new Float32Array(n * 4);
  pick.forEach((i, j) => {
    v.fromBufferAttribute(P, i).applyMatrix4(mesh.bindMatrix).toArray(at, j * 3); v.fromBufferAttribute(N, i).transformDirection(mesh.bindMatrix).toArray(out, j * 3);
    for (let k = 0; k < 4; k++) { J4[j * 4 + k] = J.getComponent(i, k); W4[j * 4 + k] = W.getComponent(i, k); }
  });
  const used = [...new Set(J4)], mats = bones.map(() => new Float64Array(16)), all = new Float64Array(n * 6), p = new Float64Array(n * 3), q = new Float64Array(n * 3), normal = new THREE.Vector3();
  let m = 0, own = 0, full = 0;
  function now() {
    for (const b of used) M.multiplyMatrices(bones[b].matrixWorld, mesh.skeleton.boneInverses[b]).toArray(mats[b]);
    for (let j = 0; j < n; j++) {
      const a = at[j * 3], b = at[j * 3 + 1], c = at[j * 3 + 2], d = out[j * 3], e = out[j * 3 + 1], f = out[j * 3 + 2];
      let x = 0, y = 0, z = 0, s = 0, t = 0, u = 0;
      for (let k = j * 4; k < j * 4 + 4; k++) {
        const w = W4[k]; if (!w) continue;
        const g = mats[J4[k]];
        x += w * (g[0] * a + g[4] * b + g[8] * c + g[12]); y += w * (g[1] * a + g[5] * b + g[9] * c + g[13]); z += w * (g[2] * a + g[6] * b + g[10] * c + g[14]);
        s += w * (g[0] * d + g[4] * e + g[8] * f); t += w * (g[1] * d + g[5] * e + g[9] * f); u += w * (g[2] * d + g[6] * e + g[10] * f);
      }
      const l = Math.hypot(s, t, u) || 1, o = j * 6;
      all[o] = x; all[o + 1] = y; all[o + 2] = z; all[o + 3] = s / l; all[o + 4] = t / l; all[o + 5] = u / l;
    }
  }
  function near(about, r) {
    m = own = full = 0;
    for (let o = 0; o < n * 6; o += 6) {
      if ((all[o] - about.x) ** 2 + (all[o + 1] - about.y) ** 2 + (all[o + 2] - about.z) ** 2 > r * r) continue;
      if (o < trunk * 6) own++;
      if (o < solid * 6) full++;
      const k = m++ * 3;
      p[k] = all[o]; p[k + 1] = all[o + 1]; p[k + 2] = all[o + 2]; q[k] = all[o + 3]; q[k + 1] = all[o + 4]; q[k + 2] = all[o + 5];
    }
  }
  // The planes of the points nearest to it, each the less the further it is than the nearest one.
  function off(x, y, z, round = ROUND, all = true) {
    const last = (all ? full : own) * 3;
    let best = Infinity, ear = Infinity;
    if (all) for (let o = full * 3; o < m * 3; o += 3) { const d = (p[o] - x) ** 2 + (p[o + 1] - y) ** 2 + (p[o + 2] - z) ** 2; if (d < ear) ear = d; }
    ear = Math.sqrt(ear) - THIN;
    for (let o = 0; o < last; o += 3) { const d = (p[o] - x) ** 2 + (p[o + 1] - y) ** 2 + (p[o + 2] - z) ** 2; if (d < best) best = d; }
    if (best > NEAR * NEAR) return normal.set(0, 1, 0), Math.min(1, Math.sqrt(best), ear);
    let sum = 0, whole = 0, a = 0, b = 0, c = 0; const wide = round * round, most = best + 6 * wide;
    for (let o = 0; o < last; o += 3) {
      const dx = x - p[o], dy = y - p[o + 1], dz = z - p[o + 2], d = dx * dx + dy * dy + dz * dz;
      if (d > most) continue;
      const w = Math.exp((best - d) / wide);
      whole += w; sum += w * (dx * q[o] + dy * q[o + 1] + dz * q[o + 2]); a += w * q[o]; b += w * q[o + 1]; c += w * q[o + 2];
    }
    normal.set(a, b, c).normalize();
    return Math.min(sum / whole, ear);
  }
  function top(from, way, to) {
    const out = high => { to.copy(from).addScaledVector(way, high); return off(to.x, to.y, to.z, ROUND, false) >= 0; };
    let low = INSIDE, high = low + STEP;
    while (!out(high) && high < 0.2) { low = high; high += STEP; }
    for (let i = 0; i < 6; i++) { const mid = (low + high) / 2; if (out(mid)) high = mid; else low = mid; }
    out(high);
    return high;
  }
  return { now, near, off, top, normal };
}
