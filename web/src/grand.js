// The grand piano: its baked light with a shine laid over it from a picture of the room round it, its 88 keys, all in one drawing,
// each turned by the graphics card about its own end, its strings, each a soft line that is never thinner than a dot, and the
// bench, which I pull in to sit. The plant behind it and the stand under the fish tank are drawn by the same shader.
import * as THREE from 'three';
import { b2t } from './engine.js';
import { SHINE, WOOD, strings, hinge } from './pure/grand.js';
import { DOT, EDGE, EDGE_AT, EDGE_OUT, INTO, grainCode, laidOut, measurer, roomCode, skyAt, softened } from './shine.js';

const PARTS = 101;
// The walls of the room its picture is laid on.
const LOW = [0, -0.45, -15], HIGH = [22, 6.5, 0];
// The lamp's tube under its shade, a line of light in what shines near it, softer the duller the thing is.
const TUBE = `uniform vec3 uTube;
vec3 tubeAt(vec3 from, vec3 way, float blur) {
  vec3 to = uTube - from;
  to.x += clamp((dot(to, way) * way.x - to.x) / max(0.02, 1.0 - way.x * way.x), -0.175, 0.175);
  float far = length(to), wide = 0.0085 / far, soft = 0.06 + 0.07 * blur, lobe = soft * soft + wide * wide;
  to /= far;
  return vec3(8.5, 6.4, 3.8) * smoothstep(0.45, 0.75, to.y) * exp(2.0 * (dot(to, way) - 1.0) / lobe) * min(1.0, wide / sqrt(lobe));
}
`;

