// The backgammon board in 3D, walnut and bone: a two-halved case with rails, a raised bar and a bear-off tray, leather
// fields with inlaid bone and oxblood points edged in brass, the khatam as a thin inlaid frame round each half, brass
// corner caps, hinges and latches; 30 turned checkers with brass centres, two bone dice, the leather cup, and the round
// walnut table they stand on.
// Built as steps (a generator) so a page can spread the painting over several frames.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { strip } from '../khatam.js';
import { S, CUP } from './pure/bglayout.js';
import { FACES } from './pure/bgdice.js';

export const LOOK = {
  case: ['#5a3920', '#2a170c', '#7d5537'], table: ['#4c2f1c', '#24130a', '#74492c'], field: '#2c1d14', pts: ['#e4d8bd', '#6a1d16'], brass: '#c9a25a',
  you: '#e9dcbf', bot: '#1f1510', die: ['#efe3c8', '#0e0a08'], cup: '#5a1c15', felt: '#234a41', glow: '#3ee6c4', hint: '#b49cff',
};
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
function texture(c, { srgb = true, wrap = false, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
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

// The board's parts and pieces. `phone` paints smaller pictures and uses plainer materials.
export function* buildBoard({ phone = false, maxAniso = 8 } = {}) {
  const k = phone ? 0.5 : 1, aniso = Math.min(8, maxAniso);
  const group = new THREE.Group(), textures = [], geos = new Set(), mats = new Set();
  const keep = (t, ...a) => { const x = texture(t, ...a); x.anisotropy = Math.min(x.anisotropy, aniso); textures.push(x); return x; };
  const Phys = phone ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial;
  const gloss = phone ? {} : { clearcoat: 0.55, clearcoatRoughness: 0.18 };
  const woodX = keep(woodTex(...LOOK.case, 3, 2048 * k, 512 * k), { wrap: true }), woodZ = woodX.clone();
  woodZ.center.set(0.5, 0.5); woodZ.rotation = Math.PI / 2; textures.push(woodZ);
  yield;
  const M = {
    caseX: new Phys({ map: woodX, roughness: 0.42, ...gloss }),
    caseZ: new Phys({ map: woodZ, roughness: 0.42, ...gloss }),
    brass: new THREE.MeshStandardMaterial({ color: LOOK.brass, metalness: 1, roughness: 0.3 }),
    felt: new THREE.MeshStandardMaterial({ color: '#1d130d', roughness: 0.95 }),
  };
  const box = (x0, x1, y0, y1, z0, z1, mat, r = 0.0011) => {
    const geo = r ? new RoundedBoxGeometry(x1 - x0, y1 - y0, z1 - z0, 2, r) : new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    const m = new THREE.Mesh(geo, mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const flat = (x0, x1, z0, z1, y, mat) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const { L, W, TOP, FLOOR, RAIL, FX0, FX1, FY, DIV, FIELD } = S;
  for (const s of [1, -1]) {
    const X = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)];
    box(...X(0.0005, L / 2), 0, FLOOR, -W / 2, W / 2, M.caseX);
    box(...X(0.0005, L / 2), FLOOR - 0.001, TOP, FY, W / 2, M.caseX);
    box(...X(0.0005, L / 2), FLOOR - 0.001, TOP, -W / 2, -FY, M.caseX);
    box(...X(L / 2 - RAIL, L / 2), FLOOR - 0.001, TOP, -FY + 0.0005, FY - 0.0005, M.caseZ);
    box(...X(0.0005, FX0), FLOOR - 0.001, TOP, -FY + 0.0005, FY - 0.0005, M.caseZ);
    box(...X(FX1, FX1 + DIV), FLOOR - 0.001, TOP - 0.008, -FY + 0.0005, FY - 0.0005, M.caseZ, 0.0009);
    // The tray's cross piece splits it into your half and the bot's; the left half's channel holds the cup's spare dice.
    if (s > 0) box(FX1 + DIV + 0.0005, L / 2 - RAIL - 0.0005, FLOOR, TOP - 0.012, -0.004, 0.004, M.caseZ, 0.0007);
    yield;
    const fm = new THREE.MeshStandardMaterial({ map: keep(fieldTex(s < 0, 4000 * k)), roughness: 0.66 });
    mats.add(fm);
    flat(...X(FX0, FX1), -FY, FY, FIELD, fm);
    flat(...X(FX1 + DIV, L / 2 - RAIL), -FY, FY, FIELD, M.felt);
    yield;
    // Khatam round each half on the rail tops, a quiet inlaid frame.
    const bw = 11, xa = 0.0005 + FX0 / 2, xb = L / 2 - RAIL / 2, za = -(FY + RAIL / 2), zb = FY + RAIL / 2;
    const lx = (xb - xa) * 1000 + bw, lz = (zb - za) * 1000 + bw, kk = 9 * k;
    const tx = keep(khatamTex(lx, bw, kk)), tz = keep(khatamTex(lz, bw, kk));
    const band = (tex, len, cx, cz, rot) => {
      const mat = new Phys({ map: tex, transparent: true, alphaTest: 0.5, roughness: 0.35, ...gloss });
      mats.add(mat);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len / 1000, bw / 1000), mat), holder = new THREE.Group();
      m.rotation.x = -Math.PI / 2;
      m.receiveShadow = true;
      holder.add(m);
      holder.position.set(cx, TOP + 0.00012, cz);
      holder.rotation.y = rot;
      group.add(holder);
    };
    band(tx, lx, s * (xa + xb) / 2, za, 0);
    band(tx, lx, s * (xa + xb) / 2, zb, Math.PI);
    band(tz, lz, s * xb, 0, -s * Math.PI / 2);
    band(tz, lz, s * xa, 0, s * Math.PI / 2);
    // Brass caps over the outer corners, and a latch plate in the middle of each end.
    for (const sz of [-1, 1]) {
      const [c0, c1] = X(L / 2 - 0.014, L / 2 + 0.0008), [z0, z1] = [sz * (W / 2 - 0.014), sz * (W / 2 + 0.0008)].sort((a, b) => a - b);
      box(c0, c1, -0.0004, TOP + 0.0006, z0, z1, M.brass, 0.0008);
    }
    box(...X(L / 2, L / 2 + 0.0022), TOP * 0.25, TOP * 0.75, -0.016, 0.016, M.brass, 0.0006);
    box(...X(L / 2 + 0.0016, L / 2 + 0.0042), TOP * 0.42, TOP * 0.58, -0.004, 0.004, M.brass, 0.0008);
    yield;
  }
  // The hinges where the halves fold: a brass barrel at each end of the bar, its leaves on the case's near and far faces.
  const knuckle = new THREE.CylinderGeometry(0.0036, 0.0036, 0.009, 24);
  geos.add(knuckle);
  for (const sz of [-1, 1]) {
    const m = new THREE.Mesh(knuckle, M.brass);
    m.rotation.x = Math.PI / 2;
    m.position.set(0, TOP - 0.0034, sz * (W / 2 + 0.0026));
    m.castShadow = true;
    group.add(m);
    box(-0.016, 0.016, TOP * 0.3, TOP - 0.002, ...[sz * (W / 2 - 0.0002), sz * (W / 2 + 0.0012)].sort((a, b) => a - b), M.brass, 0.0005);
  }
  yield;

  // ---------- checkers: turned, a groove round the top, a brass centre inlaid ----------
  const { CR, CT } = S;
  const prof = [[0, 0], [CR - 0.0009, 0], [CR, 0.0009], [CR, CT - 0.0014], [CR - 0.0004, CT - 0.0004], [CR - 0.0014, CT], [CR * 0.8, CT], [CR * 0.785, CT - 0.0008],
    [CR * 0.7, CT - 0.0008], [CR * 0.685, CT], [CR * 0.44, CT], [CR * 0.43, CT - 0.0006], [0, CT - 0.0006]].map(([r, y]) => new THREE.Vector2(r, y));
  const ckGeo = new THREE.LatheGeometry(prof, phone ? 40 : 64), inGeo = new THREE.CylinderGeometry(CR * 0.42, CR * 0.42, 0.0003, phone ? 28 : 48);
  geos.add(ckGeo); geos.add(inGeo);
  const ckMat = [LOOK.you, LOOK.bot].map((c, side) => new Phys({ color: c, roughness: side ? 0.3 : 0.36, ...(phone ? {} : { clearcoat: side ? 0.7 : 0.45, clearcoatRoughness: 0.12 }) }));
  const inlay = new THREE.MeshStandardMaterial({ color: LOOK.brass, metalness: 1, roughness: 0.32 });
  ckMat.forEach(m => mats.add(m)); mats.add(inlay);
  function checker(side) {
    const g = new THREE.Group(), b = new THREE.Mesh(ckGeo, ckMat[side]), i = new THREE.Mesh(inGeo, inlay);
    b.castShadow = b.receiveShadow = true;
    i.position.y = CT - 0.0006 + 0.00015;
    g.add(b, i);
    g.userData.side = side;
    g.rotation.y = Math.random() * 6.28;
    return g;
  }
  yield;

  // ---------- dice: rounded bone cubes, the atlas wrapped face by face ----------
  const DS = S.DS, dieGeo = new RoundedBoxGeometry(DS, DS, DS, 4, DS * 0.15);
  {
    // The cube's corners come side by side, +x, -x, +y, -y, +z, -z, each side with its own rounded edges.
    const p = dieGeo.attributes.position, uv = dieGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const f = Math.floor((i * 6) / p.count), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      let [u, v] = [[-z, y], [z, y], [x, -z], [x, z], [x, y], [-x, y]][f];
      u = Math.min(1, Math.max(0, u / DS + 0.5)); v = Math.min(1, Math.max(0, v / DS + 0.5));
      uv.setXY(i, ((f % 3) + u) / 3, 1 - (Math.floor(f / 3) + 1 - v) / 2);
    }
  }
  geos.add(dieGeo);
  // Satin, not glossy: a shine over the top face would wash its pips out.
  const dieMat = new THREE.MeshStandardMaterial({ map: keep(diceTex(phone ? 192 : 256)), roughness: 0.55 });
  mats.add(dieMat);
  const die = () => {
    const g = new THREE.Group(), m = new THREE.Mesh(dieGeo, dieMat);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    g.userData.mesh = m;
    g.visible = false;
    return g;
  };
  yield;

  // ---------- the cup: tooled leather, a brass rim and foot, a dark felt lining ----------
  const cup = new THREE.Group(), R = CUP.r, H = CUP.h;
  const leather = new Phys({ map: keep(leatherTex(1024 * k, 512 * k)), roughness: 0.55, ...(phone ? {} : { sheen: 0.4, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffb08a') }) });
  // Its profile runs down the wall and in across the floor, so its front faces look inward and up.
  const lining = new THREE.MeshStandardMaterial({ color: LOOK.felt, roughness: 1 });
  mats.add(leather); mats.add(lining);
  const lathe = (into, pts, mat, seg = 72) => { const geo = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); geos.add(geo); const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; into.add(m); return m; };
  const wall = lathe(cup, [[R * 0.93, 0.004], [R * 0.95, 0.012], [R, H - 0.005]], leather).geometry.attributes.uv;
  // The leather's picture carries on to the foot at the size it has above.
  for (let i = 0; i < wall.count; i += 3) wall.setY(i, 0.43);
  lathe(cup, [[CUP.in1, H - 0.004], [CUP.in0, CUP.floor], [0.0001, CUP.floor]], lining);
  lathe(cup, [[R * 0.9, 0.0024], [R * 0.9, 0], [R * 0.97, 0], [R * 0.985, 0.0015], [R * 0.985, 0.0055], [R * 0.95, 0.0062], [R * 0.93, 0.0062]], M.brass);
  // Its underside, seen as it tips over: leather with a brass boss.
  lathe(cup, [[0.0001, 0.0024], [R * 0.9, 0.0024]], leather);
  lathe(cup, [[0.0001, 0.0009], [R * 0.24, 0.0012], [R * 0.27, 0.0024]], M.brass);
  lathe(cup, [[CUP.in1, H - 0.0055], [R + 0.0012, H - 0.0055], [R + 0.0016, H - 0.0035], [R + 0.0012, H], [R - 0.0005, H + 0.0008], [CUP.in1, H], [CUP.in1, H - 0.0055]], M.brass);
  yield;

  // ---------- the table: the balcony's round walnut top, its edge softly rounded ----------
  const table = new THREE.Group(), TR = 0.45, top = keep(woodTex(...LOOK.table, 11, 2048 * k, 2048 * k));
  const wood = new Phys({ map: top, roughness: 0.5, ...(phone ? {} : { clearcoat: 0.25, clearcoatRoughness: 0.35 }) });
  mats.add(wood);
  const face = new THREE.CircleGeometry(TR - 0.004, 128);
  geos.add(face);
  const lid = new THREE.Mesh(face, wood);
  lid.rotation.x = -Math.PI / 2; lid.receiveShadow = true;
  table.add(lid);
  lathe(table, [[TR - 0.012, -0.03], [TR - 0.004, -0.03], [TR, -0.026], [TR, -0.004], [TR - 0.0012, -0.0012], [TR - 0.004, 0]], wood, 160);
  yield;

  for (const m of Object.values(M)) mats.add(m);
  group.traverse(o => { if (o.isMesh) geos.add(o.geometry); });
  return {
    group, checker, die, cup, table, dieMat,
    dispose() { textures.forEach(t => t.dispose()); geos.forEach(g => g.dispose()); mats.forEach(m => m.dispose()); },
  };
}
