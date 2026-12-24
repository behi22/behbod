// The Gabbeh in the library: what its weaver sees from her door. A pomegranate tree with birds, her goats on their hills, and
// here a grey tabby, a small white dog and a robot on two wheels.
import { loom, TAU } from './loom.mjs';
import { Path } from './brush.mjs';
import { leaf, rosette } from './motifs.mjs';

const W = 1380, H = 936, F = 65;
const REDS = ['#5e2422', '#6a2a24', '#763227', '#823c2b', '#8d4831', '#98563a', '#a16546', '#a87553'];
const DYES = {
  night: '#232a38', cream: '#ded2b7', gold: '#c2994f', ochre: '#94703a', leaf: '#49583a', moss: '#7c8a50', sky: '#7f9ca3', bark: '#4a2a1e', husk: '#6b4633', black: '#1b1817', white: '#ece4d2', oat: '#c9bb9f',
  grey: '#94908a', soot: '#4b4743', coal: '#383a40', slate: '#77797d', pink: '#d67f93', rose: '#a04a55', ruby: '#a5302f', mint: '#6fb3a8', lime: '#a3b84a',
};

const poly = pts => { const p = new Path(); pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; };
// Points along a curve that goes through all of `pts`, eight to a piece.
function run(pts, shut = false) {
  const n = pts.length, at = i => pts[shut ? (i + n) % n : Math.max(0, Math.min(n - 1, i))], out = [];
  for (let i = 0; i < (shut ? n : n - 1); i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(k => at(i + k));
    for (let k = 0; k < 8; k++) { const t = k / 8; out.push([0, 1].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))); }
  }
  if (!shut) out.push(pts[n - 1]);
  return out;
}
const soft = pts => poly(run(pts, true));
// A limb: it goes through `pts` and is as wide as `wide` says at each of them; `from` and `to` (0 to 1) cut a piece out of it.
function limb(pts, wide, from = 0, to = 1) {
  const c = run(pts), last = c.length - 1, side = [[], []];
  for (let k = 0; k <= 40; k++) {
    const t = (from + (to - from) * (k / 40)) * last, i = Math.min(last - 1, Math.floor(t)), f = t - i, x = c[i][0] + (c[i + 1][0] - c[i][0]) * f, y = c[i][1] + (c[i + 1][1] - c[i][1]) * f;
    const a = c[Math.max(0, i - 1)], b = c[Math.min(last, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), w = (t / last) * (wide.length - 1), j = Math.min(wide.length - 2, Math.floor(w)), r = (wide[j] + (wide[j + 1] - wide[j]) * (w - j)) / 2;
    side[0].push([x - ((b[1] - a[1]) / l) * r, y + ((b[0] - a[0]) / l) * r]); side[1].push([x + ((b[1] - a[1]) / l) * r, y - ((b[0] - a[0]) / l) * r]);
  }
  return poly([...side[0], ...side[1].reverse()]);
}
function inside(p, x, y) {
  let odd = false;
  for (const r of p.runs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd;
  return odd;
}

const paint = (g, p, dye) => { g.fillStyle = dye; g.fill(p); };
const line = (g, pts, dye, w) => { const p = new Path(); run(pts).forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); g.strokeStyle = dye; g.lineWidth = w; g.stroke(p); };
const dot = (g, x, y, r, dye) => { const p = new Path(); p.arc(x, y, r, 0, TAU); paint(g, p, dye); };
const oval = (g, x, y, a, b, dye) => { const p = new Path(); p.ellipse(x, y, a, b, 0, 0, TAU); paint(g, p, dye); };
const gem = (g, x, y, s, dye, k = 1) => paint(g, poly([[x, y - s * k], [x + s, y], [x, y + s * k], [x - s, y]]), dye);
const bar = (g, x, y, w, h, dye) => { g.fillStyle = dye; g.fillRect(x, y, w, h); };
const round = (g, x, y, w, h, r, dye) => { const p = new Path(); p.moveTo(x + r, y); p.lineTo(x + w - r, y); p.quadraticCurveTo(x + w, y, x + w, y + r); p.lineTo(x + w, y + h - r); p.quadraticCurveTo(x + w, y + h, x + w - r, y + h); p.lineTo(x + r, y + h); p.quadraticCurveTo(x, y + h, x, y + h - r); p.lineTo(x, y + r); p.quadraticCurveTo(x, y, x + r, y); p.closePath(); paint(g, p, dye); };
// A shape in one dye with something woven over it, and never past its edge.
const dressed = (g, p, dye, f) => { paint(g, p, dye); g.save(); g.clip(p); f(); g.restore(); };
// In a box of its own, its feet on (x, y), looking to the left; `way` -1 turns it round.
const placed = (g, x, y, size, way, f) => { g.save(); g.translate(x, y); g.scale(size * way, size); f(); g.restore(); };

// A mountain goat: two ringed horns swept back, a beard, one foreleg lifted. `coat` draws what it wears.
function goat(g, x, y, size, way, { body, far, horn, back, hoof, eye, band, bell, coat }) {
  placed(g, x, y, size, way, () => {
    const leg = (pts, wide, dye) => { const [u, v] = pts.at(-1); paint(g, limb([...pts.slice(0, -1), [u, v - 3]], wide), dye); paint(g, poly([[u - 3.2, v - 5], [u + 2.8, v - 5], [u + 3.4, v], [u - 4.6, v]]), hoof); };
    leg([[0, -42], [-1, -24], [2, -12], [0, 0]], [9, 6, 5, 4.6], far); leg([[36, -46], [42, -30], [38, -18], [41, 0]], [13, 7, 5.4, 4.6], far);
    paint(g, limb([[-25, -82], [-23, -94], [-14, -103], [-2, -104], [7, -96]], [6, 5.4, 4.6, 3.4, 0.8]), back);
    const sweep = [[-34, -83], [-34, -101], [-22, -117], [-2, -121], [16, -112], [24, -97]], wide = [7.6, 7.2, 6.4, 5.4, 4, 0.8];
    paint(g, limb(sweep, wide), horn); for (let i = 0; i < 8; i++) paint(g, limb(sweep, wide, 0.15 + i * 0.085, 0.175 + i * 0.085), back);
    paint(g, limb([[45, -60], [52, -68], [51, -78]], [6, 5.4, 1.4]), body);
    const trunk = soft([[-50, -70], [-44, -79], [-36, -85], [-27, -83], [-21, -72], [-11, -64], [10, -63], [32, -65], [44, -62], [49, -53], [44, -43], [30, -37], [10, -34], [-8, -35], [-17, -42], [-23, -54], [-30, -65], [-39, -65], [-47, -66]]);
    paint(g, trunk, body); paint(g, limb([[-40, -66], [-40, -59], [-37, -52]], [6, 4, 0.8]), body);
    leg([[-11, -44], [-22, -31], [-15, -20], [-15, -9]], [11, 6.4, 5, 4.6], body); leg([[27, -46], [32, -28], [27, -17], [29, 0]], [16, 7.6, 5.6, 4.8], body);
    coat(trunk);
    paint(g, limb([[-28, -80], [-20, -79], [-12, -74]], [3, 6, 0.8]), body);
    paint(g, limb([[-30, -62], [-23, -65], [-17, -70]], [3.2, 3.2, 3.2]), band); line(g, [[-26.5, -61.5], [-27, -56]], band, 1.6); gem(g, -27, -51.6, 4.2, bell, 1.15);
    dot(g, -37.5, -76.5, 1.9, eye); line(g, [[-48, -68.4], [-43.6, -67.4]], eye, 1.1);
  });
}
const kid = (g, x, y, size, way, { body, far, hoof, eye, spot }) => placed(g, x, y, size, way, () => {
  const leg = (pts, wide, dye) => { const [u, v] = pts.at(-1); paint(g, limb([...pts.slice(0, -1), [u, v - 3]], wide), dye); paint(g, poly([[u - 4.4, v - 6], [u + 3.6, v - 6], [u + 4.4, v], [u - 5.4, v]]), hoof); };
  leg([[-6, -46], [-2, -26], [0, 0]], [11, 7, 6.4], far); leg([[30, -46], [40, -28], [38, 0]], [14, 8, 6.4], far);
  paint(g, limb([[36, -64], [44, -72], [43, -82]], [7, 7, 2]), body);
  paint(g, soft([[-54, -78], [-46, -90], [-35, -96], [-24, -90], [-17, -76], [-4, -68], [16, -68], [32, -69], [41, -60], [38, -46], [24, -40], [2, -38], [-14, -42], [-23, -56], [-30, -70], [-42, -72], [-51, -73]]), body);
  leg([[-14, -48], [-17, -26], [-17, 0]], [12, 7.6, 6.8], body); leg([[21, -50], [26, -30], [20, -17], [22, 0]], [17, 9, 7, 6.8], body);
  for (const [u, v] of [[-2, -58], [8, -50], [17, -59], [28, -53]]) dot(g, u, v, 3.2, spot);
  for (const u of [-36, -28]) paint(g, limb([[u, -92], [u + 1, -99], [u + 5, -105]], [5, 4, 1.4]), hoof);
  paint(g, limb([[-26, -88], [-16, -88], [-7, -82]], [4, 8, 1]), body); dot(g, -40, -85, 2.6, eye); line(g, [[-52, -76], [-46, -75]], eye, 1.5);
});

// Pishi: grey with dark stripes, white from her chest to her paws and up her nose, green eyes, a ringed tail held high.
function cat(g, x, y, way, D) {
  placed(g, x, y, 1, way, () => {
    const tail = [[44, -58], [60, -62], [71, -76], [67, -93], [71, -108], [80, -113]], thick = [10, 9.4, 9, 9, 8.6, 6.4];
    paint(g, limb(tail, thick), D.grey); for (const [a, b] of [[0.2, 0.28], [0.37, 0.45], [0.54, 0.62], [0.71, 0.79], [0.88, 1]]) paint(g, limb(tail, thick.map(w => w + 0.5), a, b), D.soot);
    dot(g, 80, -113, 3.3, D.soot);
    const paw = (u, dye) => { round(g, u - 8, -8, 14, 8, 4, dye); for (const k of [-4, 0]) bar(g, u + k, -4, 1, 4, D.slate); };
    paint(g, limb([[-14, -38], [-13, -20], [-14, -4]], [12, 9.6, 9]), D.oat); paw(-14, D.oat); paint(g, limb([[38, -40], [46, -24], [41, -14], [42, -4]], [16, 10, 8, 8.6]), D.oat); paw(42, D.oat);
    dressed(g, soft([[-38, -56], [-30, -66], [-12, -71], [10, -71], [32, -71], [46, -65], [52, -52], [48, -38], [32, -31], [8, -31], [-14, -30], [-30, -30], [-39, -40]]), D.grey, () => {
      for (const [u, top, end, w] of [[-13, -74, -44, 3], [-5, -74, -36, 3.4], [3, -74, -47, 3], [11, -74, -37, 3.6], [19, -74, -45, 3.2], [27, -74, -38, 3.6], [35, -72, -50, 3]]) paint(g, limb([[u, top], [u + 2.4, (top * 2 + end) / 3], [u + 1.6, (top + end * 2) / 3], [u + 3.6, end]], [w, w + 0.8, w, 0.8]), D.soot);
      line(g, [[-14, -36.5], [2, -34], [18, -34.6], [30, -36]], D.soot, 1.7);
      paint(g, limb([[50, -62], [43, -56], [38, -46], [38, -38]], [3, 3, 2.6, 0.8]), D.soot); paint(g, limb([[54, -50], [48, -46], [45, -38]], [3, 2.8, 0.8]), D.soot);
      paint(g, soft([[-46, -70], [-24, -64], [-20, -52], [-19, -40], [-20, -24], [-46, -24]]), D.white);
    });
    paint(g, limb([[-28, -38], [-28, -20], [-29, -4]], [15, 11, 10]), D.white); paw(-29, D.white); paint(g, limb([[27, -38], [33, -24], [26, -14], [27, -4]], [17, 11, 9, 9.4]), D.white); paw(27, D.white);
    // Her face, turned to whoever sits there.
    const u = -38, at = (s, a, b) => [u + s * a, b];
    for (const s of [-1, 1]) { paint(g, poly([at(s, 23, -88), at(s, 21, -117), at(s, 3, -102)]), D.grey); paint(g, poly([at(s, 19, -94), at(s, 18, -110), at(s, 8, -101)]), D.pink); }
    dressed(g, soft([[u, -105], [u + 16, -101], [u + 25, -88], [u + 23, -74], [u + 12, -63], [u, -60], [u - 12, -63], [u - 23, -74], [u - 25, -88], [u - 16, -101]]), D.grey, () => {
      for (const s of [-1, 1]) {
        line(g, [at(s, 2.5, -96), at(s, 6, -102), at(s, 8, -108)], D.soot, 2.2); line(g, [at(s, 12, -98), at(s, 14, -106)], D.soot, 2.2);
        line(g, [at(s, 27, -87), at(s, 19, -84)], D.soot, 2.2); line(g, [at(s, 26, -79), at(s, 18, -77)], D.soot, 2.2);
      }
      paint(g, soft([[u, -100], [u + 3, -86], [u + 7, -79], [u + 16, -74], [u + 15, -62], [u, -56], [u - 15, -62], [u - 16, -74], [u - 7, -79], [u - 3, -86]]), D.white);
    });
    for (const s of [-1, 1]) { oval(g, u + s * 11, -86, 6.4, 5.4, D.oat); oval(g, u + s * 11, -86, 5, 4.2, D.lime); bar(g, u + s * 11 - 1, -90, 2, 8, D.black); }
    paint(g, poly([[u - 4, -79], [u + 4, -79], [u, -74.4]]), D.rose); bar(g, u - 0.5, -75, 1, 4, D.soot); for (const s of [-1, 1]) line(g, [at(s, 0.5, -71), at(s, 4, -69), at(s, 7, -71)], D.soot, 1.2);
    for (const s of [-1, 1]) for (const [v, w] of [[-74, -78], [-71, -71], [-68, -64]]) line(g, [at(s, 15, v), at(s, 26, (v + w) / 2 - 1), at(s, 37, w)], D.white, 1.35);
  });
}
// Jessi: all white and round, long ears the colour of oats, a pink bow on her topknot, her tail curled over her back.
function dog(g, x, y, way, D) {
  placed(g, x, y, 1, way, () => {
    // Fur ends in locks all round: a shape whose edge steps in and out.
    const fluffy = (u, v, a, b, n, dye, turn = 0) => { const p = new Path(); for (let i = 0; i < n * 8; i++) { const t = (i / (n * 8)) * TAU, r = 1 + 0.075 * Math.abs(Math.sin((t * n) / 2)) ** 0.8, c = Math.cos(t + turn) * a * r, s = Math.sin(t + turn) * b * r; i ? p.lineTo(u + c, v + s) : p.moveTo(u + c, v + s); } p.closePath(); paint(g, p, dye); };
    const lock = (pts, w = 1.5) => paint(g, limb(pts, [0.8, w + 0.4, 0.8]), D.oat);
    const leg = (u, dye) => { paint(g, limb([[u, -36], [u, -18], [u, -5]], [19, 16, 15]), dye); round(g, u - 10, -11, 19, 11, 5.4, dye); for (const k of [-6, -1]) bar(g, u + k, -5, 1, 5, D.slate); };
    paint(g, limb([[38, -58], [48, -72], [50, -88]], [15, 14, 17]), D.white); fluffy(45, -99, 15, 14.4, 9, D.white); fluffy(33, -98, 10.4, 11, 7, D.white);
    for (const p of [[[45, -66], [51, -78], [52, -90]], [[42, -106], [50, -102], [53, -94]], [[31, -103], [37, -108], [44, -110]], [[30, -93], [36, -96], [42, -94]]]) lock(p);
    leg(-7, D.oat); leg(27, D.oat);
    fluffy(12, -48, 38, 23, 19, D.white); fluffy(-12, -46, 21, 24, 13, D.white); fluffy(33, -47, 20, 21, 12, D.white);
    leg(-22, D.white); leg(42, D.white);
    for (const p of [[[-20, -46], [-22, -38], [-21, -30]], [[-8, -50], [-10, -41], [-8, -33]], [[2, -62], [9, -60], [16, -62]], [[3, -48], [4, -40], [8, -33]], [[14, -52], [16, -43], [20, -36]], [[24, -62], [30, -58], [38, -58]], [[28, -48], [30, -40], [28, -31]], [[42, -54], [46, -46], [46, -38]], [[14, -34], [18, -30], [24, -29]], [[-24, -28], [-25, -22], [-24, -16]], [[40, -28], [41, -22], [40, -16]]]) lock(p);
    const u = -28, at = (s, a, b) => [u + s * a, b];
    fluffy(u, -106, 9, 11, 7, D.white); fluffy(u, -83, 25.5, 24, 15, D.white); fluffy(u, -72, 17, 13.4, 11, D.white);
    for (const s of [-1, 1]) { paint(g, soft([at(s, 16, -100), at(s, 24, -97), at(s, 31, -82), at(s, 31, -66), at(s, 25, -58), at(s, 19, -64), at(s, 20, -80)]), D.oat); for (const k of [0, 4.4]) paint(g, limb([at(s, 21.6 + k, -90 + k), at(s, 24 + k, -78 + k), at(s, 23.6 + k, -68 + k * 0.6)], [0.8, 1.8, 0.8]), D.white); }
    lock([[u - 11, -97], [u - 8, -101], [u - 3, -103]]); lock([[u + 11, -97], [u + 8, -101], [u + 3, -103]]); lock([[u - 14, -70], [u - 11, -64], [u - 5, -61]]); lock([[u + 14, -70], [u + 11, -64], [u + 5, -61]]);
    for (const s of [-1, 1]) { oval(g, u + s * 10.5, -85, 3.5, 3.9, D.black); bar(g, u + s * 10.5 - (s < 0 ? 1.5 : 1.5), -88, 1, 1, D.white); }
    oval(g, u, -76, 5.4, 4, D.black); bar(g, u - 3, -79, 2, 1, D.white); bar(g, u - 0.5, -72, 1, 4, D.black); for (const s of [-1, 1]) line(g, [at(s, 0.5, -68), at(s, 4, -66), at(s, 7.4, -68.6)], D.black, 1.3);
    for (const s of [-1, 1]) { paint(g, limb([at(s, 2, -111), at(s, 5, -104), at(s, 8, -98)], [4, 5, 6]), D.pink); paint(g, soft([at(s, 1, -114), at(s, 10, -123), at(s, 18, -121), at(s, 19, -112), at(s, 11, -108), at(s, 2, -110)]), D.pink); line(g, [at(s, 6, -114.6), at(s, 13, -116.4)], D.rose, 1.5); }
    round(g, u - 3.4, -116, 7, 7, 2.6, D.rose);
  });
}
// BH-22, seen a little from his left: the lit face, the deck he carries, a knee in each leg, two big tyres. On whole knots.
function robot(g, x, y, D) {
  placed(g, x, y, 1, 1, () => {
    const wheel = (u, v, a, b) => { oval(g, u, v, a, b, D.black); for (let i = 0; i < 16; i++) { const t = (i / 16) * TAU; paint(g, limb([[u + Math.cos(t) * a * 0.84, v + Math.sin(t) * b * 0.84], [u + Math.cos(t + 0.06) * a * 0.92, v + Math.sin(t + 0.06) * b * 0.92], [u + Math.cos(t + 0.12) * a, v + Math.sin(t + 0.12) * b]], [1.4, 1.4, 1.4]), D.slate); } oval(g, u, v, a * 0.66, b * 0.66, D.coal); oval(g, u, v, a * 0.36, b * 0.36, D.slate); oval(g, u, v, a * 0.14, b * 0.14, D.black); };
    for (const s of [-1, 1]) {
      const h = s < 0 ? -22 : 24, k = h + (s < 0 ? 5 : 7);
      wheel(k - 7, -17, 13, 17); paint(g, limb([[h, -48], [k, -36]], [9, 8]), D.black); paint(g, limb([[k, -36], [k - 7, -17]], [7, 6]), D.black); dot(g, k, -35, 4.4, D.slate); dot(g, k, -35, 1.6, D.black); dot(g, k - 7, -17, 3.4, D.slate); dot(g, k - 7, -17, 1.4, D.black);
    }
    line(g, [[20, -108], [25, -128]], D.black, 3); round(g, 12, -111, 16, 5, 2, D.slate); dot(g, 26, -132, 5.4, D.white);
    // The deck, its lit edge all along the front.
    paint(g, poly([[-41, -54], [-33, -61], [42, -61], [47, -53], [28, -46], [-34, -46]]), D.black); line(g, [[-41, -53.5], [-34, -47], [28, -47], [47, -53]], D.mint, 2.2);
    // His body: the side with its vents, then the front with the glass.
    round(g, -34, -109, 78, 50, 11, D.coal); round(g, -36, -108, 62, 50, 10, D.black);
    for (let i = 0; i < 4; i++) bar(g, 31, -90 + i * 5, 9, 2, D.black); for (const v of [-99, -68]) bar(g, 38, v, 2, 2, D.slate);
    round(g, -32, -101, 54, 39, 8, D.mint); round(g, -30, -99, 50, 35, 6.4, D.black);
    for (const u of [-21, 5]) for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) bar(g, u + i * 3, -90 + j * 3, 2, 2, D.mint);
    bar(g, 14, -69, 2, 2, D.gold);
  });
}
// They stand on both feet at (x, y).
function bird(g, x, y, size, way, { coat, belly, wing, beak, ink }) {
  placed(g, x, y, size, way, () => {
    for (const u of [-3, 5]) { line(g, [[u + 1, -11], [u, 0]], beak, 1.7); line(g, [[u - 5, 0], [u + 3, 0]], beak, 1.7); }
    paint(g, limb([[18, -20], [34, -14], [47, -9]], [11, 8, 6]), wing); for (const [a, b] of [[0.42, 0.5], [0.68, 0.76]]) paint(g, limb([[18, -20], [34, -14], [47, -9]], [11, 8, 6], a, b), coat);
    paint(g, poly([[-33, -38], [-22, -42.5], [-22, -35]]), beak);
    dressed(g, soft([[-25, -40], [-19, -46], [-11, -44], [-6, -35], [4, -30], [18, -25], [27, -19], [16, -11], [0, -8], [-14, -12], [-21, -22], [-22, -32]]), coat, () => { paint(g, soft([[-26, -34], [-16, -31], [-10, -20], [4, -13], [18, -13], [14, 0], [-28, -4]]), belly); });
    dressed(g, soft([[-9, -30], [4, -31], [20, -24], [33, -15], [16, -14], [-2, -17]]), wing, () => { for (let i = 0; i < 4; i++) line(g, [[1 + i * 7, -31 + i * 2], [-3 + i * 8, -23 + i * 2.4], [3 + i * 8, -14]], i % 2 ? coat : belly, 1.5); });
    dot(g, -16.6, -39.4, 1.8, ink);
  });
}
// On the wing: two long wings swept back, a forked tail.
const swallow = (g, x, y, size, way, turn, { back, front, throat, beak }) => placed(g, x, y, size, way, () => {
  g.rotate(turn);
  paint(g, limb([[14, 0], [28, -3], [46, -10]], [6, 3.4, 0.8]), back); paint(g, limb([[14, 2], [28, 6], [45, 14]], [6, 3.4, 0.8]), back);
  paint(g, limb([[-5, 0], [1, -14], [14, -27], [33, -36]], [13, 11, 6.4, 0.8]), back); paint(g, limb([[-4, 2], [4, 14], [17, 23], [35, 28]], [12, 9.4, 5.4, 0.8]), back);
  paint(g, soft([[-23, 0], [-17, -5.4], [-6, -6], [8, -4.4], [18, 1], [8, 6], [-6, 7], [-17, 5.6]]), back); paint(g, soft([[-15, 2], [-6, 1], [6, 1], [14, 2], [6, 5], [-6, 5.6]]), front); dot(g, -16.5, 1.6, 3, throat); paint(g, poly([[-29, 0.4], [-21, -2.6], [-21, 2.8]]), beak);
});

