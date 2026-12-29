import * as THREE from 'three';
import { makeEngine, b2t, TIERS } from './src/engine.js';
import { makeLoader } from './src/load.js';
import { makeWorld } from './src/world.js';
import { makeOutside } from './src/outside.js';
import { makeUmbrella } from './src/umbrella.js';
import { makeAquarium } from './src/aquarium.js';
import { makePhysics } from './src/physics.js';
import { fontsListed } from './src/fonts.js';
import { makeMe, readyGold } from './src/me.js';
import { makeFollowCam, makePetLook } from './src/camera.js';
import { makePetView } from './src/pure/petview.js';
import { kneesFor, crouchFor } from './src/pure/kneel.js';
import { makeDesk } from './src/desk.js';
import { makeGaze } from './src/gaze.js';
import { makeDeskHands } from './src/deskhands.js';
import { makeDeskMouse } from './src/deskmouse.js';
import { makeDesktopView } from './src/desktop.js';
import { makeCmdFill } from './src/cmdfill.js';
import { forIme } from './src/pure/ime.js';
import { makeWardrobe } from './src/wardrobe.js';
import { makeCreatures } from './src/creatures.js';
import { openGame, isGameOpen, hasOwnSound, passTables } from './src/games/index.js';
import { makeAudio } from './src/audio/index.js';
import { makeOutside3d } from './src/outside3d.js';
import { makeRange } from './src/range/index.js';
import { makeTelescope } from './src/telescope.js';
import { makePianoMode } from './src/pianomode.js';
import { showPianoOnce } from './src/pianofirst.js';
import { makePianoLamp } from './src/pianolamp.js';
import { makeGrand } from './src/grand.js';
import { makePianoLights } from './src/pianolights.js';
import { makePianoView } from './src/pianoview.js';
import { makeSheetMusic } from './src/sheetmusic.js';
import { makePanels } from './src/panel.js';
import { makeWallLoops } from './src/wallloops.js';
import { makeScreening } from './src/screening.js';
import { makeFleet } from './src/fleet.js';
import { makePrinter } from './src/printer.js';
import { makeRubik } from './src/rubik.js';
import { makeAria } from './src/aria.js';
import { makeShahnameh } from './src/shah/index.js';
import { makeTvMatch } from './src/tvmatch.js';
import { makeKeeper } from './src/keeper.js';
import { makePenalties } from './src/penalties.js';
import { makeGoalNet } from './src/goalnet.js';
import { makeDeskBits, FAN_SPOT } from './src/deskbits.js';
import { makeTreatJar } from './src/treatjar.js';
import { makeFilm } from './src/film.js';
import { makeDoor } from './src/intro.js';
import { breathe } from './src/pure/slices.js';
import { LOOKS as LIGHTS } from './src/pure/looks.js';
import { paintAhead } from './src/matcap.js';
import { paceWith, settle, soon, pause, patience, allDone, endPacing, orStory, offstage } from './src/pace.js';
import { makeKnight, readyKnight, makeSaber } from './src/saber.js';
import { makeSpots } from './src/spots.js';
import { makeNard } from './src/nard/index.js';
import { makePersia, addPersia, feastAt } from './src/persia/index.js';
import { makeHello } from './src/hello.js';
import { makeLights } from './src/lightswitch.js';
import { makeShine } from './src/shine.js';
import { widenLightLines } from './src/lightlines.js';
import { lightDownlights } from './src/downlights.js';
import { makeRugs } from './src/rugs.js';
import { makePishiCam } from './src/pishicam.js';
import { lightsCommand } from './src/pure/lamps.js';
import { makeCollision } from './src/pure/collide.js';
import { GONE, along, discs, inWay, inside, stepPast, topUnder, wayOff } from './src/pure/giveway.js';
import { sightBoxes, inPocket, TREE } from './src/pure/residents.js';
import { turnTick } from './src/pure/steps.js';
import { wrap } from './src/pure/scope.js';
import { makeLegs } from './src/legs.js';
import { makeIdle } from './src/idle/index.js';
import { idlePlaces } from './src/idle/places.js';
import { makePetHands } from './src/pethands.js';
import { makeInteract, headingToFacing } from './src/pure/interact.js';
import { makeNav } from './src/pure/nav.js';
import { OFF, prompt as bookcasePrompt } from './src/pure/secretdoor.js';
import { makeProgress, ACHIEVEMENTS } from './src/pure/progress.js';
import { makeSunbeams } from './src/sunbeams.js';
import { makeMatchday } from './src/matchday.js';
import { wornColours, hexOf } from './src/pure/look.js';
import { makeNotes } from './src/notes.js';
import { makePrompt } from './src/prompt.js';
import { makeControls } from './src/controls.js';
import { makeShellFinish } from './src/shellfinish.js';
import { makeRailStars } from './src/railstars.js';
import { makeLantern } from './src/lantern.js';
import { makeHearth } from './src/hearth.js';
import { makeHoloBoard } from './src/holoboard.js';
import { blendsOnScreen } from './src/softshadow.js';
import { tierStep, makeQualityNotice, refreshFrom } from './src/pure/tier.js';
import { SIT_BACK, SIT_WAY, STAND_UP, UP_IN, HURRY, moved, onPath } from './src/pure/sitway.js';
import { dayCard } from './src/pure/calendar.js';
import { lastMoved, waits } from './src/pure/still.js';
import { makeCanvases } from './screens.js';
import { Sound } from './sound.js';

const $ = id => document.getElementById(id);
const canvas = $('view');
const coarse = matchMedia('(pointer: coarse)').matches;
const params = new URLSearchParams(location.search);
// The screen's refresh, read from the frames while the house loads and the page draws next to nothing (see tier.js).
const loadFrames = [];
let houseLoading = true;
{ let last = null; const probe = t => { if (last !== null) loadFrames.push(t - last); last = t; if (houseLoading) requestAnimationFrame(probe); }; requestAnimationFrame(probe); }
// The visitor's own storage holds their look and progress; private windows and blocked storage just forget them.
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* forgotten */ } }, drop: k => { try { localStorage.removeItem(k); } catch (e) { /* not there */ } } };

const engine = makeEngine(canvas, coarse);
const { renderer, scene, camera } = engine;
// The messages, the prompt and the controls card, ready before anything can say something.
const notes = makeNotes({ lane: $('lane'), live: $('toast'), liveNote: $('notice') });
notes.warm();
const prompt = makePrompt({ el: $('prompt'), ring: $('pring'), scene, camera });
const controls = makeControls({ card: $('ctl'), pill: $('kpill'), store, coarse });
// An unknown ?q= falls back to auto rather than stopping the page.
let tierName = Object.hasOwn(TIERS, params.get('q') || '') ? params.get('q') : 'auto', autoTier = tierName === 'auto';
engine.onTier(name => { world?.setGloss(name === 'high' || name === 'ultra'); world?.setMirror(name !== 'low'); });

// ---------- loading ----------
// The door: my story on any key while the house loads behind it. The house's sound starts once the story is on screen
// (browsers allow sound only after a key or a tap) and stays silent until I go in.
const sound = new Sound(store, soundShown);
const film = makeFilm();
const door = makeDoor({ gate: $('gate'), loading: $('loading'), film, coarse, muted: () => !sound.wanted, startSound: () => { sound.start(); sound.hush(true); } });
$('film').classList.add('ready');
// While it plays, the house waits for it to come on screen, then hands its graphics work over a piece at a time.
paceWith(renderer, () => door.story);
const pianoOnce = showPianoOnce({ coarse, door: $('gate') }); pianoOnce.catch(() => {});
// The bar by what each part takes: the files, the building of the house, what is set out in it last, then the warming up.
const load = makeLoader(f => door.progress(f * 0.4)), built = k => door.progress(0.4 + 0.2 * k);
let laid = 0;
const setDown = job => job.finally(() => door.progress(0.6 + 0.025 * ++laid));
const meta = await load.json('assets/world.json');
const persiaAt = addPersia(meta, feastAt(new Date(), params.get('holiday')));
// Where each sitting style puts the hips, and which poses build its motions.
const sitInfo = await load.json('assets/sitposes.json').catch(() => null);
// The house's zones come first; a lit zone (the range) is fetched once the house is up.
const PICTURES = ['corner_room', 'corner_glass', 'corner_wood', 'grand_room', 'grand_glass', 'grand_wood', 'tank_wood', 'lamp_reading', 'lamp_jade', 'lamp_round', 'lamp_grand'];
const [zoneGltfs, meGltf, pictures] = await Promise.all([Promise.all(meta.zones.filter(z => !z.lit).map(z => load.glb('assets/' + z.glb))), load.glb('assets/behbod_v3.glb'), Promise.all(PICTURES.map(n => load.picture(`assets/zones/${n}.webp`))), fontsListed()]);
const picture = n => pictures[PICTURES.indexOf(n)];
// The backgammon set's file comes in while the house is built; it is set out last.
const nard = makeNard({ renderer, camera, scene, day: () => out3d?.light.dayK ?? 0, calm: matchMedia('(prefers-reduced-motion: reduce)').matches }); window.__nard = nard;
nard.ask({ small: coarse || tierName === 'low' });

await settle();
const screens = makeCanvases(meta, { awake: key => awakeFor(key), holiday: params.get('holiday') });
// The screening wall's screen shows the films' loops; its picture is handed over before the house is built.
const wall = makeWallLoops({ meta, camera });
screens.textures.video0 = wall.texture;
const col = makeCollision(meta);
const phys = await makePhysics(col);
const setSolid = (name, on) => { col.setSolid(name, on); phys?.setSolid(name, on); };
const physName = phys ? phys.name : 'boxes';
let world = null, nav = null;
// The sliding balcony door opens by itself for anyone who walks up, so the walk grid always treats it as open. Both
// grids (bookcase shut and open) are built once at the start, so opening the bookcase never stalls a frame.
const NAVS = {
  shut: makeNav(meta, { off: OFF.shut }),
  open: makeNav(meta, { off: OFF.open }),
};
const buildNav = () => { nav = world.doors.secret?.open ? NAVS.open : NAVS.shut; };
const audio = makeAudio(sound, meta.rugs, coarse);
let doorsReady = false;
// Doors tell the collision, the physics and the walk grid when they stop or start being solid.
world = makeWorld(scene, zoneGltfs.map(g => g.scene), meta, screens, (name, on) => {
  setSolid(name, on);
  if (name === 'secret_door') buildNav();
  const d = meta.doors.find(x => x.collider === name);
  if (doorsReady && d?.slide) audio.sfx.door('glass', b2t(...d.at));
});
buildNav();
// Paths are planned in a worker, off the main thread; if a worker cannot start, they are planned here instead.
const pathJobs = new Map();
let pathId = 0, navWorker = null;
try {
  navWorker = new Worker(new URL('./src/navworker.js', import.meta.url), { type: 'module' });
  navWorker.onmessage = e => { const j = pathJobs.get(e.data.id); pathJobs.delete(e.data.id); j?.res(e.data.path); };
  navWorker.onerror = () => { navWorker = null; for (const j of pathJobs.values()) j.res(NAVS[j.which].path(j.from, j.to, j.opts)); pathJobs.clear(); };
  navWorker.postMessage({ type: 'init', meta: { floors: meta.floors, colliders: meta.colliders } });
} catch (e) { navWorker = null; }
function findPath(from, to, opts) {
  const which = world.doors.secret?.open ? 'open' : 'shut';
  if (!navWorker) return Promise.resolve(NAVS[which].path(from, to, opts));
  return new Promise(res => { const id = ++pathId; pathJobs.set(id, { res, which, from, to, opts }); navWorker.postMessage({ type: 'path', id, which, from, to, opts }); });
}
// Building the house is cut in a few pieces with a breath between, so the loading screen and my story keep moving.
built(0.45); await pause();
// The real 3D world outside the glass; if it cannot start, the painted backdrop stays.
let out3d = null;
try {
  out3d = makeOutside3d({ now: () => new Date(), weather: () => outside.weather, holiday: () => screens.holiday, quality: () => ({ auto: 'medium', ultra: 'high' }[tierName] || tierName), renderer });
  engine.setBackground(out3d);
  scene.traverse(o => { if (o.name === 'backdrop') o.visible = false; });
  screens.stopBackdrop();
} catch (e) { console.warn('[loft] the 3D outside could not start', e); out3d = null; }
const outside = makeOutside(scene, meta, screens, { traffic: !out3d });
const progress = makeProgress(store);
world.showUnlocks(progress.unlocked()); screens.showUnlocks(progress.unlocked());

