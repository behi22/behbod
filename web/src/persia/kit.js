import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The house's light is baked, so these pieces carry theirs in vertex colours: one plain material, one mesh each.
let shared = null;
export function paperMaterial() {
  shared ||= new THREE.MeshBasicMaterial({ vertexColors: true });
  return shared;
}

const L = new THREE.Vector3(0.3, 1, 0.45).normalize();
// A soft light from above and a little from the room; with `floor`, a contact shadow within `reach` above it.
export function soft(n, p, o = {}) {
  const sky = 0.5 + 0.5 * n.y, key = Math.max(0, n.dot(o.light || L));
  let k = (o.ambient ?? 0.5) + (o.sky ?? 0.26) * sky + (o.key ?? 0.2) * key;
  if (o.floor !== undefined) k *= 1 - (o.ao ?? 0.25) * Math.max(0, 1 - (p.y - o.floor) / (o.reach ?? 0.12));
  return k;
}

// The geometry must be non-indexed; `color` may be a function of normal and position.
const _n = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
export function paint(geo, color, light = soft, o = {}) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count, out = new Float32Array(n * 3);
  const base = typeof color === 'function' ? null : new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    _n.fromBufferAttribute(nor, i); _p.fromBufferAttribute(pos, i);
    const c = base || _c.set(color(_n, _p));
    const k = light(_n, _p, o);
    out[i * 3] = c.r * k; out[i * 3 + 1] = c.g * k; out[i * 3 + 2] = c.b * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return geo;
}

// Every part the same shape of data (positions, normals, colours; no index, no uv), so they merge into one.
function plain(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
  g.clearGroups();
  return g;
}

// A builder for one piece: parts are placed with a matrix, painted, and merged into one mesh at the end.
export function makeKit(defaults = {}) {
  const parts = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), t = new THREE.Vector3();
  function add(geo, color, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], light, ...o } = {}) {
    const g = plain(geo);
    m4.compose(t.set(...at), q.setFromEuler(e.set(...rot)), s.set(...(typeof scale === 'number' ? [scale, scale, scale] : scale)));
    g.applyMatrix4(m4);
    paint(g, color, light || defaults.light || soft, { ...defaults, ...o });
    parts.push(g);
    return g;
  }
  return {
    add,
    box: (w, h, d, color, o) => add(new THREE.BoxGeometry(w, h, d), color, o),
    cyl: (r0, r1, h, color, o = {}) => add(new THREE.CylinderGeometry(r0, r1, h, o.seg || 16, 1, !!o.open), color, o),
    ball: (r, color, o = {}) => add(new THREE.SphereGeometry(r, o.seg || 12, o.rings || 8), color, o),
    lathe: (pts, color, o = {}) => add(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), o.seg || 20), color, o),
    geometry() { const g = mergeGeometries(parts); parts.forEach(p => p.dispose()); parts.length = 0; return g; },
    mesh(material = paperMaterial()) { const m = new THREE.Mesh(this.geometry(), material); m.matrixAutoUpdate = false; return m; },
  };
}
