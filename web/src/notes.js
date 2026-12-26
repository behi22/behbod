// The lane at the top left where every message comes in: a line draws down the screen's edge, the words slide out of
// it, and the line shrinks as the message runs out. Hover one on a computer and it waits.
import { noteOf, overflow } from './pure/notes.js';
import { fontsListed } from './fonts.js';

const ICON = {
  ach: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  unl: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.7-1.6"/>',
  msg: '<path d="M4 5h16v10H9.5L5 19z"/>',
  note: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/>',
  day: '<rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  'BH-22': '<rect x="5" y="8" width="14" height="10" rx="3"/><path d="M12 4.5V8M9.5 13h.01M14.5 13h.01"/>',
  Pishi: '<path d="M5 19.5v-8L4 5l4 3h8l4-3-1 6.5v8z"/><path d="M9.5 13.5h.01M14.5 13.5h.01"/>',
  Jessi: '<path d="M6 9.5C6 7 8.7 5.5 12 5.5S18 7 18 9.5V15a6 6 0 0 1-12 0z"/><path d="M6.5 8 4 6v6l2 1M17.5 8 20 6v6l-2 1M10 12h.01M14 12h.01M11 16h2"/>',
};
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const OPEN_AFTER = 170, CLOSE_FOR = 200, GONE_AFTER = 620;

export function makeNotes({ lane, live, liveNote = live }) {
  const span = (cls, text) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; return s; };
  function card(n) {
    const nt = document.createElement('div');
    nt.className = `nt nt-${n.kind}${n.icon === 'day' ? ' nt-day' : ''}`;
    nt.style.setProperty('--dur', `${n.dur}ms`);
    nt.innerHTML = `<span class="bar"></span><span class="ic">${svg(ICON[n.icon] || ICON[n.from] || ICON[n.kind] || ICON.msg)}</span>`;
    const tx = document.createElement('span'); tx.className = 'tx';
    if (n.eyebrow) { const eb = span('eb', n.eyebrow); if (n.meta) eb.append(span('em', n.meta)); tx.append(eb); }
    tx.append(span('tt', n.title));
    if (n.sub) tx.append(span('sb', n.sub));
    nt.append(tx);
    return nt;
  }
  // The cards showing now, newest first (not the unseen warm-up ones).
  const showing = () => [...lane.children].filter(s => s.classList.contains('slot') && !s.closing);
  function close(slot) {
    if (slot.closing) return;
    slot.closing = true; clearTimeout(slot.t);
    const nt = slot.firstChild.firstChild.firstChild;
    nt.classList.remove('open', 'hold');
    setTimeout(() => { nt.classList.add('out'); slot.classList.remove('in'); }, CLOSE_FOR);
    setTimeout(() => slot.remove(), GONE_AFTER);
  }
  function push(input) {
    const n = noteOf(input);
    (n.kind === 'note' ? liveNote : live).textContent = n.text;
    const slot = document.createElement('div'), inner = document.createElement('div'), pad = document.createElement('div'), nt = card(n);
    slot.note = n; slot.className = 'slot'; inner.className = 'inner'; pad.className = 'pad';
    pad.append(nt); inner.append(pad); slot.append(inner);
    lane.prepend(slot);
    overflow(showing()).forEach(close);
    let left = n.dur, started = 0;
    const arm = () => { started = performance.now(); slot.t = setTimeout(() => close(slot), left); };
    nt.addEventListener('mouseenter', () => { if (!nt.classList.contains('open') || slot.closing) return; clearTimeout(slot.t); left -= performance.now() - started; nt.classList.add('hold'); });
    nt.addEventListener('mouseleave', () => { if (!nt.classList.contains('hold') || slot.closing) return; nt.classList.remove('hold'); arm(); });
    // Two frames, so the card is laid out shut before it opens and the opening is seen.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (slot.closing) return;
      slot.classList.add('in'); nt.classList.add('in');
      setTimeout(() => { if (slot.closing) return; nt.classList.add('open'); arm(); }, OPEN_AFTER);
    }));
    return n;
  }
  return {
    push,
    // Shuts a message that is over before its time (what push gave back).
    drop(n) { showing().filter(s => s.note === n).forEach(close); },
    // While the house loads under the welcome screen: the title font fetched and one card of each kind laid out out of
    // sight, so the first real message (the welcome achievement, as the house appears) has nothing left to load.
    warm() {
      fontsListed().then(() => document.fonts?.load("800 17px 'Archivo'")).catch(() => {});
      const box = document.createElement('div');
      box.className = 'lane-warm';
      for (const n of [{ kind: 'ach', title: 'Welcome home', count: 1, of: 21 }, { kind: 'unl', title: 'The gold colorway', sub: 'Wear it' }, 'BH-22: hello', { kind: 'note', eyebrow: 'Quality', title: 'Lowered', sub: 'Settings' }]) {
        const nt = card(noteOf(n)); nt.classList.add('in', 'open'); box.append(nt);
      }
      lane.append(box);
      requestAnimationFrame(() => requestAnimationFrame(() => box.remove()));
    },
    clear() { lane.textContent = ''; },
    // What is showing now, newest first: for the tests.
    get shown() { return showing().map(s => s.querySelector('.nt').className.match(/nt-(\w+)/)[1] + ':' + s.querySelector('.tt').textContent); },
  };
}
