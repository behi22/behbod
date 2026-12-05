// The crowd's moods and moves (pure/crowd.js): the wave, the reactions, and arms that never go through anybody.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAN, ARMS, makeCrowd, crowdSees, stepCrowd, waveAt, fanPose, armJoints } from '../../web/src/games/pure/crowd.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const fans = Array.from({ length: 200 }, (_, i) => ({ round: i / 200, side: i % 3 ? 0 : 1, seed: ((i * 37) % 100) / 100 }));
const pose = (c, f) => { const b = new Float32Array(4), a = new Float32Array(4); fanPose(c, f, 0, b, a); return [...b, ...a]; };

test('a wave goes round the ground twice, each fan up once a lap as it reaches them, then it is over', () => {
  const c = makeCrowd(), r = seeded(4);
  let t = 0;
  while (!c.wave && t < 200) { stepCrowd(c, 1 / 30, r); t += 1 / 30; }
  assert.ok(c.wave && t > 14, `starts after a calm spell (${t.toFixed(1)} s)`);
  const from = c.wave.from, ups = fans.map(() => []), was = fans.map(() => false);
  for (let s = 0; s < 60 * 30 && c.wave; s++) {
    stepCrowd(c, 1 / 30, r);
    fans.forEach((f, i) => { const up = waveAt(c, f.round) > 0.9; if (up && !was[i]) ups[i].push(c.wave.at); was[i] = up; });
  }
  assert.equal(c.wave, null, 'over');
  for (const u of ups) assert.equal(u.length, 2, 'up once each lap');
  // In order round the ground from where it started.
  const place = f => (((f.round - from) % 1) + 1) % 1, order = fans.map((f, i) => i).sort((a, b) => place(fans[a]) - place(fans[b]));
  assert.ok(order.every((i, k) => k === 0 || ups[i][0] >= ups[order[k - 1]][0]), 'in order');
});

test("a goal: the scorers' fans up and cheering (scarves held up, arms up, clapping), the others down, some holding their heads; it fades", () => {
  const c = makeCrowd();
  crowdSees(c, 'goal', 0);
  stepCrowd(c, 0.5, Math.random);
  for (const f of fans) {
    const p = pose(c, f);
    if (f.side === 0) {
      assert.ok(p[0] > 0.9, 'standing');
      if (f.seed < 0.3) assert.ok(p[2] > 0.9 && p[4] > 2, 'scarf held up');
      else if (f.seed < 0.65) assert.ok(p[4] > 2.5, 'arms up');
      else assert.ok(Math.abs(p[4] - ARMS.clap[0]) < 0.05, 'clapping');
    } else {
      assert.equal(p[0], 0, 'sitting');
      if (f.seed < 0.45) assert.ok(p[4] > 2.2, 'hands on the head');
    }
  }
  stepCrowd(c, 7, Math.random);
  for (const f of fans) assert.equal(pose(c, f)[0], 0, 'sat down again');
});

test('a shot brings its side up; a save gets the keeper applauded; a goal stops a wave', () => {
  const c = makeCrowd();
  crowdSees(c, 'shot', 1);
  const f1 = fans.find(f => f.side === 1), f0 = fans.find(f => f.side === 0);
  assert.ok(pose(c, f1)[0] > 0.8 && pose(c, f0)[0] === 0);
  crowdSees(c, 'save', 0);
  const clapper = fans.find(f => f.side === 0 && f.seed < 0.6);
  assert.ok(Math.abs(pose(c, clapper)[4] - ARMS.clap[0]) < 0.05, 'applause');
  c.wave = { from: 0, at: 0.3 };
  crowdSees(c, 'goal', 1);
  assert.equal(c.wave, null);
});

// Distances between arm parts, the head and the body, as drawn (FAN), for one pose of each of two fans.
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), len = a => Math.hypot(...a);
const segPt = (p, a, b) => { const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab))); return len(sub(p, a.map((v, i) => v + ab[i] * t))); };
const segSeg = (a, b, c, d) => { let m = Infinity; for (let i = 0; i <= 24; i++) { const t = i / 24; m = Math.min(m, segPt(a.map((v, k) => v + (b[k] - v) * t), c, d)); } return m; };
const UPPER_R = 0.052, FORE_R = 0.043, BODY_R = 0.16;
const armsOf = (a, [dx, dy, dz] = [0, 0, 0]) => [1, -1].map(s => { const j = armJoints(a, s); return [j.S, j.E, j.H].map(p => [p[0] + dx, p[1] + dy, p[2] + dz]); });

test('arms never go through anybody: in every pose and every blend between two, and clapping, each hand and arm stays out of its own head and body, the other arm, and the fans beside, in front and behind', () => {
  const poses = Object.entries(ARMS);
  for (const [a, pa] of Object.entries(ARMS)) for (const [b, pb] of Object.entries(ARMS)) if (a < b) for (const u of [0.25, 0.5, 0.75]) poses.push([`${a} to ${b} ${u}`, pa.map((v, i) => v + (pb[i] - v) * u)]);
  for (const w of [-0.08, 0.08]) poses.push([`clapping ${w}`, ARMS.clap.map((v, i) => v + (i === 3 ? w : 0))]);
  const head = FAN.head, R = FAN.headR;
  for (const [name, p] of poses) {
    const [[SL, EL, HL], [SR, ER, HR]] = armsOf(p);
    for (const [S, E, H] of [[SL, EL, HL], [SR, ER, HR]]) {
      assert.ok(segPt(head, E, H) > R + FORE_R && len(sub(H, head)) > R + FAN.hand, `${name}: into the head`);
      assert.ok(segPt(H, [0, 0.3, 0], [0, 0.62, 0]) > BODY_R + FAN.hand, `${name}: into the body`);
    }
    assert.ok(len(sub(HL, HR)) > 2 * FAN.hand - 0.005 && segSeg(EL, HL, ER, HR) > 2 * FORE_R - 0.005, `${name}: the hands through each other`);
    for (const [qn, q] of Object.entries(ARMS)) for (const off of [[FAN.apart, 0, 0], [0, -0.42, 0.85], [0, 0.42, -0.85]]) {
      const other = armsOf(q, off), oh = head.map((v, i) => v + off[i]);
      for (const [S, E, H] of armsOf(p)) {
        for (const [S2, E2, H2] of other) assert.ok(segSeg(S, E, S2, E2) > 2 * UPPER_R && segSeg(E, H, E2, H2) > 2 * FORE_R && len(sub(H, H2)) > 2 * FAN.hand, `${name} beside ${qn} at ${off}`);
        assert.ok(segPt(oh, E, H) > R + FORE_R && segPt(oh, S, E) > R + UPPER_R, `${name} into the head of ${qn} at ${off}`);
      }
    }
  }
});
