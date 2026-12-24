import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PLACES, WALLS, SPOTS, FEAST_SPOTS, SAYS, FEASTS, feastAt, addPersia, makeSayer, dotSize } from '../../web/src/pure/persia.js';
import { nowruz, EVENTS } from '../../web/src/pure/calendar.js';
import { makeInteract } from '../../web/src/pure/interact.js';
import { makeCollision } from '../../web/src/pure/collide.js';
import { CHARMS, CHARM, isOpen, readKit } from '../../web/src/pure/smith.js';
import { checkLayout } from '../../web/src/pure/layoutcheck.js';
import { makeNav } from '../../web/src/pure/nav.js';

const WORLD = JSON.parse(readFileSync(new URL('../../web/assets/world.json', import.meta.url), 'utf8'));
const fresh = () => JSON.parse(JSON.stringify(WORLD));
// About noon in Vancouver on a date, as a moment (UTC-8, or UTC-7 since BC kept its summer time: the same day either way).
const van = (y, m, d, h = 12) => new Date(Date.UTC(y, m - 1, d, h + 8));
const day = t => new Date(t).toISOString().slice(0, 10);

test('the haft-sin is out from Chaharshanbe Suri to Sizdah Bedar, and only then', () => {
  for (const y of [2026, 2027, 2028, 2031]) {
    const n = nowruz(y), suri = EVENTS.find(e => e.id === 'suri').span(y)[0], last = n + 12 * 864e5;
    const at = t => feastAt(new Date(t + 20 * 3600e3));
    assert.equal(at(suri), 'haftsin', `${y} suri ${day(suri)}`);
    assert.equal(at(n), 'haftsin', `${y} nowruz ${day(n)}`);
    assert.equal(at(last), 'haftsin', `${y} sizdah ${day(last)}`);
    assert.equal(at(suri - 864e5), null, `${y} the day before suri`);
    assert.equal(at(last + 864e5), null, `${y} the day after sizdah`);
    assert.ok(n - suri >= 864e5 && n - suri <= 8 * 864e5, `${y}: suri falls in the week before nowruz`);
  }
  // The day of the spring equinox in Tehran, the next day when it falls after noon there: 1 Farvardin.
  assert.equal(day(nowruz(2026)), '2026-03-21');
  assert.equal(day(nowruz(2027)), '2027-03-21');
  assert.equal(day(nowruz(2028)), '2028-03-20');
});

test('the Yalda table is out on the house\'s Yalda days, the solstice night among them', () => {
  assert.equal(feastAt(van(2026, 12, 20)), 'yalda');
  assert.equal(feastAt(van(2026, 12, 21, 20)), 'yalda');
  assert.equal(feastAt(van(2026, 12, 19)), null);
  assert.equal(feastAt(van(2026, 12, 22)), null);
  // Days are Vancouver's: 22 December at 05:00 UTC is still the 21st there.
  assert.equal(feastAt(new Date(Date.UTC(2026, 11, 22, 5))), 'yalda');
  assert.equal(feastAt(new Date(Date.UTC(2026, 11, 22, 9))), null);
  for (const [m, d] of [[1, 1], [6, 21], [9, 23], [11, 18], [3, 5]]) assert.equal(feastAt(van(2027, m, d)), null, `${m}/${d}`);
});

test('?holiday= previews a table: Nowruz, Suri and Sizdah the haft-sin, Yalda its own, anything else none', () => {
  for (const h of ['nowruz', 'suri', 'sizdah']) assert.equal(feastAt(van(2026, 7, 1), h), 'haftsin');
  assert.equal(feastAt(van(2026, 7, 1), 'yalda'), 'yalda');
  // A forced other holiday hides the table even on its real days, like the rest of the house's look.
  assert.equal(feastAt(van(2026, 3, 21), 'halloween'), null);
  assert.equal(feastAt(van(2026, 12, 20), 'nonsense'), null);
  assert.equal(feastAt(van(2026, 12, 20), ''), 'yalda');
  assert.deepEqual(Object.keys(FEASTS), ['haftsin', 'yalda']);
});

test('the pieces join the house: one collider for the shelf, their E spots, the table\'s only on its day', () => {
  const meta = fresh(), before = meta.interact.length, cols = meta.colliders.length;
  const got = addPersia(meta, null);
  assert.equal(meta.colliders.length, cols + 1);
  assert.equal(meta.interact.length, before + SPOTS.length);
  assert.equal(got.feast, null);
  const yal = fresh(); addPersia(yal, 'yalda');
  assert.equal(yal.interact.at(-1).id, 'yalda');
  for (const bad of ['bogus', '__proto__', 'constructor', '']) assert.equal(addPersia(fresh(), bad).feast, null, bad);
  // Copies: changing what was added never changes the module's own lists.
  meta.interact.at(-1).at[0] = 99;
  assert.notEqual(SPOTS.at(-1).at[0], 99);
});

