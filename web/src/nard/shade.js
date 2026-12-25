import * as THREE from 'three';
import { HIDES, hidesPicture, SHADED, LEVELS } from '../pure/nard.js';
import { stepsInSlices } from '../pure/slices.js';
import { readyFor } from '../useahead.js';

// The soft shade the checkers, the dice and the cup throw on the board and on each other, as one small picture seen from
// straight above, drawn anew only when something has moved. Each thing counts as an upright round block (pure/nard.js)
// that hides a part of the open sky and of the string of lights over the rail; red, green, blue and alpha hold what is
// left of the light at the table, on a playing field, and on the first and the second checker lying there.
const ALONG = 8;

export async function makeShade(renderer, { most, string, from, to, small, rest }) {
  const { w, h } = HIDES, [x0, z0, x1, z1] = SHADED, dots = small ? 640 : 1130;
  const hides = new THREE.DataTexture(await stepsInSlices(hidesPicture(), { rest, budget: 4 }), w, h, THREE.RGFormat, THREE.FloatType);
  // Half floats, which every card can smooth between.
  hides.image.data = Uint16Array.from(hides.image.data, THREE.DataUtils.toHalfFloat); hides.type = THREE.HalfFloatType;
  hides.minFilter = hides.magFilter = THREE.LinearFilter; hides.needsUpdate = true;
  const target = new THREE.WebGLRenderTarget(Math.round((x1 - x0) * dots), Math.round((z1 - z0) * dots), { depthBuffer: false });
  const at = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4), round = new THREE.InstancedBufferAttribute(new Float32Array(most), 1);
  at.usage = round.usage = THREE.DynamicDrawUsage;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)).setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('block', at).setAttribute('round', round);
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor,
    uniforms: { hides: { value: hides }, string: { value: string }, from: { value: from }, to: { value: to } },
    vertexShader: `in vec3 position; in vec4 block; in float round; out vec2 at; flat out vec4 it; flat out vec2 size;
      void main() {
        it = block; size = vec2(round, round + 0.012 + 3.0 * max(block.w, 0.0));
        at = block.xy + position.xy * size.y;
        gl_Position = vec4((at - vec2(${x0}, ${z0})) / vec2(${x1 - x0}, ${z1 - z0}) * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: `precision highp float; precision highp sampler2D;
      uniform sampler2D hides; uniform float string; uniform vec3 from, to; in vec2 at; flat in vec4 it; flat in vec2 size; out vec4 left;
      vec2 sky(float d, float h) { return textureLod(hides, vec2(sqrt(d / ${HIDES.far.toFixed(1)}), sqrt(min(h / ${HIDES.high.toFixed(1)}, 1.0))), 0.0).rg; }
      float open(float level) {
        float foot = max(it.z - level, 0.0), top = it.w - level, r = size.x, d = distance(at, it.xy);
        if (top <= 0.0002) return 1.0;
        float dark = max(sky(d / r, top / r).r - sky(d / r, foot / r).g, 0.0), lamp = 0.0;
        for (int i = 0; i < ${ALONG}; i++) {
          vec3 l = mix(from, to, (float(i) + 0.5) / ${ALONG}.0);
          vec2 go = (l.xz - at) / (l.y - level), c = it.xy - at;
          float k = clamp(dot(c, go) / dot(go, go), foot, top), soft = 0.0005 + 0.137 * k;
          lamp += 1.0 - smoothstep(r - soft, r + soft, distance(c, go * k));
        }
        float hidden = mix(dark, lamp / ${ALONG}.0, string);
        return 1.0 - hidden * (1.0 - smoothstep(0.6, 1.0, d / size.y));
      }
      void main() { left = vec4(${LEVELS.map(l => `open(${l.toFixed(5)})`).join(', ')}); }`,
  });
  const mesh = new THREE.Mesh(geo, mat), scene = new THREE.Scene(), eye = new THREE.Camera(), white = new THREE.Color(1, 1, 1), was = new THREE.Color();
  mesh.frustumCulled = false; scene.add(mesh);
  await readyFor(renderer, scene, eye, target);
  return {
    texture: target.texture, scene, eye, target,
    // `list`: the blocks, [x, z, foot, top, radius].
    draw(list) {
      geo.instanceCount = Math.min(most, list.length);
      for (let i = 0; i < geo.instanceCount; i++) { at.setXYZW(i, list[i][0], list[i][1], list[i][2], list[i][3]); round.setX(i, list[i][4]); }
      at.needsUpdate = round.needsUpdate = true;
      const into = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), clear = renderer.autoClear;
      renderer.getClearColor(was);
      renderer.autoClear = true;
      renderer.setClearColor(white, 1);
      try { renderer.setRenderTarget(target); renderer.render(scene, eye); } finally { renderer.setClearColor(was, alpha); renderer.autoClear = clear; renderer.setRenderTarget(into); }
    },
    dispose() { for (const x of [hides, target, geo, mat]) x.dispose(); },
  };
}
