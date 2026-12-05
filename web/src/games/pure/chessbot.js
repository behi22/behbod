// The holochess bot: one search, five levels. The weaker levels search shallow and make the mistakes a beginner makes;
// Impossible deepens for its whole time with a hash table, null moves and late move reductions. A win counts for the
// achievement from Medium up (`counts`).
import { P, N, B, R, Q, K, makeMove, attacked, pseudoMoves, legalMoves, fileOf, rankOf } from './chess.js';

export const LEVELS = {
  easy: { name: 'Easy', line: 'Learning the moves. It leaves pieces hanging.', counts: false, depth: 1, timeMs: 300, temp: 110, slip: 0.25 },
  medium: { name: 'Medium', line: 'Plays sensibly, misses a trick now and then.', counts: true, depth: 2, timeMs: 400, temp: 45, slip: 0.08 },
  hard: { name: 'Hard', line: 'Looks a few moves ahead and punishes loose pieces.', counts: true, depth: 4, timeMs: 600, temp: 12, slip: 0 },
  expert: { name: 'Expert', line: 'Sees a long way ahead. Few mistakes.', counts: true, depth: 6, timeMs: 1200, temp: 0, slip: 0 },
  impossible: { name: 'Impossible', line: 'Thinks up to three seconds a move. Good luck.', counts: true, depth: 64, timeMs: 2600, temp: 0, slip: 0 },
};
export const LEVEL_IDS = Object.keys(LEVELS);

