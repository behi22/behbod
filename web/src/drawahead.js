import * as THREE from 'three';

// A graphics card finishes a shader only when it first draws with it, and holds the picture while it does: about a
// tenth of a second each on a laptop, and a pet brings four at once. So each shader in a piece that arrives late is
// drawn with once here, out of sight, one at a time with a rest before each. `screen`: as when drawn straight to the
// screen (the lowest quality), whose shaders are others than those for drawing into a picture (every other quality).
const LAYER = 30;
export async function drawAhead(renderer, group, scene, { screen = false, rest }) {
  const stage = new THREE.Scene(), eye = new THREE.PerspectiveCamera(), into = new THREE.WebGLRenderTarget(4, 4, { type: screen ? THREE.UnsignedByteType : THREE.HalfFloatType }), drawn = new Set(), pieces = [];
  // three writes for the screen into a picture marked so.
  if (screen) { into.isXRRenderTarget = true; into.texture.colorSpace = renderer.outputColorSpace; }
  stage.fog = scene.fog;
  // Lent, not moved: the piece keeps its place in the house.
  stage.children.push(group);
  eye.layers.set(LAYER);
  group.traverse(o => { if (o.isMesh && o.visible) pieces.push(o); });
  for (const o of pieces) {
    const shaders = [...(renderer.properties.get(o.material).programs?.values() || [])].map(p => p.id).join();
    if (drawn.has(shaders)) continue;
    drawn.add(shaders);
    await rest();
    const target = renderer.getRenderTarget(), { visible } = group, { mask } = o.layers, { frustumCulled } = o;
    try {
      group.visible = true; o.layers.set(LAYER); o.frustumCulled = false;
      renderer.setRenderTarget(into);
      renderer.render(stage, eye);
    } finally {
      group.visible = visible; o.layers.mask = mask; o.frustumCulled = frustumCulled;
      renderer.setRenderTarget(target);
    }
  }
  into.dispose();
}
