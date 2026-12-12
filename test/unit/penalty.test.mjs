// Penalties in the 3D match: every one is the person's when one plays (he takes ours, keeps theirs), a bot keeper reads
// or guesses as Striker 22's does, and what saves is the keeper's body as it is drawn, met anywhere along the ball's path.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, stepMatch, diveBody, penaltyDue, ACTS, DT, HALF, WIDE } from '../../web/src/games/pure/football.js';
import { inArea, SPOT } from '../../web/src/games/pure/rules.js';
import { R, GOAL_W, GOAL_H, makeBall, stepBall, launch } from '../../web/src/games/pure/ball.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
// A penalty to `team` set up: the foul given in their area (the ball on the spot), stepped to the set piece.
function penaltyFor(team, seed = 5) {
  const m = newMatch(), rand = seeded(seed), d = team ? -1 : 1;
  m.players.forEach((p, i) => { if (p.role !== 'keeper') Object.assign(p, { x: d * (HALF - SPOT - 3 - (i % 5) * 0.8), y: (i % 5) * 1.6 - 3.2 + (p.team ? 0.8 : 0), vx: 0, vy: 0, act: null, think: 10 }); });
  Object.assign(m.ball, { x: d * (HALF - SPOT), y: 0 });
  Object.assign(m, { phase: 'stop', wait: DT / 2, next: { kind: 'penalty', team, x: d * (HALF - SPOT), y: 0 }, owner: null, last: null, pass: null, shot: null });
  stepMatch(m, rand);
  assert.equal(m.phase, 'set'); assert.ok(m.pen && m.pen.team === team);
  return { m, rand };
}
const ctl = (player, more = {}) => ({ player, mx: 0, my: 0, pass: false, cross: false, shoot: false, save: false, ...more });
// Steps with `each(m)` giving the control for the step (null for bots only), until `until(m, ev)` or `secs` run out.
function run(m, rand, secs, each, until) {
  const ev = [];
  for (let t = 0; t < secs; t += DT) { const e = stepMatch(m, rand, each(m)); ev.push(...e); if (until?.(m, e)) break; }
  return ev;
}

// Shots at a keeper diving on the line of the +x goal: theirs, or ours there as in a shootout (`guard`). Each shot's path
// with nobody there (near the goal in the match's own centimetre steps) is looked at every millimetre against the body
// as drawn at that moment, the keeper's moves taken from the same dive played with the ball far away.
function swept(team, shots, seed) {
  const rand = seeded(seed), out = { met: 0, saved: 0, phantom: 0, bad: null };
  for (let n = 0; n < shots && !out.bad; n++) {
    const side = rand() < 0.5 ? -1 : 1, lift = [0, 0.5, 1][Math.floor(rand() * 3)], v = 2.5 + rand() * 3.7, y = (rand() - 0.5) * 0.6, t = rand() * 0.2;
    const from = { x: HALF - 5 - rand() * 4, y: (rand() - 0.5) * 3 }, ty = side * (0.2 + rand() * 2.2) + (rand() - 0.5), tz = 0.15 + rand() * 1.8, pace = 18 + rand() * 10;
    const scene = shot => {
      const m = newMatch(), k = m.players.find(p => p.team === team && p.role === 'keeper');
      m.players.forEach(p => { if (p !== k) Object.assign(p, { x: -HALF + 2 + p.id, y: -WIDE + 1, think: 99 }); });
      if (team === 0) k.guard = HALF;
      Object.assign(k, { x: HALF - 0.35, y, vx: 0, vy: 0, face: Math.PI, act: { kind: 'dive', t, ...ACTS.dive, side, lift, v }, think: 99 });
      Object.assign(m.ball, makeBall(), { x: shot ? from.x : -HALF + 6, y: shot ? from.y : -6 });
      if (shot) Object.assign(m.ball, launch(m.ball, HALF, ty, tz, (HALF - from.x) / pace, HALF));
      Object.assign(m, { owner: null, last: m.players[team ? 3 : 8], shot: shot ? { team: 1 - team, by: m.players[team ? 3 : 8], t: 0 } : null, pass: null });
      return { m, k };
    };
    const ghost = scene(false), track = [{ y: ghost.k.y, t: ghost.k.act.t }];
    for (let i = 0; i < 0.7 / DT && ghost.k.act; i++) { stepMatch(ghost.m, () => 0.5); track.push({ y: ghost.k.y, t: ghost.k.act?.t ?? 9 }); }
    const { m, k } = scene(true), free = { ...m.ball };
    let meets = false, frame = false;
    for (let s = 1; s < track.length && !meets && free.x < HALF + R; s++) {
      const a0 = track[s - 1], a1 = track[s], n = Math.abs(free.x) > HALF - 8 ? Math.max(1, Math.ceil((Math.hypot(free.vx, free.vy, free.vz) * DT) / 0.01)) : 1;
      for (let i = 1; i <= n && !meets; i++) {
        const a = { x: free.x, y: free.y, z: free.z };
        frame ||= stepBall(free, DT / n, HALF).some(e => e === 'post' || e === 'bar');
        const steps = Math.max(1, Math.ceil(Math.hypot(free.x - a.x, free.y - a.y, free.z - a.z) / 0.001));
        for (let j = 1; j <= steps && !meets; j++) {
          const f = j / steps, u = (i - 1 + f) / n, q = { x: a.x + (free.x - a.x) * f, y: a.y + (free.y - a.y) * f, z: a.z + (free.z - a.z) * f }, at = a0.t + (a1.t - a0.t) * u;
          const body = diveBody({ ...k, y: a0.y + (a1.y - a0.y) * u, act: { ...k.act, t: at } });
          if (at < 0.75 && body.some(([p, e, r]) => segGap(q, p, e) - r < R - 0.002)) meets = true;
        }
      }
    }
    const ev = run(m, seeded(n), 1.2, () => null, (m, e) => e.some(x => x.kind === 'goal' || x.kind === 'save') || m.phase !== 'play');
    const goal = ev.some(e => e.kind === 'goal'), save = ev.some(e => e.kind === 'save' && e.by === k);
    if (meets && !frame) { out.met++; if (save) out.saved++; if (goal || !save) out.bad = `shot ${n} met the body and ${goal ? 'went in' : 'was not saved'}`; }
    else if (save) out.phantom++;
  }
  return out;
}
test('the swept save: every shot whose path meets the diving body as drawn is saved, never a goal (600 seeded shots; off the woodwork first it may still go in off him)', () => {
  const r = swept(1, 600, 41);
  assert.equal(r.bad, null);
  assert.ok(r.met > 100, `${r.met} met`);
  // A ball that never comes within the drawn body is never saved by the dive: the odd one only grazes a hand within 2 mm.
  assert.ok(r.phantom <= 3, `${r.phantom} saved without meeting`);
});
test('the same for our keeper in the far goal, as in the shootout (400 seeded shots)', () => {
  const r = swept(0, 400, 43);
  assert.equal(r.bad, null);
  assert.ok(r.met > 60 && r.phantom <= 3, JSON.stringify(r));
});
function segGap(q, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = dx * dx + dy * dy + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy + (q.z - a.z) * dz) / L));
  return Math.hypot(q.x - a.x - dx * t, q.y - a.y - dy * t, q.z - a.z - dz * t);
}

