// The camera's glides between views: from every view the match uses to every other, at both ends, the way never goes
// into a goal but through its mouth beside the keeper, never within 50 cm of him, never within 15 cm of a post or the bar, never out of the
// stadium; what it looks at stays on the pitch (never round at the stands); it starts and ends exactly on the two
// views, at an even pace with no jump, and turns at most 10 degrees a thirtieth of a second (a big turn over a short way
// is spread out, not crammed into a few frames).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glidePath, glideAt, pathLength, pathTurn, glideTime, ease, inGoal } from '../../web/src/games/pure/glide.js';
import { HALF, WIDE } from '../../web/src/games/pure/football.js';
import { GOAL_W, GOAL_H } from '../../web/src/games/pure/ball.js';
import { keepAcross, clearOf, clearGlide, KEEP_CLEAR } from '../../web/src/games/pure/keepview.js';

// The match's views as match3d's aimCamera places them (scene metres: z across, near touchline +z), for the goal at
// `gx`, a ball at bx, by (the match's own x, y) and the keeper at kz across (scene metres).
const v = (pos, look) => ({ pos: { x: pos[0], y: pos[1], z: pos[2] }, look: { x: look[0], y: look[1], z: look[2] } });
const views = (gx, bx, by, kz) => {
  const s = Math.sign(gx), x = Math.max(-HALF + 4, Math.min(HALF - 4, bx * 0.95)), dx = bx - gx, d = Math.hypot(dx, by) || 1;
  return {
    close: v([x, 8.5, -by * 0.6 + 17], [x, 0.4, -by * 0.9 + 0.5]),
    wide: v([Math.max(-HALF + 6, Math.min(HALF - 6, bx * 0.92)), 11.5, 22], [Math.max(-HALF + 6, Math.min(HALF - 6, bx * 0.92)), 0, -1.5 - by * 0.6]),
    walkup: v([gx - s * 8, 7, 14], [gx - s * 8, 0.4, 0]),
    spot: v([gx - s * 11.4, 2, s * 0.8], [gx, 0.9, 0]),
    keep: v([gx + s * 0.4, 1.5, Math.abs(kz) >= 0.9 ? 0 : kz <= 0 ? kz + 0.9 : kz - 0.9], [gx - s * 6, 0.9, 0]),
    shooter: v([bx + (dx / d) * 4.5, 1.9, -(by + (by / d) * 4.5)], [gx, 0.9, -by * 0.15]),
    net: v([gx + s * 1.75, 2.5, -by * 0.25], [bx * 0.5 + gx * 0.35, 0.9, -by * 0.6]),
  };
};
const near = q => { let best = 9; for (const sx of [-1, 1]) { const gx = sx * HALF; for (const sz of [-1, 1]) best = Math.min(best, Math.hypot(q.x - gx, q.z - sz * GOAL_W / 2) + Math.max(0, q.y - GOAL_H)); best = Math.min(best, Math.hypot(q.x - gx, q.y - GOAL_H) + Math.max(0, Math.abs(q.z) - GOAL_W / 2)); } return best; };
const angle = (a, b) => { const la = Math.hypot(a.x, a.y, a.z), lb = Math.hypot(b.x, b.y, b.z); return (Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y + a.z * b.z) / (la * lb)))) * 180) / Math.PI; };

