// The holochess table's board in the lounge: a hologram chess set playing famous games to itself (pure/holoboard.js).
// The baked glowing disc is put away and drawn here instead, as a board with its squares, the last move and a check
// marked, a ring of projector marks round it, and the pieces standing over it as light. Everything is a few draws: the
// board, all 32 pieces as one mesh (each vertex knows its piece; where the piece stands comes in as one uniform array),
// the projector's glow and the motes in it. It plays only while near and in view, and holds still otherwise.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeHoloGame, KINDS, SLOTS, BOARD } from './pure/holoboard.js';

const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
// How near the table it plays (metres).
const NEAR = 12;
// The house's teal for white and the game's purple for black, as in the game played at this table; the squares, the
// board's glass under them, the last move's and a check's marks, and how bright the projector's glow stands.
const LOOK = { you: '#3ee6c4', them: '#b49cff', line: '#3ee6c4', light: [0.03, 0.16, 0.13], dark: [0.006, 0.03, 0.03], base: [0.004, 0.012, 0.014], last: '#b49cff', check: '#ff4d5e', cone: 0.1 };

// ---------------------------------------------------------------- the pieces' shapes, in squares
const FOOT = [[0, 0], [BOARD.foot - 0.005, 0], [BOARD.foot, 0.012], [BOARD.foot, 0.05], [0.35, 0.07], [0.35, 0.095], [0.315, 0.112], [0.28, 0.13]];
const arc = (r, y, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [Math.max(0, r * Math.cos(a)), y + r * Math.sin(a)]; });
const PROFILE = {
  [P]: [...FOOT, [0.25, 0.15], [0.19, 0.22], [0.15, 0.31], [0.13, 0.41], [0.215, 0.44], [0.22, 0.465], [0.2, 0.485], [0.12, 0.5], ...arc(0.165, 0.645, -62, 90, 10)],
  [R]: [...FOOT, [0.27, 0.15], [0.245, 0.2], [0.215, 0.56], [0.25, 0.6], [0.3, 0.63], [0.3, 0.68], [0.27, 0.7], [0.285, 0.72], [0.285, 0.78], [0.2, 0.78], [0.2, 0.74], [0, 0.74]],
  [N]: [...FOOT, [0.27, 0.15], [0.26, 0.19], [0.23, 0.21], [0, 0.21]],
  [B]: [...FOOT, [0.25, 0.15], [0.18, 0.24], [0.14, 0.36], [0.12, 0.5], [0.2, 0.53], [0.205, 0.56], [0.19, 0.58], [0.11, 0.6], [0, 0.6]],
  [Q]: [...FOOT, [0.26, 0.15], [0.18, 0.26], [0.14, 0.42], [0.125, 0.62], [0.215, 0.65], [0.22, 0.68], [0.2, 0.7], [0.13, 0.72], [0.14, 0.8], [0.2, 0.94], [0.255, 1.03], [0.26, 1.06], [0.2, 1.06], [0.13, 1.1], [0.06, 1.13], [0, 1.135]],
  [K]: [...FOOT, [0.27, 0.15], [0.19, 0.27], [0.15, 0.44], [0.135, 0.68], [0.225, 0.71], [0.23, 0.745], [0.21, 0.765], [0.14, 0.78], [0.15, 0.86], [0.22, 1.0], [0.25, 1.08], [0.25, 1.11], [0.17, 1.12], [0.12, 1.16], [0, 1.17]],
};
const MITRE = [[0, 0.6], [0.11, 0.6], [0.16, 0.65], [0.195, 0.72], [0.2, 0.79], [0.185, 0.86], [0.15, 0.93], [0.095, 0.99], [0.045, 1.02], [0, 1.03]];
// The knight's head is the game's own knight (games/holochess.js SHAPES), drawn in a 100 by 100 box, stood up and
// given depth; its neck sits on the base and its muzzle points along -x.
const HEAD = [['M', 36, 74], ['C', 35, 62, 42, 56, 46, 49], ['C', 39, 52, 31, 55, 25, 52], ['C', 19, 49, 19, 43, 23, 39], ['L', 37, 25], ['L', 39, 14], ['L', 45, 22],
  ['L', 52, 15], ['L', 54, 25], ['C', 67, 29, 73, 44, 71, 60], ['L', 69, 74]];
