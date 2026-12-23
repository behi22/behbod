import * as THREE from 'three';
import { b2t } from './engine.js';
import { piece, mesh, cyl, box, PAINT } from './shapes.js';
import { PEN } from './pure/residents.js';
import { bounce, skid } from './pure/pishi.js';

// The pen on the desk's edge that Pishi knocks off and BH-22 puts back.
const R = 0.0045, DROP = 0.75, LONG = new THREE.Vector3(0, 1, 0), FLAT = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export function makeDeskPen(scene, { groundAt, clink, busy }) {
  const body = mesh([
    piece(cyl(R, R, 0.12, 12), '#1f2c55'),
    piece(cyl(R, 0.0012, 0.014, 12), '#c9a227', [0, -0.067, 0]),
    piece(cyl(R * 1.06, R * 1.06, 0.004, 12), '#c9a227', [0, 0.012, 0]),
    piece(box(0.002, 0.04, 0.003), '#c9a227', [0.005, 0.035, 0]),
  ], PAINT, scene);
  body.name = 'desk_pen';
  const home = b2t(...PEN.home).setY(PEN.home[2] + R), out = new THREE.Vector3(-1, 0, 0);
  let st = { at: 'home' };
  // Lying flat along the desk's edge, turned by `turn`, rolled over by `roll`, one end dipped by `tip`.
  function lay(turn, roll = 0, tip = 0) {
    FLAT.set(out.z, 0, -out.x).applyAxisAngle(UP, turn);
    body.quaternion.setFromUnitVectors(LONG, FLAT.setY(-tip).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(LONG, roll));
  }
  const pen = {
    body, home,
    get at() { return st.at; },
    // Pushed `far` toward the desk's edge by her paw; over it, it falls.
    push(far) {
      if (st.at !== 'home' || far <= (st.far || 0)) return;
      st.far = far;
      body.position.copy(home).addScaledVector(out, far); lay(0, far / R);
      if (far < PEN.edge) return;
      const to = b2t(...PEN.fall); to.y = groundAt(to.x, to.z, to.y) + R;
      st = { at: 'fall', t: 0, from: body.position.clone(), to, roll: far / R, hits: 0 };
    },
    rest() { st = { at: 'home' }; body.position.copy(home); lay(0); },
    carry(by) { st = { at: 'carry', by }; },
    drop() {
      if (st.at !== 'carry') return;
      const p = st.by.pos;
      body.position.set(p.x, groundAt(p.x, p.z, p.y) + R, p.z); lay(1); st = { at: 'floor', left: 20 };
    },
    toss() { st = { at: 'fly', t: 0, from: body.position.clone(), to: home.clone() }; },
    tick(dt) {
      if (st.at === 'carry') { const { pos, facing } = st.by; body.position.set(pos.x, pos.y + 0.33, pos.z); body.rotation.set(0, facing, Math.PI / 2); return; }
      // Nobody came for it: it is back on the desk the next time.
      if (st.at === 'floor') { if ((st.left -= dt) < 0 && !busy()) pen.rest(); return; }
      if (st.at !== 'fall' && st.at !== 'fly') return;
      st.t += dt;
      if (st.at === 'fly') {
        const k = Math.min(1, st.t / 0.45);
        body.position.lerpVectors(st.from, st.to, k); body.position.y += Math.sin(Math.PI * k) * 0.25;
        body.rotation.set(0, st.t * 5, Math.PI / 2);
        if (k === 1) { clink('desk', body.position); pen.rest(); }
        return;
      }
      // Off the edge, a bounce or two on the floor, and it rolls to a stop.
      const k = skid(st.t, 1.3), b = bounce(st.t, st.from.y - st.to.y, 0, 0.28);
      body.position.lerpVectors(st.from, st.to, k).setY(st.to.y + b.y);
      lay(k * 0.7, st.roll + k * 30, b.hits ? Math.min(0.5, b.y * 6) : Math.min(0.6, (st.from.y - st.to.y - b.y) / DROP * 0.6));
      if (b.hits && !st.hits) clink('floor', body.position);
      st.hits = b.hits;
      if (k === 1) st = { at: 'floor', left: 25 };
    },
  };
  pen.rest();
  return pen;
}
