'use strict';
// The game open in two tabs of one browser: both read and write the same three records (game.js GM.runKey). The run being played in one of
// them holds its record with a lock of the browser's (Web Locks), and the other tab does not take that run up, write over it or delete it.
// The browser lets the lock go by itself when the page is closed, loaded again or dies: nothing is written down that could shut a record
// for good. A browser without such locks goes on as before.
//   T.hold(slot)  this page plays the run of that record (game.js GM.saveRun); let go by T.free (GM.clearRun) or once the run is left
//   T.mine(slot)  this page holds it
//   T.busy(slot)  its run is under way in another tab, by the last look (T.look: on the title and in the hall every 2 s, and when the page
//                 comes into view). G.emit('tabs') when that changes
(function () {
  const T = (G.Tabs = {});
  const LK = typeof navigator !== 'undefined' && navigator.locks && navigator.locks.request && navigator.locks.query ? navigator.locks : null;
  const NAME = 'abyssal_descent_run_', WHY = '別のタブでプレイ中';
  T.WHY = WHY;
  let own = 0, cur = null, others = new Set(), sig = '';
  const had = new Set(); // (this page's locks granted and not yet let go by the browser: a look in that moment still finds them)
  T.hold = function (slot) {
    if (!slot || own === slot) return;
    T.free(); own = slot;
    if (!LK) return;
    // (asked for in its turn, not "now or never": one just let go for the same record is still on its way out)
    const h = (cur = { slot, gone: false, end: null });
    LK.request(NAME + slot, () => (h.gone ? undefined : new Promise((end) => { h.end = end; had.add(h); }))).catch(() => { /* no lock: as without */ }).then(() => { had.delete(h); });
  };
  T.free = function (slot) {
    if (slot && slot !== own) return;
    own = 0; const h = cur; cur = null;
    if (h) { h.gone = true; if (h.end) h.end(); }
  };
  T.mine = (slot) => !!slot && own === slot;
  T.busy = (slot) => others.has(slot);
  T.look = function () {
    if (!LK) return Promise.resolve();
    // (one of this page's own let go while the browser looks: it is still in what the look finds and no longer in had - a run just left for the
    // hall read as played in another tab for 2 s)
    const was = [...had];
    return LK.query().then((q) => {
      const mine = new Set([...was, ...had].map((h) => h.slot)), l = [];
      for (const x of q.held || []) { const n = x.name.indexOf(NAME) === 0 ? +x.name.slice(NAME.length) : 0; if (n && !mine.has(n)) l.push(n); }
      const s = l.sort().join(); if (s === sig) return;
      sig = s; others = new Set(l); G.emit('tabs');
    }).catch(() => { /* as it was */ });
  };
  const waiting = () => { const g = G.game; return !g || g.state === 'title' || !!(G.Lobby && G.Lobby.active); };
  let n = 0;
  if (LK) setInterval(() => {
    const g = G.game;
    if (own && !(g && g.run && !g.run.lobby && g.slot === own)) T.free();
    if (++n % 2 === 0 && !document.hidden && waiting()) T.look();
  }, 1000);
  if (LK) for (const [t, ev] of [[document, 'visibilitychange'], [window, 'focus']]) t.addEventListener(ev, () => { if (!document.hidden && waiting()) T.look(); });
  T.look();
})();
