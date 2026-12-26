import * as THREE from 'three';
import { b2t } from './engine.js';
import { inItsWay, isClear, makeMotion, pushed, stands } from './pure/secretdoor.js';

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

// The secret door's case, its red book and the board that shuts its pocket, moved as pure/secretdoor.js says. `d`: its entry
// in the world file; `leaf`: its mesh, `back`: the wood of its other side; `wall`: the mesh of the bookcases, which holds the sill.
export function makeSecretDoor(scene, d, leaf, back, wall) {
  const pivot = b2t(...d.at), motion = makeMotion(), { min, max, hinge } = d.book;
  const group = new THREE.Group(), pull = new THREE.Group(), book = cutOut(leaf, [...min, ...max]), flap = cutOut(leaf, d.flap.box), sill = wall && cutOut(wall, d.sill.box);
  group.position.copy(pivot);
  scene.add(group);
  const own = [leaf, back].filter(Boolean);
  for (const o of own) o.applyMatrix4(new THREE.Matrix4().makeTranslation(...pivot.clone().negate().toArray()));
  group.add(...own, pull);
  pull.position.copy(b2t(...hinge)).sub(pivot);
  if (book) { book.name = 'secret_book'; book.position.sub(b2t(...hinge)); pull.add(book); }
  if (flap) { flap.name = 'secret_flap'; scene.add(flap); }
  const flapAt = flap?.position.x, shut = new THREE.Color(...d.sill.shut), lit = new THREE.Color(1, 1, 1), tint = new THREE.Color();
  // The sill's light is baked with the door open: shut, the case keeps most of it off.
  if (sill) { sill.name = 'secret_sill'; sill.material = wall.material.clone(); scene.add(sill); }
  const tip = THREE.MathUtils.degToRad(d.book.tip);
  return Object.assign(motion, {
    group, flap, sill, home: b2t(...d.at), collider: d.collider, solid: true,
    // `about`: where everybody stands. Gives back whether it is solid, or null when that has not changed.
    move(dt, about) {
      motion.tick(dt, !motion.still && about.some(p => p && inItsWay(motion.t, motion.open, d.at, [p.x, -p.z, p.y])));
      const { sunk, gone } = stands(motion.t);
      group.position.set(pivot.x + d.aside * gone, pivot.y, pivot.z + d.sink * sunk);
      if (flap) flap.position.x = flapAt + pushed(gone, d.aside, d.flap.gap);
      sill?.material.color.copy(wall.material.color).multiply(tint.lerpColors(shut, lit, sunk));
      pull.rotation.x = -tip * motion.book;
      const solid = !isClear(motion.t);
      if (solid === this.solid) return null;
      return (this.solid = solid);
    },
  });
}
