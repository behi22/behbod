import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { piece, mesh, glow, sph, cyl, PAINT } from './shapes.js';
import { b2t } from './engine.js';
import { softShadow } from './softshadow.js';
import { makeRopeToy } from './ropetoy.js';
import { byFire, askAgain } from './pure/shahnameh.js';
import { thin, asLight, thinShape } from './bh22lights.js';
import { band, fill } from './pure/bh22lines.js';
import { JOINTS, MOODS, heart, arch, cross, holoNow, HOLO_TIME, HOLO_TEXT, NUDGE, makeNudge } from './pure/bh22.js';
import { makeMoments, MOMENTS, pickMoment, zoomiesBoost, lowPower } from './pure/moments.js';
import { aim, wayAt, secsOf, besideOf, dealer, fly, BALL_R, MOUTH, DOOR } from './pure/jessi.js';
import { TREE, inPocket, airBoxes, sightBoxes, PEN, PLANTS, SCOPE, TOY, HOWL, STILL, AWAY, atTea } from './pure/residents.js';
import { vanTime } from './pure/calendar.js';
import { HOWL_SECS } from './audio/pure/residentsound.js';
import { RIM } from './pure/brink.js';
import { whenIdle } from './pure/slices.js';
import { makeMoves } from './petmoves.js';
import { makePishi } from './pishi.js';
import { makePetting } from './petting.js';
import { makeTogether } from './together.js';
import { makeRoom } from './pure/petclear.js';
import { prepare } from './range/room.js';
import { drawAhead } from './drawahead.js';
import { makeMoves as makeBotMoves } from './bh22moves.js';
import { wrap } from './pure/drive.js';
import { DANCE, JOY, PET, GREET, dance as danceAt, joy, petted, greeting, pourTea, offerTea, chat } from './pure/bh22acts.js';
import { planLanes, startLanes, workLanes } from './pure/bh22tools.js';
import { makeCharge } from './bh22charge.js';
import { BUMP, TOUCH, KEEP, CLEAR, PAST, gap, ahead, discs, pushing, pinning } from './pure/giveway.js';
import { penOf } from './pure/pen.js';

// The loft's residents: BH-22 the droid, Pishi the tabby and white cat and Jessi the white Shih Tzu.
// They walk the same path grid I do and run small daily routines. BH-22's and the pets' bodies are models
// (bh22body.js, petbody.js) that load once the house is drawn; until then each is an empty frame.
const tb = v => [v.x, -v.z, v.y];
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const V = new THREE.Vector3(), V1 = new THREE.Vector3();

// BH-22, the Hopper (his pick for step 5: B, in the near-black of the loading screen's robot): a rounded body with a
// glass face and dot-matrix eyes, an antenna, a thin teal light line, and two legs that end in wheels. About 40 cm tall.
// Its body arrives after the house is up (bh22body.js); until then these parts hold nothing.
// `dome` is the upper body, which turns to look around; `eye` holds the eyes (squashed to blink); `rgb` is the
// light line's material; the wheels sit on the robot itself, so the body can tip while they stay on the floor.
const light = (r, g, b) => { const m = glow(r, g, b); m.userData.lamp = 'glow'; return m; };
function buildBH22() {
  const root = new THREE.Group(), body = new THREE.Group(), dome = new THREE.Group(), eye = new THREE.Group(), tip = new THREE.Group(), cup = new THREE.Group();
  root.add(body); body.add(dome); dome.add(eye, tip, cup);
  dome.position.y = JOINTS.dome;
  eye.position.set(...JOINTS.eye);
  tip.position.set(...JOINTS.tip);
  // The glass of tea it brings, on its head.
  cup.position.set(...JOINTS.cup); cup.visible = false;
  const wheels = [1, -1].map(s => { const w = new THREE.Group(), [x, y, z] = JOINTS.wheel; w.position.set(s * x, y, z); root.add(w); return w; });
  const eyeMat = thin(light(0.4, 2.6, 2.3));
  return { root, body, dome, eye, round: [], eyeMat, eyeLit: eyeMat.color.clone(), tip, cup, wheels, rgb: thin(light(0.2, 1.5, 1.35)), tipMat: light(2.0, 1.65, 1.35), statusMat: light(2.2, 1.1, 0.12), legs: null };
}

// The poses a pet can ease into on top of walking, sitting and sleeping (see pure/petpose.js): `up` lifts the head
// (a yawn, a howl).
const POSES = ['bow', 'paw', 'roll', 'beg', 'groom', 'lean', 'blink', 'up', 'open'];

// Pishi the tabby and white cat and Jessi the Shih Tzu in her puppy cut: their bodies (petbody.js) arrive after the
// house is up; until then `root` holds nothing. `mouth` is where she carries the ball and the toy.
function petShell() {
  const root = new THREE.Group(), mouth = new THREE.Object3D();
  mouth.position.set(0, 0.25, 0.25);
  root.add(mouth);
  return { root, mouth, body: null };
}

// `r`: how wide the body over it is; the shadow fades out half as far again.
const DARK = 0.75;
// How near one of them is for me to stroke her where I stand, left alone (metres).
const STROKED = 1.2;
function blob(scene, r) {
  const m = softShadow(r * 1.5, DARK);
  scene.add(m);
  return m;
}

