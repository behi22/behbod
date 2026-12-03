import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The mouse on the studio desk, made properly: a shaped shell (a palm hump, a waist, rounded ends), two main buttons
// split down the middle with a ridged wheel between them, two thumb buttons, rubber side grips, a small button behind
// the wheel, a base plate and a strip of teal light across the palm. The old one is a plain box in the baked
// studio, so it is cut out of that mesh and this one stands in the same footprint at the same height, under the hand
// that rests on it at the desk. Its light is painted into its corners as the baked room's is; the light switch adopts
// it with the rest of the house, so it dims with the room.
// Desk space, as the hands use it: from the keyboard's middle on the desk, x toward the screen, y up, z right.
const AT = new THREE.Vector3(-0.03, 0, 0.265);
const LONG = 0.11, HALF = 0.0325, TALL = 0.036, SKIRT = 0.0042;
// Colours (sRGB): the shell, the rubber, the dark inside that shows in the seams, the base.
const SHELL = '#26292f', RUBBER = '#33373e', CORE = '#090a0c', BASE = '#141518', WHEEL = '#3b3f46';

const ends = (u, p) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * u - 1), p)), 1 / p);
// Half the width at u (0 at the back, 1 at the front), and the top's height there.
const halfWidth = u => (HALF - 0.0028 * ((u - 0.3) / 0.7) ** 2 - 0.0012 * Math.exp(-(((u - 0.66) / 0.12) ** 2))) * ends(u, 3.2);
// The palm's hump is highest a little behind the middle, the back slopes down under the heel of the hand, and the
// buttons run forward nearly level so the fingers rest on them.
const crown = u => (u < 0.5 ? TALL - 0.014 * Math.pow((0.5 - u) / 0.5, 1.6) : TALL - 0.0015 * ((u - 0.5) / 0.5) ** 2);
const topAt = u => SKIRT + (crown(u) - SKIRT) * ends(u, 5);
// A point on the shell: u along it, a from the right side (0) over the top (PI/2) to the left (PI); `out` pushes it off
// the surface along its normal (parts that sit proud of the shell).
function shell(u, a) {
  const w = halfWidth(u), h = topAt(u), c = Math.cos(a), s = Math.max(0, Math.sin(a));
  return new THREE.Vector3((u - 0.5) * LONG, SKIRT + (h - SKIRT) * Math.pow(s, 2 / 2.3), w * Math.sign(c) * Math.pow(Math.abs(c), 2 / 2.6));
}
// A patch of the shell over [u0, u1] x [a0, a1] (either side of a may change along u), `out` metres proud of it, its
// rows and columns, ridged across a if asked.
function patch(u0, u1, a0, a1, out, nu, na, color, ridges = 0) {
  const pos = [], idx = [], e = 1e-4, at = (f, u) => (typeof f === 'function' ? f(u) : f);
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= na; j++) {
    const u = u0 + (u1 - u0) * i / nu, lo = at(a0, u), hi = at(a1, u), a = lo + (hi - lo) * j / na, p = shell(u, a);
    const n = new THREE.Vector3().subVectors(shell(u + e, a), shell(u - e, a)).cross(new THREE.Vector3().subVectors(shell(u, a + e), shell(u, a - e))).normalize();
    if (n.y < -0.5 && a > 0.2 && a < Math.PI - 0.2) n.negate();
    const lift = out + (ridges ? (j % 2 ? 0.00035 : 0) : 0);
    pos.push(p.x + n.x * lift, p.y + n.y * lift, p.z + n.z * lift);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < na; j++) {
    const k = i * (na + 1) + j;
    idx.push(k, k + 1, k + na + 1, k + 1, k + na + 2, k + na + 1);
  }
  return finish(pos, idx, color);
}
function finish(pos, idx, color) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Wound so the faces look out, away from the shell's middle line along its length (they are drawn one side only).
  const n = g.attributes.normal, p = g.attributes.position;
  let flip = 0;
  for (let i = 0; i < n.count; i++) flip += n.getY(i) * (p.getY(i) - SKIRT * 0.5) + n.getZ(i) * p.getZ(i) > 0 ? -1 : 1;
  if (flip > 0) { for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]]; g.setIndex(idx); g.computeVertexNormals(); }
  g.userData.color = new THREE.Color(color);
  return g;
}
// A rounded pill standing proud of the shell at (u, a), long along u.
function pill(u, a, len, wide, high, color) {
  const g = new THREE.CapsuleGeometry(wide / 2, Math.max(1e-4, len - wide), 4, 10);
  g.rotateZ(Math.PI / 2); g.scale(1, high / wide, 1);
  const p = shell(u, a), e = 1e-4;
  const tu = new THREE.Vector3().subVectors(shell(u + e, a), shell(u - e, a)).normalize();
  const n = tu.clone().cross(new THREE.Vector3().subVectors(shell(u, a + e), shell(u, a - e))).normalize();
  if (n.dot(new THREE.Vector3(0, p.y - SKIRT * 0.5, p.z)) < 0) n.negate();
  const side = n.clone().cross(tu).normalize();
  g.applyMatrix4(new THREE.Matrix4().makeBasis(tu, n, side).setPosition(p.addScaledVector(n, high * 0.25)));
  g.deleteAttribute('uv');
  g.userData.color = new THREE.Color(color);
  return g;
}

