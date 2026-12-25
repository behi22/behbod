// The real keys: 88 of them, each going down as it sounds, and the light over them. A note comes down onto its key before it
// is struck, or its light rises from the key after, on a pane that leans back from the keys clear of the music. Drawn in
// three calls, whatever the song.
import * as THREE from 'three';
import { keyboard, keyAt, isBlack, noteName, LOW } from './pure/pianokeys.js';

const WIDE = 1.36, DEEP = 0.16, TOP = 0.7635, BLACK_TOP = 0.7825, BED = 0.741, BLACK_DEEP = 0.098, GAP = 0.0009;
const DOWN = 0.055;                         // how far a key turns about its back end when it is struck, in radians
const PANE = new THREE.Vector3(0, 0.9, -0.44).normalize(), HIGH = 1.05, SOME = 640;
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

const VERT = `attribute vec4 box; attribute vec4 tint; attribute float kind; varying vec2 vAt; varying vec4 vTint; varying float vUp; varying float vKind; varying vec2 vSize;
uniform vec3 pane;
void main() {
  vAt = position.xy; vTint = tint; vKind = kind;
  float x = mix(box.x, box.y, position.x), v = mix(box.z, box.w, position.y);
  vec3 p = kind > 0.5 ? vec3(x, 0.0012, v) : vec3(x, 0.004 + pane.y * v, pane.z * v);
  vUp = kind > 0.5 ? 0.0 : v; vSize = vec2(box.y - box.x, abs(box.w - box.z));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FRAG = `varying vec2 vAt; varying vec4 vTint; varying float vUp; varying float vKind; varying vec2 vSize; uniform float high;
void main() {
  vec2 at = vAt * vSize, half_ = vSize * 0.5; float r = min(min(half_.x, half_.y), 0.006);
  vec2 q = abs(at - half_) - half_ + r; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  float edge = clamp(0.5 - d / max(fwidth(d), 1e-5), 0.0, 1.0), rim = smoothstep(-0.0045, 0.0, d);
  float a = vKind > 0.5 ? edge * mix(0.35, 1.0, vAt.y) : edge * (0.72 + 0.28 * rim) * (1.0 - smoothstep(high * 0.35, high, vUp));
  if (a * vTint.a < 0.003) discard;
  gl_FragColor = vec4(vTint.rgb * (1.0 + 0.35 * rim), a * vTint.a);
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

  // The light: every bar and every lit key is one of these.
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const attr = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(SOME * n), n).setUsage(THREE.DynamicDrawUsage); quad.setAttribute(name, a); return a; };
  const box = attr('box', 4), tint = attr('tint', 4), kind = attr('kind', 1);
  const light = new THREE.Mesh(quad, new THREE.ShaderMaterial({ name: 'M_PianoLight', uniforms: { pane: { value: PANE }, high: { value: HIGH } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
  light.name = 'piano_light'; light.frustumCulled = false; light.visible = false; light.renderOrder = 6; quad.instanceCount = 0;
  root.add(light);

  // The letters and the note names, printed on the keys: the white ones' front ends, and the black ones'.
  const strip = Object.assign(document.createElement('canvas'), { width: 2912, height: 220 }), g = strip.getContext('2d'), tex = new THREE.CanvasTexture(strip), CUT = 92;
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const paper = new THREE.BufferGeometry(), at = [], uv = [], W2 = WIDE / 2;
  for (const [y, za, zb, va, vb] of [[BLACK_TOP - TOP + 0.0006, BLACK_DEEP - 0.043, BLACK_DEEP, 1, 1 - CUT / 220], [0.0006, DEEP - 0.0598, DEEP, 1 - CUT / 220, 0]]) {
    at.push(-W2, y, za, W2, y, za, W2, y, zb, -W2, y, zb); uv.push(0, va, 1, va, 1, vb, 0, vb);
  }
  paper.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); paper.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); paper.setIndex([0, 3, 2, 0, 2, 1, 4, 7, 6, 4, 6, 5]);
  const words = new THREE.Mesh(paper, new THREE.MeshBasicMaterial({ name: 'M_PianoWords', map: tex, transparent: true, depthWrite: false }));
  words.name = 'piano_words'; words.visible = false; words.renderOrder = 5;
  root.add(words);
  scene.add(root);

  let n = 0, printed = '';
  const colour = new THREE.Color(), tints = new Map(), rgb = hex => { let c = tints.get(hex); if (!c) { colour.set(hex); c = [colour.r, colour.g, colour.b]; tints.set(hex, c); } return c; };
  const span = m => { const key = COLS.at(m); return [(key.x - 0.5) * WIDE + 0.0012, (key.x + key.w - 0.5) * WIDE - 0.0012]; };
  function add(x0, x1, v0, v1, hex, a, on) {
    if (n >= SOME) return;
    box.setXYZW(n, x0, x1, v0, v1); tint.setXYZW(n, ...rgb(hex), a); kind.setX(n, on ? 1 : 0); n++;
  }
  const ray = new THREE.Raycaster(), at2 = new THREE.Vector2(), hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(back.y + 0.004));
  return {
    root, light, cleared, middle: back.clone().add(new THREE.Vector3(0, 0, DEEP / 2)), front: back.clone().add(new THREE.Vector3(0, BED - TOP, DEEP)),
    // The key under a pointer at (x, y) on the page, and how hard it is struck there: { m, y }, or null.
    keyUnder(x, y, camera) {
      at2.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2); ray.setFromCamera(at2, camera);
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      const u = (hit.x - back.x) / WIDE + 0.5, v = (hit.z - back.z) / DEEP;
      return u < 0 || u >= 1 || v < -0.05 || v > 1.12 ? null : { m: keyAt(COLS, u, Math.max(0, v), BLACK_DEEP / DEEP), y: Math.max(0, Math.min(1, v)) };
    },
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
    // A bar over key `m` from `a` to `b` metres up the pane, cut to it.
    bar(m, a, b, hex, strength) { a = Math.max(0, a); b = Math.min(HIGH, b); if (b - a > 0.001) add(...span(m), a, b, hex, strength); },
    glow(m, hex, strength) { const [x0, x1] = span(m); add(x0, x1, 0.004, isBlack(m) ? BLACK_DEEP : DEEP, hex, strength, true); },
    end() { quad.instanceCount = n; light.visible = n > 0; if (n) for (const a of [box, tint, kind]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } },
    // `letters`: Map of key to letter, `names`: whether the note names show too. Nothing to print hides it.
    print(letters, names) {
      words.visible = !!(letters?.size || names);
      const id = `${!!names} ${letters ? [...letters].join() : ''}`;
      if (!words.visible || id === printed) return; printed = id;
      g.clearRect(0, 0, strip.width, strip.height); g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const key of COLS.keys) {
        const x = (key.x + key.w / 2) * strip.width, letter = letters?.get(key.m);
        if (names) { g.font = `700 ${key.black ? 16 : 24}px 'JetBrains Mono', ui-monospace, monospace`; g.fillStyle = key.black ? '#b9c6d4' : '#4b5563'; g.fillText(noteName(key.m), x, key.black ? 24 : 128); }
        if (letter) { g.font = `700 ${key.black ? 34 : 52}px 'JetBrains Mono', ui-monospace, monospace`; g.fillStyle = key.black ? '#eafffa' : '#0b3b3a'; g.fillText(letter, x, key.black ? 62 : 184); }
      }
      tex.needsUpdate = true;
    },
  };
}
