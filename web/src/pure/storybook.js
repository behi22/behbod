// The storybook's rules, with no page: what BH-22 remembers, which story it recommends, and which file a painting is.

// Kept as { at: { id, part } or null, done: [ids in the order finished] }; anything unknown or out of range is dropped.
// `at` is where a story read with BH-22 was left; the reading chair in the library never sets it.
export function readShelf(raw, tales) {
  let v = null;
  try { v = JSON.parse(raw || 'null'); } catch (e) { v = null; }
  const has = id => tales.some(t => t.id === id);
  const done = Array.isArray(v?.done) ? [...new Set(v.done.filter(id => typeof id === 'string' && has(id)))] : [];
  const tale = v?.at && tales.find(t => t.id === v.at.id);
  const part = tale && Number.isInteger(v.at.part) ? Math.min(Math.max(0, v.at.part), tale.parts.length - 1) : 0;
  return { at: tale ? { id: tale.id, part } : null, done };
}
export const writeShelf = s => JSON.stringify({ at: s.at, done: s.done });
export const leftAt = (shelf, id, part) => ({ at: { id, part }, done: shelf.done });
// A story read to its end counts once, and there is nothing left to go back to in it.
export const finished = (shelf, id) => ({ at: shelf.at?.id === id ? null : shelf.at, done: shelf.done.includes(id) ? shelf.done : [...shelf.done, id] });
export const allHeard = (shelf, tales) => tales.every(t => shelf.done.includes(t.id));

// The next story after `after` in the book's order that has not been heard, or simply the next one once all have been.
export function nextTale(shelf, tales, after = shelf.done.at(-1)) {
  const from = tales.findIndex(t => t.id === after);
  for (let k = 1; k <= tales.length; k++) {
    const t = tales[(from + k) % tales.length];
    if (t.id !== after && !shelf.done.includes(t.id)) return t.id;
  }
  return tales[(from + 1) % tales.length].id;
}

// Each painting comes in three sizes, the long side in pixels; `px` is how many the screen can use.
const DIR = 'assets/shah/tales/';
export const picFile = (pic, px) => `${DIR}${pic.id}${px <= 415 ? '-t' : px <= 1120 ? '-m' : ''}.webp`;
export const picOf = (pics, story, part) => pics.find(p => p.story === story && p.part === part) || null;
