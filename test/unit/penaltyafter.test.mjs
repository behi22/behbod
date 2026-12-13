// A match's penalty once the kick is decided: a dead ball (in, held, gone out) keeps the penalty's view on it for
// PEN_HOLD seconds so it is seen, then play goes on from it; a ball that comes back into play (parried, off the frame
// or off anyone) is play at once, with nothing of the penalty left.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, stepMatch, DT, HALF, PEN_HOLD } from '../../web/src/games/pure/football.js';
import { SPOT } from '../../web/src/games/pure/rules.js';
import { R, GOAL_W, GOAL_H, launch } from '../../web/src/games/pure/ball.js';
import { BOARD, STAND } from '../../web/src/games/pure/ground.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
// A penalty to `team` set up: the foul given in their area (the ball on the spot), stepped to the set piece.
function penaltyFor(team, seed = 5) {
  const m = newMatch(), rand = seeded(seed), d = team ? -1 : 1;
  m.players.forEach((p, i) => { if (p.role !== 'keeper') Object.assign(p, { x: d * (HALF - SPOT - 3 - (i % 5) * 0.8), y: (i % 5) * 1.6 - 3.2 + (p.team ? 0.8 : 0), vx: 0, vy: 0, act: null, think: 10 }); });
  Object.assign(m.ball, { x: d * (HALF - SPOT), y: 0 });
  Object.assign(m, { phase: 'stop', wait: DT / 2, next: { kind: 'penalty', team, x: d * (HALF - SPOT), y: 0 }, owner: null, last: null, pass: null, shot: null });
  stepMatch(m, rand);
  return { m, rand };
}
// Steps the bots until `until(m, ev)` or `secs` run out; the events.
function run(m, rand, secs, until) {
  const ev = [];
  for (let t = 0; t < secs; t += DT) { const e = stepMatch(m, rand); ev.push(...e); if (until(m, e)) break; }
  return ev;
}
// A bot's penalty with its shot set by hand as the kick starts (`shot`: across and up at the goal line, and pace) and
// the keeper left standing.
function forced(team, shot, seed = 7) {
  const { m, rand } = penaltyFor(team, seed), pen = m.pen;
  run(m, rand, 20, () => !!pen.shot);
  Object.assign(pen.shot, shot); pen.plan = null;
  return { m, rand, pen };
}

test('a penalty held: the view stays on the keeper while he holds it, PEN_HOLD seconds, and he throws it out only after (bots, 80 seeded)', () => {
  let held = 0;
  for (let i = 0; i < 80; i++) {
    const { m, rand } = penaltyFor(i % 2, 500 + i), pen = m.pen;
    const ev = run(m, rand, 12, () => !!pen.result);
    if (!ev.some(e => e.kind === 'save' && e.held)) continue;
    held++;
    let gone = null, threw = null;
    for (let t = 0; t < 6 && threw === null; t += DT) {
      stepMatch(m, rand);
      if (gone === null && !m.pen) gone = m.clock - pen.end;
      if (threw === null && m.owner !== pen.keeper) threw = m.clock - pen.end;
    }
    assert.ok(gone !== null && Math.abs(gone - PEN_HOLD) < 2 * DT, `seed ${500 + i}: the view went ${gone?.toFixed(2)} s after the save`);
    assert.ok(threw !== null && threw > gone, `seed ${500 + i}: thrown at ${threw?.toFixed(2)} s, the view gone at ${gone?.toFixed(2)} s`);
  }
  assert.ok(held >= 3, `${held} held`);
});

test('a penalty gone wide or over: the ball goes on out (off the boards behind the goal, never through them) while everyone stands and the view stays on it, PEN_HOLD seconds, then the goal kick, the ball brought to its spot (both ends)', () => {
  for (const team of [0, 1]) for (const [y, z] of [[GOAL_W / 2 + 1.2, 0.5], [1, GOAL_H + 1.2]]) {
    const { m, rand, pen } = forced(team, { y: -y, z, pace: 18 });
    run(m, rand, 3, () => !!pen.result);
    const tag = `team ${team} at ${y.toFixed(1)}, ${z.toFixed(1)}`;
    assert.equal(pen.result, 'missed', tag);
    const end = pen.end;
    let through = false, far = 0, caught = false;
    let restart = null;
    for (let t = 0; t < 4 && !restart; t += DT) {
      const x = m.ball.x, wasIn = !m.ball.crowd;
      stepMatch(m, rand);
      caught = caught || (wasIn && !!m.ball.crowd);
      // Over the boards only above them, and then into the crowd, never past the back of the stand.
      const face = HALF + BOARD.end - BOARD.t / 2 - R;
      if (m.phase === 'pen') { far = Math.max(far, Math.abs(m.ball.x)); if (Math.abs(x) < face && Math.abs(m.ball.x) >= face + 0.01) through = through || m.ball.z < BOARD.h + R; assert.ok(m.players.every(p => Math.hypot(p.vx, p.vy) < 0.3), `${tag}: everyone stands`); }
      else restart = { at: m.clock - end, phase: m.phase, kind: m.set?.kind, team: m.set?.team, pen: m.pen };
    }
    assert.ok(restart && Math.abs(restart.at - PEN_HOLD) < 2 * DT, `${tag}: restarted ${restart?.at.toFixed(2)} s after it went out`);
    const back = HALF + BOARD.end + STAND.gap + STAND.rows * STAND.deep, spot = { x: m.set.x, y: m.set.y };
    assert.ok(far > HALF + 1 && !through && far < back && (z < BOARD.h || caught), `${tag}: the ball went on out (to ${far.toFixed(2)} m), off the boards or over them into the crowd`);
    assert.deepEqual([restart.phase, restart.kind, restart.team, restart.pen], ['set', 'goalkick', 1 - team, null], tag);
    run(m, rand, 15, m => m.phase === 'play');
    assert.ok(m.phase === 'play' && Math.hypot(m.ball.x - spot.x, m.ball.y - spot.y) < 0.3, `${tag}: the goal kick taken from its spot`);
  }
});

