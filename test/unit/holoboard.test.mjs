import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../../web/src/games/pure/chess.js';
import { GAMES, SLOTS, KINDS, TIMES, BOARD, BESIDE, MUZZLE, homeOf, moveOf, turnOf, makeHoloGame } from '../../web/src/pure/holoboard.js';

// In the usual notation, to hold the move lists to the real games.
const SAN = {
  opera: '1.e4 e5 2.Nf3 d6 3.d4 Bg4 4.dxe5 Bxf3 5.Qxf3 dxe5 6.Bc4 Nf6 7.Qb3 Qe7 8.Nc3 c6 9.Bg5 b5 10.Nxb5 cxb5 11.Bxb5+ Nbd7 12.O-O-O Rd8 13.Rxd7 Rxd7 14.Rd1 Qe6 15.Bxd7+ Nxd7 16.Qb8+ Nxb8 17.Rd8#',
  immortal: '1.e4 e5 2.f4 exf4 3.Bc4 Qh4+ 4.Kf1 b5 5.Bxb5 Nf6 6.Nf3 Qh6 7.d3 Nh5 8.Nh4 Qg5 9.Nf5 c6 10.g4 Nf6 11.Rg1 cxb5 12.h4 Qg6 13.h5 Qg5 14.Qf3 Ng8 15.Bxf4 Qf6 16.Nc3 Bc5 17.Nd5 Qxb2 18.Bd6 Bxg1 19.e5 Qxa1+ 20.Ke2 Na6 21.Nxg7+ Kd8 22.Qf6+ Nxf6 23.Be7#',
  kinghunt: '1.d4 e6 2.Nf3 f5 3.Nc3 Nf6 4.Bg5 Be7 5.Bxf6 Bxf6 6.e4 fxe4 7.Nxe4 b6 8.Ne5 O-O 9.Bd3 Bb7 10.Qh5 Qe7 11.Qxh7+ Kxh7 12.Nxf6+ Kh6 13.Neg4+ Kg5 14.h4+ Kf4 15.g3+ Kf3 16.Be2+ Kg2 17.Rh2+ Kg1 18.Kd2#',
  legal: '1.e4 e5 2.Nf3 d6 3.Bc4 Bg4 4.Nc3 g6 5.Nxe5 Bxd1 6.Bxf7+ Ke7 7.Nd5#',
  evergreen: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.b4 Bxb4 5.c3 Ba5 6.d4 exd4 7.O-O d3 8.Qb3 Qf6 9.e5 Qg6 10.Re1 Nge7 11.Ba3 b5 12.Qxb5 Rb8 13.Qa4 Bb6 14.Nbd2 Bb7 15.Ne4 Qf5 16.Bxd3 Qh5 17.Nf6+ gxf6 18.exf6 Rg8 19.Rad1 Qxf3 20.Rxe7+ Nxe7 21.Qxd7+ Kxd7 22.Bf5+ Ke8 23.Bd7+ Kf8 24.Bxe7#',
  reti: '1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nf6 5.Qd3 e5 6.dxe5 Qa5+ 7.Bd2 Qxe5 8.O-O-O Nxe4 9.Qd8+ Kxd8 10.Bg5+ Kc7 11.Bd8#',
  century: '1.Nf3 Nf6 2.c4 g6 3.Nc3 Bg7 4.d4 O-O 5.Bf4 d5 6.Qb3 dxc4 7.Qxc4 c6 8.e4 Nbd7 9.Rd1 Nb6 10.Qc5 Bg4 11.Bg5 Na4 12.Qa3 Nxc3 13.bxc3 Nxe4 14.Bxe7 Qb6 15.Bc4 Nxc3 16.Bc5 Rfe8+ 17.Kf1 Be6 18.Bxb6 Bxc4+ 19.Kg1 Ne2+ 20.Kf1 Nxd4+ 21.Kg1 Ne2+ 22.Kf1 Nc3+ 23.Kg1 axb6 24.Qb4 Ra4 25.Qxb6 Nxd1 26.h3 Rxa2 27.Kh2 Nxf2 28.Re1 Rxe1 29.Qd8+ Bf8 30.Nxe1 Bd5 31.Nf3 Ne4 32.Qb8 b5 33.h4 h5 34.Ne5 Kg7 35.Kg1 Bc5+ 36.Kf1 Ng3+ 37.Ke1 Bb4+ 38.Kd1 Bb3+ 39.Kc1 Ne2+ 40.Kb1 Nc3+ 41.Kc1 Rc2#',
};
const WINNER = { century: -1 };
const run = (g, done, dt = 1 / 60, most = 200000) => { for (let i = 0; i < most && !done(); i++) g.tick(dt); assert.ok(done(), 'got there'); };
const shown = g => Array.from({ length: SLOTS }, (_, s) => g.slots[s * 4 + 3]);
const square = (g, s) => Math.round(g.slots[s * 4 + 2]) * 8 + Math.round(g.slots[s * 4]);
const place = (g, s) => [g.slots[s * 4], g.slots[s * 4 + 2]];
const near = (a, b) => Math.abs(a[0] - b[0]) < 1e-5 && Math.abs(a[1] - b[1]) < 1e-5;
// Standing still on one of the 64 squares (a mated king flickers, so shown at all).
const onSquare = (g, s) => { const [f, r] = place(g, s); return g.slots[s * 4 + 3] > 0 && !g.slots[s * 4 + 1] && f === Math.round(f) && r === Math.round(r) && f >= 0 && f <= 7 && r >= 0 && r <= 7; };

