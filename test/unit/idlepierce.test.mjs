import test from 'node:test';
import assert from 'node:assert/strict';
import { loadFigure, matrices } from './figure.mjs';
import { makePierce, HEADS, CLOTHES } from './pierce.mjs';
import { makeBody } from '../../web/src/idle/body.js';
import { MOVES, faceOf } from '../../web/src/idle/moves.js';
import { makeMove } from '../../web/src/idle/curve.js';
import { overHands } from '../../web/src/idle/cloth.js';

// Every movement, on every head he can wear: how far a hand, a finger or a sleeve goes into him, what he wears, or the
// floor, in millimetres. IDLE_FULL=1 looks every 1/30 of a second, otherwise every 1/10.
const MOST = 4, STEP = process.env.IDLE_FULL ? 1 / 30 : 1 / 10, fig = loadFigure('web/assets/behbod_v3.glb');
const WORN = { hood: ['hood', true], 'hood down': ['hood', false], tv: ['tv', false], 'tv in its hood': ['tv', true], emoji: ['emoji', false], visor: ['visor', false], mosaic: ['mosaic', true] }, looks = {};
function worst(id, head, spoil = null) {
  const rig = fig.rig(), open = rig.Q.map(q => Float64Array.from(q)); fig.clips.Idle_Loop.pose(rig, 0); const body = makeBody(rig, open), look = looks[head] ||= makePierce(fig, [...CLOTHES, ...HEADS[head]], 4);
  const made = MOVES[id]({ face: faceOf(...WORN[head]) }); spoil?.(made.tracks); const move = makeMove(made), cloth = fig.meshes.V3_pocket[0], shape = new Float64Array(cloth.pos.length); let over = null, top = 0, where = '', t = -0.7;
  if (made.tracks.cloth) { body.pose(move, 3.5); over = overHands(cloth, matrices(fig, rig), rig); }
  for (let n = 0; t <= move.secs; n++) {
    fig.clips.Idle_Loop.pose(rig, 0); rig.P[body.HIPS].set(body.stand.p); for (const [i, q] of body.stand.q) rig.Q[i].set(q); rig.fk(); body.over(1 / 30, { on: true, move: t >= 0 ? move : null, t }, [0, 0, 0], 0); t += 1 / 30; if (t < 0 || n % Math.round(STEP * 30)) continue; rig.fk();
    const k = over ? move.at(t).cloth : 0; if (over) for (let i = 0; i < shape.length; i++) shape[i] = cloth.pos[i] + (over.pos[i] - cloth.pos[i]) * k;
    for (const s of 'lr') { const r = look.look(rig, s, { shapes: over ? { V3_pocket: shape } : {}, more: (x, y) => y }), d = Math.max(r.hand, r.sleeve); if (d > top) { top = d; where = `${r.in} (${s}) at ${t.toFixed(2)} s`; } if (r.through && top < 99) { top = 99; where = `${r.through} at ${t.toFixed(2)} s`; } }
  }
  return { top, where };
}
const all = Object.keys(HEADS), JOBS = { stretch: all, neck: ['hood', 'tv in its hood'], watch: ['hood', 'tv'], nod: ['hood'], yawn: all, view: all.filter(h => h !== 'tv in its hood'), pocket: ['hood'] };
for (const [id, heads] of Object.entries(JOBS)) test(`${id}: no hand, finger or sleeve goes into anything`, () => {
  let top = { top: 0, where: 'nothing' }; for (const head of heads) { const r = worst(id, head); assert.ok(r.top <= MOST, `${head}: ${r.top.toFixed(1)} mm, ${r.where}`); if (r.top > top.top) top = { ...r, where: `${head}: ${r.where}` }; }
  console.log(`# ${id}: worst ${top.top.toFixed(1)} mm (${top.where})`);
});
test('the check sees the hands of the draft, in the belly under a flat pocket', () => {
  const flat = worst('pocket', 'hood', tr => { tr.cloth = 0; for (const [s, g] of [['l', 1], ['r', -1]]) for (const k of tr[`a${s}.P`]) if (k[0] > 1.2 && k[0] < 7) k[1] = [g * 0.072, 0.868, 0.118]; }); assert.ok(flat.top > 20, `${flat.top} mm`);
});
