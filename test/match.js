// The 3D match in a real Chrome: every player on the grass, never in it or above it. Each move is swept frame by frame
// on an outfield player and on a keeper, then whole matches are played by the bots; every few frames the lowest point
// of every player (every vertex of the body and the head, skinned as drawn) is read. Standing, running, lying, sliding
// or getting up it must be within 3 mm of the grass; in a jump or a dive's flight it may be above it but never below;
// and the correction that holds the body to the grass never jumps by more than 4 cm in a sixtieth of a second outside
// a jump or a dive (no pops); landings are the body meeting the grass and are left to stop it.
// Then the controls: on the whole team J switches player when we do not have the ball (and passes when I do), Space
// does nothing, the phone's button says which; my head is on our keeper in goal and on our 22 on the whole team; and in
// goal the low broadcast camera keeps me in view, on a computer and on a phone. And bodies: nothing goes through
// anything (hands, heads, chests and the loose ball), and a diving keeper's body for the ball is the one drawn. And the
// crowd: on the GPU, every fan posed as pure/crowd.js says (a goal, a wave), the flags held clear of everybody, and a
// ball over the boards caught and thrown back by a fan. The referee and his assistant are held to
// the same: their moves (the whistle, advantage, the card, the flag) on the grass and clear of their own heads. And
// penalties: in both modes I take ours (the camera low behind me, the aim ring and the hint, K strikes it where I
// aimed) and keep theirs (the camera behind my goal, Space with a way dives that way), and on a phone the pad shows
// only the button the penalty needs. And the shootout a draw goes to: at the home end, our keeper diving there as drawn,
// the tracker, the winners and losers, and the end card.
// And a goal's replay: after the celebration, three angles with the clock stopped, the lower third, held to skip on a
// computer and a phone, a penalty's too, none in a shootout, full time after it, and in goal. And every view change
// glides (but for the straight cut under a replay's wipe): nothing dips to black, the camera never jumps, never goes
// through a goal's frame or net, never leaves the stadium. And the screens: the wipe into a goal's replay and out of it,
// the lower third, the skip, the calls (GOAL in the scorer's colour, SAVED and MISSED only in a shootout), the loading
// screen (the game's first frame, up at least 5 s, its bar never back, closed while it loads) and the TV menu.
//   LOFT_URL=http://127.0.0.1:8852 node test/match.js [parts]   parts: moves, matches, controls, bodies, officials, crowd, penalty, shootout, replay, views, screens (all by default)
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const ONLY = process.argv[2] || 'moves,matches,controls,bodies,officials,crowd,penalty,shootout,replay,views,screens';
const want = part => ONLY.split(',').includes(part);
const SINK = 0.003, FLOAT = 0.003, POP = 0.04;
// How near the camera may come to anybody as drawn (a line up his middle, 20 cm round it).
const BODY_GAP = 0.1;
// Black: the frame just drawn has no pixel brighter than BLACK (r + g + b) along three rows across it. LIT, made into a
// function in the page, gives that brightest pixel (read before the frame is shown, so no preserved buffer is needed).
const BLACK = 60;
const LIT = `() => { const gl = __m3d.arena.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, row = new Uint8Array(w * 4); let top = 0;
  for (const f of [0.3, 0.5, 0.7]) { gl.readPixels(0, Math.floor(h * f), w, 1, gl.RGBA, gl.UNSIGNED_BYTE, row); for (let i = 0; i < row.length; i += 4) top = Math.max(top, row[i] + row[i + 1] + row[i + 2]); }
  return top; }`;
// Every keyed move: [kind, dive side, dive height, the hand an official holds his flag in]; who makes which.
const MOVES = [['pass'], ['shoot'], ['cross'], ['tackle'], ['header'], ['slide'], ['throw'], ['punt'], ['fall'], ['booked'], ['protest'], ['cheer'], ['dejected'], ['fist'], ['clap'], ['hips'], ['hands'], ['wave'], ['kneel'],
  ...[0, 0.5, 1].flatMap(lift => [['dive', 1, lift], ['dive', -1, lift]]), ['whistle'], ['advantage'], ['card'], ['flag', 0, 0, 'r'], ['flag', 0, 0, 'l'], ['swap', 0, 0, 'r']];
// Moves made standing still: whoever makes one must not slide over the grass while he does.
const STANDING = ['booked', 'protest', 'cheer', 'dejected', 'fist', 'clap', 'hips', 'hands', 'wave', 'kneel', 'card', 'flag'];
// The seeds each footballer's stride is drawn from for the checks on feet (where a stride is as a move starts decides
// whether a foot is down mid-step): before the feet were held, 2 of these failed the start check and 4 the slide check.
const STRIDE_SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const KIND = { keeper: ['dive', 'throw', 'punt'], outfield: ['cross', 'tackle', 'header', 'slide', 'booked', 'protest'], official: ['whistle', 'advantage', 'card', 'flag', 'swap'] };
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };
// A match opened with &still is the same every run: its draws seeded from the start and the game paused the moment it
// mounts, so no frame runs at the screen's own pace before the test steps it.
const STILL = () => {
  if (!new URLSearchParams(location.search).has('still')) return;
  let s = 11; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let held = null;
  Object.defineProperty(window, '__m3d', { configurable: true, get: () => held, set: v => { held = v; v?.pause?.(); } });
};

