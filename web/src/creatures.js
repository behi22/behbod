import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { piece, mesh, glow, sph, cyl, box, rbox, torus, PAINT } from './shapes.js';
import { b2t } from './engine.js';
import { firesideAt, byFire } from './pure/shahnameh.js';
import { MOODS, heart, arch, cross, holoNow, HOLO_TIME, HOLO_TEXT, NUDGE, makeNudge } from './pure/bh22.js';
import { makeMoments, MOMENTS, pickMoment, zoomiesBoost, lowPower } from './pure/moments.js';
import { TREE, inPocket, PIANO, SEATS, PEN, PLANTS, SCOPE, TOY, HOWL, STALK_HIT, SUN_SPOTS, STILL, AWAY, atTea, sunSpot, pawNotes } from './pure/residents.js';
import { vanTime } from './pure/calendar.js';
import { whenIdle } from './pure/slices.js';
import { prepare } from './range/room.js';
import { makeMoves } from './bh22moves.js';
import { wrap } from './pure/drive.js';
import { DANCE, JOY, PET, GREET, dance as danceAt, joy, petted, greeting, pourTea, offerTea, chat } from './pure/bh22acts.js';
import { planLanes, startLanes, workLanes } from './pure/bh22tools.js';
import { makeCharge } from './bh22charge.js';

// The loft's residents: BH-22 the droid, the mouse droid it chases, Pishi the tabby and white cat and Jessi the white
// Shih Tzu. They walk the same path grid I do and run small daily routines. BH-22's and the pets' bodies are models
// (bh22body.js, petbody.js) that load once the house is drawn; until then each is an empty frame.
const tb = v => [v.x, -v.z, v.y];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const V = new THREE.Vector3(), V2 = new THREE.Vector3();

// BH-22, the Hopper (his pick for step 5: B, in the near-black of the loading screen's robot): a rounded body with a
// glass face and dot-matrix eyes, an antenna, a thin teal light line, and two legs that end in wheels. About 40 cm tall.
// Its body arrives after the house is up (bh22body.js); until then these parts hold nothing but the glass of tea.
// `dome` is the upper body, which turns to look around; `eye` holds the eyes (squashed to blink); `rgb` is the
// light line's material; the wheels sit on the robot itself, so the body can tip while they stay on the floor.
const light = (r, g, b) => { const m = glow(r, g, b); m.userData.lamp = 'glow'; return m; };
function buildBH22() {
  const root = new THREE.Group(), body = new THREE.Group(), dome = new THREE.Group(), eye = new THREE.Group(), tip = new THREE.Group();
  root.add(body); body.add(dome); dome.add(eye, tip);
  dome.position.y = 0.17;
  eye.position.set(0, 0.075, 0.0725);
  tip.position.set(0.066, 0.206, -0.01);
  const wheels = [1, -1].map(s => { const w = new THREE.Group(); w.position.set(s * 0.083, 0.045, 0.004); root.add(w); return w; });
  const eyeMat = light(0.2, 1.03, 0.94);
  // The glass of tea it carries on its head.
  // A glass of tea, narrow in its middle, on a saucer with two lumps of sugar.
  const turned = pts => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 22);
  const cup = mesh([piece(turned([[0.0001, 0.006], [0.0165, 0.006], [0.0185, 0.012], [0.0155, 0.026], [0.0175, 0.041], [0.0195, 0.047], [0.0001, 0.047]]), '#a8481a'),
    piece(turned([[0.0195, 0.047], [0.0212, 0.0545], [0.0218, 0.0545], [0.0202, 0.047]]), '#e9ecec'),
    piece(turned([[0.0001, 0.002], [0.02, 0.002], [0.034, 0.007], [0.0345, 0.0082], [0.02, 0.0045], [0.0001, 0.0045]]), '#f1ede4'), piece(torus(0.0342, 0.0009, 6, 32), '#c79a3f', [0, 0.0078, 0], [Math.PI / 2, 0, 0]),
    ...[[0.026, 0.0045, 0.4], [0.0255, -0.0062, 1.1]].map(([x, z, a]) => piece(box(0.0075, 0.0055, 0.0075), '#fbfaf6', [x, 0.0092, z], [0, a, 0]))], PAINT, dome);
  cup.position.set(-0.03, 0.142, 0); cup.visible = false;
  return { root, body, dome, eye, round: [], eyeMat, eyeLit: eyeMat.color.clone(), tip, cup, wheels, rgb: light(0.24, 1.09, 1.0), tipMat: light(2.0, 1.65, 1.35), statusMat: light(2.2, 1.1, 0.12), legs: null };
}

// The mouse droid: a low black box on hidden wheels with a slanted nose, panelled sides, a ridged top deck, a small
// arm tucked under the nose and a blinking light, zipping about the floor.
function buildMouse() {
  const root = new THREE.Group();
  const K = '#1c1e22', P = '#3d424a', L = '#5c636e';
  mesh([
    piece(rbox(0.15, 0.06, 0.25, 0.012), K, [0, 0.05, -0.01]),
    // The nose slopes down to the front.
    piece(rbox(0.15, 0.045, 0.08, 0.01), K, [0, 0.07, 0.1], [0.42, 0, 0]),
    piece(rbox(0.12, 0.022, 0.16, 0.008), P, [0, 0.087, -0.03]),
    ...[-0.08, -0.04, 0, 0.04].map(z => piece(box(0.1, 0.006, 0.012), L, [0, 0.1, z - 0.03])),
    ...[-1, 1].flatMap(s => [
      piece(box(0.004, 0.034, 0.18), P, [s * 0.076, 0.05, -0.02]),
      piece(box(0.005, 0.01, 0.12), L, [s * 0.078, 0.06, -0.02]),
    ]),
    piece(box(0.04, 0.012, 0.03), L, [0, 0.03, 0.14]),
    piece(cyl(0.006, 0.006, 0.05, 8), L, [0, 0.03, 0.17], [Math.PI / 2, 0, 0]),
    ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => piece(cyl(0.018, 0.018, 0.014, 12), '#0b0c0e', [sx * 0.066, 0.018, sz * 0.08], [0, 0, Math.PI / 2])),
  ], PAINT, root);
  const light = new THREE.Mesh(box(0.016, 0.008, 0.008), glow(3, 0.4, 0.2));
  light.position.set(0.045, 0.1, 0.06); root.add(light);
  return { root, light };
}

// The poses a pet can ease into on top of walking, sitting and sleeping (see pure/petpose.js): `up` lifts the head
// (a yawn, a howl).
const POSES = ['bow', 'paw', 'roll', 'beg', 'groom', 'lean', 'blink', 'up'];

// Pishi the tabby and white cat and Jessi the Shih Tzu in her puppy cut: their bodies (petbody.js) arrive after the
// house is up; until then `root` holds nothing. `mouth` is where she carries the ball and the toy.
function petShell() {
  const root = new THREE.Group(), mouth = new THREE.Object3D();
  mouth.position.set(0, 0.25, 0.25);
  root.add(mouth);
  return { root, mouth, body: null };
}

let shadowTex = null;
function blob(scene, r) {
  if (!shadowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    shadowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1; scene.add(m);
  return m;
}

// A speech bubble over a head. `quiet` bubbles (snoring, purring) are dark and small.
function bubble(parent, y) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 112;
  const g = c.getContext('2d'), tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(0.5, 0.22, 1); sp.position.y = y; sp.visible = false; sp.renderOrder = 6;
  parent.add(sp);
  let until = 0;
  return {
    say(text, t, dur = 2.8, quiet = false) {
      g.clearRect(0, 0, 256, 112);
      // A line too long for the bubble is set smaller to fit, never squeezed.
      g.font = '600 38px system-ui, sans-serif';
      const full = g.measureText(text).width;
      if (full > 222) g.font = `600 ${Math.floor(38 * 222 / full)}px system-ui, sans-serif`;
      const w = Math.min(244, g.measureText(text).width + 44), x = (256 - w) / 2;
      g.fillStyle = quiet ? 'rgba(18,22,30,.8)' : 'rgba(250,250,248,.95)';
      g.beginPath();
      if (g.roundRect) g.roundRect(x, 6, w, 74, 30); else g.rect(x, 6, w, 74);
      g.moveTo(116, 79); g.lineTo(128, 104); g.lineTo(142, 79);
      g.fill();
      g.fillStyle = quiet ? '#cfe9ff' : '#141820'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, 128, 44);
      tex.needsUpdate = true; until = t + dur; sp.visible = true;
    },
    tick(t) { const left = until - t; sp.visible = left > 0; if (sp.visible) sp.material.opacity = Math.min(1, left * 2.5); },
    hide() { until = 0; sp.visible = false; },
  };
}

// BH-22's tips, in order, one each time you talk to it.
const TIPS = [
  'Beep. Welcome in. Walk up to anything glowing and press E.',
  'Sit by the fire and I will tell you a story from the Shahnameh.',
  'The red book in the library is not a book.',
  'Press G to flip your hood, O for the wardrobe.',
  'Three stars on a stage at the range unlocks the gold kit.',
  'Sit at the desk and type help. Pishi may join you.',
  'Jessi loves the ball. Press E next to her.',
  'Look through the telescope on the balcony. Something is up there.',
  'I chase the mouse droid. I have not caught it yet.',
];
const WORDS = ['beep', 'boop', 'bwee!', 'brrt', 'dweet', 'bip bip'];

