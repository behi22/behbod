import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readerLayout, newReader, readerGo, readerPic, placePic, breakLines, FACES, DESK_U } from '../../web/src/pure/reader.js';
import { TALES } from '../../web/src/pure/tales.js';
import { TALE_PICS } from '../../web/src/pure/talepics.js';
import { appById, TITLE, WALLS, WALLPAPERS } from '../../web/src/pure/desktop.js';

const [WX, WY, WW, WH] = appById('shahnameh').rect;
// The window on the monitor, the panel on a computer, a tablet and a phone, the window on a phone upright and sideways.
const BOXES = [
  ['window', { x: WX, y: WY + TITLE, w: WW, h: WH - TITLE }, DESK_U], ['panel', { x: 0, y: 0, w: 1178, h: 730 }, 1], ['laptop panel', { x: 0, y: 0, w: 1178, h: 640 }, 1],
  ['tablet', { x: 0, y: 0, w: 736, h: 930 }, 1], ['phone', { x: 0, y: 0, w: 390, h: 790 }, 1], ['small phone', { x: 0, y: 0, w: 320, h: 500 }, 1],
  ['phone window', { x: 0, y: 34, w: 540, h: 786 }, 540 / 370], ['sideways window', { x: 0, y: 34, w: 1483, h: 222 }, 1.8],
  ['wide panel', { x: 0, y: 0, w: 1438, h: 848 }, 848 / 740], ['laptop panel 2', { x: 0, y: 0, w: 1438, h: 658 }, 1], ['narrow laptop panel', { x: 0, y: 0, w: 992, h: 628 }, 1], ['tablet window', { x: 0, y: 0, w: 748, h: 709 }, 1],
  ['panel on a sideways phone', { x: 0, y: 0, w: 635, h: 303 }, 1], ['small sideways window', { x: 0, y: 0, w: 548, h: 123 }, 1],
];
// The window at the desk on phones whose browser shows its bars, the page 375 by 553 to 412 by 732.
const BARS = [[355, 338], [340, 349], [370, 445], [355, 414], [340, 457], [392, 508]].map(([w, h]) => [`${w} by ${h}`, { x: 0, y: 0, w, h }, 1]);
BOXES.push(...BARS);
const wide = (s, face, px) => s.length * px * FACES[face].w;
// What a node covers; a text by its longest line.
const area = n => {
  if (n.k !== 'text') return { x: n.x, y: n.y, w: n.w ?? n.size, h: n.h ?? n.size };
  const w = Math.max(...n.lines.map(l => wide(l, n.face, n.px)));
  return { x: n.align === 'right' ? n.x - w : n.x, y: n.y, w, h: n.lh * n.lines.length };
};
const name = n => n.say || n.lines?.join(' ') || n.k;
const within = (r, b, e = 0.6) => r.x >= b.x - e && r.x + r.w <= b.x + b.w + e && r.y >= b.y - e && r.y + r.h <= b.y + b.h + e;
const apart = (a, b, e = 0.6) => a.x + a.w <= b.x + e || b.x + b.w <= a.x + e || a.y + a.h <= b.y + e || b.y + b.h <= a.y + e;
// Nastaliq's own line is twice its size, most of it empty over the letters.
const letters = n => { const a = area(n); return n.face === 'fa' ? { ...a, y: a.y + a.h * 0.32, h: a.h * 0.6 } : a; };
const tidy = (list, at) => { for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) assert.ok(apart(letters(list[i]), letters(list[j])), `${at}: "${name(list[i])}" over "${name(list[j])}"`); };

test('contents: fourteen stories in the book\'s order, each with its painting, both names and one plain line', () => {
  for (const [at, box, u] of BOXES) {
    const L = readerLayout(box, newReader(), { u }), cards = L.flow.filter(n => n.k === 'button');
    assert.equal(L.page, 'contents');
    assert.deepEqual(cards.map(c => c.act), TALES.map(t => `read:${t.id}`));
    assert.ok(L.height > 0);
    tidy(L.flow, at);
    for (const [i, c] of cards.entries()) {
      const t = TALES[i], said = c.kids.filter(k => k.k === 'text').map(k => k.lines.join(' '));
      for (const s of [t.tab, t.fa, t.line]) assert.ok(said.includes(s), `${at}: ${s}`);
      assert.equal(c.kids.find(k => k.k === 'pic').pic.id, `${t.id}-cover`);
      assert.ok(c.x >= box.x && c.x + c.w <= box.x + box.w, `${at}: ${t.id} across`);
      for (const k of c.kids) assert.ok(within(area(k), { ...c, h: c.h + 4 * u }), `${at}: "${name(k)}" inside its card`);
      tidy(c.kids.filter(k => k.k === 'text'), `${at} ${t.id}`);
    }
  }
});

