import * as THREE from 'three';
import { piece, mesh, box, PAINT } from './shapes.js';
import { b2t } from './engine.js';
import { JAR, GLASS, INNER_R, INNER_FLOOR, LID, TOP, CORE, pile } from './pure/jar.js';
import { rng } from './pure/outside.js';

const lathe = (pts, seg, dy = 0) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y - dy)), seg);
const ico = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
const TREAT = ['#c08a50', '#94602f', '#d6ab70'];

// What clear glass adds to what is seen through it, by which way it faces: nothing head on, a cool light along its
// edges, and a soft streak each from the windows and the lamps.
function glassShine() {
  const c = document.createElement('canvas'), n = c.width = c.height = 128, g = c.getContext('2d');
  g.fillRect(0, 0, n, n);
  const rim = g.createRadialGradient(n / 2, n / 2, n * 0.36, n / 2, n / 2, n / 2);
  for (const [at, v] of [[0, 0], [0.5, 10], [0.86, 34], [1, 78]]) rim.addColorStop(at, `rgb(${v * 0.9 | 0},${v * 0.97 | 0},${v})`);
  g.fillStyle = rim; g.fillRect(0, 0, n, n);
  g.globalCompositeOperation = 'lighter';
  for (const [x, w, col] of [[0.17, 0.045, '74,84,98'], [0.8, 0.03, '64,55,44']]) {
    const s = g.createLinearGradient((x - w) * n, 0, (x + w) * n, 0);
    s.addColorStop(0, `rgba(${col},0)`); s.addColorStop(0.5, `rgba(${col},1)`); s.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = s; g.fillRect((x - w) * n, n * 0.3, 2 * w * n, n * 0.4);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The pets' treat jar: a clear glass canister with a rounded shoulder and a short neck, a turned walnut lid on a grey
// silicone seal with a mushroom knob, and a heap of bone biscuits, kibble and little square biscuits inside. E or a tap
// shakes it, and Pishi and Jessi come for a treat if they are free.
export function makeTreatJar(scene, { creatures, sfx }) {
  const { at, stand, spots } = JAR;
  const group = new THREE.Group();
  group.name = 'treat_jar';
  group.position.copy(b2t(...at));
  const rnd = rng(5), bits = [];
  pile(rnd, 300).forEach(({ x, y, z, s, a }, i) => {
    const kind = ['bone', 'round', 'square', 'round', 'bone'][i % 5], c = new THREE.Color(TREAT[i % 3]).multiplyScalar(0.85 + 0.3 * rnd()), tilt = [(rnd() - 0.5) * 0.7, a, (rnd() - 0.5) * 0.6];
    if (kind === 'bone' && s > 0.009) {
      const L = Math.min(2 * s, 0.03), T = new THREE.Matrix4().compose(new THREE.Vector3(x, z + 0.0042, -y), new THREE.Quaternion().setFromEuler(new THREE.Euler(...tilt, 'YXZ')), new THREE.Vector3(1, 1, 1));
      const g = [box(L - 0.008, 0.0058, 0.0065)];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.push(ico(0.0042, 0).translate(sx * (L / 2 - 0.004), 0, sz * 0.003));
      for (const q of g) bits.push(piece(q.applyMatrix4(T), c));
    } else if (kind === 'square') {
      const q = Math.min(s, 0.0095) * 1.2;
      bits.push(piece(box(q, 0.0055, q), c, [x, z + 0.003, -y], tilt));
    } else {
      const r = Math.min(s, 0.0085) * 0.8;
      bits.push(piece(ico(r), c, [x, z + r * 0.62, -y], tilt, [1, 0.62, 1]));
    }
  });
  mesh([...bits, piece(new THREE.CylinderGeometry(CORE.r, CORE.r, CORE.h, 24), '#4a2f1a', [0, INNER_FLOOR + CORE.h / 2, 0])], PAINT, group);
  const lid = new THREE.Group();
  lid.position.y = LID;
  mesh([
    piece(lathe([[0, 0.1727], [0.0488, 0.1727], [0.0488, 0.1557], [0.053, 0.1557], [0.0535, 0.186], [0.051, 0.1905], [0.03, 0.1925], [0, 0.1925]], 48, LID), '#bf9d78'),
    piece(lathe([[0.0496, 0.1521], [0.0534, 0.1521], [0.0534, 0.1555], [0.0496, 0.1555], [0.0496, 0.1521]], 48, LID), '#2c2d30'),
    piece(lathe([[0, 0.1922], [0.009, 0.1922], [0.0072, 0.199], [0.0125, 0.204], [0.0142, 0.209], [0.012, 0.2135], [0.006, 0.2155], [0, 0.2158]], 32, LID), '#9a7752'),
  ], PAINT, lid);
  const glass = new THREE.Mesh(lathe([[0, INNER_FLOOR], [INNER_R, INNER_FLOOR], ...GLASS.slice(1)], 48), new THREE.MeshMatcapMaterial({ matcap: glassShine(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
  glass.material.userData.lamp = 'room';
  glass.renderOrder = 2;
  group.add(lid, glass);
  scene.add(group);

  const spot = { id: 'treats', at: [...stand], r: 0.6, label: 'Shake the treat jar', x: stand[0], y: stand[2], z: -stand[1], obj: group };
  const reach = new THREE.Sphere(group.position.clone().setY(group.position.y + TOP / 2), 0.13), hitAt = new THREE.Vector3();
  let wobble = -9, now = 0;
  return {
    spot,
    // A shake: the jar wobbles, the lid lifts, the treats rattle, and whoever is free comes. Returns what to say.
    shake() {
      const came = creatures.treats(spots);
      if (!came.length && creatures.coming) return 'One moment, they are on their way.';
      wobble = now;
      sfx?.rattle?.(group.position);
      return came.length ? `You shake the treat jar. ${came.join(' and ')} ${came.length > 1 ? 'come' : 'comes'} running.` : 'You shake the treat jar. Nobody is free right now.';
    },
    hit(ray, blockers) {
      const d = ray.ray.intersectSphere(reach, hitAt) ? ray.ray.origin.distanceTo(hitAt) : undefined;
      if (d === undefined) return null;
      return !blockers || !(ray.intersectObjects(blockers, true)[0]?.distance < d - 0.05) ? spot : null;
    },
    tick(t) {
      now = t;
      const k = t - wobble;
      if (k > 0.9) { if (group.rotation.z || lid.position.y !== LID) { group.rotation.z = 0; lid.position.y = LID; lid.rotation.x = 0; } return; }
      const fade = 1 - k / 0.9;
      group.rotation.z = Math.sin(k * 34) * 0.1 * fade;
      lid.position.y = LID + Math.abs(Math.sin(k * 17)) * 0.012 * fade;
      lid.rotation.x = Math.sin(k * 23) * 0.15 * fade;
    },
  };
}
