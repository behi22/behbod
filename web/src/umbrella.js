import * as THREE from 'three';
import { b2t } from './engine.js';
import { makeKit, soft } from './persia/kit.js';
import { HOOK, SIZE, layout, shown } from './pure/umbrella.js';
import { penOf } from './pure/pen.js';

// The umbrella by the front door: built only once the day's weather is known to be rain, so other days carry none of
// it. It hangs by its walnut crook from the brass hook beside the door (baked with the entry), closed and strapped.
const LIGHT = new THREE.Vector3(0.25, 1, -0.55).normalize();
const lit = (n, p, o) => soft(n, p, { ...o, light: LIGHT });
const CLOTH = '#1e2331', WOOD = '#5b391f', STEEL = '#a3a9b0', DARK = '#0d0e10';
// Blender axes relative to the hook (x along the wall, y out from it, z up) to the group's own (three's) axes.
const B = (x, y, z) => [x, z, -y];
// The cloth's radius a share t of the way down: gathered under the grip, widest a third down, drawn in to the tip.
const clothR = t => (t < 0.06 ? 0.008 + 0.012 * t / 0.06 : t < 0.3 ? 0.02 + 0.012 * Math.sin(Math.PI / 2 * (t - 0.06) / 0.24) : 0.032 - 0.024 * ((t - 0.3) / 0.7) ** 1.3);

function canopy(kit, l) {
  // A closed umbrella's cloth: eight panels wrapped round the shaft, each a soft ridge where its rib runs, the wrap
  // turning a little down its length.
  const top = l.gripEnd - 0.03, bottom = l.tip + 0.075, h = top - bottom;
  const profile = [];
  for (let i = 0; i <= 40; i++) profile.push(new THREE.Vector2(clothR(i / 40), -i / 40 * h));
  profile.push(new THREE.Vector2(0.0005, -h - 0.002));
  const geo = new THREE.LatheGeometry(profile, 48);
  const pos = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const a = Math.atan2(v.z, v.x) - 1.3 * v.y / h, k = 1 + 0.11 * Math.abs(Math.cos(4 * a)) ** 3 - 0.04;
    pos.setXYZ(i, v.x * k, v.y, v.z * k);
  }
  geo.computeVertexNormals();
  kit.add(geo, CLOTH, { at: B(l.shaftX, l.y, top) });
  // The strap round it, and its snap toward the room.
  const sz = top - 0.42 * h, sr = clothR(0.42) * 1.07 + 0.003;
  kit.cyl(sr + 0.002, sr + 0.002, 0.022, DARK, { at: B(l.shaftX, l.y, sz), seg: 32, open: true });
  kit.cyl(0.006, 0.006, 0.004, STEEL, { at: B(l.shaftX, l.y + sr + 0.003, sz), rot: [Math.PI / 2, 0, 0], seg: 14 });
  // The rib tips gathered at the bottom of the cloth, then the shaft's steel tip.
  kit.cyl(0.0085, 0.006, 0.012, STEEL, { at: B(l.shaftX, l.y, bottom - 0.004), seg: 16 });
  kit.cyl(0.0045, 0.0032, 0.06, STEEL, { at: B(l.shaftX, l.y, bottom - 0.04), seg: 12 });
  kit.ball(0.0034, STEEL, { at: B(l.shaftX, l.y, bottom - 0.071), seg: 10, rings: 6 });
  return top;
}

function build() {
  const l = layout(), kit = makeKit({ light: lit, ambient: 0.5, sky: 0.24, key: 0.26 });
  // The crook: an arc over the hook's bar, its end turned down on the bench side, then the straight grip.
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const a = (200 - 200 * i / 24) * Math.PI / 180;
    pts.push(new THREE.Vector3(...B(l.centre.x + SIZE.crook * Math.cos(a), l.y, l.centre.z + SIZE.crook * Math.sin(a))));
  }
  for (let i = 1; i <= 6; i++) pts.push(new THREE.Vector3(...B(l.shaftX, l.y, l.centre.z - SIZE.grip * i / 6)));
  kit.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, SIZE.handle, 14, false), WOOD);
  kit.ball(SIZE.handle, WOOD, { at: pts[0].toArray(), seg: 14, rings: 10 });
  kit.cyl(0.0095, 0.0095, 0.014, STEEL, { at: B(l.shaftX, l.y, l.gripEnd - 0.005), seg: 18 });
  kit.cyl(SIZE.shaft, SIZE.shaft, 0.03, STEEL, { at: B(l.shaftX, l.y, l.gripEnd - 0.025), seg: 10 });
  canopy(kit, l);
  const group = new THREE.Group();
  group.name = 'umbrella';
  group.position.copy(b2t(HOOK.x, 0, HOOK.z));
  group.add(kit.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, fog: true })));
  // A soft shadow on the wall behind it, falling a little low, so it hangs on the wall rather than in front of it.
  const c = document.createElement('canvas');
  c.width = 64; c.height = 512;
  const g = penOf(c), grd = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.3)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.scale(1, 8); g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.98), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: true }));
  shade.position.set(...B(l.shaftX - 0.004, 0.0012, (l.top + l.tip) / 2 - 0.03));
  shade.rotation.y = Math.PI;
  group.add(shade);
  return group;
}

export function makeUmbrella(scene, { outside, adopt = () => {} }) {
  let group = null;
  const timer = setInterval(() => {
    if (!outside.known) return;
    clearInterval(timer);
    if (!shown(outside.weather, true)) return;
    group = build();
    scene.add(group);
    adopt(group);
  }, 400);
  return { get group() { return group; } };
}
