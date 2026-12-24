import * as THREE from 'three';
import { b2t } from './engine.js';
import { makeGlide } from './glide.js';
import { ease } from './pure/tier.js';
import { seatView } from './pure/seatview.js';

// The desk: a Call of Duty style glide over my right shoulder and into my eyes, then the whole main monitor fills most
// of the view, with the keyboard and my hands below it (pure/seatview.js, by the view's shape).
// My facing at the desk is +x, so my right is +z and behind me is -x.
export function makeDesk({ camera, me, meta, coarse, follow }) {
  const desk = { pan: 0, range: 0, c: null, v: null, aspect: 0 };
  const glide = makeGlide({ camera, me });
  const eye = () => desk.c.clone().add(new THREE.Vector3(-desk.v.back, desk.v.up, desk.pan * desk.range));
  const aim = () => eye().add(new THREE.Vector3(Math.cos(desk.v.pitch), -Math.sin(desk.v.pitch), 0).multiplyScalar(desk.v.back));
  function fit() { desk.v = seatView(meta.screens.main, camera.aspect); desk.aspect = camera.aspect; desk.range = desk.v.range; }
  const shoulder = h => h.clone().add(new THREE.Vector3(-0.45, 0.22, 0.7));
  // Points along the glide: start, over the right shoulder, into the eyes, the screen. Rebuilt every frame so it
  // follows my head while the sitting animation moves it.
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], false, 'centripetal');

  function enter(from, look) {
    desk.c = b2t(...meta.screens.main.center);
    fit();
    desk.pan = desk.range ? -1 : 0;
    glide.start(from, look, 1.7, poseIn, () => { me.root.visible = false; });
  }
  function leave(from, look, done) {
    glide.start(from, look, 1.4, poseOut, () => { done(); me.root.visible = true; });
  }
  const eyesOf = h => h.clone().add(new THREE.Vector3(0.06, -0.02, 0)), aheadOf = eyes => eyes.clone().add(new THREE.Vector3(1.2, -0.05, 0));
  function poseIn(e, from) {
    const h = me.headNow(), eyes = eyesOf(h), ahead = aheadOf(eyes);
    curve.points[0].copy(from.p); curve.points[1].copy(shoulder(h)); curve.points[2].copy(eyes); curve.points[3].copy(eye());
    const l = e < 0.55 ? from.l.clone().lerp(ahead, ease(e / 0.55)) : ahead.clone().lerp(aim(), ease((e - 0.55) / 0.45));
    return { p: curve.getPoint(e), l, fov: THREE.MathUtils.lerp(from.fov, desk.v.fov, e), gone: e > 0.75 };
  }
  function poseOut(e, from) {
    const h = me.headNow(), eyes = eyesOf(h), ahead = aheadOf(eyes), back = follow();
    curve.points[0].copy(from.p); curve.points[1].copy(eyes); curve.points[2].copy(shoulder(h)); curve.points[3].copy(back.p);
    const l = e < 0.45 ? from.l.clone().lerp(ahead, ease(e / 0.45)) : ahead.clone().lerp(back.l, ease((e - 0.45) / 0.55));
    return { p: curve.getPoint(e), l, fov: THREE.MathUtils.lerp(from.fov, coarse ? 60 : 55, e) };
  }
  // Moves the camera along the glide. Returns false when no glide is running.
  function tick(dt, camLook, atDesk) {
    if (glide.tick(dt, camLook)) return true;
    // A phone turned or a window resized while I sit: the view is fitted to its new shape at once.
    if (desk.c && camera.aspect !== desk.aspect && atDesk()) {
      fit();
      if (!desk.range) desk.pan = 0;
      camera.position.copy(eye()); camLook.copy(aim());
      camera.fov = desk.v.fov; camera.updateProjectionMatrix();
    }
    return false;
  }
  return {
    enter, leave, tick, aim, eye,
    get range() { return desk.range; },
    get gliding() { return glide.on; },
    pan(dx) { desk.pan = Math.max(-1, Math.min(1, desk.pan - dx / (innerWidth * 0.5))); },
  };
}
