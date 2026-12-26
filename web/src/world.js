import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { b2t } from './engine.js';
import { onSwitch } from './pure/lamps.js';
import { BANDS, settle, follow, kicked, fade, pulse, lively, goalStart, goalView, unseen } from './pure/leds.js';
import { stripViz } from './stripviz.js';
import { makeLightLines } from './lightlines.js';
import { fanSpin, pressDepth, FAN_FROM_DEPLOY } from './pure/desk.js';
import { penOf } from './pure/pen.js';
import { hiddenBy } from './pure/mirror.js';
import { makeSecretDoor } from './secretdoor.js';

const EMISSIVE = { E_purple: [0.55, 0.15, 1.0, 3.2], E_teal: [0.1, 0.9, 0.8, 3.0], E_warm: [1.0, 0.62, 0.3, 2.6], E_onair: [1.0, 0.1, 0.07, 3.0],
  E_led_green: [0.25, 1.0, 0.45, 3.5], E_led_blue: [0.25, 0.55, 1.0, 3.5], E_aria_eye: [0.25, 1.0, 0.85, 3.2], E_warm_soft: [1.0, 0.75, 0.45, 2.4], E_bias: [0.35, 0.45, 1.0, 2.6],
  E_fire: [1.0, 0.45, 0.12, 3.4], E_holo: [0.25, 0.75, 1.0, 2.6], E_aqua: [0.15, 0.55, 0.8, 1.6], E_sky: [0.12, 0.17, 0.32, 1.6], E_screen: [0.55, 0.7, 1.0, 1.0],
  // The PC's coolant: tinted liquid in clear tubes, a soft glow under the fans' and RAM's brighter lights.
  E_coolant: [0.1, 0.9, 0.8, 0.75] };
// The library's shelves have lamps of their own, which stay on low when the room's go off (pure/lamps.js).
const SHELVES = /^(library|library_pieces|secret_door)_(baked|grain)$/;
const DIM = new Set(['paper', 'oak', 'white', 'felt', 'kit_white']);
const isScreen = n => n.startsWith('screen_') || n === 'backdrop' || n === 'postit' || n === 'onair' || n === 'desk_mat' || n === 'neon';
const screenKey = n => (n === 'desk_mat' ? 'mat' : n.replace('screen_', '').replace(/_b$/, ''));

// The mirror's plain glass, for when it is not live: a tint over what is behind it, the lamps' glint and the haze. The
// model's own glass sees through itself (`transmission`), and for one such pane three draws the whole house again.
function paneMaterial(tint) {
  const m = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.02, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ConstantColorFactor });
  const middle = new THREE.Vector3();
  m.onBeforeRender = (renderer, scene, camera, geometry, pane) => {
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const deep = middle.copy(geometry.boundingSphere.center).applyMatrix4(pane.modelViewMatrix).z;
    m.blendColor.copy(tint).multiplyScalar(0.95);
    // Straight to the screen, colours mix as the screen shows them.
    if (!renderer.getRenderTarget()) m.blendColor.convertLinearToSRGB();
    m.blendColor.multiplyScalar(Math.exp(-((scene.fog.density * deep) ** 2)));
  };
  return m;
}

