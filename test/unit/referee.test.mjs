// The referee in the 3D match: fouls judged from the bodies and the ball, cards, advantage and sendings off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judgeTackle, judgeSlide, inArea, cardFor, book, LEGS, FOOT, POKE, SPOT } from '../../web/src/games/pure/rules.js';
import { newMatch, stepMatch, slideSpeed, ACTS, DT, HALF, WIDE } from '../../web/src/games/pure/football.js';
import { R } from '../../web/src/games/pure/ball.js';
import { BOARD } from '../../web/src/games/pure/ground.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const between = (rand, a, b) => a + (b - a) * rand();
const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
// A player on the ball somewhere, facing anywhere, the ball where he carries it (just ahead, a touch to one side).
function onTheBall(rand) {
  const face = between(rand, -Math.PI, Math.PI), o = { team: 0, x: between(rand, -15, 15), y: between(rand, -9, 9), face, vx: 0, vy: 0 };
  const [bx, by] = rot(between(rand, 0.48, 0.8), between(rand, -0.08, 0.08), face);
  return { o, ball: { x: o.x + bx, y: o.y + by, z: R } };
}
// A tackler at `angle` from where the player on the ball faces, `d` from him, facing `look` (radians off the ball).
function tackler(o, ball, angle, d, look = 0) {
  const [x, y] = rot(d, 0, o.face + angle);
  const t = { team: 1, x: o.x + x, y: o.y + y, vx: 0, vy: 0 };
  t.face = Math.atan2(ball.y - t.y, ball.x - t.x) + look;
  return t;
}

test('the area: 6 m out between the posts and 6 m round each post, the line part of it, nothing behind the goal line', () => {
  assert.ok(inArea(HALF - 6, 0, HALF) && inArea(HALF - 6, 2.5, HALF) && !inArea(HALF - 6.01, 0, HALF));
  const a = Math.PI / 5, x = HALF - 6 * Math.sin(a), y = 2.5 + 6 * Math.cos(a);
  assert.ok(inArea(x, y - 0.01, HALF) && !inArea(x, y + 0.02, HALF));
  assert.ok(!inArea(HALF + 0.1, 0, HALF) && inArea(-HALF + 3, -1, -HALF) && !inArea(HALF - 3, 0, -HALF));
});

test('a tackle from in front, the foot on the way to the ball, is never a foul (2,000 seeded tackles)', () => {
  const rand = seeded(11);
  let n = 0;
  while (n < 2000) {
    const { o, ball } = onTheBall(rand), t = tackler(o, ball, between(rand, -1.05, 1.05), between(rand, 1.05, 1.6), between(rand, -0.5, 0.5));
    if (Math.hypot(ball.x - t.x, ball.y - t.y) - FOOT - R > POKE) continue;
    n++;
    assert.equal(judgeTackle(t, [o, t], ball).call, 'clean', JSON.stringify({ o, t, ball }));
  }
});

test('a tackle from the side, reaching the ball before the legs, is never a foul (2,000 seeded tackles)', () => {
  const rand = seeded(12);
  for (let n = 0; n < 2000; n++) {
    const { o, ball } = onTheBall(rand), side = rand() < 0.5 ? 1 : -1;
    // Beside the ball, out to the side of it.
    const [sx, sy] = rot(0, side * between(rand, 0.6, 0.95), o.face), t = { team: 1, x: ball.x + sx, y: ball.y + sy, vx: 0, vy: 0 };
    t.face = Math.atan2(ball.y - t.y, ball.x - t.x) + between(rand, -0.4, 0.4);
    assert.equal(judgeTackle(t, [o, t], ball).call, 'clean');
  }
});

test('a tackle from behind, through the man, is always a foul on him (2,000 seeded tackles)', () => {
  const rand = seeded(13);
  for (let n = 0; n < 2000; n++) {
    const { o, ball } = onTheBall(rand), t = tackler(o, ball, Math.PI + between(rand, -0.4, 0.4), between(rand, 0.6, 0.95), between(rand, -0.3, 0.3));
    const j = judgeTackle(t, [o, t], ball);
    assert.equal(j.call, 'foul', JSON.stringify({ o, t, ball }));
    assert.equal(j.on, o);
  }
});

