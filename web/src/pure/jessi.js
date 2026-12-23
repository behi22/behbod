// What Jessi's games need worked out: where a thrown ball goes, where she stands to take something in her mouth, and
// which trick comes next. All in three.js axes; a heading's direction is [sin, cos] on x and z.
export const BALL_R = 0.032;
// Just inside the front door (Blender axes), where she comes to meet me.
export const DOOR = [2.55, 1.2];
const G = 9.8, DT = 1 / 60;

// A ball let go at `p` with velocity `v`: every place it will be, 60 a second, until it lies still. It bounces lower
// each time, then rolls out. floor(x, z, y): the height of the floor under it.
export function fly(p, v, floor) {
  let [x, y, z] = p, [vx, vy, vz] = v;
  const at = [[x, y, z]];
  for (let i = 0; i < 600; i++) {
    // Against the side of a step it comes back a little.
    if (floor(x + vx * DT, z + vz * DT, y) > y + 0.02) { vx *= -0.3; vz *= -0.3; }
    x += vx * DT; z += vz * DT; vy -= G * DT; y += vy * DT;
    const low = floor(x, z, y) + BALL_R;
    if (y <= low) {
      y = low;
      if (vy < -0.9) { vy *= -0.5; vx *= 0.68; vz *= 0.68; }
      else {
        vy = 0;
        const s = Math.hypot(vx, vz), k = Math.max(0, s - 1.7 * DT) / (s || 1);
        vx *= k; vz *= k;
      }
    }
    at.push([x, y, z]);
    if (!vx && !vz && !vy) break;
  }
  return at;
}

// Thrown from a hand at `p` to come down `far` ahead along heading `th`.
export function lob(p, th, far, floor) {
  const x = p[0] + Math.sin(th) * far, z = p[2] + Math.cos(th) * far, T = 0.45 + far * 0.11;
  return fly(p, [(x - p[0]) / T, (floor(x, z, p[1]) + BALL_R - p[1]) / T + G * T / 2, (z - p[2]) / T], floor);
}

// The longest throw ahead of me that stays clear of everything until it lies still, or null: straight ahead first, then
// a little to either side. free(a, b): nothing stands on the floor between two places on its way.
export function aim(p, th, floor, free) {
  for (const far of [2.8, 2.3, 1.8, 1.3, 0.9]) for (const side of [0, 0.25, -0.25, 0.5, -0.5]) {
    const at = lob(p, th + side, far, floor);
    let ok = true;
    for (let i = 0; ok && i < at.length - 1; i += 6) ok = free(at[i], at[Math.min(i + 6, at.length - 1)]);
    if (ok) return at;
  }
  return null;
}

// Where the ball is `t` seconds along it.
export function wayAt(at, t, out = [0, 0, 0]) {
  const f = Math.min(Math.max(0, t / DT), at.length - 1), i = Math.floor(f), a = at[i], b = at[Math.min(i + 1, at.length - 1)];
  for (let k = 0; k < 3; k++) out[k] = a[k] + (b[k] - a[k]) * (f - i);
  return out;
}
export const secsOf = at => (at.length - 1) * DT;

// When she takes or lets go of something on the floor, seconds into the clip, and how far ahead of her it is then,
// between her teeth (the clips' own `mouth`, from Blender).
export const MOUTH = { pickup: [0.43, 0.246], drop: [0.5, 0.248], treat: [1.3, 0.249] };

// Where she stands to have `to` just at her mouth, coming from `from`: on that side of it, or the nearest side with room.
export function besideOf(to, from, gap, free) {
  const th = Math.atan2(from[0] - to[0], from[2] - to[2]);
  for (const d of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 2, -2, Math.PI]) {
    const p = [to[0] + Math.sin(th + d) * gap, to[1], to[2] + Math.cos(th + d) * gap];
    if (free(p, to)) return p;
  }
  return null;
}

// Deals the list in a new order each time round, never the same one twice running.
export function dealer(list, rand = Math.random) {
  let deck = [], last;
  return () => {
    if (!deck.length) {
      deck = [...list];
      for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
      if (deck.length > 1 && deck[deck.length - 1] === last) deck.unshift(deck.pop());
    }
    return (last = deck.pop());
  };
}
