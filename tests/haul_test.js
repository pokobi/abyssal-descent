'use strict';
// What the fallen carry and what is in a chest (haul.js), and the quick way between areas:
//  - a foe that falls leaves its things owed, not in the bag; the clear lets them go: each flies in as a parcel shaped as what it is, and
//    is in the bag (or the pockets) only when it reaches you;
//  - a foe that falls after the clear is let go at once; bodies past the 24 kept never lose what they carried;
//  - what does not fit flies on to one box by the gates (its count and colour over it); one press opens it, and its things can go to the bag;
//    the box has no top: it grows as far as its things need (hundreds of them), none is laid beside it; it opens on one press, its screen
//    scrolls, and its rows come back from a save;
//  - nothing on its way is lost: H.settle (the gate, a new area, falling) puts it away at once; a save part-way keeps it owed;
//  - a full bag: what came in by itself and sells for less by the cell makes room for what sells for more (never what was put by hand);
//  - 今後は拾わない: a marked kind goes to the box, the box of only those is dimmed; the mark is kept in the save;
//  - the lines at the side: longer the rarer; armour shows its enchantments; armour that went on by itself is marked 装備;
//  - a chest opens on one press without a screen: its things spring out and come in the same way;
//  - a chest whose things do not all fit the bag: as the fallen's things - the swap makes room, the rest flies on to the box by the
//    gates; no screen opens, nothing is left in the chest;
//  - the boon choice comes half a second after the clear; the tidy-up packs guns too, the biggest first.
//   COOP_PORT=9890 node tests/haul_test.js        (OUT=dir for the pictures)
const path = require('path');
const fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9890;
const OUT = process.env.OUT || '';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.save.data.noPick = {}; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(600);
    const ev = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    // (everything on its way has arrived: a flight takes up to 6 s of the game's time, and a busy machine's frames are slow - waited for up
    // to 30 s, so that what one step let go is not still in the air, and counted, in the next)
    const settled = (ms) => p.until('G.Haul.pending() === 0', ms || 30000).catch(() => {});
    // (a PC page pauses at once headless, with no pointer lock to be had: kept running here)
    await p.eval("setInterval(() => { if (G.game.state === 'paused') { G.ui.clearScreen(); G.game.state = 'playing'; } }, 30); G.game.state = 'playing'; 1");
    await p.eval(`window.HT = {
      bagN: () => G.player.bag.items.reduce((n, o) => n + (o.n || 1), 0) + ['g', 'c1', 'h'].reduce((n, k) => n + G.player.spec[k].items.reduce((m, o) => m + o.n, 0), 0) + Object.values(G.player.parts || {}).reduce((a, b) => a + b, 0),
      foes: () => G.enemies.list.filter((e) => e.alive && !e.boss && !e.custom && !e.ally),
      kill: (e) => { e.hp = 0; G.combat.killEnemy(e, { src: 'bullet' }, 0); },
      spawn: (n) => { const d = G.ENEMIES.find((x) => !x.boss && x.hp >= 60 && x.hp < 200 && !x.flyer) || G.ENEMIES[0]; const out = []; for (let i = 0; i < n; i++) { const e = G.game.spawnEnemy({ def: d, near: true }); if (e) out.push(e); } return out; },
      empty: () => { const P = G.player; P.bag.items = []; for (const k of ['g', 'c1', 'h']) P.spec[k].items = []; P.parts = {}; G.Inv.changed(P.bag); },
      boxN: () => { const b = G.Haul.boxes.find((x) => x.mine); return b ? b.cont.items.reduce((n, o) => n + (o.n || 1), 0) : 0; },
      at: () => G.player.pos.clone().setY(G.player.pos.y + 1),
      v1: (r) => G.VALUABLES.find((x) => x.size[0] === 1 && x.size[1] === 1 && (!r || x.rarity === r)) || G.VALUABLES.find((x) => x.size[0] * x.size[1] === 1),
    }; 1`);
    // ---- the tidy-up: guns are placed, the biggest first, and a crowded grid is not given up on
    const S = await ev(`
      const IV = G.Inv, c = IV.container(6, 3, 't', 'box');
      for (const id of ['ar_m4', 'pistol_p9']) { const d = G.WEAPON_BY_ID[id] || G.WEAPONS[0]; c.items.push(Object.assign(IV.make('gun', d.id, 1), { x: 0, y: 0 })); }
      const v = G.VALUABLES.find((x) => x.size[0] * x.size[1] >= 2) || G.VALUABLES[0];
      c.items.push(IV.make('valuable', v.id, 1)); c.items.push(IV.make('item', G.ITEMS.find((i) => i.cat === 'heal').id, 3));
      c.items.forEach((o, i) => { o.x = i % 6; o.y = 0; o.rot = false; });
      const ok = IV.sortContainer(c);
      const over = c.items.some((a, i) => c.items.some((b, j) => j > i && (() => { const [aw, ah] = IV.size(a), [bw, bh] = IV.size(b); return a.x < b.x + bw && a.x + aw > b.x && a.y < b.y + bh && a.y + ah > b.y; })()));
      const inside = c.items.every((o) => { const [w, h] = IV.size(o); return o.x >= 0 && o.y >= 0 && o.x + w <= c.cols && o.y + h <= c.rows; });
      return { ok, n: c.items.length, over, inside, first: c.items[0] && c.items[0].type };`);
    check(S.ok && S.n === 4 && !S.over && S.inside, `the tidy-up places everything, guns too, without overlap (${JSON.stringify(S)})`);
    check(S.first === 'gun', 'guns are put first');

    // ---- what flies from the fallen: the thing itself, one for every kind where only the kind is told; seven drawings at most, the line round it among them
    const SH = await ev(`
      const C = G.combat, out = {}, mats = new Set(), GL = G.GroundLook; GL.prepReps(); GL.finish();
      for (const sh of C.LOOT_SHAPES) { const pk = C.spawnPickup('loot', G.player.pos.clone().setY(-50), 0, { color: 0x4d9be6, shape: sh }); let n = 0; pk.m.traverse((o) => { if (o.isMesh) { n++; mats.add(o.material.type + (o.material.transparent ? 't' : '')); } }); out[sh] = n; G.scene.remove(pk.m); C.pickups.splice(C.pickups.indexOf(pk), 1); }
      const it = G.Inv.make('valuable', 'v_skull', 1); GL.prep([it], { rim: 1 }); GL.finish(); const p2 = C.spawnPickup('loot', G.player.pos.clone().setY(-50), 0, { color: 0x4d9be6, shape: 'val', it }), own = p2.m.userData.gl; G.scene.remove(p2.m); C.pickups.splice(C.pickups.indexOf(p2), 1);
      const kinds = { gun: C.lootShapeOf(G.Inv.make('gun', G.WEAPONS[0].id, 1)), armor: C.lootShapeOf(G.Inv.makeArmor(G.ARMOR[0].id)), throw: C.lootShapeOf(G.Inv.make('item', G.ITEMS.find((i) => i.cat === 'grenade').id, 1)), use: C.lootShapeOf(G.Inv.make('item', G.ITEMS.find((i) => i.cat === 'heal').id, 1)), val: C.lootShapeOf(G.Inv.make('valuable', G.VALUABLES[0].id, 1)) };
      return { out, mats: [...mats], kinds, own };`);
    console.log('     ', JSON.stringify(SH));
    check(Object.values(SH.out).every((n) => n >= 2 && n <= 7), 'every kind of thing has its shape and the line round it, seven drawings at most');
    check(SH.own === 'v_skull', 'the thing itself flies, not one of its kind');
    check(SH.kinds.gun === 'gun' && SH.kinds.armor === 'armor' && SH.kinds.throw === 'throw' && SH.kinds.use === 'use' && SH.kinds.val === 'val', 'each thing is given the shape of its kind');

    // ---- a foe that falls: owed, not in the bag
    const A = await ev(`
      HT.empty();
      HT.spawn(6); const fs = HT.foes(); const keep = fs.pop(); fs.forEach(HT.kill);
      return { killed: fs.length, owed: G.Haul.owed.length, bag: HT.bagN(), cleared: G.game.areaCleared, corpseOpen: typeof G.Inv.corpses[0]?.cont };`);
    console.log('     ', JSON.stringify(A));
    check(A.owed > 0 && A.bag === 0 && !A.cleared, `the fallen leave their things owed, the bag untouched (${A.owed} owed from ${A.killed})`);
    check(A.corpseOpen === 'undefined', 'a body holds nothing to search');
    // the bodies kept are recycled: nothing owed is lost with them
    const B = await ev(`const n0 = G.Haul.owed.length; for (let k = 0; k < 4; k++) HT.spawn(8).forEach(HT.kill); return { n0, n1: G.Haul.owed.length, bodies: G.Inv.corpses.length, cleared: G.game.areaCleared };`);
    check(B.n1 > B.n0 && B.bodies <= 24, `bodies past 24 go, what they carried stays owed (${B.n0} -> ${B.n1}, ${B.bodies} bodies)`);
    // ---- the clear: everything flies in, and is in the bag only when it gets there
    const owedN = await p.eval('G.Haul.owed.length');
    // (every bead let go, to you or to a box)
    await p.eval("window.__bd = { me: 0, box: 0, landed: 0 }; (() => { const sp = G.combat.spawnPickup; G.combat.spawnPickup = function (k, pos, v, o) { const r = sp.apply(this, arguments); if (k === 'loot') { if (o && o.to) __bd.box++; else __bd.me++; const l = r.land; r.land = () => { __bd.landed++; if (l) l(); }; } return r; }; })(); 1");
    const C0 = await ev(`(() => { const ob = G.game.offerBuffs; G.game.offerBuffs = function () { window.__tb = window.__tb || performance.now(); return ob.apply(this, arguments); }; })(); HT.foes().forEach(HT.kill); window.__t0 = performance.now(); if (!G.game.areaCleared) G.game.clearArea();
      // (what of the wait is not the game's own: the page paused - no hold of the pointer headless - or drawing nothing for a while on a busy machine)
      window.__lost = 0; window.__due = G.game._rwDue ? G.game._rwDue.at - __t0 : -1; { let last = __t0; const f = () => { const n = performance.now(), d = n - last; last = n; if (window.__tb) return; if (G.game.state !== 'playing') __lost += d; else if (d > 100) __lost += d - 50; requestAnimationFrame(f); }; requestAnimationFrame(f); }
      return { owed: G.Haul.owed.length, pending: G.Haul.pending(), bag: HT.bagN() };`);
    check(C0.owed === 0 && C0.pending > 0 && C0.bag === 0, `let go at the clear, nothing is in the bag before it reaches you (${JSON.stringify(C0)})`);
    await sleep(550); // (no picture here: taking one holds the page up, and the boon choice's timing is measured)
    // (a hundred things: those that do not fit fly on from you to the box by the gates only once they have reached you - each flight
    // up to 6 s of the game's time; a busy machine's frames are slow)
    await settled(30000);
    const C = await ev(`return { owed: G.Haul.owed.length, pending: G.Haul.pending(), bag: HT.bagN(), lines: document.querySelectorAll('#loot-feed div').length, boxes: G.Haul.boxes.length };`);
    console.log('     ', JSON.stringify(C));
    check(C.owed === 0 && C.pending === 0 && C.bag > 0, `what was owed has come in (${owedN} owed, ${C.bag} carried now)`);
    await p.until("document.querySelectorAll('#loot-feed div').length > 0", 6000).catch(() => {});
    const L = await ev(`return { n: document.querySelectorAll('#loot-feed div').length };`);
    check(L.n > 0 && L.n <= 10, `the things are named at the side as they reach you, ten lines at most (${L.n})`);
    await sleep(3000);
    const BD = await ev(`return { bd: __bd, beads: G.Haul.beads, left: G.combat.pickups.filter((q) => q.kind === 'loot').length };`);
    console.log('      beads', JSON.stringify(BD));
    check(BD.bd.me === BD.beads.me && BD.bd.box === BD.beads.box && BD.bd.me > 0, 'one bead a thing: as many fly in as came in (and to the box, as went there)');
    check(BD.left === 0 && BD.bd.landed === BD.bd.me + BD.bd.box, 'every bead got where it was going');
    // (the box has no top: a hundred things all go in it, grown as far as they need - none on the floor beside it)
    const OV = await ev(`
      const b = G.Haul.boxes.find((x) => x.mine); if (!b) return null;
      const near = G.Inv.ground.filter((g) => Math.hypot(g.pos.x - b.pos.x, g.pos.z - b.pos.z) < 4);
      return { box: HT.boxN(), floor: near.reduce((n, g) => n + (g.it.n || 1), 0), rows: b.cont.rows, onIt: near.filter((g) => Math.abs(g.pos.x - b.pos.x) < 0.6 && Math.abs(g.pos.z - b.pos.z) < 0.5).length };`);
    console.log('      box', JSON.stringify(OV));
    check(OV && OV.box >= BD.bd.box && OV.floor === 0, `everything sent to the box is in it, nothing on the floor beside it (${OV && OV.box} of ${BD.bd.box}, ${OV && OV.floor} on the floor, ${OV && OV.rows} rows)`);
    // ---- a box of hundreds: it grows on, opens on one press, its screen scrolls at the cells' own size, and is quick
    const BG = await ev(`
      const IV = G.Inv, b = G.Haul.boxes.find((x) => x.mine), n0 = HT.boxN(), at = HT.at(), list = [];
      const vs = G.VALUABLES.filter((x) => x.size[0] * x.size[1] === 1);
      for (let i = 0; i < 400; i++) list.push(IV.make('valuable', vs[i % vs.length].id, 1));
      G.Haul.owed = list.map((it) => ({ it, at, box: true })); G.Haul.settle();
      const b2 = G.Haul.boxes.find((x) => x.mine), near = G.Inv.ground.filter((g) => Math.hypot(g.pos.x - b2.pos.x, g.pos.z - b2.pos.z) < 4);
      return { same: b === b2, added: HT.boxN() - n0, rows: b2.cont.rows, floor: near.length };`);
    console.log('      big box', JSON.stringify(BG));
    check(BG.same && BG.added >= 400 && BG.rows > 12 && BG.floor === 0, `four hundred more all go in the same box, grown past twelve rows, none beside it (${JSON.stringify(BG)})`);
    // (the boon choice that came with the clear put away first, its timing kept for its own check below)
    await p.until('!!window.__tb', 10000).catch(() => {});
    const tbDt = await ev('return { ms: (window.__tb || performance.now()) - __t0, lost: __lost, due: __due, came: !!window.__tb }');
    await p.eval("G.ui.clearScreen(); G.game.rewardPending = null; G.game.state = 'playing'; 1");
    await p.eval(`(() => { const P = G.player, b = G.Haul.boxes.find((x) => x.mine); P.pos.set(b.pos.x, b.pos.y - 0.5, b.pos.z + 2.4); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.35; })(); 1`);
    await sleep(500);
    { const kE = await p.eval("(G.BIND.interact && G.BIND.interact[0]) || 'KeyE'"); await p.eval(`G.input.pressed['${kE}'] = true; 1`); }
    await p.frames(3);
    const BO = await ev(`const f = document.querySelector('#inv-ui .iv-contbody'), g = f && f.querySelector('.iv-grid');
      return { open: G.InvUI.isOpen(), name: G.Inv.openCont && G.Inv.openCont.name, scroll: !!f && f.classList.contains('iv-scroll') && f.scrollHeight > f.clientHeight + 10, cs: g ? +g.dataset.cs : 0 };`);
    check(BO.open && BO.name === '残りのアイテム' && BO.scroll, `one press opens the big box, its cells in a frame that scrolls (${JSON.stringify(BO)})`);
    // (its cells as big as a box of six rows shows them: the screen is not shrunk to fit them)
    const B6 = await ev(`G.InvUI.close(); const c = G.Inv.container(8, 6, 'six', 'box'); G.InvUI.open(c, { pos: G.player.pos.clone() }); const g = document.querySelector('#inv-ui .iv-contbody .iv-grid'); const cs = g ? +g.dataset.cs : 0; G.InvUI.close(); return { cs };`);
    check(BO.cs > 0 && BO.cs >= B6.cs - 3, `the big box's cells keep the size of a box of six rows (${BO.cs} / ${B6.cs})`);
    // (quick: opening it, and a thing taken from it, with every cell of it on the screen)
    const BT = await ev(`
      const b = G.Haul.boxes.find((x) => x.mine), t0 = performance.now(); G.InvUI.open(b.cont, b); void document.body.offsetHeight; const open = performance.now() - t0;
      return { open, n: document.querySelectorAll('#inv-ui .iv-contbody .iv-it').length };`);
    await p.frames(3);
    const BT2 = await p.eval(`new Promise((res) => { const IV = G.Inv, b = G.Haul.boxes.find((x) => x.mine); HT.empty(); const it = b.cont.items[b.cont.items.length - 1]; IV.remove(b.cont, it); IV.put(G.player.bag, it); IV.changed(b.cont); IV.changed(G.player.bag);
      const t0 = performance.now(); requestAnimationFrame(() => { void document.body.offsetHeight; requestAnimationFrame(() => res(JSON.stringify({ take: performance.now() - t0, n: document.querySelectorAll('#inv-ui .iv-contbody .iv-it').length }))); }); })`);
    const BT3 = JSON.parse(BT2);
    console.log('      big box times', JSON.stringify(BT), JSON.stringify(BT3));
    check(BT.n >= 400 && BT.open < 600 && BT3.take < 400 && BT3.n === BT.n - 1, `the big box opens and gives a thing up without a stall (${Math.round(BT.open)} ms to open, ${Math.round(BT3.take)} ms for one taken, ${BT.n} things)`);
    await p.eval('G.InvUI.close(); 1');
    // (a save part-way keeps its rows and every thing in it)
    const BS = await ev(`
      const s = JSON.parse(JSON.stringify(G.Haul.save())), b0 = G.Haul.boxes.find((x) => x.mine), rows = b0.cont.rows, n = HT.boxN();
      G.Haul.newArea(); G.Haul.load(s); const b = G.Haul.boxes.find((x) => x.mine);
      return { rows, n, rows2: b ? b.cont.rows : 0, n2: HT.boxN(), saved: s.box && s.box.rows };`);
    check(BS.rows > 12 && BS.rows2 === BS.rows && BS.n2 === BS.n && BS.saved === BS.rows, `a save part-way brings the big box back whole (${JSON.stringify(BS)})`);
    // (the box emptied into the bag's place, as a player takes things from it, for the steps after: the full bag's, the swap's, the mark's
    // things are counted in it)
    await p.eval("(() => { const b = G.Haul.boxes.find((x) => x.mine); if (b) { b.cont.items = []; b.cont.rows = 6; G.Inv.changed(b.cont); } })(); 1");
    // the boon choice: half a second, not 1.6
    const dt = tbDt.ms - tbDt.lost;
    check(tbDt.came && tbDt.due > 0 && tbDt.due < 1200 && dt < 1500, `the boon choice comes soon after the clear (${Math.round(dt)} ms, asked for after ${Math.round(tbDt.due)}; the page paused or held ${Math.round(tbDt.lost)} ms besides)`);
    await p.eval("G.ui.clearScreen(); G.game.rewardPending = null; G.game.state = 'playing'; 1");
    // ---- after the clear: a foe that falls is let go at once
    const D = await ev(`
      G.game.clearSweep = false; const e = G.game.spawnEnemy({ def: G.ENEMIES.find((d) => !d.boss && d.hp < 200), near: true });
      window.__e = e; return { e: !!e };`);
    await p.frames(3);
    await p.eval('window.__b0 = HT.bagN(); if (__e) HT.kill(__e); 1');
    await sleep(600); await settled();
    const D2 = await ev(`return { owed: G.Haul.owed.length, bag: HT.bagN(), b0: __b0 };`);
    check(!D.e || (D2.owed === 0 && D2.bag >= D2.b0), `a foe that falls after the clear is let go at once (${JSON.stringify(D2)})`);

    // ---- nothing on its way is lost: settled at once, and kept owed by a save part-way
    const ST = await ev(`
      HT.empty(); const IV = G.Inv, at = HT.at().add(new THREE.Vector3(0, 0, 6)), list = [];
      for (let i = 0; i < 4; i++) list.push(IV.make('valuable', HT.v1().id, 1));
      G.Haul.owed = list.map((it) => ({ it, at })); G.Haul.pay(); G.Haul.tick(0.05);
      const mid = { bag: HT.bagN(), saved: G.Haul.save().owed.length, air: G.combat.pickups.filter((q) => q.kind === 'loot').length };
      G.Haul.settle();
      return { mid, bag: HT.bagN(), pending: G.Haul.pending(), air: G.combat.pickups.filter((q) => q.kind === 'loot').length };`);
    console.log('     ', JSON.stringify(ST));
    check(ST.mid.bag === 0 && ST.mid.saved === 4, `in the air: not yet in the bag, and a save part-way keeps all of it owed (${ST.mid.saved})`);
    check(ST.bag === 4 && ST.pending === 0 && ST.air === 0, 'settled (the gate, a new area, falling): all of it in the bag at once, no parcel left in the air');
    const SL = await ev(`const IV = G.Inv, it = IV.make('valuable', HT.v1().id, 1); it.auto = true; const o = IV.de(IV.ser(it)); const it2 = IV.make('valuable', HT.v1().id, 1); return { a: !!o.auto, b: !!IV.de(IV.ser(it2)).auto };`);
    check(SL.a && !SL.b, 'the mark of a thing that came in by itself is kept in a save');

    // ---- a full bag: the rest flies on to a box by the gates
    await ev(`
      const P = G.player, IV = G.Inv, v = HT.v1();
      P.bag.items = []; for (let y = 0; y < P.bag.rows; y++) for (let x = 0; x < P.bag.cols; x++) P.bag.items.push(Object.assign(IV.make('valuable', v.id, 1), { x, y }));
      for (const k of ['g', 'c1', 'h']) P.spec[k].items = [];
      IV.changed(P.bag);
      const at = HT.at(), b0 = G.Haul.boxes.find((x) => x.mine);
      const list = [IV.makeArmor(G.ARMOR.find((a) => a.rarity === 'epic').id), IV.make('valuable', G.VALUABLES.find((x) => x.rarity === 'legendary' || x.rarity === 'epic').id, 1), IV.make('item', G.ITEMS.find((i) => i.cat === 'heal').id, 2)];
      P.armLock = { head: true, chest: true, legs: true, hands: true, feet: true };
      window.__F0 = { before: P.bag.items.length, inBox0: b0 ? b0.cont.items.length : 0, bx0: __bd.box, sw0: G.Haul.swaps };
      G.Haul.owed = list.map((it) => ({ it, at })); G.Haul.pay(); return 1;`);
    await settled();
    const F = await ev(`
      const P = G.player, b = G.Haul.boxes.find((x) => x.mine);
      return { boxBeads: __bd.box - __F0.bx0, before: __F0.before, after: P.bag.items.length, swaps: G.Haul.swaps - __F0.sw0, box: !!b, inBox: b ? b.cont.items.length - __F0.inBox0 : 0, pocket: P.spec.c1.items.length, pos: b ? [b.pos.x, b.pos.z] : null, exit: G.world.exit ? [G.world.exit.x, G.world.exit.z] : null };`);
    console.log('     ', JSON.stringify(F));
    check(F.after === F.before && F.swaps === 0, 'nothing put in the bag by hand is pushed out');
    check(F.pocket > 0, 'a consumable goes to its pocket first');
    check(F.box && F.inBox === 2, `what did not fit waits in one box (${F.inBox})`);
    check(F.boxBeads === 2, `what did not fit flies on from you to the box (${F.boxBeads})`);
    check(F.pos && F.exit && Math.hypot(F.pos[0] - F.exit[0], F.pos[1] - F.exit[1]) < 22, 'the box stands by the gates');
    check(!(await p.eval('G.InvUI.isOpen()')), 'the fallen\'s things into a full bag open no screen');

    // ---- the swap: what came in by itself and sells for less by the cell makes room for a dearer thing
    await ev(`
      const P = G.player, IV = G.Inv, cheap = HT.v1('common'), dear = G.VALUABLES.filter((x) => x.size[0] * x.size[1] === 1).sort((a, b) => b.value - a.value)[0];
      P.bag.items = []; for (let y = 0; y < P.bag.rows; y++) for (let x = 0; x < P.bag.cols; x++) { const it = Object.assign(IV.make('valuable', cheap.id, 1), { x, y }); if (!(x === 0 && y === 0)) it.auto = true; P.bag.items.push(it); }
      IV.changed(P.bag);
      // (the line of what went to the box is seen as it comes: it stays its 4.1 s, and the cheaper one's flight on to the box may take longer)
      window.__outN = 0; if (!window.__outObs) { window.__outObs = new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList && n.classList.contains('lf-out')) __outN++; }); __outObs.observe(document.body, { childList: true, subtree: true }); }
      window.__W0 = { hand: P.bag.items.find((o) => !o.auto).uid, sw0: G.Haul.swaps, box0: HT.boxN(), dear: dear.id, cheap: cheap.id };
      G.Haul.owed = [{ it: IV.make('valuable', dear.id, 1), at: HT.at() }, { it: IV.make('valuable', cheap.id, 1), at: HT.at() }]; G.Haul.pay(); return 1;`);
    await settled(); await sleep(300);
    const W = await ev(`
      const P = G.player, hand = P.bag.items.find((o) => o.uid === __W0.hand);
      return { swaps: G.Haul.swaps - __W0.sw0, dearIn: P.bag.items.some((o) => o.id === __W0.dear && o.auto), hand: hand ? [hand.x, hand.y] : null, box: HT.boxN() - __W0.box0, n: P.bag.items.length, out: __outN };`);
    console.log('     ', JSON.stringify(W));
    check(W.swaps === 1 && W.dearIn, 'a dearer thing takes the place of a cheaper one that came in by itself');
    check(W.hand && W.hand[0] === 0 && W.hand[1] === 0, 'what was put by hand stays where it lay');
    check(W.box === 2, `the cheaper one goes to the box, and one no dearer than what it would replace goes there itself (${W.box})`);
    check(W.out >= 1, 'a line says what went to the box');

    // ---- 今後は拾わない
    const NP = await ev(`
      HT.empty(); const IV = G.Inv, h = G.ITEMS.find((i) => i.cat === 'heal');
      IV.setNoPick('item', h.id, true);
      window.__N0 = { box0: HT.boxN(), h: h.id, saved: !!(G.save.data.noPick && G.save.data.noPick['item:' + h.id]) };
      G.Haul.owed = [{ it: IV.make('item', h.id, 2), at: HT.at() }]; G.Haul.pay(); return __N0;`);
    await settled();
    const NP2 = await ev(`
      const IV = G.Inv, b = G.Haul.boxes.find((x) => x.mine), bag = HT.bagN();
      const onlyMarked = b && b.cont.items.every((o) => IV.noPick(o));
      const r = { saved: __N0.saved, bag, box: HT.boxN() - __N0.box0, dim: b ? !!b.dim : null, onlyMarked, list: IV.noPickList().length };
      IV.setNoPick('item', __N0.h, false); r.after = IV.noPickList().length; return r;`);
    console.log('     ', JSON.stringify(NP2));
    check(NP2.saved && NP2.list === 1, 'the mark is kept in the save, and listed');
    check(NP2.bag === 0 && NP2.box === 2, 'a marked kind does not come into the bag: it goes to the box');
    check(!NP2.onlyMarked || NP2.dim, 'a box of nothing but marked things stands dimmed');
    check(NP2.after === 0, 'the mark comes off');

    // ---- the lines at the side
    const FT = await ev(`
      const T = G.Haul.FEED_T, R = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
      const up = R.every((r, i) => !i || T[r] > T[R[i - 1]]);
      const d = G.ARMOR.find((a) => a.rarity === 'rare'), lt = G.Haul.lineT({ d, ench: [{}, {}], worn: false }), lw = G.Haul.lineT({ d, ench: [{}, {}], worn: true }), l9 = G.Haul.lineT({ d, ench: [{}, {}, {}, {}, {}, {}], worn: false });
      return { up, base: T.common, rare: T.rare, lt, lw, l9 };`);
    console.log('     ', JSON.stringify(FT));
    check(FT.up && FT.base >= 4.1, 'the rarer the thing, the longer its line stays (the plainest as long as before)');
    check(Math.abs(FT.lt - (FT.rare + 3)) < 1e-6 && Math.abs(FT.lw - FT.lt - 2) < 1e-6 && Math.abs(FT.l9 - (FT.rare + 6)) < 1e-6, 'enchantments add 1.5 s each (6 s at most), going on by itself 2 s more');
    // armour with enchantments coming in, going on by itself in place of what was worn
    await ev(`
      HT.empty(); const P = G.player, IV = G.Inv; P.armLock = {};
      const slot = 'chest', worse = G.ARMOR.find((a) => a.slot === slot && a.rarity === 'common'), better = G.ARMOR.filter((a) => a.slot === slot && (a.rarity === 'legendary' || a.rarity === 'epic')).sort((a, b) => b.def - a.def)[0];
      const old = IV.makeArmor(worse.id); old.dur = 1; IV.equip(P, old, null);
      const it = IV.makeArmor(better.id); delete it.dur;
      document.querySelectorAll('#loot-feed div').forEach((n) => n.remove());
      window.__A0 = { n: (it.ench || []).length, mn: G.mainText(it), old: worse.name };
      G.Haul.owed = [{ it, at: HT.at() }]; G.Haul.pay(); return 1;`);
    await settled(); await sleep(200);
    const AW = await ev(`
      const ln = document.querySelector('#loot-feed div.lf-ln'); if (!ln) return null;
      return { wear: ln.classList.contains('lf-wear'), tag: !!ln.querySelector('.lf-tag'), was: (ln.querySelector('.lf-was') || {}).textContent || '', en: ln.querySelectorAll('.lf-en u:not(.lf-mn)').length, n: __A0.n, mn: [...ln.querySelectorAll('.lf-en u.lf-mn')].map((u) => u.textContent), mn0: __A0.mn, old: __A0.old, lt: ln.style.getPropertyValue('--lt') };`);
    console.log('     ', JSON.stringify(AW));
    // (its main first, a line of its own (◆), then each enchantment (✦): haul.js lineHTML)
    check(AW && AW.en === AW.n && AW.mn.length === (AW.mn0 ? 1 : 0) && (!AW.mn0 || AW.mn[0].includes(AW.mn0)), `armour shows its main and its enchantments, one small line each (${AW && AW.mn.length} + ${AW && AW.en})`);
    check(AW && AW.wear && AW.tag && AW.was.includes(AW.old), 'armour that went on by itself is marked 装備, with the piece it replaced');
    if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.shot(path.join(OUT, 'haul_feed_wear.png')); }

    // ---- look at the box, open it with one press
    await p.eval(`(() => { const P = G.player, b = G.Haul.boxes.find((x) => x.mine); P.pos.set(b.pos.x, b.pos.y - 0.5, b.pos.z + 2.4); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.35; })(); 1`);
    await sleep(700);
    if (OUT) await p.shot(path.join(OUT, 'haul_box.png'));
    const keyE = await p.eval("(G.BIND.interact && G.BIND.interact[0]) || 'KeyE'");
    await p.eval(`G.input.pressed['${keyE}'] = true; 1`);
    await p.frames(3);
    const O = await ev(`return { open: G.InvUI.isOpen(), cont: G.Inv.openCont && G.Inv.openCont.name };`);
    check(O.open && O.cont === '残りのアイテム', `one press opens the box (${JSON.stringify(O)})`);
    await sleep(500);
    if (OUT) await p.shot(path.join(OUT, 'haul_box_open.png'));
    // a thing from the box into the bag
    const WB = await ev(`
      const P = G.player, IV = G.Inv, b = G.Haul.boxes.find((x) => x.mine), it = b.cont.items[0];
      IV.remove(b.cont, it); const left = IV.put(P.bag, it);
      return { left, has: P.bag.items.includes(it) };`);
    check(WB.left === 0 && WB.has, 'a thing from the box goes into the bag');
    await p.eval('G.InvUI.close(); 1');
    // ---- a picture of the parcels on their way in (every kind, every rarity, from a few steps ahead)
    if (OUT) {
      await ev(`HT.empty(); const P = G.player, IV = G.Inv; P.pos.z += 7; P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.05;
        const fw = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), at = P.pos.clone().addScaledVector(fw, 5).setY(P.pos.y + 1);
        const list = []; for (const r of ['common', 'uncommon', 'rare', 'epic', 'legendary']) { const v = G.VALUABLES.find((x) => x.rarity === r), a = G.ARMOR.find((x) => x.rarity === r), i = G.ITEMS.find((x) => x.rarity === r && x.cat !== 'grenade'), g = G.ITEMS.find((x) => x.rarity === r && x.cat === 'grenade'), t = G.ATTACHMENTS.find((x) => x.rarity === r), w = G.WEAPONS.find((x) => x.rarity === r);
          if (v) list.push(IV.make('valuable', v.id, 1)); if (a) list.push(IV.makeArmor(a.id)); if (i) list.push(IV.make('item', i.id, 1)); if (g) list.push(IV.make('item', g.id, 1)); if (t) list.push(IV.make('att', t.id, 1)); if (w) list.push(IV.make('gun', w.id, 1)); }
        G.Haul.owed = list.map((it) => ({ it, at })); G.Haul.pay(); return 1;`);
      await sleep(650);
      await p.shot(path.join(OUT, 'haul_beads.png'));
      await sleep(3000);
    }
    // ---- leaving: what is still on its way is yours before the next area; the box goes with the area
    const N0 = await ev(`HT.empty(); window.__nb = HT.bagN(); G.Haul.owed = [{ it: G.Inv.make('valuable', HT.v1().id, 1), at: G.player.pos.clone() }]; G.Haul.pay(); return { pending: G.Haul.pending() };`);
    await p.eval(`(() => { G.game.enterArea(2, 'combat'); })(); 1`);
    await p.until("G.game.area === 2 && !G.game.transitioning && !G.game._warming", 30000);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
    const N = await ev(`return { owed: G.Haul.owed.length, pending: G.Haul.pending(), boxes: G.Haul.boxes.length, bag: HT.bagN() - __nb };`);
    check(N0.pending > 0 && N.owed === 0 && N.pending === 0 && N.boxes === 0 && N.bag === 1, `leaving the area: what was on its way is in the bag, nothing owed, no box (${JSON.stringify(N)})`);
    await sleep(500);
    // ---- a chest: one press, no screen; its things spring out and come in
    const ok = await p.eval(`(() => { const it = G.world.interactables.find((i) => i.type === 'chest' && !i.trap && !i.locked && !i.opened), P = G.player; if (!it) return 'none'; HT.empty(); P.pos.set(it.pos.x, it.pos.y - 0.5, it.pos.z + 2); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.3; window.__ch = it; window.__cb = __bd.me; return 'ok'; })()`);
    if (ok === 'ok') {
      await p.frames(3);
      await p.eval(`G.input.pressed['${keyE}'] = true; 1`);
      await p.frames(3);
      const CH0 = await ev(`return { opened: !!__ch.opened, search: !!G.game.search, inv: G.InvUI.isOpen(), beads: __bd.me - __cb + G.Haul.pending(), left: __ch.cont ? __ch.cont.items.length : -1 };`);
      console.log('     ', JSON.stringify(CH0));
      check(CH0.opened && !CH0.search && !CH0.inv, 'a chest opens on one press, with nothing to hold and no screen');
      check(CH0.left === 0, 'nothing is left in it: it all sprang out');
      if (OUT) { await sleep(250); await p.shot(path.join(OUT, 'haul_chest.png')); }
      await settled();
      const CH = await ev(`return { bag: HT.bagN() + HT.boxN(), pending: G.Haul.pending() };`);
      check(CH0.beads === 0 || (CH.pending === 0 && CH.bag > 0), `what was in it came in (${JSON.stringify(CH)})`);
    } else console.log('      (no chest to open in this area)');
    check(!(await p.eval('G.InvUI.isOpen()')), 'a chest whose things all fit opens no screen');
    // ---- a chest into a full bag: it goes as the fallen's things do - what came in by itself and sells for less by the cell makes room
    // (haul.js swapIn), the rest flies on to the box by the gates; no screen opens, nothing is left in the chest
    {
      const FC = await ev(`
        const P = G.player, IV = G.Inv, v = HT.v1('common');
        HT.empty(); P.bag.items = []; for (let y = 0; y < P.bag.rows; y++) for (let x = 0; x < P.bag.cols; x++) P.bag.items.push(Object.assign(IV.make('valuable', v.id, 1), { x, y }));
        // (one cheap thing that came in by itself: room for the dearest of the chest, as for the fallen's things)
        P.bag.items[P.bag.items.length - 1].auto = true;
        IV.changed(P.bag);
        const big = G.VALUABLES.filter((x) => x.size[0] * x.size[1] === 1 && x.id !== v.id).sort((a, b) => b.value - a.value);
        // (a real chest of the area, set where the player stands; one made up when the area has none)
        let it = window.__ch || G.world.interactables.find((i) => i.type === 'chest' && !i.trap && !i.locked);
        if (!it) { it = { type: 'chest', tier: 1, icon: '💎', pos: P.pos.clone().add(G.U.V(0, 0.3, -2.5)), opened: true }; }
        it.opened = true; it.openAnim = 1;
        const c = IV.container(5, 4, '上等な宝箱', 'chest');
        c.items = [IV.make('valuable', big[0].id, 1), IV.make('valuable', big[1].id, 1), IV.make('item', G.ITEMS.find((i) => i.cat === 'heal').id, 1)];
        it.cont = c; window.__fch = it;
        P.pos.set(it.pos.x, it.pos.y - 0.5, it.pos.z + 2); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.3;
        window.__FC = { ids: [big[0].id, big[1].id], cheap: v.id, box0: HT.boxN(), bx0: __bd.box, sw0: G.Haul.swaps };
        G.game.spillChest(it);
        return { inv: G.InvUI.isOpen(), pending: G.Haul.pending(), left: c.items.length };`);
      check(!FC.inv && FC.pending > 0 && FC.left === 0, 'a chest into a full bag: its things all spring out, no screen');
      await settled(); await sleep(1500);
      const FO = await ev(`
        const it = __fch, P = G.player, b = G.Haul.boxes.find((x) => x.mine), inBox = b ? b.cont.items.map((o) => o.id) : [];
        return { inv: G.InvUI.isOpen(), pending: G.Haul.pending(), n: it.cont ? it.cont.items.length : -1, box: HT.boxN() - __FC.box0, beads: __bd.box - __FC.bx0, swaps: G.Haul.swaps - __FC.sw0,
          dearIn: __FC.ids.filter((id) => P.bag.items.some((o) => o.id === id)).length, cheapOut: inBox.includes(__FC.cheap), pocket: P.spec.c1.items.length };`);
      console.log('     ', JSON.stringify(FO));
      check(!FO.inv && FO.pending === 0 && FO.n === 0, `no screen opens and nothing is left in the chest (${JSON.stringify(FO)})`);
      check(FO.swaps >= 1 && FO.dearIn === 1 && FO.cheapOut, 'what came in by itself and sells for less made room for the chest\'s dearest, as for the fallen\'s things');
      check(FO.box === 2 && FO.beads === 2, `what did not fit flew on to the box by the gates (${FO.box} in it, ${FO.beads} flew)`);
      check(FO.pocket > 0, 'the chest\'s consumable went to its pocket');
      await p.frames(6);
      check(await ev(`const ip = document.getElementById('interact-panel'); return !(ip && !ip.classList.contains('hidden') && /中身/.test(ip.textContent));`), 'the emptied chest offers nothing more');
    }
    const errs = p.errs || [];
    check(!errs.length, 'no errors on the page ' + errs.slice(0, 2).join(' | ').slice(0, 300));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { try { ch.close(); } catch (e) { /* */ } try { srv.close(); } catch (e) { /* */ } }
  console.log(fails.length ? `\nFAILED ${fails.length}` : '\nALL PASSED');
  process.exit(fails.length ? 1 : 0);
})();
