// A goal's replay: the match says who scored, the assist, how hard and from how far (an own goal, a penalty); it holds
// the kickoff while the replay plays; the film keeps the seconds round the goal, and the replay plays them three times.
// Nobody standing is carried over the grass in its celebration.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, stepMatch, DT, HALF, WIDE } from '../../web/src/games/pure/football.js';
import { makeFilm, replayPlan, HZ, GOAL_BEFORE, GOAL_AFTER, REPLAY_SLOW } from '../../web/src/games/pure/matchrec.js';
import { SPOT } from '../../web/src/games/pure/rules.js';

// A pass's seconds as played (its slowed part at REPLAY_SLOW).
const passSeconds = p => (p.to - p.from + (p.slow ? Math.max(0, Math.min(p.to, p.slow[1]) - Math.max(p.from, p.slow[0])) * (1 / REPLAY_SLOW - 1) : 0)) / HZ;
const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const ctl = (player, more = {}) => ({ player, mx: 0, my: 0, pass: false, cross: false, shoot: false, save: false, charge: false, ...more });
const find = (m, team, num) => m.players.find(p => p.team === team && p.num === num);
// The way a side attacks along x.
const dir = team => (team ? -1 : 1);
// Steps until `until(m, ev)` or `secs` run out, with `each(m)` giving the control; the events.
function run(m, rand, secs, until, each = () => null) {
  const ev = [];
  for (let t = 0; t < secs; t += DT) { const e = stepMatch(m, rand, each(m)); ev.push(...e); if (until(m, e)) break; }
  return ev;
}
// Our 10 on the ball outside their box with our 22 free beside him (level, so onside), everyone else far away and their
// keeper held off beside his goal (`away`, each step).
function chance() {
  const m = newMatch(), rand = seeded(3), ten = find(m, 0, 10), me = find(m, 0, 22), keeper = m.players.find(p => p.team === 1 && p.role === 'keeper');
  for (const p of m.players) Object.assign(p, { x: -16, y: (p.id % 5) * 2 - 4, vx: 0, vy: 0, act: null, think: 0.1 });
  Object.assign(ten, { x: 9, y: 4, face: -Math.PI / 2 }); Object.assign(me, { x: 9, y: -1, face: 0 });
  const away = () => Object.assign(keeper, { x: HALF - 0.35, y: 3.4, vx: 0, vy: 0, act: null, cool: 1 });
  away();
  Object.assign(m, { owner: ten, last: ten, pass: null, shot: null });
  Object.assign(m.ball, { x: 9, y: 3.6, z: 0.11, vx: 0, vy: 0, vz: 0 });
  return { m, rand, ten, me, away };
}
// The ball sent over their goal line, between the posts, last touched by `last` after `kick` struck it.
function scored(last, kick) {
  const m = newMatch(), rand = seeded(4);
  m.players = m.players.filter(p => p.role !== 'keeper');
  Object.assign(m, { owner: null, last, kick, passer: null, shot: null });
  Object.assign(m.ball, { x: HALF - 1, y: 0.5, z: 0.4, vx: 9, vy: 0, vz: 0 });
  return run(m, rand, 1, (m, e) => e.some(x => x.kind === 'goal')).find(e => e.kind === 'goal');
}

test('a goal says who scored it, the assist, the strike\'s pace and its distance: our 10 to our 22, who scores', () => {
  const { m, rand, ten, me, away } = chance();
  let passed = false, held = 0;
  const ev = run(m, rand, 5, (m, e) => e.some(x => x.kind === 'goal'), m => {
    away();
    if (!passed) { if (m.pass) passed = true; return ctl(ten, { pass: true, mx: 0, my: -1 }); }
    // Shoot held for half a second (a little over half the bar), then let go.
    return m.owner === me ? ctl(me, { shoot: held++ === 0, charge: held <= 60, mx: 1, my: -1 }) : ctl(me);
  });
  const goal = ev.find(e => e.kind === 'goal'), shot = ev.find(e => e.kind === 'shot');
  assert.ok(goal && shot, `a pass, a shot and a goal: ${ev.map(e => e.kind).join(' ')}`);
  assert.equal(goal.by, me); assert.equal(goal.assist, ten);
  assert.equal(goal.own, false); assert.equal(goal.penalty, false);
  assert.ok(goal.speed > 18 && goal.speed < 30, `${goal.speed} m/s`);
  assert.ok(goal.distance > 2 && goal.distance < 12 && Math.abs(goal.distance - Math.hypot(HALF - m.kick.x, m.kick.y)) < 1e-9, `${goal.distance} m`);
  assert.ok(goal.shotAt > 0 && goal.shotAt < m.clock, `struck at ${goal.shotAt}`);
});