// PeSTO's piece values and square tables, middle game and end game, from white's side with a8 first.
const MGV = [0, 82, 337, 365, 477, 1025, 0], EGV = [0, 94, 281, 297, 512, 936, 0], PHASE = [0, 0, 1, 1, 2, 4, 0];
const MGT = [null,
  [0, 0, 0, 0, 0, 0, 0, 0, 98, 134, 61, 95, 68, 126, 34, -11, -6, 7, 26, 31, 65, 56, 25, -20, -14, 13, 6, 21, 23, 12, 17, -23,
    -27, -2, -5, 12, 17, 6, 10, -25, -26, -4, -4, -10, 3, 3, 33, -12, -35, -1, -20, -23, -15, 24, 38, -22, 0, 0, 0, 0, 0, 0, 0, 0],
  [-167, -89, -34, -49, 61, -97, -15, -107, -73, -41, 72, 36, 23, 62, 7, -17, -47, 60, 37, 65, 84, 129, 73, 44, -9, 17, 19, 53, 37, 69, 18, 22,
    -13, 4, 16, 13, 28, 19, 21, -8, -23, -9, 12, 10, 19, 17, 25, -16, -29, -53, -12, -3, -1, 18, -14, -19, -105, -21, -58, -33, -17, -28, -19, -23],
  [-29, 4, -82, -37, -25, -42, 7, -8, -26, 16, -18, -13, 30, 59, 18, -47, -16, 37, 43, 40, 35, 50, 37, -2, -4, 5, 19, 50, 37, 37, 7, -2,
    -6, 13, 13, 26, 34, 12, 10, 4, 0, 15, 15, 15, 14, 27, 18, 10, 4, 15, 16, 0, 7, 21, 33, 1, -33, -3, -14, -21, -13, -12, -39, -21],
  [32, 42, 32, 51, 63, 9, 31, 43, 27, 32, 58, 62, 80, 67, 26, 44, -5, 19, 26, 36, 17, 45, 61, 16, -24, -11, 7, 26, 24, 35, -8, -20,
    -36, -26, -12, -1, 9, -7, 6, -23, -45, -25, -16, -17, 3, 0, -5, -33, -44, -16, -20, -9, -1, 11, -6, -71, -19, -13, 1, 17, 16, 7, -37, -26],
  [-28, 0, 29, 12, 59, 44, 43, 45, -24, -39, -5, 1, -16, 57, 28, 54, -13, -17, 7, 8, 29, 56, 47, 57, -27, -27, -16, -16, -1, 17, -2, 1,
    -9, -26, -9, -10, -2, -4, 3, -3, -14, 2, -11, -2, -5, 2, 14, 5, -35, -8, 11, 2, 8, 15, -3, 1, -1, -18, -9, 10, -15, -25, -31, -50],
  [-65, 23, 16, -15, -56, -34, 2, 13, 29, -1, -20, -7, -8, -4, -38, -29, -9, 24, 2, -16, -20, 6, 22, -22, -17, -20, -12, -27, -30, -25, -14, -36,
    -49, -1, -27, -39, -46, -44, -33, -51, -14, -14, -22, -46, -44, -30, -15, -27, 1, 7, -8, -64, -43, -16, 9, 8, -15, 36, 12, -54, 8, -28, 24, 14],
];
const EGT = [null,
  [0, 0, 0, 0, 0, 0, 0, 0, 178, 173, 158, 134, 147, 132, 165, 187, 94, 100, 85, 67, 56, 53, 82, 84, 32, 24, 13, 5, -2, 4, 17, 17,
    13, 9, -3, -7, -7, -8, 3, -1, 4, 7, -6, 1, 0, -5, -1, -8, 13, 8, 8, 10, 13, 0, 2, -7, 0, 0, 0, 0, 0, 0, 0, 0],
  [-58, -38, -13, -28, -31, -27, -63, -99, -25, -8, -25, -2, -9, -25, -24, -52, -24, -20, 10, 9, -1, -9, -19, -41, -17, 3, 22, 22, 22, 11, 8, -18,
    -18, -6, 16, 25, 16, 17, 4, -18, -23, -3, -1, 15, 10, -3, -20, -22, -42, -20, -10, -5, -2, -20, -23, -44, -29, -51, -23, -15, -22, -18, -50, -64],
  [-14, -21, -11, -8, -7, -9, -17, -24, -8, -4, 7, -12, -3, -13, -4, -14, 2, -8, 0, -1, -2, 6, 0, 4, -3, 9, 12, 9, 14, 10, 3, 2,
    -6, 3, 13, 19, 7, 10, -3, -9, -12, -3, 8, 10, 13, 3, -7, -15, -14, -18, -7, -1, 4, -9, -15, -27, -23, -9, -23, -5, -9, -16, -5, -17],
  [13, 10, 18, 15, 12, 12, 8, 5, 11, 13, 13, 11, -3, 3, 8, 3, 7, 7, 7, 5, 4, -3, -5, -3, 4, 3, 13, 1, 2, 1, -1, 2,
    3, 5, 8, 4, -5, -6, -8, -11, -4, 0, -5, -1, -7, -12, -8, -16, -6, -6, 0, 2, -9, -9, -11, -3, -9, 2, 3, -1, -5, -13, 4, -20],
  [-9, 22, 22, 27, 27, 19, 10, 20, -17, 20, 32, 41, 58, 25, 30, 0, -20, 6, 9, 49, 47, 35, 19, 9, 3, 22, 24, 45, 57, 40, 57, 36,
    -18, 28, 19, 47, 31, 34, 39, 23, -16, -27, 15, 6, 9, 17, 10, 5, -22, -23, -30, -16, -16, -23, -36, -32, -33, -28, -22, -43, -5, -32, -20, -41],
  [-74, -35, -18, -18, -11, 15, 4, -17, -12, 17, 14, 17, 17, 38, 23, 11, 10, 17, 23, 15, 20, 45, 44, 13, -8, 22, 24, 27, 26, 33, 26, 3,
    -18, -4, 21, 24, 27, 23, 9, -11, -19, -3, 11, 21, 23, 16, 7, -9, -27, -11, 4, 13, 14, 4, -5, -17, -53, -34, -21, -11, -28, -14, -24, -43],
];
// Per piece code (p + 6) and square: the value as white sees it, so a black piece reads its table mirrored and negated.
const MG = Array.from({ length: 13 }, (_, i) => new Int16Array(64)), EG = Array.from({ length: 13 }, (_, i) => new Int16Array(64));
for (let t = P; t <= K; t++) for (let sq = 0; sq < 64; sq++) {
  MG[t + 6][sq] = MGV[t] + MGT[t][sq ^ 56]; EG[t + 6][sq] = EGV[t] + EGT[t][sq ^ 56];
  MG[6 - t][sq] = -(MGV[t] + MGT[t][sq]); EG[6 - t][sq] = -(EGV[t] + EGT[t][sq]);
}
const CENTRE = sq => Math.max(3 - fileOf(sq), fileOf(sq) - 4) + Math.max(3 - rankOf(sq), rankOf(sq) - 4);
const dist = (a, b) => Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));

