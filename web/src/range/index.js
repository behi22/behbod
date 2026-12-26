import * as THREE from 'three';
import { b2t } from '../engine.js';
import { U, patched } from './lit.js';
import { loadRangeRoom, breathe, hurry, prepare } from './room.js';
import { breathe as breath, whenIdle } from '../pure/slices.js';
import { makeGun } from './gun.js';
import { makeFx } from './fx.js';
import { makeTargets } from './targets.js';
import { foeShapes } from './foes.js';
import { makeHud } from './hud.js';
import { makeFlashlight } from './flashlight.js';
import { makeBolts } from './bolts.js';
import { makeHall } from './hall.js';
import { makeLoadout } from './loadout.js';
import { makeWall } from './wall.js';
import { ownedGuns } from '../pure/gunwall.js';
import { BOLT, boltAt, reach, strikes } from '../pure/bolts.js';
import { stats, damageAt, nextGun, GUN } from '../pure/arsenal.js';
import { RIGS } from '../pure/rigs.js';
import { newWeapon, step as stepWeapon, spreadNow, scatter } from '../pure/weapon.js';
import { STAGES, STAGE, DIFFICULTIES, openStages, totalStars, starScores } from '../pure/stages.js';
import { newRun, step as stepRun, fired, hit as hitRun, quit as quitRun, parry } from '../pure/rangegame.js';
import { spring, springStep, kick, critical } from '../pure/springs.js';
import { makeFitter } from './fittings.js';
import { makeSmith } from './smith.js';
import { makeScopeView } from './scopeview.js';
import { makeDisplay } from './display.js';
import { B } from './decor.js';

// The range: its rooms (fetched after the house) and the game at the firing line. You stand at the bench, look and
// aim with the mouse, step along the line, duck behind the bench, and shoot what the stage sends: the rules live in
// src/pure (the guns, the weapon in the hand, the stages, the run), and this file joins them to what is seen and heard.
const EYE = 1.56, DUCK = 0.52, YAW_MAX = 1.2, PITCH_MAX = 0.62, LOOK = 0.0021, TOUCH_LOOK = 0.0052, STEP = 2.6, COUNT = 0.62;
const rad = THREE.MathUtils.degToRad;

