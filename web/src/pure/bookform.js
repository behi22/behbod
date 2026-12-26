// The bound books' measures, in widths of the board: the same ones they were bound and photographed with (blender/songbooks/
// book.json), so a cover put back in its place falls on the picture to the dot.
export const FORM = { h: 1.4145, board: 0.03, pages: 0.125, yaw: 24, tilt: 15, open: 41, far: 11, wide: 1.36, tall: 1.72, midx: 0.45 };
// What is left round a cover that lies flat, for its ribbon and its edges; the floor's shadow is wider than the book.
export const ROUND = { side: 0.02, head: 0.05, foot: 0.02, floor: 2.4 };
export const SETS = ['cloth', 'lacquer'];

// The book a song is bound in; the plain one stands on the piano's screen while no song is chosen.
export const bindingOf = id => id || 'plain';
// Whether a book's name is too fine to read in the row of small ones, so that it has a small cover of its own there.
export const ownSmall = (set, id) => !!id && (set !== 'cloth' || ['clair-de-lune', 'daylight'].includes(id));
// How wide a board is kept, in dots: a third more than it is shown, on a phone twice, never more than its picture has.
export const keptAt = (phone, dpr) => (phone ? 460 : Math.min(760, Math.round(470 * Math.max(1, dpr) * 1.35)));