test('each E spot is reached from where you stand, and nothing else of the house\'s is nearer there', () => {
  for (const feast of ['haftsin', 'yalda']) {
    const meta = fresh();
    addPersia(meta, feast);
    const things = makeInteract(meta.interact), col = makeCollision(meta);
    for (const s of [...SPOTS, FEAST_SPOTS[feast]]) {
      const p = { x: s.at[0], y: s.at[2], z: -s.at[1] };
      assert.equal(things.nearest(p)?.id, s.id, s.id);
      // The spot is open floor: standing there runs into nothing.
      assert.ok(!col.boxes.some(b => !b.off && p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 && p.y + 0.5 > b.y0 && p.y + 0.5 < b.y1), `${s.id} stands in a collider`);
    }
  }
});

test('the shelf fits its corner: between the bookcase and the partition, under the collection case above', () => {
  const meta = fresh(), [x0, y0, z0] = PLACES.shelf.min, [x1, y1, z1] = PLACES.shelf.max;
  const solid = meta.colliders.filter(c => c.kind === 'solid');
  const overlaps = c => c.min[0] < x1 && c.max[0] > x0 && c.min[1] < y1 && c.max[1] > y0 && c.min[2] < z1 && c.max[2] > z0;
  assert.deepEqual(solid.filter(overlaps).map(c => c.name), []);
  const shelfE = meta.colliders.find(c => c.name === 'bookshelf_e'), part = meta.colliders.find(c => c.name === 'wall_partition');
  assert.ok(x0 >= shelfE.max[0] && x1 <= part.min[0], 'beside the bookcase, short of the partition');
  assert.ok(y0 >= 0 && y1 <= shelfE.max[1], 'no deeper than the bookcase');
});

test('with the pieces in, the house still passes its layout check and every old E spot is reached the same way', () => {
  for (const feast of [null, 'haftsin', 'yalda']) { const meta = fresh(); addPersia(meta, feast); assert.deepEqual(checkLayout(meta), [], String(feast)); }
  const before = fresh(), after = fresh();
  addPersia(after, null);
  const length = p => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
  for (const open of [false, true]) {
    const off = n => n === 'slider_slide' || (open && n === 'secret_door');
    const A = makeNav(before, { off }), B = makeNav(after, { off }), from = [4, 7, 0];
    for (const it of before.interact) {
      const a = A.path(from, it.at), b = B.path(from, it.at);
      assert.equal(!!b, !!a, it.id);
      if (a) assert.ok(Math.abs(length(b) - length(a)) < 0.3, `${it.id}: ${length(a).toFixed(2)} m before, ${length(b).toFixed(2)} m after`);
    }
  }
});

// How far a point on the wall is from a rectangle on it, 0 inside.
const away = ([u, v], [u0, u1], [v0, v1]) => Math.hypot(Math.max(u0 - u, 0, u - u1), Math.max(v0 - v, 0, v - v1));

test('the sun over the stairs hangs clear of the project frames, the kilim, the chimney, the beam and the rail', () => {
  const meta = fresh(), { center: [, y, z], r } = PLACES.simorgh;
  for (const [name, w] of Object.entries(meta.screens).filter(([k]) => /^proj\d$/.test(k))) {
    const gap = away([y, z], [w.center[1] - w.w / 2, w.center[1] + w.w / 2], [w.center[2] - w.h / 2, w.center[2] + w.h / 2]) - r;
    assert.ok(gap > 0.08, `${name}: ${gap.toFixed(3)} m`);
  }
  assert.equal(Object.keys(meta.screens).filter(k => /^proj\d$/.test(k)).length, 5);
  assert.ok(y - r > 4.5 + 1, 'north of the mezzanine, and of the kilim beside it');
  assert.ok(y + r < meta.colliders.find(c => c.name === 'chimney').min[1] - 0.3, 'south of the chimney');
  assert.ok(z + r < 6.18 - 0.1, 'under the beam');
  assert.ok(z - r > 3.0, 'above the stairs\' own frames');
});

test('the painting hangs in the gap on the mezzanine wall, between the trophy shelf and the wardrobe, its lamp under the ceiling', () => {
  const meta = fresh(), { center: [x, , z], w, h, lamp } = PLACES.miniature;
  const walls = meta.walls.filter(q => q.wall === 's_mezz');
  assert.ok(walls.length);
  for (const q of walls) assert.ok(x + w / 2 <= q.u[0] || x - w / 2 >= q.u[1], q.name);
  assert.ok(z - h / 2 > 3.4 && z + lamp < 6.3);
});

