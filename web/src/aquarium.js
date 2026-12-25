import * as THREE from 'three';
import { makeKit, soft } from './persia/kit.js';
import { FISH, PLANTS, SHAPE, SWAY, BUBBLES, BED, gravelZ, fishAt, bubbleAt } from './pure/aquarium.js';
import { penOf } from './pure/pen.js';

// The fish tank's life: the fish, the plants swaying in the current, a few bubbles from the air stone and the tank
// light rippling on the gravel. The tank and its scape are baked (blender/zones/aquarium.py). It has its own light, so
// none of it dims with the lamps. It moves only while some of it is drawn, once a frame.
const UP = new THREE.Vector3(0.1, 1, 0.25).normalize();
const lit = (n, p, o) => soft(n, p, { ...o, light: UP });
const glow = m => { m.userData.lamp = 'glow'; return m; };
const B = (x, y, z) => new THREE.Vector3(x, z, -y);

// A fish built along +x (three's axes, its middle at the origin): the body turned from a profile and flattened,
// its fins as thin shapes, its eyes; the tail apart so it can beat.
function fishModel(f, bodyMat, finMat) {
  const L = f.len, kit = makeKit({ light: lit, ambient: 0.5, sky: 0.3, key: 0.32 }), fins = makeKit({ light: lit, ambient: 0.55, sky: 0.25, key: 0.2 });
  const tall = f.kind === 'angel' ? 0.62 : f.kind === 'platy' ? 0.36 : 0.27, wide = f.kind === 'angel' ? 0.16 : 0.45;
  const prof = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    prof.push(new THREE.Vector2(Math.max(0.0004, L * tall * 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.08) ** 0.75) * (1 - 0.55 * t)), L * (0.42 - 0.84 * t)));
  }
  const body = new THREE.LatheGeometry(prof, 18);
  body.rotateZ(-Math.PI / 2);
  body.scale(1, 1, wide);
  const colour = {
    tetra: (n, p) => (p.x < -L * 0.05 && p.y < 0 ? '#c8322a' : p.y > L * 0.02 && p.y < L * 0.075 ? '#2fd6f0' : p.y > 0 ? '#3a4a52' : '#c9ccd0'),
    platy: (n, p) => (p.y > L * 0.08 ? '#c2451a' : '#ef7a22'),
    angel: (n, p) => ([-0.18, 0.05, 0.27].some(c => Math.abs(p.x / L - c) < 0.05) ? '#202224' : '#cfd3d6'),
  }[f.kind];
  kit.add(body, colour);
  for (const s of [-1, 1]) {
    kit.ball(L * 0.045, '#08090a', { at: [L * 0.3, L * tall * 0.08, s * L * tall * 0.5 * wide * 0.72], seg: 8, rings: 6 });
    kit.ball(L * 0.016, '#e8eef2', { at: [L * 0.31, L * tall * 0.1, s * L * tall * 0.5 * wide * 0.92], seg: 6, rings: 4 });
  }
  const shape = pts => { const sh = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? sh.lineTo(x * L, y * L) : sh.moveTo(x * L, y * L))); return new THREE.ShapeGeometry(sh, 4); };
  const finColour = { tetra: '#8a9aa4', platy: '#b8390f', angel: '#bfc4c8' }[f.kind];
  if (f.kind === 'angel') {
    fins.add(shape([[0.15, 0.25], [-0.05, 0.62], [-0.32, 0.86], [-0.2, 0.3]]), finColour);
    fins.add(shape([[0.12, -0.25], [-0.06, -0.62], [-0.33, -0.86], [-0.2, -0.3]]), finColour);
  } else {
    fins.add(shape([[0.05, tall * 0.42], [-0.08, tall * 0.85], [-0.2, tall * 0.4]]), finColour);
    fins.add(shape([[-0.06, -tall * 0.4], [-0.16, -tall * 0.72], [-0.24, -tall * 0.3]]), finColour);
  }
  for (const s of [-1, 1]) fins.add(shape([[0.18, -0.02], [0.06, -0.14], [0.1, -0.03]]), finColour, { at: [0, 0, s * L * tall * 0.5 * wide * 0.8], rot: [s * 0.5, 0, 0] });
  const tail = makeKit({ light: lit, ambient: 0.55, sky: 0.25, key: 0.2 });
  const tp = f.kind === 'angel' ? [[0, 0], [-0.22, 0.2], [-0.28, 0.16], [-0.2, 0], [-0.28, -0.16], [-0.22, -0.2]]
    : f.kind === 'platy' ? [[0, 0], [-0.24, 0.17], [-0.3, 0.12], [-0.28, 0], [-0.3, -0.12], [-0.24, -0.17]]
      : [[0, 0], [-0.22, 0.14], [-0.26, 0.11], [-0.18, 0], [-0.26, -0.11], [-0.22, -0.14]];
  tail.add(shape(tp), f.kind === 'tetra' ? '#9fb0b8' : finColour);
  const g = new THREE.Group();
  const bodyMesh = kit.mesh(bodyMat), finMesh = fins.mesh(finMat), tailMesh = tail.mesh(finMat);
  tailMesh.matrixAutoUpdate = true;
  tailMesh.position.x = -L * 0.38;
  g.add(bodyMesh, finMesh, tailMesh);
  return { g, tail: tailMesh, meshes: [bodyMesh, finMesh, tailMesh] };
}