test('taking ours: the aim moves on the goal mouth (never outside the frame), nothing happens until shoot, then the run-up and the ball from the spot exactly to the aim', () => {
  // Seed 8: their keeper dives the right way too late, so the ball's flight is seen all the way to the line.
  const { m, rand } = penaltyFor(0, 8), t = m.pen.taker;
  // Once it is live (he is at his mark, the view behind him up), aim for the top right corner as he sees it (right is
  // -y going +x), held for two seconds.
  run(m, rand, 8, m => ctl(t), m => m.pen.live);
  const ev = run(m, rand, 2, m => ctl(t, { mx: 1, my: -1 }));
  assert.equal(m.phase, 'set', 'not taken without shoot');
  assert.ok(!ev.some(e => e.kind === 'shot'));
  assert.ok(m.pen.aim.y <= -GOAL_W / 2 + 0.3 && m.pen.aim.y > -GOAL_W / 2 && m.pen.aim.z >= GOAL_H - 0.3 && m.pen.aim.z < GOAL_H, JSON.stringify(m.pen.aim));
  // Back to a spot inside the far post, high; then shoot.
  m.pen.aim = { y: -1.8, z: 1.6 };
  const spot = { x: m.ball.x, y: m.ball.y };
  let at = null, struck = null;
  run(m, rand, 3, (m) => ctl(t, { shoot: true }), (m, e) => { if (!struck && e.some(x => x.kind === 'shot')) { struck = { x: m.ball.x, y: m.ball.y, tx: t.x, shot: { ...m.pen.shot } }; } if (struck && !at && m.ball.x >= HALF - 0.05) at = { y: m.ball.y, z: m.ball.z }; return at || e.some(x => x.kind === 'save'); });
  assert.ok(struck, 'struck');
  assert.ok(Math.abs(struck.x - spot.x) < 0.3 && Math.abs(struck.y) < 0.1, 'from the spot');
  assert.ok(struck.tx < spot.x - 0.2, 'the taker behind the ball as it goes');
  assert.ok(struck.shot.y === -1.8 && struck.shot.z === 1.6, `struck at the aim: ${JSON.stringify(struck.shot)}`);
  assert.ok(at && Math.abs(at.y + 1.8) < 0.05 && Math.abs(at.z - 1.6) < 0.05, `and there at the line: ${JSON.stringify(at)}`);
});

