// The light in a ceiling fitting's cup, in metres and linear light. The cup lies a millimetre inside the baked
// baffle (blender/zones/ceiling.py): from its mouth up to the lens, each ring [height over the ceiling, radius, glow].
// The glow is a hint at the mouth and over white by the lens, so from the side, where the cup hides the lens, the
// fitting still looks lit.
const MOUTH = 0.0065, LENS = 0.0935, RINGS = 7;
export const CUP = Array.from({ length: RINGS }, (_, i) => {
  const u = i / (RINGS - 1), h = MOUTH + (LENS - MOUTH) * u;
  return [h, 0.0758 - 0.16875 * (h - MOUTH), 0.14 + 1.5 * u ** 1.4];
});
export const HALO = { r: 0.24, glow: 0.42 };
export const WARM = [1, 0.75, 0.45];
