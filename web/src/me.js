import * as THREE from 'three';
import { LOCO, CROUCH, STRIDE, blendWeights, strideRate } from './pure/blend.js';
import { HEADS as ORDER, GOLD, sanitizeLook, hoodUp, wornColours, accessoryPart } from './pure/look.js';
import { veilRadius, mirrorImage } from './pure/veil.js';
import { livePicture } from './canvastex.js';
import { prepare, readyBlur } from './range/room.js';
import { whenIdle } from './pure/slices.js';
import { settle } from './pace.js';
import { ease } from './pure/tier.js';
import { softShadow } from './softshadow.js';
import { underShoe } from './pure/shade.js';
import { kneelClips } from './kneel.js';
import { penOf } from './pure/pen.js';

const HEADS = { hood: ['V3_head_void'], tv: ['V3_head_tv', 'V3_head_tv_neck'], visor: ['V3_head_helmet', 'V3_head_visor', 'V3_head_visor_face'], emoji: ['V3_head_emoji'], mosaic: ['V3_head_toy', 'V3_head_toy_neck'] };
// His picked proportions: 90% height overall and the head at 90%.
const HEIGHT = 0.9, HEAD_SIZE = 0.9;
const ONCE = ['Jump_Start', 'Jump_Land', 'Sitting_Enter', 'Sitting_Exit', 'Roll'];
// Gold: a polished gold finish (his pick) on any part that wears it, suited to what it is: cloth keeps its weave under
// a sheen, leather and the shoes shine more, the watch case and the headphones are metal. [metalness, roughness].
const GOLD_FINISH = { cloth: [0.85, 0.28], leather: [1, 0.16], metal: [1, 0.1] };
const KIND = { M_Hoodie: 'cloth', M_Hoodie_Rib: 'cloth', M_Pants: 'cloth', M_Pants_Pocket: 'cloth', M_Backpack: 'cloth', M_Shoe: 'leather', M_Watch_Strap: 'leather', M_Headphones: 'metal', M_Watch: 'metal' };
let goldStudio = null;
// The house has no reflections of its own to light a metal, so gold reflects a small warm studio.
function studio() {
  if (goldStudio) return goldStudio;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = penOf(c), sky = g.createLinearGradient(0, 0, 0, 128);
  sky.addColorStop(0, '#fff4e0'); sky.addColorStop(0.42, '#9a8a74'); sky.addColorStop(0.55, '#4c4238'); sky.addColorStop(1, '#16130f');
  g.fillStyle = sky; g.fillRect(0, 0, 256, 128);
  for (const [x, y, r, a] of [[52, 22, 46, 0.95], [182, 34, 34, 0.7], [118, 92, 60, 0.25]]) {
    const glow = g.createRadialGradient(x, y, 2, x, y, r);
    glow.addColorStop(0, `rgba(255,248,232,${a})`); glow.addColorStop(1, 'rgba(255,248,232,0)');
    g.fillStyle = glow; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  goldStudio = new THREE.CanvasTexture(c);
  goldStudio.mapping = THREE.EquirectangularReflectionMapping;
  goldStudio.colorSpace = THREE.SRGBColorSpace;
  return goldStudio;
}
// The studio blurred into the reflections three draws metal with, while the house loads: made the moment gold was
// first drawn, it held that frame for a twentieth of a second (two shaders and the blur, on the spot).
function readyStudio(renderer, pm) {
  if (goldStudio?.mapping === THREE.CubeUVReflectionMapping || !renderer) return;
  pm ||= new THREE.PMREMGenerator(renderer);
  const flat = studio();
  goldStudio = pm.fromEquirectangular(flat).texture;
  pm.dispose(); flat.dispose();
}
// Before makeMe: its two shaders built first, off the page, then the blur in its turn while my story plays. Built as
// the studio was blurred, they held the page, and my story's first frame, for over a second.
export async function readyGold(renderer) {
  if (goldStudio?.mapping === THREE.CubeUVReflectionMapping || !renderer) return;
  const pm = new THREE.PMREMGenerator(renderer);
  await readyBlur(renderer, pm, studio().image.width / 4, 'equirect');
  await settle();
  readyStudio(renderer, pm);
}

// The sitting styles' motions, built from the single poses in the SitPoses clip (blender/lib/sitposes.py): sitting
// down (standing, an in-between, seated: 1 s), the idle loop (seated, breathe and look one way, seated, the other way:
// 4 s) and standing up. Built here so the file holds a few dozen poses rather than thirty clips.
const ARM = /^(clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)_/;
function sitClips(anims, info) {
  const src = anims.find(c => c.name === 'SitPoses');
  if (!src || !info?.families) return [];
  const fps = info.fps || 24, STEPS = 8;
  const sources = src.tracks.map(tr => ({ tr, it: tr.createInterpolant(), n: tr.getValueSize() }));
  // The exporter puts frame N at N / fps seconds.
  const pose = (s, frame) => s.it.evaluate(frame / fps).slice();
  const q = [0, 0, 0, 0];
  // `arms`: where my arms go instead, if not with the rest of me. `close`: my body's poses follow each other closely enough
  // for straight lines.
  function clip(name, whole, arms = whole, close = false) {
    const tracks = sources.map(s => {
      const seq = ARM.test(s.tr.name) ? arms : whole, steps = close && seq === whole ? 1 : STEPS;
      const times = [], values = [];
      for (let k = 0; k < seq.length - 1; k++) {
        const [fa, ta] = seq[k], [fb, tb] = seq[k + 1], A = pose(s, fa), B = pose(s, fb);
        for (let i = 0; i < steps; i++) {
          const u = i / steps, e = ease(u);
          times.push(ta + (tb - ta) * u);
          if (s.n === 4) { THREE.Quaternion.slerpFlat(q, 0, A, 0, B, 0, e); values.push(...q); } else for (let c = 0; c < s.n; c++) values.push(A[c] + (B[c] - A[c]) * e);
        }
      }
      const [fl, tl] = seq[seq.length - 1];
      times.push(tl); values.push(...pose(s, fl));
      return new s.tr.constructor(s.tr.name, times, values);
    });
    return new THREE.AnimationClip(name, whole[whole.length - 1][1], tracks);
  }
  const out = [];
  for (const [fam, p] of Object.entries(info.families)) {
    // To each seat my arms take a way of their own, and back up the same way, so my hands go through nothing.
    const over = p.over?.length ? p.over : undefined, body = p.way || (p.mid ? [[p.mid, 0.45]] : []), back = keys => keys.map(([frame, t]) => [frame, 1 - t]).reverse(), close = !!p.way;
    out.push(clip(`Sit_${fam}_Enter`, [[info.stand, 0], ...body, [p.sat, 1]], over && [[info.stand, 0], ...over, [p.sat, 1]], close));
    out.push(clip(`Sit_${fam}_Exit`, [[p.sat, 0], ...back(body), [info.stand, 1]], over && [[p.sat, 0], ...back(over), [info.stand, 1]], close));
    out.push(clip(`Sit_${fam}_Loop`, [[p.sat, 0], [p.a, 1], [p.sat, 2], [p.b, 3], [p.sat, 4]]));
  }
  return out;
}

// Character v3, the designer-toy me. One model holds every head and accessory; the page shows one look at a time.
export function makeMe(scene, gltf, opts) {
  readyStudio(opts.renderer);
  const root = gltf.scene;
  const parts = {}, mats = {}, bones = {};
  root.traverse(o => {
    if (o.isMesh) { o.frustumCulled = false; [].concat(o.material).forEach(m => { m.envMapIntensity = 0.4; (mats[m.name] ||= []).push(m); }); }
    if (o.isBone) bones[o.name] = o;
    if (o.name) (parts[o.name] ||= []).push(o);
  });
  scene.add(root);

  root.scale.setScalar(HEIGHT);
  let mosaicUnlocked = !!opts.mosaic;
  const unlocked = () => opts.unlocked?.() || [];
  let look = sanitizeLook(opts.saved, { unlocked: unlocked(), mosaic: mosaicUnlocked });
  // A head with several materials loads as a group whose parts carry their own names, so switch the whole subtree.
  const show = (n, on) => (parts[n] || []).forEach(o => o.traverse(c => { c.visible = on; }));
  // Each material as it came, to go back to from gold.
  const made = new Map(Object.values(mats).flat().map(m => [m, { metalness: m.metalness, roughness: m.roughness, envMap: m.envMap, envMapIntensity: m.envMapIntensity }]));
  const tint = (names, colour, k = 1) => names.forEach(n => (mats[n] || []).forEach(m => {
    const gold = colour === GOLD;
    if (gold) {
      const [metalness, roughness] = GOLD_FINISH[KIND[n]];
      Object.assign(m, { metalness, roughness, envMap: studio(), envMapIntensity: 1.4 });
      m.color.setRGB(1, 0.7, 0.26).multiplyScalar(k);
    } else {
      Object.assign(m, made.get(m));
      m.color.set(colour).multiplyScalar(k);
    }
    if (m.sheen > 0) { m.sheen = gold ? 0.5 : 0.25; m.sheenRoughness = gold ? 0.45 : 0.85; m.sheenColor.copy(m.color); }
  }));
  // The socks keep their own colour but take the same soft sheen as the cloth that is tinted (the file's is full white).
  for (const m of mats.M_Sock || []) if (m.sheen > 0) { m.sheen = 0.25; m.sheenRoughness = 0.85; m.sheenColor.copy(m.color); }
  const visorBase = (mats.M_Visor || [])[0]?.color.clone(), visorGlow = (mats.M_Visor || [])[0]?.emissive?.clone();
  function dress() {
    for (const n of Object.keys(parts)) if (n.startsWith('V3_head_') || n.startsWith('V3_acc_') || n.startsWith('V3_hood_')) show(n, false);
    for (const n of HEADS[look.head]) show(n, true);
    const up = hoodUp(look), tv = look.head === 'tv';
    // The TV has its own roomier hood, and folds its antennas away under it.
    show(tv ? 'V3_hood_up_tv' : 'V3_hood_up', up);
    show('V3_hood_down', !up);
    show('V3_kit_22', look.outfit === 'kit');
    if (tv) show('V3_head_tv_antennas', !up);
    // The hood head with its hood down is a whole black head with the glowing eyes, not just the face inside the hood.
    if (look.head === 'hood') { show('V3_head_void', up); show('V3_head_void_full', !up); }
    // The TV and the Mosaic sit on necks of their own, with no ring.
    show('V3_socket', !(look.head === 'hood' && !up) && !tv && look.head !== 'mosaic');
    for (const a of look.acc) show(accessoryPart(a, look), true);
    const c = wornColours(look);
    tint(['M_Hoodie'], c.hoodie); tint(['M_Hoodie_Rib'], c.rib, 0.9); tint(['M_Pants'], c.pants); tint(['M_Pants_Pocket'], c.pants, 0.85); tint(['M_Shoe'], c.shoes);
    tint(['M_Headphones'], c.headphones); tint(['M_Watch', 'M_Watch_Strap'], c.watch); tint(['M_Backpack'], c.backpack);
    for (const m of mats.M_Visor || []) {
      if (look.visor === 'red') { m.color.set('#ff2a20'); m.emissive?.set('#ff2a20'); } else { if (visorBase) m.color.copy(visorBase); if (visorGlow) m.emissive?.copy(visorGlow); }
    }
    dressElsewhere();
    opts.onLook?.(look);
  }
  // My watch as the first-person hands wear it (realhand.js makeWatch): its pieces in its own frame (x towards the hand,
  // y out of its face) with my materials, made once when first asked for; each copy worn is shown while I wear the watch
  // and, where it has materials of its own (the range's light), takes my watch's colours.
  let kit = null;
  const worn = new Set();
  function dressElsewhere() {
    const on = look.acc.includes('watch');
    for (const g of worn) {
      g.visible = on;
      g.traverse(o => {
        const m = o.material, s = o.userData.wears;
        if (s && m !== s) { m.color.copy(s.color); Object.assign(m, { metalness: s.metalness, roughness: s.roughness, envMap: s.envMap, envMapIntensity: s.envMapIntensity }); }
      });
    }
  }
  function watchKit() {
    if (kit) return kit;
    const frame = parts.V3_acc_watch_frame[0], toFrame = new THREE.Matrix4(), pieces = [];
    frame.updateMatrix();
    for (const g of parts.V3_acc_watch) g.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const geometry = o.geometry.clone();
      geometry.deleteAttribute('skinIndex'); geometry.deleteAttribute('skinWeight');
      geometry.applyMatrix4(toFrame.copy(frame.matrix).invert().multiply(o.skeleton.boneInverses[o.skeleton.bones.indexOf(bones.lowerarm_r)]).multiply(o.bindMatrix));
      pieces.push({ geometry, material: o.material });
    });
    kit = { parts: pieces, wear(g) { worn.add(g); dressElsewhere(); } };
    return kit;
  }
  function setLook(patch) {
    look = sanitizeLook({ ...look, ...patch, colours: { ...look.colours, ...patch.colours } }, { unlocked: unlocked(), mosaic: mosaicUnlocked });
    dress();
  }
  function nextHead() {
    const order = ORDER.filter(h => h !== 'mosaic' || mosaicUnlocked);
    setLook({ head: order[(order.indexOf(look.head) + 1) % order.length], hood: null });
  }

  // The TV and emoji faces are canvases drawn a few times a second.
  const faces = {};
  for (const [key, mat] of [['tv', 'M_TV_Screen'], ['emoji', 'M_Emoji_Screen']]) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const t = livePicture(c); t.flipY = false;
    faces[key] = { g: penOf(c), t, last: -1 };
    (mats[mat] || []).forEach(m => { m.emissiveMap = t; m.emissive.set(0xffffff); m.emissiveIntensity = 1.4; m.color.set(0x000000); });
  }
  function drawFace(now) {
    const f = faces[look.head];
    if (!f) return;
    const frame = Math.floor(now / 120);
    if (frame === f.last) return;
    f.last = frame;
    const g = f.g, blink = (now % 4200) < 140, beat = Math.floor(now / 2600) % 4;
    if (look.head === 'tv') {
      g.fillStyle = '#041714'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#3ee6c4';
      const eh = blink ? 4 : 34;
      g.fillRect(70, 96 - eh / 2, 26, eh); g.fillRect(160, 96 - eh / 2, 26, eh);
      if (beat === 2) g.fillRect(84, 168, 88, 12); else { g.fillRect(74, 156, 16, 12); g.fillRect(90, 168, 76, 12); g.fillRect(166, 156, 16, 12); }
      g.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < 256; y += 4) g.fillRect(0, y, 256, 2);
    } else {
      g.fillStyle = '#0d1117'; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = '#ffd34d'; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath();
      if (beat === 1) { g.moveTo(70, 104); g.lineTo(108, 104); } else { g.moveTo(70, 112); g.quadraticCurveTo(89, 84, 108, 112); }
      if (blink) { g.moveTo(148, 104); g.lineTo(186, 104); } else { g.moveTo(148, 112); g.quadraticCurveTo(167, 84, 186, 112); }
      g.moveTo(80, 160); g.quadraticCurveTo(128, beat === 3 ? 176 : 206, 176, 160); g.stroke();
    }
    f.t.needsUpdate = true;
  }

  // Moves: a blended locomotion layer plus one-shots on top.
  const mixer = new THREE.AnimationMixer(root);
  const acts = {};
  const clips = [...gltf.animations.filter(c => c.name !== 'SitPoses'), ...sitClips(gltf.animations, opts.sitposes), ...kneelClips(root, bones, gltf.animations)];
  for (const c of clips) { acts[c.name] = mixer.clipAction(c); acts[c.name].play(); acts[c.name].setEffectiveWeight(0); }
  for (const n of ONCE) if (acts[n]) { acts[n].setLoop(THREE.LoopOnce, 1); acts[n].clampWhenFinished = true; }
  for (const n of Object.keys(acts)) if (/^Sit_\w+_(Enter|Exit)$/.test(n)) { acts[n].setLoop(THREE.LoopOnce, 1); acts[n].clampWhenFinished = true; }
  for (const a of Object.values(acts)) if (a.getClip().name.startsWith('Kneel_')) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
  for (const [n] of [...LOCO, ...CROUCH]) if (STRIDE[n] && acts[n]) acts[n].timeScale = 0;
  const weight = new Map(Object.values(acts).map(a => [a, 0]));
  let phase = 0, layer = 1, oneShot = null, oneShotEnd = 0, crouchK = 0;
  // The one-shot shown at `k` of its length, for one that goes by where I am and not by the clock.
  function setOnce(k) { if (oneShot) { oneShot.paused = true; oneShot.time = k * oneShot.getClip().duration; } }
  // `cut`: seconds of it to play before the moves underneath take back over (0, all of it).
  function playOnce(name, hold = false, cut = 0) {
    const a = acts[name];
    if (!a) return;
    a.reset().play();
    oneShot = a;
    oneShotEnd = hold ? Infinity : performance.now() + (cut > 0 ? cut * 1000 : a.getClip().duration * 1000 / a.timeScale - 120);
  }
  // Down on my knees (`to`: Floor or Seat, pure/kneel.js) and up again (null); at once if I walk off.
  let knees = null;
  function kneel(to, off) {
    if (knees && oneShot !== knees) knees = null;
    if (to && !knees) { knees = acts['Kneel_' + to] || null; if (knees) { knees.timeScale = 1; playOnce('Kneel_' + to, true); } } else if (!to && knees) {
      if (off) oneShotEnd = 0;
      else { knees.paused = false; knees.timeScale = -1; oneShotEnd = performance.now() + Math.max(0, knees.time * 1000 - 120); }
      knees = null;
    }
  }
  function holdPose(name) { const a = acts[name]; if (!a || oneShot === a) return; a.reset().play(); oneShot = a; oneShotEnd = Infinity; }
  // `crouching`: true, or how far down (0 to 1).
  function animate(dt, speed, crouching) {
    const now = performance.now();
    if (oneShot && now > oneShotEnd) oneShot = null;
    layer += ((oneShot ? 0 : 1) - layer) * Math.min(1, dt * 9);
    // On my knees I am down already: a crouch on top of that would put my feet in the floor.
    crouchK += ((knees ? 0 : +crouching) - crouchK) * Math.min(1, dt * 8);
    phase += dt * strideRate(speed);
    const stand = blendWeights(LOCO, speed), low = blendWeights(CROUCH, Math.min(speed, 1.2));
    const target = new Map();
    for (const [n, w] of stand) target.set(acts[n], w * layer * (1 - crouchK));
    for (const [n, w] of low) target.set(acts[n], w * layer * crouchK);
    if (oneShot) target.set(oneShot, (target.get(oneShot) || 0) + (1 - layer));
    let sum = 0;
    for (const [a, w] of weight) {
      const goal = target.get(a) || 0;
      const v = a === oneShot ? Math.max(goal, 1 - layer) : w + (goal - w) * Math.min(1, dt * 12);
      weight.set(a, v);
      sum += v;
      if (STRIDE[a.getClip().name]) a.time = (phase % 1) * a.getClip().duration;
    }
    // Short of a whole (a one-shot fading out faster than the walk comes back), the mixer fills in the rest pose's T.
    const k = sum > 1e-6 && sum < 1 ? 1 / sum : 1;
    for (const [a, v] of weight) a.setEffectiveWeight(v * k);
    mixer.update(dt);
    // The head is scaled after the animation poses it, every frame.
    if (bones.Head && headRest) bones.Head.scale.copy(headRest).multiplyScalar(HEAD_SIZE);
  }

  // My shadow: a faint wide one under me, and a darker one under each shoe that goes as the shoe lifts.
  const SHOE = 0.28, DARK = 0.85;
  const under = softShadow(0.45, 0.5), shoes = ['l', 'r'].map(k => ({ foot: bones['foot_' + k], ball: bones['ball_' + k], shade: softShadow(SHOE, DARK) }));
  scene.add(under, ...shoes.map(s => s.shade));
  const heel = new THREE.Vector3(), toe = new THREE.Vector3();
  function placeShadow(groundAt) {
    const at = root.position;
    under.position.set(at.x, groundAt(at.x, at.z, at.y + 0.05, 0.45) + 0.012, at.z);
    under.visible = root.visible;
    under.scale.setScalar(1 - Math.min(0.5, (at.y - under.position.y) * 0.6));
    for (const { foot, ball, shade } of shoes) {
      foot.getWorldPosition(heel); ball.getWorldPosition(toe);
      const x = (heel.x + toe.x) / 2, z = (heel.z + toe.z) / 2, y = groundAt(x, z, heel.y, SHOE);
      shade.position.set(x, y + 0.012, z);
      shade.rotation.z = Math.atan2(heel.x - toe.x, heel.z - toe.z); shade.scale.x = 0.62;
      shade.material.opacity = DARK * underShoe(heel.y - y);
      shade.visible = root.visible && shade.material.opacity > 0;
    }
  }

  const headPos = new THREE.Vector3();
  function headNow() { bones.Head.getWorldPosition(headPos); return headPos.clone().add(new THREE.Vector3(0, 0.12 * HEIGHT * HEAD_SIZE, 0)); }
  const headRest = bones.Head?.scale.clone();

  // My head turns toward things I pass; standing still, see idle/index.js.
  const lookQ = new THREE.Quaternion(), qTmp = new THREE.Quaternion(), qParent = new THREE.Quaternion(), qWorld = new THREE.Quaternion();
  let lookYaw = 0, lookPitch = 0;
  function lookAround(dt, facing, active, looks) {
    const h = bones.Head;
    if (!h || !active) { lookYaw *= 0.9; lookPitch *= 0.9; }
    else {
      const eye = headNow();
      let want = null, bestD = 3.2;
      for (const p of looks) {
        const d = p.clone().sub(eye), dl = d.length();
        const rel = Math.atan2(Math.sin(Math.atan2(d.x, d.z) - facing), Math.cos(Math.atan2(d.x, d.z) - facing));
        if (dl < bestD && Math.abs(rel) < 1.6) { bestD = dl; want = [rel, Math.atan2(d.y, Math.hypot(d.x, d.z))]; }
      }
      const [ty, tp] = want || [0, 0];
      lookYaw += (THREE.MathUtils.clamp(ty, -1, 1) - lookYaw) * Math.min(1, dt * 3);
      lookPitch += (THREE.MathUtils.clamp(tp, -0.4, 0.35) - lookPitch) * Math.min(1, dt * 3);
    }
    if (!h || (Math.abs(lookYaw) < 1e-3 && Math.abs(lookPitch) < 1e-3)) return;
    // Add the turn in world space on top of the animated pose, then convert back to the bone's own space.
    h.parent.getWorldQuaternion(qParent);
    h.getWorldQuaternion(qWorld);
    const right = new THREE.Vector3(Math.cos(facing), 0, -Math.sin(facing));
    lookQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), lookYaw * 0.75).multiply(qTmp.setFromAxisAngle(right, -lookPitch * 0.7));
    h.quaternion.copy(qParent.invert().multiply(lookQ.multiply(qWorld)));
  }

  // The mosaic over the toy head is a post effect, so it only shows where post effects run. A wall mirror gets a second
  // one over the head it shows.
  const VEIL_R = 0.2 * HEIGHT * HEAD_SIZE;
  // The veil sits in the head's own frame, 30% of the way from its middle to its drawn face, so the eyes and mouth stay
  // in the full blur from any side.
  const veilAt = (() => {
    const at = {};
    for (const g of parts.V3_head_toy || []) g.traverse(o => {
      if (!o.isSkinnedMesh) return;
      o.geometry.computeBoundingBox();
      at[o.material.name] = o.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(o.bindMatrix).applyMatrix4(o.skeleton.boneInverses[o.skeleton.bones.indexOf(bones.Head)]);
    });
    return at.M_Toy && at.M_Toy_Face ? at.M_Toy.lerp(at.M_Toy_Face, 0.3) : null;
  })();
  const veilPos = new THREE.Vector3();
  function veilCentre() {
    if (!veilAt) return headNow().add(new THREE.Vector3(0, 0.04, 0));
    bones.Head.updateWorldMatrix(true, false);
    return bones.Head.localToWorld(veilPos.copy(veilAt));
  }
  let mirrors = null;
  function findMirrors() {
    mirrors = [];
    const q = new THREE.Quaternion(), arr = v => v.toArray();
    for (const o of scene.children) {
      const g = o.geometry?.parameters;
      if (!o.isReflector || !g?.width) continue;
      o.getWorldQuaternion(q);
      const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      if (Math.abs(n.y) > 0.5) continue;
      mirrors.push({ o, m: { p: arr(o.getWorldPosition(new THREE.Vector3())), n: arr(n), u: arr(new THREE.Vector3(1, 0, 0).applyQuaternion(q)), v: arr(new THREE.Vector3(0, 1, 0).applyQuaternion(q)), w: g.width, h: g.height } });
    }
  }
  const onScreen = new THREE.Vector3(), imageAt = new THREE.Vector3();
  function veilOver(p, camera, centre, radius) {
    onScreen.copy(p).project(camera);
    if (onScreen.z > 1) return;
    centre.value.set(onScreen.x * 0.5 + 0.5, onScreen.y * 0.5 + 0.5);
    radius.value = veilRadius(VEIL_R, camera.position.distanceTo(p), camera.fov);
  }
  function tickMosaic(now, camera, u) {
    u.radius.value = 0; u.radius2.value = 0;
    if (look.head !== 'mosaic' || !root.visible) return;
    const h = veilCentre();
    veilOver(h, camera, u.centre, u.radius);
    if (!mirrors) findMirrors();
    const eye = camera.position.toArray(), head = h.toArray();
    for (const { o, m } of mirrors) {
      const img = o.visible && mirrorImage(head, eye, m, VEIL_R);
      if (img) { veilOver(imageAt.fromArray(img), camera, u.centre2, u.radius2); break; }
    }
    u.aspect.value = camera.aspect;
    u.cells.value = 3.4;
    u.drift.value.set(Math.sin(now / 900) * 0.5, Math.cos(now / 1300) * 0.5);
  }

  // The first gold worn would build its shaders mid-frame (a quarter to half a second's freeze); built when the wardrobe
  // opens instead, once gold is yours (it can be won mid-visit). Gold's shaders differ only by its reflections, so each
  // part that can be gold has a stand-in in gold's reflections (the real parts are never touched), made ready the way the
  // range is: a slice at a time between frames, both ways the house draws, and first used ahead (a program's first use
  // reads its logs back, which held a frame on its own). The copies of my watch on the hands at the desk and the range
  // take my watch's finish too, so each one in a scene by then is made ready the same way, once, with that scene's
  // lights. The stand-ins are never disposed: that would give back the very programs they were made for.
  let warmedGold = false;
  const warmedCopies = new WeakSet();
  function warm(renderer, camera, scene) {
    if (!unlocked().includes(GOLD) || !renderer?.compileAsync) return Promise.resolve();
    const sets = [], goldable = new Set(Object.keys(KIND).flatMap(n => mats[n] || []));
    if (!warmedGold) { warmedGold = true; sets.push([root, scene, m => goldable.has(m)]); }
    for (const g of worn) {
      let top = g;
      while (top.parent) top = top.parent;
      if (warmedCopies.has(g) || !top.isScene) continue;
      warmedCopies.add(g);
      sets.push([g, top, (m, o) => !!o.userData.wears && m !== o.userData.wears]);
    }
    return Promise.all(sets.map(([from, into, mine]) => {
      const stand = new THREE.Group(), seen = new Set();
      from.traverse(o => {
        const m = o.material;
        if (!o.isMesh || !m || Array.isArray(m) || m.envMap === studio() || !mine(m, o)) return;
        const kind = `${m.uuid}|${!!o.isSkinnedMesh}|${Object.keys(o.geometry.attributes).join()}|${o.receiveShadow}`;
        if (seen.has(kind)) return;
        seen.add(kind);
        const c = Object.assign(m.clone(), { onBeforeCompile: m.onBeforeCompile, customProgramCacheKey: m.customProgramCacheKey, envMap: studio() });
        const twin = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, c) : new THREE.Mesh(o.geometry, c);
        if (o.isSkinnedMesh) twin.bind(o.skeleton, o.bindMatrix);
        twin.receiveShadow = o.receiveShadow; twin.castShadow = o.castShadow;
        stand.add(twin);
      });
      return stand.children.length ? prepare(renderer, stand, camera, { into, rest: whenIdle }) : null;
    })).catch(() => {});
  }

  dress();
  return {
    root, bones, acts, headNow, nextHead, dress, playOnce, setOnce, holdPose, animate, kneel, placeShadow, lookAround, tickMosaic, drawFace, warm,
    endOneShot() { oneShot = null; },
    get oneShot() { return oneShot; },
    get crouchK() { return crouchK; },
    // How far down on my knees I am, 0 to 1.
    get kneltK() { return knees ? knees.time / knees.getClip().duration : 0; },
    get head() { return look.head; },
    get look() { return structuredClone(look); },
    get hoodUp() { return hoodUp(look); },
    // Whether he has a part on, by its name in the file.
    wears: n => (parts[n] || []).some(o => { let on = false; o.traverse(c => { on ||= c.isMesh && c.visible; }); return on; }),
    setLook, toggleHood() { setLook({ hood: !hoodUp(look) }); },
    get mosaicUnlocked() { return mosaicUnlocked; },
    watchKit,
    unlockMosaic() { mosaicUnlocked = true; },
    get weights() { return Object.fromEntries([...weight].filter(([, w]) => w > 0.01).map(([a, w]) => [a.getClip().name, +w.toFixed(2)])); },
    // Meshes of the current head that would actually draw (every ancestor visible).
    // The current head's own meshes actually drawn, its hood-down pieces included (the whole void head, the antennas).
    get headMeshesShown() {
      const names = [...HEADS[look.head], ...(look.head === 'hood' ? ['V3_head_void_full'] : look.head === 'tv' ? ['V3_head_tv_antennas'] : [])];
      let n = 0;
      for (const name of names) (parts[name] || []).forEach(o => o.traverse(c => { if (!c.isMesh) return; let v = true; for (let x = c; x; x = x.parent) v = v && x.visible; if (v) n++; }));
      return n;
    },
  };
}
