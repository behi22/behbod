// Match night in 3D, opened from the TV: playing the whole of BEHI FC (you take whoever is nearest the ball), playing
// in goal, or watching the save of the week again. Every penalty is yours in either: you take ours and keep theirs,
// in the shootout a draw goes to as well.
// The match is pure/football.js with its ball in pure/ball.js; this draws it (stadium.js, footballers.js), reads the
// keys and the touch pad, and runs the score bug, the controls card, the end card and the replay's controls; the
// loading screen and a goal's replay screens are matchscreens.js.
import * as THREE from 'three';
import { newMatch, stepMatch, officiate, startShootout, penaltyDue, HALF, WIDE, DT, PEN_HOLD, VIEW_UP } from './pure/football.js';
import { tally } from './pure/striker.js';
import { pairKits, officialKit } from './pure/kits.js';
import { homeKitId, awayKitId, levelId } from './kit.js';
import { sanitizeLook } from '../pure/look.js';
import { makeStadium } from './stadium.js';
import { loadFootballers, makeSquadKit, makeFootballer } from './footballers.js';
import { KINDS, HZ, REPLAY_SLOW, makeRecorder, makeFilm, replayPlan, weekKey } from './pure/matchrec.js';
import { glidePath, glideAt, pathLength, pathTurn, glideTime, ease, inGoal } from './pure/glide.js';
import { GOAL_W } from './pure/ball.js';
import { weekSave } from '../weeksave.js';
import { useAhead } from '../useahead.js';
import { inSlices, breathe } from '../pure/slices.js';
import { makeReplayHud } from './matchscreens.js';
import { goalCard } from './pure/screens.js';
import { h, injectStyles, ACCENT, PURPLE, DIM, INK, MONO } from './ui.js';

