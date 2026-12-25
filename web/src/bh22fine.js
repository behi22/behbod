import { tall, measure, PIXEL } from './pixels.js';

// BH-22's slots, vents, knurls, bolts and treads from afar. blender/build_bh22.py marks every corner of them in the alpha of
// its colour (packed() there): the way the bare face under it looks, how light that face is, and how big the detail is. A
// detail finer than two of the picture's dots starts to go into that face and at one dot it is gone: drawn any finer it
// blinks as he moves.
const FULL = '2.0', GONE = '1.0', SIZE = 'dot(vec4(0.003, 0.0036, 0.005, 0.008), vec4(equal(uvec4(mark >> 14), uvec4(0, 1, 2, 3))))';
const HEAD = `uniform float uTall;
varying float vGone;
vec3 faceWay(uint k, vec3 own) {
  if (k == 961u) return own;
  vec3 n = vec3(float(k / 31u), float(k % 31u), 0.0) / 15.0 - 1.0;
  n.z = 1.0 - abs(n.x) - abs(n.y);
  if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0);
  return normalize(n);
}
`;

// `into`: the light of the face a piece lies on, where that is not the piece's own (its chrome screws, on the shell).
export function fine(m, into = null) {
  m.onBeforeRender = measure;
  m.userData.lampOver = true;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTall: tall }, into && { uInto: { value: into } });
    sh.vertexShader = HEAD + sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
  uint mark = uint(color.a * 65535.0 + 0.5);
  vColor.a = 1.0;
  vGone = 0.0;
  if (mark != 65535u) {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    uint light = (mark >> 10) & 15u;
    vGone = 1.0 - smoothstep(${GONE}, ${FULL}, ${SIZE} / (${PIXEL}));
    vColor.rgb = mix(vColor.rgb, vec3(light == 15u ? 3.0 : float(light) / 14.0), vGone);
  }`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  objectNormal = mix(objectNormal, faceWay(mark & 1023u, objectNormal), vGone);`);
    if (into) sh.fragmentShader = `uniform sampler2D uInto;\nvarying float vGone;\n${sh.fragmentShader.replace('vec4 matcapColor = texture2D( matcap, uv );', 'vec4 matcapColor = mix(texture2D(matcap, uv), texture2D(uInto, uv), vGone);')}`;
  };
  m.customProgramCacheKey = () => (into ? 'fine-into' : 'fine');
  return m;
}
