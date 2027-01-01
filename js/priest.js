'use strict';
// 神官 (the priest): 信仰, the prayer that fills it, the four rites of its skill (神聖魔法) and its ultimate (奇跡).
//  - 信仰: a gauge (0..PR.max()) kept with the class's state (CL.state().faith, saved by CL.keep) and carried from area to area. A kill gives
//    PR.KILL, prayer PR.RATE a second. Only the class's own skill spends it: what else is held runs on its cooldown as ever.
//  - 祈り: no key of its own. Crouched and still for PR.WAIT s, the prayer begins by itself; a step, a shot, the sights, a reload, a hit or any
//    other work of the hands ends it at once. P.praying tells the figure and the hands (castanim, avatar, js/coop/body.js).
//  - the rites: a tap of the skill's key performs the one chosen, a hold opens the wheel. No cooldown. Each lands as the hand comes to it
//    (PR.BEAT); what it does to a player is worked out on that player's own page (PR.land), so a shared game only says that it was done
//    (PR.tell, filled by js/coop/priestsync.js). A foe under アーマーブレイク is marked on every page alike.
//  - サンバースト was its fourth rite once; it is a skill anyone may find now (sk_sunburst), and still told by PR.show / PR.tell.
(function () {
  const PR = (G.Priest = {}), A = G.abilities, U = G.U, V = U.V;
  const CL = () => G.Classes, C = () => G.combat, P = () => G.player, now = () => G.game.time;
  const SK = (PR.SK = 'sk_sacrament');
  PR.KILL = 5; PR.GRACE = 60; PR.RATE = 3; PR.WAIT = 1; PR.R = 15; PR.BAN_R = 6; PR.BAN_T = 8; PR.REACH = 45; PR.IMMUNE = 5; PR.LOW = 25;
  // 守護: the overshield a 治癒 leaves, and for how long
  PR.OS = 0.15; PR.OS_T = 8;
  // ホーリークロス: how far off it may be set, its fall (s), how long it stands, how far about it its light reaches, how tall it is, its first blow,
  // what the light does a second, how much weaker those in it strike, how much more the undead take
  const CR = (PR.CROSS = { reach: 25, fall: 0.38, t: 6, r: 6, h: 7, hit: 300, dps: 80, dim: 0.25, undead: 2, iv: 0.25,
    dimUp: 0.4, mend: 0.02, side: { r: 3, h: 4.2, k: 0.5, off: 7 } }); // (懺悔; 救済: of the greatest health a second; トリプルクロス: how far about each of the two, how tall, how much of the blow, how far to the side)
  // サンバースト (sk_sunburst; its numbers at Lv1 are the skill's own, data_items.js): how wide it bursts for each m it burns about it
  const SUN = (PR.SUN_SK = 'sk_sunburst');
  PR.SUN = { len: 25, t: 4, r: 5, r2: 8, dps: 160, end: 400, iv: 0.25 };
  PR.EMBER = { n: 60, t: 4, r: 2, gap: 1.5 }; // (残り火: a second, how long a spot burns, how far about it, a spot every so many m)
  PR.PULL = { r: 8, v: 9, rival: 6, stop: 1.2 }; // (引力: how far about it, m a second, a rival, and how near under it)
  const IC = (k, e) => (G.Icons && G.Icons.ch ? G.Icons.ch(k, e) : e);
  PR.RITES = [
    { id: 'heal', name: '治癒', icon: IC('pr:heal', '💗'), cost: 25, col: '#9be3a8' },
    { id: 'bless', name: '祝福', icon: IC('pr:bless', '🗡'), cost: 35, col: '#ffd77a' },
    { id: 'ban', name: 'アーマーブレイク', icon: IC('pr:ban', '🚫'), cost: 25, col: '#e0708a' },
    { id: 'cross', name: 'ホーリークロス', icon: IC('pr:cross', '✝️'), cost: 60, col: '#ffe6a0' },
  ];
  PR.BY = Object.fromEntries(PR.RITES.map((r) => [r.id, r]));
  // when each one's hand comes to it (s after the key)
  PR.BEAT = { heal: 0.12, bless: 0.12, ban: 0.12, cross: 0.12 }; // (the motions' own: priestfx.js)
  const S = () => CL().state(), has = (id) => CL().has(id), m = () => A.skm(SK), slotOf = () => (P().skills || []).find((s) => s && s.id === SK);
  PR.is = () => !!P() && P().cls === 'priest';
  PR.max = () => (has('priest_2a') ? 150 : 100);
  PR.faith = () => { const s = S(); return s.faith === undefined ? PR.max() : Math.min(PR.max(), s.faith); };
  // (its three boons, data_buffs.js: キャンドル, ロザリオ, 聖油)
  PR.rate = () => PR.RATE * (P().has('pr_candle') ? 1.5 : 1);
  // (the class's own table as things stand with what one has: js/classes.js CL.pasHTML)
  PR.now = () => ({ '信仰の最大': String(PR.max()), '撃破': '+' + PR.killGain(), '祈り': '毎秒+' + PR.rate() });
  PR.killGain = () => (P().has('pr_beads') ? 8 : PR.KILL);
  PR.oil = () => (PR.is() ? Math.min(0.3, Math.floor(PR.faith() / 10 + 1e-6) * 0.03) : 0);
  PR.add = function (v) { if (!PR.is()) return; const f = PR.faith(), t = U.clamp(f + v, 0, PR.max()); S().faith = t; if (v > 0 && t >= Math.max(PR.LOW, PR.cost(PR.cur().id))) S().faithTold = false; }; // (enough for the rite chosen: told of its want once more. Short of that it is the same want, however much came in)
  // (what comes in at one stroke - a foe felled, 奇跡 - is shown beside the gauge; several within a second as one number)
  let upN = 0, upFrom = 0, upAge = 9, upSeq = 0;
  PR.gain = function (v) { const f = PR.faith(); PR.add(v); const g = PR.faith() - f; if (!(g > 0.01)) return; if (upAge > 0.9) { upN = 0; upFrom = f; } upN += g; upAge = 0; upSeq++; };
  PR.cur = () => PR.BY[S().rite === 'sun' ? 'cross' : S().rite] || PR.RITES[0]; // (sun: kept from before ホーリークロス took its place)
  PR.choose = (id) => { if (PR.BY[id]) S().rite = id; };
  // (nothing is spent where nothing waits: the hall's クールタイムなし, the developer's)
  PR.free = () => !!((G.Lobby && G.Lobby.active && G.Lobby.range().nocd) || (G.game.dev && G.game.dev.noCd));
  PR.cost = (id) => (PR.free() ? 0 : PR.price(id));
  PR.price = (id) => Math.round((PR.BY[id] || PR.cur()).cost * (m().x_devote ? 0.8 : 1));

  // ---- the numbers of each (sk: its level) ----
  const ek = (sk) => (sk ? A.effK(sk) : 1), pw = (PR.pw = (sk) => (sk ? A.power(sk) / A.SKILL_POW_MUL : 1)); // (pw: a blow grows as any skill's does)
  PR.nums = function (sk) {
    const k = ek(sk), a = m(), r = PR.R * (a.x_bell ? 1.4 : 1), t = a.x_sermon ? 14 : 10;
    return { r, t, heal: (has('priest_1a') ? 0.15 : 0.1) * k, dmg: 0.15 * k, spd: 0.1 * k, os: has('priest_2b') ? PR.OS : 0, hit: CR.hit * pw(sk), dps: CR.dps * pw(sk), dim: a.x_repent ? CR.dimUp : CR.dim, ban: (has('priest_1b') ? 0.35 : 0.2) * k, banR: has('priest_1b') ? 9 : PR.BAN_R, banT: PR.BAN_T };
  };
  const pc = (v) => Math.round(v * 1000) / 10 + '%', md = (v) => Math.round(v * 10) / 10 + 'm';
  PR.desc = function (id) {
    const n = PR.nums(slotOf());
    if (id === 'heal') return `自分と周囲${md(n.r)}の味方を最大HPの${pc(n.heal)}回復。状態異常も解除。${n.os ? `${PR.OS_T}秒間、最大HPの${pc(n.os)}のオーバーシールド。` : ''}`;
    if (id === 'bless') return `自分と周囲${md(n.r)}の味方が${n.t}秒間、与ダメージ+${pc(n.dmg)}。移動・攻撃・リロードの速度+${pc(n.spd)}。`;
    if (id === 'cross') return `照準先に光の十字架を落とし半径${CR.r}mの敵に${Math.round(n.hit)}ダメージ。${CR.t}秒間立ち続け、光の中の敵に毎秒${Math.round(n.dps)}ダメージ。光の中の敵の与ダメージ-${Math.round(n.dim * 100)}%。アンデッドへのダメージ+${(CR.undead - 1) * 100}%。`;
    return `照準先の半径${md(n.banR)}の敵が${n.banT}秒間、正面装甲とシールドを失い被ダメージ+${pc(n.ban)}。ボスと強敵には被ダメージだけ。`;
  };

  // ---- what a rite does on this page: to you, to those who fight beside you here (a mercenary), or to the foes ----
  const FXS = () => G.PriestFx, snd = (n, at) => { const f = FXS(); if (f && f.snd) f.snd(n, at); };
  const cleanse = (p) => { if (p.elFrozen > 0 && G.Elem && G.Elem.thawPlayer) G.Elem.thawPlayer(); p.st = {}; p.elLeak = 0; p.elBrittle = 0; p.au = null; };
  const beside = (pos, r) => (C().allies || []).filter((a) => a.hurt && a.hp > 0 && a.ent && a.ent.pos && a.ent.pos.distanceTo(pos) <= r);
  const mends = (a, k) => { const top = a.info ? a.info().maxHp : a.maxHp || 0; if (top > 0) a.hp = Math.min(top, a.hp + top * k); if (a.st) a.st = {}; };
  const quick = (v) => ({ moveSpeed: v, fireRate: v, reloadSpeed: v, meleeCd: v / 2 });
  // (守護: put on over what there is; another while it lasts makes it whole again, not twice as much)
  function guard(p, k) {
    const c = C(), v = p.stats.maxHp * k, q = (p.tShields || []).find((s) => s.pr);
    if (q) { const add = Math.min(Math.max(0, v - q.left), Math.max(0, c.osMax() - p.os)); p.os += add; q.left += add; q.t = PR.OS_T; return; }
    const n = (p.tShields || []).length; c.timedShield(v, PR.OS_T, p.os + v); if (p.tShields && p.tShields.length > n) p.tShields[p.tShields.length - 1].pr = 1;
  }
  // d: { k the rite, p where, r how far, v how much, t how long, im: 洗礼, s: 祝福's speed, os: 守護; サンバースト's: q which way; ホーリークロス's: e its first blow, n what its light does a second, w how much weaker those in it strike, h 救済's share of health a second, x: one of the two at its side }
  PR.land = function (d) {
    const p = P(), c = C(); if (!p) return;
    const at = V(d.p[0], d.p[1], d.p[2]);
    if (d.k === 'ban') return banAt(at, d);
    if (d.k === 'sun' || d.k === 'cross') return; // (their harm is done as they go: sunTick, crossTick)
    const near = !p.dead && p.pos.distanceTo(at) <= d.r + 0.6, L = beside(at, d.r);
    if (d.k === 'heal') {
      if (near) { c.heal(p.stats.maxHp * d.v, false, 1); cleanse(p); if (d.im) { p._immT = now() + PR.IMMUNE; c.temp('pr_immune', PR.IMMUNE, {}, '💧', '洗礼'); } if (d.os > 0) guard(p, Math.min(0.5, d.os)); }
      for (const a of L) { mends(a, d.v); if (a.up) { a.cleanse(); if (d.os > 0) a.cover(a.info().maxHp * d.os, PR.OS_T, 'guard'); G.MercFigs.mend(a.ent.pos.clone().setY(a.ent.pos.y + 1.2)); } }
    } else if (d.k === 'bless') { if (near) c.temp('pr_bless', d.t, Object.assign({ dmg: d.v }, quick(d.s || 0)), PR.BY.bless.icon, '祝福'); for (const a of mercs(L)) a.up('bless', d.t, Object.assign({ dmg: d.v }, quick(d.s || 0))); if (others(L).length) allyUp(d.v, d.t); }
    else if (d.k === 'miracle') {
      const ups = Object.assign({ dmg: d.dm }, quick(d.sp)); late = null;
      if (near) { c.heal(p.stats.maxHp * d.v, false, 1); cleanse(p); c.temp('ult_miracle', d.t, ups, '👼', '奇跡'); }
      else if (p.dead && p.pos.distanceTo(at) <= d.r + 0.6) late = { end: now() + d.t, by: now() + 3, ups };
      for (const a of (c.allies || [])) if (a.raise && a.down > 0 && a.ent.pos.distanceTo(at) <= d.r) a.raise([d.t, Object.assign({}, ups)]);
      for (const a of L) { mends(a, d.v); if (a.up) { a.cleanse(); G.MercFigs.mend(a.ent.pos.clone().setY(a.ent.pos.y + 1.2)); a.up('miracle', d.t, Object.assign({}, ups)); } } if (others(L).length) allyUp(d.dm, d.t);
    }
  };
  // one who lay there as a team-mate's 奇跡 came: up by it a moment later (js/coop/team.js), with the rest of what it gives
  let late = null;
  PR.risen = function () { const l = late; late = null; if (l && now() < l.by && l.end > now()) C().temp('ult_miracle', l.end - now(), l.ups, '👼', '奇跡'); };
  // (those who fight beside you: their blows are counted as src 'ally' in C.damageEnemy)
  let upK = 0, upT = -1;
  const mercs = (L) => L.filter((a) => a.up), others = (L) => L.filter((a) => !a.up); // (a mercenary keeps what is done for it by itself: rooms2.js)
  const allyUp = (v, t) => { if (now() >= upT || v >= upK) { upK = v; upT = now() + t; } };
  PR.allyK = () => (now() < upT ? 1 + upK : 1);

  // ---- アーマーブレイク ----
  const banned = new Set();
  PR.banned = (e) => !!(e && e._ban && e._ban.t > now());
  PR.banK = (e) => (e._ban && e._ban.t > now() ? 1 + e._ban.k : 1);
  // (front armour and shield go from an ordinary foe, the overshield from another player; a guardian only takes more)
  const whole = (e) => e.rival || !(e.boss || e.multiPart);
  PR.bare = (e) => PR.banned(e) && whole(e);
  function strip(e) {
    if (!(e.shield > 0)) return;
    e.shield = 0; const c = e.centerPos();
    G.fx.bubble(c, e.radius * G.enemies.shieldK * 1.06, 0xe8b0c0); G.fx.sparks(c, null, 18, 0xe8a0b4, 8); G.sfx.shieldBreak(e.pos); if (e.onShieldBreak) e.onShieldBreak();
  }
  const mark = PR.mark = function (e, d) {
    e._ban = { t: now() + d.t, k: Math.max(d.v, PR.banned(e) ? e._ban.k : 0) }; banned.add(e);
    if (whole(e)) { strip(e); if (e.unshield) e.unshield(d.t); }
    const f = FXS(); if (f && f.ban) f.ban(e, true);
  };
  // (PR.struck: those the last one of yours took, for the others' pages - js/coop/priestsync.js)
  PR.struck = [];
  function banAt(at, d) {
    let n = 0; const L = (PR.struck = []);
    for (const e of G.enemies.inRadius(at, d.r)) {
      if (!e.alive || e.ally) continue;
      const b = G.bosses && G.bosses.ownerOf && G.bosses.ownerOf(e);
      for (const q of b ? b.parts : [e]) if (q && q.alive) { mark(q, d); L.push(q); }
      n++;
    }
    return n;
  }

  // ---- サンバースト: a small sun let go from the hand, on through the foes at a walk, white and burst at the end of its way ----
  // Every page has it going (the way is the same on each: it is worked out from the same place, over the same ground); only the page of the
  // one who let it go does the harm. It goes over the floor at a man's height, up and down with it. A wall does not end it: it goes on along
  // it at what is left of its pace, and where there is no way on (a corner, a wall met square) it stays there till its time is up.
  const suns = [], SS = 0.5, CLR = 1.25, BARS = { bars: true }, UP = V(0, 1, 0);
  function sunWay(at, dir, max) {
    const w = G.world, d = dir.clone(); d.y = U.clamp(d.y, -0.2, 0.3); d.normalize();
    // (its heading over the ground, the way across it; hit: a wall that way within r, with how far off its face is)
    const h = V(d.x, 0, d.z), hl = h.length(); if (hl > 1e-4) h.divideScalar(hl); const u = V(), v = V(), n = V(), o = V(), g = V();
    const hit = (x, z, q, r) => { o.set(c.x + x, c.y, c.z + z); const a = w.raycast(o, q, r, BARS); if (!a || a.normal.y >= 0.5) return null; n.set(a.normal.x, 0, a.normal.z); if (n.lengthSq() < 1e-6) return null; n.normalize(); let k = -q.dot(n); if (k < 0) { n.negate(); k = -k; } return { t: a.t, k, p: a.t * k, x: n.x, z: n.z }; };
    const go = (x, z) => { const l = Math.hypot(x, z); if (l < 0.01) return false; g.set(x / l, 0, z / l); const a = hit(0, 0, g, l + 0.3); if (a) return false; c.x += x; c.z += z; return true; };
    let wide = CLR;
    const step = () => {
      const x0 = c.x, z0 = c.z; v.copy(h).multiplyScalar(SS * hl);
      for (let i = 0; i < 3; i++) {
        const l = v.length(); if (l < 0.02) { v.set(0, 0, 0); break; } u.copy(v).divideScalar(l);
        let a = hit(0, 0, u, 3); if (a && a.p - l * a.k >= CLR) a = null;
        if (!a) { // (the way itself is free: a post or a jamb at one side of it is gone round, a gap too small for it is none)
          const A1 = hit(-u.z * 0.6, u.x * 0.6, u, l + CLR), B1 = hit(u.z * 0.6, -u.x * 0.6, u, l + CLR);
          if (A1 && B1) a = A1.t < B1.t ? A1 : B1; else if (A1 && A1.k > 0.3) { v.x += u.z * 0.2; v.z -= u.x * 0.2; break; } else if (B1 && B1.k > 0.3) { v.x -= u.z * 0.2; v.z += u.x * 0.2; break; } else break;
        }
        const into = l * a.k, may = Math.max(0, Math.min(into, a.p - CLR)); v.x += a.x * (into - may); v.z += a.z * (into - may);
        if (a.p < CLR - 0.02) go(a.x * Math.min(0.25, CLR - a.p), a.z * Math.min(0.25, CLR - a.p)); // (too near it already: let off it)
        if (i === 2 && v.dot(h) < 0.02) v.set(0, 0, 0);
      }
      if (v.dot(h) < 0) v.set(0, 0, 0); // (never back the way it came)
      go(v.x, v.z);
      // (its two sides: off the nearer one, or midway between both)
      if (v.lengthSq() > 1e-4) u.copy(v).normalize(); else u.copy(h);
      const s1 = V(-u.z, 0, u.x), s2 = V(u.z, 0, -u.x), a1 = hit(0, 0, s1, CLR), a2 = hit(0, 0, s2, CLR), t1 = a1 ? a1.p : CLR, t2 = a2 ? a2.p : CLR, m = U.clamp((t1 - t2) / 2 * (a1 && a2 ? 1 : 2), -0.25, 0.25);
      if (Math.abs(m) > 0.02) go(s1.x * m, s1.z * m);
      wide = CLR; for (const q of [h, u, s1, s2]) { const a = hit(0, 0, q, CLR); if (a) wide = Math.min(wide, a.p); }
      return Math.min(1, Math.hypot(c.x - x0, c.z - z0) / (SS * Math.max(0.1, hl)));
    };
    const c = at.clone(), pts = [], rise = d.y > 0.06, room = () => {
      const y0 = c.y, f = w.floorBelow(c.x, c.y + 0.3, c.z), on = f > -50 && c.y - f < 9, up = w.raycast(V(c.x, on ? Math.max(f + 0.4, c.y - 0.6) : c.y, c.z), UP, 6, {}), top = up ? up.point.y : c.y + 6;
      if (on) {
        // (not down into a ditch only to meet its far bank: it keeps to the highest of the ground just ahead, as far as no wall is
        // in between: a shelf within one is no ground)
        const wa = hl > 1e-4 ? w.raycast(c, h, 6 * hl, BARS) : null, far = wa ? wa.t : 99; let lo = f + 1.35; for (let i = 1; i < 7 && i * hl < far; i++) { const q = w.floorBelow(c.x + d.x * i, c.y + 0.3, c.z + d.z * i); if (q > -50) lo = Math.max(lo, q + 1.35); }
        if (c.y < lo) c.y = Math.min(lo, y0 + 0.4); else if (!rise) c.y = Math.max(lo, c.y - 0.3);
      }
      const low = on ? f + (top - f) * 0.5 : top - 1.2; if (c.y > top - 1.2) c.y = Math.max(low, top - 1.2);
      pts.push({ x: c.x, y: c.y, z: c.z, f: on ? f : null, top, w: wide });
    };
    room();
    for (let s = 0; s < max - 1e-6; s += SS) { const k = hl > 1e-4 ? step() : 0; c.y += d.y * SS * k; room(); }
    return pts;
  }
  function launch(d, who) {
    const s = PR.SUN, at = V(d.p[0], d.p[1], d.p[2]), dir = V(d.q[0], d.q[1], d.q[2]); if (!(dir.lengthSq() > 0.01)) return null;
    const pts = sunWay(at, dir, +d.l > 0 ? Math.min(60, +d.l) : s.len);
    const o = { pts, w: CLR, T: Math.min(12, Math.max(1, +d.t || s.t)), t: 0, nx: s.iv, own: who === P(), d, area: G.game.area, pos: at.clone(), f: null, top: at.y + 3, off: false, done: false };
    sunAt(o); suns.push(o); const f = FXS(); if (f && f.sun) f.sun(o, who); return o;
  }
  function sunAt(o) {
    const u = Math.min(o.pts.length - 1, Math.max(0, o.t / o.T * (o.pts.length - 1))), i = Math.floor(u), a = o.pts[i], b = o.pts[Math.min(o.pts.length - 1, i + 1)], k = u - i, m1 = (p, q) => p + (q - p) * k;
    o.pos.set(m1(a.x, b.x), m1(a.y, b.y), m1(a.z, b.z)); o.top = Math.min(a.top, b.top); o.w = m1(a.w, b.w); o.f = a.f === null || b.f === null ? a.f : m1(a.f, b.f);
  }
  function sunBurn(o) {
    const w = G.world, dmg = o.d.n * PR.SUN.iv;
    for (const e of G.enemies.inRadius(o.pos, o.d.r)) {
      if (!e.alive || e.ally || (G.Shrine && G.Shrine.cut(o.pos, e.pos)) || !w.los(o.pos, e.centerPos())) continue;
      C().damageEnemy(e, dmg, { src: 'skill', sk: SUN, el: 'fire', icd: 1, icdKey: 'sun', proc: true, noMarker: true }); // (fire; a reaction on the same foe once a second)
    }
  }
  // (引力: those about it are drawn in under it, quicker than it goes itself. Every page draws in the foes it shows; a rival, moved by its own
  // page, is told so by the one who let it go)
  function sunPull(o, dt, rival) {
    const w = G.world, p = o.pos, s = PR.PULL;
    for (const e of G.enemies.inRadius(p, s.r)) {
      if (!e.alive || e.ally || !!e.rival !== rival || C().unmoved(e) || (G.Shrine && G.Shrine.cut(p, e.pos)) || !w.los(p, e.centerPos())) continue;
      if (rival) { if (e.haul) e.haul(s.stop, s.rival, p); continue; }
      const d = V(p.x - e.pos.x, 0, p.z - e.pos.z), l = d.length(); if (l > s.stop) G.enemies.pullTo(e, d.divideScalar(l), Math.min(l - s.stop, s.v * dt));
    }
  }
  // (残り火: the floor it went over burns on. A foe is burnt once at a time however many spots it stands in, and not by them while the sun
  // itself burns it)
  const embers = []; let emT = 0; PR.embers = embers;
  function ember(o) {
    if (o.f === null) return; const l = o.em; if (l && Math.hypot(l.pos.x - o.pos.x, l.pos.z - o.pos.z) < PR.EMBER.gap && Math.abs(l.pos.y - o.f) < 0.5) { l.t = PR.EMBER.t; return; }
    embers.push(o.em = { pos: V(o.pos.x, o.f, o.pos.z), t: PR.EMBER.t, n: +o.d.b || 0, own: o.own, area: o.area });
  }
  function emberTick(dt) {
    if (!embers.length) { emT = 0; return; }
    const f = FXS(), E = PR.EMBER, w = G.world, hit = new Set();
    emT += dt; const burn = emT >= PR.SUN.iv; if (burn) emT -= PR.SUN.iv;
    for (const m of embers.slice()) {
      m.t -= dt; if (m.t <= 0 || m.area !== G.game.area) { const i = embers.indexOf(m); if (i >= 0) embers.splice(i, 1); continue; }
      if (f && f.ember) f.ember(m.pos, E.r, dt, Math.min(1, m.t / 0.8));
      if (!burn || !m.own) continue;
      const c = m.pos.clone().setY(m.pos.y + 0.6);
      for (const e of G.enemies.inRadius(m.pos, E.r + 1.5)) {
        if (!e.alive || e.ally || hit.has(e) || Math.hypot(e.pos.x - m.pos.x, e.pos.z - m.pos.z) > E.r + (e.radius || 0.5) || Math.abs(e.pos.y - m.pos.y) > 1.5 || (G.Shrine && G.Shrine.cut(m.pos, e.pos)) || !w.los(c, e.centerPos())) continue;
        if (suns.some((o) => o.own && !o.off && o.pos.distanceTo(e.pos) < o.d.r)) continue;
        hit.add(e); C().damageEnemy(e, m.n * PR.SUN.iv, { src: 'skill', sk: SUN, el: 'fire', icd: 1, icdKey: 'sun', proc: true, noMarker: true });
        if (!embers.length) return; // (its own blow ended the fight)
      }
    }
  }
  function sunTick(dt) {
    const f = FXS(); emberTick(dt);
    for (let i = suns.length - 1; i >= 0; i--) {
      const o = suns[i]; if (o.area !== G.game.area) { o.off = true; suns.splice(i, 1); continue; }
      o.t += dt; sunAt(o); if (o.d.b) ember(o); if (o.d.g && o.t < o.T) sunPull(o, dt, false);
      while (o.own && !o.off && o.nx <= Math.min(o.t, o.T) + 1e-6) { o.nx += PR.SUN.iv; if (o.d.g) sunPull(o, 0, true); sunBurn(o); }
      if (o.off) { suns.splice(i, 1); continue; } // (its own blow ended the fight)
      if (o.t < o.T) continue;
      const r2 = +o.d.w > 0 ? Math.min(40, +o.d.w) : PR.SUN.r2;
      o.done = true; suns.splice(i, 1); if (f && f.sunBurst) f.sunBurst(o.pos.clone(), r2, o.f, o.R); snd('sunEnd', o.pos.clone());
      if (o.own) C().explode(o.pos.clone(), r2, o.d.e, { src: 'skill', sk: SUN, el: 'fire', noFx: true, flat: true, los: true, knock: 8 });
    }
  }
  const sunsOff = () => { for (const o of suns) o.off = true; suns.length = 0; embers.length = 0; hand.length = 0; };
  PR.suns = suns;
  // (the skill itself, abilities.js castSkill: it leaves the hand as the arm is out, SUN_BEAT after the key, the way one looks then; from before
  // the breast, on this side of a wall one stands against)
  const SUN_BEAT = (PR.SUN_BEAT = 0.34), hand = [];
  A.newCast = A.newCast || {};
  A.newCast[SUN] = function (sk, p, a, sc) { hand.push({ t: SUN_BEAT, sk, p, a, pw: sc(1), area: G.game.area }); return true; };
  function handTick(dt) {
    for (let i = hand.length - 1; i >= 0; i--) { const h = hand[i]; h.t -= dt; if (h.area !== G.game.area) hand.splice(i, 1); else if (P().dead) { hand.splice(i, 1); h.sk.cd = 0; } else if (h.t <= 0) { hand.splice(i, 1); letGo(h); } }
  }
  function letGo({ p, a, pw: k1 }) {
    const me = P(), sc = (v) => v * k1, q = me.forward(), h = V(q.x, 0, q.z), k = p.r / PR.SUN.r; if (h.lengthSq() < 1e-4) h.set(-Math.sin(me.yaw), 0, -Math.cos(me.yaw)); h.normalize();
    const o = me.pos.clone().setY(me.pos.y + (me.eyeH || 1.62) - 0.3), w = G.world.raycast(o, h, 2.1, { bars: true }); o.addScaledVector(h, w ? Math.max(0, w.t - 0.6) : 1.5);
    const d = { k: 'sun', v: 0, p: arr(o), q: [q.x, q.y, q.z].map((x) => Math.round(x * 1000) / 1000), r: p.r + (a.x_wide ? 2 : 0), t: p.dur + (a.x_long ? 2 : 0), l: p.len, w: PR.SUN.r2 * k, n: sc(p.dps), e: sc(p.dmg) * (a.x_dusk ? 1.75 : 1) };
    if (a.x_ember) d.b = PR.EMBER.n * sc(1) / A.SKILL_POW_MUL; if (a.x_pull) d.g = 1;
    PR.show(d, me); if (PR.tell) PR.tell(d);
  }

  // ---- ホーリークロス: a cross of light let fall on the spot; its foot strikes all about it, and it stands there a while in its own light ----
  // Every page has it standing (the same place, the same times); only the page of the one who called it does the harm. Those in its light strike
  // weaker on every page: whoever works out a foe's blow works it out so.
  const crosses = PR.crosses = [];
  // (the place for it: its floor, the roof over it. Under a low one it is a smaller cross, and comes out of the roof itself)
  PR.crossRoom = function (at) {
    const w = G.world, f = w.floorBelow(at.x, at.y + 0.4, at.z), y = f > -50 && at.y - f < 2 ? f : at.y, up = w.raycast(V(at.x, y + 0.3, at.z), UP, 16, {}), top = up ? up.point.y : y + 99;
    return { y, top, h: U.clamp(top - y - 0.25, 2.2, CR.h) };
  };
  function raise(d, who) {
    const at = V(d.p[0], d.p[1], d.p[2]), m = PR.crossRoom(at); at.y = m.y;
    const o = { pos: at, top: m.top, h: d.x ? Math.min(m.h, CR.side.h) : m.h, w: U.clamp(+d.w || CR.dim, 0, 0.5), mend: U.clamp(+d.h || 0, 0, 0.2), r: d.r, fall: CR.fall, T: Math.min(12, Math.max(1, +d.t || CR.t)), t: 0, k: 0, hit: false, own: who === P(), d, who, area: G.game.area, off: false, done: false };
    crosses.push(o); const f = FXS(); if (f && f.cross) f.cross(o, who); return o;
  }
  // whether the light of o falls on e: within its reach over the floor, as high as the cross is, and nothing in between - seen from its foot
  // (at a man's height) or from the shaft beside it
  const _c1 = V(), _c2 = V(), _c3 = V();
  function inLight(o, e) {
    if (!e.alive || e.ally || (G.Shrine && G.Shrine.cut(o.pos, e.pos))) return false;
    const w = G.world, y0 = o.pos.y, y1 = y0 + o.h, hw = e.multiPart && e.hitW;
    // (and over a low wall from higher up the shaft to the head)
    const seen = (c) => { _c1.set(o.pos.x, Math.min(y1 - 0.3, y0 + 1.2), o.pos.z); _c2.set(o.pos.x, U.clamp(c.y, y0 + 0.5, y1 - 0.3), o.pos.z); if (w.los(_c1, c) || w.los(_c2, c)) return true; if (hw) return false; _c1.y = Math.min(y1 - 0.3, y0 + 2.4); _c3.set(c.x, Math.max(c.y, e.pos.y + (e.height || 1.6) * 0.9), c.z); return w.los(_c1, _c3); };
    if (hw) return hw.some((h) => Math.hypot(h.w.x - o.pos.x, h.w.z - o.pos.z) < o.r + h.r && h.w.y + h.r > y0 - 1 && h.w.y - h.r < y1 + 0.5) && seen(e.centerPos());
    if (Math.hypot(e.pos.x - o.pos.x, e.pos.z - o.pos.z) > o.r + (e.radius || 0.5)) return false;
    if (e.pos.y > y1 + 0.5 || e.pos.y + (e.height || 1.6) < y0 - 1) return false;
    return seen(e.centerPos());
  }
  // (one blow a foe, of however many parts it is)
  PR.lit = function (o) {
    const L = [], had = new Set();
    for (const e of G.enemies.inRadius(_c1.set(o.pos.x, o.pos.y + o.h / 2, o.pos.z).clone(), o.r + o.h / 2 + 2.5)) {
      const b = (e.multiPart && G.bosses && G.bosses.ownerOf && G.bosses.ownerOf(e)) || e; if (had.has(b) || !inLight(o, e)) continue;
      had.add(b); L.push(e);
    }
    return L;
  };
  const dead = (e) => { const b = e.multiPart && G.bosses && G.bosses.ownerOf && G.bosses.ownerOf(e); return !!((e.def && e.def.undead) || (b && b.def && b.def.undead)); };
  function crossHarm(o, L, v, first) {
    for (const e of L) {
      if (o.off) return; if (!e.alive) continue;
      const i = { src: 'skill', sk: SK, noMarker: true }; if (first) { const q = e.pos.clone().sub(o.pos).setY(0); if (q.lengthSq() < 1e-4) q.set(0, 0, 1); i.dir = q.normalize().setY(0.45).normalize(); i.knock = 6; } else i.proc = true;
      C().damageEnemy(e, v * (dead(e) ? CR.undead : 1), i);
    }
  }
  function crossLand(o) {
    o.hit = true; const c = C(), p = o.pos, r = o.r, v = +o.d.e || 0, L = PR.lit(o);
    for (const e of L) dim(e, o.w);
    const me = P(), l = me.pos.distanceTo(p); if (me.addShake) me.addShake(Math.max(0, 0.5 * (1 - l / (r * 4))), p);
    if (!o.d.x) snd('crossHit', p.clone());
    if (G.ItemPhys) G.ItemPhys.blast(p, r);
    if (!o.own) return;
    crossHarm(o, L, v, true); if (o.off) return;
    for (const q of G.world.destructibles || []) if (q.alive && q.pos.distanceTo(p) < r + 0.5) c.damageDestructible(q, v, p);
    if (G.Strata && G.Strata.doors.length) for (const q of G.Strata.doorsNear(p, r + 0.5)) G.Strata.hitDoor(q, v, 'explosion');
    if (G.Gim && G.Gim.list.length) G.Gim.blast(p, r);
    if (G.Water) G.Water.blast(p, r);
    for (const b of G.bosses.all()) if (b.aoe) b.aoe(p, r, v, { src: 'skill', sk: SK });
  }
  function crossTick(dt) {
    for (let i = crosses.length - 1; i >= 0; i--) {
      const o = crosses[i]; if (!o) continue; if (o.area !== G.game.area) { o.off = true; crosses.splice(i, 1); continue; }
      o.t += dt; if (o.t < o.fall) continue;
      if (!o.hit) crossLand(o);
      // (each quarter of a second of its light, the last as it goes out)
      while (!o.off && o.k < Math.round(o.T / CR.iv) && o.fall + (o.k + 1) * CR.iv <= o.t + 1e-6) { o.k++; const L = PR.lit(o); for (const e of L) dim(e, o.w); if (o.own) crossHarm(o, L, (+o.d.n || 0) * CR.iv, false); else weakened(o); }
      if (o.off) { const j = crosses.indexOf(o); if (j >= 0) crosses.splice(j, 1); continue; }
      if (o.t >= o.fall + o.T) { o.done = true; crosses.splice(i, 1); if (!o.d.x) snd('crossEnd', o.pos.clone()); }
    }
    mendTick(dt);
    for (const e of dims) if (!e.alive || !PR.dimmed(e)) undim(e);
  }
  // 救済: once a second, whoever fights on its side and stands in its light (two crosses no more than one). Each page mends its own; in a bout only
  // the one who called it
  let mendT = 0;
  const warms = (o, pos) => Math.hypot(pos.x - o.pos.x, pos.z - o.pos.z) <= o.r + 0.4 && pos.y < o.pos.y + o.h + 0.5 && pos.y + 1.7 > o.pos.y - 1 && G.world.los(_c1.set(o.pos.x, o.pos.y + 1.2, o.pos.z), _c2.set(pos.x, pos.y + 1.1, pos.z));
  function mendTick(dt) {
    const L = crosses.filter((o) => o.mend > 0 && o.hit && !o.off && (o.own || !G.game.bout)); if (!L.length) { mendT = 0; return; }
    if ((mendT += dt) < 1 - 1e-6) return; mendT -= 1;
    const k = (pos) => L.reduce((m, o) => (o.mend > m && warms(o, pos) ? o.mend : m), 0), p = P(), c = C();
    if (!p.dead) { const v = k(p.pos); if (v > 0) c.heal(p.stats.maxHp * v, true, 1); }
    for (const a of c.allies || []) if (a.hurt && a.hp > 0 && a.ent && a.ent.pos) { const v = k(a.ent.pos), top = a.info ? a.info().maxHp : a.maxHp || 0; if (v > 0 && top > 0) a.hp = Math.min(top, a.hp + top * v); }
  }
  // those in its light strike weaker: what they strike with (a foe's dmg, a guardian's dmgScale) reads less while it lasts, and is itself
  // again within half a second of their leaving it. Two crosses take no more than one
  const dims = new Set(), DIM_T = 0.5;
  PR.dimmed = (e) => !!e && (e._dimT || 0) > now();
  // (_dimS: until when 懺悔's stronger one holds)
  const dimV = (x) => ((x._dimT || 0) > now() ? ((x._dimS || 0) > now() ? CR.dimUp : CR.dim) : 0);
  PR.dimK = (e) => (e ? 1 - dimV(e) : 1);
  function weaken(x, key) {
    if (x['_raw_' + key] !== undefined || typeof x[key] !== 'number') return;
    let v = x[key]; const k = () => 1 - dimV(x);
    Object.defineProperty(x, '_raw_' + key, { get: () => v, configurable: true, enumerable: false });
    Object.defineProperty(x, key, { get: () => v * k(), set: (n) => { v = n / k(); }, configurable: true, enumerable: true });
  }
  function dim(e, w) {
    const b = (!e.rival && e.boss && G.bosses && G.bosses.ownerOf && G.bosses.ownerOf(e)) || null, t = now() + DIM_T;
    if (w > CR.dim) { e._dimS = t; if (b) b._dimS = t; }
    if (b) { b._dimT = t; weaken(b, 'dmgScale'); } else if (!e.rival) weaken(e, 'dmg');
    e._dimT = t; if (!dims.has(e)) { dims.add(e); const f = FXS(); if (f && f.dim) f.dim(e, true); }
  }
  // (in a bout, the other's cross over you: your own blows are the weaker where they land, and you are told)
  function weakened(o) {
    const p = P(); if (!G.game.bout || p.dead) return;
    if (Math.hypot(p.pos.x - o.pos.x, p.pos.z - o.pos.z) > o.r + 0.4 || p.pos.y > o.pos.y + o.h + 0.5 || p.pos.y + 1.7 < o.pos.y - 1 || !G.world.los(_c1.set(o.pos.x, o.pos.y + 1.2, o.pos.z), p.chestPos())) return;
    C().temp('pr_dim', DIM_T, {}, PR.BY.cross.icon, '与ダメージ-' + Math.round(o.w * 100) + '%');
  }
  function undim(e) { dims.delete(e); const f = FXS(); if (f && f.dim) f.dim(e, false); }
  // (one who fights you in a bout: their blows come from their own page, and are weakened as they reach you)
  { const hurt0 = C().damagePlayer; C().damagePlayer = function (v, i) { const a = i && i.attacker; return hurt0.call(this, a && a.rival && !i.fixed && PR.dimmed(a) ? v * PR.dimK(a) : v, i); }; }
  function crossesOff() { for (const o of crosses) o.off = true; crosses.length = 0; for (const e of [...dims]) { e._dimT = 0; const b = e.boss && G.bosses && G.bosses.ownerOf && G.bosses.ownerOf(e); if (b) b._dimT = 0; undim(e); } }

  // ---- performing one ----
  const PLACED = { ban: () => PR.REACH, cross: () => CR.reach }; // (set down where one aims, and how far off)
  const pend = []; // (c: the faith it took, given back if it is cut short before the hand opens)
  const arr = (v) => [v.x, v.y, v.z].map((x) => Math.round(x * 100) / 100);
  const canNow = () => { const p = P(); return p && !p.dead && !p.rewinding && !p.liftLock && !p.duelLock && G.game.state === 'playing'; };
  function deny(sk) { G.sfx.ui('deny'); G.ui.abilityDeny(sk); if (PR.is() && PR.faith() < PR.cost(PR.cur().id)) note(true); }
  // (to: where アーマーブレイク or ホーリークロス was shown to land)
  PR.perform = function (sk, to) {
    const p = P(), r = PR.cur();
    if (!PR.is()) { G.sfx.ui('deny'); G.ui.abilityDeny(sk); G.ui.toastSmall('📿 神官だけが使える'); return false; }
    if (!canNow() || pend.length || !A.ready(sk)) { deny(sk); return false; }
    if (p.handsBlocked && p.handsBlocked()) { deny(sk); return false; }
    const n = PR.nums(sk);
    stopPray();
    let at = p.pos.clone();
    if (PLACED[r.id]) { const q = to || A.aim(PLACED[r.id]()).floorPt; if (q) at = q.clone(); }
    const d = { k: r.id, p: arr(at), r: r.id === 'ban' ? n.banR : r.id === 'cross' ? CR.r : n.r, v: r.id === 'heal' ? n.heal : r.id === 'bless' ? n.dmg : r.id === 'cross' ? 0 : n.ban, t: r.id === 'ban' ? n.banT : r.id === 'cross' ? CR.t : n.t, im: r.id === 'heal' && m().x_baptism ? 1 : 0 };
    if (r.id === 'heal' && n.os) d.os = n.os; if (r.id === 'bless') d.s = n.spd; if (r.id === 'cross') { d.n = n.dps; d.e = n.hit; d.w = n.dim; if (m().x_mercy) d.h = CR.mend; if (m().x_triple) d.tw = 1; }
    const f0 = PR.faith(); A.consume(sk); const c = Math.max(0, f0 - PR.faith());
    if (p.cutReload) p.cutReload(); // (as any skill that goes off: a reload going on would take the arms' motion down at once - castanim.js)
    const CA = G.CastAnim, mv = 'pr_' + r.id;
    if (CA && CA.play && (!CA.has || CA.has(mv))) CA.play(mv);
    pend.push({ t: PR.BEAT[r.id], d, c, area: G.game.area });
    A.lastCastOk = true;
    return true;
  };
  // トリプルクロス: one to each side of it as one looks at it, this side of a wall, on a floor; where there is none nearer either, none
  function beside2(d) {
    const p = P(), w = G.world, S = CR.side, at = V(d.p[0], d.p[1], d.p[2]), f = V(at.x - p.pos.x, 0, at.z - p.pos.z), L = [];
    if (f.length() < 0.6) f.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); f.normalize();
    for (const s of [-1, 1]) {
      const dir = V(-f.z * s, 0, f.x * s), hit = w.raycast(at.clone().setY(at.y + 1.2), dir, S.off + 0.6, {}), m = Math.max(1.5, hit ? Math.min(S.off, hit.t - 0.6) : S.off);
      for (const q of [m, m / 2]) { const x = at.x + dir.x * q, z = at.z + dir.z * q, y = w.floorBelow(x, at.y + 1.2, z); if (y > -50 && at.y - y < 6) { L.push(Object.assign({}, d, { p: arr(V(x, y, z)), r: S.r, n: d.n * S.k, e: d.e * S.k, x: 1 })); break; } }
    }
    return L;
  }
  function go(d) {
    const p = P();
    // (what goes round you goes from where you stand as the hand opens)
    if (!PLACED[d.k]) d.p = arr(p.pos);
    if (d.k === 'heal' || d.k === 'miracle') d.v *= C().healK(); // (回復力: the one's who gives it, for all it reaches)
    if (d.k === 'cross' && d.h) d.h *= C().healK();
    const two = d.tw ? beside2(d) : []; delete d.tw;
    for (const q of [d, ...two]) { PR.land(q); PR.show(q, p); if (PR.tell) PR.tell(q); } PR.struck = [];
  }
  // the picture and the sound of one, here or done by a team-mate (who: its figure)
  PR.show = function (d, who) {
    if (d.k === 'sun') { launch(d, who); snd('sun', who === P() ? null : V(d.p[0], d.p[1], d.p[2])); return; }
    if (d.k === 'cross') { raise(d, who); if (!d.x) snd('cross', V(d.p[0], d.p[1], d.p[2])); return; }
    const f = FXS(), at = V(d.p[0], d.p[1], d.p[2]); if (!f) return;
    if (d.k === 'miracle') f.miracle(at, d.r, who); else f.cast(d.k, at, d.r, who);
    snd(d.k, who === P() && d.k !== 'ban' ? null : at);
  };
  // 奇跡 (ultimates.js castUlt): p its numbers as they are now, k how strong
  PR.miracle = function (sk, p, k) {
    stopPray();
    const e = ek(sk) * (k || 1);
    PR.own = now() + p.dur; go({ k: 'miracle', p: arr(P().pos), r: p.r, v: Math.min(1, p.heal * e), t: p.dur, dm: 0.35 * e, sp: 0.2 * e });
    PR.gain(PR.GRACE);
  };

  // ---- the key: a tap performs, a hold opens the wheel (as an item's key: abilities.js) ----
  let press = null;
  const I = G.input;
  const ready0 = A.ready; A.ready = (sk) => (sk && sk.id === SK ? PR.is() && PR.faith() >= PR.cost(PR.cur().id) : ready0(sk));
  const cd0 = A.cdOf; A.cdOf = function (sk) { return sk && sk.id === SK ? 0 : cd0.apply(A, arguments); };
  const cons0 = A.consume;
  A.consume = function (sk) {
    if (!sk || sk.id !== SK) return cons0.apply(A, arguments);
    const p = P(), r = PR.cur(), c = PR.cost(r.id);
    G.buffs.emit('onSkill', { skill: sk });
    if (p.stats.techShield) C().timedShield(20 * p.stats.techShield, 6, 120);
    const free = C().skOnCast(SK) || (p.has('s_echo') && Math.random() < 0.25 && (G.ui.toastSmall('🔁 残響詠唱！'), true));
    if (!free) PR.add(-c);
    S().lastRiteT = now(); sk.cd = 0;
    G.ui.abilityFlash(sk);
  };
  const cast0 = A.cast; A.cast = function (sk, o) { return sk && sk.id === SK ? PR.perform(sk, o && o.place && o.place.at) : cast0.apply(A, arguments); };
  const now0 = A.castNow; A.castNow = function (sk) { return sk && sk.id === SK ? PR.perform(sk) : now0.apply(A, arguments); };
  // アーマーブレイク and ホーリークロス are set down as any skill of a place is (skillcast.js): its key takes it in hand and shows on the floor where it will be, fire sets
  // it off there, the key again or the sights' button puts it away. Held, the key is the wheel's, so it is never held and let go instead;
  // a phone sets it off with the button again, or with the trigger
  const SC = () => G.SkillCast, mine = () => { const s = SC() && SC().now(); return !!s && s.sk.id === SK; };
  const AIMED = { k: 'place', press: true, face: () => { const r = PR.cur(); return { icon: r.icon, name: r.name }; },
    spot: (sk) => { const id = PR.cur().id, a = SC().aimAt((PLACED[id] || PLACED.ban)()), o = SC().ringAt(a.p, id === 'cross' ? CR.r : PR.nums(sk).banR); o.ok = a.ok; return o; } };
  function tapped(sk, slot) {
    if (mine()) return phone() ? SC().loose() : SC().putAway(true);
    if (!PLACED[PR.cur().id] || !PR.is() || !SC()) return PR.perform(sk);
    if (!canNow() || pend.length || !A.ready(sk)) return deny(sk);
    SC().take(sk, slot, AIMED);
  }
  const key0 = A.key;
  A.key = function (sk, slot) { if (!sk || sk.id !== SK) return key0.apply(A, arguments); if (press || A.press) return; if (G.SkillCast && G.SkillCast.now() && !mine()) G.SkillCast.putAway(); press = { sk, slot, t: 0, wheel: false, f: G.game.frameN | 0 }; };
  // the key let be with nothing done: the fall, a stagger, a pause, a screen (player.js stopActions, game.js playerDied)
  PR.letGo = function () { if (press && press.wheel) G.ui.itemWheelClose(); press = null; };
  G.on('lockchange', (on) => { if (!on) PR.letGo(); });
  const wheel0 = A.wheelOpen; A.wheelOpen = () => !!(press && press.wheel) || wheel0();
  const SHORT = { heal: '味方と自分を回復', bless: '与ダメージと速度上昇', ban: '敵の守りを奪う', cross: '光の十字架で敵を焼く' };
  // (what one takes, as the cards say it: with 献身 less)
  const costs = () => { const k = P() && P().buffs && A.skm ? (m().x_devote ? 0.8 : 1) : 1, L = PR.RITES.map((r) => Math.round(r.cost * k)); return `信仰${Math.min(...L)}〜${Math.max(...L)}`; };
  Object.defineProperty(PR, 'COST', { get: costs });
  PR.entry = (id) => { const r = PR.BY[id]; if (phone()) return { icon: r.icon, name: r.name, sub: PR.cost(id), desc: SHORT[id] }; return { icon: r.icon, name: r.name, sub: `<small>${r.name}</small>${PR.cost(id)}`, desc: `信仰${PR.cost(id)}　${PR.desc(id)}` }; };
  function keyTick(dt) {
    if (!press) return;
    // (an item's wheel come up over this one has the screen now: it is that one's to close)
    if (A.press && A.press.wheel) { press = null; return; }
    const fN = G.game.frameN | 0;
    if (G.game.state !== 'playing' || P().dead || fN - press.f > 2 || !P().skills.includes(press.sk)) return PR.letGo();
    press.f = fN;
    if (I.down('skill' + (press.slot + 1))) {
      press.t += dt;
      if (press.t > 0.22 && !press.wheel && PR.is()) { press.wheel = true; if (mine()) SC().putAway(); G.ui.itemWheel('rite', PR.RITES.map((r) => r.id), PR.cur().id, { head: '神聖魔法', entry: PR.entry }); G.sfx.ui('open'); }
      if (press.wheel) G.ui.itemWheelMove(I.mx, I.my);
      return;
    }
    if (press.wheel) { const id = G.ui.itemWheelClose(); if (id) { PR.choose(id); G.sfx.ui('click'); } } else tapped(press.sk, press.slot);
    press = null;
  }
  // (how far its rites reach, as its card and the stele tell it: 大聖堂 in, nothing else widens them)
  const sc0 = A.scaleP; A.scaleP = function (sk, bare) { const p = sc0.apply(this, arguments); if (sk && sk.id === SK && !bare) p.r = PR.nums(sk).r; return p; };
  const up0 = A.update; A.update = function (dt) { const r = up0.apply(A, arguments); keyTick(dt); return r; };

  // ---- 祈り ----
  let still = 0;
  function busy() {
    const p = P(), W = G.weapons, w = p.weapon;
    return p.dead || G.game.state !== 'playing' || p.liftLock || p.duelLock || p.rewinding || p.elFrozen > 0 || (p.handsBlocked && p.handsBlocked()) || G.game.search || (G.Tome && G.Tome.reading) || (G.Arena2 && G.Arena2.mending && G.Arena2.mending()) || (W.anim && W.anim.throwT > 0) || !p.crouching || p.sliding || !p.grounded || Math.hypot(p.vel.x, p.vel.z) > 0.35 || (p.grapple && p.grapple.state !== 'none') || p.pileState || p.mantle
      || I.mouse[0] || I.mouse[2] || (W.adsT || 0) > 0.05 || (w && w.reloading && !p.meleeMode) || W.switchT > 0 || (W.guarding && W.guarding()) || (W.meleeBusy && W.meleeBusy())
      || (G.ItemAnim && G.ItemAnim.busy()) || (G.GrenHold && G.GrenHold.active()) || p.castAim || pend.length || A.wheelOpen() || p.handsLow || now() - p.lastHurtT < 0.3;
  }
  function stopPray(full) { still = 0; const p = P(); if (p && p.praying) { p.praying = false; if (full) snd('prayFull'); } }
  PR.waitK = () => (still > 0 && !P().praying ? Math.min(1, still / PR.WAIT) : 0);
  let beatT = 0;
  function prayTick(dt) {
    const p = P();
    if (!PR.is()) { if (p.praying) p.praying = false; still = 0; return; }
    if (busy()) return stopPray();
    if (PR.faith() >= PR.max()) return stopPray(true);
    still += dt;
    if (!p.praying && still >= PR.WAIT) { p.praying = true; beatT = 0; snd('prayStart'); hideNote(); }
    if (p.praying) { PR.add(PR.rate() * dt); beatT += dt; if (beatT >= 1) { beatT -= 1; snd('prayTick'); } }
  }

  // ---- on the screen: the gauge under the health, and how to pray ----
  let el = null, nt = null, noteT = 0;
  const cls = (e, k, on) => { const c = e._c || (e._c = {}); on = !!on; if (c[k] !== on) { c[k] = on; e.classList.toggle(k, on); } };
  const txt = (e, v) => { if (e._t !== v) { e._t = v; e.textContent = v; } };
  const wid = (e, v) => { v = v.toFixed(1) + '%'; if (e._w !== v) { e._w = v; e.style.width = v; } };
  const phone = () => document.documentElement.classList.contains('m');
  const how = () => (phone() ? 'しゃがんで静止すると祈る' : `<span class="fk">${U.esc(G.K('crouch'))}</span>しゃがんで静止すると祈る`);
  function build() {
    const bl = document.getElementById('hud-bl'), hud = document.getElementById('hud'); if (!bl || !hud) return false;
    if (!el || !el.isConnected) {
      el = document.createElement('div'); el.id = 'faith';
      el.innerHTML = '<div class="fa-top"><span class="fa-name">信仰</span><b class="fa-n"></b><span class="fa-mx"></span><span class="fa-how"></span></div><div class="fa-bar"><i class="fa-fill"></i><i class="fa-new"></i></div><b class="fa-up"></b>';
      el._n = el.querySelector('.fa-n'); el._mx = el.querySelector('.fa-mx'); el._how = el.querySelector('.fa-how'); el._fill = el.querySelector('.fa-fill');
      el._new = el.querySelector('.fa-new'); el._up = el.querySelector('.fa-up'); el._seq = upSeq;
      bl.appendChild(el);
    }
    if (!nt || !nt.isConnected) {
      nt = document.createElement('div'); nt.id = 'faith-note';
      nt.innerHTML = '<div class="fn-t"></div><div class="fn-s"></div><div class="fn-bar"><b class="fn-k"></b></div>';
      nt._a = nt.children[0]; nt._b = nt.children[1]; nt._f = nt.children[2].firstChild; hud.appendChild(nt);
    }
    return true;
  }
  function note(again) { if (!again && S().faithTold) return; S().faithTold = true; noteT = 5; snd('low'); }
  function hideNote() { noteT = 0; }
  // (what the rite chosen takes, on its tile)
  let tag = null;
  function costTag(c, low) {
    const i = P().skills.findIndex((s) => s && s.id === SK), at = i >= 0 && G.ui.abEls ? G.ui.abEls[i] : null;
    if (!at) { if (tag) { tag.remove(); tag = null; } return; }
    if (!tag) { tag = document.createElement('span'); tag.className = 'pr-cost'; }
    if (tag.parentNode !== at) at.appendChild(tag);
    txt(tag, String(c)); cls(tag, 'no', low);
  }
  PR.hud = function (dt) {
    const on = PR.is();
    if (!on) { if (tag) { tag.remove(); tag = null; } if (el) cls(el, 'on', false); if (nt) cls(nt, 'on', false); return; }
    if (!build()) return;
    const p = P(), f = PR.faith(), mx = PR.max(), c = PR.cost(PR.cur().id), low = f < c, pray = !!p.praying, wk = PR.waitK();
    if (low && !pray && !p.dead && G.game.state === 'playing') note(false);
    cls(el, 'on', true); cls(el, 'low', low); cls(el, 'pray', pray); cls(el, 'full', f >= mx);
    txt(el._n, String(Math.floor(f + 1e-6))); txt(el._mx, '/ ' + mx); wid(el._fill, f / mx * 100);
    const h = f >= mx ? '' : pray ? '祈り中' : how(); if (el._how._h !== h) { el._how._h = h; el._how.innerHTML = h; }
    costTag(c, low);
    upAge += dt;
    if (el._seq !== upSeq) { // (its motion begun again: the one of two that is not running)
      el._seq = upSeq; txt(el._up, '+' + Math.round(upN)); el._new.style.left = (upFrom / mx * 100).toFixed(1) + '%'; el._new.style.width = ((f - upFrom) / mx * 100).toFixed(1) + '%';
      const a = !el._alt; el._alt = a; cls(el, 'upa', a); cls(el, 'upb', !a);
    } else if (upAge > 1.4) { cls(el, 'upa', false); cls(el, 'upb', false); }
    noteT = low ? Math.max(0, noteT - dt) : 0;
    const show = !p.dead && (pray || wk > 0.12 || noteT > 0) && f < mx;
    cls(nt, 'on', show); cls(nt, 'pray', pray); cls(nt, 'wait', !pray && wk > 0.12); cls(nt, 'warn', !pray && wk <= 0.12 && noteT > 0);
    if (!show) return;
    txt(nt._a, pray ? `祈り中　信仰 ${Math.floor(f + 1e-6)}` : wk > 0.12 ? '祈りの構え' : '信仰が足りない');
    const s = pray ? '動くと終わる' : wk > 0.12 ? 'そのまま静止' : how(); if (nt._b._h !== s) { nt._b._h = s; nt._b.innerHTML = s; }
    wid(nt._f, (pray ? f / mx : wk) * 100);
  };
  // (its tile: the rite chosen, and what it takes)
  PR.face = (sk) => (sk && sk.id === SK && PR.is() ? { icon: PR.cur().icon, n: PR.cost(PR.cur().id) } : null);

  // (サンバースト's fire is written ahead once one has it, not as the first is let go)
  let fireT = -1;
  function ready(p) { if (fireT >= 0 || !G.sfx || !G.sfx.firePrep || !(p.skills || []).some((s) => s && s.id === SUN)) return; fireT = 0; setTimeout(() => G.sfx.firePrep(), 1500); }
  // ---- each frame (classes.js CL.tick) ----
  PR.tick = function (dt) {
    const p = P(); if (!p) return;
    prayTick(dt); handTick(dt); sunTick(dt); crossTick(dt); ready(p);
    for (let i = pend.length - 1; i >= 0; i--) { const q = pend[i]; q.t -= dt; if (p.dead || q.area !== G.game.area) { pend.splice(i, 1); PR.add(q.c); } else if (q.t <= 0) { pend.splice(i, 1); go(q.d); } }
    if (p._immT > now()) { p.st = {}; p.elLeak = 0; p.elBrittle = 0; }
    const f = FXS();
    for (const e of banned) if (!e.alive || !PR.banned(e)) { banned.delete(e); e._ban = null; if (f && f.ban) f.ban(e, false); } else if (e.shield > 0 && whole(e)) e.shield = 0;
    if (f && f.pray && (p.praying || p._prayFx)) { p._prayFx = p.praying; f.pray(p.pos, PR.faith() / PR.max(), p.praying, p); }
    PR.hud(dt);
  };
  // a kit dealt anew (classes.js CL.kit), a bout begun: the clock may have begun again, so nothing timed by the one before stays
  PR.reset = function () {
    const p = P(), f = FXS();
    late = null; PR.letGo(); sunsOff(); crossesOff(); pend.length = 0; still = 0; noteT = 0; upK = 0; upT = -1; upAge = 9; PR.struck = [];
    for (const e of banned) { e._ban = null; if (f && f.ban) f.ban(e, false); } banned.clear();
    if (p) { p._immT = 0; p.praying = false; }
  };
  PR.onKill = () => PR.gain(PR.killGain());
  // (クリティカルブレイク: the caster's blows on a foe under アーマーブレイク)
  const b = G.BUFF_BY_ID['sk_' + SK + '_x_charge']; if (b) b.hooks = { preHit(c) { if (PR.banned(c.e)) c.critAdd = (c.critAdd || 0) + 0.15; } };
})();
