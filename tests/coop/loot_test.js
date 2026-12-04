'use strict';
// What the players share: chests (all of it to the one who opened it), bodies, things on the ground, the box by the gates, the gate
// rule. Two pages, one machine.
const path = require('path');
const fs = require('fs');
const { serve, launch, sleep } = require('./cdp');
const OUT = process.env.OUT || '';
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8961;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=40&jit=20', room = 'L' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted();   // (the page's boot first: a busy machine can take long over it, and the room is joined meanwhile)
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    await h.eval(off); if (!OUT) await g.eval(off); // (with pictures asked for, the guest's screen is drawn)
    check(await g.eval("document.body.textContent.includes('ノーマル')"), 'the guest sees the difficulty the host chose');
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await g.eval('G.game.dev = { god: true, speed: 1 }; 1');
    await sleep(1500);
    // ---- chests: no screen; all of it to the one who opened it, the host deciding who
    const chestsAt = 'JSON.stringify(G.world.interactables.map((x, i) => x.type === "chest" && !x.trap && !x.locked && x.owner === undefined ? i : -1).filter((i) => i >= 0))';
    const cl = JSON.parse(await h.eval(chestsAt));
    check(cl.length >= 2 && JSON.stringify(cl) === await g.eval(chestsAt), 'both worlds have the same chests ' + JSON.stringify(cl));
    // (as the game opens one, game.js openChest: the host rolls it there; a guest's opening asks the host for its things, sync.js ctake)
    const openOn = (pg, i) => pg.eval(`(() => { const it = G.world.interactables[${i}]; it.opened = true; it.openAnim = 0; if (G.Coop.role === 'host' && !it.cont) it.cont = G.Inv.chestLoot(it.tier); G.game.spillChest(it); return G.Haul.pending(); })()`);
    const stateOf = (pg, i) => pg.eval(`JSON.stringify((() => { const it = G.world.interactables[${i}]; return { opened: !!it.opened, n: it.cont ? it.cont.items.length : -1, taken: !!it.taken }; })())`).then(JSON.parse);
    // (a full bag: what of a chest does not fit stays in the chest, whose screen opens on the screen of the one who opened it only,
    // haul.js H.spill; the rest see it in the chest and may open it as ever, one at a time)
    const fullBag = (pg) => pg.eval(`(() => { const P = G.player, IV = G.Inv, v = G.VALUABLES.find((x) => x.size[0] === 1 && x.size[1] === 1) || G.VALUABLES[0]; P.bag.items = []; for (let y = 0; y < P.bag.rows; y++) for (let x = 0; x < P.bag.cols; x++) P.bag.items.push(Object.assign(IV.make('valuable', v.id, 1), { x, y })); IV.changed(P.bag); window.__fo0 = G.Haul.fullOpens; return 1; })()`);
    const fullOf = (pg, i) => pg.eval(`JSON.stringify((() => { const it = G.world.interactables[${i}]; return { opens: G.Haul.fullOpens - (window.__fo0 || 0), inv: G.InvUI.isOpen(), mine: G.Inv.openSrc === it, n: it.cont ? it.cont.items.length : -1 }; })())`).then(JSON.parse);
    const unfill = (pg) => pg.eval('(() => { G.InvUI.close(); G.player.bag.items = []; G.Inv.changed(G.player.bag); G.ui.clearScreen(); G.game.state = "playing"; })(); 1');
    const fullCheck = async (who, opener, other, i) => {
      await opener.until('G.Haul.pending() === 0', 8000).catch(() => {});
      await opener.until('G.InvUI.isOpen() && !!G.Inv.openCont', 4000).catch(() => {});
      const A = await fullOf(opener, i);
      if (!A.opens) { check(false, `${who}: what did not fit the full bag opens the chest (${JSON.stringify(A)})`); return 0; }
      await other.until(`(G.world.interactables[${i}].cont || { items: [] }).items.length === ${A.n}`, 4000).catch(() => {});
      const B = await fullOf(other, i);
      check(A.inv && A.mine && A.n > 0 && B.opens === 0 && !B.inv, `${who} opens a chest into a full bag: that chest opens on that screen only, with what was left in it (${JSON.stringify([A, B])})`);
      check(B.n === A.n, `the other sees what was left in the chest (${A.n} / ${B.n})`);
      return A.n;
    };
    // the other opens the chest with what was left in it, as a chest was always opened (one at a time: once the opener has closed it)
    const reopen = async (who, pg, i, n) => {
      // (far: the test does not walk there - walking away would close it, invui.js UIV.tick)
      await pg.eval(`(() => { const it = G.world.interactables[${i}]; it.far = true; G.InvUI.open(it.cont, it); })(); 1`);
      await pg.until('G.InvUI.isOpen() && !!G.Inv.openCont', 4000).catch(() => {});
      const R = JSON.parse(await pg.eval(`JSON.stringify((() => { const it = G.world.interactables[${i}]; return { inv: G.InvUI.isOpen(), mine: G.Inv.openSrc === it, n: G.Inv.openCont ? G.Inv.openCont.items.length : -1 }; })())`));
      check(R.inv && R.mine && R.n === n, `${who} opens that chest and finds what was left (${JSON.stringify(R)})`);
      await pg.eval(`(() => { G.InvUI.close(); G.world.interactables[${i}].far = false; G.ui.clearScreen(); G.game.state = "playing"; })(); 1`);
    };
    // (the host fills a chest with three small valuables: none of them goes into a pocket or on the body, so none fits a full bag)
    const stuff = (i) => h.eval(`(() => { const it = G.world.interactables[${i}], IV = G.Inv, vs = G.VALUABLES.filter((x) => x.size[0] * x.size[1] === 1).sort((a, b) => b.value - a.value); const c = IV.container(5, 4, '上等な宝箱', 'chest'); c.items = vs.slice(0, 3).map((v) => IV.make('valuable', v.id, 1)); it.cont = c; return 1; })()`);
    if (cl.length >= 2) {
      await h.eval('window.__fo0 = G.Haul.fullOpens; 1'); await g.eval('window.__fo0 = G.Haul.fullOpens; 1');
      await fullBag(h); await stuff(cl[0]); await stuff(cl[1]);
      const o0 = +(await g.eval('G.Haul.beads.other'));
      const hp = +(await openOn(h, cl[0]));
      check(hp > 0 && !(await h.eval('G.InvUI.isOpen()')), `the host opens a chest: no screen, its things spring out to the host (${hp})`);
      await sleep(700);
      const hLeft = await fullCheck('the host', h, g, cl[0]); await unfill(h);
      const gs = await stateOf(g, cl[0]);
      check(gs.opened && gs.n === hLeft, `the guest sees it open, with only what did not fit the host's bag (${JSON.stringify(gs)})`);
      if (hLeft > 0) await reopen('the guest', g, cl[0], hLeft);
      check(+(await g.eval('G.Haul.beads.other')) - o0 >= hp, 'and sees the things fly to the host');
      // the guest opens another: the host hands it all over
      await h.eval('window.__fo0 = G.Haul.fullOpens; 1'); await fullBag(g);
      await openOn(g, cl[1]);
      await g.until('G.Haul.pending() > 0', 5000).catch(() => {});
      const gp = +(await g.eval('G.Haul.pending()'));
      const hs = await stateOf(h, cl[1]);
      check(gp > 0 && hs.taken && hs.n === 0, `the guest opens one: the host gives the guest all of it and keeps none (${gp} / ${JSON.stringify(hs)})`);
      await g.until('G.Haul.pending() === 0', 8000).catch(() => {});
      check(+(await g.eval('G.Haul.pending()')) === 0, 'what came to the guest has come in');
      const gLeft = await fullCheck('the guest', g, h, cl[1]); await unfill(g);
      if (gLeft > 0) await reopen('the host', h, cl[1], gLeft);
      // both at once: the host is first, the guest finds it empty (nothing twice, nothing lost)
      if (cl.length >= 3) {
        const gp0 = +(await g.eval('G.Haul.beads.me')), hp0 = +(await h.eval('G.Haul.beads.me'));
        await Promise.all([openOn(h, cl[2]), openOn(g, cl[2])]);
        await sleep(1200);
        const hgot = +(await h.eval('G.Haul.beads.me')) - hp0, ggot = +(await g.eval('G.Haul.beads.me')) - gp0;
        const hs2 = await stateOf(h, cl[2]);
        // (the host's own opening is done on the spot, so the guest's ask finds it taken)
        check(hs2.taken && hs2.n === 0 && hgot > 0 && ggot === 0, `two open it at once: one of them gets it all, nothing twice (host ${hgot}, guest ${ggot})`);
      }
    }
    // ---- the ground
    await h.eval("G.Inv.dropToGround(G.Inv.make('item', 'h_bandage', 1), G.player.pos.clone()); 1");
    await sleep(600);
    check(await g.eval('G.Inv.ground.length === 1 && !!G.Inv.ground[0].gid'), 'an item dropped by the host lies on the guest ground too');
    await g.eval('G.Inv.pickUp(G.Inv.ground[0]); 1');
    await sleep(600);
    check(await h.eval('G.Inv.ground.length === 0'), 'picked up by the guest, gone for the host');
    await g.eval("G.Inv.dropToGround(G.Inv.make('item', 'h_medkit', 1), G.player.pos.clone()); 1");
    await sleep(600);
    check(await h.eval('G.Inv.ground.length === 1'), 'an item dropped by the guest lies on the host ground');
    // ---- a body
    await h.eval('(() => { const e = G.enemies.list.find((x) => x.alive && x._nid && !x.custom); window.__eid = e ? e._nid : 0; if (e) { e.noReward = false; G.combat.damageEnemy(e, 1e6, { src: "bullet" }); } })(); 1');
    await sleep(1200);
    const eid = +(await h.eval('window.__eid'));
    check(eid > 0 && await h.eval(`G.Inv.corpses.some((x) => x.e._nid === ${eid})`) && await g.eval(`G.Inv.corpses.some((x) => x.e && x.e._nid === ${eid})`), 'the body is there on both sides');
    // what it carried is each player's own: each screen rolls its own share of it (haul.js), cut by the extra foes more players bring
    const sh = [await h.eval('G.Haul.share()'), await g.eval('G.Haul.share()')];
    // (the foes as drawn for one over the foes there are now: host.js scaleFoes; 1 / 1.6 but for the rounding and the ceiling)
    const k0 = await h.eval('G.game.objective && G.game.objective.waves ? G.Coop._lootK.k : 1 / 1.6');
    check(sh.every((v) => Math.abs(v - k0) < 1e-9) && k0 > 0.5 && k0 < 0.9, `each one's share of a foe is cut to what playing alone would give (${sh.map((v) => v.toFixed(3)).join(' / ')})`);
    check(await h.eval(`typeof G.Inv.corpses.find((x) => x.e._nid === ${eid}).cont === 'undefined'`), 'a body holds nothing to search');
    // ---- what comes in: beads to the host on the guest's screen too, the host's box by the gates for both
    await g.eval(`(() => { const P = G.player, hp = G.Coop.players.get(0).pos; P.pos.set(hp.x, hp.y, hp.z + 7); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.08; })(); 1`);
    await sleep(300);
    const o0 = +(await g.eval('G.Haul.beads.other'));
    const HB = JSON.parse(await h.eval(`(() => {
      const P = G.player, IV = G.Inv, v = G.VALUABLES.find((x) => x.size[0] === 1 && x.size[1] === 1) || G.VALUABLES[0];
      P.bag.items = []; for (let y = 0; y < P.bag.rows; y++) for (let x = 0; x < P.bag.cols; x++) if (y || x > 2) P.bag.items.push(Object.assign(IV.make('valuable', v.id, 1), { x, y }));
      IV.changed(P.bag); P.armLock = { head: true, chest: true, legs: true, hands: true, feet: true };
      const at = P.pos.clone().setY(P.pos.y + 1).setZ(P.pos.z + 3.5), list = [];
      for (const r of ['common', 'uncommon', 'rare', 'epic', 'legendary']) for (const x of G.VALUABLES.filter((q) => q.rarity === r && q.size[0] * q.size[1] <= 2).slice(0, 3)) list.push(IV.make('valuable', x.id, 1));
      window.__m0 = G.Haul.beads.me; window.__b0 = G.Haul.beads.box; window.__x0 = (() => { const b = G.Haul.boxes.find((x) => x.mine); return b ? b.cont.items.length : 0; })();
      G.Haul.owed = list.map((it) => ({ it, at })); G.Haul.pay();
      return JSON.stringify({ things: list.length });
    })()`));
    // (each thing is in the bag only when it reaches the host; what does not fit flies on to the box and is in it on arrival)
    await h.until('G.Haul.pending() === 0', 10000).catch(() => {});
    Object.assign(HB, JSON.parse(await h.eval(`JSON.stringify((() => { const b = G.Haul.boxes.find((x) => x.mine); return { n: G.Haul.beads.me - __m0 + G.Haul.beads.box - __b0, me: G.Haul.beads.me - __m0, box: (b ? b.cont.items.length : 0) - __x0, boxAll: b ? b.cont.items.length : 0 }; })())`)));
    if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await sleep(700); await g.shot(path.join(OUT, 'coop_beads.png')); }
    await sleep(2500);
    const GB = JSON.parse(await g.eval(`JSON.stringify({ n: G.Haul.beads.other - ${o0}, box: (() => { const b = G.Haul.boxes.find((x) => !x.mine && x.owner === 0); return b ? { n: b.cont.items.length, ring: '#' + b.ring.material.color.getHexString(), col: G.Coop.colOf(0), name: b.cont.name } : null; })() })`));
    console.log('      host', JSON.stringify(HB), 'guest', JSON.stringify(GB));
    check(HB.me > 0 && HB.box > 0 && GB.n === HB.n, `the host's things fly in on the guest's screen too, one bead a thing (${GB.n} / ${HB.n})`);
    check(GB.box && GB.box.n === HB.boxAll && GB.box.ring === GB.box.col.toLowerCase(), `the host's box stands on the guest's screen, in the host's colour, with its ${HB.box} things`);
    // the guest opens the host's box (one at a time, as a chest) and takes one thing
    await g.eval(`(() => { const P = G.player, b = G.Haul.boxes.find((x) => !x.mine && x.owner === 0); P.pos.set(b.pos.x, b.pos.y - 0.5, b.pos.z + 3); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.3; })(); 1`);
    await sleep(800);
    if (OUT) await g.shot(path.join(OUT, 'coop_box.png'));
    await g.eval(`(() => { const b = G.Haul.boxes.find((x) => !x.mine && x.owner === 0); G.InvUI.open(b.cont, b); })(); 1`);
    await g.until('G.InvUI.isOpen()', 4000).catch(() => {});
    check(await g.eval('G.InvUI.isOpen()'), "the guest can open the host's box");
    await h.eval(`(() => { const b = G.Haul.boxes.find((x) => x.mine); G.InvUI.open(b.cont, b); })(); 1`);
    await sleep(500);
    check(await h.eval('!G.InvUI.isOpen()'), 'a box someone has open cannot be opened by another');
    await g.eval(`(() => { const b = G.Haul.boxes.find((x) => !x.mine && x.owner === 0), it = b.cont.items[0]; G.Inv.remove(b.cont, it); G.Inv.put(G.player.bag, it); G.InvUI.close(); })(); 1`);
    await sleep(800);
    check(+(await h.eval('(() => { const b = G.Haul.boxes.find((x) => x.mine); return b ? b.cont.items.length : 0; })()')) === HB.boxAll - 1, 'what the guest took from it is gone from the host\'s box');
    // ---- the gate
    await h.eval('for (const e of G.enemies.list) if (e.alive) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: "clear" }, 0); } G.game.clearArea(); G.ui.clearScreen(); G.game.state = "playing"; 1');
    await g.until('G.game.areaCleared', 8000);
    await sleep(1500);
    const toGate = (who) => who.eval('(() => { G.ui.clearScreen(); G.game.state = "playing"; const w = G.world, ex = w.exits.find((x) => x.open); const t = w.triggers.find((q) => q.kind === "exit" && q.exit === ex); const r = t._r; G.player.pos.set((r.x0 + r.x1) / 2, G.player.pos.y, (r.z0 + r.z1) / 2); G.player.vel.set(0, 0, 0); return !!ex; })()');
    check(await toGate(h), 'the gate is open');
    await sleep(2500);
    check(await h.eval('G.game.area === 1') && await g.eval('G.game.area === 1'), 'one player in the gate does not move anyone');
    check(await g.eval('(document.getElementById("coop-msg").textContent + document.getElementById("coop-hud").textContent).includes("門")'), 'the guest was told the host is at the gate');
    await toGate(g);
    await g.until('G.game.area === 2', 20000);
    check(await h.eval('G.game.area === 2'), 'everyone in the gate: both go on');
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 3).join(' | '));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 3).join(' | '));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nLOOT TEST FAILED (${fails.length})` : '\nLOOT TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
