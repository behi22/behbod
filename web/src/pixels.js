import { Vector4 } from 'three';

// How tall the picture being drawn is, in pixels, for what must not be drawn thinner than one (whiskers.js, bh22lights.js).
// The shaders read `tall` as uTall; `measure` is their mesh's onBeforeRender.
export const tall = { value: 1080 };
const view = new Vector4();
export const measure = renderer => { tall.value = renderer.getCurrentViewport(view).w; };
// The metres one pixel covers at mvPosition (GLSL).
export const PIXEL = '-2.0 * mvPosition.z / (projectionMatrix[1][1] * uTall)';