test('a part: its painting, every one of its words, and buttons that say what they open, nothing over anything else', () => {
  for (const [at, box, u] of BOXES) for (const t of TALES) for (const [i, p] of t.parts.entries()) {
    const here = `${at} ${t.id} ${i}`, L = readerLayout(box, { ...newReader(), story: t.id, part: i }, { u }), all = [...L.fixed, ...L.flow];
    const pics = all.filter(n => n.k === 'pic'), texts = all.filter(n => n.k === 'text'), said = texts.map(n => n.lines.join(' '));
    assert.deepEqual(pics.map(n => n.pic.id), [`${t.id}-${i}`]);
    assert.ok(said.includes(p.h) && (said.includes(t.title) || said.includes(t.tab)), here);
    for (const s of p.p) assert.ok(said.includes(s), `${here}: all the words`);
    for (const n of L.fixed) assert.ok(within(letters(n), box), `${here}: "${name(n)}" inside`);
    for (const n of L.flow) { const a = letters(n); assert.ok(a.x >= box.x - 0.6 && a.x + a.w <= box.x + box.w + 0.6, `${here}: "${name(n)}" across`); }
    for (const b of L.fixed.filter(n => n.k === 'button')) for (const k of b.kids) assert.ok(within(letters(k), b, 1), `${here}: "${name(k)}" inside "${b.say}"`);
    tidy(L.fixed, here);
    tidy(L.flow, here);
    assert.ok(within(L.view, box) && L.view.h > 20, `${here}: room to read`);
    // The way on says the next part's name, or the next story's, wherever it is not cut short for want of room.
    const go = L.fixed.find(n => n.act === 'part:next'), next = t.parts[i + 1], after = TALES[TALES.indexOf(t) + 1];
    const names = next ? [`Next part: ${next.h}`, 'Next part'] : after ? [`Next story: ${after.title}`, `Next story: ${after.tab}`, 'Next story'] : ['The end: Back to all stories', 'The end: All stories', 'All stories'];
    assert.ok(names.includes(go.say), `${here}: ${go.say}`);
    // The line of parts, or where it would be too fine to hit, the count alone.
    const pieces = L.fixed.filter(n => n.look === 'piece');
    if (pieces.length) assert.deepEqual([pieces.length, pieces.filter(n => n.on).map(n => n.act).join()], [t.parts.length, `part:${i}`], here);
    else assert.ok(/sideways/.test(at) && L.fixed.some(n => n.lines?.[0].endsWith(`${i + 1} of ${t.parts.length}`)), here);
    assert.equal(L.fixed.some(n => n.act === 'part:back'), i > 0);
    assert.ok(L.fixed.some(n => n.act === 'contents'));
  }
});

test('on the monitor every part fits beside its painting, unscrolled, in words no smaller than 14 units', () => {
  const [, box, u] = BOXES[0];
  for (const t of TALES) for (const i of t.parts.keys()) {
    const L = readerLayout(box, { ...newReader(), story: t.id, part: i }, { u }), body = L.flow.filter(n => n.tag === 'p');
    assert.ok(body.every(n => n.px >= 14 * u - 1e-6), `${t.id} ${i}`);
    assert.ok(L.height <= L.view.h + 1, `${t.id} ${i}: ${L.height} in ${L.view.h}`);
  }
});

test('on a phone the painting is near half as high as the page is wide or near whole, with the first lines in sight under it', () => {
  for (const [at, box, u] of BOXES.filter(b => /^phone/.test(b[0]))) for (const t of TALES) for (const i of t.parts.keys()) {
    const L = readerLayout(box, { ...newReader(), story: t.id, part: i }, { u }), first = L.flow.find(n => n.tag === 'p'), pic = L.flow.find(n => n.k === 'pic');
    const lines = (L.view.y + L.view.h - first.y) / first.lh;
    assert.ok(lines >= 2.5, `${at} ${t.id} ${i}: ${lines.toFixed(1)} lines`);
    assert.ok(pic.h >= Math.min(box.w * 0.46, box.w * pic.pic.h / pic.pic.w * 0.86) - 1, `${at} ${t.id} ${i}: painting ${pic.h.toFixed(0)}`);
  }
});