let savedLook = null, wardrobe = null;
try { savedLook = JSON.parse(store.get('loft.look') || 'null'); } catch (e) { savedLook = null; }
await readyGold(renderer);
// makeMe dresses me once while it builds, so this runs before `me` exists and must not use it.
const me = makeMe(scene, meGltf, { renderer,
  saved: savedLook, mosaic: params.has('mosaic') || progress.has('whoami'), unlocked: () => progress.unlocked(), sitposes: sitInfo,
  onLook: look => {
    store.set('loft.look', JSON.stringify(look));
    if (progress.sawHead(look.head) >= 5) earn('heads');
    if (wardrobe?.open) wardrobe.render();
  },
});
// Dressing: the camera comes round to my front, and the picture slides so I stand beside the locker (above it on a phone).
let dressCam = null;
function wardrobeView() {
  const el = wardrobe?.open && (mode === 'walk' || mode === 'sit' || mode === 'rising') ? document.querySelector('.wd') : null;
  if (el) {
    const r = el.getBoundingClientRect(), below = r.left < 1 && r.top > innerHeight * 0.2;
    // The camera aims at my shoulders, so the picture also slides up a tenth to bring my feet into the frame.
    camera.setViewOffset(innerWidth, innerHeight, below ? 0 : (innerWidth - r.left) / 2, (below ? r.height / 2 : 0) + innerHeight * 0.1, innerWidth, innerHeight);
  } else if (camera.view?.enabled) camera.clearViewOffset();
}
function dressing(on) {
  if (on && (mode === 'walk' || mode === 'sit')) dressCam = { back: dressCam?.back ?? { yaw, pitch, dist }, to: { yaw: facing, pitch: 0.14, dist: innerWidth <= 640 ? 5 : 3 } };
  else if (!on && dressCam?.back) dressCam = mode === 'walk' || mode === 'sit' ? { to: dressCam.back, back: dressCam.back, closing: true } : null;
  wardrobeView();
}
wardrobe = makeWardrobe(me, { unlocked: () => progress.unlocked(), onOpen: () => { dressing(true); me.warm(renderer, camera, scene); }, onClose: () => dressing(false) });
addEventListener('resize', wardrobeView);
const legs = window.__legs = makeLegs(me, col, { onStep: () => audio.feet.shuffle(pos) });
const creatures = makeCreatures(scene, meta, {
  renderer, camera, adopt: o => lights.adopt(o), coarse, toScreen: () => !engine.tier.post,
  findPath, clear: (a, b) => nav.clear(a, b), groundAt: col.groundAt, fx: audio.sfx, toast,
  fan: world.fanAt && { spot: FAN_SPOT, at: world.fanAt }, holo: params.has('holo'), story: { ready: () => fetchBook().then(b => b.left), open: () => openBook('fire') },
  house: { piano: audio.piano, music: () => (audio.piano.playing || pianoMode.left || audio.piano.idle < 2 ? 'piano' : sound.on && audio.music.current ? 'record' : null), sun: () => (sunbeams.on && sunbeams.k > 0.3 ? sunbeams.sun : null), dark: () => !!out3d && out3d.light.dayK < 0.15, clear: () => outside.weather === 'clear', about: () => progress.has('about') },
  onEvent: name => { if (name === 'fan') { deskBits.fanOn(performance.now() / 1000); audio.sfx.fan(world.fanAt); } else earn(name); },
});
const petHands = makePetHands(me);
function toast(text) { notes.push(text); }
function earn(id) {
  const title = progress.earn(id);
  if (title && isGameOpen()) heldAch.push(title); else if (title) tellEarned(title);
}
function tellEarned(title) { setTimeout(() => { notes.push({ kind: 'ach', title, count: progress.list().length, of: Object.keys(ACHIEVEMENTS).length }); audio.sfx.achievement(); }, 400); }
// The storybook, fetched behind the film, or if it did not come then, the first time a story is offered or the reading chair is sat in. The room holds still under it.
let book = null, bookAsk = null;
function fetchBook() {
  return bookAsk ||= import('./src/storybook.js').then(m => (book = m.makeStorybook({ store,
    onOpen: restJudge,
    // The chair's reader gets up with the book shut; by the fire I stay sat.
    onClose: from => { restJudge(); if (from === 'chair') stand(); else { creatures.storyOver(!!book.left); earn('bh22'); } },
    onAll: () => earn('tales') })), e => { bookAsk = null; throw e; });
}
// Shown once behind the door, but not under my story, which lost pictures to it. Too late for the door, it is not shown at all, or it
// would lie over the open house.
async function rehearseBook() {
  let late = false;
  await Promise.race([fetchBook().then(async b => { await offstage(); return late || b.rehearse(+getComputedStyle($('gate')).zIndex); }).catch(() => {}), patience(4000)]);
  late = true; book?.rehearsed();
}
// Something of its own lies over the house.
const covered = () => film.playing || screening.isOpen || panels.open || wardrobe.open || isGameOpen() || plaqueOpen || !!book?.isOpen;
// `from`: 'chair', the library's reading chair, or 'fire', BH-22. The first time it may take a while to fetch: then it
// opens only if I am still where I asked for it, with nothing else over the house.
let bookSlow = 0;
function openBook(from) {
  const was = mode, place = seat?.id, spot = pos.clone();
  bookSlow ||= setTimeout(() => toast('The stories are on their way.'), 800);
  fetchBook().then(b => {
    if (mode !== was || seat?.id !== place || (!seat && pos.distanceTo(spot) > 1) || covered()) return;
    keys.clear(); route = null;
    b.open(from);
  }, () => toast('The stories could not be fetched.')).finally(() => { clearTimeout(bookSlow); bookSlow = 0; });
}
// Seated, how to get up stays on the screen (the piano has its own way out), and what BH-22 offers by the fire comes
// beside it, never in its place.
function offerStory() {
  const seated = mode === 'sit' && !book?.isOpen, it = seated ? creatures.storyOffer() : null, chip = $('story');
  if (chip.hidden === !!it) { chip.hidden = !it; if (it) chip.textContent = it.label; }
  const up = $('up'), way = mode === 'gaze' ? 'Back' : 'Stand';
  up.classList.toggle('on', mode === 'gaze' || (seated && seat.id !== 'piano'));
  if (up.lastChild.nodeValue !== way) up.lastChild.nodeValue = way;
  if (coarse || (mode !== 'sit' && mode !== 'rising')) return;
  if (it && $('prompt').lastChild.nodeValue !== it.label) { $('prompt').lastChild.nodeValue = it.label; prompt.measure(); }
  $('prompt').classList.toggle('on', !!it);
  if (it) prompt.place(it);
}
// The about page, whose opening earns one, and the games cover the lane, so their cards wait until I am back in the house.
const heldAch = [];
// What a run or the saber unlocks is told once I am back in the house, where I can go and wear it.
const UNLOCK_SAY = { kit: ['The keeper kit', 'wear'], gold: ['The gold colorway', 'wear'], visor: ['The red visor', 'wear'], vault: ['The secret room', 'Its door is at the range'] };
let toldUnlocks = new Set(progress.unlocked()), unlockQueue = [];
function noteUnlocks() {
  for (const u of progress.unlocked()) if (!toldUnlocks.has(u) && UNLOCK_SAY[u]) { toldUnlocks.add(u); unlockQueue.push(u); }
}
function tellUnlocks() {
  for (const u of unlockQueue) {
    const [title, how] = UNLOCK_SAY[u];
    notes.push({ kind: 'unl', title, sub: how === 'wear' ? (coarse ? 'Wear it in the wardrobe' : 'Wear it in the wardrobe · O') : how });
  }
  unlockQueue = [];
}

built(0.75); await pause();
// ---------- the range, the telescope and the piano ----------
const UNLOCK_NAMES = { kit: 'the keeper kit', gold: 'the gold colorway', visor: 'the red visor', vault: 'the secret room' };
const range = makeRange({
  engine, camera, meta, canvas, coarse, sfx: audio.sfx, music: audio.runMusic, progress, player: () => pos,
  // The sleeves in the hand are the hoodie I am wearing.
  look: () => { const c = wornColours(me.look); return { M_Hoodie: hexOf(c.hoodie), M_Hoodie_Rib: hexOf(c.rib) }; },
  // My watch on the right wrist in the hand, as on my body.
  watch: () => me.watchKit(),
  // A star earns the achievement; what a run unlocks shows up on the unlock stands and in the wardrobe at once.
  onResult: (res, got) => {
    if (res.stars > 0) earn('range');
    world.showUnlocks(progress.unlocked()); screens.showUnlocks(progress.unlocked()); wardrobe.render(); noteUnlocks();
    return got.unlocks.map(u => UNLOCK_NAMES[u]);
  },
  // Its rooms are drawn while I am in them or the bookcase door stands open.
  visible: () => pos.z > 0.05 || (world.doors.secret?.k || 0) > 0.002,
  onReady: room => { walkable.push(room.group); things.items.push(...range.spots, ...range.wall.spots); },
  // Back to walking, at the line, with the camera behind me.
  onExit: ({ at, look }) => { mode = 'walk'; pos.copy(at); vel.set(0, 0, 0); [facing, yaw, pitch] = look || [0, Math.PI, 0.2]; prevFacing = facing; lastLook = performance.now(); me.root.visible = true; me.root.position.copy(pos); phys?.place(pos); physAt.copy(pos); },
});
const scope = makeTelescope(scene, camera, meta, {
  sky: out3d?.deathStar, outside: out3d, renderer, coarse, canvas,
  onSpot: () => { toast('That is no moon.'); earn('telescope'); },
  onExit: () => { mode = 'walk'; me.root.visible = true; },
});
// The piano lamp that warms while it plays and the sheet music that turns its pages.
const pianoLamp = makePianoLamp({ scene, bulb: world.pianoParts.lamp });
const sheetMusic = makeSheetMusic({ scene, meta, sheet: world.pianoParts.sheet, texture: screens.textures.sheet, leaf: screens.textures.sheet_leaf });
const grand = makeGrand({ scene, meta, pictures: ['grand_room', 'grand_glass', 'grand_wood', 'tank_wood'].map(picture), lamps: { get value() { return lights.uniforms.room.value; } }, kept: { get value() { return lights.kept; } }, tube: world.pianoParts.lamp, day: () => out3d?.light.dayK ?? 0, plain: () => (TIERS[tierName]?.samples ? 0 : tierName === 'low' ? 1 : 2) });
const pianoLights = makePianoLights({ scene, meta, grand }), pianoView = makePianoView({ meta, camera });
const pianoMode = makePianoMode(audio.piano, { onExit: ({ keep }) => stand(keep), onPlay: () => earn('piano'), onSilent: () => toast('Turn the sound on (top right) to hear a song.'), onLearned: title => toast(`You played ${title} all the way through.`), toast, store,
  panels: () => panels, lights: pianoLights, coarse, soundOn: () => sound.on, host: document.querySelector('.hud'), params, room: () => { engine.render(0); return canvas; } });
