'use strict';
// Co-op: 技師's machines (js/engineer.js). Each is kept, moved and fired by the page of the one who built it; the others hold a picture of it: a word as it
// is set down, joined, made better, taken up or broken, one for every other shot, and five times a second where its muzzle points and what it can still
// take. All of one's machines are told again every 3 s, so whoever comes in later has them too. What a machine does to foes goes the way of every blow.
// Foes are kept by the host, so it is the host that says when one of them wears a machine down, holds them at a wall and draws them to a magnet. In a bout
// the other's machines are foes: your shots at them are told to their builder.
(function () {
  const K = G.Coop, EN = G.Engineer, V = G.U.V, U = G.U;
  if (!K || !EN) return;
  const r2 = (n) => Math.round(n * 100) / 100, on = () => !!(K.live || K.hall), num = Number.isFinite, vec = (a) => Array.isArray(a) && a.length === 3 && a.every(num);
  const MOST = 14, KINDS = new Set(EN.KINDS.map((k) => k.id)), HOW = new Set(['take', 'break', 'fuse', 'gone']);
  const fx0 = K.installFx;
  K.installFx = function () {
    const r = fx0.apply(this, arguments), FX = G.EngFx || {}, snd = (n, at) => { if (FX.snd) FX.snd(n, at); };
    FX.quiet = (fn) => { K._vxDepth = (K._vxDepth || 0) + 1; try { return fn(); } finally { K._vxDepth--; } };
    FX.mateIs = () => on() && [...K.players.values()].some((w) => w.id !== K.id && w.cls === 'engineer');
    EN.host = () => !K.live || K.role === 'host';
    if (G.EngBlow) G.EngBlow.shared = () => K.live; // (who else stands in a guardian's blow is looked at by the host: host.js round)
    const say = (m, to) => { if (!on() || !K.net) return; m.t = 'eng'; m.i = K.id; m.a = G.game.area; K.send(m, to); };
    const row = (m) => ({ id: m.id, k: m.k, f: m.f || undefined, p: [r2(m.pos.x), r2(m.pos.y), r2(m.pos.z)], y: r2(m.yaw), l: m.len || undefined, up: m.up, c: 0, g: m.gun || undefined, h: Math.ceil(m.hp), m: m.max, n: m.n });
    EN.tell = function (k, m, x) {
      if (!on()) return;
      if (k === 'add') say({ k, r: row(m) });
      else if (k === 'del') say({ k, id: m.id, w: x });
      else if (k === 'up') say({ k, id: m.id, r: row(m) });
      else if (k === 'shot') say({ k, id: m.id, d: [r2(x.x), r2(x.y), r2(x.z)] });
      else if (k === 'rel') say({ k, id: m.id, v: r2(x) });
      else if (k === 'hop') say({ k, id: m.id, p: [r2(m.hop.b.x), r2(m.hop.b.y), r2(m.hop.b.z)], v: r2(m.hop.T), h: r2(m.hop.h) });
      else if (k === 'at') say({ k, id: m.id, p: [r2(m.pos.x), r2(m.pos.y), r2(m.pos.z)] });
      else if (k === 'pad') say({ k, o: m.who, id: m.nid }, m.who);
      else if (k === 'boom') say({ k, p: [r2(x[0].x), r2(x[0].y), r2(x[0].z)], v: r2(x[1]), c: x[2] ? 1 : 0 });
      else if (k === 'act') say({ k, w: x });
      else if (k === 'bite' && K.live && K.role === 'host' && x._nid) say({ k, o: m.own ? K.id : m.who, id: m.own ? m.id : m.nid, n: x._nid });
    };
    // (many small bites of one frame - a gun's pellets - go as one)
    const bites = new Map();
    EN.tellHurt = (m, v) => { bites.set(m, (bites.get(m) || 0) + v); };
    EN.tellMend = (m, k) => { say({ k: 'mend', o: m.who, id: m.nid, v: r2(k) }, m.who); m.hp = Math.min(m.max, m.hp + m.max * k); };

    const theirs = (by, id) => EN.list.find((m) => !m.own && m.who === by && m.nid === id), mine = (id) => EN.list.find((m) => m.own && m.id === id);
    const foeOf = (by) => !!(K.boutOn && K.boutOn() && K.boutIn && K.boutIn(by) && K.boutIn(K.id));
    const good = (d) => !!d && num(d.id) && KINDS.has(d.k) && (d.f === undefined || KINDS.has(d.f)) && vec(d.p) && num(d.y) && (d.l === undefined || (d.l > 0 && d.l < 12)) && num(d.h) && num(d.m) && d.m > 0 && !!d.n && typeof d.n === 'object' && (d.k !== 'gun' || !!(d.g && G.WEAPON_BY_ID[d.g.id]));
    const put = function (by, d) {
      if (!good(d)) return null;
      const o = theirs(by, d.id);
      if (o && o.k === d.k && (o.f || undefined) === d.f) { o.up = U.clamp(d.up | 0, 0, 2); o.max = d.m; o.hp = U.clamp(d.h, 1, d.m); o.n = d.n; if (d.k !== 'gun' && Math.hypot(o.pos.x - d.p[0], o.pos.z - d.p[2]) > 0.5) o.pos.set(...d.p); return o; }
      if (o) EN.drop(o, 'gone');
      if (EN.list.filter((m) => !m.own && m.who === by).length >= MOST) return null;
      const m = EN.make(Object.assign({}, d, { id: by + ':' + d.id, own: false, who: by, foe: foeOf(by) })); if (m) m.nid = d.id; return m;
    };
    K.handlers.eng = function (m, from) {
      const by = K.role === 'host' ? from : m.i, one = m.k === 'hurt' || m.k === 'mend' || m.k === 'pad';
      if (K.role === 'host') { m.i = from; if (!one) K.relay(m, from); else if (m.o !== K.id) { if (K.players.has(m.o)) K.send(m, m.o); return; } }
      if (by === K.id || (!K.hall && m.a !== G.game.area) || !G.world) return;
      const rp = K.players.get(by); if (!rp || (K.samePlace && !K.samePlace(rp))) return;
      if (one) {
        const q = m.o === K.id ? mine(m.id) : null; if (!q) return;
        if (m.k === 'pad') EN.spring(q); else if (m.k === 'mend') { if (m.v > 0 && m.v <= 0.5) EN.mend(q, m.v); } else if (m.v > 0 && m.v < 1e5) EN.hurt(q, m.v);
        return;
      }
      if (m.k === 'add') { const q = put(by, m.r); if (!q) return; if (q.f) { if (FX.fuse) FX.fuse(q); snd('fuse', q.pos); } else { if (FX.land) FX.land(q); snd('land', q.pos); } return; }
      if (m.k === 'all') { if (!Array.isArray(m.l)) return; const L = m.l.slice(0, MOST).filter(good), ids = new Set(L.map((d) => d.id)); for (const q of EN.list.slice()) if (!q.own && q.who === by && !ids.has(q.nid)) EN.drop(q, 'gone'); for (const d of L) put(by, d); return; }
      if (m.k === 'st') {
        if (Array.isArray(m.l)) for (const s of m.l) { if (!Array.isArray(s) || !s.every(num)) continue; const q = theirs(by, s[0]); if (!q) continue; q.hp = U.clamp(s[1], 1, q.max); if (q.k === 'gun' && s.length === 7) { q.toP = V(s[2], s[3], s[4]); q.toY = s[5]; q.toA = s[6]; } }
        return;
      }
      // (a foe struck someone's fence, told by the host: its builder's page gives the blow back, the rest see it)
      if (m.k === 'bite') { if (K.role === 'host' || by !== 0) return; const e = G.enemies.list.find((q) => q.alive && q._nid === m.n), q = m.o === K.id ? mine(m.id) : theirs(m.o, m.id); if (!e || !q || q.k !== 'fence') return; if (q.own) EN.bite(q, e); else if (FX.zap) FX.zap(q, e, true); return; }
      if (m.k === 'boom') { if (vec(m.p) && m.v > 0 && m.v < 20 && FX.burst) FX.burst(V(...m.p), m.v, !!m.c); return; }
      if (m.k === 'act') { if (FX.act) FX.act(rp, m.w); return; }
      const q = theirs(by, m.id); if (!q) return;
      if (m.k === 'del') { const how = HOW.has(m.w) ? m.w : 'gone', at = q.pos.clone(); EN.drop(q, how); if (how === 'take' || how === 'break') snd(how, at); }
      else if (m.k === 'up') { if (put(by, m.r) === q) { if (FX.upgrade) FX.upgrade(q); snd('up', q.pos); } }
      else if (m.k === 'shot') { if (q.k !== 'gun' || !vec(m.d)) return; const d = V(...m.d); if (!(d.lengthSq() > 0.5)) return; d.normalize(); q.ay = q.toY = Math.atan2(-d.x, -d.z); q.ap = q.toA = Math.asin(U.clamp(d.y, -1, 1)); q.rel = 0; if (FX.shot) FX.shot(q, G.weapons.stats(q.w.real), FX.muzzle ? FX.muzzle(q) : EN.eye(q), d, true); }
      else if (m.k === 'rel') { if (!(m.v > 0 && m.v < 20)) return; q.rel = q.rel0 = m.v; if (FX.reload) FX.reload(q); snd('reload', q.pos); }
      else if (m.k === 'hop') { if (!vec(m.p) || !(m.v > 0 && m.v < 6) || !(m.h >= 0 && m.h < 30)) return; q.hop = { a: q.pos.clone(), b: V(...m.p), t: 0, T: m.v, h: m.h }; q.toP = null; if (FX.hop) FX.hop(q); }
      else if (m.k === 'at') { if (!vec(m.p)) return; if (FX.puff) FX.puff(q.pos.clone()); q.hop = null; q.toP = null; q.pos.set(...m.p); if (FX.puff) FX.puff(q.pos.clone()); }
    };

    let stT = 0, allT = 0, had = false, crowd = 0;
    EN.sync = function (dt) {
      const L = EN.list;
      for (const m of L.slice()) {
        if (m.own) continue; const rp = K.players.get(m.who);
        if (!on() || !rp || (K.samePlace && !K.samePlace(rp))) { EN.drop(m, 'gone'); continue; }
        m.foe = foeOf(m.who); if (m.rel > 0) m.rel -= dt;
        if (m.k !== 'gun') continue;
        const k = Math.min(1, dt * 12); if (m.toY !== undefined) { m.ay += U.wrapAngle(m.toY - m.ay) * k; m.ap += (m.toA - m.ap) * k; }
        m.go = false; if (!m.toP || m.hop) continue;
        const dx = m.toP.x - m.pos.x, dz = m.toP.z - m.pos.z, d = Math.hypot(dx, dz); if (d > 6) { m.pos.copy(m.toP); continue; }
        if (d > 0.03) { const s = d * Math.min(1, dt * 7); m.pos.x += dx / d * s; m.pos.z += dz / d * s; m.go = d > 0.12; m.step = (m.step || 0) + s; if (m.go) m.yaw += U.wrapAngle(Math.atan2(-dx, -dz) - m.yaw) * Math.min(1, dt * 7); }
        m.pos.y += (m.toP.y - m.pos.y) * k;
      }
      if (!on() || !K.net) { bites.clear(); return; }
      stT -= dt; allT -= dt; const own = L.filter((m) => m.own);
      if (stT <= 0) {
        stT = 0.2;
        for (const [m, v] of bites) if (!m.gone) say({ k: 'hurt', o: m.who, id: m.nid, v: r2(v) }, m.who);
        bites.clear();
        const out = [];
        for (const m of own) { const s = [m.id, Math.ceil(m.hp)]; if (m.k === 'gun') s.push(r2(m.pos.x), r2(m.pos.y), r2(m.pos.z), r2(m.ay), r2(m.ap)); const j = s.join(); if (m._said !== j) { m._said = j; out.push(s); } }
        if (out.length) say({ k: 'st', l: out });
      }
      if (allT <= 0 || K.players.size !== crowd) { allT = 3; crowd = K.players.size; if (own.length || had) say({ k: 'all', l: own.map(row) }); had = own.length > 0; }
    };
    return r;
  };
})();
