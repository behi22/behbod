// The match's screens around the play: the loading screen, and a goal's replay (the way into it, REPLAY, the lower
// third and how to skip it). Each is today's look or one of the options on his picks page, as the address asks
// (pure/screens.js); the options go once he has picked.
import { h, injectStyles, reducedMotion, ACCENT, PURPLE, DIM, INK, MONO } from './ui.js';
import { kitSvg } from './tvmenu.js';
import { loadStep } from './pure/screens.js';

const ORANGE = '#ff9a52', SIDE = ['BEHI FC', 'BOTS'], TEAM_C = [ACCENT, ORANGE];
const STYLE = { id: 'matchscreens', css: `
.m3-load { position: absolute; inset: 0; display: grid; place-items: center; color: ${DIM}; font-size: 12px; letter-spacing: .14em; z-index: 4; background: #05070b; transition: opacity .4s; text-align: center; }
.m3-load > div > b { display: block; width: 180px; height: 2px; margin: 12px auto 0; background: rgba(255,255,255,.08); position: relative; overflow: hidden; }
.m3-load > div > b i { position: absolute; inset: 0; width: 0; background: ${ACCENT}; transition: width .2s; }
.m3-load.out { opacity: 0; }
.m3-load kbd { font: 700 11px ${MONO}; padding: 2px 7px; border-radius: 6px; border: 1px solid rgba(62,230,196,.5); background: rgba(62,230,196,.06); color: ${ACCENT}; letter-spacing: .04em; }
.m3-load .tip { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 8px 14px; font-size: 11.5px; letter-spacing: .04em; color: ${DIM}; }
.m3-load .tip span { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; }
.m3-load .meter { height: 4px; border-radius: 4px; background: rgba(255,255,255,.08); overflow: hidden; }
.m3-load .meter i { display: block; height: 100%; width: 0; border-radius: 4px; transition: width .45s cubic-bezier(.2,.8,.2,1); }
.m3-load .now { display: flex; justify-content: space-between; gap: 12px; font: 600 11px ${MONO}; letter-spacing: .16em; color: #cfd6e2; text-transform: uppercase; }
.m3-load .now b { color: ${ACCENT}; font-weight: 700; }
.m3-load .eye { font-size: 11px; letter-spacing: .26em; color: ${DIM}; text-transform: uppercase; }
.m3-load .eye em { font-style: normal; color: ${INK}; }

.m3-load.lda { background: radial-gradient(55% 75% at 0% 50%, rgba(62,230,196,.12), transparent 70%), radial-gradient(55% 75% at 100% 50%, rgba(255,154,82,.11), transparent 70%), #05070b; }
.m3-load.lda::before { content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 1px; background: rgba(255,255,255,.05); }
.m3-load.lda::after { content: ''; position: absolute; left: 50%; top: 50%; width: min(46vmin, 360px); aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 50%; border: 1px solid rgba(255,255,255,.05); }
.lda .card { position: relative; z-index: 1; width: min(660px, calc(100% - 32px)); display: grid; gap: 20px; }
.lda .vs { display: grid; grid-template-columns: 1fr auto 1fr; align-items: start; gap: 8px; }
.lda .vs .v { align-self: center; }
.lda .side { display: grid; justify-items: center; gap: 4px; animation: m3inL .7s cubic-bezier(.2,.9,.3,1) both; }
.lda .side + .v + .side { animation-name: m3inR; }
.lda .side svg { display: block; width: 150px; height: 183px; filter: drop-shadow(0 12px 18px rgba(0,0,0,.5)); }
.lda .side b { margin-top: 8px; font: 800 20px ${MONO}; letter-spacing: .18em; color: var(--c); }
.lda .side span { font-size: 12px; letter-spacing: .06em; color: ${DIM}; }
.lda .v { font: 800 18px ${MONO}; letter-spacing: .2em; color: ${PURPLE}; animation: m3pop .5s .35s cubic-bezier(.2,1.4,.4,1) both; }
.lda .meter i { background: linear-gradient(90deg, ${ACCENT}, ${ORANGE}); }
@keyframes m3inL { from { opacity: 0; transform: translateX(-40px); } }
@keyframes m3inR { from { opacity: 0; transform: translateX(40px); } }
@keyframes m3pop { from { opacity: 0; transform: scale(.6); } }

.m3-load.ldb { background: linear-gradient(180deg, rgba(180,156,255,.06), transparent 40%), #05070b; }
.ldb .wrap { width: min(720px, calc(100% - 28px)); display: grid; gap: 16px; text-align: left; }
.ldb .head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; }
.ldb .head h3 { margin: 4px 0 0; font: 800 22px ${MONO}; letter-spacing: .14em; color: ${INK}; }
.ldb .lvl { flex: none; padding: 5px 11px; border-radius: 999px; font: 700 11px ${MONO}; letter-spacing: .14em; color: #05070b; background: ${ACCENT}; }
.ldb .sheets { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.ldb .team { border-radius: 14px; background: rgba(10,13,20,.9); border: 1px solid rgba(255,255,255,.08); overflow: hidden; animation: m3up .5s cubic-bezier(.2,.9,.3,1) both; }
.ldb .team + .team { animation-delay: .08s; }
.ldb .team header { display: flex; align-items: center; gap: 10px; padding: 11px 14px; background: var(--cb); border-bottom: 2px solid var(--c); }
.ldb .team header b { font: 800 14px ${MONO}; letter-spacing: .16em; color: var(--c); }
.ldb .team header .nm { margin-left: auto; font-size: 10.5px; letter-spacing: .04em; color: #cfd6e2; white-space: nowrap; }
.ldb .kit { width: 16px; height: 16px; border-radius: 4px; flex: none; background: linear-gradient(135deg, var(--a) 0 58%, var(--b) 58% 100%); box-shadow: 0 0 0 1px rgba(255,255,255,.25); }
.ldb ol { list-style: none; margin: 0; padding: 4px 0; }
.ldb li { display: grid; grid-template-columns: 34px 1fr auto; align-items: center; gap: 8px; padding: 7px 14px; font: 600 12px ${MONO}; color: #cfd6e2; animation: m3up .45s cubic-bezier(.2,.9,.3,1) both; }
.ldb li b { font-size: 15px; color: var(--c); }
.ldb em { font-style: normal; padding: 2px 7px; border-radius: 6px; font: 800 10px ${MONO}; letter-spacing: .14em; color: #05070b; background: var(--c); }
.ldb .meter i { background: linear-gradient(90deg, ${ACCENT}, ${PURPLE}); }
@keyframes m3up { from { opacity: 0; transform: translateY(12px); } }

.m3-load.ldc { background: radial-gradient(70% 60% at 50% 40%, rgba(62,230,196,.08), transparent 70%), #05070b; transition: background-color .45s, opacity .45s; }
.ldc .box { display: grid; justify-items: center; gap: 16px; width: calc(100% - 28px); }
.ldc .bug { display: flex; align-items: center; height: 58px; padding: 6px; border-radius: 999px; background: rgba(10,13,20,.84); border: 1px solid rgba(255,255,255,.1); font: 700 18px ${MONO}; color: ${INK};
  transform-origin: 0 0; animation: m3pop .55s cubic-bezier(.2,1.3,.4,1) both; }
.ldc .bug .t { display: flex; align-items: center; gap: 11px; padding: 0 18px; letter-spacing: .12em; }
.ldc .bug .kit { width: 20px; height: 20px; border-radius: 5px; flex: none; background: linear-gradient(135deg, var(--a) 0 58%, var(--b) 58% 100%); box-shadow: 0 0 0 1px rgba(255,255,255,.25); }
.ldc .bug .s { padding: 8px 19px; border-radius: 999px; background: rgba(62,230,196,.13); color: ${ACCENT}; font-size: 22px; letter-spacing: .14em; }
.ldc .bug .ck { margin-left: 6px; padding: 0 18px; height: 100%; display: flex; align-items: center; border-left: 1px solid rgba(255,255,255,.1); color: #cfd6e2; font-weight: 500; }
.ldc .bug.rt { flex-direction: column; align-items: flex-start; justify-content: center; height: auto; padding: 14px 22px; border-radius: 18px; gap: 3px; }
.ldc .bug.rt b { font-size: 19px; letter-spacing: .16em; color: ${ACCENT}; } .ldc .bug.rt span { font-size: 13px; font-weight: 500; color: ${DIM}; letter-spacing: .06em; }
.ldc .meter { width: min(420px, 100%); height: 3px; }
.ldc .meter i { background: linear-gradient(90deg, ${ACCENT}, ${PURPLE}); }
.ldc .now { width: min(420px, 100%); }
.ldc.fly { background-color: transparent; background-image: none; }
.ldc.fly .box > :not(.bug) { opacity: 0; transition: opacity .25s; }
.ldc.fly .bug { animation: none; transition: transform .6s cubic-bezier(.5,0,.2,1); }
@media (max-width: 640px) { .lda .side svg { width: 86px; height: 105px; } .lda .side b { font-size: 14px; } .lda .card { gap: 16px; }
  .ldb .head h3 { font-size: 17px; } .ldb .sheets { gap: 8px; } .ldb .team header { padding: 9px 10px; gap: 7px; } .ldb .team header .nm { display: none; } .ldb li { grid-template-columns: 26px 1fr auto; padding: 6px 10px; gap: 6px; font-size: 11px; }
  .ldc .bug { height: 46px; font-size: 14px; } .ldc .bug .t { padding: 0 10px; gap: 8px; } .ldc .bug .s { padding: 6px 12px; font-size: 17px; } .ldc .bug .ck { padding: 0 11px; margin-left: 2px; } .ldc .bug .kit { width: 16px; height: 16px; } }
@media (prefers-reduced-motion: reduce) { .lda .side, .lda .v, .ldb .team, .ldb li, .ldc .bug { animation: none; } }

.m3-rlive.m3-grtag { display: none; }
.m3-goalrep .m3-grtag, .m3-goalrep .m3-skip { display: flex; }
.m3-lb .m3-grtag { display: none; }
.m3-third { position: absolute; left: 16px; bottom: 22px; z-index: 2; display: none; padding: 10px 16px 11px 14px; border-radius: 12px; background: rgba(10,13,20,.88); border: 1px solid rgba(255,255,255,.1);
  border-left: 4px solid var(--c); font: 700 12px ${MONO}; color: ${INK}; letter-spacing: .1em; }
.m3-third.on { display: block; animation: m3third .4s ease-out both; }
.m3-third .l1 { display: flex; align-items: center; gap: 10px; font-size: 15px; letter-spacing: .16em; }
.m3-third .l1 b { color: var(--c); }
.m3-third .l1 i { font-style: normal; padding: 2px 7px; border-radius: 6px; background: var(--c); color: #05070b; letter-spacing: .04em; }
.m3-third .l2 { margin-top: 5px; color: ${DIM}; font-weight: 600; letter-spacing: .08em; }
@keyframes m3third { from { opacity: 0; transform: translateX(-14px); } to { opacity: 1; transform: none; } }

.m3-third.ta { padding: 0; border: 0; border-radius: 12px; overflow: hidden; background: none; min-width: 330px; box-shadow: 0 14px 34px rgba(0,0,0,.4); }
.ta .top { display: flex; align-items: stretch; background: rgba(10,13,20,.92); }
.ta .kind { display: flex; align-items: center; padding: 0 14px; background: var(--c); color: #05070b; font: 800 13px ${MONO}; letter-spacing: .18em; }
.ta .no { display: flex; align-items: center; padding: 9px 0 9px 14px; font: 800 24px ${MONO}; color: var(--c); letter-spacing: .02em; }
.ta .side { display: flex; align-items: center; padding: 0 12px 0 10px; font: 800 15px ${MONO}; letter-spacing: .16em; }
.ta .min { display: flex; align-items: center; margin-left: auto; padding: 0 14px; border-left: 1px solid rgba(255,255,255,.1); color: #cfd6e2; font: 600 14px ${MONO}; }
.ta .stats { display: flex; background: rgba(16,20,30,.9); border-top: 1px solid rgba(255,255,255,.08); }
.ta .stats div { flex: 1; padding: 7px 14px 8px; display: grid; gap: 1px; } .ta .stats div + div { border-left: 1px solid rgba(255,255,255,.07); }
.ta .stats small { font: 600 9.5px ${MONO}; letter-spacing: .18em; color: ${DIM}; text-transform: uppercase; }
.ta .stats b { font: 700 13px ${MONO}; letter-spacing: .04em; color: ${INK}; white-space: nowrap; }

.m3-third.tb { padding: 0; border: 0; border-radius: 12px; overflow: hidden; background: rgba(10,13,20,.9); box-shadow: 0 14px 34px rgba(0,0,0,.4); }
.tb .score { display: flex; align-items: center; gap: 10px; padding: 9px 14px; font: 800 14px ${MONO}; letter-spacing: .14em; color: ${DIM}; }
.tb .score .t { display: flex; align-items: center; gap: 8px; } .tb .score .t.on { color: var(--c); }
.tb .score .kit { width: 14px; height: 14px; border-radius: 4px; flex: none; background: linear-gradient(135deg, var(--a) 0 58%, var(--b) 58% 100%); box-shadow: 0 0 0 1px rgba(255,255,255,.25); }
.tb .score .n { padding: 4px 11px; border-radius: 999px; background: rgba(255,255,255,.06); color: ${INK}; font-size: 16px; letter-spacing: .14em; white-space: nowrap; }
.tb .score .n u { text-decoration: none; color: var(--c); }
.tb .score .min { margin-left: auto; padding-left: 12px; border-left: 1px solid rgba(255,255,255,.1); color: #cfd6e2; font-weight: 600; }
.tb .what { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; padding: 8px 14px 9px; border-top: 2px solid var(--c); background: rgba(16,20,30,.9); font: 600 12px ${MONO}; color: #cfd6e2; letter-spacing: .06em; }
.tb .what b { padding: 2px 8px; border-radius: 6px; background: var(--c); color: #05070b; font-weight: 800; letter-spacing: .16em; }
.tb .what strong { color: ${INK}; letter-spacing: .1em; } .tb .what span { color: ${DIM}; }

.m3-third.tc { display: none; padding: 0; border: 0; border-radius: 14px; overflow: hidden; background: rgba(10,13,20,.9); box-shadow: 0 14px 34px rgba(0,0,0,.4); }
.m3-third.tc.on { display: flex; }
.tc .shirt { flex: none; width: 92px; display: grid; place-items: center; background: radial-gradient(80% 80% at 50% 60%, var(--cb), transparent 75%), rgba(255,255,255,.03); border-right: 2px solid var(--c); }
.tc .shirt svg { display: block; width: 78px; height: 53px; filter: drop-shadow(0 6px 10px rgba(0,0,0,.45)); }
.tc .shirt:empty { display: none; }
.tc .txt { padding: 9px 16px 10px 14px; display: grid; gap: 4px; }
.tc .hd { display: flex; align-items: baseline; gap: 12px; } .tc .hd b { font: 800 21px ${MONO}; letter-spacing: .2em; color: var(--c); } .tc .hd span { font: 600 14px ${MONO}; color: #cfd6e2; }
.tc .who { font: 800 13px ${MONO}; letter-spacing: .14em; color: ${INK}; }
.tc .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
.tc .chips span { padding: 3px 8px; border-radius: 999px; border: 1px solid rgba(255,255,255,.14); font: 600 11px ${MONO}; letter-spacing: .04em; color: #cfd6e2; white-space: nowrap; }

.m3-skip { position: absolute; right: 16px; bottom: 22px; z-index: 2; display: none; overflow: hidden; padding: 8px 14px; border-radius: 999px; font: 600 12px ${MONO}; color: ${INK};
  background: rgba(10,13,20,.84); border: 1px solid rgba(255,255,255,.14); }
.m3-skip > i { position: absolute; left: 0; top: 0; bottom: 0; width: calc(var(--f, 0) * 100%); background: rgba(62,230,196,.3); }
.m3-skip > span { position: relative; }
.m3-skip kbd { font: 700 11px ${MONO}; padding: 1px 6px; border-radius: 5px; border: 1px solid rgba(62,230,196,.5); color: ${ACCENT}; margin: 0 2px; }

.m3-skip.sa { overflow: visible; align-items: center; gap: 10px; padding: 6px 14px 6px 6px; background: rgba(10,13,20,.72); border-color: rgba(255,255,255,.08); backdrop-filter: blur(8px); }
.sa .ring { position: relative; width: 28px; height: 28px; flex: none; display: grid; place-items: center; color: ${ACCENT}; }
.sa .ring::before { content: ''; position: absolute; inset: 0; border-radius: 50%; background: conic-gradient(${ACCENT} calc(var(--f, 0) * 360deg), rgba(255,255,255,.16) 0);
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px)); mask: radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px)); }
.sa kbd { border-color: rgba(255,255,255,.2); color: ${INK}; }

.m3-skip.sb { overflow: visible; flex-direction: column; align-items: stretch; gap: 7px; padding: 8px 12px 9px; border: 0; border-radius: 10px; background: linear-gradient(180deg, rgba(5,7,11,.35), rgba(5,7,11,.62)); backdrop-filter: blur(6px);
  text-transform: uppercase; letter-spacing: .2em; font-size: 11px; }
.sb kbd { border: 0; padding: 0; margin: 0; font-size: 11px; color: ${ACCENT}; }
.sb .line { position: relative; height: 2px; border-radius: 2px; background: rgba(255,255,255,.28); box-shadow: 0 1px 3px rgba(0,0,0,.6); overflow: hidden; }
.sb .line i { position: absolute; left: 0; top: 0; bottom: 0; width: calc(var(--f, 0) * 100%); background: ${ACCENT}; }

.m3-skip.sc { overflow: visible; align-items: center; gap: 10px; padding: 0; border: 0; border-radius: 0; background: none; text-shadow: 0 1px 2px rgba(0,0,0,.9), 0 0 12px rgba(0,0,0,.6); }
.sc .cap { position: relative; overflow: hidden; display: grid; place-items: center; min-width: 96px; height: 30px; padding: 0 14px; border-radius: 8px; font: 700 11px ${MONO}; letter-spacing: .18em; color: ${INK}; text-shadow: none;
  background: rgba(10,13,20,.86); border: 1px solid rgba(255,255,255,.22); box-shadow: 0 3px 0 rgba(255,255,255,.14), 0 6px 14px rgba(0,0,0,.4); transition: transform .08s, box-shadow .08s; }
.sc .cap.held { transform: translateY(2px); box-shadow: 0 1px 0 rgba(255,255,255,.14), 0 3px 8px rgba(0,0,0,.4); }
.sc .cap i { position: absolute; left: 0; top: 0; bottom: 0; width: calc(var(--f, 0) * 100%); background: rgba(62,230,196,.42); }
.sc .cap span { position: relative; }

.m3-lead { position: absolute; inset: 0; z-index: 3; pointer-events: none; overflow: hidden; display: none; }
.m3-lead.show { display: block; }
.m3-lead.wipe i { position: absolute; top: -10%; bottom: -10%; left: -40%; width: 180%; transform: translateX(var(--x, -150%)) skewX(-14deg);
  background: linear-gradient(90deg, #05070b 0 12px, var(--c) 12px 30px, #0a0d14 30px calc(100% - 30px), var(--c) calc(100% - 30px) calc(100% - 12px), #05070b calc(100% - 12px)); }
.m3-lead.wipe i::before { content: ''; position: absolute; inset: 0 30px; background: radial-gradient(60% 50% at 50% 50%, var(--cb), transparent 75%), repeating-linear-gradient(90deg, rgba(255,255,255,.035) 0 2px, transparent 2px 24px); }
.m3-lead.wipe b { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%) skewX(14deg); font: 800 clamp(30px, 7vw, 76px) ${MONO}; letter-spacing: .3em; padding-left: .3em; color: var(--c); text-shadow: 0 0 34px var(--g); white-space: nowrap; }
.m3-lead.wipe.out b { display: none; }
.m3-lead.sting .veil { position: absolute; inset: 0; background: #05070b; opacity: var(--v, 0); }
.m3-lead.sting .ring { position: absolute; left: 50%; top: 50%; width: 140px; height: 140px; margin: -70px 0 0 -70px; border-radius: 50%; border: 3px solid var(--c); opacity: var(--ro, 0); transform: scale(var(--rs, 1)); }
.m3-lead.sting .disc { position: absolute; left: 50%; top: 50%; width: 140px; height: 140px; margin: -70px 0 0 -70px; border-radius: 50%; display: grid; place-items: center; align-content: center; gap: 4px;
  background: radial-gradient(circle at 50% 35%, rgba(255,255,255,.18), transparent 60%), var(--c); color: #05070b; opacity: var(--do, 0); transform: scale(var(--ds, 0)) rotate(var(--dr, 0deg)); box-shadow: 0 0 60px var(--g); }
.m3-lead.sting .disc svg { width: 46px; height: 46px; }
.m3-lead.sting .disc b { font: 800 13px ${MONO}; letter-spacing: .24em; padding-left: .24em; }
.m3-lead.bars i { position: absolute; left: 0; right: 0; height: var(--bh); background: #05070b; transform: translateY(calc((1 - var(--k, 0)) * -100%)); }
.m3-lead.bars i.bot { top: auto; bottom: 0; transform: translateY(calc((1 - var(--k, 0)) * 100%)); }
.m3-lead.bars i.top { top: 0; display: flex; align-items: center; justify-content: flex-end; padding: 0 18px; }
.m3-lead.bars i.top b { display: flex; align-items: center; gap: 10px; font: 800 13px ${MONO}; letter-spacing: .28em; color: ${INK}; }
.m3-lead.bars i.top b::before { content: ''; width: 9px; height: 9px; border-radius: 50%; background: var(--c); box-shadow: 0 0 12px var(--c); }
.m3-lead.bars i.top u { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: var(--c); text-decoration: none; transform-origin: 0 0; transform: scaleX(var(--k, 0)); }
.m3-stage { --bh: clamp(64px, 14%, 104px); }
.m3-lb .m3-third { bottom: 12px; z-index: 4; }
.m3-lb .m3-bug, .m3-lb .m3-skip { z-index: 4; }
.m3-lb .m3-skip { bottom: calc(var(--bh) / 2 - 15px); }

@media (max-width: 640px) { .m3-third { left: 10px; right: 10px; bottom: 70px; } .m3-third.ta { min-width: 0; } .ta .no { font-size: 20px; padding-left: 12px; } .ta .side { font-size: 13px; } .ta .kind { padding: 0 10px; font-size: 12px; }
  .ta .stats div { padding: 6px 10px 7px; } .tb .score { gap: 7px; padding: 8px 10px; font-size: 12px; } .tb .score .n { font-size: 14px; padding: 3px 8px; } .tb .what { padding: 7px 10px 8px; }
  .m3-skip { right: auto; left: 50%; transform: translateX(-50%); } .m3-grtag { top: 56px; right: 10px; } .m3-lb .m3-third { bottom: calc(var(--bh) + 8px); }
  .m3-lead.bars i.top { align-items: flex-end; justify-content: flex-start; padding: 0 12px 12px; } }
` };

