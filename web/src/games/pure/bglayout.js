// The backgammon board's measurements and where everything on it sits, in metres. The board lies with its long side
// toward you: x runs along it (your home on the right), y is up from the table, z comes toward you. It is a full size
// board.
export const S = {
  L: 0.6871, W: 0.51, TOP: 0.034, FLOOR: 0.0134, RAIL: 0.0242, BAR: 0.0215, TRAY: 0.0456, DIV: 0.0107, PLEN: 0.1879,
  CR: 0.018, CT: 0.0099, DS: 0.03,
};
S.FX0 = 0.0005 + S.BAR;
S.FX1 = S.L / 2 - S.RAIL - S.TRAY - S.DIV;
S.PW = (S.FX1 - S.FX0) / 6;
S.FY = S.W / 2 - S.RAIL;
S.FIELD = S.FLOOR + 0.0002;
S.TRAY_X = (S.FX1 + S.DIV + S.L / 2 - S.RAIL) / 2;
export const BAR = 24, OFF = -1;
// The balcony's table (blender/zones/layout.py NARD), in the house's axes: its top's centre, and the board turned so its long
// sides face the two chairs (east and west); you sit on the east chair.
export const TABLE = { at: [15.0, 0.755, -16.6], yaw: Math.PI / 2 };

// Your point index (0 is your 1 point) to its column's x and the edge it hangs from (+1 near you, -1 far).
export function column(i) {
  const { FX0, PW } = S;
  if (i < 6) return [FX0 + (5 - i + 0.5) * PW, 1];
  if (i < 12) return [-(FX0 + (i - 6 + 0.5) * PW), 1];
  if (i < 18) return [-(FX0 + (17 - i + 0.5) * PW), -1];
  return [FX0 + (i - 18 + 0.5) * PW, -1];
}
// Where the k-th checker of a side's pile sits ([x, y, z]), at the side's own index (BAR, OFF, or 0 to 23). A point
// holds five in a row, four more lie on those, each across two of them, then three, so no pile reaches further in than
// its first row. Borne off, they stand on their edges in a row in the tray, yours in the near half.
export function slot(side, idx, k) {
  const { CR, CT, FIELD, FY, TOP } = S;
  if (idx === BAR) return [0, TOP + 0.0003 + Math.floor(k / 4) * CT, (side === 0 ? -1 : 1) * (0.045 + (k % 4) * (2 * CR + 0.001))];
  if (idx === OFF) return [S.TRAY_X, FIELD + 0.0001 + CR, (side === 0 ? 1 : -1) * (FY - CT / 2 - 0.0015 - k * (CT + 0.0006))];
  const [x, e] = column(side === 0 ? idx : 23 - idx);
  let layer = 0, row = k;
  while (row >= 5 - layer) row -= 5 - layer++;
  row += layer * 0.5;
  return [x, FIELD + 0.0003 + layer * CT, e * (FY - CR - 0.0004 - row * (2 * CR + 0.0003))];
}

// Where a checker of yours lands on `to` when `before` more land there first: on top of its pile, or over the lone
// checker it hits. In the tray each has its own place along your half.
export function landing(st, to, { hit = false, before = 0 } = {}) {
  if (to === OFF) return [S.TRAY_X, S.FIELD, S.FY - 0.035 - before * 0.042];
  const [x, y, z] = slot(0, to, hit ? 0 : st.b[0][to] + before);
  return [x, hit ? y + S.CT : y, z];
}
// The numbered badges: how far each landing place is (`targets`: [{ to, hit, text }]) or, while a hint shows, its moves
// in order (`hint`: [{ to, hit }]) and nothing else. `at`: its landing place; `over`: where the badge stands. Never two
// in one place, so a badge up to BADGE wide never covers another: those on one point stand in an even row in from its
// first landing place, a little further apart than the checkers will, as the far side is seen at a slant.
export const BADGE = 0.034;
export function badges(st, targets, hint) {
  const badge = (to, text, at, z = at[2]) => ({ to, text, at, over: [at[0], at[1] + 0.026, z] });
  if (!hint.length) return targets.filter(t => t.text).map(t => badge(t.to, t.text, landing(st, t.to, t)));
  return hint.map((h, i) => {
    const here = hint.filter(m => m.to === h.to), before = hint.slice(0, i).filter(m => m.to === h.to).length, apart = 2 * S.CR + 0.007;
    const at = landing(st, h.to, { hit: h.hit, before }), first = Math.abs(landing(st, h.to, here[0])[2]);
    return badge(h.to, String(i + 1), at, Math.sign(at[2]) * (Math.max(first, 0.06 + (here.length - 1) * apart) - before * apart));
  });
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
// `dish`: the field draws a rolling die gently toward the board's middle line.
export const diceWorld = st => ({ ds: S.DS, cr: S.CR, field: S.FIELD, dish: 60, solids: solids(), stacks: stacks(st) });
// Where a side's dice may come to rest: along the middle of the half on the roller's right (yours is your right half),
// between the ends of the points, so no checker ever has to land on one.
export const diceArea = side => {
  const m = 0.002, z = S.DS / 2 + 0.0265;
  return side === 0 ? [S.FX0 + m, S.FX1 - m, -z, z] : [-S.FX1 + m, -S.FX0 - m, -z, z];
};

// How far the table's middle is to the right of the board's: the board stands a little to the left, so the cup has room
// beside it.
export const ASIDE = 0.014;
// The cup: a wide leather one. `in0`, `in1`: its inside radius at the floor and at the mouth, `floor` how high its
// inside floor is; `rest`: where it stands, on the table by your right hand, past the board's end.
export const CUP = { r: 0.044, h: 0.072, floor: 0.008, in0: 0.0375, in1: 0.041, rest: [0.409, 0, 0.02] };
// How the bot's dice leave its hand: tossed from its side, over its rail, into its half (`n` dice).
export function tossSpec(n) {
  const a = [-0.155, 0.17, -0.45], b = [-0.195, 0.173, -0.453];
  return { from: n === 2 ? [a, b] : [[-0.175, 0.171, -0.45]], vel: [0.12, 0.3, 1.36], spread: [0.17, 0.14, 0.3], spin: 50 };
}
