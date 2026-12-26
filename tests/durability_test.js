'use strict';
// The wear of the weapons (js/durability.js, js/wearlook.js) and the chests (js/chest.js) in a run, solo. The numbers by themselves:
// durability_check.js (node only). Sound off.
//  1. a new gun: whole, its line under its name; foes shot down wear it by 1.5% each, the blade not; the line and the surface follow
//  2. from a quarter down: the warning once, the line blinking from a tenth, broken with half the damage, wire and tape on it, sparks and
//     no error when it is fired; mended: its own shape again
//  3. the blade: the same, by its own blows
//  4. saved and loaded, thrown down (its look on the ground another one than a new one's) and picked up: as worn as it was
//  5. the repair kit and the gun oil dropped on a weapon in the bag's screen: what it would be mended to shown on its line first
//  6. the merchant's workbench: its row, mended, raised one rarity; coins as the buttons say, the screen not made anew
//  7. the shrine's prayer mends what is in the hands
//  8. an ornate chest: a worn weapon in it, its cell; the same key again takes all of it; the coins counted
//  every shader made on the way went through
//   node tests/durability_test.js     (the page on COOP_PORT, 9871)
//   OUT=<folder>                      pictures too: the gun and the blade at 100 / 60 / 25 / 0%, the ground, the workbench, the chest
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9871, OUT = process.env.OUT || '';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const near = (a, b, e) => Math.abs(a - b) <= (e || 1e-6);
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    const shot = async (n) => { if (!OUT) return; fs.mkdirSync(OUT, { recursive: true }); await sleep(300); await p.shot(path.join(OUT, n + '.png')); };
    await p.until("window.G && G.game && G.game.state === 'title'", 120000); await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 60000); await p.running(); await sleep(500);
    await p.eval(`(() => {
      const P = G.player, W = G.weapons, GM = G.game, E = G.enemies, D = window.DT = { said: [] };
      for (const k of ['toast', 'toastSmall']) { const f = G.ui[k]; G.ui[k] = function (s) { D.said.push(String(s)); return f.apply(this, arguments); }; }
      D.play = () => { if (G.InvUI.isOpen()) G.InvUI.close(); G.ui.clearScreen(); GM.state = 'playing'; };
      D.gone = () => { for (const e of E.list.slice()) { e.alive = false; e.remove && e.remove(); } E.list.length = 0; };
      D.arm = (id, m) => { D.play(); P.weapons = [W.make(id), W.make('b_triad')]; P.wIdx = 0; P.wOrder = null; W.order && W.order(); P.melee = W.makeMelee(m); P.meleeMode = false; P.recalc(); W.equip(false); };
      // (a foe felled outright by the gun, or by the blade)
      D.fell = (n, by) => { for (let i = 0; i < n; i++) { const q = P.pos.clone(); q.z -= 6; const e = E.spawn(G.ENEMY_BY_ID.brute_normal, 5, q, { noSplit: true, noLoot: true }); e.shield = e.maxShield = 0; G.combat.damageEnemy(e, e.maxHp * 50, by === 'blade' ? { src: 'melee', pos: q } : { src: 'bullet', weapon: P.weapon, pos: q }); } D.gone(); };
      // (what is seen of it: how many of its meshes wear, how far, whether it is bound up)
      D.look = () => { let n = 0, u = -1, wire = 0; W.vmRoot.traverse((o) => { if (!o.isMesh || Array.isArray(o.material)) return; let v = o; while (v && v.visible) v = v.parent; if (v) return; const k = o.material.customProgramCacheKey ? o.material.customProgramCacheKey() : ''; if (k === 'arm-wear') n++; if (o.material.color && [0x6a4630, 0x55503f].includes(o.material.color.getHex())) wire++; }); return { n, wire }; };
      D.line = () => { const e = document.getElementById('arm-dur'), f = e && e.querySelector('.ad-f'); if (!e) return null; const r = e.getBoundingClientRect(), q = f.getBoundingClientRect(); return { on: r.width > 20 && r.height > 1 && !e.classList.contains('off'), k: +e.style.getPropertyValue('--dk'), w: q.width / r.width, cls: e.className }; };
      return 1; })()`);

    // ---- 1. whole, then worn ----
    await p.eval("DT.arm('a_ranger', 'm_katana'); 1"); await p.frames(6);
    let r = await J('return { k: G.weapons.durOf(G.player.weapon), line: DT.line(), look: DT.look() };');
    check(r.k === 1 && r.line && r.line.on && r.line.k === 1, `a new gun: whole, its line under its name (${JSON.stringify(r.line)})`);
    check(r.look.n > 0 && !r.look.wire, `its surface can wear, nothing bound on it (${JSON.stringify(r.look)})`);
    await shot('gun_100');
    await p.eval('DT.fell(20); 1'); await sleep(400);
    r = await J('return { k: G.weapons.durOf(G.player.weapon), m: G.weapons.durOf(G.player.melee), line: DT.line() };');
    check(near(r.k, 0.7, 1e-6) && r.m === 1, `twenty foes: 30% gone, the blade as it was (${r.k} / ${r.m})`);
    check(near(r.line.k, 0.7, 0.006) && near(r.line.w, 0.7, 0.05), `the line follows (${JSON.stringify(r.line)})`);
    await p.eval('G.Dur.set(G.player.weapon, 0.6); G.Dur.hud(); 1'); await p.frames(4); await shot('gun_60');

    // ---- 2. the warning, broken, mended ----
    await p.eval('G.Dur.set(G.player.weapon, 0.21); DT.said.length = 0; window.__hit = G.weapons.gunView(G.player.weapon).hit; DT.fell(3); 1'); await p.frames(3);
    r = await J('return { said: DT.said, line: DT.line(), hit: G.weapons.gunView(G.player.weapon).hit };');
    check(r.said.filter((s) => /耐久\d+%/.test(s)).length === 1 && r.hit === await p.eval('__hit'), `20%: said once, as strong as ever (${r.said.join(' / ')})`);
    await shot('gun_25');
    await p.eval('G.Dur.set(G.player.weapon, 0.09); G.Dur.hud(); 1');
    check(/blink/.test((await J('return DT.line();')).cls), 'a tenth: the line blinks');
    await p.eval('DT.said.length = 0; DT.fell(9); 1'); await p.frames(8);
    r = await J('return { said: DT.said, k: G.weapons.durOf(G.player.weapon), hit: G.weapons.gunView(G.player.weapon).hit, h0: __hit, line: DT.line(), look: DT.look(), n: G.player.weapons.length };');
    check(r.k === 0 && r.said.filter((s) => /破損/.test(s)).length === 1 && near(r.hit, r.h0 / 2, 1e-6), `broken: said once, half the damage (${r.hit} of ${r.h0})`);
    check(/brk/.test(r.line.cls) && r.look.wire > 0 && r.n === 2, `its line in pieces, wire and tape on it, still in the hands (${JSON.stringify(r.look)})`);
    await shot('gun_0');
    r = await J("let n = 0; const f = G.fx.sparks; G.fx.sparks = function () { n++; return f.apply(this, arguments); }; const w = G.player.weapon; w.mag = 20; for (let i = 0; i < 3; i++) { w.cd = 0; G.weapons.shoot(w, G.weapons.stats(w)); await new Promise((q) => setTimeout(q, 160)); } G.fx.sparks = f; return { n };").catch((e) => ({ e: String(e) }));
    check(r.n > 0, `fired: sparks off it (${JSON.stringify(r)})`);
    await p.eval('G.Dur.mend(G.player.weapon, 1); 1'); await p.frames(4);
    r = await J('return { look: DT.look(), hit: G.weapons.gunView(G.player.weapon).hit, h0: __hit, kept: "dur" in G.player.weapon };');
    check(!r.look.wire && r.hit === r.h0 && !r.kept, `mended: its own shape and strength again (${JSON.stringify(r)})`);

    // ---- 3. the blade ----
    await p.eval('G.player.meleeMode = true; G.weapons.melee.equip(false); 1'); await sleep(500);
    await shot('blade_100');
    await p.eval("window.__dmg = G.weapons.meleeView(G.player.melee).dmg; DT.fell(10, 'blade'); 1"); await p.frames(4);
    r = await J('return { m: G.weapons.durOf(G.player.melee), g: G.weapons.durOf(G.player.weapons[0]), line: DT.line() };');
    check(near(r.m, 0.85, 1e-6) && r.g === 1 && near(r.line.k, 0.85, 0.006), `ten by the blade: 15% off it, the gun as it was (${r.m} / ${r.g})`);
    for (const k of [0.6, 0.25]) { await p.eval(`G.Dur.set(G.player.melee, ${k}); G.Dur.hud(); 1`); await p.frames(4); await shot(`blade_${k * 100}`); }
    await p.eval("G.Dur.set(G.player.melee, 0.01); DT.fell(1, 'blade'); 1"); await p.frames(8);
    r = await J('return { look: DT.look(), dmg: G.weapons.meleeView(G.player.melee).dmg, d0: __dmg };');
    check(r.look.wire > 0 && near(r.dmg, r.d0 / 2, 1e-6), `the blade broken: bound up, half the damage (${JSON.stringify(r)})`);
    await shot('blade_0');
    await p.eval('G.player.meleeMode = false; G.weapons.equip(false); 1'); await p.frames(4);

    // ---- 4. saved, on the ground, picked up ----
    r = await J(`const P = G.player, W = G.weapons; G.Dur.set(P.weapons[0], 0.4237); G.Dur.set(P.weapons[1], 0); const s = JSON.parse(JSON.stringify(G.game.playerSnap()));
      G.game.applyPlayerSnap(s); await new Promise((q) => setTimeout(q, 600)); return { g: P.weapons.map((w) => W.durOf(w)), m: W.durOf(P.melee) };`);
    check(near(r.g[0], 0.4237) && r.g[1] === 0 && r.m === 0, `saved and loaded: as worn as it was (${JSON.stringify(r)})`);
    r = await J(`const P = G.player, IV = G.Inv, it = G.game.gunItem(P.weapons[1]), n0 = IV.ground.length, at = P.pos.clone(); at.z -= 1.6; at.y += 0.4; IV.dropToGround(it, at); IV.dropToGround(G.game.gunItem(Object.assign({}, P.weapons[1], { dur: undefined })), at.clone().setX(at.x + 0.9));
      await new Promise((q) => setTimeout(q, 1800)); const L = IV.ground.slice(n0); const aged = L.map((g) => { let n = 0; g.look.traverse((q) => { if (q.isMesh && !Array.isArray(q.material) && q.material.customProgramCacheKey() === 'arm-wear') n++; }); return n; });
      return { n: L.length, dur: L.map((g) => W0(g.it)), aged }; function W0(x) { return G.weapons.durOf(x); }`);
    check(r.n === 2 && r.dur.join() === '0,1' && r.aged[0] > 0 && r.aged[1] === 0, `on the ground: one broken and seen to be, one new (${JSON.stringify(r)})`);
    await p.eval('G.player.pitch = -0.5; 1'); await p.frames(4); await shot('ground');
    r = await J('const IV = G.Inv, g = IV.ground.find((x) => x.it.type === "gun" && G.weapons.durOf(x.it) === 0), it = g.it; IV.unground(g); G.player.weapons.pop(); G.game.takeGun(it); return G.player.weapons.map((w) => G.weapons.durOf(w));');
    check(r.length === 2 && r.includes(0), `picked up: still broken (${r})`);

    // ---- 5. the repair kit, the gun oil ----
    r = await J(`const P = G.player, IV = G.Inv; DT.play(); P.weapons = [G.weapons.make('a_ranger'), G.weapons.make('b_triad')]; P.wIdx = 0; G.weapons.equip(false); P.melee = G.weapons.makeMelee('m_katana'); G.Dur.set(P.weapons[0], 0.5); P.bag.items = []; IV.put(P.bag, IV.make('item', 'u_repair', 2)); const kit = P.bag.items[0];
      const t = G.Dur.kitWorst(), gain = G.Dur.useKit(t, kit, P.bag), a = [G.weapons.durOf(P.weapons[0]), IV.count(P.bag, 'item', 'u_repair')]; G.Dur.set(P.weapons[0], 1); const no = G.Dur.useKit(G.Dur.arms()[0], kit, P.bag);
      return { gain, a, no, left: IV.count(P.bag, 'item', 'u_repair') };`);
    check(near(r.gain, 0.3) && near(r.a[0], 0.8) && r.a[1] === 1 && r.no === -1 && r.left === 1, `the repair kit: +30%, one spent; none on a whole one (${JSON.stringify(r)})`);
    // (with the mouse: from the bag onto the gun's box, onto the blade's, onto a gun lying in the bag)
    const mouse = (type, x, y, button, buttons) => p.send('Input.dispatchMouseEvent', { type, x, y, button: button || 'none', buttons: buttons || 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
    const mid = (sel) => J(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };`);
    for (const [id, to] of [['u_gunoil', '.iv-wbox[data-wslot="0"]'], ['u_repair', '.iv-wbox[data-melee]'], ['u_gunoil', 'bag']]) {
      await p.eval(`(() => { const P = G.player, IV = G.Inv; for (const k in P.spec) P.spec[k].items = []; DT.play(); P.bag.items = []; for (const w of P.weapons.concat(P.melee)) G.Dur.set(w, 0.5);
        IV.give(P, 'item', '${id}', 2); const g = G.game.gunItem(P.weapons[1]); IV.put(P.bag, g); G.InvUI.open(null); return 1; })()`); await p.frames(4); await sleep(250);
      const uid = await p.eval(`G.player.bag.items.find((x) => x.id === '${id}').uid`), gu = await p.eval("G.player.bag.items.find((x) => x.type === 'gun').uid"), dst = to === 'bag' ? `#inv-ui .iv-it[data-where="bag"][data-uid="${gu}"]` : '#inv-ui ' + to;
      const a = await mid(`#inv-ui .iv-it[data-where="bag"][data-uid="${uid}"]`), b = await mid(dst); if (!a || !b) { check(false, `${id} on ${to}: not on the screen (${JSON.stringify([a, b])})`); continue; }
      await mouse('mouseMoved', a.x, a.y); await mouse('mousePressed', a.x, a.y, 'left', 1); for (let i = 1; i <= 10; i++) { await mouse('mouseMoved', a.x + (b.x - a.x) * i / 10, a.y + (b.y - a.y) * i / 10, 'left', 1); await sleep(16); } await p.frames(2);
      const v = await J(`const e = document.querySelector(${JSON.stringify(dst)}), n = e.querySelector('.iv-kitnote'), d = e.querySelector('.iv-dur'); return { note: n && n.textContent, pf: d && d.style.getPropertyValue('--pf'), lit: d && d.classList.contains('iv-mend') };`);
      await shot('mend_' + id + (to === 'bag' ? '_bag' : '')); await mouse('mouseReleased', b.x, b.y, 'left', 0); await p.frames(4);
      const k = id === 'u_repair' ? 0.8 : 0.7;
      r = await J(`const P = G.player, g = P.bag.items.find((x) => x.type === 'gun'), o = ${to === 'bag' ? 'g' : to.includes('melee') ? 'P.melee' : 'P.weapons[0]'}; return { k: G.weapons.durOf(o), left: G.Inv.count(P.bag, 'item', '${id}'), pocket: P.spec.c1.items.length, marks: document.querySelectorAll('.iv-kitnote, .iv-dur.iv-mend').length };`);
      check((v.note || '').replace(/\s+/g, '') === `50%→${k * 100}%` && +v.pf === k && v.lit, `${id} held over ${to}: its line and tag say what it would be (${JSON.stringify(v)})`);
      check(near(r.k, k) && r.left === 1 && !r.pocket && !r.marks, `... dropped: mended so far, one spent, nothing left on the line (${JSON.stringify(r)})`);
    }
    await p.eval('DT.play(); 1');

    // ---- 6. the workbench ----
    await p.eval("DT.play(); G.game.run.freeArea = -1; G.game.rewardPending = null; G.game.transitioning = false; G.game.enterArea(6, 'shop'); 1");
    await p.until("G.game.stage === 'shop' && !!G.world.workshop && !!G.world.workshop.arms && !!G.game.shop", 30000); await p.running(); await sleep(500);
    await p.eval("(() => { DT.play(); const P = G.player, a = G.world.workshop.arms; G.Dur.set(P.weapons[0], 0.25); G.game.run.coins = 50000; P.pos.set(a.x - 2.2, P.pos.y, a.z); P.yaw = -Math.PI / 2; P.pitch = -0.2; return 1; })()"); await p.frames(6); await shot('bench');
    await p.eval("G.game.useWorkshop('arms'); 1"); await p.frames(3); await shot('bench_screen');
    r = await J(`const P = G.player, el = document.querySelector('#screens [data-sig="bench"]'), one = el && el.querySelector('.ns-bw[data-i="0"]'), fix = one && (one.classList.contains('on') || one.click(), el.querySelector('[data-act="fix"]')), c0 = G.game.run.coins, want = G.Dur.fixCost(P.weapons[0], P.weapons[0].def); if (!fix) return { none: 1 };
      const rows = el.querySelectorAll('.ns-bs.own .ns-bw').length, line = el.querySelectorAll('.ns-bs.own .ns-bw > s').length; fix.click(); await new Promise((q) => setTimeout(q, 120)); const el2 = document.querySelector('#screens [data-sig="bench"]');
      return { rows, line, paid: c0 - G.game.run.coins, want, k: G.weapons.durOf(P.weapons[0]), same: el === el2 && one === el2.querySelector('.ns-bw[data-i="0"]'), off: !el2.querySelector('[data-act="fix"]') };`);
    check(r.rows === 3 && r.line === 3 && r.paid === r.want && r.want > 0 && r.k === 1 && r.off, `the workbench: three rows with their lines, mended for what it says (${JSON.stringify(r)})`);
    check(r.same, 'its screen is not made anew');
    await sleep(600);
    r = await J(`const P = G.player, up = document.querySelector('#screens [data-act="up"]'), c0 = G.game.run.coins, r0 = P.weapons[0].def.rarity, want = G.Dur.upCost(G.Dur.arms()[0]); G.Dur.set(P.weapons[0], 0.4); const w2 = G.Dur.upCost(G.Dur.arms()[0]); up.click(); await new Promise((q) => setTimeout(q, 120));
      const O = G.RARITY_ORDER; return { step: O.indexOf(P.weapons[0].def.rarity) - O.indexOf(r0), paid: c0 - G.game.run.coins, want, w2, k: G.weapons.durOf(P.weapons[0]) };`);
    check(r.step === 1 && r.paid === r.w2 && r.w2 > r.want && r.k === 1, `raised one rarity, whole; a worn one is taken in for less (${JSON.stringify(r)})`);

    // ---- 7. the prayer ----
    r = await J("DT.play(); const P = G.player; for (const w of P.weapons.concat(P.melee)) G.Dur.set(w, 0.3); const n = G.Dur.mendHeld(); return { n, k: P.weapons.concat(P.melee).map((w) => G.weapons.durOf(w)) };");
    check(r.n === 3 && r.k.every((k) => k === 1), `the prayer: all three whole (${JSON.stringify(r)})`);

    // ---- 8. a chest ----
    r = await J(`const P = G.player, IV = G.Inv; DT.play(); P.bag.items = []; IV.changed(P.bag); for (const k in P.spec) P.spec[k].items = [];
      const it = window.__it = { type: 'chest', tier: 2, icon: '💎', pos: P.pos.clone(), opened: true, openAnim: 1 }; it.pos.z -= 2; G.Chest.enter(G.game.area); const sd = G.game.seed; let arm; for (let i = 0; i < 40 && !arm; i++) { G.game.seed = sd + i; it.cont = G.Chest.fill(it); arm = it.cont.items.find((o) => IV.isArm(o)); } G.game.seed = sd; window.__arm = arm; G.game.spillChest(it);
      return { inv: G.InvUI.isOpen(), mine: G.Chest.open() === it, n: it.cont.items.length, k: arm ? G.weapons.durOf(arm) : -1, first: G.RARITY[IV.def(it.cont.items[0]).rarity].tier };`);
    await p.frames(3); await shot('chest');
    check(r.inv && r.mine && r.k >= 0 && r.k <= 0.3 && r.first >= 3, `an ornate chest: its screen, a worn weapon in it, an epic or better on top (${JSON.stringify(r)})`);
    await p.eval("window.dispatchEvent(new KeyboardEvent('keydown', { code: G.BIND.interact[0], bubbles: true, cancelable: true })); 1"); await p.frames(3);
    const c = await J('const P = G.player, all = P.bag.items.concat(P.weapons, P.melee); return { inv: G.InvUI.isOpen(), left: __it.cont.items.length, bag: P.bag.items.length, dur: P.bag.items.filter((o) => G.Inv.isArm(o)).map((o) => +G.weapons.durOf(o).toFixed(3)) };');
    check(!c.inv && c.left === 0 && c.bag > 0, `the same key again: all of it taken, the screen shut (${JSON.stringify(c)})`);
    check(c.dur.some((k) => near(k, r.k, 0.002)), `the weapon in the bag as worn as it lay there (${c.dur})`);

    // ---- the shaders ----
    r = await J("const L = G.renderer.info.programs || []; return { n: L.length, wear: L.filter((q) => String(q.cacheKey).includes('arm-wear')).length, bad: L.filter((q) => q.diagnostics && q.diagnostics.runnable === false).map((q) => q.diagnostics.fragmentShader.log.slice(0, 300)) };");
    check(r.wear > 0 && !r.bad.length, `the shaders of what wears are made and run (${r.wear} of ${r.n}) ${r.bad.join(' | ')}`);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 4).join(' | ').slice(0, 800));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nDURABILITY TEST FAILED (${fails.length})` : '\nDURABILITY TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