const HK = 0.0158, HX = 50, HY = 74, HBASE = 0.17, HDEPTH = 0.24;

const plain = g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k); return n; };
const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
// A curved block (a rook's merlon): radii r0 to r1, heights y0 to y1, angles a0 to a1.
function arcBlock(r0, r1, y0, y1, a0, a1, n) {
  const pos = [], at = (r, a, y) => [r * Math.sin(a), y, r * Math.cos(a)];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < n; i++) {
    const u0 = a0 + (a1 - a0) * i / n, u1 = a0 + (a1 - a0) * (i + 1) / n;
    quad(at(r1, u0, y0), at(r1, u1, y0), at(r1, u1, y1), at(r1, u0, y1));
    quad(at(r0, u1, y0), at(r0, u0, y0), at(r0, u0, y1), at(r0, u1, y1));
    quad(at(r0, u0, y1), at(r1, u0, y1), at(r1, u1, y1), at(r0, u1, y1));
  }
  quad(at(r0, a0, y0), at(r1, a0, y0), at(r1, a0, y1), at(r0, a0, y1));
  quad(at(r1, a1, y0), at(r0, a1, y0), at(r0, a1, y1), at(r1, a1, y1));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
const ball = (r, y, x = 0, z = 0) => new THREE.SphereGeometry(r, 12, 8).translate(x, y, z);
// One kind of piece, standing on the origin, in squares; `cut` marks the bishop's mitre, where its slit is cut.
function pieceShape(kind, seg) {
  const parts = [[lathe(PROFILE[kind], seg), 0]];
  if (kind === R) for (let k = 0; k < 5; k++) { const a = k * 2 * Math.PI / 5 + 0.17; parts.push([arcBlock(0.2, 0.285, 0.78, 0.9, a, a + 0.78, 3), 0]); }
  if (kind === B) parts.push([lathe(MITRE, seg), 1], [ball(0.05, 1.08), 0]);
  if (kind === Q) { for (let k = 0; k < 9; k++) { const a = k * 2 * Math.PI / 9; parts.push([ball(0.038, 1.085, 0.235 * Math.sin(a), 0.235 * Math.cos(a)), 0]); } parts.push([ball(0.06, 1.19), 0]); }
  if (kind === K) parts.push([new THREE.BoxGeometry(0.075, 0.27, 0.075).translate(0, 1.305, 0), 0], [new THREE.BoxGeometry(0.22, 0.075, 0.075).translate(0, 1.34, 0), 0]);
  if (kind === N) {
    const s = new THREE.Shape(), u = x => (x - HX) * HK, v = y => (HY - y) * HK + HBASE;
    for (const [c, ...p] of HEAD) {
      if (c === 'M') s.moveTo(u(p[0]), v(p[1]));
      else if (c === 'L') s.lineTo(u(p[0]), v(p[1]));
      else s.bezierCurveTo(u(p[0]), v(p[1]), u(p[2]), v(p[3]), u(p[4]), v(p[5]));
    }
    s.closePath();
    parts.push([new THREE.ExtrudeGeometry(s, { depth: HDEPTH, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.022, bevelSegments: 2, curveSegments: 7 }).translate(0, 0, -HDEPTH / 2), 0]);
    for (const z of [-1, 1]) parts.push([ball(0.034, v(33), u(40), z * (HDEPTH / 2 + 0.022)), 0]);
  }
  const geos = parts.map(([g, cut]) => {
    const n = plain(g);
    n.setAttribute('cut', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count).fill(cut), 1));
    return n;
  });
  return mergeGeometries(geos);
}
// The whole set as one geometry: each vertex carries its slot (and whether it is the mitre's), placed by the shader.
function setShape(seg, sq) {
  const shapes = {};
  const geos = [];
  for (let s = 0; s < SLOTS; s++) {
    const kind = Math.abs(KINDS[s]), black = KINDS[s] < 0;
    shapes[kind] ||= pieceShape(kind, seg);
    const g = shapes[kind].clone();
    // Knights look across the board toward the other side and turn a little aside, so the walk up to the table and the
    // sofa both see them side on; every black piece is turned to face white.
    if (kind === N) g.rotateY(black ? 2.65 : -0.49);
    else if (black) g.rotateY(Math.PI);
    g.scale(sq, sq, sq);
    const n = g.attributes.position.count, slot = new Float32Array(n * 2), cut = g.attributes.cut.array;
    for (let i = 0; i < n; i++) { slot[2 * i] = s; slot[2 * i + 1] = cut[i]; }
    g.deleteAttribute('cut');
    g.setAttribute('aSlot', new THREE.BufferAttribute(slot, 2));
    geos.push(g);
  }
  const all = mergeGeometries(geos);
  for (const g of [...geos, ...Object.values(shapes)]) g.dispose();
  return all;
}

