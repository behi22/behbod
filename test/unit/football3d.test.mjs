// The 3D match prototype's ball and match: plain numbers, so they are checked here headless.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { R, GOAL_W, GOAL_H, NET_D, POST, makeBall, stepBall, passSpeed, launch, netDepth } from '../../web/src/games/pure/ball.js';
import { newMatch, stepMatch, minApart, hitBody, HALF, WIDE } from '../../web/src/games/pure/football.js';
import { BOARD } from '../../web/src/games/pure/ground.js';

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

test('bots play a match with nobody off the pitch (but to bring a ball back, inside the boards) or inside anybody (in every phase), the ball never inside a post or the bar, and every goal counted once', () => {
  const m = newMatch({ kickoff: 0 }), rand = seeded(3);
  let goals = 0;
  for (let i = 0; i < 120 * 120; i++) {
    for (const e of stepMatch(m, rand)) if (e.kind === 'goal') goals++;
    const [ex, ey] = m.phase === 'set' ? [HALF + BOARD.end - 0.3, WIDE + BOARD.side - 0.3] : [HALF + 1.5, WIDE + 1];
    for (const p of m.players) assert.ok(Math.abs(p.x) <= ex && Math.abs(p.y) <= ey, `${p.x.toFixed(2)}, ${p.y.toFixed(2)} (${m.phase})`);
    assert.ok(Number.isFinite(m.ball.x) && Number.isFinite(m.ball.z));
    // Never inside a post or the crossbar.
    const b = m.ball, hw = GOAL_W / 2;
    for (const gx of [-HALF, HALF]) {
      for (const py of [-hw, hw]) if (b.z <= GOAL_H) assert.ok(Math.hypot(b.x - gx, b.y - py) >= POST + R - 1e-6, `in a post at ${b.x.toFixed(3)}, ${b.y.toFixed(3)}`);
      if (Math.abs(b.y) <= hw) assert.ok(Math.hypot(b.x - gx, b.z - GOAL_H) >= POST + R - 1e-6, `in the bar at ${b.x.toFixed(3)}, ${b.z.toFixed(3)}`);
    }
    // In play, at set pieces and after goals alike; further apart where they lean toward each other.
    for (let a = 0; a < 10; a++) for (let b = a + 1; b < 10; b++) {
      const p = m.players[a], q = m.players[b], d = Math.hypot(p.x - q.x, p.y - q.y), need = minApart(p, q);
      // A dive stretches out faster than one push a step can follow: its drawn body is checked in test/match.js.
      if (![p, q].some(x => x.act?.kind === 'dive')) assert.ok(d > need - 0.12, `bodies apart (${m.phase}, ${p.act?.kind || '-'} / ${q.act?.kind || '-'}): ${d.toFixed(3)} of ${need.toFixed(3)}`);
    }
  }
  assert.equal(goals, m.score[0] + m.score[1]);
});

test('after a goal everyone walks back to his place and the ball is brought to the spot, never put there: the kicker over it and all in their half for the kickoff, a few seconds on', () => {
  const times = [], worst = { p: 0, b: 0 };
  let early = 0;
  for (let g = 0; g < 6; g++) {
    const m = newMatch({ kickoff: g % 2 }), rand = seeded(700 + g);
    let goal = null;
    for (let i = 0; i < 180 * 120 && m.phase !== 'over'; i++) {
      const b0 = { x: m.ball.x, y: m.ball.y }, p0 = new Map(m.players.map(p => [p, { x: p.x, y: p.y }]));
      const ev = stepMatch(m, rand);
      if (ev.some(e => e.kind === 'goal')) goal = m.clock;
      // From half a second on (the shot itself goes on into the net).
      if (goal === null || m.clock - goal < 0.5) continue;
      worst.b = Math.max(worst.b, Math.hypot(m.ball.x - b0.x, m.ball.y - b0.y));
      for (const p of m.players) worst.p = Math.max(worst.p, Math.hypot(p.x - p0.get(p).x, p.y - p0.get(p).y));
      if (!ev.some(e => e.kind === 'kickoff')) continue;
      const f = m.owner, d = f.team ? -1 : 1, tag = `game ${g} at ${m.clock.toFixed(1)} s`;
      assert.ok(m.ball.x === 0 && m.ball.y === 0, `${tag}: the ball on the spot`);
      assert.ok(Math.hypot(f.x + d * 0.5, f.y) < 0.25 && Math.abs(Math.cos(f.face) - d) < 0.05, `${tag}: the kicker behind it facing up the pitch`);
      if (!m.players.every(p => p === f || p.x * (p.team ? -1 : 1) < 0)) early++;
      times.push(m.clock - goal); goal = null;
    }
  }
  const s = times.slice().sort((a, b) => a - b), mid = s[s.length >> 1];
  assert.ok(times.length > 15 && worst.b < 0.15 && worst.p < 0.15, `${times.length} kickoffs; the most the ball moved in a step ${worst.b.toFixed(3)} m, a player ${worst.p.toFixed(3)} m`);
  assert.ok(early <= times.length / 10, `${early} of ${times.length} kicked off with someone still in the wrong half`);
  assert.ok(mid > 5 && mid < 9 && s.at(-1) < 15, `goal to kickoff: ${mid.toFixed(1)} s half the time, at most ${s.at(-1).toFixed(1)} s`);
});

