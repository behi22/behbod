import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../../web/src/games/pure/chess.js';
import * as E from '../../web/src/games/pure/chessbot.js';

const KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
const POS3 = '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1';
const POS4 = 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1';
const POS5 = 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8';
const find = (s, from, to, promo = 0) => C.legalMoves(s).find(m => m.from === C.sqFrom(from) && m.to === C.sqFrom(to) && (!promo || m.promo === promo));
const play = (s, ...uci) => uci.reduce((st, u) => { const m = find(st, u.slice(0, 2), u.slice(2, 4)); assert.ok(m, `illegal ${u}`); return C.makeMove(st, m); }, s);
const perfts = (fen, counts) => counts.forEach((n, i) => assert.equal(C.perft(C.parseFEN(fen), i + 1), n, `depth ${i + 1}`));

// ---------- rules ----------
test('perft from the start position: 20, 400, 8902, 197281', () => perfts(C.START, [20, 400, 8902, 197281]));
test('perft on Kiwipete: 48, 2039, 97862', () => perfts(KIWIPETE, [48, 2039, 97862]));
test('perft on position 3 (pins and en passant along a rank): 14, 191, 2812, 43238, 674624', () => perfts(POS3, [14, 191, 2812, 43238, 674624]));
test('perft on position 4 (promotions and castling under fire): 6, 264, 9467', () => perfts(POS4, [6, 264, 9467]));
test('perft on position 5: 44, 1486, 62379', () => perfts(POS5, [44, 1486, 62379]));

test('FEN goes in and comes back out the same', () => {
  for (const fen of [C.START, KIWIPETE, POS4, POS5, '8/8/8/8/8/8/8/K6k b - - 12 40']) assert.equal(C.toFEN(C.parseFEN(fen)), fen);
});

test('checkmate is found and names the winner', () => {
  const st = C.status(play(C.newGame(), 'f2f3', 'e7e5', 'g2g4', 'd8h4'));
  assert.deepEqual([st.over, st.result, st.winner, st.check], [true, 'checkmate', -1, true]);
  const won = C.status(play(C.newGame(), 'e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7'));
  assert.deepEqual([won.result, won.winner], ['checkmate', 1]);
});

