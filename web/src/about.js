// The about board's page: a blueprint sheet like the door's, a rail of six sections that follows the reading, the board's
// flaps saying what I am building, and my signature written in at the end. Everything in it is fixed text.
const LINKS = {
  linkedin: 'https://www.linkedin.com/in/behbod-babai',
  github: 'https://github.com/behi22',
  oldSite: 'https://behi22.github.io',
};
const PROJECTS = [
  ['This house', 'A home you can walk around, with my story, games and a robot named BH-22', 'https://behbod.dev', 'https://github.com/behi22/behbod'],
  ['Paradox', 'A council of AI minds that argue a question out', 'https://behi22.github.io/meet-paradox/', 'https://github.com/behi22/meet-paradox'],
  ['Bex', 'A talking showroom guide', 'https://behi22.github.io/meet-bex/', 'https://github.com/behi22/meet-bex'],
  ['AI Voice Agent Microsite', 'A full system design for a restaurant voice agent', 'https://aic-voice-microsite.vercel.app/', 'https://github.com/behi22/aic-voice-microsite'],
  ['profile-art', 'My GitHub profile: a live sky over Vancouver that redraws itself every hour', 'https://behi22.github.io/profile-art/', 'https://github.com/behi22/profile-art'],
];
export const BUILDING = ['AI AGENTS', 'VOICE AI', 'FRONT ENDS', 'WEB APPS', 'CLOUD + CI/CD', 'PCS + ROBOTS', 'THIS HOUSE'];
const FLAPS = 13;
const SECTIONS = [['ab-hi', 'Hello World'], ['ab-build', 'What I build'], ['ab-proj', 'Projects'], ['ab-exp', 'Experience'], ['ab-tools', 'Toolbox'], ['ab-off', 'Off the clock']];

const out = 'target="_blank" rel="noopener noreferrer"';
const mail = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 6.5l8.5 6.5 8.5-6.5"/></svg>';
const icon = d => `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const CAPS = [
  ['AI agents', 'Agents on OpenAI and Claude: prompts, RAG and knowledge bases, guardrails, evaluation.', '<rect x="6" y="6" width="12" height="12" rx="2.5"/><path d="M9.5 3v3M14.5 3v3M9.5 18v3M14.5 18v3M3 9.5h3M3 14.5h3M18 9.5h3M18 14.5h3"/><path d="M12 9.2l.9 1.9 1.9.9-1.9.9-.9 1.9-.9-1.9-1.9-.9 1.9-.9z" fill="currentColor"/>'],
  ['Voice AI', 'Voice agents that talk on the phone: speech in and out, bookings, handoff to a person.', '<path d="M3 12h1.5M6.5 8.5v7M10 5v14M13.5 8v8M17 10.5v3M20.5 12H21"/>'],
  ['Front end and design', 'Interfaces people enjoy using, designed and built by me, down to the motion and the details.', '<rect x="2.5" y="4" width="19" height="14" rx="2"/><path d="M2.5 8h19"/><circle cx="5.2" cy="6" r=".5" fill="currentColor"/><circle cx="7.2" cy="6" r=".5" fill="currentColor"/><path d="M6 11h5M6 14h3"/><path d="M14.5 11.5l5.5 2.1-2.4 1-1 2.4z" fill="currentColor"/>'],
  ['Full-stack apps', 'React, Next.js and React Native front ends on Node.js services and SQL or NoSQL data.', '<path d="M12 3l9 4.5-9 4.5-9-4.5z"/><path d="M3 12l9 4.5 9-4.5"/><path d="M3 16.5L12 21l9-4.5"/>'],
  ['Cloud and CI/CD', 'AWS, Docker, GitHub Actions pipelines, DNS and Cloudflare, kept fast and safe.', '<path d="M7 18a4 4 0 0 1-.6-7.96A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1-.5 8.5z"/><path d="M10.4 13.7l1.7 1.7 3.2-3.2"/>'],
  ['Integrations', 'Twilio, calendars, CRMs and webhooks: the glue that makes systems work together.', '<path d="M9 3v4M15 3v4"/><path d="M6 7h12v3a6 6 0 0 1-12 0z"/><path d="M12 16v5"/>'],
  ['Games and 3D', 'This house, its range, the guns and how they feel and move: three.js and Blender, running in a browser tab.', '<path d="M12 2.5l8.5 4.75v9.5L12 21.5l-8.5-4.75v-9.5z"/><path d="M12 12l8.5-4.75M12 12v9.5M12 12L3.5 7.25"/>', true],
];
const ERAS = [
  ['2025', 'to now', [['Full-Stack Engineer (AI-Enabled)', 'Alebex AI · Vancouver', '2025 to now', 'now'], ['Full-Stack Engineer', 'BMNS Innovations · Remote', '2025'], ['Frontend Developer', 'Array · Nanaimo', '2025']]],
  ['2022', 'to 2024', [['Full-Stack Developer', 'Freelance · Remote', '2022 to 2024'], ['Senior Computer Service Technician', 'London Drugs · Vancouver', '2022 to 2024']]],
  ['2019', 'to 2021', [['Computer Science', 'Langara College · Vancouver', '2019 to 2021', 'study']]],
];
const TOOLS = [['Languages', 'TypeScript JavaScript Python SQL'], ['Front end', 'React|Next.js|React Native|Tailwind|three.js|Figma'], ['Back end', 'Node.js Express PostgreSQL MongoDB Redis'], ['AI', 'OpenAI|Claude|RAG|Voice AI'], ['Cloud', 'AWS|Docker|GitHub Actions|Cloudflare|Twilio'], ['3D', 'Blender three.js']];
const sh = (i, t) => `<div class="ab-sh"><i>0${i}</i><h3>${t}</h3></div>`;

const HTML = {
  rail: `<div class="ab-id"><figure class="ab-photo"><img src="assets/behbod.webp" width="300" height="300" alt="Behbod in the evening sun, smiling and shading his eyes with his hand" decoding="async"><i class="l"></i><i class="r"></i></figure>
