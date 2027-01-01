'use strict';
// Moves of the fields' own foes (foemoves.js): the rock warden, the grave caller, the fallen angel, the runaway rover, the jailer.
(function () {
  const E = G.enemies, MV = G.FoeMoves, H = MV.H, U = G.U, V = U.V, R = U.rand, sin = Math.sin, cos = Math.cos, bump = MV.bump, ease = MV.ease, c01 = MV.c01, TAU = Math.PI * 2;
  const FX = () => G.fx, HB = E._.HB, PG = () => G.Props.PG, mats = () => G.world.mats, lerp = (a, b, k) => a + (b - a) * k, UP = V(0, 1, 0);

  // ------------------------------------------------ things of these moves' own out in the area, on every screen: each { g, step(dt, t) -> false once it is over }
  const live = [], up0 = G.vfx.update, clr0 = G.vfx.clear;
  const done = (o) => { o.g.visible = false; o.on = false; if (o.g.parent) o.g.parent.remove(o.g); };
  G.vfx.update = function (dt) { up0.apply(this, arguments); for (let i = live.length - 1; i >= 0; i--) { const o = live[i]; o.t += dt; if (!o.step(dt, o.t)) { live.splice(i, 1); done(o); } } };
  G.vfx.clear = function () { clr0.apply(this, arguments); for (const o of live) done(o); live.length = 0; };
  const pool = {};
  const out = (kind, make, step) => { const L = pool[kind] || (pool[kind] = []); let o = L.find((x) => !x.on); if (!o) { o = { g: make(), on: false }; L.push(o); } o.on = true; o.t = 0; o.step = step; o.quit = null; o.id = 0; o.g.visible = true; G.scene.add(o.g); live.push(o); return o; };
  // one that is called off (its maker fell, or was held, before it came to anything): by the number it was given
  let idN = 0;
  const newId = () => { idN = (idN + 1) % 1000; return Math.round(G.game.time * 100) * 1000 + idN; };
  MV.V.offG = (id) => { for (const o of live) if (o.id === id && o.quit) o.quit(); };
  const callOff = (A) => { if (A.ids && A.ids.length) { const L = A.ids; A.ids = null; MV.mirror(() => { for (const id of L) MV.show('offG', id); }); } };

  // ------------------------------------------------ the limbs and the tools of the bodies of fieldbody_*.js, laid over what they do: k how far
  const dO = () => new THREE.Object3D(), dA = { sh: dO(), el: dO(), hand: dO() }, dL = { hip: dO(), kn: dO(), an: dO() }, pole = V(), T1 = V(), T2 = V(), T3 = V(), P0 = V(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion();
  const lay = (q, o, d, k) => { for (const ax of ['x', 'y', 'z']) q.to(o.rotation, ax, o.rotation[ax] + U.wrapAngle(d.rotation[ax] - o.rotation[ax]), k); };
  // the hand of A to (x, y, z) in the spine's space, the elbow out toward (px, py, pz); dir: the way a haft in it runs
  const arm = (q, A, P, x, y, z, px, py, pz, tw, k, dir) => { if (k <= 0) return; for (const n of ['sh', 'el', 'hand']) dA[n].rotation.order = A[n].rotation.order; dA.sh.position.copy(A.sh.position); HB.reach(dA, P, x, y, z, pole.set(px, py, pz), dir || null, tw || 0); lay(q, A.sh, dA.sh, k); lay(q, A.el, dA.el, k); lay(q, A.hand, dA.hand, k); };
  // the same to a point of the body's own space (its feet at 0), wherever the trunk leans
  const armTo = (q, J, A, P, x, y, z, px, py, pz, tw, k) => { if (k <= 0) return; HB.toSpine(J, T3.set(x, y, z)); arm(q, A, P, T3.x, T3.y, T3.z, px, py, pz, tw, k); };
  const foot = (q, L, P, hy, fz, fy, pitch, fx, k) => { if (k <= 0) return; HB.step(dL, P, hy, fz, fy, pitch, fx); lay(q, L.hip, dL.hip, k); lay(q, L.kn, dL.kn, k); lay(q, L.an, dL.an, k); };
  // a tool (a group under the spine: its grip at its origin, its haft along -y, its face +z) brought to the grip (x, y, z), the haft along d, the
  // face toward f, all in the body's own space. TP, TD: where its grip and its haft are then, in the spine's (grip: a hand on it, s along the haft)
  const TP = V(), TD = V(), tf = V(), tx = V(), ty = V(), tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), te = new THREE.Euler();
  const tool = (q, J, g, x, y, z, d, f, k) => {
    if (k > 0) {
      HB.toSpine(J, TP.set(x, y, z)); HB.dirToSpine(J, TD.copy(d).normalize()); HB.dirToSpine(J, tf.copy(f));
      ty.copy(TD).negate(); tf.addScaledVector(ty, -tf.dot(ty)); if (tf.lengthSq() < 1e-6) tf.set(0, 0, 1); tf.normalize(); tx.crossVectors(ty, tf);
      tq.setFromRotationMatrix(tm.makeBasis(tx, ty, tf)); QB.copy(g.quaternion).slerp(tq, k); te.setFromQuaternion(QB, g.rotation.order);
      const ex = te.x, ey = te.y, ez = te.z, r = g.rotation, rx = r.x, ry = r.y, rz = r.z;
      for (const ax of ['x', 'y', 'z']) q.to(g.position, ax, TP[ax], k);
      q.add(r, 'x', U.wrapAngle(ex - rx)); q.add(r, 'y', U.wrapAngle(ey - ry)); q.add(r, 'z', U.wrapAngle(ez - rz));
    }
    TP.copy(g.position); TD.set(0, -1, 0).applyQuaternion(g.quaternion);
  };
  const grip = (q, A, P, s, px, py, pz, k) => { if (k > 0) arm(q, A, P, TP.x + TD.x * s, TP.y + TD.y * s, TP.z + TD.z * s, px, py, pz, 0, k, TD); };
  // the part of a body that has this shape (they are named by it: fieldbody_*.js), once for each body
  const partOf = (e, j, n) => { const c = e._gPart || (e._gPart = {}); if (c[n] === undefined) c[n] = e.model.J[j].children.find((g) => g.children.some((m) => m.geometry && m.geometry.name === n)) || null; return c[n]; };
  const turn3 = (q, o, x, y, z, k) => { q.to(o.rotation, 'x', x, k); q.to(o.rotation, 'y', y, k); q.to(o.rotation, 'z', z, k); };
  const scaleOf = (J) => J.hips.parent.getWorldScale(T1).y || 1;
  // struck once by the same thing
  const once = MV.once;
  // a blow of what strengthens it: put down to that, not to the move it happens to be in (blame.js reads mid)
  const as = (e, id, fn) => { const s = e._mv, m = s.mid; s.mid = id; try { return fn(); } finally { s.mid = m; } };
  const lvl = (toT, h) => Math.abs(toT.y) < h;
  // the frame in which the wind-up passes w0 (fx: once each)
  const past = (q, w0) => !q.ph && q.w >= w0 && q.w - q.dt / q.W < w0;
  // every so many seconds of a gathering (fx: a sound that comes again)
  const every = (e, q, s) => { const o = e._mv; if (o.sndG > q.gt && o.sndG < q.gt + 3) return false; o.sndG = q.gt + s; return true; };
  // a mark on a floor that is not quite level: raised to the highest of it, so that no step hides it
  const lift = (c, L) => { let y = c.y; for (const [x, z] of L) { const h = H.floor(x, c.y, z); if (h != null && h > y) y = Math.min(h, c.y + 0.4); } return y; };
  const lane = (A, p, f, L, w, dur, col) => { const pts = []; for (let s = 1; s <= L; s++) pts.push([p.x + f.x * s, p.z + f.z * s]); const a = V(p.x, lift(p, pts), p.z); return H.lane(A, a, a.clone().addScaledVector(f, L), w, dur, col); };
  const ring = (A, c, r, dur, col) => { const pts = []; for (let i = 0; i < 12; i++) { const a = i * TAU / 6, d = r * (i < 6 ? 0.5 : 0.95); pts.push([c.x + sin(a) * d, c.z + cos(a) * d]); } return H.ring(A, V(c.x, lift(c, pts), c.z), r, dur, col); };
  // (a mark kept to be moved, { o, n }: still its own as long as the circle has not been given out again since: MV.mark)
  const holds = (m) => m.o.active && m.o.gen === m.n;
  const COL = {}, rgb = (h) => COL[h] || (COL[h] = new THREE.Color(h));
  const puff = (x, y, z, vx, vy, vz, life, s0, s1, col, a, grav, drag) => { const c = rgb(col); FX().norm.spawn(x, y, z, vx, vy, vz, life, s0, s1, c.r, c.g, c.b, a, grav === undefined ? -0.1 : grav, drag === undefined ? 1.6 : drag); };
  const chip = (x, y, z, vx, vy, vz, s, col) => puff(x, y, z, vx, vy, vz, R(0.5, 0.9), s, s * 0.9, col, 1, 11, 0.3);

  // a broken boulder, no two of its faces alike; about 1 from its middle to its skin
  let rkG = null;
  const rockGeo = () => {
    if (rkG) return rkG; const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, v = V();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = sin(v.x * 3.1 + 1.3) * sin(v.y * 2.7 + 0.4) * sin(v.z * 3.7 + 2.2) + 0.5 * sin(v.x * 5.3 - v.y * 4.1 + v.z * 2.9); v.multiplyScalar(0.95 + 0.17 * n); p.setXYZ(i, v.x, v.y * 0.95, v.z); }
    g.computeVertexNormals(); return (rkG = g);
  };
  const rockMesh = () => { const m = new THREE.Mesh(rockGeo(), mats().rock); m.castShadow = true; return m; };
  const DUST = 0x8a7c68;
  MV.S.rockBreak = (pos, v) => G.sfx.make(pos, 1.4, v || 1, (k) => { k.nz({ buf: 'brown', f: [['lowpass', 420]], g: 1, a: 0.001, d: 0.42 }); k.tn({ f0: 92, f1: 34, g: 0.9, a: 0.001, d: 0.36 }); k.nz({ f: [['bandpass', 1500, 0.9, 520, 0.2]], g: 0.8, a: 0.001, d: 0.18 }); for (let i = 0; i < 11; i++) k.nz({ t: k.t + 0.05 + i * R(0.03, 0.08), f: [['bandpass', k.vr(1500, 0.5), 3.5]], g: 0.4 * (1 - i / 13), d: 0.045 }); });
  // what a boulder leaves where it breaks (c its middle, r how big it was)
  const shatter = (c, r) => { FX().debris(c, mats().rock, 10, r * 0.55, 4.6); FX().debris(c, mats().rock, 9, r * 0.24, 6); FX().dust(c, V(0, 0.5, 0), DUST, 11); for (let i = 0; i < 7; i++) { const a = R(0, TAU), s = R(0.8, 2.6); puff(c.x + cos(a) * r * 0.6, c.y - r * 0.4, c.z + sin(a) * r * 0.6, cos(a) * s, R(0.3, 1), sin(a) * s, R(0.9, 1.6), 0.5, R(1.5, 2.3), DUST, 0.36); } };

  // ================================================================ the rock warden: its falling stone; a boulder torn out of the floor and bowled at you; both hands on the ground, and the roof comes down about it
  const PK = { L1: 0.5, L2: 0.46, ank: 0.12, T: 1.0, A1: 0.58, A2: 0.58, gripY: 0.17 };
  const RK = { r: 0.56, v: 13, L: 19, W: 1.0, go: 0.12, col: 0xd09050 };
  MV.S.rockTear = (pos) => G.sfx.make(pos, 1.3, 1, (k) => { k.nz({ buf: 'brown', f: [['bandpass', 150, 0.8, 340, 0.4]], g: 1, a: 0.06, d: 0.5 }); for (let i = 0; i < 12; i++) k.nz({ t: k.t + i * R(0.02, 0.05), f: [['bandpass', k.vr(900, 0.5), 2.4]], g: 0.5, a: 0.002, d: 0.05 }); k.tn({ t: k.t + 0.1, f0: 58, f1: 41, g: 0.7, a: 0.02, d: 0.4 }); });
  MV.S.rockHurl = (pos) => G.sfx.make(pos, 0.9, 1, (k) => { k.nz({ buf: 'pink', f: [['bandpass', 260, 0.9, 620, 0.16]], g: 0.8, a: 0.05, d: 0.22 }); k.tn({ t: k.t + 0.1, f0: 84, f1: 36, g: 1, a: 0.001, d: 0.34 }); k.nz({ t: k.t + 0.1, buf: 'brown', f: [['lowpass', 360]], g: 1, a: 0.001, d: 0.32 }); });
  // (it tumbles: a knock at every turn of it, a grinding under them, for as long as it runs)
  MV.S.rockRun = (pos, T) => G.sfx.make(pos, T + 0.6, 1, (k) => { k.nz({ buf: 'brown', f: [['bandpass', 120, 0.7, 190, T]], g: 0.85, a: 0.08, d: T }); for (let t = 0.03; t < T; t += R(0.075, 0.13)) { k.tn({ t: k.t + t, f0: k.vr(88, 0.2), f1: 44, g: 0.55, a: 0.001, d: 0.09 }); k.nz({ t: k.t + t, f: [['bandpass', k.vr(700, 0.4), 1.4]], g: 0.35, a: 0.001, d: 0.05 }); } });
  MV.V.rockRoll = (a, b, v, r, id) => {
    const L = Math.hypot(b.x - a.x, b.z - a.z), f = H.flat(b.x - a.x, b.z - a.z), ax = V(f.z, 0, -f.x); let y = a.y, tr = 0;
    const o = out('boulder', () => { const g = new THREE.Group(); g.add(rockMesh()); return g; }, function (dt, t) {
      const s = Math.min(L, v * t), x = a.x + f.x * s, z = a.z + f.z * s, h = H.floor(x, a.y, z), m = this.g.children[0];
      if (h != null && Math.abs(h - a.y) < 1) y += (h - y) * Math.min(1, dt * 14);
      this.g.position.set(x, y + r * 0.95 + 0.07 * Math.abs(sin(s * 1.7)), z); m.quaternion.setFromAxisAngle(ax, s / r);
      tr += dt * 46; while (tr > 1) { tr -= 1; const w = R(-0.5, 0.5); puff(x - f.x * r * 0.4 + f.z * w, y + 0.12, z - f.z * r * 0.4 - f.x * w, f.x * R(0, 2.5) + R(-0.5, 0.5), R(0.4, 1.3), f.z * R(0, 2.5) + R(-0.5, 0.5), R(0.7, 1.2), 0.3, R(0.9, 1.5), DUST, 0.34); if (Math.random() < 0.6) chip(x + f.z * w, y + 0.06, z - f.x * w, f.x * R(-1, 4) + R(-1.4, 1.4), R(1, 3.4), f.z * R(-1, 4) + R(-1.4, 1.4), R(0.03, 0.07), 0x6a6056); }
      if (!this.off && s < L) return true;
      shatter(this.g.position, r); MV.S.rockBreak(this.g.position); FX().decal(V(x, y + 0.02, z), UP, 'crack', r * 2.4, true); return false;
    });
    o.id = id; o.off = false; o.quit = () => { o.off = true; }; o.g.children[0].material = mats().rock; o.g.children[0].scale.setScalar(r);
  };
  // where the stone is between its hands, in the body's own space (rb its radius there): out of the floor before it, up, round behind its right hip, and through
  const stoneAt = (o, w, k, rb) => {
    const c1 = ease((w - 0.24) / 0.3), c2 = ease((w - 0.56) / 0.34), c3 = k < 0 ? 0 : c01(k / RK.go);
    o.set(0, lerp(-rb * 0.98, rb * 1.2, c1), lerp(1.2, 1.08, c1)); o.lerp(T2.set(-1.02, rb * 1.42, -0.12), c2); if (c3) { o.lerp(T2.set(0.02, rb * 1.02, 1.5), c3); o.z += 0.25 * sin(c3 * Math.PI); }
    return o;
  };
  const rollrock = {
    id: 'rollrock', k: 'n', lockYaw: true, stop: callOff,
    can: (e, t, toT, d) => { if (!(d > 6 && d < 18 && lvl(toT, 1.6))) return null; const f = H.flat(toT.x, toT.z), p = H.onFloor(e.pos); return H.run(p.clone().addScaledVector(f, 1.1), f, d - 1.6) > d - 2.2 ? RK.W : null; },
    begin(e, A, t, toT) {
      const f = (A.f = H.flat(toT.x, toT.z)), p = H.onFloor(e.pos); A.a = p.addScaledVector(f, 1.2); A.L = Math.max(4, H.run(A.a, f, RK.L)); A.b = A.a.clone().addScaledVector(f, A.L);
      lane(A, A.a, f, A.L, RK.r * 2, RK.W + RK.go + A.L / RK.v, RK.col); G.sfx.monster(e.pos, e.def.sound, e.def.pitch, 0.8);
    },
    update(e, A, dt, tgt) {
      if (!A.on) return MV.STAND;
      if (!A.gone && A.s >= RK.go) { A.gone = true; A.t0 = A.s; A.u = 0; A.n = 0; A.ids = [newId()]; const T = A.L / RK.v; MV.show('rockRoll', A.a, A.b, RK.v, RK.r, A.ids[0]); MV.sound('rockHurl', A.a); MV.sound('rockRun', A.a.clone().addScaledVector(A.f, Math.min(6, A.L / 2)), T); FX().dust(A.a, V(A.f.x, 0.4, A.f.z), DUST, 8); }
      if (A.gone && A.u < A.L) {
        // (caught as it goes by: jumped over, or stepped off its line, it is past)
        const u0 = A.u, u1 = (A.u = Math.min(A.L, (A.s - A.t0) * RK.v)), n = ++A.n, a = A.a, f = A.f;
        MV.each(tgt, (t) => { const x = t.pos.x - a.x, z = t.pos.z - a.z, s = x * f.x + z * f.z; if (s < u0 - RK.r - 0.2 || s > u1 + RK.r + 0.2 || Math.abs(x * f.z - z * f.x) > RK.r + 0.3) return; const y = H.floor(t.pos.x, a.y, t.pos.z), fy = y == null ? a.y : y; if (Math.abs(t.pos.y - fy) > 1.5 || H.over(t, fy) || !E.openAt(a, t) || !once(A, t, n)) return; H.hit(e, t, 1, { src: 'aoe', from: a, dir: f, knock: 9, up: 3, shake: 0.5 }); });
        if (A.u >= A.L) A.ids = null;
      }
      if (A.s > Math.max(1, RK.go + A.L / RK.v)) MV.end(e);
      return MV.STAND;
    },
    // down over the floor, the hands driven into it on either side; it comes up with a boulder between them, winds round to its right with it, and bowls it along the floor
    pose(e, J, q) {
      const rb = RK.r / scaleOf(J), w = q.w, kk = q.ph ? q.k : -1, k = q.ph ? 1 - ease((q.k - 0.5) / 0.45) : ease(w * 6), c1 = ease((w - 0.24) / 0.3), c2 = ease((w - 0.56) / 0.34), th = q.ph ? ease(q.k / 0.15) : 0, tr = q.ph ? 0 : 0.012 * (c1 - c2 * 0.6) * sin(q.gt * 41);
      const hy = lerp(lerp(0.96 - 0.34 * ease(w / 0.22) + 0.24 * c1, 0.88, c2), 0.74, th), yaw = lerp(-1.25 * c2, 0.5, th);
      q.to(J.hips.position, 'x', 0, k); q.to(J.hips.position, 'y', hy, k); q.to(J.hips.position, 'z', -0.1 * c2 * (1 - th) + 0.22 * th, k); turn3(q, J.hips, 0, yaw * 0.28, 0, k);
      turn3(q, J.spine, lerp(lerp(0.1 + 0.95 * ease(w / 0.22) - 0.5 * c1, 0.34, c2), 0.86, th) + tr, yaw * 0.72, lerp(0.12 * c2, -0.1, th) + tr, k);
      turn3(q, J.head, lerp(-0.3 - 0.35 * ease(w / 0.22) * (1 - c2), -0.7, th), -yaw * 0.72, 0, k);
      foot(q, J.L[0], PK, hy, lerp(-0.16 - 0.1 * c2, -0.5, th), 0, 0.55 * th, -0.2, k); foot(q, J.L[1], PK, hy, lerp(0.14 + 0.14 * c2, 0.42, th), 0, 0, 0.2, k);
      // (a hand on either side of the stone, square to the way the breast faces, a little behind it as it is pushed)
      stoneAt(P0, w, kk, rb); const cx = cos(yaw), sx = sin(yaw), fr = q.ph ? ease((q.k - RK.go) / 0.2) : 0;
      for (const A of J.arms) { const s = A.s; armTo(q, J, A, PK, lerp(P0.x + s * cx * rb * 0.92 - sx * 0.2 * c1, s * 0.42 + 0.1, fr), Math.max(0.1, lerp(P0.y - 0.1, 0.62, fr)), lerp(P0.z - s * sx * rb * 0.92 - cx * 0.2 * c1, 1.35, fr), s * 0.95, 0.1, -0.5, s * 0.25, k); }
    },
    fx(e, q) {
      const J = e.model.J, rb = RK.r / scaleOf(J), kk = q.ph ? q.k : -1;
      if (q.ph && q.k >= RK.go) return;
      if (q.w > 0.2) { const g = MV.on(e, 'boulder', J.hips.parent, (o) => o.add(rockMesh())), sh = q.ph ? 0 : 0.03 * bump(q.w, 0.2, 0.28, 0.45, 0.55); stoneAt(g.position, q.w, kk, rb); g.position.x += sh * sin(q.gt * 53); g.children[0].scale.setScalar(rb); g.rotation.set(0.5 + 1.1 * q.w, 0.8, 0.4 * q.w); }
      const c = H.at(J.hips.parent, 0, 0.05, 1.18);
      if (past(q, 0.24)) { MV.S.rockTear(c); FX().decal(V(c.x, e.pos.y + 0.02, c.z), UP, 'crack', RK.r * 3, true); FX().debris(c, mats().rock, 5, 0.12, 3); }
      const dig = bump(q.w, 0.1, 0.26, 0.42, 0.62); if (Math.random() < q.dt * 60 * dig) { const a = R(0, TAU), r = RK.r * R(0.7, 1.2); puff(c.x + cos(a) * r, c.y, c.z + sin(a) * r, cos(a) * 0.8, R(0.6, 1.6), sin(a) * 0.8, R(0.7, 1.2), 0.25, R(0.8, 1.4), DUST, 0.36); chip(c.x + cos(a) * r, c.y, c.z + sin(a) * r, cos(a) * R(0, 1.6), R(1.4, 3.4), sin(a) * R(0, 1.6), R(0.03, 0.07), 0x6a6056); }
      // (earth still falling off it as it is carried round)
      if (q.w > 0.5 && Math.random() < q.dt * 40) { const p = H.at(J.hips.parent, stoneAt(P0, q.w, kk, rb).x + R(-0.4, 0.4), P0.y - rb * 0.7, P0.z + R(-0.4, 0.4)); chip(p.x, p.y, p.z, R(-0.3, 0.3), 0, R(-0.3, 0.3), R(0.02, 0.05), 0x5e554a); }
    },
  };

  const AV = { r: 1.6, n: 8, W: 1.0, gap: 0.09, fall: 0.62, R: 13 };
  MV.S.quakeHum = (pos, w) => G.sfx.make(pos, 0.9, 0.35 + 0.65 * w, (k) => { k.nz({ buf: 'brown', f: [['lowpass', 130 + 120 * w]], g: 1, a: 0.2, d: 0.6 }); k.tn({ f0: 38 + 8 * w, f1: 34, g: 0.6, a: 0.2, d: 0.6 }); for (let i = 0; i < 2 + 7 * w; i++) k.nz({ t: k.t + R(0, 0.7), f: [['bandpass', k.vr(1700, 0.5), 4]], g: 0.2 + 0.2 * w, d: 0.035 }); });
  MV.S.quakeGo = (pos) => G.sfx.make(pos, 2, 1, (k) => { k.tn({ f0: 70, f1: 28, g: 1, a: 0.002, d: 0.7 }); k.nz({ buf: 'brown', f: [['lowpass', 520, 0.7, 160, 0.7]], g: 1, a: 0.002, d: 0.9 }); k.nz({ f: [['bandpass', 1100, 1, 380, 0.25]], g: 0.8, a: 0.001, d: 0.22 }); for (let i = 0; i < 16; i++) k.nz({ t: k.t + 0.12 + i * R(0.04, 0.09), f: [['bandpass', k.vr(1000, 0.6), 2.5]], g: 0.35, d: 0.06 }); });
  // a boulder down out of the roof on to c in T seconds: grit first, running down where it will come; then the stone and what comes with it
  MV.V.rockFall = (c, T, r, fall, id) => {
    const up = G.world.raycast(V(c.x, c.y + 1, c.z), UP, 13), hgt = Math.max(3, Math.min(10.5, up ? up.t : 10.5)), R0 = 0.66; let gr = 0;
    const o = out('fall', () => { const g = new THREE.Group(); for (let i = 0; i < 6; i++) g.add(rockMesh()); return g; }, function (dt, t) {
      if (this.off) return false;
      gr += dt * (18 + 40 * t / T); while (gr > 1) { gr -= 1; const a = R(0, TAU), d = r * Math.sqrt(Math.random()) * 0.9, y = c.y + hgt * R(0.7, 1); puff(c.x + cos(a) * d, y, c.z + sin(a) * d, 0, R(-3, -1), 0, 0.7, 0.05, 0.16, DUST, 0.5, 9, 0.2); if (Math.random() < 0.3) puff(c.x + cos(a) * d, c.y + 0.08, c.z + sin(a) * d, cos(a) * 0.4, 0.3, sin(a) * 0.4, 0.6, 0.12, 0.45, DUST, 0.3); }
      const k = (t - (T - fall)) / fall; this.g.visible = k > 0; if (k <= 0) return true;
      const y = hgt * (1 - k * k); for (let i = 0; i < 6; i++) { const m = this.g.children[i], a = i * 1.257 + c.x, d = i ? r * 0.62 : 0; m.position.set(c.x + cos(a) * d, c.y + (i ? 0.18 : R0 * 0.8) + y + (i ? 0.5 + i * 0.35 : 0) * (1 - k), c.z + sin(a) * d); m.rotation.set(t * (3 + i), i, t * (2 - i * 0.7)); }
      if (Math.random() < dt * 60) { const p = this.g.children[0].position; puff(p.x + R(-0.4, 0.4), p.y + 0.6, p.z + R(-0.4, 0.4), 0, -1, 0, 0.6, 0.3, 0.9, DUST, 0.25); }
      if (k < 1) return true;
      const p = V(c.x, c.y + 0.5, c.z); shatter(p, R0); MV.S.rockBreak(p, 0.9); FX().decal(V(c.x, c.y + 0.02, c.z), UP, 'crack', r * 1.7, true); FX().ring(c, r, DUST, 0.22);
      const P = G.player, d = Math.hypot(P.pos.x - c.x, P.pos.z - c.z); if (d < 9 && P.addShake) P.addShake(0.22 * (1 - d / 9)); return false;
    });
    o.id = id; o.off = false; o.quit = () => { o.off = true; }; o.g.visible = false; o.g.children.forEach((m, i) => { m.material = mats().rock; m.scale.setScalar(i ? 0.13 + 0.025 * i : R0); });
  };
  const avalanche = {
    id: 'avalanche', k: 'b', charge: 2.5, col: DUST, lockYaw: true, stop: callOff,
    can: (e, t, toT, d) => (d < AV.R && lvl(toT, 2.5) && H.floor(t.pos.x, t.pos.y, t.pos.z) != null ? 1 : null),
    // eight places: under you, three about you, the rest about it - on open floor it could see, each clear of the next
    done(e, A, tgt, toT, d) {
      const c = H.onFloor(e.pos), t0 = H.onFloor(tgt.pos), L = [], from = V(c.x, c.y + 1.3, c.z), a0 = R(0, TAU);
      const put = (x, z, y, gap) => { const f = H.floor(x, y, z); if (f == null || Math.abs(f - c.y) > 2.6 || !H.walk(x, z, f) || L.some((p) => Math.hypot(p.x - x, p.z - z) < gap) || !H.sees(from, V(x, f + 1, z))) return false; L.push(V(x, f, z)); return true; };
      if (d < AV.R + 3) { if (!put(t0.x, t0.z, t0.y, 0)) L.push(t0); for (let i = 0; i < 24 && L.length < 4; i++) { const a = R(0, TAU), r = R(3.25, 4.5); put(t0.x + cos(a) * r, t0.z + sin(a) * r, t0.y, 3.2); } }
      for (let i = 0; i < 70 && L.length < AV.n; i++) { const a = a0 + i * 2.4, r = 2.2 + 0.1 * i; put(c.x + cos(a) * r, c.z + sin(a) * r, c.y, i < 50 ? 3.2 : 2.7); }
      A.ids = []; A.L = L.map((p, i) => { const T = AV.W + i * AV.gap, id = newId(); ring(A, p, AV.r, T, RK.col); MV.show('rockFall', p, T, AV.r, AV.fall, id); const r = G.world.raycast(V(p.x, p.y + 1, p.z), UP, 13); A.ids.push(id); return { p, T, h: Math.max(3, Math.min(10.5, r ? r.t : 10.5)) }; }); // (h: how high it starts, as it is drawn)
      MV.sound('quakeGo', c); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 0.9, 1); FX().ring(c, 3, DUST, 0.4); FX().dust(c, V(0, 0.6, 0), DUST, 12);
    },
    update(e, A, dt, tgt) {
      if (!A.on || !A.L) return MV.STAND;
      for (const o of A.L) if (!o.hit) {
        const on = (t) => H.hit(e, t, 1.2, { src: 'aoe', from: o.p, knock: 4, up: 2, shake: 0.5 }), k = (A.s - o.T + AV.fall) / AV.fall, S = o.S || (o.S = {});
        if (k > 0 && k < 1) E.downOn(e, tgt, S, o.p, AV.r + 0.3, o.p.y + o.h * (1 - k * k), { up: 2.2, top: o.h + 1, each: MV.each }, on);
        if (A.s >= o.T) { o.hit = true; MV.each(tgt, (t) => { if (H.inRing(t, o.p, AV.r, 2.2) && MV.once(S, t)) on(t); }); }
      }
      if (A.L.every((o) => o.hit)) { A.ids = null; if (A.s > 1.75) MV.end(e, 0.4); }
      return MV.STAND;
    },
    // down on one knee, both hands flat on the floor, its head between them, shaking harder and harder; then both arms torn up over it
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.62) / 0.5) : ease(q.w * 6), o = q.ph ? ease(q.k / 0.18) : 0, w = q.w, tr = (q.ph ? 0.02 * (1 - ease(q.k / 0.6)) : 0.004 + 0.016 * w * w) * sin(q.gt * 47), hy = lerp(0.6, 1.0, o);
      q.to(J.hips.position, 'x', 0, k); q.to(J.hips.position, 'y', hy + tr * 0.4, k); q.to(J.hips.position, 'z', -0.12 * (1 - o), k); turn3(q, J.hips, 0, 0, 0, k);
      turn3(q, J.spine, lerp(1.02 + 0.06 * w, -0.2, o) + tr, 0, tr * 0.8, k); turn3(q, J.head, lerp(0.18 + 0.15 * w, -0.5, o), 0, 0, k);
      foot(q, J.L[0], PK, hy, lerp(-0.58, -0.2, o), lerp(0.08, 0, o), lerp(0.95, 0, o), -0.12, k); foot(q, J.L[1], PK, hy, lerp(0.34, 0.2, o), 0, 0, 0.16, k);
      for (const A of J.arms) { const s = A.s; armTo(q, J, A, PK, s * lerp(0.7, 1.15, o), lerp(0.13, 2.55, o) + tr, lerp(0.98, 0.1, o), s, lerp(0.35, -0.2, o), -0.45, s * lerp(0.1, 0.4, o), k); }
    },
    fx(e, q) {
      if (q.ph) { if (q.k < 0.35 && Math.random() < q.dt * 50) { const h = H.at(e.model.J.arms[Math.random() < 0.5 ? 0 : 1].hand, 0, -0.2, 0); chip(h.x, h.y, h.z, R(-1, 1), R(0, 1.5), R(-1, 1), R(0.04, 0.09), 0x5e554a); } return; }
      const w = q.w, y = e.pos.y;
      for (const A of e.model.J.arms) if (Math.random() < q.dt * (8 + 34 * w)) { const h = H.at(A.hand, R(-0.15, 0.15), -0.2, R(-0.1, 0.2)), a = R(0, TAU), s = R(0.5, 1.4 + w); puff(h.x, y + 0.08, h.z, cos(a) * s, R(0.15, 0.6 + 0.6 * w), sin(a) * s, R(0.8, 1.4), 0.2, R(0.7, 1.2 + 0.7 * w), DUST, 0.2 + 0.2 * w); }
      // (grit hopping on the floor round it, farther out as it goes on; a little of it already coming down)
      if (Math.random() < q.dt * (10 + 60 * w)) { const a = R(0, TAU), r = R(0.6, 1.4 + 2.6 * w); chip(e.pos.x + cos(a) * r, y + 0.03, e.pos.z + sin(a) * r, R(-0.3, 0.3), R(0.8, 1.6 + 1.6 * w), R(-0.3, 0.3), R(0.02, 0.05), 0x6a6056); }
      if (w > 0.4 && Math.random() < q.dt * 26 * w) { const a = R(0, TAU), r = R(1, 7); puff(e.pos.x + cos(a) * r, y + R(4, 7), e.pos.z + sin(a) * r, 0, -1.5, 0, 0.9, 0.04, 0.12, DUST, 0.45, 7, 0.3); }
      if (every(e, q, 0.55)) MV.S.quakeHum(e.pos, w);
    },
  };
  MV.set('ff_rockwarden', [MV.old('rockfall'), rollrock, avalanche]);
  MV.WARM.push(rockMesh);

  // ================================================================ the grave caller: the dead raised; hands of them out of the floor under you; the dead it raised, burst
  const PGC = { L1: 0.47, L2: 0.46, ank: 0.072, T: 0.5, A1: 0.35, A2: 0.3, gripY: 0.1 }, EARTH = 0x4a4034, BONE = 0xb8ad94;
  const HN = { r: 2, W: 1.0, up: 1.5 };
  // the skirts of its cassock go with its legs, the hood with its head (as its own walk has them: fieldbody_e.js)
  const drape = (e, q, J, k) => {
    const lt = J.L[1].hip.rotation.x, rt = J.L[0].hip.rotation.x, hd = partOf(e, 'spine', 'hood');
    for (const [n, a, front] of [['skFL', lt, 1], ['skFR', rt, 1], ['skBL', lt, 0], ['skBR', rt, 0]]) { const g = partOf(e, 'hips', n); if (g) q.to(g.rotation, 'x', front ? Math.min(0, a) * 0.8 - 0.06 : Math.max(0, a) * 0.5 + 0.04, k); }
    if (hd) { q.to(hd.rotation, 'x', J.head.rotation.x * 0.7, k); q.to(hd.rotation, 'y', J.head.rotation.y * 0.8, k); q.to(hd.rotation, 'z', J.head.rotation.z, k); }
  };
  MV.S.graveStir = (pos) => G.sfx.make(pos, 1.3, 0.8, (k) => { k.nz({ buf: 'brown', f: [['bandpass', 170, 0.9, 300, 0.9]], g: 0.9, a: 0.3, d: 0.8 }); for (let i = 0; i < 20; i++) k.nz({ t: k.t + 0.15 + i * R(0.03, 0.06), f: [['bandpass', k.vr(1900, 0.5), 5]], g: 0.16 + 0.016 * i, a: 0.001, d: 0.03 }); k.tn({ type: 'sawtooth', lp: 260, f0: 74, f1: 92, g: 0.16, a: 0.4, d: 0.6 }); });
  MV.S.graveGrab = (pos) => G.sfx.make(pos, 1.6, 1, (k) => { k.nz({ buf: 'brown', f: [['lowpass', 560]], g: 1, a: 0.002, d: 0.3 }); k.tn({ f0: 104, f1: 46, g: 0.8, a: 0.001, d: 0.24 }); for (let i = 0; i < 22; i++) k.nz({ t: k.t + 0.02 + i * R(0.012, 0.03), f: [['bandpass', k.vr(2300, 0.45), 8]], g: 0.5, a: 0.001, d: 0.03 }); for (let i = 0; i < 12; i++) k.nz({ t: k.t + 0.75 + i * R(0.03, 0.06), f: [['bandpass', k.vr(1200, 0.5), 4]], g: 0.25, d: 0.05 }); });
  // eleven arms of the dead round c: the fingers' tips first, stirring the earth (W seconds), then all of them up at once, closing on what
  // stands among them, and down again. One shape for each of an arm's three bones, drawn for all of them together
  const NARM = 11, ARML = 0.8, UPA = 0.38;
  const armsMesh = () => { const g = new THREE.Group(), K = G.GFX.bones(); for (const geo of [K.humP, K.forearm, K.hand]) { const m = new THREE.InstancedMesh(geo, mats().bone, NARM); m.frustumCulled = false; m.castShadow = true; g.add(m); } return g; };
  const THICK = new THREE.Matrix4().makeScale(1.6, 1, 1.6), LONG = new THREE.Matrix4().makeScale(1.7, UPA / 0.3, 1.7), PALM = new THREE.Matrix4().makeScale(1.35, 1.12, 1.35);
  const jSh = dO(), jEl = dO(), jHa = dO(), bX = V(), bY = V(), bZ = V(); jSh.add(jEl); jEl.position.y = -UPA; jEl.add(jHa); jHa.position.y = -0.3;
  MV.V.graveHands = (c, W, r, id) => {
    const L = []; for (let i = 0; i < NARM; i++) { const inr = i < 4, a = (inr ? i / 4 : (i - 4) / 7) * TAU + R(-0.25, 0.25), d = r * (inr ? R(0.3, 0.42) : R(0.72, 0.86)), x = c.x + cos(a) * d, z = c.z + sin(a) * d, h = H.floor(x, c.y, z); L.push({ x, z, y: h == null || Math.abs(h - c.y) > 0.6 ? c.y : h, a: a + R(-0.5, 0.5), s: inr ? R(1.3, 1.5) : R(1.6, 1.85), w: R(0, TAU), late: R(0, 0.05), bend: inr ? R(0.8, 1.1) : R(0.15, 0.5), lean: inr ? R(0.3, 0.5) : R(0.08, 0.28), spin: R(-0.6, 0.6) }); }
    let up = false;
    const o = out('graveHands', armsMesh, function (dt, t) {
      const T = t - W, end = this.offT >= 0 ? this.offT : W + 0.78;
      if (!up && T >= 0 && this.offT < 0) { up = true; for (const p of L) { FX().dust(V(p.x, p.y + 0.1, p.z), V(0, 0.8, 0), EARTH, 2); puff(p.x, p.y + 0.3, p.z, R(-0.3, 0.3), R(1.8, 3), R(-0.3, 0.3), R(0.7, 1), 0.2, R(0.6, 0.9), 0x6a6050, 0.34, 0.6, 1.8); for (let i = 0; i < 5; i++) { const a = R(0, TAU), s = R(0.4, 1.8); chip(p.x, p.y + 0.05, p.z, cos(a) * s, R(1.6, 4.2), sin(a) * s, R(0.03, 0.08), EARTH); } } FX().decal(V(c.x, c.y + 0.02, c.z), UP, 'crack', r * 1.9, true); }
      if (T < 0 && this.offT < 0) { const w = t / W; if (Math.random() < dt * (14 + 70 * w)) { const p = L[Math.floor(Math.random() * NARM)], a = R(0, TAU); chip(p.x + R(-0.14, 0.14), p.y + 0.03, p.z + R(-0.14, 0.14), cos(a) * 0.5, R(0.8, 1.4 + 1.4 * w), sin(a) * 0.5, R(0.025, 0.055), EARTH); if (Math.random() < 0.4) puff(p.x, p.y + 0.08, p.z, R(-0.3, 0.3), R(0.2, 0.6), R(-0.3, 0.3), 0.9, 0.2, 0.7, EARTH, 0.3); } }
      for (let i = 0; i < NARM; i++) {
        const p = L[i], pre = 0.2 * ease((t / W - 0.4) / 0.5) * (0.85 + 0.15 * sin(t * 17 + p.w)), u = T < 0 ? 0 : ease((T - p.late) / 0.1), sink = ease((t - end - p.late * 3) / 0.42), rise = Math.max(pre, u) * (1 - sink) - 0.12 * sink, shut = ease((T - p.late - 0.07) / 0.15), tw = 0.09 * sin(t * 23 + p.w) * shut * (1 - sink);
        // (its bones run up against bY, its bend toward the middle: bZ)
        bY.set(-cos(p.a) * p.lean * shut * 0.8 + tw * 0.4, 1, -sin(p.a) * p.lean * shut * 0.8).normalize().negate(); bZ.set(-cos(p.a + p.spin), 0, -sin(p.a + p.spin)); bZ.addScaledVector(bY, -bZ.dot(bY)).normalize(); bX.crossVectors(bY, bZ);
        jSh.quaternion.setFromRotationMatrix(tm.makeBasis(bX, bY, bZ)); jSh.scale.setScalar(p.s); jSh.position.set(p.x, p.y - ARML * p.s * (1 - rise) - 0.04, p.z);
        jEl.rotation.x = -(0.22 + 0.7 * shut * p.bend) - tw; jHa.rotation.x = 0.35 - 1.05 * shut - tw * 2; jSh.updateMatrixWorld(true);
        this.g.children[0].setMatrixAt(i, tm.multiplyMatrices(jSh.matrixWorld, LONG)); this.g.children[1].setMatrixAt(i, tm.multiplyMatrices(jEl.matrixWorld, THICK)); this.g.children[2].setMatrixAt(i, tm.multiplyMatrices(jHa.matrixWorld, PALM));
      }
      for (const m of this.g.children) m.instanceMatrix.needsUpdate = true;
      return t < end + 0.6;
    });
    o.id = id; o.offT = -1; o.quit = () => { if (o.offT < 0 && o.t < W) o.offT = o.t; }; o.g.children.forEach((m) => { m.material = mats().bone; });
  };
  const STD = V(), BLD = V(), FWD = V(0, 0, 1);
  const hands = {
    id: 'hands', k: 'n', lockYaw: true, stop: callOff, away: (A) => !!A.on && !A.hit,
    can: (e, t, toT, d) => { if (d > 18) return null; const f = H.floor(t.pos.x, t.pos.y, t.pos.z); return f != null && t.pos.y - f < 1.6 ? HN.W : null; },
    begin(e, A, t) { A.p = H.onFloor(t.pos); A.ids = [newId()]; ring(A, A.p, HN.r, A.wind, 0xa09058); MV.show('graveHands', A.p, A.wind, HN.r, A.ids[0]); MV.sound('graveStir', A.p); },
    update(e, A, dt, tgt) {
      if (!A.on) return MV.STAND;
      if (!A.hit && A.s >= 0.05) { A.hit = true; A.ids = null; MV.sound('graveGrab', A.p); MV.each(tgt, (t) => { if (H.inRing(t, A.p, HN.r, HN.up)) H.hit(e, t, 1, { src: 'aoe', from: A.p, slow: 1, shake: 0.35 }); }); }
      if (A.s > 0.95) MV.end(e);
      return MV.STAND;
    },
    // the staff lifted off the floor to the length of its arm, the bell held still behind it; then the staff's foot driven down into the ground, and it hangs on it, bent over
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.5) / 0.42) : ease(q.w * 4.5), hit = q.ph ? 1 : ease((q.w - 0.9) / 0.1), r = (q.ph ? 1 : ease(q.w * 1.7)) * (1 - hit), tr = q.ph ? 0.03 * Math.exp(-q.k * 8) * sin(q.k * 60) : 0.008 * r * sin(q.gt * 37), hy = 0.91 + 0.015 * r - 0.17 * hit, st = partOf(e, 'spine', 'staff'), bl = partOf(e, 'spine', 'bell');
      q.to(J.hips.position, 'x', 0, k); q.to(J.hips.position, 'y', hy, k); q.to(J.hips.position, 'z', -0.05 * r + 0.06 * hit, k); turn3(q, J.hips, 0, -0.2 * r + 0.12 * hit, 0, k);
      turn3(q, J.spine, lerp(0.3 - 0.36 * r, 0.72, hit) + tr, -0.14 * r + 0.1 * hit, -0.05 * r, k); turn3(q, J.head, lerp(-0.2 + 0.16 * r, -0.55, hit), 0.24 * r - 0.16 * hit, 0.05 * hit, k);
      foot(q, J.L[0], PGC, hy, -0.14 - 0.16 * hit, 0, 0.3 * hit, -0.07, k); foot(q, J.L[1], PGC, hy, 0.12 + 0.14 * hit, 0, 0, 0.07, k);
      if (st) { tool(q, J, st, lerp(0.3, 0.2, hit), lerp(1.0 + 0.5 * r, 0.87, hit) + tr, lerp(0.28 + 0.1 * r, 0.44, hit), STD.set(-0.05, -1, lerp(-0.05 + 0.1 * r, 0.1, hit)), FWD, k); grip(q, J.arms[1], PGC, 0, 0.6, -0.3, -0.7, k); }
      if (bl) { tool(q, J, bl, lerp(-0.24 - 0.16 * r, -0.16, hit), lerp(0.84, 0.72, hit), lerp(0.16 - 0.26 * r, 0.34, hit), BLD.set(0.05, -1, lerp(0.15 - 0.5 * r, 0.3, hit)), FWD, k); grip(q, J.arms[0], PGC, 0, -0.4, -0.2, -1, k); }
      drape(e, q, J, k);
    },
    fx(e, q) {
      const p = e.pos; if (q.ph && q.k < q.dt * 1.5) { const f = H.at(e.model.J.hips.parent, 0.2, 0.05, 0.5); FX().dust(f, V(0, 0.5, 0), EARTH, 7); FX().decal(V(f.x, p.y + 0.02, f.z), UP, 'crack', 0.8, true); }
      if (!q.ph && Math.random() < q.dt * 12 * q.w) { const a = R(0, TAU); puff(p.x + cos(a) * 0.4, p.y + 0.06, p.z + sin(a) * 0.4, cos(a) * 0.4, 0.25, sin(a) * 0.4, 1, 0.15, 0.6, EARTH, 0.3); }
    },
  };

  const BB = { r: 2.5, W: 2.5, fuse: 0.75, near: 12 };
  const raised = (e) => E.list.filter((o) => o.alive && !o.dying && o.raisedBy === e && o.state !== 'spawn');
  // the lights in the sockets of one it has raised, k strong (0..1); seen on every screen, as what strengthens a foe is
  const sockets = (o, k, dt) => {
    const J = o.model.J, M = o.model.M; if (!J.head) return; const c = M.eye && M.eye.emissive ? M.eye.emissive : rgb(0xa0ff80), g = 0.25 + 1.9 * k * k;
    for (const s of [-1, 1]) { const p = H.at(J.head, s * 0.031, 0.038, 0.085); FX().add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.05, 0.03 + 0.12 * k, 0.026 + 0.09 * k, c.r * g, c.g * g, c.b * g, 1, 0, 0); if (k > 0.3) FX().add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.05, 0.42 * k, 0.36 * k, c.r * 0.34 * k, c.g * 0.34 * k, c.b * 0.34 * k, 0.8, 0, 0); }
    if (J.spine) { const a = 0.012 + 0.045 * k * k, t = o.animT || 0; J.spine.rotation.x += a * sin(t * 61); J.head.rotation.x += a * 1.4 * sin(t * 53 + 1); }
    if (Math.random() < dt * 9 * k) { const p = o.centerPos(); puff(p.x + R(-0.2, 0.2), p.y + R(-0.3, 0.5), p.z + R(-0.2, 0.2), R(-0.2, 0.2), 0.3, R(-0.2, 0.2), 0.8, 0.08, 0.35, BONE, 0.22); }
  };
  MV.B.boneLit = { T: BB.W + 0.2, fx(o, dt, left) { sockets(o, 0.05 + 0.65 * c01(1 - (left - 0.2) / BB.W), dt); } };
  MV.B.boneFuse = { T: BB.fuse + 0.2, speed: 0.001, on(o) { MV.S.boneRattle(o.centerPos()); }, fx(o, dt, left) { sockets(o, 0.75 + 0.35 * c01(1 - (left - 0.2) / BB.fuse), dt); } };
  MV.S.boneRattle = (pos) => G.sfx.make(pos, 1, 0.9, (k) => { for (let i = 0; i < 22; i++) k.nz({ t: k.t + i * 0.036 * R(0.8, 1.2), f: [['bandpass', k.vr(2500, 0.35), 9]], g: 0.2 + 0.022 * i, a: 0.001, d: 0.025 }); k.tn({ type: 'sawtooth', lp: 420, f0: 80, f1: 190, g: 0.24, a: 0.5, d: 0.25 }); });
  MV.S.boneCall = (pos, w) => G.sfx.make(pos, 1, 0.35 + 0.5 * w, (k) => { for (let i = 0; i < 6; i++) { k.tn({ t: k.t + i * 0.085, type: 'triangle', f0: k.vr(1040, 0.03), f1: 1010, g: 0.09 + 0.06 * w, a: 0.002, d: 0.13 }); k.tn({ t: k.t + i * 0.085, type: 'triangle', f0: 2590, f1: 2570, g: 0.035, a: 0.002, d: 0.07 }); } k.nz({ buf: 'brown', f: [['bandpass', 150 + 90 * w, 1.1]], g: 0.7, a: 0.2, d: 0.5 }); });
  MV.S.boneBurst = (pos) => G.sfx.make(pos, 1.8, 1, (k) => { k.nz({ f: [['bandpass', 1300, 0.7, 330, 0.16]], g: 1, a: 0.001, d: 0.2 }); k.nz({ buf: 'brown', f: [['lowpass', 460, 0.7, 170, 0.4]], g: 1, a: 0.001, d: 0.55 }); k.tn({ f0: 118, f1: 34, g: 1, a: 0.001, d: 0.42 }); for (let i = 0; i < 26; i++) k.nz({ t: k.t + 0.08 + i * R(0.02, 0.055), f: [['bandpass', k.vr(2300, 0.5), 8]], g: 0.42 * (1 - i / 30), a: 0.001, d: 0.03 }); });
  // one of them flying apart at c (on the floor): its own bones thrown every way, falling, lying a moment, sinking
  const BITS = ['skull', 'chest', 'pelvis', 'femP', 'femN', 'humP', 'humN', 'shinP'];
  const bitsMesh = () => { const g = new THREE.Group(), K = G.GFX.bones(); for (const n of BITS) { const j = new THREE.Group(), m = new THREE.Mesh(K[n], mats().bone); K[n].computeBoundingSphere(); m.position.copy(K[n].boundingSphere.center).negate(); m.castShadow = true; j.add(m); g.add(j); } return g; };
  MV.V.boneBurst = (c, r) => {
    // (the one whose bones they are, by its lit fuse: not another skeleton that stands by it)
    let near = null, best = 1.1; for (const o of E.list) if (o.def && o.def.plan === 'skeleton' && o.model && MV.has(o, 'boneFuse')) { const d = Math.hypot(o.pos.x - c.x, o.pos.z - c.z); if (d < best) { best = d; near = o; } } if (near) near.model.group.visible = false;
    const L = BITS.map((n, i) => { const a = i / BITS.length * TAU + R(-0.3, 0.3), s = R(2.2, 5.2); return { p: V(c.x + cos(a) * 0.12, c.y + [1.6, 1.2, 0.95, 0.7, 0.7, 1.2, 1.2, 0.4][i], c.z + sin(a) * 0.12), v: V(cos(a) * s, R(2.4, 5.5), sin(a) * s), w: V(R(-11, 11), R(-9, 9), R(-11, 11)), f: null }; });
    const o = out('bits', bitsMesh, function (dt, t) {
      for (let i = 0; i < L.length; i++) { const b = L[i], j = this.g.children[i]; if (b.rest) { b.p.y -= t > 1.5 ? dt * 0.35 : 0; } else { b.v.y -= 13 * dt; b.p.addScaledVector(b.v, dt); j.rotation.x += b.w.x * dt; j.rotation.y += b.w.y * dt; j.rotation.z += b.w.z * dt; const h = H.floor(b.p.x, b.p.y, b.p.z), y = (h == null ? c.y - 9 : h) + 0.06; if (b.v.y < 0 && b.p.y < y) { b.p.y = y; if (b.v.y > -2) b.rest = true; b.v.set(b.v.x * 0.45, -b.v.y * 0.28, b.v.z * 0.45); b.w.multiplyScalar(0.45); } } j.position.copy(b.p); }
      return t < 2.2;
    });
    o.g.children.forEach((j) => { j.children[0].material = mats().bone; j.rotation.set(R(-1, 1), R(-3, 3), R(-1, 1)); });
    const m = V(c.x, c.y + 0.95, c.z); FX().debris(m, mats().bone, 11, 0.075, 7); FX().sparks(m, null, 7, 0xd8d0b0, 6); FX().decal(V(c.x, c.y + 0.02, c.z), UP, 'scorch', r * 0.9, true);
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + R(-0.15, 0.15), s = R(3.6, 7); puff(m.x, m.y + R(-0.6, 0.3), m.z, cos(a) * s, R(-0.2, 1.6), sin(a) * s, R(0.7, 1.2), 0.3, R(1.1, 1.8), i % 3 ? BONE : 0x3c3a30, 0.42, -0.1, 3); }
  };
  const bonebomb = {
    id: 'bonebomb', k: 'b', charge: BB.W, blind: true, col: 0x9ab07a, lockYaw: true,
    stop(A) { for (const o of A.L || []) { MV.unbuff(o, 'boneLit'); MV.unbuff(o, 'boneFuse'); } },
    can: (e, t) => (raised(e).some((o) => Math.hypot(o.pos.x - t.pos.x, o.pos.z - t.pos.z) < BB.near && Math.abs(o.pos.y - t.pos.y) < 3) ? 1 : null),
    begin(e, A) { A.L = raised(e); for (const o of A.L) MV.buff(o, 'boneLit'); G.sfx.monster(e.pos, e.def.sound, e.def.pitch, 0.7); },
    // each of them stands where it is, the reach of its bones marked round it, and bursts; one felled first does not
    done(e, A) {
      A.L = raised(e); A.at = [];
      for (const o of A.L) { MV.unbuff(o, 'boneLit'); MV.buff(o, 'boneFuse'); if (o.attackState) G.FieldFoes.endA(o, 3); o.atkCd = Math.max(o.atkCd, 3); o.vel.x = o.vel.z = 0; const m = ring(A, H.onFloor(o.pos), BB.r, BB.fuse, 0xb0a060); A.at.push({ o: m, n: m.gen }); }
      MV.sound('boneCall', e.centerPos(), 1);
    },
    update(e, A, dt, tgt) {
      if (!A.on) return MV.STAND;
      if (!A.blown) {
        A.L.forEach((o, i) => { const m = A.at[i]; if (!m || !holds(m)) return; if (o.alive) G.fx.teleMove(m.o, H.onFloor(o.pos)); else { MV.wipe([m], true); A.at[i] = null; } });
        if (A.s >= BB.fuse) {
          A.blown = true; const L = A.L.filter((o) => o.alive && !o.dying), at = L.map((o) => H.onFloor(o.pos)); A.L = [];
          for (const c of at) { MV.show('boneBurst', c, BB.r); MV.sound('boneBurst', c); G.vfx.nova(c.clone(), BB.r, 0.16, { style: 'shock', dome: false, ground: 0xc8c0a0, walls: 1.1 }); FX().flash(V(c.x, c.y + 1, c.z), 0xc8d0a0, 16, 0.16, 8); }
          // (all at one moment: whoever stands within reach of two of them is caught once)
          if (at.length) MV.each(tgt, (t) => { const c = at.find((p) => H.inRing(t, p, BB.r, 2) && H.sees(V(p.x, p.y + 1, p.z), V(t.pos.x, t.pos.y + 1, t.pos.z))); if (c) H.hit(e, t, 2, { src: 'explosion', from: c, knock: 9, up: 4, shake: 0.7 }); });
          for (const o of L) { o.noReward = true; o.hp = 0; o.die({ src: 'clear' }); o.model.group.visible = false; }
        }
      }
      if (A.s > BB.fuse + 0.5) MV.end(e, 0.4);
      return MV.STAND;
    },
    // the staff stood before it, the hand with the bell stretched out over them, shaking harder and harder; then the arm wrenched down to its side, its head after it
    pose(e, J, q) {
      const w = q.w, k = q.ph ? 1 - ease((q.k - 0.7) / 0.5) : ease(q.w * 6), o = q.ph ? ease(q.k / 0.15) : 0, r = 1 - o, tr = (0.005 + 0.02 * w * w) * r * sin(q.gt * 43), hy = 0.9 - 0.03 * r - 0.1 * o, st = partOf(e, 'spine', 'staff'), bl = partOf(e, 'spine', 'bell');
      q.to(J.hips.position, 'x', 0, k); q.to(J.hips.position, 'y', hy, k); q.to(J.hips.position, 'z', 0.03 * r, k); turn3(q, J.hips, 0, 0.26 * r - 0.3 * o, 0, k);
      turn3(q, J.spine, 0.26 + 0.05 * w * r + 0.3 * o + tr, 0.24 * r - 0.24 * o, 0.04 * r, k); turn3(q, J.head, lerp(-0.24 - 0.08 * w, 0.02, o) + tr, -0.4 * r + 0.3 * o, 0, k);
      foot(q, J.L[0], PGC, hy, 0.2 * r - 0.14 * o, 0, 0, -0.06, k); foot(q, J.L[1], PGC, hy, -0.16 * r + 0.16 * o, 0, 0.1 * r, 0.07, k);
      if (st) { tool(q, J, st, 0.32, 0.98, 0.18 + 0.1 * o, STD.set(-0.04, -1, 0.04 - 0.14 * o), FWD, k); grip(q, J.arms[1], PGC, 0, 0.6, -0.3, -0.8, k); }
      if (bl) { const x = lerp(-0.22, -0.36, o), y = lerp(1.5 + 0.06 * w, 0.9, o) + tr * 1.6, z = lerp(0.64, 0.02, o); tool(q, J, bl, x, y, z, BLD.set((0.1 + 0.4 * w) * r * sin(q.gt * 24), -1, 0.35 * r), FWD, k); grip(q, J.arms[0], PGC, 0, lerp(-0.6, -0.5, o), lerp(-0.5, 0, o), lerp(-0.1, -1, o), k); }
      drape(e, q, J, k);
    },
    // (dust of the graves drawn in along the floor to its feet, thicker as it goes on)
    fx(e, q) {
      if (q.ph) return; const w = q.w, p = e.pos;
      if (Math.random() < q.dt * (5 + 26 * w)) { const a = R(0, TAU), r = R(1.1, 1.9); puff(p.x + cos(a) * r, p.y + 0.08, p.z + sin(a) * r, -cos(a) * 1.7, 0.16, -sin(a) * 1.7, 0.9, 0.16, 0.6, 0x5e5a46, 0.16 + 0.2 * w, -0.3, 0.9); }
      if (every(e, q, 0.62)) MV.S.boneCall(e.centerPos(), w);
    },
  };
  MV.set('ff_gravecaller', [MV.old('raise'), hands, bonebomb]);
  MV.WARM.push(armsMesh);

  // ================================================================ the fallen angel: its smiting; a cross of light laid on the floor; its arms opened, and whoever it can see judged
  const CR = { hw: 0.65, L: 7.5, W: 1.1, T: 0.17, up: 1.7 }, PALE = 0xe6d8b8;
  MV.S.crossFall = (pos) => G.sfx.make(pos, 1.7, 1, (k) => { k.nz({ f: [['bandpass', 2400, 0.8, 500, 0.12]], g: 0.9, a: 0.001, d: 0.16 }); k.nz({ buf: 'brown', f: [['lowpass', 420]], g: 1, a: 0.001, d: 0.5 }); k.tn({ f0: 96, f1: 40, g: 0.9, a: 0.001, d: 0.4 }); k.nz({ t: k.t + 0.02, buf: 'pink', f: [['bandpass', 1700, 2, 900, 0.5]], g: 0.45, a: 0.02, d: 0.6 }); for (const f of [311, 466, 698]) k.tn({ t: k.t + 0.01, type: 'triangle', f0: f, f1: f * 0.98, g: 0.07, a: 0.01, d: 0.9 }); });
  const fogless = (col, op) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  // what it leaves on the floor: the stone browned along the whole breadth of the line, for some seconds
  let burnT = null;
  const burnTex = () => {
    if (burnT) return burnT; const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 64; c.height = 512; let n = 7; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1500; i++) { const u = (rnd() + rnd()) / 2, a = 10 + u * 44, y = rnd() * 512, r = 1.5 + rnd() * 6 * (1 - Math.abs(u - 0.5) * 1.4), e = Math.min(1, y / 40, (512 - y) / 40); x.fillStyle = `rgba(${28 + rnd() * 26 | 0},${18 + rnd() * 16 | 0},${10 + rnd() * 8 | 0},${(0.05 + rnd() * 0.13) * e})`; x.beginPath(); x.ellipse(a, y, r, r * (1 + rnd() * 2), 0, 0, TAU); x.fill(); }
    burnT = new THREE.CanvasTexture(c); burnT.colorSpace = THREE.SRGBColorSpace; burnT.anisotropy = 8; return burnT;
  };
  let burnG = null;
  const burnMesh = () => { if (!burnG) burnG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); const g = new THREE.Group(), m = new THREE.Mesh(burnG, new THREE.MeshBasicMaterial({ map: burnTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); m.renderOrder = 1; g.add(m); return g; };
  const burn = (c, f, a, b, hw) => { const o = out('burn', burnMesh, function (dt, t) { this.g.children[0].material.opacity = 0.95 * ease(t / 0.12) * (1 - ease((t - 3.2) / 1.8)); return t < 5; }); o.g.children[0].material.opacity = 0; o.g.position.set(c.x + f.x * (b - a) / 2, c.y + 0.025, c.z + f.z * (b - a) / 2); o.g.rotation.y = Math.atan2(f.x, f.z); o.g.scale.set(hw * 2.35, 1, a + b); };
  // the light come down along two lines through c (f1, f2 their ways, l1..l4 how far each runs back and on): upright sheets of it across the breadth of each, gone in a moment
  MV.V.crossLight = (c, f1, l1, l2, f2, l3, l4, hw) => {
    const S = []; for (const [f, a, b] of [[f1, l1, l2], [f2, l3, l4]]) for (const u of [-0.82, -0.3, 0.3, 0.82]) S.push({ a: V(c.x - f.x * a - f.z * hw * u, c.y + 0.03, c.z - f.z * a + f.x * hw * u), b: V(c.x + f.x * b - f.z * hw * u, c.y + 0.03, c.z + f.z * b + f.x * hw * u), h: Math.abs(u) < 0.5 ? 1.55 : 1 });
    for (const [f, a, b] of [[f1, l1, l2], [f2, l3, l4]]) for (let s = -a; s < b; s += 0.42) { const u = R(-hw, hw), x = c.x + f.x * s - f.z * u, z = c.z + f.z * s + f.x * u; puff(x, c.y + 0.1, z, R(-0.7, 0.7), R(0.8, 2.2), R(-0.7, 0.7), R(0.8, 1.4), 0.25, R(0.9, 1.4), 0xa89c88, 0.36); if (Math.random() < 0.4) FX().add.spawn(x, c.y + 0.1, z, R(-0.4, 0.4), R(0.8, 2.6), R(-0.4, 0.4), R(0.4, 0.8), 0.035, 0.01, 1.1, 0.95, 0.68, 0.9, 1.5, 0.8); }
    burn(c, f1, l1, l2, hw); burn(c, f2, l3, l4, hw);
    const o = out('cross', () => new THREE.Group(), (dt, t) => { if (t < CR.T) { const k = ease(t / 0.05), fl = 0.85 + 0.15 * sin(t * 90); for (const s of S) { s.c = G.vfx.holdCurtain(s.c, 0xc4a878); s.c.set(s.a, s.b, s.h * k * fl, s.h * k * fl); } } return t < CR.T; });
    return o;
  };
  const seraphArm = (q, sh, s, x, z, k) => { q.to(sh.rotation, 'x', x, k); q.to(sh.rotation, 'z', s * z, k); };
  const cross = {
    id: 'cross', k: 'n', lockYaw: true,
    can: (e, t, toT, d) => { if (d > 26) return null; const f = H.floor(t.pos.x, t.pos.y, t.pos.z); return f != null && t.pos.y - f < 2 ? CR.W : null; },
    // its lines run slantwise past you: before you, behind you and to either side lies open floor
    begin(e, A, t, toT) {
      const c = (A.c = H.onFloor(t.pos)), f0 = H.flat(toT.x, toT.z), a = R(-0.16, 0.16); A.X = [H.turn(f0, Math.PI / 4 + a), H.turn(f0, -Math.PI / 4 + a)].map((f) => { const g = f.clone().negate(), n = (v) => Math.max(1.6, Math.min(CR.L, H.reach(c, v, CR.L, 0.7), H.run(c, v, CR.L) + 0.3)); return { f, a: n(g), b: n(f) }; });
      for (const o of A.X) lane(A, c.clone().addScaledVector(o.f, -o.a), o.f, o.a + o.b, CR.hw * 2, A.wind, 0xe0b060);
      G.sfx.monster(e.pos, e.def.sound, e.def.pitch, 0.7);
    },
    update(e, A, dt, tgt) {
      if (!A.on) return MV.STAND;
      if (!A.hit) {
        A.hit = true; const c = A.c, [p, r] = A.X; MV.show('crossLight', c, p.f, p.a, p.b, r.f, r.a, r.b, CR.hw); MV.sound('crossFall', c); FX().flash(V(c.x, c.y + 1.6, c.z), 0xffe6bc, 20, 0.2, 11);
        MV.each(tgt, (t) => { if (A.X.some((o) => H.inLane(t, c.clone().addScaledVector(o.f, -o.a), c.clone().addScaledVector(o.f, o.b), CR.hw, CR.up))) H.hit(e, t, 0.9, { src: 'aoe', from: c, shake: 0.4 }); });
      }
      if (A.s > 0.8) MV.end(e);
      return MV.STAND;
    },
    // it rises a little, the arms lifted straight out to either side, the head sunk: its own body the cross it will lay down; then the arms brought down before it
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.4) / 0.38) : ease(q.w * 4.5), up = q.ph ? 1 - ease(q.k / 0.12) : ease(q.w * 1.6), hit = q.ph ? ease(q.k / 0.12) : 0, tr = 0.02 * up * sin(q.gt * 33) * q.w;
      q.add(J.body.position, 'y', 0.26 * up - 0.16 * hit * k); q.to(J.body.rotation, 'x', lerp(-0.1 * up, 0.24, hit), k); q.to(J.head.rotation, 'x', lerp(0.42 * up, 0.18, hit), k);
      J.arms.forEach((sh, i) => { const s = i ? 1 : -1; seraphArm(q, sh, s, lerp(-0.12, -0.95, hit), lerp(1.5 * up + tr, -0.32, hit), k); });
      for (const w of J.wings) { q.to(w.j.rotation, 'y', w.s * lerp(0.12 + 0.1 * w.k, -0.42, hit), k); q.to(w.j.rotation, 'z', w.s * lerp(0.2 * up, -0.14, hit), k); }
    },
    fx(e, q) { if (q.ph) return; for (const sh of e.model.J.arms) if (Math.random() < q.dt * (6 + 22 * q.w)) { const p = H.at(sh, R(-0.04, 0.04), -0.7, R(-0.04, 0.04)); FX().add.spawn(p.x, p.y, p.z, R(-0.1, 0.1), R(-0.5, -0.1), R(-0.1, 0.1), R(0.4, 0.7), 0.028, 0.008, 1, 0.86, 0.6, 0.8, 0.3, 0.5); } },
  };

  const JD = { W: 3.5, R: 30, last: 1 };
  const eyeOf = (t) => (t.eye ? V(t.eye.x, t.eye.y, t.eye.z) : V(t.pos.x, t.pos.y + 1.2, t.pos.z));
  MV.S.judgeHum = (pos, w) => G.sfx.make(pos, 1.1, 0.3 + 0.6 * w, (k) => { for (const f of [98, 147, 196.5]) k.tn({ type: 'triangle', f0: f * (1 + 0.12 * w), f1: f * (1.02 + 0.13 * w), g: 0.24, a: 0.3, d: 0.65 }); k.nz({ buf: 'pink', f: [['bandpass', 500 + 1500 * w, 3]], g: 0.35, a: 0.3, d: 0.6 }); });
  MV.S.judgeLast = (pos) => G.sfx.make(pos, 1.3, 1, (k) => { for (const f of [294, 441, 588, 1764]) k.tn({ type: 'triangle', f0: f, f1: f * 1.12, g: f > 1000 ? 0.07 : 0.2, a: 0.85, d: 0.2 }); k.nz({ buf: 'pink', f: [['bandpass', 1100, 1.6, 4200, 1]], g: 0.6, a: 0.9, d: 0.15 }); });
  MV.S.judge = (pos) => G.sfx.make(pos, 2.6, 1, (k) => { k.nz({ f: [['bandpass', 3000, 0.6, 420, 0.25]], g: 1, a: 0.001, d: 0.3 }); k.tn({ f0: 82, f1: 30, g: 1, a: 0.001, d: 0.9 }); k.nz({ buf: 'brown', f: [['lowpass', 520, 0.7, 120, 1]], g: 1, a: 0.002, d: 1.3 }); for (const f of [147, 220, 330]) k.tn({ type: 'triangle', f0: f, f1: f * 0.97, g: 0.14, a: 0.005, d: 1.6 }); });
  // the ring at its head, lit from within: laid over its own, as strong as it is told to be
  const haloMesh = (g) => {
    const m = fogless(0xfff0d6, 0), T = PG().torus, C = PG().cone, add = (geo, x, y, z, px, py, rz) => { const o = new THREE.Mesh(geo, m); o.scale.set(x, y, z); o.position.set(px || 0, py || 0, 0); o.rotation.z = rz || 0; g.add(o); };
    add(T, 0.302, 0.302, 0.27); add(T, 0.231, 0.231, 0.14); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, l = i % 2 ? 0.1 : 0.19; add(C, 0.0135, l, 0.0085, cos(a) * (0.31 + l / 2), sin(a) * (0.31 + l / 2), a - Math.PI / 2); }
    g.userData.m = m; return g;
  };
  // how bright the ring is at a time t of the gathering: a slow dawn, then plain to see for its last second
  const dawn = (t) => { const u = (t - (JD.W - JD.last)) / JD.last; return u < 0 ? 0.22 * c01(t / (JD.W - JD.last)) : 0.42 + 0.58 * ease(u); };
  const judgment = {
    id: 'judgment', k: 'b', charge: JD.W, col: 0xe8d8b0, glow: true, lockYaw: false,
    can: (e, t, toT, d) => (d < JD.R ? 1 : null),
    begin(e) { G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 0.8, 0.9); },
    done(e, A, tgt) {
      const o = H.at(e.model.J.halo, 0, 0, 0.1), h = H.at(e.model.J.head, 0, 0.05, 0.25); MV.sound('judge', o); FX().flash(o, 0xfff0d8, 46, 0.3, 30); MV.show('judged', o);
      MV.each(tgt, (t) => { const p = eyeOf(t); if (p.distanceTo(o) > JD.R + 8 || !H.sees(h, p)) return; MV.mirror(() => { G.vfx.tube(o.clone(), V(p.x, p.y - 0.25, p.z), 0.13, PALE, 0.42, { alpha: 0.9 }); FX().sparks(V(p.x, p.y - 0.3, p.z), null, 10, 0xffe8c0, 5); }); H.hit(e, t, 1.5, { src: 'aoe', from: o, knock: 4, shake: 0.7 }); });
    },
    update(e, A) { if (A.on && A.s > 0.75) MV.end(e, 0.4); return MV.STAND; },
    // the arms opened slowly, the palms to you, the wings spread to their full width, the head going back; then all of it thrown forward at once
    pose(e, J, q) {
      const t = q.ph ? JD.W : q.t, w = c01(t / JD.W), last = c01((t - (JD.W - JD.last)) / JD.last), k = q.ph ? 1 - ease((q.k - 0.5) / 0.4) : ease(q.t * 1.8), o = q.ph ? ease(q.k / 0.1) : 0, r = 1 - o, tr = (0.006 + 0.03 * last * last) * r * sin(q.gt * 39), op = ease(w * 1.5);
      q.add(J.body.position, 'y', (0.34 * ease(w) * r - 0.1 * o) * k); q.to(J.body.rotation, 'x', lerp(-0.08 - 0.12 * w, 0.34, o) + tr * 0.5, k); q.to(J.head.rotation, 'x', lerp(0.1 - 0.42 * op, 0.34, o), k);
      J.arms.forEach((sh, i) => { const s = i ? 1 : -1; seraphArm(q, sh, s, lerp(-0.45 - 0.2 * op, -1.7, o), lerp(0.35 + 1.0 * op + 0.35 * last, 0.25, o) + tr, k); });
      for (const g of J.wings) { q.to(g.j.rotation, 'y', g.s * lerp(0.35 - 0.4 * op, -0.5, o), k); q.to(g.j.rotation, 'z', g.s * lerp((0.34 - 0.16 * g.k) * op + tr, -0.2, o), k); }
    },
    fx(e, q) {
      const J = e.model.J, t = q.ph ? JD.W : q.t, last = t > JD.W - JD.last, b = q.ph ? 1 - ease(q.k / 0.5) : dawn(t), s = e._mv; if (b <= 0.01) return;
      MV.on(e, 'halo', J.halo, haloMesh).userData.m.opacity = b * (last ? 1 : 0.9); if (q.ph) return;
      const p = H.at(J.halo, 0, 0, 0);
      if (last) {
        const u = c01((t - (JD.W - JD.last)) / JD.last), z = 0.75 + 1.1 * u, f = 0.9 + 0.1 * sin(q.gt * 47); FX().add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.045, z * f, z * 0.9 * f, 0.5 + 0.35 * u, 0.44 + 0.3 * u, 0.32 + 0.22 * u, 0.55, 0, 0);
        if (!(s.flG > q.gt && s.flG < q.gt + 1)) { s.flG = q.gt + 0.15; FX().flash(p, 0xffeccc, 5 + 11 * u, 0.24, 8 + 3 * u); }
        if (q.t - q.dt < JD.W - JD.last) MV.S.judgeLast(p);
      }
      if (Math.random() < q.dt * (3 + 16 * b)) { const a = R(0, TAU), r = R(0.9, 1.5); FX().add.spawn(p.x + cos(a) * r, p.y + R(-0.7, 0.4), p.z + sin(a) * r, -cos(a) * 1.1, 0.1, -sin(a) * 1.1, R(0.6, 0.9), 0.02, 0.012, 0.95, 0.85, 0.64, 0.7, 0, 0.3); }
      if (!last && every(e, q, 0.8)) MV.S.judgeHum(p, t / JD.W);
    },
  };
  // the light let go: the air white for an instant round it, the dust of the place thrown off
  MV.V.judged = (o) => { FX().add.spawn(o.x, o.y, o.z, 0, 0, 0, 0.22, 1.6, 4.2, 1, 0.92, 0.74, 0.9, 0, 0); for (let i = 0; i < 26; i++) { const a = R(0, TAU), b = R(-0.5, 0.5), s = R(4, 9); puff(o.x, o.y, o.z, cos(a) * s, b * s, sin(a) * s, R(0.6, 1.1), 0.2, R(0.9, 1.5), 0xb8ab94, 0.26, 0, 2.6); } };
  MV.set('ff_seraph', [MV.old('smite'), cross, judgment]);
  MV.WARM.push(() => new THREE.Mesh(PG().torus, fogless(0xfff0d6, 0.5)), burnMesh);

  // ================================================================ the runaway rover: its charge; a cutter's beam swept low over the floor; run past its limit, throwing off its current, and then dead for a moment
  const ARC = 0xbcd4ff, LB = { R: 10.5, half: Math.PI / 4, W: 0.8, T: 0.62, s0: 0.05 }, VOLT = 0x7f9ee0;
  // how far round the beam is, k seconds since it was lit: from your left to your right
  const sweepAt = (k) => LB.half * (-1 + 2 * c01((k - LB.s0) / LB.T));
  const lampOf = (e) => { if (e._gLamp) return e._gLamp; const J = e.model.J, L = { amber: null, bulb: null }; J.domeJ.traverse((m) => { if (m.isMesh && m.material.emissive && m.material.emissive.getHex() === 0xff8a1a) L.amber = m.material; }); J.spin.traverse((m) => { if (m.isMesh && m.material.emissive && m.material.emissive.getHex() === 0xffc070) L.bulb = m.material; }); return (e._gLamp = L); };
  // how far it gets from c on the floor along v, and where on the floor that is
  const beamTo = (c, v) => { const L = H.reach(c, v, LB.R, 0.32), end = c.clone().addScaledVector(v, L), fy = H.floor(end.x, c.y, end.z); end.y = (fy == null || Math.abs(fy - c.y) > 1 ? c.y : fy) + 0.2; return { L, end }; };
  // the turning lamp lit, a turns of it, b bright (written after the body's own colours of the frame are set: its animate writes them again in the next)
  const lamp = (e, a, b) => { const J = e.model.J, L = lampOf(e); J.spin.rotation.y = a; if (L.amber) L.amber.emissiveIntensity = 0.03 + 1.1 * b; if (L.bulb) L.bulb.emissiveIntensity = 3.6 * b; for (const m of J.beams) { m.visible = b > 0.05; m.material.opacity = 0.34 * b; } };
  // sparks thrown off somewhere on its hull
  const hullSpark = (e, n, sp) => { const p = H.at(e.model.J.body, R(-0.34, 0.34), R(0.35, 0.8), R(-0.5, 0.5)); FX().sparks(p, V(0, 0.5, 0), n, 0xffc890, sp); };
  MV.S.cutWind = (pos) => G.sfx.make(pos, 1, 0.9, (k) => { k.tn({ type: 'sawtooth', lp: 900, f0: 90, f1: 420, g: 0.3, a: 0.5, d: 0.3 }); k.tn({ type: 'triangle', f0: 720, f1: 2300, g: 0.12, a: 0.6, d: 0.2 }); for (let i = 0; i < 8; i++) k.nz({ t: k.t + i * 0.095, f: [['bandpass', k.vr(3200, 0.3), 5]], g: 0.35, a: 0.001, d: 0.03 }); });
  MV.S.cutRun = (pos) => G.sfx.make(pos, 1.2, 1, (k) => { k.nz({ f: [['bandpass', 2600, 0.7, 3600, 0.6]], g: 0.8, a: 0.01, d: 0.66 }); k.tn({ type: 'sawtooth', lp: 1300, f0: 118, f1: 104, g: 0.4, a: 0.01, d: 0.66 }); k.nz({ buf: 'brown', f: [['lowpass', 380]], g: 0.8, a: 0.005, d: 0.66 }); for (let i = 0; i < 16; i++) k.nz({ t: k.t + i * 0.042, f: [['bandpass', k.vr(4200, 0.4), 4]], g: 0.4, a: 0.001, d: 0.025 }); });
  const lowbeam = {
    id: 'lowbeam', k: 'b', lockYaw: true,
    can: (e, t, toT, d) => (d < LB.R - 1 && d > 1.4 && lvl(toT, 1.1) ? LB.W : null),
    begin(e, A, t, toT) { A.c = H.onFloor(e.pos); A.yaw = Math.atan2(toT.x, toT.z); e.yaw = A.yaw; H.fan(A, A.c, A.yaw, LB.R, LB.half, LB.W + LB.s0 + LB.T * 0.5, 0xffa050); MV.sound('cutWind', e.centerPos()); },
    update(e, A, dt, tgt) {
      if (!A.on) return MV.STAND;
      if (!A.run) { A.run = true; A.n = 0; A.a = -LB.half; MV.sound('cutRun', e.centerPos()); }
      if (A.s <= LB.s0 + LB.T) {
        const a0 = A.a, a1 = (A.a = sweepAt(A.s)), n = ++A.n, c = A.c, tip = H.at(e.model.J.tip, 0, 0, 0), y = A.yaw + a1, v = V(sin(y), 0, cos(y)), { L, end } = beamTo(c, v);
        A.h = G.vfx.hold(A.h, 0x9fbcf0, 0xffffff); A.h.set(tip, end, 0.085);
        if (A.n % 3 === 1) { FX().sparks(end, V(-v.x, 0.5, -v.z), 5, 0xffd0a0, 5); if (L < LB.R - 0.1) FX().flash(end, 0xbcd4ff, 10, 0.08, 5); }
        // (whoever it goes past at the height of the shins; a wall or a crate between keeps it off)
        MV.each(tgt, (t) => { const x = t.pos.x - c.x, z = t.pos.z - c.z, d = Math.hypot(x, z); if (d > LB.R + 0.3 || d < 0.5) return; const r = U.wrapAngle(Math.atan2(x, z) - A.yaw), m = Math.atan2(0.36, d), f = H.floor(t.pos.x, c.y, t.pos.z), g = f == null ? c.y : f; if (r < a0 - m || r > a1 + m || Math.abs(g - c.y) > 1.1 || t.pos.y - g > 1.6 || t.pos.y < g - 1 || H.over(t, g)) return; if (H.reach(c, H.flat(x, z), d, 0.45) < d - 0.4 || !once(A, t, n)) return; H.hit(e, t, 1.3, { src: 'beam', from: c, knock: 4, up: 2, shake: 0.45 }); });
      }
      if (A.s > LB.s0 + LB.T + 0.45) MV.end(e);
      return MV.STAND;
    },
    // the arm let down before it to a hand over the floor and swung out to your left, the hull settled on its tracks, the camera bent after it; then round, the whole hull leaning with it
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - LB.s0 - LB.T - 0.05) / 0.36) : ease(q.w * 3.2), a = q.ph ? sweepAt(q.k) : -LB.half * ease(q.w * 1.7), tr = q.ph ? (q.k < LB.T ? 0.012 * sin(q.gt * 71) : 0) : 0.02 * q.w * sin(q.gt * 57);
      q.to(J.arm0.rotation, 'y', a, k); q.to(J.a1.rotation, 'x', 1.72 + tr, k); q.to(J.a2.rotation, 'x', 0.8 - tr, k); q.to(J.a3.rotation, 'x', -0.72, k);
      q.add(J.body.position, 'y', -0.035 * k); q.add(J.body.rotation, 'x', 0.05 * k); q.add(J.body.rotation, 'z', -0.05 * k * (a / LB.half)); q.to(J.pan.rotation, 'y', a * 0.8, k); q.to(J.cam.rotation, 'x', 0.42, k);
    },
    fx(e, q) {
      const J = e.model.J, on = q.ph && q.k < LB.s0 + LB.T, p = H.at(J.tip, 0, 0, 0); lamp(e, q.gt * 9, q.ph ? 1 - ease((q.k - LB.T) / 0.4) : ease(q.w * 4));
      // (the beam itself, on a page that does not work the attack out)
      if (on && e._rep) { const y = e.yaw + sweepAt(q.k); e._gBeam = G.vfx.hold(e._gBeam, 0x9fbcf0, 0xffffff); e._gBeam.set(p, beamTo(H.onFloor(e.pos), V(sin(y), 0, cos(y))).end, 0.085); }
      if (on) { FX().add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.045, 0.34, 0.26, 0.75, 0.88, 1.2, 0.9, 0, 0); if (Math.random() < q.dt * 40) FX().sparks(p, V(sin(e.yaw), 0.3, cos(e.yaw)), 2, 0xffd0a0, 4); const y = e.yaw + sweepAt(q.k), d = R(1.4, LB.R * 0.95), x = p.x + sin(y) * d, z = p.z + cos(y) * d; if (Math.random() < q.dt * 70) { const h = H.floor(x, e.pos.y, z); if (h != null) { puff(x, h + 0.1, z, 0, R(0.5, 1.2), 0, 0.8, 0.12, 0.6, 0x6a6a6c, 0.3); if (Math.random() < 0.4) FX().sparks(V(x, h + 0.08, z), UP, 2, 0xffc890, 3); } } }
      else if (!q.ph) { const w = q.w; FX().add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.045, 0.05 + 0.2 * w, 0.04 + 0.14 * w, 0.5, 0.62, 0.95, 0.75 * w, 0, 0); if (Math.random() < q.dt * (4 + 18 * w)) FX().arcsOn(p, 0.09, 0.16, 1, ARC); }
    },
  };

  const OV = { T: 12, gap: 3, r: 3.5, warn: 0.75, k: 0.5, down: 2 };
  MV.S.overHum = (pos, w) => G.sfx.make(pos, 0.75, 0.35 + 0.55 * w, (k) => { k.tn({ type: 'sawtooth', lp: 500 + 900 * w, f0: 62 + 70 * w, f1: 66 + 84 * w, g: 0.45, a: 0.08, d: 0.6 }); k.tn({ type: 'triangle', f0: 500 + 900 * w, f1: 540 + 1050 * w, g: 0.08, a: 0.1, d: 0.5 }); for (let i = 0; i < 2 + 6 * w; i++) k.nz({ t: k.t + R(0, 0.6), f: [['bandpass', k.vr(3600, 0.4), 6]], g: 0.35, a: 0.001, d: 0.025 }); });
  MV.S.overGo = (pos) => G.sfx.make(pos, 1.6, 1, (k) => { k.tn({ type: 'sawtooth', lp: 2200, f0: 140, f1: 330, g: 0.4, a: 0.02, d: 0.5 }); k.nz({ f: [['highpass', 1800]], g: 0.7, a: 0.001, d: 0.12 }); k.tn({ f0: 90, f1: 44, g: 0.9, a: 0.001, d: 0.4 }); for (let i = 0; i < 3; i++) k.tn({ t: k.t + 0.12 + i * 0.16, type: 'square', lp: 1600, f0: 740, f1: 740, g: 0.12, a: 0.004, d: 0.1 }); });
  MV.S.overWarn = (pos) => G.sfx.make(pos, 0.9, 0.7, (k) => { k.tn({ type: 'triangle', f0: 380, f1: 1250, g: 0.24, a: 0.6, d: 0.1 }); k.nz({ f: [['bandpass', 1400, 2, 4200, 0.7]], g: 0.3, a: 0.6, d: 0.08 }); });
  MV.S.overRing = (pos) => G.sfx.make(pos, 1.1, 1, (k) => { k.nz({ f: [['highpass', 1500]], g: 0.9, a: 0.001, d: 0.09 }); k.nz({ f: [['bandpass', 3000, 0.8, 700, 0.3]], g: 0.8, a: 0.004, d: 0.32 }); k.tn({ type: 'sawtooth', lp: 1800, f0: 160, f1: 52, g: 0.6, a: 0.001, d: 0.3 }); k.tn({ f0: 84, f1: 40, g: 0.8, a: 0.001, d: 0.26 }); });
  MV.S.overDead = (pos) => G.sfx.make(pos, 2.2, 1, (k) => { k.tn({ type: 'sawtooth', lp: 1300, f0: 190, f1: 24, g: 0.45, a: 0.01, d: 1.2 }); k.tn({ type: 'triangle', f0: 1250, f1: 110, g: 0.12, a: 0.01, d: 1 }); k.nz({ t: k.t + 0.25, buf: 'pink', f: [['bandpass', 2400, 0.8, 1100, 1]], g: 0.4, a: 0.1, d: 1.1 }); for (let i = 0; i < 4; i++) k.nz({ t: k.t + 1 + i * 0.22, f: [['bandpass', k.vr(1900, 0.2), 9]], g: 0.3, a: 0.001, d: 0.03 }); });
  MV.V.overRing = (c, r) => { const W = FX().wallsAt(c, 1.1, r); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + R(-0.25, 0.25), d = Math.min(r * 0.9, W.at(a)), p = V(c.x + cos(a) * d, c.y + 0.08, c.z + sin(a) * d); FX().arcBolt(V(c.x + cos(a) * 0.4, c.y + R(0.5, 1), c.z + sin(a) * 0.4), p, { col: ARC, w: 0.045, life: 0.14, branches: 1, rough: 0.32 }); if (i % 2) FX().sparks(p, UP, 3, 0xffd0a0, 3); } FX().decal(V(c.x, c.y + 0.02, c.z), UP, 'scorch', 1.6, true); };
  // (each time it lets go: at 2.9, 5.9, 8.9 and 11.9 s of its twelve)
  const letGoAt = (el) => Math.floor((el + 0.1) / OV.gap);
  MV.B.overcharge = {
    T: OV.T,
    on(e, real, b) { b.n = 0; b.ring = null; if (real) { MV.sound('overGo', e.centerPos()); FX().flash(e.centerPos(), ARC, 22, 0.25, 9); for (let i = 0; i < 3; i++) hullSpark(e, 6, 5); } },
    off(e, real, b) { if (b.ring) { MV.wipe([b.ring], false); b.ring = null; } if (real && e.alive && !e.dying) { MV.buff(e, 'spent'); if (e.attackState) G.FieldFoes.endA(e, OV.down); e.atkCd = Math.max(e.atkCd, OV.down); } },
    tick(e, dt, b) {
      const n = letGoAt(OV.T - b.t); if (n <= b.n) return; b.n = n;
      const c = H.onFloor(e.pos); G.vfx.nova(c.clone(), OV.r, 0.24, { style: 'emp', dome: false, ground: 0xa8c0ff, walls: 1.1 }); MV.show('overRing', c, OV.r); MV.sound('overRing', c); FX().flash(V(c.x, c.y + 0.9, c.z), ARC, 24, 0.16, 10);
      MV.each(e.target(), (t) => { if (H.inRing(t, c, OV.r, 1.9) && H.sees(V(c.x, c.y + 0.9, c.z), V(t.pos.x, t.pos.y + 0.9, t.pos.z))) as(e, 'overcharge', () => H.hit(e, t, OV.k, { src: 'shock', from: c, shake: 0.25 })); });
    },
    // the lamp racing round, small arcs over the hull; before each, the reach of it marked on the floor under it, going along with it
    fx(e, dt, left, b) {
      const el = OV.T - left, ph = (el + 0.1) % OV.gap, w = c01((ph - (OV.gap - OV.warn)) / OV.warn), f = c01(left / 0.5), c = e.centerPos(); lamp(e, (e.animT || 0) * 19, f);
      if (Math.random() < dt * (3 + 24 * w) * f) FX().arcsOn(c, 0.45, 0.6, 1, ARC); if (Math.random() < dt * (0.9 + 5 * w)) hullSpark(e, 3, 3);
      if (ph > OV.gap - OV.warn && b.mk !== Math.floor((el + 0.1) / OV.gap)) { b.mk = Math.floor((el + 0.1) / OV.gap); const m = FX().telegraph(H.onFloor(e.pos), OV.r, OV.gap - ph, VOLT); b.ring = { o: m, n: m.gen }; MV.S.overWarn(c); }
      if (b.ring) { if (!holds(b.ring) || ph < 1) b.ring = null; else FX().teleMove(b.ring.o, H.onFloor(e.pos)); }
    },
  };
  // run down: it stands where it is, its arm hanging, its lights out, smoke coming off it
  MV.B.spent = {
    T: OV.down, speed: 0.001,
    on(e) { MV.S.overDead(e.centerPos()); FX().smoke(e.centerPos(), 6, 0.7, 0x4c4844, 1, 1.4); hullSpark(e, 8, 4); },
    fx(e, dt, left) {
      const J = e.model.J, k = ease((OV.down - left) / 0.3) * ease(left / 0.35), z = 0.06 * k * Math.max(0, sin((e.animT || 0) * 31)) * (left > 1.4 ? 1 : 0); J.body.position.y -= 0.045 * k; J.body.rotation.x += 0.07 * k + z * 0.3; J.a1.rotation.x = lerp(J.a1.rotation.x, 1.35 + z, k); J.a2.rotation.x = lerp(J.a2.rotation.x, 1.5, k); J.a3.rotation.x = lerp(J.a3.rotation.x, 0.55, k); J.cam.rotation.x = lerp(J.cam.rotation.x, 0.75, k); J.pan.rotation.y *= 1 - k; J.hatch.rotation.z += 0.5 * k;
      const L = lampOf(e), fl = left > 1.3 && sin((e.animT || 0) * 43) > 0.3 ? 0.4 : 0; if (L.amber) L.amber.emissiveIntensity = 0.03 + fl; if (L.bulb) L.bulb.emissiveIntensity = 2 * fl; if (e.model.M.eye) e.model.M.eye.emissiveIntensity *= 1 - 0.95 * k;
      if (Math.random() < dt * 34 * k) { const p = H.at(J.body, R(-0.2, 0.34), 0.7, R(-0.4, 0.2)); puff(p.x, p.y, p.z, R(-0.15, 0.15), R(0.6, 1.1), R(-0.15, 0.15), R(1.1, 1.8), 0.16, R(0.8, 1.2), 0x5c5852, 0.5, -0.25, 0.8); } if (Math.random() < dt * 3) hullSpark(e, 3, 2.5);
    },
  };
  const overcharge = {
    id: 'overcharge', k: 'u', charge: 3, buff: 'overcharge', blind: true, col: VOLT, glow: true, lockYaw: true,
    can: (e, t, toT, d) => (d < e.def.range && !MV.has(e, 'overcharge') && !MV.has(e, 'spent') ? 1 : null),
    update(e, A) { if (A.on && A.s > 0.55) MV.end(e, 0.5); return MV.STAND; },
    // it stops dead, sinks on its tracks, folds its arm tight to it and shakes, the hatch rattling on its hinge, the camera drawn down; then it jumps up on them, the arm flung out
    pose(e, J, q) {
      const w = q.w, k = q.ph ? 1 - ease((q.k - 0.3) / 0.26) : ease(q.w * 7), o = q.ph ? bump(q.k, 0, 0.09, 0.16, 0.42) : 0, r = q.ph ? 0 : 1, sh = (0.004 + 0.02 * w * w) * r;
      q.add(J.body.position, 'y', (-0.07 * ease(w * 1.5) * r + 0.1 * o) + sh * 0.5 * sin(q.gt * 83)); q.add(J.body.rotation, 'x', (0.045 * r - 0.1 * o) + sh * 0.6 * sin(q.gt * 71)); q.add(J.body.rotation, 'z', sh * sin(q.gt * 59));
      q.to(J.a1.rotation, 'x', lerp(-1.55, -0.2, o) + sh * sin(q.gt * 67), k); q.to(J.a2.rotation, 'x', lerp(3.02, 0.9, o), k); q.to(J.a3.rotation, 'x', lerp(0.05, 0.4, o), k); q.to(J.arm0.rotation, 'y', 0, k);
      q.to(J.pan.rotation, 'y', 0.5 * sin(q.gt * (5 + 9 * w)) * w * r, k); q.to(J.cam.rotation, 'x', lerp(0.5, -0.35, o), k); q.add(J.hatch.rotation, 'z', (0.1 + 0.42 * w) * r * Math.abs(sin(q.gt * (13 + 22 * w))) + 0.9 * o);
    },
    fx(e, q) {
      const w = q.w; if (q.ph) return; lamp(e, 5 * q.t + 4.2 * q.t * q.t, 0.35 + 0.65 * w);
      if (Math.random() < q.dt * (1.5 + 11 * w)) hullSpark(e, 2 + Math.round(3 * w), 2 + 2 * w); if (w > 0.35 && Math.random() < q.dt * 15 * w) FX().arcsOn(e.centerPos(), 0.42, 0.5, 1, ARC);
      if (Math.random() < q.dt * 7 * w) { const p = H.at(e.model.J.body, 0.3, 0.55, -0.05); puff(p.x, p.y, p.z, R(-0.2, 0.2), R(0.5, 1), R(-0.2, 0.2), 1.1, 0.1, 0.6, 0x3a3834, 0.3); }
      if (every(e, q, 0.5)) MV.S.overHum(e.centerPos(), w);
    },
  };
  MV.set('ff_rover', [MV.old('surge'), lowbeam, overcharge]);

  // ================================================================ the jailer: its shove, its cage; its keys shaken at the floor, and a prisoner let out of it
  const PJ = { L1: 0.47, L2: 0.45, ank: 0.08, T: 0.54, A1: 0.34, A2: 0.29, gripY: 0.105 }, CP = { most: 2, hp: 0.5, open: 0.4 };
  const keysOf = (e) => { if (e._gKeys === undefined) e._gKeys = e.model.J.hips.children.find((c) => !c.isMesh && Math.abs(c.position.x - 0.25) < 0.02 && Math.abs(c.position.y - 0.04) < 0.02 && c.children.length === 1) || null; return e._gKeys; };
  const mine = (e) => { let n = 0; for (const o of E.list) if (o.alive && !o.dying && o.calledBy === e) n++; return n; };
  MV.S.keys = (pos, w) => G.sfx.make(pos, 0.6, 0.4 + 0.5 * w, (k) => { for (let i = 0; i < 9; i++) { const t = k.t + i * 0.05 * R(0.7, 1.3); k.tn({ t, type: 'triangle', f0: k.vr(2600, 0.3), f1: 2300, g: 0.14, a: 0.001, d: 0.07 }); k.nz({ t, f: [['bandpass', k.vr(5200, 0.3), 7]], g: 0.35, a: 0.001, d: 0.03 }); } });
  MV.S.hatch = (pos) => G.sfx.make(pos, 2.2, 1, (k) => { k.nz({ f: [['bandpass', 1900, 2, 1100, 0.1]], g: 0.8, a: 0.001, d: 0.09 }); k.tn({ type: 'sawtooth', lp: 1500, f0: 330, f1: 520, g: 0.2, a: 0.12, d: 0.3 }); k.tn({ t: k.t + 0.34, f0: 120, f1: 58, g: 1, a: 0.001, d: 0.35 }); for (const f of [236, 402, 671, 1080]) k.tn({ t: k.t + 0.34, type: 'triangle', f0: f, f1: f * 0.99, g: 0.13, a: 0.001, d: 0.7 }); for (let i = 0; i < 16; i++) k.nz({ t: k.t + 0.55 + i * 0.07 * R(0.7, 1.3), f: [['bandpass', k.vr(2700, 0.35), 7]], g: 0.28, a: 0.001, d: 0.035 }); });
  MV.S.hatchShut = (pos) => G.sfx.make(pos, 1.2, 0.9, (k) => { k.tn({ f0: 132, f1: 60, g: 1, a: 0.001, d: 0.3 }); k.nz({ f: [['bandpass', 1500, 1.2, 600, 0.1]], g: 0.9, a: 0.001, d: 0.1 }); for (const f of [228, 391, 655]) k.tn({ type: 'triangle', f0: f, f1: f * 0.99, g: 0.14, a: 0.001, d: 0.6 }); });
  // a grate in the floor at c: it comes up through the dust, its two leaves fall open, and shut again behind the one who climbs out of it
  let grG = null;
  const grateGeo = () => {
    if (grG) return grG; const X = G.GFX.Geo, bx = (w, h, d, x, y, z) => X.xf(new THREE.BoxGeometry(w, h, d), [x, y, z]), fr = [], lf = [];
    for (const s of [-1, 1]) { fr.push(bx(1.5, 0.07, 0.09, 0, 0.02, s * 0.71)); fr.push(bx(0.09, 0.07, 1.34, s * 0.71, 0.02, 0)); }
    for (let i = 0; i < 5; i++) lf.push(X.xf(new THREE.CylinderGeometry(0.018, 0.018, 1.28, 6), [0.09 + i * 0.13, 0.03, 0], [Math.PI / 2, 0, 0])); for (const z of [-0.6, 0, 0.6]) lf.push(bx(0.64, 0.026, 0.05, 0.33, 0.03, z)); lf.push(X.xf(new THREE.TorusGeometry(0.06, 0.012, 5, 12), [0.56, 0.06, 0.2], [0.3, 0, 0]));
    return (grG = { frame: X.merge(fr), leaf: X.merge(lf) });
  };
  let pitM = null;
  const pit = () => pitM || (pitM = new THREE.MeshBasicMaterial({ color: 0x040404, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const grateMesh = () => {
    const g = new THREE.Group(), K = grateGeo(), hole = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.36), pit()), fr = new THREE.Mesh(K.frame, mats().iron); hole.rotation.x = -Math.PI / 2; hole.position.y = 0.012; g.add(hole, fr);
    for (const s of [-1, 1]) { const j = new THREE.Group(), m = new THREE.Mesh(K.leaf, mats().iron); j.position.x = -s * 0.67; if (s < 0) j.rotation.y = Math.PI; const h = new THREE.Group(); h.add(m); j.add(h); g.add(j); m.castShadow = true; } fr.castShadow = true; return g;
  };
  MV.V.grate = (c, yaw) => {
    let clang = false, shut = false;
    const o = out('grate', grateMesh, function (dt, t) {
      const up = ease(t / 0.14), op = ease((t - 0.12) / 0.24), cl = ease((t - 1.62) / 0.2), dn = ease((t - 2.05) / 0.4), a = (op * (1 + 0.08 * sin(t * 30) * Math.exp(-(t - 0.36) * 8) * (t > 0.36 ? 1 : 0)) - cl) * 2.72;
      this.g.position.set(c.x, c.y - 0.09 * (1 - up) - 0.09 * dn, c.z); this.g.rotation.y = yaw; this.g.children[2].children[0].rotation.z = a; this.g.children[3].children[0].rotation.z = a; this.g.children[0].visible = up > 0.9 && dn < 0.05;
      if (!clang && t > 0.33) { clang = true; for (const s of [-1, 1]) FX().dust(V(c.x + cos(yaw) * s * 0.9, c.y + 0.1, c.z - sin(yaw) * s * 0.9), V(0, 0.4, 0), 0x6e6456, 4); }
      if (t > 0.3 && t < 1.5 && Math.random() < dt * 26) puff(c.x + R(-0.5, 0.5), c.y + 0.1, c.z + R(-0.5, 0.5), R(-0.2, 0.2), R(0.3, 0.9), R(-0.2, 0.2), 1.2, 0.2, 0.9, 0x4c463e, 0.3);
      if (!shut && t > 1.8) { shut = true; MV.S.hatchShut(c); FX().dust(V(c.x, c.y + 0.1, c.z), V(0, 0.4, 0), 0x6e6456, 6); }
      return t < 2.5;
    });
    o.g.children[1].material = mats().iron; for (const i of [2, 3]) o.g.children[i].children[0].children[0].material = mats().iron;
    FX().dust(V(c.x, c.y + 0.08, c.z), V(0, 0.5, 0), 0x6e6456, 9);
  };
  const callprisoner = {
    id: 'callprisoner', k: 'u', charge: 3, blind: true, col: 0xa08050, lockYaw: true,
    can: (e, t, toT, d) => (d < 24 && mine(e) < CP.most && G.ENEMY_BY_ID.ff_prisoner ? 1 : null),
    // open floor near it, walked, with room to stand in; at its own feet if there is none
    done(e, A, tgt) {
      const w = G.world, c = H.onFloor(e.pos), y0 = Math.atan2(tgt.pos.x - c.x, tgt.pos.z - c.z); let p = null;
      for (let i = 0; i < 20 && !p; i++) { const a = y0 + (i % 2 ? 1 : -1) * R(0.7, 2.2), r = i < 12 ? R(2.1, 3) : 1.5, x = c.x + sin(a) * r, z = c.z + cos(a) * r, f = H.floor(x, c.y, z); if (f == null || Math.abs(f - c.y) > 0.9 || !H.walk(x, z, f) || !w.boxFree(x - 0.75, f + 0.2, z - 0.75, x + 0.75, f + 1.9, z + 0.75) || !H.sees(V(c.x, c.y + 1, c.z), V(x, f + 1, z))) continue; p = V(x, f, z); }
      A.p = p || c; MV.show('grate', A.p, Math.atan2(tgt.pos.x - A.p.x, tgt.pos.z - A.p.z)); MV.sound('hatch', A.p); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 1.1, 1);
    },
    update(e, A, dt, tgt) {
      if (!A.on) return MV.STAND;
      if (!A.out && A.s >= CP.open) {
        A.out = true; const GM = G.game, mods = GM.areaMods || {}, s = E.spawn(G.ENEMY_BY_ID.ff_prisoner, e.level, A.p.clone(), { noLoot: true, noReward: true, hpMul: CP.hp * (mods.hp || 1) });
        if (s) { s.dmg *= mods.dmg || 1; s.calledBy = e; s.aware = true; s.yaw = Math.atan2(tgt.pos.x - A.p.x, tgt.pos.z - A.p.z); if (GM.onChildSpawn) GM.onChildSpawn(e, s); }
      }
      if (A.s > 0.85) MV.end(e, 0.6);
      return MV.STAND;
    },
    // the bunch of keys taken from its belt, held out before it and shaken, harder and harder, its other fist beating on its thigh; then the keys flung up, the arm swept up after them
    pose(e, J, q) {
      const w = q.w, k = q.ph ? 1 - ease((q.k - 0.5) / 0.4) : ease(q.w * 7), o = q.ph ? ease(q.k / 0.16) : 0, r = 1 - o, f = 15 + 9 * w, am = (0.35 + 0.65 * w) * r, sk = am * sin(q.t * f), hy = 0.98 - 0.03 * r + 0.012 * sk, g = keysOf(e), kt = q.ph ? 1 : ease(q.w * 6);
      q.to(J.hips.position, 'x', 0, k); q.to(J.hips.position, 'y', hy, k); q.to(J.hips.position, 'z', 0, k); turn3(q, J.hips, 0, -0.2 * r + 0.12 * o, 0, k);
      turn3(q, J.spine, 0.16 * r - 0.1 * o + 0.02 * sk, -0.12 * r + 0.16 * o, -0.05 * r, k); turn3(q, J.head, lerp(0.16, -0.22, o) + 0.03 * sk, 0.2 * r, 0.05 * r, k);
      foot(q, J.L[0], PJ, hy, -0.12, 0, 0, -0.1, k); foot(q, J.L[1], PJ, hy, 0.16, 0, 0, 0.1, k);
      const x = lerp(0.3, 0.42, o) + 0.05 * sk, y = lerp(1.36 + 0.06 * w, 1.98, o) + 0.045 * am * cos(q.t * f * 1.3), z = lerp(0.5, 0.3, o);
      armTo(q, J, J.arms[1], PJ, x, y, z, 0.9, -0.7, -0.4, 0.4, k); const bt = Math.max(0, sin(q.t * f * 0.5)) * am; armTo(q, J, J.arms[0], PJ, lerp(-0.34 - 0.07 * bt, -0.44, o), lerp(0.86 + 0.09 * bt, 1.22, o), lerp(0.14 + 0.1 * bt, 0.52, o), -0.9, -0.3, -0.6, lerp(-0.3, -1.2, o), k);
      if (g) { J.hips.updateMatrix(); T2.set(x, y - 0.05, z + 0.02).applyMatrix4(tm.copy(J.hips.matrix).invert()); const kk = Math.min(k, kt); for (const ax of ['x', 'y', 'z']) q.to(g.position, ax, T2[ax], kk); q.to(g.rotation, 'x', 0.5 * am * sin(q.t * f + 0.9), kk); q.to(g.rotation, 'z', -0.6 * am * sin(q.t * f * 1.3 + 0.5) + 0.5 * o, kk); q.to(g.rotation, 'y', 0.5, kk); const m = g.children[0].material; if (m && m.emissive) { const h = (q.ph ? 1 - ease(q.k / 0.6) : w) * (0.8 + 0.2 * sin(q.gt * 9)); q.add(m.emissive, 'r', 0.42 * h); q.add(m.emissive, 'g', 0.2 * h); q.add(m.emissive, 'b', 0.05 * h); } }
    },
    fx(e, q) {
      const g = keysOf(e); if (q.ph || !g) return; const w = q.w, p = H.at(g, 0, -0.1, 0);
      if (Math.random() < q.dt * (1 + 7 * w)) FX().sparks(p, null, 1 + Math.round(w), 0xd8a050, 1.6);
      if (Math.random() < q.dt * (4 + 12 * w)) { const a = R(0, TAU), r = R(0.5, 1.6); puff(e.pos.x + cos(a) * r, e.pos.y + 0.05, e.pos.z + sin(a) * r, 0, R(0.15, 0.4 + 0.3 * w), 0, 0.9, 0.1, 0.45, 0x6e6456, 0.14 + 0.14 * w); }
      if (every(e, q, 0.5 - 0.14 * w)) MV.S.keys(p, w);
    },
  };
  MV.CLOSE.ff_jailer = [(e) => 1.12 * e.model.scale, 1e9];   // (as near as its shoulder reaches)
  MV.set('ff_jailer', [MV.sub('fa_jailer', 0, 'shove', 'n'), MV.sub('fa_jailer', 1, 'cage', 'b'), callprisoner]);
  MV.WARM.push(grateMesh);
})();
