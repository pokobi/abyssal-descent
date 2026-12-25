'use strict';
// Co-op: the travelling merchant's stall (the mini shop after an area is cleared) is one for everyone.
//  - what is on its stands (kind, ware, where each stand is) is the host's roll: a guest never rolls it, it builds the stall from what the
//    host sends (msh). A newcomer, one back after a lost line, or one who came into the area late is sent the stall as it stands, the stands sold out included.
//  - one of each ware for everyone: whoever buys it first has it, and it is gone from every screen. The host decides who is first: a buyer asks (msb), the host
//    holds the stand for them while they choose (a forge, a tome, a weapon to trade in), and the stand is then sold (mss) or let go (msr). Nobody pays before
//    the host has said yes, so one who comes second never loses a coin.
//  - what a ware costs is each player's own, by their own boons (the price is worked out on each screen).
//  - the merchant hall (an area of its own) stays each one's own: only the stall built by G.Areas.spawnMiniShop is shared. The stone machine's three stands on a
//    guardian's road (G.Areas.spawnRoadShop: there from the moment the road is entered, no post-clear stall on a road) are such a stall too, shared the same
//    way (rd: their prices are the road's, G.Areas.miniPrice).
(function () {
  const K = G.Coop;
  const U = G.U;
  const r2 = (v) => Math.round(v * 100) / 100;

  function install() {
    if (K._miniShopOn) return;
    K._miniShopOn = true;
    const GM = G.game, AR = G.Areas, P = G.player;
    let have = null, pend = null, watch = null;
    const isMine = (S) => !!(S && S.mini && S.offers.length);
    const areaOf = (S) => S._msA || GM.area; // (the area the stall was built in: a stall put back from a save has none written on it)
    const cur = (a) => (isMine(GM.shop) && a === GM.area ? GM.shop : null);
    const deny = (msg) => { G.sfx.ui('error'); G.ui.shakeInteract(); G.ui.toastSmall(msg); };
    const nameOf = (id) => { if (id === K.id) return K.name || ''; const rp = K.players.get(id); return rp ? rp.name : ''; };

    // ---------------- the stall as it stands ----------------
    const snap = (quiet) => {
      const S = GM.shop, w = G.world;
      if (!isMine(S) || !w || !w.miniSlots) return null;
      return {
        t: 'msh', a: GM.area, q: quiet ? 1 : 0, rs: S._rs ? 1 : 0, rd: S.road ? 1 : 0,
        // (the third place held a forge level once: always 0 now, kept so the message keeps its shape)
        o: S.offers.map((o) => [o.kind, o.obj.id, 0, w.miniSlots.indexOf(o.slot), r2(o.slot.x), r2(o.slot.y), r2(o.slot.z), o.sold ? 1 : 0]),
      };
    };
    // sold out: the stand goes as it does when you buy it yourself (the sparks, the ring); said in the feed when somebody else bought it
    const markSold = (o, by, quiet) => {
      if (!o || o.sold) return;
      o.sold = true;
      if (o.mesh) {
        if (!quiet) { G.fx.sparks(o.pos, null, 20, 0xffd070, 4); G.fx.ring(o.pos.clone().setY(o.slot.y), 0.8, 0xffd070, 0.5); }
        o.mesh.visible = false;
      }
      if (by !== undefined && by !== K.id && !quiet && K.feed) K.feed(`🛒 <b>${U.esc(nameOf(by))}</b>：${o.obj.icon} ${U.esc(o.obj.name)} を買った`, true);
      // (a choice on that very stand still open on this screen: closed, and said why)
      if (watch && watch.o === o && GM.state === 'modal') { watch = null; GM.resume(); G.ui.toastSmall('🛒 先に買われた'); }
    };
    const applySold = (m) => { const S = cur(m.a); if (!S) return; m.o.forEach((r, k) => { if (r[7]) markSold(S.offers[k], undefined, true); }); };
    // a guest builds the stall from the host's (the same wares on the same stands; the prices by its own boons)
    const build = (m) => {
      const w = G.world;
      if (!w || !w.miniSlots || m.a !== GM.area) return false;
      if (GM.shop) {
        const S = GM.shop;
        if (isMine(S) && S.road && S.offers.some((o, k) => !m.o[k] || o.kind !== m.o[k][0] || o.obj.id !== m.o[k][1])) console.error('coop: the road\'s stands here are not the host\'s', S.offers.map((o) => o.obj.id), m.o.map((r) => r[1]));
        applySold(m); return true;
      }
      if (!w.road) AR.miniPlace(w);
      for (const r of m.o) { const s = w.miniSlots[r[3]]; if (s) Object.assign(s, { x: r[4], y: r[5], z: r[6] }); }
      const preset = m.o.map(([kind, id, , si, , , , sold]) => {
        const obj = G.MidSave.objByKind(kind, id), slot = w.miniSlots[si];
        if (!obj || !slot) return null;
        return { kind, obj, price: AR.miniPrice(kind, obj, !!m.rd), sold: !!sold, slot };
      });
      if (preset.some((o) => !o)) { console.error('coop: a ware of the mini shop is unknown here', m.o); return false; }
      AR.spawnMiniShop(m.rd ? 'road' : false, preset, true);
      if (!GM.shop) return false;
      GM.shop._msA = m.a;
      if (m.q) return true;
      if (!m.rs) { const s0 = w.miniSlots[1] || w.miniSlots[0]; G.fx.smoke(s0 ? U.V(s0.x, s0.y - 0.65, s0.z) : U.V(w.W / 2, 0.5, 12), 14, 1.5, 0x5a4a30, 0.6, 1.2); G.ui.toast('🛒 北の門の前に旅の商人', 'good'); }
      else setTimeout(() => G.ui.toastSmall('🛒 道の脇に商人がいる'), 3200);
      return true;
    };

    // ---------------- who rolls it ----------------
    const sp = AR.spawnMiniShop;
    AR.spawnMiniShop = function (roadside, preset, quiet) {
      if (!K.live || preset) return sp.apply(AR, arguments);
      if (K.role === 'host') {
        const had = GM.shop, r = sp.apply(AR, arguments);
        if (!had && isMine(GM.shop)) { GM.shop._rs = !!roadside; GM.shop._locks = {}; GM.shop._msA = GM.area; const s = snap(quiet); if (s) K.send(s); }
        return r;
      }
      if (GM.shop) return;
      if (have && have.a === GM.area) build(have);
      // (the road's three stands are drawn from the run's seed and the area, as the host draws them: built here with the road itself, not
      // when the host's word of them comes - that can come after the area's, and the world here was then three stands short of the host's)
      else if (roadside === 'road' && G.world && G.world.road) { sp.apply(AR, arguments); if (isMine(GM.shop)) GM.shop._msA = GM.area; }
      K.send({ t: 'mshq', a: GM.area, mk: roadside === true ? 1 : 0 }); // (the stall as it stands now; mk: a stall asked for from the dev menu)
    };
    K.handlers.msh = function (m) {
      if (K.role === 'host') return;
      have = m;
      build(m);
    };
    K.handlers.mshq = function (m, from) {
      if (K.role !== 'host') return;
      const s = snap(true);
      if (s && s.a === m.a) { K.send(s, from); return; }
      if (m.mk && !GM.shop && m.a === GM.area) AR.spawnMiniShop(true);
    };

    // ---------------- buying: the host says who is first ----------------
    const locks = (S) => S._locks || (S._locks = {});
    const affordable = (o) => {
      if (o.free) return true;
      const p = o.kind === 'forge' ? GM.forgeRange()[0] : o.kind === 'tome' ? GM.tomeRange()[0] : o.price;
      return GM.run.coins >= p;
    };
    // the purchase itself, the game's own; then whether it was made (sold) or given up (a choice closed, too few coins, a full bag)
    const finish = (w, sold) => {
      if (watch === w) watch = null;
      clearInterval(w.iv);
      const S = w.S;
      if (K.role === 'host') {
        if (locks(S)[w.i] === 0) delete locks(S)[w.i];
        if (sold && GM.shop === S) K.send({ t: 'msd', a: areaOf(S), i: w.i, by: K.id });
      } else K.send({ t: sold ? 'mss' : 'msr', a: areaOf(S), i: w.i });
    };
    const go = (o, i, S) => {
      const w = { o, i, S, iv: 0 };
      watch = w;
      GM.buyOffer(o);
      const look = () => { if (o.sold) finish(w, true); else if (watch !== w || GM.state !== 'modal') finish(w, false); };
      look();
      if (watch === w) w.iv = setInterval(look, 100);
    };
    GM.offerGate = function (o) {
      const S = GM.shop;
      if (!K.live || !isMine(S) || S.offers.indexOf(o) < 0) return false;
      if (o.sold || !affordable(o)) return false; // (the game's own answer: too few coins)
      if (o.kind === 'forge' && !GM.forgeTargets().length) return false;
      if (o.kind === 'tome' && !GM.tomeTargets().length) return false;
      const i = S.offers.indexOf(o);
      if (K.role === 'host') {
        const l = locks(S)[i];
        if (l !== undefined && l !== 0) { deny('🛒 仲間が選んでいる'); return true; }
        locks(S)[i] = 0;
        go(o, i, S);
        return true;
      }
      if (pend) return true;
      const p = pend = { o, i, S };
      K.send({ t: 'msb', a: areaOf(S), i });
      setTimeout(() => { if (pend === p) pend = null; }, 5000); // (no answer: may be pressed again)
      return true;
    };
    K.handlers.msb = function (m, from) {
      if (K.role !== 'host') return;
      const S = cur(m.a), o = S && S.offers[m.i], l = S && locks(S)[m.i];
      let why = '';
      if (!o || o.sold) why = 'sold';
      else if (l !== undefined && l !== from) why = 'busy';
      if (!why) locks(S)[m.i] = from;
      K.send({ t: 'msk', a: m.a, i: m.i, ok: why ? 0 : 1, why }, from);
    };
    K.handlers.msk = function (m) {
      if (K.role === 'host') return;
      const p = pend;
      // (come too late, nobody waits for it now: the stand is let go again, or it would stay held from the others. Not one being chosen from
      // here at this moment - asked for twice, answered twice)
      if (!p || p.i !== m.i || areaOf(p.S) !== m.a) { if (m.ok && !(watch && watch.i === m.i && areaOf(watch.S) === m.a)) K.send({ t: 'msr', a: m.a, i: m.i }); return; }
      pend = null;
      if (!m.ok) { if (m.why === 'sold') markSold(p.o, undefined, false); deny(m.why === 'busy' ? '🛒 仲間が選んでいる' : '🛒 先に買われた'); return; }
      // (the shop gone meanwhile, or a menu opened: the stand is let go)
      if (GM.shop !== p.S || p.o.sold || GM.state !== 'playing' || P.dead) { K.send({ t: 'msr', a: m.a, i: m.i }); return; }
      go(p.o, p.i, p.S);
    };
    K.handlers.mss = function (m, from) {
      if (K.role !== 'host') return;
      const S = cur(m.a); if (!S) return;
      if (locks(S)[m.i] === from) delete locks(S)[m.i];
      markSold(S.offers[m.i], from, false);
      K.send({ t: 'msd', a: m.a, i: m.i, by: from });
    };
    K.handlers.msr = function (m, from) {
      if (K.role !== 'host') return;
      const S = cur(m.a); if (S && locks(S)[m.i] === from) delete locks(S)[m.i];
    };
    K.handlers.msd = function (m) {
      if (K.role === 'host') return;
      const S = cur(m.a); if (!S || m.by === K.id) return;
      markSold(S.offers[m.i], m.by, false);
    };

    // the road's stands put back as a save midway had them (the host's: midsave.js): every screen told
    const rsy = AR.roadSync;
    AR.roadSync = function () { const r = rsy.apply(AR, arguments); if (K.live && K.role === 'host') { const s = snap(true); if (s) K.send(s); } return r; };

    // a newcomer is sent the stall as it stands; one who leaves lets go of a stand it held
    const cu = K.catchUp;
    K.catchUp = function (to) { if (cu) cu.call(K, to); try { const s = snap(true); if (s) K.send(s, to); } catch (e) { console.error(e); } };
    const ol = K.onLeave;
    K.onLeave = function (rp) {
      try { const S = GM.shop; if (S && S._locks) for (const i of Object.keys(S._locks)) if (S._locks[i] === rp.id) delete S._locks[i]; } catch (e) { console.error(e); }
      if (ol) ol(rp);
    };
  }

  // (put in with the rest of what the players share: sync.js's own install runs first)
  const is0 = K.installSync;
  K.installSync = function () {
    const r = is0.apply(this, arguments);
    try { install(); } catch (e) { console.error(e); }
    return r;
  };
})();
