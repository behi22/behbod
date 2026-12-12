// Offside in the 3D match: judged when a teammate plays the ball, from where everyone really is; called only when that
// player then touches it; never from a kick-in, a goal kick or a corner.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { offsideLine, offsideAt, LEVEL } from '../../web/src/games/pure/rules.js';
import { newMatch, stepMatch, ACTS, DT, HALF, WIDE } from '../../web/src/games/pure/football.js';
import { R } from '../../web/src/games/pure/ball.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const P = (team, id, x, y = 0) => ({ team, id, x, y });
// BEHI FC (team 0) attacks +x. Their side: a keeper on the line and two defenders.
const them = (a, b) => [P(1, 5, HALF - 0.4), P(1, 6, a, -3), P(1, 7, b, 3)];

test('the line is the second-last of theirs (the keeper counts), the ball if it is nearer their goal, never short of halfway', () => {
  assert.equal(offsideLine(them(12, 8), 0, 3), 12);
  assert.equal(offsideLine(them(12, 8), 0, 14), 14);
  assert.equal(offsideLine(them(-4, -6), 0, -8), 0);
  // Their keeper up the pitch: the second-last can be him.
  assert.equal(offsideLine([P(1, 5, 9), P(1, 6, 15), P(1, 7, 4)], 0, 2), 9);
  // The other way for their attack.
  assert.equal(offsideLine([P(0, 0, -HALF + 0.4), P(0, 1, -10), P(0, 2, -6)], 1, 0) * -1, -10);
});

test('level is onside, a hair past is not; behind the ball, in his own half, or the one who plays it is never offside', () => {
  const ball = { x: 4, y: 0 }, kicker = P(0, 3, 3.5);
  const at = (x, y = 0) => offsideAt([...them(12, 8), kicker, P(0, 4, x, y)], 0, ball, kicker);
  assert.deepEqual(at(12), []);
  assert.deepEqual(at(12 + LEVEL), []);
  assert.deepEqual(at(12 + LEVEL + 0.01), [4]);
  assert.deepEqual(at(3.9), []);
  const deep = [P(1, 5, -2), P(1, 6, -3, -3), P(1, 7, -9, 3)], ownHalf = P(0, 4, -1);
  assert.deepEqual(offsideAt([...deep, kicker, ownHalf], 0, { x: -8, y: 0 }, kicker), []);
  assert.deepEqual(offsideAt([...them(12, 8), { ...kicker, x: 15 }], 0, { x: 15.4, y: 0 }, { ...kicker, x: 15 }), []);
});

// A match with the keepers in goal and everyone else far away standing still, and `set` placing who matters.
function scene(set) {
  const m = newMatch();
  m.players.forEach((p, i) => { if (p.role !== 'keeper') Object.assign(p, { x: -HALF + 4 + i, y: p.team ? -WIDE + 1 : -WIDE + 3 }); Object.assign(p, { vx: 0, vy: 0, act: null, think: 10 }); });
  Object.assign(m, { owner: null, last: null, pass: null, shot: null });
  set(m, m.squad);
  for (const p of m.players) Object.assign(p, { tx: p.x, ty: p.y, want: 0 });
  return m;
}
// Our 22 is played by a person standing still (a bot never passes to a teammate offside; a person's pass goes where
// it is aimed).
// One seeded stream per match, carried on from one call to the next.
const rngs = new WeakMap(), rngOf = m => rngs.get(m) || rngs.set(m, seeded(5)).get(m);
const play = (m, secs, each) => {
  const ev = [], ctl = { player: m.squad[3], mx: 0, my: 0, pass: false, cross: false, shoot: false, save: false }, rand = rngOf(m);
  for (let t = 0; t < secs; t += DT) { const e = stepMatch(m, rand, ctl); ev.push(...e); each?.(m, e); }
  return ev;
};
// Our 22 on the ball at 2 m, about to pass to our 10 out wide past their two backs at 6 m.
const pass = (where, extra) => scene((m, ps) => {
  const a = ps[3], b = ps[4];
  Object.assign(ps[6], { x: 6, y: -4 }); Object.assign(ps[7], { x: 6, y: -1 });
  Object.assign(a, { x: 2, y: 0, face: Math.atan2(where[1], where[0] - 2), act: { kind: 'pass', t: ACTS.pass.at - DT / 2, ...ACTS.pass, ax: 0, ay: 0 } });
  Object.assign(b, { x: where[0], y: where[1], think: 0 });
  m.owner = a; m.last = a; Object.assign(m.ball, { x: 2.5, y: 0, z: R });
  extra?.(m, ps);
});