window.__piano = { grand, lamp: pianoLamp, sheet: sheetMusic, lights: pianoLights, mode: pianoMode };
const panels = makePanels(store);
const fleet = makeFleet(scene, meta);
const persia = makePersia(scene, { feast: persiaAt.feast, card: meta.points.cylinder_card, day: () => out3d?.light.dayK ?? 0, lamps: () => lights.uniforms.room, renderer, camera }); window.__persia = persia;
const setOutNard = () => nard.load({ small: coarse || tierName === 'low' });
const printer = makePrinter({ scene, meta, parts: world.printParts, store, b2t, renderer, coarse });
const rubik = meta.points.rubik ? makeRubik(scene, b2t(...meta.points.rubik)) : null;
const aria = makeAria(scene, meta);
const shah = makeShahnameh(scene, meta);
const hello = makeHello(scene, { day: () => out3d?.light.dayK ?? 0 }); window.__hello = hello;
const tvMatch = meta.screens.tv ? makeTvMatch({ texture: screens.textures.tv, at: b2t(...meta.screens.tv.center).toArray(), normal: [1, 0, 0], fps: () => (tierName === 'high' || tierName === 'ultra' ? 30 : tierName === 'low' ? 5 : 15), head: () => me.head }) : null;
// The range is fetched behind the scenes, with no click: as soon as I head for the library, where its door is, or
// (on a computer) once the house has been open for a quiet while. A phone only fetches it on the way there.
let rangeAsked = false, rangeTries = 0, rangeRetryAt = 0;
// A fetch that fails is tried again only after a wait, and three times at most: standing in the library with no
// connection must not ask over and over.
const rangeFailed = e => { rangeAsked = false; rangeRetryAt = performance.now() + 20000; console.warn('[loft] the range could not be fetched', e); };
function askRange() {
  if (rangeAsked || rangeTries >= 3 || performance.now() < rangeRetryAt) return;
  rangeAsked = true; rangeTries++;
  range.load().catch(rangeFailed);
}
function rangeLater() { if (!coarse) setTimeout(askRange, 12000); }
const bookcase = b2t(meta.doors.find(d => d.id === 'secret')?.at[0] ?? 8.1, 0, 0);
// bench: from the gunsmith's bench in the loadout room, straight to it and back here after, facing as before.
function enterRange(bench = false) {
  if (mode !== 'walk' || !range.enter(bench ? { bench: true, at: pos, look: [facing, yaw, pitch] } : undefined)) return;
  wardrobe.hide();
  mode = 'range'; route = null; keys.clear();
  me.root.visible = false; $('prompt').classList.remove('on');
}
// Penalties at the mini goal, BH-22 in goal.
makeGoalNet(scene, meta);
// Its line says each kick and the result, so they go to screen readers only, not to the lane as well.
const pens = makePenalties(scene, meta, { camera, creatures, sfx: audio.sfx, toast, say: text => { $('toast').textContent = text; }, onGoal: () => { earn('goal'); world.goal(performance.now() / 1000); }, onExit: () => { mode = 'walk'; me.root.visible = true; } });
function enterPens() {
  if (mode !== 'walk' || !pens) return;
  wardrobe.hide();
  mode = 'pens'; route = null; keys.clear();
  me.root.visible = false; $('prompt').classList.remove('on');
  pens.enter();
}
built(0.8); await pause();
const knightReady = await readyKnight(renderer);
// The knight in the glass case, and his saber in my hand.
const knight = makeKnight(scene, meta, [scene], { renderer });
knightReady();
built(0.9); await pause();
// What shines in the reading corner and on the front door, the doorway's grain, and the soft edges of the corner's things.
const shine = makeShine({ scene, pictures: ['corner_room', 'corner_glass', 'corner_wood'].map(picture), at: meta.shine, bulb: b2t(...meta.shine.bulb), day: () => out3d?.light.dayK ?? 0, plain: () => (TIERS[tierName]?.samples ? 0 : tierName === 'low' ? 1 : 2) });
for (const n of ['reading_baked', 'library_baked', 'library_pieces_baked', 'jade_baked']) { shine.dress(scene.getObjectByName(n)); await pause(); }
for (const n of ['front_door_baked', 'library_grain', 'secret_door_baked', 'secret_door_grain', 'secret_book']) shine.dress(scene.getObjectByName(n));
await pause();
// The light switch by the front door; the knight's glass case keeps its own light, and so do the reading lamp and the piano's, which lights its pages.
const lights = makeLights(scene, world, { sfx: audio.sfx, skip: [knight?.root], stays: { at: meta.reading_lamp, own: { reading: picture('lamp_reading'), jade: picture('lamp_jade'), grand: picture('lamp_grand') }, round: picture('lamp_round'), near: pianoLamp.at && { at: pianoLamp.at, of: sheetMusic.mats } } }); window.__lights = lights;
widenLightLines(scene, o => lights.adopt(o));
lightDownlights(scene, meta.downlights, lights.uniforms.bulb);
// The shell's floors, walls, ceilings and glass finished over their baked light, on top of the light switch's change.
const finish = makeShellFinish({ scene, renderer, coarse, adopt: o => lights.adopt(o) }); window.__finish = finish;
const pishiCam = makePishiCam({ renderer, scene, screen: scene.getObjectByName('screen_pishi'), texture: screens.textures.pishi, pishi: creatures.pishi, me, coarse }); window.__pishiCam = pishiCam;
// The railing's stars, calm from afar: their flat picture is made with what is set out last.
const railStars = makeRailStars({ scene, renderer, runs: meta.railing }); window.__railStars = railStars;
const rugs = makeRugs({ scene, house: meta, lamps: lights.uniforms.room, day: () => out3d?.light.dayK ?? 0, renderer, coarse }); window.__rugs = rugs;
const sunbeams = makeSunbeams({ scene, renderer, camera, sky: out3d, weather: () => (outside.known ? outside.weather : null), lamps: lights.uniforms.room, quality: () => tierName }); window.__sunbeams = sunbeams;
const saber = makeSaber({ engine, camera, canvas, coarse, knight, meta, audio: audio.saber, store, progress, onExit: () => { mode = 'walk'; me.root.visible = true; },
  onUnlock: () => { world.showUnlocks(progress.unlocked()); screens.showUnlocks(progress.unlocked()); wardrobe.render(); noteUnlocks(); } });
const saberEye = new THREE.Vector3();
window.__saber = saber;
if (saber) { const vi = meta.interact.find(i => i.id === 'vader'); if (vi) vi.label = 'Take the saber'; }
function enterSaber() {
  if (mode !== 'walk' || !saber?.enter()) return;
  wardrobe.hide();
  mode = 'saber'; route = null; keys.clear();
  me.root.visible = false; $('prompt').classList.remove('on');
}
function enterScope() {
  if (mode !== 'walk') return;
  wardrobe.hide();
  mode = 'scope'; route = null; keys.clear();
  me.root.visible = false; $('prompt').classList.remove('on');
  scope.enter();
}
// The printer's screen: the camera leans in to the printer and the screen docks beside it.
function enterPrinter() {
  if (mode !== 'walk' || !printer) return;
  wardrobe.hide();
  mode = 'printer'; route = null; keys.clear();
  me.root.visible = false; $('prompt').classList.remove('on');
  panels.printer(printer, { onClose: () => { if (mode === 'printer') { mode = 'walk'; me.root.visible = true; } } });
}
// The crate plays my four records in turn, then switches off.
let recAt = -1;
function playRecord() {
  const recs = audio.music.records;
  if (!sound.on) { toast('Turn the sound on (top right) to play a record.'); return; }
  recAt++;
  if (recAt >= recs.length) { recAt = -1; audio.music.stop(); world.setRecord(false); toast('Record off.'); return; }
  if (audio.music.play(recs[recAt].id)) { world.setRecord(true); earn('record'); toast(`Now playing: ${recs[recAt].title}. ${recs[recAt].mood}.`); }
}
world.listen(audio.music, () => (sound.on ? audio.musicLevel() : 0));

// ---------- the terminal at the desk: commands beyond the built-in ones ----------
screens.command('achievements', say => {
  const got = progress.list();
  say(`${got.length} of ${Object.keys(ACHIEVEMENTS).length} achievements`, ...got.slice(-8).map(a => '  ' + a.title));
});
screens.command('hood', say => { me.toggleHood(); say(me.hoodUp ? 'hood up.' : 'hood down.'); });
screens.command('deploy', say => deskBits.deploy(say));
screens.command('scene', (say, arg) => {
  if (!world.scene(arg)) return say('scenes: ' + world.scenes.join('  '));
  say(`lights: ${arg}`, ...(arg === 'visualizer' && !(sound.on && audio.music.current) ? ['play a record and it moves with the music.'] : []));
});
screens.command('lights', (say, arg) => { const r = lightsCommand(arg, lights.on); if (r.set !== null) lights.set(r.set); say(...r.lines); });
screens.command('coolant', (say, arg) => say(world.coolant(arg) ? `coolant: ${arg}` : 'coolant colors: teal  purple  red  gold  white'));
screens.command('fan', say => say(deskBits.toggleFan(performance.now() / 1000) ? 'fan on.' : 'fan off.'));
screens.command('print', (say, arg) => {
  const r = printer?.ask(arg);
  say(...(r ? [r.toLowerCase()] : ['print <model>: rocket  pishi  bh22  knight  car  duck  skull  dino', '  any other word prints on a keychain, and the printer has more', '  then: taller  wider  twist  spikier  more points  or a color']));
});
screens.command('music', (say, arg) => {
  const recs = audio.music.records;
  if (arg === 'off') { audio.music.stop(); world.setRecord(false); say('music off.'); return; }
  const r = recs.find(x => arg && (x.id === arg || x.title.toLowerCase().includes(arg)));
  if (!r) { say('records: ' + recs.map(x => x.id).join('  '), 'music <name>  or  music off'); return; }
  if (!sound.on) { say('sound is off. turn it on at the top right.'); return; }
  audio.music.play(r.id); world.setRecord(true); earn('record'); say(`now playing: ${r.title}`);
});
const story = say => { say('rolling my story.'); playFilm(); };
screens.command('story', story);
screens.command('film', story, true);
addEventListener('loft:cmd', e => {
  if (e.detail.cmd !== 'whoami' || me.mosaicUnlocked) return;
  me.unlockMosaic();
  earn('whoami');
  e.detail.say('achievement unlocked: the real you.', 'press H (or the head button) to wear it.');
});

// ---------- state ----------
const pos = b2t(...meta.points.spawn);
// The about board's flaps turn only while I am near enough to see them, so its redraws cost nothing elsewhere.
const aboutAt = (() => { const a = meta.interact.find(t => t.id === 'about'); return a ? b2t(...a.at) : null; })();
function awakeFor(key) { return key === 'about' && !!aboutAt && pos.distanceTo(aboutAt) < 8; }
const vel = new THREE.Vector3();
const physAt = pos.clone(), lastSafe = pos.clone();
// A spot from the house's data, on what is underfoot there (a rug's top).
const standAt = at => { const p = b2t(...at); return p.setY(col.groundAt(p.x, p.z, p.y)); };
const deskUse = standAt(meta.points.desk_use), chair = b2t(...meta.points.chair);
const camLook = new THREE.Vector3();
const keys = new Set();
const LOOKS = meta.looks.map(p => b2t(...p));
// ?idle=<name> plays one of my idle movements over and over, seen from the front; &slow=4 slows it down, &close comes near.
// &with=jessi: she is the one I stroke, not Pishi.
const idle = window.__idle = makeIdle(me, { pin: { id: params.get('idle'), slow: +params.get('slow') || 1, who: params.get('with') === 'jessi' ? 'jessi' : 'pishi' }, deeds: { stroke() { const { who = null } = idle.pinned || {}; if (who) creatures.bring(who); return creatures.stroke(who); } } }), idleHere = idlePlaces({ meta, me, creatures, audio, looks: LOOKS });
const SPOTS = Object.fromEntries(Object.entries(meta.spots).map(([k, p]) => [k, standAt(p)]));
let vy = 0, grounded = true, facing = meta.spawn?.facing ?? Math.PI / 2, mode = 'walk', near = null, seat = null, airT = 0, idleT = 0, lean = 0, prevFacing = facing, leap = false;
let crouchHeld = false, lastCrouchTap = 0, rollT = 0, showStats = params.has('stats');
const LAND_ON_THE_RUN = 0.3;
let yaw = meta.spawn?.yaw ?? 0, pitch = meta.spawn?.pitch ?? 0.3, dist = coarse ? 4.3 : 3.3, dragging = null, lastLook = 0;
// ?at=x,y starts me there instead, facing south (the library's wall), to try things out.
{ const at = (params.get('at') || '').split(',').map(Number); if (at.length === 2 && at.every(Number.isFinite)) { pos.copy(standAt([...at, 0])); facing = prevFacing = 0; yaw = Math.PI; pitch = 0.12; } }
// Where click-to-walk is heading: the waypoints still to reach, and what to do on arrival.
let route = null;
const things = makeInteract(meta.interact || []);
// A holiday's table is spoken of once it stands there, and never when its file does not come.
const feastSpot = persia.feast && things.items.splice(things.items.findIndex(i => i.id === persia.feast), 1)[0];
persia.feastReady.then(() => things.items.push(feastSpot));
things.items.push(...shah.spots);
things.items.push(...hello.spots);
const keeper = makeKeeper(scene, meta, { coarse, creatures }); window.__keeper = keeper;
things.items.push(...lights.spots);
await settle();
const spots = makeSpots({ scene, meta, panels, desktop: screens.desktop, adopt: o => lights.adopt(o), renderer, coarse }); things.items.push(...spots.items);
const umbrella = makeUmbrella(scene, { outside, adopt: o => lights.adopt(o) }); window.__umbrella = umbrella;
const aquarium = makeAquarium(scene); window.__aquarium = aquarium;
// What the residents need to know about me each frame. `room`: where I am, then the way I am about to be moved; BH-22 keeps
// out of all of it (see giveway.js).
const room = [pos], going = new THREE.Vector3(), bot = creatures.bh22.pos, solidBot = () => (creatures.bh22.here ? bot : GONE);
const makeRoom = (...ways) => { room.length = 1; room.push(...ways.flat()); };
const herHead = new THREE.Vector3(); let petted = creatures.pishi;
const cctx = { player: pos, mode: 'walk', facing, stand: null, seated: false, seat: null, free: false, room, going, head: new THREE.Vector3() };
me.root.position.copy(pos);
me.root.rotation.set(0, facing, 0);
phys?.place(pos);
// The DEPLOY button and the desk fan; the pets' treat jar.
await settle();
const deskBits = makeDeskBits({ scene, meta, world, screens, creatures, groundAt: col.groundAt, onDeploy: () => { audio.sfx.deploy(); earn('deploy'); } });
const jar = makeTreatJar(scene, { creatures, sfx: audio.sfx });
const lantern = makeLantern(scene, { force: params.get('holiday') }); window.__lantern = lantern;
const hearth = makeHearth(scene, meta.fire); window.__hearth = hearth;
const holo = makeHoloBoard(scene, renderer, { disc: world.holoDisc, light: coarse, calm: matchMedia('(prefers-reduced-motion: reduce)').matches });
engine.onTier(name => holo.setLight(name === 'low'));
engine.onTier(name => blendsOnScreen(name === 'low'));
window.__holo = holo;
things.items.push(deskBits.spot, jar.spot); window.__desk = deskBits; window.__jar = jar;

