// The ground for the match: a floodlit five-a-side stadium at night. The pitch is painted once into a texture, the
// stands are a few merged pieces, the crowd one instanced mesh that sways in its shader, the goals real posts with
// nets that give when the ball hits them. Three units are metres; three's x is the sim's x, its z the sim's -y.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GOAL_W, GOAL_H, NET_D, POST, R } from './pure/ball.js';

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

// Netting: a fine knotted mesh, see-through between the cords.
function netTexture() {
  const c = canvas(128, 128), g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128); g.strokeStyle = 'rgba(240,242,248,1)'; g.lineWidth = 5;
  g.beginPath(); for (let i = 0; i <= 128; i += 64) { g.moveTo(i, 0); g.lineTo(i, 128); g.moveTo(0, i); g.lineTo(128, i); } g.stroke();
  g.fillStyle = '#fff'; for (const x of [0, 64, 128]) for (const y of [0, 64, 128]) g.fillRect(x - 4, y - 4, 8, 8);
  return c;
}

// The ball's cover: white with BEHI's purple and teal panels.
function ballTexture() {
  const c = canvas(512, 256), g = c.getContext('2d');
  g.fillStyle = '#f4f5f8'; g.fillRect(0, 0, 512, 256);
  for (let k = 0; k < 4; k++) {
    g.fillStyle = k % 2 ? '#6b45d8' : '#1fb79a';
    g.beginPath();
    for (let x = 0; x <= 512; x += 8) { const y = 128 + Math.sin((x / 512) * Math.PI * 4 + k * 1.6) * 70 * (k % 2 ? 1 : -1); x === 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
    for (let x = 512; x >= 0; x -= 8) { const y = 128 + Math.sin((x / 512) * Math.PI * 4 + k * 1.6) * 70 * (k % 2 ? 1 : -1) + 14; g.lineTo(x, y); }
    g.fill();
  }
  g.strokeStyle = 'rgba(30,30,40,.35)'; g.lineWidth = 2;
  for (let x = 0; x < 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 32, 256); g.stroke(); }
  return c;
}

