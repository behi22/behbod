// Does a piece blink while you walk past it? Draws the house's own picture in slow turns and steps of part of a dot, and
// beside every frame the same view drawn many times over within each dot, which is how it should look. What changes from
// one frame to the next and does not change in that better picture is shimmer. Both are first softened over a dot and its
// neighbours, as light: a crisp line that moves by part of a dot only hands its strength from one dot to the next, a line or a glint
// that comes and goes takes it away. The piece's face is judged; its outline is told beside it, since every edge in the
// house steps from dot to dot alike where the quality has no smoothing.
//   node test/shimmer.js http://127.0.0.1:8860 sun frame
//   node test/shimmer.js http://127.0.0.1:8860 --object persia_sun --at 0.05,7.06,4.8 --eyes "2,7,4.6 8,9,1.65" [--name rug]
//   more: --tiers ultra,high,medium  --when day,night,off (at night with the lamps off)  --phone  --samples 16  --query "&feast=haftsin"  --pictures <dir>
//   The address must serve the house beside this file; for another copy of it, --web <its web folder>.
// Places are the house's metres: x east, y north, z up. PLAYWRIGHT_CORE names the browser driver, as for the suites.
const fs = require('fs'), path = require('path');
const { launch } = require('./quiet');

// A piece's name in the scene, and pairs of (where the eye is, what it looks at) from close by to across the house.
const TARGETS = {
  stars: { object: 'rails_stars_far', views: { '2 m': [[5.9, 2.4, 4.65], [5.5, 4.47, 3.95]], '4 m': [[5.9, 0.6, 4.65], [5.5, 4.47, 3.95]], '5 m': [[6.6, 8.4, 1.65], [5.5, 4.47, 3.95]], '8 m': [[7.5, 12.3, 1.65], [5.5, 4.47, 3.95]], stairs: [[6.2, 9.2, 1.65], [1.32, 6.4, 2.5]], along: [[1.9, 3.7, 4.65], [6.5, 4.47, 3.95]], across: [[15.5, 13.0, 1.65], [5.5, 4.47, 3.95]] } },
  sun: { object: 'persia_sun', views: { '2 m': [[2.0, 6.9, 4.65], [0, 7.85, 4.35]], '4 m': [[3.6, 8.3, 3.4], [0, 7.06, 4.8]], '8 m': [[7.4, 9.0, 1.65], [0, 7.06, 4.8]], across: [[12.6, 11.6, 1.65], [0, 7.06, 4.8]] } },
  frame: { object: 'persia_frame', views: { '2 m': [[5.5, 2.0, 4.65], [4.75, 0, 4.9]], '4 m': [[8.2, 2.4, 4.65], [5.1, 0, 4.55]], '10 m': [[6.4, 9.8, 1.65], [5.1, 0, 4.55]], across: [[8.5, 13.5, 1.65], [5.1, 0, 4.55]] } },
};
// How far a dot may stray on average from one frame to the next (of 255), and how many dots in a hundred may jump by JUMP or
// more: what the house's seats, woodwork, walls and album covers do at most, which nobody has called restless. Measured on
// 2026-12-23, high quality by day, from 2 to 13 m: they stray 0.5 to 2.0 and 0.1 to 2.5 in a hundred jump; the tile sun
// and the frame before they were mended 3.1 to 6.7, and 6 to 27.
const LIMIT = { stray: 2.0, blinking: 2.5 }, JUMP = 6;
const WINDOW = 360, SCREEN = 900, FRAMES = 6;
const DAYS = { day: '&date=2027-05-20&time=13:00', evening: '&date=2027-05-20&time=21:30', night: '&date=2027-05-20&time=23:30', off: '&date=2027-05-20&time=23:30' };

