import * as THREE from 'three';

// How the wall pieces are lit. Their light is baked on every corner in the finished house (blender/build_persia.py) and
// follows the lamps and the day as the house's own walls do; over it, polished surfaces mirror a small picture of the
// room, and what is finer than the mesh (wood grain, hammer marks, glaze, gilding) is drawn here, fading out with distance.
//
// From further off a dot of the screen covers several tiles' edges or a whole carved leaf. Shading one place in it picked
// another with every step, and the piece blinked as you walked. There the dot reads a picture of the finished look instead
// (flatpicture.js), which the graphics card has already evened out for every distance.
const HEAD = `uniform sampler2D uRoom, uPainting, uBloom, uFlat, uEven;
uniform mat4 uOnto;
uniform vec4 uTaken, uFar;
uniform vec2 uEvened;
uniform vec3 uFront, uLamp, uDay;
uniform float uTime, uShimmer;
varying vec3 vPlace, vFacing, vMade;
centroid varying vec4 vPaint, vLit;
varying vec2 vOn, vBloom;
vec3 opened(vec3 x) { return x / (1.0 - min(x, 0.996)); }
vec3 fromEye(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 shoulder(vec3 x) { return x * (1.0 + x / 6.0) / (1.0 + x); }
vec3 roomSeen(vec3 d, float dull) {
  return opened(textureLod(uRoom, vec2(0.5 + atan(d.x, -d.z) / 6.2831853, 0.5 - asin(clamp(d.y, -1.0, 1.0)) / 3.1415927), dull * 6.0).rgb);
}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
`;

// Written where there is no height (flatpicture.js): far below any there is, so the least of it between two dots still tells.
export const NOTHING = -1000;

