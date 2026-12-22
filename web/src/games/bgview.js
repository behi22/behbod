// The backgammon table in 3D: the board, its checkers, the dice and the cup on their walnut table, seen from your seat
// (from straight above on a tall screen, the board turned a quarter). The house's camera comes to the table, and its last
// picture is held behind the board, a little out of focus. Checkers go their way round the board point by point
// (pure/bgpath.js), a hit one is lifted to the bar, borne off ones stand on edge in the tray; the dice are thrown from
// the cup or tossed in, their paths worked out beforehand (pure/bgdice.js, pure/bgcup.js).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildBoard, LOOK } from './bgboard.js';
import { S, CUP, ASIDE, BAR, OFF, BADGE, slot, column, badges, landing } from './pure/bglayout.js';
import { playOut } from './pure/bgpath.js';
import { faceTurn } from './pure/bgdice.js';
import { HOLD, TIME, carry, cupPath, nest } from './pure/bgcup.js';
import { inSlices } from '../pure/slices.js';
import { useAhead } from '../useahead.js';
import { readyBlur } from '../range/room.js';

// The balcony's bistro table, in the house's axes: its top's centre, and the board turned so its long sides face the
// two chairs (east and west); you sit on the east chair.
const TABLE = { at: [15.0, 0.755, -16.6], yaw: Math.PI / 2 };
// How the board is seen: from your seat, above and behind its near side with the balcony past it; on a tall screen from
// above its far end, turned a quarter so it runs down the screen. `pitch`: how steeply the camera looks down; `key`:
// where the light comes from, over your shoulder and never mirrored straight into the eye.
const VIEWS = { seat: { pitch: 0.8, fov: 46, key: [-0.5, 1.45, 0.4] }, top: { pitch: 1.25, fov: 30, key: [0.7, 1.3, 0.45] } };
const ease = u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

// The shaders the reflections' plain room is drawn and blurred with, built in the background first, so making it does not
// hold the page (the box is the backdrop fromScene draws behind it).
async function readyRoom(renderer, pmrem, room) {
  if (!renderer.compileAsync) return;
  const box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ side: THREE.BackSide })), picture = new THREE.WebGLRenderTarget(1, 1), mats = new Set();
  room.add(box);
  room.traverse(o => { if (o.material) mats.add(o.material); });
  renderer.setRenderTarget(picture);
  const built = renderer.compileAsync(room, new THREE.PerspectiveCamera());
  renderer.setRenderTarget(null);
  // fromScene blurs at 256.
  await Promise.all([built, readyBlur(renderer, pmrem, 256, null)]);
  await useAhead(renderer, mats, { rest: nextFrame });
  room.remove(box); box.geometry.dispose(); picture.dispose();
}

