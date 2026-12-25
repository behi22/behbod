import * as THREE from 'three';
import { VAC, vacAt, slides, hose } from './pure/bh22tools.js';
import { NOSE, bar } from './pure/bh22lines.js';
import { asLight, thinShape } from './bh22lights.js';
import { penOf } from './pure/pen.js';

// The tools BH-22 carries inside (their shapes are built with its body, blender/build_bh22.py; their arithmetic is
// pure/bh22tools.js). `part(name)`: one of its loose parts, its origin at its pivot.
const UP = new THREE.Vector3(0, 1, 0);
// A soft pool of light, brightest in its middle.
function pool(w, d) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = penOf(c), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [k, a] of [[0, 0.55], [0.35, 0.3], [0.7, 0.07], [1, 0]]) gr.addColorStop(k, `rgba(120,255,238,${a})`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.material.userData.lamp = 'glow'; m.renderOrder = 2;
  return m;
}

// The floor tool: its flaps open, the head comes down out of its belly on a tube, reaches out in front and settles level on
// the floor, two side brushes slide out, and it all starts to spin. `want` 1 out, 0 away.
export function makeVacuum(r2, part) {
  const { flaps } = r2, tool = new THREE.Group(), tube = new THREE.Group(), head = part('vac_head'), roller = part('vac_roller');
  r2.body.add(tool); tool.add(tube, head);
  tube.position.set(0, ...VAC.top);
  const one = part('vac_tube'), pipes = slides(1).map((_, i) => { const p = i ? one.clone() : one, w = [1, 0.87, 0.75, 0.64, 0.54][i]; p.scale.set(w, 1, w); tube.add(p); return p; });
  roller.position.set(0, 0.0108 - VAC.out[0], 0.0215);
  head.add(roller, asLight(new THREE.Mesh(thinShape(bar(NOSE)), r2.rgb)));
  const arm = part('vac_arm'), brush = part('vac_brush'), sides = [1, -1].map(s => {
    const a = s > 0 ? arm : arm.clone(), b = s > 0 ? brush : brush.clone();
    if (s < 0) a.rotation.y = Math.PI;
    head.add(a, b);
    return { s, a, b };
  });
  const glow = pool(0.26, 0.2);
  r2.root.add(glow);
  tool.visible = glow.visible = false;
  const p = {}, floor = new THREE.Quaternion(), J = new THREE.Vector3();
  let k = 0, up = 0;
  return {
    want: 0, groups: [tool, glow],
    get k() { return k; },
    // Once a frame, after its body is posed. `over(x, z)`: how much higher the floor is there than under it (a rug's edge).
    tick(dt, over) {
      k = Math.min(1, Math.max(0, k + Math.sign(this.want - k) * Math.min(Math.abs(this.want - k), dt / (this.want ? VAC.time : VAC.time * 0.8))));
      tool.visible = glow.visible = k > 0;
      vacAt(k, p);
      flaps[0].rotation.x = -2.45 * p.flaps; flaps[1].rotation.x = 2.45 * p.flaps;
      if (!k) return;
      // On the floor it stays level and in its place whatever its body does.
      r2.body.updateMatrix();
      floor.setFromRotationMatrix(r2.body.matrix).invert();
      J.set(0, VAC.out[0] + up, VAC.out[1]).sub(r2.body.position).applyQuaternion(floor);
      const into = Math.min(1, p.floor), rise = over(r2.pos.x + Math.sin(r2.facing) * VAC.out[1], r2.pos.z + Math.cos(r2.facing) * VAC.out[1]);
      up += ((Math.abs(rise) < 0.03 ? rise : 0) - up) * Math.min(1, dt * 18);
      J.set(J.x * into, p.y + (J.y - VAC.out[0]) * into, p.z + (J.z - VAC.out[1]) * into);
      head.position.copy(J);
      head.quaternion.identity().slerp(floor, into);
      const dy = VAC.top[0] - J.y, dz = J.z - VAC.top[1], long = Math.hypot(dy, dz, J.x);
      tube.rotation.set(-Math.atan2(dz, dy), 0, Math.asin(J.x / long), 'XZY');
      slides(long - 0.004).forEach((s, i) => { pipes[i].position.y = -s; });
      roller.rotation.x += dt * 26 * p.spin;
      for (const { s, a, b } of sides) {
        const x = s * (0.041 + VAC.arm * p.arms);
        a.position.set(x, 0.0125 - VAC.out[0], 0.004); b.position.set(x, 0.004 - VAC.out[0], 0.004);
        b.rotation.y -= s * dt * 15 * p.spin; b.scale.set(0.3 + 0.7 * p.arms, 1, 0.3 + 0.7 * p.arms);
      }
      glow.material.opacity = 0.42 * p.arms;
      glow.position.set(0, 0.004 + Math.max(0, up), 0.215);
    },
  };
}