// A speech bubble over a head. `quiet` bubbles (snoring, purring) are dark and small. `off`: where there is something close
// over that head it is said beside it, on the side away from this place (me).
function bubble(parent, y, camera) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 112;
  const g = penOf(c), tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  // Half a metre nearer to the eye than it is, so that my hand on a pet does not cover its words; a wall still does.
  sp.material.onBeforeCompile = o => { o.vertexShader = o.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', 'gl_Position = projectionMatrix * mvPosition; vec2 nearer = (projectionMatrix * vec4(mvPosition.xy, min(mvPosition.z + 0.5, -0.1), 1.0)).zw; gl_Position.z = nearer.x / nearer.y * gl_Position.w;'); };
  sp.scale.set(0.5, 0.22, 1); sp.position.y = y; sp.visible = false; sp.renderOrder = 6;
  parent.add(sp);
  let until = 0;
  const right = new THREE.Vector3(), at = new THREE.Vector3();
  return {
    say(text, t, dur = 2.8, quiet = false, off = null) {
      g.clearRect(0, 0, 256, 112);
      // A line too long for the bubble is set smaller to fit, never squeezed.
      g.font = '600 38px system-ui, sans-serif';
      const full = g.measureText(text).width;
      if (full > 222) g.font = `600 ${Math.floor(38 * 222 / full)}px system-ui, sans-serif`;
      const w = Math.min(244, g.measureText(text).width + 44), x = (256 - w) / 2;
      g.fillStyle = quiet ? 'rgba(18,22,30,.8)' : 'rgba(250,250,248,.95)';
      g.beginPath();
      if (g.roundRect) g.roundRect(x, 6, w, 74, 30); else g.rect(x, 6, w, 74);
      const side = !off || !camera ? 0 : parent.getWorldPosition(at).sub(off).dot(right.setFromMatrixColumn(camera.matrixWorld, 0)) < 0 ? -1 : 1, foot = 128 - side * (w / 2 - 4);
      if (side) { g.moveTo(foot, 30); g.lineTo(foot - side * 24, 52); g.lineTo(foot, 60); } else { g.moveTo(116, 79); g.lineTo(128, 104); g.lineTo(142, 79); }
      g.fill();
      sp.center.set(side ? (foot - side * 64) / 256 : 0.5, side ? 1 : 0.5);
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
  'Sit down by the fire and I will come and offer you a story from the Shahnameh.',
  'The reading chair in the library has all fourteen Shahnameh stories. Sit in it and pick one.',
  'The red book in the library is not a book.',
  'Press G to flip your hood, O for the wardrobe.',
  'Three stars on a stage at the range unlocks the gold kit.',
  'Sit at the desk and type help.',
  'Jessi loves the ball. Press E next to her.',
  'Look through the telescope on the balcony. Something is up there.',
];
const WORDS = ['beep', 'boop', 'bwee!', 'brrt', 'dweet', 'bip bip'];

// `fx` is the audio module's effects (positioned in the room).
// `findPath(from, to)` resolves to a path or null (planned off the main thread); `clear(from, to)` says whether a straight
// line between two points stays on walkable floor.
// `fan`: where BH-22 stands to switch the desk fan on (Blender axes) and the fan itself (three's); `holo` shows its rare
// hologram on the first chat (?holo). `house`: the piano (its notes), and what is going on: music(), 'piano' or 'record'
// or null; sun(), the sun's direction while its beams shine in, or null; dark() and clear(), the sky outside; about(),
// whether the about page has been read. Each frame's `ctx.free`: I am out in the house with nothing open; `ctx.room`: where
// I am and am about to be moved to, which BH-22 keeps out of; `ctx.going`: which way I mean to walk.
// `story`, the storybook: ready() has it fetched and says which story was left part way with BH-22, open() opens it.
export function makeCreatures(scene, meta, { findPath, clear, groundAt, fx, onEvent = () => {}, toast = () => {}, fan = null, holo = false, house = {}, renderer = null, camera = null, adopt = () => {}, coarse = false, toScreen = () => false, story }) {
  const P = meta.points, agents = [], waits = [], lastPlayer = new THREE.Vector3();
  const items = Object.fromEntries(['bh22', 'pishi', 'jessi'].map(id => [id, { id, r: 1.1, label: '', x: 0, y: 0, z: 0 }]));
  // Pressing E takes turns through each one's things to do, so a visit is never the same thing twice running.
  const TURNS = { pishi: ['pet', 'treat'], jessi: ['fetch', 'pet', 'trick'], bh22: ['talk', 'pet', 'play'] };
  const LABELS = {
    pishi: { pet: 'Pet Pishi', treat: 'Give Pishi a treat' },
    jessi: { fetch: 'Throw the ball for Jessi', pet: 'Pet Jessi', trick: 'Ask Jessi for a trick' },
    bh22: { talk: 'Talk to BH-22', pet: 'Pet BH-22', play: 'Play with BH-22' },
  };
  const turnAt = { pishi: 0, jessi: 0, bh22: 0 };
  // Up on the sill or the tree, Pishi can only be petted.
  const actionFor = id => (id === 'pishi' && !pishi.onFloor ? 'pet' : TURNS[id][turnAt[id] % TURNS[id].length]);
  let now = 0, lastMode = 'walk', wasSeated = false, lastCtx = null, playerSpeed = 0, room = [];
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
  const me2 = [0, 0];
  const teaNow = p => { me2[0] = p.x; me2[1] = -p.z; return atTea(me2); };
  const blip = (fn, a, player) => (a.here !== false && (!player || a.pos.distanceTo(player) < 9) ? fn(a.pos) : null);
  const sfx = {
    chirp: p => fx.bh22(pick(['', 'curious', 'curious']), p),
    alert: p => fx.bh22('alert', p),
    word: (w, p) => fx.bh22Word(w, p),
  };
  // Their recorded voices, each moment by its name (see audio/residents.js); with `player`, only within earshot of them.

  // How the pets get about (petmoves.js); the doors open for them.
  const opens = n => n === 'slider_slide' || n === 'secret_door';
  const indoors = makeRoom(meta.colliders, opens), moves = makeMoves({ groundAt, room: indoors, air: makeRoom(airBoxes(meta.colliders), opens), solid: makeRoom(sightBoxes(meta), opens).near, others: () => about });
  // Whom the pets mind on their way: me (on my feet; seated, the seat is in the way already) and BH-22, and how each moves.
  const walkers = [0.2, 0.18].map(r => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0, r })), about = [];
  function watch(o, p, dt) {
    const x = (p.x - o.x) / dt, z = (p.z - o.z) / dt, on = Math.hypot(x, z) < 6 ? 1 - Math.exp(-dt * 12) : 1, k = on === 1 ? 0 : 1;
    o.vx += (x * k - o.vx) * on; o.vz += (z * k - o.vz) * on; o.x = p.x; o.y = p.y; o.z = p.z;
  }
  function agent(model, speed, headY, shadowR) {
    const a = { ...model, pos: new THREE.Vector3(), facing: 0, speed, base: speed, route: [], then: null, pending: null, hop: null, hailed: 0,
      moving: false, state: '', timer: 0, here: true, sitK: 0, sleepK: 0, epoch: 0, onFloor: true, bub: bubble(model.root, headY, camera), shadow: blob(scene, shadowR),
      pose: Object.fromEntries(POSES.map(k => [k, 0])), want: {} };
    scene.add(model.root); agents.push(a);
    return a;
  }
  function place(a, p) { a.pos.copy(p); a.route = []; a.hop = null; a.then = null; a.epoch++; }
  // Paths are planned off the main thread; the answer arrives a frame or two later and is dropped if the resident has
  // been given something else to do in the meantime. From the cat tree's pocket, which the walk grid cannot plan from,
  // Pishi first walks straight out through the gap.
  // `on`: more points to walk straight on to from there, in the same go; `reach`: BH-22's way ends that near; `exact`: a pet
  // stops just there, not at the middle of the way finder's cell round it; `past`: places BH-22's way goes round (discs).
  function goTo(a, target, then, { on = [], reach = 0, exact = false, past = [] } = {}) {
    if (a === pishi && a.onFloor && !a.hop && inPocket(tb(a.pos))) {
      const epoch = ++a.epoch;
      a.pending = null; a.route = [b2t(...TREE.gap), b2t(...TREE.reach)];
      a.then = () => { if (a.epoch === epoch) plan(a, target, then, on, 0, exact); };
      return;
    }
    plan(a, target, then, on, reach, exact, past);
  }
  // Everyone's ways keep off the floors' edges; BH-22's go round my room too, and end beside it when that is where they lead.
  function plan(a, target, then, on = [], reach = 0, exact = false, past = []) {
    a.route = []; a.hop = null; a.then = null;
    const epoch = ++a.epoch;
    a.pending = true;
    if (a === r2) Object.assign(r2, { goal: target, reach, past, aside: false, detour: false, lost: null });
    findPath(tb(a.pos), target, a === r2 ? { avoid: [...discs(room), ...past], reach, rim: RIM } : { rim: RIM }).then(p => {
      if (a.epoch !== epoch) return;
      a.pending = null;
      if (!p) { then?.(false); return; }
      if (exact && clear(p.at(-2) || p[0], target)) p.splice(Math.max(1, p.length - 1), 1, target);
      a.route = [...p.slice(1).map(q => b2t(...q)), ...on]; a.then = then; a.onFloor = true;
      if (!a.route.length) { a.then = null; then?.(true); }
    });
  }
  function hop(a, to, then, next = []) {
    a.epoch++;
    moves.jump(a, to, then, next);
  }
  const hops = (a, [to, ...next], then) => hop(a, to, then, next);
  function wait(a, sec, fn) { waits.push({ a, epoch: a.epoch, at: now + sec, fn }); }
  function turn(a, dx, dz, dt, k = 10) {
    if (Math.abs(dx) + Math.abs(dz) < 1e-5) return;
    let d = Math.atan2(dx, dz) - a.facing; d = Math.atan2(Math.sin(d), Math.cos(d));
    a.facing += d * Math.min(1, dt * k);
  }
  // With Pishi on its top, or on her way up or down, and something else on its mind already: it stands still till she is off.
  const carriesHer = () => !!(pishi.riding || pishi.hop?.mount), waitsForHer = () => carriesHer() && (r2.state !== 'ride' || (!!pishi.hop && !pishi.hop.b.mount));
  function move(a, dt) {
    if (a === r2) { botMoves.tick(dt, now, waitsForHer()); if (botMoves.stopped) heldUp(dt); else r2.held = Math.max(0, r2.held - dt); return; }
    if (now < a.hailed && (a === pishi ? pishiFree() : jessiFree())) moves.heed(a, r2.pos);
    moves.tick(a, dt);
  }
  const faceTo = (a, p) => (a === r2 ? botMoves.face(p) : moves.face(a, Math.atan2(p.x - a.pos.x, p.z - a.pos.z)));

  // Hearts that float up when someone is happy.
  const heartTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = penOf(c); g.fillStyle = '#ff5a7a';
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
  place(r2, dock); r2.facing = Math.PI / 2; r2.state = 'dock'; r2.timer = rnd(12, 22); r2.stops = 0; r2.dockT = 5;
  // How it drives and holds itself. Its dock's plate is a little higher than the floor; the doors open for it.
  const doors = new Set(meta.doors.map(d => d.collider));
  const onPets = [];
  const botMoves = makeBotMoves(r2, {
    ground: (x, z, y) => (Math.hypot(x - dock.x, z - dock.z) < DOCK_R ? Math.max(DOCK_TOP, groundAt(x, z, y)) : groundAt(x, z, y)),
    solid: meta.colliders.filter(c => !doors.has(c.name)).map(c => ({ x0: c.min[0], x1: c.max[0], z0: -c.max[1], z1: -c.min[1], y0: c.min[2], y1: c.max[2] })),
    others: () => { onPets.length = 0; for (const a of [pishi, jessi]) if (a.onFloor && Math.abs(a.pos.y - r2.pos.y) < 0.3) onPets.push(a.pos); return onPets; },
    room: () => room,
    coming: () => (lastCtx?.going.x || lastCtx?.going.z ? ahead(lastCtx.player, lastCtx.going, 1.2) : []),
  });
  const charge = makeCharge(r2, scene, new THREE.Vector3(dock.x, DOCK_TOP, dock.z));
  let tipAt = 0;
  const nudge = makeNudge();

  // ---------- BH-22 and I give each other room ----------
  // Held up by me: it waits a moment, then finds a way round, and when there is none gives the errand up. In my room, or
  // walked into for a while: it rolls aside, then goes on with what it was doing once it has found a way there from where
  // it now stands (`lost`: the place it left its way at, until then).
  const WAIT = 0.6, GIVE_UP = 8;
  // Standing at something that only works from there (still rolling to it, it makes way as ever).
  const POSED = ['dock', 'fanOn', 'dance', 'pen', 'water', 'scope', 'petted', 'play', 'startle'], posed = () => (POSED.includes(r2.state) || (r2.state === 'greet' && r2.docked)) && !r2.route.length;
  Object.assign(r2, { goal: null, reach: 0, past: [], aside: false, detour: false, lost: null, held: 0, pushed: 0, asking: false, askAt: 0 });
  // The last bit of an errand, straight on where the walk grid does not go. `then(false)`: I never made way.
  function lastLeg(points, then) { r2.goal = r2.lost = null; r2.aside = r2.detour = false; r2.route = points; r2.then = then; }
  function ask(to, opts, then) {
    if (r2.asking || now < r2.askAt) return;
    r2.asking = true; r2.askAt = now + 0.5;
    const epoch = r2.epoch;
    findPath(tb(r2.pos), to, { ...opts, rim: RIM }).then(p => {
      r2.asking = false;
      if (p && r2.epoch === epoch && !r2.pending) then(p.slice(1).map(q => b2t(...q)));
    });
  }
  function heldUp(dt) {
    r2.held += dt;
    if (r2.held > GIVE_UP) {
      const then = r2.then;
      r2.held = 0; r2.route = []; r2.then = r2.lost = null;
      then?.(false);
    } else if (r2.lost || (r2.held > WAIT && r2.goal)) {
      ask(r2.goal || r2.lost, { avoid: [...discs(room), ...r2.past], reach: r2.goal ? r2.reach : 0 }, way => {
        if (!r2.route.length || !(way.length || r2.lost)) return;
        r2.route = r2.goal ? (way.length ? way : [r2.pos.clone()]) : [...way, ...r2.route];
        r2.lost = null; r2.detour = true;
      });
    }
  }
  function stepAside(lane) {
    const again = () => r2.aside && r2.route.length > 0;
    if (again() && r2.held < WAIT) return;
    // Held up by me on its way aside too, it takes the nearest place I can just get past it at.
    ask(null, { avoid: discs([...room, ...lane], again() ? PAST : CLEAR, true) }, way => {
      if (!way.length) return;
      if (again()) { r2.route = way; r2.held = 0; return; }
      const { route, then } = r2, left = r2.lost || tb(r2.pos);
      r2.aside = true; r2.lost = null; r2.route = way;
      r2.then = () => {
        r2.aside = false;
        if (route.length) Object.assign(r2, { route, then, lost: left, held: 0, askAt: 0 });
      };
    });
  }
  const meWas = new THREE.Vector3();
  function tickRoom(dt, ctx) {
    const speed = Math.hypot(ctx.player.x - meWas.x, ctx.player.z - meWas.z) / Math.max(dt, 1e-3);
    meWas.copy(ctx.player);
    if (botMoves.hopping || r2.state.startsWith('keeper')) return;
    if (gap(room, r2.pos) < TOUCH - 0.005) {
      if (posed()) { r2Fresh(); r2.state = 'pause'; r2.timer = 2; }
      stepAside([]);
      return;
    }
    r2.pushed = (pushing(ctx.player, ctx.going, r2.pos) || pinning(ctx.player, ctx.going, speed, r2.pos)) && !posed() ? r2.pushed + dt : 0;
    if (r2.pushed > WAIT) stepAside(ahead(ctx.player, ctx.going));
  }

  // Its moods show in its eyes. Each mood's eyes are made the first time they are needed: flat shapes in the eyes' own
  // glow, where the round eyes were.
  const moodEyes = {};
  function eyesFor(kind) {
    if (moodEyes[kind]) return moodEyes[kind];
    const shapes = kind === 'hearts' ? [fill(heart())] : (kind === 'arcs' ? [arch()] : cross()).map(band), geos = [];
    for (const s of [-1, 1]) for (const o of shapes) geos.push(thinShape(o).translate(s * 0.03, 0, 0.0025));
    const m = new THREE.Mesh(mergeGeometries(geos), r2.eyeMat);
    for (const g of geos) g.dispose();
    m.visible = false; r2.eye.add(m); asLight(m);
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
    const g = penOf(c), ink = a => `rgba(150,225,255,${a})`;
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
      const miss = () => { r2.state = 'pause'; r2.timer = 1; r2.speed = r2.base; fanMiss = now; };
      if (!ok) { miss(); return; }
      // The walk grid keeps clear of the desk, so it rolls the last bit straight on.
      lastLeg([b2t(...fan.spot)], there => (there ? Object.assign(r2, { state: 'fanOn', timer: 1.8, funT: 0, switched: false, speed: r2.base }) : miss()));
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
    // Sent out of my way half round: it starts again from the front.
    if (r2.docking && r2.aside && r2.route.length) { r2.docking = 'again'; return; }
    if (r2.docking === 'again') { goHome(); return; }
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
  function goHome() {
    r2.state = 'home';
    r2.docking = '';
    goTo(r2, [P.bh22_dock[0] + 0.8, P.bh22_dock[1], 0], ok => { r2.timer = ok ? 15 : 3; if (ok) r2.docking = 'round'; else r2.state = 'pause'; });
  }
  function r2Next() {
    if (r2.stops-- <= 0) { goHome(); return; }
    r2.state = 'patrol';
    if (Math.random() < 0.3 && jessi.here && jessi.onFloor) { callOn(jessi); return; }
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
    if (pet === jessi && jessi.state !== 'nap') wait(jessi, 1.1, () => { jessi.bub.say('woof!', now); bark('hello', lastPlayer); });
  }
  function tickGreet(dt) {
    const pet = r2.pal, act = botMoves.act, t = (r2.funT += dt);
    if (r2.docked) act.headYaw = Math.max(-1, Math.min(1, wrap(Math.atan2(pet.pos.x - r2.pos.x, pet.pos.z - r2.pos.z) - r2.facing)));
    else botMoves.face(pet.pos);
    botMoves.perform(greeting, t);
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
  // A pet that means to walk right where it stands: it rolls out of her way, and she waits for that.
  function makeWay(pet) {
    const to = moves.ahead(pet)[0];
    if (!to || !pet.onFloor) return;
    const dx = to.x - pet.pos.x, dz = to.z - pet.pos.z, len = Math.hypot(dx, dz) || 1, px = r2.pos.x - pet.pos.x, pz = r2.pos.z - pet.pos.z;
    const on = (px * dx + pz * dz) / len, side = (px * dz - pz * dx) / len;
    if (on < 0 || on > len + 0.3 || Math.abs(side) > 0.36) return;
    for (const k of side < 0 ? [-1, 1] : [1, -1]) {
      const x = r2.pos.x + (dz * (k * 0.5 - side) + dx * 0.15) / len, z = r2.pos.z + (dz * 0.15 - dx * (k * 0.5 - side)) / len;
      if (!onGrid(x, z, r2.pos.y) || !botMoves.open(r2.pos.x, r2.pos.z, x, z, 0.13) || Math.abs(groundAt(x, z, r2.pos.y) - r2.pos.y) > 0.02 || gap(room, { x, y: r2.pos.y, z }) < KEEP) continue;
      pet.hailed = now + 2.2;
      lastLeg([new THREE.Vector3(x, r2.pos.y, z)], () => { pet.hailed = 0; });
      return;
    }
  }
  const BESIDE = 0.8;
  function bringTea(stand) {
    if (!FREE.includes(r2.state) || r2.state === 'home') return;
    r2.state = 'tea'; r2.offered = false;
    const giveUp = () => { r2.cup.visible = false; r2.speed = r2.base; r2.state = 'pause'; r2.timer = 1; r2.stops = 1; };
    goTo(r2, [14.6, 9.4, 0], ok => {
      if (!ok) { giveUp(); return; }
      r2.cup.visible = true; r2.speed = 0.6; r2.funT = 0; r2.bub.say('pouring', now);
      // Only a glass that reaches me counts: if I have stood up or it cannot get there, it takes the tea back. It stops
      // beside where I stand up, never on it.
      wait(r2, 2, () => goTo(r2, stand, ok2 => {
        if (!ok2 || lastMode !== 'sit' || r2.pos.distanceTo(lastPlayer) > 2.5) { r2.bub.say('oh', now); giveUp(); return; }
        r2.funT = 0; r2.offered = true;
        r2.bub.say('tea!', now); blip(sfx.chirp, r2);
        toast('BH-22 brought you a glass of tea.'); onEvent('tea');
        wait(r2, 2.5, giveUp);
      }, { reach: BESIDE }));
    });
  }
  const nearFire = p => byFire(p.x, -p.z, p.y);
  // Sat down by the fire: it comes over and asks once if I want a story, or to read on in the one we left. It never opens
  // the storybook by itself, and once turned down it asks again only the next time I sit there.
  const OFFER = 45;
  let asked = false, askAfter = 0, misses = 0;
  function comeAsk(ctx) {
    if (ctx.mode !== 'sit' || !ctx.stand || !byFire(...ctx.stand)) { asked = false; if (misses) misses = askAfter = 0; return; }
    if (!ctx.seated || asked || now < askAfter || !FREE.includes(r2.state)) return;
    const later = () => { if (r2.state === 'toStory') { r2.state = 'pause'; r2.timer = 1; askAfter = now + 5; } };
    r2.state = 'toStory';
    goTo(r2, ctx.stand, ok => {
      if (!ok || r2.pos.distanceTo(lastPlayer) > 2.5) { later(); return; }
      story.ready().then(left => {
        if (r2.state !== 'toStory' || lastMode !== 'sit') { later(); return; }
        asked = true;
        Object.assign(r2, { state: 'offer', timer: OFFER, more: !!left });
        r2.bub.say(left ? 'read on?' : 'story time?', now); sfx.word('hello', r2.pos); feel('love', 2);
        toast(left ? `BH-22: Want to read on? We stopped in ${left}.` : 'BH-22: Want to hear a story from the Shahnameh?');
      }, () => { later(); askAfter = now + askAgain(++misses); });
    }, { reach: BESIDE });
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
      botMoves.perform(petted, t);
      r2.eyeMat.color.set('#ff5a9a');
      if (t > PET.shiver && mood !== 'love') { feel('love', 2); love(V.copy(r2.pos).setY(r2.pos.y + 0.45)); }
    } else {
      // Its lights run through the colours.
      faceTo(r2, ctx.player, dt);
      botMoves.perform(joy, t);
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
    botMoves.perform(danceAt, f);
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
    botMoves.jump(botMoves.fits(back.x, back.z) && gap(room, back) > KEEP ? -0.18 : 0, 0.07);
  }
  // Vacuuming: it finds a clear bit of floor nearby, its floor tool comes out of its belly, it works the floor lane by lane,
  // and the tool goes away again.
  let job = null;
  // Too tight where it is, it goes to the nearest of these first.
  const OPEN = [[14, 9, 0], [8, 6, 0], [2.6, 2.4, 0], [17, 3.6, 0.45]];
  const lanesHere = () => { const y = r2.pos.y; return planLanes({ x: r2.pos.x, z: r2.pos.z, yaw: r2.facing }, (x, z) => Math.abs(groundAt(x, z, y) - y) < 0.02 && botMoves.clearOf(x, z, y, 0.24) > 0 && gap(room, { x, y, z }) > CLEAR && onGrid(x, z, y)); };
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
    // Walked into, it makes way first, and works on from where that leaves it.
    if (r2.aside && r2.route.length) { job.moved = true; return; }
    if (job.moved) { const plan = job.at !== 'away' && lanesHere(); job = plan ? { plan, at: 'face' } : { at: 'away' }; if (!plan) r2.vacuum.want = 0; }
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
      if ((r2.humAt -= dt) < 0) { r2.humAt = 0.45; blip(fx.hum, r2, lastPlayer); }
      act.pitch = 0.03;
      const more = workLanes(job.lanes, botMoves.bot, 0.36, act);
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
      lastLeg([pot.clone().addScaledVector(d, HOSE_AT).setY(r2.pos.y)], there => {
        if (!there) { r2.state = 'pause'; r2.timer = 1; return; }
        // The water lands on the soil, a hand's breadth inside the rim on its own side.
        d.copy(r2.pos).sub(pot).setY(0).normalize();
        const soil = pot.clone().addScaledVector(d, plant.r - 0.055); soil.y = pot.y + plant.soil;
        r2.hose.aim(soil, pot.y + (plant.rim ?? plant.soil + 0.03));
        r2.waterT = 0; r2.hose.want = 1;
      });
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
      if (!r2.hose.pouring) { r2.hose.pouring = true; fx.pour(r2.pos); }
      // It bobs with each gulp.
      act.y = -0.006 - 0.006 * Math.sin(t * 9); act.headRoll = 0.06 * Math.sin(t * 2.2);
      return;
    }
    r2.hose.pouring = false; r2.hose.want = 0;
    if (r2.hose.out > 0) return;
    stopWater(); r2.state = 'pause'; r2.timer = 2; feel('happy', 1.6); r2.bub.say('all better', now, 1.8);
  }
  function stopWater() { if (r2.hose) Object.assign(r2.hose, { want: 0, pouring: false }); r2.waterT = -1; }
  // A clear night: out to the telescope on the balcony, looking up a while with hearts in its eyes.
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
    faceTo(r2, SCOPE_LOOK, dt); feel('love', 0.3);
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
      const miss = () => { cat.pen.rest(); r2.state = 'pause'; r2.timer = 1; };
      if (!ok) { miss(); return; }
      lastLeg([b2t(...PEN.pick)], there => { if (!there) miss(); else { cat.pen.carry(r2); r2.penT = 0; r2.bub.say('got it', now); } });
    });
  }
  function tickR2Pen(dt) {
    if (r2.penT < 0) return;
    faceTo(r2, V.set(cat.pen.home.x, r2.pos.y, cat.pen.home.z), dt);
    const t = (r2.penT += dt);
    r2.tip.scale.setScalar(t > 0.8 && t < 1.3 ? 1.8 : 1);
    if (t > 1 && cat.pen.at === 'carry') cat.pen.toss();
    if (t < 2.4) return;
    r2.tip.scale.setScalar(1);
    r2.bub.say('there', now); blip(sfx.chirp, r2, lastPlayer);
    r2.state = 'pause'; r2.timer = 2; r2.stops = Math.min(r2.stops, 1);
  }
  function tickR2(dt, ctx) {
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
    else if (r2.state === 'tea') tickTea(dt);
    else if (r2.state === 'fanOn') tickFanOn(dt, ctx);
    else if (r2.state === 'dance') tickDance(dt);
    else if (r2.state === 'pen') tickR2Pen(dt);
    else if (r2.state === 'vacuum') tickVacuum(dt);
    else if (r2.state === 'water') tickWater(dt);
    else if (r2.state === 'scope') tickScope(dt);
    else if (r2.state === 'nudge') tickNudge(dt, ctx);
    else if (r2.state === 'startle') { if ((r2.timer -= dt) < 0) { r2.state = 'pause'; r2.timer = 1.5; } }
    else if (r2.state === 'offer') {
      faceTo(r2, ctx.player, dt);
      // Stood up or left waiting, it goes back to its rounds.
      if ((r2.timer -= dt) < 0 || ctx.mode !== 'sit') { r2.state = 'pause'; r2.timer = 2; }
    } else if (r2.state === 'talk') {
      faceTo(r2, ctx.player, dt);
      // Its message needs a steady hand; a word comes with a nod.
      if (holoT >= 0) { botMoves.act.y = -0.03; botMoves.act.headPitch = -0.1; } else chat(3.5 - r2.timer, botMoves.act);
      if ((r2.timer -= dt) < 0) { r2.state = 'pause'; r2.timer = 1; }
    }
    if (fan && ctx.fanCall && FREE.includes(r2.state) && now - fanMiss > 20) toFan();
    // Walked into, it says so, x x; only if I am still up against it a moment after the touch, so walking up to say hello is none.
    const moving = playerSpeed > 1.3 && playerSpeed < 12, against = Math.hypot(ctx.player.x - r2.pos.x, ctx.player.z - r2.pos.z) < BUMP && Math.abs(ctx.player.y - r2.pos.y) < 0.6;
    if (!touchAt && moving && now - bumpAt > 4 && against) touchAt = now;
    if (touchAt && now - touchAt > 0.25) {
      touchAt = 0;
      if (against && [...FREE, 'talk', 'fan'].includes(r2.state)) { bumpAt = now; feel('dizzy'); r2.bub.say('oof!', now); blip(p => fx.bh22('sad', p), r2, ctx.player); }
    }
    // Resting, it is glad of Pishi or Jessi coming by.
    if ((r2.state === 'dock' || r2.state === 'pause') && now - fondAt > 40) {
      const near = a => a.onFloor && within(a, r2.pos, 1) && clear(tb(r2.pos), tb(a.pos)), who = near(pishi) ? pishi : near(jessi) ? jessi : null;
      if (who) greet(who);
    }
    if (r2.state === 'pause' && !r2.moving) for (const a of [pishi, jessi]) if (a.moving && within(a, r2.pos, 0.9) && now > a.hailed) makeWay(a);
  }

  // ---------- the floor grid Pishi's zoomies pick from ----------
  const FLOOR = [];
  for (let x = 1.5; x < 21; x += 1.6) for (let y = 1.5; y < 14.4; y += 1.6) FLOOR.push([x, y, 0]);
  // ---------- Pishi (pishi.js) ----------
  const pishi = agent(petShell(), 0.6, 0.48, 0.16);
  moves.join(pishi, 'pishi');
  const cat = makePishi(scene, meta, {
    pishi, moves, place, goTo, hops, groundAt, clear, room: indoors, love, moments, onEvent, house, jessi: () => jessi, busy: () => r2.state === 'pen', blob: r => blob(scene, r), toast,
    voice: what => { if (!lastCtx || pishi.pos.distanceTo(lastCtx.player) < 9) fx.pishi(what, pishi.pos); },
    purr: secs => fx.purr(pishi.pos, secs),
    clink: (on, at) => { if (at.distanceTo(lastPlayer) < 9) fx.pen(on, at); },
    fright: () => { const near = r2Free() && r2.pos.distanceTo(pishi.pos) < 2.2; if (near) r2Startle(); return near; },
  });

  // ---------- Jessi ----------
  const jessi = agent(petShell(), 0.65, 0.52, 0.2);
  const bed = b2t(...P.jessi_bed), bedFloor = [13.6, 13.5, 0];
  place(jessi, bed); jessi.state = 'nap'; jessi.timer = rnd(25, 50); jessi.onFloor = false;
  moves.join(jessi, 'jessi');
  // It comes with her (tennisball.js); until then nobody can throw it.
  const ball = new THREE.Group(), ballShadow = blob(scene, 0.048);
  ball.visible = ballShadow.visible = false; scene.add(ball);
  const ballAt = [0, 0, 0];
  let flight = null, ballGone = 0;
  const JESSI_GO = [[11.5, 12.6, 0], [14.6, 9.4, 0], [10.4, 7.0, 0], [3.0, 13.0, 0], [16.5, 12.0, 0], meta.spots.lounge].filter(Boolean);
  // Whatever she was doing is over; what starts now is given up if it is still going after 40 seconds.
  const stopJessi = () => { jessi.route = []; jessi.pending = null; jessi.epoch++; jessi.guard = now + 40; jessi.speed = jessi.base; jessi.calls = (jessi.calls || 0) + 1; moves.stop(jessi); hand.stop(); };
  const hand = makePetting(jessi, 'jessi', { moves, room: indoors, groundAt });
  const toward = p => Math.atan2(p.x - jessi.pos.x, p.z - jessi.pos.z);
  // What is to follow, unless she has been given something else to do in the meantime.
  const still = fn => { const e = jessi.epoch; return () => { if (jessi.epoch === e) fn(); }; };
  // One of her clips, once she faces `p` (or as she stands): `marks` by seconds into it, `then` at its end.
  function perform(clip, p, { then = null, last = 0, marks = {} } = {}) {
    const play = still(() => moves.play(jessi, clip, { last, marks: Object.fromEntries(Object.entries(marks).map(([t, fn]) => [t, still(fn)])), then: then && still(then) }));
    if (p) moves.face(jessi, toward(p), play); else play();
  }
  // A bark, her head thrown up with it.
  const speak = (what, player) => blip(p => fx.jessi(what, p), jessi, player);
  const bark = (what, player) => { moves.play(jessi, 'bark'); speak(what, player); };
  // Out of breath: over whatever she does next.
  const pant = () => moves.play(jessi, 'pant');
  const loveHer = () => love(jessi.pos.clone().add(V.set(0, 0.5, 0)));
  // To within `far` of me; if I have moved on by the time she is there, after me again, twice at most.
  function toMe(far, then, again = 2) {
    const goal = lastPlayer.clone();
    goTo(jessi, tb(V.copy(jessi.pos).sub(goal).setY(0).normalize().multiplyScalar(far).add(goal)), ok => (ok && again && lastPlayer.distanceTo(goal) > 0.8 ? toMe(far, then, again - 1) : then(ok)));
  }
  // Up and out of her bed: a long stretch first, unless she has been called for something better.
  function jessiWake(then, as = 'waking') {
    if (jessi.onFloor) { then(); return; }
    stopJessi();
    jessi.state = as;
    jessi.bub.say('*yawn*', now);
    hop(jessi, b2t(...bedFloor), () => {
      jessi.onFloor = true; jessi.pos.y = groundAt(jessi.pos.x, jessi.pos.z, 0.1);
      if (as === 'waking') perform('stretch', null, { then }); else then();
    });
  }
  function jessiNext(ctx) {
    if ((jessi.stops = (jessi.stops ?? 3) - 1) < 0) {
      jessi.stops = 2 + Math.floor(rnd(0, 3));
      jessi.state = 'tobed';
      goTo(jessi, bedFloor, ok => ok ? hop(jessi, bed, lieDown) : (jessi.state = 'sniff', jessi.timer = 2));
      return;
    }
    // Now and then she decides to follow you around for a while.
    if (ctx && Math.random() < 0.35 && jessi.pos.distanceTo(ctx.player) < 6) { jessi.state = 'follow'; jessi.timer = rnd(18, 28); jessi.repath = 0; return; }
    jessi.state = 'wander';
    goTo(jessi, pick(JESSI_GO), () => { jessi.state = 'sniff'; jessi.timer = rnd(2, 5); });
  }
  const inLoft = p => -p.z > 0.1 && -p.z < 14.8;
  // Fetch: the ball's whole way is known as it leaves my hand (pure/jessi.js), so she runs to where it will lie, takes it
  // in her mouth, brings it back to my feet and bows for another go.
  const under = (x, z, y) => groundAt(x, z, y + 0.2), gridOf = p => [p[0], -p[2], under(p[0], p[2], p[1])], clearOf = (a, b) => clear(gridOf(a), gridOf(b));
  const spotAt = (to, gap, also = () => true) => { const p = besideOf(to.toArray(), jessi.pos.toArray(), gap, (a, b) => clearOf(a, b) && also(a)); return p && [p[0], -p[2], jessi.pos.y]; };
  // How far q is from the middle of a pet standing at p and facing (x, z), that reaches from `back` to `front` of it.
  const besideHer = (p, [x, z], q, back, front) => { const k = Math.max(back, Math.min(front, (q[0] - p.x) * x + (q[2] - p.z) * z)); return Math.hypot(q[0] - p.x - x * k, q[2] - p.z - z * k); };
  function throwBall(ctx) {
    const from = [ctx.player.x, ctx.player.y + 1.1, ctx.player.z], free = (a, b) => clearOf(a, b) && inLoft({ z: a[2] }) === inLoft({ z: b[2] }), by = p => p[1] - r2.pos.y > 0.45 || Math.hypot(p[0] - r2.pos.x, p[2] - r2.pos.z) > 0.22, past = p => [jessi, pishi].every(a => p[1] - a.pos.y > 0.45 || besideHer(a.pos, [Math.sin(a.facing), Math.cos(a.facing)], p, -0.25, 0.3) > 0.16);
    const at = aim(from, ctx.facing, under, (a, b) => free(a, b) && [a, b].every(p => by(p) && past(p))) || aim(from, ctx.facing, under, free);
    if (!at) { toast('No room to throw here.'); return false; }
    stopJessi(); letGo();
    flight = { at, t: 0 }; ball.visible = true; ballGone = 0;
    jessi.state = 'fetch';
    jessi.bub.say('!', now); bark('throw');
    const lies = new THREE.Vector3(...at[at.length - 1]);
    // Nearly facing its way, she drops her front with her eyes on it, and is off.
    if (Math.abs(Math.atan2(Math.sin(toward(lies) - jessi.facing), Math.cos(toward(lies) - jessi.facing))) < 1) perform('ready', null, { then: () => chase(lies) });
    else chase(lies);
    return true;
  }
  function chase(lies) {
    // Come there before the ball, she stands where it does not roll through her, if there is such a place.
    const at = flight.at, tick = secsOf(at) / Math.max(1, at.length - 1), past = p => {
      const x = lies.x - p[0], z = lies.z - p[2], l = Math.hypot(x, z), first = flight.t + 0.7 + Math.hypot(p[0] - jessi.pos.x, p[2] - jessi.pos.z) / 2.6;
      return at.every((q, k) => k === at.length - 1 || k * tick < first || q[1] > lies.y + 0.3 || besideHer({ x: p[0], z: p[2] }, [x / l, z / l], q, -0.2, 0.12) > 0.115);
    };
    const spot = spotAt(lies, MOUTH.pickup[1], past) || spotAt(lies, MOUTH.pickup[1]);
    jessi.speed = 2.6;
    const lost = () => { jessi.state = 'sniff'; jessi.timer = 2; jessi.speed = jessi.base; ballGone = now + 1; };
    if (!spot) { lost(); return; }
    goTo(jessi, spot, ok => {
      if (!ok) { lost(); return; }
      jessi.speed = 1.6;
      wait(jessi, Math.max(0, secsOf(flight.at) - flight.t), () => perform('pickup', lies, { marks: { [MOUTH.pickup[0]]: take }, then: () => toMe(0.7, bringBall) }));
    }, { exact: true });
  }
  // Held between her teeth (the mouth's own axes: to her left, ahead, down), her jaw open around it by so many degrees.
  const HOLD = { at: [0, -0.012, 0.012], open: 24 };
  function take() { flight = null; jessi.carry = true; jessi.mouth.add(ball); ball.position.set(...HOLD.at); jessi.want.open = HOLD.open; jessi.bub.say('got it!', now); }
  function letGo() { if (!jessi.carry) return; jessi.carry = false; jessi.want.open = 0; if (ball.parent !== scene) { scene.attach(ball); push(0); } }
  // Called away with it, she lets it fall out of her mouth ahead of her: hers until it is clear of her teeth.
  function drop() {
    if (!jessi.carry) return;
    if (ball.parent !== scene) {
      const e = jessi.mouth.matrixWorld.elements, th = Math.atan2(e[4], e[6]);
      const free = ({ at }) => clearOf(at[0], at[at.length - 1]) && [r2.pos, pishi.pos, lastPlayer].every(o => at.every(p => Math.abs(p[1] - o.y) > 0.5 || Math.hypot(p[0] - o.x, p[2] - o.z) > 0.3));
      scene.attach(ball);
      search: for (const v of [1.1, 0.8, 0.5]) for (const side of [0, 0.5, -0.5]) { push(v, th + side); if (free(flight)) break search; }
    } else if (jessi.mouth.getWorldPosition(V).distanceTo(ball.position) > 0.075) letGo();
  }
  // The ball rolls off her way at `v` metres a second.
  function push(v, th = jessi.facing) { flight = { at: fly(ball.position.toArray(), [Math.sin(th) * v, 0, Math.cos(th) * v], under), t: 0 }; }
  function bringBall(ok) {
    jessi.speed = jessi.base;
    perform('drop', lastPlayer, { marks: { [MOUTH.drop[0]]: letGo, 0.68: () => push(0.5) }, then: () => {
      jessi.state = 'happy'; jessi.timer = 3;
      loveHer(); jessi.bub.say('woof!', now);
      perform('invite', null, { then: pant }); bark('drop');
      if (ok) { toast('Good girl. Jessi gets a treat.'); onEvent('jessi'); }
      ballGone = now + 4;
    } });
  }
  function stepBall(dt) {
    if (!flight) return;
    wayAt(flight.at, flight.t += dt, ballAt);
    V.copy(ball.position); ball.position.fromArray(ballAt); V.subVectors(ball.position, V).setY(0);
    // Off BH-22's side it comes back a little.
    const x = ballAt[0] - r2.pos.x, z = ballAt[2] - r2.pos.z;
    if (jessi.state !== 'fetch' && ballAt[1] < r2.pos.y + 0.3 && Math.hypot(x, z) < 0.18 && V.x * x + V.z * z < 0) { ball.position.sub(V); flight = { at: fly(ball.position.toArray(), [V.x / dt * -0.3, 0, V.z / dt * -0.3], under), t: 0 }; return; }
    // Its seam goes round as it rolls; thrown hard it would only flicker.
    const far = V.length();
    if (far > 1e-5) ball.rotateOnWorldAxis(V.set(V.z, 0, -V.x).divideScalar(far), Math.min(far / BALL_R, 30 * dt));
  }
  // Whether what she is to do, facing `th`, has the floor it takes: a circle of `r` so far to her left (measured from the
  // clips: a turn on the spot swings her 0.29 m round, lying down on her side takes her 0.3 m to her left, a roll 0.4).
  const TAKES = { tail: [0, 0.32], spin: [0, 0.32], dead: [0.12, 0.3], roll: [0.2, 0.3] };
  function fits(name, th) {
    if (!TAKES[name]) return true;
    const p = jessi.pos, [left, r] = TAKES[name], x = p.x + Math.cos(th) * left, z = p.z - Math.sin(th) * left;
    return indoors(x, z, p.y, r) && clearOf(p.toArray(), [x, p.y, z]);
  }
  // Petting (petting.js): she comes round under my hand and leans into it on her feet; now and then, where there is room
  // for it, she goes down and rolls onto her back, and her belly is rubbed. Of my own accord I stroke her without a word.
  async function jessiPet(ctx, { belly = Math.random() < 0.4, quiet = false, times = 3 } = {}) {
    const s = dog.begin('petted'), down = belly && hand.can(ctx, 'belly'), say = text => { if (!quiet) jessi.bub.say(text, now); }, felt = () => { if (!quiet) loveHer(); };
    hand.can(ctx); say(down ? 'belly rubs!' : 'happy sigh');
    await hand.come(s, { how: down ? 'belly' : 'strokes', times: down ? times + 1 : times, quiet, felt });
    // My hand is off her before she sits or goes; after a belly rub it has long been.
    if (!down) await s.wait(1.2);
    jessi.state = 'follow'; jessi.timer = rnd(8, 14); jessi.repath = 0;
  }
  // With no room to come round she sits before me and leans over with her eyes shut. Returns how long I crouch to her.
  function jessiLean(ctx) {
    stopJessi(); jessi.state = 'petted'; jessi.bub.say('happy sigh', now);
    perform('lean', ctx.player, { last: 2.4, marks: { 0.6: loveHer }, then: () => { jessi.state = 'follow'; jessi.timer = rnd(8, 14); jessi.repath = 0; } });
    return 4.6;
  }
  // Her tricks, a different one each time (pure/jessi.js deals them).
  const TRICKS = { smart: 'sit', paw: 'high five!', dead: 'bang!', spin: 'spin!', beg: 'pretty please', roll: 'roll over!' };
  const deal = dealer(Object.keys(TRICKS));
  function jessiTrick(ctx, name = null) {
    // The next one there is room for: sitting, begging and a paw always fit.
    if (!name) do name = deal(); while (!fits(name, toward(ctx.player)));
    stopJessi();
    Object.assign(jessi, { state: 'trick', trick: name });
    jessi.bub.say(TRICKS[name], now); bark('trick');
    perform(name, ctx.player, { then: () => {
      jessi.state = 'happy'; jessi.timer = 1.8;
      loveHer(); jessi.bub.say('woof!', now); bark('done');
      if (name === 'spin') wait(jessi, 0.7, pant);
    } });
  }
  // Called by the treat jar: up from her bed if she is napping, then a run over to `spot` (Blender axes) and a treat.
  let biscuit = null;
  let toJar = null;
  function jessiCome(spot) {
    if (!jessi.here || jessi.carry || ['fetch', 'waking', 'totreat', 'treat'].includes(jessi.state)) return false;
    // On a step she takes it first.
    toJar = jessi.hop ? spot : null;
    if (toJar) return true;
    stopJessi();
    jessi.bub.say('!', now); bark('jar', lastPlayer);
    jessiWake(() => {
      jessi.state = 'totreat'; jessi.speed = 1.6;
      goTo(jessi, spot, ok => { jessi.speed = jessi.base; if (ok) jessiTreat(); else jessiNext(lastCtx); });
    }, 'totreat');
    return true;
  }
  function jessiTreat() {
    jessi.state = 'treat';
    // A little bone-shaped biscuit, made the first time she has one.
    if (!biscuit) {
      biscuit = mesh([piece(cyl(0.007, 0.007, 0.04, 8), '#d9b277', [0, 0, 0], [0, 0, Math.PI / 2]), ...[-1, 1].flatMap(s => [-1, 1].map(k => piece(sph(0.007, 8, 6), '#d9b277', [s * 0.021, 0, k * 0.006])))], PAINT);
      biscuit.name = 'biscuit'; scene.add(biscuit);
    }
    // Put down where her nose will find it: a sniff, a crunch, then a happy bark and a wag.
    moves.face(jessi, toward(lastPlayer), still(() => {
      biscuit.position.copy(jessi.pos).add(V.set(Math.sin(jessi.facing), 0, Math.cos(jessi.facing)).multiplyScalar(MOUTH.treat[1])); biscuit.position.y += 0.008;
      biscuit.rotation.y = jessi.facing; biscuit.visible = true;
      jessi.bub.say('?', now);
      perform('treat', null, { marks: { [MOUTH.treat[0]]: () => { biscuit.visible = false; } }, then: () => {
        jessi.state = 'happy'; jessi.timer = 2.5;
        loveHer(); jessi.bub.say('woof!', now); bark('biscuit');
      } });
    }));
  }
  // ---------- Jessi's moments ----------
  // Into her bed: once round on her feet, a paw to see that it is soft, and down in the middle of it, curled up.
  function lieDown() { Object.assign(jessi, { state: 'nap', onFloor: false, timer: rnd(40, 80), zz: 9 }); perform('nest'); }
  // Her rope toy lies by her bed. I stand still a while: she fetches it and drops it at my feet, then a play bow.
  let toy = null, toyShade = null, toySt = 'home', toyAt = 0;
  const toyHome = () => { toySt = 'home'; toy.position.copy(b2t(...TOY)).setY(TOY[2] + toy.userData.rest); toy.rotation.set(0, 0.7, 0); };
  function layToy() {
    if (toy) return;
    toy = makeRopeToy();
    toyShade = blob(scene, 0.12);
    toyShade.scale.y = 0.4;
    scene.add(toy);
    toyHome();
  }
  whenIdle(4000).then(layToy);
  function bringToy() {
    stopJessi();
    layToy();
    Object.assign(jessi, { state: 'toy', speed: 1.3 });
    const spot = spotAt(toy.position, MOUTH.pickup[1]), took = () => { toySt = 'carry'; jessi.bub.say('!', now); };
    // Taken up, shaken hard, brought over and laid at my feet; then a play bow.
    goTo(jessi, spot || tb(toy.position), ok => {
      if (!ok) { jessi.speed = jessi.base; jessiNext(lastCtx); return; }
      perform('pickup', toy.position, { marks: { [MOUTH.pickup[0]]: took }, then: () => perform('worry', null, { then: () => toMe(0.7, () => {
        jessi.speed = jessi.base;
        perform('drop', lastPlayer, { marks: { [MOUTH.drop[0]]: dropToy }, then: () => {
          jessi.state = 'happy'; jessi.timer = 4;
          perform('invite');
          jessi.bub.say('play?', now); bark('toy', lastPlayer);
        } });
      }) }) });
    });
  }
  function dropToy() {
    toySt = 'down'; toyAt = now;
    toy.position.copy(jessi.pos).add(V.set(Math.sin(jessi.facing) * 0.3, toy.userData.rest, Math.cos(jessi.facing) * 0.3));
    toy.rotation.set(0, jessi.facing + 1.2, 0);
  }
  function tickToy() {
    if (!toy) return;
    toyShade.visible = toySt !== 'carry';
    toyShade.position.copy(toy.position).y -= toy.userData.rest - 0.004;
    toyShade.rotation.z = toy.rotation.y;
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
    Object.assign(jessi, { state: 'howl', howls: 0, speed: 1.3 });
    goTo(jessi, HOWL, ok => {
      if (ok) moves.face(jessi, toward(PIANO_AT), still(() => wait(jessi, 0.4, awoo)));
      else Object.assign(jessi, { state: 'sniff', timer: 2, speed: jessi.base });
    });
  }
  // Her head goes back, and the note comes as it gets there; it stays back until the note is over. Three at most.
  function awoo() {
    jessi.howls++;
    perform('howl', null, { last: 2.5, marks: { 0.6: () => {
      jessi.bub.say('awoo', now, HOWL_SECS - 0.25);
      jessi.song = blip(fx.howl, jessi, lastPlayer);
    } }, then: () => { if (jessi.howls < 3 && house.music?.()) awoo(); else { jessi.state = 'happy'; jessi.timer = 2; jessi.speed = jessi.base; } } });
  }
  // I am at the tea bar: she comes, sits down beside me and sits up to beg, until I have had my tea or she has waited
  // long enough.
  function beg() {
    stopJessi();
    Object.assign(jessi, { state: 'beg', atMe: false });
    toMe(0.65, ok => {
      if (!ok) { jessi.state = 'sniff'; jessi.timer = 2; return; }
      jessi.atMe = true;
      perform('beg', lastPlayer, { last: 5, marks: { 0.6: () => {
        jessi.bub.say('please?', now);
        speak('beg', lastPlayer);
      } }, then: () => { jessi.state = 'happy'; jessi.timer = 2; } });
    });
  }
  // Chasing her tail, first one way, then the other; then a dizzy wobble, and she sits to shake her head.
  function tailChase() {
    stopJessi();
    jessi.state = 'tail';
    jessi.bub.say('!', now);
    perform('tail', null, { then: () => {
      jessi.state = 'happy'; jessi.timer = 2;
      jessi.bub.say('woof!', now); bark('tail', lastPlayer);
    } });
  }
  // Typing at the desk: if she is near, a head tilt.
  function tilt() { moves.play(jessi, 'tilt'); jessi.bub.say('?', now, 1.3, true); }
  // Back after a while away, or in through the front door: she runs up, her whole body wagging.
  function welcome(line = '!') {
    jessi.wagUntil = now + 9;
    jessi.bub.say(line, now);
    const greet = () => {
      stopJessi();
      Object.assign(jessi, { state: 'welcome', speed: 1.7 });
      toMe(0.8, () => {
        jessi.speed = jessi.base;
        perform('wag', lastPlayer, { last: 2.5, then: () => { jessi.state = 'follow'; jessi.timer = rnd(10, 16); jessi.repath = 0; } });
      });
    };
    bark('welcome', lastPlayer);
    if (jessi.state === 'nap') jessiWake(greet, 'welcome'); else if (['sniff', 'wander', 'happy', 'follow'].includes(jessi.state)) greet();
  }
  const BUSY = ['fetch', 'petted', 'trick', 'treat', 'totreat', 'toy', 'howl', 'beg', 'tail', 'welcome', 'waking'];
  function tickJessi(dt, ctx) {
    if (toJar && !jessi.hop) { const to = toJar; toJar = null; jessiCome(to); }
    // Called away in the middle of it, or stuck: she drops the ball and goes about her day.
    hand.tick(dt, ctx); if (hand.on) jessi.guard = Math.max(jessi.guard, now + 9);
    if (now > jessi.guard && BUSY.includes(jessi.state)) { stopJessi(); jessi.state = 'sniff'; jessi.timer = 2; }
    if (jessi.state !== 'fetch') drop();
    stepBall(dt);
    if (ballGone && now > ballGone && jessi.state !== 'fetch') { ball.visible = false; ballGone = 0; flight = null; }
    const st = jessi.state;
    // I come to pet her, or do: she does not step out of my way.
    jessi.touch = ctx.visits === 'jessi' || st === 'petted';
    if (st === 'nap') {
      if ((jessi.zz = (jessi.zz || 0) - dt) < 0) { jessi.zz = 6; jessi.bub.say('z z z', now, 2.5, true); }
      if ((jessi.timer -= dt) < 0) jessiWake(() => jessiNext(ctx));
    }
    if (st === 'beg' && jessi.atMe && !teaNow(ctx.player)) moves.finish(jessi);
    if (st === 'sniff' && (jessi.timer -= dt) < 0) jessiNext(ctx);
    if (st === 'happy' && (jessi.timer -= dt) < 0) { jessi.state = 'follow'; jessi.timer = rnd(10, 18); jessi.repath = 0; }
    if (st !== 'treat' && biscuit?.visible) biscuit.visible = false;
    if (st === 'follow') {
      const d = jessi.pos.distanceTo(ctx.player);
      if ((jessi.timer -= dt) < 0) jessiNext(ctx);
      else if (inLoft(ctx.player) && d > 1.7 && (jessi.repath -= dt) < 0) {
        jessi.repath = 1.2;
        const behind = ctx.player.clone().sub(jessi.pos).setY(0).normalize().multiplyScalar(-1.1).add(ctx.player);
        goTo(jessi, tb(behind), null);
      } else if (d < 1.4 && !jessi.moving) faceTo(jessi, ctx.player, dt);
    }
    const sit = (st === 'happy' || (st === 'petted' && !hand.stands) || (['follow', 'howl', 'beg'].includes(st) && !jessi.moving)) && !jessi.hop;
    moves.rest(jessi, sit ? 'sit' : st === 'nap' ? 'curl' : 'stand');
    jessi.wag = now < (jessi.wagUntil || 0) ? 2 : st === 'happy' || st === 'fetch' || st === 'petted' || st === 'trick' || st === 'totreat' || st === 'treat' || st === 'toy' || st === 'beg' || (st === 'follow' && jessi.pos.distanceTo(ctx.player) < 2) ? 1 : 0.25;
  }

  // ---------- moments: one at a time, rare, calm by default ----------
  const jessiFree = () => jessi.here && jessi.onFloor && !jessi.hop && !jessi.carry && ['sniff', 'follow', 'wander', 'happy'].includes(jessi.state);
  const pishiFree = () => cat.free() && !pishi.m.clip;
  const r2Free = () => r2.here && FREE.includes(r2.state) && holoT < 0;
  const within = (a, p, d) => a.pos.distanceTo(p) < d;
  const flatTo = (p, b) => Math.hypot(p.x - b[0], -p.z - b[1]);
  // What they do together (together.js), and Jessi's part in it told as Pishi's stories are.
  const dog = { begin(state) {
    stopJessi(); jessi.state = state;
    const ready = new Promise(done => jessiWake(done, state)), mine = jessi.calls, on = () => jessi.calls === mine && jessi.state === s.state;
    const next = go => ready.then(() => new Promise(done => { if (on()) go(v => { if (on()) done(v); }); }));
    const s = {
      state, on,
      go: (to, speed = jessi.base, on = []) => next(done => { jessi.speed = speed; goTo(jessi, to, done, { on }); }),
      face: way => next(done => moves.face(jessi, way, done)),
      at: (to, speed = jessi.base) => next(done => { jessi.speed = speed; goTo(jessi, to, done, { exact: true }); }),
      walk: to => next(done => moves.along(jessi, to, null, done)),
      wait: secs => next(done => wait(jessi, secs, done)),
      play: (clip, opts) => next(done => perform(clip, null, { ...opts, then: done })),
      off: () => jessiNext(null),
      // Asleep on the floor where she is; `room`: enough to go round once first.
      async sleep(secs, room) {
        Object.assign(jessi, { state: s.state = 'nap', timer: secs + 60, zz: 9 });
        if (room) perform('nest');
        await s.wait(secs);
        jessi.guard = now + 40; jessi.state = s.state = 'waking';
        await s.play('stretch');
        s.off();
      },
    };
    return s;
  }, spotAt, take, letGo, hold: () => { flight = null; }, bark, ball, roll: v => { flight = { at: fly(ball.position.toArray(), v, under), t: 0 }; }, still: () => !flight || flight.t >= secsOf(flight.at), rest: () => (flight ? flight.at[flight.at.length - 1] : ball.position.toArray()), left: () => !ballGone && !jessi.carry, floor: under };
  const bot = { fresh: r2Fresh, moves: botMoves, roll: lastLeg, met: () => { fondAt = now; }, say: text => r2.bub.say(text, now), feel, hum: () => blip(fx.hum, r2, lastPlayer), chirp: () => blip(sfx.chirp, r2, lastPlayer), yay: () => blip(p => sfx.word('yay', p), r2, lastPlayer) };
  const pals = makeTogether({ pishi, jessi, r2, moves, petting: () => !!api.hands, cat, dog, bot, goTo, groundAt, free: { pishi: () => pishiFree(), jessi: () => jessiFree(), bh22: () => r2Free() } });
  // Each moment: its resident, the states that belong to it, when it can happen and how it starts (and tidies up
  // when cut short).
  const SHOW = {
    ...Object.fromEntries(Object.entries(cat.show).map(([id, m]) => [id, { a: pishi, ...m }])), ...pals.show,
    toy: { a: jessi, states: ['toy'], go: bringToy, stop: () => { jessi.speed = jessi.base; }, can: ctx => jessiFree() && within(jessi, ctx.player, 12) },
    howl: { a: jessi, states: ['howl'], go: howl, stop: () => { jessi.song?.stop(); jessi.song = null; }, can: () => jessiFree() && within(jessi, PIANO_AT, 14) },
    beg: { a: jessi, states: ['beg'], go: beg, can: ctx => jessiFree() && within(jessi, ctx.player, 14) },
    tail: { a: jessi, states: ['tail'], go: tailChase, can: ctx => jessiFree() && !jessi.moving && within(jessi, ctx.player, 9) && fits('tail', jessi.facing) },
    dance: { a: r2, states: ['dance'], go: dance, can: ctx => r2Free() && within(r2, ctx.player, 14) },
    vacuum: { a: r2, states: ['vacuum'], go: vacuum, stop: stopVacuum, can: ctx => r2Free() && !!r2.vacuum && r2.state !== 'dock' && !lowPower(hourNow()) && within(r2, ctx.player, 12) },
    water: { a: r2, states: ['water'], go: water, stop: stopWater, can: () => r2Free() && !!r2.hose && !house.dark?.() },
    scope: { a: r2, states: ['scope'], go: stargaze, stop: () => { r2.atScope = false; }, can: () => r2Free() && !!house.dark?.() && !!house.clear?.() },
    nudge: { a: r2, states: ['nudge', 'talk'], go: comeNudge, stop: () => { r2.speed = r2.base; }, can: ctx => r2Free() && !r2.sleepy && ctx.free && inLoft(ctx.player) && within(r2, ctx.player, 16) && Math.abs(ctx.player.y - r2.pos.y) < 0.6 },
  };
  // The pen's errand belongs to the knock: when BH-22 drops it halfway, it lands where it is and goes back later.
  const penStop = () => { r2.tip.scale.setScalar(1); cat.pen.drop(); };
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
  let musicWas = null, stillT = 0, teaT = 0, lapAt = 0, awayT = 0, typedAt = -9, hiddenAt = 0;
  // Caught on the way down, before the terminal's own handler can keep it to itself.
  addEventListener('keydown', e => { if (lastMode === 'desk' && e.key?.length === 1) typedAt = now; }, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = performance.now();
    else if (hiddenAt) { awayT += (performance.now() - hiddenAt) / 1000; hiddenAt = 0; }
  });
  let wasOut = true;
  function tickMoments(dt, ctx) {
    if (cur && !cur.states.includes(cur.a.state)) endMoment();
    // The pen on the floor: BH-22 comes for it when it is free.
    if (cat.pen.at === 'floor' && r2Free() && (!cur || cur.id === 'knock')) r2Pen();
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
    // Sitting on the couch a while, Pishi may come and lie on my lap.
    if (!ctx.seat) lapAt = now + 5; else if (now > lapAt) { lapAt = now + 15; startMoment('lap', ctx, 'roll'); }
    // Quiet touches: a head tilt at my typing, a hard wag when I come back.
    if (now - typedAt < 0.4 && jessi.here && jessi.onFloor && ['sniff', 'follow', 'happy'].includes(jessi.state) && !jessi.moving && within(jessi, ctx.player, 5) && moments.start('tilt', now)) tilt();
    // In at the front door, Jessi comes to meet me, up from her bed too.
    if (!inLoft(ctx.player)) wasOut = true;
    else if (wasOut && ctx.free && jessi.body) {
      wasOut = false;
      if (flatTo(ctx.player, DOOR) < 2.5 && (jessi.state === 'nap' || jessiFree()) && moments.start('wag', now)) { awayT = 0; welcome('you are home!'); }
    }
    const by = jessi.here && inLoft(ctx.player) && within(jessi, ctx.player, 4);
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
    stretch: cat.clips.stretch, sunnap: cat.sunNap,
    nap: () => { stopJessi(); jessi.state = 'tobed'; goTo(jessi, bedFloor, ok => ok && hop(jessi, bed, lieDown)); },
    tilt: () => tilt(),
    wag: () => welcome(),
    j_door: () => welcome('you are home!'),
    j_fetch: () => throwBall(lastCtx), j_pet: () => jessiPet(lastCtx, { belly: false }), j_belly: () => jessiPet(lastCtx, { belly: true }), j_trick: () => jessiTrick(lastCtx),
    ...Object.fromEntries(Object.keys(TRICKS).map(k => ['j_' + k, () => jessiTrick(lastCtx, k)])),
    j_treat: () => { stopJessi(); jessiTreat(); }, j_wake: () => jessiWake(() => jessiNext(lastCtx)), j_walk: () => { stopJessi(); jessi.stops = 3; jessiNext(null); },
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
  const byMe = what => () => { if (!beside()) return false; turnAt.bh22 = TURNS.bh22.indexOf(what); api.act('bh22', lastCtx); return true; };
  const BOT_CLIPS = {
    patrol: () => { r2Fresh(); r2.stops = 3; r2Next(); },
    dock: () => { r2Fresh(); r2.stops = 0; r2Next(); },
    lowpower: () => { hourPin = 23.5; r2Fresh(); r2.pos.copy(dock).setY(DOCK_TOP); r2.facing = Math.PI / 2; r2.state = 'dock'; r2.timer = 60; r2.dockT = 0; },
    b_talk: byMe('talk'), b_pet: byMe('pet'), b_play: byMe('play'),
    bump: () => { if (!beside()) return false; bumpAt = now; feel('dizzy'); r2.bub.say('oof!', now); },
    visit: () => { if (!jessi.onFloor) return false; r2Fresh(); callOn(jessi); },
    greet: () => { const pet = [pishi, jessi].find(a => a.onFloor && !a.hop); if (!pet) return false; if (!within(r2, pet.pos, 1.2)) { r2Fresh(); callOn(pet); } else greet(pet); },
    tea: () => { if (!lastCtx.stand) return false; r2Fresh(); r2.state = 'pause'; bringTea(lastCtx.stand); },
    story: () => { if (!lastCtx.stand || !byFire(...lastCtx.stand)) return false; r2Fresh(); asked = false; askAfter = 0; },
    holo: () => { if (!beside()) return false; r2.state = 'talk'; r2.timer = HOLO_TIME; hologram(); },
    fan: () => { if (!fan) return false; r2Fresh(); toFan(); },
  };

  // ---------- poses ----------
  // Eyes blink now and then, close when asleep, and close slowly when she is happy; every pose eases in and out. The
  // body (petbody.js) turns these into a pose and puts her paws on the floor.
  // At the firing line the house is behind me: a pet out of my sight holds its pose, which costs a slow computer frames.
  const unseen = a => camera && lastCtx.mode === 'range' && V.subVectors(a.pos, camera.position).normalize().dot(camera.getWorldDirection(V1)) < 0.2;
  function animatePet(a, dt) {
    if (unseen(a)) { a.missed = true; return; }
    if (a.missed) { a.missed = false; a.body?.pawsAnew(); }
    const q = a.pose, w = a.want;
    if (now > (a.blinkAt || 0)) { a.blinkUntil = now + 0.13; a.blinkAt = now + rnd(2.5, 6); }
    const blink = Math.max(a.sleepK > 0.85 ? 1 : 0, now < (a.blinkUntil || 0) ? 1 : 0, w.blink || 0);
    for (const k of POSES) q[k] += ((k === 'blink' ? blink : w[k] || 0) - q[k]) * Math.min(1, dt * (k === 'blink' || k === 'open' ? 12 : 5));
    a.body?.pose(a, dt, now, groundAt);
  }

  // The bodies are fetched once the house is drawing, one at a time in its quiet moments, and made ready to draw (their
  // shaders built and used once, their pictures sent to the graphics card, a piece at a time) before they show. Until
  // its body is in, a resident is not here: nothing of it is drawn, heard or offered.
  for (const a of [r2, pishi, jessi]) a.here = a.root.visible = false;
  let bodies = null;
  async function ready(group) {
    adopt(group);
    if (!renderer) return;
    await prepare(renderer, group, camera, { into: scene, rest: whenIdle });
    const pics = new Set();
    group.traverse(o => { for (const k of ['map', 'normalMap', 'matcap']) if (o.material?.[k]) pics.add(o.material[k]); });
    for (const t of pics) { await whenIdle(); renderer.initTexture(t); }
    await drawAhead(renderer, group, scene, { screen: toScreen(), rest: whenIdle });
  }
  async function loadBodies() {
    try {
      await whenIdle();
      const { loadBH22Body } = await import('./bh22body.js');
      const body = await loadBH22Body(r2, whenIdle);
      await ready(r2.root);
      r2.legs = body;
      r2.here = r2.root.visible = true;
    } catch (e) { console.warn('[loft] BH-22\'s body could not be loaded', e); }
    for (const [a, kind] of [[pishi, 'pishi'], [jessi, 'jessi']]) {
      try {
        await whenIdle();
        const { loadPetBody } = await import('./petbody.js');
        const body = await loadPetBody(kind, whenIdle, coarse || toScreen());
        await whenIdle();
        await ready(body.group);
        if (a === jessi) {
          const { tennisBall } = await import('./tennisball.js'), felt = await tennisBall(BALL_R);
          await ready(felt);
          ball.add(felt);
        }
        a.mouth.position.set(0, 0, 0);
        body.mouth.add(a.mouth);
        a.root.add(body.group);
        a.body = body;
        a.here = a.root.visible = true;
      } catch (e) { console.warn(`[loft] ${kind}'s body could not be loaded`, e); }
    }
    // Its tools last: without them BH-22 leaves the floors and the plants alone. Without its body there is nothing to put them in.
    if (r2.legs) try {
      await whenIdle();
      const { loadBH22Tools } = await import('./bh22body.js'), tools = await loadBH22Tools(r2, scene, whenIdle);
      for (const g of tools.groups) await ready(g);
      tools.use();
    } catch (e) { console.warn('[loft] BH-22\'s tools could not be loaded', e); }
  }

  const api = {
    pishi, jessi, bh22: r2, moves,
    // BH-22 in goal for penalties at the mini goal: it rolls to `at` (three.js), faces `face`, and stays until released.
    // Returns false when it is busy (out with a glass of tea) or not here yet. `onReady(ok)`: it is there, or it could not get there.
    keeper(at, face, onReady) {
      if (r2.state === 'tea' || !r2.here) return false;
      endR2Fun();
      r2.speed = r2.base;
      r2.state = 'keeperGo'; r2.route = []; r2.bub.say('my goal!', now);
      const there = ok => {
        if (ok) { r2.state = 'keeper'; r2.keep = { at: at.clone(), face: face.clone(), dy: 0, dive: 0, hop: 0 }; } else { r2.state = 'pause'; r2.timer = 1; }
        onReady(ok);
      };
      goTo(r2, tb(at), ok => { if (ok) there(true); else lastLeg([at.clone()], there); });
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
    // The DEPLOY dance, wherever it is, unless it is out on an errand or playing its message.
    celebrate() {
      if (!r2.here || holoT >= 0 || ![...FREE, 'talk'].includes(r2.state)) return false;
      r2Fun('play'); r2.bub.say('shipped!', now);
      return true;
    },
    // BH-22 stands where I am, or where I am about to be moved to (it is on its way out of there).
    get inMyWay() { return gap(room, r2.pos) < TOUCH; },
    // How BH-22 feels about something that just happened elsewhere: 'love', 'happy' or 'dizzy'.
    feel: name => feel(name),
    get mood() { return mood; },
    get holo() { return holoT >= 0; },
    // The treat jar was shaken: whoever is free comes. spots: where each eats, { pishi, jessi } in Blender axes.
    treats(spots) {
      const came = [];
      if (pishi.here && cat.come(spots.pishi)) came.push('Pishi');
      if (jessiCome(spots.jessi)) came.push('Jessi');
      return came;
    },
    // What BH-22 offers while I sit by the fire, as its prompt's item, or null.
    storyOffer() {
      return r2.state === 'offer' ? Object.assign(items.bh22, { label: r2.more ? 'Read on' : 'Hear a story', x: r2.pos.x, y: r2.pos.y, z: r2.pos.z }) : null;
    },
    // The storybook it opened is shut again: a word, and back to its rounds.
    storyOver(left) {
      if (r2.state !== 'offer' && r2.state !== 'talk') return;
      r2.state = 'pause'; r2.timer = 4;
      r2.bub.say(left ? 'later then' : 'any time', now); feel('love', 2);
    },
    // Whether either of them is still on the way to the jar.
    get coming() { return pishi.state === 'totreat' || jessi.state === 'totreat'; },
    // BH-22 and Jessi go through the balcony door, so it opens for them too.
    positions: [r2.pos, jessi.pos],
    ahead: () => (bodies ||= loadBodies()),
    tick(dt, t, ctx) {
      now = t; lastCtx = ctx; room = ctx.room;
      bodies ||= loadBodies();
      playerSpeed = dt > 0 ? ctx.player.distanceTo(lastPlayer) / dt : 0;
      lastPlayer.copy(ctx.player);
      if (dt > 0) { watch(walkers[0], ctx.player, dt); watch(walkers[1], r2.pos, dt); }
      about.length = 0; if (ctx.mode === 'walk') about.push(walkers[0]); about.push(walkers[1]);
      for (let i = waits.length - 1; i >= 0; i--) { const w = waits[i]; if (w.at > t) continue; waits.splice(i, 1); if (w.a.epoch === w.epoch) w.fn(); }
      // Asked for once I have sat down: until then my room holds the whole way in to the seat, and BH-22 may find none to me.
      if (r2.here && ctx.seated && !wasSeated && ctx.stand && !byFire(...ctx.stand) && Math.random() < 0.6) bringTea(ctx.stand);
      lastMode = ctx.mode; wasSeated = ctx.seated;
      // Whoever is not here yet waits where they will first be seen, and does nothing.
      if (r2.here) { comeAsk(ctx); if (!waitsForHer()) tickR2(dt, ctx); if (!carriesHer()) tickRoom(dt, ctx); tickMood(); tickHolo(dt); }
      if (pishi.here) cat.tick(dt, now, ctx);
      if (jessi.here) tickJessi(dt, ctx);
      tickMoments(dt, ctx); pals.tick(now, ctx);
      for (const a of agents) {
        move(a, dt);
        a.root.position.copy(a.pos);
        a.root.rotation.y = a.facing;
        a.bub.tick(t);
        // Resting on something (her bed, a shelf), her shadow lies on it. It is under the middle of her body, which a roll
        // or sitting up to beg takes some way from where she stands, and wider the lower that is: lying, curled up.
        const gy = a.onFloor || a.hop || a.riding ? groundAt(a.pos.x, a.pos.z, a.pos.y + 0.05, a.shadow.geometry.parameters.radius) : a.pos.y, body = a.body?.bone && a.body;
        const mid = body ? V.setFromMatrixPosition(body.bone('hips').matrixWorld).lerp(V1.setFromMatrixPosition(body.bone('neck1').matrixWorld), 0.5) : a.pos;
        a.shadow.visible = a.here && a.pos.y - gy < 0.6;
        a.shadow.position.set(mid.x, gy + 0.012, mid.z);
        a.shadow.scale.setScalar(1 + (body ? 0.4 * Math.max(0, Math.min(1, (0.165 - mid.y + a.pos.y) / 0.06)) : 0));
      }
      // Under the ball too, fainter the higher it is.
      if ((ballShadow.visible = ball.visible && !jessi.carry)) {
        const by = groundAt(ball.position.x, ball.position.z, ball.position.y);
        ballShadow.position.set(ball.position.x, by + 0.012, ball.position.z);
        ballShadow.material.opacity = DARK * THREE.MathUtils.clamp(1 - (ball.position.y - 0.032 - by) / 0.8, 0, 1) ** 2;
      }
      cat.after(dt);
      botMoves.pose(dt);
      r2.vacuum?.tick(dt, (x, z) => groundAt(x, z, r2.pos.y) - r2.pos.y); r2.hose?.tick(dt); pals.after(dt);
      charge.tick(dt, !!r2.legs && ((r2.state === 'dock' && !r2.moving && r2.dockT > 0.6) || (r2.state === 'greet' && r2.docked)), lowPower(hourNow()));
      animatePet(pishi, dt);
      animatePet(jessi, dt); tickToy();
      // Up and off, she is no longer purring.
      if (pishi.moving || pishi.hop) fx.purrOff();
      for (const h of hearts) {
        const k = (t - h.t0) / 1.6;
        h.s.visible = k >= 0 && k < 1;
        if (h.s.visible) { h.s.position.copy(h.base).add(V.set(h.dx * k, 0.1 + 0.45 * k, 0)); h.s.material.opacity = 1 - k; }
      }
    },
    // Where they are, to be looked at.
    places: [r2, pishi, jessi].map(a => a.pos),
    // The closest resident in reach (or this one, if it is), shaped like the room's interact spots.
    nearest(p, only = null) {
      let best = null, bd = Infinity;
      for (const [a, id] of [[r2, 'bh22'], [pishi, 'pishi'], [jessi, 'jessi']]) {
        if ((only && id !== only) || !a.here || a.hop || Math.abs(p.y - a.pos.y) > 1.4 || (id === 'jessi' && a.state === 'fetch')) continue;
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
        if (r2.state.startsWith('keeper') || holoT >= 0) return null;
        turnAt.bh22++;
        if (what !== 'talk') { r2Fun(what); return { crouch: what === 'pet' }; }
        // Talking interrupts whatever it was doing, so drop the errand's leftovers too.
        endR2Fun();
        r2.state = 'talk'; r2.timer = 3.5; r2.route = []; r2.pending = null; r2.epoch++;
        r2.cup.visible = false; r2.speed = r2.base;
        // By the fire it is asked for a story; hello is counted when the storybook shuts, so its card is not under it.
        if (nearFire(ctx.player)) { story.open(); return null; }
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
        if (pishi.onFloor) turnAt.pishi++;
        if (what === 'treat') { cat.treatFor(); return { crouch: true }; }
        cat.pet();
        return null;
      }
      if (id === 'jessi') {
        if (jessi.state === 'nap') { jessiWake(() => { jessi.state = 'happy'; jessi.timer = 2; love(jessi.pos.clone().add(new THREE.Vector3(0, 0.5, 0))); }); return null; }
        if (what === 'fetch') { if (throwBall(ctx)) turnAt.jessi++; return null; }
        turnAt.jessi++;
        if (what === 'pet') { if (!hand.can(ctx)) return { crouch: true, secs: jessiLean(ctx) }; jessiPet(ctx); return null; }
        jessiTrick(ctx);
        return null;
      }
      return null;
    },
    // Which resident a click landed on, if any.
    hit(ray) {
      for (const [a, id] of [[pishi, 'pishi'], [jessi, 'jessi']]) if (a.body?.touched(ray)) return id;
      return r2.here && ray.intersectObject(r2.root, true).some(h => !h.object.isSprite) ? 'bh22' : null;
    },
    // For the tests: the scheduler, the moment running, starting one (`force` skips the rules), the hour, the pen, the
    // about page nudge's clock.
    moments, nudge,
    get moment() { return cur?.id ?? null; },
    force: id => (SHOW[id] ? startMoment(id, lastCtx, 'force') : QUIET[id] ? (QUIET[id](), true) : false),
    request: id => startMoment(id, lastCtx, MOMENTS[id]?.chance ? 'roll' : 'start'),
    get hour() { return hourNow(); },
    set hour(h) { hourPin = h; },
    get pen() { return cat.pen.at; },
    get hands() { return cat.hands || hand.hands; },
    // Left alone I stroke whichever of them is beside me, on the floor, awake and with nothing to do: whether one is, and
    // doing it. `who`: that one only.
    strokes(who = null) {
      if (!lastCtx?.free || api.hands) return null;
      const by = a => a.here && Math.hypot(a.pos.x - lastCtx.player.x, a.pos.z - lastCtx.player.z) < STROKED && Math.abs(a.pos.y - lastCtx.player.y) < 0.05, ok = [];
      // Not Pishi with Jessi close to her: she would hiss and run from under my hand.
      if (who !== 'jessi' && by(pishi) && cat.idles(lastCtx) && (pishi.friend || !jessi.onFloor || pishi.pos.distanceTo(jessi.pos) > 1.6)) ok.push('pishi');
      if (who !== 'pishi' && by(jessi) && jessiFree() && !jessi.moving && !jessi.m.clip && hand.can(lastCtx)) ok.push('jessi');
      return ok.length ? pick(ok) : null;
    },
    stroke(who = null) {
      const id = api.strokes(who), times = 2 + Math.floor(Math.random() * 2);
      if (id) api[id].bub.hide();
      if (id === 'pishi') cat.stroke(times); else if (id) jessiPet(lastCtx, { belly: false, quiet: true, times });
      return !!id;
    },
    // Put beside me to be stroked, for looking at it (?idle=stroke); Jessi in her bed, out of Pishi's way.
    bring(who) {
      const a = who === 'jessi' ? jessi : pishi, { player: p, facing } = lastCtx;
      if (!a.here || api.hands || api.strokes(who)) return;
      const at = [0.9, -0.9, 0, 1.8, -1.8, 2.7].map(d => [p.x + Math.sin(facing + d) * 0.85, p.z + Math.cos(facing + d) * 0.85]).find(([x, z]) => indoors(x, z, p.y, 0.2) && Math.abs(groundAt(x, z, p.y + 0.1) - p.y) < 0.02);
      if (!at) return;
      if (a === jessi) { stopJessi(); Object.assign(jessi, { state: 'sniff', timer: 60 }); } else { cat.begin('sit').stay('sit', 60); if (jessi.here && jessi.state !== 'nap') { stopJessi(); jessi.hop = null; jessi.pos.copy(bed); lieDown(); } }
      a.hop = null; a.onFloor = true; a.pos.set(at[0], p.y, at[1]); moves.stand(a);
    },
    beyond: (id, p) => id === 'pishi' && cat.beyond(p), near: (id, p) => (id === 'pishi' ? cat.near(p) : id === 'jessi' && Math.hypot(p.x - jessi.pos.x, p.z - jessi.pos.z) < 0.75), meet: id => (id === 'pishi' ? cat.meet() : api[id].pos.clone()),
    // Any clip of Pishi's or BH-22's by its name (or a moment by its own), for a walkthrough of them all.
    start: id => (cat.clips[id] ? (cat.clips[id](), true) : BOT_CLIPS[id] ? BOT_CLIPS[id]() !== false : api.force(id)),
    toy: cat.toy,
  };
  return api;
}