test('on a phone with its browser\'s bars the first words are in sight without a scroll', () => {
  for (const [at, box, u] of BARS) for (const t of TALES) for (const i of t.parts.keys()) {
    const L = readerLayout(box, { ...newReader(), story: t.id, part: i }, { u }), first = L.flow.find(n => n.tag === 'p'), pic = L.flow.find(n => n.k === 'pic');
    const lines = (L.view.y + L.view.h - first.y) / first.lh;
    assert.ok(lines >= (box.h > 400 ? 3.9 : 1.5), `${at} ${t.id} ${i}: ${lines.toFixed(1)} lines`);
    assert.ok(pic && pic.w === box.w && pic.h > 80, `${at} ${t.id} ${i}: painting ${pic?.h.toFixed(0)}`);
  }
});

test('in any box, however small, a page is laid out and nothing lies outside it', () => {
  for (const [w, h] of [[380, 250], [380, 340], [355, 245], [300, 200], [520, 120], [521, 259], [619, 261], [1, 1]]) for (const i of [0, 5]) {
    const L = readerLayout({ x: 0, y: 0, w, h }, { ...newReader(), story: 'labours', part: i }, { u: 1 });
    assert.equal([...L.fixed, ...L.flow].filter(n => n.k === 'pic').length, 1, `${w} by ${h}`);
    if (w >= 300) for (const n of L.fixed) assert.ok(area(n).x >= -0.6 && area(n).x + area(n).w <= w + 0.6, `${w} by ${h}: "${name(n)}"`);
  }
});

test('with a mouse, each piece of the line is wide enough to hit, and its name stays over the line, clear of Next', () => {
  for (const [at, box, u] of BOXES.filter(b => /window$|panel( 2)?$/.test(b[0]) && !/phone|sideways/.test(b[0]))) for (const t of TALES) for (const i of t.parts.keys()) {
    const L = readerLayout(box, { ...newReader(), story: t.id, part: i }, { u }), pieces = L.fixed.filter(n => n.look === 'piece'), go = L.fixed.find(n => n.look === 'go'), where = L.fixed.find(n => n.id === 'where');
    // His note of 21 December: the controls were too small.
    assert.ok(go.h >= 54 * u - 1e-6 && L.fixed.find(n => n.act === 'contents').h >= 44 * u - 1e-6, `${at} ${t.id} ${i}`);
    for (const n of pieces) {
      const here = `${at} ${t.id} ${i}: ${n.say}`;
      assert.ok(n.w >= 23.9 * u && n.h >= 36 * u - 1e-6, `${here}, ${(n.w / u).toFixed(0)} by ${n.h / u}`);
      assert.equal(n.tip.join(' '), n.say);
      assert.ok(n.tip.length <= 2 && where.x + Math.max(...n.tip.map(l => wide(l, 'ui', where.px))) <= go.x - 10 * u, here);
      assert.ok(where.y - (n.tip.length - 1) * where.lh >= L.view.y + L.view.h - 0.6, `${here}: under the words`);
    }
  }
});

test('the buttons: into a story, part by part, on into the next story, back to all fourteen', () => {
  const st = newReader();
  assert.deepEqual(st, { story: null, part: 0, shelf: 0, read: 0 });
  assert.equal(readerGo(st, 'part:next'), false);
  st.shelf = 0.4;
  assert.equal(readerGo(st, 'read:zal'), true);
  st.read = 0.7;
  assert.equal(readerGo(st, 'part:back'), false);
  assert.equal(readerGo(st, 'part:next'), true);
  assert.deepEqual(st, { story: 'zal', part: 1, shelf: 0.4, read: 0 });
  assert.equal(readerGo(st, 'part:1'), false);
  for (const odd of ['read:nope', 'read:__proto__', 'part:99', 'part:-1', 'part:', 'part:x', 'page:next', 'link:https://x', '']) assert.equal(readerGo(st, odd), false, odd);
  const n = TALES.find(t => t.id === 'zal').parts.length;
  assert.equal(readerGo(st, `part:${n - 1}`), true);
  assert.equal(readerGo(st, 'part:next'), true);
  assert.deepEqual([st.story, st.part], ['rudabeh', 0]);
  assert.equal(readerGo(st, `read:${TALES.at(-1).id}`), true);
  st.part = TALES.at(-1).parts.length - 1;
  assert.equal(readerGo(st, 'part:next'), true);
  assert.deepEqual([st.story, st.shelf], [null, 0.4]);
  assert.equal(readerGo(st, 'contents'), false);
});

