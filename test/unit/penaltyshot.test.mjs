// A penalty in the 3D match, the same from kick to dead ball in a match and in a shootout: the shot goes exactly where
// it was aimed at the power held (every part of the goal, every power, mine and a bot's), the keeper faces the taker the
// whole time, everyone else watches from outside the area and reacts each in his own way, and a shootout's taker walks
// back once his reaction is over.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, stepMatch, startShootout, keeperFaces, DT, HALF } from '../../web/src/games/pure/football.js';
import { inArea, SPOT } from '../../web/src/games/pure/rules.js';
import { GOAL_W, GOAL_H } from '../../web/src/games/pure/ball.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const ang = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const ctl = (player, more = {}) => ({ player, mx: 0, my: 0, pass: false, cross: false, shoot: false, save: false, charge: false, ...more });
// A match's penalty to us at the +x goal, set up and stepped to the set piece.
function matchPen(seed = 5) {
  const m = newMatch(), rand = seeded(seed);
  m.players.forEach((p, i) => { if (p.role !== 'keeper') Object.assign(p, { x: HALF - SPOT - 4 - (i % 5) * 0.8, y: (i % 5) * 1.6 - 3.2 + (p.team ? 0.8 : 0), vx: 0, vy: 0, act: null, think: 10 }); });
  Object.assign(m, { phase: 'stop', wait: DT / 2, next: { kind: 'penalty', team: 0, x: HALF - SPOT, y: 0 }, owner: null, last: null, pass: null, shot: null });
  stepMatch(m, rand);
  return { m, rand };
}
// A shootout's first kick, ours or theirs (the coin forced), stepped to the set piece.
function shootoutPen(ours = true, seed = 5) {
  const m = newMatch(), rand = seeded(seed);
  m.score = [1, 1];
  startShootout(m, () => (ours ? 0.1 : 0.9));
  for (let i = 0; i < 6000 && m.phase !== 'set'; i++) stepMatch(m, rand);
  return { m, rand };
}
// Kicks it (as the person when `aim` is given, with the aim and power held) with the keeper taken off the pitch once it
// is struck, so nothing is in the way; returns where and when the ball crossed the goal line, and the shot decided.
function kick(m, rand, aim = null) {
  const pen = m.pen, k = pen.keeper, phases = new Set();
  let at = null, kicked = null;
  for (let i = 0; i < 2400 && !at; i++) {
    if (aim && m.phase === 'set') { Object.assign(pen.aim, { y: aim.y, z: aim.z }); Object.assign(pen, { power: aim.power, ask: true }); }
    if (m.phase === 'pen' && m.players.includes(k)) m.players = m.players.filter(p => p !== k);
    const prev = { x: m.ball.x, y: m.ball.y, z: m.ball.z };
    stepMatch(m, rand, aim ? ctl(pen.taker) : null);
    phases.add(m.phase);
    if (pen.kickAt != null && kicked === null) kicked = m.clock;
    if (Math.abs(prev.x) < HALF && Math.abs(m.ball.x) >= HALF) {
      const u = (HALF - Math.abs(prev.x)) / (Math.abs(m.ball.x) - Math.abs(prev.x));
      at = { y: prev.y + (m.ball.y - prev.y) * u, z: prev.z + (m.ball.z - prev.z) * u, t: m.clock - kicked };
    }
  }
  return { at, shot: pen.shot, phases: [...phases] };
}

test('my penalty goes exactly where I aimed at the power I held: every part of the goal, every power, in a match and a shootout', () => {
  const ys = [-(GOAL_W / 2 - 0.25), 0, GOAL_W / 2 - 0.25], zs = [0.25, GOAL_H / 2, GOAL_H - 0.2];
  for (const where of ['match', 'shootout']) for (const y of ys) for (const z of zs) for (const power of [0, 0.5, 1]) {
    const { m, rand } = where === 'match' ? matchPen() : shootoutPen(true);
    const r = kick(m, rand, { y, z, power });
    const tag = `${where} aim ${y.toFixed(2)}, ${z.toFixed(2)} power ${power}`;
    assert.ok(r.at, `${tag}: never reached the line`);
    assert.ok(Math.abs(r.at.y - y) < 0.03 && Math.abs(r.at.z - z) < 0.03, `${tag}: crossed at ${r.at.y.toFixed(3)}, ${r.at.z.toFixed(3)}`);
    assert.ok(Math.abs(r.shot.pace - (12 + 8 * power)) < 1e-9, `${tag}: pace ${r.shot.pace}`);
    assert.ok(r.phases.includes('pen'), `${tag}: through the penalty's own step`);
  }
});

test("a bot's penalty goes exactly where it picked, in a match and a shootout (60 seeded)", () => {
  for (let n = 0; n < 60; n++) {
    const { m, rand } = n % 2 ? matchPen(100 + n) : shootoutPen(n % 4 === 0, 100 + n);
    const r = kick(m, rand);
    assert.ok(r.at && Math.abs(r.at.y - r.shot.y) < 0.03 && Math.abs(r.at.z - r.shot.z) < 0.03, `${n}: aimed ${r.shot.y.toFixed(2)}, ${r.shot.z.toFixed(2)}, crossed ${r.at?.y.toFixed(2)}, ${r.at?.z.toFixed(2)}`);
  }
});

