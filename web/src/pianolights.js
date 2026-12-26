// The real keys: 88 of them, each going down as it sounds, with a light on it. Drawn in three calls, whatever the song.
import * as THREE from 'three';
import { keyboard, isBlack, LOW } from './pure/pianokeys.js';

const WIDE = 1.36, DEEP = 0.16, TOP = 0.7635, BLACK_TOP = 0.7825, BED = 0.741, BLACK_DEEP = 0.098, GAP = 0.0009;
const DOWN = 0.055;                         // how far a key turns about its back end when it is struck, in radians
const COLS = keyboard();

// A box from its back end forward (y down from 0, z toward the player), its faces shaded as the lamp above would.
function block(w, deep, tall, shades) {
  const g = new THREE.BoxGeometry(w, tall, deep).translate(0, -tall / 2, deep / 2), n = g.attributes.normal, p = g.attributes.position, c = [];
  for (let i = 0; i < n.count; i++) {
    const v = n.getY(i) > 0.5 ? (p.getZ(i) < deep / 2 ? shades.back : shades.top) : n.getZ(i) > 0.5 ? (p.getY(i) < -tall / 2 ? shades.low : shades.front) : shades.side;
    c.push(...v);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return g;
}
const IVORY = { back: [0.42, 0.41, 0.39], top: [0.86, 0.84, 0.79], front: [0.66, 0.64, 0.6], low: [0.3, 0.29, 0.27], side: [0.24, 0.23, 0.22] };
const EBONY = { back: [0.012, 0.012, 0.014], top: [0.05, 0.05, 0.056], front: [0.028, 0.028, 0.032], low: [0.008, 0.008, 0.01], side: [0.016, 0.016, 0.018] };

const VERT = `attribute vec4 box; attribute vec4 tint; attribute float lift; varying vec2 vAt; varying vec4 vTint; varying vec2 vSize;
void main() {
  vAt = position.xy; vTint = tint; vSize = vec2(box.y - box.x, abs(box.w - box.z));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(mix(box.x, box.y, position.x), lift, mix(box.z, box.w, position.y), 1.0);
}`;
const FRAG = `varying vec2 vAt; varying vec4 vTint; varying vec2 vSize;
void main() {
  vec2 at = vAt * vSize, half_ = vSize * 0.5; float r = min(min(half_.x, half_.y), 0.006);
  vec2 q = abs(at - half_) - half_ + r; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  float a = clamp(0.5 - d / max(fwidth(d), 1e-5), 0.0, 1.0) * mix(0.35, 1.0, vAt.y);
  if (a * vTint.a < 0.003) discard;
  gl_FragColor = vec4(vTint.rgb * (1.0 + 0.35 * smoothstep(-0.0045, 0.0, d)), a * vTint.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// The slab and the short black keys the house was built with, taken out of its mesh where the 88 stand: every triangle that
// lies wholly in the box is folded away.
function clearOld(scene, box) {
  const p = new THREE.Vector3(), here = new THREE.Box3();
  let gone = 0;
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry.index || o.userData.piano88) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    if (!here.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).intersectsBox(box)) return;
    const { index, attributes: { position } } = o.geometry, inside = new Int8Array(position.count).fill(-1);
    const isIn = i => (inside[i] >= 0 ? inside[i] : (inside[i] = +box.containsPoint(p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld))));
    let was = gone;
    for (let i = 0; i < index.count; i += 3) if (isIn(index.getX(i)) && isIn(index.getX(i + 1)) && isIn(index.getX(i + 2))) { index.setX(i + 1, index.getX(i)); index.setX(i + 2, index.getX(i)); gone++; }
    if (gone > was) index.needsUpdate = true;
  });
  return gone;
}

export function makePianoLights({ scene, meta }) {
  const [px, py, z0] = meta.points.piano_seat, back = new THREE.Vector3(px, z0 + TOP, -(py + 0.47));
  scene.updateMatrixWorld(true);
  const cleared = clearOld(scene, new THREE.Box3(new THREE.Vector3(px - 0.7, z0 + 0.7374, back.z - 0.004), new THREE.Vector3(px + 0.7, z0 + 0.8, back.z + DEEP + 0.006)));
  const root = new THREE.Group(); root.name = 'piano_88'; root.position.copy(back);
  const w = WIDE / COLS.whites, mat = new THREE.MeshBasicMaterial({ name: 'M_Piano88', vertexColors: true });
  const sets = [false, true].map(black => {
    const list = COLS.keys.filter(k => k.black === black), tall = (black ? BLACK_TOP : TOP) - BED;
    const mesh = new THREE.InstancedMesh(block(black ? w * 0.52 : w - GAP, black ? BLACK_DEEP : DEEP, tall, black ? EBONY : IVORY), mat, list.length);
    mesh.name = black ? 'piano_blacks' : 'piano_whites'; mesh.userData.piano88 = true; mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);
    return { mesh, list, up: black ? BLACK_TOP - TOP : 0 };
  });
  const place = new Map(), k = new Float32Array(128), m4 = new THREE.Matrix4();
  for (const s of sets) s.list.forEach((key, i) => place.set(key.m, { ...s, i, x: (key.x + key.w / 2 - 0.5) * WIDE }));
  const lay = m => { const p = place.get(m); m4.makeRotationX(k[m] * DOWN).setPosition(p.x, p.up, 0); p.mesh.setMatrixAt(p.i, m4); p.mesh.instanceMatrix.needsUpdate = true; };
  for (const key of COLS.keys) lay(key.m);

  // The light: one of these for each lit key.
  const quad = new THREE.InstancedBufferGeometry(), SOME = COLS.keys.length;
  quad.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const attr = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(SOME * n), n).setUsage(THREE.DynamicDrawUsage); quad.setAttribute(name, a); return a; };
  const box = attr('box', 4), tint = attr('tint', 4), lift = attr('lift', 1);
  const light = new THREE.Mesh(quad, new THREE.ShaderMaterial({ name: 'M_PianoLight', vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
  light.name = 'piano_light'; light.frustumCulled = false; light.visible = false; light.renderOrder = 6; quad.instanceCount = 0;
  root.add(light); scene.add(root);

  let n = 0;
  const colour = new THREE.Color(), tints = new Map(), rgb = hex => { let c = tints.get(hex); if (!c) { colour.set(hex); c = [colour.r, colour.g, colour.b]; tints.set(hex, c); } return c; };
  return {
    root, light, cleared,
    // `lit`: Map of key to its colour. The keys follow it, down quickly and up more slowly.
    keys(dt, lit) {
      for (let m = LOW; m <= 108; m++) {
        const to = lit.has(m) ? 1 : 0;
        if (k[m] === to) continue;
        k[m] = to ? Math.min(1, k[m] + dt / 0.045) : Math.max(0, k[m] - dt / 0.11);
        lay(m);
      }
    },
    begin() { n = 0; },
    glow(m, hex, strength) {
      if (n >= SOME) return; const key = COLS.at(m);
      box.setXYZW(n, (key.x - 0.5) * WIDE + 0.0012, (key.x + key.w - 0.5) * WIDE - 0.0012, 0.004, isBlack(m) ? BLACK_DEEP : DEEP); tint.setXYZW(n, ...rgb(hex), strength); lift.setX(n, 0.0012 + (isBlack(m) ? BLACK_TOP - TOP : 0)); n++;
    },
    end() { quad.instanceCount = n; light.visible = n > 0; if (n) for (const a of [box, tint, lift]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } },
  };
}
