'use strict';
// Moves of the common foes of the third rank (foemoves.js): the golem, the ogre, the mantis, the chest that bites, the worm.
(function () {
  const E = G.enemies, MV = G.FoeMoves, O = MV.OLD, H = MV.H, U = G.U, V = U.V, R = U.rand, sin = Math.sin, bump = MV.bump, ease = MV.ease;
  const FX = () => G.fx, rock = () => G.world.mats.rock;

  // ------------------------------------------------ the golem: its boulder, its fists, and an armour of stones drawn up out of the floor
  const chip = (e, k, sz) => {
    // (one stone off the floor round it, up and in to its chest: thicker and faster as it goes on)
    const a = R(0, 6.283), r = R(1.6, 2.9), h = R(0.5, 1), x = e.pos.x + Math.cos(a) * r, z = e.pos.z + Math.sin(a) * r, T = 0.75 - 0.3 * k, up = e.height * (0.35 + 0.4 * h);
    FX().norm.spawn(x, e.pos.y + 0.08, z, -Math.cos(a) * (r - 0.55) / T, up / T, -Math.sin(a) * (r - 0.55) / T, T, sz * R(0.7, 1.5), sz, 0.5, 0.45, 0.38, 1, 0, 0);
  };
  // the stones it wears: [the joint, where on it, how big, turned how], in the order they come
  const WEAR = [['torso', 0.05, 0.62, 0.42, 0.3, 0.3], ['L', 0, 0.2, 0.02, 0.36, 1.1], ['R', 0, 0.2, 0.02, 0.36, 2.2], ['torso', -0.38, 0.28, 0.4, 0.26, 1.7], ['torso', 0.4, 0.22, 0.38, 0.27, 0.6], ['l', 0, -0.35, 0.2, 0.25, 0.9], ['r', 0, -0.35, 0.2, 0.25, 2.6], ['torso', 0, 0.75, -0.52, 0.42, 0.2], ['torso', 0.02, 1.34, -0.18, 0.24, 1.3]];
  const at = (J, n) => (n === 'torso' ? J.torso : n === 'L' ? J.arms[0].sh : n === 'R' ? J.arms[1].sh : n === 'l' ? J.arms[0].el : J.arms[1].el);
  // k: how far they have come (0..1), one after another
  const wear = (e, k) => WEAR.forEach(([n, x, y, z, sz, r], i) => {
    const u = ease(U.clamp(k * (WEAR.length + 2) - i, 0, 2) / 2); if (u <= 0) return;
    const g = MV.on(e, 'stone' + i, at(e.model.J, n), (o) => { E._.mesh(o, G.Props.PG.dode, e.model.M.sec, sz, sz * 0.72, sz * 0.62, 0, 0, 0, r, r * 1.7, r * 0.6); E._.mesh(o, G.Props.PG.dode, e.model.M.sec, sz * 0.45, sz * 0.4, sz * 0.4, sz * 0.6, sz * 0.3, 0.02, r * 2, r, 0); });
    g.position.set(x * (1 + (1 - u) * 2.2), y - (1 - u) * 2.1, z * (1 + (1 - u) * 1.6)); g.scale.setScalar(0.35 + 0.65 * u); g.rotation.set((1 - u) * 5, (1 - u) * 4, 0);
  });
  MV.S.stoneSkin = (pos, on) => G.sfx.make(pos, 1.4, on ? 0.9 : 0.55, (k) => {
    for (let i = 0; i < (on ? 9 : 5); i++) { const t = k.t + i * 0.045 * (on ? 1 : 1.8); k.nz({ t, f: [['bandpass', k.vr(on ? 620 : 900, 0.4), 2]], g: 0.35, d: 0.07 }); k.tn({ t, f0: k.vr(150, 0.3), f1: 70, g: 0.25, d: 0.09 }); }
    if (on) { k.nz({ t: k.t + 0.3, buf: 'brown', f: [['lowpass', 260]], g: 0.9, a: 0.01, d: 0.6 }); k.tn({ t: k.t + 0.3, f0: 74, f1: 38, g: 0.6, d: 0.5 }); }
  });
  MV.B.stoneSkin = {
    on(e, real, b) { if (real) { MV.shield(e, e.maxHp * 0.3, b); MV.sound('stoneSkin', e.pos, 1); FX().dust(e.pos.clone().setY(e.pos.y + 0.3), V(0, 1, 0), 0x8a7f70, 12); FX().ring(e.pos.clone().setY(e.pos.y + 0.1), 2.4, 0x8a7f70, 0.45); } },
    off(e, real, b) { if (real) { const had = MV.unshield(e, b); if (had && e.alive) { MV.sound('stoneSkin', e.pos, 0); FX().dust(e.pos.clone().setY(e.pos.y + e.height * 0.4), V(0, 0, 0), 0x8a7f70, 8); } } if (e.alive) FX().debris(e.centerPos(), rock(), 8, 0.16, 3); },
    // (grit running down off it while it wears them)
    fx(e, dt, left, b) {
      const k = e.shield / (e.maxHp * 0.3), n = Math.ceil(U.clamp(k, 0, 1) * WEAR.length);
      if (n > 0) wear(e, n / WEAR.length >= 1 ? 2 : (n + 1) / (WEAR.length + 2));
      if (b.n > n) for (let i = n; i < b.n && i < WEAR.length; i++) FX().debris(H.at(at(e.model.J, WEAR[i][0]), WEAR[i][1], WEAR[i][2], WEAR[i][3]), rock(), 2, 0.2, 2.5);
      b.n = n;
      if (e.shield > 0 && Math.random() < dt * 7) { const c = e.centerPos(), a = R(0, 6.283), r = e.radius * 0.75; FX().norm.spawn(c.x + Math.cos(a) * r, c.y + R(-0.3, 0.45) * e.height * 0.6, c.z + Math.sin(a) * r, 0, 0, 0, 0.8, 0.045, 0.03, 0.34, 0.3, 0.26, 1, 6, 0.2); }
    },
  };
  const stoneSkin = {
    id: 'stoneSkin', k: 'u', charge: 3.5, buff: 'stoneSkin', col: 0x8a7f70, blind: true,
    can: (e, t, toT, d) => (d < 30 && e.shield < e.maxHp * 0.3 ? 1 : null),
    update(e, A) { if (A.on && A.s > 0.65) MV.end(e, 0.4); return MV.STAND; },
    // it sinks onto its haunches, brings its fists together before its chest and strains; let go, it throws them wide
    pose(e, J, q) {
      const o = q.ph ? bump(q.k, 0, 0.14, 0.34, 0.64) : 0, k = q.ph ? 1 - ease(q.k / 0.2) : ease(q.w * 3.2), A = J.arms, t = q.gt, sh = 0.02 * q.w * sin(t * 34);
      q.add(J.torso.rotation, 'x', 0.42 * k + sh - 0.3 * o); q.add(J.head.rotation, 'x', 0.3 * k - 0.35 * o);
      A.forEach((a, i) => { const s = i ? 1 : -1; q.to(a.sh.rotation, 'x', -0.95, k); q.add(a.sh.rotation, 'z', -s * 0.5 * k + sh + s * 0.95 * o); q.add(a.sh.rotation, 'x', -0.25 * o); q.add(a.sh.rotation, 'y', -s * 0.3 * k); q.add(a.el.rotation, 'x', -1.0 * k); });
      for (const l of J.L) { q.add(l.hip.rotation, 'x', -0.5 * k); q.add(l.kn.rotation, 'x', 0.8 * k); }
      q.add(e.model.inner.position, 'y', -0.22 * k * (e.model.r || 1)); q.add(J.glow.scale, 'x', 0.03 * q.w * k); q.add(J.glow.scale, 'y', 0.03 * q.w * k); q.add(J.glow.scale, 'z', 0.03 * q.w * k);
    },
    // (broken off: they come away again)
    broke(e, m) { WEAR.forEach(([n, x, y, z], i) => { if (i % 2 === 0) FX().debris(H.at(at(e.model.J, n), x, y, z), rock(), 3, 0.24, 4); }); MV.scatter(e, m); G.sfx.breakObj(e.centerPos(), 'stone'); },
    fx(e, q) {
      if (q.ph) return;
      wear(e, q.w);
      let n = q.dt * (9 + 34 * q.w * q.w); while (n > 0) { if (Math.random() < n) chip(e, q.w, 0.085 + 0.05 * q.w); n -= 1; }
      if (Math.random() < q.dt * 3 * q.w) FX().dust(V(e.pos.x + R(-1.4, 1.4), e.pos.y + 0.05, e.pos.z + R(-1.4, 1.4)), V(0, 1, 0), 0x8a7f70, 1);
      const s = e._mv; if (!(s.sndT > q.gt)) { s.sndT = q.gt + 1.05; G.sfx.stoneGrind(e.pos, 1.0); }
    },
  };
  MV.set('golem', [O.boulder, O.stomp, stoneSkin]);

  // ------------------------------------------------ the ogre: its club brought down, an arm swept round at the height of a head, and its rage
  // (R: how far out its hand goes round, for a body of size 1)
  const SW = { R: 2.05, half: 1.05, T: 0.55, hit: 0.13 }, swR = (e) => SW.R * e.model.scale;
  MV.S.ogreSweep = (pos) => G.sfx.make(pos, 0.8, 0.9, (k) => { k.nz({ buf: 'brown', f: [['bandpass', 240, 0.9, 520, 0.22]], g: 1, a: 0.08, d: 0.3 }); k.nz({ t: k.t + 0.04, f: [['bandpass', 900, 1.2, 380, 0.25]], g: 0.35, a: 0.05, d: 0.22 }); k.tn({ f0: 95, f1: 52, g: 0.4, a: 0.05, d: 0.3 }); });
  const sweep = {
    id: 'sweep', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < swR(e) + 0.15 && Math.abs(toT.y) < 1.8 ? 0.8 : null),
    begin(e, A, t, toT) { A.yaw = Math.atan2(toT.x, toT.z); A.p = H.onFloor(e.pos); H.fan(A, A.p, A.yaw, swR(e) + 0.2, SW.half, 0.8, 0xff6040); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 0.9, 0.9); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw;
      if (!A.gone && A.t > A.wind - 0.06) { A.gone = true; MV.sound('ogreSweep', e.centerPos()); }
      if (A.on && !A.hit && A.s > SW.hit) {
        A.hit = true; const f = H.ahead(e);
        G.vfx.slash(V(e.pos.x, e.pos.y + 1.45, e.pos.z), f, swR(e) + 0.1, 2.1, 0xb0a490, { r0: swR(e) - 0.75, tail: 0.8 });
        MV.each(tgt, (t) => { if (H.inFan(t, e.pos, A.yaw, swR(e), SW.half) && !H.under(t) && t.pos.y - e.pos.y < 1.5 && E.reaches(e, t)) H.hit(e, t, 0.9, { knock: 7, up: 2, shake: 0.4 }); });
      }
      if (A.on && A.s > SW.T) MV.end(e);
      return MV.STAND;
    },
    // the empty arm carried far round behind it, the body wound up over the hip; then all of it comes round together, level, and past
    pose(e, J, q) {
      const w = q.ph ? 1 : ease(q.w * 1.25), k = q.ph ? ease(q.k / 0.2) : 0, back = q.ph ? 1 - ease((q.k - 0.3) / 0.25) : 1, T = J.torso, a = J.arms[0], b = J.arms[1];
      q.add(T.rotation, 'y', (-0.95 * w + 1.95 * k) * back); q.add(T.rotation, 'x', (0.12 * w + 0.16 * k) * back); q.add(J.head.rotation, 'y', (0.75 * w - 1.35 * k) * back); q.add(J.hips.rotation, 'y', (-0.2 * w + 0.4 * k) * back);
      q.to(a.sh.rotation, 'x', -1.35, w * back); q.to(a.sh.rotation, 'z', -0.9 + 0.5 * k, w * back); q.add(a.sh.rotation, 'y', (-0.5 * w + 0.9 * k) * back); q.to(a.el.rotation, 'x', -0.5 * (1 - k) - 0.1, w * back);
      q.to(b.sh.rotation, 'x', 0.35, w * back); q.to(b.sh.rotation, 'z', 0.55, w * back);
      J.L.forEach((l, i) => { q.add(l.hip.rotation, 'x', (i ? -0.4 : 0.25) * w * back); q.add(l.kn.rotation, 'x', 0.4 * w * back); }); q.add(J.hips.position, 'y', -0.1 * w * back);
    },
  };
  MV.S.rage = (pos, k0) => G.sfx.make(pos, 1.5, 0.85, (k) => { k.nz({ buf: 'brown', f: [['bandpass', 170, 1.4, 90, 1.1]], g: 1, a: 0.1, d: 1.1 }); for (let i = 0; i < 9; i++) k.nz({ t: k.t + 0.08 + i * 0.1, f: [['bandpass', k.vr(420, 0.2), 3]], g: 0.4, a: 0.02, d: 0.09 }); k.tn({ type: 'sawtooth', lp: 380, f0: 78, f1: 48, g: 0.5, a: 0.08, d: 1.1 }); });
  // steam off its shoulders and back. k: how thick
  const steam = (e, dt, k, col) => { let n = dt * 26 * k; while (n > 0) { if (Math.random() < n) { const s = Math.random() < 0.5 ? -1 : 1, p = H.at(e.model.J.torso, s * R(0.1, 0.6), R(0.55, 0.95), R(-0.35, 0.1)); FX().norm.spawn(p.x, p.y, p.z, R(-0.15, 0.15), R(0.8, 1.5), R(-0.15, 0.15), R(0.6, 1.0), 0.14, R(0.45, 0.75), 0.62, 0.5, 0.46, 0.1 + 0.16 * k, -0.4, 1.2); } n -= 1; } };
  MV.B.rage = { speed: 1.25, cd: 0.7, on(e, real) { if (real) { MV.sound('rage', e.pos); FX().ring(e.pos.clone().setY(e.pos.y + 0.1), 3, 0xb06040, 0.4); } }, fx(e, dt) { steam(e, dt, 0.45); } };
  const rage = {
    id: 'rage', k: 'u', charge: 3, buff: 'rage', blind: true, col: 0xb8a098,
    can: (e, t, toT, d) => (d < 26 && !MV.has(e, 'rage') ? 1 : null),
    update(e, A) { if (A.on && A.s > 0.6) MV.end(e, 0.3); return MV.STAND; },
    // bent over its club, the shoulders heaving harder and harder; let go, it flings its arms open and roars at the roof
    pose(e, J, q) {
      const o = q.ph ? bump(q.k, 0, 0.12, 0.3, 0.55) : 0, k = q.ph ? 0 : ease(q.w * 4), h = sin(q.gt * (5 + 7 * q.w)) * (0.05 + 0.09 * q.w) * k, T = J.torso;
      q.add(T.rotation, 'x', 0.5 * k + h * 0.5 - 0.45 * o); q.add(T.position, 'y', h * 0.35); q.add(J.head.rotation, 'x', 0.35 * k - h - 0.6 * o); q.add(T.scale, 'x', h * 0.35 + 0.05 * o); q.add(T.scale, 'z', h * 0.35);
      J.arms.forEach((a, i) => { const s = i ? 1 : -1; q.to(a.sh.rotation, 'x', -0.35, k); q.add(a.sh.rotation, 'z', s * (0.3 * k + h * 1.1 + 1.1 * o)); q.add(a.sh.position, 'y', h * 0.8); q.add(a.el.rotation, 'x', -0.7 * k - 0.4 * o); });
      for (const l of J.L) { q.add(l.hip.rotation, 'x', -0.3 * k); q.add(l.kn.rotation, 'x', 0.5 * k); } q.add(J.hips.position, 'y', -0.1 * k);
    },
    fx(e, q) { if (q.ph) return; steam(e, q.dt, 0.15 + q.w); const s = e._mv; if (!(s.sndT > q.gt)) { s.sndT = q.gt + 0.95 - 0.35 * q.w; G.sfx.monster(e.pos, e.def.sound, e.def.pitch * (0.75 + 0.2 * q.w), 0.35 + 0.35 * q.w); } },
  };
  MV.CLOSE.brute = [(e) => swR(e) - 0.15, 1e9];   // (its fists' blow shakes the floor as far as ever; the arm swept round has to reach)
  MV.set('brute', [O.slam, sweep, rage]);

  // ------------------------------------------------ the mantis: its rush, a blade of air sent along the floor (jump it), its blades whetted for three rushes in a row
  const CR = { hw: 1.2, v: 19, L: 19, o: 0.9 };
  // how far down the lane from a the one is whom what runs along it has come to since a frame ago (-1: it has not)
  const passed = (t, a, d, s0, s1, hw) => {
    const x = t.pos.x - a.x, z = t.pos.z - a.z, u = x * d.x + z * d.z;
    if (u < s0 - 0.4 || u > s1 + 0.15 || Math.abs(x * d.z - z * d.x) > hw + 0.3) return -1;
    return Math.max(0, u);
  };
  MV.S.crescent = (pos) => G.sfx.make(pos, 0.9, 0.95, (k) => { k.nz({ f: [['bandpass', 1500, 1.6, 420, 0.3]], g: 0.8, a: 0.01, d: 0.32 }); k.nz({ t: k.t + 0.03, f: [['bandpass', 5200, 5, 3000, 0.25]], g: 0.3, a: 0.004, d: 0.24 }); k.nz({ t: k.t + 0.08, buf: 'brown', f: [['bandpass', 260, 0.8, 120, 0.6]], g: 0.7, a: 0.05, d: 0.6 }); });
  MV.V.crescent = (a, dir, len, broke) => {
    G.vfx.skySlash(a, dir, len, CR.v, 0x8f8a76, broke, 0);
    const s = V(dir.z, 0, -dir.x); for (let i = -2; i <= 2; i++) FX().dust(a.clone().addScaledVector(s, i * 0.45).setY(a.y - 0.2), dir.clone().multiplyScalar(0.8).setY(0.35), 0x8a7f6c, 2);
  };
  const crescent = {
    id: 'crescent', k: 'n', lockYaw: true, away: (A) => !!A.t0,
    can(e, t, toT, d) { if (d < 8 || d > 18 || Math.abs(toT.y) > 1.5) return null; return H.run(H.onFloor(e.pos), H.flat(toT.x, toT.z), d) > d - 1.2 ? 0.7 : null; },
    begin(e, A, t, toT, d) {
      e.setCloak(false); A.d = H.flat(toT.x, toT.z); A.yaw = Math.atan2(toT.x, toT.z); A.p = H.onFloor(e.pos); A.L = H.run(A.p, A.d, CR.L);
      H.lane(A, A.p.clone().addScaledVector(A.d, 0.7), A.p.clone().addScaledVector(A.d, A.L), CR.hw * 2, 0.76 + (d - CR.o) / CR.v, 0xe07838); G.sfx.monster(e.pos, 'hiss', e.def.pitch * 1.15, 0.8);
    },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw;
      if (A.on && A.s > 0.06 && !A.t0) { A.t0 = A.s; A.u = CR.o; MV.show('crescent', A.p.clone().addScaledVector(A.d, CR.o).setY(A.p.y + 0.3), A.d, A.L - CR.o, A.L < CR.L - 0.1 ? 1 : 0); MV.sound('crescent', e.centerPos()); }
      if (A.t0 && A.u < A.L) {
        const s0 = A.u, s1 = (A.u = Math.min(A.L, CR.o + (A.s - A.t0) * CR.v)), { p, d } = A;
        MV.each(tgt, (t) => {
          const u = passed(t, p, d, s0, s1, CR.hw); if (u < 0) return;
          const f = H.floor(p.x + d.x * u, p.y, p.z + d.z * u), y = f == null ? p.y : f; if (H.over(t, y) || t.pos.y < y - 1.2 || !E.openAt(p, t) || !MV.once(A, t)) return;
          H.hit(e, t, 0.8, { src: 'aoe', dir: d, knock: 5, up: 1.5, shake: 0.35 });
        });
      }
      if (A.on && A.s > 0.6 && !(A.u < A.L)) MV.end(e);
      return MV.STAND;
    },
    // it draws itself up and back on its hind legs, both blades out wide over its head; then they come down together, crossing, as low as they go
    pose(e, J, q) {
      const w = q.ph ? 1 : ease(q.w * 1.3), k = q.ph ? ease(q.k / 0.11) : 0, b = q.ph ? 1 - ease((q.k - 0.36) / 0.34) : 1, T = J.thorax, tr = q.ph ? 0 : 0.03 * q.w * sin(q.gt * 41);
      q.to(T.rotation, 'x', -0.55 + 1.35 * k + tr, w * b); q.to(T.rotation, 'y', 0, w * b); q.add(J.abd.position, 'y', (0.12 * w - 0.34 * k) * b); q.add(J.abd.rotation, 'x', (-0.12 * w + 0.2 * k) * b);
      q.to(J.head.rotation, 'x', 0.35 - 0.75 * k, w * b); q.to(J.head.rotation, 'y', 0, w * b); q.to(J.head.rotation, 'z', 0, w * b);
      J.arms.forEach((a, i) => { const s = i ? 1 : -1; q.to(a.sh.rotation, 'x', -2.35 + 1.45 * k + tr, w * b); q.to(a.sh.rotation, 'z', s * (0.75 - 1.1 * k), w * b); q.to(a.el.rotation, 'x', -4.35 + 1.0 * k, w * b); });
      J.legs.forEach((l, i) => q.add(l.hip.rotation, 'x', (i < 2 ? -0.45 * k + 0.12 * w : 0.3 * k - 0.1 * w) * b));
    },
  };
  // where its two blades cross
  const edge = (J) => H.at(J.arms[0].el, 0, 0.36, 0.05).lerp(H.at(J.arms[1].el, 0, 0.36, 0.05), 0.5);
  const rasp = (pos, v) => G.sfx.make(pos, 0.4, v, (k) => { const up = Math.random() < 0.5, f = k.vr(3300, 0.12); k.nz({ f: [['bandpass', f, 7, f * (up ? 1.5 : 0.7), 0.24]], g: 0.75, a: 0.03, d: 0.22 }); k.nz({ f: [['bandpass', 1250, 3, 1500, 0.2]], g: 0.3, a: 0.02, d: 0.18 }); k.tn({ type: 'triangle', f0: f * 0.82, f1: f * 0.9, g: 0.05, a: 0.02, d: 0.2 }); });
  MV.S.whet = (pos) => G.sfx.make(pos, 0.9, 0.8, (k) => { k.nz({ f: [['bandpass', 2600, 6, 6200, 0.34]], g: 0.9, a: 0.02, d: 0.34 }); for (const f of [2480, 3710, 5230]) k.tn({ t: k.t + 0.2, f0: f, g: 0.07, a: 0.003, d: 0.55 }); });
  MV.B.whet = {
    on(e, real, b) { b.n = 0; b.gap = 0; if (real) { MV.sound('whet', e.centerPos()); FX().sparks(e.centerPos().setY(e.pos.y + e.height * 0.75), V(0, 1, 0), 10, 0xffb870, 5); } },
    // (the rush that follows, and two more of the same right after it. Then the edge is gone)
    tick(e, dt, b) {
      const A = e.attackState, T = e.st;
      if (A && A.kind === 'dashslash') { if (!b.in) { b.in = true; b.t = Math.max(b.t, 4); } return; }
      if (b.in) { b.in = false; b.n++; b.gap = 0.22; if (b.n > 2) return MV.unbuff(e, 'whet'); }
      if (!(b.gap > 0) || A) return;
      if (T.stun > 0 || T.frozen > 0 || T.fear > 0 || T.root > 0) return MV.unbuff(e, 'whet');
      e.atkCd = Math.max(e.atkCd, 0.4); b.gap -= dt;
      if (b.gap <= 0) { e.setCloak(false); e.wind = e.atk = 0; e.attackState = { kind: 'dashslash', t: 0, wind: 0.42 }; e._mv.mid = 'dashslash'; G.sfx.attackWind(e.pos, e.big); }
    },
    fx(e, dt) { if (Math.random() < dt * 5) { const p = H.at(e.model.J.arms[Math.random() < 0.5 ? 0 : 1].el, 0, R(0.15, 0.7), 0.08); FX().sparks(p, null, 1, 0xffb870, 1.6); } },
  };
  const whet = {
    id: 'whet', k: 'u', charge: 2, buff: 'whet', col: 0xc8a878, glow: true, blind: true,
    can: (e, t, toT, d) => (d < 24 && !MV.has(e, 'whet') ? 1 : null),
    begin(e) { e.setCloak(false); },
    update(e, A) { if (A.on && A.s > 0.32) MV.end(e, 0.25); return MV.STAND; },
    // the blades up and crossed before its bent head, one drawn along the other, over and over; let go, it flings them apart
    pose(e, J, q) {
      const k = q.ph ? 1 - ease(q.k / 0.3) : ease(q.w * 5), o = q.ph ? bump(q.k, 0, 0.08, 0.16, 0.34) : 0, s0 = sin(q.gt * 13) * (0.7 + 0.3 * q.w), T = J.thorax;
      q.to(T.rotation, 'x', 0.12, k); q.add(T.rotation, 'x', -0.35 * o); q.add(T.rotation, 'z', 0.05 * s0 * k); q.to(J.head.rotation, 'x', 0.6, k); q.to(J.head.rotation, 'y', 0, k * 0.8); q.to(J.head.rotation, 'z', 0.12 * s0, k); q.add(J.abd.position, 'y', -0.1 * k);
      J.arms.forEach((a, i) => { const s = i ? 1 : -1; q.to(a.sh.rotation, 'x', -1.25 + s * 0.16 * s0, k); q.to(a.sh.rotation, 'z', -s * 0.12, k); q.add(a.sh.rotation, 'z', s * 1.2 * o); q.to(a.el.rotation, 'x', -4.75 - s * 0.2 * s0, k); q.to(a.el.rotation, 'z', s * 0.55, k); });
    },
    fx(e, q) {
      if (q.ph) return; const s = e._mv;
      // (sparks where the edges bite, most of them as one is drawn fastest along the other)
      const v = Math.abs(Math.cos(q.gt * 13)); if (Math.random() < q.dt * (12 + 40 * q.w) * v) { const p = edge(e.model.J); FX().sparks(p, V(R(-0.7, 0.7), R(-0.2, 0.7), R(0.2, 1)), 3 + Math.floor(3 * q.w), 0xffb060, 2.4 + 2.4 * q.w); FX().add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.1, 0.12 + 0.16 * q.w, 0.05, 0.9, 0.55, 0.24, 0.8, 0, 0); }
      if (!(s.sndT > q.gt)) { s.sndT = q.gt + 0.3 - 0.06 * q.w; rasp(e.centerPos(), 0.3 + 0.35 * q.w); }
    },
  };
  MV.set('mantis', [O.dashslash, crescent, whet]);

  // ------------------------------------------------ the chest that bites: its leap, its tongue shot out to haul you in, the treasure in it gulped down to mend itself
  const TG = { L: 10.5, hw: 0.55, out: 0.13, hold: 0.22, back: 0.62 };
  let TGEO = null; const GOLD = new THREE.MeshStandardMaterial({ color: 0x8c7036, metalness: 0.8, roughness: 0.45 }); let LEAK = null;
  const leakMat = () => LEAK || (LEAK = new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0xb87c2a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
  // (a rope of flesh, one long from z 0 to 1, ringed all along, and the lump at its end)
  const tongueGeo = () => {
    if (TGEO) return TGEO;
    const rope = new THREE.CylinderGeometry(1, 1, 1, 9, 56, true); rope.rotateX(Math.PI / 2); rope.translate(0, 0, 0.5);
    const P = rope.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i), r = (0.088 - 0.036 * z) * (1 + 0.13 * sin(z * 150)); P.setXY(i, P.getX(i) * r * 1.15, P.getY(i) * r * 0.75); }
    rope.computeVertexNormals();
    return (TGEO = { rope, tip: new THREE.SphereGeometry(1, 12, 9) });
  };
  const flesh = (e) => e.model.M.all.find((m) => m.color && m.color.getHex() === 0x6a1c24) || e.model.M.sec;
  MV.WARM.push(() => { const g = new THREE.Group(), T = tongueGeo(), m = new THREE.MeshStandardMaterial({ color: 0x6a1c24, roughness: 0.28 }); g.add(new THREE.Mesh(T.rope, m), new THREE.Mesh(T.tip, m), new THREE.Mesh(T.tip, GOLD), new THREE.Sprite(leakMat())); return g; });
  // (how far it went, for every screen: the chest standing at (x, z) has it)
  MV.V.tongue = (x, z, len) => { for (const e of E.list) if (e.def.plan === 'mimic' && Math.hypot(e.pos.x - x, e.pos.z - z) < 1.2) e._tgL = len; };
  MV.S.tongue = (pos, n) => G.sfx.make(pos, 0.7, 0.9, (k) => {
    if (n) { k.nz({ f: [['bandpass', 520, 2.5, 190, 0.2]], g: 1, a: 0.004, d: 0.2 }); k.nz({ t: k.t + 0.02, f: [['bandpass', 1900, 3, 700, 0.14]], g: 0.5, a: 0.003, d: 0.14 }); k.tn({ f0: 170, f1: 70, g: 0.5, d: 0.16 }); return; }   // (wet, and it sticks)
    k.nz({ f: [['bandpass', 700, 2, 2200, 0.13]], g: 0.8, a: 0.01, d: 0.16 }); k.tn({ type: 'triangle', f0: 130, f1: 330, g: 0.4, a: 0.01, d: 0.15 }); k.nz({ t: k.t + 0.24, f: [['bandpass', 1500, 2.4, 480, 0.34]], g: 0.45, a: 0.06, d: 0.34 });
  });
  const tongue = {
    id: 'tongue', k: 'n', lockYaw: true,
    can(e, t, toT, d) { return d > 4.8 && d < 10 && Math.abs(toT.y) < 1.6 && H.reach(e.pos, H.flat(toT.x, toT.z), d, 0.7) > d - 0.4 ? 0.8 : null; },
    begin(e, A, t, toT) {
      A.d = H.flat(toT.x, toT.z); A.yaw = Math.atan2(toT.x, toT.z); A.p = H.onFloor(e.pos); A.L = H.reach(A.p, A.d, TG.L, 0.7);
      H.lane(A, A.p.clone().addScaledVector(A.d, 0.6), A.p.clone().addScaledVector(A.d, A.L), TG.hw * 2, 0.8 + TG.out, 0xd06050); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 1.2, 0.7);
    },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw;
      if (A.on && !A.out) { A.out = true; MV.show('tongue', e.pos.x, e.pos.z, A.L); MV.sound('tongue', e.centerPos(), 0); }
      if (A.on && !A.hit && A.s > TG.out * 0.8) {
        A.hit = true; const p = A.p, d = A.d, b = p.clone().addScaledVector(d, A.L);
        MV.each(tgt, (t) => {
          if (!H.inLane(t, p, b, TG.hw) || !E.reaches(e, t)) return;
          const dealt = H.hit(e, t, 0.6, { shake: 0.4 }), l = Math.hypot(t.pos.x - p.x, t.pos.z - p.z);
          MV.show('tongue', p.x, p.z, l + 0.2); MV.sound('tongue', t.pos.clone().setY(t.pos.y + 1), 1); FX().dust(t.pos.clone().setY(t.pos.y + 0.9), d.clone().negate(), 0x7a4a48, 3);
          // (hauled in to just before its teeth in the time the tongue takes to come back)
          if (t.isPlayer && dealt > 0 && l > 2.4) { const P = G.player, T = TG.back - TG.hold; P.vel.x = -d.x * (l - 1.9) / T; P.vel.z = -d.z * (l - 1.9) / T; P.vel.y = Math.max(P.vel.y, 2.4); P.dragT = Math.max(P.dragT || 0, T); }
        });
      }
      if (A.on && A.s > 0.85) MV.end(e, 1.1);
      return MV.STAND;
    },
    // it settles back on its hind legs, the lid thrown wide, the tongue curling and flicking within; then all of it lunges out after the tongue, and snaps shut on it
    pose(e, J, q) {
      const w = q.ph ? 1 : ease(q.w * 1.4), k = q.ph ? ease(q.k / 0.1) : 0, b = q.ph ? 1 - ease((q.k - TG.back) / 0.2) : 1, sn = q.ph ? bump(q.k, TG.back - 0.04, TG.back + 0.03, TG.back + 0.08, TG.back + 0.22) : 0, ha = q.ph ? bump(q.k, 0.1, 0.2, TG.back - 0.1, TG.back) : 0;
      q.to(J.lid.rotation, 'x', -1.25 + 0.25 * k + 0.04 * sin(q.gt * 30) * w, w * b); q.to(J.lid.rotation, 'x', 0, sn);
      q.add(J.body.rotation, 'x', (-0.3 * w + 0.52 * k - 0.14 * ha) * b + 0.12 * sn); q.to(J.body.rotation, 'z', 0, w * b); q.add(J.body.position, 'z', (-0.16 * w + 0.36 * k - 0.24 * ha) * b); q.add(J.body.position, 'y', (-0.05 * w + 0.04 * k) * b);
      q.to(J.tongue.rotation, 'x', q.ph ? 0 : -0.75 - 0.35 * sin(q.gt * 16), w * b); q.to(J.tongue.rotation, 'y', q.ph ? 0 : 0.5 * sin(q.gt * 11), w * b);
      J.L.forEach((l, i) => { const f = i < 2; q.add(l.hip.rotation, 'x', (f ? -0.25 * w - 0.35 * k : 0.2 * w + 0.3 * k) * b); q.add(l.hip.rotation, 'z', (i % 2 ? 1 : -1) * 0.18 * w * b); });
    },
    fx(e, q) {
      if (!q.ph) { e._tgL = 0; if (Math.random() < q.dt * 9 * q.near) { const p = H.at(e.model.J.body, R(-0.35, 0.35), 0.5, 0.36); FX().drops.spawn(p.x, p.y, p.z, 0, -0.2, 0, 0.6, 0.02, 0.32, 0.26, 0.24, 9.8, 0.3, 0.05); } return; }
      const u = q.k < TG.out ? ease(q.k / TG.out) : q.k < TG.hold ? 1 : 1 - ease((q.k - TG.hold) / (TG.back - TG.hold)); if (u <= 0.02) return;
      const J = e.model.J, f = H.ahead(e), L = e._tgL || (e._tgL = H.reach(e.pos, f, TG.L, 0.7)), m = flesh(e), G0 = tongueGeo();
      const g = MV.on(e, 'tongue', J.body, (o) => { const rope = new THREE.Mesh(G0.rope, m), tip = new THREE.Mesh(G0.tip, m); rope.castShadow = tip.castShadow = true; tip.scale.set(0.15, 0.085, 0.2); o.add(rope, tip); });
      g.position.set(0, 0.6, 0.05); const a = J.body.localToWorld(V(0, 0.6, 0.05)), b = e.pos.clone().addScaledVector(f, L).setY(e.pos.y + 1.05), sc = e.model.group.scale.x * (e.model.scale || 1) || 1;
      b.lerpVectors(a, b, u); b.y += sin(q.k * 34) * 0.07 * u * (1 - u) * 4; g.lookAt(b); const l = a.distanceTo(b) / sc; g.children[0].scale.z = l; g.children[1].position.z = l;
    },
  };
  MV.S.gulp = (pos) => G.sfx.make(pos, 1.0, 0.9, (k) => { for (let i = 0; i < 9; i++) { const t = k.t + i * 0.035, f = k.vr(3400, 0.35); k.tn({ t, type: 'triangle', f0: f, f1: f * 0.96, g: 0.16, a: 0.002, d: 0.12 }); } k.nz({ t: k.t + 0.2, f: [['bandpass', 420, 2.5, 160, 0.28]], g: 1, a: 0.03, d: 0.28 }); k.tn({ t: k.t + 0.22, f0: 140, f1: 58, g: 0.6, a: 0.02, d: 0.3 }); });
  const munch = (pos, v) => G.sfx.make(pos, 0.4, v, (k) => { for (let i = 0; i < 4; i++) { const f = k.vr(3000, 0.4); k.tn({ t: k.t + i * 0.04, type: 'triangle', f0: f, f1: f * 0.95, g: 0.14, a: 0.002, d: 0.08 }); } k.nz({ f: [['bandpass', 640, 2, 300, 0.1]], g: 0.7, a: 0.006, d: 0.12 }); });
  const treasure = {
    id: 'treasure', k: 'u', charge: 3, blind: true, col: 0xc09040, glow: true,
    update(e, A) { if (A.on && A.s > 0.6) MV.end(e, 0.6); return MV.STAND; },
    can: (e, t, toT, d) => (d < 26 && e.hp < e.maxHp * 0.85 ? 1 : null),
    done(e) {
      const n = e.maxHp * 0.3; e.hp = Math.min(e.maxHp, e.hp + n); G.fx.dmgNum(e.centerPos(), '+回復', 'heal'); MV.sound('gulp', e.centerPos());
      FX().sparks(e.centerPos().setY(e.pos.y + 0.8), V(0, 1, 0), 12, 0xe0a850, 4);
    },
    // it squats and rocks back, chewing: the lid opens a crack and shuts, over and over; then one great gulp goes down through it
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.3) / 0.35) : ease(q.w * 5), o = q.ph ? bump(q.k, 0, 0.1, 0.16, 0.42) : 0, c = Math.abs(sin(q.gt * 6.5)), J0 = J.body;
      q.to(J.lid.rotation, 'x', -0.06 - (0.16 + 0.14 * q.w) * c, k); q.to(J.lid.rotation, 'x', 0, o);
      q.add(J0.rotation, 'x', -0.2 * k - 0.16 * o); q.add(J0.rotation, 'z', 0.05 * sin(q.gt * 3.25) * k); q.add(J0.position, 'y', (-0.07 + 0.03 * c) * k); q.to(J.tongue.rotation, 'x', 0.1, k); q.to(J.tongue.scale, 'z', 0.55, k);
      q.add(J0.scale, 'x', (0.03 * q.w * c + 0.09 * o) * k); q.add(J0.scale, 'z', (0.03 * q.w * c + 0.09 * o) * k); q.add(J0.scale, 'y', -(0.03 * c + 0.13 * o) * k);
      J.L.forEach((l, i) => { q.add(l.hip.rotation, 'z', (i % 2 ? 1 : -1) * 0.22 * k); q.add(l.hip.rotation, 'x', (i < 2 ? -0.2 : 0.2) * k); });
    },
    broke(e, m) { MV.scatter(e, m); FX().debris(e.centerPos(), GOLD, 10, 0.07, 4.5); munch(e.centerPos(), 0.9); },
    fx(e, q) {
      const J = e.model.J, c = Math.abs(sin(q.gt * 6.5)), v = q.ph ? bump(q.k, -0.1, 0, 0.1, 0.5) : (0.3 + 0.7 * q.w) * (0.35 + 0.65 * c); if (v <= 0.02) return;
      // (the light of what it has in it, out through the crack under the lid: before it and at its two ends)
      const g = MV.on(e, 'leak', J.body, (o) => { for (let i = 0; i < 7; i++) { const s = new THREE.Sprite(leakMat()); s.position.set(-0.42 + i * 0.14, 0.58, 0.37 - 0.05 * Math.abs(i - 3)); o.add(s); } });
      g.children.forEach((s, i) => s.scale.set(0.34 + 0.1 * sin(q.gt * 5 + i * 2), 0.07 + 0.3 * v, 1));
      if (q.ph) return;
      if (Math.random() < q.dt * (6 + 26 * q.w) * c) { const p = H.at(J.body, R(-0.45, 0.45), 0.6, 0.4), f = H.ahead(e); FX().add.spawn(p.x, p.y, p.z, f.x * R(0.2, 0.8) + R(-0.2, 0.2), R(0.3, 0.9), f.z * R(0.2, 0.8) + R(-0.2, 0.2), R(0.5, 0.9), 0.03, 0.01, 0.85, 0.55, 0.2, 0.8, 0.4, 1.2); }
      const s = e._mv; if (!(s.sndT > q.gt)) { s.sndT = q.gt + 0.48; munch(e.centerPos(), 0.35 + 0.35 * q.w); if (q.near > 0.3) FX().flash(H.at(J.body, 0, 0.7, 0.6), 0xc08838, 3 + 6 * q.w, 0.4, 4); }
    },
  };
  MV.set('mimic', [O.bounce, tongue, treasure]);

  // ------------------------------------------------ the worm: what it does from under the floor and its bite stay enemies.js's own; up out of it, a mouthful of rock spat in a fan
  const SP = { n: 3, half: 0.36, v: 17, g: 7, W: 0.8 };
  MV.S.spew = (pos, n) => G.sfx.make(pos, 1.0, 0.95, (k) => {
    if (!n) { for (let i = 0; i < 6; i++) { k.nz({ t: k.t + i * 0.11, buf: 'brown', f: [['bandpass', k.vr(210 + i * 26, 0.15), 3]], g: 0.9, a: 0.02, d: 0.1 }); k.tn({ t: k.t + i * 0.11, f0: 62 + i * 9, f1: 48 + i * 9, g: 0.4, a: 0.02, d: 0.1 }); } return; }
    k.nz({ buf: 'brown', f: [['bandpass', 380, 0.9, 130, 0.35]], g: 1, a: 0.01, d: 0.4 }); k.nz({ f: [['bandpass', 1500, 1.2, 500, 0.25]], g: 0.45, a: 0.01, d: 0.26 }); k.tn({ f0: 120, f1: 46, g: 0.7, a: 0.01, d: 0.3 });
  });
  MV.V.spew = (p, d) => { FX().dust(p, d.clone().multiplyScalar(2.2).setY(0.3), 0x6a5a48, 14); for (let i = 0; i < 16; i++) { const a = R(-0.5, 0.5), c = Math.cos(a), s = sin(a), v = R(4, 11); FX().norm.spawn(p.x, p.y, p.z, (d.x * c - d.z * s) * v, R(0, 3.2), (d.x * s + d.z * c) * v, R(0.5, 0.9), R(0.05, 0.11), 0.05, 0.26, 0.21, 0.16, 1, 9, 0.4); } };
  const spew = {
    id: 'spew', k: 'n', lockYaw: true,   // (its rocks are shots of their own)
    can: (e, t, toT, d) => (!e.burrowed && e.grounded && d >= 5 && d <= 14 && Math.abs(toT.y) < 2.5 ? SP.W : null),
    begin(e, A, t, toT) {
      A.d = H.flat(toT.x, toT.z); A.yaw = Math.atan2(toT.x, toT.z); A.p = H.onFloor(e.pos); A.to = t.pos.clone(); A.cd = e._spewCd || 0;
      for (let i = 0; i < SP.n; i++) { const d = H.turn(A.d, (i - 1) * SP.half); H.lane(A, A.p.clone().addScaledVector(d, 0.8), A.p.clone().addScaledVector(d, H.reach(A.p, d, 15, 0.8)), 0.9, SP.W + 0.3, 0xc07040); }
      MV.sound('spew', e.centerPos(), 0);
    },
    update(e, A, dt) {
      e.yaw = A.yaw; e.surfaceT -= dt;   // (it does not stay up any the longer for it)
      if (A.on && !A.shot && A.s > 0.05) {
        A.shot = true; e._spewT = 1.7; const from = H.at(e.model.J.mouth, 0, 0, 0.25), D = Math.max(3, Math.hypot(A.to.x - from.x, A.to.z - from.z)), T = D / SP.v, vy = (A.to.y + 1.0 - from.y) / T + SP.g * T / 2;
        for (let i = 0; i < SP.n; i++) { const d = H.turn(A.d, (i - 1) * SP.half), v = V(d.x * SP.v, vy, d.z * SP.v), l = v.length(); H.shoot(e, 'rock', from.clone(), v.divideScalar(l), l, { dmg: e.dmg * 0.5, radius: 0.26, grav: SP.g, life: 2.5 }); }
        MV.show('spew', from, A.d); MV.sound('spew', from, 1);
      }
      if (A.on && A.s > 0.6) { MV.end(e); e.atkCd = Math.max(0.6, A.cd - A.t); }
      return MV.STAND;
    },
    // its fore end rears up off the floor and back, its throat working, ring after ring swelling up toward the head; then the head is flung forward, the mouth wide
    pose(e, J, q) {
      const w = q.ph ? 1 : ease(q.w * 1.5), k = q.ph ? ease(q.k / 0.1) : 0, b = q.ph ? 1 - ease((q.k - 0.25) / 0.35) : 1, h = J.head;
      q.to(h.rotation, 'x', -0.75 + 0.95 * k, w * b); q.to(h.rotation, 'z', 0, w * b); q.to(h.rotation, 'y', 0, w * b); q.add(h.position, 'y', (0.62 * w - 0.5 * k) * b); q.add(h.position, 'z', (-0.38 * w + 0.95 * k) * b);
      const mo = (0.12 * w + 0.24 * k) * b; q.add(J.mouth.scale, 'x', mo); q.add(J.mouth.scale, 'y', mo); q.add(J.mouth.position, 'z', 0.06 * k * b); if (!q.ph) q.add(J.mouth.rotation, 'z', 0.12 * sin(q.gt * 24) * w);
      J.segs.forEach((s, i) => {
        const u = Math.max(0, 1 - i * 0.34); q.add(s.position, 'y', (0.42 * w - 0.3 * k) * u * b); q.add(s.position, 'z', (-0.1 * w + 0.4 * k) * u * b);
        const p = q.ph ? 0 : 0.24 * Math.max(0, sin(q.gt * 10 + i * 1.1)) * w * (1 - i * 0.09); q.add(s.scale, 'x', p); q.add(s.scale, 'y', p);
      });
    },
    fx(e, q) { if (q.ph || Math.random() > q.dt * 30 * q.w) return; const p = H.at(e.model.J.mouth, R(-0.2, 0.2), R(-0.25, 0), 0.15); FX().norm.spawn(p.x, p.y, p.z, R(-0.3, 0.3), 0, R(-0.3, 0.3), 0.7, R(0.03, 0.07), 0.03, 0.26, 0.21, 0.16, 1, 9, 0.2); },
  };
  // When it is up: about a second after it comes out, and again a while later, it may spit if you are that far off (its own wait after coming
  // out is as long as it stays up). What its bite waited for is given back after
  const EP = E.Enemy.prototype, burrow0 = EP.burrowMove;
  EP.burrowMove = function (tgt, toT, d, dt, out) {
    const under = this.burrowed, r = burrow0.call(this, tgt, toT, d, dt, out);
    if (this.burrowed) return r;
    if (under) this._spewT = 0.9; else if (this._spewT > 0) this._spewT -= dt;
    else if (this.surfaceT > 0.4 && this.hasLOS && spew.can(this, tgt, toT, d) != null) { this._spewCd = this.atkCd; this.atkCd = 0; }
    return r;
  };
  MV.set('worm', [spew]);
})();
