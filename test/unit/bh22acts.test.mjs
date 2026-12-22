import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBot, roll, wrap } from '../../web/src/pure/drive.js';
import { DANCE, JOY, PET, GREET, dance, joy, petted, greeting, pourTea, offerTea, chat } from '../../web/src/pure/bh22acts.js';

const DT = 1 / 60, REST = { y: 0, pitch: 0, roll: 0, headYaw: null, headPitch: 0, headRoll: 0, gazeY: 0, hz: 2.6, v: null, w: 0 };
// The whole performance on real wheels: where it goes and how it holds itself.
function play(act, time) {
  const b = makeBot(), log = [];
  for (let t = 0; t < time; t += DT) { const a = { ...REST }; act(t, a); roll(b, a.v ?? 0, a.w, DT); log.push({ ...a, x: b.x, z: b.z, yaw: b.yaw, turn: b.w, on: b.v }); }
  return log;
}
test('dancing and celebrating, it stays about where it was, and never spins like a plate', () => {
  for (const [name, act, time] of [['dance', dance, DANCE.time], ['joy', joy, JOY.time]]) {
    const log = play(act, time), far = Math.max(...log.map(l => Math.hypot(l.x, l.z)));
    assert.ok(far < 0.55, `${name} wanders ${far.toFixed(2)} m`);
    let spun = 0;
    for (const l of log) if (Math.abs(l.turn) > 0.8 && Math.abs(l.on) < 0.03) spun += Math.abs(l.turn) * DT;
    assert.ok(spun < 1.2, `${name}: ${spun.toFixed(2)} rad round its own middle`);
  }
});
test('celebrating, it never goes all the way round: no turning like a plate in a microwave', () => {
  const log = play(joy, JOY.time);
  assert.ok(Math.max(...log.map(l => Math.abs(l.yaw))) < 0.9, `${Math.max(...log.map(l => Math.abs(l.yaw))).toFixed(2)} rad`);
  assert.ok(Math.max(...log.map(l => l.z)) > 0.2, 'it dashes up to you');
  assert.ok(Math.hypot(log.at(-1).x, log.at(-1).z) < 0.25, `and back: ${Math.hypot(log.at(-1).x, log.at(-1).z).toFixed(2)}`);
});
test('the jumps come when it is not rolling, and inside its time', () => {
  for (const [jumps, time] of [[DANCE.jumps, DANCE.time], [JOY.jumps, JOY.time]]) for (const [i, t] of jumps.entries()) { assert.ok(t > 0 && t < time - 0.4); if (i) assert.ok(t - jumps[i - 1] > 0.45); }
  assert.ok(JOY.jumps[1] + 0.4 < JOY.dash && JOY.jumps[2] > 3.2);
});
test('petted, it sinks a little into the hand and is back up at the end, with no jump between two frames', () => {
  const log = play(petted, PET.time);
  assert.ok(Math.min(...log.map(l => l.y)) < -0.02 && Math.min(...log.map(l => l.y)) > -0.045);
  assert.ok(Math.abs(log.at(-1).y) < 0.004 && Math.abs(log.at(-1).pitch) < 1e-3);
  for (let i = 1; i < log.length; i++) for (const k of ['y', 'pitch', 'headPitch']) assert.ok(Math.abs(log[i][k] - log[i - 1][k]) < 0.02, `${k} at ${i}`);
  assert.ok(log.every(l => l.v === null), 'it does not drive off');
});

test('it bows to a pet and comes back up, and its small acts never jump between two frames', () => {
  const g = play(greeting, GREET.time);
  assert.ok(Math.min(...g.map(l => l.y)) < -0.03 && Math.abs(g.at(-1).y) < 0.004 && Math.abs(g.at(-1).headRoll) < 0.01 && Math.abs(g.at(-1).pitch) < 0.002);
  for (const [name, act, time] of [['greeting', greeting, GREET.time], ['pour', pourTea, 2], ['offer', offerTea, 2.5], ['chat', chat, 3.5]]) {
    const log = play(act, time);
    for (let i = 1; i < log.length; i++) for (const k of ['y', 'pitch', 'roll', 'headPitch', 'headRoll']) assert.ok(Math.abs(log[i][k] - log[i - 1][k]) < 0.022, `${name}: ${k} at ${(i * DT).toFixed(2)}`);
    assert.ok(log.every(l => l.y > -0.06 && l.y <= 0.0001), `${name} stays within its legs' reach`);
  }
});
