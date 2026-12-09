// A match's penalty once the kick is decided: a dead ball (in, held, gone out) keeps the penalty's view on it for
// PEN_HOLD seconds so it is seen, then play goes on from it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, stepMatch, DT, HALF, PEN_HOLD } from '../../web/src/games/pure/football.js';
import { SPOT } from '../../web/src/games/pure/rules.js';
import { GOAL_W, GOAL_H } from '../../web/src/games/pure/ball.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
// A penalty to `team` set up: the foul given in their area, stepped to the set piece.
function penaltyFor(team, seed = 5) {
  const m = newMatch(), rand = seeded(seed), d = team ? -1 : 1;
  m.players.forEach((p, i) => { if (p.role !== 'keeper') Object.assign(p, { x: d * (HALF - SPOT - 3 - (i % 5) * 0.8), y: (i % 5) * 1.6 - 3.2 + (p.team ? 0.8 : 0), vx: 0, vy: 0, act: null, think: 10 }); });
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

test('a penalty gone wide or over: the ball goes on out while everyone stands and the view stays on it, PEN_HOLD seconds, then the goal kick (both ends)', () => {
  for (const team of [0, 1]) for (const [y, z] of [[GOAL_W / 2 + 1.2, 0.5], [1, GOAL_H + 1.2]]) {
    const { m, rand, pen } = forced(team, { y: -y, z, pace: 18 });
    run(m, rand, 3, () => !!pen.result);
    const tag = `team ${team} at ${y.toFixed(1)}, ${z.toFixed(1)}`;
    assert.equal(pen.result, 'missed', tag);
    const end = pen.end, past = [];
    let restart = null;
    for (let t = 0; t < 4 && !restart; t += DT) {
      const x = m.ball.x;
      stepMatch(m, rand);
      if (m.phase === 'pen') { past.push(Math.abs(m.ball.x) > Math.abs(x) || Math.hypot(m.ball.vx, m.ball.vy) < 0.05); assert.ok(m.players.every(p => Math.hypot(p.vx, p.vy) < 0.3), `${tag}: everyone stands`); }
      else restart = { at: m.clock - end, phase: m.phase, kind: m.set?.kind, team: m.set?.team, pen: m.pen };
    }
    assert.ok(restart && Math.abs(restart.at - PEN_HOLD) < 2 * DT, `${tag}: restarted ${restart?.at.toFixed(2)} s after it went out`);
    assert.ok(past.every(Boolean) && Math.abs(m.ball.x) < HALF, `${tag}: the ball went on out, then onto the goal kick spot`);
    assert.deepEqual([restart.phase, restart.kind, restart.team, restart.pen], ['set', 'goalkick', 1 - team, null], tag);
  }
});
