// The soft shadow under whoever stands on a floor: darkest in the middle and gone before its rim, so no circle shows.
import * as THREE from 'three';
import { fade } from './pure/shade.js';
import { penOf } from './pure/pen.js';

let tex = null;
function falloff() {
  if (tex) return tex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = penOf(c), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 16; i++) gr.addColorStop(i / 16, `rgba(0,0,0,${fade(i / 16).toFixed(4)})`);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return (tex = new THREE.CanvasTexture(c));
}

// The low setting draws straight to the screen, where the same black takes far more light than in the other settings'
// linear picture: there it is eased to look the same.
const onScreen = { value: 0 };
export const blendsOnScreen = on => { onScreen.value = on ? 1 : 0; };
function ease(shader) {
  shader.uniforms.onScreen = onScreen;
  shader.fragmentShader = 'uniform float onScreen;\n' + shader.fragmentShader.replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
    gl_FragColor.a = mix(gl_FragColor.a, 1.0 - pow(1.0 - gl_FragColor.a, 0.4545), onScreen);`);
}

// `r`: where it is gone; `dark`: how much light it takes in the middle.
export function softShadow(r, dark) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ map: falloff(), transparent: true, depthWrite: false, opacity: dark }));
  m.material.onBeforeCompile = ease;
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1;
  return m;
}