// The watering hose: out of the port in its top a bead at a time, up, over the pot's rim and down to the soil; then the water.
const BEAD = 0.0115, MOST = 110;
export function makeHose(r2, part, scene) {
  const { lid } = r2;
  const group = new THREE.Group(), inst = [];
  part('hose').traverse(m => { if (m.isMesh) { const i = new THREE.InstancedMesh(m.geometry, m.material, MOST); i.frustumCulled = false; inst.push(i); } });
  const spout = part('nozzle');
  // The water: a thin tapered stream, and drops that spring off the soil.
  const blue = new THREE.MeshBasicMaterial({ color: '#a9dcff', transparent: true, opacity: 0.6, depthWrite: false }), drop = new THREE.SphereGeometry(0.0032, 8, 6);
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0017, 1, 8, 1, true).translate(0, -0.5, 0), blue);
  const drops = Array.from({ length: 7 }, () => new THREE.Mesh(drop, blue));
  group.add(...inst, spout, stream, ...drops);
  group.visible = false; scene.add(group);
  const port = new THREE.Vector3(), q = new THREE.Quaternion(), v = new THREE.Vector3(), M = new THREE.Matrix4(), S = new THREE.Vector3(1, 1, 1), end = [0, 0, 0], from = [0, 0, 0];
  let share = 0, time = 0;
  return {
    want: 0, pouring: false, groups: [group],
    get out() { return share; },
    // `soil`: where the water should land, `rim`: the pot's rim height, both in the world.
    aim(soil, rim) { this.soil = soil; this.rim = rim; },
    tick(dt) {
      const eased = 0.9 * dt * (0.35 + 1.3 * Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, share))));
      share = this.want ? Math.min(1, share + eased) : Math.max(0, share - eased * 1.15);
      lid.rotation.x += ((share > 0 || this.want ? -1.9 : 0) - lid.rotation.x) * Math.min(1, dt * 9);
      group.visible = share > 0.004;
      if (!group.visible) return;
      time += dt;
      r2.root.updateMatrixWorld(true);
      r2.dome.localToWorld(port.set(0.008, 0.139, -0.03)).toArray(from);
      this.soil.toArray(end); end[1] += 0.055 + 0.004 * Math.sin(time * 2.3);
      // The spout is the first of the points, the beads the rest.
      const { n } = hose(from, end, this.rim + 0.075, share, BEAD, (i, at, way) => {
        v.fromArray(way).normalize(); q.setFromUnitVectors(UP, v);
        if (!i) { spout.position.fromArray(at); spout.quaternion.copy(q); return; }
        if (i > MOST) return;
        M.compose(v.fromArray(at), q, S);
        for (const m of inst) m.setMatrixAt(i - 1, M);
      });
      for (const m of inst) { m.count = Math.min(MOST, Math.max(0, n - 1)); m.instanceMatrix.needsUpdate = true; }
      const wet = this.pouring && share > 0.995;
      stream.visible = wet;
      for (const d of drops) d.visible = wet;
      if (!wet) return;
      v.set(0, 0.028, 0).applyQuaternion(spout.quaternion).add(spout.position);
      stream.position.copy(v); stream.scale.set(1 + 0.12 * Math.sin(time * 31), v.y - this.soil.y, 1 + 0.12 * Math.sin(time * 27 + 1));
      drops.forEach((d, i) => {
        const t = (time * 2.6 + i / drops.length) % 1, a = i * 2.4 + Math.floor(time * 2.6 + i / drops.length) * 1.7;
        d.position.set(v.x + Math.cos(a) * 0.03 * t, this.soil.y + 0.075 * t * (1 - t), v.z + Math.sin(a) * 0.03 * t);
        d.scale.setScalar(1 - 0.6 * t);
      });
    },
  };
}