// `soft`: the strips that end each face softly in place of the faces themselves.
function lacquered(map, U, meta, soft = false) {
  const m = new THREE.MeshBasicMaterial({ name: soft ? 'M_GrandEdges' : 'M_Grand', map, fog: true, ...(soft && { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }) });
  m.map.anisotropy = 8;
  m.userData.lamp = 'room'; m.userData.lampOver = true;
  const { at: [, gy, gz] } = meta.grand, axle = hinge(meta.grand);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = `${DOT}${soft ? `${EDGE}attribute vec4 nA, nB, tA, tB;` : 'attribute vec4 aFinish;'} uniform float uKeys[${PARTS}]; uniform vec3 uBack[${SHINE.length}]; uniform vec4 uHow[${SHINE.length}];
varying vec3 vWay, vAt, vBack, vGrain; varying vec4 vHow;
vec3 turned(vec3 p, vec3 mid, float a) { float c = cos(a), s = sin(a); p -= mid; return mid + vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
` + sh.vertexShader.replace('#include <uv_vertex>', soft ? 'vMapUv = mix(uvs.xy, uvs.zw, position.x);' : '#include <uv_vertex>').replace('#include <project_vertex>', soft ? EDGE_OUT : '#include <project_vertex>').replace('#include <begin_vertex>', `${soft ? `${EDGE_AT}\n  vec4 aFinish = position.x < 0.5 ? tA : tB; vec3 facing = mix(nA.xyz, nB.xyz, position.x);` : '#include <begin_vertex>\n  vec3 facing = normal;'}
  vec3 lies = transformed;
  int part = int(aFinish.y + 0.5), kind = int(aFinish.x + 0.5);
  if (part > 0 && part < 89 && uKeys[part] > 0.0) {
    float by = uKeys[part] * ${axle.drop.toFixed(6)}; vec3 mid = vec3(0.0, ${axle.y.toFixed(5)}, ${axle.z.toFixed(5)});
    transformed = turned(transformed, mid, by); facing = turned(facing, vec3(0.0), by);${soft ? `
    one = turned(one, mid, by); two = turned(two, mid, by); faceA = turned(faceA, vec3(0.0), by); faceB = turned(faceB, vec3(0.0), by);` : ''}
  }
  float run = (aFinish.z + 256.0 * aFinish.w) / 8192.0;
  vGrain = kind == 2 ? vec3(${(0.6 - gy).toFixed(4)} - lies.z, run, 1.0) : kind == 8 ? vec3(run, lies.y - ${gz.toFixed(4)}, 1.0) : kind == 11 ? vec3(lies.y, run, 1.0) : kind == 12 ? vec3(lies.x, run, 1.0) : vec3(0.0);
  vAt = (modelMatrix * vec4(transformed, 1.0)).xyz; vBack = uBack[kind]; vHow = uHow[kind];
  int mark = kind == 2 || kind == 8 || kind > 10 ? 0 : int(aFinish.z + 0.5) + 256 * int(aFinish.w + 0.5);
  if (mark > 0 && uCalm > 0.5) {${INTO}
    if ((mark & 4) > 0) { vBack = mix(vBack, uBack[1], gone); vHow.xw = mix(vHow.xw, uHow[1].xw, gone); vHow.y *= 1.0 - gone; }
  }${soft ? `
  // The plant from so far that its strands and stalks are smaller than a dot: a strip would lie over all its neighbours.
  if (kind > 9) ends = 0.01;` : ''}
  vWay = facing;`);
    sh.fragmentShader = `${DOT}varying vec3 vWay, vAt, vBack; varying vec4 vHow;${soft ? ' varying float vSoft;' : ''}\n${roomCode(1)}${grainCode(WOOD)}${TUBE}` + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  {
    vec3 n = normalize(vWay), eye = normalize(cameraPosition - vAt);
    float on = dot(n, eye); if (on < 0.0) { n = -n; on = -on; }
    // A ledge seen along itself is a bright line finer than a dot from a few steps off: where nothing smooths it, it dims.
    if (uCalm > 0.5) on = max(on, 0.4 * smoothstep(0.002, 0.005, uDot * distance(cameraPosition, vAt)));
    // Where little light reaches it, it has little to throw back either.
    float open = clamp(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / (vHow.z * 0.55), 0.12, 1.0);
    vec3 way = reflect(-eye, n);
    diffuseColor.rgb = grained(diffuseColor.rgb) * vHow.y;
    // The room in it goes dark with the room. What its own lamp lights does not (lightswitch.js), nor its tube where that shines.
    vec3 back = mix(vBack, max(vBack, vec3(1.0 - vHow.x * 0.14)), pow(1.0 - on, 5.0)), dim = max(uLamp, vec3(0.05)), tube = vec3(0.0);
    float own = LAMP_KEPT.r; if (own > 0.02) tube = tubeAt(vAt, way, vHow.x) * smoothstep(0.02, 0.3, own);
    if (vHow.x < 8.5) diffuseColor.rgb += (roomAt(vAt, way, vHow.x, 0.0, vHow.w, dim) * open * dim + tube) * back / max(LAMPS, vec3(0.05));
    ${soft ? 'diffuseColor.a = vSoft;' : ''}
  }`);
  };
  m.customProgramCacheKey = () => (soft ? 'grand-soft' : 'grand');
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
const LINE_FRAG = `varying float vOff, vHalf, vDot, vOf; varying vec3 vAt, vSide; uniform vec3 uLamp, uTube; uniform float uKept;
${roomCode(1)}
#include <fog_pars_fragment>
void main() {
  float half_ = vDot * 0.5, cover = clamp((min(vHalf, vOff + half_) - max(-vHalf, vOff - half_)) / vDot, 0.0, 1.0);
  if (cover < 0.004) discard;
  vec3 eye = normalize(cameraPosition - vAt); float v = clamp(vOff / vHalf, -0.95, 0.95) * clamp(vHalf / vDot, 0.0, 1.0);
  vec3 n = normalize(vSide * v + eye * sqrt(1.0 - v * v)), of = mix(vec3(0.62, 0.64, 0.68), vec3(0.72, 0.36, 0.17), vOf);
  gl_FragColor = vec4(of * (0.10 + roomAt(vAt, reflect(-eye, n), 5.0, 0.0, 0.0, max(uLamp, vec3(0.05)))), cover);
  #include <tonemapping_fragment>
  // Its own lamp stays on over them, less and less of it the farther they are.
  vec3 to = uTube - vAt; float near = max(to.y, 0.0) / pow(length(to), 3.0);
  gl_FragColor.rgb *= min(vec3(1.0), uLamp + uKept * vec3(0.62, 0.44, 0.27) * near / (near + 0.8));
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
  mesh.name = 'grand_strings'; mesh.renderOrder = 1; mesh.matrixAutoUpdate = false;
  return mesh;
}

// `pictures`: the room and its windows as seen from the piano, the walnut's grain, and the grain of the tank stand's walnut. For the
// strings, which the light switch does not reach, `lamps`: its level for the room, and `kept`: how much of the piano's own lamp (`tube`)
// shows over that. `plain`: 0 where the quality smooths the picture's edges, 1 where it does not, 2 where it can pay for the soft strips.
// The leaves keep theirs on every quality but the lowest.
export function makeGrand({ scene, meta, pictures, lamps, kept, tube, day = () => 0, plain = () => 0 }) {
  const [px, py, z] = meta.grand.at, keys = new Float32Array(PARTS), sky = new THREE.Vector3();
  const [room, glass, wood, planks] = laidOut(pictures, WOOD.mean);
  const U = { uRoom: { value: room }, uGlass: { value: glass }, uWood: { value: wood }, uFrom: { value: b2t(px, py, z + 1.1) }, uLow: { value: new THREE.Vector3(...LOW) }, uHigh: { value: new THREE.Vector3(...HIGH) }, uSky: { value: sky }, uKeys: { value: keys }, uTube: { value: new THREE.Box3().setFromObject(tube).getCenter(new THREE.Vector3()) }, uDot: { value: 0.001 }, uPix: { value: new THREE.Vector2(1, 1) }, uCalm: { value: 0 },
    uBack: { value: SHINE.map(s => new THREE.Vector3(...s.back)) }, uHow: { value: SHINE.map(s => new THREE.Vector4(s.blur, s.keep, s.own, s.deep || 0)) } };
  const body = scene.getObjectByName('grand_baked'), bench = scene.getObjectByName('grand_bench_baked'), mat = lacquered(body.material.map, U, meta);
  // What only shines the same way: no lamp of its own to keep, no keys.
  const UO = { ...U, uWood: { value: planks }, uKeys: { value: new Float32Array(PARTS) } }, [plant, stand] = ['monstera_baked', 'tankstand_baked'].map(n => scene.getObjectByName(n));
  // Each keeps its baked colour, which the daylight lifts with the rest of the house.
  mat.color = body.material.color;
  for (const o of [body, bench, plant, stand]) { const g = o.geometry, was = o.material; g.setAttribute('aFinish', g.attributes.uv1); g.deleteAttribute('uv1'); o.material = mat; if (o === plant || o === stand) { o.material = lacquered(was.map, UO, meta); o.material.color = was.color; } }
  const wires = lines(strings(meta.grand.strings), meta.grand.at, { ...U, uLamp: lamps, uKept: kept });
  scene.add(wires);
  const softMat = lacquered(mat.map, U, meta, true), edges = [body, bench].map(o => softened(o, softMat)), leafMat = lacquered(plant.material.map, UO, meta, true), leafEdges = softened(plant, leafMat);
  softMat.color = mat.color; leafMat.color = plant.material.color;
  const measure = measurer(U);
  for (const o of [body, bench, plant, stand, wires, leafEdges, ...edges]) o.onBeforeRender = measure;
  let dayK = -1, pulled = 0;
  return {
    body, bench, wires, keys,
    // How far key `m` is down, 0 to 1.
    press(m, k) { keys[m - 20] = k; },
    // How far the bench is pulled in, 0 to 1.
    get pulled() { return pulled; },
    set pulled(k) { if (k === pulled) return; pulled = k; bench.position.z = -meta.grand.bench * k; bench.updateMatrix(); bench.updateMatrixWorld(true); },
    tick() { const p = plain(); U.uCalm.value = Math.min(p, 1); for (const o of edges) o.visible = p === 2; leafEdges.visible = p !== 1; const d = day(); if (Math.abs(d - dayK) < 0.004) return; dayK = d; skyAt(sky, d); },
  };
}
