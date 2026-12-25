// The penalty ball, radius `R`: white with eight large stars edged in silver, navy and green in turn (a cube's corners,
// each star's three neighbours the other colour; the map is drawn once and kept as assets/ball-stars.webp), lit soft
// from above like the house's other made pieces, and a soft shadow for the floor under it. A spin turns `turn`.
import * as THREE from 'three';
import { penOf } from './pure/pen.js';

let shadowTex = null, starTex = null;
function shadowTexture() {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = penOf(c), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (shadowTex = new THREE.CanvasTexture(c));
}
function starTexture() {
  if (starTex) return starTex;
  starTex = new THREE.TextureLoader().load('assets/ball-stars.webp');
  starTex.colorSpace = THREE.SRGBColorSpace; starTex.anisotropy = 4;
  return starTex;
}

export function makeBallModel(R) {
  const root = new THREE.Group(), turn = new THREE.Group();
  const geo = new THREE.SphereGeometry(R, 40, 28), n = geo.attributes.normal, col = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) { const k = 0.65 + 0.35 * (0.5 + 0.5 * n.getY(i)); col[i * 3] = k; col[i * 3 + 1] = k * 0.99; col[i * 3 + 2] = k * 0.98; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const ball = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: starTexture(), vertexColors: true, fog: true }));
  ball.rotation.set(0.4, 0.6, 0.1);
  turn.add(ball);
  root.add(turn);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(R * 1.35, 24), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 1;
  // The shadow on the floor at height `floor` under wherever the ball is, fainter and wider as it rises.
  function cast(floor) {
    const h = Math.max(0, root.position.y - R - floor), k = 1 / (1 + h * 1.4);
    shadow.position.set(root.position.x, floor + 0.004, root.position.z);
    shadow.scale.setScalar(1 + h * 0.5);
    shadow.material.opacity = k;
  }
  return { root, turn, shadow, cast };
}
