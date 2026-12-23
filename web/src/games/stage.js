// A game on a table in the house, drawn by the house's own renderer over the room: the room's last picture held on the
// graphics card and let go soft, and over it the game's scene, its edges and tones as on a canvas of its own. The page
// never waits for any of it: nothing is read back but the small pictures for the cards, and those when they are done.
import * as THREE from 'three';
import { prepare } from '../range/room.js';
import { inSlices } from '../pure/slices.js';

const quad = (uniforms, main, over = false) => new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms, transparent: over, premultipliedAlpha: over, blending: over ? THREE.NormalBlending : THREE.NoBlending,
  vertexShader: 'in vec3 position; out vec2 at; void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `precision highp float; in vec2 at; out vec4 colour; ${main}`,
});
// Colours go in and out as the bytes they are on the screen; `samples`: how finely edges are smoothed.
const target = (w, h, samples = 0) => {
  const t = new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { samples, depthBuffer: samples > 0, resolveDepthBuffer: false });
  t.texture.internalFormat = 'RGBA8';
  return t;
};

export function makeStage(renderer) {
  const board = target(1, 1, 4);
  // three draws into such a target as it draws to the screen: toned, and in the screen's colours.
  const asScreen = t => { t.isXRRenderTarget = true; t.texture.colorSpace = THREE.SRGBColorSpace; return t; };
  asScreen(board);
  const tri = new THREE.BufferGeometry(), flat = new THREE.OrthographicCamera(), mesh = new THREE.Mesh(tri), nothing = new THREE.Scene(), one = new THREE.Scene();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  mesh.frustumCulled = false; one.add(mesh);
  const src = { value: null }, sharp = { value: null }, soft = { value: null }, far = { value: 0 }, top = { value: board.texture }, k = { value: 1 };
  const shrink = quad({ src }, `uniform sampler2D src;
    void main() {
      vec2 px = vec2(dFdx(at.x), dFdy(at.y)); vec4 s = vec4(0.0);
      for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) s += texture(src, at + (vec2(float(i), float(j)) / 4.0 - 0.375) * px);
      colour = s / 16.0;
    }`);
  // Mitchell's filter, as a browser enlarges a picture smoothly.
  const grow = quad({ src }, `uniform sampler2D src;
    vec4 w(float t) {
      vec4 x = vec4(1.0 + t, t, 1.0 - t, 2.0 - t), y = x * x, z = y * x;
      return vec4(-7.0 / 18.0 * z.x + 2.0 * y.x - 10.0 / 3.0 * x.x + 16.0 / 9.0, 7.0 / 6.0 * z.y - 2.0 * y.y + 8.0 / 9.0,
        7.0 / 6.0 * z.z - 2.0 * y.z + 8.0 / 9.0, -7.0 / 18.0 * z.w + 2.0 * y.w - 10.0 / 3.0 * x.w + 16.0 / 9.0);
    }
    void main() {
      ivec2 size = textureSize(src, 0); vec2 p = at * vec2(size) - 0.5, f = fract(p); ivec2 o = ivec2(floor(p)) - 1; vec4 a = w(f.x), b = w(f.y), s = vec4(0.0);
      for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) s += a[i] * b[j] * texelFetch(src, clamp(o + ivec2(i, j), ivec2(0), size - 1), 0);
      colour = s;
    }`);
  // An eye on the lit board sees the room behind it lighter as well as softer.
  const room = quad({ sharp, soft, k: far }, `uniform sampler2D sharp, soft; uniform float k;
    void main() { vec4 a = texture(sharp, at), b = texture(soft, at); colour = mix(a, vec4(min(b.rgb * 1.68, 1.0), b.a), k); }`);
  const over = quad({ top, k }, 'uniform sampler2D top; uniform float k; void main() { colour = texture(top, at) * k; }', true);
  let kept = null, pics = null;

  // Draws with the board's own look, whatever the house's renderer is set to, and leaves that as it was.
  function asBoard(fn, into = board) {
    const { shadowMap } = renderer, was = [renderer.getRenderTarget(), renderer.toneMapping, renderer.toneMappingExposure, shadowMap.enabled, shadowMap.type, shadowMap.autoUpdate];
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
    shadowMap.enabled = true; shadowMap.type = THREE.PCFSoftShadowMap; shadowMap.autoUpdate = false;
    try { renderer.setRenderTarget(into); return fn(); } finally {
      renderer.setRenderTarget(was[0]); renderer.toneMapping = was[1]; renderer.toneMappingExposure = was[2];
      shadowMap.enabled = was[3]; shadowMap.type = was[4]; shadowMap.autoUpdate = was[5]; shadowMap.needsUpdate = false;
    }
  }
  function draw(material, into) {
    const was = renderer.getRenderTarget(), clear = renderer.autoClear;
    mesh.material = material;
    renderer.autoClear = false;
    try { renderer.setRenderTarget(into); renderer.render(one, flat); } finally { renderer.setRenderTarget(was); renderer.autoClear = clear; }
  }

  // For building shaders ahead of their first use (`prepare`, range/room.js): runs `fn` with what they are built for in
  // place, drawing into `t`. three also builds them for as many cutting planes as the thing drawn last had: none here.
  const plain = target(1, 1), corner = asScreen(target(1, 1));
  const built = t => fn => {
    const was = renderer.getRenderTarget();
    try { renderer.setRenderTarget(plain); renderer.render(nothing, flat); renderer.setRenderTarget(t); return fn(); } finally { renderer.setRenderTarget(was); }
  };
  const quads = (...list) => new THREE.Group().add(...list.map(m => new THREE.Mesh(tri, m)));

  return {
    // How the board's things are drawn, and their shadows.
    as: fn => asBoard(() => built(corner)(fn)), asShade: fn => asBoard(() => built(plain)(fn)),
    async ready(rest) {
      await prepare(renderer, quads(shrink, grow), flat, { rest, as: [built(plain)] });
      await prepare(renderer, quads(room, over), flat, { rest, as: [built(null)] });
      for (const [m, into] of [[shrink, plain], [grow, plain], [room, corner], [over, corner]]) draw(m, into);
    },
    // Each thing in the scene drawn once by itself, out of sight, so all it needs is on the graphics card before it shows.
    async first(scene, camera, rest) {
      const things = [], seen = new Set();
      scene.traverse(o => { if (o.isMesh || o.isSprite) things.push([o, o.layers.mask]); });
      for (const [o] of things) o.layers.set(31);
      const unlike = things.filter(([o]) => { const k = `${o.geometry.id} ${o.material.id}`; return !seen.has(k) && seen.add(k); });
      await inSlices(unlike, ([o, mask]) => {
        o.layers.mask = mask;
        asBoard(() => { renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera); }, corner);
        o.layers.set(31);
      }, { rest, budget: 5 });
      for (const [o, mask] of things) o.layers.mask = mask;
    },
    // The scene as the board, `shade` its shadows drawn anew first.
    paint(scene, camera, shade) {
      const r = Math.min(devicePixelRatio || 1, 2), w = Math.floor(innerWidth * r), h = Math.floor(innerHeight * r);
      if (board.width !== w || board.height !== h) board.setSize(w, h);
      asBoard(() => { renderer.shadowMap.needsUpdate = shade; renderer.render(scene, camera); });
    },
    // The board over whatever is on the screen, `much` of it.
    over(much = 1) { k.value = much; draw(over, null); },
    // The picture on the screen now is the room from here on, sharp and soft.
    hold() {
      const { width, height } = renderer.domElement, w = Math.min(1280, innerWidth), h = Math.round((w * innerHeight) / innerWidth), fits = pics?.[0].width === w && pics[0].height === h;
      if (!kept || kept.image.width !== width || kept.image.height !== height) { kept?.dispose(); kept = new THREE.FramebufferTexture(width, height); kept.minFilter = kept.magFilter = THREE.LinearFilter; }
      if (!fits) { pics?.forEach(t => t.dispose()); pics = [0, 1, 2].map(i => target(w >> i, h >> i)); }
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(null);
      renderer.copyFramebufferToTexture(kept);
      renderer.setRenderTarget(was);
      // Halved twice, then doubled back.
      for (const [from, to, how] of [[kept, 1, shrink], [1, 2, shrink], [2, 1, grow], [1, 0, grow]]) { src.value = from === kept ? kept : pics[from].texture; draw(how, pics[to]); }
      sharp.value = kept; soft.value = pics[0].texture;
    },
    // The room, `much` of the way to soft, and the board over it.
    all(much) { far.value = much; draw(room, null); this.over(); },
    // The scene drawn small for a card, `w` by `h` pixels, once the graphics card has it: the page goes on meanwhile.
    async small(scene, camera, w, h, shade) {
      const t = asScreen(target(w, h, 4)), px = new Uint8Array(w * h * 4);
      try {
        asBoard(() => { renderer.shadowMap.needsUpdate = shade; renderer.render(scene, camera); }, t);
        await renderer.readRenderTargetPixelsAsync(t, 0, 0, w, h, px);
      } finally { t.dispose(); }
      // Bottom row first and the colours already thinned by how see-through they are; a page's picture has neither.
      const out = new ImageData(w, h), d = out.data;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = ((h - 1 - y) * w + x) * 4, o = (y * w + x) * 4, a = px[i + 3];
        for (let c = 0; c < 3; c++) d[o + c] = a ? (px[i + c] * 255) / a : 0;
        d[o + 3] = a;
      }
      return out;
    },
    letGo() { kept?.dispose(); pics?.forEach(t => t.dispose()); kept = pics = null; },
    dispose() { this.letGo(); for (const t of [board, plain, corner]) t.dispose(); tri.dispose(); for (const m of [shrink, grow, room, over]) m.dispose(); },
  };
}