const followPose = makeFollowCam(col, meta.regions);
const follow = () => followPose(pos, yaw, pitch, dist, me.crouchK, petView.loose), petView = makePetView(makePetLook(followPose, col, makeCollision({ ...meta, colliders: sightBoxes(meta) })));
const desk = makeDesk({ camera, me, meta, coarse, follow });
const gaze = makeGaze({ camera, me, follow, coarse, meta });
const deskHands = makeDeskHands({ scene, world, me, renderer, camera, lamp: () => lights.k, playing: () => { const g = screens.desktop.games.playing; return !!(g && !g.paused && !g.done); } }); window.__deskHands = deskHands;
window.__deskMouse = makeDeskMouse({ scene, world });
// The computer's desktop, laid over the monitor while I sit at it.
const deskView = makeDesktopView({ camera, meta, screens, act: deskAct, coarse, sfx: audio.sfx, tapTerminal: () => { if (coarse) $('cmd').focus(); } });
const deskCtx = () => ({ records: audio.music.records, playing: audio.music.current, sound: sound.shownOn, quality: autoTier ? 'auto' : tierName, hood: me.hoodUp,
  scenes: world.scenes, scene: world.sceneName, coolant: world.coolantName, projects: meta.projects });
let deskCtxKey = '', deskCtxAt = 0;
function refreshDeskCtx() {
  const c = deskCtx(), k = JSON.stringify({ ...c, records: c.records.length });
  if (k !== deskCtxKey) { deskCtxKey = k; screens.desktop.setCtx(c); }
}
function deskAct({ kind, arg }) {
  if (kind === 'link' && /^https:\/\//.test(arg)) open(arg, '_blank', 'noopener,noreferrer');
  else if (kind === 'music') {
    if (arg === 'off') { audio.music.stop(); world.setRecord(false); }
    else if (!sound.on) toast('Turn the sound on to play a record.');
    else if (audio.music.play(arg)) { world.setRecord(true); earn('record'); }
  } else if (kind === 'sound') { if (sound.shownOn !== (arg === 'on')) $('snd').click(); }
  else if (kind === 'quality') setQuality(arg);
  else if (kind === 'hood') { if (me.hoodUp !== (arg === 'up')) me.toggleHood(); }
  else if (kind === 'scene') world.scene(arg);
  else if (kind === 'coolant') world.coolant(arg);
  refreshDeskCtx();
}

function useDesk() {
  if (mode !== 'walk') return;
  wardrobe.hide();
  mode = 'desk';
  route = null;
  makeRoom(deskUse);
  sound.chair();
  me.playOnce('Sitting_Enter', true);
  me.root.position.copy(chair);
  me.root.rotation.set(0, Math.PI / 2, 0);
  // Held to its last frame, then the seated loop takes over from there: cut short, the body jumped mid glide.
  setTimeout(() => { if (mode === 'desk') me.holdPose('Sitting_Idle_Loop'); }, me.acts.Sitting_Enter.getClip().duration * 1000);
  desk.enter(camera.position, camLook);
  $('prompt').classList.remove('on');
  screens.focusTerminal(true);
  document.body.classList.add('at-desk');
  $('use').textContent = 'Back';
}
function leaveDesk() {
  if (mode !== 'desk') return;
  mode = 'leaving';
  screens.focusTerminal(false);
  document.body.classList.remove('at-desk');
  $('cmd').blur();
  me.playOnce('Sitting_Exit');
  desk.leave(camera.position, camLook, () => { mode = 'walk'; makeRoom(); pos.copy(deskUse); me.root.position.copy(pos); phys?.place(pos); physAt.copy(pos); me.endOneShot(); });
  $('use').textContent = 'Use';
}

// ---------- sitting down anywhere there is a seat ----------
// Each seat has a sitting style (blender/lib/sitposes.py), built for that seat's height. The character turns its back
// to the seat and sits back so its hips land on the seat's spot: its origin goes where the style's hip offset puts it,
// which leaves the feet on the floor. The library's own chair sit is the fallback for a seat without a style.
const CHAIR_HIP = [0.003, 0.337, 0.584], SIT_TIME = 1.0, UP = new THREE.Vector3(0, 1, 0);
let sitMove = null, yawGoal = null;
function seatPlace(it) {
  const fam = it.kind && sitInfo?.families?.[it.kind];
  const face = headingToFacing(it.face), h = fam ? fam.hip : CHAIR_HIP, s = sitInfo?.scale || 0.9;
  // Blender's character axes (x, y back, z up) are three's (x, z up, -y).
  const off = new THREE.Vector3(h[0] * s, h[2] * s, -h[1] * s).applyAxisAngle(UP, face);
  return { root: b2t(...it.seat).sub(off), face, down: fam?.way ? SIT_WAY : SIT_BACK, path: fam?.path, secs: fam?.secs, clips: fam ? [`Sit_${it.kind}_Enter`, `Sit_${it.kind}_Loop`, `Sit_${it.kind}_Exit`] : ['Sitting_Enter', 'Sitting_Idle_Loop', 'Sitting_Exit'] };
}
// A seat with a path of its own is come to from where that begins, turned the way I will sit. E on the way there, or on the path,
// and I am in it in no time.
function comeTo(it, face) {
  const to = standAt(it.at), begin = () => sit(it, true), how = { face, seat: it.id }, turn = () => { route = { points: [], then: begin, how }; };
  if (route?.how.seat === it.id) { route = null; walkToken++; sit(it, true); sitMove.fast = true; } else if (Math.hypot(pos.x - to.x, pos.z - to.z) < 0.12) { walkToken++; turn(); } else walkTo(to, begin, turn, how);
}
function sit(it, there = false) {
  if (mode !== 'walk') return;
  const place = seatPlace(it);
  if (place.path && !there) return comeTo(it, place.face);
  mode = 'sit'; seat = { ...it, ...place }; route = null; vel.set(0, 0, 0);
  makeRoom(along(pos, place.root), along(place.root, b2t(...it.at)));
  const move = sitMove = { clip: place.clips[0], from: pos.clone(), to: place.root, f0: facing, f1: place.face, t: 0, by: place.down, path: place.path, secs: place.secs, then: () => {
    if (mode !== 'sit') return;
    // Sat down, the way I came in is free again; only the way out is kept.
    makeRoom(along(place.root, b2t(...it.at)));
    me.holdPose(place.clips[1]);
    $('use').textContent = 'Stand';
    if (it.id === 'read_chair') openBook('chair');
    if (it.id === 'piano' && !move.thenStand) { wardrobe.hide(); pianoMode.enter(); }
  } };
  // The camera swings round to a three-quarter front view, so I can see myself sit, whichever way the seat faces.
  // At the piano that is from behind, or the piano would be in the way.
  const off = place.path ? 2 : 0.85, sideA = place.face + off, sideB = place.face - off, gap = a => Math.abs(Math.atan2(Math.sin(a - yaw), Math.cos(a - yaw)));
  yawGoal = gap(sideA) < gap(sideB) ? sideA : sideB;
  $('prompt').classList.remove('on');
  $('use').textContent = place.path ? 'Skip' : 'Stand';
  earn('seat');
}
// `keep`: the song at the piano is left playing.
function stand(keep = false) {
  // Asked to stand while still sitting down: finish sitting, then stand straight back up.
  if (mode === 'sit' && sitMove) { sitMove.thenStand = sitMove.fast = true; sitMove.keep = keep; return; }
  if (mode !== 'sit') return;
  pianoMode.exit(keep);
  mode = 'rising';
  // Up first, then a step back out to where I stood, clear of the seat.
  sitMove = { clip: seat.clips[2], from: pos.clone(), to: standAt(seat.at), f0: facing, f1: facing, t: 0, by: STAND_UP, path: seat.path, secs: seat.secs && seat.secs * UP_IN, up: true, then: () => {
    mode = 'walk'; seat = null; makeRoom(); me.endOneShot(); phys?.place(pos); physAt.copy(pos); $('use').textContent = 'Use';
  } };
}
// Brings the camera round me by itself, toward `to`, no faster than `most` (radians a second).
function swing(to, dt, most = Infinity) { yaw += THREE.MathUtils.clamp(wrap(to - yaw) * 3, -most, most) * dt; lastLook = performance.now(); }
// Asked again on the way down to a seat or up from it: the rest of that way in no time. False when there is none, or it is done already.
const hurry = () => !!sitMove?.path && !sitMove.fast && (sitMove.fast = true);
// Moves the character through a sit or a stand, turning and gliding as pure/sitway.js says. BH-22 in the way rolls out of it first.
const BOT_WAIT = 3;
function tickSit(dt) {
  const m = sitMove;
  if (!m) return;
  if (yawGoal !== null) swing(yawGoal, dt);
  if (m.clip) {
    if (creatures.inMyWay && (m.held = (m.held || 0) + dt) < BOT_WAIT) return;
    me.playOnce(m.clip, true);
    m.clip = null;
  }
  m.t = Math.min(1, m.t + (dt * (m.path && m.fast ? HURRY : 1)) / (m.secs || SIT_TIME));
  const { gone, turned } = moved(m.by, m.t);
  if (m.path) {
    const [out, ahead, pulled] = onPath(m.path, m.up ? 1 - m.t : m.t);
    // Where I came to a stop is a hand off where the path begins: that goes in the first steps.
    pos.set(out, 0, ahead).applyAxisAngle(UP, m.f1).add(m.up ? m.from : m.to);
    if (!m.up) pos.addScaledVector(m.off ||= m.from.clone().sub(pos), 1 - moved(m.by, Math.min(1, m.t * 2)).gone);
    me.setOnce(m.t); grand.pulled = pulled;
  } else pos.lerpVectors(m.from, m.to, gone);
  let d = m.f1 - m.f0; d = Math.atan2(Math.sin(d), Math.cos(d));
  facing = prevFacing = m.f0 + d * turned;
  me.root.position.copy(pos);
  me.root.rotation.set(0, facing, 0);
  if (m.t >= 1) { sitMove = null; yawGoal = null; m.then(); if (m.thenStand) stand(m.keep); }
}

// ---------- a piece up close: the painting on the mezzanine and the library's six ----------
// I walk to where it is looked at from and turn to it while the camera comes round behind me, then the camera glides
// past me to it (gaze.js). What there is to say about it comes once the camera is back with me.
// Seen from my place it is straight ahead of a camera turned to FRONT.
const FRONT = Math.PI;
let cameFrom = 0;
const toGaze = () => mode === 'walk' && route?.how.face !== undefined && !route.how.seat;
let gazeWords = null;
function lookClose(id) {
  if (toGaze()) return leaveGaze();
  if (rollT > 0) return;
  gaze.pick(id);
  // The last piece's words are not this one's.
  notes.drop(gazeWords);
  wardrobe.hide();
  if (dressCam) { ({ yaw, pitch, dist } = dressCam.to); dressCam = null; }
  cameFrom = yaw; keys.clear();
  const { at, face } = gaze.stand(), to = standAt(at), turn = () => { route = { points: [], then: enterGaze, how: { face } }; };
  if (Math.hypot(pos.x - to.x, pos.z - to.z) < 0.25) { walkToken++; turn(); } else walkTo(to, enterGaze, turn, { face });
}
function enterGaze() {
  wardrobe.hide();
  mode = 'gaze'; vel.set(0, 0, 0); yaw = FRONT;
  gaze.enter(camera.position, camLook);
  $('use').textContent = 'Back'; $('prompt').classList.remove('on');
}
// By a movement key I walk off at once, the way the painting is seen; otherwise the camera goes back to where it was.
function leaveGaze(moving = false) {
  if (mode !== 'gaze') { route = null; walkToken++; return; }
  mode = 'walk'; lastLook = performance.now();
  if (!moving) yaw = cameFrom;
  $('use').textContent = 'Use'; $('prompt').classList.remove('on');
  gaze.leave(camera.position, camLook, () => { gazeWords = notes.push(persia.poke(gaze.id)); });
}

// ---------- things you walk up to and press E on ----------
const SAY = {
  board: 'The glass board: what I am building next.',
  vader: 'Lord Vader in his glass cube, saber up.',
  crate: 'My playlists go in this crate once Spotify is connected.',
  albums: 'Album art from my top tracks, once Spotify is connected.',
  tea: 'Fresh tea from the samovar.',
  resume: 'My resume.',
  secret_room: 'Locked. Three stars on every stage of the range, on Hard, opens it.',
  loadout: 'The gun wall. More guns hang here as you earn stars at the line.',
  claude: 'A tribute to Claude, who helped me bring this idea to life.',
  wall: 'The weather and this month, holidays circled.',
  trophies: 'The trophy shelf.',
  collection: 'The collection case.',
  unlocks: 'Win these at the range: the keeper kit for a star on Walkers, the gold colorway for three stars on any stage, the red visor for three stars on every stage on Hard or ten saber blocks in a row.',
  mirror: 'Looking good.',
};
// The arcade, the mini goal and the console all play the shootout; the boards play their own games.
const GAME_AT = { arcade: 'arcade', holochess: 'holochess', backgammon: 'backgammon' };
const GAME_WIN = { striker: 'striker', holochess: 'chess', backgammon: 'backgammon' };
// A game played on a table in the room (backgammon on the balcony) is played on the house's own table (`set`) and drawn by the
// house itself: the camera goes from where it is (`eye`) to the table, me out of the picture, and the house lives on until
// it is there; then its last picture is held behind the game, with no darkened corners. The camera goes back where it was
// when the game closes.
const gameRoom = (() => {
  let was = null, visit = null;
  return {
    renderer, camera, canvas: renderer.domElement, sharpen: engine.sharpen, set: setOutNard,
    eye: () => ({ position: camera.position.toArray(), quaternion: camera.quaternion.toArray(), fov: camera.fov }),
    // From here on `v` says where the camera is (`pose`: null while the house is to hold still) and draws over the house's
    // picture (`over`), each once a frame.
    lead(v) {
      visit = v;
      was = { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov, seen: me.root.visible };
      me.root.visible = false;
    },
    pose: (now, wiped) => visit?.pose(now, wiped) || null,
    over: now => visit?.over(now),
    look({ position, quaternion, fov, offset, dark }) {
      camera.position.fromArray(position); camera.quaternion.fromArray(quaternion);
      camera.fov = fov; camera.aspect = innerWidth / innerHeight;
      camera.setViewOffset(innerWidth, innerHeight, offset[0], offset[1], innerWidth, innerHeight);
      camera.updateMatrixWorld();
      engine.finish(dark);
    },
    free() {
      if (!was) return;
      camera.position.copy(was.p); camera.quaternion.copy(was.q); camera.fov = was.fov;
      camera.clearViewOffset(); camera.updateMatrixWorld();
      me.root.visible = was.seen; was = visit = null;
      engine.finish(1); engine.sharpen(null);
    },
  };
})();
function playGame(name) {
  wardrobe.hide();
  keys.clear(); route = null;
  restJudge();
  openGame(name, {
    onClose: restJudge, sound, toggleSound: () => sound.toggle(), room: gameRoom,
    onEvent: (type, d) => {
      if (type === 'win' && GAME_WIN[d.game]) { earn(GAME_WIN[d.game]); creatures.feel('happy'); }
      if (type === 'goal' && d.by === 'you') { earn('goal'); world.goal(performance.now() / 1000); if (!hasOwnSound(d.game)) audio.sfx.goalHorn(); creatures.feel('happy'); }
    },
  });
}
let petCrouch = 0, knelt = null;
function act(it, close = false) {
  if (!it) return;
  if (it.id === 'desk') return useDesk();
  if (it.seat) return sit(it);
  const at = b2t(...(it.at || [0, 0, 0]));
  if (it.id === 'secret') {
    // The range behind it arrives a moment after the house; the bookcase waits for it.
    if (!range.built) return toast('This copy of the house is out of date. Reload the page, then pull the book again.');
    if (!range.ready) { rangeAsked = true; range.load(true).then(() => { if (!world.doors.secret.open) act(it); }, e => { rangeFailed(e); toast('The range could not be fetched.'); }); return toast('One moment.'); }
    const from = world.doors.secret.t, d = world.toggleDoor('secret');
    audio.sfx.door('bookcase', at, { open: d.open, from });
    Object.assign(it, bookcasePrompt(d.open));
    if (d.open) earn('secret');
    return toast(d.open ? 'The bookcase opens.' : 'The bookcase closes.');
  }
  if (it.id === 'wardrobe') { world.openWardrobe(performance.now() / 1000); audio.sfx.door('wardrobe', at); return wardrobe.show(); }
  if (it.id === 'holiday') return notes.push({ kind: 'msg', icon: 'day', ...dayCard(new Date(), params.get('holiday')) });
  if (gaze.has(it.id)) return lookClose(it.id);
  { const said = persia.poke(it.id); if (said) return toast(said); }
  if (it.id === 'bh22' || it.id === 'pishi' || it.id === 'jessi') {
    if (!close && creatures.beyond(it.id, pos)) return walkToPet(it.id, () => act(it, true));
    // A pet or a treat: I crouch down to them for a moment.
    const down = creatures.act(it.id, cctx);
    if (down?.crouch) petCrouch = performance.now() / 1000 + (down.secs || 2.4);
    return;
  }
  if (it.id === 'penalties') return enterPens();
  if (GAME_AT[it.id]) return playGame(GAME_AT[it.id]);
  if (it.id === 'records') return playRecord();
  if (it.id === 'deploy') return deskBits.press();
  if (it.id === 'treats') return toast(jar.shake());
  if (it.id === 'telescope') return enterScope();
  if (it.id === 'vader' && saber) return enterSaber();
  if (it.id === 'range') return enterRange();
  if (it.id === 'tea') { earn('tea'); audio.sfx.pour(at); }
  if (it.id === 'book') { earn('book'); return panels.book(); }
  if (it.id === 'about') { const title = progress.earn('about'); if (title) heldAch.push(title); return panels.about(); }
  if (it.id === 'guestbook' || it.id === 'mailbox') return panels[it.id]();
  if (it.id === 'printer' && printer) return enterPrinter();
  if (it.id === 'secret_room' && progress.unlocked().includes('vault')) { earn('vault'); return toast('The secret room is yours.'); }
  // The TV shows the live match: join it as striker or keeper, or watch the save of the week.
  if (it.id === 'tv') return playGame('tv');
  if (it.id === 'video0') return watch();
  if (it.id === 'rg_bench') return enterRange(true);
  { const said = lights.poke(it.id); if (said) return toast(said); }
  { const said = hello.poke(it.id); if (said) return toast(said); }
  if (PLAQUE_BY[it.id]) return readPlaque(it.id, PLAQUE_BY[it.id]);
  { const said = range.poke(it.id); if (said) return toast(said); }
  if (spots.act(it.id)) return;
  toast(SAY[it.id] || it.label);
}
// A plaque read up close on a brass card, its game one press away; the room holds still behind it.
const PLAQUE_BY = { plaque_chess: 'holochess', plaque_nard: 'backgammon' };
let plaqueOpen = false;
function readPlaque(id, game) {
  if (plaqueOpen) return;
  keys.clear(); route = null;
  plaqueOpen = true;
  restJudge();
  const it = things.items.find(i => i.id === game);
  import('./src/plaquecard.js').then(m => {
    if (!m.openPlaque(id, { label: it?.label, play: it && (() => act(it)), onClose: () => { plaqueOpen = false; restJudge(); } })) plaqueOpen = false;
  }, () => { plaqueOpen = false; toast(shah.read(id)); });
}
// The screening corner: pick one of my three films and watch it from the start. The room holds still while it is
// open, the wall's loops stop, and the house goes quiet while a film plays (a film starts muted if the house is).
const screening = makeScreening({ store, muted: () => !sound.on,
  onOpen: () => { wall.pause(); restJudge(); }, onClose: () => { wall.resume(); restJudge(); },
  onPlay: () => sound.hush(true), onStop: () => sound.hush(false) });
function watch() {
  if (film.playing || screening.isOpen) return;
  wardrobe.hide();
  keys.clear(); route = null;
  screening.open();
}
// My story over the room, from the TV or the computer. The house goes quiet and the screening wall pauses while it
// plays; with the house's sound switched off it starts muted.
function playFilm(muted = !sound.on) {
  if (film.playing) return Promise.resolve();
  wardrobe.hide();
  keys.clear(); route = null;
  wall.pause(); sound.hush(true);
  return film.open({ muted }).then(() => { sound.hush(false); wall.resume(); });
}

// ---------- input ----------
const MOVES = /^(Key[WASD]|Arrow)/;
addEventListener('keydown', e => {
  // A slider at the piano keeps only the keys that move it; the rest still play.
  const slider = e.target?.type === 'range' && mode === 'sit' && pianoMode.active && !/^(Arrow|Home|End|Page)/.test(e.key);
  if (e.target && (e.target.id === 'cmd' || (e.target.tagName === 'INPUT' && !slider) || e.target.tagName === 'TEXTAREA')) return;
  if (mode === 'desk') { if (e.key.length === 1 || e.key === 'Enter') sound.key(); return screens.terminalKey(e, () => leaveDesk()); }
  // A held key repeats; the action keys only count the first press, or holding E would sit, stand, sit.
  if (e.repeat && (e.code === 'Escape' || e.code === 'KeyE' || e.code === 'KeyO' || e.code === 'KeyH' || e.code === 'KeyG')) return;
  if (mode === 'range') { if (e.code === 'Escape') range.escape(); else if (range.key(e, true)) e.preventDefault(); return; }
  if (mode === 'pens') {
    if (e.code === 'Escape') pens.exit();
    // One kick per press: a held Space must not fire the next kick, or start a new round.
    else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) pens.shoot(); }
    else if (e.code === 'KeyE') pens.again();
    else keys.add(e.code);
    return;
  }
  if (mode === 'scope') {
    if (e.code === 'Escape' || e.code === 'KeyE') scope.exit();
    else if (!scope.key(e)) keys.add(e.code);
    if (e.code.startsWith('Arrow')) e.preventDefault();
    return;
  }
  if (mode === 'saber') { if (saber.key(e, true)) e.preventDefault(); return; }
  // At the painting, or on my way to it, any of these is the way out.
  if (mode === 'gaze' || toGaze()) {
    if (e.code === 'Space') e.preventDefault(); else if (!e.repeat) keys.add(e.code);
    if (!e.repeat && /^(Key[EWASD]|Arrow|Escape$|Space$)/.test(e.code)) leaveGaze(MOVES.test(e.code));
    return;
  }
  // At the piano the letter keys play it; Esc stands up. With a song left playing, P stops it from anywhere in the house.
  if (mode === 'sit' && pianoMode.active) {
    if (e.code === 'Escape') { stand(); return; }
    // A button reached with Tab is pressed by the browser.
    if (e.target?.tagName === 'BUTTON' && (e.key === 'Enter' || e.code === 'Space')) return;
    if (pianoMode.key(e)) { e.preventDefault(); return; }
  }
  if (e.code === 'Escape' && wardrobe.open) { wardrobe.hide(); return; }
  if (!e.repeat && e.code === 'KeyC' && mode === 'walk') {
    const now = performance.now();
    // Double tap C to roll; hold it to crouch. (Ctrl is avoided on purpose: Ctrl+W closes the tab.)
    if (now - lastCrouchTap < 300 && grounded && rollT <= 0) { rollT = 0.85; me.playOnce('Roll'); audio.feet.roll(pos); }
    lastCrouchTap = now;
  }
  keys.add(e.code);
  if (mode === 'sit' && e.code === 'KeyE' && creatures.storyOffer()) { openBook('fire'); return; }
  if (e.code === 'KeyE' && hurry()) return;
  if (mode === 'sit' && (e.code === 'KeyE' || e.code === 'Escape' || MOVES.test(e.code))) { stand(); return; }
  if (e.code === 'KeyE' && mode === 'walk' && near) act(near);
  if (e.code === 'KeyH' && mode === 'walk') me.nextHead();
  if (e.code === 'KeyG') me.toggleHood();
  if (e.code === 'KeyO') wardrobe.toggle();
  if (e.code === 'KeyP' && pianoMode.left) pianoMode.stopSong();
  if (e.code === 'KeyK' && !e.repeat && mode === 'walk') controls.toggle();
  if (e.code === 'Backquote') { showStats = !showStats; $('stats').style.display = showStats ? 'block' : 'none'; }
  // Pressed and let go within one long frame it is a jump all the same.
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat && mode === 'walk' && door.inside) leap = true; }
});
addEventListener('keyup', e => { keys.delete(e.code); pianoMode.keyup(e); if (mode === 'range') range.key(e, false); if (mode === 'saber') saber.key(e, false); });
addEventListener('blur', () => { keys.clear(); if (pianoMode.active) pianoMode.release(); });
canvas.addEventListener('pointerdown', e => {
  // At the firing line the range reads the mouse itself, and so does the saber.
  if (mode === 'range' || mode === 'saber') return;
  dragging = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0 }; canvas.setPointerCapture(e.pointerId);
  if (mode === 'pens') { aim(e); pens.aimAt(ray.ray); pens.shoot(); }
});
canvas.addEventListener('pointermove', e => {
  if (mode === 'pens' && e.pointerType === 'mouse') { aim(e); pens.aimAt(ray.ray); }
  if (!dragging || e.pointerId !== dragging.id) return;
  const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y;
  dragging.x = e.clientX; dragging.y = e.clientY; dragging.moved += Math.abs(dx) + Math.abs(dy);
  if (mode === 'desk' && desk.range) { desk.pan(dx); return; }
  if (mode === 'scope') { scope.drag(dx, dy); return; }
  if (mode !== 'walk' && mode !== 'sit' && mode !== 'rising') return;
  yaw -= dx * 0.005; pitch = Math.max(-0.15, Math.min(1.1, pitch + dy * 0.004)); lastLook = performance.now();
});
canvas.addEventListener('pointerup', e => {
  // Only the finger that started the drag counts, so a second finger never turns into a tap.
  if (!dragging || e.pointerId !== dragging.id) return;
  if (dragging.moved < 6 && mode === 'walk') tapMove(e);
  else if (dragging.moved < 6 && mode === 'sit') { aim(e); const who = creatures.hit(ray); if (who === 'bh22' && creatures.storyOffer()) openBook('fire'); else if (who === 'pishi' && creatures.hands?.lap) creatures.act('pishi', cctx); }
  // At the desk Aria answers a click on her, and Ferdowsi's note gives its line in English.
  else if (dragging.moved < 6 && mode === 'desk') { aim(e); if (aria?.hit(ray)) toast(aria.say()); else if (shah.noteHit(ray)) toast(shah.noteSay); }
  dragging = null;
});
canvas.addEventListener('pointercancel', e => { if (dragging && e.pointerId === dragging.id) dragging = null; });
canvas.addEventListener('wheel', e => {
  if (mode === 'scope') { scope.wheel(e.deltaY, e.deltaMode); return; }
  if (mode === 'gaze') return;
  dressCam = null;
  dist = Math.max(1.8, Math.min(6, dist * (1 + Math.sign(e.deltaY) * 0.08)));
}, { passive: true });
// Phones: a thumb stick in the corner walks me the way WASD does.
const joy = { x: 0, y: 0, id: null }, pushed = () => Math.hypot(joy.x, joy.y) > 0.18;
{
  const pad = $('joy'), nub = pad.firstElementChild;
  const move = e => {
    const r = pad.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    joy.x = x; joy.y = y; nub.style.transform = `translate(${x * 30}px, ${y * 30}px)`;
    if (mode === 'gaze' && pushed()) leaveGaze(true);
  };
  const end = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; nub.style.transform = ''; };
  pad.addEventListener('pointerdown', e => { joy.id = e.pointerId; pad.setPointerCapture(e.pointerId); move(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === joy.id) move(e); });
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
}

