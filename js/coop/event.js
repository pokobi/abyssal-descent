'use strict';
// Co-op: the people of an encounter are shared out (areas.js w.folk; as many stand there as two for each player the area was built for).
//  - one talks with one of them at a time, whoever asked first. The host says who: a guest asks (evq), the host answers (evk) and the talk opens
//    then; nothing is waited for on the screen meanwhile, and no answer in a while lets it be asked again. The talk over - left, closed, down,
//    the line gone - they are free again (evd r 0); a deal made (evd r 1) and they go, from every screen.
//  - each player makes two deals here at most: as many as alone. The number is the player's own and goes with its book of the run
//    (GM.run.deals: areas.js), so one back after a cut line has it still.
//  - how the room stands is one word of the host's, sent whole whenever it changes and to whoever comes in (evt: h who talks with whom, u who has
//    gone, c whose each chest is, am who sprang the ambush under way). What somebody chose is told to all (evl).
//  - a chest a deal brought is its maker's (GM.chestOf, sync.js): kept for one whose line was cut while its place is kept (back.js K.away),
//    anybody's once they have left.
(function () {
  const K = G.Coop, U = G.U;
  const MOST = 13, DEALS = 2, WAIT = 4000;

  function install() {
    if (K._eventOn) return;
    K._eventOn = true;
    const GM = G.game, AR = G.Areas, P = G.player;
    // this area as the host last said it. h: person's number -> who talks with them; own (the host's): chests -> whose; key: what was last sent
    let S = null, mine = null, pend = null;
    const st = () => { if (!S || S.w !== G.world) S = { w: G.world, h: {}, own: new Map(), am: null, key: '' }; return S; };
    const folk = () => (G.world && G.world.folk) || [];
    const here = (m) => m.a === GM.area && !!folk()[m.i];
    const nameOf = (id) => { if (id === K.id) return K.name || K.myName(); const rp = K.players.get(id); return rp ? rp.name : ''; };
    const deals = () => { const d = GM.run && GM.run.deals; return d && d[0] === GM.area ? d[1] : 0; };
    const host = () => K.role === 'host';

    // ---------------- how many stand there, and who may talk ----------------
    AR.folkN = () => Math.min(MOST, 2 * (K.live ? K.chestMul() : 1));
    // (a run of one is the lone player's own, in a room or not, as long as nobody was ever counted in here: areas.js as it is)
    AR.shared = () => !!K.live && (K.players.size > 1 || folk().length > 2);
    AR.folkNote = (it) => {
      if (!K.live || !AR.isFolk(it)) return '';
      const by = st().h[folk().indexOf(it)];
      if (by !== undefined && by !== K.id && K.players.has(by)) return `${nameOf(by)} が話し中`;
      return deals() >= DEALS ? `取引は1人${DEALS}回まで` : '';
    };
    // (those talking just now, but for oneself: the gate says who is waited for - sync.js)
    K.talkers = () => [...new Set(Object.values(st().h))].filter((id) => id !== K.id && K.players.has(id)).map(nameOf);
    const deny = (msg) => { G.sfx.ui('error'); G.ui.shakeInteract(); if (msg) G.ui.toastSmall(msg); };
    const open = (it, i) => { mine = { i, w: G.world }; AR.talk(it); if (GM.state !== 'modal') letGo(); };
    // the talk is over and no deal came of it
    const letGo = () => { const m = mine; mine = null; if (m && m.w === G.world) over(m.i); };
    const over = (i) => { if (host()) { if (st().h[i] === K.id) delete st().h[i]; push(); } else K.send({ t: 'evd', a: GM.area, i, r: 0 }); };
    AR.talkGate = (it) => {
      if (!K.live || !AR.isFolk(it)) return false;
      const i = folk().indexOf(it), no = AR.folkNote(it);
      if (no || it.used) { deny(no); return true; }
      if (host()) { st().h[i] = K.id; push(); open(it, i); return true; }
      if (pend) return true;
      const p = pend = { i, w: G.world };
      K.send({ t: 'evq', a: GM.area, i });
      setTimeout(() => { if (pend === p) pend = null; }, WAIT);
      return true;
    };
    K.handlers.evq = function (m, from) {
      if (!host()) return;
      const it = here(m) && !GM.transitioning ? folk()[m.i] : null, h = st().h, ok = !!it && !it.used && (h[m.i] === undefined || h[m.i] === from || !K.players.has(h[m.i]));
      if (ok) h[m.i] = from;
      push(); // (first: whoever comes second has the name of the one talking before the no)
      K.send({ t: 'evk', a: m.a, i: m.i, ok: ok ? 1 : 0 }, from);
    };
    K.handlers.evk = function (m) {
      if (!here(m)) return;
      const it = folk()[m.i];
      if (!pend || pend.i !== m.i || pend.w !== G.world) { if (m.ok && !(mine && mine.i === m.i)) over(m.i); return; } // (come too late: not wanted any more)
      pend = null;
      if (!m.ok) { deny(AR.folkNote(it)); return; }
      // (a menu opened meanwhile, down, or walked away)
      if (GM.state !== 'playing' || P.dead || it.used || P.pos.distanceTo(it.pos) > 6) { over(m.i); return; }
      open(it, m.i);
    };

    // ---------------- a deal made, or taken back ----------------
    // what is said of it: the choice without its price, and what a draw brought
    const said = (o, r) => r.word || String(o.label).replace(/（[\d,]+🪙）/g, '').replace(/^[\d,]+🪙 /, '');
    const brought = (g) => (g ? (typeof g.icon === 'string' && !g.icon.includes('<') ? g.icon + ' ' : '') + g.name : '');
    AR.onDeal = (it, o, r) => {
      const i = folk().indexOf(it);
      if (!r || i < 0) { letGo(); return; }
      mine = null; GM.run.deals = [GM.area, deals() + 1];
      const m = { t: 'evd', a: GM.area, i, r: 1, l: said(o, r), g: brought(r.got) };
      if (host()) dealt(m, K.id); else { K.send(m); line(i, K.id, m.l, m.g); }
    };
    const line = (i, by, l, g) => { const ev = folk()[i].ev; if (K.players.size > 1) K.feed(`${ev.icon} <b>${U.esc(nameOf(by))}</b>：${ev.npc} — ${U.esc(String(l || '').slice(0, 60))}${g ? ' → ' + U.esc(String(g).slice(0, 40)) : ''}`, true, by); };
    const dealt = (m, by) => {
      if (st().h[m.i] === by) delete st().h[m.i];
      folk()[m.i].used = true;
      for (const id of K.players.keys()) if (id && id !== by) K.send({ t: 'evl', a: m.a, i: m.i, by, l: m.l || '', g: m.g || '' }, id);
      line(m.i, by, m.l, m.g); push();
    };
    K.handlers.evd = function (m, from) {
      if (!host() || !here(m)) return;
      if (m.r) dealt(m, from); else { if (st().h[m.i] === from) delete st().h[m.i]; push(); }
    };
    K.handlers.evl = function (m) { if (here(m)) line(m.i, m.by, m.l, m.g); };

    // ---------------- whose a chest is ----------------
    // (the host: a chest set down for a deal is written down under what its maker is known by across a cut line; one with nothing written is the
    // host's own, dealt for here - alone, before anyone came, too)
    K.dealer = (id) => { const rp = K.players.get(id); return id === K.id || !rp ? null : { key: K.saveKey(rp), name: rp.name }; };
    K.dealChest = (it, who) => { if (it && it.deal) st().own.set(it, who); push(); };
    const chests = () => {
      const out = [], own = st().own;
      G.world.interactables.forEach((it, i) => {
        if (it.type !== 'chest' || !it.deal || it.opened) return;
        const q = own.get(it); if (!q) { out.push([i, K.id, nameOf(K.id)]); return; }
        // (by name, where they came back from another tab: core.js K.keptKey)
        const L = [...K.players.values()].filter((p) => p.id), rp = L.find((p) => K.saveKey(p) === q.key) || (!K.away.has(q.key) && L.find((p) => p.name === q.name));
        if (rp) out.push([i, rp.id, rp.name]); else if (K.away.has(q.key)) out.push([i, -1, q.name]);
      });
      return out;
    };

    // ---------------- how the room stands ----------------
    const snap = () => {
      if (!folk().length || !GM.run || GM.stage !== 'event') return null;
      const h = st().h, by = K._amb && K._amb.area === GM.area ? K._amb.from : K.id;
      return { t: 'evt', a: GM.area, h: Object.keys(h).filter((i) => K.players.has(h[i])).map((i) => [+i, h[i]]), u: folk().map((f, i) => (f.used ? i : -1)).filter((i) => i >= 0), c: chests(), am: GM.ambushReward ? by : null };
    };
    const push = () => {
      const m = host() && K.live ? snap() : null; if (!m) return;
      const key = JSON.stringify(m); if (key === st().key) return;
      st().key = key; K.send(m); take(m);
    };
    const take = (m) => {
      const s = st(), F = folk(), L = G.world.interactables;
      s.h = {}; for (const [i, id] of m.h) s.h[i] = id;
      for (const i of m.u) if (F[i]) F[i].used = true;
      const own = new Map(m.c.map((c) => [c[0], c]));
      L.forEach((it, i) => {
        if (it.type !== 'chest') return;
        const c = own.get(i); if (!c) { if (it.deal) it.owner = undefined; return; }
        it.deal = 1; it.owner = c[1]; it.ownName = c[2];
        if (K._owned && !K._owned.includes(it)) K._owned.push(it);
      });
      // (the old man's ambush: everyone is told, and a talk under way is broken off - foes do not wait for it)
      if (m.am !== s.am) {
        const was = s.am; s.am = m.am;
        if (m.am !== null) { if (m.am !== K.id) G.ui.toast('罠だ！ 魔物が現れた！', 'warn'); if (mine) shut(); }
        else if (was !== null && !host()) G.ui.toast('👑 待ち伏せを退けた！ 宝箱が残された', 'good');
      }
    };
    K.handlers.evt = function (m) { if (!host() && m.a === GM.area && folk().length) take(m); };
    // (as its own way out does it: the talk is left, a box not settled yet goes back for its price)
    const shut = () => { const b = document.querySelector('#screens #c-cancel'); if (b && GM.state === 'modal') b.click(); else { if (GM.state === 'modal') GM.resume(); letGo(); } };
    setInterval(() => {
      if (!K.live || !G.world) { mine = pend = null; return; }
      try {
        if (mine && mine.w !== G.world) mine = null;
        if (pend && pend.w !== G.world) pend = null;
        if (mine && GM.state !== 'modal') letGo(); else if (mine && P.dead) shut();
        push();
      } catch (e) { console.error(e); }
    }, 100);

    // a newcomer is told how the room stands (the chests set down before anyone was here first, in the world's order: sync.js, host.js chestOut)
    const cu = K.catchUp;
    K.catchUp = function (to) {
      try {
        if (GM.stage === 'event') G.world.interactables.forEach((it, i) => {
          if (it.type !== 'chest' || !it.deal) return;
          if (!K._chn || K._chn.w !== G.world) K._chn = { w: G.world, l: [] };
          if (!K._chn.l.some((c) => c.i === i)) { K._chn.l.push({ t: 'chn', a: [it.pos.x, it.pos.z, it.pos.y - 0.5, it.mesh ? it.mesh.rotation.y : 0, it.tier], i, ar: GM.area }); K._chn.l.sort((a, b) => a.i - b.i); }
        });
      } catch (e) { console.error(e); }
      if (cu) cu.call(K, to);
      try { push(); const m = snap(); if (m) K.send(m, to); } catch (e) { console.error(e); }
    };
    // one who leaves lets go of whom they talked with; their chests: chests()
    const ol = K.onLeave;
    K.onLeave = function (rp) { try { const h = st().h; for (const i of Object.keys(h)) if (h[i] === rp.id) delete h[i]; push(); } catch (e) { console.error(e); } if (ol) ol(rp); };
  }

  // (put in with the rest of what the players share: sync.js's own install runs first)
  const is0 = K.installSync;
  K.installSync = function () {
    const r = is0.apply(this, arguments);
    try { install(); } catch (e) { console.error(e); }
    return r;
  };
})();
