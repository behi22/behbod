import * as THREE from 'three';
import { NOTHING } from './walllook.js';

// A picture of a wall piece's finished look, made by the graphics card as the house loads from the piece itself: from
// straight in front, many times over, each time from a dot moved by part of its width and for an eye somewhere else in
// the rooms it is seen from, and all of them averaged. So a place in it holds what that place looks like on the whole,
// and the card's own smaller copies of it serve every distance without one dot blinking.
const TRIANGLE = new THREE.BufferGeometry();
TRIANGLE.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));

// The small picture that is timed: its side in dots, and the milliseconds it may take.
const TRIAL = 512, SLOW = 40;

// Evenly spread pairs between 0 and 1.
const spread = (i, base) => { let x = 0, f = 1; for (let k = i + 1; k > 0; k = Math.floor(k / base)) { f /= base; x += f * (k % base); } return x; };

// `mesh`: the piece in full, wearing walllook.js's material with these uniforms `U`, `plain` its plain shape. `middle` its middle, `front` the way
// it faces, `half` how far it reaches from there along the wall and up it, `deep` off the wall. `from`: at which size of a
// dot, in metres, the picture begins to take over and where it has; `even`: from where on it lies on the plain shape.
export function makeFlatPicture(renderer, mesh, plain, U, { middle, front, half, deep, size, passes, from, even, fog }) {
  const out = new THREE.WebGLRenderTarget(size, size, { colorSpace: THREE.SRGBColorSpace, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  out.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const heights = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType });
  const f = new THREE.Vector3(...front), up = new THREE.Vector3(0, 1, 0), right = up.clone().cross(f), m = new THREE.Vector3(...middle);
  const cam = new THREE.OrthographicCamera(-half[0], half[0], half[1], -half[1], 0.01, deep + 1);
  cam.position.copy(m).addScaledVector(f, deep + 0.5);
  cam.lookAt(m); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  U.uOnto.value.makeTranslation(0.5, 0.5, 0).multiply(new THREE.Matrix4().makeScale(0.5, 0.5, 1)).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  U.uFront.value.copy(f);
  const eyes = Array.from({ length: passes }, (_, i) => {
    const side = (spread(i, 2) - 0.5) * 1.75, rise = -0.6 + spread(i, 3) * 0.8;
    return f.clone().addScaledVector(right, Math.tan(side)).addScaledVector(up, Math.tan(rise)).normalize();
  });
  const stage = new THREE.Scene();
  // The house's haze is in the shader; here it is none, and the shader stays the same one.
  if (fog) { stage.fog = fog.clone(); stage.fog.density = 0; }

  // Without a graphics card the processor would stand still for minutes over the picture, so a small one is timed first.
  function quick() {
    const trial = new THREE.WebGLRenderTarget(TRIAL, TRIAL), was = renderer.getRenderTarget(), px = new Uint8Array(4), drawn = () => renderer.readRenderTargetPixels(trial, 0, 0, 1, 1, px);
    let took = 0;
    try {
      stage.children = [mesh]; renderer.setRenderTarget(trial);
      // The first is the warm-up, and one that is slow may only have come while the card was busy with the rest of the house.
      for (let i = 0; i < 2 || (i < 4 && took >= SLOW); i++) { const from = performance.now(); renderer.render(stage, cam); drawn(); took = performance.now() - from; }
    } finally { stage.children = []; renderer.setRenderTarget(was); trial.dispose(); }
    return took < SLOW;
  }

  // Made again from nothing when the graphics card has lost it; with `rest`, spread over many frames. False when it would
  // take too long: then the piece stays as it is at every distance.
  async function make(rest) {
    mesh.updateWorldMatrix(true, false); plain.updateWorldMatrix(true, false);
    const one = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const sum = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const room = U.uRoom.value.image, small = new THREE.WebGLRenderTarget(room.width >> 4, room.height >> 4, { colorSpace: THREE.SRGBColorSpace, depthBuffer: false }), seen = new Uint8Array(small.width * small.height * 4);
    const add = new THREE.ShaderMaterial({
      name: 'flat_picture', depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uFrom: { value: one.texture }, uSmaller: { value: 0 }, uShare: { value: 1 / passes } },
      vertexShader: 'void main() { gl_Position = vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D uFrom; uniform int uSmaller; uniform float uShare; void main() { gl_FragColor = texelFetch(uFrom, ivec2(gl_FragCoord.xy), uSmaller) * uShare; }',
    });
    const screen = new THREE.Mesh(TRIANGLE, add), was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, colour: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), place: mesh.matrixWorld.clone() };
    screen.frustumCulled = false;
    const height = new THREE.ShaderMaterial({ name: 'flat_height', side: THREE.DoubleSide, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(gl_FragCoord.z * 2.0 - 1.0); }' }), shape = new THREE.Mesh(plain.geometry, height);
    stage.matrixWorldAutoUpdate = false;
    const put = () => { renderer.setRenderTarget(was.target); renderer.autoClear = was.auto; renderer.setClearColor(was.colour, was.alpha); U.uTaken.value.set(0, 0, 0, 0); };
    // First a little larger, so what is at its outline runs on past it and nothing else gets into the smaller copies.
    const larger = (o, place, into) => { for (const k of [1.03, 1]) { o.matrixWorld.makeScale(k, k, k).setPosition(m.clone().multiplyScalar(1 - k)).multiply(place); renderer.clearDepth(); draw(o, into); } };
    // One thing drawn into a picture, by itself.
    const draw = (thing, into) => { stage.children = [thing]; renderer.setRenderTarget(into); renderer.render(stage, cam); };
    try {
      renderer.setRenderTarget(one);
      stage.children = [mesh, screen, shape];
      if (rest) { const built = renderer.compileAsync(stage, cam); put(); await built; }
      if (!quick()) return false;
      for (let i = 0; i < passes; i++) {
        // Three at a time, with a breath for the page between.
        if (rest && i && i % 3 === 0) { put(); await rest(); }
        renderer.autoClear = false;
        U.uTaken.value.set(...eyes[i], 1);
        cam.setViewOffset(size, size, spread(i, 5) - 0.5, spread(i, 7) - 0.5, size, size);
        renderer.setClearColor(0, 0); renderer.setRenderTarget(one); renderer.clear();
        larger(mesh, was.place, one);
        if (!i) { renderer.setRenderTarget(sum); renderer.clear(); }
        draw(screen, sum);
      }
      cam.clearViewOffset();
      renderer.setClearColor(new THREE.Color(NOTHING, NOTHING, NOTHING), 1); renderer.setRenderTarget(heights); renderer.clear();
      larger(shape, plain.matrixWorld, heights);
      Object.assign(add, { blending: THREE.NoBlending });
      add.uniforms.uFrom.value = sum.texture; add.uniforms.uShare.value = 1;
      draw(screen, out);
      add.uniforms.uFrom.value = U.uRoom.value; add.uniforms.uSmaller.value = 4;
      draw(screen, small);
      renderer.readRenderTargetPixels(small, 0, 0, small.width, small.height, seen);
    } finally {
      stage.children = [];
      mesh.matrixWorld.copy(was.place);
      put();
      for (const t of [one, sum, small, add, height]) t.dispose();
    }
    U.uFlat.value = out.texture; U.uEven.value = heights.texture; U.uEvened.value.set(from[1], even);
    U.uFar.value.set(from[0], from[1], 1, eyes.reduce((s, e) => s + mirrored(seen, small, e, f), 0) / passes);
    return true;
  }
  return make;
}

// How bright the room is that a flat piece facing `f` mirrors to the eye `e`, out of a small copy of the room's picture
// (walllook.js reads it the same way).
function mirrored(px, { width: w, height: h }, e, f) {
  const d = f.clone().multiplyScalar(2 * e.dot(f)).sub(e), x = Math.floor((0.5 + Math.atan2(d.x, -d.z) / (2 * Math.PI)) * w) % w, y = Math.min(h - 1, Math.floor((0.5 - Math.asin(d.y) / Math.PI) * h));
  const open = b => { const c = b / 255, l = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; return l / (1 - Math.min(l, 0.996)); };
  return [0, 1, 2].reduce((s, k) => s + open(px[(y * w + x) * 4 + k]), 0) / 3;
}