test('every glide between the match\'s views, at both ends: through a goal\'s mouth only, clear of its frame, in the stadium, looking at the pitch, even and smooth', () => {
  const bad = [];
  let pairs = 0;
  for (const gx of [-HALF, HALF]) for (const [bx, by] of [[gx * 0.7, 0], [gx * 0.6, 4], [gx * 0.8, -5], [0, 2]]) for (const kz of [0, 1.8, -2]) {
    const all = views(gx, bx, by, kz);
    for (const [an, a] of Object.entries(all)) for (const [bn, b] of Object.entries(all)) {
      if (an === bn) continue;
      pairs++;
      const path = glidePath(a, b, kz), tag = `${an} to ${bn} (goal ${gx}, ball ${bx.toFixed(1)},${by}, keeper ${kz})`;
      const n = Math.round(glideTime(pathLength(path), pathTurn(path)) * 30);
      const s0 = glideAt(path, 0), s1 = glideAt(path, 1);
      if (Math.hypot(s0.pos.x - a.pos.x, s0.pos.y - a.pos.y, s0.pos.z - a.pos.z) > 1e-9 || Math.hypot(s1.pos.x - b.pos.x, s1.pos.y - b.pos.y, s1.pos.z - b.pos.z) > 1e-9) bad.push(`${tag}: does not start and end on the views`);
      let prev = a.pos, frameP = null, frameD = null, inside = inGoal(a.pos), worstStep = 0, worstTurn = 0;
      for (let i = 0; i <= n * 8; i++) {
        const at = glideAt(path, ease(i / (n * 8))), q = at.pos, dir = { x: at.look.x - q.x, y: at.look.y - q.y, z: at.look.z - q.z };
        if (near(q) < 0.15) { bad.push(`${tag}: ${near(q).toFixed(2)} m from the goal frame at ${i}`); break; }
        // The keeper standing on his line, a line up his middle from his shins to the top of his head.
        const kd = Math.hypot(q.x - (gx - Math.sign(gx) * 0.35), q.z - kz, Math.max(0, 0.2 - q.y, q.y - 1.75));
        if (kd < 0.5) { bad.push(`${tag}: ${kd.toFixed(2)} m from the keeper at ${i}`); break; }
        if (Math.abs(q.x) > 26 || q.z > 28 || q.z < -18 || q.y < 0.4 || q.y > 16) { bad.push(`${tag}: out of the stadium`); break; }
        if (Math.abs(at.look.x) > HALF + 2 || Math.abs(at.look.z) > WIDE + 2 || at.look.y > 2.5) { bad.push(`${tag}: looks off the pitch at ${JSON.stringify(at.look)}`); break; }
        const now = inGoal(q);
        if (now !== inside) { const o = now ? prev : q; if (!(Math.abs(o.x) < HALF && Math.abs(o.z) < GOAL_W / 2 - 0.1 && o.y < GOAL_H - 0.1)) { bad.push(`${tag}: into or out of the goal but by its mouth`); break; } inside = now; }
        prev = q;
        if (i % 8) continue;
        // A thirtieth of a second on.
        if (frameP) { worstStep = Math.max(worstStep, Math.hypot(q.x - frameP.x, q.y - frameP.y, q.z - frameP.z)); worstTurn = Math.max(worstTurn, angle(dir, frameD)); }
        frameP = q; frameD = dir;
      }
      if (worstStep > 1.6) bad.push(`${tag}: ${worstStep.toFixed(2)} m in a thirtieth of a second`);
      if (worstTurn > 10) bad.push(`${tag}: turns ${worstTurn.toFixed(1)} degrees in a thirtieth of a second`);
    }
  }
  assert.ok(pairs > 600, `${pairs} glides`);
  assert.deepEqual(bad.slice(0, 6), [], `${bad.length} bad of ${pairs}`);
});

test('a glide down into my goal\'s view as I walk across my goal (to fetch the ball from its net) goes in by the side of me it began on, never jumping across', () => {
  // A penalty I kept standing that went in beside me: from behind the taker to my goal's view, which moves with me as I
  // go through the middle to the ball; the glide is stepped a frame at a time, its end where that view is then.
  for (const gx of [-HALF, HALF]) for (const [from, to] of [[-0.05, 2.1], [0.05, -2.1]]) {
    const n = 42, a = views(gx, 0, 0, -from).spot;
    let side, prev = null, prevDir = null, worstStep = 0, worstTurn = 0;
    for (let i = 0; i <= n; i++) {
      const path = glidePath(a, views(gx, 0, 0, -(from + ((to - from) * i) / n)).keep, -from, side);
      side = path.side;
      const at = glideAt(path, ease(i / n)), q = at.pos, dir = { x: at.look.x - q.x, y: at.look.y - q.y, z: at.look.z - q.z };
      if (prev) { worstStep = Math.max(worstStep, Math.hypot(q.x - prev.x, q.y - prev.y, q.z - prev.z)); worstTurn = Math.max(worstTurn, angle(dir, prevDir)); }
      prev = q; prevDir = dir;
    }
    assert.ok(worstStep < 1.2 && worstTurn < 14, `goal ${gx}, me from ${from} to ${to} across: ${worstStep.toFixed(2)} m and ${worstTurn.toFixed(1)} degrees in a frame at worst`);
  }
});

