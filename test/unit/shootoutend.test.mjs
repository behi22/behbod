// A shootout's end in the 3D match: the winners run to their hero and celebrate round him, each his own way and in his
// own time; the losers stay in ones and twos, two of them walking off together; nobody walks into anybody, and nobody
// moves over the grass while making a move standing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, stepMatch, startShootout, minApart, DT } from '../../web/src/games/pure/football.js';

const seeded = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const GLAD = ['cheer', 'fist', 'wave', 'clap'], SORRY = ['kneel', 'hands', 'hips', 'dejected'];

test('three bot shootouts to the end: nobody turns on the spot while making a move standing (a reaction to a kick, a cheer, a kneel); he turns once it is over', () => {
  const STANDING = new Set([...GLAD, ...SORRY, 'clap', 'booked', 'protest']);
  for (let n = 0; n < 3; n++) {
    const m = newMatch(), rand = seeded(71 + n * 5), was = new Map();
    m.score = [1, 1];
    startShootout(m, rand);
    let turned = 0, moves = 0;
    for (let i = 0; i < 260 / DT && m.phase !== 'over'; i++) {
      stepMatch(m, rand);
      for (const p of m.players) {
        const w = was.get(p);
        if (p.act && STANDING.has(p.act.kind) && w?.act === p.act) { turned = Math.max(turned, Math.abs(p.face - w.face)); moves++; }
        was.set(p, { act: p.act, face: p.face });
      }
    }
    assert.ok(moves > 100, `${n}: moves made standing (${moves} steps)`);
    assert.equal(turned, 0, `${n}: turned ${turned.toFixed(3)} rad in a step mid-move`);
  }
});

test('five bot shootouts to the end: winners round their hero with their own moves and moments, losers in ones and twos, nobody inside anybody, nobody sliding', () => {
  for (let n = 0; n < 5; n++) {
    const m = newMatch(), rand = seeded(40 + n * 13);
    m.score = [1, 1];
    startShootout(m, rand);
    for (let i = 0; i < 300 / DT && m.so.state !== 'done'; i++) stepMatch(m, rand);
    assert.equal(m.so.state, 'done', `${n}: a winner`);
    const hero = m.so.hero, from = new Map(m.players.map(p => [p, { x: p.x, y: p.y }])), starts = [];
    let inside = 0, sliding = 0;
    while (m.phase !== 'over') {
      stepMatch(m, rand);
      for (const p of m.players) {
        // Moves started at the end (not a reaction to the last kick still going).
        if (p.act && p.act.t < 0.05 && [...GLAD, ...SORRY].includes(p.act.kind) && !starts.some(s => s.p === p && s.act === p.act)) starts.push({ p, act: p.act, kind: p.act.kind, at: m.clock, won: p.team === m.so.winner });
        if (p.act && [...GLAD, ...SORRY].includes(p.act.kind) && p.act.t > 0.2) sliding = Math.max(sliding, Math.hypot(p.vx, p.vy));
      }
      for (let i = 0; i < m.players.length; i++) for (let j = i + 1; j < m.players.length; j++) { const p = m.players[i], q = m.players[j]; inside = Math.max(inside, minApart(p, q) - Math.hypot(p.x - q.x, p.y - q.y)); }
    }
    const won = m.players.filter(p => p.team === m.so.winner), lost = m.players.filter(p => p.team !== m.so.winner);
    const wonMoves = starts.filter(s => s.won), lostMoves = starts.filter(s => !s.won);
    assert.ok(won.every(p => p === hero || Math.hypot(p.x - hero.x, p.y - hero.y) < 2.5), `${n}: winners round the hero`);
    assert.ok(new Set(wonMoves.map(s => s.kind)).size >= 3 && wonMoves.every(s => GLAD.includes(s.kind)), `${n}: ${wonMoves.map(s => s.kind)}`);
    const firsts = won.map(p => wonMoves.find(s => s.p === p)?.at).filter(t => t !== undefined).sort((a, b) => a - b);
    assert.ok(firsts.length === won.length && new Set(firsts.map(t => t.toFixed(3))).size === firsts.length, `${n}: each winner his own moment ${firsts}`);
    const firstKinds = won.map(p => wonMoves.find(s => s.p === p)?.kind);
    assert.ok(new Set(firstKinds).size >= 3, `${n}: not all the same move first ${firstKinds}`);
    assert.ok(new Set(lostMoves.map(s => s.kind)).size >= 3 && lostMoves.every(s => SORRY.includes(s.kind)), `${n}: ${lostMoves.map(s => s.kind)}`);
    const walked = lost.filter(p => Math.hypot(p.x - from.get(p).x, p.y - from.get(p).y) > 3);
    assert.ok(walked.length === 2 && Math.hypot(walked[0].x - walked[1].x, walked[0].y - walked[1].y) < 1.6, `${n}: two walking off together`);
    // Their spacing (60 cm of feet apart, more for the lean of a run) kept to within 4 cm as two sprint side by side to
    // the hero; the drawn bodies themselves are checked in test/match.js.
    assert.ok(inside < 0.04, `${n}: ${(inside * 100).toFixed(1)} cm inside another's spacing`);
    assert.ok(sliding < 0.05, `${n}: moving at ${sliding.toFixed(2)} m/s in a standing move`);
  }
});

