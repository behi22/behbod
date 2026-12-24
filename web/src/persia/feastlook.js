import * as THREE from 'three';
import { FLAMES } from '../pure/persia.js';

// How the holiday tables' things are lit. Their light is baked in the finished house in two parts (blender/feasts):
// the room's, which follows the lamps and the day exactly as the house's own baked walls do, and the candles', which
// stays when the lamps go off and breathes with the flames. Over both, polished things mirror a small picture of the
// room and catch the flames.
const WARM = 'vec3(1.593, 0.892, 0.319)';

const HEAD = `uniform sampler2D uRoom, uPaint, uLight, uCandle;
uniform vec3 uLamp, uDay;
uniform float uGlow;
uniform vec4 uFlames[${FLAMES}];
varying vec3 vPlace;
varying vec2 vLay, vDesign;
centroid varying vec3 vFacing;
centroid varying vec4 vPaint, vLit;
vec3 opened(vec3 x) { return x / (1.0 - min(x, 0.996)); }
vec3 fromEye(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 shoulder(vec3 x) { return x * (1.0 + x / 6.0) / (1.0 + x); }
// How far a direction turns from one dot of the screen to the next, squared. What a small round thing mirrors is spread
// over the dot by it: sharp, it would blink at every step.
float turned(vec3 d) { vec3 x = dFdx(d), y = dFdy(d); return max(dot(x, x), dot(y, y)); }
vec3 roomSeen(vec3 d, float dull) {
  float wide = 0.5 * log2(turned(d) + 1e-9) + log2(float(textureSize(uRoom, 0).x) / 6.2831853);
  return opened(textureLod(uRoom, vec2(0.5 + atan(d.x, -d.z) / 6.2831853, 0.5 - asin(clamp(d.y, -1.0, 1.0)) / 3.1415927), max(dull * 5.5, wide)).rgb);
}
// A dot takes the pattern at four places in itself: at one, fine lines come and go as one walks.
vec3 pattern(sampler2D of, vec2 at) {
  vec2 x = dFdx(at), y = dFdy(at), a = 0.125 * x + 0.375 * y, b = 0.375 * x - 0.125 * y;
  return 0.25 * (texture2D(of, at + a).rgb + texture2D(of, at - a).rgb + texture2D(of, at + b).rgb + texture2D(of, at - b).rgb);
}
float flamesSeen(vec3 at, vec3 n, vec3 v, float gloss) {
  float e = exp2(3.0 + gloss * 8.0), sum = 0.0;
  e /= 1.0 + e * 0.5 * turned(n);
  for (int i = 0; i < ${FLAMES}; i++) {
    vec3 l = uFlames[i].xyz - at;
    float d2 = dot(l, l);
    l *= inversesqrt(d2);
    sum += uFlames[i].w * pow(max(dot(n, normalize(l + v)), 0.0), e) * (e + 8.0) * step(0.0, dot(n, l)) / (d2 + 0.004);
  }
  return sum * 0.00045;
}
`;

// Each kind of surface says its paint, the light on it, the candles' light and how it shines.
const KIND = {
  cloth: `vec3 paint = pattern(uPaint, vDesign), light = opened(texture2D(uLight, vLay).rgb), warm = opened(texture2D(uCandle, vLay).rgb);
    float metal = 0.0, gloss = 0.0;`,
  items: `vec3 paint = pattern(uPaint, vLay), light = opened(texture2D(uLight, vLay).rgb), warm = opened(texture2D(uCandle, vLay).rgb);
    float metal = step(0.5, vPaint.a), gloss = clamp((vPaint.a - metal * 0.51) / 0.49, 0.0, 1.0);`,
  // On an edge that is smoothed the card reads a corner's value from beside the surface: past 0 and 1, a dot is no number.
  small: `vec4 pigment = clamp(vPaint, 0.0, 1.0), lit = clamp(vLit, 0.0, 1.0);
    vec3 paint = pigment.rgb * pigment.rgb, light = opened(fromEye(lit.rgb)), warm = opened(fromEye(lit.aaa)) * ${WARM};
    float metal = step(0.5, pigment.a), gloss = clamp((pigment.a - metal * 0.51) / 0.49, 0.0, 1.0);`,
};
KIND.fish = KIND.small;

const SOLID = kind => `{
  vec3 n = normalize(vFacing), v = normalize(cameraPosition - vPlace);
  ${KIND[kind]}
  float graze = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0), open = clamp(dot(light, vec3(0.3333)) * 1.6, 0.0, 1.0);
  // Metal has next to no colour of its own but what it mirrors; a looking glass has none.
  float glass = step(0.998, vPaint.a), own = 1.0 - 0.55 * metal - 0.45 * glass;
  vec3 mirror = mix(vec3((0.04 + 0.7 * graze) * gloss * gloss), paint * (1.0 + graze), metal);
  vec3 room = paint * light * own + mirror * roomSeen(reflect(-v, n), metal > 0.5 ? 1.0 - gloss : 1.3 - gloss) * max(open, glass);
  vec3 candle = paint * warm * own + mirror * flamesSeen(vPlace, n, v, gloss) * ${WARM};
  // The house's own finish: exposure, a soft shoulder, then the lamps and the day over it.
  vec3 seen = shoulder(room * 1.3) * uLamp * uDay;
  outgoingLight = seen + shoulder(candle * 2.4 * uGlow) * (1.0 - min(seen, 1.0));
}
#include <opaque_fragment>`;