const STYLE = { id: 'match3d', css: `
.m3-stage { position: relative; flex: 1; min-height: 0; overflow: hidden; }
.m3-stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
.m3-bug { position: absolute; left: 16px; top: 14px; z-index: 2; font: 700 13px ${MONO}; color: ${INK}; }
.m3-bug .row { display: flex; align-items: center; height: 36px; padding: 4px; border-radius: 999px; background: rgba(10,13,20,.84); border: 1px solid rgba(255,255,255,.1); backdrop-filter: blur(8px); }
.m3-bug .t { display: flex; align-items: center; gap: 8px; padding: 0 12px; letter-spacing: .12em; }
.m3-bug .kit { width: 14px; height: 14px; border-radius: 4px; flex: none; background: linear-gradient(135deg, var(--a) 0 58%, var(--b) 58% 100%); box-shadow: 0 0 0 1px rgba(255,255,255,.25); }
.m3-bug .s { padding: 5px 13px; border-radius: 999px; background: rgba(62,230,196,.13); color: ${ACCENT}; font-size: 15px; letter-spacing: .14em; }
.m3-bug .ck { margin-left: 4px; padding: 0 12px; height: 100%; display: flex; align-items: center; border-left: 1px solid rgba(255,255,255,.1); color: #cfd6e2; font-weight: 500; min-width: 54px; justify-content: center; }
.m3-bug .cards { display: inline-flex; gap: 4px; margin: 0 2px; } .m3-bug .cards:empty { display: none; }
.m3-bug .cards i { width: 12px; height: 16px; border-radius: 2px; background: #ffd34d; color: #1a1406; font: 800 9px/16px ${MONO}; letter-spacing: 0; text-align: center; font-style: normal; box-shadow: 0 0 0 1px rgba(0,0,0,.45); }
.m3-bug .cards i.red { background: #ff4d5e; color: #2a0508; } .m3-bug .cards i.second { box-shadow: 0 0 0 1px rgba(0,0,0,.45), -3px -3px 0 -1px #ffd34d; margin-left: 3px; }
.m3-bug .bar { margin: 5px 18px 0; height: 3px; border-radius: 3px; background: rgba(255,255,255,.1); overflow: hidden; }
.m3-bug .bar i { display: block; height: 100%; width: 0; background: linear-gradient(90deg, ${ACCENT}, ${PURPLE}); }
.m3-flash { position: absolute; left: 50%; top: 24%; transform: translate(-50%, -50%) scale(.9); font: 800 44px ${MONO}; letter-spacing: .24em; color: ${ACCENT};
  text-shadow: 0 0 30px rgba(62,230,196,.55); opacity: 0; transition: opacity .25s, transform .35s cubic-bezier(.2,1.4,.4,1); pointer-events: none; z-index: 2; width: max-content; max-width: calc(100% - 32px); text-align: center; }
.m3-flash.on { opacity: 1; transform: translate(-50%, -50%) scale(1); }
.m3-flash.bad { color: #ff8a3d; text-shadow: 0 0 30px rgba(255,138,61,.5); }
.m3-flash.plate { padding: 10px 24px 10px calc(24px + .24em); border-radius: 14px; background: rgba(10,13,20,.86); border: 1px solid rgba(255,255,255,.12); box-shadow: 0 12px 40px rgba(0,0,0,.45); backdrop-filter: blur(8px); }
.m3-flash.yellow, .m3-flash .yellow { color: #ffd34d; text-shadow: 0 0 30px rgba(255,211,77,.55); } .m3-flash.red { color: #ff4d5e; text-shadow: 0 0 30px rgba(255,77,94,.55); }
.m3-ctl { position: absolute; left: 16px; bottom: 16px; width: 356px; max-width: calc(100% - 32px); padding: 14px 14px 12px; border-radius: 16px; z-index: 2;
  background: rgba(10,13,20,.8); border: 1px solid rgba(255,255,255,.1); backdrop-filter: blur(8px); transition: opacity .3s, transform .4s cubic-bezier(.2,.8,.2,1); }
.m3-ctl.off { opacity: 0; transform: translateY(10px) scale(.98); pointer-events: none; }
.m3-ctl h4 { margin: 0 0 12px; font-size: 10.5px; font-weight: 500; letter-spacing: .16em; text-transform: uppercase; color: ${DIM}; }
.m3-ctl .grid { display: grid; grid-template-columns: auto 1fr auto 1fr; gap: 9px 10px; align-items: center; font-size: 12px; color: #cfd6e2; }
.m3-ctl .grid > span { white-space: nowrap; }
.m3-ctl kbd { font: 700 11px ${MONO}; justify-self: stretch; text-align: center; padding: 3px 7px; border-radius: 6px; border: 1px solid rgba(62,230,196,.5); background: rgba(62,230,196,.06); color: ${ACCENT}; }
.m3-ctl kbd.k2 { border-color: rgba(180,156,255,.55); background: rgba(180,156,255,.07); color: ${PURPLE}; }
.m3-ctl p { margin: 12px 0 0; padding-top: 10px; border-top: 1px solid rgba(255,255,255,.07); font-size: 11px; color: ${DIM}; }
.m3-pill { position: absolute; left: 16px; bottom: 16px; z-index: 2; display: none; align-items: center; gap: 8px; padding: 7px 12px; border-radius: 999px; font: 12px ${MONO};
  color: ${INK}; background: rgba(10,13,20,.8); border: 1px solid rgba(255,255,255,.12); cursor: pointer; }
.m3-pill kbd { font: 700 10px ${MONO}; padding: 1px 6px; border-radius: 5px; border: 1px solid rgba(62,230,196,.5); color: ${ACCENT}; }
.m3-pill.on { display: flex; }
.m3-hint { position: absolute; left: 50%; bottom: 22px; transform: translateX(-50%); z-index: 2; display: none; padding: 8px 14px; border-radius: 999px; font: 600 12px ${MONO};
  letter-spacing: .06em; color: ${INK}; background: rgba(10,13,20,.84); border: 1px solid rgba(62,230,196,.4); white-space: nowrap; pointer-events: none; }
.m3-hint.on { display: block; }
.m3-power { position: absolute; left: 50%; bottom: 62px; transform: translateX(-50%); z-index: 2; width: 180px; height: 8px; border-radius: 8px; background: rgba(10,13,20,.8); box-shadow: 0 0 0 1px rgba(255,255,255,.14); overflow: hidden; display: none; }
.m3-power.on { display: block; }
.m3-toss { position: absolute; left: 50%; top: 32%; transform: translate(-50%, -50%); z-index: 3; display: none; flex-direction: column; align-items: center; gap: 12px; pointer-events: none;
  padding: 26px 30px 18px calc(30px + .22em); border-radius: 18px; background: rgba(10,13,20,.86); border: 1px solid rgba(255,255,255,.12); box-shadow: 0 12px 40px rgba(0,0,0,.45); backdrop-filter: blur(8px); }
.m3-toss.on { display: flex; animation: m3toss 3s ease forwards; }
.m3-toss .coin { width: 54px; height: 54px; position: relative; transform-style: preserve-3d; animation: m3flip 1.3s cubic-bezier(.2,.7,.3,1) forwards; }
.m3-toss .coin i { position: absolute; inset: 0; border-radius: 50%; backface-visibility: hidden; background: linear-gradient(135deg, var(--a) 0 58%, var(--b) 58% 100%); box-shadow: inset 0 0 0 3px rgba(255,255,255,.75), 0 8px 22px rgba(0,0,0,.45); }
.m3-toss .coin i.back { transform: rotateY(180deg); }
.m3-toss b { font: 800 28px ${MONO}; letter-spacing: .22em; color: var(--c); text-shadow: 0 0 18px var(--g); opacity: 0; animation: m3text .5s 1.05s ease forwards; white-space: nowrap; }
@keyframes m3toss { 0% { opacity: 0; transform: translate(-50%, -42%) scale(.92); } 10% { opacity: 1; transform: translate(-50%, -50%) scale(1); } 86% { opacity: 1; } 100% { opacity: 0; } }
@keyframes m3flip { 0% { transform: translateY(0) rotateY(0); } 45% { transform: translateY(-14px) rotateY(calc(var(--end) * .6)); } 100% { transform: translateY(0) rotateY(var(--end)); } }
@keyframes m3text { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .m3-toss.on, .m3-toss .coin, .m3-toss b { animation: none; opacity: 1; } .m3-toss .coin { transform: rotateY(var(--end)); } }
.m3-power i { display: block; height: 100%; width: 0; background: linear-gradient(90deg, ${ACCENT}, #ffd34d 70%, #ff8a3d); }
.m3-hint kbd { font: 700 11px ${MONO}; padding: 1px 6px; border-radius: 5px; border: 1px solid rgba(62,230,196,.5); color: ${ACCENT}; margin: 0 2px; }
.m3-so { position: absolute; left: 16px; top: 66px; z-index: 2; display: none; padding: 8px 12px; border-radius: 12px; font: 700 11px ${MONO}; letter-spacing: .12em; color: ${INK};
  background: rgba(10,13,20,.84); border: 1px solid rgba(255,255,255,.1); backdrop-filter: blur(8px); }
.m3-so.on { display: grid; grid-template-columns: auto auto; gap: 6px 10px; align-items: center; }
.m3-so h5 { grid-column: 1 / -1; margin: 0; font-size: 10px; letter-spacing: .2em; color: ${DIM}; font-weight: 500; }
.m3-so .dots { display: flex; gap: 5px; }
.m3-so i { width: 11px; height: 11px; border-radius: 50%; box-shadow: inset 0 0 0 1.5px rgba(255,255,255,.3); }
.m3-so i.goal { background: ${ACCENT}; box-shadow: none; }
.m3-so i.miss { background: #ff4d5e; box-shadow: none; }
.m3-goalrep .m3-ctl, .m3-goalrep .m3-pill, .m3-goalrep .m3-pad, .m3-goalrep .m3-hint, .m3-goalrep .m3-power, .m3-goalrep .m3-flash, .m3-goalrep .m3-toss { display: none !important; }
.m3-pad { position: absolute; inset: auto 0 0 0; height: 0; display: none; z-index: 2; }
.m3-joy { position: absolute; left: 22px; bottom: 22px; width: 120px; height: 120px; border-radius: 50%; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.18); touch-action: none; }
.m3-joy i { position: absolute; left: 50%; top: 50%; width: 50px; height: 50px; margin: -25px 0 0 -25px; border-radius: 50%; background: rgba(62,230,196,.3); border: 1px solid ${ACCENT}; }
.m3-acts { position: absolute; right: 18px; bottom: 18px; width: 200px; height: 180px; }
.m3-act { position: absolute; width: 64px; height: 64px; border-radius: 50%; font: 700 11px ${MONO}; letter-spacing: .06em; color: ${INK};
  background: rgba(10,13,20,.72); border: 1px solid rgba(255,255,255,.2); touch-action: none; display: grid; place-items: center; }
.m3-act.big { width: 84px; height: 84px; border-color: ${ACCENT}; color: ${ACCENT}; background: rgba(62,230,196,.12); font-size: 12px; }
.m3-act.down { transform: scale(.93); background: rgba(62,230,196,.3); }
.m3-end { position: absolute; inset: 0; display: grid; place-items: center; padding: 16px; background: rgba(5,7,11,.55); z-index: 3; animation: g-fade .2s ease-out; }
.m3-end .card { width: min(400px, 100%); padding: 22px 20px 18px; border-radius: 12px; background: rgba(8,12,18,.96); border: 1px solid rgba(62,230,196,.45); box-shadow: 0 0 40px rgba(62,230,196,.12); text-align: center; animation: g-pop .28s cubic-bezier(.2,1.4,.4,1); }
.m3-end h4 { margin: 0; font-size: 11px; letter-spacing: .2em; color: ${DIM}; font-weight: 500; }
.m3-end .score { margin: 8px 0 14px; font-size: 26px; font-weight: 800; letter-spacing: .14em; color: ${ACCENT}; }
.m3-end .score em { font-style: normal; color: ${INK}; font-size: 14px; letter-spacing: .12em; margin: 0 10px; }
.m3-end .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
.m3-end .stats div { padding: 8px 4px; border-radius: 8px; background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.06); }
.m3-end .stats b { display: block; font-size: 18px; }
.m3-end .stats span { font-size: 10px; color: ${DIM}; letter-spacing: .08em; }
.m3-end .g-row { justify-content: center; }
.m3-rtag { position: absolute; left: 16px; top: 14px; z-index: 2; padding: 10px 14px; border-radius: 14px; background: rgba(10,13,20,.84); border: 1px solid rgba(255,255,255,.1); backdrop-filter: blur(8px); }
.m3-rtag b { display: block; font-size: 13px; letter-spacing: .16em; color: ${ACCENT}; }
.m3-rtag span { font-size: 11px; color: ${DIM}; letter-spacing: .06em; }
.m3-rlive { position: absolute; right: 16px; top: 14px; z-index: 2; display: flex; align-items: center; gap: 8px; font: 700 11px ${MONO}; letter-spacing: .2em; color: ${INK};
  padding: 7px 12px; border-radius: 999px; background: rgba(10,13,20,.84); border: 1px solid rgba(255,255,255,.1); }
.m3-rlive i { width: 8px; height: 8px; border-radius: 50%; background: ${PURPLE}; box-shadow: 0 0 10px ${PURPLE}; }
.m3-rinfo { position: absolute; right: 16px; top: 62px; z-index: 2; width: 236px; padding: 14px; border-radius: 14px; background: rgba(10,13,20,.84); border: 1px solid rgba(255,255,255,.1); backdrop-filter: blur(8px); font-size: 12px; }
.m3-rinfo .pts { font-size: 30px; font-weight: 800; color: ${ACCENT}; letter-spacing: .04em; }
.m3-rinfo .pts small { font-size: 11px; color: ${DIM}; font-weight: 500; letter-spacing: .12em; margin-left: 6px; }
.m3-rinfo dl { display: grid; grid-template-columns: 1fr auto; gap: 6px 10px; margin: 10px 0 0; }
.m3-rinfo dt { color: ${DIM}; } .m3-rinfo dd { margin: 0; text-align: right; color: ${INK}; }
.m3-rbar { position: absolute; left: 16px; right: 16px; bottom: 16px; z-index: 2; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; padding: 10px 12px; border-radius: 14px;
  background: rgba(10,13,20,.84); border: 1px solid rgba(255,255,255,.1); backdrop-filter: blur(8px); }
.m3-rbar .play { width: 38px; height: 38px; border-radius: 50%; border: 1px solid ${ACCENT}; background: rgba(62,230,196,.12); color: ${ACCENT}; display: grid; place-items: center; cursor: pointer; flex: none; }
.m3-rbar .line { position: relative; flex: 1 1 240px; height: 30px; cursor: pointer; }
.m3-rbar .line::before { content: ''; position: absolute; left: 0; right: 0; top: 14px; height: 3px; border-radius: 3px; background: rgba(255,255,255,.12); }
.m3-rbar .line i { position: absolute; left: 0; top: 14px; height: 3px; border-radius: 3px; background: linear-gradient(90deg, ${ACCENT}, ${PURPLE}); }
.m3-rbar .line u { position: absolute; top: 8px; width: 2px; height: 15px; background: ${PURPLE}; text-decoration: none; }
.m3-rbar .line u::after { content: 'SAVE'; position: absolute; left: 50%; top: -12px; transform: translateX(-50%); font-size: 9px; letter-spacing: .14em; color: ${PURPLE}; }
.m3-rbar .line b { position: absolute; top: 9px; width: 13px; height: 13px; margin-left: -6px; border-radius: 50%; background: ${INK}; box-shadow: 0 0 0 3px rgba(62,230,196,.35); }
.m3-seg { display: inline-flex; padding: 3px; border-radius: 999px; background: rgba(255,255,255,.04); border: 1px solid rgba(255,255,255,.1); }
.m3-seg button { font: 600 11px ${MONO}; letter-spacing: .06em; color: ${DIM}; background: none; border: 0; padding: 6px 11px; border-radius: 999px; cursor: pointer; white-space: nowrap; }
.m3-seg button[aria-pressed="true"] { color: #05070b; background: ${ACCENT}; }
.m3-seg .lab { align-self: center; font-size: 10px; color: ${DIM}; letter-spacing: .14em; padding: 0 8px 0 6px; }
@media (pointer: coarse) { .m3-pad { display: block; } .m3-ctl { display: none; } .m3-pill { display: none !important; } .m3-hint { bottom: 160px; } .m3-power { bottom: 200px; } .m3-toss { padding: 20px 20px 14px calc(20px + .22em); } .m3-toss b { font-size: 19px; } }
@media (max-width: 640px) { .m3-so { left: 10px; top: 58px; } .m3-bug { left: 10px; top: 10px; font-size: 12px; } .m3-bug .row { height: 32px; } .m3-bug .t { padding: 0 8px; } .m3-flash { font-size: 30px; }
  .m3-rinfo { display: none; } .m3-rtag { left: 10px; top: 10px; } }
` };

// Three minutes, the clock running to ninety.
const TIME = 180;
// How long a goal's replay is held to skip it; how long after the hold my goal's view is up (its glide in included)
// before the camera glides back out to the match's view for the replay.
const SKIP = 0.8, KEEP_UP = 2.8;
// Under the way out of a goal's replay (skipped or played out) everyone walks back and the ball is brought to the spot,
// out of sight, at BACK_PACE times the match's pace and never more than BACK_MOST steps a frame; the screen stays covered
// for them up to BACK_WAIT seconds more, then whatever is left is played as it comes.
const BACK_PACE = 24, BACK_MOST = 64, BACK_WAIT = 1;
// My goal's view a step to the side of me when I am this near its middle, so it never looks out over my back; never
// nearer me than KEEP_CLEAR across, nor nearer the ball in the net than BALL_CLEAR (whoever fetches it walks round it).
const KEEP_SIDE = 0.9, KEEP_CLEAR = 0.45, BALL_CLEAR = 1;
const KEYS = { pass: ['KeyJ'], shoot: ['KeyK'], cross: ['KeyL'], save: ['Space'] };
const LEVEL = { easy: 0.72, normal: 1, hard: 1.32 };
const NAMES = ['BEHI', 'BOTS'];

