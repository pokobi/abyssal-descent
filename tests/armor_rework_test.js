'use strict';
// The armour rework (data_armor.js, inventory.js, forge.js):
//  - enchantment slots fixed by rarity (0/1/2/3/4/4), no kind twice, every value inside its rarity's band of its kind's range (G.enchantBand)
//  - a main on every piece, of its part's pool (G.mainPool); no fixed effects; no enchantment of the main's kind
//  - the armour workshop's re-roll: three new kinds (none the piece already has), the price the rarity's base x1.5 per earlier re-roll,
//    the count kept on the piece; on the screen: a slot, three candidates and "keep", the keep leaving the piece as it was
//  - a piece at 0 durability breaks: it stays on, adds no defence, no main, no enchantment; a repair (the workshop's, the
//    armourer's, a kit) brings it all back
//  - a save carries broken and the re-roll count; an older piece (fewer slots, a value outside today's range, 0 durability) loads
//  - the merchant's stand of kind 'forge' is one re-roll at the workshop's price
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9993;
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
    await p.eval(`G.ui.clearScreen(); G.game.state = 'playing';
      window.__reset = () => { const P = G.player, IV = G.Inv; for (const k in P.equip) P.equip[k] = null; P.armLock = {}; P.bag.items = []; IV.ground.length = 0; IV.changed(P.bag); P.recalc(); G.game.run.coins = 1000000; };
      1`);

    // (1) slots by rarity, no kind twice, values inside the range
    let r = await p.eval(`(() => { const out = { n: {}, dup: 0, out: 0, made: 0 };
      for (const d of G.ARMOR) for (let k = 0; k < 6; k++) { const it = G.Inv.makeArmor(d.id); out.made++;
        (out.n[d.rarity] = out.n[d.rarity] || new Set()).add(it.ench.length);
        if (new Set(it.ench.map((e) => e.id)).size !== it.ench.length) out.dup++;
        for (const e of it.ench) { const E = G.ENCHANT_BY_ID[e.id]; const b = E && G.enchantBand(E, d.rarity); if (!E || e.v < b[0] - 1e-9 || e.v > b[1] + 1e-9) out.out++; } }
      out.n = Object.fromEntries(Object.entries(out.n).map(([k, s]) => [k, [...s]])); return out; })()`);
    console.log('     slots', JSON.stringify(r.n));
    const want = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4, mythic: 4 };
    check(Object.keys(want).every((k) => r.n[k] && r.n[k].length === 1 && r.n[k][0] === want[k]), 'every piece has its rarity\'s slots: common 0, uncommon 1, rare 2, epic 3, legendary 4, ミシック 4');
    check(r.dup === 0 && r.out === 0, `no kind twice on a piece, every value in its range (${r.made} pieces; ${r.dup} doubled, ${r.out} out of range)`);

    // (2) the main: one of the part's pool on every piece, no fixed effects, no enchantment of its kind
    r = await p.eval(`(() => { const bad = []; let overlap = 0, fixed = 0;
      for (const d of G.ARMOR) { if (d.fixed) fixed++; for (let k = 0; k < 6; k++) { const it = G.Inv.makeArmor(d.id);
        if (!it.main || !G.mainPool(d.slot).some((m) => m.id === it.main.id)) bad.push(d.id + ':' + JSON.stringify(it.main));
        overlap += it.ench.filter((e) => G.enchClash(it.main, e)).length; } }
      return { bad: bad.slice(0, 4), nb: bad.length, overlap, fixed }; })()`);
    check(r.nb === 0 && r.fixed === 0, `a main of its part's pool on every piece, no fixed effects (${r.nb} wrong ${r.bad.join(' ')}; ${r.fixed} with fixed effects)`);
    check(r.overlap === 0, `no enchantment of the main's kind (${r.overlap})`);

    // (3) the re-roll: three new kinds, the price, the count
    r = await p.eval(`(() => { __reset(); const P = G.player, FG = G.Forge, GM = G.game, it = G.Inv.makeArmor('ar_chest_plate_legendary'); P.equip.chest = it; P.recalc();
      const c0 = FG.rerollCost(it), w0 = GM.price(G.REROLL_BASE.legendary, true), coins0 = GM.run.coins;
      const others = it.ench.slice(1).map((e) => e.id), cands = FG.roll(it, 0);
      const paid = coins0 - GM.run.coins, c1 = FG.rerollCost(it), w1 = GM.price(G.REROLL_BASE.legendary * 1.5, true);
      const ids = cands.map((e) => e.id), clash = ids.filter((id) => others.includes(id)).length + cands.filter((e) => G.enchClash(it.main, e)).length;
      FG.apply(it, 0, cands[1]); const took = it.ench[0].id === cands[1].id && it.ench[0].v === cands[1].v;
      FG.roll(it, 2); const c2 = FG.rerollCost(it), w2 = GM.price(G.REROLL_BASE.legendary * 2.25, true);
      return { n: cands.length, distinct: new Set(ids).size, clash, c0, w0, paid, c1, w1, c2, w2, rr: it.rr, took, slots: it.ench.length }; })()`);
    console.log('     re-roll', JSON.stringify(r));
    check(r.n === 3 && r.distinct === 3 && r.clash === 0, `a re-roll draws three different kinds, none the piece's other slots have (${r.n} / ${r.distinct} / clash ${r.clash})`);
    check(r.c0 === r.w0 && r.paid === r.c0, `the first re-roll costs the rarity's base risen with depth (${r.c0} / want ${r.w0}, paid ${r.paid})`);
    check(r.c1 === r.w1 && r.c2 === r.w2 && r.rr === 2, `each re-roll makes the next x1.5 (${r.c1} / ${r.w1}, ${r.c2} / ${r.w2}), counted on the piece (${r.rr})`);
    check(r.took && r.slots === 4, 'the chosen candidate takes the slot, the slots stay four');

    // (4) the workshop's screen: a slot, three candidates and keep; keep leaves the piece as it was; no skill tab
    r = await p.eval(`(() => { __reset(); const P = G.player, it = G.Inv.makeArmor('ar_head_chain_epic'); P.equip.head = it; P.recalc(); G.Areas.useForge();
      const tabs = [...document.querySelectorAll('#screens .ns-top [data-tab]')].map((t) => t.dataset.tab).join(',');
      const sel = [...document.querySelectorAll('#screens .ns-tile')].findIndex((b) => b.classList.contains('on'));
      document.querySelector('#screens [data-slot="1"]').click(); const before = JSON.stringify(it.ench[1]);
      document.getElementById('fg-roll').click();
      const cands = document.querySelectorAll('#screens .ns-cand:not(.keep)').length, keep = !!document.querySelector('#screens .ns-cand.keep');
      { const k = document.querySelector('#screens .ns-cand.keep'); k.click(); k.click(); }
      const after = JSON.stringify(it.ench[1]), title = document.querySelector('#screens .nu-ttl').textContent;
      document.getElementById('c-cancel').click();
      return { tabs, sel, cands, keep, same: before === after, rr: it.rr, title, state: G.game.state, shut: !document.querySelector('#screens [data-sig="forge"]') }; })()`);
    console.log('     screen', JSON.stringify(r));
    check(r.tabs === 'ench,fix' && /防具工房/.test(r.title), `the workshop: called 防具工房, the re-roll and the repair only (tabs ${r.tabs}, 「${r.title}」)`);
    check(r.sel === 0 && r.cands === 3 && r.keep, 'on the screen: the piece chosen, three candidates and a keep');
    check(r.same && r.rr === 1, 'keep: the slot as it was, the re-roll still counted');
    check(r.state !== 'modal' && r.shut, `leaving shuts the screen (${r.state})`);

    // (5) broken: stays on, does nothing; repairs bring it back
    r = await p.eval(`(() => { __reset(); const P = G.player, IV = G.Inv, it = IV.makeArmor('ar_chest_plate_legendary'); it.main = { id: 'hp' }; G.armorFix(it); P.equip.chest = it; P.recalc();
      const def0 = P.stats.defense, hp0 = P.stats.maxHp, mods0 = Object.keys(IV.pieceMods(it)).length; it.dur = 1; IV.wear(P, P.stats.maxHp * 20);
      const o = { on: P.equip.chest === it, broken: !!it.broken, dur: it.dur, def0, def1: P.stats.defense, hp0, hp1: P.stats.maxHp, mods0, mods1: Object.keys(IV.pieceMods(it)).length };
      const ser = IV.ser(it), back = IV.de(JSON.parse(JSON.stringify(ser))); o.serB = ser.b; o.deBroken = !!back.broken;
      G.Forge.repair([it]); o.fixBroken = !!it.broken; o.def2 = P.stats.defense; o.full = IV.durFrac(it);
      it.dur = 1; IV.wear(P, P.stats.maxHp * 20); IV.repair(P, 'equip', 1); o.armourer = !it.broken && P.stats.defense === def0;
      it.dur = 1; IV.wear(P, P.stats.maxHp * 20); const kit = IV.make('item', 'u_repair', 1); IV.put(P.bag, kit); o.kitGain = IV.useKit(P, kit, P.bag, it); o.kit = !it.broken && P.stats.defense === def0;
      return o; })()`);
    console.log('     broken', JSON.stringify(r));
    check(r.on && r.broken && r.dur === 0, 'at 0 durability the piece breaks and stays on');
    check(r.def1 < r.def0 && r.hp1 < r.hp0 && r.mods0 > 0 && r.mods1 === 0, `broken: no defence (${r.def0} → ${r.def1}), no main (max HP ${r.hp0} → ${r.hp1}), no enchantment`);
    check(r.serB === 1 && r.deBroken, 'a save carries it broken');
    check(!r.fixBroken && r.def2 === r.def0 && r.full === 1, 'the workshop\'s repair mends it: whole again, the defence back');
    check(r.armourer, 'the armourer\'s repair mends it too');
    check(r.kit, `and a repair kit (${r.kitGain})`);

    // (6) a spare goes on for a broken piece (not locked), the broken one to the bag
    r = await p.eval(`(() => { __reset(); const P = G.player, IV = G.Inv, it = IV.makeArmor('ar_feet_chain_rare'); it.dur = 1; P.equip.feet = it; IV.noAuto = true; const sp = IV.makeArmor('ar_feet_leather_common'); IV.put(P.bag, sp); IV.noAuto = false; P.recalc();
      IV.wear(P, P.stats.maxHp * 20); return { on: P.equip.feet === sp, inBag: P.bag.items.includes(it), broken: !!it.broken }; })()`);
    check(r.on && r.inBag && r.broken, 'a broken piece is swapped for a spare in the bag, and goes to the bag still broken');

    // (7) an older piece: fewer slots than today, a value outside today's range, 0 durability
    r = await p.eval(`(() => { __reset(); const IV = G.Inv, E = G.ENCHANTS.find((e) => !e.perEl), v = E.max * 3;
      const old = { t: 'armor', id: 'ar_legs_scale_legendary', n: 1, x: 0, y: 0, r: 0, e: [{ id: E.id, v }], d: 0 };
      const it = IV.de(old); const ids = it.ench.map((e) => e.id);
      const s2 = IV.ser(it), again = IV.de(JSON.parse(JSON.stringify(s2)));
      return { n: it.ench.length, kept: it.ench[0].id === E.id && it.ench[0].v === v, dup: new Set(ids).size !== ids.length, broken: !!it.broken, again: again.ench.length === 4 && again.ench[0].v === v && !!again.broken, text: G.enchantText(it.ench[0]).length > 0, unknown: G.enchantText({ id: 'gone_kind', v: 5 }) }; })()`);
    console.log('     old save', JSON.stringify(r));
    check(r.n === 4 && r.kept && !r.dup, 'an older piece loads: its own enchantment kept as it was (even out of today\'s range), the empty slots filled');
    check(r.broken && r.again, 'one saved at 0 durability loads broken, and it saves and loads again the same');
    check(r.text && typeof r.unknown === 'string', 'an enchantment of a kind that is gone does not break its text');

    // (8) the merchant's hall's armour workshop (since 2026-12-04: no stand on the shelves; a workshop by the ring, 1.5x the workshop's
    // price for the piece chosen, as many re-rolls as you like, game.js GM.useWorkshop)
    await p.eval(`G.game.run.freeArea = 999; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(6, 'shop'); 1`);
    await p.until("G.game.stage === 'shop' && !!G.game.shop && G.game.shop.offers.length > 10", 20000);
    await sleep(400);
    r = await p.eval(`(() => { G.ui.clearScreen(); G.game.state = 'playing'; __reset(); const P = G.player, GM = G.game, it = G.Inv.makeArmor('ar_hands_plate_epic'); P.equip.hands = it; P.recalc();
      if (!(G.world.workshop && G.world.workshop.forge)) return { none: true };
      GM.run.coins = 1e6; const stand = GM.shop.offers.some((x) => x.kind === 'forge'), range = GM.wsRange('forge'), c = G.Forge.rerollCost(it, GM.WS_MUL), c1 = G.Forge.rerollCost(it), coins0 = GM.run.coins;
      GM.useWorkshop('forge'); const open = !!document.querySelector('#screens [data-sig="forge"]'), once = !!document.querySelector('#screens .nu-ttl small'), tabs = document.querySelectorAll('#screens .ns-top [data-tab]').length;
      document.querySelector('#screens [data-slot]:not([data-slot="m"])').click(); document.getElementById('fg-roll').click();
      const cands = document.querySelectorAll('#screens .ns-cand:not(.keep)').length, paid = coins0 - GM.run.coins;
      { const k = document.querySelector('#screens .ns-cand'); k.click(); k.click(); }
      const still = !!document.querySelector('#screens [data-sig="forge"]'), again = !!document.getElementById('fg-roll');
      const cc = document.getElementById('c-cancel'); if (cc) cc.click();
      return { stand, open, once, tabs, cands, paid, c, c1, range, still, again, shut: !document.querySelector('#screens [data-sig="forge"]'), rr: it.rr }; })()`);
    console.log('     workshop', JSON.stringify(r));
    if (r.none) check(false, 'the merchant\'s hall has its armour workshop');
    else {
      check(!r.stand, 'no armour re-roll stand on the shelves');
      check(r.range[0] === r.c && r.range[1] === r.c && r.c >= r.c1, `the workshop's price is 1.5 times the armour workshop's for the one piece carried (${JSON.stringify(r.range)} / ${r.c}, the room's ${r.c1})`);
      check(r.open && !r.once && r.tabs === 0 && r.cands === 3 && r.paid === r.c && r.rr === 1, `used: the re-roll screen alone, three candidates, paid ${r.paid}`);
      check(r.still && r.again && r.shut, 'a candidate taken: the screen stays for another re-roll; 立ち去る shuts it');
    }
    check(!p.errs.length, 'no errors' + (p.errs.length ? ': ' + p.errs.slice(-2).join(' | ').slice(0, 300) : ''));
  } catch (e) { check(false, 'crashed: ' + (e && e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nARMOR REWORK TEST FAILED (${fails.length})` : '\nARMOR REWORK TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
