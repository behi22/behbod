// The motions of a sitting style (blender/lib/sitposes.py), made of single poses: [frame, seconds] of each it passes.
// Half way down and up his arms go by a pose of their own, wide of his thighs and his hoodie.
export const ARM = /^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/;
export function sitKeys(style, stand) {
  const by = mid => ({ Enter: [[stand, 0], ...(mid ? [[mid, 0.45]] : []), [style.sat, 1]], Exit: [[style.sat, 0], ...(mid ? [[mid, 0.55]] : []), [stand, 1]], Loop: [[style.sat, 0], [style.a, 1], [style.sat, 2], [style.b, 3], [style.sat, 4]] });
  return { body: by(style.mid), arms: by(style.arms || style.mid) };
}
// Between two of them: slow away, slow in.
export const sitEase = u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