// In the page: takes the clock and the frames into its own hands, so a frame can be drawn again exactly as it was.
async function takeOver({ screen }) {
  const THREE = await import('three'), L = __loft, R = L.renderer, cam = L.camera;
  let now = performance.now(), jitter = [0, 0];
  const queue = [], eye = new THREE.Vector3(), to = new THREE.Vector3(), pose = new THREE.Object3D(), size = new THREE.Vector2();
  performance.now = () => now;
  window.requestAnimationFrame = f => queue.push(f);
  await new Promise(q => setTimeout(q, 250));
  // The same moment in every run: the slow band of light on polished things (persia/walllook.js) lies over the sun and the frame.
  now = 102000;
  const wide = () => screen / 2 / Math.tan(cam.fov * Math.PI / 360);
  // The house's camera stands where it is told, and its picture is a window cut out of a whole screen's.
  cam.updateMatrixWorld = function () {
    this.matrixWorld.copy(pose.matrixWorld);
    this.matrixWorldInverse.copy(this.matrixWorld).invert();
    const f = wide(), w = R.domElement.clientWidth || innerWidth, h = R.domElement.clientHeight || innerHeight, d = R.getDrawingBufferSize(size);
    const p = this.projectionMatrix.elements;
    p[0] = 2 * f / w; p[5] = 2 * f / h; p[8] = 2 * jitter[0] / d.x; p[9] = 2 * jitter[1] / d.y;
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  };
  // The film grain is meant to change with every frame; here it holds still.
  const draw = R.render; let last = null;
  R.render = function (s, c) {
    if (s !== L.scene && s.children.length === 1 && s.children[0].isMesh) { const u = s.children[0].material.uniforms; if (u?.time) u.time.value = 3; last = s.children[0].material; }
    return draw.call(R, s, c);
  };
  const tick = ms => { now += ms; for (const f of queue.splice(0)) f(now); };
  const look = (from, at, turn = [0, 0]) => {
    eye.set(from[0], from[2], -from[1]); to.set(at[0], at[2], -at[1]);
    pose.position.copy(eye); pose.up.set(0, 1, 0);
    const m = new THREE.Matrix4().lookAt(eye, to, pose.up);
    pose.quaternion.setFromRotationMatrix(m);
    pose.rotateX(turn[1]); pose.rotateY(turn[0]);
    pose.updateMatrixWorld(true);
  };
  const gl = R.getContext();
  const read = () => {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, a = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a);
    R.resetState();
    return { a, w, h };
  };
  // Which dots are the piece's own: the house in black with the piece in white over it.
  const flat = c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, fog: false, toneMapped: false }), black = flat(0), white = flat(0xffffff);
  const covers = object => {
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, t = new THREE.WebGLRenderTarget(w, h), a = new Uint8Array(w * h * 4), S = L.scene, put = [];
    const set = (o, k, v) => { put.push([o, k, o[k]]); o[k] = v; };
    set(S, 'background', null); set(S, 'overrideMaterial', black); set(R, 'autoClear', false);
    // Glass, shade on a wall and other see-through things hide nothing, unless it is the piece itself.
    const own = new Set(); object.traverse(o => own.add(o));
    S.traverse(o => { if (o.isMesh && !own.has(o) && [].concat(o.material).some(m => m.transparent)) set(o, 'visible', false); if (o.isReflector || o.isSprite || o.isPoints || o.isLine) set(o, 'visible', false); });
    try {
      R.setRenderTarget(t); R.setClearColor(0, 1); R.clear();
      draw.call(R, S, cam);
      const mine = new Set(); object.traverse(o => mine.add(o)); object.traverseAncestors(o => mine.add(o));
      S.traverse(o => { if (!mine.has(o) && (mine.has(o.parent)) && o.visible) set(o, 'visible', false); });
      S.overrideMaterial = white; white.polygonOffset = true; white.polygonOffsetFactor = -1; white.polygonOffsetUnits = -2;
      draw.call(R, S, cam);
      R.readRenderTargetPixels(t, 0, 0, w, h, a);
    } finally { R.setRenderTarget(null); for (const [o, k, v] of put.reverse()) o[k] = v; t.dispose(); }
    // 2 on its face, 1 within two dots of its outline (or of what stands before it), on either side.
    const on = new Uint8Array(w * h);
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
      const i = y * w + x; let n = 0;
      for (let v = -2; v < 3; v++) for (let u = -2; u < 3; u++) if (a[(i + v * w + u) * 4] > 127) n++;
      on[i] = n === 25 ? 2 : n ? 1 : 0;
    }
    return on;
  };
  const tiers = await import('/src/pure/tier.js');
  // Another quality: its effects are built beside the running ones, and it counts once they draw.
  const quality = async name => {
    const other = tiers.effectsOf(name) !== tiers.effectsOf(L.tier), was = last;
    L.setQuality(name);
    for (let i = 0; i < 160; i++) { tick(16); await new Promise(q => setTimeout(q, 50)); if (i > 8 && (!other || last !== was)) break; }
    for (let i = 0; i < 6; i++) { tick(16); await new Promise(q => setTimeout(q, 30)); }
  };
  window.__shimmer = { tick, look, read, covers, quality, jitter: (x, y) => { jitter = [x, y]; }, dot: () => R.getPixelRatio() * wide() };
}