<div class="ab-me"><b>Behbod Babai</b><span>Vancouver, BC</span></div></div>
<nav class="ab-nav">${SECTIONS.map(([id, t], i) => `<a href="#${id}" data-to="${id}"${i ? '' : ' class="on"'}><i>0${i + 1}</i>${t}</a>`).join('')}</nav>
<div class="ab-foot"><a href="${LINKS.linkedin}" ${out} aria-label="LinkedIn"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M4.98 3.5A2.5 2.5 0 1 1 5 8.5a2.5 2.5 0 0 1-.02-5zM3 9h4v12H3zM10 9h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.5c0-1.3-.02-3-1.83-3-1.83 0-2.11 1.43-2.11 2.9V21h-4z"/></svg></a><a href="${LINKS.github}" ${out} aria-label="GitHub"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.34 1.08 2.91.83.09-.65.35-1.08.63-1.33-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z"/></svg></a><a data-mail aria-label="Email me">${mail}</a></div>`,
  read: `<section id="ab-hi" class="ab-hero">${sh(1, 'Hello World')}
<h1>Behbod <em>Babai</em></h1>
<p class="ab-role">Full-stack engineer. I can build anything end to end, from the first pixel to the servers behind it.</p>
<div class="ab-ticker"><b>NOW BUILDING</b><div class="ab-flaps">${'<span class="ab-f"></span>'.repeat(FLAPS)}</div></div>
<p class="ab-quote">I make computers talk back<span></span></p>
<div class="ab-cta"><button type="button" class="main" data-msg>${mail}Leave me a message</button><a href="${LINKS.linkedin}" ${out}>LinkedIn</a><a href="${LINKS.github}" ${out}>GitHub</a><a href="${LINKS.oldSite}" ${out}>behi22.github.io</a></div>
<div class="ab-lead"><p>I'm a full-stack engineer who can pick up any part of a product and own it: React and TypeScript front ends, Node.js services and APIs, the databases, and the AWS, CI/CD and DevOps underneath. I design the systems, review the code, mentor engineers and ship to production.</p>
<p>A lot of my work lately is AI: agents that do real work, voice agents that hold real conversations, and the integrations that connect them to the tools a business already uses.</p>
<p>Front end and design are where I have the most fun. I designed this whole house and every feature in it, and the trailer that opens it came straight out of my imagination.</p></div></section>
<section id="ab-build">${sh(2, 'What I build')}<div class="ab-caps">${CAPS.map(([t, d, ic, wide]) => `<div class="ab-cap${wide ? ' wide' : ''}"><div class="ic">${icon(ic)}</div><div><b>${t}</b><span>${d}</span></div></div>`).join('')}</div></section>
<section id="ab-proj">${sh(3, 'Projects')}${PROJECTS.map(([t, d, live, code], i) => `<div class="ab-p"><span class="n">0${i + 1}</span><div><b>${t}</b><small>${d}</small></div><div class="links"><a href="${live}" ${out}>Live ↗</a><a href="${code}" ${out}>Code ↗</a></div></div>`).join('')}</section>
<section id="ab-exp">${sh(4, 'Experience')}<div class="ab-eras">${ERAS.map(([y, to, roles], i) => `<div class="ab-era"><div class="yr"><b${i ? '' : ' class="solid"'}>${y}</b><small>${to}</small></div><div class="roles">${roles.map(([t, w, when, k]) => `<div class="ab-r${k ? ' ' + k : ''}"><b>${t}</b><small>${w}</small><span class="ab-when">${when}</span></div>`).join('')}</div></div>`).join('')}</div></section>
<section id="ab-tools">${sh(5, 'Toolbox')}${TOOLS.map(([k, v]) => `<div class="ab-tg"><span>${k}</span><div class="chips">${v.split(v.includes('|') ? '|' : ' ').map(x => `<i>${x}</i>`).join('')}</div></div>`).join('')}</section>
<section id="ab-off" class="ab-off">${sh(6, 'Off the clock')}
<p>In my spare time I'm still building, software and hardware both. I'm a real sucker for hardware: building computers and robots, and assembling PC cases.</p>
<p>I'm a gamer, mostly shooters: Warzone, Escape from Tarkov, Battlefield, Counter-Strike, Hunt: Showdown and Rainbow Six Siege, with Elden Ring, GTA, Detroit: Become Human and Spider-Man in between. Designing this house's guns, its range and their animations was one of my favourite parts.</p>
<div class="ab-tags"><span>Real Madrid, every match</span><span>Movies and TV shows</span><span>Music</span><span>Pom juice</span><span>Jessi, my dog</span></div>
<div class="ab-tb"><div class="who"><p class="thanks">Thanks for stopping by</p><p class="sub">Make yourself at home, and leave me a message on your way out.</p><svg class="ab-sig" viewBox="0 0 360 120" aria-label="Behbod"><text x="8" y="92">Behbod</text></svg></div>
<div class="cells"><div><small>Drawn by</small><b>Behbod Babai</b></div><div><small>Project</small><b>behbod.dev</b></div><div><small>Location</small><b>Vancouver, BC</b></div><div><small>Updated</small><b>November 2026</b></div></div></div></section>`,
};

const CSS = `
.pn-about, .pn-about * { box-sizing: border-box; }
/* No blur behind it: blurring the live room under the page every frame made the house stutter. */
.pn-about { background: rgba(5,7,11,.74); }
.pn-about .pn-box { --deep: #071636; --ink: #f2f7ff; --soft: #c3d8f5; --faint: #9bb8e0; --rule: rgba(181,207,242,.22); --rule2: rgba(181,207,242,.4);
  position: relative; width: min(1080px, 100%); height: min(740px, calc(100dvh - 32px)); max-height: none; padding: 0; overflow: hidden; display: grid; grid-template-columns: 250px minmax(0, 1fr);
  border: 0; border-radius: 6px; color: var(--ink); font: 400 14px/1.7 'JetBrains Mono', ui-monospace, Consolas, monospace; box-shadow: 0 40px 90px rgba(0,0,0,.6);
  background: linear-gradient(rgba(150,195,255,.07) 1px, transparent 1px) 0 0 / 24px 24px, linear-gradient(90deg, rgba(150,195,255,.07) 1px, transparent 1px) 0 0 / 24px 24px, radial-gradient(ellipse at 40% 20%, #0c2350, #071636);
  animation: ab-rise .5s cubic-bezier(.2,.8,.2,1) both; }
@keyframes ab-rise { from { opacity: 0; transform: translateY(14px); } }
.pn-about .pn-box::before { content: ""; position: absolute; inset: 12px; border: 1px solid var(--rule2); pointer-events: none; }
.pn-about .pn-box::after { content: ""; position: absolute; inset: 8px; border: 1px solid var(--rule); pointer-events: none; }
.pn-about .pn-box > h2 { position: absolute; top: 24px; right: 24px; z-index: 3; margin: 0; font-size: 0; }
.pn-about .pn-box > h2 button { width: 36px; height: 36px; padding: 0; font-size: 0; border: 1px solid var(--rule2); border-radius: 0; background: transparent; color: var(--soft); cursor: pointer; position: relative; }
.pn-about .pn-box > h2 button::before, .pn-about .pn-box > h2 button::after { content: ""; position: absolute; left: 10px; right: 10px; top: 17px; height: 1.6px; background: currentColor; transform: rotate(45deg); }
.pn-about .pn-box > h2 button::after { transform: rotate(-45deg); }
.pn-about .pn-box > h2 button:hover { background: var(--ink); color: var(--deep); }
.pn-about a { color: inherit; text-decoration: none; }
.pn-about :focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; }
/* --r is 0 at 470 px tall and 210px from 680 up: the rail's print, words and gaps shrink with it, so it still fits. */
.ab-rail { --r: clamp(0px, calc(100dvh - 470px), 210px); display: flex; flex-direction: column; gap: calc(14px + var(--r) * 10 / 210); margin: 12px 0 12px 12px;
  padding: calc(16px + var(--r) * 10 / 210) 20px; border-right: 1px solid var(--rule2); min-height: 0; }
