// The holiday desk's lantern by the front door: a small brass lantern with four glass panes and a candle inside. Its
// glass glows in the colour of the day's holiday from the README's calendar; on a day with none it is a plain warm
// candle. The flame flickers a little; the colour is looked at again once a minute, so it turns over at midnight.
import * as THREE from 'three';
import { piece, mesh, box, rbox, cyl, sph, torus, glow } from './shapes.js';
import { b2t } from './engine.js';
import { holidayAt, dayWords } from './pure/calendar.js';
import { penOf } from './pure/pen.js';

// On the desk under the holiday screen (entry.py: the console's top at 0.78 m, its middle 0.2 m out from the wall).
const LANTERN_AT = [0.2, 1.45, 0.78];
const WARM = '#ffcf8a';
const BRASS = '#b8913f', BRASS_DARK = '#8c6a28', WAX = '#efe6d3';

export function makeLantern(scene, { force = null, now = () => new Date() } = {}) {
  const group = new THREE.Group();
  group.name = 'holiday_lantern';
  group.position.copy(b2t(...LANTERN_AT));
  const S = 0.13, H = 0.19, half = S / 2 - 0.006;
  const parts = [
    // A stepped base, the floor of the cage, a dish and the candle.
    piece(rbox(S, 0.018, S, 0.004), BRASS_DARK, [0, 0.009, 0]),
    piece(rbox(S - 0.016, 0.01, S - 0.016, 0.003), BRASS, [0, 0.023, 0]),
    piece(cyl(0.034, 0.03, 0.006, 24), BRASS, [0, 0.031, 0]),
    piece(cyl(0.021, 0.022, 0.07, 20), WAX, [0, 0.069, 0]),
    piece(cyl(0.0018, 0.0018, 0.008, 6), '#2a2118', [0, 0.108, 0]),
    // The top frame, a four-sided roof, a finial and the ring to carry it by.
    piece(rbox(S, 0.014, S, 0.003), BRASS_DARK, [0, H + 0.035, 0]),
    piece(cyl(0.012, S * 0.66, 0.05, 4), BRASS, [0, H + 0.067, 0], [0, Math.PI / 4, 0]),
    piece(sph(0.011, 12, 10), BRASS, [0, H + 0.098, 0]),
    piece(torus(0.022, 0.0032, 8, 24), BRASS_DARK, [0, H + 0.126, 0]),
  ];
  // Four corner posts and, on each side, a frame round the pane and a thin cross bar.
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(piece(box(0.009, H, 0.009), BRASS, [x * half, 0.028 + H / 2, z * half]));
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2, out = [Math.sin(a) * half, Math.cos(a) * half];
    for (const y of [0.03, 0.028 + H]) parts.push(piece(box(S - 0.012, 0.006, 0.006), BRASS, [out[0], y, out[1]], [0, a, 0]));
    parts.push(piece(box(S - 0.014, 0.0035, 0.0035), BRASS_DARK, [out[0], 0.028 + H * 0.62, out[1]], [0, a, 0]));
  }
  mesh(parts, null, group);

  // The panes: thin glass with the day's colour in it, lit from inside. Each pane is flat, so it is drawn in one pass
  // (three draws a see-through two-sided material twice, looking its shader up again each time).
  const glassMat = new THREE.MeshBasicMaterial({ color: WARM, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: true });
  const pane = new THREE.PlaneGeometry(S - 0.02, H - 0.006);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2, m = new THREE.Mesh(pane, glassMat);
    m.position.set(Math.sin(a) * (half - 0.001), 0.028 + H / 2, Math.cos(a) * (half - 0.001)); m.rotation.y = a; m.renderOrder = 2;
    group.add(m);
  }
  // The flame: a bright core in a soft outer flame, and a faint glow round the lantern in the day's colour.
  const flame = new THREE.Group(); flame.position.y = 0.123;
  const core = new THREE.Mesh(sph(0.006, 12, 10), glow(1.0, 0.96, 0.85)); core.scale.set(1, 2.3, 1);
  const outer = new THREE.Mesh(sph(0.0095, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.85, depthWrite: false }));
  outer.scale.set(1, 2.6, 1); outer.position.y = 0.004;
  flame.add(outer, core);
  group.add(flame);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color: WARM, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }));
  halo.scale.set(0.34, 0.34, 1); halo.position.y = 0.12; halo.renderOrder = 3;
  group.add(halo);
  scene.add(group);

  let day = '', holiday = null;
  const tint = new THREE.Color();
  function paint() {
    const d = now(), key = dayWords(d).key;
    if (key === day) return;
    day = key;
    holiday = holidayAt(d, force);
    tint.set(holiday ? holiday.c.hot : WARM);
    glassMat.color.copy(tint);
    glassMat.opacity = holiday ? 0.34 : 0.22;
    halo.material.color.copy(tint);
  }
  paint();
  let t = 0, check = 0;
  return {
    group,
    // Light it for a given holiday (or none, with an id that is not one), as the page's ?holiday= does.
    show(id) { force = id; day = ''; paint(); },
    get holiday() { return holiday?.id ?? null; },
    get colour() { return '#' + tint.getHexString(); },
    tick(dt) {
      t += dt;
      // A slow sway and an uneven flicker, the halo breathing with it.
      const f = 1 + 0.06 * Math.sin(t * 9.1) + 0.04 * Math.sin(t * 23.7 + 1.3);
      flame.scale.set(1, f, 1); flame.rotation.z = 0.05 * Math.sin(t * 2.3);
      halo.material.opacity = 0.5 + 0.06 * (f - 1) * 10;
      if ((check += dt) > 60) { check = 0; paint(); }
    },
  };
}

// A soft round glow, bright in the middle and gone at the edge.
function haloTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = penOf(c), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(0.35, 'rgba(255,255,255,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