// My look in the house, for the head my 22 wears (never a hood on the pitch).
function myLook() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem('loft.look') || 'null'); } catch (e) { raw = null; }
  return sanitizeLook(raw, { unlocked: ['visor'], mosaic: true });
}

// Each side's kit as a player wears it.
function kitFor(kits, team, keeper) {
  const k = team ? kits.away : kits.home, face = team ? '#ff9a52' : '#3ee6c4';
  return keeper
    ? { shirt: k.keeper, trim: k.keeperTrim, shorts: '#15161b', socks: k.keeper, boots: k.boots, ink: k.keeperTrim, skin: '#d4d1c9', face }
    : { shirt: k.shirt, trim: k.trim, shorts: k.shorts, socks: k.socks, boots: k.boots, ink: k.ink, skin: '#d4d1c9', face };
}

// The pitch, the ground and the ten players, built a frame at a time so opening never holds the page.
// My head goes on the player I am: our keeper in goal, our 22 when I play the whole team (and in the house's replay).
async function makeArena(stage, canvas, { phone, kits, progress, keeper = false }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, phone ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.3, 500);
  const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
  const stadium = makeStadium(scene, { half: HALF, wide: WIDE, phone, kits: [kits.home, kits.away] });
  progress(0.3); await nextFrame();
  const src = await loadFootballers();
  progress(0.55); await nextFrame();
  const look = myLook();
  const squad = makeSquadKit(src, { heads: { 0: 'visor', 1: 'tv' }, cut: 'shorts' });
  const template = newMatch(), players = [], blobs = [];
  for (const p of template.players) {
    const mine = p.team === 0 && (keeper ? p.role === 'keeper' : p.num === 22);
    const f = makeFootballer(squad, kitFor(kits, p.team, p.role === 'keeper'), { team: p.team, keeper: p.role === 'keeper', num: p.num, head: mine ? look.head : undefined, visor: mine ? look.visor : 'teal' });
    scene.add(f.root); players.push(f);
    blobs.push(stadium.blob(1.1));
    if (players.length % 3 === 0) { progress(0.55 + players.length * 0.035); await nextFrame(); }
  }
  // The referee and his assistant in the officials' kit with the emoji head, the card or the flag in the right hand.
  const ofKit = { ...officialKit(kits), skin: '#d4d1c9' }, officials = [], officialBlobs = [];
  for (const o of template.officials) {
    officials.push(makeFootballer(squad, ofKit, { team: 0, keeper: false, num: 0, head: 'emoji', prop: o.job === 'ref' ? 'card' : 'flag' }));
    scene.add(officials.at(-1).root); officialBlobs.push(stadium.blob(1.1));
  }
  progress(0.95); await nextFrame();
  // The ring under whoever you are.
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.56, 40), new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 3; scene.add(ring);
  // An offside call on the grass: the line the ball was played on, the gap he stood past it shaded, a ring on him.
  const flat = (geo, colour) => { const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); o.rotation.x = -Math.PI / 2; o.position.y = 0.016; o.renderOrder = 2; o.visible = false; o.name = 'offside call'; scene.add(o); return o; };
  const callLine = flat(new THREE.PlaneGeometry(0.08, WIDE * 2), '#f4f6fb'), callGap = flat(new THREE.PlaneGeometry(1, WIDE * 2), '#ff8a3d'), callRing = flat(new THREE.RingGeometry(0.46, 0.58, 40), '#ff8a3d');
  let callShown = 0;
  // Where a penalty I take is aimed: a ring on the goal mouth, facing me.
  const aimRing = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.23, 40), new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.95, depthTest: false, toneMapped: false }));
  aimRing.add(new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), aimRing.material));
  aimRing.renderOrder = 4; aimRing.visible = false; scene.add(aimRing);
  const layout = () => { const r = stage.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); };
  layout();
  return {
    renderer, scene, camera, stadium, players, officials, squad, ring, layout,
    // Player `i` dressed again with my head or without it (my own save replayed: my head on our keeper, not our 22).
    rehead(i, mine) {
      const p = template.players[i], f = makeFootballer(squad, kitFor(kits, p.team, p.role === 'keeper'), { team: p.team, keeper: p.role === 'keeper', num: p.num, head: mine ? look.head : undefined, visor: mine ? look.visor : 'teal' });
      scene.remove(players[i].root); scene.add(f.root); players[i] = f;
    },
    // Players and ball from the match (or a replay's frame), `you` ringed; a player sent off stands by the far touchline.
    sync(sim, dt, you, celebrate = null) {
      for (let i = 0; i < players.length; i++) {
        const p = sim.squad[i], f = players[i];
        f.root.position.x = p.x; f.root.position.z = -p.y;
        f.root.rotation.y = p.face + Math.PI / 2;
        f.update(p, dt, { celebrate: celebrate === p });
        blobs[i].position.set(p.x, 0.012, -p.y);
      }
      sim.officials.forEach((o, i) => {
        const f = officials[i];
        f.root.position.x = o.x; f.root.position.z = -o.y; f.root.rotation.y = o.face + Math.PI / 2;
        f.update(o, dt);
        officialBlobs[i].position.set(o.x, 0.012, -o.y);
      });
      ring.visible = !!you;
      if (you) ring.position.set(you.x, 0.02, -you.y);
      squad.faces.tick(performance.now());
      stadium.update(performance.now() / 1000, dt, sim.ball);
    },
    // The offside call while play is stopped for it (`call`: { x, was, by } in metres along the pitch, or null), faded
    // in, and out over the stop's last moments (`wait`) so it is gone when play goes on.
    drawCall(call, wait, dt) {
      const goal = call ? Math.min(1, wait / 0.3) : 0;
      callShown = goal < callShown ? goal : Math.min(goal, callShown + dt * 4);
      for (const o of [callLine, callGap, callRing]) { o.visible = callShown > 0; o.material.opacity = callShown * (o === callGap ? 0.32 : 0.95); }
      if (!call) return;
      callLine.position.x = call.x;
      callGap.position.x = (call.x + call.was) / 2; callGap.scale.x = Math.max(0.05, Math.abs(call.was - call.x));
      callRing.position.set(call.by.x, 0.018, -call.by.y);
    },
    // The aim ring on the goal mouth at `aim` ({ y, z }) of the goal at `gx`, or hidden.
    drawAim(aim, gx) {
      aimRing.visible = !!aim;
      if (!aim) return;
      aimRing.position.set(gx - Math.sign(gx) * 0.03, aim.z, -aim.y); aimRing.rotation.y = -Math.sign(gx) * Math.PI / 2;
    },
    destroy() { scene.traverse(o => { o.geometry?.dispose?.(); }); renderer.dispose(); renderer.forceContextLoss(); },
  };
}

// The cameras. Low broadcast: near the touchline and low, following the ball along and across. Behind: you, looking up
// the pitch. Goal: behind BEHI FC's goal, for the save of the week. Wide: the high broadcast. Line: high over the near
// touchline square to an offside line, the whole width in view. Card: close and low, side on to a card being shown (from
// `ball.nx, ny`, the near side of the referee and the player). Walkup: high over the near touchline square to a
// penalty's spot as the taker walks to his mark; spot: low behind his mark, over his shoulder, taken or kept; keep: in
// my goal under its roof, looking out to the spot, once one I kept is over (all three given the goal as `ball`; keep
// also where I am across it, as its y). Shooter: a goal's replay from behind where it was struck.
// `ball`: the ball, or what the camera is turned to.
function aimCamera(camera, mode, ball, you, state, dt, snap, phone) {
  const k = snap ? 1 : 1 - Math.exp(-dt * 3), tmp = new THREE.Vector3();
  if (mode !== 'keep') state.keepSide = 0;
  if (mode === 'close') {
    // In goal, the camera leans toward your goal so you are in the picture while the ball is in your half.
    const lean = state.keeper && you ? THREE.MathUtils.clamp((ball.x - you.x) / 30, 0, 1) * 0.45 : 0;
    let x = THREE.MathUtils.clamp(ball.x * 0.95 * (1 - lean) + (you ? you.x : 0) * lean, -HALF + 4, HALF - 4);
    if (state.keeper && you) {
      // In goal the view slides with the ball but never so far that I leave it: I stay a little inside its edge.
      const half = Math.tan(THREE.MathUtils.degToRad((phone ? 38 : 30) / 2)) * camera.aspect * (phone ? 21 : 19), edge = Math.max(0, half - (phone ? 1.2 : 2.5));
      x = you.x < 0 ? Math.min(x, you.x + edge) : Math.max(x, you.x - edge);
    }
    state.pos.lerp(tmp.set(x, phone ? 9.5 : 8.5, -ball.y * 0.6 + (phone ? 19 : 17)), k);
    state.look.lerp(tmp.set(x, 0.4, -ball.y * 0.9 + 0.5), k);
    camera.fov = phone ? 38 : 30;
  } else if (mode === 'goal') {
    // Between the net and the boards, a little above the bar (of BEHI FC's goal, or the one at `ball.gx`).
    const g = ball.gx ?? -HALF;
    state.pos.lerp(tmp.set(g + Math.sign(g) * 1.75, 2.5, -ball.y * 0.25), k);
    state.look.lerp(tmp.set(ball.x * 0.5 + g * 0.35, 0.9, -ball.y * 0.6), k);
    camera.fov = 52;
  } else if (mode === 'shooter') {
    // Low behind where a goal was struck from, down the line of the shot to the goal at `ball.gx`.
    const dx = ball.x - ball.gx, dy = ball.y, d = Math.hypot(dx, dy) || 1;
    state.pos.lerp(tmp.set(ball.x + (dx / d) * 4.5, 1.9, -(ball.y + (dy / d) * 4.5)), k);
    state.look.lerp(tmp.set(ball.gx, 0.9, -ball.y * 0.15), k);
    camera.fov = phone ? 58 : 44;
  } else if (mode === 'card') {
    state.pos.lerp(tmp.set(ball.x + ball.nx * 7.5, 3.4, -(ball.y + ball.ny * 7.5)), k);
    state.look.lerp(tmp.set(ball.x, 1, -ball.y), k);
    camera.fov = phone ? 52 : 34;
  } else if (mode === 'spot' || mode === 'keep') {
    // Behind the taker's mark and over his right shoulder, so the keeper stays in view beside him. In my goal: across it
    // as keepAcross says (`ball.y`, where I am across).
    const s = Math.sign(ball.x), spot = mode === 'spot';
    state.pos.lerp(tmp.set(ball.x - s * (spot ? 11.4 : -0.4), spot ? 2 : 1.5, spot ? s * 0.8 : -keepAcross(ball, state)), k);
    state.look.lerp(tmp.set(ball.x - s * (spot ? 0 : 6), 0.9, 0), k);
    camera.fov = spot ? (phone ? 62 : 40) : (phone ? 78 : 64);
  } else if (mode === 'walkup') {
    // High over the near touchline, square to the spot, so the taker walks across the view to his mark, never at it.
    const s = Math.sign(ball.x);
    state.pos.lerp(tmp.set(ball.x - s * 8, 7, 14), k);
    state.look.lerp(tmp.set(ball.x - s * 8, 0.4, 0), k);
    camera.fov = phone ? 60 : 42;
  } else if (mode === 'line') {
    state.pos.lerp(tmp.set(ball.x, 12, 24), k);
    state.look.lerp(tmp.set(ball.x, 0, 0), k);
    camera.fov = phone ? 48 : 44;
  } else if (mode === 'behind' && you) {
    const d = you.team ? -1 : 1;
    state.pos.lerp(tmp.set(you.x - d * 9, 4.6, -you.y * 0.85), k);
    state.look.lerp(tmp.set((you.x + ball.x) / 2 + d * 6, 0.6, -(you.y + ball.y) / 2), k);
    camera.fov = 50;
  } else {
    const x = THREE.MathUtils.clamp(ball.x * 0.92, -HALF + 6, HALF - 6);
    state.pos.lerp(tmp.set(x, 11.5, 22), k);
    state.look.lerp(tmp.set(x, 0, -1.5 - ball.y * 0.6), k);
    camera.fov = 28;
  }
  camera.position.copy(state.pos); camera.lookAt(state.look); camera.updateProjectionMatrix();
}

