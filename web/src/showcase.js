import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bucketer, place } from './knight.js';

// The figure's case made finer, three drafts switched by ?case=a|b|c: one stand for all (steel bands round the
// plinth's top and foot, an engraved plate, a two-step machined base with a faint lit ring) and one framed case
// (corner posts, rails top and bottom), each opening its own way for the training drone:
//   a: the lid rises on four chrome rods out of the corner posts;   b: a fixed top with a port over the drone's
//   cradle, its cover sliding aside on two rails;   c: the lid swings up on a back hinge, held by two gas struts.
// Built round the plinth's top middle; three's x and z, y up. The drone's cradle stands at (DOCK[0], DOCK[1]).
export const TOP = 0.714, GLASS = 0.33, DOCK = [0.21, 0.2], PORT_R = 0.085, SWING = 1.25;
const RAIL = 0.016, POST = 0.014, LID_H = 0.012, PIVOT = GLASS + POST / 2 + 0.0055;
const rbox = (w, h, d, r = 0.002) => new RoundedBoxGeometry(w, h, d, 2, r);
const ring = (r, tube, y) => new THREE.TorusGeometry(r, tube, 8, 96).rotateX(Math.PI / 2).translate(0, y, 0);
function rounded(s, h, r) {
  const p = new THREE.Path();
  p.moveTo(-s + r, -h); p.lineTo(s - r, -h); p.quadraticCurveTo(s, -h, s, -h + r); p.lineTo(s, h - r); p.quadraticCurveTo(s, h, s - r, h);
  p.lineTo(-s + r, h); p.quadraticCurveTo(-s, h, -s, h - r); p.lineTo(-s, -h + r); p.quadraticCurveTo(-s, -h, -s + r, -h);
  return p;
}
// A band hugging the plinth's sides: a square ring outside `inner`, `out` thick, from y0 up by h.
function band(inner, out, y0, h) {
  const s = new THREE.Shape(rounded(inner + out, inner + out, 0.004).getPoints(4));
  s.holes.push(new THREE.Path(rounded(inner, inner, 0.0005).getPoints(1)));
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 4 }).rotateX(-Math.PI / 2).translate(0, y0, 0);
}

function plateTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#c9c6bf'); grad.addColorStop(0.5, '#e3e0d8'); grad.addColorStop(1, '#b4b1aa');
  g.fillStyle = grad; g.fillRect(0, 0, 1024, 256);
  // Brushed: fine streaks along its length, the same every visit.
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '60,58,54'},${0.04 + rnd() * 0.06})`; g.fillRect(rnd() * 1024, rnd() * 256, 60 + rnd() * 400, 1); }
  g.strokeStyle = 'rgba(40,38,35,.55)'; g.lineWidth = 3; g.strokeRect(22, 22, 980, 212);
  g.textAlign = 'center';
  const cut = (text, font, y, spacing) => {
    g.font = font;
    if ('letterSpacing' in g) g.letterSpacing = spacing;
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillText(text, 512, y + 2);
    g.fillStyle = '#26241f'; g.fillText(text, 512, y);
  };
  cut('DARTH VADER', '600 84px Georgia, "Times New Roman", serif', 138, '14px');
  cut('DARK LORD OF THE SITH', '500 30px Georgia, "Times New Roman", serif', 194, '9px');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// The walls' and lid's glass: tint plus an additive reflection, as knight.js does it.
function panes(parent, list, glass) {
  const g = mergeGeometries(list.map(([geo, p, r]) => place(geo, p, r)));
  for (const m of glass) { const q = new THREE.Mesh(g, m); q.renderOrder = 3; parent.add(q); }
}

export function makeShowcase(root, M, env, kind, glass) {
  const frameMat = kind === 'b' ? 'dark' : 'alu', parts = [];
  const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.11, 0.07) });
  lit.userData.lamp = 'glow';
  // The case's metal sees the plain room, not the blade's red the figure carries in his reflections.
  const steel = M.steel.clone(), dark = M.dark.clone(), chrome = M.steel.clone(), alu = M.steel.clone();
  for (const m of [steel, dark, chrome, alu]) m.envMap = env;
  chrome.color.set(0xc9ccd2); chrome.roughness = 0.12;
  alu.color.set(0xaeb3bb); alu.roughness = 0.34;
  const add = bucketer(), own = { ...M, lit, steel, dark, chrome, alu };
  // The stand: bands, the machined base with its lit line, and the plate.
  add('steel', band(0.3495, 0.0065, -0.036, 0.026), 0.6);
  add('steel', band(0.3495, 0.0065, -0.999, 0.024), 0.6);
  add('steel', new THREE.LatheGeometry([[0, 0], [0.208, 0], [0.21, 0.0015], [0.21, 0.0062], [0.2075, 0.008], [0.197, 0.008]].map(([r, y]) => new THREE.Vector2(r, y)), 96), 0.5);
  add('lacquer', new THREE.LatheGeometry([[0.197, 0.008], [0.197, 0.02], [0.193, 0.022], [0, 0.022]].map(([r, y]) => new THREE.Vector2(r, y)), 96), 0.5);
  add('steel', new THREE.LatheGeometry([[0.1966, 0.0176], [0.1986, 0.0179], [0.1986, 0.0196], [0.1966, 0.0199]].map(([r, y]) => new THREE.Vector2(r, y)), 96), 0.5);
  add('lit', ring(0.2022, 0.0011, 0.0085), 0.5);
  if (kind === 'b') add('lit', ring(0.05, 0.0015, 0.0016), 0.5);
  add('steel', place(rbox(0.2, 0.05, 0.003, 0.001), [0, -0.115, 0.35 + 0.0015]), 0.9);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) add('steel', place(new THREE.SphereGeometry(0.0026, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), [sx * 0.089, -0.115 + sy * 0.017, 0.353], [Math.PI / 2, 0, 0], [1, 0.45, 1]), 1.2);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.0425), new THREE.MeshStandardMaterial({ map: plateTexture(), metalness: 0.85, roughness: 0.38, envMap: env, envMapIntensity: 1.1 }));
  plate.position.set(0, -0.115, 0.3531);
  plate.name = 'case_plate';
  root.add(plate);
  // The frame: four posts, rails at the foot and the top, and the walls' glass between them.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(frameMat, place(rbox(POST, TOP, POST, 0.0025), [sx * GLASS, TOP / 2, sz * GLASS]), 0.9);
  for (const y of [RAIL / 2, TOP - RAIL / 2]) for (const s of [-1, 1]) {
    add(frameMat, place(rbox(2 * GLASS - POST, RAIL, 0.012), [0, y, s * GLASS]), 0.9);
    add(frameMat, place(rbox(0.012, RAIL, 2 * GLASS - POST), [s * GLASS, y, 0]), 0.9);
  }
  const wall = 2 * GLASS - POST, wh = TOP - 2 * RAIL, wy = TOP / 2;
  panes(root, [[new THREE.PlaneGeometry(wall, wh), [0, wy, GLASS], [0, 0, 0]], [new THREE.PlaneGeometry(wall, wh), [0, wy, -GLASS], [0, Math.PI, 0]], [new THREE.PlaneGeometry(wall, wh), [GLASS, wy, 0], [0, Math.PI / 2, 0]], [new THREE.PlaneGeometry(wall, wh), [-GLASS, wy, 0], [0, -Math.PI / 2, 0]]], glass);

  // A lid frame with its glass, built from its own origin at the middle of its underside.
  const lidFrame = (grp, dx = 0) => {
    const f = bucketer();
    for (const s of [-1, 1]) {
      f(frameMat, place(rbox(2 * GLASS - POST, LID_H, POST), [dx, LID_H / 2, s * GLASS]), 0.9);
      f(frameMat, place(rbox(POST, LID_H, 2 * GLASS - POST), [dx + s * GLASS, LID_H / 2, 0]), 0.9);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) f(frameMat, place(rbox(POST + 0.003, LID_H + 0.002, POST + 0.003, 0.003), [dx + sx * GLASS, LID_H / 2, sz * GLASS]), 0.9);
    f.build(grp, own);
    panes(grp, [[new THREE.PlaneGeometry(wall, wall), [dx, LID_H / 2, 0], [-Math.PI / 2, 0, 0]]], glass);
  };

  let tick = () => {}, box;
  if (kind === 'a') {
    const lid = new THREE.Group(), rods = bucketer(), rodGroup = new THREE.Group();
    lidFrame(lid);
    lid.position.y = TOP;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      rods('chrome', place(new THREE.CylinderGeometry(0.0042, 0.0042, 1, 16), [sx * GLASS, 0.5, sz * GLASS]), 0.6);
      add('dark', place(new THREE.CylinderGeometry(0.0052, 0.0052, 0.0006, 16), [sx * GLASS, TOP + 0.0002, sz * GLASS]), 0.6);
    }
    rods.build(rodGroup, own);
    rodGroup.position.y = TOP;
    rodGroup.visible = false;
    root.add(lid, rodGroup);
    parts.push(lid, rodGroup);
    tick = (k, lift) => { lid.position.y = TOP + lift * k; rodGroup.scale.y = Math.max(1e-4, lift * k); rodGroup.visible = k > 0.002; };
    box = { kind: 'lift' };
  } else if (kind === 'b') {
    const [px, pz] = DOCK, top = new THREE.Shape(rounded(GLASS - POST / 2, GLASS - POST / 2, 0.001).getPoints(1));
    top.holes.push(new THREE.Path().absarc(px, -pz, PORT_R + 0.009, 0, Math.PI * 2, true));
    const sheet = new THREE.ShapeGeometry(top, 48).rotateX(-Math.PI / 2).translate(0, TOP + 0.0005, 0);
    for (const m of glass) { const q = new THREE.Mesh(sheet, m); q.renderOrder = 3; root.add(q); }
    add(frameMat, place(new THREE.LatheGeometry([[PORT_R, -0.012], [PORT_R + 0.009, -0.012], [PORT_R + 0.009, 0.003], [PORT_R + 0.0075, 0.0045], [PORT_R, 0.0045], [PORT_R, -0.012]].map(([r, y]) => new THREE.Vector2(r, y)), 96), [px, TOP, pz]), 0.6);
    for (const s of [-1, 1]) {
      add('steel', place(rbox(0.46, 0.006, 0.008, 0.0015), [0.1, TOP + 0.0035, pz + s * 0.112]), 0.9);
      for (const x of [-0.128, 0.326]) add(frameMat, place(rbox(0.012, 0.009, 0.014, 0.0015), [x, TOP + 0.005, pz + s * 0.112]), 0.9);
    }
    const cover = new THREE.Group(), c = bucketer();
    c(frameMat, place(rbox(0.2, 0.006, 0.236, 0.0025), [0, 0.003, 0]), 0.9);
    c('steel', place(rbox(0.012, 0.004, 0.13, 0.0015), [-0.085, 0.0075, 0]), 0.9);
    c('steel', ring(0.072, 0.0018, 0.006), 0.6);
    c('glow', place(new THREE.CylinderGeometry(0.0024, 0.0024, 0.0012, 12), [0.07, 0.0072, 0.09]), 0.6);
    c.build(cover, own);
    cover.position.set(px, TOP + 0.0065, pz);
    root.add(cover);
    parts.push(cover);
    tick = k => { cover.position.x = px - 0.21 * k; };
    box = { kind: 'port', above: 0.16 };
  } else {
    const lid = new THREE.Group(), pivot = new THREE.Group();
    lidFrame(lid, PIVOT);
    // The hinge's axis runs through its barrels, level with the middle of the lid's frame.
    pivot.position.set(-PIVOT, TOP + LID_H / 2, 0);
    lid.position.y = -LID_H / 2;
    pivot.add(lid);
    root.add(pivot);
    for (const s of [-1, 1]) {
      add('steel', place(new THREE.CylinderGeometry(0.0055, 0.0055, 0.06, 16), [-PIVOT, TOP + LID_H / 2, s * 0.2], [Math.PI / 2, 0, 0]), 0.6);
      add('steel', place(rbox(0.002, 0.012, 0.05, 0.0008), [-GLASS - 0.007, TOP - 0.006, s * 0.2]), 0.9);
    }
    // Gas struts: a cylinder from a bracket on the back post, its rod to a bracket on the lid.
    const L = s => new THREE.Vector3(-GLASS, 0.56, s * 0.35), U = new THREE.Vector3(), struts = [];
    for (const s of [-1, 1]) {
      add(frameMat, place(rbox(0.012, 0.016, 0.014, 0.002), [-GLASS, 0.56, s * 0.343]), 0.9);
      const b = bucketer(), cyl = new THREE.Group(), rod = new THREE.Group();
      b('dark', new THREE.CylinderGeometry(0.0075, 0.0075, 0.16, 16).translate(0, 0.08, 0), 0.6);
      b('steel', new THREE.SphereGeometry(0.006, 12, 8), 0.8);
      b.build(cyl, own);
      const r = bucketer();
      r('chrome', new THREE.CylinderGeometry(0.0032, 0.0032, 1, 12).translate(0, 0.5, 0), 0.6);
      r.build(rod, own);
      const ball = bucketer(), end = new THREE.Group();
      ball('steel', new THREE.SphereGeometry(0.006, 12, 8), 0.8);
      ball('steel', place(rbox(0.012, 0.014, 0.0135, 0.002), [0, 0, -s * 0.0068]), 0.9);
      ball.build(end, own);
      root.add(cyl, rod, end);
      struts.push({ s, cyl, rod, end });
    }
    const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
    tick = k => {
      const a = SWING * k;
      pivot.rotation.z = a;
      for (const { s, cyl, rod, end } of struts) {
        const l = L(s);
        U.set(-PIVOT + 0.26 * Math.cos(a), TOP + LID_H / 2 + 0.26 * Math.sin(a), s * 0.35);
        d.copy(U).sub(l);
        const n = d.length();
        d.divideScalar(n);
        cyl.position.copy(l); cyl.quaternion.setFromUnitVectors(up, d);
        rod.position.copy(l).addScaledVector(d, 0.16); rod.quaternion.copy(cyl.quaternion); rod.scale.y = Math.max(1e-4, n - 0.16);
        end.position.copy(U); end.rotation.z = a;
      }
    };
    tick(0);
    parts.push(pivot);
    box = { kind: 'hinge', face: 1 };
  }
  add.build(root, own);
  return { tick, box: { ...box, top: TOP, port: DOCK, half: GLASS }, parts, lit };
}
