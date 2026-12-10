// A ball out of play and how it comes back (pure/ground.js, pure/football.js bringBall): the boards, the dugouts and the
// fans stop it; with a way picked ('fetch', 'pass') it is brought to the restart's spot and never put there, by the
// right player, in a time like a real one; with none it is put there at once, as before. And the two jumps found with
// it: a ball carried over the line is out, and a keeper's throw lifts the ball from his chest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { R, makeBall } from '../../web/src/games/pure/ball.js';
import { BOARD, STAND, HOLD, SHORT, stepDead, offGround, reachable, inGround, fromCrowd } from '../../web/src/games/pure/ground.js';
import { newMatch, stepMatch, DT, HALF, WIDE } from '../../web/src/games/pure/football.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const FACE_X = HALF + BOARD.end - BOARD.t / 2, FACE_Y = WIDE + BOARD.side - BOARD.t / 2;

test('a ball out of play comes off the boards, low or on their top edge, never through them, with less pace', () => {
  for (const [vx, vy] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0.6, 0.8], [-0.8, -0.6]]) for (const z of [R, 0.5, BOARD.h - 0.05, BOARD.h + 0.05]) for (const v of [4, 12, 25]) {
    const b = { ...makeBall(), x: vx * (HALF - 2), y: vy * (WIDE - 2) + (vy ? 0 : 5), z, vx: vx * v, vy: vy * v, vz: 0 }, tag = `${vx},${vy} at ${z} m, ${v} m/s`;
    let worst = 0, into = 0, back = 0;
    for (let t = 0; t < 2; t += DT) {
      stepDead(b, DT, HALF, WIDE);
      if (b.z < BOARD.h) worst = Math.max(worst, Math.abs(b.x) - (FACE_X - R), Math.abs(b.y) - (FACE_Y - R));
      const out = b.vx * vx + b.vy * vy;
      if (out > 0 && !back) into = out;
      if (out < 0) back = Math.max(back, -out);
    }
    if (z < BOARD.h) assert.ok(worst < 0.01, `${tag}: through the boards by ${worst.toFixed(3)} m`);
    if (z < BOARD.h - 0.1 && !(vx && vy)) assert.ok(back > 0.35 * into && back < 0.55 * into, `${tag}: into them at ${into.toFixed(1)} m/s, back off at ${back.toFixed(1)}`);
  }
  // Rolled along the near boards into a dugout's glass side, it comes off it.
  const d = { ...makeBall(), x: 1, y: -(FACE_Y - R), vx: 5 };
  for (let t = 0; t < 1.5; t += DT) { stepDead(d, DT, HALF, WIDE); assert.ok(d.x < 3.5 - 0.04 - R + 0.01 || Math.abs(d.y) < WIDE + 2.6 - 0.95 - R, 'into the dugout'); }
  assert.equal(offGround({ ...makeBall() }, HALF, WIDE), false, 'nothing on the pitch');
});

