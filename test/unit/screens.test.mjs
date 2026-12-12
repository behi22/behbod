// The match's screens: the loading screen's bar and line, and a goal's lower third facts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN_UP, FINISH, barPlan, barAt, loadStep, goalCard } from '../../web/src/games/pure/screens.js';

// The bar's fill every 1/60 s through a plan.
const walk = plan => Array.from({ length: Math.ceil(plan.at(-1)[0] * 60) + 2 }, (_, i) => barAt(plan, i / 60).v);
const forward = (vs, why) => vs.forEach((v, i) => i && assert.ok(v >= vs[i - 1] - 1e-12, `${why}: ${vs[i - 1]} then ${v} at ${i}`));

test('while the match builds the bar runs on from where it is, never back, never still, never full', () => {
  for (const [v, s, built] of [[0, 0, 0], [0.1, 0.2, 0.3], [0.5, 0.05, 0.55], [0.9, 0, 0.95], [0.97, 0, 0.99]]) {
    const plan = barPlan({ v, s, built, done: false, up: 1 }), vs = walk(plan);
    assert.equal(plan[0][0], 0); assert.equal(plan[0][1], v);
    forward(vs, `from ${v}`);
    plan.slice(1).forEach(([, x], i) => assert.ok(x > plan[i][1], `still between ${plan[i][0]} s and ${plan[i + 1][0]} s from ${v}`));
    assert.ok(vs.at(-1) < 1, `full before it is built, from ${v}`);
  }
});

test('the bar heads a little past the build and slows there, at an even pace at most', () => {
  const plan = barPlan({ v: 0, s: 0, built: 0.3, done: false, up: 0 });
  // Up to speed in a quarter of a second, then no faster than a fifth of the bar a second.
  assert.ok(barAt(plan, 0.25).s > 0.19 && plan.slice(1).every(([t, x], i) => (x - plan[i][1]) / (t - plan[i][0]) <= 0.2 + 1e-9));
  // With no more built it slows near the build plus a bit (0.6), then creeps on.
  const near = barAt(plan, 4), late = barAt(plan, 10);
  assert.ok(near.v > 0.55 && near.v < 0.65 && near.s < 0.05, JSON.stringify(near));
  assert.ok(late.v > near.v && late.v < 0.8 && late.s > 0, JSON.stringify(late));
  // However long the build, it never runs past 0.9 of the way on its own before creeping, and never fills.
  const stuck = barPlan({ v: 0, s: 0, built: 0.95, done: false, up: 0 });
  assert.ok(barAt(stuck, 6).v <= 0.91 && stuck.at(-1)[1] < 0.985 + 1e-9);
});

test('planned again, it carries on at the speed it had', () => {
  const first = barPlan({ v: 0, s: 0, built: 0.3, done: false, up: 0 }), at = barAt(first, 0.8);
  const next = barPlan({ v: at.v, s: at.s, built: 0.55, done: false, up: 0.8 });
  assert.ok(Math.abs(barAt(next, 0.05).s - at.s) < 0.05, JSON.stringify([at, barAt(next, 0.05)]));
});

test(`built early, the bar fills smoothly from where it is and lands full when the screen has been up ${MIN_UP} s`, () => {
  for (const [v, s, up] of [[0.4, 0.2, 2], [0.1, 0.05, 0.5], [0.8, 0.2, 4]]) {
    const plan = barPlan({ v, s, built: 1, done: true, up }), vs = walk(plan);
    assert.equal(plan[0][1], v); assert.equal(plan.at(-1)[1], 1);
    assert.ok(Math.abs(up + plan.at(-1)[0] - MIN_UP) < 1e-9, `lands at ${up + plan.at(-1)[0]} s`);
    forward(vs, `done from ${v}`);
    // No jump: from the speed it had (or slower, when that would overshoot), to still at full.
    assert.ok(barAt(plan, 0.01).s <= s + 0.05, JSON.stringify(barAt(plan, 0.01)));
    assert.ok(barAt(plan, plan.at(-1)[0] - 0.01).s < 0.05);
  }
});

test(`built late, the bar fills in ${FINISH} s, never back`, () => {
  for (const [v, s] of [[0.6, 0.2], [0.98, 0.01], [0, 0]]) {
    const plan = barPlan({ v, s, built: 1, done: true, up: 9 });
    assert.ok(Math.abs(plan.at(-1)[0] - FINISH) < 1e-9); assert.equal(plan.at(-1)[1], 1);
    forward(walk(plan), `late from ${v}`);
  }
});

test('read between its points the bar is on the straight line, still before and after the plan', () => {
  const plan = [[0, 0.2], [1, 0.4], [2, 0.5]];
  assert.deepEqual(barAt(plan, -1), { v: 0.2, s: 0 });
  assert.ok(Math.abs(barAt(plan, 0.5).v - 0.3) < 1e-12 && Math.abs(barAt(plan, 0.5).s - 0.2) < 1e-12);
  assert.ok(Math.abs(barAt(plan, 1.5).v - 0.45) < 1e-12);
  assert.deepEqual(barAt(plan, 3), { v: 0.5, s: 0 });
});

test('the loading line follows the build: lights, teams, kits, referees, then kick off', () => {
  const seen = [0, 0.29, 0.3, 0.54, 0.55, 0.9, 0.95, 0.99, 1].map(v => loadStep(v));
  assert.deepEqual(seen, ['Lights on', 'Lights on', 'Teams out', 'Teams out', 'Kits on', 'Kits on', 'Referees out', 'Referees out', 'Kick off']);
});

test("the save of the week builds the ground in its first 80%, then finds the save, then is ready", () => {
  const seen = [0, 0.3, 0.55, 0.75, 0.95, 1].map(a => a * 0.8).concat([0.99, 1]).map(v => loadStep(v, true));
  assert.deepEqual(seen, ['Lights on', 'Teams out', 'Kits on', 'Kits on', 'Referees out', "Finding this week's save", "Finding this week's save", 'Ready']);
});

test("a goal's lower third: the kind, the scorer and his side, the minute, the assist and the strike", () => {
  const by = { team: 0, num: 22, role: 'fwd' }, assist = { team: 0, num: 10 };
  assert.deepEqual(goalCard({ team: 0, by, assist, minute: 34, speed: 22.5, distance: 3.2 }),
    { kind: 'GOAL', team: 0, num: 22, side: 'BEHI FC', minute: 34, assist: 10, kmh: 81, metres: 3 });
  const pen = goalCard({ team: 1, by: { team: 1, num: 9, role: 'fwd' }, penalty: true, minute: 61, speed: 19, distance: 11 });
  assert.equal(pen.kind, 'PENALTY'); assert.equal(pen.side, 'BOTS'); assert.equal(pen.assist, null); assert.equal(pen.metres, 11);
  // An own goal: their 3 put it in for us; the goal is ours, the number and side his.
  const own = goalCard({ team: 0, by: { team: 1, num: 3, role: 'back' }, own: true, minute: 5, speed: 9, distance: null });
  assert.deepEqual([own.kind, own.team, own.num, own.side, own.metres], ['OWN GOAL', 0, 3, 'BOTS', null]);
  // Nobody to credit: no number or side.
  const none = goalCard({ team: 1, minute: 0, speed: 0 });
  assert.deepEqual([none.num, none.side], [null, null]);
});
