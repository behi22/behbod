// A ball out of play and how it comes back (pure/ground.js, pure/football.js bringBall): the boards, the dugouts and the
// fans stop it, and it is brought to the restart's spot and never put there (through whole bot matches, and how long it
// takes, in restarttimes.test.mjs). And the two jumps found with it: a ball carried over the line is out, and a keeper's
// throw lifts the ball from his chest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { R, GOAL_W, POST, makeBall } from '../../web/src/games/pure/ball.js';
import { BOARD, STAND, HOLD, SHORT, THROW, stepDead, offGround, reachable, fromCrowd } from '../../web/src/games/pure/ground.js';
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

test('a fan throws a ball back to land on the pitch, never in the strip by the boards where the officials run', () => {
  for (const want of [{ x: 17.7, y: WIDE - 0.05 }, { x: -6, y: -(WIDE - 0.05) }, { x: HALF - 0.4, y: WIDE - 0.4 }, { x: -(HALF - 5.5), y: 2 }]) {
    const b = { ...makeBall(), x: want.x, y: want.y };
    fromCrowd(b, want, HALF, WIDE);
    let landed = null;
    for (let t = 0; t < 6 && !landed; t += DT) { stepDead(b, DT, HALF, WIDE, want); if (b.crowd?.thrown === false) continue; if (b.z <= R + 1e-3) landed = { x: b.x, y: b.y }; }
    assert.ok(landed && Math.abs(landed.x) <= HALF + 0.05 && Math.abs(landed.y) <= WIDE + 0.05, `for ${JSON.stringify(want)}: landed at ${landed?.x.toFixed(2)}, ${landed?.y.toFixed(2)}`);
  }
});

test('a fan far from where a ball is wanted throws it THROW meters out toward it, never the length of the ground', () => {
  // Behind one end, wanted at the other's penalty spot.
  const b = { ...makeBall(), x: -(HALF + BOARD.end + 1.2), y: 1 }, want = { x: HALF - 6, y: 0 };
  let from = null, landed = null;
  for (let t = 0; t < 8 && !landed; t += DT) {
    stepDead(b, DT, HALF, WIDE, want);
    if (b.crowd?.thrown && !from) from = { x: b.x, y: b.y };
    if (from && !b.crowd?.thrown && b.z <= R + 1e-3) landed = { x: b.x, y: b.y };
  }
  const far = landed && Math.hypot(landed.x - from.x, landed.y - from.y);
  assert.ok(landed && Math.abs(landed.x) <= HALF && far > THROW - 3 && far < THROW + 1, `thrown ${far?.toFixed(1)} m to ${landed?.x.toFixed(1)}, ${landed?.y.toFixed(1)}`);
});

