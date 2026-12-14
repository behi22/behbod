// The room holds still behind everything that covers it: every panel but the 3D printer's (the story book, the about
// board, the guestbook, the mailbox, the Shahnameh reader, the projects, my games), the chess plaque's card, the board
// games, the arcade and its two games, the TV's menu and each of its three modes (the match, in goal, the save of the
// week), the screening corner. Held means no frame of the house drawn and no draw call on its canvas; each time it
// closes the room draws again. Under a panel the prompt lets go; under the story book and the about board a new window
// size draws the room again once and then it holds still. The printer's panel keeps the room live (you watch it print).
// In Chrome.
//   LOFT_URL=http://127.0.0.1:8851 node test/holds.js
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const BASE = process.env.LOFT_URL || 'http://127.0.0.1:8810';
const CHROME = { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] };

const rows = [];
const check = (name, ok, detail = '') => rows.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' (' + detail + ')' : ''}`);
const until = (p, f, arg, ms = 20000) => p.waitForFunction(f, arg, { timeout: ms }).then(() => true, () => false);

// Draw calls on the house's own canvas, counted from the first script on.
function spy() {
  window.__draws = 0;
  for (const P of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype]) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const f = P[k];
    if (f) P[k] = function () { if (this.canvas?.id === 'view') window.__draws++; return f.apply(this, arguments); };
  }
}
// The house's frames (its camera) and its draw calls over a second.
const drawn = p => p.evaluate(() => new Promise(r => {
  const R = __loft.renderer, draw = R.render, d0 = __draws;
  let n = 0;
  R.render = function (s, c) { if (c === __loft.camera) n++; return draw.apply(this, arguments); };
  setTimeout(() => { R.render = draw; r({ frames: n, calls: __draws - d0 }); }, 1000);
}));
// As when E is pressed beside it: the prompt is up as it opens, in the same moment.
const act = (p, id) => p.evaluate(id => { document.getElementById('prompt').classList.add('on'); __loft.act(id); }, id);
const tvMode = async (p, k) => {
  await act(p, 'tv');
  await until(p, () => !!document.querySelector('.g-overlay .tv-modes .g-main'));
  await p.evaluate(k => document.querySelectorAll('.tv-modes .g-main')[k].click(), k);
  return until(p, () => !!window.__m3d?.ready, null, 90000);
};
const arcade = async (p, k, title) => {
  await act(p, 'arcade');
  await until(p, () => !!document.querySelector('.g-overlay .g-menu .g-main'));
  await p.evaluate(k => document.querySelectorAll('.g-overlay .g-main')[k].click(), k);
  return until(p, t => document.querySelector('.g-title')?.textContent === t, title);
};
const panel = sel => async (p, id) => { await act(p, id); return until(p, s => !!document.querySelector(s), sel); };
// The colour of a strip down the left of the screen, where the room shows through what covers it.
const tint = async p => {
  const png = await p.screenshot({ clip: { x: 0, y: 200, width: 30, height: 300 } });
  return p.evaluate(async b64 => {
    const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), g = c.getContext('2d');
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, im.width, im.height).data, s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; }
    return s.map(v => Math.round(v / (d.length / 4)));
  }, png.toString('base64'));
};
const alike = (a, b, by = 6) => a.every((v, i) => Math.abs(v - b[i]) <= by);
// A new window size (full screen and back, a phone turned) wipes the held room: the house's draws across two, the strip
// before and after, and its frames once the size has settled.
const resized = async p => {
  const before = await tint(p);
  await p.evaluate(() => { const R = __loft.renderer, draw = R.render; window.__rs = 0; window.__rd = draw; R.render = function (s, c) { if (c === __loft.camera) __rs++; return draw.apply(this, arguments); }; });
  await p.setViewportSize({ width: 1100, height: 700 }); await p.waitForTimeout(400);
  await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(600);
  const draws = await p.evaluate(() => { __loft.renderer.render = __rd; return __rs; });
  return { draws, before, after: await tint(p), then: await drawn(p) };
};
const shut = p => p.keyboard.press('Escape');
// The see-through ones a new window size is checked under: a reading panel and the about board.
const RESIZED = ['the story book', 'the about board'];

// Name, how to open it, whether it is open, and how to close it.
const HELD = [
  ['the story book', p => panel('.pn')(p, 'book')],
  ['the about board', p => panel('.pn.pn-about')(p, 'about')],
  ['the guestbook', p => panel('.pn')(p, 'guestbook')],
  ['the mailbox', p => panel('.pn')(p, 'mailbox')],
  ['the Shahnameh reader', p => panel('.pn')(p, 'shahnameh_book')],
  ['the projects', p => panel('.pn')(p, 'proj0')],
  ['my games', p => panel('.pn.pn-games .gf-info h3')(p, 'game_shelf')],
  ['the chess plaque card', p => panel('.plq-back')(p, 'plaque_chess')],
  ['holochess', p => panel('.g-overlay')(p, 'holochess')],
  ['backgammon', p => panel('.g-overlay')(p, 'backgammon')],
  ['the arcade menu', p => panel('.g-overlay .g-menu')(p, 'arcade')],
  ['Striker 22, the shootout', p => arcade(p, 1, 'STRIKER 22')],
  ['Skills Shooter', p => arcade(p, 0, 'SKILLS SHOOTER')],
  ['the TV menu', p => panel('.g-overlay .tv-modes')(p, 'tv')],
  ['the TV: play the match', p => tvMode(p, 0)],
  ['the TV: play in goal', p => tvMode(p, 1)],
  ['the TV: the save of the week', p => tvMode(p, 2)],
  ['the screening corner', async p => { await act(p, 'video0'); return until(p, () => __loft.screening.isOpen); }],
];

(async () => {
  const b = await launch(pw.chromium, CHROME);
  try {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(spy);
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(`${BASE}/?auto&matchday=off&q=high`);
    await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
    // The range builds on the house's canvas in its first minute, whatever is open; it is built first so only the room counts.
    await p.evaluate(() => __loft.range.load());
    await p.waitForFunction(() => __loft.range.ready, null, { timeout: 90000 });
    await p.waitForTimeout(3000);
    const walking = await drawn(p);
    check('walking, the room draws', walking.frames > 5 && walking.calls > 100, JSON.stringify(walking));
    for (const [name, open] of HELD) {
      const opened = await open(p);
      await p.waitForTimeout(600);
      const held = await drawn(p);
      const prompt = await p.evaluate(() => [!!document.querySelector('.pn'), document.getElementById('prompt').classList.contains('on')]);
      if (prompt[0]) check(`${name}: the prompt lets go under it`, !prompt[1]);
      if (RESIZED.includes(name)) {
        const r = await resized(p);
        check(`${name}: a new window size draws the room behind it again, once a size, then it holds still`, r.draws >= 1 && r.draws <= 4 && alike(r.before, r.after) && r.then.frames === 0 && r.then.calls === 0, `${r.draws} draws, ${r.before} then ${r.after}, after ${JSON.stringify(r.then)}`);
      }
      await shut(p);
      await until(p, () => !document.querySelector('.pn, .g-overlay, .plq-back') && !__loft.screening.isOpen, null, 5000);
      await p.waitForTimeout(400);
      const back = await drawn(p);
      check(`${name}: the room holds still behind it, and draws again once it closes`, opened && held.frames === 0 && held.calls === 0 && back.frames > 5, `opened ${opened}, behind ${JSON.stringify(held)}, after ${JSON.stringify(back)}`);
    }
    // The printer's screen: the camera goes to the printer and the room stays live behind the panel.
    await act(p, 'printer');
    const printing = await until(p, () => !!document.querySelector('.pn.pn-printer'), null, 30000);
    await p.waitForTimeout(600);
    const live = await drawn(p);
    check("the printer's panel keeps the room live", printing && live.frames > 5, `opened ${printing}, ${JSON.stringify(live)}`);
    await shut(p);
    check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
    await ctx.close();
  } catch (e) { check('ran to the end', false, e.message.split('\n')[0]); } finally { await b.close(); }
  console.log(rows.join('\n'));
  const failed = rows.filter(r => r.startsWith('FAIL')).length;
  console.log(`${rows.length - failed} of ${rows.length} passed`);
  process.exit(failed ? 1 : 0);
})();