// The parts, each a geometry with its colour; `glow` the teal ones.
function parts() {
  // The buttons' split is a hair wide, opening round the wheel to a slot just wider than it.
  const A = Math.PI / 2, split = 0.57, seam = 0.012, side = 0.42, wu = 0.79;
  const gap = u => 0.006 + 0.062 * Math.max(0, 1 - ((u - wu) / 0.095) ** 4);
  const body = [
    // The dark inside, a hair under everything, seen only in the seams.
    patch(0, 1, 0, Math.PI, -0.0006, 40, 28, CORE),
    // The palm and the back, and the sides all the way forward.
    patch(0, split, side, Math.PI - side, 0, 26, 22, SHELL),
    patch(0, 1, 0.02, side - 0.01, 0, 40, 8, SHELL),
    patch(0, 1, Math.PI - side + 0.01, Math.PI - 0.02, 0, 40, 8, SHELL),
    // The two main buttons, split down the middle, wider apart round the wheel.
    patch(split + seam, 1, side, u => A - gap(u), 0.0001, 30, 12, SHELL),
    patch(split + seam, 1, u => A + gap(u), Math.PI - side, 0.0001, 30, 12, SHELL),
    // Rubber grips, ridged: under the ring and little fingers on the right, behind the thumb buttons on the left.
    patch(0.24, 0.6, 0.1, 0.36, 0.0005, 16, 14, RUBBER, true),
    patch(0.16, 0.41, Math.PI - 0.36, Math.PI - 0.1, 0.0005, 12, 14, RUBBER, true),
    // Two thumb buttons on the left, and the small one behind the wheel.
    pill(0.5, Math.PI - 0.24, 0.012, 0.0045, 0.0028, WHEEL),
    pill(0.63, Math.PI - 0.24, 0.012, 0.0045, 0.0028, WHEEL),
    pill(0.525, A, 0.007, 0.0035, 0.0018, WHEEL),
  ];
  // The base plate under the skirt.
  const base = new THREE.Shape();
  for (let i = 0; i <= 64; i++) { const u = i / 64; base[i ? 'lineTo' : 'moveTo']((u - 0.5) * LONG * 0.985, -halfWidth(u) * 0.97); }
  for (let i = 64; i >= 0; i--) { const u = i / 64; base.lineTo((u - 0.5) * LONG * 0.985, halfWidth(u) * 0.97); }
  const plate = new THREE.ExtrudeGeometry(base, { depth: SKIRT - 0.0012, bevelEnabled: false, curveSegments: 1 });
  plate.rotateX(Math.PI / 2); plate.translate(0, SKIRT - 0.0012, 0); plate.deleteAttribute('uv');
  plate.userData.color = new THREE.Color(BASE);
  body.push(plate);
  // The wheel: ridged round its rim, in its slot between the buttons.
  const wr = 0.0095, ww = 0.0062, wheel = new THREE.CylinderGeometry(wr, wr, ww, 48, 1);
  const wp = wheel.attributes.position;
  for (let i = 0; i < wp.count; i++) { const k = Math.round(Math.atan2(wp.getZ(i), wp.getX(i)) / (Math.PI / 24)); if (Math.hypot(wp.getX(i), wp.getZ(i)) > wr * 0.99 && k % 2) { wp.setX(i, wp.getX(i) * 0.93); wp.setZ(i, wp.getZ(i) * 0.93); } }
  wheel.rotateX(Math.PI / 2); wheel.deleteAttribute('uv'); wheel.computeVertexNormals();
  wheel.translate((wu - 0.5) * LONG, topAt(wu) + 0.0024 - wr, 0);
  wheel.userData.color = new THREE.Color(WHEEL);
  body.push(wheel);
  // The glow: one thin strip of light across the palm, set into the shell, in the keyboard's teal.
  const strip = [];
  for (let i = 0; i <= 24; i++) strip.push(shell(0.2, Math.PI / 2 - 0.62 + 1.24 * i / 24).add(new THREE.Vector3(0, 0.0001, 0)));
  const light = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(strip), 48, 0.00055, 6, false);
  light.deleteAttribute('uv');
  return { body, glow: [light] };
}