test('the wall behind each piece takes its shadow with room round it, and never runs past the wall\'s own ends', () => {
  const { center: [, y, z], r } = PLACES.simorgh, S = WALLS.sun;
  assert.ok(S.u[0] < y - r - 0.6 && S.u[1] > y + r + 0.6 && S.z[0] < z - r - 0.6 && S.z[1] > z + r + 0.08);
  const chimney = fresh().colliders.find(c => c.name === 'chimney');
  assert.ok(S.u[1] <= chimney.min[1] && S.z[1] < 6.18, 'up to the chimney and the beam');
  const { center: [x, , up], w, h, lamp } = PLACES.miniature, F = WALLS.frame;
  assert.ok(F.u[0] < x - w / 2 - 0.1 && F.u[1] > x + w / 2 + 0.1 && F.z[0] < up - h / 2 - 0.1 && F.z[1] > up + lamp);
});

// What each file may weigh, in KB, and the most triangles in it.
const FILES = { 'sun.glb': [2200, 150000], 'sun-phone.glb': [1200, 80000], 'sun-far.glb': [70, 7000], 'frame.glb': [1500, 135000], 'frame-phone.glb': [900, 75000], 'frame-far.glb': [40, 3000], 'sun-room.webp': [60], 'frame-room.webp': [60], 'blossom.webp': [20], 'painting.webp': [1200] };
const asset = name => new URL(`../../web/assets/persia/${name}`, import.meta.url);
const model = url => { const b = readFileSync(url); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); };
// Two pictures of the walls behind them come along only while the house's own walls were baked without the pieces.
if (!model(new URL('../../web/assets/zones/shell.glb', import.meta.url)).scenes[0].extras?.holds?.includes('wall pieces')) Object.assign(FILES, { 'sun-wall.webp': [400], 'frame-wall.webp': [200] });

test('the wall pieces weigh what they should, on a computer and on a phone', () => {
  assert.deepEqual(readdirSync(asset('.')).sort(), Object.keys(FILES).sort());
  const triangles = {};
  for (const [name, [kb, most]] of Object.entries(FILES)) {
    const b = readFileSync(asset(name));
    assert.ok(b.length > 500 && b.length <= kb * 1024, `${name}: ${Math.round(b.length / 1024)} KB`);
    if (!most) continue;
    const g = model(asset(name)), n = g.meshes.flatMap(m => m.primitives).reduce((s, p) => s + g.accessors[p.indices].count / 3, 0);
    triangles[name] = n;
    assert.ok(n > most / 3 && n <= most, `${name}: ${n} triangles`);
    // Every corner carries its paint, its light and what it is made of.
    for (const p of g.meshes.flatMap(m => m.primitives)) for (const k of ['POSITION', 'NORMAL', '_PAINT', '_LIT', '_MADE', '_ON']) assert.ok(k in p.attributes, `${name} ${k}`);
    assert.equal(g.scenes[0].extras.on.length, 4);
  }
  assert.ok(triangles['sun-phone.glb'] < triangles['sun.glb'] * 0.6 && triangles['frame-phone.glb'] < triangles['frame.glb'] * 0.6, 'a phone gets fewer');
});

test('each piece is where its place says, by the corners in its file', () => {
  const box = name => {
    const g = model(asset(name));
    return part => {
      const node = g.nodes.find(q => q.name === part), a = g.accessors[g.meshes[node.mesh].primitives[0].attributes.POSITION];
      const [s, t] = [node.scale || [1, 1, 1], node.translation || [0, 0, 0]], k = a.normalized ? 32767 : 1;
      return [a.min, a.max].map(m => m.map((v, i) => v / k * s[i] + t[i]));
    };
  };
  for (const name of ['sun.glb', 'sun-phone.glb']) {
    const { center: [, y, z], r } = PLACES.simorgh, [lo, hi] = box(name)('sun');
    for (const [got, want] of [[-hi[2], y - r], [-lo[2], y + r], [lo[1], z - r], [hi[1], z + r]]) assert.ok(Math.abs(got - want) < 0.004, `${name}: ${got} for ${want}`);
    assert.ok(lo[0] > 0.01 && hi[0] < 0.12, `${name}: off the wall ${lo[0]} to ${hi[0]}`);
    const [a, b] = box(name)('sun_spots');
    assert.ok(b[1] > 6.17 && b[1] <= 6.1801 && a[1] > 5.95 && -b[2] > 6.4 && -a[2] < 6.6, 'the spots hang under the beam, no wider than it');
  }
  for (const name of ['frame.glb', 'frame-phone.glb']) {
    const { center: [x, , z], w, h, lamp } = PLACES.miniature, [lo, hi] = box(name)('frame');
    assert.ok(Math.abs(lo[0] - (x - w / 2)) < 0.004 && Math.abs(hi[0] - (x + w / 2)) < 0.004 && Math.abs(lo[1] - (z - h / 2)) < 0.004, `${name}: ${lo} ${hi}`);
    assert.ok(hi[1] <= z + lamp && hi[1] > z + h / 2 + 0.05 && hi[2] <= 0.005 && lo[2] > -0.25, `${name}: ${lo} ${hi}`);
  }
});

