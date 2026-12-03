'use strict';
// Co-op, the lift chamber of the first area (js/arrival.js). The host holds who has stepped out and whether the grate is down, and tells the
// guests ('ar': o the ids out, s the grate down, g the area's clock started). A guest stepping out says so at once ('ao': it can only give its
// own shelter up). Nothing a guest says can make it sheltered on the host: there a guest is out of the foes' reach only while the host has
// itself seen it inside the room (its reported position) and it has never been seen, or said it was, out of it.
(function () {
  const K = G.Coop;
  const keyOf = (rp) => (rp.pid ? 'p:' + rp.pid : 'n:' + rp.name); // (as host.js keeps a player's things: one back after a lost line is the same one)
  function install() {
    const GM = G.game, P = G.player, A = G.Arrival;
    if (!A) return;
    if (K.role === 'host') {
      // who has stepped out: kept with the host's run (its checkpoint and its mid-area save carry it)
      const outs = () => { const r = GM.run; return r ? r.arrOutK || (r.arrOutK = []) : null; };
      const isOut = (rp) => { const o = outs(); return !!o && o.includes(keyOf(rp)); };
      const markOut = (rp) => { const o = outs(); if (!o) return; const k = keyOf(rp); if (!o.includes(k)) { o.push(k); A.go(); } };
      K.arrSafe = function (rp) {
        if (!K.live || !rp || !rp.id || rp.dead || !A.room() || GM.areaCleared || isOut(rp)) return false;
        return rp._arIn === G.world && A.inside(rp.to);
      };
      A.hooks.who = () => (K.live && K.swap ? K.arrSafe(K.swap) : undefined);
      // the grate drops once everyone is out and nobody stands inside. One not yet seen in the room (still loading the area) is waited for
      // a while; one never seen at all after that is not waited for (it comes in at the doorway, outside: arrival.js)
      A.hooks.allOut = function () {
        if (!K.live) return undefined;
        const R = A.room(); if (!R) return false;
        if (!P.dead && (!GM.run.arrOut || A.inside(P.pos))) return false;
        const grace = performance.now() - R.t0 < 30000;
        for (const rp of K.players.values()) {
          if (!rp.id) continue;
          if (isOut(rp)) { if (!rp.dead && A.inside(rp.to)) return false; continue; }
          if (rp._arIn === G.world) return false;
          if (grace) return false;
        }
        return true;
      };
      K.handlers.ao = function (m, from) { const rp = K.players.get(from); if (rp && A.room()) markOut(rp); };
      let key = '', t = 0;
      const state = () => { const o = []; for (const rp of K.players.values()) if (rp.id && isOut(rp)) o.push(rp.id); return { t: 'ar', o, s: GM.run && GM.run.arrShut ? 1 : 0, g: GM.run && GM.run.arrGo ? 1 : 0 }; };
      setInterval(() => {
        try {
          if (!K.live || !GM.run || !A.room() || GM.transitioning) return;
          // where each guest is, as it says: seen in the room, then seen out of it
          for (const rp of K.players.values()) {
            if (!rp.id || rp.dead) continue;
            if (A.inside(rp.to)) rp._arIn = G.world;
            else if (rp._arIn === G.world && !isOut(rp)) markOut(rp);
          }
          const m = state(), k = JSON.stringify(m), now = performance.now();
          if (k !== key || now - t > 3000) { key = k; t = now; K.send(m); }
        } catch (e) { console.error(e); }
      }, 150);
      // one coming in (or back) is told at once
      const cu = K.catchUp;
      K.catchUp = function (to) { if (cu) cu.call(K, to); try { if (GM.run && A.room()) K.send(state(), to); } catch (e) { console.error(e); } };
    } else {
      A.hooks.allOut = () => (K.live ? false : undefined); // (the host's word drops the grate on a guest's page)
      A.hooks.onOut = () => { if (K.live) K.send({ t: 'ao' }); };
      K.handlers.ar = function (m) {
        if (!GM.run || !A.room()) return;
        if (m.g) A.go();
        if (m.o.includes(K.id) && !GM.run.arrOut) A.stepOut(true);
        if (m.s) A.shut();
      };
    }
  }
  // (put in with the rest of what the players share, as shop.js does)
  const is0 = K.installSync;
  K.installSync = function () {
    const r = is0.apply(this, arguments);
    try { install(); } catch (e) { console.error(e); }
    return r;
  };
})();
