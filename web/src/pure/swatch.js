// The wardrobe's colours: the quick picks, the parts you colour, and the maths behind the custom picker.
export const QUICK = [
  ['#1f2a44', 'Midnight'], ['#141518', 'Black'], ['#3a3f4a', 'Graphite'], ['#8a8f98', 'Stone'], ['#eceae4', 'Bone'],
  ['#c8b48a', 'Sand'], ['#5d4037', 'Brown'], ['#6b7a3a', 'Olive'], ['#2e7d4f', 'Forest'], ['#1fb39a', 'Teal'],
  ['#2f6fd6', 'Royal'], ['#7b2ff7', 'Violet'], ['#ff6b81', 'Rose'], ['#c0392b', 'Crimson'], ['#e67e22', 'Ember'],
];
export const PARTS = [['hoodie', 'Hoodie'], ['pants', 'Cargos'], ['shoes', 'Shoes'], ['headphones', 'Headphones'], ['watch', 'Watch'], ['backpack', 'Backpack']];

export const nameOf = c => (c === 'gold' ? 'Gold' : QUICK.find(([hex]) => hex === c)?.[1] ?? 'Custom');

// What a visitor types: '#abc', 'abc', '#AABBCC' or 'aabbcc'. Anything else is not a colour.
export function cleanHex(s) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(s ?? '').trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1];
  return '#' + h.toLowerCase();
}

// Hue 0 to 360, saturation and value 0 to 1.
export function hexToHsv(hex) {
  const h = cleanHex(hex);
  if (!h) return { h: 0, s: 0, v: 0 };
  const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let hue = 0;
  if (d) hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (hue * 60 + 360) % 360, s: max ? d / max : 0, v: max };
}

export function hsvToHex({ h, s, v }) {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map(q => Math.round((q + m) * 255).toString(16).padStart(2, '0')).join('');
}

// The last few custom colours, newest first, no repeats, quick picks left out (they are already on the palette).
export function remember(list, hex, max = 6) {
  const h = cleanHex(hex);
  const out = (Array.isArray(list) ? list : []).map(cleanHex).filter(Boolean);
  if (!h || QUICK.some(([q]) => q === h)) return out.slice(0, max);
  return [h, ...out.filter(x => x !== h)].slice(0, max);
}
