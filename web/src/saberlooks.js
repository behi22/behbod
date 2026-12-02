import * as THREE from 'three';
import { bucketer, place, HILT } from './knight.js';

// Two takes on the saber in the hand, switched by ?saberlook=a|b: a close to today's hilt, b a bolder one.
// Hilts run up +y from the pommel (0) to the emitter's mouth (HILT), like knight.js's buildHilt.
const V2 = (x, y) => new THREE.Vector2(x, y);
const lathe = (pts, seg = 56, a0 = 0) => new THREE.LatheGeometry(pts.map(([r, y]) => V2(r, y)), seg, a0);
// A solid arc of ring between radii r0 and r1, from angle a0 to a1 around the hilt (0 faces +z), y0 up to y0 + h.
function sector(r0, r1, a0, a1, y0, h, e = 0.0003, seg = 18) {
  const s = new THREE.Shape(), at = (r, a) => [r * Math.sin(a), -r * Math.cos(a)];
  s.moveTo(...at(r1 - e, a0));
  for (let i = 1; i <= seg; i++) s.lineTo(...at(r1 - e, a0 + (a1 - a0) * i / seg));
  for (let i = seg; i >= 0; i--) s.lineTo(...at(r0 + e, a0 + (a1 - a0) * i / seg));
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * e, bevelEnabled: e > 0, bevelThickness: e, bevelSize: e, bevelSegments: 1, curveSegments: 1 });
  return g.rotateX(-Math.PI / 2).translate(0, y0 + e, 0);
}
// A small part standing out of the hilt's side at angle a: its own axis points away from the hilt.
const radial = (g, a, r, y) => g.rotateX(Math.PI / 2).translate(0, 0, r).rotateY(a).translate(0, y, 0);
const screw = (a, r, y, rad = 0.0009) => radial(new THREE.CylinderGeometry(rad, rad * 1.1, 0.0009, 10), a, r + 0.00035, y);

export function lookMaterials(env) {
  const std = (color, roughness, metalness, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, envMap: env, envMapIntensity: 1, ...extra });
  return {
    chrome: std(0xc9ccd2, 0.12, 1, { envMapIntensity: 1.25 }),
    gun: std(0x34373e, 0.34, 1),
    ti: std(0xa9a49a, 0.24, 1, { envMapIntensity: 1.15 }),
    rubber: std(0x0c0c0d, 0.74, 0),
    // Lit by the blade: its colour is set with the blade's.
    crystal: new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.1, 0.06) }),
  };
}

