'use strict';
// Mid-area save: snapshots the live state of the current area every few seconds (and when the tab is hidden/closed).
// Normal areas resume exactly where you were (enemies, waves, chests, shop, anomalies...). Boss areas resume at the fortress gate.
// Transient things (projectiles in flight, telegraphs, particles) are not saved.
(function () {
  const MS = (G.MidSave = {});
  const U = G.U;
  const V = G.U.V;
  let GM, P;
  const r2 = (v) => Math.round(v * 100) / 100;
  const vec = (p) => [r2(p.x), r2(p.y), r2(p.z)];

  MS.init = function () {
    GM = G.game; P = G.player;
    setInterval(() => MS.tick(), 3000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) MS.tick(true); });
    window.addEventListener('pagehide', () => MS.tick(true));
    window.addEventListener('beforeunload', () => MS.tick(true));
  };
  // (hold: a reason from outside not to write one now - an area whose foes were made for more than one player)
  MS.hold = null;
  MS.canSave = () => !(MS.hold && MS.hold()) && GM && !GM.tutorial && G.world && GM.run && !GM.run.dev && !(G.Dev && G.Dev.on()) && GM.area && !GM.transitioning && !P.dead && ['playing', 'paused', 'resuming', 'modal', 'inv'].includes(GM.state) && GM.stage && GM.stage !== 'title' && !GM._restoring && !(GM._boonDue > performance.now()) && !(GM._shopDue > performance.now()) && !(GM._swapOpen && GM.state === 'modal');
  MS.tick = function () {
    if (!MS.canSave()) return;
    const t0 = performance.now();
    const d = GM.loadRun(); if (!d || d.area !== GM.area) return;
    const t1 = performance.now();
    try { d.mid = G.U.plain(MS.snapshot(), 'mid'); } catch (e) { console.error(e); return; } // (a fault in taking the snapshot is shown, not passed over: saving would stop unseen)
    const t2 = performance.now();
    let str = '', t3 = t2, failed = '';
    try { str = JSON.stringify(d); t3 = performance.now(); localStorage.setItem(GM.runKey(), str); G.save.runRefused = false; } catch (e) { failed = String((e && e.name) || e); G.save.failed(true); /* storage unavailable */ }
    slowNote(d, str, [t0, t1, t2, t3, performance.now()], failed);
  };
  // A save that held the game up is told to the frame-time report (perfmon.js): how long each part of it took, how long what was
  // written is, and - the first time in an area - which parts of it are the longest. (It runs between frames: nothing else shows it.)
  let slowW = null, slowN = 0;
  function slowNote(d, str, t, failed) {
    const all = t[4] - t[0];
    if (!(all > 30 || failed) || !(G.Perf && G.Perf.note)) return;
    if (slowW !== G.world) { slowW = G.world; slowN = 0; }
    if (++slowN > 4) return;
    const ms = (a, b) => Math.round(t[b] - t[a]);
    let big = '';
    if (slowN === 1) {
      const len = (v) => { try { return (JSON.stringify(v) || '').length; } catch (e) { return -1; } };
      const top = (o, pre) => Object.keys(o || {}).map((k) => [pre + k, len(o[k])]);
      const L = top(d, '').filter((q) => q[0] !== 'mid' && q[0] !== 'run').concat(top(d.mid, 'mid.').filter((q) => q[0] !== 'mid.run' && q[0] !== 'mid.player'), top(d.mid && d.mid.run, 'run.'), top(d.mid && d.mid.player, 'player.'));
      big = ' 長い順 ' + L.sort((x, y) => y[1] - x[1]).slice(0, 6).map((q) => q[0] + ' ' + q[1]).join('・');
    }
    G.Perf.note(`中断セーブ ${Math.round(all)}ms（読む ${ms(0, 1)}・集める ${ms(1, 2)}・文字にする ${ms(2, 3)}・書く ${ms(3, 4)}） ${str.length}字${failed ? ' 書けず ' + failed : ''}${big}`);
  }

  // ------------------------------------------------------------------ snapshot
  // (an item in use and not yet in effect is out of the bag already: written down beside it, given back when the run is taken up again)
  const inHand = MS.inHand = () => { const A = G.abilities, id = A && A.usingId, l = id && G.ITEM_BY_ID[id] && G.ItemAnim && G.ItemAnim.left(id); return l && l[0] > 0 ? id : undefined; };
  function objKey(kind, obj) { return obj ? obj.id : null; }
  const serCont = (c) => (c ? { cols: c.cols, rows: c.rows, name: c.name, kind: c.kind, items: c.items.map(G.Inv.ser) } : null);
  const deCont = (o) => {
    if (!o) return null;
    const c = G.Inv.container(o.cols, o.rows, o.name, o.kind);
    for (const s of o.items || []) if (G.Inv.def({ type: s.t, id: s.id })) c.items.push(G.Inv.de(s));
    return c;
  };
  function objByKind(kind, id) {
    if (kind === 'weapon') return G.WEAPON_BY_ID[id];
    if (kind === 'melee') return G.MELEE_BY_ID[id];
    if (kind === 'skill' || kind === 'ult') return G.SKILL_BY_ID[id];
    if (kind === 'armor') return G.ARMOR_BY_ID[id];
    if (kind === 'attachment') return G.ATT_BY_ID[id];
    if (kind === 'item') return G.ITEM_BY_ID[id];
    if (kind === 'buff' || kind === 'relic') return G.BUFF_BY_ID[id];
    if (kind === 'revive') return GM.REVIVE;
    if (kind === 'forge') return GM.SVC_FORGE;
    if (kind === 'tome') return GM.SVC_TOME;
    return null;
  }
  MS.objByKind = objByKind;
  // a shop as it stands: what is on its stands, what is sold, the rerolls, the fountain (put back: restoreShop)
  const shopOf = MS.shopOf = (sh, w) => {
    const slots = sh.mini ? w.miniSlots : w.shopSlots;
    return { lay: sh.mini ? 0 : G.LevelGen.SHOP_LAYOUT, mini: !!sh.mini, fount: sh.fountUsed ? 1 : 0, rerolls: sh.rerolls || 0, offers: sh.offers.map((o) => ({ kind: o.kind, id: objKey(o.kind, o.obj), price: o.price, sold: !!o.sold, free: !!o.free, ench: o.inst ? o.inst.ench : null, main: o.inst ? o.inst.main : null, si: slots ? slots.indexOf(o.slot) : -1 })) };
  };
  MS.snapshot = function () {
    const w = G.world;
    if (G.Areas.roadKeep) G.Areas.roadKeep(); // (the stands of a guardian's road sold out, kept with the run: areas.js)
    const S = { area: GM.area, kind: GM.stage, t: Date.now(), run: GM.run, route: GM.route };
    S.player = Object.assign(GM.playerSnap(), {
      pos: vec(P.pos), yaw: r2(P.yaw), pitch: r2(P.pitch),
      st: Object.assign({}, P.st),
      temps: [...P.temps].filter(([, t]) => t.t < 9000).map(([id, t]) => [id, { t: t.t, max: t.max, mods: t.mods, icon: t.icon, label: t.label, hold: t.hold }]),
      skillCd: P.skills.map((s) => (s ? { cd: s.cd, charges: s.charges, max: s.maxCharges || 0 } : null)),
      grappleCd: P.grappleCd || 0, pileCd: P.pileCd || 0, pileFree: !!P.pileFree, meleeMode: !!P.meleeMode, devour: G.weapons.devour || 0, hand: inHand(),
      mc: G.Rooms2 ? G.Rooms2.mercKeep() : undefined,
    });
    S.cleared = !!GM.areaCleared;
    if (GM.ambushReward) S.ambush = 1; // (the beggar's ambush: beaten off, it leaves a chest - areas.js)
    S.rewardPending = GM.rewardPending || null;
    // chests first: boss areas need them too (the royal chest dropped by the guardian, road chests)
    const chests = w.interactables.filter((i) => i.type === 'chest');
    const base = w.baseChests || 0;
    S.chests = chests.slice(0, base).map((c) => (c.opened ? 1 : c.trap ? 2 : 0)); // 1 opened, 2 trapped (vault mimics)
    S.extraChests = chests.slice(base).map((c) => ({ x: r2(c.pos.x), y: r2(c.pos.y - 0.5), z: r2(c.pos.z), ry: c.mesh ? r2(c.mesh.rotation.y) : 0, tier: c.tier, opened: !!c.opened, trap: !!c.trap, deal: c.deal })); // (deal: an event's, whoever dealt for it has it - game.js spawnChestNear)
    S.pickups = (G.combat.pickups || []).filter((p) => p.m && p.kind !== 'loot').map((p) => ({ kind: p.kind, pos: vec(p.m.position), value: p.value }));
    // what is left inside opened chests, the bodies lying about, things on the floor, and what the fallen carried (owed, or in the box: haul.js)
    S.chestCont = chests.map((c) => serCont(c.cont));
    S.corpses = G.Inv.corpses.filter((c) => c.e && !c.e.removed && c.e.def && G.ENEMY_BY_ID[c.e.def.id]).map((c) => ({ id: c.e.def.id, lv: c.e.level, pos: vec(c.e.pos), yaw: r2(c.e.yaw), sc: Math.round(G.enemies.sizeOf(c.e) * (c.e.elite ? 1.15 : 1) * 1000) / 1000 }));
    if (G.Haul) S.haul = G.Haul.save();
    S.ground = G.Inv.ground.map((g) => Object.assign({ it: G.Inv.ser(g.it) }, G.ItemPhys.saved(g))); // (one still in the air: where it will come to rest)
    if (GM.stage === 'boss') { S.boss = { engaged: !!GM.bossEngaged, left: w.bossLeft }; S.exits = (w.exits || []).map((ex) => ({ type: ex.type || null, open: !!ex.open })); return S; }
    S.elapsed = GM.time - (GM.areaStartT || 0); S.areaDamage = GM.areaDamage || 0; S.areaKills = GM.areaKills || 0; S.areaMods = GM.areaMods;
    S.enrage = { t: GM.enrage.t, lv: GM.enrage.lv, warned: !!GM.enrage.warned }; // the "fight drags on" timer survives a reload (it must not be a way to reset it)
    S.mimicT = GM.mimicT; // (the gold mimic still to come, or come already: the area is set out anew with one to come, and it came again)
    const O = GM.objective;
    if (O) {
      S.obj = {};
      for (const k of ['kind', 'killed', 'total', 'spawned', 'wave', 'waveT', 'waveSize', 'waveKilled', 't', 'marked', 'markKilled', 'targets', 'done', 'placed', 'down', 'owed']) if (O[k] !== undefined && typeof O[k] !== 'function') S.obj[k] = O[k];
      if (O.altars) S.obj.altars = O.altars.map((a) => ({ p: a.p, done: a.done }));
      if (O.save) S.obj.x = O.save(); // (a fight of its own: arena2.js)
    }
    // enemies (regular ones; allies & boss parts are excluded)
    S.enemies = G.enemies.list.filter((e) => e.alive && !e.custom && !e.ally && !e.stalker && e.def && G.ENEMY_BY_ID[e.def.id]).map((e) => ({
      id: e.def.id, lv: e.level, pos: vec(e.pos), yaw: r2(e.yaw), hp: e.hp, maxHp: e.maxHp, shield: e.shield, maxShield: e.maxShield, dmg: e.dmg, speed: e.speed,
      elite: !!e.elite, em: e.eliteMod && e.eliteMod.id, em2: e.eliteMod2 && e.eliteMod2.id, champ: !!e.champion, cursed: !!e.cursed, marked: !!e.marked,
      mut: e.mut ? Object.keys(e.mut) : null, mutRev: !!e.mutRevived, pileRes: e.pileRes || 0, wf: !!e.waveFoe, wn: e.waveNo || 0,
      noReward: !!e.noReward, revived: !!e.revived, split: !!e.split, sc: G.enemies.sizeOf(e), mimic: e.def.id === 'mimic_gold', esc: e.escapeT, gs: !!e.graveSpawn,
    }));
    // world changes
    S.dest = w.destructibles.map((d) => (d.alive ? 1 : 0));
    S.exits = (w.exits || []).map((ex) => ({ type: ex.type || null, open: !!ex.open }));
    if (G.Strata && G.Strata.doors.length) S.doors = G.Strata.saveDoors();
    if (G.Graves && (w.graves || []).length) S.graves = G.Graves.save();
    if (G.Gim && (w.gims || []).length) S.gims = G.Gim.save(); // (which of the field's devices are spent: gimmick.js)
    S.npcs = w.interactables.filter((i) => i.type === 'npc' || i.type === 'shrine').map((i) => !!i.used);
    { const cz = w.interactables.find((i) => i.type === 'cauldron'); if (cz && cz.used) S.cauldron = cz.used; }
    if (GM.shop) {
      S.shop = shopOf(GM.shop, w);
    }
    if (G.Rooms2) S.rooms = { offerN: G.Rooms2.offerN || 0, lots: G.Rooms2.lots && GM.stage === 'auction' ? G.Rooms2.lots.map((l) => ({ sold: l.sold, price: l.price, rival: l.rival })) : null };
    const A = G.Depth.cur;
    if (A && A.list.length) S.anom = { list: A.list.slice(), stalker: !!(A.stalker && A.stalker.alive), stalkT: A.stalkT, meteorT: A.meteorT, fogs: A.fogs ? A.fogs.map((f) => vec(f.g.position)) : null };
    S.trialRestart = GM.stage === 'trial' && !GM.areaCleared;
    return S;
  };

  // ------------------------------------------------------------------ restore
  MS.apply = function (S) {
    const w = G.world;
    GM._restoring = true;
    try {
      // (what the area's start put at the feet for want of room - a boon's grenade - is among what was saved as well: laid down anew below,
      // or there was one more of it each time the run was taken up)
      for (const g of G.Inv.ground.slice()) G.Inv.unground(g);
      // (the run first: what an older save is paid back for things taken out of the game is added to these coins, not overwritten by them)
      GM.run = Object.assign(GM.run, S.run, { combo: 0, lastKillT: -10, multiT: -10 });
      if (S.haul) G.Inv.oldParts(S.player, S.haul.owed, S.haul.box);
      GM.applyPlayerSnap(S.player);
      if (S.route) GM.route = S.route.slice();
      const pl = S.player;
      if (pl.hand && G.ITEM_BY_ID[pl.hand]) G.Inv.give(P, 'item', pl.hand, 1);
      P.st = Object.assign({}, pl.st || {});
      P.temps = new Map((pl.temps || []).map(([id, t]) => [id, Object.assign({}, t)])); G.buffs.emit('onRestore', {}); P.recalc();
      // (the charges' top as saved with them: A.update moves the count by how much the top changed, and a slot made anew starts at the
      // skill's own top. A save from before this has none: its count is held to the slot's top)
      (pl.skillCd || []).forEach((c, i) => { const s = P.skills[i]; if (s && c) { s.cd = c.cd; if (c.max) s.maxCharges = c.max; s.charges = c.max || !s.maxCharges ? c.charges : Math.min(c.charges, s.maxCharges); s.maxCd = G.abilities.cdOf(s); } });
      P.grappleCd = pl.grappleCd || 0; P.pileCd = pl.pileCd || 0; P.pileFree = !!pl.pileFree; G.weapons.devour = pl.devour || 0; // (喰魂の大鎌: its stacks last the area)
      P.hp = Math.min(P.stats.maxHp, pl.hp); P.os = pl.os || 0; P.tShields = (pl.ts || []).map((s) => ({ left: +s.left || 0, t: +s.t || 0 }));
      if (G.Rooms2) G.Rooms2.mercBack(pl.mc); // (it comes up a moment from now: rooms2.js R2.spawnMerc)
      G.weapons.equip(true);
      if (pl.meleeMode) G.weapons.setMelee();
      if (S.kind === 'boss') return applyBoss(S);
      P.pos.set(...pl.pos); P.vel.set(0, 0, 0); P.yaw = pl.yaw; P.pitch = pl.pitch;
      w.depenetrate(P.pos, P.hw, P.height);
      if (G.Arrival) G.Arrival.settle(P); // (not out of the lift chamber yet: back in it, arrival.js)
      GM.areaStartT = GM.time - (S.elapsed || 0); GM.areaDamage = S.areaDamage || 0; GM.areaKills = S.areaKills || 0;
      if (S.areaMods) GM.areaMods = S.areaMods;
      GM.ambushReward = !!S.ambush;
      if (S.mimicT !== undefined) GM.mimicT = S.mimicT;
      if (S.enrage) { const E = GM.enrage; E.t = S.enrage.t || 0; E.lv = S.enrage.lv || 0; E.warned = !!S.enrage.warned; E.dmg = 1 + 0.15 * E.lv; E.tm = 1 + 0.03 * E.lv; }
      // objective / waves
      const O = GM.objective;
      if (O && S.obj && !S.trialRestart) {
        for (const k in S.obj) if (k !== 'altars') O[k] = S.obj[k];
        if (O.load && S.obj.x) O.load(S.obj.x);
        if (O.altars && S.obj.altars) O.altars.forEach((a, i) => { const s = S.obj.altars[i]; if (!s) return; a.p = s.p; a.done = s.done; if (a.done) GM.altarDone(a); else a.fill.scale.setScalar(Math.max(0.01, a.p)); });
      }
      // enemies
      for (const e of G.enemies.list.slice()) if (!e.custom && !e.ally && e.alive) { e.noReward = true; e.alive = false; e.remove && e.remove(); }
      G.enemies.list.splice(0, G.enemies.list.length, ...G.enemies.list.filter((e) => e.custom || e.ally));
      // (a great foe of an elite hunt saved before its guardians came: they stand in its place, hunt.js)
      for (const s of S.enemies || []) if (!s.hunt) restoreEnemy(s);
      // chests, destructibles, pickups
      restoreChests(S);
      (S.dest || []).forEach((alive, i) => { const d = w.destructibles[i]; if (d && !alive && d.alive) G.combat.removeDestructibleSilent(d); });
      restorePickups(S);
      if (S.doors) G.Strata.restoreDoors(S.doors);
      if (S.graves) G.Graves.restore(S.graves);
      if (S.gims && G.Gim) G.Gim.restore(S.gims);
      // NPCs / shrine already used
      const npcs = w.interactables.filter((i) => i.type === 'npc' || i.type === 'shrine');
      (S.npcs || []).forEach((u, i) => { if (npcs[i]) npcs[i].used = u; });
      if (S.cauldron) { const cz = w.interactables.find((i) => i.type === 'cauldron'); if (cz) { cz.used = S.cauldron; if (cz.used >= 2 && G.Areas && G.Areas.extinguishAlchemy) G.Areas.extinguishAlchemy(cz); } }
      if (S.rooms && G.Rooms2) { G.Rooms2.offerN = S.rooms.offerN || 0; if (S.rooms.lots && G.Rooms2.lots) S.rooms.lots.forEach((l, i) => { if (G.Rooms2.lots[i]) Object.assign(G.Rooms2.lots[i], l); }); }
      // anomalies
      G.Depth.endArea();
      if (S.anom) {
        const A = (G.Depth.cur = { list: S.anom.list.filter((id) => G.Depth.ANOM_BY_ID[id]), t: 0 }); // (an anomaly since taken out of the game is dropped)
        for (const id of A.list) G.Depth['start_' + id] && G.Depth['start_' + id](A);
        if (A.list.includes('stalker')) A.stalkT = S.anom.stalker ? 0.5 : (S.anom.stalkT ?? A.stalkT);
        if (S.anom.meteorT !== undefined) A.meteorT = S.anom.meteorT;
        if (A.fogs && S.anom.fogs) A.fogs.forEach((f, i) => { if (S.anom.fogs[i]) f.g.position.set(...S.anom.fogs[i]); });
      } else G.Depth.cur = { list: [], t: 0 };
      // shop
      if (S.shop) restoreShop(S.shop);
      // cleared state: gates open with the same destinations, rewards still owed are offered again
      if (S.cleared) {
        GM.areaCleared = true; if (GM.objective) GM.objective.done = true;
        G.Areas.openGates(true, S.exits.map((e) => e.type));
      }
      P.invulnT = Math.max(P.invulnT || 0, 1.5);
      if (S.rewardPending) { GM.rewardPending = S.rewardPending; GM.rewardIn(900); }
    } finally { GM._restoring = false; }
  };
  function restoreChests(S) {
    const w = G.world;
    const chests = w.interactables.filter((i) => i.type === 'chest');
    (S.chests || []).forEach((st, i) => { const c = chests[i]; if (!c) return; c.trap = st === 2; if (st === 1 || st === true) { if (c.locked) c.opened = true; else openSilently(c); } }); // (the bank's own only count as open: their lids stay down)
    for (const c of S.extraChests || []) { const it = G.Props.chest(w, c.x, c.z, c.y, c.ry, c.tier); it.trap = c.trap; it.deal = c.deal; w.flushDeferred(); if (c.opened) openSilently(it); }
    // what was still inside (opened chests keep their loot; unopened ones roll it when you open them)
    w.interactables.filter((i) => i.type === 'chest').forEach((c, i) => { const o = S.chestCont && S.chestCont[i]; if (c.opened && o) c.cont = deCont(o); });
    for (const s of S.corpses || []) G.Inv.restoreCorpse(s);
    if (G.Haul) G.Haul.load(S.haul);
    for (const g of S.ground || []) { if (G.Inv.def({ type: g.it.t, id: g.it.id })) G.Inv.dropToGround(G.Inv.de(g.it), V(...g.pos), { rest: g }); }
  }
  function restorePickups(S) { for (const p of S.pickups || []) if (p.kind === 'coin' || (p.kind === 'orb' && p.value === GM.HEAL_DROP_K)) { const q = G.combat.spawnPickup(p.kind, V(...p.pos), p.value); if (q && p.kind === 'orb' && GM.orbBack) GM.orbBack(q); } } // (a drop of healing from before they went by your max HP is left out)
  function applyBoss(S) {
    const w = G.world;
    restoreChests(S); restorePickups(S);
    if (G.Areas.roadSync) G.Areas.roadSync(); // (the road's stands as the run has them: GM.run is back now, the road was set out before it)
    if (S.cleared) {
      // guardian already slain: stand in the courtyard with the exits open
      GM.bossEngaged = true; GM.areaCleared = true; GM.bossStartT = 0; GM.dreadLifted = false;
      G.bosses.hideProps(w);
      for (const q of (S.boss && S.boss.left) || []) G.bosses.leaves(w, q, true);
      const c = w.arenaCenter; P.pos.set(c.x, 0, c.z + 10); P.vel.set(0, 0, 0); P.yaw = 0;
      GM.objective = { icon: '👑', text: () => '守護者は倒れた — 次の道を選べ', done: true };
      if (G.Run.isLast(GM.area)) {
        // the last guardian: no road onward, the run ends through the rift of light (it only opens from onBossDefeated, so open it again)
        const at = c.clone().setY(0), grand = G.bosses.forArea(GM.area) === 'sovereign';
        setTimeout(() => { if (GM.stage === 'boss' && GM.areaCleared && !P.dead && !GM.won) G.Rift.open(at, grand); }, 600);
      } else G.Areas.openGates(true, (S.exits || []).map((e) => e.type));
      if (S.rewardPending) { GM.rewardPending = S.rewardPending; GM.rewardIn(900); }
    } else {
      // resume on the landing in front of the fortress gate
      const g = w.bossGate; P.pos.set(g.x, 0, g.z1 + 9); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = 0;
    }
    P.invulnT = Math.max(P.invulnT || 0, 1.5);
  }
  function openSilently(c) {
    c.opened = true; c.openAnim = 1;
    const set = () => { if (c.lid) G.Props.chestPose(c, 99); };   // (open and at rest: the lid back, the hasp hanging, a guardian's lock and chains down)
    if (c.lid) set(); else setTimeout(set, 0);
  }
  function restoreEnemy(s) {
    const def = G.ENEMY_BY_ID[s.id]; if (!def) return;
    // (packChild: one read back brings no other with it - fieldfoes.js E.spawn; those it came with are in the save themselves)
    const e = G.enemies.spawn(def, s.lv, V(...s.pos), { elite: s.elite, scale: s.sc || 1, noSplit: !s.split, packChild: true });
    Object.assign(e, { hp: s.hp, maxHp: s.maxHp, shield: s.shield, maxShield: s.maxShield, dmg: s.dmg, speed: s.speed, yaw: s.yaw, marked: s.marked, noReward: s.noReward, revived: s.revived, mutRevived: s.mutRev, waveFoe: s.wf, waveNo: s.wn });
    if (s.em) e.eliteMod = (G.enemies.ELITE_MODS || []).find((m) => m.id === s.em) || e.eliteMod;
    if (s.em2) e.eliteMod2 = { id: s.em2, icon: { regen: '💚', rage: '😡', fast: '💨' }[s.em2] || '' };
    if (s.cursed) { e.cursed = true; e.makeCurseRing(0x9a30ff); }
    if (s.marked && e.markTarget) e.markTarget(!!s.champ);
    if (s.champ) { e.champion = true; e.makeCurseRing(0xff3018); e.def = Object.assign({}, e.def, { name: '覇者・' + def.name }); }
    const muts = (s.mut || []).filter((id) => G.Depth.MUT_BY_ID[id]); // (a mutation since taken out of the game is dropped, not a save that will not load)
    if (muts.length) { e.mut = {}; for (const id of muts) e.mut[id] = true; e.mutT = U.rand(2, 5); e.mutIcons = muts.map((id) => G.Depth.MUT_BY_ID[id].icon).join(''); e.mutCol = G.Depth.MUT_BY_ID[muts[0]].col; }
    if (s.pileRes) e.pileRes = s.pileRes;
    if (s.gs) { e.graveSpawn = true; e.ignoreCount = true; } // raised by a grave: outside the cap, the waves and the target
    if (s.mimic) { e.escapeT = s.esc || 20; GM.mimic = e; }
    // skip the spawn rise and give the player a breath before they attack
    e.state = 'chase'; e.stateT = 0; if (e.model.inner) e.model.inner.position.y = 0; e.model.group.scale.setScalar(1);
    e.atkCd = Math.max(e.atkCd || 0, 2);
    return e;
  }
  MS.restoreShop = restoreShop;
  function restoreShop(sh) {
    const w = G.world;
    if (!sh.mini && GM.shop) {
      // the merchant hall: rebuild the shelves exactly (shelves saved in a hall of another layout are not put on these: the hall keeps
      // the ones it was stocked with)
      const S = GM.shop;
      S.fountUsed = !!sh.fount; // (the fountain's one draught)
      if ((sh.lay || 0) !== G.LevelGen.SHOP_LAYOUT) { S.rerolls = sh.rerolls || 0; return; }
      for (const o of S.offers) if (o.mesh) w.group.remove(o.mesh);
      w.lightSources = w.lightSources.filter((l) => !l.offer);
      S.rerolls = sh.rerolls || 0;
      S.offers = sh.offers.map((o) => ({ kind: o.kind, obj: objByKind(o.kind, o.id), inst: o.kind === 'armor' && G.ARMOR_BY_ID[o.id] ? G.Inv.make('armor', o.id, 1, { ench: o.ench || [], main: o.main || null }) : null, price: o.price, sold: o.sold, free: o.free, slot: w.shopSlots[o.si] })).filter((o) => o.obj && o.slot);
      for (const o of S.offers) { GM.buildPedestal(o, w); if (o.sold) o.mesh.visible = false; }
      return;
    }
    if (sh.mini && w.miniSlots) {
      const preset = sh.offers.map((o) => ({ kind: o.kind, obj: objByKind(o.kind, o.id), price: o.price, sold: o.sold, slot: w.miniSlots[o.si] })).filter((o) => o.obj && o.slot);
      G.Areas.spawnMiniShop(false, preset, true);
    }
  }
})();
