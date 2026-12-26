import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeBot, roll, wrap, TRACK } from '../../web/src/pure/drive.js';
import { VAC, vacAt, slides, LANE, planLanes, startLanes, workLanes, hose } from '../../web/src/pure/bh22tools.js';
import { PLANTS } from '../../web/src/pure/residents.js';
import { makeNav } from '../../web/src/pure/nav.js';

const DT = 1 / 60, meta = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url)));

test('the floor tool comes out through its open flaps, onto the floor in front of the wheels, and back the same way', () => {
  const p = {};
  vacAt(0, p); assert.deepEqual([p.flaps, p.y, p.z, p.arms, p.spin], [0, VAC.in[0], VAC.in[1], 0, 0]);
  vacAt(1, p); assert.ok(p.flaps === 1 && Math.abs(p.y - VAC.out[0]) < 1e-9 && Math.abs(p.z - VAC.out[1]) < 1e-9 && p.arms === 1 && p.spin === 1);
  let was = { y: VAC.in[0], z: VAC.in[1] };
  for (let k = 0; k <= 1; k += 0.01) {
    vacAt(k, p);
    // Its lowest side is 34 mm under the neck: the flaps are open before it moves, and it never goes under the floor.
    if (p.y < VAC.in[0] - 0.002) assert.ok(p.flaps > 0.9, `flaps ${p.flaps} at ${k}`);
    assert.ok(p.y >= VAC.out[0] - 1e-9);
    // While any of it is still up between the hips it keeps in line with the bay (its middle at 20 mm, room for 11 either way).
    if (p.y > 0.165) assert.ok(p.z < 0.031, `${p.z} at ${k}`);
    // The arms slide out only once it is down.
    if (p.arms > 0) assert.ok(p.y < 0.05);
    assert.ok(Math.hypot(p.y - was.y, p.z - was.z) < 0.01, 'no jump');
    was = { ...p };
  }
});

test('the tube reaches the head at every length, each section still inside the next', () => {
  const far = Math.hypot(VAC.top[0] - VAC.out[0], VAC.out[1] - VAC.top[1]), s = slides(far);
  assert.ok(Math.abs(s.at(-1) + VAC.section - far) < 1e-9);
  for (let i = 1; i < s.length; i++) assert.ok(s[i] - s[i - 1] < VAC.section - 0.004, `sections ${i - 1} and ${i} come apart`);
  assert.ok(slides(0.03).every(x => x === 0));
});

test('it works real lanes: side by side, there and back, turned at each end about one wheel', () => {
  const room = (x, z) => x > -1.2 && x < 1.2 && z > -0.3 && z < 1.6;
  const plan = planLanes({ x: 0, z: 0, yaw: 0.2 }, room);
  assert.ok(plan && plan.lanes === LANE.most, JSON.stringify(plan));
  const b = makeBot(0, 0, plan.yaw), job = startLanes(plan, b), act = { v: 0, w: 0 }, clean = new Set(), lanes = new Set();
  let t = 0, spun = 0;
  for (; t < 90 && workLanes(job, b, 0.36, act); t += DT) {
    roll(b, act.v, act.w, DT);
    assert.ok(room(b.x, b.z) || job.turning, `off its floor at ${b.x.toFixed(2)}, ${b.z.toFixed(2)}`);
    if (Math.abs(b.w) > 0.6 && Math.abs(b.v) < 0.25 * TRACK * Math.abs(b.w)) spun += Math.abs(b.w) * DT;
    if (!job.turning) lanes.add(job.n);
    // The head is 12 cm in front, 18 cm wide with its brushes.
    for (let s = -0.09; s <= 0.09; s += 0.02) clean.add(`${Math.round((b.x + Math.sin(b.yaw) * 0.12 + Math.cos(b.yaw) * s) / 0.04)},${Math.round((b.z + Math.cos(b.yaw) * 0.12 - Math.sin(b.yaw) * s) / 0.04)}`);
  }
  assert.ok(t < 60 && lanes.size === LANE.most, `${t.toFixed(0)} s, ${lanes.size} lanes`);
  assert.ok(spun < 0.5, `${spun.toFixed(2)} rad on the spot`);
  // Every bit of the block between the lanes' ends was gone over.
  let missed = 0, all = 0;
  for (let n = 0; n <= (plan.lanes - 1) * LANE.step; n += 0.04) for (let s = 0.25; s < plan.long; s += 0.04) {
    const x = Math.sin(plan.yaw) * s + Math.cos(plan.yaw) * plan.side * n, z = Math.cos(plan.yaw) * s - Math.sin(plan.yaw) * plan.side * n;
    all++;
    if (![-1, 0, 1].some(i => [-1, 0, 1].some(j => clean.has(`${Math.round(x / 0.04) + i},${Math.round(z / 0.04) + j}`)))) missed++;
  }
  assert.ok(missed / all < 0.01, `${missed} of ${all} missed`);
});