// ---------------------------------------------------------------- shaders
const NOISE = `
float hash1(float n) { return fract(sin(n) * 43758.5453); }
float hash3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;
const PIECE_VERT = `
attribute vec2 aSlot;
uniform vec4 uSlots[${SLOTS}];
uniform float uSq;
varying vec3 vN, vV, vLocal, vWorld;
varying float vVis, vSide, vSeed, vCut, vLift;
#include <fog_pars_vertex>
${NOISE}
void main() {
  vec4 s = uSlots[int(aSlot.x + 0.5)];
  vVis = s.w; vSide = step(15.5, aSlot.x); vSeed = hash1(aSlot.x * 7.13 + 1.0); vCut = aSlot.y; vLift = s.y;
  // A piece that is gone is put outside the view, so it costs nothing to draw.
  if (s.w < 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 p = position;
  vLocal = p;
  vec3 w = p + vec3((s.x - 3.5) * uSq, s.y * uSq + 0.0012, (3.5 - s.z) * uSq);
  vec4 mvPosition = modelViewMatrix * vec4(w, 1.0);
  vWorld = (modelMatrix * vec4(w, 1.0)).xyz;
  vN = normalize(normalMatrix * normal);
  vV = -mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
// The look of a piece: clean glass of light in its side's colour, a bright rim, a glint, faint fine lines, lit from the
// board below and brighter while it is lifted; it fades in and out through noise with a bright edge where it does.
const PIECE_FRAG = `
uniform vec3 uYou, uThem;
uniform float uTime, uSq, uCalm, uDirect;
varying vec3 vN, vV, vLocal, vWorld;
varying float vVis, vSide, vSeed, vCut, vLift;
#include <fog_pars_fragment>
${NOISE}
void main() {
  float y = vWorld.y / uSq * 46.0;
  float aa = clamp(1.6 - fwidth(y) * 2.2, 0.0, 1.0);
  // The bishop's slit, cut across its mitre.
  if (vCut > 0.5 && abs(dot(vLocal - vec3(0.0, 0.8 * uSq, 0.0), normalize(vec3(0.75, 0.66, 0.0)))) < 0.028 * uSq) discard;
  // The noise is only needed while a piece comes or goes.
  float n = vVis < 0.999 ? noise3(vLocal / uSq * 7.0 + vSeed * 13.0) : 0.0;
  float shown = vVis * 1.12 - n * 1.1 + 0.02;
  if (shown < 0.0) discard;
  float edge = vVis < 0.999 ? 1.0 - smoothstep(0.0, 0.09, shown) : 0.0;
  vec3 nrm = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), v = normalize(vV);
  float facing = abs(dot(nrm, v));
  vec3 col = mix(uYou, uThem, vSide);
  float h = vLocal.y / uSq;
  float lines = mix(0.5, 0.5 + 0.5 * sin((y - uTime * 1.2 * (1.0 - uCalm)) * 6.2832), aa);
  float fres = pow(1.0 - facing, 2.6);
  vec3 l = normalize(vec3(-0.45, 0.8, 0.4));
  float glint = pow(max(dot(reflect(-v, nrm), l), 0.0), 28.0);
  float fill = 0.07 + 0.22 * smoothstep(0.5, 0.0, h);
  float k = fill + 0.1 * lines + 2.1 * fres;
  vec3 c = col * k + mix(col, vec3(1.0), 0.6) * (glint * 0.9 + fres * fres * 0.6);
  c *= 1.0 + 1.6 * min(vLift, 0.95);
  c += mix(col, vec3(1.0), 0.5) * edge * 2.4;
  gl_FragColor = vec4(c * DIRECT, 1.0);
#ifdef FOG_EXP2
  gl_FragColor.rgb *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
#endif
  #include <colorspace_fragment>
}`;
// The board: squares of light under a glass top, the grid between them, a frame, the last move and a check marked, a
// scan sweeping across now and then, and round it a ring of projector marks turning slowly. Its edge glows.
const BOARD_VERT = `
varying vec3 vP, vN;
#include <fog_pars_vertex>
void main() {
  vP = position; vN = normal;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const BOARD_FRAG = `
uniform vec3 uLine, uLight, uDark, uBase, uRing, uLastCol, uCheckCol;
uniform vec4 uLast;
uniform float uLastK, uTime, uSq, uR, uCalm;
uniform vec3 uCheck;
uniform sampler2D uLabel;
varying vec3 vP, vN;
#include <fog_pars_fragment>
float hit(vec2 cell, vec2 sq) { return step(abs(cell.x - sq.x) + abs(cell.y - sq.y), 0.5); }
void main() {
  float r = length(vP.xz), ang = atan(vP.z, vP.x);
  vec2 q = vec2(vP.x, -vP.z) / uSq + 4.0;
  float w = fwidth(q.x) * 1.2, rr = r / uR, aa = fwidth(rr) * 1.3;
  // The ring's words (the game being played), read from outside the table: along the ring the way round that reads left
  // to right from where you stand, the letters' tops toward the middle. Sampled with the angle's own slope, so the
  // angle's jump at the west edge leaves no seam.
  vec2 dA = vec2(dFdx(ang), dFdy(ang));
  dA = mod(dA + 3.14159, 6.28318) - 3.14159;
  vec2 lab = vec2(fract(-ang / 6.28318), (LABEL_OUT - rr) / (LABEL_OUT - LABEL_IN));
  float word = textureGrad(uLabel, lab, vec2(-dA.x, -dFdx(rr) * 6.28318 / (LABEL_OUT - LABEL_IN)) / 6.28318, vec2(-dA.y, -dFdy(rr) * 6.28318 / (LABEL_OUT - LABEL_IN)) / 6.28318).r;
  word *= step(0.0, lab.y) * step(lab.y, 1.0);
  if (vN.y < 0.5) {
    float m = 0.7 + 0.3 * step(0.5, fract(ang * 3.8197 + uTime * 0.05));
    gl_FragColor = vec4(uRing * 0.9 * m, 1.0);
  } else {
    vec3 c = uBase * (1.0 + 0.6 * smoothstep(uR, 0.0, r));
    vec2 cell = floor(q), f = fract(q);
    float inside = step(0.0, q.x) * step(q.x, 8.0) * step(0.0, q.y) * step(q.y, 8.0);
    float light = mod(cell.x + cell.y, 2.0);
    vec3 sqCol = mix(uDark, uLight, light);
    vec2 g = min(f, 1.0 - f);
    float grid = 1.0 - smoothstep(0.0, w, min(g.x, g.y));
    float inner = (1.0 - smoothstep(0.0, w, abs(min(g.x, g.y) - 0.07))) * light;
    c += inside * (sqCol * (0.75 + 0.25 * smoothstep(0.0, 0.5, min(g.x, g.y))) + uLine * (grid * 0.32 + inner * 0.12));
    // The last move's squares and a king in check.
    float lastHit = hit(cell, uLast.xy) + hit(cell, uLast.zw);
    float ring = 1.0 - smoothstep(0.0, w * 1.5, abs(min(g.x, g.y) - 0.04));
    c += inside * lastHit * uLastK * uLastCol * (0.28 + 0.9 * ring);
    float ch = inside * hit(cell, uCheck.xy) * uCheck.z * (0.75 + 0.25 * sin(uTime * 7.0) * (1.0 - uCalm));
    c += ch * uCheckCol * (0.5 + 1.2 * ring + 0.6 * smoothstep(0.5, 0.0, length(f - 0.5)));
    // A scan crossing the board from the near side to the far one now and then.
    float sweep = fract(uTime * 0.07) * 14.0 - 3.0;
    c += inside * uLine * exp(-pow((q.y - sweep) * 3.0, 2.0)) * 0.35 * (1.0 - uCalm);
    // The frame round the squares, with brackets at its corners.
    vec2 e = abs(q - 4.0);
    float box = max(e.x, e.y);
    float frame = 1.0 - smoothstep(0.0, w * 1.4, abs(box - FRAME));
    float corner = step(3.2, min(e.x, e.y)) * (1.0 - smoothstep(0.0, w * 2.0, abs(box - CORNER)));
    c += uLine * (frame * 0.9 + corner * 1.3);
    // The ring: the game's words between two fine circles, dashes turning round outside them, eight lenses on the outer
    // circle.
    float circles = (1.0 - smoothstep(0.0, aa, abs(rr - RING))) + (1.0 - smoothstep(0.0, aa, abs(rr - 0.966)));
    float t2 = step(0.976, rr) * step(rr, 0.993) * step(0.55, fract(ang * 3.8197 - uTime * 0.05 * (1.0 - uCalm)));
    float lens = 1.0 - smoothstep(0.012, 0.018, length(vec2(rr * cos(ang), rr * sin(ang)) - 0.966 * vec2(cos(floor(ang * 1.2732 + 0.5) / 1.2732), sin(floor(ang * 1.2732 + 0.5) / 1.2732))));
    c += uRing * (circles * 0.5 + t2 * 0.22 + word * 0.95) * step(0.8, rr);
    c += uRing * lens * (1.2 + 0.4 * sin(uTime * 2.0 + ang * 3.0) * (1.0 - uCalm));
    gl_FragColor = vec4(c, 1.0);
  }
  #include <fog_fragment>
  #include <colorspace_fragment>
}`;
// The projector's glow over the board: a soft column of light, brightest at the board and gone at the pieces' heads,
// with faint streaks drifting up it.
const CONE_VERT = `
varying vec3 vP;
void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const CONE_FRAG = `
uniform vec3 uRing;
uniform float uTime, uH, uK, uCalm, uDirect;
varying vec3 vP;
void main() {
  float h = clamp(vP.y / uH, 0.0, 1.0), a = atan(vP.z, vP.x);
  float fade = pow(1.0 - h, 2.2);
  float streak = 0.55 + 0.45 * sin(a * 37.0 + sin(a * 5.0 + uTime * 0.3 * (1.0 - uCalm)) * 2.0);
  float rise = 0.75 + 0.25 * sin((h * 6.0 - uTime * 0.9 * (1.0 - uCalm)) * 6.2832);
  gl_FragColor = vec4(uRing * fade * streak * rise * uK * DIRECT, 1.0);
  #include <colorspace_fragment>
}`;
// Dust in the projector's light, drifting up and fading out.
const MOTE_VERT = `
attribute vec3 aSeed;
uniform float uTime, uH, uR, uPx, uCalm;
varying float vA;
void main() {
  float k = fract(aSeed.z + uTime * (0.03 + aSeed.x * 0.03) * (1.0 - uCalm));
  float ang = aSeed.y * 6.2832 + uTime * 0.05 * (1.0 - uCalm), r = sqrt(aSeed.x) * uR;
  vec3 p = vec3(r * cos(ang), k * uH, r * sin(ang));
  vA = sin(3.14159 * k);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(uPx * 0.0018 / -mv.z, 1.0, 4.0);
  gl_Position = projectionMatrix * mv;
}`;
const MOTE_FRAG = `
uniform vec3 uRing;
uniform float uDirect;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  gl_FragColor = vec4(uRing * smoothstep(0.5, 0.0, d) * vA * 0.9 * DIRECT, 1.0);
  #include <colorspace_fragment>
}`;

const glow = m => { m.userData.lamp = 'glow'; return m; };
// The ring's words, drawn at their true shape: the canvas is as many times wider than tall as the band is long round
// the ring than it is deep. The words go round twice, centred where you walk up and on the far side, ticks between.
const LABEL_BAND = { LABEL_IN: '0.893', LABEL_OUT: '0.958' };
const LAYOUT = { FRAME: BOARD.frame.toFixed(3), CORNER: BOARD.corner.toFixed(3), RING: BOARD.ring.toFixed(3), ...LABEL_BAND };
function makeLabel(radius) {
  const band = (LABEL_BAND.LABEL_OUT - LABEL_BAND.LABEL_IN) * radius, round = 2 * Math.PI * radius * (+LABEL_BAND.LABEL_IN + +LABEL_BAND.LABEL_OUT) / 2;
  const c = document.createElement('canvas');
  c.width = 4096; c.height = Math.round(4096 * band / round);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 4;
  return {
    tex,
    write({ title, players, place }) {
      const g = c.getContext('2d'), W = c.width, Hh = c.height;
      g.clearRect(0, 0, W, Hh);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = `700 ${Math.round(Hh * 0.58)}px 'JetBrains Mono', ui-monospace, Consolas, monospace`;
      const words = [title, players, place].filter(Boolean).join('  \u00b7  ').toUpperCase();
      const half = g.measureText(words).width / 2 + Hh;
      for (const x of [0.25, 0.75]) {
        g.fillText(words, x * W, Hh * 0.54);
        for (let k = x * W + half; k < x * W + W / 2 - half; k += Hh * 0.7) g.fillRect(k % W, Hh * 0.38, Math.max(2, Hh * 0.08), Hh * 0.3);
      }
      tex.needsUpdate = true;
    },
  };
}
// Drawn straight to the screen (the low tier, no post), light adds up after it is made sRGB, so the layers of a
// see-through piece run to white; there each layer gives about a third.
const additive = (o) => glow(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true,
  ...o, defines: { ...o.defines, DIRECT: '(1.0 - 0.65 * uDirect)' } }));
