// The backgammon table in 3D: the board, its checkers, the dice and the cup, lit like the balcony, seen from your seat
// (from straight above on a tall screen, the board turned a quarter). In the house the room is drawn once from this same
// camera and held behind it, so the board sits on the real table; the board is drawn on a see-through canvas over it.
// Every move animates: checkers hop over whatever is in their way, a hit one flies to the bar, borne off ones stand on
// edge in the tray; the dice are thrown from the cup or tossed in, their paths worked out beforehand (pure/bgdice.js).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildBoard, LOOK } from './bgboard.js';
import { S, CUP, BAR, OFF, slot, column, solids as boxes } from './pure/bglayout.js';
import { faceTurn } from './pure/bgdice.js';

// The balcony's bistro table, in the house's axes: its top's centre, and the board turned so its long sides face the
// two chairs (east and west); you sit on the east chair.
const TABLE = { at: [15.0, 0.755, -16.6], yaw: Math.PI / 2, r: 0.45 };
// How the board is seen: from your seat, above and behind its near side with the room round it in view; on a tall
// screen from above its far end, turned a quarter so it runs down the screen. `pitch`: how steeply the camera looks
// down; `fill`: the share of the free space the board takes, the rest showing the room.
const VIEWS = { seat: { pitch: 0.8, fov: 50, fill: 0.78 }, top: { pitch: 1.2, fov: 34, fill: 0.97 } };
const ease = u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const out3 = u => 1 - Math.pow(1 - u, 3);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

