'use strict';
// 甲冑師の工具箱 (u_toolbox: a legendary bag tool) and 金剛砥石 (u_chisel) as a ミシック, by hand in the inventory of a run:
//  1. the two as things: rarity, price, 1x2 cells, one to a cell, a pocket of neither; the codex's and the cards' words
//  2. the box held: every place with armour lights up, a line beside the cursor, a tag on the piece under it
//  3. dropped on a worn piece worn down: the durability whole and the box gone at once, then the workshop's screen with that piece
//     alone, free; one enchantment re-rolled and taken, no coin spent, back to the bag with the piece's card shown
//  4. left without the re-roll: the piece whole, the box spent, nothing re-rolled; a broken piece works again
//  5. on a whole piece in the bag: the screen left, the box is still there; its main re-rolled, the box gone
//  6. the right click's menu has a line for each piece; two quick clicks use nothing up; out of an open chest it is not used
//  7. saved and loaded, thrown down and picked up, put in a box: still there
//  8. the whetstone: one rarity up, one spent, two of them in two cells
//  9. a deep shop's shelf (extra, area 20): the whetstone seldomer than the box, the box as often as a legendary one is
//   node tests/toolbox_test.js     (the page on COOP_PORT, 9927; the browser on CDP_PORT, 9955)
//   TOOLBOX_OUT=<folder>           pictures too: the box held, over a piece, the re-roll, its candidates, the three tools' cards, on the ground
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9927, CDP = +process.env.CDP_PORT || (process.env.COOP_PORT ? PORT + 1 : 9955);
const OUT = process.env.TOOLBOX_OUT || '';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(CDP);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    const shot = async (n) => { if (!OUT) return; fs.mkdirSync(OUT, { recursive: true }); await sleep(250); await p.shot(path.join(OUT, n + '.png')); };
    await p.until("window.G && G.game && G.game.state === 'title'", 120000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.bgm && G.bgm.setVolume && G.bgm.setVolume(0); G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 60000);
    await p.running();
    await sleep(500);
    await p.eval(`(() => {
      const IV = G.Inv, P = () => G.player;
      window.__clean = () => { const q = P(); for (const k in q.equip) q.equip[k] = null; q.armLock = {}; q.bag.items = []; for (const k in q.spec) q.spec[k].items = []; IV.ground.slice().forEach((g) => IV.unground(g)); G.game.run.coins = 500; IV.changed(q.bag); q.recalc(); };
      window.__put = (c, it, x, y) => { it.x = x; it.y = y; c.items.push(it); IV.changed(c); return it; };
      window.__arm = (slot, frac) => { const d = G.ARMOR.find((a) => a.slot === slot && a.rarity === 'epic'), it = IV.makeArmor(d.id); it.dur = Math.round(IV.durMax(it) * frac); return it; };
      window.__box = (x, y) => __put(P().bag, IV.make('item', 'u_toolbox', 1), x, y);
      window.__open = (c) => { if (G.InvUI.isOpen()) G.InvUI.close(); G.ui.clearScreen(); G.game.state = 'playing'; G.InvUI.open(c || null, c ? { pos: P().pos.clone() } : null); };
      window.__mid = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
      window.__cell = (where, uid) => __mid('#inv-ui .iv-it[data-where="' + where + '"][data-uid="' + uid + '"]');
      window.__n = () => IV.count(P().bag, 'item', 'u_toolbox');
      window.__is = (it) => ({ dur: +IV.durFrac(it).toFixed(3), broken: !!it.broken, rr: it.rr || 0, main: it.main.id, ench: JSON.stringify(it.ench), box: __n(), coins: G.game.run.coins, inv: G.InvUI.isOpen(), forge: G.Forge.isOpen(), state: G.game.state });
      return 1; })()`);
    const mouse = (type, x, y, button, buttons) => p.send('Input.dispatchMouseEvent', { type, x, y, button: button || 'none', buttons: buttons || 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
    const take = async (a, b) => { await mouse('mouseMoved', a.x, a.y); await mouse('mousePressed', a.x, a.y, 'left', 1); for (let i = 1; i <= 10; i++) { await mouse('mouseMoved', a.x + (b.x - a.x) * i / 10, a.y + (b.y - a.y) * i / 10, 'left', 1); await sleep(16); } await p.frames(2); };
    const drop = async (b) => { await mouse('mouseReleased', b.x, b.y, 'left', 0); await p.frames(3); };

    // ---- 1. what they are
    let r = await J(`const IV = G.Inv, d = (id) => { const x = G.ITEM_BY_ID[id]; return [x.rarity, x.price, x.size.join('x'), x.slot, IV.maxStack(IV.make('item', id, 1))].join(); };
      const ut = G.ITEM_BY_ID.u_toolbox; return { chisel: d('u_chisel'), box: d('u_toolbox'), kit: d('u_repair'), hint: [IV.kitHint(ut), IV.kitHint(G.ITEM_BY_ID.u_chisel), IV.kitHint(G.ITEM_BY_ID.u_repair)], desc: ut.desc, icon: ut.icon !== G.ITEM_BY_ID.u_repair.icon && ut.icon !== '🧰', shape: !!G.ItemAnim.display('u_toolbox', { fit: 0.3 }) };`);
    check(r.chisel === 'mythic,1800,1x2,kit,1' && r.box === 'legendary,900,1x2,kit,1' && r.kit === 'epic,380,1x2,kit,3', `1. rarity, price, cells, stack: whetstone ${r.chisel} / box ${r.box} / kit ${r.kit}`);
    check(new Set(r.hint).size === 3 && /リロール/.test(r.hint[0]) && /全回復/.test(r.desc) && /指定/.test(r.desc), `1. the words: ${r.desc} / ${r.hint.join(' / ')}`);
    check(r.icon && r.shape, '1. an icon and a shape of its own');

    // ---- 2. held, 3. dropped on a worn piece that is worn down
    await J(`__clean(); const P = G.player, IV = G.Inv; window.A = __arm('chest', 0.4); window.B = __arm('head', 1); window.C = __arm('legs', 0.7); IV.equip(P, A, null); IV.equip(P, B, null); __put(P.bag, C, 3, 0);
      __put(P.bag, IV.make('item', 'u_repair', 1), 1, 0); __put(P.bag, IV.make('item', 'u_chisel', 1), 2, 0); window.K = __box(0, 0); __open(); return 1;`);
    await p.frames(3);
    const from = await p.eval("__cell('bag', K.uid)"), chest = await p.eval("__mid('#inv-ui .iv-eq[data-eq=\"chest\"]')"), side = { x: 1860, y: 1050 };
    const a0 = await J('return __is(A);');
    await take(from, { x: (from.x + side.x) / 2, y: from.y + 60 });
    r = await J("return { eq: [...document.querySelectorAll('.iv-eq.iv-glow')].map((n) => n.dataset.eq).sort().join(), bag: !!document.querySelector('.iv-it.iv-glow[data-uid=\"' + C.uid + '\"]'), guide: (document.querySelector('.iv-kitguide') || {}).textContent || '' };");
    check(r.eq === 'chest,head' && r.bag, `2. held: every piece lights up, whole ones too (worn ${r.eq}, the bag's ${r.bag})`);
    check(/耐久全回復＋能力指定リロール/.test(r.guide), `2. ... the line by the cursor: ${r.guide.trim()}`);
    await shot('1_held');
    for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', (from.x + side.x) / 2 + (chest.x - (from.x + side.x) / 2) * i / 8, from.y + 60 + (chest.y - from.y - 60) * i / 8, 'left', 1); await sleep(16); }
    await p.frames(2);
    r = await J("return { note: (document.querySelector('.iv-kitnote') || {}).textContent || '', bar: !!document.querySelector('.iv-dur.iv-mend') };");
    check(r.note === '全回復＋リロール' && r.bar, `2. ... over a worn-down piece: its tag and the bar's preview (${r.note})`);
    await shot('2_over');
    await drop(chest);
    r = await J("return Object.assign(__is(A), { rows: document.querySelectorAll('.ns-tile').length, name: (document.querySelector('.ns-card .nt-nm') || {}).textContent, want: G.ARMOR_BY_ID[A.id].name, back: (document.getElementById('c-cancel') || {}).textContent });");
    check(a0.dur < 0.45 && r.dur === 1 && r.box === 0 && r.rr === 0, `3. dropped: the durability ${a0.dur} -> ${r.dur}, the box spent (${a0.box} -> ${r.box}), nothing re-rolled yet`);
    check(r.forge && !r.inv && r.state === 'modal' && r.rows === 1 && r.name === r.want && /インベントリ/.test(r.back), `3. ... the workshop's screen with that piece alone (${r.rows}: ${r.name}; ${r.back})`);
    await p.eval("document.querySelector('[data-slot=\"0\"]').click(); 1"); await p.frames(2);
    r = await J("const b = document.getElementById('fg-roll'); return { t: b.textContent, dis: b.disabled };");
    check(/無料/.test(r.t) && !r.dis, `3. ... free (${r.t.trim()})`);
    await shot('3_reroll');
    await p.eval("document.getElementById('fg-roll').click(); 1"); await p.frames(3);
    r = await J('return Object.assign(__is(A), { cands: document.querySelectorAll(".ns-cand").length, want: G.Forge.choices(A, 0).length });');
    check(r.cands === r.want && r.cands > 8 && r.rr === 0 && r.coins === a0.coins, `3. ... every kind it can be made, nothing changed yet (${r.cands})`);
    await shot('4_candidates');
    await p.eval("{ const k = [...document.querySelectorAll('[data-aim]')].find((b, i) => G.Forge.choices(A, 0)[i].o.id !== A.ench[0].id); k.click(); k.click(); } 1"); await p.frames(3);
    r = await J("return Object.assign(__is(A), { sel: !!document.querySelector('.iv-eq[data-eq=\"chest\"].iv-sel, .iv-eq[data-eq=\"chest\"] .iv-sel'), card: (document.querySelector('#inv-ui .iv-card') || {}).textContent || '', name: G.ARMOR_BY_ID[A.id].name, said: [...document.querySelectorAll('#toasts > .toast:not(.iv-hush)')].map((n) => n.textContent).join(' | ') });");
    check(r.ench !== a0.ench && r.rr === 1 && r.coins === a0.coins && !r.forge, '3. ... taken: the enchantment is another, the screen gone after the one re-roll');
    check(r.inv && r.state === 'inv' && r.card.includes(r.name), `3. ... back in the bag, the piece's card shown (${r.state})`);
    check(r.said.includes(r.name) && /[+＋]\d/.test(r.said), `3. ... what came of it is still said (${r.said.slice(0, 60)})`);
    await p.eval('G.InvUI.close(); G.ui.clearScreen(); 1');

    // ---- 4. left without the re-roll; a broken piece
    r = await J(`__clean(); const P = G.player, IV = G.Inv; window.A = __arm('chest', 0); A.dur = 0; A.broken = true; IV.equip(P, A, null); if (!P.equip.chest) P.equip.chest = A; P.recalc(); const def0 = P.stats.defense; window.K = __box(0, 0); __open(); await new Promise((q) => setTimeout(q, 80)); return Object.assign(__is(A), { def0 });`);
    const b0 = r, k4 = await p.eval("__cell('bag', K.uid)"), c4 = await p.eval("__mid('#inv-ui .iv-eq[data-eq=\"chest\"]')");
    await take(k4, c4); await drop(c4);
    await p.eval("document.getElementById('c-cancel').click(); 1"); await p.frames(3);
    r = await J('return Object.assign(__is(A), { def: G.player.stats.defense });');
    check(b0.broken && !r.broken && r.dur === 1 && r.def > b0.def0, `4. a broken piece works again (defence ${b0.def0} -> ${r.def})`);
    check(r.box === 0 && r.rr === 0 && r.ench === b0.ench && r.main === b0.main && r.inv && !r.forge, '4. left without the re-roll: the box spent, the piece as it was, back in the bag');
    await p.eval('G.InvUI.close(); G.ui.clearScreen(); 1');

    // ---- 5. a whole piece in the bag
    await J("__clean(); window.A = __arm('hands', 1); __put(G.player.bag, A, 3, 1); window.K = __box(0, 0); __open(); return 1;"); await p.frames(3);
    const w0 = await J('return __is(A);'), k5 = await p.eval("__cell('bag', K.uid)"), c5 = await p.eval("__cell('bag', A.uid)");
    await take(k5, c5); r = await p.eval("(document.querySelector('.iv-kitnote') || {}).textContent || ''"); await drop(c5);
    check(r === 'リロール', `5. over a whole piece the tag says the re-roll only (${r})`);
    r = await J('return __is(A);'); check(r.forge && r.box === 1, `5. dropped on it: the screen is up, the box not spent yet (${r.box})`);
    await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await p.frames(3);
    r = await J('return __is(A);'); check(!r.forge && r.inv && r.box === 1 && r.rr === 0 && r.ench === w0.ench, `5. Esc: back in the bag, the box still there (${r.box}), nothing changed`);
    const k6 = await p.eval("__cell('bag', K.uid)"), c6 = await p.eval("__cell('bag', A.uid)");
    await take(k6, c6); await drop(c6);
    await p.eval("document.querySelector('[data-slot=\"m\"]').click(); 1"); await p.frames(2);
    await p.eval("document.getElementById('fg-roll').click(); 1"); await p.frames(3); await p.eval("{ const k = document.querySelector('[data-aim=\"0\"]'); k.click(); k.click(); } 1"); await p.frames(3);
    r = await J('return __is(A);'); check(r.main !== w0.main && r.rr === 1 && r.box === 0 && r.coins === w0.coins && r.inv && !r.forge, `5. again, its main re-rolled (${w0.main} -> ${r.main}): the box spent with it, no coin, back in the bag`);
    await p.eval('G.InvUI.close(); G.ui.clearScreen(); 1');

    // ---- 6. the menu, two quick clicks, out of a chest
    r = await J(`__clean(); const P = G.player, IV = G.Inv; window.A = __arm('chest', 0.5); window.B = __arm('feet', 1); IV.equip(P, A, null); __put(P.bag, B, 3, 0); window.K = __box(0, 0); __open(); await new Promise((q) => setTimeout(q, 80));
      const el = document.querySelector('.iv-it[data-where="bag"][data-uid="' + K.uid + '"]'), c = __cell('bag', K.uid);
      const press = (b) => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: b, clientX: c.x, clientY: c.y, pointerId: 1 })); window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: b, clientX: c.x, clientY: c.y, pointerId: 1 })); };
      press(2); await new Promise((q) => setTimeout(q, 80)); return { menu: [...document.querySelectorAll('.iv-menu [data-i]')].map((n) => n.textContent.trim()), a: G.ARMOR_BY_ID[A.id].name, b: G.ARMOR_BY_ID[B.id].name };`);
    const la = r.menu.findIndex((t) => t.includes('耐久全回復＋リロール') && t.includes('装備中') && t.includes(r.a)), lb = r.menu.findIndex((t) => /リロール：/.test(t) && !/全回復/.test(t) && t.includes(r.b));
    check(la >= 0 && lb >= 0, `6. the menu: a line for each piece (${r.menu.slice(0, 3).join(' / ')})`);
    if (la >= 0) { await p.eval(`document.querySelectorAll('.iv-menu [data-i]')[${la}].click(); 1`); await p.frames(3); r = await J('return __is(A);'); check(r.forge && r.dur === 1 && r.box === 0, `6. ... chosen, it works as the drop does (durability ${r.dur}, boxes ${r.box})`); }
    await p.eval("(() => { const b = document.getElementById('c-cancel'); if (b) b.click(); G.InvUI.close(); G.ui.clearScreen(); return 1; })()");
    await J("__clean(); window.A = __arm('chest', 0.5); G.Inv.equip(G.player, A, null); window.K = __box(0, 0); __open(); return 1;"); await p.frames(3);
    const k7 = await p.eval("__cell('bag', K.uid)");
    for (let i = 0; i < 2; i++) { await mouse('mouseMoved', k7.x, k7.y); await mouse('mousePressed', k7.x, k7.y, 'left', 1); await mouse('mouseReleased', k7.x, k7.y, 'left', 0); await sleep(60); }
    r = await J('return __is(A);'); check(r.box === 1 && !r.forge && r.dur < 0.6, `6. two quick clicks: only a word on how it is used (boxes ${r.box})`);
    await J("__clean(); window.A = __arm('chest', 0.5); G.Inv.equip(G.player, A, null); window.X = G.Inv.container(5, 4, 'test', 'chest'); window.K = __put(X, G.Inv.make('item', 'u_toolbox', 1), 0, 0); __open(X); return 1;"); await p.frames(3);
    const k8 = await p.eval("__cell('cont', K.uid)"), c8 = await p.eval("__mid('#inv-ui .iv-eq[data-eq=\"chest\"]')");
    await take(k8, c8); await drop(c8);
    r = await J('return Object.assign(__is(A), { still: X.items.includes(K) });'); check(r.still && !r.forge && r.dur < 0.6, `6. out of an open chest: not used, still in it (${r.still})`);
    await p.eval('G.InvUI.close(); G.ui.clearScreen(); 1');

    // ---- 7. kept
    r = await J(`__clean(); const P = G.player, IV = G.Inv, o = {}; __box(0, 0); const s = JSON.parse(JSON.stringify(IV.snap(P))); P.bag.items = []; IV.load(P, s); o.load = __n();
      const it = P.bag.items.find((q) => q.id === 'u_toolbox'); IV.remove(P.bag, it); IV.dropToGround(it, P.pos.clone()); o.ground = IV.ground.filter((g) => g.it.id === 'u_toolbox').length; const g = IV.ground.find((q) => q.it.id === 'u_toolbox'); o.up = IV.pickUp(g); o.bag = __n();
      const c = IV.container(4, 3, 'test', 'chest'), i2 = P.bag.items.find((q) => q.id === 'u_toolbox'); IV.remove(P.bag, i2); o.left = IV.put(c, i2); o.inBox = IV.count(c, 'item', 'u_toolbox'); return o;`);
    check(r.load === 1 && r.ground === 1 && r.bag === 1 && r.left === 0 && r.inBox === 1, `7. saved and loaded, thrown down and picked up, put in a box (${JSON.stringify(r)})`);

    // ---- 8. the whetstone
    r = await J(`__clean(); const P = G.player, IV = G.Inv, CH = G.Chisel, W = G.weapons; P.weapons = [W.make(G.WEAPONS.find((x) => x.rarity === 'rare' && !x.mythic).id)]; P.wIdx = 0; P.wOrder = null; W.order(); W.equip(false);
      P.addItem('u_chisel', 2); const all = P.bag.items.filter((q) => q.id === 'u_chisel'), o = { cells: all.length, r0: P.weapons[0].def.rarity }; o.why = CH.use(CH.arms()[0], all[0], P.bag); o.r1 = P.weapons[0].def.rarity; o.left = IV.count(P.bag, 'item', 'u_chisel'); return o;`);
    check(r.cells === 2 && r.why === '' && r.r0 === 'rare' && r.r1 === 'epic' && r.left === 1, `8. two whetstones in ${r.cells} cells; one of them: ${r.r0} -> ${r.r1}, ${r.left} left`);

    // ---- 9. the shelves
    r = await J(`const GM = G.game, R = G.Run, c0 = R.cur, a0 = GM.area, n = 6000, o = {}; try { R.set('extra', 5); GM.area = 20; const rng = new G.RNG(5), used = new Set(); for (let i = 0; i < n; i++) { const t = GM.pickOffer('util', used, rng); if (t) o[t.id] = (o[t.id] || 0) + 100 / n; } } finally { R.cur = c0; GM.area = a0; }
      return { chisel: +(o.u_chisel || 0).toFixed(2), box: +(o.u_toolbox || 0).toFixed(2), fairy: +(o.h_fairy || 0).toFixed(2) };`);
    check(r.chisel > 0.9 && r.chisel < 3 && r.box > 2.8 && r.box < 5.2 && r.chisel < r.box, `9. a deep shelf, of 100: the whetstone ${r.chisel} (4.0 as a legendary one), the box ${r.box}, the fairy ${r.fairy}`);

    if (OUT) {
      await J("__clean(); const P = G.player, IV = G.Inv; window.A = __arm('chest', 0.5); IV.equip(P, A, null); __put(P.bag, IV.make('item', 'u_repair', 1), 1, 0); window.Z = __put(P.bag, IV.make('item', 'u_chisel', 1), 2, 0); window.K = __box(0, 0); __open(); return 1;"); await p.frames(3);
      for (const [n, v] of [['5_card_whetstone', 'Z'], ['6_card_toolbox', 'K']]) { const c = await p.eval(`__cell('bag', ${v}.uid)`); await mouse('mouseMoved', c.x, c.y); await p.frames(3); await shot(n); }
      await J("const P = G.player, IV = G.Inv; G.InvUI.close(); G.ui.clearScreen(); G.game.state = 'playing'; G.input.locked = true; P.pitch = -0.75; const f = { x: -Math.sin(P.yaw), z: -Math.cos(P.yaw) }; ['u_repair', 'u_toolbox', 'u_chisel'].forEach((id, i) => { const at = P.pos.clone(); at.x += f.x * 1.5 - f.z * (i - 1) * 0.6; at.z += f.z * 1.5 + f.x * (i - 1) * 0.6; IV.dropToGround(IV.make('item', id, 1), at); }); return 1;");
      await sleep(1500); await shot('7_ground');
    }
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nTOOLBOX TEST FAILED (${fails.length})` : '\nTOOLBOX TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
