'use strict';
// Moves of the common foes (foemoves.js): the hound, the imp, the skeleton, the slime, the bat, the elemental cores, the wraith, the mushroom.
(function () {
  const E = G.enemies, MV = G.FoeMoves, O = MV.OLD, H = MV.H, U = G.U, V = U.V, R = U.rand, sin = Math.sin, cos = Math.cos, bump = MV.bump, ease = MV.ease, c01 = MV.c01;
  const FX = () => G.fx, WARN = 0xff6040, TAU = Math.PI * 2;
  const lvl = (toT, h) => Math.abs(toT.y) < h, lerp = (a, b, k) => a + (b - a) * k;
  const dirTo = (toT) => H.flat(toT.x, toT.z);
  const _c = new THREE.Color(), rgb = (hex) => _c.setHex(hex);

  // ------------------------------------------------ what runs along a line: the hound, the skeleton's point, the wraith
  const along = (t, p, f) => (t.x - p.x) * f.x + (t.z - p.z) * f.z, off = (t, p, f) => Math.abs((t.x - p.x) * f.z - (t.z - p.z) * f.x);
  // struck by it once
  const once = MV.once;
  // whoever its front (at s1 along the line, s0 a frame ago) has come to, no more than hw to a side of it, and not behind a pillar there
  const sweep = (e, A, tgt, s1, hw, up, fn) => {
    const s0 = (A.s1 === undefined ? s1 : A.s1) - 0.4; A.s1 = s1; const p = A.p, f = A.f, n = (A.n = (A.n || 0) + 1);
    MV.each(tgt, (t) => { const u = along(t.pos, p, f), y = t.pos.y - e.pos.y; if (u > s0 && u <= s1 && off(t.pos, p, f) < hw + 0.3 && y < up && y > -1.5 && E.reaches(e, t) && once(A, t, n)) fn(t); });
  };
  // its line on the floor, L long from p along f. The mark is flat: over ground that rises it is laid at the height of the highest of it (no more
  // than a step up), or the hill would cover it
  const lane = (A, p, f, L, w, dur) => { let y = p.y; for (let s = 1; s <= L; s += 1) { const h = H.floor(p.x + f.x * s, p.y + 0.5, p.z + f.z * s); if (h != null && h > y) y = Math.min(h, p.y + 0.4); } const a = V(p.x, y, p.z); return H.lane(A, a, a.clone().addScaledVector(f, L), w, dur, WARN); };
  // and a round one, laid the same way
  const ring = (A, c, r, dur, col) => { let y = c.y; for (let i = 0; i < 12; i++) { const a = i * TAU / 6, d = r * (i < 6 ? 0.5 : 0.95), h = H.floor(c.x + sin(a) * d, c.y + 0.5, c.z + cos(a) * d); if (h != null && h > y) y = Math.min(h, c.y + 0.4); } return H.ring(A, V(c.x, y, c.z), r, dur, col); };
  // how fast it goes over the floor (metres a second, smoothed), by where it is seen: the same on every screen
  const going = (e, q) => {
    const s = e._mv, x = e.pos.x, z = e.pos.z;
    if (s.gx === undefined || q.t < s.gt) s.gv = 0; else if (q.dt > 0) s.gv += (Math.min(30, Math.hypot(x - s.gx, z - s.gz) / q.dt) - s.gv) * Math.min(1, q.dt * 16);
    s.gx = x; s.gz = z; s.gt = q.t; return s.gv;
  };
  const crouch = (J, q, a, b, k) => { for (const l of J.L) { q.add(l.hip.rotation, 'x', -a * k); q.add(l.kn.rotation, 'x', b * k); } };

  // ------------------------------------------------ the hound: its leap, and a run straight through with a bite in passing
  const RUN = { v: 17, hw: 0.55, side: 0.34, past: 2.6 };
  MV.S.houndRun = (pos) => G.sfx.make(pos, 0.7, 0.8, (k) => {
    for (let i = 0; i < 7; i++) { const t = k.t + i * 0.062 + (i % 2) * 0.018; k.nz({ t, f: [['bandpass', k.vr(2600, 0.2), 1.6]], g: 0.3, d: 0.022 }); k.nz({ t, buf: 'brown', f: [['lowpass', 300]], g: 0.75, d: 0.05 }); }
    k.nz({ buf: 'pink', f: [['bandpass', 380, 0.8, 900, 0.3]], g: 0.4, a: 0.12, d: 0.4 });
  });
  // the teeth meeting
  MV.S.houndSnap = (pos) => G.sfx.make(pos, 0.25, 0.95, (k) => { k.nz({ f: [['bandpass', k.vr(1900, 0.1), 3]], g: 0.9, d: 0.018 }); k.nz({ t: k.t + 0.012, f: [['bandpass', k.vr(3300, 0.1), 4]], g: 0.5, d: 0.014 }); k.tn({ f0: 260, f1: 110, g: 0.5, d: 0.05 }); k.nz({ t: k.t + 0.02, buf: 'pink', f: [['bandpass', 700, 1.5]], g: 0.3, d: 0.09 }); });
  const runbite = {
    id: 'runbite', k: 'n', melee: true, lockYaw: true,
    can(e, t, toT, d) { if (d < 5 || d > 9 || !lvl(toT, 1.4)) return null; return H.run(H.onFloor(e.pos), dirTo(toT), d) > d - 0.8 ? 0.6 : null; },
    // (its line passes a little to one side of you, so that it goes by with you at its shoulder)
    begin(e, A, t, toT, d) {
      const f0 = dirTo(toT), p = H.onFloor(e.pos), f = H.flat(toT.x - f0.z * RUN.side, toT.z + f0.x * RUN.side), L = H.run(p, f, d + RUN.past);
      A.p = p; A.f = f; A.L = Math.max(d - 0.8, L < d + RUN.past - 0.2 ? L - 0.6 : L); A.D = d; A.yaw = Math.atan2(f.x, f.z);
      lane(A, p, f, A.L, RUN.hw * 2, A.wind); G.sfx.monster(e.pos, 'growl', e.def.pitch * 1.15, 1);
    },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; MV.sound('houndRun', e.pos); G.sfx.monster(e.pos, 'snarl', e.def.pitch, 0.9); FX().dust(A.p.clone().addScaledVector(A.f, -0.4).setY(A.p.y + 0.1), A.f.clone().negate().setY(0.4), 0x8a8070, 8); }
      const s = along(e.pos, A.p, A.f), left = A.L - s;
      if (A.stop === undefined) {
        sweep(e, A, tgt, s + 0.8, RUN.hw, 1.5, (t) => H.hit(e, t, 0.8, { dir: A.f, knock: 4, shake: 0.35 }));
        if (!A.snap && s + 0.5 > A.D) { A.snap = true; MV.sound('houndSnap', e.pos.clone().setY(e.pos.y + 0.9)); }
        if (left < 0.15 || A.s > A.L / RUN.v + 0.45 || (e.hitWallFlag && A.s > 0.08)) { A.stop = A.s; FX().dust(e.pos.clone().addScaledVector(A.f, 0.5).setY(e.pos.y + 0.08), A.f.clone().setY(0.3), 0x8a8070, 6); }
        else return { x: A.f.x, z: A.f.z, speed: RUN.v * U.clamp(left / 1.5 + 0.15, 0.2, 1) };
      }
      if (A.s - A.stop > 0.34) MV.end(e);
      return MV.STAND;
    },
    // sunk down over its hind legs, the head low and level, the teeth bared, shivering with it; then flat out, the back bending and
    // stretching; you beside it, the head thrown round and the jaws shut; and braked on stiff forelegs
    pose(e, J, q) {
      const b = J.body, L = J.L;
      if (!q.ph) {
        const w = ease(q.w * 1.9), c = ease((q.w - 0.5) / 0.5), sh = 0.013 * w * sin(q.gt * 47);
        q.to(b.position, 'y', 0.57 - 0.03 * c, w); q.add(b.position, 'z', -0.14 * w - 0.08 * c); q.to(b.rotation, 'x', 0.07, w); q.add(b.rotation, 'z', sh);
        q.to(J.head.rotation, 'x', -0.1 - 0.06 * c, w); q.to(J.jaw.rotation, 'x', 0.34 + 0.1 * c + sh * 3, w); q.to(J.tail.rotation, 'x', 0.25, w); q.to(J.tail.rotation, 'y', 0, w);
        for (let i = 0; i < 2; i++) { q.to(L[i].hip.rotation, 'x', -0.72 - 0.12 * c, w); q.to(L[i].kn.rotation, 'x', 0.12, w); q.to(L[i + 2].hip.rotation, 'x', -0.98 - 0.1 * c, w); q.to(L[i + 2].kn.rotation, 'x', 1.55 + 0.15 * c, w); }
        return;
      }
      const g = c01(going(e, q) / RUN.v * 1.25), k = Math.max(g, 1 - ease(q.k / 0.12)), ph = q.k * 25 - 0.5, st = ease((q.k - 0.2) / 0.1) * (1 - k);
      q.to(b.position, 'y', 0.72 + 0.075 * sin(ph + 0.5), k); q.to(b.rotation, 'x', 0.02 + 0.15 * sin(ph + 1.9), k); q.to(J.tail.rotation, 'x', 0.35 + 0.2 * sin(ph), k); q.to(J.tail.rotation, 'y', 0, k);
      for (let i = 0; i < 2; i++) {
        const a = ph + (i ? 0.45 : 0), r = a - 2.3;
        q.to(L[i].hip.rotation, 'x', -0.12 + 1.02 * sin(a), k); q.to(L[i].kn.rotation, 'x', 0.12 + 1.15 * Math.max(0, cos(a + 0.3)), k);
        q.to(L[i + 2].hip.rotation, 'x', -0.1 + 0.98 * sin(r), k); q.to(L[i + 2].kn.rotation, 'x', 0.3 + 1.1 * Math.max(0, cos(r + 0.3)), k);
      }
      // (you, on this screen: near its shoulder the head comes round and the jaws meet as you go by)
      const P = G.player.pos, dx = P.x - e.pos.x, dz = P.z - e.pos.z, sy = sin(e.yaw), cy = cos(e.yaw), ahead = dx * sy + dz * cy, near = c01(1.6 - Math.hypot(dx, dz) / 2.4) * k;
      q.to(J.jaw.rotation, 'x', near > 0.3 && ahead < 0.75 ? 0.04 : 0.75, Math.max(k, 0.3)); q.to(J.head.rotation, 'x', -0.12, k); q.to(J.head.rotation, 'y', 0.8 * near, k); q.add(b.rotation, 'z', -0.12 * near);
      // (pulled up: the forelegs out stiff before it, the rump down)
      q.to(b.position, 'y', 0.64, st); q.to(b.rotation, 'x', -0.16, st);
      for (let i = 0; i < 2; i++) { q.to(L[i].hip.rotation, 'x', -0.55, st); q.to(L[i].kn.rotation, 'x', 0.05, st); q.to(L[i + 2].hip.rotation, 'x', -0.85, st); q.to(L[i + 2].kn.rotation, 'x', 1.4, st); }
    },
    fx(e, q) {
      if (!q.ph) { if (Math.random() < q.dt * 9 * q.w) FX().norm.spawn(e.pos.x + R(-0.3, 0.3), e.pos.y + 0.06, e.pos.z + R(-0.3, 0.3), R(-0.4, 0.4), 0.3, R(-0.4, 0.4), 0.6, 0.08, 0.3, 0.5, 0.47, 0.42, 0.3, -0.05, 2); return; }
      if (e._mv.gv < 5) return;
      let n = q.dt * 46; const f = H.ahead(e); while (n > 0) { if (Math.random() < n) FX().norm.spawn(e.pos.x - f.x * 0.4 + R(-0.25, 0.25), e.pos.y + 0.07, e.pos.z - f.z * 0.4 + R(-0.25, 0.25), -f.x * R(0.5, 2) + R(-0.5, 0.5), R(0.4, 1.4), -f.z * R(0.5, 2) + R(-0.5, 0.5), R(0.4, 0.8), 0.1, R(0.35, 0.6), 0.5, 0.46, 0.4, 0.4, 0.4, 2.4); n -= 1; }
    },
  };
  MV.set('hound', [O.lunge, runbite]);

  // ------------------------------------------------ the imp: its thrown fire, and a spring backwards with three of them let fly on the way
  const HOP = { T: 0.62, vy: 6.82, L: 4, at: [0.1, 0.28, 0.46], v: 15 };
  const cold = (e) => e.def.elem === 'frost' || e.def.elem === 'ice';
  MV.S.impHop = (pos) => G.sfx.make(pos, 0.4, 0.6, (k) => { k.nz({ f: [['bandpass', 1500, 1.2, 500, 0.12]], g: 0.5, d: 0.09 }); k.nz({ buf: 'pink', f: [['bandpass', 420, 0.9, 1100, 0.28]], g: 0.6, a: 0.08, d: 0.24 }); });
  MV.S.impThrow = (pos) => G.sfx.make(pos, 0.35, 0.5, (k) => { k.nz({ buf: 'pink', f: [['bandpass', 600, 1, 1700, 0.12]], g: 0.8, a: 0.03, d: 0.13 }); k.nz({ t: k.t + 0.03, f: [['bandpass', 2300, 0.8, 900, 0.2]], g: 0.35, a: 0.02, d: 0.22 }); });
  const hopshot = {
    id: 'hopshot', k: 'n',
    can(e, t, toT, d) { if (d > 6 || !lvl(toT, 3)) return null; const L = H.run(H.onFloor(e.pos), dirTo(toT).negate(), HOP.L); return L >= 2 ? { wind: 0.6, L } : null; },
    begin(e, A, t, toT) { A.f = dirTo(toT); A.aim = t.eye.clone(); A.i = 0; G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 1.2, 0.8); },
    update(e, A, dt, tgt, toT) {
      if (!A.on) { if (A.t < A.wind * 0.5) { A.f = dirTo(toT); A.aim.copy(tgt.eye); } else A.lockYaw = true; return MV.STAND; } // (where they go is settled half way through)
      e.yaw = Math.atan2(A.f.x, A.f.z);
      if (!A.hop) { A.hop = true; A.L = H.run(H.onFloor(e.pos), A.f.clone().negate(), A.L); e.leapUp(HOP.vy, e.pos.clone().addScaledVector(A.f, -A.L), HOP.T); MV.sound('impHop', e.pos); FX().dust(e.pos.clone().setY(e.pos.y + 0.06), A.f.clone().setY(0.3), 0x8a8070, 7); }
      if (A.i < 3 && A.s >= HOP.at[A.i]) {
        const sd = A.i % 2 ? -1 : 1, p = V(e.pos.x + A.f.x * 0.42 + A.f.z * 0.16 * sd, e.pos.y + 0.95 * e.model.scale, e.pos.z + A.f.z * 0.42 - A.f.x * 0.16 * sd); A.i++;
        H.shoot(e, cold(e) ? 'frostorb' : 'fireball', p, A.aim.clone().sub(p).normalize(), HOP.v, { dmg: e.dmg * 0.6, radius: 0.24, life: 3 }); MV.sound('impThrow', p); if (cold(e)) G.sfx.ice(p); else G.sfx.fire(p);
      }
      if (A.s < HOP.T && !(A.s > 0.3 && e.grounded)) return { x: -A.f.x, z: -A.f.z, speed: A.L / HOP.T };
      if (!A.down) { A.down = A.s; FX().dust(e.pos.clone().setY(e.pos.y + 0.05), V(0, 1, 0), 0x8a8070, 4); }
      if (A.s - A.down > 0.28 && A.i >= 3) MV.end(e);
      return MV.STAND;
    },
    // crouched with its hands cupped at its hip, the fire catching between them; up and back with its knees to its belly, an arm
    // coming over for each; landed low, a hand down before it
    pose(e, J, q) {
      const T = J.torso, hip = T.parent, a = J.arms;
      if (!q.ph) {
        const w = ease(q.w * 1.6), c = ease((q.w - 0.7) / 0.3), fl = 1 + 0.18 * sin(q.gt * 31);
        q.add(hip.position, 'y', -0.16 * w); crouch(J, q, 0.85, 1.55, w); q.add(T.rotation, 'x', 0.42 * w + 0.12 * c); q.add(T.rotation, 'y', 0.5 * w - 0.2 * c); q.add(J.head.rotation, 'x', -0.4 * w); q.add(J.head.rotation, 'y', -0.42 * w);
        q.to(a[1].sh.rotation, 'x', -0.55 - 1.9 * c, w); q.add(a[1].sh.rotation, 'z', -0.35 * w * (1 - c)); q.to(a[0].sh.rotation, 'x', -0.9, w); q.add(a[0].sh.rotation, 'z', 0.75 * w);
        for (const ax of ['x', 'y', 'z']) q.to(J.orb.scale, ax, 0.42 * w * fl); return;
      }
      const k = q.k, air = bump(k, 0, 0.1, 0.42, 0.62), land = bump(k, 0.5, 0.64, 0.72, 0.95), end = 1 - ease((k - 0.7) / 0.25);
      for (let i = 0; i < 2; i++) { q.add(J.L[i].hip.rotation, 'x', (-1.35 + 0.3 * i) * air); q.add(J.L[i].kn.rotation, 'x', (1.7 - 0.3 * i) * air); }
      q.add(T.rotation, 'x', -0.4 * air); q.add(J.head.rotation, 'x', 0.3 * air);
      [1, 0].forEach((s, j) => {
        let v = -1.0; for (let i = 0; i < 3; i++) if (i % 2 === j) { const u = k - HOP.at[i]; if (u > -0.15 && u < 0.17) v = u < 0 ? lerp(-1.0, -2.85, ease((u + 0.15) / 0.12)) : lerp(-2.85, -0.35, ease(u / 0.08)); }
        q.to(a[s].sh.rotation, 'x', v, end); q.add(T.rotation, 'y', (s ? 1 : -1) * 0.22 * c01(-v - 1) * end);
      });
      q.add(hip.position, 'y', -0.15 * land); crouch(J, q, 0.8, 1.5, land); q.add(T.rotation, 'x', 0.45 * land);
      const o = k < HOP.at[2] ? 0.26 : 0; for (const ax of ['x', 'y', 'z']) q.to(J.orb.scale, ax, o + 0.001);
    },
    fx(e, q) {
      if (q.ph) return; let n = q.dt * 30 * q.w; const p = H.at(e.model.J.arms[1].hand, 0, -0.03, 0.05);
      if (Math.random() < n) { if (cold(e)) FX().norm.spawn(p.x + R(-0.08, 0.08), p.y, p.z + R(-0.08, 0.08), 0, -0.3, 0, 0.6, 0.08, 0.3, 0.78, 0.82, 0.86, 0.4, 0.1, 1); else FX().flameLick(p.x + R(-0.05, 0.05), p.y, p.z + R(-0.05, 0.05), 0.3 + 0.45 * q.w); }
    },
  };
  MV.set('imp', [O.throw, hopshot]);

  // ------------------------------------------------ the skeleton: its cut, and a long step in behind the point
  const TH = { v: 13, tip: 1.85, hw: 0.38 };
  MV.S.boneThrust = (pos, on) => G.sfx.make(pos, 0.5, on ? 0.85 : 0.5, (k) => {
    if (on) { k.nz({ f: [['bandpass', 1300, 1.4, 3000, 0.12]], g: 0.8, a: 0.03, d: 0.12 }); k.nz({ buf: 'brown', f: [['lowpass', 420]], g: 0.8, d: 0.09 }); for (let i = 0; i < 4; i++) k.nz({ t: k.t + 0.02 + i * 0.035, f: [['bandpass', k.vr(1700, 0.3), 6]], g: 0.3, d: 0.02 }); }
    else { for (let i = 0; i < 5; i++) k.nz({ t: k.t + i * 0.055, f: [['bandpass', k.vr(1400, 0.35), 7]], g: 0.4, d: 0.022 }); k.nz({ t: k.t + 0.08, f: [['bandpass', 2600, 3, 3600, 0.25]], g: 0.16, a: 0.06, d: 0.22 }); }
  });
  // its cut: the blade carried up behind its shoulder, then down across to the other side with a step of the front leg, the arm out along it
  // (its sword is what reaches you: E.ARM.slash)
  const slash = Object.assign({}, O.slash, {
    pose(e, J, q) {
      const S = J.spine, hip = S.parent, a = J.arms, w = q.ph ? 1 : ease(q.w * 1.5), k = q.ph ? ease(q.k / 0.16) : 0, m = w * (q.ph ? 1 - ease((q.k - 0.3) / 0.32) : 1), tr = q.ph ? 0 : 0.012 * q.w * sin(q.gt * 40);
      q.add(hip.position, 'z', (-0.1 + 0.36 * k) * m); q.add(hip.position, 'y', (-0.04 - 0.09 * k) * m);
      q.to(S.rotation, 'x', lerp(-0.12, 0.42, k), m); q.to(S.rotation, 'y', lerp(0.7, -0.6, k), m); q.to(J.head.rotation, 'y', lerp(-0.6, 0.5, k), m); q.to(J.head.rotation, 'x', lerp(0.1, -0.28, k), m);
      q.to(a[1].sh.rotation, 'x', lerp(-2.4, -1.3, k) + tr, m); q.to(a[1].sh.rotation, 'z', lerp(0.5, -0.3, k), m); q.to(a[1].el.rotation, 'x', lerp(-1.0, -0.06, k), m); q.to(a[1].hand.rotation, 'x', lerp(0.9, 1.15, k), m);
      q.to(a[0].sh.rotation, 'x', lerp(-0.95, 0.45, k), m); q.to(a[0].el.rotation, 'x', -0.8, m);
      const F = J.L[0], B = J.L[1]; q.to(F.hip.rotation, 'x', lerp(-0.2, -0.75, k), m); q.to(F.kn.rotation, 'x', lerp(0.25, 0.6, k), m); q.to(B.hip.rotation, 'x', lerp(0.1, 0.55, k), m); q.to(B.kn.rotation, 'x', lerp(0.35, 0.2, k), m);
    },
  });
  const stepthrust = {
    id: 'stepthrust', k: 'n', melee: true, lockYaw: true,
    can(e, t, toT, d) { if (d < 3 || d > 6 || !lvl(toT, 1.4)) return null; return H.run(H.onFloor(e.pos), dirTo(toT), d - 1.2) > d - 1.9 ? 0.6 : null; },
    begin(e, A, t, toT, d) {
      const p = H.onFloor(e.pos), f = dirTo(toT); A.p = p; A.f = f; A.yaw = Math.atan2(f.x, f.z); A.st = Math.max(0.6, H.run(p, f, Math.max(1, d - 1.35)));
      A.L = Math.min(A.st + TH.tip, H.reach(p, f, A.st + TH.tip, 1.1)); lane(A, p, f, A.L, TH.hw * 2, A.wind); MV.sound('boneThrust', e.pos, 0);
    },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; MV.sound('boneThrust', e.centerPos(), 1); FX().dust(e.pos.clone().setY(e.pos.y + 0.06), A.f.clone().negate().setY(0.3), 0x8a8070, 5); }
      const s = along(e.pos, A.p, A.f), T = A.st / TH.v;
      if (A.s < T + 0.14) sweep(e, A, tgt, Math.min(A.L, s + 1.0 + (TH.tip - 1.0) * ease(A.s / 0.12)), TH.hw, 1.8, (t) => H.hit(e, t, 1, { dir: A.f, knock: 5, shake: 0.35 }));
      if (!A.air && A.s > T * 0.5) { A.air = true; const y = e.pos.y + 1.22 * e.model.scale, a = e.pos.clone().addScaledVector(A.f, 0.6).setY(y); G.vfx.tube(a, a.clone().addScaledVector(A.f, Math.max(0.5, A.L - s - 0.6)), 0.035, 0xb8b2a4, 0.16, { alpha: 0.5 }); }
      if (A.s > T + 0.55) MV.end(e);
      return s < A.st - 0.05 && A.s < T + 0.1 ? { x: A.f.x, z: A.f.z, speed: TH.v } : MV.STAND;
    },
    // turned side on and sunk on the back leg, the hilt at its hip, the point at you, the other hand held out along it; then the whole
    // length of it: front knee bent, back leg straight, arm and blade one line. Held; drawn back in
    pose(e, J, q) {
      const S = J.spine, hip = S.parent, a = J.arms, w = q.ph ? 1 : ease(q.w * 1.5), k = q.ph ? ease(q.k / 0.13) : 0, bk = q.ph ? 1 - ease((q.k - 0.42) / 0.36) : 1, m = w * bk, sh = q.ph ? 0 : 0.012 * q.w * sin(q.gt * 40);
      q.add(hip.position, 'y', (-0.13 - 0.1 * k) * m); q.add(hip.position, 'z', (-0.14 + 0.3 * k) * m);
      q.to(S.rotation, 'x', lerp(0.02, 0.42, k), m); q.to(S.rotation, 'y', lerp(0.75, -0.55, k), m); q.to(J.head.rotation, 'y', lerp(-0.7, 0.5, k), m); q.to(J.head.rotation, 'x', lerp(0.05, -0.3, k), m);
      // (the arm of the sword; what the back, the arm and the elbow turn, the hand turns back: the blade stays level)
      const A1 = lerp(0.75, -1.5, k), E1 = lerp(-1.75, -0.04, k); q.to(a[1].sh.rotation, 'x', A1 + sh, m); q.to(a[1].el.rotation, 'x', E1, m); q.to(a[1].hand.rotation, 'x', -(A1 + E1) - lerp(0.02, 0.42, k), m); q.to(a[1].sh.rotation, 'z', lerp(0.15, 0, k), m);
      q.to(a[0].sh.rotation, 'x', lerp(-1.35, 0.7, k), m); q.to(a[0].el.rotation, 'x', lerp(-0.15, -0.35, k), m); q.to(a[0].sh.rotation, 'z', lerp(0.1, -0.35, k), m);
      const F = J.L[0], B = J.L[1]; q.to(F.hip.rotation, 'x', lerp(-0.55, -1.02, k), m); q.to(F.kn.rotation, 'x', lerp(0.35, 1.0, k), m); q.to(B.hip.rotation, 'x', lerp(0.02, 0.82, k), m); q.to(B.kn.rotation, 'x', lerp(0.95, 0.12, k), m);
    },
  };
  MV.set('skeleton', [slash, stepthrust]);

  // ------------------------------------------------ the slime: its bounce, and itself blown up tight till it bursts out over the floor
  const BR = 3.2, elHex = (d) => { const L = G.Elem && G.Elem.BY[d.el || d.auFix]; return L ? L.hex : 0; };
  MV.S.slimeSwell = (pos) => G.sfx.make(pos, 1.1, 0.75, (k) => { let t = k.t; for (let i = 0; i < 9; i++) { const f = 130 + i * 26; k.tn({ t, f0: k.vr(f, 0.15), f1: f * 1.8, g: 0.34, a: 0.006, d: 0.07 }); t += 0.13 - i * 0.008; } k.nz({ buf: 'pink', f: [['bandpass', 260, 1.6, 720, 0.85]], g: 0.4, a: 0.5, d: 0.4 }); });
  MV.S.slimeBurst = (pos) => G.sfx.make(pos, 0.9, 1, (k) => {
    k.tn({ f0: 190, f1: 46, g: 0.8, d: 0.16 }); k.nz({ buf: 'pink', f: [['lowpass', 1500, 0.8, 300, 0.2]], g: 1, d: 0.17 }); k.nz({ t: k.t + 0.03, buf: 'pink', f: [['bandpass', 760, 1.8, 280, 0.3]], g: 0.7, a: 0.02, d: 0.3 });
    for (let i = 0; i < 9; i++) k.nz({ t: k.t + 0.16 + Math.random() * 0.45, f: [['bandpass', k.vr(1300, 0.4), 4, 600, 0.05]], g: 0.28, d: 0.03 });
  });
  // gobs of it thrown out low to the edge of the ring, and what they leave on the floor
  MV.V.slimeBurst = (c, r, hex) => {
    const W = G.fx.wallsAt(c, 1.1, r), far = (a) => Math.min(1, W.at(a) / r);   // (what flies out gets no further than the first wall)
    const q = rgb(hex), m = 0.42 / Math.max(0.05, q.r, q.g, q.b), cr = q.r * m, cg = q.g * m, cb = q.b * m;
    for (let i = 0; i < 64; i++) { const a = R(0, TAU), v = R(0.45, 1) * r / 0.42 * far(a), up = R(1.4, 3.4); FX().drops.spawn(c.x + cos(a) * 0.4, c.y + R(0.3, 0.9), c.z + sin(a) * 0.4, cos(a) * v, up, sin(a) * v, R(0.4, 0.6), R(0.03, 0.075), cr, cg, cb, 9.8, 0.4, R(0.02, 0.05)); }
    for (let i = 0; i < 26; i++) { const a = R(0, TAU), v = R(0.5, 1) * r / 0.36 * far(a); FX().norm.spawn(c.x + cos(a) * 0.5, c.y + R(0.15, 0.6), c.z + sin(a) * 0.5, cos(a) * v, R(0.2, 1.4), sin(a) * v, R(0.35, 0.6), 0.2, R(0.5, 0.9), cr, cg, cb, 0.42, 2, 2.4); }
    const dark = rgb(hex).multiplyScalar(0.5).getHex();
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + R(-0.3, 0.3), d = r * R(0.45, 0.85) * far(a), x = c.x + cos(a) * d, z = c.z + sin(a) * d, y = H.floor(x, c.y, z); if (y != null && Math.abs(y - c.y) < 0.8) FX().decal(V(x, y + 0.02, z), V(0, 1, 0), 'splat', R(0.7, 1.3), true, dark); }
  };
  // the gobs themselves: lumps of its own stuff, thrown out along the floor, slapped flat where they come down and drawn into the ground
  const GOB = 16, gobG = []; const gobGeo = (i) => gobG[i] || (gobG[i] = (() => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const x = p.getX(j), y = p.getY(j), z = p.getZ(j), f = 1 + 0.16 * sin(x * 3.1 + i * 2) * cos(z * 2.7 + i) + 0.12 * sin(y * 4 + i * 3); p.setXYZ(j, x * f, y * f, z * f); } g.computeVertexNormals(); return g; })());
  const hh = (i, k) => { const v = sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  const gobs = (e, J, k) => {
    if (k > 0.78) return; const g = MV.on(e, 'gobs', J.body.parent, (o) => { for (let i = 0; i < GOB; i++) { const m = new THREE.Mesh(gobGeo(i % 3), e.model.M.skin); m.castShadow = true; o.add(m); } }), sc = e.model.scale || 1;
    g.children.forEach((m, i) => {
      const a = i * 2.39996 + hh(i, 1), T = 0.26 + 0.14 * hh(i, 2), u = Math.min(1, k / T), r = (0.5 + (BR - 0.65) * (0.35 + 0.65 * hh(i, 3))) * u, s = (0.07 + 0.11 * hh(i, 4)) * (k > T ? 1 - ease((k - T - 0.08) / 0.32) : 1), f = k > T ? ease((k - T) / 0.07) : 0, w = 1 + 0.35 * sin(k * 30 + i) * (1 - f);
      m.position.set(sin(a) * r / sc, (0.75 * (1 - u) + 2.4 * (0.5 + 0.5 * hh(i, 5)) * u * (1 - u) + s * 0.4) / sc, cos(a) * r / sc); m.rotation.set(0, a, 0); m.scale.set(s * (1 + 0.9 * f) / sc, Math.max(0.001, s * w * (1 - 0.72 * f)) / sc, s * (1.25 + 0.65 * f) / sc);
    });
  };
  const burst = {
    id: 'burst', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < BR - 0.3 && lvl(toT, 1.6) ? 0.9 : null),
    begin(e, A) { A.p = H.onFloor(e.pos); ring(A, A.p, BR, A.wind, elHex(e.def) || WARN); MV.sound('slimeSwell', e.pos); },
    update(e, A, dt, tgt) {
      if (!A.on) return MV.STAND;
      if (!A.gone) {
        A.gone = true; const hex = e.model.M.skin.color.getHex(); MV.show('slimeBurst', A.p.clone(), BR, hex); MV.sound('slimeBurst', e.pos);
        const el = e.def.el || e.def.elem; if (el === 'fire') FX().fireBurst(A.p.clone(), BR * 0.7, 0xd06a30); else if (el === 'volt' || el === 'shock') G.vfx.nova(A.p.clone(), BR, 0.18, { style: 'emp', dome: false, walls: 1.1 }); else if (el === 'ice' || el === 'frost') G.vfx.nova(A.p.clone(), BR, 0.18, { style: 'ice', dome: false, walls: 1.1 });
        MV.each(tgt, (t) => { if (H.inRing(t, A.p, BR) && E.reaches(e, t)) H.hit(e, t, 0.9, { src: 'aoe', knock: 6, up: 2, from: A.p, shake: 0.4 }); });
      }
      if (A.s > 0.8) MV.end(e);
      return MV.STAND;
    },
    // gathered in and squat, then blown up tight as a bladder, the skin of it shuddering faster and faster; slapped flat over the
    // floor, and drawn together again, wobbling
    pose(e, J, q) {
      const B = J.body.scale; let x, y;
      if (!q.ph) { const g = bump(q.w, 0, 0.22, 0.25, 0.42), s = ease((q.w - 0.25) / 0.7), z = sin(q.gt * (20 + 34 * q.w)) * 0.035 * q.w; x = 1 + 0.2 * g + 0.52 * s + z; y = 1 - 0.3 * g + 0.62 * s - z * 1.3; }
      else { const f = bump(q.k, 0, 0.05, 0.12, 0.42), z = Math.exp(-q.k * 5) * sin(q.k * 26) * 0.22 * c01((q.k - 0.12) * 8); x = 1 + 0.5 * f + z * 0.7; y = 1 - 0.68 * f - z; gobs(e, J, q.k); }
      q.to(B, 'x', x); q.to(B, 'z', x); q.to(B, 'y', Math.max(0.2, y)); if (!q.ph) q.add(J.body.rotation, 'x', 0.03 * q.w * sin(q.gt * 23));
    },
    fx(e, q) { if (q.ph || Math.random() > q.dt * 26 * q.w) return; const a = R(0, TAU), r = e.radius * (1 + 0.45 * q.w), c = rgb(e.model.M.skin.color.getHex()); FX().drops.spawn(e.pos.x + cos(a) * r, e.pos.y + R(0.4, 1.2), e.pos.z + sin(a) * r, cos(a) * 1.2, R(0.4, 1.6), sin(a) * 1.2, 0.5, R(0.012, 0.026), c.r, c.g, c.b, 9.8, 0.3, 0.03); },
  };
  MV.set('slime', [O.bounce, burst]);

  // ------------------------------------------------ the bat: its swoop, and three cries, each a ring of beaten air
  const CRY = { at: [0.02, 0.2, 0.38], v: 19 };
  // (what flies: thin hoops one before the other, widening, as pale as breath. Its shape is asked for by its name: combat.js projMesh)
  const shapes = {}, sg0 = G.GFX && G.GFX.shotGeo;
  if (sg0) G.GFX.shotGeo = (kind) => { const m = shapes[kind]; if (!m) return sg0(kind); return m.g || (m.g = m.make()); };
  MV.shotShape = (kind, make) => { shapes[kind] = { make }; };
  MV.shotShape('sonic', () => {
    const L = [[0.17, 0.2], [0.27, 0.04], [0.36, -0.13]].map(([r, z]) => { const g = new THREE.TorusGeometry(r, 0.004 + r * 0.007, 4, 30); g.scale(1, 1, 3.4); g.translate(0, 0, z); return g; });
    return L.map((g) => ({ g, m: 'silk' }));
  });
  MV.S.sonic = (pos) => G.sfx.make(pos, 0.3, 0.55, (k) => { k.tn({ type: 'square', lp: 6500, f0: k.vr(5200, 0.05), f1: 2300, g: 0.2, a: 0.004, d: 0.085 }); k.tn({ type: 'sawtooth', lp: 3800, f0: k.vr(2650, 0.05), f1: 1250, g: 0.2, a: 0.004, d: 0.1 }); k.nz({ f: [['bandpass', 3600, 1.4, 1500, 0.1]], g: 0.35, a: 0.004, d: 0.12 }); k.tn({ f0: 150, f1: 60, g: 0.45, d: 0.07 }); });
  MV.V.sonic = (p, f) => { const u = H.flat(f.z, -f.x), w = V(0, 1, 0).addScaledVector(f, -f.y).normalize(); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, x = cos(a), y = sin(a), v = 2.4; FX().norm.spawn(p.x, p.y, p.z, (u.x * x + w.x * y) * v + f.x * 4, w.y * y * v + f.y * 4, (u.z * x + w.z * y) * v + f.z * 4, 0.28, 0.07, 0.2, 0.74, 0.74, 0.76, 0.34, 0, 2.5); } };
  const cry = {
    id: 'cry', k: 'n',
    can: (e, t, toT, d) => (d >= 5 && d <= 13 ? 0.6 : null),
    begin(e, A, t) { A.aim = t.eye.clone(); A.i = 0; G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 1.1, 0.7); },
    update(e, A, dt, tgt, toT) {
      if (!A.on) { if (A.t < A.wind * 0.5) A.aim.copy(tgt.eye); else A.lockYaw = true; return MV.STAND; }
      if (A.i < 3 && A.s >= CRY.at[A.i]) { A.i++; const f0 = H.ahead(e), p = V(e.pos.x + f0.x * 0.5, e.pos.y + 0.16, e.pos.z + f0.z * 0.5), f = A.aim.clone().sub(p).normalize(); H.shoot(e, 'sonic', p, f, CRY.v, { dmg: e.dmg * 0.35, radius: 0.32, life: 1.1 }); MV.show('sonic', p, f); MV.sound('sonic', p); }
      if (A.s > 0.72) MV.end(e);
      return MV.STAND;
    },
    // reared up in the air on spread wings, the head drawn back and the chest filled; at each cry the head thrown out and the wings beaten together before it
    pose(e, J, q) {
      const b = J.body; let w = q.ph ? 1 - ease((q.k - 0.5) / 0.22) : ease(q.w * 1.5), c = 0; if (q.ph) for (const t of CRY.at) c = Math.max(c, bump(q.k, t - 0.05, t + 0.015, t + 0.05, t + 0.14));
      const fl = sin(q.gt * 9), f = q.ph ? 0 : ease((q.w - 0.4) / 0.6);
      q.to(b.rotation, 'x', -0.5 + 0.62 * c, w); q.add(b.position, 'z', (-0.1 * f + 0.16 * c) * w); for (const ax of ['x', 'y', 'z']) q.add(b.scale, ax, 0.1 * f * w - 0.05 * c);
      q.add(J.head.rotation, 'x', (0.35 - 0.45 * f + 0.3 * c) * w); q.add(J.head.position, 'z', (-0.05 * f + 0.09 * c) * w);
      for (const g of J.wings) { q.to(g.sh.rotation, 'z', g.s * (0.32 + 0.16 * fl - 0.25 * c), w); q.to(g.sh.rotation, 'y', g.s * (0.25 * f - 0.95 * c), w); q.to(g.tip.rotation, 'z', g.s * (0.18 + 0.12 * fl), w); q.to(g.tip.rotation, 'y', -g.s * 0.6 * c, w); }
    },
  };
  MV.set('bat', [O.swoop, cry]);

  // ------------------------------------------------ the elemental cores: their shot, and what whirls about them let go along the floor
  const WV = { r: 4, T: 0.24 };
  // by element: the wave's own kind (vfx.js nova), its mark, one grain of what gathers (r, g, b, a) and whether it glows
  const EL = { fire: ['fire', 0xd8743a, [1, 0.42, 0.14], 1], water: ['water', 0x6f97a8, [0.5, 0.6, 0.66], 0], ice: ['ice', 0xb4d0de, [0.8, 0.86, 0.92], 0], volt: ['emp', 0xaebfe0, [0.75, 0.85, 1], 1] };
  const elOf = (e) => EL[e.def.el || e.def.auFix] || EL.ice;
  MV.S.coreGather = (pos, el) => G.sfx.make(pos, 1.15, 0.7, (k) => {
    k.nz({ buf: 'pink', f: [['bandpass', 240, 1.5, 1100, 1]], g: 0.6, a: 0.85, d: 0.2 }); k.tn({ f0: 58, f1: 118, g: 0.45, a: 0.8, d: 0.25 });
    if (el === 'volt') for (let i = 0; i < 12; i++) k.nz({ t: k.t + 0.1 + 0.9 * Math.sqrt(i / 12), f: [['highpass', 2600]], g: 0.3, d: 0.014 });
    else if (el === 'ice') for (let i = 0; i < 8; i++) k.nz({ t: k.t + 0.15 + i * 0.1, f: [['bandpass', k.vr(3800, 0.2), 9]], g: 0.3, d: 0.03 });
    else if (el === 'fire') k.nz({ buf: 'brown', f: [['bandpass', 420, 0.8, 900, 1]], g: 0.7, a: 0.7, d: 0.3 });
    else for (let i = 0; i < 7; i++) k.tn({ t: k.t + 0.1 + i * 0.12, f0: k.vr(300, 0.2), f1: 560, g: 0.2, a: 0.005, d: 0.06 });
  });
  MV.S.coreWave = (pos, el) => {
    G.sfx.make(pos, 0.9, 0.95, (k) => { k.tn({ f0: 118, f1: 40, g: 0.8, d: 0.26 }); k.nz({ buf: 'brown', f: [['lowpass', 700, 0.7, 160, 0.4]], g: 1, d: 0.4 }); k.nz({ buf: 'pink', f: [['bandpass', el === 'ice' ? 2600 : el === 'water' ? 800 : 1500, 0.8, 400, 0.4]], g: 0.6, a: 0.02, d: 0.38 }); });
    if (el === 'fire') G.sfx.fire(pos); else if (el === 'ice') G.sfx.ice(pos); else if (el === 'volt') G.sfx.zap(pos); else if (G.sfx.splash) G.sfx.splash(pos, 1);
  };
  // the front of it as it runs out: water standing up in a wall and falling, ice breaking up out of the floor ring by ring, arcs struck
  // along the ground, a roll of flame with the smoke over it
  MV.V.coreWave = (c, r, T, el) => {
    const N = 7, W = G.fx.wallsAt(c, 1.1, r), out = (a, d) => d < W.at(a);   // (none of it past a wall)
    for (let k = 1; k <= N; k++) G.vfx.after(() => {
      const u = k / N, d = r * (1 - (1 - u) * (1 - u)), n = Math.round(4 + d * (el === 'water' ? 9 : 4)), v = r / T * (1 - u * 0.75) * 0.35, a0 = R(0, TAU);
      if (el === 'ice') { if (k % 2) G.vfx.spikes(G.vfx.ringPts(c, d, Math.round(3 + d * 3.2)).filter((p) => out(Math.atan2(p.z - c.z, p.x - c.x), d)), { kind: 'ice', r: 0.34, h: 0.42 + 0.1 * k, n: 2, dur: 0.55, rise: 0.05 }); }
      else if (el === 'volt') for (let i = 0; i < 3; i++) { const a = a0 + i * TAU / 3, b = a + R(-0.5, 0.5); if (out(a, d * 0.45) && out(b, d)) FX().arcBolt(V(c.x + cos(a) * d * 0.45, c.y + R(0.1, 0.5), c.z + sin(a) * d * 0.45), V(c.x + cos(b) * d, c.y + 0.05, c.z + sin(b) * d), { col: 0xc8d8f0, w: 0.06, life: 0.09, branches: 2, minSeg: 0.1 }); }
      for (let i = 0; i < n; i++) {
        const a = a0 + (i + R(-0.4, 0.4)) / n * TAU, x = c.x + cos(a) * d, z = c.z + sin(a) * d, ox = cos(a) * v, oz = sin(a) * v; if (!out(a, d)) continue;
        if (el === 'water') { FX().drops.spawn(x, c.y + 0.1, z, ox + R(-0.6, 0.6), R(2, 4.6), oz + R(-0.6, 0.6), R(0.45, 0.7), R(0.014, 0.032), 0.62, 0.7, 0.74, 9.8, 0.3, R(0.03, 0.07)); if (i % 2) FX().norm.spawn(x, c.y + 0.2, z, ox, R(1.2, 2.4), oz, R(0.4, 0.6), 0.25, R(0.6, 0.9), 0.5, 0.57, 0.6, 0.34, 5, 1.6); }
        else if (el === 'fire') { FX().norm.spawn(x, c.y + 0.5, z, ox * 0.5, R(0.8, 1.6), oz * 0.5, R(0.8, 1.4), 0.4, R(1, 1.6), 0.07, 0.06, 0.055, 0.42, -0.25, 1.6); FX().streak.spawn(x, c.y + 0.2, z, ox + R(-1, 1), R(1.5, 4), oz + R(-1, 1), R(0.4, 0.8), 0.018, 1, 0.55, 0.2, 5, 0.6, 0.05); }
        else if (el === 'volt') FX().streak.spawn(x, c.y + 0.1, z, ox * 1.4 + R(-1, 1), R(1, 3.4), oz * 1.4 + R(-1, 1), R(0.2, 0.45), 0.013, 0.8, 0.88, 1, 9.8, 0.5, 0.04);
        else FX().drops.spawn(x, c.y + 0.2, z, ox + R(-0.8, 0.8), R(1.4, 3.4), oz + R(-0.8, 0.8), R(0.35, 0.6), R(0.008, 0.018), 0.86, 0.9, 0.94, 9.8, 0.4, 0.014);
      }
    }, k / N * T * 1000, true);
  };
  const wave = {
    id: 'wave', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < WV.r - 0.4 && lvl(toT, 1.8) ? 1.0 : null),
    begin(e, A) { A.p = H.onFloor(e.pos); ring(A, A.p, WV.r, A.wind, elOf(e)[1]); MV.sound('coreGather', e.centerPos(), e.def.el || ''); },
    update(e, A, dt, tgt) {
      if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; const q = elOf(e); G.vfx.nova(A.p.clone(), WV.r, WV.T, { style: q[0], dome: false, walls: 1.1, foe: true }); MV.show('coreWave', A.p.clone(), WV.r, WV.T, e.def.el || e.def.auFix || 'ice'); MV.sound('coreWave', e.centerPos(), e.def.el || ''); }
      const n = (A.n = (A.n || 0) + 1);
      if (A.s < WV.T + 0.05) MV.each(tgt, (t) => { const d = Math.hypot(t.pos.x - A.p.x, t.pos.z - A.p.z); if (H.inRing(t, A.p, WV.r, 1.9) && A.s >= G.vfx.novaTime(d, WV.r, WV.T) && E.reaches(e, t) && once(A, t, n)) H.hit(e, t, 0.9, { src: 'aoe', knock: 6, from: A.p, shake: 0.3 }); });
      if (A.s > 0.7) MV.end(e);
      return MV.STAND;
    },
    // closed about itself: the arms crossed before the breast, the head bowed over them, sinking and shuddering; flung open, up and wide
    pose(e, J, q) {
      const w = q.ph ? 1 - ease(q.k / 0.09) : ease(q.w * 1.7), o = q.ph ? bump(q.k, 0, 0.09, 0.3, 0.7) : 0, sh = 0.02 * q.w * sin(q.gt * 41) * w, b = J.body;
      q.add(b.position, 'y', -0.26 * w + 0.2 * o); q.add(b.rotation, 'x', 0.42 * w - 0.12 * o + sh); q.add(b.rotation, 'z', sh); q.add(J.head.rotation, 'x', 0.5 * w - 0.5 * o);
      J.arms.forEach((a, i) => { const s = i ? 1 : -1; q.to(a.sh.rotation, 'x', -1.2, w); q.to(a.sh.rotation, 'z', -s * 0.95, w); q.to(a.sh.rotation, 'x', -0.5, o); q.to(a.sh.rotation, 'z', s * 1.65, o); });
      J.rags.forEach((r, i) => { const a = i / 8 * TAU, th = 0.85 * o - 0.2 * w; q.add(r.rotation, 'x', -th * sin(a)); q.add(r.rotation, 'z', th * cos(a)); }); q.add(b.scale, 'x', -0.1 * w + 0.12 * o); q.add(b.scale, 'z', -0.1 * w + 0.12 * o);
    },
    // (its element drawn in to it off the floor, turning as it comes, thicker and quicker)
    fx(e, q) {
      if (q.ph) return; const el = elOf(e), c = el[2], T = 0.55 - 0.2 * q.w, y1 = e.height * 0.6; let n = q.dt * (24 + 70 * q.w * q.w);
      while (n > 0) { if (Math.random() < n) { const a = R(0, TAU), r = R(1.3, 2.6), x = e.pos.x + cos(a) * r, z = e.pos.z + sin(a) * r, tx = -sin(a) * 1.3, tz = cos(a) * 1.3; (el[3] ? FX().add : FX().norm).spawn(x, e.pos.y + R(0.05, 0.5), z, -cos(a) * r / T + tx, y1 / T * R(0.5, 1), -sin(a) * r / T + tz, T, el[3] ? 0.07 : 0.1, 0.03, c[0], c[1], c[2], 0.85, 0, 0); } n -= 1; }
      if (el === EL.volt && Math.random() < q.dt * 14 * q.w) FX().arcsOn(e.centerPos(), e.radius * 1.4, e.height * 0.8, 1); if (el === EL.fire && Math.random() < q.dt * 16 * q.w) FX().flameLick(e.pos.x + R(-0.4, 0.4), e.pos.y + e.height * R(0.3, 0.7), e.pos.z + R(-0.4, 0.4), 0.9);
      if (el === EL.water && Math.random() < q.dt * 40 * q.w) FX().drops.spawn(e.pos.x + R(-0.5, 0.5), e.pos.y + e.height * R(0.3, 0.8), e.pos.z + R(-0.5, 0.5), R(-1, 1), R(0, 1), R(-1, 1), 0.5, 0.014, 0.5, 0.58, 0.62, 9.8, 0.3, 0.03);
    },
  };
  MV.set('core', [O.orb, wave]);

  // ------------------------------------------------ the wraith: its shot, and itself gone through you
  const PASS = { v: 19, hw: 0.6, past: 3 };
  MV.S.wraithPass = (pos) => G.sfx.make(pos, 0.95, 0.95, (k) => { k.nz({ buf: 'pink', f: [['bandpass', 300, 1.4, 1250, 0.25]], g: 0.9, a: 0.2, d: 0.55 }); k.nz({ f: [['bandpass', 2400, 2, 900, 0.6]], g: 0.2, a: 0.16, d: 0.5 }); k.tn({ type: 'triangle', f0: 230, f1: 96, g: 0.3, a: 0.12, d: 0.6 }); k.tn({ type: 'triangle', f0: 243, f1: 91, g: 0.25, a: 0.12, d: 0.6 }); k.nz({ buf: 'brown', f: [['lowpass', 260]], g: 0.8, a: 0.1, d: 0.5 }); });
  const wisp = (x, y, z, vx, vy, vz, T, s) => FX().norm.spawn(x, y, z, vx, vy, vz, T, s * 0.5, s * 1.5, 0.085, 0.078, 0.092, 0.6, -0.12, 1.4);
  const pass = {
    id: 'pass', k: 'n', melee: true, lockYaw: true,
    can(e, t, toT, d) { if (d < 4 || d > 10 || !lvl(toT, 1.6)) return null; return H.run(H.onFloor(e.pos), dirTo(toT), d) > d - 0.6 ? 0.7 : null; },
    begin(e, A, t, toT, d) { const p = H.onFloor(e.pos), f = dirTo(toT); A.p = p; A.f = f; A.yaw = Math.atan2(f.x, f.z); const L = H.run(p, f, d + PASS.past); A.L = Math.max(d - 0.6, L < d + PASS.past - 0.2 ? L - 0.6 : L); lane(A, p, f, A.L, PASS.hw * 2, A.wind); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 0.85, 0.9); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; MV.sound('wraithPass', e.centerPos()); FX().smoke(e.centerPos(), 8, 0.8, 0x15121a, 0.3, 0.9); }
      const s = along(e.pos, A.p, A.f), left = A.L - s;
      if (A.stop === undefined) {
        sweep(e, A, tgt, s + 0.7, PASS.hw, 2, (t) => { H.hit(e, t, 0.9, { shake: 0.45 }); FX().smoke(t.pos.clone().setY(t.pos.y + 1.2), 8, 0.7, 0x15121a, 0.2, 0.7); });
        if (left < 0.15 || A.s > A.L / PASS.v + 0.5 || (e.hitWallFlag && A.s > 0.08)) A.stop = A.s; else return { x: A.f.x, z: A.f.z, speed: PASS.v * U.clamp(left / 1.8 + 0.12, 0.18, 1) };
      }
      if (A.s - A.stop > 0.4) MV.end(e);
      return MV.STAND;
    },
    // drawn up tall and leaning back, the arms lifted, the hands hanging from them; then laid down along its way, thin and long, the arms
    // and the rags streaming out behind; and gathered upright again out of its own smoke
    pose(e, J, q) {
      const b = J.body;
      if (!q.ph) {
        const w = ease(q.w * 1.5), c = ease((q.w - 0.6) / 0.4), t = 0.02 * w * sin(q.gt * 33);
        q.add(b.position, 'y', 0.24 * w - 0.1 * c); q.add(b.position, 'z', -0.22 * w); q.add(b.rotation, 'x', -0.36 * w + 0.16 * c + t); q.add(J.head.rotation, 'x', 0.34 * w); q.add(b.scale, 'y', 0.1 * w);
        J.arms.forEach((a, i) => { const s = i ? 1 : -1; q.to(a.sh.rotation, 'x', -2.1 - 0.25 * c, w); q.to(a.sh.rotation, 'z', s * (0.75 - 0.2 * c), w); q.to(a.hand.rotation, 'x', 1.2, w); });
        J.rags.forEach((r, i) => q.add(r.rotation, 'x', 0.3 * w * sin(q.gt * 5 + i))); return;
      }
      const g = c01(going(e, q) / PASS.v * 1.3), k = Math.max(g, (1 - ease(q.k / 0.14)) * 0.6 + 0.4 * (q.k < 0.14 ? 1 : 0)), f = ease(q.k / 0.1) * k;
      q.add(b.rotation, 'x', 1.12 * f); q.add(b.position, 'y', -0.12 * f); q.add(b.position, 'z', 0.25 * f); q.add(J.head.rotation, 'x', -0.85 * f); q.add(b.scale, 'y', 0.24 * f); q.add(b.scale, 'x', -0.26 * f); q.add(b.scale, 'z', -0.26 * f);
      J.arms.forEach((a, i) => { const s = i ? 1 : -1; q.to(a.sh.rotation, 'x', lerp(-2.3, 0.45, f), k); q.to(a.sh.rotation, 'z', s * lerp(0.6, 0.16, f), k); });
      J.rags.forEach((r, i) => q.to(r.rotation, 'x', 0.1 + 0.25 * sin(q.gt * 22 + i * 1.7), f));
    },
    fx(e, q) {
      const c = e.centerPos(), h = e.height;
      if (!q.ph) { if (Math.random() < q.dt * 34 * q.w) { const a = R(0, TAU); wisp(c.x + cos(a) * 0.5, e.pos.y + R(0, h * 0.7), c.z + sin(a) * 0.5, -sin(a) * 0.8, R(0.1, 0.7), cos(a) * 0.8, R(0.5, 0.9), 0.4); } return; }
      if (e._mv.gv < 4) return; const f = H.ahead(e); let n = q.dt * 90; while (n > 0) { if (Math.random() < n) wisp(c.x - f.x * R(0, 1) + R(-0.3, 0.3), e.pos.y + R(0.3, h * 0.75), c.z - f.z * R(0, 1) + R(-0.3, 0.3), f.x * R(0, 3), R(-0.1, 0.4), f.z * R(0, 3), R(0.5, 1), 0.55); n -= 1; }
    },
  };
  MV.set('wraith', [O.orb, pass]);

  // ------------------------------------------------ the mushroom: its thrown spores, and the whole cap shaken out about it
  const SP = { r: 3.5, T: 3, tick: 0.2 };
  MV.S.sporeSwell = (pos) => G.sfx.make(pos, 1, 0.65, (k) => { k.nz({ buf: 'pink', f: [['bandpass', 180, 2.2, 520, 0.85]], g: 0.7, a: 0.7, d: 0.2 }); for (let i = 0; i < 7; i++) k.nz({ t: k.t + 0.08 + i * 0.12, f: [['bandpass', k.vr(640, 0.3), 8]], g: 0.4, a: 0.01, d: 0.05 }); });
  MV.S.sporePuff = (pos) => G.sfx.make(pos, 1.3, 1, (k) => { k.tn({ f0: 130, f1: 48, g: 0.7, d: 0.14 }); k.nz({ buf: 'brown', f: [['lowpass', 900, 0.8, 200, 0.4]], g: 1, d: 0.32 }); k.nz({ f: [['bandpass', 2100, 0.7, 3600, 1]], g: 0.24, a: 0.05, d: 1 }); });
  // the cloud: rolled out low from under the cap to the edge of the ring, grains of it hanging in it
  MV.V.sporePuff = (c, r) => {
    const W = G.fx.wallsAt(c, 1.1, r), far = (a) => Math.min(1, W.at(a) / r);
    for (let i = 0; i < 70; i++) { const a = R(0, TAU), v = r * R(0.7, 2.6) * far(a), g = R(0.8, 1.2); FX().norm.spawn(c.x + cos(a) * 0.35, c.y + R(0.4, 1.3), c.z + sin(a) * 0.35, cos(a) * v, R(-0.6, 0.9), sin(a) * v, R(0.9, 1.7), 0.35, R(1.1, 1.8), 0.4 * g, 0.38 * g, 0.22 * g, 0.42, 0.12, 2.6); }
    for (let i = 0; i < 60; i++) { const a = R(0, TAU), v = r * R(0.8, 3) * far(a); FX().norm.spawn(c.x + cos(a) * 0.3, c.y + R(0.6, 1.4), c.z + sin(a) * 0.3, cos(a) * v, R(-0.2, 2), sin(a) * v, R(1.2, 2.4), 0.035, 0.03, 0.62, 0.58, 0.4, 0.9, 0.5, 2.6); }
  };
  const shed = {
    id: 'shed', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < SP.r - 0.3 && lvl(toT, 1.6) ? 0.9 : null),
    begin(e, A) { A.p = H.onFloor(e.pos); ring(A, A.p, SP.r, A.wind, WARN); MV.sound('sporeSwell', e.pos); },
    update(e, A, dt, tgt) {
      if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; MV.show('sporePuff', A.p.clone(), SP.r); MV.sound('sporePuff', e.pos); G.vfx.nova(A.p.clone(), SP.r, 0.2, { style: 'shock', dome: false, ground: 0x6a6236, walls: 1.1 }); }
      if (!A.hit && A.s > 0.1) { A.hit = true; MV.each(tgt, (t) => { if (H.inRing(t, A.p, SP.r, 1.9) && E.reaches(e, t)) H.hit(e, t, 0.6, { src: 'aoe', from: A.p, shake: 0.2 }); }); G.combat.zone(A.p.clone(), SP.r, SP.T, 'poison', e.dmg * SP.tick, { enemy: true, elem: 'poison', tick: 0.5 }); }
      if (A.s > 0.85) MV.end(e);
      return MV.STAND;
    },
    // pulled down into its own foot, the cap drawn in over it and filling, shuddering; thrown up straight with the cap turned out like
    // a skirt, shaken; and settled
    pose(e, J, q) {
      const S = J.stem, C = J.cap.scale;
      if (!q.ph) { const w = ease(q.w * 1.4), f = ease((q.w - 0.35) / 0.65), z = 0.03 * q.w * sin(q.gt * (24 + 26 * q.w)); q.add(S.scale, 'y', -0.34 * w + 0.06 * f); q.add(S.scale, 'x', 0.16 * w + 0.05 * f); q.add(S.scale, 'z', 0.16 * w + 0.05 * f); q.add(C, 'x', -0.14 * w + 0.12 * f + z); q.add(C, 'z', -0.14 * w + 0.12 * f - z); q.add(C, 'y', 0.12 * w + 0.22 * f); q.add(J.cap.rotation, 'x', z * 1.5); q.add(S.rotation, 'z', z); J.roots.forEach((r) => q.add(r.rotation, 'x', -0.4 * w)); return; }
      const o = bump(q.k, 0, 0.07, 0.34, 0.8), d = Math.exp(-q.k * 4) * sin(q.k * 38); q.add(S.scale, 'y', 0.3 * o + 0.08 * d); q.add(S.scale, 'x', -0.12 * o); q.add(S.scale, 'z', -0.12 * o); q.add(C, 'x', 0.24 * o); q.add(C, 'z', 0.24 * o); q.add(C, 'y', -0.14 * o); q.add(J.cap.rotation, 'x', 0.16 * d); q.add(J.cap.rotation, 'z', 0.12 * d);
    },
    fx(e, q) {
      const c = H.at(e.model.J.cap, 0, 0, 0), k = q.ph ? c01(1 - q.k / 0.35) * 3 : q.w; let n = q.dt * 30 * k;
      while (n > 0) { if (Math.random() < n) { const a = R(0, TAU), r = 0.6 * e.model.scale; FX().norm.spawn(c.x + cos(a) * r, c.y - 0.05, c.z + sin(a) * r, cos(a) * 0.3, R(-0.7, -0.1), sin(a) * 0.3, R(0.6, 1.2), 0.03, 0.028, 0.6, 0.56, 0.38, 0.9, 0.3, 1); } n -= 1; }
    },
  };
  MV.set('mushroom', [O.spore, shed]);
})();
