'use strict';
// The run's clock: how long a run took, from the lift going down in the hall (game.js startRun) to its end (a clear, a death, giving it up).
// ONE clock: GM.run.playT. The HUD's ⏱, the result screens, the 功績's row (meta.js M.timeBonus) and the records all read it.
// What it counts: every frame the game is run (game.js update0), each as long as the frame loop gives it (at most 0.05 s a frame, as the
// game itself), NOT scaled by the game's time scale - a parry's slow, a mythic's, a slowing boon - so a slowed moment counts as long as it
// was played (a developer's speed does scale it: a bot run at x4 counts what it would have taken). Not counted: the title and the hall, a
// menu that stops the game (paused / modal / resuming), a hidden tab, an area being made (the fade between areas, its shaders compiled),
// the revive prompt. In a shared game the world does not stop for a menu or a hidden tab, so neither does its clock (hooks.live).
// Kept in the run (GM.run: the checkpoint, the mid-area save and a soul lantern's restart carry it):
//   playT   the run's time (a guest of a shared game: the host's, coop/core.js)
//   selfT   this page's own time in the run (a guest that came in late: less than playT)
//   areaLog [[area, kind, seconds], ...] the areas left behind; areaCur [area, kind, playT at its entry] the one you are in
//   gateW   { total, by: { area: seconds } } the time this player stood in a gate waiting for the others (RC.gateWait: a game of several
//           players; alone the way on opens at once). Measured only, shown nowhere; kept in the run's record as w
// At the run's end (game.js recordRun, coop/core.js K.payRun), once a run, the save's G.save.data.runlog:
//   best[diff][class]  the fastest clear { t, at }                       (diff: easy / normal / hard / extraN, as records.clears)
//   recent[diff|class] the last 20 runs { id, at, a: area reached, e: c(lear) / d(eath) / q(uit), t, s: own time when it differs }
//   last               the last run with its areas { at, d, c, e, t, log }
(function () {
  const RC = (G.RunClock = {});
  RC.hooks = { live: null }; // live() -> true: a shared game under way (its world runs through menus and hidden tabs)
  RC.KEEP = 20;
  const STOP = new Set(['title', 'paused', 'modal', 'resuming']);
  const r2 = (v) => Math.round(v * 100) / 100, r1 = (v) => Math.round(v * 10) / 10;
  const GM = () => G.game;
  RC.on = (r) => !!r && !r.lobby;

  // one frame of the game (game.js update0): dt the frame's own length (not the game's time scale)
  RC.tick = function (dt) {
    const g = GM(), r = g.run;
    if (!RC.on(r) || !(dt > 0) || r._timeEnd) return;
    if (g.state === 'title' || g.transitioning || g._warming || g.deathFrozen) return;
    const live = !!(RC.hooks.live && RC.hooks.live());
    if (!live && (document.hidden || STOP.has(g.state))) return;
    r.playT = (r.playT || 0) + dt;
    r.selfT = (r.selfT || 0) + dt;
  };
  // dt seconds stood in a gate waiting for the rest (its own clock, as playT: not counted while the run's clock stands)
  RC.gateWait = function (dt) {
    const g = GM(), r = g.run;
    if (!RC.on(r) || !(dt > 0) || r._timeEnd || g.transitioning) return;
    const W = r.gateW && typeof r.gateW === 'object' ? r.gateW : (r.gateW = { total: 0, by: {} });
    W.total = r2((W.total || 0) + dt);
    const by = W.by || (W.by = {}); by[g.area] = r2((by[g.area] || 0) + dt);
  };
  // an area entered (game.js enterArea, before its checkpoint is written): the one left is closed. The same area again (a soul lantern's
  // restart, a run taken up again) goes on with its own time
  RC.enter = function (n, kind) {
    const r = GM().run; if (!RC.on(r)) return;
    const c = r.areaCur;
    if (c && c[0] === n) return;
    if (c) close(r);
    r.areaCur = [n, kind, r2(r.playT || 0)];
  };
  function close(r) {
    const c = r.areaCur; if (!c) return;
    (r.areaLog || (r.areaLog = [])).push([c[0], c[1], r1(Math.max(0, (r.playT || 0) - c[2]))]);
    r.areaCur = null;
  }
  // the areas of the run so far, the one you are in too: [[area, kind, seconds], ...]
  RC.areas = function (r) {
    r = r || GM().run; if (!RC.on(r)) return [];
    const L = (r.areaLog || []).slice(), c = r.areaCur;
    if (c) L.push([c[0], c[1], r1(Math.max(0, (r.playT || 0) - c[2]))]);
    return L;
  };
  RC.diffKey = (d) => (!d ? 'normal' : d.id === 'extra' ? 'extra' + Math.max(1, d.lv | 0) : d.id);
  const ECODE = { clear: 'c', death: 'd', quit: 'q' };

  // the run is over (how: clear / death / quit): the clock stops, and the run is written down once
  RC.end = function (how) {
    const g = GM(), r = g.run;
    if (!RC.on(r) || r._timeEnd) return null;
    r._timeEnd = how || 'quit';
    close(r);
    if (r.dev || g.tutorial || g.slot === null) return null; // (a developer's run, the training: nothing kept)
    const t = r1(r.playT || 0), s = r1(r.selfT || 0);
    const ent = { id: Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), at: Date.now(), a: g.area | 0, e: ECODE[how] || 'q', t };
    if (Math.abs(s - t) > 1) ent.s = s;
    if (r.gateW && r.gateW.total > 0) ent.w = r1(r.gateW.total);
    const dk = RC.diffKey(r.diff), cls = r.cls || (G.player && G.player.cls) || 'soldier';
    const B = book();
    RC._prevLast = B.last; RC._endOf = r; // (kept for RC.resume: the end taken back)
    const L = B.recent[dk + '|' + cls] || [];
    B.recent[dk + '|' + cls] = [ent].concat(L).slice(0, RC.KEEP);
    if (ent.e === 'c') { const bd = B.best[dk] || (B.best[dk] = {}), o = bd[cls]; if (!o || t < o.t) bd[cls] = { t, at: ent.at }; }
    B.last = { at: ent.at, d: dk, c: cls, e: ent.e, t, log: (r.areaLog || []).slice() };
    if (ent.w) B.last.w = Object.assign({}, r.gateW.by);
    RC.lastEnt = ent;
    if (G.save.write) G.save.write();
    return ent;
  };
  // the run's end taken back - it goes on after all (a shared game's player going on alone once the host is gone): the record its end wrote
  // is taken out again, and the area it ended in, closed by the end, is open again with its time going on, so the run is written down once,
  // at its real end, with that area in one piece
  RC.resume = function (r) {
    r = r || GM().run; if (!RC.on(r) || !r._timeEnd) return;
    const ent = RC.lastEnt;
    if (ent && RC._endOf === r) {
      const B = book();
      for (const k in B.recent) { const L = B.recent[k], i = L.findIndex((q) => q && q.id === ent.id); if (i >= 0) L.splice(i, 1); }
      if (B.last && B.last.at === ent.at) B.last = RC._prevLast || null;
      RC.lastEnt = null; RC._endOf = null; RC._prevLast = null;
      if (G.save.write) G.save.write();
    }
    const L = r.areaLog, c = L && L[L.length - 1];
    if (c && !r.areaCur && c[0] === GM().area) { L.pop(); r.areaCur = [c[0], c[1], r2((r.playT || 0) - c[2])]; }
    delete r._timeEnd;
  };
  function book() {
    const d = G.save.data;
    if (!d.runlog || typeof d.runlog !== 'object') d.runlog = { v: 1, best: {}, recent: {}, last: null };
    const B = d.runlog; B.best = B.best || {}; B.recent = B.recent || {};
    return B;
  }
  // the fastest clear of a difficulty: of a class, or of any class (cls omitted) -> { t, at, c } | null
  RC.best = function (dk, cls) {
    const b = (book().best || {})[dk] || {};
    let o = null;
    for (const c in b) if ((!cls || c === cls) && b[c] && (!o || b[c].t < o.t)) o = Object.assign({ c }, b[c]);
    return o;
  };
  RC.recent = (dk, cls) => (book().recent[dk + '|' + cls] || []).slice();
  // two pages of the game writing the same save (util.js G.save.write): the fastest of each, every run of both (the newest 20), the newer last
  RC.merge = function (a, b) {
    if (!a || typeof a !== 'object') return b;
    if (!b || typeof b !== 'object') return a;
    const o = { v: 1, best: {}, recent: {}, last: null };
    for (const src of [a, b]) {
      for (const dk in src.best || {}) for (const c in src.best[dk] || {}) { const x = src.best[dk][c], bd = o.best[dk] || (o.best[dk] = {}), y = bd[c]; if (x && typeof x.t === 'number' && (!y || x.t < y.t)) bd[c] = x; }
      for (const k in src.recent || {}) { const L = o.recent[k] || (o.recent[k] = []); for (const e of src.recent[k] || []) if (e && !L.some((q) => q.id === e.id)) L.push(e); }
    }
    for (const k in o.recent) o.recent[k] = o.recent[k].sort((x, y) => y.at - x.at).slice(0, RC.KEEP);
    o.last = [a.last, b.last].filter(Boolean).sort((x, y) => y.at - x.at)[0] || null;
    return o;
  };
  G.saveMerge = Object.assign(G.saveMerge || {}, { runlog: RC.merge });
})();
