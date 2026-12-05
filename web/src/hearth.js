// The fire in the lounge's firebox (blender/zones/lounge_props.py fireplace): the coals glowing and breathing under the
// logs, a row of soft flames licking up between them, and a warm glow in the opening. The firebox, the logs and the
// light the fire throws on the room are baked; this is only what moves. Seven small flames, two glow planes and one
// shared texture, drawn additively so the lamps' switch leaves the fire alight.
import * as THREE from 'three';
import { b2t } from './engine.js';
import { flame, embers } from './pure/hearth.js';

const FLAMES = 7;

export function makeHearth(scene, fire) {
  if (!fire) return { group: null, tick() {} };
  const group = new THREE.Group();
  group.name = 'hearth';
  group.position.copy(b2t(...fire.at));
  // Blender's y (along the firebox) is three's -z; the firebox opens toward +x in both.
  const w = fire.w, d = fire.d;
  const tex = paint();
  const additive = (map, opacity) => {
    const m = new THREE.MeshBasicMaterial({ map, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
    m.userData.lamp = 'glow';
    return m;
  };
  const flameMat = additive(tex.flame, 0.95);
  const coalMat = additive(tex.coals, 0.9);
  const mouthMat = additive(tex.mouth, 0.45);
  // The coals: a plane lying on the bed, glowing between the dark baked coals.
  const coals = new THREE.Mesh(new THREE.PlaneGeometry(d, w).rotateX(-Math.PI / 2), coalMat);
  coals.position.y = -0.006;
  group.add(coals);
  // The flames: two crossed quads each, standing on the bed between and behind the logs.
  const geo = crossed(0.11, 0.24);
  const flames = [];
  for (let k = 0; k < FLAMES; k++) {
    const m = new THREE.Mesh(geo, flameMat);
    const along = (k / (FLAMES - 1) - 0.5) * w * 0.72;
    m.position.set(-0.03 + 0.05 * ((k * 37) % 3) / 2, 0.02, along);
    m.rotation.y = (k % 2 ? 0.3 : -0.3);
    m.userData.base = m.position.x;
    group.add(m);
    flames.push(m);
  }
  // A warm glow in the opening, facing the room.
  // Kept inside the opening, or its glow would lie on the stone around it.
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.05, (fire.top - fire.at[2]) * 0.95).rotateY(Math.PI / 2), mouthMat);
  mouth.position.set(d / 2 + 0.03, (fire.top - fire.at[2]) * 0.5, 0);
  group.add(mouth);
  for (const o of group.children) o.renderOrder = 3;
  scene.add(group);

  let t = 0;
  return {
    group,
    get flames() { return flames.map(m => [m.scale.x, m.scale.y, m.position.x]); },
    tick(dt) {
      t += dt;
      for (let k = 0; k < FLAMES; k++) {
        const f = flame(t, k), m = flames[k];
        m.scale.set(f.w, f.h, f.w);
        m.position.x = m.userData.base + f.sway;
      }
      const g = embers(t);
      coalMat.opacity = 0.9 * g;
      mouthMat.opacity = 0.45 * g;
      flameMat.opacity = 0.8 + 0.15 * g;
    },
  };
}

// Two quads crossing at right angles, standing on their bottom edge.
function crossed(wd, ht) {
  const a = new THREE.PlaneGeometry(wd, ht).translate(0, ht / 2, 0);
  const b = a.clone().rotateY(Math.PI / 2);
  const g = new THREE.BufferGeometry();
  for (const key of ['position', 'uv']) {
    const x = a.attributes[key].array, y = b.attributes[key].array, both = new Float32Array(x.length + y.length);
    both.set(x); both.set(y, x.length);
    g.setAttribute(key, new THREE.BufferAttribute(both, a.attributes[key].itemSize));
  }
  const n = a.attributes.position.count, ia = Array.from(a.index.array);
  g.setIndex([...ia, ...ia.map(i => i + n)]);
  return g;
}

// The fire's pictures, drawn once on small canvases: a flame (white heart, yellow, orange edge, fading to nothing at its
// tip and sides), the coals' glow (orange spots on dark), and the opening's soft glow.
function paint() {
  const make = (wd, ht, draw) => {
    const c = document.createElement('canvas'); c.width = wd; c.height = ht;
    draw(c.getContext('2d'), wd, ht);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const flameTex = make(64, 128, (g, W, H) => {
    for (let y = 0; y < H; y++) {
      const v = 1 - y / H;                          // 0 at the base, 1 at the tip
      const half = W * 0.42 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.95)) * (1 - v) ** 0.45;
      const grd = g.createLinearGradient(W / 2 - half, 0, W / 2 + half, 0);
      const core = Math.max(0, 1 - v * 1.6), a = Math.min(1, (1 - v) * 1.4) * Math.min(1, v * 8 + 0.2);
      grd.addColorStop(0, 'rgba(255,90,20,0)');
      grd.addColorStop(0.35, `rgba(255,${120 + 60 * core | 0},40,${0.55 * a})`);
      grd.addColorStop(0.5, `rgba(255,${200 + 55 * core | 0},${110 + 120 * core | 0},${a})`);
      grd.addColorStop(0.65, `rgba(255,${120 + 60 * core | 0},40,${0.55 * a})`);
      grd.addColorStop(1, 'rgba(255,90,20,0)');
      g.fillStyle = grd; g.fillRect(W / 2 - half, y, half * 2, 1);
    }
  });
  const coalTex = make(64, 256, (g, W, H) => {
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 90; k++) {
      const x = W * (0.15 + 0.7 * rnd()), y = H * (0.04 + 0.92 * rnd()), r = 3 + 6 * rnd(), hot = rnd();
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, hot > 0.6 ? 'rgba(255,190,90,0.95)' : 'rgba(255,110,30,0.85)');
      grd.addColorStop(1, 'rgba(200,40,0,0)');
      g.fillStyle = grd; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  });
  const mouthTex = make(128, 64, (g, W, H) => {
    const grd = g.createRadialGradient(W / 2, H * 0.75, 2, W / 2, H * 0.75, W * 0.55);
    grd.addColorStop(0, 'rgba(255,150,60,0.55)'); grd.addColorStop(0.5, 'rgba(255,100,30,0.18)'); grd.addColorStop(1, 'rgba(255,80,20,0)');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
  });
  return { flame: flameTex, coals: coalTex, mouth: mouthTex };
}