// ---------- the loading screen ----------
const TITLE = { team: 'Play the match', keeper: 'Play in goal', replay: 'Save of the week' };
const TIPS = {
  team: [['WASD', 'move'], ['J', 'pass'], ['K', 'shoot'], ['L', 'cross']],
  keeper: [['WASD', 'move'], ['SPACE', 'save and dive'], ['J', 'throw it out']],
};
const PHONE_TIPS = { team: 'The stick moves you. The buttons pass, shoot and cross.', keeper: 'The stick moves you. SAVE dives.', replay: 'Tap the line to jump to a moment.' };
const ROLES = { keeper: 'Keeper', back: 'Defender', fwd: 'Forward' };
const SHEET = [[[1, 'keeper'], [4, 'back'], [5, 'back'], [10, 'fwd'], [22, 'fwd']], [[1, 'keeper'], [3, 'back'], [6, 'back'], [9, 'fwd'], [11, 'fwd']]];
const art = html => { const d = h('div'); d.innerHTML = html; return d.firstChild; };
const chip = kit => h('span', { class: 'kit', style: `--a:${kit.shirt};--b:${kit.trim}` });

function tip(mode, phone) {
  if (phone) return h('div', { class: 'tip', text: PHONE_TIPS[mode] });
  const keys = mode === 'replay' ? [h('span', {}, h('kbd', { text: 'SPACE' }), 'pause and play'), h('span', { text: 'Pick the speed and the angle at the bottom' })]
    : TIPS[mode].map(([k, w]) => h('span', {}, h('kbd', { text: k }), w));
  return h('div', { class: 'tip' }, ...keys);
}

