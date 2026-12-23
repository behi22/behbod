// Something made on the graphics card (`make`), which a browser can take away at any moment. What was made by then is lost,
// and three may wait for ever for a shader it has lost, so the making is not waited for any more and begun again once the
// card is back: once, and once more for somebody who has pressed (`waited()`), as it may be the making that costs the card.
// `card`: `lost()`, is it away; `onLoss(fn)` tells, and gives back how to stop it; `back()`, once it is there. `make` gets
// `cut()`: true once its work is for nothing. What it still brings then is destroyed.
export async function madeWhole(card, make, waited) {
  const again = new Set();
  for (;;) {
    if (card.lost()) await card.back();
    let cut = false, tell;
    const loss = new Promise(r => { tell = r; }), quiet = card.onLoss(() => { cut = true; tell(); }), mine = make(() => cut), whole = () => !cut && !card.lost();
    try {
      const made = await Promise.race([mine, loss]);
      if (whole()) return made;
    } catch (e) { if (whole()) throw e; } finally { quiet(); }
    mine.then(late => late?.destroy(), () => {});
    const who = waited();
    if (again.has(who)) throw new Error('the graphics card was lost each time');
    again.add(who);
  }
}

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
