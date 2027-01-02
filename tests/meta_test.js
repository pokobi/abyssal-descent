'use strict';
// 功績 (js/meta.js): the award's table and function, the old save's gift (once), buying / refunding and the points left, the caps of
// the branch (rare / Lv3 / uncommon), the starting kit it makes (every class's kit unchanged with nothing bought), the award once a run
// and its block on the result screen, the 秘伝の書's third card gone (an older save's refunded once, said in the hall), 頑健 / 練達 (max hp,
// cooldowns: three steps, from a run's start), the sight row of every class, the free first shop reroll, the screens and their ways in.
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
    // the 秘伝の書's third card (300) and 最初の回復薬 (80, gone with the healing consumables: js/flask.js), bought in an older save: refunded once as the save is read, the sum kept to be said, never twice
    await p.eval(`(() => { const d = JSON.parse(localStorage.getItem('${KEY}')); d.meta.buy = { tome: 1, potion: 1 }; d.meta.rev = (d.meta.rev || 0) + 1; localStorage.setItem('${KEY}', JSON.stringify(d)); location.reload(); return 1; })()`);
    await sleep(500); await p.until("window.G && G.game && G.game.state === 'title' && !!G.Meta", 90000); await p.booted(); await p.eval(mute);
    const tm = await J(p, `const m = G.save.data.meta; return { has: 'tome' in m.buy, saved: 'tome' in (JSON.parse(localStorage.getItem('${KEY}')).meta.buy || {}), back: m.back, pot: m.buy.potion, pts: G.Meta.pts(), got: G.Meta.got(), shelf: G.Meta.COMMON.some((c) => c.id === 'tome'), fn: 'perkOffer' in G.Meta };`);
    check(!tm.has && !tm.saved && tm.back === 380 && !tm.pot && tm.pts === tm.got && !tm.shelf && !tm.fn, `an older save's 秘伝の書の選択肢 and 最初の回復薬: refunded (${tm.pts} of ${tm.got}), 380 to be said, its mark gone, no longer on the shelf`);
    await p.eval("location.reload(); 1"); await sleep(500); await p.until("window.G && G.game && G.game.state === 'title' && !!G.Meta", 90000); await p.booted(); await p.eval(mute);
    const tm2 = await J(p, "return { back: G.save.data.meta.back, pts: G.Meta.pts(), got: G.Meta.got() };");
    check(tm2.back === 380 && tm2.pts === tm.pts && tm2.got === tm.got, `...read again: nothing more (${tm2.pts}, still ${tm2.back} to be said)`);
    // the table opened: the gift said once
    await p.eval("window.__toasts = []; { const t0 = G.ui.toast; G.ui.toast = function (t) { window.__toasts.push(String(t)); return t0.apply(this, arguments); }; } G.Meta.openTable(); 1"); await sleep(200);
    check(await p.eval("!G.save.data.meta.gift && document.querySelectorAll('.nb-it').length === G.Meta.COMMON.length && !!document.querySelector('.nb-tabs .nu-tab[data-tab=\"cls\"]')"), 'the table: the gift said and cleared, a square per common item, the classes\' page behind its tab');
    const said = await J(p, "return { back: G.save.data.meta.back, t: window.__toasts.filter((x) => /秘伝の書の選択肢/.test(x)) };");
    check(!said.back && said.t.length === 1 && /380/.test(said.t[0]) && /最初の回復薬/.test(said.t[0]), `...and the refund said once (${said.t.join(' | ')})`);

    // ---- a run, each class's kit with nothing bought: as G.Classes.kit makes it, and the same with the branch switched off
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.running(null, 90000);
    const SNAP = "(() => { const P = G.player; return JSON.stringify({ w: P.weapons.map((w) => [w.id, w.atts]), m: P.melee.id, s: P.skills.map((s) => s && [s.id, s.lv]), e: Object.keys(P.equip || {}).sort().map((k) => P.equip[k] && P.equip[k].id), inv: P.inv, gr: P.grenades, hp: P.stats.maxHp, c: G.game.run.coins }); })()";
    const base = {};
    for (const id of ['soldier', 'assault', 'sniper', 'blade', 'heavy', 'mage', 'grenadier', 'priest', 'para', 'engineer', 'rider']) {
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
      { const q = M.pts(); o.u = [M.buy({ cls: 'soldier', grade: 'u' }), M.buy({ cls: 'soldier', grade: 'u' }), M.buy({ cls: 'soldier', grade: 'u' })]; o.uc = q - M.pts(); }
      o.a = [M.buy({ cls: 'soldier', grade: 'a' }), M.buy({ cls: 'soldier', grade: 'a' }), M.buy({ cls: 'soldier', grade: 'a' })];
      o.sk = M.buy({ cls: 'soldier', kind: 'skill:barrier' }); o.ult = M.buy({ cls: 'soldier', kind: 'skill:ult_armory' }); o.twice = M.buy({ cls: 'soldier', kind: 'skill:barrier' });
      P.cls = 'soldier'; P.resetRun();
      o.kit = { w: P.weapons[0].id, wr: P.weapons[0].def.rarity, m: P.melee.id, s: P.skills[1].id, lv: P.skills[1].lv, u: P.skills[0].id, ulv: P.skills[0].lv, e: Object.values(P.equip).filter(Boolean).map((x) => G.ARMOR_BY_ID[x.id] && G.ARMOR_BY_ID[x.id].rarity), ench: Object.values(P.equip).filter(Boolean).every((x) => (x.ench || []).length === (G.ENCH_SLOTS[G.ARMOR_BY_ID[x.id].rarity] || 0)) };
      o.left = M.pts(); o.math = M.pts() === M.got() - M.spent();
      // a kind with no piece at the grade (the burst rifle: uncommon only) is given raised to it, as the chisel raises one; it sells as any other
      { const w0 = P.weapons[0].id, c0 = G.save.data.meta.cls.soldier, pk = Object.assign({}, c0.pick);
        o.burst = M.buy({ cls: 'soldier', kind: 'gun:burst' }); const k = M.kitOf('soldier'); P.resetRun(); const w = P.weapons[0];
        o.tri = { id: k.gun, rar: k.gunRar, w: w.id, wr: w.def.rarity, from: w.def.from, dmg: +(w.def.dmg / G.WEAPON_BY_ID[w.id].dmg).toFixed(3), sell: G.Pawn.armPrice(w.def, true), sellOwn: G.Pawn.armPrice(G.armAt(w.def, 'epic'), true) > 0 };
        c0.pick = pk; G.save.data.meta.rev++; G.save.write(); P.resetRun(); o.triBack = P.weapons[0].id === w0 && P.weapons[0].def.rarity === 'rare'; }
      return o;`);
    check(b.burst && b.tri.id === 'b_triad' && b.tri.rar === 'rare' && b.tri.w === 'b_triad' && b.tri.wr === 'rare' && b.tri.from === 'uncommon' && b.tri.dmg > 1 && b.tri.sell > 0 && b.tri.sellOwn && b.triBack, `a kind with no piece at the grade is raised to it: ${JSON.stringify(b.tri)}, back ${b.triBack}`);
    check(b.g1 && b.g2 && !b.g3 && b.cost === 700 && b.gun === 'a_crusader', `soldier's gun: two grades (200 + 500 = ${b.cost}), a third refused (rare is the top), a_crusader`);
    check(b.dmr && b.dmrGun === 'd_hawk', `a kind bought is chosen at once: marksman rifle at rare (${b.dmrGun})`);
    check(b.m[0] && b.m[1] && !b.m[2] && b.lv[0] && b.lv[1] && !b.lv[2] && b.a[0] && b.a[1] && !b.a[2], 'melee to rare, the skill to Lv3, armour to uncommon: each refused past its top');
    check(b.u[0] && b.u[1] && !b.u[2] && b.uc === 280 && b.kit.ulv === 2, `the ultimate to Lv3 at the skill's prices (${b.uc}), refused past it, and at it in the run`);
    check(b.sk && b.ult && !b.twice, 'another skill and ultimate bought, one already owned refused');
    check(b.kit.w === 'd_hawk' && b.kit.wr === 'rare' && b.kit.m === 'm_frost' && b.kit.s === 'barrier' && b.kit.lv === 2 && b.kit.u === 'ult_armory', `in the run: ${JSON.stringify(b.kit).slice(0, 160)}`);
    check(b.kit.e.length >= 4 && b.kit.e.every((r) => r === 'uncommon') && b.kit.ench, `the armour: ${b.kit.e.length} uncommon pieces, each with its rarity's enchantments`);
    check(b.math, 'the points left are what was earned less what is bought');

    // the other classes' extras: the mage's core, the grenadier's grenades and one grade only, the blade's other melee kinds
    const x = await J(p, `const M = G.Meta, P = G.player, o = {};
      o.core = M.buy({ cls: 'mage', kind: 'core:c_fire' }); P.cls = 'mage'; P.resetRun(); o.coreOn = G.attBase(P.weapons[0].atts.core);
      o.gl = [M.buy({ cls: 'grenadier', grade: 'g' }), M.buy({ cls: 'grenadier', grade: 'g' })]; o.fire = M.buy({ cls: 'grenadier', kind: 'gren:g_fire' });
      P.cls = 'grenadier'; P.resetRun(); o.glGun = P.weapons[0].id; o.nFire = P.itemCount('g_fire');
      o.axe = M.buy({ cls: 'blade', kind: 'melee:axe' }); o.axe0 = M.kitOf('blade').melee; M.buy({ cls: 'blade', grade: 'm' }); o.axeMel = M.kitOf('blade').melee;
      return o;`);
    check(x.core && x.coreOn === 'c_fire', `mage: another 属性コア on the nail gun (${x.coreOn})`);
    check(x.gl[0] && !x.gl[1] && x.glGun === 'q_frost' && x.fire && x.nFire >= 3, `grenadier: one grade (${x.glGun}), fire grenades x${x.nFire}`);
    check(x.axe && x.axe0 === 'm_machete' && x.axeMel === 'm_axe', `blade: a melee kind with nothing at common waits for the grade (${x.axe0}), then ${x.axeMel}`);

    // the sight row: every class has it; one bought goes on the kit's gun where it fits (the row says when it does not); the 狙撃手's own
    // 2x is its first, "none" is free for it, and the 4x is its alone
    const op = await J(p, `const M = G.Meta, P = G.player, o = {}, keys = (c) => M.kindList(c).filter((k) => k.t === 'optic').map((k) => k.key || ('base:' + (k.id || '-')));
      o.rows = {}; for (const c of G.Classes.LIST) o.rows[c.id] = keys(c.id);
      const p0 = M.pts(); o.holo = M.buy({ cls: 'soldier', kind: 'optic:o_holo' }); o.price = p0 - M.pts(); o.kitH = M.kitOf('soldier').atts.optic;
      P.cls = 'soldier'; P.resetRun(); o.onGun = G.attBase(P.weapons[0].atts.optic);
      o.back = M.choose('soldier', 'optic', null); P.resetRun(); o.offGun = P.weapons[0].atts.optic || null;
      o.notOwned = M.choose('soldier', 'optic', 'optic:o_x2');
      o.bx2 = M.buy({ cls: 'blade', kind: 'optic:o_x2' }); o.bKit = M.kitOf('blade').atts.optic; P.cls = 'blade'; P.resetRun(); o.bGun = [P.weapons[0].id, P.weapons[0].atts.optic || null];
      P.cls = 'sniper'; P.resetRun(); o.sOwn = G.attBase(P.weapons[0].atts.optic);
      const pn = M.pts(); o.sNone = M.choose('sniper', 'optic', 'optic:none'); o.sNoneFree = pn === M.pts(); o.sNoneBuy = M.buy({ cls: 'sniper', kind: 'optic:none' }); P.resetRun(); o.sNoneGun = P.weapons[0].atts.optic || null;
      o.s4 = M.buy({ cls: 'sniper', kind: 'optic:o_4x' }); P.resetRun(); o.s4Gun = G.attBase(P.weapons[0].atts.optic);
      o.g4 = M.buy({ cls: 'grenadier', kind: 'optic:o_4x' });
      return o;`);
    const allRows = Object.values(op.rows).every((r) => r.length >= 6 && r.includes('optic:o_reddot') && r.includes('optic:o_2x'));
    check(allRows && op.rows.sniper.join() === 'base:o_x2,optic:none,optic:o_reddot,optic:o_reflex,optic:o_holo,optic:o_2x,optic:o_4x' && op.rows.heavy[0] === 'base:-' && !op.rows.heavy.includes('optic:o_4x'), `every class has the sight row (sniper: ${op.rows.sniper.join(' ')}; heavy: ${op.rows.heavy.join(' ')})`);
    check(op.holo && op.price === 30 && op.kitH === 'o_holo' && op.onGun === 'o_holo' && op.back && op.offGun === null && !op.notOwned, `a sight bought for 30 (${op.price}) goes on the kit's gun (${op.onGun}); the class's own (none) chosen again takes it off; one not bought cannot be chosen`);
    check(op.bx2 && op.bKit === 'o_x2' && op.bGun[1] === null, `blade: a 2x scope chosen, the pistol (${op.bGun[0]}) does not take it - nothing on it`);
    check(op.sOwn === 'o_x2' && op.sNone && op.sNoneFree && !op.sNoneBuy && op.sNoneGun === null && op.s4 && op.s4Gun === 'o_4x' && !op.g4, `sniper: its own 2x, "none" free (${op.sNoneGun}), the 4x bought (${op.s4Gun}); the grenadier cannot buy a 4x`);

    // the caps of every piece the branch can give
    const cap = await J(p, `const M = G.Meta, bad = [];
      for (const id in M.TREE) { const T = M.TREE[id];
        for (const k of T.gun) k.r.forEach((w, i) => { if (w && (!G.WEAPON_BY_ID[w] || G.WEAPON_BY_ID[w].rarity !== M.RAR[i])) bad.push(id + ':' + w); });
        for (const k of T.melee) k.r.forEach((w, i) => { if (w && (!G.MELEE_BY_ID[w] || G.MELEE_BY_ID[w].rarity !== M.RAR[i])) bad.push(id + ':' + w); });
        for (const s of T.skill) if (!G.SKILL_BY_ID[s]) bad.push(id + ':' + s);
        for (const c of T.core || []) if (!G.ATT_BY_ID[c]) bad.push(id + ':' + c);
        for (const g of T.gren || []) if (!G.ITEM_BY_ID[g]) bad.push(id + ':' + g);
        for (const o of T.optic || []) if (!G.ATT_BY_ID[o] || G.ATT_BY_ID[o].slot !== 'optic') bad.push(id + ':' + o);
        if (!G.ARMOR_MAT_BY_ID[T.armor]) bad.push(id + ':' + T.armor); }
      return { bad, lv: M.LV_MAX, ar: M.ARMOR_R[M.ARMOR_R.length - 1] };`);
    check(!cap.bad.length && cap.lv === 2 && cap.ar === 'uncommon', `every piece exists at its grade, none past rare; Lv3; uncommon armour (${cap.bad.join(', ') || 'all fine'})`);

    // ---- the common branch in a new run: the coins, the first boon; no free shop reroll any more
    const c0 = await J(p, `const M = G.Meta, a = M.pts(); const c = [M.buy({ common: 'coins' }), M.buy({ common: 'coins' }), M.buy({ common: 'coins' }), M.buy({ common: 'coins' })]; return { c, cost: a - M.pts(), boon: M.buy({ common: 'boon' }), shop: !!M.COMMON_BY.freeShop };`);
    check(c0.c[0] && c0.c[1] && c0.c[2] && !c0.c[3] && c0.cost === 1240 && c0.boon && !c0.shop, `the common items bought (the coins three times: 80 + 160 + 1,000 = ${c0.cost}, then refused)`);
    // 頑健 / 練達: three steps each, 40 / 80 / 120, a fourth refused
    const hc = await J(p, `const M = G.Meta, o = { hp: [], cd: [] };
      for (const id of ['hp', 'cd']) for (let i = 0; i < 4; i++) { const a = M.pts(), ok = M.buy({ common: id }); o[id].push(ok ? a - M.pts() : 0); }
      o.mods = M.mods(); o.steps = [M.has('hp'), M.has('cd')]; return o;`);
    check(hc.hp.join() === '40,80,120,0' && hc.cd.join() === '40,80,120,0' && hc.steps.join() === '3,3', `頑健 and 練達 bought step by step: ${hc.hp.join('/')} and ${hc.cd.join('/')}, the fourth refused`);
    check(hc.mods && hc.mods.maxHp === 15 && hc.mods.skillCd === 0.1 && hc.mods.ultCd === 0.1, `...together: ${JSON.stringify(hc.mods)}`);
    await p.eval("G.Classes.remember('soldier'); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.running(null, 90000);
    const r1 = await J(p, "const GM = G.game; const s = GM.shop; GM.shop = s || { rerolls: 0 }; try { return { coins: GM.run.coins, boon: GM.run.metaBoon, free: GM.rerollCost() }; } finally { GM.shop = s; }");
    check(r1.coins === 1000 && r1.boon === 'due', `a new run: ${r1.coins} coins (the third step), the first boon due`);
    // 頑健 / 練達 in the run from its start: the max hp (full), the skill's and the ultimate's cooldowns (as the status screen reads them)
    const hr = await J(p, `const M = G.Meta, P = G.player, A = G.abilities, mm = M.mods;
      const on = { mx: P.stats.maxHp, hp: P.hp, s: A.cdOf(P.skills[1]), u: A.cdOf(P.skills[0]), sc: P.stats.skillCd, uc: P.stats.ultCd };
      M.mods = () => null; P.recalc(); const off = { mx: P.stats.maxHp, s: A.cdOf(P.skills[1]), u: A.cdOf(P.skills[0]) }; M.mods = mm; P.recalc();
      return { on, off, k: G.Classes.hpK(P), rs: on.s / off.s, ru: on.u / off.u };`);
    // (what is added to the max hp goes by the class's own: 15 for a class of 100)
    check(Math.abs(hr.on.mx - hr.off.mx - 15 * hr.k) <= 1 && hr.on.hp === hr.on.mx, `a new run: max hp ${hr.off.mx} -> ${hr.on.mx}, full (${hr.on.hp})`);
    check(Math.abs(hr.rs - 0.9) < 1e-6 && Math.abs(hr.ru - 0.9) < 1e-6, `...the skill's cooldown ${hr.off.s.toFixed(2)} -> ${hr.on.s.toFixed(2)} s, the ultimate's ${hr.off.u.toFixed(2)} -> ${hr.on.u.toFixed(2)} s (x${hr.rs.toFixed(3)}, x${hr.ru.toFixed(3)})`);
    await p.eval("G.player.resetRun(); 1");
    check(await p.eval("G.game.run.coins === 1000"), 'the kit given again in the same run (a lantern, a resume) does not give the coins twice');
    check(r1.free > 0, `the shop's first reroll is paid for (${r1.free})`);
    // ショップのリロール bought in an older save (taken off the table 2026-12-23): the points back whole, the mark gone, said once
    const g3 = await J(p, `const M = G.Meta, m = G.save.data.meta, a = M.pts(); m.buy.freeShop = 2; M.dropGone(); const d = G.save.data.meta; return { d: M.pts() - a, back: d.back, what: (d.backWhat || []).join(), left: d.buy.freeShop || 0 };`);
    check(g3.d === 0 && g3.back === 620 && /ショップのリロール/.test(g3.what) && !g3.left, `an older save's ショップのリロール is given back (${JSON.stringify(g3)})`);
    await p.eval('delete G.save.data.meta.back; delete G.save.data.meta.backWhat; 1');
    // the armour workshop's first enchantment reroll free (防具工房のリロール), once an area: the price, the stand's tag, the screen's button
    const fr = await J(p, `const M = G.Meta, GM = G.game, FG = G.Forge, P = G.player; const before = M.free('forge'), bought = M.buy({ common: 'freeForge' });
      const it = G.Inv.makeArmor('ar_chest_plate_legendary'); P.equip.chest = it; P.recalc(); GM.run.coins = 5000;
      const c0 = FG.rerollCost(it), lab0 = GM.priceLabel({ kind: 'forge' }), coins0 = GM.run.coins;
      const st = GM.state; FG.open('ench'); const btn = (document.querySelector('#fg-roll') || {}).textContent || ''; G.ui.clearScreen(); GM.state = st;
      const cands = FG.roll(it, 0), paid = coins0 - GM.run.coins, c1 = FG.rerollCost(it), lab1 = GM.priceLabel({ kind: 'forge' }), after = M.free('forge');
      const rr = it.rr; FG.roll(it, 1); const paid2 = coins0 - GM.run.coins;
      return { before, bought, c0, lab0, btn, n: cands && cands.length, paid, c1, lab1, after, rr, paid2 };`);
    check(!fr.before && fr.bought && fr.c0 === 0 && fr.lab0 === '無料！' && /無料/.test(fr.btn), `防具工房のリロール bought: the first enchantment reroll costs nothing, the stand says 無料！, the button 無料 (${fr.c0}, ${fr.lab0}, ${fr.btn.trim()})`);
    check(fr.n === 3 && fr.paid === 0 && !fr.after && fr.c1 > 0 && fr.lab1 !== '無料！' && fr.rr === 1 && fr.paid2 === fr.c1, `...used by the first reroll (paid ${fr.paid}); the next costs ${fr.c1} and is paid (${fr.paid2})`);
    // three steps each (120 / 500 / 1,500): as many free ones an area as steps bought, the armour workshop's own first on top in its room
    const f3 = await J(p, `const M = G.Meta, GM = G.game, b = G.save.data.meta.buy, keep = b.freeForge, row = (id) => M.COMMON.find((r) => r.id === id);
      const a0 = GM.area, room = GM.stage === 'forge' ? 1 : 0, left = [];
      for (const n of [1, 2, 3]) { b.freeForge = n; GM.area = a0 + 7; left.push(M.freeLeft('forge')); }
      GM.area = a0; b.freeForge = keep;
      return { left, room, price: row('freeForge').price };`);
    check(JSON.stringify(f3.price) === '[120,500,1500]' && f3.left.every((l, i) => l === i + 1 + f3.room), `the free re-rolls in three steps: prices ${JSON.stringify(f3.price)}, free ones an area by step ${JSON.stringify(f3.left)} (the room's own ${f3.room})`);
    // the first boon: offered a moment in
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.resume && G.game.resume(); 1");
    let boonUp = false; for (let i = 0; i < 100 && !boonUp; i++) { await p.eval("if (G.game.state === 'paused') G.game.state = 'playing'; 1"); await sleep(250); boonUp = await p.eval("G.game.run.metaBoon === 1 && !!document.querySelector('#screens :is(.bs-cards, [data-sig=pick-boon])')"); }
    check(boonUp, 'the first boon is offered once the run has begun');
    await p.eval("G.ui.clearScreen(); G.game.state = 'paused'; 1");

    // ---- the 秘伝 choice: the tier's own two for everyone (the third card is off the shelf: it cannot be bought)
    const pk = await J(p, `const M = G.Meta, P = G.player, GM = G.game; P.cls = 'heavy'; P.perks = []; const pairs = G.Classes.PERKS.heavy;
      const buy = M.buy({ common: 'tome' }); const st = GM.state, a = GM.area, s = GM.stage, ac = GM.areaCleared;
      GM.area = G.Run.CYCLE; GM.stage = 'boss'; GM.areaCleared = true; G.Classes.offerPerks(null);
      const cards = [...document.querySelectorAll('#screens :is(.pk-card .pk-name, .nu-pk .nu-name)')].map((e) => e.textContent), other = document.querySelectorAll('#screens .pk-other').length;
      G.Classes._offering = false; G.ui.clearScreen(); GM.state = st; GM.area = a; GM.stage = s; GM.areaCleared = ac;
      return { buy, cards, other, own: pairs[0].map((x) => x.name) };`);
    check(!pk.buy && pk.cards.join() === pk.own.join() && pk.other === 0, `the 秘伝 choice: the tier's own two cards (${pk.cards.join(', ')}); the third card cannot be bought`);

    // ---- the award: once a run, and its block on the death screen
    const aw = await J(p, `const GM = G.game, M = G.Meta; GM.area = 8; GM.areaCleared = false; const g0 = M.got();
      const a = M.award({ end: 'death' }); const again = M.award({ end: 'death' }); const g1 = M.got();
      G.ui.death({ cause: 'test' }); const box = document.querySelector('#screens .ne-merit');
      const w = M.calc({ diff: { id: 'normal', lv: 0 }, bosses: 1 }), base = w.total; M.timeBonus(w, GM.run, 8); // (the run's own time: a quick run is paid more - runtime_test.js)
      return { total: a && a.total, base, want: w.total, again, gain: g1 - g0, box: box ? box.textContent.replace(/\\s+/g, ' ') : '' };`);
    check(aw.base === 20 && aw.total === aw.want && aw.gain === aw.total && aw.again === null, `a death past the first guardian (normal): +${aw.total} (the table's ${aw.base}, the time's bonus on top), paid once`);
    check(aw.box.includes('+' + aw.total) && /守護者 1体/.test(aw.box), `the death screen shows it: ${aw.box.slice(0, 120)}`);
    check(await p.eval("G.game.slot = null; G.Meta.award({ end: 'death' }) === null && !G.Meta.on()"), 'no run slot (the tutorial, a developer\'s run): nothing');
    // no slot: the kit is the class's own
    check(await p.eval(`(() => { const P = G.player; P.cls = 'soldier'; P.resetRun(); return P.weapons[0].id === 'a_ranger' && P.skills[1].id === G.Classes.BY.soldier.skill; })()`), '...and the kit is the plain one');
    await p.eval("G.game.slot = 1; 1");
    // ---- the dear rows (2026-12-11): 魂の灯火 +1 / +2, the first boon twice, 一の巻を持って出発, the coins' third step
    await p.eval("(() => { const m = G.save.data.meta; m.got += 20000; m.rev++; G.save.write(); return 1; })()");
    const dr = await J(p, `const M = G.Meta, o = {}, step = (c) => { const a = M.pts(), ok = M.buy({ common: c }); return ok ? a - M.pts() : 0; };
      o.lan = [step('lantern'), step('lantern'), step('lantern')]; o.boon2 = [step('boon'), step('boon')]; o.perk1 = [step('perk1'), step('perk1')];
      o.has = [M.has('lantern'), M.has('boon'), M.has('perk1'), M.has('coins')]; o.math = M.pts() === M.got() - M.spent();
      const R = G.Run, was = R.cur; o.rev = {};
      for (const id of ['easy', 'normal', 'hard', 'extra']) { R.cur = { id, lv: id === 'extra' ? 1 : 0 }; o.rev[id] = R.startRevives(); }
      R.cur = was; o.lanterns = M.lanterns();
      return o;`);
    check(dr.lan.join() === '2000,4000,0' && dr.boon2.join() === '1500,0' && dr.perk1.join() === '2500,0' && dr.has.join() === '2,2,1,3' && dr.math, `the dear rows bought: 魂の灯火 ${dr.lan.join('/')}, 最初の加護 2nd ${dr.boon2.join('/')}, 一の巻 ${dr.perk1.join('/')} - each refused past its top (${dr.has.join(',')})`);
    check(dr.lanterns === 2 && dr.rev.easy === 5 && dr.rev.normal === 5 && dr.rev.hard === 3 && dr.rev.extra === 3, `魂の灯火 +2 on every difficulty: ${JSON.stringify(dr.rev)}`);
    // a new run: the lanterns, the coins; a resume keeps the count it saved (never added twice)
    await p.eval("G.Classes.remember('soldier'); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.running(null, 90000);
    const nr = await J(p, `const GM = G.game, P = G.player, run = GM.run, o = { rev: P.revives, coins: run.coins, n: run.metaBoonN, tome: run.metaTome, boon: run.metaBoon };
      P.revives = 4; const d = GM.playerSnap(); GM.applyPlayerSnap(d); o.resumed = P.revives; P.revives = 5; return o;`);
    check(nr.rev === 5 && nr.resumed === 4 && nr.coins === 1000 && nr.n === 2 && nr.tome === 'due' && nr.boon === 'due', `a new normal run: 5 lanterns (a resume keeps its own: ${nr.resumed}), ${nr.coins} coins, the boon twice and the 一の巻 due (${JSON.stringify(nr)})`);
    // the boon twice, one screen after the other, then the 一の巻; held in the lift chamber until both are done
    await p.eval("clearInterval(window._keep); window._keep = setInterval(() => { if (G.game.state === 'paused' || G.game.state === 'resuming') { G.ui.clearScreen(); G.game.state = 'playing'; } }, 30); G.ui.clearScreen(); G.game.state = 'playing'; 1");
    const boonScr = "G.game.state === 'buff' && !!document.querySelector('#screens :is(.bs-cards, [data-sig=pick-boon])')";
    const subOf = "(document.querySelector('#screens .bs-sub, #screens .sub, #screens .nu-ttl') || document.querySelector('#screens')).textContent";
    const b1 = await p.until(boonScr, 30000).then(() => true).catch(() => false);
    const b1t = await p.eval(subOf);
    const held1 = await p.eval("!G.Arrival.mine() || !!G.Arrival.held()");
    await p.eval("document.querySelector('#screens :is(.bs-cards .card, [data-sig=pick-boon] .nu-card)').click(); document.querySelector('#screens :is(.bs-cards .card, [data-sig=pick-boon] .nu-card)').click(); 1");
    const b1d = await p.until('G.player.buffs.size === 1 && G.game.run.metaBoonTook === 1 && G.game.run.metaBoon === "due"', 5000).then(() => true).catch(() => false);
    const held2 = await p.eval("!G.Arrival.mine() || /加護/.test((G.Arrival.held() || {}).say || '')");
    const b2 = await p.until(boonScr, 15000).then(() => true).catch(() => false);
    const b2t = await p.eval(subOf);
    await p.eval("document.querySelector('#screens :is(.bs-cards .card, [data-sig=pick-boon] .nu-card)').click(); document.querySelector('#screens :is(.bs-cards .card, [data-sig=pick-boon] .nu-card)').click(); 1");
    const b2d = await p.until('G.player.buffs.size === 2 && G.game.run.metaBoon === 2', 5000).then(() => true).catch(() => false);
    check(b1 && b2 && b1d && b2d && /1 ?\/ ?2/.test(b1t) && /2 ?\/ ?2/.test(b2t) && held1 && held2, `the first boon chosen twice (${b1t.match(/出発の加護[^—]*/)} / ${b2t.match(/出発の加護[^—]*/)}), held in between`);
    const held3 = await p.eval("!G.Arrival.mine() || /秘伝/.test((G.Arrival.held() || {}).say || '')");
    // the 一の巻: no card screen; a 秘伝の書 laid before you (a guardian's own), picked up and chosen on in the hands
    const laid = await p.until("G.Tome.pending() === 1 && G.Tome.list[0].landed", 15000).then(() => true).catch(() => false);
    const noScr = await p.eval("!document.querySelector('#screens :is(.pk-card, .nu-pk)') && G.game.state === 'playing' && G.game.run.metaTome === 1");
    const lt = await J(p, "const t = G.Tome.list[0], P = G.player, R = G.Arrival.room && G.Arrival.room(); return { d: +Math.hypot(t.pos.x - P.pos.x, t.pos.z - P.pos.z).toFixed(2), start: !!t.start, inRoom: R ? G.Arrival.inside(t.pos) : null, gate: G.Tome.mustPick() };");
    await p.eval("G.Tome.pick(G.Tome.list[0]); 1");
    const t1 = await p.until("G.game.state === 'buff' && !!document.querySelector('#screens :is(.pk-wrap.tome .pk-card, .nu-page.tome .nu-pk)')", 15000).then(() => true).catch(() => false);
    const t1c = await J(p, "const P = G.player; return { cards: [...document.querySelectorAll('#screens :is(.pk-card .pk-name, .nu-pk .nu-name)')].map((e) => e.textContent), own: G.Classes.PERKS[P.cls][0].map((x) => x.name), title: (document.querySelector('#screens :is(.pk-title, .nu-ttl)') || {}).textContent };");
    await p.eval("document.querySelector('#screens :is(.pk-card, .nu-pk)').click(); document.querySelector('#screens :is(.pk-card, .nu-pk)').click(); 1");
    const t1d = await p.until('G.Classes.perksOf(G.player).length === 1 && G.game.run.metaTome === 2 && !G.Tome.reading', 5000).then(() => true).catch(() => false);
    await p.eval("if (G.game.state === 'buff') { G.ui.clearScreen(); G.game.state = 'playing'; } 1"); await sleep(1200);
    const free = await p.eval("!G.Arrival.held() && G.Tome.pending() === 0 && !G.Tome.mustPick()");
    // (2 m before you, or the nearest level clear floor to that: tome.js spots looks up to 16 m round)
    check(laid && noScr && lt.start && lt.gate && lt.d < 14 && lt.inRoom !== false, `the 一の巻: no card screen, a 秘伝の書 laid ${lt.d} m before you (${JSON.stringify([laid, noScr, lt])})`);
    check(t1 && t1d && held3 && free && t1c.cards.join() === t1c.own.join() && /一の巻/.test(t1c.title), `picked up, the class's 一の巻 on the scroll (${t1c.cards.join(', ')}), held until chosen, then nothing holds, none laid again`);
    // the guardians after it: the first gives the 二の巻 (easy's first too: one, not two), none after
    const pd = await J(p, `const GM = G.game, R = G.Run, C = G.Classes, sv = { a: GM.area, s: GM.stage, c: GM.areaCleared, cur: R.cur }, o = {};
      GM.stage = 'boss'; GM.areaCleared = true;
      GM.area = R.CYCLE; o.first = C.perkDue(); const P = G.player, pk0 = P.perks.slice(); P.perks = pk0.concat(C.PERKS[P.cls][1][0].id); GM.area = 2 * R.CYCLE; o.second = C.perkDue(); P.perks = pk0; o.owed = C.perkDue();
      R.cur = { id: 'easy', lv: 0 }; GM.area = R.CYCLE; o.easy = C.perkDue();
      GM.area = 1; GM.areaCleared = false; GM.stage = sv.s; o.start = C.perkDue();
      const keep = GM.run.metaTome; delete GM.run.metaTome; GM.area = R.CYCLE; GM.stage = 'boss'; GM.areaCleared = true; o.plainEasy = C.perkDue(); GM.run.metaTome = keep;
      GM.area = sv.a; GM.stage = sv.s; GM.areaCleared = sv.c; R.cur = sv.cur;
      return o;`);
    check(pd.first === 1 && pd.second === 0 && pd.owed === 1 && pd.easy === 1 && pd.start === 0 && pd.plainEasy === 1, `with the 一の巻 held: the 1st guardian one 秘伝 (${pd.first}), the 2nd none with the 二の巻 taken (${pd.second}; ${pd.owed} while it is still owed), easy's 1st one (${pd.easy}); ${JSON.stringify(pd)}`);
    await p.eval("clearInterval(window._keep); G.ui.clearScreen(); G.game.state = 'paused'; 1");
    // an older save without the new rows: nothing of them
    check(await p.eval("(() => { const m = G.save.data.meta, b = m.buy; const keep = Object.assign({}, b); delete b.lantern; delete b.perk1; const r = G.Meta.lanterns() === 0 && G.Meta.has('perk1') === 0 && G.Meta.nextCommon('lantern').price === 2000; Object.assign(b, keep); return r; })()"), 'a save without the new rows: no lanterns added, nothing owned, the first step on offer');
    // the table: each chosen in turn - its name, steps and prices kept inside its place, the 4-figure ones too
    await p.eval("G.ui.clearScreen(); G.Meta.openTable(); 1"); await sleep(250);
    const tb = await J(p, `const card = (id) => { document.querySelector('.nb-it[data-at="' + id + '"]').click(); return document.querySelector('.nb-one[data-id="' + id + '"]'); };
      const fit = (id) => { const c = card(id); if (!c) return [id + ' not shown']; const r = c.getBoundingClientRect(); return [...c.querySelectorAll('button, .nb-nm, .nb-say, .nb-lad b, .nb-lad span, .nb-left')].filter((e) => { const q = e.getBoundingClientRect(); return !(q.right <= r.right + 0.5 && e.scrollWidth <= e.clientWidth + 1); }).map((e) => id + ' ' + e.textContent + ' ' + [e.scrollWidth, e.clientWidth]); };
      const lad = (id) => card(id).querySelectorAll('.nb-lad > div').length, tk = (id) => document.querySelectorAll('.nb-it[data-at="' + id + '"] .nb-tk > s').length;
      return { out: G.Meta.COMMON.flatMap((c) => fit(c.id)), pips: [lad('lantern'), tk('lantern')], coinPips: [lad('coins'), tk('coins')], step: (card('coins').querySelector('.nb-lad > .now > b') || {}).textContent, own: ['lantern', 'perk1', 'coins'].every((id) => document.querySelector('.nb-it[data-at="' + id + '"]').classList.contains('own')) };`);
    check(!tb.out.length && tb.pips.join() === '2,2' && tb.coinPips.join() === '3,3' && tb.step === '+1,000' && tb.own, `the table: each one chosen, its words and prices inside its place, steps 2 / 3, those bought lit (${JSON.stringify(tb)})`);
    // refunds: step by step, every point back
    const rr = await J(p, `const M = G.Meta, o = {}; const back = (c) => { const a = M.pts(), ok = M.refund({ common: c }); return ok ? M.pts() - a : 0; };
      o.lan = [back('lantern'), back('lantern'), back('lantern')]; o.perk1 = [back('perk1'), back('perk1')]; o.boon = back('boon'); o.coins = back('coins');
      o.has = [M.has('lantern'), M.has('perk1'), M.has('boon'), M.has('coins')]; o.math = M.pts() === M.got() - M.spent(); o.lanterns = M.lanterns();
      return o;`);
    check(rr.lan.join() === '4000,2000,0' && rr.perk1.join() === '2500,0' && rr.boon === 1500 && rr.coins === 1000 && rr.has.join() === '0,0,1,2' && rr.math && rr.lanterns === 0, `the dear rows refunded step by step: ${JSON.stringify(rr)}`);
    await p.eval("G.ui.clearScreen(); 1");

    // ---- refunds: all of it back, the kit as before
    const rf = await J(p, `const M = G.Meta, P = G.player; const r1 = M.refund({ cls: 'soldier', grade: 'g' }); const g = M.gradeOf('soldier', 'g');
      M.refundAll(null); P.cls = 'soldier'; P.resetRun(); return { r1, g, pts: M.pts(), got: M.got(), snap: ${SNAP} };`);
    const sb = JSON.parse(base.soldier), sn = JSON.parse(rf.snap);
    check(rf.r1 && rf.g === 1 && rf.pts === rf.got, `a grade refunded, then everything: every point back (${rf.pts})`);
    check(JSON.stringify([sb.w, sb.m, sb.s, sb.e, sb.hp]) === JSON.stringify([sn.w, sn.m, sn.s, sn.e, sn.hp]), 'the kit after the refund is the class\'s own again');

    // ---- the screens and the ways in
    await p.eval("G.ui.clearScreen(); G.game.toTitle(); G.Lobby.enter({ noAsk: 1, quiet: 1 }); 1"); await sleep(500);
    check(await p.eval("G.Lobby.active && G.Lobby.stations.some((s) => s.id === 'merit')"), 'the hall of descent: the 功績 table stands there');
    // the refund of the third card said in the hall (once, nothing open over it)
    await p.eval("(() => { const m = G.save.data.meta; m.back = 300; m.rev++; G.save.write(); window.__toasts = []; G.ui.clearScreen(); G.game.state = 'playing'; return 1; })()");
    // (no hold of the pointer headless: the browser's no comes when it comes, and pauses the hall - put back to play each time, as the word waits for it)
    let saidH = false; for (let i = 0; i < 100 && !saidH; i++) { await p.eval("if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } 1"); await sleep(250); saidH = await p.eval("!G.save.data.meta.back"); }
    await sleep(700);
    const th = await J(p, "return window.__toasts.filter((x) => /秘伝の書の選択肢/.test(x));");
    check(saidH && th.length === 1, `the hall says the refund once (${th.join(' | ')}${saidH ? '' : 'not said: ' + await p.eval("JSON.stringify([G.game.state, +(G.game.time || 0).toFixed(1), !!(G.Lobby && G.Lobby.active), (G.ui.el.screens.firstChild || {}).className || '', window.__toasts.slice(-3)])")})`);
    // 頑健 in the hall: the numbers the status screen reads are the run's (bought, refunded: at once)
    const hh = await J(p, "const M = G.Meta, P = G.player, z = P.stats.maxHp; M.buy({ common: 'hp' }); const a = P.stats.maxHp; if (a - z !== 5) return { z, a }; M.refund({ common: 'hp' }); const b = P.stats.maxHp; M.buy({ common: 'hp' }); return { a, b, c: P.stats.maxHp, hp: P.hp };");
    check(hh.a - hh.b === 5 && hh.c === hh.a && hh.hp === hh.c, `the hall: max hp ${hh.a}, a step refunded ${hh.b}, bought again ${hh.c}`);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.Lobby.open('merit'); 1"); await sleep(300);
    await p.eval("document.querySelector('.nb-tabs [data-tab=\"cls\"]').click(); 1"); await sleep(200);
    await p.eval("document.querySelector('.nc-list .nu-row[data-i=\"heavy\"]').click(); 1"); await sleep(200);
    // (its slots pressed one after another: the steps, the kinds and the name of each)
    const sc = await J(p, "const o = { h: (document.querySelector('.nc-tree .nc-list .on b') || {}).textContent || '', tabs: document.querySelectorAll('.nc-list .nu-row').length, sum: [...document.querySelectorAll('.nb-sl .nb-slw > b')].map((e) => e.textContent), lad: 0, chips: 0, nm: [] }; for (const t of [...document.querySelectorAll('.nb-sl')].map((e) => e.dataset.sl)) { document.querySelector('.nb-sl[data-sl=\"' + t + '\"]').click(); const one = document.querySelector('.nb-one[data-id=\"' + t + '\"]'); if (!one) continue; o.lad += one.querySelectorAll('.nb-lad').length; o.chips += one.querySelectorAll('.nb-kd:not(.k-armor)').length; o.nm.push(one.querySelector('.nb-nm').textContent); } return o;");
    check(/重装兵/.test(sc.h) && sc.tabs === 11 && sc.lad === 5 && sc.chips >= 6 && sc.sum.length >= 6 && sc.nm.every((n, i) => n.endsWith(sc.sum[i])), `a class's branch: ${sc.h}, ${sc.lad} ladders, ${sc.chips} kinds, the kit (${sc.nm.join(' / ')})`);
    await p.eval("document.querySelector('.nb-tabs [data-tab=\"common\"]').click(); 1"); await sleep(200);
    check(await p.eval("!!document.querySelector('.nb-page')"), '...and back to the table');
    // the sight row on a class's branch: the blade's pistol takes no scope - those chips say so
    await p.eval("document.querySelector('.nb-tabs [data-tab=\"cls\"]').click(); document.querySelector('.nc-list .nu-row[data-i=\"blade\"]').click(); document.querySelector('.nb-sl[data-sl=\"optic\"]').click(); 1"); await sleep(200);
    const orow = await J(p, "const k = [...document.querySelectorAll('.nb-kg[data-t=optic] .nb-kd')]; if (!k.length) return null; const nm = (e) => e.querySelector('.nb-kw b').textContent; return { n: k.length, no: k.filter((e) => /今の銃には装着不可/.test(e.textContent)).map(nm), on: k.filter((e) => e.classList.contains('on')).map(nm).join() };");
    check(orow && orow.n === 6 && orow.no.length === 2 && orow.no.every((t) => /スコープ/.test(t)), `blade's sight row: ${orow && orow.n} chips, the scopes marked as not fitting (${orow && orow.no.join(', ')}), chosen: ${orow && orow.on}`);
    await p.eval("document.querySelector('#mc-back').click(); 1"); await sleep(200);
    // ---- 戻る (and Esc): the table's two pages are one screen - out of either in one step to where it was opened from, never into another
    // class's branch (the branch's 功績の台 button used to open the table over the branch, and 戻る from it walked back into that class)
    const at = "(() => { const s = document.querySelector('#screens'); if (s.querySelector('.nc-tree')) { const t = s.querySelector('.nc-list .nu-row.on'); return 'class:' + (t ? t.dataset.i : '?'); } return s.querySelector('.nb-page') ? 'table' : s.querySelector('.nc-page') ? 'select' : 'closed'; })()";
    const tap = async (sel) => { const ok = await p.eval(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return false; b.click(); return true; })()`); await sleep(220); return ok ? await p.eval(at) : 'no ' + sel; };
    const escK = async () => { await p.eval("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); 1"); await sleep(220); return p.eval(at); };
    const openSt = async (id) => { await p.eval(`G.ui.clearScreen(); G.game.state = 'playing'; G.Lobby.open('${id}'); 1`); await sleep(300); return p.eval(at); };
    const CT = '.nb-tabs [data-tab="cls"]', TT = '.nb-tabs [data-tab="common"]', row = (c) => `.nc-list .nu-row[data-i="${c}"]`;
    const w1 = [await openSt('merit'), await tap(CT), await tap(row('heavy')), await tap(row('sniper')), await tap(row('mage')), await tap('#mc-back')];
    check(/^table,class:\w+,class:heavy,class:sniper,class:mage,closed$/.test(w1.join()), `the table: its classes' page, the class changed three times, 閉じる - closed (${w1.join(' > ')})`);
    const w2 = [await openSt('merit'), await tap(CT), await tap(row('heavy')), await tap(TT), await tap(CT), await tap(row('blade')), await escK(), await openSt('merit'), await escK()];
    check(/^table,class:\w+,class:heavy,table,class:heavy,class:blade,closed,table,closed$/.test(w2.join()), `the table, a branch, the first page again, the branch it was at, another, Esc: closed; the table, Esc: closed (${w2.join(' > ')})`);
    const w3 = [await openSt('armory'), await tap('[data-tab="hs-tree"]'), await tap('.nc-list .nu-row[data-i="heavy"]'), await tap('.nc-list .nu-row[data-i="mage"]'), await tap('#mc-back')];
    check(w3[0] === 'select' && w3[3] === 'class:mage' && w3[4] === 'closed', `the bench: its branches' tab, the class changed twice, 閉じる - closed (${w3.join(' > ')})`);
    const w4 = [await openSt('armory'), await tap('[data-tab="hs-tree"]'), await tap('#mc-table'), await p.eval("(document.querySelector('#mt-back') || {}).textContent || ''"), await tap(CT), await tap(row('blade')), await tap('#mc-back'), await openSt('armory'), await tap('[data-tab="hs-tree"]'), await tap('#mc-table'), await escK()];
    check(w4[2] === 'table' && /閉じる/.test(w4[3]) && w4[4] === w4[1] && w4[5] === 'class:blade' && w4[6] === 'closed' && w4[9] === 'table' && w4[10] === 'closed', `the bench's branch, its 功績の台 button: the table (its button ${w4[3].trim()}), the same class behind its tab, another, 閉じる - closed; the table again, Esc - closed (${w4.join(' > ')})`);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
    await sleep(200);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nMETA TEST FAILED (${fails.length})` : '\nMETA TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