// My goal's view, where it stands across the goal (in the match's y): a step to the side of me away from the ball in
// the net (whoever fetches it, me too, walks the other way; with it beside me, the side toward the middle), or my other
// side when the post pins it on me (or past me) or by the ball there; past the ball if it lies on that side. Kept as I
// cross the middle, and a step from anyone else at its depth, on the side of him it is on, or his inner side when the
// post pins it on him: it never passes through anybody.
function keepAcross(ball, state) {
  const ky = ball.y, by = ball.by, at = Math.sign(ball.x) * (HALF + 0.4), now = -state.pos.z, most = GOAL_W / 2 - 0.4;
  const spot = s => {
    let y = s < 0 ? Math.min(0, ky - KEEP_SIDE) : Math.max(0, ky + KEEP_SIDE);
    if (by != null && (by - ky) * s > 0 && Math.abs(y - by) < BALL_CLEAR) y = by + s * BALL_CLEAR;
    return THREE.MathUtils.clamp(y, -most, most);
  };
  const room = s => { const y = spot(s); return (y - ky) * s >= KEEP_CLEAR && (by == null || ((y - ky) * (y - by) > 0 && Math.abs(y - by) >= BALL_CLEAR - 0.01)); };
  if (!state.keepSide) {
    const s = by != null && Math.abs(by - ky) > 0.3 ? -Math.sign(by - ky) : ky >= 0 ? -1 : 1;
    state.keepSide = room(s) || !room(-s) ? s : -s;
  }
  let y = spot(state.keepSide);
  for (let n = 0; n < 3; n++) {
    const p = (ball.near || []).find(q => Math.abs(q.x - at) < 1.2 && Math.abs(y - q.y) < KEEP_SIDE - 0.01);
    if (!p) break;
    const d = now >= p.y ? 1 : -1;
    y = THREE.MathUtils.clamp(p.y + d * KEEP_SIDE, -most, most);
    if (Math.abs(y - p.y) < KEEP_CLEAR) y = THREE.MathUtils.clamp(p.y - d * KEEP_SIDE, -most, most);
  }
  return y;
}

