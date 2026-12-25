import * as THREE from 'three';
import { RUGS, laid, spot } from './pure/rugs.js';
import { makeFringe, makeLoops } from './pure/rugshape.js';
import { TILES, makeSurface } from './pure/tufts.js';
import { settle, soon, patience } from './pace.js';

// The rugs. A rug's picture holds one dot a knot, pure dyes, with the pile's height in its alpha; the light on it is a
// second small picture, baked in the finished house. So its colours stay sharp however near you come, and nothing of it
// is in the rooms' own light. Far away the picture's smaller copies are all there is, and it lies calm. The floor under a
// rug has no light of its own, so every rug lies there from the start, plain in its own colour until its pictures come.
const EDGE = { cord: 1, bound: 2, tray: 3, end: 4 }, LOOPS = 5;
const FRINGE_TILE = 0.3;

const COMMON = `
uniform sampler2D uLight;
uniform vec3 uLamp, uDay;
varying vec3 vPlace, vFacing, vAt;
varying vec2 vLay;
vec3 shoulder(vec3 x) { return x * (1.0 + x / 6.0) / (1.0 + x); }
// The house's own finish: exposure, a soft shoulder, then the lamps and the day over it.
vec3 finished(vec3 x) { return shoulder(x * 1.3) * uLamp * uDay; }
vec3 lightHere() { vec3 x = texture2D(uLight, vLay).rgb; return x / (1.0 - min(x, 0.996)); }
`;

const HEAD = `${COMMON}
uniform sampler2D uKnots, uTile;
uniform vec2 uSize, uHalf, uSun, uLie;
uniform vec3 uBind, uWarp, uRight, uDown;
uniform float uKnot, uPer, uDeep, uAbrash;
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
`;

