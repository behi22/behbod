// The shootout on a draw: at one end, the home end, as real shootouts are; five each in turn, then sudden death. Every
// keeper rule takes the goal he guards, so our keeper in the far goal faces out from it and dives as its own would.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, stepMatch, startShootout, diveBody, keeperFaces, ACTS, DT, HALF, WIDE } from '../../web/src/games/pure/football.js';
import { newShootout, recordKick, nextTurn, outcome, tally, seeded as mixed } from '../../web/src/games/pure/striker.js';
import { GOAL_W, POST, launch } from '../../web/src/games/pure/ball.js';
import { SPOT } from '../../web/src/games/pure/rules.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);

test('the turns: the side that won the toss first in every round, five each, then sudden death a pair at a time', () => {
  let st = newShootout();
  const order = [];
  for (const r of ['goal', 'goal', 'goal', 'miss', 'goal', 'goal', 'miss', 'goal', 'goal', 'goal', 'goal', 'goal', 'miss']) { const by = nextTurn(st, 'them'); order.push(by[0]); st = recordKick(st, by, r); }
  assert.deepEqual(order, ['t', 'y', 't', 'y', 't', 'y', 't', 'y', 't', 'y', 't', 'y', 't']);
  // After 12 kicks 5-5... and then theirs missed in the 7th round: not over until ours.
  assert.equal(outcome(st), null);
  st = recordKick(st, 'you', 'goal');
  assert.equal(outcome(st), 'win');
  assert.equal(nextTurn(st, 'them'), null);
  // Over early: 3-0 after three each with two left each.
  let early = newShootout();
  for (const [by, r] of [['you', 'goal'], ['them', 'miss'], ['you', 'goal'], ['them', 'miss'], ['you', 'goal'], ['them', 'miss']]) early = recordKick(early, by, r);
  assert.equal(outcome(early), 'win');
});

test('the toss: a fair coin each shootout (400 seeded), its draw saying who kicks first', () => {
  let them = 0;
  for (let s = 1; s <= 400; s++) { const m = newMatch(); m.score = [1, 1]; startShootout(m, mixed(s)); if (m.so.first === 'them') them++; }
  assert.ok(them > 160 && them < 240, `${them} of 400 to the bots`);
  for (const [r, first] of [[0.49, 'you'], [0.5, 'them']]) { const m = newMatch(); startShootout(m, () => r); assert.equal(m.so.first, first, `drew ${r}`); }
});

test('the result with either side first: over as soon as one cannot catch up, at five each, or a pair at a time in sudden death', () => {
  for (const first of ['you', 'them']) {
    const other = first === 'you' ? 'them' : 'you', wins = by => (by === 'you' ? 'win' : 'lose');
    const kicks = results => { let st = newShootout(); for (const r of results) { const by = nextTurn(st, first); assert.ok(by, `${first}: a kick after ${st.kicks.length}`); st = recordKick(st, by, r); } return st; };
    // Three up with two left each: over after the sixth kick (the side that went first ahead, or the other), not the fifth.
    assert.equal(outcome(kicks(['goal', 'miss', 'goal', 'miss', 'goal'])), null, first);
    assert.equal(outcome(kicks(['goal', 'miss', 'goal', 'miss', 'goal', 'miss'])), wins(first), first);
    assert.equal(outcome(kicks(['miss', 'goal', 'miss', 'goal', 'miss', 'goal'])), wins(other), first);
    assert.equal(nextTurn(kicks(['goal', 'miss', 'goal', 'miss', 'goal', 'miss']), first), null, first);
    // Level after five each: not over until a pair differs.
    const ten = Array(10).fill('goal');
    assert.equal(outcome(kicks(ten)), null, first);
    assert.equal(outcome(kicks([...ten, 'goal'])), null, first);
    assert.equal(outcome(kicks([...ten, 'goal', 'miss'])), wins(first), first);
    assert.equal(outcome(kicks([...ten, 'miss', 'goal'])), wins(other), first);
    assert.equal(outcome(kicks([...ten, 'miss', 'miss', 'goal', 'miss'])), wins(first), first);
    // Decided at five each by the last kick of the side going second.
    assert.equal(outcome(kicks([...Array(9).fill('goal'), 'miss'])), wins(first), first);
  }
});