// Walk somewhere along a path round the furniture and up the stairs; `then` runs on arrival. `how.reach`: up to this near, not
// onto it; `how.who`: a pet, up to my hand on her; `how.face`: which way I stand there first. The path is planned off the main
// thread, so it starts a frame or two later; a newer click, or a movement key pressed meanwhile, wins.
let walkToken = 0;
function walkTo(target, then, orElse, how = {}) {
  const token = ++walkToken;
  return planWalk(target, how).then(points => {
    if (token !== walkToken || mode !== 'walk') return false;
    if (!points) { orElse?.(); return false; }
    route = { points, then, target, how, slow: 0, askAt: 0, still: 0 };
    return true;
  });
}
// Round BH-22 where it stands now; with no way round, straight up to it, and it makes way. The walk grid cannot plan in the
// pocket before the cat tree: in and out of there I go straight through its gap.
async function planWalk(target, { reach = 0, who = null }) {
  const here = [pos.x, -pos.z, pos.y], to = [target.x, -target.z, target.y], out = inPocket(here), into = inPocket(to);
  if (out && into) return [target.clone()];
  const from = out ? TREE.reach : here, end = into ? TREE.reach : to;
  const p = await findPath(from, end, { avoid: discs([solidBot()], BOT_ROUND), reach, tall: true }) || await findPath(from, end, { reach, tall: true });
  return p && [...(out ? [TREE.gap, TREE.reach] : []), ...p.slice(1), ...(into ? [TREE.gap, to] : who ? [to] : [])].map(q => b2t(...q));
}
const BOT_ROUND = 0.52, BOT_REACH = 0.7;
// BH-22 come to a stop in my way since the walk was planned, or stopping me: planned again from here.
function goRound(dt, now) {
  const r = route, next = r.points[0], by = pos.distanceTo(bot) < BOT_ROUND + 0.1;
  r.slow = by && Math.hypot(vel.x, vel.z) < 0.4 ? r.slow + dt : 0;
  if (!next || now < r.askAt || !(r.slow > 0.4 || (!creatures.bh22.moving && inWay(pos, next, solidBot())))) return;
  r.askAt = now + 700;
  planWalk(r.target, r.how).then(points => { if (route === r && points) r.points = points; });
}
// A click on BH-22: up beside it, and after it if it has rolled on by the time I get there.
function toBot(tries = 6) {
  walkTo(bot.clone(), () => {
    const it = creatures.nearest(pos, 'bh22');
    if (it) act(it); else if (tries && pos.distanceTo(bot) > 1.1) toBot(tries - 1);
  }, null, { reach: BOT_REACH });
}
function arrive() { const { then } = route; route = null; then?.(); }
// Over to a pet, past the walk grid's end if need be, till my hand gets to them or I get no nearer.
const walkToPet = (who, then) => void walkTo(creatures.meet(who), then, then, { who });
// The chips walk you there when they can, and fade-jump across otherwise.
function goTo(name) {
  if (mode !== 'walk' || !SPOTS[name]) return;
  const then = name === 'desk' ? useDesk : null;
  walkTo(SPOTS[name], then, () => {
    const veil = $('veil');
    veil.classList.add('on');
    makeRoom(SPOTS[name]);
    setTimeout(() => {
      pos.copy(SPOTS[name]); vel.set(0, 0, 0); route = null; makeRoom();
      me.root.position.copy(pos);
      camera.position.copy(follow().p);
      veil.classList.remove('on');
      then?.();
    }, 300);
  });
}
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => goTo(b.dataset.go)));
$('cmd').addEventListener('keydown', e => {
  if (forIme(e)) return;
  if (e.key === 'Enter') { screens.run(e.target.value, () => leaveDesk()); e.target.value = ''; sound.key(); }
  else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const line = screens.recall(e.key === 'ArrowUp' ? -1 : 1, e.target.value); if (line !== null) e.target.value = line; }
});
makeCmdFill($('cmd'), screens.commands);
$('use').addEventListener('click', () => {
  if (hurry()) return;
  if (mode === 'desk') leaveDesk(); else if (mode === 'sit') stand(); else if (mode === 'gaze') leaveGaze(); else if (mode === 'range') range.exit(); else if (mode === 'scope') scope.exit(); else if (mode === 'pens') pens.exit(); else if (mode === 'saber') saber.exit(); else if (near) act(near);
});
$('story').addEventListener('click', () => openBook('fire'));
$('up').addEventListener('click', () => { if (mode === 'gaze') leaveGaze(); else stand(); });
$('closet').addEventListener('click', e => { if (e.detail) $('closet').blur(); wardrobe.toggle(); });
const ray = new THREE.Raycaster(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
// What a click can land on to walk there: the house's zones, and the range's rooms once they are in.
const walkable = zoneGltfs.map(g => g.scene);
const aim = e => ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), camera);
function tapMove(e) {
  aim(e);
  if (aria?.hit(ray, walkable)) { walkTo(SPOTS.desk, () => { useDesk(); toast(aria.say()); }); return; }
  if (shah.noteHit(ray, walkable)) { walkTo(SPOTS.desk, () => { useDesk(); toast(shah.noteSay); }); return; }
  { const it = hello.hit(ray, walkable); if (it) { walkTo(b2t(...it.at), () => act(it)); return; } }
  { const it = deskBits.hit(ray, walkable) ? deskBits.spot : jar.hit(ray, walkable); if (it) { walkTo(b2t(...it.at), () => act(it)); return; } }
  { const it = lights.hit(ray, walkable); if (it) { walkTo(b2t(...it.at), () => act(it)); return; } }
  if (keeper.tap(ray, walkable)) return;
  if (ray.intersectObjects(world.deskThings, false).length) { walkTo(SPOTS.desk, useDesk); return; }
  { const it = printer?.hit(ray, walkable); if (it) { walkTo(b2t(...it.at), () => act(it)); return; } }
  // Clicking a resident walks me over to them and says hello on arrival.
  const who = creatures.hit(ray);
  if (who === 'bh22') { toBot(); return; }
  if (who) {
    walkToPet(who, () => { const it = creatures.nearest(pos); if (it && it.id === who) act(it, true); });
    return;
  }
  { const it = spots.hit(ray, walkable); if (it) { walkTo(b2t(...it.at), () => act(it)); return; } }
  // A gun on the range's wall, or its plaque: walk over and take it.
  const gun = range.wall?.hit(ray, walkable);
  // In reach is enough: on arrival the loadout room's own spot can still be nearer than the middle gun's.
  if (gun) { walkTo(b2t(...gun.at), () => { if (Math.hypot(pos.x - gun.x, pos.z - gun.z) <= gun.r) act(gun); }); return; }
  // Aim at whatever floor the click lands on, then walk there along a path.
  const hits = ray.intersectObjects(walkable, true).filter(h => h.face && h.face.normal.y > 0.7);
  const hit = hits[0]?.point;
  if (hit) { walkTo(hit); return; }
  floorPlane.constant = -pos.y;
  const flat = new THREE.Vector3();
  if (ray.ray.intersectPlane(floorPlane, flat)) walkTo(flat);
}
function forwardInput() {
  const f = new THREE.Vector3();
  if (keys.has('KeyW') || keys.has('ArrowUp')) f.z -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) f.z += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) f.x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) f.x += 1;
  if (pushed()) { f.x += joy.x; f.z += joy.y; }
  if (f.lengthSq()) { route = null; walkToken++; }
  if (route) {
    const next = route.points[0];
    // Arrived; a way that ends facing something waits until I have stopped and turned to it.
    if (!next && route.how.face !== undefined && (Math.abs(wrap(route.how.face - facing)) > 0.03 || Math.abs(spin) > 0.2 || Math.hypot(vel.x, vel.z) > 0.4)) return f;
    if (!next) { arrive(); return f; }
    const d = next.clone().sub(pos); d.y = 0;
    if (d.length() < (route.points.length > 1 ? 0.3 : 0.2)) { route.points.shift(); return forwardInput(); }
    return d.normalize();
  }
  if (!f.lengthSq()) return f;
  // The camera sits at angle `yaw` from me, so turning the input by `yaw` makes W point away from it.
  return f.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
}