// The loading screen in `look` ('' today's, or a, b, c) for `mode` (team, keeper or replay): progress(v) from 0 to 1,
// fail() when the match cannot load, done() once it is drawn (look c's score bug flies to its corner first).
export function makeLoader({ look, mode, kits, level, phone, week }) {
  injectStyles(STYLE);
  const replay = mode === 'replay', lvl = level[0].toUpperCase() + level.slice(1);
  const fill = h('i'), pc = h('b'), step = h('span'), bar = h('div', { class: 'meter', role: 'progressbar', 'aria-label': 'Loading' }, fill), now = h('div', { class: 'now' }, step, pc);
  let el, bug = null;
  if (look === 'a') {
    // Both sides in the kits picked, the one I am drawn as I play: our 22, or our keeper in goal and for his saves.
    const mine = mode === 'team' ? { num: '22' } : { num: '1', keeper: true };
    const side = (t, kit, o) => h('div', { class: 'side', style: `--c:${TEAM_C[t]}` }, art(kitSvg(kit, o)), h('b', { text: SIDE[t] }), h('span', { text: o.keeper ? 'Keeper kit' : kit.name }));
    el = h('div', { class: 'm3-load lda' }, h('div', { class: 'card' },
      h('div', { class: 'eye' }, 'Match night · ', h('em', { text: TITLE[mode] }), replay ? '' : ` · ${lvl}`),
      h('div', { class: 'vs' }, side(0, kits.home, mine), h('span', { class: 'v', text: 'VS' }), side(1, kits.away, { num: '9' })),
      bar, now, tip(mode, phone)));
  } else if (look === 'b') {
    // Tonight's teams: each side's five with their numbers, me marked.
    const you = () => h('em', { text: 'YOU' });
    const team = (t, kit) => h('div', { class: 'team', style: `--c:${TEAM_C[t]};--cb:${t ? 'rgba(255,154,82,.12)' : 'rgba(62,230,196,.12)'}` },
      h('header', {}, chip(kit), h('b', { text: SIDE[t] }), !t && mode === 'team' ? you() : '', h('span', { class: 'nm', text: kit.name })),
      h('ol', {}, ...SHEET[t].map(([num, role], i) => h('li', { style: `animation-delay:${0.15 + i * 0.06 + t * 0.03}s` }, h('b', { text: String(num) }), ROLES[role],
        !t && mode === 'keeper' && role === 'keeper' ? you() : ''))));
    el = h('div', { class: 'm3-load ldb' }, h('div', { class: 'wrap' },
      h('div', { class: 'head' }, h('div', {}, h('div', { class: 'eye', text: replay ? "This week's teams" : "Tonight's teams" }), h('h3', { text: TITLE[mode].toUpperCase() })), replay ? '' : h('span', { class: 'lvl', text: lvl.toUpperCase() })),
      h('div', { class: 'sheets' }, team(0, kits.home), team(1, kits.away)), bar, now, tip(mode, phone)));
  } else if (look === 'c') {
    // The score bug (the save of the week's own tag), big, its bar the loading bar; once drawn it flies to its corner.
    bug = replay ? h('div', { class: 'bug rt' }, h('b', { text: 'SAVE OF THE WEEK' }), h('span', { text: week }))
      : h('div', { class: 'bug' }, h('span', { class: 't' }, chip(kits.home), 'BEHI'), h('span', { class: 's', text: '0 : 0' }), h('span', { class: 't' }, 'BOTS', chip(kits.away)), h('span', { class: 'ck', text: "0'" }));
    el = h('div', { class: 'm3-load ldc' }, h('div', { class: 'box' },
      h('div', { class: 'eye' }, 'Match night · ', h('em', { text: TITLE[mode] }), replay ? '' : ` · ${lvl}`), bug, bar, now, tip(mode, phone)));
  } else {
    el = h('div', { class: 'm3-load' }, h('div', {}, replay ? "FINDING THIS WEEK'S SAVE" : 'GETTING THE GROUND READY', h('b', {}, fill)));
  }
  const progress = v => { const n = Math.round(v * 100); fill.style.width = `${n}%`; pc.textContent = `${n}%`; bar.setAttribute('aria-valuenow', n); step.textContent = loadStep(v, replay); };
  progress(0);
  return {
    el, progress,
    fail() { el.replaceChildren(h('div', { text: 'The match could not load. Close it and try again.' })); },
    done() {
      const to = bug && !reducedMotion() && el.parentElement?.querySelector(replay ? '.m3-rtag' : '.m3-bug .row');
      if (!to) { el.classList.add('out'); setTimeout(() => el.remove(), 450); return; }
      const a = bug.getBoundingClientRect(), b = to.getBoundingClientRect();
      el.classList.add('fly'); to.style.visibility = 'hidden';
      bug.style.transform = `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width}, ${b.height / a.height})`;
      setTimeout(() => { el.remove(); to.style.visibility = ''; }, 650);
    },
  };
}