(async () => {
  const browser = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  await page.addInitScript(STILL);
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await page.goto(`${BASE}/dev/match3d.html?g=match-team`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
  await page.evaluate(() => __m3d.pause());

  if (want('moves')) {
    // Every move from its start to its end and a little after, a sixtieth of a second at a time, for each kind of player.
    const r = await page.evaluate(async ([MOVES, KIND]) => {
      const { airborne } = await import('/src/games/footballers.js');
      const M = __m3d, fs = [...M.players(), ...M.officials()], out = [];
      const { ACTS } = await import('/src/games/pure/football.js'), moves = MOVES.map(([kind, ...rest]) => [kind, ACTS[kind].dur, ...rest]);
      for (const who of [3, 0, 8, 5, 10, 11]) {
        const f = fs[who], keeperP = who === 0 || who === 5, officialP = who >= 10;
        for (const [kind, dur, side, lift, hand] of moves) {
          const keeperMove = KIND.keeper.includes(kind), outfieldMove = KIND.outfield.includes(kind), officialMove = KIND.official.includes(kind);
          if (officialP !== officialMove || (keeperP && outfieldMove) || (!keeperP && keeperMove)) continue;
          const p = { x: 0, y: 0, vx: 0, vy: 0, face: 0, team: who < 5 ? 0 : 1, role: keeperP ? 'keeper' : 'fwd', act: null, hand: hand || 'r' };
          for (let i = 0; i < 20; i++) f.update(p, 1 / 60);
          p.act = { kind, t: 0, dur, side: side || 1, lift: lift || 0, card: 'yellow', hand: hand || 'r', to: hand === 'r' ? 'l' : 'r' };
          let worstSink = 0, worstFloat = 0, pop = 0, prev = f.lift, maxAir = 0, lyingHips = 0, wasAir = false;
          for (let t = 0; t <= dur + 0.5; t += 1 / 60) {
            if (p.act) p.act.t = t;
            if (t > dur) p.act = null;
            f.update(p, 1 / 60);
            const low = f.lowest(true);
            worstSink = Math.min(worstSink, low);
            if (!airborne(p.act) && f.grounded > 0.999) worstFloat = Math.max(worstFloat, low); else maxAir = Math.max(maxAir, low);
            // The first frame after a flight is the landing: the body meeting the grass, left out of the pops.
            if (!airborne(p.act) && !wasAir) pop = Math.max(pop, Math.abs(f.lift - prev)); prev = f.lift; wasAir = airborne(p.act);
            // Landed from a dive, the keeper lies on the grass: hips low, not propped up on an arm.
            if (kind === 'dive' && t > 0.66 && t < 0.95) lyingHips = Math.max(lyingHips, f.hipHeight());
          }
          out.push({ who, kind: kind + (kind === 'dive' ? ` lift ${lift}` + (side > 0 ? ' left' : ' right') : '') + (kind === 'flag' ? ` ${hand}` : ''), sink: worstSink, float: worstFloat, pop, maxAir, lyingHips });
        }
        // Running, from standing to a sprint and back.
        const p = { x: 0, y: 0, vx: 0, vy: 0, face: 0, team: who < 5 ? 0 : 1, role: keeperP ? 'keeper' : 'fwd', act: null };
        // A run has its flight between strides, as my own run in the house does: the feet must still come down to the
        // grass in every stride (the lowest of each 0.45 s at most 3 mm up), and never go into it.
        let worstSink = 0, worstFloat = 0, pop = 0, prev = f.lift, win = Infinity, winT = 0, maxAir = 0;
        for (let t = 0; t < 4; t += 1 / 60) {
          p.vx = 7 * Math.sin((t / 4) * Math.PI); f.update(p, 1 / 60);
          const low = f.lowest(true); worstSink = Math.min(worstSink, low); maxAir = Math.max(maxAir, low);
          win = Math.min(win, low); winT += 1 / 60;
          if (winT >= 0.45) { worstFloat = Math.max(worstFloat, win); win = Infinity; winT = 0; }
          pop = Math.max(pop, Math.abs(f.lift - prev)); prev = f.lift;
        }
        out.push({ who, kind: 'run (lowest in each stride)', sink: worstSink, float: worstFloat, pop, maxAir });
      }
      return out;
    }, [MOVES, KIND]);
    // The card held up shows its face to the card camera, side on, and still to the player in front of him.
    const face = await page.evaluate(async () => {
      const THREE = await import('three');
      const f = __m3d.officials()[0], card = f.root.getObjectByName('card'), n = new THREE.Vector3();
      const p = { x: 0, y: 0, vx: 0, vy: 0, face: 0, team: 0, role: 'official', job: 'ref', act: null };
      for (let i = 0; i < 30; i++) f.update(p, 1 / 60);
      p.act = { kind: 'card', t: 0, dur: 1.8, card: 'yellow' };
      for (let t = 0; t <= 0.9; t += 1 / 60) { p.act.t = t; f.update(p, 1 / 60); }
      f.root.rotation.y = Math.PI / 2; f.root.updateMatrixWorld(true);
      n.set(1, 0, 0).transformDirection(card.matrixWorld);
      return { side: Math.abs(n.z), front: Math.abs(n.x) };
    });
    check('the referee\'s card faces the card camera (side on) and the player', face.side >= 0.7 && face.front >= 0.3, JSON.stringify(face));
    // A start from standing, speeding up as the match does to a walk, a jog and a sprint, and a scorer's own cheer as he
    // sets off: a foot down on the grass a sixth of a second or more stays put (under 0.3 m/s over it). Where his stride
    // is as he sets off (drawn at random when he is dressed) decides which foot is down and how far into its step, so he
    // is dressed again from each of STRIDE_SEEDS.
    const starts = await page.evaluate(async SEEDS => {
      const THREE = await import('three'), M = __m3d, rand = Math.random, v = new THREE.Vector3(), out = {};
      let most = { v: -1 };
      for (const seed of SEEDS) {
        let r = seed; Math.random = () => ((r = (r * 16807) % 2147483647) / 2147483647);
        M.arena.rehead(3, true);
        const f = M.players()[3];
        for (const [name, top, cheer] of [['walk', 1.6], ['jog', 3.4], ['sprint', 5.6], ['cheer then off', 4, true]]) {
          const p = { x: 0, y: 0, vx: 0, vy: 0, face: 0, team: 0, role: 'fwd', act: null }, down = {};
          const at = () => { f.root.position.set(p.x, 0, 0); f.root.rotation.y = Math.PI / 2; };
          for (let k = 0; k < 90; k++) { at(); f.update(p, 1 / 60, { celebrate: cheer && k > 30 }); }
          let worst = 0;
          for (let k = 0; k < 150; k++) {
            p.vx = Math.min(top, p.vx + 13 / 60); p.x += p.vx / 60; at(); f.update(p, 1 / 60); f.root.updateMatrixWorld(true);
            for (const s of ['l', 'r']) {
              const w = f.bones[`ball_${s}`].getWorldPosition(v).clone(), d = down[s];
              if (w.y < 0.018) { if (d) { d.n++; d.to = w; } else down[s] = { from: w, to: w, n: 1 }; continue; }
              if (d && d.n >= 10) worst = Math.max(worst, Math.abs(d.to.x - d.from.x) / ((d.n - 1) / 60));
              down[s] = null;
            }
          }
          out[name] = Math.max(out[name] ?? 0, +worst.toFixed(2));
          if (worst > most.v) most = { v: worst, seed };
        }
      }
      Math.random = rand;
      return { ...out, seeds: SEEDS.length, worstSeed: most.seed };
    }, STRIDE_SEEDS);
    check('a start from standing (to a walk, a jog, a sprint) and a scorer setting off from his own cheer: a planted foot stays put', ['walk', 'jog', 'sprint', 'cheer then off'].every(n => starts[n] < 0.3), JSON.stringify(starts));
    // A header from a stand, a jog and a run, gone up for at every place in his stride: he leaves the grass with the
    // jump, never held down to it as his feet come up (each sixtieth of a second of its first 0.2 s, the body not pulled
    // below where it stands).
    const jump = await page.evaluate(async () => {
      const M = __m3d, { ACTS } = await import('/src/games/pure/football.js');
      let worst = { low: 0 };
      for (const who of [3, 8]) {
        const f = M.players()[who];
        for (const pace of [0, 1.5, 3, 5]) for (let n = 0; n < 15; n++) {
          const p = { x: 0, y: 0, vx: 0, vy: 0, face: 0, team: who < 5 ? 0 : 1, role: 'fwd', act: null };
          const at = () => { p.x += p.vx / 60; f.root.position.set(p.x, 0, 0); f.root.rotation.y = Math.PI / 2; };
          for (let i = 0; i < 60; i++) { at(); f.update(p, 1 / 60); }
          p.vx = pace;
          for (let i = 0; i < 120 + n * 4; i++) { at(); f.update(p, 1 / 60); }
          p.act = { kind: 'header', t: 0, dur: ACTS.header.dur, at: ACTS.header.at };
          for (let k = 1; k <= 12; k++) {
            p.act.t = k / 60; at(); f.update(p, 1 / 60);
            if (f.lift < worst.low) worst = { low: f.lift, who, pace, n, t: +(k / 60).toFixed(3) };
          }
          p.act = null; p.vx = 0;
          for (let i = 0; i < 60; i++) { at(); f.update(p, 1 / 60); }
        }
      }
      return worst;
    });
    check('a header from a stand, a jog and a run leaves the grass with his jump, never held down to it as his feet come up', jump.low > -0.001,
      jump.who == null ? 'never pulled down' : `pulled down ${(-jump.low * 100).toFixed(1)} cm (player ${jump.who} at ${jump.pace} m/s, t ${jump.t})`);
    for (const x of r) check(`player ${x.who} ${x.kind}: on the grass`, x.sink >= -SINK && x.float <= FLOAT && x.pop <= POP && (!x.lyingHips || x.lyingHips < 0.32), `lowest ${(x.sink * 1000).toFixed(1)} mm, highest while grounded ${(x.float * 1000).toFixed(1)} mm, correction moved at most ${(x.pop * 100).toFixed(1)} cm in a frame${x.maxAir ? `, up to ${(x.maxAir * 100).toFixed(0)} cm in the air` : ''}${x.lyingHips ? `, hips ${(x.lyingHips * 100).toFixed(0)} cm up lying down` : ''}`);
  }

  if (want('matches')) {
    // Whole matches between the bots, every fourth frame read for all ten players.
    const r = await page.evaluate(async () => {
      const { airborne } = await import('/src/games/footballers.js');
      const M = __m3d, fs = [...M.players(), ...M.officials()];
      let seed = 77; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const res = { frames: 0, reads: 0, sink: 0, float: 0, pop: 0, popAt: '', worst: '', moves: {} };
      for (let game = 0; game < 2; game++) {
        M.restart(); M.auto = true; M.left = 9999;
        const prev = fs.map(f => f.lift), wasAir = fs.map(() => false);
        for (let i = 0; i < 180 * 30; i++) {
          M.frame(1 / 30); res.frames++;
          const ps = [...M.m.squad, ...M.m.officials];
          fs.forEach((f, j) => { const d = Math.abs(f.lift - prev[j]), air = airborne(ps[j].act); if (d > res.pop && M.m.phase === 'play' && !air && !wasAir[j]) { res.pop = d; res.popAt = `player ${j} ${ps[j].act ? `${ps[j].act.kind} t=${ps[j].act.t.toFixed(3)}` : 'no move'} at ${Math.hypot(ps[j].vx, ps[j].vy).toFixed(1)} m/s`; } prev[j] = f.lift; wasAir[j] = air; });
          if (i % 4) continue;
          fs.forEach((f, j) => {
            const p = ps[j], low = f.lowest(true), kind = p.act?.kind || 'none';
            res.reads++; res.moves[kind] = (res.moves[kind] || 0) + 1;
            if (low < res.sink) { res.sink = low; res.worst = `sink ${kind} t=${p.act?.t?.toFixed(2)}`; }
            if (!airborne(p.act) && f.grounded > 0.999 && low > res.float) { res.float = low; res.worst = `float ${kind}`; }
          });
        }
      }
      return res;
    });
    check(`two whole matches (${r.frames} frames, ${r.reads} reads; moves seen ${JSON.stringify(r.moves)})`, r.sink >= -SINK && r.float <= FLOAT, `lowest ${(r.sink * 1000).toFixed(1)} mm, highest while grounded ${(r.float * 1000).toFixed(1)} mm ${r.worst}`);
    check('no pops in play (the correction at most 8 cm in a thirtieth of a second)', r.pop <= POP * 2, `biggest step ${(r.pop * 100).toFixed(1)} cm, ${r.popAt}`);
    // Three matches opened and closed in one page leave none of their renderers: anything drawn that is kept across
    // matches (a material, a picture) would keep each renderer through the dispose listener it adds.
    const gone = await browser.newPage({ viewport: { width: 960, height: 540 } });
    gone.on('pageerror', e => errs.push(e.message));
    await gone.goto(`${BASE}/dev/match3d.html?g=match-team`, { waitUntil: 'load' });
    await gone.evaluate(async () => {
      const { openGame } = await import('/src/games/index.js');
      const ready = () => new Promise(r => { const t = () => (window.__m3d?.ready ? r() : setTimeout(t, 100)); t(); });
      window.__gone = [];
      for (let k = 0; k < 3; k++) {
        const h = k ? openGame('match-team', {}) : window.__open;
        delete window.__open;
        await ready();
        const M = __m3d; M.pause(); for (let i = 0; i < 30; i++) M.frame(1 / 30);
        __gone.push(new WeakRef(M.arena.renderer));
        h.close();
      }
    });
    const cdp = await gone.context().newCDPSession(gone);
    for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await gone.waitForTimeout(200); }
    const left = await gone.evaluate(() => __gone.map(r => !!r.deref()));
    check('three matches opened and closed in one page leave none of their renderers reachable', left.every(a => !a), `still reachable: ${JSON.stringify(left)}`);
    await gone.close();
  }
  if (want('bodies')) {
    // Nothing passes through anything: each body's hands and forearms stay out of its own head and chest; no two players'
    // heads or chests go into each other; a loose ball never sits inside a head or a chest. Each part is measured from its
    // own vertices as drawn (the head and hands as spheres round their middles, the chest as a capsule up the spine),
    // through every move and two whole matches.
    await page.goto(`${BASE}/dev/match3d.html?g=match-team`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
    const r = await page.evaluate(async ([MOVES, KIND, STANDING, SEEDS]) => {
      const THREE = await import('three'), M = __m3d; M.pause();
      const fs = [...M.players(), ...M.officials()], v = new THREE.Vector3();
      const BONE = { head: 'Head', hand_l: 'hand_l', hand_r: 'hand_r', arm_l: 'lowerarm_l', arm_r: 'lowerarm_r', upper_l: 'upperarm_l', upper_r: 'upperarm_r' };
      // Where a part sits on its bone, from the vertices that hang mostly on it, worked out once in the idle pose.
      const parts = fs.map(f => {
        const out = {}, meshes = [f.mesh, ...f.heads];
        f.root.updateMatrixWorld(true);
        for (const [name, bn] of Object.entries(BONE)) {
          const bone = f.bones[bn], inv = bone.matrixWorld.clone().invert(), pts = [];
          for (const mesh of meshes) {
            const g = mesh.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
            mesh.skeleton.update();
            for (let i = 0; i < pos.count; i += 2) {
              let best = -1, bw = 0;
              for (let c = 0; c < 4; c++) { const w = sw.getComponent(i, c); if (w > bw) { bw = w; best = si.getComponent(i, c); } }
              if (mesh.skeleton.bones[best] !== bone) continue;
              v.fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, v); v.applyMatrix4(mesh.matrixWorld); pts.push(v.clone());
            }
          }
          const c = pts.reduce((a, q) => a.add(q), new THREE.Vector3()).divideScalar(Math.max(1, pts.length));
          const dists = pts.map(q => q.distanceTo(c)).sort((a, b) => a - b);
          // The part's sphere: inside most of its surface (a TV head is a box, so not its corners).
          out[name] = { at: c.clone().applyMatrix4(inv), r: dists[Math.floor(dists.length * 0.25)] || 0.05 };
        }
        return out;
      });
      const where = (f, part, P) => P[part].at.clone().applyMatrix4(f.bones[BONE[part]].matrixWorld);
      const segDist = (q, a, b) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, q.clone().sub(a).dot(ab) / (ab.lengthSq() || 1))); return q.distanceTo(a.clone().addScaledVector(ab, t)); };
      const chest = f => [f.bones.pelvis.getWorldPosition(new THREE.Vector3()), f.bones.spine_03.getWorldPosition(new THREE.Vector3())];
      const CHEST = 0.1, f2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z).toFixed(2);
      const worst = { self: { d: 9 }, pair: { d: 9 }, ball: { d: 9 } }, each = {};
      // Each kind of overlap's worst, by what it was (moves and player numbers left out), to list what still goes in.
      const note = (k, d, what) => {
        if (d < worst[k].d) worst[k] = { d: +d.toFixed(3), what };
        const kind = `${k}: ${what.replace(/ t=[\d.]+/, '').replace(/, [\d.]+ m apart.*\)/, ')').replace(/\d+/g, '#')}`;
        if (d < -0.01 && (!(kind in each) || d < each[kind])) each[kind] = +d.toFixed(3);
      };
      const self = (f, i, tag) => {
        f.root.updateMatrixWorld(true);
        const P = parts[i], head = where(f, 'head', P), [c0, c1] = chest(f);
        for (const h of ['hand_l', 'hand_r', 'arm_l', 'arm_r', 'upper_l', 'upper_r']) {
          const at = where(f, h, P);
          note('self', at.distanceTo(head) - P.head.r - P[h].r, `${tag} ${h} into the head`);
          if (h.startsWith('hand')) note('self', segDist(at, c0, c1) - CHEST - P[h].r, `${tag} ${h} into the chest`);
        }
        // What an official holds: the flag's pole and the card (as a line down its middle, half its width round it).
        const card = f.root.getObjectByName('card'), cloth = f.root.getObjectByName('cloth');
        const held = card?.visible ? [card, 0.055, 0.04] : cloth ? [cloth.parent.children[0], 0.28, 0.0065] : null;
        if (held) {
          const [o, half, r] = held, axis = o === card ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
          const a = axis.clone().multiplyScalar(-half).applyMatrix4(o.matrixWorld), b = axis.clone().multiplyScalar(half).applyMatrix4(o.matrixWorld);
          note('self', segDist(head, a, b) - P.head.r - r, `${tag} ${o === card ? 'card' : 'flag'} into the head`);
          note('self', Math.min(segDist(c0, a, b), segDist(c1, a, b), segDist(c0.clone().lerp(c1, 0.5), a, b)) - CHEST - r, `${tag} ${o === card ? 'card' : 'flag'} into the chest`);
        }
      };
      // Every move, frame by frame, on an outfield player and a keeper.
      const { ACTS } = await import('/src/games/pure/football.js'), moves = MOVES.map(([kind, ...rest]) => [kind, ACTS[kind].dur, ...rest]);
      for (const who of [3, 0, 10, 11]) {
        const f = fs[who], keeperP = who === 0, officialP = who >= 10;
        for (const [kind, dur, side, lift, hand] of moves) {
          const keeperMove = KIND.keeper.includes(kind), outfieldMove = KIND.outfield.includes(kind), officialMove = KIND.official.includes(kind);
          if (officialP !== officialMove || (keeperP && outfieldMove) || (!keeperP && keeperMove)) continue;
          const p = { x: 0, y: 0, vx: 0, vy: 0, face: 0, team: 0, role: keeperP ? 'keeper' : 'fwd', act: null, hand: hand || 'r' };
          for (let i = 0; i < 20; i++) f.update(p, 1 / 60);
          p.act = { kind, t: 0, dur, side: side || 1, lift: lift || 0, card: 'yellow', hand: hand || 'r', to: hand === 'r' ? 'l' : 'r' };
          for (let t = 0; t <= dur + 0.3; t += 1 / 60) {
            if (p.act) p.act.t = t; if (t > dur) p.act = null; f.update(p, 1 / 60);
            self(f, who, `${officialP ? 'official' : keeperP ? 'keeper' : 'player'} ${kind}${kind === 'dive' ? ` lift ${lift}` + (side > 0 ? ' left' : ' right') : ''}${hand ? ` ${hand}` : ''} t=${t.toFixed(2)}`);
          }
        }
        const p = { x: 0, y: 0, vx: 0, vy: 0, face: 0, team: 0, role: keeperP ? 'keeper' : 'fwd', act: null };
        for (let t = 0; t < 3; t += 1 / 60) { p.vx = 1.5 * Math.sin(t * 2); f.update(p, 1 / 60); self(f, who, `${officialP ? 'official' : keeperP ? 'keeper' : 'player'} standing t=${t.toFixed(2)}`); }
      }
      // The sim's diving body (what the ball meets and what saves) against the drawn dive, frame by frame, for each
      // keeper, height and side: the drawn head and chest inside it all through (within 2 cm: one table serves both
      // keepers' heads and both sides, which differ by up to 8 cm); until he gets up (0.95 s), each drawn glove touching
      // its arm and its hands within 12 cm of the drawn ones (getting up, they push off the grass).
      const { diveBody, keeperFaces, DIVE_LIFTS } = await import('/src/games/pure/football.js');
      const dive = { body: { d: -9 }, hands: { d: -9 }, reach: { d: -9 } };
      const worse = (k, d, what) => { if (d > dive[k].d) dive[k] = { d: +d.toFixed(3), what }; };
      // Our keeper also in the far goal, as in the shootout: facing out of it, every dive mirrored.
      for (const [who, guard] of [[0], [5], [0, 20]]) {
        const f = fs[who], team = who < 5 ? 0 : 1, P = parts[who];
        for (const lift of DIVE_LIFTS) for (const side of [1, -1]) {
          const p = { x: 0, y: 0, vx: 0, vy: 0, face: 0, team, guard, role: 'keeper', act: null };
          p.face = keeperFaces(p) > 0 ? 0 : Math.PI;
          f.root.position.set(0, 0, 0); f.root.rotation.y = p.face + Math.PI / 2;
          for (let i = 0; i < 30; i++) f.update(p, 1 / 60);
          p.act = { kind: 'dive', t: 0, dur: 1.5, side, lift };
          const lead = (side > 0) === (keeperFaces(p) > 0) ? ['hand_l', 'hand_r'] : ['hand_r', 'hand_l'];
          for (let i = 0; i <= 90; i++) {
            p.act.t = i / 60; f.update(p, 1 / 60); f.root.updateMatrixWorld(true);
            const pieces = diveBody(p).map(([a, b, r]) => [new THREE.Vector3(a.x, a.z, -a.y), new THREE.Vector3(b.x, b.z, -b.y), r]);
            const out = (q, r, list = pieces) => Math.min(...list.map(([a, b, R]) => segDist(q, a, b) + r - R));
            const tag = `keeper ${who}${guard ? ' in the far goal' : ''} lift ${lift} ${side > 0 ? '+' : '-'} t=${p.act.t.toFixed(2)}`, [c0, c1] = chest(f);
            worse('body', out(where(f, 'head', P), P.head.r), `${tag} head`);
            for (const u of [0, 0.5, 1]) worse('body', out(c0.clone().lerp(c1, u), CHEST), `${tag} chest`);
            if (p.act.t <= 0.95) lead.forEach((h, j) => {
              const at = where(f, h, P), arm = pieces[2 + j];
              worse('hands', out(at, P[h].r, [arm]), `${tag} ${h}`);
              worse('reach', arm[1].distanceTo(at), `${tag} ${h}`);
            });
          }
        }
      }
      // One look at everything on the pitch now: each body against itself, every two near each other, the loose ball;
      // and in the scenes made here, the feet of anyone making a move made standing (a reaction, a celebration, the
      // card, the flag) followed: a foot down a sixth of a second or more must not go over the grass faster than 1 m/s
      // (a body carried along on still feet slides). Running and walking themselves are not judged here (a start from
      // standing is, in the moves part); a kick made running still slips (see the round's notes).
      let reads = 0;
      const feet = { worst: 0, what: '' }, down = new Map();
      const look = (scene, every, footing = true, bodies = fs) => {
        const ps = [...M.m.squad, ...M.m.officials], b = M.m.ball;
        if (footing) bodies.forEach((f, j) => {
          if (!STANDING.includes(ps[j].act?.kind)) { down.delete(`${j}l`); down.delete(`${j}r`); return; }
          f.root.updateMatrixWorld(true);
          for (const k of ['l', 'r']) {
            const at = f.bones[`ball_${k}`].getWorldPosition(new THREE.Vector3()), key = `${j}${k}`, a = ps[j].act;
            const was = down.get(key), sliding = a && ['slide', 'dive', 'fall'].includes(a.kind);
            // Put in place (a kickoff, a restart in a test) is no step: followed afresh.
            if (was && Math.hypot(at.x - was.to.x, at.z - was.to.z) > 0.4) { down.delete(key); continue; }
            if (at.y < 0.018 && !sliding) { if (was) { was.n++; was.to = at; was.t1 = M.m.clock; } else down.set(key, { from: at, to: at, n: 1, t0: M.m.clock, t1: M.m.clock }); continue; }
            down.delete(key);
            if (was && was.n >= 5 && was.t1 > was.t0) {
              const v = Math.hypot(was.to.x - was.from.x, was.to.z - was.from.z) / (was.t1 - was.t0);
              if (v > feet.worst) { feet.worst = +v.toFixed(2); feet.what = `${scene}: ${j} ${ps[j].role} foot ${k} down ${was.n} frames (${ps[j].act?.kind || 'no move'}) at ${Math.hypot(ps[j].vx, ps[j].vy).toFixed(1)} m/s`; }
            }
          }
        });
        if (!every) return;
        reads++;
        const heads = fs.map((f, j) => where(f, 'head', parts[j])), chests = fs.map(chest);
        fs.forEach((f, j) => { const a = ps[j].act; self(f, j, `${scene} ${ps[j].role} ${a ? `${a.kind}${a.kind === 'dive' ? ` lift ${a.lift}` + (a.side > 0 ? ' +' : ' -') + ` team ${ps[j].team}` : ''} t=${a.t.toFixed(2)}` : 'running'} at ${Math.hypot(ps[j].vx, ps[j].vy).toFixed(1)} m/s`); });
        for (let a = 0; a < fs.length; a++) for (let c = a + 1; c < fs.length; c++) {
          if (Math.hypot(ps[a].x - ps[c].x, ps[a].y - ps[c].y) > 2.5) continue;
          const ra = parts[a].head.r, rc = parts[c].head.r, tag = `(${scene} ${M.m.phase}, ${ps[a].act?.kind || "-"} / ${ps[c].act?.kind || "-"}, ${Math.hypot(ps[a].x - ps[c].x, ps[a].y - ps[c].y).toFixed(2)} m apart on the pitch, roots ${f2(fs[a].root.position, fs[c].root.position)})`;
          note('pair', heads[a].distanceTo(heads[c]) - ra - rc, `heads of ${a} and ${c} ${tag}`);
          note('pair', segDist(heads[a], ...chests[c]) - ra - CHEST, `head of ${a} into ${c}'s chest ${tag}`);
          note('pair', segDist(heads[c], ...chests[a]) - rc - CHEST, `head of ${c} into ${a}'s chest ${tag}`);
          const [a0, a1] = chests[a], [c0, c1] = chests[c];
          note('pair', Math.min(segDist(a0, c0, c1), segDist(a1, c0, c1), segDist(c0, a0, a1), segDist(c1, a0, a1)) - 2 * CHEST, `chests of ${a} and ${c} ${tag}`);
        }
        if (!M.m.hands) {
          const bp = new THREE.Vector3(b.x, b.z, -b.y);
          fs.forEach((f, j) => {
            if (M.m.owner === ps[j] || j >= 10) return;
            note('ball', bp.distanceTo(heads[j]) - parts[j].head.r - 0.11, `ball into ${j}'s head (${ps[j].act?.kind || '-'})`);
            note('ball', segDist(bp, ...chests[j]) - CHEST - 0.11, `ball into ${j}'s chest (${ps[j].act?.kind || '-'})`);
          });
        }
      };
      let seed = 99; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      // Two whole matches, every fourth frame (and every frame for the feet), stops and set pieces as well as play.
      for (let game = 0; game < 2; game++) {
        M.restart(); M.auto = true; M.left = 9999; down.clear();
        for (let i = 0; i < 180 * 30; i++) { M.frame(1 / 30); if (i % 4 === 0) look('match', true, false); }
      }
      // A yellow and a red, frame by frame: the referee's walk and the card, everyone turning to it, the booked player's
      // teammates having their word, the red running off.
      const card = (scene, read) => {
        M.restart(); M.auto = true; M.left = 9999; down.clear();
        const m = M.m, ps = m.squad, place = (p, x, y, face = 0) => Object.assign(p, { x, y, face, vx: 0, vy: 0, act: null, tx: x, ty: y, think: 0.4 });
        place(ps[3], 4, 3); place(ps[8], scene === 'red' ? 2.6 : 2.9, 3); place(ps[4], 6, 1); place(ps[9], 6.5, 5.5); place(ps[6], 3, 6);
        Object.assign(m, { owner: ps[3], last: ps[3], pass: null, shot: null });
        Object.assign(m.ball, { x: 4.5, y: 3.05, z: 0.11, vx: 0, vy: 0, vz: 0 });
        if (scene === 'red') { ps[8].vx = 6; ps[8].act = { kind: 'slide', t: 0.05, dur: 1.25, at: 0.25 }; }
        else { Object.assign(ps[8], { vx: 3.2, tx: 9, want: 6.4 }); ps[8].act = { kind: 'tackle', t: 0.195, dur: 0.48, at: 0.2 }; }
        for (let i = 0; i < 12 * 30 && !(i > 30 && M.m.phase === 'play'); i++) { M.frame(1 / 30); read(); }
      };
      for (const scene of ['yellow', 'red']) card(scene, () => look(scene, true));
      // A penalty in a match, and a whole shootout, played by the bots: the watchers, the reactions, the walk back.
      for (const scene of ['penalty', 'shootout']) {
        M.restart(); M.auto = true; M.left = 9999; down.clear();
        if (scene === 'penalty') Object.assign(M.m, { phase: 'stop', wait: 0.05, next: { kind: 'penalty', team: 0, x: 14, y: 0 }, owner: null, pass: null, shot: null });
        else { M.m.score = [1, 1]; M.left = 0.01; }
        for (let i = 0; i < (scene === 'penalty' ? 14 : 150) * 30 && M.m.phase !== 'over' && !(scene === 'penalty' && i > 60 && M.m.phase === 'play' && !M.m.pen); i++) { M.frame(1 / 30); look(scene, i % 2 === 0); }
      }
      // The cards again, the feet only (nothing drawn), with every player dressed again from each of STRIDE_SEEDS: where
      // each one's stride is as his move starts decides whether a foot is down mid-step.
      const draw = M.arena.renderer.render;
      M.arena.renderer.render = () => {};
      for (const s of SEEDS) {
        let r = s; Math.random = () => ((r = (r * 16807) % 2147483647) / 2147483647);
        M.m.squad.forEach((p, i) => M.arena.rehead(i, p.team === 0 && p.num === 22));
        const bodies = [...M.players(), ...M.officials()];
        for (const scene of ['yellow', 'red']) card(scene, () => look(`${scene} (stride seed ${s})`, false, true, bodies));
      }
      M.arena.renderer.render = draw;
      return { dive, worst, feet, each: Object.entries(each).sort((a, b) => a[1] - b[1]).slice(0, 14), reads, radii: Object.fromEntries(Object.entries(parts[0]).map(([k, x]) => [k, +x.r.toFixed(3)])) };
    }, [MOVES, KIND, STANDING, STRIDE_SEEDS]);
    const TOL = 0.01;
    check(`no hand or forearm inside its own head or chest, in any move or match (part sizes ${JSON.stringify(r.radii)})`, r.worst.self.d >= -TOL, JSON.stringify(r.worst.self));
    check(`no player's head or chest inside another's (${r.reads} readings)`, r.worst.pair.d >= -TOL, JSON.stringify(r.worst.pair));
    check('a loose ball never inside a head or a chest', r.worst.ball.d >= -TOL, JSON.stringify(r.worst.ball));
    check('no foot slides: a foot down on the grass stays put (under 1 m/s over a stance) for anyone making a move made standing, through the cards, the red running off, a penalty and a shootout', r.feet.worst < 1, JSON.stringify(r.feet));
    check("a diving keeper's drawn head and chest inside the body the ball meets", r.dive.body.d <= 0.02, JSON.stringify(r.dive.body));
    check('its drawn gloves touching its arms, and its hands within 12 cm of the drawn ones, until he gets up', r.dive.hands.d <= 2 * 0.037 && r.dive.reach.d <= 0.12, `${JSON.stringify(r.dive.hands)} ${JSON.stringify(r.dive.reach)}`);
    if (r.each.length) console.log('still going in: ' + r.each.map(([k, d]) => `${k} ${(d * 100).toFixed(0)} cm`).join(' | '));
  }
  if (want('officials')) {
    // Two officials: the referee on the far touchline, the assistant on the near one. Ours offside: the call drawn on
    // the grass while play is stopped for it, and gone before the free kick is set.
    await page.goto(`${BASE}/dev/match3d.html?g=match-team`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
    const r = await page.evaluate(() => {
      const M = __m3d; M.pause();
      const m = M.m, ps = m.squad, R = 0.11, place = (p, x, y, face = 0) => Object.assign(p, { x, y, face, vx: 0, vy: 0, act: null, tx: x, ty: y, think: 0.4 });
      place(ps[0], -16, 0); place(ps[1], -6, -5); place(ps[2], -6, 5); place(ps[3], 4, 2.5, Math.atan2(6, 8.5)); place(ps[4], 12.5, 8.5);
      place(ps[5], 19.6, 0, Math.PI); place(ps[6], 10.5, -1.5, Math.PI); place(ps[7], 10.5, 1.5, Math.PI); place(ps[8], 2, -5, Math.PI); place(ps[9], 0.5, 4, Math.PI);
      Object.assign(m, { owner: ps[3], last: ps[3], pass: null, shot: null, watch: null });
      Object.assign(m.ball, { x: 4.5, y: 2.85, z: R, vx: 0, vy: 0, vz: 0 });
      ps[3].act = { kind: 'pass', t: 0, dur: 0.42, at: 0.17, ax: 0, ay: 0 };
      const calls = []; M.scene.traverse(o => { if (o.name === 'offside call') calls.push(o); });
      const seen = { stop: 0, other: 0, called: false, phases: new Set() };
      for (let i = 0; i < 9 * 30; i++) {
        M.frame(1 / 30);
        if (M.m.call) seen.called = true;
        const shown = calls.some(o => o.visible && o.material.opacity > 0.01);
        if (shown) { seen[M.m.phase === 'stop' ? 'stop' : 'other']++; seen.phases.add(M.m.phase); }
      }
      const [ref, line] = M.m.officials;
      return { ...seen, phases: [...seen.phases], drawn: M.officials().length, calls: calls.length, ref: ref.y, line: line.y };
    });
    check('two officials drawn: the referee on the far touchline, the assistant on the near one', r.drawn === 2 && r.ref > 12 && r.line < -12, JSON.stringify({ drawn: r.drawn, ref: r.ref, line: r.line }));
    check('the offside call drawn while play is stopped for it, and gone before the free kick', r.called && r.stop > 20 && r.other === 0, JSON.stringify(r));
    // The cards: the call in the card's own colour (a second yellow's in both), and each booked player's card with his
    // number on the score bug, a second yellow turning his card red. And a red card leaving the bots two: the match is
    // over, with no call for it.
    const cards = [];
    for (const scene of ['yellow', 'second', 'red', 'abandon']) {
      await page.goto(`${BASE}/dev/match3d.html?g=match-team`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
      cards.push(await page.evaluate(scene => {
        const M = __m3d; M.pause();
        const m = M.m, ps = m.squad, place = (p, x, y, face = 0) => Object.assign(p, { x, y, face, vx: 0, vy: 0, act: null, tx: x, ty: y, think: 0.4 });
        // Our 4 already booked, and in the second their 9 too.
        m.booked[ps[1].id] = true; m.cards.push({ id: ps[1].id, team: 0, num: 4, card: 'yellow', second: false });
        if (scene === 'second') { m.booked[ps[8].id] = true; m.cards.push({ id: ps[8].id, team: 1, num: 9, card: 'yellow', second: false }); }
        const red = scene === 'red' || scene === 'abandon';
        // Two of theirs already sent off.
        if (scene === 'abandon') m.players = m.players.filter(q => q.team === 0 || [ps[5], ps[8], ps[9]].includes(q));
        place(ps[3], 4, 3); place(ps[8], red ? 2.6 : 2.9, 3);
        Object.assign(m, { owner: ps[3], last: ps[3], pass: null, shot: null });
        Object.assign(m.ball, { x: 4.5, y: 3.05, z: 0.11, vx: 0, vy: 0, vz: 0 });
        if (red) { ps[8].vx = 6; ps[8].act = { kind: 'slide', t: 0.05, dur: 1.25, at: 0.25 }; } else { ps[8].vx = 3.2; ps[8].act = { kind: 'tackle', t: 0.195, dur: 0.48, at: 0.2 }; }
        let flash = null;
        const said = new Set();
        for (let i = 0; i < (scene === 'abandon' ? 900 : 20) && !document.querySelector('.m3-end'); i++) {
          M.frame(1 / 30);
          const f = document.querySelector('.m3-flash.on'), part = f?.querySelector('.yellow');
          if (f) said.add(f.textContent);
          if (f && !flash) flash = { text: f.textContent, cls: f.className, colour: getComputedStyle(f).color, part: part && [part.textContent, getComputedStyle(part).color] };
        }
        const side = el => [...el.querySelectorAll('i')].map(i => `${i.className || 'yellow'} ${i.textContent}`);
        const els = document.querySelectorAll('.m3-bug .cards');
        return { scene, flash, said: [...said], end: !!document.querySelector('.m3-end'), ours: side(els[0]), theirs: side(els[1]), label: els[1].getAttribute('aria-label') };
      }, scene));
    }
    const [y, sec, red, gone] = cards;
    check('YELLOW CARD in yellow, RED CARD in red, and a second yellow\'s SECOND YELLOW in yellow, its RED in red', y.flash?.text === 'YELLOW CARD' && /yellow/.test(y.flash.cls) && y.flash.colour === 'rgb(255, 211, 77)'
      && red.flash?.text === 'RED CARD' && /red/.test(red.flash.cls) && red.flash.colour === 'rgb(255, 77, 94)' && sec.flash?.text === 'SECOND YELLOW · RED' && sec.flash.colour === 'rgb(255, 77, 94)'
      && JSON.stringify(sec.flash.part) === '["SECOND YELLOW","rgb(255, 211, 77)"]', JSON.stringify(cards.map(c => c.flash)));
    check('a red card leaving a side two players ends the match there, the end card up, and nothing says ABANDONED', gone.end && gone.said.includes('RED CARD') && !gone.said.some(t => /ABANDONED/.test(t)), JSON.stringify({ end: gone.end, said: gone.said }));
    check('the score bug: a card for each booked player with his number, both sides, a second yellow shown red with the yellow behind',
      JSON.stringify(y.ours) === '["yellow 4"]' && JSON.stringify(y.theirs) === '["yellow 9"]' && JSON.stringify(sec.theirs) === '["red second 9"]' && JSON.stringify(red.theirs) === '["red 9"]' && /9 second yellow, red/.test(sec.label),
      JSON.stringify(cards.map(c => [c.ours, c.theirs, c.label])));
  }
  if (want('crowd')) {
    // The crowd as drawn: each fan's pose numbers on the mesh follow the match. A goal stands its scorers' fans up and
    // leaves the others sitting; a wave stands up the fans it has reached and nobody else.
    await page.goto(`${BASE}/dev/match3d.html?g=match-team`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
    const r = await page.evaluate(() => {
      const M = __m3d, S = M.stadium(), c = S.crowd; M.pause();
      let mesh = null; M.scene.traverse(o => { if (o.isInstancedMesh && o.geometry.attributes.aBody) mesh = o; });
      const g = mesh.geometry, fan = g.attributes.aFan.array, body = g.attributes.aBody.array, n = mesh.count;
      const standing = side => { let up = 0, all = 0; for (let i = 0; i < n; i++) if (fan[i * 4] === side) { all++; if (body[i * 4] > 0.9) up++; } return up / all; };
      S.sees('goal', 0);
      for (let i = 0; i < 15; i++) S.update(i / 30, 1 / 30, M.m.ball);
      const goal = { home: standing(0), away: standing(1) };
      c.joy = [0, 0]; c.wave = { from: 0.1, at: 0.35 };
      S.update(1, 1 / 30, M.m.ball);
      // Each fan's place round the ground from where it sits; the front has just passed those a little behind it.
      let near = 0, band = 0, far = 0;
      const m4 = mesh.matrix.clone();
      for (let i = 0; i < n; i++) {
        mesh.getMatrixAt(i, m4);
        const e = m4.elements, behind = c.wave.at - (Math.atan2(-e[14], e[12]) / (Math.PI * 2) + 1) % 1;
        if (behind > 0.02 && behind < 0.05) { band++; if (body[i * 4] > 0.5) near++; }
        if ((behind < -0.02 || behind > 0.12) && body[i * 4] > 0.01) far++;
      }
      return { fans: n, goal, near, band, far };
    });
    check(`a goal: the scorers' fans up, the others sitting (${r.fans} fans)`, r.goal.home === 1 && r.goal.away === 0, JSON.stringify(r.goal));
    check('a wave: the fans it has just reached up, nobody away from it', r.band > 10 && r.near === r.band && r.far === 0, JSON.stringify(r));
    // The crowd's flags as drawn (big flags and hand flags), on a computer and a phone: through calm, a goal each way, a
    // wave starting at a flag's holder and a chance, every cloth (sampled over each square of it) and every pole stays
    // clear of every fan near it (head, body and arms as posed), of its holder's own head and body, of the stand under it
    // and its roof, and of the other flags. Each is printed on both sides, the back turned round to read the right way.
    const flagsDrawn = async p => {
      await p.goto(`${BASE}/dev/match3d.html?g=match-team`, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
      return p.evaluate(async () => {
        const THREE = await import('three'), { FAN, armJoints } = await import('/src/games/pure/crowd.js'), { standAt, STAND } = await import('/src/games/pure/ground.js'), { HALF, WIDE } = await import('/src/games/pure/football.js');
        const M = __m3d, S = M.stadium(); M.pause();
        let mesh, cloth, back, poles;
        M.scene.traverse(o => { if (o.isInstancedMesh && o.geometry.attributes.aBody) mesh = o; if (o.name === 'crowd flags') cloth = o; if (o.name === 'crowd flags, the back') back = o; if (o.name === 'crowd flag poles') poles = o; });
        const hs = S.flagHolders, g = mesh.geometry, body = g.attributes.aBody.array, arm = g.attributes.aArm.array, mats = [];
        // The back: the same cloth seen from behind, each line down it printed as its mirror's from the front.
        const fu = cloth.geometry.attributes.uv.array, bu = back?.geometry.attributes.uv.array;
        const turned = !!back && back.geometry.attributes.position === cloth.geometry.attributes.position && cloth.material.side === THREE.FrontSide && back.material.side === THREE.BackSide
          && hs.every(h => { for (let j = 0; j < h.nv; j++) for (let i = 0; i < h.nu; i++) { const k = h.o + j * h.nu + i, m = h.o + j * h.nu + h.nu - 1 - i; if (Math.abs(bu[k * 2] - fu[m * 2]) > 1e-6 || bu[k * 2 + 1] !== fu[k * 2 + 1]) return false; } return true; });
        for (let i = 0; i < mesh.count; i++) { const m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); mats.push(m); }
        const V = (x, y, z) => new THREE.Vector3(x, y, z), pos = i => V(0, 0, 0).setFromMatrixPosition(mats[i]);
        const near = hs.map(h => { const p = pos(h.i), out = []; for (let i = 0; i < mesh.count; i++) if (i !== h.i && pos(i).distanceTo(p) < 3.5) out.push(i); return out; });
        // A fan as posed: the head, the body (an upright oval 0.37 m wide and 0.24 deep from the hips to the shoulders,
        // as built) and the arms.
        const partsOf = i => {
          const o = i * 4, up = body[o], lift = V(FAN.rise[0] * up, FAN.rise[1] * up + body[o + 1], FAN.rise[2] * up), a = [arm[o], arm[o + 1], arm[o + 2], arm[o + 3]];
          const w = q => V(q[0], q[1], q[2]).add(lift).applyMatrix4(mats[i]), L = armJoints(a, 1), Rr = armJoints(a, -1), inv = mats[i].clone().invert();
          return { head: w(FAN.head), torso: q => { const l = q.clone().applyMatrix4(inv).sub(lift), y = Math.max(0.23, Math.min(0.72, l.y)); return Math.hypot(l.x, (l.z - 0.01) * 0.185 / 0.12, l.y - y) * 0.12 / 0.185 - 0.12; },
            arms: [[w(L.S), w(L.E), 0.052], [w(L.E), w(L.H), 0.05], [w(Rr.S), w(Rr.E), 0.052], [w(Rr.E), w(Rr.H), 0.05]] };
        };
        const segPt = (q, a, b) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, q.clone().sub(a).dot(ab) / ab.lengthSq())); return q.distanceTo(a.clone().addScaledVector(ab, t)); };
        const segSeg = (a, b, c, d) => { let m = Infinity; for (let k = 0; k <= 16; k++) m = Math.min(m, segPt(a.clone().lerp(b, k / 16), c, d)); return m; };
        const segBody = (a, b, f) => { let m = Infinity; for (let k = 0; k <= 24; k++) m = Math.min(m, f.torso(a.clone().lerp(b, k / 24))); return m; };
        const HEAD = FAN.headR * 1.06, POLE = { hand: 0.012, big: 0.02 }, worst = {}, note = (k, d, what) => { if (!worst[k] || d < worst[k].d) worst[k] = { d: +d.toFixed(3), what }; };
        const samples = h => {
          const q = cloth.geometry.attributes.position.array, out = [], at = (i, j) => V(q[(h.o + j * h.nu + i) * 3], q[(h.o + j * h.nu + i) * 3 + 1], q[(h.o + j * h.nu + i) * 3 + 2]);
          for (let j = 0; j < h.nv - 1; j++) for (let i = 0; i < h.nu - 1; i++) {
            const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
            for (const [u, v] of [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5], [1, 1]]) out.push(a.clone().lerp(b, u).lerp(c.clone().lerp(d, u), v));
          }
          return out;
        };
        const poleAt = n => { const m = new THREE.Matrix4(); poles.getMatrixAt(n, m); return [V(0, 0, 0).applyMatrix4(m), V(0, 1, 0).applyMatrix4(m)]; };
        const look = scene => {
          const all = hs.map(samples), ps = hs.map((h, n) => poleAt(n));
          hs.forEach((h, n) => {
            const own = partsOf(h.i), [pb, pt] = ps[n], pr = POLE[h.kind];
            for (const q of all[n]) {
              note('cloth into its holder', Math.min(q.distanceTo(own.head) - HEAD, own.torso(q)), scene);
              const st = standAt(q.x, -q.z, HALF, WIDE);
              if (st && st.row >= 0 && st.row < st.rows) note('cloth into the stand', q.y - st.top, scene);
              if (st && st.rows === STAND.rows) note('cloth into the roof', STAND.rise * STAND.rows + 5.2 - q.y, scene);
            }
            note('pole into its holder\'s head or body', Math.min(segPt(own.head, pb, pt) - HEAD, segBody(pb, pt, own)) - pr, scene);
            for (const i of near[n]) {
              const f = partsOf(i);
              let d = Infinity;
              for (const q of all[n]) { d = Math.min(d, q.distanceTo(f.head) - HEAD, f.torso(q)); for (const [a, c, r] of f.arms) d = Math.min(d, segPt(q, a, c) - r); }
              note('cloth into a fan', d, `${scene}, fan ${i} by ${h.kind} flag ${n}`);
              let e = Math.min(segPt(f.head, pb, pt) - HEAD, segBody(pb, pt, f));
              for (const [a, c, r] of f.arms) e = Math.min(e, segSeg(pb, pt, a, c) - r);
              note('pole into a fan', e - pr, `${scene}, fan ${i}`);
            }
            hs.forEach((h2, n2) => {
              if (n2 <= n || pos(h2.i).distanceTo(pos(h.i)) > 6) return;
              let d = Infinity;
              for (const q of all[n]) { d = Math.min(d, segPt(q, ...ps[n2]) - POLE[h2.kind]); for (const q2 of all[n2]) d = Math.min(d, q.distanceTo(q2)); }
              note('flag into another flag', d, scene);
            });
          });
        };
        const c = S.crowd, step = (secs, scene) => { for (let k = 0; k < secs * 30; k++) { M.frame(1 / 30); if (k % 3 === 0) look(scene); } };
        // A wave starting just past the first holder of each kind: the fan beside him is up a whole lap before him.
        const roundOf = i => { const q = pos(i); return (Math.atan2(-q.z, q.x) / (Math.PI * 2) + 1) % 1; };
        step(2, 'calm');
        S.sees('goal', 0); step(3, 'home goal');
        c.joy = [0, 0]; S.sees('goal', 1); step(3, 'away goal');
        for (const kind of ['hand', 'big']) { const h = hs.find(h => h.kind === kind); if (h) { c.joy = [0, 0]; c.wave = { from: roundOf(h.i) + 0.0005, at: roundOf(h.i) + 0.0005 }; step(2.5, `wave at a ${kind} flag`); } }
        S.sees('shot', 0); step(1.5, 'chance');
        return { holders: hs.map(h => h.kind), worst, turned };
      });
    };
    const phoneCrowd = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    phoneCrowd.on('pageerror', e => errs.push(e.message));
    for (const [p, where] of [[page, 'computer'], [phoneCrowd, 'phone']]) {
      const f = await flagsDrawn(p), close = Object.entries(f.worst).sort((a, b) => a[1].d - b[1].d);
      check(`the flags (${where}, ${f.holders.length}: big and hand): every cloth and pole clear of every fan, its holder, the stand, its roof and the other flags (closest ${close[0][0]} ${close[0][1].d} m)`,
        ['big', 'hand'].every(k => f.holders.includes(k)) && close.every(([, v]) => v.d > 0), JSON.stringify(close.slice(0, 3)));
      const big = f.holders.filter(k => k === 'big').length, hand = f.holders.length - big;
      check(`the flags (${where}): just a few big ones (${big}), many more hand flags (${hand})`, big <= 3 && hand >= big * 4);
      check(`the flags (${where}): printed on both sides, from behind the print turned round to read the right way`, f.turned);
    }
    await phoneCrowd.close();
    // A ball out of play over the far boards: the nearest fan stands, holds it up in his hands, throws it back over the
    // boards, and the ball drawn never jumps.
    await page.goto(`${BASE}/dev/match3d.html?g=match-team`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
    const caught = await page.evaluate(async () => {
      const THREE = await import('three'), { FAN, armJoints } = await import('/src/games/pure/crowd.js');
      const M = __m3d, S = M.stadium(), m = M.m; M.pause(); M.auto = true;
      let mesh; M.scene.traverse(o => { if (o.isInstancedMesh && o.geometry.attributes.aBody) mesh = o; });
      Object.assign(m, { owner: null, last: m.players.find(p => p.team === 1 && p.role !== 'keeper'), pass: null, shot: null });
      Object.assign(m.ball, { x: 0, y: 11.9, z: 1.9, vx: 0, vy: 9, vz: 3, wx: 0, wy: 0, wz: 0 });
      const ball = M.scene.children.flatMap(o => o.children || []).find(o => o.isGroup && o.children.some(c => c.geometry?.type === 'SphereGeometry' && c.material?.map));
      let held = 0, worstHands = 0, jump = 0, up = 1, last = null, thrown = false, back = false;
      for (let k = 0; k < 30 * 8 && !back; k++) {
        M.frame(1 / 30);
        const at = ball.getWorldPosition(new THREE.Vector3()), c = m.ball.crowd, i = S.catcher;
        if (last) jump = Math.max(jump, at.distanceTo(last));
        last = at.clone();
        if (c && i !== null && !c.thrown && c.t > c.lift + 0.1) {
          const g = mesh.geometry.attributes, o = i * 4, a = [...g.aArm.array.slice(o, o + 4)], lift = new THREE.Vector3(0, FAN.rise[1] * g.aBody.array[o] + g.aBody.array[o + 1], FAN.rise[2] * g.aBody.array[o]);
          const m4 = new THREE.Matrix4(); mesh.getMatrixAt(i, m4);
          const hand = s => new THREE.Vector3(...armJoints(a, s).H).add(lift).applyMatrix4(m4), mid = hand(1).add(hand(-1)).multiplyScalar(0.5);
          held++; worstHands = Math.max(worstHands, at.distanceTo(mid)); up = Math.min(up, g.aBody.array[o]);
        }
        thrown = thrown || !!c?.thrown;
        back = thrown && !c && Math.abs(m.ball.y) < 13.7;
      }
      return { held, worstHands: +worstHands.toFixed(3), up: +up.toFixed(2), jump: +jump.toFixed(3), thrown, back };
    });
    check('a ball over the boards: a fan stands and holds it up in his hands, throws it back over them, and the ball never jumps', caught.held > 10 && caught.worstHands < 0.02 && caught.up > 0.95 && caught.back && caught.jump < 0.6, JSON.stringify(caught));
  }
  if (want('controls')) {
    const key = (code, p = page) => p.evaluate(c => { dispatchEvent(new KeyboardEvent('keydown', { code: c })); dispatchEvent(new KeyboardEvent('keyup', { code: c })); }, code);
    const until = (test, max, p = page) => p.evaluate(([test, max]) => { const f = new Function('M', `return ${test}`); for (let i = 0; i < max; i++) { if (f(__m3d)) return i; __m3d.frame(1 / 30); } return -1; }, [test, max]);
    await page.evaluate(() => { localStorage.setItem('loft.look', JSON.stringify({ head: 'tv' })); });
    await page.goto(`${BASE}/dev/match3d.html?g=match-team`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
    await page.evaluate(() => { let seed = 5; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); __m3d.pause(); });
    const heads = p => p.evaluate(() => __m3d.players().map(f => f.heads.map(o => (o.parent?.isGroup ? o.parent.name : o.name)).join(',')));
    let hs = await heads(page);
    check('on the whole team my head (a TV here) is on our 22, our keeper in the visor', hs[3].includes('V3_head_tv') && hs[0].includes('V3_head_helmet'), `22: ${hs[3]} | keeper: ${hs[0]}`);
    // They have the ball: J switches me to whoever else is nearest it, and I stay there a while; Space does nothing.
    const got = await until('M.m.owner && M.m.owner.team === 1 && M.m.phase === "play"', 3000);
    const before = await page.evaluate(() => ({ id: __m3d.you.id, label: [...document.querySelectorAll('.m3-act')].map(b => b.textContent).join(' ') }));
    await key('Space'); await page.evaluate(() => __m3d.frame(1 / 30));
    const afterSpace = await page.evaluate(() => __m3d.you.id);
    await key('KeyJ'); await page.evaluate(() => __m3d.frame(1 / 30));
    const sw = await page.evaluate(() => { const y = __m3d.you, m = __m3d.m; return { id: y.id, team: y.team, role: y.role, pass: !!(m.pass && m.pass.from && m.pass.from.team === 0) }; });
    // Handed back only when ours win the ball (then I am whoever has it), never back to the nearest while they have it.
    const held = await page.evaluate(id => { let same = 0, why = 'held'; for (let i = 0; i < 60; i++) { __m3d.frame(1 / 30); const o = __m3d.m.owner; if (o && o.team === 0) { why = 'ours'; break; } if (__m3d.m.phase !== 'play') { why = __m3d.m.phase; break; } if (__m3d.you.id !== id) { why = 'handed back'; break; } same++; } return { same, why }; }, sw.id);
    check('their ball: the pass button on the pad reads SWITCH, Space does nothing, and J switches me to another of ours', got >= 0 && /SWITCH/.test(before.label) && afterSpace === before.id && sw.id !== before.id && sw.team === 0 && sw.role !== 'keeper' && !sw.pass, JSON.stringify({ got, before, afterSpace, sw }));
    check('and I stay the one I switched to (not handed back to the nearest while they have it)', held.why !== 'handed back' && (held.same >= 45 || held.why !== 'held'), JSON.stringify(held));
    // Our ball at my feet: J passes, and the button reads PASS.
    const mine = await until('M.m.phase === "play" && M.m.owner && M.m.owner === M.you && !M.you.act && M.m.owner.cool === 0', 6000);
    const lab = await page.evaluate(() => [...document.querySelectorAll('.m3-act')].map(b => b.textContent).join(' '));
    const from = await page.evaluate(() => __m3d.you.id);
    await key('KeyJ');
    const kicked = await until(`M.m.players[${from}].act && M.m.players[${from}].act.kind === 'pass'`, 4);
    const away = await until(`M.m.owner !== M.m.players[${from}]`, 30);
    check('my ball: the button reads PASS and J passes it', mine >= 0 && / PASS /.test(lab) && kicked >= 0 && away >= 0, JSON.stringify({ mine, lab, kicked, away }));
    // In goal: my head on our keeper, the 22 in the visor, and the camera keeps me in view at kickoff.
    const inView = async p => {
      await p.goto(`${BASE}/dev/match3d.html?g=match-keeper`, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
      return p.evaluate(async () => {
        const THREE = await import('three'), M = __m3d; M.pause();
        const out = [];
        for (let i = 0; i < 90; i++) {
          M.frame(1 / 30);
          const k = M.m.players[0], v = new THREE.Vector3(k.x, 1, -k.y).project(M.camera);
          if (i % 10 === 9) out.push(+v.x.toFixed(2));
        }
        return out;
      });
    };
    const xs = await inView(page);
    hs = await heads(page);
    check('in goal my head is on our keeper and our 22 wears the visor', hs[0].includes('V3_head_tv') && hs[3].includes('V3_head_helmet'), `keeper: ${hs[0]} | 22: ${hs[3]}`);
    check('in goal, from kickoff on, the low broadcast camera keeps me in view (computer)', xs.every(x => x > -0.97 && x < 0.97), JSON.stringify(xs));
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await phone.addInitScript(STILL);
    phone.on('pageerror', e => errs.push(e.message));
    const pxs = await inView(phone);
    check('and on a phone held upright', pxs.every(x => x > -0.97 && x < 0.97), JSON.stringify(pxs));
    await phone.close();
  }
  if (want('penalty')) {
    const key = (code, down, p) => p.evaluate(([c, d]) => dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c })), [code, down]);
    // A penalty given to `team`, then stepped until `test` holds (at most `max` frames): the frame it held, or -1.
    const give = (p, team) => p.evaluate(team => { const m = __m3d.m; Object.assign(m, { phase: 'stop', wait: 0.05, next: { kind: 'penalty', team, x: team ? -14 : 14, y: 0 }, owner: null, pass: null, shot: null }); }, team);
    const until = (p, test, max) => p.evaluate(([test, max]) => { const f = new Function('M', `return ${test}`); for (let i = 0; i < max; i++) { if (f(__m3d)) return i; __m3d.frame(1 / 30); } return -1; }, [test, max]);
    const state = p => p.evaluate(() => {
      const M = __m3d, m = M.m, c = M.camera.position, ring = []; M.scene.traverse(o => { if (o.isMesh && o.geometry.type === 'RingGeometry' && o.visible && o.material.depthTest === false) ring.push(o.position.toArray().map(v => +v.toFixed(2))); });
      const shown = [...document.querySelectorAll('.m3-act')].filter(b => b.style.display !== 'none' && getComputedStyle(b.parentElement.parentElement).display !== 'none').map(b => b.textContent);
      return { you: M.you === m.pen?.taker ? 'taker' : M.you === m.pen?.keeper ? 'keeper' : M.you?.role, cam: [c.x, c.y, -c.z].map(v => +v.toFixed(1)), ring, aim: m.pen && { ...m.pen.aim }, hint: document.querySelector('.m3-hint.on')?.textContent || '', pad: shown, phase: m.phase };
    });
    const open = async (p, mode) => {
      await p.goto(`${BASE}/dev/match3d.html?g=match-${mode}&still`, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
      await p.evaluate(() => { let seed = 11; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); __m3d.pause(); });
    };
    // Taking ours, playing the whole team on a computer.
    await open(page, 'team');
    await give(page, 0);
    // While he walks up: no ring, no hint, no power, and K pressed does nothing.
    await until(page, 'M.m.phase === "set" && M.m.pen && !M.m.pen.atMark && M.m.set.age > 0.5', 400);
    const walking = await state(page);
    await key('KeyK', true, page); await page.evaluate(() => { for (let i = 0; i < 10; i++) __m3d.frame(1 / 30); }); await key('KeyK', false, page);
    const walked = await page.evaluate(() => ({ power: __m3d.m.pen.power, ask: __m3d.m.pen.ask, meter: !!document.querySelector('.m3-power.on'), live: __m3d.m.pen.live }));
    let at = await until(page, 'M.m.phase === "set" && M.m.pen && M.m.pen.live', 400);
    const ready = await state(page);
    await key('KeyD', true, page); await key('KeyW', true, page);
    await page.evaluate(() => { for (let i = 0; i < 20; i++) __m3d.frame(1 / 30); });
    await key('KeyD', false, page); await key('KeyW', false, page);
    const aimed = await state(page);
    // K held for two thirds of a second (the power meter filling), then let go.
    await key('KeyK', true, page);
    const charged = await page.evaluate(() => { for (let i = 0; i < 20; i++) __m3d.frame(1 / 30); return { meter: !!document.querySelector('.m3-power.on'), power: __m3d.m.pen.power, kicked: __m3d.m.pen.kickAt !== null }; });
    await key('KeyK', false, page);
    const shot = await until(page, 'M.m.pen && M.m.pen.kickAt !== null', 120);
    const flight = await page.evaluate(() => { const m = __m3d.m; let prev = null; for (let i = 0; i < 60 && m.ball.x < 20; i++) { prev = { x: m.ball.x, y: m.ball.y, z: m.ball.z }; __m3d.frame(1 / 60); } const u = prev ? (20 - prev.x) / Math.max(1e-6, m.ball.x - prev.x) : 0; return { y: prev.y + (m.ball.y - prev.y) * u, z: prev.z + (m.ball.z - prev.z) * u, pace: m.pen.shot.pace, power: m.pen.power }; });
    // (After the goal's replay, and the camera's glide back.)
    const after = await until(page, '!M.m.pen', 800);
    await page.evaluate(() => { for (let i = 0; i < 60; i++) __m3d.frame(1 / 30); });
    const back = await state(page);
    check('taking ours, while he walks up: no aim ring, no hint, no power bar, and K does nothing', !walking.ring.length && !walking.hint && !walked.live && walked.power === 0 && !walked.ask && !walked.meter, JSON.stringify({ walking, walked }));
    check('taking ours: I am the taker, the camera low behind me, the hint, the aim ring on the goal mouth', at >= 0 && ready.you === 'taker' && Math.abs(ready.cam[0] - 8.8) < 1 && ready.cam[1] < 2.5 && /aim/.test(ready.hint) && ready.ring.length === 1 && Math.abs(ready.ring[0][0] - 19.97) < 0.05, JSON.stringify(ready));
    check('the aim follows WASD (D right as I see it, W up); K held fills the power and nothing goes until it is let go; then it goes exactly there at that power', aimed.aim.y < -0.8 && aimed.aim.z > 1.4 && Math.abs(aimed.ring[0][2] + aimed.aim.y) < 0.02
      && charged.meter && charged.power > 0.6 && !charged.kicked && shot >= 0 && Math.abs(flight.y - aimed.aim.y) < 0.05 && Math.abs(flight.z - aimed.aim.z) < 0.05 && Math.abs(flight.pace - (12 + 8 * flight.power)) < 1e-9, JSON.stringify({ aim: aimed.aim, ring: aimed.ring, charged, shot, flight }));
    check('once it is over I am back on the whole team and the camera back to the broadcast', after >= 0 && back.you !== 'taker' && back.you !== 'keeper' && back.cam[1] > 5 && !back.ring.length && !back.hint, JSON.stringify(back));
    // Keeping theirs, playing the whole team: behind my goal; A with Space dives to my left as I face out.
    await give(page, 1);
    at = await until(page, 'M.m.phase === "set" && M.m.pen && !M.m.pen.go && M.m.pen.live', 400);
    const keep = await state(page);
    await until(page, 'M.m.pen && M.m.pen.go', 200);
    await key('KeyA', true, page); await key('Space', true, page); await key('Space', false, page);
    await page.evaluate(() => __m3d.frame(1 / 30));
    await key('KeyA', false, page);
    const dive = await page.evaluate(() => { const k = __m3d.m.squad[0]; return k.act && { kind: k.act.kind, side: k.act.side, lift: k.act.lift }; });
    // The same view as taking one until the ball has been dead two seconds; then my goal's view of him going back if it
    // went in (then out of the goal before its replay starts), or the broadcast once play goes on: at once if it was saved
    // or missed back into play, which ends the penalty (m.pen gone) in the step it is decided, so it is held from the kick.
    const kick = await page.evaluate(() => {
      const M = __m3d, cams = [], pen = M.m.pen, after = [];
      if (!pen) return { none: true, during: [], after };
      for (let i = 0; i < 150 && !pen.result; i++) { M.frame(1 / 30); if (!pen.result) cams.push(+M.camera.position.x.toFixed(1)); }
      for (let i = 0; i < 240 && pen.result && !M.goalReplay; i++) { M.frame(1 / 30); const c = M.camera.position, k = M.m.squad[0]; after.push({ t: +(M.m.clock - pen.end).toFixed(2), x: +c.x.toFixed(1), y: +c.y.toFixed(1), on: M.m.pen === pen, replay: !!M.goalReplay, glide: M.gliding, cx: +c.x.toFixed(2), cz: +c.z.toFixed(2), k: [+k.x.toFixed(2), +(-k.y).toFixed(2)] }); if (M.m.pen !== pen) break; }
      // (The glide out to the broadcast, up to 1.8 s.)
      for (let i = 0; i < 60; i++) M.frame(1 / 30);
      return { during: [Math.min(...cams), Math.max(...cams)], result: pen.result, inPlay: !!after[0] && !after[0].on, after, then: +M.camera.position.y.toFixed(1) };
    });
    // (Up to the goal's replay.)
    const held = kick.after.filter(a => a.t < 1.9), late = kick.after.filter(a => a.t > 3.8 && a.t < 4.75 && a.on && !a.replay), first = kick.after.find(a => a.replay);
    // My goal's view stands in it, behind its line, but steps out of my way as I walk along its depth by a corner pressing
    // the camera into it (me within 1.2 m along and 0.8 m across, it by the side): no more than 0.7 m in front of the line,
    // for no more than 1.5 s, then back behind it or gliding out (at 4.8 s). Out of the goal any other way, further or
    // longer fails.
    const standing = kick.after.filter(a => a.on && !a.replay && !a.glide && a.t > 2.2 && a.t < 4.8), out = standing.filter(a => a.cx > -20);
    const squeezed = a => Math.abs(a.cz) > 2.2 && Math.abs(a.k[0] - a.cx) < 1.2 && Math.abs(a.k[1] - a.cz) < 0.8;
    let run = 0, longest = 0;
    standing.forEach(a => { run = a.cx > -20 ? run + 1 : 0; longest = Math.max(longest, run); });
    const stepOut = { frames: out.length, most: +Math.max(0, ...out.map(a => a.cx + 20)).toFixed(2), longest: +(longest / 30).toFixed(2), unsqueezed: out.filter(a => !squeezed(a)).length, odd: out.filter(a => !squeezed(a)).slice(0, 2), outOfBox: standing.filter(a => a.cx < -20.85 || Math.abs(a.cz) > 2.5).length };
    const stood = stepOut.most <= 0.7 && stepOut.longest <= 1.5 && !stepOut.unsqueezed && !stepOut.outOfBox && late.every(a => a.cx < -20 || (!a.glide && squeezed(a)));
    check('keeping theirs: I am our keeper, the camera low behind the taker as when I take one, the hint, and A with Space dives left as I see it (to his right)', at >= 0 && keep.you === 'keeper' && Math.abs(keep.cam[0] + 8.8) < 1 && keep.cam[1] < 2.5 && /dive/.test(keep.hint) && dive?.kind === 'dive' && dive.side === -1, JSON.stringify({ keep, dive }));
    check('the view stays behind the taker until the ball is dead and two seconds after; then my goal looking out at him if it went in (out of my way only as I press it into a corner), back out of it before the replay; the broadcast if not, at once if it was saved or missed back into play', !kick.none && kick.during[0] > -10.5 && kick.during[1] < -7 && !!kick.result
      && (kick.inPlay ? kick.then > 5 : held.length > 50 && held.every(a => a.on && a.x > -10.5 && a.x < -7) && (kick.result === 'goal' ? late.length > 10 && stood && !!first && first.x > -19.5 : !kick.after.at(-1).on && kick.after.at(-1).t < 2.1 && kick.then > 5)), JSON.stringify({ ...kick, stepOut, after: kick.after.filter((a, i) => i % 6 === 0) }));
    // A match penalty parried back out, taken and kept: a glide to the broadcast (never black, no replay's wipe), the ring,
    // power bar, hint and the pad's penalty button gone, me back on the team, the assistant back on his line, and play going on.
    const parried = [];
    for (const team of [0, 1]) {
      await open(page, 'team');
      await give(page, team);
      parried.push(await page.evaluate(([team, LIT]) => {
        const lit = new Function(`return ${LIT}`)(), M = __m3d, m = M.m, line = m.officials[1], pad = () => [...document.querySelectorAll('.m3-act')].filter(b => b.style.display !== 'none').map(b => b.textContent).join();
        const ring = () => { let n = 0; M.scene.traverse(o => { if (o.isMesh && o.geometry.type === 'RingGeometry' && o.visible && o.material.depthTest === false) n++; }); return n; };
        for (let i = 0; i < 600 && !m.pen?.shot; i++) { if (m.pen?.live && team === 0) m.pen.ask = true; M.frame(1 / 30); }
        const pen = m.pen, during = { pad: pad(), you: M.you === pen.taker ? 'taker' : M.you === pen.keeper ? 'keeper' : M.you?.role };
        Object.assign(pen.shot, { y: 0, z: 1, pace: 24 }); pen.plan = null;
        for (let i = 0; i < 90 && !pen.result; i++) M.frame(1 / 30);
        const c = M.camera.position, at = { result: pen.result, pen: !!m.pen, phase: m.phase, cam: [c.x, c.y, -c.z].map(v => +v.toFixed(1)), ballX: +m.ball.x.toFixed(1), lit: lit(), wipe: !!document.querySelector('.m3-lead.show'),
          hint: !!document.querySelector('.m3-hint.on'), power: !!document.querySelector('.m3-power.on'), ring: ring(), pad: pad(), you: M.you?.role, team: M.you?.team, lineY: +line.ty.toFixed(2) };
        let moving = 0;
        for (let i = 0; i < 28; i++) { M.frame(1 / 30); at.lit = Math.min(at.lit, lit()); at.wipe ||= !!document.querySelector('.m3-lead.show'); moving = Math.max(moving, m.players.filter(p => p.role !== 'keeper' && Math.hypot(p.vx, p.vy) > 1.5).length); }
        // The camera glided out to the broadcast within the glide's most while the ball is in play.
        const c2 = M.camera.position, b2 = m.ball;
        return { team, during, at, moving, phase: m.phase, pen: !!m.pen, cam: [c2.x, c2.y].map(v => +v.toFixed(1)), ballX: +b2.x.toFixed(1) };
      }, [team, LIT]));
    }
    check('a match penalty parried back out, taken and kept: the camera glides out to the broadcast within a second, no black, no ring, power bar, hint or penalty button, me back on the team, the assistant on his line, and play going on', parried.every(r => r.at.result === 'saved' && !r.at.pen && r.at.phase === 'play'
      && Math.abs(r.cam[1] - 8.5) < 0.3 && Math.abs(r.cam[0] - Math.max(-16, Math.min(16, r.ballX * 0.95))) < 2 && r.at.lit > BLACK && !r.at.wipe && !r.at.hint && !r.at.power && !r.at.ring && /^SHOOT,(PASS|SWITCH),CROSS$/.test(r.at.pad) && r.at.you !== 'keeper' && r.at.team === 0 && r.at.lineY < -12
      && r.during.pad === (r.team ? 'SAVE' : 'SHOOT') && r.during.you === (r.team ? 'keeper' : 'taker') && r.moving >= 2 && r.phase === 'play' && !r.pen), JSON.stringify(parried));
    // The view behind the taker, bots' penalties in a match and in a shootout: high while he walks up, down behind him
    // only once he is at his mark, nobody close in front of it, and the keeper never hidden behind him.
    const views = [];
    for (const where of ['match', 'shootout']) {
      await open(page, 'team');
      views.push(await page.evaluate(async where => {
        const THREE = await import('three'), M = __m3d, m = M.m, cam = M.camera, v = new THREE.Vector3(), fwd = new THREE.Vector3();
        M.auto = true;
        if (where === 'match') Object.assign(m, { phase: 'stop', wait: 0.05, next: { kind: 'penalty', team: 1, x: -14, y: 0 }, owner: null, pass: null, shot: null });
        else { m.score = [1, 1]; M.left = 0.01; }
        const out = { where, walkup: 0, low: 0, lowEarly: 0, close: null, covered: null };
        // Up to the first penalty's result, held as it is given (one saved back into play is gone in the step it is decided).
        let first = null;
        for (let i = 0; i < 3000 && !first?.result; i++) {
          M.frame(1 / 30);
          const pen = m.pen;
          first ||= pen;
          if (!pen || m.phase === 'shootout') continue;
          const low = Math.abs(cam.position.y - 2) < 0.05;
          if (!low) { out.walkup++; continue; }
          out.low++;
          if (!pen.atMark) out.lowEarly++;
          cam.getWorldDirection(fwd);
          const ndc = (x, y, z) => v.set(x, z, -y).project(cam);
          for (const p of m.players) {
            const depth = (p.x - cam.position.x) * fwd.x + (-p.y - cam.position.z) * fwd.z, at = ndc(p.x, p.y, 1.2);
            if (depth > 0 && depth < 2.6 && Math.abs(at.x) < 1.05 && !out.close) out.close = { num: p.num, depth: +depth.toFixed(2), x: +at.x.toFixed(2) };
          }
          const t = pen.taker, k = pen.keeper, kc = ndc(k.x, k.y, 1.1).x, side = [ndc(t.x, t.y - 0.3, 1.2).x, ndc(t.x, t.y + 0.3, 1.2).x].sort((a, b) => a - b);
          if (!pen.go && kc > side[0] - 0.02 && kc < side[1] + 0.02 && !out.covered) out.covered = { keeper: +kc.toFixed(2), taker: side.map(x => +x.toFixed(2)) };
        }
        return out;
      }, where));
    }
    check('the penalty view waits high while the taker walks up, then comes down behind him at his mark: nobody close in front of it, the keeper never behind him (a match and a shootout)', views.every(w => w.walkup > 10 && w.low > 10 && !w.lowEarly && !w.close && !w.covered), JSON.stringify(views));
    // A shootout kick the bots take: the view stays behind the taker until the next kick is set.
    await open(page, 'team');
    const soKeep = await page.evaluate(() => {
      const M = __m3d, m = M.m, out = [];
      M.auto = true; m.score = [1, 1]; M.left = 0.01;
      for (let i = 0; i < 6000 && !(m.pen?.result && m.pen.team === 1); i++) M.frame(1 / 30);
      const pen = m.pen;
      for (let i = 0; i < 200 && m.pen === pen; i++) { M.frame(1 / 30); if (m.pen === pen) out.push([M.camera.position.x, M.camera.position.y].map(v => +v.toFixed(1))); }
      return { result: pen?.result, frames: out.length, off: out.filter(([x, y]) => Math.abs(x - 8.6) > 0.3 || Math.abs(y - 2) > 0.1).slice(0, 3), next: !!m.pen && m.pen !== pen };
    });
    check('a shootout kick I keep: the view stays behind the taker until the next kick', !!soKeep.result && soKeep.frames > 60 && !soKeep.off.length && soKeep.next, JSON.stringify(soKeep));
    // Time up with a penalty given: it is taken before full time (the laws add the time), level or not.
    await open(page, 'team');
    await give(page, 1);
    const timeUp = await page.evaluate(() => {
      const M = __m3d, m = M.m;
      M.auto = true; m.score = [1, 1]; M.left = 0.01;
      const over = () => !!m.so || !!document.querySelector('.m3-end');
      let pen = null, takenFirst = false;
      for (let i = 0; i < 900 && !over(); i++) { M.frame(1 / 30); pen ||= m.pen; if (pen?.kickAt != null && !over()) takenFirst = true; }
      return { taken: pen?.kickAt != null, takenFirst, over: over(), shootout: !!m.so };
    });
    check('time up with a penalty given: it is taken first, then full time', timeUp.taken && timeUp.takenFirst && timeUp.over, JSON.stringify(timeUp));
    // On a phone, playing in goal: the pad has SHOOT alone for ours and SAVE alone for theirs.
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await phone.addInitScript(STILL);
    phone.on('pageerror', e => errs.push(e.message));
    await open(phone, 'keeper');
    const normal = await state(phone);
    await give(phone, 0);
    await until(phone, 'M.m.phase === "set" && M.m.pen && !M.m.pen.atMark && M.m.set.age > 0.5', 400);
    const walkup = await state(phone);
    await until(phone, 'M.m.phase === "set" && M.m.pen && M.m.pen.live', 400);
    const take = await state(phone);
    await give(phone, 1);
    await until(phone, 'M.m.phase === "set" && M.m.pen && M.m.pen.live', 400);
    const save = await state(phone);
    const fit = [];
    for (const t of ['SECOND YELLOW · RED', 'YELLOW CARD · PENALTY', 'BOTS WIN']) {
      await phone.evaluate(t => { const f = document.querySelector('.m3-flash'); f.textContent = t; f.classList.add('on'); f.classList.toggle('plate', t === 'BOTS WIN'); }, t);
      await phone.waitForTimeout(600);
      fit.push(await phone.evaluate(t => { const r = document.querySelector('.m3-flash').getBoundingClientRect(); return { t, left: Math.round(r.left), right: Math.round(r.right) }; }, t));
    }
    // The toss, on its plate, with the longest side's name.
    await phone.evaluate(() => { const t = document.querySelector('.m3-toss'); t.lastChild.textContent = 'BEHI FC KICK FIRST'; t.classList.add('on'); });
    await phone.waitForTimeout(1800);
    fit.push(await phone.evaluate(() => { const t = document.querySelector('.m3-toss'), r = t.getBoundingClientRect(), b = t.lastChild.getBoundingClientRect(); return { t: 'toss', left: Math.round(Math.min(r.left, b.left)), right: Math.round(Math.max(r.right, b.right)), plate: getComputedStyle(t).backgroundColor }; }));
    check('on a phone the longest calls and the toss fit the screen, the toss on its dark plate', fit.every(f => f.left >= 0 && f.right <= 390) && /rgba\(10, 13, 20/.test(fit.at(-1).plate), JSON.stringify(fit));
    check('on a phone, no button while the taker walks up', !walkup.pad.length && !walkup.hint, JSON.stringify(walkup));
    check('on a phone in goal: the pad is SAVE, CALL and LONG; SHOOT alone to take ours; SAVE alone to keep theirs', normal.pad.join() === 'SAVE,CALL,LONG' && take.pad.join() === 'SHOOT' && save.pad.join() === 'SAVE' && take.you === 'taker' && save.you === 'keeper', JSON.stringify({ normal: normal.pad, take: take.pad, save: save.pad, hint: take.hint }));
    await phone.close();
  }
  // A match he plays (`query`: the looks asked for), six seconds in, then a goal staged at the +x goal (our 22 struck it,
  // our 10 passed to him; or `them`, their 9 into ours): the scorer put on the ball by the goal and everyone held where
  // they are (no tackle or slide either) for five seconds, so the film's five seconds before the goal have nobody put in
  // place (a replay never runs across that), then the strike; stepped until `until` (or 40 s), a record of each frame's
  // replay state.
  const open = async (p, mode = 'team', query = '') => {
    await p.goto(`${BASE}/dev/match3d.html?g=match-${mode}${query}&still`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
    await p.evaluate(() => { const M = __m3d; M.pause(); let s = 7; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); M.auto = true; for (let i = 0; i < 180; i++) M.frame(1 / 30); M.auto = false; });
  };
  const goal = (p, { them = false, left = null } = {}) => p.evaluate(([them, left]) => {
    const M = __m3d, m = M.m, by = m.squad.find(q => q.team === (them ? 1 : 0) && q.num === (them ? 9 : 22)), mate = m.squad.find(q => q.team === (them ? 1 : 0) && q.num === (them ? 11 : 10)), d = them ? -1 : 1;
    const still = () => { for (const q of m.squad) Object.assign(q, { tx: q.x, ty: q.y, vx: 0, vy: 0, think: 1, cool: 1 }); for (const k of m.squad) if (k.role === 'keeper' && k.team !== by.team) Object.assign(k, { y: 2.4 }); };
    Object.assign(by, { x: d * 17.6, y: -1.4, face: them ? Math.PI : 0, act: null });
    Object.assign(m, { phase: 'play', set: null, next: null, pen: null, call: null, toShow: [], wait: 0, owner: by, hands: false, last: by, pass: null, shot: null });
    Object.assign(m.ball, { x: d * 18.0, y: -1.4, z: 0.11, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 });
    for (let i = 0; i < 156; i++) { still(); M.frame(1 / 30); }
    Object.assign(m, { owner: null, last: by, kick: { by, x: d * 17.8, y: -1.3, speed: 22.5, at: m.clock }, passer: mate, shot: { team: by.team, by, t: 0 } });
    Object.assign(m.ball, { x: d * 18.4, y: -1.3, z: 0.4, vx: d * 11, vy: 0.3, vz: 0.6, wx: 0, wy: 0, wz: 0 });
    if (left !== null) M.left = left;
  }, [them, left]);
  const watch = (p, until = 'false', each = '', max = 1200) => p.evaluate(([until, each, max, LIT]) => {
    const lit = new Function(`return ${LIT}`)(), M = __m3d, m = M.m, stop = new Function('M', 'i', `return ${until}`), act = new Function('M', 'i', each), out = [];
    for (let i = 0; i < max; i++) {
      act(M, i); M.frame(1 / 30);
      const g = M.goalReplay, c = M.camera.position, third = document.querySelector('.m3-third.on'), skip = document.querySelector('.m3-skip');
      const way = document.querySelector('.m3-lead');
      out.push({ i, phase: m.phase, held: m.held, hold: m.hold, angle: g?.angle || '', t: g ? +g.t.toFixed(2) : null, clock: +m.clock.toFixed(3), bug: document.querySelector('.m3-bug .ck').textContent, cam: [c.x, c.y, -c.z].map(v => +v.toFixed(1)),
        tag: getComputedStyle(document.querySelector('.m3-grtag')).display !== 'none', third: third ? third.innerText.replace(/\s+/g, ' ') : '', skip: getComputedStyle(skip).display !== 'none' ? skip.innerText : '', fill: skip.style.getPropertyValue('--f'), lit: lit(),
        ctl: getComputedStyle(document.querySelector('.m3-ctl')).display, end: !!document.querySelector('.m3-end'), ball: [m.ball.x, m.ball.y].map(v => +v.toFixed(1)),
        way: way?.classList.contains('show') ? { x: parseFloat(way.style.getPropertyValue('--x')), out: way.classList.contains('out') } : null,
        c: third ? third.style.getPropertyValue('--c') : '', say: (f => f && { text: f.textContent, colour: getComputedStyle(f).color })(document.querySelector('.m3-flash.on')) });
      if (stop(M, i)) break;
    }
    return out;
  }, [until, each, max, LIT]);
  const key = (p, code, down) => p.evaluate(([c, d]) => dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c })), [code, down]);
  const passes = f => [...new Set(f.filter(x => x.angle).map(x => x.angle))];
  if (want('replay')) {
    // A whole replay on a computer.
    await open(page);
    await goal(page);
    const full = await watch(page, 'i > 30 && M.m.phase === "play"');
    const during = full.filter(x => x.angle), start = full.findIndex(x => x.angle), mid = a => during.filter(x => x.angle === a)[5]?.cam;
    const after = full.at(-1), goalAt = full.findIndex(x => x.phase === 'goal');
    check('a goal: the celebration, then its replay with the clock stopped (the kickoff held, the match still until the way out, when they walk back behind it): three angles in turn (the broadcast side, behind the scorer, behind the net), 9 to 14 s, no black', start - goalAt > 90 && during.every(x => x.held && x.hold)
      && passes(full).join() === 'broadcast,scorer,net' && during.length > 270 && during.length < 420 && new Set(during.filter(x => !x.way?.out).map(x => x.clock)).size === 1 && new Set(during.map(x => x.bug)).size === 1 && during.every(x => x.lit > BLACK)
      && new Set(['broadcast', 'scorer', 'net'].map(a => JSON.stringify(mid(a)))).size === 3, JSON.stringify({ goalAt, start, n: during.length, held: during.every(x => x.held && x.hold), lit: Math.min(...during.map(x => x.lit)), bugs: [...new Set(during.map(x => x.bug))], passes: passes(full), cams: ['broadcast', 'scorer', 'net'].map(mid), clocks: [...new Set(during.map(x => x.clock))] }));
    const third = during.find(x => x.third)?.third || '', firstThird = during.findIndex(x => x.third);
    check('the replay shows REPLAY, how to skip it, and from its first angle, once the wipe has covered the screen, the lower third: the goal, scorer, side, minute, then assist, speed and distance each labeled; the controls hidden',
      /^GOAL 22 BEHI FC \d+' ASSIST 10 SPEED 81 km\/h DISTANCE 3 m$/.test(third) && firstThird > 0 && firstThird <= 16 && during[firstThird].angle === 'broadcast'
      && during.every(x => x.skip.replace(/\s+/g, ' ').trim() === 'Hold SPACE to skip' && x.ctl === 'none'), JSON.stringify({ third, firstThird, at: during[firstThird]?.angle, skip: during[0].skip, ctl: during[0].ctl }));
    check('the REPLAY tag shows only while the replay plays, never in play', during.every(x => x.tag) && full.filter(x => !x.angle).every(x => !x.tag), JSON.stringify({ during: during.filter(x => !x.tag).length, inPlay: full.filter(x => !x.angle && x.tag).length }));
    check('then the kickoff, the hold let go', after.phase === 'play' && !after.hold && !after.held && Math.hypot(...after.ball) < 1 && !after.angle && after.ctl !== 'none', JSON.stringify(after));
    // Held: not long enough, then long enough.
    await open(page);
    await goal(page);
    await watch(page, '!!M.goalReplay');
    await key(page, 'Space', true);
    const brief = await watch(page, 'i >= 11');
    await key(page, 'Space', false);
    const let_go = await watch(page, 'i >= 2');
    await key(page, 'Space', true);
    const held = await watch(page, 'i > 3 && M.m.phase === "play"');
    await key(page, 'Space', false);
    check('held SPACE fills the hint; let go early it empties and the replay goes on; held 0.8 s it ends, the wipe covering the way back, then the kickoff', parseFloat(brief.at(-1).fill) > 0.4 && brief.every(x => x.angle) && let_go.every(x => x.angle) && parseFloat(let_go.at(-1).fill) === 0
      && held.findIndex(x => !x.angle) >= 24 && held.findIndex(x => !x.angle) <= 36 && held.at(-1).phase === 'play', JSON.stringify({ brief: brief.at(-1).fill, let_go: let_go.at(-1).fill, endsAt: held.findIndex(x => !x.angle) }));
    // A phone: press and hold anywhere.
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await phone.addInitScript(STILL);
    phone.on('pageerror', e => errs.push(e.message));
    await open(phone);
    await goal(phone);
    await watch(phone, '!!M.goalReplay');
    const tagAt = await phone.evaluate(() => { const t = document.querySelector('.m3-grtag').getBoundingClientRect(), b = document.querySelector('.m3-bug').getBoundingClientRect(); return { tag: Math.round(t.top), bug: Math.round(b.bottom) }; });
    const tapped = await watch(phone, 'i >= 40', 'const s = document.querySelector(".m3-stage"); if (i === 0) s.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 9, bubbles: true })); if (i === 10) s.dispatchEvent(new PointerEvent("pointerup", { pointerId: 9, bubbles: true }));');
    const pressed = await watch(phone, 'i > 3 && M.m.phase === "play"', 'const s = document.querySelector(".m3-stage"); if (i === 0) s.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 9, bubbles: true }));');
    check('on a phone: "Hold to skip", a short press does nothing, held 0.8 s anywhere it skips to the kickoff; the pad hidden meanwhile', tapped.every(x => x.angle && x.skip.replace(/\s+/g, " ").trim() === "Hold to skip") && pressed.findIndex(x => !x.angle) >= 24 && pressed.findIndex(x => !x.angle) <= 36 && pressed.at(-1).phase === 'play',
      JSON.stringify({ skip: tapped[0].skip, endsAt: pressed.findIndex(x => !x.angle) }));
    check('on a phone REPLAY sits under the score bug, clear of it', tagAt.tag >= tagAt.bug + 4, JSON.stringify(tagAt));
    await phone.close();
    // A penalty scored in a match.
    await open(page);
    await page.evaluate(() => { const m = __m3d.m; Object.assign(m, { phase: 'stop', wait: 0.05, next: { kind: 'penalty', team: 0, x: 14, y: 0 }, owner: null, pass: null, shot: null }); });
    const pen = await watch(page, '!!M.goalReplay && !!document.querySelector(".m3-third.on")', 'const p = M.m.pen; if (p?.live && M.m.phase === "set") p.ask = true; if (p?.shot && !p.sent) { p.sent = 1; Object.assign(p.shot, { y: 1.9, z: 0.5, pace: 19 }); p.plan = null; }');
    check('a penalty scored in a match gets its replay, the lower third saying PENALTY', /^PENALTY \d+ BEHI FC \d+' SPEED \d+ km\/h DISTANCE \d+ m$/.test(pen.at(-1).third), pen.at(-1).third);
    // A shootout: no replay for its goals.
    await open(page);
    await page.evaluate(() => { __m3d.m.score = [1, 1]; __m3d.left = 0.01; });
    const so = await watch(page, 'M.m.so?.st.kicks.filter(k => k.result === "goal").length >= 2 && M.m.so.state === "after" && M.m.so.wait < 0.5', 'const p = M.m.pen; if (p?.live && p.team === 0 && M.m.phase === "set") p.ask = true;', 3600);
    check('a shootout: its goals get no replay, the shootout goes on', so.at(-1).phase !== 'over' && !so.some(x => x.angle || x.hold || x.skip), JSON.stringify({ last: so.at(-1).phase, frames: so.length, held: so.some(x => x.hold) }));
    // Full time while it is celebrated: the replay, then the end card instead of the kickoff.
    await open(page);
    await page.evaluate(() => { __m3d.m.score = [1, 0]; });
    await goal(page, { left: 1.5 });
    const ft = await watch(page, '!!document.querySelector(".m3-end")');
    check('full time while a goal is celebrated: its replay still plays, then the end card, no kickoff', ft.some(x => x.angle === 'net') && ft.at(-1).end && !ft.slice(ft.findIndex(x => x.angle)).some(x => x.phase === 'play'), JSON.stringify({ end: ft.at(-1).end, replayed: passes(ft) }));
    // In goal: a goal against, replayed; SPACE skips it and never dives.
    await open(page, 'keeper');
    await goal(page, { them: true });
    await watch(page, '!!M.goalReplay');
    await key(page, 'Space', true);
    const kept = await watch(page, 'i > 3 && M.m.phase === "play"');
    await key(page, 'Space', false);
    const dove = await page.evaluate(() => { for (let i = 0; i < 20; i++) __m3d.frame(1 / 30); return __m3d.m.squad[0].act?.kind || ''; });
    check('in goal: a goal against has its replay, SPACE held skips it and does not dive after', kept.findIndex(x => !x.angle) >= 24 && kept.at(-1).phase === 'play' && dove !== 'dive', JSON.stringify({ endsAt: kept.findIndex(x => !x.angle), dove }));
  }
  if (want('screens')) {
    // A goal's replay for each side: GOAL in the scorer's colour, then the wipe in that colour holds the replay back,
    // the camera still, until it covers the screen (0.4 s), and the camera cuts back in time then, out of sight;
    // skipped, it covers the screen again before the kickoff. The lower third labeled, the skip on its ring.
    const way = async (them = false) => {
      await open(page);
      await goal(page, { them });
      const all = await watch(page, '!!M.goalReplay && (window.__rn = (window.__rn || 0) + 1) > 50'), start = all.findIndex(x => x.angle);
      await key(page, 'Space', true);
      const out = await watch(page, 'i > 54');
      await key(page, 'Space', false);
      return { said: all.slice(0, start).find(x => x.say)?.say, into: all.slice(start), out };
    };
    const covered = x => !!x.way && Math.abs(x.way.x) <= 22;
    for (const them of [false, true]) {
      const { said, into, out } = await way(them);
      const held = into.findIndex(x => x.t !== into[0].t), cutAt = into[held], ends = out.findIndex(x => !x.angle), last = out[ends - 1];
      const [side, colour, c, third] = them ? ['the bots', 'rgb(255, 138, 61)', '#ff9a52', /^GOAL 9 BOTS \d+' ASSIST 11 SPEED 81 km\/h DISTANCE 3 m$/] : ['ours', 'rgb(62, 230, 196)', '#3ee6c4', /^GOAL 22 BEHI FC \d+' ASSIST 10 SPEED 81 km\/h DISTANCE 3 m$/];
      check(`a goal of ${side}: GOAL in its colour, then the wipe in that colour holds the replay back, the camera still, until the screen is covered, the camera cutting back in time only then, the lower third from that frame; skipped, covered again before the kickoff, then gone`,
        said?.text === 'GOAL' && said.colour === colour && Math.abs(held - 13) <= 1 && into.slice(0, held).every(x => !x.third && x.way && x.cam.join() === into[0].cam.join()) && covered(cutAt) && !!cutAt.third && cutAt.c === c
        && ends >= 24 && ends <= 36 && covered(last) && out.slice(ends).every(x => !x.third) && out.some((x, j) => j > ends && x.phase === 'play') && !out.at(-1).way,
        JSON.stringify({ said, held, cut: cutAt?.way, third: cutAt?.third, c: cutAt?.c, ends, last: last?.way, after: out.at(-1).way }));
      const skip = into.at(-1).skip.replace(/\s+/g, ' ').trim();
      check(`its lower third: the goal's facts, each labeled; the skip's words; the fill grows as SPACE is held`, third.test(into.at(-1).third) && skip === 'Hold SPACE to skip'
        && parseFloat(out[5].fill) > 0.1 && parseFloat(out[15].fill) > parseFloat(out[5].fill), JSON.stringify({ third: into.at(-1).third, skip, fill: out.slice(0, 20).map(x => x.fill) }));
    }
    // A penalty in a match that does not go in, saved and then missed: nothing says SAVED or MISSED (a shootout's kicks
    // do, in the shootout part).
    const pens = [];
    for (const [y, z, pace] of [[0, 0.4, 9], [4.5, 0.5, 19]]) {
      await open(page);
      pens.push(await page.evaluate(([y, z, pace]) => {
        const M = __m3d, m = M.m, said = new Set(), score = m.score.join();
        let pen = null, end = -1;
        Object.assign(m, { phase: 'stop', wait: 0.05, next: { kind: 'penalty', team: 0, x: 14, y: 0 }, owner: null, pass: null, shot: null });
        for (let i = 0; i < 900 && (end < 0 || i < end + 60); i++) {
          const p = m.pen;
          if (p) pen = p;
          if (p?.live && m.phase === 'set') p.ask = true;
          if (p?.shot && !p.sent) { p.sent = 1; Object.assign(p.shot, { y, z, pace }); p.plan = null; }
          M.frame(1 / 30);
          const f = document.querySelector('.m3-flash.on');
          if (f) said.add(f.textContent);
          if (end < 0 && pen?.result) end = i;
        }
        return { result: pen?.result || null, said: [...said], scored: m.score.join() !== score };
      }, [y, z, pace]));
    }
    check('a penalty in a match saved, then one missed: neither says SAVED or MISSED', pens[0].result === 'saved' && pens[1].result === 'missed' && pens.every(p => !p.scored && !p.said.some(t => /SAVED|MISSED/.test(t))), JSON.stringify(pens));
    // The loading screen, each mode, caught with the players' clips held back (the ground built, 30% of the way; the
    // save of the week's 24%), then let go. Watched from the page's first frame: nothing says Loading before it, the
    // bar never goes back and is full as it goes, and it is up at least 5 s.
    const held = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    held.on('pageerror', e => errs.push(e.message));
    await held.addInitScript(() => {
      const L = window.__ld = { loading: false, first: null, up: null, out: null, bar: [] };
      new MutationObserver(() => {
        const b = document.querySelector('.g-body');
        if (b && L.first === null) L.first = !!b.querySelector('.m3-load');
        if (b && !b.querySelector('.m3-load') && /\bLoading\b/.test(b.textContent)) L.loading = true;
        const l = document.querySelector('.m3-load');
        if (l && L.up === null) L.up = performance.now();
        if (l?.classList.contains('out') && L.out === null) { L.out = performance.now(); L.built = l.querySelector('.meter i')?.getAnimations()[0]?.startTime ?? null; }
      }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
      const tick = () => {
        const i = document.querySelector('.m3-load .meter i');
        if (i && L.out === null) { const t = getComputedStyle(i).transform; L.bar.push(t === 'none' ? 0 : new DOMMatrix(t).a); }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    let release = null, free = false;
    await held.route('**/assets/match_clips.json', async r => { if (!free) await new Promise(res => { release = res; }); await r.continue(); });
    const loads = [];
    for (const mode of ['team', 'keeper', 'replay']) {
      release = null;
      await held.goto(`${BASE}/dev/match3d.html?g=${mode === 'replay' ? 'replay' : `match-${mode}`}`, { waitUntil: 'load' });
      for (let i = 0; i < 400 && !release; i++) await held.waitForTimeout(25);
      await held.waitForTimeout(3000);
      const at = await held.evaluate(() => { const l = document.querySelector('.m3-load'), i = l.querySelector('.meter i'); return { text: l.innerText.replace(/\s+/g, ' ').trim(), bar: +new DOMMatrix(getComputedStyle(i).transform).a.toFixed(3) }; });
      release();
      await held.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
      await held.waitForTimeout(600);
      loads.push({ mode, ...at, ...(await held.evaluate(() => { const L = __ld; return { gone: !document.querySelector('.m3-load'), corner: getComputedStyle(document.querySelector('.m3-bug .row') || document.querySelector('.m3-rtag')).visibility, first: L.first, loading: L.loading, up: Math.round(L.out - L.up), back: L.bar.filter((v, k) => k && v < L.bar[k - 1] - 1e-3).length, full: L.bar.at(-1) }; })) });
    }
    const SAYS = {
      team: /^MATCH NIGHT NORMAL (22 )?BEHI FC White and purple VS (9 )?BOTS Night and orange TEAMS OUT WASD move J pass K shoot L cross$/,
      keeper: /^MATCH NIGHT NORMAL (1 )?BEHI FC Keeper kit VS (9 )?BOTS Night and orange TEAMS OUT WASD move SPACE save and dive J throw it out$/,
      replay: /^SAVE OF THE WEEK (1 )?BEHI FC Keeper kit VS (9 )?BOTS Night and orange TEAMS OUT SPACE pause and play Pick the speed/,
    };
    const bad = loads.filter(l => !SAYS[l.mode].test(l.text) || l.bar < 0.3 || l.bar > 0.75 || !l.gone || l.corner !== 'visible');
    check('the loading screen for each mode: MATCH NIGHT and the difficulty (SAVE OF THE WEEK for the save), both kits, the step, a controls tip; held back, the bar a little past the build but never full, and the step no further than the build; gone once built, the score bug or the save\'s tag left showing',
      !bad.length, JSON.stringify(bad.length ? bad : loads.map(l => `${l.mode} ${l.bar}`)));
    check('nothing says Loading before it: the loading screen is the game\'s first frame; held back it stays up until built, the bar never back and full as it goes',
      loads.every(l => l.first === true && !l.loading && l.up >= 3000 && !l.back && l.full > 0.999), JSON.stringify(loads.map(l => ({ mode: l.mode, first: l.first, loading: l.loading, up: l.up, back: l.back, full: l.full }))));
    // A quick load: the clips already here, built in a moment, the screen still up 5 s.
    free = true;
    const quick = [];
    for (const mode of ['team', 'replay']) {
      await held.goto(`${BASE}/dev/match3d.html?g=${mode === 'replay' ? 'replay' : `match-${mode}`}`, { waitUntil: 'load' });
      await held.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
      quick.push(await held.evaluate(() => { const L = __ld; return { up: Math.round(L.out - L.up), built: L.built === null ? null : Math.round(L.built - L.up), back: L.bar.filter((v, k) => k && v < L.bar[k - 1] - 1e-3).length, full: L.bar.at(-1), loading: L.loading }; }));
    }
    // Closed by its own rule (5 s up, or 0.6 s after the build: its last plan's start), so a busy machine's slow build is no failure.
    check('a quick load still shows the loading screen 5 s, closing then (or just after the build), its bar never back and full as it goes', quick.every(q => q.up >= 4950 && q.built !== null && q.up < Math.max(5000, q.built + 600) + 500 && !q.back && q.full > 0.999 && !q.loading), JSON.stringify(quick));
    await held.close();
    // On a phone: the halfway line and the centre circle round the VS, none across the whole screen.
    const lp = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    lp.on('pageerror', e => errs.push(e.message));
    await lp.goto(`${BASE}/dev/match3d.html?g=match-team`, { waitUntil: 'load' });
    await lp.waitForSelector('.m3-load .vs');
    await lp.waitForTimeout(1500);
    const marks = await lp.evaluate(() => {
      const l = document.querySelector('.m3-load'), vs = l.querySelector('.vs').getBoundingClientRect(), v = l.querySelector('.v').getBoundingClientRect();
      const ring = parseFloat(getComputedStyle(l.querySelector('.v'), '::before').width), kits = [...l.querySelectorAll('.side svg')].map(e => e.getBoundingClientRect());
      return { whole: [getComputedStyle(l, '::before').content, getComputedStyle(l, '::after').content], line: Math.round(vs.left + vs.width / 2), vs: Math.round(v.left + v.width / 2), mid: Math.round(innerWidth / 2),
        inRow: v.top > vs.top && v.bottom < vs.bottom, ring, room: Math.round(kits[1].left - kits[0].right) };
    });
    await lp.close();
    check('on a phone the loading screen\'s halfway line and centre circle are round the VS, between the kits, nothing across the whole screen', marks.whole.every(c => c === 'none') && Math.abs(marks.line - marks.vs) <= 1 && Math.abs(marks.vs - marks.mid) <= 1 && marks.inRow && marks.ring > 0 && marks.ring <= marks.room + 2, JSON.stringify(marks));
    // Closed while it loads: as its shaders are first built, and at moments in. Nothing complains afterwards.
    const closer = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const cerrs = [];
    closer.on('pageerror', e => cerrs.push(e.message));
    closer.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) cerrs.push(m.text().slice(0, 200)); });
    await closer.addInitScript(() => {
      const armed = location.search.includes('closeAtLink');
      for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
        const link = C.prototype.linkProgram;
        C.prototype.linkProgram = function (p) { if (armed && window.__m3d?.arena && !window.__closing) { window.__closing = true; setTimeout(() => window.__open.close()); } return link.call(this, p); };
      }
    });
    const closes = [];
    for (const at of ['link', 300, 1500, 3000, 4800]) {
      cerrs.length = 0;
      await closer.goto(`${BASE}/dev/match3d.html?g=match-team${at === 'link' ? '&closeAtLink' : ''}`, { waitUntil: 'load' });
      if (at === 'link') await closer.waitForFunction(() => window.__closing, null, { timeout: 60000 });
      else { await closer.waitForTimeout(at); await closer.evaluate(() => window.__open.close()); }
      await closer.waitForTimeout(2000);
      closes.push({ at, errs: [...cerrs], left: await closer.evaluate(() => !!document.querySelector('.g-overlay, .m3-load')) });
    }
    await closer.close();
    check('closed while it loads (as its shaders are built, and at 0.3, 1.5, 3 and 4.8 s): nothing left behind, no error', closes.every(c => !c.errs.length && !c.left), JSON.stringify(closes));
    // The TV menu: the matchup on one card, the difficulty, the three ways to play; on a phone the VS clear of the arrows.
    const menu = async view => {
      const p = await browser.newPage(view);
      p.on('pageerror', e => errs.push(e.message));
      await p.goto(`${BASE}/dev/match3d.html?g=tv&menu=a`, { waitUntil: 'load' });
      await p.waitForSelector('.tv-menu');
      const r = await p.evaluate(() => {
        const o = document.querySelector('.g-overlay'), w = innerWidth, root = document.querySelector('.tv-menu');
        const sideways = [...root.querySelectorAll('*')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.right > w + 1 || b.left < -1); }).length;
        const rows = [...root.querySelectorAll('[role="radiogroup"][aria-label$="kit"]')].map(g => ({ n: g.children.length, taken: g.querySelectorAll(':disabled').length, cls: g.firstElementChild.className }));
        const vs = root.querySelector('.tv-vs .v').getBoundingClientRect(), arrows = [...root.querySelectorAll('.arrow')].map(a => a.getBoundingClientRect());
        return { cls: root.className, fits: o.scrollHeight <= o.clientHeight + 1, sideways, rows, modes: [...root.querySelectorAll('.tv-mode h2')].map(e => e.textContent).join(), buttons: root.querySelectorAll('.tv-mode .g-main').length,
          clear: arrows.every(a => vs.top >= a.bottom + 4 || vs.bottom <= a.top - 4 || vs.left >= a.right + 4 || vs.right <= a.left - 4), below: Math.round(vs.top - Math.max(...arrows.map(a => a.bottom))) };
      });
      return { p, r };
    };
    const desk = await menu({ viewport: { width: 1280, height: 720 } }), phone = await menu({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const stepped = await phone.p.evaluate(async () => {
      const picked = () => document.querySelector('[aria-label="BEHI FC kit"] [aria-checked="true"]').getAttribute('aria-label');
      const out = [picked()];
      document.querySelector('[aria-label="Next BEHI FC kit"]').click(); out.push(picked());
      document.querySelector('[aria-label="Previous BEHI FC kit"]').click(); out.push(picked());
      return out;
    });
    await desk.p.close(); await phone.p.close();
    check('the TV menu: the matchup, the difficulty and the three ways to play on one screen on a computer and a phone; a kit stepped with the arrows skips one the bots rule out; the old ?menu switch does nothing',
      [desk, phone].every(({ r }) => r.cls === 'tv-menu' && r.fits && r.sideways === 0 && r.modes === 'Play the match,Play in goal,Save of the week' && r.buttons === 3 && r.rows.every(x => x.cls === 'dot' && x.n === 8 && x.taken >= 1))
      && stepped.join() === 'White and purple,Purple,White and purple', JSON.stringify({ desk: desk.r, phone: phone.r, stepped }));
    check('on a phone the VS sits below the arrows on its sides, clear of them', phone.r.clear && phone.r.below >= 4, JSON.stringify({ clear: phone.r.clear, below: phone.r.below }));
  }
  if (want('views')) {
    // Each scene stepped frame by frame, the camera followed: how far it moves and turns in a frame, whether it goes
    // into a goal anywhere but through its mouth or within 15 cm of a post or the bar, whether it stays in the
    // stadium, and how near it comes to anybody as drawn. A goal and its replay to the kickoff, a corner, a penalty I
    // keep (in, my goal's view, its replay; diving and standing), one parried back into play, and full time to the
    // shootout's second kick; on a computer and a phone.
    const SCENES = {
      goal: `const by = m.squad.find(q => q.team === 0 && q.num === 22), k = m.squad.find(q => q.team === 1 && q.role === 'keeper');
        Object.assign(by, { x: 17.6, y: -1.4, vx: 0, vy: 0 }); Object.assign(k, { y: 2.4, cool: 1 });
        Object.assign(m, { phase: 'play', set: null, next: null, pen: null, toShow: [], wait: 0, owner: null, last: by, kick: { by, x: 17.8, y: -1.3, speed: 22, at: m.clock }, shot: { team: 0, by, t: 0 } });
        Object.assign(m.ball, { x: 18.4, y: -1.3, z: 0.4, vx: 11, vy: 0.3, vz: 0.6, wx: 0, wy: 0, wz: 0 });
        return { until: i => i > 150 && m.phase === 'play' && !M.goalReplay, each: () => {} };`,
      corner: `const d = m.squad.find(q => q.team === 1 && q.num === 3); Object.assign(d, { x: 13.6, y: 6.2, cool: 4 });
        Object.assign(m, { phase: 'play', set: null, next: null, pen: null, toShow: [], wait: 0, owner: null, last: d });
        Object.assign(m.ball, { x: 14.6, y: 6.6, z: 0.11, vx: 4.6, vy: 0.2, vz: 0 });
        return { until: i => i > 140, each: () => {} };`,
      kept: `Object.assign(m.ball, { x: -15.5, y: 3, z: 0.11, vx: 0, vy: 0, vz: 0 }); Object.assign(m, { phase: 'stop', wait: 1, next: { kind: 'penalty', team: 1, x: -14, y: 0 }, owner: null, pass: null, shot: null });
        let dove = 0; const k = (c, d) => dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
        return { until: i => dove && i > 200 && m.phase === 'play' && !m.pen && !M.goalReplay, each: () => { const p = m.pen; if (p?.shot && !dove) { dove = p.shot.y > p.keeper.y ? 'KeyA' : 'KeyD'; k(dove, 1); k('Space', 1); k('Space'); } if (p?.result) k(dove); } };`,
      // The same, but it goes in low beside the post and I dive toward it: a dive is always its full length, so I end up
      // past it, between it and the post, as one of us fetches it.
      keptToward: `Object.assign(m.ball, { x: -15.5, y: 3, z: 0.11, vx: 0, vy: 0, vz: 0 }); Object.assign(m, { phase: 'stop', wait: 1, next: { kind: 'penalty', team: 1, x: -14, y: 0 }, owner: null, pass: null, shot: null });
        let dove = 0; const k = (c, d) => dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
        return { until: i => dove && i > 200 && m.phase === 'play' && !m.pen && !M.goalReplay, each: () => { const p = m.pen; if (p?.shot && !dove) { Object.assign(p.shot, { y: -1.1, z: 1.3, pace: 24 }); p.plan = null; dove = p.shot.y > p.keeper.y ? 'KeyD' : 'KeyA'; k(dove, 1); k('Space', 1); k('Space'); } if (p?.result) k(dove); } };`,
      // The same, but it goes in a step off the middle and I dive the wrong way, to lie by the other post: my goal's view
      // stands past the ball, and one of ours comes in for it, takes it and carries it out.
      keptMiddle: `Object.assign(m.ball, { x: -15.5, y: 3, z: 0.11, vx: 0, vy: 0, vz: 0 }); Object.assign(m, { phase: 'stop', wait: 1, next: { kind: 'penalty', team: 1, x: -14, y: 0 }, owner: null, pass: null, shot: null });
        let dove = 0; const k = (c, d) => dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c }));
        return { until: i => dove && i > 200 && m.phase === 'play' && !m.pen && !M.goalReplay, each: () => { const p = m.pen; if (p?.shot && !dove) { Object.assign(p.shot, { y: 0.7, z: 1.6, pace: 24 }); p.plan = null; dove = 'KeyA'; k(dove, 1); k('Space', 1); k('Space'); } if (p?.result) k(dove); } };`,
      // The same, but I stay in the middle and it goes in beside me.
      keptStill: `Object.assign(m.ball, { x: -15.5, y: 3, z: 0.11, vx: 0, vy: 0, vz: 0 }); Object.assign(m, { phase: 'stop', wait: 1, next: { kind: 'penalty', team: 1, x: -14, y: 0 }, owner: null, pass: null, shot: null });
        let sent = 0;
        return { until: i => sent && i > 200 && m.phase === 'play' && !m.pen && !M.goalReplay, each: i => { const p = m.pen; if (p?.shot && !sent) { sent = i; Object.assign(p.shot, { y: 1.6, z: 0.5, pace: 24 }); p.plan = null; } } };`,
      rebound: `Object.assign(m, { phase: 'stop', wait: 0.05, next: { kind: 'penalty', team: 1, x: -14, y: 0 }, owner: null, pass: null, shot: null });
        let sent = 0;
        return { until: i => sent && m.phase === 'play' && !m.pen && i > sent + 45, each: i => { const p = m.pen; if (p?.shot && !sent) { sent = i; Object.assign(p.shot, { y: 0, z: 1, pace: 24 }); p.plan = null; } } };`,
      shootout: `M.auto = true; m.score = [1, 1]; M.left = 0.01;
        return { until: () => m.so?.st.kicks.length >= 2 && m.so.state === 'kick' && m.pen?.atMark, each: () => {} };`,
    };
    const run = (p, name, mode = 'team') => p.evaluate(async ([code, mode, LIT]) => {
      const THREE = await import('three'), { GOAL_W, GOAL_H, netDepth } = await import('/src/games/pure/ball.js'), { HALF } = await import('/src/games/pure/football.js');
      const M = __m3d, m = M.m; M.pause(); let s = 7; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      M.auto = true; for (let i = 0; i < 180; i++) M.frame(1 / 30); M.auto = mode === 'auto';
      const scene = new Function('M', 'm', code)(M, m), cam = M.camera, dir = new THREE.Vector3(), out = { frames: 0, jump: 0, turn: 0, worst: '', box: [], post: 9, out: [], lit: Infinity, litAt: '', body: 9, bodyAt: '', cuts: 0 }, lit = new Function(`return ${LIT}`)();
      // The replay's wipe covering the screen: the camera may cut straight to its next place there, out of sight.
      const covered = () => { const w = document.querySelector('.m3-lead.show'); return !!w && Math.abs(parseFloat(w.style.getPropertyValue('--x'))) <= 22; };
      // The camera's gap to each body as drawn: to a line up its middle, pelvis to the top of the head, less 20 cm round it.
      const figs = [...M.players(), ...M.officials()], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      const gap = q => { let best = 9; for (const f of figs) { if (!f.root.visible) continue; f.bones.pelvis.getWorldPosition(a); f.bones.Head.getWorldPosition(b).y += 0.12; const ab = c.copy(b).sub(a), t = Math.max(0, Math.min(1, q.clone().sub(a).dot(ab) / ab.lengthSq())); best = Math.min(best, q.distanceTo(a.clone().addScaledVector(ab, t)) - 0.2); } return best; };
      const inside = q => { const d = Math.abs(q.x) - HALF; return d > 0 && d < netDepth(Math.min(GOAL_H, Math.max(0, q.y))) && Math.abs(q.z) < GOAL_W / 2 && q.y < GOAL_H; };
      const near = q => { let best = 9; for (const sx of [-1, 1]) { const gx = sx * HALF; for (const sz of [-1, 1]) best = Math.min(best, Math.hypot(q.x - gx, q.z - sz * GOAL_W / 2) + Math.max(0, q.y - GOAL_H)); best = Math.min(best, Math.hypot(q.x - gx, q.y - GOAL_H) + Math.max(0, Math.abs(q.z) - GOAL_W / 2)); } return best; };
      let prev = null, pdir = null;
      for (let i = 0; i < 2400; i++) {
        scene.each(i); M.frame(1 / 30); out.frames++;
        { const l = lit(); if (l < out.lit) { out.lit = l; out.litAt = `frame ${i} ${m.phase} ${M.goalReplay?.angle || ''}`; } }
        const pos = cam.position.clone(); cam.getWorldDirection(dir);
        if (prev && covered()) { if (pos.distanceTo(prev) > 3 || dir.angleTo(pdir) > THREE.MathUtils.degToRad(25)) out.cuts++; }
        else if (prev) {
          const j = pos.distanceTo(prev), t = THREE.MathUtils.radToDeg(dir.angleTo(pdir));
          if (j > out.jump) out.jump = +j.toFixed(2);
          if (t > out.turn) { out.turn = +t.toFixed(1); out.worst = `frame ${i} ${m.phase} ${M.goalReplay?.angle || ''}`; }
          for (let k = 1; k <= 10; k++) {
            const a = prev.clone().lerp(pos, (k - 1) / 10), b = prev.clone().lerp(pos, k / 10), ia = inside(a), ib = inside(b);
            out.post = Math.min(out.post, +near(b).toFixed(3));
            if (ia !== ib) { const o = ia ? b : a; if (!(Math.abs(o.x) < HALF && Math.abs(o.z) < GOAL_W / 2 - 0.1 && o.y < GOAL_H - 0.1)) out.box.push(`frame ${i} at ${[o.x, o.y, o.z].map(v => v.toFixed(2))}`); }
          }
        }
        if (Math.abs(pos.x) > 26 || pos.z > 28 || pos.z < -18 || pos.y < 0.4 || pos.y > 16) out.out.push(`frame ${i} ${[pos.x, pos.y, pos.z].map(v => v.toFixed(1))}`);
        const g = gap(pos); if (g < out.body) { out.body = +g.toFixed(2); out.bodyAt = `frame ${i} ${m.phase} ${M.goalReplay?.angle || ''}`; }
        prev = pos; pdir = dir.clone();
        if (scene.until(i)) break;
      }
      return out;
    }, [SCENES[name], mode, LIT]);
    const open = async (p, mode = 'team') => {
      await p.goto(`${BASE}/dev/match3d.html?g=match-${mode}&still`, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
    };
    const res = {};
    for (const name of Object.keys(SCENES)) { await open(page); res[name] = await run(page, name); }
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await phone.addInitScript(STILL);
    phone.on('pageerror', e => errs.push(e.message));
    await open(phone); res.phoneKept = await run(phone, 'kept'); await open(phone); res.phoneKeptStill = await run(phone, 'keptStill');
    await phone.close();
    await open(page, 'keeper'); res.keeperGoal = await run(page, 'goal');
    const bad = Object.entries(res).filter(([, r]) => r.lit <= BLACK || r.jump > 3 || r.turn > 25 || r.box.length || r.post < 0.15 || r.out.length || r.body < BODY_GAP);
    check(`every view change glides (a goal and its replay, a corner, a penalty kept diving and standing, one parried, full time to the shootout; a phone; in goal): no black, no jump (3 m or 25 degrees in a frame) but the straight cut under the replay's wipe, never into a goal but by its mouth or near a post or the bar, never out of the stadium, never within ${BODY_GAP * 100} cm of anybody`,
      !bad.length && Object.values(res).every(r => r.frames > 100), JSON.stringify(Object.fromEntries(Object.entries(res).map(([k, r]) => [k, { frames: r.frames, jump: r.jump, turn: r.turn, worst: r.worst, cuts: r.cuts, post: r.post, body: r.body, bodyAt: r.bodyAt, box: r.box.slice(0, 2), out: r.out.slice(0, 2), lit: r.lit, litAt: r.litAt }]))));
    // My goal's view after a penalty I kept, from many starts in one page each (drawing left off; each start follows the
    // ones before it in the page, so a start's number depends on the run order), diving away from it, diving toward it,
    // and diving away from one a step off the middle: every start whose penalty goes in reaches my goal's view (stands in
    // it a second at least), and at least STARTS_IN of each 40 go in (one saved or missed goes back into play, with no
    // view to reach; those are listed); the camera never comes within BODY_GAP of anybody (the keeper crossing the goal or
    // fetching the ball, one of ours walking in for it), and standing there it never moves faster in a frame than it did
    // gliding in.
    const STARTS_IN = 36;
    const starts = {};
    for (const name of ['kept', 'keptToward', 'keptMiddle']) {
      await open(page);
      starts[name] = await page.evaluate(async ([code, n]) => {
        const THREE = await import('three'), { PEN_HOLD } = await import('/src/games/pure/football.js'), { inGoal } = await import('/src/games/pure/glide.js'), M = __m3d, m = M.m, R = M.arena.renderer, draw = R.render, figs = [...M.players(), ...M.officials()];
        const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), worst = { gap: 9, reached: 0, step: 0, pace: 9, skipped: [] }, prev = new THREE.Vector3();
        R.render = () => {};
        for (let seed = 1; seed <= n; seed++) {
          M.restart(); let s = seed; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
          M.auto = true; for (let i = 0; i < 180; i++) M.frame(1 / 30); M.auto = false;
          const scene = new Function('M', 'm', code)(M, m);
          let keep = 0, inside = 0, glided = 0, step = 0, result = null, frames = 0;
          for (let i = 0; i < 2400; i++) {
            scene.each(i);
            const was = m.pen;
            M.frame(1 / 30); frames = i + 1;
            if ((m.pen || was)?.result) result = (m.pen || was).result;
            const q = M.camera.position, p = m.pen, since = p?.end != null ? m.clock - p.end : -1, move = i ? q.distanceTo(prev) : 0;
            prev.copy(q);
            if (p?.result && p.team === 1 && m.phase === 'goal' && since >= PEN_HOLD && since < PEN_HOLD + 2.8) { keep++; if (M.gliding) glided = Math.max(glided, move); else { if (inGoal(q, 0.7)) inside++; if (keep > 2) step = Math.max(step, move); } }
            figs.forEach((f, j) => {
              if (!f.root.visible) return;
              f.bones.pelvis.getWorldPosition(a); f.bones.Head.getWorldPosition(b).y += 0.12;
              const ab = c.copy(b).sub(a), t = Math.max(0, Math.min(1, q.clone().sub(a).dot(ab) / ab.lengthSq())), g = q.distanceTo(a.clone().addScaledVector(ab, t)) - 0.2;
              if (g < worst.gap) Object.assign(worst, { gap: +g.toFixed(2), seed, frame: i, phase: m.phase, body: j });
            });
            if (scene.until(i)) break;
          }
          if (inside > 30) { worst.reached++; worst.step = Math.max(worst.step, +step.toFixed(3)); worst.pace = Math.min(worst.pace, +glided.toFixed(3)); } else worst.skipped.push({ seed, result, keep, inside, frames });
          for (const k of ['KeyA', 'KeyD', 'Space']) dispatchEvent(new KeyboardEvent('keyup', { code: k }));
        }
        R.render = draw;
        return worst;
      }, [SCENES[name], 40]);
    }
    check(`my goal's view after a penalty I kept, from 40 starts each diving away from it, toward it, and away from one a step off the middle (start numbers depend on the run order): every one that goes in reaches it, at least ${STARTS_IN} of each 40 do, never within ${BODY_GAP * 100} cm of anybody (the keeper too), and standing there never faster in a frame than gliding in`, Object.values(starts).every(s => s.gap >= BODY_GAP && s.reached >= STARTS_IN && s.skipped.every(k => k.result && k.result !== 'goal') && s.step < s.pace), JSON.stringify(starts));
  }
  if (want('shootout')) {
    // Full time level: the shootout, played out by the bots. Each kick at the home end with the other side's keeper in
    // that goal, a dot a kick on the tracker, the toss saying who kicks first, and at the end the winners celebrating
    // round their hero, the losers in their own ways, the camera on the winners, then the losers, and the end card.
    await page.goto(`${BASE}/dev/match3d.html?g=match-team`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
    const r = await page.evaluate(() => {
      const M = __m3d; let seed = 21; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      M.pause(); M.auto = true; M.m.score = [1, 1]; M.left = 0.01;
      M.frame(1 / 30);
      const out = { flash: document.querySelector('.m3-flash').textContent, so: !!M.m.so, at: [], keepers: [], end: null, toss: null, moves: {}, kicks: [] };
      let last = null;
      for (let i = 0; i < 9000 && !document.querySelector('.m3-end'); i++) {
        M.frame(1 / 30);
        const m = M.m, pen = m.pen;
        const t = document.querySelector('.m3-toss.on'), fl = document.querySelector('.m3-flash.on');
        // Each kick's call, as it is decided.
        if (pen) last = pen;
        if (m.so && m.so.st.kicks.length > out.kicks.length) out.kicks.push({ team: last?.team, result: last?.result, text: fl?.textContent, colour: fl && getComputedStyle(fl).color });
        if (t && !out.toss) out.toss = { text: t.lastChild.textContent, first: m.so.first, kicks: m.so.st.kicks.length, plate: getComputedStyle(t).backgroundColor };
        if (fl && /WIN$/.test(fl.textContent) && !out.result) out.result = { text: fl.textContent, plate: fl.classList.contains('plate') && getComputedStyle(fl).backgroundColor };
        if (m.so?.state === 'done') for (const p of m.players) if (p.act) (out.moves[p.team === m.so.winner ? 'won' : 'lost'] ||= new Set()).add(p.act.kind);
        if (m.so?.state === 'done' && m.so.wait > 9 && m.so.wait < 9.2 && !out.early) out.early = +M.camera.position.y.toFixed(1);
        if (m.so?.state === 'done' && m.so.wait > 4 && m.so.wait < 4.2 && !out.mid) { const c = M.camera.position; out.mid = { cam: [c.x, -c.z].map(v => +v.toFixed(1)), hero: [m.so.hero.x, m.so.hero.y].map(v => +v.toFixed(1)) }; }
        if (pen && pen.kickAt !== null && m.so?.state === 'flight' && !out.at.includes(pen)) { out.at.push(pen); out.keepers.push({ team: pen.keeper.team, kickTeam: pen.team, x: +pen.keeper.x.toFixed(2), goal: pen.goal }); }
        if (m.so?.state === 'done' && m.so.wait < 1 && !out.end) {
          const c = M.camera.position;
          out.end = { winner: m.so.winner, acts: m.players.map(p => `${p.team}:${p.act?.kind || '-'}`), dots: document.querySelectorAll('.m3-so i.goal, .m3-so i.miss').length, kicks: m.so.st.kicks.length, cam: [c.x, c.y, -c.z].map(v => +v.toFixed(1)) };
        }
      }
      out.card = document.querySelector('.m3-end h4')?.textContent;
      out.stats = [...document.querySelectorAll('.m3-end .stats div')].map(d => d.textContent);
      out.at = out.at.length; out.moves = Object.fromEntries(Object.entries(out.moves).map(([k, v]) => [k, [...v]]));
      return out;
    });
    const k = r.keepers;
    check('full time level: PENALTIES, then every kick at the home end with the other side\'s keeper on that line', r.flash === 'PENALTIES' && r.so && k.length >= 6 && k.every(q => q.goal === 20 && q.team !== q.kickTeam && Math.abs(q.x - 19.65) < 0.15), JSON.stringify(k));
    check('the toss before the first kick says who kicks first, on its dark plate', !!r.toss && r.toss.kicks === 0 && r.toss.text === `${r.toss.first === 'you' ? 'BEHI FC' : 'BOTS'} KICK FIRST` && /rgba\(10, 13, 20/.test(r.toss.plate), JSON.stringify(r.toss));
    check('the result flashes on its dark plate, clear of the boards', !!r.result && /rgba\(10, 13, 20/.test(r.result.plate || ''), JSON.stringify(r.result));
    check('the tracker shows every kick; at the end the winners celebrate round their hero in at least three ways, the losers in at least three of their own, the camera wide as the winners run in, then on them, then the losers', !!r.end && r.end.dots === r.end.kicks
      && r.moves.won?.length >= 3 && r.moves.won.every(k => ['cheer', 'fist', 'wave', 'clap'].includes(k)) && r.moves.lost?.length >= 3 && r.moves.lost.every(k => ['kneel', 'hands', 'hips', 'dejected'].includes(k))
      && r.early > 9 && !!r.mid && Math.abs(r.mid.cam[0] - r.mid.hero[0]) < 3 && r.end.cam[0] < 10, JSON.stringify({ end: r.end, moves: r.moves, early: r.early, mid: r.mid }));
    check('each kick says GOAL, SAVED or MISSED as it is decided, a goal just GOAL in the scorer\'s colour (the bots\' orange), one not in in the other\'s; at least one not in',
      r.kicks.length === r.end?.kicks && r.kicks.some(k => k.result !== 'goal') && r.kicks.every(k => k.text === { goal: 'GOAL', saved: 'SAVED', missed: 'MISSED' }[k.result]
        && k.colour === ((k.result === 'goal') === (k.team === 1) ? 'rgb(255, 138, 61)' : 'rgb(62, 230, 196)')), JSON.stringify(r.kicks));
    check('and the end card names the winners and the penalties', /^(BEHI|BOTS) WIN \d+-\d+ ON PENALTIES$/.test(r.card || '') && r.card.startsWith(r.end.winner ? 'BOTS' : 'BEHI'), r.card);
    check('its numbers are the match\'s: no shootout kick counted as a shot', r.stats.join() === '0GOALS,0SHOTS,0PASSES,0TACKLES', r.stats.join());
    // The toss either way (its draw at full time forced to each side): the flash names that side in its colour, the coin
    // lands on its face, and that side takes the first kick, the first dot on its row of the tracker.
    const tosses = [];
    for (const draw of [0.1, 0.9]) {
      await page.goto(`${BASE}/dev/match3d.html?g=match-team`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
      tosses.push(await page.evaluate(draw => {
        const M = __m3d; let seed = 5; const lcg = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        M.pause(); M.auto = true; M.m.score = [1, 1]; M.left = 0.01;
        Math.random = () => draw; M.frame(1 / 30); Math.random = lcg;
        const out = { draw, first: M.m.so?.first };
        for (let i = 0; i < 3000 && !M.m.so.st.kicks.length; i++) {
          M.frame(1 / 30);
          const t = document.querySelector('.m3-toss.on');
          if (t && !out.text) Object.assign(out, { text: t.lastChild.textContent, colour: getComputedStyle(t.lastChild).color, end: t.style.getPropertyValue('--end') });
        }
        out.kick = M.m.so.st.kicks[0]?.by;
        out.rows = [...document.querySelectorAll('.m3-so .dots')].map(d => d.querySelectorAll('i.goal, i.miss').length);
        return out;
      }, draw));
    }
    const [behi, bots] = tosses;
    check('the toss falls either way: BEHI FC KICK FIRST or BOTS KICK FIRST in that side\'s colour, the coin on its face, and that side takes the first kick, its row on the tracker the first filled', behi.first === 'you' && behi.text === 'BEHI FC KICK FIRST' && behi.colour === 'rgb(62, 230, 196)' && behi.end === '1080deg' && behi.kick === 'you' && behi.rows.join() === '1,0'
      && bots.first === 'them' && bots.text === 'BOTS KICK FIRST' && bots.colour === 'rgb(255, 154, 82)' && bots.end === '1260deg' && bots.kick === 'them' && bots.rows.join() === '0,1', JSON.stringify(tosses));
  }
  check('no errors in the page', !errs.length, errs.slice(0, 3).join(' | '));
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