// `canvas`: the board's; `soft`: the one under it, for the room behind; `room`: the house (main.js gameRoom).
export async function makeView({ canvas, soft, phone, calm, room }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(VIEWS.seat.fov, 1, 0.05, 60);
  // Sized before anything is asked of the graphics card: a canvas given its size later waits for all of it.
  const size = new THREE.Vector2(innerWidth, innerHeight);
  renderer.setSize(size.x, size.y, false);
  let alive = true, dirty = true, shadowsDirty = true;

  // ---------- light: a lamp's warm pool over the board, the sky by day, the lit house on your left ----------
  const day = Math.max(0, Math.min(1, room.day()));
  const hemi = new THREE.HemisphereLight(0xd3deee, 0x4a3020, 0.4 + 0.3 * day);
  const key = new THREE.DirectionalLight(new THREE.Color().lerpColors(new THREE.Color(1, 0.82, 0.6), new THREE.Color(1, 0.93, 0.82), day), 2.7);
  key.castShadow = true;
  key.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -0.5, right: 0.5, top: 0.5, bottom: -0.5, near: 0.4, far: 3 });
  key.shadow.bias = -0.0002; key.shadow.normalBias = 0.0005; key.shadow.radius = 4;
  const fill = new THREE.DirectionalLight(day > 0.5 ? 0xc8d8ff : 0xffc890, 0.4);
  fill.position.set(-1, 0.5, 0.2);
  // A warm glint that runs along the frame when you win (made now so nothing new is built then).
  const glint = new THREE.PointLight(0xffe2b0, 0, 0.4, 2);
  scene.add(hemi, key, key.target, fill, glint);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  await readyRoom(renderer, pmrem, envScene);
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  scene.environmentIntensity = 0.24 + 0.08 * day;
  envScene.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  pmrem.dispose();
  await nextFrame();

  // ---------- the balcony behind the table: the house's own picture, softened as an eye on the board sees it ----------
  // On a canvas of its own under the board's (`soft`). Halved twice and doubled back, which every browser does smoothly
  // (a canvas blur is missing from Safari).
  const halves = [soft, document.createElement('canvas'), document.createElement('canvas')];
  function paintRoom(house) {
    const w = Math.min(1280, innerWidth), h = Math.round((w * innerHeight) / innerWidth);
    halves.forEach((c, i) => { c.width = w >> i; c.height = h >> i; });
    const draw = (from, to) => { const g = to.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, to.width, to.height); };
    draw(house, halves[0]);
    for (let i = 1; i < 3; i++) draw(halves[i - 1], halves[i]);
    for (let i = 2; i > 0; i--) draw(halves[i], halves[i - 1]);
  }

  const steps = buildBoard({ phone, maxAniso: renderer.capabilities.getMaxAnisotropy() });
  let built;
  for (;;) { const r = steps.next(); if (r.done) { built = r.value; break; } await nextFrame(); if (!alive) return null; }
  const { group: board, checker, die, cup } = built;
  built.table.position.x = ASIDE;
  scene.add(board, built.table);

  // ---------- the checkers ----------
  const piles = [0, 1].map(() => Array.from({ length: 25 }, () => [])), off = [[], []], all = [];
  for (const side of [0, 1]) for (let i = 0; i < 15; i++) { const c = checker(side); all.push(c); scene.add(c); }
  const OFF_ROT = [new THREE.Euler(Math.PI / 2 - 0.07, 0, 0), new THREE.Euler(-Math.PI / 2 + 0.07, 0, 0)];
  const at = (side, idx, k) => V(...slot(side, idx, k));
  // Every checker straight to its place in a position ({ b }), no animation.
  function place(st) {
    stop();
    for (const p of piles) for (const q of p) q.length = 0;
    off[0].length = off[1].length = 0;
    const free = [all.slice(0, 15), all.slice(15)];
    for (const side of [0, 1]) {
      for (let i = 0; i <= BAR; i++) for (let k = 0; k < st.b[side][i]; k++) {
        const c = free[side].pop();
        c.position.copy(at(side, i, k)); c.rotation.set(0, c.rotation.y, 0);
        piles[side][i].push(c);
      }
      while (free[side].length) {
        const c = free[side].pop(), k = off[side].length;
        c.position.copy(at(side, OFF, k)); c.rotation.copy(OFF_ROT[side]);
        off[side].push(c);
      }
    }
    held = null;
    marks();
    shadowsDirty = dirty = true;
  }

  // ---------- the timeline ----------
  let T = 0;
  const tasks = [];
  // fn(u, seconds in) runs each frame from t0 for dur seconds; the promise settles when it has run at u = 1.
  const task = (t0, dur, fn) => new Promise(done => tasks.push({ t0, dur, fn, done }));
  function tick(dt) {
    T += dt;
    let moving = false;
    for (const k of tasks) {
      if (T < k.t0) { moving = true; continue; }
      const u = k.dur ? Math.min(1, (T - k.t0) / k.dur) : 1;
      k.fn(u, T - k.t0);
      if (u >= 1) k.over = true;
      moving = true;
    }
    for (let i = tasks.length - 1; i >= 0; i--) if (tasks[i].over) { tasks[i].done(); tasks.splice(i, 1); }
    return moving;
  }
  // Animations are queued one after another; `free` is when the last one ends.
  let free = 0, era = 0;
  // Every animation still to come jumps to its end (a new position is being placed), whoever waits on one goes on, and
  // a throw still being worked out is not played.
  function stop() {
    era++;
    const was = tasks.splice(0);
    for (const k of was) k.fn(1, k.dur);
    for (const k of was) k.done();
    free = T;
  }
  const after = (wait = 0) => Math.max(T, free) + wait;

  // ---------- a checker's way (pure/bgpath.js) ----------
  let dropped = null;
  // `side`'s moves in a row (its own numbering), once whatever is queued is over; the piles change at once. One let go by
  // hand over its place goes down onto it there and then.
  function play(side, moves, wait = 0) {
    const lying = dice.filter(d => d.visible && d.parent === scene).map(({ position: p }) => [p.x, p.z, p.y + S.DS / 2, S.CR + S.DS * 0.72]);
    const { legs, dur } = playOut({ piles, off }, side, moves, { dice: lying, hang: dropped && dropped.position.toArray() }), t = dropped ? T : after(wait);
    dropped = null;
    legs.forEach((leg, i) => {
      for (const { it, at: pose, out } of leg.moved) {
        const lies = it.quaternion.clone(), stood = Q1.setFromEuler(OFF_ROT[side]).clone();
        const put = p => { it.position.fromArray(p); if (out) it.quaternion.slerpQuaternions(lies, stood, p[3]); shadowsDirty = true; };
        if (calm) { const a = V().fromArray(pose(0)), b = V().fromArray(pose(leg.dur)); task(t + i * 0.12, 0.12, u => { put([...P0.lerpVectors(a, b, u), pose(u * leg.dur)[3]]); }); } else task(t + leg.t0, leg.dur, (u, el) => put(pose(el)));
      }
    });
    const end = t + (calm ? moves.length * 0.12 : dur);
    free = Math.max(free, end);
    marks();
    return task(end, 0, marks);
  }

  // ---------- the dice and the cup ----------
  const dice = [die(), die()];
  dice.forEach(d => scene.add(d));
  scene.add(cup);
  const cupRest = [...CUP.rest, 0, 0, 0, 1], P0 = V(), P1 = V(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion();
  cup.position.set(...CUP.rest);
  const setPose = (o, p) => { o.position.set(p[0], p[1], p[2]); o.quaternion.set(p[3], p[4], p[5], p[6]); };
  // An object where a path (a pose every 1/60 s) has it `el` seconds in, between two of its poses.
  function along(o, path, el) {
    const f = Math.min(path.length - 1, el * 60), i = Math.floor(f), a = path[i], b = path[Math.min(path.length - 1, i + 1)];
    o.position.lerpVectors(P0.fromArray(a), P1.fromArray(b), f - i);
    o.quaternion.slerpQuaternions(Q0.fromArray(a, 3), Q1.fromArray(b, 3), f - i);
  }
  // Dice `ids` lying in the cup; they ride with it from here.
  function nestle(ids) {
    nest(ids.length, S.DS).forEach((p, k) => { const d = dice[ids[k]]; cup.add(d); setPose(d, p); d.visible = true; d.scale.setScalar(1); });
    shadowsDirty = true;
  }
  const outOfCup = d => { if (d.parent === cup) { scene.attach(d); d.scale.setScalar(1); } };
  // The die's picture turned inside it so that, lying as `frames` leaves it, `value` is on top.
  const faceUp = (frames, k, value) => new THREE.Quaternion().fromArray(faceTurn(frames[frames.length - 1][k].slice(3), value));
  // A throw's path played from t0 for dice `ids`; returns when they have settled.
  function playThrow(frames, ids, values, t0) {
    const dur = (frames.length - 1) / 60, paths = ids.map((_, k) => frames.map(f => f[k]));
    task(t0, 0, () => ids.forEach((i, k) => {
      const d = dice[i];
      outOfCup(d);
      d.userData.mesh.quaternion.copy(faceUp(frames, k, values[k]));
      d.visible = true; d.scale.setScalar(1);
    }));
    task(t0, dur, (u, el) => { ids.forEach((i, k) => along(dice[i], paths[k], el)); shadowsDirty = true; });
    return t0 + dur;
  }
  // The dice lying on the board fly into the cup (`into`: which places in it, by die), wherever it is by then, or lift
  // away off the far side (the bot gathering them up).
  function gather(t0, which, into = null) {
    const shown = which.filter(i => dice[i].visible && dice[i].parent === scene), dur = calm ? 0.01 : 0.34;
    shown.forEach((i, j) => {
      const d = dice[i], p0 = V(), q0 = new THREE.Quaternion(), dest = V(), turn = new THREE.Quaternion(), t = t0 + j * 0.07;
      task(t, 0, () => { p0.copy(d.position); q0.copy(d.quaternion); });
      task(t, dur, u => {
        const s = ease(u);
        if (into) { cup.updateMatrixWorld(); cup.localToWorld(dest.fromArray(into[i])); turn.copy(cup.quaternion).multiply(Q0.fromArray(into[i], 3)); } else { dest.set(p0.x * 0.6, 0.2, -0.5); turn.identity(); }
        d.position.lerpVectors(p0, dest, s); d.position.y += Math.sin(Math.PI * s) * (into ? 0.09 : 0.05);
        d.quaternion.slerpQuaternions(q0, turn, into ? s : s * 0.5);
        if (!into) { d.scale.setScalar(1 - s * 0.9); d.visible = u < 1; }
        shadowsDirty = true;
      });
    });
    return shown.length ? t0 + (shown.length - 1) * 0.07 + dur : t0;
  }
  // Your roll: the cup swings over your half and leans its mouth toward you as the dice drop in, is shaken, and pours
  // them out. `throwIn` resolves with the worked out roll ({ frames, cup }, pure/bgcup.js) or null, when the cup only
  // tips and the quick drop plays. Ends when the dice settle.
  async function rollCup(values, throwIn, quick, n = 2) {
    const ids = n === 2 ? [0, 1] : [0], spare = [0, 1].filter(i => !ids.includes(i));
    if (calm) {
      const fr = quick();
      free = playThrow(fr, ids, values, after());
      return task(free, 0, () => {});
    }
    const t = after(), hold = HOLD[shape], start = cupPath({ hold })(0), lift = 0.5;
    task(t, lift, u => { setPose(cup, carry(cupRest, start, u)); shadowsDirty = true; });
    gather(t, spare);
    const places = {};
    nest(n, S.DS).forEach((p, k) => { places[ids[k]] = p; });
    const inAt = Math.max(t + lift, gather(t + 0.12, ids, places));
    const mine = era, got = await Promise.race([throwIn, new Promise(r => setTimeout(() => r(null), 1100))]);
    if (!alive || mine !== era) return null;
    const go = Math.max(T, inAt), frames = got?.frames || quick();
    // Their pictures turn on the way, so no face changes once you see into the cup.
    ids.forEach((i, k) => { const m = dice[i].userData.mesh, from = m.quaternion.clone(), to = faceUp(frames, k, values[k]); task(T, go - T, u => m.quaternion.slerpQuaternions(from, to, ease(u))); });
    task(go, 0, () => nestle(ids));
    let end, emptied;
    if (got) {
      end = playThrow(frames, ids, values, go);
      emptied = go + (got.cup.length - 1) / 60;
      task(go, emptied - go, (u, el) => along(cup, got.cup, el));
    } else {
      const path = cupPath({ hold }), pour = TIME.draw + TIME.swing;
      emptied = go + pour + TIME.hold;
      task(go, emptied - go, (u, el) => { setPose(cup, path(TIME.shake + el)); shadowsDirty = true; });
      // Out of the mouth and down to where the drop begins.
      const leave = go + pour - 0.08, fall = 0.2, from = ids.map(() => V());
      task(leave, 0, () => ids.forEach((i, k) => { outOfCup(dice[i]); from[k].copy(dice[i].position); }));
      task(leave, fall, u => { ids.forEach((i, k) => dice[i].position.lerpVectors(from[k], P1.fromArray(frames[0][k]), u)); shadowsDirty = true; });
      end = playThrow(frames, ids, values, leave + fall);
    }
    // Back to its place on the table, set down softly.
    let from = null;
    task(emptied, 0.7, u => { from ||= [...cup.position, ...cup.quaternion]; setPose(cup, carry(cupRest, from, 1 - u)); shadowsDirty = true; });
    free = Math.max(end, emptied + 0.7);
    return task(end, 0, () => {});
  }
  // The bot's roll: the dice on the board are picked up off its side, then its throw comes in over its rail.
  async function toss(values, throwIn, quick, n = 2, wait = 0) {
    const ids = n === 2 ? [0, 1] : [1], t = gather(after(), n === 2 ? ids : []);
    const mine = era, got = await Promise.race([throwIn, new Promise(r => setTimeout(() => r(null), 700))]);
    if (!alive || mine !== era) return null;
    const end = playThrow(got || quick(), ids, values, Math.max(t + wait, T));
    free = Math.max(free, end);
    return task(end, 0, () => {});
  }
  // The opening: one die each, yours from the cup into your half, the bot's tossed into its half, landing together.
  const opening = (yours, theirs, mine, its, quickMine, quickIts) => Promise.all([rollCup([yours], mine, quickMine, 1), toss([theirs], its, quickIts, 1, calm ? 0 : 1.4)]);
  // The dice, when the roll cannot be played: a small shake where they lie.
  function shrug() {
    const t = after();
    dice.forEach(d => { if (!d.visible) return; const y0 = d.rotation.y; task(t, 0.4, u => { d.rotation.y = y0 + Math.sin(u * Math.PI * 4) * 0.25 * (1 - u); }); });
  }
  // A die used up dims a little where it lies.
  function used(flags) {
    dice.forEach((d, i) => { d.userData.mesh.material = flags[i] ? dimDie : built.dieMat; });
    dirty = true;
  }
  const dimDie = built.dieMat.clone();
  dimDie.color = new THREE.Color(0.55, 0.55, 0.55);

  // ---------- highlights ----------
  // Teal, or purple for the hint, with normal blending: additive teal on a bone point washes out to white.
  const [glow, hinted] = [LOOK.glow, LOOK.hint].map(color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
  const edge = new THREE.MeshBasicMaterial({ color: 0x06140f, transparent: true, opacity: 0.5, depthWrite: false });
  const ringGeo = new THREE.RingGeometry(S.CR * 0.8, S.CR * 0.97, 56), haloGeo = new THREE.RingGeometry(S.CR + 0.0008, S.CR + 0.0042, 56);
  const trayGeo = new THREE.PlaneGeometry(S.TRAY - 0.004, S.FY - 0.01), lineGeo = new THREE.RingGeometry(S.CR + 0.0042, S.CR + 0.0054, 56), discGeo = new THREE.CircleGeometry(S.CR * 0.86, 56), rimGeo = new THREE.RingGeometry(S.CR * 0.86, S.CR * 1.0, 56);
  const marksGroup = new THREE.Group();
  scene.add(marksGroup);
  const flatMesh = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 3; return m; };
  const labels = new Map();
  // A number in a ring: teal for how far a move goes, purple (the hint's colour) for the order of the hint's moves.
  function label(text, tone) {
    const key = `${tone}:${text}`;
    if (labels.has(key)) return labels.get(key);
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(5,12,10,.92)'; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill();
    g.strokeStyle = LOOK[tone]; g.lineWidth = 7; g.stroke();
    g.fillStyle = '#fff'; g.font = `700 ${text.length > 2 ? 44 : text.length > 1 ? 62 : 76}px 'JetBrains Mono', monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 64, 69);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.SpriteMaterial({ map: t, depthTest: false, toneMapped: false });
    labels.set(key, m);
    return m;
  }
  let want = { st: null, movable: [], sel: null, targets: [], hint: [] }, numbers = [];
  // What to light: `movable` [index] your piles that can move (BAR for the bar), `sel` the picked one, `targets`
  // [{ to, hit, text, on }] where it can land (OFF for the tray), `hint` [{ from, to, hit }] the suggested moves in
  // order, `st` the position they are for.
  function light(w) { want = w; marks(); }
  function marks() {
    marksGroup.clear();
    numbers = [];
    dirty = true;
    const { st, movable, sel, targets, hint } = want;
    if (!st) return;
    for (const idx of movable) {
      const n = piles[0][idx].length, p = at(0, idx, n - 1);
      // Only once it lies there: no empty ring waits for a checker still on its way (`play` marks again as it lands).
      if (!n || piles[0][idx][n - 1].position.distanceTo(p) > 0.002) continue;
      const g = new THREE.Group(), mat = hint.some(h => h.from === idx) ? hinted : glow, under = (idx === BAR ? S.TOP : S.FIELD) - p.y;
      g.add(flatMesh(ringGeo, mat, S.CT + 0.0005), flatMesh(haloGeo, mat, under + 0.0004), flatMesh(lineGeo, edge, under + 0.0003));
      g.position.copy(p);
      g.scale.setScalar(idx === sel ? 1.12 : 1);
      marksGroup.add(g);
    }
    const disc = (p, mat, on) => {
      const g = new THREE.Group();
      g.add(flatMesh(discGeo, mat), flatMesh(rimGeo, mat, 0.0002), flatMesh(lineGeo, edge, 0.0001));
      g.position.set(p[0], p[1] + 0.0006, p[2]);
      g.scale.setScalar(on ? 1.2 : 1);
      marksGroup.add(g);
    };
    const tray = mat => { const m = flatMesh(trayGeo, mat); m.position.set(S.TRAY_X, S.FIELD + 0.0006, S.FY / 2); marksGroup.add(m); };
    // While a hint shows, only its own landing places are lit.
    if (!hint.length) for (const t of targets) { if (t.to === OFF) tray(glow); else disc(landing(st, t.to, t), glow, t.on); }
    if (hint.some(h => h.to === OFF)) tray(hinted);
    // About 30 pixels wide, as far as the room between two of them allows.
    const shown = badges(st, targets, hint), most = shape === 'seat' && new Set(shown.map(b => b.to)).size < shown.length ? 0.026 : BADGE;
    const wide = Math.min(most, Math.max(shape === 'seat' ? 0.026 : BADGE, 30 / unit));
    numbers = shown.map(({ to, text, at: p, over }) => {
      if (hint.length && to !== OFF) disc(p, hinted);
      const s = new THREE.Sprite(label(text, hint.length ? 'hint' : 'glow'));
      s.scale.setScalar(wide); s.renderOrder = 5;
      s.position.set(...over);
      marksGroup.add(s);
      return s;
    });
  }

  // ---------- picking ----------
  const zones = [];
  const zoneMat = new THREE.MeshBasicMaterial();
  // Flat, about as high as the tallest pile: a taller box would catch a slanting ray over the column beside it.
  const zone = (x0, x1, z0, z1, id) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.03, z1 - z0), zoneMat);
    m.position.set((x0 + x1) / 2, 0.015, (z0 + z1) / 2); m.visible = false; m.userData.id = id; m.updateMatrixWorld();
    zones.push(m);
  };
  for (let i = 0; i < 24; i++) {
    const [x, e] = column(i);
    zone(x - S.PW / 2, x + S.PW / 2, ...[e * S.FY, e * (S.FY - S.PLEN - 0.03)].sort((a, b) => a - b), i);
  }
  zone(-S.FX0, S.FX0, -S.FY, S.FY, 'bar');
  zone(S.FX1, S.L / 2, 0, S.FY + 0.02, 'off');
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  // What is under a point on the screen: your point index, 'bar', 'off', or null.
  function pick(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(zones, false)[0];
    return hit ? hit.object.userData.id : null;
  }

  // ---------- a checker dragged by hand: lifted, it follows the pointer over the board ----------
  // One still on its way cannot be picked up.
  let held = null;
  const liftY = S.TOP + 0.012, plane = new THREE.Plane(V(0, 1, 0), -liftY), hitP = V();
  function hold(idx) {
    const c = piles[0][idx].at(-1), home = at(0, idx, piles[0][idx].length - 1);
    held = c.position.distanceTo(home) < 0.002 ? { c, home } : null;
  }
  function follow(x, y) {
    if (!held) return;
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hitP)) return;
    held.c.position.set(Math.max(-S.L / 2, Math.min(S.L / 2, hitP.x)), liftY, Math.max(-S.W / 2, Math.min(S.W / 2, hitP.z)));
    dirty = shadowsDirty = true;
  }
  // `moved`: it is played from where it hangs; otherwise it settles back on its pile.
  function letGo(moved) {
    if (!held) return;
    const { c, home } = held, p0 = c.position.clone();
    held = null;
    if (moved) dropped = c;
    else task(T, calm ? 0.01 : 0.18, u => { c.position.lerpVectors(p0, home, ease(u)); shadowsDirty = true; if (u === 1) marks(); });
  }

  // ---------- where things are on the screen ----------
  const scr = V(), CORNERS = [-1, 1].flatMap(x => [-1, 1].flatMap(z => [0, S.TOP].map(y => [(x * S.L) / 2, y, (z * S.W) / 2])));
  function screenOf(x, y, z) {
    scr.set(x, y, z).project(camera);
    return [Math.round(((scr.x + 1) / 2) * innerWidth), Math.round(((1 - scr.y) / 2) * innerHeight)];
  }
  // A point's number stands just outside the board: on the table before the near side, over the rail elsewhere.
  function labelAt(i) {
    const [x, e] = column(i);
    return shape === 'seat' && e > 0 ? [x, 0, S.W / 2 + 0.016] : [x, S.TOP, e * (S.W / 2 + (shape === 'seat' ? 0.014 : 0.011))];
  }
  // Each of your points (its top checker, or its middle when empty), your bar, the tray; where each point's number
  // sits, just outside the board's edge; the box round the whole board ([left, top, right, bottom]); and the numbered
  // badges ([x, y, width]).
  function spots() {
    const top = (side, i) => { const n = piles[side][i].length, [x, y, z] = slot(side, i, Math.max(0, n - 1)); return n ? screenOf(x, y + S.CT, z) : null; };
    const points = [], labels = [];
    for (let i = 0; i < 24; i++) {
      const [x, e] = column(i);
      points.push(top(0, i) || top(1, 23 - i) || screenOf(x, S.FIELD, e * (S.FY - S.PLEN / 2)));
      labels.push(screenOf(...labelAt(i)));
    }
    const round = CORNERS.map(c => screenOf(...c)), xs = round.map(q => q[0]), ys = round.map(q => q[1]);
    const wide = s => V(s.scale.x, 0, 0).applyQuaternion(camera.quaternion).add(s.position);
    const shown = numbers.map(s => { const [x, y] = screenOf(...s.position); return [x, y, screenOf(...wide(s))[0] - x]; });
    return { points, labels, badges: shown, frame: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], bar: top(0, BAR) || screenOf(0, S.TOP, 0.06), off: screenOf(S.TRAY_X, S.FIELD, S.FY / 2) };
  }

  // ---------- the camera ----------
  const tableQ = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), TABLE.yaw), tableP = V(-ASIDE, 0, 0).applyQuaternion(tableQ).add(V(...TABLE.at));
  // `unit`: how many pixels a metre is at the board's middle; `seat`: the camera at the table ({ p, q, fov, x, y }, in the
  // board's axes, x and y how far the picture is slid), `there` once it has come to it.
  let shape = null, unit = 1, seat = null, there = false;
  function look({ p, q, fov, x, y }) {
    const W = innerWidth, H = innerHeight;
    camera.position.copy(p); camera.quaternion.copy(q);
    camera.fov = fov; camera.aspect = W / H;
    camera.setViewOffset(W, H, x, y, W, H);
    camera.updateMatrixWorld();
  }
  // The house drawn from the same place, on its own canvas under the board's.
  const house = ({ p, q, fov, x, y }, last) => room.show({ position: p.clone().applyQuaternion(tableQ).add(tableP).toArray(), quaternion: tableQ.clone().multiply(q).toArray(), fov, offset: [x, y] }, last);
  // The way in: from where the house was being looked at round to your side of the table in one go, the table in the
  // middle of it all the way, the board taking the place of the house's own in a short dissolve halfway; then the house's
  // last picture is held behind it.
  function arrive() {
    const eye = room.eye(), back = tableQ.clone().invert(), mid = V(0, S.TOP / 2, 0), up = V(0, 1, 0), facing = new THREE.Matrix4();
    const p0 = V(...eye.position).sub(tableP).applyQuaternion(back).sub(mid), q0 = back.clone().multiply(new THREE.Quaternion(...eye.quaternion));
    const from = [Math.atan2(p0.x, p0.z), Math.hypot(p0.x, p0.z), p0.y];
    const round = to => Math.atan2(Math.sin(to - from[0]), Math.cos(to - from[0]));
    const long = () => 1.5 + 0.25 * Math.abs(round(Math.atan2(seat.p.x, seat.p.z)));
    return task(T + 0.05, calm ? 0 : long(), u => {
      const s = ease(u), mix = (a, b) => a + (b - a) * s, end = seat.p.clone().sub(mid);
      if (u < 1) {
        const a = from[0] + round(Math.atan2(end.x, end.z)) * s, far = mix(from[1], Math.hypot(end.x, end.z));
        const p = V(Math.sin(a) * far, mix(from[2], end.y), Math.cos(a) * far).add(mid), q = q0.clone().slerp(Q1.setFromRotationMatrix(facing.lookAt(p, mid, up)), ease(Math.min(1, u * 2))).slerp(seat.q, ease(Math.max(0, u * 2 - 1)));
        const step = { p, q, fov: mix(eye.fov, seat.fov), x: mix(0, seat.x), y: mix(0, seat.y) };
        look(step); house(step);
      } else { there = true; settle(); }
      canvas.style.opacity = Math.min(1, Math.max(0, (u - 0.48) / 0.16));
      dirty = true;
    });
  }
  function settle() {
    look(seat);
    paintRoom(house(seat, true));
    soft.style.opacity = 1;
  }
  // Seats the camera so the whole board, its numbers and the cup beside it fill `free` ({ left, top, right, bottom },
  // screen pixels), the balcony drawn behind from the same place. Tall spaces look down on the board turned a quarter.
  function fit(free) {
    const W = innerWidth, H = innerHeight, fw = Math.max(80, free.right - free.left), fh = Math.max(80, free.bottom - free.top);
    const tall = fh > fw * 1.08;
    shape = tall ? 'top' : 'seat';
    const { pitch, fov, key: from } = VIEWS[shape];
    key.position.set(...from); shadowsDirty = true;
    const dir = tall ? V(-Math.cos(pitch), -Math.sin(pitch), 0) : V(0, -Math.sin(pitch), -Math.cos(pitch));
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), dir, V(0, 1, 0)));
    // What must show: the board's corners, the cup, and each number with room for its figures (`pad` pixels).
    const pts = CORNERS.map(c => ({ p: V(...c), pad: 0 }));
    for (const a of [0, Math.PI / 2, Math.PI, 1.5 * Math.PI]) for (const y of [0, CUP.h]) pts.push({ p: V(CUP.rest[0] + Math.cos(a) * CUP.r, y, CUP.rest[2] + Math.sin(a) * CUP.r), pad: 2 });
    for (let i = 0; i < 24; i++) pts.push({ p: V(...labelAt(i)), pad: 7 });
    const inv = q.clone().invert(), th = Math.tan((fov * Math.PI) / 360);
    const box = d => {
      const eye = V(0, S.TOP / 2, 0).addScaledVector(dir, -d);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const { p, pad } of pts) {
        const v = p.clone().sub(eye).applyQuaternion(inv), z = -v.z;
        const sx = (v.x / z / th) * H / 2, sy = -(v.y / z / th) * H / 2;
        x0 = Math.min(x0, sx - pad); x1 = Math.max(x1, sx + pad); y0 = Math.min(y0, sy - pad); y1 = Math.max(y1, sy + pad);
      }
      return { eye, x0, x1, y0, y1 };
    };
    let lo = 0.3, hi = 6;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2, b = box(mid); if (b.x1 - b.x0 <= fw && b.y1 - b.y0 <= fh) hi = mid; else lo = mid; }
    const b = box(hi);
    unit = H / (2 * hi * th);
    const sx = (free.left + free.right) / 2 - W / 2 - (b.x0 + b.x1) / 2, sy = (free.top + free.bottom) / 2 - H / 2 - (b.y0 + b.y1) / 2;
    seat = { p: b.eye, q, fov, x: -sx, y: -sy };
    look(seat);
    if (size.x !== W || size.y !== H) renderer.setSize(size.x = W, size.y = H, false);
    marks();
    if (there) settle();
    return shape;
  }

  // ---------- the win: the tray's row ripples and a warm glint runs along the frame ----------
  function cheer(side) {
    const t = after(0.25);
    off[side].forEach((k, j) => { const y0 = k.position.y; task(t + j * 0.05, 0.3, u => { k.position.y = y0 + Math.sin(Math.PI * u) * 0.005; shadowsDirty = true; }); });
    if (!calm) task(t + 0.15, 1.4, u => { glint.intensity = Math.sin(Math.PI * u) * 0.8; glint.position.set(-S.L / 2 + S.L * ease(u), S.TOP + 0.05, (side ? -1 : 1) * (S.W / 2 - 0.01)); });
    return task(t + 1.6, 0, () => {});
  }

  // ---------- each side's checker for the cards: the board's own, in its light and from the same side ----------
  // Drawn alone, high over the table in the same scene (another scene's lights would build its shaders anew), in the
  // corner of the canvas, copied into `cv`, and the board drawn over it again.
  const lone = new THREE.OrthographicCamera(-S.CR * 1.02, S.CR * 1.02, S.CR * 1.02, -S.CR * 1.02, 0.01, 1);
  lone.layers.set(1);
  for (const l of [hemi, key, fill, glint]) l.layers.enable(1);
  function swatch(side, cv) {
    const px = cv.width, c = checker(side), ratio = renderer.getPixelRatio(), up = 9;
    c.position.y = up;
    c.traverse(o => o.layers.set(1));
    lone.quaternion.copy(camera.quaternion);
    lone.position.set(0, 0, 0.3).applyQuaternion(camera.quaternion).add(V(0, up + S.CT / 2, 0));
    scene.add(c);
    renderer.setViewport(0, 0, px / ratio, px / ratio);
    renderer.render(scene, lone);
    renderer.setViewport(0, 0, innerWidth, innerHeight);
    scene.remove(c);
    const g = cv.getContext('2d');
    g.clearRect(0, 0, px, px);
    g.drawImage(canvas, 0, canvas.height - px, px, px, 0, 0, px, px);
    renderer.render(scene, camera);
  }

  // ---------- pictures of the board for the cards ----------
  // A position ({ b }) as it lies on this board, seen from straight above: `area` ([x0, x1, z0, z1], metres) fills `cv`;
  // `faces`: the dice lying in it ([x, z, number, turn]). Drawn in the corner of the canvas, then everything goes back
  // where it was and is drawn again, so nothing of it is ever seen there.
  const over = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 3);
  over.up.set(0, 0, -1);
  function picture(cv, st, [x0, x1, z0, z1], faces = []) {
    const things = [...all, ...dice, cup, built.table], was = things.map(o => [o, o.parent, o.position.clone(), o.quaternion.clone(), o.visible, o.scale.clone()]), pics = dice.map(d => [d.userData.mesh, d.userData.mesh.quaternion.clone(), d.userData.mesh.material]);
    const n = [0, 15];
    for (const side of [0, 1]) for (let i = 0; i <= BAR; i++) for (let k = 0; k < st.b[side][i]; k++) { const c = all[n[side]++]; c.position.copy(at(side, i, k)); c.rotation.set(0, i + k, 0); }
    for (const side of [0, 1]) for (let k = 0; n[side] < (side + 1) * 15; k++) { const c = all[n[side]++]; c.position.copy(at(side, OFF, k)); c.rotation.copy(OFF_ROT[side]); }
    dice.forEach((d, i) => {
      const f = faces[i];
      scene.attach(d); d.visible = !!f; d.scale.setScalar(1);
      if (!f) return;
      d.position.set(f[0], S.FIELD + S.DS / 2, f[1]); d.rotation.set(0, f[3], 0);
      d.userData.mesh.material = built.dieMat; d.userData.mesh.quaternion.fromArray(faceTurn(d.quaternion.toArray(), f[2]));
    });
    // A wider table, so its round edge never shows in a corner.
    cup.visible = false; built.table.scale.set(2, 1, 2);
    const w = cv.width, h = cv.height, ratio = renderer.getPixelRatio(), marked = marksGroup.visible, shine = scene.environmentIntensity;
    // From straight above, the full reflections would wash the wood and leather out.
    marksGroup.visible = false; scene.environmentIntensity = shine * 0.35;
    Object.assign(over, { left: (x0 - x1) / 2, right: (x1 - x0) / 2, top: (z1 - z0) / 2, bottom: (z0 - z1) / 2 });
    over.position.set((x0 + x1) / 2, 1.5, (z0 + z1) / 2); over.lookAt(over.position.x, 0, over.position.z); over.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    renderer.setViewport(0, 0, w / ratio, h / ratio);
    renderer.render(scene, over);
    renderer.setViewport(0, 0, innerWidth, innerHeight);
    cv.getContext('2d').drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
    for (const [o, parent, p, q, seen, size] of was) { parent.attach(o); o.position.copy(p); o.quaternion.copy(q); o.scale.copy(size); o.visible = seen; }
    for (const [m, q, mat] of pics) { m.quaternion.copy(q); m.material = mat; }
    marksGroup.visible = marked; scene.environmentIntensity = shine;
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  }

  // ---------- drawing ----------
  let raf = 0, last = 0;
  function frame(now) {
    if (!alive) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    const moving = tick(dt);
    const pulsing = marksGroup.children.length > 0;
    if (pulsing) {
      const k = calm ? 0.85 : 0.75 + 0.2 * Math.sin(now / 260);
      glow.opacity = hinted.opacity = k;
    }
    if (moving || pulsing || dirty) {
      if (shadowsDirty || moving) { renderer.shadowMap.needsUpdate = true; shadowsDirty = false; }
      renderer.render(scene, camera);
      dirty = false;
    }
    raf = requestAnimationFrame(frame);
  }
  // Every shader built and first used, and every picture sent to the graphics card, a little at a time before the first
  // frame, so the page never stalls; the marks and a badge (cleared by the first of them) included.
  marksGroup.add(flatMesh(discGeo, glow), new THREE.Sprite(label('1', 'glow')));
  const mats = new Set(), pictures = new Set();
  scene.traverse(o => { if (o.material) { mats.add(o.material); for (const v of Object.values(o.material)) if (v?.isTexture) pictures.add(v); } });
  if (renderer.compileAsync) {
    // The shadows' own two (for plain things and for ones with a picture on them), asked for as they draw: into a
    // picture, the backs of things.
    const target = new THREE.WebGLRenderTarget(1, 1), jobs = [];
    renderer.setRenderTarget(target);
    for (const map of [null, [...pictures][0]]) {
      const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.BackSide, map });
      mats.add(m);
      jobs.push(renderer.compileAsync(new THREE.Mesh(discGeo, m), camera, scene));
    }
    renderer.setRenderTarget(null);
    await Promise.all([...jobs, renderer.compileAsync(scene, camera)]);
    target.dispose();
  } else renderer.compile(scene, camera);
  await useAhead(renderer, mats, { rest: nextFrame });
  await inSlices([...pictures], t => renderer.initTexture(t), { rest: nextFrame });
  if (!alive) return null;
  raf = requestAnimationFrame(frame);

  return {
    place, play, light, pick, hold, follow, letGo, spots, fit, arrive, cheer, rollCup, toss, opening, shrug, used, swatch, picture,
    get busy() { return tasks.length > 0 || free > T; },
    get shape() { return shape; },
    // The dice off the board: `n` of them lie in the cup for your next roll.
    clearDice(n = 2) { dice.forEach(d => { outOfCup(d); d.visible = false; }); nestle(n === 2 ? [0, 1] : [0]); dirty = true; },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      tasks.length = 0;
      built.dispose();
      for (const z of zones) z.geometry.dispose();
      for (const m of labels.values()) { m.map.dispose(); m.dispose(); }
      [ringGeo, haloGeo, lineGeo, discGeo, rimGeo, trayGeo].forEach(g => g.dispose());
      [glow, edge, hinted, zoneMat, dimDie].forEach(m => m.dispose());
      scene.environment?.dispose();
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
