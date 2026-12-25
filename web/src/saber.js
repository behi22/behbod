import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { b2t } from './engine.js';
import { knightMaterials, bladeGlowMaterial, studio, HILT } from './knight.js';
import { handMaterials, buildHandHilt, makeBlade, HAND_BLADE } from './handsaber.js';
import { hatchWay, wayTime, wayAt } from './pure/hatch.js';
import { prepare } from './range/room.js';
import { whenIdle } from './pure/slices.js';
import { penOf } from './pure/pen.js';
import { BLADE, guard, bladeEnds, meets, hum, newTraining, stepTraining, blocked, stung, returned, rest, levelOf, COLOURS, colourOf, nextColour, coreOf, sparkOf, reachOf,
  GRADES, gradeOf, bestKey, POINTS, COMBO, alongBlade, PERFECT, isPerfect, SLOW, slowStep, pointerAt } from './pure/saber.js';
export { makeKnight, readyKnight } from './knight.js';

const CSS = `
.sb-hud { position: fixed; left: calc(16px + env(safe-area-inset-left, 0px)); top: calc(16px + env(safe-area-inset-top, 0px)); z-index: 25; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; pointer-events: none;
  max-width: calc(100vw - 150px); font: 600 12px/1.2 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; color: #e8edf5; letter-spacing: .04em; }
.sb-hud span { background: rgba(8,10,16,.74); border: 1px solid rgba(255,255,255,.14); padding: 6px 12px; border-radius: 999px; white-space: nowrap; }
.sb-hud b { color: #ff7a6a; font-weight: 700; }
.sb-hud .up { animation: sb-up .35s ease-out; }
@keyframes sb-up { from { transform: scale(1.18); border-color: #ff5a4a; } to { transform: scale(1); } }
.sb-hud .combo { display: inline-flex; align-items: center; gap: 3px; }
.sb-hud .combo i { width: 6px; height: 12px; border-radius: 2px; background: rgba(255,255,255,.16); }
.sb-hud .combo i.on { background: #ff5a4a; }
.sb-hud .combo.full i { box-shadow: 0 0 6px rgba(255,90,74,.8); }
.sb-hud .combo em { font-style: normal; font-weight: 500; margin-left: 6px; color: #ffb3a8; }
/* On a narrow screen the corner's chips sit across the top, so the score goes under them. */
@media (max-width: 560px) { .sb-hud { top: calc(84px + env(safe-area-inset-top, 0px)); max-width: calc(100vw - 32px); } }
.sb-bar { position: fixed; left: 0; right: 0; bottom: calc(16px + env(safe-area-inset-bottom, 0px)); z-index: 25; display: flex; justify-content: center; align-items: center; gap: 8px; padding: 0 16px; pointer-events: none;
  font: 500 12px/1.3 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; color: #cfd8e6; }
.sb-bar.off { display: none; }
.sb-bar button { pointer-events: auto; font: inherit; color: #e8edf5; background: rgba(8,10,16,.84); border: 1px solid rgba(255,255,255,.22); border-radius: 999px; padding: 11px 18px; cursor: pointer; }
.sb-bar button.hot { border-color: #ff5a4a; color: #ff9a8c; }
.sb-pop { position: fixed; left: 50%; top: 24%; transform: translateX(-50%); z-index: 25; pointer-events: none; font: 700 15px/1 'JetBrains Mono', ui-monospace, monospace; letter-spacing: .2em; color: #ffd9d2; text-shadow: 0 0 12px rgba(255,60,40,.8); opacity: 0; white-space: nowrap; }
.sb-pop.on { animation: sb-pop .7s ease-out; }
.sb-pop.big { font-size: 20px; color: #fff0ec; }
.sb-pop.big.on { animation-duration: 2.2s; }
@keyframes sb-pop { 0% { opacity: 0; transform: translate(-50%, 6px); } 15% { opacity: 1; } 70% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -14px); } }
.sb-sting { position: fixed; inset: 0; z-index: 24; pointer-events: none; background: radial-gradient(ellipse at 50% 50%, transparent 52%, rgba(255,36,24,.5) 100%); opacity: 0; transition: opacity .45s; }
.sb-sting.on { opacity: 1; transition: none; }
.sb-flash { position: fixed; inset: 0; z-index: 24; pointer-events: none; background: radial-gradient(circle at 50% 48%, rgba(255,255,255,.5), rgba(255,255,255,.12) 45%, rgba(255,255,255,0) 75%); opacity: 0; }
.sb-flash.on { animation: sb-flash .4s ease-out; }
@keyframes sb-flash { from { opacity: 1; } to { opacity: 0; } }
.sb-card { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 26; box-sizing: border-box; width: min(400px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow-y: auto; overscroll-behavior: contain;
  padding: 18px 18px 16px; color: #e8edf5; font: 12px/1.4 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; background: linear-gradient(180deg, rgba(15,20,29,.97), rgba(8,11,17,.97));
  border: 1px solid rgba(255,255,255,.12); border-radius: 16px; box-shadow: 0 24px 60px rgba(0,0,0,.45); }
.sb-card button { font: inherit; color: inherit; cursor: pointer; }
.sb-card button:focus-visible { outline: 2px solid #3ee6c4; outline-offset: 2px; }
.sb-card .head b { display: block; font-size: 15px; letter-spacing: .16em; color: #3ee6c4; }
.sb-card .head small { display: block; color: #8a93a6; font-size: 11px; margin-top: 4px; }
.sb-card .lbl { display: flex; justify-content: space-between; align-items: baseline; margin: 16px 0 8px; color: #8a93a6; font-size: 10.5px; letter-spacing: .14em; text-transform: uppercase; }
.sb-card .lbl span { text-transform: none; letter-spacing: 0; color: #cfd6e2; }
.sb-card .sws { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; }
.sb-card .sw { position: relative; aspect-ratio: 1; min-height: 36px; padding: 0; border-radius: 10px; border: 1px solid rgba(255,255,255,.2); box-shadow: inset 0 -6px 10px rgba(0,0,0,.18), inset 0 2px 3px rgba(255,255,255,.12); }
.sb-card .sw[aria-pressed="true"] { outline: 2px solid #3ee6c4; outline-offset: 2px; }
.sb-card .sw[aria-pressed="true"]::after { content: ''; position: absolute; inset: 0; margin: auto; width: 30%; height: 30%; border-radius: 50%; background: #0b0f16; box-shadow: 0 0 0 2px rgba(255,255,255,.7); }
.sb-card .lvs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.sb-card .lv { display: grid; justify-items: center; gap: 3px; min-height: 52px; padding: 10px 4px 9px; border-radius: 12px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.035); }
.sb-card .lv:hover, .sb-card .quit:hover { border-color: rgba(255,255,255,.24); }
.sb-card .lv small { color: #8a93a6; font-size: 10px; }
.sb-card .lv[aria-pressed="true"] { border-color: #3ee6c4; background: rgba(62,230,196,.09); color: #fff; }
.sb-card .acts { display: grid; grid-template-columns: 1fr auto; gap: 8px; margin-top: 18px; }
.sb-card .go { min-height: 46px; border-radius: 11px; border: 1px solid rgba(62,230,196,.6); background: rgba(62,230,196,.16); color: #e9fffa; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
.sb-card .go:hover { background: rgba(62,230,196,.24); }
.sb-card .quit { min-height: 46px; padding: 0 16px; border-radius: 11px; border: 1px solid rgba(255,255,255,.15); background: rgba(255,255,255,.05); }
.sb-card .note { margin: 12px 0 0; color: #8a93a6; }
body[data-mode="saber"] .joy, body[data-mode="saber"] .touch, body[data-mode="saber"] .prompt, body[data-mode="saber"] .tag, body[data-mode="saber"] #closet { display: none; }
/* The pointer hides only while it drives the blade; with the card up it is free everywhere. */
body[data-mode="saber"]:not(.sb-carded) canvas#view { cursor: none; }
.sb-bar .sb-key + .sb-key { margin-left: 14px; }
.sb-bar .sb-key { margin-left: 6px; font-size: 13px; font-weight: 700; color: rgba(255,255,255,.85); text-shadow: 0 1px 4px rgba(0,0,0,.8); }
.sb-bar .sb-key kbd { font: inherit; color: #fff; border: 1px solid rgba(255,255,255,.5); border-radius: 5px; padding: 1px 7px; margin-right: 7px; box-shadow: 0 1px 3px rgba(0,0,0,.5); }
`;
// Drawn bigger once out of the case, so it reads at training distance.
const EYE = 1.55, GLIDE = 0.75, AHEAD = 2.4, AWAY = 1.6, BOLTS = 8, SPARKS = 64, LIGHT_UP = 0.16, GO_OUT = 0.26;
const UP = new THREE.Vector3(0, 1, 0);
const smooth = k => k * k * (3 - 2 * k);

