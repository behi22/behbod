import { BUILD, STAIRS, TREAD, NEAR, gaitAt, onStairs, strides, spring, treadPlace, onTread, push, brake, side, bend } from './pure/petgait.js';
import { smoothPath, speedOn, wrap, headingTo } from './pure/petpath.js';
import { makePaws, footing } from './pure/petstep.js';
import { planJump } from './pure/petjump.js';
import { brink } from './pure/brink.js';
import { meets, lane, past } from './pure/petclear.js';

// How Pishi and Jessi get about: the one way each of them walks, turns, sits, lies down and plays a clip, wherever it
// is. creatures.js says what she does (a.route, a.speed, face(), rest(), play()); this moves her there as an animal
// would and leaves in `a.m` what her body (petbody.js) needs to draw it.
// How she stays is a.m.pose ('stand', 'sit', 'lie' or 'curl'), and a.m.way the clip that takes her from one to the next
// while she changes. `a.sitK` and `a.sleepK`, 0 to 1, are how far she sits and how far she is curled up asleep.
//   groundAt(x, z, feet): the floor's height. room(x, z, y, r, tall): whether a circle of r on the floor there is clear;
//   air(): the same for her way through the air in a jump. solid(x, y, z, r): the boxes near her, for her tail.
//   others(): who else is about, me and BH-22, as { x, y, z, vx, vz, r }, r from their middle to their side (the two pets
//   know of each other).
// TUCK: how far under her she sets her hind paws while she turns between two jumps.
// The pose she passes through next on her way from one to another.
const NEXT = { stand: { sit: 'sit', lie: 'lie', curl: 'lie' }, sit: { stand: 'stand', lie: 'lie', curl: 'lie' }, lie: { stand: 'stand', sit: 'sit', curl: 'curl' }, curl: { stand: 'lie', sit: 'lie', lie: 'lie' } };
const G = 9.8, TUCK = 0.07, LEVEL = [0, 0], ease = (dt, k) => 1 - Math.exp(-dt * k), ease01 = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };

