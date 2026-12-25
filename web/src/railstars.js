import * as THREE from 'three';
import { b2t } from './engine.js';
import { tall, measure, PIXEL } from './pixels.js';
import { pictureOf, tiltOf, SIDES, TILTS } from './pure/railstars.js';

// The row of stars under the railing's handrail (blender/zones/rails.py). Its slats are finer than a dot from a few metres
// off and would crawl as one walks, so there they give way, by the size of a dot, to one flat picture of how they look,
// with smaller copies of itself for every distance. The picture is made from the stars themselves as the house loads.
const SLAT = 0.0095;
// The size of a dot against a slat at which the picture begins to take over, and where it has.
const FROM = 0.3, TO = 0.8;
// Where the quality has no smoothing at the edges, the picture, which is smooth in itself, takes over this much sooner.
const ROUGH = 4, rough = { value: 1 };
const drawn = renderer => { measure(renderer); rough.value = renderer.getRenderTarget()?.samples ? 1 : ROUGH; };

const VERT = `#include <project_vertex>
  vEye = cameraPosition - (modelMatrix * vec4(transformed, 1.0)).xyz;
  vOut = normal;
  vDot = ${PIXEL};`;
const HEAD = 'varying vec3 vEye, vOut;\nvarying float vDot;\n';
const FAR = `float square = max(abs(dot(normalize(vEye), vOut)), 0.05), far = uTaken * smoothstep(${FROM.toFixed(2)}, ${TO.toFixed(2)}, uRough * vDot / square / ${SLAT});`;

// `uTaken`: 1 once the picture is there, 0 before.
function told(m, key, uniforms, main) {
  m.userData.lampOver = true;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTall: tall, uRough: rough }, uniforms);
    sh.vertexShader = `uniform float uTall;\n${HEAD}${sh.vertexShader.replace('#include <project_vertex>', VERT)}`;
    sh.fragmentShader = `uniform float uTaken, uRough;\n${HEAD}${main(sh.fragmentShader)}`;
  };
  m.customProgramCacheKey = () => key;
  return m;
}

