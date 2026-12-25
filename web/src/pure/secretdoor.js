// The secret door: how it moves, when one can walk through, and what holds it back. No browser APIs, so the unit tests can
// run it. Places in Blender axes (x east, y north, z up), metres; times in seconds.
//
// The red book tips out, a latch clicks, the whole case sinks back behind its frame and then goes its way: `a` swings into
// the range, `b` slides behind the case beside it. It shuts the same way backwards, without the book.
export const TIP = { up: 0.32, stay: 0.42, down: 0.82 };
export const CLICK = 0.32;
const WAYS = {
  a: { sink: [0.36, 0.86], go: [0.78, 2.5], clear: 0.62 },
  b: { sink: [0.36, 1.02], go: [0.96, 2.6], clear: 0.55 },
};
export const lasts = way => WAYS[way].go[1];
export const parts = way => WAYS[way];

// From rest to rest, slow at both ends, as something heavy starts and stops.
const heavy = v => { const t = Math.min(1, Math.max(0, v)); return t * t * t * (t * (6 * t - 15) + 10); };
const share = ([from, to], t) => heavy((t - from) / (to - from));
// How far it has sunk back and gone its way at `t`, each 0 to 1; the book's tip, 0 to 1, as it opens.
export const stands = (way, t) => ({ sunk: share(WAYS[way].sink, t), gone: share(WAYS[way].go, t) });
export const tipped = t => heavy(t / TIP.up) * (1 - heavy((t - TIP.stay) / (TIP.down - TIP.stay)));
// One can walk through once enough of the way is clear: by the time anyone is there, all of it is.
export const isClear = (way, t) => stands(way, t).gone >= WAYS[way].clear;

// What the prompt says and points at (tips.js): the red book, or the board beside the doorway once the book has gone with
// the case.
export const prompt = open => (open ? { label: 'Close the bookcase', tip: [0.5, -0.57, 1.08] } : { label: 'Pull the red book', tip: null });

// The world file holds both ways while he has not picked: the page keeps one, with what stands in the way only then.
export function pickWay(meta, asked) {
  const d = meta.doors.find(x => x.id === 'secret');
  if (!d?.ways) return null;
  d.way = Object.hasOwn(d.ways, asked ?? '') ? asked : 'b';
  const solid = Object.entries(d.ways).filter(([k, w]) => k !== d.way && w.solid).map(([, w]) => w.solid);
  meta.colliders = meta.colliders.filter(c => !solid.includes(c.name));
  return d.way;
}

// What the two walk grids leave out, the bookcase shut and open; the balcony's sliding door opens by itself.
export const OFF = { shut: n => n === 'slider_slide' || n === 'secret_leaf', open: n => n === 'slider_slide' || n === 'secret_door' };

// Whether the case has to wait for somebody at `p`: opening, for one in the range where it is about to go; shutting, for one
// anywhere in the doorway or behind it.
export function inItsWay(way, t, open, at, [x, y, z]) {
  if (open && isClear(way, t)) return false;
  return Math.abs(x - at[0]) < 0.62 && y > -1.15 && y < (open ? 0.35 : 0.66) && z > -0.5 && z < 2.1;
}

export function makeMotion(way) {
  const end = lasts(way);
  let t = 0, rate = 0, book = 0, turned = false, waited = false;
  return {
    open: false,
    get t() { return t; },
    get k() { return t / end; },
    get book() { return book; },
    get still() { return this.open ? t === end : t === 0; },
    toggle() {
      this.open = !this.open;
      // From rest it starts at once, as its sound does; turned back on its way it slows down first.
      turned = t > 0 && t < end; waited = false;
      if (!turned) rate = this.open ? 1 : -1;
    },
    tick(dt, held) {
      const want = held ? 0 : this.open ? 1 : -1;
      waited ||= held;
      if (turned || waited) rate += Math.sign(want - rate) * Math.min(Math.abs(want - rate), dt * 5);
      t = Math.min(end, Math.max(0, t + rate * dt));
      book = this.open && !turned ? tipped(t) : Math.max(0, book - dt * 4);
    },
  };
}
