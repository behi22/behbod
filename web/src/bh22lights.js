import * as THREE from 'three';
import { tall, measure, PIXEL } from './pixels.js';

// BH-22's lights. Its eyes are 3 x 5 small square lights each, drawn on one plate (blender/build_bh22.py): the lights sit
// a little behind a dark grid, so they move against it as you pass. Where they get finer than the picture can show they
// melt into one bright block, where loose lights broke into ragged shapes that changed as it bobbed.
const PITCH = 0.0058, LIT = 0.86, DEEP = 0.0013, GRID = 0.07;
// The plate's back lies on its front, so it has no sides to be seen.
const DOTS_VERT = `transformed.z = abs(transformed.z);
#include <project_vertex>
  vDot = position.xy / ${PITCH};
  {
    vec3 eye = normalize(-mvPosition.xyz), ahead = normalize(modelViewMatrix[2].xyz);
    vLean = vec2(dot(eye, normalize(modelViewMatrix[0].xyz)), dot(eye, normalize(modelViewMatrix[1].xyz))) / max(dot(eye, ahead), 0.2) * ${(DEEP / PITCH).toFixed(3)};
  }`;
// share: how much of a pixel (size w, in lights) at x falls on lights and not between them. They sit on whole numbers.
const DOTS_HEAD = `varying vec2 vDot, vLean;
float share(float x, float w) {
  vec2 e = vec2(x - 0.5 * w, x + 0.5 * w) + 0.5, k = floor(e), r = k * ${LIT} + clamp(e - k - ${((1 - LIT) / 2).toFixed(2)}, 0.0, ${LIT});
  return (r.y - r.x) / w;
}
`;
const DOTS_FRAG = `#include <color_fragment>
  {
    vec2 w = max(fwidth(vDot), 1e-4), under = vDot - vLean, off = under - floor(under + 0.5);
    float open = share(vDot.x, w.x) * share(vDot.y, w.y), light = share(under.x, w.x) * share(under.y, w.y);
    float near = open * light * (1.0 - 1.1 * dot(off, off)), k = near * near;
    // What is brighter than the screen can be only makes it glow, from the middle of each light.
    vec3 shown = min(diffuseColor.rgb, 1.0), over = diffuseColor.rgb - shown;
    diffuseColor.rgb = mix(shown * max(${GRID}, k) + over * k * k, diffuseColor.rgb, smoothstep(0.35, 0.6, max(w.x, w.y)));
  }`;

// The eyes' material: the colour is eyeMat's own, so whatever recolours or dims the eyes does it to them too.
export function dots(eyeMat) {
  const m = eyeMat.clone();
  m.color = eyeMat.color;
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec2 vDot, vLean;\n' + sh.vertexShader.replace('#include <project_vertex>', DOTS_VERT);
    sh.fragmentShader = DOTS_HEAD + sh.fragmentShader.replace('#include <color_fragment>', DOTS_FRAG);
  };
  m.customProgramCacheKey = () => 'dots';
  return m;
}

// The thin lights (the lines round its face and its waist, the x and the arcs in its eyes): never thinner than
// 1.3 pixels, or they break into dashes. `_grow` is half the light's width at each corner, away from its middle.
const LEAST = 0.65;
const THIN_VERT = `#include <project_vertex>
  {
    vec3 out_ = (modelViewMatrix * vec4(_grow, 0.0)).xyz, eye = normalize(mvPosition.xyz);
    float half_ = length(out_);
    if (half_ > 0.0) {
      out_ /= half_;
      float more = max(0.0, ${LEAST} * ${PIXEL} / max(length(out_ - eye * dot(out_, eye)), 0.3) - half_);
      // Widened, it comes a little nearer, over the edge of the shell it is let into.
      mvPosition.xyz += out_ * more - eye * min(more, 0.003);
      gl_Position = projectionMatrix * mvPosition;
    }
  }`;
export function neverThin(m) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uTall = tall;
    sh.vertexShader = 'attribute vec3 _grow;\nuniform float uTall;\n' + sh.vertexShader.replace('#include <project_vertex>', THIN_VERT);
  };
  m.customProgramCacheKey = () => 'thin';
  return m;
}
export const watchThin = group => group.traverse(o => { if (o.isMesh) o.onBeforeRender = measure; });

// A flat shape's own _grow: out along its outline, `half` metres.
export function growOutline(geometry, half) {
  const p = geometry.attributes.position, n = p.count, grow = new Float32Array(n * 3), a = new THREE.Vector2(), b = new THREE.Vector2(), at = i => [p.getX((i + n) % n), p.getY((i + n) % n)];
  // Which way round its corners run.
  let round = 0;
  for (let i = 0; i < n; i++) round += at(i)[0] * at(i + 1)[1] - at(i + 1)[0] * at(i)[1];
  for (let i = 0; i < n; i++) {
    const [x, y] = at(i), [px, py] = at(i - 1), [nx, ny] = at(i + 1);
    a.set(y - py, px - x).normalize().add(b.set(ny - y, x - nx).normalize()).setLength(half * Math.sign(round)).toArray(grow, i * 3);
  }
  geometry.setAttribute('_grow', new THREE.BufferAttribute(grow, 3));
  return geometry;
}

// A small flat light's own _grow, for one built without: up and down from its middle, and half as much outwards.
export function growSmall(geometry) {
  geometry.computeBoundingBox();
  const p = geometry.attributes.position, box = geometry.boundingBox, mid = box.getCenter(new THREE.Vector3()), half = (box.max.y - box.min.y) / 2, grow = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(mid);
    const up = Math.sign(v.y) * half * 0.87;
    v.setY(0).setLength(half / 2).setY(up).toArray(grow, i * 3);
  }
  geometry.setAttribute('_grow', new THREE.BufferAttribute(grow, 3));
}
