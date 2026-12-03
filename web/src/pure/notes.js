// What a message on screen says and how long it stays. Four kinds: a quiet line (msg), an achievement (ach), something
// unlocked (unl) and a note about the house itself (note).
export const LANE_MAX = 3;
export const FROM = ['BH-22', 'Pishi', 'Jessi'];
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

export function durationOf(n) {
  if (n.kind === 'ach') return 5000;
  if (n.kind === 'unl') return 7000;
  if (n.kind === 'note') return 9000;
  return 3600 + (n.text || '').length * 25;
}

// A line of text, or a message already split into parts. A line that starts with who said it ("BH-22: ..." or
// "Pishi is ...") shows them on its own above the words. `text` stays the whole line: it is what a screen reader hears.
export function noteOf(input) {
  const n = typeof input === 'string' ? { kind: 'msg', text: input } : { kind: 'msg', ...input };
  if (n.kind === 'msg' && n.title == null) {
    const text = String(n.text ?? '');
    const who = FROM.find(w => text.startsWith(w + ': ') || text.startsWith(w + ' '));
    n.eyebrow = who ?? null;
    n.from = who ?? null;
    n.title = who ? cap(text.slice(who.length + (text[who.length] === ':' ? 2 : 1))) : text;
  }
  if (n.kind === 'ach') { n.eyebrow = 'Achievement'; n.meta = n.count && n.of ? `${n.count} of ${n.of}` : null; n.text ??= `Achievement: ${n.title}`; }
  if (n.kind === 'unl') { n.eyebrow = 'Unlocked'; n.text ??= `Unlocked: ${n.title}.${n.sub ? ' ' + n.sub + '.' : ''}`; }
  n.text ??= [n.eyebrow, n.title, n.sub].filter(Boolean).join('. ');
  n.dur ??= durationOf(n);
  return n;
}

// The newest comes in on top; past the most the lane holds, the oldest still showing is the one to go.
export function overflow(shown, max = LANE_MAX) {
  return shown.length > max ? shown.slice(max) : [];
}
