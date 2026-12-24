import * as THREE from 'three';
import { BACK, PETS, makeFelt, raised } from './pure/petted.js';
import { makeFur } from './petfur.js';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
// The parts of her trunk that rise under a hand, from her hips forward, and how far along her back each begins.
const TRUNK = [['hips', 1], ['spine1', 0.8], ['spine2', 0.6], ['chest', 0.4], ['neck1', 0.2]];

// How far Jessi's plume, curled over her back, is put up under a hand (radians, at its foot and above).
const LIFTED = [-0.95, -0.6];
// How far she opens her front and her hind legs for a hand on her belly (radians).
const OPEN = [-1.1, 0.8];

// What lies over any pose of hers: her answer to a hand on her back (`a.hand`, where the palm is, and `a.handK`, how
// much of it is there), and her face turned to a place (`a.gaze`, or null). `turnOn(bone, axis)` and `spin(turn, angle)`
// are the body's own, `coat` her fur's mesh. She leans over the paws on the side the hand is on (`a.by`, whose hand it is).
export function makeFeel(kind, bone, coat, turnOn, spin) {
  const line = BACK[kind].map(([n, h]) => ({ b: bone(n), h, p: new THREE.Vector3() })), felt = makeFelt();
  const turns = n => ({ x: turnOn(n, X), y: turnOn(n, Y), z: turnOn(n, Z) });
  const neck1 = turns('neck1'), neck2 = turns('neck2'), head = turns('head'), ears = [turns('ear1.L'), turns('ear1.R')], tail = (kind === 'pishi' ? ['tail1', 'tail2', 'tail6', 'tail7', 'tail8'] : ['tail1', 'tail2']).map(turns), fur = makeFur(coat), { leans } = PETS[kind];
  const plume = kind === 'jessi', over = turns('hips').z, chest = turns('chest').z, limbs = [['arm.L', 0], ['arm.R', 0], ['thigh.L', 1], ['thigh.R', 1]].map(([n, i]) => [turnOn(n, X), OPEN[i]]);
  const trunk = TRUNK.map(([n, x]) => ({ t: turnOn(n, X), x, b: bone(n) })), hips = bone('hips');
  // How far it is from each part of her trunk to the next, along her.
  bone('hips').updateWorldMatrix(true, true);
  trunk.forEach((s, i) => { if (trunk[i + 1]) s.long = s.b.getWorldPosition(new THREE.Vector3()).distanceTo(trunk[i + 1].b.getWorldPosition(new THREE.Vector3())); });
  const p = new THREE.Vector3(), d = new THREE.Vector3(), face = new THREE.Vector3(), to = new THREE.Vector3(), at = new THREE.Vector3(), q = new THREE.Quaternion(), r = new THREE.Quaternion(), own = new THREE.Quaternion();
  // Her eyes open, asleep or not.
  const lids = ['lid.L', 'lid.R'].map(n => ({ b: bone(n), open: bone(n).quaternion.clone() }));
  // Which way her face points, in her head's own axes.
  const ahead = head.z.axis.clone();
  let gazeK = 0, open = 0;

  function points() { for (const o of line) { o.b.getWorldPosition(o.p); o.p.y += o.h; } }
  const up = new THREE.Vector3(), along = (t, to) => { const s = Math.min(0.9999, Math.max(0, t)) * (line.length - 1), i = Math.floor(s); return to.lerpVectors(line[i].p, line[i + 1].p, s - i); };
  // A place `t` of the way along her back, 0 at the crown of her head, on her fur as it is now (or on her belly, when that
  // is up), `x` and `z` metres to one side of that; gives how far along `up` it is
  // from her bones. `ready`: the fur has been read this frame.
  function back(t, out, ready = false, x = 0, z = 0) {
    for (const o of line) o.b.getWorldPosition(o.p);
    // Up from her, square to her back there, however steep her neck is.
    d.subVectors(along(t - 0.3, d), along(t + 0.3, out)).normalize(); up.set(0, 1, 0).addScaledVector(d, -d.y).normalize();
    along(t, out); out.x += x; out.z += z;
    if (!ready) { fur.now(); fur.near(out, 0.2); }
    return fur.top(p.copy(out), up, out);
  }
  // The place along her back nearest to `hand`, and how near that is.
  function under(hand) {
    points();
    let best = Infinity, along = 0;
    for (let i = 0; i < line.length - 1; i++) {
      d.subVectors(line[i + 1].p, line[i].p);
      const k = Math.min(1, Math.max(0, p.subVectors(hand, line[i].p).dot(d) / d.lengthSq())), far = p.copy(line[i].p).addScaledVector(d, k).distanceTo(hand);
      if (far < best) { best = far; along = (i + k) / (line.length - 1); }
    }
    return { along, near: Math.min(1, Math.max(0, 1 - (best - 0.03) / 0.07)) };
  }

  // `standing`: 1 on her feet, 0 sitting or lying (only what is free to move answers then).
  function lay(a, dt, now, standing) {
    const { along, near } = a.handK > 0.02 ? under(a.hand) : { along: felt.peak, near: 0 };
    const f = felt.step(dt, along, near * a.handK), sway = Math.sin(now * 1.7 + 0.8 * Math.sin(now * 0.61));
    open += ((a.opens ? 1 : 0) - open) * Math.min(1, dt * 4);
    if (open > 0.004) for (const [t, w] of limbs) spin(t, w * open);
    if (f.since < 4) {
      spin(neck1.x, -0.3 * f.head - 0.1 * f.chin); spin(neck2.x, -0.1 * f.head - 0.14 * f.chin); spin(head.x, 0.2 * f.head - 0.26 * f.chin);
      spin(neck2.z, f.tilt * 0.4); spin(head.z, f.tilt); spin(head.y, -f.tilt * 0.5);
      // A cat's ears go out and back, a dog's hang and are drawn back.
      ears.forEach((e, i) => { spin(e.z, (i ? 1 : -1) * (plume ? -0.12 : 0.3) * f.ears); spin(e.x, (plume ? 0 : -0.14) * f.ears - (plume ? 0.25 : 0.6) * f.head); });
      if (standing > 0) {
        const D = trunk.map(s => raised(f, s.x) * standing);
        hips.position.y += D[0];
        let was = 0;
        for (let i = 0; i < trunk.length; i++) { const tilt = i < trunk.length - 1 ? -Math.atan((D[i + 1] - D[i]) / trunk[i].long) : 0; spin(trunk[i].t, tilt - was); was = tilt; }
      }
      if (leans) {
        const side = Math.sign((a.by.x - a.pos.x) * Math.cos(a.facing) - (a.by.z - a.pos.z) * Math.sin(a.facing)), k = side * leans * f.lean * standing * (1 + 0.25 * sway);
        spin(over, -k); spin(chest, 0.3 * k); spin(neck2.z, -0.6 * k); hips.position.x += 0.12 * k;
      }
      // Her plume goes up off her back, out of the hand's way.
      if (plume) { spin(tail[0].x, LIFTED[0] * f.tail * standing); spin(tail[1].x, LIFTED[1] * f.tail * standing); } else { spin(tail[0].x, 0.35 * f.rump * standing); spin(tail[1].x, 0.12 * f.rump * standing); }
      for (const t of tail.slice(2)) { spin(t.x, 0.16 * f.tail * standing); spin(t.y, 0.16 * f.tail * sway); }
    }
    // Her face to what she looks at: her neck and her head share the turn, as far as a cat's go.
    gazeK += ((a.gaze ? 1 : 0) - gazeK) * Math.min(1, dt * 3.5);
    if (a.gaze) { if (gazeK < 0.1) at.copy(a.gaze); else at.lerp(a.gaze, Math.min(1, dt * 6)); }
    if (gazeK < 0.004) return;
    for (const l of lids) l.b.quaternion.slerp(l.open, gazeK * Math.max(0, 1 - a.pose.blink / 0.65));
    hips.updateWorldMatrix(true, true);
    head.z.b.getWorldPosition(p); face.copy(ahead).applyQuaternion(head.z.b.getWorldQuaternion(q)); to.subVectors(at, p).normalize();
    const turn = Math.min(1.2, face.angleTo(to)) * gazeK;
    d.crossVectors(face, to);
    if (d.lengthSq() < 1e-8) return;
    d.normalize();
    for (const [t, share] of [[neck1.x, 0.3], [neck2.x, 0.3], [head.x, 0.4]]) {
      t.b.parent.getWorldQuaternion(q); own.copy(q).invert().multiply(r.setFromAxisAngle(d, turn * share)).multiply(q);
      t.b.quaternion.premultiply(own); t.b.updateWorldMatrix(false, true);
    }
  }
  return { lay, back, fur, up, get lids() { return felt.lids; } };
}
