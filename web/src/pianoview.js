import * as THREE from 'three';

// Where one looks from at the piano. Over the keys the camera stands as high as it takes for all 88 to fit the screen's
// width; on a narrow one it comes no higher than the lamp and slides along to what is being played.
export function makePianoView({ meta, camera }) {
  const [x, y, z] = meta.points.piano_seat, p = new THREE.Vector3(), l = new THREE.Vector3(), out = { p, l };
  let along = 0;
  const half = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
  return (view, dt, mid) => {
    if (view === 'over') {
      const need = 0.75 / half(), high = Math.min(1.75, Math.max(0.98, need)), fits = high >= need;
      along += ((fits ? 0 : THREE.MathUtils.clamp(mid, -0.68, 0.68) * Math.max(0, 1 - (high * half()) / 0.75)) - along) * Math.min(1, 1.6 * dt);
      // Leaning back a little from straight above, so the light stands up behind the keys.
      p.set(x + along, z + 0.80 + high * 0.9, -(y + 0.42 - high * 0.36)); l.set(x + along, z + 0.80, -(y + 0.42 + 0.17 * high));
    } else { const far = Math.max(1, 0.62 / half()); p.set(x + 0.62 * far, z + 1.5 + 0.1 * far, -(y - 0.62 * far)); l.set(x - 0.06, z + 0.86, -(y + 0.52)); }
    return out;
  };
}
