import * as THREE from 'three';
import { b2t } from './engine.js';
import { inItsWay, isClear, makeMotion, stands } from './pure/secretdoor.js';

// Takes the triangles that lie in a box (Blender axes: x0, y0, z0, x1, y1, z1) out of a mesh and gives them back as a mesh
// of their own with the same material, or null when there are none.
function cutOut(mesh, [x0, y0, z0, x1, y1, z1]) {
  const g = mesh.geometry, p = g.attributes.position, v = new THREE.Vector3(), slack = 0.001;
  mesh.updateMatrixWorld(true);
  const inside = new Uint8Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    inside[i] = v.x > x0 - slack && v.x < x1 + slack && -v.z > y0 - slack && -v.z < y1 + slack && v.y > z0 - slack && v.y < z1 + slack;
  }
  const from = g.index ? g.index.array : Uint32Array.from({ length: p.count }, (_, i) => i), keep = [], out = [];
  for (let i = 0; i < from.length; i += 3) (inside[from[i]] && inside[from[i + 1]] && inside[from[i + 2]] ? out : keep).push(from[i], from[i + 1], from[i + 2]);
  if (!out.length) return null;
  const piece = new THREE.BufferGeometry();
  for (const k of Object.keys(g.attributes)) piece.setAttribute(k, g.attributes[k]);
  piece.setIndex(out); g.setIndex(keep);
  // Only its own corners count for what is in view.
  piece.boundingBox = new THREE.Box3();
  for (const i of out) piece.boundingBox.expandByPoint(v.fromBufferAttribute(p, i));
  piece.boundingSphere = piece.boundingBox.getBoundingSphere(new THREE.Sphere());
  const o = new THREE.Mesh(piece, mesh.material);
  o.name = mesh.name + '_cut';
  o.applyMatrix4(mesh.matrixWorld);
  return o;
}

// The secret door's case and its red book, moved as pure/secretdoor.js says. `d`: its entry in the world file; `leaf`: its
// mesh; `wall`: the mesh of the bookcases, which holds what each way needs round the doorway.
export function makeSecretDoor(scene, d, leaf, wall) {
  const how = d.ways[d.way], pivot = b2t(...(how.pivot || d.at)), motion = makeMotion(d.way), { min, max, hinge } = d.book;
  for (const [k, box] of Object.entries(d.only)) if (k !== d.way && wall) cutOut(wall, box);
  const group = new THREE.Group(), pull = new THREE.Group(), book = cutOut(leaf, [...min, ...max]);
  group.position.copy(pivot);
  scene.add(group);
  leaf.applyMatrix4(new THREE.Matrix4().makeTranslation(...pivot.clone().negate().toArray()));
  group.add(leaf, pull);
  pull.position.copy(b2t(...hinge)).sub(pivot);
  if (book) { book.name = 'secret_book'; book.position.sub(b2t(...hinge)); pull.add(book); }
  const turn = THREE.MathUtils.degToRad(how.turn || 0), tip = THREE.MathUtils.degToRad(d.book.tip);
  return Object.assign(motion, {
    group, home: b2t(...d.at), collider: d.collider, way: d.way, solid: true,
    // `about`: where everybody stands. Gives back whether it is solid, or null when that has not changed.
    move(dt, about) {
      motion.tick(dt, !motion.still && about.some(p => p && inItsWay(d.way, motion.t, motion.open, d.at, [p.x, -p.z, p.y])));
      const { sunk, gone } = stands(d.way, motion.t);
      group.position.set(pivot.x + (how.aside || 0) * gone, pivot.y, pivot.z + how.sink * sunk);
      group.rotation.y = turn * gone;
      pull.rotation.x = -tip * motion.book;
      const solid = !isClear(d.way, motion.t);
      if (solid === this.solid) return null;
      return (this.solid = solid);
    },
  });
}