// Steps a forced penalty until the ball comes back (or 3 s); then checks play is on with nothing of the penalty left,
// and that the players go for it. `last`: who must have played it last as it came back.
function backInPlay(m, rand, pen, tag, last = null) {
  const ev = run(m, rand, 3, () => !!pen.result);
  assert.ok(m.ball.vx * Math.sign(pen.goal) < 0 && Math.abs(m.ball.x) < HALF, `${tag}: coming back out`);
  assert.deepEqual([m.phase, m.pen, m.set, m.owner], ['play', null, null, null], `${tag}: play at once, the penalty gone`);
  if (last) assert.equal(m.last, last, `${tag}: off ${last.num}, his touch`);
  // The set-up kept them from thinking; in a match each thinks within a fifth of a second.
  for (const p of m.players) p.think = Math.min(p.think, 0.2);
  run(m, rand, 0.8, () => false);
  assert.ok(m.players.some(p => p.role !== 'keeper' && Math.hypot(p.vx, p.vy) > 1.5), `${tag}: players going for it`);
  return ev;
}

test('a match penalty parried back out: play at once with nothing of the penalty left, and the players go for it (taken and kept)', () => {
  for (const team of [0, 1]) {
    const { m, rand, pen } = forced(team, { y: 0, z: 1, pace: 24 });
    const save = backInPlay(m, rand, pen, `team ${team}`).find(e => e.kind === 'save');
    assert.ok(save && !save.held && pen.result === 'saved', `team ${team}: parried`);
  }
});

test('a match penalty back off a post or the bar: play at once, not a frozen penalty, with nothing of it left (both ends)', () => {
  for (const team of [0, 1]) for (const [y, z, hit] of [[GOAL_W / 2, 1, 'post'], [-GOAL_W / 2, 0.5, 'post'], [1, GOAL_H, 'bar']]) {
    const { m, rand, pen } = forced(team, { y, z, pace: 18 });
    const ev = backInPlay(m, rand, pen, `team ${team} ${hit}`);
    assert.ok(ev.some(e => e.kind === hit) && pen.result === 'missed', `team ${team}: off the ${hit}`);
  }
});

test('a match penalty off someone in its way: his touch (he played it last), and play at once', () => {
  for (const team of [0, 1]) {
    const { m, rand, pen } = forced(team, { y: 0, z: 0.6, pace: 18 }), d = Math.sign(pen.goal);
    const by = m.players.find(p => p.team !== team && p.role !== 'keeper');
    run(m, rand, 1, () => m.phase === 'pen');
    Object.assign(by, { x: pen.goal - d * 5, y: m.ball.y + (pen.goal - d * 5 - m.ball.x) * (m.ball.vy / m.ball.vx), vx: 0, vy: 0 });
    backInPlay(m, rand, pen, `team ${team}`, by);
  }
});

test('a rebound put in: a goal in play, his, with no penalty left through it and the kickoff after (taken and kept)', () => {
  for (const team of [0, 1]) {
    const { m, rand, pen } = forced(team, { y: 0, z: 1, pace: 24 });
    run(m, rand, 3, () => !!pen.result);
    run(m, rand, 0.3, () => false);
    // Struck first time from where it has got to into the corner on its side, past the keeper (beaten to it), well
    // inside the time the old view lasted.
    const by = m.players.find(p => p.team === team && p.role !== 'keeper' && p !== pen.taker), b = m.ball;
    m.last = by; pen.keeper.cool = 1;
    Object.assign(b, { wx: 0, wy: 0, wz: 0 }, launch(b, pen.goal, Math.sign(b.y) * (GOAL_W / 2 - 0.4), 0.4, 0.16, HALF));
    const ev = run(m, rand, 2, () => m.phase === 'goal');
    const goal = ev.find(e => e.kind === 'goal');
    assert.ok(goal && goal.team === team && goal.by === by, `team ${team}: the goal his`);
    assert.equal(m.pen, null, `team ${team}: no penalty at the goal`);
    run(m, rand, 14, () => m.phase === 'play');
    assert.deepEqual([m.phase, m.pen], ['play', null], `team ${team}: kicked off`);
  }
});
