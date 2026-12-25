// The room holds still behind everything that covers it: every panel but the 3D printer's (the story book, the about
// board, the guestbook, the mailbox, the Shahnameh reader, the projects, my games), the chess plaque's card, the board
// games, the arcade and its two games, the TV's menu and each of its three modes (the match, in goal, the save of the
// week), the screening corner. Held means no frame of the house drawn and no draw call on its canvas; each time it
// closes the room draws again. Under a panel the prompt lets go; under the story book and the about board a new window
// size draws the room again once a size and then it holds still. Turned from wide to tall under the story book and the
// saber's card, it is drawn again at the new shape: every camera, the sky through the windows (as it is once the book
// closes and opens again), the mosaic head, the saber's hand. Under the two films (black) a new size draws nothing,
// and back at the picker the room is there again. The printer's panel keeps the room live (you watch it print).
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
  let n = 0, board = 0;
  R.render = function (s, c) { if (c === __loft.camera) { if (s === __loft.scene) n++; else board++; } return draw.apply(this, arguments); };
  setTimeout(() => { R.render = draw; r({ frames: n, calls: __draws - d0, ...(board && { board }) }); }, 1000);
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
// A new window size (full screen and back, a phone turned) wipes the held room: the house's draws at each of two sizes,
// the strip before and after, and its frames once the size has settled.
const resized = async p => {
  const before = await tint(p), draws = [];
  await p.evaluate(() => { const R = __loft.renderer, draw = R.render; window.__rs = 0; window.__rd = draw; R.render = function (s, c) { if (c === __loft.camera) __rs++; return draw.apply(this, arguments); }; });
  for (const [width, height, ms] of [[1100, 700, 400], [1280, 800, 600]]) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(ms);
    draws.push(await p.evaluate(() => { const n = __rs; __rs = 0; return n; }));
  }
  await p.evaluate(() => { __loft.renderer.render = __rd; });
  return { draws: draws.join(), before, after: await tint(p), then: await drawn(p) };
};
// Turned to a new shape, held: the shape (wide over high) of each camera the room is drawn with, from its projection.
const reshaped = async (p, width, height) => {
  await p.evaluate(() => { const R = __loft.renderer, draw = R.render; window.__shapes = new Set(); window.__rd = draw; R.render = function (s, c) { if (c.isPerspectiveCamera) { const e = c.projectionMatrix.elements; __shapes.add((e[5] / e[0]).toFixed(3)); } return draw.apply(this, arguments); }; });
  await p.setViewportSize({ width, height }); await p.waitForTimeout(800);
  return p.evaluate(() => { __loft.renderer.render = __rd; return { want: (innerWidth / innerHeight).toFixed(3), shapes: [...__shapes].join() }; });
};
// How many of a picture's pixels differ by more than a little from another's.
const differ = (p, a, b) => p.evaluate(async ([a, b]) => {
  const px = async s => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()); const c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; };
  const x = await px(a), y = await px(b);
  let n = 0;
  for (let i = 0; i < x.length; i += 4) if (Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2])) > 16) n++;
  return n;
}, [a.toString('base64'), b.toString('base64')]);
// The mosaic head's blur, read from the settings handed to it each frame: drawn at which shape.
const veil = p => p.evaluate(() => window.__veil ? window.__veil.aspect.value.toFixed(3) : null);
// Where the saber's hand rests across the screen, as a share of the half width (the same at any shape).
const handAt = p => p.evaluate(() => { const a = __saber.blade.a, c = __loft.camera; return +(a[0] / -a[2] / (Math.tan(c.fov * Math.PI / 360) * c.aspect)).toFixed(3); });
const shut = p => p.keyboard.press('Escape');
const b2t = (x, y, z) => ({ x, y: z, z: -y });
const VADER = b2t(...require('../web/assets/world.json').interact.find(i => i.id === 'vader').at);
// Turned tall (700x1000) where the visit starts, the story book open: the windows' top (the mountains, the top of the
// skyline), and how many of its 40,800 pixels may differ from the same view a moment later (the clouds drift).
const SKY = { x: 360, y: 60, width: 340, height: 120 }, SKY_PX = 400;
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
  // The house's own renderer draws the board: held once it stands, the levels' three small pictures are drawn and the room
  // behind has gone soft, which takes a moment. After that only the board is drawn, a few pieces of it, as its lamps' flames stir.
  ['backgammon', async p => { await act(p, 'backgammon'); const up = await until(p, () => document.querySelectorAll('.g-bgx:not(.g-wait) .g-bgx-fig.g-in').length === 3, null, 60000); await p.waitForTimeout(1000); return up; }],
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
    // Turned from wide to tall under the story book, wearing the mosaic head, from where the visit starts.
    const head = await p.evaluate(() => { const m = __loft.me, tick = m.tickMosaic, was = m.head; m.tickMosaic = (now, cam, u) => { window.__veil = u; tick(now, cam, u); }; m.unlockMosaic(); m.setLook({ head: 'mosaic', hood: false }); return was; });
    await p.waitForTimeout(1000);
    const veil0 = await veil(p);
    await panel('.pn')(p, 'book');
    await p.waitForTimeout(600);
    const tall = await reshaped(p, 700, 1000), veil1 = await veil(p), sky = await p.screenshot({ clip: SKY }), tallThen = await drawn(p);
    await shut(p);
    await until(p, () => !document.querySelector('.pn'), null, 5000);
    await p.waitForTimeout(1500);
    await panel('.pn')(p, 'book');
    await p.waitForTimeout(600);
    const off = await differ(p, sky, await p.screenshot({ clip: SKY }));
    check('the story book, the window turned from wide to tall: the room is drawn again at the new shape (every camera, the sky through the windows as it is once the book closes and opens again, the mosaic head), then it holds still',
      tall.shapes === tall.want && off <= SKY_PX && veil0 === '1.600' && veil1 === tall.want && tallThen.frames === 0 && tallThen.calls === 0,
      `cameras at ${tall.shapes} for ${tall.want}, ${off} of the windows' pixels differ, the mosaic at ${veil0} then ${veil1}, after ${JSON.stringify(tallThen)}`);
    await shut(p);
    await until(p, () => !document.querySelector('.pn'), null, 5000);
    await p.setViewportSize({ width: 1280, height: 800 });
    await p.evaluate(was => __loft.me.setLook({ head: was }), head);
    await p.waitForTimeout(600);

    for (const [name, open] of HELD) {
      const opened = await open(p);
      await p.waitForTimeout(600);
      const held = await drawn(p);
      const prompt = await p.evaluate(() => [!!document.querySelector('.pn'), document.getElementById('prompt').classList.contains('on')]);
      if (prompt[0]) check(`${name}: the prompt lets go under it`, !prompt[1]);
      if (RESIZED.includes(name)) {
        const r = await resized(p);
        check(`${name}: a new window size draws the room behind it again, once a size, then it holds still`, r.draws === '1,1' && alike(r.before, r.after) && r.then.frames === 0 && r.then.calls === 0, `draws ${r.draws}, ${r.before} then ${r.after}, after ${JSON.stringify(r.then)}`);
      }
      await shut(p);
      await until(p, () => !document.querySelector('.pn, .g-overlay, .plq-back') && !__loft.screening.isOpen, null, 5000);
      await p.waitForTimeout(400);
      const back = await drawn(p);
      check(`${name}: the room holds still behind it, and draws again once it closes`, opened && held.frames === 0 && (name === 'backgammon' ? held.calls <= 10 * (held.board || 0) && !((held.board || 0) > 30) : held.calls === 0) && back.frames > 5, `opened ${opened}, behind ${JSON.stringify(held)}, after ${JSON.stringify(back)}`);
    }
    // The two films are black: a new window size under them draws nothing, and back at the films' picker the room is there.
    // Not awaited: its promise ends with the film.
    await p.evaluate(() => { __loft.playFilm(); });
    const filmOn = await until(p, () => __loft.filmPlaying, null, 10000);
    await p.waitForTimeout(600);
    const f = await resized(p);
    await shut(p);
    await until(p, () => !__loft.filmPlaying, null, 5000);
    await p.waitForTimeout(400);
    const filmGone = await drawn(p);
    check('my story film: a new window size draws nothing behind it (it is black), and the room draws again once it closes', filmOn && f.draws === '0,0' && f.then.frames === 0 && filmGone.frames > 5,
      `playing ${filmOn}, draws ${f.draws}, after ${JSON.stringify(f.then)}, closed ${JSON.stringify(filmGone)}`);
    await act(p, 'video0');
    const picking = await until(p, () => __loft.screening.view === 'pick', null, 5000);
    await p.waitForTimeout(600);
    const picked = await tint(p);
    await p.click('.scr-tile[data-i="0"]');
    const playing = await until(p, () => __loft.screening.view === 'play', null, 10000);
    await p.waitForTimeout(600);
    const sc = await resized(p);
    await shut(p);
    const backToPick = await until(p, () => __loft.screening.view === 'pick', null, 5000);
    await p.waitForTimeout(600);
    const pickedAgain = await tint(p), pickStill = await drawn(p);
    check("the films' corner, a film playing: a new window size draws nothing behind the player (it is black); back at the picker the room is there again, then it holds still",
      picking && playing && sc.draws === '0,0' && backToPick && alike(picked, pickedAgain) && pickStill.frames === 0 && pickStill.calls === 0,
      `draws ${sc.draws}, ${picked} then ${pickedAgain}, after ${JSON.stringify(pickStill)}`);
    await shut(p);
    await until(p, () => !__loft.screening.isOpen, null, 5000);
    await p.waitForTimeout(400);

    // The printer's screen: the camera goes to the printer and the room stays live behind the panel.
    await act(p, 'printer');
    const printing = await until(p, () => !!document.querySelector('.pn.pn-printer'), null, 30000);
    await p.waitForTimeout(600);
    const live = await drawn(p);
    check("the printer's panel keeps the room live", printing && live.frames > 5, `opened ${printing}, ${JSON.stringify(live)}`);
    await shut(p);
    await until(p, () => !document.querySelector('.pn'), null, 5000);

    // The saber's card, turned from wide to tall: the room and the hand drawn again at the new shape, the hand where it rests.
    await p.evaluate(v => { __loft.pos.set(v.x, v.y + 0.05, v.z); }, VADER);
    await p.waitForTimeout(600);
    await p.keyboard.press('KeyE');
    const carded = await until(p, () => !!window.__saber?.still, null, 15000);
    await p.waitForTimeout(400);
    const hand0 = carded ? await handAt(p) : null, turned = await reshaped(p, 700, 1000), hand1 = carded ? await handAt(p) : null, cardThen = await drawn(p);
    check("the saber's card, the window turned from wide to tall: the room and the hand are drawn again at the new shape, the hand where it rests on the screen, then it holds still",
      carded && turned.shapes === turned.want && hand0 === hand1 && cardThen.frames === 0 && cardThen.calls === 0,
      `card ${carded}, cameras at ${turned.shapes} for ${turned.want}, the hand at ${hand0} then ${hand1}, after ${JSON.stringify(cardThen)}`);
    await shut(p);
    await p.setViewportSize({ width: 1280, height: 800 });
    check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
    // One fault, thrown by the pets' own frame: the house draws on after it.
    await p.evaluate(() => { const C = __loft.creatures, tick = C.tick; C.tick = () => { C.tick = tick; throw new Error('one bad frame'); }; });
    await p.waitForTimeout(500);
    const onward = await drawn(p);
    check('a fault in one frame costs that frame, not the house', errs.length === 1 && /one bad frame/.test(errs[0]) && onward.frames > 5, `${errs.length} errors, ${JSON.stringify(onward)}`);
    await ctx.close();
  } catch (e) { check('ran to the end', false, e.message.split('\n')[0]); } finally { await b.close(); }
  console.log(rows.join('\n'));
  const failed = rows.filter(r => r.startsWith('FAIL')).length;
  console.log(`${rows.length - failed} of ${rows.length} passed`);
  process.exit(failed ? 1 : 0);
})();