// Score in centipawns for the side to move.
export function evaluate(s) {
  const b = s.b;
  let mg = 0, eg = 0, phase = 0, wb = 0, bb = 0, wMat = 0, bMat = 0, pawns = 0, minors = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq];
    if (!p) continue;
    mg += MG[p + 6][sq]; eg += EG[p + 6][sq];
    const t = p > 0 ? p : -p;
    phase += PHASE[t];
    if (t === P) pawns++;
    else if (t !== K) {
      if (p > 0) wMat += MGV[t]; else bMat += MGV[t];
      if (t === B) { if (p > 0) wb++; else bb++; }
      if (t === N || t === B) minors++;
    }
  }
  if (!pawns && wMat + bMat <= 365 && minors <= 1) return 0;
  if (wb >= 2) { mg += 30; eg += 50; }
  if (bb >= 2) { mg -= 30; eg -= 50; }
  const ph = Math.min(24, phase);
  let score = (mg * ph + eg * (24 - ph)) / 24;
  // A side a rook up with few pawns left drives the bare king to the edge and walks its own king over.
  if (pawns <= 2 && Math.abs(wMat - bMat) >= 450) {
    const strong = wMat > bMat ? 1 : -1, [wk, bk] = s.kings, loser = strong > 0 ? bk : wk;
    score += strong * (10 * CENTRE(loser) + 4 * (14 - dist(wk, bk)));
  }
  return Math.round(score) * s.turn + 10;
}

// Two 32 bit Zobrist keys per position: one picks the table slot, the other checks it.
let seed = 0x2545f491;
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
const keys = n => Int32Array.from({ length: n }, rnd);
const ZA = keys(13 * 64), ZB = keys(13 * 64), CA = keys(16), CB = keys(16), EA = keys(8), EB = keys(8), SA = rnd(), SB = rnd();
export function hashOf(s) {
  let a = 0, b = 0;
  for (let sq = 0; sq < 64; sq++) { const p = s.b[sq]; if (p) { a ^= ZA[(p + 6) * 64 + sq]; b ^= ZB[(p + 6) * 64 + sq]; } }
  a ^= CA[s.castle]; b ^= CB[s.castle];
  if (s.ep >= 0) { a ^= EA[s.ep & 7]; b ^= EB[s.ep & 7]; }
  if (s.turn < 0) { a ^= SA; b ^= SB; }
  return [a, b];
}
// The child's keys from the parent's, touching only what the move changed.
function play(s, m) {
  const n = makeMove(s, m), turn = s.turn, placed = m.promo ? m.promo * turn : m.piece;
  let a = s.ha ^ ZA[(m.piece + 6) * 64 + m.from] ^ ZA[(placed + 6) * 64 + m.to] ^ SA ^ CA[s.castle] ^ CA[n.castle];
  let b = s.hb ^ ZB[(m.piece + 6) * 64 + m.from] ^ ZB[(placed + 6) * 64 + m.to] ^ SB ^ CB[s.castle] ^ CB[n.castle];
  if (m.cap) { const at = m.flag === 2 ? m.to - 8 * turn : m.to; a ^= ZA[(m.cap + 6) * 64 + at]; b ^= ZB[(m.cap + 6) * 64 + at]; }
  if (m.flag === 3 || m.flag === 4) {
    const rook = R * turn + 6, [rf, rt] = m.flag === 3 ? [m.to + 1, m.to - 1] : [m.to - 2, m.to + 1];
    a ^= ZA[rook * 64 + rf] ^ ZA[rook * 64 + rt]; b ^= ZB[rook * 64 + rf] ^ ZB[rook * 64 + rt];
  }
  if (s.ep >= 0) { a ^= EA[s.ep & 7]; b ^= EB[s.ep & 7]; }
  if (n.ep >= 0) { a ^= EA[n.ep & 7]; b ^= EB[n.ep & 7]; }
  n.ha = a; n.hb = b;
  return n;
}
export const playForTest = (s, m) => { const [ha, hb] = hashOf(s); return play({ ...s, ha, hb }, m); };

