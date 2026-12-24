import test from 'node:test';
import assert from 'node:assert/strict';
import { loadFigure } from './figure.mjs';
import { makeBody } from '../../web/src/idle/body.js';
import { MOVES } from '../../web/src/idle/moves.js';
import { makeMove } from '../../web/src/idle/curve.js';
import { makeChooser, whatFits } from '../../web/src/idle/choose.js';
import { makeGaze } from '../../web/src/idle/gaze.js';
import { between, fade } from '../../web/src/idle/ease.js';
import { vec } from '../../web/src/idle/rig.js';

const seeded = (n = 7) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const HERE = { watch: true, pocket: true, record: false, hour: 14, outside: false };

test('what he does goes with where he is, the hour and what he wears; the plain ones are always there', () => {
  assert.deepEqual(whatFits(HERE), { plain: ['stretch', 'neck', 'watch', 'pocket'], special: [] });
  assert.deepEqual(whatFits({ ...HERE, watch: false, pocket: false }).plain, ['stretch', 'neck']);
  for (const [k, id] of [['record', 'nod'], ['outside', 'view']]) assert.deepEqual(whatFits({ ...HERE, [k]: true }).special, [id]);
  for (const h of [23, 0, 4]) assert.deepEqual(whatFits({ ...HERE, hour: h }).special, ['yawn']);
  for (const h of [5, 12, 22]) assert.deepEqual(whatFits({ ...HERE, hour: h }).special, []);
  assert.deepEqual(whatFits({ ...HERE, pet: true }).special, ['stroke']);
  for (const ids of Object.values(whatFits({ ...HERE, record: true, outside: true, hour: 23 }))) for (const id of ids) assert.ok(MOVES[id], id);
});

test('the first after about 12 seconds, then every 20 to 40, never the same one twice in a row, half of them special in a special place', () => {
  const c = makeChooser(seeded()), waits = []; let ids = [];
  const wait = () => { let t = 0; while (!c.due(0.1)) t += 0.1; return t; };
  waits.push(wait()); assert.ok(waits[0] > 9.5 && waits[0] < 14.5, waits[0]);
  for (let i = 0; i < 400; i++) { ids.push(c.next(HERE)); c.done(); const w = wait(); assert.ok(w > 19.5 && w < 40.5, w); }
  assert.ok(ids.every((id, i) => id !== ids[i - 1])); assert.equal(new Set(ids).size, 4);
  ids = Array.from({ length: 1000 }, () => c.next({ ...HERE, record: true })); assert.ok(ids.every((id, i) => id !== ids[i - 1]));
  const share = ids.filter(id => id === 'nod').length / ids.length; assert.ok(share > 0.4 && share < 0.6, share);
  c.alone(); const again = wait(); assert.ok(again > 9.5 && again < 14.5, 'left alone again');
});

test('his look goes somewhere, stays, and goes elsewhere; the chest follows part of the way; he blinks', () => {
  const g = makeGaze(seeded(3)), spots = [[40, 5], [-30, -8]]; let far = 0, stays = 0, blinks = 0, was = 0, lid = 0, fastest = 0;
  for (let i = 0; i < 60 * 60; i++) { const s = g.tick(1 / 60, spots, false), speed = Math.abs(s.yaw - was) * 60; was = s.yaw; far = Math.max(far, Math.abs(s.yaw + s.chest)); fastest = Math.max(fastest, speed); if (speed < 1) stays++; if (s.lids > 0.5 && lid <= 0.5) blinks++; lid = s.lids; }
  assert.ok(far > 30 && far <= 53, `as far as ${far}`); assert.ok(stays / 3600 > 0.5, `still ${stays / 36}% of the time`); assert.ok(blinks > 8 && blinks < 40, `${blinks} blinks a minute`); assert.ok(fastest > 40 && fastest < 400, `${fastest} degrees a second at most`);
  for (let i = 0; i < 90; i++) g.tick(1 / 60, spots, true); const s = g.tick(1 / 60, spots, true); assert.ok(Math.abs(s.yaw) < 1.5 && Math.abs(s.pitch) < 1.5, 'straight ahead while he is busy');
});

test('what is left of a pose goes from where it was, at the speed it had, to nothing', () => {
  const at = t => fade(0.4, 2, t, 0.36), h = 1e-5;
  assert.ok(Math.abs(at(0) - 0.4) < 1e-12 && Math.abs((at(h) - at(0)) / h - 2) < 1e-3 && Math.abs(at(0.36 - h)) < 1e-9 && at(0.36) === 0);
});

