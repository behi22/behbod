// The prompt over the thing itself: a small ring on it and the key with what it does just above. When the thing is out
// of view, or has no point of its own, the prompt sits low in the middle instead.
import * as THREE from 'three';
import { tipFor } from './pure/tips.js';

const LIFT = 26, EDGE = 16;

export function makePrompt({ el, ring, scene, camera }) {
  const v = new THREE.Vector3(), box = new THREE.Box3(), found = new Map();
  let last = null, w = 0, h = 0, px = NaN, py = NaN;
  // A thing made in code is found by its own name in the scene, once.
  function pointOf(it) {
    if (!it) return null;
    const t = tipFor(it); if (t) return t;
    if (!found.has(it)) {
      const o = it.obj || scene.getObjectByName(it.id);
      let p = null;
      if (o) { box.setFromObject(o); if (!box.isEmpty()) { box.getCenter(v); p = { x: v.x, y: box.max.y, z: v.z }; } }
      // One that is still on its way is looked for again.
      if (!p) return null;
      found.set(it, p);
    }
    return found.get(it);
  }
  const low = on => { el.classList.toggle('low', on); ring.classList.toggle('on', !on); };
  return {
    pointOf,
    place(it) {
      if (it !== last) { last = it; w = el.offsetWidth; h = el.offsetHeight; px = py = NaN; }
      const p = pointOf(it);
      if (!p) return low(true);
      v.set(p.x, p.y, p.z).project(camera);
      if (v.z > 1 || Math.abs(v.x) > 0.94 || v.y > 0.86 || v.y < -0.9) return low(true);
      const W = innerWidth, H = innerHeight, x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
      const lx = Math.min(W - EDGE - w, Math.max(EDGE, x - w / 2)), ly = Math.max(EDGE, y - LIFT - h);
      // Not over the bar of a song left playing, at the top right.
      if (ly < 60 && lx + w > W - 470 && document.querySelector('.pc-chip')) return low(true);
      low(false);
      if (Math.abs(x - px) < 0.4 && Math.abs(y - py) < 0.4) return;
      px = x; py = y;
      el.style.transform = `translate3d(${lx.toFixed(1)}px, ${ly.toFixed(1)}px, 0)`;
      ring.style.transform = `translate3d(${(x - 6).toFixed(1)}px, ${(y - 6).toFixed(1)}px, 0)`;
    },
    // The label changed (the same thing can offer another action), so it is measured again.
    measure() { last = null; },
  };
}
