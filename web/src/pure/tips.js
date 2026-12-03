// Where the prompt points for each thing you can use: the thing itself, as an offset from the spot where you stand to
// use it, in the house's axes (x east, y north, z up, metres). The build places each spot a set way from its thing,
// so the offset holds wherever the thing is moved. Big wall screens point a little below their top edge, so the
// prompt stays in view.
export const TIPS = {
  desk: [1.98, 0, 1.41], printer: [0.94, -0.6, 1.65], claude: [0, -0.87, 1.85], board: [0, -1.15, 1.8], arcade: [-0.77, 0, 1.5],
  tv: [-2.55, -0.8, 2.3], holochess: [0, 0.85, 0.46], console: [-0.9, 0.3, 1.15], vader: [-0.77, -0.06, 1.48],
  records: [-0.04, 0.9, 0.72], crate: [0, 0.75, 0.4], albums: [1.07, 0, 2], wall: [1.06, 0, 1.8], tea: [0.57, -1.02, 1.02],
  mailbox: [0, -0.63, 1.17], holiday: [-0.97, 0, 1.76], about: [0.7, 0, 1.84], resume: [0.73, 0, 1.33], guestbook: [-0.62, -0.05, 1.05],
  secret: [0.16, -0.69, 1.23], penalties: [1.95, 0, 0.62], bh22: [-1, 0, 0.5], book: [0, -0.75, 1.12], trophies: [0, -0.64, 1.3],
  wardrobe: [0, -0.72, 1.4], mirror: [0, -1.14, 1.6], unlocks: [0, 0.85, 1.31], collection: [0, -0.64, 1.75],
  telescope: [-0.02, 1, 1.56], backgammon: [0, 0.95, 0.8], projects: [-1.87, -0.78, 2.02], video0: [1.26, 0, 1.9],
  range: [0, -0.5, 1.1], loadout: [-0.96, 0, 1.6], secret_room: [0.87, 0, 1.9],
};
// Above a seat's cushion, and above the animals and the ball, which move.
export const SIT = 0.35;
export const HEIGHT = { bh22: 0.7, pishi: 0.4, jessi: 0.65 };
export const BALL = 0.35;

// The point to aim at, in three's axes (x east, y up, z south), or null when the thing has no point of its own here.
// A thing made in code can give its point outright (`mark`, three's axes) or as an offset (`tip`, like the table).
export function tipFor(it) {
  if (!it) return null;
  if (it.mark) return it.mark;
  if (it.seat) return { x: it.seat[0], y: it.seat[2] + SIT, z: -it.seat[1] };
  if (!it.at && Object.hasOwn(HEIGHT, it.id)) return { x: it.x, y: it.y + HEIGHT[it.id], z: it.z };
  if (it.moving) return { x: it.x, y: it.y + BALL, z: it.z };
  const t = it.tip || (Object.hasOwn(TIPS, it.id) ? TIPS[it.id] : null);
  return t ? { x: it.x + t[0], y: it.y + t[2], z: it.z - t[1] } : null;
}