test('a tackle that reaches neither the ball nor anyone is a miss; a teammate in the way is never a foul', () => {
  const rand = seeded(14);
  for (let n = 0; n < 500; n++) {
    const { o, ball } = onTheBall(rand), t = tackler(o, ball, between(rand, -Math.PI, Math.PI), between(rand, 1.4, 3));
    if (Math.hypot(ball.x - t.x, ball.y - t.y) < POKE + FOOT + R + 0.05) { n--; continue; }
    assert.equal(judgeTackle(t, [o, t], ball).call, 'miss');
    const mate = { ...t, team: 0 };
    assert.notEqual(judgeTackle(mate, [o, mate], ball).call, 'foul');
  }
  // The ball in the air cannot be poked: the legs under it are still the man.
  const o = { team: 0, x: 0, y: 0, face: 0 }, t = { team: 1, x: -0.8, y: 0, face: 0 };
  assert.equal(judgeTackle(t, [o, t], { x: 0.5, y: 0, z: 1.2 }).call, 'foul');
});

// A slide played out from its start: the slider moves along the way he faces at the slide's pace, the other player and
// the ball carry on; the first call is the one that counts.
function slideOut(s, o, ball, ov = [0, 0]) {
  for (let t = 0, d = 0; t <= 0.7; t += DT) {
    d += slideSpeed(t) * DT;
    const q = { ...o, x: o.x + ov[0] * t, y: o.y + ov[1] * t }, b = { ...ball, x: ball.x + ov[0] * t, y: ball.y + ov[1] * t };
    const p = { ...s, x: s.x + Math.cos(s.face) * d, y: s.y + Math.sin(s.face) * d };
    const j = judgeSlide(p, [q, p], b);
    if (j) return j.call;
  }
  return null;
}

test('a slide that wins the ball off him stops his own kick: a pass he was winding up never goes', () => {
  const m = newMatch(), rand = seeded(3);
  for (const p of m.players) Object.assign(p, { x: p.team ? 15 : -15, y: (p.id % 5 - 2) * 4, vx: 0, vy: 0, think: 99 });
  const [p, mate, s] = [3, 4, 8].map(id => m.players.find(q => q.id === id));
  Object.assign(p, { x: 0, y: 0, face: 0, act: { kind: 'pass', t: 0.05, ...ACTS.pass, ax: 0, ay: 0 } });
  Object.assign(mate, { x: 8, y: 3 });
  Object.assign(s, { x: 1.3, y: 0, face: Math.PI, act: { kind: 'slide', t: 0.05, ...ACTS.slide } });
  Object.assign(m, { owner: p, last: p, phase: 'play' }); Object.assign(m.ball, { x: 0.5, y: 0, z: R, vx: 0, vy: 0, vz: 0 });
  const ev = [];
  for (let t = 0; t < 0.6; t += DT) ev.push(...stepMatch(m, rand));
  assert.ok(ev.some(e => e.kind === 'tackle' && e.by === s && e.won), 'the slide won it');
  assert.ok(!ev.some(e => e.kind === 'pass' && e.by === p), 'his pass went anyway');
});

test('a slide at the ball from in front or the side is clean; from behind it meets the legs first and is a foul (1,000 each)', () => {
  const rand = seeded(15);
  for (let n = 0; n < 1000; n++) {
    const { o, ball } = onTheBall(rand);
    const front = tackler(o, ball, between(rand, -0.9, 0.9), between(rand, 2.2, 3.4));
    assert.equal(slideOut(front, o, ball), 'clean', 'front');
    const side = rand() < 0.5 ? 1 : -1, [sx, sy] = rot(0, side * between(rand, 2, 3), o.face), sl = { team: 1, x: ball.x + sx, y: ball.y + sy };
    sl.face = Math.atan2(ball.y - sl.y, ball.x - sl.x);
    assert.equal(slideOut(sl, o, ball), 'clean', 'side');
    const behind = tackler(o, ball, Math.PI + between(rand, -0.35, 0.35), between(rand, 2, 3));
    assert.equal(slideOut(behind, o, ball), 'foul', 'behind');
  }
});