// The plants in one mesh, each vertex remembering where it rests and how much of the sway it takes (its height up the
// blade, squared) and which plant it belongs to.
function plantsModel(mat) {
  const kit = makeKit({ light: lit, ambient: 0.48, sky: 0.3, key: 0.22 });
  const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const meta = [], sway = [];
  PLANTS.forEach((p, pi) => {
    const [px, py] = p.at, z0 = gravelZ(px, py) - 0.004;
    for (let j = 0; j < p.n; j++) {
      const a = (j / p.n) * Math.PI * 2 + rnd() * 0.6, grass = p.kind === 'grass';
      const sh = SHAPE[p.kind], h = p.h * (0.7 + 0.3 * rnd()), w = sh.w * (0.7 + 0.3 * rnd()), lean = sh.lean[0] + (sh.lean[1] - sh.lean[0]) * rnd();
      const pts = [];
      for (let k = 0; k <= 10; k++) {
        const t = k / 10, out = grass ? lean * t * t : lean * Math.sin(t * Math.PI * 0.6) * 1.4;
        const hz = grass ? h * t : h * (t < 0.35 ? t * 1.3 : 0.455 + (t - 0.35) * 0.84);
        const ww = grass ? w * (1 - 0.6 * t) : w * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.25) / 0.75))) + 0.002;
        pts.push({ c: B(px + Math.cos(a) * (0.006 + out), py + Math.sin(a) * (0.006 + out) * (grass ? 0.5 : 1), z0 + hz), w: ww, t });
      }
      const pos = [], side = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)).applyAxisAngle(new THREE.Vector3(0, 1, 0), (rnd() - 0.5) * 0.8);
      for (let k = 0; k < 10; k++) {
        const q = [pts[k].c.clone().addScaledVector(side, -pts[k].w / 2), pts[k].c.clone().addScaledVector(side, pts[k].w / 2), pts[k + 1].c.clone().addScaledVector(side, pts[k + 1].w / 2), pts[k + 1].c.clone().addScaledVector(side, -pts[k + 1].w / 2)];
        for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(q[i].x, q[i].y, q[i].z); sway.push(Math.min(1, ((q[i].y - z0) / 0.42) ** 2)); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.computeVertexNormals();
      for (let i = 0; i < pos.length / 3; i++) meta.push(pi);
      const dark = grass ? new THREE.Color('#2f6b2c') : new THREE.Color('#2c5e26'), light = grass ? new THREE.Color('#79b44a') : new THREE.Color('#5d9a3a');
      kit.add(geo, (n, p) => dark.clone().lerp(light, Math.min(1, Math.max(0, (p.y - z0) / h))));
    }
  });
  const mesh = kit.mesh(mat);
  const rest = Float32Array.from(mesh.geometry.attributes.position.array), weight = Float32Array.from(sway);
  return { mesh, rest, weight, plant: Int32Array.from(meta) };
}

