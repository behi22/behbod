// The backgammon board as models for blender/build_nard.py, walnut and bone: a two-halved case with rails, a raised bar and a
// bear-off tray, leather fields with inlaid bone and oxblood points edged in brass, khatam as a thin inlaid frame round each
// half, brass corner caps, hinges and latches; a turned checker of each side with a brass centre, a bone die and the leather
// cup. Runs in the page that blender/nard_pictures.mjs opens; every size is the game's own (web/src/games/pure/bglayout.js).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { strip } from '/src/khatam.js';
import { S, CUP } from '/src/games/pure/bglayout.js';
import { FACES } from '/src/games/pure/bgdice.js';

const LOOK = {
  case: ['#5a3920', '#2a170c', '#7d5537'], field: '#2c1d14', pts: ['#e4d8bd', '#6a1d16'], brass: '#c9a25a',
  you: '#e9dcbf', bot: '#1f1510', die: ['#efe3c8', '#0e0a08'], cup: '#5a1c15', felt: '#234a41',
};
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
function texture(c, wrap = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Walnut: long wavy grain lines, darker and lighter, and fine pores.
function woodTex(base, dark, light, seed, w, h) {
  const c = canvas(w, h), g = c.getContext('2d'), r = rng(seed), k = w / 2048;
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 300; i++) {
    const y = r() * h, amp = (1 + r() * 6) * k, ph = r() * 6, wl = (160 + r() * 420) * k;
    g.strokeStyle = r() < 0.62 ? dark : light; g.globalAlpha = 0.05 + r() * 0.22; g.lineWidth = (0.6 + r() * 2.6) * k;
    g.beginPath();
    for (let x = 0; x <= w; x += 16 * k) g.lineTo(x, y + Math.sin(x / wl + ph) * amp + Math.sin(x / (37 * k) + ph * 3) * 0.6 * k);
    g.stroke();
  }
  g.globalAlpha = 0.18; g.fillStyle = dark;
  for (let i = 0; i < 2600; i++) g.fillRect(r() * w, r() * h, (2 + r() * 6) * k, 0.8 * k);
  g.globalAlpha = 1;
  return c;
}
// One half's field: leather, six points a side with a quiet grain, each edged in a hairline of brass.
function fieldTex(left, k) {
  const w = Math.round((S.FX1 - S.FX0) * k), h = Math.round(2 * S.FY * k), c = canvas(w, h), g = c.getContext('2d'), r = rng(left ? 9 : 5);
  g.fillStyle = LOOK.field; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 14000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.07)' : 'rgba(255,235,210,.028)'; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  // The leather darkens a touch toward the rails, where hands never wear it.
  const sh = g.createLinearGradient(0, 0, 0, h);
  sh.addColorStop(0, 'rgba(0,0,0,.22)'); sh.addColorStop(0.12, 'rgba(0,0,0,0)'); sh.addColorStop(0.88, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.22)');
  g.fillStyle = sh; g.fillRect(0, 0, w, h);
  const pw = S.PW * k, len = S.PLEN * k, e = 0.0011 * k, inset = 0.0013 * k;
  for (let col = 0; col < 6; col++) {
    const fromBar = left ? 5 - col : col;
    for (const far of [true, false]) {
      const dark = (fromBar + (far ? 1 : 0)) % 2 === 1;
      const x0 = col * pw, base = far ? 0 : h, tip = far ? len : h - len, a = x0 + inset, b = x0 + pw - inset, dir = far ? 1 : -1;
      g.fillStyle = LOOK.brass;
      g.beginPath(); g.moveTo(a - e, base); g.lineTo(b + e, base); g.lineTo(x0 + pw / 2, tip + dir * e * 2.4); g.closePath(); g.fill();
      g.save();
      g.beginPath(); g.moveTo(a, base); g.lineTo(b, base); g.lineTo(x0 + pw / 2, tip); g.closePath(); g.clip();
      const gr = g.createLinearGradient(0, base, 0, tip);
      const [c0, c1] = dark ? [LOOK.pts[1], '#4e1410'] : [LOOK.pts[0], '#d6c7a4'];
      gr.addColorStop(0, c0); gr.addColorStop(1, c1);
      g.fillStyle = gr; g.fillRect(x0, Math.min(base, tip) - 2, pw, len + 4);
      for (let i = 0; i < 60; i++) {
        const xx = x0 + r() * pw;
        g.strokeStyle = dark ? 'rgba(0,0,0,.16)' : 'rgba(120,90,50,.10)'; g.lineWidth = 0.5 + r();
        g.beginPath(); g.moveTo(xx, Math.min(base, tip)); g.lineTo(xx + (r() - 0.5) * 5, Math.max(base, tip)); g.stroke();
      }
      g.restore();
    }
  }
  return c;
}
// A khatam band `len` by `bw` millimetres, mitred at both ends, its outer edge along the top of the picture.
function khatamTex(len, bw, k) {
  const c = canvas(Math.round(len * k), Math.round(bw * k)), g = c.getContext('2d');
  g.scale(k, k);
  strip(g, len, bw, true);
  return c;
}
// The dice faces, bone with dimpled dark pips: three across, two down, in the order of FACES.
function diceTex(s) {
  const c = canvas(s * 3, s * 2), g = c.getContext('2d'), r = rng(17);
  const SP = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  FACES.forEach((v, f) => {
    const ox = (f % 3) * s, oy = Math.floor(f / 3) * s;
    g.fillStyle = LOOK.die[0]; g.fillRect(ox, oy, s, s);
    // Bone's own faint grain.
    for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(150,120,80,${0.03 + r() * 0.05})`; g.lineWidth = 1; const y = oy + r() * s; g.beginPath(); g.moveTo(ox, y); g.lineTo(ox + s, y + (r() - 0.5) * 8); g.stroke(); }
    for (const [a, b] of SP[v]) {
      const x = ox + s / 2 + a * s * 0.25, y = oy + s / 2 + b * s * 0.25, rr = s * (v === 1 ? 0.14 : 0.105);
      g.fillStyle = LOOK.die[1]; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
      // The dimple's lit lower edge.
      g.strokeStyle = 'rgba(120,96,70,.55)'; g.lineWidth = s / 90; g.beginPath(); g.arc(x, y, rr - s / 180, 0.4, 2.7); g.stroke();
    }
  });
  return c;
}
// Tooled leather for the cup: a deep oxblood with a fine pebble grain, and a gold tooled band.
function leatherTex(w, h) {
  const c = canvas(w, h), g = c.getContext('2d'), r = rng(23);
  g.fillStyle = LOOK.cup; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.12)' : 'rgba(255,200,170,.05)'; g.beginPath(); g.arc(r() * w, r() * h, 0.6 + r() * 1.6, 0, 7); g.fill(); }
  g.save();
  g.translate(0, h * 0.18);
  strip(g, w, h * 0.12, false);
  g.restore();
  // Stitches down the seam.
  g.strokeStyle = 'rgba(226,190,120,.75)'; g.lineWidth = 2; g.setLineDash([7, 6]);
  g.beginPath(); g.moveTo(8, 0); g.lineTo(8, h); g.stroke();
  return c;
}

const plain = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const drawn = (map, roughness) => new THREE.MeshStandardMaterial({ map, roughness });
const group = (name, ...of) => { const g = new THREE.Group(); g.name = name; g.add(...of); return g; };
const lathe = (pts, mat, seg = 72) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat);
const brass = plain(LOOK.brass, 0.3, 1);

function board() {
  const g = group('board'), woodX = texture(woodTex(...LOOK.case, 3, 2048, 512), true), woodZ = woodX.clone();
  woodZ.center.set(0.5, 0.5); woodZ.rotation = Math.PI / 2;
  const caseX = drawn(woodX, 0.42), caseZ = drawn(woodZ, 0.42), felt = plain('#1d130d', 0.95);
  const box = (x0, x1, y0, y1, z0, z1, mat, r = 0.0011) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 2, r), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    g.add(m);
  };
  const flat = (x0, x1, z0, z1, y, mat) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    g.add(m);
  };
  const { L, W, TOP, FLOOR, RAIL, FX0, FX1, FY, DIV, FIELD } = S;
  for (const s of [1, -1]) {
    const X = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)];
    box(...X(0.0005, L / 2), 0, FLOOR, -W / 2, W / 2, caseX);
    box(...X(0.0005, L / 2), FLOOR - 0.001, TOP, FY, W / 2, caseX);
    box(...X(0.0005, L / 2), FLOOR - 0.001, TOP, -W / 2, -FY, caseX);
    box(...X(L / 2 - RAIL, L / 2), FLOOR - 0.001, TOP, -FY + 0.0005, FY - 0.0005, caseZ);
    box(...X(0.0005, FX0), FLOOR - 0.001, TOP, -FY + 0.0005, FY - 0.0005, caseZ);
    box(...X(FX1, FX1 + DIV), FLOOR - 0.001, TOP - 0.008, -FY + 0.0005, FY - 0.0005, caseZ, 0.0009);
    // The tray's cross piece splits it into your half and the bot's; the left half's channel holds the cup's spare dice.
    if (s > 0) box(FX1 + DIV + 0.0005, L / 2 - RAIL - 0.0005, FLOOR, TOP - 0.012, -0.004, 0.004, caseZ, 0.0007);
    flat(...X(FX0, FX1), -FY, FY, FIELD, drawn(texture(fieldTex(s < 0, 4000)), 0.66));
    flat(...X(FX1 + DIV, L / 2 - RAIL), -FY, FY, FIELD, felt);
    // Khatam round each half on the rail tops, a quiet inlaid frame: four strips, their ends mitred.
    const bw = 11, xa = 0.0005 + FX0 / 2, xb = L / 2 - RAIL / 2, za = -(FY + RAIL / 2), zb = FY + RAIL / 2;
    const lx = (xb - xa) * 1000 + bw, lz = (zb - za) * 1000 + bw;
    const tx = texture(khatamTex(lx, bw, 9)), tz = texture(khatamTex(lz, bw, 9));
    const band = (tex, len, cx, cz, rot) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len / 1000, bw / 1000), drawn(tex, 0.35)), holder = new THREE.Group(), p = m.geometry.attributes.position, uv = m.geometry.attributes.uv;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { p.setX(i, p.getX(i) - Math.sign(p.getX(i)) * bw / 1000); uv.setX(i, (p.getX(i) * 1000) / len + 0.5); }
      m.rotation.x = -Math.PI / 2;
      holder.add(m);
      holder.position.set(cx, TOP + 0.0003, cz);
      holder.rotation.y = rot;
      g.add(holder);
    };
    band(tx, lx, s * (xa + xb) / 2, za, 0);
    band(tx, lx, s * (xa + xb) / 2, zb, Math.PI);
    band(tz, lz, s * xb, 0, -s * Math.PI / 2);
    band(tz, lz, s * xa, 0, s * Math.PI / 2);
    // Brass caps over the outer corners, and a latch plate in the middle of each end.
    for (const sz of [-1, 1]) {
      const [c0, c1] = X(L / 2 - 0.014, L / 2 + 0.0008), [z0, z1] = [sz * (W / 2 - 0.014), sz * (W / 2 + 0.0008)].sort((a, b) => a - b);
      box(c0, c1, -0.0004, TOP + 0.0006, z0, z1, brass, 0.0008);
    }
    box(...X(L / 2, L / 2 + 0.0022), TOP * 0.25, TOP * 0.75, -0.016, 0.016, brass, 0.0006);
    box(...X(L / 2 + 0.0016, L / 2 + 0.0042), TOP * 0.42, TOP * 0.58, -0.004, 0.004, brass, 0.0008);
  }
  // The hinges where the halves fold: a brass barrel at each end of the bar, its leaves on the case's near and far faces.
  const knuckle = new THREE.CylinderGeometry(0.0036, 0.0036, 0.009, 24);
  for (const sz of [-1, 1]) {
    const m = new THREE.Mesh(knuckle, brass);
    m.rotation.x = Math.PI / 2;
    m.position.set(0, TOP - 0.0034, sz * (W / 2 + 0.0026));
    g.add(m);
    box(-0.016, 0.016, TOP * 0.3, TOP - 0.002, ...[sz * (W / 2 - 0.0002), sz * (W / 2 + 0.0012)].sort((a, b) => a - b), brass, 0.0005);
  }

  return g;
}

// Turned, a groove round the top, a brass centre let in.
function checker(side) {
  const { CR, CT } = S;
  const body = lathe([[0, 0], [CR - 0.0009, 0], [CR, 0.0009], [CR, CT - 0.0014], [CR - 0.0004, CT - 0.0004], [CR - 0.0014, CT], [CR * 0.8, CT], [CR * 0.785, CT - 0.0008],
    [CR * 0.7, CT - 0.0008], [CR * 0.685, CT], [CR * 0.44, CT], [CR * 0.43, CT - 0.0006], [0, CT - 0.0006]], plain(side ? LOOK.bot : LOOK.you, side ? 0.3 : 0.36), 64);
  const inlay = new THREE.Mesh(new THREE.CylinderGeometry(CR * 0.42, CR * 0.42, 0.0003, 48), brass);
  inlay.position.y = CT - 0.0006 + 0.00015;
  return group(`checker${side}`, body, inlay);
}

// A rounded bone cube, its faces' picture wrapped side by side. Satin, not glossy: a shine over the top face would wash
// its pips out.
function die() {
  const { DS } = S, geo = new RoundedBoxGeometry(DS, DS, DS, 4, DS * 0.15), p = geo.attributes.position, uv = geo.attributes.uv;
  // The cube's corners come side by side, +x, -x, +y, -y, +z, -z, each side with its own rounded edges.
  for (let i = 0; i < p.count; i++) {
    const f = Math.floor((i * 6) / p.count), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let [u, v] = [[-z, y], [z, y], [x, -z], [x, z], [x, y], [-x, y]][f];
    u = Math.min(1, Math.max(0, u / DS + 0.5)); v = Math.min(1, Math.max(0, v / DS + 0.5));
    uv.setXY(i, ((f % 3) + u) / 3, 1 - (Math.floor(f / 3) + 1 - v) / 2);
  }
  return group('die', new THREE.Mesh(geo, drawn(texture(diceTex(256)), 0.55)));
}

// Tooled leather, a brass rim and foot, a dark felt lining. Each profile runs so that its front faces look out.
function cup() {
  const { r: R, h: H, in0, in1, floor } = CUP, leather = drawn(texture(leatherTex(1024, 512)), 0.55);
  const wall = lathe([[R * 0.93, 0.004], [R * 0.95, 0.012], [R, H - 0.005]], leather), uv = wall.geometry.attributes.uv;
  // The leather's picture carries on to the foot at the size it has above.
  for (let i = 0; i < uv.count; i += 3) uv.setY(i, 0.43);
  return group('cup', wall,
    lathe([[in1, H - 0.004], [in0, floor], [0.0001, floor]], plain(LOOK.felt, 1)),
    lathe([[R * 0.9, 0.0024], [R * 0.9, 0], [R * 0.97, 0], [R * 0.985, 0.0015], [R * 0.985, 0.0055], [R * 0.95, 0.0062], [R * 0.93, 0.0062]], brass),
    // Its underside, seen as it tips over: leather with a brass boss.
    lathe([[0.0001, 0.0024], [R * 0.9, 0.0024]], leather),
    lathe([[0.0001, 0.0009], [R * 0.24, 0.0012], [R * 0.27, 0.0024]], brass),
    lathe([[in1, H - 0.0055], [R + 0.0012, H - 0.0055], [R + 0.0016, H - 0.0035], [R + 0.0012, H], [R - 0.0005, H + 0.0008], [in1, H], [in1, H - 0.0055]], brass));
}

export function models() {
  const scene = new THREE.Scene();
  scene.add(board(), checker(0), checker(1), die(), cup());
  scene.updateMatrixWorld(true);
  return new GLTFExporter().parseAsync(scene, { binary: true, maxTextureSize: 4096 });
}