test('a glide into my goal\'s view as I walk back from beside a post keeps to the side of me it chose, moves with me, and never comes near me', () => {
  // Their penalty went in by the other post; I stand by this one, a step off my line, and walk back toward the middle as
  // the camera glides in from behind the taker to its place past me by the post. As in the match, each frame the way in
  // is drawn again with me where I am now and the side it chose.
  for (const gx of [-HALF, HALF]) for (const k0 of [2.05, -2.05]) {
    const s = Math.sign(gx), n = 42, a = views(gx, 0, 0, 0).spot, b = v([gx + s * 0.4, 1.5, -Math.sign(k0) * 2.1], [gx - s * 6, 0.9, 0]);
    let side = 0, prev = null, worstStep = 0, worst = 9;
    const passes = new Set();
    for (let i = 0; i <= n; i++) {
      const ky = k0 - (Math.sign(k0) * 1.75 * i) / n, kx = gx - s * (0.36 + (0.5 * i) / n), path = glidePath(a, b, -ky, side);
      side = path.side;
      passes.add(Math.sign(path.P[path.P.length - 3].z + ky));
      for (let j = 0; j < 8; j++) { const q = glideAt(path, ease(Math.min(1, (i + j / 8) / n))).pos; worst = Math.min(worst, Math.hypot(q.x - kx, q.z + ky, Math.max(0, 0.2 - q.y, q.y - 1.75))); }
      const q = glideAt(path, ease(i / n)).pos;
      if (prev) worstStep = Math.max(worstStep, Math.hypot(q.x - prev.x, q.y - prev.y, q.z - prev.z));
      prev = q;
    }
    assert.ok(passes.size === 1 && worst >= 0.5 && worstStep < 1.2, `goal ${gx}, me from ${k0} toward the middle: passes me on ${passes.size} sides, ${worst.toFixed(2)} m from me at nearest, ${worstStep.toFixed(2)} m in a frame at worst`);
  }
});

// The camera as the match takes it into my goal's view and keeps it there (camStep gliding in from behind the taker,
// each frame the way in drawn again with me where I am now, then aimCamera easing): me, the keeper, where `me(i)` says
// ({ ky across, ahead of my line }), anyone else as `others(i)` says (the match's { x, y }), the ball at `ball(i)` ({ bx,
// by }). Its nearest to anybody (to a line up him, shins to head), its largest move in a frame, the glide's own largest
// (with nobody to keep clear of), the view's largest move in a frame while anybody is near its depth, and the nearest it
// stands across to me once the camera is there.
const follow = (gx, me, others, ball, n = 42, after = 120) => {
  const s = Math.sign(gx), a = views(gx, 0, 0, 0).spot, look = { x: gx - s * 6, y: 0.9, z: 0 }, at = gx + s * 0.4;
  const state = { pos: { ...a.pos }, keepSide: 0, sides: new Map() }, g = {}, out = { worst: 9, step: 0, pace: 0, jump: 0, across: 9 };
  let prev = null, raw0 = null, side = 0, y0 = null;
  for (let i = 0; i <= n + after; i++) {
    const k = me(i), keeper = { x: gx - s * k.ahead, y: k.ky }, rest = others(i), bodies = [keeper, ...rest], b = ball(i);
    const y = keepAcross({ x: gx, y: keeper.y, near: rest, bx: b.bx, by: b.by }, state), to = { x: at, y: 1.5, z: -y };
    if (y0 !== null && bodies.some(p => Math.abs(p.x - at) < 1.2)) out.jump = Math.max(out.jump, Math.abs(y - y0));
    y0 = y;
    if (i > n) out.across = Math.min(out.across, Math.abs(y - keeper.y));
    let q;
    if (i <= n) {
      const path = glidePath(a, { pos: to, look }, -keeper.y, side), raw = glideAt(path, ease(i / n)).pos;
      side = path.side;
      if (raw0) out.pace = Math.max(out.pace, Math.hypot(raw.x - raw0.x, raw.y - raw0.y, raw.z - raw0.z));
      raw0 = { ...raw };
      q = clearGlide(g, { ...raw }, bodies, state.sides, 1 / 30);
      state.pos = i < n ? { ...to } : { ...q };
    } else {
      const e = 1 - Math.exp(-3 / 30), p = state.pos;
      state.pos = { x: p.x + (to.x - p.x) * e, y: p.y + (to.y - p.y) * e, z: p.z + (to.z - p.z) * e };
      clearOf(state.pos, bodies, state.sides);
      q = { ...state.pos };
    }
    for (const p of bodies) out.worst = Math.min(out.worst, Math.hypot(q.x - p.x, q.z + p.y, Math.max(0, 0.2 - q.y, q.y - 1.75)));
    if (prev) out.step = Math.max(out.step, Math.hypot(q.x - prev.x, q.y - prev.y, q.z - prev.z));
    prev = q;
  }
  return out;
};
const lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));

