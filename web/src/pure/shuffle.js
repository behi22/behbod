// Which song comes after which when the piano is left playing: every one of them once before any comes again, in an order of
// its own each time round, and never the same one twice in a row. `rnd`: 0 up to 1.
export function makeShuffle(ids, rnd = Math.random) {
  const mix = () => { const a = [...ids]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  let bag = mix();
  return {
    after(id) {
      bag = bag.filter(b => b !== id);
      if (!bag.length) { bag = mix(); if (bag.at(-1) === id) bag.unshift(bag.pop()); }
      return bag.pop() ?? id;
    },
  };
}
