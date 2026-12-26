// The real keys (grand.js draws them), each going down as it sounds, with a light on it. One call, whatever the song.
import * as THREE from 'three';
import { LOW, HIGH, topOf } from './pure/pianokeys.js';
import { hinge } from './pure/grand.js';

const TOP = 0.7635, OVER = 0.0008, TOPS = new Map(Array.from({ length: HIGH - LOW + 1 }, (_, i) => [LOW + i, topOf(LOW + i)]));

const VERT = `attribute vec4 box; attribute vec4 tint; attribute vec2 lift; varying vec2 vAt; varying vec4 vTint; varying vec2 vSize;
uniform vec2 uAxle; uniform float uDrop;
void main() {
  vAt = position.xy; vTint = tint; vSize = vec2(box.y - box.x, abs(box.w - box.z));
  // It turns with its key about the key's axle.
  vec2 p = vec2(lift.x, mix(box.z, box.w, position.y)) - uAxle; float c = cos(lift.y * uDrop), s = sin(lift.y * uDrop);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(mix(box.x, box.y, position.x), uAxle + vec2(p.x * c - p.y * s, p.x * s + p.y * c), 1.0);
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

export function makePianoLights({ scene, meta, grand }) {
  const [px, py, z0] = meta.points.piano_seat, back = new THREE.Vector3(px, z0 + TOP, -(py + 0.47));
  const root = new THREE.Group(); root.name = 'piano_88'; root.position.copy(back);
  const k = new Float32Array(128);

  // The light: one of these for each lit key.
  const quad = new THREE.InstancedBufferGeometry(), SOME = TOPS.size, axle = hinge(meta.grand);
  quad.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const attr = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(SOME * n), n).setUsage(THREE.DynamicDrawUsage); quad.setAttribute(name, a); return a; };
  const box = attr('box', 4), tint = attr('tint', 4), lift = attr('lift', 2);
  const light = new THREE.Mesh(quad, new THREE.ShaderMaterial({ name: 'M_PianoLight', uniforms: { uAxle: { value: new THREE.Vector2(axle.y - back.y, axle.z - back.z) }, uDrop: { value: axle.drop } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
  light.name = 'piano_light'; light.frustumCulled = false; light.visible = false; light.renderOrder = 6; quad.instanceCount = 0;
  root.add(light); scene.add(root);

  let n = 0;
  const colour = new THREE.Color(), tints = new Map(), rgb = hex => { let c = tints.get(hex); if (!c) { colour.set(hex); c = [colour.r, colour.g, colour.b]; tints.set(hex, c); } return c; };
  return {
    root, light,
    // `lit`: Map of key to its colour. The keys follow it, down quickly and up more slowly.
    keys(dt, lit) {
      for (let m = LOW; m <= HIGH; m++) {
        const to = lit.has(m) ? 1 : 0;
        if (k[m] === to) continue;
        k[m] = to ? Math.min(1, k[m] + dt / 0.045) : Math.max(0, k[m] - dt / 0.11);
        grand.press(m, k[m]);
      }
    },
    begin() { n = 0; },
    glow(m, hex, strength) {
      if (n >= SOME) return; const [l, r, far, near, up] = TOPS.get(m);
      box.setXYZW(n, l, r, far, near); tint.setXYZW(n, ...rgb(hex), strength); lift.setXY(n, up + OVER, k[m]); n++;
    },
    end() { quad.instanceCount = n; light.visible = n > 0; if (n) for (const a of [box, tint, lift]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } },
  };
}
