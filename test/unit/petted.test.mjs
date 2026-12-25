import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeCollision } from '../../web/src/pure/collide.js';
import { TREE, SEATS, inPocket } from '../../web/src/pure/residents.js';
import { makeNav } from '../../web/src/pure/nav.js';
import { BACK, PETS, REST, beside, rubs, crouchTo, strokes, makeFelt, raised, leanFor, bendTo, shoulderTo, span, lifted, lift } from '../../web/src/pure/petted.js';

const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);

test('my hand strokes her from her head to her hips, never against her fur, no two times the same', () => {
  const lengths = new Set();
  for (let seed = 1; seed < 30; seed++) {
    const plan = strokes(3, seeded(seed * 7919)), dt = 1 / 60;
    let was = plan.at(-1), runs = [], from = null;
    assert.deepEqual(was, { at: REST, up: 0 }); assert.deepEqual(plan.at(plan.secs + 1), { at: REST, up: 0 });
    for (let t = 0; t < plan.secs; t += dt) {
      const s = plan.at(t);
      assert.ok(Math.abs(s.at - was.at) < 0.05 && Math.abs(s.up - was.up) < 0.01, `it jumps at ${t.toFixed(2)} s`);
      assert.ok(s.at > -0.03 && s.at < 1.01 && s.up >= 0 && s.up < 0.05, JSON.stringify(s));
      // Up toward her head only in the air, but for the scratch behind her ears.
      if (s.at < was.at - 1e-6) assert.ok(s.up > 0 || was.up > 0 || s.at < 0.15, `against her fur at ${t.toFixed(2)} s`);
      if (s.at > was.at && !s.up && s.at > 0.15) from ??= t; else if (from !== null && s.up) { runs.push(+(t - from).toFixed(2)); from = null; }
      was = s;
    }
    assert.equal(runs.length, 3, `${runs}`);
    lengths.add(runs.join());
  }
  assert.equal(lengths.size, 29);
});

test('on her belly my hand goes to and fro across one place, evenly, and ends where it began', () => {
  for (let seed = 1; seed < 20; seed++) {
    const plan = rubs(4, 0.7, seeded(seed * 7919)), dt = 1 / 60; let was = plan.at(-1), most = 0, least = 0;
    assert.deepEqual(was, { at: 0.7, across: 0, up: 0 }); assert.deepEqual(plan.at(plan.secs + 1), was);
    for (let t = 0; t < plan.secs; t += dt) { const s = plan.at(t); assert.ok(Math.abs(s.across - was.across) < 0.005 && Math.abs(s.at - was.at) < 0.005 && Math.abs(s.at - 0.7) < 0.02, `it jumps at ${t.toFixed(2)} s`); most = Math.max(most, s.across); least = Math.min(least, s.across); was = s; }
    assert.ok(most > 0.019 && least < -0.019 && most < 0.033 && least > -0.033, `${least} to ${most}`);
  }
});

test('each of them stands as far before me as she is petted at, and only on the side her clip has room for', () => {
  for (const [who, p] of Object.entries(PETS)) { const { spot } = beside([0, 0, 0], 0, 1, p.ahead); near(spot[1], -p.ahead); assert.ok(BACK[who].length === 6 && p.held > 0.3 && Object.values(p.ways).every(w => w.span[0] < w.span[1] && w.rest >= w.span[0] && w.rest <= w.span[1]), who); }
  assert.deepEqual(PETS.jessi.ways.belly.sides, [1]);
});

test('under my hand her head comes up into it, then her back and her hips as it goes along, a little after it', () => {
  const f = makeFelt(seeded(5)), at = {}, dt = 1 / 60;
  for (let t = 0; t < 1; t += dt) f.step(dt, 0.03, 1);
  assert.ok(f.head > 0.9 && f.lids > 0.9 && Math.abs(f.tilt) > 0.12 && Math.abs(f.tilt) < 0.35 && f.rump < 0.01 && f.back < 0.01, JSON.stringify(f));
  for (let t = 0; t < 1.5; t += dt) {
    f.step(dt, 0.03 + 0.92 * t / 1.5, 1);
    for (const k of ['head', 'chin', 'back', 'rump']) if (f[k] > (at[k]?.v ?? 0)) at[k] = { v: f[k], t };
    assert.ok(f.peak < 0.03 + 0.92 * t / 1.5 + 1e-9 || f.peak < REST + 1e-9, 'the rise never runs ahead of the hand');
  }
  assert.ok(at.chin.t < at.back.t && at.back.t <= at.rump.t && f.rump > 0.6 && f.head < 0.05, JSON.stringify(at));
  assert.ok(raised(f, 1) > 0.012 && raised(f, 1) < 0.04 && raised(f, 0.2) < 0.003, 'her hips up, her neck not');
});

test('she leans into it another way each time, and lets go of it all when the hand is gone', () => {
  const f = makeFelt(seeded(11)), dt = 1 / 60, tilts = [];
  for (let n = 0; n < 12; n++) {
    for (let t = 0; t < 0.8; t += dt) f.step(dt, 0.04, 1);
    tilts.push(f.tilt);
    for (let t = 0; t < 1.2; t += dt) f.step(dt, 0.2 + 0.6 * t, 1);
  }
  assert.ok(tilts.some(t => t > 0) && tilts.some(t => t < 0) && new Set(tilts.map(t => t.toFixed(2))).size > 6, tilts.map(t => t.toFixed(2)).join());
  near(f.since, 0);
  for (let t = 0; t < 4; t += dt) f.step(dt, 0.4, 0);
  for (const k of ['head', 'chin', 'tilt', 'ears', 'lids', 'back', 'rump', 'tail']) near(f[k], 0, 2e-3);
  near(f.since, 4, 0.03);
  assert.equal(raised(makeFelt(), 0.5), 0);
});

