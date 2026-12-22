import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The warm light lines along the steps and platforms, and the one under the skylight's glass. Each is a centimetre tall
// or so, so from across the house it is thinner than a pixel and would draw as a row of dots that crawl as you walk.
// Each set is drawn as one mesh that keeps every line at least 1.5 pixels tall on the screen. `pull`: how much nearer a
// widened line comes, over the edge it lies in. `ledge`: it lies behind a ledge that hides it from below until it is seen
// at this slant (metres out from its side for each metre under it), so it grows only up from its foot, and fades in there.
const SETS = [
  { name: 'light_lines', re: /^(pit_(edge|step\d)|dais|studio_step\d|tread\d+|mezz_under)_led\d*$/, pull: 0.003 },
  { name: 'light_lines_sky', re: /^ceiling_light_sky$/, ledge: 0.5 },
];
const TALL_PX = 1.5, MOST = 12;

export function makeLightLines(scene, meshes) {
  for (const { name, re, ledge } of SETS) {
    const lines = meshes.filter(o => re.test(o.name));
    if (!lines.length) continue;
    const parts = lines.map(o => {
      o.updateMatrixWorld(true);
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && !(ledge && k === 'normal')) g.deleteAttribute(k);
      g.computeBoundingBox();
      // Each corner's height over the line's foot or middle, and the line's height from there to its top.
      const { min, max } = g.boundingBox, from = ledge ? min.y : (min.y + max.y) / 2, p = g.attributes.position, tall = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) { tall[2 * i] = p.getY(i) - from; tall[2 * i + 1] = max.y - from; }
      return g.setAttribute('aTall', new THREE.BufferAttribute(tall, 2));
    });
    const mesh = new THREE.Mesh(mergeGeometries(parts), lines[0].material);
    mesh.name = name;
    for (const o of lines) { o.removeFromParent(); o.geometry.dispose(); }
    for (const g of parts) g.dispose();
    scene.add(mesh);
  }
}

// Called once the light switch has adopted the house: its own shader change is kept and this added to it.
export function widenLightLines(scene) {
  const half = { value: new THREE.Vector2(1, 1) };
  for (const { name, pull = 0, ledge = 0 } of SETS) {
    const mesh = scene.getObjectByName(name);
    if (!mesh) continue;
    const mat = mesh.material, before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh, r) => {
      before.call(mat, sh, r);
      sh.uniforms.uHalf = half;
      sh.vertexShader = 'attribute vec2 aTall;\nuniform vec2 uHalf;\nvarying float vShown;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vShown = 1.0;
  {
    vec3 foot = transformed - vec3(0.0, aTall.x, 0.0);
    vec4 mid = modelViewMatrix * vec4(foot, 1.0), a = projectionMatrix * mid, b = projectionMatrix * modelViewMatrix * vec4(foot + vec3(0.0, aTall.y, 0.0), 1.0);
    if (a.w > 0.1 && b.w > 0.1) {
      float grow = clamp(${(ledge ? TALL_PX : TALL_PX / 2).toFixed(2)} / max(length((b.xy / b.w - a.xy / a.w) * uHalf), 1e-4), 1.0, ${MOST.toFixed(1)});
${ledge ? `      vec3 out_ = (modelMatrix * vec4(foot, 1.0)).xyz - cameraPosition;
      vShown = smoothstep(${ledge.toFixed(2)}, ${(1.25 * ledge).toFixed(3)}, abs(dot(out_.xz, normal.xz)) / max(out_.y, 1e-3));
      grow = vShown > 0.0 ? grow : 1.0;
` : ''}      mvPosition.xyz = mix(mid.xyz, mvPosition.xyz, grow) * (1.0 - ${pull.toFixed(4)} * min(grow - 1.0, 1.0));
      gl_Position = projectionMatrix * mvPosition;
    }
  }`);
      sh.fragmentShader = 'varying float vShown;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vShown;');
    };
    mat.customProgramCacheKey = () => key + '+' + name;
    mat.needsUpdate = true;
    mesh.onBeforeRender = r => r.getDrawingBufferSize(half.value).multiplyScalar(0.5);
  }
}
