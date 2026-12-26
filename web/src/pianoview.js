import * as THREE from 'three';

// Where one looks from at the piano: over my shoulder, turned so far that the piano stands clear of the open pages. On a narrow
// screen from further back, the pages over the middle of it.
export function makePianoView({ meta, camera }) {
  const [x, y, z] = meta.points.piano_seat, p = new THREE.Vector3(), l = new THREE.Vector3(), out = { p, l };
  return () => {
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect, far = Math.max(1, 0.62 / half), side = Math.min(1, half / 0.8);
    p.set(x + 0.75 * far, z + 1.55 + 0.1 * far, -(y - 0.8 * far)); l.set(x - 0.52 * side, z + 0.72, -(y + 0.5));
    return out;
  };
}