test('a ball that goes in off the other side (a save, a body) is the striker\'s; one they kicked in is their own goal; off a teammate it is his', () => {
  const m = newMatch(), me = find(m, 0, 22), ten = find(m, 0, 10), keeper = m.players.find(p => p.team === 1 && p.role === 'keeper'), back = find(m, 1, 3);
  const shot = by => ({ by, x: HALF - 8, y: 1, speed: 23, at: 0.5 });
  const saved = scored(keeper, shot(me));
  assert.ok(saved.by === me && !saved.own && saved.speed === 23 && Math.abs(saved.distance - Math.hypot(8, 1)) < 1e-9, 'off the keeper: ours, his strike');
  const own = scored(back, shot(back));
  assert.ok(own.by === back && own.own && own.team === 0 && own.assist === null && own.distance === null && own.speed > 8 && own.speed < 10, 'kicked in by their 3: an own goal, at its pace over the line');
  const off = scored(me, shot(ten));
  assert.ok(off.by === me && !off.own && off.distance === null && off.speed > 8 && off.speed < 10, 'our 10\'s strike in off our 22: his, at its pace over the line');
});

test('a pass is an assist only until the other side touches the ball', () => {
  const { m, rand, ten } = chance(), them = find(m, 1, 3);
  // Their 3 in the lane of our 10's pass, standing.
  Object.assign(them, { x: 9, y: 1.6, vx: 0, vy: 0, think: 5 });
  let passed = false;
  run(m, rand, 2, m => m.owner === them, m => { if (!passed) { if (m.pass) passed = true; return ctl(ten, { pass: true, mx: 0, my: -1 }); } return null; });
  assert.equal(m.owner, them, 'their 3 took the pass');
  assert.equal(m.passer, null);
});

test('a penalty scored in a match: the taker\'s, from the spot, at its pace, no assist (bots, seeded)', () => {
  let goals = 0;
  for (let seed = 1; seed <= 30 && goals < 3; seed++) {
    const m = newMatch(), rand = seeded(seed);
    for (const p of m.players) if (p.role !== 'keeper') Object.assign(p, { x: HALF - SPOT - 3 - (p.id % 5) * 0.8, y: (p.id % 5) * 1.6 - 3.2, vx: 0, vy: 0, act: null, think: 10 });
    Object.assign(m, { phase: 'stop', wait: DT / 2, next: { kind: 'penalty', team: 0, x: HALF - SPOT, y: 0 }, owner: null, last: null, pass: null, shot: null, passer: find(m, 0, 10) });
    const goal = run(m, rand, 12, (m, e) => e.some(x => x.kind === 'goal') || (m.pen?.result && m.pen.result !== 'goal')).find(e => e.kind === 'goal');
    if (!goal) continue;
    goals++;
    assert.ok(goal.penalty && goal.by.team === 0 && !goal.own && goal.assist === null, `seed ${seed}`);
    assert.ok(Math.abs(goal.distance - SPOT) < 1e-9 && goal.speed > 17, `seed ${seed}: ${goal.distance} m, ${goal.speed} m/s`);
  }
  assert.ok(goals >= 3, `${goals} penalties in`);
});

