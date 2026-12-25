import * as THREE from 'three';
import { piece, mesh, sph, PAINT } from './shapes.js';

// Pishi's toy, a grey felt mouse with pink-lined ears, a stitched back and a braided cotton tail: 7 cm of it, 3 wide,
// nose along +z, sitting on y = 0.
const grain = (x, y, z) => { const n = Math.sin(x * 9100 + y * 5300) * Math.sin(y * 7700 - z * 8300) * Math.sin(z * 6100 + x * 4700); return n; };
const grey = (x, y, z) => new THREE.Color('#99938c').multiplyScalar(0.92 + 0.16 * grain(x, y, z) + 0.05 * Math.sin(x * 700 + z * 430));
const TAIL = -0.0341, NOSE = 0.0345;

// Its cross-section `z` along it: half as wide, and as high; a round body that runs out to the nose.
function girth(z) {
  const egg = Math.sqrt(Math.max(0, 1 - ((z + 0.008) / 0.0262) ** 2)), k = Math.min(1, Math.max(0, (z + 0.005) / 0.036));
  const r = z > 0.031 ? Math.sqrt(Math.max(0, 1 - ((z - 0.031) / 0.0036) ** 2)) * 0.0036 : 0.0135 - 0.0099 * k, cone = z < -0.005 ? 0 : 1;
  const p = 6, soft = (a, b) => (a ** p + b ** p) ** (1 / p);
  return [soft(0.0155 * egg, r * cone), soft(0.026 * egg, (0.012 - 0.0035 * k + r) * cone)];
}
function skin() {
  const N = 40, M = 30, at = [], index = [];
  for (let i = 0; i <= N; i++) {
    const z = TAIL + (NOSE - TAIL) * (0.5 - 0.5 * Math.cos(Math.PI * i / N)), [w, h] = i % N ? girth(z) : [0, 0.018];
    for (let j = 0; j < M; j++) {
      const a = j / M * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), low = i % N ? 0.004 * Math.max(0, 1 - w / 0.012) : 0.009;
      // Round on top, flatter where it sits.
      const y = low + (h - low) * (0.5 + 0.5 * c), f = 1 + 0.012 * grain(s, z * 90, c);
      at.push(w * Math.sign(s) * Math.abs(s) ** (c < 0 ? 0.72 : 1) * f, i % N ? y : 0.009, z);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M; if (i) index.push(a, b, a + M); if (i < N - 1) index.push(b, b + M, a + M); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
// A round ear: a thin cup with a rolled rim, felt outside and pink inside.
function ear(side) {
  const v = (r, y) => new THREE.Vector2(r, y), back = [v(0, -0.0012), v(0.0045, -0.001), v(0.0072, 0.0002), v(0.0081, 0.0014), v(0.008, 0.0021), v(0.0072, 0.002)], inside = [v(0.0072, 0.002), v(0.0062, 0.0011), v(0.004, 0.0003), v(0, 0)];
  const at = [side * 0.0088, 0.0262, 0.0072], turn = [1.18, 0, -side * 0.36];
  return [piece(new THREE.LatheGeometry(back, 28), grey, at, turn), piece(new THREE.LatheGeometry(inside, 28), (x, y, z) => new THREE.Color('#dba6a2').multiplyScalar(0.94 + 0.1 * grain(x, y, z)), at, turn)];
}
const thread = (points, r, color, n = 10, m = 6) => piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), n, r, m), color);

export function makeFeltMouse(scene) {
  const parts = [piece(skin(), grey), ...ear(1), ...ear(-1)];
  // The seam's stitches over its back, each a short slanted loop.
  for (let i = 0; i < 13; i++) {
    const z = -0.029 + i * 0.0043, top = girth(z)[1];
    parts.push(thread([[-0.0023, top - 0.0005, z - 0.0008], [0, top + 0.0004, z], [0.0023, top - 0.0005, z + 0.0008]], 0.00042, '#403c3a', 6, 5));
  }
  for (const s of [1, -1]) {
    parts.push(piece(sph(0.0023, 14, 10), '#0c0c0f', [s * 0.0049, 0.0134, 0.0213]), piece(sph(0.0005, 6, 5), '#f4f4f2', [s * 0.0062, 0.0149, 0.0225], [0, 0, 0], [1, 1, 1], 0));
    for (let k = -1; k < 2; k++) parts.push(thread([[s * 0.002, 0.0088 + k * 0.0011, 0.033], [s * 0.009, 0.0094 + k * 0.0019, 0.0352], [s * 0.0155, 0.0088 + k * 0.0032, 0.0338]], 0.00026, '#5a5552', 6, 4));
  }
  parts.push(piece(sph(0.0029, 14, 10), '#d77f8f', [0, 0.0091, 0.0348]));
  // Three cords twisted round each other, out of its back and curled on the floor beside it.
  const line = new THREE.CatmullRomCurve3([[0, 0.009, -0.031], [0.002, 0.0036, -0.043], [0.01, 0.0021, -0.056], [0.024, 0.0021, -0.062], [0.037, 0.0021, -0.055], [0.04, 0.0021, -0.041], [0.033, 0.0021, -0.031]].map(p => new THREE.Vector3(...p)));
  const frames = line.computeFrenetFrames(90);
  for (let c = 0; c < 3; c++) {
    const pts = frames.tangents.map((_, i) => { const a = i / 90 * Math.PI * 24 + c * Math.PI * 2 / 3; return line.getPointAt(i / 90).addScaledVector(frames.normals[i], Math.cos(a) * 0.00095).addScaledVector(frames.binormals[i], Math.sin(a) * 0.00095); });
    parts.push(piece(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 110, 0.00098, 5), '#dcd3c3'));
  }
  const m = mesh(parts, PAINT, scene);
  m.name = 'felt_mouse';
  return m;
}
