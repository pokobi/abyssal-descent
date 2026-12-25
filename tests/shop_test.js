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

    // 5. the counter is not made anew: after a sale the kind looked at stays and everything else lies where it lay, the same nodes; a heap
    // asked about and turned down is the heap again, nothing sold
    // (common pieces: every other rarity is given its enchantments (inventory.js fillEnch), and enchanted armour asks before it is sold)
    await p.eval(`(() => { const P = G.player, all = G.ARMOR || G.ARMORS || [], plain = all.filter((d) => !(G.ENCH_SLOTS[d.rarity] || 0)), ar = plain.length ? plain : all; for (let i = 0; i < 30; i++) { const d = ar[i % ar.length]; if (d) G.Inv.give(P, 'armor', d.id, 1, { ench: [] }); }
      G.ui.clearScreen(); G.game.state = 'playing'; G.Pawn.tab = 'all'; G.Pawn._top = {}; G.Pawn.open(); return 1; })()`);
    await sleep(400);
    const kind = (t) => p.eval(`(() => { const x = document.querySelector('.ns-kinds [data-tab="${t}"]'); if (x) x.click(); return !!x; })()`);
    const at = () => p.eval("(document.querySelector('.ns-kinds .on') || { dataset: {} }).dataset.tab");
    await kind('armor'); await sleep(200); const k0 = await at();
    const sale = await p.eval(`(() => { const l = [...document.querySelectorAll('.ns-it:not(.far)')], n0 = l.length, e = l.find((x) => !x.querySelector('.ns-m u')) || l[0], c0 = G.game.run.coins; window.__rest = [...document.querySelectorAll('.ns-it')].filter((x) => x !== e); window.__pos = window.__rest.map((x) => x.style.left + x.style.top);
      e.click(); const on = e.classList.contains('on'), held = G.game.run.coins === c0; e.click(); return { n0, on, held, paid: G.game.run.coins - c0 }; })()`); await sleep(400);
    const left = await p.eval("({ n: document.querySelectorAll('.ns-it:not(.far)').length, same: window.__rest.every((x, i) => x.isConnected && x.style.left + x.style.top === window.__pos[i]) })"), k1 = await at();
    await kind('valuable'); await sleep(200); await kind('armor'); await sleep(200);
    const n1 = await p.eval('G.player.bag.items.length'); await p.eval("(() => { const b = document.querySelector('#pw-bulk-btn'); if (b) b.click(); return !!b; })()"); await sleep(400);
    const askd = await p.eval("!!document.querySelector('.ns-card .ns-q')"); await p.eval("(() => { const c = document.querySelector('#screens #c-cancel'); if (c) c.click(); return !!c; })()"); await sleep(400);
    const back = await p.eval("({ q: !!document.querySelector('.ns-card .ns-q'), heap: !!document.querySelector('#pw-bulk-btn'), n: G.player.bag.items.length })"), k2 = await at();
    check(k0 === 'armor' && sale.on && sale.held && sale.paid > 0 && left.n === sale.n0 - 1 && left.same && k1 === 'armor' && askd && !back.q && back.heap && back.n === n1 && k2 === 'armor', `the counter: the first press chooses, the second sells, the rest lie where they lay; a heap turned down is not sold ${JSON.stringify([k0, sale, left, k1, askd, back, k2])}`);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // 3. the last gun can be sold, after a warning; then you fight with the melee weapon
    await p.eval("(() => { const P = G.player; P.weapons.length = 1; P.wIdx = 0; P.wOrder = null; G.weapons.order(); G.weapons.equip(false); G.ui.clearScreen(); G.game.state = 'playing'; G.Pawn.tab = 'all'; G.Pawn.open(); })(); 1");
    await sleep(300);
    const row = await p.eval("(() => { const e = document.querySelector('.ns-hw'); if (!e) return 'no row'; if (!e.classList.contains('on')) e.click(); if (!/最後の銃/.test(document.querySelector('.ns-card').textContent)) return 'not said'; const b = document.querySelector('.ns-card [data-act=sell]'); if (b) b.click(); return b ? 'clicked' : 'no button'; })()");
    await sleep(500); // (longer than the guard against a double click on two different buttons: UI.quickGuard)
    const warn = await p.eval("(document.querySelector('#screens') || document.body).textContent.includes('最後の銃です。')");
    await p.eval("(() => { const c = document.querySelector('.ns-card [data-act=yes]'); if (c) c.click(); })(); 1");
    await sleep(400);
    const after = await p.eval("JSON.stringify({ guns: G.player.weapons.length, melee: !!G.player.meleeMode })");
    check(row === 'clicked' && warn && after === JSON.stringify({ guns: 0, melee: true }), `the last gun sells after a warning and you switch to melee (${row}, warning ${warn}, ${after})`);

    check(!p.errs.length, 'no errors' + (p.errs.length ? ': ' + p.errs.slice(-2).join(' | ').slice(0, 300) : ''));
  } catch (e) { check(false, 'crashed: ' + (e && e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nSHOP TEST FAILED (${fails.length})` : '\nSHOP TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
