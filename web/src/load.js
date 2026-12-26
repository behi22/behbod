import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { arrived } from './pure/loadbar.js';
import { floatJoints } from './joints.js';

// Fetches everything the world needs with one shared progress bar.
export function makeLoader(onProgress) {
  const loader = new GLTFLoader();
  const files = [];
  const report = () => onProgress(arrived(files));
  async function bytes(url) {
    const file = { got: 0, total: 0 };
    files.push(file);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`could not load ${url} (${res.status})`);
    file.total = +res.headers.get('content-length') || 0;
    const chunks = [];
    let got = 0;
    for (const reader = res.body.getReader(); ;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      file.got = got; report();
    }
    file.total = got; report();
    const out = new Uint8Array(got);
    for (let o = 0, i = 0; i < chunks.length; o += chunks[i].length, i++) out.set(chunks[i], o);
    return out;
  }
  return {
    async glb(url) { const b = await bytes(url); return new Promise((ok, fail) => loader.parse(b.buffer, '', gltf => { floatJoints(gltf.scene); ok(gltf); }, fail)); },
    // A picture laid on by the page itself, its rows running downwards as a model's own do; without it the page does as well.
    async picture(url) {
      try {
        const t = new THREE.Texture(await createImageBitmap(new Blob([await bytes(url)]), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
        return Object.assign(t, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace, needsUpdate: true });
      } catch (e) { console.error(`[loft] ${url} did not come`, e); return null; }
    },
    // The metadata is tiny and arrives before the models start, so it stays off the progress bar.
    async json(url) { const res = await fetch(url); if (!res.ok) throw new Error(`could not load ${url} (${res.status})`); return res.json(); },
  };
}