const BODY = `{
  vec2 l = vAt.xy / uKnot, dx = dFdx(l), dy = dFdy(l), foot = fwidth(l);
  // How well single knots can be told apart from here.
  float near = 1.0 - smoothstep(0.35, 1.3, max(foot.x, foot.y));
  vec4 tuft = textureGrad(uTile, l / uPer, dx / uPer, dy / uPer);
  vec2 tip = tuft.xy * 2.0 - 1.0, q = QUARTER > 0 ? abs(l) : l + uSize * 0.5;
  // A knot's edge is where its yarn ends, not a ruled line.
  q += tip * FUZZ * near;
  vec2 s = q - 0.5, i = floor(s), k = clamp((s - i - 0.5) / clamp(foot, vec2(SOFT), vec2(1.0)) + 0.5, 0.0, 1.0);
  vec4 knot = textureGrad(uKnots, (i + 0.5 + k) / uSize, dx / uSize, dy / uSize);
  vec3 paint = knot.rgb, light = lightHere(), n = normalize(vFacing), v = normalize(cameraPosition - vPlace);
  // Which way things face and lean, on the rug's own picture.
  vec2 n2 = vec2(dot(n, uRight), dot(n, uDown)), v2 = vec2(dot(v, uRight), dot(v, uDown));
  // No two knots took the dye alike, and a new lot of wool is never quite the last one's colour.
  paint *= 1.0 + (dice(floor(q) + step(0.0, l) * 977.0) - 0.5) * 0.17 * near;
  float row = vAt.y;
  paint *= 1.0 + uAbrash * (0.5 * sin(row * 7.3 + 1.0) + 0.3 * sin(row * 19.0 + 4.0 + sin(vAt.x * 1.7) * 0.4) + 0.3 * sin(row * 47.0));
  float relief = (1.0 + dot(tip, uSun) * 0.6 * uDeep) * mix(1.0 - 0.42 * uDeep, 1.0 + 0.24 * uDeep, tuft.z) * (0.75 + 0.5 * tuft.a), shine = 0.0;
  #if CUT > 0
    float across = textureGrad(uKnots, (q + vec2(1.2, 0.0)) / uSize, dx / uSize, dy / uSize).a - textureGrad(uKnots, (q - vec2(1.2, 0.0)) / uSize, dx / uSize, dy / uSize).a;
    float along = textureGrad(uKnots, (q + vec2(0.0, 1.2)) / uSize, dx / uSize, dy / uSize).a - textureGrad(uKnots, (q - vec2(0.0, 1.2)) / uSize, dx / uSize, dy / uSize).a;
    relief *= clamp(1.0 - dot(vec2(across, along), uSun) * 0.42, 0.5, 1.5) * mix(0.72, 1.0, knot.a);
  #endif
  #if ROUND > 0
    float e = uHalf.x - length(vAt.xy), run = atan(vAt.y, vAt.x) * uHalf.x; bool side = true;
  #else
    vec2 in2 = uHalf - abs(vAt.xy); bool side = in2.x < in2.y; float e = min(in2.x, in2.y), run = side ? vAt.y : vAt.x;
  #endif
  float thread = fwidth(run), rim = fwidth(e), warps = fwidth(vAt.x), lo = max(e - rim * 0.5, 0.0), hi = e + rim * 0.5;
  int kind = side ? SIDES : ENDS;
  // The band along the edge, as much of it as this dot holds, so that it never breaks up while one moves far away.
  float wide = kind == 1 ? 0.0088 : kind == 2 ? 0.0125 : kind == 3 ? 0.0188 : kind == 4 ? 0.0128 : 0.0;
  float edge = kind == 5 ? 1.0 : clamp((min(wide, hi) - lo) / max(hi - lo, 1e-6), 0.0, 1.0), pile = 1.0 - edge;
  if (edge > 0.0) {
    vec3 band;
    if (kind == 1) band = uBind * (1.0 + 0.3 * sin((run + e * 0.35) * 2100.0) * (1.0 - smoothstep(0.0006, 0.0016, thread)));
    else if (kind == 2) {
      float rib = sin((run + abs(e - 0.0062) * 1.4) * 1900.0) * (1.0 - smoothstep(0.0006, 0.0018, thread)), stitch = step(0.0098, e) * step(e, 0.0112) * step(0.35, fract(run * 160.0)) * (1.0 - smoothstep(0.001, 0.004, thread));
      band = uBind * (0.96 + 0.13 * rib) * (1.0 + 0.5 * stitch);
    } else if (kind == 3) {
      band = vec3(0.021, 0.022, 0.024) * (1.0 + 0.3 * step(0.5, fract(e * 330.0)) * (1.0 - smoothstep(0.0008, 0.002, rim))); shine = 0.16 * edge;
    } else if (kind == 4) band = uWarp * (0.86 + 0.2 * sin(run * 1700.0) * sin(e * 2600.0) * (1.0 - smoothstep(0.0006, 0.002, thread)));
    else band = uWarp * (0.84 + 0.22 * sin(vAt.x * 1900.0) * (1.0 - smoothstep(0.0006, 0.002, warps)));
    paint = mix(paint, band, edge); relief = mix(relief, 1.0, edge);
  }
  // The sides stand in their own shade, down to the floor.
  float low = clamp(vAt.z, 0.0, 1.0), graze = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0);
  light *= mix(0.42, 1.0, smoothstep(0.0, 0.85, low)) * clamp(1.0 + dot(n2, uSun) * 0.75, 0.45, 1.5);
  // Seen against the way it lies you look into the pile, deep and rich; seen along it, it is paler.
  float pale = -dot(normalize(v2 + 1e-4), uLie) * (0.4 + 0.6 * graze) * pile * SHEEN;
  paint = mix(paint * (1.0 + 0.2 * pale), vec3(dot(paint, vec3(0.2126, 0.7152, 0.0722))), 0.14 * max(pale, 0.0)) * relief;
  // The cut ends of the yarn catch a little light of their own, which is what shows a dark wool's pile.
  vec3 seen = paint * light + light * (graze * 0.035 + 0.011 * tuft.z * tuft.z * (0.4 + dot(tip, uSun)) * near) * pile * SHEEN;
  #if SIDES == 3
  if (shine > 0.0) {
    // Rubber throws back the room: its pale ceiling, its dark floor, a lamp or two.
    vec3 r = reflect(-v, n); float up = smoothstep(-0.1, 0.9, r.y), lamps = smoothstep(0.9, 0.99, sin(r.x * 5.0 + 1.0) * sin(r.z * 5.0 + 2.0)) * up;
    seen += light * shine * (mix(vec3(0.05), vec3(0.42, 0.40, 0.37), up) + 1.8 * lamps) * (0.045 + 0.5 * graze);
  }
  #endif
  outgoingLight = finished(seen);
}
#include <opaque_fragment>`;

