import * as THREE from 'three';
import { EffectComposer, RenderPass, Pass, EffectPass, Effect, EffectAttribute, BloomEffect, VignetteEffect, NoiseEffect, BlendFunction } from 'postprocessing';
import { TIERS, TIER_ORDER, effectsOf, ratioOf, samplesOf } from './pure/tier.js';
import { makeRebuilder, STALE } from './pure/rebuild.js';
import { inSlices } from './pure/slices.js';
import { pause as breath } from './pace.js';
import { logsWhileThere, useAhead } from './useahead.js';
import { drawOnce } from './drawahead.js';
import { usePictures } from './canvastex.js';

// Colours per corner are read inside their piece: with several samples a dot, one read past its edge is a white dot.
for (const part of ['color_pars_vertex', 'color_pars_fragment']) THREE.ShaderChunk[part] = THREE.ShaderChunk[part].replaceAll('varying ', 'centroid varying ');

export { TIERS };

// Blender is Z-up with the room's north at +Y; glTF/three is Y-up, so Blender (x, y, z) lands at (x, z, -y).
export const b2t = (x, y, z) => new THREE.Vector3(x, z, -y);

// The mosaic over the toy head (and its mirror image) blurs what is round each pixel, so it has its own pass ahead of the others.
const MOSAIC_FS = `uniform vec2 centre, centre2, drift; uniform float radius, radius2, cells, aspect;
  vec3 block(vec2 at, vec2 cell) {
    vec3 s = vec3(0.0);
    // A fixed level: these reads sit behind a branch only some pixels take, where the implicit level is undefined.
    for (int a = 0; a < 4; a++) for (int b = 0; b < 4; b++) s += textureLod(inputBuffer, at + (vec2(float(a), float(b)) - 1.5) * cell * 0.36, 0.0).rgb;
    return s / 16.0;
  }
  vec3 veil(vec3 col, vec2 uv, vec2 c, float r) {
    float k = 1.0 - smoothstep(0.62 * r, 1.2 * r, length((uv - c) * vec2(aspect / 0.85, 1.0)));
    if (k <= 0.0) return col;
    vec2 cell = vec2(r / cells / aspect, r / cells);
    vec2 h = (uv - c) / cell + drift - 0.5, i = floor(h), f = fract(h);
    vec2 at = c + (i + 0.5 - drift) * cell;
    vec3 q00 = block(at, cell), q10 = block(at + vec2(cell.x, 0.0), cell), q01 = block(at + vec2(0.0, cell.y), cell), q11 = block(at + cell, cell);
    vec3 soft = mix(mix(q00, q10, f.x), mix(q01, q11, f.x), f.y);
    vec2 n = smoothstep(0.44, 0.56, f);
    vec3 hard = mix(mix(q00, q10, n.x), mix(q01, q11, n.x), n.y);
    return mix(col, mix(soft, hard, 0.22), k);
  }
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    vec3 col = inputColor.rgb;
    if (radius > 0.0) col = veil(col, uv, centre, radius);
    if (radius2 > 0.0) col = veil(col, uv, centre2, radius2);
    outputColor = vec4(col, inputColor.a);
  }`;

