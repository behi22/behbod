// What a light map cannot hold: the room in what is polished, the sharp grain of a wood, and, for a quality that smooths no edges
// by itself, soft strips along a model's edges. Made at the start for the reading corner, the front door, the bookcases and the jade tree; the piano,
// the plant behind it and the stand under the fish tank (grand.js) are drawn with the same parts.
import * as THREE from 'three';
import { KINDS, COUNT, WOOD, PAGES, kind } from './pure/shine.js';
import { rims } from './pure/softedges.js';

const WIDE = 1024, NIGHT = [0.016, 0.022, 0.05], DAY = [0.62, 0.78, 1.05];
// The room is a picture all the way round, taken from uFrom (blender/lib/around.py), laid on the walls round it. The lamps go
// out over the whole thing afterwards (`dim`); what stands in the windows does not go out with them.
// `looks`: 4 for what is dull, a half dot apart, or a much softened picture shows its own few large dots; 1 for what is polished.
export const roomCode = looks => `uniform sampler2D uRoom, uGlass; uniform vec3 uFrom, uLow, uHigh, uSky;
vec3 roomAt(vec3 from, vec3 way, float blur, float bent, float deep, vec3 dim) {
  vec3 t = (mix(uLow, uHigh, step(0.0, way)) - from) / (way + (step(0.0, way) * 2.0 - 1.0) * 1e-5);
  vec3 d = normalize(from + way * max(0.0, min(t.x, min(t.y, t.z))) - uFrom);
  float turn = max(2.0 * bent, max(length(dFdx(way)), length(dFdy(way)))), lod = max(blur, log2(max(turn, 1e-6) * ${(WIDE / 2 / Math.PI).toFixed(2)}));
  vec2 at = vec2(0.5 + atan(d.x, -d.z) / 6.2831853, 0.5 - asin(clamp(d.y, -1.0, 1.0)) / 3.14159265);
  ${looks === 1 ? 'vec3 c = textureLod(uRoom, at, lod).rgb;' : `vec2 h = vec2(0.5, 1.0) * exp2(lod) / ${WIDE}.0;
  vec3 c = 0.25 * (textureLod(uRoom, at + h, lod).rgb + textureLod(uRoom, at - h, lod).rgb + textureLod(uRoom, at + vec2(h.x, -h.y), lod).rgb + textureLod(uRoom, at + vec2(-h.x, h.y), lod).rgb);`}
  c = c / max(vec3(0.02), 1.0 - c);
  float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (deep > 0.0) c = mix(vec3(light), c, 0.45) * light / (light + deep);
  return c + uSky * textureLod(uGlass, at, max(0.0, lod - 1.0)).r / dim;
}
`;
// The reading lamp's bulb in what shines round it, a spot as wide and as faint as the thing is dull or bent within one dot; from above, its shade is
// before it. 6.6: its 64 watts all round, on the scale the house is shown on.
const BULB = `uniform vec3 uBulb;
vec3 bulbAt(vec3 from, vec3 n, vec3 way, float blur, float bent) {
  vec3 to = uBulb - from; float far = length(to), wide = 0.026 / far, soft = 0.0086 * exp2(blur), turn = max(2.0 * bent, length(dFdx(way)) + length(dFdy(way))), lobe = soft * soft + wide * wide + 0.5 * turn * turn;
  to /= far;
  return vec3(6.6, 4.8, 3.0) / (far * far * 3.14159 * lobe) * exp(2.0 * (dot(to, way) - 1.0) / lobe) * smoothstep(0.30, 0.52, to.y) * smoothstep(0.0, 0.25, dot(n, to));
}
`;
// A baked map holds the light on a plain wood: taken back from the film's curve, given its grain, and put through it again.
export const grainCode = ({ long, wide, mean }) => `uniform sampler2D uWood; varying vec3 vGrain;
vec3 grained(vec3 c) {
  vec2 g = vec2(vGrain.x / ${long.toFixed(2)}, 1.0 - vGrain.y / ${wide.toFixed(2)});
  vec3 dark = 1.0 - c, x = 3.0 * (sqrt(dark * dark + c / 1.5) - dark) * texture2D(uWood, g).rgb / ${mean.toFixed(3)};
  return mix(c, x * (1.0 + x / 6.0) / (1.0 + x), vGrain.z);
}
`;
// What is thinner than a dot from a few steps off goes over into the colour the model says (blender/lib/faraway.py): 1 a thin line, 2 a
// band, 3 a dark gap, which only grows lighter, 0 what lies flat and is seen nearly along itself. FROM: how wide a dot is there when each
// begins to go and when it is gone, in metres; the shelves', and the shining things', whose beads and nails are kept longer. Where nothing
// smooths the picture (uCalm), sooner.
const FAR = `varying vec4 vFar; varying float vGap;
`;
const FROM = { far: [[0.04, 0.1], [0.0018, 0.0055], [0.005, 0.0115], [0.0012, 0.004]], shine: [[0.008, 0.022], [0.003, 0.005], [0.0036, 0.006], [0.003, 0.006]] };
const farAt = look => `
  int code = int(at_far + 0.5), what = code & 3;
  vec3 off = cameraPosition - (modelMatrix * vec4(transformed, 1.0)).xyz;
  float wide = uDot * (1.0 + ${look === 'far' ? '0.4' : '2.0'} * uCalm) * length(off) * (what == 0 ? length(off) / max(abs(off.y), 0.02) : 1.0);
  vec2 from = what == 0 ? ${pair(look, 0)} : what == 1 ? ${pair(look, 1)} : what == 2 ? ${pair(look, 2)} : ${pair(look, 3)};
  vFar = vec4(pow(vec3(float((code >> 2) & 31) / 31.0, float((code >> 7) & 31) / 31.0, float(code >> 12) / 15.0), vec3(2.2)), code == 0 ? 0.0 : smoothstep(from.x, from.y, wide));
  vGap = what == 3 ? 1.0 : 0.0;`;
