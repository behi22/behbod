import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openStage } from './stage.mjs';
import { makeCollision } from '../../web/src/pure/collide.js';
import { makeNav } from '../../web/src/pure/nav.js';
import { TOUCH, stepPast, topUnder, inside, gap } from '../../web/src/pure/giveway.js';

// BH-22 and I on the stairs and at their foot, in the house's own frames, my steps stopped by the walls and by him; and the
// marks on his small detail that let it go into his shell from afar.
const stage = await openStage(), skip = stage ? false : 'three.js could not be fetched';
const W = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url))), shut = new Set(W.doors.map(d => d.collider)), nav = makeNav(W, { off: n => n === 'slider_slide' });
const col = makeCollision({ ...W, colliders: W.colliders.filter(c => c.name !== 'mezz_slab' && !shut.has(c.name)) });
async function house(fps) {
  const S = await stage.house({ me: [1.1, 8.9, 0], fps }), { C, pos } = S, r2 = C.bh22;
  for (let i = 0; i < 2000 && !(r2.legs && r2.vacuum); i++) await new Promise(done => setTimeout(done, 5));
  C.moments.due = () => false; S.put('pishi', [14.5, 4, 0]);
  S.solid = (p, was) => {
    stepPast(p, was, r2.pos, q => col.pushOut(q, p.y));
    const g = Math.max(col.groundAt(p.x, p.z, p.y), topUnder(p, r2.pos));
    p.y = Math.abs(g - p.y) < 0.35 ? g : Math.max(g, p.y - 3 / fps);
  };
  S.set = async (me, him, facing, way = []) => {
    const at = ([x, y]) => new S.T.Vector3(x, col.groundAt(x, -y, 3 * Math.max(0, Math.min(1, (8.6 - y) / 4)) + 0.3), -y);
    r2.epoch++; Object.assign(r2, { route: [], then: null, pending: null, aside: false, detour: false, lost: null, held: 0, pushed: 0, state: 'pause', timer: 99, facing });
    r2.pos.copy(at(him)); pos.copy(at(me)); S.walk = null;
    await S.step(); await S.step();
    r2.route = way.map(([x, y, z]) => new S.T.Vector3(x, z, -y));
  };
  return S;
}

test('at the foot of the stairs, beside me or half behind my shoulder with the rail at my other side, he makes way within two and a half seconds', { skip }, async () => {
  const S = await house(60), { pos } = S, r2 = S.C.bh22; let tried = 0;
  for (const [x, y] of [[1.1, 8.55], [1.1, 8.7], [1.2, 8.7]]) for (const deg of [22.5, 45, 135, 157.5, 180, 202.5, 225]) for (const walk of [[0, -1], [-0.2, -0.98], [0.3, -0.954]]) {
    const a = deg * Math.PI / 180, name = `I at ${x}, ${y}, he ${deg} degrees round me, walking ${walk}`;
    await S.set([x, y], [x + Math.cos(a) * (TOUCH + 0.005), y + Math.sin(a) * (TOUCH + 0.005)], deg);
    let held = 0, longest = 0; const was = pos.clone(), from = pos.clone();
    S.walk = walk;
    await S.run(6, () => {
      held = pos.distanceTo(was) * 60 < 0.35 && gap([pos], r2.pos) < 0.5 ? held + 1 / 60 : 0; longest = Math.max(longest, held); was.copy(pos);
      return pos.distanceTo(from) < 0.7;
    });
    assert.ok(longest < 2.5, `${name}: held ${longest.toFixed(1)} s, I at ${pos.x.toFixed(2)}, ${(-pos.z).toFixed(2)}, he at ${r2.pos.x.toFixed(2)}, ${(-r2.pos.z).toFixed(2)}`); tried++;
  }
  S.close(); assert.equal(tried, 63);
});

