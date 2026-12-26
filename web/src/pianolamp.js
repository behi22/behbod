import * as THREE from 'three';
import { warmth, glowColour, HOLD } from './pure/warmth.js';
import { penOf } from './pure/pen.js';

const SOFT = 0.028;      // how far from the bar its light fades out, in metres

// The piano lamp shines a little brighter while the piano plays: a thin warm line of light swells along its shade's lip and eases
// away after. Its bulb sits inside the shade, out of sight, so the light is a strip of its own as long as the bar, turned about it to
// face you, added over what is behind it. The lamp is not on the light switch. At rest the strip is not drawn at all.
export function makePianoLamp({ scene, bulb }) {
  if (!bulb) return { tick() {}, get k() { return 0; }, get glow() { return null; }, at: null };
  const c = document.createElement('canvas');
  const box = new THREE.Box3().setFromObject(bulb), long = box.max.x - box.min.x, R = 32;
  c.height = 2 * R; c.width = Math.round(2 * R * (1 + long / 2 / SOFT));
  // The same all along the bar, and round at its two ends.
  const g = penOf(c), w = c.width;
  for (const [x, wide, grad, on] of [[0, R, g.createRadialGradient(R, R, 0, R, R, R)], [w - R, R, g.createRadialGradient(w - R, R, 0, w - R, R, R)], [R, w - 2 * R, g.createLinearGradient(0, 0, 0, 2 * R), 1]]) {
    for (const [at, a] of [[0, 1], [0.2, 0.62], [0.45, 0.24], [0.7, 0.07], [1, 0]]) for (const s of on ? [-1, 1] : [1]) grad.addColorStop(on ? 0.5 + s * at / 2 : at, `rgba(255,255,255,${a})`);
    g.fillStyle = grad; g.fillRect(x, 0, wide, 2 * R);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map, color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
  mat.userData.lamp = 'glow';
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(long + 2 * SOFT, 2 * SOFT), mat);
  glow.name = 'pianolamp_glow_warm';
  // Along the shade's lip, where its light comes out.
  box.getCenter(glow.position).y -= 0.02;
  glow.renderOrder = 3;
  glow.visible = false;
  // Turned to whichever camera draws it (the view, a reflection, a test's picture) just before it is drawn.
  glow.onBeforeRender = (r, s, camera) => { const e = camera.matrixWorld.elements; glow.rotation.x = -Math.atan2(e[13] - glow.position.y, e[14] - glow.position.z); glow.updateMatrixWorld(); };
  scene.add(glow);
  let k = 0;
  return {
    // Where its light falls from, a little under the bar.
    at: box.getCenter(new THREE.Vector3()).add(new THREE.Vector3(0, -0.06, 0.013)),
    get k() { return k; },
    get glow() { return glow; },
    // song: a song is playing; struck: when a key was last struck by hand (performance.now()).
    tick(dt, song, struck) {
      const next = warmth(k, song || performance.now() - struck < HOLD * 1000, dt);
      if (next !== k) { k = next; mat.color.fromArray(glowColour(k)); glow.visible = k > 0; }
    },
  };
}