test('a kick never jumps the ball: struck where it is, brought to his foot as he winds up (a set piece\'s from its spot, he steps into it)', () => {
  let kicks = 0, sets = 0;
  // Four games, and more (up to eight) until it has seen enough kicks from set pieces.
  for (let g = 0; g < 8 && (g < 4 || kicks <= 200 || sets <= 10); g++) {
    const m = newMatch({ kickoff: g % 2 }), rand = seeded(40 + g);
    let prev = { ...m.ball }, set = null;
    for (let i = 0; i < 120 * 120 && m.phase !== 'over'; i++) {
      if (m.phase === 'set' && !m.pen) set = { x: m.set.x, y: m.set.y, by: m.set.taker };
      const ev = stepMatch(m, rand), b = m.ball, kick = ev.find(e => ['pass', 'cross'].includes(e.kind) || (e.kind === 'shot' && e.header === undefined));
      // Struck and blocked in the one step, it went its pace to the body; struck into a body it went the pace it was struck
      // at, then came off slower.
      if (kick && !ev.some(e => e.kind === 'block')) {
        kicks++;
        const step = Math.hypot(b.x - prev.x, b.y - prev.y, b.z - prev.z), pace = Math.max(Math.hypot(b.vx, b.vy, b.vz), Math.hypot(prev.vx, prev.vy, prev.vz), m.kick?.by === kick.by ? m.kick.speed : 0);
        assert.ok(step <= pace * DT + 1e-3, `${kick.kind}: the ball went ${step.toFixed(3)} m in a step at ${pace.toFixed(1)} m/s`);
        assert.ok(Math.hypot(prev.x - kick.by.x, prev.y - kick.by.y) < 0.8, `${kick.kind}: at his foot`);
        if (set?.by === kick.by) { sets++; assert.ok(Math.hypot(prev.x - set.x, prev.y - set.y) < 1e-9, `${kick.kind}: from its spot`); }
      }
      if (kick) set = null;
      prev = { ...b };
    }
  }
  assert.ok(kicks > 200 && sets > 10, `${kicks} kicks, ${sets} from set pieces`);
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

// The netted room behind a goal line at x = 20: under the curve of the stays and between the side panels.
const inGoal = b => { const d = b.x - 20; return d > -1e-9 && d <= netDepth(b.z) + 1e-6 && b.z <= GOAL_H && Math.abs(b.y) <= GOAL_W / 2 + 1e-9; };

test('the net follows the stays: deepest at the floor, shallow under the bar', () => {
  assert.ok(Math.abs(netDepth(0.05) - NET_D) < 0.02);
  assert.ok(netDepth(1.9) < 0.6 && netDepth(1.0) > netDepth(1.9) && netDepth(0.4) >= netDepth(1.0));
});

test('shots into every part of the goal stay inside the net and never pass through it', () => {
  const r = seeded(17);
  for (let n = 0; n < 300; n++) {
    const b = { ...makeBall(), x: 12 + r() * 4, y: (r() - 0.5) * 8, z: R };
    Object.assign(b, launch(b, 20, (r() - 0.5) * (GOAL_W - 0.4), 0.2 + r() * 1.7, 0.25 + r() * 0.5, 20));
    for (let t = 0; t < 3; t += DT) {
      stepBall(b, DT, 20);
      if (b.inNet) assert.ok(inGoal(b), `shot ${n} left the net at ${b.x.toFixed(3)}, ${b.y.toFixed(3)}, ${b.z.toFixed(3)}`);
    }
  }
});

test('from outside the net turns the ball away: dropped on the roof, rolled at the side or the back, it never gets in', () => {
  const cases = [{ x: 20.4, y: 0, z: 4 }, { x: 20.9, y: 1, z: 3, vx: -1 }, { x: 20.5, y: GOAL_W / 2 + 1.5, z: R, vy: -6 }, { x: 23, y: 0.5, z: R, vx: -7 }, { x: 22, y: -1, z: 1.2, vx: -6 }];
  for (const c of cases) {
    const b = { ...makeBall(), vx: 0, vy: 0, vz: 0, ...c };
    for (let t = 0; t < 4; t += DT) { stepBall(b, DT, 20); assert.ok(!b.inNet && !inGoal(b), `${JSON.stringify(c)} got in at ${b.x.toFixed(3)}, ${b.y.toFixed(3)}, ${b.z.toFixed(3)}`); }
  }
});

test('a ball going into the goal goes on at its own pace: the step it crosses the line is no longer than its pace', () => {
  // Rolled in slowly and struck in hard, low and high, straight at the net: it used to be put a ball's width over the
  // line the moment it crossed, up to 11 cm further than it travels in the step.
  let worst = 0, what = '';
  for (const v of [1, 3, 8, 19, 26]) for (const z of [R, 0.8, 1.5]) for (const y of [-1.5, 0, 1.5]) {
    const b = { ...makeBall(), x: 19.85, y, z, vx: v, vy: 0, vz: 0 };
    for (let t = 0; t < 2 && !b.inNet; t += DT) {
      const x0 = b.x, y0 = b.y, z0 = b.z, s0 = Math.hypot(b.vx, b.vy, b.vz);
      stepBall(b, DT, 20);
      if (!b.inNet) continue;
      const over = Math.hypot(b.x - x0, b.y - y0, b.z - z0) - Math.max(s0, Math.hypot(b.vx, b.vy, b.vz)) * DT;
      if (over > worst) { worst = over; what = `${v} m/s at ${z} m high`; }
    }
    assert.ok(b.inNet, `${v} m/s at ${z} m high never got in`);
  }
  assert.ok(worst < 1e-3, `crossing the line it moved ${(worst * 100).toFixed(1)} cm further than its pace (${what})`);
});

test('a shot going wide that drifts onto the outside of the side netting comes off it at its own pace', () => {
  // Just clear of the post, drifting in behind the line, low and high: the net used to push it off the curve of its back
  // and roof as if it were over the goal, up to 10 cm further than it travels in the step.
  let worst = 0, what = '';
  for (const v of [12, 19, 26]) for (const z of [0.5, 1, 1.7]) for (const c of [0.2, 0.4]) for (const ang of [0.1, 0.25]) for (const sg of [1, -1]) {
    const b = { ...makeBall(), x: 19.4, y: sg * (GOAL_W / 2 + c + 0.6 * Math.tan(ang)), z, vx: v * Math.cos(ang), vy: -sg * v * Math.sin(ang), vz: 0 };
    for (let t = 0; t < 0.6; t += DT) {
      const x0 = b.x, y0 = b.y, z0 = b.z, s0 = Math.hypot(b.vx, b.vy, b.vz);
      stepBall(b, DT, 20);
      const over = Math.hypot(b.x - x0, b.y - y0, b.z - z0) - Math.max(s0, Math.hypot(b.vx, b.vy, b.vz)) * DT;
      if (over > worst) { worst = over; what = `${v} m/s at ${z} m high, ${c} m wide`; }
      assert.ok(!b.inNet, `${v} m/s at ${z} m high, ${c} m wide, got in through the side netting`);
    }
  }
  assert.ok(worst < 0.01, `off the netting it moved ${(worst * 100).toFixed(1)} cm further than its pace (${what})`);
});

test('a ball stopped on the goal line, not wholly over it, is not in the goal: kicked back out it comes out at its own pace', () => {
  const b = { ...makeBall(), x: 19.9, y: 0.6, z: R, vx: 0.7, vy: 0, vz: 0 };
  for (let t = 0; t < 3 && Math.hypot(b.vx, b.vy) > 0.01; t += DT) stepBall(b, DT, 20);
  const d = b.x - 20;
  assert.ok(d > 0 && d < R && !b.inNet, `came to rest ${(d * 100).toFixed(1)} cm over the line, ${b.inNet ? 'in the goal' : 'in play'}`);
  b.vx = -6;
  const x0 = b.x;
  stepBall(b, DT, 20);
  assert.ok(b.x < x0 && x0 - b.x <= 6 * DT + 1e-3, `kicked back it went from ${x0.toFixed(3)} to ${b.x.toFixed(3)}`);
  for (let t = 0; t < 0.5; t += DT) stepBall(b, DT, 20);
  assert.ok(b.x < 19 && !b.inNet, `it stayed at ${b.x.toFixed(3)}`);
});

test('a player who walks the ball into the net between the posts scores, like any goal (his own net an own goal, with no shot to it); wide of a post it is a goal kick or a corner', () => {
  // Their keeper stood off to the far side, everyone else up the other end. Some had the ball kicked 3 s before, by the
  // walker himself or by one of the other side: it is still the walker's goal, not a shot.
  for (const [y0, side, kicked] of [[1.2, 0, null], [-1.5, 0, 'he'], [0.3, 1, 'they'], [3.4, 0, null], [-4.6, 1, 'they']]) {
    const m = newMatch(), rand = seeded(3), k = m.players.find(p => p.team === 1 && p.role === 'keeper');
    const me = m.players.find(p => p.team === side && p.role !== 'keeper'), other = m.players.find(p => p.team !== side && p.role !== 'keeper');
    for (const p of m.players) if (p !== me) Object.assign(p, { x: -HALF + 3 + (p.id % 5), y: (p.id % 5) * 2 - 4, vx: 0, vy: 0, think: 99 });
    Object.assign(k, { x: HALF - 0.4, y: -Math.sign(y0) * 2.2 });
    Object.assign(me, { x: HALF - 3, y: y0, face: 0, vx: 4, vy: 0, act: null });
    Object.assign(m.ball, { x: HALF - 2.5, y: y0 + 0.08, z: R, vx: 4, vy: 0, vz: 0 });
    Object.assign(m, { owner: me, last: me, pass: null, shot: null, kick: kicked && { by: kicked === 'he' ? me : other, x: 0, y: 0, speed: 20, at: m.clock - 3 } });
    const ev = [];
    for (let i = 0; i < 4 / DT && m.phase === 'play'; i++) ev.push(...stepMatch(m, rand, { player: me, mx: 1, my: 0, pass: false, cross: false, shoot: false, save: false, charge: false }));
    const goal = ev.find(e => e.kind === 'goal'), who = `${y0} m across, side ${side}${kicked ? `, kicked by ${kicked}` : ''}`;
    if (Math.abs(y0) < GOAL_W / 2) {
      assert.ok(goal?.team === 0 && goal.by === me && goal.own === (side === 1) && goal.distance === null && goal.shotAt === null && m.score.join() === '1,0' && m.owner === null,
        `${who}: ${goal ? `scored for ${goal.team} by ${goal.by?.team}/${goal.by?.num}${goal.own ? ' (own)' : ''}, from ${goal.distance} m` : `no goal (${m.phase}, the ball ${m.ball.inNet ? 'in the net' : 'out'}, ${m.owner ? 'still his' : 'loose'})`}`);
    } else assert.ok(!goal && ev.some(e => e.kind === (side ? 'corner' : 'goalkick')), `${who}: ${goal ? 'scored' : `no ${side ? 'corner' : 'goal kick'}`}`);
  }
});

test('a bot who walks the ball into the net scores the same, one goal', () => {
  const m = newMatch(), rand = seeded(3), k = m.players.find(p => p.team === 1 && p.role === 'keeper'), bot = m.players.find(p => p.team === 0 && p.role !== 'keeper');
  for (const p of m.players) if (p !== bot) Object.assign(p, { x: -HALF + 3 + (p.id % 5), y: (p.id % 5) * 2 - 4, vx: 0, vy: 0, think: 99 });
  Object.assign(k, { x: HALF - 0.4, y: -2.2 });
  // Not thinking again (so not shooting), on his way into the net with it.
  Object.assign(bot, { x: HALF - 3, y: 1.2, face: 0, vx: 4, vy: 0, act: null, think: 99, tx: HALF + 3, ty: 1.2, want: 4 });
  Object.assign(m.ball, { x: HALF - 2.5, y: 1.28, z: R, vx: 4, vy: 0, vz: 0 });
  Object.assign(m, { owner: bot, last: bot, pass: null, shot: null, kick: null });
  const ev = [];
  for (let i = 0; i < 4 / DT; i++) ev.push(...stepMatch(m, rand));
  const goals = ev.filter(e => e.kind === 'goal');
  assert.ok(goals.length === 1 && goals[0].by === bot && !goals[0].own && goals[0].shotAt === null && m.score.join() === '1,0',
    `${goals.length} goals, score ${m.score.join()}, ${m.phase}, the ball at ${m.ball.x.toFixed(2)}${m.ball.inNet ? ' in the net' : ''}, ${m.owner ? 'still his' : 'loose'}`);
});

test('a loose ball never goes through a body: off the chest, the head or a diving keeper it comes back', () => {
  const stand = { x: 0, y: 0, vx: 0, vy: 0, face: Math.PI, act: null };
  for (const z of [0.3, 0.9, 1.3, 1.45, 1.65]) {
    const b = { ...makeBall(), x: -3, y: 0.05, z, vx: 14, vz: 0 };
    let minGap = Infinity;
    for (let t = 0; t < 0.6; t += DT) {
      // Thrown flat: no gravity in this test, only the body.
      b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
      hitBody(b, stand);
      // The head, 7 cm out toward where he faces, bobbing between 1.3 and 1.5 m.
      const h = Math.hypot(b.x, b.y), head = Math.hypot(b.x + 0.07, b.y, b.z - Math.max(1.3, Math.min(1.5, b.z)));
      minGap = Math.min(minGap, b.z < 1.32 ? h - 0.17 - R : Infinity, head - 0.11 - R);
    }
    assert.ok(minGap > -1e-6, `at ${z} m it went ${(minGap * 100).toFixed(1)} cm into the body`);
    if (z < 1.6) assert.ok(b.x < 0 && b.vx < 0, `at ${z} m it came back: x ${b.x.toFixed(2)}, vx ${b.vx.toFixed(2)}`);
    else assert.ok(b.vx < 14 && b.vz > 0, `at ${z} m it glanced up off the top of the head: vx ${b.vx.toFixed(2)}, vz ${b.vz.toFixed(2)}`);
  }
  // Over the head it flies on.
  const over = { ...makeBall(), x: -3, y: 0, z: 1.9, vx: 14 };
  for (let t = 0; t < 0.6; t += DT) { over.x += over.vx * DT; hitBody(over, stand); }
  assert.ok(over.x > 3);
  // A keeper lying after a dive to his left: a ball rolled at his body comes off it.
  const keeper = { x: -19, y: 0, vx: 0, vy: 0, face: 0, act: { kind: 'dive', t: 0.8, side: 1, lift: 1 } };
  const roll = { ...makeBall(), x: -16, y: 0.6, vx: -8 };
  for (let t = 0; t < 1; t += DT) { roll.x += roll.vx * DT; roll.y += roll.vy * DT; hitBody(roll, keeper); }
  assert.ok(roll.x > -19 && roll.vx > 0, `off the lying keeper: x ${roll.x.toFixed(2)}, vx ${roll.vx.toFixed(2)}`);
});

test('a ball from behind meets a body where it is drawn: a runner\'s hips over his feet, a header\'s head wound back', () => {
  // Facing +x, the ball thrown flat at his back. Drawn, a runner's hips stay 5 cm back over his feet however far he
  // leans, and a header's wind-up takes the head 13 cm back.
  const cases = [
    { who: 'running at 4 m/s, at his hips', p: { vx: 4, act: null }, z: 0.9, at: -0.05, r: 0.17 },
    { who: 'winding up a header, at his head', p: { vx: 0, act: { kind: 'header', t: 0.05, dur: 0.5, at: 0.16 } }, z: 1.45, at: -0.13, r: 0.13 },
  ];
  for (const c of cases) {
    const p = { x: 0, y: 0, vy: 0, face: 0, ...c.p }, b = { ...makeBall(), x: -3, y: 0, z: c.z, vx: 14 };
    let near = Infinity;
    for (let t = 0; t < 0.6; t += DT) { b.x += b.vx * DT; hitBody(b, p); near = Math.min(near, Math.hypot(b.x - c.at, b.y)); }
    assert.ok(near > c.r + R - 1e-6 && b.vx < 0, `${c.who}: came within ${(near * 100).toFixed(1)} cm of it (the body and ball ${((c.r + R) * 100).toFixed(0)} cm), vx ${b.vx.toFixed(2)}`);
  }
});

test('a header\'s head goes up with his jump: a ball coming down onto it in the air meets it where it is drawn', () => {
  // The drawn head's middle at its highest through a header (the tallest head, set off from a stand to a sprint, and over
  // many bot matches), each sixtieth of a second at the time it was that high; its size, and how far ahead of his feet
  // the ball is.
  const drawn = [[0.017, 1.483], [0.033, 1.493], [0.042, 1.58], [0.075, 1.636], [0.083, 1.611], [0.1, 1.632], [0.117, 1.607], [0.133, 1.63],
    [0.15, 1.566], [0.167, 1.549], [0.183, 1.53], [0.2, 1.528], [0.217, 1.511], [0.233, 1.504]], r = 0.125, at = 0.15;
  let worst = { near: Infinity };
  for (const [t, z] of drawn) {
    const p = { x: 0, y: 0, vx: 0, vy: 0, face: 0, act: { kind: 'header', t, dur: 0.5, at: 0.16 } }, b = { ...makeBall(), x: at, y: 0, z: z + 0.6, vz: -5 };
    for (let i = 0; i < 0.3 / DT; i++) { b.z += b.vz * DT; hitBody(b, p); const near = Math.hypot(b.x - at, b.y, b.z - z); if (near < worst.near) worst = { near, t, z }; }
  }
  assert.ok(worst.near > r + R - 1e-6, `t ${worst.t}: the ball came within ${(worst.near * 100).toFixed(1)} cm of the drawn head's middle ${worst.z} m up (head and ball ${((r + R) * 100).toFixed(1)} cm)`);
});

test('a ball meets a falling body\'s head where it is drawn, out over the grass and down, never in the air over him', () => {
  // The box every drawn head's middle is in (falling from a stand or a sprint) against the fall's time, and its size: a
  // ball dropped onto each corner of it, or coming at it from in front, never gets nearer than the head and the ball.
  const drawn = [[0.25, 0.374, 0.452, 1.291, 1.373], [0.4, 0.458, 0.523, 1.182, 1.236], [0.567, 0.499, 0.563, 0.851, 0.901], [0.7, 0.475, 0.539, 0.874, 0.925],
    [0.9, 0.417, 0.483, 1.127, 1.174], [1.05, 0.308, 0.363, 1.243, 1.303]], r = 0.125;
  let worst = { near: Infinity };
  for (const [t, a0, a1, z0, z1] of drawn) for (const x of [a0, a1]) for (const z of [z0, z1]) for (const from of ['above', 'in front']) {
    const p = { x: 0, y: 0, vx: 0, vy: 0, face: 0, act: { kind: 'fall', t, dur: 1.2 }, down: 1.2 - t };
    const b = from === 'above' ? { ...makeBall(), x, y: 0, z: z + 0.6, vz: -5 } : { ...makeBall(), x: x + 0.6, y: 0, z, vx: -8, vz: 0 };
    for (let i = 0; i < 0.3 / DT; i++) {
      b.x += b.vx * DT; b.z += b.vz * DT; hitBody(b, p);
      const near = Math.hypot(b.x - x, b.y, b.z - z); if (near < worst.near) worst = { near, t, x, z, from };
    }
  }
  assert.ok(worst.near > r + R - 1e-6, `t ${worst.t}, from ${worst.from}: the ball came within ${(worst.near * 100).toFixed(1)} cm of the drawn head's middle ${worst.x} m out, ${worst.z} m up`);
  // Where a standing head would be (27 cm out, 1.45 m up) there is nothing while he is down: a ball goes by untouched.
  for (const t of [0.4, 0.567, 0.7]) {
    const p = { x: 0, y: 0, vx: 0, vy: 0, face: 0, act: { kind: 'fall', t, dur: 1.2 }, down: 1.2 - t }, b = { ...makeBall(), x: 0.27, y: -0.8, z: 1.45, vy: 8 };
    let touched = false;
    for (let i = 0; i < 0.2 / DT; i++) { b.y += b.vy * DT; touched ||= hitBody(b, p); }
    assert.ok(!touched, `t ${t}: a ball 27 cm out and 1.45 m up came off his head`);
  }
});

test('early in a fall his head is where his run left it: from a stand still over his feet, from a sprint out in front', () => {
  // The drawn head going down (r5d-tools/fallhead4), how far ahead of his feet its middle is and how high, by the speed he
  // went down at (0.4 of his run, as at a foul): an outfield player from a stand and from a sprint, and a keeper.
  const drawn = [['fwd', 0, 0, 0.06, 0.094, 1.49, 1.56], ['fwd', 0, 0.05, 0.11, 0.148, 1.46, 1.53], ['fwd', 0, 0.1, 0.187, 0.233, 1.42, 1.48],
    ['fwd', 2.56, 0, 0.29, 0.321, 1.41, 1.48], ['fwd', 2.56, 0.05, 0.233, 0.26, 1.44, 1.52], ['fwd', 2.56, 0.1, 0.255, 0.297, 1.4, 1.47],
    ['keeper', 0, 0, 0.277, 0.29, 1.35, 1.4], ['keeper', 0, 0.1, 0.301, 0.313, 1.35, 1.4]], r = 0.125;
  const faller = (role, from, t) => ({ x: 0, y: 0, vx: 0, vy: 0, face: 0, role, act: { kind: 'fall', t, dur: 1.2, from }, down: 1.2 - t });
  // A ball coming at the drawn head, from in front and from above, never gets nearer its middle than the head and the ball.
  let worst = { near: Infinity };
  for (const [role, from, t, a0, a1, z0, z1] of drawn) for (const x of [a0, a1]) for (const z of [z0, z1]) for (const above of [false, true]) {
    const p = faller(role, from, t), b = above ? { ...makeBall(), x, y: 0, z: z + 0.6, vz: -5 } : { ...makeBall(), x: x + 0.6, y: 0, z, vx: -8, vz: 0 };
    for (let i = 0; i < 0.3 / DT; i++) {
      b.x += b.vx * DT; b.z += b.vz * DT; hitBody(b, p);
      const near = Math.hypot(b.x - x, b.y, b.z - z); if (near < worst.near) worst = { near, role, from, t, from2: above ? 'above' : 'in front' };
    }
  }
  assert.ok(worst.near > r + R - 1e-6, `${worst.role} going down at ${worst.from} m/s, t ${worst.t}: a ball from ${worst.from2} came within ${(worst.near * 100).toFixed(1)} cm of the drawn head's middle`);
  // In front of one going down from a stand, 3 cm clear of his drawn head, there is nothing: a ball across goes by.
  for (const [role, from, t, , a1, z0, z1] of drawn.filter(d => d[0] === 'fwd' && d[1] === 0)) {
    const p = faller(role, from, t), x = a1 + r + R + 0.03, b = { ...makeBall(), x, y: -0.9, z: (z0 + z1) / 2, vy: 8 };
    let touched = false;
    for (let i = 0; i < 0.25 / DT; i++) { b.y += b.vy * DT; touched ||= hitBody(b, p); }
    assert.ok(!touched, `from a stand, t ${t}: a ball ${x.toFixed(2)} m out, 3 cm clear of his drawn head, came off his head`);
  }
});

test('a ball meets a falling body where it is drawn, his hips, back and legs going down to his knees, never the air over him', () => {
  // The drawn fall (every body, falling from a stand or a sprint) at four times: the middles of his toes, knees, pelvis
  // and neck, along his facing and up, and the top of his body (no head). A ball coming at his hips, the middle of his
  // back or the middle of his shins, from above, a side, in front or behind, never gets inside them (5 cm from the bone).
  const drawn = [[0.4, [-0.3, 0.16], [0.14, 0.39], [0.01, 0.7], [0.32, 1.1], 1.17], [0.6, [-0.42, 0.17], [0.09, 0.08], [0, 0.42], [0.35, 0.78], 0.85],
    [0.7, [-0.42, 0.16], [0.08, 0.09], [0, 0.42], [0.33, 0.79], 0.87], [0.9, [-0.3, 0.26], [0.12, 0.36], [-0.02, 0.64], [0.27, 1.05], 1.13]];
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], fallen = t => ({ x: 0, y: 0, vx: 0, vy: 0, face: 0, act: { kind: 'fall', t, dur: 1.2 }, down: 1.2 - t });
  let worst = { near: Infinity };
  for (const [t, toe, knee, pelvis, neck] of drawn) for (const [part, [x, z]] of [['hips', pelvis], ['back', mid(pelvis, neck)], ['shins', mid(toe, knee)]]) {
    for (const [from, at, v] of [['above', [x, 0, z + 0.7], [0, 0, -5]], ['a side', [x, -0.9, z], [0, 8, 0]], ['in front', [x + 0.9, 0, z], [-8, 0, 0]], ['behind', [x - 0.9, 0, z], [8, 0, 0]]]) {
      const p = fallen(t), b = { ...makeBall(), x: at[0], y: at[1], z: at[2], vx: v[0], vy: v[1], vz: v[2] };
      for (let i = 0; i < 0.4 / DT; i++) {
        b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT; hitBody(b, p);
        const near = Math.hypot(b.x - x, b.y, b.z - z); if (near < worst.near) worst = { near, t, part, from };
      }
    }
  }
  assert.ok(worst.near > R + 0.05, `t ${worst.t}: a ball from ${worst.from} came ${(worst.near * 100).toFixed(1)} cm from the middle of his drawn ${worst.part}`);
  // Over him, 3 cm clear of the top of his drawn body, there is nothing: a ball across goes by untouched.
  for (const [t, , , , , top] of drawn) for (const x of [-0.05, 0.1]) {
    const p = fallen(t), b = { ...makeBall(), x, y: -0.9, z: top + R + 0.03, vy: 8 };
    let touched = false;
    for (let i = 0; i < 0.25 / DT; i++) { b.y += b.vy * DT; touched ||= hitBody(b, p); }
    assert.ok(!touched, `t ${t}: a ball ${x} m out and ${(top + R + 0.03).toFixed(2)} m up, 3 cm over his drawn body, came off him`);
  }
});

test('a header goes where his head faces: he turns to it as he winds up, never heading it out behind him', () => {
  // One of ours alone with a ball dropping in front of his face, facing anywhere from up the pitch to his own goal: near
  // his own goal he heads it clear up the pitch, near theirs at goal.
  let worst = { ang: 0 }, headed = 0;
  for (const [what, x] of [['clearing it', -12], ['heading at goal', 12]]) for (let k = 0; k <= 8; k++) {
    const m = newMatch({ kickoff: 0 }), rand = seeded(31 + k), p = m.players.find(q => q.team === 0 && q.role === 'fwd'), face = (k - 4) * Math.PI / 4 || 0;
    for (const q of m.players) if (q !== p && q.role !== 'keeper') Object.assign(q, { x: 0, y: q.team ? 11 : -11, vx: 0, vy: 0, think: 99 });
    Object.assign(p, { x, y: 1, face, vx: 0, vy: 0, act: null, cool: 0, think: 99 });
    Object.assign(m.ball, makeBall(), { x: x + Math.cos(face) * 0.5, y: 1 + Math.sin(face) * 0.5, z: 1.8, vz: -0.5 });
    Object.assign(m, { owner: null, last: null, kick: null, pass: null, shot: null });
    for (let i = 0; i < 0.6 / DT && m.phase === 'play'; i++) {
      const ev = stepMatch(m, rand);
      if (!ev.some(e => (e.kind === 'shot' || e.kind === 'clear') && e.by === p)) continue;
      const d = Math.atan2(m.ball.vy, m.ball.vx) - p.face, ang = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 180 / Math.PI;
      if (ang > worst.ang) worst = { ang, what, face: face * 180 / Math.PI };
      headed++;
      break;
    }
  }
  assert.equal(headed, 18, `headed ${headed} of 18`);
  assert.ok(worst.ang <= 90, `${worst.what}, set off facing ${worst.face.toFixed(0)} deg from up the pitch: headed ${worst.ang.toFixed(0)} deg behind where he faces`);
});

// BEHI FC's 22 on the ball out wide, a teammate in the box, everyone else out of the way: what one press does.
function setPiece(kind) {
  const m = newMatch({ kickoff: 0 }), r = seeded(8);
  const me = m.players.find(p => p.team === 0 && p.num === 22), mate = m.players.find(p => p.team === 0 && p.num === 10);
  for (const p of m.players) if (p !== me && p !== mate && p.role !== 'keeper') Object.assign(p, { x: -14, y: -11 + p.id, hx: -14, hy: -11 + p.id });
  // One of theirs standing still deep on the far side, keeping my teammate onside.
  Object.assign(m.players.find(p => p.team === 1 && p.role === 'back'), { x: 14, y: -11, think: 10, tx: 14, ty: -11, want: 0 });
  Object.assign(me, { x: 10, y: 9, face: -0.3, vx: 0, vy: 0, act: null, cool: 0 });
  Object.assign(mate, { x: 12.5, y: 1, face: 0, vx: 0, vy: 0, act: null, cool: 0 });
  Object.assign(m.ball, makeBall(), { x: 10.5, y: 8.9 });
  m.owner = me; m.last = me; m.hands = false;
  const out = { apex: 0, fastest: 0, ev: [] };
  for (let i = 0; i < 120 * 3; i++) {
    // Shoot held for half a second (a shot is held for power).
    const ctl = { player: me, mx: 0, my: 0, pass: false, cross: false, shoot: false, save: false, charge: kind === 'shoot' && i < 60 };
    if (i === 0) ctl[kind] = true;
    out.ev.push(...stepMatch(m, r, ctl));
    // The kick's own flight: from the moment it leaves my foot until anyone else touches it.
    if (m.owner !== me && m.last === me) { out.apex = Math.max(out.apex, m.ball.z); out.fastest = Math.max(out.fastest, Math.hypot(m.ball.vx, m.ball.vy, m.ball.vz)); }
  }
  return { ...out, m, me, mate };
}

test('pass, shoot and cross are each their own kick: along the grass, hard at goal, lofted high into the box', () => {
  const pass = setPiece('pass'), shot = setPiece('shoot'), cross = setPiece('cross');
  assert.ok(pass.apex < R + 0.02, `a pass stays on the grass (up to ${pass.apex.toFixed(2)} m)`);
  assert.ok(pass.ev.some(e => e.kind === 'pass' && e.by === pass.me) && !pass.ev.some(e => e.kind === 'shot' && e.by === pass.me));
  assert.ok(shot.ev.some(e => e.kind === 'shot') && shot.fastest > 18, `a shot is struck hard (${shot.fastest.toFixed(1)} m/s)`);
  assert.ok(cross.ev.some(e => e.kind === 'cross') && cross.apex > 2, `a cross is lofted over the heads (up to ${cross.apex.toFixed(2)} m)`);
});

test('a cross is for the teammate in the box, who runs to meet it and heads it at goal', () => {
  const c = setPiece('cross');
  const header = c.ev.find(e => e.kind === 'shot' && e.header !== undefined);
  assert.ok(header && header.by === c.mate, `headed by the one it was crossed to: ${JSON.stringify(c.ev.filter(e => e.kind !== 'bounce').map(e => [e.kind, e.by?.num, e.header]))}`);
});

// Our 22 alone on the ball d metres out, shooting at once against their keeper in his goal (everyone else far off),
// `n` seeded tries: how many go in.
function shotsIn(d, n) {
  const ctl = (player, more = {}) => ({ player, mx: 0, my: 0, pass: false, cross: false, shoot: false, save: false, charge: false, ...more });
  let goals = 0;
  for (let t = 0; t < n; t++) {
    // Seeds side by side give nearly the same first draws: a few drawn first, so each try is its own scene.
    const m = newMatch(), rand = seeded(1000 + t * 7 + d), me = m.players.find(p => p.team === 0 && p.num === 22), k = m.players.find(p => p.team === 1 && p.role === 'keeper');
    rand(); rand(); rand();
    for (const p of m.players) if (p !== me && p !== k) Object.assign(p, { x: -HALF + 3 + (p.id % 5), y: (p.id % 5) * 2 - 4, vx: 0, vy: 0, think: 99 });
    const y = (rand() - 0.5) * 8;
    Object.assign(me, { x: HALF - d, y, face: 0, vx: 0, vy: 0, act: null }); Object.assign(k, { x: HALF - 0.4, y: y * 0.2, vx: 0, vy: 0, act: null });
    Object.assign(m, { owner: me, last: me, pass: null, shot: null }); Object.assign(m.ball, { x: HALF - d + 0.4, y, z: R, vx: 0, vy: 0, vz: 0 });
    let shot = false, held = 0;
    for (let s = 0; s < 5 / DT; s++) {
      // Shoot held to about 25 m/s, as hard as a bot strikes one from distance.
      const ev = stepMatch(m, rand, !shot && m.owner === me ? ctl(me, { shoot: held++ === 0, charge: held <= 85, mx: 1 }) : ctl(me));
      if (ev.some(e => e.kind === 'shot')) shot = true;
      if (ev.some(e => e.kind === 'goal')) { goals++; break; }
      if (ev.some(e => e.kind === 'save') || (shot && (m.phase !== 'play' || Math.hypot(m.ball.vx, m.ball.vy) < 0.5))) break;
    }
  }
  return goals;
}

test("a shot from far out is the keeper's: he gets across his line and takes it, so from 30 m and 40 m hardly any go in; from 20 m some still do", () => {
  const far = [30, 40].map(d => shotsIn(d, 100)), mid = shotsIn(20, 100);
  assert.ok(far.every(g => g <= 3), `in from 30 m and 40 m: ${far} of 100`);
  assert.ok(mid >= 5 && mid <= 40, `in from 20 m: ${mid} of 100`);
});

test('a body standing in front of one falling is kept clear of his drawn head', () => {
  // Drawn, a falling head goes up to 0.564 m out over his feet, but 0.9 m up, under a chest; at a chest's height it is
  // clear of a standing chest from 0.728 m (the tallest head, falling from a stand and from a sprint).
  const NEED = 0.728;
  const p = { x: 0, y: 0, vx: 0, vy: 0, face: 0, role: 'fwd', act: { kind: 'fall', t: 0.57, dur: 1.2 }, down: 0.63 };
  const q = { x: 1, y: 0, vx: 0, vy: 0, face: Math.PI, role: 'fwd', act: null };
  assert.ok(minApart(p, q) >= NEED, `kept ${minApart(p, q).toFixed(3)} m apart, ${NEED} m needed`);
});
