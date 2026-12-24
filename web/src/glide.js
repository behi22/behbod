import { ease } from './pure/tier.js';

// The camera's glide from my own view into a closer one and back: the desk's and the painting's. Whoever starts one
// says at each moment of it (`pose(e, from, u)`: e the eased share of the way from 0 to 1, u the plain share of the time)
// where the eye is, what it looks at and how wide the lens is, so the way can follow my head while I move.
const NEAR_HEAD = 0.42;

export function makeGlide({ camera, me }) {
  let g = null;
  return {
    get on() { return !!g; },
    start(from, look, dur, pose, done) { g = { t: 0, dur, pose, done, from: { p: from.clone(), l: look.clone(), fov: camera.fov } }; },
    stop() { g = null; },
    // Moves the camera along. Returns false when no glide is running.
    tick(dt, camLook) {
      if (!g) return false;
      g.t += dt / g.dur;
      const u = Math.min(1, g.t), { p, l, fov, gone } = g.pose(ease(u), g.from, u);
      camera.position.copy(p); camLook.copy(l);
      camera.fov = fov; camera.updateProjectionMatrix();
      // I disappear the moment the camera reaches my head, so it never shows the inside of the hood.
      me.root.visible = !gone && p.distanceTo(me.headNow()) > NEAR_HEAD;
      if (g.t >= 1) { const { done } = g; g = null; done(); }
      return true;
    },
  };
}