test('a ball over the boards is caught by a fan, held up over his row, and thrown back over the boards to land by where it is wanted', () => {
  // Over the far touchline, an end and the near side's terrace, low and high.
  const shots = [[{ x: 3, y: WIDE + 0.2, z: 1.2 }, [0, 9, 3]], [{ x: -8, y: WIDE + 0.2, z: 2 }, [1, 12, 5]], [{ x: HALF + 0.2, y: 4, z: 2.1 }, [14, 2, 2]], [{ x: 0, y: -WIDE - 0.2, z: 1.3 }, [0, -10, 3]]];
  for (const [at, [vx, vy, vz]] of shots) {
    const b = { ...makeBall(), ...at, vx, vy, vz }, want = { x: Math.sign(at.x) * Math.min(Math.abs(at.x), HALF - 1), y: Math.sign(at.y) * Math.min(Math.abs(at.y), WIDE - 0.5) }, tag = JSON.stringify(at);
    let t = 0, caught = null, through = false, overAt = null;
    for (; t < 3 && !b.crowd; t += DT) {
      const was = { ...b };
      stepDead(b, DT, HALF, WIDE, want);
      if (reachable(was, HALF, WIDE) && !reachable(b, HALF, WIDE)) through = through || b.z < BOARD.h + R;
    }
    assert.ok(b.crowd && !through, `${tag}: over the boards and caught`);
    caught = b.crowd;
    // Held up for HOLD seconds over the stand at a standing fan's reach, then thrown back.
    for (; t < 10 && !caught.thrown; t += DT) {
      stepDead(b, DT, HALF, WIDE, want);
      if (!caught.thrown) assert.ok(caught.t <= caught.lift + HOLD + DT, `${tag}: held too long`);
    }
    assert.ok(caught.thrown && Math.abs(b.z - caught.at.z) < 0.1, `${tag}: thrown from where he held it`);
    assert.ok(caught.at.z > STAND.rise + 1.7 && Math.max(Math.abs(caught.at.x) - HALF - BOARD.end, Math.abs(caught.at.y) - WIDE - BOARD.side) < STAND.gap + STAND.deep, `${tag}: held up in the front row at ${caught.at.z.toFixed(2)} m`);
    let landed = null;
    for (; t < 14 && !landed; t += DT) {
      const was = { ...b };
      stepDead(b, DT, HALF, WIDE, want);
      if (!reachable(was, HALF, WIDE) && reachable(b, HALF, WIDE)) overAt = b.z;
      if (overAt !== null && b.z <= R + 1e-3) landed = { x: b.x, y: b.y };
    }
    assert.ok(overAt > BOARD.h + R, `${tag}: back over the boards at ${overAt?.toFixed(2)} m`);
    const off = landed && Math.hypot(landed.x - want.x, landed.y - want.y);
    assert.ok(off > SHORT - 0.6 && off < SHORT + 0.6 && b.crowd === null, `${tag}: landed ${off?.toFixed(2)} m short of where it was wanted`);
  }
  // Come to rest behind the boards out of a player's reach, it is picked up too; a ball lost out of the ground is
  // thrown back by a fan nearest where it is wanted.
  const rest = { ...makeBall(), x: 6, y: WIDE + BOARD.side + 1.2 };
  for (let t = 0; t < 0.1; t += DT) stepDead(rest, DT, HALF, WIDE);
  assert.ok(rest.crowd && rest.crowd.at.y > WIDE + BOARD.side + STAND.gap, 'picked up from behind the boards');
  const lost = { ...makeBall(), x: -40, y: -30 };
  fromCrowd(lost, { x: -9, y: -WIDE }, HALF, WIDE);
  assert.ok(lost.crowd && Math.abs(lost.x + 9) < 1e-9 && lost.y < -(WIDE + BOARD.side + STAND.gap) && lost.z > 2, JSON.stringify(lost));
});

// Bot matches with a way of bringing the ball back: every restart from the ball going out (or the whistle) to its kick.
function restarts(way, games, secs = 150) {
  const out = [];
  for (let g = 0; g < games; g++) {
    const m = newMatch({ kickoff: g % 2, restart: way }), rand = seeded(31 + g);
    let cur = null, prev = { ...m.ball }, set = null;
    for (let t = 0; t < secs && m.phase !== 'over'; t += DT) {
      const ev = stepMatch(m, rand), b = m.ball;
      const e = ev.find(e => ['kickin', 'goalkick', 'corner'].includes(e.kind) || e.kind === 'whistle');
      if (m.phase === 'set') set = m.set;
      if (cur) {
        // A ball lost out of the ground (a fan nearest the spot has another): counted apart.
        const step = Math.hypot(b.x - prev.x, b.y - prev.y, b.z - prev.z);
        if (step > 0.25 && !inGround(prev, HALF, WIDE)) cur.lost++; else cur.worst = Math.max(cur.worst, step);
        if (m.phase === 'play' && set && m.owner) {
          Object.assign(cur, { secs: m.clock - cur.at, off: Math.hypot(b.x - set.x, b.y - set.y), taker: m.owner, set });
          out.push(cur); cur = null; set = null;
        }
      }
      if (e && !cur) cur = { kind: e.kind === 'whistle' ? e.for : e.kind, at: m.clock, worst: 0, lost: 0, placed: m.phase === 'set' && Math.hypot(b.x - m.set.x, b.y - m.set.y) < 1e-9 };
      prev = { ...b };
    }
  }
  return out;
}
const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];