const SOLID = `float polished = 0.0;
{
  // uTaken: while the picture is being made, the way to an eye (and 1); in the house, no such thing.
  bool making = uTaken.w > 0.5;
  vec3 n = normalize(vFacing), v = making ? uTaken.xyz : normalize(cameraPosition - vPlace);
  if (!gl_FrontFacing) n = -n;
  // Where edges are smoothed, a dot beside a tiny tile is worked out past the tile's own corners. Paint and light are
  // read within them (centroid), or what is squeezed into a byte opens up to 250 times white; and light below nothing is no
  // number at all, which the glow spreads over half the picture.
  vec4 pigment = clamp(vPaint, 0.0, 1.0), lit = clamp(vLit, 0.0, 1.0);
  vec3 paint = pigment.rgb * pigment.rgb, light = opened(fromEye(lit.rgb)), lamp = opened(fromEye(lit.aaa)) * vec3(1.18, 0.86, 0.54);
  float gloss = pigment.a, metal = step(0.5, vMade.r), kind = floor(vMade.g * 25.5 + 0.5), seed = vMade.b;
  // Which way "along" and "across" run over the surface here, for lines finer than the mesh.
  vec3 px = dFdx(vPlace), py = dFdy(vPlace), r1 = cross(py, n), r2 = cross(n, px);
  float area = dot(px, r1), inv = sign(area) / max(abs(area), 1e-12);
  vec2 sx = dFdx(vOn), sy = dFdy(vOn);
  vec3 along = (sx.x * r1 + sy.x * r2) * inv, across = (sx.y * r1 + sy.y * r2) * inv;
  float dot_ = max(length(px), length(py));
  // How much of the picture this dot takes (uFar: from which size of a dot, to which, if there is one, its own light's mean),
  // and what it shows there. Not the painting, which is a picture already. A dot's size is measured flat on the piece, not on
  // the side of a tile that happens to be under it, or every step between two tiles took a blurred copy.
  vec3 ray = vPlace - cameraPosition;
  float into = min(dot(ray, uFront), -1e-3);
  vec3 flatx = px - ray * (dot(px, uFront) / into), flaty = py - ray * (dot(py, uFront) / into);
  float wide = max(length(flatx), length(flaty));
  vec3 spot = (uOnto * vec4(vPlace, 1.0)).xyz, sight = (uOnto * vec4(ray, 0.0)).xyz;
  vec2 at = spot.xy;
  // Further off still the picture is read where this line of sight meets the plain shape (uEven: its height), so no tile's or
  // leaf's side stands out of it any more, and nothing jumps when the plain shape takes over.
  float even = making ? 0.0 : smoothstep(uEvened.x, uEvened.y, wide);
  if (even > 0.0) {
    // Down the line of sight from a little before the piece until it goes under the shape, and then between the last two
    // steps. Past the outline there is no height and nothing in the picture; a line that meets nothing keeps its own place.
    vec2 slope = sight.xy / sight.z, was = vec2(0.0);
    for (float s = -0.08; s < 0.085; s += 0.01) {
      vec2 there = spot.xy + slope * s;
      float over = textureLod(uEven, there, 0.0).r - spot.z - s;
      bool on = over > -0.5 && all(lessThan(abs(there - 0.5), vec2(0.497)));
      if (on && over <= 0.0) { at = there - slope * 0.01 * (was.y > 0.5 ? over / min(over - was.x, -1e-4) : 0.0); break; }
      was = vec2(over, on ? 1.0 : 0.0);
    }
    at = mix(spot.xy, at, even);
  }
  vec2 inside = step(abs(at - 0.5), vec2(0.497));
  // Half a step softer than the finest that fits, or the smoothing of edges takes fine lines for edges and they crawl.
  vec4 taken = textureGrad(uFlat, at, (uOnto * vec4(flatx, 0.0)).xy * 1.4, (uOnto * vec4(flaty, 0.0)).xy * 1.4);
  float far = making || kind == PICTURE ? 0.0 : smoothstep(uFar.x, uFar.y, wide) * uFar.z * inside.x * inside.y;
  // Whatever is drawn finer than a dot gives way to its own average.
  float fine = making ? 1e6 : 1.0 / max(dot_, 1e-6);
  // Where the surface turns within one dot, it mirrors a wider, softer piece of the room.
  vec3 turnx = dFdx(n), turny = dFdy(n);
  float turned = making ? 0.0 : min(0.5, 0.9 * sqrt(dot(turnx, turnx) + dot(turny, turny)));
  if (kind == WOOD) {
    vec2 q = vec2(vOn.x * 9.0 + seed * 31.0, vOn.y * 150.0 + noise(vec2(vOn.x * 14.0, seed * 40.0)) * 5.0 + seed * 17.0);
    float g = mix(0.5, noise(q), clamp(fine / 200.0 - 0.5, 0.0, 1.0)), pore = smoothstep(0.62, 0.9, noise(vec2(vOn.x * 60.0 + seed * 9.0, vOn.y * 900.0))) * clamp(1.5 - dot_ * 900.0, 0.0, 1.0);
    paint *= 0.80 + 0.36 * g - 0.22 * pore;
    n = normalize(n + normalize(across + 1e-6) * (g - 0.5) * 0.10);
  } else if (kind == HAMMERED) {
    vec2 q = vOn * 62.0 + seed * 13.0;
    float e = 0.35, h = noise(q), near = clamp(1.5 - dot_ * 250.0, 0.0, 1.0);
    n = normalize(n + (normalize(along + 1e-6) * (noise(q + vec2(e, 0)) - h) + normalize(across + 1e-6) * (noise(q + vec2(0, e)) - h)) * 0.32 * near);
  } else if (kind == GLAZE) {
    // Glaze never lies quite flat, and pools a little darker here and there.
    vec2 q = vOn * 38.0 + seed * 21.0;
    float h = noise(q), calm = clamp(fine / 60.0 - 0.5, 0.0, 1.0);
    n = normalize(n + (normalize(along + 1e-6) * (noise(q + vec2(0.4, 0)) - h) + normalize(across + 1e-6) * (noise(q + vec2(0, 0.4)) - h)) * 0.10 * calm);
    paint *= 0.90 + 0.20 * h;
    // The blossom's gold stands a little proud. From far away its lines would blend into a pale haze, so they give way
    // to the colour under them.
    vec3 w = texture2D(uBloom, vBloom).rgb * (1.0 - 0.72 * smoothstep(5.0, 26.0, max(fwidth(vBloom.x), fwidth(vBloom.y)) * 512.0));
    float high = max(w.r, w.g * 0.8);
    vec3 rise = (dFdx(high) * r1 + dFdy(high) * r2) * inv;
    n = normalize(n - rise * 0.00045 / (1.0 + length(rise) * 0.0009));
    paint = mix(mix(mix(paint, paint * 0.16, w.b), vec3(0.965, 0.855, 0.644), w.g * 0.92), vec3(0.72, 0.45, 0.12), w.r);
    gloss = mix(gloss, 0.74, w.r); metal = w.r;
  } else if (kind == GILT) {
    float h = mix(0.5, noise(vOn * 210.0 + seed * 11.0), clamp(fine / 300.0 - 0.5, 0.0, 1.0));
    paint *= 0.90 + 0.18 * h;
    gloss *= 0.88 + 0.2 * h;
  } else if (kind == PICTURE) {
    paint = texture2D(uPainting, vec2(vOn.x, 1.0 - vOn.y), 0.5 * smoothstep(0.0006, 0.0011, dot_)).rgb;
  } else if (kind == PAPER) {
    // Paper sprinkled with gold: flecks of leaf of every size over a cream ground.
    float a = smoothstep(0.66, 0.72, noise(vOn * 330.0) * 0.62 + noise(vOn * 900.0) * 0.38), b = mix(0.06, smoothstep(0.80, 0.84, noise(vOn * 1500.0)), clamp(fine / 1500.0 - 0.5, 0.0, 1.0));
    float leaf = max(a, b * 0.8) * 0.9;
    paint = mix(paint * (0.92 + 0.12 * noise(vOn * 24.0)), vec3(0.70, 0.43, 0.10), leaf);
    // Barely a mirror, or the flecks would turn as pale as the paper wherever a lamp shows in them.
    metal = leaf * 0.2; gloss = 0.3;
  }
  if (kind == LAMP) {
    outgoingLight = vec3(2.3, 1.62, 0.95) * uLamp;
  } else if (kind == LENS) {
    outgoingLight = vec3(1.9, 1.82, 1.84) * uLamp;
  } else {
    float graze = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0), own = 1.0 - 0.55 * metal;
    float open = clamp(dot(light + lamp * 0.5, vec3(0.3333)) * 1.6, 0.0, 1.0);
    vec3 mirror = mix(vec3((0.04 + 0.7 * graze) * gloss * gloss), paint * (1.0 + graze), metal);
    // A slow band of brighter light travels over what is polished.
    float band = fract((vPlace.y * 0.55 - vPlace.z * 0.8) * 0.16 - uTime * 0.022);
    float swell = uShimmer * 0.85 * smoothstep(0.0, 0.10, band) * (1.0 - smoothstep(0.10, 0.24, band)), life = 1.0 + swell * max(metal, gloss * 0.8);
    vec3 shine = mirror * roomSeen(reflect(-v, n), min(1.0, mix(1.12, 1.0, metal) - gloss + turned)) * open * life, plain = paint * light * own + paint * lamp * (own + metal * 0.25);
    vec3 look = shoulder((plain + shine) * 1.3);
    polished = dot(shine, vec3(0.3333)) / max(dot(plain + shine, vec3(0.3333)), 1e-4);
    // Of what the picture shows, the polished share still follows the room as you pass, and the slow band of light.
    float now = dot(roomSeen(reflect(-v, uFront), 0.75), vec3(0.3333)) / max(uFar.w, 1e-3);
    look = mix(look, taken.rgb * (1.0 + taken.a * (mix(1.0, clamp(now, 0.4, 2.0), 0.6) * (1.0 + swell * 0.8) - 1.0)), far);
    outgoingLight = making ? look : look * uLamp * uDay;
  }
}
#include <opaque_fragment>
if (uTaken.w > 0.5) gl_FragColor.a = polished;`;