const pair = (look, k) => `vec2(${FROM[look][k].join(', ')})`;
const FAR_ON = 'diffuseColor.rgb = mix(diffuseColor.rgb, vGap > 0.5 ? max(diffuseColor.rgb, vFar.rgb) : vFar.rgb, clamp(vFar.w, 0.0, 1.0));';
// How wide a dot is, a metre away, and 1 where nothing smooths the picture.
export const DOT = `uniform float uDot, uCalm;
`;
// The strips (softened() below). A look may move `one`, `two` and the ways their faces look, say in `ends` how wide a dot is, in metres,
// where a strip ends, and in `lift` how much nearer the strips lie the farther off they are.
export const EDGE = `attribute vec3 pA, pB; attribute vec4 fA, fB, uvs; uniform vec2 uPix; varying float vSoft;
`;
export const EDGE_AT = 'vec3 transformed = mix(pA, pB, position.x), one = pA, two = pB, faceA = fA.xyz, faceB = fB.xyz; float ends = 1e3, lift = 0.0;';
export const EDGE_OUT = `#include <project_vertex>
  one = (modelMatrix * vec4(one, 1.0)).xyz; two = (modelMatrix * vec4(two, 1.0)).xyz;
  vec4 a = projectionMatrix * viewMatrix * vec4(one, 1.0), b = projectionMatrix * viewMatrix * vec4(two, 1.0);
  bool over = fB.w > 0.5 && dot(faceB, cameraPosition - one) > 0.0;
  vSoft = 1.0 - position.y;
  if (dot(faceA, cameraPosition - one) <= 0.0 || (over && fA.w < 0.5) || a.w < 0.05 || b.w < 0.05 || a.w * uDot > ends) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  else {
    vec2 run = (b.xy / b.w - a.xy / a.w) * uPix; run /= max(length(run), 1e-4);
    gl_Position = mix(a, b, position.x);
    gl_Position.xy += (vec2(run.y, -run.x) * position.y + run * (position.x - 0.5)) * 2.0 / uPix * gl_Position.w;
    // So many metres nearer than its rim. Of two books that touch only one fades out over the other, the one on the left or below.
    gl_Position.z += projectionMatrix[3][2] * (fA.w > 0.5 || run.y - 0.3 * run.x > 0.0 ? max(0.0008, lift * gl_Position.w * gl_Position.w) : 0.0001) / gl_Position.w;
  }`;
