import * as THREE from 'three';
import { b2t } from './engine.js';
import { penaltyResult, keeperGuess, landing, verdict, ending } from './pure/penalties.js';
import { makeConfetti } from './confetti.js';
import { makeBallModel } from './ballmodel.js';
import { penLine, CSS, apart, SEATS } from './penhud.js';

// Penalties at the mini goal in the keeper's corner, with BH-22 in goal. Aim with the pointer or the arrows, shoot with a
// click, a tap or Space. BH-22 guesses a side and hops for it; the net or the droid gets the ball. First to three: three
// goals win, three saved or missed lose, and it ends there, BH-22 saying how it went.
const FLIGHT = 0.42;
// Each kick for screen readers; the line shows it.
const SAID = { goal: 'Goal!', saved: 'Saved by BH-22.', wide: 'Wide of the post.', over: 'Over the bar.' };

export function makePenalties(scene, meta, { camera, creatures, sfx, toast, say, onGoal, onExit }) {
  const P = meta.points;
  if (!P.pen_spot || !P.pen_line || !meta.penalty) return null;
  const { width: GW, height: GH } = meta.penalty;
  const lineT = b2t(...P.pen_line), spotT = b2t(...P.pen_spot);
  // The ball: a proper football, a size smaller than a match ball, resting on the spot until someone takes a kick.
  const R = 0.075, model = makeBallModel(R), ball = model.root;
  ball.name = 'penalty_ball';
  const floorY = spotT.y;
  const rest = () => { ball.position.copy(spotT).add(new THREE.Vector3(0, R, 0)); model.cast(floorY); };
  rest();
  scene.add(ball, model.shadow);
  // The aim: a ring on the goal mouth.
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.05, 28), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.95, depthTest: false }));
  ring.renderOrder = 5; ring.visible = false;
  ring.lookAt(spotT.clone().sub(lineT));
  scene.add(ring);
  // The goal mouth as a plane, for aiming with the pointer.
  const mouth = new THREE.Plane(new THREE.Vector3().subVectors(spotT, lineT).setY(0).normalize(), 0);
  mouth.constant = -mouth.normal.dot(lineT);
  const across = new THREE.Vector3(0, 0, -1);
  // Drawn at zero size until the first frame, so its shader is built with the house's, not at the first goal.
  const confetti = makeConfetti(scene, { name: 'goal_confetti', colours: ['#3ee6c4', '#b49cff', '#f3f4f8', '#7d4fe0'] });
  const settle = () => lineT.y + 0.004;
  const touch = matchMedia('(pointer: coarse)').matches;

  let active = false, state = 'idle', kicks = [], aim = { y: 0, z: GH * 0.45 }, flight = null, wait = 0, hud = null, hops = 0, hopT = 0, voice = null;
  const keeperAt = lineT.clone().add(mouth.normal.clone().multiplyScalar(0.16));
  const toPoint = (y, z) => lineT.clone().addScaledVector(across, y).setY(lineT.y + z);
  function place() { ring.position.copy(toPoint(aim.y, aim.z)).addScaledVector(mouth.normal, 0.01); }
  // The ball's box on the screen as the penalties' camera will see it, whether or not the house's has got there yet: the
  // circle where the eye's lines just graze the ball, taken at 24 points.
  const eye = new THREE.PerspectiveCamera(), eyeAt = new THREE.Vector3(), edge = new THREE.Vector3(), mid = new THREE.Vector3();
  const toEye = new THREE.Vector3(), across2 = new THREE.Vector3(), up2 = new THREE.Vector3();
  function ballBox() {
    Object.assign(eye, { fov: camera.fov, aspect: innerWidth / innerHeight, near: camera.near, far: camera.far });
    eye.updateProjectionMatrix();
    api.view(eye.position, eyeAt); eye.lookAt(eyeAt); eye.updateMatrixWorld();
    const d = eye.position.distanceTo(ball.position), r = R * Math.sqrt(1 - (R / d) ** 2);
    toEye.subVectors(eye.position, ball.position).normalize();
    across2.crossVectors(toEye, eye.up).normalize(); up2.crossVectors(across2, toEye);
    mid.copy(ball.position).addScaledVector(toEye, R * R / d);
    const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2;
      edge.copy(mid).addScaledVector(across2, Math.cos(a) * r).addScaledVector(up2, Math.sin(a) * r).project(eye);
      const x = (edge.x + 1) / 2 * innerWidth, y = (1 - edge.y) / 2 * innerHeight;
      Object.assign(box, { left: Math.min(box.left, x), right: Math.max(box.right, x), top: Math.min(box.top, y), bottom: Math.max(box.bottom, y) });
    }
    return box;
  }
  // The line goes low in the middle unless the ball would be under it there; then the next seat along that clears it and
  // has room for the whole line.
  function seat() {
    const box = ballBox(), line = hud.firstElementChild;
    for (const s of SEATS) {
      for (const c of SEATS) if (c) hud.classList.toggle(c, c === s);
      if (line.scrollWidth <= line.clientWidth && apart(line.getBoundingClientRect(), box, 4)) return;
    }
  }
  const onResize = () => { if (hud) seat(); };
  // The line: the kicks so far, what just happened, what to press.
  function showHud() {
    if (!hud) {
      if (!document.getElementById('pen-css')) { const s = document.createElement('style'); s.id = 'pen-css'; s.textContent = CSS; document.head.append(s); }
      hud = document.createElement('div');
      hud.className = `pen-hud${touch ? ' tap' : ''}`;
      hud.addEventListener('click', e => { if (e.target.closest('.leave')) api.exit(); });
      document.body.append(hud);
      addEventListener('resize', onResize);
    }
    hud.innerHTML = penLine({ kicks, phase: state, touch });
    seat();
  }

  function nextKick() {
    const v = verdict(kicks);
    if (v.over) return finish(v);
    state = 'aim'; rest(); ring.visible = true; place();
    creatures.keeperReset();
    showHud();
  }
  // Settled: the result on the line, its sound, and BH-22 saying it, dizzy when beaten and hopping about when it wins.
  function finish(v) {
    const won = v.over === 'win', end = ending(won);
    state = 'done'; ring.visible = false;
    creatures.keeperReset();
    showHud();
    if (won) { sfx?.penWin?.(lineT); burst(); } else { sfx?.penLose?.(lineT); hops = 2; hopT = 0.2; }
    creatures.keeperSay(end.says, end.mood);
    voice = { won, t: 0.6 };
    say?.(`${won ? 'You win' : 'You lose'} ${v.goals} : ${v.missed}.`);
  }
  // A click, tap or Space: kicks while aiming, and starts again once it is settled (phones have no E key).
  function shoot() {
    if (state === 'done') { api.again(); return; }
    if (state !== 'aim') return;
    state = 'flight'; ring.visible = false;
    const guess = keeperGuess(aim, GW, GH, Math.random), at = landing(aim, [(Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.05]);
    creatures.keeperDive(guess.dy, guess.hop);
    flight = { t: 0, from: ball.position.clone(), to: toPoint(at.y, at.z), result: penaltyResult(at, guess, GW, GH) };
    sfx?.kick?.(ball.position);
  }
  function burst() {
    confetti.burst((p, v) => {
      p.copy(lineT).addScaledVector(across, (Math.random() - 0.5) * GW * 0.8).setY(lineT.y + GH * (0.25 + Math.random() * 0.55));
      v.copy(mouth.normal).multiplyScalar(0.5 + Math.random() * 0.9).addScaledVector(across, (Math.random() - 0.5) * 1.4).setY(1.1 + Math.random() * 1.3);
    }, settle);
  }
  function start() {
    kicks = []; state = 'calling';
    showHud();
    const ok = creatures.keeper(keeperAt, spotT, () => { if (active && state === 'calling') nextKick(); });
    if (!ok) { toast('BH-22 is busy with the tea. Try again in a moment.'); api.exit(); }
  }

  const api = {
    enter() { active = true; aim = { y: 0, z: GH * 0.45 }; start(); },
    exit() {
      if (!active) return;
      active = false; state = 'idle'; ring.visible = false; flight = null; rest(); hops = 0; voice = null;
      confetti.stop();
      hud?.remove(); hud = null; removeEventListener('resize', onResize);
      creatures.keeperRelease();
      onExit?.();
    },
    again() { if (active && state === 'done') { kicks = []; hops = 0; voice = null; creatures.keeperHush(); nextKick(); } },
    shoot,
    // Aiming: by the pointer over the goal mouth, or nudged by the arrows (dy across, dz up, in metres a second).
    aimAt(ray) {
      if (state !== 'aim') return;
      const hit = ray.intersectPlane(mouth, new THREE.Vector3());
      if (!hit) return;
      aim.y = THREE.MathUtils.clamp(hit.clone().sub(lineT).dot(across), -GW / 2 - 0.02, GW / 2 + 0.02);
      aim.z = THREE.MathUtils.clamp(hit.y - lineT.y, 0.04, GH + 0.02);
      place();
    },
    nudge(dy, dz) {
      if (state !== 'aim') return;
      aim.y = THREE.MathUtils.clamp(aim.y + dy, -GW / 2 - 0.02, GW / 2 + 0.02);
      aim.z = THREE.MathUtils.clamp(aim.z + dz, 0.04, GH + 0.02);
      place();
    },
    // The camera: behind the spot, a little above, looking at the goal.
    view(out, look) {
      out.copy(spotT).addScaledVector(mouth.normal, 1.5).setY(spotT.y + 0.95);
      look.copy(lineT).setY(lineT.y + GH * 0.4);
    },
    tick(dt) {
      confetti.tick(dt);
      // BH-22 hopping about in its goal, having won.
      if (active && state === 'done' && hops > 0 && (hopT -= dt) <= 0) { creatures.keeperDive(0, 0.16); hops--; hopT = 0.6; }
      // BH-22 says it a moment after the end, unless I have left or started again by then.
      if (active && state === 'done' && voice && (voice.t -= dt) <= 0) { sfx?.bh22Result?.(voice.won, creatures.bh22.pos); voice = null; }
      if (!active || state !== 'flight' || !flight) {
        if (active && state === 'result' && (wait -= dt) <= 0) nextKick();
        return;
      }
      flight.t = Math.min(1, flight.t + dt / FLIGHT);
      const t = flight.t, r = flight.result;
      // Saved: it meets the droid short of the line and drops back toward the spot.
      const end = r === 'saved' ? 0.82 : 1;
      ball.position.lerpVectors(flight.from, flight.to, Math.min(t, end)).add(new THREE.Vector3(0, Math.sin(Math.PI * Math.min(t, end)) * 0.06, 0));
      model.turn.rotation.x += dt * 22;
      model.cast(floorY);
      if (t >= 1) {
        kicks.push(r === 'goal' ? 'goal' : r);
        // BH-22 is pleased with a save or a miss, and sees stars when one goes past it.
        creatures.feel(r === 'goal' ? 'dizzy' : 'happy');
        say?.(SAID[r]);
        if (r === 'goal') { onGoal?.(); sfx?.penGoal?.(lineT); burst(); }
        // A save: BH-22's happy chirp. Wide or over: the house's soft miss sound.
        else if (r === 'saved') sfx?.bh22?.('', creatures.bh22.pos);
        else sfx?.miss?.(lineT);
        if (r === 'goal') ball.position.copy(flight.to).addScaledVector(mouth.normal, -0.25).setY(lineT.y + R);
        else if (r === 'saved') ball.position.copy(flight.from).lerp(flight.to, 0.55).setY(lineT.y + R);
        model.cast(floorY);
        flight = null; state = 'result'; wait = 1.3;
        showHud();
      }
    },
  };
  return api;
}