test('keeping theirs: along the line and never off it before the kick; a dive the way held, high with up, low with back', () => {
  const { m, rand } = penaltyFor(1), k = m.pen.keeper;
  // Along his line to one side, never past the post.
  run(m, rand, 1.5, m => ctl(k, { my: 1 }), m => m.phase !== 'set' || m.pen.go);
  assert.ok(Math.abs(k.x - (-HALF + 0.35)) < 0.1, `on his line: ${k.x}`);
  assert.ok(k.y > 1 && k.y < GOAL_W / 2 - 0.3, `along it: ${k.y}`);
  for (const [mx, lift] of [[1, 1], [-1, 0], [0, 0.5]]) {
    const { m, rand } = penaltyFor(1), k = m.pen.keeper;
    run(m, rand, 8, m => ctl(k), m => m.pen.live);
    run(m, rand, 0.05, m => ctl(k, { save: true, my: -1, mx }), m => !!k.act);
    assert.ok(k.act?.kind === 'dive' && k.act.side === -1 && k.act.lift === lift, JSON.stringify(k.act));
  }
});

test('a keeper who goes early: the bot taker rolls it the other way most of the time (200 seeded)', () => {
  let other = 0, n = 0;
  for (let i = 0; i < 200; i++) {
    const { m, rand } = penaltyFor(1, 100 + i), k = m.pen.keeper;
    let dove = false;
    run(m, rand, 6, m => { const c = ctl(k, { save: m.pen?.go && !dove, my: 1 }); if (c.save) dove = true; return c; }, m => !!m.pen?.shot);
    if (!m.pen?.shot || !dove) continue;
    n++;
    if (m.pen.shot.y < 0) other++;
  }
  assert.ok(n > 150 && other / n > 0.6, `${other} of ${n} the other way`);
});

test('the bot keeper reads or guesses: corners hit hard mostly beaten, some saved; down the middle, or soft, saved more often (300 seeded each)', () => {
  const rate = (aim, power = 1) => {
    let saves = 0;
    for (let i = 0; i < 300; i++) {
      const { m, rand } = penaltyFor(0, 7 + i), t = m.pen.taker;
      m.pen.aim = aim(i); m.pen.power = power;
      const ev = run(m, rand, 10, () => ctl(t, { shoot: true }), (m, e) => e.some(x => ['goal', 'save', 'goalkick', 'corner'].includes(x.kind)));
      if (ev.some(e => e.kind === 'save')) saves++;
    }
    return saves / 300;
  };
  const corner = i => ({ y: (i % 2 ? 1 : -1) * 1.9, z: i % 3 ? 0.4 : 1.6 }), corners = rate(corner), soft = rate(corner, 0), middle = rate(() => ({ y: 0, z: 0.8 }));
  assert.ok(corners >= 0.03 && corners < 0.3, `corners saved ${corners}`);
  assert.ok(middle > corners, `middle ${middle} against corners ${corners}`);
  assert.ok(soft > corners, `soft corners ${soft} against hard ${corners}`);
});

test('a penalty given is due from the whistle until it is taken and done, so time up waits for it (60 seeded, both ends)', () => {
  for (let i = 0; i < 60; i++) {
    const team = i % 2, d = team ? -1 : 1, m = newMatch(), rand = seeded(500 + i);
    Object.assign(m, { phase: 'stop', wait: 0.5, next: { kind: 'penalty', team, x: d * (HALF - SPOT), y: 0 }, owner: null, last: null, pass: null, shot: null });
    let pen = null, t = 0;
    for (; t < 14 && penaltyDue(m); t += DT) { stepMatch(m, rand); pen ||= m.pen; }
    assert.ok(!penaltyDue(m), `still due after 14 s (${m.phase})`);
    assert.ok(pen && pen.kickAt != null && pen.result, `due only until it was taken: ${m.phase} at ${t.toFixed(2)} s`);
  }
  assert.ok(!penaltyDue(newMatch()), 'nothing due at a kickoff');
});

test('a penalty is decided when the ball is dead or the keeper gets to it, its view gone a moment later, and bots alone still take and keep them', () => {
  let goals = 0, saves = 0, done = 0;
  for (let i = 0; i < 60; i++) {
    const { m, rand } = penaltyFor(i % 2, 300 + i), pen = m.pen;
    const ev = run(m, rand, 12, () => null, m => !m.pen);
    if (!m.pen) done++;
    // A save decides it there and then (a ball held is the keeper's, one pushed away is live at once).
    if (ev.some(e => e.kind === 'save')) assert.ok(pen.result === 'saved' && pen.end - pen.kickAt < 1.4, `decided at ${(pen.end - pen.kickAt).toFixed(2)} s`);
    if (ev.some(e => e.kind === 'goal')) goals++;
    if (ev.some(e => e.kind === 'save')) saves++;
  }
  assert.equal(done, 60);
  assert.ok(goals > 20 && saves > 3, `${goals} goals, ${saves} saves`);
});
