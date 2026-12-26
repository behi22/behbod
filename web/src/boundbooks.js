// The songs' books as real bindings: a picture of the book without its cover, the song's pages, and the cover on its hinge, each
// put where the camera that took them stood. All of it is fetched and laid out while the house loads.
import { FORM, ROUND, bindingOf, ownSmall, keptAt } from './pure/bookform.js';

const DIR = 'assets/songbooks/', F = FORM, w = n => `calc(var(--w) * ${+n.toFixed(5)})`, T = F.board * 2 + F.pages;
const CAM = `perspective(${w(F.far)}) rotateX(${-F.tilt}deg) rotateY(${F.yaw}deg) translate3d(${w(-F.midx)}, ${w(-F.h / 2)}, ${w(T / 2)})`;
const TURN = `translateZ(${w(-F.board / 2)}) rotateY(var(--turn))`, EASE = 'cubic-bezier(.35,.05,.15,1)';

const CSS = `
.bd { position: absolute; left: 50%; top: 50%; width: 0; height: 0; --turn: 0deg; } .bk-item.open .bd { --turn: ${-F.open}deg; } .bd > * { position: absolute; } .bd canvas { display: block; width: 100%; height: 100%; }
.bd-floor { left: ${w(-ROUND.floor / 2)}; top: ${w(-F.tall / 2)}; width: ${w(ROUND.floor)}; height: ${w(F.tall)}; background: url('${DIR}shadow-closed.webp') 0 0 / 100% 100%; transition: opacity .8s ${EASE}; } .bd-floor + .bd-floor { opacity: 0; background-image: url('${DIR}shadow-open.webp'); } .bk-item.open .bd-floor { opacity: 0; } .bk-item.open .bd-floor + .bd-floor { opacity: 1; }
.bd-body { left: ${w(-F.wide / 2)}; top: ${w(-F.tall / 2)}; width: ${w(F.wide)}; height: ${w(F.tall)}; }
.bd-page, .bd-cover { left: 0; top: 0; transform-origin: 0 0; backface-visibility: hidden; }
.bd-page { width: ${w(0.955)}; height: ${w(1.382)}; background: #f4f1e8; border-radius: 0 2px 2px 0; transform: ${CAM} translate3d(var(--x, 0px), var(--y, ${w(0.016)}), ${w(-F.board)}) rotateZ(var(--r, 0deg)); transition: transform .85s ${EASE}; box-shadow: 0 0 0 .5px rgba(60,45,25,.35), 3px 5px 12px rgba(0,0,0,.34); overflow: hidden; }
.bd-page::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, rgba(18,16,30,.16) 4%, rgba(18,16,30,.34) 40%, rgba(18,16,30,.20) 54%, rgba(18,16,30,.05) 68%, rgba(255,246,232,.10) 82%, rgba(18,16,30,.13)), linear-gradient(180deg, rgba(255,248,236,.10), rgba(20,20,40,.16)); }
.bk-item.open .bd-page { transition-delay: .12s; } .bk-item.open .bd-page.p1 { --x: calc(${w(1.03)} * var(--fan)); --y: ${w(0.034)}; --r: 3deg; transition-delay: .2s; } .bk-item.open .bd-page.p2 { --x: calc(${w(0.92)} * var(--fan)); --y: ${w(0.022)}; --r: 1.5deg; transition-delay: .16s; } .bk-item.open .bd-page.p3 { --x: calc(${w(0.80)} * var(--fan)); --y: ${w(0.012)}; }
.bd-cover { width: ${w(1 + 2 * ROUND.side)}; height: ${w(F.h + ROUND.head + ROUND.foot)}; transform: ${CAM} ${TURN} translate3d(${w(-ROUND.side)}, ${w(-ROUND.head)}, ${w(F.board / 2)}); transition: transform .85s ${EASE}; }
.bd-edge { position: absolute; left: ${w(1 + ROUND.side - 0.005)}; top: ${w(ROUND.head)}; width: ${w(0.02)}; height: ${w(F.h)}; transform: scaleX(0); transform-origin: 0 0; transition: transform .85s ${EASE}; } .bk-item.open .bd-edge { transform: none; }
.bd-shine { position: absolute; left: ${w(ROUND.side)}; top: ${w(ROUND.head)}; width: ${w(1)}; height: ${w(F.h)}; overflow: hidden; } .bd-shine i { position: absolute; inset: -10% -60%; background: linear-gradient(104deg, rgba(255,255,255,0) 38%, rgba(236,244,255,.20) 49%, rgba(236,244,255,.05) 60%, rgba(255,255,255,0) 68%); transform: translateX(-62%); transition: transform 1.1s ${EASE}; } .bk-item.open .bd-shine i { transform: translateX(16%); }
@media (prefers-reduced-motion: reduce) { .bd-page, .bd-cover, .bd-edge, .bd-floor, .bd-shine i { transition: none !important; } }
`;
const el = (tag, cls = '', ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; };
const kept = new Map(), files = new Map(), all = [];
// A file is fetched and opened once for every picture drawn from it, and let go after the last of them.
function opened(url) {
  let f = files.get(url);
  if (!f) { f = { users: 0, img: fetch(DIR + url).then(r => { if (!r.ok) throw new Error(`${url} ${r.status}`); return r.blob(); }).then(b => createImageBitmap(b)) }; files.set(url, f); }
  f.users++; return f;
}
// Every picture keeps its own canvas, drawn while the house loads, so none is decoded in front of anyone.
function picture(key, url, px, draw = (g, img, c) => g.drawImage(img, 0, 0, c.width, c.height)) {
  let c = kept.get(key);
  if (!c) {
    c = el('canvas'); kept.set(key, c);
    const f = opened(url);
    all.push(f.img.then(img => { [c.width, c.height] = px(img); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; draw(g, img, c); if (!--f.users) { img.close(); files.delete(url); } })
      .catch(e => { files.delete(url); console.warn('[loft] a book is missing its picture', e.message); }));
  }
  return c;
}
const scaled = k => img => { const s = Math.min(1, keptAt(Math.min(innerWidth, innerHeight) <= 520, devicePixelRatio) * k / img.width); return [Math.round(img.width * s), Math.round(img.height * s)]; };
// Made small by halves: in one step the weave of the cloth would leave a grid on it.
function halved(g, img, c, [x, y, w, h] = [0, 0, img.width, img.height]) {
  let from = img, k = 1; while (w / (k * 2) > c.width * 1.5) k *= 2;
  for (; k > 1; k /= 2) { const s = el('canvas'); s.width = c.width * k; s.height = c.height * k; const q = s.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(from, x, y, w, h, 0, 0, s.width, s.height); from = s; [x, y, w, h] = [0, 0, s.width, s.height]; }
  g.drawImage(from, x, y, w, h, 0, 0, c.width, c.height);
}
const file = (set, id) => `${set}/${bindingOf(id)}`;
const front = [ROUND.side / (1 + 2 * ROUND.side), ROUND.head / (F.h + ROUND.head + ROUND.foot), 1 / (1 + 2 * ROUND.side), F.h / (F.h + ROUND.head + ROUND.foot)];
const cut = (img, [x, y, a, b]) => [x * img.width, y * img.height, a * img.width, b * img.height];

