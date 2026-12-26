'use strict';
// The shop: a ミシック is set out on the stall of its own kind (no armour or skill on the weapons island), the last gun can be sold
// (after a warning: you go on with the melee weapon), and a weapon's price skips the per-visit rise (weapons come unforged).
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9995;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(600);
    await p.eval("G.game.run.freeArea = -1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.area = 17; G.game.enterArea(18, 'shop'); 1");
    await p.until("G.game.stage === 'shop' && !!G.game.shop && G.game.shop.offers.length > 10", 20000);
    await sleep(400);

    // 1. where the ミシック lands, over many restocks (each stall's slots in the round hall: weapons 0-2, skills 3-7, attachments 8-10, consumables 11-13, armour 14-18, boons 19-23)
    const r = await p.eval(`(() => {
      const GM = G.game, S = GM.shop, w = S.w, zone = (i) => (i <= 2 ? 'arms' : i <= 7 ? 'skill' : i <= 10 ? 'attachment' : i <= 13 ? 'item' : i <= 18 ? 'armor' : 'buff');
      const want = (o) => (o.kind === 'weapon' || o.kind === 'melee' ? 'arms' : o.kind === 'ult' ? 'skill' : o.kind === 'relic' ? 'buff' : o.kind);
      const seen = {}, bad = []; let n = 0;
      for (let k = 0; k < 90; k++) {
        S.rerolls = k; GM.fillShop();
        for (const o of S.offers) {
          const myth = o.obj && (o.obj.mythic || o.obj.rarity === 'mythic'); if (!myth) continue;
          n++; const i = w.shopSlots.indexOf(o.slot), z = zone(i); seen[o.kind] = (seen[o.kind] || 0) + 1;
          if (z !== want(o)) bad.push(o.kind + ':' + o.obj.name + '@' + i);
        }
        const arms = S.offers.filter((o) => (o.kind === 'weapon' || o.kind === 'melee') && zone(w.shopSlots.indexOf(o.slot)) === 'arms').length;
        if (arms < 3) bad.push('only ' + arms + ' weapons on the weapons island');
      }
      return { n, seen, bad: bad.slice(0, 6) };
    })()`);
    check(r.n > 10 && !r.bad.length, `every ミシック sits on the stall of its own kind (${r.n} seen: ${JSON.stringify(r.seen)}) ${r.bad.join(', ')}`);

    // 2. weapon prices: no per-visit rise (weapons come unforged: their own price x the area)
    const pr = await p.eval(`(() => { const GM = G.game; GM.run.shopVisits = 6; const d = G.WEAPONS.find((x) => x.rarity === 'legendary' && !x.mythic);
      const got = GM.offerPrice('weapon', d), area = 1 + 0.03 * Math.max(0, GM.area - 1), disc = Math.max(0.3, 1 - G.player.stats.shopDiscount);
      const want = Math.round(d.price * disc * area / 10) * 10, skill = GM.offerPrice('skill', G.SKILLS[0]), skill0 = Math.round(G.SKILLS[0].price * disc * 1.3 * area / 10) * 10;
      return { got, want, skill, skill0 }; })()`);
    check(pr.got === pr.want, `a legendary costs its price x area, with no per-visit rise (${pr.got} / want ${pr.want})`);
    check(pr.skill === pr.skill0, `other wares keep the per-visit rise (${pr.skill} / want ${pr.skill0})`);

    // 3. the shop and the forge show the same damage / DPS as the inventory (与ダメージ and 近接ダメージ included)
    const vw = await p.eval(`(() => {
      const P = G.player, W = G.weapons, GM = G.game; P.stats.dmg = (P.stats.dmg || 0) + 0.6; P.stats.meleeDmg = (P.stats.meleeDmg || 0) + 0.5;
      const pair = (h, label) => { const m = new RegExp(label + ' ([0-9]+) [(]([0-9]+)[)]').exec(h.replace(/<[^>]+>/g, '')); return m ? [+m[1], +m[2]] : null; };
      const md = G.MELEE.find((d) => d.id !== P.melee.def.id && d.id !== (G.BARE_MELEE || 'fists')), gd = G.WEAPONS.find((d) => !P.weapon || d.id !== P.weapon.def.id);
      const sm = GM.describeOffer({ kind: 'melee', obj: md, lv: 0 }).stats, sg = GM.describeOffer({ kind: 'weapon', obj: gd, lv: 0 }).stats;
      const fm = G.Areas.meleeCmpCard(md, 0), fg = G.Areas.gunCmpCard(gd, 0);
      const inv = { mDmg: Math.round(W.meleeStats(P.melee).dmg * W.meleeDmgMul()), mDps: Math.round(W.meleeDps(P.melee)), gDps: P.weapon ? Math.round(W.gunDps(P.weapon)) : 0 };
      const shopM = { dmg: pair(sm, '💥ダメージ'), dps: pair(sm, '📊DPS') }, shopG = pair(sg, '📊DPS'), forgeMd = pair(fm, 'DPS'), forgeG = pair(fg, 'DPS');
      const offM = Math.round(W.meleeStats({ id: md.id, def: md, lv: 0, atts: {} }).dmg * W.meleeDmgMul());
      P.stats.dmg -= 0.6; P.stats.meleeDmg -= 0.5;
      return { inv, shopM, shopG, forgeMd, forgeG, offM, gun: !!P.weapon };
    })()`);
    const eq = (a, b) => !!a && a[1] === b;
    check(eq(vw.shopM.dmg, vw.inv.mDmg) && eq(vw.shopM.dps, vw.inv.mDps) && vw.shopM.dmg[0] === vw.offM, `the shop's melee damage / DPS match the inventory with 与ダメージ・近接ダメージ up (${JSON.stringify(vw.shopM)} / inventory ${JSON.stringify(vw.inv)}, offered ${vw.offM})`);
    check(eq(vw.forgeMd, vw.inv.mDps), `the forge's melee DPS matches the inventory (${JSON.stringify(vw.forgeMd)} / ${vw.inv.mDps})`);
    check(vw.gun && eq(vw.shopG, vw.inv.gDps) && eq(vw.forgeG, vw.inv.gDps), `the shop's and the forge's gun DPS match the inventory (${JSON.stringify(vw.shopG)} ${JSON.stringify(vw.forgeG)} / ${vw.inv.gDps})`);

    // 4. an ultimate on the shelf while you have one: asked first (one press does not swap it); やめる leaves all as it was, 入れ替える buys it
    const ultSet = await p.eval(`(() => { const GM = G.game, P = G.player, S = GM.shop, o = S.offers.find((x) => !x.sold && x.kind === 'skill') || S.offers.find((x) => !x.sold);
      const [a, b] = G.ULTS; P.skills[0] = G.abilities.makeSlot(a.id); o.kind = 'ult'; o.obj = b; o.price = 100; o.free = false; GM.run.coins = 1000; GM._ultO = o;
      G.ui.clearScreen(); GM.state = 'playing'; GM.buyOffer(o); return [a.id, b.id]; })()`);
    await sleep(300);
    const shown = await p.eval("(document.querySelector('#screens') || document.body).textContent.includes('アルティメットを入れ替える')");
    const asked = await p.eval(`G.game.state === 'modal' && G.player.skills[0].id === '${ultSet[0]}' && G.game.run.coins === 1000 && !G.game._ultO.sold`);
    await p.eval("(() => { const c = document.querySelector('#screens :is(.skp, [data-sig=pick-swap]) #c-cancel'); if (c) c.click(); })(); 1");
    await sleep(300);
    const kept = await p.eval(`G.game.state !== 'modal' && G.player.skills[0].id === '${ultSet[0]}' && G.game.run.coins === 1000 && !G.game._ultO.sold`);
    await p.eval("G.game.buyOffer(G.game._ultO); 1");
    await sleep(300);
    await p.eval("(() => { const c = document.querySelector('#screens :is(.skp-slot, [data-sig=pick-swap] .nu-card:not(.np-new))'); if (!c) return; c.click(); if (c.classList.contains('nu-card')) c.click(); })(); 1");
    await sleep(700);
    const swapped = await p.eval(`G.player.skills[0].id === '${ultSet[1]}' && G.game.run.coins === 900 && G.game._ultO.sold`);
    check(shown && asked && kept && swapped, `buying an ultimate over your own asks first: shown ${shown}, nothing done yet ${asked}, やめる keeps it ${kept}, 入れ替える swaps and pays ${swapped}`);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // 5. the counter: pressed twice a thing lies on the table and nothing is paid yet, the rest lie where they lay; pressed twice there it is
    // back in its own place; a whole kind is laid down at once and taken back at once; sold, all of it is paid for together, unasked
    await p.eval(`(() => { const P = G.player, all = G.ARMOR || G.ARMORS || [], plain = all.filter((d) => !(G.ENCH_SLOTS[d.rarity] || 0)), ar = plain.length ? plain : all; for (let i = 0; i < 30; i++) { const d = ar[i % ar.length]; if (d) G.Inv.give(P, 'armor', d.id, 1, { ench: [] }); }
      G.ui.clearScreen(); G.game.state = 'playing'; G.Pawn.open(); return 1; })()`);
    await sleep(400);
    const twice = (grid, uid) => p.eval(`(() => { const e = document.querySelector('#inv-ui .iv-grid[data-grid="${grid}"] .iv-it[data-uid="${uid}"]'); if (!e) return false; const r = e.getBoundingClientRect(), o = { button: 0, buttons: 1, bubbles: true, cancelable: true, clientX: r.left + 8, clientY: r.top + 8, pointerId: 1, pointerType: 'mouse' }; for (let k = 0; k < 2; k++) { e.dispatchEvent(new PointerEvent('pointerdown', o)); window.dispatchEvent(new PointerEvent('pointerup', Object.assign({}, o, { buttons: 0 }))); } return true; })()`);
    const lies = () => p.eval("(() => { const I = G.player.bag.items; return { uids: I.map((o) => o.uid), at: I.map((o) => [o.uid, o.x, o.y].join()).sort().join(' '), laid: G.Pawn.laid().map((o) => o.uid), sum: G.Pawn.sum().v, coins: G.game.run.coins }; })()");
    const uid = await p.eval("G.player.bag.items.find((o) => o.type === 'armor').uid"), a0 = await lies();
    const d1 = await twice('bag', uid); await sleep(500); const a1 = await lies(), t1 = await p.eval("document.querySelector('#inv-ui .ib-tot > p b').textContent");
    const d2 = await twice('cont', uid); await sleep(500); const a2 = await lies();
    check(d1 && d2 && a1.laid.length === 1 && a1.laid[0] === uid && a1.coins === a0.coins && a1.sum > 0 && t1 === a1.sum.toLocaleString('en-US') && a1.uids.every((u) => a0.uids.includes(u)) && a2.at === a0.at && !a2.laid.length, `the counter: pressed twice it is laid down for ${t1}, unpaid; pressed twice there it is back in its place (${a0.uids.length}, ${a1.uids.length}, ${a2.uids.length})`);
    const btn = (k) => p.eval(`(() => { const b = document.querySelector('#inv-ui [data-pw="${k}"]'); if (!b || b.disabled) return false; b.click(); return true; })()`);
    const b1 = await btn('k:armor'); await sleep(300); const a3 = await lies(); const b2 = await btn('back'); await sleep(300); const a4 = await lies();
    check(b1 && b2 && a3.laid.length > 5 && a4.at === a0.at && !a4.laid.length, `the counter: a kind laid down at once (${a3.laid.length}) and all of it back where it was`);
    await btn('k:armor'); await sleep(300); const a5 = await lies(), b3 = await btn('sell'); await sleep(400); const a6 = await lies(), q = await p.eval("!!document.querySelector('#inv-ui .ib-ask')");
    check(b3 && !q && a5.sum > 0 && a6.coins === a5.coins + a5.sum && !a6.laid.length, `the counter: sold together, unasked, for what it said (${a5.sum}, paid ${a6.coins - a5.coins})`);
    await p.eval("G.InvUI.close(); G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // 3. a weapon is asked about, once; the last gun can be sold, after a warning; then you fight with the melee weapon
    await p.eval("(() => { const P = G.player; P.weapons.length = 1; P.wIdx = 0; P.wOrder = null; G.weapons.order(); G.weapons.equip(false); G.ui.clearScreen(); G.game.state = 'playing'; G.Pawn.open(); G.Pawn.lay({ w: P.weapons[0] }); G.Inv.changed(P.bag); })(); 1");
    await sleep(300);
    const laid = await btn('sell'); await sleep(500); // (longer than the guard against the press that asked)
    const warn = await p.eval("(() => { const q = document.querySelector('#inv-ui .iv-card .ib-ask'); return !!q && q.textContent.includes('銃がなくなり') && G.Pawn.laid().length === 1; })()");
    const yes = await btn('a:0'); await sleep(400);
    const after = await p.eval("JSON.stringify({ guns: G.player.weapons.length, melee: !!G.player.meleeMode, laid: G.Pawn.laid().length, held: G.player.bag.items.some((o) => o.type === 'gun') })");
    check(laid && warn && yes && after === JSON.stringify({ guns: 0, melee: true, laid: 0, held: false }), `the last gun sells after a warning and you switch to melee (warning ${warn}, ${after})`);
    await p.eval("G.InvUI.close(); 1");

    check(!p.errs.length, 'no errors' + (p.errs.length ? ': ' + p.errs.slice(-2).join(' | ').slice(0, 300) : ''));
  } catch (e) { check(false, 'crashed: ' + (e && e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nSHOP TEST FAILED (${fails.length})` : '\nSHOP TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
