import * as THREE from 'three';

// Pishi's whiskers, drawn as flat ribbons that always face the camera. The model has each one as a tube of 11 rings of
// 3 points (trimmings() in blender/build_pets.py), finer than a pixel from across the room and finer than the model
// file's rounding, so as it is it breaks into dots and dashes. A ribbon is never drawn narrower than a pixel, and it
// fades by as much as it was widened, faster under 0.4 of a pixel, where many together would make a white smudge: near
// it is a hair, far away it goes soft and is gone.
export const RINGS = 11, SIDES = 3;
// Half a whisker's width at its root, and what is left of it at the tip; the short ones over the eyes are finer.
const LONG = 0.03, ROOT = 0.0003, BROW = 0.0002, TIP = 0.2;

const VERT_HEAD = 'attribute vec2 aHair;\nuniform float uTall;\nvarying vec3 vHair;\n';
// `normal` carries the whisker's direction. aHair: the side of the ribbon, and the half width in metres.
const VERT = `#include <project_vertex>
  {
    vec3 along = normalize(transformedNormal), eye = normalize(mvPosition.xyz);
    vec3 across = cross(along, eye);
    across /= max(length(across), 0.001);
    float px = -2.0 * mvPosition.z / (projectionMatrix[1][1] * uTall), wide = 2.0 * aHair.y / px;
    vHair = vec3(aHair.x, max(1.0, 0.5 * wide + 0.5), min(1.0, wide) * smoothstep(0.06, 0.4, wide));
    mvPosition.xyz += across * aHair.x * vHair.y * px;
    gl_Position = projectionMatrix * mvPosition;
    vNormal = normalize(along * dot(along, eye) - eye + across * aHair.x * 0.7);
  }`;
const FRAG = `#include <color_fragment>
  diffuseColor.a *= vHair.z * clamp((1.0 - abs(vHair.x)) * vHair.y, 0.0, 1.0);`;

export function softWhiskers(mesh) {
  const old = mesh.geometry, P = old.attributes.position, I = old.attributes.skinIndex, W = old.attributes.skinWeight;
  const hairs = P.count / (RINGS * SIDES), n = hairs * RINGS;
  const at = new Float32Array(n * 6), dir = new Float32Array(n * 6), hair = new Float32Array(n * 4), bone = new Uint16Array(n * 8), weight = new Float32Array(n * 8), index = [];
  const v = new THREE.Vector3(), d = new THREE.Vector3();
  for (let h = 0; h < hairs; h++) {
    let line = Array.from({ length: RINGS }, (_, k) => {
      const c = new THREE.Vector3();
      for (let s = 0; s < SIDES; s++) c.add(v.fromBufferAttribute(P, (h * RINGS + k) * SIDES + s));
      return c.divideScalar(SIDES);
    });
    // The file's rounding leaves small steps along it; ease them out.
    for (let turn = 0; turn < 2; turn++) line = line.map((c, k) => (k && k < RINGS - 1 ? c.clone().multiplyScalar(2).add(line[k - 1]).add(line[k + 1]).divideScalar(4) : c));
    const root = line[0].distanceTo(line[RINGS - 1]) > LONG ? ROOT : BROW;
    for (let k = 0; k < RINGS; k++) {
      const r = h * RINGS + k;
      d.subVectors(line[Math.min(k + 1, RINGS - 1)], line[Math.max(k - 1, 0)]).normalize();
      for (let s = 0; s < 2; s++) {
        const i = r * 2 + s;
        line[k].toArray(at, i * 3); d.toArray(dir, i * 3);
        hair[i * 2] = s ? 1 : -1; hair[i * 2 + 1] = root * (1 - (1 - TIP) * k / (RINGS - 1));
        for (let b = 0; b < 4; b++) { bone[i * 4 + b] = I.getComponent(r * SIDES, b); weight[i * 4 + b] = W.getComponent(r * SIDES, b); }
      }
      if (k < RINGS - 1) index.push(r * 2, r * 2 + 2, r * 2 + 1, r * 2 + 2, r * 2 + 3, r * 2 + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(dir, 3));
  g.setAttribute('aHair', new THREE.BufferAttribute(hair, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bone, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  g.setIndex(index);
  mesh.geometry = g;
  old.dispose();

  const m = mesh.material, tall = { value: 1080 }, view = new THREE.Vector4();
  Object.assign(m, { transparent: true, depthWrite: false });
  m.userData.lampOver = true;
  m.onBeforeCompile = sh => {
    sh.uniforms.uTall = tall;
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <project_vertex>', VERT);
    sh.fragmentShader = 'varying vec3 vHair;\n' + sh.fragmentShader.replace('#include <color_fragment>', FRAG);
  };
  m.customProgramCacheKey = () => 'whiskers';
  mesh.onBeforeRender = renderer => { tall.value = renderer.getCurrentViewport(view).w; };
}