test('cards: a slide from behind at pace is a red, reckless ones a yellow, a clumsy one none; a second yellow is a red', () => {
  const on = { x: 0, y: 0, face: 0 }, behind = v => ({ x: -0.7, y: 0, vx: v, vy: 0 }), front = v => ({ x: 0.9, y: 0, vx: -v, vy: 0 });
  assert.equal(cardFor(behind(5.5), on, true), 'red');
  assert.equal(cardFor(behind(4.9), on, true), 'yellow');
  assert.equal(cardFor(behind(3), on, false), 'yellow');
  assert.equal(cardFor(behind(2), on, false), null);
  assert.equal(cardFor(front(4.2), on, true), 'yellow');
  assert.equal(cardFor(front(3.5), on, true), null);
  assert.equal(cardFor(front(5.2), on, false), 'yellow');
  assert.equal(cardFor(front(3), on, false), null);
  const booked = {};
  assert.deepEqual(book(booked, 7, 'yellow'), { card: 'yellow', second: false });
  assert.deepEqual(book(booked, 7, null), { card: null, second: false });
  assert.deepEqual(book(booked, 7, 'yellow'), { card: 'red', second: true });
  assert.deepEqual(book(booked, 8, 'red'), { card: 'red', second: false });
});

// A match with the keepers in goal and everyone else far away standing still (no new thinking for 10 s), and `set`
// placing who matters.
function scene(set) {
  const m = newMatch();
  m.players.forEach((p, i) => { if (p.role !== 'keeper') Object.assign(p, { x: -HALF + 4 + i, y: p.team ? -WIDE + 1 : -WIDE + 3 }); Object.assign(p, { vx: 0, vy: 0, act: null, think: 10 }); });
  Object.assign(m, { owner: null, last: null, pass: null, shot: null });
  set(m, m.players);
  for (const p of m.players) Object.assign(p, { tx: p.x, ty: p.y, want: 0 });
  return m;
}
// One seeded stream per match, carried on from one call to the next.
const rngs = new WeakMap(), rngOf = m => rngs.get(m) || rngs.set(m, seeded(5)).get(m);
const play = (m, secs, each) => { const ev = [], rand = rngOf(m); for (let t = 0; t < secs; t += DT) { const e = stepMatch(m, rand); ev.push(...e); each?.(m, e); } return ev; };
const tackleNow = (t, face) => Object.assign(t, { face, act: { kind: 'tackle', t: ACTS.tackle.at - DT / 2, ...ACTS.tackle } });

test('a foul from behind on the player on the ball: he goes down, the whistle, a free kick on the spot it happened, taken from there', () => {
  const m = scene((m, ps) => {
    const a = ps[3], t = ps[8];
    Object.assign(a, { x: 2, y: 4, face: 0 }); m.owner = a; m.last = a; Object.assign(m.ball, { x: 2.5, y: 4.05 });
    Object.assign(t, { x: 1.2, y: 4 }); tackleNow(t, 0);
  });
  let spot = null, wall = null, from = null, was = null;
  const a = m.players[3], ev = play(m, 6, (m, e) => {
    if (e.some(x => x.kind === 'freekick')) spot = { x: m.set.x, y: m.set.y };
    if (!wall && spot && e.some(x => x.kind === 'pass' || x.kind === 'shot')) { wall = m.players.filter(p => p.team === 1).map(p => +Math.hypot(p.x - spot.x, p.y - spot.y).toFixed(2)); from = was; }
    was = { x: m.ball.x, y: m.ball.y };
  });
  const f = ev.find(e => e.kind === 'foul');
  assert.ok(f && f.on === a && f.by === m.players[8] && !f.penalty && !f.advantage);
  assert.ok(ev.some(e => e.kind === 'whistle' && e.for === 'freekick'));
  const fk = ev.find(e => e.kind === 'freekick');
  assert.ok(fk && fk.team === 0);
  assert.ok(spot && Math.abs(spot.x - f.x) < 1e-9 && Math.abs(spot.y - f.y) < 1e-9, 'its spot');
  assert.ok(from && Math.hypot(from.x - spot.x, from.y - spot.y) < 1e-9, `kicked ${Math.hypot(from.x - spot.x, from.y - spot.y).toFixed(3)} m from its spot`);
  assert.ok(wall && wall.every(d => d > 4.7), `theirs 5 m back when it is taken: ${wall}`);
});