// ---------- a goal's replay ----------
const BALL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/><path d="M12 3v4M21 10h-5M3 10h5M7 19l2.5-4.5M17 19l-2.5-4.5"/></svg>';
const SKIP_ICON = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1 1.5v9l5-4.5zM6 1.5v9l5-4.5z" fill="currentColor"/></svg>';
const words = phone => (phone ? ['Hold to skip'] : ['Hold ', h('kbd', { text: 'SPACE' }), ' to skip']);
const SKIPS = {
  '': phone => [h('i'), h('span', {}, ...words(phone))],
  a: phone => [h('span', { class: 'ring' }, art(SKIP_ICON)), h('span', {}, ...words(phone))],
  b: phone => [h('span', {}, ...words(phone)), h('span', { class: 'line' }, h('i'))],
  c: phone => (phone ? [h('span', { class: 'cap' }, h('i'), h('span', { text: 'Hold to skip' }))] : [h('span', { text: 'Hold' }), h('span', { class: 'cap' }, h('i'), h('span', { text: 'SPACE' })), h('span', { text: 'to skip' })]),
};
const stats = c => [c.assist != null && ['Assist', String(c.assist)], ['Speed', `${c.kmh} km/h`], c.metres != null && ['Distance', `${c.metres} m`]].filter(Boolean);
// Each lower third from the goal's facts (pure/screens.js goalCard), in its side's color (`--c`).
const THIRDS = {
  '': c => [h('div', { class: 'l1' }, h('b', { text: c.kind }), ...(c.num != null ? [h('i', { text: String(c.num) }), h('span', { text: c.side })] : []), h('span', { text: `${c.minute}'` })),
    h('div', { class: 'l2', text: [c.assist != null && `Assist ${c.assist}`, `${c.kmh} km/h`, c.metres != null && `${c.metres} m`].filter(Boolean).join(' · ') })],
  a: c => [h('div', { class: 'top' }, h('span', { class: 'kind', text: c.kind }), ...(c.num != null ? [h('b', { class: 'no', text: String(c.num) }), h('span', { class: 'side', text: c.side })] : [h('span', { class: 'side', text: SIDE[c.team] })]), h('span', { class: 'min', text: `${c.minute}'` })),
    h('div', { class: 'stats' }, ...stats(c).map(([l, v]) => h('div', {}, h('small', { text: l }), h('b', { text: v }))))],
  b: (c, kits) => {
    const side = t => h('span', { class: `t${t === c.team ? ' on' : ''}` }, ...(t ? [SIDE[t], chip(kits.away)] : [chip(kits.home), SIDE[t]]));
    const n = h('span', { class: 'n' }, ...[0, 1].flatMap(t => [t ? ' : ' : '', t === c.team ? h('u', { text: String(c.score[t]) }) : String(c.score[t])]));
    const who = c.num != null && `No. ${c.num}${c.byTeam !== c.team ? `, ${c.side}` : ''}`;
    return [h('div', { class: 'score' }, side(0), n, side(1), h('span', { class: 'min', text: `${c.minute}'` })),
      h('div', { class: 'what' }, h('b', { text: c.kind }), who ? h('strong', { text: who }) : '', h('span', { text: [c.assist != null && `assist No. ${c.assist}`, `${c.kmh} km/h${c.metres != null ? ` from ${c.metres} m` : ''}`].filter(Boolean).join(' · ') }))];
  },
  c: (c, kits) => {
    const shirt = h('div', { class: 'shirt' });
    if (c.num != null) shirt.append(art(kitSvg(c.byTeam ? kits.away : kits.home, { num: String(c.num), keeper: c.keeper }).replace('viewBox="0 0 100 122"', 'viewBox="4 4 92 60"')));
    return [shirt, h('div', { class: 'txt' }, h('div', { class: 'hd' }, h('b', { text: c.kind }), h('span', { text: `${c.minute}'` })),
      h('div', { class: 'who', text: c.num != null ? `${c.side} · No. ${c.num}` : SIDE[c.team] }),
      h('div', { class: 'chips' }, ...stats(c).map(([l, v]) => h('span', { text: l === 'Speed' ? v : `${l === 'Assist' ? 'Assist' : 'from'} ${v}` }))))];
  },
};
const ease = u => u * u * (3 - 2 * u);
// The way into a goal's replay and back out, drawn from `k` (0 to 1 of its time; `out` on the way back), the replay's
// own time so it keeps pace with the game. `stays`: still up through the replay.
const LEADS = {
  // A wipe in the scorer's color with REPLAY, lingering across the whole screen while the camera goes back in time.
  a: { name: 'wipe', in: 0.8, out: 0.6, cover: 0.5, build: () => [h('i', {}, h('b', { text: 'REPLAY' }))],
    draw(el, k, out) { const u = 2 * k - 1, p = 0.5 + 0.5 * Math.sign(u) * Math.abs(u) ** 1.6; el.style.setProperty('--x', `${((out ? 1 - p : p) * 3 - 1.5) * 100}%`); } },
  // A stinger: the screen dims, a disc in the scorer's color spins in with REPLAY and rings go out from it.
  b: { name: 'sting', in: 0.95, out: 0.5, cover: 0.5, build: () => [h('i', { class: 'veil' }), h('i', { class: 'ring' }), h('i', { class: 'ring' }), h('div', { class: 'disc' }, art(BALL), h('b', { text: 'REPLAY' }))],
    draw(el, k, out) {
      const s = el.style, pop = k < 0.32 ? 1.12 * Math.sin((k / 0.32) * Math.PI / 2) : k < 0.72 ? 1.12 - 0.12 * ease(Math.min(1, (k - 0.32) / 0.15)) : 1 - ease((k - 0.72) / 0.28);
      s.setProperty('--v', Math.min(0.92, Math.sin(Math.PI * k) * 1.15).toFixed(3));
      s.setProperty('--ds', out ? 0 : pop.toFixed(3)); s.setProperty('--do', out ? 0 : Math.min(1, k * 6, (1 - k) * 5).toFixed(3)); s.setProperty('--dr', `${(1 - Math.min(1, k / 0.32)) * -120}deg`);
      const r = el.querySelectorAll('.ring');
      r.forEach((ring, i) => { const q = Math.max(0, Math.min(1, (k - (out ? 0 : 0.12) - i * 0.12) / 0.6)); ring.style.setProperty('--rs', (0.6 + q * 4.5).toFixed(3)); ring.style.setProperty('--ro', (q > 0 ? (1 - q) * 0.9 : 0).toFixed(3)); });
    } },
  // Bars close in from the top and the bottom, REPLAY in the top one; they stay through the replay.
  c: { name: 'bars', in: 0.45, out: 0.45, stays: true, build: () => [h('i', { class: 'top' }, h('b', { text: 'REPLAY' }), h('u')), h('i', { class: 'bot' })],
    draw(el, k, out) { el.style.setProperty('--k', (out ? 1 - ease(k) : ease(k)).toFixed(3)); } },
};