// Lava lamp glass: slow rising and sinking wax blobs.
function lavaMaterial(o) {
  o.geometry.computeBoundingBox();
  const bb = o.geometry.boundingBox;
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, y0: { value: bb.min.y }, h: { value: bb.max.y - bb.min.y } },
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time, y0, h; varying vec3 vP;
      void main() {
        float v = (vP.y - y0) / h, u = atan(vP.z, vP.x) / 6.2832;
        float f = 0.0;
        for (int i = 0; i < 6; i++) {
          float fi = float(i);
          float cy = 0.5 + 0.42 * sin(time * (0.11 + fi * 0.03) + fi * 1.7);
          float cu = fract(fi * 0.37 + time * 0.01);
          vec2 d = vec2(min(abs(u - cu), 1.0 - abs(u - cu)) * 1.6, v - cy);
          f += 0.012 / (dot(d, d) + 0.004);
        }
        vec3 liquid = vec3(0.35, 0.05, 0.12), wax = vec3(2.2, 0.75, 0.25);
        gl_FragColor = vec4(mix(liquid, wax, smoothstep(0.9, 1.4, f)), 1.0);
      }`,
  });
}

// The PC's perforated steel (its front, the rear fan's grille, the power supply's): round holes in a staggered grid,
// see-through, so what is behind shows whole through it and evens out to a tint from afar instead of flickering.
function perforated() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = penOf(c);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 32, 32);
  g.globalCompositeOperation = 'destination-out';
  for (const [x, y] of [[8, 8], [24, 24]]) { g.beginPath(); g.arc(x, y, 7.8, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Merges meshes that share a colour into one, in the space of `parent` (geometry already placed by `place`).
function mergeByColour(parent, meshes, place) {
  const buckets = new Map(), rest = [];
  for (const o of meshes) {
    const m = o.material;
    if (!m.isMeshBasicMaterial || m.map || m.transparent) { rest.push(o); continue; }
    const k = m.color.getHexString();
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(o);
  }
  const out = [];
  for (const list of buckets.values()) {
    if (list.length < 2) { rest.push(...list); continue; }
    const geos = list.map(o => {
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(place(o));
      for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
      return g;
    });
    const mesh = new THREE.Mesh(mergeGeometries(geos), list[0].material);
    mesh.name = 'merged_' + list[0].name;
    parent.add(mesh);
    for (const o of list) { o.parent?.remove(o); o.geometry.dispose(); }
    for (const g of geos) g.dispose();
    out.push(mesh);
  }
  return { merged: out, rest };
}

// Turns a set of loose meshes into one group pivoting about a point, so a door moves as one piece, with
// the pieces that share a colour merged inside it.
function gather(scene, meshes, pivot) {
  const g = new THREE.Group();
  g.position.copy(pivot);
  scene.add(g);
  const toLocal = new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z);
  for (const m of meshes) { m.updateMatrixWorld(); const w = m.matrixWorld.clone(); g.add(m); m.matrix.copy(w).premultiply(toLocal); m.matrix.decompose(m.position, m.quaternion, m.scale); }
  mergeByColour(g, meshes.filter(m => !m.name.startsWith('screen_')), o => { o.updateMatrix(); return o.matrix; });
  return g;
}

// A piece that is in the house's file once and stands in many places: drawn at every spot in one go. Each spot is its
// place and scale, `from` where the one in the file stands (Blender axes).
function everywhere(o, { from, at }) {
  const all = new THREE.InstancedMesh(o.geometry, o.material, at.length), off = new THREE.Matrix4().setPosition(b2t(...from).negate());
  at.forEach(([x, y, z, k], i) => all.setMatrixAt(i, new THREE.Matrix4().makeScale(k, k, k).setPosition(b2t(x, y, z)).multiply(off)));
  all.name = o.name;
  o.parent.add(all);
  o.removeFromParent();
  return all;
}

// A mirror. Where everything stands is already worked out when it is drawn; three works all of it out again for each reflection.
function reflector(shape, how) {
  const o = new Reflector(shape, how), look = o.onBeforeRender;
  o.onBeforeRender = (renderer, scene, camera) => {
    const { matrixWorldAutoUpdate } = scene;
    scene.matrixWorldAutoUpdate = false;
    try { look(renderer, scene, camera); } finally { scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate; }
  };
  return o;
}
// The zones' baked geometry plus everything lit or moved at runtime.
export function makeWorld(scene, zones, meta, screens, onDoor) {
  const emits = {}, leds = [], clockHands = {}, aria = {}, pcGlow = [], pcParts = { a: [], b: [], c: [] }, deskThings = [], lavas = [], loose = [], baked = [];
  let dayK = 0;
  let mirrorMesh = null, holoDisc = null;
  for (const z of zones) {
    scene.add(z);
    z.traverse(o => {
      if (!o.isMesh) return;
      loose.push(o);
      const m = o.material, name = o.name;
      if (/_(baked|grain)$/.test(name)) {
        o.material = new THREE.MeshBasicMaterial({ map: m.map, fog: true });
        baked.push(o.material);
        o.material.map.anisotropy = 4;
        if (SHELVES.test(name)) o.material.userData.lamp = 'shelf';
      } else if (name === 'folio_painting') {
        // The open Shahnameh's picture, its own file, as bright as the pages beside it.
        o.material = new THREE.MeshBasicMaterial({ map: m.map, color: new THREE.Color(0.8, 0.76, 0.7), fog: true });
        o.material.map.anisotropy = 8;
        o.material.userData.lamp = 'shelf';
      } else if (name === 'lava_glass') {
        o.material = lavaMaterial(o);
        lavas.push(o);
      } else if (name === 'mirror') {
        o.material = paneMaterial(m.color);
        mirrorMesh = o;
      } else if (isScreen(name)) {
        const key = screenKey(name);
        const k = name === 'postit' ? 0.95 : name === 'backdrop' ? 1 : name === 'desk_mat' ? 0.62 : name === 'neon' ? 1.7 : DIM.has(m.name) ? 0.8 : 1.25;
        o.material = new THREE.MeshBasicMaterial({ map: screens.textures[key] || null, color: new THREE.Color(k, k, k), fog: name !== 'backdrop' });
        if (!screens.textures[key]) console.warn('[loft] no canvas for screen', key);
        if (name === 'onair') o.material.color.setScalar(2.2);
        if (k > 1) o.material.userData.lamp = 'glow';
      } else if (m.name?.startsWith('G_')) {
        const water = name === 'aqua_water';
        // One pass: a flat tint looks the same either way round, and two passes re-pick its shader twice a frame.
        if (name === 'pc_mesh') o.material = new THREE.MeshBasicMaterial({ map: perforated(), color: 0x1b1d21, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, forceSinglePass: true });
        else o.material = new THREE.MeshBasicMaterial({ color: water ? 0x1f7fa8 : 0x9fb6d8, transparent: true, opacity: name.startsWith('window_glass') || /^slider_\w+_glass$/.test(name) || name === 'pc_glass' ? 0.05 : water ? 0.3 : 0.12, depthWrite: false, fog: true, side: THREE.DoubleSide, forceSinglePass: true });
        o.renderOrder = 2;
      } else if (EMISSIVE[m.name]) {
        const [r, g, b, k] = EMISSIVE[m.name];
        o.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(r * k, g * k, b * k), fog: true });
        (emits[m.name] ||= []).push(o.material);
        o.material.userData.lamp = onSwitch(name, m.name) ? 'bulb' : 'glow';
        if (name.startsWith('led_')) leds.push(o);
        if (name.startsWith('aria_eye')) (aria.eyes ||= []).push(o);
        if (name === 'aria_tip') aria.tip = o;
        // The holochess board is drawn by holoboard.js, which takes its place and puts it away.
        if (name === 'holo_board') holoDisc = o;
      } else if (name.startsWith('clock_')) {
        o.material = new THREE.MeshBasicMaterial({ color: 0x0a0a0c });
        clockHands[name] = o;
      } else {
        // Loose pieces that move (doors, BH-22) aren't baked, so give them a little lift.
        o.material = new THREE.MeshBasicMaterial({ color: (m.color || new THREE.Color(0.2, 0.2, 0.2)).clone().multiplyScalar(0.55), fog: true });
      }
      // Each PC light remembers which RGB channel it follows, a (purple), b (teal) or c (the coolant), and how strong it is.
      if (/^(pc_fans_\w+|coolant_\w+|cpu_block|gpu\d_led|ram\d_led)$/.test(name)) {
        o.material.userData.k = m.name === 'E_coolant' ? EMISSIVE.E_coolant[3] : 3.2;
        pcParts[/^(coolant_\w+|cpu_block)$/.test(name) ? 'c' : m.name === 'E_purple' ? 'a' : 'b'].push(o);
      }
      if (/^(screen_(main|code|top|contrib|loss|pishi|laptop|timer)|kb_|monitor|mini_case|desk_mat|mouse)/.test(name)) deskThings.push(o);
    });
  }
  for (const o of loose.filter(o => /^downlight_(baked|lens)$/.test(o.name))) loose.splice(loose.indexOf(o), 1, everywhere(o, meta.downlights));
  const named = prefix => loose.filter(o => o.name.startsWith(prefix));
  makeLightLines(scene, loose);

  // Lights only touch the character; the loft's light is baked.
  let rgbLight = null;
  const lights = [];
  for (const l of meta.lights) {
    if (l.kind === 'hemi') { const h = new THREE.HemisphereLight(l.sky, l.ground, l.power); scene.add(h); lights.push([h, l]); continue; }
    const light = l.kind === 'sun' ? new THREE.DirectionalLight(l.color, l.power) : new THREE.PointLight(l.color, l.power, l.range, 2);
    light.position.copy(b2t(...l.at));
    scene.add(light);
    lights.push([light, l]);
    if (l.role === 'rgb') rgbLight = light;
  }
  // The studio's RGB: light scenes from the terminal, holiday colours by default on a holiday, a green sweep on DEPLOY.
  const CHILL = [[0.55, 0.15, 1.0], [0.1, 0.9, 0.8]];
  const SCENES = { chill: CHILL, focus: [[0.35, 0.45, 1.0], [0.75, 0.9, 1.0]], matchday: [[1, 0.72, 0.18], [0.95, 0.95, 0.95]], movie: [[0.16, 0.05, 0.3], [0.03, 0.2, 0.18]], off: [[0.01, 0.01, 0.01], [0.01, 0.01, 0.01]], party: null, visualizer: CHILL };
  const COOLANT = { teal: [0.1, 0.9, 0.8], purple: [0.55, 0.15, 1.0], red: [1.0, 0.12, 0.1], gold: [1.0, 0.7, 0.15], white: [0.9, 0.95, 1.0] };
  // The PC's lights are one mesh per channel and strength, so the whole glass case is a few draw calls.
  for (const [fam, list] of Object.entries(pcParts)) {
    const { merged, rest } = mergeByColour(scene, list, o => { o.updateMatrixWorld(true); return o.matrixWorld; });
    for (const o of [...merged, ...rest]) pcGlow.push([o.material, o.material.color.clone(), fam, o.material.userData.k]);
  }
  const pcFam = new Set(pcGlow.map(([m]) => m));
  const holidayRGB = screens.holiday ? [new THREE.Color(screens.holiday.c.hot), new THREE.Color(screens.holiday.c.a2)] : null;
  const home = holidayRGB ? 'holiday' : 'chill', was = [new THREE.Color(), new THREE.Color()];
  let sceneName = home, picked = false, sceneK = 1, deployUntil = 0, goalBeats = null, flashing = false, coolantName = 'teal';
  function paintRGB(a, b) {
    for (const m of emits.E_purple || []) if (!pcFam.has(m)) m.color.copy(a).multiplyScalar(3.2);
    for (const m of emits.E_teal || []) if (!pcFam.has(m)) m.color.copy(b).multiplyScalar(3.0);
    for (const g of pcGlow) if (g[2] !== 'c') g[1].copy(g[2] === 'a' ? a : b).multiplyScalar(g[3]);
    rgbLight?.color.copy(a);
  }
  const rgb = v => new THREE.Color(v[0], v[1], v[2]);
  function applyScene() {
    if (sceneName === 'holiday') paintRGB(...holidayRGB);
    else if (SCENES[sceneName]) paintRGB(rgb(SCENES[sceneName][0]), rgb(SCENES[sceneName][1]));
  }
  applyScene();
  // `mk` eases a record in and out of the strips and lands on 0 with them exactly as they were.
  let records = null, through = () => 0, mk = 0, avg = 0.4, kick = 0, viz = null, still = false;
  let seen = unseen();
  const A = new THREE.Color(), B = new THREE.Color(), heard = new Float32Array(BANDS), usual = new Float32Array(BANDS).fill(-1);
  function sceneColours(t) {
    if (sceneName === 'party') { const h = (t * 0.15) % 1; A.setHSL(h, 0.9, 0.5); B.setHSL((h + 0.33) % 1, 0.9, 0.5); }
    else if (sceneName === 'holiday') { A.copy(holidayRGB[0]); B.copy(holidayRGB[1]); }
    else { A.setRGB(...SCENES[sceneName][0]); B.setRGB(...SCENES[sceneName][1]); }
  }
  function tickMusic(dt, t) {
    const was = mk, g = records?.current ? through() : 0;
    mk = settle(mk, g > 0.05, dt);
    if (viz) viz.uViz.value = 0;
    if (!mk) {
      if (was) applyScene();
      if (sceneName === 'party') { sceneColours(t); paintRGB(A, B); }
      return;
    }
    const level = records.level();
    avg = follow(avg, level, dt);
    kick = fade(kick, dt);
    sceneColours(t);
    if (sceneName === 'visualizer' && viz) {
      lively(records.spectrum(heard), usual, viz.uBands.value, dt);
      if (!seen.show && !deployUntil) viz.uViz.value = mk * Math.min(1, g);
    } else {
      const m = pulse(level, avg, kick, mk * Math.min(1, g));
      A.multiplyScalar(m); B.multiplyScalar(m);
    }
    paintRGB(A, B);
  }

  // The live mirror in the dressing area.
  let mirror = null, underFloor = () => false;
  if (mirrorMesh && meta.screens.mirror) {
    const s = meta.screens.mirror, slab = meta.colliders.find(c => c.name === 'mezz_slab');
    mirror = reflector(new THREE.PlaneGeometry(s.w, s.h), { textureWidth: 512, textureHeight: 1024, clipBias: 0.003, color: 0x8a919c });
    // Face the way the mirror's wall faces: -X (west) or +Y (north, three's -z).
    const facesNorth = s.normal === '+Y';
    mirror.position.copy(b2t(...s.center)).add(facesNorth ? new THREE.Vector3(0, 0, -0.004) : new THREE.Vector3(-0.004, 0, 0));
    mirror.rotation.y = facesNorth ? Math.PI : -Math.PI / 2;
    const [x, y, z] = s.center, corners = [-1, 1].flatMap(a => [-1, 1].map(b => [x + (facesNorth ? a * s.w / 2 : 0), y + (facesNorth ? 0 : a * s.w / 2), z + b * s.h / 2]));
    // Its reflection is the whole house once more, so it rests under the mezzanine's floor.
    if (slab) underFloor = p => hiddenBy(slab, [p.x, -p.z, p.y], corners);
    scene.add(mirror);
    mirrorMesh.visible = false;
  }

  // Doors swing about their hinge; their collider is switched off while open.
  const doors = {};
  // Doors either swing about a hinge (pivot, swing degrees) or slide (slide, a Blender-axes offset). A door with `auto`
  // opens by itself while you are within that many metres of it.
  for (const d of meta.doors || []) {
    const parts = named(d.parts);
    if (d.book) { doors[d.id] = makeSecretDoor(scene, d, parts.find(o => o.name.endsWith('_baked')), parts.find(o => o.name.endsWith('_grain')), loose.find(o => o.name === 'library_baked')); continue; }
    const pivot = d.pivot || d.at;
    // Doors start shut and solid, as the collision starts; onDoor fires only when that changes.
    doors[d.id] = { ...d, group: gather(scene, parts, b2t(...pivot)), home: b2t(...pivot), open: false, k: 0, solid: true };
  }
  // The record spins, the gull and BH-22 idle.
  const platter = named('platter').concat(named('record'), named('screen_nowplaying'));
  const spin = platter.length && meta.points.platter ? gather(scene, platter, b2t(...meta.points.platter)) : null;
  const gull = meta.points.gull ? gather(scene, named('gull_'), b2t(...meta.points.gull)) : null;
  // The 3D printer's moving parts, which the printer module drives.
  const printParts = { head: named('printer_head')[0], gantry: named('printer_gantry')[0], bed: named('printer_bed')[0] };
  // The piano lamp's bulb (where its warm glow goes) is kept out of the merge; the sheet music's turning page copies the
  // desk sheet's look.
  const pianoParts = { lamp: named('pianolamp_glow')[0], sheet: named('screen_sheet')[0] };
  const wardrobeDoors = named('wardrobe_door').concat(named('wardrobe_handle')).map(o => ({ o, x: o.position.x, side: o.name.endsWith('-1') ? -1 : 1 }));
  let wardrobeOpen = 0, wardrobeK = 0;
  const fire = emits.E_fire || [];
  // Unlocks wait dimmed on their stands until earned.
  const unlockParts = (meta.unlocks || []).map(u => ({ id: u.id, parts: named(u.parts).filter(o => o.material.color).map(o => [o, o.material.color.clone()]) }));
  function showUnlocks(ids) { for (const u of unlockParts) for (const [o, c] of u.parts) o.material.color.copy(c).multiplyScalar(ids.includes(u.id) ? 1 : 0.35); }
  showUnlocks([]);
  // DEPLOY dips when pressed; the desk fan spins. The fan's cage is baked into the desk, so the blades are added here, in
  // it: where the studio's build puts it, beside the DEPLOY button.
  const deployBtn = named('deploy_btn')[0], deployBase = deployBtn?.material.color.clone();
  let cage = null, blades = null, fanOn = false, fanK = 0;
  if (meta.points.deploy) {
    const [dx, dy, dz] = FAN_FROM_DEPLOY, [x, y, z] = meta.points.deploy;
    cage = new THREE.Group();
    cage.position.copy(b2t(x + dx, y + dy, z + dz));
    blades = new THREE.Group();
    const bm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.52, 0.55), fog: true });
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.055, 0.02), bm); b.position.y = 0.032; b.rotation.y = 0.45; const arm = new THREE.Group(); arm.rotation.x = i * Math.PI * 2 / 3; arm.add(b); blades.add(arm); }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.014, 14).rotateZ(Math.PI / 2), bm);
    cage.add(blades, hub);
    scene.add(cage);
  }
  let ariaK = 0, spinning = false;

  // The rack's LEDs blink in seven groups (one draw call each) rather than one by one.
  const ledGroups = [];
  for (let k = 0; k < 7; k++) {
    const mine = leds.filter((_, i) => i % 7 === k);
    ledGroups.push(...mergeByColour(scene, mine, o => { o.updateMatrixWorld(true); return o.matrixWorld; }).merged.map(mesh => ({ mesh, k })));
  }

  // Static pieces that share a look are drawn together: one draw call per colour instead of one per piece.
  const keep = new Set([...leds, ...deskThings, ...(aria.eyes || []), aria.tip, ...lavas, ...Object.values(clockHands), ...pcGlow.map(([m]) => m), ...Object.values(printParts), ...Object.values(pianoParts), mirrorMesh, deployBtn, cage, holoDisc]);
  const pinned = o => keep.has(o) || keep.has(o.material) || o.parent?.isGroup && o.parent.parent === scene && !zones.includes(o.parent);
  const buckets = new Map();
  for (const o of loose) {
    const m = o.material;
    if (!o.parent || o.isInstancedMesh || o.name.endsWith('_baked') || isScreen(o.name) || !m.isMeshBasicMaterial || m.map || m.transparent || pinned(o) || /^unlock_/.test(o.name)) continue;
    const k = m.color.getHexString() + (m.fog ? 'f' : '') + (m.userData.lamp || '');
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(o);
  }
  let merged = 0;
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    mergeByColour(scene, list, o => { o.updateMatrixWorld(true); return o.matrixWorld; });
    merged += list.length;
  }
  // Nothing in the baked zones moves except the pieces listed here, so every other matrix is worked out once instead of
  // every frame (walking the scene graph was a steady few percent of each frame on a slow machine).
  const moving = new Set([...Object.values(printParts), ...wardrobeDoors.map(w => w.o), ...(aria.eyes || []), aria.tip,
    ...Object.values(clockHands), deployBtn].filter(Boolean));
  const freeze = o => { if (moving.has(o)) return; o.updateMatrix(); o.matrixAutoUpdate = false; };
  for (const z of zones) z.traverse(freeze);
  for (const o of scene.children) if (/^(merged_|light_lines)/.test(o.name)) freeze(o);

  // Small, subtle reflections: the studio floor mirrors only the bright things (screens, LEDs, lamps), softly.
  let floorGloss = null;
  let liveMirror = true;
  function setGloss(on) {
    if (!on) { if (floorGloss) { scene.remove(floorGloss); floorGloss.dispose(); floorGloss = null; } return; }
    if (floorGloss || !meta.gloss) return;
    const gl = meta.gloss;
    floorGloss = reflector(new THREE.PlaneGeometry(gl.w, gl.d), {
      textureWidth: Math.round(innerWidth * 0.35), textureHeight: Math.round(innerHeight * 0.35), clipBias: 0.003, color: 0xffffff,
      shader: {
        name: 'FloorGloss', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
        vertexShader: Reflector.ReflectorShader.vertexShader,
        fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; varying vec4 vUv;
          void main() { vec4 base = texture2DProj(tDiffuse, vUv); gl_FragColor = vec4(max(base.rgb - 0.6, 0.0) * 0.4 * color, 1.0); }`,
      },
    });
    floorGloss.material.transparent = true;
    floorGloss.material.blending = THREE.AdditiveBlending;
    floorGloss.material.depthWrite = false;
    floorGloss.rotation.x = -Math.PI / 2;
    floorGloss.position.copy(b2t(...gl.center));
    scene.add(floorGloss);
  }

  // Steam rising from the tea.
  const STEAM = 16, tea = meta.points.tea ? b2t(...meta.points.tea) : null;
  const steamPos = new Float32Array(STEAM * 3), steamAge = Float32Array.from({ length: STEAM }, (_, i) => i / STEAM);
  const steamGeo = new THREE.BufferGeometry();
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
  if (tea) scene.add(new THREE.Points(steamGeo, new THREE.PointsMaterial({ size: 0.035, color: 0x9aa4b4, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending })));

  const clockFmt = {};
  let clockAt = -1;
  // The hands only need the time once a second; asking for it every frame was a steady cost.
  function tickClocks(t) {
    if (t - clockAt < 1) return;
    clockAt = t;
    for (const [nm, tz] of [['van', 'America/Vancouver'], ['teh', 'Asia/Tehran']]) {
      clockFmt[tz] ||= new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', minute: 'numeric', hour12: false });
      const p = clockFmt[tz].formatToParts(new Date());
      const h = +p.find(x => x.type === 'hour').value, m = +p.find(x => x.type === 'minute').value;
      if (clockHands[`clock_${nm}_h`]) clockHands[`clock_${nm}_h`].rotation.x = -((h % 12) + m / 60) / 12 * Math.PI * 2;
      if (clockHands[`clock_${nm}_m`]) clockHands[`clock_${nm}_m`].rotation.x = -m / 60 * Math.PI * 2;
    }
  }

  // busy: I'm at the computer, so the PC's lights pulse harder.
  const nobody = [], about = [];
  function tick(dt, t, busy, cam, player, others = nobody) {
    for (const { mesh, k } of ledGroups) mesh.visible = Math.sin(t * (2 + k) + k * 1.7) > -0.6;
    // The live mirror draws the room a second time, so on the low setting it shows as plain glass instead.
    if (mirror && cam) { const on = liveMirror && cam.distanceTo(mirror.position) < 7 && !underFloor(cam); mirror.visible = on; if (mirrorMesh) mirrorMesh.visible = !on; }
    // Aria dozes with her eyes half shut, and wakes up when I sit down at the desk.
    ariaK += ((busy ? 1 : 0) - ariaK) * Math.min(1, dt * 2);
    if (aria.eyes) { const blink = (t % 4.2) < 0.12; for (const e of aria.eyes) e.scale.y = blink ? 0.15 : 0.3 + 0.7 * ariaK; }
    if (aria.tip) { const k = (1.2 + 0.8 * ariaK) + Math.sin(t * (1.5 + 2 * ariaK)) * (0.5 + 0.5 * ariaK); aria.tip.material.color.setRGB(1.0 * k, 0.62 * k, 0.3 * k); }
    seen = goalView(seen, goalBeats, t, still);
    tickMusic(dt, t);
    const flash = seen.show;
    if (flash) { flashing = true; paintRGB(A.setRGB(...flash[0]), B.setRGB(...flash[1])); }
    else if (flashing) { flashing = false; applyScene(); }
    if (deployUntil) {
      const left = deployUntil - t;
      if (left > 0) {
        const g = new THREE.Color(0.1, 1.0, 0.3).multiplyScalar(0.6 + 0.4 * Math.sin(t * 14));
        paintRGB(g, g);
        if (deployBtn) { deployBtn.position.y = -0.013 * pressDepth(3 - left); deployBtn.material.color.setRGB(0.2, 3, 0.6); }
      } else { deployUntil = 0; applyScene(); if (deployBtn) { deployBtn.position.y = 0; deployBtn.material.color.copy(deployBase); } }
    }
    fanK = fanSpin(fanK, fanOn, dt);
    if (blades && fanK) blades.rotation.x += dt * 22 * fanK;
    for (const l of lavas) l.material.uniforms.time.value = t;
    if (tea) {
      for (let i = 0; i < STEAM; i++) {
        steamAge[i] = (steamAge[i] + dt * 0.35) % 1;
        const a = steamAge[i];
        steamPos.set([tea.x + Math.sin(t * 1.3 + i) * 0.012 * a, tea.y + a * 0.17, tea.z + Math.cos(t * 1.1 + i * 2) * 0.012 * a], i * 3);
      }
      steamGeo.attributes.position.needsUpdate = true;
    }
    const k = busy ? 1.35 + 0.35 * Math.sin(t * 6) : 1;
    for (const [m, base] of pcGlow) m.color.copy(base).multiplyScalar(k);
    const f = 0.85 + 0.15 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1);
    for (const m of fire) m.color.setRGB(1.0 * 3.4 * f, 0.45 * 3.4 * f, 0.12 * 3.4 * f);
    if (spin && spinning) spin.rotation.y -= dt * 3.49;
    if (gull) { gull.rotation.y = Math.sin(t * 0.3) * 0.6; gull.position.y = b2t(...meta.points.gull).y + Math.abs(Math.sin(t * 0.8)) * 0.01; }
    wardrobeK += ((wardrobeOpen > t ? 1 : 0) - wardrobeK) * Math.min(1, dt * 3);
    for (const w of wardrobeDoors) w.o.position.x = w.x + w.side * wardrobeK * 0.45;
    for (const d of Object.values(doors)) {
      if (d.move) {
        about.length = 0; about.push(player, ...others);
        const solid = d.move(dt, about);
        if (solid !== null) onDoor?.(d.collider, solid);
        continue;
      }
      // An automatic door opens for me and for the residents (BH-22 on a tea run, Jessi following me out).
      if (d.auto && player) d.open = player.distanceTo(d.home) < d.auto || others.some(p => p.distanceTo(d.home) < d.auto);
      d.k += ((d.open ? 1 : 0) - d.k) * Math.min(1, dt * 3);
      if (d.slide) d.group.position.copy(d.home).add(b2t(...d.slide).multiplyScalar(d.k));
      else d.group.rotation.y = THREE.MathUtils.degToRad(d.swing) * d.k;
      // A sliding door stops being solid once it is mostly open.
      const solid = d.k < 0.6;
      if (d.solid !== solid) { d.solid = solid; onDoor?.(d.collider, solid); }
    }
    tickClocks(t);
    // A game day comes in, and goes, as a slow fade rather than a jump; a record, a goal or DEPLOY takes over at once.
    if (sceneK < 1) {
      const busy = mk || flashing || deployUntil;
      sceneK = busy ? 1 : Math.min(1, sceneK + dt / 2);
      if (!busy) { sceneColours(t); paintRGB(A.lerpColors(was[0], A, sceneK), B.lerpColors(was[1], B, sceneK)); }
    }
  }

  // The inside of the PC's case, which its own lights keep lit when the lamps go off (lightswitch.js).
  const P = meta.points, ownLight = P.pc_inside_lo && P.pc_inside_hi ? new THREE.Box3().setFromPoints([b2t(...P.pc_inside_lo), b2t(...P.pc_inside_hi)]) : null;

  return {
    tick, setGloss, deskThings, doors, merged, printParts, pianoParts, lights, ownLight, holoDisc,
    setMirror(on) { liveMirror = on; },
    toggleDoor(id) { const d = doors[id]; if (!d) return null; if (d.toggle) d.toggle(); else d.open = !d.open; return d; },
    openWardrobe(t) { wardrobeOpen = t + 6; },
    showUnlocks,
    scenes: Object.keys(SCENES),
    get sceneName() { return sceneName; },
    get coolantName() { return coolantName; },
    scene(name) {
      if (!Object.hasOwn(SCENES, name)) return false;
      sceneName = name; picked = true; sceneK = 1;
      // Built when first picked, so the house never pays for it otherwise.
      if (name === 'visualizer') viz ||= stripViz([...(emits.E_purple || []), ...(emits.E_teal || [])].filter(m => !pcFam.has(m)));
      applyScene();
      return true;
    },
    // Real Madrid's game days turn the room white and gold by itself, unless a scene was picked by hand this visit.
    matchday(on) {
      if (picked) return;
      sceneColours(0); was[0].copy(A); was[1].copy(B);
      sceneName = on ? 'matchday' : home; sceneK = 0;
    },
    coolant(name) {
      if (!Object.hasOwn(COOLANT, name)) return false;
      coolantName = name;
      for (const g of pcGlow) if (g[2] === 'c') g[1].copy(rgb(COOLANT[name])).multiplyScalar(g[3]);
      return true;
    },
    deploy(t) { deployUntil = t + 3; },
    goal(t) { goalBeats = goalStart(goalBeats, t); still = matchMedia('(prefers-reduced-motion: reduce)').matches; },
    // gate: how much of the records comes through, 0 with the sound off or faded for the piano.
    listen(music, gate) { records = music; through = gate; music.onBeat(b => { kick = kicked(kick, b.strength); }); },
    get leds() { return { music: mk, viz: viz ? viz.uViz.value : 0, bands: viz ? Array.from(viz.uBands.value) : null, goal: !!goalBeats && performance.now() / 1000 < goalBeats.until, deploy: deployUntil > 0 }; },
    // The desk fan on or off; it spins up and down by itself.
    fan(on) { fanOn = !!on; return fanOn; },
    get fanSpeed() { return fanK; },
    fanAt: cage?.position.clone() || null,
    get deploying() { return deployUntil > 0; },
    setRecord(on) { spinning = on; },
    // Daylight through the glass lifts the baked light a little and cools it; at night the bake shows as it is.
    daylight(k) {
      if (Math.abs(k - dayK) < 0.02) return;
      dayK = k;
      for (const m of baked) m.color.setRGB(1 + 0.12 * k, 1 + 0.12 * k, 1 + 0.18 * k);
    },
    // How big a door is, end to end (for the checks: only its own pieces should swing with it).
    doorSize(id) { const d = doors[id]; return d ? new THREE.Box3().setFromObject(d.group).getSize(new THREE.Vector3()).toArray() : null; },
  };
}
