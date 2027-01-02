'use strict';
// What the strong foes of the elite hunt throw, spit and let fly at one who stays up in the air (hunt_air.js: their other blows at one up there, who
// begins and when; airguard.js: who is up there). Most of it out of the hand or the jaws of the one who sends it:
//  - HA.TH[id] (beside the other blow HA.T[id]; seven times in ten this one, never more than three running, and never the other twice running), or HA.T[id] itself
//    where that is marked thr. n throws in a row; W the wind-up of the first, W2 of each after it (s, AIR.WIND at the least); F how long the body takes to come
//    through it and back; v how fast it flies (m/s; softer at one close by: never there in less than T s), g how it falls, r how near the body it takes, fan: several at once [side, up, later (share of the way)];
//    tether: on a chain, hauled back from that far past; fuse: it bursts when it is as far off as you were
//  - It is in the hand till it is let go, and leaves from there. It is thrown at where they will be by the time it is there, going on as they are; on its way it
//    follows nobody. Missed, it goes on to the first thing in its way: sticks in it, or breaks on it.
//  - No mark at the one it is for: the body, what is in its hand, the sound and the thing itself tell of it.
//  - What flies is looked after here on its own (FLY), whatever becomes of the move; it goes with the one who threw it when that one falls, and with the area.
//  - Only the one it is thrown at is hurt. The pictures (HA.PT) are each page's own, from five words: in hand, let go, struck, off, sword down.
(function () {
  const H = G.Hunt, BS = G.bosses, A = G.Air, MV = G.FoeMoves, HA = G.HuntAir, U = G.U, V = U.V, R = U.rand, sin = Math.sin, cos = Math.cos, TAU = Math.PI * 2;
  if (!HA || !HA.kit) return;
  const { arm, to, add, legs4, mouth, QS, handAt, ORB, pj, at, sc, off, out, low, ease, lerp, c01, chained, m3, grp, face, spark, mote, gather, puff, glow, mat, tx, bone, iron, rock, ice, PG, owner } = HA.kit;
  const P = () => G.player, FX = () => G.fx, UP = V(0, 1, 0), TH = (HA.TH = {}), PT = (HA.PT = {}), SHARE = (HA.SHARE = 0.7), LIFE = 3.2, NEAR = 0.43;
  const real = (fn) => { let r; H.really(() => { r = fn(); }); return r; };

  // ------------------------------------------------ which of its two comes next
  HA.order = function (b) {
    const T = HA.T[b.def.id], X = TH[b.def.id]; if (!X) return [T];
    const l = b._htL || { k: '', n: 0 }, thr = l.k === 'a' || (!(l.k === 't' && l.n >= 3) && Math.random() < SHARE); return thr ? [X, T] : [T, X];
  };
  HA.took = function (b, D) { const k = D === TH[b.def.id] ? 't' : 'a', l = b._htL; b._htL = l && l.k === k ? { k, n: l.n + 1 } : { k, n: 1 }; };

  // ------------------------------------------------ the move: wound up, let go, come through, and again
  let num = 0; const FLY = (HA.FLY = []), HELD = [];
  const low1 = (b, a) => low() || MV.who() !== a.who || !!H.swapT || !!BS.swapMerc;
  function wind(b, a) {
    const D = a.D, i = ++a.i, W = Math.max(A.WIND, i ? D.W2 : D.W), st = (a.st = { i, W, t: 0, on: 0, f: -1, p: ++num });
    if (!i && D.plant) { a.plant = true; G.vfx.foeMove('htPlant', b.def.id, out(b, b.pos), 1, W); }
    const f = D.from(b, i); real(() => A.room(W + f.distanceTo(A.chest()) / D.v, true));
    G.vfx.foeMove('htWind', st.p, b.def.id, D === TH[b.def.id] ? 1 : 0, out(b, f), W, a.who, i, !b._airTold && !i ? 1 : 0); b._airTold = true; HELD.push({ b, a, st }); if (D.cry) D.cry(b, i);
  }
  const way = (o, s, p) => (p || V()).set(o.a.x + o.v.x * s, o.a.y + o.v.y * s - o.g * s * s / 2, o.a.z + o.v.z * s);
  // from a, so that it is at c in T s: on past it, to the first thing in its way (te), or as far as it may
  function sent(a, c, T, g, most) {
    const o = { a: a.clone(), v: c.clone().sub(a).multiplyScalar(1 / T), g, te: most, wall: false, n: null }; o.v.y += g * T / 2; const d = V(), ds = g ? 0.05 : most;
    for (let s = 0; s < most - 1e-6; s += ds) { const p = way(o, s), q = way(o, Math.min(most, s + ds)), L = d.copy(q).sub(p).length() || 1e-3, h = G.world.raycast(p, d.multiplyScalar(1 / L).clone(), L); if (h) { o.te = s + ds * h.t / L; o.wall = true; o.n = h.normal ? V(h.normal.x, h.normal.y, h.normal.z) : d.clone().negate(); break; } }
    return o;
  }
  // (where they are by then: reckoned over, for the way there is another by then)
  const aim = (f, D) => { let c = A.chest(), T = 0; for (let i = 0; i < 3; i++) { T = Math.max(D.T || NEAR, f.distanceTo(c) / D.v); c = A.lead(T, D.lead === undefined ? 1 : D.lead); } return { c, T }; };
  function loose(b, a, st) {
    const D = a.D; if (low1(b, a)) { st.on = 3; G.vfx.foeMove('htOff', st.p); return; }
    const f = out(b, D.from(b, st.i));
    real(() => {
      const { c, T } = aim(f, D), L = [], d = c.clone().sub(f), l = d.length() || 1, s = V().crossVectors(d, UP); if (s.lengthSq() < 0.01) s.set(1, 0, 0); s.normalize(); const u = V().crossVectors(s, d).normalize();
      for (const [x, y, k] of D.fan || [[0, 0, 0]]) L.push(sent(f, c.clone().addScaledVector(s, x).addScaledVector(u, y), T * (1 + (k || 0)), D.g || 0, D.fuse ? T : D.tether ? (l + D.tether) / l * T : LIFE));
      a.yaw = l > 0.5 ? Math.atan2(d.x, d.z) : b.yaw; st.to = c; st.on = 1; st.f = 0; a.free = D.tether ? L[0].te + 0.5 : 0;
      FLY.push({ b, a, D, who: a.who, p: st.p, L, t: 0, hit: false });
      G.vfx.foeMove('htGo', st.p, f, L.map((o) => o.v), D.g || 0, L.map((o) => Math.round(o.te * 1000) / 1000), L.map((o) => (o.wall ? 1 : 0)), L[0].n);
    });
    if (D.loose) D.loose(b, st);
  }
  HA.thrown = function (b, a, dt) {
    const D = a.D; if (a.i < 0) { b.pose = b.J.anim ? { n: null, k: 0 } : D.pose7 || 'idle'; wind(b, a); }
    const st = a.st; st.t += dt;
    if (!st.on) { b.face(P().pos, dt, 8); if (st.t >= st.W) loose(b, a, st); return false; }
    if (st.on === 3) { a.over = (a.over || 0) + dt; if (a.over > 0.3) { lift(b, a); return true; } return false; }
    if (st.on === 1) {
      st.f += dt; a.free -= dt; if (st.f < 0.2) b.face(V(b.pos.x + sin(a.yaw) * 5, 0, b.pos.z + cos(a.yaw) * 5), dt, 14); else b.face(P().pos, dt, 5);
      if (st.f < D.F0 || a.free > 0) return false;
      const more = a.i + 1 < a.n && !low1(b, a);
      if (more && real(() => A.room(Math.max(A.WIND, D.W2) + 0.45))) { wind(b, a); return false; }
      if (more && st.f < D.F0 + 0.9) return false;
      st.on = 2; st.r = 0;
    }
    // (come to rest; who put his sword down takes it up again)
    st.r += dt; if (a.plant && st.r > D.R0 * 0.5) lift(b, a); return st.r > D.R0;
  };
  const lift = (b, a) => { if (a.plant) { a.plant = false; MV.mirror(() => G.vfx.foeMove('htPlant', b.def.id, out(b, b.pos), 0, 0)); } };
  // what its body is told (hunt_air.js stand): a 0..1 wound up (the arm comes over in the last of it: wh), F 0..1 through and back, r 0..1 at rest after the last
  HA.standing = function (b, a) {
    const st = a.st, D = a.D, c = st.to ? V(st.to.x, st.to.y - off(b), st.to.z) : A.chest(), d = Math.hypot(c.x - b.pos.x, c.z - b.pos.z), x = st.on ? 1 : c01(st.t / st.W), F = st.on ? c01(Math.max(0, st.f) / D.F0) : 0;
    return { D, g: 1, a: x, wh: st.on ? 1 : ease((x - 0.84) / 0.16), F, h: st.on ? c01(F * 2) : 0, s: F > 0.5 ? (F - 0.5) * D.F0 : -1, e: Math.atan2(Math.max(0, c.y - H.tall(b) * 0.6 - (b.y || 0)), Math.max(0.5, d)), t: a.s, i: st.i, last: a.i + 1 >= a.n, r: st.on === 2 ? c01(st.r / D.R0) : st.on === 3 ? 1 : -1, w: st.on ? 9 : st.t };
  };

  // ------------------------------------------------ what is on its way
  const gone = (b) => b.dead || b._gone, word = (n, ...v) => MV.mirror(() => G.vfx.foeMove(n, ...v)), T0 = { pos: null }, p0 = V(), p1 = V();
  function fly(dt) {
    for (let i = HELD.length - 1; i >= 0; i--) { const { b, a, st } = HELD[i], cut = gone(b) || b.act !== a; if (cut && !st.on) word('htOff', st.p); if (cut) lift(b, a); if (cut || (st.on && a.st !== st)) HELD.splice(i, 1); }
    for (let i = FLY.length - 1; i >= 0; i--) {
      const f = FLY[i], D = f.D; if (gone(f.b)) { word('htOff', f.p); FLY.splice(i, 1); continue; }
      const t0 = f.t, q = A.players().find((x) => x.id === f.who); f.t += dt; let on = false, got = -1, gp = null;
      f.L.forEach((o, j) => {
        if (t0 >= o.te) return; const t1 = Math.min(f.t, o.te); if (t1 < o.te) on = true; if (f.hit || got >= 0 || !q || q.dead) return; T0.pos = q.pos;
        if (D.fuse ? t1 >= o.te : A.nearLine(way(o, t0, p0), way(o, t1, p1), T0) < D.r && (D.fuse || free(p0, p1, nearest(p0, p1, q.pos), q.pos))) { const c = way(o, t1); if (D.fuse && !(A.near(c, T0) < D.r && A.open(c, V(q.pos.x, q.pos.y + 1, q.pos.z)))) return; got = j; gp = nearest(p0, D.fuse ? c : p1, q.pos); }
      });
      if (got >= 0) { f.hit = true; hurt(f, gp); word('htHit', f.p, got, gp); if (D.fuse || D.tether || f.L.length < 2) on = false; else f.L[got].te = 0; }
      if (!on) FLY.splice(i, 1);
    }
  }
  // (and nothing of the walls between where it goes by and who is there; looked at from a little before it, as it may lie on a wall by now)
  const free = (a, b, p, q) => { const d = a.clone().sub(b), m = d.length(); if (m > 1e-4) p = p.clone().addScaledVector(d, 0.25 / m); d.set(q.x, q.y + 1, q.z).sub(p); const l = d.length(); return l < 0.3 || !G.world.raycast(p, d.multiplyScalar(1 / l), l - 0.2); };
  const nearest = (a, b, p) => { const c = V(p.x, p.y + 1, p.z), d = b.clone().sub(a), L = d.lengthSq() || 1e-6; return a.clone().addScaledVector(d, c01(c.sub(a).dot(d) / L)); };
  function hurt(f, c) {
    const b = f.b, D = f.D, T = HA.T[b.def.id], a0 = b.act, k = D.pow || T.pow || 1;
    const one = (t) => { if ((t.who === undefined ? MV.who() : t.who) !== f.who) return; b.act = f.a; try { b.hurtPlayer(A.most((D.dmg || T.dmg) * k, b.dmgScale), 'ranged', c, D.elem !== undefined ? D.elem : T.elem); } finally { b.act = a0; } };
    MV.each(MV.me(), one);
  }
  const tick0 = BS.tick, clear0 = BS.clear;
  BS.tick = function (dt) { const r = tick0.apply(this, arguments); if (FLY.length || HELD.length) fly(dt); return r; };
  BS.clear = function () { for (const f of FLY) word('htOff', f.p); for (const q of HELD) { if (!q.st.on) word('htOff', q.st.p); lift(q.b, q.a); } FLY.length = HELD.length = 0; return clear0.apply(this, arguments); };

  // ------------------------------------------------ the pictures, on every screen
  // PT[id]: make(o) its shapes, o.ms one for each that flies; hold(o, x, j, k, dt, p) in the hand (p) k 0..1 wound up; fly(o, x, j, p, v, dt) every frame of its way;
  // land(o, x, p, how) how: 0 spent, 1 on a wall, 2 on a body -> seconds it is still seen for; after(o, x, p, t, T) those. aim: it points where it goes, spin: it turns
  // over (rad/s). o.hand(): where the hand is now, o.you(): the one it is for
  const live = (HA.flying = []), pool = {}, up0 = G.vfx.update, clr0 = G.vfx.clear, q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), v0 = V(), v1 = V(), v2 = V();
  const kind = (id, x) => (x ? [PT[id], TH[id]] : [HA.P[id], HA.T[id]]);
  const done = (o) => { if (o.K.off) o.K.off(o); o.g.visible = false; if (o.g.parent) o.g.parent.remove(o.g); pool[o.key].push(o); };
  const handOf = (o) => { if (o.b && !o.b.dead && o.b.J) { const p = o.D.from(o.b, o.i); if (p && isFinite(p.x + p.y + p.z)) o.from.copy(p); } return o.from; };
  MV.V.htWind = function (n, id, x, from, W, who, i, tell) {
    const [K, D] = kind(id, x); if (!K || !K.make) return; const key = id + x, l = pool[key] || (pool[key] = []), o = l.pop() || { g: grp(), key, K, D, ms: null, fresh: true };
    if (o.fresh) { o.fresh = false; K.make(o); o.s0 = o.ms.map((m) => m.scale.x); o.hand = () => handOf(o); o.you = () => { const p = A.seen(o.who); return p ? v2.set(p.x, p.y + 1, p.z) : v2.copy(o.from); }; }
    Object.assign(o, { n, id, W, who, i, t: 0, st: 0, from: V(from.x, from.y, from.z), b: null, seed: (n * 7919) % 997, near: 99 }); o.b = owner(o); o.L = null; o.end = null;
    o.ms.forEach((m, j) => { m.visible = true; m.scale.setScalar(o.s0[j]); m.quaternion.identity(); }); o.g.visible = true; G.scene.add(o.g); live.push(o); if (K.start) K.start(o); held(o, 0);
    if (tell && MV.isMe(who) && G.ui && G.ui.toast) G.ui.toast(D.name + ' — ' + (D.way || '切り返せ'), 'warn');
  };
  const find = (n) => live.find((o) => o.n === n);
  function held(o, dt) {
    const K = o.K, k = c01(o.t / o.W), p = o.hand();
    o.ms.forEach((m, j) => { if (K.hold) return K.hold(o, m, j, k, dt, p); m.position.copy(p); m.scale.setScalar(Math.max(0.01, o.s0[j] * (K.grow ? K.grow(k, o) : 1))); lie(o, m, k); });
    if (K.glow && dt) K.glow(o, k, dt, p);
  }
  // as it lies in the hand: along it; what is thrown point first is brought round to you as the arm goes back
  function lie(o, m, k) {
    const J = o.D.jt && o.b && !o.b.dead ? o.D.jt(o.b, o.i) : null; if (J) { J.getWorldQuaternion(q0); if (o.K.turn) q0.multiply(o.K.turn); m.quaternion.copy(q0); }
    if (o.K.aim) { q1.setFromUnitVectors(UP, v1.copy(o.you()).sub(o.from).normalize()); m.quaternion.slerp(q1, J ? ease((k - 0.25) / 0.4) : 1); }
  }
  MV.V.htGo = function (n, a, vs, g, tes, walls, nrm) {
    const o = find(n); if (!o || o.st) return; held(o, 0); o.st = 1; o.t = 0; o.v = vs.map((v) => V(v.x, v.y, v.z)); o.nrm = nrm ? V(nrm.x, nrm.y, nrm.z) : null;
    o.L = o.ms.map((m, j) => ({ a: V(a.x, a.y, a.z), v: o.v[j] || o.v[0], g, te: tes[j] || tes[0], wall: walls[j], off: m.position.clone().sub(a), q: m.quaternion.clone(), ax: v1.crossVectors(UP, o.v[j] || o.v[0]).normalize().clone(), end: null }));
    if (o.K.let) o.K.let(o);
  };
  MV.V.htHit = function (n, j, p) { const o = find(n), w = o && o.L && o.L[j]; if (w && !w.end) land(o, j, V(p.x, p.y, p.z), 2); };
  MV.V.htOff = function (n) { const o = find(n); if (o) { live.splice(live.indexOf(o), 1); done(o); } };
  function land(o, j, p, how) { const m = o.ms[j], w = o.L[j]; m.position.copy(p); const T = (o.K.land && o.K.land(o, m, p, how)) || 0; w.end = { p, t: 0, T, how }; if (!T) m.visible = false; }
  function goes(o, dt) {
    let on = false; const K = o.K; o.t += dt;
    o.L.forEach((w, j) => {
      const m = o.ms[j];
      if (w.end) { const e = w.end; e.t += dt; if (e.t < e.T) { on = true; if (K.after) K.after(o, m, e.p, e.t, e.T); else if (e.how === 1) m.scale.setScalar(Math.max(0.01, o.s0[j] * (1 - ease((e.t - e.T + 0.35) / 0.35)))); } else m.visible = false; return; }
      on = true; const t = Math.min(o.t, w.te), p = way(w, t, v0).addScaledVector(w.off, 1 - ease(o.t / 0.16)), v = v1.set(w.v.x, w.v.y - w.g * t, w.v.z); m.position.copy(p);
      if (K.aim) { q1.setFromUnitVectors(UP, v2.copy(v).normalize()); m.quaternion.copy(w.q).slerp(q1, ease(o.t / 0.1)); } else if (K.spin) m.quaternion.setFromAxisAngle(w.ax, K.spin * o.t).multiply(w.q);
      if (K.fly) K.fly(o, m, j, p.clone(), v.clone(), dt);
      // (close by you: heard going past)
      if (!j) { const c = P().pos, d = Math.hypot(p.x - c.x, p.y - c.y - 1, p.z - c.z); if (d > o.near && o.near < 3.5) { o.near = -1; G.sfx.whoosh(0.35, 1.25); } else if (o.near > 0) o.near = d; }
      if (o.t >= w.te) land(o, j, way(w, w.te), w.wall ? 1 : 0);
    });
    return on;
  }
  // the sword of one who throws with the hand he holds it in: put down in the floor before him, and taken up again
  const PL = [], swordOf = (b) => { const h = b.J.arms && b.J.arms[1].hand, i = h ? h.children.indexOf(b.J.tip) : -1; return i > 0 ? h.children[i - 1] : null; };
  const putUp = (o) => { o.s.visible = true; if (o.c && o.c.parent) o.c.parent.remove(o.c); };
  MV.V.htPlant = function (id, at0, on, W) {
    const b = owner({ id, from: V(at0.x, at0.y, at0.z) }), i = PL.findIndex((o) => o.id === id && (!b || o.b === b)); if (i >= 0) { putUp(PL[i]); PL.splice(i, 1); } if (!on || !b) return;
    const s = swordOf(b); if (s) PL.push({ id, b, s, t: 0, W, c: null });
  };
  function planted(o, dt) {
    o.t += dt; if (o.b.dead || !o.b.root.parent || o.t > 14) return false; if (o.c || o.t < o.W * 0.3) return true;
    const s = o.s, c = (o.c = o.b._htSword || (o.b._htSword = s.clone(true))), y = o.b.yaw, f = o.b.root.position, k = sc(o.b); s.updateWorldMatrix(true, false); s.getWorldPosition(v0); c.visible = true; s.visible = false;
    c.position.set(v0.x, v0.y, v0.z); c.scale.copy(s.scale).multiplyScalar(k); c.rotation.set(Math.PI / 2, y, 0, 'YXZ'); G.scene.add(c);
    const g = V(v0.x, G.world.floorBelow(v0.x, v0.y, v0.z), v0.z); if (!(g.y > -50)) g.y = f.y; FX().debris(g, G.world.mats.rock, 7, 0.12, 3); FX().dust(g, UP, 0x8a8276, 5); G.sfx.impact(g, 'metal'); return true;
  }
  G.vfx.update = function (dt) {
    up0.apply(this, arguments); const d = dt * (G.game.enemyTimeScale === undefined ? 1 : G.game.enemyTimeScale);
    for (let i = PL.length - 1; i >= 0; i--) if (!planted(PL[i], d)) { putUp(PL[i]); PL.splice(i, 1); }
    for (let i = live.length - 1; i >= 0; i--) { const o = live[i]; let on = false; try { if (o.st) on = goes(o, d); else { o.t += d; on = o.t < o.W + 1.5; if (on) held(o, d); } } catch (e) { console.error(e); } if (!on) { live.splice(live.indexOf(o), 1); done(o); } }
  };
  G.vfx.clear = function () { clr0.apply(this, arguments); for (const o of live) done(o); live.length = 0; for (const o of PL) putUp(o); PL.length = 0; };
  MV.WARM.push(() => { const a = grp(); for (const K of [...Object.values(PT), ...Object.keys(HA.T).filter((k) => HA.T[k].thr).map((k) => HA.P[k])]) { const o = { g: grp(a), ms: null }; K.make(o); } return a; });

  // ------------------------------------------------ how a body throws
  // the parts of one that stands on two legs: the arm it throws with (i), the other, its trunk
  const man = (b, i) => { const J = b.J, r = J.arms.r ? [J.arms.l, J.arms.r] : J.arms; return { m: r[i], o: r[1 - i], sd: i ? 1 : -1, hips: J.hips, torso: J.torso, head: J.head, legs: J.legs.map((l) => l.hp || l), s: (J.hipY || 2.3) / 2.3 }; };
  const limb = (A, e, el, z, k) => { to(A.sh.rotation, 'x', -1.57 - e, k); to(A.sh.rotation, 'z', z, k); to(A.el.rotation, 'x', el, k); };
  // Overarm: the hand goes to where it takes it (t: [how high the arm, the elbow, how far out]), up and back behind the head, the other held out at you, the trunk wound back
  // from the hips; over in the last of it, off a long step; down across the body, and up again
  function hurl(b, J, q, i, o) {
    o = o || {}; const M = man(b, i), t = o.t || [-0.95, -0.5, 0.25], take = ease(q.a / 0.22), C = ease((q.a - 0.3) / 0.42), W = q.wh, D = ease(q.F / 0.34), B = 1 - ease((q.F - 0.45) / 0.55), k = take * B, sd = M.sd, c = C * (1 - W), tr = 0.02 * C * (1 - W) * sin(q.t * 41), pw = o.pw || 1;
    const back = Math.max(2.3, q.e + 1.1), rel = q.e + 0.25, thr = q.e - 1.45, e = lerp(lerp(lerp(t[0], back, C), rel, W), thr, D) + tr;
    limb(M.m, e, lerp(lerp(lerp(t[1], -1.35, C), -0.08, W), -0.75, D), sd * lerp(lerp(lerp(t[2], 0.5, C), 0.12, W), -0.45, D), k);
    limb(M.o, lerp(lerp(-0.7, q.e * 0.8 + 0.05, C), -1.2, W), lerp(-0.5, -0.12, C) - 1.1 * W, -sd * lerp(0.35, 0.5, W), k * (o.ok === undefined ? 1 : o.ok));
    to(M.torso.rotation, 'y', sd * pw * lerp(lerp(lerp(o.ty || 0, 0.95, C), -0.6, W), -0.95, D), k); to(M.torso.rotation, 'x', pw * lerp(lerp(lerp(o.tx || 0.12, -0.28 - 0.22 * q.e, C), 0.26 - 0.3 * q.e, W), 0.55, D), k); to(M.torso.rotation, 'z', sd * -0.16 * c, k);
    to(M.head.rotation, 'x', -q.e * 0.65 - 0.3 * W * (1 - D) - 0.25 * D, k); to(M.head.rotation, 'y', -sd * pw * lerp(0.75 * C, -0.4, W) * (1 - D), k);
    add(M.hips.position, 'z', M.s * (-0.2 * c + 0.28 * W * B)); add(M.hips.position, 'y', M.s * (-0.16 * c - 0.1 * W * B)); to(M.hips.rotation, 'y', sd * lerp(0.3 * C, -0.22, W), k);
    if (!o.fl) { to(M.legs[i].rotation, 'x', lerp(0.3 * C, 0.5, W), k); to(M.legs[1 - i].rotation, 'x', lerp(-0.25 * C, -0.55, W), k); } else { to(M.legs[0].rotation, 'x', 0.3 + 0.35 * W, k); to(M.legs[1].rotation, 'x', 0.3 + 0.2 * C, k); }
  }
  // A staff reared back over the shoulder in both hands and brought down at you: th how far its head is tipped forward of upright
  function staff(b, J, q) {
    const a = ease(q.a / 0.7), W = q.wh, B = 1 - ease((q.F - 0.4) / 0.6), k = ease(q.a / 0.2) * B, e = lerp(lerp(-0.2, 1.15, a), 0.35 + 0.5 * q.e, W) + 0.02 * a * (1 - W) * sin(q.t * 37), tx = lerp(-0.26 * a - 0.15 * q.e * a, 0.3 - 0.25 * q.e, W), th = lerp(-0.75 * a, Math.max(0.35, 1.35 - q.e), W) + 0.35 * ease(q.F / 0.3) * B, el = lerp(-0.7 * a, -0.1, W);
    limb(J.arms[1], e, el, 0.2, k); to(J.arms[1].hand.rotation, 'x', th + 1.57 + e - el - tx, k); limb(J.arms[0], lerp(-0.6, q.e * 0.7 + 0.3, a) - 0.9 * W, lerp(-0.4, -0.7, a), -0.35, k);
    to(J.torso.rotation, 'x', tx, k); to(J.torso.rotation, 'y', lerp(0.55 * a, -0.45, W), k); to(J.head.rotation, 'x', -q.e * 0.65, k); add(J.hips.position, 'z', J.hipY / 2.6 * (-0.3 * a * (1 - W) + 0.35 * W * B)); add(J.hips.position, 'y', J.hipY / 2.6 * (0.3 * a * (1 - W) - 0.15 * W * B)); for (const l of J.legs) to(l.rotation, 'x', lerp(0.2, 0.65, W), k);
  }
  // Spat: the neck drawn back and up, the throat filling behind shut teeth; the head thrown out at you with the jaws wide
  function spew(b, J, q, n) {
    const s = QS(b), D = ease(q.a / 0.72), W = q.wh, B = 1 - ease((q.F - 0.35) / 0.65), h = J.heads[n], k = ease(q.a / 0.2) * B, sh = 0.02 * D * (1 - W) * sin(q.t * 46), c = D * (1 - W);
    to(h.neck.rotation, 'x', lerp(lerp(0, -0.95 - 0.4 * q.e, D), -q.e * 0.95 - 0.05, W) + sh, k); to(h.neck.rotation, 'y', 0, k); add(h.neck.position, 'z', s * (-0.3 * c + 0.3 * W * B)); to(h.head.rotation, 'x', lerp(0.75 * D, -0.12, W), k); to(h.jaw.rotation, 'x', lerp(0.04 + 0.22 * ease(q.a * 2 - 1), 1.05, W), k);
    to(J.body.rotation, 'x', lerp(-0.1 * D, -0.22 - 0.15 * q.e, D) + 0.16 * W * B, k); add(J.body.position, 'z', s * (-0.22 * c + 0.3 * W * B)); add(J.body.position, 'y', s * (-0.12 * c)); legs4(J, lerp(-0.35 * D, 0.1, W), lerp(0.3 * D, 0.5, W), lerp(0.35 * D, 0.05, W), -0.25 * D, k); add(J.tail.rotation, 'x', (-0.35 * c + 0.3 * W) * B);
  }
  const jaws = (b, n) => at(b.J.heads[n].head, 0, -0.12 * QS(b), 0.95 * QS(b));
  const FL = { orange: [2.4, 0.95, 0.26], blue: [0.35, 0.9, 2.2] };
  // the tail a burning thing leaves behind it, and what goes up where it breaks
  const burn = (p, v, c, n, s, dt) => { let m = dt * n; while (m > 0) { if (Math.random() < m) FX().flame.spawn(p.x + R(-0.1, 0.1), p.y + R(-0.1, 0.1), p.z + R(-0.1, 0.1), v.x * 0.12 + R(-0.3, 0.3), v.y * 0.12 + R(0, 0.5), v.z * 0.12 + R(-0.3, 0.3), R(0.22, 0.42), s, s * 0.3, c[0], c[1], c[2], 0.85, -0.3, 1); m -= 1; } };
  const smoke = (p, n, dt, c) => { if (Math.random() < dt * n) puff(p, c || [0.15, 0.13, 0.12], 1, 0.3, 0.18, 0.9); };
  // the light about a burning thing: soft to its edge, no shell round it
  const halos = {}; const halo = (x, k, c, r, a) => { const M = halos[k] || (halos[k] = new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: c, transparent: true, opacity: a || 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); const s = new THREE.Sprite(M); s.scale.setScalar(r * 2); x.add(s); return s; };
  const core = (o, k1, c1, k2, c2, r) => { const x = grp(o.g); x.add(grp()); m3(x, PG().sph, glow(k1, c1, 1), r * 0.5, r * 0.5, r * 0.5); halo(x, k2, c2, r * 2.1); halo(x, k1, c1, r * 1.05, 0.9); return x; };
  const lumpG = {}; const lump = (k, n, j, q) => { if (lumpG[k]) return lumpG[k]; const g = new THREE.IcosahedronGeometry(1, n), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + j * (sin(x * 3.1 + q) * sin(y * 2.7 + 0.4) + 0.5 * sin(x * 5.3 - y * 4.1 + z * 2.9)); p.setXYZ(i, x * f, y * f, z * f); } g.computeVertexNormals(); return (lumpG[k] = g); };

  // ================================================================ the hound: a piece of a gravestone clawed out of the ground, taken in its teeth, and slung with a toss of the head
  const stoneG = () => { if (lumpG.grave) return lumpG.grave; const s = new THREE.Shape(); s.moveTo(-0.3, -0.3); s.lineTo(-0.12, -0.38); s.lineTo(0.02, -0.25); s.lineTo(0.17, -0.34); s.lineTo(0.3, -0.16); s.lineTo(0.3, 0.16); s.quadraticCurveTo(0.28, 0.42, 0, 0.44); s.quadraticCurveTo(-0.28, 0.42, -0.3, 0.16); const g = new THREE.ExtrudeGeometry(s, { depth: 0.13, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1, steps: 1, curveSegments: 6 }); g.translate(0, 0, -0.065); return (lumpG.grave = g); };
  TH.houndlord = {
    name: '墓石投げ', W: 1.25, W2: 0.95, F0: 0.5, v: 24, g: 9, T: 0.46, r: 0.95, far: 24, jt: (b) => b.J.heads[0].head,
    from: (b) => mouth(b), cry: (b, i) => { G.sfx.monster(b.pos, i ? 'snarl' : 'roar', i ? 0.6 : 0.5, 0.9); G.sfx.impact(b.pos, 'stone'); }, loose: (b) => { G.sfx.whoosh(0.5, 0.7); G.sfx.monster(b.pos, 'snarl', 0.9, 0.7); },
    pose(b, J, q) {
      const s = QS(b), n = J.heads[0], W = q.wh, B = 1 - ease((q.F - 0.35) / 0.65), dig = ease(q.a / 0.1) * (1 - ease((q.a - 0.36) / 0.1)), dn = ease(q.a / 0.3) * (1 - ease((q.a - 0.48) / 0.24)), up = ease((q.a - 0.48) / 0.26) * (1 - W), k = B, st = sin(c01(q.a / 0.36) * TAU * 2), tr = 0.03 * up * sin(q.t * 44);
      to(J.body.rotation, 'x', lerp(0.3 * dn - 0.12 * up, -0.42 - 0.22 * q.e, W), ease(q.a / 0.12) * k); add(J.body.position, 'y', s * (-0.5 * dn - 0.28 * up + 0.22 * W) * k); add(J.body.position, 'z', s * (-0.3 * up + 0.35 * W) * k); to(J.body.rotation, 'y', 0.35 * up - 0.28 * W * (1 - ease(q.F / 0.5)), k);
      to(n.neck.rotation, 'x', lerp(0.95 * dn + 0.5 * up, -0.55 - 0.75 * q.e, W) + tr, ease(q.a / 0.12) * k); to(n.neck.rotation, 'y', lerp(0.75 * up, -0.3, W), k); to(n.head.rotation, 'z', 0.45 * up, k); to(n.head.rotation, 'x', lerp(0.3 * dn, -0.35, W), k);
      to(n.jaw.rotation, 'x', q.F > 0 ? 0.9 * (1 - ease(q.F / 0.6)) : q.a < 0.4 ? 0.1 + 0.6 * ease((q.a - 0.24) / 0.1) : 0.3, k);
      legs4(J, lerp(-0.55 * dn - 0.35 * up, -0.55, W), lerp(0.35 * dn + 0.45 * up, 0.5, W), lerp(0.9 * dn + 0.55 * up, 0.5, W), -0.35 * (dn + up), ease(q.a / 0.12) * k);
      add(J.legs[1].hp.rotation, 'x', (-0.55 + 0.6 * st) * dig); add(J.legs[1].kn.rotation, 'x', (0.35 - 0.55 * st) * dig); add(J.tail.rotation, 'x', (-0.5 * up + 0.4 * W) * k);
    },
  };
  PT.houndlord = {
    spin: 8, make(o) { const x = grp(o.g); m3(x, stoneG(), rock(), 1, 1, 1); const d = mat('groove', 0x2c2824); m3(x, PG().box, d, 0.05, 0.34, 0.02, 0, 0.1, 0.092); m3(x, PG().box, d, 0.22, 0.05, 0.02, 0, 0.17, 0.092); o.ms = [x]; },
    hold(o, x, j, k, dt, p) {
      const fy = (o.b ? o.b.root.position.y : p.y - 1) + 0.06, g = ease((k - 0.42) / 0.07), r = ease((k - 0.06) / 0.28); if (o.b) { o.b.J.heads[0].head.getWorldQuaternion(q0); q1.setFromAxisAngle(v1.set(1, 0, 0), 1.45); x.quaternion.setFromAxisAngle(UP, o.b.yaw).multiply(q1).slerp(q0, g); }
      x.position.set(p.x, lerp(fy - 0.5 + 0.5 * r, p.y, g), p.z); x.visible = k > 0.05;
      if (k < 0.38 && Math.random() < dt * 60) { const c = V(p.x + R(-0.3, 0.3), fy + 0.05, p.z + R(-0.3, 0.3)); FX().debris(c, rock(), 1, 0.07, 3); puff(c, [0.34, 0.29, 0.23], 1, 0.9, 0.22); } if (k > 0.5 && Math.random() < dt * 14) FX().debris(p, rock(), 1, 0.04, 0.6);
    },
    fly(o, x, j, p, v, dt) { if (dt && Math.random() < dt * 30) puff(p, [0.42, 0.37, 0.31], 1, 0.3, 0.12, 0.5); },
    land(o, x, p) { FX().debris(p, rock(), 13, 0.19, 5); puff(p, [0.5, 0.46, 0.4], 8, 1.7, 0.28); G.sfx.impact(p, 'stone'); return 0; },
  };

  // ================================================================ the king of bones: splinters come together in his free hand into a spear, and it is thrown overarm
  TH.boneking = {
    name: '骨槍投げ', W: 1.0, W2: 0.72, v: 33, g: 4, T: 0.44, r: 0.8, far: 26, jt: (b) => b.J.arms[0].hand,
    from: (b) => handAt(b, 0, -0.12), cry: (b, i) => { if (!i) G.sfx.monster(b.pos, 'roar', 0.4, 0.8); G.sfx.impact(b.pos, 'bone'); }, loose: () => G.sfx.whoosh(0.45, 1.15),
    pose: (b, J, q) => hurl(b, J, q, 0, { t: [-0.35, -1.25, 0.15], tx: 0.2 }),
  };
  PT.boneking = {
    aim: true, grow: (k) => ease(k / 0.3), make(o) { const x = grp(o.g); m3(x, PG().cyl8, bone(), 0.042, 1.25, 0.042, 0, -0.1, 0); m3(x, PG().cyl8, bone(), 0.03, 0.9, 0.03, 0.05, -0.1, 0.02, 0, 0, 0.07); m3(x, PG().cone, bone(), 0.085, 0.72, 0.05, 0, 0.86, 0); m3(x, PG().sph, bone(), 0.085, 0.07, 0.075, 0.04, -0.75, 0); m3(x, PG().sph, bone(), 0.08, 0.07, 0.075, -0.045, -0.75, 0); for (let i = 0; i < 4; i++) m3(x, PG().cone, bone(), 0.024, 0.24, 0.024, i % 2 ? 0.06 : -0.06, 0.42 - i * 0.12, 0, 0, 0, i % 2 ? -2.3 : 2.3); o.ms = [x]; },
    glow(o, k, dt, p) { if (k < 0.4) gather(p, [0.8, 0.72, 0.55], 0.5, dt, 0.8, 0.05); if (k < 0.35 && Math.random() < dt * 16) FX().debris(p, bone(), 1, 0.06, 1); },
    fly(o, x, j, p, v, dt) { if (dt && Math.random() < dt * 40) puff(p, [0.7, 0.66, 0.56], 1, 0.2, 0.05, 0.35); },
    land(o, x, p, how) { spark(p, [1, 0.9, 0.7], 8, 4, 0.05); FX().debris(p, bone(), how === 1 ? 4 : 10, 0.13, 4); puff(p, [0.72, 0.68, 0.58], 5, 1.2, 0.2); G.sfx.impact(p, 'bone'); if (how !== 1) return 0; x.position.copy(p).addScaledVector(v1.copy(o.v[0]).normalize(), -0.75); return 1.6; },
  };

  // ================================================================ the warlock: fire of the nether, off the head of his staff
  TH.warlock = {
    name: '冥火の玉', W: 1.0, W2: 0.7, v: 25, r: 0.85, far: 26, from: ORB, cry: (b) => G.sfx.magic(b.pos, 'dark'), loose: (b) => { G.sfx.fire(b.pos, true); G.sfx.whoosh(0.35, 0.9); }, pose: staff,
  };
  const ember = (k1, c1, k2, c2, r) => ({ grow: (k) => ease((k - 0.1) / 0.75), make(o) { o.ms = [core(o, k1, c1, k2, c2, r)]; } });
  PT.warlock = Object.assign(ember('nef', 0xe0b0ff, 'nef2', 0x8030ff, 0.27), {
    glow(o, k, dt, p) { gather(p, [0.75, 0.25, 1.2], k, dt, 0.9); burn(p, v0.set(0, 0, 0), [0.9, 0.3, 1.9], 14 + 30 * k, 0.16 + 0.28 * k, dt); },
    fly(o, x, j, p, v, dt) { x.scale.setScalar(1 + 0.12 * sin(o.t * 47)); burn(p, v, [0.9, 0.3, 1.9], 90, 0.4, dt); smoke(p, 24, dt, [0.13, 0.06, 0.18]); },
    land(o, x, p) { FX().fireBurst(p, 0.9, 0xa050ff); spark(p, [0.75, 0.25, 1.2], 18, 6, 0.1); puff(p, [0.16, 0.08, 0.22], 6, 1.5, 0.28); FX().flash(p, 0xa050ff, 22, 0.2, 8); G.sfx.fire(p, true); G.sfx.magic(p, 'dark'); return 0; },
  });

  // ================================================================ the three-headed hound: a clot of what each of the three breathes, hawked up and spat
  const CLOT = [[2.4, 0.95, 0.26], [0.5, 1.1, 1.9], [0.6, 1.6, 0.35]], CHEX = [0xff8030, 0x80c8ff, 0x80ff50], CDK = [0x2a1008, 0x10202c, 0x12200c];
  TH.cerberus = {
    name: '火の塊', W: 1.0, W2: 0.74, v: 23, g: 5, T: 0.46, r: 0.9, far: 24, from: (b, i) => jaws(b, i % 3), cry: (b, i) => G.sfx.monster(b.pos, 'snarl', 0.45 + 0.12 * (i % 3), 0.9), loose: (b) => { G.sfx.spit(b.pos); G.sfx.fire(b.pos, true); }, pose: (b, J, q) => { spew(b, J, q, q.i % 3); J.heads.forEach((h, i) => { if (i === q.i % 3) return; const k = ease(q.a / 0.2) * (1 - q.F); to(h.neck.rotation, 'x', 0.2, 0.7 * k); to(h.jaw.rotation, 'x', 0.22 + 0.1 * sin(q.t * 9 + i), k); }); },
  };
  const clot = (o, c, d, k, r) => { const x = grp(o.g); m3(x, lump('clot', 2, 0.16, 2.1), mat('clot' + k, d, { roughness: 0.7, emissive: c, emissiveIntensity: 1.5 }), r, r, r); halo(x, 'clot' + k, c, r * 2.3, 0.6); return x; };
  PT.cerberus = {
    spin: 7, grow: (k) => ease((k - 0.3) / 0.5), make(o) { const x = grp(o.g); for (let i = 0; i < 3; i++) x.add(clot(o, CHEX[i], CDK[i], i, 0.27)); o.ms = [x]; }, start(o) { o.ms[0].children.forEach((c, i) => { c.visible = i === o.i % 3; }); },
    glow(o, k, dt, p) { gather(p, CLOT[o.i % 3], k, dt, 0.7, 0.1); if (k > 0.45) burn(p, v0.set(0, 0, 0), CLOT[o.i % 3], 24 * k, 0.2, dt); },
    fly(o, x, j, p, v, dt) { burn(p, v, CLOT[o.i % 3], 80, 0.42, dt); smoke(p, 22, dt); if (dt && Math.random() < dt * 30) FX().drops.spawn(p.x, p.y, p.z, R(-0.6, 0.6), R(-0.4, 0.4), R(-0.6, 0.6), 0.6, 0.03, CLOT[o.i % 3][0], CLOT[o.i % 3][1], CLOT[o.i % 3][2], 9.8, 0.4, 0.03); },
    land(o, x, p) { const i = o.i % 3; if (i === 1) FX().iceBurst(p, 14, 5, 1.2); else FX().fireBurst(p, 0.85, CHEX[i]); spark(p, CLOT[i], 16, 5, 0.16, 0.4); puff(p, [0.14, 0.12, 0.11], 6, 1.5, 0.3); FX().flash(p, CHEX[i], 22, 0.2, 8); G.sfx.fire(p, true); return 0; },
  };

  // ================================================================ the giant of bones: a thigh bone wrenched out of his own ribs and thrown end over end
  TH.ossuary = {
    name: '骨投げ', W: 1.15, W2: 0.85, F0: 0.5, v: 25, g: 7, T: 0.48, r: 0.95, far: 24, jt: (b, i) => b.J.arms[i % 2 ? 0 : 1].hand, from: (b, i) => handAt(b, i % 2 ? 0 : 1, -0.25), cry: (b, i) => { if (!i) G.sfx.monster(b.pos, 'roar', 0.3, 0.9); G.sfx.impact(b.pos, 'bone'); }, loose: () => G.sfx.whoosh(0.6, 0.6),
    // (both the hand at the ribs and the wrench of it: the trunk bent over it, then jerked away)
    pose(b, J, q) { const i = q.i % 2 ? 0 : 1, j = sin(c01((q.a - 0.14) / 0.2) * Math.PI), sd = i ? 1 : -1; hurl(b, J, q, i, { t: [-0.5, -2.05, -0.5], tx: 0.34, ty: -0.25 }); add(J.torso.rotation, 'y', -0.18 * sd * j); add(J.torso.rotation, 'x', 0.16 * j); add(J.hips.position, 'y', -0.1 * j); },
  };
  PT.ossuary = {
    spin: 13, grow: (k) => ease((k - 0.16) / 0.12), make(o) { const x = grp(o.g); m3(x, PG().cyl8, bone(), 0.085, 1.05, 0.085); m3(x, PG().cyl8, bone(), 0.11, 0.3, 0.1, 0, 0.45, 0); m3(x, PG().cyl8, bone(), 0.11, 0.3, 0.1, 0, -0.45, 0); m3(x, PG().sph, bone(), 0.15, 0.13, 0.14, 0.1, 0.62, 0); m3(x, PG().sph, bone(), 0.13, 0.12, 0.13, -0.1, 0.6, 0); m3(x, PG().sph, bone(), 0.15, 0.13, 0.14, 0.09, -0.62, 0); m3(x, PG().sph, bone(), 0.14, 0.12, 0.13, -0.1, -0.61, 0); o.ms = [x]; },
    glow(o, k, dt, p) { if (k > 0.14 && k < 0.34 && Math.random() < dt * 40) { FX().debris(p, bone(), 1, 0.08, 2.4); puff(p, [0.68, 0.64, 0.54], 1, 0.8, 0.18); } },
    fly(o, x, j, p, v, dt) { if (dt && Math.random() < dt * 30) puff(p, [0.66, 0.62, 0.52], 1, 0.3, 0.1, 0.4); },
    land(o, x, p) { FX().debris(p, bone(), 12, 0.2, 5); puff(p, [0.7, 0.66, 0.55], 9, 1.9, 0.28); spark(p, [1, 0.9, 0.7], 8, 5, 0.06); G.sfx.impact(p, 'bone'); return 0; },
  };

  // ================================================================ the hollow knight: his sword put down in the floor before him, and daggers drawn from his belt
  TH.hollowknight = {
    name: '短剣投げ', W: 1.4, W2: 0.68, R0: 0.7, plant: true, v: 36, g: 2, T: 0.44, r: 0.75, far: 26, jt: (b) => b.J.arms[1].hand, from: (b) => handAt(b, 1, -0.2), cry: (b, i) => { if (!i) G.sfx.monster(b.pos, 'roar', 0.5, 0.7); G.sfx.mech('boltBack', 0, 0.5); }, loose: () => G.sfx.whoosh(0.35, 1.7),
    pose(b, J, q, dt) {
      // (the sword, its point to the floor, driven down; the hand off it)
      const pl = q.i ? 0 : ease(q.a / 0.16) * (1 - ease((q.a - 0.34) / 0.1)), dr = ease((q.a - 0.16) / 0.13);
      if (!q.i) { const a = c01((q.a - 0.36) / 0.64); hurl(b, J, Object.assign({}, q, { a, wh: ease((a - 0.84) / 0.16) }), 1, { t: [-1.0, -0.85, -0.35], ty: -0.15 }); } else hurl(b, J, q, 1, { t: [-1.0, -0.85, -0.35], ty: -0.15 });
      const up = q.r >= 0 ? sin(c01(q.r / 0.9) * Math.PI) : 0, k = Math.max(pl, up), e = lerp(0.35 - 0.6 * dr, -0.25 + 0.3 * ease(q.r * 2 - 1), up > 0 ? 1 : 0), tx = 0.3 * dr * pl + 0.2 * up;
      if (k > 0) { limb(J.arms[1], e, -0.15, 0.05, k); to(J.arms[1].hand.rotation, 'x', 1.57 + 1.57 + e + 0.15 - tx, k); to(J.torso.rotation, 'x', tx, k); add(J.hips.position, 'y', -0.25 * dr * pl - 0.12 * up); }
    },
  };
  PT.hollowknight = {
    spin: 19, grow: (k, o) => (o.i ? ease(k / 0.15) : ease((k - 0.44) / 0.08)), make(o) { const w = grp(o.g), x = grp(w), bl = mat('dirk', 0x8c94a4, { metalness: 0.6, roughness: 0.25, emissive: 0x5c86c8, emissiveIntensity: 1.1 }); m3(x, PG().box, bl, 0.05, 0.36, 0.016, 0, -0.26, 0); m3(x, PG().cone, bl, 0.032, 0.16, 0.012, 0, -0.52, 0, Math.PI); m3(x, PG().box, iron(), 0.2, 0.032, 0.05, 0, -0.07, 0); m3(x, PG().cyl8, mat('dirkh', 0x1c1612), 0.022, 0.17, 0.022, 0, 0.03, 0); m3(x, PG().sph, iron(), 0.034, 0.034, 0.034, 0, 0.13, 0); x.scale.setScalar(1.5); o.ms = [w];
      // (in the air it has the cold light of his sword behind it, and a glint about it: dark steel is not seen coming out of the dark)
      const t = (o.tl = grp(o.g)); o.ln = [[0.03, 2.2, 'dirkt', 0xbfe0ff, 0.85], [0.085, 1.6, 'dirku', 0x4a86ff, 0.34]].map(([r, l, k, c, a]) => m3(t, PG().cone, glow(k, c, a), r, l, r, 0, -l / 2, 0, Math.PI)); halo(t, 'dirk', 0x86b8ff, 0.34, 0.42); t.visible = false;
    },
    start(o) { o.tl.visible = false; },
    glow(o, k, dt, p) { if (k > 0.5 && Math.random() < dt * 12) mote(p, [0.5, 0.8, 1.3], 0.05, 0.25, 0.1); },
    fly(o, x, j, p, v, dt) {
      const l = v.length() || 1, t = o.tl, k = Math.min(1, o.t * l / 2.2); t.visible = true; t.position.copy(p); face(t, v); t.scale.set(1, Math.max(0.05, k), 1); if (!dt) return;
      for (let i = 0; i < 3; i++) { const s = i / 3 * dt; FX().add.spawn(p.x - v.x * s, p.y - v.y * s, p.z - v.z * s, R(-0.2, 0.2), R(-0.2, 0.2), R(-0.2, 0.2), R(0.22, 0.36), 0.075, 0.02, 0.45, 0.75, 1.5, 0.8, 0, 1); }
    },
    land(o, x, p, how) { o.tl.visible = false; spark(p, [1.1, 1, 0.9], 9, 5, 0.05); G.sfx.impact(p, 'metal'); if (how !== 1) return 0; x.quaternion.setFromUnitVectors(v2.set(0, -1, 0), v1.copy(o.v[0]).normalize()); x.position.copy(p).addScaledVector(v1, -0.5); return 1.8; },
  };

  // ================================================================ the lich: a lance of ice made before his open hand, and pushed off at you
  function push(b, J, q) {
    const M = man(b, 0), C = ease(q.a / 0.65), W = q.wh, B = 1 - ease((q.F - 0.3) / 0.7), k = ease(q.a / 0.18) * B, c = C * (1 - W), tr = 0.02 * c * sin(q.t * 43);
    limb(M.m, lerp(lerp(-0.9, -0.35 + 0.5 * q.e, C), q.e + 0.03, W) + tr, lerp(lerp(-0.6, -2.0, C), -0.04, W), -lerp(0.35, 0.05, W), k); to(M.m.hand.rotation, 'x', -0.9 * W * B + 0.4 * c, k); limb(M.o, lerp(0, 0.55, C), -0.35 * C, 0.4, k); to(M.o.hand.rotation, 'x', 1.57 + 0.55 * C + 0.35 * C, k * C);
    to(M.torso.rotation, 'y', lerp(-0.7 * C, 0.55, W), k); to(M.torso.rotation, 'x', lerp(-0.18 * C - 0.15 * q.e * C, 0.3 - 0.35 * q.e, W), k); to(M.head.rotation, 'x', -q.e * 0.65, k); to(M.head.rotation, 'y', lerp(0.55 * C, -0.35, W), k); add(M.hips.position, 'z', M.s * (-0.22 * c + 0.34 * W * B)); add(M.hips.position, 'y', M.s * 0.22 * c); for (const l of M.legs) to(l.rotation, 'x', 0.25 + 0.4 * W, k);
  }
  TH.lich = {
    name: '氷槍', W: 1.0, W2: 0.66, v: 31, r: 0.86, far: 26, from: (b) => handAt(b, 0, -0.75), cry: (b) => G.sfx.ice(b.pos), loose: (b) => { G.sfx.ice(b.pos); G.sfx.whoosh(0.35, 1.5); }, pose: push,
  };
  PT.lich = {
    aim: true, grow: (k) => ease((k - 0.05) / 0.7), make(o) { const x = grp(o.g); m3(x, PG().oct3, ice(), 0.085, 0.78, 0.075, 0, 0.1, 0); for (let i = 0; i < 4; i++) { const a = i * 1.57; m3(x, PG().oct3, ice(), 0.035, 0.26, 0.035, cos(a) * 0.07, -0.32 - 0.06 * (i % 2), sin(a) * 0.07, -sin(a) * 0.45, 0, cos(a) * 0.45); } m3(x, PG().oct3, glow('icec', 0xb0f0ff, 0.5), 0.04, 0.6, 0.035, 0, 0.1, 0); o.ms = [x]; },
    glow(o, k, dt, p) { gather(p, [0.45, 0.9, 1.2], k, dt, 0.8); if (Math.random() < dt * 20) puff(p, [0.75, 0.86, 0.95], 1, 0.3, 0.12, 0.6); },
    fly(o, x, j, p, v, dt) { if (!dt) return; mote(p, [0.6, 0.9, 1.2], 0.06, 0.45, 0.1); if (Math.random() < dt * 40) puff(p, [0.78, 0.88, 0.95], 1, 0.15, 0.08, 0.5); },
    land(o, x, p) { FX().iceBurst(p, 20, 5, 1.2); spark(p, [0.7, 1, 1.3], 10, 5, 0.08); puff(p, [0.78, 0.88, 0.95], 6, 1.2, 0.25); FX().flash(p, 0xa0e8ff, 18, 0.18, 7); G.sfx.ice(p); return 0; },
  };

  // ================================================================ the arbiter: a bolt taken hold of, and thrown as a spear
  const ZZ = [0, 0.09, -0.07, 0.1, -0.09, 0.06, -0.05, 0];
  TH.arbiter = {
    name: '雷の槍', W: 1.0, W2: 0.7, v: 40, r: 0.88, far: 26, jt: (b) => b.J.arms[0].hand, from: (b) => handAt(b, 0, -0.12), cry: (b) => { G.sfx.zap(b.pos); G.sfx.magic(b.pos, 'holy'); }, loose: (b) => { G.sfx.zap(b.pos); G.sfx.whoosh(0.4, 1.5); }, pose: (b, J, q) => hurl(b, J, q, 0, { fl: true, t: [0.5, -0.6, 0.5], tx: -0.1 }),
  };
  PT.arbiter = {
    aim: true, grow: (k) => ease((k - 0.05) / 0.3), make(o) { const x = grp(o.g), a = glow('spk', 0xfff0b0, 1), c = glow('spk2', 0xffc040, 0.3); for (let i = 0; i < 7; i++) { const y0 = -0.85 + i * 0.26, d = ZZ[i + 1] - ZZ[i], l = Math.hypot(0.26, d), r = -Math.atan2(d, 0.26), w = 0.035 * (1 - Math.abs(i - 3) * 0.16); m3(x, PG().cyl8, a, w, l * 1.1, w, (ZZ[i] + ZZ[i + 1]) / 2, y0 + 0.13, 0, 0, 0, r); m3(x, PG().cyl8, c, w * 3.2, l * 1.15, w * 3.2, (ZZ[i] + ZZ[i + 1]) / 2, y0 + 0.13, 0, 0, 0, r); } m3(x, PG().cone, a, 0.07, 0.34, 0.07, 0, 1.12, 0); o.ms = [x]; },
    tip: (x, y) => v0.set(0, y, 0).applyQuaternion(x.quaternion).add(x.position).clone(),
    glow(o, k, dt, p) { const x = o.ms[0]; x.rotateY(o.t * 9); gather(p, [1.5, 1.2, 0.5], k * 0.6, dt, 0.9, 0.07); if (Math.random() < dt * (6 + 16 * k)) FX().arcBolt(this.tip(x, R(-0.8, 1)), V(p.x + R(-0.7, 0.7), p.y + R(-0.7, 0.7), p.z + R(-0.7, 0.7)), { col: 0xffe080, w: 0.025, life: 0.08, branches: 0 }); },
    fly(o, x, j, p, v, dt) { x.rotateY(o.t * 40); if (!dt) return; spark(p, [1.5, 1.2, 0.5], 2, 1.5, 0.06, 0.25); if (Math.random() < dt * 40) FX().arcBolt(p, V(p.x - v.x * 0.05 + R(-0.4, 0.4), p.y - v.y * 0.05 + R(-0.4, 0.4), p.z - v.z * 0.05 + R(-0.4, 0.4)), { col: 0xffe080, w: 0.03, life: 0.09, branches: 0 }); },
    land(o, x, p) { for (let i = 0; i < 5; i++) FX().arcBolt(p, V(p.x + R(-1.1, 1.1), p.y + R(-1.1, 1.1), p.z + R(-1.1, 1.1)), { col: 0xfff0b0, w: 0.07, life: 0.16, branches: 1 }); spark(p, [1.5, 1.2, 0.5], 20, 7, 0.08); FX().flash(p, 0xffe890, 32, 0.18, 9); G.sfx.zap(p); return 0; },
  };

  // ================================================================ the priest of ashes: a censer on its chain swung back and up, and the coals slung out of it, alight
  const BLUE = 0x4a9cff;
  const censer = (b) => { const A1 = b.J.arms[0], h = at(A1.hand, 0, -0.15, 0), d = h.clone().sub(at(A1.sh)).normalize(); return h.addScaledVector(d, 0.62); };
  TH.cinderpriest = {
    name: '香炉の火', W: 1.1, W2: 0.78, v: 24, g: 4, r: 0.9, far: 26, from: censer, cry: (b) => { G.sfx.chain(0.4, 1.4); G.sfx.fire(b.pos, true); }, loose: (b) => { G.sfx.whoosh(0.45, 0.8); G.sfx.fire(b.pos, true); },
    pose(b, J, q) {
      const M = man(b, 0), C = ease(q.a / 0.78), W = q.wh, D = ease(q.F / 0.4), B = 1 - ease((q.F - 0.45) / 0.55), k = ease(q.a / 0.15) * B, sw = 0.55 * sin(c01(q.a / 0.5) * TAU) * (1 - c01(q.a / 0.5)), c = C * (1 - W);
      limb(M.m, lerp(lerp(-1.35 + sw, -2.75, C), q.e + 0.1, W) + 0.75 * D, lerp(-0.25, -0.02, W), -lerp(0.3, 0.12, W), k); limb(M.o, 0.1, -0.5, 0.3, k); to(M.o.hand.rotation, 'x', 1.57 + 0.1 + 0.5, k);
      to(M.torso.rotation, 'x', lerp(0.32 * C, -0.3 - 0.2 * q.e, W), k); to(M.torso.rotation, 'y', lerp(-0.75 * C, 0.5, W), k); to(M.head.rotation, 'x', lerp(-0.4 * C, 0, W) - q.e * 0.6, k); to(M.head.rotation, 'y', lerp(0.6 * C, -0.3, W), k); add(M.hips.position, 'y', M.s * (-0.3 * c + 0.3 * W * B)); add(M.hips.position, 'z', M.s * (-0.18 * c + 0.28 * W * B)); for (const l of M.legs) to(l.rotation, 'x', 0.2 + 0.45 * W, k);
    },
  };
  PT.cinderpriest = {
    grow: (k) => 0.35 + 0.65 * ease(k), make(o) {
      o.ms = [core(o, 'cin', 0xc8e8ff, 'cin2', 0x3080ff, 0.24)]; m3(o.ms[0], lump('clot', 2, 0.16, 2.1), mat('coal', 0x0c0e14, { emissive: 0x2a70ff, emissiveIntensity: 1.3 }), 0.17, 0.17, 0.17);
      const c = (o.c = grp(o.g)), br = mat('brass', 0xa88038, { metalness: 0.9, roughness: 0.4 }); m3(c, PG().sph, br, 0.17, 0.11, 0.17, 0, -0.06, 0); m3(c, PG().torus, br, 0.17, 0.17, 0.22, 0, 0, 0, Math.PI / 2); m3(c, PG().cone, br, 0.1, 0.15, 0.1, 0, 0.2, 0); m3(c, PG().sph, br, 0.03, 0.03, 0.03, 0, 0.29, 0); m3(c, PG().cone, br, 0.08, 0.1, 0.08, 0, -0.18, 0); for (let i = 0; i < 3; i++) { const a = i * 2.09; m3(c, PG().cyl8, br, 0.01, 0.24, 0.01, cos(a) * 0.13, 0.1, sin(a) * 0.13, sin(a) * -0.4, 0, cos(a) * 0.4); }
    },
    start(o) { o.c.visible = true; o.cp = null; },
    // (it hangs, and lags behind the hand as anything on a chain does)
    swing(o, dt, w) { const b = o.b; if (!b || b.dead) { o.c.visible = false; return o.from.clone(); } const h = at(b.J.arms[0].hand, 0, -0.15, 0), t = o.hand().clone().sub(h); t.lerp(v0.set(0, -t.length(), 0), 1 - w); const c = h.clone().add(t); if (!o.cp || !dt) o.cp = c; else o.cp.lerp(c, Math.min(1, dt * (w > 0.95 ? 60 : 16))); v0.copy(h).sub(o.cp); if (v0.lengthSq() > 1e-5) face(o.c, v0); o.c.position.copy(o.cp); chained(o, h, o.cp, 0.014, 0); return o.cp; },
    hold(o, x, j, k, dt) { const p = this.swing(o, dt, k >= 0.999 ? 1 : ease((k - 0.55) / 0.35)); x.position.copy(p); x.scale.setScalar(this.grow(k)); o.c.scale.setScalar(Math.max(0.01, ease(k / 0.12))); burn(p, v0.set(0, 0, 0), FL.blue, 16 + 26 * k, 0.14 + 0.18 * k, dt); smoke(p, 10, dt, [0.32, 0.36, 0.44]); },
    fly(o, x, j, p, v, dt) { if (o.t < 0.45) { this.swing(o, dt, 1 - ease((o.t - 0.15) / 0.3)); o.c.scale.setScalar(Math.max(0.01, 1 - ease((o.t - 0.3) / 0.15))); } else o.c.visible = false; burn(p, v, FL.blue, 90, 0.38, dt); smoke(p, 18, dt, [0.2, 0.23, 0.3]); if (Math.random() < dt * 30) spark(p, [0.4, 0.8, 1.6], 1, 1.5, 0.05); },
    land(o, x, p) { FX().fireBurst(p, 0.95, BLUE); spark(p, [0.4, 0.8, 1.6], 20, 6, 0.09); for (let i = 0; i < 6; i++) FX().flameLick(p.x + R(-0.5, 0.5), p.y + R(-0.4, 0.4), p.z + R(-0.5, 0.5), 1.5, BLUE); FX().flash(p, BLUE, 28, 0.22, 9); G.sfx.fire(p, true); o.c.visible = false; return 0; },
  };

  // ================================================================ the drake of ash: blue fire, balled up in its throat and spat
  TH.ashdrake = {
    name: '蒼火の玉', W: 1.15, W2: 0.85, F0: 0.5, v: 24, g: 3, T: 0.52, r: 1, far: 24, from: (b) => jaws(b, 0), cry: (b, i) => G.sfx.monster(b.pos, i ? 'snarl' : 'roar', 0.3, 0.9), loose: (b) => { G.sfx.fire(b.pos, true); G.sfx.whoosh(0.55, 0.6); }, pose: (b, J, q) => spew(b, J, q, 0),
  };
  PT.ashdrake = {
    spin: 5, grow: (k) => ease((k - 0.3) / 0.5), make(o) { o.ms = [clot(o, 0x4a9cff, 0x0a1426, 'd', 0.38)]; },
    glow(o, k, dt, p) { gather(p, [0.35, 0.8, 1.6], k, dt, 1, 0.1); if (k > 0.4) { burn(p, v0.set(0, 0, 0), FL.blue, 40 * k, 0.26, dt); smoke(p, 16, dt, [0.2, 0.2, 0.22]); } },
    fly(o, x, j, p, v, dt) { burn(p, v, FL.blue, 110, 0.55, dt); smoke(p, 30, dt, [0.22, 0.22, 0.25]); },
    land(o, x, p) { FX().fireBurst(p, 1.15, BLUE); spark(p, [0.4, 0.8, 1.6], 22, 7, 0.1); puff(p, [0.24, 0.24, 0.27], 9, 2, 0.36); FX().flash(p, BLUE, 34, 0.24, 10); G.sfx.fire(p, true); G.sfx.explosion(p, 0.35); return 0; },
  };

  // ================================================================ the shadow: kunai, three between the fingers of the left hand
  TH.oboro = {
    name: '苦無投げ', W: 0.9, W2: 0.66, F0: 0.4, v: 35, g: 2, r: 0.62, n: 5, far: 24, pose7: 'idle', fan: [[0, 0, 0], [-0.85, 0.12, 0.05], [0.85, 0.05, 0.09]], jt: (b) => b.J.arms.l.hand, from: (b) => at(b.J.arms.l.hand, 0, -0.09, 0.02), cry: () => G.sfx.mech('boltBack', 0, 0.45), loose: () => G.sfx.whoosh(0.35, 1.9),
    // (out of the back of the sash; the sword kept low behind him meanwhile)
    pose(b, J, q) { hurl(b, J, q, 0, { t: [-1.95, -0.9, 0.1], ty: 0.25, ok: 0 }); const k = ease(q.a / 0.2) * (1 - ease((q.F - 0.45) / 0.55)), r = J.arms.r; to(r.sh.rotation, 'x', lerp(0.55, -0.2, q.wh), k); to(r.sh.rotation, 'z', 0.5, k); to(r.el.rotation, 'x', -0.45, k); J.legs.forEach((l, i) => to(l.kn.rotation, 'x', lerp(0.55, i ? 0.35 : 0.7, q.wh), k)); add(J.hips.position, 'y', -0.07 * k); },
  };
  PT.oboro = {
    aim: true, grow: (k) => ease((k - 0.12) / 0.08), make(o) { const st = mat('kun', 0x4a4c54, { metalness: 0.9, roughness: 0.35 }), rd = mat('kunr', 0x5a1420), g = lumpG.kun || (lumpG.kun = new THREE.ConeGeometry(1, 1, 4)); o.ms = [0, 1, 2].map(() => { const x = grp(o.g); m3(x, g, st, 0.042, 0.24, 0.018, 0, 0.14, 0); m3(x, g, st, 0.042, 0.07, 0.018, 0, -0.01, 0, Math.PI); m3(x, PG().cyl8, rd, 0.012, 0.12, 0.012, 0, -0.1, 0); m3(x, PG().torus, st, 0.026, 0.026, 0.05, 0, -0.18, 0); return x; }); },
    hold(o, x, j, k, dt, p) { x.position.copy(p); x.scale.setScalar(Math.max(0.01, this.grow(k))); lie(o, x, k); v1.set(0, 0, 1).applyQuaternion(x.quaternion); q1.setFromAxisAngle(v1, (j - 1) * 0.35); x.quaternion.premultiply(q1); x.position.addScaledVector(v1.set(1, 0, 0).applyQuaternion(x.quaternion), (j - 1) * 0.03); },
    fly(o, x, j, p, v, dt) { if (dt) { const l = v.length() || 1; FX().streak.spawn(p.x, p.y, p.z, v.x / l * 8, v.y / l * 8, v.z / l * 8, 0.08, 0.014, 0.75, 0.55, 0.65, 0, 0.5, 0.05); } },
    land(o, x, p, how) { spark(p, [1.3, 0.9, 0.7], 6, 4, 0.04); G.sfx.impact(p, 'metal'); if (how !== 1) return 0; x.position.copy(p).addScaledVector(v1.set(0, 1, 0).applyQuaternion(x.quaternion), -0.18); return 2; },
  };

  // ================================================================ the fox: the flame at the end of one tail after another, flicked off it over its back
  TH.foxfire = {
    name: '尾の狐火', W: 0.95, W2: 0.66, F0: 0.42, v: 27, r: 1.02, n: 5, far: 24, pose7: 'idle', from: (b, i) => b.J.tails[i % 3].tip.getWorldPosition(V()), cry: (b, i) => { if (!i) G.sfx.monster(b.pos, 'snarl', 1.6, 0.7); G.sfx.fire(b.pos, true); }, loose: () => G.sfx.whoosh(0.35, 1.4),
    pose(b, J, q) {
      const n = q.i % 3, C = ease(q.a / 0.7), W = q.wh, B = 1 - ease((q.F - 0.3) / 0.7), k = ease(q.a / 0.18) * B;
      J.tails.forEach((T, i) => { const me = i === n; to(T.base.rotation, 'x', me ? lerp(0.25 * C - 0.4, -1.5 - 0.35 * q.e, W) : -0.75, k); to(T.base.rotation, 'y', me ? (i - 1) * 0.2 : (i - 1) * 0.75 + (n === 1 ? 0 : (1 - n) * 0.25), k); T.segs.forEach((s, j) => to(s.rotation, 'x', me ? lerp(0.16 * C, -0.17 - 0.05 * j * (1 - q.F), W) : 0.05 * sin(q.t * 6 + i + j), k)); });
      to(J.body.rotation, 'x', lerp(0.16 * C, -0.16, W), k); add(J.body.position, 'y', (-0.16 * C * (1 - W) + 0.07 * W) * k); add(J.body.position, 'z', (-0.1 * C * (1 - W) + 0.14 * W) * k); to(J.neck.rotation, 'x', -0.2 - q.e * 0.5 - 0.1 * W, k); to(J.jaw.rotation, 'x', 0.15 + 0.3 * W, k); J.legs.forEach((l) => { to(l.hp.rotation, 'x', l.front ? lerp(-0.35 * C, 0.1, W) : lerp(0.25 * C, 0.4, W), k); to(l.kn.rotation, 'x', l.front ? 0.5 * C * (1 - W) : -0.35 * C * (1 - W), k); });
    },
  };
  PT.foxfire = Object.assign(ember('fox', 0xd0f0ff, 'fox2', 0x3090ff, 0.19), {
    glow(o, k, dt, p) { burn(p, v0.set(0, 0, 0), [0.45, 1, 2], 16 + 30 * k, 0.14 + 0.22 * k, dt); if (Math.random() < dt * 20) mote(p, [0.5, 1, 1.7], 0.05, 0.5, 0.25); },
    fly(o, x, j, p, v, dt) { const s = 1 + 0.18 * sin(o.t * 31); x.scale.set(s, 1.15 * s, s); burn(p, v, [0.45, 1, 2], 80, 0.34, dt); if (Math.random() < dt * 50) mote(p, [0.5, 1, 1.7], 0.05, 0.6, 0.12); },
    land(o, x, p) { FX().fireBurst(p, 0.7, 0x60b8ff); for (let i = 0; i < 5; i++) FX().flameLick(p.x + R(-0.4, 0.4), p.y + R(-0.4, 0.4), p.z + R(-0.4, 0.4), 1.4, 0x60b8ff); spark(p, [0.5, 1, 1.7], 14, 5, 0.08); FX().flash(p, 0x60b8ff, 22, 0.2, 8); G.sfx.fire(p, true); return 0; },
  });

  // ================================================================ the imp of storms: lightning kneaded into a ball between its hands over its head, and thrown with both
  TH.stormimp = {
    name: '雷の玉', W: 1.0, W2: 0.7, F0: 0.42, v: 27, r: 0.85, far: 22, pose7: 'cast', from: (b) => at(b.J.arms[0], 0, -0.45, 0.02).lerp(at(b.J.arms[1], 0, -0.45, 0.02), 0.5), cry: (b, i) => { if (!i) G.sfx.monster(b.pos, 'screech', 1.9, 0.6); G.sfx.zap(b.pos); }, loose: (b) => { G.sfx.zap(b.pos); G.sfx.whoosh(0.35, 1.7); },
    pose(b, J, q) {
      const C = ease(q.a / 0.6), W = q.wh, D = ease(q.F / 0.4), B = 1 - ease((q.F - 0.4) / 0.6), k = ease(q.a / 0.15) * B, sh = 0.05 * C * (1 - W) * sin(q.t * 52); b.charging = q.a < 1 && !!(b.act && b.act.k === 'air');
      J.arms.forEach((x, i) => { to(x.rotation, 'x', lerp(lerp(lerp(-1.3, -3.45, C), -1.75 - q.e, W), -0.3, D) + sh * (i ? 1 : -1), k); to(x.rotation, 'z', (i ? -1 : 1) * lerp(0.35, 0.3 + 0.12 * sin(q.t * 9), C), k); });
      to(J.body.rotation, 'x', lerp(-0.5 * C - 0.15 * q.e, 0.6 - 0.45 * q.e, W), k); add(J.body.position, 'z', (-0.22 * C * (1 - W) + 0.3 * W) * k); add(J.body.position, 'y', (0.16 * C * (1 - W) - 0.08 * W) * k); to(J.head.rotation, 'x', lerp(0.25 * C, -0.5, W) - 0.3 * q.e, k); J.legs.forEach((x, i) => to(x.rotation, 'x', lerp(-0.7 * C, 0.6, W) + (i ? 0.12 : 0), k));
    },
  };
  PT.stormimp = {
    grow: (k) => ease((k - 0.15) / 0.65), make(o) { const x = core(o, 'blt', 0xe8faff, 'blt2', 0x50a8ff, 0.2); o.ms = [x]; },
    zap: (p, r, w) => FX().arcBolt(p, V(p.x + R(-r, r), p.y + R(-r, r), p.z + R(-r, r)), { col: 0xa0e0ff, w, life: 0.08, branches: 0 }),
    glow(o, k, dt, p) { const x = o.ms[0]; x.rotation.set(o.t * 9, o.t * 13, 0); gather(p, [0.55, 0.95, 1.6], k, dt, 0.8, 0.07); if (Math.random() < dt * (8 + 20 * k)) this.zap(p, 0.35 + 0.3 * k, 0.025); if (o.b && Math.random() < dt * 14 * k) FX().arcBolt(p, at(o.b.J.arms[Math.random() < 0.5 ? 0 : 1], 0, -0.3, 0), { col: 0xa0e0ff, w: 0.02, life: 0.07, branches: 0 }); },
    fly(o, x, j, p, v, dt) { x.rotation.set(o.t * 17, o.t * 23, 0); if (!dt) return; spark(p, [0.6, 1, 1.7], 1, 1.5, 0.07, 0.3); if (Math.random() < dt * 34) this.zap(p, 0.6, 0.03); },
    land(o, x, p) { for (let i = 0; i < 5; i++) this.zap(p, 1.1, 0.06); spark(p, [0.7, 1.1, 1.8], 18, 6, 0.08); FX().flash(p, 0xa0e0ff, 32, 0.18, 9); G.sfx.zap(p); return 0; },
  };

  // ------------------------------------------------ what each has of its own where it says nothing else
  for (const k in TH) { const D = TH[k]; D.thr = true; D.n = D.n || 4; }
  for (const D of [...Object.values(TH), ...Object.values(HA.T).filter((x) => x.thr)]) { D.F0 = D.F0 || 0.44; D.R0 = D.R0 || 0.35; }
})();