test('on the stairs he never hops on to the tread I am walking to, up or down', { skip }, async () => {
  for (const fps of [60, 20]) {
    const S = await house(fps), { pos } = S, r2 = S.C.bh22; let hops = 0;
    for (const down of [true, false]) for (let k = 0; k < 12; k++) {
      // I come one way and he the other, from a little farther off each time, till we meet.
      const him = down ? [0.9, 8.9] : [0.9, 4.9], me = down ? [0.9, 6.9 - k * 0.09] : [0.9, 6.7 + k * 0.09], from = [him[0], him[1], down ? 0 : 2.8], to = down ? [0.9, 3.2, 3] : [0.9, 9, 0];
      await S.set(me, him, down ? Math.PI : 0, nav.path(from, to).slice(1));
      const start = r2.pos.y;
      await S.run(0.25 + k * 0.05); S.walk = [0, down ? 1 : -1];
      await S.run(1.6, () => { assert.ok(!inside(pos, r2.pos), `${fps} frames, ${down ? 'down' : 'up'}, ${k}: he is in me, I at ${(-pos.z).toFixed(2)}, ${pos.y.toFixed(2)}, he at ${(-r2.pos.z).toFixed(2)}, ${r2.pos.y.toFixed(2)}`); });
      hops += Math.abs(r2.pos.y - start) > 0.1;
    }
    S.close(); assert.ok(hops > 4, `${hops} of 24 hopped at all`);
  }
});

test('his slots, knurls, screws and treads carry the face they lie on, and his looks let them go into it', { skip }, async () => {
  const S = await house(60), { ShaderLib } = S.T, looks = S.C.bh22.looks, marked = {}, seen = [0, 0]; S.close();
  S.C.bh22.root.traverse(m => {
    const colour = m.geometry?.attributes.color, k = Object.keys(looks).find(n => looks[n] === m.material);
    if (!colour || !k) return;
    assert.equal(colour.itemSize, 4, k);
    for (let i = 0; i < colour.count; i++) {
      const mark = Math.round(colour.getW(i) * 65535), way = mark & 1023;
      if (mark === 65535) continue;
      marked[k] = (marked[k] || 0) + 1; assert.ok(way <= 961, `${k}: way ${way}`);
      // The shell's screws lie on its two sides, which look along x: the first and last rows of the square.
      if (k === 'bh_chrome' && Math.abs(m.geometry.attributes.position.getX(i)) > 0.099) { const row = Math.floor(way / 31); assert.ok(row <= 4 || row >= 26, `a screw's face looks ${way}`); seen[+(row > 4)]++; }
    }
  });
  assert.ok(seen[0] > 50 && seen[1] > 50, `${seen} corners of screws`);
  for (const [k, least] of [['bh_plastic', 4000], ['bh_chrome', 1000], ['bh_metal', 1000], ['bh_rubber', 1000]]) {
    assert.ok(marked[k] > least, `${k}: ${marked[k]} corners`);
    const sh = { uniforms: {}, vertexShader: ShaderLib.matcap.vertexShader, fragmentShader: ShaderLib.matcap.fragmentShader };
    looks[k].onBeforeCompile(sh);
    assert.ok(sh.uniforms.uTall && looks[k].userData.lampOver, `${k}: the lamps dim it too`);
    assert.ok(/vColor\.rgb = mix\([^;]*vGone/.test(sh.vertexShader) && /objectNormal = mix\([^;]*vGone/.test(sh.vertexShader), k);
    assert.equal(/uInto, uv\), vGone/.test(sh.fragmentShader), k === 'bh_chrome', k);
  }
});
test('at the telescope its eyes are hearts for as long as it looks at the stars, and round again after', { skip }, async () => {
  const S = await stage.house({ me: [10.6, 15.4, 0] }), r = S.C.bh22, seen = { looking: 0, round: 0, late: 0 };
  Object.assign(r, { route: [], hop: null }); r.pos.set(8.6, 0, -15.6); S.C.start('scope');
  const hearts = () => r.round.every(e => !e.visible) && r.eye.children.some(e => e.visible && !r.round.includes(e)) && r.eyeMat.color.r > 2 * r.eyeMat.color.g;
  await S.run(25, () => { if (r.atScope) { seen.looking += 1 / 60; if (!hearts()) seen.round += 1 / 60; } else if (seen.looking && hearts()) seen.late += 1 / 60; });
  S.close();
  assert.ok(seen.looking > 10 && seen.round < 0.05 && seen.late < 0.5 && !hearts(), JSON.stringify(seen));
});
