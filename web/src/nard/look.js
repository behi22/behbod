import * as THREE from 'three';
import { SHADED, LEVELS, HAIR } from '../pure/nard.js';

// How the backgammon set is drawn, in the house and in the game alike. Its light is baked in the finished house
// (blender/nard): the house's own, which follows the day as the balcony's baked boards do, and the lanterns', which dims by
// day and stirs with the flames. What moves is lit by the light measured over the board. Over that, polished things mirror a
// small picture of the balcony; one whose forms are finer than a dot mirrors all of it at once, never one bright speck.
const HEAD = `uniform sampler2D uPaint, uLight, uLantern, uRoom, uFar, uShade;
uniform vec3 uDay, uFogTone;
uniform vec4 uGlint;
uniform vec3 uThrow;
uniform float uLit, uFlick, uMirror, uThick;
varying vec3 vPlace, vFacing;
// Colours and light only from inside the shape, never read past its edge.
centroid varying vec2 vLay, vTwo;
centroid varying vec3 vTint;
centroid varying float vShine;
varying float vDepth;
vec3 opened(vec3 x) { return x / (1.0 - min(x, 0.996)); }
vec3 shoulder(vec3 x) { return x * (1.0 + x / 6.0) / (1.0 + x); }
vec3 roomSeen(vec3 d, float dull) { return uMirror * opened(textureLod(uRoom, vec2(0.5 + atan(d.x, -d.z) / 6.2831853, 0.5 - asin(clamp(d.y, -1.0, 1.0)) / 3.1415927), dull * 6.0).rgb); }
float mean(vec3 c) { return dot(c, vec3(0.3333)); }
`;
const LIT = `vec3 lightHere() { return opened(texture2D(uLight, vLay).rgb) + opened(texture2D(uLantern, vLay).rgb) * uThrow * uLit * uFlick; }
`;
const SOLID = `
vec3 solid(vec3 paint, vec3 light, float shine, vec3 n, vec3 v, float crowded) {
  float metal = step(0.5, shine), gloss = clamp((shine - metal * 0.51) / 0.49, 0.0, 1.0);
  float graze = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0), open = clamp(mean(light) * 1.6, 0.0, 1.0);
  vec3 mirror = mix(vec3((0.04 + 0.7 * graze) * gloss * gloss), paint * (1.0 + graze), metal);
  return paint * light * (1.0 - 0.45 * metal) + mirror * roomSeen(reflect(-v, n), min((metal > 0.5 ? 1.0 - gloss : 1.15 - gloss) + crowded, 1.15)) * open;
}
`;
// What the pieces leave of the light here, and the glint that runs along the board for a win.
const SHADE = `uniform mat4 uBoard;
// own: how high the thing itself reaches. What looks up on it lies in the others' shade, not in its own: it reads only the
// levels it does not reach.
float left(vec3 n, float own) {
  vec3 at = (uBoard * vec4(vPlace, 1.0)).xyz, m = mat3(uBoard) * n;
  vec2 p = (at.xz + m.xz * 0.0015 - vec2(${SHADED[0]}, ${SHADED[1]})) / vec2(${SHADED[2] - SHADED[0]}, ${SHADED[3] - SHADED[1]}), rim = min(p, 1.0 - p);
  vec4 s = texture2D(uShade, p);
  float h = at.y, k = h < ${LEVELS[1]} ? mix(s.r, s.g, max(h, 0.0) / ${LEVELS[1]}) : h < ${LEVELS[2]} ? mix(s.g, s.b, (h - ${LEVELS[1]}) / ${LEVELS[2] - LEVELS[1]}) : h < ${LEVELS[3]} ? mix(s.b, s.a, (h - ${LEVELS[2]}) / ${LEVELS[3] - LEVELS[2]}) : mix(s.a, 1.0, min((h - ${LEVELS[3]}) / 0.02, 1.0));
  float over = mix(mix(s.b, s.a, smoothstep(${LEVELS[2] - HAIR / 2}, ${LEVELS[2]}, own)), 1.0, smoothstep(${LEVELS[3] - HAIR / 2}, ${LEVELS[3]}, own));
  k = mix(k, over, step(0.0001, own) * smoothstep(0.1, 0.5, m.y));
  // A wall sees half the sky, away from the thing itself.
  return mix(1.0, k, smoothstep(0.0, 0.03, min(rim.x, rim.y)) * mix(0.5, 1.0, max(m.y, 0.0)));
}
vec3 glinting(vec3 n) {
  vec3 l = uGlint.xyz - vPlace; float d2 = dot(l, l);
  return vec3(1.0, 0.77, 0.45) * uGlint.w * 0.012 * max(dot(n, l * inversesqrt(d2)), 0.0) / (d2 + 0.0008) * (1.0 - smoothstep(0.02, 0.16, d2));
}
`;
const GLOW = `uniform vec3 uGlow;
uniform vec4 uFlame;
uniform float uTall;
// Amber glass with one low flame inside: a warm spot where one looks past the flame, the glass itself lit from the foot up.
vec3 glowing(vec3 v, float up) {
  vec3 off = uFlame.xyz - cameraPosition;
  float past = length(off + v * dot(off, -v)) / uFlame.w, glass = mix(0.32, 0.10, smoothstep(0.0, 1.0, up)), flame = exp(-past * past * 2.4) * (1.0 - 0.55 * smoothstep(0.45, 1.0, up));
  return shoulder(uGlow * mix(vec3(1.0, 0.66, 0.40), vec3(1.05, 0.88, 0.66), flame) * (glass + 1.05 * flame * uFlick) * uLit + uGlow * vec3(0.075, 0.05, 0.03));
}
`;
// Bronze straps finer than a dot would crawl as one walks: by the size of a dot they give way to one flat picture of how
// they look from there (blender/nard/far.py), the same colour on the straps and on what shows between them. The bands of
// the picture, from its top down: the panes' tints, how much shows between the straps, the straps.
const FAR = `
float afar() { return smoothstep(0.35, 0.9, max(length(dFdx(vPlace)), length(dFdy(vPlace))) / uThick); }
vec3 straps() { return texture2D(uFar, vTwo).rgb; }
float between() { return texture2D(uFar, vTwo - vec2(0.0, 0.33333)).g; }
vec3 tints() { return texture2D(uFar, vTwo - vec2(0.0, 0.66667)).rgb; }
vec3 strapsFar(vec3 c, vec3 n, vec3 v) { float graze = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0); return (c + shoulder(c * 2.9 * (1.0 + graze) * roomSeen(reflect(-v, n), 0.75))) * uDay; }
// Coloured glass: what lies behind it in its own colour, and a thin sheen.
const float HOLD = 0.8;
vec3 behind(vec3 v) { return roomSeen(-v, 0.45) + 0.06; }
vec3 sheen(vec3 n, vec3 v) { return roomSeen(reflect(-v, n), 0.05) * (0.05 + 0.6 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0)); }
`;