test('my hand rises and sinks evenly however few pictures a second there are, and never into her', () => {
  for (const fps of [20, 30, 40, 60, 144]) {
    const s = lifted(), dt = 1 / fps; let last = 0;
    for (let i = 0; i < 2 * fps; i++) { const x = lift(s, 0.03, -1, dt); assert.ok(x >= last - 1e-9 && x <= 0.0301, `${fps}: up to ${x}`); last = x; }
    assert.ok(Math.abs(last - 0.03) < 1e-4);
    for (let i = 0; i < 2 * fps; i++) { const x = lift(s, -0.03, 0.01, dt); assert.ok(x <= last + 1e-9 && x >= 0.01, `${fps}: down to ${x}`); last = x; }
    assert.equal(last, 0.01);
    // As uneven as her fur makes it.
    for (let i = 0; i < 20 * fps; i++) assert.ok(Math.abs(lift(s, 0.02 * Math.sin(i * 1.7), -1, dt)) < 0.05, `${fps}: thrown about`);
  }
});

test('to be petted she stands ahead of me under my right hand, side on', () => {
  for (const way of [0, 1.2, -2.7]) for (const side of [1, -1]) {
    const me = [3, 4, 0.45], { spot, face } = beside(me, way, side), v = [spot[0] - me[0], spot[1] - me[1]];
    const on = v[0] * Math.sin(way) - v[1] * Math.cos(way), right = -v[0] * Math.cos(way) - v[1] * Math.sin(way);
    near(on, 0.43); near(right, side > 0 ? 0.17 : 0.08); assert.equal(spot[2], 0.45);
    assert.ok(Math.abs(Math.cos(face - way)) < 0.2 && Math.sign(Math.sin(face - way)) === side, 'her head to my left, or to my right');
  }
  assert.equal(crouchTo(0), 1); assert.ok(crouchTo(0.534) > 0.3 && crouchTo(0.534) < 0.6); assert.equal(crouchTo(1.5), 0);
  assert.equal(BACK.pishi[0][0], 'head'); assert.equal(BACK.pishi.at(-1)[0], 'hips');
});

test('my back bends just far enough for my hand to get to her, and no further than it can', () => {
  const spine = [[[0, 0.8, 0], 0.4], [[0, 0.95, 0], 0.35], [[0, 1.1, 0], 0.25]], shoulder = [-0.14, 1.28, 0], axis = [1, 0, 0];
  const bend = (at, most) => leanFor(shoulder, at, 0.45, spine, axis, most);
  assert.deepEqual(bend([-0.14, 1, 0.3]), { lean: 0, short: 0 });
  const low = bend([-0.14, 0.84, 0.34]), lower = bend([-0.14, 0.62, 0.4]);
  assert.ok(low.lean > 0.2 && lower.lean > low.lean && lower.lean <= 0.95 && !low.short && lower.short > 0.05, `${low.lean} ${lower.lean}`);
  const far = bend([-0.14, 0, 2]);
  assert.ok(far.lean <= 0.95 && far.short > 1, `${far.lean} ${far.short}`);
  assert.ok(bend([-0.14, 0.62, 0.4], 0.3).lean <= 0.3 && bend([-0.14, 0.62, 0.4], 0.3).short > 0.05);
  // Over one on the floor I bend low, to one as high as my face hardly.
  assert.equal(bendTo(0), 0.95); near(bendTo(1.25), 0.3); assert.equal(shoulderTo(0.45), 0); near(shoulderTo(1.25), 0.6);
  for (let up = 0; up < 1.5; up += 0.05) assert.ok(bendTo(up + 0.05) <= bendTo(up));
});

test('my hand goes over as much of her back as my arm gets to', () => {
  assert.deepEqual(span([0, 0, 0, 0, 0]), [0, 1]);
  assert.deepEqual(span([0, 0, 0.005, 0.1, 0.2]), [0, 0.5], 'her head to me: her head and her neck');
  assert.deepEqual(span([0.2, 0.1, 0, 0, 0]), [0.5, 1], 'her tail to me');
  assert.deepEqual(span([0, 0.1, 0, 0, 0.1]), [0.5, 0.75], 'the longest piece, never over a gap');
  assert.deepEqual(span([0.3, 0.2, 0.1, 0.2, 0.3]), [0.5, 0.5], 'out of reach: the nearest');
});

const W = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url))), nav = makeNav(W, { off: n => n === 'slider_slide' });
const lastSteps = { 'the cat tree': [TREE.reach, [TREE.gap, TREE.before], TREE.seat], ...Object.fromEntries(Object.entries(SEATS).map(([n, s]) => [`the ${n}`, [null, [s.pet], s.seat]])) };
for (const [on, [from, legs, her]] of Object.entries(lastSteps)) test(`to pet her on ${on} I walk as near as it lets me, and she is within my arm`, () => {
  const start = from || nav.path([12, 9, 0], legs[0]).at(-1), col = makeCollision(W), me = { x: start[0], y: start[2], z: -start[1] };
  if (from) assert.ok(inPocket(TREE.before) && !inPocket(from)); else assert.ok(Math.hypot(start[0] - legs[0][0], start[1] - legs[0][1]) < 0.5);
  for (const [x, y] of legs) for (let i = 0; i < 120; i++) {
    const dx = x - me.x, dz = -y - me.z, far = Math.hypot(dx, dz), step = Math.min(far, 2.2 / 60);
    if (far > 1e-6) { me.x += dx / far * step; me.z += dz / far * step; }
    col.pushOut(me);
  }
  assert.ok(Math.hypot(me.x - her[0], me.z + her[1]) < 0.65, `${me.x.toFixed(2)} ${(-me.z).toFixed(2)}`);
});
