// Every seat in the house: sit down, and check the hips land on the seat's spot and the feet rest where the style puts
// them (on the floor for most; the stool's footrest, the window seat's cushion, hanging over the egg chair's lip, the
// toes down from the studio's sofa), and that he is on the seat, not in it. Then stand back up. A screenshot of each seat goes to the out folder.
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet'), inSeat = require('./inseat');
const OUT = process.argv[2] || 'test-output';
require('fs').mkdirSync(OUT, { recursive: true });
const URL = (process.env.LOFT_URL || 'http://127.0.0.1:8810') + '/?auto&q=medium';
const b2t = (x, y, z) => ({ x, y: z, z: -y });
// Where the feet should be, above the floor the seat stands on (metres), for styles whose feet are not flat on the
// floor: on a footrest or a cushion, or toes down from a seat the shins cannot reach the floor from.
// How deep his clothes may go into each style's seat, in millimetres: a cushion and a bean bag give, a board does not.
const DEEP = { couch: 18, lounge: 18, sofa: 20, club: 66, low: 90, cross: 54, egg: 32, bench: 25, recline: 14, nook: 5, piano: 32, stool: 34, read_chair: 66 };
const FEET_UP = { stool: 0.30, egg: 0.17, nook: 0.53, sofa: 0.065, club: 0.07 };

(async () => {
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1100, height: 700 } });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL);
  await p.waitForFunction(() => window.__loft, null, { timeout: 120000 });
  await p.waitForTimeout(1500);
  const seats = await p.evaluate(() => __loft.meta.interact.filter(i => i.seat).map(i => ({ id: i.id, kind: i.kind, at: i.at, seat: i.seat, face: i.face })));
  let fails = 0;
  for (const s of seats) {
    await p.evaluate(q => { __loft.pos.set(q.x, q.y + 0.05, q.z); }, b2t(...s.at));
    await p.waitForTimeout(500);
    await p.evaluate(id => __loft.act(id), s.id);
    // To the piano he comes in from the bench's end.
    const slow = s.kind === 'piano';
    await p.waitForTimeout(slow ? 5500 : 2200);
    const r = await p.evaluate(([seat, at]) => {
      const L = __loft, w = n => L.me.bones[n].getWorldPosition(new L.me.root.position.constructor());
      const hip = w('pelvis'), fl = w('foot_l'), fr = w('foot_r');
      const target = { x: seat[0], y: seat[2], z: -seat[1] };
      return { mode: L.mode, hipOff: Math.hypot(hip.x - target.x, hip.y - target.y, hip.z - target.z), feet: Math.min(fl.y, fr.y) - at[2] };
    }, [s.seat, s.at]);
    // At the piano the view is through his own eyes, and he is hidden.
    const deep = await p.evaluate(`__loft.me.root.visible = true; (${inSeat})()`), most = Math.max(0, ...['body', 'legs'].map(k => deep[k]?.mm || 0));
    await p.screenshot({ path: `${OUT}/seat-${s.id}.png` });
    await p.keyboard.press('Escape');
    await p.waitForTimeout(slow ? 4000 : 1400);
    const after = await p.evaluate(() => __loft.mode);
    // The ankle joint sits about 7 cm above the sole.
    const feetWant = (FEET_UP[s.kind] || 0) + 0.07, feetOff = Math.abs(r.feet - feetWant);
    const ok = r.mode === 'sit' && r.hipOff < 0.04 && feetOff < 0.06 && deep.tris > 100 && deep.tested.body > 50 && deep.tested.legs > 50 && most <= (DEEP[s.id] || DEEP[s.kind]) && after === 'walk';
    if (!ok) fails++;
    console.log(`${s.id.padEnd(15)} ${String(s.kind).padEnd(8)} hips off ${(r.hipOff * 100).toFixed(1)} cm, ankles ${(r.feet * 100).toFixed(0)} cm up (want ${(feetWant * 100).toFixed(0)}), ${most} mm into the seat | then ${after} ${ok ? 'PASS' : 'FAIL'}`);
  }
  console.log(`seats: ${seats.length - fails} of ${seats.length} pass | errors ${errs.length ? errs.join(' | ') : 'none'}`);
  await b.close();
})().catch(e => { console.error('FAILED', e.message); process.exit(1); });