// One song's book, the first page on top; `pages` only for one that opens.
export function boundBook(set, id, pages = []) {
  const f = file(set, id), at = `${set}:${id}:`;
  return el('div', 'bd', el('div', 'bd-floor'), ...(pages.length ? [el('div', 'bd-floor')] : []),
    el('div', 'bd-body', picture(`${at}body`, `${f}-body.webp`, scaled(F.wide))), ...pages.map((p, n) => el('div', `bd-page p${n + 1}`, ...(p ? [p] : []))),
    // The board's own edge, seen once it turns: the last of its front, darker, with room beside it so the line stays smooth.
    el('div', 'bd-cover', picture(`${at}cover`, `${f}.webp`, scaled(1 + 2 * ROUND.side)), ...(pages.length ? [el('div', 'bd-edge', picture(`${at}edge`, `${f}.webp`, () => [24, 512], (g, img, c) => { g.drawImage(img, ...cut(img, [front[0] + front[2] * 0.978, front[1], front[2] * 0.012, front[3]]), 0, 0, 13, c.height); g.fillStyle = 'rgba(6,8,18,.34)'; g.fillRect(0, 0, 13, c.height); }))] : []), el('div', 'bd-shine', el('i'))));
}
// The closed book on the shelf: its cover laid flat, its ribbon over the head of it, as sharp as the screen can show it.
export const boundSmall = (set, id) => picture(`${set}:${id}:small`, `${file(set, id)}${ownSmall(set, id) ? '-small' : ''}.webp`, img => { const w = Math.min(img.width, Math.round(140 * Math.max(1, Math.min(2, devicePixelRatio)))); return [w, Math.round((w * img.height) / img.width)]; }, halved);
// Its front alone, for the piano's screen; a plain one with no song chosen.
export const boundFront = (set, id) => picture(`${set}:${id}:front`, `${file(set, id)}.webp`, () => [132, 187], (g, img, c) => halved(g, img, c, cut(img, front)));
export function boundStyle() { if (!document.getElementById('bd-css')) { const s = el('style', '', CSS); s.id = 'bd-css'; document.head.append(s); } }
export const boundReady = () => Promise.all(all);
