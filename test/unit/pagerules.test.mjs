import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Rules inside files that need the browser's three.js. Each is taken out of its file as it stands and run here, so a merge that loses one shows at once.
const read = f => readFileSync(new URL(`../../web/${f}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const only = (src, re) => { const all = [...src.matchAll(re)]; assert.equal(all.length, 1, `${re} is there ${all.length} times`); return all[0][1]; };

test('pieces that stay by themselves: one drawn many times over is never melted into a single one', () => {
  const rule = new Function('o', 'm', 'isScreen', 'pinned', `return ${only(read('src/world.js'), /\n    if \((!o\.parent \|\| .*)\) continue;\n/g)};`);
  const look = { isMeshBasicMaterial: true }, stays = (more, m = look) => !!rule({ parent: {}, name: 'cup', ...more }, m, n => n === 'tv', o => o.name === 'hand');
  assert.equal(stays({}), false, 'a plain piece is drawn together with the others of its colour');
  assert.equal(stays({ isInstancedMesh: true }), true, 'the 47 downlights are one piece each time');
  for (const name of ['shell_baked', 'tv', 'hand', 'unlock_kit']) assert.equal(stays({ name }), true, name);
  assert.equal(stays({}, { ...look, map: {} }), true, 'one with a picture');
  assert.equal(stays({}, { ...look, transparent: true }), true, 'one that is see-through');
});

test('the downlights glow with the lamps: both layers follow the switch itself, in every fitting', async () => {
  const src = read('src/downlights.js'), made = [];
  class Any { constructor(...a) { Object.assign(this, a[0]); } setAttribute() { return this; } setIndex() { return this; } makeScale() { return this; } setPosition() { return this; } }
  class Drawn { constructor(geometry, material, count) { Object.assign(this, { material, count, at: [] }); made.push(this); } setMatrixAt(i) { this.at.push(i); } }
  globalThis.downlightStand = { THREE: { Vector3: Any, Matrix4: Any, BufferGeometry: Any, Float32BufferAttribute: Any, PlaneGeometry: Any, ShaderMaterial: Any, InstancedMesh: Drawn }, b2t: (...p) => p };
  const glow = new URL('../../web/src/pure/downglow.js', import.meta.url);
  const alone = `const { THREE, b2t } = globalThis.downlightStand;\n${src.replace(/^import .* from '(three|\.\/engine\.js)';\n/gm, '').replace("'./pure/downglow.js'", `'${glow}'`)}`;
  const { lightDownlights } = await import(`data:text/javascript,${encodeURIComponent(alone)}`);
  delete globalThis.downlightStand;
  const lamp = { value: 0 }, added = [];
  lightDownlights({ add: o => added.push(o) }, { at: [[1, 2, 6.5, 1], [3, 2, 2.75, 0.8]] }, lamp);
  assert.deepEqual(added.map(o => [o.name, o.count, o.at.length]), [['downlight_glow', 2, 2], ['downlight_halo', 2, 2]]);
  for (const { name, material: m } of made) {
    assert.equal(m.uniforms.uLamp, lamp, `${name} holds the switch, not a copy of it`);
    assert.match(m.fragmentShader, /gl_FragColor = vec4\(uWarm \* uLamp \* /, `${name} is dark with the lamps off`);
  }
  assert.match(read('main.js'), /\nlightDownlights\(scene, meta\.downlights, lights\.uniforms\.bulb\);\n/, 'the page hands over the lamps\' switch');
});

test('asleep, Jessi lies the right way up: only a roll she was asked for turns her over', () => {
  const src = read('src/creatures.js'), poses = JSON.parse(only(src, /\nconst POSES = (\[.*\]);/g).replaceAll("'", '"'));
  const turn = new Function('q', 'a', `return ${only(src, /\n    a\.body\.rotation\.z = (.*);/g)};`);
  const over = p => Math.abs(turn({ ...Object.fromEntries(poses.map(k => [k, 0])), ...(p && { [p]: 1 }) }, {}));
  assert.equal(over(), 0);
  assert.deepEqual(poses.filter(p => over(p) > 0.3), ['roll']);
  assert.doesNotMatch(only(src, /\n  function lieDown\(\) \{(.*)\}\n/g), /want|roll|back/);
});
