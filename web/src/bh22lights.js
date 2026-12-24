import * as THREE from 'three';
import { tall, measure, PIXEL } from './pixels.js';

// BH-22's lights. Every one is drawn as bright, dot by dot, as the share of that dot and its neighbours it covers: `r` is
// how far from the light's middle, `h` half its width, both in the picture's dots. So it keeps one brightness wherever
// between the dots it falls, and where it is finer than a dot it goes dimmer, where a hard edge broke into dashes that
// crawled. Close up, where it is many dots wide, its edges are as sharp as the picture's own.
const COVER = `float under(float x) {
  float t = min(abs(x), 2.0), a = 2.0 - t, f = t < 1.0 ? 0.5 + t * (2.0 / 3.0 - t * t * (1.0 / 3.0 - t / 8.0)) : 1.0 - a * a * a * a / 24.0;
  return x < 0.0 ? 1.0 - f : f;
}
float cover(float r, float h) {
  float k = mix(1.0, 0.35, smoothstep(4.0, 12.0, h));
  return under((r + h) / k) - under((r - h) / k);
}
`;
// The room each shape gets for its soft edge, in dots, and the least half width it is lit for: from across the house its
// lines are still seen.
const EDGE = '2.0', LEAST = 0.4;
// What is brighter than the screen can be only makes it glow: less the finer it is, or that glow would come and go as
// he moves. `finest`: half its width in dots; for a line all of it, as only two of its four sides have an edge to blink.
const SHOW = 'vec3 shown = min(diffuseColor.rgb, 1.0);\n    diffuseColor = vec4(shown + (diffuseColor.rgb - shown) * smoothstep(0.8, 2.5, finest) * share, diffuseColor.a * share);';
// How long an axis of the shape looks from where the eye is.
const SEEN = 'float seen(vec3 axis, vec3 eye) { return length(axis - eye * dot(axis, eye)); }\n';

// `from` keeps the colour: whatever recolours or dims it does it to all its lights.
function lightOf(from, key, uniforms, vert, frag, side = THREE.FrontSide) {
  const m = from.clone();
  Object.assign(m, { color: from.color, transparent: true, depthWrite: false, side });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTall: tall }, uniforms);
    sh.vertexShader = vert[0] + sh.vertexShader.replace('#include <project_vertex>', vert[1]);
    sh.fragmentShader = COVER + frag[0] + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n  {\n${frag[1]}\n    ${SHOW}\n  }`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}
// Its lights lie on its shell: drawn first of all see-through things, like the shell itself.
export const asLight = m => { m.onBeforeRender = measure; m.renderOrder = -1; return m; };

// Its eyes are 3 x 5 small square lights each, drawn on one plate (blender/build_bh22.py): the lights sit a little behind a
// dark grid, so they move against it as you pass. Where they get finer than the picture can show they melt into one bright
// block. LIT: how much of its place a light fills; HALF: the plate's half size, in lights.
const PITCH = 0.0058, LIT = 0.86, DEEP = 0.0013, GRID = 0.07, HALF = [0.0084 / PITCH, 0.0142 / PITCH];
const DOTS = [[`uniform float uTall;
varying vec2 vDot, vLean;
${SEEN}`, `// The plate's back lies on its front, so it has no sides to be seen.
  transformed.z = abs(transformed.z);
  {
    vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
    vec3 eye = normalize(mvPosition.xyz), right = modelViewMatrix[0].xyz, up = modelViewMatrix[1].xyz;
    transformed.xy += sign(transformed.xy) * ${EDGE} * ${PIXEL} / max(vec2(seen(right, eye), seen(up, eye)), 0.02);
    vDot = transformed.xy / ${PITCH};
    vLean = vec2(dot(-eye, normalize(right)), dot(-eye, normalize(up))) / max(dot(-eye, normalize(modelViewMatrix[2].xyz)), 0.2) * ${(DEEP / PITCH).toFixed(3)};
  }
  #include <project_vertex>`],
// between: how much of a dot (size w, in lights) at x falls on lights and not between them. They sit on whole numbers.
[`varying vec2 vDot, vLean;
float between(float x, float w) {
  vec2 e = vec2(x - 0.5 * w, x + 0.5 * w) + 0.5, k = floor(e), r = k * ${LIT} + clamp(e - k - ${((1 - LIT) / 2).toFixed(2)}, 0.0, ${LIT});
  return (r.y - r.x) / w;
}
`, `    vec2 w = max(fwidth(vDot), 1e-4), under = vDot - vLean, off = under - floor(under + 0.5), at = vDot / w, half_ = vec2(${HALF.map(x => x.toFixed(3)).join(', ')}) / w;
    float open = between(vDot.x, w.x) * between(vDot.y, w.y), light = between(under.x, w.x) * between(under.y, w.y);
    float near = open * light * (1.0 - 1.1 * dot(off, off)), k = near * near, share = cover(at.x, half_.x) * cover(at.y, half_.y), finest = min(half_.x, half_.y);
    vec3 most = min(diffuseColor.rgb, 1.0);
    diffuseColor.rgb = mix(most * max(${GRID}, k) + (diffuseColor.rgb - most) * k * k, diffuseColor.rgb, smoothstep(0.35, 0.6, max(w.x, w.y)));`]];

