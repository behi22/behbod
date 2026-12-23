// The backgammon board and its helper (`make`, `help`): made ready while one is near the table, a little at a time and
// never two at once, kept for the next game, and given back once one has been away for a while.
export function makeKeep({ make, help }) {
  let kept = null, last = Promise.resolve();
  return {
    // The one there is, or a new one begun: `view` a promise of the board (null if it was given back first). `waited`:
    // somebody has pressed and waits for it.
    ready(room, waited = false) {
      if (kept) { kept.waited ||= waited; return kept; }
      const mine = kept = { waited, gone: false, made: null, helper: help() };
      mine.view = last.then(() => (mine.gone ? null : make(room, mine)))
        .then(v => { if (v && mine.gone) { v.destroy(); return null; } return (mine.made = v); });
      // One that could not be made is no use to the next press.
      last = mine.view.catch(() => { mine.helper.stop(); if (kept === mine) kept = null; });
      return mine;
    },
    giveBack() {
      if (!kept) return;
      kept.gone = true;
      kept.helper.stop();
      kept.made?.destroy();
      kept = null;
    },
  };
}
