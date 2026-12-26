// The grand piano: its baked light with a shine laid over it from a picture of the room round it, its 88 keys, all in one drawing,
// each turned by the graphics card about its own end, its strings, each a soft line that is never thinner than a dot, and the
// bench, which I pull in to sit.
import * as THREE from 'three';
import { b2t } from './engine.js';
import { SHINE, strings } from './pure/grand.js';

const PARTS = 101, WIDE = 1024;
// The room the shine is a picture of: its walls, and where the picture was taken from (blender/lib/roompic.py).
const LOOK = `uniform sampler2D uRoom, uGlass; uniform vec3 uFrom, uSky;
vec3 roomAt(vec3 from, vec3 way, float blur) {
  vec3 far = mix(vec3(0.0, -0.45, -15.0), vec3(22.0, 6.5, 0.0), step(0.0, way)), t = (far - from) / (way + (step(0.0, way) * 2.0 - 1.0) * 1e-5);
  vec3 d = normalize(from + way * max(0.0, min(t.x, min(t.y, t.z))) - uFrom);
  float turn = max(length(dFdx(way)), length(dFdy(way))), lod = max(blur, log2(max(turn, 1e-6) * ${(WIDE / 2 / Math.PI).toFixed(2)}));
  vec2 at = vec2(0.5 + atan(d.x, -d.z) / 6.2831853, 0.5 + asin(clamp(d.y, -1.0, 1.0)) / 3.14159265);
  vec3 c = textureLod(uRoom, at, lod).rgb;
  return c / max(vec3(0.02), 1.0 - c) + uSky * textureLod(uGlass, at, max(0.0, lod - 1.0)).r;
}
`;
const NIGHT = [0.016, 0.022, 0.05], DAY = [0.62, 0.78, 1.05];

function lacquered(map, U, meta) {
  const m = new THREE.MeshBasicMaterial({ name: 'M_Grand', map, fog: true });
  m.map.anisotropy = 8;
  m.userData.lamp = 'room'; m.userData.lampOver = true;
  const { axle: [ay, az], dip, at: [, gy, gz] } = meta.grand, drop = Math.atan(dip / (ay + 1.04));
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `attribute vec4 aFinish; uniform float uKeys[${PARTS}]; uniform vec3 uBack[${SHINE.length}], uHow[${SHINE.length}];
varying vec3 vWay, vAt, vBack, vHow;
` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vec3 facing = normal;
  int part = int(aFinish.y + 0.5), kind = int(aFinish.x + 0.5);
  if (part > 0 && part < 89 && uKeys[part] > 0.0) {
    float a = uKeys[part] * ${drop.toFixed(6)}, c = cos(a), s = sin(a), y = transformed.y - ${(gz + az).toFixed(5)}, z = transformed.z - ${(-(gy + ay)).toFixed(5)};
    transformed.y = ${(gz + az).toFixed(5)} + y * c - z * s; transformed.z = ${(-(gy + ay)).toFixed(5)} + y * s + z * c;
    facing.yz = vec2(facing.y * c - facing.z * s, facing.y * s + facing.z * c);
  }
  vWay = facing; vAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vBack = uBack[kind]; vHow = uHow[kind];`);
    sh.fragmentShader = `varying vec3 vWay, vAt, vBack, vHow;\n${LOOK}` + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  {
    vec3 n = normalize(vWay), eye = normalize(cameraPosition - vAt);
    float on = dot(n, eye); if (on < 0.0) { n = -n; on = -on; }
    // Where little light reaches it, it has little to throw back either.
    float open = clamp(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / (vHow.z * 0.55), 0.12, 1.0);
    vec3 way = reflect(-eye, n);
    diffuseColor.rgb = diffuseColor.rgb * vHow.y;
    if (vHow.x < 8.5) diffuseColor.rgb += roomAt(vAt, way, vHow.x) * mix(vBack, max(vBack, vec3(1.0 - vHow.x * 0.14)), pow(1.0 - on, 5.0)) * open;
  }`);
  };
  m.customProgramCacheKey = () => 'grand';
  return m;
}

