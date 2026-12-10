import * as THREE from 'three';
import { livePicture } from './canvastex.js';
import { b2t } from './engine.js';
import { FILMS, loopOf, stillOf, wantLive } from './pure/screening.js';

// The screening wall's screen while nobody watches: the films' short silent loops one after another, each with its
// name in the corner, while you are near it and in front of it. Further away, or round the side, it holds a still of
// the one it is on. Nothing is fetched until you first come near; the full player (E) pauses it.
const W = 800, H = 450;

export function makeWallLoops({ meta, camera }) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const texture = livePicture(c);
  texture.anisotropy = 4;
  // glTF UVs run top-down, so the picture is not flipped (as every screen's canvas).
  texture.flipY = false;
  const s = meta.screens?.video0, centre = s ? b2t(...s.center) : null;
  const facing = new THREE.Vector3(-1, 0, 0), toCam = new THREE.Vector3();
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.disablePictureInPicture = true;
  v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
  let at = 0, playing = false, held = false, shown = -1;
  const stills = FILMS.map(() => null);
  const still = i => {
    if (!stills[i]) { const im = new Image(); im.onload = () => { if (!playing && i === at) draw(); }; im.src = stillOf(FILMS[i].id); stills[i] = im; }
    return stills[i];
  };
  const cover = (src, sw, sh) => { const k = Math.max(W / sw, H / sh), cw = W / k, ch = H / k; g.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H); };
  function draw() {
    g.fillStyle = '#05070b'; g.fillRect(0, 0, W, H);
    const im = still(at);
    if (playing && v.readyState >= 2) cover(v, v.videoWidth, v.videoHeight);
    else if (im.complete && im.naturalWidth) cover(im, im.naturalWidth, im.naturalHeight);
    const fade = g.createLinearGradient(0, 260, 0, H);
    fade.addColorStop(0, 'rgba(5,7,11,0)'); fade.addColorStop(1, 'rgba(5,7,11,.92)');
    g.fillStyle = fade; g.fillRect(0, 260, W, H - 260);
    const f = FILMS[at];
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = '#3ee6c4'; g.font = "700 15px 'JetBrains Mono', monospace";
    g.fillText(`${f.kind}  ·  ${f.len}`.toUpperCase(), 40, 374);
    g.fillStyle = '#ffffff'; g.font = "900 44px Archivo, 'Arial Black', sans-serif";
    g.fillText(f.title.toUpperCase(), 38, 418);
    let mx = W - 40 - 26 - 18 * (FILMS.length - 1);
    FILMS.forEach((_, i) => { const w = i === at ? 26 : 10; g.fillStyle = i === at ? '#3ee6c4' : 'rgba(255,255,255,.35)'; g.beginPath(); g.roundRect(mx, 406, w, 6, 3); g.fill(); mx += w + 8; });
    texture.needsUpdate = true;
  }
  v.addEventListener('ended', () => {
    at = (at + 1) % FILMS.length;
    v.src = loopOf(FILMS[at].id);
    if (playing) v.play()?.catch(() => {});
    else draw();
  });
  function start() {
    playing = true;
    if (!v.src) v.src = loopOf(FILMS[at].id);
    v.play()?.catch(() => {});
  }
  function stop() { playing = false; v.pause(); draw(); }
  draw();
  // The names use the house's fonts; draw them again once those have come.
  document.fonts?.ready.then(() => { if (!playing) draw(); });

  return {
    texture,
    get live() { return playing && !v.paused; },
    get at() { return at; },
    get time() { return v.currentTime; },
    tick() {
      if (!centre || held) return;
      const d = camera.position.distanceTo(centre);
      const want = wantLive(playing, d, toCam.subVectors(camera.position, centre).normalize().dot(facing));
      if (want && !playing) start(); else if (!want && playing) stop();
      // A new picture only when the loop has moved on, not every frame.
      if (playing && v.readyState >= 2 && v.currentTime !== shown) { shown = v.currentTime; draw(); }
    },
    // The full player takes over: the wall stops so two never play at once.
    pause() { held = true; if (playing) stop(); },
    resume() { held = false; },
  };
}
