import * as THREE from 'three';
import { b2t } from '../engine.js';
import { penOf } from '../pure/pen.js';

// What the small card before the Cyrus Cylinder says; the card itself is in the house's model (blender/zones/library_props.py,
// name_card). `at`: the middle of its foot, in Blender axes; it leans back 28 degrees, its face to the north.
const W = 0.09, H = 0.0588, LEAN = 28 * Math.PI / 180;
export function makeCard(at) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 334;
  const g = penOf(c);
  g.scale(2, 2);
  draw(g, 256, 167);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const face = new THREE.PlaneGeometry(W - 0.003, H - 0.003);
  face.rotateY(Math.PI);
  face.translate(0, 0.0012 + H / 2, -0.0016);
  face.rotateX(LEAN);
  const card = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ map, color: new THREE.Color(0.86, 0.83, 0.78) }));
  card.material.userData.lamp = 'shelf';
  card.name = 'cylinder_card';
  card.position.copy(b2t(...at));
  card.position.y += 0.0006;
  return card;
}

function draw(g, w, h) {
  g.fillStyle = '#f4efe3'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#b39a6a'; g.lineWidth = 2; g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = '#22201c'; g.textAlign = 'left';
  g.font = "700 21px Georgia, 'Times New Roman', serif"; g.fillText('CYRUS CYLINDER', 18, 38);
  g.font = "italic 16px Georgia, 'Times New Roman', serif"; g.fillText('Replica', 18, 60);
  g.font = "15px Georgia, 'Times New Roman', serif";
  ['Babylon, 539 BCE', 'Clay, Akkadian cuneiform', 'Original: British Museum'].forEach((l, i) => g.fillText(l, 18, 92 + i * 22));
}