const lin = v => (Array.isArray(v) ? new THREE.Vector3(...v) : new THREE.Color(v));

// disc: the baked board, whose place and size this takes and which it hides. light: a phone's lighter set. calm: reduced
// motion.
export function makeHoloBoard(scene, renderer, { disc, light = false, calm = false }) {
  if (!disc) return { tick() {} };
  const box = new THREE.Box3().setFromObject(disc);
  const radius = (box.max.x - box.min.x) / 2, thick = box.max.y - box.min.y, sq = radius * BOARD.square;
  const group = new THREE.Group();
  group.name = 'holoboard';
  group.position.set((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2);
  scene.add(group);
  disc.visible = false;

  const game = makeHoloGame({ calm });
  const fog = THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
  const U = {
    ...fog,
    uTime: { value: 0 }, uSq: { value: sq }, uR: { value: radius }, uCalm: { value: calm ? 1 : 0 }, uPx: { value: 800 }, uDirect: { value: 0 },
    uSlots: { value: game.slots }, uLast: { value: new THREE.Vector4() }, uLastK: { value: 0 }, uCheck: { value: new THREE.Vector3() }, uLabel: { value: null },
    uYou: { value: lin(LOOK.you) }, uThem: { value: lin(LOOK.them) }, uLine: { value: lin(LOOK.line) }, uRing: { value: lin(LOOK.line) }, uLight: { value: lin(LOOK.light) },
    uDark: { value: lin(LOOK.dark) }, uBase: { value: lin(LOOK.base) }, uLastCol: { value: lin(LOOK.last) }, uCheckCol: { value: lin(LOOK.check) }, uH: { value: 0.16 }, uK: { value: LOOK.cone },
  };
  // Pieces and motes are placed in their shaders, so every part's bounds are the table's top and the space over it.
  const bounds = new THREE.Sphere(new THREE.Vector3(0, 0.05, 0), radius + 0.05);
  const add = (mesh, name, order) => { mesh.name = name; mesh.renderOrder = order; mesh.geometry.boundingSphere = bounds.clone(); group.add(mesh); return mesh; };

  const boardGeo = new THREE.CylinderGeometry(radius, radius, thick, light ? 64 : 96).translate(0, -thick / 2, 0);
  add(new THREE.Mesh(boardGeo, glow(new THREE.ShaderMaterial({ uniforms: U, vertexShader: BOARD_VERT, fragmentShader: BOARD_FRAG, defines: LAYOUT, fog: true }))), 'holoboard_board', 0);
  const pieces = add(new THREE.Mesh(setShape(light ? 12 : 24, sq), additive({ uniforms: U, vertexShader: PIECE_VERT, fragmentShader: PIECE_FRAG, fog: true })), 'holoboard_pieces', 3);
  // Drawn straight to the screen or into the post's picture: the additive parts below read which, as they are drawn.
  pieces.onBeforeRender = r => { U.uDirect.value = r.getRenderTarget() === null ? 1 : 0; };
  // The projector's glow and its motes: not on a phone.
  if (!light) {
    const coneGeo = new THREE.CylinderGeometry(radius * 0.9, radius * 0.86, U.uH.value, 64, 1, true).translate(0, U.uH.value / 2, 0);
    add(new THREE.Mesh(coneGeo, additive({ uniforms: U, vertexShader: CONE_VERT, fragmentShader: CONE_FRAG })), 'holoboard_glow', 4);
    let s = 3;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(48 * 3), 3));
    moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(Float32Array.from({ length: 48 * 3 }, rnd), 3));
    add(new THREE.Points(moteGeo, additive({ uniforms: U, vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG })), 'holoboard_motes', 5);
  }
  // The ring's words are written the first time the table plays, and again for each new game.
  let label = null, labelFor = null;

  const centre = group.position.clone(), seen = new THREE.Sphere(centre.clone().setY(centre.y + 0.05), radius + 0.05);
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), size = new THREE.Vector2();
  return {
    tick(dt, camera) {
      if (camera.position.distanceToSquared(centre) > NEAR * NEAR) return;
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(pv);
      if (!frustum.intersectsSphere(seen)) return;
      game.tick(dt);
      if (labelFor !== game.game) { label ||= makeLabel(radius); label.write(game.game); U.uLabel.value = label.tex; labelFor = game.game; }
      U.uTime.value += dt;
      U.uPx.value = renderer.getDrawingBufferSize(size).y / (2 * Math.tan(camera.fov * Math.PI / 360));
      const l = game.last;
      U.uLast.value.set(l[0], l[1], l[2], l[3]); U.uLastK.value = l[4];
      U.uCheck.value.set(game.check[0], game.check[1], game.check[2]);
    },
  };
}
