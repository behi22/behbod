import * as THREE from 'three';
import { newMatch, stepMatch, DT } from './games/pure/football.js';
import { drawTvMatch, makeTvCamera, followTv } from './games/tvdraw.js';
import { pairKits } from './games/pure/kits.js';
import { homeKitId, awayKitId } from './games/kit.js';

// The live match on the TV: the 3D match's five-a-side in the kits picked on the TV's menu, playing whether or not
// anyone watches (a 90 minute match in ten real ones). It is painted onto the TV as a night broadcast only when it is
// near, faced and on screen, since every repaint is an upload.
const MATCH = 600, NEAR = 12, WARM = Math.round(30 / DT), WARM_CHUNK = 40, BANNER = 2.4;

// `fps`: how often to repaint while it is watched (fewer on a slow device). `head`: the head I wear, for my 22.
export function makeTvMatch({ texture, at, normal, fps = () => 10, head = () => 'visor' }) {
  if (!texture?.image?.getContext) return null;
  const c = texture.image, g = c.getContext('2d'), cam = makeTvCamera();
  const here = new THREE.Vector3(...at), facing = new THREE.Vector3(...normal), to = new THREE.Vector3();
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), screen = new THREE.Sphere(here.clone(), 1.2);
  const fresh = () => newMatch({ kickoff: Math.random() < 0.5 ? 0 : 1 });
  // A match already under way when you arrive, played forward a little each frame so loading never stalls on it.
  let m = fresh(), acc = 0, paint = 1, warm = WARM, goalBy = 0, bannerLeft = 0;
  const minute = () => Math.min(90, Math.floor((m.clock / MATCH) * 90));
  const step = () => {
    for (const e of stepMatch(m, Math.random)) if (e.kind === 'goal') { goalBy = e.team; bannerLeft = BANNER; }
  };
  const show = on => {
    const mine = head();
    drawTvMatch(on, c.width, c.height, m, cam, {
      kits: pairKits(homeKitId(), awayKitId()), minute: minute(), banner: bannerLeft > 0 ? 'GOAL' : '', bad: goalBy === 1,
      heads: m.squad.map(p => (p.team === 0 && p.num === 22 ? mine : p.team ? 'tv' : 'visor')),
    });
  };
  return {
    get match() { return m; },
    get minute() { return minute(); },
    // A first picture nobody sees, painted while the house loads: the first costs 40 ms, the ones after it 2.
    first() { const paper = document.createElement('canvas'); paper.width = c.width; paper.height = c.height; show(paper.getContext('2d')); },
    tick(dt, camera) {
      if (warm > 0) { const n = Math.min(warm, WARM_CHUNK); for (let i = 0; i < n; i++) stepMatch(m, Math.random); warm -= n; return; }
      acc = Math.min(acc + dt, 0.25);
      while (acc >= DT) { step(); acc -= DT; }
      bannerLeft = Math.max(0, bannerLeft - dt);
      if ((m.clock > MATCH && m.phase === 'play') || m.phase === 'over') { m = fresh(); bannerLeft = 0; }
      followTv(cam, m, dt);
      to.copy(camera.position).sub(here);
      if (to.lengthSq() > NEAR * NEAR || to.dot(facing) <= 0) return;
      frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      if (!frustum.intersectsSphere(screen)) return;
      paint += dt;
      if (paint < 1 / fps()) return;
      // What is left over counts toward the next, so a 60 Hz screen gets the full rate, not every third frame for 30.
      paint %= 1 / fps();
      show(g);
      texture.needsUpdate = true;
    },
  };
}
