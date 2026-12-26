// The secret door: how it moves, when one can walk through, and what holds it back. No browser APIs, so the unit tests can
// run it. Places in Blender axes (x east, y north, z up), metres; times in seconds.
//
// The red book tips out, a latch clicks, the whole case sinks back behind its frame and then slides behind the case beside
// it. It shuts the same way backwards, without the book.
export const TIP = { up: 0.32, stay: 0.42, down: 0.82 };
export const CLICK = 0.32;
export const SINK = [0.36, 1.02], GO = [0.96, 2.6], CLEAR = 0.55, LASTS = GO[1];

// From rest to rest, slow at both ends, as something heavy starts and stops.
const heavy = v => { const t = Math.min(1, Math.max(0, v)); return t * t * t * (t * (6 * t - 15) + 10); };
const share = ([from, to], t) => heavy((t - from) / (to - from));
// How far it has sunk back and gone aside at `t`, each 0 to 1; the book's tip, 0 to 1, as it opens.
export const stands = t => ({ sunk: share(SINK, t), gone: share(GO, t) });
export const tipped = t => heavy(t / TIP.up) * (1 - heavy((t - TIP.stay) / (TIP.down - TIP.stay)));
// One can walk through once enough of the way is clear: by the time anyone is there, all of it is.
export const isClear = t => stands(t).gone >= CLEAR;
// The board in the pocket's mouth: pushed in once the case has come over the `gap` between them, and back with it.
export const pushed = (gone, aside, gap) => Math.min(0, aside * gone + gap);

// What the prompt says and points at (tips.js): the red book, or the board beside the doorway once the book has gone with
// the case.
export const prompt = open => (open ? { label: 'Close the bookcase', tip: [0.5, -0.57, 1.08] } : { label: 'Pull the red book', tip: null });

// What the two walk grids leave out, the bookcase shut and open; the balcony's sliding door opens by itself.
export const OFF = { shut: n => n === 'slider_slide', open: n => n === 'slider_slide' || n === 'secret_door' };

// Whether the case has to wait for somebody at `p`: opening, for one in the range where it is about to go; shutting, for one
// anywhere in the doorway or behind it.
export function inItsWay(t, open, at, [x, y, z]) {
  if (open && isClear(t)) return false;
  return Math.abs(x - at[0]) < 0.62 && y > -1.15 && y < (open ? 0.35 : 0.66) && z > -0.5 && z < 2.1;
}

export function makeMotion() {
  let t = 0, rate = 0, book = 0, turned = false, waited = false;
  return {
    open: false,
    get t() { return t; },
    get k() { return t / LASTS; },
    get book() { return book; },
    get still() { return this.open ? t === LASTS : t === 0; },
    toggle() {
      this.open = !this.open;
      // From rest it starts at once, as its sound does; turned back on its way it slows down first.
      turned = t > 0 && t < LASTS; waited = false;
      if (!turned) rate = this.open ? 1 : -1;
    },
    tick(dt, held) {
      const want = held ? 0 : this.open ? 1 : -1;
      waited ||= held;
      if (turned || waited) rate += Math.sign(want - rate) * Math.min(Math.abs(want - rate), dt * 5);
      t = Math.min(LASTS, Math.max(0, t + rate * dt));
      book = this.open && !turned ? tipped(t) : Math.max(0, book - dt * 4);
    },
  };
}