test('either side kicking first, played out by the bots: turns alternate from that side to the end, every kick recorded as it went, and the right winner (4 seeds each)', () => {
  const ends = { you: new Set(), them: new Set() };
  for (const first of ['you', 'them']) for (const seed of [1, 2, 3, 4]) {
    const m = newMatch(), rand = seeded(seed), want = first === 'you' ? 0 : 1;
    for (let i = 0; i < 10 / DT; i++) stepMatch(m, rand);
    m.score = [1, 1];
    startShootout(m, () => (first === 'you' ? 0.1 : 0.9));
    const kicks = [];
    // Bot shootouts can run long: sudden death goes on while neither keeper saves.
    for (let t = 0; t < 900 && m.phase !== 'over'; t += DT) for (const e of stepMatch(m, rand)) if (e.kind === 'kick') kicks.push(e);
    const tag = `${first} first, seed ${seed}`, st = m.so.st, t = tally(st), n = st.kicks.length;
    assert.equal(m.phase, 'over', tag);
    assert.ok(kicks.every((e, i) => e.team === (i % 2 ? 1 - want : want) && e.by.team === e.team), `${tag}: ${kicks.map(e => e.team).join('')}`);
    assert.deepEqual(st.kicks.map(k => k.by), kicks.map(e => (e.team ? 'them' : 'you')), tag);
    assert.deepEqual(st.kicks.map(k => k.result), kicks.map(e => (e.result === 'goal' ? 'goal' : 'miss')), tag);
    assert.equal(m.so.winner, outcome(st) === 'win' ? 0 : 1, tag);
    assert.ok(m.so.winner === 0 ? t.you > t.them : t.them > t.you, tag);
    assert.ok(n <= 10 || n % 2 === 0, `${tag}: sudden death ends on a pair (${n})`);
    ends[first].add(n < 10 ? 'early' : n === 10 ? 'five' : 'sudden');
  }
  assert.ok(ends.you.size >= 2 && ends.them.size >= 2, JSON.stringify({ you: [...ends.you], them: [...ends.them] }));
});

// A match level at full time, then its shootout played by the bots (or `you`'s control for each step).
function shootout(seed, each = () => null) {
  const m = newMatch(), rand = seeded(seed);
  for (let i = 0; i < 10 / DT; i++) stepMatch(m, rand);
  m.score = [1, 1];
  startShootout(m, rand);
  const ev = [];
  for (let t = 0; t < 240 && m.phase !== 'over'; t += DT) ev.push(...stepMatch(m, rand, each(m)));
  return { m, ev };
}