// Each string and pin is a strip turned to the eye, a dot wider than it is: what each dot of the picture gets of it is the part of the
// dot it covers, so it neither breaks up nor crawls from afar.
const LINE_VERT = `attribute vec4 a, b; uniform float uDot; varying float vOff, vHalf, vDot, vOf; varying vec3 vAt, vSide;
#include <fog_pars_vertex>
void main() {
  vec3 p = mix(a.xyz, b.xyz, position.x), run = normalize(b.xyz - a.xyz);
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  vDot = uDot * max(-mvPosition.z, 0.05); vHalf = a.w; vOff = position.y * (vHalf + vDot); vOf = b.w;
  vSide = normalize(cross(run, cameraPosition - p)); vAt = p + vSide * vOff;
  mvPosition = viewMatrix * vec4(vAt, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const LINE_FRAG = `varying float vOff, vHalf, vDot, vOf; varying vec3 vAt, vSide; uniform vec3 uLamp;
${LOOK}
#include <fog_pars_fragment>
void main() {
  float half_ = vDot * 0.5, cover = clamp((min(vHalf, vOff + half_) - max(-vHalf, vOff - half_)) / vDot, 0.0, 1.0);
  if (cover < 0.004) discard;
  vec3 eye = normalize(cameraPosition - vAt); float v = clamp(vOff / vHalf, -0.95, 0.95) * clamp(vHalf / vDot, 0.0, 1.0);
  vec3 n = normalize(vSide * v + eye * sqrt(1.0 - v * v)), of = mix(vec3(0.62, 0.64, 0.68), vec3(0.72, 0.36, 0.17), vOf);
  gl_FragColor = vec4(of * (0.10 + roomAt(vAt, reflect(-eye, n), 5.0)), cover);
  #include <tonemapping_fragment>
  gl_FragColor.rgb *= uLamp;
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
function lines(rows, at, U) {
  const g = new THREE.InstancedBufferGeometry(), n = rows.length / 8, a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const [ax, ay, az, bx, by, bz, r, of] = rows.subarray(i * 8, i * 8 + 8);
    a.set([at[0] + ax, at[2] + az, -(at[1] + ay), r], i * 4); b.set([at[0] + bx, at[2] + bz, -(at[1] + by), of], i * 4);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n;
  g.boundingSphere = new THREE.Sphere(b2t(at[0], at[1] + 0.1, at[2] + 0.86), 1.1);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'M_GrandStrings', uniforms: { ...U, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog) }, vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: true }));
  const size = new THREE.Vector2();
  mesh.name = 'grand_strings'; mesh.renderOrder = 1; mesh.matrixAutoUpdate = false;
  mesh.onBeforeRender = (r, s, camera) => { U.uDot.value = 2 / (camera.projectionMatrix.elements[5] * (r.getRenderTarget()?.height || r.getDrawingBufferSize(size).y)); };
  return mesh;
}

// `pictures`: the room and its windows as seen from the piano. `lamps`: the light switch's level for the room.
export function makeGrand({ scene, meta, pictures: [room, glass], lamps, day = () => 0 }) {
  const [px, py, z] = meta.grand.at, keys = new Float32Array(PARTS), sky = new THREE.Vector3();
  for (const t of [room, glass]) { t.wrapS = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; }
  room.colorSpace = THREE.SRGBColorSpace; glass.colorSpace = THREE.NoColorSpace;
  const U = { uRoom: { value: room }, uGlass: { value: glass }, uFrom: { value: b2t(px, py, z + 1.1) }, uSky: { value: sky }, uKeys: { value: keys }, uLamp: lamps, uDot: { value: 0.001 },
    uBack: { value: SHINE.map(s => new THREE.Vector3(...s.back)) }, uHow: { value: SHINE.map(s => new THREE.Vector3(s.blur, s.keep, s.own)) } };
  const body = scene.getObjectByName('grand_baked'), bench = scene.getObjectByName('grand_bench_baked'), mat = lacquered(body.material.map, U, meta);
  for (const o of [body, bench]) { const g = o.geometry; g.setAttribute('aFinish', g.attributes.uv1); g.deleteAttribute('uv1'); o.material = mat; }
  const wires = lines(strings(meta.grand.strings), meta.grand.at, U);
  scene.add(wires);
  let dayK = -1, pulled = 0;
  return {
    body, bench, wires, keys,
    // How far key `m` is down, 0 to 1.
    press(m, k) { keys[m - 20] = k; },
    // How far the bench is pulled in, 0 to 1.
    get pulled() { return pulled; },
    set pulled(k) { if (k === pulled) return; pulled = k; bench.position.z = -meta.grand.bench * k; bench.updateMatrix(); bench.updateMatrixWorld(true); },
    tick() { const d = day(); if (Math.abs(d - dayK) < 0.004) return; dayK = d; sky.fromArray(NIGHT.map((v, i) => v + (DAY[i] - v) * d)); },
  };
}
