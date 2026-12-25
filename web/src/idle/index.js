import * as THREE from 'three';
import { DEG, makeRig } from './rig.js';
import { clamp, makeMove } from './curve.js';
import { matrices, overHands } from './cloth.js';
import { MOVES, faceOf } from './moves.js';
import { makeChooser } from './choose.js';
import { makeGaze } from './gaze.js';
import { makeBody } from './body.js';
import { whenIdle } from '../pure/slices.js';

// His size in the house, and his head's again on top of it (me.js).
const SIZE = 0.9, HEAD = 0.9;
// How near something is that he looks at (m), how fast his legs go from the clip's stance to his own, per second, and how
// long the pocket takes to fall flat behind his hands when he walks off (s).
const NEAR = 5, SETTLE = 7, FALL = 0.35;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Left alone, he stands easy, looks round, and now and then does something: see moves.js for what, choose.js for when.
// Each frame, in this order: before() ahead of the animation, under(dt, on) after it, over(dt, now) once the legs stand.
// `pin`: { id, slow, who } plays one movement over and over, for looking at it (`who`: whom he strokes); show() changes it.
// `deeds`: what he does with more than his own body, by name: called, it is under way until he is no longer left alone.
export function makeIdle(me, { pin = null, deeds = {}, rand = Math.random } = {}) {
  const known = p => (p && (Object.hasOwn(MOVES, p.id) || Object.hasOwn(deeds, p.id)) ? p : null);
  pin = known(pin);
  const list = []; me.root.traverse(o => { if (o.isBone) list.push(o); });
  const at = new Map(list.map((o, i) => [o, i])), clip = me.acts.Idle_Loop.getClip(), first = Object.fromEntries(clip.tracks.map(t => [t.name, t.values.slice(0, t.getValueSize())]));
  let skin = null; me.root.traverse(o => { if (!skin && o.isSkinnedMesh && o.skeleton.bones.includes(me.bones.index_01_l)) skin = o.skeleton; });
  const inv = o => skin.boneInverses[skin.bones.indexOf(o)], m = new THREE.Matrix4(), q = new THREE.Quaternion();
  // The hand as it was made, held flat; the rest as the first frame of his standing clip.
  const made = list.map(o => (skin.bones.includes(o) && skin.bones.includes(o.parent) ? q.setFromRotationMatrix(m.copy(inv(o)).invert().premultiply(inv(o.parent))).toArray() : o.quaternion.toArray()));
  const rig = makeRig(list.map((o, i) => ({ name: o.name, up: at.get(o.parent) ?? -1, p: Array.from(first[`${o.name}.position`] || o.position.toArray(), x => x * SIZE), q: Array.from(first[`${o.name}.quaternion`] || made[i]) })));
  const body = makeBody(rig, made), chooser = makeChooser(rand), gaze = makeGaze(rand), hips = list[body.HIPS];
  const standQ = body.stand.q.map(([i, v]) => [list[i], new THREE.Quaternion().fromArray(v)]), standP = new THREE.Vector3().fromArray(body.stand.p).divideScalar(SIZE);
  const raw = list.map(() => new THREE.Quaternion()), rawP = new THREE.Vector3(); let held = false, w = 0, move = null, t = 0, rest = 1.5, busy = 0, now = null, cut = false, was = false, cloth = 0, spent = 0;
  const eyes = makeLids(me), pocket = makePocket(me, list, rig, () => body.pose(makeMove(MOVES.pocket({})), 3.5)), place = [0, 0, 0], extra = {};

  // The mixer writes only what changed since its last frame, so every bone is given back as it left it.
  function before() { if (!held) return; for (let i = 0; i < list.length; i++) list[i].quaternion.copy(raw[i]); hips.position.copy(rawP); held = false; }
  function under(dt, on) {
    w = clamp(w + (on ? dt : -dt) * SETTLE); if (!w && !body.busy) return;
    for (let i = 0; i < list.length; i++) raw[i].copy(list[i].quaternion); rawP.copy(hips.position); held = true;
    const k = w * w * (3 - 2 * w); if (w) { for (const [o, v] of standQ) o.quaternion.slerp(v, k); hips.position.lerp(standP, k); }
  }
  function start(id, here) {
    if (Object.hasOwn(deeds, id)) { deeds[id](); chooser.done(); rest = 1.5; return; }
    const look = me.look, made = MOVES[id]({ face: faceOf(look.head, me.hoodUp), beat: here.beat?.secs, ahead: here.beat?.ahead });
    move = makeMove(made); now = id; t = 0;
  }
  const stop = () => { move = null; now = null; chooser.done(); rest = 1.5; };
  // `here`: { on, calm (nothing of his own to do now), facing, spots (places to look at), ...what whatFits asks }.
  function over(dt, here) {
    if (here.on && !was) chooser.alone(); was = here.on;
    if (!here.on && !body.busy) { if (move) stop(); return; }
    const from = performance.now(); cut = false;
    if (!here.on) { if (move) stop(); }
    else {
      if (move) { if (!here.calm) { stop(); cut = true; } else if ((t += dt / (pin?.slow || 1)) >= move.secs) stop(); }
      else if (here.calm) { if (pin) { if ((rest -= dt) <= 0) start(pin.id, here); } else if (chooser.due(dt)) start(chooser.next(here), here); }
      busy += ((move ? 1 : 0) - busy) * Math.min(1, dt * 5);
      const eye = me.headNow(), spots = []; for (const p of here.spots) { const dx = p.x - eye.x, dz = p.z - eye.z, d = Math.hypot(dx, dz), a = wrap(Math.atan2(dx, dz) - here.facing) / DEG; if (d < NEAR && d > 0.4 && Math.abs(a) < 75) spots.push([a, -Math.atan2(p.y - eye.y, d) / DEG]); }
      const g = gaze.tick(dt, spots, !!move); extra['head.yaw'] = g.yaw * (1 - busy); extra['head.pitch'] = g.pitch * (1 - busy); extra['chest.yaw'] = g.chest * (1 - busy);
      eyes(Math.max(g.lids, move ? move.at(t).eyes || 0 : 0));
    }
    if (!here.on) eyes(0);
    me.root.position.toArray(place);
    for (let i = 0; i < list.length; i++) list[i].quaternion.toArray(rig.Q[i]); for (let c = 0; c < 3; c++) rig.P[body.HIPS][c] = hips.position.getComponent(c) * SIZE;
    if (body.over(dt, { on: here.on, move, t, extra, cut }, place, me.root.rotation.y)) { for (let i = 0; i < list.length; i++) list[i].quaternion.fromArray(rig.Q[i]); hips.position.set(...rig.P[body.HIPS]).divideScalar(SIZE); }
    cloth = move ? move.at(t).cloth || 0 : Math.max(0, cloth - dt / FALL); pocket.show(cloth);
    spent += (performance.now() - from - spent) * 0.05;
  }
  return { before, under, over, get pinned() { return pin; }, show(p) { pin = known(p); if (move) stop(); rest = 0.5; }, start(id, here = {}) { start(id, here); }, get now() { return now; }, get at() { return move ? t / move.secs : 0; }, get on() { return w > 0; }, get cost() { return spent; }, get strain() { return body.strain; } };
}

