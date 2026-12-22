// What my feet are on, and the recorded step that answers it. Blender's axes, as in world.json: x, north, height.
export const FLOORS = ['wood', 'rug', 'stair', 'deck', 'stone'];
// Each floor's file: this many steps, one every GAP seconds.
export const TAKES = 8, GAP = 0.4;

// The stairs up to the mezzanine; the terrace's planks; the range behind the bookcase; the rugs; everything else is wood.
const STAIRS = { x: [0, 1.5], north: [4.6, 8.4] }, DECK = 15.1, RANGE = -0.25;
export function floorUnder(x, north, z, rugs = []) {
  if (north > DECK) return 'deck';
  if (north < RANGE) return 'stone';
  if (x > STAIRS.x[0] && x < STAIRS.x[1] && north > STAIRS.north[0] && north < STAIRS.north[1] && z > 0.15) return 'stair';
  for (const g of rugs) {
    const hx = (g.max[0] - g.min[0]) / 2, hn = (g.max[1] - g.min[1]) / 2, dx = Math.abs(x - g.min[0] - hx), dn = Math.abs(north - g.min[1] - hn);
    // A round rug has a radius, a mat has corners, as in collide.js.
    if (Math.abs(z - g.z) < 0.15 && (g.r ? Math.hypot(dx, dn) < g.r : dx < hx && dn < hn)) return 'rug';
  }
  return 'wood';
}

// Where in the stride each foot is heard, a breath before it lands: every pace's clip has the left heel at its start and
// the right one halfway.
export const LANDS = [0.98, 0.48];

// How loud one walked step is on each floor, in LUFS as a moment of 0.4 s, and what the pace adds in dB. The rug is the
// softest. The files are all at FILE.
export const FILE = -30;
const LOUD = { wood: -47, rug: -52, stair: -46, deck: -47, stone: -47 };
export const stepLoud = (floor, speed) => LOUD[floor] + (speed < 1.5 ? -6 : speed < 2.6 ? 0 : speed < 4.5 ? 2.5 : 4);

// Any take but the last two, so no step is the same as the one before it or as that foot's last.
export function nextTake(last, random = Math.random) {
  const free = [...Array(TAKES).keys()].filter(i => !last.includes(i));
  return free[Math.min(free.length - 1, Math.floor(random() * free.length))];
}

// Where each step begins in its file, in seconds: browsers disagree by some milliseconds on where an MP3 starts, so its
// first sound is looked for.
export function takeStarts(data, sr) {
  const slot = GAP * sr;
  return Array.from({ length: TAKES }, (_, i) => {
    const a = Math.max(0, Math.round((i - 0.05) * slot)), z = Math.min(data.length, Math.round((i + 0.6) * slot));
    let top = 0, k = a;
    for (let j = a; j < z; j++) top = Math.max(top, Math.abs(data[j]));
    while (k < z && Math.abs(data[k]) < top * 0.06) k++;
    return Math.max(0, k / sr - 0.004);
  });
}
