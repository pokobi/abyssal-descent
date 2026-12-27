'use strict';
// The flask (js/flask.js, 2026-12): its draughts (three at every difficulty, for everyone: tests/items3_test.js), each 40% of max HP given back over 2 s once it takes effect; not drunk with the HP full
// or with it empty; put down before it takes effect (a shot) it is as full as it was; full again - the HP with it - when a guardian falls,
// and nowhere else; kept by a save midway and by the area's entry (the lantern's restart); a save from before (no flask in it, healing
// consumables held, a second consumable pocket) loads without a page error, the healing ones turned into coins, the pocket's things in
// the bag (or sold); key 4 drinks, key 5 uses the one pocket; the HUD tile shows the count and what a draught gives.
// The kit (G.Medkit): dropped one at a time from its box in the bag's screen (dragged out, its menu), taken up from the ground
// with the interact key, three carried at most (one carrying three leaves it lying), not dropped in the hall nor while being used.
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
    const tap = async (code) => { await p.eval(`new Promise((ok) => { key('${code}', true); requestAnimationFrame(() => requestAnimationFrame(() => { key('${code}', false); ok(1); })); })`); await p.frames(2); };   // (two frames down by the page's own count: let go from here, a busy computer made a hold of it)

    // ---- the start: full, no healing things carried, no second pocket
    let r = await J(`const P = G.player; return { fl: P.flask, inv: P.inv, spec: Object.keys(P.spec), max: G.Flask.max(), base: G.Flask.base(), frac: G.Flask.FRAC, items: ['h_bandage','h_medkit','h_elixir','h_regen','h_apple','h_ambrosia'].filter((id) => G.ITEM_BY_ID[id]),
      troll: G.ITEM_BY_ID.h_troll.desc, trollHeal: G.ITEM_BY_ID.h_troll.data.heal, water: G.ITEM_BY_ID.h_water.cat, waterHeal: G.ITEM_BY_ID.h_water.data.heal, keys: [G.BIND.flask, G.BIND.item1, G.BIND.item2] };`);
    // (the run's draughts: 3 at every difficulty, whatever was bought)
    const MX = r.max;
    check(r.fl === MX && MX === 3 && r.base === 3 && r.frac === 0.4, `a run starts with the flask full (${r.fl}/${r.max}, ${r.frac})`);
    check(!Object.keys(r.inv).length && r.spec.join() === 'g,c1,h', `nothing for healing carried at the start (${JSON.stringify(r.inv)}), pockets ${r.spec.join()}`);
    check(!r.items.length && r.troll === '最大HP+15（永続）。' && !r.trollHeal && r.water === 'util' && !r.waterHeal, `the six healing items gone (${r.items.join() || 'none'}); トロールの心臓 / 聖水 heal nothing`);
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
    r = await J(`const P = G.player, t = P.temps.get('regen_flask'); return { fl: P.flask, hp: P.hp, t: t && t.t, rate: t && t.mods.hpRegen, tile: (document.querySelector('#hud .ab.flask .cnt') || {}).textContent, lv: +document.querySelector('#hud .ab.flask').style.getPropertyValue('--lv'), cuts: document.querySelectorAll('#hud .ab.flask .fl-cut').length, amt: (document.querySelector('#hud .ab.flask .fl-amt') || {}).textContent };`);
    check(r.fl === MX - 1 && r.t > 1.4 && r.t <= 2, `it takes effect: ${r.fl} left, the HP coming back over 2 s (${r.rate && r.rate.toFixed(2)}/s, ${r.t && r.t.toFixed(2)} s left; it took effect at ${applyAt}s of the motion)`);
    // (game time, not the wall clock: a slow headless frame is cut short, so wait for the draught to run out)
    await p.until(`!G.player.temps.has('regen_flask')`, 40000).catch(() => {});
    await sleep(200);
    r = await J(`const P = G.player; return { hp: P.hp, max: P.stats.maxHp, hm: P.stats.healMul, tile: (document.querySelector('#hud .ab.flask .cnt') || {}).textContent, lv: +document.querySelector('#hud .ab.flask').style.getPropertyValue('--lv'), cuts: document.querySelectorAll('#hud .ab.flask .fl-cut').length, amt: !!document.querySelector('#hud .ab.flask .fl-amt') };`);
    const want = 20 + r.max * 0.4 * (1 + r.hm);
    check(Math.abs(r.hp - Math.min(r.max, want)) < 1.5, `2 s on: HP ${r.hp.toFixed(1)} (20 + ${(r.max * 0.4).toFixed(1)})`);
    check(r.tile === (MX - 1) + '/' + MX && Math.abs(r.lv - (MX - 1) / MX) < 1e-3 && r.cuts === MX - 1 && !r.amt, `the tile: ${r.tile}, the draught standing at ${r.lv} of the glass, ${r.cuts} lines between draughts, no number at its top right`);

    // ---- cut short by a shot before it takes effect: none taken
    await p.eval('play(); G.player.hp = 20; 1');
    // (the shot is counted in the page's own frames, a few after the draught is begun: by the wall clock it may come once it has taken effect)
    await p.eval(`window._shot = 0; { let n = 0; const f = () => { if (G.ItemAnim.busy()) n++; if (n === 6) { G.input.mouse[0] = true; G.input.mpressed[0] = true; } if (n >= 6) window._shot++; if (window._shot === 4) { G.input.mouse[0] = false; G.input.mreleased[0] = true; return; } requestAnimationFrame(f); }; requestAnimationFrame(f); } 1`);
    await tap('Digit4');
    await p.until('window._shot >= 4', 10000).catch(() => {}); await p.frames(3);
    await sleep(2000);
    r = await J(`const P = G.player; return { fl: P.flask, busy: G.ItemAnim.busy(), regen: !!P.temps.get('regen_flask') };`);
    check(r.fl === MX - 1 && !r.busy, `a shot puts it down before it takes effect: still ${r.fl}`);

    // ---- drunk dry: 0 can not be drunk
    await p.eval('play(); G.player.flask = 1; G.player.hp = 20; G.Flask.use(); 1');
    await p.until('G.player.flask === 0 && !G.ItemAnim.busy()', 8000).catch(() => {});
    r = await J(`const P = G.player; P.hp = 10; const ok = G.Flask.use(); return { ok, fl: P.flask, busy: G.ItemAnim.busy() };`);
    await p.frames(3);
    const dry = await J(`return { dry: document.querySelector('#hud .ab.flask').classList.contains('dry'), tile: document.querySelector('#hud .ab.flask .cnt').textContent };`);
    check(!r.ok && r.fl === 0 && !r.busy && dry.dry && dry.tile === '0/' + MX, `empty: not drunk, the tile ${dry.tile} and dim`);

    // ---- an area cleared: nothing; a guardian's fall: the flask and the HP full
    r = await J(`const P = G.player, GM = G.game; P.flask = 1; P.hp = 30; GM.areaCleared = false; GM.clearArea({}); return { fl: P.flask, hp: P.hp };`);
    check(r.fl === 1 && r.hp < 40, `a plain area cleared: the flask stays (${r.fl}), the HP stays (${r.hp})`);
    await sleep(1500); await p.eval('play(); 1');
    r = await J(`const P = G.player, GM = G.game; P.flask = 0; P.hp = 30; GM.areaCleared = false; GM.clearArea({ boss: true }); return { fl: P.flask, hp: P.hp, max: P.stats.maxHp, dead: !!P.dead };`);
    check(r.fl === MX && r.hp === r.max, `a guardian's fall: the flask full (${r.fl}) and the HP full (${r.hp}/${r.max}${r.dead ? ", dead" : ""})`);
    await sleep(2200);
    r = await J(`return { toast: [...document.querySelectorAll('.toast')].map((e) => e.textContent).filter((t) => /薬瓶/.test(t)).join('|') };`);
    check(r.toast.includes(`薬瓶を補充・傷が癒えた（${MX}/${MX}）`), `the word of it: ${r.toast}`);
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
    check(r.fl === MX && r.coins === back && r.plate === 2 && r.plateBag === 2 && r.heal.every((n) => n === 0) && r.spec.join() === 'g,c1,h', `an old save: the flask full (${r.fl}), the healing ones ${r.coins} coins (${back}), アーマープレート x${r.plate} from the second pocket into the bag (${r.plateBag}), pockets ${r.spec.join()}`);
    // the second pocket's things, the bag full: sold
    r = await J(`const P = G.player, GM = G.game, IV = G.Inv; const snap = JSON.parse(JSON.stringify(GM.playerSnap())); const c0 = GM.run.coins;
      const fill = []; for (let y = 0; y < P.bag.rows; y++) for (let x = 0; x < P.bag.cols; x++) fill.push({ t: 'valuable', id: 'v_bone', n: 1, x, y });
      snap.invGrid.bag = fill; snap.invGrid.spec.c1 = [{ t: 'item', id: 'h_water', n: 50, x: 0, y: 0 }, { t: 'item', id: 'u_invis', n: 50, x: 1, y: 0 }, { t: 'item', id: 'h_troll', n: 50, x: 2, y: 0 }, { t: 'item', id: 'h_fairy', n: 1, x: 3, y: 0 }];
      snap.invGrid.spec.c2 = [{ t: 'item', id: 'u_plate', n: 2, x: 0, y: 0 }];
      GM.applyPlayerSnap(snap); return { coins: GM.run.coins - c0, plate: P.itemCount('u_plate'), want: IV.value(IV.make('item', 'u_plate', 2)), over: (P.over || []).filter((o) => o.id === 'u_plate').length, others: (P.over || []).map((o) => o.id).join() };`);
    check(r.plate === 0 && r.coins === r.want && r.over === 0, `the bag full: the second pocket's アーマープレート x2 sold for ${r.coins} (its price ${r.want}), none of it lost or left waiting (${r.over}; waiting for the box otherwise: ${r.others || 'none'})`);
    await p.eval('(() => { const P = G.player; P.inv = { u_plate: 2 }; P.bag.items = P.bag.items.filter((o) => o.type !== "valuable"); G.Inv.changed(P.bag); return 1; })()');

    // ---- key 5 uses the pocket
    await p.eval('play(); G.player.os = 0; 1');
    await tap('Digit5');
    await p.until('!G.ItemAnim.busy() && G.player.os > 0', 8000).catch(() => {});
    r = await J(`const P = G.player; return { os: P.os, n: P.itemCount('u_plate') };`);
    check(r.os > 0 && r.n === 1, `key 5 uses the pocket's アーマープレート (OS ${r.os}, ${r.n} left)`);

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
    r = await J(`const el = document.querySelector('#hud .ab.flask'); return { kit: el.classList.contains('kit'), ksel: el.classList.contains('ksel'), n: (el.querySelector('.fl-kit b') || {}).textContent };`);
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
    r = await J(`const P = G.player, el = document.querySelector('#hud .ab.flask'); return { kits: P.kits, sel: P.healSel, kit: el.classList.contains('kit') };`);
    check(r.kits === 0 && r.sel === 'flask' && !r.kit, `the last kit used: none left, the flask chosen again, the corner gone (${r.kit})`);
    // the wheel: held, with one kind as with two; a tap with the flask alone drinks as the key is let go; with nothing left no wheel comes
    await p.eval('play(); var P = G.player; P.kits = 2; P.flask = ' + MX + '; P.healSel = "flask"; P.hp = 20; key("Digit4", true); 1');
    await sleep(500); await p.frames(4);
    r = await J(`const w = G.ui._iw; return { open: !!w, list: w ? w.list : null, wheel: G.abilities.wheelOpen() };`);
    await p.eval('G.ui._iw && (G.ui._iw.sel = 1); key("Digit4", false); 1'); await p.frames(3);
    const r2 = await J(`return { sel: G.player.healSel, busy: G.ItemAnim.busy(), open: !!G.ui._iw };`);
    check(r.open && r.wheel && JSON.stringify(r.list) === '["flask","h_medkit"]' && r2.sel === 'kit' && !r2.busy && !r2.open, `held: the wheel of the two (${JSON.stringify(r.list)}); let go on the kit: the kit chosen (${r2.sel}), nothing used`);
    await p.eval('play(); var P = G.player; P.kits = 0; P.healSel = "flask"; P.hp = 20; key("Digit4", true); 1');
    await sleep(400); await p.frames(3);
    const r3 = await J(`const w = G.ui._iw, s = document.querySelector('#iwheel .iw-seg'), b = s && s.getBBox(); return { open: !!w, list: w ? w.list : null, ring: b ? [Math.round(b.width), Math.round(b.height)] : null };`);
    await p.eval('key("Digit4", false); 1'); await p.frames(3);
    const r4 = await J(`return { busy: G.ItemAnim.busy(), open: !!G.ui._iw, sel: G.player.healSel };`);
    check(r3.open && JSON.stringify(r3.list) === '["flask"]' && r3.ring && r3.ring[0] > 370 && r3.ring[1] > 370 && !r4.busy && !r4.open && r4.sel === 'flask', `no kit: held, the wheel of the flask alone (${JSON.stringify(r3)}); let go: nothing drunk`);
    await tap('Digit4');
    r = await J(`return { using: G.abilities.usingId };`);
    check(r.using === 'flask', `no kit: a tap drinks (${r.using})`);
    await p.until('!G.ItemAnim.busy()', 10000).catch(() => {});
    await p.eval('play(); var P = G.player; P.flask = 0; P.kits = 0; P.hp = 20; key("Digit4", true); 1'); await sleep(400); await p.frames(3);
    r = await J(`return { open: !!G.ui._iw, busy: G.ItemAnim.busy() };`); await p.eval('key("Digit4", false); G.player.flask = ' + MX + '; 1'); await p.frames(2);
    check(!r.open && !r.busy, `nothing left to drink: no wheel, nothing used (${JSON.stringify(r)})`);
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

    // ---- the kit passed on by hand: its box beside the pockets, one dropped at a time (dragged out, or its menu), on the ground
    // as a thing anyone takes up with the interact key, three carried at most (G.Medkit.MAX)
    await p.eval('play(); var P = G.player; P.kits = 3; P.healSel = "kit"; P.hp = P.stats.maxHp; G.Inv.ground.slice().forEach((g) => G.Inv.unground(g)); G.InvUI.open(null); 1');
    await p.frames(4); await sleep(300);
    r = await J(`const b = document.querySelector('#inv-ui .iv-kit'), r0 = b && b.getBoundingClientRect(); window.KB = { scr: document.querySelector('#inv-ui .iv-screen'), cell: b, box: document.querySelector('#inv-ui .iv-kitsp') };
      return { has: !!b, n: b && (b.querySelector('.iv-n') || {}).textContent, x: r0 && Math.round(r0.left + r0.width / 2), y: r0 && Math.round(r0.top + r0.height / 2), inBag: !!(b && b.closest('[data-grid]')), max: G.Medkit.MAX, desc: G.Medkit.desc() };`);
    check(r.has && r.n === '3' && !r.inBag && r.max === 3, `the bag's screen shows the kits' box beside the pockets (×${r.n}, not a cell of the bag), the most carried ${r.max}`);
    check(/最大3個まで所持/.test(r.desc), `the kit's description says how many are carried at most (${r.desc})`);
    const KX = r.x, KY = r.y;
    // a right click held on it: its menu, none dropped (the hold that threw one away is gone)
    await p.eval(`(() => { const e = document.querySelector('#inv-ui .iv-kit'); e.dispatchEvent(new PointerEvent('pointerdown', { button: 2, buttons: 2, clientX: ${KX}, clientY: ${KY}, bubbles: true, cancelable: true })); return 1; })()`);
    await sleep(1100); await p.frames(4); await sleep(200);
    r = await J(`const P = G.player; return { kits: P.kits, gn: G.Inv.ground.length, menu: [...document.querySelectorAll('.iv-menu [data-i]')].some((d) => /1個落とす/.test(d.textContent)) };`);
    check(r.kits === 3 && r.gn === 0 && r.menu, `a right click held on the kit: its menu, none dropped (${JSON.stringify(r)})`);
    // its menu's 1個落とす: one laid on the ground at your feet
    await p.eval(`(() => { const m = [...document.querySelectorAll('.iv-menu [data-i]')].find((d) => /1個落とす/.test(d.textContent)); if (m) m.click(); return m ? 1 : 0; })()`);
    await p.frames(4); await sleep(250);
    r = await J(`const P = G.player, g = G.Inv.ground, b = document.querySelector('#inv-ui .iv-kit'); return { kits: P.kits, sel: P.healSel, gn: g.length, gt: g.map((o) => o.it.type + ':' + o.it.id), near: g.length ? Math.hypot(g[0].pos.x - P.pos.x, g[0].pos.z - P.pos.z) : -1,
      n: b && (b.querySelector('.iv-n') || {}).textContent, same: !!b && b === KB.cell && document.querySelector('#inv-ui .iv-screen') === KB.scr, tile: (document.querySelector('#hud .ab.flask .fl-kit b') || {}).textContent, look: g.length ? g[0].g.children.length : 0 };`);
    check(r.kits === 2 && r.sel === 'kit' && r.gn === 1 && r.gt[0] === 'kit:h_medkit' && r.near >= 0 && r.near < 2.5, `its menu's 1個落とす: one kit laid at the feet (${r.kits} left, ground ${JSON.stringify(r.gt)}, ${r.near.toFixed(2)} m away)`);
    check(r.n === '2' && r.same, `the box shows ×${r.n} at once, the screen and the cell the same nodes (not built again: ${r.same})`);
    check(r.tile === '×2', `the flask tile's corner follows (${r.tile})`);
    // its menu (a left click): 1個落とす, twice - the last one gone, the flask chosen again, the box gone
    for (let i = 0; i < 2; i++) {
      await p.eval(`(() => { const e = document.querySelector('#inv-ui .iv-kit'); if (!e) return 0; const q = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('click', { button: 0, clientX: q.left + 5, clientY: q.top + 5, bubbles: true })); return 1; })()`);
      await p.frames(2);
      await p.eval(`(() => { const m = [...document.querySelectorAll('.iv-menu [data-i]')].find((d) => /1個落とす/.test(d.textContent)); if (m) m.click(); return m ? 1 : 0; })()`);
      await p.frames(4); await sleep(250);
    }
    r = await J(`const P = G.player; return { kits: P.kits, sel: P.healSel, gn: G.Inv.ground.length, box: !!document.querySelector('#inv-ui .iv-kit'), kitTile: document.querySelector('#hud .ab.flask').classList.contains('kit') };`);
    check(r.kits === 0 && r.sel === 'flask' && r.gn === 3, `its menu's 1個落とす twice: none left (${r.kits}), the flask chosen again (${r.sel}), three on the ground (${r.gn})`);
    check(!r.box && !r.kitTile, `with none carried the box is not shown (${r.box}), nor the tile's corner (${r.kitTile})`);
    // dragged as a thing of the bag is (the browser's own mouse): a plain press still opens its menu; held and moved over the bag, or back
    // over its own box, nothing is dropped (and that release opens no menu); let go out of the screen's places, one laid at the feet
    {
      // (the browser's own mouse, in a window of a set size: the bag's screen laid out whole, the kit's box in it)
      await p.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false }); await sleep(300); await p.frames(3);
      const mouse = (type, x, y, button, buttons) => p.send('Input.dispatchMouseEvent', { type, x, y, button: button || 'none', buttons: buttons || 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
      const hold = async (a, b) => { await mouse('mouseMoved', a.x, a.y); await mouse('mousePressed', a.x, a.y, 'left', 1); for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', a.x + (b.x - a.x) * i / 8, a.y + (b.y - a.y) * i / 8, 'left', 1); await sleep(16); } await p.frames(2); };
      const ghost = `(() => { const g = document.querySelector('.iv-ghost'); return g ? (g.classList.contains('iv-out') && getComputedStyle(g.querySelector('.iv-binl')).display !== 'none' ? 'out' : 'in') : ''; })()`;
      await p.eval('G.player.kits = 2; G.player.healSel = "kit"; G.Inv.onChange && G.Inv.onChange(G.player.bag); 1'); await p.frames(3);
      const D = JSON.parse(await p.eval(`JSON.stringify((() => { const m = (s) => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return { x: Math.round(q.left + q.width / 2), y: Math.round(q.top + q.height / 2) }; }; return { kit: m('#inv-ui .iv-kit'), bag: m('#inv-ui [data-grid="bag"]'), g0: G.Inv.ground.length, w: innerWidth, h: innerHeight }; })())`));
      if (D.kit && D.bag) {
        await mouse('mouseMoved', D.kit.x, D.kit.y); await mouse('mousePressed', D.kit.x, D.kit.y, 'left', 1); await mouse('mouseReleased', D.kit.x, D.kit.y, 'left', 0); await p.frames(3);
        r = await J(`return { menu: !!document.querySelector('.iv-menu') && [...document.querySelectorAll('.iv-menu [data-i]')].some((d) => /1個落とす/.test(d.textContent)), ghost: !!document.querySelector('.iv-ghost'), kits: G.player.kits, gn: G.Inv.ground.length };`);
        check(r.menu && !r.ghost && r.kits === 2 && r.gn === D.g0, `a plain press on the kit (not moved): its menu, nothing held, none dropped (${JSON.stringify(r)} at ${JSON.stringify(D)})`);
        await mouse('mousePressed', D.bag.x, D.bag.y, 'left', 1); await mouse('mouseReleased', D.bag.x, D.bag.y, 'left', 0); await p.frames(3); // (the menu put away: it lies over the kit's cell)
        await hold(D.kit, D.bag);
        const over = await p.eval(ghost);
        await mouse('mouseReleased', D.bag.x, D.bag.y, 'left', 0); await p.frames(3);
        r = await J(`return { kits: G.player.kits, gn: G.Inv.ground.length, ghost: !!document.querySelector('.iv-ghost'), menu: !!document.querySelector('.iv-menu') };`);
        check(over === 'in' && r.kits === 2 && r.gn === D.g0 && !r.ghost && !r.menu, `held by a drag (${over}) and let go over the bag: nothing dropped, put back (${JSON.stringify(r)})`);
        await hold(D.kit, D.bag); for (let i = 1; i <= 4; i++) { await mouse('mouseMoved', D.bag.x + (D.kit.x - D.bag.x) * i / 4, D.bag.y + (D.kit.y - D.bag.y) * i / 4, 'left', 1); await sleep(16); }
        await mouse('mouseReleased', D.kit.x, D.kit.y, 'left', 0); await p.frames(3);
        r = await J(`return { kits: G.player.kits, gn: G.Inv.ground.length, menu: !!document.querySelector('.iv-menu') };`);
        check(r.kits === 2 && r.gn === D.g0 && !r.menu, `dragged back over its own box and let go: nothing dropped, no menu from that release (${JSON.stringify(r)} at ${JSON.stringify(D)})`);
        await hold(D.kit, D.bag);
        const out = JSON.parse(await p.eval(`JSON.stringify([[8, 8], [innerWidth - 8, innerHeight / 2], [8, innerHeight / 2], [innerWidth / 2, 8], [innerWidth / 2, innerHeight - 8]].find(([x, y]) => { const t = G.InvUI._target(x, y); return t && t.ground; }) || null)`));
        if (out) {
          for (let i = 1; i <= 6; i++) { await mouse('mouseMoved', D.bag.x + (out[0] - D.bag.x) * i / 6, D.bag.y + (out[1] - D.bag.y) * i / 6, 'left', 1); await sleep(16); }
          await p.frames(2);
          const cue = await p.eval(ghost);
          await mouse('mouseReleased', out[0], out[1], 'left', 0); await p.frames(3); await sleep(200);
          r = await J(`const P = G.player, g = G.Inv.ground.slice(${D.g0}), b = document.querySelector('#inv-ui .iv-kit'); return { kits: P.kits, sel: P.healSel, gt: g.map((o) => o.it.type + ':' + o.it.id), near: g.length ? Math.hypot(g[0].pos.x - P.pos.x, g[0].pos.z - P.pos.z) : -1, n: b && (b.querySelector('.iv-n') || {}).textContent,
            ts: [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).filter((t) => /落とした/.test(t)).length, ghost: !!document.querySelector('.iv-ghost') };`);
          check(cue === 'out' && r.kits === 1 && r.sel === 'kit' && r.gt.join() === 'kit:h_medkit' && r.near >= 0 && r.near < 2.5 && r.n === '1' && r.ts > 0 && !r.ghost, `held out of the screen's places it says 捨てる (${cue}); let go there, one laid at the feet (${JSON.stringify(r)})`);
        } else { check(false, 'the kit dragged out: no place found that throws away'); await mouse('mouseReleased', D.bag.x, D.bag.y, 'left', 0); }
        await p.eval(`G.Inv.ground.slice(${D.g0}).forEach((g) => G.Inv.unground(g)); G.player.kits = 0; G.player.healSel = 'flask'; G.Inv.onChange && G.Inv.onChange(G.player.bag); 1`); await p.frames(3);
      } else check(false, `the kit dragged: its box or the bag not found (${JSON.stringify(D)})`);
      await p.send('Emulation.clearDeviceMetricsOverride'); await sleep(300); await p.frames(3);
    }
    // not dropped in the hall
    r = await J(`const GM = G.game, w = G.world, st = GM.stage, lb = w.lobby, P = G.player, n0 = G.Inv.ground.length; P.kits = 1; GM.stage = 'lobby'; w.lobby = true; const hall = !!(G.Lobby && G.Lobby.active); let ok; try { ok = G.Medkit.drop(); } finally { GM.stage = st; w.lobby = lb; } const k = P.kits; P.kits = 0; return { ok, k, hall, gn: G.Inv.ground.length - n0 };`);
    check(r.hall && !r.ok && r.k === 1 && !r.gn, `not dropped in the hall (${r.ok}, ${r.k} kept, ${r.gn} laid)`);
    await p.eval('G.InvUI.close(); play(); 1'); await sleep(400); await p.frames(4);
    // taken up with the interact key: the prompt names it, the count goes up, it leaves the ground; it never goes into the bag
    // (a step from it, looking down at it: the prompt is for what is looked at)
    const stand = (i) => `(() => { const g = G.Inv.ground[${i}], P = G.player; P.pos.set(g.pos.x, g.g.position.y + 0.05, g.pos.z + 1.2); P.vel && P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.8; return 1; })()`;
    const aim = (i) => `(() => { const g = G.Inv.ground[${i}], P = G.player, d = g.pos.clone().sub(G.camera.position); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); return 1; })()`;
    await p.eval('play(); G.player.kits = 0; ' + stand(0)); await p.frames(3); await p.eval(aim(0)); await p.frames(4); await p.eval(aim(0)); await p.frames(4);
    r = await J(`const el = document.getElementById('interact-panel'); return { t: el ? el.textContent : '', hid: !el || el.classList.contains('hidden'), bag: G.player.bag.items.length };`);
    const bag0 = r.bag;
    check(!r.hid && /救急キット/.test(r.t) && /拾う/.test(r.t), `standing by it, the prompt names it (${r.t.replace(/\s+/g, ' ').slice(0, 60)})`);
    await tap('KeyE'); await p.until('G.player.kits === 1', 3000).catch(() => {});
    // (a press the game's frame did not see - the page held between frames - pressed once more)
    if (!(await J('return G.player.kits;'))) { console.log('     (the first press not seen: pressed again)'); await tap('KeyE'); await p.until('G.player.kits === 1', 3000).catch(() => {}); }
    r = await J(`const P = G.player; return { kits: P.kits, gn: G.Inv.ground.length, bag: P.bag.items.length, tile: (document.querySelector('#hud .ab.flask .fl-kit b') || {}).textContent };`);
    check(r.kits === 1 && r.gn === 2 && r.bag === bag0 && r.tile === '×1', `the interact key takes it up: ${r.kits} kit, ${r.gn} left on the ground, the bag untouched, the tile ×1 (${r.tile})`);
    // three carried: not taken up, told so, it stays
    await p.eval('play(); G.player.kits = 3; ' + stand(0)); await p.frames(3); await p.eval(aim(0)); await p.frames(4); await p.eval(aim(0)); await p.frames(4);
    r = await J(`const el = document.getElementById('interact-panel'); return { t: el ? el.textContent : '' };`);
    check(/これ以上持てない/.test(r.t), `with three carried the prompt says no more are carried (${r.t.replace(/\s+/g, ' ').slice(0, 80)})`);
    await tap('KeyE'); await p.frames(3);
    r = await J(`const P = G.player, ts = [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent); return { kits: P.kits, gn: G.Inv.ground.length, ts };`);
    check(r.kits === 3 && r.gn === 2 && r.ts.some((t) => /これ以上持てない/.test(t)), `with three carried: not taken up (${r.kits}), still on the ground (${r.gn}), told so (${r.ts.join(' / ').slice(0, 80)})`);
    // the one at the lips is not dropped; the count stays right
    await p.eval('play(); var P = G.player; P.kits = 1; P.healSel = "kit"; P.hp = 20; G.Medkit.use(); 1'); await p.frames(2);
    r = await J(`const ok = G.Medkit.drop(); return { ok, kits: G.player.kits, using: G.abilities.usingId, spare: G.Medkit.spare() };`);
    check(!r.ok && r.kits === 1 && r.using === 'h_medkit' && r.spare === 0, `the kit being used is not dropped (${r.ok}, ${r.kits}, spare ${r.spare})`);
    await p.until('G.player.kits === 0 && !G.ItemAnim.busy()', 10000).catch(() => {});
    r = await J(`return { kits: G.player.kits, sel: G.player.healSel, t: !!G.player.temps.get('regen_h_medkit') };`);
    check(r.kits === 0 && r.sel === 'flask', `and it is used as ever (${r.kits} left, ${r.sel} chosen)`);
    // kept by a save midway: the ones on the ground (as kits) and the count; a count over the most is brought down to it
    r = await J(`const P = G.player; P.kits = 2; const S = JSON.parse(JSON.stringify(G.MidSave.snapshot()));
      const snap = JSON.parse(JSON.stringify(G.game.playerSnap())); P.kits = 0; G.game.applyPlayerSnap(snap); const back = P.kits; snap.kits = 7; G.game.applyPlayerSnap(snap);
      const ser = G.Inv.ser(G.Inv.ground[0].it), de = G.Inv.de(ser);
      return { back, over: P.kits, ser: ser.t + ':' + ser.id, de: de.type + ':' + de.id, def: !!G.Inv.def(de), json: JSON.stringify(S).split('"t":"kit"').length - 1 };`);
    check(r.back === 2 && r.over === 3, `the count kept by the entry's record (${r.back}); one over the most read as ${r.over}`);
    check(r.ser === 'kit:h_medkit' && r.de === 'kit:h_medkit' && r.def && r.json === 2, `a kit on the ground written and read back as one (${r.ser} -> ${r.de}), the save midway keeps both on the ground (${r.json})`);
    await p.eval('play(); G.player.kits = 0; G.player.healSel = "flask"; G.Inv.ground.slice().forEach((g) => G.Inv.unground(g)); 1');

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