function buildDrone(env) {
  const std = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: env, envMapIntensity: 1.2 });
  const g = new THREE.Group(), shell = std(0x34383f, 0.3, 0.6), steel = std(0x9096a0, 0.26, 1), dark = std(0x111216, 0.5, 0.3);
  const lens = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 0.55, 0.1) }), status = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.4, 1.6) });
  const R = 0.046, at = (geo, p, r = [0, 0, 0], s = [1, 1, 1]) => geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
  const steelParts = [at(new THREE.TorusGeometry(R + 0.001, 0.0035, 8, 40), [0, 0, 0], [Math.PI / 2, 0, 0]), at(new THREE.CylinderGeometry(0.0016, 0.0016, 0.026, 6), [0.012, R * 0.92 + 0.01, -0.012])];
  for (const s of [-1, 1]) steelParts.push(at(new THREE.CylinderGeometry(0.009, 0.011, 0.024, 12), [s * (R + 0.004), -0.008, -0.004]));
  const parts = [
    [at(new THREE.SphereGeometry(R, 28, 18), [0, 0, 0], [0, 0, 0], [1, 0.92, 1]), shell],
    [mergeGeometries(steelParts.map(q => q.index ? q.toNonIndexed() : q)), steel],
    [at(new THREE.CylinderGeometry(0.015, 0.018, 0.014, 20), [0, 0, R - 0.002], [Math.PI / 2, 0, 0]), dark],
    [at(new THREE.SphereGeometry(0.004, 10, 8), [0.012, R * 0.92 + 0.024, -0.012]), status],
  ];
  for (const [geo, m] of parts) g.add(new THREE.Mesh(geo, m));
  // Separate so the bolts can leave from it.
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 14, 10), lens);
  eye.position.z = R + 0.004;
  g.add(eye);
  g.name = 'saber_drone';
  return { group: g, lens, eye };
}

