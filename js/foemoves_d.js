'use strict';
// Moves of the common foes of the second rank and of the fields' own (foemoves.js): the gargoyle, the shaman; the fire blower, the angel's
// statue, the stone hand, the prisoner, the ore beetle.
(function () {
  const E = G.enemies, MV = G.FoeMoves, O = MV.OLD, H = MV.H, U = G.U, V = U.V, R = U.rand, sin = Math.sin, bump = MV.bump, ease = MV.ease;
  const FX = () => G.fx, rock = () => G.world.mats.rock, PG = () => G.Props.PG, HB = E._.HB;

  // ------------------------------------------------ things of these moves' own out in the area, on every screen: each { g, step(dt, t) -> false once it is over }
  const live = [], up0 = G.vfx.update, clr0 = G.vfx.clear;
  const done = (o) => { o.g.visible = false; o.on = false; if (o.g.parent) o.g.parent.remove(o.g); };
  G.vfx.update = function (dt) { up0.apply(this, arguments); for (let i = live.length - 1; i >= 0; i--) { const o = live[i]; o.t += dt; if (!o.step(dt, o.t)) { live.splice(i, 1); done(o); } } };
  G.vfx.clear = function () { clr0.apply(this, arguments); for (const o of live) done(o); live.length = 0; };
  const pool = {};
  // one of a kind (make() builds its group), out for as long as step says
  const out = (kind, make, step) => { const L = pool[kind] || (pool[kind] = []); let o = L.find((x) => !x.on); if (!o) { o = { g: make(), on: false }; L.push(o); } o.on = true; o.t = 0; o.step = step; o.om = null; o.g.visible = true; G.scene.add(o.g); live.push(o); return o; };

  // ------------------------------------------------ the limbs of the bodies of fieldbody_*.js (their own reach and step), laid over what they do: k how far
  const dO = () => new THREE.Object3D(), dA = { sh: dO(), el: dO(), hand: dO() }, dL = { hip: dO(), kn: dO(), an: dO() }, pole = V(), T1 = V(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion();
  const lay = (q, o, d, k) => { for (const ax of ['x', 'y', 'z']) q.to(o.rotation, ax, o.rotation[ax] + U.wrapAngle(d.rotation[ax] - o.rotation[ax]), k); };
  // the hand of A to (x, y, z) in the spine's space, the elbow out toward (px, py, pz)
  const arm = (q, A, P, x, y, z, px, py, pz, tw, k) => { if (k <= 0) return; for (const n of ['sh', 'el', 'hand']) dA[n].rotation.order = A[n].rotation.order; dA.sh.position.copy(A.sh.position); HB.reach(dA, P, x, y, z, pole.set(px, py, pz), null, tw || 0); lay(q, A.sh, dA.sh, k); lay(q, A.el, dA.el, k); lay(q, A.hand, dA.hand, k); };
  const foot = (q, L, P, hy, fz, fy, pitch, fx, k) => { if (k <= 0) return; HB.step(dL, P, hy, fz, fy, pitch, fx); lay(q, L.hip, dL.hip, k); lay(q, L.kn, dL.kn, k); lay(q, L.an, dL.an, k); };
  // a thing hung on a joint: turned so that it hangs straight down, whatever the joint does (k: how much)
  const hang = (g, k) => { g.parent.updateWorldMatrix(true, false); g.parent.getWorldQuaternion(QA).invert(); g.quaternion.identity().slerp(QA, k); };
  // a flyer brought to a height of its own (over the floor y) for as long as the move lasts: its own is given back at the end, however it ends
  const bring = (e, A, y, over) => { if (A.alt0 === undefined) { A.alt0 = e.alt; A.e = e; } e.alt = over; e.climb = 0; e.pos.y = y + over; };
  const letGo = (A) => { if (A.alt0 !== undefined) { A.e.alt = A.alt0; A.alt0 = undefined; } };

  // ------------------------------------------------ the gargoyle: a stone thrown; turned to stone, dropped to the floor, and burst out of it: splinters eight ways
  const PT = { W: 1.5, n: 8, L: 15, mark: 0.45 };
  const CRUST = [['body', 0, 0.28, 0.24, 0.26, 0.4], ['body', -0.24, 0.3, 0.1, 0.22, 1.3], ['body', 0.24, 0.27, 0.12, 0.23, 2.1], ['body', 0, 0.02, 0.2, 0.24, 2.9], ['body', 0, 0.3, -0.22, 0.28, 0.9], ['head', 0, 0.1, -0.02, 0.17, 1.7], ['body', -0.2, -0.05, 0.12, 0.2, 0.2], ['body', 0.2, -0.04, 0.08, 0.2, 3.3]];
  MV.S.petrify = (pos, n) => G.sfx.make(pos, 1.5, n === 1 ? 1 : 0.85, (k) => {
    if (n === 1) { k.nz({ buf: 'brown', f: [['lowpass', 420]], g: 1, a: 0.002, d: 0.4 }); k.tn({ f0: 96, f1: 38, g: 0.8, a: 0.002, d: 0.4 }); for (let i = 0; i < 6; i++) k.nz({ t: k.t + 0.03 + i * 0.05, f: [['bandpass', k.vr(1300, 0.5), 3]], g: 0.35, d: 0.05 }); return; }   // (it lands)
    for (let i = 0; i < 11; i++) k.nz({ t: k.t + i * 0.055 + Math.random() * 0.02, f: [['bandpass', k.vr(700 + i * 60, 0.3), 2.4]], g: 0.3 + 0.03 * i, a: 0.004, d: 0.06 }); k.nz({ buf: 'brown', f: [['bandpass', 200, 1.2, 420, 0.7]], g: 0.7, a: 0.1, d: 0.6 });   // (stone creeping over it)
  });
  MV.S.burst = (pos) => G.sfx.make(pos, 1.1, 1, (k) => { k.nz({ f: [['bandpass', 900, 0.7, 260, 0.3]], g: 1, a: 0.001, d: 0.3 }); k.nz({ buf: 'brown', f: [['lowpass', 320]], g: 1, a: 0.001, d: 0.5 }); k.tn({ f0: 150, f1: 44, g: 0.7, a: 0.001, d: 0.35 }); for (let i = 0; i < 9; i++) k.nz({ t: k.t + 0.06 + i * 0.06 * Math.random() * 1.6, f: [['bandpass', k.vr(1900, 0.5), 4]], g: 0.3, d: 0.04 }); });
  MV.V.burst = (p) => { FX().debris(p, rock(), 14, 0.2, 6); FX().dust(p, V(0, 0.6, 0), 0x8a857c, 16); FX().ring(p.clone().setY(p.y - 0.8), 3, 0x8a857c, 0.35); };
  const petrify = {
    id: 'petrify', k: 'b', lockYaw: true, stop: letGo,
    mul: (e, ph) => (ph ? 1 : 0.3),
    can(e, t, toT, d) { if (d > 13.5) return null; const f = H.floor(e.pos.x, e.pos.y, e.pos.z); return f != null && e.pos.y - f < 8 && Math.abs(t.pos.y - f) < 1.6 && H.walk(e.pos.x, e.pos.z, f) ? PT.W : null; },
    begin(e, A) { A.f = H.onFloor(e.pos); A.vy = 0; A.y = e.pos.y; MV.sound('petrify', e.centerPos(), 0); },
    update(e, A, dt, tgt, toT, d, inWind) {
      e.vel.set(0, 0, 0);
      const low = 0.36; if (A.t > 0.18) { A.vy += 26 * dt; A.y = Math.max(A.f.y + low, A.y - A.vy * dt); }
      if (!A.free) bring(e, A, A.f.y, A.y - A.f.y);
      if (!A.down && A.y <= A.f.y + low + 0.01) { A.down = true; MV.sound('petrify', e.pos, 1); FX().dust(A.f, V(0, 0.4, 0), 0x8a857c, 12); FX().ring(A.f, 1.8, 0x8a857c, 0.3); }
      if (!A.dirs && A.t > PT.mark) { const a0 = H.flat(tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z); A.dirs = []; for (let i = 0; i < PT.n; i++) { const v = H.turn(a0, i * Math.PI * 2 / PT.n), L = H.reach(A.f, v, PT.L, 0.8); A.dirs.push(v); if (L > 1.2) H.lane(A, A.f.clone().addScaledVector(v, 0.7), A.f.clone().addScaledVector(v, L), 0.7, PT.W - PT.mark + 0.12, 0xd07a40); } }
      if (A.on && !A.shot) {
        A.shot = true; const c = A.f.clone().setY(A.f.y + 0.95); MV.sound('burst', c); MV.show('burst', c);
        for (const v of A.dirs) H.shoot(e, 'rock', c.clone().addScaledVector(v, 0.5), v, 15, { dmg: e.dmg * 0.7, radius: 0.26, grav: 1.6, life: (PT.L - 0.5) / 15 });
      }
      if (A.on && !A.free && A.s > 0.35) { A.free = true; letGo(A); }
      if (A.on && A.s > 0.6) { letGo(A); MV.end(e); }
      return MV.STAND;
    },
    // the wings close about it, its head goes down between them, and it drops like the stone it is; then everything is flung open
    pose(e, J, q) {
      const k = q.ph ? 1 - ease(q.k / 0.09) : ease(q.w * 5), o = q.ph ? bump(q.k, 0, 0.09, 0.28, 0.6) : 0, tr = q.ph ? 0 : 0.02 * ease((q.w - 0.75) * 4) * sin(q.gt * 60);
      for (const w of J.wings) {
        const s = w.s; q.to(w.sh.rotation, 'x', -1.42, k); q.to(w.sh.rotation, 'y', 0, k); q.to(w.sh.rotation, 'z', -s * 1.02 + tr, k); q.to(w.tip.rotation, 'x', 0, k); q.to(w.tip.rotation, 'y', 0, k); q.to(w.tip.rotation, 'z', -s * 1.35, k);
        q.to(w.sh.rotation, 'z', s * 0.85, o); q.to(w.sh.rotation, 'y', s * 0.35, o); q.to(w.tip.rotation, 'z', s * 0.4, o);
      }
      const b = J.body; q.to(b.rotation, 'x', 0.3, k); q.to(b.rotation, 'y', 0, k); q.to(b.rotation, 'z', tr, k); q.to(J.head.rotation, 'x', 0.75, k); q.to(J.head.rotation, 'y', 0, k); q.to(J.head.rotation, 'z', 0, k);
      q.to(b.rotation, 'x', -0.4, o); q.to(J.head.rotation, 'x', -0.7, o);
    },
    fx(e, q) {
      if (q.ph) return; const J = e.model.J, n = CRUST.length;
      CRUST.forEach(([j, x, y, z, sz, r], i) => { const u = ease(q.w * 5.5 - i * 0.28); if (u <= 0) return; const g = MV.on(e, 'crust' + i, J[j], (o) => { E._.mesh(o, PG().dode, rock(), sz, sz * 0.8, sz * 0.55, 0, 0, 0, r, r * 1.7, r * 0.6); }); g.position.set(x, y, z); g.scale.setScalar(0.2 + 0.8 * u); });
      if (Math.random() < q.dt * (q.w < 0.3 ? 40 : 6 + 30 * ease((q.w - 0.7) * 3.4))) { const c = e.centerPos(); FX().norm.spawn(c.x + R(-0.5, 0.5), c.y + R(-0.3, 0.5), c.z + R(-0.5, 0.5), R(-0.3, 0.3), 0, R(-0.3, 0.3), 0.7, 0.05, 0.03, 0.4, 0.38, 0.35, 1, 8, 0.3); }
      if (q.w > 0.72) { const s = e._mv; if (!(s.sndT > q.gt)) { s.sndT = q.gt + 0.16; G.sfx.make(e.pos, 0.2, 0.5, (k) => { k.nz({ f: [['bandpass', k.vr(1500, 0.3), 5]], g: 0.7, d: 0.05 }); }); } }
    },
  };
  MV.set('gargoyle', [O.rockthrow, petrify]);

  // ------------------------------------------------ the shaman: it mends and wards whoever needs it, throws its curse, and leads a rite over all of them
  const RT = 15, PALE = [0.62, 0.68, 0.66];
  const kin = (e) => E.list.filter((o) => o !== e && o.alive && !o.dying && !o.boss && !o.ally && o.state !== 'spawn' && o.pos.distanceTo(e.pos) <= RT);
  const mend = Object.assign({}, O.support, { id: 'mend', can: (e) => (E.list.some((o) => o !== e && o.alive && !o.boss && o.pos.distanceTo(e.pos) <= RT && o.hp / o.maxHp - (o.shield > 0 ? 0.3 : 0) < 1) ? 0.8 : null) });
  const curse = Object.assign({}, O.orb, { id: 'curse', can: (e, t, toT, d) => (d < e.def.range ? 0.8 : null) });
  // (motes about a body, going up)
  const motes = (e, dt, k) => { if (Math.random() < dt * k) { const a = R(0, 6.283), r = e.radius * R(1.25, 1.7) + 0.12; FX().add.spawn(e.pos.x + Math.cos(a) * r, e.pos.y + R(0.05, 0.6) * e.height, e.pos.z + Math.sin(a) * r, 0, R(0.35, 0.8), 0, R(0.8, 1.3), 0.06, 0.02, PALE[0] * 1.2, PALE[1] * 1.2, PALE[2] * 1.2, 0.9, 0, 0); } };
  MV.S.rite = (pos) => G.sfx.make(pos, 1.8, 0.95, (k) => { for (const f of [98, 147, 196.5]) k.tn({ type: 'sawtooth', lp: 520, f0: f, f1: f * 0.94, g: 0.24, a: 0.04, d: 1.3 }); k.nz({ buf: 'brown', f: [['lowpass', 260]], g: 0.9, a: 0.003, d: 0.4 }); k.nz({ t: k.t + 0.02, f: [['bandpass', 1700, 1.2, 600, 0.9]], g: 0.2, a: 0.05, d: 0.9 }); });
  MV.B.rite = {
    T: 10, cd: 0.8,
    on(e, real, b) { if (real) { MV.shield(e, e.maxHp * 0.2, b); FX().bubble(e.centerPos(), e.radius * 1.6, 0xb8c8c4); } },
    off(e, real, b) { if (real) MV.unshield(e, b); },
    fx(e, dt) { motes(e, dt, 16); },
  };
  const rite = {
    id: 'rite', k: 'u', charge: 4, blind: true, col: 0xa8b4b0, glow: true,
    can: (e) => (kin(e).length ? 1 : null),
    done(e) {
      const p = H.at(e.model.J.staff, 0.045, 1.25, 0.04); MV.sound('rite', e.pos); FX().ring(H.onFloor(e.pos), 5, 0xa8b4b0, 0.6);
      // (one that has no moves of its own to keep count by is only warded)
      for (const o of kin(e)) { G.vfx.tube(p, o.centerPos(), 0.09, 0x93a49f, 0.55, { alpha: 0.5, speed: 5, core: false }); if (MV.of(o)) MV.buff(o, 'rite'); else { o.maxShield = Math.max(o.maxShield || 0, o.maxHp * 0.2); o.shield = Math.max(o.shield || 0, o.maxHp * 0.2); FX().bubble(o.centerPos(), o.radius * 1.6, 0xb8c8c4); } }
    },
    update(e, A) { if (A.on && A.s > 0.5) MV.end(e, 0.8); return MV.STAND; },
    // the staff held up high in one hand, the other spread beside it, the whole of it swaying from foot to foot; then the staff's end comes down on the floor
    pose(e, J, q) {
      const k = q.ph ? 1 - ease(q.k / 0.14) : ease(q.w * 5), o = q.ph ? bump(q.k, 0.02, 0.14, 0.3, 0.5) : 0, a = q.gt * 2.6, T = J.torso, up = q.w;
      q.to(T.rotation, 'x', -0.14 - 0.1 * up, k); q.to(T.rotation, 'z', 0.13 * sin(a), k); q.to(T.rotation, 'y', 0.16 * sin(a * 0.5), k); q.to(J.head.rotation, 'x', -0.4, k); q.to(J.head.rotation, 'y', 0, k); q.to(J.head.rotation, 'z', -0.12 * sin(a), k); q.add(T.position, 'y', 0.03 * Math.abs(sin(a)) * k);
      const L = J.arms[1], F = J.arms[0]; q.to(L.sh.rotation, 'x', -2.5 - 0.12 * sin(a * 2), k); q.to(L.sh.rotation, 'z', 0.12, k); q.to(J.staff.rotation, 'x', 2.45 + 0.12 * sin(a * 2) + 0.1, k); q.to(F.sh.rotation, 'x', -2.2 + 0.14 * sin(a * 2), k); q.to(F.sh.rotation, 'z', -0.55, k);
      q.to(T.rotation, 'x', 0.34, o); q.to(J.head.rotation, 'x', -0.15, o); q.to(L.sh.rotation, 'x', -1.05, o); q.to(J.staff.rotation, 'x', 0.75, o); q.add(J.staff.position, 'y', -0.1 * o); q.to(F.sh.rotation, 'x', -0.9, o); q.to(F.sh.rotation, 'z', -1.1, o);
    },
    fx(e, q) {
      if (q.ph) return; const p = H.at(e.model.J.staff, 0.045, 1.28, 0.04), s = e._mv;
      let n = q.dt * (16 + 54 * q.w); while (n > 0) {
        if (Math.random() < n) { const a = R(0, 6.283), b = R(-0.7, 0.9), r = R(0.6, 1.3), T = R(0.5, 0.8), c = Math.cos(b); const x = Math.cos(a) * c * r, y = sin(b) * r, z = sin(a) * c * r; FX().add.spawn(p.x + x, p.y + y, p.z + z, -x / T, -y / T, -z / T, T, 0.03, 0.055 + 0.03 * q.w, PALE[0] * 1.3, PALE[1] * 1.3, PALE[2] * 1.3, 0.9, 0, 0); }
        n -= 1;
      }
      if (Math.random() < q.dt * 24) FX().add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.3, 0.12 + 0.3 * q.w, 0.08, PALE[0] * 0.7, PALE[1] * 0.7, PALE[2] * 0.7, 0.55, 0, 0);
      if (!(s.sndT > q.gt)) { s.sndT = q.gt + 1.2; const v = 0.35 + 0.4 * q.w, f = 98 * (1 + 0.12 * Math.floor(q.w * 3)); G.sfx.make(e.pos, 1.5, v, (k) => { for (const m of [1, 1.5, 2.01]) k.tn({ type: 'sawtooth', lp: 380, f0: f * m, f1: f * m * 0.97, g: 0.22, a: 0.3, d: 1.0 }); k.nz({ f: [['bandpass', 640, 5, 820, 1.0]], g: 0.2, a: 0.3, d: 0.9 }); }); }
    },
  };
  MV.set('shaman', [mend, curse, rite]);

  // ------------------------------------------------ the fire blower: its breath of fire, and a cask of oil off its back, a burning rag in its bung
  const CK = { r: 2.5, W: 0.9 };
  let IRON = null; const caskMat = () => IRON || (IRON = new THREE.MeshStandardMaterial({ color: 0x4e4038, metalness: 0.65, roughness: 0.7, map: G.Tex.tex.metal.map, normalMap: G.Tex.tex.metal.normalMap }));
  let RAG = null; const ragMat = () => RAG || (RAG = new THREE.MeshStandardMaterial({ color: 0x6a5a44, roughness: 1 }));
  const cask = () => {
    const g = new THREE.Group(), P = PG(), m = (geo, mt, sx, sy, sz, x, y, z, rx) => E._.mesh(g, geo, mt, sx, sy, sz, x, y, z, rx);
    m(P.cyl, caskMat(), 0.15, 0.36, 0.15, 0, 0, 0); for (const y of [-0.17, -0.06, 0.06, 0.17]) m(P.torus, caskMat(), 0.153, 0.153, 0.1, 0, y, 0, Math.PI / 2); m(P.cyl8, caskMat(), 0.045, 0.08, 0.045, 0.05, 0.21, 0); m(P.cone, ragMat(), 0.03, 0.12, 0.03, 0.05, 0.29, 0);
    return g;
  };
  MV.WARM.push(() => cask());
  const wick = (g, dt, far) => { if (Math.random() < dt * 34) { const p = H.at(g, 0.05, 0.36, 0); FX().flameLick(p.x, p.y, p.z, R(0.35, 0.6)); if (far && Math.random() < 0.5) FX().norm.spawn(p.x, p.y, p.z, 0, 0.6, 0, 0.7, 0.08, 0.3, 0.08, 0.07, 0.065, 0.5, -0.3, 1); } };
  MV.S.cask = (pos) => G.sfx.make(pos, 0.7, 0.8, (k) => { k.nz({ f: [['bandpass', 520, 1.2, 1100, 0.22]], g: 0.7, a: 0.05, d: 0.24 }); for (const f of [310, 512, 866]) k.tn({ f0: f, f1: f * 0.98, g: 0.13, a: 0.002, d: 0.28 }); });
  MV.V.cask = (a, b, T) => { const h = 1.1 + a.distanceTo(b) * 0.09, w = R(0, 6.283); out('cask', cask, function (dt, t) { const u = Math.min(1, t / T), g = this.g; g.position.lerpVectors(a, b, u); g.position.y += 4 * h * u * (1 - u); g.rotation.set(t * 9, w, t * 3); wick(g, dt, true); return u < 1; }); };
  MV.S.caskBoom = (pos) => { G.sfx.explosion(pos, 0.7); G.sfx.fire(pos, true); };
  const oil = {
    id: 'cask', k: 'b', away: (A) => !!A.gone,
    can(e, t, toT, d) { if (d < 9 || d > 16) return null; const f = H.floor(t.pos.x, t.pos.y, t.pos.z); if (f == null || t.pos.y - f > 1.5) return null; const a = e.centerPos(), b = V(t.pos.x, f + 1.2, t.pos.z), m = a.clone().lerp(b, 0.5); m.y += 2.4; return H.sees(a, m) && H.sees(m, b) ? CK.W : null; },
    begin(e, A, t, toT, d) { A.c = H.onFloor(t.pos); A.T = 0.5 + d * 0.022; H.ring(A, A.c, CK.r, CK.W + A.T, 0xff7a30); G.sfx.monster(e.pos, e.def.sound, e.def.pitch, 0.8); },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (inWind) e.yaw += U.wrapAngle(Math.atan2(A.c.x - e.pos.x, A.c.z - e.pos.z) - e.yaw) * Math.min(1, dt * 8);
      if (A.on && !A.gone && A.s > 0.07) { A.gone = true; A.t0 = A.s; const p = H.at(e.model.J.arms[0].hand, 0, 0, 0.1); A.o = p.clone(); MV.show('cask', p, A.c.clone().setY(A.c.y + 0.15), A.T - 0.07); MV.sound('cask', p); }
      const S = A.S || (A.S = {}), on = (t, c) => H.hit(e, t, 3, { src: 'explosion', from: c, knock: 6, up: 3, shake: 0.7 });
      if (A.gone && !A.hit && A.s < A.T) { const u = (A.s - A.t0) / (A.T - 0.07), b = V(A.c.x, A.c.y + 0.15, A.c.z); if (u > 0.5 && u < 1) { const p = A.o.clone().lerp(b, u), y = p.y + 4 * (1.1 + A.o.distanceTo(b) * 0.09) * u * (1 - u); E.downOn(e, tgt, S, p.setY(A.c.y), 0.8, y, { up: 2.2, arc: true, each: MV.each }, (t) => on(t, A.c)); } }
      if (A.gone && !A.hit && A.s >= A.T) {
        A.hit = true; const c = A.c, p = c.clone().setY(c.y + 0.4); FX().explosion(p, CK.r, 0xff8a3a); MV.sound('caskBoom', p); FX().fireBurst(p, 1.3, 0xff8a3a);
        MV.each(tgt, (t) => { if (H.inRing(t, c, CK.r, 2.2) && E.openAt(c, t) && MV.once(S, t)) on(t, c); });
      }
      if (A.hit) MV.end(e);
      return MV.STAND;
    },
    // the cask swung up off its back and over the shoulder, its weight carrying it round; flung, the arm coming right down across it
    pose(e, J, q) {
      const g0 = q.ph ? 1 : ease(q.w * 2.4), w = q.ph ? 1 : ease((q.w - 0.25) * 1.6), k = q.ph ? ease(q.k / 0.13) : 0, b = q.ph ? 1 - ease((q.k - 0.3) / 0.35) : 1, a = J.arms[0], c = J.arms[1];
      q.add(J.spine.rotation, 'y', (-0.75 * w + 1.45 * k) * b); q.add(J.spine.rotation, 'x', (-0.24 * w + 0.62 * k) * b); q.add(J.head.rotation, 'y', (0.6 * w - 1.05 * k) * b); q.add(J.head.rotation, 'x', (0.12 * w - 0.45 * k) * b);
      q.to(a.sh.rotation, 'x', -0.5 - 2.3 * w + 1.75 * k, g0 * b); q.to(a.sh.rotation, 'z', -0.35 + 0.5 * k, g0 * b); q.to(a.el.rotation, 'x', -1.55 + 0.35 * w + 0.95 * k, g0 * b); q.to(c.sh.rotation, 'x', -0.75, w * b); q.to(c.sh.rotation, 'z', 0.35, w * b);
      const l = J.L; q.add(l[0].hip.rotation, 'x', (0.12 * w + 0.28 * k) * b); q.add(l[0].kn.rotation, 'x', (0.25 * w - 0.05 * k) * b); q.add(l[1].hip.rotation, 'x', (-0.2 * w - 0.35 * k) * b); q.add(l[1].kn.rotation, 'x', (0.12 * w + 0.4 * k) * b); q.add(J.hips.position, 'y', (-0.03 * w - 0.07 * k) * b);
    },
    fx(e, q) {
      if (q.ph && q.k > 0.07) return; if (!q.ph && q.w < 0.16) return;
      const g = MV.on(e, 'cask', e.model.J.arms[0].hand, (o) => { o.add(cask()); o.children[0].position.set(0, -0.06, 0.13); o.children[0].rotation.set(0.25, 0, 0.2); }); g.scale.setScalar(q.ph ? 1 : 0.5 + 0.5 * ease((q.w - 0.16) * 9)); if (q.w > 0.4) wick(g.children[0], q.dt);
    },
  };
  // (its breath, an older attack: fieldfoes.js K.flame. Here the body's part of it - the pipe brought down off the shoulder to the hip and levelled as it
  // draws, leaning back from it; then its weight behind it, the pipe shaking in its hands - and the pilot flame at the pipe's mouth)
  const breath = {
    own: false,
    pose(e, J, q) {
      const g = q.ph ? 1 : ease(q.w * 2.3), d = q.ph ? 1 - ease(q.k / 0.12) : ease((q.w - 0.12) * 1.5), o = q.ph ? ease(q.k / 0.1) : 0, sh = o * sin(q.gt * 51) * 0.012, a = J.arms[1], c = J.arms[0], l = J.L;
      q.to(J.spine.rotation, 'x', 0.1 - 0.24 * d + 0.2 * o + sh, g); q.add(J.spine.rotation, 'y', (0.1 + 0.1 * d) * g); q.to(J.head.rotation, 'y', -0.1, g); q.add(J.head.rotation, 'x', 0.16 * d - 0.12 * o);
      q.to(a.sh.rotation, 'x', -0.42 + 0.3 * d - 0.14 * o, g); q.to(a.sh.rotation, 'z', -0.12, g); q.to(a.el.rotation, 'x', -1.12 - 0.2 * d + 0.08 * o, g);
      q.to(c.sh.rotation, 'x', -0.95 + 0.12 * d, g); q.to(c.sh.rotation, 'z', 0.62, g); q.to(c.el.rotation, 'x', -0.62, g);
      q.to(J.nozzle.rotation, 'x', 0.03 + 0.1 * d + sh - J.spine.rotation.x - a.sh.rotation.x - a.el.rotation.x, g); q.to(J.nozzle.rotation, 'y', -0.1 - 0.1 * d + 0.7 * sh, g);
      q.add(l[0].hip.rotation, 'x', (-0.3 - 0.12 * o) * g); q.add(l[0].kn.rotation, 'x', (0.26 + 0.16 * o) * g); q.add(l[1].hip.rotation, 'x', (0.22 + 0.1 * o) * g); q.add(l[1].kn.rotation, 'x', 0.16 * g); q.add(J.hips.position, 'y', (-0.045 - 0.02 * o) * g);
    },
    fx(e, q) { if (!q.ph) G.FieldFoes.kindle(e, q.w, q.dt); },
  };
  // (its roar, a quarter of a second of it: first, with the thump of its catching)
  MV.S.blaze = (pos, first) => G.sfx.make(pos, 0.5, 0.85, (k) => {
    k.nz({ buf: 'pink', f: [['lowpass', k.vr(1500, 0.15), 0.6, 760, 0.45]], g: 0.5, a: 0.09, d: 0.4 }); k.nz({ buf: 'brown', f: [['bandpass', k.vr(150, 0.12), 0.9]], g: 0.7, a: 0.1, d: 0.4 });
    for (let i = 0; i < 3; i++) k.nz({ t: k.t + Math.random() * 0.3, f: [['bandpass', k.vr(2600, 0.4), 3]], g: 0.07, a: 0.001, d: 0.018 });
    if (first) { k.nz({ buf: 'brown', f: [['lowpass', 300, 0.8, 90, 0.2]], g: 1, a: 0.012, d: 0.24 }); k.nz({ buf: 'pink', f: [['bandpass', 420, 0.8, 1500, 0.16]], g: 0.5, a: 0.03, d: 0.2 }); }
  });
  MV.set('ff_smith', [MV.old('flame', 'n', breath), oil]);

  // ------------------------------------------------ the angel's statue: its gust, and itself: over you, wings shut, stone again, and down
  const SF = { r: 2.2, W: 0.9, up: 3.3, low: 0.79, G: 95, stay: 1.0 };
  const PA = { L1: 0.44, L2: 0.43, ank: 0.07, T: 0.48, A1: 0.3, A2: 0.26, gripY: 0.09 };
  MV.S.stonefall = (pos, n) => G.sfx.make(pos, 1.2, n ? 1 : 0.7, (k) => {
    if (!n) { k.nz({ buf: 'brown', f: [['bandpass', 240, 1.4, 90, 0.7]], g: 0.8, a: 0.15, d: 0.6 }); for (let i = 0; i < 8; i++) k.nz({ t: k.t + 0.3 + i * 0.06, f: [['bandpass', k.vr(1000, 0.3), 3]], g: 0.3, a: 0.004, d: 0.05 }); return; }
    k.nz({ buf: 'brown', f: [['lowpass', 380]], g: 1, a: 0.001, d: 0.6 }); k.tn({ f0: 110, f1: 32, g: 0.9, a: 0.001, d: 0.55 }); k.nz({ f: [['bandpass', 1100, 0.8, 300, 0.25]], g: 0.8, a: 0.001, d: 0.25 }); for (let i = 0; i < 7; i++) k.nz({ t: k.t + 0.08 + i * 0.07, f: [['bandpass', k.vr(1700, 0.5), 4]], g: 0.25, d: 0.05 });
  });
  MV.V.stonefall = (p) => { FX().debris(p.clone().setY(p.y + 0.2), rock(), 12, 0.2, 5.5); FX().dust(p, V(0, 0.7, 0), 0xa09a90, 16); G.vfx.nova(p, SF.r, 0.14, { style: 'shock', dome: false, ground: 0xa09a90, walls: 1.1 }); };
  const stonefall = {
    id: 'stonefall', k: 'b', stop: letGo,
    can(e, t, toT, d) {
      if (d > 11.5 || Math.abs(toT.y) > 6) return null; const f = H.floor(t.pos.x, t.pos.y, t.pos.z), x = t.pos.x, z = t.pos.z; if (f == null || !H.walk(x, z, f) || !E.airOk(x, z)) return null;
      const top = V(x, f + SF.up + 1.2, z); return H.sees(V(x, f + 0.6, z), top) && H.sees(e.centerPos(), top) && e.flyClear(e.centerPos(), top) ? SF.W : null;
    },
    begin(e, A, t) { A.c = H.onFloor(t.pos); A.y = e.pos.y; A.vy = 0; H.ring(A, A.c, SF.r, SF.W + 0.22, 0xe08a48); G.sfx.monster(e.pos, e.def.sound, e.def.pitch, 0.8); MV.sound('stonefall', e.pos, 0); },
    update(e, A, dt, tgt, toT, d, inWind) {
      const c = A.c, x = c.x - e.pos.x, z = c.z - e.pos.z, l = Math.hypot(x, z), top = c.y + SF.up;
      if (inWind) {
        A.y += (top - A.y) * Math.min(1, dt * 7); bring(e, A, c.y, A.y - c.y); const T = Math.max(0.08, 0.72 - A.t);
        return l > 0.04 ? { x: x / l, z: z / l, speed: Math.min(18, l / T) } : MV.STAND;
      }
      e.vel.set(0, 0, 0);
      if (!A.hit) {
        A.vy += SF.G * dt; A.y = Math.max(c.y + SF.low, A.y - A.vy * dt);
        if (A.y <= c.y + SF.low + 0.001) {
          A.hit = A.s; MV.show('stonefall', c); MV.sound('stonefall', c, 1);
          MV.each(tgt, (t) => { if (H.inRing(t, c, SF.r) && E.openAt(c, t) || E.inFall(t.pos, c, 1.3, { up: 1.7, top: SF.up + 0.6 })) H.hit(e, t, 2.5, { src: 'aoe', from: c, knock: 8, up: 4, shake: 0.9 }); });
        }
      }
      bring(e, A, c.y, A.y - c.y);
      if (A.hit && A.s > A.hit + SF.stay) { letGo(A); MV.end(e); }
      return l > 0.04 && !A.hit ? { x: x / l, z: z / l, speed: Math.min(12, l / 0.05) } : MV.STAND;
    },
    // it gathers itself upright over the place, the hands folded on the breast and the head bowed, the wings shut down its back: a statue. So it stays
    // where it lands, until it shivers and opens them again
    pose(e, J, q) {
      const ls = 0.22 + SF.stay, k = q.ph ? 1 - ease((q.k - ls + 0.18) / 0.3) : ease((q.w - 0.12) * 1.7), sh = q.ph ? 0.03 * bump(q.k, ls - 0.3, ls - 0.15, ls, ls + 0.2) * sin(q.gt * 47) : 0, j = q.ph ? 0.05 * Math.exp(-Math.max(0, q.k - 0.22) * 9) * sin(q.k * 50) * (q.k > 0.22 ? 1 : 0) : 0;
      for (const w of J.wings) { const s = w.s; q.to(w.sh.rotation, 'y', s * (0.72 + sh), k); q.to(w.sh.rotation, 'x', -1.45, k); q.to(w.sh.rotation, 'z', s * (0.6 + sh * 2), k); q.to(w.tip.rotation, 'x', 0.13, k); q.to(w.tip.rotation, 'y', s * 1.95, k); q.to(w.tip.rotation, 'z', 0, k); }
      q.to(J.body.rotation, 'x', 0.02 + j, k); q.to(J.body.rotation, 'y', 0, k); q.to(J.body.rotation, 'z', j * 0.6 + sh, k); q.to(J.body.position, 'y', -0.02, k); q.to(J.spine.rotation, 'x', 0.05, k); q.to(J.spine.rotation, 'y', 0, k); q.to(J.head.rotation, 'x', 0.5, k); q.to(J.head.rotation, 'y', 0, k); q.to(J.head.rotation, 'z', 0, k);
      J.arms.forEach((a) => arm(q, a, PA, a.s * 0.022, PA.T * 0.74, 0.2, a.s, -0.75, 0.05, a.s * 1.5, k));
      J.L.forEach((l, i) => { q.to(l.hip.rotation, 'x', i ? -0.06 : 0.03, k); q.to(l.hip.rotation, 'z', 0, k); q.to(l.kn.rotation, 'x', 0.05, k); q.to(l.an.rotation, 'x', 0.0, k); });
    },
    fx(e, q) { if (q.ph ? q.k < 0.2 : q.w > 0.45) { if (Math.random() < q.dt * 40) { const c = e.centerPos(); FX().norm.spawn(c.x + R(-0.4, 0.4), c.y + R(-0.3, 0.6), c.z + R(-0.4, 0.4), 0, q.ph ? 1 : 0, 0, 0.8, 0.05, 0.03, 0.6, 0.57, 0.52, 1, 7, 0.3); } } },
  };
  MV.set('ff_cloudguard', [MV.old('gust'), stonefall]);

  // ------------------------------------------------ the stone hand: its quake, and hands of the floor's own stone that come up after you, one, two, three
  const HD = { r: 1.6, W: 0.8, gap: 0.5, n: 3, down: 0.15 };
  const PSK = { L1: 0.48, L2: 0.47, ank: 0.072, T: 0.52, A1: 0.34, A2: 0.3, gripY: 0.1 };
  const FG = [[-0.95, 1.05], [-0.33, 1.2], [0.3, 1.22], [0.92, 1.08], [2.85, 0.92]];
  // (its stone is paler than the floor round it: seen at a glance in the dark)
  let HSTONE = null; const handStone = () => HSTONE || (HSTONE = new THREE.MeshStandardMaterial({ color: 0xa8a49c, roughness: 0.92, map: G.Tex.tex.rock.map, normalMap: G.Tex.tex.rock.normalMap }));
  const stoneHand = () => {
    const g = new THREE.Group(), m = handStone(), P = PG(); g.userData.f = [];
    E._.mesh(g, P.dode, m, 0.62, 0.3, 0.6, 0, -0.08, 0, 0.2, 0.5, 0); E._.mesh(g, P.dode, m, 0.34, 0.26, 0.34, 0.2, 0.02, -0.22, 0.9, 0.2, 0.4);
    for (const [a, l] of FG) {
      const r = new THREE.Group(), b = new THREE.Group(), t = new THREE.Group(), th = l < 1 ? 1.15 : 1; r.rotation.y = a; b.position.set(0, -0.05, 0.5); t.position.y = l * 0.52; r.add(b); b.add(t); g.add(r);
      E._.mesh(b, P.oct, m, 0.125 * th, l * 0.4, 0.115 * th, 0, l * 0.24, 0); E._.mesh(b, P.dode, m, 0.125 * th, 0.11, 0.12 * th, 0, l * 0.52, 0, a, 0.4, 0); E._.mesh(t, P.oct, m, 0.1 * th, l * 0.27, 0.095 * th, 0, l * 0.16, 0); E._.mesh(t, P.cone, m, 0.095 * th, l * 0.26, 0.085 * th, 0, l * 0.42, 0); g.userData.f.push({ b, t });
    }
    return g;
  };
  MV.WARM.push(() => stoneHand());
  MV.V.omenOff = (c) => { for (const o of live) if (o.om && o.om.distanceTo(c) < 0.05) o.step = () => false; };
  MV.V.omen = (c, T) => { const o1 = out('none', () => new THREE.Group(), function (dt, t) { const k = t / T; if (Math.random() < dt * (12 + 34 * k)) { const a = R(0, 6.283), r = Math.sqrt(Math.random()) * HD.r * 0.85, x = c.x + Math.cos(a) * r, z = c.z + sin(a) * r; FX().norm.spawn(x, c.y + 0.05, z, R(-0.3, 0.3), R(1, 1.6 + 1.4 * k), R(-0.3, 0.3), 0.5, R(0.03, 0.075), 0.03, 0.33, 0.32, 0.31, 1, 9, 0.2); if (Math.random() < 0.3) FX().dust(V(x, c.y + 0.05, z), V(0, 0.5, 0), 0x6a665e, 1); } return t < T; }); o1.om = c.clone(); };
  MV.V.grab = (c, yaw) => {
    const o = out('hand', stoneHand, function (dt, t) {
      const up = ease(t / 0.09), cl = ease((t - 0.05) / 0.17), dn = ease((t - 0.52) / 0.3), g = this.g; g.position.set(c.x, c.y - 1.5 * (1 - up) - 1.6 * dn, c.z);
      for (const { b, t: tp } of g.userData.f) { b.rotation.x = 0.6 - 0.75 * cl; tp.rotation.x = -0.1 - 0.95 * cl; }
      if (dn > 0 && dn < 1 && Math.random() < dt * 30) FX().dust(V(c.x + R(-0.6, 0.6), c.y + 0.05, c.z + R(-0.6, 0.6)), V(0, 0.3, 0), 0x6a665e, 1); return dn < 1;
    });
    o.g.rotation.y = yaw; o.g.traverse((x) => { if (x.isMesh) x.castShadow = true; });
    FX().debris(c.clone().setY(c.y + 0.2), rock(), 8, 0.16, 5); FX().dust(c, V(0, 0.8, 0), 0x6a665e, 10); FX().ring(c, HD.r, 0x6a665e, 0.25);
  };
  MV.S.grab = (pos, n) => G.sfx.make(pos, 0.9, n ? 1 : 0.6, (k) => {
    if (!n) { k.nz({ buf: 'brown', f: [['bandpass', 130, 1.4, 210, 0.7]], g: 1, a: 0.2, d: 0.55 }); for (let i = 0; i < 7; i++) k.nz({ t: k.t + 0.1 + i * 0.09, f: [['bandpass', k.vr(1100, 0.4), 4]], g: 0.16 + 0.03 * i, d: 0.04 }); return; }
    k.nz({ buf: 'brown', f: [['lowpass', 480]], g: 1, a: 0.001, d: 0.35 }); k.tn({ f0: 125, f1: 45, g: 0.7, a: 0.001, d: 0.3 }); k.nz({ t: k.t + 0.05, f: [['bandpass', 700, 1.6, 420, 0.25]], g: 0.7, a: 0.03, d: 0.22 }); k.nz({ t: k.t + 0.2, f: [['bandpass', 1500, 2.5]], g: 0.5, a: 0.002, d: 0.07 });
  });
  const chase = {
    id: 'hands', k: 'b', own: false, quiet: true,
    stop(A) { for (const o of A.L || []) if (!o.hit) MV.mirror(() => MV.show('omenOff', o.c)); },
    can: (e, t, toT, d) => (d < 18 && H.floor(t.pos.x, t.pos.y, t.pos.z) != null ? HD.W : null),
    begin(e, A) { A.n = 0; A.L = []; G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 1.1, 0.8); },
    update(e, A, dt, tgt) {
      e.wind = 0; e.atk = A.t > HD.down ? 1 : 0;   // (down on one knee, the hand on the floor, from the first: its own body's blow, held)
      if (A.t > HD.down && !A.sunk) { A.sunk = true; const p = e.pos.clone().addScaledVector(H.ahead(e), 0.55); FX().dust(p, V(0, 0.6, 0), 0x6a665e, 8); MV.sound('grab', p, 1); }
      if (A.n < HD.n && A.t >= A.n * HD.gap) {
        A.n++; const f = H.floor(tgt.pos.x, tgt.pos.y, tgt.pos.z);
        if (f != null) { const c = V(tgt.pos.x, f, tgt.pos.z); A.L.push({ c, t: A.t + HD.W }); H.ring(A, c, HD.r, HD.W, 0xc8784a); MV.show('omen', c, HD.W); MV.sound('grab', c, 0); }
      }
      for (const o of A.L) if (!o.hit && A.t >= o.t) {
        o.hit = true; const c = o.c; MV.show('grab', c, Math.atan2(e.pos.x - c.x, e.pos.z - c.z)); MV.sound('grab', c, 1);
        MV.each(tgt, (t) => { if (H.inRing(t, c, HD.r)) H.hit(e, t, 0.75, { src: 'aoe', slow: 0.5, up: 2, shake: 0.4 }); });
      }
      if (A.on && A.n >= HD.n && !A.L.some((o) => !o.hit) && A.t > (HD.n - 1) * HD.gap + HD.W + 0.35) MV.end(e);
      return MV.STAND;
    },
    // the stone arm goes into the floor to the elbow, and wrenches there each time a hand is sent and each time one closes; its eyes on where they go
    pose(e, J, q) {
      const t = q.ph ? q.W + q.k : q.t, end = (HD.n - 1) * HD.gap + HD.W + 0.3, k = ease((t - HD.down) / 0.12) * (1 - ease((t - end) / 0.2)), pre = bump(t, 0, 0.1, 0.13, 0.22); let y = 0;
      for (let i = 0; i < HD.n; i++) { y += bump(t, i * HD.gap + 0.12, i * HD.gap + 0.2, i * HD.gap + 0.24, i * HD.gap + 0.42) * 0.09; y += bump(t, i * HD.gap + HD.W - 0.03, i * HD.gap + HD.W + 0.05, i * HD.gap + HD.W + 0.1, i * HD.gap + HD.W + 0.3) * 0.15; }
      const s = J.arms[0]; arm(q, s, PSK, -0.3, PSK.T * 0.75, 0.4, -0.8, -0.3, -0.5, -0.8, pre * (1 - k));
      if (k > 0) { q.add(J.spine.rotation, 'x', (0.12 - y * 1.4) * k); q.add(J.spine.rotation, 'y', y * 1.2 * k); q.add(J.head.rotation, 'x', (-0.55 + y) * k); HB.toSpine(J, T1.set(-0.27, -0.16 + y, 0.5)); arm(q, s, PSK, T1.x, T1.y, T1.z, -0.8, 0.5, -0.5, -1.4 + y * 4, k); }
    },
    fx(e, q) { const t = q.ph ? q.W + q.k : q.t; if (t < HD.down + 0.1 || t > 2) return; if (Math.random() < q.dt * 16) { const p = e.pos.clone().addScaledVector(H.ahead(e), 0.55); FX().norm.spawn(p.x + R(-0.3, 0.3), p.y + 0.05, p.z + R(-0.3, 0.3), R(-0.4, 0.4), R(0.8, 1.8), R(-0.4, 0.4), 0.5, 0.05, 0.03, 0.33, 0.32, 0.31, 1, 9, 0.2); } },
  };
  MV.set('ff_sinker', [MV.old('quake'), chase]);

  // ------------------------------------------------ the prisoner: its chain swept round it, its ball thrown, and its chains torn: no ball any more, and it runs
  const PC = { L1: 0.41, L2: 0.395, ank: 0.07, T: 0.45, A1: 0.3, A2: 0.255, gripY: 0.088 };
  // the ball and the chain on its foot (hung on the body itself, the one before the other), and their iron
  const irons = (e) => { if (e._irons) return e._irons; const C = e.model.inner.children, i = C.findIndex((c) => c.isInstancedMesh && c.userData.max); return (e._irons = i > 0 ? { chain: C[i], ball: C[i - 1], mat: C[i].material } : { mat: e.model.M.dark }); };
  const links = (g, n, mt) => { for (let i = 0; i < n; i++) { const l = E._.mesh(g, PG().link, mt, 0.021, 0.034, 0.024, 0, -0.03 - i * 0.052, 0); l.rotation.y = i % 2 ? Math.PI / 2 : 0; } };
  // a length of the chain its ball hangs on (the same links, the same iron), as one draw. Of the LONG links left on a wrist SHORT hang from it and
  // the rest is wound about the forearm; swept round it runs out to its whole length, as far as the blow reaches
  const LK = 0.056, LONG = 40, SHORT = 12, dM = dO(), UP = V(0, 1, 0);
  const chainOf = (I, n) => { const im = new THREE.InstancedMesh(I.chain.geometry, I.mat, n); im.frustumCulled = false; im.castShadow = true; im.count = 0; im.userData.max = n; return im; };
  const link = (im, i) => { if (i & 1) dM.rotateY(Math.PI / 2); dM.updateMatrix(); im.setMatrixAt(i, dM.matrix); };
  const stub = (o, I) => { const im = o._im = chainOf(I, LONG); for (let i = 0; i < LONG; i++) { dM.position.set(0, -0.03 - i * LK, 0); dM.quaternion.identity(); link(im, i); } o.add(im); };
  const coil = (o, I) => { const n = LONG - SHORT, im = o._im = chainOf(I, n); for (let i = 0; i < n; i++) { const a = i * 1.02, r = 0.055; dM.position.set(Math.cos(a) * r, 0.035 + i * 0.0052, Math.sin(a) * r); dM.quaternion.setFromUnitVectors(UP, T1.set(-Math.sin(a), 0.09, Math.cos(a)).normalize()); link(im, i); } o.add(im); };
  // g hung from its joint: straight down, or (k to 1) out from the middle of the body, a little down
  const reach = (g, e, k) => {
    g.parent.updateWorldMatrix(true, false); g.parent.getWorldQuaternion(QA).invert(); g.parent.getWorldPosition(T1);
    T1.set(T1.x - e.pos.x, 0, T1.z - e.pos.z); if (T1.lengthSq() < 1e-6) T1.set(0, 0, 1); T1.normalize(); T1.y = -0.14; T1.normalize();
    QB.setFromUnitVectors(DN, T1); g.quaternion.copy(QA).slerp(QA.multiply(QB), k);
  };
  const DN = V(0, -1, 0);
  MV.S.unchain = (pos) => G.sfx.make(pos, 1.2, 1, (k) => { for (const f of [1240, 1870, 2660, 3910]) k.tn({ type: 'triangle', f0: f, f1: f * 0.99, g: 0.16, a: 0.001, d: 0.4 }); k.nz({ f: [['bandpass', 2400, 1.2, 900, 0.12]], g: 1, a: 0.001, d: 0.12 }); k.tn({ f0: 170, f1: 60, g: 0.5, a: 0.001, d: 0.2 }); for (let i = 0; i < 9; i++) k.nz({ t: k.t + 0.08 + i * 0.05, f: [['bandpass', k.vr(3000, 0.3), 9]], g: 0.35 * (1 - i / 12), d: 0.03 }); });
  MV.B.unchained = {
    T: Infinity, speed: 1.4,
    on(e, real) {
      const I = irons(e); if (real) { MV.sound('unchain', e.centerPos()); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 0.9, 1); } if (!I.ball) return;
      // (the ball stays behind: it rolls a little way off and is gone in its own dust)
      const p = I.ball.getWorldPosition(V()), geo = I.ball.children[0].geometry, sc = I.ball.getWorldScale(V()).x, f = H.flat(p.x - e.pos.x, p.z - e.pos.z); I.ball.scale.setScalar(1e-4); I.chain.visible = false;
      const o = out('ball', () => { const g = new THREE.Group(); g.add(new THREE.Mesh(geo, caskMat())); g.children[0].castShadow = true; return g; }, function (dt, t) { const v = 1.6 * Math.max(0, 1 - t / 0.8); this.g.position.addScaledVector(f, v * dt); this.g.children[0].rotation.x += v * dt * 4; this.g.scale.setScalar(sc * (1 - ease((t - 0.9) / 0.3))); return t < 1.2; });
      o.g.position.copy(p); o.g.rotation.y = Math.atan2(f.x, f.z); FX().debris(p, caskMat(), 5, 0.06, 3); FX().dust(p, V(0, 0.4, 0), 0x6a645a, 4);
    },
    off(e) { const I = irons(e); if (e.alive && I.ball) { I.ball.scale.setScalar(1); I.chain.visible = true; } },
    // (what is left of them on its wrists, swinging; run out to their whole length as it whirls round)
    fx(e, dt) {
      const I = irons(e), wh = e.attackState && e.atk > 0.9 ? 1 : 0; e._wh = (e._wh || 0) + (wh - (e._wh || 0)) * Math.min(1, dt * 12);
      const more = Math.round((LONG - SHORT) * e._wh);
      e.model.J.arms.forEach((a, i) => {
        const g = MV.on(e, 'stub' + i, a.hand, (o) => (I.chain ? stub(o, I) : links(o, 13, I.mat))); g.position.set(0, -0.01, 0);
        if (g._im) { const c = MV.on(e, 'coil' + i, a.el, (o) => coil(o, I)); c.position.set(0, -PC.A2, 0); g._im.count = SHORT + more; c._im.count = LONG - SHORT - more; reach(g, e, e._wh); } else hang(g, 1 - e._wh);
        g.rotateX(0.25 * sin((e.walk || 0) * 1.3 + i * 2) * (e.mv || 0) * (1 - e._wh));
      });
      if (Math.random() < dt * (e.mv > 0.4 ? 3 : 0.8)) FX().sparks(H.at(e.model.J.arms[Math.random() < 0.5 ? 0 : 1].hand, 0, -0.1, 0), null, 1, 0xffb060, 1.6);
    },
  };
  const unchain = {
    id: 'unchain', k: 'u', charge: 2.5, buff: 'unchained', blind: true, col: 0x8a7a68,
    can: (e, t, toT, d) => (d < 24 && !MV.has(e, 'unchained') ? 1 : null),
    update(e, A) { if (A.on && A.s > 0.55) MV.end(e, 0.3); return MV.STAND; },
    // the irons on its wrists strained apart before its breast in pulls, harder and harder, the feet set wide; then they part, and it throws back its head
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.36) / 0.22) : ease(q.w * 6), o = q.ph ? ease(q.k / 0.08) : 0, pull = q.ph ? 1 : Math.pow(Math.max(0, sin(q.gt * 7)), 0.6), st = (0.35 + 0.65 * q.w) * pull, tr = q.ph ? 0 : 0.012 * st * sin(q.gt * 63), hy = 0.845 - 0.13 + 0.09 * o;
      q.to(J.hips.position, 'y', hy, k); q.to(J.hips.rotation, 'y', 0, k); q.to(J.hips.rotation, 'z', 0, k); q.to(J.spine.rotation, 'x', 0.42 - 0.16 * st - 0.62 * o + tr, k); q.to(J.spine.rotation, 'y', 0.06 * sin(q.gt * 3.5) * (1 - o), k); q.to(J.head.rotation, 'x', 0.28 + 0.1 * st - 0.85 * o, k); q.to(J.head.rotation, 'y', 0, k); q.to(J.head.rotation, 'z', 5 * tr, k);
      foot(q, J.L[0], PC, hy, -0.2, 0, 0, -0.16, k); foot(q, J.L[1], PC, hy, 0.2, 0, 0, 0.16, k);
      for (const a of J.arms) arm(q, a, PC, a.s * (0.1 + 0.045 * st + 0.42 * o) + tr, PC.T * (0.56 + 0.05 * st + 0.3 * o), 0.31 - 0.1 * o, a.s, -0.1 - 0.4 * o, -0.35, a.s * -0.4, k);
    },
    broke(e, m) { MV.scatter(e, m); G.sfx.chain(0.5, 0.8); },
    fx(e, q) {
      if (q.ph) return; const J = e.model.J, I = irons(e), a = H.at(J.arms[0].hand, 0, -0.01, 0), b = H.at(J.arms[1].hand, 0, -0.01, 0), s = e._mv, pull = Math.max(0, sin(q.gt * 7));
      if (q.w < 0.08 || !I.chain) return;
      const im = MV.on(e, 'bond', J.spine, (o) => { o._im = chainOf(I, 14); o.add(o._im); })._im;
      J.spine.worldToLocal(a); J.spine.worldToLocal(b); const d = b.clone().sub(a), l = d.length() || 1e-3; QB.setFromUnitVectors(T1.set(0, 1, 0), d.divideScalar(l));
      const n = im.count = Math.min(14, Math.max(2, Math.round(l / LK)));
      for (let i = 0; i < n; i++) { const u = (i + 0.5) / n; dM.position.copy(a).addScaledVector(d, l * u); dM.position.y -= (1 - pull) * 0.05 * 4 * u * (1 - u); dM.quaternion.copy(QB); link(im, i); }
      im.instanceMatrix.needsUpdate = true;
      if (Math.random() < q.dt * (4 + 26 * q.w) * pull) FX().sparks(H.at(J.spine, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2 + 0.02), V(0, 0.3, 0), q.w > 0.6 ? 3 : 2, 0xffb060, 1.6 + 2 * q.w);
      if (pull > 0.5 && !(s.sndT > q.gt)) { s.sndT = q.gt + 0.6; const v = 0.4 + 0.45 * q.w; G.sfx.make(e.centerPos(), 0.6, v, (k) => { for (let i = 0; i < 7; i++) k.nz({ t: k.t + i * 0.035, f: [['bandpass', k.vr(2700, 0.25), 9]], g: 0.45, d: 0.03 }); k.nz({ f: [['bandpass', 900, 4, 1250, 0.35]], g: 0.3, a: 0.08, d: 0.3 }); }); if (Math.random() < 0.5) G.sfx.monster(e.pos, e.def.sound, e.def.pitch * (0.9 + 0.25 * q.w), 0.3 + 0.3 * q.w); }
    },
  };
  const ball = MV.sub('fa_prisoner', 1, 'ball'), ball0 = ball.can; ball.can = (e, t, toT, d) => (MV.has(e, 'unchained') ? null : ball0(e, t, toT, d));
  MV.set('ff_prisoner', [MV.sub('fa_prisoner', 0, 'sweep'), ball, unchain]);

  // ------------------------------------------------ the ore beetle: rolled up and at you, its crystals shaken off, and the ore in the floor eaten till its shell is whole again
  const crysM = (e) => e._crysM || (e._crysM = (e.model.mats && e.model.mats[0]) || e.model.M.all[e.model.M.all.length - 1]);
  const crunch = (pos, v) => G.sfx.make(pos, 0.4, v, (k) => { for (let i = 0; i < 5; i++) k.nz({ t: k.t + i * 0.035 + Math.random() * 0.01, f: [['bandpass', k.vr(1250, 0.5), 2.6]], g: 0.6, a: 0.001, d: 0.045 }); k.nz({ buf: 'brown', f: [['bandpass', 300, 1.5]], g: 0.6, d: 0.12 }); k.tn({ t: k.t + 0.05, type: 'triangle', f0: k.vr(3600, 0.2), g: 0.05, a: 0.002, d: 0.16 }); });
  MV.S.oreFull = (pos) => G.sfx.make(pos, 1.4, 0.9, (k) => { for (const [f, t] of [[1568, 0], [2093, 0.05], [2637, 0.1], [3520, 0.14]]) k.tn({ t: k.t + t, type: 'triangle', f0: f, f1: f * 0.995, g: 0.12, a: 0.004, d: 0.9 }); k.nz({ f: [['bandpass', 700, 1.4, 1800, 0.3]], g: 0.5, a: 0.02, d: 0.3 }); k.nz({ buf: 'brown', f: [['lowpass', 300]], g: 0.8, a: 0.004, d: 0.35 }); });
  const feast = {
    id: 'feast', k: 'u', charge: 3, blind: true, col: 0x6a8a94, lockYaw: true,
    can: (e, t, toT, d) => (d < 24 && e.maxShield > 0 && e.shield < e.maxShield * 0.7 ? 1 : null),
    done(e) { e.shield = Math.max(e.shield, e.maxShield); MV.sound('oreFull', e.pos); FX().bubble(e.centerPos(), e.radius * 1.4, 0x9ac4d0); FX().sparks(e.centerPos().setY(e.pos.y + e.height), V(0, 1, 0), 10, 0x9ad0e0, 4); },
    update(e, A) { if (A.on && A.s > 0.5) MV.end(e, 0.6); return MV.STAND; },
    // its hind end up and its head down to the floor, the jaws working, the forelegs raking the broken stone in under them; then it heaves up its shell and shakes it
    pose(e, J, q) {
      const k = q.ph ? 1 - ease(q.k / 0.2) : ease(q.w * 6), o = q.ph ? bump(q.k, 0, 0.12, 0.25, 0.5) : 0, c = sin(q.gt * 15), b = J.ball;
      q.add(b.rotation, 'x', (0.2 + 0.05 * c) * k - 0.22 * o); q.add(b.position, 'y', 0.03 * k + 0.07 * o); q.add(b.position, 'z', 0.03 * c * k); q.add(b.rotation, 'z', 0.03 * sin(q.gt * 5) * k + 0.06 * o * sin(q.gt * 50));
      q.to(J.head.rotation, 'x', 0.55 + 0.2 * c, k); q.to(J.head.rotation, 'y', 0.22 * sin(q.gt * 5), k); q.add(J.head.position, 'z', 0.05 * k); q.add(J.head.position, 'y', -0.05 * k);
      for (const w of J.jaws) q.to(w.j.rotation, 'y', w.s * (0.35 + 0.35 * sin(q.gt * 15 + 1)), k); for (const f of J.feel) q.to(f.j.rotation, 'x', -0.5, k);
      J.legs.forEach((l, i) => { if (i < 2) { const u = sin(q.gt * 9 + i * Math.PI); q.add(l.cx.rotation, 'y', -l.s * (0.35 + 0.4 * u) * k); q.add(l.fm.rotation, 'z', l.s * (0.12 + 0.2 * Math.max(0, u)) * k); } });
      for (const s of J.crys) q.to(s.j.scale, 'y', 1 + 0.12 * o, q.ph ? 1 - ease((q.k - 0.4) / 0.2) : q.w * k);
    },
    fx(e, q) {
      const m = crysM(e), J = e.model.J; m.emissiveIntensity += q.ph ? 0.5 * bump(q.k, -0.1, 0.06, 0.2, 0.55) : 0.2 * q.w * (0.75 + 0.25 * sin(q.gt * 6)); if (q.ph) return;
      const p = H.at(J.head, 0, -0.08, 0.2); p.y = Math.max(p.y, e.pos.y + 0.05);
      if (Math.random() < q.dt * (16 + 16 * q.w)) FX().norm.spawn(p.x + R(-0.15, 0.15), p.y, p.z + R(-0.15, 0.15), R(-1, 1), R(1, 2.4), R(-1, 1), 0.5, R(0.03, 0.07), 0.03, 0.3, 0.29, 0.28, 1, 9, 0.2);
      if (Math.random() < q.dt * (3 + 7 * q.w)) FX().sparks(p, V(0, 0.6, 0), 1, 0x8ac8d8, 2); if (Math.random() < q.dt * 5) FX().dust(p, V(0, 0.4, 0), 0x6a6458, 1);
      const s = e._mv; if (!(s.sndT > q.gt)) { s.sndT = q.gt + 0.42; crunch(p, 0.4 + 0.35 * q.w); }
    },
  };
  MV.set('ff_orebeetle', [MV.old('oreroll'), MV.old('oreshed'), feast]);
})();
