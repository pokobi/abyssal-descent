'use strict';
// Weapon parts: one part per rarity (no kind of weapon), the drops, the separate count (no cell in the bag), the workbenches (free in the
// transmutation hall, paid in the shop's workshop: three parts of a rarity raise a weapon held to it, the same weapon), raising parts,
// the raised weapons in saves, the pawn, the cauldron, saves (old kind x rarity parts), and shift + click out of a loot container.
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
    const setParts = (o) => p.eval(`(() => { G.player.parts = ${JSON.stringify(o)}; G.Inv.changed(G.player.bag); return 1; })()`);
    const count = (r) => p.eval(`G.Parts.count('${r}')`);
    // ---- the parts: one per rarity; what a raised weapon is
    const ids = await p.eval("JSON.stringify(G.PARTS.map((d) => d.id))");
    check(ids === JSON.stringify(['pt_common', 'pt_uncommon', 'pt_rare', 'pt_epic', 'pt_legendary']), 'one part per rarity, no ミシック ' + ids);
    check(await p.eval("G.PARTS.every((d) => /^武器の部品（/.test(d.name) && d.icon === G.Parts.ICON && !d.fam)"), 'each is called 武器の部品 with its rarity, one icon, no kind of weapon');
    check(await p.eval("!G.Parts.make && !G.Parts.FAMS && !G.Parts.pool && !G.Parts.give && !G.Parts.MAKE_COST && !(G.Classes && G.Classes.partW) && G.PARTS.every((d) => !/組み立て|武器を1つ作/.test(d.desc))"), 'no way left to make a new weapon from parts');
    check(await p.eval(`(() => { const b = G.WEAPON_BY_ID.a_crusader, e = G.armAt(b, 'epic'), N = G.Nums.ARMS;
      return e !== b && e === G.armAt(b, 'epic') && e.base === b && e.from === 'rare' && e.rarity === 'epic' && e.name === b.name && e.arch === b.arch && e.trait === b.trait && e.finish === b.finish && e.rpm === b.rpm && e.mag === b.mag
        && Math.abs(e.dmg / b.dmg - N.epic / N.rare) < 1e-9 && e.price > b.price && G.armAt(e, 'rare') === b && G.armAt(b, null) === b && G.armAt(e, 'legendary').base === b; })()`), 'a raised gun is the same gun at the higher rarity: damage by the ratio of the rarities, the rest as it was');
    check(await p.eval(`(() => { const b = G.MELEE_BY_ID.m_katana, e = G.armAt(b, 'legendary'); return e.rarity === 'legendary' && e.name === b.name && e.trait === b.trait && e.swing === b.swing && e.dmg === Math.round(b.dmg * G.Nums.ARMS.legendary / G.Nums.ARMS.rare) && e.price > b.price; })()`), 'a melee weapon the same');
    check(await p.eval("G.Parts.toOf(G.WEAPON_BY_ID.starter) === 'uncommon' && G.Parts.toOf(G.WEAPON_BY_ID.p_twin) === null && G.Parts.toOf(G.WEAPONS.find((w) => w.mythic)) === null && G.Parts.toOf(G.MELEE_BY_ID.fists) === null"), 'up to レジェンダリー; a ミシック and bare hands do not go up');
    // ---- drops
    const boss = await p.eval("(() => { let n = 0; for (let i = 0; i < 20; i++) n += G.Inv.chestLoot(3).items.filter((o) => o.type === 'part').reduce((s, o) => s + o.n, 0); return n; })()");
    check(boss === 20 * (await p.eval('G.Parts.BOSS')), 'a guardian chest always holds its part (' + boss + ' in 20)');
    const rate = await p.eval("(() => { const e = { def: { name: 'x', hp: 60 }, radius: 0.5, height: 1.6 }; let n = 0; for (let i = 0; i < 8000; i++) if (G.Inv.corpseLoot(e).items.some((o) => o.type === 'part')) n++; return n / 8000; })()");
    check(rate > 0.012 && rate < 0.03, 'a plain corpse holds a part about 2% of the time (' + rate.toFixed(3) + ')');
    const erate = await p.eval("(() => { const e = { def: { name: 'x', hp: 60 }, radius: 0.5, height: 1.6, elite: true }; let n = 0; for (let i = 0; i < 4000; i++) if (G.Inv.corpseLoot(e).items.some((o) => o.type === 'part')) n++; return n / 4000; })()");
    check(erate > 0.06 && erate < 0.1, 'an elite about 8% (' + erate.toFixed(3) + ')');
    const crate = await p.eval("(() => { let n = 0; for (let i = 0; i < 2000; i++) if (G.Inv.chestLoot(0).items.some((o) => o.type === 'part')) n++; return n / 2000; })()");
    check(crate > 0.35 && crate < 0.45, 'a plain chest about 40% (' + crate.toFixed(3) + ')');
    check(await p.eval("(() => { const s = new Set(); for (let i = 0; i < 400; i++) s.add(G.Parts.roll(0).id); return [...s].every((id) => G.PART_BY_ID[id]); })()"), 'what drops is always one of the five parts');
    // ---- the count of their own: no cell, no weight
    await p.eval("G.player.bag.items = []; G.player.parts = {}; G.Inv.changed(G.player.bag); for (let i = 0; i < 4; i++) G.Inv.stow(G.player, G.Inv.make('part', 'pt_common', 1)); G.Inv.put(G.player.bag, G.Inv.make('part', 'pt_rare', 2)); 1");
    check(await p.eval("G.player.bag.items.length === 0 && G.Parts.count('common') === 4 && G.Parts.count('rare') === 2"), 'picked-up parts go to the parts count, not into the bag');
    check(await p.eval("(() => { const P = G.player, w0 = P.stats.weight || 0; G.Inv.stow(P, G.Inv.make('part', 'pt_epic', 9)); P.recalc(); return (P.stats.weight || 0) === w0 && P.bag.items.length === 0 && G.Inv.findSpot(P.bag, G.Inv.make('armor', G.ARMOR[0].id, 1)) !== null; })()"), 'they weigh nothing and leave every cell free');
    check(await p.eval("G.Inv.value(G.Inv.make('part', 'pt_common', 1)) > 0"), 'a part sells for a little');
    // an old kind x rarity part (a corpse saved mid-area, a run saved before the change) reads as its rarity
    check(await p.eval("(() => { const n = G.Parts.count('uncommon'); const it = G.Inv.make('part', 'pt_sg_uncommon', 1); const ok = !!G.Inv.def(it); G.Inv.stow(G.player, it); return ok && G.Parts.count('uncommon') === n + 1; })()"), 'an old kind x rarity part becomes a part of its rarity');
    // ---- out of a corpse: take all, shift + click, a drag onto the bag
    await setParts({});
    const loot = async (how) => {
      await p.eval(`(() => { const IV = G.Inv; G.ui.clearScreen(); G.game.state = 'playing'; const c = IV.container(4, 3, 'test', 'corpse'); window.__c = c; window.__it = IV.make('part', 'pt_rare', 1); IV.put(c, window.__it); G.InvUI.open(c, null); return 1; })()`);
      await sleep(250);
      await p.eval(how);
      await sleep(250);
      const r = await p.eval("JSON.stringify({ inC: window.__c.items.length, bag: G.player.bag.items.filter((o) => o.type === 'part').length, rare: G.Parts.count('rare'), strip: !!document.querySelector('.iv-ptstrip [data-pr=\"rare\"]'), shown: (document.querySelector('.iv-ptstrip [data-pr=\"rare\"] b') || {}).textContent })");
      await p.eval('G.InvUI.close(); 1');
      return JSON.parse(r);
    };
    let r = await loot("document.getElementById('iv-all').click()");
    check(r.inC === 0 && r.bag === 0 && r.rare === 1 && r.strip && r.shown === '1', '全て取る: the part leaves the corpse for the parts count, shown in the loot view ' + JSON.stringify(r));
    r = await loot("(() => { const el = document.querySelector(`.iv-it[data-uid=\"${window.__it.uid}\"]`); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, shiftKey: true, pointerId: 1 })); return 1; })()");
    check(r.inC === 0 && r.bag === 0 && r.rare === 2, 'shift + click: the same ' + JSON.stringify(r));
    r = await loot(`(async () => { const el = document.querySelector('.iv-it[data-uid="' + window.__it.uid + '"]'), a = el.getBoundingClientRect(), g = document.querySelector('[data-grid="bag"]').getBoundingClientRect();
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: a.left + 8, clientY: a.top + 8, pointerId: 1 }));
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: g.left + 30, clientY: g.top + 30, pointerId: 1 }));
      window.dispatchEvent(new PointerEvent('pointerup', { clientX: g.left + 30, clientY: g.top + 30, pointerId: 1, button: 0 })); return 1; })()`);
    check(r.inC === 0 && r.bag === 0 && r.rare === 3, 'dragged onto the bag: the same ' + JSON.stringify(r));
    // ---- the inventory's parts row: counts, and throwing parts away (they can be picked up again)
    await setParts({ common: 4, rare: 3 });
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.Inv.ground.length = 0; G.InvUI.open(null); 1"); await sleep(300);
    const row = await p.eval("JSON.stringify([...document.querySelectorAll('.iv-parts .iv-pt')].map((b) => b.dataset.pr + ':' + b.querySelector('b').textContent + (b.classList.contains('ok') ? '!' : '')))");
    check(row === JSON.stringify(['common:4!', 'uncommon:0', 'rare:3!', 'epic:0', 'legendary:0']), 'the parts row shows each rarity, a full set marked ' + row);
    await p.eval("document.querySelector('.iv-parts [data-pr=\"common\"]').click(); 1"); await sleep(150);
    const menu = await p.eval("[...document.querySelectorAll('.iv-menu [data-i]')].map((x) => x.textContent).join(' / ')");
    console.log('      ' + menu);
    await p.eval("[...document.querySelectorAll('.iv-menu [data-i]')].find((x) => /1個捨てる/.test(x.textContent)).click(); 1"); await sleep(200);
    check((await count('common')) === 3 && (await p.eval("G.Inv.ground.filter((g) => g.it.type === 'part').length")) === 1, 'a part can be thrown away from the row (' + menu + ')');
    await p.eval("G.InvUI.close(); G.Inv.pickUp(G.Inv.ground.find((g) => g.it.type === 'part')); 1");
    check((await count('common')) === 4, 'and picked up again into the count');
    // ---- saves: kept across a checkpoint; an old run with parts in the bag loads them by rarity
    check(await p.eval("(() => { const snap = JSON.parse(JSON.stringify(G.game.playerSnap())); G.player.parts = {}; G.game.applyPlayerSnap(snap); return G.Parts.count('common') === 4 && G.Parts.count('rare') === 3; })()"), 'the parts survive a save');
    check(await p.eval(`(() => { const snap = JSON.parse(JSON.stringify(G.game.playerSnap())); delete snap.invGrid.parts; snap.invGrid.bag.push({ t: 'part', id: 'pt_sg_rare', n: 2, x: 0, y: 0, r: 0 }, { t: 'part', id: 'pt_ml_epic', n: 1, x: 1, y: 0, r: 0 }); snap.invGrid.spec.c1.push({ t: 'part', id: 'pt_hg_common', n: 1, x: 3, y: 0, r: 0 });
      G.game.applyPlayerSnap(snap); return G.Parts.count('rare') === 2 && G.Parts.count('epic') === 1 && G.Parts.count('common') === 1 && !G.Inv.pcs(G.player).some((c) => c.items.some((o) => o.type === 'part')); })()`), 'an old save with kind x rarity parts in the bag continues, as parts of the same rarity');
    // ---- the shop's workshop bench: paid
    await p.eval("G.game.run.freeArea = -1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(6, 'shop'); 1");
    await p.until("G.game.stage === 'shop' && !!G.world.benchPos", 20000);
    await sleep(400);
    check(await p.eval('G.world.benchFree === false && !!G.world.workshop'), 'the shop has a paid bench, in its workshop by the forge');
    const face = async () => p.eval(`(() => { const P = G.player, b = G.world.benchPos; G.ui.clearScreen(); G.game.state = 'playing'; const x = b.x + 0, z = b.z + 2.0; P.pos.set(x, 0.01, z); P.vel.set(0, 0, 0); const eye = new THREE.Vector3(x, P.pos.y + 1.6, z), v = b.clone().sub(eye).normalize(); P.yaw = Math.atan2(-v.x, -v.z); P.pitch = Math.asin(v.y); return 1; })()`);
    const use = async () => { for (let i = 0; i < 30; i++) { await p.eval('G.input.pressed[G.BIND.interact[0]] = true; 1'); await sleep(120); if (await p.eval("!!document.querySelector('.pb-wrap')")) return true; } return false; };
    const click = (sel) => p.eval(`(() => { const b = document.querySelector('${sel.replace(/'/g, "\\'")}'); if (!b || b.disabled) return false; b.click(); return true; })()`);
    const open = async () => { await face(); return use(); };
    // two guns in hand (one with attachments, an element and kills), the katana, a legendary pistol in the bag
    const kit = async (parts, coins) => p.eval(`(() => { const P = G.player, W = G.weapons; const a = W.make('a_crusader'); a.atts = { optic: 'o_reddot', muzzle: 'm_supp' }; a.el = 'fire'; a.kills = 7; a.mag = 5;
      P.weapons = [a, W.make('b_triad')]; P.wIdx = 0; W.switchTo(0); P.melee = W.makeMelee('m_katana'); P.bag.items = []; G.Inv.stow(P, G.game.gunItem(W.make('p_twin'))); G.Inv.stow(P, G.game.gunItem(W.make('s_wasp')));
      P.parts = ${JSON.stringify(parts)}; G.game.run.coins = ${coins}; G.Inv.changed(P.bag); G.ui.refreshWeapon(); P.recalc(); return 1; })()`);
    await kit({ epic: 4, rare: 1, uncommon: 3 }, 5000);
    check(await open(), 'the bench opens when used');
    const lay = await p.eval("JSON.stringify({ rows: [...document.querySelectorAll('.pb-w')].map((b) => b.dataset.k + ':' + b.textContent.replace(/\\s+/g, ' ').trim()), sel: (document.querySelector('.pb-w.sel') || {}).dataset?.k, old: document.querySelectorAll('.pb-f, .pb-cand, .pb-r, #pb-make').length, txt: document.querySelector('.pb-side').textContent.replace(/\\s+/g, ' ') })");
    console.log('      ' + lay.slice(0, 600));
    { const l = JSON.parse(lay); check(l.rows.length === 5 && /^g0:クルセイダー.*レア\s*➜\s*エピック/.test(l.rows[0]) && /^m:打刀/.test(l.rows[2]) && l.rows.filter((r) => /^b/.test(r)).length === 2 && /双頭の鷲.*最上/.test(l.rows.join('|')), 'every weapon held is listed: the guns in hand, the melee weapon, those in the bag; each with where it goes and the parts it takes'); check(l.old === 0, 'nothing of making a weapon is on the screen'); check(l.sel === 'g0' && /上げると/.test(l.txt) && /威力/.test(l.txt) && /毎秒ダメージ/.test(l.txt) && /エピックの部品\s*4\s*\/ 3/.test(l.txt), 'the first weapon that can go up is chosen: its numbers before and after, the parts it takes and has'); }
    const price = await p.eval('G.game.price(G.Parts.COST.epic)');
    check(new RegExp(price.toLocaleString('en-US')).test(JSON.parse(lay).txt), 'the price is shown (' + price + ')');
    // pressing changes only what changes: the list and its rows are the same elements after a press
    await p.eval("window.__L = document.querySelector('.pb-list'); window.__R = document.querySelector('.pb-w[data-k=\"g1\"]'); window.__S = document.querySelector('.pb-side'); 1");
    const before = await p.eval("JSON.stringify((() => { const w = G.player.weapons[0]; return { dmg: G.weapons.gunView(w).hit, dps: G.weapons.gunView(w).dps }; })())");
    const coins0 = await p.eval('G.game.run.coins');
    check(await click('#pb-raise'), 'the raise can be pressed');
    await sleep(250);
    const got = JSON.parse(await p.eval(`JSON.stringify((() => { const w = G.player.weapons[0], v = G.weapons.gunView(w); return { id: w.id, rar: w.def.rarity, from: w.def.from, name: w.def.name, atts: w.atts, el: w.el, kills: w.kills, mag: w.mag, dmg: v.hit, dps: v.dps, epic: G.Parts.count('epic'), coins: G.game.run.coins, n: G.player.weapons.length, same: document.querySelector('.pb-list') === window.__L && document.querySelector('.pb-w[data-k="g1"]') === window.__R && document.querySelector('.pb-side') === window.__S, done: (document.querySelector('.pb-done') || {}).textContent || '' }; })())`));
    console.log('      ' + JSON.stringify(got));
    const b0 = JSON.parse(before);
    check(got.id === 'a_crusader' && got.rar === 'epic' && got.from === 'rare' && got.n === 2, 'three epic parts: the same rare gun, now epic, in the same place');
    check(got.atts.optic === 'o_reddot' && got.atts.muzzle === 'm_supp' && got.el === 'fire' && got.kills === 7 && got.mag === 5, 'its attachments, element, kills and rounds stay on it');
    check(Math.abs(got.dmg / b0.dmg - (await p.eval('G.Nums.ARMS.epic / G.Nums.ARMS.rare'))) < 0.01 && got.dps > b0.dps, 'its damage is lifted by the ratio of the rarities (' + Math.round(b0.dmg) + ' -> ' + Math.round(got.dmg) + ')');
    check(got.epic === 1 && coins0 - got.coins === price, 'three parts and the price are taken (' + (coins0 - got.coins) + ')');
    check(got.same, 'the press did not build the screen again');
    check(/レア ➜ エピック に上がった/.test(got.done) && /威力/.test(got.done), 'the card shows it went up, the numbers before and after: ' + got.done.replace(/\s+/g, ' '));
    // one step at a time: no legendary parts -> refused, and the reason is said
    const why = await p.eval("JSON.stringify({ dis: document.getElementById('pb-raise').disabled, why: document.querySelector('.pb-why').textContent })");
    check(JSON.parse(why).dis && /レジェンダリーの部品があと3個いる/.test(JSON.parse(why).why), 'short of parts: not pressable, and why ' + why);
    // the next rarity up takes that rarity's parts: a rare one is not enough for the uncommon burst rifle
    await click('[data-k="g1"]'); await sleep(100);
    check(await p.eval("document.getElementById('pb-raise').disabled && /レアの部品があと2個いる/.test(document.querySelector('.pb-why').textContent) && document.querySelector('.pb-side') === window.__S"), 'parts of another rarity do not count (uncommon -> rare takes rare parts)');
    // the top: a legendary cannot go up
    const bk = await p.eval("(() => { const nm = G.WEAPONS.find((w) => w.id === 'p_twin').name; return [...document.querySelectorAll('.pb-w')].find((b) => b.textContent.includes(nm)).dataset.k; })()");
    await click(`[data-k="${bk}"]`); await sleep(100);
    check(await p.eval("document.getElementById('pb-raise').disabled && /もう一番上/.test(document.querySelector('.pb-why').textContent)"), 'a legendary: not pressable, もう一番上のレアリティ');
    // a gun in the bag goes up where it lies (common -> uncommon)
    const wk = await p.eval("[...document.querySelectorAll('.pb-w')].find((b) => /ワスプ/.test(b.textContent)).dataset.k");
    await click(`[data-k="${wk}"]`); await sleep(100);
    check(await click('#pb-raise'), 'a gun in the bag can be raised');
    await sleep(200);
    check(await p.eval("(() => { const it = G.player.bag.items.find((o) => o.id === 's_wasp'); return it.gun.rar === 'uncommon' && G.Inv.def(it).rarity === 'uncommon' && G.Inv.def(it).name === G.WEAPON_BY_ID.s_wasp.name && G.Parts.count('uncommon') === 0; })()"), 'it stays in the bag, as an uncommon (its card and price read the new rarity)');
    // the melee weapon
    await p.eval("G.player.parts.epic = 3; G.Inv.changed(G.player.bag); 1");
    await click('[data-k="m"]'); await sleep(100);
    check(await click('#pb-raise'), 'the melee weapon can be raised');
    await sleep(200);
    check(await p.eval("G.player.melee.id === 'm_katana' && G.player.melee.def.rarity === 'epic' && G.weapons.meleeStats(G.player.melee).dmg === G.armAt(G.MELEE_BY_ID.m_katana, 'epic').dmg"), 'the katana is an epic katana');
    // too poor: refused, and said
    await p.eval("G.player.parts.legendary = 3; G.game.run.coins = 10; 1");
    await click('[data-k="g0"]'); await sleep(100);
    check(await p.eval("document.getElementById('pb-raise').disabled && /コインがあと/.test(document.querySelector('.pb-why').textContent)"), 'with too few coins the shop bench raises nothing, and says so');
    check(!(await p.eval("G.Parts.raise(G.Parts.arms()[0], false)")) && (await count('legendary')) === 3, 'and nothing is taken');
    // three parts of a rarity -> one of the next, from the strip along the foot (paid)
    await p.eval("G.game.run.coins = 5000; 1");
    await setParts({ common: 3 });
    await open();
    const c1 = await p.eval('G.game.run.coins');
    check(await click('[data-up="common"]'), 'the parts strip raises three commons');
    await sleep(200);
    check(await p.eval("G.Parts.count('common') === 0 && G.Parts.count('uncommon') === 1 && document.querySelector('.pb-p b').textContent === '0'"), 'into one uncommon, and the strip shows it');
    check(c1 - (await p.eval('G.game.run.coins')) === (await p.eval('G.game.price(G.Parts.UP_COST.uncommon)')), 'and that is paid for too');
    check(!(await click('[data-up="rare"]')), 'a rarity with fewer than three cannot be raised');
    await click('#pb-close');
    // ---- saves: the raised weapons come back as they were (a checkpoint, the mid-area save, a gun dropped and picked up, the kit of the hall)
    check(await p.eval(`(() => { const P = G.player, snap = JSON.parse(JSON.stringify(G.game.playerSnap())); P.weapons = []; P.melee = G.weapons.makeMelee('fists'); P.bag.items = []; G.game.applyPlayerSnap(snap);
      const w = P.weapons[0], it = P.bag.items.find((o) => o.id === 's_wasp');
      return snap.weapons[0].rar === 'epic' && w.def.rarity === 'epic' && w.def.from === 'rare' && w.atts.optic === 'o_reddot' && P.melee.def.rarity === 'epic' && P.weapons[1].def.rarity === 'uncommon' && !P.weapons[1].def.from && it && G.Inv.def(it).rarity === 'uncommon'; })()`), 'a save keeps the raised guns, the melee weapon and the gun in the bag at their rarity');
    check(await p.eval(`(() => { const d = JSON.parse(JSON.stringify(G.MidSave.snapshot())); return d.player.weapons[0].rar === 'epic' && d.player.melee.rar === 'epic'; })()`), 'the mid-area save carries them');
    check(await p.eval(`(() => { const P = G.player, w = P.weapons[0], it = G.game.gunItem(w); const back = G.Inv.de(JSON.parse(JSON.stringify(G.Inv.ser(it)))); P.weapons.splice(0, 1); G.game.takeGun(back, true); const n = P.weapons[P.weapons.length - 1]; return G.Inv.def(back).rarity === 'epic' && n.def.rarity === 'epic' && n.def.name === w.def.name; })()`), 'a raised gun put down and taken up again is still raised');
    check(await p.eval(`(() => { const s = G.HallKit.snapOf(); return s.weapons.some((x) => x.rar === 'epic') && s.melee.rar === 'epic'; })()`), 'the kit of the hall copy keeps the rarity');
    // ---- the transmutation hall: free, the same screen
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.transitioning = false; G.game.enterArea(4, 'alchemy'); 1");
    await p.until("G.game.stage === 'alchemy' && !!G.world.benchPos", 20000).catch(() => {});
    const st = await p.eval("G.game.stage + ' ' + !!(G.world && G.world.benchPos) + ' ' + (G.world && G.world.benchFree)");
    check(/true true$/.test(st), 'the transmutation hall has a free bench (' + st + ')');
    await sleep(400);
    await kit({ epic: 3 }, 0);
    check(await open(), 'it opens');
    const fo = await p.eval("document.querySelector('.pb-wrap').textContent.replace(/\\s+/g, ' ')");
    check(/無料/.test(fo) && /上げると/.test(fo) && !(await p.eval("document.getElementById('pb-raise').disabled")), 'the same screen, free');
    await click('#pb-raise'); await sleep(250);
    check((await count('epic')) === 0 && (await p.eval("G.player.weapons[0].def.rarity === 'epic' && G.game.run.coins === 0")), 'a gun is raised there with no coins at all');
    await click('#pb-close');
    // ---- the pawn: one by one and all at once
    await setParts({ common: 4, rare: 2 });
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.run.coins = 0; G.Pawn.tab = 'part'; G.Pawn.open(); 1"); await sleep(300);
    const rows = await p.eval("[...document.querySelectorAll('.pw-row')].map((x) => x.textContent.replace(/\\s+/g, ' ')).join(' | ')");
    console.log('      ' + rows.slice(0, 200));
    check((await p.eval("document.querySelectorAll('.pw-row').length")) === 2 && /武器の部品（コモン） ×4/.test(rows), 'the pawn lists the parts, one row per rarity');
    await p.eval("document.querySelector('.pw-row [data-s]').click(); 1"); await sleep(300);
    check((await count('common')) === 3 && (await p.eval('G.game.run.coins')) === (await p.eval("G.Inv.value(G.Inv.make('part', 'pt_common', 1))")), 'one part sells');
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.Pawn.tab = 'part'; G.Pawn.open(); 1"); await sleep(300);
    const bl = await p.eval("(document.getElementById('pw-bulk-btn') || {}).textContent || ''");
    console.log('      ' + bl);
    check(/部品を一括売却（5点/.test(bl), 'the pawn has a bulk sale for weapon parts');
    await p.eval("document.getElementById('pw-bulk-btn').click(); 1"); await sleep(300);
    await p.eval("[...document.querySelectorAll('#screens .choice')].find((e) => /全て売る/.test(e.textContent)).click(); 1"); await sleep(300);
    check(G_total(await p.eval('JSON.stringify(G.player.parts)')) === 0 && (await p.eval('G.game.run.coins')) > 0, 'and it sells them all');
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
    // ---- the transmutation cauldron: two parts of a rarity -> one of the next; a legendary part is not offered
    await setParts({ common: 2, legendary: 2 });
    check(await p.eval(`(async () => { G.ui.clearScreen && G.ui.clearScreen(); G.game.state = 'playing';
      G.Areas.useAlchemy(); await new Promise((r) => setTimeout(r, 200));
      const tab = !!document.querySelector('.pw-tab[data-tab="part"]');
      const its = [...document.querySelectorAll('.alch-item')].filter((b) => /^prt:/.test(b.dataset.uid)), legend = its.some((b) => /^prt:legendary/.test(b.dataset.uid));
      its.forEach((b) => b.click()); await new Promise((r) => setTimeout(r, 100));
      document.getElementById('alch-go').click(); await new Promise((r) => setTimeout(r, 300));
      const names = [...document.querySelectorAll('.card .c-name')].map((x) => x.textContent);
      const first = document.querySelector('.card'); first && first.click(); await new Promise((r) => setTimeout(r, 900));
      const out = JSON.stringify({ tab, n: its.length, legend, names, parts: G.player.parts }); console.log(out); return out; })()`).then((x) => { console.log('      ' + x); const o = JSON.parse(x); return o.tab && o.n === 2 && !o.legend && o.names.length === 1 && o.parts.common === 0 && o.parts.uncommon === 1; }), 'the cauldron makes one part a rarity up from two (a legendary part is not offered)');
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nPARTS TEST FAILED (${fails.length})` : '\nPARTS TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
function G_total(json) { const o = JSON.parse(json || '{}'); return Object.values(o).reduce((s, v) => s + (v || 0), 0); }