// `loader`: the loading screen (matchscreens.js makeLoader), already up.
export function mount(body, api, mode, loader) {
  injectStyles(STYLE);
  const keeper = mode === 'keeper', replay = mode === 'replay', phone = matchMedia('(pointer: coarse)').matches;
  const kits = pairKits(homeKitId(), awayKitId()), level = LEVEL[levelId()] || 1;
  const stage = h('div', { class: 'm3-stage' }), canvas = h('canvas', { 'aria-label': replay ? 'The save of the week' : `The match, playing ${keeper ? 'in goal' : 'the whole team'}` });
  const flash = h('div', { class: 'm3-flash' });
  stage.append(canvas, flash);
  body.append(stage);
  const progress = loader.progress;

  let arena = null, m = null, you = null, ready = false, raf = 0, last = performance.now(), acc = 0, left = TIME, over = false, destroyed = false, paused = false, auto = false;
  let film = null, gr = null, goalSeen = null, holdT = 0, holdId = null, glide = null;
  let rec = null, kept = 0, camMode = 'close', flashT = 0, celebrate = 0, scorer = null, stats = null, card = null, ctlOpen = true, moved = 0, switchCool = 0, cardsShown = '', penWas = null, penView = '', soShown = '', soFrom = null;
  const cam = { pos: new THREE.Vector3(0, 9, 20), look: new THREE.Vector3(), keeper: mode === 'keeper' };
  const keys = new Set(), pulses = new Set(), held = { pass: false, shoot: false, cross: false, save: false }, down = new Set(), stick = { x: 0, y: 0 };

  // ---------- the match's screen: score bug, controls card, touch pad ----------
  const chip = kt => h('span', { class: 'kit', style: `--a:${kt.shirt};--b:${kt.trim}` });
  const scoreEl = h('span', { class: 's', text: '0 : 0' }), clockEl = h('span', { class: 'ck', text: "0'" }), timeBar = h('i');
  // Each side's cards beside its name, one for each player booked with his number on it: yellow, or red (a second
  // yellow shows the yellow behind it).
  const cardsEl = [h('span', { class: 'cards', 'aria-label': `${NAMES[0]} cards` }), h('span', { class: 'cards', 'aria-label': `${NAMES[1]} cards` })];
  const bug = h('div', { class: 'm3-bug', role: 'status', 'aria-live': 'polite' },
    h('div', { class: 'row' }, h('span', { class: 't' }, chip(kits.home), NAMES[0], cardsEl[0]), scoreEl, h('span', { class: 't' }, cardsEl[1], NAMES[1], chip(kits.away)), clockEl),
    h('div', { class: 'bar' }, timeBar));
  const k = (t, c = '') => h('kbd', { class: c, text: t }), s = t => h('span', { text: t });
  const ctl = h('div', { class: 'm3-ctl', role: 'note', 'aria-label': 'Controls' },
    h('h4', { text: keeper ? 'Controls · in goal' : 'Controls · the whole team' }),
    keeper
      ? h('div', { class: 'grid' }, k('WASD'), s('move'), k('Space', 'k2'), s('save, dive'), k('J'), s('throw it out'), k('L'), s('kick it long'), k('K'), s('kick it'), k('J', 'k2'), s('call for it'), k('C'), s('camera'), k('H'), s('this card'), k('Esc'), s('leave'))
      : h('div', { class: 'grid' }, k('WASD'), s('move'), k('J'), s('pass'), k('K'), s('shoot'), k('L'), s('cross'), k('J', 'k2'), s('switch player'), k('K', 'k2'), s('tackle'), k('C'), s('camera'), k('H'), s('this card'), k('Esc'), s('leave')),
    h('p', { text: keeper ? 'Hold a way as you dive to pick a side. Without the ball, J calls for it. C changes the view.' : 'You play whoever is nearest the ball. Hold K to shoot: the longer you hold, the harder. Without the ball, J switches player and K tackles. C changes the view.' }));
  const pill = h('button', { class: 'm3-pill', type: 'button', onclick: () => showCtl(true) }, 'Controls', h('kbd', { text: 'H' }));
  const joy = h('div', { class: 'm3-joy', 'aria-label': 'Move' }, h('i'));
  const actBtn = (key, label, x, y, big = false) => {
    const b = h('button', { class: `m3-act${big ? ' big' : ''}`, type: 'button', style: `right:${x}px;bottom:${y}px`, text: label });
    const on = v => e => { e.preventDefault(); if (v) held[key] = true; if (v) down.add(key); else down.delete(key); b.classList.toggle('down', v); };
    b.addEventListener('pointerdown', on(true)); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, on(false));
    return b;
  };
  // The pass button says what it does now (phones have no controls card): in goal it throws the ball out or calls for
  // it; on the whole team it passes, or switches player when we do not have the ball.
  const passBtn = actBtn('pass', keeper ? 'CALL' : 'PASS', 100, 4), crossBtn = actBtn('cross', keeper ? 'LONG' : 'CROSS', 6, 98);
  const shootBtn = actBtn('shoot', 'SHOOT', 0, 0, true), saveBtn = actBtn('save', 'SAVE', 0, 0, true);
  const pad = h('div', { class: 'm3-pad' }, joy, h('div', { class: 'm3-acts' }, keeper ? saveBtn : shootBtn, passBtn, crossBtn, keeper ? shootBtn : saveBtn));
  // In a penalty the pad has the one button it needs (shoot taking it, save keeping it), none while the taker walks up
  // ('wait'); otherwise the mode's own.
  const padFor = role => { for (const [b, on] of [[shootBtn, role ? role === 'take' : !keeper], [saveBtn, role ? role === 'keep' : keeper], [passBtn, !role], [crossBtn, !role]]) b.style.display = on ? '' : 'none'; };
  padFor(null);
  // What to press in a penalty, on a computer and on a phone, and the power held for one I take.
  const hint = h('div', { class: 'm3-hint', role: 'status' }), power = h('div', { class: 'm3-power', role: 'meter', 'aria-label': 'Power' }, h('i'));
  // Who kicks first in a shootout: a coin in both sides' colours spun, landing on theirs, and their name.
  const toss = h('div', { class: 'm3-toss', role: 'status' }, h('div', { class: 'coin' }, h('i', { style: `--a:${kits.home.shirt};--b:${kits.home.trim}` }), h('i', { class: 'back', style: `--a:${kits.away.shirt};--b:${kits.away.trim}` })), h('b'));
  function showToss(first) {
    toss.style.setProperty('--end', first === 0 ? '1080deg' : '1260deg');
    toss.style.setProperty('--c', first === 0 ? ACCENT : '#ff9a52'); toss.style.setProperty('--g', first === 0 ? 'rgba(62,230,196,.5)' : 'rgba(255,154,82,.5)');
    toss.lastChild.textContent = `${first === 0 ? 'BEHI FC' : 'BOTS'} KICK FIRST`;
    toss.classList.remove('on'); void toss.offsetWidth; toss.classList.add('on');
  }
  // The shootout's kicks so far: a dot for each of five a side (more in sudden death), filled for a goal, red for a miss.
  const soEl = h('div', { class: 'm3-so', role: 'status', 'aria-label': 'Penalties' });
  // A goal's replay: the way into it, its REPLAY tag, the lower third with the goal's facts, and how to skip it.
  const hud = makeReplayHud({ phone });
  function drawShootout() {
    const so = m.so, key = so ? so.st.kicks.map(k => k.by[0] + k.result[0]).join('') : '';
    soEl.classList.toggle('on', !!so);
    if (!so || key === soShown) return;
    soShown = key;
    const row = by => { const ks = so.st.kicks.filter(k => k.by === by), n = Math.max(5, ks.length);
      return h('span', { class: 'dots' }, ...Array.from({ length: n }, (_, i) => h('i', { class: ks[i] ? (ks[i].result === 'goal' ? 'goal' : 'miss') : '' }))); };
    const t = tally(so.st);
    soEl.replaceChildren(h('h5', { text: `PENALTIES ${t.you} : ${t.them}` }), h('span', { text: NAMES[0] }), row('you'), h('span', { text: NAMES[1] }), row('them'));
  }
  const HINTS = phone ? { take: 'Drag to aim, hold SHOOT for power, let go', keep: 'Drag along your line, SAVE with a way to dive' }
    : { take: '<kbd>WASD</kbd> aim, hold <kbd>K</kbd> for power, let go', keep: '<kbd>A</kbd><kbd>D</kbd> along your line <kbd>Space</kbd> and a way to dive' };
  if (!replay) stage.append(bug, ctl, pill, pad, hint, power, soEl, toss, ...hud.els);
  {
    let id = null, cx = 0, cy = 0;
    const move = e => { if (e.pointerId !== id) return; const dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy), mm = Math.min(1, d / 46); stick.x = d ? (dx / d) * mm : 0; stick.y = d ? (-dy / d) * mm : 0; joy.firstChild.style.transform = `translate(${stick.x * 34}px, ${-stick.y * 34}px)`; };
    joy.addEventListener('pointerdown', e => { id = e.pointerId; joy.setPointerCapture(id); const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; move(e); });
    joy.addEventListener('pointermove', move);
    const end = e => { if (e.pointerId !== id) return; id = null; stick.x = stick.y = 0; joy.firstChild.style.transform = ''; };
    joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
  }
  function showCtl(v) { ctlOpen = v; ctl.classList.toggle('off', !v); pill.classList.toggle('on', !v); moved = 0; }
  // Held anywhere on the screen, a goal's replay is skipped.
  stage.addEventListener('pointerdown', e => { if (gr) holdId = e.pointerId; });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) stage.addEventListener(t, e => { if (e.pointerId === holdId) holdId = null; });
  // A call across the screen: in our colour, orange when it goes against us, a card's in its own (`text` may be a list
  // with a part in another). `plate`: on a dark plate, for the shootout's result, which lands over the boards.
  function say(text, tone = '', plate = false) { flash.replaceChildren(...[text].flat()); for (const t of ['bad', 'yellow', 'red']) flash.classList.toggle(t, tone === t || (tone === true && t === 'bad')); flash.classList.toggle('plate', plate); flash.classList.add('on'); flashT = 1.6; }
  function drawCards() {
    const key = m.cards.map(c => c.id + c.card).join();
    if (key === cardsShown) return;
    cardsShown = key;
    cardsEl.forEach((el, team) => {
      const mine = m.cards.filter(c => c.team === team);
      el.replaceChildren(...mine.map(c => h('i', { class: c.card === 'red' ? (c.second ? 'red second' : 'red') : '', text: String(c.num) })));
      el.setAttribute('aria-label', `${NAMES[team]} cards: ${mine.map(c => `${c.num} ${c.second ? 'second yellow, red' : c.card}`).join(', ') || 'none'}`);
    });
  }
  const release = () => { keys.clear(); for (const n of Object.keys(held)) held[n] = false; stick.x = stick.y = 0; };
  addEventListener('blur', release);

  // ---------- the replay's screen ----------
  let clip = null, rt = 0, rspeed = 'auto', rplaying = true, ractors = null;
  const rline = h('div', { class: 'line', role: 'slider', 'aria-label': 'Where in the replay' }, h('i'), h('u'), h('b'));
  const rplay = h('button', { class: 'play', type: 'button', 'aria-label': 'Pause' });
  const seg = (label, items, get, set) => {
    const wrap = h('div', { class: 'm3-seg', role: 'group', 'aria-label': label }, h('span', { class: 'lab', text: label.toUpperCase() }));
    const draw = () => wrap.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === get())));
    for (const [v, t] of items) wrap.append(h('button', { type: 'button', 'data-v': v, text: t, onclick: () => { set(v); draw(); } }));
    draw(); return wrap;
  };
  const rinfo = h('div', { class: 'm3-rinfo' }), rtag = h('div', { class: 'm3-rtag' }, h('b', { text: 'SAVE OF THE WEEK' }), h('span'));
  if (replay) stage.append(rtag, h('div', { class: 'm3-rlive' }, h('i'), 'REPLAY'), rinfo,
    h('div', { class: 'm3-rbar' }, rplay, rline,
      seg('Speed', [['auto', 'Auto'], ['1', '1x'], ['0.5', '0.5x'], ['0.25', '0.25x']], () => rspeed, v => { rspeed = v; }),
      seg('Angle', [['close', 'Broadcast'], ['goal', 'Behind the goal'], ['wide', 'Wide']], () => camMode, v => { camMode = v; aim(0, true); })));
  const playIcon = () => { rplay.innerHTML = rplaying ? '<svg width="14" height="14" viewBox="0 0 14 14"><rect x="2" y="1" width="3.5" height="12" rx="1" fill="currentColor"/><rect x="8.5" y="1" width="3.5" height="12" rx="1" fill="currentColor"/></svg>' : '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M3 1.5v11l9-5.5z" fill="currentColor"/></svg>'; rplay.setAttribute('aria-label', rplaying ? 'Pause' : 'Play'); };
  rplay.onclick = () => { if (clip && rt >= clip.frames.length - 1) rt = 0; rplaying = !rplaying; playIcon(); };
  playIcon();
  rline.addEventListener('pointerdown', e => { if (!clip) return; const r = rline.getBoundingClientRect(); rt = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (clip.frames.length - 1); });

  // ---------- building ----------
  (async () => {
    await loader.shown;
    if (destroyed) return;
    if (replay) {
      // This week's save (the house's, or mine when it is better), the house's match played on in slices while the
      // ground is built if the house's spare moments have not finished it yet.
      const work = new Promise(done => {
        weekSave.get().then(done);
        const slice = () => { if (destroyed) return done(null); if (!weekSave.stats.done) { weekSave.pump(6); requestAnimationFrame(slice); } };
        slice();
      });
      arena = await makeArena(stage, canvas, { phone, kits, progress: v => progress(v * 0.8) });
      progress(0.8);
      clip = await work;
    } else {
      arena = await makeArena(stage, canvas, { phone, kits, progress, keeper });
    }
    if (destroyed) { arena?.destroy(); return; }
    m = newMatch({ kickoff: keeper ? 1 : 0 }); m.level = level;
    you = keeper ? m.players.find(p => p.team === 0 && p.role === 'keeper') : replay ? null : m.players.find(p => p.team === 0 && p.num === 22);
    if (replay && clip?.who === 'you') { arena.rehead(m.squad.findIndex(p => p.team === 0 && p.role === 'keeper'), true); arena.rehead(m.squad.findIndex(p => p.team === 0 && p.num === 22), false); }
    if (replay) setupReplay();
    arena.sync(replay ? ractors : m, 0, you);
    aim(0, true);
    // Every shader built off the frame and every picture sent to the card a slice at a time, as the house does, so the
    // loading screen keeps moving and the first frame has nothing left to build.
    const r = arena.renderer, mats = new Set(), pics = new Set();
    arena.scene.traverse(o => { for (const mt of [].concat(o.material || [])) { mats.add(mt); for (const v of Object.values(mt)) if (v?.isTexture && !v.isRenderTargetTexture) pics.add(v); } });
    r.compile(arena.scene, arena.camera);
    await useAhead(r, mats, { logs: true, rest: breathe, stale: () => destroyed });
    await inSlices([...pics], t => { if (!destroyed) r.initTexture(t); }, { rest: breathe });
    if (destroyed) return;
    r.render(arena.scene, arena.camera);
    await loader.done();
    if (destroyed) return;
    if (!replay) start();
    ready = true;
  })().catch(e => { if (destroyed) return; console.error(e); loader.fail(); });
  const ro = new ResizeObserver(() => arena?.layout()); ro.observe(stage);

  function start() {
    card?.remove(); card = null;
    if (m.clock > 0) { Object.assign(m, newMatch({ kickoff: keeper ? 1 : 0 })); m.level = level; you = keeper ? m.players.find(p => p.team === 0 && p.role === 'keeper') : m.players.find(p => p.team === 0 && p.num === 22); }
    film = makeFilm(); gr = null; goalSeen = null; holdT = 0; holdId = null; glide = null;
    stage.classList.remove('m3-goalrep'); hud.clear();
    left = TIME; over = false; cardsShown = null; penWas = null; penView = ''; soShown = ''; soFrom = null; toss.classList.remove('on'); stats = { goals: 0, shots: 0, passes: 0, tackles: 0, saves: 0, conceded: 0, catches: 0, throws: 0 };
    // In goal, each save is filmed and offered as my save of the week (kept only when it is my best this week).
    rec = keeper ? makeRecorder({ length: TIME, clock: () => TIME - left }) : null; kept = 0;
    showCtl(true);
  }

  // ---------- the person's input ----------
  const fwd = new THREE.Vector3();
  const near = (p, b) => Math.hypot(p.x - b.x, p.y - b.y);
  function nearestMate(exclude = null) {
    return m.players.filter(p => p.team === 0 && p.role !== 'keeper' && p !== exclude && !p.down).sort((a, b) => near(a, m.ball) - near(b, m.ball))[0];
  }
  // The whole team: who you are follows the ball. A pass you make hands you the one it goes to; one of ours on the ball
  // is you; while they have it or it is loose, the one nearest it, changing only when another is clearly nearer.
  function follow(dt) {
    // A penalty is mine either way: I take ours and keep theirs; after it I am back to my part.
    if (m.pen && !m.pen.result) { you = m.pen.team === 0 ? m.pen.taker : m.pen.keeper; return; }
    if (keeper) { you = m.players.find(p => p.team === 0 && p.role === 'keeper'); return; }
    switchCool = Math.max(0, switchCool - dt);
    if (you.off || you.role === 'keeper') { you = nearestMate() || m.players.find(p => p.team === 0 && p.role !== 'keeper'); switchCool = 0.6; return; }
    if (m.pass?.to && m.pass.from === you && m.pass.to.team === 0 && m.pass.to.role !== 'keeper') { you = m.pass.to; switchCool = 0.8; return; }
    if (m.owner && m.owner.team === 0 && m.owner.role !== 'keeper') { you = m.owner; return; }
    if (switchCool > 0 || m.owner === you) return;
    const n = nearestMate();
    if (n && n !== you && near(n, m.ball) + 1.5 < near(you, m.ball)) { you = n; switchCool = 0.6; }
  }
  function control() {
    const kx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + stick.x;
    const ky = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) + stick.y;
    arena.camera.getWorldDirection(fwd);
    const fx = fwd.x, fy = -fwd.z, fl = Math.hypot(fx, fy) || 1, ux = fx / fl, uy = fy / fl;
    let mx = ky * ux + kx * uy, my = ky * uy - kx * ux;
    const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
    const c = { player: you, mx, my };
    for (const a of ['pass', 'shoot', 'cross', 'save']) c[a] = pulses.has(a) || held[a];
    // Shoot held down: a penalty's power, or a shot's.
    c.charge = keys.has('KeyK') || down.has('shoot');
    pulses.clear(); for (const a of Object.keys(held)) held[a] = false;
    // On the whole team, Space is the switch: to whoever else is nearest the ball.
    // On the whole team, J without the ball switches to whoever else is nearest it, and keeps me there a moment
    // before I am handed back to the nearest; Space does nothing here.
    const pen = m.pen && !m.pen.result;
    // Keeping one, the view faces me from behind the taker: up on the screen is up for a dive, toward the play.
    if (pen && you === m.pen.keeper) c.mx = -c.mx;
    if (!keeper && !pen && c.pass && m.owner !== you) { const n = nearestMate(you); if (n) { you = n; c.player = n; switchCool = 2.5; } c.pass = false; }
    if (!keeper && !(pen && you === m.pen.keeper)) c.save = false;
    if (ml > 0.1) moved++;
    return c;
  }

  function onEvents(evs) {
    for (const e of evs) {
      // The referee's calls: advantage played on, the whistle for a free kick or a penalty, a card, a sending off.
      if (e.kind === 'foul' && e.advantage) say('ADVANTAGE');
      if (e.kind === 'whistle') say(e.for === 'penalty' ? 'PENALTY' : 'FOUL', e.team !== 0);
      if (e.kind === 'offside') say('OFFSIDE', e.by.team === 0);
      if (e.kind === 'foul' && e.card) {
        const pen = e.penalty && !e.advantage ? ' · PENALTY' : '';
        say(e.card === 'red' ? (e.second ? [h('span', { class: 'yellow', text: 'SECOND YELLOW' }), ` · RED${pen}`] : `RED CARD${pen}`) : `YELLOW CARD${pen}`, e.card);
      }
      if (e.kind === 'abandoned') finish(e.team);
      // A shootout's kick (a match's penalty says nothing when it is saved or missed).
      if (e.kind === 'kick') {
        say(e.result === 'goal' ? 'GOAL' : e.result === 'saved' ? 'SAVED' : 'MISSED', (e.result === 'goal') === (e.team === 1));
        arena.stadium.sees(e.result === 'goal' ? 'goal' : 'save', e.result === 'goal' ? e.team : 1 - e.team);
        if (e.result === 'goal') arena.stadium.goal(m.so.goal > 0 ? 0 : 1, m.ball.y, m.ball.z);
      }
      if (e.kind === 'shootout') { say(`${NAMES[e.winner]} WIN`, e.winner === 1, true); arena.stadium.sees('goal', e.winner); celebrate = 6; }
      if (e.kind === 'save' && m.so) continue;
      if (e.kind === 'goal' || e.kind === 'shot' || e.kind === 'save') arena.stadium.sees(e.kind, e.kind === 'goal' ? e.team : e.by.team);
      if (e.kind === 'goal') {
        const ours = e.team === 0;
        if (ours && e.by && e.by.team === 0 && !keeper) { stats.goals++; api.emit('goal', { by: 'you' }); }
        if (!ours) stats.conceded++;
        say('GOAL', !ours); arena.stadium.goal(e.team, m.ball.y, m.ball.z); celebrate = 3; scorer = e.by && e.by.team === e.team ? e.by : null;
        arena.stadium.score(`BEHI ${m.score[0]} - ${m.score[1]} BOTS`);
        // Its replay after the celebration, the kickoff held for it (not in the bots' matches for the tests).
        if (!auto) { m.hold = true; film.goal(); goalSeen = { ...e, at: m.clock, minute: Math.min(90, Math.floor(((TIME - left) / TIME) * 90)) }; }
      }
      if (e.kind === 'save' && e.by.team === 0 && keeper) { stats.saves++; if (e.held) stats.catches++; }
      if (e.by && e.by.team === 0 && (keeper ? e.by === you : true) && !m.so) {
        if (e.kind === 'shot') stats.shots++;
        if (e.kind === 'pass') stats.passes++;
        if (e.kind === 'tackle' && e.won) stats.tackles++;
        if (e.kind === 'throw' || e.kind === 'punt') stats.throws++;
      }
      if (['kickoff', 'kickin', 'goalkick', 'corner', 'freekick', 'penalty'].includes(e.kind)) cut();
    }
  }

  // While play is stopped the camera turns to the call: square to the offside line, close on a card being shown, then
  // with a player sent off as he walks off.
  function view() {
    if (replay) return { mode: camMode, at: ractors.ball };
    if (m.call && m.phase === 'stop') return { mode: 'line', at: { x: m.call.x, y: 0 } };
    // A penalty, taken or kept: high while the taker walks to his mark, then from behind him until the ball has been
    // dead a moment; then, one I kept that went in, from my goal as he goes, and back out to the ball for its replay.
    if (m.pen) { const pm = penMode(); return { mode: pm, at: pm === 'close' ? m.ball : { x: m.pen.goal, y: pm === 'keep' ? m.pen.keeper.y : 0, near: pm === 'keep' ? m.squad.filter(p => p !== m.pen.keeper) : null, by: pm === 'keep' ? m.ball.y : null } }; }
    // The shootout: the walk to the centre circle wide; at the end, on the winners.
    const so = m.so;
    if (so?.state === 'walk') return { mode: 'wide', at: { x: 0, y: 0 } };
    // The end: wide while the winners run to their hero (none of them runs past a close camera), then close on them
    // round him, then on the losers.
    if (so?.state === 'done') {
      if (so.wait > 5.5) return { mode: 'wide', at: so.hero };
      const losers = m.players.filter(p => p.team !== so.winner && p.role !== 'keeper'), n = losers.length;
      const at = so.wait > 2.5 || !n ? so.hero : { x: losers.reduce((a, p) => a + p.x, 0) / n, y: losers.reduce((a, p) => a + p.y, 0) / n };
      return { mode: 'card', at: { x: at.x, y: at.y, nx: 0, ny: -1 } };
    }
    const job = m.phase !== 'play' && m.toShow[0], r = m.officials[0];
    if (job) {
      const p = job.who, d = Math.hypot(r.x - p.x, r.y - p.y) || 1, s = r.x > p.x ? 1 : -1;
      return { mode: 'card', at: { x: (r.x + p.x) / 2, y: (r.y + p.y) / 2, nx: s * (r.y - p.y) / d, ny: -s * (r.x - p.x) / d } };
    }
    const going = m.phase !== 'play' && m.squad.find(p => p.off && p.walk && Math.abs(p.y) < WIDE);
    if (going) return { mode: 'card', at: { x: going.x, y: going.y, nx: 0, ny: -1 } };
    // A ball out of play beyond the boards (in the crowd, or gone out of the ground) is followed only to them.
    const b = m.ball;
    return { mode: camMode, at: Math.abs(b.x) > HALF + 2 || Math.abs(b.y) > WIDE + 1.7 ? { x: Math.max(-HALF - 2, Math.min(HALF + 2, b.x)), y: Math.max(-WIDE - 1.7, Math.min(WIDE + 1.7, b.y)) } : b };
  }
  // My goal's view only while a match's goal holds play up past that moment (a shootout's next kick comes too soon),
  // then the match's view again.
  const penMode = () => (!m.pen ? '' : m.pen.result && m.pen.team === 1 && m.phase === 'goal' && m.clock - m.pen.end >= PEN_HOLD ? (m.clock - m.pen.end < PEN_HOLD + KEEP_UP ? 'keep' : 'close') : m.pen.atMark ? 'spot' : 'walkup');
  const aim = (dt, snap = false) => { const v = view(); aimCamera(arena.camera, v.mode, v.at, you, cam, dt, snap, phone); };
  // A view change: the camera glides from where it is to the new view (pure/glide.js), short while the ball is in play
  // (`live`); a straight cut for anyone whose device asks for less motion.
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, seen = new THREE.Vector3();
  // `most`: its longest (down behind the taker it is over before the penalty goes live); `snap`: a straight cut (out of
  // sight, the way into or out of a goal's replay covering the screen).
  const cut = (live = false, most = Infinity, snap = false) => { glide = { from: { pos: arena.camera.position.clone(), look: seen.clone() }, fov: arena.camera.fov, t: 0, dur: null, most, live, snap: snap || calm }; };
  // The camera this frame: `aimAt(snap)` aims it at the view as it is now; during a glide it is put on the way there.
  function camStep(dt, aimAt, squad) {
    if (!glide) { aimAt(false); seen.copy(cam.look); return; }
    aimAt(true);
    const c = arena.camera, g = glide;
    if (g.snap) { glide = null; seen.copy(cam.look); return; }
    const to = { pos: cam.pos, look: cam.look }, into = inGoal(to.pos, 0.3), side = Math.sign((into ? to.pos : g.from.pos).x) || 1;
    // Where the keeper is across that goal: going in, where he is now, so the way in (on the side of him it chose, kept)
    // moves with him and he never walks into it; coming out, where he was as it began.
    if (g.kz === undefined || into) { const k = squad.filter(p => p.role === 'keeper').sort((a, b) => Math.abs(a.x - side * HALF) - Math.abs(b.x - side * HALF))[0]; g.kz = k ? -k.y : 0; }
    const path = glidePath(g.from, to, g.kz, g.keeperSide);
    g.keeperSide = path.side;
    g.dur ??= Math.min(g.most, glideTime(pathLength(path), pathTurn(path), g.live));
    g.t += dt;
    const u = Math.min(1, g.t / g.dur), e = ease(u), at = glideAt(path, e), fov = c.fov;
    c.position.set(at.pos.x, at.pos.y, at.pos.z); c.lookAt(at.look.x, at.look.y, at.look.z);
    c.fov = g.fov + (fov - g.fov) * e; c.updateProjectionMatrix();
    seen.set(at.look.x, at.look.y, at.look.z);
    if (u >= 1) glide = null;
  }

  // ---------- a goal's replay ----------
  // Once the celebration is over (and any card shown): the goal's clip three times (replayPlan), the match still and
  // its clock stopped, then the kickoff, or full time when the clock ran out meanwhile.
  function startGoal() {
    const clip = film.take(), e = goalSeen;
    if (!clip || !e) { m.hold = m.held = false; return false; }
    const shot = e.shotAt == null ? null : Math.max(0, clip.goalAt - Math.round((e.at - e.shotAt) * HZ)), plan = replayPlan(clip.frames.length, clip.goalAt, shot);
    const from = clip.frames[shot ?? Math.max(0, clip.goalAt - 10)].b;
    const actors = { squad: m.squad.map(p => ({ team: p.team, role: p.role, num: p.num, x: p.x, y: p.y, face: p.face, vx: 0, vy: 0, act: null })), officials: m.officials.map(o => ({ ...o, act: null, due: null })), ball: { x: 0, y: 0, z: 0.11, q: [0, 0, 0, 1] } };
    actors.players = actors.squad;
    gr = { clip, plan, pass: 0, t: plan[0].from, gx: e.team ? -HALF : HALF, from: { x: from[0], y: from[1] }, actors, ending: null };
    holdT = 0; holdId = null; pulses.clear();
    stage.classList.add('m3-goalrep');
    gr.wait = hud.start(goalCard(e));
    if (!gr.wait) cut();
    return true;
  }
  // A step of the replay; false once it is over (skipped by holding, or played out). A way in that covers the screen
  // holds the replay back until it does (`wait`), so the camera cuts back in time out of sight; a way out likewise
  // (`ending`), back to the match.
  function tickGoal(dt) {
    const g = gr, holding = keys.has('Space') || holdId !== null;
    pulses.clear();
    holdT = holding ? holdT + dt : 0;
    hud.fill(Math.min(1, holdT / SKIP));
    if (g.ending !== null) {
      const back = walkBack(dt);
      g.ending -= dt;
      if (g.ending > 0 || (!back && (g.waited += dt) < BACK_WAIT)) return true;
      endGoal(g.covered); return false;
    }
    if (holdT >= SKIP) return leaveGoal();
    if (g.wait > 0) { g.wait -= dt; arena.sync(m, dt, null); if (g.wait > 0) return true; cut(false, Infinity, true); hud.reveal(); }
    let p = g.plan[g.pass];
    const step = dt * HZ * (p.slow && g.t >= p.slow[0] && g.t < p.slow[1] ? REPLAY_SLOW : 1);
    g.t += step;
    if (g.t > p.to) {
      if (++g.pass >= g.plan.length) return leaveGoal();
      p = g.plan[g.pass]; g.t = p.from; cut();
    }
    showFrame(g.t, g.clip.frames, g.actors);
    arena.sync(g.actors, step / HZ, null);
    const a = g.actors.ball, [mode, at] = p.angle === 'broadcast' ? ['close', a] : p.angle === 'scorer' ? ['shooter', { ...g.from, gx: g.gx }] : ['goal', { x: a.x, y: a.y, gx: g.gx }];
    camStep(dt, snap => aimCamera(arena.camera, mode, at, null, cam, dt, snap, phone), g.actors.squad);
    celebrate = Math.max(0, celebrate - dt); arena.stadium.cheer = Math.min(1, celebrate / 2);
    return true;
  }
  // Over or skipped: back to the match once the way out covers the screen (at once with none) and they are back.
  function leaveGoal() { const w = hud.leave(); Object.assign(gr, { ending: w, covered: w > 0, waited: 0 }); return true; }
  // A frame of the walk back behind the way out: the match stepped as it is played (filmed, its calls made), its kickoff
  // held until the replay lets it go. True once they are back, or when full time comes instead.
  function walkBack(dt) {
    if (left <= 0 || m.phase !== 'goal') return true;
    for (let n = Math.min(BACK_MOST, Math.ceil((dt / DT) * BACK_PACE)); n > 0 && !m.back; n--) {
      const evs = stepMatch(m, Math.random, null);
      if (!m.so) { rec?.step(m, evs); film.step(m); }
      onEvents(evs);
    }
    return m.back;
  }
  function endGoal(covered = false) {
    cut(false, Infinity, covered);
    gr = null; holdT = 0; holdId = null; stage.classList.remove('m3-goalrep'); hud.off();
    m.hold = m.held = false;
    if (left <= 0 && !m.so && !over) fullTime();
  }
  // Full time: a shootout when level, else the end card.
  function fullTime() { if (m.score[0] === m.score[1]) { startShootout(m, Math.random); say('PENALTIES'); cut(); soFrom = m.clock; } else finish(); }

  // ---------- the replay ----------
  function setupReplay() {
    rtag.lastChild.textContent = clip?.who === 'you' ? `${clip.week} · your save, the best this week` : `${clip?.week || weekKey()} · the house's keeper`;
    const squad = m.squad.map(p => ({ team: p.team, role: p.role, num: p.num, x: p.x, y: p.y, face: p.face, vx: 0, vy: 0, act: null }));
    // The officials are not filmed: they follow the replayed play as they follow a match.
    ractors = { squad, players: squad, officials: m.officials.map(o => ({ ...o })), phase: 'play', set: null, toShow: [], ball: { x: 0, y: 0, z: 0.11, q: [0, 0, 0, 1], inNet: false } };
    if (!clip) { rinfo.textContent = 'No save yet this week.'; return; }
    const dl = h('dl', {}, h('dt', { text: 'Shot from' }), h('dd', { text: `${clip.distance.toFixed(1)} m` }), h('dt', { text: 'Keeper went' }), h('dd', { text: `${clip.moved.toFixed(1)} m` }),
      h('dt', { text: 'Dive' }), h('dd', { text: clip.dived ? 'Yes' : 'No' }), h('dt', { text: 'Ball' }), h('dd', { text: clip.held ? 'Held' : 'Pushed away' }), h('dt', { text: 'Minute' }), h('dd', { text: `${clip.minute}'` }));
    rinfo.replaceChildren(h('div', { class: 'pts' }, String(clip.points), h('small', { text: 'POINTS' })), dl);
    rline.querySelector('u').style.left = `${(clip.saveAt / (clip.frames.length - 1)) * 100}%`;
    rt = 0; showFrame(0);
  }
  // A frame of the clip onto the actors: places in between frames blended, a move restarted when it changes.
  // (A goal's replay passes its own frames and actors; its frames have the officials as well.)
  function showFrame(t, f = clip.frames, actors = ractors) {
    const i = Math.min(f.length - 2, Math.floor(t)), u = Math.min(1, t - i), a = f[i], b = f[i + 1];
    const L = (x, y) => x + (y - x) * u, turn = (p, q) => Math.atan2(Math.sin(q - p), Math.cos(q - p));
    Object.assign(actors.ball, { x: L(a.b[0], b.b[0]), y: L(a.b[1], b.b[1]), z: L(a.b[2], b.b[2]), q: a.b.slice(3, 7) });
    if (a.o) actors.officials.forEach((o, j) => { const oa = a.o[j], ob = b.o[j]; Object.assign(o, { x: L(oa[0], ob[0]), y: L(oa[1], ob[1]), face: oa[2] + turn(oa[2], ob[2]) * u, vx: oa[3], vy: oa[4] }); });
    actors.squad.forEach((p, j) => {
      const pa = a.p[j], pb = b.p[j];
      Object.assign(p, { x: L(pa[0], pb[0]), y: L(pa[1], pb[1]), face: pa[2] + turn(pa[2], pb[2]) * u, vx: pa[3], vy: pa[4] });
      const kind = KINDS[pa[5]];
      if (!kind) p.act = null;
      else if (!p.act || p.act.kind !== kind || p.act.t > pa[6] + 0.05) p.act = { kind, t: pa[6], side: pa[7], lift: pa[8] };
      else p.act.t = pa[6] + (pb[5] === pa[5] ? (pb[6] - pa[6]) * u : 0);
    });
  }
  function tickReplay(dt) {
    if (!clip) { arena.sync(ractors, dt, null); aim(dt); return; }
    const n = clip.frames.length - 1;
    // Auto: full speed up to the shot, a quarter speed through the save, half after.
    const off = Math.abs(rt - clip.saveAt) / HZ;
    const speed = rspeed === 'auto' ? (rt < clip.saveAt - 0.9 * HZ ? 1 : off < 0.7 ? 0.25 : 0.5) : +rspeed;
    let step = 0;
    if (rplaying) { step = dt * HZ * speed; rt = Math.min(n, rt + step); if (rt >= n) { rplaying = false; playIcon(); } }
    showFrame(rt);
    officiate(ractors, [], step / HZ);
    rline.querySelector('i').style.width = `${(rt / n) * 100}%`; rline.querySelector('b').style.left = `${(rt / n) * 100}%`;
    arena.sync(ractors, step / HZ, null);
    aim(dt);
  }

  // ---------- the loop ----------
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!ready || paused) return;
    tick(dt);
    arena.renderer.render(arena.scene, arena.camera);
  }
  function tick(dt) {
    if (replay) { tickReplay(dt); return; }
    // The way out of a replay held over the screen while they are still walking back behind it.
    hud.tick(gr && gr.ending !== null && gr.ending <= 0 ? 0 : dt);
    if (gr && tickGoal(dt)) return;
    if (!over) {
      left = Math.max(0, left - dt);
      acc += dt;
      let n = 0;
      while (acc >= DT && n++ < 12) { acc -= DT; follow(DT); const evs = stepMatch(m, Math.random, auto ? null : control()); if (!m.so) { rec?.step(m, evs); film.step(m); } onEvents(evs); }
      offerSaves();
      // Full time waits for a goal's replay, and for a penalty given to be taken.
      if (left <= 0 && !m.so && !over && !m.hold && !penaltyDue(m)) fullTime();
      // The toss shown once PENALTIES has gone.
      if (m.so && soFrom !== null && m.clock - soFrom > 1.7) { soFrom = null; showToss(m.so.first === 'you' ? 0 : 1); }
      if (m.so && m.phase === 'over') finish();
    }
    // The replay once the celebration is over. After one I kept, once my goal's view has been up a moment and the camera
    // is back out of the goal: the replay goes back to before the kick, when the keeper stood where it would pass.
    const pm = penMode();
    if (m.held && !gr && !over && pm !== 'keep' && !(pm === 'close' && (penView !== 'close' || glide)) && startGoal()) { tickGoal(0); return; }
    celebrate = Math.max(0, celebrate - dt); arena.stadium.cheer = Math.min(1, celebrate / 2);
    flashT -= dt; if (flashT <= 0) flash.classList.remove('on');
    if (ctlOpen && moved > 90) showCtl(false);
    const minute = Math.min(90, Math.floor(((TIME - left) / TIME) * 90));
    { const t = m.owner === you ? (keeper ? 'THROW' : 'PASS') : (keeper ? 'CALL' : 'SWITCH'); if (passBtn.textContent !== t) passBtn.textContent = t; }
    scoreEl.textContent = `${m.score[0]} : ${m.score[1]}`; clockEl.textContent = `${minute}'`; timeBar.style.width = `${((TIME - left) / TIME) * 100}%`;
    // My penalty: taking it, the aim ring and what to press until the kick; keeping it, what to press until the kick.
    // Before the kick only once the view behind the taker is up (the penalty live): the ring, the power, the hint and
    // the pad's button; while he walks up, none.
    const role = !over && !auto && m.pen && !m.pen.result ? (m.pen.team === 0 ? 'take' : 'keep') : null, before = m.phase === 'set' && !!role && m.pen.live && role;
    // A view change when a match's penalty is over, in a shootout when each kick is set, and as its view changes (down
    // behind the taker once he is at his mark; to my goal's view after one I kept); back to play with the ball live, a
    // short one.
    const pv = penMode(), live = !!penWas && !m.pen && !m.so && m.phase === 'play' && !m.hands;
    if (live || (penWas && !m.pen && !m.so) || (m.pen && m.so && m.pen !== penWas) || (m.pen && m.pen === penWas && pv !== penView)) cut(live, pv === 'spot' && penView === 'walkup' ? VIEW_UP - 0.1 : Infinity);
    penWas = m.pen; penView = pv;
    // The power bar: a penalty I take, or a shot I am holding for power.
    const holding = !over && !auto && m.bar;
    power.classList.toggle('on', (before === 'take' && m.pen.ask) || !!holding);
    if (before === 'take' || holding) power.firstChild.style.width = `${Math.round((holding ? holding.power : m.pen.power) * 100)}%`;
    arena.drawAim(before === 'take' && !m.pen.go ? m.pen.aim : null, m.pen?.goal ?? HALF);
    drawShootout();
    hint.classList.toggle('on', !!before);
    if (before && hint.dataset.role !== before) { hint.dataset.role = before; hint.innerHTML = HINTS[before]; }
    padFor(role && m.phase === 'set' && !m.pen.live ? 'wait' : role);
    arena.sync(m, dt, over ? null : you, m.phase === 'goal' ? scorer : null);
    arena.drawCall(m.phase === 'stop' ? m.call : null, m.wait, dt);
    drawCards();
    camStep(dt, snap => aim(dt, snap), m.squad);
  }
  // The bots playing for the tests (auto) make no saves of mine.
  function offerSaves() { if (!rec) return; while (kept < rec.clips.length) { const c = rec.clips[kept++]; if (!auto) weekSave.offer(c); } }
  // Full time, or the match abandoned when a side is down to two (`short`: that side, who lose it).
  function finish(short = null) {
    if (over) return;
    over = true;
    rec?.flush(); offerSaves();
    const [a, b] = m.score, so = m.so, t = so && tally(so.st), won = short !== null ? short === 1 : so ? so.winner === 0 : a > b;
    if (won) api.emit('win', { mode });
    const cell = (v, t) => h('div', {}, h('b', { text: String(v) }), h('span', { text: t }));
    const st = keeper ? [cell(stats.saves, 'SAVES'), cell(stats.conceded, 'LET IN'), cell(stats.catches, 'CATCHES'), cell(stats.throws, 'THROWS')] : [cell(stats.goals, 'GOALS'), cell(stats.shots, 'SHOTS'), cell(stats.passes, 'PASSES'), cell(stats.tackles, 'TACKLES')];
    card = h('div', { class: 'm3-end' }, h('div', { class: 'card', role: 'alertdialog', 'aria-label': 'Full time' },
      h('h4', { text: short !== null ? `ABANDONED · ${won ? 'WON' : 'LOST'}` : so ? `${NAMES[so.winner]} WIN ${Math.max(t.you, t.them)}-${Math.min(t.you, t.them)} ON PENALTIES` : won ? 'FULL TIME · WON' : 'FULL TIME' }),
      h('div', { class: 'score' }, String(a), h('em', { text: 'BEHI · BOTS' }), String(b)),
      h('div', { class: 'stats' }, st),
      h('div', { class: 'g-row' }, h('button', { class: 'g-btn g-main', type: 'button', text: 'Play again', onclick: start }), h('button', { class: 'g-btn', type: 'button', text: 'Close', onclick: api.close }))));
    stage.append(card);
    card.querySelector('.g-main').focus({ preventScroll: true });
  }

  raf = requestAnimationFrame(frame);
  // For the tests: step the match by hand, steer it, and read the picture back.
  window.__m3d = {
    get m() { return m; }, get you() { return you; }, get ready() { return ready; }, get arena() { return arena; }, get clip() { return clip; }, get scene() { return arena.scene; }, get camera() { return arena.camera; },
    pause(v = true) { paused = v; }, get goalReplay() { return gr && { angle: gr.plan[Math.min(gr.pass, gr.plan.length - 1)].angle, t: gr.t }; }, setCam(v) { camMode = v; aim(0, true); }, set auto(v) { auto = v; }, restart: () => start(), set left(v) { left = v; },
    get rt() { return rt; }, set rt(v) { rt = v; }, set rplaying(v) { rplaying = v; playIcon(); },
    frame(dt = 1 / 30) { tick(dt); arena.renderer.render(arena.scene, arena.camera); },
    still(type = 'image/jpeg', q = 0.9) { arena.renderer.render(arena.scene, arena.camera); return canvas.toDataURL(type, q); },
    hideHud(v = true) { for (const e of stage.querySelectorAll('.m3-bug,.m3-ctl,.m3-pill,.m3-pad,.m3-flash,.m3-rtag,.m3-rlive,.m3-rinfo,.m3-rbar')) e.style.visibility = v ? 'hidden' : ''; },
    players: () => arena.players, officials: () => arena.officials, stadium: () => arena.stadium,
  };
  return {
    key(e) {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
      if (replay) { if (e.code === 'Space' && !e.repeat) rplay.click(); return; }
      if (e.code === 'KeyH') { showCtl(!ctlOpen); return; }
      if (e.code === 'KeyC' && !e.repeat) { camMode = { close: 'wide', wide: 'behind', behind: 'close' }[camMode] || 'close'; return; }
      for (const [a, codes] of Object.entries(KEYS)) if (codes.includes(e.code) && !e.repeat) pulses.add(a);
      keys.add(e.code);
    },
    keyup(e) { keys.delete(e.code); },
    destroy() {
      destroyed = true; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('blur', release);
      // A save made just before leaving is still mine.
      if (!over) { rec?.flush(); offerSaves(); }
      arena?.destroy(); arena = null;
      delete window.__m3d;
    },
  };
}
