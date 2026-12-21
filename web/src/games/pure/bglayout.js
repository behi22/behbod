// The backgammon board's measurements and where everything on it sits, in metres. The board lies with its long side
// toward you: x runs along it (your home on the right), y is up from the table, z comes toward you. It is a full size
// board, big enough to cover the old board's box on the balcony table from any side.
export const S = {
  L: 0.6871, W: 0.51, TOP: 0.034, FLOOR: 0.0134, RAIL: 0.0242, BAR: 0.0215, TRAY: 0.0456, DIV: 0.0107, PLEN: 0.1879,
  CR: 0.018, CT: 0.0099, DS: 0.021,
};
S.FX0 = 0.0005 + S.BAR;
S.FX1 = S.L / 2 - S.RAIL - S.TRAY - S.DIV;
S.PW = (S.FX1 - S.FX0) / 6;
S.FY = S.W / 2 - S.RAIL;
S.FIELD = S.FLOOR + 0.0002;
S.TRAY_X = (S.FX1 + S.DIV + S.L / 2 - S.RAIL) / 2;
export const BAR = 24, OFF = -1;

// Your point index (0 is your 1 point) to its column's x and the edge it hangs from (+1 near you, -1 far).
export function column(i) {
  const { FX0, PW } = S;
  if (i < 6) return [FX0 + (5 - i + 0.5) * PW, 1];
  if (i < 12) return [-(FX0 + (i - 6 + 0.5) * PW), 1];
  if (i < 18) return [-(FX0 + (17 - i + 0.5) * PW), -1];
  return [FX0 + (i - 18 + 0.5) * PW, -1];
}
// Where the k-th checker of a side's pile sits ([x, y, z]), at the side's own index (BAR, OFF, or 0 to 23). A point
// holds five in a row; the next five lie on top, each across two below, and so on. Borne off, they stand on their
// edges in a row in the tray, yours in the near half.
export function slot(side, idx, k) {
  const { CR, CT, FIELD, FY, TOP } = S;
  if (idx === BAR) return [0, TOP + 0.0003 + Math.floor(k / 4) * CT, (side === 0 ? -1 : 1) * (0.045 + (k % 4) * (2 * CR + 0.001))];
  if (idx === OFF) return [S.TRAY_X, FIELD + 0.0001 + CR, (side === 0 ? 1 : -1) * (FY - CT / 2 - 0.0015 - k * (CT + 0.0006))];
  const [x, e] = column(side === 0 ? idx : 23 - idx), layer = Math.floor(k / 5), row = (k % 5) + layer * 0.5;
  return [x, FIELD + 0.0003 + layer * CT, e * (FY - CR - 0.0004 - row * (2 * CR + 0.0003))];
}

// The parts of the board a die can strike, as boxes [[min], [max]]: the table, the field, the rails, the bar, the
// tray's divider and its cross piece.
export function solids() {
  const { L, W, TOP, FLOOR, RAIL, FX0, FX1, FY, DIV, FIELD } = S, out = [[[-5, -1, -5], [5, 0, 5]], [[-L / 2, 0, -W / 2], [L / 2, FIELD, W / 2]], [[-FX0, FLOOR, -FY], [FX0, TOP, FY]]];
  for (const s of [1, -1]) {
    const X = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)], [a0, a1] = X(0.0005, L / 2);
    out.push([[a0, FLOOR, FY], [a1, TOP, W / 2]], [[a0, FLOOR, -W / 2], [a1, TOP, -FY]]);
    const [r0, r1] = X(L / 2 - RAIL, L / 2), [d0, d1] = X(FX1, FX1 + DIV);
    out.push([[r0, FLOOR, -FY], [r1, TOP, FY]], [[d0, FLOOR, -FY], [d1, TOP - 0.008, FY]]);
  }
  return out;
}
// Every pile a die must keep clear of, as [x, z, top], from a position ({ b: [own0, own1] }, borne off counts apart).
export function stacks(st) {
  const out = [];
  for (const side of [0, 1]) for (let i = 0; i <= BAR; i++) for (let k = 0; k < st.b[side][i]; k++) {
    const [x, y, z] = slot(side, i, k);
    out.push([x, z, y + S.CT]);
  }
  return out;
}
export const diceWorld = st => ({ ds: S.DS, cr: S.CR, field: S.FIELD, solids: solids(), stacks: stacks(st) });
// Where a side's dice may come to rest: the open field of the half on the roller's right (yours is your right half).
export const diceArea = side => {
  const m = 0.002, z = S.FY - 0.012;
  return side === 0 ? [S.FX0 + m, S.FX1 - m, -z, z] : [-S.FX1 + m, -S.FX0 - m, -z, z];
};

// The cup: where it rests on the table by your right hand, past the board's end, and where it tips the dice out over
// your board.
export const CUP = { r: 0.04, h: 0.088, rest: [0.39, 0, 0.1], over: [0.165, 0.1, 0.27], tip: -1.95 };
// How each throw leaves the hand: out of the tipped cup over your board, away from you (`n` dice), or tossed in by the bot
// from its side, over its rail, into its half.
export function throwSpec(style, n) {
  const pick = (a, b) => (n === 2 ? [a, b] : [[(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2]]);
  if (style === 'cup') return { from: pick([0.155, 0.114, 0.228], [0.171, 0.112, 0.222]), vel: [0, -0.17, -1.36], spread: [0.35, 0.23, 0.52], spin: 78 };
  return { from: pick([-0.16, 0.17, -0.45], [-0.186, 0.172, -0.452]), vel: [0.12, 0.2, 1.24], spread: [0.17, 0.14, 0.35], spin: 62 };
}
