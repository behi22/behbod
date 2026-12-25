// Where BH-22's parts turn when it stands, as blender/build_bh22.py built them (metres; x to its left, y up, z ahead; the
// leg on its left, the other is its mirror). The eyes, the antenna's bulb and the glass of tea on its head are measured
// from the dome.
export const JOINTS = { dome: 0.17, eye: [0, 0.075, 0.0725], tip: [0.066, 0.206, -0.01], hip: [0.062, 0.158, 0], cup: [-0.03, 0.1472, 0], knee: [0.064, 0.1025, -0.014], axle: [0.064, 0.045, 0.004], wheel: [0.083, 0.045, 0.004] };

// BH-22's moods show in its eyes: hearts when it is fond of someone, happy arcs when something good happens, x x when it
// is knocked about or loses. `colour` (linear, as bright as the eyes glow) is null where the eyes keep their colour.
export const MOODS = {
  love: { eyes: 'hearts', colour: [2.6, 0.55, 1.35], time: 3 },
  happy: { eyes: 'arcs', colour: null, time: 3.6 },
  dizzy: { eyes: 'x', colour: [2.6, 0.75, 0.3], time: 2.6 },
};

// The eye shapes as flat outlines, in metres about each eye's middle (x right, y up), sized to the round eyes they
// replace (1.7 cm wide, 2.6 cm tall).
export function heart(w = 0.024, n = 40) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = 16 * Math.sin(a) ** 3, y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
    pts.push([x * w / 34, (y + 2.5) * w / 34]);
  }
  return pts;
}
// A happy eye: an arch, open below.
export function arch(r = 0.012, t = 0.0045, n = 14) {
  const out = [], inn = [], a0 = 0.18, a1 = Math.PI - 0.18;
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * (i / n);
    out.push([Math.cos(a) * r, Math.sin(a) * r - r * 0.45]);
    inn.unshift([Math.cos(a) * (r - t), Math.sin(a) * (r - t) - r * 0.45]);
  }
  return out.concat(inn);
}
// An x: two bars, each as a four-corner outline.
export function cross(len = 0.024, t = 0.0055) {
  return [Math.PI / 4, -Math.PI / 4].map(a => {
    const c = Math.cos(a), s = Math.sin(a), hx = len / 2, hy = t / 2;
    return [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => [x * c - y * s, x * s + y * c]);
  });
}

// The rare hologram: once a visit at most, never on the first chat, then one chat in HOLO_ODDS. `force` is ?holo.
export const HOLO_ODDS = 8, HOLO_TIME = 6.5;
export const HOLO_TEXT = { head: 'A MESSAGE FROM BEHBOD', lines: ['Thanks for coming by.', 'Make yourself at home.'] };
export function holoNow({ talks, shown, roll, force = false }) {
  if (shown) return false;
  if (force) return true;
  return talks > 1 && roll < 1 / HOLO_ODDS;
}

// Its nudge to read the about page: once a visit, never once the page has been read, after a minute of me walking
// about the house with nothing open for the last NUDGE.calm seconds. Frames that stop (a game, the film, the about
// page itself, a hidden tab) count as busy. `say` is its bubble, `line` the lane's.
export const NUDGE = { walk: 60, calm: 10, say: 'psst!', line: 'Psst! Have you met Behbod yet? Read about him on the board by the front door.' };
export function makeNudge() {
  let walked = 0, calm = 0, last = -Infinity, told = false;
  return {
    // Once a frame: the clock and its step (seconds), whether I am out in the house with nothing open, and walking.
    tick(t, dt, free, walking) {
      calm = free && t - last < 0.5 ? calm + dt : 0;
      last = t;
      if (free && walking) walked += dt;
    },
    get due() { return !told && walked >= NUDGE.walk && calm >= NUDGE.calm; },
    done() { told = true; },
  };
}