// In the page: one view, `frames` frames of it, in part-dot turns and then part-dot steps.
function measure({ object, eye, at, frames, samples, jump, wantPictures }) {
  const T = window.__shimmer, L = __loft, O = L.scene.getObjectByName(object);
  if (!O) return { gone: true };
  const side = Math.ceil(Math.sqrt(samples)), dot = T.dot(), far = Math.hypot(...eye.map((v, i) => v - at[i]));
  const across = [at[1] - eye[1], eye[0] - at[0]], l = Math.hypot(...across), step = 0.37 * far / dot;
  const png = (px, w, h) => {
    const c = document.createElement('canvas'), d = new ImageData(w, h); c.width = w; c.height = h;
    for (let r = 0; r < h; r++) d.data.set(px.subarray((h - 1 - r) * w * 4, (h - r) * w * 4), r * w * 4);
    for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255;
    c.getContext('2d').putImageData(d, 0, 0);
    return c.toDataURL('image/png').split(',')[1];
  };
  const linear = Float32Array.from({ length: 256 }, (_, i) => { const x = i / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  const shown = x => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055) * 255;
  let was = null, turn = 0, slide = 0, dots = 0, all = 0, pairs = 0, strayed = 0, blinked = 0, still = 0, rim = 0, rimBlinked = 0, pictures = {}, where = null;
  const jumps = new Uint32Array(2561), mean = [0, 0, 0], n2 = side * side;
  for (let f = 0; f < frames; f++) {
    if (f && f <= frames / 2) turn += 0.37 / dot; else if (f) slide += step;
    const from = [eye[0] + across[0] / l * slide, eye[1] + across[1] / l * slide, eye[2] + slide * 0.3], to = [at[0] + across[0] / l * slide, at[1] + across[1] / l * slide, at[2] + slide * 0.3];
    T.look(from, to, [turn, turn * 0.6]);
    T.jitter(0, 0); T.tick(f ? 16.7 : 100);
    const { a, w, h } = T.read(), on = T.covers(O), keep = wantPictures && f === 0, mine = [];
    for (let i = 0; i < on.length; i++) if (on[i] || keep) mine.push(i);
    const own = Int32Array.from(mine), sum = new Float32Array(own.length * 3), is = new Float32Array(on.length), due = new Float32Array(on.length), good = keep ? new Uint8Array(a.length) : null;
    for (let s = 0; s < n2; s++) {
      T.jitter((s % side + 0.5) / side - 0.5, (Math.floor(s / side) + 0.5) / side - 0.5);
      T.tick(0);
      const b = T.read().a;
      for (let k = 0, j = 0; k < own.length; k++, j += 3) { const i = own[k] * 4; sum[j] += linear[b[i]]; sum[j + 1] += linear[b[i + 1]]; sum[j + 2] += linear[b[i + 2]]; }
    }
    for (let k = 0, j = 0; k < own.length; k++, j += 3) {
      const i = own[k], r = sum[j] / n2, g = sum[j + 1] / n2, b = sum[j + 2] / n2;
      if (good) { good[i * 4] = shown(r); good[i * 4 + 1] = shown(g); good[i * 4 + 2] = shown(b); }
      if (!on[i]) continue;
      due[i] = r * 0.2126 + g * 0.7152 + b * 0.0722;
      is[i] = linear[a[i * 4]] * 0.2126 + linear[a[i * 4 + 1]] * 0.7152 + linear[a[i * 4 + 2]] * 0.0722;
      if (on[i] === 2) { mean[0] += r; mean[1] += g; mean[2] += b; }
    }
    const round = (x, i) => (4 * x[i] + 2 * (x[i - 1] + x[i + 1] + x[i - w] + x[i + w]) + x[i - w - 1] + x[i - w + 1] + x[i + w - 1] + x[i + w + 1]) / 16;
    const soft = new Float32Array(on.length);
    let count = 0;
    for (const i of own) {
      if (!on[i]) continue;
      const d = soft[i] = shown(round(is, i)) - shown(round(due, i)), x = was?.on[i] ? Math.abs(d - was.soft[i]) : -1;
      if (x >= jump && where) { where[i * 4] = 255; where[i * 4 + 1] = where[i * 4 + 2] = 0; }
      if (on[i] === 1) { if (x >= 0) { rim++; if (x >= jump) rimBlinked++; } continue; }
      count++; still += d * d;
      if (x >= 0) { pairs++; strayed += x * x; if (x >= jump) blinked++; jumps[Math.min(2560, Math.floor(x * 10))]++; }
    }
    dots = Math.max(dots, count); all += count;
    if (good) { pictures = { shown: png(a, w, h), good: png(good, w, h) }; where = a.map(x => x * 0.35); }
    if (where && f === frames - 1) pictures.blinks = png(where, w, h);
    was = { on, soft };
  }
  let worst = 0;
  for (let left = pairs * 0.99; worst < 2560 && (left -= jumps[worst]) > 0;) worst++;
  const of = (x, n) => (n ? x / n : 0);
  return { dots, stray: Math.sqrt(of(strayed, pairs)), worst: worst / 10, blinking: of(blinked, pairs) * 100, outline: of(rimBlinked, rim) * 100, still: Math.sqrt(of(still, all)), colour: mean.map(x => Math.round(shown(of(x, all)))), pictures };
}

// Several copies of the house run on one machine: every script under `web` must be what the address hands out.
async function sameHouse(base, web) {
  const files = ['main.js', ...fs.readdirSync(path.join(web, 'src'), { recursive: true }).filter(f => f.endsWith('.js')).map(f => `src/${f.replace(/\\/g, '/')}`)];
  for (const f of files) {
    const got = await fetch(`${base}/${f}`);
    if (!got.ok || Buffer.compare(Buffer.from(await got.arrayBuffer()), fs.readFileSync(path.join(web, f)))) throw new Error(`${base} is another house than ${web}: ${f} differs`);
  }
  return files.length;
}

// A page of the house with its clock in our hands, at a time of day.
async function openHouse(browser, base, { when = 'day', phone = false, query = '', window: side = WINDOW } = {}) {
  const p = await browser.newPage(phone ? { viewport: { width: side, height: side }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: side, height: side }, deviceScaleFactor: 2 });
  await p.goto(`${base}/?auto&matchday=off&weather=clear&q=${phone ? 'medium' : 'ultra'}${DAYS[when]}${query}`);
  await p.waitForFunction(() => window.__loft?.renderer.info.render.calls > 0, null, { timeout: 120000 });
  await p.waitForTimeout(2500);
  // The visitor waits at the front door, out of the picture.
  await p.evaluate(off => { const L = __loft; L.pos.set(22, 0.05, -2); if (off) __lights.set(false); }, when === 'off');
  await p.waitForTimeout(when === 'off' ? 1500 : 400);
  await p.evaluate(takeOver, { screen: SCREEN });
  return p;
}