test('every game is the real game, every move legal, and it ends in mate with the right winner and no promotion', () => {
  assert.equal(GAMES.length, 7);
  for (const g of GAMES) {
    let s = C.newGame();
    const keys = [C.positionKey(s)], sans = SAN[g.id].split(' ').map(t => t.replace(/^\d+\./, ''));
    const plies = g.uci.split(' ');
    assert.equal(plies.length, sans.length, g.id);
    plies.forEach((u, i) => {
      assert.equal(u.length, 4, `${g.id} ${u} promotes nothing`);
      const at = new Int8Array(64).fill(0);
      const mv = moveOf(s, at, u);
      assert.ok(mv, `${g.id} move ${i + 1} (${u}) is legal`);
      assert.equal(C.toSAN(s, mv.m), sans[i], `${g.id} move ${i + 1}`);
      s = C.makeMove(s, mv.m); keys.push(C.positionKey(s));
    });
    const st = C.status(s, keys);
    assert.deepEqual([st.result, st.winner], ['checkmate', WINNER[g.id] || 1], g.id);
  }
});

test('the slots start on the set\'s squares: white a1 to h1 then its pawns, black a8 to h8 then its pawns', () => {
  const start = C.newGame().b, seen = new Set();
  for (let s = 0; s < SLOTS; s++) { seen.add(homeOf(s)); assert.equal(KINDS[s], start[homeOf(s)], `slot ${s}`); }
  assert.equal(seen.size, 32);
  assert.deepEqual([homeOf(0), homeOf(15), homeOf(16), homeOf(24), homeOf(31)], [0, 15, 56, 48, 55]);
  const g = makeHoloGame();
  for (let s = 0; s < SLOTS; s++) assert.deepEqual([square(g, s), g.slots[s * 4 + 1], g.slots[s * 4 + 3]], [homeOf(s), 0, 1]);
});

test('after every move of every game the pieces in the room stand where the game has them, each as its own kind', () => {
  for (let first = 0; first < GAMES.length; first++) {
    const g = makeHoloGame({ first }), n = GAMES[first].uci.split(' ').length;
    let s = C.newGame();
    for (let ply = 1; ply <= n; ply++) {
      run(g, () => g.ply === ply);
      const u = GAMES[first].uci.split(' ')[ply - 1];
      s = C.makeMove(s, C.legalMoves(s).find(m => C.sqName(m.from) + C.sqName(m.to) === u));
      assert.equal(g.fen.split(' ')[0], C.toFEN(s).split(' ')[0]);
      const where = new Map();
      for (let k = 0; k < SLOTS; k++) if (onSquare(g, k)) where.set(square(g, k), k);
      for (let sq = 0; sq < 64; sq++) {
        if (s.b[sq]) assert.equal(KINDS[where.get(sq)], s.b[sq], `${GAMES[first].id} after ${ply}: ${C.sqName(sq)}`);
        else assert.ok(!where.has(sq), `${GAMES[first].id} after ${ply}: ${C.sqName(sq)} is empty`);
      }
    }
    assert.equal(g.phase, 'mate');
  }
});

test('a glide lifts a little and a knight hops high, both land flat on their square', () => {
  const g = makeHoloGame();
  let lift = 0;
  run(g, () => { if (g.phase === 'move') lift = Math.max(lift, g.slots[12 * 4 + 1]); return g.ply === 1; });
  assert.ok(lift > 0.1 && lift < 0.2, `the e-pawn floats ${lift}`);
  assert.deepEqual([square(g, 12), g.slots[12 * 4 + 1]], [C.sqFrom('e4'), 0]);
  let hop = 0;
  run(g, () => { if (g.phase === 'move') hop = Math.max(hop, g.slots[6 * 4 + 1]); return g.ply === 3; });
  assert.ok(hop > 0.8, `the knight hops ${hop}`);
  assert.deepEqual([square(g, 6), g.slots[6 * 4 + 1]], [C.sqFrom('f3'), 0]);
});

