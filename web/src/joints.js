import { Float32BufferAttribute } from 'three';

// Which bones move each point of a skin, kept as the fractions the shader reads them as and not the small whole numbers they come
// in. For whole numbers the graphics card builds each skin's shader a second time as it is first drawn, a tenth of a second
// with the picture held, for every kind of cloth and fur.
export function floatJoints(root) {
  const made = new Map();
  root.traverse(o => {
    const a = o.geometry?.attributes.skinIndex;
    if (!a || a.array instanceof Float32Array) return;
    if (!made.has(a)) {
      const to = new Float32Array(a.count * 4);
      for (let i = 0; i < a.count; i++) for (let k = 0; k < 4; k++) to[i * 4 + k] = a.getComponent(i, k);
      made.set(a, new Float32BufferAttribute(to, 4));
    }
    o.geometry.setAttribute('skinIndex', made.get(a));
  });
  return root;
}