// What each corner is made of, by the numbers in blender/persia/kit.py.
const KINDS = { WOOD: 1, HAMMERED: 2, GLAZE: 3, GILT: 4, PICTURE: 5, LAMP: 6, PAPER: 7, LENS: 8 };
const NAMES = Object.entries(KINDS).map(([k, n]) => `#define ${k} ${n}.0\n`).join('');

// A picture of nothing until there is one, and the numbers that go with it.
const NONE = new THREE.DataTexture(new Uint8Array(4), 1, 1);
NONE.needsUpdate = true;
export const untaken = () => ({ uFlat: { value: NONE }, uEven: { value: NONE }, uEvened: { value: new THREE.Vector2(1e6, 2e6) }, uOnto: { value: new THREE.Matrix4() }, uTaken: { value: new THREE.Vector4() }, uFar: { value: new THREE.Vector4(1, 2, 0, 1) }, uFront: { value: new THREE.Vector3(0, 0, 1) } });

export function solid(U, name) {
  const m = new THREE.MeshBasicMaterial({ name: `wall_${name}`, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `uniform vec4 uOn;
attribute vec4 _paint, _lit;
attribute vec3 _made;
attribute vec2 _on, _bloom;
varying vec3 vPlace, vFacing, vMade;
centroid varying vec4 vPaint, vLit;
varying vec2 vOn, vBloom;
${sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vFacing = mat3(modelMatrix) * normal;
  vPaint = _paint; vLit = _lit; vMade = _made; vOn = _on * uOn.zw + uOn.xy; vBloom = _bloom * 3.0 - 1.0;`)}`;
    sh.fragmentShader = NAMES + HEAD + sh.fragmentShader.replace('#include <opaque_fragment>', SOLID);
  };
  m.customProgramCacheKey = () => 'wall_piece';
  return m;
}

// The light of the strip behind the sun on the wall round it; the wall's own light holds the rest (blender/lib/wallpieces.py).
// It adds to what is drawn already, so it is left as light: turned into the screen's values first, as on the low setting,
// it came out far too strong.
export function glow(U, map) {
  return new THREE.ShaderMaterial({
    name: 'wall_glow', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uMap: { value: map }, uLamp: U.uLamp },
    vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uLamp; varying vec2 vUv;
void main() {
  float g = texture2D(uMap, vec2(vUv.x, 1.0 - vUv.y)).r;
  gl_FragColor = vec4(g * g * vec3(1.37, 0.94, 0.53) * uLamp, 1.0);
}`,
  });
}

// Clear glass: the room mirrored faintly in it, more as you look along it.
export function pane(U) {
  const m = new THREE.ShaderMaterial({
    name: 'wall_glass', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uRoom: U.uRoom, uLamp: U.uLamp, uDay: U.uDay },
    vertexShader: 'varying vec3 vPlace, vFacing;\nvoid main() { vec4 w = modelMatrix * vec4(position, 1.0); vPlace = w.xyz; vFacing = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D uRoom; uniform vec3 uLamp, uDay; varying vec3 vPlace, vFacing;
void main() {
  vec3 n = normalize(vFacing), v = normalize(cameraPosition - vPlace), d = reflect(-v, n);
  vec3 r = textureLod(uRoom, vec2(0.5 + atan(d.x, -d.z) / 6.2831853, 0.5 - asin(clamp(d.y, -1.0, 1.0)) / 3.1415927), 1.6).rgb;
  float graze = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  gl_FragColor = vec4(min(r / (1.0 - min(r, 0.996)), 3.0) * (0.022 + 0.5 * graze) * uLamp * uDay, 1.0);
}`,
  });
  return m;
}