// The pieces' parts lie close together in their picture. Made much smaller for a piece far off, black ones took on specks of
// the ivory beside them, which blinked as one walked: so it is never read coarser than the gap between two parts.
const OWN = `vec3 own() { vec2 dx = dFdx(vLay), dy = dFdy(vLay); float k = min(1.0, 0.005 / max(length(dx), length(dy))); return textureGrad(uPaint, vLay, dx * k, dy * k).rgb; }
`;
const NOW = 'vec3 n = normalize(vFacing), v = normalize(cameraPosition - vPlace); float crowded = min(0.8 * length(fwidth(n)), 0.7);';
const KIND = {
  still: { needs: LIT + SOLID, main: `${NOW}
    colour = vec4(shoulder(solid(texture2D(uPaint, vLay).rgb, lightHere(), vShine, n, v, crowded) * 1.3) * uDay, 1.0);` },
  // The table's top and the board, where the pieces' shade falls.
  shaded: { needs: LIT + SOLID + SHADE, main: `${NOW}
    colour = vec4(shoulder(solid(texture2D(uPaint, vLay).rgb, lightHere() * left(n, 0.0) + glinting(n), vShine, n, v, crowded) * 1.3) * uDay, 1.0);` },
  piece: { needs: `uniform vec3 uFrom[9];\nuniform float uOwn, uShaded;\nvarying float vTop;\n${SOLID}${SHADE}${OWN}`, main: `${NOW}
    vec3 light = uFrom[0] + uFrom[1] * n.x + uFrom[2] * n.y + uFrom[3] * n.z + uFrom[4] * n.x * n.y + uFrom[5] * n.y * n.z + uFrom[6] * (3.0 * n.z * n.z - 1.0) + uFrom[7] * n.x * n.z + uFrom[8] * (n.x * n.x - n.y * n.y);
    light = max(light, 0.0) * mix(1.0, left(n, vTop), uShaded) * uOwn + glinting(n);
    colour = vec4(shoulder(solid(own(), light, vShine, n, v, crowded) * 1.3) * uDay, 1.0);` },
  // The plate's written face, as clear at any hour as the chess plaque's (src/shah/index.js), with a little of the light that
  // falls there and a thin sheen as one walks past.
  words: { needs: LIT, main: `${NOW}
    vec3 paint = texture2D(uPaint, vTwo).rgb;
    float graze = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0), fall = clamp(mean(shoulder(lightHere() * 1.3)) * 1.5, 0.0, 1.15);
    colour = vec4(paint * 0.9 * mix(1.0, fall, 0.22) + paint * roomSeen(reflect(-v, n), 0.55) * (0.10 + 0.5 * graze), 1.0);` },
  // A lantern: its pierced bronze and the glowing glass inside, told apart by vTint.
  lantern: { needs: LIT + SOLID + GLOW + FAR, main: `${NOW}
    float f = afar(), up = clamp((vPlace.y - uFlame.y) / uTall + 0.34, 0.0, 1.0);
    vec3 near = shoulder(solid(texture2D(uPaint, vLay).rgb, lightHere(), vShine, n, v, crowded) * 1.3) * uDay, glow = glowing(v, up);
    vec3 round = normalize(vec3(vPlace.x - uFlame.x, 0.0, vPlace.z - uFlame.z));
    vec3 far = strapsFar(straps(), round, v) + between() * glow;
    colour = vec4(mix(mix(near, glow, step(0.5, vTint.r)), far, f), 1.0);` },
  // A chair's back: its bronze, and then the coloured panes in it.
  backs: { needs: LIT + SOLID + FAR, main: `${NOW}
    float f = afar(), glass = between();
    vec3 face = normalize(vTint * 2.0 - 1.0); face *= sign(dot(face, v));
    vec4 near = vec4(shoulder(solid(texture2D(uPaint, vLay).rgb, lightHere(), vShine, n, v, crowded) * 1.3) * uDay, 1.0);
    vec4 far = vec4(strapsFar(straps(), face, v) + (shoulder(tints() * behind(v) * 1.3) * HOLD + sheen(face, v) * glass) * uDay, 1.0 - glass * (1.0 - HOLD));
    colour = mix(near, far, f);` },
  panes: { needs: SOLID + FAR, main: `${NOW}
    float f = afar(), glass = between(); n *= sign(dot(n, v));
    vec4 near = vec4((shoulder(vTint * vTint * behind(v) * 1.3) * HOLD + sheen(n, v)) * uDay, HOLD);
    vec4 far = vec4(strapsFar(straps(), n, v) + (shoulder(tints() * behind(v) * 1.3) * HOLD + sheen(n, v) * glass) * uDay, 1.0 - glass * (1.0 - HOLD));
    colour = mix(near, far, f);` },
};
const SEEN_THROUGH = { transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

// `U`: what all of them share; `own`: this one's pictures.
export function look(kind, U, own) {
  const m = new THREE.ShaderMaterial({
    name: `nard_${kind}`, uniforms: { ...U, ...own }, toneMapped: false, defines: kind === 'piece' ? { PIECE: '' } : {},
    vertexShader: `attribute float _shine;
attribute vec3 _tint;
attribute vec2 uv1;
varying vec3 vPlace, vFacing;
centroid varying vec2 vLay, vTwo;
centroid varying vec3 vTint;
centroid varying float vShine;
varying float vDepth;
#ifdef PIECE
  uniform mat4 uBoard;
  uniform vec2 uBody;
  varying float vTop;
#endif
void main() {
  mat4 at = modelMatrix;
  #ifdef USE_INSTANCING
    at = modelMatrix * instanceMatrix;
  #endif
  vec4 place = at * vec4(position, 1.0), seen = viewMatrix * place;
  vPlace = place.xyz; vFacing = mat3(at) * normal; vLay = uv; vTwo = uv1; vShine = _shine; vTint = _tint; vDepth = -seen.z;
  gl_Position = projectionMatrix * seen;
  #ifdef PIECE
    float up = normalize(mat3(uBoard) * mat3(at) * vec3(0.0, 1.0, 0.0)).y;
    vTop = (uBoard * at * vec4(0.0, 0.0, 0.0, 1.0)).y + abs(up) * uBody.y + sqrt(max(0.0, 1.0 - up * up)) * uBody.x;
  #endif
}`,
    fragmentShader: `${HEAD}${KIND[kind].needs}
void main() {
  vec4 colour;
  ${KIND[kind].main}
  colour.rgb = mix(colour.rgb, uFogTone * colour.a, 1.0 - exp(-0.0025 * vDepth * vDepth));
  gl_FragColor = colour;
  #include <colorspace_fragment>
}`,
    ...(kind === 'backs' ? SEEN_THROUGH : kind === 'panes' ? { ...SEEN_THROUGH, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true } : {}),
  });
  if (kind === 'lantern') m.userData.lamp = 'glow';
  return m;
}

// The deck keeps the house's own picture: the set takes light away from it, by how much its grey picture says, and the
// lanterns add theirs. `boards`: how dark the deck lies there of itself. Straight onto the screen the frame already holds
// screen values, so what is added is the step from there; `curve` does the same for what is taken away.
export function deckLight(U, { shade, glow, boards, brighter }) {
  const m = new THREE.ShaderMaterial({
    name: 'nard_deck', toneMapped: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor,
    uniforms: { ...U, uDark: { value: shade }, uLamps: { value: glow }, uBoards: { value: new THREE.Color(...boards) }, curve: { value: 1 } },
    vertexShader: 'varying vec2 vAt; varying float vDepth; void main() { vAt = uv; vec4 seen = modelViewMatrix * vec4(position, 1.0); vDepth = -seen.z; gl_Position = projectionMatrix * seen; }',
    fragmentShader: `uniform sampler2D uDark, uLamps; uniform vec3 uDay, uBoards, uThrow; uniform float uLit, uFlick, curve; varying vec2 vAt; varying float vDepth;
void main() {
  float left = texture2D(uDark, vAt).g;
  vec3 lamp = texture2D(uLamps, vAt).rgb, own = uBoards * uDay * left;
  lamp = lamp / (1.0 - min(lamp, 0.996)) * ${(1 / brighter).toFixed(4)} * uThrow * uLit * uFlick * uDay * exp(-0.0025 * vDepth * vDepth);
  gl_FragColor = vec4(linearToOutputTexel(vec4(own + lamp, 1.0)).rgb - linearToOutputTexel(vec4(own, 1.0)).rgb, pow(left, curve));
}`,
  });
  return m;
}
