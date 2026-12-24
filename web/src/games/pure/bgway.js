// The way in: the house's camera goes round the table, the shorter way, from wherever a visitor stood to your seat, and
// stays on the balcony. Places are [x, y, z] from the table's middle in the board's axes, x towards the water.
export const ease = u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
// How far behind the table's middle the camera may go: the balcony's glass wall is just past it.
export const WALL = 1.38;

export const turnTo = (p0, p1) => { const d = Math.atan2(p1[0], p1[2]) - Math.atan2(p0[0], p0[2]); return Math.atan2(Math.sin(d), Math.cos(d)); };

export function wayIn(p0, p1, u) {
  const s = ease(u), a = Math.atan2(p0[0], p0[2]) + turnTo(p0, p1) * s, r0 = Math.hypot(p0[0], p0[2]);
  const far = r0 + (Math.hypot(p1[0], p1[2]) - r0) * s, x = Math.sin(a) * far, end = Math.min(-WALL, p0[0]), k = 0.4 * s;
  // Eased along the wall, never into it.
  return [x < end + k ? end + k * Math.exp((x - end - k) / k) : x, p0[1] + (p1[1] - p0[1]) * s, Math.cos(a) * far];
}

// How much of the game's board shows over the house's own, `dt` seconds after it was `was`: from the middle of the way on, or
// as soon as it is ready after that, it is there in a blink. A frame that came too slowly for a blink shows all of it, so
// the two boards never stand there one through the other; it never goes back.
export const shows = (u, dt, was) => (u < 0.5 ? 0 : dt > 0.05 ? 1 : Math.min(1, was + dt / 0.11));

// From how near a table (metres) its game is made ready, how far off and for how long (ms) it is kept, and whether the
// board is made there too (`make`) or only its files fetched. A phone would rather not fetch and keep what it may never
// show, so only right beside the table; and one with little memory (`memory` in GB, where the browser says it) makes the
// board, some 85 MB of it, only once it is pressed.
export const aheadOn = ({ phone, memory }) => (phone ? { near: 4, away: 7, linger: 15000, make: !(memory <= 4) } : { near: 9, away: 13, linger: 30000, make: true });

// Whether a table's game should be made ready or given back, told once each: `far` how far off one is, `now` in ms, `open`
// that it is being played, which makes it ready too. Made ready within `near` metres, given back after `linger` ms
// beyond `away`.
export function nearTable({ near, away, linger }) {
  let ready = false, left = null;
  return (far, now, open = false) => {
    if (open) { ready = true; left = null; return null; }
    if (far < near) { left = null; if (ready) return null; ready = true; return 'ready'; }
    if (!ready || far < away) { left = null; return null; }
    left ??= now;
    if (now - left < linger) return null;
    ready = false; left = null;
    return 'back';
  };
}