test('a taken piece lifts over the others from when the one taking it is halfway, and glides to stand beside the board', () => {
  // Opera Game 4.dxe5: slot 11 takes slot 28.
  const g = makeHoloGame();
  run(g, () => g.ply === 6 && g.phase === 'move');
  assert.deepEqual(place(g, 28), [4, 4]);
  run(g, () => !near(place(g, 28), [4, 4]) || g.slots[28 * 4 + 1] > 0);
  assert.ok(g.slots[11 * 4] - 3 >= 0.5 && g.phase === 'move', `starts going with the d-pawn at file ${g.slots[11 * 4]}`);
  let lift = 0;
  run(g, () => { lift = Math.max(lift, g.slots[28 * 4 + 1]); return near(place(g, 28), BESIDE[0][0]) && !g.slots[28 * 4 + 1]; });
  assert.ok(lift > 1.2, `over the others at ${lift} squares`);
  assert.deepEqual([g.ply, g.phase, g.slots[28 * 4 + 3]], [7, 'think', 1], 'there by the time the next move is thought of, and whole');
});

test('castling moves the rook with the king', () => {
  // Opera Game 12.O-O-O: the king is slot 4, the rook slot 0.
  const g = makeHoloGame();
  run(g, () => g.ply === 22 && g.phase === 'move');
  let both = 0;
  run(g, () => { if (g.slots[4 * 4] % 1 && g.slots[0 * 4] % 1) both++; return g.ply === 23; });
  assert.ok(both > 5, `${both} frames with both moving`);
  assert.deepEqual([square(g, 4), square(g, 0)], [C.sqFrom('c1'), C.sqFrom('d1')]);
});

test('en passant takes the pawn beside the square moved to', () => {
  const game = { id: 'ep', title: '', players: '', place: '', uci: 'e2e4 a7a6 e4e5 d7d5 e5d6' };
  const g = makeHoloGame({ games: [game] });
  run(g, () => g.ply === 5);
  assert.equal(square(g, 12), C.sqFrom('d6'));
  assert.ok(!near(place(g, 27), [3, 4]), 'the d5 pawn is on its way');
  for (let i = 0; i < TIMES.take * 60 + 2; i++) g.tick(1 / 60);
  assert.ok(near(place(g, 27), BESIDE[0][0]), `the d5 pawn stands at ${place(g, 27)}`);
  assert.deepEqual([g.slots[27 * 4 + 1], g.slots[27 * 4 + 3], g.phase], [0, 1, 'mate']);
});

test('a check is marked on the king\'s square and goes when it is answered', () => {
  // Opera Game 11.Bxb5+, answered by 11...Nbd7.
  const g = makeHoloGame();
  run(g, () => g.ply === 21);
  assert.deepEqual(Array.from(g.check), [4, 7, 1]);
  run(g, () => g.ply === 22);
  assert.equal(g.check[2], 0);
});

test('a mate is held with the mated king flickering, then the set goes, comes back home a rank at a time and the next game starts', () => {
  const g = makeHoloGame();
  run(g, () => g.phase === 'mate');
  assert.equal(g.over.winner, 1);
  const king = g.over.king;
  assert.equal(KINDS[king], -C.K);
  let low = 1, high = 0;
  run(g, () => { if (g.phase === 'mate') { low = Math.min(low, g.slots[king * 4 + 3]); high = Math.max(high, g.slots[king * 4 + 3]); } return g.phase === 'out'; });
  assert.ok(low < 0.6 && high > 0.95, `the king flickers between ${low} and ${high}`);
  run(g, () => g.phase === 'gap');
  assert.ok(shown(g).every(v => v === 0));
  run(g, () => g.phase === 'in');
  assert.equal(g.game.id, GAMES[1].id);
  for (let s = 0; s < SLOTS; s++) assert.equal(square(g, s), homeOf(s));
  run(g, () => g.slots[0 * 4 + 3] > 0.5);
  assert.ok(g.slots[8 * 4 + 3] < g.slots[0 * 4 + 3], 'the back rank comes before the pawns');
  run(g, () => g.ply === 1);
  assert.ok(shown(g).every(v => v === 1));
});

test('after the last game the first comes round again', () => {
  const g = makeHoloGame({ first: GAMES.length - 1 });
  run(g, () => g.phase === 'in');
  assert.equal(g.game.id, GAMES[0].id);
});