// a: today's shape, finished: a stepped pommel, rubber rings between thin steel spacers, a clamp with its switch
// plate, button, lamp and screws, a vented neck, and a bevelled emitter with three claws round a recessed mouth.
export function hiltA(M) {
  const add = bucketer();
  add('steel', lathe([[0, 0], [0.0112, 0], [0.0156, 0.0018], [0.0182, 0.0048], [0.0187, 0.0066], [0.0187, 0.0102], [0.0178, 0.0109], [0.0178, 0.0133], [0.0187, 0.014], [0.0187, 0.0178], [0.0174, 0.0192], [0.0172, 0.0285], [0.016, 0.0302]]), 0.6);
  const rub = [[0.0158, 0.0302]], pitch = 0.02;
  for (let i = 0; i < 7; i++) {
    const y = 0.0302 + i * pitch;
    rub.push([0.0158, y + 0.0013], [0.0173, y + 0.002], [0.0178, y + 0.0034], [0.0178, y + 0.0086], [0.0175, y + 0.0092], [0.0175, y + 0.011], [0.0178, y + 0.0116], [0.0178, y + 0.0168], [0.0173, y + 0.0182], [0.0158, y + 0.0189]);
    if (i) add('steel', lathe([[0.0156, y - 0.0013], [0.0166, y - 0.001], [0.0166, y + 0.001], [0.0156, y + 0.0013]]), 0.6);
  }
  rub.push([0.0158, 0.1702]);
  add('rubber', lathe(rub), 0.6);
  add('steel', lathe([[0.0156, 0.1702], [0.0186, 0.1712], [0.0192, 0.1732], [0.0192, 0.176], [0.0198, 0.1766], [0.0198, 0.1795], [0.0192, 0.18], [0.0192, 0.1812], [0.0198, 0.1817], [0.0198, 0.1985], [0.0192, 0.199], [0.0192, 0.2002], [0.0198, 0.2007], [0.0198, 0.2034], [0.0184, 0.2048], [0.0149, 0.2056], [0.0149, 0.2252], [0.0158, 0.2262], [0.0158, 0.2292], [0.0168, 0.23], [0.0213, 0.2502], [0.0221, 0.2522], [0.0221, 0.2556], [0.0214, 0.2562], [0.0214, 0.2585], [0.0221, 0.2591], [0.0221, 0.2664], [0.0212, 0.2691], [0.0197, HILT], [0.0172, HILT], [0.0164, 0.2688], [0.0164, 0.2666], [0.0127, 0.2661], [0.0121, 0.265], [0, 0.265]]), 0.5);
  // The switch plate faces +z, the side you see in the hand.
  add('dark', sector(0.0196, 0.0217, -0.42, 0.42, 0.1812, 0.0178), 0.5);
  add('rubber', radial(new THREE.CylinderGeometry(0.0031, 0.0034, 0.0026, 20), 0, 0.0217 + 0.0013, 0.1888), 0.6);
  add('glow', radial(new THREE.CylinderGeometry(0.0011, 0.0011, 0.0008, 12), 0, 0.0217 + 0.0004, 0.1958), 0.6);
  for (const a of [-0.27, 0.27]) for (const y of [0.1828, 0.1974]) add('steel', screw(a, 0.0217, y), 0.6);
  for (let i = 0; i < 6; i++) add('dark', place(new THREE.BoxGeometry(0.0026, 0.0152, 0.0012), [Math.sin(i * Math.PI / 3 + Math.PI / 6) * 0.0149, 0.2154, Math.cos(i * Math.PI / 3 + Math.PI / 6) * 0.0149], [0, i * Math.PI / 3 + Math.PI / 6, 0]), 0.5);
  for (let i = 0; i < 4; i++) add('steel', screw(i * Math.PI / 2 + Math.PI / 4, 0.0221, 0.2627, 0.0008), 0.6);
  // Claws: tapered, rising beside the blade, their feet on the emitter's lip.
  const claw = new THREE.Shape();
  claw.moveTo(0.0168, 0.2664); claw.lineTo(0.0219, 0.2664); claw.lineTo(0.0213, 0.2738); claw.lineTo(0.0199, 0.2772); claw.lineTo(0.0186, 0.2772); claw.lineTo(0.0176, 0.2716); claw.closePath();
  for (let i = 0; i < 3; i++) {
    const g = new THREE.ExtrudeGeometry(claw, { depth: 0.0036, bevelEnabled: true, bevelThickness: 0.0003, bevelSize: 0.0003, bevelSegments: 1, curveSegments: 1 });
    add('chrome', g.translate(0, 0, -0.0018).rotateY(-Math.PI / 2).rotateY(i * Math.PI * 2 / 3 + Math.PI), 0.5);
  }
  return add;
}

