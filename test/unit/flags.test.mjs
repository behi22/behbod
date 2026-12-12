// The crowd's flags (pure/flags.js): waved with the crowd's mood, the cloth hanging and flying from its pole the way a
// cloth does, held in both fists, and given to fans with room round them. And the fan who catches a ball out of play
// holds it up between his palms.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAN, CATCH, makeCrowd, crowdSees, stepCrowd, armJoints } from '../../web/src/games/pure/crowd.js';
import { FLAGS, POLE_ARMS, BREEZE, gripAt, waveFlag, followAir, poleOf, shapeCloth, pickHolders } from '../../web/src/games/pure/flags.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
// A flag waved for `secs` in a crowd that has just seen `what` (for side 0): its widest swing, how fast it swings, how
// far it is lowered.
function waved(what, kind, secs = 2) {
  const c = makeCrowd(), f = {}, dt = 1 / 60;
  if (what) crowdSees(c, what, what === 'away' ? 1 : 0);
  if (what === 'away') crowdSees(c, 'goal', 1);
  let widest = 0, turns = 0, last = 0;
  for (let t = 0; t < secs; t += dt) {
    stepCrowd(c, dt, () => 0.99);
    waveFlag(c, f, 0, dt, kind);
    if (t > 0.5) { widest = Math.max(widest, Math.abs(f.tilt)); if (Math.sign(f.tilt) !== Math.sign(last)) turns++; }
    last = f.tilt;
  }
  return { widest, hz: turns / 2 / (secs - 0.5), lower: f.lower };
}

test("a flag is waved with its side's mood in slow, even swings: wider and quicker on a goal (still under a swing a second, a big flag narrower and slower), a little at a chance, swaying when calm, lowered when the other side scores", () => {
  const goals = {};
  for (const kind of ['hand', 'big']) {
    const calm = waved(null, kind), goal = waved('goal', kind, 4), chance = waved('shot', kind, 1.5), down = waved('away', kind);
    goals[kind] = goal;
    assert.ok(calm.widest < 0.08 && calm.hz < 0.5, `${kind} calm: ${JSON.stringify(calm)}`);
    assert.ok(goal.widest > FLAGS[kind].swing * 0.8 && goal.widest < 0.4 && goal.hz > 0.45 && goal.hz < 1, `${kind} goal: ${JSON.stringify(goal)}`);
    assert.ok(chance.widest > calm.widest * 1.5 && chance.widest < goal.widest, `${kind} chance: ${JSON.stringify(chance)}`);
    assert.ok(down.lower > 0.6 && down.widest < 0.03, `${kind} the other side scored: ${JSON.stringify(down)}`);
  }
  assert.ok(goals.big.widest < goals.hand.widest && goals.big.hz < goals.hand.hz, `a big flag calmer: ${JSON.stringify(goals)}`);
});

test("through a goal's waving the cloth follows its pole smoothly: its free end never whips over to the pole's other side, nor moves faster than a walk (posed 40 times a second, as the stadium does)", () => {
  for (const kind of ['hand', 'big']) {
    const c = makeCrowd(), f = {}, dt = 1 / 40, nu = 8, nv = 5, out = new Float32Array(nu * nv * 3), away = [0, 0, -1], along = [1, 0, 0], wind = [BREEZE[0], 0, -BREEZE[1]];
    crowdSees(c, 'goal', 0);
    let tip = null, was = null, fastest = 0, flips = 0, side = 0;
    for (let t = 0; t < 5; t += dt) {
      stepCrowd(c, dt, () => 0.99);
      waveFlag(c, f, 0, dt, kind);
      const p = poleOf([0, 1.9, 0], away, along, f.tilt, f.lower, kind);
      if (tip) followAir(wind, p.tip, tip, dt);
      tip = [...p.tip];
      shapeCloth(out, 0, p.tip, p.up, wind, away, t, 0.7, kind, nu, nv);
      // The top corner of its free end, and which side of the pole (along the row) it flies.
      const end = [out[(nu - 1) * 3], out[(nu - 1) * 3 + 1], out[(nu - 1) * 3 + 2]], s = Math.sign(end[0] - p.tip[0]);
      if (was) fastest = Math.max(fastest, Math.hypot(end[0] - was[0], end[1] - was[1], end[2] - was[2]) / dt);
      if (side && s && s !== side) flips++;
      if (s) side = s;
      was = end;
    }
    assert.ok(flips === 0 && fastest < 4, `${kind}: over to the pole's other side ${flips} times, its free end up to ${fastest.toFixed(1)} m/s`);
  }
});

// The cloth for a pole at the origin's grip, its way up `up`, in wind `w`; the fans' side of it is away (-z here).
function cloth(kind, up, w, t = 0.4) {
  const k = FLAGS[kind], nu = 9, nv = 6, out = new Float32Array(nu * nv * 3), p = poleOf([0, 1.9, 0], [0, 0, -1], [1, 0, 0], Math.asin(up), 0, kind);
  shapeCloth(out, 0, p.tip, p.up, w, [0, 0, -1], t, 0.7, kind, nu, nv);
  const pts = []; for (let i = 0; i < out.length; i += 3) pts.push([out[i], out[i + 1], out[i + 2]]);
  return { pts, p, k, nu, nv };
}

