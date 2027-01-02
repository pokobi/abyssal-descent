'use strict';
// The blows of the common foes at one who stays up in the air (airguard.js says who that is, and draws the mark): one for each of the strong kinds
// that had nothing to reach them with. Moves as all the others (foemoves.js), but never drawn for: made first of all while there is someone up
// there, and never otherwise, so that the draw among the others is what it was.
(function () {
  const A_ = G.Air, E = G.enemies, EP = E.Enemy.prototype, MV = G.FoeMoves, H = MV.H, U = G.U, V = U.V, R = U.rand, sin = Math.sin, cos = Math.cos, bump = MV.bump, ease = MV.ease, c01 = MV.c01, TAU = Math.PI * 2;
  const FX = () => G.fx, HB = E._.HB, UP = V(0, 1, 0), lerp = (a, b, k) => a + (b - a) * k, size = (e) => e.model.scale || 1, mk = (pos, T, v, f) => G.sfx.make(pos, T, v, f);
  const AIR = (MV.AIRMOVE = {});
  // gap: seconds between two of one foe's
  const reg = (key, m, to) => { if (!MV.T[key]) return; m.k = 'a'; m.w = 1; m.blind = true; const can = m.can; m.can = (e, t, toT, d) => (e._airNow ? can(e, t, toT, d) : null); m.i = MV.T[key].push(m); (to || AIR)[key] = m; const up = m.update; m.update = function (e) { const r = up.apply(this, arguments); if (!e.attackState && e._airLeft > 0) e.atkCd = Math.min(e.atkCd, 0.1); return r; }; };   // (the next of a row comes at once)
  // (how many of it one after another, and how much harder than the foe's own number each strikes: to be told of one up there at all)
  const ROW = (AIR.ROW = {}), UPK = (AIR.UPK = {}), row = (e) => ROW[MV.keyOf(e.def)] || 3;
  const more = (e) => e._airLeft > 0 && !A_.rested(e, A_.GAP.foe * 1.6);
  const hit = (e, t, k, o) => H.hit(e, t, t.isPlayer ? A_.most(e.dmg * k * (UPK[MV.keyOf(e.def)] || 1), 1) / e.dmg : k, o);
  const try0 = EP.tryAttack, OWN = { divebomb: 1, gust: 1, shadowpass: 1, hook: 1, smite: 1 };   // (longer on their way; told: counted already - fieldfoes.js, fieldfoes_b.js)
  // Those with something to throw besides (MORE: foe_throw.js): that seven times in ten, three running at the most, and the other never twice running. What is
  // settled on is waited for some seconds where it cannot be done yet
  const MORE = (MV.AIRMORE = {});
  const pick = (e, key) => {
    const a = AIR[key], b = MORE[key]; if (!b) return a; const l = e._airL || { m: null, n: 0 }, now = A_.clock(); let q = e._airQ;
    if (!q || now - q.t > 9) q = e._airQ = { m: l.m === a || (!(l.m === b && l.n >= 3) && Math.random() < 0.7) ? b : a, t: now }; else if (now - q.t > 2.5) q.m = (e._airAlt = !e._airAlt) ? a : b; return q.m;
  };
  const took = (e, m) => { const l = e._airL; e._airL = l && l.m === m ? { m, n: l.n + 1 } : { m, n: 1 }; e._airQ = null; };
  EP.tryAttack = function (tgt, toT, d) {
    const key = MV.keyOf(this.def), has = AIR[key], s = this._mv;
    if (has && s && !this.attackState && (!(this.atkCd > 0) || more(this)) && this.state !== 'spawn' && (!s.force || s.force === has.id || (MORE[key] && s.force === MORE[key].id)) && A_.can(this, tgt, more(this) ? 0.01 : has.gap || A_.GAP.foe, true) && A_.room(1.2, false, 0.4)) {
      const m = s.force ? (s.force === has.id ? has : MORE[key]) : pick(this, key);
      const b = (this._ftUnder = !!this.burrowed); if (more(this)) this.atkCd = 0; this._airNow = true; s.force = m.id; if (b) this.burrowed = false;
      try { try0.call(this, tgt, toT, d); } finally { this._airNow = false; s.force = null; if (b) this.burrowed = true; }
      if (this.attackState) { took(this, m); return; }
    }
    // (one that hunts up there - skyhunt.js: whatever it does is counted with the rest, and not begun while enough of them are on their way)
    const sky = this._sky > 0 && !this.attackState && MV.aloft(tgt); if (sky && !(A_.room(0.6, false, 0.6) && A_.room(1.2, false, 0.6))) return;
    const r = try0.call(this, tgt, toT, d), S = this.attackState;
    if (sky && S) for (let i = 0; i < (S.kind === 'fa_crow' ? 3 : 1); i++) A_.room((S.wind || 0.45) + (OWN[S.kind] ? 0.3 : 0.15) + i * 0.5, true); if (sky && S) S.told = true;   // (a crow's beak comes three times)
    return r;
  };

  // ------------------------------------------------ those that fly or hang in the air: their older blows go for the body of one up there, not for the
  // floor under them (fieldfoes.js, fieldfoes_b.js ask these). Up there here: over AIR.H, however short a while
  MV.aloft = (t) => { if (!t || !t.isPlayer || t.probe || t.sheltered || A_.disabled) return false; const s = A_.stateOf(MV.who()); return !!s && s.t > 0; };
  // the mark of one, aimed at once (later: when it is told), let go of if the blow is broken off
  const marks = [];
  // (the older kinds of attack are not shown to the other screens as they run, foemoves.js aloud: the mark is, whoever it is of)
  for (const n of ['aim', 'lock', 'drop']) { const f = A_[n]; A_[n] = (...a) => MV.mirror(() => f(...a)); }
  MV.airMark = (e, S, tgt, o) => { const n = A_.aim(tgt, o); if (!o.later) A_.lock(n, A_.chest(tgt), o.T, o.from); marks.push({ e, S, n, end: A_.clock() + o.T + (o.later ? 0.5 : 0) }); return n; };
  const eu = E.update;
  E.update = function () { const r = eu.apply(this, arguments); for (let i = marks.length - 1; i >= 0; i--) { const m = marks[i]; if (A_.clock() >= m.end) marks.splice(i, 1); else if (!m.e.alive || m.e.attackState !== m.S) { marks.splice(i, 1); A_.drop(m.n); } } return r; };
  MV.V.airGust = (b, f, n, r0, r1, L) => {
    const s = V(f.z, 0, -f.x), u = V(); if (s.lengthSq() < 1e-4) s.set(1, 0, 0); s.normalize(); u.crossVectors(f, s);
    for (let i = 0; i < 70; i++) { const d = n * Math.sqrt(Math.random()), a = R(0, TAU), q = (r0 + (r1 - r0) * Math.min(1, d / L)) * Math.sqrt(Math.random()), v = Math.min(20, (n - d) / 0.3 + 1), x = cos(a) * q, y = sin(a) * q; G.fx.norm.spawn(b.x + f.x * d + s.x * x + u.x * y, b.y + f.y * d + s.y * x + u.y * y, b.z + f.z * d + s.z * x + u.z * y, f.x * v, f.y * v, f.z * v, R(0.3, 0.6), 0.16, 0.55, 0.9, 0.95, 1, 0.4, 0, 0.5); }
  };

  // ------------------------------------------------ what they share
  const flat = (a, b) => H.flat(b.x - a.x, b.z - a.z);
  // (plain: what is thrown by hand, no mark about them: what is seen of it is the body, the thing in the hand and the thing as it comes)
  // at (a, b) the mark with them, aimed at A.lk s (to: how long from then till it lands): true in the frame it is aimed. Down again by then: let go of
  const take = (e, A, o) => { A.air = o.plain ? 0 : A_.aim(o.t, { from: o.from, T: o.T, r: o.r, col: o.col, tall: o.tall }); const mr = more(e); A_.start(e, o.all, true, mr); e._airLeft = mr ? e._airLeft - 1 : row(e) - 1; A_.room(o.T + 0.4, true); A.ty = o.t.pos.y; };
  const low = (t) => { const f = H.floor(t.pos.x, t.pos.y, t.pos.z); return f != null && t.pos.y - f < 3; };
  const aimed = (e, A, tgt, T, from, at) => { if (low(tgt)) { A_.drop(A.air); A.air = 0; MV.end(e, 0.6); return false; } A.P = at || A_.lead(T, 1, tgt); A.lockYaw = true; A.yaw = Math.atan2(A.P.x - e.pos.x, A.P.z - e.pos.z); if (A.air) A_.lock(A.air, A.P, T, from); return true; };
  const stop = (A) => { if (A.air) MV.mirror(() => A_.drop(A.air)); };
  const turnTo = (e, A, dt) => { if (A.yaw !== undefined) e.yaw += U.wrapAngle(A.yaw - e.yaw) * Math.min(1, dt * 12); };
  // the way of a thing thrown from a so that it is at P in T s (g: how it falls): on past it, to the first thing in its way. At s seconds: way(o, s)
  const way = (o, s, p) => (p || V()).set(o.a.x + o.v.x * s, o.a.y + o.v.y * s - o.g * s * s / 2, o.a.z + o.v.z * s);
  const thrown = (a, P, T, g, most) => {
    const o = { a: a.clone(), v: P.clone().sub(a).multiplyScalar(1 / T), g, te: most || 2.4, wall: false }; o.v.y += g * T / 2;
    for (let s = 0, p = a.clone(); s < o.te; s += 0.05) { const q = way(o, s + 0.05), d = q.clone().sub(p), L = d.length() || 1e-3, h = G.world.raycast(p, d.multiplyScalar(1 / L), L); if (h) { o.te = s + 0.05 * h.t / L; o.wall = true; break; } p = q; }
    return o;
  };
  // whoever it has come by since a frame ago (r: how near their body)
  // (and nothing of the walls between where it goes by and who is there; looked at from a little before it, as it may lie on a wall by now)
  const near1 = (a, b, p) => { const d = b.clone().sub(a), l = d.lengthSq() || 1e-6; return a.clone().addScaledVector(d, c01(new THREE.Vector3(p.x, p.y + 1, p.z).sub(a).dot(d) / l)); };
  const free = (a, b, p, q) => { const d = a.clone().sub(b), m = d.length(); if (m > 1e-4) p = p.clone().addScaledVector(d, 0.25 / m); d.set(q.x, q.y + 1, q.z).sub(p); const l = d.length(); return l < 0.3 || !G.world.raycast(p, d.multiplyScalar(1 / l), l - 0.2); };
  const pass = (e, A, tgt, o, s, r, k, h) => { let got = false; const s1 = Math.min(s, o.te), s0 = A.s0 || 0; if (s1 <= s0) return false; A.s0 = s1; const a = way(o, s0), b = way(o, s1); MV.each(tgt, (t) => { if (A_.nearLine(a, b, t) < r && free(a, b, near1(a, b, t.pos), t.pos) && MV.once(A, t)) { hit(e, t, k, h); got = true; } }); return got; };
  const COL = {}, rgb = (h) => COL[h] || (COL[h] = new THREE.Color(h));
  const puff = (x, y, z, vx, vy, vz, life, s0, s1, col, a, g, dr) => { const c = rgb(col); FX().norm.spawn(x, y, z, vx, vy, vz, life, s0, s1, c.r, c.g, c.b, a, g === undefined ? -0.1 : g, dr === undefined ? 1.6 : dr); };

  // ------------------------------------------------ things in the air, on every screen: each { g, step(dt, t) -> false once it is over }
  const live = [], up0 = G.vfx.update, clr0 = G.vfx.clear, gone = (o) => { if (o.g && o.g.parent) o.g.parent.remove(o.g); };
  G.vfx.update = function (dt) { up0.apply(this, arguments); for (let i = live.length - 1; i >= 0; i--) { const o = live[i]; o.t += dt; if (!o.step(dt, o.t)) { live.splice(i, 1); gone(o); } } };
  G.vfx.clear = function () { clr0.apply(this, arguments); for (const o of live) gone(o); live.length = 0; };
  const out = (g, step, id) => { const o = { g, step, t: 0, id }; if (g) G.scene.add(g); live.push(o); return o; };
  let idN = 0; const newId = () => (idN = (idN + 1) % 1e5) + Math.round(G.game.time * 10) % 1e4 * 1e5;
  // a part of a body of that kind, as the one nearest to p has it
  const like = (key, p, get) => { let b = null, bd = 1e9; for (const e of E.list) if (MV.keyOf(e.def) === key && e.model && e.pos.distanceTo(p) < bd) { bd = e.pos.distanceTo(p); b = e; } const s = b && get(b); if (!s) return null; const c = s.clone(true); c.traverse((o) => { o.raycast = () => {}; }); c.position.set(0, 0, 0); c.rotation.set(0, 0, 0); c.scale.setScalar(1); const g = new THREE.Group(); g.add(c); g.scale.setScalar(size(b)); return g; };
  const lump = (geo, mat, s) => { const g = new THREE.Group(), m = new THREE.Mesh(geo, mat); m.castShadow = true; m.scale.setScalar(s); g.add(m); return g; };
  const rough = (n, k, q) => { const g = new THREE.IcosahedronGeometry(1, n), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), j = 1 + k * (sin(x * 3.1 + q) * sin(y * 2.7 + 0.4) + 0.5 * sin(x * 5.3 - y * 4.1 + z * 2.9)); p.setXYZ(i, x * j, y * j, z * j); } g.computeVertexNormals(); return g; };
  let rockG = null, gobG = null, gobM = null; const rockGeo = () => rockG || (rockG = rough(1, 0.17, 1.3)), gobGeo = () => gobG || (gobG = rough(2, 0.14, 2.1));
  const gobMat = () => { if (!gobM) { const lt = G.GFX && G.GFX.tex ? G.GFX.tex('lava') : null; gobM = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff7a28, emissiveIntensity: 3.2, roughness: 0.6 }); if (lt) gobM.emissiveMap = lt.map; } return gobM; };
  MV.WARM.push(() => new THREE.Mesh(gobGeo(), gobMat())); if (A_.warm) MV.WARM.push(() => A_.warm());
  const DUST = 0x8a7c68;
  // what is thrown, by its name: make(a) its shape, fly(o, p, v, dt) every frame of its way, end(p, wall) what is seen where it ends
  const THROW = {
    pike: {
      make: (a) => like('ff_pikeman', a, pikeOf), fly(o, p, v, dt) { o.g.quaternion.setFromUnitVectors(DOWN, v.clone().normalize()); let n = dt * 90; while (n > 0) { if (Math.random() < n) puff(p.x, p.y, p.z, R(-0.3, 0.3), R(-0.2, 0.3), R(-0.3, 0.3), 0.45, 0.1, 0.28, 0x8fa6a0, 0.3); n -= 1; } },
      end(p, wall) { if (wall) { FX().sparks(p, null, 7, 0xe0d8c0, 4); G.sfx.impact(p, 'metal'); } for (let i = 0; i < 12; i++) puff(p.x + R(-0.2, 0.2), p.y + R(-0.2, 0.2), p.z + R(-0.2, 0.2), R(-0.6, 0.6), R(0, 0.9), R(-0.6, 0.6), 0.8, 0.15, 0.5, 0x8fa6a0, 0.35); },
    },
    arm: {
      make: (a) => like('ff_mannequin', a, (e) => e.model.J.arms[1].sh), fly(o, p, v, dt) { const c = o.g.children[0]; o.g.rotation.y = Math.atan2(v.x, v.z); o.g.rotation.x += dt * 17; c.position.y = 0.28; },
      end(p, wall) { FX().debris(p, G.world.mats.rock, 4, 0.06, 2.4); FX().dust(p, null, 0xb8b0a4, 4); MV.S.airKnock(p); },
    },
    rock: {
      make: () => lump(rockGeo(), G.world.mats.rock, 0.56), fly(o, p, v, dt) { const m = o.g.children[0]; m.rotation.x += dt * 5; m.rotation.z += dt * 2.3; let n = dt * 40; while (n > 0) { if (Math.random() < n) puff(p.x + R(-0.4, 0.4), p.y + R(-0.4, 0.4), p.z + R(-0.4, 0.4), 0, R(-0.6, 0), 0, 0.7, 0.14, 0.5, DUST, 0.3); n -= 1; } },
      end(p) { FX().debris(p, G.world.mats.rock, 10, 0.28, 4.6); FX().dust(p, V(0, 0.4, 0), DUST, 11); if (MV.S.rockBreak) MV.S.rockBreak(p, 0.8); },
    },
    gob: {
      make: () => lump(gobGeo(), gobMat(), 0.3),
      fly(o, p, v, dt) { o.g.quaternion.setFromUnitVectors(UP, v.clone().normalize()); o.g.scale.set(1, 1.6, 1); o.g.children[0].rotation.y += dt * 9; let n = dt * 70; while (n > 0) { if (Math.random() < n) { FX().flame.spawn(p.x + R(-0.1, 0.1), p.y + R(-0.1, 0.1), p.z + R(-0.1, 0.1), 0, 0.2, 0, R(0.18, 0.32), 0.42, 0.14, 2.6, 0.95, 0.24, 0.8, -0.3, 1, 1.1, 0.3, 0.06); if (Math.random() < 0.35) FX().drops.spawn(p.x, p.y, p.z, R(-0.6, 0.6), R(-0.4, 0.4), R(-0.6, 0.6), 0.6, 0.024, 2.4, 0.8, 0.2, 9.8, 0.4, 0.03); } n -= 1; } },
      // (it flies apart all round, as far as it burns; and runs down through the air)
      end(p) { const r = GOB.r; FX().flash(p, 0xff8030, 22, 0.25, 9); FX().fireBurst(p, r * 0.5); MV.S.airGob(p, 1); for (let i = 0; i < 46; i++) { const u = R(-1, 1), a = R(0, TAU), q = Math.sqrt(1 - u * u), v = R(0.55, 1) * r / 0.2; FX().drops.spawn(p.x, p.y, p.z, q * cos(a) * v, u * v, q * sin(a) * v, R(0.35, 1.1), R(0.03, 0.065), 2.6, 0.85, 0.2, 8, 3.4, 0.03); } for (let i = 0; i < 6; i++) puff(p.x + R(-0.5, 0.5), p.y + R(-0.4, 0.4), p.z + R(-0.5, 0.5), R(-0.5, 0.5), R(0.4, 1.2), R(-0.5, 0.5), 1.3, 0.5, 1.7, 0x211c1a, 0.4, -0.25, 1.4); },
    },
  };
  MV.V.airThrow = (k, a, v, g, te, wall, id) => { const K = THROW[k], o = { a, v, g }, m = K.make(a) || lump(rockGeo(), G.world.mats.rock, 0.12), p = V(), q = V(); m.position.copy(a); const w = out(m, function (dt, t) { way(o, Math.min(t, this.te), p); this.g.position.copy(p); K.fly(this, p, q.set(v.x, v.y - g * t, v.z), dt); if (t < this.te) return true; K.end(p, wall && this.te === te); return false; }, id); w.te = te; };
  const send = (k, o, id) => MV.show('airThrow', k, o.a, o.v, o.g, o.te, o.wall ? 1 : 0, id);
  const DOWN = V(0, -1, 0);

  // ------------------------------------------------ the limbs of the bodies of fieldbody_*.js, laid over what they do (foemoves_f.js has the same): k how far
  const dO = () => new THREE.Object3D(), dA = { sh: dO(), el: dO(), hand: dO() }, dL = { hip: dO(), kn: dO(), an: dO() }, pole = V(), T1 = V(), T2 = V(), T3 = V(), QB = new THREE.Quaternion();
  const lay = (q, o, d, k) => { for (const ax of ['x', 'y', 'z']) q.to(o.rotation, ax, o.rotation[ax] + U.wrapAngle(d.rotation[ax] - o.rotation[ax]), k); };
  const arm = (q, A, P, x, y, z, px, py, pz, tw, k, dir) => { if (k <= 0) return; for (const n of ['sh', 'el', 'hand']) dA[n].rotation.order = A[n].rotation.order; dA.sh.position.copy(A.sh.position); HB.reach(dA, P, x, y, z, pole.set(px, py, pz), dir || null, tw || 0); lay(q, A.sh, dA.sh, k); lay(q, A.el, dA.el, k); lay(q, A.hand, dA.hand, k); };
  const armTo = (q, J, A, P, x, y, z, px, py, pz, tw, k) => { if (k <= 0) return; HB.toSpine(J, T3.set(x, y, z)); arm(q, A, P, T3.x, T3.y, T3.z, px, py, pz, tw, k); };
  const foot = (q, L, P, hy, fz, fy, pitch, fx, k) => { if (k <= 0) return; HB.step(dL, P, hy, fz, fy, pitch, fx); lay(q, L.hip, dL.hip, k); lay(q, L.kn, dL.kn, k); lay(q, L.an, dL.an, k); };
  const TP = V(), TD = V(), tf = V(), tx = V(), ty = V(), tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), te = new THREE.Euler();
  const tool = (q, J, g, x, y, z, d, f, k) => {
    if (k > 0) {
      HB.toSpine(J, TP.set(x, y, z)); HB.dirToSpine(J, TD.copy(d).normalize()); HB.dirToSpine(J, tf.copy(f));
      ty.copy(TD).negate(); tf.addScaledVector(ty, -tf.dot(ty)); if (tf.lengthSq() < 1e-6) tf.set(0, 0, 1); tf.normalize(); tx.crossVectors(ty, tf);
      tq.setFromRotationMatrix(tm.makeBasis(tx, ty, tf)); QB.copy(g.quaternion).slerp(tq, k); te.setFromQuaternion(QB, g.rotation.order);
      const r = g.rotation, rx = r.x, ry = r.y, rz = r.z; for (const ax of ['x', 'y', 'z']) q.to(g.position, ax, TP[ax], k);
      q.add(r, 'x', U.wrapAngle(te.x - rx)); q.add(r, 'y', U.wrapAngle(te.y - ry)); q.add(r, 'z', U.wrapAngle(te.z - rz));
    }
    TP.copy(g.position); TD.set(0, -1, 0).applyQuaternion(g.quaternion);
  };
  const grip = (q, A, P, s, px, py, pz, k) => { if (k > 0) arm(q, A, P, TP.x + TD.x * s, TP.y + TD.y * s, TP.z + TD.z * s, px, py, pz, 0, k, TD); };
  const turn3 = (q, o, x, y, z, k) => { q.to(o.rotation, 'x', x, k); q.to(o.rotation, 'y', y, k); q.to(o.rotation, 'z', z, k); };
  const hipsAt = (q, J, y, z, k) => { q.to(J.hips.position, 'x', 0, k); q.to(J.hips.position, 'y', y, k); q.to(J.hips.position, 'z', z, k); };
  const gone0 = (q, g, k) => { for (const ax of ['x', 'y', 'z']) q.to(g.scale, ax, 0.001, k); };
  const partOf = (e, n) => { const c = e._aPart || (e._aPart = {}); if (c[n] === undefined) c[n] = e.model.J.spine.children.find((g) => g.children.some((m) => m.geometry && m.geometry.name === n)) || null; return c[n]; };
  // how fast the body goes up (+) or down, as every screen sees it
  const rise = (e, q) => { if (q.dt > 0) { const y = e.pos.y, v = e._aY === undefined ? 0 : (y - e._aY) / q.dt; e._aY = y; e._aV = lerp(e._aV || 0, U.clamp(v, -30, 30), Math.min(1, q.dt * 25)); } return e._aV || 0; };

  // ================================================================ the pikeman: his half-pike thrown up, overarm; another of the kind comes to his hand out of the mist he is made of
  const PP = { L1: 0.45, L2: 0.44, ank: 0.074, T: 0.49, A1: 0.32, A2: 0.28, gripY: 0.098 };
  const pikeOf = (e) => { const K = e.model, J = K.J; if (K._pike === undefined) K._pike = J.spine.children.find((o) => !o.isMesh && o !== J.head && !J.arms.some((a) => a.sh === o) && o.children.length === 2 && o.children[0].isMesh && o.children[1].isMesh) || null; return K._pike; };
  const NEAR = 0.44, SWIFT = 1.3;   // (it is never there in less than NEAR s: softer at one close by)
  const TH = { W: 0.95, v: 26, r: 0.55, back: 1.25, all: 1.75 };
  const fly = (a, P, v) => Math.max(NEAR, a.distanceTo(P) / (v * SWIFT));
  MV.S.airHeave = (pos, v) => mk(pos, 0.5, v || 0.9, (k) => { k.nz({ buf: 'pink', f: [['bandpass', 480, 1, 1900, 0.14]], g: 1, a: 0.03, d: 0.16 }); k.nz({ t: k.t + 0.02, buf: 'brown', f: [['lowpass', 420]], g: 0.7, a: 0.01, d: 0.14 }); });
  MV.S.airKnock = (pos) => mk(pos, 0.4, 0.9, (k) => { k.nz({ f: [['bandpass', 620, 2]], g: 0.9, a: 0.001, d: 0.06 }); k.tn({ type: 'triangle', f0: 410, f1: 250, g: 0.5, a: 0.001, d: 0.1 }); });
  // (what is thrown, s after it was let go; where it met a body it is no more, and it goes with the one who threw it)
  const sentOut = [], struck = (id) => MV.mirror(() => MV.show('airThrowHit', id));
  MV.V.airThrowHit = (id) => { const o = live.find((x) => x.id === id && x.te); if (o) o.te = o.t; };
  const eu2 = E.update;
  E.update = function () { const r = eu2.apply(this, arguments); for (let i = sentOut.length - 1; i >= 0; i--) { const q = sentOut[i]; if (A_.clock() > q.end || q.A.over) sentOut.splice(i, 1); else if (!q.e.alive) { sentOut.splice(i, 1); q.A.over = true; struck(q.A.n); } } return r; };
  // one that throws (plain: with no mark about the one it is meant for - what is in its hands is the warning): nothing marks who it is for, the body and what is in its hand tell of it. o { id, W, v, r, g, k, kind, all, from(e), lo, R (how far off), hit }
  const wnd = (e, W) => Math.max(A_.WIND, W * (more(e) ? 0.66 : 0.9));   // (the wind-up of the first of a row, and of each after it)
  const thrower = (o) => ({
    id: o.id, gap: o.gap, stop, away: (A) => !!A.fl, pose: o.pose, fx: o.fx, own: o.own,
    can: (e, t, toT, d) => (d < (o.R || 24) && A_.open(o.from(e, e.yaw), A_.chest(t)) ? wnd(e, o.W) : null),
    begin(e, A, t) { take(e, A, { t, from: o.from(e, e.yaw), T: wnd(e, o.W), plain: true, all: o.all }); G.sfx.monster(e.pos, e.def.sound, e.def.pitch, 0.8); if (o.begin) o.begin(e, A); },
    update(e, A, dt, tgt) {
      turnTo(e, A, dt); if (!A.on) return MV.STAND;
      if (!A.fl) { const P0 = A_.chest(tgt), T = fly(o.from(e, e.yaw), P0, o.v), P = A_.lead(T, 1, tgt), a = o.from(e, Math.atan2(P.x - e.pos.x, P.z - e.pos.z)); if (!aimed(e, A, tgt, T, a, P)) return MV.STAND; A.T = T; A.fl = thrown(a, A.P, T, o.g || 0, o.burst ? T : 2.4); A.f0 = A.s; A.n = newId(); send(o.kind, A.fl, A.n); sentOut.push({ e, A, end: A_.clock() + A.fl.te }); MV.sound('airHeave', a, 1); if (o.sent) o.sent(e, A, a); }
      const s = A.s - A.f0;
      if (!o.burst) { if (!A.over && pass(e, A, tgt, A.fl, s, o.r + 0.35, o.k || 1, Object.assign({ src: 'ranged', from: A.fl.a, shake: 0.35 }, o.hit))) { A.over = true; struck(A.n); } }
      else if (!A.over && s >= A.fl.te) { A.over = true; const c = way(A.fl, A.fl.te); MV.each(tgt, (t) => { if (A_.near(c, t) < o.r + 0.3 && A_.open(c, t.eye)) hit(e, t, o.k || 1, Object.assign({ src: 'aoe', from: c, shake: 0.35 }, o.hit)); }); }
      if (A.s > Math.max(o.all - o.W, (A.over ? 0 : Math.min(A.fl.te, A.T + 0.6)) + A.f0)) MV.end(e); return MV.STAND;
    },
  });
  reg('ff_pikeman', thrower({
    id: 'airpike', kind: 'pike', W: TH.W, v: TH.v, r: TH.r, g: 5, all: TH.W + TH.back + 0.35, from: (e, y) => V(e.pos.x + sin(y) * 0.35, e.pos.y + 1.95 * size(e), e.pos.z + cos(y) * 0.35),
    // the pike swung up to his shoulder, its point to the sky, the other hand out toward you, all of him leaning back under it; the long step, and it is gone
    pose(e, J, q) {
      const w = q.ph ? 1 : ease(q.w * 1.5), th = q.ph ? 0.25 + 0.75 * ease(q.k / 0.13) : 0.25 * ease((q.w - 0.9) / 0.1), m = q.ph ? 1 - ease((q.k - TH.back) / 0.3) : ease(q.w * 5), b = w * (1 - th), tr = q.ph ? 0 : 0.008 * w * sin(q.gt * 41), pike = pikeOf(e), hy = 0.9 - 0.06 * b - 0.05 * th;
      hipsAt(q, J, hy, -0.12 * b + 0.16 * th, m); turn3(q, J.hips, 0, -0.5 * b + 0.3 * th, 0, m); turn3(q, J.spine, -0.42 * b + 0.3 * th + tr, -0.5 * b + 0.4 * th, 0.12 * b, m); turn3(q, J.head, -0.35 - 0.1 * b - 0.25 * th, 0.75 * b - 0.5 * th, 0, m);
      foot(q, J.L[0], PP, hy, -0.3 - 0.08 * b - 0.06 * th, 0, 0.4 * th, -0.1, m); foot(q, J.L[1], PP, hy, 0.26 + 0.12 * th, 0, 0, 0.1, m);
      if (!pike) return; const a = q.ph ? c01((q.k - TH.back + 0.35) / 0.35) : 0, out = q.ph ? 1 - ease(a) : 0, el = lerp(1.0, 0.85, th);
      if (!q.ph) { tool(q, J, pike, lerp(-0.34, -0.22, th), lerp(1.66, 2.0, th), lerp(-0.3, 0.4, th), T1.set(0.05, sin(el), cos(el)), T2.set(0, -cos(el), sin(el)), m); grip(q, J.arms[0], PP, 0, -0.9, 0.1, -0.5, m); }
      else armTo(q, J, J.arms[0], PP, lerp(-0.16, -0.3, a), lerp(1.1, 1.02, a), lerp(0.58, 0.3, a), -0.6, -0.7, -0.4, 0, m);
      gone0(q, pike, out); armTo(q, J, J.arms[1], PP, lerp(0.2, 0.38, th), lerp(1.95, 0.86, th), lerp(0.5, -0.12, th), lerp(0.9, 0.3, th), -0.3, lerp(-0.2, -1, th), 0, m);
    },
    fx(e, q) { if (q.ph && q.k > TH.back - 0.4 && q.k < TH.back && Math.random() < q.dt * 60) { const p = H.at(e.model.J.arms[0].hand, 0, -0.1, 0), y = R(-0.9, 1.2); puff(p.x + R(-0.15, 0.15), p.y + y, p.z + R(-0.15, 0.15), 0, -y * 0.9, 0, 0.5, 0.25, 0.08, 0x8fa6a0, 0.4); } },
  }));

  // ================================================================ the mannequin: takes its own left arm off at the shoulder and throws that; it is on it again after
  const PM = { L1: 0.445, L2: 0.42, ank: 0.07, T: 0.47, A1: 0.305, A2: 0.265, gripY: 0.09 }, MA = { W: 1.0, back: 1.15 };
  MV.S.airUnarm = (pos) => mk(pos, 0.6, 0.95, (k) => { for (let i = 0; i < 4; i++) k.nz({ t: k.t + i * 0.07, f: [['bandpass', k.vr(900 + 180 * i, 0.1), 6]], g: 0.5, a: 0.01, d: 0.05 }); k.nz({ t: k.t + 0.3, f: [['bandpass', 480, 2]], g: 1, a: 0.001, d: 0.06 }); k.tn({ t: k.t + 0.3, type: 'triangle', f0: 330, f1: 210, g: 0.5, a: 0.001, d: 0.1 }); });
  reg('ff_mannequin', thrower({
    id: 'airarm', kind: 'arm', W: MA.W, v: 24, r: 0.62, g: 6, all: MA.W + MA.back + 0.4, k: 1, from: (e, y) => V(e.pos.x + sin(y) * 0.3, e.pos.y + 1.9 * size(e), e.pos.z + cos(y) * 0.3), begin: (e) => MV.sound('airUnarm', e.centerPos()),
    pose(e, J, q) {
      const w = q.w, D = J.arms[1], g = q.ph ? 0 : ease(w / 0.34), off = q.ph ? 1 : ease((w - 0.4) / 0.14), up = q.ph ? 1 : ease((w - 0.5) / 0.3), th = q.ph ? 0.2 + 0.8 * ease(q.k / 0.11) : 0.2 * ease((w - 0.9) / 0.1), m = q.ph ? 1 - ease((q.k - MA.back) / 0.3) : ease(w * 6), jerk = q.ph ? 0 : 0.014 * sin(q.gt * 63) * bump(w, 0.2, 0.34, 0.4, 0.46), b = up * (1 - th);
      turn3(q, J.hips, 0, -0.25 * b + 0.2 * th, 0, m); turn3(q, J.spine, -0.3 * b + 0.34 * th + 0.1 * g * (1 - up), 0.3 * g * (1 - up) - 0.35 * b + 0.3 * th + jerk, 0, m); turn3(q, J.head, -0.55 * Math.max(up, 0.3 * g), 0.3 * b + 0.3 * g * (1 - up), 0.16, m);
      // (the right hand: across to the other arm, over its head with it, and through)
      const x = lerp(lerp(0.26, -0.2, up), -0.1, th), y = lerp(lerp(1.2, 1.98, up), 1.05, th), z = lerp(lerp(0.2, -0.22, up), 0.58, th), k = Math.max(g, up) * m; armTo(q, J, J.arms[0], PM, x, y, z, lerp(-0.8, -0.5, th), lerp(-0.5, 0.3, up) - 1.1 * th, lerp(0.2, -0.3, th), 0, k);
      if (!q.ph) {
        armTo(q, J, D, PM, 0.4, 1.02, 0.28, 1, -0.3, -0.3, 0, g * (1 - up)); HB.toSpine(J, T1.set(x, y, z)); const s = D.sh;
        for (const ax of ['x', 'y', 'z']) q.to(s.position, ax, lerp(s.position[ax] + (ax === 'x' ? 0.06 : 0) * off, T1[ax], up)); q.to(s.rotation, 'x', lerp(s.rotation.x, 2.5, up)); q.to(s.rotation, 'z', 0, up); q.to(D.el.rotation, 'x', -0.5, up);
      } else { const a = ease((q.k - MA.back + 0.2) / 0.16); gone0(q, D.sh, 1 - a); q.add(D.sh.position, 'x', 0.12 * (1 - a)); if (q.k >= MA.back - 0.05 && q.k - q.dt < MA.back - 0.05) MV.S.airKnock(e.centerPos()); }
    },
  }));

  // ================================================================ the rock warden: a boulder torn out of the floor, got up over its head and thrown with both arms
  const PK = { L1: 0.5, L2: 0.46, ank: 0.12, T: 1.0, A1: 0.58, A2: 0.58, gripY: 0.17 }, RB = 0.56, scaleOf = (J) => J.hips.parent.getWorldScale(T1).y || 1, Q0 = V();
  const overAt = (o, w, th, rb) => { const c1 = ease((w - 0.16) / 0.3), c2 = ease((w - 0.46) / 0.32); o.set(0, lerp(-rb * 0.98, rb * 1.5, c1), lerp(1.2, 1.0, c1)); o.lerp(T2.set(0, 2.75, -0.12), c2); o.z += 0.35 * sin(c2 * Math.PI); return o.lerp(T2.set(0, 2.85, 0.85), th); };
  reg('ff_rockwarden', thrower({
    id: 'airrock', kind: 'rock', W: 1.15, v: 17, lo: 0.5, r: RB, g: 9, all: 2.1, k: 1.1, from: (e, y) => V(e.pos.x + sin(y) * 0.65, e.pos.y + 2.75 * size(e), e.pos.z + cos(y) * 0.65),
    pose(e, J, q) {
      const rb = RB / scaleOf(J), w = q.ph ? 1 : q.w, dip = ease(w / 0.18), c1 = ease((w - 0.16) / 0.3), c2 = ease((w - 0.46) / 0.32), th = q.ph ? 0.3 + 0.7 * ease(q.k / 0.12) : 0.3 * ease((w - 0.92) / 0.08), k = q.ph ? 1 - ease((q.k - 0.45) / 0.45) : ease(w * 6), tr = q.ph ? 0 : 0.014 * c2 * sin(q.gt * 43), hy = lerp(0.96 - 0.34 * dip + 0.2 * c1 + 0.14 * c2, 0.9, th);
      hipsAt(q, J, hy, -0.12 * c2 * (1 - th) + 0.2 * th, k); turn3(q, J.hips, 0, 0, 0, k); turn3(q, J.spine, lerp(lerp(0.1 + 0.95 * dip - 0.5 * c1, -0.3, c2), 0.5, th) + tr, 0, tr, k); turn3(q, J.head, lerp(-0.3 - 0.3 * dip * (1 - c2) - 0.2 * c2, -0.7, th), 0, 0, k);
      foot(q, J.L[0], PK, hy, lerp(-0.16 - 0.16 * c2, -0.4, th), 0, 0.4 * th, -0.24, k); foot(q, J.L[1], PK, hy, lerp(0.14 + 0.12 * c2, 0.36, th), 0, 0, 0.24, k);
      overAt(Q0, w, th, rb); const fr = q.ph ? ease((q.k - 0.06) / 0.25) : 0;
      for (const A of J.arms) { const s = A.s; armTo(q, J, A, PK, s * lerp(rb * 0.9, 0.5, fr), Math.max(0.1, lerp(Q0.y - 0.12, 1.1, fr)), lerp(Q0.z - 0.1, 1.15, fr), s * 0.95, lerp(0.1, -0.1, c2), -0.5, s * 0.25, k); }
    },
    fx(e, q) {
      if (q.ph) return; const J = e.model.J, rb = RB / scaleOf(J), w = q.w, c = H.at(J.hips.parent, 0, 0.05, 1.18);
      if (w > 0.14) { const g = MV.on(e, 'airboulder', J.hips.parent, (o) => o.add(lump(rockGeo(), G.world.mats.rock, 1))); overAt(g.position, w, 0.3 * ease((w - 0.92) / 0.08), rb); g.scale.setScalar(rb); g.rotation.set(0.4 + 1.3 * w, 0.8, 0.3 * w); }
      if (w >= 0.16 && w - q.dt / q.W < 0.16) { if (MV.S.rockTear) MV.S.rockTear(c); FX().decal(V(c.x, e.pos.y + 0.02, c.z), UP, 'crack', RB * 3, true); FX().debris(c, G.world.mats.rock, 5, 0.12, 3); }
      if (Math.random() < q.dt * 60 * bump(w, 0.06, 0.18, 0.34, 0.5)) { const a = R(0, TAU), r = RB * R(0.7, 1.2); puff(c.x + cos(a) * r, c.y, c.z + sin(a) * r, cos(a) * 0.8, R(0.6, 1.6), sin(a) * 0.8, R(0.7, 1.2), 0.25, R(0.8, 1.4), DUST, 0.36); }
      if (w > 0.4 && Math.random() < q.dt * 40) { const p = H.at(J.hips.parent, R(-0.4, 0.4), overAt(Q0, w, 0, rb).y - rb * 0.7, Q0.z + R(-0.4, 0.4)); puff(p.x, p.y, p.z, R(-0.3, 0.3), 0, R(-0.3, 0.3), 0.8, 0.04, 0.035, 0x5e554a, 1, 11, 0.3); }
    },
  }));

  // ================================================================ the slag giant: a gob of its iron slung straight up off the end of its arm; where you were it flies apart
  const PL = { L1: 0.55, L2: 0.52, ank: 0.12, T: 1.0, A1: 0.66, A2: 0.64, gripY: 0.28 }, GOB = { r: 1.3 }, melt = (e) => e.model.mats && e.model.mats[1];
  MV.S.airGob = (pos) => mk(pos, 1.0, 0.95, (k) => { k.nz({ buf: 'brown', f: [['lowpass', 640]], g: 1, a: 0.001, d: 0.22 }); k.nz({ f: [['bandpass', 900, 1.1, 380, 0.14]], g: 0.9, a: 0.002, d: 0.16 }); k.nz({ t: k.t + 0.04, f: [['highpass', 2600], ['lowpass', 7000]], g: 0.45, a: 0.03, d: 0.7 }); });
  reg('ff_slag', thrower({
    id: 'airgob', kind: 'gob', burst: true, W: 0.95, v: 19, lo: 0.5, r: GOB.r, g: 10, all: 1.95, k: 0.9, col: 0xff6020, mark: GOB.r + 0.3, from: (e, y) => V(e.pos.x + sin(y) * 0.5, e.pos.y + 2.7 * size(e), e.pos.z + cos(y) * 0.5), sent: (e, A, a) => { if (MV.S.slagSling) MV.sound('slagSling', a); },
    // the club of its arm let down far behind it, the knees bent over it; then the whole of it straightens, and the arm goes over its head
    pose(e, J, q) {
      const b = q.ph ? 1 : ease(q.w * 1.6), sl = q.ph ? 0.3 + 0.7 * ease(q.k / 0.12) : 0.3 * ease((q.w - 0.86) / 0.14), k = q.ph ? 1 - ease((q.k - 0.5) / 0.44) : ease(q.w * 5), B = b * (1 - sl), tr = q.ph ? 0 : 0.01 * b * sin(q.gt * 36), hy = 1.04 - 0.26 * B + 0.07 * sl;
      q.to(J.hips.position, 'y', hy, k); q.to(J.hips.position, 'z', -0.1 * B + 0.06 * sl, k); turn3(q, J.hips, 0, -0.3 * B + 0.16 * sl, 0, k); turn3(q, J.spine, 0.62 * B - 0.3 * sl + tr, -0.4 * B + 0.2 * sl, 0.2 * B - 0.12 * sl, k); turn3(q, J.head, -0.85 * B - 0.5 * sl, 0.5 * B - 0.2 * sl, 0, k);
      foot(q, J.L[0], PL, hy, -0.3, 0, 0.45 * sl, -0.2, k); foot(q, J.L[1], PL, hy, 0.34, 0, 0, 0.2, k);
      const Rr = J.arms[0], th = lerp(-0.2 - 0.95 * b, 3.0, sl); J.hips.updateMatrix(); J.spine.updateMatrix(); T2.copy(Rr.sh.position).applyMatrix4(J.spine.matrix).applyMatrix4(J.hips.matrix);
      const L = 1.42 - 0.06 * B; armTo(q, J, Rr, PL, T2.x - 0.16 * (1 - sl), Math.max(0.46, T2.y - cos(th) * L), T2.z + sin(th) * L, -1, -0.1, -0.5, -0.25, k); armTo(q, J, J.arms[1], PL, lerp(0.7, 0.9, sl), lerp(2.0, 0.95, sl), lerp(1.0, -0.2, sl), 0.9, -0.2, -0.4, 0.3, k);
      if (melt(e)) q.add(melt(e), 'emissiveIntensity', 1.6 * b * k);
    },
    fx(e, q) { const h = e.model.J.arms[0].hand; if (q.ph && q.k > 0.2) return; if (Math.random() < q.dt * (q.ph ? 90 : 20 + 50 * q.w)) { const p = H.at(h, R(-0.2, 0.2), R(-0.45, 0), R(-0.2, 0.2)); FX().drops.spawn(p.x, p.y, p.z, R(-0.3, 0.3), q.ph ? 4 : 0, R(-0.3, 0.3), 0.7, 0.03, 2.4, 0.8, 0.2, 9.8, 0.3, 0.03); if (Math.random() < 0.6) FX().flameLick(p.x, p.y, p.z, 1.1, 0xff7a30); } },
  }));

  // ================================================================ the sentinel: the sun caught in the hollow of its shield, and thrown back up at you
  const PS = { L1: 0.44, L2: 0.43, ank: 0.08, T: 0.52, A1: 0.32, A2: 0.28, gripY: 0.105 }, S_Y = 1.01, SB = { W: 1.05, lock: 0.72, T: 0.3, r: 0.5 }, SUN = 0xffa040;
  MV.S.airSun = (pos, n) => mk(pos, 1.2, n ? 1 : 0.6, (k) => { if (!n) { k.tn({ type: 'triangle', f0: 210, f1: 640, g: 0.3, a: 0.8, d: 0.2 }); k.nz({ buf: 'pink', f: [['bandpass', 600, 2, 1900, 0.9]], g: 0.3, a: 0.7, d: 0.2 }); return; } for (const f of [612, 920, 1370]) k.tn({ type: 'triangle', f0: f, f1: f * 0.97, g: 0.18, a: 0.002, d: 0.5 }); k.nz({ f: [['bandpass', 1900, 0.9, 700, 0.3]], g: 0.9, a: 0.004, d: 0.34 }); k.tn({ f0: 130, f1: 60, g: 0.6, a: 0.002, d: 0.3 }); });
  MV.V.airRay = (a, b, T) => { let h = null; const v = b.clone().sub(a).normalize(); FX().flash(a, 0xffc070, 16, 0.25, 8); FX().sparks(b, v.clone().negate(), 8, 0xffc080, 4); MV.goOn(T, () => { h = G.vfx.hold(h, SUN, 0xfff0c0); h.set(a, b, SB.r); if (Math.random() < 0.5) { const p = a.clone().lerp(b, Math.random()); FX().add.spawn(p.x + R(-0.4, 0.4), p.y + R(-0.4, 0.4), p.z + R(-0.4, 0.4), v.x * 3, v.y * 3, v.z * 3, 0.4, 0.06, 0.015, 1.2, 0.6, 0.2, 0.9, 0, 0.5); } }); };
  const dishAt = (e, y) => V(e.pos.x + sin(y) * 0.35, e.pos.y + 1.95 * size(e), e.pos.z + cos(y) * 0.35);
  reg('ff_sentinel', {
    id: 'airray', stop,
    can: (e, t, toT, d) => (d < 28 && A_.open(dishAt(e, e.yaw), A_.chest(t)) ? SB.W : null),
    begin(e, A, t) { take(e, A, { t, from: dishAt(e, e.yaw), T: SB.lock, r: SB.r + 0.3, col: SUN, all: 2.3 }); MV.sound('airSun', e.centerPos(), 0); },
    update(e, A, dt, tgt) {
      turnTo(e, A, dt); if (!A.P && A.t >= SB.lock) { const P = A_.lead(SB.W - SB.lock, 1, tgt); A.a = dishAt(e, Math.atan2(P.x - e.pos.x, P.z - e.pos.z)); if (!aimed(e, A, tgt, SB.W - SB.lock, A.a, P)) return MV.STAND; }
      if (!A.on) return MV.STAND;
      if (!A.b) { A.b = A_.wayTo(A.a, A.P, 8); MV.show('airRay', A.a, A.b, SB.T); MV.sound('airSun', A.a, 1); }
      if (A.s < SB.T) MV.each(tgt, (t) => { if (A_.nearLine(A.a, A.b, t) < SB.r + 0.3 && MV.once(A, t)) hit(e, t, 1, { src: 'beam', from: A.a, shake: 0.3 }); });
      if (A.s > 1) MV.end(e); return MV.STAND;
    },
    // the spear's foot planted, the shield got up over its helm and laid back, its hollow to the sky; then tipped over at you with the light in it
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.45) / 0.45) : ease(q.w * 5), u = q.ph ? 1 : ease(q.w * 1.9), o = q.ph ? 1 : ease((q.w - 0.5) / 0.16), tr = q.ph ? 0.02 * Math.exp(-q.k * 6) * sin(q.k * 60) : 0.008 * u * sin(q.gt * 37), hy = 0.9 - 0.05 * o, sp = partOf(e, 'spear'), sh = partOf(e, 'shield');
      hipsAt(q, J, hy, 0.02 * u, k); turn3(q, J.hips, 0, 0.18 * o, 0, k); turn3(q, J.spine, -0.28 * u + 0.06 * o + tr, 0.16 * o, tr, k); turn3(q, J.head, -0.5 * u, -0.1 * o, 0, k);
      foot(q, J.L[0], PS, hy, -0.24, 0, 0, -0.13, k); foot(q, J.L[1], PS, hy, 0.2, 0, 0, 0.13, k);
      if (sh) { tool(q, J, sh, lerp(0.5, 0.2, u), S_Y + lerp(0.34, 0.86, u), lerp(0.2, 0.34, u), T1.set(0.1, lerp(-0.25, -0.65, o), lerp(-1, -0.75, o)), T2.set(0, lerp(1, 0.75, o), lerp(0.1, 0.66, o)), k); grip(q, J.arms[1], PS, 0, 1, -0.3, -0.3, k); }
      if (sp) { tool(q, J, sp, -0.48, 0.95, 0.12, T1.set(0.06, -1, 0), T2.set(0, 0, 1), k); grip(q, J.arms[0], PS, 0, -0.7, -0.3, -0.6, k); }
    },
    fx(e, q) { const sh = partOf(e, 'shield'); if (!sh || (q.ph && q.k > SB.T)) return; const w = q.ph ? 1 : q.w, p = H.at(sh, 0, 0.07, 0.12); FX().add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.05, 0.12 + 0.5 * w * w, 0.1 + 0.3 * w, 0.9 * w, 0.45 * w, 0.13 * w, 0.7, 0, 0); let n = q.ph ? 0 : q.dt * (14 + 50 * w); while (n > 0) { if (Math.random() < n) { const T = R(0.35, 0.6), x = R(-1.4, 1.4), y = R(1, 2.4), z = R(-1.4, 1.4); FX().add.spawn(p.x + x, p.y + y, p.z + z, -x / T, -y / T, -z / T, T, 0.05, 0.07, 1.15, 0.58, 0.2, 0.9, 0, 0); } n -= 1; } },
  });

  // ================================================================ the ice warden: both hands in the floor, and a great spike of ice heaved up out of it, aslant, at where you are
  const PI_ = { L1: 0.54, L2: 0.5, ank: 0.11, T: 0.95, A1: 0.66, A2: 0.68, gripY: 0.2 }, IP = { W: 1.05, lock: 0.84, go: 0.04, up: 0.16, r: 0.75, hold: 0.55 };
  let iceG = null, iceM = null;
  const iceGeo = () => { if (iceG) return iceG; let g = new THREE.CylinderGeometry(0.62, 1, 1, 7, 9); g.translate(0, 0.5, 0); const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i), a = Math.atan2(q.getZ(i), q.getX(i)), j = 1 + 0.16 * sin(a * 3 + y * 21) + 0.1 * sin(y * 47 + a * 2), top = y > 0.97 ? 0.12 : y > 0.86 ? 0.75 : 1; q.setX(i, q.getX(i) * j * top); q.setZ(i, q.getZ(i) * j * top); } g = g.toNonIndexed(); g.computeVertexNormals(); return (iceG = g); };
  const iceMat = () => iceM || (iceM = new THREE.MeshStandardMaterial({ color: 0x7fa9c8, emissive: 0x0a1822, roughness: 0.16, metalness: 0, flatShading: true, transparent: true, opacity: 0.93 }));
  MV.WARM.push(() => { const m = new THREE.Mesh(iceGeo(), iceMat()); m.scale.setScalar(0.05); return m; });
  MV.S.airIce = (pos, n) => mk(pos, 1.5, n ? 1 : 0.6, (k) => { if (!n) { k.nz({ buf: 'brown', f: [['bandpass', 150, 0.9, 420, 0.6]], g: 1, a: 0.3, d: 0.3 }); for (let i = 0; i < 9; i++) k.nz({ t: k.t + i * 0.075, f: [['bandpass', k.vr(2600, 0.4), 7]], g: 0.3, d: 0.03 }); return; } k.nz({ f: [['bandpass', 900, 0.9, 3200, 0.2]], g: 0.9, a: 0.01, d: 0.26 }); k.tn({ f0: 70, f1: 190, g: 0.8, a: 0.01, d: 0.22 }); for (let i = 0; i < 14; i++) k.nz({ t: k.t + 0.03 + i * R(0.02, 0.05), f: [['bandpass', k.vr(3300, 0.45), 7]], g: 0.45, d: 0.04 }); });
  const shape = (c, h, out) => { const P = [[0, 0, IP.r * 0.92, h, 0]]; for (let i = 0; i < 5; i++) { const a = i * 2.4 + c.x; P.push([sin(a) * IP.r * 0.75, cos(a) * IP.r * 0.75, IP.r * 0.45, h * (0.2 + 0.11 * i), a]); } return P; };
  MV.V.airIce = (c, to) => {
    const d = to.clone().sub(c), h = d.length(), g = new THREE.Group(), P = shape(c, h + 0.5); d.divideScalar(h || 1); g.quaternion.setFromUnitVectors(UP, d); const at = (y) => V(c.x + d.x * y, c.y + d.y * y, c.z + d.z * y); for (const [x, z, r, l, a] of P) { const m = new THREE.Mesh(iceGeo(), iceMat()); m.castShadow = true; m.position.set(x, -0.5, z); m.rotation.y = a; g.add(m); } g.position.copy(c); FX().decal(V(c.x, c.y + 0.02, c.z), UP, 'crack', 2.4, true); FX().iceBurst(V(c.x, c.y + 0.2, c.z), 18, 5, 1.3);
    out(g, function (dt, t) {
      const u = c01(t / IP.up), v = u * (2 - u); this.g.children.forEach((m, i) => m.scale.set(P[i][2], Math.max(0.01, P[i][3] * v), P[i][2]));
      if (u < 1) { const y = at(h * v); for (let i = 0; i < 3; i++) { const a = R(0, TAU); puff(y.x + cos(a) * 0.5, y.y - R(0, 1), y.z + sin(a) * 0.5, cos(a) * 2, R(0, 2), sin(a) * 2, 0.7, 0.3, 1, 0xd4dfe8, 0.4, 0.5); } }
      if (t < IP.up + IP.hold) return true; for (let y = 0.5; y < h; y += 1.5) FX().iceBurst(at(y), 7, 3.4, 1.2); G.sfx.breakObj(at(h * 0.5), 'glass'); return false;
    });
  };
  // where it comes out of the floor: some way to the side of under you, the warden's own side first, with nothing between there and you; null if nowhere
  const rootOf = (e, P, fy) => {
    const a0 = Math.atan2(e.pos.x - P.x, e.pos.z - P.z);
    for (const o of [3.4, 2.6]) for (const a of [0, 0.9, -0.9, 1.7, -1.7, 2.6, -2.6]) { const x = P.x + sin(a0 + a) * o, z = P.z + cos(a0 + a) * o, y = H.floor(x, fy + 1, z); if (y != null && Math.abs(y - fy) < 1.2 && Math.hypot(x - e.pos.x, z - e.pos.z) > 1.3 && A_.open(V(x, y + 0.3, z), P)) return V(x, y, z); }
    return null;
  };
  reg('ff_icewarden', {
    id: 'airice', stop, away: (A) => !!A.gone,
    can(e, t, toT, d) { const f = H.floor(t.pos.x, t.pos.y, t.pos.z); return d < 20 && f != null && Math.abs(f - e.pos.y) < 6 && rootOf(e, A_.chest(t), f) ? IP.W : null; },
    begin(e, A, t) { const P = A_.chest(t); take(e, A, { t, from: rootOf(e, P, H.floor(t.pos.x, t.pos.y, t.pos.z)) || H.onFloor(e.pos), T: IP.lock, r: IP.r + 0.3, col: 0x9ad8ff, all: 2.3 }); MV.sound('airIce', e.pos, 0); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 1.1, 0.8); },
    update(e, A, dt, tgt) {
      turnTo(e, A, dt);
      if (!A.P && A.t >= IP.lock) { const f = H.floor(tgt.pos.x, tgt.pos.y, tgt.pos.z), P = A_.lead(0.38, 1, tgt), c = f == null ? null : rootOf(e, P, f); if (!c) { A_.drop(A.air); A.air = 0; MV.end(e, 0.6); return MV.STAND; } if (!aimed(e, A, tgt, IP.W - IP.lock + IP.go + 0.1, c, P)) return MV.STAND; A.c = c; A.q = A_.wayTo(c.clone().setY(c.y + 0.3), A.P, 1.2); A.cr = H.ring(A, A.c, IP.r + 0.3, IP.W - IP.lock + IP.go, 0x9ac8e8); }
      if (!A.on) return MV.STAND;
      if (!A.gone && A.s >= IP.go) { A.gone = true; A.g0 = A.s; MV.show('airIce', A.c, A.q); MV.sound('airIce', A.c, 1); MV.sound('airIce', A.q, 1); }
      if (A.gone && A.s - A.g0 < IP.up + 0.12) { const u = c01((A.s - A.g0) / IP.up), b = A.c.clone().lerp(A.q, u * (2 - u)); MV.each(tgt, (t) => { if (A_.nearLine(A.c, b, t) < IP.r + 0.3 && MV.once(A, t)) hit(e, t, 1, { src: 'aoe', from: A.c, knock: 3, up: 2, shake: 0.4 }); }); }
      if (A.s > 1.05) MV.end(e); return MV.STAND;
    },
    // bent right down, its arms in the floor to the wrist, straining; then up with all of it, the arms torn out over its head
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.5) / 0.42) : ease(q.w * 5), dn = q.ph ? 1 : ease(q.w * 2.2), up = q.ph ? 0.15 + 0.85 * ease(q.k / 0.14) : 0.15 * ease((q.w - 0.9) / 0.1), tr = q.ph ? 0 : 0.016 * q.w * sin(q.gt * 45), hy = lerp(1.02 - 0.34 * dn, 1.1, up);
      hipsAt(q, J, hy, -0.12 * dn * (1 - up), k); turn3(q, J.hips, 0, 0, 0, k); turn3(q, J.spine, lerp(0.95 * dn, -0.28, up) + tr, 0, tr * 0.6, k); turn3(q, J.head, lerp(-0.5 * dn, -0.5, up), 0, 0, k);
      foot(q, J.L[0], PI_, hy, -0.14, 0, 0, -0.3, k); foot(q, J.L[1], PI_, hy, 0.12, 0, 0, 0.3, k);
      for (const A of J.arms) { const s = A.s; armTo(q, J, A, PI_, s * lerp(0.5, 0.8, up), lerp(0.12, 2.95, up) + tr * 2, lerp(0.85, 0.3, up), s * 0.9, lerp(0.3, -0.2, up), -0.5, s * 0.3, k); }
    },
    fx(e, q) { if (q.ph ? q.k > 0.25 : q.w < 0.25) return; for (const A of e.model.J.arms) if (Math.random() < q.dt * 40) { const p = H.at(A.hand, R(-0.2, 0.2), R(-0.3, 0), R(-0.2, 0.2)); puff(p.x, p.y, p.z, R(-0.7, 0.7), R(0.2, 1.1), R(-0.7, 0.7), 0.7, 0.25, 0.9, 0xd4dfe8, 0.3); if (q.ph) FX().iceBurst(p, 2, 3, 0.7); } },
  });

  // ================================================================ the rover: its arm up, and the cable shot off it, live: it stings you and hauls you down
  const CB = { W: 0.95, v: 27, r: 0.45, haul: 0.35 }, ARC = 0xbcd4ff, cables = [];
  const tipAt = (e, y) => V(e.pos.x + sin(y) * 0.45, e.pos.y + 1.75 * size(e) / 1.2, e.pos.z + cos(y) * 0.45);
  MV.S.airCable = (pos, n) => mk(pos, 0.9, n ? 1 : 0.7, (k) => { if (!n) { k.tn({ type: 'sawtooth', lp: 1400, f0: 120, f1: 520, g: 0.25, a: 0.7, d: 0.1 }); for (let i = 0; i < 6; i++) k.nz({ t: k.t + i * 0.12, f: [['bandpass', 2100, 8]], g: 0.4, d: 0.03 }); return; } k.nz({ buf: 'brown', f: [['lowpass', 700]], g: 1, a: 0.001, d: 0.1 }); k.nz({ t: k.t + 0.02, f: [['bandpass', 2400, 1.4, 4200, 0.4]], g: 0.6, a: 0.02, d: 0.4 }); for (let i = 0; i < 9; i++) k.nz({ t: k.t + 0.03 * i, f: [['bandpass', k.vr(3800, 0.3), 6]], g: 0.4, d: 0.02 }); });
  let plugG = null; const plug = () => { if (!plugG) { plugG = new THREE.ConeGeometry(0.09, 0.3, 8); } return lump(plugG, G.world.mats.iron || G.world.mats.rock, 1); };
  // out along the way to b at v, a moment there, and back. Caught: to whoever it was (their number), for as long as it hauls
  MV.V.airCable = (id, a, b, v) => { let h = null; const L = a.distanceTo(b), d = b.clone().sub(a).normalize(), o = out(plug(), function (dt, t) { const w = this.who === undefined ? null : A_.seen(this.who), s = this.who !== undefined ? 0 : t * v < L ? t * v : L - Math.max(0, t - L / v - 0.05) * 42; if (this.who !== undefined ? (this.ct += dt) > CB.haul : s < 0.2 && t * v > L) return false; const p = w ? V(w.x, w.y + 1, w.z) : a.clone().addScaledVector(d, Math.max(0.1, s)); h = G.vfx.hold(h, 'chain'); h.set(a, p, 0.045); this.g.position.copy(p); this.g.quaternion.setFromUnitVectors(UP, p.clone().sub(a).normalize()); if (Math.random() < dt * 45) { const q = a.clone().lerp(p, Math.random()); FX().arcBolt(q, a.clone().lerp(p, Math.random()), { col: ARC, w: 0.03, life: 0.08, rough: 0.2, branches: 0 }); FX().sparks(p, null, 2, 0xe4eeff, 3); } return true; }, id); o.ct = 0; };
  MV.V.airHaul = (id, who) => { const o = live.find((x) => x.id === id); if (o) o.who = who; };
  reg('ff_rover', {
    id: 'aircable', stop, away: (A) => !!A.fl,
    can: (e, t, toT, d) => (d < 24 && A_.open(tipAt(e, e.yaw), A_.chest(t)) ? wnd(e, CB.W) : null),
    begin(e, A, t) { take(e, A, { t, from: tipAt(e, e.yaw), T: wnd(e, CB.W), r: CB.r + 0.3, col: 0x9fbcff, all: 2.2 }); MV.sound('airCable', e.centerPos(), 0); },
    update(e, A, dt, tgt) {
      turnTo(e, A, dt); if (!A.on) return MV.STAND;
      if (!A.fl) { const P0 = A_.chest(tgt), T = Math.max(A_.HOLD + 0.03, tipAt(e, e.yaw).distanceTo(P0) / (CB.v * 1.8)), P = A_.lead(T, 1, tgt), a = tipAt(e, Math.atan2(P.x - e.pos.x, P.z - e.pos.z)); if (!aimed(e, A, tgt, T, a, P)) return MV.STAND; const b = A_.wayTo(a, A.P, 2.5), v = a.distanceTo(A.P) / T; A.fl = { a, v: A.P.clone().sub(a).multiplyScalar(1 / T), g: 0, te: a.distanceTo(b) / v }; A.id = newId(); MV.show('airCable', A.id, a, b, v); MV.sound('airCable', a, 1); }
      const s1 = Math.min(A.s, A.fl.te), s0 = A.s0 || 0;
      if (s1 > s0 && !A.got) { A.s0 = s1; const p = way(A.fl, s0), q = way(A.fl, s1); MV.each(tgt, (t) => { if (A.got || A_.nearLine(p, q, t) >= CB.r + 0.3 || !MV.once(A, t)) return; A.got = true; const n = hit(e, t, 1, { src: 'shock', from: A.fl.a, shake: 0.35 }); if (t.isPlayer) { const who = MV.who(); MV.mirror(() => MV.show('airHaul', A.id, who)); } }); }
      if (A.s > Math.max(1.15, A.fl.te + 0.5)) MV.end(e); return MV.STAND;
    },
    // settled back on its tracks, the arm run up to its whole length over it, the camera after it; the shot knocks it down on its springs
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.7) / 0.4) : ease(q.w * 2.6), b = q.ph ? bump(q.k, 0, 0.04, 0.08, 0.34) : 0, tr = q.ph ? 0 : 0.018 * q.w * sin(q.gt * 61);
      q.to(J.arm0.rotation, 'y', 0, k); q.to(J.a1.rotation, 'x', 0.12 + tr - 0.22 * b, k); q.to(J.a2.rotation, 'x', 0.34 - tr + 0.3 * b, k); q.to(J.a3.rotation, 'x', 0.1, k); q.add(J.body.rotation, 'x', -0.1 * k - 0.05 * b); q.add(J.body.position, 'y', -0.02 * k - 0.07 * b); q.to(J.pan.rotation, 'y', 0, k); q.to(J.cam.rotation, 'x', -0.75, k);
    },
    fx(e, q) { if (q.ph) return; const p = H.at(e.model.J.tip, 0, 0, 0), w = q.w; FX().add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.045, 0.05 + 0.2 * w, 0.04 + 0.14 * w, 0.5, 0.62, 0.95, 0.75 * w, 0, 0); if (Math.random() < q.dt * (5 + 22 * w)) FX().arcsOn(p, 0.12, 0.2, 1, ARC); },
  });

  // ================================================================ the scribe of the library: a blot of his ink flung up at you, as his old one is down
  const old = (MV.T.ff_scribe || []).find((m) => m.id === 'inkthrow'), nibAt = (e, y) => V(e.pos.x + sin(y) * 0.5, e.pos.y + 1.9 * size(e), e.pos.z + cos(y) * 0.5), INK = 0x121018;
  THROW.ink = {
    make: () => lump(gobGeo(), inkMat(), 0.24), fly(o, p, v, dt) { o.g.quaternion.setFromUnitVectors(UP, v.clone().normalize()); o.g.scale.set(1, 1.7, 1); o.g.children[0].rotation.y += dt * 8; let n = dt * 60; while (n > 0) { if (Math.random() < n) puff(p.x + R(-0.1, 0.1), p.y + R(-0.1, 0.1), p.z + R(-0.1, 0.1), R(-0.3, 0.3), R(-0.3, 0.3), R(-0.3, 0.3), 0.6, R(0.03, 0.07), 0.02, INK, 1, 9, 0.2); n -= 1; } },
    end(p) { for (let i = 0; i < 30; i++) { const u = R(-1, 1), a = R(0, TAU), q = Math.sqrt(1 - u * u), v = R(1, 4.5); puff(p.x, p.y, p.z, q * cos(a) * v, u * v, q * sin(a) * v, R(0.5, 1), R(0.04, 0.1), 0.02, INK, 1, 9, 0.8); } if (MV.S.inkBurst) MV.S.inkBurst(p); },
  };
  let inkM = null; const inkMat = () => inkM || (inkM = new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.2, metalness: 0, envMapIntensity: 0.6 }));
  if (old) {
    MV.WARM.push(() => new THREE.Mesh(gobGeo(), inkMat()));
    reg('ff_scribe', thrower({ id: 'airink', kind: 'ink', W: 0.95, v: 20, lo: 0.5, r: 0.45, g: 6, all: 1.9, hit: { slow: 2.5 }, from: nibAt, begin: (e) => { if (MV.S.inkDip) MV.sound('inkDip', e.centerPos()); }, sent: (e, A, a) => { if (MV.S.inkFling) MV.sound('inkFling', a); }, pose(e, J, q) { old.pose(e, J, q); q.add(J.spine.rotation, 'x', -0.3 * (q.ph ? 1 - ease((q.k - 0.4) / 0.4) : ease(q.w * 2))); }, fx: old.fx }));
  }

  // ================================================================ what is thrown overarm by those with a hand free for it: taken from about the hip, drawn far back behind the
  // head with the other arm out at you, the step, and over. o: P the body's measures, s the hand (0 right, 1 left), y how high the hips stand, at where it is taken from, T0 how long
  // he stays so after, grip: how far past the hand its middle is
  const overarm = (o) => (e, J, q) => {
    const P = o.P, g = o.s ? 1 : -1, w = q.w, tk = q.ph ? 1 : ease(w / 0.24), up = q.ph ? 1 : ease((w - 0.26) / 0.4), th = q.ph ? 0.3 + 0.7 * ease(q.k / 0.16) : 0.3 * ease((w - 0.88) / 0.12), m = q.ph ? 1 - ease((q.k - 0.55) / 0.4) : ease(w * 6), b = up * (1 - th), tr = q.ph ? 0 : 0.008 * up * sin(q.gt * 43), hy = o.y - 0.07 * b - 0.05 * th;
    hipsAt(q, J, hy, -0.13 * b + 0.16 * th, m); turn3(q, J.hips, 0, g * (0.5 * b - 0.3 * th), 0, m); turn3(q, J.spine, 0.2 * tk * (1 - up) - 0.4 * b + 0.32 * th + tr, g * (0.5 * b - 0.4 * th), -g * 0.1 * b, m); turn3(q, J.head, -0.3 * up - 0.2 * th, -g * (0.75 * b - 0.5 * th), 0, m);
    foot(q, J.L[0], P, hy, o.s ? 0.26 + 0.12 * th : -0.3 - 0.06 * th, 0, o.s ? 0 : 0.4 * th, -0.11, m); foot(q, J.L[1], P, hy, o.s ? -0.3 - 0.06 * th : 0.26 + 0.12 * th, 0, o.s ? 0.4 * th : 0, 0.11, m);
    // (th 0.3 as it leaves the hand, before him and over his head; then on down across him)
    const r = c01(th / 0.3), f = c01((th - 0.3) / 0.7), x = lerp(lerp(lerp(o.at[0], 0.44, up), 0.24, r), -0.06, f), y = lerp(lerp(lerp(o.at[1], 1.86, up), 2.02, r), 1.0, f), z = lerp(lerp(lerp(o.at[2], -0.36, up), 0.42, r), 0.5, f);
    armTo(q, J, J.arms[o.s], P, g * x, y, z, g * 0.9, lerp(-0.4, 0.2, up) - 0.9 * f, lerp(-0.3, -0.7, up), 0, m * tk); if (!o.one) armTo(q, J, J.arms[1 - o.s], P, -g * lerp(0.22, 0.38, th), lerp(1.75, 0.95, th), lerp(0.5, -0.1, th), -g * 0.9, -0.3, lerp(-0.2, -1, th), 0, m * up);
  };
  // where it leaves that hand
  const handAt = (s) => (e, y) => { const z = size(e), g = s ? 1 : -1; return V(e.pos.x + (sin(y) * 0.5 + cos(y) * g * 0.22) * z, e.pos.y + 2.06 * z, e.pos.z + (cos(y) * 0.5 - sin(y) * g * 0.22) * z); };
  // the thing in the hand, till it is let go
  const held = (s, key, make, o) => (e, q) => { const A = e.model.J.arms[s], g = MV.on(e, key, A.hand, (g0) => { const m = make(); m.scale.multiplyScalar(0.94); g0.add(m); g0.position.set(0, -0.15, 0.02); }); g.visible = !q.ph && q.w > 0.2; if (o) o(e, q, g); };

  // ---- the crumbled man of the broken world: a lump out of his own side
  const PHM = { L1: 0.45, L2: 0.42, ank: 0.08, T: 0.5, A1: 0.35, A2: 0.36, gripY: 0.1 }, chunk = () => { const S = G.GFX.shotGeo('glblock'), g = new THREE.Group(); for (const [x, y, z, k, a] of [[0, 0, 0, 1.55, 0.2], [0.13, 0.1, 0.03, 1.0, 0.9], [-0.1, -0.12, 0.06, 0.9, 1.7]]) { const m = new THREE.Mesh(S[0].g, G.world.mats.ceramic); m.scale.setScalar(k); m.position.set(x, y, z); m.rotation.set(a, a * 2, 0); m.castShadow = k > 1.2; g.add(m); } return g; };
  MV.S.airTear = (pos) => mk(pos, 0.5, 0.9, (k) => { for (let i = 0; i < 5; i++) k.nz({ t: k.t + i * 0.035, buf: 'pink', f: [['bandpass', k.vr(700 + 130 * i, 0.2), 3]], g: 0.6, a: 0.004, d: 0.05 }); k.nz({ t: k.t + 0.18, buf: 'brown', f: [['lowpass', 700]], g: 1, a: 0.004, d: 0.12 }); });
  THROW.chunk = {
    make: chunk, fly(o, p, v, dt) { o.g.rotation.x += dt * 9; o.g.rotation.z += dt * 4; if (Math.random() < dt * 30) puff(p.x + R(-0.15, 0.15), p.y + R(-0.15, 0.15), p.z + R(-0.15, 0.15), 0, R(-0.4, 0), 0, 0.5, 0.06, 0.2, 0xa09c94, 0.35); },
    end(p) { FX().debris(p, G.world.mats.ceramic, 9, 0.12, 4.2); FX().dust(p, V(0, 0.4, 0), 0xa09c94, 7); if (MV.S.rockBreak) MV.S.rockBreak(p, 0.5); },
  };
  reg('ff_halfman', thrower({ id: 'airchunk', kind: 'chunk', plain: true, W: 1.0, v: 19, r: 0.42, g: 8, all: 2.0, from: handAt(0), begin: (e) => MV.sound('airTear', e.centerPos()), pose: overarm({ P: PHM, s: 0, y: 0.92, at: [0.2, 1.12, 0.12] }), fx: held(0, 'airchunk', chunk) }));
  // ---- the block of the same place: the crumbs that hang over it, all five at the one up there, a little apart (a whole one only, as with its old way of it)
  const crumbs = (MV.T.ff_block || []).find((m) => m.id === 'blocks'), CR = { W: 1.05, v: 19, g: 6, n: 5, step: 0.075 };
  const crumbAt = (e, y, i) => { const z = size(e), x = (i - 2) * 0.34 * z; return V(e.pos.x + cos(y) * x, e.pos.y + (1.7 - 0.07 * Math.abs(i - 2)) * z, e.pos.z - sin(y) * x); };
  if (crumbs) reg('ff_block', {
    id: 'airblocks', stop, pose: crumbs.pose, fx: crumbs.fx, away: (A) => !!A.P,
    can: (e, t, toT, d) => (size(e) > 0.75 && d < 22 && A_.open(crumbAt(e, e.yaw, 2), A_.chest(t)) ? wnd(e, CR.W) : null),
    begin(e, A, t) { take(e, A, { t, from: crumbAt(e, e.yaw, 2), T: wnd(e, CR.W), r: 0.5, all: 2.1, plain: true }); A.i = 0; MV.sound('glLean', e.centerPos()); },
    update(e, A, dt, tgt) {
      turnTo(e, A, dt); if (!A.on) return MV.STAND;
      if (!A.P) { const a = crumbAt(e, e.yaw, 2), T = fly(a, A_.chest(tgt), CR.v); if (!aimed(e, A, tgt, T, a)) return MV.STAND; A.T = T; }
      while (A.i < CR.n && A.s >= A.i * CR.step) {
        const i = A.i++, a = crumbAt(e, A.yaw, i), at = A_.lead(A.T, 1, tgt).lerp(A.P, 0.5); at.x += cos(A.yaw) * (i - 2) * 0.16; at.z -= sin(A.yaw) * (i - 2) * 0.16; const v = at.sub(a).multiplyScalar(1 / A.T); v.y += CR.g * A.T / 2; const sp = v.length();
        H.shoot(e, 'glblock', a, v.divideScalar(sp), sp, { grav: CR.g, dmg: A_.most(e.dmg * 0.15, 1), radius: 0.34, swell: 1.5, life: 4 }); MV.sound('glSpit', a);
      }
      if (A.s > 1.1) MV.end(e); return MV.STAND;
    },
  });

  // ---- the two of the tower being built. He of the rivets, for one his gun will not be turned up at: the big spanner off his belt, end over end, with the hand
  // that is not at the trigger. He of the torch: the piece he has just cut off a plate, its edge still glowing
  const PRG = { L1: 0.445, L2: 0.43, ank: 0.07, T: 0.48, A1: 0.315, A2: 0.27, gripY: 0.09 }, PWD = { L1: 0.425, L2: 0.412, ank: 0.078, T: 0.5, A1: 0.325, A2: 0.275, gripY: 0.095 };
  const pieces = (key, L) => { const C0 = pieces.C || (pieces.C = {}), P = C0[key] || (C0[key] = L()), g = new THREE.Group(); for (const q of P) { const m = new THREE.Mesh(q.g, q.m()); m.castShadow = !q.hot; g.add(m); } g.children.forEach((m) => m.scale.setScalar(1.3)); return g; };
  let bareM = null; const iron = () => { if (!bareM) { bareM = new THREE.MeshStandardMaterial({ color: 0xd4d8da, metalness: 0.15, roughness: 0.55, emissive: 0x34383c }); if (HB.coat) { HB.coat(bareM, 'steel', { roughness: 0.55, metalness: 0.15 }); bareM.vertexColors = false; bareM.color.setHex(0xd4d8da); } } return bareM; }, slab = (pts, d, z) => { const S = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))), g = new THREE.ExtrudeGeometry(S, { depth: d, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 }); g.translate(0, 0, (z || 0) - d / 2); return g; };
  const spanner = () => pieces('spanner', () => {
    const jaw = (y, s, r) => { const P = [], n = 14; for (let i = 0; i <= n; i++) { const a = -1.05 + (TAU - 1.1) * i / n + Math.PI / 2 + 0.55; P.push([cos(a) * r, y + s * (sin(a) * r)]); } P.push([-r * 0.42, y + s * r * 0.1], [r * 0.42, y + s * r * 0.1]); return s < 0 ? P.reverse() : P; };
    return [{ g: slab([[-0.026, -0.2], [0.026, -0.2], [0.02, 0], [0.026, 0.2], [-0.026, 0.2], [-0.02, 0]], 0.022), m: iron }, { g: slab(jaw(0.24, 1, 0.074), 0.03), m: iron }, { g: slab(jaw(-0.235, -1, 0.06), 0.03), m: iron }];
  });
  const offcut = () => pieces('offcut', () => [{ g: slab([[-0.19, -0.13], [0.03, -0.18], [0.2, -0.1], [0.17, 0.09], [0.02, 0.16], [-0.16, 0.12]], 0.026), m: iron }, { g: slab([[0.03, -0.184], [0.204, -0.102], [0.174, 0.094], [0.02, 0.166], [0.015, 0.14], [0.145, 0.074], [0.17, -0.086], [0.03, -0.15]], 0.03), m: gobMat, hot: 1 }]);
  MV.WARM.push(spanner, offcut);
  MV.S.airHeft = (pos) => mk(pos, 0.45, 0.9, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', k.vr(1700, 0.1), 6]], g: 0.5, a: 0.003, d: 0.07 }); k.nz({ t: k.t + 0.09, buf: 'pink', f: [['bandpass', k.vr(2500, 0.1), 9]], g: 0.35, a: 0.003, d: 0.1 }); });
  const clank = (p, wall) => { FX().sparks(p, null, wall ? 9 : 5, 0xffd090, 5); G.sfx.impact(p, 'metal'); };
  THROW.spanner = { make: spanner, fly(o, p, v, dt) { o.g.rotation.y = Math.atan2(v.x, v.z) + Math.PI / 2; o.g.children.forEach((m) => { m.rotation.z -= dt * 17; }); if (Math.random() < dt * 40) puff(p.x, p.y, p.z, 0, 0, 0, 0.3, 0.05, 0.16, 0xd8dade, 0.3); }, end: clank };
  THROW.offcut = {
    make: offcut, fly(o, p, v, dt) { o.g.rotation.y = Math.atan2(v.x, v.z); o.g.rotation.x += dt * 11; o.g.rotation.z += dt * 3; if (Math.random() < dt * 45) FX().drops.spawn(p.x, p.y, p.z, R(-0.4, 0.4), R(-0.2, 0.5), R(-0.4, 0.4), R(0.3, 0.6), 0.02, 2.6, 1.0, 0.3, 9, 0.6, 0.03); if (Math.random() < dt * 22) puff(p.x, p.y, p.z, 0, R(0.1, 0.4), 0, 0.6, 0.06, 0.24, 0x4a4642, 0.35); },
    end(p, wall) { clank(p, wall); for (let i = 0; i < 16; i++) FX().drops.spawn(p.x, p.y, p.z, R(-3, 3), R(-1, 3), R(-3, 3), R(0.3, 0.7), 0.025, 2.6, 0.95, 0.25, 9.8, 0.5, 0.03); },
  };
  reg('ff_rigger', thrower({ id: 'airspanner', kind: 'spanner', W: 0.95, v: 21, r: 0.45, g: 7, all: 1.9, from: handAt(1), begin: (e) => MV.sound('airHeft', e.centerPos()), pose: overarm({ P: PRG, s: 1, y: 0.925, at: [0.2, 0.98, 0.06], one: true }), fx: held(1, 'airspanner', spanner) }));
  reg('ff_welder', thrower({ id: 'airoffcut', kind: 'offcut', W: 1.05, v: 20.5, r: 0.56, g: 8, all: 2.05, from: handAt(1), begin: (e) => MV.sound('airHeft', e.centerPos()), pose: overarm({ P: PWD, s: 1, y: 0.895, at: [0.24, 1.0, 0.1], one: true }), fx: held(1, 'airoffcut', offcut) }));

  // ================================================================ the ogre: down on its haunches, and up after you, the club brought over on top of you
  const LE = { W: 0.9, reach: 2.55, r: 1.35 };
  MV.S.airLeap = (pos) => mk(pos, 0.8, 1, (k) => { k.tn({ f0: 64, f1: 120, g: 0.9, a: 0.004, d: 0.22 }); k.nz({ buf: 'brown', f: [['lowpass', 420]], g: 1, a: 0.002, d: 0.26 }); k.nz({ t: k.t + 0.03, buf: 'pink', f: [['bandpass', 300, 0.9, 900, 0.3]], g: 0.7, a: 0.06, d: 0.34 }); });
  MV.V.airPush = (c) => { FX().dust(V(c.x, c.y + 0.1, c.z), V(0, 0.6, 0), 0x8a7a66, 14); FX().ring(V(c.x, c.y + 0.1, c.z), 2.2, 0x8a7a66, 0.35); FX().decal(V(c.x, c.y + 0.02, c.z), UP, 'crack', 2, true); };
  const clubAt = (e, y) => V(e.pos.x + sin(y) * 0.8, e.pos.y + LE.reach * size(e), e.pos.z + cos(y) * 0.8);
  reg('brute', {
    id: 'airleap', stop,
    can(e, t, toT, d) { const P = A_.chest(t), f = H.floor(t.pos.x, t.pos.y, t.pos.z); return d < 11 && e.grounded && P.y - e.pos.y < 24 && f != null && H.walk(t.pos.x, t.pos.z, f) && Math.abs(f - e.pos.y) < 2 && A_.roof(e.pos, 30) > P.y + 0.9 && A_.open(V(e.pos.x, e.pos.y + e.height * 0.8, e.pos.z), P) ? wnd(e, LE.W) : null; },
    begin(e, A, t) { take(e, A, { t, from: clubAt(e, e.yaw), T: wnd(e, LE.W), r: LE.r, all: 3.4 }); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 0.9, 1); },
    update(e, A, dt, tgt) {
      turnTo(e, A, dt); if (!A.on) return MV.STAND;
      if (!A.P) {
        const P0 = A_.chest(tgt), h = Math.max(1, P0.y - LE.reach * size(e) - e.pos.y + 0.15), g = 22 * G.gravK(), vy = Math.sqrt(2 * g * (h + U.clamp(A_.roof(e.pos, 34) - P0.y - 1, 0, 3))), T = Math.max(A_.HOLD + 0.05, (vy - Math.sqrt(Math.max(0, vy * vy - 2 * g * h))) / g), P = A_.lead(T, 1, tgt); if (!aimed(e, A, tgt, T, clubAt(e, e.yaw), P)) return MV.STAND;
        const d = Math.max(0, Math.hypot(P.x - e.pos.x, P.z - e.pos.z) - 0.8), f = flat(e.pos, P); A.T = T; A.f = f; A.v = Math.min(22, d / T); MV.show('airPush', H.onFloor(e.pos)); MV.sound('airLeap', e.pos); e.vel.set(0, 0, 0); e.leapUp(vy, V(e.pos.x + f.x * d, e.pos.y, e.pos.z + f.z * d), T * 2); A.fl = true;
      }
      // (the club comes over in the last of the way up: what it meets then, it knocks down)
      if (A.s >= A_.HOLD && A.s > A.T - 0.12 && A.s < A.T + 0.14) { const c = clubAt(e, A.yaw); if (!A.snd) { A.snd = true; MV.sound('airHeave', c, 1); G.vfx.slash(V(e.pos.x, c.y, e.pos.z), A.f, 1.6, 2.2, 0xb0a490, { r0: 0.7, tail: 0.6 }); } MV.each(tgt, (t) => { if (A_.near(c, t) < LE.r && E.reaches(e, t) && MV.once(A, t)) { const n = hit(e, t, 1, { shake: 0.5 }); } }); }
      if (!A.land && A.s > 0.3 && e.grounded) { A.land = A.s; MV.show('airPush', H.onFloor(e.pos)); MV.sound('airLeap', e.pos); MV.seen('thud', e.pos.clone(), 0.4); }
      if ((A.land && A.s > A.land + 0.7) || A.s > 4.5) MV.end(e);
      return !A.land && A.s < A.T ? { x: A.f.x, z: A.f.z, speed: A.v } : MV.STAND;
    },
    pose(e, J, q) {
      const v = rise(e, q), air = q.ph && (Math.abs(v) > 1.2 || q.k < 0.12) ? 1 : 0, s = (e._aS = q.ph && q.k > 0.05 ? lerp(e._aS || 0, air, Math.min(1, q.dt * 14)) : q.ph ? 1 : 0), w = q.ph ? 0 : ease(q.w * 1.5), hit = q.ph ? ease((14 - v) / 6) * s : 0, up = s * (1 - hit), ld = q.ph ? (1 - s) * (1 - ease((q.k - 1.4) / 0.6)) : 0, T = J.torso, a = J.arms[0], b = J.arms[1], tr = q.ph ? 0 : 0.012 * q.w * sin(q.gt * 40), c = w + ld * 0.8;
      q.add(J.hips.position, 'y', -0.42 * c); q.add(T.rotation, 'x', 0.55 * c - 0.35 * up + 0.5 * hit + tr); q.add(J.head.rotation, 'x', -0.75 * c - 0.35 * up - 0.3 * hit);
      J.L.forEach((l, i) => { q.add(l.hip.rotation, 'x', -0.95 * c + (i ? 0.35 : -0.1) * up - (i ? 0.7 : 0.5) * hit); q.add(l.kn.rotation, 'x', 1.45 * c + 0.3 * up + 1.0 * hit); });
      // (both hands: back and low, over the head on the way up, down through)
      for (const [m, sg] of [[a, 1], [b, -1]]) { const k = Math.max(w, s); q.to(m.sh.rotation, 'x', w ? 0.75 : lerp(-2.95, -0.85, hit), k); q.to(m.sh.rotation, 'z', sg * 0.12, k * 0.7); q.to(m.el.rotation, 'x', -0.35 - 0.3 * up, k); }
    },
  });

  // ================================================================ the worm: the floor works beside where you are over it, and all of it comes up out of it, mouth first, over to you
  const BR = { W: 1.05, lock: 0.97, r: 1.3, off: 2, past: 6, run: 12 };
  MV.S.airBreach = (pos, n) => mk(pos, 1.4, n ? 1 : 0.7, (k) => { if (!n) { k.nz({ buf: 'brown', f: [['lowpass', 190, 1, 420, 1]], g: 1, a: 0.6, d: 0.5 }); for (let i = 0; i < 12; i++) k.nz({ t: k.t + i * 0.085, f: [['bandpass', k.vr(700, 0.5), 3]], g: 0.3, d: 0.05 }); return; } k.tn({ f0: 58, f1: 150, g: 1, a: 0.004, d: 0.36 }); k.nz({ buf: 'brown', f: [['lowpass', 620]], g: 1, a: 0.002, d: 0.5 }); k.nz({ t: k.t + 0.05, f: [['bandpass', 520, 1, 1300, 0.4]], g: 0.6, a: 0.05, d: 0.45 }); });
  MV.V.airBreach = (c, h) => { FX().dust(V(c.x, c.y + 0.1, c.z), V(0, 1.4, 0), 0x6a5a48, 18); FX().debris(V(c.x, c.y + 0.3, c.z), G.world.mats.rock, 12, 0.22, 7); FX().decal(V(c.x, c.y + 0.02, c.z), UP, 'crack', 3, true); for (let i = 0; i < 46; i++) { const a = R(0, TAU), v = R(0.4, 1) * Math.sqrt(20 * h); puff(c.x + cos(a) * 0.5, c.y + 0.2, c.z + sin(a) * 0.5, cos(a) * R(0.2, 1.6), v, sin(a) * R(0.2, 1.6), R(0.8, 1.4), 0.09, 0.07, 0x4a3c2e, 1, 10, 0.1); } };
  const mawAt = (e) => V(e.pos.x, e.pos.y + 1.25 * size(e), e.pos.z);
  const riseT = (h) => { const g = 22 * G.gravK(), v = Math.sqrt(2 * g * (Math.max(1.5, h) + BR.past)); return (v - Math.sqrt(v * v - 2 * g * Math.max(1.5, h))) / g; };
  reg('worm', {
    id: 'airbreach', stop,
    can(e, t, toT, d) { const f = H.floor(t.pos.x, t.pos.y, t.pos.z); return d < 4.5 && f != null && Math.abs(f - e.pos.y) < 1.5 && H.walk(t.pos.x, t.pos.z, f) && A_.roof(V(t.pos.x, f, t.pos.z), 30) > t.pos.y + 1.5 ? BR.W : null; },
    begin(e, A, t, toT, d) { A.under = true; const a = d > 0.3 ? Math.atan2(-toT.x, -toT.z) : e.yaw; A.sx = sin(a) * BR.off; A.sz = cos(a) * BR.off; take(e, A, { t, from: H.onFloor(e.pos), T: BR.lock, r: BR.r + 0.2, col: 0xc07040, all: 3.5 }); MV.sound('airBreach', e.pos, 0); },
    update(e, A, dt, tgt) {
      e.surfaceT = 1.1;
      if (!A.on) {
        e.model.group.visible = false; if (Math.random() < dt * (10 + 30 * A.t)) FX().dust(V(e.pos.x + R(-0.6, 0.6), e.pos.y + 0.05, e.pos.z + R(-0.6, 0.6)), V(0, 1 + 1.5 * A.t, 0), 0x6a5a48, 2);
        const x = tgt.pos.x + A.sx - e.pos.x, z = tgt.pos.z + A.sz - e.pos.z, l = Math.hypot(x, z);
        if (!A.P) { if (A.t < BR.lock) return l > 0.05 ? { x: x / l, z: z / l, speed: Math.min(l / Math.max(dt, 1e-3), Math.max(BR.run, e.speed * 1.6)) } : MV.STAND; const h = A_.chest(tgt).y - e.pos.y, T = BR.W - BR.lock + riseT(h), P = A_.lead(T, 1, tgt), c = H.onFloor(e.pos); if (!aimed(e, A, tgt, T, c, P)) return MV.STAND; A.c = c; H.ring(A, c, BR.r + 0.2, BR.W - BR.lock, 0xb06020); }
        return MV.STAND;
      }
      if (!A.fl) {
        A.fl = true; e.burrowed = false; e.model.group.visible = true; e.emergeT = 0; e.pos.y = A.c.y; e.vel.set(0, 0, 0); const h = Math.max(1.5, A.P.y - A.c.y - 1.25 * size(e) + 1.1), vy = Math.sqrt(44 * G.gravK() * (h + BR.past)), D = Math.hypot(A.P.x - e.pos.x, A.P.z - e.pos.z), T = riseT(h); A.T = T; A.f = flat(e.pos, A.P); A.v = D / T; e.leapUp(vy, V(e.pos.x + A.f.x * D, e.pos.y, e.pos.z + A.f.z * D), T * 2); A.m0 = mawAt(e); MV.show('airBreach', A.c, h); MV.sound('airBreach', A.c, 1);
      }
      const m = mawAt(e), up = m.y > A.m0.y - 0.001; if (up && !A.top) MV.each(tgt, (t) => { if (A_.nearLine(A.m0, m, t) < BR.r + 0.2 && MV.once(A, t)) hit(e, t, 1, { src: 'melee', from: A.c, up: 3, shake: 0.5 }); }); else A.top = true; A.m0 = m;
      if (!A.land && A.s > 0.3 && e.grounded) { A.land = A.s; MV.show('airPush', H.onFloor(e.pos)); MV.sound('airLeap', e.pos); }
      if ((A.land && A.s > A.land + 0.5) || A.s > 4.5) MV.end(e);
      return !A.land && A.s < A.T ? { x: A.f.x, z: A.f.z, speed: A.v } : MV.STAND;
    },
    // (the mouth up, wide open, till it has no more way; over, and down head first; then level again)
    pose(e, J, q) {
      const v = rise(e, q); if (!q.ph) return; const air = Math.abs(v) > 0.8 || q.k < 0.1 ? 1 : 0, s = (e._aS = lerp(q.k < 0.03 ? 1 : e._aS || 0, air, Math.min(1, q.dt * 10))), dn = ease((1 - v) / 7), a = lerp(-1.5, 1.25, dn) * s;
      q.to(J.head.rotation, 'x', a, s); q.to(J.head.rotation, 'y', 0, s); q.to(J.head.rotation, 'z', 0.5 * sin(q.k * 7) * s * (1 - dn), s); const mo = (0.32 * (1 - dn) + 0.1) * s; q.add(J.mouth.scale, 'x', mo); q.add(J.mouth.scale, 'y', mo);
    },
    fx(e, q) { if (q.ph && Math.abs(e._aV || 0) > 2 && Math.random() < q.dt * 50) { const p = e.pos; puff(p.x + R(-0.4, 0.4), p.y + R(-1, 0.6), p.z + R(-0.4, 0.4), R(-0.4, 0.4), R(-0.5, 0.5), R(-0.4, 0.4), 0.8, 0.06, 0.05, 0x4a3c2e, 1, 9, 0.2); } },
  });
  // (under the floor it asks for its turn itself: enemies.js burrowMove never does)
  const bm0 = EP.burrowMove;
  EP.burrowMove = function (tgt, toT, d, dt, out) {
    if (this.burrowed && !this.erupt && !this.attackState && (!(this.atkCd > 0) || more(this)) && A_.can(this, tgt, more(this) ? 0.01 : A_.GAP.foe, true)) {
      if (d < 4.5 || (MORE.worm && d < 17)) { this.tryAttack(tgt, toT, d); if (this.attackState) { out.x = out.z = 0; return out; } }
    }
    const r = bm0.call(this, tgt, toT, d, dt, out);
    if (this.burrowed && !this.erupt && r && r.speed > 0 && MV.aloft(tgt)) r.speed = Math.max(r.speed, BR.run);   // (one that drifts off overhead is kept up with)
    return r;
  };
  // (the foes of a field's own file, read before this one, whose blow at one up there stands with the rest of theirs. plain: thrown by hand, no mark)
  for (const f of MV.AIRLATE || []) f({ reg, take, aimed, stop, turnTo, wnd, hit, thrower, THROW, lump });
  MV.airLive = live; MV.airKit = { reg: (k, m) => reg(k, m, MORE), thrower, take, aimed, turnTo, wnd, THROW, lump, rough, rockGeo, iceGeo, iceMat, puff, armTo, tool, grip, foot, turn3, hipsAt, partOf, size, more, DUST, SUN, ARC, PS, PI_ };

  // (what each is called where it is told what struck you, and in the book of foes: blame.js)
  MV.AIRNAME = { brute: ['airleap', '跳び叩き'], worm: ['airbreach', '噛み上げ'], ff_sentinel: ['airray', '陽光の反射'], ff_slag: ['airgob', '溶鉄弾'], ff_icewarden: ['airice', '氷柱'], ff_pikeman: ['airpike', '投げ槍'], ff_rockwarden: ['airrock', '投岩'], ff_rover: ['aircable', '電撃ケーブル'], ff_mannequin: ['airarm', '腕投げ'], ff_halfman: ['airchunk', '欠片投げ'], ff_block: ['airblocks', 'ブロックの連射'], ff_rigger: ['airspanner', 'スパナ投げ'], ff_welder: ['airoffcut', '鉄板投げ'] };

  // ================================================================ the yeti: an armful of snow dug up, held over its head in both hands, and thrown up; it bursts on whoever it strikes
  const SK = MV.snowKit;
  if (SK && MV.T.ff_yeti) {
    const r = 0.17 * SK.k;
    THROW.snow = {
      make: () => lump(SK.geo(), SK.mat(), SK.k), fly(o, p, v, dt) { o.g.rotation.x += dt * 6; o.g.rotation.z += dt * 2.5; let n = dt * 60; while (n > 0) { if (Math.random() < n) SK.flakes(p, null, 2, 0.7, r); n -= 1; } if (Math.random() < dt * 30) SK.cloud(p, null, 1, 0.25, 0.15, 0.35); },
      end(p) { SK.flakes(p, V(0, 1, 0), 40, 4.2, 0.35); SK.cloud(p, V(0, 0.3, 0), 10, 2, 0.4, 0.5); FX().debris(p, SK.chip(), 9, 0.12, 4); if (MV.S.nsSplat) MV.S.nsSplat(p); },
    };
    const act = (e, J, q) => { if (e.model.strike) e.model.strike('heave', q); };
    reg('ff_yeti', thrower({
      id: 'airsnow', kind: 'snow', plain: true, W: 1.0, v: 22, r, g: 9, all: 1.9, hit: { slow: 2 }, from: (e, y) => V(e.pos.x + sin(y) * 0.3, e.pos.y + 2.65 * size(e), e.pos.z + cos(y) * 0.3),
      begin(e) { if (MV.S.nsScoop) MV.sound('nsScoop', e.pos.clone()); }, sent(e, A, a) { if (MV.S.nsThrow) MV.sound('nsThrow', a); }, pose: act,
      fx(e, q) { if (q.ph || q.w > 0.66 || Math.random() > q.dt * 34) return; const p = H.at(e.model.J.arms[Math.random() < 0.5 ? 0 : 1].hand, 0, -0.2, 0); SK.flakes(p, null, 3, 0.9, 0.2); if (q.w < 0.4) SK.cloud(p, null, 1, 0.6, 0.15, 0.4); },
    }));
    ROW.ff_yeti = 5; UPK.ff_yeti = 1.3;
    MV.AIRNAME.ff_yeti = ['airsnow', '大雪玉'];
  }

  // ================================================================ the glowing wood: the spore man throws the ball off its nape; the toad's throat fills, and it spits what was in it
  const GK = MV.glowKit;
  if (GK && MV.T.ff_sporeman && MV.T.ff_toad) {
    const mats = {}, mat = (k, h) => mats[k] || (mats[k] = new THREE.MeshStandardMaterial({ color: 0x0c1206, emissive: h, emissiveIntensity: 2.1, roughness: 0.35 })), LM = [0.5, 0.95, 0.22], GS = 0.2;
    const light = (key, h, c) => ({
      make: () => lump(gobGeo(), mat(key, h), GS),
      fly(o, p, v, dt) { o.g.quaternion.setFromUnitVectors(UP, v.clone().normalize()); const w = 1 + 0.14 * sin(o.t * 26); o.g.scale.set(1 / w, 1.15 * w, 1 / w); let n = dt * 80; while (n > 0) { if (Math.random() < n) GK.mote(p.x + R(-0.12, 0.12), p.y + R(-0.12, 0.12), p.z + R(-0.12, 0.12), R(-0.3, 0.3), R(-0.5, 0.2), R(-0.3, 0.3), R(0.3, 0.7), 0.06, 1, c); n -= 1; } if (Math.random() < dt * 16) GK.mist(p, 1, 0.1, 0.25); },
      end(p) { GK.burst(p, 34, 4.2, 0.09, 1.2, c); GK.mist(p, 5, 0.5, 0.3); if (MV.S.shBurst) MV.S.shBurst(p); },
    });
    THROW.spore = light('spore', 0xa6f04a, LM); THROW.spit = light('spit', 0xff8a24, GK.AM); MV.WARM.push(() => new THREE.Mesh(gobGeo(), mat('spore', 0xa6f04a)));
    const act = (k) => (e, J, q) => { q.now = true; if (e.model.strike) e.model.strike(k, q); };
    reg('ff_sporeman', thrower({
      id: 'airspore', kind: 'spore', plain: true, W: 1.0, v: 21, r: 0.3, g: 3, all: 1.8, k: 1, from: (e, y) => V(e.pos.x + sin(y) * 0.35 - cos(y) * 0.2, e.pos.y + 1.85 * size(e), e.pos.z + cos(y) * 0.35 + sin(y) * 0.2),
      begin(e) { if (MV.S.shPick) MV.sound('shPick', e.centerPos()); }, sent(e, A, a) { if (MV.S.shThrow) MV.sound('shThrow', a); }, pose: act('puff'),
    }));
    const spit = thrower({
      id: 'airspit', kind: 'spit', plain: true, W: 1.0, v: 23, r: 0.3, g: 7, all: 1.8, k: 1, from: (e, y) => V(e.pos.x + sin(y) * 0.72 * size(e), e.pos.y + 0.82 * size(e), e.pos.z + cos(y) * 0.72 * size(e)),
      begin(e) { if (MV.S.toadFill) MV.sound('toadFill', e.centerPos()); }, sent(e, A, a) { if (MV.S.toadLick) MV.sound('toadLick', a); MV.show('airSpit', a); }, pose: act('tongue'),
      fx(e, q) { if (q.ph || q.w < 0.2 || Math.random() > q.dt * 30 * q.w) return; const m = GK.gate(e); GK.mote(m.x + R(-0.25, 0.25), m.y - 0.35 + R(-0.15, 0.15), m.z + R(-0.25, 0.25), 0, R(0.1, 0.4), 0, 0.5, 0.05, 0.9, GK.AM); },
    }), can0 = spit.can;
    spit.can = (e, ...a) => (GK.calm(e) && e.grounded ? can0(e, ...a) : null);   // (not out of a leap)
    MV.V.airSpit = (a) => GK.burst(a, 12, 2.4, 0.06, 1, GK.AM);
    reg('ff_toad', spit); ROW.ff_sporeman = ROW.ff_toad = 4; UPK.ff_sporeman = UPK.ff_toad = 1.15;
    MV.AIRNAME.ff_sporeman = ['airspore', '胞子の投げ玉']; MV.AIRNAME.ff_toad = ['airspit', '粘液吐き'];
  }
})();