// How dark the picture's corners go.
const VIGNETTE = 0.55, GRAIN = 0.35;
export function makeEngine(canvas, coarse) {
  // The low quality has no effects chain to smooth edges in, so a phone's canvas does it.
  // alpha: the live video plays in a page layer under the canvas, seen through a see-through hole in the picture.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: coarse, powerPreference: 'high-performance', stencil: false, alpha: true });
  logsWhileThere(renderer);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.info.autoReset = false;
  usePictures(renderer);
  // What the card can draw into, asked once: the page waits at such a question until the card has caught up.
  const gl = renderer.getContext(), fine = ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some(x => renderer.extensions.has(x));
  const allowed = gl.getInternalformatParameter(gl.RENDERBUFFER, fine ? gl.RGBA16F : gl.SRGB8_ALPHA8, gl.SAMPLES);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0f1c);
  scene.fog = new THREE.FogExp2(0x0a0f1c, 0.05);
  const camera = new THREE.PerspectiveCamera(coarse ? 60 : 55, 1, 0.05, 120);
  const mosaicU = { centre: new THREE.Uniform(new THREE.Vector2()), centre2: new THREE.Uniform(new THREE.Vector2()), drift: new THREE.Uniform(new THREE.Vector2()),
    radius: new THREE.Uniform(0), radius2: new THREE.Uniform(0), cells: new THREE.Uniform(3.4), aspect: new THREE.Uniform(1) };
  const onTier = [], layers = [];
  let composer = null, tier = TIERS.medium, wanted = null, asked = 0, chains = null, bg = null, bgOn = true;
  // A new size wipes the picture; it stays wiped until the next draw.
  let cleared = false, sizedAt = 0;

  // The world outside the glass is its own scene with its own far-reaching camera, drawn first; the loft goes on top.
  // Layers are scenes of their own drawn with it. One marked `under` (the range's rooms) goes in before the loft and
  // shares its depth, so each hides the other properly and the loft's see-through things (my shadow on the floor)
  // still show over it; the rest (the gun in the hand, on a fresh depth and its own camera) go on top.
  function drawScenes(target) {
    renderer.setRenderTarget(target);
    renderer.autoClear = false;
    renderer.clear();
    if (bgOn) renderer.render(bg.scene, bg.camera);
    renderer.clearDepth();
    drawLayers(true);
    renderer.render(scene, camera);
    drawLayers(false);
    renderer.autoClear = true;
  }
  // under: true or false draws that half of the layers; left out, all of them.
  function drawLayers(under) {
    for (const l of layers) {
      if (!l.on() || (under !== undefined && !!l.under !== under)) continue;
      if (l.clearDepth) renderer.clearDepth();
      renderer.render(l.scene, l.camera || camera);
    }
  }
  class BackgroundPass extends Pass {
    constructor() { super('BackgroundPass'); this.needsSwap = false; }
    render(r, inputBuffer) { drawScenes(this.renderToScreen ? null : inputBuffer); }
  }
  // Without the world outside, the loft is drawn the plain way and the layers go over it.
  class LayersPass extends Pass {
    constructor() { super('LayersPass'); this.needsSwap = false; }
    render(r, inputBuffer) {
      if (!layers.some(l => l.on())) return;
      renderer.setRenderTarget(this.renderToScreen ? null : inputBuffer);
      renderer.autoClear = false;
      drawLayers();
      renderer.autoClear = true;
    }
  }

  // The effects chain for a tier: its passes made and their shaders written, nothing drawn yet.
  function makeChain(t) {
    if (!t.post) return null;
    const c = new EffectComposer(renderer, { frameBufferType: fine ? THREE.HalfFloatType : THREE.UnsignedByteType });
    // Only the picture that things are drawn into needs its edges smoothed and a depth, and nobody reads that depth.
    c.fit = () => { const { x, y } = renderer.getDrawingBufferSize(new THREE.Vector2()); c.inputBuffer.samples = samplesOf(t.samples, allowed, x * y); };
    c.fit();
    c.inputBuffer.resolveDepthBuffer = c.outputBuffer.depthBuffer = false;
    if (bg) c.addPass(new BackgroundPass());
    else { c.addPass(new RenderPass(scene, camera)); c.addPass(new LayersPass()); }
    c.addPass(new EffectPass(camera, new Effect('Mosaic', MOSAIC_FS, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map(Object.entries(mosaicU)) })));
    const fx = [];
    if (t.bloom) fx.push(new BloomEffect({ luminanceThreshold: 0.82, luminanceSmoothing: 0.25, intensity: 1.15, mipmapBlur: true, radius: 0.72 }));
    fx.push(c.vignette = new VignetteEffect({ offset: 0.32, darkness: VIGNETTE }));
    if (t.grain) { fx.push(c.grain = new NoiseEffect({ blendFunction: BlendFunction.SOFT_LIGHT, premultiply: true })); c.grain.blendMode.opacity.value = GRAIN; }
    c.addPass(new EffectPass(camera, ...fx));
    return c;
  }
  function buildPost() {
    composer?.dispose();
    composer = makeChain(tier);
    resize();
  }
  // Every shader of a chain built off the frame, a slice at a time, both ways it may draw (into a picture, and to the
  // screen for its last pass), and every picture it draws into made on the graphics card, so its first frame has
  // nothing left to build.
  async function readyChain(c, stale) {
    if (!c || !renderer.compileAsync) return;
    const mats = new Set(), targets = new Set([c.inputBuffer, c.outputBuffer]), seen = new Set();
    const look = (o, depth) => {
      if (!o || typeof o !== 'object' || seen.has(o) || depth > 5) return;
      seen.add(o);
      if (o.isMaterial) { mats.add(o); return; }
      if (o.isMesh) { for (const m of [].concat(o.material || [])) look(m, depth + 1); return; }
      if (o.isRenderTarget || o.isWebGLRenderTarget) { targets.add(o); return; }
      if (o.isTexture || o.isWebGLRenderer || o.isObject3D || o.isBufferGeometry) return;
      for (const v of Object.values(o)) look(v, depth + 1);
    };
    for (const p of c.passes) look(p, 0);
    // Only a pass that draws to the screen needs its shader built that way too; all draw into pictures.
    const toScreen = new Set(c.passes.filter(p => p.renderToScreen && p.fullscreenMaterial).map(p => p.fullscreenMaterial));
    await inSlices([...targets], t => { if (stale()) throw STALE; renderer.initRenderTarget(t); }, { rest: breath });
    const tri = new THREE.BufferGeometry(), flat = new THREE.OrthographicCamera(), picture = new THREE.WebGLRenderTarget(1, 1);
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    try {
      for (const [target, list] of [[picture, mats], [null, toScreen]]) {
        const jobs = [];
        // A build stopped part way still waits for the shaders it asked for: three's wait throws once their materials go.
        try {
          await inSlices([...list], m => {
            if (stale()) throw STALE;
            const was = renderer.getRenderTarget();
            try { renderer.setRenderTarget(target); jobs.push(renderer.compileAsync(new THREE.Mesh(tri, m), flat)); } finally { renderer.setRenderTarget(was); }
          }, { rest: breath });
        } finally { await Promise.all(jobs); }
      }
    } finally { tri.dispose(); picture.dispose(); }
    await useAhead(renderer, mats, { rest: breath, stale });
  }
  // The chain for a set of effects, built in the background; the tier last asked for has that set.
  async function buildChain(effects, { made, stale }) {
    await breath();
    if (stale()) throw STALE;
    const c = makeChain(TIERS[effectsOf(wanted) === effects ? wanted : TIER_ORDER.find(t => effectsOf(t) === effects)]);
    made.push(c);
    await readyChain(c, stale);
    if (stale()) throw STALE;
    return c;
  }
  const ratioNow = () => Math.max(ratioOf(wanted, devicePixelRatio), asked);
  function apply(name) {
    tier = TIERS[name];
    renderer.setPixelRatio(ratioOf(name, devicePixelRatio));
  }
  function swapChain(c) {
    const old = composer;
    composer = c;
    resize();
    old?.dispose();
  }
  function resize() {
    const w = innerWidth, h = innerHeight;
    if (wanted && renderer.getPixelRatio() !== ratioNow()) renderer.setPixelRatio(ratioNow());
    renderer.setSize(w, h, false);
    composer?.fit();
    composer?.setSize(w, h);
    sizedAt = renderer.getPixelRatio();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    cleared = true;
  }
  // A change of tier: the sharpness changes at once (the old chain keeps drawing at the new size); a new set of effects
  // is built in the background, at that size, and swapped in when it is ready. The first tier, while the house loads,
  // is built at once. Resizing the picture while a new chain was being swapped in held the frame twice as long.
  function setTier(name) {
    for (const f of onTier) f(name);
    wanted = name;
    apply(name);
    if (!chains) return buildNow();
    resize();
    chains.want(effectsOf(name));
  }
  function buildNow() {
    chains?.stop();
    buildPost();
    chains = makeRebuilder({ current: effectsOf(wanted), build: buildChain, swap: swapChain, discard: made => made.forEach(c => c?.dispose()), onError: e => console.warn('[engine] the effects could not be built', e) });
  }
  // A lost graphics card takes the shaders of a half-built set with it, and that build would wait for them for ever.
  canvas.addEventListener('webglcontextrestored', () => { if (chains && (chains.building || chains.current !== chains.target)) buildNow(); });
  function render(dt) {
    cleared = false;
    if (composer) composer.render(dt);
    else if (bg) drawScenes(null);
    else { renderer.render(scene, camera); if (layers.some(l => l.on())) { renderer.autoClear = false; drawLayers(); renderer.autoClear = true; } }
  }
  // How much of the dark corners and of the grain there is (0 to 1): numbers in the shader, so nothing is rebuilt.
  function finish(much) { if (composer) { composer.vignette.darkness = VIGNETTE * much; if (composer.grain) composer.grain.blendMode.opacity.value = GRAIN * much; } }
  // The canvas sharper than the quality has it, while a game is drawn over the room's last picture (null: as it was). The
  // effects keep their size, so nothing is made anew for them.
  function sharpen(ratio) {
    asked = ratio || 0;
    const own = ratioOf(wanted, devicePixelRatio), to = ratioNow();
    if (to !== renderer.getPixelRatio()) { renderer.setPixelRatio(to); cleared = !ratio; }
    if (!ratio && sizedAt !== own) resize();
  }
  // A scene drawn with the loft each frame while `on()` says so. under: before the loft, sharing its depth;
  // clearDepth: start from a fresh depth (the gun in the hand never pokes through a wall); camera: its own, or the loft's.
  function addLayer(layer) { layers.push({ on: () => true, ...layer }); return layer; }
  function setBackground(outside) { bg = outside; scene.background = null; buildPost(); }
  // The shaders three's compile leaves for the first frame (or reflection) to build, holding the page while it does:
  // those of things cut by their own planes (the print), built for the planes of whatever was drawn last. A draw of
  // nothing with as many planes sets that count.
  async function readyMissed(picture) {
    const cut = new Map();
    scene.traverse(o => {
      for (const m of [].concat(o.material || [])) {
        if (renderer.localClippingEnabled && m.clippingPlanes?.length && !m.clipIntersection) cut.set(o, m);
      }
    });
    const was = renderer.getRenderTarget(), planes = renderer.clippingPlanes, jobs = [], nothing = new THREE.Scene();
    const planesTo = p => { renderer.clippingPlanes = p; renderer.setRenderTarget(picture); renderer.render(nothing, camera); renderer.clippingPlanes = planes; };
    try {
      for (const [o, m] of cut) {
        planesTo([...planes, ...m.clippingPlanes]);
        for (const target of [null, picture]) { renderer.setRenderTarget(target); jobs.push(renderer.compileAsync(o, camera, scene)); }
      }
    } finally {
      // Back to no planes, or every shader built after this would be built for them.
      if (cut.size) planesTo(planes);
      renderer.clippingPlanes = planes; renderer.setRenderTarget(was);
    }
    await Promise.all(jobs);
  }
  // Every shader of the house and of the world outside, asked of the graphics card a slice at a time, both ways three
  // draws: straight to the screen (the low tier) and into a picture (every other tier and the reflections), so a change of
  // tier or a first look somewhere new has nothing left to build. three picks the way by what is being drawn into when it is
  // asked, so a picture is put in place to ask. The card builds them beside whatever else goes on; warmUp waits for them.
  async function askShaders() {
    const picture = new THREE.WebGLRenderTarget(1, 1), some = 12;
    for (const [s, cam] of [[scene, camera], bg && [bg.scene, bg.camera]].filter(Boolean)) {
      const things = [], groups = [];
      s.traverse(o => { if (o.material) things.push(o); });
      for (let i = 0; i < things.length; i += some) groups.push(things.slice(i, i + some));
      for (const target of [null, picture]) await inSlices(groups, group => {
        const was = renderer.getRenderTarget();
        try { renderer.setRenderTarget(target); renderer.compile({ traverse: f => group.forEach(f), traverseVisible() {} }, cam, s); } finally { renderer.setRenderTarget(was); }
      }, { rest: breath });
    }
    picture.dispose();
  }
  // Every shader is prepared while the loading screen is up, hidden things included, so nothing coming into view later
  // (the mirror, the range targets, the telescope) stalls a frame while the graphics card builds its program.
  // `told`: how far it has come, 0 to 1, by what each part takes.
  async function warmUp(told = () => {}) {
    const hidden = [];
    const each = (from, to, count, work) => { let n = 0; return x => { told(from + (to - from) * (++n / count)); return work(x); }; };
    scene.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    try {
      // Most were asked for while the last things were set out; now those of what has come since.
      await askShaders();
      const picture = new THREE.WebGLRenderTarget(1, 1);
      if (renderer.compileAsync) await readyMissed(picture);
      picture.dispose();
      told(0.1);
      // And each first used now, its logs read while nobody is waiting (see useahead.js).
      const used = new Set();
      for (const [s] of [[scene], bg && [bg.scene]].filter(Boolean)) s.traverse(o => { for (const m of [].concat(o.material || [])) used.add(m); });
      // A few at a time with a breath between (each waited for until the card has built it), so the page never stalls
      // for seconds while my story plays over the loading.
      await useAhead(renderer, used, { logs: true, rest: breath, told: k => told(0.1 + 0.45 * k) });
      // Pictures go to the graphics card the first time they are drawn: a 4096 px lightmap is a long stall, so send
      // every one now instead of when its zone first comes into view.
      const textures = new Set();
      for (const s of [scene, bg?.scene]) s?.traverse(o => {
        for (const m of [].concat(o.material || [])) for (const v of Object.values(m)) if (v?.isTexture && !v.isRenderTargetTexture) textures.add(v);
      });
      await inSlices([...textures], each(0.55, 0.7, textures.size, t => renderer.initTexture(t)), { rest: breath });
      // Reflections (the mirror, the studio floor) set up their own picture the first time they are seen; look at each
      // one once now, from in front of it.
      scene.updateMatrixWorld();
      const eye = new THREE.PerspectiveCamera(50, 1, 0.05, 50), c = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Quaternion();
      // One at a time with a breath between, each one's shaders built in the background first, so no reflection holds
      // the page for long.
      const mirrors = [];
      scene.traverse(o => { if (o.isReflector) mirrors.push(o); });
      for (const [i, o] of mirrors.entries()) {
        told(0.7 + 0.1 * i / mirrors.length);
        await breath();
        o.getWorldPosition(c); n.set(0, 0, 1).applyQuaternion(o.getWorldQuaternion(q));
        eye.position.copy(c).addScaledVector(n, 2); eye.lookAt(c); eye.updateMatrixWorld();
        const rt = o.getRenderTarget?.();
        if (rt && renderer.compileAsync) { const was = renderer.getRenderTarget(); let job; try { renderer.setRenderTarget(rt); job = renderer.compileAsync(scene, eye); } finally { renderer.setRenderTarget(was); } await job; }
        o.onBeforeRender(renderer, scene, eye);
      }
      await drawOnce(renderer, [bg?.scene, scene].filter(Boolean), { screen: !composer, samples: composer?.inputBuffer.samples || 0, rest: breath, told: k => told(0.8 + 0.2 * k) });
    } finally { for (const o of hidden) o.visible = false; }
    // One real frame through the whole pipeline, the effects' shaders built first.
    await readyChain(composer, () => false);
    await breath();
    render(0);
  }
  // The same first draw for scenes that come later (the range's rooms).
  const drawAhead = (scenes, rest) => drawOnce(renderer, scenes, { screen: !composer, samples: composer?.inputBuffer.samples || 0, rest });
  addEventListener('resize', resize);
  // Moved to a sharper screen, or a plainer one, the window can keep its size, and nothing says "resize".
  (function watchRatio() { matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener?.('change', () => { resize(); watchRatio(); }, { once: true }); })();
  // Sized now, before the loading screen moves: the first resize waits for the graphics card to catch up.
  resize();
  return { renderer, scene, camera, mosaicU, setTier, resize, render, finish, sharpen, setBackground, askShaders, warmUp, drawAhead, addLayer, onTier: f => onTier.push(f),
    // The world outside is not drawn while nothing of it can be seen (at the range's firing line).
    showBackground(on) { bgOn = on; }, get tier() { return tier; }, get cleared() { return cleared; } };
}
