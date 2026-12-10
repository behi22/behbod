// The match's screens worked out without a page: the loading screen's bar and what it says as it goes, and a goal's
// facts for its lower third.

// The loading screen is up at least MIN_UP seconds, so even a quick load shows it; once the match is built its bar
// fills in at least FINISH seconds.
export const MIN_UP = 5, FINISH = 0.6;
// Before it is built the bar moves at an even PACE at most, picking up speed at ACCEL, heading for LEAD past the build
// (never past HOLD) and slowing as it nears it over TAU; it never stops, creeping on toward TOP at CREEP of the way left
// each second however long the build takes.
const PACE = 0.2, ACCEL = 0.8, LEAD = 0.3, HOLD = 0.9, TAU = 0.5, CREEP = 0.06, TOP = 0.985;

// The bar from now on as [seconds from now, fill] points to be played straight through, the fill linear between them.
// From `v` moving at `s` a second; `built` (0 to 1) how far the match's build has got, `done` once it is built, and
// `up` the seconds the screen has been up. Built, it fills smoothly from where it is and at its speed, landing at full
// (and still) once the screen has been up MIN_UP seconds, or in FINISH seconds when that is later.
export function barPlan({ v, s = 0, built, done, up }) {
  if (done) {
    const d = Math.max(FINISH, MIN_UP - up), m = Math.min(Math.max(0, s) * d, 3 * (1 - v));
    return Array.from({ length: 25 }, (_, i) => {
      const x = i / 24;
      return [d * x, Math.min(1, v + (1 - v) * (3 * x * x - 2 * x ** 3) + m * (x - 2 * x * x + x ** 3))];
    });
  }
  const cap = Math.min(HOLD, built + LEAD), dt = 0.05, out = [[0, v]];
  let p = v, speed = Math.max(0, s);
  for (let i = 1; i <= 1200; i++) {
    const want = Math.min(PACE, Math.max((cap - p) / TAU, CREEP * (TOP - p)));
    speed = Math.max(CREEP * (TOP - p), Math.min(want, speed + ACCEL * dt));
    p = Math.min(TOP, p + speed * dt);
    const t = i * dt;
    if ((t <= 2 && i % 2 === 0) || (t <= 10 && i % 10 === 0) || i % 40 === 0) out.push([+t.toFixed(2), p]);
  }
  return out;
}

// Where a plan has the bar `t` seconds in, and how fast it is moving there.
export function barAt(plan, t) {
  const i = plan.findIndex(([at]) => at > t);
  if (i < 0) return { v: plan.at(-1)[1], s: 0 };
  if (i === 0) return { v: plan[0][1], s: 0 };
  const [a, va] = plan[i - 1], [b, vb] = plan[i], s = (vb - va) / (b - a);
  return { v: va + s * (t - a), s };
}

// The loading screen's line at `v` of the way: the ground is built, the players come out and are dressed, then the
// referees; the save of the week builds the ground in its first 80% and finds the save in the rest.
const STEPS = [[0.3, 'Lights on'], [0.55, 'Teams out'], [0.95, 'Kits on'], [Infinity, 'Referees out']];
export function loadStep(v, replay = false) {
  if (v >= 1) return replay ? 'Ready' : 'Kick off';
  if (replay && v >= 0.8) return "Finding this week's save";
  return STEPS.find(([until]) => v < until * (replay ? 0.8 : 1))[1];
}

// A goal as its lower third tells it: what it was, the scorer's number and side, the minute, the assist, the strike's
// speed in km/h and its distance in metres (none for a ball that was not struck from anywhere).
export function goalCard(e) {
  const by = e.by;
  return {
    kind: e.own ? 'OWN GOAL' : e.penalty ? 'PENALTY' : 'GOAL', team: e.team, num: by ? by.num : null, side: by ? (by.team ? 'BOTS' : 'BEHI FC') : null,
    minute: e.minute, assist: e.assist ? e.assist.num : null, kmh: Math.round(e.speed * 3.6), metres: e.distance == null ? null : Math.round(e.distance),
  };
}
