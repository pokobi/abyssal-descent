'use strict';
// What the fallen carry (haul.js) and the quick way between areas:
//  - a foe that falls leaves its things owed, not in the bag; the clear brings them all in (flying, then in the bag or the pockets);
//  - a foe that falls after the clear is paid at once; bodies past the 24 kept never lose what they carried;
//  - what does not fit waits in one box by the gates (its count and colour over it); one press opens it, and its things can go to the bag;
//  - a chest, a body-free area: a chest opens on one press; the boon choice comes half a second after the clear;
//    an area left without a clear (a soul lantern, the next area) pays nothing of what was owed;
//  - the tidy-up packs guns too, the biggest first, and never gives up the whole arrangement for one thing that would not fit.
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
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(600);
    const ev = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    // (a PC page pauses at once headless, with no pointer lock to be had: kept running here)
    await p.eval("setInterval(() => { if (G.game.state === 'paused') { G.ui.clearScreen(); G.game.state = 'playing'; } }, 30); G.game.state = 'playing'; 1");
    await p.eval(`window.HT = {
      bagN: () => G.player.bag.items.reduce((n, o) => n + (o.n || 1), 0) + ['g', 'c1', 'c2'].reduce((n, k) => n + G.player.spec[k].items.reduce((m, o) => m + o.n, 0), 0) + Object.values(G.player.parts || {}).reduce((a, b) => a + b, 0),
      foes: () => G.enemies.list.filter((e) => e.alive && !e.boss && !e.custom && !e.ally),
      kill: (e) => { e.hp = 0; G.combat.killEnemy(e, { src: 'bullet' }, 0); },
      spawn: (n) => { const d = G.ENEMIES.find((x) => !x.boss && x.hp >= 60 && x.hp < 200 && !x.flyer) || G.ENEMIES[0]; const out = []; for (let i = 0; i < n; i++) { const e = G.game.spawnEnemy({ def: d, near: true }); if (e) out.push(e); } return out; },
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

    // ---- a foe that falls: owed, not in the bag
    const A = await ev(`
      const P = G.player; P.bag.items = []; for (const k of ['g', 'c1', 'c2']) P.spec[k].items = []; P.parts = {}; G.Inv.changed(P.bag);
      HT.spawn(6); const fs = HT.foes(); const keep = fs.pop(); fs.forEach(HT.kill);
      return { killed: fs.length, owed: G.Haul.owed.length, bag: HT.bagN(), cleared: G.game.areaCleared, corpseOpen: typeof G.Inv.corpses[0]?.cont };`);
    console.log('     ', JSON.stringify(A));
    check(A.owed > 0 && A.bag === 0 && !A.cleared, `the fallen leave their things owed, the bag untouched (${A.owed} owed from ${A.killed})`);
    check(A.corpseOpen === 'undefined', 'a body holds nothing to search');
    // the bodies kept are recycled: nothing owed is lost with them
    const B = await ev(`const n0 = G.Haul.owed.length; for (let k = 0; k < 4; k++) HT.spawn(8).forEach(HT.kill); return { n0, n1: G.Haul.owed.length, bodies: G.Inv.corpses.length, cleared: G.game.areaCleared };`);
    check(B.n1 > B.n0 && B.bodies <= 24, `bodies past 24 go, what they carried stays owed (${B.n0} -> ${B.n1}, ${B.bodies} bodies)`);
    // ---- the clear: everything comes in
    const owedN = await p.eval('G.Haul.owed.length');
    // (every bead let go, to you or to a box)
    await p.eval("window.__bd = { me: 0, box: 0, landed: 0 }; (() => { const sp = G.combat.spawnPickup; G.combat.spawnPickup = function (k, pos, v, o) { const r = sp.apply(this, arguments); if (k === 'loot') { if (o && o.to) __bd.box++; else __bd.me++; const l = r.land; r.land = () => { __bd.landed++; if (l) l(); }; } return r; }; })(); 1");
    await p.eval('(() => { const ob = G.game.offerBuffs; G.game.offerBuffs = function () { window.__tb = window.__tb || performance.now(); return ob.apply(this, arguments); }; })(); HT.foes().forEach(HT.kill); window.__t0 = performance.now(); if (!G.game.areaCleared) G.game.clearArea(); 1');
    await sleep(550); // (no picture here: taking one holds the page up, and the boon choice's timing is measured)
    const C = await ev(`return { owed: G.Haul.owed.length, bag: HT.bagN(), lines: document.querySelectorAll('#loot-feed div').length, boxes: G.Haul.boxes.length };`);
    console.log('     ', JSON.stringify(C));
    check(C.owed === 0 && C.bag > 0, `the clear brings what was owed in (${owedN} owed, ${C.bag} carried now)`);
    await p.until("document.querySelectorAll('#loot-feed div').length > 0", 6000).catch(() => {});
    const L = await ev(`return { n: document.querySelectorAll('#loot-feed div').length };`);
    check(L.n > 0 && L.n <= 10, `the things are named at the side, ten lines at most (${L.n})`);
    await sleep(3000);
    const BD = await ev(`return { bd: __bd, beads: G.Haul.beads, left: G.combat.pickups.filter((q) => q.kind === 'loot').length };`);
    console.log('      beads', JSON.stringify(BD));
    check(BD.bd.me === BD.beads.me && BD.bd.box === BD.beads.box && BD.bd.me > 0, 'one bead a thing: as many fly in as came in (and to the box, as went there)');
    check(BD.left === 0 && BD.bd.landed === BD.bd.me + BD.bd.box, 'every bead got where it was going');
    // the boon choice: half a second, not 1.6
    await p.until('!!window.__tb', 4000).catch(() => {});
    const dt = await p.eval('(window.__tb || performance.now()) - __t0');
    check(dt < 1500, `the boon choice comes soon after the clear (${Math.round(dt)} ms)`);
    await p.eval("G.ui.clearScreen(); G.game.rewardPending = null; G.game.state = 'playing'; 1");
    // ---- after the clear: a foe that falls is paid at once
    const D = await ev(`
      G.game.clearSweep = false; const e = G.game.spawnEnemy({ def: G.ENEMIES.find((d) => !d.boss && d.hp < 200), near: true });
      window.__e = e; return { e: !!e };`);
    await p.frames(3);
    await p.eval('window.__b0 = HT.bagN(); if (__e) HT.kill(__e); 1');
    await sleep(900);
    const D2 = await ev(`return { owed: G.Haul.owed.length, bag: HT.bagN(), b0: __b0 };`);
    check(!D.e || (D2.owed === 0 && D2.bag >= D2.b0), `a foe that falls after the clear is paid at once (${JSON.stringify(D2)})`);

    // ---- a full bag: the rest waits in a box by the gates
    const F = await ev(`
      const P = G.player, IV = G.Inv, v = G.VALUABLES.find((x) => x.size[0] === 1 && x.size[1] === 1) || G.VALUABLES[0];
      P.bag.items = []; for (let y = 0; y < P.bag.rows; y++) for (let x = 0; x < P.bag.cols; x++) P.bag.items.push(Object.assign(IV.make('valuable', v.id, 1), { x, y }));
      for (const k of ['g', 'c1', 'c2']) P.spec[k].items = [];
      IV.changed(P.bag);
      const before = P.bag.items.length, at = P.pos.clone().setY(P.pos.y + 1), b0 = G.Haul.boxes.find((x) => x.mine), inBox0 = b0 ? b0.cont.items.length : 0;
      const list = [IV.makeArmor(G.ARMOR.find((a) => a.rarity === 'epic').id), IV.make('valuable', G.VALUABLES.find((x) => x.rarity === 'legendary' || x.rarity === 'epic').id, 1), IV.make('item', G.ITEMS.find((i) => i.cat === 'heal').id, 2)];
      P.armLock = { head: true, chest: true, legs: true, hands: true, feet: true };
      const bx0 = __bd.box; G.Haul.owed = list.map((it) => ({ it, at })); G.Haul.pay(); G.Haul.tick(1.5);
      const b = G.Haul.boxes.find((x) => x.mine);
      return { boxBeads: __bd.box - bx0, before, after: P.bag.items.length, box: !!b, inBox: b ? b.cont.items.length - inBox0 : 0, pocket: P.spec.c1.items.length + P.spec.c2.items.length, pos: b ? [b.pos.x, b.pos.z] : null, exit: G.world.exit ? [G.world.exit.x, G.world.exit.z] : null };`);
    console.log('     ', JSON.stringify(F));
    check(F.after === F.before, 'nothing in a full bag is pushed out');
    check(F.pocket > 0, 'a consumable goes to its pocket first');
    check(F.box && F.inBox === 2, `what did not fit waits in one box (${F.inBox})`);
    check(F.boxBeads === 2, `the beads of what went to the box fly to the box (${F.boxBeads})`);
    check(F.pos && F.exit && Math.hypot(F.pos[0] - F.exit[0], F.pos[1] - F.exit[1]) < 22, 'the box stands by the gates');
    // look at it, open it with one press
    await p.eval(`(() => { const P = G.player, b = G.Haul.boxes[0]; P.pos.set(b.pos.x, b.pos.y - 0.5, b.pos.z + 2.4); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.35; })(); 1`);
    await sleep(700);
    if (OUT) await p.shot(path.join(OUT, 'haul_box.png'));
    const keyE = await p.eval("(G.BIND.interact && G.BIND.interact[0]) || 'KeyE'");
    await p.eval(`G.input.pressed['${keyE}'] = true; 1`);
    await p.frames(3);
    const O = await ev(`return { open: G.InvUI.isOpen(), cont: G.Inv.openCont && G.Inv.openCont.name };`);
    check(O.open && O.cont === '残りの品', `one press opens the box (${JSON.stringify(O)})`);
    await sleep(500);
    if (OUT) await p.shot(path.join(OUT, 'haul_box_open.png'));
    // swap: one thing out of the bag, the box's armour in
    const W = await ev(`
      const P = G.player, IV = G.Inv, b = G.Haul.boxes[0], it = b.cont.items.find((o) => o.type === 'valuable');
      for (let i = 0; i < 4; i++) IV.remove(P.bag, P.bag.items[0]);
      IV.remove(b.cont, it); const left = IV.put(P.bag, it);
      return { left, has: P.bag.items.includes(it) };`);
    check(W.left === 0 && W.has, 'a thing from the box goes into the bag');
    await p.eval('G.InvUI.close(); 1');
    // ---- a picture of the beads on their way in (things of every rarity, from a few steps ahead)
    if (OUT) {
      fs.mkdirSync(OUT, { recursive: true });
      await ev(`const P = G.player, IV = G.Inv; P.bag.items = []; IV.changed(P.bag); P.pos.z += 7; P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.05;
        const fw = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), at = P.pos.clone().addScaledVector(fw, 5).setY(P.pos.y + 1);
        const list = []; for (const r of ['common', 'uncommon', 'rare', 'epic', 'legendary']) for (const v of G.VALUABLES.filter((x) => x.rarity === r).slice(0, 3)) list.push(IV.make('valuable', v.id, 1));
        G.Haul.owed = list.map((it) => ({ it, at })); G.Haul.pay(); return 1;`);
      await sleep(650);
      await p.shot(path.join(OUT, 'haul_beads.png'));
      await sleep(3000);
    }
    // ---- leaving: the next area pays nothing owed and takes the box away
    const N = await ev(`G.Haul.owed = [{ it: G.Inv.make('item', G.ITEMS.find((i) => i.cat === 'heal').id, 1), at: G.player.pos.clone() }]; G.Haul.newArea(); return { owed: G.Haul.owed.length, boxes: G.Haul.boxes.length };`);
    check(N.owed === 0 && N.boxes === 0, 'a new area starts with nothing owed and no box');
    // ---- a chest: one press opens it
    await p.eval(`(() => { G.game.enterArea(2, 'combat'); })(); 1`);
    await p.until("G.game.area === 2 && !G.game.transitioning && !G.game._warming", 30000);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
    await sleep(500);
    const ok = await p.eval(`(() => { const it = G.world.interactables.find((i) => i.type === 'chest' && !i.trap), P = G.player; if (!it) return 'none'; P.pos.set(it.pos.x, it.pos.y - 0.5, it.pos.z + 2); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = -0.3; window.__ch = it; return 'ok'; })()`);
    if (ok === 'ok') {
      await p.frames(3);
      await p.eval(`G.input.pressed['${keyE}'] = true; 1`);
      await p.frames(3);
      check(await p.eval('!!__ch.opened && !G.game.search'), 'a chest opens on one press, with nothing to hold');
      await p.eval('G.InvUI.close(); 1');
    } else console.log('      (no chest to open in this area)');
    const errs = p.errs || [];
    check(!errs.length, 'no errors on the page ' + errs.slice(0, 2).join(' | ').slice(0, 300));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { try { ch.close(); } catch (e) { /* */ } try { srv.close(); } catch (e) { /* */ } }
  console.log(fails.length ? `\nFAILED ${fails.length}` : '\nALL PASSED');
  process.exit(fails.length ? 1 : 0);
})();
