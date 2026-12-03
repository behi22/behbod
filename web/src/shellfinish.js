// The shell's finishes over its baked light (step 3B): oak boards on the floors, plaster on the walls, brick on the east
// wall, wood slats on the ceilings, walnut grain on the beams, black trims on the downlights, and the glass wall a clear
// pane with a soft sheen along it. The maps are made in a worker and switched on together once they are all in; until
// then the house looks as it was. Call it after the light switch has adopted the house: the shell keeps the switch's
// own shader change and adds to it.
import * as THREE from 'three';
import { SHELL, TINT, MAPS } from './pure/finish.js';

const NAMES = Object.keys(MAPS);
const f = n => n.toFixed(3);

export function makeShellFinish({ scene, renderer, adopt = null, coarse = false }) {
  const shell = scene.getObjectByName('shell_baked');
  if (!shell) return null;
  // The light switch takes the shell first, so its lamp change is there for this one to add to.
  adopt?.(shell);
  const blank = new THREE.DataTexture(new Uint8Array([128]), 1, 1, THREE.RedFormat); blank.needsUpdate = true;
  const U = { uFinish: { value: 0 } };
  for (const n of NAMES) { U[`u_${n}`] = { value: blank }; U[`t_${n}`] = { value: new THREE.Vector2(...MAPS[n].T) }; }
  const tint = n => `vec3(${TINT[n].map(f).join(', ')})`;
  const S = SHELL, top = S.H, beamLo = S.H - S.BEAM_DEPTH;
  const beams = S.BEAMS.map(y => `abs(w.z + ${f(y)}) < ${f(S.BEAM_HALF + 0.01)}`).join(' || ');
  const pick = (n, uv) => `texture2D(u_${n}, (${uv}) / t_${n}).r * 2.0 * ${tint(n)}`;

  const mat = shell.material, before = mat.onBeforeCompile, key = mat.customProgramCacheKey?.() || '';
  mat.onBeforeCompile = (sh, r) => {
    before?.call(mat, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vFinW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvFinW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `varying vec3 vFinW;\nuniform float uFinish;\n${NAMES.map(n => `uniform sampler2D u_${n}; uniform vec2 t_${n};`).join('\n')}\n` + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
if (uFinish > 0.5) {
  vec3 w = vFinW, n = normalize(cross(dFdx(w), dFdy(w)));
  bool level = abs(n.y) > 0.9, side = abs(n.y) < 0.15, below = cameraPosition.y < w.y;
  vec3 k = vec3(1.0);
  if (level && !below && w.y < ${f(S.MEZZ_Z + 0.05)}) k = ${pick('oak', 'vec2(w.x, w.z)')};
  else if (level && below && (w.y > ${f(top - 0.05)} || abs(w.y - ${f(S.MEZZ_UNDER)}) < 0.03)) k = ${pick('slats', 'vec2(w.x, w.z)')};
  else if (w.y > ${f(beamLo - 0.01)} && w.y < ${f(top - 0.01)} && (${beams})) k = ${pick('walnut', 'vec2(w.x, w.y + w.z)')};
  else if (side && w.y > 0.085 && w.y < ${f(top - 0.01)}) {
    vec2 uv = abs(n.x) > abs(n.z) ? vec2(w.z, w.y) : vec2(w.x, w.y);
    if (w.x > ${f(S.W - 0.02)}) k = ${pick('brick', 'uv')};
    else if (w.x < 0.02 || w.z > -0.02 || ((abs(w.x - ${f(S.ENTRY_WALL_X)}) < 0.09 || abs(w.x - ${f(S.PARTITION_X)}) < 0.11) && w.y < ${f(S.MEZZ_UNDER + 0.01)})) k = ${pick('plaster', 'uv')};
  }
  diffuseColor.rgb *= k;
}`);
  };
  mat.customProgramCacheKey = () => key + '+finish';
  mat.needsUpdate = true;

  // The downlights' trims: a black ring round each, a thin brass one inside it.
  const trims = new THREE.Group(); trims.name = 'downlight_trims';
  const outer = new THREE.RingGeometry(0.088, 0.13, 40).rotateX(Math.PI / 2), inner = new THREE.RingGeometry(0.083, 0.091, 40).rotateX(Math.PI / 2);
  const black = new THREE.MeshBasicMaterial({ color: 0x1d1c1b, side: THREE.DoubleSide, fog: true }), brass = new THREE.MeshBasicMaterial({ color: 0xb9a27a, side: THREE.DoubleSide, fog: true });
  const rings = [], brasses = [], under = S.H - 0.023;
  for (const [x, y] of S.DOWNLIGHTS) { rings.push(outer.clone().translate(x, under, -y)); brasses.push(inner.clone().translate(x, under - 0.001, -y)); }
  if (rings.length) {
    const merge = list => { const g = new THREE.BufferGeometry(), pos = [], idx = []; let off = 0; for (const r of list) { const p = r.attributes.position.array; for (const i of r.index.array) idx.push(i + off); pos.push(...p); off += p.length / 3; } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; };
    trims.add(new THREE.Mesh(merge(rings), black), new THREE.Mesh(merge(brasses), brass));
    scene.add(trims);
  }

  // The glass wall: clear panes (the tint is set by the world) with a soft sheen that grows where you look along them.
  const panes = [];
  scene.traverse(o => { if (o.isMesh && /^(window_glass|slider_\w+_glass)/.test(o.name)) panes.push(o); });
  const sheen = { value: 0.22 }, sky = { value: new THREE.Color(0xc9d4e2) };
  for (const o of panes) {
    const m = o.material, was = m.onBeforeCompile, k2 = m.customProgramCacheKey?.() || '';
    m.onBeforeCompile = (sh, r) => {
      was?.call(m, sh, r);
      sh.uniforms.uSheen = sheen; sh.uniforms.uSky = sky;
      sh.vertexShader = 'varying vec3 vPaneW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvPaneW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vPaneW;\nuniform float uSheen;\nuniform vec3 uSky;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `{
  vec3 pn = normalize(cross(dFdx(vPaneW), dFdy(vPaneW))), vd = normalize(cameraPosition - vPaneW);
  float s = pow(1.0 - abs(dot(pn, vd)), 4.0) * uSheen + uSheen * 0.18 * smoothstep(0.0, ${f(top)}, vPaneW.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, uSky, clamp(s * 2.2, 0.0, 0.85));
  diffuseColor.a = clamp(diffuseColor.a + s, 0.0, 0.6);
}
#include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => k2 + '+sheen';
    m.needsUpdate = true;
  }

  // The maps, made off the page's thread; a phone takes them at half size.
  let ready = 0, worker = null;
  const done = new Promise(resolve => {
    try { worker = new Worker(new URL('./finishworker.js', import.meta.url), { type: 'module' }); } catch (e) { resolve(false); return; }
    worker.onerror = () => resolve(false);
    worker.onmessage = e => {
      const m = e.data, t = new THREE.DataTexture(m.data, m.w, m.h, THREE.RedFormat, THREE.UnsignedByteType);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = true; t.unpackAlignment = 1; t.anisotropy = m.name === 'oak' ? 8 : 4; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
      U[`u_${m.name}`].value = t;
      renderer?.initTexture?.(t);
      if (++ready === NAMES.length) { U.uFinish.value = 1; worker.terminate(); resolve(true); }
    };
    worker.postMessage({ names: NAMES, scale: coarse ? 0.5 : 1 });
  });
  return { done, trims: rings.length, panes: panes.length, get on() { return U.uFinish.value > 0.5; }, set on(v) { U.uFinish.value = v ? 1 : 0; } };
}
