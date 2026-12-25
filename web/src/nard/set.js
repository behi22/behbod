import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { newGame } from '../games/pure/backgammon.js';
import { S, CUP, ASIDE, TABLE } from '../games/pure/bglayout.js';
import { nest } from '../games/pure/bgcup.js';
import { opening, blocks, lit, flicker } from '../pure/nard.js';
import { sendInBands } from '../canvastex.js';
import { halfPicture } from '../halfpicture.js';
import { prepare } from '../range/room.js';
import { look, deckLight } from './look.js';
import { makeShade } from './shade.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// The string of lights over the rail, from end to end, in the house's axes (blender/nard/bake.py).
const STRING = [V(12.7, 2.4, -17.15), V(16.3, 2.4, -17.15)];
// How much more light the lanterns throw on what is round them than their dim glass would, and less red.
const THROW = [3, 3.8, 6];

// Its file, asked for ahead of time while the house is built, or by loadSet itself.
let file = null;
export function askFor(small) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  if (small) loader.register(halfPictures);
  return file ||= loader.loadAsync('assets/nard/nard.glb');
}
// The backgammon table on the balcony, its chairs, the board with all that lies on it, and the plaque on its stand, made and
// lit in Blender (blender/build_nard.py). The game is played on this very set: it moves these pieces, and draws `near` (the
// table's top and what is on it) over a soft picture of the rest. `small`: the pictures come in at half their size.
export async function loadSet({ renderer, camera, scene, small, calm, rest }) {
  const coming = askFor(small);
  file = null;
  const gltf = await coming, about = gltf.scene.userData, part = {}, pictures = new Set();
  gltf.scene.traverse(o => { if (o.isMesh) part[o.name.replace('nard_', '')] = o; });
  const group = new THREE.Group(), near = new THREE.Group(), pieces = new THREE.Group();
  group.name = 'nard'; near.name = 'nard_near'; pieces.name = 'nard_pieces';
  group.position.set(about.at[0], about.at[2], -about.at[1]);
  // The board's own axes, for all that lies on it: from its middle, x to its right end, z towards you.
  pieces.rotation.y = TABLE.yaw;
  pieces.position.copy(V(-ASIDE, 0, 0).applyEuler(pieces.rotation)).setY(TABLE.at[1]);
  near.add(part.top, part.board, pieces);
  group.add(...['set', 'stand', 'words', 'lantern', 'lantern_stand', 'backs', 'panes', 'deck'].map(k => part[k]), near);
  group.updateMatrixWorld(true);
  const toBoard = pieces.matrixWorld.clone().invert(), ends = STRING.map(p => p.clone().applyMatrix4(toBoard));
  const casts = await makeShade(renderer, { most: 40, string: about.string, from: ends[0], to: ends[1], small, rest });

  // ---------- how each part is drawn ----------
  const { map: shade, emissiveMap: room, aoMap: far, normalMap: glow } = part.deck.material;
  room.wrapS = THREE.RepeatWrapping;
  const U = {
    uRoom: { value: room }, uFar: { value: far }, uShade: { value: casts.texture }, uBoard: { value: toBoard }, uFogTone: { value: scene.fog.color },
    // The balcony's own baked boards know how much brighter the day makes everything out there.
    uDay: { value: scene.getObjectByName('balcony_baked').material.color },
    uLit: { value: 1 }, uFlick: { value: 1 }, uMirror: { value: 1 }, uThick: { value: 0.007 }, uThrow: { value: V(...THROW) }, uGlint: { value: new THREE.Vector4() },
  };
  const olds = new Set(Object.values(part).map(o => o.material));
  for (const m of olds) for (const t of [m.map, m.emissiveMap, m.aoMap, m.normalMap]) if (t) {
    // Light and the look from afar are coded as the colours are.
    t.colorSpace = THREE.SRGBColorSpace;
    if (t === m.map) t.anisotropy = small ? 4 : 8;
    pictures.add(t);
  }
  const dress = (o, kind, more) => { const { map, emissiveMap, aoMap } = o.material; return look(kind, U, { uPaint: { value: map }, uLight: { value: emissiveMap }, uLantern: { value: aoMap }, ...more }); };
  const burning = o => {
    const { min, max } = new THREE.Box3().setFromObject(o), tall = max.y - min.y;
    return { uThrow: { value: V(1, 1, 1) }, uGlow: { value: new THREE.Color(...about.glow) }, uTall: { value: tall }, uFlame: { value: new THREE.Vector4((min.x + max.x) / 2, min.y + 0.34 * tall, (min.z + max.z) / 2, (max.x - min.x) / 2) } };
  };
  // `uOwn`: how much of the light a piece gets by itself; `uShaded`: whether the others' shade counts for it.
  // `uBody`: how far it reaches from its middle, to the side and up.
  const piece = (o, shaded = 1) => dress(o, 'piece', { uBody: { value: new THREE.Box3().setFromObject(o).getSize(V()).multiplyScalar(0.5) }, uFrom: { value: about.light.map(c => V(...c)) }, uOwn: { value: 1 }, uShaded: { value: shaded } });
  const wear = { set: 'still', stand: 'still', words: 'words', top: 'shaded', board: 'shaded', lantern: 'lantern', lantern_stand: 'lantern', backs: 'backs', panes: 'panes' };
  const mats = Object.entries(wear).map(([k, kind]) => [part[k], dress(part[k], kind, kind === 'lantern' ? burning(part[k]) : {})]);
  const flat = piece(part.checker0), lone = piece(part.checker0, 0);
  mats.push([part.cup, piece(part.cup, 0)], [part.deck, deckLight(U, { shade, glow, boards: about.boards, brighter: about.brighter })]);
  const dies = [piece(part.die), piece(part.die)];
  for (const [o, m] of mats) o.material = m;
  for (const m of olds) m.dispose();
  part.words.name = 'plaque_nard';
  part.deck.renderOrder = -1; part.backs.renderOrder = 1; part.panes.renderOrder = 2;
  part.deck.onBeforeRender = gl => { part.deck.material.uniforms.curve.value = gl.getRenderTarget() ? 1 : 1 / 2.2; };

  // ---------- what moves ----------
  // A checker is a place to be moved about; each side's are drawn in one go. (Their shape travels packed small: the matrix
  // it came with unpacks it.)
  for (const o of Object.values(part)) o.updateMatrix();
  const checkers = [0, 1].flatMap(side => Array.from({ length: 15 }, () => { const o = new THREE.Object3D(); o.userData.side = side; return o; }));
  const rows = [0, 1].map(side => {
    const m = new THREE.InstancedMesh(part[`checker${side}`].geometry, flat, 15);
    m.name = `nard_checkers${side}`; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    pieces.add(m);
    return m;
  });
  const dice = dies.map(m => {
    // `mesh` turns inside it, so that the number that came up lies on top.
    const g = new THREE.Group(), turn = g.userData.mesh = new THREE.Group(), o = new THREE.Mesh(part.die.geometry, m);
    o.matrixAutoUpdate = false; o.matrix.copy(part.die.matrix);
    g.userData.dim = 1;
    turn.add(o); g.add(turn);
    return g;
  });
  const cup = new THREE.Group();
  cup.add(part.cup);
  pieces.add(...dice, cup);
  // Dice `ids` lying in the cup; they go where it goes.
  const nestle = ids => nest(ids.length, S.DS).forEach((p, k) => { const d = dice[ids[k]]; cup.add(d); d.position.fromArray(p); d.quaternion.fromArray(p, 3); d.scale.setScalar(1); d.visible = true; });

  const up = V(), stands = o => up.set(0, 1, 0).applyQuaternion(o.quaternion).y, put = new THREE.Matrix4();
  // Draws everything where it is now, and its shade. Asked for whenever something has moved.
  function settle() {
    const n = [0, 0], list = checkers.map(c => {
      const { side } = c.userData;
      c.updateMatrix();
      rows[side].setMatrixAt(n[side]++, put.multiplyMatrices(c.matrix, part[`checker${side}`].matrix));
      return blocks.checker(c.position.toArray(), Math.abs(stands(c)));
    });
    for (const m of rows) m.instanceMatrix.needsUpdate = true;
    dice.forEach((d, i) => {
      // In the cup the light reaches it from above alone, wherever the cup is held.
      const inside = d.parent === cup, u = dies[i].uniforms;
      u.uShaded.value = inside ? 0 : 1; u.uOwn.value = d.userData.dim * (inside ? 0.6 : 1);
      if (d.visible && !inside) list.push(blocks.die(d.position.toArray()));
    });
    if (cup.visible) list.push(blocks.cup(cup.position.toArray(), stands(cup)));
    casts.draw(list);
  }
  // As it stands in the house, which is how a game begins: the opening position, and beside it the cup with the one die you
  // roll for the first turn.
  function home() {
    opening(newGame()).forEach(([, at], i) => { checkers[i].position.fromArray(at); checkers[i].rotation.set(0, i * 2.4, 0); });
    cup.position.fromArray(CUP.rest); cup.quaternion.identity(); cup.visible = true;
    for (const d of dice) { d.userData.dim = 1; d.userData.mesh.quaternion.identity(); }
    nestle([0]); dice[1].visible = false;
    settle();
  }
  home();
  // A lost graphics context comes back without the shade; three makes everything else again by itself.
  renderer.domElement.addEventListener('webglcontextrestored', settle);

  // Everything its first frame needs is on the graphics card before it is shown: its pictures a band at a time, and its
  // shaders built both ways the house may draw them (into the effects' picture, and straight to the screen).
  for (const t of pictures) await sendInBands(renderer, t, rest);
  await prepare(renderer, group, camera, { into: scene, rest });
  scene.add(group);
  return {
    group, near, pieces, checkers, dice, cup, nestle, settle, home,
    // The glint that runs along the board for a win: how strong, and where in the board's axes.
    glint(much, [x, y, z]) { const p = V(x, y, z).applyMatrix4(pieces.matrixWorld); U.uGlint.value.set(p.x, p.y, p.z, much); },
    // How much polished things mirror: less for a picture from straight above, or it washes the wood and the leather out.
    mirror(much) { U.uMirror.value = much; },
    // One of `side`'s checkers by itself, in the board's light.
    alone(side) { const g = new THREE.Group(), m = new THREE.Mesh(part[`checker${side}`].geometry, lone); m.matrixAutoUpdate = false; m.matrix.copy(part[`checker${side}`].matrix); g.add(m); return g; },
    tick(day, t) { U.uLit.value = lit(day); if (!calm) U.uFlick.value = flicker(t); },
    // The lanterns' flicker goes on while the house holds still behind a game; says whether that shows.
    stir(t) {
      if (calm || Math.abs(flicker(t) - U.uFlick.value) * U.uLit.value < 0.004) return false;
      U.uFlick.value = flicker(t);
      return true;
    },
  };
}

// The loader's own way in for the pictures inside a file, before any is decoded.
function halfPictures(parser) {
  parser.textureLoader = { isImageBitmapLoader: true, load: (url, done, _, failed) => halfPicture(url).then(done, failed) };
  return { name: 'half_pictures' };
}
