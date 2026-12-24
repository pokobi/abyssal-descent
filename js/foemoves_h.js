'use strict';
// The blows of バックルーム's two foes (foemoves.js; what they are and their bodies: fieldfoes_c.js). How a body stands in each is its own
// (model.strike there), told only how far in it is, so that every screen has the same.
(function () {
  const E = G.enemies, MV = G.FoeMoves, H = MV.H, U = G.U, V = U.V, R = U.rand, sin = Math.sin, cos = Math.cos, c01 = MV.c01, BR = G.FieldFoes.BR, WHIP = G.FieldFoes.WHIP;
  if (!BR) return;
  const FX = () => G.fx, WARN = 0xff6040, TAU = Math.PI * 2, PI = Math.PI, UP = V(0, 1, 0), ARC = 0xcfdcf4;
  const lvl = (toT, h) => Math.abs(toT.y) < h, dirTo = (toT) => H.flat(toT.x, toT.z), side = (f) => V(f.z, 0, -f.x);
  const along = (t, p, f) => (t.x - p.x) * f.x + (t.z - p.z) * f.z, off = (t, p, f) => Math.abs((t.x - p.x) * f.z - (t.z - p.z) * f.x);
  // a mark laid at the height of the highest floor under it (no more than a step up: the marks are flat)
  const lane = (A, p, f, L, w, dur) => { let y = p.y; for (let s = 1; s <= L; s += 1) { const h = H.floor(p.x + f.x * s, p.y + 0.5, p.z + f.z * s); if (h != null && h > y) y = Math.min(h, p.y + 0.4); } const a = V(p.x, y, p.z); return H.lane(A, a, a.clone().addScaledVector(f, L), w, dur, WARN); };
  const strike = (id, o) => (e, J, q) => { const f = e.model.strike; if (f) f(id, q, o && o(q)); };

  // ------------------------------------------------ the lost one
  // clutch: both arms go up in jerks, the shoulders cracking, and it steps in and shuts them round you
  const CL = { r: 2.0, half: 0.62, wind: 0.72, step: 0.75 };
  const joint = (k, t, g) => { k.nz({ t, f: [['bandpass', k.vr(1700, 0.2), 5]], g, a: 0.0006, d: 0.016 }); k.nz({ t: t + 0.006, buf: 'brown', f: [['lowpass', 600]], g: g * 1.2, a: 0.001, d: 0.03 }); };
  MV.S.lostArms = (pos) => G.sfx.make(pos, 0.8, 0.75, (k) => { for (const [t, n] of [[0.05, 3], [0.33, 4]]) for (let i = 0; i < n; i++) joint(k, k.t + t + i * k.vr(0.028, 0.3), 0.9 - i * 0.15); k.nz({ t: k.t + 0.02, buf: 'pink', f: [['bandpass', 800, 1.2, 1500, 0.3]], g: 0.3, a: 0.12, d: 0.3 }); });
  MV.S.lostClutch = (pos) => G.sfx.make(pos, 0.6, 0.9, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 520, 1, 1700, 0.1]], g: 0.9, a: 0.03, d: 0.12 }); k.nz({ t: k.t + 0.09, buf: 'brown', f: [['lowpass', 500]], g: 1, a: 0.002, d: 0.09 }); k.nz({ t: k.t + 0.1, buf: 'pink', f: [['bandpass', 1400, 1.4]], g: 0.35, a: 0.004, d: 0.12 }); });
  const clutch = {
    id: 'clutch', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < CL.r - 0.1 && lvl(toT, 1.5) ? CL.wind : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); H.fan(A, A.p, A.yaw, CL.r, CL.half, A.wind, WARN); MV.sound('lostArms', e.centerPos()); G.sfx.monster(e.pos, e.def.sound, e.def.pitch, 0.7); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; MV.sound('lostClutch', e.centerPos()); }
      if (A.s > 0.05 && A.s < 0.2) MV.each(tgt, (t) => { if (H.inFan(t, A.p, A.yaw, CL.r, CL.half, 1.6) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1.0, { src: 'melee', slow: 2.2, shake: 0.35 }); });
      if (A.s > 0.85) MV.end(e);
      // (its step in: not through you)
      if (A.s < 0.12 && Math.hypot(tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z) > e.radius + 0.75) return { x: A.f.x, z: A.f.z, speed: CL.step / 0.12 };
      return MV.STAND;
    },
    pose: strike('clutch'),
  };
  // topple: up on its toes and over backward, and then its whole length thrown at you, brow first; it lies there before it gets up again
  // (len: from its feet to its brow, as it is made; one of a split pair is little more than half that, size)
  const TP = { T: 0.42, len: 1.62, max: 4.3, hw: 0.5, lie: 1.08, wind: 0.75 }, size = (e) => e.model.scale || 1;
  MV.S.lostRear = (pos) => G.sfx.make(pos, 0.9, 0.7, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 700, 2.4, 2000, 0.6]], g: 0.7, a: 0.5, d: 0.2 }); k.tn({ t: k.t + 0.1, type: 'sawtooth', lp: 1000, f0: 96, f1: 205, g: 0.14, a: 0.45, d: 0.15 }); for (let i = 0; i < 5; i++) joint(k, k.t + 0.12 + i * k.vr(0.09, 0.3), 0.45); });
  MV.S.lostFall = (pos, wall) => G.sfx.make(pos, 0.9, 1, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 330]], g: 1, a: 0.002, d: 0.22 }); k.tn({ t: k.t, type: 'sine', f0: 105, f1: 46, g: 0.7, a: 0.002, d: 0.16 }); joint(k, k.t + 0.004, 0.9); k.nz({ t: k.t + 0.03, buf: 'pink', f: [['bandpass', 1000, 1.1]], g: 0.3, a: 0.01, d: 0.18 }); if (wall) { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 420, 2.4]], g: 0.9, a: 0.001, d: 0.14 }); k.tn({ t: k.t, type: 'triangle', f0: 170, f1: 120, g: 0.4, a: 0.001, d: 0.12 }); } });
  MV.V.lostFall = (p, f) => { for (let i = 0; i < 3; i++) FX().dust(V(p.x - f.x * i * 0.55, p.y + 0.05, p.z - f.z * i * 0.55), V(0, 0.35, 0), 0x8a7440, 4); };
  const topple = {
    id: 'topple', k: 'n', lockYaw: true,
    can(e, t, toT, d) { if (d < 2.6 || d > 5.8 || !lvl(toT, 1.1) || (e._topT || 0) > G.game.time) return null; const L = H.run(H.onFloor(e.pos), dirTo(toT), d + 0.5); return L > d - 0.05 && L > TP.len * size(e) + 0.3 ? TP.wind : null; },
    begin(e, A, t, toT, d) {
      e._topT = G.game.time + R(5, 8.5); A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z);
      const n = TP.len * size(e), L = H.run(A.p, A.f, TP.max + n); A.D = U.clamp(d - 0.85, 0.6, Math.max(0.2, Math.min(TP.max, L - n))); A.L = A.D + n; A.wall = L < TP.max + n - 0.4 && L - A.L < 0.5;
      lane(A, A.p, A.f, A.L, TP.hw * 2, A.wind + 0.15); MV.sound('lostRear', e.centerPos());
    },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      // (what it comes to: from its feet to its brow, wherever the two are by now)
      if (A.s < TP.T + 0.06) {
        const z = size(e), s0 = along(e.pos, A.p, A.f), k = Math.pow(c01(A.s / TP.T), 1.5), s1 = Math.min(A.L, s0 + (0.35 + (TP.len - 0.35) * sin(k * PI / 2)) * z);
        MV.each(tgt, (t) => { const u = along(t.pos, A.p, A.f), y = t.pos.y - e.pos.y; if (u > s0 - 0.2 && u < s1 + 0.25 && off(t.pos, A.p, A.f) < TP.hw + 0.25 && y > -1.2 && y < 1.75 * z * cos(k * PI / 2) + 0.35 && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1.15, { src: 'melee', dir: A.f, knock: 5, shake: 0.5 }); });
      }
      if (!A.down && A.s >= TP.T) { A.down = true; const p = H.onFloor(e.pos).addScaledVector(A.f, 1.45 * size(e)); MV.show('lostFall', p, A.f.clone()); MV.sound('lostFall', p, A.wall ? 1 : 0); }
      if (A.s > TP.T + TP.lie) MV.end(e);
      if (A.s < TP.T) { const left = A.D - along(e.pos, A.p, A.f); if (left > 0.02) return { x: A.f.x, z: A.f.z, speed: Math.min(left / Math.max(dt, 1e-3), A.D / TP.T * 1.12) }; }
      return MV.STAND;
    },
    pose: strike('topple', (q) => ({ T: TP.T, l: q.ph && q.k >= TP.T ? q.k - TP.T : -1 })),
  };
  MV.set('ff_lost', [clutch, topple]);
  MV.CLOSE.ff_lost = [(e) => e.radius + 0.85, 99];   // (its reach is long for its fall's sake: it comes in to arm's length all the same)

  // ------------------------------------------------ the flex
  // floorarc: its right foreleg up, the tube burning brighter and brighter; the pins driven into the floor, and the current runs out along it
  const FA = { v: 20, hw: 0.45, L: 14, dx: 0.7, wind: 0.85 };
  MV.S.tubeUp = (pos) => G.sfx.make(pos, 1, 0.8, (k) => { BR.hum(k, k.t, 0.84, 0.9); k.tn({ t: k.t, type: 'sawtooth', lp: 5200, f0: 400, f1: 1150, fd: 0.82, g: 0.07, a: 0.7, d: 0.14 }); k.nz({ t: k.t, f: [['bandpass', 2400, 3, 6800, 0.8]], g: 0.34, a: 0.74, d: 0.1 }); for (let i = 0; i < 9; i++) BR.tick(k, k.t + 0.84 * Math.pow(i / 9, 0.6), 0.3 + 0.04 * i); });
  MV.S.floorArc = (pos) => G.sfx.make(pos, 1, 1, (k) => { k.nz({ t: k.t, f: [['highpass', 1500]], g: 0.9, a: 0.0006, d: 0.03 }); k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 420]], g: 1, a: 0.001, d: 0.1 }); BR.crackle(k, k.t, 0.7, 34, 0.9); k.tn({ t: k.t, type: 'sawtooth', lp: 2400, f0: 100, f1: 100, g: 0.28, a: 0.01, d: 0.6 }); k.nz({ t: k.t, f: [['bandpass', 5200, 1.2, 2600, 0.6]], g: 0.3, a: 0.01, d: 0.55 }); });
  // the line of it: from the pins along the carpet, each stretch alight as the front goes by and once again after it; what it has run over is
  // burnt. The front of it stands up off the floor in hoops as wide as it strikes and as high as what is to be jumped (H.over)
  MV.V.floorArc = (p, f, L) => {
    const r = side(f), pts = [], n = Math.max(1, Math.round(L / FA.dx)), at = (s, j) => { const x = p.x + f.x * s, z = p.z + f.z * s, y = H.floor(x, p.y, z); return V(x, (y == null ? p.y : y) + 0.05, z).addScaledVector(r, j); };
    for (let i = 0; i <= n; i++) pts.push(at(i / n * L, i ? R(-0.16, 0.16) : 0));
    const hoop = (s, w) => { const h = R(0.36, 0.46), l = at(s, -FA.hw * R(0.8, 1)), k = at(s, FA.hw * R(0.8, 1)), t = at(s + R(-0.1, 0.15), R(-0.12, 0.12)); t.y += h; FX().arcBolt(l, t, { col: ARC, w, life: 0.09, rough: 0.2, branches: 0, minSeg: 0.1, k: 1.5, restrike: 0 }); FX().arcBolt(t, k, { col: ARC, w, life: 0.09, rough: 0.2, branches: 0, minSeg: 0.1, k: 1.5, restrike: 0 }); };
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[i + 1], ds = L / n, t = (i + 0.5) * ds / FA.v * 1000;
      G.vfx.after(() => {
        FX().arcBolt(a, b, { col: ARC, w: 0.2, life: 0.17, rough: 0.3, branches: 2, minSeg: 0.1, k: 1.5 });
        hoop((i + 1) * ds, 0.12);
        FX().sparks(b, UP, 5, 0xe4eeff, 3.4); if (i % 3 === 1) FX().flash(V(b.x, b.y + 0.7, b.z), 0xcfe0ff, 1.5, 0.1, 4);
        const c = at((i + 1) * ds + R(-0.25, 0.25), R(-0.14, 0.14)); FX().decal(V(c.x, c.y - 0.035, c.z), UP, 'scorch', R(0.25, 0.7), true); if (i % 2) FX().smoke(b, 1, 0.16, 0x6a6048, 0.6, 1.1);
      }, t, true);
      G.vfx.after(() => hoop((i + 0.5) * ds, 0.08), t - 0.25 * ds / FA.v * 1000, true);
      if (i % 2 === 0) G.vfx.after(() => FX().arcBolt(b, a, { col: ARC, w: 0.09, life: 0.09, rough: 0.4, branches: 1, minSeg: 0.1, k: 0.9, restrike: 0 }), t + 130, true);
    }
  };
  const floorarc = {
    id: 'floorarc', k: 'n', lockYaw: true, away: (A) => !!A.gone,
    can(e, t, toT, d) { if (d < 2.2 || d > FA.L - 0.5 || !lvl(toT, 1.3)) return null; return H.run(H.onFloor(e.pos), dirTo(toT), d) > d - 0.8 ? FA.wind : null; },
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); A.L = H.run(A.p, A.f, FA.L); lane(A, A.p, A.f, A.L, FA.hw * 2, A.wind); MV.sound('tubeUp', e.pos); },
    update(e, A, dt, tgt) {
      if (!A.gone || e.attackState === A) e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone && A.s > 0.05) { A.gone = true; A.t1 = A.s; const p = A.p.clone().addScaledVector(A.f, 0.85); MV.show('floorArc', p, A.f.clone(), Math.max(0.7, A.L - 0.85)); MV.sound('floorArc', A.p.clone().addScaledVector(A.f, Math.min(4, A.L / 2))); }
      if (A.gone && !A.over) {
        // (whoever the front has come to since a frame ago; a little of it stays lit behind the front)
        const s1 = Math.min(A.L + 0.2, 0.85 + FA.v * (A.s - A.t1)), s0 = Math.max(0.2, (A.s1 || 0.4) - 1.2); A.s1 = s1;
        MV.each(tgt, (t) => { const u = along(t.pos, A.p, A.f), y = H.floor(t.pos.x, t.pos.y, t.pos.z), dy = t.pos.y - A.p.y; if (u > s0 && u <= s1 && off(t.pos, A.p, A.f) < FA.hw + 0.25 && dy < 1.3 && dy > -1.5 && !H.over(t, y == null ? A.p.y : y) && E.openAt(A.p, t) && MV.once(A, t)) H.hit(e, t, 1.0, { src: 'aoe', dir: A.f, knock: 1.5, shake: 0.4 }); });
        if (0.85 + FA.v * (A.s - A.t1) > A.L + 1.4) A.over = true;
      }
      if (A.s > 0.95) MV.end(e);
      return MV.STAND;
    },
    pose: strike('floorarc'),
    // little arcs climb the lifted tube as it burns up; its light on the floor where it will come down
    fx(e, q) {
      const w = e.model.wire; if (!w || (q.ph && q.k > 0.3)) return; const l = w.legs[0].low;
      if (Math.random() < q.dt * (q.ph ? 40 : 4 + 26 * q.w)) { const a = H.at(l, R(-0.02, 0.02), -R(0.05, 0.3), 0), b = H.at(l, R(-0.07, 0.07), -R(0.35, 0.68), R(-0.07, 0.07)); FX().arcBolt(a, b, { col: ARC, w: 0.035, life: 0.06, rough: 0.35, branches: 0, minSeg: 0.05, restrike: 0 }); if (Math.random() < 0.3) FX().sparks(b, null, 2, 0xe4eeff, 2.2); }
    },
  };
  // lash: its loose ends gathered up over it, and let go: once round, low along the floor
  const LA = { wind: 0.7, d: 2.7 };
  MV.S.lashUp = (pos) => G.sfx.make(pos, 0.8, 0.7, (k) => { for (let i = 0; i < 7; i++) k.nz({ t: k.t + 0.6 * i / 7, buf: 'pink', f: [['bandpass', k.vr(900 + 130 * i, 0.15), 2.2]], g: 0.4, a: 0.02, d: 0.07 }); BR.hum(k, k.t, 0.66, 0.5); });
  MV.S.lash = (pos) => G.sfx.make(pos, 0.8, 1, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 420, 1.1, 1900, 0.2]], g: 1, a: 0.1, d: 0.34 }); k.nz({ t: k.t, f: [['bandpass', 1500, 2, 3600, 0.25]], g: 0.4, a: 0.14, d: 0.26 }); k.nz({ t: k.t + 0.36, f: [['highpass', 1800]], g: 0.8, a: 0.0006, d: 0.03 }); BR.crackle(k, k.t + 0.05, 0.4, 14, 0.7); });
  const lash = {
    id: 'lash', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < LA.d && lvl(toT, 1.3) ? LA.wind : null),
    begin(e, A) { A.p = H.onFloor(e.pos); A.yaw = e.yaw; H.ring(A, A.p, WHIP.R, A.wind, WARN); MV.sound('lashUp', e.pos); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; MV.sound('lash', e.centerPos()); }
      if (!A.over) {
        // (the ends as they are seen: fieldfoes_c.js lays them by the same WHIP. a0..a1: what they have gone over since a frame ago, where you stand)
        const s1 = Math.min(A.s, WHIP.T), s0 = A.s0 === undefined ? 0 : A.s0; A.s0 = s1;
        MV.each(tgt, (t) => {
          const x = t.pos.x - A.p.x, z = t.pos.z - A.p.z, d = Math.hypot(x, z), y = H.floor(t.pos.x, t.pos.y, t.pos.z), dy = t.pos.y - A.p.y; if (d > WHIP.R + 0.25 || dy > 1.2 || dy < -1.2 || H.over(t, y == null ? A.p.y : y)) return;
          const u = c01(d / WHIP.R), at = (s) => WHIP.at(s) + 1.15 * u * (1 - 0.55 * c01(s / WHIP.T)), pad = Math.asin(Math.min(1, 0.35 / Math.max(0.36, d))), hi = at(s0) + pad, lo = at(s1) - pad; let a = Math.atan2(x, z) - A.yaw; while (a > hi) a -= TAU; while (a + TAU <= hi) a += TAU;
          if (a >= lo && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 0.9, { src: 'melee', from: A.p, knock: 5, shake: 0.35 });
        });
        if (A.s >= WHIP.T) A.over = true;
      }
      if (A.s > 0.95) MV.end(e);
      return MV.STAND;
    },
    pose: strike('lash'),
    fx(e, q) {
      const w = e.model.wire; if (!w || !q.ph || q.k > WHIP.T) return; const J = e.model.J.root;
      for (const T of w.tails) if (Math.random() < q.dt * 34) { const p = J.localToWorld(T.l[T.l.length - 1].clone()); FX().sparks(p, null, 2, 0xe4eeff, 2.6); }
    },
  };
  MV.set('ff_wiring', [floorarc, lash]);
})();
