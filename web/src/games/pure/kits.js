// BEHI FC's kits for Striker 22 (and the first six of the 3D match's); the first is the one the games always had.
export const KITS = [
  { id: 'home', name: 'White and purple', shirt: '#f3f4f8', shade: '#c9cbd6', trim: '#7d4fe0', shorts: '#e3e4ec', socks: '#f3f4f8', keeper: '#7d4fe0', keeperTrim: '#f3f4f8', ink: '#2b2140', badge: '#7d4fe0' },
  { id: 'black', name: 'Black and gold', shirt: '#131318', shade: '#0a0a0e', trim: '#d9b45a', shorts: '#0e0e12', socks: '#131318', keeper: '#d9b45a', keeperTrim: '#131318', ink: '#d9b45a', badge: '#d9b45a' },
  { id: 'purple', name: 'Purple', shirt: '#6b45d8', shade: '#5234ab', trim: '#f3f4f8', shorts: '#4f33a8', socks: '#6b45d8', keeper: '#3ee6c4', keeperTrim: '#0f2a26', ink: '#f3f4f8', badge: '#6b45d8' },
  { id: 'teal', name: 'Teal', shirt: '#2fc9ac', shade: '#23a088', trim: '#0f1f2a', shorts: '#0f1f2a', socks: '#2fc9ac', keeper: '#f3f4f8', keeperTrim: '#2fc9ac', ink: '#0f1f2a', badge: '#2fc9ac' },
  { id: 'sky', name: 'Sky blue', shirt: '#7cc4ff', shade: '#5fa4dc', trim: '#0d2a4a', shorts: '#f3f4f8', socks: '#7cc4ff', keeper: '#ff5fa2', keeperTrim: '#0d2a4a', ink: '#0d2a4a', badge: '#7cc4ff' },
  { id: 'red', name: 'Red', shirt: '#d7263d', shade: '#ad1c30', trim: '#f3f4f8', shorts: '#f3f4f8', socks: '#d7263d', keeper: '#f3f4f8', keeperTrim: '#d7263d', ink: '#f3f4f8', badge: '#d7263d' },
];
export const BOTS = {
  dark: { shirt: '#1f2533', shade: '#141923', trim: '#ff8a3d', shorts: '#161b26', socks: '#ff8a3d', keeper: '#ff8a3d', keeperShade: '#d96c25', keeperTrim: '#1b1f29', ink: '#ffd7bd', badge: '#ff8a3d' },
  light: { shirt: '#e9ecf2', shade: '#c3c8d2', trim: '#ff8a3d', shorts: '#c9ced8', socks: '#ff8a3d', keeper: '#ff8a3d', keeperShade: '#d96c25', keeperTrim: '#1b1f29', ink: '#c2571a', badge: '#ff8a3d' },
};
// The old TV match's grass and Striker 22's two stripes, the greens every kit must stand out on.
export const PITCHES = ['#2b7a39', '#124331', '#0f3a2b'];

export const kitById = id => KITS.find(k => k.id === id) || KITS[0];

