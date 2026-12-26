import * as THREE from 'three';
import { b2t } from './engine.js';
import { makeKit } from './persia/kit.js';
import { SWITCH, SPOT, GLASS_Y, OWN_LIGHT, SCENE_RATE, roomLight, shelfLight, bulbLight, fillLight, keptLight, NEAR_LAMP, settle, dimsLamps, lightRole, label, said } from './pure/lamps.js';

// Scaled in linear light before the output conversion, so every quality setting dims alike.
const VERT_HEAD = 'varying vec3 vLampW;\n';
const VERT_TAIL = `#include <project_vertex>
  {
    vec4 lampW = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      lampW = instanceMatrix * lampW;
    #endif
    vLampW = (modelMatrix * lampW).xyz;
  }`;
// For a material that throws the room back (shine.js, grand.js): LAMPS, how much of the light is on where this dot is, and LAMP_KEPT, how
// much of that is from a lamp that stays on.
const FRAG_HEAD = 'uniform vec3 uLamp, uOwnLo, uOwnHi;\nvarying vec3 vLampW;\n#define LAMPS uLamp\n#define LAMP_KEPT vec3(0.0)\n';
// Inside the PC's case (uOwnLo to uOwnHi) most of the light is the PC's own, so the lamps take only the rest of it.
const tail = lamp => `vec3 lampOwn = step(uOwnLo, vLampW) * step(vLampW, uOwnHi);
  gl_FragColor.rgb *= mix(vec3(1.0), ${lamp}, step(-vLampW.z, ${GLASS_Y.toFixed(2)}) * (1.0 - ${OWN_LIGHT.toFixed(2)} * lampOwn.x * lampOwn.y * lampOwn.z));
#include <colorspace_fragment>`;
// What a lamp that stays on keeps lit, and where that is written: on a zone's own light map (`own`), or on the floor and the wall
// round the reading lamp by their place in the house (`round`; blender/lib/lamplight.py; the picture's rows run downwards). The loose
// pages on the piano's desk (`near`) take it from how near they lie to its lamp and how they face it.
const KEPT = 'min(vec3(1.0), uLamp + LAMP_KEPT)';
const keptIn = {
  own: `uniform float uKept;
uniform sampler2D uKeep;
vec3 lampKept() { return texture2D(uKeep, vMapUv).rgb; }
`,
  round: ({ floor: f, wall: w, wall_x: x }) => {
    const n = v => v.toFixed(4), wide = Math.max(f[2] - f[0], w[2] - w[0]), low = f[3] - f[1], tall = low + w[3] - w[1];
    return `uniform float uKept;
uniform sampler2D uKeep;
vec3 lampKept() {
  vec2 at = vec2(vLampW.x - ${n(f[0])}, -vLampW.z - ${n(f[1])}), wall = vec2(-vLampW.z - ${n(w[0])}, vLampW.y);
  bool onWall = abs(vLampW.x - ${n(x)}) < 0.02 && wall.x > 0.0 && wall.x < ${n(w[2] - w[0])} && wall.y < ${n(w[3] - w[1])};
  bool onFloor = abs(vLampW.y) < 0.02 && min(at.x, at.y) > 0.0 && at.x < ${n(f[2] - f[0])} && at.y < ${n(low)};
  if (uKept == 0.0 || !(onWall || onFloor)) return vec3(0.0);
  if (onWall) at = vec2(wall.x, wall.y + ${n(low)});
  return texture2D(uKeep, vec2(at.x / ${n(wide)}, 1.0 - at.y / ${n(tall)})).rgb;
}
`;
  },
  near: `uniform float uKept;
uniform vec3 uLampAt;
vec3 lampKept() {
  vec3 to = uLampAt - vLampW;
  float far = length(to), light = abs(dot(normalize(cross(dFdx(vLampW), dFdy(vLampW))), to)) / (far * far * far);
  return mix(vec3(0.42, 0.33, 0.25), vec3(1.0), light / (light + vec3(3.5, 5.6, 15.0)));
}
`,
};
const PLAIN_HOOK = THREE.Material.prototype.onBeforeCompile;

