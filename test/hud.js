// The house's own on-screen UI (walkthrough step 3A): messages in one lane at the top left, three at most, an
// achievement saying how many, an unlock told back in the house, hover to hold; the prompt over the thing itself, or
// low in the middle when the thing is out of view; the controls card on a first visit folding into a Controls button
// (K); the corner's two buttons; and on a phone the Use button saying what it does. Pictures go to the out folder.
const pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { launch } = require('./quiet');
const path = require('path');
const OUT = process.argv[2] || 'test-output';
require('fs').mkdirSync(OUT, { recursive: true });
const URL = (process.env.LOFT_URL || 'http://127.0.0.1:8810') + '/?auto&q=medium';
const WHICH = process.env.BROWSER || 'chromium';
const b2t = (x, y, z) => ({ x, y: z, z: -y });
let fails = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` (${info})`}`); if (!ok) fails++; };
const COUCH = [5.2, 10.5, -0.45];

async function open(b, opts) {
  const ctx = await b.newContext(opts);
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(URL);
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.waitForTimeout(1500);
  return { ctx, p, errs };
}
const walkFor = async (p, ms) => { await p.evaluate(() => __loft.keys.add('KeyW')); await p.waitForTimeout(ms); await p.evaluate(() => __loft.keys.delete('KeyW')); };
const cardState = p => p.evaluate(() => ({ card: document.getElementById('ctl').classList.contains('on'), pill: document.getElementById('kpill').classList.contains('on'), seen: localStorage.getItem('home.ctl') }));
const toCouch = async (p, yaw) => {
  await p.evaluate(([q, y]) => { __loft.pos.set(q.x, q.y + 0.05, q.z); __loft.yaw = y; }, [b2t(...COUCH), yaw]);
  await p.waitForFunction(() => __loft.near === 'couch_east', null, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(1200);
};
const settle = p => p.waitForTimeout(900);

(async () => {
  const b = await launch(pw[WHICH], WHICH === 'chromium' ? { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] } : {});

  // ---------- a computer ----------
  const { ctx, p, errs } = await open(b, { viewport: { width: 1280, height: 720 } });
  const old = await p.evaluate(() => ({ who: !!document.getElementById('who'), hood: !!document.getElementById('hood'), keys: !!document.querySelector('.keys'), corner: [...document.querySelectorAll('.corner button')].map(x => x.id) }));
  check('the corner holds two buttons, me (the wardrobe) and the sound; the old head, hood and key row are gone', !old.who && !old.hood && !old.keys && old.corner.join() === 'closet,snd', JSON.stringify(old));

  const first = await cardState(p);
  await p.screenshot({ path: path.join(OUT, 'desk-first-visit.png') });
  await walkFor(p, 1800); await p.waitForTimeout(600);
  const walked = await cardState(p);
  check('a first visit shows the controls card, and walking off folds it into the Controls button', first.card && !first.pill && !walked.card && walked.pill && walked.seen === '1', JSON.stringify({ first, walked }));
  await p.keyboard.press('KeyK'); await p.waitForTimeout(300);
  const k1 = await cardState(p);
  await p.keyboard.press('KeyK'); await p.waitForTimeout(300);
  const k2 = await cardState(p);
  await p.click('#kpill'); await p.waitForTimeout(300);
  const k3 = await cardState(p);
  await p.keyboard.press('KeyK'); await p.waitForTimeout(300);
  check('K and the Controls button bring the card back and put it away', k1.card && !k1.pill && !k2.card && k2.pill && k3.card, JSON.stringify({ k1, k2, k3 }));

  // The lane.
  await p.evaluate(() => __loft.notes.clear());
  await p.evaluate(() => { __loft.progress.earn('piano'); });
  const ach = await p.evaluate(async () => {
    __loft.notes.push({ kind: 'ach', title: 'Played the piano', count: __loft.progress.list().length, of: 23 });
    await new Promise(r => setTimeout(r, 700));
    const c = document.querySelector('#lane .nt'), r = c.getBoundingClientRect();
    return { cls: c.className, eb: c.querySelector('.eb').textContent, tt: c.querySelector('.tt').textContent, live: document.getElementById('toast').textContent, bar: getComputedStyle(c.querySelector('.bar')).willChange, box: [r.left, r.top, r.right, r.bottom].map(Math.round), w: innerWidth, h: innerHeight };
  });
  check('an achievement comes in at the top left, saying what and how many, and is read out whole', /nt-ach/.test(ach.cls) && /open/.test(ach.cls) && /^Achievement\d+ of 23$/.test(ach.eb) && ach.tt === 'Played the piano' && ach.live === 'Achievement: Played the piano' && ach.box[0] === 0 && ach.box[1] < 80 && ach.box[2] <= 420, JSON.stringify(ach));
  const middle = ach.box[2] < ach.w / 3 || ach.box[3] < ach.h / 3;
  check('nothing comes in over the middle of the view', middle, JSON.stringify(ach.box));
  check('its line keeps the glow it was painted with as it shrinks', ach.bar === 'transform', ach.bar);
  const who = await p.evaluate(async () => {
    __loft.toast('BH-22 brought you a glass of tea.');
    await new Promise(r => setTimeout(r, 500));
    const c = document.querySelector('#lane .nt');
    return { eb: c.querySelector('.eb')?.textContent, tt: c.querySelector('.tt').textContent, live: document.getElementById('toast').textContent };
  });
  check("BH-22's message shows who it is from, and the whole line is read out", who.eb === 'BH-22' && who.tt === 'Brought you a glass of tea.' && who.live === 'BH-22 brought you a glass of tea.', JSON.stringify(who));
  const four = await p.evaluate(async () => {
    for (const t of ['one', 'two', 'three', 'four']) { __loft.toast(t); await new Promise(r => setTimeout(r, 120)); }
    await new Promise(r => setTimeout(r, 900));
    return __loft.notes.shown;
  });
  check('the lane holds three, newest on top', four.join() === 'msg:four,msg:three,msg:two', JSON.stringify(four));
  await p.screenshot({ path: path.join(OUT, 'desk-lane.png') });

  // Hover holds a message past its time; moving off lets it go.
  await p.evaluate(() => __loft.notes.clear());
  await p.evaluate(() => __loft.toast('Hold me.'));
  await p.waitForTimeout(600);
  const hb = await p.evaluate(() => { const r = document.querySelector('#lane .nt').getBoundingClientRect(); return [r.left + 40, r.top + r.height / 2]; });
  await p.mouse.move(hb[0], hb[1]);
  await p.waitForTimeout(4600);
  const held = await p.evaluate(() => __loft.notes.shown);
  await p.mouse.move(640, 600);
  await p.waitForTimeout(4900);
  const gone = await p.evaluate(() => __loft.notes.shown);
  check('a message under the pointer waits, and goes once the pointer leaves', held.join() === 'msg:Hold me.' && gone.length === 0, JSON.stringify({ held, gone }));

  // An unlock is told back in the house, with where to wear it.
  const unl = await p.evaluate(async () => {
    __loft.notes.clear();
    const had = __loft.progress.unlocked().includes('kit');
    __loft.progress.rangeResult('walkers', 'easy', 1, 1000);
    __loft.noteUnlocks();
    await new Promise(r => setTimeout(r, 600));
    const c = document.querySelector('#lane .nt-unl');
    return { had, cls: c?.className, eb: c?.querySelector('.eb').textContent, tt: c?.querySelector('.tt').textContent, sb: c?.querySelector('.sb').textContent };
  });
  check('an unlock says what was won and where to wear it', !unl.had && unl.eb === 'Unlocked' && unl.tt === 'The keeper kit' && unl.sb === 'Wear it in the wardrobe · O', JSON.stringify(unl));
  const again = await p.evaluate(async () => { __loft.notes.clear(); __loft.noteUnlocks(); await new Promise(r => setTimeout(r, 300)); return __loft.notes.shown; });
  check('an unlock is told once', again.length === 0, JSON.stringify(again));

  // The prompt over the couch, and low in the middle with the couch behind me.
  await p.evaluate(() => __loft.notes.clear());
  await toCouch(p, 0.9);
  const over = await p.evaluate(async () => {
    const THREE = await import('three');
    const it = __loft.things.find(i => i.id === __loft.near), pt = __loft.prompt.pointOf(it), v = new THREE.Vector3(pt.x, pt.y, pt.z).project(__loft.camera);
    const want = [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight];
    const pr = document.getElementById('prompt'), ring = document.getElementById('pring'), a = pr.getBoundingClientRect(), r = ring.getBoundingClientRect();
    return { near: __loft.near, on: pr.classList.contains('on'), low: pr.classList.contains('low'), ringOn: ring.classList.contains('on'), ring: [r.left + r.width / 2, r.top + r.height / 2], want, label: [a.left, a.right, a.bottom], ringTop: r.top, op: getComputedStyle(ring).opacity };
  });
  const off = Math.hypot(over.ring[0] - over.want[0], over.ring[1] - over.want[1]);
  check('near the couch the prompt sits over it: the ring on the couch, the key and words just above', over.near === 'couch_east' && over.on && !over.low && over.ringOn && off < 3 && over.label[2] < over.ringTop && over.label[0] <= over.ring[0] && over.label[1] >= over.ring[0], JSON.stringify({ ...over, off }));
  await p.screenshot({ path: path.join(OUT, 'desk-prompt.png') });
  // A thing behind the camera, then one in front of it (away from anything to use, so the frame does not place its own).
  await p.evaluate(q => { __loft.pos.set(q.x, q.y + 0.05, q.z); }, b2t(9, 8, -0.45));
  await p.waitForTimeout(900);
  const behind = await p.evaluate(async () => {
    const THREE = await import('three');
    const c = __loft.camera, d = c.getWorldDirection(new THREE.Vector3()), pr = document.getElementById('prompt'), ring = document.getElementById('pring');
    const near = __loft.near;
    __loft.prompt.place({ id: 'behind', mark: c.position.clone().addScaledVector(d, -2) });
    const back = { low: pr.classList.contains('low'), ring: ring.classList.contains('on') };
    __loft.prompt.place({ id: 'ahead', mark: c.position.clone().addScaledVector(d, 3) });
    const ahead = { low: pr.classList.contains('low'), ring: ring.classList.contains('on') };
    return { near, back, ahead };
  });
  check('a thing out of view puts the prompt low in the middle without the ring; one in view gets both over it', behind.near === null && behind.back.low && !behind.back.ring && !behind.ahead.low && behind.ahead.ring, JSON.stringify(behind));

  // Every thing to use in the house has a point of its own (the range's come with the range).
  const points = await p.evaluate(() => __loft.things.filter(i => !/^(rg_|wall_)/.test(i.id)).filter(i => !__loft.prompt.pointOf(i)).map(i => i.id));
  check('every thing to use in the house has a point for its prompt', points.length === 0, points.join(', '));

  // The two corner buttons.
  await p.click('#closet'); await p.waitForTimeout(800);
  const ward = await p.evaluate(() => !!__loft.wardrobe.open);
  await p.keyboard.press('Escape'); await p.waitForTimeout(800);
  const s0 = await p.evaluate(() => [document.getElementById('snd').textContent, document.getElementById('snd').getAttribute('aria-pressed')]);
  await p.click('#snd'); await p.waitForTimeout(300);
  const s1 = await p.evaluate(() => [document.getElementById('snd').textContent, document.getElementById('snd').getAttribute('aria-pressed'), __loft.sound.on]);
  await p.click('#snd'); await p.waitForTimeout(300);
  // WebKit's test browser has no sound to start, so there the button must only say what the sound really is.
  const said = s1[0] === (s1[2] ? 'Sound on' : 'Sound off') && s1[1] === String(s1[2]) && (WHICH !== 'chromium' || s1[2]);
  check('me opens the wardrobe; the sound button turns the sound on and says so', ward && s0.join() === 'Sound off,false' && said, JSON.stringify({ ward, s0, s1 }));

  // No hover labels on the corner's buttons, and the wardrobe's swatches name themselves in the label above, not in a tooltip.
  const tips = await p.evaluate(() => [...document.querySelectorAll('.corner button')].filter(x => x.title || x.dataset.tip).length);
  await p.click('#closet'); await p.waitForTimeout(700);
  await p.click('.wd-tab:has-text("Colors")'); await p.waitForTimeout(400);
  const sw = await p.$('.wd-quick .wd-sw:not(:disabled)'), named = await sw.getAttribute('aria-label');
  const before = await p.evaluate(() => document.querySelector('.wd-quick').previousElementSibling?.querySelector('span')?.textContent);
  await sw.hover(); await p.waitForTimeout(250);
  const hovered = await p.evaluate(() => { const s = document.querySelector('.wd-quick').previousElementSibling.querySelector('span'); return { text: s.textContent, peek: s.classList.contains('peek'), titles: [...document.querySelectorAll('.wd-sw')].filter(x => x.title).length }; });
  await p.mouse.move(5, 400); await p.waitForTimeout(250);
  const after = await p.evaluate(() => document.querySelector('.wd-quick').previousElementSibling.querySelector('span').textContent);
  await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  check('no hover labels on the corner; a hovered swatch names itself in the label and no swatch has a tooltip', tips === 0 && hovered.text.endsWith(': ' + named) && hovered.peek && hovered.titles === 0 && after === before, JSON.stringify({ tips, named, before, hovered, after }));

  // The holiday screen by the door: E there says the day and date, then the holiday from the GitHub calendar or the next one.
  const hol = await p.evaluate(() => __loft.meta.interact.find(i => i.id === 'holiday').at);
  await p.evaluate(q => { __loft.notes.clear(); __loft.pos.set(q.x, q.y + 0.05, q.z); }, b2t(...hol));
  await p.waitForFunction(() => __loft.near === 'holiday', null, { timeout: 8000 }).catch(() => {});
  await p.keyboard.press('KeyE'); await p.waitForTimeout(700);
  const day = await p.evaluate(() => { const c = document.querySelector('#lane .nt'); return { eb: c?.querySelector('.eb')?.textContent, tt: c?.querySelector('.tt')?.textContent, live: document.getElementById('toast').textContent }; });
  check('E at the holiday screen says the day and date and the holiday (or that there is none)', /^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day, [A-Z][a-z]+ \d{1,2}$/.test(day.eb || '') && !!day.tt && day.live.startsWith(day.eb + '. '), JSON.stringify(day));

  // The holiday desk: a lantern lit in the day's holiday colour (warm on a day with none), and no plain stand-ins left.
  const lamp = await p.evaluate(async () => {
    const { holidayAt } = await import('/src/pure/calendar.js'), h = holidayAt(new Date()), L = window.__lantern, left = [];
    __loft.scene.traverse(o => { if (/^holiday_thing/.test(o.name)) left.push(o.name); });
    const want = h ? h.c.hot.toLowerCase() : '#ffcf8a';
    L.show('nope'); const none = L.colour; L.show(null);
    return { colour: L.colour, want, none, holiday: L.holiday, today: h?.id ?? null, left, inHouse: !!__loft.scene.getObjectByName('holiday_lantern') };
  });
  check("the holiday desk's lantern glows in the day's colour, warm on a day with none, with no plain stand-ins left", lamp.inHouse && lamp.colour === lamp.want && lamp.holiday === lamp.today && lamp.none === '#ffcf8a' && lamp.left.length === 0, JSON.stringify(lamp));
  // Its panes drawn once a frame: three draws a see-through two-sided material twice, back faces then front, and looks
  // its shader up again each time (its version moving every frame).
  const panes = await p.evaluate(async () => {
    const mats = new Set();
    __loft.scene.getObjectByName('holiday_lantern')?.traverse(o => { if (o.isMesh && o.material.transparent && o.material.side === 2) mats.add(o.material); });
    const v0 = [...mats].map(m => m.version);
    for (let k = 0; k < 20; k++) await new Promise(r => requestAnimationFrame(r));
    return [...mats].map((m, i) => m.version - v0[i]);
  });
  check("the lantern's panes are drawn in one pass, their shader not looked up again every frame", panes.length === 1 && panes.every(d => d === 0), panes.join(' '));

  // A second visit starts with the button, not the card.
  await p.reload();
  await p.waitForFunction(() => window.__loft && __loft.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.waitForTimeout(1200);
  const back = await cardState(p);
  check('a second visit starts with the Controls button, not the card', !back.card && back.pill, JSON.stringify(back));
  check('computer: no error', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();

  // ---------- a phone ----------
  const ph = await open(b, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: WHICH !== 'firefox', hasTouch: true });
  const pc = await ph.p.evaluate(() => { const c = document.getElementById('ctl'), vis = s => getComputedStyle(c.querySelector(s)).display !== 'none'; return { on: c.classList.contains('on'), phone: vis('.ph'), keys: vis('.pc') }; });
  await walkFor(ph.p, 1800); await ph.p.waitForTimeout(600);
  const pw2 = await cardState(ph.p);
  check('phone: the card says how to walk with a finger and folds away, with no Controls button after', pc.on && pc.phone && !pc.keys && !pw2.card && !pw2.pill, JSON.stringify({ pc, pw2 }));
  await toCouch(ph.p, 0.9);
  const use = await ph.p.evaluate(() => { const u = document.getElementById('use'), pr = document.getElementById('prompt'); return { near: __loft.near, use: u.textContent, hot: u.classList.contains('hot'), label: pr.lastChild.nodeValue, prompt: getComputedStyle(pr).display, ring: getComputedStyle(document.getElementById('pring')).display }; });
  check('phone: near the couch the Use button says "Sit on the couch", and no prompt shows over the room', use.near === 'couch_east' && use.use === use.label && use.hot && use.prompt === 'none' && use.ring === 'none', JSON.stringify(use));
  await ph.p.evaluate(() => { __loft.notes.push({ kind: 'ach', title: 'Played the piano', count: 4, of: 23 }); __loft.toast('BH-22 brought you a glass of tea.'); });
  await settle(ph.p);
  const lay = await ph.p.evaluate(() => {
    const box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
    const cards = [...document.querySelectorAll('#lane .nt')].map(box), tag = box(document.querySelector('.tag')), corner = box(document.querySelector('.corner'));
    return { cards, tag, corner, w: innerWidth };
  });
  const fits = lay.cards.length === 2 && lay.cards.every(c => c[0] >= 0 && c[2] <= lay.w && c[1] >= lay.tag[3]) && lay.corner[0] > lay.tag[2] && lay.corner[2] <= lay.w;
  check('phone: messages fit the width under my name, and the two corner buttons sit beside it', fits, JSON.stringify(lay));
  await ph.p.screenshot({ path: path.join(OUT, 'phone-couch.png') });
  await ph.p.tap('#use'); await ph.p.waitForTimeout(2200);
  const sat = await ph.p.evaluate(() => [__loft.mode, document.getElementById('use').textContent]);
  check('phone: the Use button does what it says (sits), then reads Stand', sat.join() === 'sit,Stand', JSON.stringify(sat));
  check('phone: no error', ph.errs.length === 0, ph.errs.slice(0, 3).join(' | '));
  await ph.ctx.close();

  await b.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