test('the camera into my goal\'s view and standing there, with me by a post as it begins: whether I stay there, walk back to the middle, or go across into the net to fetch the ball, it never comes near me and never moves faster than its glide', () => {
  // Their penalty went in by the other post. The view has no room on my post side, nor between me and the ball.
  const walks = {
    'stay by the post': [i => ({ ky: 2.05, ahead: 0.36 }), -1],
    'walk back to the middle': [i => ({ ky: lerp(2.05, 0.3, i / 42), ahead: lerp(0.36, 0.86, i / 42) }), -1.5],
    'go across, deeper in the net than it, to fetch the ball from the far corner': [i => ({ ky: i < 48 ? 2.17 : lerp(2.17, -2.11, (i - 48) / 26), ahead: i < 48 ? 0.36 : i < 100 ? lerp(0.36, -0.63, (i - 48) / 26) : lerp(-0.63, 0.1, (i - 100) / 15) }), -2.37],
    'go across to fetch the ball and carry it out': [i => ({ ky: i < 62 ? lerp(2.02, -1.7, (i - 17) / 25) : lerp(-1.7, -0.6, (i - 62) / 40), ahead: i < 62 ? lerp(0.36, -0.37, (i - 22) / 20) : lerp(-0.37, 2.2, (i - 62) / 40) }), -2.39],
  };
  for (const gx of [-HALF, HALF]) for (const m of [1, -1]) for (const [name, [walk, by]] of Object.entries(walks)) {
    const s = Math.sign(gx), me = i => { const w = walk(i); return { ky: m * w.ky, ahead: w.ahead }; };
    const ball = i => (name.startsWith('go across to') && i >= 62 ? { bx: gx - s * me(i).ahead, by: me(i).ky } : { bx: gx + s * 0.49, by: m * by });
    const r = follow(gx, me, () => [], ball);
    const pinned = name.startsWith('stay') && r.across < KEEP_CLEAR;
    assert.ok(r.worst >= 0.5 && r.step <= r.pace && !pinned, `goal ${gx}, me from ${(m * 2).toFixed(0)}, ${name}: ${r.worst.toFixed(2)} m from me at nearest, ${r.step.toFixed(2)} m in a frame at most (its glide ${r.pace.toFixed(2)}), the view ${r.across.toFixed(2)} m across from me at nearest`);
  }
});

test('my goal\'s view as one of ours fetches the ball from beside the post opposite me and carries it out: the view goes round him smoothly, never jumping across him, and the camera never comes near him or me', () => {
  // I dove the wrong way and lie by the post; it went in a step off the middle, near the view, which stands past it.
  // He comes for it, takes it a step outward and carries it out.
  for (const gx of [-HALF, HALF]) for (const m of [1, -1]) for (const by of [0.98, 0.7, 1.4]) {
    const s = Math.sign(gx), him = { x: 0, y: 0 }, me = () => ({ ky: m * -2.25, ahead: 0.3 });
    const others = i => {
      const t = i < 100 ? (i - 20) / 60 : (i - 110) / 150;
      Object.assign(him, i < 100 ? { x: lerp(gx - s * 9, gx + s * 0.3, t), y: m * lerp(-0.5, by, t) } : { x: lerp(gx + s * 0.3, gx - s * 11, t), y: m * lerp(by + 0.15, 0.3, t) });
      return [him];
    };
    const ball = i => (i < 100 ? { bx: gx + s * 0.49, by: m * by } : { bx: him.x - s * 0.3, by: him.y });
    const r = follow(gx, me, others, ball, 42, 260);
    assert.ok(r.worst >= 0.5 && r.step <= r.pace && r.jump < 0.5, `goal ${gx}, me at ${(m * -2.25).toFixed(2)}, the ball at ${(m * by).toFixed(2)}: ${r.worst.toFixed(2)} m from anybody at nearest, ${r.step.toFixed(2)} m in a frame at most (its glide ${r.pace.toFixed(2)}), the view ${r.jump.toFixed(2)} m in a frame at most`);
  }
});

test('a glide while the ball is in play is short; a long way or a big turn takes longer, up to its most', () => {
  assert.equal(glideTime(60, 180, true), 0.9);
  assert.ok(glideTime(5, 0) < glideTime(25, 0) && glideTime(25, 0) < glideTime(25, 180));
  assert.equal(glideTime(200, 180), 1.8);
  assert.equal(glideTime(0, 0), 0.6);
});
