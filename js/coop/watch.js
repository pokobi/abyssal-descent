'use strict';
// Co-op: watching one of the others while you are out of it (down in a run, or waiting for your turn in a fight between players). The screen
// is your own HUD, the very same pieces, drawn with what the one you watch has: their health and shield, what is on them, their skills and the
// waits, their gun and its rounds, flask, throwables, boons' guards, class gauges. A fine frame round the screen says that you watch.
//
//  How it is drawn: a likeness of the watched one (V) is built from what they say of themselves; for the length of one drawing call - ui.js
//  UI.update, hudextra.js, hpguide.js, pstatus.js's HUD part, mobilehud.js - G.player's own fields (and the few of G.weapons, G.abilities,
//  G.game the HUD reads) are set to it and put back at once after, whatever happens in between (lend). Nothing outside those calls, no rule,
//  no key, no save ever sees it.
//
//  On the wire:
//   { t: 'spq', i, w, f }        one who watches, to the one watched (w): once a second, f 1 when all of it is wanted (begun, or a word missed)
//   { t: 'spv', i, n, g, d, e, f }   the one watched, ten times a second at most and only while asked: n the number of the word (one missed: all
//      of it asked for again), g their clock, d what has changed since the last word (key: a number, a word or a list of them; null: gone), e the
//      times left that did not run as reckoned (in seconds: at the other end they run on by themselves), f 1: all of it, not only the changes
//   The keys: see WT.sheet. What comes in is kept only as plain numbers and short words; ids this page does not know are left out (make).
(function () {
  const K = G.Coop, U = G.U, V3 = U.V;
  const WT = (K.Watch = {});
  const now = () => performance.now(), r1 = (v) => Math.round((+v || 0) * 10) / 10, r2 = (v) => Math.round((+v || 0) * 100) / 100;
  const EVERY = 0.1, ASKED = 2500, STALE = 4000, OFF = 0.12;

  // ================================================================ what this page says of itself
  // (of a class's own state what the HUD draws - ui.js UI.clsHud; of a boon's what the guards and the HP bar's guides read)
  const CS = ['ironT', 'gritT', 'rushT', 'rxN', 'rxT', 'qsT', 'shBrokeT', 'shHp', 'shFlash', 'blade', 'bladeT', 'focus', 'dash', 'dashUp', 'dashHold', 'faith'];
  const GUARD = { d_secondwind: 1, d_lifeline: 1, d_emergency: 1, d_aegis: 1 };
  const ST = ['burn', 'poison', 'shock', 'shellSlow', 'slow'];
  const MOVE = ['sprinting', 'crouching', 'grounded', 'climbing', 'swimming', 'sliding'];
  const some = (v) => (v === Infinity ? -1 : r2(v));
  const plain = (o) => { const a = []; for (const k in o) { const v = o[k]; if ((typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean') a.push(k, typeof v === 'number' ? r1(v) : v ? 1 : 0); if (a.length >= 16) break; } return a; };
  // d: what is so, e: the seconds left of what runs out
  WT.sheet = function () {
    const P = G.player, A = G.abilities, W = G.weapons, C = G.combat, GM = G.game, SC = G.SkillCast, IA = G.ItemAnim, GH = G.GrenHold, EL = G.Elem, st = P.stats, run = GM.run || {}, d = {}, e = {};
    const left = (k, t) => { if (t > 0 && t < 1e5) e[k] = t; }, tag = (o) => (EL && EL.tagOf(o)) || '';
    d.hp = r2(P.hp); d.os = r2(P.os); d.cl = P.cls || ''; d.pk = (P.perks || []).slice(0, 40); d.rv = P.revives | 0;
    if (C.osTemp && C.osTemp() > 0) { d.ot = r2(C.osTemp()); left('ot', C.osTempLeft()); }
    for (const k in st) if (typeof st[k] === 'number' && st[k] && Number.isFinite(st[k])) d['s.' + k] = Math.round(st[k] * 1000) / 1000;
    // the skills: [id, level, whole wait, charges, most of them, its key again, presses left, of, the share of their time], the wait in e
    d.nk = P.skills.length;
    P.skills.forEach((s, i) => { if (!s || !s.def) return; const q = SC && SC.left(s); d['k' + i] = [s.id, s.lv | 0, r2(s.maxCd), s.charges | 0, s.maxCharges | 0, SC && SC.ending(s) ? 1 : 0, q ? q.n : 0, q ? q.of : 0, q ? Math.round(q.t * 50) / 50 : 0]; left('k' + i, s.cd); });
    d.pl = [P.pileFree ? 1 : 0, P.pileTome | 0, P.pileState || '']; left('pl', P.pileCd); d.gs = (P.grapple && P.grapple.state) || 'none'; left('gr', P.grappleCd);
    // the guns: [id, rarity, element, rounds, reloading, how long that takes, heat, what is on it by slot, its wear in %]; the order on the keys (-1 the melee, -2 none)
    const guns = (P.weapons || []).filter((w) => w && w.def), arm = (w) => [w.id || w.def.id, G.armRar(w) || '', tag(w)], w = P.weapon;
    d.nw = guns.length;
    guns.forEach((g, i) => { d['w' + i] = arm(g).concat([g.mag | 0, g.reloading ? 1 : 0, g.reloading ? r2(g.reloadDur) : 0, r2(g.heat), Object.keys(G.ATT_SLOTS).map((s) => (g.atts && g.atts[s]) || '').join(), W.durInfo(g).pct]); if (g.reloading) left('r' + i, g.reloadT); left('h' + i, g.overheat); });
    if (P.melee && P.melee.def) d.me = arm(P.melee).concat(W.durInfo(P.melee).pct);
    d.mm = P.meleeMode ? 1 : 0; d.wi = guns.indexOf(w); d.od = W.order().map((t) => (t === 'm' ? -1 : t ? guns.indexOf(t) : -2));
    const ws = W.curStats;
    if (w && ws) { d.ws = [ws.mag | 0, ws.heat ? 1 : 0, ws.pellets || 1, ws.noReload ? 1 : 0]; if (!P.meleeMode) d.sp = r1(W.currentSpread(ws)); }
    // (a gun in each hand, js/dual.js: whether one is held in both, the left one's spread; what the twin of an only gun has of its own)
    if (G.Dual.can()) { const l = G.Dual.on() ? G.Dual.left() : null; d.du = [G.Dual.one() ? 1 : 0, l ? r1(G.Dual.spread('L')) : 0].concat(l && l.twinOf ? [l.mag | 0, l.reloading ? 1 : 0, l.reloading ? r2(l.reloadDur) : 0, r2(l.heat)] : []); if (d.du.length > 2) { if (l.reloading) left('tw', l.reloadT); left('th', l.overheat); } }
    d.ad = r1(W.adsT); d.mv = MOVE.reduce((n, k, i) => n | (P[k] ? 1 << i : 0), 0);
    if (W.gd && P.meleeMode && P.melee && P.melee.def && P.melee.def.guard) d.gu = [r2(W.gd.g), W.gd.on ? 1 : 0, W.gd.flash > 0.5 ? 1 : 0];
    // what is on them
    const s = P.st || {}; let any = false;
    for (const k of ST) if (s[k] > 0) { any = true; left('s.' + k, s[k]); }
    if (any) d.st = ['poisonStacks', 'burnLv', 'poisonLv', 'shockLv', 'slowLv'].map((k) => s[k] | 0);
    if (P.au && P.au.el && P.au.t > GM.time) { d.au = P.au.el; left('au', P.au.t - GM.time); }
    if (P.elFrozen > 0) { d.fz = r1(P.frzT0); left('fz', P.elFrozen); }
    left('lk', P.elLeak); left('br', P.elBrittle); left('iv', P.invulnT);
    if (P.bladesT > 0) { d.bl = P.bladesUlt ? 1 : 0; left('bl', P.bladesT); }
    { const a = (A.auras || []).find((q) => q.follow && (q.kind === 'fire' || q.kind === 'drain') && q.t > 0); if (a) { d.ar = a.kind; left('ar', a.t); } }
    // what they have taken: the boons, what those that guard have by them, what runs for a while ([icon, name, whole, HP a second])
    for (const [id, n] of P.buffs) {
      d['b.' + id] = n; const b = G.BUFF_BY_ID[id], q = b && (b.hpGuide || GUARD[id]) && P.buffState[id];
      if (q) { const a = plain(q); if (a.length) d['u.' + id] = a; }
    }
    for (const [id, t] of P.temps) { d['x.' + id] = [t.icon || '', t.label || '', r1(t.max || 0), t.mods && t.mods.hpRegen ? r2(t.mods.hpRegen) : 0]; e['x.' + id] = Math.min(1e5, Math.max(0, t.t)); }
    if (P._cs) d.cs = CS.map((k) => (P._cs[k] === undefined || P._cs[k] === null ? '' : r2(+P._cs[k])));
    if (P._cs && P._cs.rite) d.rt = P._cs.rite; if (P.praying) d.pr = 1; if (P.jet) d.jt = P.jet | 0; if (G.Para && G.Para.is()) d.fu = Math.round(G.Para.fuel()); if (G.Bike && G.Bike.is()) { d.rc = Math.round(G.Bike.core()); if (P.bike) d.bk = P.bike.k; }
    if (P.phoenixUsed) d.px = 1; if (P.miserArea === GM.area) d.mi = 1; if (P.lastGuardT !== undefined) d.lg = r1(P.lastGuardT);
    d.co = Math.round(run.coins || 0); d.ki = run.kills | 0; d.dd = Math.round(run.dmgDealt || 0);
    // what they carry: the flask, the kits, which the key uses; the pocket (what is chosen, then its kinds); the throwables (-1: without end)
    d.fl = [P.flask === undefined ? G.Flask.max() : P.flask | 0, P.kits | 0, P.healSel || 'flask'];
    const cnt = new Set(['h_fairy']);
    for (const S of G.ITEM_SLOTS) { const l = P.slotItems(S.id).slice(0, 12); d['l.' + S.id] = [P.selItem(S.id) || '', ...l]; for (const id of l) cnt.add(id); }
    if (G.Brew) for (const id of G.Brew.held(P)) cnt.add(id);
    for (const id of cnt) { const n = P.itemCount(id); if (n > 0) d['i.' + id] = n; }
    d.gd = P.grenadeSel || ''; for (const id of A.grenOwned()) d['g.' + id] = some(A.grenHave(id));
    if (GH && GH.active()) d.gh = GH.winding() ? 2 : 1;
    // the hands: what is being used (and how many more after it), a skill gathered or aimed ([slot, kind, step, how far, where its steps are])
    if (A.usingId && IA && IA.busy()) { const l = IA.left(A.usingId); if (l) { const q = A.useQueue; d.us = [A.usingId, q && q.id === A.usingId ? q.left : 0, P.healGauge ? P.healGauge.icon || '' : '']; left('us', l[0]); } }
    { const c = SC && SC.now(); if (c && c.on) d.ca = [c.slot, c.kind, c.lv | 0, r2(c.p), ...(Array.isArray(c.nt) ? c.nt.slice(0, 4).map(r2) : [])]; }
    // who fights beside them (hudextra.js)
    (C.allies || []).filter((a) => a.info && !a.dead).slice(0, 8).forEach((a, i) => { const q = a.info(); if (q) d['y' + i] = YK.map((k) => (typeof q[k] === 'string' ? q[k] : q[k] === undefined ? '' : k === 't' ? Math.round(q[k] * 2) / 2 : q[k] === Infinity ? -1 : r1(q[k]))); });
    return { d, e };
  };
  const YK = ['icon', 'name', 'lv', 'hp', 'maxHp', 'cap', 't', 'tMax', 'down', 'downs', 'merc', 'left', 'xp', 'need', 'ail'];
  // what of it is new since it was last said (was: { d: key -> as written, e: key -> [seconds, when] }). A time left is said again only when it is
  // off what it should have run down to by now
  WT.diff = function (was, s, t) {
    const d = {}, e = {}; let any = false;
    for (const k in s.d) { const j = JSON.stringify(s.d[k]); if (was.d.get(k) !== j) { was.d.set(k, j); d[k] = s.d[k]; any = true; } }
    for (const k of [...was.d.keys()]) if (!(k in s.d)) { was.d.delete(k); d[k] = null; any = true; }
    const run = (q) => Math.max(0, q[0] - (t - q[1]) / 1000);
    for (const k in s.e) { const q = was.e.get(k); if (!q || Math.abs(run(q) - s.e[k]) > OFF) { was.e.set(k, [s.e[k], t]); e[k] = r2(s.e[k]); any = true; } }
    for (const [k, q] of [...was.e]) if (!(k in s.e)) { was.e.delete(k); if (run(q) > OFF) { e[k] = 0; any = true; } }
    return any ? { d, e } : null;
  };
  let askT = -1e9, whole = false, said = null, n = 0, saidT = 0;
  function say() {
    const P = G.player, t = now();
    if (!K.live || !P.skills || P.dead || t - askT > ASKED) { said = null; return; }
    const f = whole || !said; if (f) said = { d: new Map(), e: new Map() }; whole = false;
    const q = WT.diff(said, WT.sheet(), t);
    if (!q && t - saidT < 1000) return;
    saidT = t; K.send({ t: 'spv', i: K.id, n: ++n, g: r2(G.game.time), d: q ? q.d : {}, e: q ? q.e : {}, f: f ? 1 : 0 });
  }
  K.handlers.spq = function (m, from) {
    if (K.role === 'host') { if (from) m.i = from; if (m.w !== K.id) { if (K.players.has(m.w)) K.send(m, m.w); return; } }
    if (m.w !== K.id) return;
    askT = now(); if (m.f) whole = true;
  };

  // ================================================================ what is known of the one watched
  // (S: the words as they came. ok: all of it is here and it is not old; bad: how often drawing it went wrong)
  const S = { id: null, n: 0, ok: false, t: 0, askT: 0, wholeT: 0, bad: 0, d: new Map(), e: new Map(), g: 0, gT: 0, flash: [], arm: '', seen: false };
  let on = false, lent = false, stale = true;
  const KEY = /^[a-z][\w.:-]{0,60}$/i;
  const word = (v) => v.slice(0, 160).replace(/[<>&"'`]/g, '');
  const one = (v) => (typeof v === 'number' ? (Number.isFinite(v) ? v : 0) : typeof v === 'string' ? word(v) : typeof v === 'boolean' ? +v : 0);
  const left = (k) => { const q = S.e.get(k); return q ? Math.max(0, q[0] - (now() - q[1]) / 1000) : 0; };
  const D = (k, or) => { const v = S.d.get(k); return v === undefined ? or : v; }, L = (k) => { const v = S.d.get(k); return Array.isArray(v) ? v : []; }, N = (k, or) => { const v = S.d.get(k); return typeof v === 'number' ? v : or || 0; };
  function ask(all) {
    const t = now(); if (all && t - S.wholeT < 300) return;
    S.askT = t; if (all) S.wholeT = t; K.send({ t: 'spq', i: K.id, w: S.id, f: all ? 1 : 0 }, K.role === 'host' ? S.id : undefined);
  }
  K.handlers.spv = function (m, from) {
    if (K.role === 'host') { if (from) m.i = from; K.relay(m, from); }
    if (!on || m.i !== S.id || S.bad > 3) return;
    if (!m.f && !(S.ok && m.n === S.n + 1)) { if (m.n > S.n) ask(true); return; }
    // (a skill gone off since the last word: its tile lights up, as yours does)
    const was = S.ok ? [0, 1, 2, 3, 4, 5].map((i) => [left('k' + i), L('k' + i)[3] | 0, L('k' + i)[0]]) : null, t = now();
    if (m.f) { S.d.clear(); S.e.clear(); } if (!S.ok) S.arm = '';
    let c = 0;
    for (const k in m.d) { if (!KEY.test(k) || ++c > 3000) continue; const v = m.d[k]; if (v === null) S.d.delete(k); else S.d.set(k, Array.isArray(v) ? v.slice(0, 40).map(one) : one(v)); }
    for (const k in m.e) { if (!KEY.test(k) || ++c > 4000) continue; const v = +m.e[k]; if (v > 0) S.e.set(k, [Math.min(1e5, v), t]); else S.e.delete(k); }
    S.n = m.n; S.t = t; S.g = +m.g || 0; S.gT = t; S.ok = true; stale = true;
    if (was) was.forEach(([l, ch, id], i) => { if (id && L('k' + i)[0] === id && (left('k' + i) > l + 0.5 || (L('k' + i)[3] | 0) < ch)) S.flash.push(i); });
  };

  // ---------------- the likeness: built anew when a word came in, its times each frame
  const V = { P: { dead: false, castAim: null }, W: { isScoped: false, dotAds: false }, A: {}, R: {}, run: null, of: null, it: {}, sl: {}, gr: {}, own: [], us: null, cast: null, gh: 0, sp: 0, allies: [], time: 0, guard: { show: false, g: 1, on: false, flash: 0 }, arm: '', hg: null, hgK: '' };
  const worn = (w, v) => { if (w) w.dur = typeof v === 'number' ? U.clamp(v / 100, 0, 1) : 1; return w; };   // (durability.js)
  const armed = (by, a) => (a && by[a[0]] ? { id: a[0], def: G.armAt(by[a[0]], a[1]), el: G.Elem && G.Elem.BY[a[2]] ? a[2] : null, atts: {} } : null);
  function make() {
    const P = G.player, O = V.P, st = {};
    for (const k in P.stats) st[k] = typeof P.stats[k] === 'number' ? 0 : P.stats[k];
    O.buffs = new Map(); O.buffState = {}; O.temps = new Map(); V.it = {}; V.gr = {}; V.sl = {};
    for (const [k, v] of S.d) {
      const id = k.slice(2);
      switch (k[1] === '.' ? k[0] : '') {
        case 's': st[id] = +v || 0; break;
        case 'b': if (G.BUFF_BY_ID[id]) O.buffs.set(id, +v || 1); break;
        case 'u': { const o = (O.buffState[id] = {}); if (Array.isArray(v)) for (let i = 0; i + 1 < v.length; i += 2) o[v[i]] = v[i + 1]; break; }
        case 'x': if (Array.isArray(v)) O.temps.set(id, { icon: v[0] || '', label: v[1] || '', max: +v[2] || 0, mods: v[3] ? { hpRegen: +v[3] } : {}, t: 0 }); break;
        case 'i': if (G.ITEM_BY_ID[id]) V.it[id] = v | 0; break;
        case 'g': if (G.ITEM_BY_ID[id]) V.gr[id] = v < 0 ? Infinity : v | 0; break;
        case 'l': V.sl[id] = Array.isArray(v) ? v.filter((x) => G.ITEM_BY_ID[x]) : []; if (Array.isArray(v) && !G.ITEM_BY_ID[v[0]]) V.sl[id].unshift(null); break;
      }
    }
    if (!(st.maxHp > 0)) st.maxHp = 1; O.stats = st; V.own = Object.keys(V.gr).filter((id) => V.gr[id] > 0);
    O.cls = G.Classes.BY[D('cl')] ? D('cl') : P.cls; O.perks = L('pk'); O.revives = N('rv');
    // (the same object for the same skill: the tile keeps its place in the row)
    const was = O.skills || [];
    O.skills = Array.from({ length: U.clamp(N('nk', 5), 1, 6) }, (_, i) => {
      const a = L('k' + i), def = G.SKILL_BY_ID[a[0]]; if (!def) return null;
      const s = was[i] && was[i].id === a[0] ? was[i] : { id: a[0], def };
      s.lv = a[1] | 0; s.maxCd = +a[2] || 0; s.charges = a[3] | 0; s.maxCharges = a[4] | 0; s._end = !!a[5]; s._again = a[7] > 0 ? { n: a[6] | 0, of: a[7] | 0, t: +a[8] || 0 } : null; return s;
    });
    const pl = L('pl'); O.pileFree = !!pl[0]; O.pileTome = pl[1] | 0; O.pileState = pl[2] || null; O.grapple = { state: D('gs', 'none') };
    O.weapons = [];
    for (let i = 0; i < Math.min(6, N('nw')); i++) {
      const a = L('w' + i), w = armed(G.WEAPON_BY_ID, a) || armed(G.WEAPON_BY_ID, ['starter']); if (!w) continue;
      w.i = i; w.mag = a[3] | 0; w.reloading = !!a[4]; w.reloadDur = +a[5] || 1; w.heat = +a[6] || 0; w.bloom = 0;
      const t = String(a[7] || '').split(','); Object.keys(G.ATT_SLOTS).forEach((s, j) => { if (G.ATT_BY_ID[t[j]]) w.atts[s] = t[j]; }); O.weapons.push(worn(w, a[8]));
    }
    O.wIdx = N('wi', -1); O.melee = worn(armed(G.MELEE_BY_ID, L('me')), L('me')[3]) || armed(G.MELEE_BY_ID, ['m_basic']); O.meleeMode = !!N('mm');
    O.wOrder = L('od').map((i) => (i === -1 ? 'm' : O.weapons[i] || null));
    const ws = L('ws'); V.W.curStats = ws.length ? { mag: ws[0] | 0, heat: !!ws[1], pellets: ws[2] || 1, noReload: !!ws[3], zoom: 1 } : null; V.sp = N('sp'); V.W.adsT = U.clamp(N('ad'), 0, 1);
    const mv = N('mv'); MOVE.forEach((k, i) => { O[k] = !!(mv & (1 << i)); });
    const gu = L('gu'); V.guard.show = !!(gu.length && O.meleeMode && (gu[1] || gu[0] < 0.999)); V.guard.g = gu.length ? +gu[0] : 1; V.guard.on = !!gu[1]; V.guard.flash = gu[2] ? 1 : 0;
    const q = L('st'); O.st = { poisonStacks: q[0] | 0, burnLv: q[1] | 0, poisonLv: q[2] | 0, shockLv: q[3] | 0, slowLv: q[4] | 0 };
    O.au = G.Elem && G.Elem.BY[D('au')] ? { el: D('au'), t: 0 } : null; O.frzT0 = N('fz', 1); O.bladesUlt = !!N('bl');
    V.A.auras = D('ar') ? [{ follow: true, kind: D('ar'), t: 1 }] : [];
    O._cs = { blade: 0, bladeT: 0, focus: 0, ironT: 0 }; L('cs').forEach((v, i) => { if (v !== '' && CS[i]) O._cs[CS[i]] = v; });
    const du = L('du'), gun = O.weapons[O.wIdx]; V.tw = null; V.spL = +du[1] || 0; if (du.length) O._cs.one = !!du[0];
    if (du.length > 2 && gun) { const t = (V.tw = G.Dual.twin(gun)); t.mag = du[2] | 0; t.reloading = !!du[3]; t.reloadDur = +du[4] || 1; t.heat = +du[5] || 0; t.bloom = 0; }
    if (D('rt')) O._cs.rite = String(D('rt')); O.praying = !!N('pr'); O.jet = N('jt') | 0; if (S.d.has('fu')) O._cs.fuel = N('fu'); if (S.d.has('rc')) O._cs.core = N('rc'); O.bike = D('bk') ? { k: String(D('bk')) } : null;
    O.phoenixUsed = !!N('px'); O.miserArea = N('mi') ? G.game.area : -1; O.lastGuardT = S.d.has('lg') ? N('lg') : undefined;
    V.R.coins = N('co'); V.R.kills = N('ki'); V.R.dmgDealt = N('dd');
    const f = L('fl'); O.flask = f[0] | 0; O.kits = f[1] | 0; O.healSel = f[2] || 'flask'; O.grenadeSel = D('gd') || null; V.gh = N('gh');
    const u = L('us'), ky = u[0] && u[2] ? u[0] + ':' + u[1] : ''; V.us = u[0] ? { id: u[0], t: 0 } : null; V.A.usingId = u[0] || null; V.A.useQueue = u[1] > 0 ? { id: u[0], left: u[1] | 0 } : null;
    if (V.hgK !== ky) { V.hgK = ky; V.hg = ky ? { t: 0, id: u[0], icon: u[2] } : null; }
    const c = L('ca'), cs = c.length ? O.skills[c[0]] : null; V.cast = cs ? { on: true, slot: c[0] | 0, kind: String(c[1]), lv: U.clamp(c[2] | 0, 1, 4), p: U.clamp(+c[3] || 0, 0, 1), first: c.slice(4, 8).map((q) => U.clamp(+q || 0, 0, 1)), sk: cs, T: {}, pts: null } : null;
    V.allies = [];
    for (let i = 0; i < 8; i++) { const a = L('y' + i); if (!a.length) continue; const o = {}; YK.forEach((k, j) => { if (a[j] !== '' && a[j] !== undefined) o[k] = a[j]; }); if (o.down < 0) o.down = Infinity; o.t0 = o.t; V.allies.push({ o, info: () => o }); }
    V.arm = [O.weapons.map((w) => w.id + w.def.rarity + w.el + Object.values(w.atts) + w.dur).join('|'), O.melee.id + O.melee.def.rarity + O.melee.el + O.melee.dur, L('od').join(), O.wIdx, O.meleeMode, st.weaponSlots].join('/');
  }
  function tick(rp) {
    if (stale) { stale = false; make(); }
    const O = V.P, v = K.boutOn() && K.VS ? K.VS.vit(rp.id) : null;
    V.time = S.g + (now() - S.gT) / 1000;
    O.hp = v ? v.h : N('hp'); O.os = v ? v.o : N('os'); if (v && v.m > 0) O.stats.maxHp = v.m;
    { const t = N('ot'), l = left('ot'); O.tShields = t > 0 && l > 0 ? [{ left: t, t: l }] : []; }
    O.pos = rp.pos; O.vel = rp.vel; O.yaw = cm.id === rp.id ? cm.y : rp.yaw; O.pitch = rp.pitch;
    O.skills.forEach((s, i) => { if (s) s.cd = left('k' + i); }); O.pileCd = left('pl'); O.grappleCd = left('gr');
    for (const w of O.weapons) { w.reloadT = left('r' + w.i); w.overheat = left('h' + w.i); }
    if (V.tw) { V.tw.reloadT = left('tw'); V.tw.overheat = left('th'); }
    for (const k of ST) O.st[k] = left('s.' + k);
    if (O.au) O.au.t = V.time + left('au');
    O.elFrozen = left('fz'); O.elLeak = left('lk'); O.elBrittle = left('br'); O.invulnT = left('iv'); O.bladesT = left('bl');
    for (const [id, t] of O.temps) t.t = left('x.' + id);
    if (V.us) V.us.t = left('us');
    O.healGauge = V.hg;
  }

  // ---------------- lent for the length of one call, and put back whatever happens in it
  const back = [];
  const put = (o, k, v) => { back.push(o, k, o[k]); o[k] = v; };
  WT.lend = function (fn) {
    if (lent) return fn();
    lent = true;
    try {
      const P = G.player, GM = G.game;
      for (const k in V.P) put(P, k, V.P[k]);
      for (const k in V.W) put(G.weapons, k, V.W[k]);
      for (const k in V.A) put(G.abilities, k, V.A[k]);
      // (their purse and their count over the run's own book, which stays untouched: a guest's page sends it on as soon as its coins move)
      if (GM.run) { if (V.of !== GM.run) { V.of = GM.run; V.run = Object.create(GM.run, { coins: { value: 0, writable: true }, kills: { value: 0, writable: true }, dmgDealt: { value: 0, writable: true } }); } Object.assign(V.run, V.R); put(GM, 'run', V.run); }
      put(G.combat, 'allies', V.allies); put(GM, 'time', V.time); put(G.ui, 'beatAt', G.ui.beatAt);
      return fn();
    } finally {
      for (let i = back.length - 3; i >= 0; i -= 3) back[i][back[i + 1]] = back[i + 2];
      back.length = 0; lent = false;
    }
  };
  // (what cannot be drawn is let go and asked for whole again; a few times, then the HUD stays away for this one)
  function draw(fn) { try { return WT.lend(fn); } catch (err) { if (++S.bad < 4) console.error(err); S.ok = false; S.seen = false; hush(true); } }

  // ================================================================ the view: from behind their shoulder, the crosshair where they aim
  const cm = { id: null, y: 0, p: 0, d: 20, t: 0 };
  const FAR = 70;
  // (how far off what they aim at is: the first wall, or a body the line goes by closely. No nearer than 12 m: the view would swing round them)
  function aimed(rp, eye, f) {
    const w = G.world, h = w && w.raycast ? w.raycast(eye, f, FAR) : null; let d = h ? h.t : FAR;
    const near = (p, up) => { const x = p.x - eye.x, y = p.y + up - eye.y, z = p.z - eye.z, t = x * f.x + y * f.y + z * f.z; if (t > 1 && t < d && x * x + y * y + z * z - t * t < 1) d = t; };
    for (const e of (G.enemies && G.enemies.list) || []) if (e.alive && e.pos) near(e.pos, (e.height || 1.6) * 0.55);
    if (K.boutOn()) for (const o of K.players.values()) if (o !== rp && !o.dead && K.boutIn(o.id)) near(o.pos, 1);
    return Math.max(12, d);
  }
  WT.cam = function (rp) {
    const c = G.camera, w = G.world, t = now(), dt = cm.id === rp.id ? Math.min(0.1, (t - cm.t) / 1000) : 1, k = 1 - Math.exp(-dt * 16);
    cm.id = rp.id; cm.t = t;
    cm.y = U.wrapAngle(cm.y + U.wrapAngle((rp.yaw || 0) - cm.y) * k); cm.p += ((rp.pitch || 0) - cm.p) * k;
    const z = rp.szv || 1, f = V3(-Math.sin(cm.y) * Math.cos(cm.p), Math.sin(cm.p), -Math.cos(cm.y) * Math.cos(cm.p)), eye = V3(rp.pos.x, rp.pos.y + (rp.cr ? 1.05 : 1.62) * z, rp.pos.z);
    cm.d += (aimed(rp, eye, f) - cm.d) * (1 - Math.exp(-dt * 6));
    // (the place the game's own view from outside has - player.js, the grapple's - kept out of the walls)
    const head = V3(rp.pos.x, rp.pos.y + 1.5 * z, rp.pos.z), dir = f.clone().multiplyScalar(-4.4 * z).add(V3(Math.cos(cm.y) * 0.75, 0.9, -Math.sin(cm.y) * 0.75)), len = dir.length(); dir.divideScalar(len);
    const hit = w && w.raycast ? w.raycast(head, dir, len + 0.3) : null;
    c.position.copy(head).addScaledVector(dir, hit ? Math.max(0.4, hit.t - 0.35) : len);
    c.lookAt(eye.addScaledVector(f, cm.d));
    const fv = G.hfovToV ? G.hfovToV(G.save.data.settings.fov, c.aspect) : c.fov;
    if (Math.abs(c.fov - fv) > 0.05) { c.fov = U.damp(c.fov, fv, 9, dt); c.updateProjectionMatrix(); }
  };

  // ================================================================ on, from one to another, off
  // (the frame: a line of the watched one's colour between two dark ones, the panels' corner pieces, a breath of dark behind)
  const CSS = `
  #watch-rim{position:absolute;inset:6px;display:none;pointer-events:none;box-shadow:inset 0 0 80px rgba(6,5,4,.42)}
  html.watching #watch-rim{display:block}
  #watch-rim::before{content:'';position:absolute;inset:3px;border:1px solid var(--pc,#c9a45c);box-shadow:0 0 0 1px rgba(7,6,5,.75),inset 0 0 0 1px rgba(7,6,5,.6);opacity:.72}
  #watch-rim::after{content:'';position:absolute;inset:0;background:var(--s-tl) 0 0/20px no-repeat,var(--s-tr) 100% 0/20px no-repeat,var(--s-bl) 0 100%/20px no-repeat,var(--s-br) 100% 100%/20px no-repeat}
  body.inv-open #watch-rim,html.scr-dim #watch-rim{visibility:hidden}
  html.watching :is(#hud-bl,#hud-br,#hud-bc,#hud-bl *,#hud-br *,#hud-bc *){pointer-events:none!important}
  html.wt-hush :is(#hud-bl,#hud-br,#hud-bc,#hud-buffs,#coins,#run-meta,#guard-gauge,#hold-ring,#pile-ind,#m-gun,#lowhp,#st-vig,#buff-vig,#inv-vig,#invis-vig),html.wt-hush.m-down #m-btns .mb:not(.sys),html.wt-hush #crosshair{opacity:0!important;transition:none!important}
  html.wt-hush :is(#hud-bl,#hud-br,#hud-bc,#m-btns,#m-gun) *{transition:none!important}
  html.m #watch-rim{inset:3px}
  html.m #watch-rim::after{background-size:14px}
  `;
  const root = document.documentElement, NONE = { show: false, g: 1, on: false, flash: 0 }; let rim = null, hushN = 0;
  // the pieces kept out of sight while there is nothing to put in them, and for a moment after, so that nothing slides over from what stood there
  function hush(v) { hushN++; if (root.classList.contains('wt-hush') !== v) root.classList.toggle('wt-hush', v); }
  function soon() { const q = ++hushN; requestAnimationFrame(() => requestAnimationFrame(() => { if (q === hushN) root.classList.remove('wt-hush'); })); }
  // what the HUD remembers from one frame to the next (the bar's pale trail, the rings, the marks of the blows taken), forgotten
  function wipe() {
    const UI = G.ui, W = G.weapons;
    UI._tr = undefined; UI._trHold = 0; UI._itemsDirty = true;
    for (const h of UI.dirHits || []) h.el.remove(); if (UI.dirHits) UI.dirHits.length = 0;
    for (const e of UI.abEls || []) e.classList.remove('flash');
    UI.speedTick(0); own.pile(false); if (UI._grOk) UI.grappleHint(null); UI._hrDone = 0; own.ring(-1);
    G.PStatus.hudReset(); G.HudX.hudReset(); G.HpGuide.clear();
    if (G.MHud && G.MHud.fresh) G.MHud.fresh();
    W.guardSeen = on ? NONE : null; if (W.guardUI) W.guardUI(); if (G.SkillCast) G.SkillCast.arc(0);
    V.hg = null; V.hgK = ''; S.flash.length = 0;
  }
  function begin(rp) {
    if (!rim) { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); rim = document.createElement('div'); rim.id = 'watch-rim'; G.ui.el.hud.insertBefore(rim, G.ui.el.hud.firstChild); }
    if (G.MHud && !own.phone) own.phone = seen(G.MHud, 'tick'); // (a phone's file comes in last)
    on = true; Object.assign(S, { id: rp.id, n: 0, ok: false, t: now(), wholeT: -1e9, bad: 0, arm: '', seen: false }); S.d.clear(); S.e.clear();
    hush(true); wipe(); rim.style.setProperty('--pc', K.colOf(rp.id)); root.classList.add('watching'); ask(true);
  }
  function end() {
    on = false; S.id = null; S.ok = false; G.PStatus.away = false;
    hush(true); wipe(); root.classList.remove('watching');
    // (your own again, at once)
    G.ui._bids = [...G.player.buffs.keys()]; own.weapon.call(G.ui); if (G.MythicStage && G.MythicStage.hudSet) G.MythicStage.hudSet(G.MythicStage.heldId());
    soon();
  }
  // each frame: the one watched (team.js K.specCam), or nobody
  WT.at = function (rp) {
    if (!rp || !WT.inst) { if (on) end(); return; }
    if (!on || S.id !== rp.id) begin(rp);
    const t = now();
    if (S.ok && t - S.t > STALE) { S.ok = false; S.seen = false; hush(true); }
    if (!S.ok && S.bad < 4 ? t - S.wholeT > 700 : t - S.askT > 1000) ask(!S.ok);
    if (S.ok) tick(rp);
  };
  WT.on = () => on;
  WT.id = () => (on ? S.id : '');
  WT.ready = () => on && S.ok && S.seen;

  // ================================================================ where the game's own calls are met
  const own = {}; let seen = null;
  K.installWatch = function () {
    if (WT.inst) return; WT.inst = 1;
    const on0 = K.onNet; let t = 0;
    K.onNet = function (dt) { if (on0) on0.apply(this, arguments); t -= dt || 0.05; if (t > 0) return; t = EVERY; say(); };
    const P = G.player, A = G.abilities, W = G.weapons, UI = G.ui, SC = G.SkillCast, IA = G.ItemAnim, GH = G.GrenHold, PS = G.PStatus;
    // asked while the likeness is lent, these answer for it
    const as = (o, k, f) => { const o0 = o && o[k]; if (typeof o0 === 'function') o[k] = function () { return lent ? f.apply(this, arguments) : o0.apply(this, arguments); }; };
    as(P, 'itemCount', (id) => V.it[id] || 0); as(P, 'slotItems', (s) => (V.sl[s] || []).slice(1)); as(P, 'selItem', (s) => (V.sl[s] || [])[0] || null);
    as(A, 'grenHave', (id) => V.gr[id] || 0); as(A, 'grenOwned', () => V.own);
    as(IA, 'busy', () => !!V.us); as(IA, 'left', (id) => (V.us && (!id || id === V.us.id) ? [V.us.t, V.us.t] : null));
    as(SC, 'ending', (s) => !!s._end); as(SC, 'left', (s) => s._again || null); as(SC, 'now', () => V.cast); as(SC, 'active', () => !!V.cast);
    as(GH, 'active', () => V.gh > 0); as(GH, 'winding', () => V.gh === 2); as(W, 'currentSpread', () => (G.Dual.side() === 'L' ? V.spL : V.sp));
    // (what you wait for yourself is none of theirs: down, you wait for nothing)
    as(UI, 'waitTick', () => {});
    // (their heart, and the chime of what keeps them from harm, are for their own ears)
    for (const k of ['heartbeat', 'invulnOn', 'invulnHum', 'invulnTick', 'invulnOff']) as(G.sfx, k, () => {});
    // drawn with it while you watch (and not at all while there is nothing of theirs yet: bare true, as your own then)
    seen = (o, k, f, bare) => {
      const o0 = o && o[k]; if (typeof o0 !== 'function') return null;
      o[k] = function () { if (!on || lent) return o0.apply(this, arguments); if (S.ok) return draw(() => (f ? f(o0, this, arguments) : o0.apply(this, arguments))); if (bare) return o0.apply(this, arguments); return undefined; };
      return o0;
    };
    own.weapon = seen(UI, 'refreshWeapon');
    seen(G.Priest, 'hud'); seen(G.Para, 'hud'); seen(G.Bike, 'hud');
    seen(UI, 'speedTick'); seen(UI, 'coinSync'); seen(G.HpGuide, 'update');
    // (the ring of an item being used: taken down by the game's own pass over what is in reach, which knows only you)
    own.ring = UI.holdRing.bind(UI); UI.holdRing = function () { return on && !lent ? undefined : own.ring.apply(UI, arguments); };
    seen(G.HudX, 'update', (f, o, a) => { f.apply(o, a); V.hg = P.healGauge; if (!V.hg) own.ring(-1); });
    own.pile = UI.pileIndicator.bind(UI); UI.pileIndicator = function (v) { return own.pile(on ? S.ok && !!V.P.pileState : v); };
    { const c0 = UI.coinPop; UI.coinPop = function () { return on ? undefined : c0.apply(this, arguments); }; }
    { const p0 = PS.update; PS.update = function (dt) { PS.away = on; const r = p0.apply(this, arguments); if (on && S.ok) draw(() => PS.seen(dt)); return r; }; }
    seen(UI, 'update', (f, o, a) => {
      if (!S.seen) { UI._itemsDirty = true; UI._bids = [...V.P.buffs.keys()]; } // (theirs from before: none of them comes in as new)
      if (S.arm !== V.arm) { S.arm = V.arm; own.weapon.call(UI); if (G.MythicStage && G.MythicStage.hudSet) G.MythicStage.hudSet(G.MythicStage.heldId()); }
      f.apply(o, a);
      for (const i of S.flash.splice(0)) if (V.P.skills[i]) UI.abilityFlash(V.P.skills[i]);
      W.guardSeen = V.guard; if (W.guardUI) W.guardUI();
      const c = V.cast; if (SC) SC.arc(c && c.kind === 'charge' ? Math.max(0.001, c.p) : 0, c ? c.first : 0, c ? c.lv : 1);
      if (!S.seen) { S.seen = true; soon(); }
    }, true);
  };
  // (for the tests: what is known, the likeness made of it)
  WT.S = S; WT.V = V;
})();
