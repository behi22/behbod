import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { floatJoints } from './joints.js';

// A model the house can do without for a while. If it does not come, it is asked for once more a few seconds later.
export async function loadModel(url, later = 4000) {
  const get = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url).then(gltf => { floatJoints(gltf.scene); return gltf; });
  try { return await get(); } catch (e) { await new Promise(done => setTimeout(done, later)); return get(); }
}