.ab-id { display: grid; gap: calc(12px + var(--r) * 10 / 210); }
/* My photo, a print taped in by two corners. */
.ab-photo { --ph: calc(64px + var(--r) * 86 / 210); --pad: calc(var(--ph) * .047); position: relative; justify-self: center; margin: calc(6px + var(--r) * 2 / 210) 0 0; padding: var(--pad);
  background: #f3efe6; transform: rotate(2deg); box-shadow: 0 14px 24px -8px rgba(0,0,0,.65), 0 2px 5px rgba(0,0,0,.35); }
.ab-photo img { display: block; width: var(--ph); height: var(--ph); object-fit: cover; background: #cfc6b2; }
.ab-photo::after { content: ""; position: absolute; inset: var(--pad); pointer-events: none; background: linear-gradient(135deg, rgba(255,255,255,.12), transparent 42%); }
.ab-photo i { position: absolute; top: calc(var(--ph) * -.04); width: calc(var(--ph) * .313); height: calc(var(--ph) * .107); background: rgba(232,223,196,.8);
  clip-path: polygon(3% 0, 97% 0, 100% 18%, 96% 36%, 100% 55%, 97% 74%, 100% 100%, 3% 100%, 0 82%, 4% 64%, 0 45%, 3% 26%, 0 8%); }
.ab-photo .l { left: calc(var(--ph) * -.12); transform: rotate(-44deg); }
.ab-photo .r { right: calc(var(--ph) * -.12); transform: rotate(42deg); }
/* A small print starts where my name does. */
@media (max-height: 610px) { .ab-photo { justify-self: start; } }
.ab-me b { display: block; font: 900 calc(14px + var(--r) * 2 / 210) 'Archivo', 'Arial Black', sans-serif; letter-spacing: .06em; text-transform: uppercase; }
.ab-me span { color: var(--soft); font-size: calc(10px + var(--r) / 210); letter-spacing: .12em; text-transform: uppercase; }
.ab-nav { display: grid; gap: 2px; }
.ab-nav a { display: grid; grid-template-columns: 30px minmax(0, 1fr); padding: calc(5px + var(--r) * 3 / 210) 10px; font-size: calc(12px + var(--r) / 210); color: var(--faint); border-left: 1px solid transparent; letter-spacing: .04em; transition: color .2s, background .2s; }
.ab-nav a i { font-style: normal; font-size: 10.5px; }
.ab-nav a:hover { color: var(--ink); }
.ab-nav a.on { color: var(--ink); border-left-color: var(--ink); background: rgba(242,247,255,.05); }
.ab-foot { margin-top: auto; display: flex; gap: 8px; }
.ab-foot a, .pn-about .ab-foot button { width: calc(30px + var(--r) * 4 / 210); height: calc(30px + var(--r) * 4 / 210); padding: 0; display: grid; place-items: center; border: 1px solid var(--rule2); border-radius: 0; background: transparent; color: var(--soft); cursor: pointer; }
.ab-foot a:hover, .pn-about .ab-foot button:hover { background: var(--ink); color: var(--deep); }
.ab-read { position: relative; overflow-y: auto; scroll-behavior: smooth; margin: 12px 12px 12px 0; padding: 0 44px 52px 52px; min-height: 0; scrollbar-width: thin; scrollbar-color: rgba(181,207,242,.3) transparent; }
.ab-read section { padding-top: 42px; }
.ab-sh { display: flex; align-items: baseline; gap: 14px; margin: 0 0 22px; border-bottom: 1px solid var(--rule2); padding-bottom: 8px; }
.ab-sh i { font-style: normal; font-size: 11px; color: var(--faint); letter-spacing: .12em; }
.ab-sh h3 { margin: 0; font: 900 22px 'Archivo', 'Arial Black', sans-serif; letter-spacing: .04em; text-transform: uppercase; white-space: nowrap; }
.ab-hero h1 { margin: 0 0 14px; font: 900 clamp(44px, 6.4vw, 74px)/.9 'Archivo', 'Arial Black', sans-serif; text-transform: uppercase; letter-spacing: .01em; }
.ab-hero h1 em { font-style: normal; display: block; color: transparent; -webkit-text-stroke: 1.2px var(--ink); }
.ab-role { margin: 0 0 22px; color: var(--soft); font-size: 16px; }
.ab-ticker { display: inline-flex; align-items: center; gap: 14px; margin-bottom: 18px; border: 1px solid var(--rule2); padding: 8px 12px; max-width: 100%; }
.ab-ticker b { font-weight: 700; font-size: 11px; letter-spacing: .18em; color: var(--soft); white-space: nowrap; }
.ab-flaps { display: flex; gap: 3px; }
.ab-f { position: relative; width: 17px; height: 25px; text-align: center; font: 700 14px/25px 'JetBrains Mono', monospace; overflow: hidden; background: rgba(7,22,54,.9); color: var(--ink); border: 1px solid var(--rule); }
.ab-f::after { content: ""; position: absolute; left: 0; right: 0; top: 50%; height: 1px; background: var(--rule2); }
.ab-f.turn { animation: ab-turn .22s ease-in-out; }
/* A flat squash, not a 3D turn: a 3D-turned element over the live room can make the browser drop the room's picture for a moment. */
@keyframes ab-turn { 50% { transform: scaleY(.05); } }
.ab-quote { margin: 0 0 24px; color: var(--soft); }
.ab-quote::before { content: "> "; color: var(--ink); }
.ab-quote span { display: inline-block; width: .55em; height: 1.05em; vertical-align: -2px; margin-left: 3px; background: var(--ink); animation: ab-blink 1s steps(1) infinite; }
@keyframes ab-blink { 50% { opacity: 0; } }
.ab-cta { display: flex; flex-wrap: wrap; gap: 8px; }
.ab-cta a, .pn-about .ab-cta button { display: inline-flex; align-items: center; gap: 8px; padding: 10px 15px; font: 400 13px 'JetBrains Mono', monospace; border: 1px solid var(--rule2); border-radius: 0; background: transparent; color: var(--ink); cursor: pointer; transition: transform .2s, background .2s, border-color .2s; }
.ab-cta a:hover, .pn-about .ab-cta button:hover { transform: translateY(-1px); border-color: var(--ink); }
.pn-about .ab-cta button.main { background: var(--ink); color: var(--deep); font-weight: 700; border-color: var(--ink); }
.ab-lead { margin-top: 30px; display: grid; gap: 12px; }
.ab-lead p { margin: 0; color: var(--soft); } .ab-lead p:first-child { color: var(--ink); }
.ab-caps { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border-top: 1px solid var(--rule2); border-left: 1px solid var(--rule2); }
.ab-cap { display: grid; grid-template-columns: 38px minmax(0, 1fr); gap: 14px; padding: 18px; border-right: 1px solid var(--rule2); border-bottom: 1px solid var(--rule2); transition: background .3s; }
.ab-cap:hover { background: rgba(242,247,255,.05); }
.ab-cap .ic { width: 38px; height: 38px; display: grid; place-items: center; border: 1px solid var(--rule2); color: var(--ink); }
.ab-cap b { display: block; margin: 1px 0 3px; font-size: 14px; } .ab-cap span { color: var(--soft); font-size: 12.5px; line-height: 1.55; }
.ab-cap.wide { grid-column: span 2; }
.ab-p { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; gap: 16px; align-items: center; padding: 16px 4px; }
.ab-p + .ab-p { border-top: 1px dashed var(--rule2); }
.ab-p .n { color: var(--faint); font-size: 11px; }
.ab-p b { font: 900 17px 'Archivo', 'Arial Black', sans-serif; text-transform: uppercase; letter-spacing: .03em; }
.ab-p small { display: block; color: var(--soft); font-size: 12.5px; margin-top: 2px; }
.ab-p .links { display: flex; gap: 6px; }
.ab-p .links a { padding: 6px 10px; border: 1px solid var(--rule2); color: var(--soft); text-transform: uppercase; letter-spacing: .1em; font-size: 11px; white-space: nowrap; transition: color .2s, background .2s; }
.ab-p .links a:hover { background: var(--ink); color: var(--deep); }
.ab-era { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 24px; padding: 18px 0; }
.ab-era + .ab-era { border-top: 1px dashed var(--rule2); }
.ab-era .yr b { display: block; font: 900 46px/.9 'Archivo', 'Arial Black', sans-serif; color: transparent; -webkit-text-stroke: 1.2px var(--ink); letter-spacing: .02em; }
.ab-era .yr b.solid { color: var(--ink); -webkit-text-stroke: 0; }
.ab-era .yr small { display: block; margin-top: 8px; font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--soft); }
.ab-era .roles { position: relative; display: grid; gap: 4px; padding-left: 26px; }
.ab-era .roles::before { content: ""; position: absolute; left: 6px; top: 12px; bottom: 12px; width: 1px; background: var(--rule2); }
.ab-r { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: 16px; padding: 8px 0; }
.ab-r::before { content: ""; position: absolute; left: -24px; top: 15px; width: 9px; height: 9px; transform: rotate(45deg); border: 1.5px solid var(--ink); background: var(--deep); }
.ab-r.now::before { background: var(--ink); box-shadow: 0 0 0 4px rgba(242,247,255,.12); }
.ab-r.study::before { border-style: dashed; }
.ab-r b { font-size: 14px; } .ab-r small { grid-column: 1; font-size: 12.5px; color: var(--soft); }
.ab-r .ab-when { grid-column: 2; grid-row: 1 / span 2; align-self: center; font-size: 11px; font-weight: 700; letter-spacing: .06em; border: 1px solid var(--rule2); padding: 3px 9px; white-space: nowrap; }
.ab-r.now .ab-when { background: var(--ink); color: var(--deep); border-color: var(--ink); }
.ab-tg { display: grid; grid-template-columns: 100px minmax(0, 1fr); gap: 14px; align-items: baseline; padding: 9px 0; }
.ab-tg + .ab-tg { border-top: 1px dashed var(--rule); }
.ab-tg > span { font-size: 11px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--soft); }
.ab-tg .chips, .ab-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.ab-tg .chips i { font-style: normal; font-size: 12.5px; padding: 3px 10px; border: 1px solid var(--rule2); }
.ab-off p { margin: 0 0 12px; color: var(--soft); }
.ab-tags { gap: 8px; margin-top: 8px; } .ab-tags span { padding: 7px 12px; font-size: 12.5px; border: 1px solid var(--rule2); }
.ab-tb { margin-top: 44px; display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); border: 1px solid var(--rule2); }
.ab-tb .who { padding: 22px 24px; border-right: 1px solid var(--rule2); display: grid; gap: 4px; }
.ab-tb p { margin: 0; }
.ab-tb .thanks { font: 900 22px 'Archivo', 'Arial Black', sans-serif; text-transform: uppercase; letter-spacing: .03em; }
.ab-tb .sub { color: var(--soft); }
.ab-tb .cells { display: grid; grid-template-rows: repeat(4, 1fr); }
.ab-tb .cells div { padding: 10px 16px; border-bottom: 1px solid var(--rule2); display: grid; }
.ab-tb .cells div:last-child { border-bottom: 0; }
.ab-tb .cells small { color: var(--soft); font-size: 10.5px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; }
.ab-tb .cells b { font-size: 13px; font-weight: 500; }
.ab-sig { display: block; width: 100%; max-width: 360px; height: auto; overflow: visible; margin-top: 6px; color: var(--ink); }
.ab-sig text { font: 400 78px 'Allura', 'Segoe Script', cursive; fill: currentColor; fill-opacity: 0; stroke: currentColor; stroke-width: .9; stroke-dasharray: 900; stroke-dashoffset: 900; }
.ab-sig.in text { animation: ab-pen 2.4s cubic-bezier(.55,.1,.35,1) forwards, ab-ink .9s ease 1.7s forwards; }
@keyframes ab-pen { to { stroke-dashoffset: 0; } } @keyframes ab-ink { to { fill-opacity: 1; stroke-width: 0; } }
/* A phone, or a screen too short for the rail (a phone held sideways): the top bar. */
@media (max-width: 760px), (max-height: 469px) {
  .pn-about { padding: 0; }
  .pn-about .pn-box { width: 100%; height: 100dvh; border-radius: 0; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .pn-about .pn-box::before, .pn-about .pn-box::after { display: none; }
  .pn-about .pn-box > h2 { top: 14px; right: 14px; }
  .ab-rail { --r: 210px; margin: 0; border-right: 0; border-bottom: 1px solid var(--rule2); padding: 16px 16px 10px; gap: 12px; padding-top: calc(16px + env(safe-area-inset-top, 0px)); }
  .ab-id { display: flex; align-items: center; gap: 16px; }
  .ab-photo { --ph: 46px; --pad: 3px; flex: none; margin: 2px 0 0; box-shadow: 0 5px 9px -3px rgba(0,0,0,.6), 0 1px 2px rgba(0,0,0,.35); }
  .ab-photo i { top: -2px; width: 18px; height: 6px; } .ab-photo .l { left: -7px; } .ab-photo .r { right: -7px; }
  .ab-nav { display: flex; overflow-x: auto; gap: 6px; scrollbar-width: none; }
  .ab-nav a { display: block; white-space: nowrap; padding: 6px 12px; border: 1px solid var(--rule2); }
  .ab-nav a i, .ab-foot { display: none; }
  .ab-read { margin: 0; padding: 0 18px calc(40px + env(safe-area-inset-bottom, 0px)); }
  .ab-caps { grid-template-columns: minmax(0, 1fr); } .ab-cap.wide { grid-column: auto; }
  .ab-p { grid-template-columns: 26px minmax(0, 1fr); } .ab-p .links { grid-column: 2; }
  .ab-era { grid-template-columns: minmax(0, 1fr); gap: 10px; } .ab-era .yr b { font-size: 36px; }
  .ab-r { grid-template-columns: minmax(0, 1fr); } .ab-r .ab-when { grid-column: 1; grid-row: auto; justify-self: start; margin-top: 6px; }
  .ab-tg { grid-template-columns: minmax(0, 1fr); gap: 6px; }
  .ab-tb { grid-template-columns: minmax(0, 1fr); } .ab-tb .who { border-right: 0; border-bottom: 1px solid var(--rule2); }
  .ab-f { width: 14px; height: 22px; font-size: 12px; line-height: 22px; }
}
@media (prefers-reduced-motion: reduce) { .pn-about *, .pn-about .pn-box { animation: none !important; transition: none !important; } .ab-sig text { fill-opacity: 1; stroke-width: 0; } .ab-read { scroll-behavior: auto; } }
`;

// The page's two halves for the panel, with what makes them move; stop() ends it all when the panel closes.
export function aboutView({ message }) {
  if (!document.getElementById('ab-css')) { const s = document.createElement('style'); s.id = 'ab-css'; s.textContent = CSS; document.head.append(s); }
  const rail = document.createElement('aside'), read = document.createElement('main');
  rail.className = 'ab-rail'; read.className = 'ab-read';
  rail.innerHTML = HTML.rail; read.innerHTML = HTML.read;
  for (const b of [...rail.querySelectorAll('[data-msg]'), ...read.querySelectorAll('[data-msg]')]) b.addEventListener('click', message);
  // My email, put together here rather than written whole in the page, so address scrapers have less to find.
  rail.querySelector('[data-mail]').href = 'mailto:' + ['behibabai', 'gmail.com'].join('@');
  // The flaps turn one letter at a time to the next thing I build.
  const cells = [...read.querySelectorAll('.ab-f')], timers = [];
  let word = 0;
  const flip = w => {
    const s = w.padEnd(FLAPS, ' ');
    cells.forEach((c, i) => {
      const ch = s[i] === ' ' ? '' : s[i];
      if (c.textContent === ch) return;
      timers.push(setTimeout(() => { c.classList.remove('turn'); void c.offsetWidth; c.classList.add('turn'); timers.push(setTimeout(() => { c.textContent = ch; }, 110)); }, i * 40));
    });
  };
  flip(BUILDING[0]);
  const every = setInterval(() => { word = (word + 1) % BUILDING.length; flip(BUILDING[word]); }, 2600);
  // The rail lights the section being read and takes you to one.
  const links = [...rail.querySelectorAll('.ab-nav a')], secs = links.map(a => read.querySelector('#' + a.dataset.to));
  const spy = () => {
    const top = read.scrollTop + 90;
    let on = 0;
    secs.forEach((s, i) => { if (s.offsetTop <= top) on = i; });
    if (read.scrollTop + read.clientHeight >= read.scrollHeight - 4) on = secs.length - 1;
    links.forEach((a, i) => a.classList.toggle('on', i === on));
  };
  read.addEventListener('scroll', spy, { passive: true });
  links.forEach((a, i) => a.addEventListener('click', e => { e.preventDefault(); read.scrollTo({ top: secs[i].offsetTop - 8 }); }));
  // My signature writes itself in once the end comes into view.
  const sig = read.querySelector('.ab-sig');
  const seen = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { sig.classList.add('in'); seen.disconnect(); } }, { root: read, threshold: 0.5 });
  seen.observe(read.querySelector('.ab-tb'));
  return { nodes: [rail, read], stop() { clearInterval(every); timers.forEach(clearTimeout); seen.disconnect(); } };
}
