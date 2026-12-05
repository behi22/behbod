// The 3D match prototype's ball and match: plain numbers, so they are checked here headless.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { R, GOAL_W, GOAL_H, NET_D, makeBall, stepBall, passSpeed, launch } from '../../web/src/games/pure/ball.js';
import { newMatch, stepMatch, HALF, WIDE } from '../../web/src/games/pure/football.js';

const DT = 1 / 120;
const run = (b, secs, half = 20) => { const ev = []; for (let t = 0; t < secs; t += DT) ev.push(...stepBall(b, DT, half)); return ev; };
const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);

test('a dropped ball bounces lower each time and comes to rest on the grass', () => {
  const b = { ...makeBall(), z: 2 };
  let peak = 2, rising = false, last = 2;
  const peaks = [];
  for (let t = 0; t < 6; t += DT) {
    stepBall(b, DT, 20);
    if (b.vz > 0) rising = true;
    if (rising && b.vz <= 0) { peaks.push(b.z); rising = false; }
    last = b.z;
  }
  assert.ok(peaks.length >= 2, 'it bounced');
  for (let i = 1; i < peaks.length; i++) assert.ok(peaks[i] < peaks[i - 1]);
  assert.ok(peaks[0] < peak * 0.4);
  assert.equal(last, R); assert.equal(b.vz, 0);
});

test('a ground pass struck at passSpeed arrives at about the asked pace', () => {
  for (const d of [6, 12, 18]) {
    const b = { ...makeBall(), vx: passSpeed(d, 3) };
    while (b.x < d && Math.hypot(b.vx, b.vy) > 0.01) stepBall(b, DT, 50);
    assert.ok(b.x >= d - 0.05, `reached ${d} m`);
    assert.ok(Math.abs(b.vx - 3) < 0.4, `arrived at ${b.vx.toFixed(2)} m/s`);
  }
});

test('a lofted ball lands where it was aimed', () => {
  const b = { ...makeBall(), x: -5, y: 3 };
  Object.assign(b, launch(b, 7, -2, 1.5, 1.3, 20));
  run(b, 1.3);
  assert.ok(Math.hypot(b.x - 7, b.y + 2, b.z - 1.5) < 0.25);
});

test('the post sends the ball back and the net holds a goal', () => {
  const post = { ...makeBall(), x: 15, y: GOAL_W / 2, z: 1, vx: 20 };
  const ev = run(post, 0.4);
  assert.ok(ev.includes('post')); assert.ok(post.vx < 0);
  const goal = { ...makeBall(), x: 15, y: 0, z: 1, vx: 22 };
  run(goal, 3);
  assert.ok(goal.x > 20 && goal.x < 20 + NET_D, 'in the goal'); assert.ok(Math.abs(goal.y) < GOAL_W / 2 && goal.z < GOAL_H);
});

test('bots play a match with nobody off the pitch or inside anybody, and every goal counted once', () => {
  const m = newMatch({ kickoff: 0 }), rand = seeded(3);
  let goals = 0;
  for (let i = 0; i < 120 * 120; i++) {
    for (const e of stepMatch(m, rand)) if (e.kind === 'goal') goals++;
    for (const p of m.players) assert.ok(Math.abs(p.x) <= HALF + 1.5 && Math.abs(p.y) <= WIDE + 1);
    assert.ok(Number.isFinite(m.ball.x) && Number.isFinite(m.ball.z));
    if (m.phase === 'play') for (let a = 0; a < 10; a++) for (let b = a + 1; b < 10; b++) {
      const p = m.players[a], q = m.players[b];
      assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > 0.4, 'bodies apart');
    }
  }
  assert.equal(goals, m.score[0] + m.score[1]);
});

test('the same seed plays the same match', () => {
  const play = () => { const m = newMatch(), r = seeded(11); for (let i = 0; i < 120 * 30; i++) stepMatch(m, r); return [m.score.join(), m.ball.x.toFixed(6), m.players.map(p => p.x.toFixed(4)).join()]; };
  assert.deepEqual(play(), play());
});

// A shot struck at BEHI FC's goal (or the bots' goal), everyone else out of the way: when the defending keeper dives.
const diveTime = (level, team) => {
  const m = newMatch({ level }), s = team ? 1 : -1, k = m.players.find(p => p.team === team && p.role === 'keeper'), by = m.players.find(p => p.team !== team && p.role !== 'keeper');
  for (const p of m.players) if (p !== k) Object.assign(p, { x: -s * 15, y: WIDE - 1, hx: -s * 15, hy: WIDE - 1, tx: -s * 15, ty: WIDE - 1 });
  Object.assign(m.ball, { ...makeBall(), x: s * 10, y: 0 });
  Object.assign(m.ball, launch(m.ball, s * HALF, 2.2, 0.6, 0.6, HALF));
  m.owner = null; m.last = by; m.shot = { team: 1 - team, by, t: 0 };
  const r = seeded(5);
  for (let i = 0; i < 120; i++) { stepMatch(m, r); if (k.act?.kind === 'dive') return m.clock; }
  return null;
};

test("the difficulty is the bots': BEHI FC's own keeper reacts the same at every level, the bots' keeper does not", () => {
  const ours = [0.72, 1, 1.32].map(l => diveTime(l, 0)), theirs = [0.72, 1, 1.32].map(l => diveTime(l, 1));
  assert.ok(ours.every(t => t !== null) && theirs.every(t => t !== null), JSON.stringify({ ours, theirs }));
  assert.equal(ours[0], ours[1]); assert.equal(ours[2], ours[1]);
  assert.ok(theirs[0] > theirs[1] && theirs[1] > theirs[2], JSON.stringify(theirs));
});
