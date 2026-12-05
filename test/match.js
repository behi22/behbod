// The 3D match in a real Chrome: every player on the grass, never in it or above it. Each move is swept frame by frame
// on an outfield player and on a keeper, then whole matches are played by the bots; every few frames the lowest point
// of every player (every vertex of the body and the head, skinned as drawn) is read. Standing, running, lying, sliding
// or getting up it must be within 3 mm of the grass; in a jump or a dive's flight it may be above it but never below;
// and the correction that holds the body to the grass never jumps by more than 4 cm in a sixtieth of a second outside
// a jump or a dive (no pops); landings are the body meeting the grass and are left to stop it.
// Then the controls: on the whole team J switches player when we do not have the ball (and passes when I do), Space
// does nothing, the phone's button says which; my head is on our keeper in goal and on our 22 on the whole team; and in
// goal the low broadcast camera keeps me in view, on a computer and on a phone.
//   LOFT_URL=http://127.0.0.1:8852 node test/match.js [parts]   parts: moves, matches, controls (all by default)
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const ONLY = process.argv[2] || 'moves,matches,controls';
const want = part => ONLY.split(',').includes(part);
const SINK = 0.003, FLOAT = 0.003, POP = 0.04;
let fails = 0;
const check = (name, ok, detail = '') => { if (!ok) fails++; console.log(`${name}${detail ? ': ' + detail : ''} ${ok ? 'PASS' : 'FAIL'}`); };

(async () => {
  const browser = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  await page.goto(`${BASE}/dev/match3d.html?g=match-team`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__m3d && window.__m3d.ready, null, { timeout: 120000 });
  await page.evaluate(() => __m3d.pause());

  if (want('moves')) {
    // Every move from its start to its end and a little after, a sixtieth of a second at a time, for each kind of player.
    const r = await page.evaluate(async () => {
      const { airborne } = await import('/src/games/footballers.js');
      const M = __m3d, fs = M.players(), out = [];
      const moves = [['pass', 0.42], ['shoot', 0.62], ['cross', 0.6], ['tackle', 0.48], ['header', 0.5], ['slide', 1.25], ['throw', 0.9], ['punt', 0.8],
        ['dive', 1.5, 1, false], ['dive', 1.5, -1, false], ['dive', 1.5, 1, true], ['dive', 1.5, -1, true]];
      for (const who of [3, 0, 8, 5]) {
        const f = fs[who], keeperP = who === 0 || who === 5;
        for (const [kind, dur, side, high] of moves) {
          const keeperMove = ['dive', 'throw', 'punt'].includes(kind), outfieldMove = ['cross', 'tackle', 'header', 'slide'].includes(kind);
          if ((keeperP && outfieldMove) || (!keeperP && keeperMove)) continue;
          const p = { x: 0, y: 0, vx: 0, vy: 0, face: 0, team: who < 5 ? 0 : 1, role: keeperP ? 'keeper' : 'fwd', act: null };
          for (let i = 0; i < 20; i++) f.update(p, 1 / 60);
          p.act = { kind, t: 0, dur, side: side || 1, high: !!high };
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
          out.push({ who, kind: kind + (kind === 'dive' ? (high ? ' high' : ' low') + (side > 0 ? ' left' : ' right') : ''), sink: worstSink, float: worstFloat, pop, maxAir, lyingHips });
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
    });
    for (const x of r) check(`player ${x.who} ${x.kind}: on the grass`, x.sink >= -SINK && x.float <= FLOAT && x.pop <= POP && (!x.lyingHips || x.lyingHips < 0.32), `lowest ${(x.sink * 1000).toFixed(1)} mm, highest while grounded ${(x.float * 1000).toFixed(1)} mm, correction moved at most ${(x.pop * 100).toFixed(1)} cm in a frame${x.maxAir ? `, up to ${(x.maxAir * 100).toFixed(0)} cm in the air` : ''}${x.lyingHips ? `, hips ${(x.lyingHips * 100).toFixed(0)} cm up lying down` : ''}`);
  }

  if (want('matches')) {
    // Whole matches between the bots, every fourth frame read for all ten players.
    const r = await page.evaluate(async () => {
      const { airborne } = await import('/src/games/footballers.js');
      const M = __m3d, fs = M.players();
      let seed = 77; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const res = { frames: 0, reads: 0, sink: 0, float: 0, pop: 0, popAt: '', worst: '', moves: {} };
      for (let game = 0; game < 2; game++) {
        M.restart(); M.auto = true; M.left = 9999;
        const prev = fs.map(f => f.lift), wasAir = fs.map(() => false);
        for (let i = 0; i < 180 * 30; i++) {
          M.frame(1 / 30); res.frames++;
          const ps = M.m.players;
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
    phone.on('pageerror', e => errs.push(e.message));
    const pxs = await inView(phone);
    check('and on a phone held upright', pxs.every(x => x > -0.97 && x < 0.97), JSON.stringify(pxs));
    await phone.close();
  }
  check('no errors in the page', !errs.length, errs.slice(0, 3).join(' | '));
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