// A strip takes the colour of the face beside it, not of the one dark line where two things touch.
const BESIDE = 'diffuseColor *= texture2D(map, vMapUv, 3.0);';
// Its share is laid on as light, or a bright edge on a dark floor beats from dot to dot.
const SHARE = '{ float own = dot(diffuseColor.rgb * LAMPS, vec3(0.2126, 0.7152, 0.0722)); diffuseColor.a = vSoft * (sqrt(own) + 0.25) / (0.25 + sqrt(mix(0.0625, own, vSoft))); }';
// Where nothing smooths the picture, a rounded edge or a bead finer than its dots goes over into the face it lies on, whose way of
// looking its corners carry in `mark` (blender/lib/finish.py).
export const INTO = `
    float gone = uDot * distance(cameraPosition, vAt);
    gone = (mark & 3) == 1 ? smoothstep(0.0015, 0.004, gone) : smoothstep(0.0025, 0.0055, gone);
    vec3 far = vec3(float((mark >> 4) & 63) / 31.0 - 1.0, float(mark >> 10) / 31.0 - 1.0, 0.0);
    far.z = 1.0 - abs(far.x) - abs(far.y);
    if (far.z < 0.0) far.xy = (1.0 - abs(far.yx)) * vec2(far.x < 0.0 ? -1.0 : 1.0, far.y < 0.0 ? -1.0 : 1.0);
    facing = normalize(mix(facing, vec3(far.x, far.z, -far.y), gone));`;
const SHINY = `uniform vec4 uBack[${COUNT}], uHow[${COUNT}]; uniform float uEven[${COUNT}];
varying vec3 vWay, vAt; varying vec4 vBack, vHow; varying float vPages, vEven;
`;
const SHINY_AT = `
  int kind = int(aFinish.x + 0.5), mark = kind == 2 ? 0 : int(aFinish.z + 0.5) + 256 * int(aFinish.w + 0.5);
  vGrain = kind == 2 ? vec3((aFinish.z + 256.0 * aFinish.w) / 8192.0, transformed.y, 1.0) : vec3(0.0);
  vAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vBack = uBack[kind]; vHow = uHow[kind]; vPages = kind == 5 ? 1.0 : 0.0; vEven = uCalm * uEven[kind];
  if (mark > 0 && uCalm > 0.5) {${INTO}
  }
  vBack.rgb *= 1.0 - (vGap > 0.5 ? 0.0 : vFar.w);
  vWay = facing;`;
const SHINY_ON = `{
    vec3 n = normalize(vWay), eye = normalize(cameraPosition - vAt), dim = max(LAMPS, vec3(0.05));
    float on = dot(n, eye); if (on < 0.0) { n = -n; on = -on; }
    // A ledge seen along itself is a bright line finer than a dot from a few steps off, so it dims, sooner where nothing smooths it.
    on = max(on, 0.4 * smoothstep(0.0032 - 0.0012 * uCalm, 0.005, uDot * distance(cameraPosition, vAt)));
    // Where little light reaches it, it has little to throw back either.
    float open = clamp(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / (vHow.z * 0.55), 0.12, 1.0);
    // How far a round thing turns within one dot, at the least: what it throws back is as soft.
    float wide = uDot * distance(cameraPosition, vAt), bent = wide / vBack.w;
    // From a few steps off, where nothing smooths the picture: up to three times that where a fold turns away, and its rim is never
    // seen along itself.
    if (uCalm > 0.5) {
      float off = smoothstep(0.0014, 0.003, wide), rim = off * min(0.8, 0.7 * sqrt(3.0 * bent));
      if (on < rim) { n = normalize(n + eye * (rim - on)); on = rim; }
      bent *= 1.0 + 2.0 * off * (1.0 - on * on); bent /= mix(1.0, max(on, sqrt(0.5 * bent)), off);
    }
    vec3 way = reflect(-eye, n);
    diffuseColor.rgb = grained(diffuseColor.rgb) * vHow.y;
    if (vEven > 0.0) diffuseColor.rgb *= mix(1.0, vEven / max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.25 * vEven), 0.5 * smoothstep(0.003, 0.009, wide));
    if (vPages > 0.5) {
      float p = vAt.y / ${PAGES} + 0.05 * sin(37.0 * (vAt.x + vAt.z)), finer = fwidth(p), line = 0.5 + 0.5 * cos(6.2831853 * p), fine = 0.5 + 0.5 * cos(6.2831853 * (3.0 * p + 0.3 * sin(p * 1.7)));
      diffuseColor.rgb *= 1.0 - 0.34 * line * line * (1.0 - smoothstep(0.35, 0.8, finer)) - 0.2 * fine * (1.0 - smoothstep(0.12, 0.27, finer));
    }
    ${FAR_ON}
    vec3 back = mix(vBack.rgb, max(vBack.rgb, vec3(1.0 - vHow.x * 0.14)), pow(1.0 - on, 5.0)) * (1.0 - clamp(vFar.w, 0.0, 1.0));
    if (vHow.x < 8.5) {
      vec3 spot = bulbAt(vAt, n, way, vHow.x, bent) * open * back;
      diffuseColor.rgb += roomAt(vAt, way, vHow.x, bent, vHow.w, dim) * open * back + spot / (1.0 + spot);
      // Brighter than white it would lose its colour, and its edges their softness.
      diffuseColor.rgb /= max(1.0, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
    }
  }`;