// REPLAY, the lower third, how to skip it and the way in and out, for `looks` (pure/screens.js): start(card) as a replay
// starts, reveal() once its first frame is up under a way in that covers the screen, fill(f) as the skip is held (0 to
// 1), tick(dt) every frame, leave() as it ends, off() once back to the match, clear() at a new match.
export function makeReplayHud({ looks, phone, kits, stage }) {
  injectStyles(STYLE);
  const tag = h('div', { class: 'm3-rlive m3-grtag' }, h('i'), 'REPLAY');
  const third = h('div', { class: `m3-third${looks.third ? ` t${looks.third}` : ''}`, role: 'status' });
  const skip = h('div', { class: `m3-skip${looks.skip ? ` s${looks.skip}` : ''}`, role: 'status' }, ...SKIPS[looks.skip](phone));
  const cap = skip.querySelector('.cap'), lead = LEADS[looks.lead], way = lead && h('div', { class: `m3-lead ${lead.name}`, 'aria-hidden': 'true' }, ...lead.build());
  let phase = '', t = 0;
  const draw = () => {
    const k = Math.min(1, t / (phase === 'out' ? lead.out : lead.in));
    way.classList.toggle('show', phase === 'in' || phase === 'out' || (phase === 'on' && !!lead.stays));
    way.classList.toggle('out', phase === 'out');
    stage.classList.toggle('m3-lb', !!lead.stays && (phase === 'in' || phase === 'on'));
    if (phase) lead.draw(way, phase === 'on' ? 1 : k, phase === 'out');
    if (k >= 1 && phase === 'in') phase = 'on';
    else if (k >= 1 && phase === 'out') { phase = ''; way.classList.remove('show'); }
  };
  return {
    els: [tag, third, skip, way].filter(Boolean),
    // The seconds until the way in covers the screen (0 when it never does): the replay waits for it.
    start(card) {
      const c = TEAM_C[card.team];
      for (const e of [third, way].filter(Boolean)) { e.style.setProperty('--c', c); e.style.setProperty('--g', card.team ? 'rgba(255,154,82,.5)' : 'rgba(62,230,196,.5)'); e.style.setProperty('--cb', card.team ? 'rgba(255,154,82,.2)' : 'rgba(62,230,196,.2)'); }
      third.replaceChildren(...THIRDS[looks.third](card, kits));
      this.fill(0);
      const calm = !lead || reducedMotion();
      third.classList.toggle('on', calm || !lead.cover);
      if (!lead) return 0;
      phase = calm ? 'on' : 'in'; t = 0; draw();
      return calm || !lead.cover ? 0 : lead.in * lead.cover;
    },
    fill(f) { skip.style.setProperty('--f', f.toFixed(3)); cap?.classList.toggle('held', f > 0); },
    tick(dt) { if (!lead || !phase || phase === 'on') return; t += dt; draw(); },
    // The replay's first frame is up under the cover: the lower third with it.
    reveal() { third.classList.add('on'); },
    // The way out begun; the seconds until it covers the screen (0: straight back).
    leave() { if (!lead || !phase || reducedMotion()) return 0; phase = 'out'; t = 0; draw(); return lead.cover ? lead.out * lead.cover : 0; },
    off() { third.classList.remove('on'); if (lead && phase !== 'out') { phase = ''; draw(); } },
    clear() { third.classList.remove('on'); if (lead) { phase = ''; draw(); } },
  };
}