test('a pass to a teammate past the line is offside when he takes it: an indirect free kick to them where he took it', () => {
  const m = pass([10, 5]);
  let spot = null, taken = null;
  const ev = play(m, 6, (m, e) => {
    if (e.some(x => x.kind === 'freekick')) spot = { x: m.set.x, y: m.set.y, indirect: m.set.indirect };
    for (const x of e) if (x.kind === 'pass' && spot && !taken) taken = x;
  });
  const off = ev.find(e => e.kind === 'offside');
  assert.ok(off && off.by === m.squad[4], 'our 10 is offside');
  assert.ok(off.line === 6 && off.was > 6 + LEVEL, JSON.stringify({ line: off.line, was: off.was }));
  assert.ok(!ev.some(e => e.kind === 'control' && e.by === m.squad[4]), 'he never has it');
  const fk = ev.find(e => e.kind === 'freekick');
  assert.ok(fk && fk.team === 1 && spot.indirect);
  assert.ok(Math.abs(spot.x - off.x) < 1e-9 && Math.abs(spot.y - off.y) < 1e-9);
  assert.ok(!ev.some(e => e.kind === 'shot'), 'an indirect free kick is passed, never shot');
});

test('the same pass to him level with their backs, or from behind the ball, is onside', () => {
  for (const where of [[6, 5], [6 + LEVEL, 5]]) {
    const ev = play(pass(where), 4);
    assert.ok(!ev.some(e => e.kind === 'offside'), `at ${where[0]}`);
    assert.ok(ev.some(e => e.kind === 'control'));
  }
});

test('offside only when he plays it: a teammate onside taking it is fine; their deliberate touch in between clears it', () => {
  // Our 4 is past the line, but the pass goes to our 10, onside.
  let ev = play(pass([5, 5], (m, ps) => Object.assign(ps[1], { x: 11, y: -6 })), 3);
  assert.ok(ev.some(e => e.kind === 'control' && e.by.num === 10) && !ev.some(e => e.kind === 'offside'));
  // Their back steps into the pass and takes it, then loses it at our 10's feet: he was past the line at our pass,
  // but their play started it again.
  const m = pass([10, 5]);
  let step = 0;
  ev = play(m, 3, m => {
    if (step === 0 && m.ball.x > 4) { step = 1; Object.assign(m.squad[7], { x: m.ball.x + 0.5, y: m.ball.y + m.ball.vy * 0.05, vx: 0, vy: 0 }); }
    if (step === 1 && m.owner === m.squad[7]) { step = 2; const b = m.squad[4]; m.owner = null; Object.assign(m.ball, { x: b.x - 0.4, y: b.y, vx: 0, vy: 0, z: R }); m.squad[7].x -= 3; }
  });
  assert.equal(step, 2, 'their back took it');
  assert.ok(ev.some(e => e.kind === 'control' && e.by === m.squad[4]) && !ev.some(e => e.kind === 'offside'));
});

