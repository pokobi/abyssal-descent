'use strict';
// The flask (js/flask.js, 2026-12): its draughts (three at every difficulty, for everyone: tests/items3_test.js), each 40% of max HP given back over 2 s once it takes effect; not drunk with the HP full
// or with it empty; put down before it takes effect (a shot) it is as full as it was; full again - the HP with it - when a guardian falls,
// and nowhere else; kept by a save midway and by the area's entry (the lantern's restart); a save from before (no flask in it, healing
// consumables held, a second consumable pocket) loads without a page error, the healing ones turned into coins, the pocket's things in
// the bag (or sold); key 4 drinks, key 5 uses the one pocket; the HUD tile shows the count and what a draught gives.
//   node tests/flask_test.js        (COOP_PORT: the page's port, the browser's is +1000; default 9930)
const { serve, launch, sleep } = require('./coop/cdp');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9930;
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
    // (play as if the pointer were held; the foes kept away)
    await p.eval(`window.play = () => { G.ui.clearScreen(); if (G.InvUI.isOpen()) G.InvUI.close(); G.game.state = 'playing'; G.input.locked = true; G.enemies.clear && G.enemies.clear(); return 1; };
      window.key = (code, down) => { const I = G.input; if (down) { I.keys[code] = true; I.pressed[code] = true; } else { I.keys[code] = false; I.released[code] = true; } };
      play(); G.game.dev = { god: true, speed: 1 }; 1`); // (no harm taken: what is looked at here is the HP given back)
    const tap = async (code) => { await p.eval(`key('${code}', true); 1`); await p.frames(2); await p.eval(`key('${code}', false); 1`); await p.frames(2); };

    // ---- the start: full, no healing things carried, no second pocket
    let r = await J(`const P = G.player; return { fl: P.flask, inv: P.inv, spec: Object.keys(P.spec), max: G.Flask.max(), base: G.Flask.base(), frac: G.Flask.FRAC, items: ['h_bandage','h_medkit','h_elixir','h_regen','h_apple','h_ambrosia'].filter((id) => G.ITEM_BY_ID[id]),
      troll: G.ITEM_BY_ID.h_troll.desc, trollHeal: G.ITEM_BY_ID.h_troll.data.heal, water: G.ITEM_BY_ID.h_water.cat, waterHeal: G.ITEM_BY_ID.h_water.data.heal, keys: [G.BIND.flask, G.BIND.item1, G.BIND.item2] };`);
    // (the run's draughts: 3 at every difficulty, whatever was bought)
    const MX = r.max;
    check(r.fl === MX && MX === 3 && r.base === 3 && r.frac === 0.4, `a run starts with the flask full (${r.fl}/${r.max}, ${r.frac})`);
    check(!Object.keys(r.inv).length && r.spec.join() === 'g,c1', `nothing for healing carried at the start (${JSON.stringify(r.inv)}), pockets ${r.spec.join()}`);
    check(!r.items.length && r.troll === '最大HP+15（永続）。' && !r.trollHeal && r.water === 'util' && !r.waterHeal, `the six healing items gone (${r.items.join() || 'none'}); トロールの心臓 / 清めの水 heal nothing`);
    check(JSON.stringify(r.keys[0]) === '["Digit4"]' && JSON.stringify(r.keys[1]) === '["Digit5"]' && !r.keys[2], `keys: 4 the flask, 5 the pocket (${JSON.stringify(r.keys)})`);

    // ---- full HP: not drunk
    r = await J(`const P = G.player; P.hp = P.stats.maxHp; const ok = G.Flask.use(); return { ok, fl: P.flask, busy: G.ItemAnim.busy() };`);
    check(!r.ok && r.fl === MX && !r.busy, 'with the HP full the flask is not drunk');

    // ---- key 4 drinks: 40% over 2 s after it takes effect; the tile and the HP guide follow
    await p.eval('play(); G.player.hp = 20; G.player.os = 0; 1');
    await tap('Digit4');
    r = await J(`const P = G.player, st = G.ItemAnim.stages('flask'); return { busy: G.ItemAnim.busy(), using: G.abilities.usingId, fl: P.flask, st, amt: G.Flask.amount(), max: P.stats.maxHp, hm: P.stats.healMul,
      ghost: (document.querySelector('#hp-ghost, .hp-ghost') || {}).style ? 1 : 0 };`);
    check(r.busy && r.using === 'flask' && r.fl === MX, `key 4 starts a draught (busy ${r.busy}, ${r.using}, still ${r.fl} until it takes effect)`);
    check(Math.abs(r.amt - r.max * 0.4 * (1 + r.hm)) < 1e-6, `a draught gives max HP x 0.4 x (1 + 回復量): ${r.amt.toFixed(1)} of ${r.max}`);
    const applyAt = r.st.apply;
    await p.until(`G.player.flask === ${MX - 1}`, 8000).catch(() => {});
    r = await J(`const P = G.player, t = P.temps.get('regen_flask'); return { fl: P.flask, hp: P.hp, t: t && t.t, rate: t && t.mods.hpRegen, tile: (document.querySelector('#item-row .ab.flask .cnt') || {}).textContent, lv: +document.querySelector('#item-row .ab.flask').style.getPropertyValue('--lv'), cuts: document.querySelectorAll('#item-row .ab.flask .fl-cut').length, amt: (document.querySelector('#item-row .ab.flask .fl-amt') || {}).textContent };`);
    check(r.fl === MX - 1 && r.t > 1.4 && r.t <= 2, `it takes effect: ${r.fl} left, the HP coming back over 2 s (${r.rate && r.rate.toFixed(2)}/s, ${r.t && r.t.toFixed(2)} s left; it took effect at ${applyAt}s of the motion)`);
    // (game time, not the wall clock: a slow headless frame is cut short, so wait for the draught to run out)
    await p.until(`!G.player.temps.has('regen_flask')`, 10000).catch(() => {});
    await sleep(200);
    r = await J(`const P = G.player; return { hp: P.hp, max: P.stats.maxHp, hm: P.stats.healMul, tile: (document.querySelector('#item-row .ab.flask .cnt') || {}).textContent, lv: +document.querySelector('#item-row .ab.flask').style.getPropertyValue('--lv'), cuts: document.querySelectorAll('#item-row .ab.flask .fl-cut').length, amt: !!document.querySelector('#item-row .ab.flask .fl-amt') };`);
    const want = 20 + r.max * 0.4 * (1 + r.hm);
    check(Math.abs(r.hp - Math.min(r.max, want)) < 1.5, `2 s on: HP ${r.hp.toFixed(1)} (20 + ${(r.max * 0.4).toFixed(1)})`);
    check(r.tile === (MX - 1) + '/' + MX && Math.abs(r.lv - (MX - 1) / MX) < 1e-3 && r.cuts === MX - 1 && !r.amt, `the tile: ${r.tile}, the draught standing at ${r.lv} of the glass, ${r.cuts} lines between draughts, no number at its top right`);

    // ---- cut short by a shot before it takes effect: none taken
    await p.eval('play(); G.player.hp = 20; 1');
    await tap('Digit4');
    await sleep(300);
    await p.eval(`G.input.mouse[0] = true; G.input.mpressed[0] = true; 1`); await p.frames(3); await p.eval(`G.input.mouse[0] = false; G.input.mreleased[0] = true; 1`); await p.frames(3);
    await sleep(2000);
    r = await J(`const P = G.player; return { fl: P.flask, busy: G.ItemAnim.busy(), regen: !!P.temps.get('regen_flask') };`);
    check(r.fl === MX - 1 && !r.busy, `a shot puts it down before it takes effect: still ${r.fl}`);

    // ---- drunk dry: 0 can not be drunk
    await p.eval('play(); G.player.flask = 1; G.player.hp = 20; G.Flask.use(); 1');
    await p.until('G.player.flask === 0 && !G.ItemAnim.busy()', 8000).catch(() => {});
    r = await J(`const P = G.player; P.hp = 10; const ok = G.Flask.use(); return { ok, fl: P.flask, busy: G.ItemAnim.busy() };`);
    await p.frames(3);
    const dry = await J(`return { dry: document.querySelector('#item-row .ab.flask').classList.contains('dry'), tile: document.querySelector('#item-row .ab.flask .cnt').textContent };`);
    check(!r.ok && r.fl === 0 && !r.busy && dry.dry && dry.tile === '0/' + MX, `empty: not drunk, the tile ${dry.tile} and dim`);

    // ---- an area cleared: nothing; a guardian's fall: the flask and the HP full
    r = await J(`const P = G.player, GM = G.game; P.flask = 1; P.hp = 30; GM.areaCleared = false; GM.clearArea({}); return { fl: P.flask, hp: P.hp };`);
    check(r.fl === 1 && r.hp < 40, `a plain area cleared: the flask stays (${r.fl}), the HP stays (${r.hp})`);
    await sleep(1500); await p.eval('play(); 1');
    r = await J(`const P = G.player, GM = G.game; P.flask = 0; P.hp = 30; GM.areaCleared = false; GM.clearArea({ boss: true }); return { fl: P.flask, hp: P.hp, max: P.stats.maxHp, dead: !!P.dead };`);
    check(r.fl === MX && r.hp === r.max, `a guardian's fall: the flask full (${r.fl}) and the HP full (${r.hp}/${r.max}${r.dead ? ", dead" : ""})`);
    await sleep(2200);
    r = await J(`return { toast: [...document.querySelectorAll('.toast')].map((e) => e.textContent).filter((t) => /薬瓶/.test(t)).join('|') };`);
    check(r.toast.includes(`薬瓶が満ち、傷が癒えた（${MX}/${MX}）`), `the word of it: ${r.toast}`);
    await p.eval('play(); 1');

    // ---- kept: a save midway, the area's entry
    r = await J(`const P = G.player; P.flask = 1; const S = JSON.parse(JSON.stringify(G.MidSave.snapshot())); P.flask = 3; G.MidSave.apply(S); const a = P.flask;
      const snap = JSON.parse(JSON.stringify(G.game.playerSnap())); P.flask = 3; G.game.applyPlayerSnap(snap); return { a, b: P.flask };`);
    check(r.a === 1 && r.b === 1, `kept by a save midway (${r.a}) and by the entry's record (${r.b})`);

    // ---- a save from before: no flask in it, healing items in the pockets and the bag, the second pocket holding things
    r = await J(`const P = G.player, GM = G.game, IV = G.Inv; const c0 = GM.run.coins;
      const snap = JSON.parse(JSON.stringify(GM.playerSnap())); delete snap.flask;
      snap.invGrid.spec.c1 = [{ t: 'item', id: 'h_bandage', n: 3, x: 0, y: 0 }, { t: 'item', id: 'h_medkit', n: 1, x: 1, y: 0 }];
      snap.invGrid.spec.c2 = [{ t: 'item', id: 'u_plate', n: 2, x: 0, y: 0 }, { t: 'item', id: 'h_elixir', n: 1, x: 1, y: 0 }];
      snap.invGrid.bag = (snap.invGrid.bag || []).concat([{ t: 'item', id: 'h_ambrosia', n: 1, x: 7, y: 0 }]);
      snap.isel = { c1: 'h_bandage', c2: 'u_plate' };
      GM.applyPlayerSnap(snap);
      return { fl: P.flask, coins: GM.run.coins - c0, plate: P.itemCount('u_plate'), plateBag: IV.count(P.bag, 'item', 'u_plate'), heal: ['h_bandage', 'h_medkit', 'h_elixir', 'h_ambrosia'].map((id) => IV.countAll(P, 'item', id)), spec: Object.keys(P.spec), isel: P.isel };`);
    const back = Math.round(60 * 0.5) * 3 + Math.round(120 * 0.5) + Math.round(380 * 0.5) + Math.round(900 * 0.5);
    check(r.fl === MX && r.coins === back && r.plate === 2 && r.plateBag === 2 && r.heal.every((n) => n === 0) && r.spec.join() === 'g,c1', `an old save: the flask full (${r.fl}), the healing ones ${r.coins} coins (${back}), 鎧板 x${r.plate} from the second pocket into the bag (${r.plateBag}), pockets ${r.spec.join()}`);
    // the second pocket's things, the bag full: sold
    r = await J(`const P = G.player, GM = G.game, IV = G.Inv; const snap = JSON.parse(JSON.stringify(GM.playerSnap())); const c0 = GM.run.coins;
      const fill = []; for (let y = 0; y < P.bag.rows; y++) for (let x = 0; x < P.bag.cols; x++) fill.push({ t: 'valuable', id: 'v_bone', n: 1, x, y });
      snap.invGrid.bag = fill; snap.invGrid.spec.c1 = [{ t: 'item', id: 'u_iron', n: 50, x: 0, y: 0 }, { t: 'item', id: 'u_invis', n: 50, x: 1, y: 0 }, { t: 'item', id: 'h_troll', n: 50, x: 2, y: 0 }, { t: 'item', id: 'h_fairy', n: 1, x: 3, y: 0 }];
      snap.invGrid.spec.c2 = [{ t: 'item', id: 'u_plate', n: 2, x: 0, y: 0 }];
      GM.applyPlayerSnap(snap); return { coins: GM.run.coins - c0, plate: P.itemCount('u_plate'), want: IV.value(IV.make('item', 'u_plate', 2)), over: (P.over || []).filter((o) => o.id === 'u_plate').length, others: (P.over || []).map((o) => o.id).join() };`);
    check(r.plate === 0 && r.coins === r.want && r.over === 0, `the bag full: the second pocket's 鎧板 x2 sold for ${r.coins} (its price ${r.want}), none of it lost or left waiting (${r.over}; waiting for the box otherwise: ${r.others || 'none'})`);
    await p.eval('(() => { const P = G.player; P.inv = { u_plate: 2 }; P.bag.items = P.bag.items.filter((o) => o.type !== "valuable"); G.Inv.changed(P.bag); return 1; })()');

    // ---- key 5 uses the pocket
    await p.eval('play(); G.player.os = 0; 1');
    await tap('Digit5');
    await p.until('!G.ItemAnim.busy() && G.player.os > 0', 8000).catch(() => {});
    r = await J(`const P = G.player; return { os: P.os, n: P.itemCount('u_plate') };`);
    check(r.os > 0 && r.n === 1, `key 5 uses the pocket's 鎧板 (OS ${r.os}, ${r.n} left)`);

    // ---- old keys: the first pocket's keys are the flask's, the second's the pocket's
    r = await J(`const S = G.save.data.settings, keep = S.keys; S.keys = { item1: ['KeyH', null], item2: ['KeyJ', null] }; G.input.applyBinds(); const o = { f: G.BIND.flask, i: G.BIND.item1, k: Object.keys(S.keys) }; S.keys = keep; G.input.applyBinds(); return o;`);
    check(JSON.stringify(r.f) === '["KeyH"]' && JSON.stringify(r.i) === '["KeyJ"]' && !r.k.includes('item2'), `old key settings carried over: flask ${JSON.stringify(r.f)}, pocket ${JSON.stringify(r.i)}`);

    // ---- the kit (js/flask.js G.Medkit): the 功績's row gives 0-3 at the start and no longer raises the flask's most
    r = await J(`const F = G.Flask, K = G.Medkit, M = G.save.data.meta, keep = M.buy.flask, o = { max: [], start: [] };
      for (const n of [0, 1, 2, 3]) { M.buy.flask = n; o.max.push(F.max()); o.start.push(K.start()); }
      if (keep === undefined) delete M.buy.flask; else M.buy.flask = keep;
      const c = G.Meta.COMMON_BY.flask; o.row = { name: c.name, steps: c.steps, price: c.price, amount: c.amount }; return o;`);
    check(r.max.every((v) => v === 3) && JSON.stringify(r.start) === '[0,1,2,3]', `the flask's most stays 3 (${r.max.join()}), the 功績 gives ${r.start.join()} kits`);
    check(r.row.name === '救急キット' && JSON.stringify(r.row.price) === '[150,300,450]' && JSON.stringify(r.row.amount) === '[0,1,2,3]' && r.row.steps.length === 3, `the 功績's row: ${JSON.stringify(r.row)}`);
    // a kit used: 40% over 2 s, one less, the kit's own motion
    await p.eval('play(); var P = G.player; P.kits = 2; P.healSel = "kit"; P.flask = ' + MX + '; P.hp = 20; P.os = 0; 1');
    await p.frames(3);
    r = await J(`const el = document.querySelector('#item-row .ab.flask'); return { kit: el.classList.contains('kit'), ksel: el.classList.contains('ksel'), n: (el.querySelector('.fl-kit b') || {}).textContent };`);
    check(r.kit && r.ksel && r.n === '×2', `the flask tile shows the kits (${r.n}) and that the key uses one (${r.ksel})`);
    await tap('Digit4');
    r = await J(`return { busy: G.ItemAnim.busy(), using: G.abilities.usingId, kits: G.player.kits, fl: G.player.flask, plan: G.ItemAnim.stages('h_medkit').plan, dur: G.ItemAnim.stages('h_medkit').dur };`);
    check(r.busy && r.using === 'h_medkit' && r.kits === 2 && r.fl === MX && r.plan === 'kit', `a tap with the kit chosen: the kit's motion (${r.using}, ${r.plan}, ${r.dur}s), none spent yet`);
    await p.until('G.player.kits === 1', 10000).catch(() => {});
    r = await J(`const P = G.player, t = P.temps.get('regen_h_medkit'); return { kits: P.kits, fl: P.flask, t: t && t.t };`);
    check(r.kits === 1 && r.fl === MX && r.t > 1.4, `it takes effect: ${r.kits} kit left, the flask untouched (${r.fl}), the HP coming back over 2 s (${r.t && r.t.toFixed(2)})`);
    await p.until(`!G.player.temps.has('regen_h_medkit') && !G.ItemAnim.busy()`, 10000).catch(() => {});
    r = await J(`const P = G.player; return { hp: P.hp, max: P.stats.maxHp, hm: P.stats.healMul };`);
    check(Math.abs(r.hp - Math.min(r.max, 20 + r.max * 0.4 * (1 + r.hm))) < 1.5, `2 s on: HP ${r.hp.toFixed(1)} (20 + ${(r.max * 0.4).toFixed(1)})`);
    // the flask chosen: a tap drinks; the one chosen empty: the other is used
    await p.eval('play(); var P = G.player; P.healSel = "flask"; P.hp = 20; 1');
    await tap('Digit4');
    r = await J(`return { using: G.abilities.usingId };`);
    check(r.using === 'flask', `the flask chosen: a tap drinks (${r.using})`);
    await p.until('!G.ItemAnim.busy() && !G.player.temps.has("regen_flask")', 10000).catch(() => {});
    await p.eval('play(); var P = G.player; P.healSel = "flask"; P.flask = 0; P.hp = 20; 1');
    await tap('Digit4');
    r = await J(`return { using: G.abilities.usingId };`);
    check(r.using === 'h_medkit', `the flask empty: the tap uses the kit (${r.using})`);
    await p.until('G.player.kits === 0 && !G.ItemAnim.busy()', 10000).catch(() => {});
    r = await J(`const P = G.player, el = document.querySelector('#item-row .ab.flask'); return { kits: P.kits, sel: P.healSel, kit: el.classList.contains('kit') };`);
    check(r.kits === 0 && r.sel === 'flask' && !r.kit, `the last kit used: none left, the flask chosen again, the corner gone (${r.kit})`);
    // the wheel: held, while a kit is carried; with none the key drinks at once and no wheel comes
    await p.eval('play(); var P = G.player; P.kits = 2; P.flask = ' + MX + '; P.healSel = "flask"; P.hp = 20; key("Digit4", true); 1');
    await sleep(500); await p.frames(4);
    r = await J(`const w = G.ui._iw; return { open: !!w, list: w ? w.list : null, wheel: G.abilities.wheelOpen() };`);
    await p.eval('G.ui._iw && (G.ui._iw.sel = 1); key("Digit4", false); 1'); await p.frames(3);
    const r2 = await J(`return { sel: G.player.healSel, busy: G.ItemAnim.busy(), open: !!G.ui._iw };`);
    check(r.open && r.wheel && JSON.stringify(r.list) === '["flask","h_medkit"]' && r2.sel === 'kit' && !r2.busy && !r2.open, `held: the wheel of the two (${JSON.stringify(r.list)}); let go on the kit: the kit chosen (${r2.sel}), nothing used`);
    await p.eval('play(); var P = G.player; P.kits = 0; P.healSel = "flask"; P.hp = 20; key("Digit4", true); 1');
    await p.frames(2);
    r = await J(`return { using: G.abilities.usingId };`);
    await sleep(400); await p.frames(3);
    const r3 = await J(`return { open: !!G.ui._iw };`);
    await p.eval('key("Digit4", false); 1'); await p.frames(2);
    check(r.using === 'flask' && !r3.open, `no kit: the key drinks as it is pressed (${r.using}), no wheel when held (${r3.open})`);
    await p.until('!G.ItemAnim.busy()', 10000).catch(() => {});
    // a guardian's fall: the flask full, the kits as they were; kept by a save midway and by the area's record
    r = await J(`const P = G.player, GM = G.game; P.flask = 0; P.kits = 1; P.hp = 30; GM.areaCleared = false; GM.clearArea({ boss: true }); return { fl: P.flask, kits: P.kits };`);
    check(r.fl === MX && r.kits === 1, `a guardian's fall: the flask full (${r.fl}), the kits not added to (${r.kits})`);
    await sleep(2200); await p.eval('play(); 1');
    r = await J(`const P = G.player; P.kits = 2; P.healSel = 'kit'; const S = JSON.parse(JSON.stringify(G.MidSave.snapshot())); P.kits = 0; P.healSel = 'flask'; G.MidSave.apply(S); const a = [P.kits, P.healSel];
      const snap = JSON.parse(JSON.stringify(G.game.playerSnap())); P.kits = 0; P.healSel = 'flask'; G.game.applyPlayerSnap(snap); const b = [P.kits, P.healSel];
      delete snap.kits; delete snap.healSel; G.game.applyPlayerSnap(snap); return { a, b, c: [P.kits, P.healSel] };`);
    check(r.a.join() === '2,kit' && r.b.join() === '2,kit' && r.c.join() === '0,flask', `kept by a save midway (${r.a}) and the entry's record (${r.b}); a save from before them: none (${r.c})`);
    await p.eval('play(); 1');

    // ---- what draws from the consumables does not fail on the shorter list: the shop, chests, corpses, the merchant before a guardian
    r = await J(`const IV = G.Inv; let n = 0; for (let i = 0; i < 300; i++) { IV.chestLoot(i % 4); n++; } for (let i = 0; i < 300; i++) IV.rollThing('item', 0, 0); const s = []; for (let i = 0; i < 50; i++) s.push(G.game.pickOffer('util', new Set(), G.game.rng || new G.RNG(i)) ? 1 : 0); return { n, s: s.reduce((a, b) => a + b, 0) };`);
    check(r.n === 300 && r.s > 0, `chests and the shop's draws work on the shorter list (${r.s}/50 shop draws)`);

    await sleep(300);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nFLASK TEST FAILED (${fails.length})` : '\nFLASK TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
