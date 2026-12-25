// Where each stretch of the railing's row of stars lies in the flat picture it is drawn with from afar (../railstars.js).
// The picture holds a band for each side of the row and each way of leaning: seen straight on, and at the slants whose
// tangents are here. From the side a slat shows its depth too and covers more.
export const SIDES = 2, TILTS = [0, 1, 2.4];
// The picture's width in dots, and the empty dots round each stretch: its smaller copies must not run into each other.
const WIDE = 3072, PAD = 8;

// The band, counted from 0, for the tangent `x` of the slant (GLSL): even steps between two bands.
export const tiltOf = x => `min(${x} < ${TILTS[1].toFixed(1)} ? ${x} : 1.0 + (${x} - ${TILTS[1].toFixed(1)}) / ${(TILTS[2] - TILTS[1]).toFixed(2)}, ${(TILTS.length - 1).toFixed(1)})`;

// `runs`: each from its low corner to the far one along its foot (three's metres), `out` the way it faces, `tall` upright.
export function pictureOf(runs) {
  const long = runs.map(r => Math.hypot(...r.to.map((v, i) => v - r.from[i])));
  // The longest has a line for itself, the others share the next ones.
  const lines = [];
  for (const i of long.map((_, k) => k).sort((a, b) => long[b] - long[a])) {
    const l = lines.find(q => q.long + long[i] <= long[lines[0].runs[0]] && q !== lines[0]);
    if (l) { l.runs.push(i); l.long += long[i]; } else lines.push({ runs: [i], long: long[i] });
  }
  const most = Math.max(...lines.map(l => l.runs.length)), dots = (WIDE - 2 * PAD * most) / Math.max(...lines.map(l => l.long));
  const high = Math.ceil(Math.max(...runs.map(r => r.tall)) * dots) + 2 * PAD, band = high * lines.length, size = [WIDE, band * SIDES * TILTS.length];
  const set = runs.map((r, i) => {
    const row = lines.findIndex(l => l.runs.includes(i)), before = lines[row].runs.slice(0, lines[row].runs.indexOf(i));
    const x = PAD + before.reduce((s, k) => s + long[k] * dots + 2 * PAD, 0), y = row * high + PAD, w = long[i] * dots, h = r.tall * dots;
    const at = (a, b) => ({ at: r.from.map((v, k) => v + (r.to[k] - v) * a + (k === 1 ? r.tall * b : 0)), uv: [(x + w * a) / size[0], (y + h * b) / size[1]], out: r.out });
    const wx = r.to[0] - r.from[0], wz = r.to[2] - r.from[2], flat = wx * wx + wz * wz;
    return { ...r, x, y, w, h, corners: [at(0, 0), at(1, 0), at(1, 1), at(0, 1)], rise: r.to[1] - r.from[1], wx: wx / flat, wz: wz / flat };
  });
  return {
    runs: set, size, dots,
    // A place on the row, into `at`: its dot in the first band and how many dots deep it is to the side `out` looks. Gives
    // back the stretch it is on. Asked for every corner of every star, so it makes nothing new.
    place(px, py, pz, at) {
      let best = null, least = Infinity;
      for (const r of set) {
        const fx = px - r.from[0], fz = pz - r.from[2], a = fx * r.wx + fz * r.wz, deep = fx * r.out[0] + fz * r.out[2], b = (py - r.from[1] - r.rise * a) / r.tall;
        const off = Math.max(Math.abs(deep), -a, a - 1, -b, b - 1);
        if (off >= least) continue;
        least = off; best = r;
        at[0] = r.x + r.w * a; at[1] = r.y + r.h * b; at[2] = deep * dots;
      }
      return best;
    },
    // How every band is drawn the `k`th of four times: where it lies, moved by part of a dot, which side is nearer, and
    // which way it leans.
    bands(k) {
      const part = [[0.125, 0.375], [-0.375, 0.125], [-0.125, -0.375], [0.375, -0.125]][k], way = [[1, 0], [0, 1], [-1, 0], [0, -1]][k];
      return Array.from({ length: SIDES * TILTS.length }, (_, i) => ({ shift: [part[0], part[1] + band * i], side: i < TILTS.length ? 1 : -1, lean: way.map(v => v * TILTS[i % TILTS.length]) }));
    },
  };
}