const GLASS = `{
  vec3 n = normalize(vFacing), v = normalize(cameraPosition - vPlace);
  float graze = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0), near = 0.0, coloured = step(0.4, vPaint.a);
  // A flame inside coloured glass lights it.
  for (int i = 0; i < ${FLAMES}; i++) { vec3 l = uFlames[i].xyz - vPlace; near += uFlames[i].w * 0.0012 / (dot(l, l) + 0.0004); }
  vec3 tint = vPaint.rgb * vPaint.rgb, back = roomSeen(reflect(-v, n), 0.0) * uLamp * uDay;
  // Clear glass is read by its edge, by its thick parts, which are bright, and by the lamps and windows in it; the dull
  // rest of the room in it would only be a grey film.
  float edge = max(coloured, smoothstep(0.01, 0.25, graze));
  back *= max(edge, smoothstep(0.5, 1.6, dot(back, vec3(0.3333))));
  float mirror = mix(0.055, 0.02, vPaint.a) + 0.75 * graze, body = vPaint.a * (1.0 + 0.6 * graze);
  float milk = mix(mix(0.40, 1.0, smoothstep(0.15, 0.40, vPaint.a)), 0.22, coloured);
  vec3 own = tint * body * (milk * uLamp * uDay + min(near, 2.0) * 0.8 * uGlow * ${WARM} * coloured);
  vec3 shine = shoulder((back + flamesSeen(vPlace, n, v, mix(0.9, 1.0, coloured)) * mix(3.0, 1.0, coloured) * uGlow * ${WARM}) * mirror);
  diffuseColor.a = clamp(body + mirror * 0.6 * edge + max(shine.r, max(shine.g, shine.b)) * mix(0.8, 0.5, coloured), 0.0, 1.0);
  outgoingLight = (own + shine) / max(diffuseColor.a, 0.02);
}
#include <opaque_fragment>`;

// Tea and vinegar: what stands behind shows through, in their colour, clearer where the way through is short; the rest is
// the room's light caught inside. The glass around them does the shining.
const DRINK = `{
  float through = 0.55 + 0.45 * clamp(dot(normalize(vFacing), normalize(cameraPosition - vPlace)), 0.0, 1.0), near = 0.0;
  for (int i = 0; i < ${FLAMES}; i++) { vec3 l = uFlames[i].xyz - vPlace; near += uFlames[i].w * 0.0012 / (dot(l, l) + 0.0004); }
  outgoingLight = pow(vPaint.rgb * vPaint.rgb, vec3(through));
  diffuseColor.a = 0.16 * dot(uLamp * uDay, vec3(0.3333)) + 0.25 * min(near, 1.0) * uGlow;
}
#include <opaque_fragment>`;
const BLEND = {
  glass: { transparent: true, depthWrite: false },
  // Colour x (what is behind + what it catches).
  drink: { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor },
};

const VERTEX = {
  cloth: { head: 'attribute vec2 _design;\n', body: 'vLay = uv; vDesign = _design * 8.0; vPaint = vec4(0.0);' },
  items: { head: 'attribute float _shine;\n', body: 'vLay = uv; vPaint = vec4(0.0, 0.0, 0.0, _shine);' },
  small: { head: 'attribute vec4 _paint, _light;\n', body: 'vPaint = _paint; vLit = _light;' },
  glass: { head: 'attribute vec4 _paint;\n', body: 'vPaint = _paint;' },
};
// The fish's back half sways, its tail the most.
const SWAY = `#include <begin_vertex>
  transformed.z += 0.0042 * sin(uSwim + position.x * 95.0) * smoothstep(0.012, -0.030, position.x);`;
VERTEX.drink = VERTEX.glass;
VERTEX.fish = { ...VERTEX.small, head: `uniform float uSwim;\n${VERTEX.small.head}` };

// `U`: what every surface of the table shares (uRoom, uLamp, uDay, uGlow, uFlames, uSwim); `pictures`: its own.
export function look(kind, U, pictures = {}) {
  const m = new THREE.MeshBasicMaterial({ name: `feast_${kind}`, ...BLEND[kind] });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    for (const [k, t] of Object.entries(pictures)) sh.uniforms[k] = { value: t };
    const { head, body } = VERTEX[kind];
    sh.vertexShader = `varying vec3 vPlace;\nvarying vec2 vLay, vDesign;\ncentroid varying vec3 vFacing;\ncentroid varying vec4 vPaint, vLit;\n${head}${sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vFacing = mat3(modelMatrix) * normal;
  ${body}`)}`;
    if (kind === 'fish') sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', SWAY);
    sh.fragmentShader = HEAD + sh.fragmentShader.replace('#include <opaque_fragment>', { glass: GLASS, drink: DRINK }[kind] || SOLID(kind));
  };
  m.customProgramCacheKey = () => `feast_${kind}`;
  return m;
}
