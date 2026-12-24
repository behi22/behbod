// The backgammon table on the balcony as far as the house has to know it before its game is there: where it stands, how
// its board is seen, and the camera's way to it, which begins with the press whether the board is ready or not.
import * as THREE from 'three';
import { S, CUP, ASIDE, TABLE, column } from './pure/bglayout.js';
import { ease, turnTo, wayIn } from './pure/bgway.js';

// How the board is seen: from your seat, above and behind its near side with the balcony past it; on a tall screen from
// above its far end, turned a quarter so it runs down the screen. `pitch`: how steeply the camera looks down.
export const VIEWS = { seat: { pitch: 0.8, fov: 46 }, top: { pitch: 1.25, fov: 30 } };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), MID = V(0, S.TOP / 2, 0);

// A point's number stands just outside the board: on the table before the near side, over the rail elsewhere.
export function labelAt(i, shape) {
  const [x, e] = column(i);
  return shape === 'seat' && e > 0 ? [x, 0, S.W / 2 + 0.016] : [x, S.TOP, e * (S.W / 2 + (shape === 'seat' ? 0.014 : 0.011))];
}
export const CORNERS = [-1, 1].flatMap(x => [-1, 1].flatMap(z => [0, S.TOP].map(y => [(x * S.L) / 2, y, (z * S.W) / 2])));

// About the space the panel will leave, until it is laid out.
const roughly = () => ({ left: 3, right: innerWidth - 3, top: innerHeight * 0.2, bottom: innerHeight * 0.86 });
// Where the camera sits so the whole board, its numbers and the cup beside it fill `free` ({ left, top, right, bottom },
// screen pixels); tall spaces look down on the board turned a quarter. A camera is { p, q, fov, x, y } in the board's
// axes, x and y how far the picture is slid; `unit`: how many pixels a metre is at the board's middle.
export function seatFor(free = roughly()) {
  const W = innerWidth, H = innerHeight, fw = Math.max(80, free.right - free.left), fh = Math.max(80, free.bottom - free.top);
  const tall = fh > fw * 1.08, shape = tall ? 'top' : 'seat', { pitch, fov } = VIEWS[shape];
  const dir = tall ? V(-Math.cos(pitch), -Math.sin(pitch), 0) : V(0, -Math.sin(pitch), -Math.cos(pitch));
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(V(), dir, UP));
  // What must show: the board's corners, the cup, and each number with room for its figures (`pad` pixels).
  const pts = CORNERS.map(c => ({ p: V(...c), pad: 0 }));
  for (const a of [0, Math.PI / 2, Math.PI, 1.5 * Math.PI]) for (const y of [0, CUP.h]) pts.push({ p: V(CUP.rest[0] + Math.cos(a) * CUP.r, y, CUP.rest[2] + Math.sin(a) * CUP.r), pad: 2 });
  for (let i = 0; i < 24; i++) pts.push({ p: V(...labelAt(i, shape)), pad: 7 });
  const inv = q.clone().invert(), th = Math.tan((fov * Math.PI) / 360);
  const box = d => {
    const eye = MID.clone().addScaledVector(dir, -d);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const { p, pad } of pts) {
      const v = p.clone().sub(eye).applyQuaternion(inv), z = -v.z;
      const sx = (v.x / z / th) * H / 2, sy = -(v.y / z / th) * H / 2;
      x0 = Math.min(x0, sx - pad); x1 = Math.max(x1, sx + pad); y0 = Math.min(y0, sy - pad); y1 = Math.max(y1, sy + pad);
    }
    return { eye, x0, x1, y0, y1 };
  };
  let lo = 0.3, hi = 6;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2, b = box(mid); if (b.x1 - b.x0 <= fw && b.y1 - b.y0 <= fh) hi = mid; else lo = mid; }
  const b = box(hi), sx = (free.left + free.right) / 2 - W / 2 - (b.x0 + b.x1) / 2, sy = (free.top + free.bottom) / 2 - H / 2 - (b.y0 + b.y1) / 2;
  return { shape, unit: H / (2 * hi * th), seat: { p: b.eye, q, fov, x: -sx, y: -sy } };
}

