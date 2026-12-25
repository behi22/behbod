import * as THREE from 'three';
import { glow, mesh } from './shapes.js';
import { charging, SEGMENTS } from './pure/bh22charge.js';
import { penOf } from './pure/pen.js';

// BH-22 on its dock: the charge runs round the ring under it, bands of light climb its body, its light line breathes and a
// row of lights under its eyes fills up (pure/bh22charge.js says when and how much). `at`: the middle of the dock's plate.
const light = (r, g, b) => { const m = glow(r, g, b); m.userData.lamp = 'glow'; return m; };
// A strip of light, `stops` along it: [how far, how bright].
function strip(stops, up = false) {
  const c = document.createElement('canvas'), n = 256;
  c.width = up ? 1 : n; c.height = up ? n : 1;
  const g = penOf(c), gr = up ? g.createLinearGradient(0, 0, 0, n) : g.createLinearGradient(0, 0, n, 0);
  for (const [k, a] of stops) gr.addColorStop(k, `rgba(96,255,228,${a})`);
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const added = map => { const m = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }); m.userData.lamp = 'glow'; return m; };

export function makeCharge(r2, scene, at) {
  const group = new THREE.Group(), tail = strip([[0, 0], [0.55, 0.05], [0.9, 0.5], [0.985, 1], [1, 0]]), veil = strip([[0, 0], [0.03, 1], [0.1, 0.42], [0.4, 0.13], [1, 0]], true);
  group.position.copy(at);
  // Round the dock's own ring, its picture running along it once round.
  const flat = new THREE.RingGeometry(0.27, 0.289, 96, 1), p = flat.attributes.position, uv = flat.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.atan2(p.getY(i), p.getX(i)) / (2 * Math.PI) + 1) % 1, 0.5);
  // The seam's last column reaches a whole turn instead of falling back to none.
  for (let i = 96; i < p.count; i += 97) uv.setX(i, 1);
  const runner = new THREE.Mesh(flat.rotateX(-Math.PI / 2), added(tail));
  runner.position.y = 0.0022;
  // Each band a veil of light, bright at its top edge and gone a hand's breadth below it.
  const bands = [0, 1].map(() => new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.075, 72, 1, true).translate(0, -0.0375, 0), added(veil)));
  group.add(runner, ...bands);
  scene.add(group);
  group.name = 'bh22_charge'; group.visible = false;
  // The gauge, under its eyes behind the glass.
  const on = light(0.2, 1.03, 0.94), low = light(1.9, 0.75, 0.12), off = light(0.012, 0.045, 0.042), gauge = new THREE.Group();
  // The row twice, lit and dark, each drawn as far as it counts.
  const row = mat => mesh(Array.from({ length: SEGMENTS }, (_, i) => new THREE.PlaneGeometry(0.0062, 0.0042).translate((i - (SEGMENTS - 1) / 2) * 0.0078, -0.036, 0.0006)), mat, gauge);
  const lit = row(on), dark = row(off), each = lit.geometry.attributes.position.count / SEGMENTS;
  gauge.position.set(0, 0.075, 0.0725);
  r2.dome.add(gauge);
  const line = r2.rgb.color.clone(), out = {};
  let since = 0, k = 0;
  gauge.name = 'bh22_gauge'; gauge.visible = false;
  return {
    level: 0.7,
    // `docked`: settled on its contacts; `night`: low on power.
    tick(dt, docked, night) {
      since = docked ? since + dt : 0;
      k += ((docked ? 1 : 0) - k) * Math.min(1, dt * 3);
      this.level = Math.min(1, Math.max(0.08, this.level + dt * (docked ? 0.022 : -0.0035)));
      const show = k > 0.01;
      // Off the dock its line is its own again (the dance colours it).
      if (!show && group.visible) r2.rgb.color.copy(line);
      group.visible = gauge.visible = show;
      if (!show) return;
      charging(since, this.level, night, out);
      runner.rotation.y = out.turn; runner.material.opacity = k * out.run;
      bands.forEach((b, i) => { const s = out.bands[i]; b.position.y = 0.016 + 0.33 * s.up; b.material.opacity = k * s.glow; b.scale.setScalar(1 - 0.1 * s.up); });
      let n = 0;
      while (n < SEGMENTS && out.lit(n)) n++;
      lit.material = out.low ? low : on;
      lit.geometry.setDrawRange(0, n * each); dark.geometry.setDrawRange(n * each, (SEGMENTS - n) * each);
      gauge.scale.setScalar(0.6 + 0.4 * k);
      r2.rgb.color.copy(line).multiplyScalar(1 + (out.breath - 1) * k);
    },
  };
}