// ---------- walking ----------
const SLIP = 2.4;
let spin = 0;
const turned = {}, legsAsk = { on: false, stand: false, vx: 0, vz: 0, spin: 0 };
function walk(dt, now) {
  // Anything that moved me from outside (the tests, leaving the desk, the respawn) moves the capsule too.
  if (phys && pos.distanceToSquared(physAt) > 1e-6) phys.place(pos);
  const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(joy.x, joy.y) > 0.95;
  crouchHeld = keys.has('KeyC') && rollT <= 0;
  const want = forwardInput();
  going.copy(want);
  if (route) goRound(dt, now);
  // On my way to the painting the camera starts round behind me, unless it is over there already, looking back at me.
  if (toGaze() && Math.abs(wrap(FRONT - yaw)) < 2) swing(FRONT, dt, 2);
  // Arriving can sit me down or start the desk (a path's `then`); that mode places me from here on.
  if (mode !== 'walk') return 0;
  const speed = want.lengthSq() ? (crouchHeld ? 1.2 : run ? 5.6 : route ? 2.2 : 1.9) : 0;
  // From standing, a big change of way is a turn on the spot first (the feet step round), then the walk.
  const turn = rollT > 0 ? null : turnTick(facing, spin, want.lengthSq() ? Math.atan2(want.x, want.z) : route?.how.face ?? creatures.hands?.way ?? null, Math.hypot(vel.x, vel.z), dt, undefined, turned);
  let target = want.multiplyScalar(speed * (turn ? turn.gate : 1));
  if (rollT > 0) { rollT -= dt; target = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing)).multiplyScalar(4.2); }
  const k = grounded ? 10 : 2.5;
  vel.x += (target.x - vel.x) * Math.min(1, k * dt);
  vel.z += (target.z - vel.z) * Math.min(1, k * dt);
  if ((leap || keys.has('Space')) && grounded && rollT <= 0) { vy = 5.1; grounded = false; airT = 0; me.playOnce('Jump_Start'); audio.feet.jump(pos); keys.delete('Space'); }
  leap = false;
  vy -= 18 * dt;
  const wasGrounded = grounded;
  if (phys) {
    // On my way up I stand on nothing, whatever my feet brush: BH-22's top would throw me off it and end the jump.
    grounded = phys.move(pos, { x: vel.x * dt, y: vy * dt, z: vel.z * dt }) && vy <= 0;
    if (grounded && vy < 0) vy = 0;
  } else {
    const was = { x: pos.x, z: pos.z };
    pos.x += vel.x * dt; pos.z += vel.z * dt;
    stepPast(pos, was, solidBot(), p => col.pushOut(p, pos.y));
    pos.y += vy * dt;
    const feet = { x: pos.x, y: pos.y - vy * dt, z: pos.z }, g = Math.max(col.groundAt(feet.x, feet.z, feet.y), vy > 0 ? -10 : topUnder(feet, solidBot()));
    if (pos.y <= g) { pos.y = g; vy = 0; grounded = true; } else if (pos.y > g + 0.05) grounded = false;
  }
  // Jumped onto BH-22: it holds nobody, so I slip off the side I came down on, still falling.
  if (grounded) {
    const off = wayOff(pos, solidBot(), col.groundAt(pos.x, pos.z, pos.y), facing);
    if (off) { vel.set(off.x * SLIP, 0, off.z * SLIP); vy = -0.5; grounded = false; }
  }
  if (route?.how.who) {
    route.still = !turn?.on && pos.distanceTo(physAt) < 0.3 * dt ? route.still + dt : 0;
    if (creatures.near(route.how.who, pos) || route.still > 0.3) arrive();
  }
  physAt.copy(pos);
  // Landing on the run, the landing's first moment and then the run again; standing, the whole of it.
  if (grounded && !wasGrounded && airT > 0.25) { me.playOnce('Jump_Land', false, Math.hypot(vel.x, vel.z) > 1.5 ? LAND_ON_THE_RUN : 0); audio.feet.land(pos); }
  // Safety net: if anything ever lets me slip out of the world, put me back where I last stood.
  if (grounded) { lastSafe.copy(pos); airT = 0; }
  else if (pos.y < -2) { pos.copy(lastSafe); vy = 0; vel.set(0, 0, 0); }
  if (!grounded) { airT += dt; if (airT > 0.22 && me.oneShot !== me.acts.Jump_Loop) me.holdPose('Jump_Loop'); }
  else if (me.oneShot === me.acts.Jump_Loop) me.endOneShot();
  const hs = Math.hypot(vel.x, vel.z);
  spin = turn?.on ? turn.spin : 0;
  if (turn?.on) facing = turn.facing;
  else if (hs > 0.05 && rollT <= 0) { let d = Math.atan2(vel.x, vel.z) - facing; d = Math.atan2(Math.sin(d), Math.cos(d)); facing += d * Math.min(1, 12 * dt); }
  // Lean into turns when moving fast.
  const turnRate = Math.atan2(Math.sin(facing - prevFacing), Math.cos(facing - prevFacing)) / Math.max(dt, 1e-3);
  prevFacing = facing;
  lean += (THREE.MathUtils.clamp(-turnRate * hs * 0.018, -0.2, 0.2) - lean) * Math.min(1, dt * 6);
  idleT = hs < 0.12 && grounded ? idleT + dt : 0;
  me.root.position.copy(pos);
  me.root.rotation.set(0, facing, lean, 'YXZ');
  if (grounded && rollT <= 0 && !me.oneShot && hs > 0.3) audio.feet.tick(hs > 4.5 ? me.acts.Sprint_Loop : hs > 2.6 ? me.acts.Jog_Fwd_Loop : me.acts.Walk_Loop, hs, pos);
  else audio.feet.rest();
  // Let the camera drift back behind me while I move and nobody is steering it.
  if (hs > 0.5 && now - lastLook > 1600 && !coarse) { let d = (facing + Math.PI) - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * Math.min(1, 1.2 * dt); }
  if (-pos.z > meta.regions[1].min[1]) earn('balcony');
  // A computer asks from the library's doorway; a phone only at the shelf itself, so the walk past it costs no data.
  if (!rangeAsked && pos.y < 2 && Math.hypot(pos.x - bookcase.x, pos.z - bookcase.z) < (coarse ? 2.2 : 4.5)) askRange();
  // My hands at the desk are fetched and made ready on the way to it, so the first sit has nothing left to build.
  if (Math.abs(pos.y - deskUse.y) < 1 && Math.hypot(pos.x - deskUse.x, pos.z - deskUse.z) < (coarse ? 3 : 5)) deskHands.ready();
  const was = near;
  near = null;
  // Nothing is offered while I pet her: the words would cover her.
  const hands = creatures.hands, petting = !!hands && !hands.quiet;
  if (grounded && !petting) {
    const a = things.nearest(pos), c = creatures.nearest(pos);
    near = !c ? a : !a ? c : Math.hypot(pos.x - c.x, pos.z - c.z) < Math.hypot(pos.x - a.x, pos.z - a.z) ? c : a;
  }
  if (near && (near !== was || $('prompt').lastChild.nodeValue !== near.label)) { $('prompt').lastChild.nodeValue = near.label; prompt.measure(); }
  // A panel open over the room hides the prompt, so the two never overlap.
  const offer = !!near && !hands && !panels.open && !toGaze() && !gaze.moving;
  $('prompt').classList.toggle('on', offer);
  if (offer && !coarse) prompt.place(near);
  // On a phone the Use button says what it would do, so there is no prompt to read as well.
  if (coarse) { const say = offer ? near.label : 'Use'; if ($('use').textContent !== say) $('use').textContent = say; $('use').classList.toggle('hot', offer); }
  controls.tick(dt, hs > 0.3 || petting);
  if (unlockQueue.length && !panels.open) tellUnlocks();
  return hs;
}

