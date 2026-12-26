import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { closeUps, gazeView, standing, BACK, DEEP, FILL } from '../../web/src/pure/gaze.js';
import { PLACES, SPOTS, addPersia } from '../../web/src/pure/persia.js';
import { makeCollision, R } from '../../web/src/pure/collide.js';
import { makeInteract } from '../../web/src/pure/interact.js';

const { center, w, h, lamp } = PLACES.miniature, PIECE = { w, foot: h / 2, top: lamp };
// The views it is seen in: phones both ways up, a tablet, windows, laptops, a wide monitor; the lens is 60 on a phone.
const SHAPES = [[360, 640, 60], [360, 800, 60], [390, 844, 60], [844, 390, 60], [640, 360, 60], [768, 1024, 60], [700, 900, 55], [1366, 650, 55], [1440, 900, 55], [1920, 1080, 55], [3440, 1440, 55]];
// What the controls at the bottom take: the way out, and the walking circle over it on a phone held upright.
const low = (W, H, lens) => (lens === 60 && W < H ? 216 : 66) / H;
const each = f => { for (const [W, H, lens] of SHAPES) f(gazeView(PIECE, W / H, lens, low(W, H, lens)), W / H, lens, `${W}x${H}`, H, low(W, H, lens)); };

// Where a point of the piece lands on the view, -1 to 1 each way: x along the wall and y up it from the piece's middle,
// `out` off the wall. The eye sits at `eye` and looks at `aim` on the wall.
function lands([x, y, out], v, aspect, eye = [0, 0], aim = [0, 0]) {
  const to = [aim[0] - eye[0], aim[1] - eye[1], -v.back], n = Math.hypot(...to), f = to.map(a => a / n);
  const r = [-f[2], 0, f[0]], rl = Math.hypot(...r), right = r.map(a => a / rl), up = [right[1] * f[2] - right[2] * f[1], right[2] * f[0] - right[0] * f[2], right[0] * f[1] - right[1] * f[0]];
  const d = [x - eye[0], y - v.up - eye[1], out - v.back], dot = a => a.reduce((s, q, i) => s + q * d[i], 0), t = Math.tan(v.fov * Math.PI / 360), deep = dot(f);
  return [dot(right) / deep / t / aspect, dot(up) / deep / t];
}
const CORNERS = [-w / 2, w / 2].flatMap(x => [[x, -h / 2, DEEP.frame], [x, h / 2, DEEP.frame], [x * 0.5, lamp, DEEP.lamp]]);

test('the painting in its frame, lamp and all, fills the view on every screen, with a little wall round it', () => {
  each((v, aspect, lens, name, H, under) => {
    const at = CORNERS.map(c => lands(c, v, aspect)), room = 2 * (FILL.h - under), x = Math.max(...at.map(p => Math.abs(p[0]))), top = Math.max(...at.map(p => p[1])), foot = Math.min(...at.map(p => p[1]));
    assert.ok(x <= FILL.w + 0.001 && top <= FILL.h + 0.001 && foot >= -FILL.h - 0.001, `${name}: runs off, ${x.toFixed(3)} wide, from ${foot.toFixed(3)} to ${top.toFixed(3)}`);
    assert.ok(Math.abs(x - FILL.w) < 0.001 || top - foot > room - 0.03, `${name}: too small, ${x.toFixed(3)} by ${(top - foot).toFixed(3)}`);
  });
});

test('it stands clear of the buttons under it, in the middle of the view that is left', () => {
  each((v, aspect, lens, name, H, under) => {
    const at = CORNERS.map(c => lands(c, v, aspect)), top = Math.max(...at.map(p => p[1])), foot = Math.min(...at.map(p => p[1])), left = Math.min(...at.map(p => p[0])), right = Math.max(...at.map(p => p[0]));
    assert.ok((foot + 1) / 2 * H > under * H, `${name}: its foot is ${((foot + 1) / 2 * H).toFixed(0)} px up`);
    assert.ok(Math.abs(top + foot - 2 * under) < 0.02 && Math.abs(left + right) < 1e-9, `${name}: from ${foot.toFixed(3)} to ${top.toFixed(3)}, ${left.toFixed(3)} to ${right.toFixed(3)}`);
  });
});

test('the lens is the usual one wherever the eye can sit at the right distance, and never a fisheye', () => {
  each((v, aspect, lens, name) => {
    assert.ok(v.back >= BACK.min && v.back <= BACK.max, name);
    if (aspect >= 1) assert.equal(v.fov, lens, name);
    assert.ok(v.fov >= lens - 0.001 && v.fov < 76, `${name}: ${v.fov.toFixed(1)}`);
  });
});

test('on every screen I stand on open floor, behind the eye and beside it, where the painting is what E is for', () => {
  const read = f => readFileSync(new URL(`../../web/${f}`, import.meta.url), 'utf8'), meta = JSON.parse(read('assets/world.json'));
  addPersia(meta);
  // The book on the side table right behind me is added by the page.
  const [, at, r] = /BOOK_SPOT = \{[^}]*at: \[([^\]]*)\], r: ([\d.]+)/.exec(read('src/spots.js'));
  meta.interact.push({ id: 'book_there', at: at.split(',').map(Number), r: +r });
  const col = makeCollision(meta), things = makeInteract(meta.interact), floor = SPOTS.find(s => s.id === 'miniature').at[2];
  each((v, aspect, lens, name) => {
    const [left, off] = standing(v), p = { x: center[0] + left, y: floor, z: -(center[1] + off) }, where = `${name}: ${left} m aside, ${off.toFixed(2)} m off the wall`;
    assert.ok(off > v.back && Math.hypot(left, off - v.back) > 0.45, `${where} is too near the eye`);
    assert.ok(!col.boxes.some(b => !b.off && p.x + R > b.x0 && p.x - R < b.x1 && p.z + R > b.z0 && p.z - R < b.z1 && p.y + 0.5 > b.y0 && p.y + 0.5 < b.y1), `${where} is in something`);
    assert.equal(things.nearest(p)?.id, 'miniature', where);
  });
});

test('each of the library\'s pieces is seen whole, above the buttons, from open floor on the side with room', () => {
  const meta = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8')), all = closeUps(meta), col = makeCollision(meta);
  assert.equal(Object.keys(all).length, 7);
  for (const [id, piece] of Object.entries(all)) {
    if (id === 'miniature') continue;
    for (const [W, H, lens] of SHAPES) {
      const under = low(W, H, lens), v = gazeView(piece, W / H, lens, under), t = Math.tan(v.fov * Math.PI / 360), deep = v.back - piece.deep.frame, name = `${id} ${W}x${H}`;
      const top = (piece.top - v.up) / deep / t, foot = (-piece.foot - v.up) / deep / t, side = piece.w / 2 / deep / t / (W / H);
      assert.ok(top <= FILL.h + 0.001 && foot >= -FILL.h + 2 * under - 0.02 && side <= FILL.w + 0.001, `${name}: ${side.toFixed(2)} wide, ${foot.toFixed(2)} to ${top.toFixed(2)}`);
      assert.ok(v.fov > 12 && v.fov < 76, `${name}: a lens of ${v.fov.toFixed(1)}`);
      const [left, off] = standing(v, piece.side), p = { x: piece.center[0] + left, z: -(piece.center[1] + off) };
      assert.ok(!col.boxes.some(b => !b.off && p.x + R > b.x0 && p.x - R < b.x1 && p.z + R > b.z0 && p.z - R < b.z1 && 0.5 > b.y0 && 0.5 < b.y1), `${name}: I would stand in something`);
    }
  }
});