// b: bolder. An eight-sided pommel, a six-sided gunmetal grip with rubber pads, a slide switch on a rail, an open
// chamber where the crystal shows the blade's colour, and a polished emitter half hooded on its far side.
export function hiltB(M) {
  const add = bucketer(), F = Math.PI / 6;
  add('gun', lathe([[0, 0], [0.0108, 0], [0.0172, 0.0036], [0.0196, 0.0086], [0.0196, 0.0246], [0.0181, 0.0276], [0.0181, 0.03]], 8, Math.PI / 8), 0.5);
  add('ti', lathe([[0.0197, 0.0128], [0.0205, 0.0134], [0.0205, 0.0172], [0.0197, 0.0178]]), 0.6);
  add('ti', lathe([[0.0176, 0.0272], [0.0192, 0.0277], [0.0192, 0.0327], [0.0176, 0.0332]]), 0.6);
  add('gun', lathe([[0.0181, 0.03], [0.0182, 0.032], [0.0182, 0.1632], [0.0181, 0.1652]], 6, -F), 0.5);
  // Pads on the six faces, the +z face keeping its upper part for the switch.
  const ap = 0.0182 * Math.cos(F);
  for (let f = 0; f < 6; f++) {
    const a = f * Math.PI / 3, n = f === 0 ? 5 : 8;
    for (let i = 0; i < n; i++) add('rubber', place(new THREE.BoxGeometry(0.0118, 0.0128, 0.0016), [Math.sin(a) * (ap + 0.0006), 0.0372 + i * 0.0158, Math.cos(a) * (ap + 0.0006)], [0, a, 0]), 0.5);
  }
  add('ti', place(new THREE.BoxGeometry(0.0084, 0.044, 0.0024), [0, 0.1385, ap + 0.0011]), 0.5);
  add('dark', place(new THREE.BoxGeometry(0.0034, 0.038, 0.0006), [0, 0.1385, ap + 0.0024]), 0.5);
  add('gun', place(new THREE.BoxGeometry(0.0074, 0.0098, 0.0036), [0, 0.1505, ap + 0.0036]), 0.5);
  add('lights', place(new THREE.BoxGeometry(0.0034, 0.0022, 0.0006), [0, 0.1505, ap + 0.0056]), 0.5, [2.6, 0.22, 0.16]);
  for (const y of [0.1192, 0.1578]) add('ti', screw(0, ap + 0.0023, y, 0.0008), 0.6);
  // The chamber: two polished collars, four struts, the crystal on its dark spindle.
  add('ti', lathe([[0, 0.1652], [0.0181, 0.1652], [0.0199, 0.1662], [0.0199, 0.1702], [0, 0.1704]]), 0.5);
  add('ti', lathe([[0, 0.2012], [0.0199, 0.2014], [0.0199, 0.2056], [0.0183, 0.2066]]), 0.5);
  for (let i = 0; i < 4; i++) add('gun', place(new THREE.BoxGeometry(0.0028, 0.031, 0.0038), [Math.sin(i * Math.PI / 2 + Math.PI / 4) * 0.0176, 0.1858, Math.cos(i * Math.PI / 2 + Math.PI / 4) * 0.0176], [0, i * Math.PI / 2 + Math.PI / 4, 0]), 0.5);
  add('dark', lathe([[0.0028, 0.1704], [0.0028, 0.2012]], 12), 0.6);
  add('crystal', lathe([[0, 0.1738], [0.0068, 0.1792], [0.0076, 0.1858], [0.0068, 0.1924], [0, 0.1978]], 6), 0.4);
  add('gun', lathe([[0.0183, 0.2066], [0.0172, 0.2078], [0.0158, 0.2086], [0.0158, 0.2196], [0.0172, 0.2206], [0.0179, 0.2226]]), 0.5);
  for (let i = 0; i < 8; i++) add('dark', place(new THREE.BoxGeometry(0.0012, 0.0092, 0.0018), [Math.sin(i * Math.PI / 4) * 0.0158, 0.2141, Math.cos(i * Math.PI / 4) * 0.0158], [0, i * Math.PI / 4, 0]), 0.5);
  add('chrome', lathe([[0.0179, 0.2226], [0.0206, 0.2238], [0.0214, 0.2372], [0.0228, 0.2602], [0.0228, 0.2648], [0.0216, 0.2688], [0.02, HILT], [0.0166, HILT], [0.0159, 0.2686], [0.0159, 0.2664], [0.0132, 0.2658], [0.0126, 0.2646], [0, 0.2646]]), 0.5);
  add('gun', lathe([[0.0215, 0.2402], [0.0232, 0.2406], [0.0232, 0.2462], [0.0215, 0.2466]]), 0.6);
  // The hood on the far (-z) side: it sweeps up past the mouth and falls away to its edges.
  const hood = sector(0.0229, 0.0246, Math.PI - 1.25, Math.PI + 1.25, 0.2402, 0.0448, 0.0003, 28);
  const p = hood.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > 0.26) { const a = Math.abs(Math.atan2(p.getX(i), -p.getZ(i))); p.setY(i, 0.26 + (y - 0.26) * Math.max(0.12, Math.cos(a * 1.05))); }
  }
  add('gun', hood, 0.5);
  for (const k of [-1, 0, 1]) add('dark', radial(new THREE.BoxGeometry(0.0062, 0.0006, 0.0014), Math.PI + k * 0.6, 0.0246, 0.2532), 0.5);
  return add;
}