test('six bot shootouts start to end: nobody standing is carried over the grass, whoever runs into him takes the push', () => {
  let carried = 0, first = '';
  for (let n = 0; n < 6; n++) {
    const m = newMatch(), rand = seeded(90 + n);
    startShootout(m, rand);
    const was = new Map(m.players.map(p => [p, { x: p.x, y: p.y }]));
    for (let i = 0; i < 400 / DT && m.phase !== 'over'; i++) {
      stepMatch(m, rand);
      for (const p of m.players) {
        const w = was.get(p), moved = Math.hypot(p.x - w.x, p.y - w.y) / DT;
        // Faster than a walk while his own pace says he stands.
        if (moved > 2 && Math.hypot(p.vx, p.vy) < 0.5) { carried++; first ||= `${n}: ${p.role} ${p.num} at ${moved.toFixed(1)} m/s in ${p.act?.kind || 'no move'} (${m.phase}, ${m.so.state})`; }
        w.x = p.x; w.y = p.y;
      }
    }
    assert.equal(m.phase, 'over', `${n}: to the end`);
  }
  assert.equal(carried, 0, `${carried} steps carried, the first ${first}`);
});

test('six bot shootouts start to end: nobody held up by another body runs on the spot, he steps round him', () => {
  let steps = 0, longest = 0, worst = '';
  for (let n = 0; n < 6; n++) {
    const m = newMatch(), rand = seeded(90 + n);
    startShootout(m, rand);
    const was = new Map(m.players.map(p => [p, { x: p.x, y: p.y, run: 0 }]));
    for (let i = 0; i < 400 / DT && m.phase !== 'over'; i++) {
      stepMatch(m, rand);
      for (const p of m.players) {
        const w = was.get(p), moved = Math.hypot(p.x - w.x, p.y - w.y) / DT, pace = Math.hypot(p.vx, p.vy);
        // His pace over 1.5 m/s while he goes under a third of it (a dive held at a post left out).
        if (pace > 1.5 && moved < pace / 3 && !p.down && p.act?.kind !== 'dive') {
          steps++;
          if (++w.run > longest) { longest = w.run; worst = `${n}: ${p.role} ${p.num} at ${m.clock.toFixed(1)} s (${m.phase}, ${m.so.state})`; }
        } else w.run = 0;
        w.x = p.x; w.y = p.y;
      }
    }
    assert.equal(m.phase, 'over', `${n}: to the end`);
  }
  assert.ok(longest * DT < 0.1 && steps < 30, `${steps} steps on the spot, the longest ${(longest * DT).toFixed(2)} s: ${worst}`);
});

test('a body standing in front of a loser down on his knees or bent double is kept clear of his drawn head', () => {
  // Drawn, how far out over his feet the head's middle goes at most (the tallest head), and the head's and a chest's
  // radius: kept at least that far from where the other stands.
  const DRAWN = { kneel: 0.53, dejected: 0.44 }, HEAD_R = 0.125, CHEST_R = 0.1;
  for (const [kind, out] of Object.entries(DRAWN)) {
    const p = { x: 0, y: 0, vx: 0, vy: 0, face: 0, role: 'fwd', act: { kind, t: 1, dur: 3 } };
    const q = { x: 1, y: 0, vx: 0, vy: 0, face: Math.PI, role: 'fwd', act: null };
    assert.ok(minApart(p, q) >= out + HEAD_R + CHEST_R, `${kind}: kept ${minApart(p, q).toFixed(3)} m apart, his head ${out} m out`);
  }
});