const MATE = 30000, MAX_PLY = 64, INF = 32000;
const TT_SIZE = 1 << 19, TT_MASK = TT_SIZE - 1;
const encode = m => m.from | (m.to << 6) | (m.promo << 12);
const VICTIM = [0, 100, 320, 330, 500, 900, 0];
class Stop extends Error {}

function makeSearch() {
  const ttA = new Int32Array(TT_SIZE), ttB = new Int32Array(TT_SIZE), ttMove = new Int32Array(TT_SIZE), ttScore = new Int16Array(TT_SIZE);
  const ttDepth = new Int8Array(TT_SIZE), ttFlag = new Int8Array(TT_SIZE);
  return function run(root, { timeMs, maxDepth, history = [], now, exact = false, quietPromos = true }) {
    const deadline = now() + timeMs;
    const killers = Array.from({ length: MAX_PLY + 1 }, () => [0, 0]);
    const hist = new Int32Array(13 * 64);
    const path = history.slice();
    let nodes = 0;
    const tick = () => { if ((++nodes & 1023) === 0 && now() > deadline) throw new Stop(); };

    // path ends with this position; the same side was to move 4, 6, 8 plies back, within the moves since a capture or pawn move.
    const repeated = st => {
      for (let i = path.length - 5, back = 4; i >= 0 && back <= st.half; i -= 2, back += 2) if (path[i] === st.ha) return true;
      return false;
    };
    const kingSafe = (n, side) => !attacked(n.b, n.kings[side > 0 ? 0 : 1], -side);
    const checked = n => attacked(n.b, n.kings[n.turn > 0 ? 0 : 1], -n.turn);
    const hasPieces = st => { for (let sq = 0; sq < 64; sq++) { const t = st.b[sq] * st.turn; if (t > P && t < K) return true; } return false; };
    const toTT = (v, ply) => (v > MATE - 200 ? v + ply : v < -MATE + 200 ? v - ply : v);
    const fromTT = (v, ply) => (v > MATE - 200 ? v - ply : v < -MATE + 200 ? v + ply : v);

    function order(st, moves, best, ply) {
      const k = killers[ply];
      for (const m of moves) {
        const c = encode(m);
        m.s = c === best ? 1e7 : m.cap ? 1e6 + 10 * VICTIM[Math.abs(m.cap)] - VICTIM[Math.abs(m.piece)] : m.promo ? 9e5 + m.promo
          : c === k[0] ? 8e5 : c === k[1] ? 7e5 : hist[(m.piece + 6) * 64 + m.to];
      }
      return moves.sort((x, y) => y.s - x.s);
    }

    function quiesce(st, alpha, beta, ply, inChk) {
      tick();
      if (ply >= MAX_PLY) return evaluate(st);
      let best = -INF;
      if (!inChk) {
        best = evaluate(st);
        if (best >= beta) return best;
        if (best > alpha) alpha = best;
      }
      const moves = order(st, pseudoMoves(st, !inChk), 0, ply);
      let legal = 0;
      for (const m of moves) {
        // Delta pruning: a capture that cannot lift the score near alpha even if nothing is lost back.
        if (!inChk && !m.promo && best + VICTIM[Math.abs(m.cap)] + 200 < alpha) continue;
        // A level that picks among its scored moves must see a promotion only inside its own depth, or every move
        // looks as good as promoting and it never gets round to it.
        if (!inChk && m.promo && !m.cap && (!quietPromos || m.promo !== Q)) continue;
        const n = play(st, m);
        if (!kingSafe(n, st.turn)) continue;
        legal++;
        const v = -quiesce(n, -beta, -alpha, ply + 1, checked(n));
        if (v > best) best = v;
        if (v > alpha) { alpha = v; if (alpha >= beta) break; }
      }
      if (inChk && !legal) return -MATE + ply;
      return best;
    }

    function search(st, depth, alpha, beta, ply, inChk, canNull) {
      if (ply && (st.half >= 100 || repeated(st))) return 0;
      if (inChk) depth++;
      if (depth <= 0) return quiesce(st, alpha, beta, ply, inChk);
      tick();
      if (ply >= MAX_PLY) return evaluate(st);
      const pv = beta - alpha > 1;
      const slot = st.ha & TT_MASK;
      let ttBest = 0;
      if (ttA[slot] === st.ha && ttB[slot] === st.hb) {
        ttBest = ttMove[slot];
        if (!pv && ply && ttDepth[slot] >= depth) {
          const v = fromTT(ttScore[slot], ply), f = ttFlag[slot];
          if (f === 0 || (f === 1 && v >= beta) || (f === 2 && v <= alpha)) return v;
        }
      }
      if (!pv && !inChk) {
        const ev = evaluate(st);
        if (depth <= 3 && ev - 110 * depth >= beta && Math.abs(beta) < MATE - 200) return ev;
        if (canNull && depth >= 3 && ev >= beta && hasPieces(st)) {
          const n = { ...st, turn: -st.turn, ep: -1, half: st.half + 1, ha: st.ha ^ SA ^ (st.ep >= 0 ? EA[st.ep & 7] : 0), hb: st.hb ^ SB ^ (st.ep >= 0 ? EB[st.ep & 7] : 0) };
          path.push(n.ha);
          const v = -search(n, depth - 3 - (depth >= 7 ? 1 : 0), -beta, -beta + 1, ply + 1, false, false);
          path.pop();
          if (v >= beta) return v >= MATE - 200 ? beta : v;
        }
      }
      const moves = order(st, pseudoMoves(st), ttBest, ply);
      const alpha0 = alpha;
      let best = -INF, bestCode = 0, legal = 0;
      for (const m of moves) {
        const n = play(st, m);
        if (!kingSafe(n, st.turn)) continue;
        legal++;
        const chk = checked(n), quiet = !m.cap && !m.promo;
        path.push(n.ha);
        let v;
        if (legal === 1) v = -search(n, depth - 1, -beta, -alpha, ply + 1, chk, true);
        else {
          const red = depth >= 3 && legal > 3 && quiet && !inChk && !chk ? Math.min(depth - 2, 1 + (legal > 8 ? 1 : 0) + (depth > 6 ? 1 : 0)) : 0;
          v = -search(n, depth - 1 - red, -alpha - 1, -alpha, ply + 1, chk, true);
          if (v > alpha && red) v = -search(n, depth - 1, -alpha - 1, -alpha, ply + 1, chk, true);
          if (v > alpha && v < beta) v = -search(n, depth - 1, -beta, -alpha, ply + 1, chk, true);
        }
        path.pop();
        if (v > best) { best = v; bestCode = encode(m); }
        if (v > alpha) {
          alpha = v;
          if (alpha >= beta) {
            if (quiet) {
              const k = killers[ply];
              if (k[0] !== bestCode) { k[1] = k[0]; k[0] = bestCode; }
              hist[(m.piece + 6) * 64 + m.to] += depth * depth;
            }
            break;
          }
        }
      }
      if (!legal) return inChk ? -MATE + ply : 0;
      if (depth >= ttDepth[slot] || ttA[slot] !== st.ha) {
        ttA[slot] = st.ha; ttB[slot] = st.hb; ttMove[slot] = bestCode; ttDepth[slot] = depth;
        ttScore[slot] = toTT(best, ply); ttFlag[slot] = best >= beta ? 1 : best <= alpha0 ? 2 : 0;
      }
      return best;
    }

    // Iterative deepening at the root; each finished depth leaves its best move first for the next.
    const [ha, hb] = hashOf(root);
    const st = { ...root, ha, hb };
    path.push(ha);
    const rootMoves = legalMoves(root).map(m => { const n = play(st, m); return { m, n, chk: checked(n), v: -INF, final: -INF }; });
    let done = 0, bestScore = 0, bestHere = null;
    for (let d = 1; d <= maxDepth; d++) {
      bestHere = null;
      try {
        let alpha = -INF;
        for (let i = 0; i < rootMoves.length; i++) {
          const r = rootMoves[i];
          path.push(r.n.ha);
          let v;
          if (i === 0 || exact) v = -search(r.n, d - 1, -INF, INF, 1, r.chk, true);
          else {
            v = -search(r.n, d - 1, -alpha - 1, -alpha, 1, r.chk, true);
            if (v > alpha) v = -search(r.n, d - 1, -INF, -alpha, 1, r.chk, true);
          }
          path.pop();
          r.v = v;
          if (v > alpha) { alpha = v; bestHere = r; }
        }
        for (const r of rootMoves) r.final = r.v;
        rootMoves.sort((x, y) => (y === bestHere) - (x === bestHere) || y.v - x.v);
        done = d; bestScore = alpha;
        if (Math.abs(alpha) > MATE - 200 || now() > deadline - timeMs * 0.55) break;
      } catch (e) {
        if (!(e instanceof Stop)) throw e;
        // A move that beat the last depth's best before time ran out is the better move.
        if (done && !exact && bestHere && bestHere !== rootMoves[0]) rootMoves.unshift(...rootMoves.splice(rootMoves.indexOf(bestHere), 1));
        break;
      }
    }
    return { moves: rootMoves, depth: done, score: bestScore, nodes };
  };
}

