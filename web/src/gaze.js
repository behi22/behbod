import * as THREE from 'three';
import { b2t } from './engine.js';
import { makeGlide } from './glide.js';
import { wrap } from './pure/scope.js';
import { PLACES, SPOTS } from './pure/persia.js';
import { gazeView, standing, breath, LEAN } from './pure/gaze.js';

// The painting on the mezzanine up close: the camera glides from behind me past my shoulder until the painting in its
// frame fills the view, stands there with a breath in it, leans a little with the pointer, and glides back to me.
// The painting looks north, so I look along +z with my right along -x.
// How long the way in and the way out take (seconds); longer from or to a view of me from the front, which has to turn
// all the way round.
const IN = 1.5, OUT = 1.3, ROUND = 0.6;
// Where the camera passes my head: to the right of it, over it and a little behind.
const PAST = new THREE.Vector3(-0.46, 0.26, -0.05);
const spot = SPOTS.find(s => s.id === 'miniature'), { center, w, h, lamp } = PLACES[spot.id];
const { lerp: mix, smoothstep } = THREE.MathUtils, clamp = v => Math.max(-1, Math.min(1, v));
// On a phone the walking circle and the button under it reach this far up the screen (pixels).
const CONTROLS = 216;

export function makeGaze({ camera, me, follow, coarse }) {
  const middle = b2t(...center), piece = { w, foot: h / 2, top: lamp }, lens = camera.fov, calm = matchMedia('(prefers-reduced-motion: reduce)');
  const glide = makeGlide({ camera, me }), way = new THREE.CatmullRomCurve3([], false, 'centripetal');
  way.arcLengthDivisions = 40;
  const want = { x: 0, y: 0 }, lean = { x: 0, y: 0 };
  let still = 0, words = null, seen = false;
  const view = () => gazeView(piece, camera.aspect, lens, coarse ? CONTROLS / innerHeight : 0);
  // From the painting's middle: along it to my right, up it and off the wall, moved by the breath and by the lean.
  function point(v, off, share) {
    const b = calm.matches ? { x: 0, y: 0 } : breath(still), k = Math.min(1, still / 2);
    return middle.clone().add(new THREE.Vector3(-(b.x * k + lean.x * share), v.up + b.y * k + lean.y * share, -off));
  }
  const eye = v => point(v, v.back, 1), aim = v => point(v, 0, LEAN.look);

  // A way to or from behind me goes past my shoulder; any other is straight.
  const behindMe = p => p.z < me.headNow().z - 0.2;
  function along(e, a, b, past) {
    way.points = past ? [a, me.headNow().add(PAST), b] : [a, b];
    way.needsUpdate = true;
    return way.getPointAt(e);
  }
  // The look turns by its angles, as a head does, so a way back to a view of me from the front never swings through the eye.
  function angles(p, l) { const d = l.clone().sub(p), far = d.length(); return { yaw: Math.atan2(d.x, d.z), pitch: Math.asin(d.y / far), far }; }
  function lookFrom(p, a, b, k) {
    const yaw = a.yaw + wrap(b.yaw - a.yaw) * k, pitch = mix(a.pitch, b.pitch, k), c = Math.cos(pitch);
    return new THREE.Vector3(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c).multiplyScalar(mix(a.far, b.far, k)).add(p);
  }
  function say() { const tell = words; words = null; if (seen) { seen = false; tell(); } }

  return {
    id: spot.id,
    get moving() { return glide.on; }, get still() { return still; },
    // Where I stand to look, and which way I face there: `at` in Blender's axes, `face` as the character's turn.
    stand() { const [left, off] = standing(view()); return { at: [center[0] + left, center[1] + off, spot.at[2]], face: Math.atan2(-left, off) }; },
    enter(from, look) {
      const past = behindMe(from), a = angles(from, look);
      still = 0; words = null;
      want.x = want.y = lean.x = lean.y = 0;
      // Past me the camera has its eye on the painting all the way; from the front, up against the wall, it just turns.
      glide.start(from, look, past ? IN : IN + ROUND, (e, f, u) => {
        const v = view(), to = eye(v), p = along(e, f.p, to, past);
        return { p, l: lookFrom(p, a, angles(past ? p : to, aim(v)), smoothstep(u, 0, past ? 0.8 : 1)), fov: mix(f.fov, v.fov, e) };
      }, () => { seen = true; me.root.visible = false; });
    },
    // `tell` runs once the camera is back, if it had got as far as the painting.
    leave(from, look, tell) {
      const past = behindMe(follow().p);
      words = tell;
      glide.start(from, look, past ? OUT : OUT + ROUND, (e, f, u) => {
        const b = follow(), p = along(e, f.p, b.p, past);
        return { p, l: lookFrom(p, angles(past ? p : f.p, f.l), angles(b.p, b.l), smoothstep(u, 0, 1)), fov: mix(f.fov, lens, e) };
      }, () => { me.root.visible = true; say(); });
    },
    // The pointer over the view, -1 to 1 each way; a finger dragged over it by so many pixels.
    point(x, y) { want.x = clamp(x); want.y = clamp(-y); },
    drag(dx, dy) { want.x = clamp(want.x - dx / (innerWidth * 0.3)); want.y = clamp(want.y + dy / (innerHeight * 0.3)); },
    // Holds the camera while I look and on the way in and out. Returns false when it is not needed.
    tick(dt, camLook, mode) {
      // Something else took the view on my way back (the desk, a game): it gets the usual lens, and the words still come.
      if (words && !['walk', 'sit', 'rising'].includes(mode)) { glide.stop(); camera.fov = lens; camera.updateProjectionMatrix(); say(); }
      if (glide.tick(dt, camLook)) return true;
      if (mode !== 'gaze') return false;
      still += dt;
      const k = Math.min(1, dt * 2.5), on = calm.matches ? 0 : 1, v = view();
      lean.x += (want.x * LEAN.x * on - lean.x) * k; lean.y += (want.y * LEAN.y * on - lean.y) * k;
      camera.position.copy(eye(v)); camLook.copy(aim(v));
      if (camera.fov !== v.fov) { camera.fov = v.fov; camera.updateProjectionMatrix(); }
      return true;
    },
  };
}