test('a foul in the area is a penalty from the spot, taken with the others outside the area and the keeper on his line', () => {
  const m = scene((m, ps) => {
    const a = ps[3], t = ps[8];
    Object.assign(a, { x: HALF - 4, y: 1, face: 0 }); m.owner = a; m.last = a; Object.assign(m.ball, { x: HALF - 3.5, y: 1 });
    Object.assign(t, { x: HALF - 4.8, y: 1 }); tackleNow(t, 0);
  });
  let atKick = null;
  const ev = play(m, 9, (m, e) => { if (!atKick && e.some(x => x.kind === 'shot')) atKick = m.players.map(p => ({ team: p.team, role: p.role, x: p.x, y: p.y, taker: p === m.last })); });
  assert.ok(ev.find(e => e.kind === 'foul')?.penalty);
  const pen = ev.find(e => e.kind === 'penalty');
  assert.ok(pen && pen.team === 0);
  assert.ok(atKick, 'the penalty was taken');
  for (const p of atKick) {
    if (p.taker) continue;
    if (p.role === 'keeper') { if (p.team === 1) assert.ok(Math.abs(p.x - (HALF - 0.35)) < 0.3 && Math.abs(p.y) < 0.3, 'keeper on his line'); continue; }
    assert.ok(!inArea(p.x, p.y, HALF), `${p.team} outside the area`);
  }
  assert.ok(ev.some(e => e.kind === 'shot'), `shot from the spot ${HALF - SPOT}`);
});

test("advantage: a late foul after a pass lets play go on; the free kick is given if they lose it within 2 s, not after", () => {
  const set = (m, ps) => {
    const a = ps[3], b = ps[4], t = ps[8];
    Object.assign(a, { x: 2, y: 4, face: 0 }); Object.assign(b, { x: 9, y: 4 });
    Object.assign(m.ball, { x: 3.2, y: 4, vx: 9, vy: 0 }); m.last = a; m.pass = { from: a, to: b, x: 9, y: 4 };
    Object.assign(t, { x: 1.2, y: 4 }); tackleNow(t, 0);
  };
  // Kept: B takes it and runs on, no whistle.
  let m = scene(set), ev = play(m, 2.4);
  assert.ok(ev.find(e => e.kind === 'foul')?.advantage);
  assert.ok(!ev.some(e => e.kind === 'whistle'), 'no whistle while they keep it');
  assert.equal(m.adv, null, 'over after 2 s');
  // Lost: one of theirs wins it inside the 2 s: back for the free kick where A was fouled.
  m = scene(set);
  let given = null, spot = null;
  ev = play(m, 4, (m, e) => {
    if (!given && m.adv && m.clock > 0.6) { m.owner = m.players[9]; m.last = m.players[9]; given = m.clock; }
    if (e.some(x => x.kind === 'freekick')) spot = { x: m.set.x, y: m.set.y };
  });
  const f = ev.find(e => e.kind === 'foul'), fk = ev.find(e => e.kind === 'freekick');
  assert.ok(given && ev.some(e => e.kind === 'whistle') && fk && fk.team === 0);
  assert.ok(spot && Math.hypot(spot.x - f.x, spot.y - f.y) < 1e-9);
});

