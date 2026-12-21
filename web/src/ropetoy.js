import * as THREE from 'three';
import { PAINT } from './shapes.js';
import { ropeToy } from './pure/rope.js';

// Jessi's rope toy as one mesh (its shape is in pure/rope.js).
export function makeRopeToy() {
  const { position, normal, color, index, rest } = ropeToy(), g = new THREE.BufferGeometry();
  for (const [name, list] of Object.entries({ position, normal, color })) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  g.setIndex(index);
  const toy = new THREE.Mesh(g, PAINT);
  toy.name = 'jessi_toy';
  toy.userData.rest = rest;
  return toy;
}
