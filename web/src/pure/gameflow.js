// The games panel's cover flow without the page: where a key takes you, where each cover stands, and which covers to
// paint first.

export const clampAt = (i, n) => Math.max(0, Math.min(n - 1, i));

// The game a key moves to from `cur` of `n` (the ends stop, they do not wrap), or null for a key the flow leaves alone.
export function keyTo(cur, key, n) {
  const to = { ArrowLeft: cur - 1, ArrowRight: cur + 1, Home: 0, End: n - 1 }[key];
  return to === undefined ? null : clampAt(to, n);
}

// Where the cover `d` places from the chosen one stands: across by `x` per cent of a cover's width, back by `z` px,
// turned `turn` degrees to face the middle, `layer` its stacking order. More than five away it is hidden.
export function slot(d) {
  if (d === 0) return { x: 0, z: 40, turn: 0, layer: 100, shown: true };
  const a = Math.abs(d), s = Math.sign(d);
  return { x: s * (70 + (a - 1) * 22), z: -100 - a * 14, turn: -s * 55, layer: 100 - a, shown: a <= 5 };
}

// Every index of `n`, nearest `cur` first, the left one before the right at the same distance.
export const nearestFirst = (cur, n) => Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur) || a - b);