for (const way of ['fetch', 'pass']) {
  test(`'${way}': each restart is brought to its spot, never put there (the ball moves no further in a step than a kick takes it), taken by the right player, in a real restart's time`, () => {
    const rs = restarts(way, 10), lost = rs.reduce((a, r) => a + r.lost, 0);
    assert.ok(rs.length > 30 && !rs.some(r => r.placed), `${rs.length} restarts`);
    for (const r of rs) {
      const tag = `${r.kind} ${r.secs.toFixed(1)} s`;
      assert.ok(r.worst <= 0.25, `${tag}: the ball moved ${r.worst.toFixed(2)} m in a step`);
      assert.ok(r.off < 0.005, `${tag}: kicked ${r.off.toFixed(3)} m from its spot`);
      assert.ok(r.taker === r.set.taker && r.taker.team === r.set.team && (r.kind === 'goalkick') === (r.taker.role === 'keeper'), `${tag}: by ${r.taker.team}/${r.taker.role}, not ${r.set.team}'s taker`);
    }
    // The odd ball lost out of the ground is rare.
    assert.ok(lost <= 1, `${lost} lost in ${rs.length}`);
    const by = k => rs.filter(r => r.kind === k).map(r => r.secs);
    for (const [k, med, most] of [['kickin', 3.5, 9], ['corner', 5.5, 11], ['goalkick', 7, 10], ['freekick', 6, 14]]) {
      const s = by(k);
      if (!s.length) continue;
      assert.ok((s.length < 5 || median(s) < med) && Math.max(...s) < most, `${k}: median ${median(s).toFixed(1)} s, longest ${Math.max(...s).toFixed(1)} s over ${s.length}`);
    }
  });
}

test('with no way picked the ball is put on its spot at once, as before', () => {
  const rs = restarts(null, 2), out = rs.filter(r => ['kickin', 'goalkick', 'corner'].includes(r.kind));
  assert.ok(out.length > 8 && rs.every(r => r.off < 1e-9) && out.every(r => r.placed), 'put in place');
});

test('a ball carried over the touchline is out at once (a kick-in to the other side), never played on from past the line', () => {
  for (const side of [1, -1]) {
    const m = newMatch(), rand = seeded(3), p = m.players.find(q => q.team === 0 && q.num === 22);
    for (const q of m.players) if (q !== p) Object.assign(q, { x: -HALF + 3 + (q.id % 5), y: (q.id % 5) - 2, vx: 0, vy: 0, think: 99, tx: -HALF + 3 + (q.id % 5), ty: (q.id % 5) - 2 });
    Object.assign(p, { x: 0, y: side * (WIDE - 1.2), face: side * 1.2, vx: 1, vy: side * 3, think: 99, tx: 3, ty: side * (WIDE + 3), want: 5, act: null });
    Object.assign(m.ball, makeBall(), { x: 0.2, y: side * (WIDE - 0.8) });
    Object.assign(m, { owner: p, last: p, hands: false });
    let past = 0, kick = null;
    for (let t = 0; t < 3 && !kick; t += DT) {
      const ev = stepMatch(m, rand);
      kick = ev.find(e => e.kind === 'kickin');
      if (!kick) past = Math.max(past, Math.abs(m.ball.y) - WIDE);
    }
    assert.ok(kick && kick.team === 1, `side ${side}: a kick-in to them`);
    assert.ok(past < R + 0.07, `side ${side}: played on ${past.toFixed(2)} m past the line`);
  }
});

