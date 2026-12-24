import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { PLACES, WALLS, dotSize } from '../pure/persia.js';
import { solid, onWall, pane, untaken } from './walllook.js';
import { makeFlatPicture } from './flatpicture.js';

// The two pieces on the walls: the Simorgh in cut tile over the stairs, and the painting on the mezzanine in its carved
// and gilded frame. Built and lit in Blender (blender/build_persia.py); phones get the same pieces with fewer corners.
// From further off both wear a picture of themselves (flatpicture.js), and further still a plain shape of a few thousand
// corners carries it: `half` how far that picture reaches along the wall and up it, `from` the sizes of a screen's dot, in
// metres, between which it takes over, `plain` the size from where the plain shape will do.
const FILES = {
  sun: { half: [1.285, 1.285], from: [0.0007, 0.0013], plain: 0.0022, far: 'assets/persia/sun-far.glb', full: 'assets/persia/sun.glb', phone: 'assets/persia/sun-phone.glb', room: 'assets/persia/sun-room.webp', wall: 'assets/persia/sun-wall.webp', bloom: 'assets/persia/blossom.webp' },
  frame: { half: [0.553, 0.5904], from: [0.0006, 0.0011], plain: 0.0022, far: 'assets/persia/frame-far.glb', full: 'assets/persia/frame.glb', phone: 'assets/persia/frame-phone.glb', room: 'assets/persia/frame-room.webp', wall: 'assets/persia/frame-wall.webp', painting: 'assets/persia/painting.webp' },
};

// Decoded off the page's own thread where the browser can, and the plain way where it cannot. Read from the top down
// (walllook.js), since older Safaris take no notice when a picture is asked for upside down.
async function picture(url, { colours = true, smooth = true } = {}) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`could not load ${url} (${res.status})`);
  const blob = await res.blob();
  let t;
  try {
    t = new THREE.Texture(await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: colours ? 'default' : 'none' }));
  } catch (e) {
    t = await new THREE.TextureLoader().loadAsync(url);
  }
  t.flipY = false;
  t.colorSpace = colours ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = smooth; t.minFilter = smooth ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.anisotropy = smooth ? 8 : 1;
  t.needsUpdate = true;
  return t;
}

async function piece(name, U, phone, held) {
  const f = FILES[name];
  const model = url => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
  const [gltf, plain, room, wall, bloom, painting] = await Promise.all([
    model(phone ? f.phone : f.full), model(f.far),
    picture(f.room), held ? null : picture(f.wall, { colours: false, smooth: false }),
    f.bloom ? picture(f.bloom, { colours: false }) : null, f.painting ? picture(f.painting) : null,
  ]);
  room.wrapS = THREE.RepeatWrapping;
  const { on, glass } = gltf.scene.userData, own = { ...U, ...untaken(), uRoom: { value: room }, uOn: { value: new THREE.Vector4(...on) }, uBloom: { value: bloom }, uPainting: { value: painting } };
  const group = new THREE.Group(), look = solid(own, name);
  group.name = `persia_${name}`;
  for (const o of [...gltf.scene.children]) { o.material = look; group.add(o); }
  const near = group.children[0], away = plain.scene.children[0];
  away.material = solid({ ...own, uOn: { value: new THREE.Vector4(...plain.scene.userData.on) }, uEvened: untaken().uEvened }, name);
  away.name = `${name}_far`;
  // Something flat on the piece's wall: `along` it and `up` it, `off` it by so much. The sun's wall looks east, the
  // painting's north.
  const flat = ([along, up], [w, h], off, material, order) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    if (name === 'sun') { m.position.set(off, up, -along); m.rotation.y = Math.PI / 2; } else { m.position.set(along, up, -off); m.rotation.y = Math.PI; }
    m.renderOrder = order;
    group.add(m);
  };
  if (wall) {
    // Its shade on the wall behind it and the light its lamps throw there.
    const { u, z } = WALLS[name], middle = [(u[0] + u[1]) / 2, (z[0] + z[1]) / 2], size = [u[1] - u[0], z[1] - z[0]];
    flat(middle, size, 0.0025, onWall(own, wall, false, name), 1);
    flat(middle, size, 0.0035, onWall(own, wall, true, name), 2);
  }
  if (glass) flat([PLACES.miniature.center[0], PLACES.miniature.center[2]], glass, glass[2], pane(own), 3);
  // The phone's picture of the sun has half the dots, so it takes over later, at larger dots of the screen.
  const rough = phone && name === 'sun' ? 1.4 : 1, swap = new Nearer(near, away, f.plain * rough);
  group.add(swap);
  group.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; });
  // Its own picture, and again if the graphics card ever loses it.
  const finish = async (renderer, fog, rest) => {
    if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) return;
    const [x, y, z] = PLACES[name === 'sun' ? 'simorgh' : 'miniature'].center;
    const make = makeFlatPicture(renderer, near, away, own, { middle: [x, z, -y], front: name === 'sun' ? [1, 0, 0] : [0, 0, -1], half: f.half, deep: 0.1, size: phone ? 1024 : 2048, passes: phone ? 24 : 36, from: f.from.map(d => d * rough), even: swap.size * 0.95, fog });
    if (!await make(rest)) return;
    swap.renderer = renderer;
    renderer.domElement.addEventListener('webglcontextrestored', () => make());
  };
  return { group, finish, pictures: [room, wall, bloom, painting].filter(Boolean) };
}

