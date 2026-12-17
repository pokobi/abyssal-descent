'use strict';
// Co-op, the fights against the clock (js/arena2.js: 防衛 and 狂宴). The host runs them: its word 'sg' (the clock, the kills, the goal,
// each beacon's strength) goes to the guests five times a second while it changes, at least once a second, and at once to one coming in.
// A guest's page shows the fight from it (A2.follow, A2.take): the beacons' fire, their fall, the clock and the count. A guest mending a
// beacon says so ('sgm': which, for how many seconds) and the host mends it there, if that guest stands by it. The foes come away from
// every player (defense) or round any of them (feast), and more of them for more players (K.foeExtra, as an ordinary fight's).
(function () {
  const K = G.Coop;
  function install() {
    const A2 = G.Arena2, GM = G.game;
    if (!A2) return;
    if (K.role === 'host') {
      A2.follow = () => false;
      A2.say = null;
      A2.others = () => { const o = []; if (K.live) for (const rp of K.players.values()) if (rp.id && !rp.dead && rp.to) o.push(rp.to); return o; };
      A2.foeMul = () => (K.live && K.foeExtra ? 1 + Math.max(0, K.foeExtra()) : 1);
      K.handlers.sgm = function (m, from) { const rp = K.players.get(from); if (rp && !rp.dead && rp.to) A2.mend(m.i | 0, +m.s || 0, rp.to, m.a); };
      A2.onEnd = () => { try { const m = K.live && A2.state(); if (m) K.send(m); } catch (e) { console.error(e); } };
      let key = '', t = 0;
      setInterval(() => {
        try {
          if (!K.live || !GM.run || GM.transitioning) return;
          const m = A2.state(); if (!m) return;
          const k = JSON.stringify(m), now = performance.now();
          if (k !== key || now - t > 1000) { key = k; t = now; K.send(m); }
        } catch (e) { console.error(e); }
      }, 200);
      // one coming in (or back) is told at once
      const cu = K.catchUp;
      K.catchUp = function (to) { if (cu) cu.call(K, to); try { const m = A2.state(); if (m) K.send(m, to); } catch (e) { console.error(e); } };
    } else {
      A2.follow = () => !!K.live;
      A2.say = (m) => { if (K.live) K.send(Object.assign({ t: 'sgm' }, m)); };
      A2.others = () => [];
      A2.foeMul = () => 1;
      K.handlers.sg = function (m) { A2.take(m); };
    }
  }
  // (put in with the rest of what the players share, as arrival.js does)
  const is0 = K.installSync;
  K.installSync = function () {
    const r = is0.apply(this, arguments);
    try { install(); } catch (e) { console.error(e); }
    return r;
  };
})();