test('held for its replay, everyone walks back and the ball is brought to the spot meanwhile, ready (`back`) without kicking off; let go, the kickoff at once', () => {
  for (const [seed, d] of [[5, 1], [6, -1], [7, 1], [8, -1]]) {
    const m = newMatch(), rand = seeded(seed);
    m.players = m.players.filter(p => p.role !== 'keeper');
    Object.assign(m, { owner: null, last: find(m, d > 0 ? 0 : 1, d > 0 ? 22 : 9), hold: true });
    Object.assign(m.ball, { x: d * (HALF - 1), y: 0.5, z: 0.4, vx: d * 9, vy: 0, vz: 0 });
    run(m, rand, 1, (m, e) => e.some(x => x.kind === 'goal'));
    const at = m.clock, kicker = find(m, m.kickoff, m.kickoff ? 9 : 22);
    let worst = 0, was = { ...m.ball };
    const ev = run(m, rand, 15, m => {
      worst = Math.max(worst, Math.hypot(m.ball.x - was.x, m.ball.y - was.y)); was = { ...m.ball };
      return m.back;
    });
    const tag = `seed ${seed}, ${(m.clock - at).toFixed(1)} s after the goal`;
    assert.ok(m.back && m.held && m.phase === 'goal' && !ev.some(e => e.kind === 'kickoff'), `${tag}: back ${m.back}, ${m.phase}`);
    assert.ok(Math.hypot(m.ball.x, m.ball.y) < 0.1 && worst <= 0.25 && Math.hypot(kicker.x + dir(m.kickoff) * 0.5, kicker.y) < 0.3
      && m.players.every(p => p === kicker || p.x * dir(p.team) < 0), `${tag}: ball ${m.ball.x.toFixed(2)}, ${m.ball.y.toFixed(2)}, moved ${worst.toFixed(2)} m in a step`);
    m.hold = m.held = false;
    const go = stepMatch(m, rand);
    assert.ok(go.some(e => e.kind === 'kickoff') && m.phase === 'play', `${tag}: no kickoff the step it was let go`);
  }
});

test('a penalty scored and held for its replay walks back as one not held: the assistant leaves the goal line, ready well inside the cap, nobody official on the pitch at the kickoff', () => {
  let goals = 0;
  for (let seed = 1; seed <= 30 && goals < 4; seed++) {
    const team = seed % 2, d = dir(team), took = {};
    for (const hold of [false, true]) {
      const m = newMatch(), rand = seeded(seed);
      m.players.forEach((p, i) => { if (p.role !== 'keeper') Object.assign(p, { x: d * (HALF - SPOT - 3 - (i % 5) * 0.8), y: (i % 5) * 1.6 - 3.2 + (p.team ? 0.8 : 0), vx: 0, vy: 0, act: null, think: 10 }); });
      Object.assign(m, { phase: 'stop', wait: DT / 2, next: { kind: 'penalty', team, x: d * (HALF - SPOT), y: 0 }, owner: null, last: null, pass: null, shot: null });
      if (!run(m, rand, 12, (m, e) => e.some(x => x.kind === 'goal') || (m.pen?.result && m.pen.result !== 'goal')).some(e => e.kind === 'goal')) break;
      const at = m.clock;
      m.hold = hold;
      const ev = run(m, rand, 15, (m, e) => (hold ? m.back : e.some(x => x.kind === 'kickoff')));
      if (hold) { assert.ok(m.back && !ev.some(e => e.kind === 'kickoff'), `seed ${seed}: never back`); m.hold = m.held = false; assert.ok(stepMatch(m, rand).some(e => e.kind === 'kickoff'), `seed ${seed}: no kickoff once let go`); }
      took[hold] = m.clock - at;
      const on = m.officials.filter(o => Math.abs(o.y) < WIDE).map(o => `${o.job} at ${o.x.toFixed(1)}, ${o.y.toFixed(1)}`);
      assert.equal(m.phase, 'play', `seed ${seed}, hold ${hold}: kicked off`);
      assert.deepEqual(on, [], `seed ${seed}, hold ${hold}: on the pitch at the kickoff`);
    }
    if (took.true === undefined) continue;
    goals++;
    assert.ok(took.true < 10.5 && Math.abs(took.true - took.false) < 0.1, `seed ${seed}, team ${team}: kicked off ${took.true.toFixed(2)} s after the goal held, ${took.false.toFixed(2)} s not held`);
  }
  assert.ok(goals >= 4, `${goals} penalties in`);
});

