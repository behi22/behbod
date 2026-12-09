// The ground for the match: a floodlit five-a-side stadium at night. The pitch is painted once into a texture, the
// stands are a few merged pieces, the crowd one instanced mesh posed in its shader (pure/crowd.js says what each fan
// is doing), the goals real posts with nets that give when the ball hits them. Three units are metres; three's x is
// the sim's x, its z the sim's -y.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GOAL_W, GOAL_H, NET_D, POST, R, stayAt, netDepth as netDepthAt } from './pure/ball.js';
import { FAN, CATCH, makeCrowd, crowdSees, stepCrowd, fanPose, armJoints } from './pure/crowd.js';
import { BOARD, STAND, DUGOUT } from './pure/ground.js';
import { FLAGS, BREEZE, poleArms, gripAt, waveFlag, poleOf, shapeCloth, pickHolders } from './pure/flags.js';

const ACCENT = '#3ee6c4', PURPLE = '#b49cff';
export const toThree = (x, y, z = 0) => new THREE.Vector3(x, z, -y);

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, { srgb = true, repeat = null, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
// A small seeded random, so the stadium is the same every time.
function seeded(s) { return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// The pitch and the run-off around it: mown stripes, a grain to the grass, the lines.
function pitchTexture(half, wide, run, px) {
  const W = (half + run) * 2, H = (wide + run) * 2, c = canvas(Math.round(W * px), Math.round(H * px)), g = c.getContext('2d'), rnd = seeded(11);
  const X = x => (x + half + run) * px, Y = y => (wide + run - y) * px;
  g.fillStyle = '#1f5a2a'; g.fillRect(0, 0, c.width, c.height);
  // Stripes every 4 m along the length, then a checker across, as a groundsman mows.
  for (let i = 0; i * 4 < W; i++) { g.fillStyle = i % 2 ? '#2a7436' : '#24692f'; g.fillRect(i * 4 * px, 0, 4 * px, c.height); }
  for (let j = 0; j * 4 < H; j++) { g.fillStyle = j % 2 ? 'rgba(255,255,255,.025)' : 'rgba(0,0,0,.025)'; g.fillRect(0, j * 4 * px, c.width, 4 * px); }
  // The run-off is darker and unmown.
  g.fillStyle = 'rgba(8,24,12,.42)';
  g.fillRect(0, 0, c.width, run * px); g.fillRect(0, c.height - run * px, c.width, run * px);
  g.fillRect(0, 0, run * px, c.height); g.fillRect(c.width - run * px, 0, run * px, c.height);
  // Grain: thousands of short blades of lighter and darker green.
  for (let i = 0; i < c.width * c.height / 18; i++) {
    const x = rnd() * c.width, y = rnd() * c.height, l = rnd();
    g.fillStyle = l > 0.5 ? `rgba(160,220,120,${0.05 + rnd() * 0.06})` : `rgba(0,30,10,${0.06 + rnd() * 0.08})`;
    g.fillRect(x, y, 1, 2 + rnd() * 2);
  }
  // Wear in the goalmouths and the centre.
  for (const [x, y, r] of [[-half + 1.5, 0, 3.2], [half - 1.5, 0, 3.2], [0, 0, 2.5]]) {
    const gr = g.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r * px);
    gr.addColorStop(0, 'rgba(92,80,40,.32)'); gr.addColorStop(1, 'rgba(92,80,40,0)');
    g.fillStyle = gr; g.fillRect(X(x) - r * px, Y(y) - r * px, 2 * r * px, 2 * r * px);
  }
  g.strokeStyle = 'rgba(245,248,240,.92)'; g.lineWidth = 0.1 * px; g.lineJoin = 'round';
  g.strokeRect(X(-half), Y(wide), 2 * half * px, 2 * wide * px);
  g.beginPath(); g.moveTo(X(0), Y(wide)); g.lineTo(X(0), Y(-wide)); g.stroke();
  g.beginPath(); g.arc(X(0), Y(0), 3 * px, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(245,248,240,.95)';
  for (const [x, r] of [[0, 0.16], [-half + 6, 0.12], [half - 6, 0.12]]) { g.beginPath(); g.arc(X(x), Y(0), r * px, 0, Math.PI * 2); g.fill(); }
  // The five-a-side area: a quarter circle of 6 m from each post, joined by a straight line across.
  for (const s of [-1, 1]) {
    const hw = GOAL_W / 2, r = 6 * px;
    g.beginPath();
    if (s > 0) { g.arc(X(half), Y(hw), r, 1.5 * Math.PI, Math.PI, true); g.lineTo(X(half) - r, Y(-hw)); g.arc(X(half), Y(-hw), r, Math.PI, 0.5 * Math.PI, true); }
    else { g.arc(X(-half), Y(hw), r, -0.5 * Math.PI, 0, false); g.lineTo(X(-half) + r, Y(-hw)); g.arc(X(-half), Y(-hw), r, 0, 0.5 * Math.PI, false); }
    g.stroke();
    for (const t of [-1, 1]) { g.beginPath(); g.arc(X(s * half), Y(t * wide), 0.6 * px, s > 0 ? (t > 0 ? Math.PI / 2 : Math.PI) : (t > 0 ? 0 : -Math.PI / 2), s > 0 ? (t > 0 ? Math.PI : Math.PI * 1.5) : (t > 0 ? Math.PI / 2 : 0)); g.stroke(); }
  }
  return c;
}

// The advertising boards: a strip of lit panels that scrolls.
function boardTexture() {
  const c = canvas(2048, 64), g = c.getContext('2d');
  const words = [['BEHI FC', ACCENT], ['MATCH NIGHT', '#e8edf5'], ['NUMBER 22', PURPLE], ['BEHI FC', ACCENT], ['FIVE A SIDE', '#e8edf5'], ['HOME', PURPLE]];
  g.fillStyle = '#070a10'; g.fillRect(0, 0, 2048, 64);
  const w = 2048 / words.length;
  words.forEach(([t, col], i) => {
    const gr = g.createLinearGradient(i * w, 0, (i + 1) * w, 0);
    gr.addColorStop(0, 'rgba(62,230,196,.08)'); gr.addColorStop(1, 'rgba(180,156,255,.08)');
    g.fillStyle = gr; g.fillRect(i * w + 2, 2, w - 4, 60);
    g.fillStyle = col; g.font = '800 34px "JetBrains Mono", ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t, i * w + w / 2, 34);
  });
  // LED dots.
  g.fillStyle = 'rgba(0,0,0,.35)'; for (let x = 0; x < 2048; x += 3) g.fillRect(x, 0, 1, 64); for (let y = 0; y < 64; y += 3) g.fillRect(0, y, 2048, 1);
  return c;
}

// Netting: a fine knotted square mesh, as the house's mini goal has it (cords with a knot at each crossing).
function netTexture() {
  const c = canvas(256, 256), g = c.getContext('2d');
  g.strokeStyle = g.fillStyle = 'rgba(245,245,240,0.95)'; g.lineWidth = 8; g.lineCap = 'round';
  for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
  for (let x = 0; x <= 256; x += 64) for (let y = 0; y <= 256; y += 64) { g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); }
  return c;
}

// The crowd's flags: each side's designs in its kit's colors, drawn once, a row of four for each side: a diagonal
// split with a roundel, three bands with the name, upright thirds with a star, and the crest a big flag carries.
const FLAG_CELL = [192, 128];
function flagTexture(kits) {
  const [W, H] = FLAG_CELL, c = canvas(W * 4, H * 2), g = c.getContext('2d');
  const ink = hex => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 150 ? '#10131a' : '#f4f6fb'; };
  const star = (x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); };
  const text = (t, x, y, size, col) => { g.fillStyle = col; g.font = `800 ${size}px "JetBrains Mono", ui-monospace, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); };
  kits.forEach((k, side) => {
    const a = k.shirt, b = k.trim, name = side ? 'BOTS' : 'BEHI', num = side ? '9' : '22', y0 = side * H;
    for (let d = 0; d < 4; d++) {
      const x0 = d * W;
      g.save(); g.beginPath(); g.rect(x0, y0, W, H); g.clip();
      if (d === 0) {
        g.fillStyle = a; g.fillRect(x0, y0, W, H);
        g.fillStyle = b; g.beginPath(); g.moveTo(x0 + W, y0); g.lineTo(x0 + W, y0 + H); g.lineTo(x0, y0 + H); g.fill();
        g.fillStyle = '#f4f6fb'; g.beginPath(); g.arc(x0 + W / 2, y0 + H / 2, 38, 0, Math.PI * 2); g.fill();
        g.strokeStyle = b; g.lineWidth = 6; g.stroke();
        text(num, x0 + W / 2, y0 + H / 2 + 2, 34, '#10131a');
      } else if (d === 1) {
        g.fillStyle = a; g.fillRect(x0, y0, W, H);
        g.fillStyle = b; g.fillRect(x0, y0 + H / 3, W, H / 3);
        text(name, x0 + W / 2, y0 + H / 2 + 2, 34, ink(b));
      } else if (d === 2) {
        g.fillStyle = b; g.fillRect(x0, y0, W, H);
        g.fillStyle = a; g.fillRect(x0 + W / 3, y0, W / 3, H);
        g.fillStyle = ink(a); star(x0 + W / 2, y0 + H / 2, 24);
      } else {
        g.fillStyle = a; g.fillRect(x0, y0, W, H);
        g.strokeStyle = b; g.lineWidth = 12; g.strokeRect(x0 + 6, y0 + 6, W - 12, H - 12);
        // The crest: a shield in the trim, the side's name and a star on it.
        g.fillStyle = b; g.beginPath(); g.moveTo(x0 + W / 2 - 34, y0 + 26); g.lineTo(x0 + W / 2 + 34, y0 + 26); g.lineTo(x0 + W / 2 + 34, y0 + 70);
        g.quadraticCurveTo(x0 + W / 2 + 30, y0 + 96, x0 + W / 2, y0 + 108); g.quadraticCurveTo(x0 + W / 2 - 30, y0 + 96, x0 + W / 2 - 34, y0 + 70); g.closePath(); g.fill();
        g.fillStyle = ink(b); star(x0 + W / 2, y0 + 50, 14);
        text(name, x0 + W / 2, y0 + 80, 20, ink(b));
      }
      g.restore();
    }
  });
  return c;
}

// A round tube along a path of points, each ring carried on from the last so it never twists round a bend (the mini
// goal's bent tube in Blender, made here).
function bentTube(pts, r, seg = 14) {
  const n = pts.length, tang = pts.map((p, i) => pts[Math.min(i + 1, n - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize());
  const nor = Math.abs(tang[0].y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  nor.sub(tang[0].clone().multiplyScalar(nor.dot(tang[0]))).normalize();
  const pos = [], norm = [], idx = [], q = new THREE.Quaternion(), bi = new THREE.Vector3(), dir = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    if (i) { q.setFromUnitVectors(tang[i - 1], tang[i]); nor.applyQuaternion(q).normalize(); }
    bi.copy(tang[i]).cross(nor);
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      dir.copy(nor).multiplyScalar(Math.cos(a)).addScaledVector(bi, Math.sin(a));
      pos.push(pts[i].x + dir.x * r, pts[i].y + dir.y * r, pts[i].z + dir.z * r); norm.push(dir.x, dir.y, dir.z);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = i * (seg + 1) + k, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3)); g.setIndex(idx);
  return g;
}

// One fan for the crowd, seated, built to FAN (pure/crowd.js): hips, a shirt with its shoulders, a neck and a scarf
// round it, a head with hair, arms in two parts with hands, legs down over the step. Each vertex says which part it is
// (`aPart`: 0 the body, 1 and 2 the left upper arm and forearm, 3 and 4 the right, 5 the legs, 6 the head, 7 the scarf
// held up), what it is made of (`aKind`: 0 shirt, 1 skin, 2 hair, 3 trousers, 4 scarf, 5 shoes), where it is when the
// fan stands (`aStand` and `aStandN`, the legs), and where along the scarf it is (`aStrip`).
function fanGeometry() {
  const parts = [], { shoulder: SX, shoulderY: SY, upper: U, fore: F, hand: HR, head: HD, headR, rise } = FAN;
  const add = (g, part, kind, stand = null, strip = null) => {
    const n = g.attributes.position.count, st = stand || g.clone().translate(...rise);
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1));
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(new Float32Array(n).fill(kind), 1));
    g.setAttribute('aStand', st.attributes.position.clone()); g.setAttribute('aStandN', st.attributes.normal.clone());
    g.setAttribute('aStrip', new THREE.Float32BufferAttribute(strip || new Float32Array(n * 2), 2));
    g.deleteAttribute('uv'); parts.push(g);
  };
  // A limb from a to b, its thickness from ra to rb: the same tube seated and standing.
  const limb = (a, b, ra, rb, sides) => {
    const g = new THREE.CylinderGeometry(rb, ra, 1, sides, 1, true), d = b.clone().sub(a), l = d.length();
    g.scale(1, l, 1); g.translate(0, l / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z);
    return g;
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  add(new THREE.CylinderGeometry(0.15, 0.16, 0.2, 8, 1, true).scale(1, 1, 0.8).translate(0, 0.23, 0.02), 0, 3);
  add(new THREE.CylinderGeometry(0.185, 0.15, 0.38, 10, 1, true).scale(1, 1, 0.65).translate(0, 0.51, 0), 0, 0);
  add(new THREE.SphereGeometry(0.19, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.42, 0.65).translate(0, SY, 0), 0, 0);
  add(new THREE.CylinderGeometry(0.045, 0.05, 0.12, 6, 1, true).translate(0, SY + 0.07, 0.01), 0, 1);
  // The scarf round the neck: its stripes run round it.
  const ring = new THREE.TorusGeometry(0.075, 0.032, 3, 10).rotateX(Math.PI / 2).translate(0, SY + 0.04, 0.01), rs = new Float32Array(ring.attributes.position.count * 2);
  for (let i = 0; i < ring.attributes.position.count; i++) rs[i * 2] = (Math.atan2(ring.attributes.position.getZ(i), ring.attributes.position.getX(i)) / Math.PI + 1) / 2;
  add(ring, 0, 4, null, rs);
  add(new THREE.SphereGeometry(headR, 9, 7).scale(0.92, 1.06, 1).translate(...HD), 6, 1);
  add(new THREE.SphereGeometry(headR * 1.06, 9, 3, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(0.94, 1.02, 1.02).translate(HD[0], HD[1] + 0.008, HD[2] - 0.01), 6, 2);
  add(new THREE.SphereGeometry(0.018, 4, 3).scale(1, 1.3, 1).translate(HD[0], HD[1] - 0.01, HD[2] + headR * 0.98), 6, 1);
  for (const s of [1, -1]) {
    const S = V(s * SX, SY, 0), E = V(s * SX, SY - U, 0), H = V(s * SX, SY - U - F, 0);
    add(limb(S, E, 0.052, 0.046, 6), s > 0 ? 1 : 3, 0);
    add(limb(E, H, 0.043, 0.036, 6), s > 0 ? 2 : 4, 0);
    add(new THREE.BoxGeometry(0.06, 0.09, 0.035).translate(H.x, H.y - HR, 0), s > 0 ? 2 : 4, 1);
    // Legs: seated, the thighs along the seat and the shins down over the step's edge; standing, straight under the body.
    const hip = V(s * 0.09, 0.22, 0.02), knee = V(s * 0.1, 0.27, 0.52), ankle = V(s * 0.1, -0.3, 0.6);
    const hipU = hip.clone().add(V(...rise)), kneeU = V(s * 0.1, 0.56, 0.4), ankleU = V(s * 0.1, 0.13, 0.42);
    add(limb(hip, knee, 0.075, 0.06, 6), 5, 3, limb(hipU, kneeU, 0.075, 0.06, 6));
    add(limb(knee, ankle, 0.055, 0.045, 6), 5, 3, limb(kneeU, ankleU, 0.055, 0.045, 6));
    const shoe = (a, toes) => new THREE.BoxGeometry(0.09, 0.07, 0.15).translate(a.x, a.y - 0.04, a.z + toes);
    add(shoe(ankle, 0.04), 5, 5, shoe(ankleU, 0.05));
  }
  // The scarf held up between the hands: a strip, gathered at the neck until it is held up.
  const strip = new THREE.PlaneGeometry(1, 1, 8, 1), sp = strip.attributes.position, su = new Float32Array(sp.count * 2);
  for (let i = 0; i < sp.count; i++) { su[i * 2] = sp.getX(i) + 0.5; su[i * 2 + 1] = 0.5 - sp.getY(i); sp.setXYZ(i, 0, SY + 0.04, 0.05); }
  add(strip, 7, 4, null, su);
  return mergeGeometries(parts);
}

// The grass's grain in the light: a tiled normal map of short blades, drawn once.
function grassNormal() {
  const c = canvas(256, 256), g = c.getContext('2d'), rnd = seeded(21);
  g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const x = rnd() * 256, y = rnd() * 256, a = rnd() * Math.PI * 2, nx = 128 + Math.cos(a) * 70, ny = 128 + Math.sin(a) * 70;
    g.strokeStyle = `rgba(${nx | 0},${ny | 0},230,.55)`; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 3, y + Math.sin(a) * 3); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// `phone`: fewer people and a smaller pitch texture. `flags`: how the crowd's flags are held ('a' hand flags through
// the stands, 'b' big flags from the front rows, 'c' both; none, the flags as they were).
export function makeStadium(scene, { half, wide, phone = false, kits, flags = null }) {
  const group = new THREE.Group(), run = 3.5, rnd = seeded(5);
  scene.add(group);
  // The sky: a deep night with a purple glow low down where the city is.
  const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: {},
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 vP;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        float a = hash(vec3(i,1.)), b = hash(vec3(i+vec2(1,0),1.)), c = hash(vec3(i+vec2(0,1),1.)), d = hash(vec3(i+1.,1.));
        return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
      void main(){ float h = clamp(vP.y,0.,1.);
        vec3 low = vec3(.2,.12,.3), mid = vec3(.04,.055,.11), top = vec3(.008,.012,.03);
        vec3 c = mix(low, mid, smoothstep(0.,.2,h)); c = mix(c, top, smoothstep(.2,.75,h));
        // Thin cloud lit purple from the city and white from the floodlights.
        vec2 q = vP.xz / max(.15, vP.y) * 1.6;
        float cl = smoothstep(.55, .95, noise(q) * .65 + noise(q * 2.3 + 4.) * .35) * smoothstep(.06,.3,h) * (1. - smoothstep(.5,.9,h));
        c += cl * vec3(.09,.07,.13);
        // Stars, fewer near the glow.
        vec3 g = floor(vP * 260.); float st = step(.9965, hash(g)) * smoothstep(.15,.5,h) * (.5 + .5 * hash(g + 3.));
        c += st * vec3(.8,.85,1.) * (1. - cl);
        gl_FragColor = vec4(c,1.); }`,
  }));
  group.add(sky);

  // The grass.
  const pt = tex(pitchTexture(half, wide, run, phone ? 28 : 48), { aniso: 12 });
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry((half + run) * 2, (wide + run) * 2),
    new THREE.MeshStandardMaterial({ map: pt, roughness: 0.9, normalMap: grassNormal(), normalScale: new THREE.Vector2(0.55, 0.55) }));
  pitch.material.normalMap.repeat.set((half + run) * 2 / 1.6, (wide + run) * 2 / 1.6);
  pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true;
  group.add(pitch);
  // A dark apron out to the stands.
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#10161c', roughness: 1 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = -0.02; group.add(apron);

  // Boards round the pitch, 1 m high, set 1.8 m back from the lines.
  const bt = tex(boardTexture(), { repeat: [1, 1] });
  bt.wrapS = THREE.RepeatWrapping;
  const boardMat = new THREE.MeshStandardMaterial({ color: '#0b0f16', emissive: '#ffffff', emissiveMap: bt, emissiveIntensity: 1.3, map: bt, roughness: 0.5 });
  const bh = BOARD.h, bx = half + BOARD.end, by = wide + BOARD.side, boards = [];
  for (const [w, x, z, ry] of [[bx * 2, 0, -by, 0], [bx * 2, 0, by, Math.PI], [by * 2, -bx, 0, Math.PI / 2], [by * 2, bx, 0, -Math.PI / 2]]) {
    const geo = new THREE.BoxGeometry(w, bh, BOARD.t);
    // The text repeats along the board at its own size.
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * w / 26);
    const b = new THREE.Mesh(geo, boardMat); b.position.set(x, bh / 2, z); b.rotation.y = ry; group.add(b); boards.push(b);
  }

  // The stands: rising rows on every side, the seats in BEHI's purple with a teal band, a roof edge lit underneath.
  const rows = phone ? 7 : STAND.rows, { rise, deep, gap } = STAND;
  const standParts = [], seatParts = [], fans = [];
  const sides = [
    // The near side, under the broadcast camera, is a low open terrace so the camera sees over it.
    { len: (bx + gap) * 2 + 8, at: by + gap, ry: 0 }, { len: (bx + gap) * 2 + 8, at: by + gap, ry: Math.PI, low: true },
    { len: (by + gap) * 2, at: bx + gap, ry: Math.PI / 2 }, { len: (by + gap) * 2, at: bx + gap, ry: -Math.PI / 2 },
  ];
  for (const s of sides) {
    for (let r = 0; r < (s.low ? STAND.near : rows); r++) {
      const step = new THREE.BoxGeometry(s.len, rise * (r + 1), deep);
      step.translate(0, (rise * (r + 1)) / 2, -(s.at + r * deep + deep / 2));
      step.rotateY(s.ry); standParts.push(step.toNonIndexed());
      const seat = new THREE.BoxGeometry(s.len - 0.4, 0.08, 0.36);
      seat.translate(0, rise * (r + 1) + 0.04, -(s.at + r * deep + 0.3));
      seat.rotateY(s.ry);
      const band = r === 3 || r === 4;
      const col = new THREE.Color(band ? '#1b8f7b' : r % 2 ? '#3a2a78' : '#33256a'), n = seat.toNonIndexed();
      const cs = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < cs.length; i += 3) { cs[i] = col.r; cs[i + 1] = col.g; cs[i + 2] = col.b; }
      n.setAttribute('color', new THREE.BufferAttribute(cs, 3)); n.deleteAttribute('uv'); seatParts.push(n);
      // People along the row, most seats taken, a few gaps, never closer than FAN.apart.
      const per = Math.floor(s.len / 0.62);
      for (let i = 0; i < per; i++) {
        if (rnd() < (phone ? 0.45 : 0.22)) continue;
        const x = -s.len / 2 + 0.31 + i * 0.62 + (rnd() - 0.5) * (0.62 - FAN.apart), z = -(s.at + r * deep + 0.5), y = rise * (r + 1) - 0.05;
        const v = new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.ry);
        const home = s.ry !== Math.PI / 2 || rnd() < 0.3;
        // `round`: where round the ground, the way a wave goes.
        fans.push({ v, ry: s.ry, home, side: home ? 0 : 1, round: (Math.atan2(-v.z, v.x) / (Math.PI * 2) + 1) % 1, seed: rnd(), skin: rnd(), shade: 1 - (r / rows) * 0.55, row: r, low: !!s.low });
      }
    }
    if (s.low) continue;
    // The roof: a slab above the back rows with a lit edge.
    const roof = new THREE.BoxGeometry(s.len, 0.3, rows * deep + 2);
    roof.translate(0, rise * rows + 5.5, -(s.at + (rows * deep) / 2 + 0.6)); roof.rotateY(s.ry); standParts.push(roof.toNonIndexed());
    const back = new THREE.BoxGeometry(s.len, rise * rows + 5.6, 0.3);
    back.translate(0, (rise * rows + 5.6) / 2, -(s.at + rows * deep + 0.2)); back.rotateY(s.ry); standParts.push(back.toNonIndexed());
  }
  for (const p of standParts) p.deleteAttribute('uv');
  const stands = new THREE.Mesh(mergeGeometries(standParts), new THREE.MeshStandardMaterial({ color: '#2a2f3a', roughness: 0.9 }));
  stands.receiveShadow = true; group.add(stands);
  const seats = new THREE.Mesh(mergeGeometries(seatParts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
  group.add(seats);
  // Each roof front: a lit fascia (a teal line over a purple one), downlights under it, and steel trusses holding it.
  const stripMat = new THREE.MeshBasicMaterial({ color: '#cfe9ff' }), tealMat = new THREE.MeshBasicMaterial({ color: '#3ee6c4' }), purpleMat = new THREE.MeshBasicMaterial({ color: '#8f6cff' });
  const steel = new THREE.MeshStandardMaterial({ color: '#4a505c', roughness: 0.5, metalness: 0.6 }), trussParts = [];
  const Y = new THREE.Vector3(0, 1, 0);
  for (const s of sides.filter(s => !s.low)) {
    const top = rise * rows + 5.3, front = -(s.at - 0.3);
    for (const [mat, dy, hgt] of [[stripMat, 0, 0.08], [tealMat, 0.32, 0.06], [purpleMat, 0.22, 0.05]]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(s.len, hgt, 0.1), mat);
      strip.position.set(0, top + dy, front).applyAxisAngle(Y, s.ry); strip.rotation.y = s.ry; group.add(strip);
    }
    const fascia = new THREE.BoxGeometry(s.len, 0.7, 0.18); fascia.translate(0, top + 0.27, front - 0.05); fascia.rotateY(s.ry); trussParts.push(fascia.toNonIndexed());
    for (let x = -s.len / 2 + 3; x < s.len / 2; x += 6) {
      const col = new THREE.BoxGeometry(0.22, top, 0.22); col.translate(x, top / 2, -(s.at + rows * deep + 0.4)); col.rotateY(s.ry); trussParts.push(col.toNonIndexed());
      const beam = new THREE.BoxGeometry(0.16, 0.5, rows * deep + 1.4); beam.translate(x, top - 0.1, -(s.at + (rows * deep) / 2 + 0.3)); beam.rotateY(s.ry); trussParts.push(beam.toNonIndexed());
      const brace = new THREE.BoxGeometry(0.1, 0.1, 3.2); brace.rotateX(-0.75); brace.translate(x, top - 1.3, -(s.at + rows * deep - 0.6)); brace.rotateY(s.ry); trussParts.push(brace.toNonIndexed());
    }
  }
  for (const t of trussParts) t.deleteAttribute('uv');
  group.add(new THREE.Mesh(mergeGeometries(trussParts), steel));

  // The crowd: one instanced mesh, every fan posed in the shader from what pure/crowd.js says they are doing.
  const fanMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const scarves = kits.map(k => [new THREE.Color(k.shirt), new THREE.Color(k.trim)]);
  fanMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uRise: { value: new THREE.Vector3(...FAN.rise) }, uArm: { value: new THREE.Vector4(FAN.shoulder, FAN.shoulderY, FAN.upper, FAN.fore + FAN.hand) },
      uHead: { value: new THREE.Vector3(...FAN.head) }, uScarf: { value: scarves.flat() } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute float aPart; attribute float aKind; attribute vec3 aStand; attribute vec3 aStandN; attribute vec2 aStrip;
      attribute vec4 aFan; attribute vec4 aBody; attribute vec4 aArm;
      uniform vec3 uRise; uniform vec4 uArm; uniform vec3 uHead; uniform vec3 uScarf[4];
      // An arm's turns (pure/crowd.js armJoints): spread out, raised forward, turned in.
      vec3 armTurn(vec3 v, float side) {
        float sp = side * aArm.y, r = aArm.x, yw = -side * aArm.w;
        v = vec3(v.x * cos(sp) - v.y * sin(sp), v.x * sin(sp) + v.y * cos(sp), v.z);
        v = vec3(v.x, v.y * cos(r) + v.z * sin(r), -v.y * sin(r) + v.z * cos(r));
        return vec3(v.x * cos(yw) + v.z * sin(yw), v.y, -v.x * sin(yw) + v.z * cos(yw));
      }
      vec3 bend(vec3 v) { float b = aArm.z; return vec3(v.x, v.y * cos(b) + v.z * sin(b), -v.y * sin(b) + v.z * cos(b)); }
      vec3 handAt(float side, vec3 lift) { return vec3(side * uArm.x, uArm.y, 0.) + lift + armTurn(bend(vec3(0., -uArm.w, 0.)) - vec3(0., uArm.z, 0.), side); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      vec3 lift = uRise * aBody.x + vec3(0., aBody.y, 0.), fanPos = mix(position, aStand, aBody.x) + vec3(0., aBody.y * step(4.5, aPart) * aBody.x, 0.);
      if (aPart < 0.5) fanPos = position + lift;
      else if (aPart > 4.5 && aPart < 5.5) objectNormal = normalize(mix(objectNormal, aStandN, aBody.x));
      else if (aPart < 4.5) {
        float side = aPart < 2.5 ? 1. : -1.;
        vec3 S = vec3(side * uArm.x, uArm.y, 0.), E = S - vec3(0., uArm.z, 0.);
        bool fore = mod(aPart, 2.) < 0.5;
        vec3 v = fore ? bend(position - E) + (E - S) : position - S;
        fanPos = S + lift + armTurn(v, side);
        objectNormal = armTurn(fore ? bend(objectNormal) : objectNormal, side);
      } else if (aPart > 5.5 && aPart < 6.5) {
        float c = cos(aBody.w), s = sin(aBody.w);
        vec3 v = position - uHead;
        fanPos = uHead + lift + vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
        objectNormal = vec3(objectNormal.x * c + objectNormal.z * s, objectNormal.y, -objectNormal.x * s + objectNormal.z * c);
      } else if (aPart > 6.5) {
        vec3 a = handAt(1., lift), b = handAt(-1., lift), p = mix(a, b, aStrip.x) - vec3(0., 0.04 + aStrip.y * 0.17 + sin(aStrip.x * 3.1416) * 0.035, -0.02);
        fanPos = mix(position + lift, p, aBody.z);
      }`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n      transformed = fanPos;')
      .replace('#include <color_vertex>', `#include <color_vertex>
      // The shirt is the fan's own colour; skin, hair, trousers and shoes from their make-up; the scarf in their side's
      // two colours, striped (others wear a collar in their shirt); a few wear a beanie in their colours.
      float shade = aFan.w, seed = aFan.y; int side = int(aFan.x + .5);
      vec3 team0 = uScarf[side * 2], team1 = uScarf[side * 2 + 1];
      vec3 skin = mix(vec3(.3, .18, .11), vec3(.92, .74, .6), aFan.z), hair = mix(vec3(.04, .03, .03), vec3(.42, .27, .14), fract(seed * 17.));
      vec3 stripes = mod(floor(aStrip.x * 7.), 2.) < .5 ? team0 : team1;
      if (aKind > .5 && aKind < 1.5) vColor = skin * shade;
      else if (aKind < 2.5 && aKind > 1.5) vColor = (seed > .8 && seed < .9 ? stripes : hair) * shade;
      else if (aKind < 3.5 && aKind > 2.5) vColor = vec3(.09, .1, .13) * shade;
      else if (aKind < 4.5 && aKind > 3.5) vColor = seed < .3 ? stripes * shade : vColor;
      else if (aKind > 4.5) vColor = vec3(.05) * shade;`);
  };
  fanMat.customProgramCacheKey = () => 'crowd';
  const crowd = new THREE.InstancedMesh(fanGeometry(), fanMat, fans.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  // Most wear the colours, the rest coats and hoodies; the back rows sit in the roof's shade.
  const coats = ['#2b3140', '#3d4456', '#1d2230', '#55505a', '#6b6f7a', '#4a3c2e', '#2e3b33', '#5b2a35'];
  const homeCols = [kits[0].shirt, kits[0].shirt, kits[0].trim, ...coats], awayCols = [kits[1].shirt, kits[1].trim, '#ff8a3d', ...coats];
  const fanAt = new Float32Array(fans.length * 4), body = new Float32Array(fans.length * 4), arm = new Float32Array(fans.length * 4);
  fans.forEach((f, i) => {
    // Square to the pitch and never bigger than FAN, so no two fans' arms meet (pure/crowd.js's test).
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), f.ry);
    const s = 0.96 + rnd() * 0.04;
    f.s = s;
    m4.compose(f.v, q, new THREE.Vector3(s, s, s)); crowd.setMatrixAt(i, m4);
    const pal = f.home ? homeCols : awayCols;
    col.set(pal[Math.floor(rnd() * pal.length)]).offsetHSL(0, -0.1, (rnd() - 0.5) * 0.1).multiplyScalar(f.shade * 0.85); crowd.setColorAt(i, col);
    fanAt.set([f.side, f.seed, f.skin, f.shade * 0.85], i * 4);
  });
  const geo = crowd.geometry;
  geo.setAttribute('aFan', new THREE.InstancedBufferAttribute(fanAt, 4));
  for (const [n, a] of [['aBody', body], ['aArm', arm]]) geo.setAttribute(n, new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage));
  const mood = makeCrowd(), cheer = { value: 0 };
  let posedAgo = Infinity;
  // Every fan posed for now: what the crowd is doing, and each head turned to the ball.
  // A flag's holder grips its pole in both fists; a fan who has caught the ball gets up with it held over his head, and
  // throws it back (eased in and out of what the crowd is doing).
  const poseCrowd = b => {
    const bx = b.x, bz = -b.y;
    fans.forEach((f, i) => {
      const dx = bx - f.v.x, dz = bz - f.v.z, c = Math.cos(f.ry), sn = Math.sin(f.ry);
      fanPose(mood, f, Math.max(-0.9, Math.min(0.9, Math.atan2(dx * c - dz * sn, dx * sn + dz * c))), body, arm, i * 4);
    });
    // A holder stands with whoever stands beside him (a wave starting at him), or the cloth would be in their faces.
    for (const h of held) {
      const o = h.i * 4;
      for (const j of h.beside) body[o] = Math.max(body[o], body[j * 4]);
      poleArms(body[o], arm, o); body[o + 2] = 0;
    }
    if (catcher) {
      const o = catcher.i * 4, k = catcher.thrown === null ? 0 : Math.min(1, (mood.t - catcher.thrown) / 0.3);
      const w = Math.min(1, (mood.t - catcher.since) / 0.3) * (catcher.done === null ? 1 : Math.max(0, 1 - (mood.t - catcher.done) / 0.5)), e = w * w * (3 - 2 * w);
      body[o] += (1 - body[o]) * e; body[o + 1] *= 1 - e; body[o + 2] *= 1 - e;
      for (let j = 0; j < 4; j++) arm[o + j] += (CATCH.up[j] + (CATCH.throw[j] - CATCH.up[j]) * k - arm[o + j]) * e;
    }
    geo.attributes.aBody.needsUpdate = true; geo.attributes.aArm.needsUpdate = true;
  };
  // A point in a fan's own space (seated: y up, z toward the pitch) where it is in the ground, as drawn.
  const fanToWorld = (f, x, y, z, out) => { const c = Math.cos(f.ry), sn = Math.sin(f.ry); return out.set(f.v.x + f.s * (x * c + z * sn), f.v.y + f.s * y, f.v.z + f.s * (-x * sn + z * c)); };
  // Where fan `i` holds something in both hands as he is posed now: between his fists, lifted as he stands.
  const handsOf = (i, out) => {
    const o = i * 4, a = [arm[o], arm[o + 1], arm[o + 2], arm[o + 3]], l = armJoints(a, 1).H, r = armJoints(a, -1).H, up = body[o];
    return fanToWorld(fans[i], (l[0] + r[0]) / 2 + FAN.rise[0] * up, (l[1] + r[1]) / 2 + FAN.rise[1] * up + body[o + 1], (l[2] + r[2]) / 2 + FAN.rise[2] * up, out);
  };
  // The fan who has caught the ball: the nearest to where it is held up who holds no flag.
  let catcher = null;
  const catcherFor = c => {
    const at = toThree(c.at.x, c.at.y, 0);
    let best = -1, bd = Infinity;
    fans.forEach((f, i) => { const d = Math.hypot(f.v.x - at.x, f.v.z - at.z); if (d < bd && !held.some(h => h.i === i)) { bd = d; best = i; } });
    return { c, i: best, since: mood.t, thrown: null, done: null };
  };
  group.add(crowd);

  // Four floodlight masts at the corners, each a bank of lamps that glows.
  const lampC = canvas(64, 64), lg = lampC.getContext('2d');
  lg.fillStyle = '#20242c'; lg.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { const gr = lg.createRadialGradient(6 + x * 10.4, 10 + y * 14, 0, 6 + x * 10.4, 10 + y * 14, 6); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#dfe9ff'); lg.fillStyle = gr; lg.fillRect(1 + x * 10.4, 4 + y * 14, 10, 12); }
  const lampMat = new THREE.MeshBasicMaterial({ map: tex(lampC) });
  const mastMat = new THREE.MeshStandardMaterial({ color: '#3b414d', roughness: 0.6, metalness: 0.4 });
  const glowC = canvas(128, 128), gg = glowC.getContext('2d'), gr = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.2, 'rgba(220,235,255,.35)'); gr.addColorStop(1, 'rgba(220,235,255,0)');
  gg.fillStyle = gr; gg.fillRect(0, 0, 128, 128);
  const glowMat = new THREE.SpriteMaterial({ map: tex(glowC), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying float vY; varying vec3 vN, vV; void main(){ vY = uv.y; vec4 w = modelViewMatrix * vec4(position,1.); vV = normalize(-w.xyz); vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * w; }',
    fragmentShader: 'varying float vY; varying vec3 vN, vV; void main(){ float edge = pow(abs(dot(vN, vV)), 1.6); gl_FragColor = vec4(vec3(.75,.82,1.) * .085 * edge * smoothstep(0., 1., vY), 1.); }',
  });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (bx + gap + rows * deep + 2), z = sz * (by + gap + rows * deep + 2), h = 26;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.5, h, 8), mastMat); mast.position.set(x, h / 2, z); group.add(mast);
    const head = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 0.4), [mastMat, mastMat, mastMat, mastMat, lampMat, mastMat]);
    head.position.set(x, h + 1, z); head.lookAt(0, 0, 0); group.add(head);
    const glow = new THREE.Sprite(glowMat); glow.scale.set(14, 14, 1); glow.position.copy(head.position).add(new THREE.Vector3(-x, -h, -z).normalize().multiplyScalar(0.6)); group.add(glow);
    // The beam: a long soft cone, brightest at the lamps, fading out toward the grass.
    const to = new THREE.Vector3(-x * 0.25, 0, -z * 0.25), from = head.position.clone(), len = from.distanceTo(to);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(9, len, 24, 1, true), beamMat);
    cone.position.copy(from).lerp(to, 0.5); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize()); cone.renderOrder = 2;
    group.add(cone);
  }

  // The goals, built like real ones: one round white tube for the posts and crossbar, bent round at the top corners; a
  // curved stay from each corner back down to a floor frame with pegs; and a fine knotted net hung from the stays, over
  // the top and down the back with a little sag, and a panel under each stay. The ball meets the same curve (STAY).
  const postMat = new THREE.MeshStandardMaterial({ color: '#f5f6f8', roughness: 0.32, metalness: 0.08 });
  const nt = tex(netTexture(), { repeat: [1, 1] });
  const netMat = new THREE.MeshStandardMaterial({ map: nt, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.9, color: '#eceef2' });
  const nets = [], MESH = 0.12, hw = GOAL_W / 2, RB = 0.16;
  // Distance along the stay from its top, so the mesh's squares stay square down the curve.
  const L = [0];
  for (let k = 1; k <= 40; k++) { const [a0, b0] = stayAt((k - 1) / 40), [a1, b1] = stayAt(k / 40); L.push(L[k - 1] + Math.hypot(a1 - a0, b1 - b0)); }
  const along = t => { const f = t * 40, k = Math.min(39, Math.floor(f)); return L[k] + (L[k + 1] - L[k]) * (f - k); };
  for (const s of [-1, 1]) {
    const gx = s * half, goal = new THREE.Group(), at = (d, y, z) => toThree(gx + s * d, y, z);
    // Posts and bar as one bent tube, round at the top corners.
    const frame = [at(0, -hw, 0), at(0, -hw, GOAL_H - RB)];
    for (let k = 1; k < 8; k++) { const a = Math.PI - (k / 8) * (Math.PI / 2); frame.push(at(0, -hw + RB + RB * Math.cos(a), GOAL_H - RB + RB * Math.sin(a))); }
    frame.push(at(0, -hw + RB, GOAL_H), at(0, hw - RB, GOAL_H));
    for (let k = 1; k < 8; k++) { const a = Math.PI / 2 - (k / 8) * (Math.PI / 2); frame.push(at(0, hw - RB + RB * Math.cos(a), GOAL_H - RB + RB * Math.sin(a))); }
    frame.push(at(0, hw, GOAL_H - RB), at(0, hw, 0));
    const fm = new THREE.Mesh(bentTube(frame, POST, 16), postMat); fm.castShadow = true; goal.add(fm);
    // The stays and the floor frame, thinner, with a peg at each back corner.
    for (const y of [-hw, hw]) {
      const st = new THREE.Mesh(bentTube(Array.from({ length: 17 }, (_, k) => { const [d, z] = stayAt(k / 16); return at(d, y, z); }), 0.03, 10), postMat); st.castShadow = true; goal.add(st);
      goal.add(new THREE.Mesh(bentTube([at(0, y, 0.03), at(NET_D, y, 0.03)], 0.028, 10), postMat));
      const peg = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), postMat); peg.position.copy(at(NET_D, y, 0.04)); goal.add(peg);
    }
    goal.add(new THREE.Mesh(bentTube([at(NET_D, -hw, 0.03), at(NET_D, hw, 0.03)], 0.028, 10), postMat));
    // The net over the top and down the back: across from stay to stay, down their curve, sagging a little between them.
    const back = new THREE.PlaneGeometry(1, 1, 30, 18), bp = back.attributes.position, buv = back.attributes.uv, out = [];
    for (let i = 0; i < bp.count; i++) {
      const u = buv.getX(i), t = 1 - buv.getY(i), y = -hw + GOAL_W * u, [d, z] = stayAt(t);
      // Outward along the curve: at right angles to it, back and up.
      const [d1, z1] = stayAt(Math.min(1, t + 0.01)), [d0, z0] = stayAt(Math.max(0, t - 0.01)), tl = Math.hypot(d1 - d0, z1 - z0) || 1, od = -(z1 - z0) / tl, oz = (d1 - d0) / tl;
      const sag = 0.07 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, t * 1.1));
      const v = at(d + Math.abs(od) * sag, y, z - sag * 0.6); bp.setXYZ(i, v.x, v.y, v.z);
      out.push(s * Math.abs(od), Math.abs(oz));
      buv.setXY(i, (u * GOAL_W) / MESH, along(t) / MESH);
    }
    back.computeVertexNormals();
    const backMesh = new THREE.Mesh(back, netMat); goal.add(backMesh);
    // Each side: the area under its stay, from the post back to the floor frame.
    for (const y of [-hw, hw]) {
      const V = [], U = [], N = 12, tri = (...q) => { for (const [d, z] of q) { const v = at(d, y, z); V.push(v.x, v.y, v.z); U.push(d / MESH, z / MESH); } };
      for (let k = 0; k < N; k++) { const [d0, z0] = stayAt(k / N), [d1, z1] = stayAt((k + 1) / N); tri([d0, 0.03], [d1, 0.03], [d1, z1]); tri([d0, 0.03], [d1, z1], [d0, z0]); }
      const [sd, sz] = stayAt(0);
      tri([0, 0.03], [sd, 0.03], [sd, sz]); tri([0, 0.03], [sd, sz], [0, GOAL_H - 0.04]);
      const side = new THREE.BufferGeometry();
      side.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); side.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); side.computeVertexNormals();
      goal.add(new THREE.Mesh(side, netMat));
    }
    group.add(goal);
    nets.push({ s, gx, back: backMesh, rest: bp.array.slice(), out, bulge: 0, at: [0, 1] });
  }

  // The ball.
  // The ball: the star ball from the penalty spot (eight large stars edged in silver, navy and green; its map drawn once
  // as assets/ball-stars.webp), lit by the floodlights here. Its turn comes from the match; the stars sit as on the spot.
  const starTex = new THREE.TextureLoader().load('assets/ball-stars.webp');
  starTex.colorSpace = THREE.SRGBColorSpace; starTex.anisotropy = 4;
  const ball = new THREE.Group(), ballMesh = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 28), new THREE.MeshStandardMaterial({ map: starTex, roughness: 0.38 }));
  ballMesh.rotation.set(0.4, 0.6, 0.1); ballMesh.castShadow = true; ball.add(ballMesh); group.add(ball);
  // Soft contact shadows: dark ovals under each player and the ball, so they sit on the grass even where the floodlight
  // shadow is faint.
  const blobC = canvas(64, 64), bgc = blobC.getContext('2d'), bgr = bgc.createRadialGradient(32, 32, 0, 32, 32, 32);
  bgr.addColorStop(0, 'rgba(0,0,0,.55)'); bgr.addColorStop(1, 'rgba(0,0,0,0)'); bgc.fillStyle = bgr; bgc.fillRect(0, 0, 64, 64);
  const blobMat = new THREE.MeshBasicMaterial({ map: tex(blobC), transparent: true, depthWrite: false });
  const blob = (size) => { const b = new THREE.Mesh(new THREE.PlaneGeometry(size, size), blobMat); b.rotation.x = -Math.PI / 2; b.position.y = 0.012; b.renderOrder = 1; group.add(b); return b; };
  const ballBlob = blob(0.5);
  ballBlob.material = blobMat.clone();

  // Lights: the floodlights as one shadowing key light and a soft fill, under a cool night sky.
  const hemi = new THREE.HemisphereLight('#a9b8ff', '#183018', 0.75); group.add(hemi);
  const key = new THREE.DirectionalLight('#fff6e8', 2.4);
  key.position.set(-18, 30, 16); key.castShadow = true;
  const sc = key.shadow.camera; sc.left = -half - 4; sc.right = half + 4; sc.top = wide + 6; sc.bottom = -wide - 6; sc.near = 5; sc.far = 80;
  key.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  group.add(key, key.target);
  const fill = new THREE.DirectionalLight('#cfdcff', 0.9); fill.position.set(20, 22, -18); group.add(fill);
  const rim = new THREE.DirectionalLight('#e8eeff', 0.7); rim.position.set(18, 26, 20); group.add(rim);
  scene.fog = new THREE.FogExp2('#0c1122', 0.0055);
  sky.material.fog = false;

  // Pitch side: the corner flags, two dugouts with their benches, and the big screen over the far end.
  const flagMat = new THREE.MeshStandardMaterial({ color: '#ff8a3d', side: THREE.DoubleSide, roughness: 0.7 }), poleMat = new THREE.MeshStandardMaterial({ color: '#f2f2f2', roughness: 0.4 });
  const cornerFlags = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.5, 8), poleMat); pole.position.set(sx * half, 0.75, -sy * wide); pole.castShadow = true; group.add(pole);
    const fg = new THREE.PlaneGeometry(0.42, 0.3, 6, 1); fg.translate(0.21, 0, 0);
    const flag = new THREE.Mesh(fg, sx > 0 ? flagMat : new THREE.MeshStandardMaterial({ color: '#7d4fe0', side: THREE.DoubleSide, roughness: 0.7 }));
    flag.position.set(sx * half, 1.35, -sy * wide); group.add(flag); cornerFlags.push({ flag, rest: fg.attributes.position.array.slice(), ph: cornerFlags.length });
  }
  const shell = new THREE.MeshStandardMaterial({ color: '#1b212b', roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.92 });
  const glass = new THREE.MeshStandardMaterial({ color: '#9fb6d8', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.18 });
  const benchMat = new THREE.MeshStandardMaterial({ color: '#2f2650', roughness: 0.6 });
  for (const dx of DUGOUT.at) {
    const dug = new THREE.Group();
    const back = new THREE.Mesh(new THREE.BoxGeometry(6, 1.9, 0.12), shell); back.position.set(0, 0.95, -0.9); dug.add(back);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.08, 1.9), glass); roof.position.set(0, 1.92, 0); dug.add(roof);
    for (const e of [-3, 3]) { const side = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.9, 1.9), glass); side.position.set(e, 0.95, 0); dug.add(side); }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.45, 0.5), benchMat); bench.position.set(0, 0.22, -0.55); dug.add(bench);
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.5, 0.08), benchMat); seatBack.position.set(0, 0.7, -0.8); dug.add(seatBack);
    dug.position.set(dx, 0, wide + DUGOUT.out); dug.rotation.y = Math.PI; group.add(dug);
  }
  // The big screen: the score in lights over the far end, the house's colours round its frame.
  const scr = canvas(512, 160), sg = scr.getContext('2d');
  const screenTex = tex(scr);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(12, 3.75), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }));
  screen.position.set(-(bx + gap + rows * deep + 1.5), rise * rows + 9.5, 0); screen.rotation.y = Math.PI / 2; group.add(screen);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.3, 12.6), steel); frame.position.copy(screen.position).add(new THREE.Vector3(-0.25, 0, 0)); group.add(frame);
  let shown = '';
  function paintScreen(text) {
    if (text === shown) return;
    shown = text;
    sg.fillStyle = '#05070b'; sg.fillRect(0, 0, 512, 160);
    const gr = sg.createLinearGradient(0, 0, 512, 0); gr.addColorStop(0, '#3ee6c4'); gr.addColorStop(1, '#b49cff');
    sg.fillStyle = gr; sg.fillRect(0, 0, 512, 6); sg.fillRect(0, 154, 512, 6);
    sg.font = '800 50px "JetBrains Mono", ui-monospace, monospace'; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.fillStyle = '#e8edf5';
    sg.fillText(text, 256, 84);
    sg.fillStyle = 'rgba(0,0,0,.35)'; for (let x = 0; x < 512; x += 4) sg.fillRect(x, 0, 1, 160);
    screenTex.needsUpdate = true;
  }
  paintScreen('BEHI 0 - 0 BOTS');

  // In the crowd: flags, and camera flashes going off. As they were: cloths above fans, flapping. Otherwise each held
  // up on its pole by a fan (pure/flags.js) and waved with the crowd: hand flags through the stands, big flags from the
  // front rows leaning out over the front, or both.
  const crowdFlags = [], held = [], v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), grip = [0, 0, 0], air = [0, 0, 0], pole = { up: [0, 0, 0], base: [0, 0, 0], tip: [0, 0, 0] };
  if (!flags) {
    const flagGeo = new THREE.PlaneGeometry(1.2, 0.8, 6, 1); flagGeo.translate(0.6, 0, 0);
    for (let i = 0; i < (phone ? 10 : 22); i++) {
      const f = fans[Math.floor(rnd() * fans.length)];
      const col = (f.home ? [kits[0].shirt, kits[0].trim] : [kits[1].shirt, kits[1].trim])[i % 2];
      const m = new THREE.Mesh(flagGeo.clone(), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.8 }));
      m.position.copy(f.v).add(new THREE.Vector3(0, 2.1, 0)); m.rotation.y = f.ry + Math.PI / 2; group.add(m);
      crowdFlags.push({ m, rest: m.geometry.attributes.position.array.slice(), ph: rnd() * 6 });
    }
  } else {
    // Big flags spread along the far side's front (the broadcast's backdrop) and each end's.
    const fz = -(by + gap + 0.5), ex = bx + gap + 0.5, far = xs => xs.map(x => ({ x, z: fz })), ends = zs => zs.flatMap(z => [{ x: -ex, z }, { x: ex, z }]);
    const count = {
      a: [{ hand: 22 }, { hand: 10 }],
      b: [{ bigAt: [...far([-15, -5, 5, 15]), ...ends([-6, 6])] }, { bigAt: [...far([-9, 9]), ...ends([0])] }],
      c: [{ bigAt: [...far([-12, 0, 12]), ...ends([0])], hand: 14 }, { bigAt: [...far([0]), ...ends([0])], hand: 6 }],
    }[flags][phone ? 1 : 0];
    const grid = { hand: [8, 5], big: [11, 7] }, pos = [], uv = [], idx = [];
    for (const h of pickHolders(fans, { ...count, rand: rnd })) {
      const [nu, nv] = grid[h.kind], o = pos.length / 3, design = h.kind === 'big' ? 3 : Math.floor(h.fan.seed * 7) % 3;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { pos.push(0, 0, 0); uv.push((design + i / (nu - 1)) / 4, 1 - (h.fan.side + j / (nv - 1)) / 2); }
      for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = o + j * nu + i; idx.push(a, a + nu, a + 1, a + 1, a + nu, a + nu + 1); }
      const beside = fans.flatMap((f, j) => (f !== h.fan && Math.abs(f.v.y - h.fan.v.y) < 0.1 && Math.hypot(f.v.x - h.fan.v.x, f.v.z - h.fan.v.z) < 1.4 ? [j] : []));
      const c = Math.cos(h.fan.ry), sn = Math.sin(h.fan.ry);
      held.push({ ...h, i: fans.indexOf(h.fan), beside, o: o * 3, nu, nv, away: [-sn, 0, -c], along: [c, 0, -sn], wave: {}, wind: new THREE.Vector3(BREEZE[0], 0, -BREEZE[1]), tip: null, phase: h.fan.seed * 6.3 });
    }
    const cloth = new THREE.BufferGeometry();
    cloth.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); cloth.setAttribute('normal', new THREE.Float32BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    cloth.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); cloth.setIndex(idx);
    const clothMesh = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map: tex(flagTexture(kits)), side: THREE.DoubleSide, roughness: 0.85 }));
    clothMesh.frustumCulled = false; clothMesh.name = 'crowd flags'; group.add(clothMesh);
    // The poles, light alloy, and a gilt knob on each.
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#c9ccd2', roughness: 0.35, metalness: 0.6 }), held.length);
    const knobs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: '#d8b45a', roughness: 0.3, metalness: 0.8 }), held.length);
    for (const m of [poles, knobs]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); }
    poles.name = 'crowd flag poles';
    Object.assign(held, { cloth, poles, knobs });
  }
  const flashC = canvas(32, 32), fc = flashC.getContext('2d'), fgr = fc.createRadialGradient(16, 16, 0, 16, 16, 16);
  fgr.addColorStop(0, 'rgba(255,255,255,1)'); fgr.addColorStop(0.3, 'rgba(220,230,255,.5)'); fgr.addColorStop(1, 'rgba(255,255,255,0)'); fc.fillStyle = fgr; fc.fillRect(0, 0, 32, 32);
  const flashMat = new THREE.SpriteMaterial({ map: tex(flashC), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  const flashes = [];
  for (let i = 0; i < (phone ? 6 : 14); i++) { const sp = new THREE.Sprite(flashMat.clone()); sp.scale.set(0.9, 0.9, 1); sp.visible = false; group.add(sp); flashes.push({ sp, t: rnd() * 3 }); }

  return {
    ball, blob,
    // A goal: the net billows where the ball went in and the crowd goes up.
    goal(team, y, z) { const n = nets.find(n => n.s === (team === 0 ? 1 : -1)); n.bulge = 1; n.at = [y, z]; },
    set cheer(v) { cheer.value = v; },
    // What the crowd sees: a goal, a shot or a save, for `team`'s fans.
    sees(kind, team) { crowdSees(mood, kind, team); },
    // For the tests: the crowd's mood, who holds each flag (fan by fan as the crowd is drawn) and its kind, and who has
    // caught the ball.
    get crowd() { return mood; },
    get flagHolders() { return held.map(h => ({ i: h.i, kind: h.kind, nu: h.nu, nv: h.nv, o: h.o / 3 })); },
    get catcher() { return catcher ? catcher.i : null; },
    score(text) { paintScreen(text); },
    update(t, dt, b) {
      // The crowd posed forty times a second at most (every other frame at sixty).
      stepCrowd(mood, dt, Math.random); posedAgo += dt;
      const posed = posedAgo >= 1 / 40, since = Math.min(posedAgo, 0.1);
      if (posed) { posedAgo = 0; poseCrowd(b); }
      // Flags flap: a travelling wave along each cloth, stronger at its free end.
      for (const f of [...cornerFlags, ...crowdFlags]) {
        const p = (f.flag || f.m).geometry.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = f.rest[i * 3]; p.setZ(i, Math.sin(t * 6 + x * 7 + f.ph) * 0.06 * x * (f.m ? 1.6 : 1)); }
        p.needsUpdate = true;
      }
      // The crowd's flags on their poles, moved as the crowd is posed: waved as it feels, the cloth in the breeze and the
      // swing's own air.
      if (held.length && posed && since > 0) {
        const pos = held.cloth.attributes.position.array, nrm = held.cloth.attributes.normal.array;
        for (const [n, h] of held.entries()) {
          const f = h.fan, o = h.i * 4, up = body[o], g = gripAt(up, grip);
          waveFlag(mood, h.wave, f.side, since, h.kind);
          fanToWorld(f, g[0] + FAN.rise[0] * up, g[1] + FAN.rise[1] * up + body[o + 1], g[2] + FAN.rise[2] * up, v1);
          grip[0] = v1.x; grip[1] = v1.y; grip[2] = v1.z;
          const p = poleOf(grip, h.away, h.along, h.wave.tilt, h.wave.lower, h.kind, pole);
          v2.set(...p.tip);
          if (h.tip) h.wind.lerp(v3.set(BREEZE[0], 0, -BREEZE[1]).addScaledVector(v2, -1 / since).addScaledVector(h.tip, 1 / since), Math.min(1, since * 5)); else h.tip = new THREE.Vector3();
          h.tip.copy(v2); air[0] = h.wind.x; air[1] = h.wind.y; air[2] = h.wind.z;
          shapeCloth(pos, h.o, p.tip, p.up, air, h.away, t, h.phase, h.kind, h.nu, h.nv, nrm);
          const k = FLAGS[h.kind], r = h.kind === 'big' ? 0.02 : 0.012;
          q.setFromUnitVectors(Y, v3.set(...p.up));
          held.poles.setMatrixAt(n, m4.compose(v1.set(...p.base), q, v2.set(r, k.below + k.above, r)));
          held.knobs.setMatrixAt(n, m4.compose(v1.set(...p.tip), q, v2.setScalar(r * 2)));
        }
        held.cloth.attributes.position.needsUpdate = true; held.cloth.attributes.normal.needsUpdate = true;
        held.poles.instanceMatrix.needsUpdate = true; held.knobs.instanceMatrix.needsUpdate = true;
      }
      for (const f of flashes) {
        f.t -= dt;
        if (f.t <= 0) { const fan = fans[Math.floor(Math.random() * fans.length)]; f.sp.position.copy(fan.v).add(new THREE.Vector3(0, 1.1, 0)); f.t = 0.5 + Math.random() * (3 - cheer.value * 2.5); f.on = 0.08; }
        f.on = (f.on || 0) - dt; f.sp.visible = f.on > 0;
      }
      bt.offset.x = (t * 0.02) % 1;
      // The ball: spin from the sim's orientation, its blob shrinking and fading as it rises. Caught by a fan, it goes
      // into his hands as he lifts it, stays there, and leaves them as he throws it back.
      ball.position.copy(toThree(b.x, b.y, b.z));
      const cc = b.crowd;
      if (cc && catcher?.c !== cc) catcher = catcherFor(cc);
      if (catcher && catcher.c !== cc) { catcher.done ??= mood.t; if (mood.t - catcher.done > 0.5) catcher = null; }
      if (catcher && cc) {
        if (cc.thrown && catcher.thrown === null) catcher.thrown = mood.t;
        handsOf(catcher.i, v1);
        const u = cc.thrown ? 1 - Math.min(1, (mood.t - catcher.thrown) / 0.25) : Math.min(1, cc.t / cc.lift), e = u * u * (3 - 2 * u);
        ball.position.lerp(v1, e);
      }
      ball.quaternion.set(b.q[0], b.q[2], -b.q[1], b.q[3]);
      ballBlob.position.set(b.x, 0.013, -b.y);
      const h = Math.max(0, b.z - R), k = 1 / (1 + h * 0.8);
      ballBlob.scale.setScalar(0.55 + h * 0.25); ballBlob.material.opacity = k;
      for (const n of nets) {
        // The net pushed out round the point the ball meets it from inside, springing back.
        const d = (b.x - n.gx) * n.s;
        if (b.inNet && Math.sign(b.x) === n.s && d > 0) {
          const push = Math.max(0, d + R + 0.05 - netDepthAt(b.z));
          if (push > 0) { n.bulge = Math.max(n.bulge, Math.min(1, push * 3 + Math.min(0.6, Math.hypot(b.vx, b.vz) * 0.05))); n.at = [b.y, b.z]; }
        }
        if (n.bulge < 0.002 && !n.moved) continue;
        n.bulge *= Math.exp(-dt * 2.2);
        const p = n.back.geometry.attributes.position, wob = Math.sin(t * 18) * 0.1 + 0.9, r = n.rest;
        for (let i = 0; i < p.count; i++) {
          const k = i * 3, ty = r[k + 2] * -1, d2 = (ty - n.at[0]) ** 2 + (r[k + 1] - n.at[1]) ** 2, f = n.bulge * wob * 0.4 * Math.exp(-d2 / 0.8);
          p.setXYZ(i, r[k] + n.out[i * 2] * f, r[k + 1] + n.out[i * 2 + 1] * f, r[k + 2]);
        }
        p.needsUpdate = true; n.moved = n.bulge >= 0.002;
      }
    },
  };
}
