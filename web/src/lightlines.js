import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The warm light lines along the steps and platforms, and the one under the skylight's glass. Each is a centimetre tall
// or so, so from across the house it is thinner than a pixel and would draw as a row of dots that crawl as you walk.
// Each set is drawn as one mesh that keeps every line at least 1.5 pixels thick on the screen, across its own direction
// there, wherever its face is turned to the eye: seen from behind it stays hidden by its step. `pull`: how much nearer a
// widened line comes, over the edge it lies in. `ledge`: it lies behind a ledge that hides it from below until it is seen
// at this slant (metres out from its side for each metre under it), so it grows only up from its foot, and fades in there.
// The one under the mezzanine lies behind the floor's edge board, which hides its top: it grows only down from there, and
// to two pixels, so what shows under the board is still over one.
const SETS = [
  { name: 'light_lines', re: /^(pit_(edge|step\d)|dais|studio_step\d|tread\d+|mezz_under)_led\d*$/, pull: 0.003 },
  { name: 'light_lines_sky', re: /^ceiling_light_sky$/, ledge: 0.5 },
];
const HUNG = /^mezz_under/, ROUND = /^dais/, WEST = /^pit/, THICK_PX = 1.5;

export function makeLightLines(scene, meshes) {
  for (const { name, re, ledge } of SETS) {
    const lines = meshes.filter(o => re.test(o.name));
    if (!lines.length) continue;
    const parts = lines.map(o => {
      o.updateMatrixWorld(true);
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
      g.computeBoundingBox();
      // Each corner's height over what stays put (the line's foot, middle or top), the line's height, how thick it must
      // look, and the level way its face looks: out from the middle of a ring, west out of the pit's steps, else north.
      const { min, max } = g.boundingBox, hung = HUNG.test(o.name), from = ledge ? min.y : hung ? max.y : (min.y + max.y) / 2;
      const p = g.attributes.position, n = g.attributes.normal, tall = new Float32Array(p.count * 3), out = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        tall.set([p.getY(i) - from, max.y - min.y, hung ? 2 : THICK_PX], 3 * i);
        const way = ledge ? [n.getX(i), n.getZ(i)] : ROUND.test(o.name) ? [p.getX(i) - (min.x + max.x) / 2, p.getZ(i) - (min.z + max.z) / 2] : WEST.test(o.name) ? [-1, 0] : [0, -1];
        const long = Math.hypot(...way) || 1;
        out.set(way.map(v => v / long), 2 * i);
      }
      for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
      return g.setAttribute('aTall', new THREE.BufferAttribute(tall, 3)).setAttribute('aOut', new THREE.BufferAttribute(out, 2));
    });
    const mesh = new THREE.Mesh(mergeGeometries(parts), lines[0].material);
    mesh.name = name;
    for (const o of lines) { o.removeFromParent(); o.geometry.dispose(); }
    for (const g of parts) g.dispose();
    scene.add(mesh);
  }
}

// `adopt`: the light switch takes each set first. It leaves alone what already has a shader change, so this goes on top.
export function widenLightLines(scene, adopt) {
  const half = { value: new THREE.Vector2(1, 1) };
  for (const { name, pull = 0, ledge = 0 } of SETS) {
    const mesh = scene.getObjectByName(name);
    if (!mesh) continue;
    adopt(mesh);
    const mat = mesh.material, before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh, r) => {
      before.call(mat, sh, r);
      sh.uniforms.uHalf = half;
      sh.vertexShader = 'attribute vec3 aTall;\nattribute vec2 aOut;\nuniform vec2 uHalf;\nvarying float vShown;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vShown = 1.0;
  {
    vec4 foot = modelMatrix * vec4(transformed - vec3(0.0, aTall.x, 0.0), 1.0), a = projectionMatrix * viewMatrix * foot;
    vec3 off = foot.xyz - cameraPosition;
${ledge ? `    vShown = smoothstep(${ledge.toFixed(2)}, ${(1.25 * ledge).toFixed(3)}, abs(dot(off.xz, aOut)) / max(off.y, 1e-3));
    bool faces = vShown > 0.0;` : '    bool faces = dot(off.xz, aOut) < 0.0;'}
    if (a.w > 0.1 && faces) {
      // How the line runs and how its height stands on the screen, both in pixels.
      vec4 r = projectionMatrix * viewMatrix * vec4(-aOut.y, 0.0, aOut.x, 0.0), u = projectionMatrix * viewMatrix * vec4(0.0, aTall.y, 0.0, 0.0);
      vec2 runs = (r.xy * a.w - a.xy * r.w) * uHalf, up = (u.xy * a.w - a.xy * u.w) * uHalf / (a.w * a.w);
      vec2 across = vec2(-runs.y, runs.x) / max(length(runs), 1e-6);
      float thick = dot(up, across), lack = max(aTall.z - abs(thick), 0.0);
      mvPosition.xyz *= 1.0 - ${pull.toFixed(4)} * min(lack / max(abs(thick), 1e-4), 1.0);
      gl_Position = projectionMatrix * mvPosition;
      gl_Position.xy += across * sign(thick) * lack * aTall.x / aTall.y / uHalf * gl_Position.w;
    }
  }`);
      sh.fragmentShader = 'varying float vShown;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vShown;');
    };
    mat.customProgramCacheKey = () => key + '+' + name;
    mat.needsUpdate = true;
    mesh.onBeforeRender = r => r.getDrawingBufferSize(half.value).multiplyScalar(0.5);
  }
}
