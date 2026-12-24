// The lounge's rug: a Tabriz with a medallion, flowers on curling vines, and a border of palmettes.
import { loom, TAU } from './loom.mjs';
import { lobed, rosette, leaf, palmette, bud, vine, spiral, edges, steps, stripe, candy } from './motifs.mjs';

// A ground of its own inside an outline: a strip of plain ground along the outline, and no crumb of a flower it cut.
const inside = (L, path, ground, f) => {
  const { g, D } = L;
  g.save(); g.clip(path); f(); g.strokeStyle = D[ground]; g.lineWidth = 9; g.stroke(path); L.tidy(ground, 30); g.restore();
};

// A ground of spirals: every scroll curls round a flower, throws leaves and buds, and hands on to the next one.
function scrolls(L, ground, [x0, y0, x1, y1], pitch, look, seed = 0) {
  const { g, D } = L, nx = Math.max(1, Math.round((x1 - x0) / pitch)), sx = (x1 - x0) / nx, ny = Math.max(1, Math.round((y1 - y0) / (sx * 0.94))), sy = (y1 - y0) / ny;
  const at = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) at.push([x0 + (i + 0.5) * sx, y0 + (j + 0.5) * sy, (i + j) % 2 ? 1 : -1, i, j]);
  for (const [x, y, way, i, j] of at) {
    const R = sx * 0.47, a0 = way > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    vine(g, spiral(x, y, R, R * 0.36, a0, 1.1, way), D[look.vine], look.wide || 2.1, R * 0.3, (u, v, d, side, t) => {
      const k = (i * 3 + j * 5 + Math.round(t * 9) + seed) % 5, out = side * way;
      if (k === 1 && t < 0.8) bud(g, u, v, R * 0.2, d + side * 1.0, D[look.buds[(i + j) % look.buds.length]], D[look.leaves[0]], D[look.line]);
      // Leaves bow with the scroll, big on its outside, small within; the biggest carry a rib.
      else leaf(g, u, v, R * (out < 0 ? 0.52 - 0.12 * t : 0.3), d + side * 0.62, D[look.leaves[k % look.leaves.length]], { bend: side * 0.34, fat: 0.3, rib: out < 0 && k % 2 ? D[look.vine === look.leaves[k % look.leaves.length] ? look.eye : look.vine] : null });
    });
  }
  for (const [x, y, way, i, j] of at) {
    const k = (i + 2 * j + seed) % look.flowers.length, f = look.flowers[k], R = sx * 0.47;
    if (f.kind === 'palmette') palmette(g, x, y, R * 0.36, (way > 0 ? 0 : Math.PI) + 0.35 * way, Object.fromEntries(Object.entries(f.dyes).map(([a, b]) => [a, D[b]])));
    else rosette(g, x, y, R * 0.33, 8, f.rings.map(([a, b]) => [a, D[b]]), D[look.line]);
  }
  // On the seams between scrolls, a row of smaller flowers that ties them.
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) rosette(g, x0 + i * sx, y0 + j * sy, sx * 0.115, 8, look.small.map(([a, b]) => [a, D[b]]), D[look.line]);
  const sprig = (r, wings) => (x, y, n) => {
    for (let m = 0; m < wings; m++) leaf(g, x, y, r * 1.75, n * 2.4 + (m * TAU) / wings, D[look.leaves[(n + m) % look.leaves.length]], { fat: 0.34, bend: 0.2 });
    rosette(g, x, y, r, n % 2 ? 5 : 6, [[1, D[look.buds[n % look.buds.length]]], [0.45, D[look.eye]]], r > 4 ? D[look.line] : null, 0.9);
  };
  L.fill(ground, sx * 0.085, 2600, sprig(sx * 0.052, 3), [x0, y0, x1, y1]);
  L.fill(ground, sx * 0.05, 1500, sprig(sx * 0.03, 2), [x0, y0, x1, y1]);
}

// A scalloped field with bands of even width round it: rings of [width, dye], from the outside in.
function framed(g, D, path, rings, dye) {
  let k = rings.reduce((a, [w]) => a + w, 0);
  for (const [w, c] of rings) { g.strokeStyle = D[c]; g.lineWidth = 2 * k; g.stroke(path); k -= w; }
  g.fillStyle = D[dye]; g.fill(path);
}

