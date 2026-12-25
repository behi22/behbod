const after = ms => new Promise(done => setTimeout(done, ms));

// Which set stands on the coffee table, and when it is put there. An ordinary day has the everyday one. On a holiday its own
// is asked for; when that fails, or has not come in `spare` ms, the everyday one comes too and stands there until the
// holiday's does. The low shelf's things wait for neither. Until `behindTheBar` is over sets are put down at once; what comes
// later waits until nobody sees the table, so nothing changes under anyone's eyes.
//   bring(id): a set ready to be shown, or an error; lay(set), clear(set): on the table and off it; say(text, e): a warning;
//   wait(ms): how long a file may hold up the rest
export function makeLaying({ feast, bring, lay, clear, seen, say, wait = after, spare = 3000 }) {
  const sets = [], waiting = [];
  let table = null, open = false, laid, feastLaid;
  const tableReady = new Promise(done => { laid = done; }), feastReady = new Promise(done => { feastLaid = done; });
  const put = work => new Promise(done => { const now = () => { work(); done(); }; if (open) waiting.push(now); else now(); });
  const setOn = set => put(() => {
    // The holiday's own is there already.
    if (table && set.id !== feast) return clear(set);
    if (table) { sets.splice(sets.indexOf(table), 1); clear(table); }
    table = set; sets.push(set); lay(set); laid(set);
    if (set.id === feast) feastLaid(set);
  });
  const everyday = () => bring('everyday').then(setOn).catch(e => say('the coffee table could not be set', e));
  async function all() {
    const shelf = bring('shelf').then(set => put(() => { sets.push(set); lay(set); })).catch(e => say('the low shelf could not be set', e));
    if (feast) {
      const own = bring(feast).then(setOn).then(() => true, e => { say(`the ${feast} table could not be set, an ordinary day's instead`, e); return false; });
      const came = await Promise.race([own, wait(spare)]);
      await Promise.all([own, shelf, came ? null : everyday()]);
    } else await Promise.all([everyday(), shelf]);
    laid(table);
  }
  return {
    sets, tableReady, feastReady,
    get table() { return table; },
    // Done when everything is laid, or after `patience` ms: the loading bar waits no longer than that.
    async behindTheBar(patience = 8000) { await Promise.race([all(), wait(patience)]); open = true; },
    tick() { if (waiting.length && !seen()) for (const now of waiting.splice(0)) now(); },
  };
}
