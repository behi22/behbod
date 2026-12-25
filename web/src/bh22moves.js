import { TRACK, WHEEL, HOP, makeBot, roll, swing, follow, inReverse, backUp, spring, sprung, ledge, landing, makeHop, hopOver, hopAt, wrap } from './pure/drive.js';
import { TOUCH, KEEP, gap, mayRoll, underMe } from './pure/giveway.js';
import { RIM, brink, level } from './pure/brink.js';

// BH-22 on the move: its route and its turns become two wheels on the floor (pure/drive.js), and its weight follows. It
// leans into speeding up, back into braking and over into a turn, its head goes first and stays level, it hops up a step and
// drops off one, and everything settles when it stops.
//
// The behaviours (creatures.js) say where to go in `r2.route` as before, whom to face with face(), and how to hold itself
// in `act`, wiped every frame: y (down, metres), pitch, roll, yaw (radians: forward, to its left, round), head (`yaw`
// null: looks about by itself; `level`: kept dead level, for what it carries on it), eyes (`gaze`, and `lids`: held this open, null: it blinks), `hz` how quick, and `v`, `w` to roll about freely.
// `ground(x, z, y)`: the floor for its wheels. `solid`: the boxes it keeps out of. `others()`: the pets on the floor. `room()`:
// where I am and am about to be moved to (pure/giveway.js), which every roll and hop of its keeps out of; `coming()`: where I am
// and my next steps, which no hop of its comes down in. `r2.aside`: it is on its way out of my room, at ASIDE; `r2.detour`: round me from right beside me; `r2.lost`: it waits for a new way.
const PIVOT = 0.045, LOW = -0.06, HIGH = 0.004, GAP = 0.38, PET = 0.3, NOD = 0.2, ASIDE = 1.6;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function makeMoves(r2, { ground, solid = [], others = () => [], room = () => [], coming = () => [] }) {
  const b = makeBot(r2.pos.x, r2.pos.z, r2.facing), from = { x: b.x, z: b.z };
  const act = {}, rest = { y: 0, pitch: 0, roll: 0, headYaw: null, headPitch: 0, headRoll: 0, gazeY: 0, lids: null, hz: 2.6, v: null, w: 0, free: false, level: false };
  const s = { y: spring(), pitch: spring(), roll: spring(), headYaw: spring(), headPitch: spring(), headRoll: spring(), gazeX: spring(), gazeY: spring() };
  const lift = [0, 0], air = { s: 0, y: 0, tuck: 0 };
  let last = null, facing = null, square = false, turning = false, showing = false, hop = null, held = 0, noHop = -1, now = 0;
  let look = { yaw: 0, pitch: 0, until: 0 }, blinkAt = 2;
  // `stopped`: my room took its last step, till it is rolling again; `back`: it rolls this route backwards.
  let stopped = false, back = false;
  const wipe = () => Object.assign(act, rest);
  wipe();

  // How far it is clear of the boxes near its own height, less `room` (a door's box does not count, it opens for it); below
  // zero where its wheels come near an edge too.
  function clearOf(x, z, y, room) {
    const over = brink(x, z, y, ground, Math.max(RIM, room));
    let g = Infinity;
    for (const c of solid) if (c.y0 < y + 0.36 && c.y1 > y + 0.05) g = Math.min(g, Math.hypot(Math.max(0, c.x0 - x, x - c.x1), Math.max(0, c.z0 - z, z - c.z1)));
    return over ? clamp(g - room, -0.9, 0) - over : g - room;
  }
  const here = { x: 0, y: 0, z: 0 }, there = { x: 0, y: 0, z: 0 };
  function roomFor(x, z) {
    here.x = b.x; here.z = b.z; there.x = x; there.z = z; here.y = there.y = r2.pos.y;
    if (mayRoll(room(), here, there, !r2.route.length ? 'errand' : r2.aside ? 'aside' : r2.detour ? 'round' : 'errand')) return true;
    stopped = true;
    return false;
  }
  // Whether a hop this far on may be begun: neither into my room nor onto the tread I am walking to.
  function mayLand(far) {
    if (!roomFor(b.x + Math.sin(b.yaw) * far, b.z + Math.cos(b.yaw) * far)) return false;
    if (underMe(coming(), here, there)) { stopped = true; return false; }
    return true;
  }
  function may(x, z) {
    if (!roomFor(x, z)) return false;
    for (const p of others()) { const d = Math.hypot(p.x - x, p.z - z); if (d < PET && d < Math.hypot(p.x - b.x, p.z - b.z)) return false; }
    // Dancing, playing or turning to someone it stops short of where it may drive, so it always has room to drive off again.
    const room = !r2.route.length && (showing || facing !== null) ? 0.15 : 0.115, g = clearOf(x, z, r2.pos.y, room);
    return g >= 0 || g >= clearOf(b.x, b.z, r2.pos.y, room) - 1e-6;
  }
  // Whether it can roll straight from one place to the other, down or up the steps between them.
  function open(x0, z0, x1, z1, room = 0.14) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.05) || 1;
    for (let i = 1, y = r2.pos.y; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n;
      y = ground(x, z, y);
      if (clearOf(x, z, y, room) < 0) return false;
    }
    return true;
  }
  // A pet in its way: it takes a point beside it on the side with more room, and slows going by. With no room on either side,
  // or the pet right where it is going, it stops short and waits.
  function round() {
    const route = r2.route, first = route[0], pets = others();
    let cap = Infinity;
    if (first.by && !pets.some(p => Math.hypot(p.x - first.by.x, p.z - first.by.z) < 0.12) && open(b.x, b.z, route[1].x, route[1].z)) { route.shift(); from.x = b.x; from.z = b.z; }
    const to = route[0], dx = to.x - b.x, dz = to.z - b.z, len = Math.hypot(dx, dz);
    for (const p of pets) {
      const px = p.x - b.x, pz = p.z - b.z, d = Math.hypot(px, pz);
      if (d < 0.9 && px * Math.sin(b.yaw) + pz * Math.cos(b.yaw) > 0) cap = Math.min(cap, 0.22 + 0.6 * Math.max(0, d - PET));
      if (to.by || len < 0.05) continue;
      const on = (px * dx + pz * dz) / len, side = (px * dz - pz * dx) / len;
      if (on < 0 || on > Math.min(len, 1.6) || Math.abs(side) > (d < GAP + 0.1 ? PET : GAP) || Math.hypot(p.x - to.x, p.z - to.z) < GAP) continue;
      for (const k of side > 0 ? [-1, 1] : [1, -1]) {
        const w = { x: p.x + k * dz / len * (GAP + 0.08), y: r2.pos.y, z: p.z - k * dx / len * (GAP + 0.08), by: { x: p.x, z: p.z } };
        if (Math.hypot(w.x - b.x, w.z - b.z) < 0.1 || !open(b.x, b.z, w.x, w.z) || !open(w.x, w.z, to.x, to.z) || Math.abs(ground(w.x, w.z, r2.pos.y) - r2.pos.y) > 0.02) continue;
        route.unshift(w); from.x = b.x; from.z = b.z;
        return cap;
      }
    }
    return cap;
  }
  // Straight at me it slows, so it comes to a stop where my room begins.
  function towardMe() {
    const me = room()[0], keep = r2.detour ? TOUCH + 0.04 : KEEP;
    if (!me || r2.aside) return Infinity;
    const dx = me.x - b.x, dz = me.z - b.z, sx = Math.sin(b.yaw), sz = Math.cos(b.yaw), g = gap(room(), r2.pos, true);
    return g < 1.5 && dx * sx + dz * sz > 0 && Math.abs(dx * sz - dz * sx) < keep ? Math.max(0.05, Math.sqrt(1.7 * Math.max(0, g - keep - 0.13 * b.v))) : Infinity;
  }

  // Someone has put it somewhere else: it starts from there, at rest.
  function sync() {
    if (last && last.x === r2.pos.x && last.z === r2.pos.z && last.yaw === r2.facing) return;
    const far = !last || Math.hypot(last.x - r2.pos.x, last.z - r2.pos.z) > 0.2;
    Object.assign(b, { x: r2.pos.x, z: r2.pos.z, yaw: r2.facing, ...(far && { v: 0, w: 0, a: 0, way: 0 }) });
    if (far) hop = null;
    put();
  }
  function put() { r2.pos.x = b.x; r2.pos.z = b.z; r2.facing = b.yaw; last = { x: b.x, z: b.z, yaw: b.yaw }; }

  function arrived() {
    r2.route.length = 0;
    const then = r2.then;
    r2.then = null;
    then?.(true);
  }
  // Right up against me, a way out that cuts across me first slides along me: its first point then lies beside it, a little
  // away from me, and is worked out anew every frame till it is clear.
  function offMe(route) {
    const me = room()[0], mx = me.x - b.x, mz = me.z - b.z, d = Math.hypot(mx, mz), dx = route[0].x - b.x, dz = route[0].z - b.z, len = Math.hypot(dx, dz) || 1, into = (dx * mx + dz * mz) / len / d;
    if (d > TOUCH + 0.12 || d < 0.02 || into < -0.05) return route;
    const x = dx / len - mx / d * (into + 0.3), z = dz / len - mz / d * (into + 0.3), k = 0.3 / Math.hypot(x, z);
    return [{ x: b.x + x * k, y: r2.pos.y, z: b.z + z * k }, ...route];
  }
  const wayLeft = () => { let d = 0, p = b; for (const q of r2.route) { d += Math.hypot(q.x - p.x, q.z - p.z); p = q; } return d; };
  let on = null;
  function drive(dt) {
    const route = r2.route;
    if (on !== route) {
      on = route; from.x = b.x; from.z = b.z; b.way = held = 0; b.off = 9;
      // Out of my way it backs off, its face to me, when that is the shorter turn.
      const q = r2.aside && offMe(route)[0];
      back = q && route.every(p => Math.abs(p.y - r2.pos.y) < 0.02) && Math.abs(wrap(Math.atan2(q.x - b.x, q.z - b.z) - b.yaw)) > Math.PI / 2;
    }
    if (r2.lost) { stopped = true; roll(b, 0, 0, dt, may); put(); return; }
    let limit = Math.min(round(), towardMe());
    if (!route.length) { arrived(); return; }
    const e = !back && Math.abs(ground(b.x, b.z, r2.pos.y) - r2.pos.y) < 0.02 && now > noHop ? ledge(b, r2.pos.y, ground, 0.5) : null;
    // Only a ledge its way goes over: the next height on the route is the ledge's side of here.
    const next = e && route.find(q => Math.abs(q.y - r2.pos.y) > 0.03);
    if (next && (next.y > r2.pos.y) === (e.h > r2.pos.y) && wayLeft() > e.d + 0.04) {
      const at = e.h > r2.pos.y ? 0.105 : WHEEL + 0.008;
      limit = Math.min(limit, Math.sqrt(0.12 + 2.2 * Math.max(0, e.d - at)));
      const far = e.d < at + HOP.crouch * Math.max(0, b.v) + 0.012 && Math.abs(b.off) < 0.6 && landing(b, e.h, e.d, ground, r2.pos.y);
      if (far) {
        if (mayLand(far)) hop = { t: -HOP.crouch, up: e.h > r2.pos.y, at };
        else { roll(b, 0, 0, dt, may); put(); }
        return;
      }
    }
    const way = r2.aside ? offMe(route) : route;
    const go = () => follow(b, way, way === route ? from : { x: b.x, z: b.z }, dt, { speed: r2.aside ? ASIDE : r2.speed, may, cap: limit }), done = back ? inReverse(b, go) : go();
    // A pet that will not move, right where it is going: near enough counts.
    held = !stopped && route.length && Math.abs(b.v) < 0.01 && Math.abs(b.w) < 0.05 ? held + dt : 0;
    put();
    if (done || (held > 2.5 && wayLeft() < 0.6)) arrived();
    else if (held > 6) { r2.route.length = 0; const then = r2.then; r2.then = null; then?.(false); }
  }
  // Down on its knees, off the floor with the wheels tucked up, and down onto the next tread, soft in the knees.
  function hopping(dt) {
    const h = hop;
    h.t += dt;
    if (!h.go) {
      act.y = -0.045; act.pitch = h.up ? 0.13 : -0.06; act.hz = 6;
      const e = ledge(b, r2.pos.y, ground, 0.5, 0.01), to = !h.dist && r2.route[0];
      // On the stairs this is where it steers: it comes off the floor facing the way it is going.
      const off = to && h.t < -0.05 && Math.hypot(to.x - b.x, to.z - b.z) > 0.3 ? wrap(Math.atan2(to.x - b.x, to.z - b.z) - b.yaw) : 0;
      roll(b, !h.dist && e && e.d > h.at ? 0.32 : 0, clamp(off * 6, -1.5, 1.5), dt, may);
      put();
      if (h.t < 0) return;
      const far = h.dist ?? (e && landing(b, e.h, e.d, ground, r2.pos.y));
      if (!far) { hop = null; noHop = now + 0.6; return; }
      // I may have set out for that tread while it crouched.
      if (!h.dist && !mayLand(far)) { hop = null; return; }
      if (h.dist) {
        // Onto or off something low, backwards too: over its edge if there is one.
        const way = Math.sign(far), back = { x: b.x, z: b.z, yaw: way > 0 ? b.yaw : b.yaw + Math.PI }, edge = ledge(back, r2.pos.y, ground, Math.abs(far), 0.01);
        h.go = edge ? hopOver(Math.abs(far), edge.h - r2.pos.y, edge.each) : makeHop(Math.abs(far), 0, h.over);
        h.go.way = way;
      } else h.go = hopOver(far, e.h - r2.pos.y, e.each);
      Object.assign(h, { t: 0, x: b.x, z: b.z, y: r2.pos.y });
      s.y.v = 0.7; s.pitch.v = h.up ? -0.9 : 0.4;
    }
    hopAt(h.go, h.t, air);
    const way = h.go.way ?? 1;
    b.x = h.x + Math.sin(b.yaw) * air.s * way; b.z = h.z + Math.cos(b.yaw) * air.s * way;
    r2.pos.y = h.y + air.y;
    const v = way * h.go.dist / h.go.T;
    b.left += v * dt / WHEEL * 0.6; b.right += v * dt / WHEEL * 0.6;
    b.v = v;
    put();
    if (h.t < h.go.T) { act.y = HIGH; act.pitch = 0.05; return; }
    r2.pos.y = h.y + h.go.rise;
    b.v = Math.min(0.4, Math.max(0, v)) * (h.dist ? 0 : 1); b.a = 0; b.w = 0;
    s.y.v = -0.75; s.pitch.v += h.go.rise < 0 ? 1.1 : 0.7;
    hop = null; air.tuck = 0;
    h.then?.();
  }

  // One frame of wheels: whatever the behaviour asked for this frame. `stay`: none of it yet, it stands still.
  function tick(dt, t, stay = false) {
    now = t;
    sync();
    if (act.free) { put(); return; }
    if (hop) hopping(dt);
    else if (stay) { b.way = 0; roll(b, 0, 0, dt, may); put(); }
    else if (r2.route.length) { turning = false; drive(dt); }
    else if (act.v !== null) { roll(b, act.v, act.w, dt, may); put(); }
    else if (facing !== null) {
      // Its head turns to you first; its wheels follow once that is a stretch, but not on a tread.
      const off = wrap(facing - b.yaw);
      if (square || (Math.abs(off) > 0.5 && level(b.x, b.z, r2.pos.y, ground, 0.1))) turning = true;
      if (turning && swing(b, facing, dt, may)) turning = false;
      else if (!turning) roll(b, 0, 0, dt, may);
      put();
    } else { b.way = 0; roll(b, r2.pending ? b.v * 0.98 : 0, 0, dt, may); put(); }
    if (Math.abs(b.v) > 0.03 || hop || !r2.route.length) stopped = false;
    r2.moving = (r2.route.length > 0 && !stopped) || !!hop;
    if (hop) return;
    // The floor under it: a step it could not hop, or a rug's edge, is eased over.
    const g = ground(b.x, b.z, r2.pos.y);
    r2.pos.y += Math.abs(g - r2.pos.y) < 0.02 ? g - r2.pos.y : clamp(g - r2.pos.y, -1.2 * dt, 1.2 * dt);
  }

  // Now and then it looks at something else, eyes first.
  function glance(dt) {
    if (now > look.until) {
      const front = Math.random() < 0.4;
      look = { yaw: front ? 0 : (Math.random() * 2 - 1) * 0.85, pitch: (Math.random() - 0.6) * 0.2, until: now + 1.1 + Math.random() * 2.8 };
    }
    return look;
  }
  function pose(dt) {
    const lean = clamp(0.085 * b.a, -0.17, 0.15) + 0.045 * clamp(b.v, -1, 1.5), bank = -clamp(0.15 * b.v * b.w + 0.018 * b.w, -0.2, 0.2);
    const busy = r2.route.length || hop, off = facing !== null ? wrap(facing - b.yaw) : 0;
    let hy = act.headYaw, hp = act.headPitch, gx = 0;
    if (hy === null) {
      // Backing off or held up by me, it looks up at me.
      const me = r2.route.length && (back || stopped) && room()[0];
      if (me) { hy = clamp(wrap(Math.atan2(me.x - b.x, me.z - b.z) - b.yaw), -0.75, 0.75); hp -= 0.12; }
      else if (r2.route.length) hy = clamp(b.off * 0.9, -0.7, 0.7);
      else if (facing !== null) hy = clamp(off, -0.75, 0.75);
      else if (hop || act.v !== null) hy = clamp(b.w * 0.18, -0.5, 0.5);
      else { const l = glance(dt); hy = l.yaw; hp += l.pitch; }
      gx = clamp((hy - s.headYaw.x) * 0.02 + hy * 0.004, -0.012, 0.012);
    }
    // Standing, it keeps its balance: never quite still.
    const sway = busy ? 0 : 1;
    const pitch = sprung(s.pitch, act.pitch + lean + sway * (Math.sin(now * 1.7) * 0.006 + Math.sin(now * 2.9 + 1) * 0.004), dt, act.hz, 0.42);
    const bodyRoll = sprung(s.roll, act.roll + bank + sway * Math.sin(now * 1.1 + 2) * 0.004, dt, act.hz, 0.45);
    const y = clamp(sprung(s.y, act.y - (busy && !hop ? 0.01 : 0) - Math.abs(b.a) * 0.004 + sway * Math.sin(now * 1.9) * 0.0012, dt, Math.max(3.4, act.hz), 0.5), LOW, HIGH);
    // Its face stays level as its body leans. Its head tips only as far as its waist lets it; for more, its whole body leans.
    const nod = sprung(s.headPitch, hp, dt, act.hz, 0.6) - pitch * (act.level ? 1 : 0.6), head = clamp(nod, -NOD, NOD), tip = pitch + nod - head;
    r2.body.rotation.set(tip, 0, bodyRoll);
    // It tips forward over its axles, and to the side over where its wheels touch the floor.
    r2.body.position.set(0, y + PIVOT * (1 - Math.cos(tip)), -PIVOT * Math.sin(tip));
    const h = r2.dome;
    h.rotation.y = sprung(s.headYaw, hy, dt, Math.max(1.8, act.hz * 0.9), 0.75);
    h.rotation.x = head;
    h.rotation.z = sprung(s.headRoll, act.headRoll, dt, act.hz, 0.5) - bodyRoll * (act.level ? 1 : 0.45);
    r2.eye.position.x = sprung(s.gazeX, gx, dt, 6, 1); r2.eye.position.y = 0.075 + sprung(s.gazeY, act.gazeY - hp * 0.02, dt, 6, 1);
    if (now > blinkAt + 0.13) blinkAt = now + (Math.random() < 0.2 ? 0.16 : 2 + Math.random() * 3.6);
    r2.eye.scale.y = act.lids ?? (now > blinkAt ? 0.12 : 1);
    r2.wheels[0].rotation.x = b.left; r2.wheels[1].rotation.x = b.right;
    // Each wheel on its own bit of floor.
    const cx = Math.cos(b.yaw), sz = Math.sin(b.yaw);
    for (const [i, o] of [[0, TRACK], [1, -TRACK]]) {
      const g = hop?.go ? 0 : ground(b.x + cx * o, b.z - sz * o, r2.pos.y) - r2.pos.y;
      lift[i] = hop?.go ? air.tuck : Math.abs(g) < 0.03 ? g : 0;
    }
    // Leaning far over its outer leg runs out: the body comes down that much and the wheel stays on the floor.
    const short = r2.legs?.stand(lift);
    if (short > 0 && !hop?.go) { r2.body.position.y -= Math.min(short, 0.02); r2.legs.stand(lift); }
    facing = null; square = showing = false;
    wipe();
  }

  return {
    act, tick, pose, bot: b,
    // One of its performances (pure/bh22acts.js) at `t` seconds: on or beside a step, a tread or its dock it stays on the spot.
    perform(how, t) { showing = true; how(t, act); if (act.v !== null && !level(b.x, b.z, r2.pos.y, ground, 0.03)) act.v = act.w = 0; },
    // Backing up to a point, facing `yaw` (pure/drive.js); true once there.
    backUp: (to, yaw) => backUp(b, to, yaw, act),
    // Toward a point (or, `now`, squarely at once): its head, then its wheels.
    face(p, all = false) { if (Math.hypot(p.x - r2.pos.x, p.z - r2.pos.z) < 0.02) return; facing = Math.atan2(p.x - r2.pos.x, p.z - r2.pos.z); square ||= all; },
    head(yaw) { facing = yaw; square = true; },
    // How far it still has to turn to face a point.
    off: p => Math.abs(wrap(Math.atan2(p.x - r2.pos.x, p.z - r2.pos.z) - b.yaw)),
    // A jump on the spot, or `dist` metres on (back, below zero).
    jump(dist = 0, over = HOP.clear, then = null) { if (!hop) hop = { t: -HOP.crouch * 0.7, up: true, at: -1, dist: dist || 1e-4, over, then }; },
    get hopping() { return !!hop; },
    // On its way somewhere, and I am what stops it.
    get stopped() { return stopped && r2.route.length > 0; },
    // Whether it could jump back to (x, z): level ground, nothing in the way.
    fits: (x, z) => clearOf(x, z, r2.pos.y, 0.15) > 0 && level(x, z, r2.pos.y, ground, 0.03) && Math.abs(ground(x, z, r2.pos.y) - r2.pos.y) < 0.02,
    clearOf, open,
  };
}