export function makeSaber({ engine, camera, canvas, coarse, knight, meta, audio, store, progress, onExit, onEvent, onUnlock }) {
  const c = meta.colliders?.find(x => x.name === 'vader'), it = meta.interact?.find(x => x.id === 'vader');
  if (!knight || !c || !it) return null;
  const { renderer, scene } = engine;
  if (!document.getElementById('sb-css')) { const s = document.createElement('style'); s.id = 'sb-css'; s.textContent = CSS; document.head.append(s); }
  const eyeAt = b2t(it.at[0], it.at[1], EYE), ahead = new THREE.Vector3(1, 0, 0);
  const station = eyeAt.clone().addScaledVector(ahead, AHEAD).add(new THREE.Vector3(0, -0.08, 0));
  const facing = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eyeAt, station, UP));
  const cx = (c.min[0] + c.max[0]) / 2, cy = (c.min[1] + c.max[1]) / 2, home = b2t(cx + 0.21, cy - 0.2, 1.0 + 0.046);
  const box = knight.box;

  const env = knight.env, M = { ...knightMaterials(env), ...handMaterials(env) };
  const hand = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(camera.fov, camera.aspect, 0.01, 10) };
  hand.scene.add(new THREE.HemisphereLight(0xcdd8ff, 0x1c1410, 1.1));
  const key = new THREE.DirectionalLight(0xfff0e0, 1.8);
  key.position.set(0.4, 1, 0.3);
  const bladeLight = new THREE.PointLight(0xff2a18, 0, 1.2, 2);
  hand.scene.add(key, bladeLight);
  const saber = new THREE.Group(), hilt = new THREE.Group();
  buildHandHilt(M).build(hilt, M);
  hilt.position.y = -HILT;
  const drawn = makeBlade(HAND_BLADE, BLADE), blade = drawn.group;
  drawn.set(0, 1, 0);
  saber.add(hilt, blade);
  hand.scene.add(saber);
  const TRAIL = 9, trailPos = new Float32Array(TRAIL * 2 * 3), trailCol = new Float32Array(TRAIL * 2 * 3), trailIdx = [];
  for (let i = 0; i < TRAIL - 1; i++) { const a = i * 2; trailIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
  trailGeo.setIndex(trailIdx);
  const trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  trail.frustumCulled = false; trail.visible = false;
  hand.scene.add(trail);
  const trailAt = [];
  engine.addLayer({ scene: hand.scene, camera: hand.camera, clearDepth: true, on: () => active && enterK > 0.35 });

  const drone = buildDrone(env);
  // Its own steel, so a blade colour's reflections stay on the hilt.
  const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.004, 8, 32), M.steel.clone());
  cradle.rotation.x = Math.PI / 2; cradle.position.copy(home).setY(home.y - 0.04);
  cradle.name = 'saber_cradle';
  scene.add(cradle);
  drone.group.position.copy(home);
  drone.group.lookAt(home.clone().add(new THREE.Vector3(1, 0, 0.6)));
  scene.add(drone.group);
  const boltCore = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.2, 1.1) }), boltGlow = bladeGlowMaterial();
  boltGlow.uniforms.color.value.setRGB(1.0, 0.42, 0.06);
  const bolts = [];
  for (let i = 0; i < BOLTS; i++) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.15, 4, 8), boltCore), new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.15, 6, 12), boltGlow));
    g.visible = false;
    scene.add(g);
    bolts.push({ g, live: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), age: 0, back: false, home: false });
  }
  const sparkPos = new Float32Array(SPARKS * 3), sparkVel = new Float32Array(SPARKS * 3), sparkLife = new Float32Array(SPARKS);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const dg = penOf(dot), grad = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(255,220,170,0.7)'); grad.addColorStop(1, 'rgba(255,140,60,0)');
  dg.fillStyle = grad; dg.fillRect(0, 0, 32, 32);
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.028, map: new THREE.CanvasTexture(dot), color: new THREE.Color(2.4, 1.4, 0.7), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false; sparks.visible = false;
  scene.add(sparks);
  let sparkNext = 0;
  // Every shader the game draws with, built a slice at a time once the house is idle, both ways the house draws (to
  // the screen, and into the effects' picture): taking the saber used to build three on the spot, a tenth of a second.
  whenIdle(2000).then(async () => {
    await prepare(renderer, hand.scene, hand.camera, { rest: whenIdle });
    for (const o of [cradle, drone.group, bolts[0].g, sparks]) await prepare(renderer, o, camera, { into: scene, rest: whenIdle });
  }).catch(() => { /* built on first sight instead */ });

  // The blade's colour: its core and glow, the light it casts on the hilt, the crystal, the sparks and the trail,
  // and the strip of it the hilt's metal reflects. Kept on this device.
  let colour = colourOf(store?.get('home.saber.colour')), shine = env, shineOf = 'red';
  function paint(c) {
    colour = c;
    drawn.colour(c.glow, coreOf(c));
    bladeLight.color.setRGB(...c.glow);
    sparks.material.color.setRGB(...sparkOf(c));
  }
  // A new picture of the studio only when the colour changes, never at load.
  function reflect() {
    if (shineOf === colour.id) return;
    let next = env;
    if (colour.id !== 'red') { const pm = new THREE.PMREMGenerator(renderer), s = studio(pm, null, new THREE.Color(...colour.glow)); next = s.env; s.done(); pm.dispose(); }
    for (const m of Object.values(M)) if (m.envMap === shine) m.envMap = next;
    if (shine !== env) shine.dispose();
    shine = next; shineOf = colour.id;
  }
  function pick(c) {
    paint(c);
    store?.set('home.saber.colour', c.id);
    reflect();
  }
  paint(colour);

  // The grade the training opens at, kept on this device; each grade keeps its own best.
  const bestOf = id => Number(store?.get(bestKey(id))) || 0;
  let grade = gradeOf(store?.get('home.saber.level')), runGrade = grade;
  let active = false, card = null, enterK = 0, lit = false, lightsUp = false, litK = 0, tr = null, best = bestOf(grade.id), visor = false;
  let hud = null, bar = null, pop = null, sting = null, glare = null, sheet = null, lightBtn = null, wasLevel = 0;
  const from = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const pointer = { x: 0.2, y: -0.2 }, held = new Set();
  const view = { tanX: 1, tanY: 1 };
  // Lagging the guard a little is what makes the swing.
  const handAt = new THREE.Vector3(), dirAt = new THREE.Vector3(0, 1, 0), was = { a: [0, 0, 0], b: [0, 0, 0] }, now = { a: [0, 0, 0], b: [0, 0, 0] };
  // Where the blade was over the last moments (real time), to tell a block made at the last instant.
  const past = [];
  let shake = 0, swingK = 0, flight = null, hold = false, homeNext = false, slowLeft = 0, gameT = 0;
  const dronePos = new THREE.Vector3().copy(home), droneGoal = new THREE.Vector3().copy(station), droneWob = new THREE.Vector3();
  let tellK = 0, flash = 0, wanderT = 0;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), inv = new THREE.Matrix4();
  const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function showHud() {
    hud = el('div', 'sb-hud');
    hud.append(el('span', 'grade'), el('span', 'streak'), el('span', 'points'), el('span', 'combo'));
    // While playing the bar holds only the switch and the way out. The mouse is busy with the blade, so on a computer
    // they are keys to press; a finger can still tap them as buttons.
    bar = el('div', 'sb-bar');
    const hint = (k, text) => { const e = el('span', 'sb-key'); e.append(el('kbd', '', k), text ?? ''); return e; };
    if (coarse) {
      lightBtn = el('button', 'hot');
      lightBtn.addEventListener('click', () => { setLit(!lit); lightBtn.blur(); });
      const back = el('button', '', 'Put it back');
      back.addEventListener('click', () => api.exit());
      bar.append(lightBtn, back);
    } else {
      lightBtn = hint('Space');
      bar.append(lightBtn, hint('E', 'put it back'), hint('C', 'color'));
    }
    pop = el('div', 'sb-pop'); sting = el('div', 'sb-sting'); glare = el('div', 'sb-flash');
    document.body.append(hud, bar, pop, sting, glare);
    drawHud();
  }
  function drawHud(bump) {
    if (!hud) return;
    const q = c => hud.querySelector('.' + c), s = q('streak'), p = q('points'), m = q('combo');
    q('grade').textContent = runGrade.name.toUpperCase();
    s.replaceChildren(document.createTextNode('Streak '), el('b', '', String(tr?.streak || 0)), document.createTextNode(`  Best ${best}`));
    p.replaceChildren(document.createTextNode('Points '), el('b', '', String(tr?.points || 0)));
    const n = Math.min(COMBO, tr?.streak || 0);
    m.replaceChildren(...Array.from({ length: COMBO }, (_, i) => el('i', i < n ? 'on' : '')), ...(visor ? [] : [el('em', '', 'Red visor')]));
    m.classList.toggle('full', n >= COMBO);
    for (const [e, on] of [[s, bump === 'streak'], [p, bump === 'points']]) if (on) { e.classList.remove('up'); void e.offsetWidth; e.classList.add('up'); }
    const now = lit ? 'Switch off' : 'Light it';
    if (coarse) lightBtn.textContent = now; else lightBtn.replaceChildren(el('kbd', '', 'Space'), now.toLowerCase());
  }
  function say(text, big = false) {
    if (!pop) return;
    pop.textContent = text; pop.classList.toggle('big', big);
    pop.classList.remove('on'); void pop.offsetWidth; pop.classList.add('on');
  }
  function setLit(on) {
    if (!active || card || on === lit) return;
    lit = on;
    if (lit) { audio?.ignite(); rest(tr); onEvent?.('lit'); } else { audio?.retract(); }
    drawHud();
  }

  // The start card: shown first and again on pause, with the mouse free; the blade's colour, the grade, Start.
  function showCard(kind) {
    card = kind;
    document.body.classList.add('sb-carded');
    sheet?.remove();
    audio?.hum(0);
    held.clear(); touchId = null;
    bar?.classList.add('off');
    sheet = el('div', 'sb-card');
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Saber training');
    const head = el('div', 'head');
    head.append(el('b', '', kind === 'pause' ? 'PAUSED' : 'SABER TRAINING'), el('small', '', visor ? 'Block the drone\'s bolts. Send one back into it for 3 points.' : 'Block the drone\'s bolts. Ten in a row earns the red visor.'));
    const sw = el('div', 'sws'), lv = el('div', 'lvs');
    for (const c of COLOURS) {
      const b = el('button', 'sw');
      b.dataset.id = c.id; b.style.background = c.swatch; b.setAttribute('aria-label', `${c.name} blade`); b.title = `${c.name} blade`;
      b.addEventListener('click', () => setColour(c.id));
      sw.append(b);
    }
    for (const g of GRADES) {
      const b = el('button', 'lv');
      b.dataset.id = g.id;
      b.append(el('span', '', g.name), el('small', '', `Best ${bestOf(g.id)}`));
      b.addEventListener('click', () => setLevel(g.id));
      lv.append(b);
    }
    const go = el('button', 'go'), quit = el('button', 'quit', 'Put it back'), acts = el('div', 'acts');
    go.addEventListener('click', begin);
    quit.addEventListener('click', () => api.exit());
    acts.append(go, quit);
    const lbl = (text, value) => { const l = el('div', 'lbl', text); if (value) l.append(el('span', 'value')); return l; };
    sheet.append(head, lbl('Blade', true), sw, lbl('Level'), lv, acts, el('p', 'note', coarse ? 'Drag to move the blade. Tap Light it to switch it on and off.' : 'Move the mouse to guard. Space lights it. C\u00a0changes color. Esc pauses.'));
    document.body.append(sheet);
    drawCard();
    go.focus({ preventScroll: true });
  }
  function drawCard() {
    if (!sheet) return;
    for (const b of sheet.querySelectorAll('.sw')) b.setAttribute('aria-pressed', String(b.dataset.id === colour.id));
    for (const b of sheet.querySelectorAll('.lv')) b.setAttribute('aria-pressed', String(b.dataset.id === grade.id));
    sheet.querySelector('.lbl .value').textContent = colour.name;
    // Paused at the grade it was playing, it carries on; a new grade starts a new run.
    sheet.querySelector('.go').textContent = card === 'pause' && grade === runGrade ? 'Resume' : 'Start';
  }
  function closeCard() {
    sheet?.remove(); sheet = null; card = null;
    document.body.classList.remove('sb-carded');
    bar?.classList.remove('off');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
  function begin() {
    if (!active || !card) return;
    if (card === 'start' || grade !== runGrade) {
      tr = newTraining((Math.random() * 1e9) | 1, bestOf(grade.id), grade.start);
      runGrade = grade; best = bestOf(grade.id); wasLevel = levelOf(0, grade.start);
      for (const b of bolts) { b.live = false; b.g.visible = false; }
    }
    closeCard();
    // Pressed before my hand is all the way up, it lights as it gets there.
    lightsUp = !lit;
    drawHud();
  }
  function pause() { if (active && !card) showCard('pause'); }
  function setColour(id) { pick(colourOf(id)); drawCard(); }
  function setLevel(id) { grade = gradeOf(id); store?.set('home.saber.level', grade.id); drawCard(); }

  const toPointer = e => { const p = pointerAt(e.clientX / innerWidth, e.clientY / innerHeight); pointer.x = p.x; pointer.y = p.y; };
  // The mouse guards wherever it is; a finger or pen only while it is the one that touched the picture.
  const onMove = e => { if (active && !card && (e.pointerType === 'mouse' || e.pointerId === touchId)) toPointer(e); };
  let touchId = null;
  const onDown = e => {
    if (!active || card) return;
    if (e.pointerType !== 'mouse') { touchId = e.pointerId; try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ } }
    toPointer(e);
    if (!lit && enterK >= 1) setLit(true);
  };
  const onUp = e => { if (e.pointerId === touchId) touchId = null; };
  const onBlur = () => held.clear();
  // A page put away in the middle of play is the pause.
  const onHide = () => { if (document.hidden) pause(); };
  function listen(on) {
    const f = on ? 'addEventListener' : 'removeEventListener';
    window[f]('pointermove', onMove);
    canvas[f]('pointerdown', onDown);
    window[f]('pointerup', onUp);
    window[f]('pointercancel', onUp);
    window[f]('blur', onBlur);
    document[f]('visibilitychange', onHide);
  }

  function fire(ev) {
    const b = bolts.find(x => !x.live);
    if (!b) return null;
    // On the blade you would hold for that aim, so every bolt can be blocked.
    const g = guard(ev.aim[0], ev.aim[1], view), { a, dir } = bladeEnds(g);
    tmp.set(a[0] + dir[0] * BLADE * ev.along, a[1] + dir[1] * BLADE * ev.along, a[2] + dir[2] * BLADE * ev.along);
    camera.localToWorld(tmp);
    const at = tmp.toArray();
    drone.eye.getWorldPosition(b.pos);
    b.vel.copy(tmp).sub(b.pos).normalize().multiplyScalar(ev.speed);
    b.live = true; b.back = false; b.home = false; b.age = 0; b.g.visible = true;
    flash = 1;
    audio?.bolt(b.pos);
    return at;
  }
  function burst(at, dir, n = 18) {
    for (let k = 0; k < n; k++) {
      const i = sparkNext; sparkNext = (sparkNext + 1) % SPARKS;
      sparkPos.set([at.x, at.y, at.z], i * 3);
      sparkVel.set([dir.x * 1.5 + (Math.random() - 0.5) * 3, dir.y * 1.5 + Math.random() * 2, dir.z * 1.5 + (Math.random() - 0.5) * 3], i * 3);
      sparkLife[i] = 0.25 + Math.random() * 0.3;
    }
    sparks.visible = true;
  }
  const bladeDir = new THREE.Vector3();
  // f, t: the bolt's step this frame, in the eye's space.
  function deflect(b, f, t) {
    const along = alongBlade(t, now.a, now.b), then = performance.now() / 1000 - PERFECT.ago;
    let old = null;
    for (const q of past) if (q.t <= then) old = q;
    const perfect = isPerfect(along, !!old && !meets(f, t, old, old).hit);
    bladeDir.copy(dirAt).transformDirection(camera.matrixWorld);
    const v = b.vel, alongV = bladeDir.clone().multiplyScalar(v.dot(bladeDir));
    v.sub(alongV).negate().add(alongV).multiplyScalar(1.5);
    v.add(tmp.set((Math.random() - 0.5), (Math.random() - 0.5) * 0.6, (Math.random() - 0.5)).multiplyScalar(v.length() * 0.35));
    const toDrone = tmp2.copy(dronePos).sub(b.pos).normalize();
    b.back = true; b.age = 0;
    b.home = homeNext || v.clone().normalize().dot(toDrone) > Math.cos(0.5);
    homeNext = false;
    burst(b.pos, v.clone().normalize());
    audio?.clash(b.pos);
    const n = blocked(tr);
    if (n > best) { best = n; store?.set(bestKey(runGrade.id), String(best)); }
    onEvent?.('streak', n);
    // The longest streak at any grade is what earns the red visor.
    let earned = false;
    if (progress && n > progress.best('saber')) {
      const got = progress.score('saber', n);
      if (got.length) onUnlock?.(got);
      if (got.includes('visor')) { visor = earned = true; }
    }
    const lvl = levelOf(tr.streak, tr.start);
    if (perfect) {
      tr.perfect++; slowLeft = SLOW.time;
      if (glare && !calm()) { glare.classList.remove('on'); void glare.offsetWidth; glare.classList.add('on'); }
    }
    if (earned) say('RED VISOR EARNED', true); else say(perfect ? 'PERFECT' : lvl > wasLevel ? 'FASTER' : 'BLOCKED');
    wasLevel = lvl;
    swingK = Math.max(swingK, 0.6);
    drawHud('streak');
  }
  function hurt(b) {
    b.live = false; b.g.visible = false;
    stung(tr); wasLevel = levelOf(0, tr.start);
    audio?.sting();
    shake = 1;
    if (sting) { sting.classList.add('on'); setTimeout(() => sting?.classList.remove('on'), 60); }
    say('STUNG');
    drawHud();
  }
  function stepBolts(dt) {
    camera.updateMatrixWorld();
    inv.copy(camera.matrixWorldInverse);
    for (const b of bolts) {
      if (!b.live) continue;
      b.age += dt;
      if (b.back && b.home) {
        const want = tmp.copy(dronePos).sub(b.pos);
        if (want.length() < 0.09) {
          b.live = false; b.g.visible = false;
          returned(tr); audio?.zap(b.pos); burst(b.pos, want.normalize().negate(), 28); flash = 1;
          droneWob.set(Math.random() - 0.5, 0.6, Math.random() - 0.5).multiplyScalar(0.6);
          say(`+${POINTS.back} RIGHT BACK AT IT`); drawHud('points');
          continue;
        }
        b.vel.lerp(want.normalize().multiplyScalar(b.vel.length()), Math.min(1, dt * 8));
      }
      const fromW = b.pos.clone();
      b.pos.addScaledVector(b.vel, dt);
      if (!b.back) {
        const f = fromW.applyMatrix4(inv).toArray(), t = tmp2.copy(b.pos).applyMatrix4(inv).toArray();
        if (litK > 0.85 && meets(f, t, was, now).hit) deflect(b, f, t);
        else if (t[2] > -0.3) { hurt(b); continue; }
      }
      if (b.age > 2.5 || b.pos.distanceTo(eyeAt) > 9) { b.live = false; b.g.visible = false; continue; }
      b.g.position.copy(b.pos);
      b.g.quaternion.setFromUnitVectors(UP, tmp.copy(b.vel).normalize());
    }
  }
  function stepSparks(dt) {
    if (!sparks.visible) return;
    let any = false;
    for (let i = 0; i < SPARKS; i++) {
      if (sparkLife[i] <= 0) { sparkPos[i * 3 + 1] = -100; continue; }
      sparkLife[i] -= dt; any = true;
      sparkVel[i * 3 + 1] -= 6 * dt;
      for (let k = 0; k < 3; k++) sparkPos[i * 3 + k] += sparkVel[i * 3 + k] * dt;
    }
    sparkGeo.attributes.position.needsUpdate = true;
    sparks.visible = any;
  }

  // dt: the game's own step (slowed in the slow moment, none while the card is up); t: the game's clock.
  function stepDrone(dt, t, roam) {
    if (flight) {
      flight.t = Math.min(flight.time, flight.t + dt);
      const w = wayAt(flight.legs, flight.t);
      dronePos.fromArray(w.p);
      // It changes size only in the open room, so it passes the gap under the lid at its own size.
      const g = w.leg < flight.free ? 0 : w.leg > flight.free ? 1 : w.k;
      drone.group.scale.setScalar(flight.s0 + ((flight.grow ? AWAY : 1) - flight.s0) * g);
      if (flight.t >= flight.time) { const done = flight.done; flight = null; done?.(); }
    } else if (roam) {
      // Kept narrow enough to stay on a phone's screen.
      if ((wanderT -= dt) <= 0) {
        wanderT = 1.2 + Math.random() * 1.4;
        const side = Math.min(0.7, view.tanX * AHEAD * 0.55);
        droneGoal.copy(station).add(tmp.set(0, (Math.random() - 0.5) * 0.5, 0)).addScaledVector(tmp2.set(-ahead.z, 0, ahead.x), (Math.random() * 2 - 1) * side);
      }
      dronePos.lerp(droneGoal, Math.min(1, dt * 1.6));
    }
    droneWob.multiplyScalar(Math.max(0, 1 - dt * 3));
    const hover = active || flight ? Math.sin(t * 2.3) * 0.012 * Math.min(1, (dronePos.y - home.y) / 0.05) : 0;
    drone.group.position.copy(dronePos).add(tmp.set(0, hover, 0));
    if (active || flight) {
      drone.group.lookAt(camera.position);
      drone.group.rotateX(droneWob.x); drone.group.rotateZ(droneWob.z + Math.sin(t * 1.7) * 0.06);
    }
    tellK = Math.max(0, tellK - dt * 1.6);
    flash = Math.max(0, flash - dt * 6);
    const k = 1 + 2.2 * tellK + 3 * flash;
    drone.lens.color.setRGB(1.2 * k, 0.55 * k, 0.1 * k);
  }
  // Out of the case and back in only through the gap the raised lid opens (pure/hatch.js).
  function flyTo(to, grow, done) {
    const legs = hatchWay(box, dronePos.toArray(), to.toArray());
    flight = { legs, time: wayTime(legs), free: legs.findIndex(l => l.free), t: 0, grow, done, s0: drone.group.scale.x };
  }

  // Recomputed each frame so the blade and the drone fit any screen shape.
  function shape() {
    view.tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); view.tanX = view.tanY * camera.aspect;
    if (hand.camera.fov !== camera.fov || hand.camera.aspect !== camera.aspect) { hand.camera.fov = camera.fov; hand.camera.aspect = camera.aspect; hand.camera.updateProjectionMatrix(); }
  }
  function stepBlade(dt, snap = false) {
    const k = dt > 0 ? dt : 0;
    if (held.size) {
      const sp = 1.8 * k;
      if (held.has('left')) pointer.x -= sp;
      if (held.has('right')) pointer.x += sp;
      if (held.has('up')) pointer.y += sp;
      if (held.has('down')) pointer.y -= sp;
      pointer.x = THREE.MathUtils.clamp(pointer.x, -1, 1); pointer.y = THREE.MathUtils.clamp(pointer.y, -1, 1);
    }
    const g = guard(pointer.x, pointer.y, view);
    handAt.lerp(tmp.fromArray(g.hand), snap ? 1 : Math.min(1, k * 26));
    dirAt.lerp(tmp.fromArray(g.dir), snap ? 1 : Math.min(1, k * 15)).normalize();
    litK = THREE.MathUtils.clamp(litK + (lit ? k / LIGHT_UP : -k / GO_OUT), 0, 1);
    was.a = now.a; was.b = now.b;
    const ends = bladeEnds({ hand: handAt.toArray(), dir: dirAt.toArray() }, litK);
    now.a = ends.a; now.b = ends.b;
    const sec = performance.now() / 1000;
    past.push({ t: sec, a: now.a, b: now.b });
    while (past.length && past[0].t < sec - 0.4) past.shift();
    const speed = k > 0 ? Math.hypot(now.b[0] - was.b[0], now.b[1] - was.b[1], now.b[2] - was.b[2]) / k : 0;
    const h = hum(litK > 0.9 ? speed : 0);
    swingK = Math.max(h.swing, swingK - k * 3);
    // Rises in from below so it reads as picked up.
    const rise = (1 - smooth(Math.min(1, enterK * 1.3))) * 0.35;
    saber.position.set(handAt.x, handAt.y - rise, handAt.z);
    saber.quaternion.setFromUnitVectors(UP, dirAt);
    const fl = 0.93 + 0.07 * Math.sin(sec * 37) * Math.sin(sec * 23.3);
    // A touch brighter while it shoots out, so the ignition reads.
    drawn.set(reachOf(litK), fl * (1 + 0.35 * swingK) * (lit ? 1 + 0.4 * (1 - litK) : 1), sec);
    M.crystal.color.setRGB(...colour.glow).multiplyScalar(0.35 + 1.5 * litK * fl);
    bladeLight.intensity = 0.25 * litK * fl;
    bladeLight.position.set(handAt.x + dirAt.x * 0.25, handAt.y + dirAt.y * 0.25, handAt.z + dirAt.z * 0.25);
    trailAt.unshift([now.a.map((v, i) => v + (now.b[i] - v) * 0.5), now.b.slice()]);
    if (trailAt.length > TRAIL) trailAt.pop();
    trail.visible = litK > 0.9 && swingK > 0.1 && trailAt.length > 2;
    if (trail.visible) {
      const tc = colour.glow;
      for (let i = 0; i < TRAIL; i++) {
        const [p, q] = trailAt[Math.min(i, trailAt.length - 1)], f = Math.pow(1 - i / (TRAIL - 1), 2.2) * swingK * 0.3;
        trailPos.set(p, i * 6); trailPos.set(q, i * 6 + 3);
        trailCol.set([0, 0, 0, f * tc[0], f * tc[1], f * tc[2]], i * 6);
      }
      trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.color.needsUpdate = true;
    }
    audio?.hum(active && !card && litK > 0.05 ? 0.16 * litK : 0, h);
  }

  const api = {
    get active() { return active; },
    get lit() { return lit; },
    get training() { return tr; },
    get best() { return best; },
    get colour() { return colour.id; },
    get grade() { return grade.id; },
    get card() { return card; },
    get blade() { return { a: now.a.slice(), b: now.b.slice(), k: litK }; },
    get drone() { return dronePos.clone(); },
    get box() { return box; },
    get knight() { return { removed: knight.removed, out: knight.out, root: knight.root }; },
    get bolts() { return bolts.filter(b => b.live).map(b => ({ pos: b.pos.clone(), back: b.back })); },
    // The card is up and nothing moves behind it: the room can hold still (the hold-still rule in main.js).
    get still() { return active && !!card && enterK >= 1 && !flight && knight.settled; },
    setColour, setLevel,
    enter() {
      if (active) return false;
      active = true; enterK = 0; lit = lightsUp = false; litK = 0; shake = 0; swingK = 0; slowLeft = 0; held.clear(); touchId = null;
      pointer.x = 0.25; pointer.y = -0.15;
      const g = guard(pointer.x, pointer.y, view);
      handAt.fromArray(g.hand); dirAt.fromArray(g.dir);
      runGrade = grade; best = bestOf(grade.id); wasLevel = levelOf(0, grade.start);
      tr = newTraining((Math.random() * 1e9) | 1, best, grade.start);
      visor = !!progress?.unlocked().includes('visor');
      reflect();
      from.p.copy(camera.position); from.q.copy(camera.quaternion);
      knight.setOut(true);
      for (const b of bolts) { b.live = false; b.g.visible = false; }
      showHud(); listen(true);
      showCard('start');
      flyTo(station, true);
      wanderT = 1.5; trailAt.length = 0; past.length = 0; hold = false;
      return true;
    },
    exit() {
      if (!active) return;
      active = false; card = null; lit = false; litK = 0; slowLeft = 0; held.clear();
      listen(false);
      for (const b of bolts) { b.live = false; b.g.visible = false; }
      audio?.hum(0);
      for (const e of [hud, bar, pop, sting, glare, sheet]) e?.remove();
      hud = bar = pop = sting = glare = sheet = lightBtn = null;
      document.body.classList.remove('sb-carded');
      flyTo(home, false, () => { if (!active) { knight.setOut(false); dronePos.copy(home); drone.group.position.copy(home); drone.group.lookAt(tmp.copy(home).add(new THREE.Vector3(1, 0, 0.6))); } });
      onExit?.();
    },
    key(e, down) {
      const c = e.code;
      if (card) {
        // On the card only these keys are the game's: Tab, Enter and Space are the card's own buttons.
        if (!down || e.repeat) return false;
        if (c === 'Escape' || c === 'KeyE') { api.exit(); return true; }
        if (c === 'KeyC') { setColour(nextColour(colour.id).id); return true; }
        return false;
      }
      const dirs = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
      if (dirs[c]) { if (down) held.add(dirs[c]); else held.delete(dirs[c]); return true; }
      if (!down || e.repeat) return c === 'Space' || c === 'KeyF';
      if (c === 'Escape') { pause(); return true; }
      if (c === 'KeyE') { api.exit(); return true; }
      if (c === 'KeyC') { setColour(nextColour(colour.id).id); return true; }
      if (c === 'Space' || c === 'KeyF') { if (enterK >= 1) setLit(!lit); return true; }
      return false;
    },
    pose(dt, lookAt) {
      enterK = Math.min(1, enterK + dt / GLIDE);
      if (lightsUp && enterK >= 1 && !card) { lightsUp = false; setLit(true); }
      const k = smooth(enterK);
      camera.position.lerpVectors(from.p, eyeAt, k);
      camera.quaternion.slerpQuaternions(from.q, facing, k);
      if (shake > 0) {
        shake = Math.max(0, shake - dt * 4);
        camera.rotateX((Math.random() - 0.5) * 0.03 * shake); camera.rotateY((Math.random() - 0.5) * 0.03 * shake);
      }
      lookAt.copy(camera.position).add(tmp.set(0, 0, -3).applyQuaternion(camera.quaternion));
    },
    // Held (its card up) through a new window size: the hand drawn at once at the new shape, where it would come to rest.
    fit() {
      shape();
      if (active) stepBlade(0, true);
    },
    tick(dt, t, eye) {
      const step = Math.min(dt, 0.05);
      shape();
      // The game runs on its own clock: held while the card is up, slowed in the slow moment. The hand never slows.
      const playing = active && !card, slow = slowStep(slowLeft, step), g = playing ? step * slow.scale : 0;
      slowLeft = playing ? slow.left : slowLeft;
      gameT += active ? g : step;
      stepDrone(playing ? g : step, gameT, playing);
      if (active) {
        stepBlade(step);
        if (playing && lit && litK >= 1 && enterK >= 1 && !flight && !hold) {
          for (const ev of stepTraining(tr, g)) {
            if (ev.type === 'tell') { tellK = 1; audio?.tell(dronePos); } else fire(ev);
          }
        }
      }
      if (!card) { stepBolts(g || step); stepSparks(g || step); }
      knight.tick(step, t, active ? null : eye);
      const near = !knight.out && eye && eye.distanceTo(knight.root.position) < 3;
      audio?.caseHum(near ? 0.05 : 0, near ? knight.saberAt() : null);
    },
    // For test/saber.js.
    get hand() { return { scene: hand.scene, camera: hand.camera, hilt, blade }; },
    get slow() { return slowLeft; },
    get clock() { return gameT; },
    point(x, y) { pointer.x = x; pointer.y = y; },
    hold(on) { hold = !!on; },
    // 'hit' at the blade, 'wide' of it, 'back' sent home to the drone, or 'at' a given aim and point along the blade.
    test(kind, aim, along = 0.6) {
      if (!active || !tr || card) return false;
      if (kind === 'back') homeNext = true;
      if (kind === 'at') return fire({ aim, along, speed: 3 });
      return !!fire({ aim: kind === 'wide' ? [pointer.x > 0 ? -0.85 : 0.85, -pointer.y] : [pointer.x, pointer.y], along: 0.6, speed: 3 });
    },
  };
  return api;
}