test('with no room for three lanes it does not start', () => { assert.equal(planLanes({ x: 0, z: 0, yaw: 0 }, (x, z) => Math.hypot(x, z) < 0.4), null); });

test('the hose goes up out of its head, over the rim and down to the soil, out of the port bead by bead', () => {
  for (const [rim, far] of [[0.43, 0.24], [0.53, 0.26], [0.63, 0.24]]) {
    const port = [0, 0.31, 0], end = [0, rim - 0.03 + 0.055, far], pts = [];
    const { whole } = hose(port, end, rim + 0.075, 1, 0.0115, (i, p) => { pts[i] = p; });
    assert.ok(Math.hypot(pts[0][0] - end[0], pts[0][1] - end[1], pts[0][2] - end[2]) < 0.002, 'the spout is over the soil');
    assert.ok(whole / 0.0115 < 110, `${(whole / 0.0115).toFixed(0)} beads`);
    // The rim is 5 cm nearer than where the water lands: over it with room for the hose, and never far up into the leaves.
    for (const p of pts) if (Math.abs(p[2] - (far - 0.055)) < 0.03) assert.ok(p[1] > rim + 0.02, `${p[1].toFixed(3)} over a rim at ${rim}`);
    assert.ok(Math.max(...pts.map(p => p[1])) < rim + 0.17, `${Math.max(...pts.map(p => p[1])).toFixed(3)} for a rim at ${rim}`);
    for (let i = 1; i < pts.length; i++) assert.ok(Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k])) < 0.0125, 'beads a bead apart');
    let n = 0;
    hose(port, end, rim + 0.075, 0.3, 0.0115, () => n++);
    assert.ok(n > 5 && n < pts.length * 0.35);
  }
});

test('it reaches over the plaited rim of the basket behind the piano, whose soil lies deeper', () => {
  const p = PLANTS.find(q => q.name === 'glass_plant'), end = [0, p.soil + 0.055, 0.42 - (p.r - 0.055)], pts = [];
  hose([0, 0.31, 0], end, p.rim + 0.075, 1, 0.0115, (i, q) => { pts[i] = q; });
  const over = pts.filter(q => q[2] > 0.42 - 0.227 && q[2] < 0.42 - 0.195);
  assert.ok(over.length && over.every(q => q[1] > p.rim + 0.012), `${Math.min(...over.map(q => q[1])).toFixed(3)} over a rim at ${p.rim}`);
  assert.ok(Math.max(...pts.map(q => q[1])) < p.rim + 0.17);
});

test('every plant it waters is a real one in the house, with floor beside it that it can get to', () => {
  const nav = makeNav({ floors: meta.floors, colliders: meta.colliders }, { off: n => meta.doors.some(d => d.collider === n && n !== 'secret_door') });
  for (const p of PLANTS) {
    const c = meta.colliders.find(k => k.name === p.name);
    assert.ok(c, `no box called ${p.name}`);
    const pot = [(c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, p.floor], way = nav.path([14.6, 9.4, 0], pot);
    assert.ok(way, `no way to ${p.name}`);
    const end = way.at(-1);
    assert.ok(Math.hypot(end[0] - pot[0], end[1] - pot[1]) < 0.95 && Math.abs(end[2] - p.floor) < 0.02, `${p.name}: stops at ${end}`);
    assert.ok(c.max[0] - c.min[0] > p.r * 2, 'the soil is inside the pot');
  }
});
