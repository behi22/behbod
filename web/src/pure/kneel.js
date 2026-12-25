// Going down on my knees to a pet: where my hips, my feet and my knees are on the way, `k` from standing (0) to down (1).
// Metres from between my feet, [to my left, up, ahead]. My right knee goes down where I stand, the ball of that foot
// staying where it is; on the floor I sit back on its heel, my left knee up; before a seat my left foot follows and I
// stand on both knees. Where there is no room for that both my feet stay and my knees only bend.
export const FAMILIES = { Floor: { secs: 1.15, hips: [0.01, 0.28, -0.115], pelvis: 0.2, back: 0.22 }, Seat: { secs: 1.5, hips: [0, 0.415, 0.065], pelvis: 0.08, back: 0.14 }, Bend: { secs: 0.8, hips: [0, 0.6, -0.19], pelvis: 0.4, back: 0.2 } };
// How I stand (the first frame of Idle_Loop): my hips, and from my ankles to the balls of my feet.
const HIPS = [0, 0.817, -0.073], FOOT = 0.144, LEFT = { ankle: [0.211, 0.075, 0.083], ball: [0.198, 0.02, 0.21] }, RIGHT = { ankle: [-0.165, 0.082, -0.303], ball: [-0.254, 0.018, -0.21] };
// A foot on its bent toes, the heel up: from its ball to its ankle.
const UP = [0.02, 0.137, -0.04];

const clamp = v => Math.min(1, Math.max(0, v)), smooth = k => { k = clamp(k); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const minus = (a, b) => a.map((v, i) => v - b[i]), unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
// The ankle over a ball that stays, the heel raised by `k`.
const rolled = (foot, ball, k) => unit(mix(unit(minus(foot.ankle, foot.ball)), unit(UP), k)).map((v, i) => ball[i] + v * FOOT);

// Where my knees, shins and feet are on the floor then, [to my left, ahead]: what must be free.
export const LEGS = { Bend: [], Floor: [[0.2, 0.26], [0.2, 0.1], [-0.2, 0.18], [-0.23, 0], [-0.24, -0.28]], Seat: [-0.23, 0.23].flatMap(x => [0.18, 0, -0.15, -0.3].map(z => [x, z])) };

// The knees asked of me by a pet (`hers`, creatures.hands): turned to her first, then down on them; and up again only once
// my hand is off her (`out`: it is not yet; `last`: the knees I am on), unless I walk off. How far I crouch for her: not
// at all where I kneel, or I would duck, rise and then go down.
export const kneesFor = (hers, { knelt, facing, off, out, last }) => (hers ? (knelt || Math.cos(hers.way - facing) > 0.99 ? hers.knees : null) : !off && knelt && out ? last : null);
export const crouchFor = hers => (hers?.knees ? 0 : hers?.low || 0);

export function kneelAt(k, family) {
  const F = FAMILIES[family], both = family === 'Seat', down = smooth(both ? k / 0.62 : k), roll = family === 'Bend' ? 0 : smooth(both ? k / 0.45 : k / 0.8);
  const right = { ball: RIGHT.ball, ankle: rolled(RIGHT, RIGHT.ball, roll), knee: [-0.1, -0.3, 1], toes: roll };
  const left = { ball: LEFT.ball, ankle: LEFT.ankle, knee: [0.32, 0.25, 1], toes: 0 };
  if (both) {
    const s = smooth((k - 0.5) / 0.45), lift = 0.05 * Math.sin(Math.PI * s);
    left.ball = mix(LEFT.ball, [0.2, 0.018, -0.24], s).map((v, i) => (i === 1 ? v + lift : v));
    left.ankle = rolled(LEFT, left.ball, smooth(s * 1.6)); left.knee = mix(left.knee, [0.1, -0.3, 1], s); left.toes = smooth(s * 1.6);
  }
  // Bent forward a little more on the way than at the end, to keep my weight over my feet.
  const over = 0.16 * Math.sin(Math.PI * clamp(both ? k / 0.7 : k));
  return { hips: mix(HIPS, F.hips, down), pelvis: F.pelvis * down + over * 0.4, back: F.back * down + over * 0.6, left, right };
}