// `runs`: world.json's `railing`, each stretch of it from where to where, which way it faces and how tall the row is.
export function makeRailStars({ scene, renderer, runs }) {
  const near = scene.getObjectByName('rails_stars_baked');
  if (!near || !runs?.length) return { make: async () => false };
  const plan = pictureOf(runs.map(r => ({ from: b2t(...r.from).toArray(), to: b2t(...r.to).toArray(), out: b2t(...r.out).toArray(), tall: r.tall })));
  near.updateMatrixWorld(true);
  const g = near.geometry, p = g.attributes.position, at = new Float32Array(p.count * 3), out = new Float32Array(p.count * 3), v = new THREE.Vector3(), spot = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(near.matrixWorld);
    const r = plan.place(v.x, v.y, v.z, spot);
    at.set(spot, 3 * i); out.set(r.out, 3 * i);
  }
  g.setAttribute('aAt', new THREE.BufferAttribute(at, 3)).setAttribute('normal', new THREE.BufferAttribute(out, 3));

  // Both see-through, before all others of that kind: first the picture, and over it the stars as long as they are there.
  const taken = { value: 0 }, picture = { value: null };
  told(near.material, 'rail_stars', { uTaken: taken }, f => f.replace('#include <color_fragment>', `#include <color_fragment>
  ${FAR}
  diffuseColor.a = min(1.0, 2.0 - 2.0 * far);
  if (diffuseColor.a <= 0.0) discard;`));
  near.material.transparent = true;
  near.renderOrder = -2;
  near.onBeforeRender = drawn;

  const flat = new THREE.BufferGeometry(), index = [];
  const corners = plan.runs.flatMap((r, i) => { index.push(...[0, 1, 2, 0, 2, 3].map(k => 4 * i + k)); return r.corners; });
  flat.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(c => c.at), 3));
  flat.setAttribute('normal', new THREE.Float32BufferAttribute(corners.flatMap(c => c.out), 3));
  flat.setAttribute('uv', new THREE.Float32BufferAttribute(corners.flatMap(c => c.uv), 2));
  flat.setIndex(index);
  const look = told(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: true }), 'rail_stars_far', { uTaken: taken, uPicture: picture }, f => `uniform sampler2D uPicture;\nvarying vec2 vRow;\n${f.replace('#include <map_fragment>', `
  ${FAR}
  vec2 across = dFdx(vRow), down = dFdy(vRow);
  if (far <= 0.0) discard;
  // From its own side, and as far from straight on as it is seen: two of the picture's bands, mixed.
  float lean = ${tiltOf('sqrt(1.0 / (square * square) - 1.0)')}, low = min(floor(lean), ${(TILTS.length - 2).toFixed(1)}), band = dot(vEye, vOut) > 0.0 ? 0.0 : ${TILTS.length.toFixed(1)};
  vec2 one = vec2(0.0, ${(1 / (SIDES * TILTS.length)).toFixed(6)});
  vec4 seen = mix(textureGrad(uPicture, vRow + one * (band + low), across, down), textureGrad(uPicture, vRow + one * (band + low + 1.0), across, down), lean - low);
  diffuseColor = vec4(diffuseColor.rgb * seen.rgb / max(seen.a, 0.001), seen.a * min(1.0, 2.0 * far));`)}`);
  const patched = look.onBeforeCompile;
  look.onBeforeCompile = (sh, r) => { patched(sh, r); sh.vertexShader = `varying vec2 vRow;\n${sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRow = uv;')}`; };
  // Day and night colour the baked stars; their picture shares the very colour.
  look.color = near.material.color;
  const far = new THREE.Mesh(flat, look);
  Object.assign(far, { name: 'rails_stars_far', renderOrder: -3, onBeforeRender: drawn });
  scene.add(far);

  const [W, H] = plan.size;
  const target = new THREE.WebGLRenderTarget(W, H, { colorSpace: THREE.SRGBColorSpace, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  target.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  picture.value = target.texture;

  // Drawn four times from a quarter of a dot beside, each band leaning another way each time, and evened out.
  async function make() {
    if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return false;
    const one = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }), sum = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false });
    const draw = new THREE.ShaderMaterial({
      name: 'rail_stars_draw', side: THREE.DoubleSide, uniforms: { map: { value: near.material.map }, uSize: { value: new THREE.Vector2(W, H) }, uBand: { value: new THREE.Vector4() }, uSide: { value: 1 } },
      vertexShader: 'attribute vec3 aAt; uniform vec2 uSize; uniform vec4 uBand; uniform float uSide; varying vec2 vLay; void main() { vLay = uv; gl_Position = vec4((aAt.xy + uBand.xy + uBand.zw * aAt.z) / uSize * 2.0 - 1.0, -uSide * aAt.z * 0.02, 1.0); }',
      fragmentShader: 'uniform sampler2D map; varying vec2 vLay; void main() { gl_FragColor = vec4(texture2D(map, vLay).rgb, 1.0); }',
    });
    const add = new THREE.ShaderMaterial({
      name: 'rail_stars_even', depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uFrom: { value: one.texture }, uShare: { value: 0.25 } },
      vertexShader: 'void main() { gl_Position = vec4(position, 1.0); }', fragmentShader: 'uniform sampler2D uFrom; uniform float uShare; void main() { gl_FragColor = texelFetch(uFrom, ivec2(gl_FragCoord.xy), 0) * uShare; }',
    });
    const all = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const stars = new THREE.Mesh(g, draw), sheet = new THREE.Mesh(all, add), stage = new THREE.Scene(), cam = new THREE.Camera();
    stars.frustumCulled = sheet.frustumCulled = false;
    const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, colour: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
    const put = () => { renderer.setRenderTarget(was.target); renderer.autoClear = was.auto; renderer.setClearColor(was.colour, was.alpha); };
    const show = (thing, into) => { stage.children = [thing]; renderer.setRenderTarget(into); renderer.render(stage, cam); };
    try {
      stage.children = [stars, sheet];
      renderer.setRenderTarget(one);
      const built = renderer.compileAsync(stage, cam);
      put();
      await built;
      renderer.autoClear = false;
      renderer.setClearColor(0, 0);
      renderer.setRenderTarget(sum); renderer.clear();
      for (let k = 0; k < 4; k++) {
        renderer.setRenderTarget(one); renderer.clear();
        for (const b of plan.bands(k)) { draw.uniforms.uBand.value.set(...b.shift, ...b.lean); draw.uniforms.uSide.value = b.side; show(stars, one); }
        show(sheet, sum);
      }
      Object.assign(add, { blending: THREE.NoBlending });
      add.uniforms.uFrom.value = sum.texture; add.uniforms.uShare.value = 1;
      show(sheet, target);
    } finally {
      stage.children = [];
      put();
      for (const t of [one, sum, draw, add, all]) t.dispose();
    }
    taken.value = 1;
    return true;
  }
  let made = false;
  // A graphics card that was reset has lost the picture.
  renderer.domElement.addEventListener('webglcontextrestored', () => { if (made) { taken.value = 0; make(); } });
  return { taken, make: async () => (made = await make()) };
}