// `fx` is the audio module's effects (positioned in the room); without it the simple synth tones stand in.
// `findPath(from, to)` resolves to a path or null (planned off the main thread); `clear(from, to)` says whether a straight
// line between two points stays on walkable floor.
// `fan`: where BH-22 stands to switch the desk fan on (Blender axes) and the fan itself (three's); `holo` shows its rare
// hologram on the first chat (?holo). `house`: the piano (its notes), and what is going on: music(), 'piano' or 'record'
// or null; sun(), the sun's direction while its beams shine in, or null; dark() and clear(), the sky outside; about(),
// whether the about page has been read. Each frame's `ctx.free`: I am out in the house with nothing open.
export function makeCreatures(scene, meta, { findPath, clear, groundAt, sound, fx, keyboard, onEvent = () => {}, toast = () => {}, fan = null, holo = false, house = {}, renderer = null, camera = null, adopt = () => {} }) {
  const P = meta.points, agents = [], waits = [], lastPlayer = new THREE.Vector3();
  const items = Object.fromEntries(['bh22', 'pishi', 'jessi'].map(id => [id, { id, r: 1.1, label: '', x: 0, y: 0, z: 0 }]));
  // Pressing E takes turns through each one's things to do, so a visit is never the same thing twice running.
  const TURNS = { pishi: ['pet', 'play', 'treat'], jessi: ['fetch', 'pet', 'trick'], bh22: ['talk', 'pet', 'play'] };
  const LABELS = {
    pishi: { pet: 'Pet Pishi', play: 'Play with Pishi', treat: 'Give Pishi a treat' },
    jessi: { fetch: 'Throw the ball for Jessi', pet: 'Pet Jessi', trick: 'Ask Jessi for a trick' },
    bh22: { talk: 'Talk to BH-22', pet: 'Pet BH-22', play: 'Play with BH-22' },
  };
  const turnAt = { pishi: 0, jessi: 0, bh22: 0 };
  // Up on the sill or the tree, Pishi can only be petted.
  const actionFor = id => (id === 'pishi' && !pishi.onFloor ? 'pet' : TURNS[id][turnAt[id] % TURNS[id].length]);
  let now = 0, lastMode = 'walk', lastCtx = null, playerSpeed = 0;
  // One showy moment at a time across all three (see pure/moments.js): `cur` is the one running, its resident and the
  // states that belong to it; it ends as soon as that resident is doing something else.
  const moments = makeMoments();
  let cur = null;
  // Vancouver's hour, read twice a minute at most (`hourPin` holds it for the tests).
  let hourPin = null, hourAt = -99, hourVal = 12;
  function hourNow() {
    if (hourPin !== null) return hourPin;
    if (now - hourAt > 30 || now < hourAt) { hourAt = now; const v = vanTime(new Date()); hourVal = v.h + v.min / 60; }
    return hourVal;
  }
  // Checked every frame, so no new array or list each time.
  const me2 = [0, 0], SLEEPS = ['perch', 'sunnap', 'seat'];
  const teaNow = p => { me2[0] = p.x; me2[1] = -p.z; return atTea(me2); };
  const blip = (fn, a, player) => { if (!player || a.pos.distanceTo(player) < 9) fn(a.pos); };
  let purring = 0;
  const sfx = {
    chirp: p => { if (fx) { fx.bh22(pick(['', 'curious', 'curious']), p); return; } const n = 2 + Math.floor(rnd(0, 3)); for (let i = 0; i < n; i++) { const f = rnd(1400, 3000); sound.tone(f, f * rnd(0.6, 1.7), 0.07, 0.04, i * 0.09); } },
    alert: p => (fx ? fx.bh22('alert', p) : sfx.chirp(p)),
    word: (w, p) => (fx ? fx.bh22Word(w, p) : sfx.chirp(p)),
    purr: p => { if (fx) { fx.purr(true, p); purring = now + 2.6; return; } for (let i = 0; i < 6; i++) sound.burst(90, 3, 0.22, 0.12, i * 0.26); },
    bark: p => { if (fx) { fx.woof(p); return; } sound.tone(640, 380, 0.09, 0.07, 0, 'sawtooth'); sound.tone(720, 420, 0.08, 0.05, 0.17, 'sawtooth'); },
    meow: p => { if (fx) { fx.meow(p); return; } sound.tone(620, 900, 0.22, 0.035, 0, 'triangle'); sound.tone(900, 560, 0.3, 0.035, 0.2, 'triangle'); },
    squeak: p => (fx ? fx.mouse(p) : sound.tone(3200, 4400, 0.05, 0.02, 0, 'square')),
    hiss: () => sound.burst(5200, 0.6, 0.45, 0.07),
  };

  function agent(model, speed, headY, shadowR) {
    const a = { ...model, pos: new THREE.Vector3(), facing: 0, speed, base: speed, route: [], then: null, pending: null, hop: null, hailed: 0,
      moving: false, state: '', timer: 0, phase: 0, sitK: 0, sleepK: 0, epoch: 0, onFloor: true, bub: bubble(model.root, headY), shadow: blob(scene, shadowR),
      pose: Object.fromEntries(POSES.map(k => [k, 0])), want: {} };
    scene.add(model.root); agents.push(a);
    return a;
  }
  function place(a, p) { a.pos.copy(p); a.route = []; a.hop = null; a.then = null; a.epoch++; }
  // Paths are planned off the main thread; the answer arrives a frame or two later and is dropped if the resident has
  // been given something else to do in the meantime. From the cat tree's pocket, which the walk grid cannot plan from,
  // Pishi first walks straight out through the gap.
  function goTo(a, target, then) {
    if (a === pishi && a.onFloor && !a.hop && inPocket(tb(a.pos))) {
      const epoch = ++a.epoch;
      a.pending = null; a.route = [b2t(...TREE.gap), b2t(...TREE.reach)];
      a.then = () => { if (a.epoch === epoch) plan(a, target, then); };
      return;
    }
    plan(a, target, then);
  }
  function plan(a, target, then) {
    a.route = []; a.hop = null; a.then = null;
    const epoch = ++a.epoch;
    a.pending = true;
    findPath(tb(a.pos), target).then(p => {
      if (a.epoch !== epoch) return;
      a.pending = null;
      if (!p) { then?.(false); return; }
      a.route = p.slice(1).map(q => b2t(...q)); a.then = then; a.onFloor = true;
      if (!a.route.length) { a.then = null; then?.(true); }
    });
  }
  function hop(a, to, then, dur = 0.45, h = 0.22, walk = false) { a.route = []; a.pending = null; a.epoch++; a.hop = { a: a.pos.clone(), b: to.clone(), k: 0, dur, h, then, walk }; a.onFloor = false; }
  function hops(a, list, then) { if (!list.length) { then?.(); return; } hop(a, list[0], () => hops(a, list.slice(1), then)); }
  function wait(a, sec, fn) { waits.push({ a, epoch: a.epoch, at: now + sec, fn }); }
  function turn(a, dx, dz, dt, k = 10) {
    if (Math.abs(dx) + Math.abs(dz) < 1e-5) return;
    let d = Math.atan2(dx, dz) - a.facing; d = Math.atan2(Math.sin(d), Math.cos(d));
    a.facing += d * Math.min(1, dt * k);
  }
  function move(a, dt) {
    if (a === r2) { botMoves.tick(dt, now); return; }
    if (now < a.hailed && (a === pishi ? pishiFree() : jessiFree())) { a.moving = false; faceTo(a, r2.pos, dt); return; }
    if (a.hop) {
      const h = a.hop;
      h.k = Math.min(1, h.k + dt / h.dur);
      a.pos.lerpVectors(h.a, h.b, h.k); a.pos.y += Math.sin(Math.PI * h.k) * h.h;
      turn(a, h.b.x - h.a.x, h.b.z - h.a.z, dt, 14);
      a.moving = h.walk;
      if (h.k >= 1) { a.hop = null; a.pos.copy(h.b); h.then?.(); }
      return;
    }
    const next = a.route[0];
    if (!next) { a.moving = false; return; }
    const dx = next.x - a.pos.x, dz = next.z - a.pos.z, len = Math.hypot(dx, dz), s = a.speed * dt;
    if (len <= s) {
      a.pos.x = next.x; a.pos.z = next.z; a.route.shift();
      if (!a.route.length) { a.pos.y = groundAt(a.pos.x, a.pos.z, a.pos.y); a.moving = false; const t = a.then; a.then = null; t?.(true); return; }
    } else { a.pos.x += dx / len * s; a.pos.z += dz / len * s; }
    turn(a, dx, dz, dt);
    a.pos.y = groundAt(a.pos.x, a.pos.z, a.pos.y);
    a.moving = true;
  }
  const faceTo = (a, p, dt) => (a === r2 ? botMoves.face(p) : turn(a, p.x - a.pos.x, p.z - a.pos.z, dt, 6));

  // Hearts that float up when someone is happy.
  const heartTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.fillStyle = '#ff5a7a';
    g.beginPath(); g.moveTo(32, 56); g.bezierCurveTo(2, 34, 10, 6, 32, 22); g.bezierCurveTo(54, 6, 62, 34, 32, 56); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const hearts = Array.from({ length: 8 }, () => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false }));
    s.scale.setScalar(0.09); s.visible = false; s.renderOrder = 6; scene.add(s);
    return { s, t0: -9, base: new THREE.Vector3(), dx: 0 };
  });
  function love(at) {
    let n = 0;
    for (const h of hearts) if (n < 3 && now - h.t0 > 1.8) { h.t0 = now + n * 0.25; h.base.copy(at); h.dx = rnd(-0.12, 0.12); n++; }
  }

  // ---------- BH-22 ----------
  const DOCK_R = 0.302, DOCK_TOP = 0.0396;
  const r2 = agent(buildBH22(), 0.9, 0.5, 0.15);
  const dock = b2t(...P.bh22_dock);
  place(r2, dock); r2.facing = Math.PI / 2; r2.state = 'dock'; r2.timer = rnd(12, 22); r2.chaseCool = 20; r2.stops = 0; r2.dockT = 5;
  // How it drives and holds itself. Its dock's plate is a little higher than the floor; the doors open for it.
  const doors = new Set(meta.doors.map(d => d.collider));
  const onPets = [];
  const botMoves = makeMoves(r2, {
    ground: (x, z, y) => (Math.hypot(x - dock.x, z - dock.z) < DOCK_R ? Math.max(DOCK_TOP, groundAt(x, z, y)) : groundAt(x, z, y)),
    solid: meta.colliders.filter(c => !doors.has(c.name)).map(c => ({ x0: c.min[0], x1: c.max[0], z0: -c.max[1], z1: -c.min[1], y0: c.min[2], y1: c.max[2] })),
    others: () => { onPets.length = 0; for (const a of [pishi, jessi]) if (a.onFloor && Math.abs(a.pos.y - r2.pos.y) < 0.3) onPets.push(a.pos); return onPets; },
  });
  const charge = makeCharge(r2, scene, new THREE.Vector3(dock.x, DOCK_TOP, dock.z));
  let tipAt = 0;
  const nudge = makeNudge();

  // Its moods show in its eyes. Each mood's eyes are made the first time they are needed: flat shapes in the eyes' own
  // glow, where the round eyes were.
  const moodEyes = {};
  function eyesFor(kind) {
    if (moodEyes[kind]) return moodEyes[kind];
    const outlines = kind === 'hearts' ? [heart()] : kind === 'arcs' ? [arch()] : cross(), geos = [];
    for (const s of [-1, 1]) for (const o of outlines) geos.push(new THREE.ShapeGeometry(new THREE.Shape(o.map(([x, y]) => new THREE.Vector2(x, y)))).translate(s * 0.03, 0, 0.0025));
    const m = new THREE.Mesh(mergeGeometries(geos), r2.eyeMat);
    for (const g of geos) g.dispose();
    m.visible = false; r2.eye.add(m);
    return (moodEyes[kind] = m);
  }
  let mood = null, moodUntil = 0, bumpAt = -99, touchAt = 0, fondAt = -99;
  // Resting or on its rounds: free to drop what it is doing for something new.
  const FREE = ['dock', 'pause', 'patrol', 'visit', 'home'];
  function feel(name, time) {
    if (!MOODS[name]) return;
    mood = name; moodUntil = now + (time ?? MOODS[name].time);
  }
  function tickMood() {
    if (mood && now >= moodUntil) {
      mood = null;
      if (r2.state !== 'petted' && r2.state !== 'play') r2.eyeMat.color.copy(r2.eyeLit);
    }
    const m = mood && MOODS[mood];
    for (const e of r2.round) e.visible = !m;
    for (const [k, e] of Object.entries(moodEyes)) e.visible = !!m && k === m.eyes;
    if (!m) return;
    eyesFor(m.eyes).visible = true;
    botMoves.act.lids = 1;
    if (m.colour) r2.eyeMat.color.setRGB(...m.colour);
    else if (r2.state !== 'petted' && r2.state !== 'play') r2.eyeMat.color.copy(r2.eyeLit);
  }

  // Now and then, instead of a tip, it plays a recorded message as a small hologram over its head (see pure/bh22.js).
  let holoSp = null, holoT = -1, holoShown = false, talks = 0;
  const later = typeof requestIdleCallback === 'function' ? f => requestIdleCallback(f, { timeout: 2500 }) : f => setTimeout(f, 1200);
  function holoSprite() {
    const c = document.createElement('canvas'), W = 512, H = 384;
    c.width = W; c.height = H;
    const g = c.getContext('2d'), ink = a => `rgba(150,225,255,${a})`;
    // The beam up from its head, then the picture: a panel with scan lines, the heading and the message.
    const beam = g.createLinearGradient(0, H, 0, 250);
    beam.addColorStop(0, ink(0.35)); beam.addColorStop(1, ink(0.05));
    g.fillStyle = beam; g.beginPath(); g.moveTo(W / 2 - 5, H); g.lineTo(W / 2 + 5, H); g.lineTo(W - 44, 250); g.lineTo(44, 250); g.closePath(); g.fill();
    g.beginPath();
    if (g.roundRect) g.roundRect(24, 24, W - 48, 226, 18); else g.rect(24, 24, W - 48, 226);
    g.fillStyle = ink(0.14); g.fill();
    g.strokeStyle = ink(0.85); g.lineWidth = 3; g.stroke();
    g.fillStyle = ink(0.08);
    for (let y = 30; y < 246; y += 5) g.fillRect(28, y, W - 56, 2);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = ink(0.9); g.font = "600 25px 'JetBrains Mono', ui-monospace, monospace";
    g.fillText(HOLO_TEXT.head, W / 2, 66, W - 80);
    g.fillStyle = '#e4f7ff'; g.font = '600 36px system-ui, sans-serif';
    HOLO_TEXT.lines.forEach((l, i) => g.fillText(l, W / 2, 130 + i * 52, W - 80));
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    mat.userData.lamp = 'glow';
    const sp = new THREE.Sprite(mat);
    sp.name = 'bh22_hologram';
    sp.center.set(0.5, 0); sp.scale.set(0.6, 0.45, 1); sp.position.y = 0.395; sp.renderOrder = 7; sp.visible = false;
    r2.root.add(sp);
    return sp;
  }
  // The glass rides level on its head all the way.
  function tickTea(dt) {
    botMoves.act.level = true;
    if (!r2.cup.visible || r2.moving) return;
    const t = (r2.funT += dt);
    if (r2.offered) { faceTo(r2, lastPlayer, dt); offerTea(t, botMoves.act); } else pourTea(t, botMoves.act);
  }
  function hologram() {
    holoShown = true;
    holoSp ||= holoSprite();
    holoT = 0;
    r2.bub.hide();
    feel('love', HOLO_TIME);
    sfx.word('hello', r2.pos);
    toast(`BH-22 plays a message: ${HOLO_TEXT.lines.join(' ')}`);
  }
  function tickHolo(dt) {
    if (holoT < 0) return;
    holoT += dt;
    const left = HOLO_TIME - holoT;
    if (left <= 0) { holoT = -1; holoSp.visible = false; return; }
    holoSp.visible = true;
    // A line of light widens over its head and opens into the picture; it flickers now and then like an old recording, and
    // closes to a line again at the end.
    const ease = k => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); }, wide = ease(holoT / 0.28) * ease(left / 0.2), open = ease((holoT - 0.2) / 0.45) * ease((left - 0.15) / 0.35), flick = Math.sin(now * 47) * Math.sin(now * 13.3) > 0.92 ? 0.45 : 1;
    holoSp.material.opacity = Math.min(1, wide * 1.4) * flick * (0.92 + 0.05 * Math.sin(now * 9)) * (1 + 0.8 * (1 - open));
    holoSp.scale.set(0.6 * (0.04 + 0.96 * wide), 0.45 * (0.03 + 0.97 * open), 1);
    holoSp.position.y = 0.395 + Math.sin(now * 2.2) * 0.006;
  }

  // While the PC is busy it goes over to the desk and switches the fan on with its antenna.
  let fanMiss = -99;
  function toFan() {
    endR2Fun();
    r2.state = 'fan'; r2.cup.visible = false; r2.speed = 1.2;
    goTo(r2, fan.spot, ok => {
      if (!ok) { r2.state = 'pause'; r2.timer = 1; r2.speed = r2.base; fanMiss = now; return; }
      // The walk grid keeps clear of the desk, so it rolls the last bit straight on.
      r2.route = [b2t(...fan.spot)]; r2.then = () => { Object.assign(r2, { state: 'fanOn', timer: 1.8, funT: 0, switched: false, speed: r2.base }); };
    });
  }
  function tickFanOn(dt, ctx) {
    faceTo(r2, fan.at, dt);
    r2.funT += dt;
    r2.tip.scale.setScalar(r2.funT > 0.55 && r2.funT < 0.95 ? 1.8 : 1);
    if (r2.funT >= 0.7 && !r2.switched) {
      r2.switched = true;
      // Switched off by hand while it was on its way, or the PC long quiet by now: it leaves the fan as it is.
      if (ctx.fanCall) { onEvent('fan'); r2.bub.say('fan on', now); feel('happy', 2); } else r2.bub.say('all cool', now);
      blip(sfx.chirp, r2, ctx.player);
    }
    if ((r2.timer -= dt) > 0) return;
    r2.tip.scale.setScalar(1);
    r2.state = 'pause'; r2.timer = 2; r2.stops = Math.min(r2.stops, 1);
  }
  // Home: in front of its dock it turns its back to it, looks over its shoulder, backs up to the plate, hops on and sits down.
  const DOCK_EDGE = DOCK_R + 0.055;
  function tickHome(dt) {
    const act = botMoves.act;
    // Something in its way behind it: it leaves it for now and tries again in a moment.
    if (r2.docking && r2.docking !== 'on' && (r2.timer -= dt) < 0) { r2.state = 'pause'; r2.timer = 3; return; }
    if (r2.docking === 'round') {
      botMoves.head(Math.PI / 2);
      if (Math.abs(wrap(r2.facing - Math.PI / 2)) < 0.05) r2.docking = 'back';
    } else if (r2.docking === 'back') {
      act.headYaw = 0.75; act.headPitch = 0.1; act.pitch = 0.04;
      if (botMoves.backUp({ x: dock.x + DOCK_EDGE, z: dock.z }, Math.PI / 2) && Math.abs(botMoves.bot.v) < 0.03) {
        r2.docking = 'on';
        botMoves.jump(-(r2.pos.x - dock.x), 0.03, () => { if (r2.state !== 'home') return; r2.state = 'dock'; r2.timer = rnd(30, 50); r2.dockT = 0; blip(sfx.chirp, r2, lastPlayer); });
      }
    }
  }
  // On its dock: down onto its contacts with a little shuffle, then still, breathing with the charge.
  function tickDock(dt) {
    const act = botMoves.act, t = (r2.dockT += dt), down = Math.min(1, t / 0.9), night = lowPower(hourNow());
    botMoves.head(Math.PI / 2);
    act.y = -0.034 * down * down * (3 - 2 * down) + 0.0016 * Math.sin(t * (night ? 1.37 : 1.96));
    act.pitch = -0.05 * down; act.hz = 2.2;
    if (t < 1.1) act.roll = 0.05 * Math.sin(t * 17) * (1 - t / 1.1);
    if (night) act.headPitch = 0.14;
  }
  const STOPS = [meta.spots.lounge, meta.spots.window, meta.spots.desk, [14.6, 9.4, 0], [16.0, 8.9, 0], [9.0, 3.6, 0], [2.6, 2.4, 0], [12.0, 12.0, 0]].filter(Boolean);
  function r2Next() {
    if (r2.stops-- <= 0) {
      r2.state = 'home';
      r2.docking = '';
      goTo(r2, [P.bh22_dock[0] + 0.8, P.bh22_dock[1], 0], ok => { r2.timer = ok ? 15 : 3; if (ok) r2.docking = 'round'; else r2.state = 'pause'; });
      return;
    }
    r2.state = 'patrol';
    if (Math.random() < 0.3 && jessi.onFloor) { callOn(jessi); return; }
    goTo(r2, pick(STOPS), ok => {
      r2.state = 'pause'; r2.timer = ok ? rnd(3, 6) : 0.5;
      if (ok) { r2.bub.say(pick(WORDS), now); blip(sfx.chirp, r2, lastPlayer); }
    });
  }
  // A visit: over to where Jessi is, wherever she wanders off to in the meantime, and it stops short of her.
  function callOn(pet) { r2.state = 'visit'; r2.timer = 25; r2.repath = 0; r2.pal = pet; }
  function tickVisit(dt) {
    const pet = r2.pal;
    if (!pet.onFloor || (r2.timer -= dt) < 0) { r2Fresh(); r2.state = 'pause'; r2.timer = 1; return; }
    if (r2.pos.distanceTo(pet.pos) < GREET.near + 0.08) { greet(pet); return; }
    if ((r2.repath -= dt) < 0) { r2.repath = 1.2; goTo(r2, tb(pet.pos), null); }
  }
  // Saying hi: the pet stops and turns to it, it comes down to the pet's height, and Jessi woofs back. On its dock it stays put
  // and only its head turns.
  function greet(pet) {
    const docked = r2.state === 'dock';
    r2Fresh();
    Object.assign(r2, { state: 'greet', pal: pet, funT: 0, docked, hearts: false });
    if (pet === pishi ? pishiFree() : jessiFree()) pet.hailed = now + GREET.time;
    r2.bub.say(pet === pishi ? 'hi Pishi' : 'hi Jessi', now); blip(sfx.chirp, r2, lastPlayer);
    if (pet === jessi && jessi.state !== 'nap') wait(jessi, 1.1, () => { jessi.bub.say('woof!', now); blip(sfx.bark, jessi, lastPlayer); });
  }
  function tickGreet(dt) {
    const pet = r2.pal, act = botMoves.act, t = (r2.funT += dt);
    if (r2.docked) act.headYaw = Math.max(-1, Math.min(1, wrap(Math.atan2(pet.pos.x - r2.pos.x, pet.pos.z - r2.pos.z) - r2.facing)));
    else botMoves.face(pet.pos);
    greeting(t, act);
    if (r2.docked) act.y = -0.034;
    if (!r2.hearts && t > GREET.heart) { r2.hearts = true; feel('love'); }
    if (t < GREET.time) return;
    fondAt = now;
    if (r2.docked) { r2.state = 'dock'; r2.timer = rnd(8, 16); r2.dockT = 2; return; }
    r2.state = 'pause'; r2.timer = 2;
    makeWay(pet);
  }
  // Whether the walk grid reaches a place: there are pockets it would fit into and then find no way out of.
  const onGrid = (x, z, y) => clear([x, -z, y], [x + 0.01, -z, y]);
  // Its part in a game of tag: after `pet` till it is right behind her, or off to wherever is farthest from her till she has
  // caught it. `done(true)` at the touch, `done(false)` when `time` runs out first.
  function tag(pet, chasing, time, done) {
    r2Fresh();
    Object.assign(r2, { state: 'tag', pal: pet, chasing, timer: time, repath: 0, tagged: done, speed: 1.35 });
    r2.bub.say(chasing ? 'got you!' : 'catch me!', now, 1.4);
  }
  function tickTag(dt) {
    const pet = r2.pal, near = pet.onFloor && r2.pos.distanceTo(pet.pos) < 0.5, done = r2.tagged;
    if (near || !pet.onFloor || (r2.timer -= dt) < 0) { r2Fresh(); r2.state = 'pause'; r2.timer = 1; feel(near && r2.chasing ? 'happy' : 'love', 1.4); done?.(near); return; }
    if ((r2.repath -= dt) > 0) return;
    r2.repath = r2.chasing ? 0.5 : 2.2;
    if (r2.chasing) { goTo(r2, tb(pet.pos), null); return; }
    // A place she is not between: far from her, and nearer to it than to her.
    const score = p => { const q = b2t(...p); return pet.pos.distanceTo(q) - 0.6 * r2.pos.distanceTo(q); };
    goTo(r2, STOPS.filter(p => r2.pos.distanceTo(b2t(...p)) > 1).reduce((a, b) => (score(b) > score(a) ? b : a)), null);
  }
  // A pet that means to walk right where it stands: it rolls out of her way, and she waits for that.
  function makeWay(pet) {
    const to = pet.route[0];
    if (!to || !pet.onFloor) return;
    const dx = to.x - pet.pos.x, dz = to.z - pet.pos.z, len = Math.hypot(dx, dz) || 1, px = r2.pos.x - pet.pos.x, pz = r2.pos.z - pet.pos.z;
    const on = (px * dx + pz * dz) / len, side = (px * dz - pz * dx) / len;
    if (on < 0 || on > len + 0.3 || Math.abs(side) > 0.36) return;
    for (const k of side < 0 ? [-1, 1] : [1, -1]) {
      const x = r2.pos.x + (dz * (k * 0.5 - side) + dx * 0.15) / len, z = r2.pos.z + (dz * 0.15 - dx * (k * 0.5 - side)) / len;
      if (!onGrid(x, z, r2.pos.y) || !botMoves.open(r2.pos.x, r2.pos.z, x, z, 0.13) || Math.abs(groundAt(x, z, r2.pos.y) - r2.pos.y) > 0.02) continue;
      pet.hailed = now + 2.2;
      r2.route = [new THREE.Vector3(x, r2.pos.y, z)]; r2.then = () => { pet.hailed = 0; };
      return;
    }
  }
  function bringTea(stand) {
    if (!FREE.includes(r2.state) || r2.state === 'home') return;
    r2.state = 'tea'; r2.offered = false;
    const giveUp = () => { r2.cup.visible = false; r2.speed = r2.base; r2.state = 'pause'; r2.timer = 1; r2.stops = 1; };
    goTo(r2, [14.6, 9.4, 0], ok => {
      if (!ok) { giveUp(); return; }
      r2.cup.visible = true; r2.speed = 0.6; r2.funT = 0; r2.bub.say('pouring', now);
      // Only a glass that reaches me counts: if I have stood up or it cannot get there, it takes the tea back.
      wait(r2, 2, () => goTo(r2, stand, ok2 => {
        if (!ok2 || lastMode !== 'sit' || r2.pos.distanceTo(lastPlayer) > 2.5) { r2.bub.say('oh', now); giveUp(); return; }
        r2.funT = 0; r2.offered = true;
        r2.bub.say('tea!', now); blip(sfx.chirp, r2);
        toast('BH-22 brought you a glass of tea.'); onEvent('tea');
        // By the fire, the tea comes with a story.
        wait(r2, 2.5, () => (nearFire(lastPlayer) ? tellStory() : giveUp()));
      }));
    });
  }
  // Visits are counted in the browser so each one starts with a different story.
  let visit = 0, told = 0, storyEarn = false;
  try { visit = (parseInt(localStorage.getItem('home.bh22.visit'), 10) || 0) + 1; localStorage.setItem('home.bh22.visit', String(visit)); } catch (e) { visit = Math.floor(Math.random() * 60); }
  const nearFire = p => byFire(p.x, -p.z, p.y);
  const STORY_LINE = 4.8;
  // Asked for, it counts as saying hi once it ends, however it ends: the achievement's note would cover its first line.
  function tellStory(earn = false) {
    endR2Fun();
    const lines = firesideAt(visit, told++);
    r2.state = 'story'; r2.timer = lines.length * STORY_LINE + 0.5; r2.route = []; r2.pending = null; r2.epoch++;
    r2.cup.visible = false; r2.speed = r2.base;
    r2.bub.say('story time', now); sfx.word('hello', r2.pos);
    lines.forEach((l, i) => wait(r2, i * STORY_LINE, () => { if (r2.state === 'story') toast(`BH-22: ${i ? '' : 'A story from the Shahnameh. '}${l}`); }));
    storyEarn ||= earn;
  }
  // Sitting down by the fire calls it over to tell one.
  function comeTell(stand) {
    if (!FREE.includes(r2.state)) return;
    r2.state = 'toStory';
    goTo(r2, stand, ok => {
      if (!ok || lastMode !== 'sit' || r2.pos.distanceTo(lastPlayer) > 2.5) { r2.state = 'pause'; r2.timer = 1; return; }
      tellStory();
    });
  }
  // The about page never opened: it rolls over to me, stops short, says psst, and the lane says where to read it.
  function comeNudge() {
    r2Fresh();
    r2.state = 'nudge'; r2.timer = 20; r2.repath = 0; r2.speed = 1.4;
  }
  function tickNudge(dt, ctx) {
    // Busy with something now, read it on my own, or out of reach too long: it leaves it for later.
    if (!ctx.free || house.about?.() || (r2.timer -= dt) < 0) { r2Fresh(); r2.state = 'pause'; r2.timer = 1; return; }
    if (Math.hypot(ctx.player.x - r2.pos.x, ctx.player.z - r2.pos.z) < 1.8 && Math.abs(ctx.player.y - r2.pos.y) < 0.6) {
      r2Fresh();
      r2.state = 'talk'; r2.timer = 3.5;
      r2.bub.say(NUDGE.say, now); blip(sfx.chirp, r2, ctx.player);
      wait(r2, 0.8, () => { if (r2.state === 'talk') { sfx.word('behbod', r2.pos); feel('love', 2.5); } });
      toast('BH-22: ' + NUDGE.line);
      nudge.done();
      return;
    }
    if ((r2.repath -= dt) < 0) { r2.repath = 1; goTo(r2, tb(ctx.player), null); }
  }
  // Ends a pet or a play early or on time: its eye colour goes back to normal.
  function endR2Fun() {
    if (r2.eyeWas !== undefined) { r2.eyeMat.color.copy(r2.eyeLit); r2.eyeWas = undefined; }
    r2.tip.scale.setScalar(1);
  }
  function r2Fun(kind) {
    endR2Fun();
    r2.route = []; r2.pending = null; r2.epoch++;
    r2.cup.visible = false; r2.speed = r2.base;
    Object.assign(r2, { state: kind === 'pet' ? 'petted' : 'play', timer: kind === 'pet' ? PET.time : JOY.time, funT: 0, jumps: 0, eyeWas: true });
    feel('happy', kind === 'pet' ? PET.shiver : r2.timer);
    r2.bub.say(kind === 'pet' ? '<3' : 'dance!', now);
    sfx.word(kind === 'pet' ? 'yay' : pick(['yay', 'behbod']), r2.pos);
  }
  function tickR2Fun(dt, ctx) {
    const t = (r2.funT += dt);
    if (r2.state === 'petted') {
      // Its eyes shut happily under the hand, then hearts.
      faceTo(r2, ctx.player, dt);
      petted(t, botMoves.act);
      r2.eyeMat.color.set('#ff5a9a');
      if (t > PET.shiver && mood !== 'love') { feel('love', 2); love(V.copy(r2.pos).setY(r2.pos.y + 0.45)); }
    } else {
      // Its lights run through the colours.
      faceTo(r2, ctx.player, dt);
      joy(t, botMoves.act);
      if (t > JOY.jumps[r2.jumps]) { r2.jumps++; botMoves.jump(0, r2.jumps > 2 ? 0.05 : 0.09); }
      r2.eyeMat.color.setHSL((t * 0.8) % 1, 0.9, 0.6);
    }
    if ((r2.timer -= dt) > 0) return;
    endR2Fun();
    if (r2.state === 'play') { love(r2.pos.clone().add(new THREE.Vector3(0, 0.45, 0))); r2.bub.say('again?', now); }
    r2.state = 'pause'; r2.timer = 1.5;
  }
  // ---------- BH-22's moments ----------
  // Every errand starts clean: no pet or play left over, no walk or tea in hand.
  function r2Fresh() { endR2Fun(); r2.route = []; r2.then = null; r2.pending = null; r2.epoch++; r2.cup.visible = false; r2.speed = r2.base; }
  // Music on: it dances (pure/bh22acts.js), its eyes running through the colours.
  function dance() {
    r2Fresh();
    Object.assign(r2, { state: 'dance', timer: DANCE.time, funT: 0, jumps: 0, eyeWas: true });
    r2.bub.say('dance!', now); blip(p => sfx.word('yay', p), r2, lastPlayer);
  }
  function tickDance(dt) {
    const f = (r2.funT += dt);
    faceTo(r2, lastPlayer, dt);
    danceAt(f, botMoves.act);
    if (f > DANCE.jumps[r2.jumps]) { r2.jumps++; botMoves.jump(0, 0.05); }
    r2.eyeMat.color.setHSL((f * 0.5) % 1, 0.9, 0.6);
    if ((r2.timer -= dt) > 0) return;
    endR2Fun(); r2.state = 'pause'; r2.timer = 1.5;
  }
  // Pishi's zoomies race past: a jump back, x x for a moment.
  function r2Startle() {
    r2Fresh();
    r2.state = 'startle'; r2.timer = 1.6; feel('dizzy', 1.6);
    r2.bub.say('!?', now); blip(sfx.alert, r2, lastPlayer);
    const back = V.set(-Math.sin(r2.facing), 0, -Math.cos(r2.facing)).multiplyScalar(0.18).add(r2.pos);
    botMoves.jump(Math.abs(groundAt(back.x, back.z, r2.pos.y) - r2.pos.y) < 0.02 && botMoves.clearOf(back.x, back.z, r2.pos.y, 0.14) > 0 ? -0.18 : 0, 0.07);
  }
  // Vacuuming: it finds a clear bit of floor nearby, its floor tool comes out of its belly, it works the floor lane by lane,
  // and the tool goes away again.
  let job = null;
  // Too tight where it is, it goes to the nearest of these first.
  const OPEN = [[14, 9, 0], [8, 6, 0], [2.6, 2.4, 0], [17, 3.6, 0.45]];
  const lanesHere = () => { const y = r2.pos.y; return planLanes({ x: r2.pos.x, z: r2.pos.z, yaw: r2.facing }, (x, z) => Math.abs(groundAt(x, z, y) - y) < 0.02 && botMoves.clearOf(x, z, y, 0.24) > 0 && onGrid(x, z, y)); };
  function vacuum() {
    r2Fresh();
    if (!r2.vacuum) { r2.state = 'pause'; r2.timer = 1; return; }
    const plan = lanesHere();
    job = { plan, at: 'face' };
    Object.assign(r2, { state: 'vacuum', humAt: 0 });
    r2.bub.say('tidy time', now);
    if (plan) return;
    job.at = 'go';
    goTo(r2, OPEN.reduce((a, b) => (r2.pos.distanceTo(b2t(...b)) < r2.pos.distanceTo(b2t(...a)) ? b : a)), ok => {
      if (r2.state !== 'vacuum') return;
      job.plan = ok && lanesHere(); job.at = 'face';
      if (!job.plan) { r2.state = 'pause'; r2.timer = 1; }
    });
  }
  function tickVacuum(dt) {
    if (job.at === 'go') return;
    const act = botMoves.act;
    act.headYaw = 0; act.headPitch = 0.1;
    if (job.at === 'face') {
      // Square to its first lane, then the tool comes out as it leans back to make room for it.
      botMoves.head(job.plan.yaw);
      if (botMoves.off(V.set(r2.pos.x + Math.sin(job.plan.yaw), 0, r2.pos.z + Math.cos(job.plan.yaw))) < 0.05) job.at = 'out';
      return;
    }
    if (job.at === 'out') {
      r2.vacuum.want = 1; act.v = 0;
      act.pitch = -0.07; act.y = -0.006;
      if (r2.vacuum.k < 1) return;
      Object.assign(job, { at: 'work', lanes: startLanes(job.plan, r2.pos) });
    }
    if (job.at === 'work') {
      if (fx?.hum && (r2.humAt -= dt) < 0) { r2.humAt = 0.45; blip(fx.hum, r2, lastPlayer); }
      act.pitch = 0.03;
      // With someone riding on it, it goes low, level and slow.
      if (r2.rider) { act.y = -0.02; act.pitch = 0; act.level = true; }
      const more = workLanes(job.lanes, botMoves.bot, r2.rider ? 0.24 : 0.36, act);
      // Someone in its way for long: it calls it done.
      job.held = Math.abs(botMoves.bot.v) < 0.01 && Math.abs(botMoves.bot.w) < 0.05 ? (job.held || 0) + dt : 0;
      if (more && job.held < 6) return;
      job.at = 'away'; r2.vacuum.want = 0;
    }
    act.v = 0; act.pitch = -0.05; act.headPitch = 0;
    if (r2.vacuum.k > 0) return;
    r2.state = 'pause'; r2.timer = 2; r2.bub.say('all clean', now); feel('happy', 1.6);
  }
  function stopVacuum() { if (r2.vacuum) r2.vacuum.want = 0; }
  // Watering a plant: up to its pot, the hose out of its head, over the rim and down to the soil, a drink, and away again.
  // The pots' places are the house's own (its colliders), so a plant that moves is found where it stands.
  const POTS = PLANTS.map(p => { const c = meta.colliders.find(k => k.name === p.name); return { ...p, pot: [(c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, p.floor] }; });
  const HOSE_AT = 0.42;
  function water() {
    r2Fresh();
    if (!r2.hose) { r2.state = 'pause'; r2.timer = 1; return; }
    const plant = POTS.reduce((b, p) => (r2.pos.distanceTo(b2t(...p.pot)) < r2.pos.distanceTo(b2t(...b.pot)) ? p : b));
    Object.assign(r2, { state: 'water', plant, potAt: b2t(...plant.pot), waterT: -1 });
    // Its words come before and after: a bubble over its head would hide the hose.
    r2.bub.say('thirsty?', now, 1.6);
    goTo(r2, plant.pot, ok => {
      if (r2.state !== 'water') return;
      if (!ok) { r2.state = 'pause'; r2.timer = 1; return; }
      // The walk grid keeps clear of the pot, so it rolls the last bit straight up to it.
      const pot = r2.potAt, d = V.copy(r2.pos).sub(pot).setY(0).normalize();
      r2.route = [pot.clone().addScaledVector(d, HOSE_AT).setY(r2.pos.y)];
      r2.then = there => {
        if (!there) { r2.state = 'pause'; r2.timer = 1; return; }
        // The water lands on the soil, a hand's breadth inside the rim on its own side.
        d.copy(r2.pos).sub(pot).setY(0).normalize();
        const soil = pot.clone().addScaledVector(d, plant.r - 0.055); soil.y = pot.y + plant.soil;
        r2.hose.aim(soil, pot.y + plant.soil + 0.03);
        r2.waterT = 0; r2.hose.want = 1;
      };
    });
  }
  function tickWater(dt) {
    if (r2.waterT < 0) return;
    const act = botMoves.act;
    faceTo(r2, r2.potAt, dt);
    act.headYaw = 0; act.headPitch = -0.2; act.pitch = -0.04;
    if (r2.hose.want && r2.hose.out < 1) { act.y = -0.008; return; }
    const t = (r2.waterT += dt);
    if (t < 2.8) {
      if (!r2.hose.pouring) { r2.hose.pouring = true; fx?.pour?.(r2.pos); }
      // It bobs with each gulp.
      act.y = -0.006 - 0.006 * Math.sin(t * 9); act.headRoll = 0.06 * Math.sin(t * 2.2);
      return;
    }
    r2.hose.pouring = false; r2.hose.want = 0;
    if (r2.hose.out > 0) return;
    stopWater(); r2.state = 'pause'; r2.timer = 2; feel('happy', 1.6); r2.bub.say('all better', now, 1.8);
  }
  function stopWater() { if (r2.hose) Object.assign(r2.hose, { want: 0, pouring: false }); r2.waterT = -1; }
  // A clear night: out to the telescope on the balcony, looking up a while.
  const SCOPE_LOOK = b2t(...SCOPE.look);
  function stargaze() {
    r2Fresh();
    Object.assign(r2, { state: 'scope', atScope: false });
    goTo(r2, SCOPE.stand, ok => {
      if (r2.state !== 'scope') return;
      if (!ok) { r2.state = 'pause'; r2.timer = 1; return; }
      Object.assign(r2, { atScope: true, timer: 11 });
      r2.bub.say('stars!', now); blip(sfx.chirp, r2, lastPlayer);
    });
  }
  function tickScope(dt) {
    if (!r2.atScope) return;
    faceTo(r2, SCOPE_LOOK, dt);
    if ((r2.timer -= dt) > 0) return;
    r2.atScope = false; r2.state = 'pause'; r2.timer = 2; r2.stops = Math.min(r2.stops, 1);
  }
  // The pen Pishi knocked off: it rolls over, picks it up and puts it back on the desk.
  function r2Pen() {
    r2Fresh();
    Object.assign(r2, { state: 'pen', penT: -1 });
    // The errand is the knock's last part, so it holds the slot, taking it back if the knock ended before BH-22 was free.
    if (!cur) moments.force('knock', now);
    cur = { id: 'knock', a: r2, states: ['pen'] };
    r2.bub.say('!', now); blip(sfx.chirp, r2, lastPlayer);
    goTo(r2, PEN.reach, ok => {
      if (r2.state !== 'pen') return;
      if (!ok) { penHome(); r2.state = 'pause'; r2.timer = 1; return; }
      r2.route = [b2t(...PEN.pick)];
      r2.then = () => { penSt.at = 'carry'; r2.penT = 0; r2.bub.say('got it', now); };
    });
  }
  function tickR2Pen(dt) {
    if (r2.penT < 0) return;
    faceTo(r2, V.set(PEN_HOME.x, r2.pos.y, PEN_HOME.z), dt);
    const t = (r2.penT += dt);
    r2.tip.scale.setScalar(t > 0.8 && t < 1.3 ? 1.8 : 1);
    if (t > 1 && penSt.at === 'carry') penThrow();
    if (t < 2.4) return;
    r2.tip.scale.setScalar(1);
    r2.bub.say('there', now); blip(sfx.chirp, r2, lastPlayer);
    r2.state = 'pause'; r2.timer = 2; r2.stops = Math.min(r2.stops, 1);
  }
  function tickR2(dt, ctx) {
    if (storyEarn && r2.state !== 'story') { storyEarn = false; onEvent('bh22'); }
    r2.chaseCool -= dt;
    // In goal for penalties: square to the spot, sliding and hopping across the goal mouth to where it guessed.
    if (r2.state === 'keeper' && r2.keep) {
      const k = r2.keep;
      botMoves.act.free = true;
      turn(r2, k.face.x - r2.pos.x, k.face.z - r2.pos.z, dt, 6);
      r2.pos.x = k.at.x;
      r2.pos.z += (k.at.z - k.dy - r2.pos.z) * Math.min(1, dt * (k.dive ? 12 : 4));
      k.dive = Math.max(0, k.dive - dt);
      r2.pos.y = k.at.y + Math.sin(Math.PI * Math.min(1, k.dive ? (0.45 - k.dive) / 0.45 : 1)) * k.hop;
      botMoves.act.roll = k.dive ? Math.sign(k.dy) * 0.45 : 0; botMoves.act.hz = 4;
      return;
    }
    // It looks up at the fan while it switches it on, and at the sky through the telescope; it reels for a moment when
    // walked into.
    if (r2.state === 'fanOn' || r2.atScope) botMoves.act.headPitch = -0.42;
    const reel = now - bumpAt;
    if (reel < 0.7) { botMoves.act.roll = Math.sin(reel * 20) * 0.22 * (1 - reel / 0.7); botMoves.act.hz = 8; }
    if (r2.state === 'dock' && !r2.moving) tickDock(dt); else r2.dockT = 0;
    if (r2.state === 'home') tickHome(dt);
    if (r2.state === 'dock' && (r2.timer -= dt) < 0) {
      // Low on power at night, it mostly stays docked.
      if (lowPower(hourNow()) && Math.random() < 0.8) r2.timer = rnd(40, 70);
      else { r2.stops = 2 + Math.floor(rnd(0, 3)); r2Next(); }
    }
    else if (r2.state === 'pause' && (r2.timer -= dt) < 0) r2Next();
    else if (r2.state === 'petted' || r2.state === 'play') tickR2Fun(dt, ctx);
    else if (r2.state === 'visit') tickVisit(dt);
    else if (r2.state === 'greet') tickGreet(dt);
    else if (r2.state === 'tag') tickTag(dt);
    else if (r2.state === 'tea') tickTea(dt);
    else if (r2.state === 'fanOn') tickFanOn(dt, ctx);
    else if (r2.state === 'dance') tickDance(dt);
    else if (r2.state === 'pen') tickR2Pen(dt);
    else if (r2.state === 'vacuum') tickVacuum(dt);
    else if (r2.state === 'water') tickWater(dt);
    else if (r2.state === 'scope') tickScope(dt);
    else if (r2.state === 'nudge') tickNudge(dt, ctx);
    else if (r2.state === 'startle') { if ((r2.timer -= dt) < 0) { r2.state = 'pause'; r2.timer = 1.5; } }
    else if (r2.state === 'story') {
      faceTo(r2, ctx.player, dt);
      // Walking off ends the story; the lines not yet told are dropped.
      if ((r2.timer -= dt) < 0 || r2.pos.distanceTo(ctx.player) > 5) { r2.state = 'pause'; r2.timer = 2; }
    } else if (r2.state === 'talk') {
      faceTo(r2, ctx.player, dt);
      // Its message needs a steady hand; a word comes with a nod.
      if (holoT >= 0) { botMoves.act.y = -0.03; botMoves.act.headPitch = -0.1; } else chat(3.5 - r2.timer, botMoves.act);
      if ((r2.timer -= dt) < 0) { r2.state = 'pause'; r2.timer = 1; }
    } else if (r2.state === 'chase') {
      if ((r2.timer -= dt) < 0) { r2.state = 'pause'; r2.timer = 2; r2.speed = r2.base; r2.bub.say('next time', now); feel('dizzy'); }
      else if ((r2.repath -= dt) < 0) { r2.repath = 0.9; goTo(r2, tb(mouse.pos), null); }
    }
    // It goes after the mouse droid whenever it gets close.
    if ((r2.state === 'pause' || r2.state === 'patrol') && r2.chaseCool < 0 && r2.pos.distanceTo(mouse.pos) < 2.5 && Math.abs(r2.pos.y - mouse.pos.y) < 0.3) {
      r2.state = 'chase'; r2.timer = 6; r2.repath = 0; r2.speed = 1.5; r2.chaseCool = 60; mouse.flee = 6;
      r2.bub.say('!!', now); blip(sfx.alert, r2, ctx.player);
    }
    if (fan && ctx.fanCall && FREE.includes(r2.state) && now - fanMiss > 20) toFan();
    // Walked into, it says so, x x; only if I am still moving a moment after the touch, so walking up to say hello is none.
    const moving = playerSpeed > 1.3 && playerSpeed < 12;
    if (!touchAt && moving && now - bumpAt > 4 && Math.hypot(ctx.player.x - r2.pos.x, ctx.player.z - r2.pos.z) < 0.3 && Math.abs(ctx.player.y - r2.pos.y) < 0.6) touchAt = now;
    if (touchAt && now - touchAt > 0.25) {
      touchAt = 0;
      if (moving && [...FREE, 'talk', 'fan', 'chase'].includes(r2.state)) { bumpAt = now; feel('dizzy'); r2.bub.say('oof!', now); blip(p => (fx ? fx.bh22('sad', p) : sfx.chirp(p)), r2, ctx.player); }
    }
    // Resting, it is glad of Pishi or Jessi coming by.
    if ((r2.state === 'dock' || r2.state === 'pause') && now - fondAt > 40) {
      const near = a => a.onFloor && within(a, r2.pos, 1) && clear(tb(r2.pos), tb(a.pos)), who = near(pishi) ? pishi : near(jessi) ? jessi : null;
      if (who) greet(who);
    }
    if (r2.state === 'pause' && !r2.moving) for (const a of [pishi, jessi]) if (a.moving && within(a, r2.pos, 0.9) && now > a.hailed) makeWay(a);
  }

  // ---------- the mouse droid ----------
  const mouse = agent(buildMouse(), 1.1, 0.3, 0.12);
  place(mouse, b2t(2.2, 6.4, 0)); mouse.state = 'wait'; mouse.timer = 4; mouse.flee = 0;
  const FLOOR = [];
  for (let x = 1.5; x < 21; x += 1.6) for (let y = 1.5; y < 14.4; y += 1.6) FLOOR.push([x, y, 0]);
  function tickMouse(dt, ctx) {
    mouse.flee -= dt;
    const scared = mouse.flee > 0 || mouse.pos.distanceTo(ctx.player) < 1.1;
    mouse.speed = scared ? 2.1 : 1.1;
    if (mouse.state === 'wait' && ((mouse.timer -= dt) < 0 || scared)) {
      mouse.state = 'zip';
      blip(sfx.squeak, mouse, ctx.player);
      goTo(mouse, pick(FLOOR), () => { mouse.state = 'wait'; mouse.timer = rnd(1.5, 5); });
    }
    mouse.light.visible = (now * 3) % 1 > 0.4;
  }

  // ---------- Pishi ----------
  const pishi = agent(petShell(), 0.75, 0.48, 0.16);
  const catWindow = b2t(...P.cat_window), windowFloor = [5.4, 13.9, 0];
  place(pishi, catWindow); pishi.facing = Math.PI; pishi.state = 'window'; pishi.timer = rnd(40, 70); pishi.onFloor = false; pishi.puffK = 0;
  // Up the cat tree's three decks, along the wall shelves, to the perch over the fire.
  const treeFoot = b2t(...TREE.foot);
  const climbUp = [[0.8, 14.05, 0.625], [0.88, 14.2, 1.225], [0.72, 14.05, 1.825]].map(p => b2t(...p));
  const walkUp = [...climbUp, ...meta.catwalk.slice(1).map(p => b2t(...p))];
  const WANDER = [meta.spots.lounge, [3.0, 13.0, 0], [11.5, 11.0, 0], [10.6, 11.6, 0], [6.6, 6.4, 0], [14.0, 10.5, 0]].filter(Boolean);
  let deskT = 0, keysTip = false, deskRoll = null, lastKeys = -1e9;
  const deskFloor = () => [P.chair[0] - 0.3, P.chair[1] - 0.8, P.chair[2]];
  // To the cat tree's foot: the walk grid takes her as far as it can, and she walks the last bit straight.
  function toTree(then) {
    goTo(pishi, TREE.reach, ok => {
      if (!ok) { then(false); return; }
      pishi.route = [b2t(...TREE.gap), treeFoot.clone()]; pishi.then = () => then(true);
    });
  }
  function pishiNext() {
    pishi.speed = pishi.base;
    // On a clear morning she may pick a patch of sun by the glass for her nap instead.
    const spot = sunSpot(house.sun?.());
    if (spot && Math.random() < 0.6 && moments.start('sunnap', now)) { sunNap(spot); return; }
    const r = Math.random();
    if (r < 0.35) {
      pishi.state = 'towindow';
      goTo(pishi, windowFloor, ok => ok ? hop(pishi, catWindow, () => { pishi.state = 'window'; pishi.timer = rnd(40, 80); pishi.facing = Math.PI; }, 0.5, 0.3) : pishiNext());
    } else if (r < 0.65) {
      pishi.state = 'climb';
      toTree(ok => ok ? hops(pishi, walkUp, () => { pishi.state = 'perch'; pishi.timer = rnd(50, 90); }) : pishiNext());
    } else {
      pishi.state = 'wander';
      goTo(pishi, pick(WANDER), () => { pishi.state = 'sit'; pishi.timer = rnd(5, 10); });
    }
  }
  function pishiDown(list, then) { pishi.state = 'down'; hops(pishi, list, then); }
  // The feather wand: a stick in my hand, a cord, and a feather she stalks, pounces on and bats at.
  const wandLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: '#d8c6a4' }));
  const feather = mesh([piece(sph(0.02, 8, 6), '#ff7aa8', [0, 0, 0], [0, 0, 0], [0.6, 0.6, 2.2]), piece(sph(0.016, 8, 6), '#3ee6c4', [0.012, 0.006, -0.02], [0.4, 0, 0], [0.6, 0.6, 2])], PAINT);
  const treat = mesh([piece(sph(0.014, 8, 6), '#8a5a2c', [0, 0, 0], [0, 0, 0], [1.3, 0.7, 1])], PAINT);
  wandLine.frustumCulled = false;
  wandLine.visible = feather.visible = treat.visible = false;
  scene.add(wandLine, feather, treat);
  const PLAY_T = 4.5, TREAT_T = 3.4;
  const stopPishi = () => { pishi.route = []; pishi.pending = null; pishi.epoch++; };
  // Each new thing she does starts clean: no wand or treat left out, no pose held over from the last one.
  function freshPishi() {
    wandLine.visible = feather.visible = treat.visible = false;
    for (const k of POSES) pishi.want[k] = 0;
    pishi.blinkOff = pishi.leanOff = pishi.groomUntil = 0;
    pishi.wiggle = 0; pishi.after = null;
  }
  function pishiPlay(ctx) {
    stopPishi(); freshPishi();
    Object.assign(pishi, { state: 'play', timer: PLAY_T, pounced: false });
    faceTo(pishi, ctx.player, 1);
    wandLine.visible = feather.visible = true;
    pishi.bub.say('!', now);
  }
  function tickPishiPlay(dt, ctx) {
    const t = PLAY_T - pishi.timer, toMe = ctx.player.clone().sub(pishi.pos).setY(0).normalize();
    const at = pishi.pos.clone().addScaledVector(toMe, pishi.pounced ? 0.12 : 0.3).setY(pishi.pos.y + 0.06 + Math.abs(Math.sin(now * 6)) * 0.12);
    feather.position.copy(at); feather.rotation.y = now * 3;
    const hand = ctx.player.clone().addScaledVector(toMe, -0.25).setY(ctx.player.y + 0.95), tip = hand.clone().lerp(at, 0.55).setY(hand.y + 0.12);
    const pa = wandLine.geometry.attributes.position;
    pa.setXYZ(0, hand.x, hand.y, hand.z); pa.setXYZ(1, tip.x, tip.y, tip.z); pa.setXYZ(2, at.x, at.y, at.z); pa.needsUpdate = true;
    faceTo(pishi, at, dt);
    // Crouched low and watching, then the pounce, then batting at it with a paw.
    pishi.want.bow = t < 1.3 ? 1 : 0;
    if (t > 1.3 && !pishi.pounced && !pishi.hop) { pishi.pounced = true; hop(pishi, pishi.pos.clone().addScaledVector(toMe, 0.18), null, 0.3, 0.15); pishi.bub.say('mrrp!', now); }
    pishi.want.paw = t > 1.8 && t < 3.9 ? 1 : 0;
    if ((pishi.timer -= dt) > 0) return;
    wandLine.visible = feather.visible = false;
    pishi.want.paw = pishi.want.bow = 0;
    pishi.state = 'sit'; pishi.timer = 3;
    love(pishi.pos.clone().add(new THREE.Vector3(0, 0.4, 0)));
    onEvent('pishi');
  }
  function pishiTreat(ctx) {
    stopPishi(); freshPishi();
    Object.assign(pishi, { state: 'treat', timer: TREAT_T });
    faceTo(pishi, ctx.player, 1);
    const toMe = ctx.player.clone().sub(pishi.pos).setY(0).normalize();
    treat.position.copy(pishi.pos).addScaledVector(toMe, 0.16).setY(pishi.pos.y + 0.012);
    treat.visible = true;
    pishi.bub.say('?', now);
  }
  function tickPishiTreat(dt) {
    const t = TREAT_T - pishi.timer;
    // A sniff, then head down to eat it, then a happy meow and a slow blink.
    pishi.want.bow = t > 0.6 && t < 2.6 ? 0.55 : 0;
    if (t > 2.3) treat.visible = false;
    if ((pishi.timer -= dt) > 0) return;
    pishi.state = 'sit'; pishi.timer = 4;
    pishi.want.blink = 0.85; pishi.blinkOff = now + 1.6;
    love(pishi.pos.clone().add(new THREE.Vector3(0, 0.4, 0)));
    pishi.bub.say('mrow!', now); blip(sfx.meow, pishi);
  }
  // Called by the treat jar: down from wherever she is, then a trot over to `spot` (Blender axes) and a treat there.
  function pishiCome(spot) {
    if (pishi.hop || ['keys', 'todesk', 'flee', 'down', 'totreat', 'treat', 'keywalk', 'knock', 'stretch'].includes(pishi.state)) return false;
    const from = pishi.state;
    stopPishi(); freshPishi();
    pishi.bub.say('!', now);
    const go = () => {
      pishi.state = 'totreat'; pishi.speed = 1.3;
      goTo(pishi, spot, ok => { pishi.speed = pishi.base; if (ok && lastCtx) pishiTreat(lastCtx); else pishiNext(); });
    };
    const land = () => { pishi.onFloor = true; go(); };
    // The jump down is part of her way to the treat.
    pishi.state = 'totreat';
    if (from === 'window' || from === 'chatter') hop(pishi, b2t(...windowFloor), land);
    else if (from === 'seat') hop(pishi, floorAt(SEATS[pishi.seat].reach), land);
    else if (from === 'perch') hops(pishi, [...walkUp].reverse().slice(1).concat(treeFoot.clone()), land);
    else if (from === 'treesit') hops(pishi, [climbUp[0], treeFoot.clone()], land);
    else go();
    return true;
  }
  function pishiShoo() {
    if (pishi.state !== 'keys') return false;
    pishi.bub.say('mrrow', now); blip(sfx.meow, pishi);
    pishiDown([b2t(...deskFloor())], () => { pishi.onFloor = true; pishi.pos.y = groundAt(pishi.pos.x, pishi.pos.z, pishi.pos.y + 0.1); pishiNext(); });
    return true;
  }
  // ---------- Pishi's moments ----------
  // After a nap: a long stretch, front paws out and her back end up, then a yawn. Then `then`.
  const STRETCH_T = 2.6;
  function stretchThen(then) {
    stopPishi(); freshPishi();
    Object.assign(pishi, { state: 'stretch', timer: STRETCH_T, after: then, yawned: false });
  }
  function tickStretch(dt) {
    const t = STRETCH_T - pishi.timer;
    pishi.want.bow = t < 1.3 ? 1 : 0;
    pishi.want.up = t > 1.3 && t < 2.4 ? 1 : 0;
    if (t > 1.35 && !pishi.yawned) { pishi.yawned = true; pishi.bub.say('*yawn*', now, 1.6, true); }
    if ((pishi.timer -= dt) > 0) return;
    pishi.want.bow = pishi.want.up = 0;
    const then = pishi.after;
    pishi.after = null;
    then?.();
  }
  // A clear morning: a nap in a patch of sun on the floor by the glass.
  function sunNap(spot) {
    stopPishi(); freshPishi();
    pishi.state = 'tosun';
    goTo(pishi, spot, ok => {
      if (pishi.state !== 'tosun') return;
      if (!ok) { pishiNext(); return; }
      Object.assign(pishi, { state: 'sunnap', timer: rnd(60, 100), zz: 3 });
    });
  }
  // Across the piano keys: up on the bench, onto the keys at the top end, a careful walk down them (each paw a real
  // note, softly) and off the bench at the other end.
  const floorAt = p => { const v = b2t(...p); v.y = groundAt(v.x, v.z, v.y + 0.3); return v; };
  const noteOffs = [];
  function paw(x) {
    if (!house.piano) return;
    for (const m of pawNotes(x, Math.random())) { house.piano.noteOn(m, rnd(0.16, 0.28)); noteOffs.push({ m, at: now + 0.4 }); }
  }
  function keyWalk() {
    stopPishi(); freshPishi();
    pishi.state = 'topiano';
    goTo(pishi, PIANO.reach, ok => {
      if (pishi.state !== 'topiano') return;
      if (!ok || sat(lastCtx, 'bench')) { pishiNext(); return; }
      pishi.state = 'keywalk';
      const k = PIANO.keys, xs = [];
      for (let x = k.x1 - 0.08; x > k.x0 + 0.06; x -= 0.14) xs.push(x);
      const step = i => {
        if (pishi.state !== 'keywalk') return;
        if (i < xs.length) { hop(pishi, b2t(xs[i], k.y, k.z), () => { paw(xs[i]); step(i + 1); }, i ? 0.3 : 0.4, i ? 0.03 : 0.15, i > 0); return; }
        hop(pishi, b2t(...PIANO.benchW), () => hop(pishi, floorAt(PIANO.off), () => { pishi.onFloor = true; pishiNext(); }, 0.4, 0.15), 0.35, 0.08);
      };
      hop(pishi, b2t(...PIANO.bench), () => step(0), 0.45, 0.25);
    });
  }
  // At the window: birds or a plane go by, and she chatters at them, jaw going, tail twitching, a soft "ek ek".
  function chatter() {
    Object.assign(pishi, { state: 'chatter', windowLeft: Math.max(pishi.timer, 12), timer: 4.5 });
    pishi.bub.say('ek ek', now, 2.4, true);
    blip(p => (fx?.chatter ? fx.chatter(p) : sound.tone(1900, 1500, 0.05, 0.012, 0, 'triangle')), pishi, lastPlayer);
  }
  // She takes the desk chair or the piano bench for a nap, and hops off when I come to sit there.
  const sat = (ctx, which) => { const s = SEATS[which].seat; return Math.hypot(ctx.player.x - s[0], -ctx.player.z - s[1]) < 0.9 || (which === 'chair' && ctx.mode === 'desk'); };
  const freeSeat = ctx => {
    const ok = Object.keys(SEATS).filter(k => !sat(ctx, k) && Math.hypot(ctx.player.x - SEATS[k].seat[0], -ctx.player.z - SEATS[k].seat[1]) > 2.5);
    return ok.length ? pick(ok) : null;
  };
  function stealSeat(ctx) {
    const which = freeSeat(ctx);
    stopPishi(); freshPishi();
    if (!which) { pishiNext(); return; }
    Object.assign(pishi, { state: 'toseat', seat: which });
    goTo(pishi, SEATS[which].reach, ok => {
      if (pishi.state !== 'toseat') return;
      // I sat down there while she was on her way: she leaves it be rather than hop up into me.
      if (!ok || sat(lastCtx, which)) { pishiNext(); return; }
      hop(pishi, b2t(...SEATS[which].seat), () => Object.assign(pishi, { state: 'seat', timer: rnd(45, 75), zz: 4 }), 0.55, 0.5);
    });
  }
  function offSeat(cross) {
    pishi.state = 'down';
    if (cross) { pishi.bub.say('mrrp', now); blip(sfx.meow, pishi, lastPlayer); }
    hop(pishi, floorAt(SEATS[pishi.seat].reach), () => { pishi.onFloor = true; pishiNext(); }, 0.45, 0.3);
  }
  // Stalking the mouse droid: a slow creep, a crouch with her back end wiggling, the pounce, and a miss, mostly.
  function stalk() {
    stopPishi(); freshPishi();
    Object.assign(pishi, { state: 'stalk', stalk: { k: 'creep', t: 0 }, speed: 0.35 });
    mouse.timer = Math.max(mouse.timer, 12);
    const to = mouse.pos.clone().add(V.copy(pishi.pos).sub(mouse.pos).setY(0).normalize().multiplyScalar(0.8));
    goTo(pishi, tb(to), ok => {
      if (pishi.state !== 'stalk') return;
      pishi.speed = pishi.base;
      if (ok) pishi.stalk = { k: 'crouch', t: 0 }; else pishiNext();
    });
  }
  function stalkOff() { pishi.wiggle = 0; pishi.want.bow = 0; pishi.state = 'sit'; pishi.timer = 4; pishi.groomUntil = now + 3; }
  function tickStalk(dt) {
    const s = pishi.stalk;
    s.t += dt;
    pishi.want.bow = s.k === 'creep' ? 0.6 : s.k === 'crouch' ? 1 : 0;
    pishi.wiggle = s.k === 'crouch' && s.t > 0.6 ? Math.sin(now * 20) * 0.1 : 0;
    if (s.k !== 'crouch') return;
    faceTo(pishi, mouse.pos, dt);
    // The mouse droid got away before she was ready, or it is somewhere she cannot jump straight to.
    if (pishi.pos.distanceTo(mouse.pos) > 1.6) { stalkOff(); return; }
    if (s.t < 1.9) return;
    const to = mouse.pos.clone();
    to.y = groundAt(to.x, to.z, pishi.pos.y + 0.2);
    if (Math.abs(to.y - pishi.pos.y) > 0.3 || !clear(tb(pishi.pos), tb(to))) { stalkOff(); return; }
    const hit = Math.random() < STALK_HIT;
    s.k = 'air';
    pishi.wiggle = 0;
    if (!hit) { mouse.flee = 4; blip(sfx.squeak, mouse, lastPlayer); }
    pishi.bub.say('mrrp!', now);
    hop(pishi, to, () => {
      if (hit) { blip(sfx.squeak, mouse, lastPlayer); pishi.bub.say('got it!', now); wait(mouse, 0.7, () => { mouse.flee = 4; }); } else pishi.bub.say('...', now, 2, true);
      // Then a wash, as if nothing happened.
      stalkOff();
    }, 0.35, 0.16);
  }
  // Zoomies: a few mad dashes round the room, tail up and fluffed, then a sit as if nothing happened.
  function zoomies() {
    stopPishi(); freshPishi();
    Object.assign(pishi, { state: 'zoomies', laps: 4, speed: 3.0, startled: false });
    pishi.bub.say('!!', now);
    lap();
  }
  function lap() {
    if (pishi.state !== 'zoomies') return;
    if (pishi.laps-- <= 0) { pishi.speed = pishi.base; pishi.state = 'sit'; pishi.timer = 4; pishi.bub.say('...', now, 2, true); return; }
    const near = FLOOR.filter(q => { const d = Math.hypot(q[0] - pishi.pos.x, q[1] + pishi.pos.z); return d > 2 && d < 6; });
    goTo(pishi, pick(near.length ? near : FLOOR), lap);
  }
  // The pen on the desk: up on the sticky notes beside it, she looks right at me and paws it off, slowly; it falls to the floor.
  const PEN_HOME = b2t(...PEN.home).setY(PEN.home[2] + 0.0045);
  const pen = mesh([
    piece(cyl(0.0045, 0.0045, 0.12, 8), '#1f2c55'),
    piece(cyl(0.0045, 0.0012, 0.014, 8), '#c9a227', [0, -0.067, 0]),
    piece(box(0.002, 0.04, 0.003), '#c9a227', [0.005, 0.035, 0]),
  ], PAINT);
  pen.name = 'desk_pen';
  scene.add(pen);
  let penSt = { at: 'home' };
  function penHome() {
    penSt = { at: 'home' };
    pen.position.copy(PEN_HOME); pen.rotation.set(0, 0, Math.PI / 2);
  }
  penHome();
  const tickSound = p => blip(() => sound.tone(2600, 1900, 0.03, 0.012, 0, 'triangle'), { pos: p }, lastPlayer);
  function penFall() {
    const b = b2t(...PEN.fall).setY(PEN.fall[2] + 0.0045);
    penSt = { at: 'fall', k: 0, a: pen.position.clone(), b };
  }
  function penThrow() {
    penSt = { at: 'fly', k: 0, a: pen.position.clone(), b: PEN_HOME.clone() };
  }
  function tickPen(dt) {
    const s = penSt;
    if (s.at === 'carry') { pen.position.set(r2.pos.x, r2.pos.y + 0.33, r2.pos.z); pen.rotation.set(0, r2.facing, Math.PI / 2); return; }
    if (s.at === 'floor') {
      // Nobody came for it: it is back on the desk the next time.
      if (now > s.resetAt && r2.state !== 'pen') penHome();
      return;
    }
    if (s.at !== 'fall' && s.at !== 'fly') return;
    s.k = Math.min(1, s.k + dt / (s.at === 'fall' ? 0.5 : 0.45));
    pen.position.lerpVectors(s.a, s.b, s.k);
    if (s.at === 'fall') { pen.position.y = s.a.y + (s.b.y - s.a.y) * s.k * s.k; pen.rotation.z = Math.PI / 2 + s.k * 2.2; }
    else pen.position.y += Math.sin(Math.PI * s.k) * 0.25;
    if (s.k < 1) return;
    tickSound(pen.position);
    if (s.at === 'fly') { penHome(); return; }
    penSt = { at: 'floor', resetAt: now + 25 };
    pen.rotation.set(0, 0.6, Math.PI / 2);
  }
  function knock() {
    stopPishi(); freshPishi();
    pishi.state = 'todesk';
    goTo(pishi, SEATS.chair.reach, ok => {
      if (pishi.state !== 'todesk') return;
      const kb = keyboard();
      if (!ok || !kb || penSt.at !== 'home') { pishiNext(); return; }
      hop(pishi, b2t(...PEN.sit), () => Object.assign(pishi, { state: 'knock', knockT: 0, pushed: false, said: false }), 0.55, 0.4);
    });
  }
  function tickKnock(dt, ctx) {
    const t = (pishi.knockT += dt);
    faceTo(pishi, ctx.player, dt);
    pishi.want.paw = t > 1.5 && t < 2.8 ? 1 : 0;
    if (t > 1.8 && t < 2.6 && penSt.at === 'home') pen.position.x -= dt * 0.15;
    if (t > 2.6 && !pishi.pushed) { pishi.pushed = true; if (penSt.at === 'home') penFall(); }
    if (t > 3.4 && !pishi.said) { pishi.said = true; pishi.bub.say('mrrp', now); }
    if (t < 5.4) return;
    pishi.want.paw = 0;
    pishi.state = 'down';
    hop(pishi, floorAt(SEATS.chair.reach), () => { pishi.onFloor = true; pishiNext(); }, 0.5, 0.3);
  }
  function tickPishi(dt, ctx) {
    const st = pishi.state;
    deskT = ctx.mode === 'desk' ? deskT + dt : 0;
    // Sit at the desk a while and, now and then, she comes to walk on the keyboard: about one sitting in four, and not
    // again for a few minutes after.
    const kb = keyboard();
    if (!deskT) deskRoll = null;
    else if (kb && deskT > 4 && deskRoll === null) deskRoll = Math.random() < 0.25 && now - lastKeys > 240;
    if (kb && deskRoll && ['window', 'sit', 'wander'].includes(st) && !pishi.hop && moments.start('keys', now)) {
      cur = { id: 'keys', a: pishi, states: ['todesk', 'keys'] };
      deskRoll = false; lastKeys = now;
      pishi.state = 'todesk'; pishi.speed = 1.4;
      const go = () => goTo(pishi, deskFloor(), ok => ok && lastMode === 'desk' ? hop(pishi, kb, () => { pishi.state = 'keys'; pishi.timer = 25; pishi.keyAt = 1.5; }, 0.55, 0.35) : pishiNext());
      if (st === 'window') hop(pishi, b2t(...windowFloor), () => { pishi.onFloor = true; go(); }); else go();
    }
    if (st === 'keys') {
      if (!keysTip && ctx.mode === 'desk') { keysTip = true; toast('Pishi is walking on the keyboard. Type shoo to move her.'); }
      if ((pishi.keyAt -= dt) < 0) {
        pishi.keyAt = rnd(1.8, 3.2);
        onEvent('pishi_keys', Array.from({ length: 2 + Math.floor(rnd(0, 4)) }, () => pick('asdfjkl;ghqwe')).join(''));
        if (Math.random() < 0.3) pishi.bub.say('mrrp', now);
      }
      if ((pishi.timer -= dt) < 0 || ctx.mode !== 'desk') pishiShoo();
    }
    if ((st === 'window' || st === 'sit') && (pishi.timer -= dt) < 0) {
      // The state changes as the jump starts, or the next frame would start the jump again.
      if (st === 'window') { pishi.state = 'down'; hop(pishi, b2t(...windowFloor), () => { pishi.onFloor = true; pishiNext(); }); } else pishiNext();
    }
    if (pishi.blinkOff && now > pishi.blinkOff) { pishi.want.blink = 0; pishi.blinkOff = 0; }
    if (st === 'perch') {
      if ((pishi.zz = (pishi.zz || 0) - dt) < 0) { pishi.zz = 7; pishi.bub.say('z z z', now, 2.5, true); }
      if ((pishi.timer -= dt) < 0) stretchThen(() => pishiDown([...walkUp].reverse().slice(1).concat(treeFoot.clone()), () => { pishi.onFloor = true; pishiNext(); }));
    }
    if (st === 'petted' && (pishi.timer -= dt) < 0) { pishi.state = 'sit'; pishi.timer = 3; pishi.want.roll = 0; pishi.want.lean = 0; }
    if (pishi.leanOff && now > pishi.leanOff) { pishi.want.lean = 0; pishi.leanOff = 0; }
    if (st === 'sit' && !pishi.groomUntil && Math.random() < dt * 0.12) pishi.groomUntil = now + rnd(2.5, 4);
    if (pishi.groomUntil && (now > pishi.groomUntil || st !== 'sit')) pishi.groomUntil = 0;
    pishi.want.groom = pishi.groomUntil ? 1 : 0;
    if (st === 'play') tickPishiPlay(dt, ctx);
    if (st === 'treat') tickPishiTreat(dt);
    if (st === 'treesit' && (pishi.timer -= dt) < 0) pishiDown([climbUp[0], treeFoot.clone()], () => { pishi.onFloor = true; pishiNext(); });
    if (st === 'stretch') tickStretch(dt);
    if (st === 'sunnap') {
      if ((pishi.zz -= dt) < 0) { pishi.zz = 7; pishi.bub.say('z z z', now, 2.5, true); }
      if ((pishi.timer -= dt) < 0) stretchThen(pishiNext);
    }
    if (st === 'chatter' && (pishi.timer -= dt) < 0) { pishi.state = 'window'; pishi.timer = pishi.windowLeft; }
    if (st === 'seat') {
      if ((pishi.zz -= dt) < 0) { pishi.zz = 7; pishi.bub.say('z z z', now, 2.5, true); }
      if (sat(ctx, pishi.seat)) offSeat(true);
      else if ((pishi.timer -= dt) < 0) stretchThen(() => offSeat(false));
    }
    if (st === 'stalk') tickStalk(dt);
    if (st === 'knock') tickKnock(dt, ctx);
    // Her zoomies race past BH-22 and give it a fright.
    if (st === 'zoomies' && !pishi.startled && FREE.includes(r2.state) && holoT < 0 && r2.pos.distanceTo(pishi.pos) < 2.2) { pishi.startled = true; r2Startle(); }
    // She runs up the cat tree when Jessi comes too close.
    if (pishi.onFloor && !pishi.hop && jessi.onFloor && !['flee', 'keys', 'todesk', 'play', 'treat', 'totreat'].includes(pishi.state) && pishi.pos.distanceTo(jessi.pos) < 0.9) {
      pishi.state = 'flee'; pishi.speed = 2.2;
      pishi.bub.say('hss!', now); blip(sfx.hiss, pishi, ctx.player);
      toTree(ok => {
        pishi.speed = pishi.base;
        if (ok) hops(pishi, climbUp.slice(0, 2), () => { pishi.state = 'treesit'; pishi.timer = 15; }); else pishiNext();
      });
    }
    const sit = ['window', 'sit', 'keys', 'treesit', 'petted', 'treat', 'chatter', 'knock'].includes(pishi.state) && !pishi.hop && !pishi.moving;
    pishi.sitK += ((sit ? 1 : 0) - pishi.sitK) * Math.min(1, dt * 4);
    pishi.sleepK += ((SLEEPS.includes(pishi.state) ? 1 : 0) - pishi.sleepK) * Math.min(1, dt * 2);
  }

  // ---------- Jessi ----------
  const jessi = agent(petShell(), 0.85, 0.52, 0.2);
  const bed = b2t(...P.jessi_bed), bedFloor = [13.6, 13.5, 0];
  place(jessi, bed); jessi.state = 'nap'; jessi.timer = rnd(25, 50); jessi.onFloor = false;
  const ball = new THREE.Mesh(sph(0.032, 14, 10), new THREE.MeshStandardMaterial({ color: '#cde23c', roughness: 0.8 }));
  ball.visible = false; scene.add(ball);
  let flight = null, ballGone = 0, roll = null;
  const JESSI_GO = [[11.5, 12.6, 0], [14.6, 9.4, 0], [10.4, 7.0, 0], [3.0, 13.0, 0], [16.5, 12.0, 0], meta.spots.lounge].filter(Boolean);
  function jessiWake(then, as = 'waking') {
    if (jessi.onFloor) { then(); return; }
    jessi.state = as; jessi.spinT = 0;
    jessi.bub.say('*yawn*', now);
    hop(jessi, b2t(...bedFloor), () => { jessi.onFloor = true; jessi.pos.y = groundAt(jessi.pos.x, jessi.pos.z, 0.1); then(); }, 0.4, 0.15);
  }
  function jessiNext(ctx) {
    if ((jessi.stops = (jessi.stops ?? 3) - 1) < 0) {
      jessi.stops = 2 + Math.floor(rnd(0, 3));
      jessi.state = 'tobed';
      goTo(jessi, bedFloor, ok => ok ? hop(jessi, bed, lieDown, 0.4, 0.15) : (jessi.state = 'sniff', jessi.timer = 2));
      return;
    }
    // Now and then she decides to follow you around for a while.
    if (ctx && Math.random() < 0.35 && jessi.pos.distanceTo(ctx.player) < 6) { jessi.state = 'follow'; jessi.timer = rnd(18, 28); jessi.repath = 0; return; }
    jessi.state = 'wander';
    goTo(jessi, pick(JESSI_GO), () => { jessi.state = 'sniff'; jessi.timer = rnd(2, 5); });
  }
  const inLoft = p => -p.z > 0.1 && -p.z < 14.8;
  // Fetch: the ball arcs out, bounces twice and rolls to a stop; Jessi chases it to wherever it really ends up,
  // pounces on it, trots back, drops it at my feet and bows for another go.
  function throwBall(ctx) {
    const dir = new THREE.Vector3(Math.sin(ctx.facing), 0, Math.cos(ctx.facing));
    const from = tb(ctx.player);
    let land = null;
    for (const d of [3.8, 3.0, 2.2, 1.5]) {
      const to = ctx.player.clone().addScaledVector(dir, d);
      if (clear(from, tb(to))) { land = to; land.y = groundAt(to.x, to.z, ctx.player.y + 0.1); break; }
    }
    if (!land) { toast('No room to throw here.'); return false; }
    flight = { a: ctx.player.clone().add(new THREE.Vector3(0, 1.1, 0)), b: land, k: 0, dir };
    ball.visible = true; roll = null; ballGone = 0;
    jessi.route = []; jessi.pending = null; jessi.epoch++;
    Object.assign(jessi, { state: 'fetch', speed: 2.6, got: false, repath: 0.25, fetchT: 0 });
    for (const k of POSES) jessi.want[k] = 0;
    jessi.bub.say('!', now); blip(sfx.bark, jessi);
    return true;
  }
  function stepBall(dt) {
    if (flight) {
      flight.k = Math.min(1, flight.k + dt / 0.8);
      ball.position.lerpVectors(flight.a, flight.b, flight.k); ball.position.y += Math.sin(Math.PI * flight.k) * 0.9 + 0.03;
      if (flight.k >= 1) { roll = { v: flight.dir.clone().multiplyScalar(2.0), vy: 1.4, bounces: 2 }; flight = null; }
      return;
    }
    if (!roll) return;
    const next = ball.position.clone().addScaledVector(roll.v, dt);
    // A wall, a step or the edge of the floor sends it back a little.
    if (roll.v.lengthSq() > 1e-6 && !clear(tb(ball.position), tb(next))) roll.v.multiplyScalar(-0.3);
    else { ball.position.x = next.x; ball.position.z = next.z; }
    const ground = groundAt(ball.position.x, ball.position.z, ball.position.y + 0.2) + 0.032;
    roll.vy -= 9.8 * dt;
    ball.position.y += roll.vy * dt;
    if (ball.position.y <= ground) {
      ball.position.y = ground;
      if (roll.bounces-- > 0 && Math.abs(roll.vy) > 0.4) { roll.vy = -roll.vy * 0.45; roll.v.multiplyScalar(0.7); }
      else { roll.vy = 0; roll.v.multiplyScalar(Math.max(0, 1 - 2.2 * dt)); }
    }
    ball.rotation.x += (roll.v.length() * dt) / 0.032;
    if (roll.v.length() < 0.04 && roll.vy === 0) roll.v.set(0, 0, 0);
  }
  function tickFetch(dt) {
    if (jessi.got) return;
    // If it ended up somewhere she cannot get to, she gives up after a while.
    if ((jessi.fetchT += dt) > 12) { jessi.state = 'sniff'; jessi.timer = 2; jessi.speed = jessi.base; ballGone = now + 1; return; }
    if ((jessi.repath -= dt) < 0 && !jessi.hop) { jessi.repath = 0.35; goTo(jessi, tb(ball.position), null); }
    const d = Math.hypot(ball.position.x - jessi.pos.x, ball.position.z - jessi.pos.z);
    if (d > 0.5 || flight || (roll && roll.v.length() > 0.9) || jessi.hop) return;
    // The pounce: a little hop onto it, and it is in her mouth.
    jessi.got = true;
    hop(jessi, ball.position.clone().setY(jessi.pos.y), () => {
      roll = null; jessi.carry = true; jessi.speed = 1.6;
      jessi.bub.say('got it!', now);
      const toMe = () => tb(lastPlayer.clone().add(jessi.pos.clone().sub(lastPlayer).setY(0).normalize().multiplyScalar(0.7)));
      wait(jessi, 0.35, () => goTo(jessi, toMe(), ok => {
        jessi.carry = false; jessi.speed = jessi.base;
        faceTo(jessi, lastPlayer, 1);
        // Dropped at my feet, where it rolls a little toward me.
        ball.position.copy(jessi.pos).add(new THREE.Vector3(Math.sin(jessi.facing) * 0.22, 0.032, Math.cos(jessi.facing) * 0.22));
        roll = { v: lastPlayer.clone().sub(ball.position).setY(0).normalize().multiplyScalar(0.25), vy: 0, bounces: 0 };
        jessi.state = 'happy'; jessi.timer = 3; jessi.want.bow = 1;
        love(jessi.pos.clone().add(new THREE.Vector3(0, 0.5, 0)));
        jessi.bub.say('woof!', now); blip(sfx.bark, jessi);
        if (ok) { toast('Good girl. Jessi gets a treat.'); onEvent('jessi'); }
        ballGone = now + 3;
      }));
    }, 0.3, 0.12);
  }
  // Petting: she sits, leans into my hand with her eyes half closed, and sometimes rolls over for a belly rub.
  function jessiPet(ctx) {
    jessi.route = []; jessi.pending = null; jessi.epoch++;
    for (const k of POSES) jessi.want[k] = 0;
    jessi.state = 'petted'; jessi.timer = 3.2;
    faceTo(jessi, ctx.player, 1);
    const belly = Math.random() < 0.3;
    Object.assign(jessi.want, { lean: belly ? 0 : 1, blink: 0.65, roll: belly ? 1 : 0 });
    love(jessi.pos.clone().add(new THREE.Vector3(0, 0.5, 0)));
    jessi.bub.say(belly ? 'belly rubs!' : 'happy sigh', now);
  }
  // Her tricks, in turn: a spin, a high five, sitting up to beg, rolling over, and playing dead.
  const TRICKS = [['spin', 'spin!'], ['paw', 'high five!'], ['beg', 'pretty please'], ['roll', 'roll over!'], ['dead', 'bang!']];
  let trickAt = 0;
  function jessiTrick(ctx) {
    const [name, line] = TRICKS[trickAt++ % TRICKS.length];
    jessi.route = []; jessi.pending = null; jessi.epoch++;
    for (const k of POSES) jessi.want[k] = 0;
    Object.assign(jessi, { state: 'trick', trick: name, timer: name === 'dead' ? 3.2 : 2.4 });
    faceTo(jessi, ctx.player, 1);
    jessi.bub.say(line, now); blip(sfx.bark, jessi);
    Object.assign(jessi.want, { paw: name === 'paw' ? 1 : 0, beg: name === 'beg' ? 1 : 0, roll: name === 'dead' ? 1 : 0, blink: name === 'dead' ? 1 : 0 });
  }
  function tickTrick(dt, ctx) {
    if (jessi.trick === 'spin') jessi.facing += dt * 7;
    // Over on her side and back up again, twice.
    if (jessi.trick === 'roll') jessi.want.roll = jessi.timer % 1.2 < 0.6 ? 1 : 0;
    if ((jessi.timer -= dt) > 0) return;
    for (const k of POSES) jessi.want[k] = 0;
    jessi.state = 'happy'; jessi.timer = 1.8;
    faceTo(jessi, ctx.player, 1);
    love(jessi.pos.clone().add(new THREE.Vector3(0, 0.5, 0)));
    jessi.bub.say('woof!', now); blip(sfx.bark, jessi);
  }
  // Called by the treat jar: up from her bed if she is napping, then a run over to `spot` (Blender axes) and a treat.
  let biscuit = null;
  const JESSI_TREAT = 3.2;
  function jessiCome(spot) {
    if (jessi.hop || jessi.carry || ['fetch', 'waking', 'totreat', 'treat'].includes(jessi.state)) return false;
    jessi.route = []; jessi.pending = null; jessi.epoch++;
    for (const k of POSES) jessi.want[k] = 0;
    jessi.bub.say('!', now); blip(sfx.bark, jessi, lastPlayer);
    jessiWake(() => {
      jessi.state = 'totreat'; jessi.speed = 1.6;
      goTo(jessi, spot, ok => { jessi.speed = jessi.base; if (ok) jessiTreat(); else jessiNext(lastCtx); });
    }, 'totreat');
    return true;
  }
  function jessiTreat() {
    Object.assign(jessi, { state: 'treat', timer: JESSI_TREAT });
    faceTo(jessi, lastPlayer, 1);
    // A little bone-shaped biscuit, made the first time she has one.
    if (!biscuit) {
      biscuit = mesh([piece(cyl(0.007, 0.007, 0.04, 8), '#d9b277', [0, 0, 0], [0, 0, Math.PI / 2]), ...[-1, 1].flatMap(s => [-1, 1].map(k => piece(sph(0.007, 8, 6), '#d9b277', [s * 0.021, 0, k * 0.006])))], PAINT);
      scene.add(biscuit);
    }
    biscuit.position.copy(jessi.pos).add(new THREE.Vector3(Math.sin(jessi.facing) * 0.2, 0.008, Math.cos(jessi.facing) * 0.2));
    biscuit.rotation.y = jessi.facing; biscuit.visible = true;
    jessi.bub.say('?', now);
  }
  function tickJessiTreat(dt) {
    const t = JESSI_TREAT - jessi.timer;
    // A sniff, head down to crunch it, then a happy bark and a wag.
    jessi.want.bow = t > 0.5 && t < 2.2 ? 0.6 : 0;
    if (t > 1.9 && biscuit) biscuit.visible = false;
    if ((jessi.timer -= dt) > 0) return;
    jessi.want.bow = 0;
    jessi.state = 'happy'; jessi.timer = 2.5;
    love(jessi.pos.clone().add(new THREE.Vector3(0, 0.5, 0)));
    jessi.bub.say('woof!', now); blip(sfx.bark, jessi);
  }
  // ---------- Jessi's moments ----------
  const stopJessi = () => { jessi.route = []; jessi.pending = null; jessi.epoch++; for (const k of POSES) jessi.want[k] = 0; jessi.turnHead = jessi.wiggle = 0; };
  // Into her bed: round and round first, then down, curled up.
  function lieDown() { Object.assign(jessi, { state: 'nap', onFloor: false, timer: rnd(40, 80), spinT: 1.4, zz: 2 }); }
  // I stand still a while: she fetches her rope toy from by her bed and drops it at my feet, then a play bow.
  let toy = null, toySt = 'home', toyAt = 0;
  const toyHome = () => { toySt = 'home'; toy.position.copy(b2t(...TOY)).setY(TOY[2] + 0.012); toy.rotation.set(0, 0.7, 0); };
  function bringToy() {
    stopJessi();
    if (!toy) {
      toy = mesh([piece(cyl(0.011, 0.011, 0.13, 8), '#d24b3c', [0, 0, 0], [0, 0, Math.PI / 2]), ...[-1, 1].map(s => piece(sph(0.02, 10, 8), '#efe9dc', [s * 0.07, 0, 0]))], PAINT);
      toy.name = 'jessi_toy'; scene.add(toy);
      toyHome();
    }
    Object.assign(jessi, { state: 'toy', speed: 1.3 });
    goTo(jessi, tb(toy.position), ok => {
      if (jessi.state !== 'toy') return;
      if (!ok) { jessi.speed = jessi.base; jessiNext(lastCtx); return; }
      toySt = 'carry';
      jessi.bub.say('!', now);
      const toMe = () => tb(lastPlayer.clone().add(V.copy(jessi.pos).sub(lastPlayer).setY(0).normalize().multiplyScalar(0.7)));
      wait(jessi, 0.4, () => goTo(jessi, toMe(), () => {
        if (jessi.state !== 'toy') return;
        jessi.speed = jessi.base;
        faceTo(jessi, lastPlayer, 1);
        dropToy();
        jessi.state = 'happy'; jessi.timer = 4; jessi.want.bow = 1;
        jessi.bub.say('play?', now); blip(sfx.bark, jessi, lastPlayer);
      }));
    });
  }
  function dropToy() {
    toySt = 'down'; toyAt = now;
    toy.position.copy(jessi.pos).add(V.set(Math.sin(jessi.facing) * 0.22, 0.012, Math.cos(jessi.facing) * 0.22));
    toy.rotation.set(0, jessi.facing + 1.2, 0);
  }
  function tickToy() {
    if (!toy) return;
    if (toySt === 'carry') {
      // Held across her mouth.
      toy.position.copy(jessi.mouth.getWorldPosition(V)).add(V.set(Math.sin(jessi.facing) * 0.02, -0.01, Math.cos(jessi.facing) * 0.02));
      toy.rotation.set(0, jessi.facing, 0);
      if (jessi.state !== 'toy') dropToy();
    } else if (toySt === 'down' && (now - toyAt > 60 || toy.position.distanceTo(lastPlayer) > 6)) toyHome();
  }
  // The piano plays: she trots over to it, sits and howls along.
  const PIANO_AT = b2t(18.35, 11.2, 0.3);
  function howl() {
    stopJessi();
    Object.assign(jessi, { state: 'howl', howls: 0, howlAt: 0, atPiano: false });
    goTo(jessi, HOWL, () => { if (jessi.state === 'howl') Object.assign(jessi, { atPiano: true, howlAt: now + 0.4 }); });
  }
  function tickHowl(dt) {
    if (!jessi.atPiano) return;
    faceTo(jessi, PIANO_AT, dt);
    if (now >= jessi.howlAt && jessi.howls < 3 && (jessi.howls === 0 || house.music?.())) {
      jessi.howls++; jessi.howlAt = now + 1.9;
      jessi.want.up = 1; jessi.upOff = now + 1.3;
      jessi.bub.say('awoo', now, 1.6);
      blip(p => (fx?.howl ? fx.howl(p) : sound.tone(520, 680, 0.9, 0.015, 0, 'triangle')), jessi, lastPlayer);
    }
    if (jessi.upOff && now > jessi.upOff) { jessi.want.up = 0; jessi.upOff = 0; }
    if (now > jessi.howlAt && (jessi.howls >= 3 || !house.music?.())) { jessi.want.up = 0; jessi.state = 'happy'; jessi.timer = 2; }
  }
  // I am at the tea bar: she comes and sits up beside me, begging.
  function beg(ctx) {
    stopJessi();
    Object.assign(jessi, { state: 'beg', begT: 0, atMe: false });
    const to = ctx.player.clone().add(V.copy(jessi.pos).sub(ctx.player).setY(0).normalize().multiplyScalar(0.65));
    goTo(jessi, tb(to), () => {
      if (jessi.state !== 'beg') return;
      jessi.atMe = true; jessi.want.beg = 1;
      jessi.bub.say('please?', now);
      blip(() => sound.tone(900, 1250, 0.35, 0.012, 0, 'sine'), jessi, lastPlayer);
    });
  }
  function tickBeg(dt, ctx) {
    if (!jessi.atMe) return;
    faceTo(jessi, ctx.player, dt);
    if ((jessi.begT += dt) > 6 || !teaNow(ctx.player)) { jessi.want.beg = 0; jessi.state = 'happy'; jessi.timer = 2; }
  }
  // Chasing her tail: round and round after it, then a dizzy wobble.
  function tailChase() {
    stopJessi();
    Object.assign(jessi, { state: 'tail', timer: 4 });
    jessi.bub.say('!', now);
  }
  function tickTail(dt) {
    const t = 4 - jessi.timer;
    if (t < 3) { jessi.facing += dt * 9; jessi.turnHead = 0.9; } else { jessi.turnHead = 0; jessi.wiggle = Math.sin(now * 14) * 0.12 * (4 - t); }
    if ((jessi.timer -= dt) > 0) return;
    jessi.wiggle = 0;
    jessi.state = 'happy'; jessi.timer = 2;
    jessi.bub.say('woof!', now); blip(sfx.bark, jessi, lastPlayer);
  }
  // Typing at the desk: if she is near, a head tilt.
  function tilt() { jessi.want.lean = 1; jessi.tiltOff = now + 1.5; jessi.bub.say('?', now, 1.3, true); }
  // Back after a while away: she runs up wagging hard.
  function welcome() {
    jessi.wagUntil = now + 7;
    jessi.bub.say('!', now); blip(sfx.bark, jessi, lastPlayer);
    if (['sniff', 'wander', 'happy'].includes(jessi.state)) { stopJessi(); Object.assign(jessi, { state: 'follow', timer: rnd(10, 16), repath: 0 }); }
  }
  function tickJessi(dt, ctx) {
    if (jessi.carry) ball.position.copy(jessi.mouth.getWorldPosition(V)).add(V2.set(Math.sin(jessi.facing) * 0.02, -0.01, Math.cos(jessi.facing) * 0.02));
    else stepBall(dt);
    if (ballGone && now > ballGone && jessi.state !== 'fetch') { ball.visible = false; ballGone = 0; roll = null; }
    const st = jessi.state;
    if (st === 'nap') {
      if (jessi.spinT > 0) { jessi.spinT -= dt; jessi.facing += dt * 9; } else if ((jessi.zz = (jessi.zz || 0) - dt) < 0) { jessi.zz = 6; jessi.bub.say('z z z', now, 2.5, true); }
      if ((jessi.timer -= dt) < 0) jessiWake(() => jessiNext(ctx));
    }
    tickToy();
    if (st === 'howl') tickHowl(dt);
    if (st === 'beg') tickBeg(dt, ctx);
    if (st === 'tail') tickTail(dt);
    if (st === 'sniff' && (jessi.timer -= dt) < 0) jessiNext(ctx);
    if (st === 'happy' && (jessi.timer -= dt) < 0) { jessi.state = 'follow'; jessi.timer = rnd(10, 18); jessi.repath = 0; jessi.want.bow = 0; }
    if (st === 'petted' && (jessi.timer -= dt) < 0) { jessi.state = 'follow'; jessi.timer = rnd(8, 14); jessi.repath = 0; Object.assign(jessi.want, { lean: 0, roll: 0, blink: 0 }); }
    if (st === 'trick') tickTrick(dt, ctx);
    if (st === 'treat') tickJessiTreat(dt);
    else if (biscuit?.visible) biscuit.visible = false;
    if (st === 'fetch') tickFetch(dt);
    if (st === 'follow') {
      const d = jessi.pos.distanceTo(ctx.player);
      if ((jessi.timer -= dt) < 0) jessiNext(ctx);
      else if (inLoft(ctx.player) && d > 1.7 && (jessi.repath -= dt) < 0) {
        jessi.repath = 1.2;
        const behind = ctx.player.clone().sub(jessi.pos).setY(0).normalize().multiplyScalar(-1.1).add(ctx.player);
        goTo(jessi, tb(behind), null);
      } else if (d < 1.4 && !jessi.moving) faceTo(jessi, ctx.player, dt);
    }
    const sit = (st === 'happy' || st === 'petted' || st === 'treat' || (st === 'trick' && jessi.trick !== 'spin') || ((st === 'follow' || st === 'howl' || st === 'beg') && !jessi.moving)) && !jessi.hop;
    jessi.sitK += ((sit ? 1 : 0) - jessi.sitK) * Math.min(1, dt * 4);
    jessi.sleepK += ((st === 'nap' && !(jessi.spinT > 0) ? 1 : 0) - jessi.sleepK) * Math.min(1, dt * 2);
    jessi.wag = now < (jessi.wagUntil || 0) ? 2 : st === 'happy' || st === 'fetch' || st === 'petted' || st === 'trick' || st === 'totreat' || st === 'treat' || st === 'toy' || st === 'beg' || (st === 'follow' && jessi.pos.distanceTo(ctx.player) < 2) ? 1 : 0.25;
  }

  // ---------- moments: one at a time, rare, calm by default ----------
  const pishiFree = () => pishi.onFloor && !pishi.hop && (pishi.state === 'sit' || pishi.state === 'wander');
  const jessiFree = () => jessi.onFloor && !jessi.hop && !jessi.carry && ['sniff', 'follow', 'wander', 'happy'].includes(jessi.state);
  const r2Free = () => FREE.includes(r2.state) && holoT < 0;
  const within = (a, p, d) => a.pos.distanceTo(p) < d;
  const flatTo = (p, b) => Math.hypot(p.x - b[0], -p.z - b[1]);
  // Each moment: its resident, the states that belong to it, when it can happen and how it starts (and tidies up
  // when cut short).
  const SHOW = {
    keywalk: { a: pishi, states: ['topiano', 'keywalk'], go: keyWalk, can: ctx => pishiFree() && !house.music?.() && within(pishi, ctx.player, 14) && flatTo(ctx.player, SEATS.bench.seat) > 1.5 },
    chatter: { a: pishi, states: ['chatter'], go: chatter, can: ctx => pishi.state === 'window' && !pishi.hop && within(pishi, ctx.player, 12) },
    steal: { a: pishi, states: ['toseat', 'seat'], go: stealSeat, can: ctx => pishiFree() && !!freeSeat(ctx) },
    stalk: { a: pishi, states: ['stalk'], go: stalk, stop: () => { pishi.wiggle = 0; pishi.speed = pishi.base; }, can: ctx => pishiFree() && mouse.state === 'wait' && within(pishi, mouse.pos, 5) && Math.abs(pishi.pos.y - mouse.pos.y) < 0.3 && r2.state !== 'chase' && within(pishi, ctx.player, 12) },
    zoomies: { a: pishi, states: ['zoomies'], go: zoomies, stop: () => { pishi.speed = pishi.base; }, can: ctx => pishiFree() && within(pishi, ctx.player, 10) },
    knock: { a: pishi, states: ['todesk', 'knock'], go: knock, can: ctx => pishiFree() && penSt.at === 'home' && !!keyboard() && (ctx.mode === 'desk' || flatTo(ctx.player, PEN.home) < 4.5) },
    toy: { a: jessi, states: ['toy'], go: bringToy, stop: () => { jessi.speed = jessi.base; }, can: ctx => jessiFree() && within(jessi, ctx.player, 12) },
    howl: { a: jessi, states: ['howl'], go: howl, stop: () => { jessi.want.up = 0; jessi.upOff = 0; }, can: () => jessiFree() && within(jessi, PIANO_AT, 14) },
    beg: { a: jessi, states: ['beg'], go: beg, stop: () => { jessi.want.beg = 0; }, can: ctx => jessiFree() && within(jessi, ctx.player, 14) },
    tail: { a: jessi, states: ['tail'], go: tailChase, stop: () => { jessi.turnHead = jessi.wiggle = 0; }, can: ctx => jessiFree() && !jessi.moving && within(jessi, ctx.player, 9) },
    dance: { a: r2, states: ['dance'], go: dance, can: ctx => r2Free() && within(r2, ctx.player, 14) },
    vacuum: { a: r2, states: ['vacuum'], go: vacuum, stop: stopVacuum, can: ctx => r2Free() && !!r2.vacuum && r2.state !== 'dock' && !lowPower(hourNow()) && within(r2, ctx.player, 12) },
    water: { a: r2, states: ['water'], go: water, stop: stopWater, can: () => r2Free() && !!r2.hose && !house.dark?.() },
    scope: { a: r2, states: ['scope'], go: stargaze, stop: () => { r2.atScope = false; }, can: () => r2Free() && !!house.dark?.() && !!house.clear?.() },
    nudge: { a: r2, states: ['nudge', 'talk'], go: comeNudge, stop: () => { r2.speed = r2.base; }, can: ctx => r2Free() && !r2.sleepy && ctx.free && inLoft(ctx.player) && within(r2, ctx.player, 16) && Math.abs(ctx.player.y - r2.pos.y) < 0.6 },
  };
  // The pen's errand belongs to the knock: when BH-22 drops it halfway, it lands where it is and goes back later.
  const penStop = () => { r2.tip.scale.setScalar(1); if (penSt.at === 'carry') { pen.position.set(r2.pos.x, r2.pos.y + 0.0045, r2.pos.z); penSt = { at: 'floor', resetAt: now + 20 }; } };
  const SPONT = Object.keys(MOMENTS).filter(id => MOMENTS[id].weight && SHOW[id]);
  function startMoment(id, ctx, how = 'start') {
    const s = SHOW[id];
    if (!s || !ctx) return false;
    if (how === 'force') { if (cur) endMoment(); moments.force(id, now); }
    else if (!s.can(ctx) || !(how === 'roll' ? moments.roll(id, now, Math.random()) : moments.start(id, now))) return false;
    cur = { id, a: s.a, states: s.states, stop: s.stop };
    s.go(ctx);
    return true;
  }
  function endMoment() {
    const c = cur;
    cur = null;
    c.stop?.();
    if (c.states.includes('pen')) penStop();
    moments.end(c.id, now);
  }
  let musicWas = null, stillT = 0, teaT = 0, awayT = 0, typedAt = -9, hiddenAt = 0;
  // Caught on the way down, before the terminal's own handler can keep it to itself.
  addEventListener('keydown', e => { if (lastMode === 'desk' && e.key?.length === 1) typedAt = now; }, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = performance.now();
    else if (hiddenAt) { awayT += (performance.now() - hiddenAt) / 1000; hiddenAt = 0; }
  });
  function tickMoments(dt, ctx) {
    if (cur && !cur.states.includes(cur.a.state)) endMoment();
    for (let i = noteOffs.length - 1; i >= 0; i--) if (now >= noteOffs[i].at) { house.piano?.noteOff(noteOffs[i].m); noteOffs.splice(i, 1); }
    // The pen on the floor: BH-22 comes for it when it is free.
    if (penSt.at === 'floor' && r2Free() && (!cur || cur.id === 'knock')) r2Pen();
    // Music starts: Jessi may howl along with the piano, or BH-22 dance.
    const music = house.music?.() || null;
    if (music && !musicWas) startMoment(music === 'piano' && SHOW.howl.can(ctx) && (!SHOW.dance.can(ctx) || Math.random() < 0.5) ? 'howl' : 'dance', ctx, 'roll');
    musicWas = music;
    // Standing still a while, Jessi may bring her toy; at the tea bar, she may beg.
    const still = playerSpeed < 0.15 && ctx.mode === 'walk' && inLoft(ctx.player), was = stillT;
    stillT = still ? stillT + dt : 0;
    if (was < STILL && stillT >= STILL) startMoment('toy', ctx, 'roll');
    const tea = (ctx.mode === 'walk' || ctx.mode === 'sit') && teaNow(ctx.player), teaWas = teaT;
    teaT = tea ? teaT + dt : 0;
    if (teaWas < 1.5 && teaT >= 1.5) startMoment('beg', ctx, 'roll');
    // Quiet touches: a head tilt at my typing, a hard wag when I come back.
    if (now - typedAt < 0.4 && jessi.onFloor && ['sniff', 'follow', 'happy'].includes(jessi.state) && !jessi.moving && within(jessi, ctx.player, 5) && moments.start('tilt', now)) tilt();
    if (jessi.tiltOff && now > jessi.tiltOff) { jessi.want.lean = 0; jessi.tiltOff = 0; }
    const by = inLoft(ctx.player) && within(jessi, ctx.player, 4);
    if (by) { if (awayT >= AWAY && jessi.onFloor && jessi.state !== 'nap' && moments.start('wag', now)) welcome(); awayT = 0; }
    else if (!inLoft(ctx.player) || !within(jessi, ctx.player, 9)) awayT += dt;
    // Docked at night, BH-22 runs low on power: dim, half-closed eyes and a soft z z.
    const sleepy = r2.state === 'dock' && !r2.moving && lowPower(hourNow());
    if (sleepy) {
      if (!mood) { r2.eyeMat.color.copy(r2.eyeLit).multiplyScalar(0.28); botMoves.act.lids = 0.35; }
      if ((r2.zz = (r2.zz || 0) - dt) < 0) { r2.zz = 9; r2.bub.say('z z', now, 2.2, true); }
    } else if (r2.sleepy && !mood && r2.eyeWas === undefined) r2.eyeMat.color.copy(r2.eyeLit);
    r2.sleepy = sleepy;
    // Once a visit, if I have not read the about page, BH-22 comes to tell me where it is.
    nudge.tick(now, dt, ctx.free, playerSpeed > 0.5 && playerSpeed < 12);
    if (nudge.due && !house.about?.()) startMoment('nudge', ctx);
    // Now and then the house starts one of its own, from those that can happen here and now.
    if (moments.due(now, dt, Math.random())) {
      const id = pickMoment(SPONT.filter(k => moments.ready(k, now) && SHOW[k].can(ctx)), MOMENTS, Math.random(), { zoomies: zoomiesBoost(hourNow()) });
      if (id) startMoment(id, ctx);
    }
  }
  // The quiet ones, for the tests.
  const QUIET = {
    stretch: () => stretchThen(pishiNext),
    sunnap: () => sunNap(sunSpot(house.sun?.()) || SUN_SPOTS[0]),
    nap: () => { stopJessi(); jessi.state = 'tobed'; goTo(jessi, bedFloor, ok => ok && hop(jessi, bed, lieDown, 0.4, 0.15)); },
    tilt: () => tilt(),
    wag: () => welcome(),
  };

  // Everything BH-22 does, by the name of its clip, to look at one after the other (__loft.creatures.start). It comes over to
  // me first for the ones that are about me. False when it cannot be done just now (Jessi asleep, me on the stairs).
  function beside() {
    const { player, facing } = lastCtx, y = groundAt(player.x, player.z, player.y);
    for (const a of [0, 0.7, -0.7, 1.4, -1.4, 2.4, -2.4, Math.PI]) {
      const x = player.x + Math.sin(facing + a) * 1.1, z = player.z + Math.cos(facing + a) * 1.1;
      if (Math.abs(groundAt(x, z, y) - y) > 0.02 || botMoves.clearOf(x, z, y, 0.16) < 0) continue;
      r2Fresh(); r2.pos.set(x, y, z); r2.facing = facing + a + Math.PI; r2.state = 'pause'; r2.timer = 2;
      return true;
    }
    return false;
  }
  const toMe = what => () => { if (!beside()) return false; turnAt.bh22 = TURNS.bh22.indexOf(what); api.act('bh22', lastCtx); return true; };
  const BOT_CLIPS = {
    patrol: () => { r2Fresh(); r2.stops = 3; r2Next(); },
    dock: () => { r2Fresh(); r2.stops = 0; r2Next(); },
    lowpower: () => { hourPin = 23.5; r2Fresh(); r2.pos.copy(dock).setY(DOCK_TOP); r2.facing = Math.PI / 2; r2.state = 'dock'; r2.timer = 60; r2.dockT = 0; },
    b_talk: toMe('talk'), b_pet: toMe('pet'), b_play: toMe('play'),
    bump: () => { if (!beside()) return false; bumpAt = now; feel('dizzy'); r2.bub.say('oof!', now); },
    visit: () => { if (!jessi.onFloor) return false; r2Fresh(); callOn(jessi); },
    greet: () => { const pet = [pishi, jessi].find(a => a.onFloor && !a.hop); if (!pet) return false; if (!within(r2, pet.pos, 1.2)) { r2Fresh(); callOn(pet); } else greet(pet); },
    tea: () => { if (!lastCtx.stand) return false; r2Fresh(); r2.state = 'pause'; bringTea(lastCtx.stand); },
    story: () => { if (!beside()) return false; tellStory(); },
    holo: () => { if (!beside()) return false; r2.state = 'talk'; r2.timer = HOLO_TIME; hologram(); },
    fan: () => { if (!fan) return false; r2Fresh(); toFan(); },
  };

  // ---------- poses ----------
  // Eyes blink now and then, close when asleep, and close slowly when she is happy; every pose eases in and out. The
  // body (petbody.js) turns these into a pose and puts her paws on the floor.
  function animatePet(a, dt) {
    const q = a.pose, w = a.want;
    if (now > (a.blinkAt || 0)) { a.blinkUntil = now + 0.13; a.blinkAt = now + rnd(2.5, 6); }
    const blink = Math.max(a.sleepK > 0.5 ? 1 : 0, now < (a.blinkUntil || 0) ? 1 : 0, w.blink || 0);
    for (const k of POSES) q[k] += ((k === 'blink' ? blink : w[k] || 0) - q[k]) * Math.min(1, dt * (k === 'blink' ? 12 : 5));
    a.body?.pose(a, dt, now, groundAt);
  }

  // The bodies are fetched once the house is drawing, one at a time in its quiet moments, and made ready to draw
  // (their shaders built, their pictures sent to the graphics card a piece at a time) before they show.
  let bodies = null;
  async function ready(group) {
    adopt(group);
    if (!renderer) return;
    await prepare(renderer, group, camera, { into: scene, rest: whenIdle });
    const pics = new Set();
    group.traverse(o => { for (const k of ['map', 'normalMap', 'matcap']) if (o.material?.[k]) pics.add(o.material[k]); });
    for (const t of pics) { await whenIdle(); renderer.initTexture(t); }
  }
  async function loadBodies() {
    try {
      await whenIdle();
      const { loadBH22Body } = await import('./bh22body.js');
      const body = await loadBH22Body(r2);
      await ready(r2.root);
      r2.legs = body;
    } catch (e) { console.warn('[loft] BH-22\'s body could not be loaded', e); }
    try {
      const { loadPetBody } = await import('./petbody.js');
      for (const a of [pishi, jessi]) {
        await whenIdle();
        const body = await loadPetBody(a === pishi ? 'pishi' : 'jessi');
        await whenIdle();
        await ready(body.group);
        a.mouth.position.set(0, 0, 0);
        body.mouth.add(a.mouth);
        a.root.add(body.group);
        a.body = body;
      }
    } catch (e) { console.warn('[loft] the pets could not be loaded', e); }
    // Its tools last: without them BH-22 leaves the floors and the plants alone.
    try {
      await whenIdle();
      const { loadBH22Tools } = await import('./bh22body.js'), tools = await loadBH22Tools(r2, scene);
      for (const g of tools.groups) await ready(g);
      tools.use();
    } catch (e) { console.warn('[loft] BH-22\'s tools could not be loaded', e); }
  }

  const api = {
    pishi, jessi, bh22: r2, mouse,
    // BH-22 in goal for penalties at the mini goal: it rolls to `at` (three.js), faces `face`, and stays until released.
    // Returns false when it is busy (out with a glass of tea).
    keeper(at, face, onReady) {
      if (r2.state === 'tea') return false;
      endR2Fun();
      r2.speed = r2.base;
      r2.state = 'keeperGo'; r2.route = []; r2.bub.say('my goal!', now);
      const go = () => { r2.state = 'keeper'; r2.keep = { at: at.clone(), face: face.clone(), dy: 0, dive: 0, hop: 0 }; onReady?.(); };
      goTo(r2, tb(at), ok => { if (!ok) { r2.route = [at.clone()]; r2.then = go; } else go(); });
      return true;
    },
    // A dive: `dy` metres across the goal mouth (room y), with a hop of `hop` metres.
    keeperDive(dy, hop) { if (r2.keep) Object.assign(r2.keep, { dy, hop, dive: 0.45 }); },
    keeperReset() { if (r2.keep) Object.assign(r2.keep, { dy: 0, hop: 0, dive: 0 }); },
    // In goal, its word on how the penalties went, with the face to match ('happy' or 'dizzy').
    keeperSay(text, mood) { if (!r2.keep) return; r2.bub.say(text, now, 3.4); feel(mood, 3.4); },
    // Its word and face taken back when another round starts.
    keeperHush() { r2.bub.hide(); moodUntil = 0; },
    keeperRelease() {
      // Drop the walk to the goal too, or arriving after I left would put it back in goal for good.
      r2.keep = null;
      r2.route = []; r2.then = null; r2.pending = null; r2.epoch++; r2.speed = r2.base;
      if (r2.state.startsWith('keeper')) { r2.state = 'pause'; r2.timer = 1.5; r2.stops = 2; r2.bub.say('good game', now); }
    },
    // A game of tag with a pet (see tag above), and its top for a rider: the middle of it in the world, and how it tilts and
    // turns. `rider(pet)` tells it she is on it, null that she has jumped off.
    tag,
    perch(at, turn) { r2.dome.updateWorldMatrix(true, false); r2.dome.localToWorld(at.set(0, 0.148, 0)); r2.dome.getWorldQuaternion(turn); },
    rider(pet) { r2.rider = pet; },
    // The DEPLOY dance, wherever it is, unless it is out on an errand or playing its message.
    celebrate() {
      if (holoT >= 0 || ![...FREE, 'talk', 'chase'].includes(r2.state)) return false;
      r2Fun('play'); r2.bub.say('shipped!', now);
      return true;
    },
    // How BH-22 feels about something that just happened elsewhere: 'love', 'happy' or 'dizzy'.
    feel: name => feel(name),
    get mood() { return mood; },
    get holo() { return holoT >= 0; },
    // The treat jar was shaken: whoever is free comes. spots: where each eats, { pishi, jessi } in Blender axes.
    treats(spots) {
      const came = [];
      if (pishiCome(spots.pishi)) came.push('Pishi');
      if (jessiCome(spots.jessi)) came.push('Jessi');
      return came;
    },
    // Whether either of them is still on the way to the jar.
    get coming() { return pishi.state === 'totreat' || jessi.state === 'totreat'; },
    // BH-22 and Jessi go through the balcony door, so it opens for them too (the mouse droid would keep it busy).
    positions: [r2.pos, jessi.pos],
    tick(dt, t, ctx) {
      now = t; lastCtx = ctx;
      bodies ||= loadBodies();
      if (purring && now > purring) { fx?.purr(false); purring = 0; }
      playerSpeed = dt > 0 ? ctx.player.distanceTo(lastPlayer) / dt : 0;
      lastPlayer.copy(ctx.player);
      for (let i = waits.length - 1; i >= 0; i--) { const w = waits[i]; if (w.at > t) continue; waits.splice(i, 1); if (w.a.epoch === w.epoch) w.fn(); }
      if (ctx.mode === 'sit' && lastMode !== 'sit' && ctx.stand) { if (Math.random() < 0.6) bringTea(ctx.stand); else if (byFire(...ctx.stand)) comeTell(ctx.stand); }
      lastMode = ctx.mode;
      tickR2(dt, ctx); tickMood(); tickHolo(dt); tickMouse(dt, ctx); tickPishi(dt, ctx); tickJessi(dt, ctx); tickMoments(dt, ctx);
      for (const a of agents) {
        move(a, dt);
        a.root.position.copy(a.pos);
        a.root.rotation.y = a.facing;
        a.bub.tick(t);
        // Resting on something (her bed, a shelf), her shadow lies on it under her; curled up, it is as wide as she is.
        const gy = a.onFloor || a.hop ? groundAt(a.pos.x, a.pos.z, a.pos.y + 0.05) : a.pos.y;
        a.shadow.visible = a.pos.y - gy < 0.6;
        a.shadow.position.set(a.pos.x, gy + 0.012, a.pos.z);
        a.shadow.scale.setScalar(1 + 0.4 * a.sleepK);
      }
      tickPen(dt);
      botMoves.pose(dt);
      r2.vacuum?.tick(dt, (x, z) => groundAt(x, z, r2.pos.y) - r2.pos.y); r2.hose?.tick(dt);
      charge.tick(dt, (r2.state === 'dock' && !r2.moving && r2.dockT > 0.6) || (r2.state === 'greet' && r2.docked), lowPower(hourNow()));
      // Her tail goes up and fluffs out for the zoomies.
      pishi.puffK += ((pishi.state === 'zoomies' ? 1 : 0) - pishi.puffK) * Math.min(1, dt * 5);
      animatePet(pishi, dt);
      animatePet(jessi, dt);
      for (const h of hearts) {
        const k = (t - h.t0) / 1.6;
        h.s.visible = k >= 0 && k < 1;
        if (h.s.visible) { h.s.position.copy(h.base).add(V.set(h.dx * k, 0.1 + 0.45 * k, 0)); h.s.material.opacity = 1 - k; }
      }
    },
    // The closest resident in reach, shaped like the room's interact spots.
    nearest(p) {
      let best = null, bd = Infinity;
      for (const [a, id] of [[r2, 'bh22'], [pishi, 'pishi'], [jessi, 'jessi']]) {
        if (a.hop || Math.abs(p.y - a.pos.y) > 1.0 || (id === 'jessi' && a.state === 'fetch')) continue;
        // In goal, or while its message plays (the prompt would cover it), it is not offered.
        if (id === 'bh22' && (r2.state.startsWith('keeper') || holoT >= 0)) continue;
        const label = id === 'jessi' && jessi.state === 'nap' ? 'Wake Jessi' : id === 'bh22' && actionFor(id) === 'talk' && nearFire(p) ? 'Ask BH-22 for a story' : LABELS[id][actionFor(id)];
        const d = Math.hypot(p.x - a.pos.x, p.z - a.pos.z);
        if (d <= 1.1 && d < bd) { bd = d; best = items[id]; Object.assign(best, { label, x: a.pos.x, y: a.pos.y, z: a.pos.z }); }
      }
      return best;
    },
    // What pressing E next to one of them does. Returns { crouch } when it is a pet or a treat, so I bend down to them.
    act(id, ctx) {
      const what = actionFor(id);
      if (id === 'bh22') {
        if (r2.pos.distanceTo(ctx.player) > 2.5) { toast('BH-22 is out on patrol somewhere in the house.'); return null; }
        if (r2.state.startsWith('keeper') || holoT >= 0) return null;
        turnAt.bh22++;
        if (what !== 'talk') { r2Fun(what); return { crouch: what === 'pet' }; }
        if (nearFire(ctx.player)) { tellStory(true); return null; }
        // Talking interrupts whatever it was doing, so drop the errand's leftovers too.
        endR2Fun();
        r2.state = 'talk'; r2.timer = 3.5; r2.route = []; r2.pending = null; r2.epoch++;
        r2.cup.visible = false; r2.speed = r2.base;
        onEvent('bh22');
        if (holoNow({ talks: ++talks, shown: holoShown, roll: Math.random(), force: holo })) { r2.timer = HOLO_TIME; hologram(); return null; }
        // From the next chat on it may play its message, so the picture is drawn now, in spare time.
        if (!holoSp && !holoShown) later(() => { holoSp ||= holoSprite(); });
        r2.bub.say(pick(WORDS), now); sfx.word(tipAt === 0 ? 'hello' : pick(['yay', 'behbod', 'hello']), r2.pos);
        toast('BH-22: ' + TIPS[tipAt++ % TIPS.length]);
        feel('love', 2.5);
        return null;
      }
      if (id === 'pishi') {
        if (pishiShoo()) return null;
        if (pishi.onFloor) turnAt.pishi++;
        if (what === 'play') { pishiPlay(ctx); return null; }
        if (what === 'treat') { pishiTreat(ctx); return { crouch: true }; }
        // A pet: she leans into it with a slow blink, and on the floor now and then rolls over for a belly rub. Up on the
        // window sill, a seat, the keys or the desk she stays put and just enjoys it.
        const belly = pishi.onFloor && Math.random() < 0.3;
        if (pishi.onFloor) { freshPishi(); stopPishi(); pishi.state = 'petted'; pishi.timer = 4; faceTo(pishi, ctx.player, 1); }
        else if (pishi.state === 'window' || pishi.state === 'seat') pishi.timer = Math.max(pishi.timer, 8);
        Object.assign(pishi.want, { lean: belly ? 0 : 1, roll: belly ? 1 : 0, blink: 0.8 });
        pishi.blinkOff = pishi.leanOff = now + 3.5;
        love(pishi.pos.clone().add(new THREE.Vector3(0, 0.4, 0))); sfx.purr(pishi.pos); pishi.bub.say(belly ? 'belly?' : 'prrr', now, 2.5, true);
        onEvent('pishi');
        return { crouch: pishi.onFloor };
      }
      if (id === 'jessi') {
        if (jessi.state === 'nap') { jessiWake(() => { jessi.state = 'happy'; jessi.timer = 2; love(jessi.pos.clone().add(new THREE.Vector3(0, 0.5, 0))); }); return null; }
        if (what === 'fetch') { if (throwBall(ctx)) turnAt.jessi++; return null; }
        turnAt.jessi++;
        if (what === 'pet') { jessiPet(ctx); return { crouch: true }; }
        jessiTrick(ctx);
        return null;
      }
      return null;
    },
    // Which resident a click landed on, if any.
    hit(ray) {
      for (const [a, id] of [[pishi, 'pishi'], [jessi, 'jessi'], [r2, 'bh22']]) if (ray.intersectObject(a.root, true).some(h => !h.object.isSprite)) return id;
      return null;
    },
    shoo: () => pishiShoo(),
    // For the tests: the scheduler, the moment running, starting one (`force` skips the rules), the hour, the pen, the
    // about page nudge's clock.
    moments, nudge,
    get moment() { return cur?.id ?? null; },
    start: id => (BOT_CLIPS[id] ? BOT_CLIPS[id]() !== false : api.force(id)),
    force: id => (SHOW[id] ? startMoment(id, lastCtx, 'force') : QUIET[id] ? (QUIET[id](), true) : false),
    request: id => startMoment(id, lastCtx, MOMENTS[id]?.chance ? 'roll' : 'start'),
    get hour() { return hourNow(); },
    set hour(h) { hourPin = h; },
    get pen() { return penSt.at; },
  };
  return api;
}
