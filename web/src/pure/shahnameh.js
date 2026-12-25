// Every retelling and translation here is our own. Places in Blender axes: the desk chair looks along +x, z is up.

// The couplet on the second sticky note on the monitor, and what the terminal's `ferdowsi` prints.
export const COUPLET = {
  fa: ['توانا بود هر که دانا بود', 'ز دانش دل پیر برنا بود'],
  latin: ['tavana bovad har ke dana bovad', 'ze danesh del-e pir borna bovad'],
  en: 'Whoever knows is strong; with knowledge an old heart grows young.',
};
export const NOTE_SAY = `Ferdowsi, about 1010: "${COUPLET.en}"`;
// The meaning goes over two lines, at its semicolon, so each fits the terminal.
export const ferdowsiLines = () => {
  const [a, b] = COUPLET.en.split('; ');
  return ['Ferdowsi, Shahnameh, about 1010:', ...COUPLET.fa.map(l => '  ' + l), ...COUPLET.latin.map(l => '  ' + l), `  "${a};`, `   ${b}"`];
};

// The plaques by the holochess table and the backgammon table.
export const PLAQUES = {
  plaque_chess: { title: 'The riddle of chess', fa: 'شطرنج', text: "In the Shahnameh, a king of India sends Khosrow Anushirvan a chessboard and its pieces, with no rules, as a riddle: work out how it is played, or pay tribute. The king's wise vizier, Bozorgmehr, studies it for a day and a night and plays it through." },
  plaque_nard: { title: "Bozorgmehr's answer", fa: 'نرد', text: 'In the Shahnameh, a king of India sends Persia a chessboard as a riddle: work out how it is played, or pay tribute. The wise vizier Bozorgmehr solves it. Then he invents a game of his own, nard, played with two dice, and sends it to India as a riddle in return. Nobody there can solve it, and India pays. Today we call nard backgammon.' },
};

// Where each is read from, and for the chess plaque, on its stand by the pit's steps (blender/zones/lounge_props.py), its
// corners as read: top left, top right, bottom left, bottom right. The nard plaque's words are part of the backgammon set
// (blender/nard/stand.py).
export const PLAQUE_AT = {
  plaque_chess: { corners: [[9.2108, 12.2668, 0.427], [9.7106, 12.0141, 0.427], [9.0922, 12.0321, 0.196], [9.5919, 11.7795, 0.196]], size: [1024, 640], spot: [9.08, 11.39, -0.45] },
  plaque_nard: { spot: [13.06, 16.95, 0] },
};

// Beside the tattoo post-it (blender/zones/studio.py), further in and leaning the other way so the two read apart.
export const NOTE = { size: 0.095, inset: 0.215, lean: 7, tilt: 3 };
const rad = d => d * Math.PI / 180;
const turn = (v, k, t) => {
  const c = Math.cos(t), s = Math.sin(t), d = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
  const x = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
  return v.map((q, i) => q * c + x[i] * s + k[i] * d * (1 - c));
};
export function noteCorners({ center: [cx, cy, cz], w, h }) {
  const S = NOTE.size, top = [cx, cy - (w / 2 - NOTE.inset), cz - h / 2 - 0.005], toward = [-1, 0, 0], along = [0, 1, 0];
  return [[S / 2, 0], [-S / 2, 0], [S / 2, -S], [-S / 2, -S]].map(([y, z]) => {
    const v = turn(turn([0, y, z], toward, rad(NOTE.tilt)), along, rad(NOTE.lean));
    return v.map((q, i) => top[i] + toward[i] * 0.004 + q);
  });
}

// The sitting group before the lounge's fireplace (blender/zones/lounge.py), in Blender metres.
const FIRE = { x0: 0.4, x1: 7.2, y0: 8.0, y1: 13.2 };
export const byFire = (x, north, h) => x > FIRE.x0 && x < FIRE.x1 && north > FIRE.y0 && north < FIRE.y1 && h < 1.5;
// The storybook could not be fetched: how many seconds BH-22 waits before it tries again. After the third miss it lets
// it be, until I sit down there anew.
export const askAgain = misses => (misses < 3 ? 10 * 3 ** (misses - 1) : Infinity);