test('with reduced motion nothing floats or slides: a piece fades out and back in where it goes, and the mated king holds still', () => {
  const g = makeHoloGame({ calm: true });
  let was = Array.from(g.slots), slid = 0, lifted = 0, aside = 0;
  run(g, () => {
    for (let s = 0; s < SLOTS; s++) {
      const i = s * 4, moved = g.slots[i] !== was[i] || g.slots[i + 2] !== was[i + 2];
      if (moved && (g.slots[i + 3] > 0.05 || was[i + 3] > 0.05)) slid++;
      if (g.slots[i + 1]) lifted++;
    }
    was = Array.from(g.slots);
    return g.phase === 'mate';
  });
  for (let s = 0; s < SLOTS; s++) if (BESIDE.some(line => line.some(p => near(p, place(g, s))))) aside++;
  assert.deepEqual([slid, lifted, aside], [0, 0, 12], 'the Opera Game takes six a side');
  const king = g.over.king;
  for (let i = 0; i < TIMES.mate * 60 - 2; i++) { g.tick(1 / 60); assert.equal(g.slots[king * 4 + 3], 1); }
  assert.equal(g.phase, 'mate');
});

test('every game ends with each side\'s takings lined up at the taker\'s right hand, in order from its own end, nothing on the squares that is not in the game', () => {
  for (let first = 0; first < GAMES.length; first++) {
    const g = makeHoloGame({ first });
    run(g, () => g.phase === 'mate');
    for (let i = 0; i < TIMES.take * 60 + 2; i++) g.tick(1 / 60);
    const s = C.parseFEN(g.fen), off = [[], []];
    for (let k = 0; k < SLOTS; k++) {
      if (onSquare(g, k)) { assert.equal(s.b[square(g, k)], KINDS[k], `${GAMES[first].id}: slot ${k}`); continue; }
      const side = KINDS[k] < 0 ? 0 : 1, at = BESIDE[side].findIndex(p => near(p, place(g, k)));
      assert.ok(at >= 0 && !g.slots[k * 4 + 1], `${GAMES[first].id}: slot ${k} stands in its line`);
      off[side].push(at);
    }
    const pieces = s.b.filter(Boolean).length;
    assert.equal(pieces + off[0].length + off[1].length, 32, GAMES[first].id);
    for (const line of off) assert.deepEqual(line.sort((a, b) => a - b), line.map((_, i) => i), `${GAMES[first].id}: no gaps`);
  }
  // White's takings stand down the h side from white's end, black's down the a side from black's.
  assert.ok(BESIDE[0][0][0] > 7 && BESIDE[0][0][1] < 1 && BESIDE[0][1][1] > BESIDE[0][0][1]);
  assert.ok(BESIDE[1][0][0] < 0 && BESIDE[1][0][1] > 6 && BESIDE[1][1][1] < BESIDE[1][0][1]);
});

// A slot's outline from above, in squares: its base and a knight's head, turned as it stands.
function outline(s) {
  const r = BOARD.foot / Math.cos(Math.PI / 48), pts = Array.from({ length: 48 }, (_, i) => [r * Math.cos(i * Math.PI / 24), r * Math.sin(i * Math.PI / 24)]);
  if (Math.abs(KINDS[s]) === C.N) for (const x of [-MUZZLE.nose, MUZZLE.back]) for (const z of [-MUZZLE.half, MUZZLE.half]) pts.push([x, z]);
  const c = Math.cos(turnOf(s)), n = Math.sin(turnOf(s)), turned = pts.map(([x, z]) => [x * c + z * n, -x * n + z * c]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = list => {
    const h = [];
    for (const q of list) { while (h.length > 1 && cross(h.at(-2), h.at(-1), q) <= 0) h.pop(); h.push(q); }
    return h.slice(0, -1);
  };
  const sorted = turned.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return [...half(sorted), ...half([...sorted].reverse())];
}
const kind = s => ' PNBRQK'[Math.abs(KINDS[s])];
const placed = (s, [f, r]) => outline(s).map(([x, z]) => [f - 3.5 + x, 3.5 - r + z]);
// Below zero when they overlap.
function gap(A, B) {
  const inside = (p, P) => P.every((a, i) => { const b = P[(i + 1) % P.length]; return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0; });
  if (A.some(p => inside(p, B)) || B.some(p => inside(p, A))) return -1;
  const toEdge = (p, a, b) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
  };
  let m = Infinity;
  for (const [X, Y] of [[A, B], [B, A]]) for (const p of X) Y.forEach((a, i) => { m = Math.min(m, toEdge(p, a, Y[(i + 1) % Y.length])); });
  return m;
}
function takings(game) {
  let s = C.newGame();
  const at = new Int8Array(64).fill(-1), lost = [[], []];
  for (let k = 0; k < SLOTS; k++) at[homeOf(k)] = k;
  for (const u of game.uci.split(' ')) {
    const mv = moveOf(s, at, u);
    if (mv.cap >= 0) { lost[KINDS[mv.cap] < 0 ? 0 : 1].push(mv.cap); at[mv.capSq] = -1; }
    at[mv.from] = -1; at[mv.to] = mv.slot;
    if (mv.rook) { at[mv.rook.from] = -1; at[mv.rook.to] = mv.rook.slot; }
    s = C.makeMove(s, mv.m);
  }
  return lost;
}