// `look`: '' (the map alone), 'far' (calm from afar), 'grain' (a sharp grain over it) or 'shine' (what each corner's number says). `soft`: the strips.
function paint(map, U, look, soft) {
  const m = new THREE.MeshBasicMaterial({ name: `M_Corner${look}${soft ? '_edges' : ''}`, map, fog: true, ...(soft && { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }) });
  m.userData.lampOver = true;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    const head = { '': '', far: FAR, grain: 'varying vec3 vGrain;\n', shine: 'varying vec3 vGrain;\n' + FAR + SHINY }[look];
    const fars = soft ? 'attribute vec2 fars;\n#define at_far (position.x < 0.5 ? fars.x : fars.y)\n' : 'attribute float _far;\n#define at_far _far\n';
    const given = { '': '', far: fars, grain: soft ? 'attribute vec4 gs;\n' : 'attribute vec2 uv1;\n', shine: fars + (soft ? 'attribute vec4 nA, nB, tA, tB;\n' : 'attribute vec4 aFinish;\n') }[look];
    const at = { '': '', far: farAt('far'), grain: `\n  vGrain = vec3(${soft ? 'mix(gs.xy, gs.zw, position.x)' : 'uv1'}, 1.0);`, shine: (soft ? '\n  vec4 aFinish = position.x < 0.5 ? tA : tB; vec3 facing = mix(nA.xyz, nB.xyz, position.x);' : '\n  vec3 facing = normal;') + farAt('shine') + SHINY_AT + (soft ? '\n  lift = 0.0002;' : '') }[look];
    sh.vertexShader = DOT + (soft ? EDGE : '') + given + head + sh.vertexShader.replace('#include <begin_vertex>', (soft ? EDGE_AT : '#include <begin_vertex>') + at)
      .replace('#include <uv_vertex>', soft ? 'vMapUv = mix(uvs.xy, uvs.zw, position.x);' : '#include <uv_vertex>').replace('#include <project_vertex>', soft ? EDGE_OUT : '#include <project_vertex>');
    const on = { '': '', far: `\n  ${FAR_ON}`, grain: '\n  diffuseColor.rgb = grained(diffuseColor.rgb);', shine: '\n  ' + SHINY_ON }[look];
    sh.fragmentShader = DOT + { '': '', far: FAR, grain: grainCode(WOOD), shine: FAR + SHINY + roomCode(4) + BULB + grainCode(WOOD) }[look] + (soft ? 'varying float vSoft;\n' : '') + sh.fragmentShader.replace('#include <map_fragment>', `${soft ? BESIDE : '#include <map_fragment>'}${on}${soft ? `\n  ${look === 'shine' ? SHARE : 'diffuseColor.a = vSoft;'}` : ''}`);
  };
  m.customProgramCacheKey = () => `corner-${look}${soft ? '-soft' : ''}`;
  return m;
}