function causticTexture() {
  // A tileable net of bright lines where cells of light meet, as a shallow tank light makes on its bed.
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = penOf(c), img = g.createImageData(N, N), pts = [];
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 14; i++) pts.push([r() * N, r() * N]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let d1 = 1e9, d2 = 1e9;
    for (const [px, py] of pts) for (let ox = -N; ox <= N; ox += N) for (let oy = -N; oy <= N; oy += N) {
      const d = Math.hypot(x - px - ox, y - py - oy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const v = Math.max(0, 1 - (d2 - d1) / 5) ** 2 * 255, o = (y * N + x) * 4;
    img.data[o] = v * 0.75; img.data[o + 1] = v * 0.95; img.data[o + 2] = v; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function makeAquarium(scene) {
  const group = new THREE.Group();
  group.name = 'aquarium_life';
  const bodyMat = glow(new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }));
  const finMat = glow(new THREE.MeshBasicMaterial({ vertexColors: true, fog: true, side: THREE.DoubleSide }));
  const fish = FISH.map(f => { const m = fishModel(f, bodyMat, finMat); m.g.matrixAutoUpdate = false; group.add(m.g); return { f, ...m }; });
  const plants = plantsModel(finMat);
  group.add(plants.mesh);
  const bubbleMat = glow(new THREE.MeshBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.55, depthWrite: false, fog: true }));
  const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), bubbleMat, BUBBLES.count);
  bubbles.frustumCulled = false;
  group.add(bubbles);
  // The tank light on the gravel: two layers of the same net drifting different ways, lying on the bed's slope.
  const tex = new THREE.CanvasTexture(document.createElement('canvas'));
  const sheets = [[6, 1.1, 0.13], [4.6, 0.85, 0.09]].map(([rx, ry, k]) => {
    const t = tex.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(BED.x[1] - BED.x[0] - 0.01, BED.y[1] - BED.y[0] - 0.01), glow(new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(k, k, k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true })));
    const cx = (BED.x[0] + BED.x[1]) / 2, cy = (BED.y[0] + BED.y[1]) / 2;
    m.position.copy(B(cx, cy, gravelZ(cx, cy) + 0.0045));
    m.rotation.set(-Math.PI / 2 + Math.atan2(0.018, BED.y[1] - BED.y[0]), 0, 0);
    m.renderOrder = 1;
    group.add(m);
    return m;
  });
  const idle = window.requestIdleCallback || (f => setTimeout(f, 200));
  idle(() => { const c = causticTexture(); for (const m of sheets) { m.material.map.image = c; m.material.map.needsUpdate = true; } });

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const t0 = performance.now();
  let last = -1;
  // Once a frame from whichever of its meshes is drawn first; a number instead sets the clock (for the tests).
  function tick(at) {
    const now = performance.now(), set = typeof at === 'number';
    if (!set && now - last < 4) return;
    last = now;
    const t = set ? at : (now - t0) / 1000;
    for (const { f, g, tail } of fish) {
      const s = fishAt(f, t);
      g.position.copy(B(s.x, s.y, s.z));
      g.quaternion.setFromAxisAngle(Y, s.yaw + 0.06 * Math.sin(t * 3 + f.ph));
      g.updateMatrix();
      tail.rotation.y = (0.25 + 0.3 * s.pace) * Math.sin(t * (7 + 5 * s.pace) + f.ph);
      g.updateMatrixWorld(true);
    }
    const pos = plants.mesh.geometry.attributes.position, { rest, weight, plant } = plants;
    for (let i = 0; i < pos.count; i++) {
      const ph = plant[i] * 1.7, w = weight[i] * SWAY;
      pos.array[i * 3] = rest[i * 3] + w * Math.sin(t * 0.8 + ph);
      pos.array[i * 3 + 2] = rest[i * 3 + 2] + 0.4 * w * Math.sin(t * 0.55 + ph * 1.3);
    }
    pos.needsUpdate = true;
    for (let i = 0; i < BUBBLES.count; i++) {
      const b = bubbleAt(i, t);
      if (b) m4.compose(B(b.x, b.y, b.z), q.identity(), sc.setScalar(b.r));
      else m4.makeScale(0, 0, 0);
      bubbles.setMatrixAt(i, m4);
    }
    bubbles.instanceMatrix.needsUpdate = true;
    sheets[0].material.map.offset.set((t * 0.018) % 1, (t * 0.007) % 1);
    sheets[1].material.map.offset.set((-t * 0.013) % 1, (t * 0.011) % 1);
  }
  for (const o of [plants.mesh, ...sheets, ...fish.flatMap(x => x.meshes)]) o.onBeforeRender = tick;
  tick();
  scene.add(group);
  return { group, fish, tick };
}