test('held for its replay, a goal\'s kickoff waits until it is let go; without the hold it comes after the celebration, once they are back', () => {
  for (const hold of [false, true]) {
    const m = newMatch(), rand = seeded(5);
    m.players = m.players.filter(p => p.role !== 'keeper');
    Object.assign(m, { owner: null, last: find(m, 0, 22), hold });
    Object.assign(m.ball, { x: HALF - 1, y: 0.5, z: 0.4, vx: 9, vy: 0, vz: 0 });
    run(m, rand, 1, (m, e) => e.some(x => x.kind === 'goal'));
    const at = m.clock, ev = run(m, rand, hold ? 8 : 12, (m, e) => e.some(x => x.kind === 'kickoff'));
    if (!hold) { assert.ok(ev.some(e => e.kind === 'kickoff') && m.clock - at > 3.2 && m.clock - at < 11, `kicked off ${(m.clock - at).toFixed(2)} s after`); continue; }
    assert.ok(!ev.some(e => e.kind === 'kickoff') && m.phase === 'goal' && m.held, 'still held 8 s on');
    m.hold = false; m.held = false;
    const go = run(m, rand, 8, (m, e) => e.some(x => x.kind === 'kickoff'));
    assert.ok(go.some(e => e.kind === 'kickoff') && m.phase === 'play', 'kicked off once let go');
  }
});

test('a goal\'s celebration, 24 goals in bot matches: nobody standing is carried over the grass, whoever runs into him takes the push', () => {
  let goals = 0, carried = 0, first = '';
  for (let g = 0; g < 12 && goals < 24; g++) {
    const m = newMatch({ kickoff: g % 2 }), rand = seeded(500 + g), was = new Map(m.players.map(p => [p, { x: p.x, y: p.y, dove: false }]));
    for (let i = 0; i < 180 / DT && m.phase !== 'over' && goals < 24; i++) {
      const before = m.phase;
      stepMatch(m, rand);
      if (before === 'goal' && m.phase !== 'goal') goals++;
      // A dive just over: he stands up off the grass at once, pushing off whoever is beside him (apart from this).
      const up = m.players.filter(p => was.get(p).dove && p.act?.kind !== 'dive');
      for (const p of m.players) {
        const w = was.get(p), moved = Math.hypot(p.x - w.x, p.y - w.y) / DT;
        // Faster than a walk while his own pace says he stands.
        if (m.phase === 'goal' && moved > 2 && Math.hypot(p.vx, p.vy) < 0.5 && !up.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 1.5)) {
          carried++; first ||= `game ${g} at ${m.clock.toFixed(1)} s: ${p.team}/${p.num} at ${moved.toFixed(1)} m/s in ${p.act?.kind || 'no move'}`;
        }
        Object.assign(w, { x: p.x, y: p.y, dove: p.act?.kind === 'dive' });
      }
    }
  }
  assert.equal(goals, 24);
  assert.equal(carried, 0, `${carried} steps carried, the first ${first}`);
});

test('the film keeps the five seconds before a goal and the one after, the officials too, once that second is filmed', () => {
  const m = newMatch(), rand = seeded(8), film = makeFilm();
  let goal = null, clip = null;
  for (let t = 0; t < 400 && !clip; t += DT) {
    const ev = stepMatch(m, rand);
    film.step(m);
    if (!goal && ev.some(e => e.kind === 'goal')) { goal = m.clock; film.goal(); assert.equal(film.take(), null, 'not before the second after'); }
    if (goal) clip = film.take();
  }
  assert.ok(goal && clip, 'a goal and its clip');
  assert.equal(clip.frames.length, (GOAL_BEFORE + GOAL_AFTER) * HZ);
  assert.equal(clip.goalAt, GOAL_BEFORE * HZ);
  const at = clip.frames[clip.goalAt].b, before = clip.frames[clip.goalAt - 3].b;
  assert.ok(Math.abs(at[0]) > HALF - 1 && Math.abs(before[0]) < Math.abs(at[0]), `the ball at the line at the goal's frame: ${at[0]}`);
  assert.ok(clip.frames.every(f => f.p.length === 10 && f.o.length === 2), 'every player and both officials in every frame');
  assert.equal(film.take(), null, 'taken once');
});

