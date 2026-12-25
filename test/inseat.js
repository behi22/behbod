// How deep he is in what he sits on, in millimetres: the points of his clothes and hands that lie inside something of the
// house, by how often a line from each comes out of it (three ways, two must agree), and how far the nearest surface is.
module.exports = () => {
  const L = window.__loft, V = L.me.root.position.constructor, hip = new V().setFromMatrixPosition(L.me.bones.pelvis.matrixWorld), R = 1.1, tris = [], a = new V(), b = new V(), c = new V();
  const mine = new Set(); L.me.root.traverse(o => mine.add(o)); for (const k of ['pishi', 'jessi', 'bh22']) L.creatures?.[k]?.root?.traverse?.(o => mine.add(o));
  const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  L.scene.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || mine.has(o) || !shown(o) || !o.geometry.attributes.position || o.geometry.isInstancedBufferGeometry) return;
    const m = [].concat(o.material)[0]; if (!m || (m.isShaderMaterial && !/^nard_/.test(o.name)) || (m.transparent && !/^nard_(backs|panes)/.test(o.name)) || m.visible === false || m.colorWrite === false) return;
    const g = o.geometry, P = g.attributes.position, I = g.index, n = I ? I.count : P.count, mats = o.isInstancedMesh ? [...Array(o.count).keys()].map(i => { const M = o.matrixWorld.clone(); o.getMatrixAt(i, M); return M.premultiply(o.matrixWorld); }) : [o.matrixWorld];
    if (!g.boundingSphere) g.computeBoundingSphere();
    for (const M of mats) {
      const s = g.boundingSphere.clone().applyMatrix4(M); if (s.center.distanceTo(hip) > s.radius + R) continue;
      for (let i = 0; i < n; i += 3) {
        const [x, y, z] = [0, 1, 2].map(k => (I ? I.getX(i + k) : i + k)); a.fromBufferAttribute(P, x).applyMatrix4(M); b.fromBufferAttribute(P, y).applyMatrix4(M); c.fromBufferAttribute(P, z).applyMatrix4(M);
        if ([['x'], ['y'], ['z']].some(([k]) => Math.min(a[k], b[k], c[k]) > hip[k] + R || Math.max(a[k], b[k], c[k]) < hip[k] - R)) continue;
        tris.push([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, o.name]);
      }
    }
  });
  const hits = (p, d) => { let w = 0; for (const t of tris) {
    const ex = t[3] - t[0], ey = t[4] - t[1], ez = t[5] - t[2], fx = t[6] - t[0], fy = t[7] - t[1], fz = t[8] - t[2], hx = d.y * fz - d.z * fy, hy = d.z * fx - d.x * fz, hz = d.x * fy - d.y * fx, det = ex * hx + ey * hy + ez * hz; if (Math.abs(det) < 1e-12) continue;
    const sx = p.x - t[0], sy = p.y - t[1], sz = p.z - t[2], u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) continue;
    const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (d.x * qx + d.y * qy + d.z * qz) / det; if (v < 0 || u + v > 1) continue;
    if ((fx * qx + fy * qy + fz * qz) / det > 1e-5) w += det > 0 ? -1 : 1; } return w; };
  const ways = [new V(0.13, 0.97, 0.21).normalize(), new V(0.93, 0.31, -0.19).normalize(), new V(-0.27, 0.35, 0.9).normalize()], near = (p, t) => {
    a.set(t[0], t[1], t[2]); b.set(t[3], t[4], t[5]); c.set(t[6], t[7], t[8]); const T = near.T || (near.T = new L.camera.position.constructor()); let best = Infinity; const n = b.clone().sub(a).cross(c.clone().sub(a)); if (n.lengthSq() > 1e-16) { n.normalize(); const d = n.dot(p.clone().sub(a)), q = T.copy(p).addScaledVector(n, -d); const ok = [[a, b], [b, c], [c, a]].every(([s, e]) => e.clone().sub(s).cross(q.clone().sub(s)).dot(n) >= -1e-9); if (ok) best = Math.abs(d); }
    for (const [s, e] of [[a, b], [b, c], [c, a]]) { const g = e.clone().sub(s), k = Math.max(0, Math.min(1, p.clone().sub(s).dot(g) / Math.max(1e-12, g.lengthSq()))); best = Math.min(best, p.distanceTo(s.clone().addScaledVector(g, k))); } return best; };
  const out = { tested: { body: 0, legs: 0, hands: 0 } }; const p = new V();
  L.me.root.traverse(o => {
    if (!o.isSkinnedMesh || !shown(o)) return; const part = /hoodie|coat|jacket|shirt|top/i.test(o.name) ? 'body' : /trouser|pant|jean|leg/i.test(o.name) ? 'legs' : /V3_body/.test(o.name) ? 'hands' : null; if (!part) return;
    const P = o.geometry.attributes.position, step = Math.max(1, Math.floor(P.count / 900));
    for (let i = 0; i < P.count; i += step) { o.getVertexPosition(i, p); p.applyMatrix4(o.matrixWorld); if (p.distanceTo(hip) > R - 0.15) continue; out.tested[part]++;
      if (ways.filter(d => hits(p, d) > 0).length < 2) continue; let d = Infinity, w = ''; for (const t of tris) { const e = near(p, t); if (e < d) { d = e; w = t[9]; } }
      const at = out[part] || (out[part] = { mm: 0, points: 0, of: '' }); at.points++; if (d * 1000 > at.mm) { at.mm = +(d * 1000).toFixed(1); at.of = w; at.at = p.toArray().map(v => +v.toFixed(2)); } }
  });
  return { tris: tris.length, ...out };
};
