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

// How much of the game's board shows over the house's own: a blink in the middle of the way. A frame that came too slowly
// for that (`slow`) shows all of it, so the two boards never stand there one through the other; it never goes back (`was`).
export const shows = (u, slow, was) => (u < 0.5 ? 0 : slow ? 1 : Math.max(was, Math.min(1, (u - 0.5) / 0.06)));