test('a clip never runs across a ball or a player put in place (a restart set, a kickoff): it starts after one before the goal and ends before one after it', () => {
  const m = newMatch(), rand = seeded(8), film = makeFilm(), secs = (s, f = () => {}) => { for (let t = 0; t < s - 1e-9; t += DT) { stepMatch(m, rand); f(); film.step(m); } };
  const jumps = c => c.frames.slice(1).filter((f, i) => Math.hypot(f.b[0] - c.frames[i].b[0], f.b[1] - c.frames[i].b[1]) > 1.5 || f.p.some((p, j) => Math.hypot(p[0] - c.frames[i].p[j][0], p[1] - c.frames[i].p[j][1]) > 1)).length;
  secs(3);
  // The ball set 4 m along for a restart, then the goal a second later; a player put back 0.4 s after it.
  Object.assign(m.ball, { x: m.ball.x + 4, vx: 0, vy: 0 });
  secs(1);
  film.goal();
  secs(0.4);
  const p = m.players[3]; Object.assign(p, { x: p.x + 3 });
  secs(0.8);
  const clip = film.take();
  assert.ok(clip, 'a clip');
  assert.equal(jumps(clip), 0, 'nothing put in place inside it');
  assert.ok(Math.abs(clip.goalAt - HZ) <= 1, `from the ball being set: ${clip.goalAt} frames before the goal`);
  assert.ok(Math.abs(clip.frames.length - clip.goalAt - 0.4 * HZ) <= 1, `to the player put back: ${clip.frames.length - clip.goalAt} frames after the goal`);
  // With nothing put in place, the whole five seconds before and the one after.
  const n = newMatch(), r2 = seeded(8), f2 = makeFilm();
  for (let t = 0; t < 6; t += DT) { stepMatch(n, r2); f2.step(n); }
  f2.goal();
  for (let t = 0; t < 1.05; t += DT) { stepMatch(n, r2); f2.step(n); }
  const whole = f2.take();
  assert.equal(whole.goalAt, GOAL_BEFORE * HZ);
  assert.equal(whole.frames.length, (GOAL_BEFORE + GOAL_AFTER) * HZ);
});

test('a clip never runs across a ball in a fan\'s hands (drawn there only live): it starts after he has thrown it back', () => {
  const m = newMatch(), rand = seeded(8), film = makeFilm(), secs = s => { for (let t = 0; t < s - 1e-9; t += DT) { stepMatch(m, rand); film.step(m); } };
  secs(2);
  m.ball.crowd = { t: 0, lift: 0.35, thrown: false, from: { x: 0, y: 16, z: 2 }, at: { x: 0, y: 16.5, z: 2.3 } };
  secs(0.5);
  m.ball.crowd = null;
  secs(1.5);
  film.goal();
  secs(1.05);
  const clip = film.take();
  assert.ok(Math.abs(clip.goalAt - 1.5 * HZ) <= 1, `from the throw: ${clip.goalAt} frames before the goal`);
});

test('the replay: three passes (the broadcast side, behind the scorer, behind the net), the last slowed round the strike, about twelve seconds', () => {
  for (const before of [8, 15, 30]) {
    const n = 180, goalAt = 150, shotAt = goalAt - before, plan = replayPlan(n, goalAt, shotAt);
    assert.deepEqual(plan.map(p => p.angle), ['broadcast', 'scorer', 'net']);
    assert.ok(plan.every(p => p.from >= 0 && p.to < n && p.from < shotAt && p.to > goalAt), JSON.stringify(plan));
    assert.ok(!plan[0].slow && !plan[1].slow && plan[2].slow[0] <= shotAt && plan[2].slow[1] >= shotAt, 'only the last slowed, round the strike');
    const total = plan.reduce((a, p) => a + passSeconds(p), 0);
    assert.ok(total > 10.5 && total < 13.5, `${total.toFixed(1)} s with the strike ${before} frames before`);
  }
  assert.ok(Math.abs(passSeconds({ from: 0, to: 30, slow: [10, 20] }) - (20 + 10 / REPLAY_SLOW) / HZ) < 1e-9);
  // A clip short at the start (a goal straight after a kickoff) and no strike known.
  const short = replayPlan(50, 20);
  assert.ok(short.every(p => p.from >= 0 && p.to <= 49 && p.from < 20), JSON.stringify(short));
});