test("a keeper's throw takes the ball up from his chest over his head, never a jump", () => {
  const m = newMatch(), rand = seeded(4), k = m.players.find(q => q.team === 0 && q.role === 'keeper');
  for (const q of m.players) if (q !== k) Object.assign(q, { x: 10 + q.id * 0.5, think: 99 });
  Object.assign(k, { x: -18, y: 0, face: 0, vx: 0, vy: 0, act: null });
  Object.assign(m, { owner: k, last: k, hands: true, phase: 'play' });
  let worst = 0, z = null, thrown = false;
  for (let i = 0; i < 120 && !thrown; i++) {
    const ev = stepMatch(m, rand, { player: k, mx: 0, my: 0, pass: i === 2, cross: false, shoot: false, save: false });
    if (z !== null && m.hands) worst = Math.max(worst, Math.abs(m.ball.z - z));
    thrown = ev.some(e => e.kind === 'throw') || !m.hands;
    z = m.ball.z;
  }
  assert.ok(thrown, 'thrown');
  assert.ok(worst < 0.04, `the ball rose ${worst.toFixed(3)} m in a step`);
});

test('a set piece\'s taker walks round the ball on its spot to get behind it, never over it', () => {
  let worst = Infinity, sets = 0;
  for (let g = 0; g < 6; g++) {
    const m = newMatch({ kickoff: g % 2 }), rand = seeded(71 + g);
    let cur = null;
    for (let t = 0; t < 150 && m.phase !== 'over'; t += DT) {
      stepMatch(m, rand);
      if (m.phase !== 'set' || m.pen) continue;
      const k = m.set.taker, d = Math.hypot(k.x - m.ball.x, k.y - m.ball.y);
      if (cur !== m.set) { cur = m.set; cur.from = d; sets++; }
      // From wherever he stood more than a stride away, until he strikes it.
      if (cur.from > 0.6 && !k.act) worst = Math.min(worst, d);
    }
  }
  assert.ok(sets > 20 && worst > 0.35, `${sets} set pieces, the closest a taker came to the ball's middle ${worst.toFixed(3)} m`);
});

test('the ball never jumps into a keeper\'s hands or out of them, nor down to a player\'s foot as he brings it out of the air', () => {
  const worst = { hands: 0, foot: 0 };
  let catches = 0, drops = 0;
  for (let g = 0; g < 10; g++) {
    const m = newMatch({ kickoff: g % 2 }), rand = seeded(91 + g);
    let prev = { ...m.ball }, held = false, owner = null;
    for (let t = 0; t < 150 && m.phase !== 'over'; t += DT) {
      const ev = stepMatch(m, rand), b = m.ball, step = Math.hypot(b.x - prev.x, b.y - prev.y, b.z - prev.z), v = Math.max(Math.hypot(prev.vx, prev.vy, prev.vz), Math.hypot(b.vx, b.vy, b.vz));
      if (m.phase === 'play' && !ev.some(e => ['goal', 'kickin', 'goalkick', 'corner', 'whistle', 'kickoff'].includes(e.kind))) {
        if (m.hands || held) { worst.hands = Math.max(worst.hands, step - v * DT); if (m.hands && !held) catches++; }
        else if (m.owner && m.owner === owner && prev.z > R + 0.05) { worst.foot = Math.max(worst.foot, Math.abs(b.z - prev.z) - Math.max(Math.abs(prev.vz), Math.abs(b.vz)) * DT); drops++; }
      }
      prev = { ...b }; held = m.hands; owner = m.owner;
    }
  }
  assert.ok(catches > 5 && worst.hands < 0.15, `${catches} catches, the ball moved up to ${worst.hands.toFixed(3)} m more than its pace in a step`);
  assert.ok(drops > 5 && worst.foot < 0.02, `${drops} steps brought down, the ball fell up to ${worst.foot.toFixed(3)} m more than its fall in a step`);
});
