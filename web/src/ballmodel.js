// A football of radius `R`: a white shell with twelve dark pentagons where an icosahedron's corners point, and a soft
// shadow for the floor under it. The pentagons sit in `turn`, so a spin turns them while the white keeps its light.
import * as THREE from 'three';
import { piece, mesh, sph } from './shapes.js';

const UP = new THREE.Vector3(0, 1, 0), PHI = (1 + Math.sqrt(5)) / 2;
const POINTS = [[0, 1, PHI], [0, -1, PHI], [0, 1, -PHI], [0, -1, -PHI], [1, PHI, 0], [-1, PHI, 0], [1, -PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [-PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, -1]];

let shadowTex = null;
function shadowTexture() {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (shadowTex = new THREE.CanvasTexture(c));
}

export function makeBallModel(R) {
  const root = new THREE.Group(), turn = new THREE.Group();
  const shell = mesh([piece(sph(R, 28, 20), '#efeeea')]);
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  const patches = mesh(POINTS.map(v => {
    e.setFromQuaternion(q.setFromUnitVectors(UP, new THREE.Vector3(...v).normalize()));
    // Lifted a little off the white, or its straight edges would dip under the round of the ball.
    return piece(new THREE.SphereGeometry(R * 1.024, 5, 2, 0, Math.PI * 2, 0, 0.36), '#1b1d22', [0, 0, 0], [e.x, e.y, e.z], [1, 1, 1], 0.25);
  }));
  turn.add(patches);
  root.add(shell, turn);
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
