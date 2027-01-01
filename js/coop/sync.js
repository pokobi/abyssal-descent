'use strict';
// Co-op: what the players share on the ground of an area.
//  - chests: the host says who opened one first: a guest asks (ctake), the host fills the chest once (its contents are the host's) and shows
//    it to the one who asked first (cgive), who has the coins and the drops of healing it brings. Its things are taken out on its screen
//    (game.js GM.spillChest), one player at a time; what that one leaves is there for the next, as in a box by the gates.
//  - the box by the gates (haul.js): the one who opens it holds it while the screen is up (the others are told it is busy); everything
//    taken or moved is sent as it happens.
//  - what the fallen carry is each player's own: every screen rolls its own player's share from each foe that falls on it (haul.js); more
//    players bring more foes (host.js K.foeExtra), so each one's share of a foe is cut to match, and one player gets what playing alone would
//    (the share the host worked out for the area, host.js scaleFoes; a foe a grave raises is not one more for more players: whole).
//    One who is down has theirs when up again (haul.js H.down); what was still owed goes with what one carries (K.mine), and one back
//    after a lost line has it let go again.
//    What comes in flies in as beads on every screen (to whoever it came to); a box of what did not fit stands by the gates for everyone,
//    in its owner's colour, and is opened like a chest (one at a time, what is taken is gone for all). The owner's screen fills it.
//  - things dropped on the ground are seen by everyone and gone for everyone once picked up.
//  - the gates: the way on opens only when everyone who is up stands in the same gate; the others are told who has arrived. The time each
//    one stands there waiting is measured (runclock.js RC.gateWait).
(function () {
  const K = G.Coop;
  const V = G.U.V;
  const U = G.U;

  K.installSync = function () {
    const IV = G.Inv, UIV = G.InvUI, GM = G.game, P = G.player;
    const locks = {};
    let hold = null, pending = null, lastArea = -1, lastWorld = null, gateEl = null, at = null, choosing = false;
    // (the last guardian fallen while this one lies down: the way out opens for it as well - game.js onBossDefeated)
    GM.fallenWaits = () => !!K.live;
    // (a guest: its own box by the gates is open on another's screen - the host says so: its state while held, cfree when let go)
    let boxHeld = false;
    // (a word about a chest or a thing on the ground carries the sender's area: one from another area is let go - its numbers and places are not this one's. None: an older page, taken)
    const away = (m) => m.a !== undefined && m.a !== GM.area;
    // (the host: a container let go; the owner of a box is told it is free again)
    const unlock = (id) => {
      delete locks[id];
      if (id[0] === 'h') { const o = +id.slice(1); if (o && o !== K.id && K.players.has(o)) K.send({ t: 'cfree', id }, o); }
    };

    // ---------------- chests and bodies ----------------
    const cidOf = (src) => {
      if (!src || !G.world) return null;
      if (src.type === 'chest' && src.tier !== undefined) { const i = G.world.interactables.indexOf(src); return i >= 0 ? 'c' + i : null; }
      if (src.haul && src.owner !== undefined) return 'h' + src.owner; // (a box by the gates: haul.js)
      return null;
    };
    const find = (id) => {
      if (id[0] === 'h') return (G.Haul && G.Haul.boxes.find((b) => String(b.owner) === id.slice(1))) || null;
      const it = G.world.interactables[+id.slice(1)]; return it && it.type === 'chest' ? it : null;
    };
    const snap = (c) => ({ cols: c.cols, rows: c.rows, name: c.name, k: c.kind, it: c.items.map(IV.ser) });
    const apply = (src, id, d) => {
      const c = IV.container(d.cols, d.rows, d.name, d.k);
      c.items = d.it.map(IV.de);
      if (src.haul) { c.name = src.cont.name; src.cont = c; IV.ver++; return; } // (a box: its own name kept; haul.js paints it again)
      src.cont = c;
      src.opened = true; if (src.openAnim === undefined) src.openAnim = 0;
      IV.ver++;
    };
    // the host fills a chest (the same seeded contents the game itself would roll)
    // (use: what the one who opens it uses the most, chest.js)
    const ensure = (src, use) => {
      if (src.haul) return;
      if (!src.cont) src.cont = G.Chest.fill(src, use);
      src.opened = true; if (src.openAnim === undefined) src.openAnim = 0;
    };
    if (G.Haul) G.Haul.share = (e) => {
      if (e && e.graveSpawn) return 1;
      const L = K._lootK;
      return L && L.a === GM.area ? L.k : K.live && K.foeExtra ? 1 / (1 + K.foeExtra()) : 1;
    };
    // what comes in: the others see the beads fly to you (where they start, how many, their colours; not what the things are), and your box
    if (G.Haul) {
      const H = G.Haul, r2 = (v) => Math.round(v * 100) / 100;
      const ids = () => [...K.players.keys()].sort((a, b) => a - b);
      H.me = () => (K.live ? K.id : 0);
      H.slot = () => (K.live ? Math.max(0, ids().indexOf(K.id)) % 5 : 0);
      H.colOf = (o) => (K.live && K.colOf && o !== undefined ? K.colOf(o) : null);
      H.nameOf = (o) => { if (o === K.id) return K.name || ''; const rp = K.players.get(o); return rp ? rp.name : ''; };
      // (a bead: where it starts, its colour, 1 when it goes to the box, its shape by number (combat.js C.LOOT_SHAPES, -1 none), then
      // where that box is or will be)
      const SH = G.combat.LOOT_SHAPES;
      H.onFly = (list) => { if (K.live && list.length) K.send({ t: 'hl', o: K.id, a: GM.area, l: list.map((q) => [r2(q.at.x), r2(q.at.y), r2(q.at.z), q.hex, q.box ? 1 : 0, SH.indexOf(q.shape)].concat(q.box ? [r2(q.box.x), r2(q.box.y), r2(q.box.z)] : [])) }); };
      H.onBox = (b) => { if (K.live) K.send({ t: 'hb', o: K.id, a: GM.area, p: H.boxAt(b), d: snap(b.cont) }); };
      // down for now (a shared game: up again by a friend or a lantern, or in the next area); your box open on another's screen
      H.down = () => K.live && !!P.dead;
      H.boxBusy = () => { if (!K.live) return false; if (K.role === 'host') { const w = locks['h' + K.id]; return w !== undefined && w !== K.id; } return boxHeld; };
      K.handlers.cfree = function (m) { if (m.id === 'h' + K.id) boxHeld = false; };
      // what is still owed goes with what you carry (core.js K.mine: kept by the host for a lost line), and comes back with it
      const mine0 = K.mine, take0 = K.takeMine;
      K.mine = function () { const d = mine0.apply(K, arguments), o = H.save().owed; if (o.length) d.haul = o; return d; };
      K.takeMine = function (d) { const own = d && Array.isArray(d.haul); if (own) IV.oldParts(d, d.haul); const r = take0.apply(K, arguments); if (own) H.restore(d.haul); return r; };
      K.handlers.hl = function (m, from) {
        if (K.role === 'host') K.relay(m, from);
        if (m.a !== GM.area || m.o === K.id || !Array.isArray(m.l)) return;
        const rp = K.players.get(m.o); let last = null;
        const toThem = () => { if (rp && !rp.dead) last = rp.pos.clone().setY(rp.pos.y + 1); return last; };
        // (to their box as it stands here; one not here yet is where they said it will be)
        const toBox = (q) => () => { const b = H.boxes.find((x) => !x.mine && x.owner === m.o); return b ? b.pos.clone().setY(b.pos.y + 0.3) : q.length >= 9 ? V(q[6], q[7], q[8]) : toThem(); };
        H.fly(m.l.map((q) => ({ at: V(q[0], q[1], q[2]), hex: q[3], shape: SH[q[5]] || null, to: q[4] ? toBox(q) : toThem, land: () => {} })));
        H.beads.other += m.l.length;
      };
      K.handlers.hb = function (m, from) {
        if (K.role === 'host') K.relay(m, from);
        if (m.a !== GM.area || m.o === K.id || !m.d) return;
        const c = IV.container(m.d.cols, m.d.rows, m.d.name, m.d.k); c.items = m.d.it.map(IV.de);
        const hid = 'h' + m.o;
        if (hold && hold.id === hid) return; // (open on this screen: what is done here is what counts)
        H.showBox(m.o, m.p, c);
      };
    }
    // ---- a chest: what opening it brings to the one who opened it, the host deciding who that is; then its screen, held as any other
    const fill0 = GM.fillChest, spill0 = GM.spillChest;
    const took = (src, id, to) => { for (const o of K.players.keys()) if (o && o !== to) K.send({ t: 'cs', id, d: snap(src.cont), a: GM.area }, o); };
    // (a guest: the host fills it)
    GM.fillChest = function (src) { if (K.live && K.role !== 'host' && cidOf(src)) src.cont = IV.container(1, 1, '', 'chest'); else fill0.call(GM, src); };
    GM.spillChest = function (src) {
      const id = K.live ? cidOf(src) : null;
      if (!id) return spill0.call(GM, src);
      if (K.role === 'host') {
        // (a guest was here first)
        if (src.taken) { src.pay = null; if (!src.cont || !src.cont.items.length) K.msg('中身は空'); }
        else { src.taken = src.opened = true; took(src, id, 0); }
        spill0.call(GM, src);
        return;
      }
      K.send({ t: 'ctake', id, k: G.Chest.kind(), a: GM.area });
    };
    K.handlers.ctake = function (m, from) {
      if (K.role !== 'host' || away(m)) return;
      const src = find(m.id), as = (c) => ({ t: 'cgive', id: m.id, it: c ? c.items.map(IV.ser) : [], c: c ? [c.cols, c.rows, c.name] : [] });
      // (the guardian's, on a page where its fall has played out before it has here: not yet - shut again there)
      if (!src && K.fallOn()) { K.send(Object.assign(as(null), { no: 1 }), from); return; }
      // (open here already: what is left in it)
      if (!src || src.taken || src.opened) { K.send(as(src && src.cont), from); return; }
      if (src.deal && K.chestOwner(src, from)) { K.send(Object.assign(as(null), { no: 1 }), from); return; } // (someone else's, by a deal in an encounter: event.js)
      ensure(src, m.k === 'gun' || m.k === 'melee' ? m.k : '');
      src.taken = src.opened = true; IV.ver++;
      // (held for the one who opened it: its screen comes up with the answer)
      locks[m.id] = from;
      // (q: a number of its own for what opening it brings - its coins. One cut off before it had them, or before this answer came, comes back
      // without that number in its book of the run, GM.run.chp, and is given them then: K.catchUp)
      const q = 1 + Math.floor(Math.random() * 1e9), rp = K.players.get(from);
      if (rp) { gave.push({ key: K.saveKey(rp), r: K.runId(), v: [q, src.tier, GM.area, m.id] }); if (gave.length > 60) gave.shift(); }
      K.send(Object.assign(as(src.cont), { ok: 1, q }), from);
      took(src, m.id, from);
    };
    const gave = [];
    const paid = (q) => { const L = GM.run.chp || (GM.run.chp = []); L.push(q); if (L.length > 60) L.shift(); if (K.saveSoon) K.saveSoon(); };
    K.handlers.chpay = function (m) {
      if (K.role === 'host' || !GM.run) return;
      for (const [q, tier, n, id] of m.l) {
        if ((GM.run.chp || []).includes(q) || !(tier >= 0)) continue;
        const src = n === GM.area ? find(id) : null;
        GM.chestPay(tier, n, src ? src.pos : P.pos.clone())(); paid(q);
      }
    };
    K.handlers.cgive = function (m) {
      if (K.role === 'host') return;
      const src = find(m.id); if (!src) { if (m.ok) K.send({ t: 'cclose', id: m.id, a: GM.area }); return; }
      if (m.no) { src.opened = false; src.openAnim = undefined; src.cont = src.pay = null; if (src.lid) G.Props.chestPose(src, 0); return; } // (not this one's: shut again)
      const c = Array.isArray(m.c) ? m.c : [], items = m.it.filter((o) => IV.def({ type: o.t, id: o.id })).map(IV.de);
      src.cont = IV.container(+c[0] || 4, +c[1] || 3, typeof c[2] === 'string' ? c[2] : '', 'chest'); src.cont.items = items; IV.ver++;
      // (another had it open first: what opening it brings is theirs)
      if (!m.ok) { src.pay = null; if (!items.length) K.msg('中身は空'); spill0.call(GM, src); return; }
      hold = { id: m.id, cont: src.cont, src };
      if (m.q && src.pay) { const f = src.pay; src.pay = () => { if ((GM.run.chp || []).includes(m.q)) return; f(); paid(m.q); }; } // (paid by 'chpay' as it was opening: not again)
      K._real = true;
      try { spill0.call(GM, src); } finally { K._real = false; }
      if (IV.openSrc !== src) release();
      if (K.saveSoon) K.saveSoon();
    };
    // ---- drops of healing out of a chest (game.js GM.healDrops): set down on every screen alike; the first one to take one has it, the
    // others are told it is gone
    const hd0 = GM.healDrops, C0 = G.combat, IP = G.ItemPhys;
    let orbN = 0;
    const orbTook = (id) => () => K.send({ t: 'hot', id, a: GM.area });
    GM.healDrops = function () {
      const l = hd0.apply(GM, arguments);
      if (K.live && l.length) K.send({ t: 'ho', a: GM.area, l: l.map((p) => { const id = K.id + ':' + (++orbN), q = p.m.position; p.nid = id; p.took = orbTook(id); return [id, +q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2), p.b ? IP.state(p.b) : 0]; }) }); // (and how it sets out: it comes to rest at the same place on every screen)
      return l;
    };
    // (one put back by a run taken up again, midsave.js: named as the others are, so that those who join are told of it - K.catchUp)
    GM.orbBack = (p) => { p.nid = K.id + ':' + (++orbN); p.took = orbTook(p.nid); };
    K.handlers.ho = function (m, from) {
      if (K.role === 'host') K.relay(m, from);
      if (away(m)) return;
      for (const [id, x, y, z, s] of m.l || []) { if (C0.pickups.some((q) => q.nid === id)) continue; const p = C0.spawnPickup('orb', V(x, y, z), GM.HEAL_DROP_K); if (p && p.b && IP.isState(s, 13)) IP.setState(p.b, s); if (p) { p.nid = id; p.took = orbTook(id); } }
    };
    K.handlers.hot = function (m, from) {
      if (K.role === 'host') K.relay(m, from);
      if (away(m)) return;
      const i = C0.pickups.findIndex((p) => p.nid === m.id); if (i < 0) return;
      G.scene.remove(C0.pickups[i].m); C0.pickups.splice(i, 1);
    };
    const release = () => { if (!hold) return; const h = hold; hold = null; if (K.role === 'host') unlock(h.id); else K.send({ t: 'cclose', id: h.id, a: GM.area }); };

    const open0 = UIV.open, close0 = UIV.close;
    UIV.open = function (cont, src) {
      const id = K.live && cont && !K._real ? cidOf(src) : null;
      if (!id) return open0.call(UIV, cont, src);
      if (K.role === 'host') {
        if (locks[id] !== undefined) { K.msg('仲間が漁っている'); return; }
        locks[id] = 0; hold = { id, cont, src };
        K.send({ t: 'cs', id, d: snap(cont), a: GM.area });
        open0.call(UIV, cont, src);
        if (!UIV.isOpen()) release();
        return;
      }
      pending = { id, src };
      K.send({ t: 'copen', id, a: GM.area });
    };
    UIV.close = function () { const was = UIV.isOpen(); const r = close0.apply(UIV, arguments); if (was) { pending = null; release(); } return r; }; // (asked for and shut before the answer came: not wanted any more)
    K.handlers.copen = function (m, from) {
      if (away(m)) return;
      const src = find(m.id);
      if (!src) { K.send({ t: 'cdata', id: m.id, gone: 1 }, from); return; }
      ensure(src);
      // (held for the very one who asks: its word that it was shut was lost with the line)
      if (locks[m.id] !== undefined && locks[m.id] !== from) { K.send({ t: 'cdata', id: m.id, ok: 0, d: snap(src.cont) }, from); return; }
      locks[m.id] = from;
      const d = snap(src.cont);
      K.send({ t: 'cdata', id: m.id, ok: 1, d }, from);
      for (const o of K.players.keys()) if (o && o !== from) K.send({ t: 'cs', id: m.id, d, a: GM.area }, o);
    };
    K.handlers.cdata = function (m) {
      const pd = pending;
      // (nobody waits for it here now: let go of again, or it would stay held from the others)
      if (!pd || pd.id !== m.id) { if (m.ok) K.send({ t: 'cclose', id: m.id, a: GM.area }); return; }
      pending = null;
      const src = find(m.id) || pd.src;
      if (m.gone) { K.msg('中身は空'); return; }
      apply(src, m.id, m.d);
      if (!m.ok) { K.msg('仲間が漁っている'); return; }
      hold = { id: m.id, cont: src.cont, src };
      K._real = true;
      try { open0.call(UIV, src.cont, src); } finally { K._real = false; }
      if (!UIV.isOpen()) release();
    };
    // what the one holding it did, and the state of a container somebody opened
    K.handlers.cs = K.handlers.cset = function (m, from) {
      if (!away(m) && !(hold && hold.id === m.id)) { const src = find(m.id); if (src) apply(src, m.id, m.d); if (m.id === 'h' + K.id && K.role !== 'host') boxHeld = true; }
      if (K.role === 'host') K.relay(m, from);
    };
    K.handlers.cclose = function (m, from) { if (!away(m) && locks[m.id] === from) unlock(m.id); };
    const ch = IV.changed;
    IV.changed = function (c) {
      const r = ch.apply(IV, arguments);
      if (K.live && hold && c === hold.cont) K.send({ t: 'cset', id: hold.id, d: snap(hold.cont), a: GM.area });
      return r;
    };
    const ol = K.onLeave;
    K.onLeave = function (rp) { for (const id of Object.keys(locks)) if (locks[id] === rp.id) unlock(id); if (ol) ol(rp); };

    // a newcomer is told how the area stands
    // (the chests set down since the area was made - an event's, a boon's, the guardian's - come first, in the order of the world's list: its
    // page has made the area afresh, and a chest goes by its place in that list. Then whose the guardian's are, then what is open)
    const chestAt = (it) => [it.pos.x, it.pos.z, it.pos.y - 0.5, it.mesh ? it.mesh.rotation.y : 0, it.tier].map((v) => Math.round(v * 100) / 100);
    K.catchUp = function (to) {
      let n = G.world.baseChests || 0;
      G.world.interactables.forEach((it, i) => { if (it.type === 'chest' && --n < 0) K.send({ t: 'chn', a: chestAt(it), i, ar: GM.area, q: 1 }, to); });
      K.tellBoss();
      G.world.interactables.forEach((it, i) => { if (it.type === 'chest' && it.opened && !it.locked) K.send(it.cont ? { t: 'cs', id: 'c' + i, d: snap(it.cont), a: GM.area } : { t: 'co', i, a: GM.area }, to); }); // (no contents: a trapped one already sprung - shut on a newcomer's screen it could be sprung again. The bank's own, locked, only count as open: their lids stay down - rooms2.js)
      if (G.Haul) for (const b of G.Haul.boxes) if (b.owner !== undefined && b.cont.items.length) K.send({ t: 'hb', o: b.owner, a: GM.area, p: G.Haul.boxAt(b), d: snap(b.cont) }, to);
      for (const gr of IV.ground) if (gr.gid) K.send(gdMsg(gr), to);
      { const l = C0.pickups.filter((p) => p.kind === 'orb' && p.nid).map((p) => [p.nid, p.m.position.x, p.m.position.y, p.m.position.z, p.b ? IP.state(p.b) : 0]); if (l.length) K.send({ t: 'ho', a: GM.area, l }, to); }
      (G.Strata.doors || []).forEach((d, i) => { if (d.state !== (d.s0 || 'closed')) K.send({ t: 'dr', i, s: d.state, a: GM.area }, to); else if (d.state === 'closed' && d.hp < 100) K.send({ t: 'dh', i, hp: Math.round(d.hp), a: GM.area }, to); }); // (a crypt gate starts open; one the foes have battered hangs as battered)
      if ((G.world.graves || []).length) K.send({ t: 'grs', a: GM.area, l: G.Graves.save().left }, to);
      if (G.Gim && G.Gim.list.some((g) => g.used)) K.send({ t: 'gms', u: G.Gim.save(), a: GM.area }, to);
      G.world.destructibles.forEach((d, i) => { if (!d.alive) K.send({ t: 'ds', i, a: GM.area }, to); });
      if (K.groundSnap) K.groundSnap(to);
      if (K.elecSnap) K.elecSnap(to);
      if (G.world.bossLeft) K.send({ t: 'bleft', a: G.world.bossLeft, ar: GM.area }, to);
      { const rp = K.players.get(to), l = rp ? gave.filter((g) => g.key === K.saveKey(rp) && g.r === K.runId()).map((g) => g.v) : []; if (l.length) K.send({ t: 'chpay', l }, to); }
    };
    // what a guardian fallen before you came has left in its hall (js/bosses.js leaves)
    K.handlers.bleft = function (m) { if (m.ar === GM.area && G.world) for (const q of m.a) G.bosses.leaves(G.world, q, true); };
    // ---------------- things on the ground ----------------
    // (each screen reckons its way itself from the same start - itemphys.js - and the one who let it go, or stirred it last, tells where it
    // came to rest: 'gw', as when it is stirred again)
    const dg = IV.dropToGround, pu = IV.pickUp;
    let gidN = 1;
    Object.defineProperty(IP, 'me', { get: () => K.id || 0 });
    const gdMsg = (gr) => Object.assign({ t: 'gd', gid: gr.gid, it: IV.ser(gr.it), p: K.vec(gr.g.position), a: GM.area }, IP.pack(gr));
    const gwSend = (gr) => { if (K.live && gr.gid) K.send(Object.assign({ t: 'gw', gid: gr.gid, a: GM.area }, IP.pack(gr))); };
    IP.onStir = IP.onRest = gwSend;
    // (a blast is reckoned on one screen: its maker's, a foe's on the host's)
    const bl = IP.blast;
    IP.blast = function (p, r, foe) { if (K.live && (K._net || (foe && K.role !== 'host'))) return; return bl.apply(IP, arguments); };
    K.handlers.gw = function (m, from) {
      if (K.role === 'host') K.relay(m, from);
      if (away(m)) return;
      const gr = IV.ground.find((g) => g.gid === m.gid); if (gr) IP.unpack(gr, m);
    };
    // (what the one who left had thrown is the host's to reckon from now on, lying or not)
    { const ol = K.onLeave; K.onLeave = function (rp) { if (K.role === 'host') for (const gr of IV.ground) if (gr._by === rp.id) gr._byT = 0; if (K.role === 'host') for (const gr of IV.ground) if (gr.gid && gr.o === rp.id && gr.b) { if (gr.b.awake) IP.take(gr); else { gr.o = IP.me; gr.b.guest = false; } } if (ol) ol(rp); }; }
    IV.dropToGround = function (it, pos, o) {
      const n = IV.ground.length;
      const r = dg.call(IV, it, pos, o);
      if (K.live && !K._net && IV.ground.length > n) {
        const gr = IV.ground[IV.ground.length - 1];
        gr.gid = K.id * 1e6 + gidN++;
        K.send(gdMsg(gr)); if (K.saveSoon) K.saveSoon();
      }
      return r;
    };
    // Who has it is the host's word: a guest asks for the thing first ('gtq') and takes it up on the answer ('gy'), and the thing is kept for
    // that one until told how it went (gr._by: 'gp' or 'gf' comes to every answer; whoever is gone holds nothing, and nobody longer than
    // HOLD - with 3 s of it an answer later than that let a second one take it, and both had it). Taken up: gone on every screen ('gp').
    // No room for it: let go again ('gf'), with what is left of the stack.
    const HOLD = 60000;
    const asked = new Map(), kept = (gr, id) => gr._byT > performance.now() && gr._by !== id && K.players.has(gr._by);
    IV.pickUp = function (gr) {
      const gid = gr.gid, n0 = gr.it.n;
      if (!gid || !K.live) return pu.call(IV, gr);
      if (K.role === 'guest') {
        if (gr._ask > performance.now()) return false;
        gr._ask = performance.now() + 2000; asked.set(gid, gr);
        K.send({ t: 'gtq', gid, a: GM.area });
        return false;
      }
      if (kept(gr, K.id)) return false;
      const ok = pu.call(IV, gr);
      if (ok) K.send({ t: 'gp', gid }); else if (gr.it.n !== n0) K.send({ t: 'gf', gid, n: gr.it.n || 1 });
      return ok;
    };
    K.handlers.gtq = function (m, from) {
      if (K.role !== 'host') return;
      const gr = away(m) ? null : IV.ground.find((g) => g.gid === m.gid), ok = !!gr && !kept(gr, from);
      if (ok) { gr._by = from; gr._byT = performance.now() + HOLD; }
      K.send({ t: 'gy', gid: m.gid, ok: ok ? 1 : 0, gone: gr ? 0 : 1 }, from);
    };
    K.handlers.gy = function (m) {
      const gr = asked.get(m.gid); asked.delete(m.gid);
      if (K.role !== 'guest') return;
      if (!gr) { if (m.ok) K.send({ t: 'gf', gid: m.gid, n: 0 }); return; } // (asked for twice, and the first answer has seen to it)
      gr._ask = 0;
      if (!m.ok) { if (m.gone && IV.ground.includes(gr)) { IV.unground(gr); K.msg('仲間が拾った'); } return; }
      // (the area left, or down, between the asking and the answer: let go, where it still lies)
      if (IV.ground.includes(gr) && !P.dead && pu.call(IV, gr)) K.send({ t: 'gp', gid: m.gid });
      else K.send({ t: 'gf', gid: m.gid, n: gr.it.n || 1 });
      if (K.saveSoon) K.saveSoon();
    };
    K.handlers.gf = function (m, from) {
      const gr = IV.ground.find((g) => g.gid === m.gid);
      if (gr) { if (gr._by === from) gr._byT = 0; if (gr.it.n !== undefined && m.n > 0) gr.it.n = m.n; }
      if (K.role === 'host') K.relay(m, from);
    };
    K.handlers.gd = function (m, from) {
      const p = K.v3(m.p);
      if (!G.world || !p || !m.it) return;
      if (away(m)) { if (K.role === 'host') K.relay(m, from); return; }
      // (told of twice, as it was let go and in the list one who has just come in is sent: it is the one thing)
      const had = IV.ground.find((g) => g.gid === m.gid); if (had) { IP.unpack(had, m); if (K.role === 'host') K.relay(m, from); return; }
      K._net = true;
      try {
        const gr = dg.call(IV, IV.de(m.it), p.clone(), { net: m });
        gr.gid = m.gid;
      } finally { K._net = false; }
      if (K.role === 'host') K.relay(m, from);
    };
    K.handlers.gp = function (m, from) {
      const i = IV.ground.findIndex((g) => g.gid === m.gid);
      if (i >= 0) { G.world.group.remove(IV.ground[i].g); IV.ground.splice(i, 1); }
      if (K.role === 'host') K.relay(m, from);
    };

    // ---------------- doors, breakable things, trapped chests ----------------
    const S = G.Strata, C = G.combat;
    const doorIdx = (d) => (S.doors || []).indexOf(d);
    const dOpen = S.openDoor, dClose = S.closeDoor, dBreak = S.breakDoor;
    const sendDoor = (d) => { if (K.live && !K._net) K.send({ t: 'dr', i: doorIdx(d), s: d.state, a: GM.area }); };
    S.openDoor = function (d) { const was = d.state, r = dOpen.call(S, d); if (d.state !== was) sendDoor(d); return r; };
    S.breakDoor = function (d) { const was = d.state, r = dBreak.call(S, d); if (d.state !== was) sendDoor(d); return r; };
    S.closeDoor = function (d) {
      // (nobody may stand in the doorway, on anyone's screen)
      for (const rp of K.players.values()) if (rp.id !== K.id && !rp.dead && Math.abs(rp.to.x - d.plane) < 1.4 && rp.to.z > d.lo - 0.7 && rp.to.z < d.hi + 0.7 && rp.to.y > d.y - 1.5 && rp.to.y < d.y + d.h) return false;
      const was = d.state, r = dClose.call(S, d);
      if (d.state !== was) sendDoor(d);
      return r;
    };
    K.handlers.dr = function (m, from) {
      if (K.role === 'host') K.relay(m, from);
      if (m.a !== GM.area) return;
      const d = (S.doors || [])[m.i]; if (!d || d.state === m.s) return;
      K._net = true;
      // (its chain is heard from the gate, not beside you)
      try { G.sfx.from(V(d.plane, d.y + 1.4, (d.lo + d.hi) / 2), null, () => {
        if (m.s === 'open') dOpen.call(S, d);
        else if (m.s === 'broken') dBreak.call(S, d);
        else { d.state = 'closed'; d.col.alive = true; d.it.opened = false; if (S.leafCols) S.leafCols(d, false); if (G.sfx.chain) G.sfx.chain(0.35, 0.3); }
      }); } finally { K._net = false; }
    };
    // how battered a gate is follows the host (only foes batter them)
    K.handlers.dh = function (m) { const d = (S.doors || [])[m.i]; if (d && m.a === GM.area) { d.hp = m.hp; d.shake = 1; if (d.g) S.paintDoor(d); } };
    const bd = C.breakDestructible;
    C.breakDestructible = function (d) {
      const was = d.alive, r = bd.call(C, d);
      if (was && K.live && !K._net) { const i = G.world.destructibles.indexOf(d); if (i >= 0) K.send({ t: 'ds', i, a: GM.area }); }
      return r;
    };
    K.handlers.ds = function (m, from) {
      if (K.role === 'host') K.relay(m, from);
      if (m.a !== GM.area) return;
      const d = G.world.destructibles[m.i]; if (!d || !d.alive) return;
      const mats = G.world.mats;
      C.removeDestructibleSilent(d);
      // (a thing that says what it breaks into and what it leaves - the works' steel drums: field_plant.js - does so here too)
      G.fx.debris(d.pos, (d.shards && mats[d.shards]) || (d.mat === 'ceramic' ? mats.ceramic : mats.wood), d.type === 'urn' ? 10 : 12, d.type === 'urn' ? 0.12 : 0.2, 6);
      if (d.remains) { try { d.remains(d); } catch (e) { console.error(e); } }
      G.fx.dust(d.pos, null, 0x7a6a50, 6);
      G.sfx.breakObj(d.pos, d.mat);
      if (d.explosive) { const dd = P.pos.distanceTo(d.pos); if (dd < 4) C.damagePlayer(25 * (1 - dd / 4), { src: 'explosion', pos: d.pos, cause: G.Blame.barrel(d) }); }
    };
    const trap = G.Areas.springTrap;
    G.Areas.springTrap = function (it) { const i = G.world.interactables.indexOf(it); if (K.role === 'host') it._sprung = true; if (K.live && i >= 0) K.send({ t: 'co', i, a: GM.area }); return trap.call(G.Areas, it); };
    K.handlers.co = function (m, from) {
      if (K.role === 'host') K.relay(m, from);
      if (m.a !== GM.area) return;
      const it = G.world.interactables[m.i]; if (it) { it.opened = true; if (it.openAnim === undefined) it.openAnim = 0; if (it.trap && it.mesh) it.mesh.visible = false; }
    };

    // ---------------- the fields' devices (gimmick.js): whoever sets one off, it goes off on every screen ----------------
    // Each screen runs it from the same moment: what it does to the monsters is done where they live (the host; the others only see it),
    // what it does to a player each screen does to its own. Its own effects are not mirrored again by the effect relay (fxsync).
    if (G.Gim) {
      const GmT = G.Gim.trigger;
      G.Gim.trigger = function (g, o) {
        K._noMirror = (K._noMirror || 0) + 1;
        let r; try { r = GmT.call(G.Gim, g, o); } finally { K._noMirror--; }
        if (r && K.live && !K._net) K.send({ t: 'gm', i: g.i, a: GM.area, by: (o && o.by) || '' });
        return r;
      };
      K.handlers.gm = function (m, from) {
        if (K.role === 'host') K.relay(m, from);
        if (m.a !== GM.area) return;
        const g = G.Gim.list[m.i]; if (!g) return;
        // (one that gathers itself again may still be a moment from whole on this screen's clock: it is whole, since it went off there)
        if (g.used && !g.run) G.Gim.ready(g);
        if (g.used) return;
        K._net = true;
        try { GmT.call(G.Gim, g, { by: m.by, net: true }); } finally { K._net = false; }
      };
      // a newcomer: the ones already spent stand spent (a fallen pillar lies where it fell, a tipped pot hangs over)
      K.handlers.gms = function (m) { if (m.a === GM.area) G.Gim.restore(m.u); };
    }

    // ---------------- ground that moves and breaks: the host's is everyone's ----------------
    // The sea of pillars (field_pillars.js): a pillar starts to sink on the host's word (its own clock, or a 石の手's stamp); every step of
    // its turn after that (warning, sinking, down, rising, up) is the host's word too, each screen playing it out from that moment: a
    // screen whose clock runs slow (a heavy frame, a menu) is set right at every step, never drifting away from the host's.
    // The frozen lake (field_frozen.js): the host keeps the ice. A blow seen only on a guest's screen (its own blast, the icicles that fall
    // round it) goes to the host; a foe's blast, which every screen sets off on its own, counts on the host's alone. What changes is
    // sent to everyone as it stands; broken ice freezes over on the host's word, when nobody, on any screen, stands in its place.
    // A screen that comes into such an area asks how it stands (and a newcomer is told).
    const FG = G.FieldGen;
    if (FG && FG.tickPillars && FG.iceHit) {
      const ST = ['up', 'warn', 'sink', 'down', 'rise'];
      const r2 = (v) => Math.round(v * 100) / 100;
      const tp = FG.tickPillars, ih = FG.iceHit, ti = FG.tickIce, ic = FG.iceClear;
      let foeBlast = 0;
      const ask = (w) => { if (!w._gq) { w._gq = true; K.send({ t: 'gq', a: GM.area }); } };
      const iceSend = (w, ks, to) => { if (ks.length) K.send({ t: 'ice', a: GM.area, s: ks.map((k) => [k, w.iceTiles[k].hp]) }, to); };
      K.groundSnap = function (to, periodic) {
        const w = G.world; if (!w) return;
        if (w.pillars && w.pillars.length) K.send({ t: 'pls', a: GM.area, s: w.pillars.map((p) => [ST.indexOf(p.st), r2(p.t)]), per: periodic ? 1 : 0 }, to);
        if (w.iceTiles) K.send({ t: 'ice', a: GM.area, all: w.iceTiles.map((t) => t.hp).join('') }, to); // (every tile: one digit each)
      };
      FG.tickPillars = function (w, dt) {
        if (!K.live) return tp.call(FG, w, dt);
        if (K.role !== 'host') {
          ask(w);
          // (a pillar that stands waits for the host's word to go)
          for (const p of w.pillars) if (p.st === 'up') p.next = 1e9;
          return tp.call(FG, w, dt);
        }
        for (const p of w.pillars) p._was = p.st;
        const r = tp.call(FG, w, dt);
        // (every few seconds everyone is told how the ground stands: a screen that stopped a while (a menu, a hitch) catches up)
        w._gsT = (w._gsT || 0) + dt; if (w._gsT > 4) { w._gsT = 0; K.groundSnap(undefined, true); }
        const ch = [];
        w.pillars.forEach((p, i) => { if (p._was !== p.st) ch.push([i, ST.indexOf(p.st)]); });
        if (ch.length) K.send({ t: 'pl', a: GM.area, c: ch });
        return r;
      };
      // (a step on the host: the same step here, from its start; a pillar already in it stays as it is)
      const setPillar = (w, p, st, t) => {
        p.st = st; p.t = t; p.go = false;
        p.col.alive = st !== 'down';
        const ign = st !== 'up';
        if (!!p.col.navIgnore !== ign) { p.col.navIgnore = ign; w.navPatch(p.x0, p.z0, p.x1, p.z1); w._vn = null; }
      };
      K.handlers.pl = function (m) {
        const w = G.world; if (K.role === 'host' || m.a !== GM.area || !w || !w.pillars) return;
        for (const [i, c] of m.c || []) { const p = w.pillars[i], st = ST[c]; if (p && st && p.st !== st) setPillar(w, p, st, 0); }
      };
      K.handlers.pls = function (m) {
        const w = G.world; if (K.role === 'host' || m.a !== GM.area || !w || !w.pillars) return;
        const near = (a, b) => { const i = ST.indexOf(a), j = ST.indexOf(b); return i === j || Math.abs(i - j) === 1 || Math.abs(i - j) === 4; };
        m.s.forEach(([c, t], i) => {
          const p = w.pillars[i], st = ST[c]; if (!p || !st) return;
          if (m.per && near(p.st, st)) return; // (the regular word: a pillar a step behind or ahead is only the moment the word took)
          if (p.st === st && Math.abs(p.t - t) < 0.4) return;
          setPillar(w, p, st, t);
        });
      };
      // (a foe's blast on a guest's screen: the host has its own of it. combat.js lets no foe's blast reach the ice today; this keeps it once if one ever does)
      const cx = C.explode;
      C.explode = function (pos, r, dmg, info) {
        if (!(K.live && K.role !== 'host' && info && (info.enemy || info.pjx))) return cx.call(C, pos, r, dmg, info);
        foeBlast++;
        try { return cx.call(C, pos, r, dmg, info); } finally { foeBlast--; }
      };
      FG.iceHit = function (w, x, z, r, n) {
        if (!K.live) return ih.call(FG, w, x, z, r, n);
        if (K.role === 'host') { const ks = ih.call(FG, w, x, z, r, n); iceSend(w, ks); return ks; }
        if (!foeBlast && w && w.iceTiles) K.send({ t: 'ih', a: GM.area, p: [r2(x), r2(z), r2(r), n || 1] });
        return [];
      };
      FG.tickIce = function (w, dt) {
        if (!K.live) return ti.call(FG, w, dt);
        if (K.role !== 'host') { ask(w); return []; }
        const ks = ti.call(FG, w, dt);
        if (!w.pillars) { w._gsT = (w._gsT || 0) + dt; if (w._gsT > 4) { w._gsT = 0; K.groundSnap(undefined, true); } }
        iceSend(w, ks);
        return ks;
      };
      FG.iceClear = function (w, t) {
        if (!ic.call(FG, w, t)) return false;
        if (K.live) for (const rp of K.players.values()) if (rp.id !== K.id && !rp.dead && rp.to && rp.to.x > t.x0 - 0.4 && rp.to.x < t.x1 + 0.4 && rp.to.z > t.z0 - 0.4 && rp.to.z < t.z1 + 0.4 && rp.to.y < 0.5) return false;
        return true;
      };
      K.handlers.ih = function (m) {
        const w = G.world; if (K.role !== 'host' || m.a !== GM.area || !w || !w.iceTiles) return;
        const [x, z, r, n] = m.p; FG.iceHit(w, x, z, r, n);
      };
      K.handlers.ice = function (m) {
        const w = G.world; if (K.role === 'host' || m.a !== GM.area || !w || !w.iceTiles) return;
        if (m.all) for (let k = 0; k < m.all.length; k++) FG.iceSet(w, k, +m.all[k]);
        else for (const [k, hp] of m.s) FG.iceSet(w, k, hp);
      };
      K.handlers.gq = function (m, from) { if (K.role === 'host' && m.a === GM.area) K.groundSnap(from); };
    }

    // ---------------- the power plant's live devices (elec.js): the host's clock is everyone's ----------------
    // The host alone runs the surges: when one comes, which devices warn, go live, drop dead and sleep, and their end when the area is
    // cleared. Every change is sent as it happens ('el'), and how they all stand every few seconds ('els', per: a screen that stopped a
    // while catches up). A guest runs no clock of its own (G.Elec.follows) and plays each change out on its own screen; a guest who
    // strikes a live switch box tells the host ('elh'), who stops it for everyone. A screen that builds such an area asks how it stands
    // ('elq'; a newcomer is told in catchUp). What a live device does to a player, each screen does to its own; to the foes, the host.
    // Their effects are made on each screen: never mirrored again by the effect relay (fxsync).
    const EL = G.Elec;
    if (EL && EL.apply && EL.snap) {
      const ST = ['off', 'warn', 'on', 'dying'];
      const r2 = (v) => Math.round(v * 100) / 100;
      const host = () => K.live && K.role === 'host';
      const row = (d) => [d.id, ST.indexOf(d.state), r2(d.t), r2(d.sleep)];
      const quiet = (fn) => { K._noMirror = (K._noMirror || 0) + 1; try { return fn(); } finally { K._noMirror--; } };
      EL.follows = () => K.live && K.role !== 'host';
      K.elecSnap = function (to, periodic) {
        if (!EL.list.length) return;
        K.send({ t: 'els', a: GM.area, s: EL.list.map(row), per: periodic ? 1 : 0 }, to);
      };
      // (the host: what changed since it was last sent - a state, or a sleep begun or ended)
      const flush = () => {
        if (!host() || !EL.list.length) return;
        const ch = [];
        for (const d of EL.list) { const k = d.state + (d.sleep > 0 ? '+' : ''); if (d._sk !== k) { d._sk = k; ch.push(row(d)); } }
        if (ch.length) K.send({ t: 'el', a: GM.area, s: ch });
      };
      let elT = 0;
      const eu = EL.update, es = EL.setup, eo = EL.boxOut, ebh = G.Gim.K.elecbox && G.Gim.K.elecbox.hit;
      EL.update = function (dt) {
        quiet(() => eu.call(EL, dt));
        if (!host() || !EL.list.length) return;
        flush();
        elT += dt; if (elT > 4) { elT = 0; K.elecSnap(undefined, true); }
      };
      EL.setup = function (w) {
        const r = es.call(EL, w);
        elT = 0;
        if (K.live && K.role !== 'host' && EL.list.length) K.send({ t: 'elq', a: GM.area });
        return r;
      };
      EL.boxOut = function (d, by) { const r = eo.call(EL, d, by); flush(); return r; };
      if (ebh) G.Gim.K.elecbox.hit = function () { const a = arguments; return quiet(() => ebh.apply(this, a)); };
      EL.onBox = function (d, by) {
        if (!(K.live && K.role !== 'host')) return false;
        K.send({ t: 'elh', a: GM.area, id: d.id, by });
        return true;
      };
      K.handlers.elh = function (m) {
        if (!host() || m.a !== GM.area) return;
        const d = EL.list.find((x) => x.id === m.id);
        if (d) quiet(() => EL.boxOut(d, m.by || 'bullet'));
      };
      K.handlers.elq = function (m, from) { if (K.role === 'host' && m.a === GM.area) K.elecSnap(from); };
      K.handlers.el = K.handlers.els = function (m) {
        if (K.role === 'host' || m.a !== GM.area || !EL.list.length) return;
        quiet(() => EL.apply(m.s.map(([id, s, t, sl]) => [id, ST[s], t, sl]), { per: !!m.per }));
      };
    }

    // ---------------- the foundry's moving plates: the host's clock is everyone's ----------------
    // Each screen runs its plates to and fro on its own clock from the moment it came into the area (field_foundry.js tickMovers), so they
    // were where they were on no other screen: someone riding one, or hooked to one, was seen beside it. The host says every two seconds
    // how far each is through its round; a screen more than a moment off takes the host's.
    if (FG && FG.tickMovers) {
      const tm = FG.tickMovers; let mvT = 0;
      FG.tickMovers = function (w, dt) {
        const r = tm.call(FG, w, dt);
        if (K.live && K.role === 'host' && w.movers && w.movers.length) { mvT += dt; if (mvT > 2) { mvT = 0; K.send({ t: 'mv', a: GM.area, s: w.movers.map((m) => Math.round(m.t * 100) / 100) }); } }
        return r;
      };
      K.handlers.mv = function (m) {
        const w = G.world; if (K.role === 'host' || m.a !== GM.area || !w || !w.movers) return;
        m.s.forEach((t, i) => { const mv = w.movers[i]; if (mv && Math.abs(mv.t - t) > 0.15) mv.t = t; });
      };
    }

    // ---------------- the end of the run: the first through the rift takes everyone along ----------------
    const vic = GM.victory;
    GM.victory = function () { const was = GM.won; vic.call(GM); if (!was && GM.won && K.live) K.send({ t: 'won' }); };
    K.handlers.won = function (m, from) {
      // (a guest's word for it holds only where the run does end: the last guardian down here too. A stray or late one would end the host's
      // run where it stands, its record gone with it)
      if (K.role === 'host' && !(GM.run && !GM.run.lobby && GM.stage === 'boss' && GM.areaCleared && G.Run.isLast(GM.area))) return;
      if (K.role === 'host') K.relay(m, from);
      if (GM.won) return;
      if (P.dead) K.rise(P.pos, P.stats.maxHp * 0.4, false);
      vic.call(GM);
    };

    // ---------------- the aim trial: everyone shoots at their own targets, the round ends for all at once, and the scores are shown ----------------
    const ft = G.Areas.finishTrial;
    G.Areas.finishTrial = function () {
      // (the game takes its clock down only when your own time runs out; here the round can end because someone else's did)
      G.ui.trialClock(-1);
      const O = GM.objective, r = ft.call(G.Areas);
      if (K.live && O) { K.feed(`🎯 ${U.esc(K.name)}: RANK ${O.rank || '-'}（${U.fmt(O.score || 0)}）`, true); if (!K._net) K.send({ t: 'trd', n: K.name, s: O.score, r: O.rank }); }
      return r;
    };
    K.handlers.trd = function (m, from) {
      if (K.role === 'host') K.relay(m, from);
      K.feed(`🎯 ${U.esc(m.n)}: RANK ${m.r || '-'}（${U.fmt(m.s || 0)}）`, true);
      if (GM.stage === 'trial' && !GM.areaCleared) { K._net = true; try { G.Areas.finishTrial(); } finally { K._net = false; } }
    };

    // ---------------- graves: whoever wakes one, the foe is the host's to raise, and the grave is gone for everyone ----------------
    const gt0 = G.Graves.trigger;
    G.Graves.trigger = function (o) { gt0.call(G.Graves, o); if (K.live && !K._net) K.send({ t: 'grv', i: o.i, a: GM.area }); };
    K.handlers.grv = function (m, from) {
      if (K.role === 'host') K.relay(m, from);
      if (m.a !== GM.area) return;
      const o = G.Graves.list.find((q) => q.i === m.i && !q.used); if (!o) return;
      K._net = true; try { G.Graves.trigger(o); } finally { K._net = false; }
    };

    // (one who comes in: the graves woken before are gone there too, not stood by for a foe that is not coming)
    K.handlers.grs = function (m) { if (m.a === GM.area) G.Graves.restore({ left: m.l }); };

    // ---------------- the guardian's chest: one for each player, each with contents of its own, and the colour of the one it is for ----------------
    // (the chest the game makes at the centre is the first; both sides lay out the rest the same way, from the players listed when the guardian fell)
    // (and the host tells which stand here and whose each is now, K.tellBoss: as they are set down, and whenever one comes in. So one who was
    // not there to see it fall has them too, in the same places of the list; and one back after a cut line, under a new number, has its own)
    const obd = GM.onBossDefeated;
    GM.onBossDefeated = function (boss) {
      const w = G.world, n0 = w.interactables.length, host = K.live && K.role === 'host', told = K.live && !host && K._bossIn === w, pc = G.Props.chest;
      // (told of them before its fall has played out here: they stand already)
      if (told) G.Props.chest = () => null;
      let r; try { r = obd.call(GM, boss); } finally { if (told) G.Props.chest = pc; }
      try {
        if (!told) K.bossChests(boss);
        if (host) {
          w.interactables.slice(n0).forEach((it) => { if (it.type === 'chest' && !it._gd) it._gd = {}; });
          K.tellBoss(); K._fell = null;
          for (const [m, from] of K._chqL.splice(0)) K.handlers.chq(m, from);
        }
      } catch (e) { console.error(e); }
      return r;
    };
    // the host: who was in as the guardian fell (host.js, with the word of it) - each by what its things are kept under, the same after a cut
    // line (core.js K.saveKey); and whether its fall is still playing out, the chests not down yet
    K._fell = null; K._chqL = [];
    K.bossFell = function () {
      const l = [...K.players.values()].sort((a, b) => a.id - b.id).map((p) => ({ id: p.id, key: p.id ? K.saveKey(p) : '', name: p.name, col: K.colOf(p.id) }));
      K._fell = { w: G.world, l };
      return l.map((q) => q.id);
    };
    K.fallOn = () => !!(K._fell && K._fell.w === G.world) && GM.stage === 'boss' && !GM.areaCleared;
    const bossOnes = () => G.world.interactables.filter((it) => it._gd).map((it) => it._gd).concat(K._fell ? K._fell.l : []);
    // (what was kept for it goes by another key from now on: host.js K.lateJoin)
    K.bossKey = (was, now) => { for (const g of gave) if (g.key === was) g.key = now; if (G.world) for (const q of bossOnes()) if (q.key === was) q.key = now; };
    K.tellBoss = function () {
      const L = [...K.players.values()], l = [];
      G.world.interactables.forEach((it, i) => {
        const q = it._gd; if (!q) return;
        // (one who has gone and not come back: its number stays, and as nobody goes by it the chest is anybody's - K.chestOwner)
        const p = q.id === undefined ? null : L.find((o) => o.id === q.id) || L.find((o) => o.id && q.key && K.saveKey(o) === q.key);
        if (p && p.id !== q.id) { q.id = p.id; q.name = p.name; q.col = K.colOf(p.id); }
        if (q.id !== undefined) ownIt(it, q.id, q.name, q.col);
        l.push([i, ...chestAt(it), q.id === undefined ? null : q.id, q.name || '', q.col || '']);
      });
      if (l.length) K.send({ t: 'bch', ar: GM.area, l });
    };
    K.handlers.bch = function (m) {
      const w = G.world; if (K.role === 'host' || !w || m.ar !== GM.area) return;
      let all = true;
      for (const q of m.l) {
        if (!Array.isArray(q)) continue;
        const [i, x, z, y, ry, tier, id, name, col] = q, L = w.interactables;
        if (i === L.length) { G.Props.chest(w, x, z, y, ry, tier); w.flushDeferred(); }
        const it = L[i];
        // (others before it not told of yet - this page is still coming in: told again then, K.catchUp)
        if (!it || it.type !== 'chest' || it.tier !== tier) { all = false; continue; }
        if (id !== null) ownIt(it, id, K.cleanName(name), /^#[0-9a-f]{6}$/i.test(col) ? col : '#ffffff');
      }
      if (all) K._bossIn = w;
    };
    const nameTag = (text, col) => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
      g.font = '700 34px "Noto Sans JP", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 7; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(text, 128, 34); g.fillStyle = col; g.fillText(text, 128, 34);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(3.4, 0.85, 1); return s;
    };
    K.bossChests = function (boss) {
      const w = G.world, c = w.arenaCenter;
      if (!K.live || !c || G.Run.isLast(GM.area)) return;
      const bd = boss && boss.baseDef && G.BOSS_BY_ID[boss.baseDef.id];
      if (bd && bd.final) return; // (the deepest throne's own hoard stays as it is)
      // (the host: those who were in as it fell, one whose line was cut since then too - as many chests as on the others' screens)
      const roll = K.role === 'host' ? (K._fell && K._fell.w === w ? K._fell.l : (K.bossFell(), K._fell.l)) : null;
      const ids = roll ? roll.map((q) => q.id) : (K._bossIds || [...K.players.keys()]).slice().sort((a, b) => a - b);
      const first = w.interactables.filter((it) => it.type === 'chest' && it.tier === 3 && Math.abs(it.pos.x - c.x) < 0.01 && Math.abs(it.pos.z - c.z) < 0.01).pop();
      if (!first || ids.length < 1) return;
      const y = first.pos.y - 0.5, chests = [first], n = ids.length;
      for (let i = 1; i < n; i++) {
        for (const R of [4.4, 6, 7.6, 9.2]) {
          const a = 0.5 * Math.PI + (i - 1) / Math.max(1, n - 1) * 2 * Math.PI + (R - 4.4) * 0.08;
          const x = c.x + Math.cos(a) * R, z = c.z + Math.sin(a) * R;
          const ry = Math.atan2(c.x - x, c.z - z), q = G.Props.chestHalf(3, ry);
          if (!w.boxFree(x - q.x - 0.1, y + 0.05, z - q.z - 0.1, x + q.x + 0.1, y + 1.5, z + q.z + 0.1)) continue;
          chests.push(G.Props.chest(w, x, z, y, ry, 3));
          break;
        }
      }
      w.flushDeferred();
      chests.forEach((it, i) => {
        const id = ids[i]; if (id === undefined) return;
        const rp = K.players.get(id); if (roll) it._gd = roll[i];
        ownIt(it, id, roll ? roll[i].name : rp ? rp.name : '', roll ? roll[i].col : K.colOf(id));
      });
    };
    // whose a guardian's chest is: the ring round it, the light and the name over it in that one's colour (made anew only when either changes)
    function ownIt(it, id, name, col) {
      const w = G.world, y = it.pos.y - 0.5, key = col + name, was = it._own;
      if (it.owner !== id) { it.owner = id; it._deadT = 0; }
      if (!K._owned) K._owned = [];
      if (!K._owned.includes(it)) K._owned.push(it);
      if (was && was.key === key) return;
      if (was) {
        w.group.remove(was.ring, was.tag); was.ring.geometry.dispose(); was.ring.material.dispose(); was.tag.material.map.dispose(); was.tag.material.dispose();
        const i = w.lightSources.indexOf(was.light); if (i >= 0) w.lightSources.splice(i, 1);
      }
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.9, 40), new THREE.MeshBasicMaterial({ color: parseInt(col.slice(1), 16), transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(it.pos.x, y + 0.07, it.pos.z); w.group.add(ring);
      const tag = nameTag(name, col); tag.position.set(it.pos.x, y + 3.2, it.pos.z); w.group.add(tag);
      const light = { pos: new THREE.Vector3(it.pos.x, y + 1.4, it.pos.z), color: col, intensity: 7, range: 8, flame: 0, emit: false, ph: 0, prio: 1.4, steady: true };
      w.lightSources.push(light);
      it._own = { key, ring, tag, light };
    }
    // only its owner opens it (the others are told whose it is); one whose owner is gone, or has been down for half a minute, is anybody's
    const isDown = (rp) => (rp.id === K.id ? P.dead : rp.dead); // (one's own entry in K.players never says it)
    // (id: who would open it. -1: one whose place is kept after a cut line - a deal's chest, event.js)
    K.chestOwner = (it, id) => {
      if (!K.live || !it || it.type !== 'chest' || it.owner === undefined || it.owner === id) return '';
      if (it.owner === -1) return it.ownName;
      const rp = K.players.get(it.owner);
      return rp && !(isDown(rp) && (it._deadT || 0) > 30) ? (it.owner === K.id ? K.name || K.myName() : rp.name) : '';
    };
    GM.chestOf = (it) => K.chestOwner(it, K.id);
    const mo = GM.mayOpen;
    GM.mayOpen = function (it) {
      const own = GM.chestOf(it);
      if (own) { G.ui.toastSmall(`🔒 ${own} の宝箱${it.deal ? '' : '　自分の色の宝箱だけ開けられる'}`); G.sfx.ui('deny'); return; }
      return mo.apply(GM, arguments);
    };

    // ---------------- the 秘伝の書 (tome.js): each player drops and reads only their own; the others' are seen (faint, their name over them) ----------------
    // (each side runs the guardian's fall and the clear itself, so each drops its own scrolls: laid round the spot by the order of the players
    // listed when the guardian fell, the same order as the chests; the others are told where, and when one is taken)
    if (G.Tome) {
      const TM = G.Tome, rr = (v) => Math.round(v * 100) / 100;
      TM.slot = () => {
        if (!K.live) return { i: 0, n: 1 };
        const ids = (K.role === 'host' ? [...K.players.keys()] : K._bossIds || [...K.players.keys()]).slice().sort((a, b) => a - b), i = ids.indexOf(K.id);
        return i >= 0 ? { i, n: ids.length } : { i: 0, n: 1 };
      };
      const tmd = (ps) => ({ t: 'tmd', o: K.id, n: K.name || '', k: P.cls, a: GM.area, p: ps.map((q) => [rr(q.x), rr(q.y), rr(q.z)]) });
      TM.onDrop = (ps) => { if (K.live) K.send(tmd(ps)); };
      TM.onTake = (p) => { if (K.live) K.send({ t: 'tmt', o: K.id, a: GM.area, p }); };
      K.handlers.tmd = function (m, from) { if (K.role === 'host') K.relay(m, from); if (m.a !== GM.area || m.o === K.id) return; TM.ghost(m.o, m.n, K.colOf(m.o), m.k, m.p); };
      K.handlers.tmt = function (m, from) { if (K.role === 'host') K.relay(m, from); if (m.a !== GM.area || m.o === K.id) return; TM.unghost(m.o, m.p); };
      // (a newcomer is shown the host's own and the ones the host knows of)
      const cu = K.catchUp;
      K.catchUp = function (to) {
        if (cu) cu.call(K, to);
        try {
          if (TM.list.length) K.send(tmd(TM.list.map((t) => t.pos)), to);
          const by = new Map(); for (const g of TM.ghosts) { if (!by.has(g.owner)) by.set(g.owner, []); by.get(g.owner).push(g); }
          for (const [o, gs] of by) K.send({ t: 'tmd', o, n: gs[0].gname || '', k: gs[0].gcls, a: GM.area, p: gs.map((g) => [rr(g.pos.x), rr(g.pos.y), rr(g.pos.z)]) }, to);
        } catch (e) { console.error(e); }
      };
      const ol2 = K.onLeave;
      K.onLeave = function (rp) { try { TM.unghost(rp.id); } catch (e) { console.error(e); } if (ol2) ol2(rp); };
    }

    // ---------------- skills taken from foes, the shrine of trial (foeskill.js, shrine.js, skillstone.js) ----------------
    // a foe's skill is the host's: its wind-up and its strike are sent as they begin (its marks on the floor, its bolts and its clouds
    // reach the others by themselves); each screen works out what the strike does to its own player. The stone a skilled foe drops is
    // each player's own (each screen drops its own, as each has its own loot from a body). The shrine stands where each works it out
    // from the area itself; what lies on its stand and how the trial goes is the host's (a guest's choice is sent to the host). Won,
    // each gets a stone of their own (the chooser the one chosen; the others choose one each of the rest, first come first served -
    // 'osc', asked of the host); the others' are seen faint
    if (G.FoeSkill) {
      const FS = G.FoeSkill;
      FS.net = (m) => { if (K.live && K.role === 'host') K.send(m); };
      K.handlers.fsc = function (m) { if (K.role !== 'host') FS.remote(m); };
    }
    // the field foes' strikes (a spear falling, a cage, a ball on its chain: fieldfoes_a.js) are the host's, shown on every screen
    if (G.FieldFoesA) {
      const FA = G.FieldFoesA;
      FA.net = (a) => { if (K.live && K.role === 'host') K.send({ t: 'ffa', a }); };
      K.handlers.ffa = function (m) { if (K.role !== 'host') FA.remote(m.a); };
    }
    // the foes' moves (foemoves.js): worked out by the host. What one shows as it strikes is sent as a skill's effects are; how far it is on, and
    // what strengthens a foe, goes with each snapshot (host.js, client.js); the marks of one broken off go from every floor
    if (G.FoeMoves) {
      const MV = G.FoeMoves;
      // (its sounds are the foe's whose turn it is, K.src; out of any turn, nobody's: not the host's own - fxsync.js)
      MV.mirror = (fn) => { if (!(K.live && K.role === 'host')) return fn(); const s0 = K.src; if (!s0) K.src = {}; K.own++; try { return fn(); } finally { K.own--; K.src = s0; } };
      MV.net = (m) => { if (K.live && K.role === 'host') K.send(m); };
      MV.most = () => (K.live && K.players.size > 1 ? 2 : 1);
      // (nffoes_mall.js: a マネキン stands still while anyone looks at it. This page's own player by the screen, the others by what each sends of where he looks)
      const MALL = G.FieldFoes && G.FieldFoes.MALL; if (MALL) { MALL.SEE.self = () => !(K.live && K.swap ? K.swapDead : G.player.dead); MALL.SEE.others = () => { const L = []; if (K.live) for (const rp of K.players.values()) if (rp.id !== K.id && !rp.dead && rp.to) L.push({ id: rp.id, p: { x: rp.to.x, y: rp.to.y + (rp.cr ? 1.1 : 1.6), z: rp.to.z }, yaw: rp.yaw, pitch: rp.pitch, ads: rp.ads }); return L; }; }
      K.handlers.mvx = function (m) { if (K.role !== 'host') MV.unmark(m.g); };
    }
    if (G.Shrine) {
      const SH = G.Shrine;
      SH.role = () => (K.live ? K.role : 'solo');
      SH.me = () => (K.live ? K.id : 0);
      SH.ids = () => (K.live && K.players.size ? [...K.players.keys()] : [0]);
      SH.nameOf = (id) => { if (id === K.id) return K.name || ''; const rp = K.players.get(id); return rp ? rp.name : ''; };
      SH.colOf = (id) => (K.colOf ? K.colOf(id) : '#e8d6b0');
      SH.others = () => (K.live ? [...K.players.values()].filter((rp) => rp.id !== K.id && !rp.dead && rp.pos).map((rp) => rp.pos) : []);
      // (where a guest stands, on the host: what the veil is judged by for that guest's blows)
      SH.posOf = (id) => { const rp = K.players.get(id); return rp ? rp.to || rp.pos || null : null; };
      SH.foeMul = () => (K.live ? 1 + 0.6 * Math.max(0, K.players.size - 1) : 1);
      SH.net = (m) => { if (K.live) K.send(m); };
      K.handlers.oso = function (m) { if (K.role !== 'host') SH.apply(m); };
      K.handlers.osp = function (m, from) { if (K.role === 'host') SH.ask(m, from); };
      K.handlers.osc = function (m, from) { if (K.role === 'host') SH.askClaim(m, from); };
      K.handlers.osq = function (m, from) { if (K.role !== 'host') return; const s = SH.snap(); if (s && s.a === m.a) K.send(s, from); };
      // (who a player is across a reload or a cut line: its page's own mark, not its place in the room)
      SH.keyOf = (id) => { const rp = K.players.get(id) || K.pend.get(id); return (rp && (rp.pid || rp.addr)) || 'i' + id; };
      // (one gone: a stone it chose and never took goes back on the stand)
      const ol4 = K.onLeave;
      K.onLeave = function (rp) { try { SH.left(rp.id); } catch (e) { console.error(e); } if (ol4) ol4(rp); };
      // (a newcomer is told of the shrine as it stands)
      const cu3 = K.catchUp;
      K.catchUp = function (to) { if (cu3) cu3.call(K, to); try { const s = SH.snap(); if (s) K.send(s, to); } catch (e) { console.error(e); } };
    }
    // the casino's machines: each player's draws are their own (casino.js); the others see the machine turn and what it came to
    if (G.Casino) {
      G.Casino.net = (d) => { if (K.live) K.send({ t: 'czp', o: K.id, a: GM.area, d }); };
      K.handlers.czp = function (m, from) { if (K.role === 'host') K.relay(m, from); if (m.a === GM.area && m.o !== K.id) G.Casino.remote(m.d); };
    }
    if (G.SkillStone) {
      const SS = G.SkillStone;
      SS.onTake = (id, q, src) => { if (K.live && src === 'shrine') K.send({ t: 'ost', o: K.id, a: GM.area, k: id }); };
      K.handlers.ost = function (m, from) { if (K.role === 'host') { K.relay(m, from); if (G.Shrine && m.o === from) G.Shrine.took(from, m.a); } if (m.a !== GM.area || m.o === K.id) return; SS.unghost(m.o, m.k); };
      const ol3 = K.onLeave;
      K.onLeave = function (rp) { try { SS.unghost(rp.id); } catch (e) { console.error(e); } if (ol3) ol3(rp); };
    }

    // ---------------- the gates ----------------
    // which doors appear can depend on a player's own bank: everyone takes the host's
    const rg = G.Areas.rollGates;
    G.Areas.rollGates = function (n) {
      // (the last draw kept: one coming in after the clear is told it too - host.js ready)
      if (K.role === 'host') { const l = rg.call(G.Areas, n); K._gtLast = { t: 'gt', n, l }; if (K.live) K.send(K._gtLast); return l; }
      return K._gates && K._gates.n === n ? K._gates.l : rg.call(G.Areas, n);
    };
    // what this area's gates lead to, for one coming in: as they stand open here (a record taken up again opens them with no draw at all),
    // else the last draw
    K.gatesNow = () => { const n = GM.area + 1, q = G.world && G.world.gateDraw; return q && q.n === n ? { t: 'gt', n, l: q.l } : K._gtLast && K._gtLast.n === n ? K._gtLast : null; };
    K.handlers.gt = function (m) { K._gates = m; };
    // The game's own check would take whoever steps into an open gate on alone, so its boxes are emptied here and kept aside; the check is done below for everyone.
    const prep = () => {
      for (const t of G.world.triggers) if (t.kind === 'exit' && !t._r) { t._r = { x0: t.x0, x1: t.x1, z0: t.z0, z1: t.z1 }; t.x0 = 1e9; t.x1 = -1e9; }
    };
    const gateAt = (p) => {
      for (const t of G.world.triggers) {
        const r = t._r; if (!r || !t.exit || !t.exit.open) continue;
        if (p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1) return t.exit.type || 'combat';
      }
      const w = G.world;
      if (w._hall && p.z > hallZ(w) && p.z - hallZ(w) < 10) return 'hall';
      return null;
    };
    // (this one has a choice open that is gone with the area: a boon's screen or the next of several still to come, the re-roll of an
    // armourer's box - the box is spent by then, forge.js -, a brew's results, or which skill to give up for a new one)
    const picking = () => GM.state === 'buff' || !!(GM.rewardPending && GM.rewardPending.got && !GM.boonAside(GM.rewardPending)) || (GM.state === 'modal' && !!(GM._swapOpen || (G.Forge && G.Forge.isOpen()) || (GM.run && GM.run.alch)));
    const kindName = (k) => { if (k === 'hall') return '👑 守護者の間'; const T = G.Areas.TYPES[k]; return T ? `${T.icon} ${T.name}` : k; };
    // those the gate waits for: everyone who is not down. (One's own entry in K.players is never told that one is down - core.js handlers.p
    // leaves it be - so for oneself it is the player that is asked. Counted as standing while down, the host could never be 'at the gate',
    // and the rest of the room could not go on without it)
    const standing = () => [...K.players.values()].filter((p) => !(p.id === K.id ? P.dead : p.dead));
    // the guardian's hall opens the same way: everyone in front of its door first (an unseen wall until then)
    // (the last field's ledge lies behind its sliding door: with a door, all gather before the door - at the ledge nobody could come while it is shut)
    const hallZ = (w) => (w.ledgeZ && !w.slideDoor ? w.ledgeZ - 1 : w.arenaD - 2);
    const hallDoor = (w) => {
      if (GM.stage !== 'boss' || !w.arenaD || GM.bossEngaged || w._hall || w._hallOpen) return;
      const z = hallZ(w);
      w._hall = w.addCollider(0, -40, z - 0.3, w.W, 80, z + 0.3, { surf: 'metal', noGrapple: true, navIgnore: true });
      w.hallShut = true;   // (its door, where it has one, shut with it on every screen: fieldgen.js tickDoor - not opened by one's own coming near)
      const g = w.bossGate;   // (a portcullis instead: let down, its bars solid, until the hall opens - hallGate)
      if (g && !w.slideDoor && !w.ledgeZ) { w._hallPc = w.addCollider(g.x - g.w / 2, 0, g.z0, g.x + g.w / 2, 7, g.z1 + 0.2, { surf: 'metal', navIgnore: true }); w._pcK = 0; }
    };
    // the portcullis follows the hall: down (at once, where it was never seen up) while it is shut, drawn up over a second as it opens; the
    // fight's own drop takes it from there (game.js gateDrop)
    const hallGate = (w, dt) => {
      const g = w.bossGate, pc = g && g.pc; if (!pc || w._pcK === undefined || GM.bossEngaged || GM.gateDrop > 0) return;
      const k = w._pcK, to = w.hallShut ? 0 : 1; if (k === to && w._pcSet) return;
      w._pcK = to > k ? Math.min(1, k + dt) : 0; w._pcSet = true; pc.position.y = 5.8 * w._pcK * (2 - w._pcK);
      if (to > k && k === 0) { G.sfx.mech && G.sfx.mech('boltBack', 0, 1.2); G.sfx.rumble && G.sfx.rumble(0.35, 0.8); }
    };
    const hallOpen = (w) => { w._hallOpen = true; w.hallShut = false; if (w._hall) { w._hall.alive = false; w._hall = null; } if (w._hallPc) { w._hallPc.alive = false; w._hallPc = null; } }; // (for good: a wall put back around people walking through traps them inside it)
    // Someone else stepped in first: you are brought along (game.js hallSpot)
    K.toHall = function () {
      const w = G.world;
      if (GM.bossEngaged || !w.arenaCenter) return;
      P.pos.copy(GM.hallSpot(w)); P.vel.set(0, 0, 0); P.grounded = true; P.lastSafe.copy(P.pos);
      // (one who lies outside is brought in as well, to be got up there: one who is down crosses no line of its own. Left out there, a host's
      // guardian never came, with the others shut in its hall; and got up by a lantern it stood before a door shut for the fight)
      if (P.dead) GM.engage();
      K.msg('仲間が守護者の間へ入った');
    };
    K.handlers.hall = function () { if (G.world) hallOpen(G.world); };
    // (a way on where a run stands still, unstuck.js: the host's to see to, by where it has everyone; the guests follow it as ever)
    if (G.Unstuck) {
      const US = G.Unstuck, st0 = US.standing;
      US.auth = () => !K.cpu && (!K.live || (K.role === 'host' && !K.boutOn()));
      US.standing = () => (K.live ? standing().map((p) => (p.id === K.id ? { pos: P.pos, busy: picking() || US.held() } : { pos: p.to || p.pos, busy: !!p.bn || !!p.hb })) : st0());
      US.pass = (kind) => K.go(GM.area + 1, kind);
      US.openHall = () => { hallOpen(G.world); K.send({ t: 'hall' }); };
    }
    K.handlers.at = function (m, from) {
      const rp = K.players.get(from); if (!rp) return;
      if (m.a !== undefined && m.a !== GM.area) return; // (a word from the area before, come after the host moved on: its gates are not these)
      rp.hb = m.h | 0; // (kept back at the gates by a 秘伝の書 of its own: not one who only stands there, unstuck.js)
      const was = rp.at; if ((was || null) === (m.k || null) && (rp.bn | 0) === (m.b | 0)) return;
      rp.at = m.k; rp.bn = m.b | 0;
      if (K.role === 'host') { K.relay({ t: 'at', k: m.k, b: rp.bn, i: from, a: GM.area }, from); announce(rp, was); }
    };
    // a relayed presence carries who it is about
    const at0 = K.handlers.at;
    K.handlers.at = function (m, from) { if (m.i !== undefined && K.role === 'guest') { if (m.i === K.id || (m.a !== undefined && m.a !== GM.area)) return; const rp = K.players.get(m.i); if (rp) { rp.at = m.k; rp.bn = m.b | 0; } return; } at0(m, from); };
    K.handlers.gn = function (m) { K.msg(m.x); };
    // (one who stands there but has something to choose is not said to have left it: the banner says what is waited for)
    const announce = (rp, was) => {
      if ((rp.at || null) === (was || null) || (!rp.at && rp.bn)) return;
      const live = standing(), n = live.filter((p) => p.at).length;
      const x = rp.at ? `${rp.name} が ${kindName(rp.at)} の門に入った（${n}/${live.length}）` : `${rp.name} が門から離れた`;
      K.msg(x); K.send({ t: 'gn', x });
    };
    const banner = () => {
      if (!gateEl) { gateEl = document.createElement('div'); gateEl.id = 'coop-gate'; document.body.appendChild(gateEl); (G.ui.bandLines || (G.ui.bandLines = [])).push(gateEl); } // (stacked over the band: ui.js)
      const live = standing(), n = live.filter((p) => p.at).length, mine = at;
      const kinds = new Set(live.filter((p) => p.at).map((p) => p.at));
      let h = '';
      const bn = live.filter((p) => p.bn), tk = K.talkers ? K.talkers() : [];   // (tk: with someone of an encounter, event.js)
      if (mine && n < live.length && bn.length) h = `⏳ ${bn.map((p) => U.esc(p.name)).join('・')} が選択中（${n}/${live.length}）`;
      else if (mine && n < live.length && tk.length) h = `⏳ ${tk.map(U.esc).join('・')} が話し中（${n}/${live.length}）`;
      else if (mine && n < live.length) h = mine === 'hall' ? `⏳ 全員が扉の前に集まると開く（${n}/${live.length}）` : `⏳ 全員が同じ門に入ると次のエリアへ（${n}/${live.length}）`;
      if (mine && kinds.size > 1) h = `⚠ 行き先が分かれている<small>${[...kinds].map(kindName).join(' / ')}</small>`;
      if (gateEl._h !== h) { gateEl._h = h; gateEl.innerHTML = h; gateEl.style.display = h ? 'block' : 'none'; }
    };
    const held = () => (G.Unstuck && G.Unstuck.held() ? 1 : 0);
    K.onFrame = function (dt) {
      // (the hall of descent has no gates: hall.js)
      if (!G.world || !GM.run || K.hall) return;
      if (G.world !== lastWorld) { lastWorld = G.world; lastArea = null; K._owned = (G.world.interactables || []).filter((it) => it.owner !== undefined); prep(); at = null; choosing = false; for (const p of K.players.values()) { p.at = null; p.bn = p.hb = 0; } }
      hallDoor(G.world);
      if (GM.bossEngaged) hallOpen(G.world);
      hallGate(G.world, dt);
      for (const it of K._owned || []) { const rp = K.players.get(it.owner); it._deadT = rp && isDown(rp) ? (it._deadT || 0) + dt : 0; }
      if (GM.area !== lastArea) { lastArea = GM.area; for (const id of Object.keys(locks)) delete locks[id]; hold = null; pending = null; boxHeld = false; G.ui.trialClock(-1); if (K.clearViz) K.clearViz(); }
      const me = K.players.get(K.id);
      let want = !P.dead && !GM.transitioning ? gateAt(P.pos) : null;
      // (a 秘伝の書 of yours still lying here: held back at the gate, shown where it is - you are not counted as at the gate)
      if (want && want !== 'hall' && G.Tome && G.Tome.gate()) want = null;
      // (a boon's cards put aside: they come up before the gate, and one is chosen first)
      if (want && want !== 'hall' && GM.boonAway().length) { if (GM.state === 'playing') GM.boonGate(); want = null; }
      // (picking: not at the gate until it is chosen - gone through, the others would take this one along with its screen open)
      const busy = picking();
      if (busy) want = null;
      // (a guest's word is said again every second while it stands in a gate or has just left it: lost, or come before the host was in this
      // area, the host would wait for it for good)
      if (K.role === 'guest' && want === at && busy === choosing && (GM.areaCleared || GM.stage === 'boss') && (K._atT = (K._atT || 0) + dt) > 1) { K._atT = 0; K.send({ t: 'at', k: at, b: busy ? 1 : 0, h: held(), a: GM.area }); }
      // (and how everyone stands is said again by the host as often: one who came in, or was still making this area, as the word went out has
      // not heard it - the count at its gate stayed short)
      if (K.role === 'host' && K.live && (GM.areaCleared || GM.stage === 'boss') && (K._atT = (K._atT || 0) + dt) > 1) { K._atT = 0; for (const p of K.players.values()) K.send({ t: 'at', k: p.at || null, b: p.bn | 0, i: p.id, a: GM.area }); }
      if (want !== at || busy !== choosing) {
        const was = at; at = want; choosing = busy; if (me) { me.at = at; me.bn = busy ? 1 : 0; }
        K.send({ t: 'at', k: at, b: busy ? 1 : 0, h: held(), a: GM.area });
        if (K.role === 'host' && me) announce(me, was);
      }
      // (standing in a gate while the others are not all in it: measured, runclock.js)
      if (at && G.RunClock) { const live = standing(); if (!(live.length && live.every((p) => p.at === at))) G.RunClock.gateWait(dt); }
      if (K.role === 'host') {
        K._dhT = (K._dhT || 0) + 1;
        if (K._dhT % 20 === 0) (S.doors || []).forEach((d, i) => { if (d.state === 'closed' && d._shp !== d.hp) { if (d._shp !== undefined) K.send({ t: 'dh', i, hp: Math.round(d.hp), a: GM.area }); d._shp = d.hp; } });
      }
      if (K.role === 'host' && !GM.transitioning) {
        const live = standing();
        if (live.length && live.every((p) => p.at) && new Set(live.map((p) => p.at)).size === 1) {
          const kind = live[0].at;
          if (kind === 'hall') { hallOpen(G.world); K.send({ t: 'hall' }); K.msg('守護者の間の扉が開く'); K.send({ t: 'gn', x: '守護者の間の扉が開く' }); }
          else if (!(K._goT > 0)) { K._goT = 1.5; const x = live.length > 1 ? '全員そろった　まもなく出発' : '次のエリアへ'; K.msg(x); K.send({ t: 'gn', x }); }
          K._goT -= dt;
          if (kind !== 'hall' && K._goT <= 0) { K._goT = 0; K.go(GM.area + 1, kind); }
        } else K._goT = 0;
      }
      banner();
    };
  };
})();