function options(list) {
  const o = { targets: [], tiers: ['ultra', 'high', 'medium'], when: ['day', 'night'], samples: 16, query: '', web: path.join(__dirname, '../web') }, three = s => s.split(',').map(Number);
  let own = null;
  for (let i = 0; i < list.length; i++) {
    const a = list[i], next = () => list[++i];
    if (a === '--tiers') o.tiers = next().split(',');
    else if (a === '--when') o.when = next().split(',');
    else if (a === '--samples') o.samples = +next();
    else if (a === '--query') o.query = next();
    else if (a === '--web') o.web = next();
    else if (a === '--phone') o.phone = true;
    else if (a === '--pictures') o.pictures = next();
    else if (a === '--name') (own ||= {}).name = next();
    else if (a === '--object') (own ||= {}).object = next();
    else if (a === '--at') (own ||= {}).at = three(next());
    else if (a === '--eyes') (own ||= {}).eyes = next().trim().split(/\s+/).map(three);
    else if (/^https?:/.test(a)) o.base = a;
    else if (TARGETS[a]) o.targets.push([a, TARGETS[a]]);
    else throw new Error(`no such piece or option: ${a}`);
  }
  if (own) o.targets.push([own.name || own.object, { object: own.object, views: Object.fromEntries(own.eyes.map(e => [`${Math.hypot(...e.map((v, k) => v - own.at[k])).toFixed(1)} m`, [e, own.at]])) }]);
  if (!o.base || !o.targets.length) throw new Error('give the page address and at least one piece');
  return o;
}

