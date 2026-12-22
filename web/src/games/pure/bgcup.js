// Your roll, from the cup: it is shaken with its mouth toward you, the dice tumbling about inside, drawn back, and
// swung over so they pour out and run across your half of the board. The cup's path is drawn by hand; the dice are
// simulated all the way through it (bgdice.js), so what rattles in the cup is what lands on the board.
import { qmul, qrot, qslerp, rng, add, simulate, landedWell } from './bgdice.js';
import { CUP } from './bglayout.js';

const X = a => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], Y = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)], Z = a => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
const clamp = u => Math.min(1, Math.max(0, u)), smooth = u => { const k = clamp(u); return k * k * (3 - 2 * k); };
const mix = (a, b, u) => a + (b - a) * u;

// How it is held as it is shaken, for each way of seeing the board: where its middle is, and how far its mouth leans
// toward the eye, in radians: toward you from your seat, toward the board's end when seen from over it.
export const HOLD = { seat: { at: [0.165, 0.185, 0.2], lean: [0, 0.62] }, top: { at: [0.165, 0.17, 0.1], lean: [0.38, 0.1] } };
// The shake, the draw back, the swing over and the hold at its end, in seconds (whole 60ths).
export const TIME = { shake: 57 / 60, draw: 11 / 60, swing: 14 / 60, hold: 8 / 60 };
const TIP = -1.95;

// Where a die sits in the resting cup, in the cup's own space ([x, y, z, turn]): two side by side, or one alone, toward
// its far side, where you see them over the near rim.
export function nest(n, ds) {
  const y = CUP.floor + ds / 2, d = ds * 0.51;
  return n === 2 ? [[-d, y, -0.004, ...Y(0.03)], [d, y, -0.005, ...Y(-0.05)]] : [[0, y, -0.01, ...Y(0.4)]];
}

// The cup's path from the start of the shake: t => [x, y, z, turn] of its foot. `hold` as above; `way`: which way round
// it is shaken (1 or -1), `rate`: how many times a second, `phase`: from where in the round; `aim`: how far across the
// pour goes, `power`: how hard.
export function cupPath({ hold = HOLD.seat, way = 1, rate = 4.2, phase = 0, aim = 0, power = 1 } = {}) {
  const { shake, draw, swing } = TIME, { at: over, lean: [lx, lz] } = hold;
  const back = [over[0] - aim * 0.3, 0.165, over[2] * 0.4 + 0.155], out = [over[0] + aim, 0.125, back[2] - 0.13 * power];
  return t => {
    const e = smooth(t / 0.14) * (1 - smooth((t - shake + 0.12) / 0.16)), a = (2 * Math.PI * rate * t + phase) * way;
    const u = smooth((t - shake) / draw), s = smooth((t - shake - draw) / swing);
    // Its middle: round and up and down as it is shaken, back and down a little, then forward as it tips.
    const c = [0, 1, 2].map(k => mix(mix(over[k], back[k], u), out[k], s));
    c[0] += 0.02 * e * Math.sin(a); c[1] += 0.013 * e * Math.sin(2 * a + 0.6); c[2] += 0.015 * e * Math.cos(a);
    const x = mix(lz + 0.3 * u, TIP, s) + 0.17 * e * Math.sin(a + 0.8), z = -lx * (1 - s) + 0.2 * e * Math.cos(a), q = qmul(qmul(Z(z), X(x)), Y(0.5 * way * Math.sin(1.9 * t)));
    return [...add(c, qrot(q, [0, -CUP.h / 2, 0])), ...q];
  };
}

// The cup carried between where it stands (`low`) and where it is held (`high`), u from 0 to 1: up from the table first,
// then across, so it never touches the board's edge; run from 1 to 0 it is set down again.
export function carry(low, high, u) {
  const up = smooth(u / 0.65), over = smooth((u - 0.25) / 0.75);
  return [mix(low[0], high[0], over), mix(low[1], high[1], up) + 0.02 * Math.sin(Math.PI * up), mix(low[2], high[2], over), ...qslerp(low.slice(3), high.slice(3), over)];
}

// A whole roll that lands well: `frames` (a pose per die) and `cup` (its pose) every 1/60 s from the start of the shake
// to both dice at rest; the cup's list ends when the pour does. One shake, then the pour tried again and again, a
// little harder or softer and more to one side, until the dice land; null when `budget` ms run out first.
export function findPour(world, area, n, { hold = HOLD.seat, seed = 1, budget = 1500, now = () => performance.now() } = {}) {
  const r = rng(seed), t0 = now(), { shake } = TIME, total = shake + TIME.draw + TIME.swing + TIME.hold;
  for (let tries = 1; now() - t0 < budget;) {
    const hand = { hold, way: r() < 0.5 ? 1 : -1, rate: 3.9 + r() * 0.6, phase: r() * 2 * Math.PI }, shape = CUP, first = cupPath(hand);
    const [x0, y0, z0, ...q0] = first(0), foot = [x0, y0, z0];
    const dice = nest(n, world.ds).map(([x, y, z, ...q]) => ({ x: add(foot, qrot(q0, [x, y, z])), q: qmul(q0, q), v: [0, 0, 0], w: [0, 0, 0], cup: true }));
    const shaken = simulate(dice, world, { until: shake, cup: { shape, at: first, lid: Infinity } });
    for (let k = 0; k < 12 && now() - t0 < budget; k++, tries++) {
      const at = cupPath({ ...hand, aim: (r() - 0.5) * 0.08, power: 0.6 + r() * 0.4 });
      const bodies = dice.map(b => ({ x: b.x.slice(), q: b.q.slice(), v: b.v.slice(), w: b.w.slice(), cup: true }));
      const poured = simulate(bodies, world, { from: shake, until: shake + 2.6, cup: { shape, at, lid: shake + TIME.draw } });
      if (bodies.some(b => b.cup) || !landedWell(bodies, poured, world, area)) continue;
      const cup = Array.from({ length: Math.round(total * 60) + 1 }, (_, i) => at(i / 60));
      return { frames: [...shaken, ...poured], cup, tries };
    }
  }
  return null;
}
