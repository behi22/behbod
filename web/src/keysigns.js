// What stands on this visitor's own letter keys: the browser says so where it can (Chrome, Edge); elsewhere each key is learned
// as it is first pressed. Until then it is an English keyboard. A number key has its number on it in every country.
import { sign, LETTER_KEYS } from './audio/pure/notes.js';

const tidy = (code, key) => (!code.startsWith('Digit') && key?.length === 1 && /[!-\u024f]/.test(key) ? key.toUpperCase() : null);

export function makeKeySigns({ changed = () => {}, nav = navigator } = {}) {
  const own = new Map();
  const put = (code, key) => { const s = tidy(code, key); if (!s || s === say(code)) return false; own.set(code, s); return true; };
  const say = code => own.get(code) || sign(code);
  return {
    say,
    async ask() { try { const all = await nav.keyboard.getLayoutMap(); let any = false; for (const code of LETTER_KEYS) any = put(code, all.get(code)) || any; if (any) changed(); } catch { /* learned as they are pressed */ } },
    learn(e) { if (LETTER_KEYS.includes(e.code) && !e.shiftKey && put(e.code, e.key)) changed(); },
  };
}