// The thin lights: the lines round its face and its waist, the x and the arcs in its eyes, the bar on its floor tool. Each
// is drawn as a strip that faces the eye, as wide as the real line looks from there: `a_up` is half its width, `a_out` half
// of what it sticks out by, and what it is widened by goes that way, off the shell. The hearts run from the middle to the rim.
const THIN = [[`attribute vec3 a_along, a_out, a_up;
attribute float a_side;
uniform float uTall;
varying float vOff, vHalf;
`, `#include <project_vertex>
  {
    mat3 turn = mat3(modelViewMatrix);
    vec3 eye = normalize(mvPosition.xyz), sticks = turn * a_out, wide = turn * a_up, across = dot(a_along, a_along) > 0.0 ? cross(turn * a_along, eye) : wide - eye * dot(wide, eye);
    across /= max(length(across), 1e-9);
    float dot_ = ${PIXEL}, off = dot(across, sticks) / dot_, half_ = abs(off) + abs(dot(across, wide)) / dot_, more;
    vHalf = max(half_, ${LEAST}); vOff = a_side * (vHalf + ${EDGE}); more = vHalf - half_;
    // A little nearer than it is, or its soft edge would end at the edge of the shell it is let into.
    mvPosition.xyz += across * dot_ * (vOff + more * off / max(half_, 1e-6)) - eye * min((more + ${EDGE}) * dot_, 0.003);
    gl_Position = projectionMatrix * mvPosition;
  }`], ['varying float vOff, vHalf;\n', '    float share = cover(vOff, vHalf), finest = 2.0 * vHalf;\n    // Its soft edges are too dark to glow: its middle does it for them.\n    diffuseColor.rgb += max(diffuseColor.rgb - 1.0, 0.0) * 0.9 / vHalf;']];

// Its small round lights: the ball on its antenna, the one on its lid, the one in the corner of its face. `ring`: half the
// height of the dark ring round the ball's middle. Where that gets finer than a dot the ball comes over it and shows it itself.
const ROUND = [[`uniform float uTall, uRing;
uniform vec3 uMid, uHalf;
varying vec2 vOff, vHalf;
varying float vUp;
`, `#include <project_vertex>
  {
    vec3 mid = (modelViewMatrix * vec4(uMid, 1.0)).xyz;
    mat3 size = mat3(modelViewMatrix) * mat3(uHalf.x, 0.0, 0.0, 0.0, uHalf.y, 0.0, 0.0, 0.0, uHalf.z);
    float dot_ = ${PIXEL.replace('mvPosition', 'mid')};
    vHalf = max(vec2(length(vec3(size[0].x, size[1].x, size[2].x)), length(vec3(size[0].y, size[1].y, size[2].y))) / dot_, 0.05);
    vOff = (mvPosition.xy - mid.xy) / dot_ / vHalf * (max(vHalf, 0.5) + ${EDGE});
    vUp = transformed.y - uMid.y;
    mvPosition.xyz = vec3(mid.xy + vOff * dot_, mvPosition.z) - normalize(mid) * 0.0025 * smoothstep(0.7, 1.1, 0.5 * dot_ / max(uRing, 1e-6)) * step(1e-6, uRing);
    gl_Position = projectionMatrix * mvPosition;
  }`], [`uniform float uRing;
varying vec2 vOff, vHalf;
varying float vUp;
`, `    vec2 h = max(vHalf, 0.5), small = min(2.0 * max(vHalf, ${LEAST}), 1.0);
    float far = length(vOff), finest = min(h.x, h.y), share = cover(far, far / max(length(vOff / h), 1e-4)) * small.x * small.y, w = max(fwidth(vUp), 1e-6);
    diffuseColor.rgb *= 1.0 - 0.96 * cover(vUp / w, uRing / w);`]];

export const dots = eyeMat => lightOf(eyeMat, 'dots', {}, ...DOTS);
export const thin = from => lightOf(from, 'thin', {}, ...THIN, THREE.DoubleSide);
export function round(from, geometry, ring = 0) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const m = lightOf(from, 'round', { uMid: { value: min.clone().add(max).multiplyScalar(0.5) }, uHalf: { value: max.clone().sub(min).multiplyScalar(0.5) }, uRing: { value: ring } }, ...ROUND);
  // The ball stands against the room, not on the shell: the panes behind it are drawn after it.
  m.depthWrite = ring > 0;
  return m;
}

// A thin light's shape from its numbers (pure/bh22lines.js).
export function thinShape({ index, position, ...rest }) {
  const g = new THREE.BufferGeometry().setIndex(index), put = (name, list, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
  put('position', position, 3);
  for (const name of ['along', 'out', 'up']) put(`a_${name}`, rest[name], 3);
  put('a_side', rest.side, 1);
  return g;
}
