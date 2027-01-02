'use strict';
// The strong foes of the elite hunt (hunt.js) at one who stays up in the air (airguard.js: who that is, the mark, the pieces). One blow for each of
// the nineteen, out of its own body and with what it carries: chosen before all others while there is someone up there, and never otherwise, so
// that what it does to one on the ground is as it was.
//  - HA.T[id]: n blows in a row; W the wind-up of the first and W2 of each after it (s, never under AIR.WIND), H from where it is aimed till it
//    lands (never under AIR.HOLD), r how near the body it strikes, every: seconds from one beginning to the next, far: how far off it reaches; pow: times
//    its own number; top: not at one higher than that (its own shots reach them there)
//  - All times are the boss's own frames added up, not its attack clock (that one runs faster in the harder modes).
//  - The higher one is, the longer it is on its way (past 12 m); it reaches 28 m up and more.
//  - It lands at the point it was aimed at (where they would be by then, going on as they were) and nowhere on the way there: who turns is out of it. What
//    stands between stops it.
//  - The pictures (HA.P) are drawn by each page for itself, from three words: wound up, let go, landed.
//  - Those marked thr are things thrown or spat: hunt_throw.js carries them out, with what it adds to most of the others (HA.TH), and says which comes next.
(function () {
  const H = G.Hunt, BS = G.bosses, A = G.Air, MV = G.FoeMoves, U = G.U, V = U.V, R = U.rand, sin = Math.sin, cos = Math.cos, TAU = Math.PI * 2;
  if (!H || !BS || !A || !MV || !H.shape) return;
  const HA = (G.HuntAir = { T: {}, P: {}, REC: 0.5 }), P = () => G.player, FX = () => G.fx, UP = V(0, 1, 0);
  const c01 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x), ease = (x) => { x = c01(x); return x * x * (3 - 2 * x); }, lerp = (a, b, k) => a + (b - a) * k;
  const off = (b) => (b.hu && b.hu.s) || 0;                       // (its move is worked out with its own floor at 0: how far that is from where all really is)
  const out = (b, p) => V(p.x, p.y + off(b), p.z);
  const at = (j, x, y, z) => { j.updateWorldMatrix(true, false); return j.localToWorld(V(x || 0, y || 0, z || 0)); };
  const sc = (b) => (b.root && b.root.scale.x) || 1;

  // ------------------------------------------------ the blow, the same for all: wound up, aimed, landed, one after another
  const busy = [];                                                // (the strong foes at it now: no two of them begin within a second)
  function begin(b) {
    const D0 = HA.T[b.def.id]; if (!D0 || (G.Duel && G.Duel.authority === false)) return null;
    const u = A.up(null); if (!u || !A.can(b, null, D0.every || A.GAP.elite)) return null;
    const now = A.clock(); for (let i = busy.length - 1; i >= 0; i--) if (busy[i].b.dead || busy[i].b._gone || busy[i].b.act !== busy[i].a || now - busy[i].t > 20) busy.splice(i, 1);
    if (busy.length > 1 || busy.some((q) => now - q.t < 1) || !A.room(D0.W * Q.W + 0.4)) return null;
    const c = A.chest(), d = Math.hypot(c.x - b.pos.x, c.z - b.pos.z);
    const D = (HA.order ? HA.order(b) : [D0]).find((x) => u.h <= (x.top || 99) && d <= (x.far || 24) && A.open(x.from(b, 0), c) && !(x.body && !x.body.go(b, {}, { at: c }, true))); if (!D) return null;
    if (HA.took) HA.took(b, D);
    const n = typeof D.n === 'function' ? D.n(b) : D.n, T = D.W + (D.H || 0.5) + (n - 1) * ((D.W2 || 0.75) + (D.lap || 0) + (D.H || 0.5)) + HA.REC;
    A.start(b, T);
    const a = { k: 'air', id: D.thr ? 'airt' : 'air', t: 0, step: 0, s: 0, D, n, i: -1, next: 0, st: null, fn: run7, cd: 0.6, recCd: 0.6, who: MV.who(), fx: [] };
    busy.push({ b, a, t: now }); return a;
  }
  const run7 = function (a, dt) { return act(this, a, dt); };
  let num = 0;
  // whatever ends it - dead, gone, the area put away, another move begun - its mark and its picture end with it, on every page
  const RUN = [];
  const sweep = (all) => { for (let i = RUN.length - 1; i >= 0; i--) { const { b, a, st } = RUN[i], out = all || b.dead || b._gone || b.act !== a; if (out && st.on < 2) st.end(); if (out || st.on > 2) RUN.splice(i, 1); } };
  const tick0 = BS.tick, clear0 = BS.clear;
  BS.tick = function () { const r = tick0.apply(this, arguments); if (RUN.length) sweep(false); return r; };
  BS.clear = function () { busy.length = 0; if (RUN.length) sweep(true); return clear0.apply(this, arguments); };
  // (Q: how it is for all of them - the wind-ups, from the aim to the blow: thrown, or the body itself, how wide)
  const Q = (HA.Q = A.QH = { W: 0.9, W2: 0.8, H: 0.34, body: 0.36, r: 1.12 }), HOLD = (D) => Math.max(A.HOLD, D.hold || (D.body ? Q.body : Q.H)), LEAD = [1, 0.7, 1];
  function wind(b, a) {
    const D = a.D, i = ++a.i, W = Math.max(A.WIND, i ? (D.W2 || 0.75) * Q.W2 : D.W * Q.W), f = D.from(b, i), st = { i, W, t: 0, on: 0, p: ++num, H: HOLD(D) };
    a.st = st; a.live = a.live || []; a.live.push(st); H.really(() => A.room(W + 0.4, true));
    H.really(() => { st.m = A.aim(null, { from: out(b, f), T: W, r: D.r * Q.r }); });
    G.vfx.foeMove('haWind', st.p, b.def.id, out(b, f), W, a.who, i, !b._airTold && i === 0 ? 1 : 0); b._airTold = true;
    st.end = () => { if (st.on < 3) { A.drop(st.m); G.vfx.foeMove('haOff', st.p); st.on = 3; } }; a.fx.push(st); RUN.push({ b, a, st });
    if (D.cry) D.cry(b, i); return st;
  }
  // high enough still to be struck at (one who has come down is left to its other moves)
  const low = () => { const f = G.world.floorBelow(P().pos.x, P().pos.y + 0.05, P().pos.z); return f > -50 && P().pos.y - f < 3.2; };
  function aimed(b, a, st) {
    const D = a.D, f = D.from(b, st.i), c0 = A.chest(), h = HOLD(D) + Math.max(0, f.distanceTo(c0) - 14) * 0.008; let c = c0;
    if (low()) { st.end(); return; }
    H.really(() => { c = A.lead(h, LEAD[st.i % 3]); }); c.y -= off(b); if (Math.abs(c.y - c0.y) < 0.5) c.y = c0.y;   // (where they will be by then)
    st.from = f; st.to = c; st.at = D.over ? c.clone() : A.wayTo(f, c); st.cut = st.at.distanceTo(c) > 0.3; st.on = 1; st.t = 0;
    st.H = h;
    if (D.body && !D.body.go(b, a, st)) { st.end(); return; }
    A.lock(st.m, out(b, st.at), st.H, out(b, f));
    G.vfx.foeMove('haGo', st.p, out(b, st.at), out(b, f), st.H);
    if (D.loose) D.loose(b, st);
  }
  function landed(b, a, st) {
    const D = a.D, c = st.at; st.on = 2; st.t = 0; st.hit = false;
    b.area(() => { if (A.near(c) < D.r * Q.r && A.open(c, A.chest())) { st.hit = true; b.hurtPlayer(A.most(D.dmg * (D.pow || 1), b.dmgScale), 'aoe', c, D.elem); } });
    G.vfx.foeMove('haHit', st.p, st.hit ? 1 : 0);
    if (D.sound) D.sound(b, c);
  }
  const room = (D) => { let r = true; H.really(() => { r = A.room(Math.max(A.WIND, (D.W2 || 0.75) * Q.W2) + 0.4); }); return r; };
  function act(b, a, dt) {
    const D = a.D; a.s += dt; b.mv = 0; if (D.thr) return HA.thrown(b, a, dt);
    if (a.i < 0) { wind(b, a); if (b.J.anim) b.pose = { n: null, k: 0 }; else b.pose = D.pose7 || 'idle'; }
    let on = false;
    for (const st of a.live) {
      if (st.on > 2) continue; st.t += dt;
      if (st.on === 0) { on = true; if (st.t >= st.W) aimed(b, a, st); }
      else if (st.on === 1) { on = true; if (D.body) D.body.move(b, a, st, Math.min(1, st.t / st.H), dt); if (st.t >= st.H) landed(b, a, st); }
      else if (D.body && !D.body.back(b, a, st, dt)) on = true;
    }
    const st = a.st;
    if (!(D.body && a.up)) b.face(st.on && st.at ? V(st.at.x, 0, st.at.z) : P().pos, dt, st.on ? 12 : 7);
    // (the next is wound up as soon as the last is on its way, or has landed)
    if (a.i + 1 < a.n && room(D) && (D.lap === undefined || D.body ? st.on === 2 && !on : st.on >= 1 && st.t >= D.lap) && !(st.on === 3)) { wind(b, a); on = true; }
    if (on || (st.on < 3 && st.on !== 2)) { a.over = 0; return false; }
    a.over = (a.over || 0) + dt; return a.over > (D.rec || HA.REC);
  }
  BS.atk.air = function (a, dt) { return act(this, a, dt); };

  // ------------------------------------------------ one that throws its own body up at you, and comes down on its own ground
  // mid(b, at): where its feet are as it strikes { x, z, y }; the way there and the fall are tried first. Stopped on the way, it falls to where it would have
  // (hunt's own: hu.arc, H.settle)
  const fits = (b, x, z, y) => { const w = G.world, f = w.floorBelow(x, 0.5, z), r = 0.45; return Math.abs(f) < 0.35 && (!b.hu || H.inside(b, x, z)) && w.boxFree(x - r, 0.4, z - r, x + r, Math.max(1.6, y || 1.6), z + r); };
  const body = (o) => ({
    // (dry: only whether there is a way)
    go(b, a, st, dry) {
      const m = o.mid(b, st.at), p0 = b.pos.clone().setY(0), w = G.world, tall = Math.min(1.5, H.tall(b) * 0.7), top = A.roof(st.at, 6);
      if (st.cut) return false; if (top < 90) m.y = Math.min(m.y, top - tall - 0.2); if (m.y < 1) return false;
      for (let i = 1; i <= 12; i++) { const k = i / 12, x = lerp(p0.x, m.x, k), z = lerp(p0.z, m.z, k), y = (o.y0 ? o.y0(b) : 0) + m.y * k, r = 0.35; for (const c of w.query(x - r, y + 0.25, z - r, x + r, y + tall, z + r)) if (!c.navIgnore && !c.dest) return false; }
      if (dry) return true;
      let L = null; for (let k = 1; k >= 0 && !L; k -= 0.1) { const x = lerp(p0.x, m.x, k), z = lerp(p0.z, m.z, k); if (fits(b, x, z, m.y * 0.9)) L = { x, z }; }
      st.p0 = p0; st.m1 = m; st.L = L || { x: p0.x, z: p0.z }; st.fall = Math.max(0.4, Math.sqrt(2 * m.y / 24)); a.up = true; st.h0 = 0;
      const d = V(st.at.x - p0.x, 0, st.at.z - p0.z); if (d.lengthSq() > 0.05) a.yaw = Math.atan2(d.x, d.z);
      if (o.off) o.off(b, st); return true;
    },
    put(b, st, x, z, h, T) { b.pos.x = x; b.pos.z = z; const hu = b.hu, y = (hu.fy || 0) + h; if (h <= 0.01) { hu.airY = hu.arc = null; hu.lx = x; hu.lz = z; return; } hu.airY = y; if (hu.as) hu.as.air = true; hu.arc = { a: { x, z }, b: st.L, y0: y, y1: hu.fy || 0, h: 0, f: 0, d: 1, air: Math.max(0.15, T) }; },
    move(b, a, st, u, dt) {
      if (a.yaw !== undefined) b.yaw += U.wrapAngle(a.yaw - b.yaw) * Math.min(1, dt * 16);
      const e = o.ease ? o.ease(u) : 1 - (1 - u) * (1 - u), m = st.m1; st.h = m.y * e;
      this.put(b, st, lerp(st.p0.x, m.x, e), lerp(st.p0.z, m.z, e), st.h, st.fall); if (o.trail) o.trail(b, dt);
    },
    back(b, a, st, dt) {
      if (st.down) return st.t > st.down + (o.rest || 0.2);
      const u = Math.min(1, st.t / st.fall), m = st.m1; this.put(b, st, lerp(m.x, st.L.x, u), lerp(m.z, st.L.z, u), u >= 1 ? 0 : m.y * (1 - u * u), st.fall * (1 - u));
      if (u >= 1) { st.down = st.t; a.up = false; G.fx.dust(b.pos.clone().setY(0.1), V(0, 1, 0), 0x8a7a60, 10); if (o.land) o.land(b); }
      return false;
    },
  });

  // ------------------------------------------------ how the body stands in it: laid over its own standing, taken back before the next frame
  let L = null, g = 1;
  const add = (o, ax, v) => { if (o && isFinite(v) && v) { v *= g; o[ax] += v; L.push(o, ax, v); } };
  const to = (o, ax, v, k) => { if (o) add(o, ax, (v - o[ax]) * (k === undefined ? 1 : k)); };
  const strip = (b) => { const l = b._haL; for (let i = l.length - 3; i >= 0; i -= 3) l[i][l[i + 1]] -= l[i + 2]; l.length = 0; };
  // q: the blow it is at: a (0..1 wound up), h (0..1 on its way), s (since it landed, -1 before), e (how far up it looks, rad), t a clock, i which one
  function stand(b) {
    strip(b); const a = b.act; let q = null;
    if (a && a.k === 'air' && a.st && a.D.thr) { q = b._haQ = HA.standing(b, a); b._haT = 0.25; g = q.g; }
    else if (a && a.k === 'air' && a.st) {
      const st = a.st, c = st.to || A.chest(), d = Math.hypot(c.x - b.pos.x, c.z - b.pos.z);
      q = b._haQ = { a: st.on ? 1 : c01(st.t / st.W), h: st.on === 1 ? c01(st.t / st.H) : st.on > 1 ? 1 : 0, s: st.on === 2 ? st.t : -1, e: Math.atan2(Math.max(0, c.y - H.tall(b) * 0.6 - (b.y || 0)), Math.max(0.5, d)), t: a.s, i: st.i, w: st.on ? 9 : st.t, up: a.up, down: !!st.down };
      b._haT = 0.25; g = st.i ? 1 : ease(a.s / 0.2);
    } else if (b._haT > 0 && b._haQ) { q = b._haQ; g = ease(b._haT / 0.25); }
    return q;
  }
  function wear(b) {
    const S = b.J.anim ? null : (b.S = Object.assign({}, b.S)), f = S ? S.anim : b.J.anim, D = HA.T[b.def.id]; b._haL = [];
    const an = function (bb, dt) {
      const q = stand(bb); f.call(this, bb, dt); if (!q) return; if (!(bb.act && bb.act.k === 'air')) bb._haT -= dt;
      const F = q.D || D; if (!bb.dead && F.pose) { L = bb._haL; F.pose(bb, bb.J, q, dt); } L = null; g = 1;
    };
    if (S) S.anim = an; else b.J.anim = an;
  }
  // (among several it is none of the big moves that wait for one another, multiboss.js: it keeps its own turns, begin() above. Taken for
  // one it was called off as it began, its wait already spent)
  const big0 = BS.isBig;
  if (big0) BS.isBig = function (b, a) { return b && b.hu && a && a.k === 'air' ? false : big0.apply(this, arguments); };
  const shape0 = H.shape, kind0 = H.kind;
  H.kind = (a) => (a.k === 'air' ? 'free' : kind0(a));
  H.shape = function (b) {
    const r = shape0.apply(this, arguments), id = b.def.id, D = HA.T[id]; if (!D || b._haL) return r;
    wear(b); const ch = b.choose;
    b.choose = function () { const a = begin(this); if (!a) return ch.apply(this, arguments); this.act = a; this.mv = 0; };
    const N = G.Blame && G.Blame.BOSS; if (N) Object.assign((N[id] = N[id] || {}), { air: D.name, airt: (HA.TH && HA.TH[id] ? HA.TH[id] : D).name });
    return r;
  };

  // ------------------------------------------------ the pictures: on every screen, each for itself
  // o: { n, id, from, at, k 0..1 wound up, u 0..1 on its way, t since it began, dir, L, who }. make() its shapes; wind(o, k, dt), go(o, u, dt), hit(o, struck), after(o, t, dt) -> false when done
  const live = [], pool = {}, up0 = G.vfx.update, clr0 = G.vfx.clear, q0 = new THREE.Quaternion(), v0 = V(), v1 = V();
  const PG = () => G.Props.PG, mats = {};
  const mat = (k, c, o) => mats[k] || (mats[k] = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8 }, o)));
  const glow = (k, c, a) => mats[k] || (mats[k] = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: a === undefined ? 0.9 : a, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const tx = (n) => (G.Tex && G.Tex.tex && G.Tex.tex[n]) || {};
  const bone = () => mat('bone', 0xcfc3a4, { map: tx('skin').map || null, roughness: 0.75 });
  const iron = () => mat('iron', 0x6a6a70, { map: tx('metal').map || null, metalness: 0.85, roughness: 0.45 });
  const rock = () => mat('rock', 0x6e665c, { map: tx('rock').map || null, normalMap: tx('rock').normalMap || null, roughness: 0.95 });
  const ice = () => mat('ice', 0xa8dcf0, { roughness: 0.15, metalness: 0.1, emissive: 0x2a6a88, emissiveIntensity: 0.55, transparent: true, opacity: 0.88 });
  const m3 = (p, ge, m, sx, sy, sz, x, y, z, rx, ry, rz) => { const o = new THREE.Mesh(ge, m); o.scale.set(sx, sy, sz); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); o.frustumCulled = false; p.add(o); return o; };
  const grp = (p) => { const x = new THREE.Group(); if (p) p.add(x); return x; };
  const face = (o, d) => o.quaternion.setFromUnitVectors(UP, v1.copy(d).normalize());
  const spark = (p, c, n, v, s, life) => { for (let i = 0; i < n; i++) { const a = R(0, TAU), b = Math.asin(R(-1, 1)), k = R(0.5, 1) * v; FX().add.spawn(p.x, p.y, p.z, cos(a) * cos(b) * k, sin(b) * k, sin(a) * cos(b) * k, (life || 0.45) * R(0.7, 1.3), s || 0.1, 0.02, c[0], c[1], c[2], 1, 3, 1.5); } };
  const mote = (p, c, s, life, r) => FX().add.spawn(p.x + R(-r, r), p.y + R(-r, r), p.z + R(-r, r), R(-0.3, 0.3), R(-0.2, 0.5), R(-0.3, 0.3), life, s, 0.02, c[0], c[1], c[2], 0.9, 0, 0);
  // drawn together at p from r about it
  const gather = (p, c, k, dt, r, s) => { let n = dt * (20 + 70 * k); while (n > 0) { if (Math.random() < n) { const a = R(0, TAU), b = Math.asin(R(-1, 1)), T = R(0.25, 0.5), x = cos(a) * cos(b) * r, y = sin(b) * r, z = sin(a) * cos(b) * r; FX().add.spawn(p.x + x, p.y + y, p.z + z, -x / T, -y / T, -z / T, T, 0.03, s || 0.09, c[0], c[1], c[2], 0.9, 0, 0); } n -= 1; } };
  const puff = (p, c, n, v, s, life) => { for (let i = 0; i < n; i++) FX().norm.spawn(p.x + R(-0.3, 0.3), p.y + R(-0.3, 0.3), p.z + R(-0.3, 0.3), R(-v, v), R(-v, v), R(-v, v), (life || 0.7) * R(0.7, 1.3), s || 0.3, (s || 0.3) * 2.6, c[0], c[1], c[2], 0.5, -0.1, 2); };
  // the body it comes from, on this page
  const owner = (o) => { const Ls = BS.list && BS.list.length ? BS.list : BS.active ? [BS.active] : []; let b = null, m = 1e9; for (const x of Ls) if (x && !x.dead && x.def && x.def.id === o.id && x.J) { const d = Math.hypot(x.root.position.x - o.from.x, x.root.position.z - o.from.z); if (d < m) { m = d; b = x; } } return m < 12 ? b : null; };
  const hand = (o) => { const D = HA.T[o.id]; if (o.b && !o.b.dead && D.from) { const p = D.from(o.b, o.i); if (p && isFinite(p.x + p.y + p.z)) o.from.copy(p); } return o.from; };
  const body0 = (o) => { const p = A.seen(o.who); return p ? v0.set(p.x, p.y + 1, p.z) : v0.copy(o.at); };
  const done = (o) => { const K = HA.P[o.id]; if (K.off) K.off(o); o.g.visible = false; if (o.g.parent) o.g.parent.remove(o.g); pool[o.id].push(o); };
  MV.V.haWind = function (n, id, from, W, who, i, tell) {
    const K = HA.P[id]; if (!K) return; const l = pool[id] || (pool[id] = []), o = l.pop() || { g: grp(), new: true };
    if (o.new) { o.new = false; if (K.make) K.make(o); }
    Object.assign(o, { n, id, W, who, i, t: 0, u: 0, st: 0, from: V(from.x, from.y, from.z), at: V(from.x, from.y, from.z), b: null, H: 1, seed: (n * 7919) % 997 }); o.b = owner(o);
    o.g.visible = true; G.scene.add(o.g); live.push(o); if (K.start) K.start(o); if (K.wind) K.wind(o, 0, 0);
    if (tell && MV.isMe(who) && G.ui && G.ui.toast) G.ui.toast(HA.T[id].name + ' — ' + (HA.T[id].way || '切り返せ'), 'warn');
  };
  const find = (n) => live.find((o) => o.n === n);
  MV.V.haGo = function (n, p, from, T) { const o = find(n); if (!o) return; o.at.set(p.x, p.y, p.z); o.from.set(from.x, from.y, from.z); o.dir = o.at.clone().sub(o.from); o.L = o.dir.length() || 0.01; o.dir.multiplyScalar(1 / o.L); o.H = T; o.st = 1; o.t = 0; const K = HA.P[o.id]; if (K.let) K.let(o); };
  MV.V.haHit = function (n, struck) { const o = find(n); if (!o || o.st !== 1) return; const K = HA.P[o.id]; if (K.go) K.go(o, 1, 0); o.st = 2; o.t = 0; if (K.hit) K.hit(o, struck); };
  MV.V.haOff = function (n) { const o = find(n); if (o) { live.splice(live.indexOf(o), 1); done(o); } };
  function draw(o, dt) {
    const K = HA.P[o.id]; o.t += dt;
    if (o.st === 0) { if (o.t > o.W + 2) return false; if (K.wind) K.wind(o, c01(o.t / o.W), dt); return true; }
    if (o.st === 1) { if (o.t > o.H + 2) return false; if (K.go) K.go(o, Math.min(0.98, o.t / o.H), dt); return true; }
    return !!K.after && K.after(o, o.t, dt) !== false && o.t < 2;
  }
  G.vfx.update = function (dt) { up0.apply(this, arguments); for (let i = live.length - 1; i >= 0; i--) { const o = live[i]; let on = false; try { on = draw(o, dt); } catch (e) { console.error(e); } if (!on) { live.splice(i, 1); done(o); } } };
  G.vfx.clear = function () { clr0.apply(this, arguments); for (const o of live) done(o); live.length = 0; };
  HA.live = live;
  MV.WARM.push(() => { const a = grp(); for (const id in HA.P) if (HA.P[id].make && !HA.T[id].thr) { const o = { g: grp(a) }; HA.P[id].make(o); } return a; });

  // ================================================================ the hound: it crouches, leaps up at you jaws first, bites in the air and drops
  const QS = (b) => b.J.bodyY / 1.7;                                // (a beast's measure: bosses4.js rigQuad s)
  const mouth = (b, i) => { const h = b.J.heads[i || 0] || b.J.heads[0]; return at(h.head, 0, -0.06 * QS(b), 1.1 * QS(b)); };
  const legs4 = (J, f, r, fk, rk, k) => J.legs.forEach((l, i) => { to(l.hp.rotation, 'x', i < 2 ? f : r, k); to(l.kn.rotation, 'x', i < 2 ? fk : rk, k); });
  const ahead = (b, p, d) => { const x = p.x - b.pos.x, z = p.z - b.pos.z, l = Math.hypot(x, z); return l < 0.3 ? { x: p.x, z: p.z } : { x: p.x - x / l * Math.min(d, l), z: p.z - z / l * Math.min(d, l) }; };
  HA.T.houndlord = {
    name: '空中の噛みつき', n: 5, W: 0.95, W2: 0.72, H: 0.58, r: 1.3, dmg: 27, every: 5, far: 15, rec: 0.35,
    from: (b) => mouth(b), cry: (b, i) => G.sfx.monster(b.pos, i ? 'snarl' : 'roar', i ? 0.7 : 0.5, 0.9),
    body: body({ mid: (b, p) => Object.assign(ahead(b, p, 1.3), { y: p.y - 2.1 }), rest: 0.12, off: (b) => { G.sfx.whoosh(0.4, 0.7); G.fx.dust(b.pos.clone().setY(0.1), V(0, 1, 0), 0x8a7a60, 14); } }),
    sound: (b, c) => { G.sfx.monster(c, 'snarl', 1.0, 1); G.sfx.impact(c, 'flesh'); },
    pose(b, J, q) {
      const s = QS(b), up = q.up && q.s < 0 ? 1 : 0, air = q.up && q.s >= 0 ? 1 : 0, n = J.heads[0], t = q.s < 0 && !up ? q.a : 0;
      to(J.body.position, 'y', J.bodyY - 0.62 * s, t); to(J.body.rotation, 'x', 0.16 - 0.3 * c01(q.a * 3 - 2), t); to(n.neck.rotation, 'x', -0.3 - q.e * 0.55, t); legs4(J, -0.75, 0.55, 1.25, -0.5, t); add(J.tail.rotation, 'x', -0.5 * t); to(n.jaw.rotation, 'x', 0.3 + 0.1 * sin(q.t * 40), t);
      if (up) { to(J.body.rotation, 'x', -0.35 - q.e * 0.62); legs4(J, -1.35, 0.95, 0.35, 0.25, 1); to(n.neck.rotation, 'x', -0.35); to(n.jaw.rotation, 'x', 0.35 + 0.75 * ease(q.h * 1.6)); add(J.tail.rotation, 'x', 0.5); }
      if (air) { const z = c01(q.s / 0.1), f = ease(q.s / 0.45); to(J.body.rotation, 'x', lerp(-0.35 - q.e * 0.5, 0.3, f)); legs4(J, lerp(-1.3, -0.35, f), lerp(0.9, -0.2, f), 0.5, 0.3, 1); to(n.jaw.rotation, 'x', lerp(1.1, 0, z)); add(n.neck.rotation, 'y', 0.5 * sin(q.s * 30) * (1 - f)); add(n.neck.rotation, 'x', 0.35 * (1 - f)); }
      if (q.down) { const z = 1 - ease(q.s / 1.2); to(J.body.position, 'y', J.bodyY - 0.4 * s, z); legs4(J, -0.5, 0.35, 0.9, -0.3, z); }
    },
  };
  HA.P.houndlord = {
    wind(o, k, dt) { const p = hand(o); if (Math.random() < dt * (8 + 30 * k)) FX().norm.spawn(p.x + R(-0.15, 0.15), p.y, p.z + R(-0.15, 0.15), o.b ? sin(o.b.yaw) * 1.4 : 0, 0.5, o.b ? cos(o.b.yaw) * 1.4 : 0, 0.5, 0.08, 0.35, 0.7, 0.68, 0.66, 0.35, -0.2, 2); },
    go(o, u, dt) { const b = o.b; if (!b || !dt) return; const p = b.root.position; for (let i = 0; i < 2; i++) FX().norm.spawn(p.x + R(-0.5, 0.5), p.y + R(0.3, 1.4), p.z + R(-0.5, 0.5), 0, -0.6, 0, 0.35, 0.25, 0.5, 0.2, 0.18, 0.17, 0.4, 0, 1); },
    // two rows of teeth come together where it bit
    make(o) { o.up = grp(o.g); o.dn = grp(o.g); for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.36, l = i === 1 || i === 5 ? 0.42 : 0.26; m3(o.up, PG().cone, glow('fang', 0xffe2c8, 0.75), 0.06, l, 0.06, sin(a) * 0.62, 0, cos(a) * 0.62, Math.PI); m3(o.dn, PG().cone, glow('fang', 0xffe2c8, 0.75), 0.06, l * 0.85, 0.06, sin(a) * 0.55, 0, cos(a) * 0.55); } },
    start(o) { o.up.visible = o.dn.visible = false; },
    hit(o) { o.up.visible = o.dn.visible = true; o.g.position.copy(o.at); o.g.rotation.set(0, Math.atan2(-o.dir.x, -o.dir.z), 0); puff(o.at, [0.6, 0.55, 0.5], 5, 1.2, 0.2, 0.4); },
    after(o, t) { const k = ease(t / 0.09); o.up.position.y = lerp(0.75, 0.1, k); o.dn.position.y = lerp(-0.75, -0.1, k); o.up.visible = o.dn.visible = t < 0.2; return t < 0.25; },
  };

  // ================================================================ the king of bones: three spears of bone stand up out of the floor beside it and are sent up together
  const arm = (J, i, e, k, sp) => { to(J.arms[i].sh.rotation, 'x', -1.57 - e, k); to(J.arms[i].sh.rotation, 'z', (i ? 1 : -1) * (sp === undefined ? 0.15 : sp), k); };
  const handAt = (b, i, y) => at(b.J.arms[i].hand, 0, y || -0.2, 0);
  const headAt = (b, y, z) => at(b.J.head, 0, y || 0, z || 0);
  const poleEnd = (b) => (b.J.tip || b.J.end).getWorldPosition(V());
  HA.T.boneking = {
    name: '骨の槍', n: 3, W: 0.95, W2: 0.72, lap: 0.2, H: 0.58, r: 1.25, dmg: 30, every: 5, far: 26,
    from: (b) => headAt(b, 1.2, 0), cry: (b, i) => { if (!i) G.sfx.monster(b.pos, 'roar', 0.4, 0.8); G.sfx.magic(b.pos, 'dark'); },
    loose: (b) => G.sfx.whoosh(0.4, 1.2), sound: (b, c) => G.sfx.impact(c, 'bone'),
    pose(b, J, q) {
      const t = ease(q.a), o = q.h, f = q.s >= 0 ? 1 - ease(q.s / 0.3) : 1;
      arm(J, 0, lerp(0.9 + 0.1 * sin(q.t * 9), q.e, o), t * f, 0.5 - 0.3 * o); arm(J, 1, lerp(-0.9, 1.25, t) - 0.9 * o, f, 0.35); to(J.arms[1].hand.rotation, 'x', lerp(0, 1.2, t), f);
      to(J.torso.rotation, 'x', -0.22 * t + 0.42 * o * f); to(J.torso.rotation, 'y', lerp(0.35 * t, -0.35, o) * f); to(J.head.rotation, 'x', -q.e * 0.6, t * f);
    },
  };
  HA.P.boneking = {
    make(o) { o.s = []; for (let i = 0; i < 3; i++) { const x = grp(o.g); m3(x, PG().cyl8, bone(), 0.055, 1.5, 0.055, 0, -0.35, 0); m3(x, PG().cone, bone(), 0.12, 0.75, 0.07, 0, 0.75, 0); m3(x, PG().sph, bone(), 0.11, 0.09, 0.1, 0.05, -1.1, 0); m3(x, PG().sph, bone(), 0.1, 0.09, 0.1, -0.06, -1.1, 0); for (let j = 0; j < 3; j++) m3(x, PG().cone, bone(), 0.03, 0.26, 0.03, j % 2 ? 0.07 : -0.07, 0.2 - j * 0.28, 0, 0, 0, j % 2 ? -2.2 : 2.2); o.s.push(x); } },
    place(o, i) { const a = (o.b ? o.b.yaw : 0) + [1.9, -1.9, Math.PI][i], r = 1.35; return V(o.from.x + sin(a) * r, o.from.y + [0.1, 0.1, 0.9][i], o.from.z + cos(a) * r); },
    wind(o, k, dt) {
      hand(o); const c = body0(o), e = ease(k * 1.5), fy = o.b ? o.b.root.position.y : o.from.y - 3;
      o.s.forEach((x, i) => { const p = this.place(o, i); x.position.set(p.x, lerp(fy - 1.2, p.y, e), p.z); v1.copy(c).sub(x.position); q0.setFromUnitVectors(UP, v1.normalize()); x.quaternion.set(0, 0, 0, 1).slerp(q0, ease(k * 2 - 0.9)); x.position.x += 0.03 * sin(o.t * 50 + i); if (k < 0.5 && Math.random() < dt * 24) puff(V(p.x, fy + 0.1, p.z), [0.5, 0.46, 0.4], 1, 0.8, 0.2); });
    },
    let(o) { o.p = o.s.map((x) => x.position.clone()); },
    go(o, u) { const e = Math.pow(u, 2.2); o.s.forEach((x, i) => { v0.copy(o.at).sub(o.p[i]); const L = v0.length(); v0.multiplyScalar(1 / L); x.position.copy(o.p[i]).addScaledVector(v0, Math.max(0, L - 0.9) * e - 0.35 * sin(Math.min(1, u * 3) * Math.PI) * (u < 0.34 ? 1 : 0)); face(x, v0); }); },
    hit(o) { spark(o.at, [1, 0.9, 0.7], 12, 5, 0.07); FX().debris(o.at, bone(), 12, 0.16, 5); puff(o.at, [0.72, 0.68, 0.58], 8, 1.6, 0.25); o.g.visible = false; },
    after: (o, t) => t < 0.1,
  };

  // ================================================================ the warlock: a gate opens over you and a black stake is driven down out of it, as far as where you were
  const VIO = [0.75, 0.25, 1.2];
  const gateY = (o, c) => { if (o.gh === undefined || Math.abs(o.gx - c.x) + Math.abs(o.gz - c.z) > 1) { o.gx = c.x; o.gz = c.z; o.gh = Math.min(3.4, A.roof(c, 4) - c.y - 0.25); } return Math.max(0.9, o.gh); };
  const ORB = (b) => (b.J.tip || b.J.end).getWorldPosition(V());
  const castPose = (b, J, q, side) => {
    const t = ease(q.a), f = q.s >= 0 ? 1 - ease(q.s / 0.35) : 1, h = q.h;
    arm(J, 1, lerp(0.4, 1.15, t) - 1.1 * h, f, 0.25); to(J.arms[1].hand.rotation, 'x', lerp(0.3, 1.0, t) * (1 - 0.6 * h), f); arm(J, 0, lerp(0, q.e, t) + 0.12 * sin(q.t * 7) * (1 - h), f, side === undefined ? 0.45 : side);
    to(J.torso.rotation, 'x', -0.24 * t + 0.4 * h * f); to(J.head.rotation, 'x', -q.e * 0.65, t * f); add(J.hips.position, 'y', 0.35 * t * (1 - h) * f);
  };
  HA.T.warlock = {
    name: '冥門の杭', n: 5, W: 1.0, W2: 0.8, lap: 0.25, H: 0.58, r: 1.25, dmg: 22, every: 5, far: 26, over: true,
    from: ORB, cry: (b) => G.sfx.magic(b.pos, 'dark'), sound: (b, c) => { G.sfx.magic(c, 'dark'); G.sfx.impact(c, 'stone'); },
    pose: (b, J, q) => castPose(b, J, q),
  };
  HA.P.warlock = {
    make(o) { o.gate = grp(o.g); m3(o.gate, new THREE.CircleGeometry(1, 40), mat('void', 0x020004, { roughness: 1, side: THREE.DoubleSide }), 1, 1, 1, 0, 0, 0, -Math.PI / 2); m3(o.gate, PG().torus, glow('vio', 0xa050ff, 0.95), 1.04, 1.04, 0.9, 0, 0, 0, Math.PI / 2); o.rune = m3(o.gate, new THREE.RingGeometry(0.72, 0.8, 7), glow('vio', 0xa050ff, 0.95), 1, 1, 1, 0, -0.03, 0, -Math.PI / 2); o.spike = grp(o.g); m3(o.spike, PG().cone, mat('stake', 0x1a1220, { metalness: 0.4, roughness: 0.35, emissive: 0x2a0848, emissiveIntensity: 0.8 }), 0.26, 2.3, 0.26, 0, 1.15, 0, Math.PI); for (let i = 0; i < 4; i++) m3(o.spike, PG().cone, mat('stake'), 0.06, 0.5, 0.06, cos(i * 1.57) * 0.16, 1.2 + i * 0.2, sin(i * 1.57) * 0.16, sin(i * 1.57) * 0.7, 0, -cos(i * 1.57) * 0.7); },
    start(o) { o.gh = undefined; o.spike.visible = false; },
    ring(o, c, k) { const h = gateY(o, c); o.gate.position.set(c.x, c.y + h, c.z); o.gate.scale.setScalar(Math.max(0.01, k * 1.15)); o.rune.rotation.z = o.t * 2.4; return h; },
    wind(o, k, dt) { const c = body0(o); this.ring(o, c, ease(k * 1.4)); gather(hand(o), VIO, k, dt, 0.8); if (Math.random() < dt * 30) mote(o.gate.position, VIO, 0.14, 0.5, 0.9 * k); },
    go(o, u, dt) { const h = this.ring(o, o.at, 1), e = u < 0.62 ? 0.28 * ease(u / 0.62) : 0.28 + 0.72 * Math.pow((u - 0.62) / 0.38, 2); o.spike.visible = true; o.spike.position.set(o.at.x, lerp(o.at.y + h, o.at.y - 0.25, e), o.at.z); o.spike.scale.set(1, Math.min(1, 0.15 + e * 1.1), 1); if (dt) mote(o.spike.position, VIO, 0.12, 0.3, 0.2); },
    hit(o) { spark(o.at, VIO, 26, 7, 0.13); puff(o.at, [0.16, 0.08, 0.22], 9, 1.8, 0.3); FX().flash(o.at, 0xa050ff, 26, 0.2, 9); },
    after(o, t) { const k = 1 - ease(t / 0.35); o.gate.scale.setScalar(Math.max(0.01, k * 1.15)); o.spike.scale.set(k, k, k); return t < 0.35; },
  };

  // ================================================================ the three-headed hound: one head after another is thrown up and breathes
  const BRE = [[1.5, 0.62, 0.16], [0.6, 0.95, 1.3], [0.55, 1.15, 0.3]], BEL = ['fire', 'frost', 'poison'];
  const headNo = (b, i) => [0, 1, 2][i % 3];
  HA.T.cerberus = {
    name: '三つの息', n: 4, W: 0.9, W2: 0.72, lap: 0.22, H: 0.58, r: 1.3, dmg: 28, every: 5, far: 20,
    from: (b, i) => mouth(b, headNo(b, i)), cry: (b, i) => G.sfx.monster(b.pos, 'snarl', 0.45 + 0.12 * i, 0.9), loose: (b, st) => G.sfx.fire(st.from, true), sound: (b, c) => G.sfx.fire(c, true),
    pose(b, J, q) {
      const s = QS(b); to(J.body.rotation, 'x', -0.16 - 0.1 * q.e, ease(q.a * 3)); legs4(J, -0.25, 0.35, 0.2, -0.2, ease(q.a * 3));
      J.heads.forEach((h, i) => { const me = i === headNo(b, q.i), f = q.s >= 0 ? 1 - ease(q.s / 0.3) : 1; if (me) { const draw = q.h > 0 ? 1 - ease(q.h / 0.3) : ease(q.a); to(h.neck.rotation, 'x', -q.e * 0.95 - 0.15 - 0.35 * draw, f); to(h.neck.rotation, 'y', 0, f); to(h.jaw.rotation, 'x', q.h > 0 ? 0.95 : 0.15 + 0.35 * ease(q.a * 2 - 1), f); add(h.neck.position, 'z', -0.22 * s * draw * f); } else { to(h.neck.rotation, 'x', 0.25, 0.7); add(h.neck.rotation, 'y', (i - 1) * -0.25); to(h.jaw.rotation, 'x', 0.25 + 0.1 * sin(q.t * 9 + i)); } });
    },
  };
  HA.P.cerberus = {
    col: (o) => BRE[headNo(o.b, o.i)],
    wind(o, k, dt) { const p = hand(o); gather(p, this.col(o), k, dt, 0.7, 0.13); if (k > 0.4 && o.i === 0) FX().flameLick(p.x, p.y, p.z, 0.5 + k * 0.6); },
    go(o, u, dt) {
      // (a tongue of it from the jaws to as far as it has come; the last of the way all at once)
      const c = this.col(o), e = Math.pow(u, 1.6), w = BEL[headNo(o.b, o.i)], n = dt ? 9 : 0; for (let i = 0; i < n; i++) { const k = R(Math.max(0, e - 0.35), e), r = 0.12 + 0.5 * k, p = v0.copy(o.from).addScaledVector(o.dir, o.L * k); FX()[w === 'fire' ? 'flame' : 'add'].spawn(p.x + R(-r, r), p.y + R(-r, r), p.z + R(-r, r), o.dir.x * 7, o.dir.y * 7, o.dir.z * 7, 0.26, 0.35 + 0.5 * k, 0.25, c[0], c[1], c[2], 0.85, 0, 1); }
      if (w === 'frost' && dt) FX().norm.spawn(v0.x, v0.y, v0.z, 0, 0.2, 0, 0.6, 0.3, 0.9, 0.8, 0.88, 0.95, 0.3, 0, 1);
    },
    hit(o) { const w = BEL[headNo(o.b, o.i)], c = this.col(o); if (w === 'fire') FX().fireBurst(o.at, 0.9); if (w === 'frost') FX().iceBurst(o.at, 16, 5, 1.4); spark(o.at, c, 22, 5.5, 0.3, 0.4); puff(o.at, w === 'poison' ? [0.3, 0.45, 0.15] : w === 'frost' ? [0.75, 0.85, 0.95] : [0.14, 0.12, 0.11], 8, 1.7, 0.35); FX().flash(o.at, [0xff8030, 0x90d0ff, 0x80ff50][headNo(o.b, o.i)], 24, 0.2, 9); },
    after: (o, t) => t < 0.1,
  };

  // ================================================================ the madman: a hook on a chain whirled over its head and thrown; it drags down whoever it takes
  const chained = (o, a, b, r, sag) => { o.ch = o.ch && !o.ch.gone ? o.ch : G.vfx.ray('chain'); o.ch.set(a, b, r, sag); };
  HA.T.madman = {
    name: '鎖の鉤', thr: true, n: 3, W: 0.95, W2: 0.72, v: 32, T: 0.41, r: 0.85, tether: 5, dmg: 20, every: 5, far: 24,
    from: (b) => handAt(b, 1, -0.1), cry: (b, i) => { G.sfx.chain(0.8, 0.5); if (!i) G.sfx.monster(b.pos, 'screech', 1.1, 0.8); }, loose: () => { G.sfx.whoosh(0.35, 1.3); G.sfx.chain(0.5, 0.5); },
    pose(b, J, q) {
      const w = q.t * 13, f = q.s >= 0 ? 1 - ease(q.s / 0.4) : 1, th = q.wh;
      arm(J, 1, lerp(1.35 + 0.16 * sin(w), q.e - 0.1, th), f, 0.15 + 0.2 * cos(w) * (1 - th)); arm(J, 0, -0.5 + 0.4 * th, f, 0.7); to(J.torso.rotation, 'y', lerp(0.3 * sin(w), -0.7, th), f); to(J.torso.rotation, 'x', lerp(-0.1, 0.35, th), f); to(J.head.rotation, 'x', -q.e * 0.7 - 0.2, f); add(J.hips.position, 'y', -0.15 * ease(q.a) * f);
      if (q.s >= 0) { const y = Math.sin(c01(q.s / 0.3) * Math.PI); add(J.torso.rotation, 'x', -0.5 * y); add(J.arms[1].sh.rotation, 'x', 0.9 * y); }
    },
  };
  HA.P.madman = {
    make(o) { o.hk = grp(o.g); o.ms = [o.hk]; const tor = new THREE.TorusGeometry(0.24, 0.055, 7, 14, 4.1); m3(o.hk, tor, iron(), 1, 1, 1, 0, 0.1, 0, 0, 0, 2.3); m3(o.hk, PG().cone, iron(), 0.075, 0.26, 0.075, -0.24, 0.22, 0, 0, 0, 0.25); m3(o.hk, PG().cyl8, iron(), 0.05, 0.4, 0.05, 0, -0.3, 0); },
    hold(o, x, j, k, dt, p) { const a = o.t * 13, r = 0.9 + 0.5 * k; x.position.set(p.x + cos(a) * r, p.y + 0.5, p.z + sin(a) * r); face(x, V(cos(a), 0.15, sin(a))); chained(o, p, x.position, 0.045, 0.05); },
    fly(o, x, j, p, v) { const h = o.hand(); face(x, v0.copy(p).sub(h)); chained(o, h, p, 0.045, 0.5 * (1 - c01(o.t / 0.3))); },
    land(o, x, p, how) { o.s = how === 2; if (how) { spark(p, [1.3, 0.9, 0.5], o.s ? 16 : 8, 5, 0.06); FX().debris(p, iron(), 4, 0.07, 3); G.sfx.impact(p, 'metal'); } return 0.4; },
    after(o, x, p, t) { const h = o.hand(), k = ease(t / 0.4); x.position.lerpVectors(p, h, k); x.position.y -= 1.2 * sin(k * Math.PI); chained(o, h, x.position, 0.045, 0.3 * k); },
  };

  // ================================================================ the great skeleton: its arm comes apart at the joints, goes up as a row of bones, and the hand claps down on you
  HA.T.ossuary = {
    name: '伸びる骨の手', n: 2, W: 1.0, W2: 0.85, lap: 0.35, H: 0.62, r: 1.35, dmg: 38, every: 5, far: 20, over: false,
    from: (b, i) => at(b.J.arms[i % 2 ? 0 : 1].el, 0, -0.5, 0), cry: (b, i) => { if (!i) G.sfx.monster(b.pos, 'roar', 0.3, 0.9); G.sfx.impact(b.pos, 'bone'); }, loose: () => G.sfx.whoosh(0.5, 0.6), sound: (b, c) => { G.sfx.impact(c, 'bone'); G.sfx.whoosh(0.3, 0.8); },
    pose(b, J, q) {
      const i = q.i % 2 ? 0 : 1, t = ease(q.a), f = q.s >= 0 ? 1 - ease(q.s / 0.45) : 1, h = ease(q.h * 1.4 - 0.4), sd = i ? 1 : -1;
      arm(J, i, lerp(-1.2, q.e + 0.35, t) - 0.9 * h, f, 0.3 + 0.25 * t); arm(J, 1 - i, -1.1, f, 0.6); to(J.torso.rotation, 'y', sd * lerp(0.55 * t, -0.35, h), f); to(J.torso.rotation, 'z', sd * -0.16 * t, f); to(J.torso.rotation, 'x', lerp(-0.2 * t, 0.3, h), f); to(J.head.rotation, 'x', -q.e * 0.7, t * f);
    },
  };
  HA.P.ossuary = {
    make(o) {
      o.b0 = []; for (let i = 0; i < 34; i++) { const x = grp(o.g); m3(x, PG().cyl8, bone(), 0.1, 0.72, 0.1); m3(x, PG().sph, bone(), 0.17, 0.12, 0.15, 0, 0.36, 0); m3(x, PG().sph, bone(), 0.17, 0.12, 0.15, 0, -0.36, 0); o.b0.push(x); }
      const h = (o.h = grp(o.g)); m3(h, PG().sph, bone(), 0.44, 0.14, 0.4); for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.42, f = grp(h); f.rotation.y = a * (i === 0 ? 1.7 : 1); const l = i === 0 ? 0.4 : 0.52; m3(f, PG().cyl8, bone(), 0.06, l, 0.06, 0, 0, 0.35 + l / 2, Math.PI / 2); const k = grp(f); k.position.z = 0.35 + l; k.rotation.x = 0.55; m3(k, PG().sph, bone(), 0.085, 0.085, 0.085); m3(k, PG().cyl8, bone(), 0.05, l * 0.8, 0.05, 0, 0, l * 0.4, Math.PI / 2); m3(k, PG().cone, bone(), 0.055, 0.26, 0.055, 0, -0.03, l * 0.8 + 0.1, Math.PI / 2 + 0.3); }
    },
    lay(o, a, tip, bow) { const n = Math.max(7, Math.min(o.b0.length, Math.ceil(a.distanceTo(tip) * 1.08 / 0.86))), p = (k) => V(lerp(a.x, tip.x, k), lerp(a.y, tip.y, k) + bow * 4 * k * (1 - k), lerp(a.z, tip.z, k)); for (let i = 0; i < o.b0.length; i++) { const q = p(i / n), r = p((i + 1) / n), x = o.b0[i]; x.visible = i < n; if (i >= n) continue; x.position.copy(q).lerp(r, 0.5); v0.copy(r).sub(q); const L = v0.length(); face(x, v0); x.scale.set(1, Math.max(0.2, Math.min(1.1, L / 0.8)), 1); } const d = v0.set(tip.x - a.x, 0, tip.z - a.z); o.h.rotation.set(0, Math.atan2(d.x, d.z), 0); o.h.rotation.order = 'YXZ'; o.h.position.copy(tip); },
    over: (o, c) => { const w = Math.min(2.3, A.roof(c, 3.4) - c.y - 0.5); return V(c.x, c.y + Math.max(0.5, w), c.z); },
    wind(o, k, dt) { const a = hand(o), c = this.over(o, body0(o)), e = ease(k); this.lay(o, a, V(lerp(a.x, c.x, e), lerp(a.y, c.y, e), lerp(a.z, c.z, e)), 0.9 * e); o.h.rotation.x = -0.5 * e; if (Math.random() < dt * 14) puff(o.b0[Math.floor(Math.random() * 7)].position, [0.66, 0.62, 0.52], 1, 0.5, 0.14); },
    let(o) { o.p = o.h.position.clone(); },
    go(o, u) { const a = hand(o), up = this.over(o, o.at), e = u < 0.55 ? 0 : Math.pow((u - 0.55) / 0.45, 1.7), r = ease(u / 0.5), y = lerp(lerp(o.p.y, up.y + 0.25, r), o.at.y + 0.1, e); this.lay(o, a, V(lerp(o.p.x, o.at.x, r), y, lerp(o.p.z, o.at.z, r)), 0.9 * (1 - 0.6 * e)); o.h.rotation.x = lerp(-0.7, 0.35, e); },
    hit(o) { puff(o.at, [0.7, 0.66, 0.55], 10, 2.2, 0.3); spark(o.at, [1, 0.9, 0.7], 10, 5, 0.07); },
    after(o, t) { const a = hand(o), k = ease(t / 0.5), p = v1.set(o.at.x, o.at.y - 1.1 * ease(t / 0.15), o.at.z).clone(); this.lay(o, a, p.lerp(a, k), 0.3 * (1 - k)); return t < 0.5; },
  };

  // ================================================================ the hollow knight: two cuts sent up slantwise, one across the other
  HA.T.hollowknight = {
    name: '飛ぶ斬撃', n: 2, W: 0.9, W2: 0.72, lap: 0.12, H: 0.56, r: 1.3, dmg: 34, every: 5, far: 26,
    from: (b) => at(b.J.torso, 0, 1.2, 0.8), cry: (b, i) => { if (!i) G.sfx.monster(b.pos, 'roar', 0.5, 0.7); G.sfx.attackWind(b.pos, true); }, loose: () => G.sfx.swing(true, 'blade'), sound: (b, c) => G.sfx.ice(c),
    pose(b, J, q) {
      const sd = q.i % 2 ? -1 : 1, t = ease(q.a), h = ease(q.h * 5), f = q.s >= 0 ? 1 - ease(q.s / 0.35) : 1;
      arm(J, 1, lerp(sd > 0 ? -1.5 : 1.5, sd > 0 ? 1.5 : -1.1, h), t * f, lerp(0.7, -0.5, h) * sd); to(J.arms[1].hand.rotation, 'x', 1.25, t * f); arm(J, 0, 0.2, t * f * 0.8, 0.5); to(J.torso.rotation, 'y', sd * lerp(1.0, -0.9, h), t * f); to(J.torso.rotation, 'x', lerp(0.3, -0.35, h), t * f); to(J.head.rotation, 'x', -q.e * 0.6, t * f); add(J.hips.position, 'y', -0.25 * t * (1 - h) * f);
    },
  };
  HA.P.hollowknight = {
    make(o) { const a = new THREE.RingGeometry(0.72, 1, 36, 1, 0.35, Math.PI - 0.7), c = new THREE.RingGeometry(0.9, 0.985, 36, 1, 0.3, Math.PI - 0.6); o.c = grp(o.g); m3(o.c, a, glow('cut', 0x5090e0, 0.55), 1.5, 1.7, 1, 0, -0.9, 0); m3(o.c, c, glow('cut2', 0xe0f0ff, 1), 1.5, 1.7, 1, 0, -0.9, 0.01); },
    start(o) { o.c.visible = false; },
    wind(o, k, dt) { const p = hand(o); if (o.b && o.b.J.tip) { const e = o.b.J.tip.getWorldPosition(V()); gather(e, [0.5, 0.8, 1.4], k, dt, 0.7); } else gather(p, [0.5, 0.8, 1.4], k, dt, 0.7); },
    let(o) { o.c.visible = true; const z = o.dir, x = v0.crossVectors(UP, z); if (x.lengthSq() < 0.01) x.set(1, 0, 0); x.normalize(); const y = v1.crossVectors(z, x).normalize(), m = new THREE.Matrix4(); const r = x.clone().multiplyScalar(cos(o.i % 2 ? 2.35 : 0.8)).addScaledVector(y, sin(o.i % 2 ? 2.35 : 0.8)); m.makeBasis(r, z, r.clone().cross(z)); o.c.quaternion.setFromRotationMatrix(m); },
    go(o, u, dt) { const e = Math.pow(u, 1.4); o.c.position.copy(o.from).addScaledVector(o.dir, o.L * e); o.c.scale.setScalar(0.45 + 0.55 * ease(u * 2)); if (dt) for (let i = 0; i < 3; i++) mote(o.c.position, [0.5, 0.8, 1.3], 0.1, 0.3, 0.9); },
    hit(o) { spark(o.at, [0.7, 1, 1.5], 24, 8, 0.09); FX().flash(o.at, 0x90c0ff, 26, 0.18, 9); },
    after(o, t) { o.c.position.addScaledVector(o.dir, 0.12); o.c.scale.multiplyScalar(0.8); return t < 0.1; },
  };

  // ================================================================ the lich: six spears of ice hang in a ring round you, shiver, and close
  HA.T.lich = {
    name: '氷の槍', n: 5, W: 1.0, W2: 0.8, lap: 0.25, H: 0.58, r: 1.2, dmg: 22, elem: 'frost', every: 5, far: 26, over: true,
    from: ORB, cry: (b) => G.sfx.ice(b.pos), loose: (b, st) => G.sfx.ice(st.at), sound: (b, c) => G.sfx.ice(c), pose: (b, J, q) => castPose(b, J, q, 0.7),
  };
  HA.P.lich = {
    make(o) { o.s = []; for (let i = 0; i < 6; i++) { const x = grp(o.g); m3(x, PG().oct3, ice(), 0.11, 0.85, 0.09); m3(x, PG().oct3, ice(), 0.05, 0.3, 0.05, 0.08, -0.35, 0, 0, 0, -0.5); m3(x, PG().oct3, glow('icec', 0xb0f0ff, 0.5), 0.05, 0.7, 0.04); o.s.push(x); } },
    set(o, c, r, k, dt) { o.s.forEach((x, i) => { const a = i / 6 * TAU + o.seed, y = i % 2 ? 1.5 : 0.6; v1.set(cos(a) * r, y * r / 2.5, sin(a) * r); x.position.copy(c).add(v1); face(x, v1.clone().negate()); x.scale.setScalar(Math.max(0.01, k)); if (dt && Math.random() < dt * 8) mote(x.position, [0.6, 0.9, 1.2], 0.07, 0.5, 0.25); }); },
    wind(o, k, dt) { this.set(o, body0(o), 2.9, ease(k * 1.6), dt); gather(hand(o), [0.45, 0.9, 1.2], k, dt, 0.7); },
    go(o, u, dt) { const e = u < 0.6 ? -0.12 * ease(u / 0.6) : Math.pow((u - 0.6) / 0.4, 1.8) - 0.12 * (1 - (u - 0.6) / 0.4), s = u < 0.6 ? 0.04 * sin(o.t * 90) : 0; this.set(o, o.at, lerp(2.9, 0.55, e) + s, 1, dt); },
    hit(o) { FX().iceBurst(o.at, 26, 6, 1.5); spark(o.at, [0.7, 1, 1.3], 14, 6, 0.1); puff(o.at, [0.78, 0.88, 0.95], 8, 1.4, 0.3); FX().flash(o.at, 0xa0e8ff, 24, 0.2, 9); o.g.visible = false; },
    after: (o, t) => t < 0.1,
  };

  // ================================================================ the behemoth: it digs its horns in and heaves a boulder up at you; it breaks where you were
  const crown = (b) => at(b.J.heads[0].head, 0, 0.75 * QS(b), 0.5 * QS(b));
  HA.T.behemoth = {
    name: '岩の放り上げ', thr: true, n: 3, W: 1.1, W2: 0.9, v: 21, g: 9, T: 0.54, r: 1.1, dmg: 34, every: 5, far: 24,
    from: (b) => crown(b), cry: (b, i) => { if (!i) G.sfx.monster(b.pos, 'roar', 0.25, 0.9); G.sfx.impact(b.pos, 'stone'); }, loose: () => G.sfx.whoosh(0.5, 0.5),
    pose(b, J, q) {
      const s = QS(b), n = J.heads[0], dig = Math.sin(c01(q.a / 0.45) * Math.PI / 2) * (1 - ease((q.a - 0.42) / 0.35)), up = ease((q.a - 0.42) / 0.35), th = q.wh, f = q.s >= 0 ? 1 - ease(q.s / 0.5) : 1;
      to(J.body.rotation, 'x', lerp(lerp(0, 0.3, dig), lerp(0.08, -0.42, th), up), f); add(J.body.position, 'y', -0.3 * s * dig * f); to(n.neck.rotation, 'x', lerp(0.95 * dig, lerp(0.5, -0.85, th), up), f); add(n.neck.rotation, 'y', 0.25 * sin(q.t * 11) * dig * f); to(n.jaw.rotation, 'x', 0.15 + 0.6 * th * f, f); legs4(J, lerp(-0.45, 0.25, th), lerp(0.3, 0.45, th), lerp(0.7, 0, th), -0.3, f * ease(q.a * 3));
    },
  };
  HA.P.behemoth = {
    make(o) { const ge = new THREE.IcosahedronGeometry(1, 1), p = ge.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(Math.round(x * 20) * 12.9 + Math.round(y * 20) * 78.2 + Math.round(z * 20) * 37.7) * 43758.5, f = 0.82 + 0.3 * (n - Math.floor(n)); p.setXYZ(i, x * f, y * f * 0.85, z * f); } ge.computeVertexNormals(); o.r = grp(o.g); m3(o.r, ge, rock(), 0.72, 0.72, 0.72); o.ms = [o.r]; },
    // (dug out from under its horns, and lying between them from then on)
    hold(o, x, j, k, dt, p) { const fy = o.b ? o.b.root.position.y : p.y - 2, e = ease((k - 0.25) / 0.35); x.position.set(p.x, lerp(fy - 0.6, p.y + 0.3, e), p.z); x.rotation.set(o.seed + 0.1 * sin(o.t * 30) * (1 - e), o.seed * 2, 0.6 * e); x.scale.setScalar(Math.max(0.01, ease(k * 4))); if (k < 0.55 && Math.random() < dt * 40) { puff(V(p.x, fy + 0.15, p.z), [0.5, 0.44, 0.38], 1, 1.4, 0.3); FX().debris(V(p.x, fy + 0.2, p.z), rock(), 1, 0.14, 4); } },
    fly(o, x, j, p, v, dt) { x.rotation.x += dt * 5; x.rotation.z += dt * 2.6; if (dt && Math.random() < dt * 36) puff(p, [0.5, 0.46, 0.42], 1, 0.4, 0.2); },
    land(o, x, p) { FX().debris(p, rock(), 18, 0.3, 6); puff(p, [0.52, 0.48, 0.43], 12, 2.4, 0.42); G.sfx.impact(p, 'stone'); G.sfx.explosion(p, 0.35); x.visible = false; },
  };

  // ================================================================ the weaver: its abdomen swings up over its back and spits balls of thread that open into nets
  HA.T.weaver = {
    name: '糸の網', thr: true, n: 6, W: 0.95, W2: 0.68, v: 26, g: 3, T: 0.47, r: 1.08, dmg: 22, every: 5, far: 24,
    from: (b) => at(b.J.abd, 0, -0.1 * b.J.bodyY / 1.5, -2.9 * b.J.bodyY / 1.5), cry: (b, i) => { if (!i) G.sfx.monster(b.pos, 'screech', 1.2, 0.8); else G.sfx.spit(b.pos); }, loose: (b) => G.sfx.spit(b.pos),
    pose(b, J, q) { const t = ease(q.i ? 1 : q.a), f = q.s >= 0 && q.last ? 1 - ease(q.s / 0.5) : 1, k = q.h > 0 && q.h < 1 ? Math.sin(c01(q.h * 2.2) * Math.PI) : 0; to(J.abd.rotation, 'x', 1.75 + 0.3 * (1 - q.e) + 0.3 * k - 0.12 * ease(q.a) * (q.h ? 0 : 1), t * f); add(J.abd.position, 'y', 0.5 * t * f); to(J.body.rotation, 'x', 0.28, t * f); add(J.body.position, 'y', (-0.15 - 0.2 * k) * t * f); J.fangs.forEach((x, i) => to(x.rotation, 'z', (i ? -1 : 1) * 0.45, t * f)); if (J.torso) { to(J.torso.rotation, 'x', -0.45, t * f); } },
  };
  HA.P.weaver = {
    make(o) {
      const sk = () => mat('silk', 0xe8e6dc, { roughness: 0.9, emissive: 0x38382f }); o.ball = m3(o.g, PG().sph, mat('silkb', 0xcbc8bb, { roughness: 1, emissive: 0x2c2c25 }), 0.26, 0.26, 0.26); for (let i = 0; i < 9; i++) m3(o.ball, PG().torus, sk(), 1, 1, 0.5, 0, 0, 0, i * 1.3, i * 2.1, 0); o.net = grp(o.g);
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; m3(o.net, PG().cyl8, sk(), 0.014, 1.3, 0.014, cos(a) * 0.65, 0, sin(a) * 0.65, Math.PI / 2, 0, 0).rotation.set(0, -a, Math.PI / 2); for (let r = 1; r <= 4; r++) { const b = a + TAU / 16, l = 2 * r * 0.32 * Math.sin(TAU / 16); m3(o.net, PG().cyl8, sk(), 0.011, l, 0.011, cos(b) * r * 0.32 * 0.96, 0, sin(b) * r * 0.32 * 0.96).rotation.set(0, -b - Math.PI / 2, Math.PI / 2); } }
      o.ms = [grp(o.g)]; o.ms[0].add(o.ball, o.net); o.th = m3(o.g, PG().cyl8, sk(), 0.012, 1, 0.012);
    },
    start(o) { o.net.visible = o.th.visible = false; o.ball.visible = true; },
    hold(o, x, j, k, dt, p) { x.position.copy(p); x.quaternion.identity(); o.ball.scale.setScalar(Math.max(0.01, 0.26 * ease(k) + 0.02 * sin(o.t * 30))); if (Math.random() < dt * 20) FX().norm.spawn(p.x + R(-0.4, 0.4), p.y + R(-0.4, 0.4), p.z + R(-0.4, 0.4), 0, 0, 0, 0.4, 0.03, 0.02, 0.9, 0.9, 0.85, 0.8, 0, 0); },
    // (it spreads as it goes, and goes on spread: a thread behind it to begin with)
    fly(o, x, j, p, v) { face(x, v); const k = ease((o.t - 0.12) / 0.22), h = o.hand(); v0.copy(p).sub(h); const L = v0.length(); o.th.visible = o.t < 0.35 && L > 0.05; if (o.th.visible) { o.th.position.copy(h).addScaledVector(v0, 0.5); face(o.th, v0); o.th.scale.set(0.012, L, 0.012); } o.net.visible = k > 0; o.net.scale.set(Math.max(0.05, k), 1, Math.max(0.05, k)); o.net.rotation.y = o.t * 2.5; o.net.children.forEach((c) => { c.position.y = -0.35 * k * Math.hypot(c.position.x, c.position.z); }); o.ball.visible = k < 0.6; },
    // (stuck to what it met, and sagging off it)
    land(o, x, p, how) { o.th.visible = false; o.ball.visible = false; o.net.visible = true; puff(p, [0.85, 0.85, 0.8], 5, 1, 0.15, 0.4); G.sfx.whoosh(0.2, 1.6); if (how === 1 && o.nrm) { face(x, o.nrm); x.position.copy(p).addScaledVector(o.nrm, 0.06); o.net.children.forEach((c) => { c.position.y = 0; }); return 1.6; } return 0.5; },
    after(o, x, p, t, T) { x.position.y = p.y - (T > 1 ? 0.15 * t * t : 5 * t * t); x.scale.setScalar(Math.max(0.01, 1 - ease((t - T + 0.4) / 0.4))); },
  };

  // ================================================================ the warden: the ball on its chain, whirled at its side and hurled up, and hauled back
  const ballAt = (b) => b.J.end.getWorldPosition(V());
  HA.T.warden = {
    name: '鉄球の投げ上げ', thr: true, n: 3, W: 1.0, W2: 0.82, v: 27, T: 0.46, r: 0.9, tether: 4, dmg: 34, every: 5, far: 20,
    from: (b) => handAt(b, 1, -0.3), cry: (b, i) => { G.sfx.chain(0.9, 0.6); if (!i) G.sfx.monster(b.pos, 'roar', 0.5, 0.8); }, loose: () => { G.sfx.whoosh(0.5, 0.6); G.sfx.chain(0.5, 0.6); },
    pose(b, J, q) {
      const w = q.t * 11, f = q.s >= 0 ? 1 - ease(q.s / 0.5) : 1, th = q.wh;
      arm(J, 1, lerp(-0.5 + 0.35 * sin(w), q.e + 0.2, th), f, lerp(0.55, 0.05, th)); arm(J, 0, -0.1, f, 0.3); to(J.torso.rotation, 'y', lerp(0.55 + 0.15 * cos(w), -0.75, th), f * ease(q.a * 4)); to(J.torso.rotation, 'x', lerp(0.18, -0.2, th), f); to(J.head.rotation, 'x', -q.e * 0.6, f); add(J.hips.position, 'y', -0.25 * ease(q.a) * (1 - th) * f);
      if (q.s >= 0) add(J.arms[1].sh.rotation, 'x', 0.7 * Math.sin(c01(q.s / 0.4) * Math.PI));
    },
  };
  HA.P.warden = {
    make(o) { o.bl = grp(o.g); o.ms = [o.bl]; m3(o.bl, PG().sph, iron(), 0.58, 0.58, 0.58); for (let i = 0; i < 14; i++) { const y = 1 - (i + 0.5) / 7, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4, c = m3(o.bl, PG().cone, iron(), 0.11, 0.38, 0.11, cos(a) * r * 0.68, y * 0.68, sin(a) * r * 0.68); face(c, V(cos(a) * r, y, sin(a) * r)); } },
    own(o, on) { if (o.b && o.b.J.end) o.b.J.end.visible = on; },
    hold(o, x, j, k, dt, p) { const a = o.t * 11, r = 1.25, y = o.b ? o.b.yaw : 0; this.own(o, false); x.position.set(p.x + sin(y) * cos(a) * r, p.y + sin(a) * r + 0.2, p.z + cos(y) * cos(a) * r); x.rotation.x = a; chained(o, p, x.position, 0.07, 0); if (dt) mote(x.position, [0.35, 0.3, 0.25], 0.12, 0.18, 0.2); },
    fly(o, x, j, p, v, dt) { this.own(o, false); x.rotation.x += dt * 12; chained(o, o.hand(), p, 0.07, 0.5 * (1 - c01(o.t / 0.3))); },
    land(o, x, p, how) { if (how) { spark(p, [1.4, 0.9, 0.45], 18, 6, 0.07); puff(p, [0.5, 0.48, 0.45], 6, 2, 0.25); G.sfx.impact(p, 'metal'); if (how === 1) FX().debris(p, G.world.mats.rock, 6, 0.14, 4); } return 0.5; },
    after(o, x, p, t) { const h = o.hand(), k = ease(t / 0.5); this.own(o, false); x.position.lerpVectors(p, h, k); x.position.y -= 1.4 * sin(k * Math.PI); chained(o, h, x.position, 0.07, 0.4 * sin(k * Math.PI)); },
    off(o) { this.own(o, !HA.flying.some((x) => x !== o && x.b === o.b && x.b)); },
  };

  // ================================================================ the arbiter: three sparks stand about you and discharge into one another
  const LIT = [1.5, 1.2, 0.5];
  HA.T.arbiter = {
    name: '三点の放電', n: 5, W: 1.0, W2: 0.78, lap: 0.2, H: 0.58, r: 1.3, dmg: 20, elem: 'shock', every: 5, far: 26, over: true,
    from: ORB, cry: (b) => G.sfx.magic(b.pos, 'holy'), loose: (b, st) => G.sfx.zap(st.at), sound: (b, c) => G.sfx.zap(c),
    pose(b, J, q) { castPose(b, J, q, 0.9); const t = ease(q.a) * (q.s >= 0 ? 1 - ease(q.s / 0.3) : 1); arm(J, 0, 1.2 - 1.0 * q.h, t, 0.85 - 0.7 * q.h); },
  };
  HA.P.arbiter = {
    make(o) { o.s = []; for (let i = 0; i < 3; i++) { const x = grp(o.g); m3(x, PG().sph, glow('spk', 0xfff0b0, 1), 0.13, 0.13, 0.13); m3(x, PG().sph, glow('spk2', 0xffc040, 0.3), 0.32, 0.32, 0.32); m3(x, PG().torus, glow('spk', 0xfff0b0, 1), 0.24, 0.24, 0.3, 0, 0, 0, 1.2, i, 0); o.s.push(x); } },
    set(o, c, r, w, k) { o.s.forEach((x, i) => { const a = i / 3 * TAU + w; x.position.set(c.x + cos(a) * r, c.y + 0.35 * sin(a * 2 + 1), c.z + sin(a) * r); x.scale.setScalar(Math.max(0.01, k)); x.rotation.y = o.t * 8; }); },
    wind(o, k, dt) { const c = body0(o).clone(), p = hand(o), e = ease(k * 1.8); this.set(o, V(lerp(p.x, c.x, e), lerp(p.y, c.y, e), lerp(p.z, c.z, e)), lerp(0.4, 1.9, e), o.t * 4, 0.4 + 0.6 * e); if (k > 0.5 && Math.random() < dt * 8) { const i = Math.floor(Math.random() * 3); FX().arcBolt(o.s[i].position, o.s[(i + 1) % 3].position, { col: 0xffe080, w: 0.025, life: 0.07, branches: 0 }); } },
    let(o) { o.w = o.W * 4; },
    go(o, u, dt) { this.set(o, o.at, lerp(1.9, 1.25, ease(u)), o.w, 1 + 0.5 * u); if (dt && Math.random() < dt * (14 + 30 * u)) { const i = Math.floor(Math.random() * 3); FX().arcBolt(o.s[i].position, o.s[(i + 1) % 3].position, { col: 0xffe080, w: 0.03 + 0.03 * u, life: 0.07, branches: 0 }); } },
    hit(o) { for (let i = 0; i < 3; i++) { FX().arcBolt(o.s[i].position, o.s[(i + 1) % 3].position, { col: 0xfff0b0, w: 0.13, life: 0.2, branches: 2 }); FX().arcBolt(o.s[i].position, o.at, { col: 0xffffff, w: 0.11, life: 0.18, branches: 2 }); } spark(o.at, LIT, 26, 8, 0.09); FX().flash(o.at, 0xffe890, 40, 0.2, 11); },
    after(o, t) { o.s.forEach((x) => x.scale.setScalar(Math.max(0.01, 1.5 * (1 - t / 0.2)))); return t < 0.2; },
  };

  // ================================================================ the minotaur: one cleaver and then the other, thrown end over end
  HA.T.minotaur = {
    name: '斧投げ', thr: true, n: 3, W: 1.0, W2: 0.75, v: 26, g: 5, T: 0.45, r: 0.95, dmg: 34, every: 5, far: 24,
    from: (b, i) => handAt(b, i % 2 ? 0 : 1, 0), cry: (b, i) => { if (!i) G.sfx.monster(b.pos, 'roar', 0.55, 0.9); G.sfx.attackWind(b.pos, true); }, loose: () => G.sfx.whoosh(0.5, 0.8),
    pose(b, J, q) {
      const i = q.i % 2 ? 0 : 1, sd = i ? 1 : -1, t = ease(q.a), th = q.wh, f = q.s >= 0 ? 1 - ease(q.s / 0.4) : 1;
      arm(J, i, lerp(2.0 * t, q.e - 0.5, th), f, lerp(0.35, 0, th)); to(J.arms[i].hand.rotation, 'x', lerp(-0.7 * t, 0.6, th), f); arm(J, 1 - i, lerp(0.3, -1.3, th), t * f, 0.5); to(J.torso.rotation, 'y', sd * lerp(0.8 * t, -0.8, th), f); to(J.torso.rotation, 'x', lerp(-0.25 * t, 0.6, th), f); to(J.head.rotation, 'x', -q.e * 0.7 - 0.3, f); to(J.legs[i].rotation, 'x', lerp(0.35 * t, -0.3, th), f); to(J.legs[1 - i].rotation, 'x', -0.35 * t, f);
    },
  };
  HA.P.minotaur = {
    make(o) { o.x = grp(o.g); o.ms = [o.x]; const wd = mat('haft', 0x3a281a, { map: tx('planks').map || null, roughness: 0.9 }), bl = mat('blade', 0x7a7a7e, { map: tx('metal').map || null, metalness: 0.9, roughness: 0.4 }); m3(o.x, PG().cyl8, wd, 0.055, 1.0, 0.055, 0, -0.2, 0); m3(o.x, PG().cyl8, iron(), 0.07, 0.1, 0.07, 0, -0.72, 0); const s = new THREE.Shape(); s.moveTo(-0.06, -0.3); s.quadraticCurveTo(0.35, -0.3, 0.62, -0.52); s.quadraticCurveTo(0.78, 0, 0.62, 0.52); s.quadraticCurveTo(0.35, 0.3, -0.06, 0.3); const ge = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.03, bevelSegments: 1, steps: 1 }); ge.translate(0, 0, -0.025); m3(o.x, ge, bl, 1, 1, 1, 0, 0.3, 0); m3(o.x, PG().cone, iron(), 0.07, 0.3, 0.07, -0.2, 0.3, 0, 0, 0, 1.57); },
    // (the one in its hand is gone from there while it flies)
    own(o, on) { const h = o.b && o.b.J.arms[o.i % 2 ? 0 : 1].hand, c = h && h.children[h.children.length - 1]; if (c) c.visible = on; },
    start(o) { o.x.visible = false; this.own(o, true); },
    hold(o, x, j, k, dt, p) { x.position.copy(p); if (Math.random() < dt * 20 * k) spark(p, [1.3, 0.5, 0.2], 1, 1.5, 0.06); },
    let(o) { o.x.visible = true; this.own(o, false); o.ax = Math.atan2(o.v[0].x, o.v[0].z); o.x.rotation.order = 'YXZ'; },
    // (end over end; the hand has the next out of the belt by the time it is down there)
    fly(o, x, j, p, v, dt) { x.rotation.set(0, o.ax - Math.PI / 2, -o.t * 17); if (o.t > 0.5) this.own(o, true); if (dt) FX().norm.spawn(p.x, p.y, p.z, 0, 0, 0, 0.14, 0.45, 0.5, 0.6, 0.6, 0.62, 0.14, 0, 0); },
    land(o, x, p, how) { spark(p, [1.4, 1, 0.6], 18, 6, 0.06); G.sfx.impact(p, 'metal'); if (how === 1) { x.rotation.set(0, o.ax - Math.PI / 2, -1.9); return 1.5; } o.dv = o.v[0].clone().multiplyScalar(-0.15).setY(2); return 0.7; },
    after(o, x, p, t, T) { if (T < 1) { x.position.set(p.x + o.dv.x * t, p.y + o.dv.y * t - 11 * t * t, p.z + o.dv.z * t); x.rotation.z = -t * 14; } x.scale.setScalar(Math.max(0.01, 1 - ease((t - T + 0.3) / 0.3))); if (t > 0.5) this.own(o, true); },
    off(o) { this.own(o, true); },
  };

  // ================================================================ the priest of ashes: a hoop of blue fire draws in about you and goes up in the middle
  const BLUE = 0x4a9cff;
  HA.T.cinderpriest = {
    name: '蒼火の輪', n: 5, W: 1.05, W2: 0.8, lap: 0.25, H: 0.6, r: 1.35, dmg: 26, elem: 'fire', every: 5, far: 26, over: true,
    from: ORB, cry: (b) => G.sfx.fire(b.pos, true), loose: (b, st) => G.sfx.fire(st.at, true), sound: (b, c) => { G.sfx.fire(c, true); G.sfx.explosion(c, 0.45); },
    pose(b, J, q) { castPose(b, J, q, 0.3); const t = ease(q.a) * (q.s >= 0 ? 1 - ease(q.s / 0.3) : 1); arm(J, 0, lerp(0.3, 1.0, q.a), t, lerp(1.25, 0.05, q.a * 0.4 + 0.6 * q.h)); to(J.torso.rotation, 'y', 0.3 * sin(q.t * 3), t * 0.6); },
  };
  HA.P.cinderpriest = {
    ring(o, c, r, n, s) { for (let i = 0; i < n; i++) { const a = R(0, TAU); FX().flameLick(c.x + cos(a) * r, c.y - 0.25 + 0.3 * sin(a * 2 + o.t * 5), c.z + sin(a) * r, s, BLUE); } },
    wind(o, k, dt) { if (!dt) return; const c = body0(o).clone(); this.ring(o, c, lerp(3.4, 2.4, ease(k)), 2 + Math.round(4 * k), 0.9 + 0.5 * k); const p = hand(o); FX().flameLick(p.x, p.y, p.z, 1 + k, BLUE); },
    go(o, u, dt) { if (!dt) return; this.ring(o, o.at, lerp(2.4, 0.35, Math.pow(u, 1.8)), 7, 1.5); },
    hit(o) { FX().fireBurst(o.at, 1.1, BLUE); for (let i = 0; i < 14; i++) FX().flameLick(o.at.x + R(-0.9, 0.9), o.at.y + R(-0.9, 0.9), o.at.z + R(-0.9, 0.9), 2.2, BLUE); spark(o.at, [0.4, 0.8, 1.6], 24, 6, 0.12); FX().flash(o.at, BLUE, 40, 0.25, 11); },
    after: (o, t) => t < 0.1,
  };

  // ================================================================ the drake of ash: it rears, draws its wings back and beats a blast of air up at you
  const wingsOf = (b) => { if (b._haW === undefined) { const J = b.J, no = new Set([J.tail, ...J.heads.map((h) => h.neck), ...J.legs.map((l) => l.hp)]); b._haW = J.body.children.filter((c) => !c.isMesh && !no.has(c) && Math.abs(c.position.x) > 0.3 * QS(b) && c.position.y > 0.4 * QS(b)); b._haW0 = b._haW.map((c) => c.rotation.clone()); } return b._haW; };
  HA.T.ashdrake = {
    name: '羽ばたきの突風', n: 3, W: 1.05, W2: 0.85, lap: 0.3, H: 0.64, r: 1.5, dmg: 36, every: 5, far: 22,
    from: (b) => at(b.J.body, 0, 1.0 * QS(b), 1.0 * QS(b)), cry: (b, i) => { if (!i) G.sfx.monster(b.pos, 'roar', 0.3, 0.9); G.sfx.whoosh(0.6, 0.4); }, loose: () => G.sfx.whoosh(0.7, 0.5), sound: (b, c) => G.sfx.whoosh(0.5, 0.7),
    pose(b, J, q) { const t = ease(q.i ? 1 : q.a), h = ease(q.h * 3), f = q.s >= 0 && q.i ? 1 - ease(q.s / 0.5) : 1, s = QS(b); to(J.body.rotation, 'x', lerp(-0.55, -0.3, h), t * f); add(J.body.position, 'y', 0.3 * s * t * f); legs4(J, lerp(-0.9, -0.3, h), 0.5, 0.9, -0.1, t * f); to(J.heads[0].neck.rotation, 'x', lerp(-0.3, 0.15, h) - q.e * 0.3, t * f); to(J.heads[0].jaw.rotation, 'x', 0.15 + 0.5 * h, t * f); },
  };
  HA.P.ashdrake = {
    // (its wings are no part of what is told of a body: each page beats them itself)
    beat(o, v) { const b = o.b; if (!b || b.dead) return; wingsOf(b).forEach((w, i) => { const z = b._haW0[i], sx = w.position.x < 0 ? -1 : 1; w.rotation.set(z.x - 0.35 * v, z.y - sx * 0.35 * v, z.z + sx * 0.75 * v); }); },
    wind(o, k, dt) { this.beat(o, ease(k)); const p = hand(o); gather(p, [0.5, 0.48, 0.44], k * 0.5, dt, 1.8, 0.12); if (Math.random() < dt * 20 * k && o.b) puff(V(p.x + R(-2, 2), o.b.root.position.y + 0.2, p.z + R(-2, 2)), [0.45, 0.43, 0.4], 1, 0.8, 0.3); },
    go(o, u, dt) {
      this.beat(o, lerp(1, -1, ease(u * 3))); if (!dt) return; const e = Math.pow(u, 1.3), v = o.L / o.H * 1.1;
      for (let i = 0; i < 7; i++) { const k = R(Math.max(0, e - 0.3), e), r = 0.5 + 1.0 * k, x = R(-r, r), y = R(-r, r), z = R(-r, r), p = v0.copy(o.from).addScaledVector(o.dir, o.L * k); FX().streak.spawn(p.x + x, p.y + y, p.z + z, o.dir.x * v, o.dir.y * v, o.dir.z * v, 0.16, 0.035, 0.75, 0.75, 0.72, 0, 0.5, 0.07); if (i < 3) FX().norm.spawn(p.x + x, p.y + y, p.z + z, o.dir.x * v * 0.5, o.dir.y * v * 0.5, o.dir.z * v * 0.5, 0.35, 0.3, 0.9, 0.55, 0.53, 0.5, 0.28, 0, 2); }
    },
    hit(o) { puff(o.at, [0.6, 0.58, 0.54], 16, 3.4, 0.5); for (let i = 0; i < 16; i++) { const a = R(0, TAU), x = cos(a), z = sin(a); FX().streak.spawn(o.at.x + x * 0.5, o.at.y + R(-0.6, 0.6), o.at.z + z * 0.5, x * 9 + o.dir.x * 5, R(-5, 1), z * 9 + o.dir.z * 5, 0.25, 0.035, 0.8, 0.8, 0.76, 0, 2, 0.06); } },
    after(o, t) { this.beat(o, -1 + ease(t / 0.4)); return t < 0.4; },
    off(o) { this.beat(o, 0); },
  };

  // ================================================================ the small ones (bosses7.js)
  // the shadow: a line through the air, then along it, blade out
  const pj = (b) => b.J.pj || {};
  HA.T.oboro = {
    name: '空の居合', n: 2, W: 0.95, W2: 0.72, H: 0.56, r: 1.25, dmg: 22, every: 5, far: 16, pose7: 'iai', rec: 0.4,
    from: (b) => at(b.J.torso, 0, 0.3, 0.2), cry: () => G.sfx.mech('boltBack', 0, 0.5), loose: () => { G.sfx.whoosh(0.35, 1.6); }, sound: () => G.sfx.swing(true, 'blade'),
    body: body({ mid: (b, p) => Object.assign(ahead(b, p, 0.5), { y: p.y - 1.2 }), ease: (u) => Math.pow(u, 1.8), rest: 0.14, off: (b) => { b.pose = 'dodge'; }, trail: (b, dt) => b.trail(dt, 0.03, 0x6a40c0), land: (b) => { b.pose = 'iai'; } }),
    pose(b, J, q) {
      const r = J.arms.r, l = J.arms.l, t = q.s < 0 && !q.up ? ease(q.a) : 0;
      to(J.hips.position, 'y', J.hipY - 0.32, t); to(J.torso.rotation, 'x', 0.5 - q.e * 0.55, t); to(J.head.rotation, 'x', -0.45 - q.e * 0.5, t); to(J.torso.rotation, 'y', 0.75, t); to(r.sh.rotation, 'x', 0.35, t); to(r.sh.rotation, 'z', -0.5, t); to(r.el.rotation, 'x', -1.2, t); add(r.hand.rotation, 'x', 0.05 * sin(q.t * 60) * t);
      if (q.up) { const cut = q.s < 0 ? ease(q.h * 5 - 4) : 1; to(J.torso.rotation, 'x', q.s < 0 ? 0.9 - q.e * 0.7 : 0.2); to(J.torso.rotation, 'y', lerp(0.95, -0.95, cut)); to(r.sh.rotation, 'x', lerp(0.4, -1.9, cut)); to(r.sh.rotation, 'z', lerp(-0.7, 0.7, cut)); to(r.el.rotation, 'x', lerp(-1.3, -0.1, cut)); to(l.sh.rotation, 'x', 0.8); J.legs.forEach((g1, i) => { to(g1.hp.rotation, 'x', i ? 0.7 : -0.9); to(g1.kn.rotation, 'x', i ? 0.7 : 1.3); }); }
    },
  };
  HA.P.oboro = {
    make(o) { o.c = m3(o.g, new THREE.RingGeometry(0.9, 1.5, 40, 1, 0.4, Math.PI - 0.8), glow('iai', 0xff5070, 0.8), 1, 1, 1); o.w = m3(o.g, new THREE.RingGeometry(1.36, 1.47, 40, 1, 0.35, Math.PI - 0.7), glow('iai2', 0xfff0f4, 1), 1, 1, 1); },
    start(o) { o.c.visible = o.w.visible = false; },
    wind(o, k, dt) { const p = hand(o); if (Math.random() < dt * (10 + 40 * k)) mote(p, [0.8, 0.15, 0.35], 0.08, 0.4, 0.6); },
    hit(o) { o.c.visible = o.w.visible = true; o.g.position.copy(o.at).addScaledVector(o.dir, -0.9); o.g.rotation.order = 'YXZ'; o.g.rotation.set(-1.2, Math.atan2(o.dir.x, o.dir.z) + Math.PI, o.i % 2 ? 0.6 : -0.6); spark(o.at, [1.6, 0.6, 0.8], 14, 7, 0.06); },
    after(o, t) { const k = 1 - ease(t / 0.2); o.c.scale.set(1, k, 1); o.w.scale.set(1, 0.4 + 0.6 * k, 1); return t < 0.2; },
  };

  // the fox: a wisp leaves each of its tails, and the three come together on you
  HA.T.foxfire = {
    name: '三つの狐火', n: 2, W: 1.0, W2: 0.8, lap: 0.25, H: 0.58, r: 1.25, dmg: 18, elem: 'fire', every: 5, far: 24, pose7: 'howl',
    from: (b) => at(b.J.head, 0, 0.9, 0), cry: (b, i) => { if (!i) G.sfx.monster(b.pos, 'snarl', 1.6, 0.7); G.sfx.fire(b.pos, true); }, loose: (b) => G.sfx.whoosh(0.3, 1.5), sound: (b, c) => G.sfx.fire(c, true),
    pose(b, J, q) { const t = ease(q.i ? 1 : q.a), h = ease(q.h * 4), f = q.s >= 0 && q.i ? 1 - ease(q.s / 0.4) : 1; J.tails.forEach((T, i) => { to(T.base.rotation, 'x', lerp(0.35, -0.9, h), t * f); to(T.base.rotation, 'y', (i - 1) * lerp(0.7, 0.3, h), t * f); T.segs.forEach((s) => to(s.rotation, 'x', lerp(0.16, -0.12, h), t * f)); }); to(J.body.rotation, 'x', lerp(0.22, -0.1, h), t * f); add(J.body.position, 'y', -0.18 * t * (1 - h) * f); to(J.neck.rotation, 'x', -0.3 - q.e * 0.5, t * f); },
  };
  HA.P.foxfire = {
    make(o) { o.s = [0, 1, 2].map(() => { const x = grp(o.g); m3(x, PG().sph, glow('fox', 0x90dcff, 0.95), 0.13, 0.17, 0.13); m3(x, PG().sph, glow('fox2', 0x3090ff, 0.35), 0.3, 0.38, 0.3); return x; }); },
    tail(o, i) { const T = o.b && o.b.J.tails && o.b.J.tails[i]; return T ? T.tip.getWorldPosition(V()) : o.from.clone(); },
    lick: (x, s, dt) => { if (dt) FX().flameLick(x.position.x, x.position.y - 0.1, x.position.z, s, 0x60b8ff); },
    wind(o, k, dt) { hand(o); o.s.forEach((x, i) => { const p = this.tail(o, i); p.y += 0.25 + 0.6 * ease(k * 2 - 1); x.position.copy(p); x.scale.setScalar(Math.max(0.01, ease(k * 1.5))); this.lick(x, 0.6 + 0.6 * k, dt); }); },
    let(o) { o.p = o.s.map((x) => x.position.clone()); },
    go(o, u, dt) { const e = Math.pow(u, 1.5), sx = v1.crossVectors(UP, o.dir); if (sx.lengthSq() < 0.01) sx.set(1, 0, 0); const s = sx.normalize().clone(); o.s.forEach((x, i) => { const w = sin(e * Math.PI) * 1.9; x.position.lerpVectors(o.p[i], o.at, e).addScaledVector(s, (i - 1) * w); x.position.y += i === 1 ? w * 0.7 : 0; this.lick(x, 1.2, dt); }); },
    hit(o) { FX().fireBurst(o.at, 0.8, 0x60b8ff); for (let i = 0; i < 8; i++) FX().flameLick(o.at.x + R(-0.7, 0.7), o.at.y + R(-0.8, 0.6), o.at.z + R(-0.7, 0.7), 1.8, 0x60b8ff); spark(o.at, [0.5, 1, 1.7], 20, 6, 0.1); FX().flash(o.at, 0x60b8ff, 30, 0.2, 9); o.g.visible = false; },
    after: (o, t) => t < 0.1,
  };

  // the clockwork doll: a shell out of each arm that opens as a flower of fire
  const FLOW = [[1.6, 0.5, 0.25], [1.5, 1.15, 0.35], [0.5, 1.3, 0.7]];
  HA.T.karakuri = {
    name: '仕掛け花火', thr: true, n: 2, W: 0.95, W2: 0.7, v: 29, g: 3, T: 0.4, r: 1.5, fuse: true, dmg: 14, every: 9, top: 12, far: 24, pose7: 'wind',
    from: (b, i) => b.J.arms[i % 2].hand.getWorldPosition(V()), cry: (b) => { G.sfx.mech('click', 0, 0.8); G.sfx.chain(0.5, 0.3); }, loose: () => { G.sfx.whoosh(0.3, 1.9); },
    pose(b, J, q) { const i = q.i % 2, t = ease(q.a * 1.5), k = q.h > 0 && q.s < 0 ? Math.sin(c01(q.h * 3) * Math.PI) : 0, f = q.s >= 0 ? 1 - ease(q.s / 0.3) : 1, A1 = J.arms[i], A2 = J.arms[1 - i]; to(A1.sh.rotation, 'x', -1.57 - q.e + 0.5 * k, t * f); to(A1.sh.rotation, 'z', 0, t * f); to(A1.el.rotation, 'x', 0.3 * k, t * f); to(A1.hand.rotation, 'x', Math.PI / 2, t * f); to(A2.sh.rotation, 'x', -1.1, t * f); to(A2.el.rotation, 'x', -0.9, t * f); to(J.torso.rotation, 'x', -0.3 - 0.2 * k, t * f); to(J.torso.rotation, 'y', (i ? 1 : -1) * 0.35, t * f); to(J.head.rotation, 'x', -q.e * 0.7, t * f); J.key && add(J.key.rotation, 'z', q.t * 9 * (1 - q.h)); },
  };
  HA.P.karakuri = {
    make(o) { o.s = grp(o.g); o.ms = [o.s]; const pa = mat('paper', 0x8a2a1c, { roughness: 0.9 }), br = mat('brass', 0xa88038, { metalness: 0.9, roughness: 0.4 }); m3(o.s, PG().sph, pa, 0.17, 0.17, 0.17); m3(o.s, PG().torus, br, 0.17, 0.17, 0.12, 0, 0, 0, Math.PI / 2); m3(o.s, PG().torus, br, 0.17, 0.17, 0.12); m3(o.s, PG().cyl8, br, 0.03, 0.12, 0.03, 0, -0.2, 0); },
    hold(o, x, j, k, dt, p) { x.position.copy(p).addScaledVector(v1.copy(o.you()).sub(p).normalize(), 0.2); x.scale.setScalar(Math.max(0.01, ease(k * 2))); if (Math.random() < dt * (20 + 60 * k)) spark(x.position, [1.6, 1.0, 0.4], 1, 2, 0.05, 0.25); },
    fly(o, x, j, p, v, dt) { x.rotation.x += dt * 9; if (dt) { spark(p, [1.7, 1.1, 0.45], 2, 1.2, 0.07, 0.4); FX().norm.spawn(p.x, p.y, p.z, 0, 0.1, 0, 0.6, 0.1, 0.35, 0.5, 0.48, 0.45, 0.35, 0, 1); } },
    land(o, x, at) { const c = FLOW[(o.seed + o.i) % 3], n = 46; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.4; FX().add.spawn(at.x, at.y, at.z, cos(a) * r * 6, y * 6, sin(a) * r * 6, 0.6, 0.12, 0.03, c[0], c[1], c[2], 1, 2, 2.6); } spark(at, [1.6, 1.4, 1], 14, 3, 0.08); FX().flash(at, 0xffc070, 34, 0.25, 11); G.sfx.explosion(at, 0.4); x.visible = false; },
  };

  // the imp of storms: up to your height, drumming, and straight at you
  HA.T.stormimp = {
    name: '雷の体当たり', n: 3, W: 1.0, W2: 0.8, H: 0.56, r: 1.3, dmg: 18, elem: 'shock', every: 5, far: 18, pose7: 'cast', rec: 0.7,
    from: (b) => at(b.J.body, 0, 0, 0.2), cry: (b, i) => { if (!i) G.sfx.monster(b.pos, 'screech', 1.9, 0.6); G.sfx.zap(b.pos); }, loose: () => G.sfx.whoosh(0.35, 1.7), sound: (b, c) => { G.sfx.zap(c); },
    body: body({ y0: (b) => b.y || 0, mid: (b, p) => Object.assign(ahead(b, p, 0.35), { y: Math.max(1.05, p.y - (b.y || 0) - 0.1) }), ease: (u) => Math.pow(u, 1.5), rest: 0.16, off: (b) => { b.pose = 'dash'; b.charging = false; }, trail: (b, dt) => b.trail(dt, 0.035, 0x60c0ff), land: (b) => { b.pose = 'cast'; } }),
    pose(b, J, q) { const t = q.up ? 0 : ease(q.a); b.charging = !q.up && q.s < 0 && !!(b.act && b.act.k === 'air'); const w = sin(q.t * 26); to(J.arms[0].rotation, 'x', -2.5 + 0.7 * w, t); to(J.arms[1].rotation, 'x', -2.5 - 0.7 * w, t); to(J.body.rotation, 'x', -0.25 - q.e * 0.3, t); add(J.body.position, 'y', 0.25 * sin(q.t * 20) * 0.3 * t); if (q.up && q.s < 0) { to(J.body.rotation, 'x', 1.15 - q.e); J.arms.forEach((x) => to(x.rotation, 'x', -2.9)); J.legs.forEach((x) => to(x.rotation, 'x', 0.7)); } if (q.up && q.s >= 0) { to(J.body.rotation, 'x', lerp(0.9, -0.3, ease(q.s / 0.4))); } },
  };
  HA.P.stormimp = {
    wind(o, k, dt) { const p = hand(o); gather(p, [0.55, 0.95, 1.6], k, dt, 1.1, 0.1); if (Math.random() < dt * (4 + 12 * k)) FX().arcBolt(p, V(p.x + R(-1.3, 1.3), p.y + R(-1, 1.3), p.z + R(-1.3, 1.3)), { col: 0xa0e0ff, w: 0.035, life: 0.1, branches: 1 }); },
    go(o, u, dt) { const b = o.b; if (!b || !dt) return; const p = b.J.body.getWorldPosition(V()); if (Math.random() < 0.7) FX().arcBolt(o.q || o.from, p, { col: 0xb0e8ff, w: 0.06, life: 0.12, branches: 0 }); o.q = p; spark(p, [0.6, 1, 1.7], 2, 2.5, 0.08); },
    start(o) { o.q = null; },
    hit(o) { for (let i = 0; i < 5; i++) FX().arcBolt(o.at, V(o.at.x + R(-1.3, 1.3), o.at.y + R(-1.3, 1.3), o.at.z + R(-1.3, 1.3)), { col: 0xd0f0ff, w: 0.07, life: 0.16, branches: 1 }); spark(o.at, [0.7, 1.1, 1.8], 22, 7, 0.09); FX().flash(o.at, 0xa0e0ff, 40, 0.2, 11); },
    after: (o, t) => t < 0.1,
  };

  // how many one after another, and how much each takes (times its own number), as measured on one who keeps turning
  const TUNE = { houndlord: [10, 1.2], boneking: [6, 1.1], warlock: [7, 1.1], cerberus: [7, 1.1], madman: [10, 1.2], ossuary: [7, 1.2], hollowknight: [10, 1.2], lich: [5, 1], behemoth: [9, 1.2], weaver: [10, 1.2], warden: [8, 1.2], arbiter: [6, 1.2], minotaur: [7, 1.2], cinderpriest: [10, 1.2], ashdrake: [9, 1.2], oboro: [10, 1.2], foxfire: [9, 1.2], karakuri: [8, 1.2], stormimp: [9, 1.2] };
  for (const k in TUNE) if (HA.T[k]) { HA.T[k].n = HA.T[k].thr ? Math.min(5, TUNE[k][0]) : TUNE[k][0]; HA.T[k].pow = TUNE[k][1]; }
  HA.kit = { arm, to, add, legs4, mouth, QS, handAt, headAt, ORB, pj, at, sc, off, out, low, ease, lerp, c01, chained, m3, grp, face, spark, mote, gather, puff, glow, mat, tx, bone, iron, rock, ice, PG, owner };
  HA.T.stormimp.hold = 0.31; HA.T.oboro.hold = 0.33;   // (quick ones)
})();
