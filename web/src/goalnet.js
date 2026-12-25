// The mini goal's net in the keeper's corner: a fine knotted square mesh hung from the frame (entry.py builds the frame
// and says where its stays run, META.goal_net): the back from stay to stay with a little sag, and a side panel under
// each stay. One texture, two materials' worth of draws.
import * as THREE from 'three';
import { penOf } from './pure/pen.js';

function netTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = penOf(c);
  g.strokeStyle = g.fillStyle = 'rgba(245,245,240,0.95)'; g.lineWidth = 8; g.lineCap = 'round';
  for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
  for (let x = 0; x <= 256; x += 64) for (let y = 0; y <= 256; y += 64) { g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function makeGoalNet(scene, meta) {
  const G = meta.goal_net;
  if (!G) return null;
  const T = (x, y, z) => new THREE.Vector3(x, z, -y), MESH = 0.1;
  const [p0, p1, p2, p3] = G.stay;
  // The stay's curve (x, z) at t from the top corner (0) to the floor (1).
  const stay = t => [0, 1].map(i => (1 - t) ** 3 * p0[i] + 3 * (1 - t) ** 2 * t * p1[i] + 3 * (1 - t) * t * t * p2[i] + t ** 3 * p3[i]);
  // Distance along the stay from its top, so the mesh's squares stay square down the curve.
  const L = [0];
  for (let k = 1; k <= 40; k++) { const [a, b] = stay((k - 1) / 40), [c, d] = stay(k / 40); L.push(L[k - 1] + Math.hypot(c - a, d - b)); }
  const along = t => { const f = t * 40, k = Math.min(39, Math.floor(f)); return L[k] + (L[k + 1] - L[k]) * (f - k); };
  const mat = new THREE.MeshBasicMaterial({ map: netTexture(), transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, depthWrite: false, fog: true, color: 0xe2e2df });
  const group = new THREE.Group(); group.name = 'goal_net';
  // The back: across from stay to stay, down the stays' curve, sagging a little between them.
  const back = new THREE.PlaneGeometry(1, 1, 12, 10), p = back.attributes.position, uv = back.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const s = uv.getX(i), t = 1 - uv.getY(i), y = G.y0 + (G.y1 - G.y0) * s, [x, z] = stay(t);
    const sag = 0.035 * Math.sin(Math.PI * s) * Math.sin(Math.PI * Math.min(1, t * 1.1));
    const v = T(x + sag, y, z - sag * 0.6); p.setXYZ(i, v.x, v.y, v.z);
    uv.setXY(i, s * (G.y1 - G.y0) / MESH, along(t) / MESH);
  }
  back.computeVertexNormals();
  group.add(new THREE.Mesh(back, mat));
  // Each side: the area under its stay, from the post back to the floor frame.
  for (const y of [G.y0, G.y1]) {
    const V = [], U = [], N = 8;
    const tri = (a, b, c) => { for (const q of [a, b, c]) { const v = T(q[0], y, q[1]); V.push(v.x, v.y, v.z); U.push(q[0] / MESH, q[1] / MESH); } };
    for (let k = 0; k < N; k++) {
      const [x0, z0] = stay(k / N), [x1, z1] = stay((k + 1) / N);
      tri([x0, 0.014], [x1, 0.014], [x1, z1]); tri([x0, 0.014], [x1, z1], [x0, z0]);
    }
    // The strip between the post and where the stay leaves it.
    tri([G.front, 0.014], [p0[0], 0.014], [p0[0], p0[1]]); tri([G.front, 0.014], [p0[0], p0[1]], [G.front, G.h - 0.02]);
    const side = new THREE.BufferGeometry();
    side.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); side.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    group.add(new THREE.Mesh(side, mat));
  }
  scene.add(group);
  return group;
}