test('a red card: once the referee has shown it, the player walks off to the far touchline and stays there; his side plays on with four', () => {
  const m = scene((m, ps) => {
    const a = ps[3], s = ps[7];
    Object.assign(a, { x: 2, y: 4, face: 0 }); m.owner = a; m.last = a; Object.assign(m.ball, { x: 2.5, y: 4 });
    Object.assign(s, { x: -0.2, y: 4, face: 0, act: { kind: 'slide', t: 0.05, ...ACTS.slide } });
  });
  const s = m.squad[7], partner = m.squad.find(p => p.team === 1 && p.role === s.role && p !== s);
  const ev = play(m, 16);
  const f = ev.find(e => e.kind === 'foul');
  assert.equal(f.card, 'red');
  assert.ok(ev.some(e => e.kind === 'off' && e.who === s));
  assert.ok(s.off && !m.players.includes(s) && m.squad.includes(s) && m.squad.length === 10 && m.players.length === 9);
  assert.ok(Math.abs(s.y - (WIDE + 1.45)) < 0.05, 'by the far touchline');
  assert.equal(partner.hy, 0, 'his partner moves to the middle');
  // The rest of a match four against five: nobody inside anybody (off the pitch only to bring a ball back, inside the
  // boards), and the sent-off player never joins in.
  const rand = seeded(9);
  for (let t = 0; t < 120; t += DT) {
    for (const e of stepMatch(m, rand)) assert.ok(!(e.by === s || e.on === s), 'he takes no part');
    const ey = m.phase === 'set' ? WIDE + BOARD.side - 0.3 : WIDE + 1;
    for (const p of m.players) assert.ok(Math.abs(p.y) <= ey + 1e-9 && Math.hypot(p.x - s.x, p.y - s.y) >= 0.6 - 1e-9, 'nobody inside him');
  }
  assert.ok(Math.abs(s.y - (WIDE + 1.45)) < 0.05);
});

test('with the 22 sent off a forward kicks off; three reds on one side and the match is abandoned', () => {
  const m = newMatch();
  // One of ours slides from behind into one of theirs on the ball: a red.
  const redFor = num => {
    const p = m.squad.find(q => q.num === num && q.team === 0), t = m.players.find(q => q.team === 1 && q.role !== 'keeper');
    Object.assign(t, { x: 6, y: 4, face: Math.PI, vx: 0, vy: 0, act: null });
    Object.assign(m, { phase: 'play', owner: t, last: t, pass: null, adv: null });
    Object.assign(m.ball, { x: 5.5, y: 4, z: R, vx: 0, vy: 0 });
    Object.assign(p, { x: 7.8, y: 4, face: Math.PI, act: { kind: 'slide', t: 0.05, ...ACTS.slide } });
    return play(m, 3);
  };
  assert.ok(redFor(22).some(e => e.kind === 'off' && e.who.num === 22));
  // The kickoff once the referee has shown the 22 his card.
  Object.assign(m, { phase: 'goal', wait: DT / 2, kickoff: 0 });
  let ko = false;
  for (let t = 0, rand = rngOf(m); t < 12 && !ko; t += DT) ko = stepMatch(m, rand).some(e => e.kind === 'kickoff');
  assert.ok(ko && !m.toShow.length);
  assert.ok(m.owner.team === 0 && m.owner.role === 'fwd' && m.owner.num !== 22);
  redFor(10);
  assert.notEqual(m.phase, 'over');
  assert.ok(redFor(4).some(e => e.kind === 'abandoned' && e.team === 0) && m.phase === 'over');
  const clock = m.clock;
  stepMatch(m, seeded(1));
  assert.equal(m.clock, clock, 'nothing moves after');
});