test('five bot shootouts: at the home end, turns kept, the other side\'s keeper in that goal, the rest in the centre circle, the score untouched, a winner', () => {
  let divesAfter = 0;
  for (const seed of [1, 2, 3, 4, 5]) {
    const m = newMatch(), rand = seeded(seed);
    for (let i = 0; i < 10 / DT; i++) stepMatch(m, rand);
    m.score = [2, 2];
    startShootout(m, rand);
    let kicks = 0, wrong = [], last = null;
    const kept = new Set();
    // Long enough for a long sudden death.
    for (let t = 0; t < 400 && m.phase !== 'over'; t += DT) {
      const pen0 = m.pen, still = !pen0?.keeper.act, acts = m.players.map(p => p.act && { kind: p.act.kind, t: p.act.t, dur: p.act.dur });
      for (const e of stepMatch(m, rand)) {
        if (e.kind === 'kick') { kicks++; assert.notEqual(e.team, last, 'turns kept'); last = e.team; }
      }
      // Every keeper able to save as the ball goes (none still cooling from a kick or a parry), and the bot keeper's
      // guess played out after the kick as before it.
      if (pen0?.kickAt != null && !kept.has(pen0)) { kept.add(pen0); if (pen0.keeper.cool) wrong.push('keeper cooling'); }
      if (pen0?.kickAt != null && still && pen0.keeper.act?.kind === 'dive') divesAfter++;
      // A keeper celebrates once he is up from his dive, never in the middle of it; and between kicks the ball lies on
      // the grass or in the net (or is held, or on its way back), never hanging where the kick left it.
      m.players.forEach((p, i) => { const a = acts[i]; if (a?.kind === 'dive' && a.t + 2 * DT < a.dur && p.act?.kind === 'cheer') wrong.push('cheer cut a dive'); });
      if (m.so.state === 'after' && m.so.wait < DT && m.ball.z > 0.11 + 0.03 && !m.owner && !m.ball.crowd && Math.hypot(m.ball.vx, m.ball.vy, m.ball.vz) < 0.05) wrong.push(`ball at ${m.ball.z.toFixed(2)} m between kicks`);
      const pen = m.pen;
      if (!pen || m.phase !== 'set' || !pen.go) continue;
      // As each kick is taken: the ball on the home end's spot, the keeper on that line, the other keeper by the area,
      // everyone else in the circle.
      if (Math.abs(m.ball.x - (HALF - SPOT)) > 1e-9) wrong.push('ball');
      if (pen.keeper.team === pen.team || Math.abs(pen.keeper.x - (HALF - 0.35)) > 0.1 || keeperFaces(pen.keeper) !== -1) wrong.push('keeper');
      for (const p of m.players) if (p !== pen.taker && p !== pen.keeper) {
        if (p.role === 'keeper' ? Math.hypot(p.x - (HALF - 0.2), p.y - (GOAL_W / 2 + 6 + (p.team ? 1.3 : 0))) > 0.6 : Math.hypot(p.x, p.y) > 4.5) wrong.push(`${p.id} at ${p.x.toFixed(1)},${p.y.toFixed(1)}`);
      }
    }
    assert.equal(m.phase, 'over', `seed ${seed} ended`);
    assert.deepEqual([...new Set(wrong)], [], `seed ${seed}`);
    assert.deepEqual(m.score, [2, 2], 'the score stays the match\'s');
    const t = tally(m.so.st);
    assert.equal(t.youTaken + t.themTaken, kicks);
    assert.ok(m.so.winner === 0 ? t.you > t.them : t.them > t.you);
    assert.ok(m.players.every(p => p.guard === undefined), 'keepers back to their own goals');
  }
  assert.ok(divesAfter > 10, `${divesAfter} dives after the kick`);
});

test('the ball is brought to the spot for every kick, never put there: from wherever it was at full time, out of the net, back from the crowd, by the kick\'s taker or the keeper facing it (six bot shootouts)', () => {
  const gaps = [];
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const m = newMatch(), rand = seeded(seed), by = new Set();
    for (let i = 0; i < 10 / DT; i++) stepMatch(m, rand);
    m.score = [1, 1];
    startShootout(m, rand);
    let worst = 0, at = null;
    for (let t = 0; t < 400 && m.phase !== 'over'; t += DT) {
      const b = { ...m.ball }, ev = stepMatch(m, rand), br = m.bring;
      // No further in a step than its pace takes it (bar the kick).
      if (!ev.some(e => e.kind === 'shot')) worst = Math.max(worst, Math.hypot(m.ball.x - b.x, m.ball.y - b.y, m.ball.z - b.z) - Math.hypot(b.vx, b.vy, b.vz) * DT);
      for (const e of ev) { if (e.kind === 'shot' && at !== null) gaps.push(m.clock - at); if (e.kind === 'kick') at = m.clock; }
      if (br?.by) by.add(br.by === br.taker ? 'taker' : br.by.role === 'keeper' && br.by.team !== br.team ? 'keeper' : `${br.by.role} ${br.by.num}`);
    }
    assert.equal(m.phase, 'over', `seed ${seed}`);
    assert.ok(worst < 0.15, `seed ${seed}: the ball moved ${worst.toFixed(3)} m more than its pace in a step`);
    assert.ok([...by].every(b => b === 'taker' || b === 'keeper'), `seed ${seed}: brought by ${[...by]}`);
  }
  // A kick every ten seconds or so.
  gaps.sort((a, b) => a - b);
  assert.ok(gaps[gaps.length >> 1] < 11 && gaps.at(-1) < 15, `between kicks: median ${gaps[gaps.length >> 1].toFixed(2)} s, longest ${gaps.at(-1).toFixed(2)} s`);
});

