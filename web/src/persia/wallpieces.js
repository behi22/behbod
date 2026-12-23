import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { PLACES, WALLS } from '../pure/persia.js';
import { solid, onWall, pane } from './walllook.js';

// The two pieces on the walls: the Simorgh in cut tile over the stairs, and the painting on the mezzanine in its carved
// and gilded frame. Built and lit in Blender (blender/build_persia.py); phones get the same pieces with fewer corners.
const FILES = {
  sun: { full: 'assets/persia/sun.glb', phone: 'assets/persia/sun-phone.glb', room: 'assets/persia/sun-room.webp', wall: 'assets/persia/sun-wall.webp', bloom: 'assets/persia/blossom.webp' },
  frame: { full: 'assets/persia/frame.glb', phone: 'assets/persia/frame-phone.glb', room: 'assets/persia/frame-room.webp', wall: 'assets/persia/frame-wall.webp', painting: 'assets/persia/painting.webp' },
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
  const [gltf, room, wall, bloom, painting] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(phone ? f.phone : f.full),
    picture(f.room), held ? null : picture(f.wall, { colours: false, smooth: false }),
    f.bloom ? picture(f.bloom, { colours: false }) : null, f.painting ? picture(f.painting) : null,
  ]);
  room.wrapS = THREE.RepeatWrapping;
  const { on, glass } = gltf.scene.userData, own = { ...U, uRoom: { value: room }, uOn: { value: new THREE.Vector4(...on) }, uBloom: { value: bloom }, uPainting: { value: painting } };
  const group = new THREE.Group(), look = solid(own, name);
  group.name = `persia_${name}`;
  for (const o of [...gltf.scene.children]) { o.material = look; group.add(o); }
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
  group.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; });
  return { group, pictures: [room, wall, bloom, painting].filter(Boolean) };
}

// Fetched and unpacked while the house loads. `hang` puts them up and hands their pictures to the graphics card, one at
// a time with `rest` between; a piece that could not be fetched leaves its wall bare. `held`: the house's own walls hold
// the pieces' shade and the light of their lamps already.
export function loadWallPieces(U, { phone = false, held = false } = {}) {
  const coming = Object.keys(FILES).map(name => piece(name, U, phone, held).catch(e => { console.warn(`[loft] the ${name} could not be hung`, e); return null; }));
  return {
    async hang(into, renderer, rest) {
      for (const got of coming) {
        const p = await got;
        if (!p) continue;
        for (const t of p.pictures) { await rest(); renderer.initTexture(t); }
        into.add(p.group);
      }
    },
  };
}
