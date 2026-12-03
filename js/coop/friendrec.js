'use strict';
// Co-op: what you have done with each friend - the runs gone down together, the deepest area reached together, the hardest difficulty
// cleared together - shown on its card in the friends' screen (and on one met lately). Kept in your own save, in the friends' record
// (friends.js: its key, under fr), by the other's friend code: { CODE: { n: runs, a: deepest area, d: difficulty cleared, l: its extra
// level, r: the last run counted, t: when } }. A save from before it has none: an empty record.
// Counted as a run ends: every way out of one goes through K.payRun (core.js), and a clear through the game's own victory. Whoever was in the
// run with you is counted (seen there, not only at its end); a run is counted once whatever happens in it - a reload, coming back in after
// a cut line, joining it again - for it is known by the host's station and the run's seed. A friend removed takes its record with it.
(function () {
  const K = G.Coop, F = () => K.Friends;
  const N = () => window.CoopNet;
  const FR = (K.FriendRec = {});
  const MAX = 60;
  const CODE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;
  const RANK = { easy: 1, normal: 2, hard: 3, extra: 3 };
  const rank = (d, l) => (RANK[d] ? RANK[d] + (d === 'extra' ? Math.max(1, l | 0) : 0) : 0);

  // ---------------- the record ----------------
  const book = () => {
    const r = F().store();
    if (!r.fr || typeof r.fr !== 'object' || Array.isArray(r.fr)) r.fr = {};
    return r.fr;
  };
  const entry = (c) => { const s = book()[c]; return s && typeof s === 'object' && (s.n | 0) > 0 ? s : null; };
  FR.get = (c) => { const s = entry(c); return s ? { n: s.n | 0, a: s.a | 0, d: RANK[s.d] ? s.d : '', l: s.l | 0 } : null; };
  // the line on a card (nothing yet: no line)
  FR.text = function (c) {
    const s = FR.get(c); if (!s) return '';
    const D = G.Run.DIFFS, cl = s.d && D[s.d] ? (s.d === 'extra' ? D.extra.name + Math.max(1, s.l) : D[s.d].name) : '';
    return `一緒に ${s.n} 回${s.a > 0 ? `　最深 エリア${s.a}` : ''}${cl ? `　クリア ${cl}` : ''}`;
  };
  FR.line = (c) => { const t = FR.text(c); return t ? `<small class="fr-rec">${t}</small>` : ''; };
  // (more than MAX kept: those neither friends nor met lately go first, the oldest first)
  function trim() {
    const b = book(), ks = Object.keys(b); if (ks.length <= MAX) return;
    const r = F().store(), keep = new Set(r.list.map((e) => e.c).concat(r.recent.map((x) => x.c)));
    ks.sort((x, y) => (keep.has(x) ? 1 : 0) - (keep.has(y) ? 1 : 0) || (b[x].t || 0) - (b[y].t || 0));
    for (const k of ks.slice(0, ks.length - MAX)) delete b[k];
  }

  // ---------------- the run under way ----------------
  // { id: the host's station and the run's seed, mates: code -> the deepest area there together }
  let run = null;
  const runId = () => { const g = G.game, h = K.role === 'host' ? N().station.id : K.code; return h && g.seed !== undefined ? h + ':' + g.seed : ''; };
  function look() {
    const g = G.game;
    if (!K.live || !g.run || g.run.lobby || g.run.dev || !(g.area > 0)) return;
    const id = runId(); if (!id) return;
    if (!run || run.id !== id) run = { id, mates: new Map() };
    const me = F().code();
    for (const rp of K.players.values()) {
      const c = rp.addr; if (rp.id === K.id || !CODE.test(c || '') || c === me || !K.samePlace(rp)) continue;
      run.mates.set(c, Math.max(run.mates.get(c) || 0, g.area | 0));
    }
  }
  FR.look = look;
  // the run over (or cleared: d, the difficulty): each one in it counted, once a run
  function count(clear) {
    try {
      look();
      if (!run || run.id !== runId() || !run.mates.size) return;
      const b = book();
      for (const [c, a] of run.mates) {
        const s = entry(c) || { n: 0, a: 0, d: '', l: 0 };
        if (s.r !== run.id) { s.n = (s.n | 0) + 1; s.r = run.id; }
        s.a = Math.max(s.a | 0, a | 0);
        if (clear && rank(clear.id, clear.lv) > rank(s.d, s.l)) { s.d = clear.id; s.l = clear.id === 'extra' ? Math.max(1, clear.lv | 0) : 0; }
        s.t = Date.now();
        b[c] = s;
      }
      trim(); F().keep();
      if (F().repaint) F().repaint();
    } catch (e) { console.error(e); }
  }
  FR.count = count;

  // ---------------- installed once the rest of js/coop is up ----------------
  const CSS = '.mt-card .mt-tx small.fr-rec{display:block;color:#c9ad74;letter-spacing:.03em}';
  const ready = () => K.Friends && K.Friends.store && K.payRun && G.game && G.game.victory;
  const boot = () => {
    if (!ready()) { setTimeout(boot, 200); return; }
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const pay = K.payRun;
    K.payRun = function (end) { count(null); return pay.apply(this, arguments); };
    // (the clear: sync.js passes the first one's on to everyone through this same function, its own wrap being put on later)
    const g = G.game, vic = g.victory;
    g.victory = function () {
      const was = g.won, r = vic.apply(this, arguments);
      if (!was && g.won) { const d = (g.run && g.run.diff) || G.Run.cur; count({ id: d.id, lv: d.lv | 0 }); }
      return r;
    };
    const rm = K.Friends.remove;
    K.Friends.remove = function (c) { try { delete book()[c]; } catch (e) { /* nothing kept */ } return rm.apply(this, arguments); };
    setInterval(look, 1000);
  };
  // (before core.js starts the room - its wraps of the game's victory, sync.js, come after this one and so call it)
  boot();
})();
