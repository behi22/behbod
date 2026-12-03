// Run in the page (p.evaluate(require('./pagegap'))) for the clearance checks: __now gives meshes' triangles where they
// are now, skinned, in the room's axes; __gap how close two sets of them come.
module.exports = async () => {
  const THREE = await import('three');
  const v = new THREE.Vector3();
  // Items are objects, or names: 'V3_hoodie/lowerarm_r+hand_r' keeps the triangles carried mostly by those bones, '!'
  // before them the rest. Only meshes drawn now count; `keep` picks a group's parts.
  window.__now = (items, keep = () => true) => {
    const out = [];
    for (const it of items) {
      const [n, by] = typeof it === 'string' ? it.split('/') : [null, null], not = by?.startsWith('!'), bones = by?.replace('!', '').split('+');
      (n ? __loft.scene.getObjectByName(n) : it)?.traverse(o => {
        if (!o.isMesh || !keep(o) || (!n && !o.visible)) return;
        if (!n) for (let x = o.parent; x; x = x.parent) if (!x.visible) return;
        out.push([o, bones, not]);
      });
    }
    return out.map(([o, bones, not]) => {
      const P = o.geometry.attributes.position, pos = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); pos.set([v.x, v.y, v.z], i * 3); }
      let index = o.geometry.index ? o.geometry.index.array : Uint32Array.from({ length: P.count }, (_, i) => i);
      if (bones) {
        const SI = o.geometry.attributes.skinIndex, SW = o.geometry.attributes.skinWeight, ids = new Set(bones.map(b => o.skeleton.bones.findIndex(x => x.name === b)));
        const mine = i => { let w = 0; for (let c = 0; c < 4; c++) if (ids.has(SI.getComponent(i, c))) w += SW.getComponent(i, c); return (w > 0.5) !== not; };
        const kept = [];
        for (let t = 0; t < index.length; t += 3) if (mine(index[t]) && mine(index[t + 1]) && mine(index[t + 2])) kept.push(index[t], index[t + 1], index[t + 2]);
        index = kept;
      }
      return { pos, index };
    });
  };
  // The least distance from a point of one set to a triangle of the other, both ways, up to `reach` (surfaces that cross
  // come out near 0). Only triangles near the other set are filed, in cells of the reach's size.
  const tri = new THREE.Triangle(), q = new THREE.Vector3();
  const boxOf = (M, r) => { const bx = new THREE.Box3(); for (const m of M) for (let i = 0; i < m.pos.length; i += 3) bx.expandByPoint(v.fromArray(m.pos, i)); return bx.expandByScalar(r); };
  window.__gap = (A, B, reach = 0.006) => {
    let best = reach;
    const cellOf = x => Math.floor(x / reach), key = (i, j, k) => (i * 73856093) ^ (j * 19349663) ^ (k * 83492791);
    for (const [P, Q] of [[A, B], [B, A]]) {
      const grid = new Map(), near = boxOf(P, reach), lo = new THREE.Vector3(), hi = new THREE.Vector3(), tb = new THREE.Box3();
      for (const m of Q) {
        for (let t = 0; t < m.index.length; t += 3) {
          lo.set(Infinity, Infinity, Infinity); hi.set(-Infinity, -Infinity, -Infinity);
          for (let c = 0; c < 3; c++) { v.fromArray(m.pos, m.index[t + c] * 3); lo.min(v); hi.max(v); }
          if (!near.intersectsBox(tb.set(lo, hi))) continue;
          for (let i = cellOf(lo.x); i <= cellOf(hi.x); i++) for (let j = cellOf(lo.y); j <= cellOf(hi.y); j++) for (let k = cellOf(lo.z); k <= cellOf(hi.z); k++) {
            const kk = key(i, j, k);
            if (!grid.has(kk)) grid.set(kk, []);
            grid.get(kk).push(m, t);
          }
        }
      }
      for (const m of P) for (let i = 0; i < m.pos.length; i += 3) {
        v.fromArray(m.pos, i);
        const ci = cellOf(v.x), cj = cellOf(v.y), ck = cellOf(v.z);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
          const list = grid.get(key(ci + a, cj + b, ck + c));
          if (!list) continue;
          for (let n = 0; n < list.length; n += 2) {
            const o = list[n], t = list[n + 1];
            tri.a.fromArray(o.pos, o.index[t] * 3); tri.b.fromArray(o.pos, o.index[t + 1] * 3); tri.c.fromArray(o.pos, o.index[t + 2] * 3);
            best = Math.min(best, tri.closestPointToPoint(v, q).distanceTo(v));
          }
        }
      }
    }
    return best;
  };
};