test('a ball come to rest on top of the boards or a dugout\'s roof is taken by a fan, never left there', () => {
  for (const [tag, at] of [['side boards', { x: 5, y: WIDE + BOARD.side, z: BOARD.h + R }], ['end boards', { x: -(HALF + BOARD.end), y: 3, z: BOARD.h + R }], ['dugout', { x: -6.5, y: -(WIDE + 2.6), z: 1.96 + R }]]) {
    const b = { ...makeBall(), ...at };
    let caught = false;
    for (let t = 0; t < 2 && !caught; t += DT) { stepDead(b, DT, HALF, WIDE); caught = !!b.crowd; }
    assert.ok(caught, `${tag}: still at ${b.x.toFixed(2)}, ${b.y.toFixed(2)}, ${b.z.toFixed(2)}`);
  }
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

test('a ball caught far back in a stand is passed down quickly and thrown back sooner, one caught at the front held as long as ever', () => {
  // Over the end stand's 8th row and its front row, wanted at a goal kick's spot.
  const FRONT = HALF + BOARD.end + STAND.gap, want = { x: HALF - 6, y: 0 };
  for (const [row, most] of [[7, 1.6], [0, 1.1]]) {
    const b = { ...makeBall(), x: FRONT + (row + 0.5) * STAND.deep, y: 2, z: STAND.rise * (row + 1) + 1, vx: 0, vy: 0, vz: -1 };
    let caught = null, thrown = null;
    for (let t = 0; t < 6 && thrown === null; t += DT) {
      stepDead(b, DT, HALF, WIDE, want);
      if (b.crowd && caught === null) caught = t;
      if (b.crowd?.thrown) thrown = t;
    }
    assert.ok(caught !== null && thrown !== null && thrown - caught < most && (row || thrown - caught > 1), `row ${row + 1}: thrown ${thrown === null ? 'never' : (thrown - caught).toFixed(2) + ' s after the catch'}`);
  }
});

test('a fan\'s long throw back onto the pitch is a flat one, down within 2 s, not lobbed 9 m up for 2.5 s', () => {
  const FRONT = HALF + BOARD.end + STAND.gap;
  for (const want of [{ x: -(HALF - 6), y: 0 }, { x: -(HALF - 0.4), y: WIDE - 0.4 }]) {
    const b = { ...makeBall(), x: FRONT + 0.5 * STAND.deep, y: 2, z: STAND.rise + 1, vx: 0, vy: 0, vz: -1 };
    let thrown = null, down = null;
    for (let t = 0; t < 8 && down === null; t += DT) {
      stepDead(b, DT, HALF, WIDE, want);
      if (b.crowd?.thrown && thrown === null) thrown = t;
      else if (thrown !== null && b.z <= R + 1e-3) down = t;
    }
    assert.ok(down !== null && down - thrown <= 2, `to ${want.x}, ${want.y}: ${down === null ? 'never down' : 'down ' + (down - thrown).toFixed(2) + ' s after the throw'}`);
  }
});

test('a ball dropping onto the top of the boards and going on along it slowly is taken off them by a fan as it lands, not left to hop to a stop', () => {
  for (const [x, y, vx, vy] of [[5, WIDE + BOARD.side, 2.2, 0], [-6, -(WIDE + BOARD.side), -2, 0], [-(HALF + BOARD.end), 4, 0, 2.2]]) {
    const b = { ...makeBall(), x, y, z: BOARD.h + R + 0.5, vx, vy, vz: 1 };
    let t = 0;
    for (; t < 3 && !b.crowd; t += DT) stepDead(b, DT, HALF, WIDE);
    assert.ok(b.crowd && t < 0.6, `at ${x}, ${y}: taken ${b.crowd ? t.toFixed(2) + ' s on' : 'never'}`);
  }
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

test('a ball under the feet of whoever brings it back is eased out round him, never jumped clear (a goal kick\'s, and a kickoff\'s from the net by its post)', () => {
  // The keeper on a goal kick's ball (gone out off theirs), his back to it; theirs on a ball in the corner of his net
  // after a goal.
  const kick = newMatch(), k0 = kick.players.find(p => p.team === 0 && p.role === 'keeper');
  Object.assign(kick, { owner: null, last: kick.players.find(p => p.team === 1 && p.role !== 'keeper') });
  Object.assign(kick.ball, { x: -HALF + 0.2, y: 6, z: R, vx: -3, vy: 0, vz: 0 });
  const net = newMatch(), k1 = net.players.find(p => p.team === 1 && p.role === 'keeper');
  Object.assign(net, { phase: 'goal', wait: 1, kickoff: 1, owner: null });
  Object.assign(net.ball, { x: HALF + 0.3, y: 2.3, z: R, vx: 0, vy: 0, vz: 0, inNet: true });
  Object.assign(k1, { x: HALF + 0.28, y: 2.25, face: -Math.PI / 2, vx: 0, vy: 0 });
  for (const [tag, m, by] of [['goal kick', kick, k0], ['kickoff', net, k1]]) {
    const rand = seeded(3);
    let worst = 0, post = Infinity, brought = false;
    // Until it is taken (play again once brought).
    for (let t = 0; t < 8 && !(brought && m.phase === 'play'); t += DT) {
      if (m === kick && m.bring && !m.bring.under) { m.bring.under = true; Object.assign(m.ball, { vx: 0, vy: 0 }); Object.assign(by, { x: m.ball.x + 0.05, y: m.ball.y, face: 0, vx: 0, vy: 0 }); }
      const prev = { ...m.ball }, was = m.bring?.state;
      stepMatch(m, rand);
      const carried = [was, m.bring?.state].some(s => s === 'has' || s === 'round');
      if (m.bring?.by === by && m.bring.state !== 'loose') brought = true;
      // At his feet (passed on, it goes at a pass's pace).
      if (carried) worst = Math.max(worst, Math.hypot(m.ball.x - prev.x, m.ball.y - prev.y));
      for (const py of [-GOAL_W / 2, GOAL_W / 2]) post = Math.min(post, Math.hypot(Math.abs(m.ball.x) - HALF, m.ball.y - py));
    }
    assert.ok(brought && worst < 0.06, `${tag}: brought by him, the ball at his feet moving up to ${worst.toFixed(3)} m in a step`);
    assert.ok(post >= POST + R - 1e-6, `${tag}: ${post.toFixed(3)} m from a post's middle`);
  }
});

test('a ball come down at whoever brings it back is kept on the grass under his foot and passed from there, never snapped down to it', () => {
  const m = newMatch(), rand = seeded(5), p = m.players.find(q => q.team === 1 && q.role === 'back');
  Object.assign(m, { owner: null, last: p });
  Object.assign(m.ball, { x: 4, y: WIDE - 0.2, z: R, vx: 0, vy: 4, vz: 0 });
  for (let t = 0; t < 3 && !m.bring; t += DT) stepMatch(m, rand);
  // Out for our kick-in: come down hard (as a long throw lands) at one of theirs, who brings it.
  Object.assign(p, { x: 6, y: WIDE - 1.5, vx: 0, vy: 0, act: null, down: 0 });
  Object.assign(m.ball, { x: 6.3, y: WIDE - 1.5, z: 1.2, vx: 0, vy: 0, vz: -10, crowd: null });
  let struck = null, worst = 0;
  for (let t = 0; t < 6 && !struck; t += DT) {
    const b = { ...m.ball }, was = m.bring?.state;
    stepMatch(m, rand);
    if (m.bring?.by === p && ['stop', 'kick'].includes(was)) worst = Math.max(worst, Math.hypot(m.ball.x - b.x, m.ball.y - b.y, m.ball.z - b.z) - Math.hypot(b.vx, b.vy, b.vz) * DT);
    if (was === 'kick' && m.bring?.state === 'passed') struck = { by: m.bring.by, z: b.z };
  }
  assert.ok(struck?.by === p, 'passed on by him');
  assert.ok(struck.z < R + 0.02 && worst < 0.03, `struck ${(struck.z - R).toFixed(3)} m off the grass, moving up to ${worst.toFixed(3)} m more than its pace in a step`);
});

test('a ball come to rest beside a goal\'s side netting, behind the line, is fetched from there, never left for a fan to throw in another', () => {
  for (const side of [1, -1]) {
    const m = newMatch(), rand = seeded(9);
    Object.assign(m, { owner: null, last: m.players.find(q => q.team === 0 && q.role === 'back') });
    // Off one of ours, rolling slowly over our goal line just wide of the post: their corner, the ball stopping beside
    // the netting.
    Object.assign(m.ball, makeBall(), { x: -HALF + 0.3, y: side * (GOAL_W / 2 + 0.3), vx: -1.6 });
    let out = null, brought = null, fan = false;
    for (let t = 0; t < 20 && brought === null; t += DT) {
      stepMatch(m, rand);
      if (m.bring && !out) out = { x: m.ball.x, y: m.ball.y, at: m.clock };
      fan ||= !!m.ball.crowd;
      if (out && !m.bring && m.phase === 'set') brought = m.clock - out.at;
    }
    assert.ok(out && m.set.kind === 'corner' && m.set.team === 1, `${side}: a corner to them`);
    assert.ok(brought !== null && brought < 12 && !fan, `${side}: out at (${out.x.toFixed(2)}, ${out.y.toFixed(2)}), on the corner's spot ${brought?.toFixed(1)} s later, a fan's ball ${fan}`);
  }
});

test('a ball come to rest anywhere behind either goal line is fetched from there, from either side of the goal, never left for a fan to throw in another', () => {
  const bad = [];
  let n = 0, worst = 0;
  for (const end of [1, -1]) for (const dx of [0.3, 0.9, 1.5, 2]) for (const y of [-10, -7, -4, -2.8, 0, 2.8, 4, 7, 10]) {
    if (Math.abs(y) < GOAL_W / 2 + 0.2 && dx < 1.35) continue;
    for (const team of [0, 1]) for (const near of [false, true]) {
      const m = newMatch(), rand = seeded(5 + n++), s = Math.sign(y) || 1;
      // Everyone but the keepers in front of that goal on the far side of it from the ball (out from it, or close by its
      // front corner), so the way there is round it.
      m.players.filter(p => p.role !== 'keeper').forEach((p, i) => Object.assign(p, { x: end * (HALF - (near ? 0.6 + (i % 3) * 0.4 : 2.5 + (i % 3))), y: -s * ((near ? 3.2 : 2) + (i % 4) * 1.5), vx: 0, vy: 0, act: null, think: 0.5 }));
      Object.assign(m, { owner: null, last: m.players.find(q => q.team === team && q.role !== 'keeper') });
      Object.assign(m.ball, makeBall(), { x: end * (HALF + dx), y });
      let brought = null, fan = false;
      for (let t = 0; t < 20 && brought === null; t += DT) {
        stepMatch(m, rand);
        fan ||= !!m.ball.crowd;
        if (m.phase === 'set' && !m.bring) brought = m.clock;
      }
      worst = Math.max(worst, brought ?? 20);
      if (brought === null || brought > 12 || fan) bad.push(`(${(end * (HALF + dx)).toFixed(1)}, ${y}) off ${team}${near ? ' near' : ''}: ${brought?.toFixed(1) ?? 'never'} s${fan ? ', a fan\'s ball' : ''}`);
    }
  }
  assert.ok(n === 272 && !bad.length, `${n} spots, slowest ${worst.toFixed(1)} s; ${bad.join('; ')}`);
});

test('a ball in a net after a goal is brought out through its mouth, never through the side netting, as he turns with it', () => {
  const hw = GOAL_W / 2, bad = [];
  let n = 0;
  for (const end of [1, -1]) for (const dx of [0.3, 0.7, 1.06]) for (const ay of [2.1, 2.37]) for (const s of [1, -1]) for (const team of [0, 1]) {
    const m = newMatch(), rand = seeded(3 + n++);
    Object.assign(m, { phase: 'goal', wait: 1, kickoff: team, owner: null });
    Object.assign(m.ball, makeBall(), { x: end * (HALF + dx), y: s * ay, inNet: true });
    let out = 0, post = Infinity, ko = null;
    for (let t = 0; t < 20 && ko === null; t += DT) {
      const ev = stepMatch(m, rand), b = m.ball;
      if (Math.abs(b.x) > HALF) out = Math.max(out, Math.abs(b.y) - hw);
      for (const py of [hw, -hw]) post = Math.min(post, Math.hypot(Math.abs(b.x) - HALF, b.y - py));
      if (ev.some(e => e.kind === 'kickoff')) ko = t;
    }
    if (out > 0 || post < POST + R - 1e-6 || ko === null || ko > 15) bad.push(`(${(end * (HALF + dx)).toFixed(2)}, ${s * ay}) for ${team}: ${out > 0 ? out.toFixed(2) + ' m out past the netting, ' : ''}${post.toFixed(3)} m from a post, kicked off ${ko?.toFixed(1) ?? 'never'}`);
  }
  assert.ok(n === 48 && !bad.length, bad.join('; '));
});

test('a ball at rest beside a goal\'s side netting by the post is passed back out to a spot on the pitch past the post, never off it', () => {
  const hw = GOAL_W / 2, bad = [];
  let n = 0;
  for (const end of [1, -1]) for (const dx of [0.15, 0.35]) for (const ay of [2.62, 2.66, 2.7]) for (const s of [1, -1]) {
    const m = newMatch(), rand = seeded(9 + n++), y = s * ay;
    // A free kick out in the middle, the ball run on behind the goal line beside the netting; ours waiting in front of
    // that goal, one of theirs behind it.
    m.players.filter(p => p.role !== 'keeper').forEach((p, i) => Object.assign(p, { x: end * (HALF - 3 - (i % 3)), y: s * (4 + (i % 4)), vx: 0, vy: 0, act: null }));
    const by = m.players.find(p => p.team === 1 && p.role !== 'keeper');
    Object.assign(by, { x: end * (HALF + dx + 0.5), y: y + s * 0.25, vx: 0, vy: 0 });
    Object.assign(m, { phase: 'stop', wait: 1.6, next: { kind: 'freekick', team: 0, x: 0, y: 0 }, owner: null, last: by });
    Object.assign(m.ball, makeBall(), { x: end * (HALF + dx), y });
    let post = Infinity, set = null;
    for (let t = 0; t < 20 && set === null; t += DT) {
      stepMatch(m, rand);
      if (m.bring?.state === 'passed') for (const py of [hw, -hw]) post = Math.min(post, Math.hypot(Math.abs(m.ball.x) - HALF, m.ball.y - py));
      if (m.phase === 'set' && !m.bring) set = t;
    }
    if (post < POST + R + 0.01 || set === null || set > 10) bad.push(`(${(end * (HALF + dx)).toFixed(2)}, ${y}): passed ${post.toFixed(3)} m from a post's middle, on the spot ${set?.toFixed(1) ?? 'never'} s on`);
  }
  assert.ok(n === 24 && !bad.length, bad.join('; '));
});

test('a ball stopped out of the air by whoever brings it back comes down beside him, never through his head or chest, and he brings it on', () => {
  const bad = [];
  let n = 0, closest = Infinity;
  for (const near of [0.3, 1, 2.5]) for (const z of [1.2, 2, 3]) for (const v of [0, 1.5]) {
    const m = newMatch(), rand = seeded(11 + n++);
    // Play stopped for a foul by the middle; one of theirs stands `near` from where a ball dropping toward him comes down.
    m.players.filter(p => p.role !== 'keeper').forEach((p, i) => Object.assign(p, { x: -4 - (i % 5), y: (i % 5) - 2, vx: 0, vy: 0, act: null, stopX: undefined, stopY: undefined }));
    const by = m.players.find(p => p.team === 1 && p.role !== 'keeper');
    Object.assign(by, { x: 6, y: 4, face: Math.PI, vx: 0, vy: 0 });
    Object.assign(m, { phase: 'stop', wait: 1.6, next: { kind: 'freekick', team: 0, x: 0, y: 0 }, owner: null, last: by });
    Object.assign(m.ball, makeBall(), { x: 6 + near + v * Math.sqrt((2 * (z - R)) / 9.81), y: 4, z, vx: -v, vy: 0, vz: 0 });
    let inside = Infinity, prev = { ...m.ball }, jump = 0, stopped = null;
    for (let t = 0; t < 5 && stopped === null; t += DT) {
      stepMatch(m, rand);
      const b = m.ball;
      jump = Math.max(jump, Math.hypot(b.x - prev.x, b.y - prev.y, b.z - prev.z));
      if (b.z > 0.3 && b.z < 1.6) inside = Math.min(inside, Math.hypot(b.x - by.x, b.y - by.y));
      if (m.bring && m.bring.state !== 'loose') stopped = { who: m.bring.by, from: Math.hypot(b.x - 6 - near, b.y - 4) };
      prev = { ...b };
    }
    closest = Math.min(closest, inside);
    const tag = `${near} m from where it comes down, from ${z} m at ${v} m/s`;
    // Clear of his middle by the sim's chest column (0.17 m round) and the ball.
    if (inside < 0.17 + R) bad.push(`${tag}: ${inside.toFixed(3)} m from him`);
    if (!stopped || stopped.who !== by || stopped.from > 1 || jump > 0.25) bad.push(`${tag}: ${stopped ? `stopped by ${stopped.who.team}/${stopped.who.num} ${stopped.from.toFixed(2)} m from there` : 'never stopped'}, the ball's biggest step ${jump.toFixed(2)} m`);
  }
  assert.ok(n === 18 && !bad.length, `closest ${closest.toFixed(3)} m; ${bad.join('; ')}`);
});

test('a ball run on out past a touchline is passed back to its free kick clear of the officials, never off one', () => {
  const bad = [];
  let n = 0;
  for (const [fx, fy] of [[4, 10], [-6, -3], [12, 0]]) for (const bx of [-20.6, -17, -8, 3, 15]) for (const by of [-12.7, -13.3, 13.3]) {
    const m = newMatch(), rand = seeded(11 + n++);
    // Their foul on our 10 at the spot, the ball run on out past a touchline; the officials level with it.
    const fouled = m.players.find(p => p.team === 0 && p.num === 10);
    Object.assign(fouled, { x: fx, y: fy, vx: 0, vy: 0 });
    for (const o of m.officials) Object.assign(o, { x: bx, vx: 0, vy: 0 });
    for (const p of m.players) { p.stopX = p.x; p.stopY = p.y; }
    Object.assign(m, { phase: 'stop', wait: 1.6, owner: null, last: fouled, next: { kind: 'freekick', team: 0, x: fx, y: fy }, toShow: [] });
    Object.assign(m.ball, makeBall(), { x: bx, y: by });
    let near = Infinity, set = null;
    for (let t = 0; t < 25 && set === null; t += DT) {
      stepMatch(m, rand);
      if (m.bring?.state === 'passed') for (const o of m.officials) near = Math.min(near, Math.hypot(o.x - m.ball.x, o.y - m.ball.y));
      if (m.phase === 'set' && !m.bring) set = t;
    }
    if (near < 0.6 || set === null || set > 12) bad.push(`ball (${bx}, ${by}) to (${fx}, ${fy}): passed ${near.toFixed(2)} m from an official, on the spot ${set?.toFixed(1) ?? 'never'} s on`);
  }
  assert.ok(n === 45 && !bad.length, bad.join('; '));
});

test('a set piece\'s taker walks round the ball on its spot to get behind it, never over it', () => {
  let worst = Infinity, sets = 0;
  // Six games, and more (up to twelve) until it has seen more than 20 set pieces: a game has 1 to 9.
  for (let g = 0; g < 12 && (g < 6 || sets <= 20); g++) {
    const m = newMatch({ kickoff: g % 2 }), rand = seeded(71 + g);
    let cur = null;
    for (let t = 0; t < 150 && m.phase !== 'over'; t += DT) {
      stepMatch(m, rand);
      if (m.phase !== 'set' || m.pen || m.bring) continue;
      const k = m.set.taker, d = Math.hypot(k.x - m.ball.x, k.y - m.ball.y);
      if (cur !== m.set) { cur = m.set; cur.from = d; sets++; }
      // From wherever he stood more than a stride away once it is on its spot, until he strikes it.
      if (cur.from > 0.6 && !k.act) worst = Math.min(worst, d);
    }
  }
  assert.ok(sets > 20 && worst > 0.35, `${sets} set pieces, the closest a taker came to the ball's middle ${worst.toFixed(3)} m`);
});

test('the ball never jumps into a keeper\'s hands or out of them, nor down to a player\'s foot as he brings it out of the air', () => {
  const worst = { hands: 0, foot: 0 };
  let catches = 0, drops = 0;
  for (let g = 0; g < 20; g++) {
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
