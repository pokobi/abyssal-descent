'use strict';
// The whetstone (金剛砥石, js/chisel.js): a weapon in hand, the melee weapon or one in the bag goes one rarity up - the same weapon, with the
// numbers of the higher rarity - and one whetstone is spent; a legendary, a mythic one and bare hands are refused and nothing is spent;
// the raised weapons in saves, on the ground and in the hall's kit; its menu in the bag. Then what is left of the weapon parts taken out of
// the game (2026-12): an old run's are sold once as it loads, the ones in its boxes and on its ground are gone, nothing drops one and no
// bench stands. Last, shift + click on armour in a loot container.
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9991;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(600);
    const J = async (body) => JSON.parse(await p.eval(`JSON.stringify((() => { ${body} })())`));
    // two guns in hand (one with attachments, an element and kills), the katana, a legendary pistol and a common gun in the bag
    await p.eval(`window.__kit = (n) => { const P = G.player, W = G.weapons, IV = G.Inv, a = W.make('a_crusader'); a.atts = { optic: 'o_reddot', muzzle: 'm_supp' }; a.el = 'fire'; a.kills = 7; a.mag = 5;
      P.weapons = [a, W.make('b_triad')]; P.wIdx = 0; W.switchTo(0); P.melee = W.makeMelee('m_katana'); P.bag.items = []; IV.stow(P, G.game.gunItem(W.make('p_twin'))); IV.stow(P, G.game.gunItem(W.make('s_wasp')));
      for (let i = 0; i < n; i++) IV.put(P.bag, IV.make('item', 'u_chisel', 1)); IV.changed(P.bag); G.ui.refreshWeapon(); P.recalc(); };
      window.__stone = () => G.player.bag.items.find((o) => o.id === 'u_chisel'); window.__use = (pick) => { const a = G.Chisel.arms().find(pick); return G.Chisel.use(a, __stone(), G.player.bag); }; 1`);

    // ---- what goes up, and to what
    let r = await J("const T = G.Chisel.toOf; return { c: T(G.WEAPON_BY_ID.starter), l: T(G.WEAPON_BY_ID.p_twin), m: T(G.WEAPONS.find((w) => w.mythic)), f: T(G.MELEE_BY_ID.fists), up: ['common', 'uncommon', 'rare', 'epic', 'legendary'].map((x) => T({ rarity: x })) };");
    check(r.c === 'uncommon' && r.l === null && r.m === null && r.f === null && JSON.stringify(r.up) === '["uncommon","rare","epic","legendary",null]', `one step at a time up to legendary; none for a mythic one or bare hands (${JSON.stringify(r)})`);

    // ---- a gun in hand, the melee weapon, a gun in the bag; each spends one
    r = await J(`__kit(4); const P = G.player, W = G.weapons, IV = G.Inv, w = P.weapons[0], n = () => IV.count(P.bag, 'item', 'u_chisel'), v0 = W.gunView(w), o = { n0: n(), arms: G.Chisel.arms().map((a) => a.kind + ':' + a.where) };
      o.why = __use((a) => a.w === w); const v1 = W.gunView(w); o.gun = { id: w.id, rar: w.def.rarity, from: w.def.from, atts: w.atts, el: w.el, kills: w.kills, mag: w.mag, dmg: v1.hit / v0.hit, want: G.Nums.ARMS.epic / G.Nums.ARMS.rare, n: n(), guns: P.weapons.length, same: P.weapons[0] === w };
      o.whyM = __use((a) => a.kind === 'melee'); o.mel = { rar: P.melee.def.rarity, dmg: W.meleeStats(P.melee).dmg, want: G.armAt(G.MELEE_BY_ID.m_katana, 'epic').dmg, n: n() };
      const it = P.bag.items.find((q) => q.id === 's_wasp'); o.whyB = __use((a) => a.it === it); o.bag = { rar: it.gun.rar, def: IV.def(it).rarity, name: IV.def(it).name === G.WEAPON_BY_ID.s_wasp.name, in: P.bag.items.includes(it), n: n() }; return o;`);
    check(r.arms.length === 5 && r.arms.filter((a) => /^melee/.test(a)).length === 1, `every weapon held is one of its places: ${r.arms.join(' / ')}`);
    check(r.why === '' && r.gun.id === 'a_crusader' && r.gun.rar === 'epic' && r.gun.from === 'rare' && r.gun.same && r.gun.guns === 2 && r.n0 === 4 && r.gun.n === 3, `the rare gun in hand is the same gun, now epic; one whetstone spent (${r.n0} -> ${r.gun.n})`);
    check(r.gun.atts.optic === 'o_reddot' && r.gun.atts.muzzle === 'm_supp' && r.gun.el === 'fire' && r.gun.kills === 7 && r.gun.mag === 5, 'its attachments, element, kills and rounds stay on it');
    check(Math.abs(r.gun.dmg - r.gun.want) < 0.01, `its damage lifted by the ratio of the rarities (x${r.gun.dmg.toFixed(3)}, ${r.gun.want.toFixed(3)})`);
    check(r.whyM === '' && r.mel.rar === 'epic' && r.mel.dmg === r.mel.want && r.mel.n === 2, `the katana is an epic katana (${JSON.stringify(r.mel)})`);
    check(r.whyB === '' && r.bag.rar === 'uncommon' && r.bag.def === 'uncommon' && r.bag.name && r.bag.in && r.bag.n === 1, `the gun in the bag goes up where it lies (${JSON.stringify(r.bag)})`);

    // ---- refused: nothing spent, and why
    r = await J(`const P = G.player, W = G.weapons, IV = G.Inv, n = () => IV.count(P.bag, 'item', 'u_chisel'), o = { n0: n() }, twin = P.bag.items.find((q) => q.id === 'p_twin'); o.top = __use((a) => a.it === twin); o.topRar = IV.def(twin).rarity;
      const w1 = P.weapons[1]; P.weapons[1] = W.make(G.WEAPONS.find((w) => w.mythic).id); o.myth = __use((a) => a.w === P.weapons[1]); P.weapons[1] = w1; o.none = G.Chisel.use(null, __stone(), P.bag); o.n1 = n(); return o;`);
    check(/一番上/.test(r.top) && r.topRar === 'legendary' && /ミシック/.test(r.myth) && !!r.none && r.n0 === 1 && r.n1 === 1, `a legendary, a mythic one and no weapon: refused, nothing spent (${JSON.stringify(r)})`);

    // ---- its menu in the bag: a line for each weapon that can go up, a press on one raises it
    r = await J(`G.ui.clearScreen(); G.game.state = 'playing'; G.InvUI.open(null); return 1;`); await p.frames(3); await sleep(300);
    r = await J(`const u = __stone().uid, el = document.querySelector('.iv-it[data-uid="' + u + '"]'), q = el.getBoundingClientRect(); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 2, buttons: 2, clientX: q.left + 5, clientY: q.top + 5, pointerId: 1 })); window.dispatchEvent(new PointerEvent('pointerup', { button: 2, clientX: q.left + 5, clientY: q.top + 5, pointerId: 1 }));
      const L = [...document.querySelectorAll('.iv-menu [data-i]')].filter((d) => /レアリティ\\+1/.test(d.textContent)), want = G.Chisel.arms().filter((a) => !G.Chisel.why(a)).length, t = L.map((d) => d.textContent), b = L.find((d) => d.textContent.includes(G.WEAPON_BY_ID.b_triad.name)); if (b) b.click();
      return { n: L.length, want, t, rar: G.player.weapons[1].def.rarity, left: G.Inv.count(G.player.bag, 'item', 'u_chisel') };`);
    check(r.n === r.want && r.n >= 3 && r.rar === 'rare' && r.left === 0, `its menu names each weapon that can go up, and a press raises that one (${JSON.stringify(r)})`);
    check(await p.eval("!document.querySelector('.iv-pt, .iv-parts, .iv-ptstrip')"), 'no row of parts in the bag');
    await p.eval('G.InvUI.close(); 1');

    // ---- saves: the raised weapons come back as they were (a checkpoint, the mid-area save, a gun dropped and picked up, the kit of the hall)
    check(await p.eval(`(() => { const P = G.player, snap = JSON.parse(JSON.stringify(G.game.playerSnap())); P.weapons = []; P.melee = G.weapons.makeMelee('fists'); P.bag.items = []; G.game.applyPlayerSnap(snap);
      const w = P.weapons[0], it = P.bag.items.find((o) => o.id === 's_wasp');
      return snap.weapons[0].rar === 'epic' && w.def.rarity === 'epic' && w.def.from === 'rare' && w.atts.optic === 'o_reddot' && P.melee.def.rarity === 'epic' && P.weapons[1].def.rarity === 'rare' && it && G.Inv.def(it).rarity === 'uncommon'; })()`), 'a save keeps the raised guns, the melee weapon and the gun in the bag at their rarity');
    check(await p.eval(`(() => { const d = JSON.parse(JSON.stringify(G.MidSave.snapshot())); return d.player.weapons[0].rar === 'epic' && d.player.melee.rar === 'epic'; })()`), 'the mid-area save carries them');
    check(await p.eval(`(() => { const P = G.player, w = P.weapons[0], it = G.game.gunItem(w); const back = G.Inv.de(JSON.parse(JSON.stringify(G.Inv.ser(it)))); P.weapons.splice(0, 1); G.game.takeGun(back, true); const n = P.weapons[P.weapons.length - 1]; return G.Inv.def(back).rarity === 'epic' && n.def.rarity === 'epic' && n.def.name === w.def.name; })()`), 'a raised gun put down and taken up again is still raised');
    check(await p.eval(`(() => { const s = G.HallKit.snapOf(); return s.weapons.some((x) => x.rar === 'epic') && s.melee.rar === 'epic'; })()`), 'the kit of the hall copy keeps the rarity');

    // ---- an old run's weapon parts: the count by rarity, and older yet in the bag and a pocket with a kind of weapon - sold once as it loads
    r = await J(`const P = G.player, GM = G.game, IV = G.Inv; document.querySelectorAll('#toasts .toast').forEach((t) => t.remove()); GM.run.coins = 1000; const snap = JSON.parse(JSON.stringify(GM.playerSnap())), n0 = P.bag.items.length;
      snap.invGrid.parts = { common: 4, rare: 2 }; snap.invGrid.bag.push({ t: 'part', id: 'pt_sg_common', n: 2, x: 0, y: 0, r: 0 }, { t: 'part', id: 'pt_epic', n: 1, x: 1, y: 0, r: 0 }); snap.invGrid.spec.c1.push({ t: 'part', id: 'pt_hg_legendary', n: 1, x: 3, y: 0, r: 0 });
      GM.applyPlayerSnap(snap); const one = GM.run.coins; GM.run.coins = 1000; GM.applyPlayerSnap(snap); const two = GM.run.coins;
      return { one, two, want: 1000 + 4 * 25 + 2 * 60 + 2 * 25 + 85 + 125, n0, n: P.bag.items.length, left: IV.pcs(P).some((c) => c.items.some((o) => o.type === 'part' || !IV.def(o))) };`);
    check(r.one === r.want && r.two === r.want, `sold at what the pawnbroker gave for them (${r.one - 1000} coins, ${r.want - 1000})`);
    check(!r.left && r.n === r.n0, `nothing of them in the bag, the rest as it was (${r.n0} -> ${r.n})`);
    await sleep(2300);
    r = await J("return [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).filter((t) => /武器の部品を売却/.test(t));");
    check(r.length === 1 && /\+480/.test(r[0]), `one note says so, though the run was read twice (${JSON.stringify(r)})`);
    // (some at the area's entrance, all used or sold in it before the game was closed: the second reading has none, and nothing is told)
    r = await J(`const P = G.player, GM = G.game; document.querySelectorAll('#toasts .toast').forEach((t) => t.remove()); const c0 = GM.run.coins, again = JSON.parse(JSON.stringify(GM.playerSnap())), old = JSON.parse(JSON.stringify(again)); old.invGrid.parts = { rare: 3 };
      GM.applyPlayerSnap(old); GM.run.coins = c0; GM.applyPlayerSnap(again); return { c0, c: GM.run.coins, kept: 'parts' in again.invGrid || 'parts' in P };`);
    check(r.c === r.c0 && !r.kept, `once: the run saved after that has none to sell (${r.c0} -> ${r.c})`);
    await sleep(2300);
    r = await J("return [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).filter((t) => /武器の部品を売却/.test(t));");
    check(r.length === 0, `... and no note of a sale (${JSON.stringify(r)})`);
    // (a mid-area save of then: one on its way to you and one in your box by the gates - sold too; one on the ground - gone, no error)
    r = await J(`const IV = G.Inv, S = JSON.parse(JSON.stringify(G.MidSave.snapshot())), pt = { t: 'part', id: 'pt_ml_rare', n: 1, x: 0, y: 0, r: 0 }; IV.ground.length = 0; const at = [G.player.pos.x, G.player.pos.y + 0.5, G.player.pos.z], c0 = S.run.coins; S.ground = [{ it: pt, pos: at }].concat(S.ground || []); S.haul = { owed: [[pt, at, 0]], box: { p: at, rows: 6, it: [pt] } }; G.MidSave.apply(S);
      return { paid: G.game.run.coins - c0, ground: IV.ground.filter((g) => g.it.type === 'part').length, owed: G.Haul.owed.length, box: G.Haul.boxes.some((b) => b.cont.items.some((o) => o.type === 'part')), state: G.game.state };`);
    check(r.paid === 120 && r.ground === 0 && r.owed === 0 && !r.box, `an old mid-area save: one on its way and one in the box sold, one on the ground gone (${JSON.stringify(r)})`);

    // ---- nothing drops one, and no bench stands
    r = await J("const IV = G.Inv, e = (x) => Object.assign({ def: { name: 'x', hp: 60 }, radius: 0.5, height: 1.6 }, x), bad = (c) => c.items.some((o) => o.type === 'part' || !IV.def(o)); let n = 0; for (let i = 0; i < 2000; i++) { if (bad(IV.chestLoot(i % 3))) n++; if (bad(IV.chestLoot(3))) n++; if (bad(IV.corpseLoot(e(i % 3 === 0 ? { elite: true } : i % 3 === 1 ? { champion: true } : {})))) n++; } return { n, def: IV.def({ type: 'part', id: 'pt_rare' }) };");
    check(r.n === 0 && r.def === null, `2,000 chests, guardian's chests and corpses: no part, nothing unknown (${JSON.stringify(r)})`);
    await p.eval("G.game.run.freeArea = -1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(6, 'shop'); 1");
    await p.until("G.game.stage === 'shop' && !!G.world.workshop && !!G.game.shop", 20000); await sleep(400);
    r = await J("const w = G.world, C = w.colliders.filter((c) => c.x0 >= 17.2 && c.x1 <= 19.8 && c.z0 >= 2.6 && c.z1 <= 4.2 && c.y1 < 1.3); return { bench: 'benchPos' in w, ws: Object.keys(w.workshop), low: C.length };");
    check(!r.bench && r.ws.slice().sort().join() === 'arms,forge,tome' && r.low >= 1, `the shop: the forge, the stele and the bench for weapons (durability.js), none for parts (${JSON.stringify(r)})`);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.transitioning = false; G.game.enterArea(4, 'alchemy'); 1");
    await p.until("G.game.stage === 'alchemy' && !!G.world.cauldronPos", 20000); await sleep(400);
    r = await J("return { bench: 'benchPos' in G.world };");
    check(!r.bench, 'the transmutation hall has the cauldron and no bench');
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // ---- shift + click out of a container (armour)
    const shift = async (setup) => {
      await p.eval(`(() => { const IV = G.Inv, P = G.player; ${setup}; const c = IV.container(6, 4, 'test', 'corpse'); window.__c = c; window.__it = IV.makeArmor(window.__aid); IV.put(c, window.__it); G.InvUI.open(c, null); return 1; })()`);
      await sleep(250);
      await p.eval("(() => { const el = document.querySelector(`.iv-it[data-uid=\"${window.__it.uid}\"]`); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, shiftKey: true, pointerId: 1 })); return 1; })()");
      await sleep(200);
      const q = await p.eval("JSON.stringify({ worn: !!Object.values(G.player.equip).includes(window.__it), inBag: G.player.bag.items.includes(window.__it), inC: window.__c.items.includes(window.__it), old: window.__old ? Object.values(G.player.equip).includes(window.__old) : null })");
      await p.eval('G.InvUI.close(); 1');
      return JSON.parse(q);
    };
    r = await shift("const a = G.ARMOR.find((x) => x.slot === 'head'); window.__aid = a.id; P.equip.head = null; P.bag.items = []; window.__old = null");
    check(r.worn && !r.inC, 'shift + click: armour for a bare part goes on (' + JSON.stringify(r) + ')');
    r = await shift("const a = G.ARMOR.find((x) => x.slot === 'head'); window.__aid = a.id; window.__old = IV.makeArmor(a.id, null, true); window.__old.dur = 1; P.equip.head = window.__old; P.bag.items = []");
    check(!r.worn && r.inBag && r.old === true, 'shift + click: with the part already covered it goes into the bag and what is worn stays (' + JSON.stringify(r) + ')');
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nCHISEL TEST FAILED (${fails.length})` : '\nCHISEL TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