export function makeRange({ engine, camera, meta, canvas, coarse, visible, sfx, music, progress, look, watch, player, onReady, onExit, onResult }) {
  // A world file from before these rooms were built has none of this: the house opens as ever and the range is not offered.
  const built = !!(meta.range?.stand && meta.range.line && meta.range.strafe && meta.zones.some(z => z.id === 'range' && z.light));
  const R = built ? meta.range : { stand: [0, 0, 0], line: [0, 0], strafe: [0, 0], bench: 1 }, stand = b2t(...R.stand);
  let room = null, gun = null, fx = null, targets = null, loading = null, hud = null;
  let active = false, state = 'off', enterK = 0, baseFov = camera.fov;
  let along = 0, yaw = 0, pitch = 0, duck = 0, lastYaw = 0, lastPitch = 0, alongV = 0;
  let held = 'pistol', s = stats(held, []), w = newWeapon(s), run = null, countT = 0, countN = 0;
  const pick = { stage: 'warmup', difficulty: 'normal' };
  let aimHeld = false;
  const input = { fire: false, aim: false, reload: false, left: false, right: false, crouch: false, step: 0 };
  const kickUp = spring(150, critical(150) * 0.8), kickSide = spring(150, critical(150) * 0.8);
  const from = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, eye = new THREE.Vector3(), aim = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion();
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), dir = new THREE.Vector3(), caster = new THREE.Raycaster();
  let flashRoom = null, flashStage = null, flashT = 9, flashK = 0;
  // The flashlight and the drones' bolts; the hall's lights (1 on, 0 out) and where they are heading; how long ago a bolt struck.
  let flash = null, bolts = null, lights = 1, lightsTo = 1, struckT = 9;
  // The hall dressed for the stage, and the loadout room's pieces to poke at.
  let hall = null, loadout = null, wall = null;
  const cx = R.line[0], z0 = -R.line[1], toRoom = (x, d, h, out) => out.set(cx + x, h, z0 + d), eyeR = { x: 0, d: 0, h: 0 }, ndc = new THREE.Vector3(), warnings = [];
  // For the checks: with a film on, time moves only by what `advance` hands out, so a shot can be looked at frame by frame.
  let film = null;

  // While rooms or guns are being built behind the scenes, the page's automatic quality does not judge the frames.
  let building = 0;
  const busy = job => { building++; return job.finally(() => { building--; }); };
  // `waited`: somebody stands at the bookcase for it.
  function load(waited = false) {
    if (!built) return Promise.reject(new Error('this world file has no range rooms'));
    if (waited && !room) hurry(true);
    loading ||= busy((async () => {
      const r = await loadRangeRoom(meta, engine.renderer, { small: coarse });
      await breathe();
      const g = await makeGun({ env: r.env, onCue: cue, rest: breathe, watch });
      await breathe();
      // The bench's top and the floor are what a spent case lands on.
      const b0 = b2t(R.strafe[0] - 1, R.line[1] - 0.3, 0), b1 = b2t(R.strafe[1] + 1, R.line[1] + 0.3, 0);
      fx = makeFx(r.stage, { tops: [{ x0: Math.min(b0.x, b1.x), x1: Math.max(b0.x, b1.x), z0: Math.min(b0.z, b1.z), z1: Math.max(b0.z, b1.z), y: R.bench }], onCasing: (p, k) => sfx?.casing(p, k) });
      // Small pieces, so their waits are short: someone may be standing at the bookcase.
      await foeShapes({ low: coarse || !engine.tier.post, rest: () => whenIdle(50) });
      targets = makeTargets(r.stage, fx, meta, { sfx, low: coarse || !engine.tier.post });
      // A breath after each heavy piece: built all at once they held a slowed phone for over half a second.
      await breathe();
      flashRoom = new THREE.PointLight(0xffc27a, 0, 11, 2); flashStage = flashRoom.clone();
      r.scene.add(flashRoom); r.stage.add(flashStage);
      flash = makeFlashlight(r.scene, r.stage);
      bolts = makeBolts(r.stage, fx, toRoom, { sfx });
      await breathe();
      hall = makeHall(r, meta, { coarse, fancy: () => engine.tier.post && !coarse });
      await breathe();
      loadout = makeLoadout(r.stage, meta, { coarse, low: coarse || !engine.tier.post, sfx, hall });
      await breathe();
      // The gun wall: the guns earned hang on its mounts, the rest wait as outlines.
      wall = makeWall(r.stage, meta, { renderer: engine.renderer, camera, player, best: () => progress.rangeBest(), held: () => held, all: allGuns, take, fetch: loadGun, sfx, seen: visible });
      wall.hang('pistol', g.model);
      // The loadout room's board, rack, pegs and bench top are up before the bookcase first opens onto them.
      display = makeDisplay({ stage: r.stage, places: loadout.places, B, fitter: fitterNow(r.env), renderer: engine.renderer, camera, low: coarse || !engine.tier.post, rest: breathe });
      await display.build().then(() => display.showGun(g).catch(e => console.warn('[range] the gun is not on the bench', e)), () => {});
      await breathe();
      // A spent case waits out of sight in the room, so the first one thrown costs nothing to prepare.
      const first = g.newCasing();
      first.visible = false; r.stage.add(first);
      await hall.ready(() => r.warmUp(camera, engine.drawAhead), breathe);
      await breathe();
      await prepare(engine.renderer, g.scene, g.camera, { rest: breathe });
      room = r; gun = g;
      engine.addLayer({ scene: r.scene, under: true, on: () => active || visible() });
      engine.addLayer({ scene: r.stage, under: true, on: () => active || visible() });
      layer(guns.pistol = g);
      drawBoard(); wall.sync();
      onReady?.(r);
      return r;
    })());
    // A fetch that failed can be tried again (the bookcase asks each time it is pulled).
    loading.catch(() => { loading = null; }).then(() => hurry(false));
    return loading;
  }

  // ---------- the guns in the hands ----------
  // Each gun is fetched the first time it is taken (the pistol with the rooms), its shaders made ready before it shows.
  const guns = {}, fetching = {};
  const cue = (name, id) => (name === 'eject' ? throwCase(camera.getWorldDirection(fwd)) : sfx?.gunCue(name, id));
  // The spent case, out of the port to the right and a little back.
  const fwd = new THREE.Vector3();
  function throwCase(ahead) {
    if (!active) return;
    gun.axes(v1, v3);
    const at = gun.inRoom(gun.anchor.eject, camera, v2).clone();
    const vel = v1.multiplyScalar(1.5 + Math.random() * 0.9).addScaledVector(v3, 1.3 + Math.random() * 0.8).addScaledVector(ahead, -0.5 - Math.random() * 0.4);
    fx.casing(gun.newCasing(), at, vel, new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(40));
  }
  const layer = g => engine.addLayer({ scene: g.scene, camera: g.camera, clearDepth: true, on: () => active && gun === g && !bench?.open });
  function loadGun(id) {
    fetching[id] ||= busy((async () => {
      const g = await makeGun({ env: room.env, id, onCue: cue, watch });
      await breath();
      await prepare(engine.renderer, g.scene, g.camera);
      layer(guns[id] = g);
      wall.hang(id, g.model);
      return g;
    })());
    fetching[id].catch(e => { delete fetching[id]; console.warn('[range] gun not loaded', id, e); });
    return fetching[id];
  }
  // The guns the stars have earned, as the gun wall shows them (every one with ?allguns, for trying them).
  const allGuns = typeof location !== 'undefined' && new URLSearchParams(location.search).has('allguns');
  const owned = () => ownedGuns(progress.rangeBest(), allGuns).filter(id => RIGS[id]);
  // The gun put in the hands, between runs: drawn fresh, the old one's sounds let go.
  let asked = 0;
  async function take(id) {
    if (!RIGS[id] || !room || !between()) return false;
    // Of two guns picked while the first is still coming, the later pick wins.
    const mine = ++asked, g = guns[id] || await loadGun(id);
    if (mine !== asked || !between()) return false;
    held = id; gun = g;
    equip(g, id); g.setLights(lights);
    if (look) g.setLook(look());
    if (active) { g.draw(); sfx?.gunTake?.(id, s.suppressed); }
    return true;
  }

  // ---------- the gunsmith: attachments, finishes and charms, kept per gun in this browser ----------
  // Shown on the stage card with ?gunsmith until the bench has its place in the loadout room.
  const smithOn = typeof location !== 'undefined' && new URLSearchParams(location.search).has('gunsmith');
  let fitter = null, bench = null, kits = null, benchMask = 0, benchHome = null, display = null;
  const scopeView = makeScopeView(), lightTo = new THREE.Vector3();
  const between = () => !active || state === 'menu' || state === 'over' || state === 'smith';
  const fitterNow = (env = room.env) => (fitter ||= makeFitter({ renderer: engine.renderer, env, stars: () => totalStars(progress.rangeBest()), has: id => progress.has?.(id) }));
  const kitOf = id => (kits ||= fitterNow().store.read())[id];
  // The gun's numbers from its kit at once; its look as soon as all it needs is in hand.
  function equip(g, id) {
    const k = kitOf(id);
    s = stats(id, k.att); w = newWeapon(s);
    fitterNow().dress(g, k).then(ok => { if (ok && g === gun) { fitted(); display?.showGun(g); } });
    fitted();
  }
  // A rail light is the flashlight: from its lens, along the gun to where the aim meets the hall a dozen metres out.
  function fitted() {
    const g = gun;
    flash.mount(g?.lens ? (from, dir) => { if (!g.lens) return; g.inRoom(g.lens, camera, from); dir.copy(camera.position).addScaledVector(camera.getWorldDirection(lightTo), 12).sub(from).normalize(); } : null);
    hud?.lightPad?.(coarse && !!g?.lens, flash.on);
    if (hud) hints();
  }
  const hints = () => hud.hint([['Click', 'shoot'], ['Right click', 'aim'], ['R', 'reload'], ['F', 'inspect'], ...(gun?.lens ? [['L', 'light']] : []), ['A D', 'step'], ['C', 'duck'], ['Esc', 'pause']]);
  // The light on or off, while a run is on and one is fitted (the dark stage turns it on by itself).
  function toggleLight() {
    if (!gun?.lens || lightsTo === 0 || (state !== 'play' && state !== 'count')) return;
    flash.set(!flash.on); sfx?.flashlight?.(flash.on);
    hud?.lightPad?.(coarse, flash.on);
  }
  // The bench takes the gun in the hand; the house is not drawn behind it (its camera sees nothing while it is open).
  function openBench() {
    // Between runs, or straight from the loadout room before the stage card has ever shown ('off').
    if (!gun || !active || !(between() || state === 'off')) return false;
    bench ||= makeSmith({ engine, coarse, env: room.env, fitter: fitterNow(), onClose: closeBench,
      guns: { owned, take: id => take(id).then(ok => (ok ? gun : null)), stars: () => totalStars(progress.rangeBest()), has: id => progress.has?.(id) } });
    if (!bench.show(gun)) return false;
    state = 'smith'; hud?.closeCard(); unlock(); release();
    benchMask = camera.layers.mask; camera.layers.disableAll();
    return true;
  }
  function closeBench() {
    camera.layers.mask = benchMask || 1;
    kits = null;
    if (gun) { equip(gun, held); gun.draw(); if (s.suppressed) sfx?.gunTake?.(held, true); }
    // Opened from the bench in the loadout room: back to walking there; from the stage card: back to it.
    if (active) { if (benchHome) api.exit(); else menu(); }
  }

  // ---------- the board by the line ----------
  function drawBoard() {
    if (!room) return;
    const c = room.board.canvas, g = c.getContext('2d'), best = progress.rangeBest(), stars = totalStars(best), next = nextGun(stars);
    const mono = (px, weight = 600) => `${weight} ${px}px ui-monospace, Menlo, Consolas, monospace`;
    g.fillStyle = '#060b10'; g.fillRect(0, 0, c.width, c.height);
    g.textBaseline = 'top';
    g.fillStyle = '#5fe3d0'; g.font = mono(44); g.fillText('RANGE', 44, 36);
    g.fillStyle = '#ffc24a'; g.font = mono(96); g.fillText(String(stars), 44, 100);
    const wide = g.measureText(String(stars)).width;
    g.fillStyle = '#8fa7ae'; g.font = mono(34, 400); g.fillText(`of ${STAGES.length * 3} stars`, 64 + wide, 150);
    STAGES.forEach((st, i) => {
      const b = best[st.id] || {}, n = Math.max(b.easy | 0, b.normal | 0, b.hard | 0), y = 262 + i * 56;
      g.fillStyle = '#e9f3f6'; g.font = mono(32); g.fillText(st.name, 44, y);
      g.font = mono(34, 400);
      for (let k = 0; k < 3; k++) { g.fillStyle = k < n ? '#ffc24a' : '#26323a'; g.fillText('★', 520 + k * 46, y - 2); }
    });
    g.fillStyle = '#8fa7ae'; g.font = mono(28, 400);
    g.fillText(next ? `${next.need} more for the ${next.name}` : 'Every gun is yours', 44, c.height - 50);
    room.board.texture.needsUpdate = true;
  }

  // ---------- the cards ----------
  // Letting go of everything: a key or a button released while a card was up (or the window was away) never reaches
  // the page, and must not still be down when play goes on.
  const release = () => { Object.assign(input, { fire: false, aim: false, reload: false, left: false, right: false, crouch: false, step: 0 }); alongV = 0; };
  const lock = () => { if (!coarse && document.pointerLockElement !== canvas) { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch (e) { /* no pointer lock here: the mouse still aims */ } } };
  const unlock = () => { if (document.pointerLockElement === canvas) document.exitPointerLock(); };
  function menu() {
    state = 'menu'; unlock(); run = null;
    targets.clear(); bolts.clear(); dark(false);
    const best = progress.rangeBest(), open = openStages(best), { el } = hud;
    if (!open.includes(pick.stage)) pick.stage = 'warmup';
    hall.want(pick.stage); music?.prepare();
    const list = el('div', 'rg-list');
    for (const st of STAGES) {
      const b = best[st.id] || {}, n = Math.max(b.easy | 0, b.normal | 0, b.hard | 0), ok = open.includes(st.id);
      const row = el('button', pick.stage === st.id ? 'on' : '');
      const mark = el('span');
      for (let k = 0; k < 3; k++) mark.append(k < n ? el('b', '', '★') : document.createTextNode('★'));
      row.append(document.createTextNode(st.name), mark, el('small', '', ok ? st.line : 'Earn a star on the stage before it.'));
      row.disabled = !ok;
      row.addEventListener('click', () => { pick.stage = st.id; menu(); });
      list.append(row);
    }
    const seg = el('div', 'rg-seg');
    for (const [id, d] of Object.entries(DIFFICULTIES)) { const bt = el('button', pick.difficulty === id ? 'on' : '', d.name); bt.addEventListener('click', () => { pick.difficulty = id; menu(); }); seg.append(bt); }
    const mine = owned(), kit = mine.length > 1 ? el('div', 'rg-seg rg-guns') : null;
    for (const id of kit ? mine : []) { const bt = el('button', held === id ? 'on' : '', GUN[id].name); bt.addEventListener('click', () => { bt.disabled = true; take(id).then(() => { if (state === 'menu') menu(); }, () => { bt.disabled = false; }); }); kit.append(bt); }
    const stars = totalStars(best), next = nextGun(stars);
    hud.card([el('h2', '', 'THE RANGE'), el('h3', '', 'Pick a stage'), el('p', '', `${stars} of ${STAGES.length * 3} stars. Stars unlock guns${next ? `: ${next.need} more for the ${next.name} (${next.kind.toLowerCase()})` : ''}. On Hard the drones shoot back: step aside${coarse ? '' : ', duck'} or shoot the bolt.`), list, seg],
      [['Start', () => start(pick.stage, pick.difficulty), true], ...(smithOn ? [['Gunsmith', () => openBench()]] : []), ['Leave', () => api.exit()]]);
    if (kit) seg.after(kit);
    hud.set({ playing: false });
  }
  function start(stage, difficulty, seed) {
    hud.closeCard(); release();
    run = newRun(stage, difficulty, seed || (Math.random() * 1e6) | 0 || 1);
    w = newWeapon(s); gun.draw(); targets.clear(); fx.clear();
    hud.stage(STAGE[stage].name, DIFFICULTIES[difficulty].name);
    bolts.clear(); dark(!!STAGE[stage].dark);
    hall.want(stage); music?.play();
    state = 'count'; countT = 0; countN = 3; hud.big('3'); sfx?.beep(false);
    lock();
  }
  function pause() {
    if (state !== 'play' && state !== 'count') return;
    const was = state;
    state = 'paused'; unlock(); release();
    music?.stop(0.5);
    const { el } = hud;
    hud.card([el('h2', '', 'PAUSED'), el('h3', '', STAGE[run.stage].name)], [['Resume', () => { hud.closeCard(); release(); state = was; lock(); music?.play(); }, true], ['Stages', () => { quitRun(run); menu(); }], ['Leave', () => api.exit()]]);
  }
  function finish(res) {
    state = 'over'; unlock(); release(); dark(false);
    music?.stop();
    const got = progress.rangeResult(res.stage, res.difficulty, res.stars, res.score), { el } = hud;
    drawBoard();
    wall.sync();
    const more = onResult?.(res, got) || [];
    sfx?.stars(res.stars);
    const marks = starScores(run.par * run.scale), rows = el('div', 'rg-rows');
    for (const [k, val] of [['Targets', `${res.kills} of ${res.total}`], ['Accuracy', `${Math.round(res.accuracy * 100)}%`], ['Weak spots', String(res.weak)], ['Best streak', `x${res.streak}`]]) rows.append(document.createTextNode(k), el('b', '', val));
    const lines = [];
    if (res.failed) lines.push('Out of shields.');
    else if (res.stars < 3) lines.push(`${marks[res.stars]} for ${res.stars + 1} star${res.stars ? 's' : ''}.`);
    const tally = res.bolts;
    if (tally?.launched) lines.push(`Bolts: ${tally.dodged} dodged, ${tally.parried} shot down, ${tally.taken} took a shield.`);
    if (got.best) lines.push('A new best.');
    for (const name of got.guns) lines.push(`Unlocked: the ${name}. Pick it here, or take it from the gun wall.`);
    for (const name of more) lines.push(`Unlocked: ${name}.`);
    const nextStage = STAGES[STAGES.findIndex(x => x.id === res.stage) + 1];
    const canNext = res.stars > 0 && nextStage && openStages(progress.rangeBest()).includes(nextStage.id);
    const again = ['Again', () => start(res.stage, res.difficulty), !canNext];
    hud.card([el('h2', '', `${STAGE[res.stage].name.toUpperCase()} · ${DIFFICULTIES[res.difficulty].name.toUpperCase()}`), el('div', 'rg-num', String(res.score)), hud.stars(res.stars), rows, ...lines.map(l => el('p', '', l))],
      [...(canNext ? [['Next stage', () => { pick.stage = nextStage.id; start(nextStage.id, res.difficulty); }, true]] : []), again, ['Stages', () => menu()], ['Leave', () => api.exit()]]);
    hud.set({ playing: false });
  }

  // ---------- the dark, the bolts ----------
  function dark(on) {
    const to = on ? 0 : 1;
    if (to !== lightsTo && active) { sfx?.breaker?.(!on); sfx?.flashlight?.(on); }
    lightsTo = to; flash.set(on); targets.dark = on;
  }
  // Where my eye is, in range space, for the bolts to aim at and to be judged against.
  function eyeNow() {
    eyeR.x = stand.x + along - cx; eyeR.d = stand.z - z0; eyeR.h = stand.y + EYE - DUCK * duck;
    return eyeR;
  }
  // A bolt reached me: the glass flashes red, the view is knocked, and the run takes a shield.
  function struck(id) {
    bolts.strike(id);
    struckT = 0;
    kick(kickSide, (Math.random() < 0.5 ? -1 : 1) * 0.04 * Math.sqrt(kickSide.k) * Math.E); kick(kickUp, 0.03 * Math.sqrt(kickUp.k) * Math.E);
  }
  // Warned only of a bolt that will hit if I stay put, and pointed to drones charging out of sight, so no bolt is unfair.
  let lastHurt = 0;
  function warn() {
    const k = struckT < 0.14 ? 0.9 : 0;
    if (k !== lastHurt) { lastHurt = k; hud.hurt(k); }
    let danger = 0;
    warnings.length = 0;
    if (run && state === 'play' && run.bolts.size) {
      const e = eyeNow(), wide = innerWidth, high = innerHeight;
      for (const b of run.bolts.values()) {
        if (b.phase === 'fly') {
          const due = reach(b, e.d), left = due - (run.t - b.t0);
          if (left < 1.4 && strikes(boltAt(b, due), e)) danger = Math.max(danger, 1 - Math.max(0, left) / 1.4);
          continue;
        }
        const at = targets.where(b.from);
        if (!at) continue;
        ndc.copy(at).project(camera);
        const behind = ndc.z > 1;
        if (!behind && Math.abs(ndc.x) < 0.94 && Math.abs(ndc.y) < 0.92) continue;
        let dx = behind ? -ndc.x : ndc.x, dy = behind ? -ndc.y : ndc.y;
        const m = Math.max(Math.abs(dx) / 0.9, Math.abs(dy) / 0.86, 1e-6);
        dx /= m; dy /= m;
        warnings.push({ x: (dx + 1) / 2 * wide, y: (1 - dy) / 2 * high, angle: Math.atan2(dx * wide, dy * high) });
      }
    }
    hud.danger(danger);
    hud.warn(warnings);
  }

  // ---------- shooting ----------
  function shoot(ev) {
    sfx?.gunShot(ev.loud, s.id);
    if (run && state === 'play') fired(run);
    // The shot leaves along the eye's line, off by its share of the spread.
    const [sx, sy] = scatter(ev.spread);
    aim.set(pitch + kickUp.x + rad(sy), Math.PI + yaw + kickSide.x + rad(sx), 0);
    dir.set(0, 0, -1).applyEuler(aim);
    caster.set(camera.position, dir); caster.far = 130;
    const wall = caster.intersectObject(room.group, true)[0];
    // A bolt in the air is taken down by a shot that meets it before anything else does.
    const near = targets.hit(camera.position, dir, wall ? wall.distance : Infinity), bolt = run && state === 'play' ? bolts.hit(camera.position, dir, near ? near.dist : wall ? wall.distance : Infinity) : null;
    const t = bolt ? null : near;
    const end = bolt ? bolt.point : t ? t.point : wall ? wall.point : v1.copy(camera.position).addScaledVector(dir, 90);
    fx.tracer(gun.inRoom(gun.anchor.muzzle, camera, v2), end);
    if (bolt) {
      if (parry(run, bolt.id).length) { bolts.parry(bolt.id); hud.hitMark(false, true); hud.pop('BOLT DOWN'); }
    } else if (t) {
      const out = run && state === 'play' ? hitRun(run, t.id, t.zone, damageAt(s, t.dist)) : [];
      for (const e of out) {
        if (e.type === 'hurt') { targets.hurt(t.id, { ...t, weak: e.weak }, e.left); sfx?.botHit(t.point, e.weak); hud.hitMark(false, e.weak); }
        else if (e.type === 'kill') {
          targets.kill(t.id, t, dir);
          hud.hitMark(true, e.weak);
          hud.pop(`+${e.points}${e.weak && e.kind !== 'plate' ? '  WEAK SPOT' : ''}${e.streak >= 3 ? `  x${e.streak}` : ''}${t.dist > 30 ? `  ${Math.round(t.dist)} M` : ''}`);
        }
        else if (e.type === 'fizzle') bolts.fizzle(e.bolt);
      }
    } else if (wall) {
      const steel = wall.object.material?.name === 'r_steel';
      v3.copy(wall.face.normal).transformDirection(wall.object.matrixWorld);
      if (v3.dot(dir) > 0) v3.negate();
      fx.impact(wall.point, v3, steel ? 'steel' : 'concrete');
      sfx?.thud(wall.point, steel);
    }
    // A bolt worked by hand throws its case when it is drawn back, not at the shot.
    if (gun.spec.action !== 'turn') throwCase(dir);
    // The kick: the view jumps and mostly comes back; a little of the climb stays, so a string of shots walks upward.
    const calm = 1 - 0.35 * gun.aim;
    kick(kickUp, rad(ev.up) * calm * Math.sqrt(kickUp.k) * Math.E); kick(kickSide, rad(ev.side) * calm * Math.sqrt(kickSide.k) * Math.E);
    pitch = Math.min(PITCH_MAX, pitch + rad(ev.up) * 0.22 * calm);
    flashT = 0; flashK = ev.flash;
    gun.inRoom(gun.anchor.muzzle, camera, v2);
    flashRoom.position.copy(v2).addScaledVector(dir, 0.25); flashStage.position.copy(flashRoom.position);
  }

  // ---------- the mouse, the keys, the thumbs ----------
  function turn(dx, dy, k) {
    const zoom = camera.fov / baseFov;
    yaw = THREE.MathUtils.clamp(yaw - dx * k * zoom, -YAW_MAX, YAW_MAX);
    pitch = THREE.MathUtils.clamp(pitch - dy * k * zoom, -PITCH_MAX, PITCH_MAX);
  }
  const playing = () => state === 'play' || state === 'count';
  const onMove = e => { if (active && !coarse && playing()) turn(e.movementX, e.movementY, LOOK); };
  const onDown = e => {
    if (!active || coarse || hud?.carded) return;
    if (playing()) lock();
    if (e.button === 0) input.fire = true; else if (e.button === 2) input.aim = true;
  };
  const onUp = e => { if (e.button === 0) input.fire = false; else if (e.button === 2) input.aim = false; };
  const onMenu = e => { if (active) e.preventDefault(); };
  // Esc lets the mouse go before any key reaches the page, so losing the mouse in the middle of a run is the pause.
  let hadLock = false;
  const onLock = () => {
    const has = document.pointerLockElement === canvas;
    if (active && hadLock && !has && playing()) pause();
    hadLock = has;
  };
  // A phone has no mouse to let go of, so a page put away in the middle of a run is the pause too.
  const onHide = () => { if (active && document.hidden && playing()) pause(); };
  // On a phone a drag anywhere on the picture looks around; the pads do the rest.
  let drag = null;
  const onTouch = e => {
    if (!active || !coarse) return;
    if (e.type === 'pointerdown') { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
    if (!drag || e.pointerId !== drag.id) return;
    if (e.type === 'pointermove') { if (playing()) turn(e.clientX - drag.x, e.clientY - drag.y, TOUCH_LOOK); drag.x = e.clientX; drag.y = e.clientY; } else drag = null;
  };
  // The look over the gun, at the line while a run is on.
  const inspect = () => { if (state === 'play' || state === 'count') gun.inspect(w, s); };
  function onPad(name, down, x) {
    if (name === 'fire') input.fire = down;
    else if (name === 'aim') { if (down && !aimHeld) input.aim = !input.aim; aimHeld = down; }
    else if (name === 'reload') input.reload = down;
    else if (name === 'inspect') { if (down) inspect(); }
    else if (name === 'light') { if (down) toggleLight(); }
    else if (name === 'step') input.step = down ? Math.max(-1, Math.min(1, x * 1.4)) : 0;
    else if (name === 'quit') api.escape();
  }
  const listen = on => {
    const f = on ? 'addEventListener' : 'removeEventListener';
    document[f]('mousemove', onMove); document[f]('mousedown', onDown); document[f]('mouseup', onUp); document[f]('contextmenu', onMenu); document[f]('pointerlockchange', onLock); document[f]('visibilitychange', onHide);
    window[f]('blur', release);
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) canvas[f](t, onTouch);
  };

  const api = {
    load, U,
    get ready() { return !!gun; },
    get building() { return building > 0; },
    // The world file has the range's rooms; three's lighting shaders are worded as the range's patches expect.
    get built() { return built; },
    get patched() { return patched; },
    get room() { return room; },
    get active() { return active; },
    get state() { return state; },
    // The dark stage's flashlight: set(on), mount(fn) for the rail light to take it over, style({...}). See flashlight.js.
    get flashlight() { return flash; },
    get lights() { return lights; },
    get bolts() { return bolts; },
    get targets() { return targets; },
    // The hall's stage dressing, the loadout room's pieces, and the run's music.
    get hall() { return hall; },
    get loadout() { return loadout; },
    get music() { return music; },
    get spots() { return loadout?.spots || []; },
    poke(id) { return loadout?.poke(id) ?? wall?.poke(id) ?? null; },
    get wall() { return wall; },
    // opts: { bench: true, at, look } from the gunsmith's bench in the loadout room (where I stand and look, to come back to).
    enter(opts) {
      if (!gun || active) return false;
      active = true; enterK = 0; along = 0; alongV = 0; aimHeld = false; yaw = lastYaw = 0; pitch = lastPitch = 0; duck = 0; baseFov = camera.fov; hadLock = false;
      release();
      from.p.copy(camera.position); from.q.copy(camera.quaternion);
      engine.showBackground(false);
      if (look) gun.setLook(look());
      hud = makeHud({ coarse, onPad });
      hud.show();
      equip(gun, held); gun.draw();
      listen(true);
      benchHome = opts?.bench && opts.at ? { at: opts.at.clone(), look: opts.look } : null;
      if (!benchHome || !openBench()) { benchHome = null; menu(); }
      return true;
    },
    exit() {
      if (!active) return;
      active = false; state = 'off';
      if (run) quitRun(run);
      run = null;
      listen(false); unlock();
      targets.clear(); fx.clear();
      hud.hide(); hud = null;
      flashRoom.intensity = flashStage.intensity = 0;
      music?.stop(1);
      bolts.clear(); dark(false); lights = 1; lastHurt = 0; room.setLights(1); gun.setLights(1); flash.update(1, camera, v1.set(0, 0, 1));
      camera.fov = baseFov; camera.updateProjectionMatrix();
      scopeView.hide(); if (bench?.open) bench.close();
      engine.showBackground(true);
      // Back on the yellow line, a step from the bench and short of the crates at the line's end.
      const home = benchHome; benchHome = null;
      onExit?.({ at: home?.at || new THREE.Vector3(THREE.MathUtils.clamp(stand.x + along, R.strafe[0] + 0.5, R.strafe[1] - 0.5), stand.y, stand.z - 0.5), look: home?.look });
    },
    // Esc: out of a run to the pause card first, then out of the range.
    escape() {
      if (bench?.open) return bench.close();
      if (state === 'play' || state === 'count') pause(); else api.exit();
    },
    key(e, down) {
      if (bench?.open) return bench.key(e, down);
      // Ctrl+R is the browser's, not the gun's (a key going up always counts, so nothing stays held).
      if (down && (e.ctrlKey || e.metaKey || e.altKey)) return false;
      const c = e.code;
      if (c === 'KeyR') input.reload = down;
      else if (c === 'KeyA' || c === 'ArrowLeft') input.left = down;
      else if (c === 'KeyD' || c === 'ArrowRight') input.right = down;
      else if (c === 'KeyC' || c === 'ShiftLeft') input.crouch = down;
      else if (c === 'Space') input.fire = down && !hud?.carded;
      else if (c === 'KeyF') { if (down && !e.repeat) inspect(); }
      else if (c === 'KeyL') { if (down && !e.repeat) toggleLight(); }
      else return false;
      return true;
    },
    // Puts the camera at my eye, looking where I aim. Blender's -y (downrange) is three's +z.
    pose(dt, lookAt) {
      if (bench?.open) return;
      if (film) dt = film.step;
      enterK = Math.min(1, enterK + (film ? 1 : dt * 2.2));
      springStep(kickUp, 0, dt); springStep(kickSide, 0, dt);
      eye.set(stand.x + along, stand.y + EYE - DUCK * duck, stand.z);
      aim.set(pitch + kickUp.x, Math.PI + yaw + kickSide.x, 0);
      q.setFromEuler(aim);
      const k = enterK * enterK * (3 - 2 * enterK);
      camera.position.lerpVectors(from.p, eye, k);
      camera.quaternion.slerpQuaternions(from.q, q, k);
      const fov = baseFov / (1 + (s.zoom - 1) * (gun?.aim || 0));
      if (Math.abs(fov - camera.fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      lookAt.copy(camera.position).add(v1.set(0, 0, -3).applyQuaternion(camera.quaternion));
    },
    tick(dt, t) {
      if (bench?.open) { bench.tick(dt); return; }
      if (!gun) return;
      // Out of the range, what was left in the air still lands.
      if (!active) { if (visible()) { fx.tick(dt); hall.update(dt, t); loadout.update(dt, t); wall.update(); } else loadout.rest(); return; }
      if (film) dt = film.step;
      const live = state === 'play' || state === 'count', dtc = film ? dt : Math.min(dt, 0.05);
      if (live) {
        const want = (input.left ? 1 : 0) - (input.right ? 1 : 0) - input.step;
        alongV += (want * STEP * (1 - 0.5 * duck) * (1 - 0.35 * gun.aim) - alongV) * Math.min(1, dt * 10);
        along = THREE.MathUtils.clamp(along + alongV * dt, R.strafe[0] - stand.x, R.strafe[1] - stand.x);
        duck += ((input.crouch ? 1 : 0) - duck) * Math.min(1, dt * 9);
      }
      if (state === 'count') {
        countT += dt;
        if (countT >= COUNT) { countT = 0; countN--; if (countN > 0) { hud.big(String(countN)); sfx?.beep(false); } else { hud.big('GO'); sfx?.beep(true); state = 'play'; } }
      }
      // The gun works while a run is on; the run's clock only once the count is over.
      const hands = { fire: input.fire && state === 'play', reload: live && input.reload, aim: gun.aim };
      if (state !== 'paused') {
        // The magazine and the slide are heard from the hands' clips (gun.js), in time with what is seen.
        for (const ev of stepWeapon(w, s, dtc, hands)) {
          gun.event(ev, s);
          if (ev.type === 'shot') shoot(ev);
          else if (ev.type === 'dry') sfx?.gunCue('dry', s.id);
        }
      }
      if (state === 'play') {
        for (const ev of stepRun(run, dtc, eyeNow())) {
          if (ev.type === 'spawn') targets.spawn(ev.target);
          else if (ev.type === 'escape') targets.escape(ev.id);
          else if (ev.type === 'charge') { const g = run.live.get(ev.id); if (g) targets.charge(ev.id, ev.at - BOLT.charge - g.born, BOLT.charge); }
          else if (ev.type === 'launch') { targets.calm(ev.from, true); bolts.launch(ev.bolt, ev.flight); }
          else if (ev.type === 'fizzle') bolts.fizzle(ev.bolt);
          else if (ev.type === 'miss') bolts.miss(ev.bolt);
          else if (ev.type === 'strike') struck(ev.bolt);
          else if (ev.type === 'shield') { sfx?.shieldHit?.(ev.left); hud.alert(ev.left ? 'SHIELD LOST' : 'SHIELDS DOWN'); }
          else if (ev.type === 'end') finish(ev.result);
        }
      }
      if (state !== 'paused') {
        targets.update(dtc, t, id => { const g = run?.live.get(id); return g ? run.t - g.born : 0; });
        fx.tick(dtc);
        bolts.update(dtc, run ? run.t : 0, t);
      }
      // The hall's lights going out or coming back, the flashlight, and the warnings while bolts are about.
      lights += (lightsTo - lights) * Math.min(1, dt * (lightsTo < lights ? 7 : 3));
      if (Math.abs(lightsTo - lights) < 0.002) lights = lightsTo;
      room.setLights(lights); gun.setLights(Math.max(lights, 0.14 * flash.level));
      hall.update(dt, t); loadout.update(dt, t);
      flash.update(dt, camera, camera.getWorldDirection(v3));
      struckT += dt;
      if (hud) warn();
      gun.update(state === 'paused' ? 0 : dtc, camera, w, s, { aim: input.aim && live, fire: hands.fire, turn: [yaw - lastYaw, pitch - lastPitch], strafe: live ? alongV : 0, crouch: duck });
      lastYaw = yaw; lastPitch = pitch;
      scopeView.set(gun.scoped, gun.spec.kit?.scope === 'KIT_scope_long');
      // The LIGHT pad follows the light, which a run's start and the dark stage switch too.
      if (hud && coarse && gun.lens) hud.lightPad(true, flash.on);
      flashT += dt;
      flashRoom.intensity = flashStage.intensity = flashT < 0.07 ? 26 * flashK * (1 - flashT / 0.07) : 0;
      if (hud) hud.set({ playing: live || state === 'paused', spread: spreadNow(w, s, gun.aim), aim: gun.aim, score: run?.score, streak: run && run.t - run.lastKill < 3.5 ? run.streak : 0,
        left: run ? 1 - run.t / run.time : 1, ammo: w.ammo, mag: s.mag, gun: s.name, state: w.phase, shields: run?.shields ?? 0, maxShields: run && DIFFICULTIES[run.difficulty].bolts ? DIFFICULTIES[run.difficulty].shields : 0 });
      if (film) film.step = 0;
    },
    // For the checks: point the view at a place in the room (Blender axes) or at a live target, hold a control down,
    // start a stage, and see what is going on.
    lookAt(x, y, z) { const d = b2t(x, y, z).sub(eye); yaw = Math.atan2(d.x, d.z); pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); },
    aimAtTarget(id, part) { const p = targets.aimPoint(id, part); if (!p) return false; const d = p.sub(eye); yaw = Math.atan2(d.x, d.z); pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)) - kickUp.x; return true; },
    press(name, down) { input[name] = down; },
    film(on) { film = on ? { step: 0 } : null; },
    advance(dt) { if (film) film.step = dt; },
    start(stage = 'warmup', difficulty = 'normal', seed) { if (active) start(stage, difficulty, seed); },
    get debug() { return { state, run, weapon: w, stats: s, targets: targets?.live().map(o => ({ id: o.id, kind: o.kind })) || [], fx: fx?.counts, aim: gun?.aim, along, duck }; },
    get gun() { return gun; },
    // The gun in the hands and the ones on offer; take(id) swaps it between runs (for the checks, any built gun).
    get held() { return held; },
    get owned() { return owned(); },
    take,
    // The gunsmith's bench (open it from the stage card), the scope's picture, each gun's saved kit.
    openBench, get bench() { return bench; }, get display() { return display; }, get scopeView() { return scopeView; }, kit: id => kitOf(id),
  };
  return api;
}