// Light painted into each corner: a soft light from over the desk and the screens, a little sheen on top, darker low
// down and in at the foot, as the baked room shades its things.
function paint(g) {
  const n = g.attributes.normal, p = g.attributes.position, base = g.userData.color, col = new Float32Array(p.count * 3), c = new THREE.Color();
  const L = new THREE.Vector3(0.45, 1, -0.25).normalize(), F = new THREE.Vector3(1, 0.4, 0.3).normalize(), H = new THREE.Vector3(0.3, 1, 0).normalize();
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(n, i);
    const low = Math.min(1, Math.max(0, p.getY(i) / 0.012));
    const k = (0.5 + 0.55 * Math.max(0, v.dot(L)) + 0.22 * Math.max(0, v.dot(F))) * (0.55 + 0.45 * low);
    c.copy(base).multiplyScalar(k);
    const sheen = 0.07 * Math.pow(Math.max(0, v.dot(H)), 18);
    col[i * 3] = c.r + sheen; col[i * 3 + 1] = c.g + sheen; col[i * 3 + 2] = c.b + sheen;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// The old box's triangles out of the baked studio: those wholly inside its footprint, from the desk to its top.
function cutOld(mesh, origin) {
  const g = mesh.geometry, pos = g.attributes.position, idx = g.index;
  if (!idx) return 0;
  mesh.updateWorldMatrix(true, false);
  const inv = mesh.matrixWorld.clone().invert(), lo = new THREE.Vector3(), hi = new THREE.Vector3();
  const box = new THREE.Box3(origin.clone().add(new THREE.Vector3(AT.x - LONG / 2 - 0.003, 0.0002, AT.z - HALF - 0.003)), origin.clone().add(new THREE.Vector3(AT.x + LONG / 2 + 0.003, 0.0375, AT.z + HALF + 0.003))).applyMatrix4(inv);
  lo.copy(box.min); hi.copy(box.max);
  const keep = [], a = idx.array;
  const inside = i => { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); return x > lo.x && x < hi.x && y > lo.y && y < hi.y && z > lo.z && z < hi.z; };
  let gone = 0;
  for (let i = 0; i < a.length; i += 3) { if (inside(a[i]) && inside(a[i + 1]) && inside(a[i + 2])) gone++; else keep.push(a[i], a[i + 1], a[i + 2]); }
  if (gone) g.setIndex(new THREE.BufferAttribute(new (a.constructor)(keep), 1));
  return gone;
}

export function makeDeskMouse({ scene, world }) {
  const glowSrc = world.deskThings?.find(o => o.name === 'kb_glow');
  let studio = null;
  scene.traverse(m => { if (m.isMesh && m.name === 'studio_baked') studio = m; });
  if (!glowSrc || !studio) return null;
  const c = new THREE.Box3().setFromObject(glowSrc).getCenter(new THREE.Vector3()), origin = c.setY(c.y - 0.006);
  const removed = cutOld(studio, origin);
  const { body, glow } = parts();
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, name: 'M_DeskMouse' });
  const mesh = new THREE.Mesh(mergeGeometries(body.map(g => { paint(g); return g.index ? g.toNonIndexed() : g; })), mat);
  const lit = new THREE.Mesh(mergeGeometries(glow), glowSrc.material);
  const root = new THREE.Group();
  root.name = 'desk_mouse';
  root.position.copy(origin).add(AT);
  root.add(mesh, lit);
  scene.add(root);
  return {
    root, removed,
    // For checks: the shell's height and half width at u, in metres.
    topAt, halfWidth, LONG,
  };
}
