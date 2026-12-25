import * as THREE from 'three';
import { lit } from './matcap.js';

// Jessi's tennis ball, radius `r`: yellow-green felt with its nap, the pale seam, a little dirt from the floor (its
// pictures are drawn by blender/build_ball.py), in the same light as her coat. Without its pictures it is plain felt.
export async function tennisBall(r) {
  const load = (url, colorSpace) => new THREE.TextureLoader().loadAsync(url)
    .then(t => Object.assign(t, { colorSpace, anisotropy: 4 }), () => null);
  const [map, normalMap] = await Promise.all([load('assets/pets/ball.webp', THREE.SRGBColorSpace), load('assets/pets/ball_nrm.webp', THREE.NoColorSpace)]);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), lit('coat', { name: 'ball', map, normalMap, transparent: true, ...(!map && { color: '#cbd83c' }) }));
  // Drawn after its shadow, which lies a little over the floor and would cut a line across its foot.
  ball.renderOrder = 2;
  return ball;
}
