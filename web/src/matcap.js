import * as THREE from 'three';
import { LOOKS } from './pure/looks.js';
import { penOf } from './pure/pen.js';

// The light the pets and BH-22 are drawn in: the house's own light is baked into its walls, so each of their materials
// carries a picture of a lit ball (a matcap, painted from pure/looks.js). The room's lamps dim them with everything
// else (lightswitch.js).
const srgb = v => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055), made = {};
export function matcap(look) {
  if (made[look]) return made[look];
  const N = 128, c = document.createElement('canvas');
  c.width = c.height = N;
  const g = penOf(c), img = g.createImageData(N, N);
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    let x = (px + 0.5) / N * 2 - 1, y = 1 - (py + 0.5) / N * 2;
    const r = Math.hypot(x, y);
    // Past the ball's edge, the edge again.
    if (r > 0.998) { x *= 0.998 / r; y *= 0.998 / r; }
    const v = LOOKS[look](x, y, Math.sqrt(1 - x * x - y * y));
    const i = (py * N + px) * 4;
    img.data[i] = srgb(v[0]); img.data[i + 1] = srgb(v[1]); img.data[i + 2] = srgb(v[2]); img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = made[look] = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Paints these looks ahead of their first use, one at a time with a rest before each.
export async function paintAhead(looks, rest) { for (const look of looks) if (!made[look]) { await rest(); matcap(look); } }

// A material in one of those looks, dimmed with the room's lamps. `shine`: only its glints, added over what is under it.
export function lit(look, { shine = false, ...rest } = {}) {
  const m = new THREE.MeshMatcapMaterial({ matcap: matcap(look), ...rest, ...(shine && { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthWrite: false, fog: false }) });
  m.userData.lamp = 'room';
  // Straight on the screen (the lowest quality) even a faint shine is a big step, a white line round the nose on her
  // white fur: there, what is bright already takes less of it.
  if (shine) m.onBeforeRender = r => { m.blendDst = r.getRenderTarget() ? THREE.OneFactor : THREE.OneMinusSrcColorFactor; };
  return m;
}