// The blade for the new looks: a white-hot core that keeps its round tip at any length, and glow ribbons that always
// face the eye, with a soft falloff across and round the tip, growing in from the mouth. One length uniform drives both.
const CORE_VS = `uniform float len, full, r; varying vec3 vN, vV; void main() {
  vec3 p = position; p.y = p.y > full - r ? p.y - (full - len) : min(p.y, max(0.0, len - r));
  vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const CORE_FS = `uniform vec3 color, hot; uniform float k; varying vec3 vN, vV; void main() {
  float f = abs(dot(normalize(vN), normalize(vV)));
  gl_FragColor = vec4(mix(color * 2.2, hot, smoothstep(0.18, 0.8, f)) * k, 1.0); }`;
const GLOW_VS = `uniform float len, width; varying float vS, vB, vY; void main() {
  float y = position.y <= 1.0 ? position.y * len : len + width * (position.y - 1.0);
  vec4 c = modelViewMatrix * vec4(0.0, y, 0.0, 1.0);
  vec3 a = normalize((modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), s = cross(a, normalize(-c.xyz));
  float n = length(s); s = n > 1e-4 ? s / n : vec3(1.0, 0.0, 0.0);
  c.xyz += s * position.x * width;
  vS = position.x; vB = max(0.0, position.y - 1.0); vY = y; gl_Position = projectionMatrix * c; }`;
const GLOW_FS = `uniform vec3 color; uniform float k, gain, fade, time; varying float vS, vB, vY; void main() {
  float d2 = vS * vS + vB * vB, g = max(0.0, exp(-4.6 * d2) - 0.01);
  float wave = 1.0 + 0.05 * sin(vY * 47.0 - time * 19.0) + 0.035 * sin(vY * 21.0 + time * 11.0);
  gl_FragColor = vec4(color * g * gain * k * wave * smoothstep(0.0, fade, vY), 1.0); }`;

export const BLADES = {
  // Each glow layer: its width either side, its strength, and how far from the mouth it takes to grow in.
  a: { r: 0.0105, layers: [[0.05, 1.05, 0.028]] },
  b: { r: 0.0122, layers: [[0.034, 1.25, 0.024], [0.11, 0.42, 0.07]] },
};

export function makeBlade(spec, full) {
  const group = new THREE.Group(), { r } = spec;
  const pts = [[r * 0.92, -0.006], [r, -0.003], [r, full - r]];
  for (let i = 1; i <= 8; i++) { const t = i / 8 * Math.PI / 2; pts.push([Math.cos(t) * r, full - r + Math.sin(t) * r]); }
  const coreMat = new THREE.ShaderMaterial({ vertexShader: CORE_VS, fragmentShader: CORE_FS, uniforms: { len: { value: full }, full: { value: full }, r: { value: r }, color: { value: new THREE.Color() }, hot: { value: new THREE.Color() }, k: { value: 1 } } });
  const core = new THREE.Mesh(lathe(pts, 16), coreMat);
  core.name = 'blade_core';
  core.frustumCulled = false;
  group.add(core);
  // Rows down the blade (0..1 of its length), then two past the tip (1 + how many widths beyond).
  const rows = [0, 0.004, 0.012, 0.025, 0.04, 0.06, 0.09, 0.13, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.88, 0.94, 0.98, 1, 1.5, 2], pos = [], idx = [];
  rows.forEach((y, i) => { pos.push(-1, y, 0, 0, y, 0, 1, y, 0); if (i) { const a = (i - 1) * 3; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); } });
  const strip = new THREE.BufferGeometry();
  strip.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  strip.setIndex(idx);
  const glows = spec.layers.map(([width, gain, fade], i) => {
    const m = new THREE.ShaderMaterial({ vertexShader: GLOW_VS, fragmentShader: GLOW_FS, uniforms: { len: { value: full }, width: { value: width }, color: { value: new THREE.Color() }, k: { value: 1 }, gain: { value: gain }, fade: { value: fade }, time: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(strip, m);
    mesh.name = 'blade_glow' + (i || '');
    mesh.frustumCulled = false;
    mesh.renderOrder = 4 + i;
    group.add(mesh);
    return m;
  });
  return {
    group,
    // reach: 0..1 of the full length; k: the flicker and swing; t: seconds, for the shimmer.
    set(reach, k, t) {
      const len = Math.max(0.0001, reach * full);
      group.visible = reach > 0.001;
      coreMat.uniforms.len.value = len; coreMat.uniforms.k.value = 0.94 + 0.06 * k;
      for (const m of glows) { m.uniforms.len.value = len; m.uniforms.k.value = k; m.uniforms.time.value = t; }
    },
    colour(glow, core) {
      coreMat.uniforms.color.value.setRGB(...glow); coreMat.uniforms.hot.value.setRGB(...core);
      for (const m of glows) m.uniforms.color.value.setRGB(...glow);
    },
  };
}

export const LOOKS = { a: hiltA, b: hiltB };
