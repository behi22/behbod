import * as THREE from 'three';
import { b2t } from './engine.js';
import { CUP, HALO, WARM } from './pure/downglow.js';

// The ceiling's fittings look switched on: warm light in each one's cup and a small soft halo round its mouth, both
// drawn by the page over the baked fitting, on every quality, dimmed with the lamps (`lamp`, the switch's level).
const END = `
  #include <colorspace_fragment>
}`;
const CUP_VS = `attribute float aGlow;
varying float vGlow;
void main() {
  vGlow = aGlow;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const CUP_FS = `uniform vec3 uLamp, uWarm;
varying float vGlow;
void main() {
  gl_FragColor = vec4(uWarm * uLamp * vGlow, 1.0);${END}`;
// The halo turns to the eye, flattened as the mouth looks from there, and is drawn a little nearer than it is, so the
// ceiling round the mouth does not cut it. From level with the ceiling, or from above it, there is none.
const HALO_VS = `varying vec2 vAt;
varying float vSeen;
void main() {
  vAt = position.xy;
  vec3 mouth = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, away = mouth - cameraPosition;
  float size = length(instanceMatrix[0].xyz), far = length(away), rise = away.y / far;
  vSeen = smoothstep(0.04, 0.3, rise);
  vec4 p = viewMatrix * vec4(mouth, 1.0);
  p.xy += position.xy * size * ${HALO.r.toFixed(3)} * vec2(1.0, max(rise, 0.45));
  p.xyz *= 1.0 - min(0.3 / far, 0.5);
  gl_Position = projectionMatrix * p;
}`;
const HALO_FS = `uniform vec3 uLamp, uWarm;
varying vec2 vAt;
varying float vSeen;
void main() {
  float d = min(length(vAt), 1.0), soft = (exp(-5.0 * d * d) - 0.0067) * vSeen;
  gl_FragColor = vec4(uWarm * uLamp * ${HALO.glow.toFixed(3)} * soft, 1.0);${END}`;

function cup() {
  const n = 28, at = [], glow = [], index = [];
  for (const [h, r, g] of CUP) for (let i = 0; i < n; i++) { const a = (2 * Math.PI * i) / n; at.push(r * Math.cos(a), h, r * Math.sin(a)); glow.push(g); }
  for (let k = 0; k < CUP.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; index.push(a, b, a + n, b, b + n, a + n); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1)).setIndex(index);
}

export function lightDownlights(scene, { at }, lamp) {
  const uniforms = { uLamp: lamp, uWarm: { value: new THREE.Vector3(...WARM) } }, m = new THREE.Matrix4();
  const make = (name, geometry, vertexShader, fragmentShader, drop) => {
    const mesh = new THREE.InstancedMesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true }), at.length);
    at.forEach(([x, y, z, k], i) => mesh.setMatrixAt(i, m.makeScale(k, k, k).setPosition(b2t(x, y, z - drop))));
    mesh.name = name;
    mesh.renderOrder = 1;
    scene.add(mesh);
    return mesh;
  };
  return { cups: make('downlight_glow', cup(), CUP_VS, CUP_FS, 0), halos: make('downlight_halo', new THREE.PlaneGeometry(2, 2), HALO_VS, HALO_FS, 0.004) };
}