async function main() {
  const o = options(process.argv.slice(2)), pw = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
  const b = await launch(pw.chromium, { channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  let bad = 0;
  console.log(`${o.base} is ${path.resolve(o.web)}, ${await sameHouse(o.base, o.web)} files alike`);
  if (o.pictures) fs.mkdirSync(o.pictures, { recursive: true });
  try {
    console.log('piece   from     light  quality  dots    stray  worst  blinking  outline  still  colour');
    for (const when of o.when) {
      const p = await openHouse(b, o.base, { when, phone: o.phone, query: o.query });
      for (const tier of o.phone ? o.tiers.filter(t => t !== 'ultra') : o.tiers) {
        await p.evaluate(t => __shimmer.quality(t), tier);
        for (const [name, t] of o.targets) for (const [from, [eye, at]] of Object.entries(t.views)) {
          const r = await p.evaluate(measure, { object: t.object, eye, at, frames: FRAMES, samples: o.samples, jump: JUMP, wantPictures: !!o.pictures });
          if (r.gone) { console.log(`${name} is not in the house FAIL`); bad++; continue; }
          const seen = r.dots > 150, ok = seen && r.stray <= LIMIT.stray && r.blinking <= LIMIT.blinking;
          if (!ok) bad++;
          console.log([name.padEnd(7), from.padEnd(8), when.padEnd(6), tier.padEnd(8), String(r.dots).padEnd(7), r.stray.toFixed(2).padEnd(6), r.worst.toFixed(1).padEnd(6), `${r.blinking.toFixed(2)}%`.padEnd(9), `${r.outline.toFixed(1)}%`.padEnd(8), r.still.toFixed(2).padEnd(6), r.colour.join(','), seen ? (ok ? 'PASS' : 'FAIL') : 'hidden from there FAIL'].join(' '));
          // As the house shows it, as it should be, and the dots that blinked in red.
          for (const [kind, data] of Object.entries(r.pictures)) fs.writeFileSync(path.join(o.pictures, `${name}-${from.replace(/\W/g, '')}-${when}-${tier}-${kind}.png`), Buffer.from(data, 'base64'));
        }
      }
      await p.close();
    }
  } finally { await b.close(); }
  console.log(bad ? `${bad} FAILED` : 'ALL PASS');
  process.exitCode = bad ? 1 : 0;
}

module.exports = { sameHouse, openHouse, measure, TARGETS, JUMP };
if (require.main === module) main().catch(e => { console.error(e); process.exit(2); });