test('the board sits well inside the ring round the table, and every place beside it is on the table inside the ring', () => {
  const r = BOARD.ring, half = k => k * Math.SQRT2 * BOARD.square;
  assert.ok(half(BOARD.corner) <= r - 0.08, `brackets' corners at ${half(BOARD.corner).toFixed(3)} of the radius, the ring at ${r}`);
  assert.ok(half(BOARD.frame) < half(BOARD.corner));
  for (const line of BESIDE) {
    assert.equal(line.length, 15, 'room for all fifteen a side can lose');
    for (const [f, k] of line) {
      const x = Math.abs(f - 3.5), edge = (Math.hypot(x, k - 3.5) + BOARD.foot) * BOARD.square;
      assert.ok(edge <= r - 0.03, `a base reaches ${edge.toFixed(3)} of the radius`);
      assert.ok(x - BOARD.foot > BOARD.corner, 'clear of the board and its brackets');
    }
    for (let i = 0; i < line.length; i++) for (let j = i + 1; j < line.length; j++) {
      assert.ok(Math.hypot(line[i][0] - line[j][0], line[i][1] - line[j][1]) >= 2 * BOARD.foot + 0.04, `places ${i} and ${j} apart`);
    }
  }
});

test('in every game the pieces taken stand apart beside the board, knights\' heads included, inside the ring and clear of the brackets', () => {
  let least = Infinity;
  for (const game of GAMES) {
    takings(game).forEach((lost, side) => {
      const shapes = lost.map((s, i) => placed(s, BESIDE[side][i]));
      for (const P of shapes) for (const [x, z] of P) {
        assert.ok(Math.hypot(x, z) * BOARD.square <= BOARD.ring - 0.02, `${game.id}: a piece reaches ${(Math.hypot(x, z) * BOARD.square).toFixed(3)} of the radius`);
        assert.ok(Math.abs(x) > BOARD.corner + 0.1, `${game.id}: clear of the brackets`);
      }
      for (let i = 0; i < shapes.length; i++) for (let j = i + 1; j < shapes.length; j++) {
        const g = gap(shapes[i], shapes[j]);
        least = Math.min(least, g);
        assert.ok(g >= 0.02, `${game.id}: places ${i} and ${j} (${kind(lost[i])} and ${kind(lost[j])}) ${g.toFixed(3)} squares apart`);
      }
    });
  }
  assert.ok(least < 0.1, 'the knights stand close enough for this to matter');
});

test('the outlines this checks are the real ones: a knight overhangs its base, turned as the set has it', () => {
  const n = outline(1), reach = Math.max(...n.map(([x, z]) => Math.hypot(x, z)));
  assert.ok(reach > 0.49 && reach < 0.52, `${reach}`);
  assert.equal(Math.max(...outline(0).map(([x, z]) => Math.hypot(x, z))).toFixed(3), (BOARD.foot / Math.cos(Math.PI / 48)).toFixed(3));
  assert.deepEqual([turnOf(1), turnOf(17), turnOf(0), turnOf(16)], [-0.49, 2.65, 0, Math.PI]);
});

test('with reduced motion nothing on the board moves: every use of the clock in its shaders is held by uCalm', () => {
  const src = readFileSync(new URL('../../web/src/holoboard.js', import.meta.url), 'utf8');
  const uses = src.split(';').filter(st => /uTime/.test(st) && !/uniform |U\.uTime|uTime: \{/.test(st));
  assert.ok(uses.length >= 10, `${uses.length} uses`);
  for (const st of uses) assert.match(st, /uTime[^;]*\(1\.0 - uCalm\)/, st.trim().slice(0, 120));
});

test('the whole round of seven games takes a few minutes of watching each and about ten in all', () => {
  const g = makeHoloGame();
  let t = 0;
  run(g, () => { t += 0.05; return g.game.id === GAMES[0].id && g.phase === 'in' && t > 60; }, 0.05);
  assert.ok(t > 480 && t < 720, `${t.toFixed(0)} s`);
});
