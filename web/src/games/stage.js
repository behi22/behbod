// A game on a table in the house, drawn by the house's own renderer. The house's last picture is held sharp, and once more
// without the table's top and what lies on it; that one goes soft, and the top is drawn over it live, by the same camera, in
// the same light and colours. So what is played on never changes as the room round it goes out of focus. The page never waits
// for any of it: nothing is read back but the small pictures for the cards, and those when they are done.
import * as THREE from 'three';
import { prepare } from '../range/room.js';

const quad = (uniforms, main) => new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms, blending: THREE.NoBlending,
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
  // three draws into such a target as it draws to the screen, in the screen's colours.
  const asScreen = t => { t.isXRRenderTarget = true; t.texture.colorSpace = THREE.SRGBColorSpace; return t; };
  asScreen(board);
  const tri = new THREE.BufferGeometry(), flat = new THREE.OrthographicCamera(), mesh = new THREE.Mesh(tri), nothing = new THREE.Scene(), one = new THREE.Scene();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  mesh.frustumCulled = false; one.add(mesh);
  const src = { value: null }, sharp = { value: null }, soft = { value: null }, much = { value: 0 }, top = { value: board.texture };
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
  // The game over the soft room, mixed into the sharp picture of both.
  const room = quad({ sharp, soft, top, much }, `uniform sampler2D sharp, soft, top; uniform float much;
    void main() { vec4 t = texture(top, at); colour = mix(texture(sharp, at), texture(soft, at) * (1.0 - t.a) + t, much); }`);
  let kept = null, without = null, pics = null;

  // `clear`: whether what is drawn starts on an empty picture.
  function into(t, fn, clear = true) {
    const was = renderer.getRenderTarget(), cleared = renderer.autoClear;
    renderer.autoClear = clear;
    try { renderer.setRenderTarget(t); return fn(); } finally { renderer.setRenderTarget(was); renderer.autoClear = cleared; }
  }
  // The picture on the screen now, in a texture of its own size.
  function grab(t) {
    const { width, height } = renderer.domElement;
    if (!t || t.image.width !== width || t.image.height !== height) { t?.dispose(); t = new THREE.FramebufferTexture(width, height); t.minFilter = t.magFilter = THREE.LinearFilter; }
    into(null, () => renderer.copyFramebufferToTexture(t));
    return t;
  }
  function draw(material, t) { mesh.material = material; into(t, () => renderer.render(one, flat), false); }

  // For building shaders ahead of their first use (`prepare`, range/room.js): runs `fn` with what they are built for in
  // place, drawing into `t`. three also builds them for as many cutting planes as the thing drawn last had: none here.
  const plain = target(1, 1), corner = asScreen(target(1, 1));
  const built = t => fn => { into(plain, () => renderer.render(nothing, flat)); return into(t, fn); };
  const quads = (...list) => new THREE.Group().add(...list.map(m => new THREE.Mesh(tri, m)));

  return {
    // How the things on the table are drawn.
    as: built(corner),
    async ready(rest) {
      await prepare(renderer, quads(shrink, grow), flat, { rest, as: [built(plain)] });
      await prepare(renderer, quads(room), flat, { rest, as: [built(null)] });
      for (const [m, t] of [[shrink, plain], [grow, plain], [room, corner]]) draw(m, t);
    },
    // `things` drawn once out of sight, so all they need is on the graphics card before they show.
    first(things, camera) { into(corner, () => renderer.render(things, camera)); },
    paint(things, camera) {
      const r = Math.min(devicePixelRatio || 1, 2), w = Math.floor(innerWidth * r), h = Math.floor(innerHeight * r);
      if (board.width !== w || board.height !== h) board.setSize(w, h);
      into(board, () => renderer.render(things, camera));
    },
    // The picture on the screen now is the house as it is left.
    hold() { kept = grab(kept); sharp.value = soft.value = kept; },
    // The one on the screen now is the room without the game: soft from here on.
    soften() {
      const w = Math.min(1280, innerWidth), h = Math.round((w * innerHeight) / innerWidth);
      without = grab(without);
      if (pics?.[0].width !== w || pics[0].height !== h) { pics?.forEach(t => t.dispose()); pics = [0, 1, 2].map(i => target(w >> i, h >> i)); }
      // Halved twice, then doubled back.
      for (const [from, to, how] of [[null, 1, shrink], [1, 2, shrink], [2, 1, grow], [1, 0, grow]]) { src.value = from ? pics[from].texture : without; draw(how, pics[to]); }
      without.dispose(); without = null;
      soft.value = pics[0].texture;
      sharp.value ||= soft.value;
    },
    // Both on the screen, `k` of the way from the house as it was left to the game over the soft room.
    show(k) { much.value = k; draw(room, null); },
    // Things drawn small for a card, `w` by `h` pixels, once the graphics card has it: the page goes on meanwhile.
    async small(things, camera, w, h) {
      const t = asScreen(target(w, h, 4)), px = new Uint8Array(w * h * 4);
      try {
        into(t, () => renderer.render(things, camera));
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
    letGo() { for (const t of [kept, without, ...(pics || [])]) t?.dispose(); kept = without = pics = sharp.value = soft.value = null; },
    dispose() { this.letGo(); for (const t of [board, plain, corner]) t.dispose(); tri.dispose(); for (const m of [shrink, grow, room]) m.dispose(); },
  };
}