test('a kick the keeper holds stays in his hands until he is up and throws it out (never put down at his feet), and it is brought to the spot for the next', () => {
  const m = newMatch(), rand = seeded(7);
  m.score = [1, 1];
  startShootout(m, rand);
  for (let t = 0; t < 60 && m.phase !== 'pen'; t += DT) stepMatch(m, rand);
  // Struck: sent soft at the keeper, standing.
  const k = m.pen.keeper, spot = { x: HALF - SPOT, y: 0 };
  Object.assign(k, { act: null, vx: 0, vy: 0 }); m.pen.plan = null;
  Object.assign(m.ball, { wx: 0, wy: 0, wz: 0 }, launch(m.ball, k.x, k.y, 1, Math.hypot(k.x - m.ball.x, k.y - m.ball.y) / 9, HALF));
  let held = null, threw = false, worst = 0, set = null;
  for (let t = 0; t < 16 && !set; t += DT) {
    const b = { ...m.ball }, ev = stepMatch(m, rand);
    if (!ev.some(e => e.kind === 'shot')) worst = Math.max(worst, Math.hypot(m.ball.x - b.x, m.ball.y - b.y, m.ball.z - b.z) - Math.hypot(b.vx, b.vy, b.vz) * DT);
    if (ev.some(e => e.kind === 'kick')) held = { at: m.clock, owner: m.owner, hands: m.hands, steps: 0, low: Infinity };
    if (held && m.owner === k) { held.steps++; held.low = Math.min(held.low, m.ball.z); threw ||= k.act?.kind === 'throw'; }
    if (held && m.phase === 'set' && !m.bring && Math.hypot(m.ball.x - spot.x, m.ball.y - spot.y) < 1e-9) set = m.clock - held.at;
  }
  assert.ok(held && held.owner === k && held.hands, 'held by the keeper');
  assert.ok(held.steps > 0.6 / DT && held.low > 0.9 && threw, `in his hands ${(held.steps * DT).toFixed(2)} s, as low as ${held.low.toFixed(2)} m, then thrown`);
  assert.ok(worst < 0.15, `the ball moved ${worst.toFixed(3)} m more than its pace in a step`);
  assert.ok(set !== null && set < 10, `on the spot for the next kick ${set?.toFixed(2)} s after the save`);
});

test('keeping theirs in the shootout: into the middle of the goal from by the area, and a dive after the kick as in a match', () => {
  const at = new Map(), dives = new Set();
  let prev = null, cut = 0;
  const { m } = shootout(7, m => {
    // Our keeper up from his dive before he celebrates a save, never snapped out of it.
    const a = m.squad[0].act;
    if (prev?.kind === 'dive' && prev.t + 2 * DT < prev.dur && a?.kind === 'cheer') cut++;
    prev = a && { kind: a.kind, t: a.t, dur: a.dur };
    const pen = m.pen;
    if (!pen) return null;
    if (pen.team === 0) return { player: pen.taker, mx: 0, my: 0, shoot: true };
    const k = pen.keeper;
    if (pen.kickAt != null && !at.has(pen)) at.set(pen, +k.y.toFixed(2));
    if (k.act?.kind === 'dive') dives.add(pen);
    return { player: k, mx: 0, my: 0, save: pen.kickAt != null && !k.act };
  });
  assert.ok(at.size >= 3, `${at.size} kept`);
  assert.ok([...at.values()].every(y => Math.abs(y) < 0.3), `in the middle at the kick: ${[...at.values()]}`);
  assert.ok([...at.keys()].every(p => dives.has(p)), `dived after the kick in ${dives.size} of ${at.size}`);
  const kept = m.so.st.kicks.filter(k => k.by === 'them' && k.result === 'miss').length;
  assert.ok(kept > 0 && cut === 0, `${kept} kept, ${cut} cheers cutting a dive`);
});