test('a painting fills its place, with no edge empty and no head cut that could be kept whole', () => {
  const pic = { w: 1000, h: 2000, focus: [0.1, 0.6, 0.5, 0.3], faces: [[0.2, 0.58, 0.1, 0.06], [0.5, 0.86, 0.1, 0.06]] };
  const p = placePic(pic, 1000, 800);
  assert.deepEqual([p.x, p.w, p.h], [0, 1000, 2000]);
  for (const f of pic.faces) assert.ok(-p.y <= f[1] * p.h && -p.y + 800 >= (f[1] + f[3]) * p.h, 'both heads whole');
  assert.deepEqual(placePic(pic, 500, 1000), { x: 0, y: 0, w: 500, h: 1000 });
  for (const q of TALE_PICS) for (const [w, h] of [[270, 220], [118, 160], [500, 502], [300, 700], [390, 240], [1536, 646], [360, 700], [2560, 900]]) {
    const at = placePic(q, w, h);
    assert.ok(at.x <= 0.5 && at.y <= 0.5 && at.x + at.w >= w - 0.5 && at.y + at.h >= h - 0.5, `${q.id} fills ${w}x${h}`);
  }
});

test('across a phone a painting rests on its main figures, none of them without a head', () => {
  const top = id => { const pic = TALE_PICS.find(p => p.id === id), at = placePic(pic, 370, 200); return at.y / (200 - at.h); };
  for (const id of ['chess-2', 'kavus-1', 'jamshid-1', 'bizhan-6']) assert.ok(top(id) < 0.4, `${id}: the king's or the hero's head over the top, ${top(id)}`);
  for (const id of ['sohrab-3', 'esfandiyar-6', 'bizhan-5', 'rudabeh-1']) assert.ok(top(id) > 0.5, `${id}: resting on the onlookers over them, ${top(id)}`);
});

test('no painting is drawn larger than it is, in the biggest panel and in the window on a screen 3840 wide', () => {
  const [, win, u] = BOXES[0], k = 2;
  // "The last arrow" ends between its boxes of writing, and its original holds no more than this: a little soft on such a screen.
  const most = { 'rostam-4': 1.25 };
  for (const [box, unit] of [[{ x: 0, y: 0, w: win.w * k, h: win.h * k }, u * k], [{ x: 0, y: 0, w: 1438, h: 848 }, 848 / 740], [BOXES[4][1], 1], [BOXES[3][1], 1]]) for (const t of TALES) for (const i of [null, ...t.parts.keys()]) {
    const L = readerLayout(box, { ...newReader(), story: i === null ? null : t.id, part: i ?? 0 }, { u: unit });
    for (const n of [...L.fixed, ...L.flow].flatMap(n => [n, ...(n.kids || [])]).filter(n => n.k === 'pic')) assert.ok(placePic(n.pic, n.w, n.h).w <= n.pic.w * (most[n.pic.id] || 1), `${n.pic.id} at ${box.w} by ${box.h}`);
  }
});

test('each story and each part has a painting of its own, and each wallpaper is one of them', () => {
  const used = TALES.flatMap(t => ['cover', ...t.parts.keys()].map(p => readerPic(t.id, p)?.id));
  assert.equal(new Set(used).size, used.length);
  assert.ok(!used.includes(undefined));
  for (const id of WALLPAPERS) assert.ok(readerPic(...WALLS[id]), id);
});

test('lines break at spaces, lose nothing, and a heading\'s come out much the same length', () => {
  const w = s => s.length, s = 'Zahhak, the Serpent King, and Kaveh the Blacksmith';
  for (const room of [9, 14, 24, 40, 60]) { const l = breakLines(s, room, w); assert.equal(l.join(' '), s); for (const x of l) assert.ok(w(x) <= room || !x.includes(' ')); }
  assert.deepEqual(breakLines(s, 40, w), ['Zahhak, the Serpent King, and Kaveh the', 'Blacksmith']);
  assert.deepEqual(breakLines(s, 40, w, true), ['Zahhak, the Serpent King,', 'and Kaveh the Blacksmith']);
});

test('the words on it: no long dashes, no minutes, no credits, Persian letters', () => {
  const all = [readerLayout(BOXES[0][1], newReader(), { u: DESK_U }), ...TALES.flatMap(t => t.parts.map((_, i) => readerLayout(BOXES[0][1], { ...newReader(), story: t.id, part: i }, { u: DESK_U })))];
  const words = all.flatMap(L => [...L.fixed, ...L.flow].flatMap(n => [n, ...(n.kids || [])])).flatMap(n => [n.say || '', ...(n.lines || [])]).join('\n');
  assert.ok(!/[\u2013\u2014]/.test(words));
  assert.ok(!/[كي]/.test(words));
  assert.ok(!/\bmin(utes?)?\b|wikimedia|public domain|museum|folio/i.test(words.replace(TALES.flatMap(t => t.parts.flatMap(p => p.p)).join('\n'), '')));
});
