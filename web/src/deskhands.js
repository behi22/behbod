import * as THREE from 'three';
import { KEYS, keyFor, keysForText, fingerFor, HOME, spotOn, strokeAt, advance, TRAVEL, DESK } from './pure/typing.js';
import { inSlices, whenIdle } from './pure/slices.js';
import { prepare } from './range/room.js';

// My hands at the desk, seen from my own eyes once the camera has glided in: fetched and made ready in quiet moments
// as I come to the desk (`ready`), or as I sit if I got there some other way, they come up onto the keyboard as my
// body leaves the view. While I type at the terminal or play a desk game both hands are on the keys, each key press
// made by the finger that touch-types it, the key going down under it; otherwise the right hand is on the mouse
// (right of the keyboard) and the left rests beside the keys. While Pishi has the keyboard (`taken`: jumping onto it,
// sitting on it, jumping off) they go back down into my lap, what I type still typing. Same soft white, same hoodie as
// me.
const FINGER_KEYS = ['index', 'middle', 'ring', 'pinky', 'thumb'];
const lerpA = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
// Where each forearm runs from its wrist: back toward me, down and out, so the sleeves drop out of the way of the
// keys nearest me rather than lying over them.
const ELBOW = { back: 0.24, down: 0.09, out: 0.11 };
// A key press that named a key: an input's text changing just after it is that same press, not another.
const SAME_PRESS = 0.15;
// The desk lamps sit about 40 cm from my watch: in its own copy of each material their direct highlight is held to a
// glint (linear light), so polished gold never blooms into a blob.
const GLINT = 1.2;
const glint = m => Object.assign(m.clone(), {
  onBeforeCompile: sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n  reflectedLight.directSpecular = min( reflectedLight.directSpecular, vec3( ${GLINT.toFixed(2)} ) );`); },
  customProgramCacheKey: () => 'desk-glint',
});

export function makeDeskHands({ scene, world, me, renderer, camera, playing = () => false, lamp = () => 1, taken = () => false }) {
  let kit = null, readying = null, seated = false, free = true, shown = 0, typing = 0, lastKey = -1e9, named = -1e9, clock = 0, clicks = 0;
  const group = new THREE.Group(), strokes = [], texts = new WeakMap(), rise = new Float32Array(KEYS.length);
  // The keys' press, shared with the lit legends over them (kblegends.js).
  const press = scene.getObjectByName('kb_legends')?.userData.press || new Float32Array(KEYS.length);
  group.name = 'desk_hands';
  group.visible = false;

  // The keyboard's middle on the desk is where the hands' desk space starts (x toward the monitor, y up, z right): the
  // glow under the keyboard is its own mesh, centred under it 6 mm over the desk.
  function origin() {
    const g = world.deskThings.find(o => o.name === 'kb_glow'), c = new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3());
    return c.setY(c.y - 0.006);
  }
  // The key a point on the desk keyboard's caps belongs to (desk space), or -1. Whatever stands on a cap (the
  // pomegranate on Escape) is part of it and goes down with it whole.
  function capAt(v) {
    if (v.y < DESK.key.top - DESK.key.h - 0.0006 || v.y > DESK.key.top + 0.02) return -1;
    for (const k of KEYS) if (Math.abs(v.x - k.x) <= k.d / 2 + 0.0006 && Math.abs(v.z - k.z) <= k.w / 2 + 0.0006) return k.index;
    return -1;
  }
  // The keys are baked into the studio's one mesh: each of their corners learns which key it belongs to, a few
  // thousand at a time, so a press can push just that key down, keeping its baked light.
  async function keysPress(o) {
    let mesh = null;
    scene.traverse(m => { if (m.isMesh && m.name === 'studio_baked') mesh = m; });
    if (!mesh) return;
    const g = mesh.geometry, p = g.attributes.position, idx = new Float32Array(p.count).fill(-1), v = new THREE.Vector3(), rows = [];
    mesh.updateMatrixWorld(true);
    for (let i = 0; i < p.count; i += 2048) rows.push(i);
    await inSlices(rows, from => {
      for (let i = from; i < Math.min(p.count, from + 2048); i++) {
        const k = idx[i] = capAt(v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).sub(o));
        // A finger stroking a key with something standing on it lands on that, as high as it stands under the finger.
        if (k >= 0 && v.y > DESK.key.top) {
          const f = fingerFor(KEYS[k]), [x, z] = spotOn(KEYS[k], f.side, f.digit);
          if (Math.hypot(v.x - x, v.z - z) < 0.004) rise[k] = Math.max(rise[k], v.y - DESK.key.top);
        }
      }
    }, { rest: whenIdle });
    // Down in the mesh's own axes, a metre long in the room's.
    const down = new THREE.Vector3(0, -1, 0).applyMatrix3(new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld).invert());
    const m = mesh.material, before = m.onBeforeCompile, key = m.customProgramCacheKey;
    const U = { uPress: { value: press }, uDown: { value: down } };
    const keyed = {
      onBeforeCompile: (sh, r) => {
        before.call(m, sh, r);
        Object.assign(sh.uniforms, U);
        sh.vertexShader = `attribute float aKey;\nuniform float uPress[${press.length}];\nuniform vec3 uDown;\n` + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aKey >= 0.0) transformed += uDown * uPress[int(aKey + 0.5)];');
      },
      customProgramCacheKey: () => key.call(m) + '-keys',
    };
    // The pressing shader is built first for a stand-in, so the studio changes over to it with nothing left to build.
    await prepare(renderer, new THREE.Mesh(g, Object.assign(m.clone(), keyed)), camera, { into: scene, rest: whenIdle });
    g.setAttribute('aKey', new THREE.BufferAttribute(idx, 1));
    Object.assign(m, keyed);
    m.needsUpdate = true;
  }

  async function build() {
    await whenIdle();
    const [{ loadHand, makeRealHand, makeSleeve, makeWatch, handMaterial }, { DESK_POSES, KEYS: TABLE }] = await Promise.all([import('./realhand.js'), import('./pure/realposes.js')]);
    await whenIdle();
    const geo = await loadHand();
    await whenIdle();
    const mats = {};
    me.root.traverse(o => { for (const m of o.material ? [].concat(o.material) : []) mats[m.name] ||= m; });
    // My soft white, the same as at the range; it dims with the lamps by hand.
    const toy = handMaterial('toy');
    const hands = {};
    // Each hand and each sleeve in a quiet moment of its own.
    for (const side of ['left', 'right']) {
      await whenIdle();
      const h = makeRealHand(side, geo, toy);
      await whenIdle();
      h.root.getObjectByName(`${side}_arm`).add(makeSleeve({ cloth: mats.M_Hoodie, rib: mats.M_Hoodie_Rib || mats.M_Hoodie }));
      if (side === 'right') h.root.getObjectByName('right_arm').add(makeWatch(me.watchKit(), glint));
      group.add(h.root);
      hands[side] = h;
    }
    await whenIdle();
    const o = origin();
    group.position.copy(o);
    scene.add(group);
    await keysPress(o);
    // Their own shaders and the soft light they are drawn with, made ready before they first show.
    await prepare(renderer, group, camera, { into: scene, rest: whenIdle });
    renderer.initTexture(toy.matcap);
    kit = { hands, P: DESK_POSES, TABLE, base: o.clone(), toy, white: toy.color.clone() };
  }
  // Fetches and builds the hands once, a piece at a time in quiet moments; asked again, it is the same promise.
  function ready() {
    readying ||= build().catch(e => console.warn('[loft] the desk hands did not load', e));
    return readying;
  }

  // A key's stroke, by the finger that touch-types it. A finger strokes one key at a time, so keys typed faster than it
  // can follow wait their turn, two at most: the hands keep up with the typing.
  function stroke(key) {
    const f = fingerFor(key);
    lastKey = clock;
    if (!free || strokes.filter(x => x.side === f.side && x.digit === f.digit).length > 2) return;
    strokes.push({ ...f, key, t: 0, away: HOME[f.side][f.digit] !== key.id });
  }
  // A key pressed while I sit: its finger strokes it. Every key this board has counts; ones it has not are left alone.
  addEventListener('keydown', e => {
    if (!seated || e.repeat) return;
    const key = keyFor(e.code, e.key);
    if (!key) return;
    named = clock;
    stroke(key);
  }, true);
  // Some phones' keyboards name no key (Android's often say "Unidentified"): there the change in what a box holds is
  // what was typed, each character added or taken away a stroke. Its text is read just before each such change, so a
  // line the page sets itself (Enter clearing it, the history, the fill chip) is never taken for typing.
  addEventListener('beforeinput', e => { const box = e.target; if (box instanceof HTMLInputElement || box instanceof HTMLTextAreaElement) texts.set(box, box.value); }, true);
  addEventListener('input', e => {
    const box = e.target;
    if (!texts.has(box)) return;
    const was = texts.get(box);
    texts.delete(box);
    if (!seated || clock - named < SAME_PRESS) return;
    for (const key of keysForText(was, box.value)) stroke(key);
  }, true);
  addEventListener('pointerdown', () => { if (seated) clicks = 0.16; }, true);

  // One finger's angles: home, over to the key it is stroking, pressed, lifted on the way, from the per-key table.
  function fingerPose(side, digit, base) {
    const s = strokes.find(x => x.side === side && x.digit === digit), K = s && kit.TABLE[side][digit][s.key.id];
    if (!K) return { a: base, shift: [0, 0, 0] };
    const e = strokeAt(s.t, s.away), on = lerpA(K.top, K.press, e.press);
    press[s.key.index] = Math.max(press[s.key.index], e.press * TRAVEL);
    return { a: lerpA(lerpA(base, on, s.away ? e.over : 1), K.lift, e.lift * 0.5), shift: K.shift.map((v, i) => (v + (i === 1 ? rise[s.key.index] : 0)) * (s.away ? e.over : 1)) };
  }
  function poseHand(side) {
    const P = kit.P, typed = P.home[side], other = side === 'left' ? P.rest.left : P.mouse.right, digits = {}, k = typing;
    let shift = [0, 0, 0];
    for (const d of FINGER_KEYS) {
      // A finger at rest on its key breathes a little; one stroking a key follows its stroke.
      const idle = typed.digits[d].map((v, i) => v + (i === 2 ? 0.015 * Math.sin(clock * 1.7 + FINGER_KEYS.indexOf(d) * 1.3 + (side === 'left' ? 2 : 0)) : 0));
      const f = fingerPose(side, d, idle);
      if (f.shift.some(Boolean)) shift = f.shift;
      digits[d] = lerpA(other.digits[d], f.a, k);
    }
    // A click presses the mouse hand's first finger for a moment.
    if (side === 'right' && clicks > 0 && k < 0.5) digits.index = lerpA(digits.index, [digits.index[0], digits.index[1] + 0.12, digits.index[2] + 0.05, digits.index[3]], Math.sin(Math.PI * clicks / 0.16));
    const at = lerp3(other.at, typed.at.map((v, i) => v + shift[i]), k);
    // Between the mouse and the keys the hand lifts off the desk on its way.
    at[1] += 0.03 * Math.sin(Math.PI * k) * (side === 'right' ? 1 : 0.5);
    const q = new THREE.Quaternion(...other.q).slerp(new THREE.Quaternion(...typed.q), k).toArray();
    const pose = { at, q, cup: other.cup + (typed.cup - other.cup) * k, digits };
    const s = side === 'left' ? -1 : 1;
    kit.hands[side].pose(pose, [at[0] - ELBOW.back, at[1] - ELBOW.down, at[2] + ELBOW.out * s]);
  }

  return {
    group,
    ready,
    get loaded() { return !!kit; },
    get typing() { return typing; },
    get strokes() { return strokes.length; },
    press,
    // seated: I sit at the desk; body: my body is still drawn (the glide has not reached my eyes yet).
    tick(dt, isSeated, body) {
      seated = isSeated;
      free = !taken();
      clock += dt;
      if (seated) ready();
      if (!kit) return;
      shown = Math.max(0, Math.min(1, shown + (seated && !body && free ? dt : -dt) / 0.45));
      group.visible = shown > 0;
      if (!group.visible) { strokes.length = 0; press.fill(0); return; }
      if (!free) strokes.length = 0;
      const want = strokes.length || clock - lastKey < 2.5 || playing() ? 1 : 0;
      typing = Math.max(0, Math.min(1, typing + (want ? dt : -dt) / 0.4));
      clicks = Math.max(0, clicks - dt);
      press.fill(0);
      // A stroke waits for its hand to come over onto the keys (from the mouse or the desk), then plays, each finger's
      // next one once it is done with the one before.
      if (typing > 0.95) {
        const busy = new Set();
        for (const s of strokes) if (!busy.has(s.side + s.digit)) { busy.add(s.side + s.digit); s.t = advance(s.t, dt, s.away); }
      }
      for (let i = strokes.length - 1; i >= 0; i--) if (strokeAt(strokes[i].t, strokes[i].away).done) strokes.splice(i, 1);
      // They come up from below the desk's edge as I arrive, and go back down as I leave.
      const e = shown * shown * (3 - 2 * shown);
      group.position.copy(kit.base).add(new THREE.Vector3(-0.16 * (1 - e), -0.2 * (1 - e), 0));
      kit.toy.color.copy(kit.white).multiplyScalar(0.3 + 0.7 * lamp());
      poseHand('left'); poseHand('right');
    },
  };
}