// ---------- sound of the house: the fire, the city through the glass, the sea and wind outside, rain, its hum ----------
let ambT = 0, hearT = 0;
let pianoPlaced = false, musicDucked = false;
function ambience(dt) {
  if ((hearT -= dt) <= 0) {
    hearT = 0.1;
    audio.background.follow(pos, outside.weather === 'rain', printer?.sounding);
  }
  if ((ambT -= dt) > 0) return;
  ambT = 0.5;
  // The piano's sound comes from the piano; its recordings load once the sound is on.
  if (!pianoPlaced && sound.ctx && meta.points.piano_seat) { audio.piano.setPosition(b2t(...meta.points.piano_seat).add(new THREE.Vector3(0, 0.9, -0.9))); audio.piano.preload(); pianoPlaced = true; }
  // The records fade out while the piano is in use or playing, and come back a few seconds after it stops.
  const pianoBusy = pianoMode.active || pianoMode.left || audio.piano.playing || audio.piano.idle < 3;
  if (pianoBusy !== musicDucked) { musicDucked = pianoBusy; audio.duckMusic(pianoBusy ? 0 : 1, pianoBusy ? 0.9 : 3); }
}

// ---------- frame loop ----------
const tmpP = new THREE.Vector3(), tmpL = new THREE.Vector3();
const FOG_NIGHT = new THREE.Color(0x0a0f1c), FOG_DAY = new THREE.Color(0x6f8197);
const clock = new THREE.Clock();
let frameTimes = [], tierChecked = 0, tierState = {}, lastFrame = performance.now();
// An automatic change of quality waiting for a still view ({ to, at }, see still.js), and when the view last moved.
let heldTier = null, viewMoved = 0;
const lastEye = new THREE.Vector3(), lastDir = new THREE.Vector3(), eyeDir = new THREE.Vector3();
// The camera's field of view now and on the frame before, against its usual one (the telescope and a gun's zoom narrow it).
const lens = { fov: camera.fov, was: camera.fov, normal: camera.fov };
// The judge looks away for its quiet seconds from the first frame and after anything that spends a burst of work
// (a new mode, a video or a game opening or closing, the film, a return to the tab, the range being built behind the
// scenes), so the burst is not judged.
let judgeRest = true, judgedMode = null;
const restJudge = () => { judgeRest = true; };
document.addEventListener('visibilitychange', () => { if (!document.hidden) restJudge(); });
// The quality note is a card of its own in the lane, so a message straight after it (the welcome achievement comes up a
// moment after the page opens) comes in above it rather than in its place.
function notice(text) { notes.push({ kind: 'note', eyebrow: 'Quality', title: 'Lowered to keep things smooth', sub: "Change it in the computer's Settings", text }); }
const qualityNotice = makeQualityNotice({ seen: () => !!store.get('home.qnote'), remember: () => store.set('home.qnote', '1'), show: notice });
// The automatic quality moves to another level (the judge in the frame loop calls this).
function autoTierTo(next) { heldTier = null; qualityNotice.stepped(tierName, next); tierName = next; engine.setTier(next); }
function step(stamp) {
  // Asked for first: a fault in one frame costs that frame, never the house.
  requestAnimationFrame(step);
  // Under my story, the films' corner, any panel but the printer's (you watch it print), the saber's card, a game or a plaque
  // read up close, or the storybook, the room holds still (a weak phone spends itself on what is in front, and nothing behind blinks
  // mid-read); the pause must not count as slow frames, or the automatic quality would step down.
  const led = gameRoom.pose(stamp, engine.cleared);
  if (film.playing || screening.isOpen || (panels.open && panels.variant !== 'printer') || saber?.still || (isGameOpen() && !led) || plaqueOpen || book?.still) {
    // Walking would have let go of the prompt and the Use button under a panel (the two never overlap); held, it cannot.
    if (panels.open && mode === 'walk') { $('prompt').classList.remove('on'); if (coarse) { $('use').classList.remove('hot'); if ($('use').textContent !== 'Use') $('use').textContent = 'Use'; } }
    // Every hold but the two black films shows the room, so a new size redraws it once with everything at the new shape.
    if ((engine.cleared || screening.bare) && !film.playing && screening.view !== 'play') { out3d?.follow(camera); saber?.fit(); me.tickMosaic(performance.now(), camera, engine.mosaicU); engine.render(0); screening.behind(renderer.domElement); }
    gameRoom.over(stamp);
    clock.getDelta(); lastFrame = performance.now(); frameTimes = []; restJudge(); return;
  }
  const dt = Math.min(clock.getDelta(), 1 / 20) / (creatures.hands?.quiet ? idle.pinned?.slow || 1 : 1), now = performance.now(), t = now / 1000;
  renderer.info.reset();
  const hs = mode === 'walk' && !led ? walk(dt, now) : 0;
  if (mode === 'sit' || mode === 'rising') tickSit(dt);
  // Petting crouches me down for a moment; walking off ends it.
  if (hs > 0.3) petCrouch = 0;
  idle.before();
  const hers = mode === 'walk' ? creatures.hands : null;
  if (hers) petted = hers.pet;
  const off = hs > 0.3 || mode !== 'walk';
  if (hers) knelt = hers.knees;
  me.kneel(kneesFor(hers, { knelt: me.kneltK, facing, off, out: petHands.out, last: knelt }), off);
  cctx.down = !hers?.knees || me.kneltK > 0.9;
  const low = mode !== 'walk' ? 0 : crouchHeld || petCrouch > performance.now() / 1000 ? 1 : crouchFor(hers);
  me.animate(dt, hs, low);
  // A turn on the spot cut short by sitting down or the desk does not carry on when I am back on my feet.
  if (mode !== 'walk') spin = 0;
  // A step up the stairs lifts me off the floor for a few frames: the legs stay on through that, but never in a jump or a
  // fall from higher than a stair.
  const onFloor = grounded || (vy <= 0 && airT < 0.35 && pos.y - col.groundAt(pos.x, pos.z, pos.y) < 0.25);
  legsAsk.on = (mode === 'walk' || mode === 'gaze') && onFloor && rollT <= 0 && me.root.visible; legsAsk.stand = !me.oneShot;
  legsAsk.vx = vel.x; legsAsk.vz = vel.z; legsAsk.spin = spin;
  // Left alone: standing on my feet with nothing else to do; not before my hands have come back from her.
  if (hers) idleT = -0.6;
  const alone = legsAsk.on && idleT > 0.2 && !low && !hers && !spin && !me.oneShot;
  idle.under(dt, alone);
  legs.tick(dt, legsAsk);
  me.lookAround(dt, facing, mode === 'walk' && !alone && !hers, LOOKS);
  idle.over(dt, idleHere(alone, mode === 'walk' && !wardrobe.open && !panels.open && !route, facing));
  me.placeShadow(col.groundAt);
  petHands.tick(dt, creatures.hands);
  if (idle.pinned && !dressCam && mode === 'walk' && now - lastLook > 2500) dressCam = { to: { yaw: facing, pitch: 0.08, dist: params.has('close') ? 1.7 : 3 } };
  if (idle.pinned && dressCam && hers) dressCam.to.yaw = hers.way + 0.9;
  if (dressCam && mode !== 'walk' && mode !== 'sit' && mode !== 'rising') dressCam = null;
  if (led) gameRoom.look(led);
  else if (!gaze.tick(dt, camLook, mode) && !desk.tick(dt, camLook, () => mode === 'desk')) {
    if (mode === 'walk' || mode === 'sit' || mode === 'rising') {
      // Eased round to my front while dressing and back after; looking around by hand takes over at once.
      if (dressCam && performance.now() - lastLook < 60) dressCam = null;
      if (dressCam) {
        const g = dressCam.to, k = Math.min(1, 4 * dt), dy = Math.atan2(Math.sin(g.yaw - yaw), Math.cos(g.yaw - yaw));
        yaw += dy * k; pitch += (g.pitch - pitch) * k; dist += (g.dist - dist) * k;
        if (dressCam.closing && Math.abs(dy) < 0.005 && Math.abs(g.dist - dist) < 0.005) dressCam = null;
      } else [yaw, pitch, dist] = petView.tick(dt, hers?.quiet ? null : hers, pos, [yaw, pitch, dist], lastLook, performance.now());
      const tp = mode === 'sit' && pianoMode.active ? pianoView() : follow();
      // Both our heads in the picture; a phone's is so narrow that it looks right between them.
      if (petView.aim) tp.l.lerp(petted.body.bone('head').getWorldPosition(herHead).lerp(cctx.head, camera.aspect < 1 ? 0.5 : 0.3), (camera.aspect < 1 ? 1 : 0.6) * petView.aim);
      camera.position.lerp(tp.p, Math.min(1, 7 * dt));
      camLook.lerp(tp.l, Math.min(1, 9 * dt));
    } else if (mode === 'desk' && desk.range) {
      camera.position.lerp(desk.eye(), Math.min(1, 10 * dt));
      camLook.lerp(desk.aim(), Math.min(1, 10 * dt));
    } else if (mode === 'pens') {
      // Arrows or WASD nudge the aim across the goal and up and down.
      const k = dt * 0.5;
      pens.nudge((keys.has('ArrowLeft') || keys.has('KeyA') ? k : 0) - (keys.has('ArrowRight') || keys.has('KeyD') ? k : 0), (keys.has('ArrowUp') || keys.has('KeyW') ? k : 0) - (keys.has('ArrowDown') || keys.has('KeyS') ? k : 0));
      pens.view(tmpP, tmpL);
      camera.position.lerp(tmpP, Math.min(1, 5 * dt));
      camLook.lerp(tmpL, Math.min(1, 5 * dt));
    } else if (mode === 'scope') {
      const k = dt * 0.5;
      scope.nudge((keys.has('ArrowRight') || keys.has('KeyD') ? k : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? k : 0), (keys.has('ArrowUp') || keys.has('KeyW') ? k : 0) - (keys.has('ArrowDown') || keys.has('KeyS') ? k : 0));
      scope.view(camera.position, camLook);
    } else if (mode === 'printer') {
      printer.view(tmpP, tmpL, camera, panels.cover());
      camera.position.lerp(tmpP, Math.min(1, 4 * dt));
      camLook.lerp(tmpL, Math.min(1, 5 * dt));
    }
  }
  // At the firing line the range holds the camera (my eye, the aim, the kick of each shot).
  if (mode === 'range') range.pose(dt, camLook); else if (mode === 'saber') saber.pose(dt, camLook); else if (!led) camera.lookAt(camLook);
  range.tick(dt, t); scope.tick(dt); saber?.tick(dt, t, saberEye.copy(pos).setY(pos.y + 1.6));
  wall.tick();
  fleet.tick(dt, t);
  printer?.tick(dt, camera.position);
  rubik?.tick(dt, camera.position);
  spots.tick(out3d ? out3d.light.dayK : 0, pos);
  persia.tick(dt, t);
  nard.tick(t);
  tvMatch?.tick(dt, camera);
  pens?.tick(dt);
  keeper.tick(dt);
  me.drawFace(now);
  me.tickMosaic(now, camera, engine.mosaicU);
  const nearDesk = camera.position.distanceTo(deskUse) < 10;
  if (nearDesk && now - deskCtxAt > 1000) { deskCtxAt = now; refreshDeskCtx(); }
  screens.tick(now, dt, mode === 'desk', nearDesk);
  deskView.tick(mode === 'desk' && !desk.gliding);
  deskHands.tick(dt, mode === 'desk' || mode === 'leaving', me.root.visible);
  world.tick(dt, t, mode === 'desk', camera.position, pos, creatures.positions);
  deskBits.tick(dt, t, cctx); jar.tick(t); lantern.tick(dt); hearth.tick(dt); holo.tick(dt, camera);
  if (mode !== 'walk') going.set(0, 0, 0);
  cctx.mode = mode; cctx.facing = facing; cctx.stand = seat ? seat.at : null; cctx.seated = mode === 'sit' && !sitMove; cctx.seat = mode === 'sit' ? seat.id : null; cctx.visits = route?.how.who; cctx.free = mode === 'walk' && door.inside && !panels.open && !wardrobe.open;
  // The page knows the mode, so the walking controls strip can step aside while a game or the desk has the screen.
  // It keeps out of the painting's way until the camera is back from it.
  const forPage = mode === 'walk' && gaze.moving ? 'gaze' : mode;
  if (document.body.dataset.mode !== forPage) document.body.dataset.mode = forPage;
  me.bones.Head.getWorldPosition(cctx.head);
  creatures.tick(dt, t, cctx);
  // Solid where it stands, unless something put the two of us inside each other: then I am let go while it rolls clear.
  phys?.moveBot(bot, creatures.bh22.here && !inside(pos, bot));
  offerStory();
  outside.tick(dt, t);
  if (out3d) {
    out3d.tick(dt, t, camera);
    // The haze inside the loft and the light on its walls follow the time of day outside.
    const k = out3d.light.dayK;
    scene.fog.color.lerpColors(FOG_NIGHT, FOG_DAY, k);
    world.daylight(k);
  }
  hello.tick(); rugs.tick();
  shine.tick(); lights.tick(dt, out3d ? out3d.light.dayK : 0, pos);
  // After the switch, so the sun takes this frame's lamp level back out, not the last one's.
  if (out3d) sunbeams.tick(dt);
  grand.tick(); pianoMode.tick(dt); pianoLamp.tick(dt, audio.piano.playing, pianoMode.struck); sheetMusic.tick(dt, pianoMode.sheet, pianoMode.active);
  audio.setListener(camera.position, camera.getWorldDirection(tmpP));
  audio.tick();
  ambience(dt);
  pishiCam.tick(dt, now, camera, engine.tier.post);
  doorsReady = true;
  engine.render(dt);
  gameRoom.over(stamp);
  const making = passTables(pos.toArray(), now, gameRoom);
  if (!led && !panels.open) for (const title of heldAch.splice(0)) tellEarned(title);

  if (houseLoading) { houseLoading = false; tierState = { ...tierState, refresh: refreshFrom(loadFrames) }; }
  if (judgeRest || led || making || mode !== judgedMode || range.building) { judgeRest = false; judgedMode = mode; tierState = { ...tierState, from: now }; frameTimes = []; tierChecked = now; }
  camera.getWorldDirection(eyeDir);
  lens.was = lens.fov; lens.fov = camera.fov;
  viewMoved = lastMoved(viewMoved, camera.position.distanceTo(lastEye), eyeDir.angleTo(lastDir), (now - lastFrame) / 1000, now, lens);
  lastEye.copy(camera.position); lastDir.copy(eyeDir);
  frameTimes.push(now - lastFrame); lastFrame = now;
  // The frames while a change waits are the old tier's, so they are not judged.
  if (autoTier && !heldTier && frameTimes.length > 40 && now - tierChecked > 2500) {
    tierChecked = now;
    tierState = tierStep(tierName, frameTimes, now, tierState);
    if (tierState.tier !== tierName) heldTier = { to: tierState.tier, at: now };
    frameTimes = [];
  }
  // The quiet seconds after a switch run from when it lands.
  if (heldTier && !waits(heldTier, now, viewMoved, renderer.getPixelRatio(), devicePixelRatio)) {
    autoTierTo(heldTier.to);
    tierState = { ...tierState, from: now }; frameTimes = []; tierChecked = now;
  }
  if (showStats) $('stats').textContent = `${(1 / Math.max(dt, 1e-3)).toFixed(0)} fps · ${renderer.info.render.calls} calls · ${(renderer.info.render.triangles / 1000).toFixed(0)}k tris · ${physName} · ${outside.weather}${screens.holiday ? ' · ' + screens.holiday.id : ''}`;
}

