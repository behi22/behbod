// Petting: the way my hand goes over a pet, and what she does under it. Plain sums; who does what when is petting.js, the
// hand is drawn by pethands.js and her body by petfeel.js.
import { spring, springStep, critical } from './springs.js';

// Along her back from the crown of her head to her hips: these bones, and how far her fur is over each (metres).
export const BACK = {
  pishi: [['head', 0.043], ['neck1', 0.066], ['chest', 0.062], ['spine2', 0.053], ['spine1', 0.054], ['hips', 0.061]],
  jessi: [['head', 0.062], ['neck1', 0.082], ['chest', 0.074], ['spine2', 0.068], ['spine1', 0.066], ['hips', 0.066]],
};
// Where my hand lies on her when it is not stroking (0 the crown of her head, 1 her hips).
export const REST = 0.4;
// What each of them is petted as. `ahead`: how far before me she stands; `held`: how high my hand waits for her; `wide`:
// the floor she takes to either side; `leans`: how far she leans into it (radians). The ways: `clip`, what she plays
// meanwhile, and `lies`, how far into it my hand can go to her; `out`, how far that clip takes her to her left, and `takes`
// the circle of floor it needs, [to her left, radius]; `sides`, which way round she may stand (beside); `rubs`: to and
// fro across one place, not from her head to her hips; `rest`: where on her my hand waits; `span`: from where to where on her it
// goes (0 the crown of her head, 1 her hips), clear of Pishi's tail and of Jessi's bow; `numb`: her back does not answer.
export const PETS = {
  pishi: { ahead: 0.43, held: 0.4, wide: 0.07, leans: 0, ways: { strokes: { clip: 'petted', sides: [1, -1], rest: REST, span: [0.16, 0.88] } } },
  jessi: { ahead: 0.46, held: 0.52, wide: 0.1, leans: 0.1, ways: { strokes: { sides: [1, -1], rest: REST, span: [0.14, 0.86] }, belly: { clip: 'belly', lies: 2.15, out: 0.118, takes: [0.12, 0.3], sides: [1], rubs: true, rest: 0.71, span: [0, 1], numb: true } } },
};

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = k => { k = clamp(k); return k * k * (3 - 2 * k); };
const bell = (x, mid, wide) => smooth(1 - Math.abs(x - mid) / wide), toward = (from, to, dt, rate) => from + (to - from) * (1 - Math.exp(-dt * rate));

// Where she stands to be petted when I look along `way`: ahead of me, under my right hand, her side to me, her head to my
// left (`side` 1) or to my right (-1). `me` and the answer's `spot` are Blender places (x, y, z), headings as three has
// them (0 is south, a quarter turn is east). `on`: how far ahead.
export function beside(me, way, side, on = PETS.pishi.ahead) {
  const s = Math.sin(way), c = Math.cos(way), right = side > 0 ? 0.17 : 0.08;
  return { way, spot: [me[0] + on * s - right * c, me[1] - on * c - right * s, me[2]], face: way + 1.45 * side };
}
// To a pet `over` metres higher than I stand: on one knee, on both, or on my feet (pure/kneel.js); and how far down (0 to
// 1) that is, or my crouch where there is no room to kneel.
export const kneesTo = over => (over < 0.25 ? 'Floor' : over < 0.8 ? 'Seat' : null), crouchTo = over => clamp(1 - over / 0.95);

// How far my hand is lifted off her: on its way to `to`, the same whatever the frame rate, and never under `least`.
const STIFF = 900;
export const lifted = () => spring(STIFF, critical(STIFF));
export function lift(s, to, least, dt) {
  const was = s.x; springStep(s, to, dt);
  if (s.x < least) { s.x = least; s.v = dt ? (least - was) / dt : 0; }
  return s.x;
}

// My hand petting her for a while: `times` strokes from her head to her hips, back to her head in a bow through the air
// each time, and once a scratch behind her ears. No two the same. at(t): how far along her back, and how far up off her.
export function strokes(times, rand = Math.random) {
  const some = (a, b) => a + (b - a) * rand(), legs = [], scratch = Math.floor(some(0, times));
  let t = 0, from = REST;
  const go = (to, secs, up = 0, rub = 0) => { legs.push({ t, secs, from, to, up, rub }); t += secs; from = to; };
  for (let n = 0; n < times; n++) {
    go(some(0.03, 0.09), some(0.55, 0.75), 0.045);
    if (n === scratch) go(from, some(1.1, 1.6), 0, some(0.03, 0.045));
    go(some(0.84, 1), some(1.25, 1.8));
  }
  go(REST, 0.7, 0.03);
  return {
    secs: t,
    at(time) {
      const l = legs.findLast(g => time >= g.t);
      if (!l || time >= t) return { at: REST, up: 0 };
      const k = (time - l.t) / l.secs;
      return { at: l.from + (l.to - l.from) * smooth(k) + l.rub * Math.sin(time * 15) * smooth(Math.min(k, 1 - k) * 5), up: l.up * Math.sin(Math.PI * k) };
    },
  };
}