test('a block by one of theirs does not clear it; a kick-in or a corner is never offside', () => {
  // A hard pass blocked by their back (too hard to take), the rebound reaching our 10 who was past the line: offside.
  const m = pass([10, 5]);
  let step = 0;
  const ev = play(m, 3, m => {
    if (step === 0 && m.ball.x > 4) { step = 1; const v = Math.hypot(m.ball.vx, m.ball.vy); Object.assign(m.squad[7], { x: m.ball.x + (m.ball.vx / v) * 0.3, y: m.ball.y + (m.ball.vy / v) * 0.3, vx: 0, vy: 0 }); m.ball.vx *= 3; m.ball.vy *= 3; }
    if (step === 1 && ev1(m)) { step = 2; const b = m.squad[4]; Object.assign(m.ball, { x: b.x - 0.4, y: b.y, vx: 0, vy: 0, z: R }); m.squad[7].x -= 3; }
  });
  function ev1(m) { return m.last === m.squad[7] && !m.owner; }
  assert.equal(step, 2, 'blocked');
  assert.ok(ev.some(e => e.kind === 'block' && e.by === m.squad[7]));
  assert.ok(ev.some(e => e.kind === 'offside' && e.by === m.squad[4]));
  // Restarts: our 22 takes each with our 10 past their backs; he may take it.
  for (const kind of ['kickin', 'corner']) {
    const r = scene((m, ps) => {
      Object.assign(ps[6], { x: 6, y: -4 }); Object.assign(ps[7], { x: 6, y: -1 }); Object.assign(ps[4], { x: 10, y: 5 });
      Object.assign(m.ball, { x: kind === 'corner' ? HALF - 0.4 : 3, y: kind === 'corner' ? WIDE - 0.4 : WIDE - 0.05 });
      // The taker behind the ball, facing where he plays it.
      const a = Math.atan2(-m.ball.y * 0.8, kind === 'corner' ? 0 : 6);
      Object.assign(ps[3], { x: m.ball.x - Math.cos(a) * 0.6, y: m.ball.y - Math.sin(a) * 0.6, face: a });
      Object.assign(m, { phase: 'set', set: { kind, team: 0, taker: ps[3], wait: 0.5, age: 0, indirect: false } });
    });
    // Once it is played, the ball to our 10's feet: his touch is judged from the restart.
    let moved = false;
    const e2 = play(r, 5, m => { if (!moved && m.last === m.squad[3] && !m.owner && m.phase === 'play') { moved = true; const b = m.squad[4]; Object.assign(m.ball, { x: b.x - 0.4, y: b.y, z: R, vx: 0, vy: 0, vz: 0 }); } });
    assert.ok(e2.some(e => e.kind === (kind === 'corner' ? 'cross' : 'pass')), `${kind} taken`);
    assert.ok(moved && e2.some(e => e.kind === 'control' && e.by === r.squad[4]), `${kind}: our 10 takes it`);
    assert.ok(!e2.some(e => e.kind === 'offside'), kind);
  }
});

test('forty bot matches: the bots seldom stray offside', () => {
  let calls = 0;
  for (let i = 0; i < 40; i++) {
    const m = newMatch({ level: [0.72, 1, 1.32][i % 3] }), rand = seeded(900 + i * 17);
    for (let t = 0; t < 180 && m.phase !== 'over'; t += DT) for (const e of stepMatch(m, rand)) if (e.kind === 'offside') calls++;
  }
  assert.ok(calls <= 4, `${calls} offsides in 40 matches`);
});

test('twenty matches I play, passing to a teammate put near their line (onside or past it): offsides are called, each one past the line when my side last played it, from where everyone stood then', () => {
  let calls = 0;
  for (let g = 0; g < 20; g++) {
    const m = newMatch(), rand = seeded(700 + g * 13), aim = seeded(31 + g);
    let at = null, seen = null;
    for (let t = 0; t < 120 && m.phase !== 'over'; t += DT) {
      const me = m.owner?.team === 0 && m.phase === 'play' ? m.owner : null;
      let control = null;
      const q = me && aim() < 0.02 && m.players.find(p => p.team === 0 && p !== me && p.role !== 'keeper' && p.x > me.x);
      if (q) {
        const line = Math.max(0, m.ball.x, m.players.filter(p => p.team === 1).map(p => p.x).sort((a, b) => b - a)[1]);
        Object.assign(q, { x: Math.min(HALF - 1, line - 1 + aim() * 3), vx: 0, vy: 0 });
        control = { player: me, mx: q.x - me.x, my: q.y - me.y, pass: true, cross: false, shoot: false, save: false };
      }
      for (const e of stepMatch(m, rand, control)) {
        if (e.kind !== 'offside' || e.by.team !== 0) continue;
        calls++;
        // The line worked out here from where everyone stood (the second-last of theirs, the ball, halfway), within a
        // step's running of the moment it was played.
        const line = Math.max(0, at.ball, at.xs.filter(p => p.team === 1).map(p => p.x).sort((a, b) => b - a)[1]), x = at.xs.find(p => p.id === e.by.id).x;
        assert.ok(x > line + LEVEL - 0.1, JSON.stringify({ x, line, g, t }));
      }
      if (m.watch && m.watch !== seen) { seen = m.watch; if (m.watch.team === 0) at = { ball: m.ball.x, xs: m.players.map(p => ({ id: p.id, team: p.team, x: p.x })) }; }
    }
  }
  assert.ok(calls >= 40, `${calls} offsides called`);
});
