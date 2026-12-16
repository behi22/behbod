// The game the holochess table plays to itself in the lounge: seven famous games, move by move, over and over. Each
// piece keeps its own slot from the first move to the last, so a piece glides, hops and is taken as itself, and a taken
// piece goes to stand beside the board. Squares count from a1 = file 0, rank 0.
import * as C from '../games/pure/chess.js';

// None of them promotes a pawn, so the table never needs a piece the set does not start with (a test holds to that).
export const GAMES = [
  { id: 'opera', title: 'The Opera Game', players: 'Morphy v the Duke and the Count', place: 'Paris 1858',
    uci: 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8' },
  { id: 'immortal', title: 'The Immortal Game', players: 'Anderssen v Kieseritzky', place: 'London 1851',
    uci: 'e2e4 e7e5 f2f4 e5f4 f1c4 d8h4 e1f1 b7b5 c4b5 g8f6 g1f3 h4h6 d2d3 f6h5 f3h4 h6g5 h4f5 c7c6 g2g4 h5f6 h1g1 c6b5 h2h4 g5g6 h4h5 g6g5 d1f3 f6g8 c1f4 g5f6 b1c3 f8c5 c3d5 f6b2 f4d6 c5g1 e4e5 b2a1 f1e2 b8a6 f5g7 e8d8 f3f6 g8f6 d6e7' },
  { id: 'kinghunt', title: 'The King Hunt', players: 'Edward Lasker v Thomas', place: 'London 1912',
    uci: 'd2d4 e7e6 g1f3 f7f5 b1c3 g8f6 c1g5 f8e7 g5f6 e7f6 e2e4 f5e4 c3e4 b7b6 f3e5 e8g8 f1d3 c8b7 d1h5 d8e7 h5h7 g8h7 e4f6 h7h6 e5g4 h6g5 h2h4 g5f4 g2g3 f4f3 d3e2 f3g2 h1h2 g2g1 e1d2' },
  { id: 'legal', title: "Legal's Mate", players: 'Legal v Saint Brie', place: 'Paris 1750',
    uci: 'e2e4 e7e5 g1f3 d7d6 f1c4 c8g4 b1c3 g7g6 f3e5 g4d1 c4f7 e8e7 c3d5' },
  { id: 'evergreen', title: 'The Evergreen Game', players: 'Anderssen v Dufresne', place: 'Berlin 1852',
    uci: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4 c5b4 c2c3 b4a5 d2d4 e5d4 e1g1 d4d3 d1b3 d8f6 e4e5 f6g6 f1e1 g8e7 c1a3 b7b5 b3b5 a8b8 b5a4 a5b6 b1d2 c8b7 d2e4 g6f5 c4d3 f5h5 e4f6 g7f6 e5f6 h8g8 a1d1 h5f3 e1e7 c6e7 a4d7 e8d7 d3f5 d7e8 f5d7 e8f8 a3e7' },
  { id: 'reti', title: '', players: 'Reti v Tartakower', place: 'Vienna 1910',
    uci: 'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 g8f6 d1d3 e7e5 d4e5 d8a5 c1d2 a5e5 e1c1 f6e4 d3d8 e8d8 d2g5 d8c7 g5d8' },
  { id: 'century', title: 'The Game of the Century', players: 'Donald Byrne v Fischer', place: 'New York 1956',
    uci: 'g1f3 g8f6 c2c4 g7g6 b1c3 f8g7 d2d4 e8g8 c1f4 d7d5 d1b3 d5c4 b3c4 c7c6 e2e4 b8d7 a1d1 d7b6 c4c5 c8g4 f4g5 b6a4 c5a3 a4c3 b2c3 f6e4 g5e7 d8b6 f1c4 e4c3 e7c5 f8e8 e1f1 g4e6 c5b6 e6c4 f1g1 c3e2 g1f1 e2d4 f1g1 d4e2 g1f1 e2c3 f1g1 a7b6 a3b4 a8a4 b4b6 c3d1 h2h3 a4a2 g1h2 d1f2 h1e1 e8e1 b6d8 g7f8 f3e1 c4d5 e1f3 f2e4 d8b8 b7b5 h3h4 h7h5 f3e5 g8g7 h2g1 f8c5 g1f1 e4g3 f1e1 c5b4 e1d1 d5b3 d1c1 g3e2 c1b1 e2c3 b1c1 a2c2' },
];

// White's pieces a1 to h1 are slots 0 to 7 and its pawns 8 to 15; black's back rank a8 to h8 16 to 23, its pawns 24 to 31.
export const SLOTS = 32;
export const homeOf = s => (s < 16 ? s : 56 - 8 * ((s - 16) >> 3) + (s & 7));
const START = C.newGame().b;
// Each slot's piece as the chess rules write it, white positive.
export const KINDS = Int8Array.from({ length: SLOTS }, (_, s) => START[homeOf(s)]);

// The board on the table's disc. square: a square's side as a share of the disc's radius. frame and corner: how far the
// frame round the squares and the brackets at its corners stand from the middle, in squares. ring: the inner of the two
// fine circles round the edge (the words run between them), as a share of the radius; the board and every piece beside
// it stay inside it. foot: a piece's base, its radius in squares.
export const BOARD = { square: 0.128, frame: 4.12, corner: 4.3, ring: 0.885, foot: 0.375 };
// Where the taken pieces stand beside the board, in the order they are taken: as at a real board, each player puts what
// they take at their right hand, so the black pieces white takes line up along the h side from white's end, and the
// white pieces black takes along the a side from black's end. Eight in a row by the board, then seven in a second row
// outside it: fifteen, all a side can lose.
const ROWS = [{ out: 4.9, first: -2.87, step: 0.82, n: 8 }, { out: 5.75, first: -2.4, step: 0.8, n: 7 }];
export const BESIDE = [1, -1].map(dir => ROWS.flatMap(({ out, first, step, n }) =>
  Array.from({ length: n }, (_, i) => [3.5 + dir * out, 3.5 + dir * (first + step * i)])));
// BESIDE[0]: the black pieces white takes; BESIDE[1]: the white pieces black takes. Each [file, rank].
const besideOf = slot => BESIDE[KINDS[slot] < 0 ? 0 : 1];

// Seconds: the pause between moves, a glide's time for its first square and each one after, a hop, a move with reduced
// motion, a taken piece going to the side, the mate held, and the set going and coming back between games.
export const TIMES = { think: 1.25, glide: 0.34, perSquare: 0.06, most: 0.8, hop: 0.62, calm: 0.9, take: 0.95, mate: 4.2, out: 1.1, gap: 0.5, in: 1.5, ready: 0.9 };
const ease = k => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const clamp01 = k => (k < 0 ? 0 : k > 1 ? 1 : k);

// A move's pieces: which slot goes from where to where, which slot is taken, and the rook in a castling. Null for a
// move that is not legal here.
export function moveOf(state, at, uci) {
  const from = C.sqFrom(uci.slice(0, 2)), to = C.sqFrom(uci.slice(2, 4));
  const m = C.legalMoves(state).find(x => x.from === from && x.to === to);
  if (!m || m.promo) return null;
  const capSq = m.flag === 2 ? to - 8 * state.turn : m.cap ? to : -1;
  const rook = m.flag === 3 ? [to + 1, to - 1] : m.flag === 4 ? [to - 2, to + 1] : null;
  return { m, slot: at[from], from, to, capSq, cap: capSq >= 0 ? at[capSq] : -1, knight: Math.abs(m.piece) === C.N,
    rook: rook && { slot: at[rook[0]], from: rook[0], to: rook[1] }, going: false };
}

// The table's game, moved on by tick(dt). `slots`: four numbers a slot (file, lift in squares, rank, how much of it
// shows from 0 to 1); a taken piece stands beside the board, off the squares. `last`: the last move's from and to
// squares (file, rank) and how lit they are. `check`: the checked king's square and how lit it is.
// calm: nothing glides or hops; a piece fades out and back in where it goes (reduced motion).
export function makeHoloGame({ games = GAMES, calm = false, first = 0 } = {}) {
  const slots = new Float32Array(SLOTS * 4), last = new Float32Array(5), check = new Float32Array(3);
  const at = new Int8Array(64), lost = [0, 0];
  let gi = first % games.length, plies = [], ply = 0, state = null, keys = [], phase = 'think', t = 0, cur = null, dur = 0, gameOver = null;
  // The taken piece on its way to the side: its slot, from where to where (file, rank), on its own clock.
  const away = new Float32Array(5);
  let awayT = -1;
  const put = (s, f, r, lift, vis) => { const i = s * 4; slots[i] = f; slots[i + 1] = lift; slots[i + 2] = r; slots[i + 3] = vis; };
  function setUp(shown) {
    plies = games[gi].uci.split(' ');
    ply = 0; state = C.newGame(); keys = [C.positionKey(state)]; gameOver = null;
    at.fill(-1); lost[0] = lost[1] = 0;
    for (let s = 0; s < SLOTS; s++) { const sq = homeOf(s); at[sq] = s; put(s, sq & 7, sq >> 3, 0, shown); }
    last.fill(0); check.fill(0);
    awayT = -1;
  }
  setUp(1);
  function begin() {
    cur = moveOf(state, at, plies[ply]);
    if (!cur) { gameOver = { winner: 0, king: -1 }; phase = 'mate'; t = 0; return; }
    const dist = Math.hypot((cur.to & 7) - (cur.from & 7), (cur.to >> 3) - (cur.from >> 3));
    dur = calm ? TIMES.calm : cur.knight ? TIMES.hop : Math.min(TIMES.most, TIMES.glide + TIMES.perSquare * dist);
    phase = 'move'; t = 0;
    last.set([cur.from & 7, cur.from >> 3, cur.to & 7, cur.to >> 3, 0]);
  }
  // A piece a fraction k of the way from (f0, r0) to (f1, r1), lifted `arc` squares at the middle.
  function slide(s, f0, r0, f1, r1, k, arc) {
    if (calm) {
      const out = k < 0.5;
      put(s, out ? f0 : f1, out ? r0 : r1, 0, out ? 1 - ease(k * 2) : ease(k * 2 - 1));
      return;
    }
    const e = ease(k);
    put(s, f0 + (f1 - f0) * e, r0 + (r1 - r0) * e, arc * 4 * k * (1 - k), slots[s * 4 + 3]);
  }
  const onBoard = (s, from, to, k, hop) => slide(s, from & 7, from >> 3, to & 7, to >> 3, k, hop ? 0.95 : 0.14);
  // The taken piece lifts over the others and glides to the next place in its line beside the board.
  function goAside(s) {
    if (awayT >= 0) slide(away[0], away[1], away[2], away[3], away[4], 1, 0);
    const spot = besideOf(s)[lost[KINDS[s] < 0 ? 0 : 1]++];
    away.set([s, slots[s * 4], slots[s * 4 + 2], spot[0], spot[1]]);
    awayT = 0;
  }
  function land() {
    const { m, slot, from, to, capSq, cap, rook } = cur;
    if (cap >= 0) at[capSq] = -1;
    at[from] = -1; at[to] = slot; put(slot, to & 7, to >> 3, 0, 1);
    if (rook) { at[rook.from] = -1; at[rook.to] = rook.slot; put(rook.slot, rook.to & 7, rook.to >> 3, 0, 1); }
    state = C.makeMove(state, m); keys.push(C.positionKey(state));
    ply++;
    last[4] = 1;
    const king = C.inCheck(state) ? state.kings[state.turn > 0 ? 0 : 1] : -1;
    check.set(king >= 0 ? [king & 7, king >> 3, 1] : [0, 0, 0]);
    const st = C.status(state, keys);
    if (st.over || ply >= plies.length) { gameOver = { winner: st.over ? st.winner : 0, king: king >= 0 ? at[king] : -1 }; phase = 'mate'; } else phase = 'think';
    t = 0;
  }
  const steps = {
    think() {
      if (ply) last[4] = 0.45 + 0.55 * Math.max(0, 1 - t / TIMES.think);
      if (t >= TIMES.think) begin();
    },
    move() {
      const k = clamp01(t / dur);
      last[4] = k;
      onBoard(cur.slot, cur.from, cur.to, k, cur.knight);
      if (cur.rook) onBoard(cur.rook.slot, cur.rook.from, cur.rook.to, calm ? k : clamp01(k * 1.15 - 0.1), false);
      // The taken piece leaves as the one taking it is halfway there.
      if (cur.cap >= 0 && !cur.going && k >= (calm ? 0 : 0.5)) { cur.going = true; goAside(cur.cap); }
      if (k >= 1) land();
    },
    // The mated king flickers while the mate is held, the way a projector loses a picture.
    mate() {
      if (gameOver.king >= 0 && !calm) slots[gameOver.king * 4 + 3] = 0.72 + 0.28 * Math.cos(t * 9) * Math.cos(t * 3.1);
      if (t >= TIMES.mate) { phase = 'out'; t = 0; }
    },
    out() {
      const k = clamp01(t / TIMES.out);
      for (let s = 0; s < SLOTS; s++) slots[s * 4 + 3] = Math.min(slots[s * 4 + 3], 1 - k);
      last[4] = Math.min(last[4], 1 - k); check[2] = Math.min(check[2], 1 - k);
      if (k >= 1) { phase = 'gap'; t = 0; }
    },
    gap() {
      if (t < TIMES.gap) return;
      gi = (gi + 1) % games.length;
      setUp(0);
      phase = 'in'; t = 0;
    },
    // The set comes back home a rank at a time, from each side's back rank in.
    in() {
      for (let s = 0; s < SLOTS; s++) slots[s * 4 + 3] = clamp01((t - ((s >> 3) & 1) * 0.25) / (TIMES.in - 0.25));
      if (t >= TIMES.in) { phase = 'ready'; t = 0; }
    },
    ready() { if (t >= TIMES.ready) { phase = 'think'; t = TIMES.think; } },
  };
  return {
    slots, last, check,
    get game() { return games[gi]; },
    get ply() { return ply; },
    get phase() { return phase; },
    get over() { return gameOver; },
    get fen() { return C.toFEN(state); },
    tick(dt) {
      t += dt;
      steps[phase]();
      if (awayT >= 0) {
        awayT += dt;
        const k = clamp01(awayT / TIMES.take);
        slide(away[0], away[1], away[2], away[3], away[4], k, 1.3);
        if (k >= 1) awayT = -1;
      }
    },
  };
}