test('stalemate is a draw, not a loss', () => {
  const st = C.status(C.parseFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'));
  assert.deepEqual([st.over, st.result, st.winner, st.check], [true, 'stalemate', 0, false]);
});

test('check without mate is not the end, and only moves that answer the check are legal', () => {
  const s = play(C.newGame(), 'e2e4', 'f7f6', 'd1h5');
  const st = C.status(s);
  assert.equal(st.check, true);
  assert.equal(st.over, false);
  assert.deepEqual(st.moves.map(m => C.toSAN(s, m)).sort(), ['g6']);
});

test('a pinned piece cannot move off its line', () => {
  const s = C.parseFEN('4k3/4r3/8/8/8/8/4B3/4K3 w - - 0 1');
  assert.equal(C.legalMoves(s).filter(m => m.from === C.sqFrom('e2')).length, 0);
});

test('castling moves the rook, and both sides work', () => {
  const s = C.parseFEN('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const short = C.makeMove(s, find(s, 'e1', 'g1'));
  assert.deepEqual(['f1', 'h1', 'g1'].map(q => short.b[C.sqFrom(q)]), [C.R, 0, C.K]);
  const long = C.makeMove(s, find(s, 'e1', 'c1'));
  assert.deepEqual(['d1', 'a1', 'c1'].map(q => long.b[C.sqFrom(q)]), [C.R, 0, C.K]);
  assert.equal(long.castle & 3, 0, 'white loses both rights after castling');
  const b = C.parseFEN('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1');
  const black = C.makeMove(b, find(b, 'e8', 'c8'));
  assert.deepEqual(['d8', 'c8', 'a8'].map(q => black.b[C.sqFrom(q)]), [-C.R, -C.K, 0]);
  const bs = C.makeMove(b, find(b, 'e8', 'g8'));
  assert.deepEqual(['f8', 'g8', 'h8'].map(q => bs.b[C.sqFrom(q)]), [-C.R, -C.K, 0]);
});

test('no castling out of, through or into check, for either side', () => {
  const castles = fen => C.legalMoves(C.parseFEN(fen)).filter(m => m.flag === 3 || m.flag === 4).map(m => C.sqName(m.to)).sort();
  assert.deepEqual(castles('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), ['c1', 'g1']);
  assert.deepEqual(castles('r3k2r/8/8/8/4r3/8/8/R3K2R w KQkq - 0 1'), [], 'in check');
  assert.deepEqual(castles('r3k2r/8/8/8/5r2/8/8/R3K2R w KQkq - 0 1'), ['c1'], 'f1 is attacked');
  assert.deepEqual(castles('r3k2r/8/8/8/6r1/8/8/R3K2R w KQkq - 0 1'), ['c1'], 'g1 is attacked');
  assert.deepEqual(castles('r3k2r/8/8/8/3r4/8/8/R3K2R w KQkq - 0 1'), ['g1'], 'd1 is attacked');
  assert.deepEqual(castles('r3k2r/8/8/8/1r6/8/8/R3K2R w KQkq - 0 1'), ['c1', 'g1'], 'b1 attacked does not stop the long castle');
  assert.deepEqual(castles('r3k2r/8/8/8/8/8/8/RN2K2R w KQkq - 0 1'), ['g1'], 'a piece in the way');
  assert.deepEqual(castles('r3k2r/8/8/8/8/8/8/R3K2R w - - 0 1'), [], 'no rights left');
  assert.deepEqual(castles('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1'), ['c8', 'g8']);
  assert.deepEqual(castles('r3k2r/8/8/8/8/8/8/4RK1R b kq - 0 1'), [], 'black in check');
  assert.deepEqual(castles('r3k2r/8/8/8/8/8/8/3RK2R b kq - 0 1'), ['g8'], 'd8 is attacked');
  assert.deepEqual(castles('r3k2r/8/8/8/8/8/8/R3KR2 b kq - 0 1'), ['c8'], 'f8 is attacked');
  assert.deepEqual(castles('r3k2r/8/B7/8/8/8/8/R3K2R b kq - 0 1'), ['g8'], 'c8 is attacked by the bishop');
});

test('castling rights go when the king or a rook moves or the rook is taken', () => {
  let s = play(C.parseFEN('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'h1h2', 'a8a7');
  assert.equal(s.castle, 2 | 4, 'white keeps queen side, black keeps king side');
  s = play(C.parseFEN('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'e1e2', 'e8e7', 'e2e1', 'e7e8');
  assert.equal(s.castle, 0, 'a king that went back home still cannot castle');
  s = play(C.parseFEN('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'a1a8');
  assert.equal(s.castle & 8, 0, 'black loses queen side when the a8 rook is taken');
  assert.equal(s.castle & 2, 0);
  s = play(C.parseFEN('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1'), 'h8h1');
  assert.equal(s.castle, 2 | 8, 'white loses king side when the h1 rook is taken, black its own king side');
});

test('en passant only right after the double step, and never when it bares the king', () => {
  let s = play(C.newGame(), 'e2e4', 'a7a6', 'e4e5', 'd7d5');
  const ep = find(s, 'e5', 'd6');
  assert.ok(ep && ep.flag === 2);
  assert.equal(C.toSAN(s, ep), 'exd6');
  const after = C.makeMove(s, ep);
  assert.equal(after.b[C.sqFrom('d5')], 0, 'the passed pawn is taken');
  assert.equal(after.b[C.sqFrom('d6')], C.P);
  s = play(C.newGame(), 'e2e4', 'a7a6', 'e4e5', 'd7d5', 'h2h3', 'h7h6');
  assert.equal(find(s, 'e5', 'd6'), undefined, 'too late');
  assert.equal(find(C.parseFEN('8/8/8/KPp4r/8/8/8/7k w - c6 0 1'), 'b5', 'c6'), undefined, 'both pawns leave the rank the king is pinned on');
  const black = play(C.parseFEN('4k3/8/8/8/3p4/8/4P3/4K3 w - - 0 1'), 'e2e4');
  assert.equal(find(black, 'd4', 'e3')?.flag, 2, 'black takes en passant too');
});

test('promotion offers all four pieces, each one lands, and SAN names it', () => {
  const s = C.parseFEN('1n5k/P7/8/8/8/8/8/K7 w - - 0 1');
  const push = C.legalMoves(s).filter(m => m.from === C.sqFrom('a7') && m.to === C.sqFrom('a8')).map(m => m.promo).sort();
  assert.deepEqual(push, [C.N, C.B, C.R, C.Q].sort());
  for (const t of [C.Q, C.R, C.B, C.N]) assert.equal(C.makeMove(s, find(s, 'a7', 'a8', t)).b[C.sqFrom('a8')], t);
  assert.equal(C.toSAN(s, find(s, 'a7', 'b8', C.N)), 'axb8=N');
  assert.equal(C.toSAN(s, find(s, 'a7', 'a8', C.Q)), 'a8=Q');
  assert.equal(C.toSAN(s, find(s, 'a7', 'b8', C.Q)), 'axb8=Q+');
  const b = C.parseFEN('7k/8/8/8/8/8/p7/7K b - - 0 1');
  assert.equal(C.makeMove(b, find(b, 'a2', 'a1', C.R)).b[C.sqFrom('a1')], -C.R);
});

test('SAN: captures, checks, mates, castling, and telling two pieces apart', () => {
  const s = play(C.newGame(), 'e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6');
  assert.equal(C.toSAN(s, find(s, 'e1', 'g1')), 'O-O');
  assert.equal(C.toSAN(s, find(s, 'f3', 'e5')), 'Nxe5');
  const mate = play(C.newGame(), 'f2f3', 'e7e5', 'g2g4');
  assert.equal(C.toSAN(mate, find(mate, 'd8', 'h4')), 'Qh4#');
  const two = C.parseFEN('k7/8/8/8/8/8/8/KN3N2 w - - 0 1');
  assert.equal(C.toSAN(two, find(two, 'b1', 'd2')), 'Nbd2');
  const rooks = C.parseFEN('7k/8/8/8/8/R7/8/R3K3 w - - 0 1');
  assert.equal(C.toSAN(rooks, find(rooks, 'a1', 'a2')), 'R1a2', 'same file: the rank tells them apart');
  const queens = C.parseFEN('6k1/8/8/8/8/Q1Q5/8/Q3K3 w - - 0 1');
  assert.equal(C.toSAN(queens, find(queens, 'a3', 'b2')), 'Qa3b2', 'a rival on the same file and one on the same rank: the full square');
  const pinned = C.parseFEN('k3r3/8/8/8/8/8/4N3/1N2K3 w - - 0 1');
  assert.equal(C.toSAN(pinned, find(pinned, 'b1', 'c3')), 'Nc3', 'a pinned knight is no rival');
  const long = C.parseFEN('r3k3/8/8/8/8/8/8/R3K3 w Q - 0 1');
  assert.equal(C.toSAN(long, find(long, 'e1', 'c1')), 'O-O-O');
  const castleCheck = C.parseFEN('5k2/8/8/8/8/8/8/4K2R w K - 0 1');
  assert.equal(C.toSAN(castleCheck, find(castleCheck, 'e1', 'g1')), 'O-O+');
});

test('draws: bare kings, a lone minor piece, same-coloured bishops, fifty moves, threefold repetition', () => {
  assert.equal(C.status(C.parseFEN('8/8/4k3/8/8/3K4/8/8 w - - 0 1')).result, 'material');
  assert.equal(C.status(C.parseFEN('8/8/4k3/8/8/3KN3/8/8 w - - 0 1')).result, 'material');
  assert.equal(C.status(C.parseFEN('8/8/4kb2/8/8/3KB3/8/8 w - - 0 1')).result, 'material', 'both bishops on dark squares');
  assert.equal(C.status(C.parseFEN('8/8/4k1b1/8/8/3KB3/8/8 w - - 0 1')).over, false, 'bishops on opposite colours can still mate');
  assert.equal(C.status(C.parseFEN('8/8/4k3/8/8/3KNN2/8/8 w - - 0 1')).over, false, 'two knights are not called a draw');
  assert.equal(C.status(C.parseFEN('8/8/4k3/8/8/3KR3/8/8 w - - 100 80')).result, 'fifty');
  assert.equal(C.status(C.parseFEN('8/8/4k3/8/8/3KR3/8/8 w - - 99 80')).over, false);
  assert.equal(C.status(C.parseFEN('R5k1/5ppp/8/8/8/8/8/6K1 b - - 100 80')).result, 'checkmate', 'mate on the hundredth half move is still mate');
  let s = C.newGame();
  const keys = [C.positionKey(s)];
  for (const u of ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1']) { s = play(s, u); keys.push(C.positionKey(s)); assert.equal(C.status(s, keys).over, false); }
  s = play(s, 'f6g8'); keys.push(C.positionKey(s));
  assert.equal(C.status(s, keys).result, 'repetition');
});

test('repetition ignores an en passant square nobody can take on', () => {
  const a = play(C.newGame(), 'e2e4');
  const b = { ...a, ep: -1 };
  assert.equal(C.positionKey(a), C.positionKey(b));
  const c = play(C.newGame(), 'e2e4', 'a7a6', 'e4e5', 'd7d5');
  assert.notEqual(C.positionKey(c), C.positionKey({ ...c, ep: -1 }), 'here it can be taken, so it is a different position');
});

// ---------- the bot ----------
// A clock that runs fast, so the levels that think for seconds stop after a few hundred thousand nodes here.
const quick = () => { let t = 0; return () => (t += 20); };
test('the bot keeps its position keys right through every kind of move', () => {
  for (const fen of [KIWIPETE, POS4, POS5, POS3]) {
    let s = C.parseFEN(fen);
    for (let ply = 0; ply < 40; ply++) {
      const moves = C.legalMoves(s);
      if (!moves.length) break;
      for (const m of moves) assert.deepEqual([E.playForTest(s, m).ha, E.playForTest(s, m).hb], E.hashOf(C.makeMove(s, m)), `${C.toFEN(s)} ${C.toSAN(s, m)}`);
      s = C.makeMove(s, moves[(ply * 7) % moves.length]);
    }
  }
});

test('every level plays a legal move, takes a free queen when it sees it and mates in one', () => {
  for (const level of E.LEVEL_IDS) {
    const s = C.parseFEN(KIWIPETE);
    const m = E.think(s, { level, rng: () => 0.5, now: quick() });
    assert.ok(C.legalMoves(s).some(x => x.from === m.from && x.to === m.to && x.promo === m.promo), level);
    const backRank = C.parseFEN('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1');
    assert.equal(C.toSAN(backRank, E.think(backRank, { level, rng: () => 0.5 })), 'Ra8#', level);
  }
  for (const level of ['medium', 'hard', 'expert', 'impossible']) {
    const hanging = C.parseFEN('4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1');
    assert.equal(C.sqName(E.think(hanging, { level, rng: () => 0.5 }).to), 'd5', level);
  }
  assert.equal(E.think(C.parseFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')), null, 'no move in stalemate');
});

test('the strong search finds a mate in two, a winning check and the mate rather than the stalemate', () => {
  const cases = [['r2qkb1r/pp2nppp/3p4/2pNN1B1/2BnP3/3P4/PPP2PPP/R2bK2R w KQkq - 1 1', 'Nf6+'], ['1k1r4/pp1b1R2/3q2pp/4p3/2B5/4Q3/PPP2B2/2K5 b - - 0 1', 'Qd1+'], ['7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', 'Qf8#']];
  for (const [fen, want] of cases) {
    const s = C.parseFEN(fen);
    const r = E.analyse(s, { timeMs: 1500, maxDepth: 6 });
    assert.equal(C.toSAN(s, r.move), want, fen);
    assert.ok(r.score > 29000, 'scored as a forced mate');
  }
});

test('a position seen before counts as a draw, which the losing side takes', () => {
  const s = C.parseFEN('3qk3/8/8/8/8/8/8/R3K3 w - - 10 40');
  const back = find(s, 'e1', 'f1');
  const seen = E.hashOf(C.makeMove(s, back))[0];
  const r = E.analyse(s, { timeMs: 1500, maxDepth: 4, history: [seen, 1, 2] });
  assert.equal(C.sqName(r.move.to), 'f1');
  assert.ok(r.score === 0, `scored ${r.score}`);
  assert.notEqual(C.sqName(E.analyse(s, { timeMs: 1500, maxDepth: 4 }).move.to), 'f1', 'without the history it is just a move');
});

test('levels run Easy to Impossible, and a win counts for the achievement from Medium up', () => {
  assert.deepEqual(E.LEVEL_IDS, ['easy', 'medium', 'hard', 'expert', 'impossible']);
  assert.deepEqual(E.LEVEL_IDS.filter(id => E.LEVELS[id].counts), ['medium', 'hard', 'expert', 'impossible']);
});

test('the bot promotes to a queen and keeps to its time', () => {
  for (const level of E.LEVEL_IDS) {
    const m = E.think(C.parseFEN('8/P6k/8/8/8/8/8/K7 w - - 0 1'), { level, rng: () => 0.5, now: quick() });
    assert.equal(m.promo, C.Q, level);
  }
  const t = Date.now();
  const r = E.analyse(C.parseFEN(KIWIPETE), { timeMs: 400 });
  const took = Date.now() - t;
  assert.ok(took < 550 && r.depth >= 3, `took ${took} ms, depth ${r.depth}`);
});
