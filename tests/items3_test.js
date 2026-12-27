'use strict';
// The flask's draughts by difficulty and the strongest consumables (2026-12-05): 易しい 3 / 普通 2 / 難しい and the extra 1, the
// meta's 「薬瓶」 +1 / +2 on top; 火酒 sets every skill's and the ultimate's cooldown to 0 and is kept when none is cooling down;
// 強酸瓶 marks every foe within 6 m for 20 s (damage taken +40%, a guardian's every part too, put on again only its time starts over);
// 金剛砥石 raises a weapon one rarity and is kept on a legendary one; consumables lie 3 to a cell, the legendary and ミシック ones 1, an older save's
// stack of 50 is kept as it is (used down, nothing put on it); the weights of what chests and corpses hold.
//   node tests/items3_test.js        (COOP_PORT: the page's port, the browser's is +1000; default 9932)
const { serve, launch, sleep } = require('./coop/cdp');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9932;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    const J = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.bgm && G.bgm.setVolume && G.bgm.setVolume(0); G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(800);
    await p.eval(`window.play = () => { G.ui.clearScreen(); if (G.InvUI.isOpen()) G.InvUI.close(); G.game.state = 'playing'; G.input.locked = true; G.enemies.clear && G.enemies.clear(); return 1; };
      play(); G.game.dev = { god: true, speed: 1 }; 1`);

    // ---- the flask's draughts: the same at every difficulty; the meta's row (救急キット) gives kits, not draughts
    let r = await J(`const F = G.Flask, R = G.Run, M = G.save.data.meta, keepCur = R.cur, keepBuy = M.buy.flask; const o = { base: {}, max: {} };
      for (const id of ['easy', 'normal', 'hard', 'extra']) o.base[id] = F.base(id);
      for (const n of [0, 1, 2, 3]) { M.buy.flask = n; o.max[n] = { kits: G.Medkit.start(), normal: F.max('normal'), hard: F.max('hard') }; }
      R.cur = { id: 'extra', lv: 7 }; M.buy.flask = 0; o.extra7 = F.max();
      R.cur = keepCur; if (keepBuy === undefined) delete M.buy.flask; else M.buy.flask = keepBuy;
      o.row = G.Meta.COMMON_BY.flask && { steps: G.Meta.COMMON_BY.flask.steps, price: G.Meta.COMMON_BY.flask.price, amount: G.Meta.COMMON_BY.flask.amount };
      o.load = [F.load(99), F.load(-3), F.load(undefined), F.load(1)]; o.mx = F.max(); return o;`);
    check(r.base.easy === 3 && r.base.normal === 3 && r.base.hard === 3 && r.base.extra === 3, `three draughts at every difficulty: ${JSON.stringify(r.base)}`);
    check(r.extra7 === 3, `the extra at any level: 3 (${r.extra7})`);
    check([0, 1, 2, 3].every((n) => r.max[n].kits === n && r.max[n].normal === 3 && r.max[n].hard === 3), `the meta's row gives 0-3 kits and leaves the flask at 3: ${JSON.stringify(r.max)}`);
    check(r.row && r.row.steps.length === 3 && JSON.stringify(r.row.price) === '[150,300,450]' && JSON.stringify(r.row.amount) === '[0,1,2,3]', `the meta's row: ${JSON.stringify(r.row)}`);
    check(r.load[0] === r.mx && r.load[1] === 0 && r.load[2] === r.mx && r.load[3] === 1, `a save's count kept within the run's draughts (${r.load.join(', ')} of ${r.mx})`);

    // ---- stacks: 3 to a cell, the legendary ones 1; more than fits in a cell goes into more cells; an older save's 50 is kept
    r = await J(`const P = G.player, IV = G.Inv, c = IV.container(6, 4, '', 'chest');
      const ms = { frag: IV.maxStack(IV.make('item', 'g_frag', 1)), invis: IV.maxStack(IV.make('item', 'u_invis', 1)), troll: IV.maxStack(IV.make('item', 'h_troll', 1)), spirit: IV.maxStack(IV.make('item', 'u_spirit', 1)),
        bane: IV.maxStack(IV.make('item', 'g_bane', 1)), box: IV.maxStack(IV.make('item', 'u_toolbox', 1)), chisel: IV.maxStack(IV.make('item', 'u_chisel', 1)), fairy: IV.maxStack(IV.make('item', 'h_fairy', 1)) };
      const left = IV.put(c, IV.make('item', 'g_frag', 8)); const cells = c.items.filter((o) => o.id === 'g_frag').map((o) => o.n).sort();
      const old = IV.container(6, 4, '', 'chest'); old.items.push(Object.assign(IV.make('item', 'u_invis', 50), { x: 0, y: 0 }));
      const l2 = IV.put(old, IV.make('item', 'u_invis', 2)); IV.sortContainer && IV.sortContainer(old); const oldN = old.items.filter((o) => o.id === 'u_invis').map((o) => o.n).sort((a, b) => b - a);
      return { ms, left, cells, l2, oldN, total: IV.count(old, 'item', 'u_invis') };`);
    check(r.ms.frag === 3 && r.ms.invis === 3 && r.ms.troll === 1 && r.ms.spirit === 1 && r.ms.bane === 1 && r.ms.box === 1 && r.ms.chisel === 1 && r.ms.fairy === 1, `to a cell: ${JSON.stringify(r.ms)}`);
    check(r.left === 0 && JSON.stringify(r.cells) === '[2,3,3]', `8 grenades into 3 cells, none lost (${r.cells.join('+')})`);
    check(r.l2 === 0 && r.oldN[0] === 50 && r.total === 52, `an older save's stack of 50 kept, more goes elsewhere (${r.oldN.join('+')} = ${r.total})`);
    r = await J(`const P = G.player, IV = G.Inv; IV.clearItems(P, true); P.addItem('g_frag', 7); const n = P.itemCount('g_frag'); const st = IV.pcs(P).flatMap((c) => c.items).filter((o) => o.id === 'g_frag').map((o) => o.n);
      IV.clearItems(P, true); return { n, big: Math.max(...st), cells: st.length };`);
    check(r.n === 7 && r.big <= 3 && r.cells >= 3, `7 grenades picked up: all of them carried, none over 3 in a cell (${r.cells} cells)`);

    // ---- the weights of chests and corpses
    r = await J(`const IV = G.Inv; return { k: IV.KIND_W, b: IV.BOSS_W };`);
    check(r.k.chest.item === 12 && r.k.chest.grenade === 10 && r.k.corpse.item === 1 && r.k.corpse.grenade === 0.75 && r.k.corpse.none === 9.75 && r.k.corpseTiny.item === 1.2 && r.k.corpseTiny.none === 11.9 && r.k.corpseTiny.grenade === 0.9, `chest weights halved, a body's item and grenade a tenth of that with the rest a roll of nothing: ${JSON.stringify(r.k)}`);
    check(r.k.chest.valuable === 40 && r.k.chest.armor === 14 && r.k.chest.att === 8 && r.k.corpse.valuable === 40 && r.k.corpse.armor === 18 && r.k.corpseTiny.valuable === 40, 'a chest heavier in valuables for the same count; a body\'s other kinds as they were');
    check(r.b.first.item === 4 && r.b.rest.item === 6 && r.b.rest.grenade === 4 && r.b.first.armor === 55 && r.b.rest.armor === 26, `the reliquary: ${JSON.stringify(r.b)}`);

    // ---- 火酒
    r = await J(`const P = G.player, A = G.abilities; for (const s of P.skills) if (s) { s.cd = 0; if (s.maxCharges) s.charges = s.maxCharges; }
      P.addItem('u_spirit', 1); const n0 = P.itemCount('u_spirit'); A.useItemId('u_spirit'); return { n0, n1: P.itemCount('u_spirit'), busy: G.ItemAnim.busy(), skills: P.skills.filter(Boolean).length };`);
    check(r.n0 === 1 && r.n1 === 1 && !r.busy, `nothing cooling down: the spirit is not drunk and kept (${r.n1})`);
    await p.eval(`(() => { const P = G.player; for (const s of P.skills) if (s) { s.cd = 30; if (s.maxCharges) s.charges = 0; } play(); G.abilities.useItemId('u_spirit'); return 1; })()`);
    // (it takes effect 1.3 s of the game's own time in; so soon after an area is entered the picture can stand still for seconds)
    await p.until('!G.ItemAnim.busy()', 60000).catch(() => {});
    r = await J(`const P = G.player; return { n: P.itemCount('u_spirit'), cds: P.skills.filter(Boolean).map((s) => [s.id, s.cd, s.maxCharges ? s.charges === s.maxCharges : true]), ult: !!(P.skills[0] && P.skills[0].def && P.skills[0].def.ult) };`);
    check(r.n === 0 && r.cds.length > 0 && r.cds.every((c) => c[1] === 0 && c[2]), `drunk: every skill${r.ult ? ' and the ultimate' : ''} ready (${JSON.stringify(r.cds)}, ${r.n} left)`);

    // ---- 強酸瓶
    r = await J(`const P = G.player, C = G.combat, A = G.abilities, f = P.forward(); f.y = 0; f.normalize();
      const at = (d) => P.pos.clone().addScaledVector(f, 12).add(new THREE.Vector3(d, 0, 0));
      const mk = (d) => { const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, at(d)); e.hp = e.maxHp = 1e7; e.shield = e.maxShield = 0; return e; };
      const near = mk(5), far = mk(7), c0 = at(0);
      A.grenadeEffect('g_bane', c0, 0);
      const o = { near: near.st.bane || 0, far: far.st.bane || 0, nearHp: near.hp === 1e7 };
      const h = (e) => { const b = e.hp; C.damageEnemy(e, 100, { src: 'explosion', noBuffs: true, silent: true }); return b - e.hp; };
      const plain = mk(-30); o.plainHit = h(plain); o.baneHit = h(near);
      C.updateStatus(near, 15); o.after15 = near.st.bane; C.bane(near, 20); o.again = near.st.bane; C.updateStatus(near, 21); o.gone = near.st.bane > 0;
      // (a guardian: one part in reach marks every part)
      const keep = G.bosses.active, g1 = mk(-34), g2 = mk(-38); g1.boss = g2.boss = true; G.bosses.active = { parts: [g1, g2] };
      try { C.bane(g1, 20); } finally { G.bosses.active = keep; }
      o.boss = [g1.st.bane || 0, g2.st.bane || 0]; o.bossHit = [h(g1), h(mk(-42))];
      const d = G.ITEM_BY_ID.g_bane; o.r = d.data.r; o.desc = d.desc; o.rar = d.rarity;
      G.enemies.clear && G.enemies.clear(); return o;`);
    check(r.near === 20 && r.far === 0 && r.nearHp, `within 6 m marked for 20 s, at 7 m not, no damage (${r.near} / ${r.far})`);
    check(r.r === 6 && /半径6m/.test(r.desc) && !/シールド/.test(r.desc) && r.rar === 'legendary', `its data left as written: ${r.r} m, ${r.desc}`);
    check(Math.abs(r.baneHit / r.plainHit - 1.4) < 0.01, `damage taken +40% (${r.plainHit.toFixed(1)} -> ${r.baneHit.toFixed(1)})`);
    check(Math.abs(r.after15 - 5) < 1e-6 && r.again === 20 && !r.gone, `put on again: its time starts over at 20, no more (${r.after15} -> ${r.again}); gone after it`);
    check(r.boss[0] === 20 && r.boss[1] === 20 && Math.abs(r.bossHit[0] / r.bossHit[1] - 1.4) < 0.01, `a guardian: every part marked, +40% on it too (${JSON.stringify(r.boss)})`);

    // ---- 金剛砥石
    r = await J(`const P = G.player, CH = G.Chisel, IV = G.Inv; P.addItem('u_chisel', 2);
      const kit = () => P.bag.items.find((o) => o.id === 'u_chisel'), a = CH.arms()[0]; const o = { r0: a.def.rarity, n0: IV.count(P.bag, 'item', 'u_chisel') };
      o.to = CH.toOf(a.def); o.why = CH.use(a, kit(), P.bag); o.r1 = P.weapons[0].def.rarity; o.n1 = IV.count(P.bag, 'item', 'u_chisel');
      const b = CH.arms()[0]; b.w.def = G.armAt(b.def, 'legendary'); b.def = b.w.def;
      o.why2 = CH.use(CH.arms()[0], kit(), P.bag); o.r2 = P.weapons[0].def.rarity; o.n2 = IV.count(P.bag, 'item', 'u_chisel');
      o.kitItem = G.ITEM_BY_ID.u_chisel.kit && G.ITEM_BY_ID.u_chisel.slot === 'kit'; o.isChisel = IV.isChisel(kit()) && !IV.isRepairKit(kit());
      o.repairOk = IV.isRepairKit(IV.make('item', 'u_repair', 1)); return o;`);
    check(r.n0 === 2 && r.why === '' && r.r1 === r.to && r.n1 === 1, `one rarity up: ${r.r0} -> ${r.r1}, one chisel spent (${r.n0} -> ${r.n1})`);
    check(r.why2 !== '' && r.r2 === 'legendary' && r.n2 === 1, `on a legendary: refused (${r.why2}), nothing spent (${r.n2})`);
    check(r.kitItem && r.isChisel && r.repairOk, 'a bag tool of its own (the repair kit still the repair kit)');

    // ---- nothing breaks on the lists: the shop, chests, corpses
    r = await J(`const IV = G.Inv; let n = 0; for (let i = 0; i < 300; i++) { IV.chestLoot(i % 4); n++; } const got = {}; for (let i = 0; i < 3000; i++) { const t = IV.rollThing(i % 2 ? 'item' : 'grenade', 3, 0); got[t.id] = (got[t.id] || 0) + 1; }
      const s = []; for (let i = 0; i < 50; i++) s.push(G.game.pickOffer('util', new Set(), new G.RNG(i)) ? 1 : 0); return { n, got, s: s.reduce((a, b) => a + b, 0) };`);
    check(r.n === 300 && r.s > 0, `chests and the shop's draws (${r.s}/50); found: spirit ${r.got.u_spirit || 0}, phial ${r.got.g_bane || 0}, chisel ${r.got.u_chisel || 0}`);

    await sleep(300);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nITEMS3 TEST FAILED (${fails.length})` : '\nITEMS3 TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
