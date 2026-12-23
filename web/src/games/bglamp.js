// The backgammon board's light, all of it in one place: a lamp's warm pool with soft shadows, the sky by day, the lit
// house on your left, a glint for the win, and the plain room the wood, the brass and the checkers mirror a little.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { prepare, readyBlur } from '../range/room.js';

// Its shaders, and the ones it is blurred with, are built in the background first, so making it does not hold the page
// (the box is the backdrop fromScene draws behind it).
async function reflections(renderer, rest) {
  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment(), box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ side: THREE.BackSide }));
  try {
    room.add(box);
    // fromScene blurs at 256.
    await prepare(renderer, room, new THREE.PerspectiveCamera(), { screen: false, rest });
    await readyBlur(renderer, pmrem, 256, null, rest);
    await rest();
    room.remove(box);
    return pmrem.fromScene(room, 0.04);
  } finally {
    for (const o of [room, box]) o.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); });
    pmrem.dispose();
  }
}

export function makeLamp(renderer, scene, { phone }) {
  const hemi = new THREE.HemisphereLight(0xd3deee, 0x4a3020), key = new THREE.DirectionalLight(0xffffff, 2.7), fill = new THREE.DirectionalLight(0xffffff, 0.4);
  // Made now, so nothing new is built for the win.
  const glint = new THREE.PointLight(0xffe2b0, 0, 0.4, 2);
  key.castShadow = true;
  key.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -0.5, right: 0.5, top: 0.5, bottom: -0.5, near: 0.4, far: 3 });
  key.shadow.bias = -0.0002; key.shadow.normalBias = 0.0005; key.shadow.radius = 4;
  fill.position.set(-1, 0.5, 0.2);
  // On the cards' checkers too, which are drawn on a layer of their own.
  for (const l of [hemi, key, fill, glint]) l.layers.enable(1);
  scene.add(hemi, key, key.target, fill, glint);
  let mirrored = null;
  return {
    // The reflections, made at first and again after a lost graphics context, which takes them with it.
    async reflect(rest) {
      const was = mirrored;
      mirrored = await reflections(renderer, rest);
      scene.environment = mirrored.texture;
      was?.dispose();
    },
    // `day`: 0 at night to 1.
    day(day) {
      hemi.intensity = 0.4 + 0.3 * day;
      key.color.lerpColors(new THREE.Color(1, 0.82, 0.6), new THREE.Color(1, 0.93, 0.82), day);
      fill.color.set(day > 0.5 ? 0xc8d8ff : 0xffc890);
      scene.environmentIntensity = 0.24 + 0.08 * day;
    },
    from: at => key.position.set(...at),
    // How strong the win's glint is (0 to 1) and where on the frame.
    glint(much, at) { glint.intensity = much * 0.8; glint.position.set(...at); },
    dispose() { mirrored?.dispose(); key.dispose(); },
  };
}