function setQuality(next) {
  if (next !== 'auto' && !Object.hasOwn(TIERS, next)) return;
  heldTier = null;
  autoTier = next === 'auto';
  tierName = autoTier ? startTier() : next;
  tierState = { top: tierName, refresh: tierState.refresh };
  restJudge();
  engine.setTier(tierName);
}
// The sound button is an icon; its words are for screen readers (and say which way it is set).
function soundShown(on) { const b = $('snd'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.querySelector('.sr').textContent = on ? 'Sound on' : 'Sound off'; }
$('snd').addEventListener('click', e => { sound.toggle(); if (e.detail) $('snd').blur(); });
if (showStats) $('stats').style.display = 'block';

// Full sharpness on a capable computer; weaker machines and phones start lower instead of stuttering through the first
// seconds. The automatic quality steps down from there when frames are slow and back up when they recover.
function startTier() {
  const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
  return coarse && weak ? 'low' : coarse || weak ? 'medium' : 'ultra';
}
if (tierName === 'auto') tierName = startTier();
tierState = { top: tierName };
engine.setTier(tierName);
engine.resize();
const start = follow();
camera.position.copy(start.p); camLook.copy(start.l);
// What is left is heavy on the graphics card, so while my story plays it is done a piece at a time (pace.js), and home is
// ready behind it.
lights.adopt();
built(1);
if (tvMatch) soon('match', () => tvMatch.first());
soon('flaps', screens.firstFlaps);
const asked = setDown(engine.askShaders()), looks = paintAhead(Object.keys(LIGHTS), pause);
// The coffee table is laid, the wall pieces are up and the rugs lie before anyone comes in; a file that is slow holds the door for 8
// seconds at most, all of them together.
// The backgammon set on the balcony gets 4 of them: after that it comes in later.
// Shown once behind the door beside all the rest: leaving my story early then waits for the longest, not for the sum.
// The door waits for both, so both count in its number: the room warming up, and what is shown once behind it.
let warmed = 0, showings = 0;
const lastStretch = () => { if (warmed) door.progress(0.75 + 0.15 * warmed + 0.08 * showings); };
const shown = Promise.all([rehearseBook(), Promise.race([Promise.all([pianoOnce, pianoMode.ahead()]).catch(e => console.warn('[loft] the piano was not made ready ahead', e)), patience(6000)])].map((job, _, all) => job.finally(() => { showings += 1 / all.length; lastStretch(); })));
const setOut = setOutNard().catch(e => { if (!e.late) console.warn('[loft] the backgammon set could not be set out', e); });
await Promise.all([persia.setTable({ small: coarse || tierName === 'low' }), persia.hangWalls(), rugs.wait(4000), Promise.race([pause().then(railStars.make).catch(e => console.warn('[loft] the railing has no stars', e)), patience(4000)]), Promise.race([setOut, patience(4000)])].map(setDown));
await Promise.all([asked, looks, Promise.race([screens.painted, patience(4000)])]);
await allDone();
// The room warming up (the checks wait for this mark to lose the graphics context mid-way).
$('gate').dataset.stage = 'warming';
await engine.warmUp(k => { warmed = k; lastStretch(); });
// Where my story plays, only the door waits for what is left of it.
await orStory(shown);
endPacing();
// What else is fetched once the house is open comes in behind my story, if that still plays and has enough of its own by now.
(async () => {
  const shut = () => !$('gate').classList.contains('gone');
  while (!(door.story && film.fed)) { if (!shut()) return; await breathe(); }
  await creatures.ahead();
  if (!coarse && shut()) askRange();
})();
screens.contrib.start(() => !film.playing && !screening.isOpen);
function goIn() { $('gate').classList.add('gone'); qualityNotice.opened(); sound.start(); earn('welcome'); controls.start(); rangeLater(); }
$('enter').classList.add('ready');
const matchday = makeMatchday({ world, store, clock: () => (out3d ? out3d.clock() : new Date()) }); matchday.start(); window.__matchday = matchday;
// In through the door: straight from Enter, or from my story's end; the sound comes up as I step in.
door.home();
shown.then(() => door.ready(() => { sound.hush(false); goIn(); }));
if (params.has('auto')) { door.skip(); $('gate').classList.add('gone'); qualityNotice.opened(); sound.startOnInput(); controls.start(); rangeLater(); }
window.__loft = { pos, keys, gaze, useDesk, leaveDesk, nextHead: () => me.nextHead(), renderer, camera, scene, meta, world, me, progress, creatures, range, scope, audio, out3d, pianoMode, wall, screening, printer, rubik, act: id => act(things.items.find(i => i.id === id)), stand,
  walkTo: (x, y, z) => walkTo(b2t(x, y, z)), goTo, chair, get route() { return route ? route.points.length : 0; }, wardrobe,
  get near() { return near?.id ?? null; }, get facing() { return facing; }, get dressing() { return dressCam ? (dressCam.closing ? 'closing' : 'open') : null; },
  get head() { return me.head; }, get mode() { return mode; }, get tier() { return tierName; }, get tierHeld() { return heldTier?.to ?? null; }, setQuality, autoTierTo, get physics() { return physName; },
  get weights() { return me.weights; }, get headVisible() { return me.root.visible; }, get headMeshesShown() { return me.headMeshesShown; },
  set yaw(v) { yaw = v; lastLook = performance.now(); }, screens, deskView, screenCentre: () => b2t(...meta.screens.main.center),
  playFilm, get filmPlaying() { return film.playing; }, sound, get houseGain() { return sound.ctx ? sound.master.gain.value : null; },
  toast, notes, controls, prompt, noteUnlocks, get things() { return things.items; } };
requestAnimationFrame(step);