let shared = null;
// The full search for up to timeMs: the best move, the depth it finished, its score for the side to move and the nodes visited.
export function analyse(s, { timeMs = 1000, maxDepth = 64, history = [], now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) } = {}) {
  shared ||= makeSearch();
  const r = shared(s, { timeMs, maxDepth, history, now });
  return { move: r.moves[0]?.m || null, depth: r.depth, score: r.score, nodes: r.nodes };
}

// The move a level plays from `s`. history: the keys (hashOf(...)[0]) of the earlier positions in the game, oldest first.
export function think(s, { level = 'medium', history = [], rng = Math.random, now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) } = {}) {
  const L = LEVELS[level] || LEVELS.medium;
  const legal = legalMoves(s);
  if (!legal.length) return null;
  if (legal.length === 1) return legal[0];
  if (!L.temp) return analyse(s, { timeMs: L.timeMs, maxDepth: L.depth, history, now }).move;
  shared ||= makeSearch();
  // The weaker levels: every move scored, then a pick weighted towards the best. A slip is a move judged only by
  // where its pieces stand afterwards, which is how a beginner hangs a piece to a simple capture.
  let scored;
  if (rng() < L.slip) scored = legal.map(m => ({ m, v: -evaluate(makeMove(s, m)) }));
  else {
    const res = shared(s, { timeMs: L.timeMs, maxDepth: L.depth, history, now, exact: true, quietPromos: false });
    if (!res.depth) return res.moves[0].m;
    scored = res.moves.map(r => ({ m: r.m, v: r.final }));
  }
  const top = Math.max(...scored.map(r => r.v));
  if (top > MATE - 200) return scored.find(r => r.v === top).m;
  const w = scored.map(r => Math.exp((r.v - top) / L.temp));
  let x = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < scored.length; i++) { x -= w[i]; if (x <= 0) return scored[i].m; }
  return scored[0].m;
}