test('a keeper in the far goal faces out of it and dives exactly as its own keeper does, mirrored; in normal play nothing changes', () => {
  const m = newMatch(), ours = m.players.find(p => p.team === 0 && p.role === 'keeper'), theirs = m.players.find(p => p.team === 1 && p.role === 'keeper');
  const round = pieces => JSON.stringify(pieces.map(([a, b, r]) => [a.x, a.y, a.z, b.x, b.y, b.z, r].map(v => +v.toFixed(9))));
  for (const lift of [0, 0.5, 1]) for (const side of [-1, 1]) for (let t = 0; t <= 1.5; t += 0.05) {
    const act = { kind: 'dive', t, ...ACTS.dive, side, lift, v: 4 };
    // Ours guarding the +x goal against theirs in it: the same body.
    const a = diveBody({ ...ours, guard: HALF, x: HALF - 0.35, y: 0.4, act }), b = diveBody({ ...theirs, x: HALF - 0.35, y: 0.4, act });
    assert.equal(round(a), round(b));
    // Ours in his own goal is theirs mirrored end to end (across the goal kept, along the pitch flipped).
    const c = diveBody({ ...ours, x: -HALF + 0.35, y: 0.4, act }).map(([p, q, r]) => [{ ...p, x: -p.x }, { ...q, x: -q.x }, r]);
    assert.equal(round(c), round(b));
  }
  assert.equal(keeperFaces(ours), 1); assert.equal(keeperFaces(theirs), -1); assert.equal(keeperFaces({ ...ours, guard: HALF }), -1);
});

test('no diving keeper goes into a post: his own goal at either end, or the far goal in a shootout', () => {
  const upright = (a, b, gx, py) => { let d = 9; for (let i = 0; i <= 200; i++) { const u = i / 200, x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u, z = a.z + (b.z - a.z) * u; d = Math.min(d, Math.hypot(x - gx, y - py, Math.max(0, z - 2))); } return d; };
  let worst = 9;
  for (const [team, guard] of [[1, undefined], [0, undefined], [0, HALF]]) for (const y0 of [-2.1, -1, 0, 1, 2.1]) for (const side of [-1, 1]) for (const lift of [0, 0.5, 1]) for (const v of [2.5, 4.5, 6.2]) {
    const m = newMatch(), k = m.players.find(p => p.team === team && p.role === 'keeper'), gx = guard ?? (team ? HALF : -HALF);
    m.players.forEach(p => { if (p !== k) Object.assign(p, { x: -gx * 0.5 + p.id * 0.3, y: -WIDE + 1, think: 99 }); });
    Object.assign(k, { guard, x: gx - Math.sign(gx) * 0.35, y: y0, vx: 0, vy: 0, act: { kind: 'dive', t: 0, ...ACTS.dive, side, lift, v }, think: 99 });
    Object.assign(m, { owner: m.players.find(p => p.role !== 'keeper'), hands: false });
    for (let t = 0; t < 1.5 && k.act; t += DT) {
      stepMatch(m, () => 0.5);
      if (k.act) for (const [a, b, r] of diveBody(k)) for (const py of [-GOAL_W / 2, GOAL_W / 2]) worst = Math.min(worst, upright(a, b, gx, py) - r - POST);
    }
  }
  assert.ok(worst >= -0.002, `${(worst * 100).toFixed(1)} cm into a post`);
});

test('in the shootout I take ours and keep theirs at the same end: on its line, and held toward the play a high dive my way', () => {
  const dives = new Map(), off = [];
  const { m, ev } = shootout(7, m => {
    const pen = m.pen;
    if (!pen) return null;
    if (pen.team === 0) return { player: pen.taker, mx: 0, my: 0, shoot: true };
    const k = pen.keeper;
    if (k.act?.kind === 'dive' && !dives.has(pen)) dives.set(pen, { team: k.team, side: k.act.side, lift: k.act.lift });
    if (m.phase === 'set' && pen.go && !k.act && Math.abs(k.x - (HALF - 0.35)) > 0.1) off.push(+k.x.toFixed(2));
    // Facing out of the +x goal, toward the play is -x: held with +y, Space as the taker sets off.
    return { player: k, mx: -1, my: 1, save: pen.go && !k.act };
  });
  assert.equal(m.phase, 'over');
  assert.ok(ev.filter(e => e.kind === 'kick' && e.team === 0).every(e => e.by.team === 0), 'ours taken by ours');
  assert.deepEqual(off, [], 'on the line of the shootout goal');
  assert.ok(dives.size > 0 && [...dives.values()].every(d => d.team === 0 && d.side === 1 && d.lift === 1), JSON.stringify([...dives.values()]));
});
