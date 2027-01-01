'use strict';
// Co-op: 空挺兵 (js/para.js). What its pack does goes with where one is (core.js: jt); here the mates' packs are given to the drawing (js/parafx.js),
// and what a pack throws off - a tube let go, a 急加速, the great bomb - is told to every screen from the one that did it. Its missiles and rockets go
// the way of every shot (fxsync.js), and the damage of all of them that of every blow: by the host's word.
(function () {
  const K = G.Coop, FX = G.ParaFx;
  if (!K || !FX) return;
  const fx0 = K.installFx;
  K.installFx = function () {
    const r = fx0.apply(this, arguments);
    FX.mates = () => (K.live || K.hall ? [...K.players.values()].filter((w) => w.id !== K.id && w.pos && (!K.samePlace || K.samePlace(w))).map((w) => [w, w.body && w.body.J]) : []);
    const VX = G.vfx;
    for (const fn of ['paraShot', 'paraHit', 'paraLift', 'paraNuke', 'paraBurst']) { const f = VX[fn]; VX[fn] = function () { K.own = (K.own || 0) + 1; try { return f.apply(VX, arguments); } finally { K.own--; } }; }
    return r;
  };
})();
