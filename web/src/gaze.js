import * as THREE from 'three';
import { b2t } from './engine.js';
import { makeGlide } from './glide.js';
import { wrap } from './pure/scope.js';
import { closeUps, gazeView, standing } from './pure/gaze.js';

// The painting on the mezzanine, or a piece on the library's shelves, up close: the camera glides from behind me past my
// shoulder until the piece fills the view, holds still there, straight in front of its middle, and glides back to me.
// They all look north, so I look along +z with my right along -x.
// How long the way in and the way out take (seconds); longer from or to a view of me from the front, which has to turn
// all the way round.
const IN = 1.5, OUT = 1.3, ROUND = 0.6;
// Where the camera passes my head: to the right of it (to the left when I stand on the piece's other side), over it and a
// little behind.
const PAST = new THREE.Vector3(-0.46, 0.26, -0.05);
const { lerp: mix, smoothstep } = THREE.MathUtils;
// How far up the screen the controls reach (pixels): the way out, and on an upright phone the walking circle over it.
const CONTROLS = { way: 66, circle: 216 };

export function makeGaze({ camera, me, follow, coarse, meta }) {
  const all = closeUps(meta), middle = new THREE.Vector3(), pass = new THREE.Vector3(), lens = camera.fov;
  let id, piece;
  function pick(which) { id = which; piece = all[id]; middle.copy(b2t(...piece.center)); pass.copy(PAST); pass.x *= piece.side; }
  pick('miniature');
  const glide = makeGlide({ camera, me }), way = new THREE.CatmullRomCurve3([], false, 'centripetal');
  way.arcLengthDivisions = 40;
  let words = null, seen = false;
  const covered = () => (coarse && camera.aspect < 1 ? CONTROLS.circle : CONTROLS.way) / innerHeight;
  const view = () => gazeView(piece, camera.aspect, lens, covered());
  const aim = v => middle.clone().add(new THREE.Vector3(0, v.up, 0)), eye = v => aim(v).add(new THREE.Vector3(0, 0, -v.back));

  // A way to or from behind me goes past my shoulder; any other is straight.
  const behindMe = p => p.z < me.headNow().z - 0.2;
  function along(e, a, b, past) {
    way.points = past ? [a, me.headNow().add(pass), b] : [a, b];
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
    get id() { return id; },
    has: which => Object.hasOwn(all, which),
    pick,
    get moving() { return glide.on; },
    // Where I stand to look, and which way I face there: `at` in Blender's axes, `face` as the character's turn.
    stand() { const [left, off] = standing(view(), piece.side), [x, y] = piece.center; return { at: [x + left, y + off, piece.floor], face: Math.atan2(-left, off) }; },
    enter(from, look) {
      const past = behindMe(from), a = angles(from, look);
      words = null;
      // Past me the camera has its eye on the piece all the way; from the front, up against the wall, it just turns.
      glide.start(from, look, past ? IN : IN + ROUND, (e, f, u) => {
        const v = view(), to = eye(v), p = along(e, f.p, to, past);
        return { p, l: lookFrom(p, a, angles(past ? p : to, aim(v)), smoothstep(u, 0, past ? 0.8 : 1)), fov: mix(f.fov, v.fov, e) };
      }, () => { seen = true; me.root.visible = false; });
    },
    // `tell` runs once the camera is back, if it had got as far as the piece.
    leave(from, look, tell) {
      const past = behindMe(follow().p);
      words = tell;
      glide.start(from, look, past ? OUT : OUT + ROUND, (e, f, u) => {
        const b = follow(), p = along(e, f.p, b.p, past);
        return { p, l: lookFrom(p, angles(past ? p : f.p, f.l), angles(b.p, b.l), smoothstep(u, 0, 1)), fov: mix(f.fov, lens, e) };
      }, () => { me.root.visible = true; say(); });
    },
    // Holds the camera while I look and on the way in and out. Returns false when it is not needed.
    tick(dt, camLook, mode) {
      // Something else took the view on my way back (the desk, a game): it gets the usual lens, and the words still come.
      if (words && !['walk', 'sit', 'rising'].includes(mode)) { glide.stop(); camera.fov = lens; camera.updateProjectionMatrix(); say(); }
      if (glide.tick(dt, camLook)) return true;
      if (mode !== 'gaze') return false;
      const v = view();
      camera.position.copy(eye(v)); camLook.copy(aim(v));
      if (camera.fov !== v.fov) { camera.fov = v.fov; camera.updateProjectionMatrix(); }
      return true;
    },
  };
}
