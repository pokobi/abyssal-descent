'use strict';
// Co-op, the guest's side: the same world from the same seed, your own player as in solo, and the foes and the guardian as puppets of what the host sends.
// A hit is worked out here with your own build (numbers, crits, boons) and the result goes to the host, which owns every foe's health.
(function () {
  const K = G.Coop;
  const V = G.U.V;
  // a guest's areas are built in the fields the host sends (its debug panel's playtest field is the host's call, devmode.js)
  if (G.Dev) G.Dev.follow = () => K.role === 'guest';
  const r2 = (v) => Math.round(v * 100) / 100;
  K.vec = (v) => [r2(v.x), r2(v.y), r2(v.z)];
  // numbers, strings and vectors only: callbacks and object references stay home
  K.plain = function (o) {
    const out = {};
    for (const k in o) {
      const v = o[k];
      if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') out[k] = v;
      else if (v && v.isVector3) out[k] = { $v: K.vec(v) };
      else if (Array.isArray(v) && v.length && v.length <= 8 && v.every(Number.isFinite)) out[k] = v.map(r2);
    }
    return out;
  };
  K.unplain = function (o) { const out = {}; for (const k in o) { const v = o[k]; out[k] = v && v.$v ? V(...v.$v) : v; } return out; };
  // a guardian's moving parts, in a fixed order both sides agree on
  K.nodesOf = function (b) { const a = []; b.root.traverse((n) => { if (n !== b.root) a.push(n); }); return [b.root].concat(a); };
  // the places of a guardian where a blow can land harder or softer, in an order both sides agree on: each part with a dmgMul, its body first,
  // then its marked spheres by name (worked out once, as it is built)
  K.mulKeys = function (b) {
    if (b._muKeys) return b._muKeys;
    const a = [];
    for (const p of b.parts) if (p.dmgMul) for (const t of new Set(['body', ...p.hitW.map((h) => h.part || 'body')])) a.push([p, t]);
    return (b._muKeys = a);
  };
  // a kill that gives this machine its own body and coins, but none of the killer's kill effects
  K.makeQuietKill = function (ke) {
    return function (e, info) {
      const C = G.combat, run = G.game.run, B = G.buffs, em = B.emit;
      const s = [run.kills, run.headshots, run.combo, run.lastKillT, run.multi, run.multiT];
      run.multiT = -10;
      B.emit = function (n, a) { if (n !== 'onKill') return em.call(B, n, a); };
      try { ke.call(C, e, Object.assign({}, info, { head: false, others: true }), 0); } finally { B.emit = em; [run.kills, run.headshots, run.combo, run.lastKillT, run.multi, run.multiT] = s; }
    };
  };

  K.installGuest = function () {
    const GM = G.game, P = G.player, E = G.enemies, C = G.combat, BS = G.bosses, FX = G.fx;
    K.wrapLevels();
    const reps = new Map();
    let net = false, hits = [], fromHost = false, seed0 = null;
    // ---------------- nothing hostile starts here on its own ----------------
    GM.spawnEnemy = () => null;
    // (how many more foes the players bring, as the host has it: how many this one can count on, bounty.js B.ahead)
    GM.partyHp = () => (K.live ? 1 + Math.max(0, K.foeExtra()) : 1);
    const sp = C.spawnProjectile, zn = C.zone, ex = C.explode;
    C.spawnProjectile = function (o) { if (o.owner === 'enemy' && !net) return Object.assign({}, o, { dead: true }); return sp.call(C, o); };
    C.zone = function (pos, r, dur, kind, dps, opts) { if (opts && opts.enemy && !net) return Object.assign({ pos: pos.clone(), r, dur, t: dur, kind }, opts); return zn.call(C, pos, r, dur, kind, dps, opts); };
    C.explode = function (pos, r, dmg, info) { if (info && info.enemy && !net && !info.pjx) return; return ex.call(C, pos, r, dmg, info); };
    const es = E.spawn;
    let spawning = false;
    E.spawn = function (def, level, pos, opts) { const e = es.call(E, def, level, pos, opts); if (!spawning) e._stray = true; return e; };
    // (the objective is tamed below, so the game calls this in its place every frame: the ritual's look runs here)
    G.Tutorial.update = function (dt) { try { guestRitual(dt); guestSurvive(dt); } catch (e) { console.error(e); } };
    const trap = G.Areas.springTrap;
    G.Areas.springTrap = function (it) { K.send({ t: 'trap', p: K.vec(it.pos), i: G.world.interactables.indexOf(it), a: GM.area }); return trap.call(G.Areas, it); };
    // ---------------- what your choice at an event brings into the world (areas.js AR.EVENTS, rooms2.js) ----------------
    // What it does to you (coins, health, boons, things carried) is done here. Foes it calls up and the ambush's reward are asked of the host,
    // which brings them round you (host.js evw); a chest it sets down is asked of the host too and comes to everyone alike (chq / chn below).
    const talk0 = G.Areas.talk;
    G.Areas.talk = function (it) {
      const ev = it && it.ev, o0 = ev && ev.opts;
      if (!o0) return talk0.call(G.Areas, it);
      ev.opts = function () { return o0.apply(this, arguments).map((o) => (o && o.run ? Object.assign({}, o, { run: () => eventRun(o) }) : o)); };
      try { return talk0.call(G.Areas, it); } finally { ev.opts = o0; }
    };
    const eventRun = (o) => asked(() => o.run());
    // (what the casino's chest wheel brings, once it has stopped: casino.js)
    if (G.Casino) G.Casino.bring = (fn) => asked(fn);
    function asked(run) {
      const sp = GM.spawnEnemy, want = [];
      GM.spawnEnemy = (q) => { want.push(Object.assign(K.plain(q || {}), q && q.def ? { d: q.def.id } : {})); return null; };
      let r;
      try { r = run(); } finally { GM.spawnEnemy = sp; }
      const amb = !!GM.ambushReward; GM.ambushReward = false; // (the host keeps the ambush: its chest comes once the foes it brought are down)
      if (want.length || amb) K.send({ t: 'evw', sp: want, amb: amb ? 1 : 0, ar: GM.area });
      return r;
    }
    const pch = G.Props.chest, scn = GM.spawnChestNear;
    GM.spawnChestNear = function (tier, at0, deal) {
      let at = null;
      G.Props.chest = function (w, x, z, y, ry, t) { at = [r2(x), r2(z), r2(y), r2(ry), t]; return null; };
      try { return scn.call(GM, tier); } finally { G.Props.chest = pch; if (at) K.send({ t: 'chq', a: at, ar: GM.area, d: deal ? 1 : 0 }); }
    };
    // a chest set down by an event (anyone's): the same one, at the same place in the world's list, as on the host
    K.handlers.chn = function (m) {
      const w = G.world; if (!w || m.ar !== GM.area) return;
      const a = m.a, was = w.interactables[m.i];
      // (set down while this page was still making the area, and told of again with the rest as it came in: sync.js catchUp. One that comes
      // after others this page has not been told of yet is left for that: put down now, it would go by another chest's number)
      if (was && was.type === 'chest' && was.tier === a[4] && Math.abs(was.pos.x - a[0]) < 0.02 && Math.abs(was.pos.z - a[1]) < 0.02) return;
      if (m.i > w.interactables.length && K._lateW === w) return;
      pch.call(G.Props, w, a[0], a[1], a[2], a[3], a[4]); w.flushDeferred();
      if (!m.q) G.fx.smoke(V(a[0], a[2], a[1]), 8, 1, 0x8a7a50, 0.5, 1);
      if (w.interactables.length - 1 !== m.i) console.warn('coop: an event chest is at another place in the list here', w.interactables.length - 1, m.i);
    };
    // the waves stay the host's: the objective is kept for its look and the panel shows what the host says
    function tame() {
      const O = GM.objective;
      if (O && O.waves) { O.tutorial = true; }
      restAr = -1; enH = null;
    }
    // ---- what the waves show besides the panel, kept by the host (host.js): the last foes pointed at, a wave's coming, the frenzy's clock ----
    let restAr = -1, enH = null, restAt = -1, restS = null;
    // the last foes: pointed at here when the host says the fight has come to them (the host's page knows the quiet of the whole fight)
    const rs0 = E.restSet;
    E.restSet = function (anyState) {
      const O = GM.objective;
      if (!O || !O.tutorial || !O.waves) return rs0.call(E, anyState);
      if (GM.time === restAt) return restS;
      restAt = GM.time; restS = null;
      if (restAr !== GM.area || GM.areaCleared || !['combat', 'elite', 'cursed', 'vault'].includes(GM.stage)) return null;
      const left = E.restLeft();
      return (restS = left.length ? new Set(left) : null);
    };
    K.handlers.wv = function (m) {
      if (!GM.run || m.ar !== GM.area || GM.areaCleared || !GM.objective) return;
      GM.waveCue(m.k, m.w | 0, m.n | 0);
      for (const t of Array.isArray(m.tg) ? m.tg : []) GM.targetCue(!!t[0], G.U.esc(String(t[1] || '')));
      if (m.w > 1) G.buffs.emit('onWave', { wave: m.w | 0 });
    };
    // the frenzy's clock runs here from the host's last word of it (the guest's page has no waves begun to start its own: game.js updateEnrage)
    const ue = GM.updateEnrage;
    GM.updateEnrage = function (dt) {
      const E0 = GM.enrage;
      if (!enH || !enH.on || enH.ar !== GM.area || GM.areaCleared) return ue.call(GM, dt);
      E0.on = true; E0.grace = enH.g; E0.step = enH.st;
      if (K.downWait) enH.at = performance.now() - Math.max(0, E0.t - enH.t) * 1000; // (held for the one cut off: it stands still, as the host's does)
      E0.t = enH.t + (performance.now() - enH.at) / 1000;
      GM.enrageWarn();
    };
    // ---------------- areas ----------------
    const ea = GM.enterArea, sr = GM.startRun;
    GM.enterArea = function (n, kind) {
      if (!fromHost) { K.tollSay(); K.send({ t: 'gate', n, kind }); return; }
      // joining a run under way: the first area is the one the others are in
      if (K.late) { n = K.late.n; kind = K.late.kind; GM.route = (K.late.route || []).slice(0, -1); K.late = null; }
      GM.seed = seed0;
      K.clearBossObjs();
      for (const e of reps.values()) e.alive = false;
      reps.clear();
      if (P.dead) K.rise(P.pos, P.stats.maxHp * 0.5, false);
      if (G.ui.clearScreen && GM.state !== 'playing') G.ui.clearScreen();
      if (G.InvUI.isOpen()) G.InvUI.close && G.InvUI.close();
      ea.call(GM, n, kind);
      tame();
      K._engaged = false; K._areaT = performance.now();
      for (const e of E.list) if (!e.custom && !e._rep) { e.alive = false; e.remove(); e.removed = true; }
    };
    K.handlers.go = function () { if (K._inRoom) K.started(); }; // (one who has not been let into the room yet is not in this run: core.js K.holdEarly)
    // (a run under way: the host's state of it (core.js K.runState) - and, coming back after a lost line, what this player had (K.mine), its
    // save not counting the run a second time)
    K.handlers.late = function (m) {
      K.late = m; seed0 = m.seed; fromHost = true; K._pcHost = m.pc || 1; K.tollBuild(m.ws); // (toll.js)
      K._lootK = typeof m.lk === 'number' ? { a: m.n, k: m.lk } : null; // (each one's share of a foe's things here: host.js scaleFoes)
      if (m.snap) G.save.data.records.runs = Math.max(0, (G.save.data.records.runs || 0) - 1);
      try { K.started(); G.Run.set(m.diff, m.lv); G.Run._nextLegacy = !!m.of; G.Run.nextFields = m.fl || null; sr.call(GM, { id: m.diff, lv: m.lv }, 0); } finally { fromHost = false; G.Run.nextFields = null; }
      K._lateW = G.world;
      K.takeRunState(m);
      if (m.ob && GM.area === m.n) K.handlers.o(m.ob); // (the fight's panel as the host has it, before its next beat)
      // (into a fight under way, the foes perhaps at the door and at full enrage, while this page is still getting up: the moment's grace
      // of one stood up again - core.js K.rise)
      P.invulnT = 3;
      if (m.snap) {
        K.takeMine(m.snap);
        G.weapons.dirty = true; G.weapons.equip(true); G.ui.refreshWeapon(); G.ui.refreshItems();
        K.msg(m.rs ? `🔗 エリア ${m.n} の入口から再開` : '🔗 復帰　インベントリは切断前のまま');
        if (!m.rs && Array.isArray(m.snap.ad) && m.snap.ad[0] === GM.area) GM.areaDamage = +m.snap.ad[1] || 0; // (hurt here before the line was lost: no 無傷 for having been away)
        K.takeShop(m.rs ? null : m.snap.us);
        if (!m.rs) K.takeUsed(m.snap.us); else { delete GM.run.deals; delete GM.run.box; } // (the area begun again: so are the deals of an encounter, areas.js)
        if (m.snap.rp && m.snap.rp.reward) { GM.rewardPending = Object.assign({}, m.snap.rp); GM.rewardIn(1400); } // (a boon won and not chosen as the line was lost)
        if (m.snap.bd) GM.paidBack(m.snap.bd); // (one paid for likewise)
        // (down when the line was lost: down again - a reload is no way up. Up, the HP is as the host last heard it: host.js K.stampSaved)
        // (it lies where it fell - host.js K.stampSaved keeps the place - so the others find it where they saw it go down. Down in an area
        // the run has left since: up, as the next area got everyone down up, with the half of its health that gives)
        const at = m.snap.down && Array.isArray(m.snap.at) ? m.snap.at : null;
        if (m.snap.down && at && at[0] !== m.n) P.hp = P.stats.maxHp * 0.5;
        else if (m.snap.down && !P.dead) {
          if (at && at.slice(1).every(Number.isFinite)) { P.pos.set(at[1], at[2] + 0.05, at[3]); G.world.depenetrate(P.pos, P.hw, P.height); }
          P.hp = 0; P.os = 0; P.dead = true; P.deathT = 0; P.vel.set(0, 0, 0); GM.playerDied();
        }
        // (its things are of an area before this one - the others went on meanwhile, or the run is begun again at this one's entrance: come
        // into now, with what its boons do at an area's start; what counts by the area - 修羅, 砕きの祈り - is not carried over from the last)
        if (!P.dead && Array.isArray(m.snap.ad) && m.snap.ad[0] !== GM.area) G.buffs.emit('onAreaStart', {});
      }
      if (!m.rs && G.Bounty) G.Bounty.lateIn(); // (a fight come into under way: its time and its hits are not counted, js/bounty.js)
      const fp = K.fingerprint();
      K.fpOk = fp === m.fp;
      K.send({ t: 'ready' });
    };
    // what you carry (core.js K.mine) goes to the host as soon as it changes - looked at four times a second - and every 20 s besides: if your
    // line drops, you come back with what you had a moment before. (Health and the like change all through a fight and alone do not make it go)
    let svKey = '', svT = 0, svRun = null;
    // (不屈's wait and the shield run on by the second: what makes it go is one of them begun or over, and a quarter of the shield)
    const csKey = (c) => (c ? [c.grit ? 1 : 0, c.broke ? 1 : 0, c.sh === undefined ? 4 : Math.ceil(c.sh / G.Classes.shMax() * 4)] : 0);
    // (so do the waits of the skills, the grapple and the pile driver, and what is kept of them is read with the run's time since taken off -
    // core.js takeMine: what makes it go is one that ends later than was last said, begun since, or a good while sooner. By the run's clock;
    // the skills' stand still while one is down)
    let svEnd = [];
    const endsAt = (t) => P.skills.map((s) => (s && s.cd > 0 ? t + s.cd + Math.max(0, (s.maxCharges || 0) - s.charges - 1) * (s.maxCd || 0) : t)).concat(t + (P.grappleCd || 0), t + (P.pileCd || 0));
    const endsMoved = (t) => endsAt(t).some((v, i) => { const was = Math.max(t, svEnd[i] || 0); return v > was + (P.dead ? 5 : 0.5) || v < was - 3; });
    const saveMe = (force) => {
      // (down as well: a friend's kill still brings coins and things, a boon still comes. Whether one is down and the HP are the host's word on
      // each copy: host.js K.stampSaved)
      if (!GM.run || GM.run.lobby) return;
      // (a boon paid for and not picked yet: what was carried before the price stands with the host till it is, as alone - midsave.js canSave. A
      // page closed on that screen came back with the price paid and no boon)
      // (once its cards are up it goes along as paid and still to be chosen - game.js paidDue -, with all that has come in meanwhile: the
      // others fight on. One back has the same cards again)
      if (GM._boonDue > performance.now() || (GM._boonUp && GM._boonUp.run === GM.run && !GM.paidDue())) return;
      // (the same for a skill's choice with every slot full. A re-roll's three candidates, a brew's results and the skill in the peddler's box
      // are written in the book of the run, paid and still to be chosen: they go along - forge.js, areas.js owedTick)
      if (GM._swapOpen && GM._swapOpen !== 'owed' && GM.state === 'modal') return;
      // (a run of its own: what was last said of the one before is no measure of this one - it goes at once)
      if (GM.run !== svRun) { svRun = GM.run; svKey = ''; }
      const d = K.mine(), s = JSON.stringify(Object.assign({}, d, { hp: 0, os: 0, ts: 0, cs: csKey(d.cs), clk: 0, pt: 0, skillCd: 0, grappleCd: 0, pileCd: 0, mc: 0, ad: d.ad[1] > 0 ? d.ad[0] : 0, run: Object.assign({}, d.run, { playT: 0, dmgTaken: 0, dmgDealt: 0, log: 0, destroyed: 0, combo: 0, lastKillT: 0, multi: 0, multiT: 0, gateW: 0 }) }));
      const now = performance.now();
      if (!force && s === svKey && now - svT < 20000 && !endsMoved(d.pt || 0)) return;
      svKey = s; svT = now; svEnd = endsAt(d.pt || 0);
      K.send({ t: 'sv', d });
    };
    // (coins paid or got - a reroll, a purchase, a free reroll spent - go at once, at the end of what paid them: a page closed a moment
    // later still leaves them with the host. The run's coins are watched for that. Coins got - kill after kill - go at most every 0.1 s, a
    // change sooner than that waits out the rest; coins paid never wait: what was bought with them is in the same copy, and a page closed
    // within that 0.1 s would otherwise come back with the coins and without what they paid for)
    // (soonQ: '' nothing to go, 'mt' going at the end of what is under way, 'tm' waiting out the 0.1 s - a payment cuts that short)
    let soonQ = '', soonNow = false, soonT = 0, soonTm = 0;
    const soonGo = () => { clearTimeout(soonTm); soonQ = ''; soonNow = false; soonT = performance.now(); if (K.live) { try { saveMe(); } catch (e) { console.error(e); } } };
    const soon = (paid) => {
      if (!K.live) return;
      if (paid) soonNow = true;
      if (soonQ === 'mt' || (soonQ === 'tm' && !paid)) return;
      clearTimeout(soonTm); soonQ = 'mt';
      queueMicrotask(() => {
        const wait = soonNow ? 0 : 100 - (performance.now() - soonT);
        if (wait > 0) { soonQ = 'tm'; soonTm = setTimeout(soonGo, wait); } else soonGo();
      });
    };
    const watchRun = (r) => {
      const pd = r && !r.lobby && Object.getOwnPropertyDescriptor(r, 'coins');
      if (!pd || pd.get) return;
      let v = r.coins;
      Object.defineProperty(r, 'coins', { get: () => v, set: (x) => { const paid = x < v; v = x; soon(paid); }, enumerable: true, configurable: true });
    };
    // (a free first use spent - the workshop's re-roll, the shop's stock: meta.js M.useFree - moves no coins, yet is as good as a payment:
    // it goes at once too. Left to the next look, a page closed within the quarter second came back with it unspent, the piece's re-roll
    // count one short)
    if (G.Meta && G.Meta.useFree) { const uf = G.Meta.useFree; G.Meta.useFree = function () { const r = uf.apply(this, arguments); if (r) soon(true); return r; }; }
    setInterval(() => { if (K.live) { try { watchRun(GM.run); saveMe(); } catch (e) { console.error(e); } } }, 250);
    K.saveNow = () => saveMe(true); // (said as the page goes, before its goodbye: core.js pagehide)
    // (a thing taken up, set down or got out of a chest, a lantern burned: said at once as well, at the end of what is under way. The others hear
    // of it at once, and a line lost before the next look came back with the thing doubled or gone)
    K.saveSoon = () => soon(true);
    K.handlers.area = function (m) {
      seed0 = m.seed; K._pcHost = m.pc || 1; // (the area's chests: built for as many players as the host built it for)
      K.tollBuild(m.ws); // (and from the same boons: toll.js)
      K._lootK = typeof m.lk === 'number' ? { a: m.n, k: m.lk } : null; // (each one's share of a foe's things here: host.js scaleFoes)
      if (typeof m.rt === 'number' && GM.run && !GM.run.lobby && !GM.run._timeEnd) GM.run.playT = m.rt; // (the run's time is the host's: the area left closes on it, runclock.js)
      fromHost = true;
      try {
        if (!GM.run) { if (!K.live) K.started(); G.Run.set(m.diff, m.lv); G.Run._nextLegacy = !!m.of; G.Run.nextFields = m.fl || null; sr.call(GM, { id: m.diff, lv: m.lv }, 0); K.takeRid(m.ri); }
        else { G.Run.legacy = !!m.of; if (m.fl) GM.run.fields = m.fl.slice(); GM.enterArea(m.n, m.kind); } // (the host's fields: its runs pass over the fields its last game went into)
      } finally { fromHost = false; }
      if (m.ob && GM.area === m.n) K.handlers.o(m.ob); // (the host's panel from the start: its foes are counted for every player, this page's own count is not)
      const fp = K.fingerprint();
      K.fpOk = fp === m.fp;
      if (!K.fpOk) { console.error('coop: world differs from the host', fp, m.fp, K.fpInfo(), m.fi, 'area ' + m.n + ' ' + m.kind + ' here [' + K.fpKinds() + '] host [' + (m.fk || '') + ']'); K.fpMsg = `ホストと地形が一致していません（${K.fpInfo()} / ${m.fi}）。両方のページを Ctrl+F5 で再読み込みしてください`; K.msg('⚠ ' + K.fpMsg); K.fail = true; }
      if (!K.fpOk) { const s = K.fpSig(); fpMine = { n: m.n, s }; K.send({ t: 'fpq', n: m.n, h: s.map(K.fpHash).join(',') }); }
    };
    // (the things in the way one side has and the other has not, as the host found them: said on the page, where in each list and their box)
    let fpMine = null;
    K.handlers.fpd = function (m) {
      if (!fpMine || fpMine.n !== m.n || !Array.isArray(m.ho) || !Array.isArray(m.go)) return;
      const left = new Set(m.go), go = [];
      fpMine.s.forEach((s, i) => { const h = K.fpHash(s); if (left.has(h)) go.push(i + ':' + s); });
      console.error('coop: world differs, area ' + m.n + ' (host ' + m.nh + ' / guest ' + fpMine.s.length + ') host only [' + m.ho.map((r) => r[0] + ':' + r[1]).join(' ; ') + '] guest only [' + go.join(' ; ') + ']');
    };
    if (G.FoeMoves) {
      const MV = G.FoeMoves;
      MV.heard = (p, r) => !K.live || P.pos.distanceTo(p) < (r || 22);
      MV.isMe = (id) => !K.live || id === K.id;
      MV.where = (id) => { const rp = id === K.id ? P : K.players.get(id); return rp ? rp.pos : null; };
    }
    // ---------------- foes ----------------
    // (someone standing within r m of it, as the host's foe measures it: along the floor)
    const someBy = (e, r) => { const by = (p) => Math.hypot(p.x - e.pos.x, p.z - e.pos.z) <= r; if (!P.dead && by(P.pos)) return true; for (const rp of K.players.values()) if (!rp.dead && by(rp.to)) return true; return false; };
    function repUpdate(dt) {
      if (this.dying) return this.updateDeath(dt);
      if (!this.alive) return;
      const k = Math.min(1, dt * 12), n = this._n;
      const px = this.pos.x, pz = this.pos.z;
      this.pos.lerp(n.pos, k);
      this.yaw += G.U.wrapAngle(n.yaw - this.yaw) * k;
      const sp2 = Math.hypot(this.pos.x - px, this.pos.z - pz) / (dt || 1);
      this.mv = n.mv || Math.min(1, sp2 / (this.speed || 1));
      this.walk += sp2 * dt * 1.2;
      this.flinch = Math.max(0, this.flinch - dt * 3);
      this.atk = n.atk; this.wind = n.wind;
      // 反射: the host's clock eased down between its snapshots; only the host's word ends a part of it (else the shell would burst and close again)
      if (this.mirOn > 0) this.mirOn = Math.max(0.001, this.mirOn - dt); else if (this.mirWarn > 0) this.mirWarn = Math.max(0.001, this.mirWarn - dt);
      K.mirrorStatus(this, n, dt);
      this.burrowed = !!(n.fl & 1); this.untargetable = !!(n.fl & 2); this.invuln = !!(n.fl & 4);
      this.model.group.visible = !(n.fl & 64);
      // unseen, as the host has it (the mantis: enemies.js setCloak - how see-through it is, no bar, no mark of its skill). A blow of yours brings it
      // out here at once, and it stays out while the host's word on that is on its way; with nobody within 10 m of it, it is gone again the next
      // moment on the host's screen, and so on this one
      { const c = !!(n.fl & 256); if (c !== !!this.cloakOn && !(c && performance.now() - (this._ckT || -1e9) < 400 && someBy(this, 10))) { this.setCloak(c); this._ckT = 0; } }
      // whether it is in sight of you: what shows its health bar, as in solo (enemies.js works it out in the foe's own update, which a puppet does not run)
      this.losT = (this.losT || 0) - dt;
      if (this.losT <= 0) { this.losT = 0.2 + Math.random() * 0.1; this.hasLOS = !!(G.world && G.world.los(V(this.pos.x, this.pos.y + this.height * 0.7, this.pos.z), P.chestPos())); }
      // (down, to get up again: lying there as on the host, the light gathering, the bar filling - enemies.js E.riseShow)
      if (n.gu) { E.riseShow(this, dt, n.gu[0] - (performance.now() - n.guAt) / 1000, n.gu[1], n.gu[2]); this.updateHits(); return; }
      if (this.getUp) E.riseEnd(this);
      if (this._gw) { const g = this._gw, D = G.Depth; g.t += dt; if (P.dead || g.t >= 1) { if (!P.dead) D.gravSnap(this, P.chestPos()); D.gravEnd(this, g); this._gw = null; } else D.gravFrame(this, g); }
      this.animate(dt);
      if (G.FoeMoves) G.FoeMoves.lasting(this, dt); // (what its attack goes on showing: a stream of fire, a ray, the dust behind it)
      this.updateHits();
    }
    // The host's statuses are what a foe really has: they are shown from its snapshots (and tick there). A status you put on it yourself shows at once and is
    // sent to the host (C.status / C.stun below); nothing ticks damage here, so one burn is never counted twice.
    const SB = ['burn', 'poison', 'bleed', 'frozen', 'frost', 'shock', 'stun', 'slow', 'root', 'fear', 'mark', 'brittle', 'elSlow', 'leak', 'vuln', 'shellSlow', 'bane', 'swirlDn', 'net', 'bslow'], ICE_BIT = 1 << SB.indexOf('frozen');
    K.mirrorStatus = function (e, n, dt) {
      // (spent: its poison went at one blow here a moment ago, which the host's word does not know of yet; broke: the ice on it was shattered here)
      e.luredT = n.sb & (1 << SB.length) ? GM.time + 0.5 : 0; // (a decoy has it: combat.js C.luredBy)
      const s = e.st, mine = e._ssT > performance.now() - 600, spent = e._psT > performance.now() - 700, broke = e._brT > performance.now() - 700;
      // (thawed: the host had it frozen and has it no longer - another's blow shattered the ice you put on it: gone at once here as well. Noted
      // as the word comes in: two of them in one slow frame, and the ice in between would never have been seen)
      const thawed = !!n.thaw; n.thaw = false;
      SB.forEach((k, i) => {
        if (n.sb & (1 << i) && !(spent && k === 'poison') && !(broke && k === 'frozen')) s[k] = Math.max(s[k] || 0, 0.5);
        else if ((!mine || (thawed && k === 'frozen')) && s[k] > 0) s[k] = 0;
        else if (s[k] > 0) s[k] -= dt;
      });
      if (n.sx) { if (!spent) s.poisonStacks = n.sx[0]; s.frostStacks = n.sx[1]; s.burnLv = n.sx[2]; s.markMul = n.sx[3] || s.markMul; s.shockLv = 1; s.swirlEl = n.sx[4] || 0; }
      // (as they stand by the host's word: what differs from this when one is sent is what this player put on - sendStatus)
      const q = e._stSeen || (e._stSeen = {}); for (const k of SS) q[k] = s[k];
      // the particles of each (the damage that goes with them is the host's)
      const c = e.centerPos(), R = Math.random;
      if (s.burn > 0 && R() < dt * 14) G.fx.flameLick(e.pos.x + U.rand(-0.3, 0.3), e.pos.y + e.height * U.rand(0.2, 0.8), e.pos.z + U.rand(-0.3, 0.3), 0.8);
      if (s.poison > 0 && R() < dt * 5) G.fx.norm.spawn(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z, U.rand(-0.3, 0.3), -0.5, U.rand(-0.3, 0.3), 0.8, 0.12, 0.3, 0.4, 0.8, 0.1, 0.7, 0, 0);
      if (s.shock > 0 && R() < dt * 8) G.fx.sparks(c, null, 2, 0xfff0a0, 3);
    };
    const U = G.U;
    K.handlers.es = function (m) {
      for (const a of m.a) {
        const [id, did, lvl, x, y, z, yaw, hp, mx, sh, msh, el, sc, name, fl] = a;
        const def = G.ENEMY_BY_ID[did]; if (!def || reps.has(id)) continue;
        if (K._miss) delete K._miss[id];
        spawning = true;
        let e;
        const n0 = E.list.length;
        try { e = E.spawn(def, lvl, V(x, y, z), { elite: !!el, scale: sc, noSplit: true, noReward: !!(fl & 1), noLoot: !!(fl & 2), kit: fl >> 7 & 3 }); } finally { spawning = false; }
        // (a kind that brings another with it as it comes - the ghouls' packs, fieldfoes.js: the host's one comes down the wire as a foe of its
        // own; one made here with this one was the guest's alone, never told of, and it hunted the guest for good)
        for (let i = E.list.length - 1; i >= n0; i--) { const o = E.list[i]; if (o !== e && !o._rep && !o.custom) { o.alive = false; o.remove(); o.removed = true; } }
        // (thrown by you outside a blow - 鉄鎖, a kick, a pull: the real one is thrown with it. A blow's own throw goes up with the blow)
        { const kb0 = e.knockback; e.knockback = function (d, f) { kb0.call(this, d, f); if (K.live && !net && d && f > 0 && this.alive && !(blow && blow.e === this)) pushHit(this, 0, 0, [r2(d.x), r2(d.z), r2(f)], 0); }; }
        e._rep = true; e._nid = id; e.yaw = yaw; e.hp = hp; e.maxHp = mx; e.shield = sh; e.maxShield = msh;
        e.bossSpawn = !!(fl & 4); e.cursed = !!(fl & 8); e.champion = !!(fl & 16); e.marked = !!(fl & 32); e.graveSpawn = !!(fl & 64); if (e.graveSpawn) e.ignoreCount = true; // (as on the host: outside the area's count, game.js spawnEnemy)
        if (name !== def.name) e.def = Object.assign({}, e.def, { name });
        e.revived = true; e.eliteMod = null; e.split = false; e.state = 'chase';
        // (the puff it comes out in is the host's, and comes with its effects: fxsync.js; _ckT: when a blow of yours last brought it out)
        if (e.cloaked) { const sc = e.setCloak; e.setCloak = function (on) { if (!on && this.cloakOn) this._ckT = performance.now(); sc.call(this, on, true); }; }
        if (e.cursed && e.makeCurseRing) e.makeCurseRing(0x9a30ff);
        if (e.champion && e.makeCurseRing) e.makeCurseRing(0xff3018);
        if (e.marked && e.markTarget) e.markTarget(e.champion);
        if (a[15] && e.makeCurseRing) e.makeCurseRing(a[15]);
        if (a[16]) e.mutView = a[16].split(','); // (on the bar, and in what your own blows do to it, combat.js C.mutHas: what the mutations do themselves is the host's)
        // (the skill it uses: its mark over it, its name on the bar, the stone it drops; a foe of the shrine of trial: not the area's)
        if (a[17] && G.FoeSkill) G.FoeSkill.mark(e, a[17]);
        if (a[18]) { e.ordeal = true; e.ignoreCount = true; }
        if (a[19]) e.pileRes = a[19]; // (its mark on the bar, and what your own pile driver does to it)
        e._n = { pos: V(x, y, z), yaw, atk: 0, wind: 0, mv: 0, fl: 0 };
        e.update = repUpdate;
        e.model.inner.position.y = 0; e.model.group.scale.setScalar(1);
        reps.set(id, e);
      }
    };
    // a guardian of the elite hunt wakes on the host: it rises here too (hunt.js H.rise)
    // (its roar and rumble are the host's, heard here through fxsync.js: not given twice)
    const hwRise = (b) => { const S = G.sfx, m = S.monster, r = S.rumble; S.monster = S.rumble = () => {}; try { G.Hunt.rise(b); } finally { S.monster = m; S.rumble = r; } };
    // (a guardian of the hunt held still on the host: its bar shows it here for as long)
    K.handlers.hh = function (m) {
      const b = BS.at(m.bi), p = b && !b.dead && b.hu && (b.main || b.parts[0]); if (p && p.st) p.st[m.ice ? 'frozen' : 'stun'] = Math.max(p.st[m.ice ? 'frozen' : 'stun'] || 0, +m.s || 0);
      for (const [x, z] of m.g || []) for (const o of FX.teleAll()) if (o.active && Math.hypot(o.m.position.x - x, o.m.position.z - z) < 0.3) FX.endTelegraph(o);
    };
    K.handlers.hw = function (m) { const b = BS.at(m.bi); if (b && !b.dead && b.hu && G.Hunt) { b.hu.awake = true; hwRise(b); } };
    K.handlers.s = function (m) {
      const now = performance.now();
      for (const a of m.e) {
        const e = reps.get(a[0]);
        // a foe the host still has and this side lost: ask for it again
        if (!e || !e.alive) { (K._miss = K._miss || {})[a[0]] = (K._miss[a[0]] || 0) + 1; if (K._miss[a[0]] === 30) K.send({ t: 'need', id: a[0] }); if (e && !e.alive) reps.delete(a[0]); continue; }
        const n = e._n; n.pos.set(a[1], a[2], a[3]); n.yaw = a[4]; n.fl = a[7]; n.atk = a[8]; n.wind = a[9]; n.mv = a[10]; { const b = a[11] | 0; if (n.sb & ~b & ICE_BIT) n.thaw = true; n.sb = b; } n.sx = a[12];
        // the element on it (yours shows at once and is sent up; the host's word wins otherwise)
        if (!e.auFix && !(e._auT > now - 500)) e.au = a[13] ? { el: G.Elem.of(a[13]), t: GM.time + (a[14] || 0) } : null;
        e._elFrozen = !!(a[7] & 128) && !(e._brT > now - 700); if (a[15]) e.st.brittleK = a[15];
        K.applyDD(e, a[16]); // (防御ダウン: the cracked shield on its bar, and what your own blows are worked out with)
        K.applyNails(e, a[17]);
        if (G.FoeMoves) G.FoeMoves.fromRow(e, a[20]); // (the move it is making, what strengthens it: foemoves.js)
        K.applyHold(e, a[21]);
        n.gu = a[19] || 0; n.guAt = now; // (down, to get up again: enemies.js E.riseShow)
        { const mw = a[18] || 0; if (mw >= 10) { e.mirOn = Math.max(0.001, mw - 10); e.mirWarn = 0; } else { e.mirOn = 0; e.mirWarn = mw; } } // (反射: host.js mirRow)
        // your own last hits are ahead of what the host has seen yet
        if (!(e._hitT > now - 400)) { if (a[5] < e.hp - 0.5) { e.lastHitT = GM.time; e.flinch = Math.min(1, e.flinch + 0.2); } e.hp = a[5]; e.shield = a[6]; }
      }
    };
    K.handlers.ed = function (m) {
      const e = reps.get(m.id); if (!e) return;
      reps.delete(m.id);
      if (!e.alive) return;
      if (m.r) { e.alive = false; e.remove(); return; }
      if (e.cloakOn) e.setCloak(false); // (the blow that felled it brought it out: its body lies there to be seen)
      e.hp = 0; net = true;
      // how it died on the host: swept away by the clear (no body, no reward, none of its death's doings), worth nothing, or leaving no body to search
      if (m.nr) e.noReward = true;
      if (m.nb) e.noLoot = true;
      try {
        if (m.c) ke.call(C, e, { src: 'clear', proc: true }, 0);
        else if (m.k === K.id) ke.call(C, e, e._pk ? Object.assign({}, e._pk, { rk: e._pkK }) : { src: 'bullet' }, 0); // (rk: what it was, as the hit knew it)
        else K.quietKill(e, { src: 'bullet' });
      } finally { net = false; }
    };
    // ---------------- your hits ----------------
    const dm = C.damageEnemy, ke = C.killEnemy, st0 = C.status, stun0 = C.stunIn;
    K.quietKill = K.makeQuietKill(ke);
    const remoteOf = (e) => e && (e._rep || (e.boss && e._nid));
    // ---- a field's own guardian (fboss_*.js), or one of the elite hunt (hunt.js), built here as a copy
    // How hard a blow lands on it hangs on what it is at (stunned, its spade stuck, its shield up ...), and some of them count the blows on a place: both
    // are the host's to know. The host says what a blow of yours is multiplied by now, place by place ('b' mu), and the numbers here are worked
    // out with that; what goes up is the blow without it, and where it struck, and the host puts its own dmgMul on it once and counts it (host.js blowOf).
    // the blow being worked out: e who it is on, hp / sh what others it set off before it was done have taken off that one, m what it was
    // multiplied by here, w where it struck and its element
    let blow = null;
    function fixedCopy(b) {
      b._fx = true;
      K.mulKeys(b).forEach(([p, t], i) => { (p._muI = p._muI || {})[t] = i; });
      for (const p of b.parts) {
        // (a part that keeps its health through an accessor of its own - an arm, the tongue, a bushing - has a plain number here, the host's:
        // what a blow on it does besides is the host's to do, and the host's word on it is written back as on any other part)
        for (const k of ['hp', 'maxHp']) { const d = Object.getOwnPropertyDescriptor(p, k); if (d && d.get && d.configurable) Object.defineProperty(p, k, { configurable: true, enumerable: true, writable: true, value: p[k] }); }
        const mul = p.dmgMul, I = p._muI || {}; if (!mul && !p.struck) continue;
        p.struck = null;
        p.dmgMul = (info, ctx) => {
          const own = mul ? mul.call(p, info, ctx) : 1, i = I[(info && info.part) || 'body'], m = (b._mu && b._mu[i === undefined ? I.body : i]) || own || 1;
          if (blow && blow.e === p) { blow.m = m; blow.w = placeOf(p, info); }
          return m;
        };
      }
    }
    function placeOf(p, info) {
      const el = G.Elem.idx(G.Elem.hitEl(info, info.src || 'bullet')); let at = -1, bd = Infinity;
      if (info.part && info.part !== 'body') p.hitW.forEach((h, i) => { if (h.part !== info.part) return; const d = info.pos ? h.w.distanceTo(info.pos) : i; if (d < bd) { bd = d; at = i; } });
      return at < 0 && !el ? 1 : [at, el];
    }
    C.damageEnemy = function (e, amount, info) {
      if (!remoteOf(e)) return dm.call(C, e, amount, info);
      const h0 = e.hp, s0 = e.shield || 0, n0 = (e.st && e.st.nails) || 0;
      // (a blow can set off another before it is done - a second cut, a reaction, a boon's burst - on the same foe, or on another part of the
      // same guardian. Each goes up on its own, so what it took is not this one's as well: it was counted twice)
      const up = blow, uh = up ? up.e.hp : 0, us = up ? up.e.shield || 0 : 0, bl = blow = { e, hp: 0, sh: 0, m: 1, w: 0 };
      let r; try { r = dm.call(C, e, amount, info); } finally { blow = up; }
      const dh = (h0 - e.hp - bl.hp) / bl.m, ds = s0 - (e.shield || 0) - bl.sh;
      // (a nail it left in the foe: the host keeps the one count of them; shown here at once, and the host's word taken back after)
      const nl = Math.max(0, ((e.st && e.st.nails) || 0) - n0);
      if (nl) e._nlT = performance.now();
      // a blow that throws the foe back must throw the real one
      let kn = 0;
      if (info && info.knock && !e.boss) { const d = info.dir || e.pos.clone().sub(P.pos).setY(0).normalize(); kn = [r2(d.x), r2(d.z), r2(info.knock)]; if (info.slam > 0) kn.push(r2(info.slam)); } // (4th: 爆風 of the 擲弾兵, the host watches the foe for a wall: combat.js slamWatch)
      // (what it was hit by goes up too: a foe the host owns turns to look where the blow came from, as in solo E.onDamaged; a proc does not)
      const hs = info && info.proc ? 0 : (info && info.src) || 'bullet';
      if (dh > 0 || ds > 0) { e._hitT = performance.now(); e._pk = info || e._pk; e._pkK = G.RunLog.key(info || {}, 'bullet'); pushHit(e, dh, ds, kn, hs, nl, bl.w, info && info.head && G.FoeMoves && G.FoeMoves.gathers(e) ? 1 : 0); }
      if (hs === 'bullet' && e.mirOn > 0 && (dh > 0 || ds > 0) && G.Depth && G.Depth.mirHit) G.Depth.mirHit(e); // (反射: the shell flares at once; whether it bounces is the host's word, 'mrf')
      // (the real kill is the host's: until its word comes the foe stands at 1)
      if (e.hp <= 0 && e.alive) e.hp = 1;
      if (up) { up.hp += uh - up.e.hp; up.sh += us - (up.e.shield || 0); }
      return r;
    };
    // what of the damage the host worked out was yours (your burning and poison ticking there, a foe you threw into a wall): host.js K.owe
    K.handlers.dcr = function (m, from) { if (from !== 0 || !K.live || !GM.run || GM.run.lobby || !(m.a > 0)) return; GM.run.dmgDealt = (GM.run.dmgDealt || 0) + m.a; if (m.b && typeof m.b === 'object') for (const k in m.b) if (+m.b[k] > 0) G.RunLog.add(k, +m.b[k]); }; // (b: by what it was - runlog.js)
    function pushHit(e, dh, ds, kn, hs, nl, w, hd) { const a = [e._nid, r2(Math.max(0, dh)), r2(Math.max(0, ds)), kn || 0, hs || 0]; if (nl || w || hd) a.push(nl || 0); if (w || hd) a.push(w || 0); if (hd) a.push(1); hits.push(a); }
    // 数珠つなぎ and 引き波 of your own (skillfull_c.js): the host's foes are chained, and carried, by the host
    if (G.abilities.fullC) { G.abilities.fullC.onNetTie = (a) => K.send({ t: 'lnk', a }); G.abilities.fullC.onNetEbb = (n, o, d) => K.send({ t: 'udt', n, o: [r2(o.x), r2(o.y), r2(o.z)], d: [+d.x.toFixed(3), +d.z.toFixed(3)] }); }
    // the host's count of the nails in a foe (or in a guardian's parts), unless you have just put one in yourself and its word has not caught up
    K.applyNails = function (e, n) { if (!e || !e.st || e._nlT > performance.now() - 600) return; e.st.nails = n | 0; e.st.nailT = n ? 8 : 0; };
    // 防御ダウン (combat.js C.defDown / C.defStack) you put on a foe: worked out here with your build (総崩れ's x1.5 included), shown at once, and sent
    // to the host as the share and time it came to, where it is merged in as it is (raw). The host's whole map of it comes back with each snapshot.
    const dd0 = C.defDown, dst0 = C.defStack, ddOut = new Map();
    const noteDD = (e, id) => {
      if (!remoteOf(e)) return;
      const h = C.defHolder(e), c = h && h.defDown && h.defDown[id]; if (!c) return;
      (h._ddMine || (h._ddMine = {}))[id] = performance.now();
      ddOut.set(e._nid + '|' + id, [e._nid, id, +c.v.toFixed(3), +c.t.toFixed(2)]);
    };
    C.defDown = function (e, id, v, t, o) { const r = dd0.call(C, e, id, v, t, o); noteDD(e, id); return r; };
    C.defStack = function (e, id, step, max, t) { const r = dst0.call(C, e, id, step, max, t); noteDD(e, id); return r; };
    // the host's 防御ダウン on a foe (or the guardian), by source: taken as it is, except a source you have just put on yourself and the host has not echoed yet
    K.applyDD = function (h, list) {
      if (!h) return;
      const now = performance.now(), m = h.defDown, mine = h._ddMine;
      let out = null;
      if (m && mine) for (const id in m) if (mine[id] > now - 500 && m[id].t > 0) (out || (out = {}))[id] = m[id];
      if (list) for (const [id, v, t] of list) { const c = out && out[id]; (out || (out = {}))[id] = c ? { v: Math.max(c.v, v), t: Math.max(c.t, t) } : { v, t }; }
      h.defDown = out;
    };
    C.killEnemy = function (e, info, ov) {
      if (!net && remoteOf(e) && !(info && info.src === 'clear')) return; // (health is read back by C.damageEnemy above, after this: clamping it here would swallow the blow that kills)
      return ke.call(C, e, info, ov);
    };
    // a status you put on a foe is worked out here with your build, then handed to the host in full (it ticks the damage there)
    const SS = ['burn', 'burnPow', 'burnLv', 'burnDps', 'burnK', 'burnWR', 'burnWN', 'swirlDn', 'swirlEl', 'poison', 'poisonPow', 'poisonStacks', 'frost', 'frostStacks', 'frozen', 'shock', 'shockLv', 'stun', 'slow', 'root', 'fear', 'mark', 'markMul', 'brittle', 'brittleK', 'elSlow', 'leak', 'leakK', 'vuln', 'shellSlow', 'shellSlowK', 'bane', 'net', 'bslow'];
    const ssOut = new Map();
    // Only the kinds that changed go up. The rest are the host's own, shown here with half a second kept on each (mirrorStatus): sent back with
    // every tick of a fire, they were put on anew each time, and a stun or a fright on a foe that was kept burning never ran out.
    const SG = [['burn', 'burnPow', 'burnLv', 'burnDps', 'burnK', 'burnWR', 'burnWN'], ['swirlDn', 'swirlEl'], ['poison', 'poisonPow', 'poisonStacks'], ['frost', 'frostStacks'], ['frozen'], ['shock', 'shockLv'], ['stun'], ['slow'], ['root'], ['fear'], ['mark', 'markMul'], ['brittle', 'brittleK'], ['elSlow'], ['leak', 'leakK'], ['vuln'], ['shellSlow', 'shellSlowK'], ['bane'], ['net'], ['bslow']];
    const sendStatus = (e) => {
      const q = e._stSeen || {}, o = ssOut.get(e._nid) || {}; let any = false;
      for (const g of SG) { if (g[0] === 'stun' ? !(e.st.stun > Math.max(q.stun || 0, stunSeen(e)) + 0.02) : g[0] === 'frozen' ? !(e.st.frozen > (q.frozen || 0) + 0.02) : !g.some((k) => e.st[k] !== q[k])) continue; for (const k of g) if (e.st[k]) { o[k] = e.st[k] === true ? 1 : +(+e.st[k]).toFixed(2); any = true; } }
      if (!any) return;
      e._ssT = performance.now(); ssOut.set(e._nid, o);
    };
    // (a poison spent at one blow - 毒抜き all of it, 毒爆 its stacks - goes up as such: left to the host's own count, the same poison was spent
    // again and again)
    const psOut = new Map();
    const poisonSpent = (e, all) => {
      const o = ssOut.get(e._nid); if (o) { delete o.poisonStacks; if (all) { delete o.poison; delete o.poisonPow; } }
      e._psT = performance.now(); psOut.set(e._nid, all || psOut.get(e._nid) ? 1 : 0);
    };
    C.status = function (e, kind, stacks) {
      const r = st0.call(C, e, kind, stacks);
      if (remoteOf(e)) { if (kind === 'poison' && e.st.poison > 0 && !(e.st.poisonStacks > 0)) poisonSpent(e, false); sendStatus(e); }
      return r;
    };
    const bp0 = C.burstPoison;
    C.burstPoison = function (e) {
      const had = remoteOf(e) && e.st.poison > 0 && e.st.poisonStacks > 0, r = bp0.call(C, e);
      if (had) poisonSpent(e, true);
      return r;
    };
    // A stun goes up as how long it was meant to be ('sn'), not as what is left of it here: how used to stuns the foe is, is the host's count, one for
    // all the players (host.js holdRow), and the host works out by it how long this one holds. Here it is shown at once by the count as last heard
    const snOut = new Map();
    const stunSeen = (e) => Math.max(0, (e._snV || 0) - (GM.time - (e._snT || 0)));
    C.stunIn = function (e, d) {
      if (!remoteOf(e)) return stun0.call(C, e, d);
      sendStatus(e); // (what was written on it by hand just before goes up as it is)
      stun0.call(C, e, d);
      e._snV = e.st.stun || 0; e._snT = GM.time; e._ssT = e._srT = performance.now();
      const L = snOut.get(e._nid); if (L) L.push(r2(d)); else snOut.set(e._nid, [r2(d)]);
    };
    // (a freeze goes up with the other statuses, as long as it was meant to be: the host takes it or not by its own count, element.js EL.freezeIn)
    const frz0 = G.Elem.freezeIn;
    G.Elem.freezeIn = function (e, t) { const r = frz0.call(G.Elem, e, t); if (r && remoteOf(e)) e._frT = performance.now(); return r; };
    // the host's counts (host.js holdRow). For a moment after one of your own the larger of the two holds: the host has not heard of yours yet
    K.applyHold = function (e, a) {
      if (!e || !e.st) return;
      const t = GM.time, r = a ? a[0] : 0, l = a ? a[1] : 0, f = a && a[2] > 0 ? t + a[2] : 0, was = e.freezeImmuneUntil || 0;
      if (e.boss) { e._snV = e.st.stun || 0; e._snT = t; (e._stSeen || (e._stSeen = {})).frozen = e.st.frozen || 0; }
      // (left as it is while the two are all but the same)
      if (e._frT > performance.now() - 600 ? f > was + 0.3 : Math.abs(f - was) > 0.3) e.freezeImmuneUntil = f;
      if (e._srT > performance.now() - 600) {
        if (l > 0) e.stunImmuneUntil = Math.max(e.stunImmuneUntil || 0, t + l);
        if (r > Math.max(0, (e.stunRes || 0) - (t - (e.stunResT ?? t)) * 0.2)) { e.stunRes = r; e.stunResT = t; }
        return;
      }
      e.stunRes = r; e.stunResT = t; e.stunImmuneUntil = l > 0 ? t + l : 0;
    };
    // the element you leave on a foe (or spend in a reaction) goes up as it is; a reaction's lasting effects go up with the statuses
    const axOut = new Map();
    G.Elem.onNetAura = function (e) { if (!remoteOf(e)) return; e._auT = performance.now(); axOut.set(e._nid, [e._nid, e.auFix ? 0 : G.Elem.idx(G.Elem.auraOf(e)), +G.Elem.auraLeft(e).toFixed(2), (e.au && e.au.slow) || 0]); };
    // a foe thrown up, and one dragged along by the hook (鷹の爪): done to the real one as well
    C.onToss = (e, vy) => { if (K.live && remoteOf(e) && !e.boss) K.send({ t: 'tsu', a: [e._nid, r2(vy)] }); };
    // (g, v: how near a chain draws it in and how fast, combat.js C.reel; none: the hook's own way)
    C.onReel = (e, g, v) => { if (K.live && remoteOf(e) && !e.boss) K.send(g ? { t: 'rel', n: e._nid, g: r2(g), v: r2(v) } : { t: 'rel', n: e._nid }); };
    G.Elem.onNetStatus = function (e) { if (remoteOf(e)) sendStatus(e); };
    // (せり上がり・水柱・氷河期・引きずり込み: what a foe is to be moved by is done on the host, skillfull_b.js. Not in a bout: the rival is moved
    // from your own page - to the host, whose rival you may be, it would be you that is meant)
    if (G.abilities.fullB) G.abilities.fullB.toHost = (m) => { if (!K.live || K.role !== 'guest' || K.boutOn()) return false; K.send({ t: 'skb', k: m.k, a: m.a, v: m.v }); return true; };
    if (G.abilities.fullA) G.abilities.fullA.onNetHaul = (e, f, l) => { if (e._rep) K.send({ t: 'skw', n: e._nid, d: [+f.x.toFixed(3), +f.z.toFixed(3)], l: +l.toFixed(2) }); }; // (串刺し: the host carries it)
    const xsOut = [];
    // (el: an element whose status stops, or 'frozen': the ice on it shattered)
    G.Elem.onNetStop = function (e, el) { if (!remoteOf(e)) return; xsOut.push([e._nid, el]); if (el === 'frozen') e._brT = performance.now(); };
    // (what of your build the burning and poison you put on count with where they tick, on the host: your 防御無視, 熱で緩む鎧, 総崩れ, poison and
    // damage-over-time boons - host.js C.defK)
    const dotBuild = () => [+(P.stats.defIgnore || 0).toFixed(3), P.has('el_heatarmor') ? 1 : 0, P.has('o_collapse') ? 1 : 0, +(P.stats.poisonDmg || 0).toFixed(3), +(P.stats.dotDmg || 0).toFixed(3)];
    K.flushStatus = function () { if (psOut.size) { K.send({ t: 'ps', a: [...psOut] }); psOut.clear(); } if (ssOut.size) { K.send({ t: 'ss', a: [...ssOut], b: dotBuild() }); ssOut.clear(); } if (snOut.size) { K.send({ t: 'sn', a: [...snOut] }); snOut.clear(); } if (axOut.size) { K.send({ t: 'ax', a: [...axOut.values()] }); axOut.clear(); } if (xsOut.length) { K.send({ t: 'xs', a: xsOut.splice(0) }); } };
    // ---------------- what comes down the wire and hurts ----------------
    // (the foe that struck: this page's copy of it, or where it stood when there is none - a guardian's part, one not seen yet)
    const striker = (ai, n) => {
      if (!Array.isArray(ai)) return undefined;
      const e = ai[0] >= 0 ? reps.get(ai[0]) : null;
      if (e && e.alive) return e;
      return { pos: V(+ai[1] || 0, P.pos.y, +ai[2] || 0), radius: +ai[3] || 0.5, def: { name: n || '' }, isEnemy: true, alive: false };
    };
    // (j: a shock over the floor, jumped by whose feet are higher than that. The host struck where it last heard you were: over it on your own page
    // as it gets there, or on your way up, you have jumped it - and are neither thrown nor slowed by it, the kick and the pfx that come after)
    let hopped = false;
    K.handlers.dmg = function (m) {
      if (!Number.isFinite(+m.a) || !(+m.a >= 0)) return;
      hopped = Number.isFinite(m.j) && !P.grounded && (P.pos.y > m.j || P.vel.y > 2); if (hopped) return;
      const d = C.damagePlayer(+m.a, { src: m.s, elem: m.e, el: m.l || undefined, fixed: !!m.f, pos: K.v3(m.p), attacker: striker(m.ai, m.n), blW: m.w || m.n, blA: m.k, tl: m.tl });
      // (how much of a blow this one's armour lets through, said when it changes: what a foe that drinks its blood takes from it on the host - host.js.
      // More than the blow itself when the frenzy and a weakness add to it: x2.5 and a grenadier's x1.2 close by go past 3)
      if (d > 0 && m.a > 0) { const r = Math.round(Math.min(5, d / m.a) * 20) / 20; if (r !== K._tk) { K._tk = r; K.send({ t: 'tk', r }); } }
    };
    // 反射: your round struck a shut shell on the host's clock (host.js mirrorGuest): the bounce, as solo takes it (depth.js D.mirBack)
    K.handlers.mrf = function (m) {
      const D = G.Depth;
      if (!(+m.a > 0) || P.dead || !D || !D.mirBack) return;
      const e = reps.get(m.n), c = K.v3(m.p) || (e && e.alive ? e.centerPos() : null); if (!c) return;
      if (!P.mirTip) { P.mirTip = true; D.mirTipShow(); }
      D.mirBack(e && e.alive ? e : striker([m.n, c.x, c.z, 0.5], ''), +m.a, c);
    };
    K.handlers.gvw = function (m) { const e = reps.get(m.n), D = G.Depth; if (e && e.alive && D && !P.dead) e._gw = D.gravShow(e); }; // (a gravity pull's warning, depth.js; the pull itself comes as pfx)
    // (q: its number, said back with one's own place - core.js sendSelf - so that the host knows it is in it: host.js countFx)
    K.handlers.kick = function (m) { if (m.q) K._fxq = m.q; if (m.j !== undefined && hopped) return; P.vel.x += m.v[0]; P.vel.y += m.v[1]; P.vel.z += m.v[2]; };
    // what a foe did to you besides the damage: grabs, pulls, slows, being thrown off a grapple
    K.handlers.pfx = function (m) {
      const o = m.o; if (m.q) K._fxq = m.q;
      for (const k of ['dragT', 'pullT', 'pullSpd', 'gravFreeAt', 'mirTip', 'joltT', 'joltDmg', 'faBlind', 'faCageT', 'faCageX', 'faCageZ', 'faCageR']) if (k in o) P[k] = o[k];
      if ('invulnT' in o) P.invulnT = Math.max(P.invulnT || 0, o.invulnT || 0);
      if (o.slow && !(m.j !== undefined && hopped)) { const was = P.st.slow > 0 ? P.st.slowLv || 1 : 1; P.st.slow = Math.max(P.st.slow || 0, o.slow); P.st.slowLv = Math.max(was, Math.min(3, o.slowLv || 1)); }
      if (o.shock) P.st.shock = Math.max(P.st.shock || 0, o.shock * G.combat.cleanseK());
      if (o.gr) P.grapple.state = 'none';
      if (o.pile) P.pileState = null;
      if (o.pd) P.pullDir = V(...o.pd);
      if (o.pullT > 0 && !P.pullDir) P.pullT = 0;
      if (o.dp && !(BS.active && BS.active.holes && BS.active.holes.length)) P.carry(V(...o.dp));
    };
    const wrapNet = (fn) => { net = true; try { fn(); } finally { net = false; } };
    K.handlers.pj = function (m) { const o = K.unplain(m.o); if (!o.pos || !o.vel) return; if (o.explode) o.info = { pjx: 1, elem: o.xel }; if (o.lands) E.landing(o); wrapNet(() => C.spawnProjectile(o)); };
    K.handlers.zn = function (m) { const [p, r, dur, kind, dps] = m.a; wrapNet(() => C.zone(V(...p), r, dur, kind, dps, K.unplain(m.o))); };
    K.handlers.bm = function (m) {
      const [p, r, dmg] = m.a, o = K.unplain(m.o);
      if (m.h) wrapNet(() => C.explode(V(...p), r, dmg, o));
      else { const q = V(...p); G.fx.explosion(q, r, o.color || 0xff9a40); G.sfx.explosion(q, r / 4); }
    };
    // (f: a foe's or a guardian's - it fills on their clock here too, fx.js foeClk)
    const teleGot = (m, o) => { if (o) o.foe = !!m.f; K.teleIn(m.n, o); };
    K.handlers.tg = function (m) { const [p, r, dur, col, fan, clip] = m.a; teleGot(m, FX.telegraph(V(...p), r, dur, col, fan || undefined, clip)); };
    K.handlers.tl = function (m) { const [a, b, w, dur, col, clip] = m.a; teleGot(m, FX.teleLine(V(...a), V(...b), w, dur, col, clip)); };
    // ---------------- the state of the area ----------------
    K.handlers.o = function (m) {
      const O = GM.objective; if (!O || O.kind === 'trial') return;
      if (m.rs !== undefined) restAr = m.rs ? GM.area : -1;
      if (Array.isArray(m.sv) && O.kind === 'survive') survWord(O, m.sv);
      if (GM.bossEngaged) return;
      // (a ritual keeps its own lines and gauge: they are read off the altars, which follow the host's below, every frame)
      if (!(m.al && O.altars)) {
        O.text = () => m.x; O.sub = m.s ? () => m.s : null; if (m.ic) O.icon = m.ic;
        O.segs = m.sg ? () => m.sg : null; if (m.p !== null && m.p !== undefined) O.progress = () => m.p;
      }
      // the ritual circles: the host's gauge and how fast it was going, which guestRitual runs on from between its words
      // (the first word of this fight this page hears - come in late, or the page loaded again - finds what was done before it came: taken
      // quietly, no bell nor line for each)
      if (m.al && O.altars) {
        const now = performance.now(), quiet = !O._alHeard; O._alHeard = true;
        m.al.forEach(([p, done], i) => {
          const a = O.altars[i]; if (!a) return;
          if (done) { altarFinished(a, quiet); return; }
          // (its pace by the wall's clock, evened over two words: a word's way is a little longer or shorter each time)
          if (a._ht !== undefined && now > a._ht + 50) { const r = U.clamp((p - a._hp) / ((now - a._ht) / 1000), -0.2, 0.5); a._hr = a._hr === undefined || Math.sign(r) !== Math.sign(a._hr) ? r : a._hr * 0.5 + r * 0.5; }
          a._hp = p; a._ht = now;
          a.lock = Math.max(a.lock || 0, Math.floor(p * 3 + 1e-6) / 3); // (the host's held third: the gauge never falls below it)
          if (Math.abs(a.p - p) > 0.3) { a.p = p; a._cue = a.lock; } // (far off, as on coming in: taken at once)
        });
        // every altar done by the host's word: the rite is over, as the host's own frame clears it (game.js updateObjective) - the word of the
        // clear that follows changes nothing then. One lost, or thrown away, used to leave this page with the rite never ending
        // (quiet: done before this page heard anything - a late clear, not paid again, as K.handlers.clear's late)
        if (!GM.areaCleared && O.altars.length && O.altars.every((a) => a.done) && GM.run) GM.clearArea({ boss: false, noPay: quiet });
      }
    };
    // ---------------- a survival fight's clock, seen from here ----------------
    // The host keeps it (game.js: O.t runs to O.dur, then the area clears; host.js objSnap sv, a word each beat of 0.4 s, with the pace its
    // clock has been going against the wall's - slower when its frames come slowly). A word is taken as said half the way's time ago (the
    // host's last measured round trip, at most 0.15 s: on a page whose frames come slowly the round trip counts its frames' waits too).
    // Between words the host's clock is carried on from its last word by the wall's clock at the host's pace, no further than 1.2 s past
    // it (a host that has stopped - paused, its page put away - holds the clock here too). That is the clock shown (survclock.js, with its
    // ticks) - not this page's own game time, which runs slow while its frames do - only never set back by a little (a word a hair behind
    // what is shown: it waits for the host's to catch up, the seconds do not jump back and forth).
    // The first word of a fight is not shown: the one that comes with the area (its build, or a page coming in mid-fight) was taken
    // before the area was built here, seconds ago perhaps. The clock is shown from the next word, a beat later, taken at once.
    // Only the host's word of the clear ends it.
    function survWord(O, sv) {
      const dur = +sv[1], hp = K.players.get(0), t = +sv[0] + Math.min(0.15, ((hp && hp.rtt) || 0) / 2000), rate = sv[2] >= 0 && sv[2] <= 1.5 ? +sv[2] : 1;
      if (!(dur > 0) || !isFinite(t)) return;
      const w = O._svW;
      O._svW = { t, at: performance.now(), rate, n: w ? w.n + 1 : 1 };
      O.dur = dur;
      if (O._svW.n === 2 || (O._svW.n > 2 && Math.abs(O.t - t) > 0.6)) O.t = Math.min(t, O.dur);
    }
    function guestSurvive(dt) {
      const O = GM.objective, w = O && O._svW;
      if (!w || w.n < 2 || O.kind !== 'survive' || GM.areaCleared || !['combat', 'elite', 'cursed', 'vault'].includes(GM.stage)) return;
      const want = Math.min(O.dur, w.t + w.rate * Math.min(1.2, (performance.now() - w.at) / 1000));
      if (want >= O.t || O.t - want > 0.3) O.t = U.clamp(want, 0, O.dur);
    }
    // ---------------- the ritual, seen from here ----------------
    // The host keeps the count (a circle fills while anyone stands in it, host.js helpAltars). Here the circles, the centre ring with the time
    // left, the chanting and the sparks run every frame as in solo (game.js updateObjective), carried toward the host's gauge: its last word
    // moved on at the pace it was going, and at least at the chant's own pace while you stand in the circle. Only the host finishes an altar.
    const RIT_DUR = 8; // (s of chanting for one altar, game.js)
    // someone else up and standing in circle a, where they last said they were (the host counts the same: host.js GM.altarOthers)
    const othersIn = (a) => { for (const rp of K.players.values()) if (rp.id !== K.id && !rp.dead && rp.first !== undefined && Math.hypot(rp.to.x - a.x, rp.to.z - a.z) < 2.8 && Math.abs(rp.to.y - a.y) < 2) return true; return false; };
    function guestRitual(dt) {
      const O = GM.objective;
      if (!O || O.kind !== 'ritual' || !O.altars || GM.areaCleared || !['combat', 'elite', 'cursed', 'vault'].includes(GM.stage)) return;
      // (the gauges follow the host's by the wall's clock, as its word is carried on: this page's game time runs slow while its frames do)
      const now = performance.now(), wdt = U.clamp((now - (O._rtNow || now)) / 1000, 0, 0.25); O._rtNow = now;
      let inAltar = null;
      for (const a of O.altars) {
        if (a.done) continue;
        // (inside: you stand in it - the centre ring and the chimes are yours. occ: anyone does - the circle fills, glows, sparks and chants,
        // as the host's does for whoever stands in it)
        const inside = !P.dead && Math.hypot(P.pos.x - a.x, P.pos.z - a.z) < 2.8 && Math.abs(P.pos.y - a.y) < 2;
        const occ = inside || othersIn(a);
        if (occ && !a._in) a._inT = now;
        a._in = occ;
        // (a word older than a second and a half says nothing of the pace now; the pace of standing in it counts from when one stepped in)
        const fresh = a._ht !== undefined && now - a._ht < 1500, hp = a._hp === undefined ? a.p : a._hp;
        // (nobody in it: it cannot be rising, whatever pace the host's last word had - one who has just stepped out of it left it rising)
        // (someone in it: the host's own pace once it has been seen rising - a host whose frames come slowly fills it slower by the wall's
        // clock than 1/8 a second - else the chant's pace, from when one stepped in)
        const rate = occ ? (fresh && a._hr > 0.03 ? Math.min(a._hr, 0.2) : 1 / RIT_DUR) : fresh ? Math.min(0, a._hr || 0) : 0;
        // (the word left the host half the way's time before it came: hp0, the host's last word's time there - core.js rtt)
        const hp0 = K.players.get(0), lat = (hp0 && hp0.rtt) || 0;
        const want = U.clamp(hp + rate * Math.min(0.6, (now - Math.max((a._ht || 0) - lat / 2, occ ? a._inT : 0)) / 1000), 0, 0.995);
        // with someone in the circle the gauge only goes on, at the pace it fills, a little faster or slower to meet the host's carried on
        // (never standing still, never leaping: a quarter of the pace to two and a half times it); empty, it eases to the host's
        // (but never more than a little past the host's word carried on: a host whose count does not go on - its page put away or frozen, a
        // phone on another app, its frames hardly coming - holds the gauge here where it is, near the host's (well above it, it eases back to
        // it; a little above, it waits: the host's word of a fill just begun comes a moment late). It used to run on to full at the fill's
        // pace and stand there, the altar never done)
        if (occ) { if (a.p <= want + 0.03) a.p = Math.min(want + 0.03, 0.995, a.p + wdt * rate * U.clamp(1 + (want - a.p) * 8, 0.25, 2.5)); else if (a.p > want + 0.15) a.p += (want - a.p) * Math.min(1, wdt * 3); }
        else a.p += (want - a.p) * Math.min(1, wdt * 6);
        a.p = U.clamp(a.p, a.lock || 0, 0.995);
        // (a third reached: the chime and the ring as in solo; the third is held only once the host's gauge has it, see K.handlers.o)
        const lk = Math.floor(a.p * 3 + 1e-6) / 3;
        if (lk < (a._cue || 0)) a._cue = lk;
        else if (lk > (a._cue || 0)) { a._cue = lk; if (occ && lk < 1) { if (inside) G.sfx.ui('level'); G.fx.ring(V(a.x, a.y, a.z), 2.8 * lk, 0xffd080, 0.5); } }
        if (occ) {
          if (inside) inAltar = a;
          for (let n = Math.floor(dt * (20 + a.p * 40) + Math.random()); n > 0; n--) { const an = Math.random() * 6.28; G.fx.add.spawn(a.x + Math.cos(an) * 2.7, a.y + 0.1, a.z + Math.sin(an) * 2.7, 0, 2 + a.p * 3, 0, 0.8, 0.15, 0.02, 1.4, 0.8, 0.3, 1, -0.5, 0.5); }
          a.chT = (a.chT || 0) - dt;
          if (a.chT <= 0) { a.chT = 0.55 - a.p * 0.33; G.sfx.chant ? G.sfx.chant(a.p, V(a.x, a.y + 1, a.z)) : G.sfx.crackle(P.pos); }
          if (inside && a.p > 0.85 && !a.nearCue) { a.nearCue = true; G.sfx.ui('level'); }
        } else if (a.p < 0.8) a.nearCue = false;
        a.fill.scale.setScalar(Math.max(0.01, a.p));
        a.ring.material.opacity = 0.45 + Math.sin(GM.time * (4 + a.p * 8)) * 0.2 + (occ ? 0.3 : 0);
        if (a.beam) { const k = 0.75 + Math.sin(GM.time * 3 + a.x) * 0.25 + (occ ? 0.5 : 0); a.beam.children[0].material.opacity = 0.08 * k; a.beam.children[1].material.opacity = 0.18 * k; a.beam.rotation.y += dt * 0.4; }
      }
      if (inAltar) G.ui.holdRing(inAltar.p, 'pry', { center: `${((1 - inAltar.p) * RIT_DUR).toFixed(1)}s`, label: '詠唱中…', cls: 'ritual' });
      GM.ritualMarkers(O);
    }
    // an altar the host has finished: done here too, with the bell, the line in the feed and the flash the host had (quiet: one finished
    // before this page came in - only its look)
    function altarFinished(a, quiet) {
      const O = GM.objective;
      if (a.done || !O || !O.altars) return;
      GM.altarDone(a); a._in = false;
      O._alHeard = true;
      if (quiet) return;
      G.sfx.ritualDone ? G.sfx.ritualDone(V(a.x, a.y + 1, a.z)) : G.sfx.bell();
      G.ui.feed(`🕯️ 祭壇の儀式完了（${O.altars.filter((x) => x.done).length}/${O.altars.length}）`, 'big');
      G.fx.ring(V(a.x, a.y, a.z), 4, 0xffd080, 0.8); if (G.fx.flash) G.fx.flash(V(a.x, a.y + 1.5, a.z), 0xffd080, 40, 0.3, 16);
    }
    // a fight that drags on grows frantic for everyone (the host keeps the clock)
    K.handlers.en = function (m) {
      const E0 = GM.enrage;
      if (m.lv > E0.lv) GM.enrageCue(m.lv);
      E0.lv = m.lv; E0.dmg = m.d; E0.tm = m.tm;
      if (m.on !== undefined) enH = { on: !!m.on, t: +m.et || 0, g: +m.g || 0, st: +m.st || 20, ar: m.ar, at: performance.now() };
    };
    // (the rift is opened here for one with no copy of the last guardian, whose fall would open it: come in after it fell, or while it was falling)
    K.handlers.clear = function (m) { if (!GM.run) return; if (m.boss && G.world && (m.late || K._bossW !== G.world)) BS.hideProps(G.world); if (GM.stage === 'trial') { if (!GM.areaCleared) { K._net = true; try { G.Areas.finishTrial(); } finally { K._net = false; } } return; } if (!GM.areaCleared) { const O = GM.objective; if (O && O.kind === 'ritual' && O.altars) O.altars.forEach((a) => altarFinished(a, !!m.late)); GM.clearArea({ boss: !!m.boss, noPay: !!m.late }); if ((m.late || K._bossW !== G.world) && m.boss && G.Run.isLast(GM.area) && !G.Rift.at()) { const S = BS.terrain.stage, c = S && S.w === G.world ? S.c : G.world.arenaCenter.clone().setY(0), f = Array.isArray(m.rf) && m.rf.every(Number.isFinite) ? m.rf : [c.x, c.y, c.z, 0]; G.Rift.open(V(f[0], f[1], f[2]), !!f[3]); } } }; // (a rite ends only with every altar done: the last one's word can come after the clear)
    K.handlers.engage = () => K.toHall();
    K.handlers.wipe = function () { K.ended('全滅', `エリア ${GM.area} で倒れた`); };
    // ---------------- the guardian as a puppet ----------------
    const bs = BS.start, bu = BS.update;
    BS.start = function () { return undefined; };
    K.handlers.bstart = function (m) {
      // (one of a group: built the same way, and put in its place - multiboss.js; a copy already standing is not built twice)
      const bi = m.bi | 0, nb = m.nb | 0, had = nb > 1 && BS.at(bi);
      if (had && !had.dead && had.def && had.def.id === m.id) return;
      if (nb > 1) BS.hpShare = 1 / nb;
      BS._mbIdx = bi;
      let b; try { b = K.seeded(m.seed, () => bs.call(BS, m.id, m.level, G.world)); } finally { BS.hpShare = 1; BS._mbIdx = 0; }
      K._bossW = G.world; // (it has stood on this page: what stood in its stead went with its coming)
      if (nb > 1) { BS.place(b, bi, nb); BS.active = BS.list.find((q) => q && !q._gone) || b; }
      b.maxHp = m.mx; b.hp = m.hp;
      b.mbI = bi;
      b.parts.forEach((p, i) => { p._nid = BS.nid(bi, i); });
      if (G.Run.isFixedBoss(b.def.id) || b.hu) fixedCopy(b);
      b.phaseText = () => b._ph || '';
      K.bossNodes = b._kNodes = K.nodesOf(b);
      K._pose = b._kPose = b._kNodes.map(() => null);
      if (b._kNodes.length !== m.n) console.error('coop: guardian differs from the host', b._kNodes.length, m.n);
      if (!GM.bossEngaged && GM.stage === 'boss') K.handlers.engage();
    };
    K.handlers.b = function (m) {
      const b = BS.at(m.bi); if (!b || b.dead || !b._kPose) return;
      const now = performance.now();
      if (!(b._hitT > now - 400)) b.hp = m.hp;
      b.shield = m.sh; b.maxShield = m.mxs; b.pos.set(...m.pos); b.yaw = m.yaw; b._ph = m.ph;
      // 防御ダウン on the whole guardian, and the duel's break (its 70%: combat.js C.defDownOf reads duelSt.stunT), for the bar and your own blows
      K.applyDD(b, m.dd);
      if (m.mu) b._mu = m.mu[K.id];
      b.parts.forEach((p, i) => K.applyNails(p, m.nl ? m.nl[i] : 0));
      if (b.hu) b.parts.forEach((p, i) => K.applyHold(p, m.sr ? m.sr[i] : 0));
      if (b.hu) for (const p of b.parts) p.luredT = m.lu ? GM.time + 0.5 : 0;
      if (b.duelSt) b.duelSt.stunT = m.ds || 0;
      if (m.pa) b.phase = m.pa;
      b._gt = !!m.gt; // (it is changing its phase: nothing harms it, bosses.js gated)
      if (m.cs && b.constructs) for (const [pi, x, y, z] of m.cs) { const c = b.constructs.find((q) => q.p === b.parts[pi]); if (c) c.pos.set(x, y, z); }
      // the last guardian's second form: the same set piece runs here (the fall of the crown, the climb to the sky floor), carried by its own code
      if (m.st === 'transform' && b.state !== 'transform' && !b._bT && b.beginTransform) { b._bT = true; b.beginTransform(); }
      if (m.tl) for (const [i, s, tm] of m.tl) applyFloor(BS.terrain.tiles()[i], s, tm, -0.5);
      if (m.po) G.FinalFloor.apply(G.world, m.po); // (the field's pillars: broken, up again)
      if (m.sg && b.stg) for (const [i, s, tm] of m.sg) applyFloor(b.stg.segs[i], s, tm, 0);
      for (const a of m.nodes) b._kPose[a[0]] = a;
      b.parts.forEach((p, i) => {
        const s = m.parts[i]; if (!s || p.isGap) return;
        if (p.alive && !s[0] && b.constructs) { const c = b.constructs.find((q) => q.p === p); if (c) { try { b.constructBroken(c); } catch (e) { console.error(e); } } }
        p.alive = !!s[0]; p.untargetable = !!s[1]; const inv = !!s[2]; p.isInvuln = () => inv; p.invuln = false;
        if (p.shield !== undefined) p.shield = s[5];
        { const d = Object.getOwnPropertyDescriptor(p, 'hp'); if (d && d.writable) { p.hp = s[3]; p.maxHp = s[4]; } else if (b.K) { const q = b.K.find((x) => x.part === p); if (q) { q.hp = s[3]; q.maxHp = s[4]; } } }
      });
      // the twin knights (bosses2.js): their health lives on the knights, and their fall, their rise and the link between them are the host's
      if (b.K && m.kn) {
        b.linked = !!m.lk;
        b.K.forEach((q, i) => {
          const s = m.kn[i]; if (!s) return;
          const dn = !!s[0], o = b.K[1 - i], os = m.kn[1 - i];
          // (as the host is told it, bosses2.js knightDown: the other one to be felled too, and how soon. Both down is the end of them: nothing said)
          if (dn !== q.down && !(dn && os && os[0])) G.ui.toast(dn ? `${q.name}が膝をついた！ ${Math.round(s[1])}秒以内に${o.name}も倒せ！` : `${q.name}が復活した…！`, dn ? 'good' : 'warn');
          q.down = dn; q.reviveT = s[1]; q.enraged = !!s[2];
          if (q.glowM) q.glowM.emissiveIntensity = dn ? 1 : 3;
        });
      }
    };
    // the last guardian's set pieces run from its own code here, on your own character, where the host says they happen
    K.handlers.bg = function (m) {
      const b = BS.active; if (!b || b.dead || !b.a_gravity || b.state === 'transform') return;
      const zs = m.z.map((v) => V(...v)), a = { k: 'gravity', t: 0 }, cf = b.clampFloor, sp = b.stagePt;
      if (b.act) b.end(0);
      b.act = a;
      b.clampFloor = () => zs[0].clone(); b.stagePt = () => (zs[1] || zs[0]).clone();
      try { b.a_gravity(a, 0.001); } catch (e) { console.error(e); } finally { b.clampFloor = cf; b.stagePt = sp; }
      a.t = Math.max(a.t, +m.k || 0); // (one who came in while it charged)
      K._gact = a;
    };
    K.handlers.bcn = function (m) {
      const b = BS.active; if (!b || b.dead || !b.spawnConstruct) return;
      const tgt = m.tile >= 0 ? BS.terrain.tiles()[m.tile] : b.stg && b.stg.segs[m.seg]; if (!tgt) return;
      const U0 = G.U, pk = U0.pick, n0 = b.parts.length;
      U0.pick = () => tgt;
      try { b.spawnConstruct(); } catch (e) { console.error(e); } finally { U0.pick = pk; }
      if (b.parts.length > n0) { b.parts[b.parts.length - 1]._nid = -(m.pi + 1); while (b.parts.length <= m.pi) b.parts.splice(b.parts.length - 1, 0, { alive: false, hitW: [], shield: 0, st: {}, isGap: true }); }
    };
    K.handlers.bhl = function (m) {
      const b = BS.active; if (!b || b.dead || !b.spawnHole) return;
      b.holes = b.holes || [];
      try { b.spawnHole(); const h = b.holes[b.holes.length - 1]; h.c.set(...m.c); h.g.position.copy(h.c); h.t = +m.k || 0; } catch (e) { console.error(e); }
    };
    K.handlers.bdead = function (m) { const b = BS.at(m && m.bi); if (!BS.list.length || BS.list.every((q) => q === b || q.dead || q._gone)) K.clearBossObjs(); K._bossIds = m && m.ids; if (b && !b.dead) { b.hp = 0; b.kill(); } }; // (of a group: what the others made stays until the last falls)
    // how the last field stands, for one who comes in during the fight there (host.js lastField): the floor as the others have it, at once, and
    // you on a whole piece of it - on the tiles, or with them up on the sky stage
    K.handlers.bfl = function (m) {
      const w = G.world, T = BS.terrain; if (m.a !== GM.area || GM.stage !== 'boss' || !w || !w.final || !w.tiles || !T) return;
      const b = BS.active && !BS.active.dead ? BS.active : null;
      const lay = (L, rows, y0) => { for (const [i, s, tm] of rows) { if (s !== 'warn') applyFloor(L[i], 'down', 0, y0); if (s !== 'down') applyFloor(L[i], s, +tm || 0, y0); } };
      lay(T.tiles(), m.tl, -0.5);
      if (Array.isArray(m.po)) G.FinalFloor.apply(w, m.po.map((i) => [i, 0]), true);
      if (m.sk > 0 && !(T.stage && T.stage.w === w)) { T.sky(w, b && b.buildSky ? b : null, m.sk); if (b) b._bT = true; }
      if (b && b.stg) lay(b.stg.segs, m.sg, 0);
      let at = null;
      if (T.stage && T.stage.w === w) at = T.stageSpot(P.pos);
      else { const t = T.at(P.pos.x, P.pos.z), q = t && t.state === 'up' ? null : T.nearestSafe(P.pos); if (q) at = V(q.cx, 0.1, q.cz); }
      if (at) { P.pos.copy(at); P.lastSafe.copy(at); P.vel.set(0, 0, 0); P.grounded = true; }
      GM.engage();
    };
    function applyFloor(t, s, tm, y0) {
      if (!t) return;
      if (s === 'warn') { t.state = 'warn'; t.warn = t.timer = Math.max(0.1, tm); t.rot = t.rot || 1; }
      // (its warning still running here, this page having stood still a while: it is gone first, or it would be there to stand on till it rises)
      else if (s === 'wait') { if (t.state === 'up' || t.state === 'warn') applyFloor(t, 'down', 0, y0); t.state = 'wait'; t.timer = tm; }
      else if (s === 'down') { t.state = 'down'; t.dy = 0; t.mesh.visible = false; for (const c of t.col ? [t.col] : t.cols || []) G.world.removeCollider(c); }
      else if (s === 'up') { t.state = 'up'; t.dy = 0; t.mesh.visible = true; t.mesh.position.y = y0; t.mesh.rotation.set(0, 0, 0); t.said = false; if (t.mesh.ffU) G.FinalFloor.show(t, 0, 0, 0); else t.mesh.material.emissive.setRGB(0, 0, 0); if (t.col) t.col.alive = true; for (const c of t.cols || []) c.alive = true; }
    }
    function puppet(dt) {
      const b = BS.active, k = Math.min(1, dt * 14);
      if (b.state === 'transform' && b.updateTransform) { try { b.trT = b.trT || 0; b.updateTransform(dt); } catch (e) { console.error(e); } }
      if (G.world.final && G.world.tiles && BS.terrain && K._flT !== GM.time) { K._flT = GM.time; BS.terrain.update(dt); } // (once a frame: with two or three guardians the tiles fell that much sooner here)
      // (which of its segments go, and when, is the host's to say: left to its own clock the floor of this page fell where the host's stood)
      if (b.stage2 && b.segTick) { b.segT = 1e9; try { b.segTick(dt); } catch (e) { console.error(e); } }
      if (b.stage2 && b.updateHoles) { b.bhT = 1e9; try { b.updateHoles(dt); } catch (e) { console.error(e); } }
      if (K._gact && b.act === K._gact) {
        const a = b.act; a.t += dt * (b.atkRate ? b.atkRate() : 1);
        let over = true; try { over = b.a_gravity(a, dt); } catch (e) { console.error(e); }
        if (over) { K._gact = null; b.end(0); }
      }
      if (b.updateLift) { try { b.updateLift(dt); } catch (e) { console.error(e); } }
      if (b.constructs) for (const c of b.constructs) { c.t += dt; c.spin.rotation.y += dt * 1.6; c.ring.rotation.z += dt * 0.8; c.g.position.copy(c.pos); c.p.hitW[0].w.copy(c.pos); c.p.pos.copy(c.pos); c.p.centerRef.copy(c.pos); }
      if (b.stg && b.stg.stars) { b.stg.stars.position.copy(G.camera.position); b.stg.spin.rotation.y += dt * 0.05; }
      const q = new THREE.Quaternion(), T = V();
      (b._kNodes || []).forEach((n, i) => {
        const a = b._kPose[i]; if (!a) return;
        // (brought out just now: there at once. Eased from where it was last put away, a ring on the floor came down to it from the air)
        const kn = a[8] && !n.visible ? 1 : k;
        T.set(a[1], a[2], a[3]); n.position.lerp(T, kn);
        q.set(a[4] / 1000, a[5] / 1000, a[6] / 1000, a[7] / 1000).normalize(); n.quaternion.slerp(q, kn);
        // (its size as the host has it, each way: made larger by one share all round, a ring widening along the floor stood as high as it was
        // wide, and what had been put away at nothing stayed at nothing for good)
        n.visible = !!a[8]; n.scale.set(a[9], a.length > 10 ? a[10] : a[9], a.length > 10 ? a[11] : a[9]);
      });
      if (!BS.multiOn() || b === BS.all()[0]) K.poseBossObjs(dt); // (a group's things are posed once a frame)
      if (b.puppetTick) { try { b.puppetTick(dt); } catch (e) { console.error(e); } } // (a guardian that works out part of its look on each machine, fboss_*.js)
      b.updateHits();
      b.bar();
    }
    BS.update = function (dt) {
      const b = BS.active; if (!b) return;
      if (b.dead) return bu.call(BS, dt);
      puppet(dt);
    };
    // ---------------- once per net beat ----------------
    K.onNet = function () {
      if (hits.length) { K.send({ t: 'hit', h: hits }); hits = []; }
      if (ddOut.size) { K.send({ t: 'dd', a: [...ddOut.values()] }); ddOut.clear(); }
      K.flushStatus();
      { const O = GM.objective; if (O && O.altars && !GM.areaCleared) GM.ritualMarkers(O); }
      if (!GM.run || !G.world) return;
      if (GM.bossEngaged && !K._engaged) { K._engaged = true; K.send({ t: 'engage' }); }
      for (const e of E.list) if (e._stray) { e._stray = false; e.alive = false; e.remove(); e.removed = true; }
    };
  };

  // sent on to everyone but the one it came from (the host is the hub)
  K.relay = function (m, from) { for (const id of K.players.keys()) if (id && id !== from) K.net.send(id, m); };
})();