// His glowing eyes narrow and shut: their few points are drawn to the eye's own middle line.
function makeLids(me) {
  const all = []; me.root.traverse(o => { if (o.isSkinnedMesh && o.material.name === 'M_Eye_Glow') { const p = o.geometry.attributes.position, y = Array.from({ length: p.count }, (_, i) => p.getY(i)); all.push({ p, y, mid: (Math.min(...y) + Math.max(...y)) / 2 }); } });
  let was = 0;
  return k => { k = clamp(k); if (Math.abs(k - was) < 0.004 && (k || !was)) return; was = k; for (const { p, y, mid } of all) { for (let i = 0; i < p.count; i++) p.setY(i, mid + (y[i] - mid) * (1 - 0.92 * k)); p.needsUpdate = true; } };
}

// The hoodie's front pocket: flat, or over his hands. Where its cloth goes is worked out the first time.
function makePocket(me, list, rig, reach) {
  let mesh = null; me.root.traverse(o => { if (o.isSkinnedMesh && (o.name === 'V3_pocket' || o.parent?.name === 'V3_pocket')) mesh ||= o; });
  if (!mesh) return { show() {} };
  const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal, flat = { pos: Float32Array.from({ length: p.count * 3 }, (_, i) => p.getComponent(Math.floor(i / 3), i % 3)), nor: Float32Array.from({ length: p.count * 3 }, (_, i) => n.getComponent(Math.floor(i / 3), i % 3)) };
  let full = null, k = 0;
  // Worked out while the house has a moment to spare, never in the frame he reaches for it.
  whenIdle().then(() => {
    const { bones, boneInverses } = mesh.skeleton, place = bones.map(b => list.indexOf(b)), W = g.attributes.skinWeight, J = g.attributes.skinIndex;
    const bind = list.map(o => (bones.includes(o) ? boneInverses[bones.indexOf(o)].clone().multiply(mesh.bindMatrix) : new THREE.Matrix4()).elements), four = f => Array.from({ length: p.count * 4 }, (_, i) => f(Math.floor(i / 4), i % 4));
    reach(); const mats = matrices(bind, rig, i => SIZE * (list[i].name === 'Head' ? HEAD : 1));
    full = overHands({ ...flat, idx: g.index.array, joints: Uint16Array.from(four((i, c) => place[J.getComponent(i, c)])), weights: Float32Array.from(four((i, c) => W.getComponent(i, c))) }, mats, rig);
  });
  return {
    show(to) {
      if (!full) return;
      if (Math.abs(to - k) < 0.002 && (to || !k)) return; k = to;
      for (let i = 0; i < p.count; i++) { const j = i * 3; p.setXYZ(i, ...[0, 1, 2].map(c => flat.pos[j + c] + (k ? (full.pos[j + c] - flat.pos[j + c]) * k : 0))); n.setXYZ(i, ...[0, 1, 2].map(c => flat.nor[j + c] + (k ? (full.nor[j + c] - flat.nor[j + c]) * k : 0))); }
      p.needsUpdate = n.needsUpdate = true;
    },
  };
}
