'use strict';
// Co-op: 二輪兵 (js/bike.js). How the machine stands goes with where one is, in every message (core.js: bk), so that it is right at once for one who
// joins, comes into the area or comes back on line: rp.bike, the same object as a player's own P.bike, carried on between two messages here and drawn
// by js/bikefx.js BF.other. What happens once - a blow, a blast, a wave of fire - is told to every screen from the one that did it (VX.shared), and the
// damage of it goes the way of every blow: by the host's word.
(function () {
  const K = G.Coop, BF = G.BikeFx, U = G.U; if (!K || !BF) return;
  const KS = ['ride', 'mount', 'swing', 'aim', 'charge', 'slide', 'sweep', 'jump', 'drop', 'land', 'wheelie', 'hook', 'rise', 'hover', 'fall', 'off'], r2 = (v) => Math.round((v || 0) * 100) / 100;
  // [what, which one (0..255), t, T, flags: side left 1, full 2, low 4, aim 8, a wider reach 16, speed, steer, lean, pitch, yaw, core, up (0: the floor's), the ground from one's feet]
  K.bikeWord = function () {
    const P = G.player, s = P && P.bike; if (!s || P.dead) return undefined; const k = KS.indexOf(s.k); if (k < 0) return undefined; const up = s.up && s.up[1] < 0.99, at = s.at;
    return [k, (s.n | 0) & 255, r2(s.t), r2(s.T), (s.side < 0 ? 1 : 0) | (s.full ? 2 : 0) | (s.low ? 4 : 0) | (s.aim ? 8 : 0) | (s.wide ? 16 : 0), Math.round(s.spd * 10) / 10, r2(s.steer), r2(s.lean), r2(s.pitch), r2(s.yaw), r2(s.core), up ? s.up.map(r2) : 0, up && at ? [r2(at[0] - P.pos.x), r2(at[1] - P.pos.y), r2(at[2] - P.pos.z)] : 0];
  };
  const num = (v, a) => (Number.isFinite(v) ? U.clamp(+v, -a, a) : 0), v3 = (a, m) => (Array.isArray(a) && a.length === 3 ? a.map((v) => num(v, m)) : null);
  K.bikeOf = function (rp, w) {
    if (!Array.isArray(w) || w.length < 11 || !KS[w[0] | 0]) { rp.bike = null; return; }
    const k = KS[w[0] | 0], n = w[1] & 255, f = w[4] | 0; let s = rp.bike; const was = s && s.k === k && s.n === n; if (!s) s = rp.bike = { vel: [0, 0, 0], at: [0, 0, 0], up: [0, 1, 0], yaw: num(w[9], 50), steer: 0, lean: 0, pitch: 0, spd: num(w[5], 99) };
    const t = num(w[2], 999); if (!was || Math.abs(t - s.t) > 0.15) s.t = t; else s.t += (t - s.t) * 0.3;
    s.k = k; s.n = n; s.T = num(w[3], 999); s.side = f & 1 ? -1 : 1; s.full = !!(f & 2); s.low = !!(f & 4); s.aim = !!(f & 8); s.wide = !!(f & 16); s.core = U.clamp(num(w[10], 1), 0, 1);
    s.to = [num(w[5], 99), num(w[6], 1), num(w[7], 1.5), num(w[8], 1.6), num(w[9], 50)]; const up = v3(w[11], 1); s.up = up || [0, 1, 0]; s.off = (up && v3(w[12], 3)) || [0, 0, 0];
  };
  // between two messages, each frame
  BF.step = function (rp, dt) {
    const s = rp.bike; if (!s) return null; s.t += dt; if (s.to) { const q = Math.min(1, dt * 14), o = s.to; s.spd += (o[0] - s.spd) * q; s.steer += (o[1] - s.steer) * q; s.lean += (o[2] - s.lean) * q; s.pitch += (o[3] - s.pitch) * q; s.yaw += U.wrapAngle(o[4] - s.yaw) * q; }
    s.at[0] = rp.pos.x + s.off[0]; s.at[1] = rp.pos.y + s.off[1]; s.at[2] = rp.pos.z + s.off[2]; s.vel[0] = rp.vel.x; s.vel[1] = rp.vel.y; s.vel[2] = rp.vel.z; return s;
  };
  // (the blasts a bike throws: the picture goes by this word alone; what it calls inside is its own screen's)
  const fx0 = K.installFx;
  K.installFx = function () {
    const r = fx0.apply(this, arguments), VX = G.vfx;
    for (const fn of ['bikeHit', 'bikeWave', 'bikeBoom', 'bikeOn', 'bikeOff']) { const f = VX[fn]; if (f) VX[fn] = function () { K.own = (K.own || 0) + 1; try { return f.apply(VX, arguments); } finally { K.own--; } }; }
    return r;
  };
})();