test('forty bot matches: keepers never tackle or foul, every foul is on an opponent the foot could reach, and its kick is on its spot', () => {
  let fouls = 0;
  for (let i = 0; i < 40; i++) {
    const m = newMatch({ level: [0.72, 1, 1.32][i % 3] }), rand = seeded(500 + i * 31);
    let last = null;
    for (let t = 0; t < 180 && m.phase !== 'over'; t += DT) for (const e of stepMatch(m, rand)) {
      if (e.kind === 'tackle' || e.kind === 'foul') assert.notEqual(e.by.role, 'keeper');
      if (e.kind === 'foul') {
        fouls++;
        assert.notEqual(e.by.team, e.on.team);
        assert.ok(Math.hypot(e.by.x - e.on.x, e.by.y - e.on.y) <= Math.max(POKE, 0.85 + 0.16) + LEGS + FOOT + 0.05);
        last = e;
      }
      if ((e.kind === 'freekick' || e.kind === 'penalty') && last) {
        assert.equal(e.kind === 'penalty', last.penalty);
        if (e.kind === 'freekick') assert.ok(Math.abs(m.set.x - Math.max(-HALF + 0.5, Math.min(HALF - 0.5, last.x))) < 1e-9);
        else assert.ok(Math.abs(Math.abs(m.set.x) - (HALF - SPOT)) < 1e-9 && m.set.y === 0);
        last = null;
      }
    }
  }
  assert.ok(fouls > 10 && fouls < 100, `${fouls} fouls in 40 matches`);
});

test('the red that abandons a match ends it in that step: a ball crossing the line meanwhile is no goal', () => {
  const m = newMatch(), [, b1, b2, a] = m.squad, v = m.squad[8];
  // Two of ours already off; our 22, booked once, tackles one of theirs from behind: the second yellow, a third red.
  for (const p of [b1, b2]) Object.assign(p, { off: true, walk: true, offX: p.x, offY: WIDE + 1.45 });
  m.players = m.players.filter(p => !p.off);
  m.booked[a.id] = true;
  for (const p of m.players) Object.assign(p, { vx: 0, vy: 0, act: null, think: 10 });
  Object.assign(m.squad[5], { y: 6 });
  Object.assign(v, { x: 0.6, y: 0, face: 0 });
  Object.assign(a, { x: 0, y: 0, vx: 3, tx: 0, ty: 0, want: 0 });
  tackleNow(a, 0);
  Object.assign(m, { phase: 'play', owner: null, last: a, pass: null, shot: null });
  Object.assign(m.ball, { x: HALF + R - 0.02, y: 0, z: R, vx: 8, vy: 0, vz: 0 });
  const ev = stepMatch(m, seeded(3));
  assert.ok(ev.some(e => e.kind === 'abandoned' && e.team === 0), JSON.stringify(ev.map(e => e.kind)));
  assert.equal(m.phase, 'over');
  assert.deepEqual(m.score, [0, 0]);
});

test('a player walking off is out of the play, but a ball in his way comes off him', () => {
  let s = null, u = null;
  const m = scene((m, ps) => {
    s = ps[7];
    Object.assign(s, { x: 0, y: 4, off: true, walk: true, offX: 3.6, offY: WIDE + 1.45 });
    m.players = ps.filter(p => p !== s);
    const d = Math.hypot(s.offX - s.x, s.offY - s.y);
    u = { x: (s.offX - s.x) / d, y: (s.offY - s.y) / d };
    // Rolled at him head on along his way.
    Object.assign(m.ball, { x: s.x + u.x * 2.5, y: s.y + u.y * 2.5, z: R, vx: -u.x * 9, vy: -u.y * 9, vz: 0 });
  });
  let closest = Infinity;
  play(m, 0.6, m => { closest = Math.min(closest, Math.hypot(m.ball.x - s.x, m.ball.y - s.y)); });
  assert.ok(closest > 0.17 + R - 0.05, `the ball ${closest.toFixed(3)} m from him at the closest`);
  assert.ok(m.ball.vx * u.x + m.ball.vy * u.y > 0, 'and back the way it came');
});