test('one penalty, two settings: the same kick in a match and a shootout flies the same path', () => {
  const a = matchPen(), b = shootoutPen(true);
  const ra = kick(a.m, a.rand, { y: 1.4, z: 1.5, power: 0.7 }), rb = kick(b.m, b.rand, { y: 1.4, z: 1.5, power: 0.7 });
  assert.deepEqual(ra.shot, rb.shot);
  assert.ok(Math.abs(ra.at.y - rb.at.y) < 1e-6 && Math.abs(ra.at.z - rb.at.z) < 1e-6 && Math.abs(ra.at.t - rb.at.t) < DT + 1e-9, JSON.stringify([ra.at, rb.at]));
});

test('the keeper faces the taker and the ball from his line to the kick, and dives facing out (match and shootout, 40 seeded)', () => {
  for (let n = 0; n < 40; n++) {
    const { m, rand } = n % 2 ? matchPen(300 + n) : shootoutPen(n % 4 === 0, 300 + n);
    const k = m.pen.keeper, pen = m.pen;
    let worst = 0, diveOff = 0, dived = false, settled = 0;
    for (let i = 0; i < 1200 && !pen.result; i++) {
      stepMatch(m, rand);
      if (k.act?.kind === 'dive') { dived = true; diveOff = Math.max(diveOff, ang(k.face, keeperFaces(k) > 0 ? 0 : Math.PI)); continue; }
      // Once he has stopped on his line (a moment to turn from walking along it), until the kick.
      settled = Math.abs(k.x - (HALF - 0.35)) < 0.15 && Math.hypot(k.vx, k.vy) < 0.3 ? settled + DT : 0;
      if (settled > 0.4 && m.phase === 'set') worst = Math.max(worst, ang(k.face, Math.atan2(m.ball.y - k.y, m.ball.x - k.x)));
    }
    assert.ok(worst < 0.35, `${n}: ${(worst * 57.3).toFixed(0)} degrees off the ball on his line`);
    if (dived) assert.ok(diveOff < 0.05, `${n}: dived ${(diveOff * 57.3).toFixed(0)} degrees off facing out`);
  }
});

test('everyone else watches from outside the area facing the ball, and a goal has each side react, each player in his own moment and not all alike', () => {
  const { m, rand } = matchPen(7), pen = m.pen;
  const others = () => m.players.filter(p => p !== pen.taker && p.role !== 'keeper');
  for (let i = 0; i < 2400 && m.phase !== 'pen'; i++) {
    if (m.phase === 'set') { Object.assign(pen.aim, { y: 2.1, z: 0.4 }); Object.assign(pen, { power: 1, ask: true }); pen.keeper.cool = 1e9; }
    stepMatch(m, rand, ctl(pen.taker));
  }
  const atKick = others().map(p => ({ out: !inArea(p.x, p.y, HALF), off: ang(p.face, Math.atan2(m.ball.y - p.y, m.ball.x - p.x)) }));
  assert.ok(atKick.every(o => o.out), 'nobody in the area');
  assert.ok(atKick.every(o => o.off < 0.6), `facing the ball to within ${(Math.max(...atKick.map(o => o.off)) * 57.3).toFixed(0)} degrees`);
  pen.keeper.cool = 1e9;
  const starts = new Map();
  for (let i = 0; i < 600; i++) {
    stepMatch(m, rand, null);
    for (const p of m.squad) if (p.act && ['fist', 'clap', 'cheer', 'hips', 'hands'].includes(p.act.kind) && !starts.has(p)) starts.set(p, { kind: p.act.kind, at: m.clock, team: p.team });
  }
  assert.equal(m.score[0], 1, 'a goal');
  const list = [...starts.values()];
  assert.ok(list.length >= 5, `${list.length} reacting`);
  assert.ok(new Set(list.map(r => r.kind)).size >= 3, JSON.stringify(list.map(r => r.kind)));
  assert.ok(list.filter(r => r.team === 0).every(r => ['fist', 'clap', 'cheer'].includes(r.kind)) && list.filter(r => r.team === 1).every(r => ['hips', 'hands'].includes(r.kind)), JSON.stringify(list));
  const times = list.map(r => r.at).sort((a, b) => a - b);
  assert.ok(times.at(-1) - times[0] > 0.4 && new Set(times.map(t => t.toFixed(3))).size >= list.length - 1, JSON.stringify(times));
});

