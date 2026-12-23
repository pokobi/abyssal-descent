'use strict';
// Co-op: what a boon does to the foes and to the areas is everyone's (data_buffs.js G.Toll asks here). Alone, a hardship taken with a boon -
// 呪われた金貨's harder blows, 招かれざる客's extra foes - is met by the one who took it. Together the foes are the host's: a guest's took hold
// of nothing, and the guest had the gain for free.
//   whose     the host keeps one table: a row for everyone in the run, [id, name, { boon: how many }], of the boons that touch the foes or the
//             areas (T.reaches). A guest says its own as it changes (cst), the host tells everyone the whole of it (csa). One cut off is still
//             in it while its place is kept (back.js K.away), out of what the host keeps of its things: pulling the plug at a gate frees
//             nobody of anything. One who has left is out of it, and so is what they brought.
//   how much  the shares of all are added up as solo adds what one holds, never shared out. A chest more (宝探し) and what weakens the foes
//             (呪詛, 重い空気) count up to what one may hold of it. 脱力, which weakens blows on its holder, stays its holder's own.
//   when      an area is built on every page from the counts the host built it from (ws, with 'area' and 'late'). A foe keeps what lay on it
//             as it came (e._tl) - its health, speed, blows - and so does what it sends off (o.tl, o.fg): what changes later is for the next.
//   told      whoever takes a hardship: a marked line in everyone's log (team.js K.feed). One who comes in is told once what is in force.
(function () {
  const K = G.Coop;
  K.installToll = function () {
    const T = G.Toll, GM = G.game, P = G.player, E = G.enemies, BS = G.bosses, esc = G.U.esc;
    const own = { stat: T.stat, n: T.n, dmg: T.dmg };
    const by = (id) => G.BUFF_BY_ID[id];
    // (_still: the host's guardian in a duel, whose turn is worked out as if alone - duel.js. A bout between players is no foe's matter)
    const on = () => !!(K.live || K._still) && !K.boutOn();
    const host = () => K.role === 'host';

    // ---------------- everyone's, added up ----------------
    // n: how many hold each; st: what they come to. Never changed once made: a foe keeps the one it came under
    // (what weakens the foes - 呪詛, 重い空気 - comes to no more than one player's most of it, however many hold it; what makes them harder is
    // everyone's in full)
    const most = (k, b) => (k === 'extraChests' || b.mods[k] < 0 ? b.max : Infinity);
    const tally = (n) => {
      const st = {}; for (const k of T.STATS) st[k] = 0;
      for (const id in n) {
        const b = by(id), m = b && b.mods; if (!m) continue;
        for (const k of T.STATS) if (m[k] && !(k === 'enemyDmg' && m[k] < 0)) st[k] += m[k] * Math.min(n[id], most(k, b));
      }
      return { n, st };
    };
    const NONE = tally({});
    let cur = NONE, area = null; // (area: a guest's - what the area it stands in was built from)
    const at = (e) => (e && (e._tl || (e._blB && e._blB._tl))) || cur;
    const now = (e) => (e ? at(e) : (!host() && area) || cur);
    T.stat = (k, e) => (on() ? now(e).st[k] : own.stat(k, e));
    T.n = (id, e) => (!on() ? own.n(id, e) : id === 'pact_fang' && e && e.fg !== undefined ? e.fg : now(e).n[id] || 0);
    // (your own part: what of your stats is no hardship of a boon's - those are in the table, yours with them)
    T.dmg = (info) => {
      if (!on()) return own.dmg(info);
      let mine = 0; for (const [id, n] of P.buffs) { const b = by(id), v = b && b.mods && b.mods.enemyDmg; if (v > 0) mine += v * n; }
      return (P.stats.enemyDmg || 0) - mine + K.tollOf(info);
    };
    // what lay on the foe behind a blow: said with it, else the foe's own
    K.tollOf = (info) => (info && Number.isFinite(info.tl) ? info.tl : at(info && info.attacker).st.enemyDmg);
    K.areaChests = () => (on() ? now().st.extraChests : 0);
    const es = E.spawn, bs = BS.start, mk = G.Blame.mark;
    E.spawn = function () { const e = es.apply(this, arguments); if (e && on()) e._tl = cur; return e; };
    BS.start = function () { const b = bs.apply(this, arguments); if (b && on()) b._tl = cur; return b; };
    // (a shot, a zone, a blast: written on it where it is put down to its foe - plain numbers, they go to the guests with it)
    G.Blame.mark = function (o, att) {
      mk.call(this, o, att);
      if (o && on()) { const t = at(att); if (o.tl === undefined) o.tl = t.st.enemyDmg; if (o.fg === undefined) o.fg = t.n.pact_fang || 0; }
      return o;
    };

    // ---------------- the table ----------------
    let tab = null, key = '', said = '';
    const clean = (o) => { const r = {}; if (o && typeof o === 'object') for (const id of Object.keys(o)) { const b = by(id), v = Math.min(20, o[id] | 0); if (v > 0 && b && T.reaches(b)) r[id] = v; } return r; };
    const ofList = (a) => { const o = {}; if (Array.isArray(a)) for (const r of a) if (Array.isArray(r)) o[r[0]] = r[1]; return clean(o); };
    const mine = () => (GM.run && !GM.run.lobby ? ofList([...P.buffs]) : {});
    // (one not heard from yet, or cut off: what the host keeps of its things in this run, host.js K.saved - found as K.lateJoin finds it)
    const kept = (who) => {
      const rid = K.runId(), S = {}; if (!rid) return {};
      for (const k of Object.keys(K.saved || {})) if (K.saved[k] && K.saved[k].r === rid && K.saved[k].d) S[k] = K.saved[k];
      const k = typeof who === 'string' ? who : K.keptKey(who, S, [...K.players.values()].filter((rp) => rp !== who).map(K.saveKey));
      return S[k] ? ofList(S[k].d.buffs) : {};
    };
    const rows = () => {
      const a = [[0, K.name || K.myName(), mine()]];
      for (const rp of K.players.values()) if (rp.id) a.push([rp.id, rp.name, rp.toll || kept(rp)]);
      let i = 0; for (const [k, w] of K.away) a.push([--i, w.name, kept(k)]);
      return a;
    };
    const sum = (rs) => { const n = {}; for (const r of rs) for (const id in r[2]) n[id] = (n[id] || 0) + r[2][id]; return n; };
    const take = (rs) => { const was = tab; tab = rs; cur = tally(sum(rs)); tell(was, rs); };
    // the host's: worked out anew, told to everyone when it has changed
    const refresh = () => {
      if (!host() || !K.live || K.cpu || !GM.run || GM.run.lobby) return;
      const rs = rows(), k = JSON.stringify(rs); if (tab && k === key) return;
      key = k; take(rs); K.send({ t: 'csa', a: rs });
    };
    // a guest's own, said when it changes
    K.tollSay = () => {
      if (host() || !K.live || !GM.run || GM.run.lobby) return;
      const b = mine(), k = JSON.stringify(b); if (k === said) return;
      said = k; K.send({ t: 'cst', b });
    };
    K.handlers.cst = function (m, from) { const rp = K.players.get(from); if (!host() || !rp) return; rp.toll = clean(m.b); refresh(); };
    K.handlers.csa = function (m) {
      if (host() || !K.live || !GM.run || GM.run.lobby) return; // (the run not begun on this page yet: said again once it is)
      take(m.a.filter((r) => Array.isArray(r) && Number.isFinite(r[0])).slice(0, 12).map((r) => [r[0], K.cleanName(r[1]), clean(r[2])]));
    };
    // the host builds an area: the table as it stands is what it is built from (-> the counts, sent with it)
    K.tollFix = () => { refresh(); K._tollA = cur.n; };
    // (said again to one who has come in, and to all at each area: a page takes it only once its own run is under way)
    K.tollTo = (id) => { refresh(); if (tab) K.send({ t: 'csa', a: tab }, id); };
    // a guest builds one: from the host's counts
    K.tollBuild = (ws) => { area = tally(clean(ws)); };
    const st0 = K.started;
    K.started = function () { tab = null; key = said = ''; cur = NONE; for (const rp of K.players.values()) rp.toll = null; return st0.apply(this, arguments); };
    setInterval(() => { try { refresh(); K.tollSay(); } catch (e) { console.error(e); } }, 250);

    // ---------------- told ----------------
    const HOLD = 20; // (seconds a marked line stays: a plain one has 9)
    const hard = (n) => Object.keys(n).filter((id) => T.hard(by(id)));
    const line = (n) => hard(n).map((id) => esc(T.words(by(id), n[id]))).join('　');
    function tell(was, rs) {
      if (!(K.players.size > 1) || GM.won || K.cpu || !K.feed) return; // (alone: only just chosen by oneself)
      const say = (html, id) => K.feed(html, true, id, HOLD); let any = false;
      if (!was) { const t = line(sum(rs)); if (t) { say('⚠ 今効いている代償　' + t); any = true; } }
      else for (const [id, name, n] of rs) {
        if (id < 0 || !hard(n).length) continue;
        const o = was.find((r) => r[0] === id && r[1] === name);
        if (o) for (const b of hard(n)) { const d = n[b] - (o[2][b] || 0); if (d > 0) { say(`⚠ <b>${esc(name)}</b> が「${esc(by(b).name)}」を入手　${esc(T.words(by(b), d))}`, id); any = true; } }
        // (one who has come in with some: back from a cut line, with what was in force all the while, nothing is new)
        else if (!was.some((r) => r[0] < 0 && r[1] === name && JSON.stringify(r[2]) === JSON.stringify(n))) { say(`⚠ <b>${esc(name)}</b> の代償　${line(n)}`, id); any = true; }
      }
      if (any) K.notice('cost');
    }
  };
})();