const THREADS = `{
  vec2 uv = vec2(vAt.x / ${FRINGE_TILE.toFixed(2)}, vAt.y);
  vec4 t = texture2D(uThreads, uv);
  // The threads' own soft shadow on the floor beside them.
  float dark = texture2D(uThreads, uv + vec2(0.009, -0.035), 1.2).a * 0.5 * smoothstep(0.02, 0.2, vAt.y);
  vec3 light = lightHere();
  diffuseColor.a = t.a + (1.0 - t.a) * dark;
  outgoingLight = finished(uWarp * t.r * t.r * light * (0.8 + 0.2 * smoothstep(0.0, 0.15, vAt.y))) * t.a / max(diffuseColor.a, 0.01);
}
#include <opaque_fragment>`;

const dye = hex => new THREE.Color(hex);
function material(name, defines, uniforms, frag, head, extra = {}) {
  const m = new THREE.MeshBasicMaterial({ name, ...extra });
  m.defines = defines;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = `attribute vec3 _at;\nvarying vec3 vPlace, vFacing, vAt;\nvarying vec2 vLay;\n${sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz; vFacing = normal; vAt = _at; vLay = uv;`)}`;
    sh.fragmentShader = head + sh.fragmentShader.replace('#include <opaque_fragment>', frag);
  };
  m.customProgramCacheKey = () => `rug_${JSON.stringify(defines)}${frag.length}`;
  return m;
}

// Knots are read as they were tied: no colour change, no alpha multiplied in, the first row first.
const AS_IS = { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
function kept(t, wrapS, wrapT, more) {
  Object.assign(t, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, wrapS, wrapT, needsUpdate: true, ...more });
  return t;
}
// Nothing when it cannot be had.
const picture = (url, anisotropy, size = {}) => new THREE.ImageBitmapLoader().setOptions({ ...AS_IS, ...size }).loadAsync(url).then(
  image => kept(new THREE.Texture(image), THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping, { flipY: false, colorSpace: THREE.SRGBColorSpace, anisotropy }),
  e => { console.error(`[loft] ${url} did not come, its rug stays plain`, e); });
// What stands in for a picture that is not here: one dot.
const dot = (rgba, colorSpace = THREE.NoColorSpace) => Object.assign(new THREE.DataTexture(new Uint8Array(rgba), 1, 1), { colorSpace, needsUpdate: true });
const plain = ([r, g, b]) => { const c = new THREE.Color(r, g, b).getHex(); return dot([c >> 16, (c >> 8) & 255, c & 255, 255], THREE.SRGBColorSpace); };
const pause = ms => new Promise(done => setTimeout(done, ms));
const SMOOTH = dot([128, 128, 128, 128]), NONE = dot([0, 0, 0, 0]), MIDDLING = dot([184, 178, 172, 255], THREE.SRGBColorSpace);

// The surfaces are made off the page's thread, or on it where that cannot be.
function surfaces(kinds, fine) {
  const open = new Map(), coming = Object.fromEntries(kinds.map(k => [k, new Promise(tell => { open.set(k, tell); })]));
  let worker = null;
  const told = m => { open.get(m.kind)?.(m); open.delete(m.kind); if (!open.size) worker?.terminate(); };
  // No worker, or none that answers: what is still open is made here, one at a time.
  async function here() {
    worker?.terminate(); worker = null;
    for (const kind of [...open.keys()]) { await pause(30); await settle(); if (open.has(kind)) told(makeSurface(kind, fine)); }
  }
  try {
    worker = new Worker(new URL('./rugworker.js', import.meta.url), { type: 'module' });
    worker.onmessage = e => told(e.data); worker.onerror = here;
    for (const kind of kinds) worker.postMessage([kind, fine]);
  } catch (e) { here(); }
  return { coming, here };
}
// `at`: metres right and down on the picture and the height as a share of the thickness; `lay`: where its light is.
function solid(at, pos, lay, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('_at', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(lay, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// `house`: world.json; `renderer`: takes each picture in before it is first seen; `lamps` the light switch's uniform; `day()` how light it is out; `coarse`: a small screen.
export function makeRugs({ scene, house, lamps, day = () => 0, renderer, coarse = false, assets = 'assets/rugs/' }) {
  const group = new THREE.Group(); group.name = 'rugs'; scene.add(group);
  const names = Object.keys(RUGS), uDay = { value: new THREE.Vector3(1, 1, 1) };
  const made = surfaces([...new Set(names.flatMap(n => [RUGS[n].tile, ...(RUGS[n].fringe ? ['threads'] : [])]))], coarse ? 0.5 : 1);
  const surface = Object.fromEntries(Object.entries(made.coming).map(([kind, m]) => [kind, m.then(({ data, w, h }) => kept(new THREE.DataTexture(data, w, h), THREE.RepeatWrapping, kind === 'threads' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping))]));
  // Puts a picture where its stand-in was, whenever it comes, in its turn on the graphics card.
  const put = (key, coming, use) => coming.then(t => t && new Promise(done => { soon(key, () => { renderer.initTexture(t); use(t); done(); }); }));
  let dayK = 0;
  // Asks for a rug's pictures now, lays it when `turn` comes, and gives back what is still on its way to it.
  async function lay(name, turn) {
    const { on } = RUGS[name], [west, , east] = spot(name, house).light;
    // A small screen takes the light at half its size: it holds nothing fine.
    const knots = picture(`${assets}${name}.webp`, 8), light = picture(`${assets}light_${on}.webp`, 2, coarse ? { resizeWidth: Math.round((east - west) / 0.015), resizeQuality: 'high' } : {});
    await turn;
    const { g, p, f, shape } = laid(name, house), { half } = p;
    const [x0, y0, x1, y1] = p.light, three = v => new THREE.Vector3(v[0], v[2], -v[1]);
    // From the rug's own plane into the house, with each point's place on its light.
    const piece = (at, pos, idx) => {
      const out = [], uv = [], spots = [];
      for (let i = 0, k = 0; i < pos.length; i += 3, k += 2) {
        const [x, y, z] = f.toHouse(pos[i], pos[i + 1], pos[i + 2]), v = p.hung ? z : y;
        out.push(x, z, -y); uv.push(((p.hung ? y : x) - x0) / (x1 - x0), 1 - (v - y0) / (y1 - y0)); spots.push(at[k], at[k + 1], pos[i + 2] / p.thick);
      }
      return solid(spots, out, uv, idx);
    };
    const own = { uLight: { value: MIDDLING }, uLamp: lamps, uDay }, warp = { value: dye(g.warp || '#000') }, uThreads = { value: NONE };
    const U = {
      ...own, uKnots: { value: plain(p.color) }, uTile: { value: SMOOTH }, uWarp: warp, uBind: { value: dye(g.bind || '#000') },
      uSize: { value: new THREE.Vector2(1, 1) }, uHalf: { value: new THREE.Vector2(...half) }, uSun: { value: new THREE.Vector2(...(p.hung ? g.sun : f.turn([...g.sun, 0]))) }, uLie: { value: new THREE.Vector2(...f.turn(g.lie)) },
      uRight: { value: three(g.right) }, uDown: { value: three(g.down) }, uKnot: { value: 1 }, uPer: { value: TILES[g.tile].per }, uDeep: { value: g.deep || 1 }, uAbrash: { value: g.abrash || 0 },
    };
    // So many knots across and down.
    const tied = (w, h) => { U.uSize.value.set(w, h); U.uKnot.value = ((half[0] - (g.rim || 0)) * (g.quarter ? 1 : 2)) / w; };
    tied(...half.map(v => Math.round(v / 0.002)));
    const defines = { QUARTER: g.quarter ? 1 : 0, ROUND: p.r ? 1 : 0, CUT: g.cut ? 1 : 0, SIDES: EDGE[g.sides] || 0, ENDS: EDGE[g.ends || g.sides] || 0, SOFT: g.cut ? '1.0' : '0.28', FUZZ: g.cut ? '0.45' : g.tile === 'weave' ? '0.18' : '0.62', SHEEN: g.tile === 'pile' ? '1.0' : '0.25' };
    const add = (part, geo, mat) => { const m = new THREE.Mesh(geo, mat); m.name = part; m.matrixAutoUpdate = false; mat.userData.lamp = 'own'; group.add(m); return m; };
    add(`rug_${name}`, piece(shape.at, shape.pos, shape.idx), material(`rug_${name}`, defines, U, BODY, HEAD));
    if (p.rod) {
      const l = makeLoops({ half, rod: p.rod });
      add(`rug_${name}_loops`, piece(l.at, l.pos, l.idx), material('rug_loops', { ...defines, SIDES: LOOPS, ENDS: LOOPS }, U, BODY, HEAD, { side: THREE.DoubleSide }));
    }
    if (g.fringe) {
      const across = g.turned ? [half[1], half[0]] : half, src = g.turned ? { place: (x, y) => { const [a, b] = shape.place(y, x); return [b, a]; }, height: (x, y) => shape.height(y, x) } : shape;
      const e = makeFringe(src, { half: across, long: g.fringe, hung: p.hung, ends: p.hung ? [1] : [-1, 1] }), pos = e.pos.slice(), idx = e.idx.slice();
      if (g.turned) { for (let i = 0; i < pos.length; i += 3) [pos[i], pos[i + 1]] = [pos[i + 1], pos[i]]; for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; }
      add(`rug_${name}_fringe`, piece(e.uv, pos, idx), material('rug_fringe', {}, { ...own, uWarp: warp, uThreads }, THREADS, `${COMMON}uniform sampler2D uThreads;\nuniform vec3 uWarp;\n`, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })).renderOrder = -2;
    }
    return [
      put(`rug ${name}`, knots, t => { tied(t.image.width, t.image.height); U.uKnots.value = t; }),
      put(`rug light ${name}`, light, t => { own.uLight.value = t; }),
      put(`rug pile ${name}`, surface[g.tile], t => { U.uTile.value = t; }),
      g.fringe && put(`rug fringe ${name}`, surface.threads, t => { uThreads.value = t; }),
    ];
  }
  function tick() {
    const k = day();
    if (Math.abs(k - dayK) < 0.005) return;
    dayK = k; uDay.value.set(1 + 0.12 * k, 1 + 0.12 * k, 1 + 0.18 * k);
  }
  const api = { group, ready: false, tick, wait };
  // Everything is asked for at once; the bodies are laid one after another, so the house never stands still for them.
  const lying = Promise.all(names.map((name, i) => lay(name, pause(i * 30)).catch(e => { console.error(`[loft] the ${name} rug could not be laid`, e); return []; })));
  const whole = lying.then(all => Promise.all(all.flat())).then(() => { api.ready = true; });
  // Before the house is shown: until all of it is here, but no longer than `most` ms. What is late takes its place when it comes.
  async function wait(most) {
    await lying;
    await Promise.race([whole, patience(most)]);
    if (!api.ready) await made.here();
  }
  return api;
}