// ---- the whole of him: standing, a movement, and out of it into a walk at any moment
const fig = loadFigure('web/assets/behbod_v3.glb'), FPS = 60, dt = 1 / FPS, SPEED = 1.35;
function him() {
  const rig = fig.rig(), open = rig.Q.map(q => Float64Array.from(q)); fig.clips.Idle_Loop.pose(rig, 0); const body = makeBody(rig, open);
  const base = (walk, k) => { fig.clips.Idle_Loop.pose(rig, 0); if (walk < 1) { rig.P[body.HIPS].set(body.stand.p); for (const [i, q] of body.stand.q) rig.Q[i].set(q); } if (walk > 0) fig.clips.Walk_Loop.pose(rig, k % fig.clips.Walk_Loop.secs, walk); rig.fk(); };
  return { rig, body, base };
}
// He does `id` until `cut` seconds into it and then walks off; what every joint and foot did on the way.
function walkOff(id, cut) {
  const { rig, body, base } = him(), move = makeMove(MOVES[id]()), P = [0, 0, 0], names = Object.keys(rig.at), last = rig.Q.map(q => Float64Array.from(q)), o = vec(), foot = { l: vec(), r: vec() };
  const speed = rig.Q.map(() => 0), out = { jump: 0, joint: '', kick: 0, slide: 0, under: 9, after: 0 }; let walking = 0, k = 0.92, v = 0;
  for (let i = 0; i < 40; i++) { base(0, 0); body.over(dt, { on: true }, P, 0); }
  for (let i = 0, t = 0; i < 10 * 60; i++) {
    const on = t < cut; if (on) t += dt; else { walking += dt; v = Math.min(SPEED, walking / 0.25 * SPEED); P[2] += v * dt; k += dt * v / SPEED; if (walking > 1.2) break; }
    base(on ? 0 : Math.min(1, walking * 6), k); const did = body.over(dt, { on, move: on ? move : null, t }, P, 0); if (!on && !did) { out.after = walking; break; }
    rig.fk(); const feet = {}; for (const s of 'lr') { const f = rig.WP[rig.at['foot_' + s]], b = rig.WP[rig.at['ball_' + s]]; feet[s] = [b[0], b[1], b[2] + P[2]]; out.under = Math.min(out.under, b[1], f[1] - 0.06); }
    for (let j = 0; j < rig.n; j++) { const w = Math.hypot(...between(o, rig.Q[j], last[j])) / dt; if (i > 0 && !on && walking < 2 * dt) { const d = Math.abs(w - speed[j]); if (d > out.kick) { out.kick = d; out.joint = names[j]; } } if (i > 0 && w * dt > out.jump) { out.jump = w * dt; out.by = `${names[j]} ${on ? 'at ' + t.toFixed(2) : 'walking ' + walking.toFixed(2)}`; } speed[j] = w; last[j].set(rig.Q[j]); }
    // A foot on the floor that stays on it does not move over it.
    if (!on) for (const s of 'lr') { const [x, y, z] = feet[s], f = foot[s]; if (y < 0.03 && f[1] < 0.03 && walking < 0.3 && walking > dt) out.slide = Math.max(out.slide, Math.hypot(x - f[0], z - f[2]) / dt); }
    for (const s of 'lr') foot[s].set(feet[s]);
  }
  return out;
}
test('walking off ends a movement at once: no joint jumps, the arms keep their speed, and all of it is over within three quarters of a second', () => {
  for (const [id, cuts] of Object.entries({ stretch: [1.2, 2.8, 4], neck: [2], watch: [1, 2.5], nod: [3], yawn: [1, 3], view: [3], pocket: [3] })) for (const cut of cuts) {
    const r = walkOff(id, cut); assert.ok(r.jump < 0.36, `${id} at ${cut}: ${r.by} turned ${(r.jump * 57.3).toFixed(0)} degrees in one frame`); assert.ok(r.kick < 7, `${id} at ${cut}: ${r.joint} changed its speed by ${r.kick.toFixed(1)} rad/s at once`); assert.ok(r.after > 0 && r.after < 0.8, `${id} at ${cut}: over after ${r.after}`); assert.ok(r.under > -0.02, `${id} at ${cut}: a foot ${r.under} under the floor`);
  }
});
