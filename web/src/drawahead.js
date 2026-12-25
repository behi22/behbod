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
  stage.fog = scene.fog; stage.environment = scene.environment;
  // Lent, not moved: the piece keeps its place in the house.
  stage.children.push(group);
  // With the house's lights, or three builds a shader for a room without any.
  const lamps = [];
  scene.traverseVisible(o => { if (o.isLight) lamps.push(o); });
  stage.children.push(...lamps);
  for (const l of lamps) l.layers.enable(LAYER);
  eye.layers.set(LAYER);
  group.traverse(o => { if (o.isMesh && o.visible) pieces.push(o); });
  try {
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
  } finally {
    for (const l of lamps) l.layers.disable(LAYER);
    into.dispose();
  }
}

// What three and the graphics card still leave for the first look at a piece (its shape sent over, the card's own last build of
// its shader for a piece shaped so), done here for every piece of these scenes: each is drawn once, a few points wide. The first of
// each kind is a piece of work by itself, the rest go by their size. `samples`, `screen`: of the picture they are drawn into in the house.
const SOME = 60000;
export async function drawOnce(renderer, scenes, { screen = false, samples = 0, rest, told = () => {} }) {
  const into = new THREE.WebGLRenderTarget(4, 4, { type: screen ? THREE.UnsignedByteType : THREE.HalfFloatType, samples });
  if (screen) { into.isXRRenderTarget = true; into.texture.colorSpace = renderer.outputColorSpace; }
  const eye = new THREE.PerspectiveCamera(), jobs = [], kinds = new Set();
  eye.layers.set(LAYER);
  for (const scene of scenes) {
    const others = [];
    scene.traverse(o => {
      const g = o.geometry;
      if (!g?.attributes || !o.material || o.isInstancedMesh && !o.count) return;
      const programs = [].concat(o.material).flatMap(m => [...(renderer.properties.get(m).programs?.values() || [])].map(p => p.id)).join();
      const kind = `${programs}|${!!o.isInstancedMesh}|${Object.entries(g.attributes).map(([k, a]) => k + a.itemSize + a.array?.constructor.name + a.normalized).join()}`;
      if (!kinds.has(kind)) { kinds.add(kind); jobs.push({ scene, pieces: [o] }); } else others.push(o);
    });
    let job = null, size = 0;
    for (const o of others) {
      const n = o.geometry.attributes.position?.count || 0;
      if (!job || size + n > SOME) { jobs.push(job = { scene, pieces: [] }); size = 0; }
      job.pieces.push(o); size += n;
    }
  }
  let n = 0;
  for (const { scene, pieces } of jobs) {
    await rest();
    const lamps = [], target = renderer.getRenderTarget(), { matrixWorldAutoUpdate } = scene, were = pieces.map(o => ({ o, culled: o.frustumCulled, before: o.onBeforeRender }));
    scene.traverse(o => { if (o.isLight) lamps.push(o); });
    try {
      for (const o of [...pieces, ...lamps]) o.layers.enable(LAYER);
      for (const o of pieces) { o.frustumCulled = false; if (o.isReflector) o.onBeforeRender = () => {}; }
      scene.matrixWorldAutoUpdate = false;
      renderer.setRenderTarget(into);
      renderer.render(scene, eye);
    } finally {
      for (const o of [...pieces, ...lamps]) o.layers.disable(LAYER);
      for (const { o, culled, before } of were) { o.frustumCulled = culled; o.onBeforeRender = before; }
      scene.matrixWorldAutoUpdate = matrixWorldAutoUpdate;
      renderer.setRenderTarget(target);
    }
    told(++n / jobs.length);
  }
  into.dispose();
}