// My hand rubbing her belly: to and fro across her at `rest`, `times` times there and back, no two as far or as quick.
export function rubs(times, rest, rand = Math.random) {
  const legs = [], still = { at: rest, across: 0 };
  let t = 0, from = still;
  const go = (to, secs) => { legs.push({ t, secs, from, to }); t += secs; from = to; };
  for (let n = 0; n < times; n++) for (const way of [1, -1]) go({ at: rest + 0.03 * (rand() - 0.5), across: way * (0.02 + 0.012 * rand()) }, 0.6 + 0.2 * rand());
  go(still, 0.4);
  return { secs: t, at(time) { const l = time < t && legs.findLast(g => time >= g.t), { from: a, to: b } = l || { from: still, to: still }, k = l ? smooth((time - l.t) / l.secs) : 0; return { at: a.at + (b.at - a.at) * k, across: a.across + (b.across - a.across) * k, up: 0 }; } };
}

// What she does under a hand, a little behind it: step(dt, along, near) with how far along her back the palm is and how
// near (1 on her fur, 0 away from her). All shares of 0 to 1, but `tilt` (radians, her head to one side):
//   head: pushed up into the palm; chin: raised as it slides off down her neck; ears: turned out; lids: shut to a slit;
//   back: risen under it, highest at `peak` along her back; rump: her hips up as it gets there; tail: its end curled;
//   lean: her weight against it, slowly.
// `since`: seconds since the hand left her.
export function makeFelt(rand = Math.random) {
  const f = { head: 0, chin: 0, tilt: 0, ears: 0, lids: 0, back: 0, peak: REST, rump: 0, tail: 0, lean: 0, since: 99 };
  let side = rand() < 0.5 ? -1 : 1, most = 0.25, pushed = false;
  f.step = (dt, along, near) => {
    // Each time the hand comes to her head again she leans into it another way.
    const onHead = near * bell(along, 0.02, 0.34);
    if (onHead > 0.4 && !pushed) { pushed = true; if (rand() < 0.7) side = -side; most = 0.14 + 0.2 * rand(); } else if (onHead < 0.1) pushed = false;
    f.head = toward(f.head, onHead, dt, 7);
    f.chin = toward(f.chin, near * bell(along, 0.3, 0.26), dt, 6);
    f.tilt = toward(f.tilt, side * most * onHead, dt, 4);
    f.ears = toward(f.ears, near, dt, 5);
    f.lids = toward(f.lids, near > 0.35 ? 1 : 0, dt, near > 0.35 ? 5 : 2.2);
    f.peak = toward(f.peak, along, dt, 6);
    f.back = toward(f.back, near * smooth((along - 0.2) / 0.2), dt, 6);
    f.rump = toward(f.rump, near * smooth((along - 0.5) / 0.4), dt, 5);
    f.tail = toward(f.tail, near, dt, 2);
    f.lean = toward(f.lean, near, dt, 1.6);
    f.since = near > 0.35 ? 0 : f.since + dt;
    return f;
  };
  return f;
}
// How high her back is raised at `x` along it.
export const raised = (f, x) => 0.018 * f.back * bell(x, f.peak, 0.45) + 0.022 * f.rump * smooth((x - 0.35) / 0.65);

// To a pet `over` metres higher than I stand: how far I bend at most, the less the higher, or my face would be in hers;
// and how far I turn my right shoulder to her, or my arm would be too short up there.
export const bendTo = over => 0.95 - 0.65 * smooth((over - 0.6) / 0.5), shoulderTo = over => 0.6 * smooth((over - 0.6) / 0.5);
// The part of her back my hand goes over, from here to there: the longest my arm gets to, `shorts` being how much too short
// it is (metres) for places evenly along her back; the nearest of them if it gets to none. Up to `NEAR` short is still near
// enough: the last of its reach my arm only nears (`eased`).
const NEAR = 0.03;
export function span(shorts) {
  let from = 0, best = [0, -1];
  shorts.forEach((s, i) => { if (s > NEAR) from = i + 1; else if (i - from > best[1] - best[0]) best = [from, i]; });
  if (best[1] < 0) { const i = shorts.indexOf(Math.min(...shorts)); best = [i, i]; }
  return best.map(i => i / (shorts.length - 1));
}
// How far my back must bend (radians, `most` at most) for my hand to get to `goal`, and how much too short my arm still is
// then, my elbow never quite straight (`EASY` of its length): `long`, my arm from the shoulder to the wrist; `spine`: [[place, its share of the bend], ...] from its foot up;
// `axis`: the way across me.
export const EASY = 0.94;
export function leanFor(shoulder, goal, long, spine, axis, most = 0.95) {
  let best = 0, near = Infinity;
  for (let lean = 0; lean <= most; lean += 0.025) {
    let p = shoulder;
    for (let i = spine.length - 1; i >= 0; i--) p = turned(p, spine[i][0], axis, lean * spine[i][1]);
    const far = Math.hypot(p[0] - goal[0], p[1] - goal[1], p[2] - goal[2]);
    if (far <= long * EASY) return { lean, short: 0 };
    if (far < near) { near = far; best = lean; }
  }
  return { lean: best, short: near - long * EASY };
}
// How far my hand goes for a goal `far` from my shoulder: as far, but for the last of my arm's reach (`long`), which it only nears.
export function eased(far, long) { const from = EASY * long, left = 0.045 * long; return far <= from ? far : from + left * (1 - Math.exp((from - far) / left)); }
// p turned about the line through `o` along the unit vector `n`.
function turned(p, o, n, angle) {
  const v = p.map((x, i) => x - o[i]), c = Math.cos(angle), s = Math.sin(angle), d = (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) * (1 - c);
  return [0, 1, 2].map(i => { const j = (i + 1) % 3, k = (i + 2) % 3; return o[i] + v[i] * c + (n[j] * v[k] - n[k] * v[j]) * s + n[i] * d; });
}
