import * as THREE from 'three';
import { RIDE, SEAT, course, nearestOn, offTo } from './pure/together.js';
import { spring, sprung, wrap } from './pure/drive.js';

// Pishi rides on BH-22: it comes by where she is and stops with its back to her, she springs up on its top and sits there hunched
// up, her tail hanging down behind, while it drives her a round through the house, slowly. Back where they set off she jumps down.
// Whatever ends it before that, it stops, and she jumps down first of all (pishi.js).
export function makeRide({ begin, end, calm, near, free, pishi, jessi, r2, cat, bot, goTo, groundAt, all, now }) {
  const way = course(RIDE.way, true), { act, bot: wheels } = bot.moves, dome = r2.dome, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z), at = v => [v.x, -v.z], heading = (p, q) => Math.atan2(q.x - p.x, q.z - p.z);
  const place = s => { const [x, y] = way.at(s); return new THREE.Vector3(x, 0, -y); }, along = s => heading(place(s - 0.05), place(s + 0.05));
  const V = new THREE.Vector3(), LOOK = new THREE.Vector3(), TOP = new THREE.Vector3(), IN = new THREE.Matrix4();

  // ---------- her place on its top ----------
  const spot = ([x, z], y, out) => out.set(x, SEAT.top + y, z).applyMatrix4(dome.matrixWorld), turned = () => r2.facing + dome.rotation.y;
  let landed = -9, sway = 0;
  const mount = {
    paws(i, out) { spot(SEAT.paws[i], 0, V); out.x = V.x; out.y = V.y; out.z = V.z; out.yaw = turned(); },
    still: () => Math.abs(wheels.v) < 0.005 && Math.abs(wheels.w) < 0.03 && sway < 0.008,
    floor() {
      const { x, y, z } = r2.pos, me = now().player, clear = p => Math.abs(p.y - y) > 0.6 || Math.hypot(p.x - V.x, p.z - V.z) > 0.45;
      const [px, pz] = offTo([pishi.pos.x, pishi.pos.z], pishi.facing, (a, b) => { V.set(a, y, b); return bot.moves.clearOf(a, b, y, 0.16) > 0 && bot.moves.open(x, z, a, b) && clear(me) && clear(jessi.pos); });
      return new THREE.Vector3(px, groundAt(px, pz, y + 0.1), pz);
    },
  };
  // Every frame while she is on it or about to be, whatever else it has been told by then: its top level, straight and still.
  function carry() {
    if (!pishi.riding && !pishi.hop?.mount) return;
    act.level = true; act.headYaw = act.headPitch = 0; act.gazeY = 0.01;
    // It gives under her as she lands, and comes up again only once she is down.
    if (!pishi.hop?.b.mount) act.y = -0.012 - 0.022 * Math.max(0, 1 - (now().t - landed) / 0.2);
  }
  const box = () => { const { x, y, z } = r2.pos, r = 0.09 * (Math.abs(Math.sin(r2.facing)) + Math.abs(Math.cos(r2.facing))); return { x0: x - r, x1: x + r, y0: y, y1: y + 0.312, z0: z - r, z1: z + r }; };
  // How she is held there: each a weight on a spring, from how she came down. `sat`: how far she has settled into her seat.
  const S = Object.fromEntries(['w', 's', 'y', 'pitch', 'flex', 'turn', 'sat', 'roll', 'nod', 'aside', 'acc'].map(k => [k, spring()]));
  let held = false, was = null;
  function comes(dt) {
    V.copy(pishi.pos).applyMatrix4(IN.copy(dome.matrixWorld).invert());
    const { m } = pishi, is = { w: V.x, s: V.z, y: V.y - SEAT.top, pitch: m.pitch, flex: m.flex, turn: wrap(pishi.facing - turned()), nod: m.nod, roll: m.roll, sat: 0, aside: 0, acc: 0 };
    if (was) for (const k in is) S[k].v = (is[k] - was[k]) / dt;
    for (const k in is) S[k].x = is[k];
    was = is;
  }
  function after(dt) {
    const { m } = pishi, up = pishi.hop?.b.mount;
    if (!dt) return;
    if (!pishi.riding && !up) {
      held = false; was = null; m.perched = m.aside = 0;
      // Beside it, or on her way down, her tail goes round it.
      if (pishi.hop?.mount || (Math.abs(pishi.pos.y - r2.pos.y) < 0.2 && flat(pishi.pos, r2.pos) < 0.7)) m.solid = [...m.solid, box()];
      return;
    }
    dome.updateWorldMatrix(true, false);
    sway = V.setFromMatrixPosition(dome.matrixWorld).distanceTo(TOP) / dt; TOP.copy(V);
    // Springing off, she comes up out of her seat; springing up, it is seen how she comes.
    if (m.jump && pishi.riding) { m.perched = S.sat.x * (1 - THREE.MathUtils.smoothstep(m.jump.t, 0, m.jump.plan.off * 0.9)); m.down = m.perched; held = false; return; }
    if (!pishi.riding) { if (m.jump) comes(dt); return; }
    if (!held) { held = true; landed = now().t; comes(dt); }
    const t = now().t, lat = wheels.v * wheels.w, go = (k, to, hz, damp = 1) => sprung(S[k], to, dt, hz, damp);
    // Into the bend a little and against the push, her tail out the other way.
    const acc = go('acc', wheels.a, 1.4), back = clamp(-0.12 * acc, -0.08, 0.08), roll = go('roll', clamp(-0.26 * lat, -0.13, 0.13), 1.3, 0.8), sat = clamp(go('sat', 1, 2), 0, 1);
    spot([go('w', SEAT.at[0], 2), go('s', SEAT.at[1], 1.2)], go('y', SEAT.up + 0.035 * Math.abs(roll) + 0.16 * Math.max(0, back), 1.2), pishi.pos);
    m.pitch = go('pitch', SEAT.pitch + back, 1.8); m.flex = go('flex', SEAT.flex, 2);
    m.roll = roll; m.nod = go('nod', SEAT.nod, 1.5); m.ahead += -m.ahead * Math.min(1, dt * 6);
    m.aside = go('aside', 0.2 * Math.sin(t * 0.9) + 0.1 * Math.sin(t * 2.3) - 0.9 * lat, 1.1, 0.7);
    m.perched = m.down = sat;
    pishi.facing = m.hips = m.chest = turned() + go('turn', 0, 2);
    m.hipsY = m.chestY = pishi.pos.y; m.below = pishi.pos.y - r2.pos.y - 0.015;
    m.paws.paws.forEach((p, i) => mount.paws(i, p));
    m.px = pishi.pos.x; m.py = pishi.pos.y; m.pz = pishi.pos.z;
    pishi.root.position.copy(pishi.pos); pishi.root.rotation.y = pishi.facing;
  }

  // ---------- the story ----------
  function start() {
    const g = begin('ride', { pishi: ['ride'], bh22: ['ride'] });
    bot.fresh(); r2.state = 'ride';
    Object.assign(g, { s: nearestOn(way, at(pishi.pos)).s + RIDE.behind, does: 'comes', tick: () => tick(g), over: () => over(g) });
    g.to = g.s + way.long;
    play(g, g.her = cat.begin('ride', { rest: pishi.m.pose === 'sit' ? 'sit' : 'stand' }));
  }
  async function play(g, s) {
    const th = along(g.s), behind = () => [r2.pos.x - Math.sin(r2.facing) * RIDE.behind, -(r2.pos.z - Math.cos(r2.facing) * RIDE.behind), 0];
    if (!await g.step(done => goTo(r2, [...way.at(g.s), 0], done))) { end(); return; }
    g.does = 'turns'; g.th = th;
    await g.until(() => Math.abs(wrap(th - r2.facing)) < 0.03 && Math.abs(wheels.v) < 0.01);
    // It looks round at her: up you get.
    g.does = 'asks'; bot.chirp(); bot.say('hop on?');
    await s.wait(1.1);
    pishi.rest = 'stand';
    const [x, y] = behind();
    // Turned to her place first: from so near she cannot curve on to it, and would go round it for another try.
    if (Math.hypot(pishi.pos.x - x, pishi.pos.z + y) > 0.06) {
      await s.face(heading(pishi.pos, { x, z: -y }));
      if (!await s.at(behind(), 0.5)) { end(); return; }
    }
    g.does = 'waits';
    await s.face(r2.facing);
    await s.wait(0.6);
    dome.updateWorldMatrix(true, false);
    await s.hop(Object.assign(spot(SEAT.land, 0, new THREE.Vector3()), { mount }));
    bot.feel('happy', 3);
    await s.wait(1.5);
    // Off they go, once round.
    g.does = 'rides'; bot.chirp(); s.purr(7);
    const n = Math.round(way.long / 0.3), points = Array.from({ length: n }, (_, i) => place(g.s + (i + 1) * way.long / n));
    if (!await g.step(done => bot.roll(points, done))) { end(); return; }
    g.does = 'sits';
    await s.wait(1.2);
    await s.down();
    // It is as pleased as she is.
    g.does = 'done'; bot.yay(); bot.feel('love', 2.5);
    await s.face(heading(pishi.pos, r2.pos));
    pishi.want.blink = 1;
    await s.wait(1);
    pishi.want.blink = 0;
    await s.wait(1);
    end();
  }
  // I stand before them, or right by them.
  function inWay(me) {
    if (Math.abs(me.y - r2.pos.y) > 0.6) return false;
    const x = me.x - r2.pos.x, z = me.z - r2.pos.z, sin = Math.sin(r2.facing), cos = Math.cos(r2.facing), on = x * sin + z * cos;
    return Math.min(flat(me, r2.pos), flat(me, pishi.pos)) < RIDE.near || (on > 0 && on < RIDE.ahead && Math.abs(x * cos - z * sin) < 0.4);
  }
  function tick(g) {
    const c = g.ctx(), { player: me, head } = c, { does } = g, t = now().t;
    if (!calm(c) || inWay(me)) { end(); return; }
    const toHer = clamp(wrap(heading(r2.pos, pishi.pos) - r2.facing), -1.1, 1.1);
    if (does === 'turns') bot.moves.head(g.th); else if (does === 'asks') { act.headYaw = toHer; act.headPitch = -0.08; } else if (does === 'waits') act.headYaw = 0; else if (does === 'done') bot.moves.face(pishi.pos);
    const beside = p => Math.abs(wrap(heading(pishi.pos, p) - pishi.facing));
    // She watches it, but for when it is behind her.
    if (does !== 'rides') { pishi.gaze = pishi.riding ? spot([0, 1.4], 0.12, LOOK) : beside(r2.pos) < 1.7 ? LOOK.copy(r2.pos).setY(r2.pos.y + 0.3) : null; return; }
    while (g.s < g.to && flat(place(g.s + 0.04), r2.pos) < flat(place(g.s), r2.pos)) g.s += 0.04;
    // Softly off, softly to a stop.
    r2.speed = Math.min(RIDE.speed, wheels.v + RIDE.soft / 10, 0.05 + Math.sqrt(2 * 0.3 * Math.max(0, g.to - g.s - 0.05)));
    // Her eyes on the way ahead; now and then on me, and shut slowly.
    const part = t % 12;
    pishi.gaze = part > 8 && part < 10.5 && beside(head) < 1.1 && flat(pishi.pos, head) < 5 ? LOOK.copy(head) : LOOK.copy(place(g.s + 1.3)).setY(r2.pos.y + 0.32);
    pishi.want.blink = part > 5 && part < 6.2 ? 1 : 0;
  }
  function over(g) {
    bot.met();
    if (r2.state === 'ride') { bot.fresh(); Object.assign(r2, { state: 'pause', timer: 3 }); }
    if (pishi.state === 'ride') g.her.off();
  }
  const level = a => Math.abs(a.pos.y) < 0.05;
  const can = c => calm(c) && free.pishi() && free.bh22() && level(pishi) && level(r2) && near(pishi.pos, c, 12) && !near(pishi.pos, c, 1.2) && flat(pishi.pos, jessi.pos) > 1.2 && nearestOn(way, at(pishi.pos)).far < RIDE.by;
  return { show: { ride: { a: all, states: ['ride'], go: start, stop: end, can } }, carry, after };
}