test('a shootout taker stands for his reaction, then walks back to the circle at a walk', () => {
  const { m, rand } = shootoutPen(true, 11), t = m.pen.taker;
  let reacted = null, movingInReaction = 0, fastest = 0;
  for (let i = 0; i < 2400 && !(m.so.state === 'kick' && m.pen.taker !== t); i++) {
    stepMatch(m, rand);
    if (!m.pen?.result && m.so.state !== 'after') continue;
    if (t.act && ['fist', 'cheer', 'hands'].includes(t.act.kind)) { reacted = t.act.kind; if (t.act.t > 0.2) movingInReaction = Math.max(movingInReaction, Math.hypot(t.vx, t.vy)); }
    else if (reacted) fastest = Math.max(fastest, Math.hypot(t.vx, t.vy));
  }
  assert.ok(reacted, 'he reacted');
  assert.ok(movingInReaction < 0.05, `moved at ${movingInReaction.toFixed(2)} m/s in his reaction`);
  assert.ok(fastest > 0.5 && fastest <= 1.65, `walked back at up to ${fastest.toFixed(2)} m/s`);
});

test('the view behind the taker waits for him at his mark, and nobody else stands in the lane behind the spot where it looks from, in matches and shootouts (40 seeded)', () => {
  for (let n = 0; n < 40; n++) {
    const { m, rand } = n % 2 ? matchPen(500 + n) : shootoutPen(n % 4 === 0, 500 + n);
    const pen = m.pen, t = pen.taker, mark = HALF - SPOT - 2.2, spot = HALF - SPOT;
    let early = false, inLane = null;
    for (let i = 0; i < 2400 && m.phase === 'set'; i++) {
      stepMatch(m, rand);
      if (pen.atMark && !early && Math.hypot(t.x - mark, t.y) > 0.4 && !pen.go) early = true;
    }
    assert.ok(pen.atMark && !early, `${n}: the view waited for him at his mark`);
    for (const p of m.players) if (p !== t && p.role !== 'keeper' && p.x < spot && p.x > spot - 8 && Math.abs(p.y) < 2.7) inLane = { num: p.num, x: p.x, y: p.y };
    assert.equal(inLane, null, `${n}: ${JSON.stringify(inLane)} in the lane behind the spot at the kick`);
  }
});

test('taking one, shoot held and let go while he walks up (before the view behind him is up) neither aims, fills power nor sets him off; only a press once it is live does', () => {
  const { m, rand } = matchPen(9), pen = m.pen, t = pen.taker;
  const aim0 = { ...pen.aim };
  let walked = 0;
  // All the way to his mark: shoot pressed, held and let go, a way held; then nothing until it is live.
  for (let i = 0; i < 2400 && !pen.atMark; i++) { stepMatch(m, rand, ctl(t, { mx: 1, my: -1, charge: i % 100 < 70, shoot: i % 100 === 0 })); walked++; }
  for (let i = 0; i < 600 && !pen.live; i++) stepMatch(m, rand, ctl(t));
  assert.ok(pen.live && walked > 30, 'it went live after he walked up');
  assert.deepEqual(pen.aim, aim0, 'the aim did not move');
  assert.ok(pen.power === 0 && !pen.ask && !pen.go, JSON.stringify({ power: pen.power, ask: pen.ask, go: pen.go }));
  // Live: a second with nothing pressed, nothing happens; then a press and let go sets him off.
  for (let i = 0; i < 120; i++) stepMatch(m, rand, ctl(t));
  assert.ok(!pen.go && pen.kickAt === null, 'still waiting for his press');
  for (let i = 0; i < 40; i++) stepMatch(m, rand, ctl(t, { charge: true }));
  for (let i = 0; i < 240 && pen.kickAt === null; i++) stepMatch(m, rand, ctl(t));
  assert.ok(pen.power > 0.3 && pen.kickAt !== null, JSON.stringify({ power: pen.power, kicked: pen.kickAt }));
});

test('a bot taker never sets off before the view behind him is up (40 seeded, matches and shootouts)', () => {
  for (let n = 0; n < 40; n++) {
    const { m, rand } = n % 2 ? matchPen(700 + n) : shootoutPen(n % 4 === 0, 700 + n);
    const pen = m.pen;
    let early = false;
    for (let i = 0; i < 2400 && m.phase === 'set'; i++) { stepMatch(m, rand); if (pen.go && !pen.live) early = true; }
    assert.ok(!early && pen.kickAt !== null, `${n}: set off before it was live`);
  }
});

test('taking one, shoot still held from the walk-up when it goes live does nothing until he lets go and presses again', () => {
  const { m, rand } = matchPen(9), pen = m.pen, t = pen.taker;
  for (let i = 0; i < 2400 && !pen.live; i++) stepMatch(m, rand, ctl(t, { charge: true }));
  for (let i = 0; i < 120; i++) stepMatch(m, rand, ctl(t, { charge: true }));
  assert.ok(pen.power === 0 && !pen.go, `held over: power ${pen.power}`);
  stepMatch(m, rand, ctl(t));
  for (let i = 0; i < 60; i++) stepMatch(m, rand, ctl(t, { charge: true }));
  assert.ok(pen.power > 0.4, `a fresh press fills it: ${pen.power}`);
});