test('the cloth flies from its pole the way a cloth does: hanging in still air, streaming out in a wind, rippling more at its free end, never back over the fans behind (nor a hand flag out over the row in front)', () => {
  const r = seeded(3);
  for (const kind of ['hand', 'big']) {
    const still = cloth(kind, 0, [0, 0, 0]), windy = cloth(kind, 0, [6, 0, 0]), { k, nu, nv } = still;
    const free = c => c.pts[(nv - 1) * nu + nu - 1], hoistFoot = c => c.pts[(nv - 1) * nu];
    // Still: the free end hangs well below where the cloth leaves the pole; in a wind it streams out to nearly level.
    assert.ok(hoistFoot(still)[1] - free(still)[1] > k.fly * 0.45, `${kind} hangs: ${hoistFoot(still)[1].toFixed(2)} to ${free(still)[1].toFixed(2)}`);
    assert.ok(Math.abs(hoistFoot(windy)[1] - free(windy)[1]) < k.fly * 0.25 && free(windy)[0] > k.fly * 0.8, `${kind} streams: ${free(windy).map(v => v.toFixed(2))}`);
    // Every point stays the length of the cloth from the pole at most, the hoist on the pole.
    for (let j = 0; j < nv; j++) {
      const a = windy.pts[j * nu], tip = windy.p.tip;
      assert.ok(Math.abs(Math.hypot(a[0] - tip[0], a[1] - tip[1], a[2] - tip[2]) - (j / (nv - 1)) * k.hoist) < 1e-6, 'the hoist runs down the pole');
    }
    for (let n = 0; n < 200; n++) {
      const w = [(r() - 0.5) * 12, (r() - 0.5) * 4, (r() - 0.5) * 12], c = cloth(kind, (r() - 0.5) * 1.2, w, r() * 10);
      // Out from the plane of its pole and the row, toward the fans behind (-z): never more than its ripple.
      const [, uy, uz] = c.p.up, out = [0, uz, -uy], nl = Math.hypot(...out);
      for (const p of c.pts) {
        const back = ((p[0] - c.p.tip[0]) * out[0] + (p[1] - c.p.tip[1]) * out[1] + (p[2] - c.p.tip[2]) * out[2]) / nl;
        assert.ok(back < k.fly * 0.13, `${kind} back over the fans behind by ${back.toFixed(3)} in ${w.map(v => v.toFixed(1))}`);
        if (!k.front) assert.ok(back > -k.fly * 0.13, `hand flag out over the row in front by ${(-back).toFixed(3)} in ${w.map(v => v.toFixed(1))}`);
      }
    }
  }
});

test('a flag is held in both fists, sitting and standing, clear of the head and body; a caught ball is held up between the palms over the head, and thrown from in front', () => {
  for (const up of [0, 0.5, 1]) {
    const a = POLE_ARMS.low.map((v, i) => v + (POLE_ARMS.high[i] - v) * up), l = armJoints(a, 1).H, r = armJoints(a, -1).H, g = gripAt(up);
    assert.ok(Math.hypot(l[0] - r[0], l[1] - r[1], l[2] - r[2]) < 0.13 && l[0] > 0 && r[0] < 0, `both fists on the pole, not crossed (${up})`);
    assert.ok(Math.hypot(g[0] - FAN.head[0], g[1] - FAN.head[1], g[2] - FAN.head[2]) > FAN.headR + FAN.hand + 0.05 && g[2] > 0.25, `in front, clear of the head (${up})`);
  }
  const l = armJoints(CATCH.up, 1).H, r = armJoints(CATCH.up, -1).H, gap = Math.hypot(l[0] - r[0], l[1] - r[1], l[2] - r[2]);
  assert.ok(gap > 0.22 + 0.06 && gap < 0.22 + 0.12, `a ball's width between the palms: ${gap.toFixed(3)}`);
  assert.ok((l[1] + r[1]) / 2 - 0.11 > FAN.head[1] + FAN.headR, 'held over the head');
  assert.ok(armJoints(CATCH.throw, 1).H[2] > 0.4, 'thrown from in front');
});

test('flags go to fans with room round them: big flags from the front row of the tall stands nearest each place asked for, hand flags further back, 3 m from any other, among their own side', () => {
  const r = seeded(9), fans = [];
  for (let row = 0; row < 10; row++) for (let i = 0; i < 60; i++) fans.push({ v: { x: -18 + i * 0.62, y: 0.42 * (row + 1), z: -(16 + row * 0.85 + 0.5) }, row, low: false, side: i > 40 && i < 45 ? 1 : 0, seed: r() });
  for (let i = 0; i < 60; i++) fans.push({ v: { x: -18 + i * 0.62, y: 0.42, z: 16.5 }, row: 0, low: true, side: 0, seed: r() });
  const held = pickHolders(fans, { bigAt: [{ x: -10, z: -16.5 }, { x: 10, z: -16.5 }], hand: 12, rand: seeded(4) });
  const big = held.filter(h => h.kind === 'big'), hand = held.filter(h => h.kind === 'hand');
  assert.equal(big.length, 2); assert.equal(hand.length, 12);
  assert.ok(big.every(h => h.fan.row === 0 && !h.fan.low) && Math.abs(big[0].fan.v.x + 10) < 0.4 && Math.abs(big[1].fan.v.x - 10) < 0.4, 'big flags in the front row where asked');
  assert.ok(hand.every(h => h.fan.row >= 1 && !h.fan.low), 'hand flags behind, none on the near terrace');
  for (const a of held) for (const b of held) if (a !== b && (a.kind === 'hand' || b.kind === 'hand')) assert.ok(Math.hypot(a.fan.v.x - b.fan.v.x, a.fan.v.z - b.fan.v.z) >= 3, 'room round each');
  for (const h of hand) assert.ok(!fans.some(f => f.side !== h.fan.side && f.row === h.fan.row && Math.abs(f.v.x - h.fan.v.x) < 1.4), 'a neighbour of the other side');
});