test('the words: plain, no dashes, the facts the cards must carry', () => {
  const all = Object.values(SAYS).flat();
  for (const s of all) { assert.ok(!/[\u2013\u2014]/.test(s), s); assert.ok(s.length <= 330, `${s.length}: ${s}`); }
  assert.match(SAYS.persia_shelf[0], /539 BCE/);
  assert.match(SAYS.persia_shelf[0], /Babylon/);
  assert.match(SAYS.persia_shelf[0], /British Museum/);
  assert.match(SAYS.persia_shelf[0], /return of deported peoples/);
  assert.match(SAYS.persia_shelf[1], /Apadana/);
  assert.match(SAYS.persia_shelf[1], /two bulls/);
  for (const w of ['sabzeh', 'samanu', 'senjed', 'sir', 'sib', 'somagh', 'serkeh', 'mirror', 'goldfish']) assert.match(SAYS.haftsin[0], new RegExp(w, 'i'), w);
  for (const w of ['longest night', 'pomegranates', 'watermelon', 'Hafez']) assert.match(SAYS.yalda[0], new RegExp(w), w);
  for (const w of ['Simorgh', 'Zal', 'feather', '2,660 glazed tiles', 'mortar', 'Isfahan']) assert.match(SAYS.simorgh[0], new RegExp(w), w);
  for (const w of ['Rostam', 'White Div', 'Seven Labours', 'Olad', 'Rakhsh']) assert.match(SAYS.miniature[0], new RegExp(w), w);
  for (const s of [...SPOTS, ...Object.values(FEAST_SPOTS)]) assert.ok(SAYS[s.id], `${s.id} has words`);
});

test('pressing E: the shelf gives its two cards in turn, the others the same line, anything else nothing', () => {
  const say = makeSayer();
  assert.equal(say('persia_shelf'), SAYS.persia_shelf[0]);
  assert.equal(say('persia_shelf'), SAYS.persia_shelf[1]);
  assert.equal(say('persia_shelf'), SAYS.persia_shelf[0]);
  assert.equal(say('simorgh'), SAYS.simorgh[0]);
  assert.equal(say('simorgh'), SAYS.simorgh[0]);
  for (const id of ['tv', 'desk', 'holiday', '__proto__', 'constructor', 'toString', undefined]) assert.equal(say(id), null, String(id));
});

test('the wall behind each piece is the same stretch in the page and where Blender lights it', () => {
  const py = readFileSync(new URL('../../blender/build_persia.py', import.meta.url), 'utf8');
  for (const [name, { u, z }] of Object.entries(WALLS)) {
    const m = py.match(new RegExp(`'${name}': \\(\\(([\\d.]+), ([\\d.]+)\\), \\(([\\d.]+), ([\\d.]+)\\)`));
    assert.deepEqual(m.slice(1).map(Number), [...u, ...z], name);
  }
});

test('the prompt sits on each wall piece itself', () => {
  for (const id of ['simorgh', 'miniature']) {
    const { mark } = SPOTS.find(s => s.id === id), [x, y, z] = PLACES[id].center, reach = PLACES[id].r ?? PLACES[id].w / 2 + 0.2;
    assert.ok(Math.hypot(mark.x - x, mark.y - z, -mark.z - y) <= reach + 0.01, id);
  }
});

test('how much of a wall piece one dot covers: more from further off, less on a finer screen or through a longer lens', () => {
  const turn = 1 / Math.tan(55 * Math.PI / 360);
  assert.ok(Math.abs(dotSize(2, turn, 1800) - 0.001157) < 1e-6);
  assert.equal(dotSize(4, turn, 1800), 2 * dotSize(2, turn, 1800));
  assert.equal(dotSize(2, turn, 900), 2 * dotSize(2, turn, 1800));
  assert.equal(dotSize(2, 2 * turn, 1800), dotSize(2, turn, 1800) / 2);
  assert.equal(dotSize(0, turn, 1800), 0, 'touching it');
});

test('the Simorgh feather: a charm anyone can hang, which says where it comes from', () => {
  const f = CHARM.feather;
  assert.equal(CHARMS.at(-1), f);
  assert.ok(isOpen(f, 0) && !f.unlock, 'free');
  assert.match(f.about, /Simorgh/); assert.match(f.about, /Zal/);
  assert.ok(!/[\u2013\u2014]/.test(f.about + f.name));
  assert.equal(readKit({ charm: 'feather' }).charm, 'feather', 'a saved feather comes back');
  assert.ok(CHARMS.filter(c => c.about).every(c => c.id === 'feather'), 'only the feather carries a line of its own');
});