// The board's axes in the house's.
const turned = new THREE.Quaternion().setFromAxisAngle(UP, TABLE.yaw), middle = V(-ASIDE, 0, 0).applyQuaternion(turned).add(V(...TABLE.at));
const inHouse = ({ p, q, fov, x, y }) => ({ position: p.clone().applyQuaternion(turned).add(middle).toArray(), quaternion: turned.clone().multiply(q).toArray(), fov, offset: [x, y] });

// The way in, from the press on: from where the house was being looked at round to your side of the table in one go
// (pure/bgway.js), the table in the middle of it all the way. The house lives on meanwhile, its frame loop asking for
// the camera (`pose`) before its picture and for the game (`over`) after it. The game is played on the house's own table, so
// nothing takes anything's place: once the camera is there and the game is ready, the house's picture is held, its next one
// without the table's top goes soft behind it, and the game draws the top from there on. The way takes its time by the
// clock, however few pictures the machine manages.
export function comeTo(room, calm) {
  const eye = room.eye(), back = turned.clone().invert(), facing = new THREE.Matrix4(), started = performance.now();
  const p0 = V(...eye.position).sub(middle).applyQuaternion(back).sub(MID).toArray(), q0 = back.clone().multiply(new THREE.Quaternion(...eye.quaternion));
  let { seat } = seatFor(), was = null, eased = 1;
  let u = 0, last = started, cam = null, board = null, there = false, stand = false, hold = false, arrived;
  const mix = (a, b, k) => a + (b - a) * k;
  const goal = () => { const k = ease(eased); return !was || eased >= 1 ? seat : { p: was.p.clone().lerp(seat.p, k), q: was.q.clone().slerp(seat.q, k), fov: mix(was.fov, seat.fov, k), x: mix(was.x, seat.x, k), y: mix(was.y, seat.y, k) }; };
  const seatAt = at => at.p.clone().sub(MID).toArray(), long = calm ? 0.001 : 1.5 + 0.25 * Math.abs(turnTo(p0, seatAt(seat)));
  const lost = () => { stand = there; };
  room.canvas.addEventListener('webglcontextrestored', lost);
  const visit = {
    // The camera this frame and how dark the picture's corners still are; null while the room is held. `wiped`: the canvas
    // was emptied under the held room, which is then drawn once more.
    pose(now, wiped) {
      if (there && wiped) stand = true;
      if (there && !stand) return null;
      const dt = Math.min(0.25, Math.max(0, now - last) / 1000), to = goal();
      last = now; eased = Math.min(1, eased + dt / 0.5);
      u = Math.min(1, u + dt / long);
      if (u >= 1) cam = to; else {
        const s = ease(u), p = V(...wayIn(p0, seatAt(to), u)).add(MID), q = q0.clone().slerp(new THREE.Quaternion().setFromRotationMatrix(facing.lookAt(p, MID, UP)), ease(Math.min(1, u * 2))).slerp(to.q, ease(Math.max(0, u * 2 - 1)));
        cam = { p, q, fov: mix(eye.fov, to.fov, s), x: mix(0, to.x, s), y: mix(0, to.y, s) };
      }
      // The house's picture this frame is the one to be held, or, once it is, the one without the game.
      hold = !!board && !there && u >= 1 && eased >= 1;
      if (there) board.clear();
      return { ...inHouse(cam), dark: 1 - ease(u) };
    },
    // The game over the room as it is held.
    over(now) {
      if (!hold && !there) return;
      if (hold || stand) board.look(cam);
      if (hold) { board.hold(); there = stand = true; hold = false; } else if (stand) { board.soften(); stand = false; arrived(); }
      board.draw(now);
    },
    // Where the camera ends: the space the panel leaves. A new size of the window is drawn once more from there.
    to(free) {
      const next = seatFor(free);
      if (there) { was = null; stand = true; } else { was = goal(); eased = 0; }
      seat = next.seat;
      if (there) cam = seat;
      return next;
    },
    // The game is ready; settles once the camera has come to rest and the room is held behind it.
    join(view) { board = view; return new Promise(r => { arrived = r; }); },
    leave() { board = null; there = hold = false; room.canvas.removeEventListener('webglcontextrestored', lost); room.free(); },
  };
  room.lead(visit);
  return visit;
}
