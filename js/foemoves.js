'use strict';
// What a foe does with its turn. Every kind has two or three moves (MV.set, foemoves_*.js), and each time its turn to strike comes one is
// drawn by weight among those it can make from where it stands:
//   n  a plain one (weight 6)
//   b  a strong one (2): 8 s between two of the same, never two strong ones running
//   u  one that strengthens it (1): 20 s, and not in the first 5 s after it has seen you
// A strong or a strengthening one keeps its odds where no plain one reaches: drawn against the plain ones all the same, and when they
// would have had it, nothing is done and the foe comes closer first.
// Some are gathered for (charge: seconds stood still): seen only by the way it stands and by what comes off its body, thicker as it goes
// on. Stunned, frozen or frightened, or hurt for a fifth of its health meanwhile (a blow on its shield counts, one on its weak spot
// twice), it is broken off: it reels for 1.5 s and does not try that one again for 20 s. One foe gathers at a time (two in a shared game).
//
// A move (all but id, k, can optional):
//   id, k            its name here, its sort
//   can(e, tgt, toT, d)   the wind-up in seconds (or { wind, ... } put on the attack's state) if it can be made now, else null
//   kind             an old attack's own (enemies.js, fieldfoes*.js): that one's code runs it, and nothing below but melee / blind counts
//   update(e, A, dt, tgt, toT, d, inWind)   every frame of it, on the one screen that works it out; A.t since it began, A.s since it struck
//                    (A.wind over). It gives back { x, z, speed } (MV.STAND: stays) and ends itself with MV.end(e, cd)
//   charge           gathered for that long (can's wind is not read); done(e, A, tgt, toT, d) when it is through; buff: one of MV.B
//   melee, blind, once, lockYaw, after (the rest after a charge), w (a weight of its own)
//   stop(A)          the pictures of a move that will not come, taken away (its marks on the floor go by themselves)
//   away(A)          true once what it sends is off by itself (a cask thrown, arrows in the air): that goes on to its end whatever is done to
//                    the one who sent it. (An old attack says so itself, by A.thrown, A.let or A.fell, or by an away of its kind's own)
//   pose(e, J, q)    how the body stands in it, on every screen, laid over its own standing and walking (q.add / q.to); own: false keeps the
//                    kind's own wind-up and blow under it. (An old attack may be given one too)
//   fx(e, q)         what comes off the body meanwhile, every frame, on every screen
//   broke(e)         what is seen when it is broken off, besides the reeling (MV.scatter by itself)
//   mul(e, ph)       what every blow on it is multiplied by meanwhile
// What a move shows as it strikes (G.fx, G.vfx, G.sfx called in update / done) is seen by everyone by itself; a picture of its own is made
// with MV.show(name, ...) and a sound with MV.sound(name, pos, ...), put in MV.V and MV.S.
(function () {
  const E = G.enemies, EP = E.Enemy.prototype, U = G.U, V = U.V;
  const C = G.combat, FF = G.FieldFoes, W = () => G.world;
  const WT = { n: 6, b: 2, u: 1 }, REST = { b: 8, u: 20 }, SEEN = 5, BREAK = 0.2, REEL = 1.5, LAST = 12, NEAR = 3, TAIL = 0.22;
  const STAND = { x: 0, z: 0 };
  const MV = (G.FoeMoves = { T: {}, B: {}, V: {}, S: {}, WT, REST, SEEN, BREAK, REEL, LAST, STAND });
  MV.set = function (key, moves) { MV.T[key] = moves; moves.forEach((m, i) => { m.i = i + 1; }); return moves; };
  // the list a foe of this kind goes by: a field's own foe by its id, a common one by its plan (the elemental cores and the chest that bites apart)
  MV.keyOf = (d) => (MV.T[d.base || d.id] ? d.base || d.id : d.fieldFoe ? null : d.id.startsWith('core_') ? 'core' : d.plan === 'mimic' ? (d.id === 'mimic_trap' ? 'mimic' : null) : d.plan);
  MV.of = (e) => { const k = MV.keyOf(e.def); return (k && MV.T[k]) || null; };
  const fresh = () => ({ t: 0, seen: 0, cd: {}, did: {}, last: '', near: 0, reel: 0, A: null, chg: false, got: 0, h0: 0, buffs: [], sp: 1, i: 0, ph: 0, pt: 0, w: 1, L: [], tail: null });
  const st = (e) => e._mv || (e._mv = fresh());

  // ------------------------------------------------ set by the shared game (its host.js, sync.js)
  MV.mirror = (fn) => fn();      // what fn shows is shown to the others too
  MV.aloud = (fn) => fn();       // what fn sounds is heard by the others too (a foe's own turn is as it is)
  MV.net = null;                 // sends to the others
  MV.most = () => 1;             // how many may gather at once
  MV.low = () => G.player.crouching || G.player.sliding;
  // which player the one looked at now is (0: this page's own), and whoever a blow A has not struck yet: true once for each. (Told apart by
  // who they are: by where they stood when struck, one who ran along with a wave was struck again every 1.8 m of it)
  MV.who = () => 0;
  MV.once = (A, t) => { const L = A.L0 || (A.L0 = []), k = t.who !== undefined ? t.who : t.isPlayer ? MV.who() : t.ally || t.decoy || t; if (L.includes(k)) return false; L.push(k); return true; };
  const me = () => { const P = G.player; return { pos: P.pos, eye: P.chestPos(), vel: P.vel, invisible: false, isPlayer: true }; };
  MV.me = me;
  MV.shake = (v) => { const P = G.player; if (P.addShake) P.addShake(v); };   // the screen of the one struck
  // where this page's own player is, and whether what happens at p is near enough to them to be felt or heard at all (r: how near). Alone
  // it always is: a foe is never far from the one it strikes at
  MV.at = () => G.player.pos;
  MV.heard = () => true;
  MV.where = () => null;         // where the player of that number is seen
  MV.isMe = () => true;          // whether the player of that number (MV.who) is this page's own
  // fn(t) for the one it goes for and then for everyone else a blow may catch (fn only looks whether t is caught, and hurts)
  MV.each = (tgt, fn) => { fn(tgt); if (!tgt.isPlayer && !G.player.dead && !(G.Arrival && G.Arrival.safe())) fn(me()); };

  // ------------------------------------------------ the draw
  const charging = () => { let n = 0; for (const o of E.list) if (o.alive && o._mv && o._mv.chg) n++; return n; };
  const try0 = EP.tryAttack, upd0 = EP.updateAttack, move0 = EP.decideMove, eu0 = EP.update, an0 = EP.animate, die0 = EP.die, rem0 = EP.remove;
  // the moves it could make from here, each with what its `can` gave
  function open(e, M, tgt, toT, d) {
    const s = st(e), L = [];
    for (const m of M) {
      if (m.k !== 'n' && (s.near > s.t || (m.k === 'b' && s.last === 'b'))) continue;
      if (s.cd[m.id] > s.t || (m.once && s.did[m.id])) continue;
      if (m.k === 'u' && s.seen < SEEN) continue;
      if (m.charge && charging() >= MV.most()) continue;
      if (!e.hasLOS && !m.blind) continue;
      if (m.melee && (e.barredFrom(tgt) || (e._deep && toT.y > 0.3))) continue;
      const a = m.can(e, tgt, toT, d); if (a == null || a === false) continue;
      L.push([m, a]);
    }
    return L;
  }
  EP.tryAttack = function (tgt, toT, d) {
    const M = MV.of(this); if (!M) return try0.call(this, tgt, toT, d);
    if (this.atkCd > 0 || this.state === 'spawn' || this.burrowed) return;
    const s = st(this);
    if (s.force) { const m = M.find((x) => x.id === s.force), a = m && m.can(this, tgt, toT, d); if (a != null && a !== false) { s.force = null; begin(this, m, a, tgt, toT, d); } return; } // (asked for by name: the checks)
    const L = open(this, M, tgt, toT, d);
    // (only its strong move reaches as far as this and that one is spent: closer, or it would stand there for good)
    if (!L.length) { if (this.hasLOS && d < this.def.range && !(s.near > s.t) && M.some((m) => m.k === 'b' && (s.last === 'b' || s.cd[m.id] > s.t))) s.near = s.t + Math.max(NEAR, this.def.cd); return; }
    const wt = (m) => m.w || WT[m.k];
    let sum = 0; for (const [m] of L) sum += wt(m);
    if (!L.some(([m]) => m.k === 'n')) for (const m of M) if (m.k === 'n') sum += wt(m);
    let r = Math.random() * sum;
    for (const [m, a] of L) { r -= wt(m); if (r < 0) return begin(this, m, a, tgt, toT, d); }
    s.near = s.t + Math.max(NEAR, this.def.cd); // (a plain one had it, and none reaches: closer first)
  };
  // closer: one that keeps its distance walks up as a foe of the blade does - and so does one of the blade whose reach is long for its strong
  // move's sake (the miner, 16 m for its charge: it stood where it was, some 6 m off, and did nothing till the charge was drawn)
  const nearDef = (d) => d._mvNear || (Object.defineProperty(d, '_mvNear', { value: Object.assign(Object.create(d), { ai: 'melee', range: 2.5 }), configurable: true }), d._mvNear);
  // MV.CLOSE[key] = [at(e), from]: how near you one of this kind comes to stand, where its short blow reaches you - closer than its kind's
  // reach (its longest blow's) would have it stop; from: it only closes in like that from this far off (farther out it stands as it would)
  MV.CLOSE = {};
  const closeDef = (d, r) => { const c = d._mvClose || (Object.defineProperty(d, '_mvClose', { value: Object.assign(Object.create(d), { range: 0 }), configurable: true }), d._mvClose); c.range = r; return c; };
  EP.decideMove = function (tgt, toT, d, dt) {
    const s = this._mv, ai = this.def.ai, df = this.def;
    if (!s || ai === 'flyer' || ai === 'burrow' || ai === 'flee') return move0.call(this, tgt, toT, d, dt);
    const near = s.near > s.t, c = MV.CLOSE[MV.keyOf(df)];
    if (!near && !(c && d < c[1])) return move0.call(this, tgt, toT, d, dt);
    let n = near ? nearDef(df) : df; if (c) n = closeDef(n, Math.min(n.range, c[0](this) / 0.7));
    this.def = n;
    try { return move0.call(this, tgt, toT, d, dt); } finally { this.def = df; }
  };

  function begin(e, m, a, tgt, toT, d) {
    const o = typeof a === 'object' ? a : { wind: a }, s = st(e);
    s.last = m.k; s.mid = m.id; s.did[m.id] = (s.did[m.id] || 0) + 1; s.near = 0;
    if (REST[m.k]) s.cd[m.id] = s.t + REST[m.k];
    e.wind = 0;
    if (m.kind) { e.attackState = Object.assign({ kind: m.kind, t: 0, mid: m.id }, o); s.A = e.attackState; if (m.pose) { s.A.pm = m; go(e, m.i, 0, s.A.wind); } if (m.begin) m.begin(e, s.A); if (!m.quiet) G.sfx.attackWind(e.pos, e.big); return; }
    const A = (e.attackState = Object.assign({ kind: 'mv', t: 0, wind: 0.6 }, o, { m, marks: [], s: -1 }));
    if (m.charge) { A.wind = m.charge; s.chg = true; s.got = 0; s.h0 = e.hp + (e.shield || 0); }
    if (m.lockYaw) A.lockYaw = true;
    A.mid = m.id; s.A = A; go(e, m.i, 0, A.wind);
    MV.mirror(() => { if (m.begin) m.begin(e, A, tgt, toT, d); if (!m.quiet && !m.charge) G.sfx.attackWind(e.pos, e.big); });
  }
  // over: the wait before the next (cd: the kind's own if not given), as enemies.js ends an attack
  MV.end = function (e, cd) { const A = e.attackState; if (A && A.marks) drop(A, true); FF.endA(e, cd); };

  function step(e, A, dt, tgt, toT, d) {
    const m = A.m, s = e._mv; A.t += dt;
    if (A.reel) { e.wind = e.atk = 0; s.pt = A.t; if (s.reel <= 0) { FF.endA(e, 0.5); } return STAND; }
    const inWind = A.t < A.wind; e.wind = inWind ? A.t / A.wind : 0;
    if (inWind) s.pt = A.t; else { A.s = A.t - A.wind; s.pt = A.s; }
    if (!inWind && !A.on) {
      A.on = true; go(e, m.i, 1, A.wind); s.pt = A.s;
      if (m.charge) {
        s.chg = false; s.cd[m.id] = s.t + REST[m.k];
        if (m.buff) MV.buff(e, m.buff);
        if (m.done) m.done(e, A, tgt, toT, d);
        if (!m.update) { MV.end(e, m.after === undefined ? 0.6 : m.after); return STAND; }
      }
    }
    return m.update ? m.update(e, A, dt, tgt, toT, d, inWind) || STAND : STAND;
  }
  // the marks an old attack lays (it keeps few of them itself) are kept with it as a move's own are, whatever lays them
  let keep = null;
  for (const k of ['telegraph', 'teleLine']) { const f = G.fx[k]; G.fx[k] = function () { const o = f.apply(this, arguments); return keep && o ? MV.mark(keep, o) : o; }; }
  const old = (e, A, dt, tgt, toT, d) => { const k0 = keep; keep = A.marks || (A.marks = []); try { return upd0.call(e, dt, tgt, toT, d); } finally { keep = k0; if (away(A)) e.tele = null; if (A.pm && e.attackState === A) stand(e, A); } };
  // (an old attack with a pose of its own: how far it has come, for that)
  const stand = (e, A) => { const s = e._mv, on = A.t >= A.wind; if (on && s.ph !== 1) go(e, A.pm.i, 1, A.wind); s.pt = on ? A.t - A.wind : A.t; };
  EP.updateAttack = function (dt, tgt, toT, d) {
    const A = this.attackState, s = this._mv;
    if (!A || !s || s.A !== A) return upd0.call(this, dt, tgt, toT, d);
    const r = A.kind === 'mv' ? MV.mirror(() => step(this, A, dt, tgt, toT, d)) : old(this, A, dt, tgt, toT, d);
    if (!this.attackState) { if (!A.reel) this.atkCd *= rate(this); s.A = null; s.chg = false; go(this, 0, 0); }
    return r;
  };

  // ------------------------------------------------ broken off
  // the marks of a move that will not come: gone from every floor (ended: it struck, or was done with - those that run out by themselves are let be)
  function drop(A, ended) {
    MV.wipe(A.marks, !ended);
    const m = A.m || A.sub || FF.K[A.kind];
    if (m && m.stop && !ended) m.stop(A);
  }
  // What had left it by then (a charge thrown, a spear let go, ice running along the floor) goes on by itself to where its mark lies,
  // whatever is done to the one who sent it, and lands there as it would have: neither a mark that comes to nothing nor a blow without one
  const AWAY = [], OWN = ['attackState', 'atk', 'wind', 'atkCd', 'tele', 'yaw'];
  const away = (A) => { const m = A.m || A.sub || FF.K[A.kind]; return m && m.away ? !A.reel && !!m.away(A) : A.kind !== 'mv' && A.t >= A.wind && !!(A.thrown || A.let || A.fell); };
  const stopped = (e, A, all) => { if (!e.attackState || e.attackState === A) e.tele = null; if (!all && away(A)) AWAY.push({ e, A }); else drop(A); };
  MV.toward = (e, fn) => fn();   // (the shared game: with the one e goes for as "the player", host.js)
  // one frame of it, the foe's own turn untouched. True: over
  function onward(e, A, dt) {
    const tgt = e.target(), toT = tgt.pos.clone().sub(e.pos), d = Math.hypot(toT.x, toT.z), own = OWN.map((k) => e[k]), hp = e.hp, s = e._mv, mid = s.mid;
    if (tgt.sheltered) { drop(A); return true; }   // (nobody out there to be struck: as its own turn is let go of then, enemies.js target)
    e.attackState = A; e.tele = null; s.mid = A.mid;
    try {
      if (A.kind !== 'mv') MV.aloud(() => old(e, A, dt, tgt, toT, d));
      else { A.t += dt; if (A.t >= A.wind) { A.on = true; A.s = A.t - A.wind; } MV.mirror(() => A.m.update(e, A, dt, tgt, toT, d, !A.on)); }
      return e.attackState !== A;
    } finally { OWN.forEach((k, i) => { e[k] = own[i]; }); s.mid = mid; if (!e.alive) e.hp = hp; }
  }
  const eall0 = E.update, clear0 = E.clear;
  const LATE = [];   // [{ t, T, fn(dt) }]: small things that go on for a while on this page, on the foes' clock
  MV.goOn = (T, fn) => { LATE.push({ t: 0, T, fn }); };
  E.update = function (dt) {
    const r = eall0.apply(this, arguments);
    for (let i = AWAY.length - 1; i >= 0; i--) {
      const { e, A } = AWAY[i]; let over = true;
      try { over = MV.toward(e, () => G.Blame.as(e, () => onward(e, A, dt * G.game.enemyTimeScale))); } catch (err) { console.error(err); }
      if (over) { const j = AWAY.findIndex((o) => o.A === A); if (j >= 0) AWAY.splice(j, 1); }
    }
    for (let i = LATE.length - 1; i >= 0; i--) { const o = LATE[i], n = dt * G.game.enemyTimeScale; o.t += n; if (o.t >= o.T) LATE.splice(i, 1); else o.fn(n); }
    return r;
  };
  E.clear = function () { const r = clear0.apply(this, arguments); for (const o of AWAY) MV.wipe(o.A.marks); AWAY.length = LATE.length = 0; return r; };
  // held by ice or by the foot: it is over, as a stun ends it, whether it had struck by then or not. What was still to come of it (the
  // rest of a charge, a second blow) would come once it is free again, long after its mark has run out, with nothing to warn of it
  function held(e, A) {
    const wind = A.t < A.wind && !away(A);
    stopped(e, A); e._mv.A = null;
    if (wind) { e.attackState = null; e.wind = e.atk = 0; e.atkCd = Math.max(e.atkCd, 0.6); }
    else { FF.endA(e); e.atkCd *= rate(e); }
    go(e, 0, 0);
  }
  // a warning kept in a list to be taken away with the rest of it - only while it is still this one: the circles and lanes are used again
  // and again (fx.js), and one that has run out may by then be another foe's. (by: a move gone on with after its foe's fall still comes on
  // the foes' clock, its marks with it)
  MV.mark = (list, o) => { list.push({ o, n: o.gen }); o.by = null; return o; };
  MV.wipe = function (list, tell) {
    const g = [];
    for (const { o, n } of list || []) if (o.active && o.gen === n) { g.push([Math.round(o.m.position.x * 100) / 100, Math.round(o.m.position.z * 100) / 100]); G.fx.endTelegraph(o); }
    if (list) list.length = 0;
    if (tell && g.length && MV.net) MV.net({ t: 'mvx', g });
  };
  MV.unmark = function (g) { for (const [x, z] of g) for (const o of G.fx.teleAll()) if (o.active && Math.hypot(o.m.position.x - x, o.m.position.z - z) < 0.3) G.fx.endTelegraph(o); };
  function broken(e, A) {
    const s = e._mv, m = A.m;
    drop(A); s.A = null; s.chg = false; s.cd[m.id] = s.t + REST.u; s.reel = REEL;
    e.attackState = null; e.wind = e.atk = 0;
    MV.mirror(() => { G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 1.15, 0.9); });
    go(e, m.i, 2, REEL);
  }
  // every frame, on the screen that works it out, before anything else of the foe's
  function tick(e, dt) {
    const s = e._mv; s.t += dt;
    if (s.seen > 0 || (e.hasLOS && e.state !== 'spawn')) s.seen += dt;
    for (let i = s.buffs.length - 1; i >= 0; i--) { const b = s.buffs[i], B = MV.B[b.k]; if (b.t !== Infinity) b.t -= dt; if (b.t <= 0) MV.unbuff(e, b.k); else if (B.tick) MV.mirror(() => B.tick(e, dt, b)); }
    if (s.reel > 0) s.reel -= dt;
    const A = s.A, T = e.st;
    if (A && s.chg) {
      const h = e.hp + (e.shield || 0); if (h < s.h0) s.got += s.h0 - h; s.h0 = h;
      if (s.got >= e.maxHp * BREAK || T.stun > 0 || T.frozen > 0 || T.fear > 0 || e.attackState !== A) broken(e, A);
    } else if (A && !A.reel) {
      // (stopped short: nothing comes of it but what is off by itself)
      if (e.attackState !== A) { stopped(e, A); s.A = null; go(e, 0, 0); }
      else if (T.frozen > 0 || T.root > 0) held(e, A);
    } else if (A && e.attackState !== A) s.A = null;
    // (reeling, once whatever broke it lets it move)
    if (s.reel > 0 && !e.attackState && !(T.stun > 0 || T.frozen > 0 || T.fear > 0) && e.state !== 'spawn') { const m = MV.of(e)[s.i - 1]; if (m) s.A = e.attackState = { kind: 'mv', t: REEL - s.reel, wind: 0, m, marks: [], reel: true, lockYaw: true }; }
    // (broken off by a stun longer than the reeling: a moment to come to itself after it too, not a blow at once)
    else if (s.reel <= 0 && s.ph === 2 && !s.A && !(T.stun > 0 || T.frozen > 0 || T.fear > 0)) { go(e, 0, 0); e.atkCd = Math.max(e.atkCd, 0.6); }
  }
  EP.update = function (dt) {
    if (!this.dying && this.alive && MV.of(this)) { st(this); tick(this, dt * G.game.enemyTimeScale); }
    return eu0.call(this, dt);
  };
  // how much of its health a blow on a weak spot counts for while it gathers: twice
  MV.weak = function (e, dealt) { const s = e && e._mv; if (s && s.chg && dealt > 0) s.got += dealt; };
  MV.gathers = (e) => !!(e && e._mv && (e._mv.chg || (e._rep && e._mv.i && e._mv.ph === 0 && ((MV.of(e) || [])[e._mv.i - 1] || {}).charge)));
  const dm0 = C.damageEnemy;
  C.damageEnemy = function (e, amount, info) {
    if (!(info && info.head) || !e || !e._mv || !e._mv.chg) return dm0.apply(this, arguments);
    const h = e.hp + (e.shield || 0), r = dm0.apply(this, arguments);
    if (e.alive) MV.weak(e, h - e.hp - (e.shield || 0));
    return r;
  };

  // ------------------------------------------------ strengthened
  // MV.B[key] = { T (seconds, 12; Infinity: till it falls), speed (its walk is multiplied by), cd (its rest between blows),
  //   on(e, real) / off(e, real): on every screen, real: the one that works it out; tick(e, dt, b): there only; fx(e, dt, left): every screen, every frame }
  const sum = (s) => { let v = 1; for (const b of s.buffs) v *= MV.B[b.k].speed || 1; s.sp = v; };
  const rate = (e) => { let v = 1; for (const b of e._mv.buffs) v *= MV.B[b.k].cd || 1; return v; };
  MV.has = (e, k) => !!(e._mv && e._mv.buffs.some((b) => b.k === k));
  MV.buff = function (e, k, T) {
    const s = st(e), B = MV.B[k], b = s.buffs.find((x) => x.k === k), t = T === undefined ? (B.T === undefined ? LAST : B.T) : T;
    if (b) { b.t = Math.max(b.t, t); return b; }
    const n = { k, t }; s.buffs.push(n); sum(s); if (B.on) B.on(e, !e._rep, n); return n;
  };
  MV.unbuff = function (e, k) { const s = e._mv, i = s ? s.buffs.findIndex((b) => b.k === k) : -1; if (i < 0) return; const b = s.buffs[i]; s.buffs.splice(i, 1); sum(s); if (MV.B[k].off) MV.B[k].off(e, !e._rep, b); };
  const sm0 = C.speedMul;
  C.speedMul = function (e) { const v = sm0.call(this, e); return e && e._mv ? v * e._mv.sp : v; };
  // a shield of up to n health put on it for as long as the buff b lasts: what is left of it then goes, what it had before stays - and what
  // another such buff, still on, gave it (s.sh0, s.shM0: its own, from before the first of them). MV.unshield: whether any of it fell
  const most = (s, b) => s.buffs.reduce((a, x) => (x !== b && x.sn ? Math.max(a, x.sn) : a), 0);
  MV.shield = function (e, n, b) {
    const s = st(e); if (b) { if (!most(s, b)) { s.sh0 = e.shield || 0; s.shM0 = e.maxShield || 0; } b.sn = n; }
    e.maxShield = Math.max(e.maxShield || 0, n); e.shield = Math.max(e.shield || 0, n);
  };
  MV.unshield = function (e, b) {
    if (!b || !b.sn) return false;
    const s = st(e), was = e.shield || 0, n = most(s, b); b.sn = 0;
    e.shield = Math.min(was, Math.max(s.sh0, n)); e.maxShield = Math.max(s.shM0, n); return was > e.shield + 1;
  };

  // ------------------------------------------------ what every screen sees of it
  // i: which move (0: none), ph: 0 winding up or gathering, 1 striking, 2 broken off
  function go(e, i, ph, w) {
    const s = st(e), M = MV.of(e), m0 = s.i && M ? M[s.i - 1] : null;
    if (s.i && !i && m0 && s.q && !s.tail) s.tail = { m: m0, ph: s.ph, q: s.q, t: TAIL };
    if (i) s.tail = null;
    s.i = i; s.ph = ph; s.pt = 0; if (w) s.w = w;
    const m = i && M ? M[i - 1] : null;
    if (m && m.mul && ph < 2) e.dmgMul = () => (s.mul ? m.mul(e, s.ph) : 1); else if (s.mul) e.dmgMul = undefined;
    s.mul = !!(m && m.mul && ph < 2);
    if (ph === 2 && m) (m.broke || MV.scatter)(e, m);
  }
  // the gathering lets go: what had come together is thrown off (in the move's own colour, col)
  MV.scatter = function (e, m) {
    const c = e.centerPos(), col = (m && m.col) || 0xb8a890, r = e.radius, R = U.rand, q = _c.setHex(col);
    for (let i = 0; i < 22; i++) { const a = Math.random() * 6.283, k = R(1.5, 4); G.fx.norm.spawn(c.x + Math.cos(a) * r * 0.6, c.y + R(-0.4, 0.5) * e.height * 0.5, c.z + Math.sin(a) * r * 0.6, Math.cos(a) * k, R(0.5, 2.4), Math.sin(a) * k, R(0.4, 0.8), 0.1, 0.02, q.r, q.g, q.b, 0.7, 5, 1.5); }
    if (m && m.glow) for (let i = 0; i < 14; i++) { const a = Math.random() * 6.283, k = R(2, 5); G.fx.add.spawn(c.x, c.y + R(-0.3, 0.4) * e.height * 0.5, c.z, Math.cos(a) * k, R(0, 2.5), Math.sin(a) * k, R(0.25, 0.5), 0.07, 0.01, q.r, q.g, q.b, 0.8, 6, 1); }
  };
  const _c = new THREE.Color();
  // What an old attack goes on showing for as long as it lasts (a stream of fire, a ray, a chain on its way out, the dust behind a charge). The page
  // that works the attack out draws it in the attack's own code; every other page draws the like of it, by the move's id, for as long as the row
  // below says that it is on - so nothing of it is left once the foe is down, held or broken off. MV.C[id]:
  //   row(e, A)        a few numbers the others need for it ([]: none), null while there is nothing of it to be seen
  //   fx(e, a, dt, o)  a frame of it there. a: those numbers; o: kept while it lasts, o.t the time since it began. far: seen from any distance
  MV.C = {};
  const HUSH = 500;   // (ms without a word of that foe: the line is slow or cut, and it is let be)
  const goesOn = (e, s) => { const A = s && s.A, c = A && A.kind !== 'mv' && A === e.attackState ? MV.C[A.mid] : null, a = c ? c.row(e, A) : null; return a ? [A.mid, ...a.map(r2)] : null; };
  MV.lasting = function (e, dt) {
    const far = e.pos.distanceTo(G.camera.position) > 60, s = e._mv, o = s && s.on;
    if (e.burrowed && !far) MV.C.burrow.fx(e, [], dt);
    if (!o || performance.now() - o.at > HUSH || e.st.frozen > 0) return;
    const c = MV.C[o.k]; if (c && !(far && !c.far)) { o.t += dt; c.fx(e, o.a, dt, o); }
  };
  // for the others: [the move, its part, the time since that part began, the wind-up's length, [[buff, time left] ...], [what goes on being seen of
  // it, its numbers ...] if there is any], 0 when there is nothing
  const r2 = (v) => Math.round(v * 100) / 100;
  MV.row = function (e) { const s = e._mv, c = goesOn(e, s); if (!s || !(s.i || s.buffs.length || c)) return 0; const r = [s.i, s.ph, r2(s.pt), r2(s.w), s.buffs.length ? s.buffs.map((b) => [b.k, b.t === Infinity ? -1 : r2(b.t)]) : 0]; if (c) r.push(c); return r; };
  MV.fromRow = function (e, r) {
    if (!r && !e._mv) return;
    const s = st(e), [i, ph, pt, w, bf, c] = r || [0, 0, 0, 0, 0];
    if (!Array.isArray(c)) s.on = null; else { if (!s.on || s.on.k !== c[0]) s.on = { k: c[0], t: 0 }; s.on.a = c.slice(1); s.on.at = performance.now(); }
    if (i !== s.i || ph !== s.ph || (i && pt < s.pt - 0.6)) go(e, i, ph, w);
    if (i && Math.abs(pt - s.pt) > 0.15) s.pt = pt;
    const L = bf || [];
    for (let k = s.buffs.length - 1; k >= 0; k--) if (!L.some((x) => x[0] === s.buffs[k].k)) MV.unbuff(e, s.buffs[k].k);
    for (const [k, t] of L) if (MV.B[k]) MV.buff(e, k, t < 0 ? Infinity : t).t = t < 0 ? Infinity : t;
  };

  // ---------------- the pose laid over the body's own, and taken back before the next
  let cur = null, gain = 1;
  const add = (o, ax, v) => { if (o && v && isFinite(v)) { v *= gain; o[ax] += v; cur.push(o, ax, v); } };
  const to = (o, ax, v, k) => { if (o) add(o, ax, (v - o[ax]) * (k === undefined ? 1 : k)); };
  const strip = (e) => { const L = e._mv && e._mv.L; if (!L || !L.length) return; for (let i = L.length - 3; i >= 0; i -= 3) L[i][L[i + 1]] -= L[i + 2]; L.length = 0; };
  const c01 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x), ease = (x) => { x = c01(x); return x * x * (3 - 2 * x); };
  // up from 0 at a to 1 at b, and down to 0 again from c to d
  const bump = (t, a, b, c, d) => (t <= a || (d !== undefined && t >= d) ? 0 : t < b ? ease((t - a) / (b - a)) : c === undefined || t <= c ? 1 : 1 - ease((t - c) / (d - c)));
  MV.ease = ease; MV.bump = bump; MV.c01 = c01;
  // broken off: thrown back on its heels, swaying, its head down
  function reel(e, J, q) {
    const I = e.model.inner, k = bump(q.t, 0, 0.14, 0.7, REEL), h = e.height;
    add(I.rotation, 'x', (-0.26 * bump(q.t, 0, 0.12, 0.2, 0.6) + 0.12 * bump(q.t, 0.35, 0.7, 0.9, REEL)) * 1);
    add(I.rotation, 'z', 0.11 * k * Math.sin(q.t * 7.5)); add(I.position, 'y', -0.05 * h * k);
    if (J && J.head) add(J.head.rotation, 'x', 0.35 * bump(q.t, 0.2, 0.5, 0.9, REEL));
  }
  // q: ph, w the wind-up or the gathering 0..1 (1 once it is over), t the time in this part, k the time since it struck (-1 before), W the
  // wind-up's length, dt, gt a clock, near how close the camera is (0 far .. 1 near), add(o, axis, v), to(o, axis, v, k)
  EP.animate = function (dt) {
    const s = this._mv;
    if (!s || !(s.i || s.tail || s.L.length || s.buffs.length || s.kit)) return an0.call(this, dt);
    strip(this); s.fn = (s.fn || 0) + 1;
    const frozen = this.st.frozen > 0, d = frozen ? 0 : dt, M = MV.of(this), m = s.i && M ? M[s.i - 1] : null, tl = !m && s.tail;
    if (this._rep && m) s.pt += d;
    const mm = m || (tl && tl.m), ph = m ? s.ph : tl ? tl.ph : 0, own = mm && mm.own !== false && (mm.pose || ph === 2) && (m || tl);
    const w = this.wind, k = this.atk;
    if (own) this.wind = this.atk = 0;
    try { an0.call(this, dt); } finally { if (own) { this.wind = w; this.atk = k; } }
    if (!this.alive || this.dying || this.getUp || this.dyingVisual || this.state === 'undying' || this.state === 'spawn') return;
    const J = this.model.J || {}, cam = this.pos.distanceTo(G.camera.position), near = 1 - c01((cam - 14) / 30);
    if (mm) {
      let q;
      if (m) q = s.q = { ph, w: ph === 0 ? c01(s.pt / (s.w || 1)) : 1, t: s.pt, k: ph === 1 ? s.pt : -1, W: s.w || 1, dt: d, gt: this.animT || 0, near, add, to };
      else { q = tl.q; q.dt = d; tl.t -= d; if (tl.t <= 0) s.tail = null; }
      cur = s.L; gain = m ? 1 : c01(tl.t / TAIL);
      if (ph === 2) reel(this, J, q); else if (mm.pose) mm.pose(this, J, q);
      gain = 1; cur = null;
      if (m && mm.fx && ph < 2 && d > 0 && cam < 60) mm.fx(this, q);
    }
    if (d > 0 && cam < 60) for (const b of s.buffs) { const B = MV.B[b.k]; if (this._rep && b.t !== Infinity) b.t = Math.max(0.01, b.t - d); if (B.fx) B.fx(this, d, b.t, b); }
    if (s.kit && d > 0) { s.kit = false; for (const k in this._mvKit) { const g = this._mvKit[k]; if (g._fn === s.fn) s.kit = true; else g.visible = false; } }
  };
  // (all: taken off the floor with whatever it had sent. The blow itself is let go of with it: one that gets up again does not go on with it)
  const quiet = (e, all) => { const s = e._mv; if (!s) return; strip(e); s.kit = false; for (const k in e._mvKit) e._mvKit[k].visible = false; s.tail = null; if (s.A) { stopped(e, s.A, all); if (e.attackState === s.A) { e.attackState = null; e.wind = 0; } } s.A = null; s.chg = false; s.i = 0; s.reel = 0; if (s.mul) { e.dmgMul = undefined; s.mul = false; } };
  EP.die = function (info) { strip(this); const k0 = keep; keep = null; let r; try { r = die0.call(this, info); } finally { keep = k0; } if (this.dying || !this.alive || this.state === 'revive' || this.state === 'undying') { const s = this._mv; if (s) { quiet(this, !!(info && info.src === 'clear')); for (const b of s.buffs.slice()) MV.unbuff(this, b.k); } } return r; };
  EP.remove = function () { quiet(this, true); for (const k in this._mvKit) this._mvKit[k].traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); return rem0.apply(this, arguments); };
  const rise0 = E.riseShow;
  E.riseShow = function (e) { if (e && e._mv && e._mv.L.length) strip(e); return rise0.apply(this, arguments); };

  // things put on the body by a move or by what strengthens it (stones, chains, a light in the breast): a group hung on that joint, made once for
  // each foe - make(g, e) fills it - and seen only in the frames it is asked for (in fx). Its materials: the body's own (e.model.M.skin, .sec, .eye ...)
  MV.on = function (e, key, joint, make) {
    const K = e._mvKit || (e._mvKit = {}), s = st(e); let g = K[key];
    if (!g) { g = K[key] = new THREE.Group(); make(g, e); joint.add(g); }
    g._fn = s.fn; g.visible = true; s.kit = true; return g;
  };

  // ------------------------------------------------ pictures and sounds of their own, on every screen (the shared game's fxsync.js sends these two)
  let mute = false;
  G.vfx.foeMove = function (name, ...a) { const f = MV.V[name]; if (f && !mute) f(...a); };
  G.sfx.foeMove = function (name, pos, ...a) { const f = MV.S[name]; if (f) G.sfx.named('foe:' + name, pos, a, f); };
  MV.show = (name, ...a) => G.vfx.foeMove(name, ...a);
  MV.sound = (name, pos, ...a) => G.sfx.foeMove(name, pos, ...a);
  // what an old attack shows as it strikes, all of it under one name (foemoves_a.js): here and on every other screen. (tell: on the others only, for
  // what this page draws by itself, frame by frame)
  MV.seen = (name, ...a) => MV.mirror(() => MV.show(name, ...a));
  MV.tell = (name, ...a) => { mute = true; try { MV.seen(name, ...a); } finally { mute = false; } };

  // ------------------------------------------------ shared pieces
  const H = (MV.H = { hitP: FF.hitP });
  H.floor = (x, y, z) => { const f = W().floorBelow(x, y + 0.6, z); return f > -50 ? f : null; };
  H.onFloor = (p) => { const f = H.floor(p.x, p.y, p.z); return V(p.x, f == null ? p.y : f, p.z); };
  H.flat = (x, z) => { const l = Math.hypot(x, z) || 1; return V(x / l, 0, z / l); };
  H.ahead = (e) => V(Math.sin(e.yaw), 0, Math.cos(e.yaw));
  H.turn = (d, a) => { const c = Math.cos(a), s = Math.sin(a); return V(d.x * c - d.z * s, d.y || 0, d.x * s + d.z * c); };
  // its marks on the floor, taken away by themselves if the move is broken off
  H.ring = (A, c, r, dur, col) => { const o = G.fx.telegraph(V(c.x, c.y + 0.02, c.z), r, dur, col); return MV.mark(A.marks, o); };
  H.fan = (A, p, yaw, r, half, dur, col) => { const o = G.fx.telegraph(V(p.x, p.y + 0.02, p.z), r, dur, col, [yaw, half]); return MV.mark(A.marks, o); };
  H.lane = (A, a, b, w, dur, col) => { const o = G.fx.teleLine(a, b, w, dur, col); return MV.mark(A.marks, o); };
  // walked floor at about that height
  H.walk = (x, z, y) => { const w = W(), i = w && w.nf ? w.navIdx(x, z, y + 1) : -1; return i >= 0 && !w.nb[i] && w.nf[i] > -50 && Math.abs(w.nf[i] - y) < 1.2 && !(w.reachMask && w.reachMask.length === w.nf.length && !w.reachMask[i]); };
  // how far it can go in a straight line along the floor from p, up to L
  H.run = (p, dir, L) => { let len = 0; for (let s = 0.5; s <= L + 1e-6; s += 0.5) { const x = p.x + dir.x * s, z = p.z + dir.z * s, f = H.floor(x, p.y, z); if (f == null || Math.abs(f - p.y) > 0.6 || !H.walk(x, z, p.y) || !W().boxFree(x - 0.3, f + 0.25, z - 0.3, x + 0.3, f + 0.9, z + 0.3)) break; len = s; } return len; };
  // how far a thing thrown or a line drawn at height h goes before a wall, up to L (enemies.js; E.reaches and E.openAt there: whom a blow of the
  // body, or what bursts on the floor, gets to - asked last of whoever it would catch, and before he is written down as struck)
  H.reach = E.clearTo;
  H.sees = (a, b) => W().los(a, b);
  H.inRing = (t, c, r, up) => Math.hypot(t.pos.x - c.x, t.pos.z - c.z) < r + 0.3 && t.pos.y - c.y < (up === undefined ? 1.7 : up) && t.pos.y - c.y > -1.5;
  H.side = (p, a, b) => { const x = b.x - a.x, z = b.z - a.z, l2 = x * x + z * z || 1e-6, u = c01(((p.x - a.x) * x + (p.z - a.z) * z) / l2); return Math.hypot(p.x - a.x - x * u, p.z - a.z - z * u); };
  H.inLane = (t, a, b, hw, up) => H.side(t.pos, a, b) < hw + 0.3 && t.pos.y - a.y < (up === undefined ? 1.8 : up) && t.pos.y - a.y > -1.5;
  H.inFan = (t, p, yaw, R, half, up) => { const x = t.pos.x - p.x, z = t.pos.z - p.z, d = Math.hypot(x, z); return d < R + 0.3 && (d < 0.7 || Math.abs(U.wrapAngle(Math.atan2(x, z) - yaw)) < half) && Math.abs(t.pos.y - p.y) < (up === undefined ? 1.9 : up); };
  // jumped clear of what runs along the floor (y: the floor's height); crouched under what comes at the height of a head
  H.OVER = 0.45;
  H.over = (t, y) => t.pos.y - y > H.OVER;
  H.under = (t) => t.isPlayer && MV.low(t);
  // k times its blow. o: src ('melee'), from (where it came from), knock, up, slow (s), burn
  H.hit = (e, t, k, o) => {
    o = o || {};
    const dealt = FF.hitP(e, t, e.dmg * k, o.src || 'melee');
    if (t.isPlayer && dealt > 0) {
      const P = G.player, f = o.from || e.pos;
      if (o.knock) { const n = o.dir || H.flat(P.pos.x - f.x, P.pos.z - f.z); P.vel.x += n.x * o.knock; P.vel.z += n.z * o.knock; }
      if (o.up) P.vel.y = Math.max(P.vel.y, o.up);
      if (o.slow) P.st.slow = Math.max(P.st.slow || 0, o.slow);
      if (o.shake) MV.shake(o.shake);
    } else if (o.slow) C.slowAlly(t, o.slow);
    return dealt;
  };
  H.shoot = (e, kind, from, dir, speed, o) => C.spawnProjectile(Object.assign({ kind, pos: from, vel: dir.clone().multiplyScalar(speed), grav: 0, owner: 'enemy', dmg: e.dmg, radius: 0.3, life: 4, attacker: e, elem: e.def.elem || null }, o || {}));
  // where a joint is in the world
  H.at = (j, x, y, z) => { j.updateWorldMatrix(true, false); return j.localToWorld(V(x || 0, y || 0, z || 0)); };
  // ------------------------------------------------ the blows the foes had before, as moves
  // one of fieldfoes*.js's own table, whole (kind) or one of its two (kind, the place in its list)
  MV.old = function (kind, k, o) { const a = FF.K[kind]; return Object.assign({ id: kind, k: k || 'n', kind, melee: a.melee, blind: a.blind, can: (e, t, toT, d) => a.can(e, t, toT, d) }, o || {}); };
  MV.sub = function (kind, n, id, k, o) { const a = FF.K[kind].subs[n]; return Object.assign({ id, k: k || 'n', kind, can(e, t, toT, d) { const w = a.can(e, t, toT, d); return w == null ? null : { wind: w, sub: a }; } }, o || {}); };
  // those of enemies.js, reached as they always were
  const lvl = (toT, h) => Math.abs(toT.y) < h;
  MV.OLD = {
    lunge: { id: 'lunge', k: 'n', kind: 'lunge', melee: true, can: (e, t, toT, d) => (d < 6.5 && lvl(toT, 2.5) ? 0.35 : null) },
    pounce: { id: 'pounce', k: 'n', kind: 'pounce', melee: true, can: (e, t, toT, d) => (d < e.def.range && lvl(toT, 3) ? 0.4 : null) },
    web: { id: 'web', k: 'n', kind: 'pounce', melee: true, can: (e, t, toT, d) => (d < 18 ? { wind: 0.4, web: true } : null) },
    slash: { id: 'slash', k: 'n', kind: 'slash', melee: true, can: (e, t, toT, d) => (d < E.ARM.slash(e) - 0.05 && lvl(toT, 2) ? 0.45 : null) },
    slam: { id: 'slam', k: 'n', kind: 'slam', melee: true, can: (e, t, toT, d) => (d < e.def.range + e.radius * 0.5 && lvl(toT, 2.5) ? 0.9 : null) },
    bounce: { id: 'bounce', k: 'n', kind: 'bounce', melee: true, can: (e, t, toT, d) => (d < 6 && lvl(toT, 2.5) ? 0.45 : null) },
    swoop: { id: 'swoop', k: 'n', kind: 'swoop', can: (e, t, toT, d) => (d < 13 && !(e.repoT > 0) ? 0.35 : null) },
    throw: { id: 'throw', k: 'n', kind: 'throw', can: (e, t, toT, d) => (d < e.def.range ? 0.55 : null) },
    orb: { id: 'orb', k: 'n', kind: 'orb', can: (e, t, toT, d) => (d < e.def.range ? 0.6 : null) },
    spore: { id: 'spore', k: 'n', kind: 'spore', can: (e, t, toT, d) => (d < e.def.range ? 0.8 : null) },
    rockthrow: { id: 'rockthrow', k: 'n', kind: 'rockthrow', can: (e, t, toT, d) => (d < e.def.range ? { wind: 1.0, lockYaw: false } : null) },
    charge: { id: 'charge', k: 'n', kind: 'charge', melee: true, can: (e, t, toT, d) => (d > 4 && d < e.def.range && lvl(toT, 1.5) ? { wind: 0.75, lockYaw: true } : null) },
    bite: { id: 'bite', k: 'n', kind: 'charge', melee: true, can: (e, t, toT, d) => (d < E.ARM.bite(e) - 0.1 ? { wind: 0.4, bite: true } : null) },
    boulder: { id: 'boulder', k: 'n', kind: 'boulder', can: (e, t, toT, d) => (d > 7 && d < e.def.range ? { wind: 0.9, throwing: true } : null) },
    stomp: { id: 'stomp', k: 'n', kind: 'boulder', melee: true, can: (e, t, toT, d) => (d < 4.2 + e.radius * 0.5 && lvl(toT, 2.5) ? { wind: 0.9, slam: true } : null) },
    dashslash: { id: 'dashslash', k: 'n', kind: 'dashslash', melee: true, can: (e, t, toT, d) => (d < e.def.range ? 0.35 : null), begin: (e) => e.setCloak(false) },
    support: { id: 'support', k: 'n', kind: 'support', blind: true, can: () => 0.8 },
  };
  // the pieces drawn for the warm-up (each a function giving an object with one of every material a picture of MV.V makes: warmup.js)
  MV.WARM = [];
  MV.warmKit = () => { const g = new THREE.Group(); for (const f of MV.WARM) { try { const o = f(); if (o) g.add(o); } catch (err) { console.warn('foemoves warm', err); } } return g; };
})();