// One seated fan for the crowd: shoulders and body above the seat back, arms, a head; about 70 triangles. The arms
// are the parts above the shoulders' width (|x| > 0.19), which the shader lifts when the crowd stands up to cheer.
function fanGeometry() {
  const parts = [];
  const body = new THREE.CylinderGeometry(0.2, 0.17, 0.5, 8); body.translate(0, 0.62, 0); parts.push(body);
  const shoulders = new THREE.SphereGeometry(0.2, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2); shoulders.scale(1, 0.45, 0.8); shoulders.translate(0, 0.86, 0); parts.push(shoulders);
  const neck = new THREE.CylinderGeometry(0.05, 0.05, 0.1, 5); neck.translate(0, 0.95, 0); parts.push(neck);
  const head = new THREE.IcosahedronGeometry(0.105, 1); head.translate(0, 1.07, 0.01); parts.push(head);
  for (const s of [-1, 1]) { const a = new THREE.CylinderGeometry(0.045, 0.04, 0.48, 5); a.translate(s * 0.23, 0.64, 0.03); parts.push(a); }
  return mergeGeometries(parts.map(p => (p.index ? p.toNonIndexed() : p)));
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

// `phone`: fewer people and a smaller pitch texture.
export function makeStadium(scene, { half, wide, phone = false, kits }) {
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
  const bh = 0.9, bx = half + 2.2, by = wide + 1.8, boards = [];
  for (const [w, x, z, ry] of [[bx * 2, 0, -by, 0], [bx * 2, 0, by, Math.PI], [by * 2, -bx, 0, Math.PI / 2], [by * 2, bx, 0, -Math.PI / 2]]) {
    const geo = new THREE.BoxGeometry(w, bh, 0.12);
    // The text repeats along the board at its own size.
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * w / 26);
    const b = new THREE.Mesh(geo, boardMat); b.position.set(x, bh / 2, z); b.rotation.y = ry; group.add(b); boards.push(b);
  }

  // The stands: rising rows on every side, the seats in BEHI's purple with a teal band, a roof edge lit underneath.
  const rows = phone ? 7 : 10, rise = 0.42, deep = 0.85, gap = 2.2;
  const standParts = [], seatParts = [], fans = [];
  const sides = [
    // The near side, under the broadcast camera, is a low open terrace so the camera sees over it.
    { len: (bx + gap) * 2 + 8, at: by + gap, ry: 0 }, { len: (bx + gap) * 2 + 8, at: by + gap, ry: Math.PI, low: true },
    { len: (by + gap) * 2, at: bx + gap, ry: Math.PI / 2 }, { len: (by + gap) * 2, at: bx + gap, ry: -Math.PI / 2 },
  ];
  for (const s of sides) {
    for (let r = 0; r < (s.low ? 4 : rows); r++) {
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
      // People along the row, most seats taken, a few gaps.
      const per = Math.floor(s.len / 0.62);
      for (let i = 0; i < per; i++) {
        if (rnd() < (phone ? 0.45 : 0.22)) continue;
        const x = -s.len / 2 + 0.31 + i * 0.62 + (rnd() - 0.5) * 0.12, z = -(s.at + r * deep + 0.5), y = rise * (r + 1) - 0.05;
        const v = new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.ry);
        fans.push({ v, ry: s.ry, home: s.ry !== Math.PI / 2 || rnd() < 0.3, shade: 1 - (r / rows) * 0.55 });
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

  // The crowd: one instanced mesh, each fan a shirt colour from the side they support, swaying in the shader.
  const fanMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
  const cheer = { value: 0 }, time = { value: 0 };
  fanMat.onBeforeCompile = sh => {
    sh.uniforms.uCheer = cheer; sh.uniforms.uTime = time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uCheer; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      float ph = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
      float bob = sin(uTime * (2.0 + ph * 2.0) + ph * 6.28) * (0.03 + uCheer * 0.22);
      transformed.y += max(bob, -0.02);
      // Arms go up on a goal, the more the louder it is.
      if (abs(position.x) > 0.19 && position.y < 0.92) transformed.y += uCheer * (0.42 + 0.12 * sin(uTime * 8.0 + ph * 9.0)) * step(0.35, ph + uCheer * 0.4);`)
      .replace('#include <color_vertex>', `#include <color_vertex>
      // Faces: a range of skin tones; hair darker on top.
      float ph2 = fract(sin(float(gl_InstanceID) * 78.233) * 43758.5453);
      if (position.y > 0.99) vColor = mix(vec3(0.33, 0.2, 0.13), vec3(0.93, 0.76, 0.62), ph2) * (position.y > 1.12 ? 0.35 : 1.0);`);
  };
  fanMat.customProgramCacheKey = () => 'crowd';
  const crowd = new THREE.InstancedMesh(fanGeometry(), fanMat, fans.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  // Most wear the colours, the rest coats and hoodies; the back rows sit in the roof's shade.
  const coats = ['#2b3140', '#3d4456', '#1d2230', '#55505a', '#6b6f7a', '#4a3c2e', '#2e3b33', '#5b2a35'];
  const homeCols = [kits[0].shirt, kits[0].shirt, kits[0].trim, ...coats], awayCols = [kits[1].shirt, kits[1].trim, '#ff8a3d', ...coats];
  fans.forEach((f, i) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), f.ry + (rnd() - 0.5) * 0.3);
    const s = 0.9 + rnd() * 0.2;
    m4.compose(f.v, q, new THREE.Vector3(s, s, s)); crowd.setMatrixAt(i, m4);
    const pal = f.home ? homeCols : awayCols;
    col.set(pal[Math.floor(rnd() * pal.length)]).offsetHSL(0, -0.1, (rnd() - 0.5) * 0.1).multiplyScalar(f.shade * 0.85); crowd.setColorAt(i, col);
  });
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

  // The goals: white posts and bar, a frame behind, and the net on back, sides and roof.
  const postMat = new THREE.MeshStandardMaterial({ color: '#f5f6f8', roughness: 0.35, metalness: 0.1 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#9aa1ad', roughness: 0.5, metalness: 0.5 });
  const nt = tex(netTexture(), { repeat: [1, 1] });
  const netMat = new THREE.MeshStandardMaterial({ map: nt, alphaMap: nt, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.8, color: '#e9ecf2' });
  const nets = [];
  for (const s of [-1, 1]) {
    const gx = s * half, goal = new THREE.Group();
    const post = new THREE.CylinderGeometry(POST, POST, GOAL_H, 12);
    for (const y of [-GOAL_W / 2, GOAL_W / 2]) { const p = new THREE.Mesh(post, postMat); p.position.copy(toThree(gx, y, GOAL_H / 2)); p.castShadow = true; goal.add(p); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(POST, POST, GOAL_W + POST * 2, 12), postMat);
    bar.rotation.x = Math.PI / 2; bar.position.copy(toThree(gx, 0, GOAL_H)); bar.castShadow = true; goal.add(bar);
    const bx2 = gx + s * NET_D;
    for (const y of [-GOAL_W / 2, GOAL_W / 2]) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, NET_D, 6), frameMat); f.rotation.z = Math.PI / 2; f.position.copy(toThree(gx + s * NET_D / 2, y, 0.02)); goal.add(f);
      const up = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, GOAL_H * 0.9, 6), frameMat); up.position.copy(toThree(bx2, y, GOAL_H * 0.45)); goal.add(up);
    }
    // The back net is a soft sheet: it bulges where the ball hits and settles back.
    const backGeo = new THREE.PlaneGeometry(GOAL_W, GOAL_H, 20, 8), backUv = backGeo.attributes.uv;
    for (let i = 0; i < backUv.count; i++) backUv.setXY(i, backUv.getX(i) * GOAL_W / 0.12, backUv.getY(i) * GOAL_H / 0.12);
    const back = new THREE.Mesh(backGeo, netMat);
    back.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2; back.position.copy(toThree(gx + s * NET_D, 0, GOAL_H / 2)); goal.add(back);
    const rest = backGeo.attributes.position.array.slice();
    for (const y of [-GOAL_W / 2, GOAL_W / 2]) {
      const sg = new THREE.PlaneGeometry(NET_D, GOAL_H), su = sg.attributes.uv; for (let i = 0; i < su.count; i++) su.setXY(i, su.getX(i) * NET_D / 0.12, su.getY(i) * GOAL_H / 0.12);
      const side = new THREE.Mesh(sg, netMat); side.position.copy(toThree(gx + s * NET_D / 2, y, GOAL_H / 2)); goal.add(side);
    }
    const rg = new THREE.PlaneGeometry(NET_D, GOAL_W), ru = rg.attributes.uv; for (let i = 0; i < ru.count; i++) ru.setXY(i, ru.getX(i) * NET_D / 0.12, ru.getY(i) * GOAL_W / 0.12);
    const roof = new THREE.Mesh(rg, netMat); roof.rotation.x = -Math.PI / 2; roof.position.copy(toThree(gx + s * NET_D / 2, 0, GOAL_H)); goal.add(roof);
    group.add(goal);
    nets.push({ s, gx, back, rest, bulge: 0, at: [0, 1] });
  }

  // The ball.
  const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 20), new THREE.MeshStandardMaterial({ map: tex(ballTexture()), roughness: 0.42 }));
  ball.castShadow = true; group.add(ball);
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
  const flags = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.5, 8), poleMat); pole.position.set(sx * half, 0.75, -sy * wide); pole.castShadow = true; group.add(pole);
    const fg = new THREE.PlaneGeometry(0.42, 0.3, 6, 1); fg.translate(0.21, 0, 0);
    const flag = new THREE.Mesh(fg, sx > 0 ? flagMat : new THREE.MeshStandardMaterial({ color: '#7d4fe0', side: THREE.DoubleSide, roughness: 0.7 }));
    flag.position.set(sx * half, 1.35, -sy * wide); group.add(flag); flags.push({ flag, rest: fg.attributes.position.array.slice(), ph: flags.length });
  }
  const shell = new THREE.MeshStandardMaterial({ color: '#1b212b', roughness: 0.4, metalness: 0.3, transparent: true, opacity: 0.92 });
  const glass = new THREE.MeshStandardMaterial({ color: '#9fb6d8', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.18 });
  const benchMat = new THREE.MeshStandardMaterial({ color: '#2f2650', roughness: 0.6 });
  for (const sx of [-1, 1]) {
    const dug = new THREE.Group();
    const back = new THREE.Mesh(new THREE.BoxGeometry(6, 1.9, 0.12), shell); back.position.set(0, 0.95, -0.9); dug.add(back);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.08, 1.9), glass); roof.position.set(0, 1.92, 0); dug.add(roof);
    for (const e of [-3, 3]) { const side = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.9, 1.9), glass); side.position.set(e, 0.95, 0); dug.add(side); }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.45, 0.5), benchMat); bench.position.set(0, 0.22, -0.55); dug.add(bench);
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.5, 0.08), benchMat); seatBack.position.set(0, 0.7, -0.8); dug.add(seatBack);
    dug.position.set(sx * 6.5, 0, wide + 2.6); dug.rotation.y = Math.PI; group.add(dug);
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

  // In the crowd: flags waving on poles, and camera flashes going off.
  const flagGeo = new THREE.PlaneGeometry(1.2, 0.8, 6, 1); flagGeo.translate(0.6, 0, 0);
  const crowdFlags = [];
  for (let i = 0; i < (phone ? 10 : 22); i++) {
    const f = fans[Math.floor(rnd() * fans.length)];
    const col = (f.home ? [kits[0].shirt, kits[0].trim] : [kits[1].shirt, kits[1].trim])[i % 2];
    const m = new THREE.Mesh(flagGeo.clone(), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.8 }));
    m.position.copy(f.v).add(new THREE.Vector3(0, 2.1, 0)); m.rotation.y = f.ry + Math.PI / 2; group.add(m);
    crowdFlags.push({ m, rest: m.geometry.attributes.position.array.slice(), ph: rnd() * 6 });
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
    score(text) { paintScreen(text); },
    update(t, dt, b) {
      time.value = t;
      // Flags flap: a travelling wave along each cloth, stronger at its free end.
      for (const f of [...flags, ...crowdFlags]) {
        const p = (f.flag || f.m).geometry.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = f.rest[i * 3]; p.setZ(i, Math.sin(t * 6 + x * 7 + f.ph) * 0.06 * x * (f.m ? 1.6 : 1)); }
        p.needsUpdate = true;
      }
      for (const f of flashes) {
        f.t -= dt;
        if (f.t <= 0) { const fan = fans[Math.floor(Math.random() * fans.length)]; f.sp.position.copy(fan.v).add(new THREE.Vector3(0, 1.1, 0)); f.t = 0.5 + Math.random() * (3 - cheer.value * 2.5); f.on = 0.08; }
        f.on = (f.on || 0) - dt; f.sp.visible = f.on > 0;
      }
      bt.offset.x = (t * 0.02) % 1;
      // The ball: spin from the sim's orientation, its blob shrinking and fading as it rises.
      ball.position.copy(toThree(b.x, b.y, b.z));
      ball.quaternion.set(b.q[0], b.q[2], -b.q[1], b.q[3]);
      ballBlob.position.set(b.x, 0.013, -b.y);
      const h = Math.max(0, b.z - R), k = 1 / (1 + h * 0.8);
      ballBlob.scale.setScalar(0.55 + h * 0.25); ballBlob.material.opacity = k;
      for (const n of nets) {
        // The back net pushed out round the point the ball hit, springing back.
        const inside = Math.sign(b.x) === n.s && Math.abs(b.x) > Math.abs(n.gx) && b.inNet;
        if (inside) { const push = Math.max(0, Math.abs(b.x) + R + 0.05 - Math.abs(n.gx) - NET_D); if (push > 0) { n.bulge = Math.max(n.bulge, Math.min(1, push * 3)); n.at = [b.y, b.z]; } }
        n.bulge *= Math.exp(-dt * 2.2);
        const p = n.back.geometry.attributes.position, wob = Math.sin(t * 18) * 0.1 + 0.9;
        for (let i = 0; i < p.count; i++) {
          const lx = n.rest[i * 3], ly = n.rest[i * 3 + 1];
          // Plane x runs across the goal (the sim's y, flipped on one end), y up from its middle.
          const gy = n.s > 0 ? -lx : lx, d2 = (gy - n.at[0]) ** 2 + (ly + GOAL_H / 2 - n.at[1]) ** 2;
          p.setZ(i, -n.bulge * wob * 0.45 * Math.exp(-d2 / 0.8));
        }
        p.needsUpdate = true;
      }
    },
  };
}