// The piece itself, or its plain shape once a dot of the picture being drawn (the screen's or a mirror's) covers `size`
// metres of it. Until it knows its renderer it stays the piece itself.
class Nearer extends THREE.LOD {
  constructor(near, away, size) {
    super();
    this.add(near, away);
    away.visible = false;
    this.renderer = null;
    this.size = size;
    near.updateMatrix(); near.geometry.computeBoundingBox();
    this.box = near.geometry.boundingBox.clone().applyMatrix4(near.matrix);
  }
  update(camera) {
    const [near, away] = this.children;
    const dots = this.renderer && (this.renderer.getRenderTarget() || this.renderer.domElement).height;
    away.visible = !!dots && dotSize(this.box.distanceToPoint(EYE.setFromMatrixPosition(camera.matrixWorld)), camera.projectionMatrix.elements[5], dots) > this.size;
    near.visible = !away.visible;
  }
}
const EYE = new THREE.Vector3();

// How long the house waits for the two before it opens without them, in milliseconds.
const PATIENCE = 8000;

// Fetched and unpacked while the house loads. `hang` puts them up and hands their pictures to the graphics card, one at
// a time with `rest` between; a piece that could not be fetched leaves its wall bare, and one that keeps the house waiting
// is hung when it comes. `held`: the house's own walls hold the pieces' shade and the light of their lamps already.
export function loadWallPieces(U, { phone = false, held = false } = {}) {
  const missed = name => e => { console.warn(`[loft] the ${name} could not be hung`, e); return null; };
  const coming = Object.keys(FILES).map(name => [name, piece(name, U, phone, held).catch(missed(name))]);
  return {
    async hang(into, renderer, scene, rest) {
      let opened = false;
      const put = async p => {
        if (!p) return;
        for (const t of p.pictures) { await rest(); renderer.initTexture(t); }
        await p.finish(renderer, scene.fog, rest);
        if (opened) await readyFor(p.group, renderer, scene);
        into.add(p.group);
      };
      await Promise.race([Promise.all(coming.map(([name, p]) => p.then(put).catch(missed(name)))), new Promise(done => setTimeout(done, PATIENCE))]);
      opened = true;
    },
  };
}

// The house's own shaders are built before it opens; those of something hung later are built here before it is seen, for
// the screen and for a picture.
async function readyFor(group, renderer, scene) {
  const picture = new THREE.WebGLRenderTarget(1, 1), cam = new THREE.PerspectiveCamera(), jobs = [];
  for (const target of [null, picture]) {
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    jobs.push(renderer.compileAsync(group, cam, scene));
    renderer.setRenderTarget(was);
  }
  await Promise.all(jobs);
  picture.dispose();
}