export function makeMoves({ groundAt, room = () => true, air = room, solid = () => [], others = () => [] }) {
  const pets = [];
  const s0 = { x: 0, z: 0, th: 0, k: 0 }, s1 = { x: 0, z: 0, th: 0, k: 0 };

  function join(a, kind) {
    const gait = gaitAt(BUILD[kind], 0, [1, 0, 0]);
    gait.floor = (x, z, y) => groundAt(x, z, y + 0.02);
    a.m = {
      kind, build: BUILD[kind], paws: makePaws(), gait, mix: [1, 0, 0],
      mode: 'rest', path: null, s: 0, v: 0, speedAt: null, route: null, top: 0, stopping: false,
      // `perched`, 0 to 1: how far she sits hunched on something small, her tail hanging down behind, `aside` to her left.
      // The hips' and the chest's headings, the floor under each, how she leans into a bend, how much she is walking
      // (0 to 1), and whether a paw is on its way.
      hips: a.facing, chest: a.facing, hipsY: a.pos.y, chestY: a.pos.y, roll: 0, ahead: 0, k: 0, busy: false, stepping: true,
      // What is left of the last pose where one way of moving hands over to the next, fading out.
      left: { x: 0, z: 0, hips: 0, chest: 0, hipsY: 0, chestY: 0 },
      goal: null, turnV: 0, pivot: [0, 0], onPaw: null, jump: null, pitch: 0, flex: 0, nod: 0, toNod: 0, clips: null, clip: null, past: null, overs: [], look: null, lookAt: 0, looked: null, want: 'stand', pose: 'stand', way: null, down: 0, below: 0, t: 0,
      px: a.pos.x, py: a.pos.y, pz: a.pos.z, at: [a.pos.x, a.pos.z], was: null, toRoll: 0, toAhead: 0, steep: false, offTo: false, low: [0, 0], hop: [0, 0], edges: [], onStairs: 0, turned: null, pts: [], cap: Infinity, mindIn: 0, wait: null, level: null, tries: 0, dash: null, givesWay: null, hurry: 0, roundAt: -9, first: 0, tail: 0, tailTo: 0, tailIn: 0, solid: [], perched: 0, aside: 0, asideAt: -9,
    };
    // On stairs a paw is let go once its leg has run out: her body has climbed away from it, or gone on down ahead of it.
    gait.short = (i, p) => {
      const { mode, steep, build: b, chestY, hipsY, hop } = a.m, hind = i > 1 ? 1 : 0;
      if (!steep || mode !== 'walk') return false;
      const back = (a.pos.x - p.x) * Math.sin(a.facing) + (a.pos.z - p.z) * Math.cos(a.facing) + (hind ? -b.hips : b.chest);
      return Math.hypot(back, b.high + (hind ? hipsY + hop[0] : chestY + hop[1]) - p.y) > b.reach[back > 0 ? 1 : 0][hind] + 0.01;
    };
    stand(a); pets.push(a);
  }
  // Down on all fours where she is, as if she had always stood there.
  function stand(a) {
    const m = a.m;
    m.jump = null; m.pitch = m.flex = 0; a.riding = null;
    m.mode = 'rest'; m.path = null; m.v = 0; m.route = null; m.goal = null; m.turnV = 0; m.stopping = false; m.busy = false;
    m.px = a.pos.x; m.py = a.pos.y; m.pz = a.pos.z;
    m.hips = m.chest = a.facing; m.hipsY = m.chestY = a.pos.y; m.roll = 0; m.was = null; m.at = [a.pos.x, a.pos.z];
    for (const k in m.left) m.left[k] = 0;
    m.paws.set((i, h) => place(a, i, a.pos.x, a.pos.z, a.facing, a.facing, a.facing, h));
  }
  // Where paw i belongs with her middle at x, z: heading th, hips and chest turned to `hips` and `chest`.
  function place(a, i, x, z, th, hips, chest, h) {
    const b = a.m.build, front = i < 2, [lx, lz] = b.stance[i], j = front ? b.chest : -b.hips, y = front ? chest : hips;
    const px = x + Math.sin(th) * j, pz = z + Math.cos(th) * j, d = lz - j + (front || !a.hop?.tight ? 0 : TUCK);
    h.x = px + Math.sin(y) * d + Math.cos(y) * lx; h.z = pz + Math.cos(y) * d - Math.sin(y) * lx; h.yaw = y;
    h.y = sole(h, floor(a, h.x, h.z));
    return h;
  }
  // Where a rug's edge slopes up, a paw stands on what is highest under its toes and its heel.
  function sole({ x, z, yaw }, y) {
    let top = y;
    for (const d of [0.024, -0.02]) { const f = groundAt(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, y + 0.02); if (f > top && f < y + 0.02) top = f; }
    return top;
  }
  // The floor for her paws: a shelf or a seat she is up on is level all round; a drop or a rise too far to reach from
  // where she stands is an edge, and the paw stays at her own floor.
  function floor(a, x, z) {
    if (!a.onFloor) return a.pos.y;
    const y = groundAt(x, z, a.pos.y + 0.06);
    return Math.abs(y - a.pos.y) > 0.24 ? a.pos.y : y;
  }

  // ---------- walking ----------
  function begin(a) {
    const m = a.m, pts = a.route.map(p => ({ x: p.x, z: p.z })), end = pts[pts.length - 1];
    if (m.route !== a.route) m.first = 0;
    m.route = a.route; m.stopping = false; m.pts = pts; m.wait = null;
    if (a.route !== m.level) { m.level = null; m.tries = 0; }
    // Out of somebody's way she only goes for a moment: what she was asked for, a turn or a clip, waits until she is there.
    if (a.route !== m.givesWay) m.look = null;
    const dist = Math.hypot(end.x - a.pos.x, end.z - a.pos.z);
    if (pts.length === 1 && dist < 0.05) { arrive(a); return; }
    // The way it starts: a quarter of a metre along. Turning to it moves her a little, which must not bring a point back
    // that she has already left out, or she would turn to and fro for ever.
    while (m.first < pts.length - 1 && Math.hypot(pts[m.first].x - a.pos.x, pts[m.first].z - a.pos.z) < 0.25) m.first++;
    const way = headingTo(a.pos.x, a.pos.z, pts[m.first].x, pts[m.first].z), off = Math.abs(wrap(way - a.facing));
    // From standing, a sharp turn is stepped round first, and she walks off out of the end of it.
    if (m.v < 0.25 && off > 1.2 && !(m.mode === 'turn' && m.offTo)) { turnTo(a, way, true); return; }
    if (m.mode === 'turn' && off > 0.6) { m.goal = way; m.offTo = true; return; }
    const from = { x: a.pos.x, z: a.pos.z, th: a.facing, k: 0 }, most = m.dash === a.route ? Math.max(a.speed, m.hurry) : a.speed;
    let path = null;
    const behind = m.path && m.mode === 'walk' ? { path: m.path, s: m.s } : null;
    if (behind) { m.path.at(m.s, s0); from.k = s0.k; from.th = a.facing + wrap(s0.th - a.facing); }
    for (const f of [1, 0.7, 0.45, 0.3]) {
      path = smoothPath(pts, from, Math.max(0.12, bend(most) * f), behind);
      if (path && clearWay(a, path, m.build.wide)) break;
      path = null;
    }
    // No room for an arc: she stops, squares up to it on the spot, then straight along the route's own lines.
    if (!path) {
      if (off > (m.v < 0.25 ? 0.12 : 0.4)) { if (m.v < 0.25) turnTo(a, way, true); else m.stopping = true; return; }
      // Its corners cut less and less, until she keeps clear of what stands beside them.
      const cut = [0.1, 0.06, 0.03].map(r => smoothPath(pts, { ...from, th: from.th + wrap(way - from.th), k: 0 }, r));
      path = cut.find(p => p && clearWay(a, p, m.build.wide)) || cut[0] || smoothPath([end], { ...from, th: headingTo(a.pos.x, a.pos.z, end.x, end.z), k: 0 }, 0.1);
      if (!path) { arrive(a); return; }
    }
    start(a, path, most);
  }
  // Whether the floor falls away within r of a place: the pit's edge, the studio's.
  const feet = (x, z, h) => groundAt(x, z, h + 0.02), edgeBy = (x, z, y, r) => brink(x, z, y, feet, r) > 0;
  // Level floor with room for her on it, clear of an edge.
  const fits = (x, z, y, r) => room(x, z, y, r) && Math.abs(groundAt(x, z, y + 0.06) - y) < 0.04 && !edgeBy(x, z, y, r);
  function clearWay(a, path, r) {
    let y = a.pos.y;
    for (let d = 0.08; d < path.length; d += 0.08) { path.at(d, s0); y = floorFrom(a, s0, y, false); if (!room(s0.x, s0.z, y, r) || edgeBy(s0.x, s0.z, y, r)) return false; }
    return true;
  }
  function start(a, path, most) {
    const m = a.m, fresh = m.mode !== 'walk';
    m.path = path; m.s = 0; m.top = most; m.cap = Infinity; m.mindIn = 0;
    // The floor along it, followed step by step (so a stair is climbed, not looked up at), and the same smoothed over a
    // tread, which is how her body rides over the stairs.
    const n = Math.round((path.length + 1.1) / 0.02), ys = new Float32Array(n + 1);
    let y = a.pos.y;
    const i0 = 35;
    for (let i = i0; i <= n; i++) { path.at((i - i0) * 0.02, s0); y = floorFrom(a, s0, y, (i - i0) * 0.02 > path.length); ys[i] = y; }
    y = ys[i0];
    for (let i = i0 - 1; i >= 0; i--) { path.at((i - i0) * 0.02, s0); y = floorFrom(a, s0, y, false); ys[i] = y; }
    const r = 7, sm = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) { let t = 0; for (let j = -r; j <= r; j++) t += ys[Math.min(n, Math.max(0, i + j))]; sm[i] = t / (2 * r + 1); }
    // And each edge with a slope to either side of it: what no part of her comes under.
    const rim = ys.map((y, i) => Math.max(y, ys[Math.max(0, i - 2)], ys[Math.min(n, i + 2)]));
    for (let i = 1; i <= n; i++) rim[i] = Math.max(rim[i], rim[i - 1] - 0.024);
    for (let i = n; i--;) rim[i] = Math.max(rim[i], rim[i + 1] - 0.024);
    const read = (arr, d) => { const f = Math.min(n, Math.max(0, d / 0.02 + i0)), i = Math.min(n - 1, Math.floor(f)); return arr[i] + (arr[i + 1] - arr[i]) * (f - i); };
    m.floorAt = d => ys[Math.min(n, Math.max(0, Math.round(d / 0.02) + i0))];
    m.rideAt = d => read(sm, d);
    m.rimAt = d => read(rim, d);
    // Where along the way each stair's edge is, whether it goes up (1) or down (-1), and the tread her stride keeps step
    // with: a deep one is taken in two.
    m.edges = [];
    for (let i = 0; i < n; i++) if (Math.abs(ys[i + 1] - ys[i]) > 0.1) m.edges.push({ d: (i - i0 + 0.5) * 0.02, up: Math.sign(ys[i + 1] - ys[i]) });
    m.edges.forEach((e, i) => {
      const gap = Math.min(...[m.edges[i - 1], m.edges[i + 1]].map(n => (n ? Math.abs(n.d - e.d) : Infinity)));
      e.tread = gap < 0.2 || gap > 0.56 ? TREAD : gap / Math.ceil(gap / 0.31);
      e.way = STAIRS[m.kind][e.up > 0 ? 'up' : 'down'];
    });
    m.steep = m.edges.length > 0;
    m.speedAt = paced(m, path, most);
    hand(a, 'walk');
    if (fresh) m.hop[0] = m.hop[1] = 0;
    if (fresh && !m.busy) {
      path.at(0.3, s0); m.paws.phase = first(s0.k);
      // With stairs close ahead: in step with them from the start.
      const e = m.edges.find(e => e.d > 0);
      if (e?.d < 0.9) { m.paws.phase = -strides(e.d, e.tread, m.build.gaits.walk[0]); if (e.d < NEAR) m.onStairs = 1; }
    }
  }
  // How fast she goes along it: over a step at a careful pace, slower down than up, and easing into it in time for her
  // paws to fall in with the treads.
  const careful = m => d => { let v = Infinity; for (const e of m.edges) if (d > e.d - 0.45 && d < e.d + 0.26) v = Math.min(v, e.up > 0 ? 0.5 : 0.36); return v; };
  const paced = (m, path, most) => speedOn(path, most, side(most), brake(most), careful(m));
  function floorFrom(a, p, y, past) {
    if (!a.onFloor) return a.pos.y;
    const g = groundAt(p.x, p.z, y + 0.02);
    return Math.abs(g - y) > (past ? 0.06 : 0.33) ? y : g;
  }
  function arrive(a) {
    const m = a.m, then = a.then;
    a.route = []; a.then = null; m.route = null; m.onPaw = null;
    if (m.mode === 'walk') hand(a, 'rest');
    then?.(true);
  }
  // The point in the stride she sets off from, all four down: the front paw on the side she turns to steps first.
  const first = left => (left > 0 ? 0 : 0.5);
  // One way of moving hands over to the next: what the pose jumps by is kept and fades.
  function hand(a, mode) {
    const m = a.m;
    if (m.mode === mode && mode !== 'walk') return;
    m.was = { x: a.pos.x, z: a.pos.z, hips: m.hips, chest: m.chest, hipsY: m.hipsY, chestY: m.chestY };
    m.mode = mode;
    // Off as she rises: the last of her getting up fades out under her first steps.
    if (mode !== 'rest' && m.way) { m.past = { name: m.way.name, t: m.way.t, w: 1 }; m.way = null; m.pose = 'stand'; settled(a); }
    if (mode === 'rest') { m.v = 0; m.at = [a.pos.x, a.pos.z]; }
  }
  function show(a, x, z, hips, chest, hipsY, chestY, dt) {
    const m = a.m, L = m.left, w = m.was;
    if (w) {
      L.x = w.x - x; L.z = w.z - z; L.hips = wrap(w.hips - hips); L.chest = wrap(w.chest - chest); L.hipsY = w.hipsY - hipsY; L.chestY = w.chestY - chestY;
      m.was = null;
    } else { const f = Math.exp(-dt * 9); for (const k in L) L[k] *= f; }
    a.pos.x = x + L.x; a.pos.z = z + L.z;
    m.hips = hips + L.hips; m.chest = m.hips + wrap(chest + L.chest - m.hips);
    m.hipsY = hipsY + L.hipsY; m.chestY = chestY + L.chestY;
    a.facing = m.hips + wrap(m.chest - m.hips) * 0.5;
    a.pos.y = a.onFloor ? (m.hipsY * m.build.chest + m.chestY * m.build.hips) / (m.build.chest + m.build.hips) : a.pos.y;
  }

  // ---------- turning where she stands ----------
  // Round to a heading in placed steps, chest first and the hips after it; `then` once she is square to it.
  function turnTo(a, th, offTo = false, then = null) {
    const m = a.m;
    m.goal = th; m.offTo = offTo; m.turned = then;
    if (m.mode !== 'turn') {
      m.turnV = 0;
      // She goes round a point a little behind her middle, over her hind legs.
      const d = a.onFloor ? 0.05 : 0;
      hand(a, 'turn');
      m.pivot = [a.pos.x - Math.sin(a.facing) * d, a.pos.z - Math.cos(a.facing) * d, d];
      if (!m.busy) m.paws.phase = first(wrap(th - a.facing));
      m.rawHips = m.hips; m.rawChest = m.chest;
    }
  }
  function turning(a, dt) {
    const m = a.m, most = m.build.spin, d = wrap(m.goal - m.rawChest);
    // The chest's turn builds, holds and slows to its mark; the hips follow, never bent past what her back allows.
    const want = Math.sign(d) * Math.min(most, Math.sqrt(2 * 9 * Math.abs(d)));
    m.turnV += Math.max(-9 * dt, Math.min(9 * dt, want - m.turnV));
    let step = m.turnV * dt;
    if (Math.abs(step) > Math.abs(d)) step = d;
    m.rawChest += step;
    const bent = wrap(m.rawChest - m.rawHips);
    m.rawHips += Math.abs(bent) > 0.6 + 1e-9 ? bent - Math.sign(bent) * 0.6 : Math.sign(bent) * Math.min(Math.abs(bent), most * 0.9 * dt, Math.abs(bent) * dt * 7 + 0.1 * dt);
    const th = m.rawHips + wrap(m.rawChest - m.rawHips) * 0.5;
    show(a, m.pivot[0] + Math.sin(th) * m.pivot[2], m.pivot[1] + Math.cos(th) * m.pivot[2], m.rawHips, m.rawChest, m.hipsY - m.left.hipsY, m.chestY - m.left.chestY, dt);
    const g = m.gait;
    gaitAt(m.build, 0, m.mix, g);
    g.rate = Math.max(1.4, Math.abs(m.turnV) / 1.15); g.eps = 0.012;
    m.busy = m.paws.step(dt, g, (i, t, h) => {
      const c = m.rawChest + Math.sign(d) * Math.min(Math.abs(wrap(m.goal - m.rawChest)), Math.abs(m.turnV) * t);
      const hp = m.rawHips + wrap(c - m.rawHips) * (1 - Math.exp(-t * 5)), f = hp + wrap(c - hp) * 0.5;
      place(a, i, m.pivot[0] + Math.sin(f) * m.pivot[2], m.pivot[1] + Math.cos(f) * m.pivot[2], f, hp, c, h);
    });
    const near = Math.abs(wrap(m.goal - m.rawChest)), done = near < 0.02 && Math.abs(wrap(m.rawChest - m.rawHips)) < 0.05;
    // Setting off: she need not finish the turn, the first steps of the way take up the rest.
    if (m.offTo && near < 0.5) { m.offTo = false; m.goal = null; const r = a.route; if (r.length) { begin(a); return; } }
    if (done) { const t = m.turned; m.goal = null; m.turned = null; hand(a, 'rest'); t?.(); }
  }

  // Along something she is already up on, level with where she stands: `onPaw(p)` as each front paw comes down.
  function along(a, to, onPaw, then = null) {
    a.route = [{ x: to.x, z: to.z }]; a.pending = null; a.then = then; a.m.onPaw = onPaw;
  }

  // ---------- jumping ----------
  // To the spot `to`, up, down or across: she gets up, squares to it, looks, and goes. `then` is called once she stands
  // there. A jump asked for while she is in the air follows the landing. `next`: the spots she goes on to from there, in
  // one flow: she turns to the next one in the air, and lands gathered for it. `to.mount`: it is no floor but BH-22's top
  // (ride.js), with a place for each of her paws, paws(i, out), and it carries her (`a.riding`) from when they are down on it until
  // she springs off it again, once it stands still(). `a.hop.mount`: she is on her way up on it, or down from it.
  function jump(a, to, then = null, next = []) {
    a.route = []; a.pending = null;
    a.hop = { b: { x: to.x, y: to.y, z: to.z, mount: to.mount }, then, next, mount: to.mount || a.riding }; a.m.look = null;
  }
  const SQUARE = 0.35, FLOW = 0.9, spot = { x: 0, z: 0, yaw: 0, y: 0 };
  const heading = (p, q, or) => (Math.hypot(q.x - p.x, q.z - p.z) > 0.03 ? headingTo(p.x, p.z, q.x, q.z) : or);
  // Each paw down and close enough to its place to spring from.
  function set(a) { return a.m.paws.paws.every((p, i) => { place(a, i, a.pos.x, a.pos.z, a.facing, a.m.hips, a.m.chest, spot); return p.down && Math.hypot(p.x - spot.x, p.z - spot.z) < 0.03; }); }
  // From standing, or (`from`) from the bottom of the landing at `at`.
  function leap(a, at = a.pos, from = null) {
    const m = a.m, { b, next } = a.hop, far = Math.hypot(b.x - at.x, b.z - at.z), th = heading(at, b, a.facing);
    if (Math.abs(wrap(th - a.facing)) > (a.riding ? Math.PI : from ? FLOW : SQUARE)) { if (!from) turnTo(a, th); return; }
    const rise = b.y - at.y;
    if (from) { const sx = Math.sin(th), sz = Math.cos(th), dx = a.pos.x - at.x, dz = a.pos.z - at.z; from = { s: dx * sx + dz * sz, w: dx * sz - dz * sx, y: a.pos.y - at.y, pitch: m.pitch, flex: m.flex }; }
    // As low over the edge and as straight as goes: higher, or swinging out, only where something is in the way.
    let plan = null, clear = false;
    search: for (const out of [0, 0.08, -0.08, 0.15, -0.15, 0.22, -0.22, 0.3, -0.3]) for (const over of [0, 0.08, 0.2]) { const p = planJump(m.build, far, rise, over, out, from); plan ||= p; if (open(at, m.build, p, th)) { plan = p; clear = true; break search; } }
    // The way she will go on, and how much of the turn to it she makes in the air.
    const on = next[0], turn = on ? wrap(heading(b, on, th) - th) : 0;
    m.jump = {
      plan, clear, hop: a.hop, t: 0, x: at.x, z: at.z, y: at.y, th, hips: wrap(m.hips - th), chest: wrap(m.chest - th),
      turn: Math.max(-FLOW, Math.min(FLOW, turn)), left: turn, on: on ? Math.atan2(on.y - b.y, Math.hypot(on.x - b.x, on.z - b.z)) : null, tail: a.riding ? b.y : from ? m.jump.tail : at.y,
      // Where each paw stands now, off the place the plan gives it.
      paws: m.paws.paws.map((p, i) => { const [lx, lz] = m.build.stance[i], sx = Math.sin(th), sz = Math.cos(th); return { x: p.x - (at.x + sx * lz + sz * lx), y: a.riding ? p.y - at.y : 0, z: p.z - (at.z + sz * lz - sx * lx), yaw: wrap(p.yaw - th) }; }),
      low: a.riding || b.mount ? Math.min(at.y, b.y) : null,
    };
    hand(a, 'jump'); m.was = null; for (const k in m.left) m.left[k] = 0;
    a.onFloor = false; m.stepping = true;
  }
  const J = { s: 0, y: 0, pitch: 0, flex: 0, w: 0 }, Q = { s: 0, y: 0, w: 0, down: true };
  // Whether her body, hips to chest, meets nothing on its way through the air.
  function open(from, b, plan, th) {
    const sx = Math.sin(th), sz = Math.cos(th);
    for (let t = plan.off; t < plan.on; t += 0.03) {
      plan.at(t, J);
      for (const d of [-0.15, 0, 0.15]) {
        const s = J.s + d * Math.cos(J.pitch), y = from.y + J.y + b.high * 0.9 + d * Math.sin(J.pitch);
        if (!air(from.x + sx * s + sz * J.w, from.z + sz * s - sx * J.w, y - 0.06, 0.06, 0.12)) return false;
      }
    }
    return true;
  }
  function jumping(a, dt) {
    const m = a.m, j = m.jump, P = j.plan;
    j.t = Math.min(P.end, j.t + dt);
    P.at(j.t, J);
    const sx = Math.sin(j.th), sz = Math.cos(j.th), left = 1 - ease01(j.t / P.off);
    // Round to the way she goes on in the air: her chest first, her hind end swinging round after it.
    const c = j.turn * ease01((j.t - P.off) / P.air), hp = j.turn * ease01((j.t - P.off - P.air * 0.35) / (P.hind - P.off - P.air * 0.35));
    m.chest = j.th + j.chest * left + c; m.hips = j.th + j.hips * left + hp; a.facing = m.hips + wrap(m.chest - m.hips) * 0.5;
    a.pos.x = j.x + sx * J.s + sz * J.w; a.pos.z = j.z + sz * J.s - sx * J.w; a.pos.y = j.y + J.y;
    m.pitch = J.pitch; m.flex = J.flex; m.hipsY = m.chestY = a.pos.y;
    // The floor her tail keeps above: what she leaves, until her hind paws are down on something higher; falling, it
    // comes down with her.
    const { y: to, mount } = j.hop.b, lies = j.low ?? (j.t > (to < j.y ? P.off : P.hind) ? to : j.y);
    if (lies < j.tail) j.tail = Math.max(lies, Math.min(j.tail, a.pos.y)); else j.tail += (lies - j.tail) * ease(dt, 12);
    m.below = a.pos.y - j.tail;
    // Her eyes, whichever way her body tips: on where she is going as she springs, never lower than straight on while she
    // is near a floor, so her head is up before her front paws touch; then on where she goes on to.
    const aim = tilt => Math.max(-0.7, Math.min(0.8, tilt * 0.7)), low = Math.max(aim(P.slope), -0.12), on = j.on === null ? 0 : Math.max(aim(j.on), -0.12);
    const out = ease01((j.t - P.set) / 0.12), home = ease01((j.t - P.off - P.air * 0.25) / (P.air * 0.45));
    m.toNod = low + (aim(P.slope) - low) * out + (on - aim(P.slope)) * home - J.pitch * (0.8 + 0.3 * home);
    if (j.on !== null) m.toAhead = Math.max(-0.7, Math.min(0.7, wrap(j.left - c))) * home;
    m.paws.paws.forEach((p, i) => {
      P.paw(i, j.t, Q);
      const [bx, bz] = m.build.stance[i], lx = bx + Q.w, was = p.down, o = j.paws[i], f = 1 - Q.off, ct = Math.cos(j.turn) - 1, st = Math.sin(j.turn);
      // Its own place until it lifts; the landing's, round the spot she lands on by the turn she made.
      const ds = (bz * ct - bx * st) * Q.on, dw = (bx * ct + bz * st) * Q.on;
      p.x = j.x + sx * (Q.s + ds) + sz * (lx + dw) + o.x * f; p.z = j.z + sz * (Q.s + ds) - sx * (lx + dw) + o.z * f; p.y = j.y + Q.y + o.y * f;
      p.yaw = j.th + o.yaw * f + j.turn * Q.on;
      if (mount && Q.on) { mount.paws(i, spot); for (const k of ['x', 'y', 'z']) p[k] += (spot[k] - p[k]) * Q.on; p.yaw += wrap(spot.yaw - p.yaw) * Q.on; }
      p.down = Q.down; p.s = 0; p.landed = Q.down && !was;
    });
    if (j.t > P.off) a.riding = null;
    // Down on BH-22: from here on it has her.
    if (mount && j.t > P.on && m.paws.paws.every(p => p.down)) {
      const mine = a.hop === j.hop;
      a.riding = mount; m.jump = null; m.mode = 'rest';
      if (mine) { a.hop = null; j.hop.then?.(); }
      return;
    }
    // Down, and gathered: on to the next, if that is still what she is about.
    if (j.t >= P.load && a.hop === j.hop && j.hop.next.length) {
      const [to, ...next] = j.hop.next, was = m.jump;
      a.hop = { b: { x: to.x, y: to.y, z: to.z }, then: j.hop.then, next };
      leap(a, j.hop.b, true);
      if (m.jump !== was) return;
      // Too far round for that: she turns as she comes up out of the landing.
      const low = a.pos.y, flex = m.flex;
      a.pos.x = j.hop.b.x; a.pos.y = j.hop.b.y; a.pos.z = j.hop.b.z;
      stand(a); m.left.hipsY = m.left.chestY = low - a.pos.y; m.flex = flex;
      show(a, a.pos.x, a.pos.z, a.facing, a.facing, a.pos.y, a.pos.y, 0);
      // Turning on a small place, her hind paws stand close up to her front ones.
      a.hop.tight = true;
      return;
    }
    if (j.t < P.end) return;
    a.pos.x = j.hop.b.x; a.pos.y = j.hop.b.y; a.pos.z = j.hop.b.z;
    const mine = a.hop === j.hop;
    if (mine) a.hop = null;
    stand(a);
    if (mine) j.hop.then?.();
  }

  // ---------- keeping clear of the others ----------
  // Whoever is about on her floor: me, BH-22, and the other pet (her hips and her chest; curled up, one round thing). Two
  // pets on their way at once: the one who came to live here later minds the other. `a.touch`: she means to come close.
  const who = [];
  function about(a) {
    who.length = 0;
    if (!a.touch) for (const o of others()) if (Math.abs(o.y - a.pos.y) < 0.4) who.push(o);
    for (const o of pets) {
      const m = o.m;
      if (o === a || !o.onFloor || Math.abs(o.pos.y - a.pos.y) > 0.4 || (m.v > 0.12 && pets.indexOf(o) > pets.indexOf(a))) continue;
      const sin = Math.sin(o.facing), cos = Math.cos(o.facing), vx = sin * m.v, vz = cos * m.v;
      if (o.sleepK > 0.5) who.push({ x: o.pos.x, z: o.pos.z, vx, vz, r: 0.17 });
      else for (const d of [m.build.chest, -m.build.hips]) who.push({ x: o.pos.x + sin * d, z: o.pos.z + cos * d, vx, vz, r: m.build.wide });
    }
    return who;
  }
  const still = o => Math.hypot(o.vx, o.vz) < 0.12;
  const wide = (a, o) => a.m.build.wide + o.r + 0.05;
  // The first of them she would walk into, going on along `path` from `s`: { o, d, t }, how far on and how soon.
  function inWay(a, path, s, v) {
    let hit = null;
    for (const o of about(a)) { const at = meets(path, s, v, a.m.build, o, wide(a, o)); if (at && (!hit || at.t < hit.t)) hit = { o, ...at }; }
    return hit;
  }
  // As she walks: round whoever stands in her way or comes straight at her; for whoever crosses it she slows down, and
  // stops short of where they will walk, unless she is there already: then on, and out of it.
  function mind(a) {
    const m = a.m, hit = m.onPaw || !a.onFloor || (m.dash && m.t < m.asideAt) ? null : inWay(a, m.path, m.s, Math.max(m.v, 0.4, m.top * 0.9));
    m.cap = Infinity;
    if (!hit) { if (m.dash && m.t - m.roundAt > 0.8 && m.t > m.asideAt) m.dash = null; return; }
    const { o, d, t } = hit, v = Math.hypot(o.vx, o.vz);
    m.path.at(m.s + d, s0);
    const along = v < 0.12 ? -1 : (o.vx * Math.sin(s0.th) + o.vz * Math.cos(s0.th)) / v;
    if (along < -0.6 && a.route !== m.level && round(a, { x: o.x + o.vx * t, z: o.z + o.vz * t, r: o.r }, s0.th, ahead(a), o)) { if (v > 0.12) { m.dash = a.route; m.hurry = 1.3; } return; }
    if (along < -0.6 && v > 0.12 && m.t - m.roundAt < 0.9) return;
    const free = along > 0.6 || v < 0.12 ? d : lane(m.path, m.s, m.build, o, wide(a, o), d);
    if (free > 0.02 || along < -0.6) m.cap = Math.sqrt(2 * brake(m.top) * Math.max(0, free - 0.08));
  }
  // What is left of the points she was sent along.
  function ahead(a) {
    const m = a.m, P = m.path;
    let d = 0;
    const far = m.pts.map(p => { let best = Infinity, at = d; for (let s = d; s <= P.length; s += 0.05) { P.at(s, s1); const q = Math.hypot(s1.x - p.x, s1.z - p.z); if (q < best) { best = q; at = s; } } return (d = at); });
    return m.pts.filter((p, i) => i === m.pts.length - 1 || far[i] > m.s + 0.1);
  }
  function straight(p, q, free) {
    const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.08);
    for (let i = 1; i <= n; i++) if (!free({ x: p.x + (q.x - p.x) * i / n, z: p.z + (q.z - p.z) * i / n })) return false;
    return true;
  }
  // A new way in place of the one she is on: still only out of somebody's way, if that was.
  function reroute(a, way) { if (a.route === a.m.givesWay) a.m.givesWay = way; a.route = way; }
  // A new way past someone (`by`) who stands at o, or will be there, on her way along `pts` with the heading `th`. False:
  // none, or they are where she is going.
  function round(a, o, th, pts, by = o) {
    const m = a.m, b = m.build, off = wide(a, o) + 0.08, end = pts[pts.length - 1], sin = Math.sin(th), cos = Math.cos(th);
    if (m.t - m.roundAt < 0.7 || (by === o && Math.hypot(end.x - o.x, end.z - o.z) < off)) return false;
    const on = p => (p.x - o.x) * sin + (p.z - o.z) * cos, rest = pts.slice(pts.findIndex(p => p === end || (on(p) > off * 0.6 && Math.hypot(p.x - o.x, p.z - o.z) > off)));
    const free = q => fits(q.x, q.z, a.pos.y, b.wide) && who.every(w => w === by || Math.hypot(w.x - q.x, w.z - q.z) > b.wide + w.r);
    const near = (a.pos.x - o.x) * cos - (a.pos.z - o.z) * sin > 0.03 ? 1 : -1;
    for (const s of [near, -near]) {
      const way = [...past(o, th, off, s).filter(p => (p.x - a.pos.x) * sin + (p.z - a.pos.z) * cos > 0.05), ...rest];
      let p = a.pos, clear = true;
      for (const q of way.slice(0, 3)) { clear &&= straight(p, q, free); p = q; }
      if (clear) { reroute(a, way); m.roundAt = m.t; return true; }
    }
    return false;
  }
  // Her tail (a cat's trails 30 cm behind her) swings to the side there is room on, off a wall or a table's leg.
  const SWINGS = [0, 0.4, 0.8, 1.2, 1.6];
  function tail(a, dt) {
    const m = a.m, b = m.build, from = b.hips + 0.1;
    if (b.rump < from + 0.2 || !a.onFloor) { m.tailTo = 0; } else if ((m.tailIn -= dt) < 0) {
      m.tailIn = 0.12;
      const bx = a.pos.x - Math.sin(m.hips) * from, bz = a.pos.z - Math.cos(m.hips) * from, last = Math.sign(m.tailTo) || 1;
      const free = t => { for (let d = 0.08; d <= b.rump - from + 0.02; d += 0.08) if (!room(bx - Math.sin(m.hips + t) * d, bz - Math.cos(m.hips + t) * d, a.pos.y, 0.025, 0.25)) return false; return true; };
      find: for (const t of SWINGS) for (const s of [last, -last]) if (free(t * s)) { m.tailTo = t * s; break find; }
    }
    m.tail += (m.tailTo - m.tail) * ease(dt, 6);
    m.solid = solid(a.pos.x, a.pos.y, a.pos.z, b.rump + 0.1);
  }
  // Stopped short of someone: she waits with the rest of her way, looking at them, and goes on once it is free; after
  // seven seconds she gives it up. Only going off a step, she gives that up at once, and does there what she was about to.
  function hold(a) {
    const m = a.m;
    if (a.route === m.level) { a.route = []; m.route = null; m.tries = 3; m.cap = Infinity; hand(a, 'rest'); return; }
    reroute(a, ahead(a)); m.route = a.route; m.wait = { t: 0, next: 0, o: null }; m.cap = Infinity;
    hand(a, 'rest');
  }
  const line = { length: 0, x: 0, z: 0, th: 0, at(d, out) { out.x = this.x + Math.sin(this.th) * d; out.z = this.z + Math.cos(this.th) * d; out.th = this.th; } };
  function waiting(a, dt) {
    const m = a.m, w = m.wait;
    if (a.route !== m.route || !a.route.length || a.hop) { m.wait = null; return; }
    if (m.heed) return;
    w.t += dt;
    if ((w.next -= dt) < 0) {
      w.next = 0.12;
      const p = a.route[0]; line.x = a.pos.x; line.z = a.pos.z; line.length = Math.hypot(p.x - line.x, p.z - line.z); line.th = headingTo(line.x, line.z, p.x, p.z);
      const hit = inWay(a, line, 0, 0.5);
      w.o = hit?.o;
      if (!hit || (w.t > 0.5 && still(hit.o) && round(a, hit.o, line.th, a.route))) { m.wait = null; m.route = null; return; }
      if (w.t > 7) { const { then } = a; a.route = []; a.then = null; m.route = null; m.wait = null; then?.(false); return; }
    }
    if (w.o) m.toAhead = Math.max(-0.9, Math.min(0.9, wrap(headingTo(a.pos.x, a.pos.z, w.o.x, w.o.z) - a.facing)));
  }
  // The way out from in front of someone at o who goes along (ux, uz), a step that asks little turning; null: none.
  const TURNS = [0, 0.4, -0.4, 0.8, -0.8, 1.15, -1.15, 1.6, -1.6, 2.2, -2.2, 3];
  function wayOut(a, o, ux, uz) {
    const { wide: b } = a.m.build, off = (x, z) => Math.abs((x - o.x) * uz - (z - o.z) * ux), free = q => fits(q.x, q.z, a.pos.y, b);
    for (const turn of TURNS) for (const d of [0.35, 0.55, 0.75]) {
      const x = a.pos.x + Math.sin(a.facing + turn) * d, z = a.pos.z + Math.cos(a.facing + turn) * d;
      if (off(x, z) > b + o.r + 0.18 && fits(x, z, a.pos.y, b + 0.02) && straight(a.pos, { x, z }, free)) return { x, z };
    }
    return null;
  }
  // Standing or sitting, and about to be walked into: a few quick steps out of the way.
  function stepAside(a) {
    const m = a.m;
    if (m.t < m.asideAt || m.mode !== 'rest' || m.way || m.clip || a.hop || a.pending || (a.route.length && !m.wait) || !a.onFloor || a.touch || (m.pose !== 'stand' && m.pose !== 'sit')) return;
    for (const o of others()) {
      const v = Math.hypot(o.vx, o.vz), reach = m.build.wide + o.r;
      if (v < 0.3 || Math.abs(o.y - a.pos.y) > 0.4) continue;
      const ux = o.vx / v, uz = o.vz / v, x = a.pos.x - o.x, z = a.pos.z - o.z, on = x * ux + z * uz;
      if (on < 0 || on > reach + 0.2 + v * 0.35 || Math.abs(x * uz - z * ux) > reach + 0.1) continue;
      const to = wayOut(a, o, ux, uz);
      m.asideAt = m.t + (to ? 1 : 0.15);
      if (!to) return;
      // On from there, or first back to where she stood if something is in between.
      const rest = m.wait ? a.route : [], back = rest.length && !straight(to, rest[0], q => fits(q.x, q.z, a.pos.y, m.build.wide)) ? [{ x: a.pos.x, z: a.pos.z }] : [];
      a.route = m.dash = m.givesWay = [to, ...back, ...rest]; m.hurry = 1.8; m.wait = null;
      return;
    }
  }

  // Astride a step's edge she neither settles nor begins a clip, which are made for level floor and would drop her paws:
  // first on to where all four stand level, the way she faces. False: they do, or there is no such place within a metre, or
  // someone is in the way, or she has tried it three times.
  // Stopped just past an edge she waits until her body has come to the height of her paws.
  function offStep(a) {
    const m = a.m, ys = m.paws.paws.map(p => p.y), at = {};
    if (!a.onFloor || a.touch || a.pending || m.mode !== 'rest' || m.busy) return false;
    if (Math.max(...ys) - Math.min(...ys) < 0.06) return m.stepping && Math.abs(a.pos.y - ys.reduce((s, y) => s + y, 0) / 4) > 0.005;
    if (m.tries > 2) { m.tries = 0; return false; }
    for (const turn of [0, 0.4, -0.4]) for (let d = 0.04, y = a.pos.y; d < 1.1; d += 0.04) {
      const th = a.facing + turn, x = a.pos.x + Math.sin(th) * d, z = a.pos.z + Math.cos(th) * d, f = groundAt(x, z, y + 0.02);
      if (Math.abs(f - y) > 0.24 || !room(x, z, f, m.build.wide)) break;
      y = f;
      if (d > 0.06 && ys.every((_, i) => { place(a, i, x, z, th, th, th, at); return [0.05, 0, -0.05].every(e => Math.abs(groundAt(at.x + Math.sin(th) * e, at.z + Math.cos(th) * e, y + 0.06) - y) < 0.03); })) {
        Object.assign(line, { x: a.pos.x, z: a.pos.z, th, length: d });
        if (inWay(a, line, 0, 0.5)) break;
        a.route = m.givesWay = m.level = [{ x, z }]; m.tries++; return true;
      }
    }
    return false;
  }

  // ---------- each frame ----------
  function walking(a, dt) {
    const m = a.m, b = m.build, P = m.path;
    if ((m.mindIn -= dt) <= 0) { m.mindIn = 0.1; mind(a); }
    if (m.heed) m.cap = 0;
    if (m.cap < 0.05 && m.v < 0.06) { hold(a); resting(a, dt); return; }
    if (m.dash !== m.route && a.speed !== m.top) { m.top = a.speed; m.speedAt = paced(m, P, m.top); }
    // Up or down a step just ahead or under her.
    const climb = m.steep ? m.rideAt(m.s + 0.2) - m.rideAt(m.s - 0.2) : 0;
    // Told to stop (her route taken away with nothing new coming), she pulls up in a step or two.
    if (m.stopping) m.v = Math.max(0, m.v - 2.2 * brake(m.v) * dt);
    else { const want = Math.min(m.cap, Math.max(0.07, m.speedAt(m.s))); m.v = want < m.v ? Math.max(want, m.v - (m.cap < Infinity ? 1.8 : 3) * brake(m.top) * dt) : Math.min(want, m.v + push(m.top) * dt); }
    m.s = Math.min(P.length, m.s + m.v * dt);
    P.at(m.s - b.hips, s0); const hx = s0.x, hz = s0.z, hips = s0.th;
    P.at(m.s + b.chest, s0); const cx = s0.x, cz = s0.z, chest = s0.th, th = headingTo(hx, hz, cx, cz);
    show(a, hx + Math.sin(th) * b.hips, hz + Math.cos(th) * b.hips, hips, chest, m.rideAt(m.s - b.hips) - m.low[0], m.rideAt(m.s + b.chest) - m.low[1], dt);
    P.at(m.s, s0); const k = s0.k;
    P.at(m.s + b.chest + 0.14, s0);
    m.toRoll = -Math.atan(m.v * m.v * k / G) * 0.75; m.toAhead = Math.max(-0.5, Math.min(0.5, wrap(s0.th - chest) * 0.7));
    gaitAt(b, m.v, m.mix, m.gait);
    // Climbing, she looks up the stairs, not at the ceiling.
    m.toNod = -0.7 * Math.atan(Math.max(0, climb) / 0.4);
    // Near a stair her stride falls in with its treads, and she carries herself lower.
    let edge = Infinity, step = null;
    for (const e of m.edges) if (Math.abs(e.d - m.s) < Math.abs(edge)) { edge = e.d - m.s; step = e; }
    m.onStairs += ((edge < NEAR && edge > -0.3 && m.v < 0.75 ? 1 : 0) - m.onStairs) * ease(dt, 9);
    if (step && edge < 1.4 && edge > -0.5 && m.v < 0.75) onStairs(m.gait, step.way, m.onStairs, m.v, -edge, m.paws.phase, step.tread, b.gaits.walk[0]);
    // She springs, and sets her paws as on the treads, only where she steps up or down.
    const by = (d, far) => { let n = Infinity; for (const e of m.edges) n = Math.min(n, Math.abs(e.d - d)); return m.onStairs * (1 - ease01((n - far) / 0.2)); };
    // Where her way grazes a round step's edge, up and down change places from one frame to the next: her spring does not.
    for (const k of [0, 1]) { const to = step ? step.way.hop * by(m.s, 0.26) * Math.min(1, m.v / 0.3) * spring(step.way, m.paws.phase, k) : 0; m.hop[k] += Math.max(-0.9 * dt, Math.min(0.9 * dt, to - m.hop[k])); }
    const low = climb > 0.08 ? b.up : climb < -0.08 ? b.down : LEVEL;
    m.low[0] += (low[0] - m.low[0]) * ease(dt, 6); m.low[1] += (low[1] - m.low[1]) * ease(dt, 6);
    m.gait.eps = 0.012;
    const end = P.length, flat = m.onStairs < 0.01 && !m.stopping;
    m.busy = m.paws.step(dt, m.gait, (i, t, h) => {
      const [lx, lz] = b.stance[i];
      // How far she will have come by then, with the speed she is picking up or losing.
      const then = flat ? Math.max(m.v - 1.2 * brake(m.top) * t, Math.min(m.speedAt(m.s + m.v * t), m.v + push(m.top) * t * 0.4)) : m.v;
      const s = Math.min(m.stopping ? m.s + m.v * 0.1 : end, m.s + (m.v + Math.max(0, then)) / 2 * t);
      const on = step ? by(s, 0.07) : 0;
      let d = s + (step ? lz + (treadPlace(step.way, i) - lz) * on : lz);
      // On the stairs: its own place on the tread, if it comes near that at all.
      if (step) { const off = onTread(step.way, i, step.tread) - (d - step.d) / step.tread, e = off - Math.round(off); d += e * step.tread * on * ease01(2 - 4 * Math.abs(e)); }
      if (m.steep) d = foothold(m, i, d, s, m.v * m.gait.beta / 2 / m.gait.rate);
      P.at(d, s1);
      h.x = s1.x + Math.cos(s1.th) * lx; h.z = s1.z - Math.sin(s1.th) * lx; h.yaw = s1.th; h.y = sole(h, beside(m, h.x, h.z, m.floorAt(d)));
    });
    if (m.onPaw) for (let i = 0; i < 2; i++) if (m.paws.paws[i].landed) m.onPaw(m.paws.paws[i]);
    if (m.stopping) { if (m.v <= 0.02) { m.route = null; hand(a, 'rest'); } } else if (m.s >= end - 0.004) arrive(a);
  }
  // The floor a little to the side of her way, where it is `y` high: no further from it than a step, and where there are no
  // steps than a rug.
  function beside(m, x, z, y) { const f = m.gait.floor(x, z, y); return Math.abs(f - y) > (m.steep ? 0.24 : 0.03) ? y : f; }
  // Where paw i comes down on the stairs, near `d` along her way: flat on one tread, and never so far ahead of its joint as
  // it lands, or behind it as it lifts, that its leg cannot reach. Her middle is at `s` halfway, `half` before it as she lands.
  function foothold(m, i, d, s, half) {
    const b = m.build, hind = i > 1 ? 1 : 0, joint = s + (hind ? -b.hips : b.chest), top = b.high - m.low[hind ? 0 : 1], heel = hind * 0.09;
    // The floor on this paw's own side of her way, which may cross an edge aslant.
    const floor = c => { m.path.at(c, s1); return beside(m, s1.x + Math.cos(s1.th) * b.stance[i][0], s1.z - Math.sin(s1.th) * b.stance[i][0], m.floorAt(c)); };
    const far = (at, c, more) => Math.hypot(c - at, top + m.rideAt(at) - floor(c)) > b.reach[c > at ? 0 : 1][hind] + more;
    const find = more => {
      let c = footing(floor, d, heel), way = 0;
      for (let k = 1; k <= 12; k++) {
        const to = (c < joint + half && far(joint + half, c, more)) - (c > joint - half && far(joint - half, c, more));
        if (!to || to === -way) break;
        way = to; c = footing(floor, d + way * 0.02 * k, heel);
      }
      return c;
    };
    // On its way to one tread it does not turn to another over a little, and two fifths of the way there not at all.
    const p = m.paws.paws[i], same = c => Math.abs(floor(c) - p.ty) < 0.02, c = find(0);
    if (p.down || same(c)) return c;
    const kept = find(0.04);
    if (same(kept)) return kept;
    if (p.s > 0.4) for (let k = 1; k <= 10; k++) for (const e of [-k * 0.02, k * 0.02]) { const near = footing(floor, d + e, heel); if (same(near)) return near; }
    return c;
  }
  // Standing: any paw out of its place is set back, a step at a time.
  function resting(a, dt) {
    const m = a.m;
    m.v = 0;
    // Her back comes straight again.
    const hips = m.hips - m.left.hips, chest = m.chest - m.left.chest, bent = wrap(chest - hips) * 0.5 * ease(dt, 5);
    // And stopped just past an edge she comes to the height all her paws stand at.
    const ys = m.paws.paws.map(p => (p.down ? p.y : p.ty)), [f0, f1, r0, r1] = ys, k = m.stepping && a.onFloor && Math.max(...ys) - Math.min(...ys) < 0.06 ? ease(dt, 6) : 0, hipsY = m.hipsY - m.left.hipsY, chestY = m.chestY - m.left.chestY;
    show(a, m.at[0], m.at[1], hips + bent, chest - bent, hipsY + ((r0 + r1) / 2 - hipsY) * k, chestY + ((f0 + f1) / 2 - chestY) * k, dt);
    if (!m.stepping) { m.busy = false; return; }
    gaitAt(m.build, 0, m.mix, m.gait);
    m.gait.rate = 1.5; m.gait.eps = 0.02;
    m.busy = m.paws.step(dt, m.gait, (i, t, h) => place(a, i, a.pos.x, a.pos.z, a.facing, m.hips, m.chest, h));
  }

  // A slow frame is taken in short steps, so a run at 20 frames a second still sets down every paw.
  function tick(a, dt) {
    for (let n = dt > 0 ? Math.max(1, Math.ceil(dt * (a.m.v > 1.2 ? 120 : 60) - 0.05)) : 0, i = 0; i < n; i++) moment(a, dt / n);
    a.m.heed = false;
  }
  // For this frame she stays with whoever is at p and speaks to her: she stops on her way, keeps the rest of it, and turns to them.
  function heed(a, p) {
    a.m.heed = true;
    if (a.m.mode !== 'walk') face(a, headingTo(a.pos.x, a.pos.z, p.x, p.z));
  }
  function moment(a, dt) {
    const m = a.m;
    m.t += dt;
    // Put somewhere else by hand: she simply stands there.
    if (Math.hypot(a.pos.x - m.px, a.pos.z - m.pz) > 0.12 || Math.abs(a.pos.y - m.py) > 0.12) stand(a);
    m.toRoll = m.toAhead = m.toNod = 0;
    overs(m, dt);
    if (m.jump) { fade(m, dt); jumping(a, dt); after(a, dt); return; }
    if (a.riding) {
      fade(m, dt); tail(a, dt);
      if (!a.hop || !a.riding.still()) return;
      leap(a, a.pos, true); jumping(a, 0); after(a, dt);
      return;
    }
    posture(a, dt);
    if (m.wait) waiting(a, dt);
    stepAside(a);
    if (a.hop && m.mode === 'rest' && (!m.busy || set(a)) && up(a) && !m.clip) { leap(a); if (m.jump) { jumping(a, 0); after(a, dt); return; } }
    if (a.route.length && !a.hop && a.route !== m.route) { if (up(a) && !m.heed) begin(a); }
    else if (!a.route.length && m.route && !a.pending) { m.route = null; if (m.mode === 'walk') m.stopping = true; else if (m.offTo) { m.offTo = false; m.goal = a.facing; } }
    facing(a); playing(a, dt);
    m.stepping = m.mode !== 'rest' || m.down + a.pose.bow + a.pose.beg + a.pose.paw + a.pose.roll + a.pose.groom + (m.clip ? m.clip.w : 0) + (m.past ? m.past.w : 0) < 0.03;
    if (m.mode === 'walk') walking(a, dt); else if (m.mode === 'turn') turning(a, dt); else resting(a, dt);
    after(a, dt);
  }
  function after(a, dt) {
    const m = a.m;
    m.nod += (m.toNod - m.nod) * ease(dt, m.jump ? 18 : 10);
    if (!m.jump) { m.flex *= Math.exp(-dt * 9); m.below *= Math.exp(-dt * 12); }
    m.roll += (m.toRoll - m.roll) * ease(dt, 7); m.ahead += (m.toAhead - m.ahead) * ease(dt, 6);
    m.k += ((m.mode === 'walk' ? 1 : m.mode === 'turn' ? 0.7 : 0) - m.k) * ease(dt, 9);
    a.moving = m.mode === 'walk' && m.v > 0.03;
    tail(a, dt);
    m.px = a.pos.x; m.py = a.pos.y; m.pz = a.pos.z;
  }

  // To face a heading. Standing she steps round to it; sitting or lying she turns her head to it, and gets up to turn
  // only when it is too far round for that. `then` is called once she faces it.
  function face(a, th, then = null) {
    const m = a.m;
    if (m.mode === 'walk' || a.hop) { then?.(); return; }
    m.look = th; m.lookAt = m.t;
    if (then) m.looked = then;
    if (m.mode === 'turn' && !m.offTo) m.goal = th;
  }
  // Whether she is up on her feet, free to step: not sitting, asleep or on her back.
  const up = a => { const { pose, way } = a.m; return (way ? way.to === 'stand' && way.v > 0 && way.t > way.len * 0.8 : pose === 'stand') && a.pose.roll < 0.1; };
  function facing(a) {
    const m = a.m;
    if (m.look === null || m.mode !== 'rest') return;
    const off = wrap(m.look - a.facing), far = Math.abs(off), most = m.looked ? 0.06 : up(a) ? 0.3 : 1.0;
    if (far > most) { if (up(a)) { const t = m.looked; m.looked = null; turnTo(a, m.look, false, t); } return; }
    m.toAhead = Math.max(-1, Math.min(1, off));
    if (m.looked) { const t = m.looked; m.looked = null; t(); }
    if (m.t - m.lookAt > 3) m.look = null;
  }
  // What she does while she stays: 'stand', 'sit', 'lie' or 'curl'. She settles only once she is done walking and turning.
  const rest = (a, how) => { a.m.want = how; };
  function posture(a, dt) {
    if ((a.hop || a.route.length) && a.want) a.want.roll = 0;
    const m = a.m, far = m.look !== null && Math.abs(wrap(m.look - a.facing)) > (m.looked ? 0.06 : 1.0);
    const how = m.mode !== 'rest' || a.route.length || a.pending || a.hop || far || (m.want !== 'stand' && m.busy && up(a)) ? 'stand' : m.clip ? m.clips?.[m.clip.name]?.[m.clip.w < 1 ? 'at' : 'to'] || 'stand' : m.want;
    if (!m.way && m.pose !== how && !(m.pose === 'stand' && offStep(a))) {
      const to = NEXT[m.pose][how], name = `${m.pose}_${to}`;
      m.way = { name, from: m.pose, to, t: 0, v: 0, len: ((m.clips?.[name]?.frames || 31) - 1) / 30 };
    }
    const w = m.way;
    if (w) {
      // Another mind halfway: back the way she came, if that is the way to it.
      const back = how === w.from || (how !== w.to && NEXT[w.from][how] !== w.to && NEXT[w.to][how] === w.from);
      w.v += ((back ? -1 : 1) * (a.hop || a.route.length ? 1.3 : 1) - w.v) * ease(dt, 14);
      w.t += w.v * dt;
      if (w.t >= w.len || w.t <= 0 && w.v < 0) { m.pose = w.t > 0 ? w.to : w.from; m.way = null; }
    }
    settled(a);
  }
  // How far she sits, sleeps, and is off her four feet.
  function settled(a) {
    const { pose, way, clip, clips } = a.m, info = clip?.t && clips?.[clip.name], k = way ? ease01(way.t / way.len) : 0, share = p => (way ? (way.to === p ? k : 0) + (way.from === p ? 1 - k : 0) : pose === p ? 1 : 0);
    // A clip that takes her into another pose has her there only just before it ends: round and round in her bed she is awake.
    const there = info && info.to === pose && (info.at || 'stand') !== pose ? Math.max(0, Math.min(1, 2 + (clip.t - info.frames / 30) / 0.2)) : 1;
    a.sitK = share('sit') * there; a.sleepK = share('curl') * there; a.m.down = way ? Math.max(0.05, 1 - share('stand')) : 1 - share('stand');
  }
  // Plays one of her clips from its beginning, on its own clock: she stops, gets into the pose it starts from (the
  // clip's `at`), and `then` is called as it ends. `last`: for a clip that goes round, how many seconds of it; `marks`:
  // { seconds: call } as it passes them. A new clip, or somewhere to go, ends it early, without `then`.
  // What the clip itself says (its Clip in blender/pets): `over`: it only adds a few bones' turns to whatever she does (a
  // head tilt, a bark), and nothing ends it; `hold`, [from, to] in seconds: its middle goes round for `last` seconds or
  // until finish(), then it plays on to its end; `to`: how she is once it covers her, and as it ends; `ends`, [left,
  // ahead] in metres: it leaves her that far from where she began it.
  function play(a, name, { then = null, last = 0, marks = null, speed = 1 } = {}) {
    const m = a.m, c = { name, t: 0, w: 0, then, last, speed, left: last, marks: marks ? Object.entries(marks).map(([t, f]) => [+t, f]).sort((p, q) => p[0] - q[0]) : [] };
    if (m.clips?.[name]?.over) { m.overs.push(c); return; }
    if (m.clip) m.past = m.clip;
    m.clip = c;
  }
  const finish = a => { if (a.m.clip) a.m.clip.left = 0; };
  function overs(m, dt) {
    for (const o of [...m.overs]) {
      const end = m.clips[o.name].frames / 30;
      o.t += dt * o.speed; o.w = Math.min(1, o.t * 8, Math.max(0, (end - o.t) * 8));
      while (o.marks.length && o.t >= o.marks[0][0]) o.marks.shift()[1]();
      if (o.t >= end) { m.overs.splice(m.overs.indexOf(o), 1); o.then?.(); }
    }
  }
  const stop = a => { if (a.m.clip) { a.m.past = a.m.clip; a.m.clip = null; } };
  // It is over now, wherever in it she is, and she goes on to what comes after.
  const cut = a => { const c = a.m.clip; stop(a); c?.then?.(); };
  // What she did last lets go of her, in a leap too: held through it, a crouch would come on top of the leap's own.
  const fade = (m, dt) => { if (m.past && (m.past.w -= dt * 4.5) <= 0) m.past = null; };
  function playing(a, dt) {
    const m = a.m, c = m.clip;
    fade(m, dt);
    if (!c) return;
    if (a.route.length || a.hop) { if (c.t > 0 || a.route !== m.givesWay || a.hop) stop(a); return; }
    const info = m.clips?.[c.name], at = info?.at || 'stand';
    if (c.t === 0 && (m.mode !== 'rest' || (at === 'stand' && m.busy) || m.way || m.pose !== at || (at === 'stand' && offStep(a)))) return;
    c.t += dt * c.speed; c.w = Math.min(1, c.w + dt * 5);
    if (c.w === 1) m.pose = info?.to || 'stand';
    while (c.marks.length && c.t >= c.marks[0][0]) c.marks.shift()[1]();
    const h = info?.hold;
    if (h && c.t >= h[0]) { c.left -= dt; if (c.t >= h[1] && c.left > 0) c.t -= h[1] - h[0]; }
    if (m.clip !== c || c.t < ((!h && c.last) || (info ? info.frames / 30 : 0))) return;
    stop(a);
    if (info?.ends) {
      const [x, z] = info.ends, sin = Math.sin(a.facing), cos = Math.cos(a.facing);
      a.pos.x += cos * x + sin * z; a.pos.z += cos * z - sin * x; stand(a);
      c.from = [x, z, 0];
    }
    c.then?.();
  }
  return { join, stand, tick, face, heed, ahead: a => (a.m.mode === 'walk' ? ahead(a) : a.route), along, jump, rest, play, finish, cut, stop };
}