// A mesh's edges as strips: one for each side of a face, a dot of the picture wide past it. Its corners are where they stand in
// the mesh's parent, for a mesh whose numbers are packed by its own scale; they go wherever the mesh goes.
export function softened(mesh, material) {
  const { position, normal, uv, uv1, aFinish, _far } = mesh.geometry.attributes, at = new Float32Array(position.count * 3);
  mesh.updateMatrix();
  const e = mesh.matrix.elements;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    at[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; at[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; at[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
  const { strips, normals } = rims(at, mesh.geometry.index.array), g = new THREE.InstancedBufferGeometry();
  // A gap gets none: they would lie over the books on both sides of it.
  let n = 0;
  for (let i = 0; i < strips.length; i += 5) if (!_far || (_far.getX(strips[i]) & 3) !== 3) { if (n * 5 < i) strips.copyWithin(n * 5, i, i + 5); n++; }
  const sets = { pA: [Float32Array, 3], pB: [Float32Array, 3], fA: [Int8Array, 4], fB: [Int8Array, 4], uvs: [Uint16Array, 4], ...(uv1 && { gs: [Float32Array, 4] }), ...(_far && { fars: [Uint16Array, 2] }), ...(aFinish && { nA: [Int8Array, 4], nB: [Int8Array, 4], tA: [Uint8Array, 4], tB: [Uint8Array, 4] }) };
  for (const [k, [T, size]] of Object.entries(sets)) g.setAttribute(k, new THREE.InstancedBufferAttribute(sets[k] = new T(n * size), size, T === Int8Array || k === 'uvs'));
  const { pA, pB, fA, fB, uvs, gs, fars, nA, nB, tA, tB } = sets, way = normal?.array, w = normal?.itemSize, told = aFinish?.array;
  const along = (c, f) => way[c * w] / 127 * normals[f * 3] + way[c * w + 1] / 127 * normals[f * 3 + 1] + way[c * w + 2] / 127 * normals[f * 3 + 2];
  for (let i = 0; i < n; i++) {
    const a = strips[i * 5], b = strips[i * 5 + 1], f = strips[i * 5 + 2], over = strips[i * 5 + 3];
    // A round thing of flat faces is drawn round: between two of them nothing shows that could blink.
    const both = strips[i * 5 + 4] && !(normal && along(a, f) < 0.995 && along(b, f) < 0.995) ? 1 : 0;
    for (let k = 0; k < 3; k++) {
      pA[i * 3 + k] = at[a * 3 + k]; pB[i * 3 + k] = at[b * 3 + k];
      fA[i * 4 + k] = Math.round(normals[f * 3 + k] * 127); if (over >= 0) fB[i * 4 + k] = Math.round(normals[over * 3 + k] * 127);
    }
    fA[i * 4 + 3] = both * 127; fB[i * 4 + 3] = over >= 0 ? 127 : 0;
    uvs[i * 4] = Math.round(uv.getX(a) * 65535); uvs[i * 4 + 1] = Math.round(uv.getY(a) * 65535); uvs[i * 4 + 2] = Math.round(uv.getX(b) * 65535); uvs[i * 4 + 3] = Math.round(uv.getY(b) * 65535);
    if (fars) { fars[i * 2] = _far.getX(a); fars[i * 2 + 1] = _far.getX(b); }
    if (gs) { gs[i * 4] = uv1.getX(a); gs[i * 4 + 1] = uv1.getY(a); gs[i * 4 + 2] = uv1.getX(b); gs[i * 4 + 3] = uv1.getY(b); }
    if (told) for (let k = 0; k < 4; k++) {
      tA[i * 4 + k] = told[a * 4 + k]; tB[i * 4 + k] = told[b * 4 + k];
      if (k < 3) { nA[i * 4 + k] = way[a * w + k]; nB[i * 4 + k] = way[b * w + k]; }
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
  g.boundingSphere = new THREE.Box3().setFromArray(at).getBoundingSphere(new THREE.Sphere());
  const soft = new THREE.Mesh(g, material);
  soft.name = `${mesh.name}_edges`; soft.raycast = () => {}; soft.visible = false;
  soft.matrixAutoUpdate = false; soft.matrix.copy(mesh.matrix).invert();
  mesh.add(soft);
  return soft;
}

// The picture's size in dots, and how wide one is a metre away.
export const measurer = U => (r, s, camera) => { const t = r.getRenderTarget(); if (t) U.uPix.value.set(t.width, t.height); else r.getDrawingBufferSize(U.uPix.value); U.uDot.value = 2 / (camera.projectionMatrix.elements[5] * U.uPix.value.y); };
// The sky of the hour in the room's windows, `d` of it daylight.
export const skyAt = (sky, d) => sky.fromArray(NIGHT.map((v, i) => v + (DAY[i] - v) * d));
// The room and its windows, and a wood's grain, as they are laid on. One that did not come: no room to throw back, a wood without its grain.
export function laidOut([room, glass, ...woods], mean) {
  const all = [room, glass, ...woods].map((t, i) => t || flat(i > 1 ? mean * 255 : 0));
  all.forEach((t, i) => { t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (i > 1) t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; else t.wrapS = THREE.RepeatWrapping; });
  all[1].colorSpace = THREE.NoColorSpace;
  return all;
}
function flat(v) { const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1); t.needsUpdate = true; return t; }

// `pictures`: the room and its windows as seen from the corner, and the walnut's grain. `at`: where the room's picture was taken
// and the walls round it (Blender's axes, low then high). `bulb`: the reading lamp's, in three's. `plain`: 0 where the quality
// smooths the picture's edges, 1 where it does not, 2 where it can pay for the soft strips.
export function makeShine({ scene, pictures, at, bulb, day = () => 0, plain = () => 0 }) {
  const [room, glass, wood] = laidOut(pictures, WOOD.mean), sky = new THREE.Vector3(), edges = [], all = Array.from({ length: COUNT }, (_, i) => kind(i));
  const [x, y, z] = at.from, [lx, ly, lz] = at.low, [hx, hy, hz] = at.high;
  const U = { uRoom: { value: room }, uGlass: { value: glass }, uWood: { value: wood }, uFrom: { value: new THREE.Vector3(x, z, -y) }, uLow: { value: new THREE.Vector3(lx, lz, -hy) }, uHigh: { value: new THREE.Vector3(hx, hz, -ly) }, uSky: { value: sky }, uBulb: { value: bulb }, uDot: { value: 0.001 }, uPix: { value: new THREE.Vector2(1, 1) }, uCalm: { value: 0 },
    uBack: { value: all.map(k => new THREE.Vector4(...k.back, k.round || 9)) }, uHow: { value: all.map(k => new THREE.Vector4(k.blur, k.keep, k.own, k.deep || 0)) }, uEven: { value: all.map(k => k.even || 0) } };
  const measure = measurer(U);
  let dayK = -1;
  return {
    edges,
    // Gives a baked mesh what its model says it needs, and its soft strips.
    dress(mesh) {
      if (!mesh) return;
      const g = mesh.geometry, was = mesh.material, look = g.attributes.normal && g.attributes.uv1 ? 'shine' : g.attributes.uv1 ? 'grain' : g.attributes._far ? 'far' : '';
      if (look === 'shine') { g.setAttribute('aFinish', g.attributes.uv1); g.deleteAttribute('uv1'); }
      if (look) { mesh.material = paint(was.map, U, look); mesh.material.color = was.color; mesh.material.userData.lamp = was.userData.lamp || 'room'; mesh.onBeforeRender = measure; }
      const soft = paint(was.map, U, look, true); soft.userData.lamp = was.userData.lamp || 'room'; soft.color = was.color;
      const e = softened(mesh, soft); e.onBeforeRender = measure; edges.push(e);
    },
    tick() {
      const p = plain(), d = day(); U.uCalm.value = Math.min(p, 1);
      for (const e of edges) e.visible = p === 2;
      if (Math.abs(d - dayK) < 0.004) return;
      dayK = d; skyAt(sky, d);
    },
  };
}
