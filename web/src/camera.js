import * as THREE from 'three';
import { makeRegions } from './pure/regions.js';

// The third-person camera over my shoulder: it slides in along its arm instead of passing through furniture and
// stays inside the room I am standing in.
export function makeFollowCam(col, regions) {
  const rooms = makeRegions(regions);
  // `loose`: at the arm's end whatever stands between it and me.
  return function followPose(pos, yaw, pitch, dist, crouchK, loose = false) {
    const l = pos.clone().add(new THREE.Vector3(0, 1.35 - crouchK * 0.36, 0));
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    l.add(new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(-0.32));
    const p = l.clone().add(dir.clone().multiplyScalar(loose ? dist : col.cameraRoom(l, dir, dist)));
    rooms.clamp(rooms.at(pos.x, -pos.z), p, pos.y);
    return { p, l };
  };
}

// The camera seen from her while I pet her (pure/petview.js): whether anything stands between it and her (`air`: the
// house with the cat tree's own beds and her shelves), me too, from her head to her tail; how much of its arm it has; and whether its arm's end is in no thing and no wall, whatever is before it.
const NEAR = 0.04, BODY = 0.17;
export function makePetLook(followPose, col, air) {
  return (hands, me, way, pitch, dist) => {
    const { p, l } = followPose(me, way, pitch, dist, hands.low), x = Math.cos(hands.way), z = -Math.sin(hands.way);
    // My head, my chest and my hips as I bend to her.
    const mine = [[0.24, 1.5], [0.12, 1.2], [0, 0.9]].map(([ahead, up]) => new THREE.Vector3(me.x - z * ahead, me.y + up - 0.55 * hands.low, me.z + x * ahead)), sight = new THREE.Line3(), at = new THREE.Vector3();
    const clear = () => [...[-0.2, 0, 0.2].map(d => hands.at.clone().add(new THREE.Vector3(x * d, 0.12, z * d))), hands.head].every(her => {
      const to = p.clone().sub(her), far = to.length();
      sight.set(her, p);
      return mine.every(v => sight.closestPointToPoint(v, true, at).distanceTo(v) > BODY) && air.cameraRoom(her, to.divideScalar(far), far, true) > far - 0.01;
    });
    const end = followPose(me, way, pitch, dist, hands.low, true), q = end.p, inside = v => col.boxes.some(b => !b.off && v.x > b.x0 - NEAR && v.x < b.x1 + NEAR && v.y > b.y0 && v.y < b.y1 + NEAR && v.z > b.z0 - NEAR && v.z < b.z1 + NEAR);
    return { clear, arm: inside(p) ? 0 : p.distanceTo(l) / dist, free: q.distanceTo(end.l) > dist * 0.97 && !inside(q) };
  };
}