// Other pieces' glows (screens, LEDs, candles) are brighter than white, which tells them from what should dim.
function kindOf(m) {
  const tag = m.userData?.lamp;
  if (tag) return tag === 'glow' ? null : tag;
  if (!m.isMeshBasicMaterial || m.blending !== THREE.NormalBlending || m.depthTest === false) return null;
  return Math.max(m.color.r, m.color.g, m.color.b) > 1.3 ? null : 'room';
}

export function makeLights(scene, world, { sfx = null, skip = [], stays = null } = {}) {
  const U = { room: { value: new THREE.Vector3(1, 1, 1) }, shelf: { value: new THREE.Vector3(1, 1, 1) }, bulb: { value: new THREE.Vector3(1, 1, 1) } };
  const own = world.ownLight, ownLo = { value: own ? own.min.clone() : new THREE.Vector3(1e9, 1e9, 1e9) }, ownHi = { value: own ? own.max.clone() : new THREE.Vector3(-1e9, -1e9, -1e9) };
  // What stands by a lamp that stays on, and the shell, keep its light; every other thing only dims.
  const kept = { value: 0 }, keeps = new Map();
  const by = (zone, kind, code, map) => map && scene.getObjectByName(`${zone}_baked`)?.traverse(x => x.material && keeps.set(x.material, { kind, code, says: { uKeep: { value: map } } }));
  if (stays) {
    for (const [zone, map] of Object.entries(stays.own)) by(zone, 'own', keptIn.own, map);
    by('shell', 'round', keptIn.round(stays.at), stays.round);
    for (const m of stays.near?.of || []) keeps.set(m, { kind: 'near', code: keptIn.near, says: { uLampAt: { value: stays.near.at } } });
  }
  const seen = new WeakSet(), skipped = new Set(skip.filter(Boolean));
  const count = { room: 0, shelf: 0, bulb: 0 };
  function patch(m, u) {
    const own = m.onBeforeCompile === PLAIN_HOOK ? null : m.onBeforeCompile, key = m.customProgramCacheKey, keep = keeps.get(m);
    m.onBeforeCompile = (sh, r) => {
      own?.call(m, sh, r);
      sh.uniforms.uLamp = u;
      sh.uniforms.uOwnLo = ownLo;
      sh.uniforms.uOwnHi = ownHi;
      if (keep) Object.assign(sh.uniforms, { uKept: kept }, keep.says);
      sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <project_vertex>', VERT_TAIL);
      sh.fragmentShader = FRAG_HEAD + sh.fragmentShader.replace('#include <colorspace_fragment>', tail(keep ? KEPT : 'uLamp')).replace('void main() {', () => `${keep ? `${keep.code}#undef LAMPS\n#undef LAMP_KEPT\n#define LAMPS ${KEPT}\n#define LAMP_KEPT (uKept * lampKept())\n` : ''}void main() {`);
    };
    m.customProgramCacheKey = own ? () => `${key.call(m)}-lamp${keep ? `-kept-${keep.kind}` : ''}` : () => (keep ? `lamp-kept-${keep.kind}` : 'lamp');
    m.needsUpdate = true;
  }
  // Pieces added later (a holiday table) are adopted when they arrive; `root` limits it to one piece.
  function adopt(root = scene) {
    let n = 0;
    const walk = o => {
      if (skipped.has(o)) return;
      for (const m of o.material ? [].concat(o.material) : []) {
        if (seen.has(m)) continue;
        seen.add(m);
        const kind = kindOf(m);
        // A material with a shader change of its own is left alone, unless it asks for the lamps on top (lampOver).
        if (!kind || (m.onBeforeCompile !== PLAIN_HOOK && !m.userData.lampOver)) continue;
        patch(m, U[kind]);
        count[kind]++; n++;
      }
      for (const c of o.children) walk(c);
    };
    walk(root);
    return n;
  }

  // The amber light shows where the switch is in the dark.
  const group = new THREE.Group();
  group.name = 'light_switch';
  group.position.copy(b2t(SWITCH.x, SWITCH.y, SWITCH.z));
  group.rotation.y = Math.PI;
  const plate = makeKit({ ambient: 0.6, sky: 0.25, key: 0.2 });
  plate.box(SWITCH.w, SWITCH.h, 0.008, '#25282e', { at: [0, 0, 0.004] });
  plate.box(SWITCH.w - 0.006, SWITCH.h - 0.006, 0.003, '#2e3239', { at: [0, 0, 0.0095] });
  for (const y of [0.052, -0.052]) {
    plate.cyl(0.0032, 0.0032, 0.002, '#62666d', { at: [0, y, 0.0115], rot: [Math.PI / 2, 0, 0], seg: 10 });
    plate.box(0.0046, 0.0008, 0.0006, '#2c2f34', { at: [0, y, 0.0126], rot: [0, 0, 0.6] });
  }
  const rocker = new THREE.Group();
  rocker.position.z = 0.011;
  const rk = makeKit({ ambient: 0.62, sky: 0.3, key: 0.22 });
  rk.box(0.04, 0.07, 0.01, '#3a3f48', { at: [0, 0, 0.005] });
  rk.box(0.036, 0.004, 0.0015, '#4a505a', { at: [0, 0.031, 0.0105] });
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
  rocker.add(rk.mesh(mat));
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.0035, 0.002), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  led.material.userData.lamp = 'glow';
  led.position.set(0, -0.0455, 0.012);
  group.add(plate.mesh(mat), rocker, led);
  scene.add(group);

  const lit = (world.lights || []).map(([light, l]) => ({ light, base: light.intensity, role: lightRole(l), from: light.position.clone() })).filter(x => x.role);
  // The library's light on people goes over to the reading lamp as the others go out.
  const near = stays && b2t(...stays.at.near), reader = near && lit.filter(x => x.role === 'lamp').sort((a, b) => a.from.distanceTo(near) - b.from.distanceTo(near))[0];
  const at = SPOT.at, spot = { ...SPOT, at: [...at], label: label(true), x: at[0], y: at[2], z: -at[1] };
  const where = group.position.clone();
  let on = true, k = 1, tip = -0.13, dayK = -1, outK = 0, movie = 0;
  const showLed = () => (on ? led.material.color.setRGB(0.16, 0.11, 0.06) : led.material.color.setRGB(2.4, 1.25, 0.32));
  showLed();
  rocker.rotation.x = tip;

  function set(v) {
    v = !!v;
    if (v === on) return false;
    on = v;
    spot.label = label(on);
    tip = on ? -0.13 : 0.13;
    showLed();
    sfx?.lightSwitch?.(on, where);
    return true;
  }
  return {
    group, spots: [spot], uniforms: U, count, adopt, set,
    get on() { return on; },
    get k() { return k; },
    get movie() { return movie; },
    get kept() { return kept.value; },
    poke(id) {
      if (id !== SPOT.id) return null;
      set(!on);
      return said(on);
    },
    hit(ray, blockers) {
      const h = ray.intersectObject(group, true)[0];
      if (!h) return null;
      return !blockers || !(ray.intersectObjects(blockers, true)[0]?.distance < h.distance - 0.05) ? spot : null;
    },
    tick(dt, day, player) {
      if (rocker.rotation.x !== tip) { const r = rocker.rotation.x + (tip - rocker.rotation.x) * Math.min(1, dt * 30); rocker.rotation.x = Math.abs(tip - r) < 1e-4 ? tip : r; }
      const was = k, movieWas = movie, outWas = outK, out = player && -player.z >= GLASS_Y ? 1 : 0;
      k = settle(k, on, dt);
      movie = settle(movie, dimsLamps(world.sceneName), dt, SCENE_RATE);
      outK = Math.abs(out - outK) < 0.01 ? out : outK + (out - outK) * Math.min(1, dt * 3);
      // Fully on, nothing is touched, so the house is exactly as it always was.
      if (k === 1 && was === 1 && movie === 0 && movieWas === 0) return;
      if (k === was && movie === movieWas && outK === outWas && Math.abs(day - dayK) <= 0.005) return;
      dayK = day;
      const r = roomLight(day, k, movie), b = bulbLight(day, k, movie), f = fillLight(day, k, movie);
      U.room.value.set(r[0], r[1], r[2]);
      U.shelf.value.fromArray(shelfLight(day, k, movie));
      U.bulb.value.setScalar(b);
      kept.value = keptLight(k, movie);
      if (reader) reader.light.position.lerpVectors(reader.from, near, kept.value * (1 - outK));
      for (const x of lit) { const lv = x.role === 'fill' ? f : x === reader ? Math.max(b, NEAR_LAMP) : b; x.light.intensity = outK === 1 ? x.base : x.base * (lv + (1 - lv) * outK); }
    },
  };
}