export async function makeView({ canvas, phone, calm, room }) {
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
  let alive = true, dirty = true, shadowsDirty = true;

  // ---------- light: the sky by day, the string lights over the railing (your right) by night ----------
  const day = Math.max(0, Math.min(1, room?.day() ?? 1));
  const hemi = new THREE.HemisphereLight(0xb7c6dc, 0x2a1a10, 0.35 + 0.35 * day);
  const key = new THREE.DirectionalLight(new THREE.Color().lerpColors(new THREE.Color(1, 0.74, 0.5), new THREE.Color(1, 0.93, 0.84), day), 1.5 + 1.2 * day);
  key.position.set(day > 0.5 ? -0.5 : 0.9, 1.35, day > 0.5 ? 0.25 : -0.15);
  key.castShadow = true;
  key.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -0.5, right: 0.5, top: 0.5, bottom: -0.5, near: 0.4, far: 3 });
  key.shadow.bias = -0.0002; key.shadow.normalBias = 0.0005; key.shadow.radius = 4;
  // The glass of the house on your left: lit rooms behind it at night, the sky's reflection by day.
  const fill = new THREE.DirectionalLight(day > 0.5 ? 0xc8d8ff : 0xffc890, 0.35);
  fill.position.set(-1, 0.5, 0.2);
  // A warm glint that runs along the frame when you win (made now so nothing new is built then).
  const glint = new THREE.PointLight(0xffe2b0, 0, 0.4, 2);
  scene.add(hemi, key, key.target, fill, glint);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  scene.environmentIntensity = 0.22 + 0.18 * day;
  envScene.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  pmrem.dispose();
  await nextFrame();

  // The board's shadow on the room's own table, or a plain walnut table when there is no room behind (a test page).
  const tableGeo = new THREE.CircleGeometry(TABLE.r, 72);
  const tableMat = room ? new THREE.ShadowMaterial({ opacity: 0.55 }) : new THREE.MeshStandardMaterial({ color: 0x2b170c, roughness: 0.6 });
  const table = new THREE.Mesh(tableGeo, tableMat);
  table.rotation.x = -Math.PI / 2; table.receiveShadow = true;
  scene.add(table);

  const steps = buildBoard({ phone, maxAniso: renderer.capabilities.getMaxAnisotropy() });
  let built;
  for (;;) { const r = steps.next(); if (r.done) { built = r.value; break; } await nextFrame(); if (!alive) return null; }
  const { group: board, checker, die, cup } = built;
  scene.add(board);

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
  let free = 0;
  // Every animation still to come jumps to its end (a new position is being placed), and whoever waits on one goes on.
  function stop() {
    const was = tasks.splice(0);
    for (const k of was) k.fn(1, k.dur);
    for (const k of was) k.done();
    free = T;
  }
  const after = (wait = 0) => Math.max(T, free) + wait;

  // ---------- what a moving checker passes over ----------
  const SOLIDS = boxes().slice(1);
  function groundAlong(a, b, skip, n = 48) {
    const out = [];
    const tops = [];
    for (const side of [0, 1]) for (const p of piles[side]) for (const c of p) if (c !== skip) tops.push(c.position);
    for (let i = 0; i <= n; i++) {
      const p = a.clone().lerp(b, i / n);
      let y = 0;
      for (const [mn, mx] of SOLIDS) if (p.x > mn[0] - S.CR && p.x < mx[0] + S.CR && p.z > mn[2] - S.CR && p.z < mx[2] + S.CR) y = Math.max(y, mx[1]);
      for (const q of tops) if (Math.hypot(p.x - q.x, p.z - q.z) < 2 * S.CR) y = Math.max(y, q.y + S.CT);
      for (const d of dice) if (d !== skip && d.visible && Math.hypot(p.x - d.position.x, p.z - d.position.z) < S.CR + S.DS) y = Math.max(y, d.position.y + S.DS / 2);
      out.push(y);
    }
    return out;
  }
  // A hop: a low arc over anything in the way (2 mm clear of whatever is below), a lean into the flight, a soft landing.
  function hop(c, to, t0, dur = 0.5) {
    const from = c.position.clone(), dest = to.clone(), n = 48, g = groundAlong(from, dest, c, n);
    const base = s => from.y + (dest.y - from.y) * s;
    let h = S.CT + 0.008 + from.distanceTo(dest) * 0.06;
    for (let i = 2; i <= n - 2; i++) { const s = i / n; h = Math.max(h, (g[i] + 0.003 - base(s)) / (4 * s * (1 - s))); }
    const tilt = Math.sign(dest.x - from.x || 1) * 0.14, ry = c.rotation.y;
    if (calm) dur = 0.12;
    task(t0, dur, u => {
      const s = calm ? u : ease(u);
      c.position.set(from.x + (dest.x - from.x) * s, base(s) + 4 * h * s * (1 - s), from.z + (dest.z - from.z) * s);
      c.rotation.set(0, ry + 0.6 * s, -tilt * Math.sin(Math.PI * s));
      shadowsDirty = true;
    });
    if (!calm) task(t0 + dur, 0.14, u => { c.position.y = dest.y + Math.sin(Math.PI * u) * 0.0008 * (1 - u); });
    return t0 + dur + (calm ? 0 : 0.1);
  }
  // A hit: the single checker steps aside, away from the one coming in, then flies to the bar turning over once.
  function knock(c, to, t0) {
    const p0 = c.position.clone(), p1 = V(p0.x, p0.y + 0.006, p0.z - Math.sign(p0.z || 1) * 0.05), dest = to.clone();
    if (calm) { task(t0, 0.12, u => { c.position.lerpVectors(p0, dest, u); shadowsDirty = true; }); return t0 + 0.12; }
    const n = 48, g = groundAlong(p1, dest, c, n), base = s => p1.y + (dest.y - p1.y) * s;
    let h = 0.04;
    // Turning over about its own foot, its lowest point is CR |sin a| below the foot, plus its thickness upside down.
    const turn = s => 0.25 + (2 * Math.PI - 0.25) * s, dip = s => S.CR * Math.abs(Math.sin(turn(s))) + Math.max(0, -S.CT * Math.cos(turn(s)));
    for (let i = 2; i <= n - 2; i++) { const s = i / n; h = Math.max(h, (g[i] + dip(s) + 0.002 - base(s)) / (4 * s * (1 - s))); }
    const sz = -Math.sign(p0.z || 1);
    task(t0, 0.14, u => { const e = out3(u); c.position.lerpVectors(p0, p1, e); c.rotation.x = sz * 0.25 * e; shadowsDirty = true; });
    task(t0 + 0.14, 0.5, u => {
      const s = ease(u);
      c.position.set(p1.x + (dest.x - p1.x) * s, base(s) + 4 * h * s * (1 - s), p1.z + (dest.z - p1.z) * s);
      c.rotation.x = sz * turn(s);
      shadowsDirty = true;
    });
    task(t0 + 0.64, 0, () => { c.rotation.set(0, c.rotation.y, 0); c.position.copy(dest); });
    return t0 + 0.64;
  }
  // Bearing off: up over the divider, turning onto its edge on the way, then down into its place in the row.
  function bearOff(c, to, rot, t0, dur = 0.75) {
    const p0 = c.position.clone(), above = to.clone().add(V(0, S.CR + 0.02, 0)), n = 48, g = groundAlong(p0, above, c, n);
    const q0 = c.quaternion.clone(), q1 = new THREE.Quaternion().setFromEuler(rot);
    if (calm) { task(t0, 0.12, u => { c.position.lerpVectors(p0, to, u); c.quaternion.slerpQuaternions(q0, q1, u); shadowsDirty = true; }); return t0 + 0.12; }
    const base = s => p0.y + (above.y - p0.y) * s;
    let h = 0.016;
    // On its edge its lowest point is CR below its middle.
    for (let i = 2; i <= n - 2; i++) { const s = i / n; h = Math.max(h, (g[i] + S.CR + 0.002 - base(s)) / (4 * s * (1 - s))); }
    const a = dur * 0.68;
    task(t0, a, u => {
      const s = ease(u);
      c.position.set(p0.x + (above.x - p0.x) * s, base(s) + 4 * h * s * (1 - s), p0.z + (above.z - p0.z) * s);
      c.quaternion.slerpQuaternions(q0, q1, Math.min(1, s * 1.25));
      shadowsDirty = true;
    });
    task(t0 + a, dur - a, u => { c.quaternion.copy(q1); c.position.lerpVectors(above, to, out3(u)); shadowsDirty = true; });
    return t0 + dur;
  }
  // A die lying where a checker is about to land is lifted aside, to the middle of the field (clear of every point's
  // checkers) and away from the other die.
  function clearSpot(p, t0) {
    dice.forEach((d, i) => {
      if (!d.visible || Math.hypot(d.position.x - p.x, d.position.z - p.z) > S.CR + S.DS * 0.8) return;
      const o = dice[1 - i], from = d.position.clone(), to = V(from.x, from.y, Math.sign(from.z || 1) * 0.012), half = Math.sign(from.x || 1);
      if (o.visible && Math.hypot(o.position.x - to.x, o.position.z - to.z) < S.DS * 1.6) to.x += (to.x >= o.position.x ? 1 : -1) * S.DS * 1.6;
      to.x = half * Math.min(S.FX1 - S.DS, Math.max(S.FX0 + S.DS, half * to.x));
      const n = 24, g = groundAlong(from, to, d, n), q0 = d.quaternion.clone(), turn = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.5).multiply(q0);
      let h = 0.012;
      for (let k = 2; k <= n - 2; k++) { const s = k / n; h = Math.max(h, (g[k] + S.DS * 0.75 - from.y) / (4 * s * (1 - s))); }
      task(t0, calm ? 0.05 : 0.3, u => {
        const s = ease(u);
        d.position.set(from.x + (to.x - from.x) * s, from.y + 4 * h * s * (1 - s), from.z + (to.z - from.z) * s);
        d.quaternion.slerpQuaternions(q0, turn, s);
        shadowsDirty = true;
      });
    });
  }
  // One move of `side`'s (its own numbering), animated after whatever is already queued; the piles change at once.
  function move(side, m, wait = 0) {
    const from = piles[side][m.from], c = from.pop();
    let t = after(wait);
    if (m.hit) {
      const o = 1 - side, oi = 23 - m.to, blot = piles[o][oi].pop();
      const to = at(o, BAR, piles[o][BAR].length);
      piles[o][BAR].push(blot);
      // The hit checker leaves as the hopper comes down on its point.
      knock(blot, to, t + (calm ? 0 : 0.3));
    }
    if (m.to === OFF) {
      const to = at(side, OFF, off[side].length);
      off[side].push(c);
      t = bearOff(c, to, OFF_ROT[side], t);
    } else {
      const to = at(side, m.to, piles[side][m.to].length);
      piles[side][m.to].push(c);
      clearSpot(to, t + (calm ? 0 : 0.15));
      t = hop(c, to, t, m.from === BAR ? 0.55 : 0.5);
    }
    if (m.hit) t = Math.max(t, after() + (calm ? 0.12 : 0.64));
    free = t;
    marks();
    return task(t, 0, () => {});
  }

  // ---------- the dice and the cup ----------
  const dice = [die(), die()];
  dice.forEach(d => scene.add(d));
  scene.add(cup);
  const cupRest = V(...CUP.rest), cupOver = V(...CUP.over);
  cup.position.copy(cupRest);
  // Inside the cup the dice rattle about its floor, in the cup's own frame.
  const inCup = [V(-0.0125, 0.026, 0.003), V(0.0125, 0.026, -0.003)];
  function frameAt(frames, i, k) { const f = frames[Math.min(frames.length - 1, i)][k]; return f; }
  function showFaces(frames, values, ids) {
    const last = frames[frames.length - 1];
    ids.forEach((d, k) => {
      const q = faceTurn(last[k].slice(3), values[k]);
      dice[d].userData.mesh.quaternion.set(q[0], q[1], q[2], q[3]);
    });
  }
  // A throw's path played from t0 for dice `ids`; returns when they have settled.
  function playThrow(frames, ids, values, t0) {
    const dur = frames.length / 60;
    task(t0, 0, () => { showFaces(frames, values, ids); ids.forEach(i => { dice[i].visible = true; dice[i].scale.setScalar(1); }); });
    task(t0, dur, (u, el) => {
      const f = Math.floor(el * 60);
      ids.forEach((d, k) => { const p = frameAt(frames, f, k); dice[d].position.set(p[0], p[1], p[2]); dice[d].quaternion.set(p[3], p[4], p[5], p[6]); });
      shadowsDirty = true;
    });
    return t0 + dur;
  }
  // The dice on the board lift and drop into the cup (`into`), or lift away off the far side (the bot gathering them).
  function gather(t0, into, which = dice) {
    const shown = which.filter(d => d.visible && d.parent === scene);
    if (!shown.length) return t0;
    shown.forEach((d, i) => {
      let p0 = null, q0 = null;
      const dest = V();
      task(t0 + i * 0.06, calm ? 0.01 : 0.32, u => {
        if (!p0) { p0 = d.position.clone(); q0 = d.quaternion.clone(); }
        // Into the cup as it moves: its place inside, wherever the cup is on this frame.
        if (into) { cup.updateMatrixWorld(); dest.copy(cup.localToWorld(inCup[dice.indexOf(d)].clone())); } else dest.set(p0.x * 0.6, 0.2, -0.5);
        const s = ease(u);
        d.position.lerpVectors(p0, dest, s); d.position.y += Math.sin(Math.PI * s) * 0.05;
        d.quaternion.slerpQuaternions(q0, new THREE.Quaternion(), s * 0.5);
        if (!into) d.scale.setScalar(1 - s * 0.9);
        shadowsDirty = true;
      });
    });
    return t0 + (calm ? 0.05 : 0.45);
  }
  // Your roll: the cup slides over your board, the dice drop in and rattle (you can see them in it), it tips them out;
  // `throwIn` resolves with the worked out path (or null, and the quick drop plays instead). Ends when they settle.
  async function rollCup(values, throwIn, quick, n = 2) {
    let t = after();
    if (calm) {
      const fr = (await throwIn) || quick();
      if (!alive) return null;
      const end = playThrow(fr, n === 2 ? [0, 1] : [0], values, after());
      free = end;
      return task(end, 0, () => {});
    }
    // Over to your board, lifted.
    const r0 = cupRest.clone();
    task(t, 0.38, u => { const e = ease(u); cup.position.lerpVectors(r0, cupOver, e); cup.position.y = cupOver.y * e + Math.sin(Math.PI * e) * 0.04; cup.rotation.set(0.35 * e, 0, 0); shadowsDirty = true; });
    t += 0.38;
    // The dice drop into it: they ride in the cup from here (children of it), rattling.
    const ids = n === 2 ? [0, 1] : [0];
    gather(t - 0.2, false, dice.filter((d, i) => !ids.includes(i)));
    const dt0 = gather(t - 0.2, true, ids.map(i => dice[i]));
    task(dt0, 0, () => ids.forEach((i, k) => { const d = dice[i]; d.visible = true; d.scale.setScalar(1); cup.add(d); d.position.copy(inCup[k]); }));
    // Shaken with the mouth toward you, the dice bouncing about its floor and off its wall.
    const shake = 0.75;
    const rattle = (el, k) => {
      const a = el * 2 * Math.PI * 7.5 + k * 2.1, b = el * 2 * Math.PI * 5.3 + k * 1.3;
      return [(k ? 1 : -1) * (0.0125 + Math.sin(a) * 0.002), 0.026 + Math.abs(Math.sin(a * 1.07 + k)) * 0.016, Math.cos(b) * 0.007 * (k ? -1 : 1)];
    };
    task(dt0, shake, (u, el) => {
      cup.rotation.set(0.35 + Math.cos(el * 2 * Math.PI * 6.5) * 0.12, 0, Math.sin(el * 2 * Math.PI * 7.5) * 0.18 * (1 - u * 0.3));
      cup.position.set(cupOver.x + Math.sin(el * 2 * Math.PI * 7.5) * 0.006, cupOver.y + Math.abs(Math.sin(el * 2 * Math.PI * 7.5)) * 0.008, cupOver.z);
      ids.forEach((i, k) => { const [x, y, z] = rattle(el, k); dice[i].position.set(x, y, z); dice[i].rotation.set(el * 23 + k, el * 17 + k * 2, el * 29 - k); });
      shadowsDirty = true;
    });
    t = dt0 + shake;
    // Waits for the worked out path if it is still coming, shaking a little longer (at most half a second).
    let frames = null;
    const got = throwIn.then(f => { frames = f; });
    const until = performance.now() + 500;
    while (!frames && performance.now() < until && alive) { await Promise.race([got, nextFrame()]); }
    if (!alive) return null;
    if (!frames) frames = quick();
    t = Math.max(t, after());
    // Tipped toward the far side; the dice leave its mouth where the path begins.
    const tipT = 0.16, startAt = t + tipT;
    const p0s = ids.map(i => dice[i].position.clone()), q0s = ids.map(i => dice[i].quaternion.clone());
    task(t, tipT, u => {
      const e = out3(u);
      cup.rotation.set((0.35 + 0.12) * (1 - e) + CUP.tip * e, 0, 0);
      cup.position.set(cupOver.x, cupOver.y + 0.012 * e, cupOver.z - 0.02 * e);
      ids.forEach((i, k) => { dice[i].position.lerpVectors(p0s[k], V(0, CUP.h * 0.75, 0), e * 0.6); dice[i].quaternion.copy(q0s[k]); });
      shadowsDirty = true;
    });
    task(startAt, 0, () => ids.forEach(i => { scene.add(dice[i]); dice[i].rotation.set(0, 0, 0); }));
    const end = playThrow(frames, ids, values, startAt);
    // Back to its place on the table.
    task(startAt + 0.2, 0.55, u => {
      const e = ease(u);
      cup.rotation.set(CUP.tip * (1 - e), 0, 0);
      cup.position.lerpVectors(V(cupOver.x, cupOver.y + 0.012, cupOver.z - 0.02), cupRest, e);
      cup.position.y = (cupOver.y + 0.012) * (1 - e) + Math.sin(Math.PI * e) * 0.03;
      shadowsDirty = true;
    });
    free = Math.max(end, startAt + 0.75);
    return task(end, 0, () => {});
  }
  // The bot's roll: the dice on the board are picked up off its side, then its throw comes in over its rail.
  async function toss(values, throwIn, quick, n = 2) {
    const t = gather(after(), false);
    task(t, 0, () => dice.forEach(d => { d.visible = false; d.scale.setScalar(1); }));
    const frames = (await Promise.race([throwIn, new Promise(r => setTimeout(() => r(null), 700))])) || quick();
    if (!alive) return null;
    const end = playThrow(frames, n === 2 ? [0, 1] : [1], values, Math.max(t, after()));
    free = end;
    return task(end, 0, () => {});
  }
  // The opening: one die each, yours from the cup into your half, the bot's tossed into its half, at once.
  async function opening(yours, theirs, mine, its, quickMine, quickIts) {
    const a = rollCup([yours], mine, quickMine, 1);
    const b = (async () => {
      await new Promise(r => setTimeout(r, calm ? 0 : 900));
      const fr = (await Promise.race([its, new Promise(r => setTimeout(() => r(null), 600))])) || quickIts();
      const t = Math.max(T, 0);
      return task(playThrow(fr, [1], [theirs], t), 0, () => {});
    })();
    await Promise.all([a, b]);
  }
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
  // Teal, with normal blending: additive teal on a bone point washes out to white.
  const glow = new THREE.MeshBasicMaterial({ color: LOOK.glow, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
  const edge = new THREE.MeshBasicMaterial({ color: 0x06140f, transparent: true, opacity: 0.5, depthWrite: false });
  const ringGeo = new THREE.RingGeometry(S.CR * 0.8, S.CR * 0.97, 56), haloGeo = new THREE.RingGeometry(S.CR + 0.0008, S.CR + 0.0042, 56);
  const lineGeo = new THREE.RingGeometry(S.CR + 0.0042, S.CR + 0.0054, 56), discGeo = new THREE.CircleGeometry(S.CR * 0.86, 56), rimGeo = new THREE.RingGeometry(S.CR * 0.86, S.CR * 1.0, 56);
  const marksGroup = new THREE.Group();
  scene.add(marksGroup);
  const flatMesh = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 3; return m; };
  const labels = new Map();
  // A number in a ring: teal for how far a move goes, purple (the hint's colour) for the order of the hint's moves.
  function label(text, tone = 'glow') {
    const key = `${tone}:${text}`;
    if (labels.has(key)) return labels.get(key);
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(5,12,10,.82)'; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fill();
    g.strokeStyle = LOOK[tone]; g.lineWidth = 6; g.stroke();
    g.fillStyle = '#e8fff9'; g.font = `700 ${text.length > 2 ? 40 : text.length > 1 ? 56 : 66}px 'JetBrains Mono', monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, 64, 68);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.SpriteMaterial({ map: t, depthTest: false, toneMapped: false });
    labels.set(key, m);
    return m;
  }
  let want = { movable: [], sel: null, targets: [], tray: false, hint: [] };
  // What to light: `movable` [index] your piles that can move (BAR for the bar), `sel` the picked one, `targets`
  // [{ to, text }] where it can land (OFF for the tray), `hint` [{ from, to }] the suggested moves in order.
  function light(w) { want = { ...want, ...w }; marks(); }
  const topOf = (side, idx) => { const p = piles[side][idx]; return p[p.length - 1]; };
  const trays = [];
  function marks() {
    marksGroup.clear();
    trays.splice(0).forEach(g => g.dispose());
    dirty = true;
    const { movable, sel, targets, hint } = want;
    for (const idx of movable) {
      const c = topOf(0, idx);
      if (!c) continue;
      const g = new THREE.Group(), on = idx === sel;
      g.add(flatMesh(ringGeo, glow, S.CT + 0.0005), flatMesh(haloGeo, glow, S.FIELD - c.position.y + 0.0004), flatMesh(lineGeo, edge, S.FIELD - c.position.y + 0.0003));
      g.position.copy(c.position);
      g.scale.setScalar(on ? 1.12 : 1);
      marksGroup.add(g);
    }
    for (const t of targets) {
      const g = new THREE.Group();
      if (t.to === OFF) {
        const tray = new THREE.Mesh(new THREE.PlaneGeometry(S.TRAY - 0.004, S.FY - 0.01), glow);
        tray.rotation.x = -Math.PI / 2; tray.renderOrder = 3;
        g.add(tray);
        g.position.set(S.TRAY_X, S.FIELD + 0.0006, S.FY / 2);
        trays.push(tray.geometry);
      } else {
        const p = at(0, t.to, t.hit ? 0 : piles[0][t.to].length);
        const disc = flatMesh(discGeo, glow), rim = flatMesh(rimGeo, glow, 0.0002), line = flatMesh(lineGeo, edge, 0.0001);
        g.add(disc, rim, line);
        g.position.set(p.x, (t.hit ? p.y + S.CT : p.y) + 0.0006, p.z);
        if (t.on) g.scale.setScalar(1.2);
      }
      if (t.text) {
        const s = new THREE.Sprite(label(t.text));
        s.scale.setScalar(0.022); s.renderOrder = 5;
        s.position.set(0, 0.03, 0);
        if (t.to === OFF) s.position.set(0, 0.03, -S.FY / 2 + 0.03);
        g.add(s);
      }
      marksGroup.add(g);
    }
    // The hint: each suggested landing shows a ghost checker with its number in the order to play.
    hint.forEach((h, i) => {
      const g = new THREE.Group();
      const ghost = new THREE.Mesh(discGeo, ghostMat);
      ghost.rotation.x = -Math.PI / 2;
      const s = new THREE.Sprite(label(String(i + 1), 'hint'));
      // Beside the ghost, clear of a distance label above the same point.
      s.scale.setScalar(0.018); s.position.set(0.017, 0.024, 0); s.renderOrder = 5;
      g.add(ghost, s);
      const p = h.to === OFF ? V(S.TRAY_X, S.FIELD + 0.002, S.FY * 0.6) : at(0, h.to, piles[0][h.to].length + hint.slice(0, i).filter(x => x.to === h.to).length);
      g.position.set(p.x, p.y + 0.0008, p.z);
      marksGroup.add(g);
    });
  }
  const ghostMat = new THREE.MeshBasicMaterial({ color: LOOK.hint, transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false });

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
  let held = null;
  const liftY = S.TOP + 0.012, plane = new THREE.Plane(V(0, 1, 0), -liftY), hitP = V();
  function hold(idx) {
    const c = topOf(0, idx);
    held = c ? { c, home: c.position.clone() } : null;
    return !!held;
  }
  function follow(x, y) {
    if (!held) return;
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane, hitP)) return;
    held.c.position.set(Math.max(-S.L / 2, Math.min(S.L / 2, hitP.x)), liftY, Math.max(-S.W / 2, Math.min(S.W / 2, hitP.z)));
    dirty = shadowsDirty = true;
  }
  // `moved`: it was played from where it hangs (its hop starts there); otherwise it settles back on its pile.
  function letGo(moved) {
    if (!held) return;
    const { c, home } = held, p0 = c.position.clone();
    held = null;
    if (!moved) task(T, calm ? 0.01 : 0.18, u => { c.position.lerpVectors(p0, home, ease(u)); shadowsDirty = true; });
  }

  // ---------- where things are on the screen ----------
  const scr = V();
  function screenOf(x, y, z) {
    scr.set(x, y, z).project(camera);
    return [Math.round(((scr.x + 1) / 2) * innerWidth), Math.round(((1 - scr.y) / 2) * innerHeight)];
  }
  // Each of your points (its top checker, or its middle when empty), your bar, the tray; and where each point's
  // number sits, just outside the board's edge.
  function spots() {
    const top = (side, i) => piles[side][i][piles[side][i].length - 1];
    const points = [], labels = [];
    for (let i = 0; i < 24; i++) {
      const [x, e] = column(i), c = top(0, i) || top(1, 23 - i);
      points.push(c ? screenOf(c.position.x, c.position.y + S.CT, c.position.z) : screenOf(x, S.FIELD, e * (S.FY - S.PLEN / 2)));
      labels.push(screenOf(x, S.TOP, e * (S.W / 2 + 0.017)));
    }
    const b = top(0, BAR);
    return { points, labels, bar: b ? screenOf(b.position.x, b.position.y + S.CT, b.position.z) : screenOf(0, S.TOP, 0.06), off: screenOf(S.TRAY_X, S.FIELD, S.FY / 2) };
  }

  // ---------- the camera ----------
  const tableQ = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), TABLE.yaw), tableP = V(...TABLE.at);
  let shape = null;
  // Seats the camera so the whole board (and the cup beside it) fills `free` ({ left, top, right, bottom }, screen
  // pixels), the room drawn behind from the same place. Tall spaces look straight down on the board turned a quarter.
  function fit(free) {
    const W = innerWidth, H = innerHeight, fw = Math.max(80, free.right - free.left), fh = Math.max(80, free.bottom - free.top);
    const tall = fh > fw * 1.08;
    shape = tall ? 'top' : 'seat';
    const view = VIEWS[shape], fov = view.fov;
    camera.aspect = W / H; camera.fov = fov;
    const dir = tall ? V(-Math.cos(view.pitch), -Math.sin(view.pitch), 0) : V(0, -Math.sin(view.pitch), -Math.cos(view.pitch));
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), dir, V(0, 1, 0)));
    const centre = V(0, S.TOP / 2, tall ? 0 : 0.03);
    const pts = [];
    for (const x of [-S.L / 2, S.L / 2]) for (const z of [-S.W / 2, S.W / 2]) for (const y of [0, S.TOP]) pts.push(V(x, y, z));
    // Seen from the seat the cup stands in view beside the board; from above it may sit under the buttons.
    if (!tall) for (const a of [0, Math.PI / 2, Math.PI, 1.5 * Math.PI]) pts.push(V(CUP.rest[0] + Math.cos(a) * CUP.r, CUP.h, CUP.rest[2] + Math.sin(a) * CUP.r));
    const inv = q.clone().invert(), th = Math.tan((fov * Math.PI) / 360);
    const box = d => {
      const eye = centre.clone().addScaledVector(dir, -d);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of pts) {
        const v = p.clone().sub(eye).applyQuaternion(inv), z = -v.z;
        const sx = (v.x / z / (th * camera.aspect)) * W / 2, sy = -(v.y / z / th) * H / 2;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      return { eye, x0, x1, y0, y1 };
    };
    let lo = 0.3, hi = 6;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2, b = box(mid); if (b.x1 - b.x0 <= fw * view.fill && b.y1 - b.y0 <= fh * view.fill) hi = mid; else lo = mid; }
    const b = box(hi);
    const sx = (free.left + free.right) / 2 - W / 2 - (b.x0 + b.x1) / 2, sy = (free.top + free.bottom) / 2 - H / 2 - (b.y0 + b.y1) / 2;
    camera.position.copy(b.eye); camera.quaternion.copy(q);
    camera.setViewOffset(W, H, -sx, -sy, W, H);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    renderer.setSize(W, H, false);
    dirty = true;
    if (room) {
      const position = b.eye.clone().applyQuaternion(tableQ).add(tableP), quaternion = tableQ.clone().multiply(q);
      room.show({ position: position.toArray(), quaternion: quaternion.toArray(), fov, offset: [-sx, -sy] });
    }
    return shape;
  }

  // ---------- the win: the tray's row ripples and a warm glint runs along the frame ----------
  function cheer(side) {
    const t = after(0.25);
    off[side].forEach((k, j) => { const y0 = k.position.y; task(t + j * 0.05, 0.3, u => { k.position.y = y0 + Math.sin(Math.PI * u) * 0.005; shadowsDirty = true; }); });
    if (!calm) task(t + 0.15, 1.4, u => { glint.intensity = Math.sin(Math.PI * u) * 0.8; glint.position.set(-S.L / 2 + S.L * ease(u), S.TOP + 0.05, (side ? -1 : 1) * (S.W / 2 - 0.01)); });
    return task(t + 1.6, 0, () => {});
  }

  // ---------- each side's checker, drawn on its own, for the cards ----------
  function swatch(side) {
    const size = 96, target = new THREE.WebGLRenderTarget(size, size, { samples: 4, colorSpace: THREE.SRGBColorSpace });
    const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.01, 2), c = checker(side);
    c.rotation.set(0, 0.4, 0);
    s.add(c, hemi.clone(), key.clone());
    s.environment = scene.environment; s.environmentIntensity = scene.environmentIntensity;
    cam.position.set(0, 0.12, 0.07); cam.lookAt(0, S.CT / 2, 0);
    renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, cam); renderer.setRenderTarget(null);
    const px = new Uint8Array(size * size * 4);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, px);
    target.dispose();
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const img = cv.getContext('2d').createImageData(size, size);
    for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    cv.getContext('2d').putImageData(img, 0, 0);
    return cv.toDataURL();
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
      glow.opacity = k; ghostMat.opacity = calm ? 0.45 : 0.3 + 0.2 * Math.sin(now / 300);
    }
    if (moving || pulsing || dirty) {
      if (shadowsDirty || moving) { renderer.shadowMap.needsUpdate = true; shadowsDirty = false; }
      renderer.render(scene, camera);
      dirty = false;
    }
    raf = requestAnimationFrame(frame);
  }
  // Every shader built before the first frame, off the page's main work where the browser can.
  if (renderer.compileAsync) await renderer.compileAsync(scene, camera); else renderer.compile(scene, camera);
  if (!alive) return null;
  raf = requestAnimationFrame(frame);

  return {
    place, move, light, pick, hold, follow, letGo, spots, fit, cheer, rollCup, toss, opening, shrug, used, swatch,
    get busy() { return tasks.length > 0 || free > T; },
    get shape() { return shape; },
    // The dice off the board (a new game).
    clearDice() { dice.forEach(d => { d.visible = false; }); dirty = shadowsDirty = true; },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      tasks.length = 0;
      built.dispose();
      for (const z of zones) z.geometry.dispose();
      for (const m of labels.values()) { m.map.dispose(); m.dispose(); }
      [ringGeo, haloGeo, lineGeo, discGeo, rimGeo, tableGeo].forEach(g => g.dispose());
      [glow, edge, ghostMat, tableMat, zoneMat, dimDie].forEach(m => m.dispose());
      scene.environment?.dispose();
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