export function gabbeh() {
  // 3.03 by 2.05 m, all of it, 2.2 mm a knot. Thick, plain, dyed in small lots, so its reds run from pomegranate to sand.
  const L = loom(W, H, { ...Object.fromEntries(REDS.map((c, i) => [`r${i}`, c])), ...DYES }, 19), { g, D, rnd } = L, pick = a => a[Math.floor(rnd() * a.length)];
  // Abrash: the red changes a little from row to row, in bands no two alike. One lot ends in the middle of a row and the
  // next goes on from there, so the turns run in long flat steps.
  const red = (y, more) => D[`r${Math.max(0, Math.min(7, Math.round((y / H) * 7.4 + more)))}`];
  const earth = (top, lift) => {
    const lots = [];
    for (let y = top; y < H; y += 10 + rnd() * 46) lots.push([Math.floor(y), red(y, lift + (rnd() - 0.5) * 2)]);
    lots.forEach(([y, dye], i) => { for (let x = 0; x < W;) { const long = 26 + rnd() * 140, at = i ? Math.round(y + (rnd() - 0.5) * 5) : top; bar(g, x, at, long + 0.5, (lots[i + 1]?.[0] ?? H) - at + 4, dye); x += long; } });
    for (let i = 0; i < (H - top) * 0.72; i++) { const y = Math.floor(top + rnd() * (H - top)); bar(g, rnd() * W, y, 15 + rnd() ** 2 * 180, rnd() < 0.2 ? 2 : 1, red(y, lift + (rnd() < 0.5 ? -1.4 : 1.6))); }
  };
  earth(0, 0);
  g.save(); g.beginPath(); g.rect(F, F, W - 2 * F, H - 2 * F); g.clip();

  // Her hills, the far one first, grass along every ridge.
  const rise = (x, at, wide) => Math.exp(-(((x - at) / wide) ** 2));
  const far = x => 640 - 304 * rise(x, 1010, 300), right = x => 650 - 158 * rise(x, 1190, 240), mid = x => 616 - 124 * rise(x, 695, 230) - 34 * rise(x, 130, 170), front = x => 672 - 10 * rise(x, 350, 200) + 5 * Math.sin(x / 130);
  for (const [f, lift] of [[far, 1.2], [right, -0.9], [mid, 1], [front, 0.35]]) {
    const edge = Array.from({ length: 180 }, (_, i) => [i * 8, Math.round(f(i * 8))]);
    g.save(); g.clip(poly([...edge, [W, H], [0, H]])); earth(Math.min(...edge.map(e => e[1])) - 1, lift); g.restore();
    for (let x = F + 6; x < W - F - 4; x += 4 + rnd() * 5) leaf(g, x, f(x) + 3, 7 + rnd() * 6, -Math.PI / 2 + (rnd() - 0.5) * 1.1, D[rnd() < 0.5 ? 'leaf' : 'moss'], { fat: 0.17, bend: 0 });
  }

  // Everything she puts down keeps its place, so nothing is ever drawn over anything else.
  const taken = [], keep = (x0, y0, x1, y1) => taken.push([x0, y0, x1, y1]), free = (x0, y0, x1, y1) => !taken.some(([a, b, c, d]) => x0 < c && x1 > a && y0 < d && y1 > b);
  keep(268, 600, 440, 712); keep(386, 578, 566, 706); keep(568, 550, 724, 706); keep(740, 546, 866, 706); keep(560, 280, 800, 528); keep(856, 190, 1070, 372); keep(1040, 350, 1262, 530); keep(880, 540, 1000, 628); keep(1050, 476, 1140, 566);
  // What grows: every stem starts in the ground and every head is clear of the next.
  const blade = (x, y, s) => { for (const [a, k] of [[-0.5, 0.78], [-0.14, 1], [0.24, 0.9], [0.6, 0.66]]) leaf(g, x + a * 4, y, s * k, -Math.PI / 2 + a, D[a < 0 ? 'leaf' : 'moss'], { fat: 0.13, bend: a * 0.3 }); };
  const stem = (x, y, h) => line(g, [[x, y], [x + 1, y - h * 0.5], [x, y - h]], D.leaf, 1.9);
  const flowers = {
    tulip(x, y, h, dye, inner) {
      stem(x, y, h - 9); for (const m of [-1, 1]) paint(g, limb([[x, y - 1], [x + m * 7, y - h * 0.32], [x + m * 6, y - h * 0.62]], [3, 5, 0.8]), D[m < 0 ? 'moss' : 'leaf']);
      paint(g, poly([[x - 4, y - h - 2], [x, y - h - 6], [x + 4, y - h - 2], [x + 3, y - h + 7], [x - 3, y - h + 7]]), D[inner]); for (const m of [-1, 1]) paint(g, soft([[x, y - h + 10], [x + m * 6, y - h + 7], [x + m * 7.4, y - h], [x + m * 7.6, y - h - 6], [x + m * 3.4, y - h - 1], [x, y - h + 4]]), D[dye]);
    },
    poppy(x, y, h, dye) {
      stem(x, y, h - 6); for (const [m, k] of [[-1, 0.28], [1, 0.42]]) { leaf(g, x, y - h * k * 0.5, 13, -Math.PI / 2 + m * 0.95, D.moss, { fat: 0.2, bend: m * -0.2 }); leaf(g, x, y - h * k * 0.5 - 5, 9, -Math.PI / 2 + m * 1.1, D.leaf, { fat: 0.22, bend: 0 }); }
      for (const [u, v] of [[-5, -1], [5, -1], [0, -5], [0, 4]]) oval(g, x + u, y - h + v, 6, 5, D[dye]); const top = Math.round(y - h); bar(g, x - 2, top - 2, 5, 4, D.night); for (const u of [-4, 4]) for (const v of [-4, 3]) bar(g, x + u, top + v, 1, 1, D.night);
    },
    hyacinth(x, y, h, dye, inner) {
      stem(x, y, h - 4); for (const [m, k] of [[-1, 0.7], [1, 0.6], [-0.45, 0.5]]) paint(g, limb([[x, y], [x + m * 6, y - h * k * 0.55], [x + m * 10, y - h * k]], [3, 4, 0.8]), D[m < 0 ? 'leaf' : 'moss']);
      for (let i = 0; i < 7; i++) for (const m of i > 4 ? [0] : [-1, 0, 1]) { const u = x + m * (i > 2 ? 3 : 4), v = y - Math.round(h * 0.55) - i * 4 + Math.abs(m); dot(g, u, v, i > 5 ? 2 : 2.7, D[dye]); if ((i + m) % 2) bar(g, u, v, 1, 1, D[inner]); }
    },
    daisy(x, y, h, dye, inner) {
      stem(x, y, h - 5); leaf(g, x, y - h * 0.18, 12, -0.62, D.moss, { fat: 0.27 }); leaf(g, x, y - h * 0.34, 12, Math.PI + 0.62, D.leaf, { fat: 0.27, bend: -0.25 }); rosette(g, x, y - h, 8, 6, [[1, D[dye]], [0.44, D[inner]]], null);
    },
  };

  // The pomegranate tree: its boughs leave the trunk in turn, no two alike, each with its twigs and with leaves in pairs.
  const trunk = [[352, 700], [348, 624], [354, 530], [348, 440], [352, 350], [347, 290]], boughs = [
    [[350, 604], [312, 566], [262, 546], [206, 546]], [[350, 580], [390, 544], [440, 526], [498, 528]],
    [[353, 530], [304, 488], [244, 466], [174, 468]], [[353, 506], [402, 464], [462, 442], [530, 446]],
    [[349, 456], [300, 410], [236, 388], [166, 394]], [[348, 430], [398, 386], [460, 362], [528, 368]],
    [[349, 384], [308, 340], [256, 316], [192, 320]], [[352, 358], [394, 314], [446, 292], [500, 296]],
    [[350, 326], [322, 288], [284, 266], [236, 264]], [[348, 306], [370, 266], [402, 240], [432, 232]], [[347, 296], [334, 258], [342, 222]],
  ];
  const leaves = [], twigs = [], sit = [[258, 265], [474, 292]];
  const dress = (pts, first) => {
    const c = run(pts), long = c.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - c[i][0], p[1] - c[i][1]), 0), n = Math.round(long / 10.5);
    for (let i = 0; i <= n; i++) {
      const t = first + (1 - first) * (i / n), k = Math.min(c.length - 2, Math.floor(t * (c.length - 1))), [x, y] = c[k], dir = Math.atan2(c[k + 1][1] - y, c[k + 1][0] - x);
      if (i === n) { leaves.push([...c.at(-1), dir, 21, i % 2]); break; }
      for (const m of [-1, 1]) if (!(sit.some(([u]) => Math.abs(x - u) < 16) && y < 300 && Math.sin(dir + m) < 0)) leaves.push([x, y, dir + m * (0.74 + 0.16 * (rnd() - 0.5)), 18 + rnd() * 4, (i + (m > 0 ? 1 : 0)) % 2]);
    }
  };
  boughs.forEach((b, i) => {
    dress(b, 0.1);
    if (i > 6) return;
    const m = i % 2 ? 1 : -1, c = run(b);
    for (const [k, u, v, w] of [[5 + (i % 3), 10, -24, -44], [11 + (i % 2), 18, -24, -40], [17 + (i % 2), 22, -14, -20], [13 + (i % 3), 20, 13, 17]]) { const [x, y] = c[k], twig = [[x, y], [x + m * u, y + v], [x + m * u * 2.1, y + w]]; twigs.push(twig); dress(twig, 0.3); }
  });
  for (const [x, y, dir, long, k] of leaves) leaf(g, x, y, long, dir, D[k ? 'moss' : 'leaf'], { fat: 0.27, bend: 0.12, rib: D[k ? 'leaf' : 'moss'] });
  boughs.forEach((b, i) => paint(g, limb(b, [7 - i * 0.35, 5 - i * 0.22, 3.4 - i * 0.12, 1.8]), D.bark)); for (const t of twigs) paint(g, limb(t, [3, 2.2, 1.6]), D.bark);
  paint(g, limb(trunk, [28, 15, 11.6, 9, 6.6, 4]), D.bark); for (const m of [-1, 1]) paint(g, limb([[352 + m * 6, 684], [352 + m * 20, 698], [352 + m * 38, 703]], [16, 9, 1]), D.bark);
  for (const [x, y, d] of [[346, 664, 1], [354, 628, -1], [347, 590, 1], [355, 552, -1], [350, 512, 1], [348, 470, -1]]) line(g, [[x, y], [x + d, y - 10], [x, y - 20]], D.husk, 1.5);
  // Pomegranates, each on a stalk from its own bough where no other bough's leaves are, its crown below; the ripe ones split.
  const fruit = (x, y, top, split) => {
    line(g, [[x, top], [x + 1, (top + y) / 2], [x, y - 8]], D.bark, 2);
    dressed(g, soft([[x, y - 10], [x + 8, y - 7], [x + 11, y], [x + 8, y + 7], [x, y + 10], [x - 8, y + 7], [x - 11, y], [x - 8, y - 7]]), D.ruby, () => { dot(g, x - 4, y - 2.4, 11, D.gold); if (!split) dot(g, x - 4.6, y - 3.4, 2.2, D.cream); });
    paint(g, poly([[x - 3, y + 8], [x - 6, y + 17], [x - 2.4, y + 14], [x, y + 18], [x + 2.4, y + 14], [x + 6, y + 17], [x + 3, y + 8]]), D.gold);
    if (split) { paint(g, soft([[x, y - 7], [x + 5, y - 3], [x + 5, y + 3], [x, y + 7], [x - 5, y + 3], [x - 5, y - 3]]), D.cream); for (const [u, v] of [[-1, -5], [-4, -2], [-1, -2], [2, -2], [-4, 1], [-1, 1], [2, 1], [-1, 4]]) bar(g, x + u, y + v, 2, 2, D.ruby); }
  };
  const reds = new Set(REDS.map(c => parseInt(c.slice(1), 16)));
  const bare = (x, y) => { let n = 0; for (let v = y - 4; v < y + 18; v++) for (let u = x - 11; u < x + 11; u++) if (!reds.has(g.px[(v * 3 + 1) * W * 3 + u * 3 + 1])) n++; return n; };
  let ripe = 0;
  [2, 1, 3, 2, 1, 3, 3, 2].forEach((many, i) => {
    const c = run(boughs[i]), hung = [], last = ripe + many;
    for (let k = 9; k < c.length - 1; k++) for (let drop = 27; drop < 34; drop += 2) { const x = Math.round(c[k][0]), y = Math.round(c[k][1]); hung.push([bare(x, y + drop) + Math.abs(k - (i % 3) * 2 - 14) * 2, x, y + drop, y]); }
    hung.sort((p, q) => p[0] - q[0]);
    for (const [, x, y, top] of hung) if (free(x - 19, y - 19, x + 19, y + 19)) { keep(x - 19, y - 19, x + 19, y + 19); fruit(x, y, top, ripe++ % 2); if (ripe === last) break; }
  });

  bird(g, 258, 264, 1.05, 1, { coat: D.sky, belly: D.cream, wing: D.night, beak: D.gold, ink: D.night }); bird(g, 474, 292, 0.95, -1, { coat: D.cream, belly: D.oat, wing: D.rose, beak: D.gold, ink: D.night });

  // Her goats, a kid beside its mother, and a partridge.
  // What they wear lies on whole knots, three rows of it from `top` knots above the ground, and only where all of it fits.
  const wear = (size, top, step, row, put) => p => { for (let j = 0; j < 3; j++) for (let i = -3; i < 12; i++) { const x = i * step + (j & 1 ? step / 2 : 0), y = j * row - top; if ([[0, -5], [5, 0], [0, 5], [-5, 0]].every(([a, b]) => inside(p, (x + a) / size, (y + b) / size)) && x > -17 * size) put(x / size, y / size, 1 / size, (i + j) & 1); } };
  const lozenge = (a, b, inner) => (x, y, k, odd) => { gem(g, x, y, 5.4 * k, odd ? a : b); gem(g, x, y, 2.4 * k, inner); };
  const small = (a, b, inner) => (x, y, k, odd) => { gem(g, x, y, 4.4 * k, odd ? a : b); bar(g, x - k, y - k, 2 * k, 2 * k, inner); };
  const blossom = (a, b, inner) => (x, y, k, odd) => { bar(g, x - k, y - 4 * k, 2 * k, 8 * k, odd ? a : b); bar(g, x - 4 * k, y - k, 8 * k, 2 * k, odd ? a : b); bar(g, x - k, y - k, 2 * k, 2 * k, inner); };
  goat(g, 700, 510, 1.72, 1, { body: D.night, far: D.coal, horn: D.cream, back: D.sky, hoof: D.sky, eye: D.gold, band: D.cream, bell: D.gold, coat: wear(1.72, 98, 14, 12, lozenge(D.cream, D.sky, D.night)) });
  goat(g, 975, 356, 1.28, 1, { body: D.gold, far: D.ochre, horn: D.cream, back: D.bark, hoof: D.bark, eye: D.bark, band: D.night, bell: D.cream, coat: wear(1.28, 74, 12, 9, blossom(D.bark, D.rose, D.cream)) });
  goat(g, 1190, 516, 1.2, -1, { body: D.cream, far: D.oat, horn: D.night, back: D.sky, hoof: D.night, eye: D.night, band: D.rose, bell: D.gold, coat: wear(1.2, 69, 10, 8, small(D.night, D.rose, D.cream)) });
  kid(g, 1096, 546, 0.62, -1, { body: D.cream, far: D.oat, hoof: D.night, eye: D.night, spot: D.rose });
  bird(g, 930, 616, 0.9, 1, { coat: D.gold, belly: D.cream, wing: D.bark, beak: D.rose, ink: D.night });

  cat(g, 474, 694, -1, D); dog(g, 646, 694, 1, D); robot(g, 802, 694, D);

  for (const [x, y, s, way, turn, c] of [[612, 206, 1, 1, 0.12, 'cream'], [704, 148, 0.86, 1, 0.3, 'sky'], [788, 214, 0.8, 1, -0.08, 'cream'], [1200, 226, 0.9, -1, 0.2, 'sky']]) swallow(g, x, y, s, way, turn, { back: D[c], front: D[c === 'cream' ? 'oat' : 'cream'], throat: D.rose, beak: D.gold });
  // Stars where the red would stay empty.
  for (const [x, y, s, dye, inner] of [[122, 126, 15, 'cream', 'night'], [474, 118, 12, 'gold', 'night'], [866, 128, 14, 'sky', 'night'], [1066, 112, 11, 'cream', 'rose'], [1252, 122, 14, 'gold', 'night'], [122, 330, 11, 'sky', 'cream'], [584, 296, 11, 'gold', 'rose'], [850, 300, 11, 'cream', 'night'], [1246, 332, 12, 'sky', 'night'], [118, 490, 12, 'gold', 'night']]) {
    gem(g, x, y, s, D[dye]); gem(g, x, y, s * 0.62, D[inner]); gem(g, x, y, s * 0.3, D[dye]); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) gem(g, x + u * s * 1.34, y + v * s * 1.34, s * 0.25, D[dye]);
  }
  // The meadow in front, in rows, each kind in its turn.
  const beds = [['tulip', 30, 'ruby', 'gold'], ['daisy', 24, 'cream', 'gold'], ['hyacinth', 34, 'sky', 'cream'], ['poppy', 26, 'ruby'], ['daisy', 22, 'gold', 'night'], ['tulip', 28, 'gold', 'ruby'], ['hyacinth', 32, 'rose', 'cream'], ['daisy', 24, 'white', 'rose'], ['poppy', 28, 'cream'], ['daisy', 22, 'sky', 'cream']];
  let next = 0;
  const plant = (x, y) => {
    const [kind, tall, dye, inner] = beds[next % beds.length], h = tall + rnd() * 5, box = [x - 14, y - h - 12, x + 14, y + 3];
    if (box[0] < F + 6 || box[2] > W - F - 6 || box[3] > H - F - 8 || y < Math.min(far(x), right(x), mid(x), front(x)) + 6 || !free(...box)) return;
    keep(...box); flowers[kind](Math.round(x), Math.round(y), h, dye, inner); next += 1;
  };
  for (const [y, from] of [[752, 92], [800, 112], [848, 90]]) for (let x = from; x < W - F; x += 41) plant(x + (rnd() - 0.5) * 9, y + (rnd() - 0.5) * 16);
  for (const [x, y] of [[104, 640], [150, 622], [196, 650], [238, 636], [92, 700], [170, 704], [228, 698], [560, 560], [860, 660], [905, 700], [1030, 600], [1072, 590], [1120, 610], [1166, 574], [1216, 596], [1270, 580], [1010, 660], [1060, 706], [1150, 664], [1240, 690], [1290, 650], [860, 420], [1130, 400]]) plant(x, y);
  for (let i = 0; i < 260; i++) { const x = F + 10 + rnd() * (W - 2 * F - 20), y = 700 + rnd() * (H - F - 708), s = 9 + rnd() * 6; if (!free(x - 6, y - s, x + 6, y + 2)) continue; keep(x - 16, y - s - 6, x + 16, y + 6); blade(x, y, s); }
  g.restore();

  // Its frame inside a dark edge: a row of tiles, no two neighbours alike, the same one in all four corners, and a narrow band of
  // little diamonds. Every step is a whole number of knots, so everything is whole and sits in the middle of its place.
  for (const [x, y, w, h] of [[0, 0, W, F], [0, H - F, W, F], [0, 0, F, H], [W - F, 0, F, H]]) bar(g, x, y, w, h, D.night);
  const ring = (at, wide, dye) => { for (const [x, y, w, h] of [[at, at, W - 2 * at, wide], [at, H - at - wide, W - 2 * at, wide], [at, at, wide, H - 2 * at], [W - at - wide, at, wide, H - 2 * at]]) bar(g, x, y, w, h, dye); };
  ring(5, 2, D.gold); ring(41, 2, D.gold); ring(45, 18, D.r1); ring(63, 2, D.gold);
  const tile = (x, y, kind, base) => {
    const ink = D[base === 'moss' || base === 'r4' ? 'cream' : 'night'], extra = D[{ gold: 'rose', cream: 'rose', oat: 'rose', r4: 'gold', moss: 'bark', sky: 'bark' }[base]], B = D[base];
    bar(g, x - 14, y - 14, 28, 28, B);
    if (kind === 'diamond') { gem(g, x, y, 11.4, ink); gem(g, x, y, 7.4, B); gem(g, x, y, 3.4, extra); }
    else if (kind === 'cross') { bar(g, x - 2, y - 10, 4, 20, ink); bar(g, x - 10, y - 2, 20, 4, ink); for (const u of [-1, 1]) for (const v of [-1, 1]) bar(g, x + u * 7 - 2, y + v * 7 - 2, 4, 4, extra); }
    else if (kind === 'flower') rosette(g, x, y, 11.6, 8, [[1, ink], [0.68, B], [0.38, extra]], null);
    else if (kind === 'square') for (const [r, dye] of [[11, ink], [8, B], [5, ink], [2, extra]]) bar(g, x - r, y - r, 2 * r, 2 * r, dye);
    else if (kind === 'spindles') for (const k of [-1, 0, 1]) gem(g, x + k * 7, y, 3.4, k ? ink : extra, 2.9);
    else if (kind === 'sprig') { bar(g, x - 1, y - 8, 2, 19, ink); gem(g, x, y - 8, 3.4, extra); for (const v of [7, 1, -5]) for (const m of [-1, 1]) leaf(g, x + m, y + v, 9.4, m < 0 ? Math.PI + 0.7 : -0.7, ink, { fat: 0.27, bend: 0 }); }
    else if (kind === 'four') for (const u of [-1, 1]) for (const v of [-1, 1]) gem(g, x + u * 6, y + v * 6, 5.4, u === v ? ink : extra);
    else { gem(g, x, y, 11.4, ink); bar(g, x - 8, y - 8, 16, 16, ink); gem(g, x, y, 6.4, B); bar(g, x - 2, y - 2, 4, 4, extra); }
  };
  const kinds = ['diamond', 'cross', 'flower', 'square', 'spindles', 'sprig', 'four', 'star'], bases = ['cream', 'gold', 'sky', 'oat', 'moss', 'cream', 'r4'];
  const row = (n, step, put) => { let k = 'star', b = 'gold'; for (let i = 1; i < n; i++) { const kk = pick(kinds.filter(c => c !== k && (i < n - 1 || c !== 'star'))), bb = pick(bases.filter(c => c !== b && (i < n - 1 || c !== 'gold'))); put(24 + i * step, k = kk, b = bb); } };
  row(36, 37, (x, k, b) => tile(x, 24, k, b)); row(36, 37, (x, k, b) => tile(x, H - 24, k, b)); row(24, 37, (y, k, b) => tile(24, y, k, b)); row(24, 37, (y, k, b) => tile(W - 24, y, k, b));
  for (const x of [24, W - 24]) for (const y of [24, H - 24]) tile(x, y, 'star', 'gold');
  const bead = (x, y, dye) => { gem(g, x, y, 5.4, D.oat); gem(g, x, y, 2.4, D[dye]); };
  let was = 'gold';
  const beads = (n, put) => { for (let i = 0; i <= n; i++) put(54 + i * 12, was = pick(['gold', 'sky', 'rose', 'night'].filter(c => c !== was))); };
  beads(106, (x, d) => { bead(x, 54, d); bead(x, H - 54, d); }); beads(69, (y, d) => { bead(54, y, d); bead(W - 54, y, d); });
  return L.finish();
}