export function tabriz() {
  // 3.30 by 4.60 m, a quarter of it, 2.2 mm a knot.
  const W = 750, H = 1045;
  const L = loom(W, H, { ivory: '#dccfb2', navy: '#1c2c45', madder: '#8a2f27', rose: '#c4826c', camel: '#b98d52', blue: '#54788c', sky: '#92adb2', olive: '#66693c', ink: '#17161c', cream: '#efe6d0' });
  const { g, D } = L, B = 196, FW = W - B, FH = H - B;
  g.fillStyle = D.ivory; g.fillRect(0, 0, W, H);
  const pal = (outer, mid, inner, heart, calyx, eye = 'cream') => ({ outer: D[outer], mid: D[mid], inner: D[inner], heart: D[heart], calyx: D[calyx], eye: D[eye], line: D.ink });
  // The field.
  g.save(); g.beginPath(); g.rect(0, 0, FW, FH); g.clip();
  scrolls(L, 'ivory', [0, 0, FW, FH], 139, { vine: 'olive', leaves: ['olive', 'blue', 'olive', 'camel'], buds: ['madder', 'rose', 'blue', 'camel'], line: 'ink', eye: 'cream',
    small: [[1, 'blue'], [0.72, 'cream'], [0.36, 'madder']],
    flowers: [{ kind: 'palmette', dyes: { outer: 'madder', mid: 'rose', inner: 'navy', heart: 'camel', calyx: 'olive', eye: 'cream', line: 'ink' } }, { rings: [[1, 'navy'], [0.8, 'sky'], [0.52, 'madder'], [0.24, 'cream']] },
      { kind: 'palmette', dyes: { outer: 'blue', mid: 'sky', inner: 'madder', heart: 'cream', calyx: 'olive', eye: 'navy', line: 'ink' } }, { rings: [[1, 'madder'], [0.8, 'rose'], [0.52, 'navy'], [0.24, 'camel']] }] });
  // The corners: a quarter of a second medallion.
  const corner = lobed(FW, FH, 312, 16, 0.12, 1.18), rim = [[4, 'ivory'], [2.4, 'ink'], [5, 'camel'], [2, 'ink'], [13, 'cream'], [2.4, 'ink']];
  framed(g, D, corner, rim, 'madder');
  inside(L, corner, 'madder', () => {
    scrolls(L, 'madder', [FW - 330, FH - 396, FW, FH], 110, { vine: 'camel', leaves: ['sky', 'olive', 'camel', 'blue'], buds: ['cream', 'rose', 'sky', 'camel'], line: 'ink', eye: 'navy', wide: 1.5,
      small: [[1, 'cream'], [0.7, 'navy'], [0.34, 'camel']],
      flowers: [{ rings: [[1, 'navy'], [0.8, 'cream'], [0.5, 'rose'], [0.24, 'navy']] }, { kind: 'palmette', dyes: { outer: 'cream', mid: 'camel', inner: 'navy', heart: 'sky', calyx: 'olive', eye: 'madder', line: 'ink' } }] }, 1);
    framed(g, D, lobed(FW, FH, 138, 12, 0.13, 1.18), [[2, 'ink'], [5, 'camel'], [2, 'ink']], 'navy');
    palmette(g, FW - 58, FH - 68, 50, -0.7, pal('cream', 'rose', 'madder', 'sky', 'olive'));
    for (const [u, v, r] of [[104, 26, 0.2], [24, 124, -1.6], [112, 78, -0.3], [66, 138, -1.2]]) { leaf(g, FW - u, FH - v, 26, r - 2.2, D.sky, { bend: 0.3, line: null }); rosette(g, FW - u, FH - v, 9, 6, [[1, D.rose], [0.5, D.cream]], D.ink); }
  });
  // The pendants on the long axis: a shield of flowers, then a finial.
  vine(g, t => [0, 440 + t * 260], D.ink, 3);
  framed(g, D, lobed(0, 556, 54, 8, 0.2, 1.36), [[2.2, 'ink'], [4, 'camel'], [2, 'ink'], [8, 'cream'], [2, 'ink']], 'madder');
  palmette(g, 0, 556, 44, Math.PI, pal('sky', 'cream', 'navy', 'rose', 'olive'));
  framed(g, D, lobed(0, 676, 25, 8, 0.2, 1.4), [[2, 'ink'], [4, 'camel'], [2, 'ink']], 'navy'); rosette(g, 0, 676, 17, 8, [[1, D.cream], [0.6, D.madder], [0.3, D.camel]], D.ink);
  palmette(g, 0, 752, 25, Math.PI, pal('madder', 'rose', 'navy', 'camel', 'olive'));
  // The medallion: sixteen lobes, ring in ring.
  const med = lobed(0, 0, 306, 16, 0.12, 1.36);
  framed(g, D, med, [[4, 'ivory'], [2.4, 'ink'], [6, 'camel'], [2.2, 'ink'], [15, 'cream'], [2.4, 'ink']], 'navy');
  // A string of flowers along its cream rim.
  for (let i = 0; i < 80; i++) { const a = ((i + 0.5) / 80) * TAU, lob = 1 - 0.12 + 0.12 * Math.abs(Math.cos(a * 8)) ** 0.7, u = Math.sin(a) * 306 * lob, v = Math.cos(a) * 306 * lob * 1.36, l = Math.hypot(u, v); rosette(g, u + (u / l) * 9.6, v + (v / l) * 9.6, 5, 5, [[1, i % 2 ? D.madder : D.blue], [0.4, D.camel]], null); }
  inside(L, med, 'navy', () => {
    scrolls(L, 'navy', [0, 0, 312, 420], 104, { vine: 'camel', leaves: ['sky', 'olive', 'blue', 'camel'], buds: ['cream', 'rose', 'camel', 'sky'], line: 'ink', eye: 'madder', wide: 1.5,
      small: [[1, 'rose'], [0.7, 'cream'], [0.34, 'madder']],
      flowers: [{ kind: 'palmette', dyes: { outer: 'madder', mid: 'rose', inner: 'cream', heart: 'blue', calyx: 'olive', eye: 'navy', line: 'ink' } }, { rings: [[1, 'cream'], [0.78, 'madder'], [0.5, 'camel'], [0.24, 'navy']] }, { kind: 'palmette', dyes: { outer: 'cream', mid: 'camel', inner: 'madder', heart: 'sky', calyx: 'olive', eye: 'cream', line: 'ink' } }] }, 2);
  });
  framed(g, D, lobed(0, 0, 151, 12, 0.15, 1.3), [[2.2, 'ink'], [5, 'camel'], [2, 'ink'], [11, 'cream'], [2.2, 'ink']], 'madder');
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; palmette(g, Math.sin(a) * 112, Math.cos(a) * 112 * 1.3, 22, Math.PI - a, pal(i % 2 ? 'cream' : 'sky', 'camel', 'navy', 'rose', 'olive')); }
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU; rosette(g, Math.sin(a) * 96, Math.cos(a) * 96 * 1.3, 9, 6, [[1, D.navy], [0.6, D.cream], [0.3, D.madder]], D.ink); }
  L.fill('madder', 5.5, 900, (x, y, n) => rosette(g, x, y, 4.4, 5, [[1, n % 2 ? D.camel : D.rose], [0.4, D.navy]], null), [0, 0, 170, 220]);
  rosette(g, 0, 0, 76, 16, [[1, D.navy], [0.93, D.camel], [0.86, D.cream], [0.62, D.blue], [0.48, D.cream], [0.36, D.madder], [0.16, D.camel]], D.ink);
  L.tidy('ivory', 52);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; leaf(g, Math.sin(a) * 34, Math.cos(a) * 34, 22, Math.PI / 2 - a, D.sky, { bend: 0, fat: 0.24, line: D.ink }); }
  g.restore();
  // The borders, from the edge in.
  edges(L, B, (e, reach) => {
    const row = (v, pitch, draw) => { const { n, d } = steps(reach, v, pitch); for (let i = 0; i <= n; i++) draw(i * d, v, i, d); };
    let v = 0;
    const band = (wide, dye) => { stripe(e, reach, v, wide, D[dye]); v += wide; return v - wide / 2; };
    band(9, 'navy'); candy(e, reach, v, 5, D.madder, D.cream); v += 5; band(2, 'ink');
    let m = band(24, 'camel');
    row(m, 34, (u, y, i, d) => { vine(e, t => [u + d * t, y + (i % 2 ? 1 : -1) * 6 * Math.sin(t * Math.PI)], D.ink, 1.3); rosette(e, u, y, 8.5, 8, [[1, i % 2 ? D.navy : D.madder], [0.62, D.cream], [0.3, i % 2 ? D.madder : D.navy]], D.ink); for (const s of [-1, 1]) leaf(e, u + d / 2, y + s * 7, 7, 0, D.olive, { bend: 0 }); });
    band(2, 'ink'); band(4, 'cream'); band(2, 'ink');
    m = band(96, 'navy');
    row(m, 112, (u, y, i, d) => {
      const up = i % 2 ? 1 : -1;
      // A vine that swings from flower to flower, and two long leaves bowing round each.
      vine(e, t => [u + d * t, y + up * 30 * Math.cos(t * Math.PI)], D.camel, 2.4, 17, (x, yy, a, s, t) => { if (t > 0.18 && t < 0.82) leaf(e, x, yy, 21, a + s * 0.7, D[s > 0 ? 'olive' : 'blue'], { bend: s * 0.3, fat: 0.32 }); });
      rosette(e, u + d / 2, y, 17, 8, [[1, D.camel], [0.8, D.cream], [0.52, D.blue], [0.26, D.madder]], D.ink);
      for (const s of [-1, 1]) leaf(e, u + s * 9, y + up * 40, 50, s > 0 ? -0.16 * up : Math.PI + 0.16 * up, D.madder, { bend: -s * up * 0.28, fat: 0.26, line: D.rose, rib: D.camel });
    });
    row(m, 112, (u, y, i) => { const up = i % 2 ? 1 : -1; palmette(e, u, y - up * 3, 41, up > 0 ? 0 : Math.PI, i % 2 ? pal('madder', 'rose', 'cream', 'blue', 'olive', 'navy') : pal('cream', 'camel', 'madder', 'sky', 'olive')); });
    band(2, 'ink'); band(4, 'cream'); band(2, 'ink');
    m = band(28, 'madder');
    row(m, 40, (u, y, i, d) => { vine(e, t => [u + d * t, y + (i % 2 ? 1 : -1) * 8 * Math.sin(t * Math.PI)], D.camel, 1.4, 13, (x, yy, a, s) => leaf(e, x, yy, 8, a + s * 0.8, D.sky, { fat: 0.3 })); rosette(e, u, y, 10, 8, [[1, i % 2 ? D.cream : D.camel], [0.62, D.navy], [0.3, D.rose]], D.ink); });
    band(2, 'ink'); candy(e, reach, v, 5, D.cream, D.navy); v += 5; band(3, 'camel'); band(2, 'ink');
  });
  // What the borders' navy still shows is filled as the field is; both runs meet on a flower at the corner.
  rosette(g, W - 98, H - 98, 36, 12, [[1, D.cream], [0.84, D.madder], [0.6, D.camel], [0.42, D.navy], [0.2, D.cream]], D.ink);
  L.fill('navy', 7, 2600, (x, y, n) => { for (const m of [0, 1]) leaf(g, x, y, 9, n * 2.4 + m * Math.PI, D[n % 2 ? 'olive' : 'sky'], { fat: 0.34 }); rosette(g, x, y, 5, 6, [[1, D[['rose', 'camel', 'cream', 'sky'][n % 4]]], [0.45, D.madder]], null); }, [0, H - 150, W, H]);
  L.fill('navy', 7, 2600, (x, y, n) => { for (const m of [0, 1]) leaf(g, x, y, 9, n * 2.4 + m * Math.PI, D[n % 2 ? 'olive' : 'sky'], { fat: 0.34 }); rosette(g, x, y, 5, 6, [[1, D[['rose', 'camel', 'cream', 'sky'][n % 4]]], [0.45, D.madder]], null); }, [W - 150, 0, W, H]);
  return L.finish();
}
