'use strict';
// 功績 (js/meta.js): the award's table and function, the old save's gift (once), buying / refunding and the points left, the caps of
// the branch (rare / Lv3 / uncommon), the starting kit it makes (every class's kit unchanged with nothing bought), the award once a run
// and its block on the result screen, the third 秘伝 card, the free first shop reroll, the screens and their ways in.
//   node tests/meta_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9897;
const KEY = 'abyssal_descent_save_v1';

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  const mute = "G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); 1";
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval(mute);

    // ---- the table and the function
    const f = await J(p, `
      const M = G.Meta, A = M.AWARD;
      const full = M.calc({ diff: { id: 'normal', lv: 0 }, bosses: 3, clear: true, first: true, lanterns: 0, lanternsOn: true });
      const dead = M.calc({ diff: { id: 'hard', lv: 0 }, bosses: 1, clear: false });
      const lamp = M.calc({ diff: { id: 'easy', lv: 0 }, bosses: 3, clear: true, first: false, lanterns: 2, lanternsOn: true });
      const ex = M.calc({ diff: { id: 'extra', lv: 4 }, bosses: 0, clear: false });
      return { full: full.total, fullRows: full.rows.length, dead: dead.total, lamp: lamp.total, ex: ex.total, exRow: ex.rows[0].x, want: Math.round((A.boss[0] + A.boss[1] + A.boss[2] + A.clear) * A.diff.normal * A.first * A.noLantern) };`);
    check(f.full === f.want && f.full === 432 && f.fullRows === 5, `a first normal clear, three guardians, no lantern: ${f.full} (${f.fullRows} rows)`);
    check(f.dead === 30, `a death on hard after one guardian: ${f.dead}`);
    check(f.lamp === 90, `an easy clear with lanterns spent: no x1.2 (${f.lamp})`);
    check(f.ex === 0 && f.exRow === 5, `nothing felled: 0, extra Lv4 x${f.exRow}`);

    // ---- a fresh save: seeded, nothing given. An old save (no meta, two clears): its first clears once, and again never
    check(await p.eval("G.save.data.meta && G.save.data.meta.seeded === true && G.Meta.got() === 0"), 'a fresh save: marked seeded, nothing given');
    await p.eval(`(() => { const d = JSON.parse(localStorage.getItem('${KEY}')); delete d.meta; d.records.clears = { normal: 2, extra3: 1 }; localStorage.setItem('${KEY}', JSON.stringify(d)); location.reload(); return 1; })()`);
    await sleep(500); await p.until("window.G && G.game && G.game.state === 'title' && !!G.Meta", 90000); await p.booted(); await p.eval(mute);
    const s1 = await J(p, "return { got: G.Meta.got(), want: G.Meta.seedFrom({ normal: 2, extra3: 1 }), one: G.Meta.seedFrom({ normal: 1 }), gift: G.save.data.meta.gift };");
    check(s1.got === s1.want && s1.want > s1.one && s1.one === 360 && s1.gift === s1.got, `an old save: its first clears given once (${s1.got}: normal ${s1.one} + extra 3)`);
    await p.eval("location.reload(); 1"); await sleep(500); await p.until("window.G && G.game && G.game.state === 'title' && !!G.Meta", 90000); await p.booted(); await p.eval(mute);
    check(await p.eval(`G.Meta.got() === ${s1.got}`), '...and not again on the next load');
    // the fifth skill slot, bought in an older save (every player has it now): refunded once as the save is read, its mark gone
    await p.eval(`(() => { const d = JSON.parse(localStorage.getItem('${KEY}')); d.meta.buy = { slot5: 1 }; d.meta.rev = (d.meta.rev || 0) + 1; localStorage.setItem('${KEY}', JSON.stringify(d)); location.reload(); return 1; })()`);
    await sleep(500); await p.until("window.G && G.game && G.game.state === 'title' && !!G.Meta", 90000); await p.booted(); await p.eval(mute);
    const g5 = await J(p, `return { has: 'slot5' in G.save.data.meta.buy, saved: 'slot5' in (JSON.parse(localStorage.getItem('${KEY}')).meta.buy || {}), pts: G.Meta.pts(), got: G.Meta.got(), shelf: G.Meta.COMMON.some((c) => c.id === 'slot5'), fn: 'slot5' in G.Meta };`);
    check(!g5.has && !g5.saved && g5.pts === g5.got && g5.got === s1.got && !g5.shelf && !g5.fn, `an older save's fifth skill slot: refunded (${g5.pts} / ${g5.got}), its mark gone, no longer on the shelf`);
    // the table opened: the gift said once
    await p.eval("G.Meta.openTable(); 1"); await sleep(200);
    check(await p.eval("!G.save.data.meta.gift && document.querySelectorAll('.mt-card').length === G.Meta.COMMON.length && document.querySelectorAll('.mt-clsb').length === 7"), 'the table: the gift said and cleared, a card per common item, a button per class');

    // ---- a run, each class's kit with nothing bought: as G.Classes.kit makes it, and the same with the branch switched off
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.running(null, 90000);
    const SNAP = "(() => { const P = G.player; return JSON.stringify({ w: P.weapons.map((w) => [w.id, w.atts]), m: P.melee.id, s: P.skills.map((s) => s && [s.id, s.lv]), e: Object.keys(P.equip || {}).sort().map((k) => P.equip[k] && P.equip[k].id), inv: P.inv, gr: P.grenades, hp: P.stats.maxHp, c: G.game.run.coins }); })()";
    const base = {};
    for (const id of ['soldier', 'assault', 'sniper', 'blade', 'heavy', 'mage', 'grenadier']) {
      const r = await J(p, `const P = G.player, k0 = G.Meta.kit; P.cls = '${id}';
        G.Meta.kit = () => {}; P.resetRun(); const off = ${SNAP}; G.Meta.kit = k0; P.resetRun(); const on = ${SNAP};
        const c = G.Classes.BY['${id}'];
        return { same: off === on, own: P.weapons[0].id === c.gun && P.melee.id === c.melee && P.skills[1].id === c.skill && P.skills[0].id === c.ult, on };`);
      base[id] = r.on;
      check(r.same && r.own, `${id}: nothing bought, the kit is the class's own and unchanged`);
    }

    // ---- buying: the points, the caps, the kit it makes
    await p.eval("(() => { const m = G.save.data.meta; m.got = 20000; m.rev++; G.save.write(); return 1; })()");
    const b = await J(p, `const M = G.Meta, P = G.player, o = {};
      const p0 = M.pts();
      o.g1 = M.buy({ cls: 'soldier', grade: 'g' }); o.g2 = M.buy({ cls: 'soldier', grade: 'g' }); o.g3 = M.buy({ cls: 'soldier', grade: 'g' });
      o.cost = p0 - M.pts(); o.gun = M.kitOf('soldier').gun;
      o.dmr = M.buy({ cls: 'soldier', kind: 'gun:dmr' }); o.dmrGun = M.kitOf('soldier').gun;
      o.m = [M.buy({ cls: 'soldier', grade: 'm' }), M.buy({ cls: 'soldier', grade: 'm' }), M.buy({ cls: 'soldier', grade: 'm' })];
      o.lv = [M.buy({ cls: 'soldier', grade: 'lv' }), M.buy({ cls: 'soldier', grade: 'lv' }), M.buy({ cls: 'soldier', grade: 'lv' })];
      o.a = [M.buy({ cls: 'soldier', grade: 'a' }), M.buy({ cls: 'soldier', grade: 'a' }), M.buy({ cls: 'soldier', grade: 'a' })];
      o.sk = M.buy({ cls: 'soldier', kind: 'skill:barrier' }); o.ult = M.buy({ cls: 'soldier', kind: 'skill:ult_armory' }); o.twice = M.buy({ cls: 'soldier', kind: 'skill:barrier' });
      P.cls = 'soldier'; P.resetRun();
      o.kit = { w: P.weapons[0].id, wr: P.weapons[0].def.rarity, m: P.melee.id, s: P.skills[1].id, lv: P.skills[1].lv, u: P.skills[0].id, e: Object.values(P.equip).filter(Boolean).map((x) => G.ARMOR_BY_ID[x.id] && G.ARMOR_BY_ID[x.id].rarity), ench: Object.values(P.equip).filter(Boolean).every((x) => (x.ench || []).length === (G.ENCH_SLOTS[G.ARMOR_BY_ID[x.id].rarity] || 0)) };
      o.left = M.pts(); o.math = M.pts() === M.got() - M.spent();
      return o;`);
    check(b.g1 && b.g2 && !b.g3 && b.cost === 350 && b.gun === 'a_crusader', `soldier's gun: two grades (100 + 250 = ${b.cost}), a third refused (rare is the top), a_crusader`);
    check(b.dmr && b.dmrGun === 'd_hawk', `a kind bought is chosen at once: marksman rifle at rare (${b.dmrGun})`);
    check(b.m[0] && b.m[1] && !b.m[2] && b.lv[0] && b.lv[1] && !b.lv[2] && b.a[0] && b.a[1] && !b.a[2], 'melee to rare, the skill to Lv3, armour to uncommon: each refused past its top');
    check(b.sk && b.ult && !b.twice, 'another skill and ultimate bought, one already owned refused');
    check(b.kit.w === 'd_hawk' && b.kit.wr === 'rare' && b.kit.m === 'm_frost' && b.kit.s === 'barrier' && b.kit.lv === 2 && b.kit.u === 'ult_armory', `in the run: ${JSON.stringify(b.kit).slice(0, 160)}`);
    check(b.kit.e.length >= 4 && b.kit.e.every((r) => r === 'uncommon') && b.kit.ench, `the armour: ${b.kit.e.length} uncommon pieces, each with its rarity's enchantments`);
    check(b.math, 'the points left are what was earned less what is bought');

    // the other classes' extras: the mage's core, the grenadier's grenades and one grade only, the blade's other melee kinds
    const x = await J(p, `const M = G.Meta, P = G.player, o = {};
      o.core = M.buy({ cls: 'mage', kind: 'core:c_fire' }); P.cls = 'mage'; P.resetRun(); o.coreOn = P.weapons[0].atts.core;
      o.gl = [M.buy({ cls: 'grenadier', grade: 'g' }), M.buy({ cls: 'grenadier', grade: 'g' })]; o.fire = M.buy({ cls: 'grenadier', kind: 'gren:g_fire' });
      P.cls = 'grenadier'; P.resetRun(); o.glGun = P.weapons[0].id; o.nFire = P.itemCount('g_fire');
      o.axe = M.buy({ cls: 'blade', kind: 'melee:axe' }); o.axe0 = M.kitOf('blade').melee; M.buy({ cls: 'blade', grade: 'm' }); o.axeMel = M.kitOf('blade').melee;
      return o;`);
    check(x.core && x.coreOn === 'c_fire', `mage: another 属性コア on the nail gun (${x.coreOn})`);
    check(x.gl[0] && !x.gl[1] && x.glGun === 'q_frost' && x.fire && x.nFire >= 3, `grenadier: one grade (${x.glGun}), fire grenades x${x.nFire}`);
    check(x.axe && x.axe0 === 'm_machete' && x.axeMel === 'm_axe', `blade: a melee kind with nothing at common waits for the grade (${x.axe0}), then ${x.axeMel}`);

    // the caps of every piece the branch can give
    const cap = await J(p, `const M = G.Meta, bad = [];
      for (const id in M.TREE) { const T = M.TREE[id];
        for (const k of T.gun) k.r.forEach((w, i) => { if (w && (!G.WEAPON_BY_ID[w] || G.WEAPON_BY_ID[w].rarity !== M.RAR[i])) bad.push(id + ':' + w); });
        for (const k of T.melee) k.r.forEach((w, i) => { if (w && (!G.MELEE_BY_ID[w] || G.MELEE_BY_ID[w].rarity !== M.RAR[i])) bad.push(id + ':' + w); });
        for (const s of T.skill) if (!G.SKILL_BY_ID[s]) bad.push(id + ':' + s);
        for (const c of T.core || []) if (!G.ATT_BY_ID[c]) bad.push(id + ':' + c);
        for (const g of T.gren || []) if (!G.ITEM_BY_ID[g]) bad.push(id + ':' + g);
        if (!G.ARMOR_MAT_BY_ID[T.armor]) bad.push(id + ':' + T.armor); }
      return { bad, lv: M.LV_MAX, ar: M.ARMOR_R[M.ARMOR_R.length - 1] };`);
    check(!cap.bad.length && cap.lv === 2 && cap.ar === 'uncommon', `every piece exists at its grade, none past rare; Lv3; uncommon armour (${cap.bad.join(', ') || 'all fine'})`);

    // ---- the common branch in a new run: the coins, the medkit, the first boon; a free first shop reroll
    const c0 = await J(p, `const M = G.Meta; return { c: [M.buy({ common: 'coins' }), M.buy({ common: 'coins' }), M.buy({ common: 'coins' })], pot: M.buy({ common: 'potion' }), boon: M.buy({ common: 'boon' }), shop: M.buy({ common: 'freeShop' }) };`);
    c0.med0 = JSON.parse(base.soldier).inv.h_medkit || 0;
    check(c0.c[0] && c0.c[1] && !c0.c[2] && c0.pot && c0.boon && c0.shop, 'the common items bought (the coins twice, then refused)');
    await p.eval("G.Classes.remember('soldier'); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.running(null, 90000);
    const r1 = await J(p, "const GM = G.game; return { coins: GM.run.coins, med: G.player.itemCount('h_medkit'), boon: GM.run.metaBoon, free: GM.rerollCost(), shopFree: G.Meta.free('shop') };");
    check(r1.coins === 300 && r1.med === c0.med0 + 1 && r1.boon === 'due', `a new run: 300 coins, a medkit more (${r1.med}), the first boon due`);
    await p.eval("G.player.resetRun(); 1");
    check(await p.eval("G.game.run.coins === 300"), 'the kit given again in the same run (a lantern, a resume) does not give the coins twice');
    check(r1.free === 0 && r1.shopFree, 'the first shop reroll is free');
    const r2 = await J(p, "const GM = G.game; GM.shop = GM.shop || { rerolls: 0, offers: [] }; GM.shop.rerolls = 1; try { GM.fillShop(); } catch (e) { /* no shop room here */ } return { free: G.Meta.free('shop'), cost: GM.rerollCost() };");
    check(!r2.free && r2.cost > 0, `...once (then ${r2.cost})`);
    // the armour workshop's first re-roll free (防具工房の引き直し), once a run: the price, the stand's tag, the screen's button
    const fr = await J(p, `const M = G.Meta, GM = G.game, FG = G.Forge, P = G.player; const before = M.free('forge'), bought = M.buy({ common: 'freeForge' });
      const it = G.Inv.makeArmor('ar_chest_plate_legendary'); P.equip.chest = it; P.recalc(); GM.run.coins = 5000;
      const c0 = FG.rerollCost(it), lab0 = GM.priceLabel({ kind: 'forge' }), coins0 = GM.run.coins;
      const st = GM.state; FG.open('ench'); const btn = (document.querySelector('#fg-roll') || {}).textContent || ''; G.ui.clearScreen(); GM.state = st;
      const cands = FG.roll(it, 0), paid = coins0 - GM.run.coins, c1 = FG.rerollCost(it), lab1 = GM.priceLabel({ kind: 'forge' }), after = M.free('forge');
      const rr = it.rr; FG.roll(it, 1); const paid2 = coins0 - GM.run.coins;
      return { before, bought, c0, lab0, btn, n: cands && cands.length, paid, c1, lab1, after, rr, paid2 };`);
    check(!fr.before && fr.bought && fr.c0 === 0 && fr.lab0 === '無料!' && /無料/.test(fr.btn), `防具工房の引き直し bought: the first re-roll costs nothing, the stand says 無料!, the button 無料 (${fr.c0}, ${fr.lab0}, ${fr.btn.trim()})`);
    check(fr.n === 3 && fr.paid === 0 && !fr.after && fr.c1 > 0 && fr.lab1 !== '無料!' && fr.rr === 1 && fr.paid2 === fr.c1, `...used by the first re-roll (paid ${fr.paid}); the next costs ${fr.c1} and is paid (${fr.paid2})`);
    // the first boon: offered a moment in
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.resume && G.game.resume(); 1");
    let boonUp = false; for (let i = 0; i < 100 && !boonUp; i++) { await p.eval("if (G.game.state === 'paused') G.game.state = 'playing'; 1"); await sleep(250); boonUp = await p.eval("G.game.run.metaBoon === 1 && !!document.querySelector('#screens .bs-cards')"); }
    check(boonUp, 'the first boon is offered once the run has begun');
    await p.eval("G.ui.clearScreen(); G.game.state = 'paused'; 1");

    // ---- the third 秘伝 card (bought: three, the third from the other volume; not bought: the tier's own two)
    const pk = await J(p, `const M = G.Meta, P = G.player; P.cls = 'heavy'; P.perks = []; const c = G.Classes.BY.heavy, pairs = G.Classes.PERKS.heavy;
      const with3 = M.perkOffer(c, 0, P); M.buy({ common: 'tome' }); const w3 = M.perkOffer(c, 0, P); M.refund({ common: 'tome' }); const w2 = M.perkOffer(c, 0, P);
      const h = G.Classes.perkHTML(c, 0, [], false, w3); const d = document.createElement('div'); d.innerHTML = h;
      return { w2: w2.map((x) => x.id), own: pairs[0].map((x) => x.id), w3: w3.map((x) => x.id), third: w3[2] && w3[2].tier, before: with3.length, cards: d.querySelectorAll('.pk-card').length, n3: !!d.querySelector('.pk-cards.n3'), other: d.querySelectorAll('.pk-other').length };`);
    check(pk.before === 2 && pk.w2.join() === pk.own.join(), `no 功績: the tier's own two (${pk.w2.join(', ')})`);
    check(pk.w3.length === 3 && pk.third === 2 && pk.cards === 3 && pk.n3 && pk.other === 1, `bought: three cards, the third from the other volume, marked (${pk.w3.join(', ')})`);

    // ---- the award: once a run, and its block on the death screen
    const aw = await J(p, `const GM = G.game, M = G.Meta; GM.area = 8; GM.areaCleared = false; const g0 = M.got();
      const a = M.award({ end: 'death' }); const again = M.award({ end: 'death' }); const g1 = M.got();
      G.ui.death({ cause: 'test' }); const box = document.querySelector('#screens .mt-res');
      return { total: a && a.total, want: M.calc({ diff: { id: 'normal', lv: 0 }, bosses: 1 }).total, again, gain: g1 - g0, box: box ? box.textContent.replace(/\\s+/g, ' ') : '' };`);
    check(aw.total === 20 && aw.want === 20 && aw.gain === 20 && aw.again === null, `a death past the first guardian (normal): +${aw.total}, paid once`);
    check(/\+20/.test(aw.box) && /守護者 1体/.test(aw.box), `the death screen shows it: ${aw.box.slice(0, 120)}`);
    check(await p.eval("G.game.slot = null; G.Meta.award({ end: 'death' }) === null && !G.Meta.on()"), 'no run slot (the tutorial, a developer\'s run): nothing');
    // no slot: the kit is the class's own
    check(await p.eval(`(() => { const P = G.player; P.cls = 'soldier'; P.resetRun(); return P.weapons[0].id === 'a_ranger' && P.skills[1].id === G.Classes.BY.soldier.skill; })()`), '...and the kit is the plain one');
    await p.eval("G.game.slot = 1; 1");

    // ---- refunds: all of it back, the kit as before
    const rf = await J(p, `const M = G.Meta, P = G.player; const r1 = M.refund({ cls: 'soldier', grade: 'g' }); const g = M.gradeOf('soldier', 'g');
      M.refundAll(null); P.cls = 'soldier'; P.resetRun(); return { r1, g, pts: M.pts(), got: M.got(), snap: ${SNAP} };`);
    const sb = JSON.parse(base.soldier), sn = JSON.parse(rf.snap);
    check(rf.r1 && rf.g === 1 && rf.pts === rf.got, `a grade refunded, then everything: every point back (${rf.pts})`);
    check(JSON.stringify([sb.w, sb.m, sb.s, sb.e, sb.hp]) === JSON.stringify([sn.w, sn.m, sn.s, sn.e, sn.hp]), 'the kit after the refund is the class\'s own again');

    // ---- the screens and the ways in
    await p.eval("G.ui.clearScreen(); G.game.toTitle(); G.Lobby.enter({ noAsk: 1, quiet: 1 }); 1"); await sleep(500);
    check(await p.eval("G.Lobby.active && G.Lobby.stations.some((s) => s.id === 'merit')"), 'the hall of descent: the 功績 table stands there');
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.Lobby.open('merit'); 1"); await sleep(300);
    await p.eval("document.querySelector('.mt-clsb[data-c=\"heavy\"]').click(); 1"); await sleep(200);
    const sc = await J(p, "return { h: (document.querySelector('.mc-wrap h2') || {}).textContent || '', tabs: document.querySelectorAll('.mc-tab').length, lad: document.querySelectorAll('.mc-lad').length, chips: document.querySelectorAll('.mc-chip').length, sum: !!document.querySelector('.mc-sum') };");
    check(/重装兵/.test(sc.h) && sc.tabs === 7 && sc.lad === 4 && sc.chips >= 6 && sc.sum, `a class's branch: ${sc.h}, ${sc.lad} ladders, ${sc.chips} kinds, the kit`);
    await p.eval("document.querySelector('#mc-back').click(); 1"); await sleep(200);
    check(await p.eval("!!document.querySelector('.mt-wrap')"), '...and back to the table');
    await sleep(200);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nMETA TEST FAILED (${fails.length})` : '\nMETA TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
