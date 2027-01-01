'use strict';
// What a guardian's blow does to the machines of a 技師 (js/engineer.js) that stand in its way, but for the 銃座 it goes for (BS.gunFor, at the
// end), which has the whole blow as anyone it goes for: a swing, a rush or
// a blow on a piece of ground (bosses.js Boss.each, Boss.area) is looked at once more by its own shape, as if "the player" stood where the
// machine does, and the first blow that lands there is the machine's. Nothing of it after that blow is run - no throw, no grip, no sound.
// The machine has EB.PART of the damage, as one who stands beside whom the guardian goes for. So with a great foe (b.hu: on the floor its move is
// on, huntup.js), but for the machine it goes for, which has the whole blow already; and with the foes' blows that take a piece of ground
// (enemies.js E.all, foemoves.js MV.each), below.
(function () {
  const BS = G.bosses, EN = G.Engineer, C = G.combat, V = G.U.V;
  if (!BS || !EN) return;
  const EB = (G.EngBlow = { PART: 0.6, GAP: 0.25, shared: () => false }), HIT = {}, P = () => G.player;
  // (what a blow remembers of whom it looks at, kept for each machine apart: by its book o, the blow n of the move, and the point looked at)
  const BOOK = new WeakMap();
  const marks = (o, n, own, key) => {
    let m = BOOK.get(o); if (!m || m.n !== n) BOOK.set(o, (m = { n, by: new Map() }));
    let s = m.by.get(key); if (!s) m.by.set(key, (s = Object.assign({}, own)));
    return s;
  };
  // the points of it that are looked at: a fence and a wall are long
  const points = (m) => {
    if (!(m.len > 2)) return [0];
    const k = m.len / 2 - 0.4, n = Math.max(1, Math.round(k / 1.2)), r = []; for (let i = -n; i <= n; i++) r.push((k * i) / n); return r;
  };
  EB.look = function (b, area, fn, o, n, own, o2, own2) {
    if (b.dead || EB.on || !EN.host() || !fn) return;
    const gun = !b.hu && BS.swapMerc && BS.swapMerc.gun; if (gun) you(b, area, fn, o, n, own, o2, own2);
    if (!EN.list.length) return;
    const H = b.hu && G.Hunt, aim = gun || (H && H.swapT && H.swapT.ally && H.swapT.ally.m);
    const p = P(), y = area ? b.floorOf(99) : 0, st = { s: b._stood, x: b._sx, z: b._sz, a: b.aside };
    for (const m of EN.list.slice()) {
      if (m.foe || m.gone || m === aim) continue;
      const c = Math.cos(m.yaw), s = Math.sin(m.yaw);
      for (const [i, q] of points(m).entries()) {
        const at = () => one(b, p, V(m.pos.x + c * q, m.pos.y + 0.02, m.pos.z - s * q), area, y, fn, o && own ? [[o, own, n || 0], ...(o2 && own2 ? [[o2, own2, 0]] : [])] : [], m.id + ':' + i), miss = b.hu && b.hu.miss, hit = H && H.really ? H.really(at) : at(); if (b.hu) b.hu.miss = miss;
        b._stood = st.s; b._sx = st.x; b._sz = st.z; b.aside = st.a;
        if (hit === null) continue;
        // (struck: the blow is over for all of it, and an ill-kept book does not strike it each frame)
        if (o && own) for (let j = 0; j < points(m).length; j++) if (j !== i) Object.assign(marks(o, n || 0, own, m.id + ':' + j), marks(o, n || 0, own, m.id + ':' + i));
        const t = G.game.time; if (o && t - (m._ebT === undefined ? -9 : m._ebT) < EB.GAP && m._ebO === o && t >= m._ebT) break;
        m._ebT = t; m._ebO = o;
        EN.hurt(m, hit * EB.PART); break;
      }
    }
  };
  // you, in the way of a blow that is meant for a 銃座: EB.PART of it, as anyone beside the one it goes for (a shared game has its own round
  // for that, host.js)
  function you(b, area, fn, o, n, own, o2, own2) {
    if (EB.shared()) return;
    const books = o && own ? [[o, own, n || 0], ...(o2 && own2 ? [[o2, own2, 0]] : [])] : [], mc = BS.swapMerc, y = area ? b.floorOf(99) : 0, ds = b.dmgScale, st = { s: b._stood, x: b._sx, z: b._sz, a: b.aside };
    const was = books.map(([q, w]) => { const r = {}; for (const k in w) r[k] = q[k]; return r; }), mine = books.map(([q, w, i]) => { const s = marks(q, i, w, 'you'); for (const k in w) q[k] = s[k]; return s; });
    EB.on = true; BS.swapMerc = null; b.dmgScale = ds * EB.PART; if (area) b.aside = { y };
    try { C.asSelf(() => { b._sx = NaN; fn(); }); } finally {
      EB.on = false; BS.swapMerc = mc; b.dmgScale = ds; b._stood = st.s; b._sx = st.x; b._sz = st.z; b.aside = st.a;
      books.forEach(([q, w], i) => { for (const k in w) { mine[i][k] = q[k]; q[k] = was[i][k]; } });
    }
  }
  // the damage of the blow that lands at the spot, or null
  function one(b, p, at, area, y, fn, books, key) {
    const was = books.map(([o, own]) => { const w = {}; for (const k in own) w[k] = o[k]; return w; });
    const mine = books.map(([o, own, n]) => { const s = marks(o, n, own, key); for (const k in own) o[k] = s[k]; return s; });
    const sh = Object.prototype.hasOwnProperty.call(p, 'addShake'), sh0 = p.addShake, g = p.grounded, cr = p.crouching, hp = Object.prototype.hasOwnProperty.call(b, 'hurtPlayer') ? b.hurtPlayer : null, back = C.standIn(at, null);
    let dmg = null; EB.on = true; b._sx = NaN; p.grounded = true; p.crouching = false; p.addShake = () => {}; if (area) b.aside = { y };
    const H = b.hu && G.Hunt; b.hurtPlayer = (d) => { if (H && p.pos.y < -H.LEV - 0.1) return; dmg = d * b.dmgScale * (C.ENEMY_DMG || 1); throw HIT; };
    try { if (H && H.within) H.within(fn); else fn(); } catch (e) { if (e !== HIT) throw e; } finally {
      if (hp) b.hurtPlayer = hp; else delete b.hurtPlayer;
      EB.on = false; p.grounded = g; p.crouching = cr; if (sh) p.addShake = sh0; else delete p.addShake; back();
      books.forEach(([o, own], i) => {
        const s = mine[i]; let any = false; for (const k in own) { if (o[k] !== s[k]) any = true; s[k] = o[k]; }
        if (dmg !== null && !any) for (const k in own) if (own[k] === false && s[k] === false) s[k] = true; // (it marks them after the blow: that was cut short)
        for (const k in own) o[k] = was[i][k];
      });
    }
    return dmg;
  }

  // ---- the 銃座 a guardian goes for ----
  // Between two attacks it is settled whom the next is for: a 銃座 within EB.FAR of it, one time in EB.NEAR of them where that stands nearer to
  // it than you do, else EB.AWAY. It walks to it, picks the move by how far off it is and aims at it, as at the mercenary (bosses.js BS.update:
  // "the player" stands there meanwhile). One that breaks leaves the move where it was aimed. 不屈の城塞 goes before it.
  EB.NEAR = 0.6; EB.AWAY = 0.35; EB.FAR = 35;
  BS.gunFor = function (b, has) {
    if (b.hu || b.duelSt && G.Duel && G.Duel.cur) { b._gun = null; return null; }
    if (!has) {
      const far = (m) => Math.hypot(m.pos.x - b.pos.x, m.pos.z - b.pos.z);
      if (b._hadAct) {
        b._gun = null; let m = null, d = EB.FAR;
        if (EN.host() && !E.tauntAny(b)) for (const q of EN.list) if (q.k === 'gun' && !q.foe && !q.gone && far(q) < d) { m = q; d = far(q); }
        if (m && Math.random() < (d < Math.hypot(P().pos.x - b.pos.x, P().pos.z - b.pos.z) ? EB.NEAR : EB.AWAY)) b._gun = { gun: m, ent: { pos: m.pos.clone() }, hurt(v) { if (!m.gone) EN.hurt(m, v * (C.ENEMY_DMG || 1)); } };
      } else if (b._gun && (b._gun.gun.gone || far(b._gun.gun) > EB.FAR + 8 || E.tauntAny(b))) b._gun = null;
    }
    if (b._gun && !b._gun.gun.gone) b._gun.ent.pos.copy(b._gun.gun.pos);
    return b._gun || null;
  };

  // ---- the foes: everyone who stands in the blow, and every machine, once a blow ----
  const E = G.enemies, MV = G.FoeMoves, WHO = new WeakMap(), GOT = new WeakMap(), SOON = 0.5; let deep = 0;
  // (the machine as one a foe strikes at: one and the same for that foe as long as both are, so that a blow knows whom it has had)
  const whoOf = (e, m) => { let w = WHO.get(e); if (!w) WHO.set(e, (w = new Map())); let a = w.get(m.id); if (!a) w.set(m.id, (a = { m, v: 0, t: -9, hurt(v) { a.v = v; throw HIT; }, boss(v) { a.hurt(v); }, lay() {}, get dead() { return !!m.gone; } })); return a; };
  const store = (o, t) => { let g = GOT.get(o); if (!g) GOT.set(o, (g = new Map())); let s = g.get(t.ally); if (!s) g.set(t.ally, (s = {})); return s; };
  function foes(e, tgt, fn, o) {
    if (!EN.list.length || EB.on || !EN.host() || !e || e.ally || e.rival || e.boss) return;
    const k = (o && o.k) || 'hit';
    for (const m of EN.list.slice()) {
      if (m.foe || m.gone || (tgt.ally && tgt.ally.m === m)) continue;
      const a = whoOf(e, m), now = G.game.time; if (now >= a.t && now - a.t < SOON) continue;
      const c = Math.cos(m.yaw), s = Math.sin(m.yaw), up = Math.min(1.2, EN.BY[m.k].h * 0.6);
      for (const q of points(m)) {
        const pos = V(m.pos.x + c * q, m.pos.y, m.pos.z - s * q), t = { pos, eye: V(pos.x, pos.y + up, pos.z), vel: V(), invisible: false, isPlayer: false, ally: a, eng: true };
        if (o && o.A && E.had(o.A, t, k)) break;
        let hit = false; EB.on = true;
        try { fn(t); } catch (x) { if (x !== HIT) throw x; hit = true; } finally { EB.on = false; }
        if (hit) { a.t = now; if (o && o.A) store(o.A, t)[k] = true; EN.hurt(m, a.v * (C.ENEMY_DMG || 1) * EB.PART); break; }
      }
    }
  }
  // (put over what is there: once here, and once more by a shared game's host over its own - the innermost then says nothing)
  EB.wrap = function () {
    const all = E.all, per = E.per, got = E.got;
    E.per = (o, t) => (t.eng ? store(o, t) : per(o, t)); E.got = (A, t, k) => (t.eng ? void (store(A, t)[k || 'hit'] = true) : got(A, t, k));
    E.all = function (e, tgt, fn, o) { deep++; try { all.apply(this, arguments); } finally { deep--; } if (!deep) foes(e, tgt, fn, o); };
  };
  // (whose blow a move's is: the foe whose turn it is, foemoves.js)
  EB.wrapMoves = function () {
    if (!MV) return; const each = MV.each;
    MV.each = function (tgt, fn) { deep++; try { each.apply(this, arguments); } finally { deep--; } if (!deep && EB.cur) foes(EB.cur, tgt, fn); };
  };
  { const EP = E.Enemy.prototype, up = EP.update; EP.update = function () { const was = EB.cur; EB.cur = this; try { return up.apply(this, arguments); } finally { EB.cur = was; } }; }
  EB.wrap(); EB.wrapMoves();
})();
