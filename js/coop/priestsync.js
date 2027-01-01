'use strict';
// Co-op: the priest's rites (js/priest.js). What one does to a player is worked out on that player's own page, and a foe under アーマーブレイク is marked
// on every page alike (by its number), so that everyone's blows on it count: one message a rite. 奇跡 gets those down near it up as well
// (the word a revive is told by, with its own share of health: team.js). In a bout nobody is helped: only サンバースト and
// ホーリークロス are told, for the other to see them come (and to strike weaker in the light of the cross).
(function () {
  const K = G.Coop, PR = G.Priest, V = G.U.V;
  if (!K || !PR) return;
  const NEAR = 60; // (m: a rite further off than this is not one of this field's)
  const fx0 = K.installFx;
  K.installFx = function () {
    const r = fx0.apply(this, arguments);
    if (G.PriestFx) {
      G.PriestFx.quiet = (fn) => { K._vxDepth = (K._vxDepth || 0) + 1; try { return fn(); } finally { K._vxDepth--; } };
      G.PriestFx.mates = () => (K.live ? [...K.players.values()].filter((w) => w.id !== K.id && (!K.samePlace || K.samePlace(w))) : []);
    }
    // (told by the message below, not mirrored effect by effect)
    const show0 = PR.show;
    PR.show = function () { const q = K._noMirror; K._noMirror = true; try { return show0.apply(PR, arguments); } finally { K._noMirror = q; } };
    // (a team-mate at prayer: the light at their feet)
    const tick0 = PR.tick;
    PR.tick = function () {
      const r1 = tick0.apply(PR, arguments), f = G.PriestFx;
      if (f && K.live) for (const rp of K.players.values()) if (rp.id !== K.id && rp.praying && !rp.dead && (!K.samePlace || K.samePlace(rp))) f.pray(rp.pos, 0.5, true, rp);
      return r1;
    };
    PR.tell = function (d) {
      if (!(K.live || K.hall) || (K.boutOn && K.boutOn() && d.k !== 'sun' && d.k !== 'cross')) return;
      const m = { t: 'prr', i: K.id, a: G.game.area, d };
      if (d.k === 'ban') m.n = PR.struck.filter((e) => e.alive && e._nid !== undefined).map((e) => e._nid);
      K.send(m);
      if (d.k === 'miracle' && K.live && K.raise) for (const rp of K.players.values()) if (rp.id !== K.id && rp.dead && (!K.samePlace || K.samePlace(rp)) && rp.pos.distanceTo(G.player.pos) <= d.r + 0.6) K.raise(rp, 0.5);
    };
    K.handlers.prr = function (m, from) {
      const d = m.d, by = K.role === 'host' ? from : m.i;
      if (K.role === 'host') { m.i = from; K.relay(m, from); }
      if (by === K.id || !Array.isArray(d.p) || !d.p.every(Number.isFinite) || !(d.r > 0 && d.r < NEAR) || !(d.v >= 0 && d.v < 10)) return;
      if (d.k === 'sun' && !(Array.isArray(d.q) && d.q.length === 3 && d.q.every(Number.isFinite))) return;
      if (d.k === 'cross' && !(d.r <= 12 && d.t > 0 && d.t <= 12 && !(d.w > 0.5) && !(d.h > 0.2))) return;
      if (!K.hall && m.a !== G.game.area) return;
      const rp = K.players.get(by), at = V(d.p[0], d.p[1], d.p[2]); if (!rp || (K.samePlace && !K.samePlace(rp))) return;
      PR.show(d, rp);
      if (!K.live || (K.boutOn && K.boutOn())) return;
      if (d.k === 'ban' && Array.isArray(m.n)) { const L = new Set(m.n); for (const e of G.enemies.list) if (e.alive && L.has(e._nid) && e.pos.distanceTo(at) < d.r + 8) PR.mark(e, d); } else PR.land(d);
    };
    return r;
  };
})();