// CIE76 distance, as the eye sees it: about 25 and up reads as clearly different, under 10 as the same colour.
export function lab(hex) {
  const n = parseInt(String(hex).slice(1), 16);
  const lin = c => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map(lin);
  const f = t => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export function deltaE(a, b) {
  const p = lab(a), q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

// The bots wear whichever of their kits stands furthest from yours, shirts and keepers alike.
export function teams(id) {
  const you = kitById(id);
  const gap = bots => Math.min(...[you.shirt, you.keeper].flatMap(a => [bots.shirt, bots.keeper].map(b => deltaE(a, b))));
  return { you, bots: gap(BOTS.light) > gap(BOTS.dark) ? BOTS.light : BOTS.dark };
}

// You (kicking, and in goal), the bots' kicker and their keeper.
export function strikerKits(id) {
  const { you, bots } = teams(id);
  return {
    you: { shirt: you.shirt, shade: you.shade, trim: you.trim, shorts: you.shirt, socks: you.socks, band: you.trim, gloves: you.keeper, name: 'BEHI', num: '22' },
    them: { shirt: bots.shirt, shade: bots.shade, trim: bots.trim, shorts: bots.shirt, socks: bots.socks, band: bots.shirt, gloves: bots.trim, name: 'BOT', num: '9' },
    themKeeper: { shirt: bots.keeper, shade: bots.keeperShade, trim: bots.keeperTrim, shorts: bots.keeperTrim, socks: bots.keeper, band: bots.keeperTrim, gloves: '#f3f4f8', name: 'BOT', num: '1' },
  };
}

// The 3D match's kits: both sides pick from the same eight (the six above and the bots' two), each with its shorts,
// socks, boots and keeper's colours. A side cannot take the kit the other has, nor one whose shirt is too close to it.
export const MATCH_KITS = [
  { id: 'home', name: 'White and purple', shirt: '#f3f4f8', trim: '#7d4fe0', shorts: '#e8e9f0', socks: '#7d4fe0', boots: '#17181d', ink: '#2b2140', keeper: '#7d4fe0', keeperTrim: '#f3f4f8' },
  { id: 'black', name: 'Black and gold', shirt: '#141419', trim: '#d9b45a', shorts: '#0f0f13', socks: '#141419', boots: '#d9b45a', ink: '#d9b45a', keeper: '#d9b45a', keeperTrim: '#141419' },
  { id: 'purple', name: 'Purple', shirt: '#6b45d8', trim: '#f3f4f8', shorts: '#4f33a8', socks: '#6b45d8', boots: '#f2f2f2', ink: '#f3f4f8', keeper: '#3ee6c4', keeperTrim: '#0f2a26' },
  { id: 'teal', name: 'Teal', shirt: '#2fc9ac', trim: '#0f1f2a', shorts: '#0f1f2a', socks: '#2fc9ac', boots: '#0f1f2a', ink: '#0f1f2a', keeper: '#f3f4f8', keeperTrim: '#2fc9ac' },
  { id: 'sky', name: 'Sky blue', shirt: '#7cc4ff', trim: '#0d2a4a', shorts: '#f3f4f8', socks: '#7cc4ff', boots: '#0d2a4a', ink: '#0d2a4a', keeper: '#ff5fa2', keeperTrim: '#0d2a4a' },
  { id: 'red', name: 'Red', shirt: '#d7263d', trim: '#f3f4f8', shorts: '#f3f4f8', socks: '#d7263d', boots: '#17181d', ink: '#f3f4f8', keeper: '#f3f4f8', keeperTrim: '#d7263d' },
  { id: 'night', name: 'Night and orange', shirt: '#1f2533', trim: '#ff8a3d', shorts: '#161b26', socks: '#ff8a3d', boots: '#17181d', ink: '#ffd7bd', keeper: '#ff8a3d', keeperTrim: '#1b1f29' },
  { id: 'snow', name: 'White and orange', shirt: '#e9ecf2', trim: '#ff8a3d', shorts: '#cfd3dc', socks: '#ff8a3d', boots: '#17181d', ink: '#c2571a', keeper: '#ff8a3d', keeperTrim: '#1b1f29' },
];
export const matchKitById = id => MATCH_KITS.find(k => k.id === id);
// Keepers' spare colours, for when a keeper would look like the other side.
const SPARE_KEEPERS = [['#3ee6c4', '#0f2a26'], ['#ff5fa2', '#2a0d1c'], ['#c6ff4d', '#1d2a08'], ['#d9b45a', '#141419'], ['#7cc4ff', '#0d2a4a'], ['#ff8a3d', '#1b1f29']];
export const CLOSE = 22;
// Whether `b` may be picked while the other side wears `a`: never the same kit, nor a shirt the eye mixes up with it.
export const clashes = (a, b) => a.id === b.id || deltaE(a.shirt, b.shirt) < CLOSE;
// The two sides' kits: a clash (from an old or tampered pick) gives the away side the first kit that does not clash.
// Each keeper must stand apart from both shirts and the other keeper, or wears the spare that stands furthest off.
export function pairKits(homeId, awayId) {
  const home = matchKitById(homeId) || MATCH_KITS[0];
  let away = matchKitById(awayId) || matchKitById('night');
  if (clashes(home, away)) away = MATCH_KITS.find(k => !clashes(home, k));
  const fix = (k, others) => {
    const gap = c => Math.min(...others.map(o => deltaE(c, o)));
    if (gap(k.keeper) >= CLOSE) return k;
    const best = SPARE_KEEPERS.reduce((a, b) => (gap(b[0]) > gap(a[0]) ? b : a));
    return { ...k, keeper: best[0], keeperTrim: best[1] };
  };
  const h = fix(home, [home.shirt, away.shirt, away.keeper]);
  return { home: h, away: fix(away, [home.shirt, away.shirt, h.keeper]) };
}
// The officials' kit: black, unless a side or a keeper is near it, then fluorescent yellow, else coral.
const OFFICIALS = [
  { id: 'black', shirt: '#121216', trim: '#e8edf5', shorts: '#0e0e11', socks: '#121216', boots: '#17181d', ink: '#e8edf5' },
  { id: 'yellow', shirt: '#dff23a', trim: '#141419', shorts: '#141419', socks: '#dff23a', boots: '#17181d', ink: '#141419' },
  { id: 'coral', shirt: '#ff6f61', trim: '#141419', shorts: '#141419', socks: '#ff6f61', boots: '#17181d', ink: '#141419' },
];
export function officialKit({ home, away }) {
  const worn = [home.shirt, away.shirt, home.keeper, away.keeper];
  return OFFICIALS.find(k => worn.every(c => deltaE(c, k.shirt) >= CLOSE)) || OFFICIALS[0];
}
