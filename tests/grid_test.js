'use strict';
// Shapes in the grid (inventory.js IV.cellsOf / c.mask, hades_design.md 5.1 - 5.3):
//  - a box-shaped thing fits, turns and is packed as it always was; an odd-shaped relic takes only its own cells (another thing may lie
//    in its notch), turns a quarter clockwise, and is put in by itself (picked up, the tidy-up, carried in) turned where it fits better;
//  - each class has its bag's shape (cells, the throwables' pocket of the 擲弾兵); nothing is put where the bag has no cell;
//  - the tidy-up packs the biggest first, and one thing without room leaves the rest put in;
//  - a run saved with another bag (an older save, another shape): what has no room waits in P.over, is kept with the save, and goes to
//    the box by the gates once in the area - nothing is lost;
//  - the screen: a relic is cut to its cells, a press on its notch falls through to the grid, held it turns with R, a bag's missing
//    cells are drawn dark; the odd relics are rolled (about 15 % of valuables) and look right in the icon, on the floor and in a box.
//   COOP_PORT=9850 node tests/grid_test.js        (OUT=dir for the pictures)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9850;
const OUT = process.env.OUT || '';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const shot = async (p, name) => { if (OUT) { await sleep(250); await p.shot(path.join(OUT, name + '.png')); } };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.save.data.noPick = {}; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    // (the foes stand still and do no harm. Not taken away: wave after wave of them gone, the area is cleared, and its boon comes up over a screen looked at)
    await p.eval("G.game.dev = { god: true, freeze: true, speed: 1 }; setInterval(() => { if (G.game.state === 'paused') { G.ui.clearScreen(); G.game.state = 'playing'; } G.player.hp = G.player.stats.maxHp; }, 30); G.game.state = 'playing'; 1");
    const ev = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));

    // ---- the plain box: as before
    const A = await ev(`
      const IV = G.Inv, c = IV.container(6, 3, 't', 'box'), gun = IV.make('gun', G.WEAPONS.find((w) => IV.gunSize(w)[0] === 4).id, 1), ch = IV.make('armor', G.ARMOR.find((a) => a.slot === 'chest').id, 1);
      IV.put(c, gun); IV.put(c, ch);
      const r = { gun: [gun.x, gun.y, gun.rot], ch: [ch.x, ch.y, ch.rot], f1: IV.fits(c, 2, 2, 0, 1), f2: IV.fits(c, 2, 2, 3, 1), cells: IV.cellsOf(ch, true).length, sz: IV.size(Object.assign({}, ch, { rot: true })) };
      return r;`);
    check(A.gun.join() === '0,0,0' && A.ch.join() === '4,0,0', 'box-shaped things go where they always went (gun at the top left, the chest beside it)');
    check(A.f1 === true && A.f2 === false && A.cells === 6 && A.sz.join() === '3,2', 'a box turned is h x w; fits sees what lies there');

    // ---- an odd shape: only its cells
    const B = await ev(`
      const IV = G.Inv, c = IV.container(4, 4, 't', 'box'), keys = IV.make('valuable', 'r_keys', 1), one = IV.make('valuable', 'v_ring', 1);
      IV.put(c, keys);
      const notch = IV.fitsAt(c, one, 1, 1, false), onIt = IV.fitsAt(c, one, 1, 0, false);
      const rot = IV.cellsOf(keys, true).map((q) => q.join(':')).sort().join(' ');
      const jaw = IV.make('valuable', 'r_jaw', 1), crown = IV.make('valuable', 'r_crown', 1);
      const big = IV.container(3, 3, 'b', 'box'); IV.put(big, crown);
      return { at: [keys.x, keys.y], notch, onIt, rot, crownIn: big.items.length, holeFree: IV.fitsAt(big, one, 1, 1, false), under: IV.under(big, one, 1, 1, false).length, jawN: IV.cellN(jaw),
        val: G.VALUABLE_BY_ID.r_crown.value, odd: G.VALUABLES.filter((v) => v.shape).length, plain: G.VALUABLES.filter((v) => !v.shape).length };`);
    check(B.at.join() === '0,0' && B.notch && !B.onIt, 'an L-shaped relic takes only its cells: its notch is free for another thing');
    check(B.rot === '0:0 1:0 1:1', 'turned, a shape goes a quarter clockwise');
    check(B.crownIn === 1 && B.holeFree && B.under === 0, 'the ring crown leaves its hole free (a ring goes in its middle)');
    check(B.odd === 12 && B.plain === 20 && B.jawN === 5 && B.val === 9120, 'twelve odd relics beside the twenty plain valuables, worth their cells x rate x mark-up');

    // ---- each class's bag
    const C = await ev(`
      const IV = G.Inv, P = G.player, out = {};
      for (const cl of G.Classes.LIST) { const c = IV.makeBag(cl.id); out[cl.id] = [IV.cellsIn(c), c.cols, c.rows, IV.bagShape(cl.id).g || 4]; }
      const was = P.cls; P.cls = 'grenadier'; IV.setupPlayer(P); out.gPocket = P.spec.g.cols; P.cls = was; IV.setupPlayer(P);
      return out;`);
    check(C.soldier.join() === '84,14,6,4' && C.blade.join() === '84,15,7,4' && C.heavy[0] === 90 && C.sniper[0] === 85 && C.assault[0] === 84 && C.mage[0] === 84 && C.grenadier[0] === 84 && C.priest.join() === '84,14,6,4', 'class bags: 兵士 14x6, the others as chosen (heavy 90, sniper 85, the rest 84)');
    check(C.gPocket === 5, 'the 擲弾兵 has five cells for throwables');
    const D = await ev(`
      const IV = G.Inv, c = IV.makeBag('heavy'), gun = IV.make('gun', G.WEAPONS.find((w) => IV.gunSize(w)[0] === 4).id, 1);
      const wall = IV.fitsAt(c, gun, 2, 0, false), sp = IV.findSpot(c, gun);
      const m = IV.makeBag('mage'), mid = IV.fits(m, 1, 1, 3, 3);
      return { wall, sp, mid };`);
    check(!D.wall && D.sp && D.sp.x === 0 && !D.mid, 'nothing goes where a bag has no cell (the heavy\'s partition, the mage\'s gap)');

    // ---- auto: biggest first, turned where it fits better, one without room leaves the rest in
    const E = await ev(`
      const IV = G.Inv, c = IV.makeBag('blade');
      const list = []; for (const id of ['r_altar', 'r_crown', 'r_grave', 'r_chain', 'r_jaw', 'r_sigil', 'r_hammer', 'r_axe', 'r_candle', 'r_keys', 'r_spine', 'r_shackle']) list.push(IV.make('valuable', id, 1));
      for (let i = 0; i < 12; i++) list.push(IV.make('valuable', 'v_ring', 1));
      let left = 0; for (const it of list) left += IV.put(c, it) ? 1 : 0;
      const clashOf = (c) => { let clash = false; const seen = new Set(); for (const it of c.items) for (const [dx, dy] of IV.cellsOf(it)) { const k = (it.x + dx) + ',' + (it.y + dy); if (seen.has(k) || !IV.open(c, it.x + dx, it.y + dy)) clash = true; seen.add(k); } return clash; };
      // brim-full: a tidy-up that cannot place everything changes nothing
      const before = c.items.length, at = c.items.map((o) => o.x + ',' + o.y + ',' + o.rot).join(' '), full = IV.sortContainer(c);
      const same = full || c.items.map((o) => o.x + ',' + o.y + ',' + o.rot).join(' ') === at;
      // with a little room: every relic and ring placed, the biggest first
      const c2 = IV.makeBag('blade'); for (const it of list.slice(0, 18)) IV.put(c2, IV.make('valuable', it.id, 1));
      const before2 = c2.items.length, ok = IV.sortContainer(c2);
      return { before, after: c.items.length, left, same, before2, after2: c2.items.length, ok, clash: clashOf(c) || clashOf(c2), rot: c2.items.some((o) => o.rot) };`);
    check(E.before > 10 && E.left > 0, `a full ring bag takes what it can (${E.before} in, ${E.left} without room)`);
    check(E.ok && E.same && E.after === E.before && E.after2 === E.before2 && !E.clash, 'the tidy-up keeps all of it, no two on one cell, none off the bag\'s cells; brim-full it leaves things as they lay ' + JSON.stringify(E));

    // ---- a save with another bag: nothing lost
    const F = await ev(`
      const IV = G.Inv, P = G.player; P.cls = 'soldier'; IV.setupPlayer(P);
      let n = 0; for (let i = 0; i < 40; i++) { if (IV.put(P.bag, IV.make('armor', G.ARMOR.find((a) => a.slot === 'chest').id, 1)) === 0) n++; }
      for (let i = 0; i < 30; i++) if (IV.put(P.bag, IV.make('valuable', 'v_ring', 1)) === 0) n++;
      const snap = JSON.parse(JSON.stringify(IV.snap(P)));
      P.cls = 'sniper'; IV.load(P, snap);
      const inBag = P.bag.items.length, over = P.over.length;
      const re = JSON.parse(JSON.stringify(IV.snap(P))); IV.load(P, re);
      return { n, inBag, over, kept: P.over.length };`);
    check(F.inBag + F.over === F.n && F.over > 0, `an old 14x6 bag loaded as the 狙撃手's: ${F.inBag} in, ${F.over} waiting, none lost`);
    check(F.kept === F.over, 'what waits is kept with the save');
    await p.until('G.player.over.length === 0', 8000).catch(() => {});
    const Fb = await ev(`const b = G.Haul.boxes.find((x) => x.mine); return { over: G.player.over.length, box: b ? b.cont.items.length : 0 };`);
    check(Fb.over === 0 && Fb.box === F.over, 'in the area it goes to the box by the gates');
    // (an old mid-run save of the plain bag, without the shapes: loads as it was for the soldier)
    const F2 = await ev(`
      const IV = G.Inv, P = G.player; P.cls = 'soldier';
      const old = { bag: [{ t: 'valuable', id: 'v_ring', n: 1, x: 13, y: 5, r: 0 }, { t: 'armor', id: G.ARMOR[0].id, n: 1, x: 0, y: 0, r: 1 }], spec: { g: [], c1: [], c2: [] }, equip: {} };
      IV.load(P, old); return P.bag.items.map((o) => [o.id, o.x, o.y, o.rot]);`);
    check(F2.length === 2 && F2[0][1] === 13 && F2[1][3] === 1, 'an older save loads where things lay');

    // ---- rolled: the odd ones turn up among valuables
    const R = await ev(`const IV = G.Inv; let odd = 0, all = 0; for (let i = 0; i < 40000; i++) { const it = IV.rollThing('valuable', 0, 1); all++; if (IV.shaped(it)) odd++; } return { share: odd / all };`);
    check(R.share > 0.08 && R.share < 0.16, `odd relics are about one valuable in eight to ten here (${(R.share * 100).toFixed(1)} %)`);

    // ---- the screen
    const open = async (cls) => {
      await p.eval(`(() => { const IV = G.Inv, P = G.player; if (G.InvUI.isOpen()) G.InvUI.close(); P.cls = '${cls}'; IV.setupPlayer(P); P.over = [];
        IV.give(P, 'armor', G.ARMOR.find((a) => a.slot === 'chest' && a.rarity === 'rare').id, 1); P.equip.chest = null;
        for (const id of ['r_crown', 'r_sigil', 'r_chain', 'r_keys', 'r_candle']) IV.put(P.bag, IV.make('valuable', id, 1));
        IV.put(P.bag, G.game.gunItem(G.weapons.make(G.WEAPONS.find((w) => IV.gunSize(w)[0] === 4 && w.rarity === 'epic').id)));
        for (const id of ['v_ring', 'v_chalice', 'v_scepter']) IV.put(P.bag, IV.make('valuable', id, 1));
        IV.put(P.bag, IV.make('item', G.ITEMS.find((i) => i.cat === 'heal').id, 3));
        G.game.state = 'playing'; G.InvUI.open(null); return 1; })()`);
      await sleep(500);
    };
    for (const cl of ['soldier', 'assault', 'sniper', 'blade', 'heavy', 'mage', 'priest', 'para', 'engineer', 'rider', 'grenadier']) { await open(cl); await shot(p, 'inv_' + cl); }
    const S1 = await ev(`
      const el = document.querySelector('#inv-ui .iv-it.iv-shp[data-where="bag"]'), holes = document.querySelectorAll('#inv-ui .iv-grid[data-grid="bag"] .iv-hole').length;
      return { clip: !!el && /path\\(evenodd/.test(el.style.clipPath), art: !!el && !!el.querySelector('.iv-art path'), holes, g: document.querySelectorAll('#inv-ui .iv-spec[data-spec="g"] .iv-grid').length && document.querySelector('#inv-ui .iv-spec[data-spec="g"] .iv-grid').style.width };`);
    check(S1.clip && S1.art && S1.holes > 0, 'a relic is cut to its cells and drawn; the bag\'s missing cells are dark');
    // a press on the crown's hole falls through to the grid
    const hole = await ev(`
      const it = G.player.bag.items.find((o) => o.id === 'r_crown'), el = document.querySelector('#inv-ui .iv-it[data-where="bag"][data-uid="' + it.uid + '"]'), r = el.getBoundingClientRect(), cs = +el.closest('[data-grid]').dataset.cs;
      const at = document.elementFromPoint(r.left + cs * 1.5, r.top + cs * 1.5), on = document.elementFromPoint(r.left + cs * 0.5, r.top + cs * 0.5);
      return { hole: !at.closest('.iv-it') || at.closest('.iv-it') !== el, on: !!on.closest('.iv-it') && on.closest('.iv-it') === el, x: r.left + cs * 0.5, y: r.top + cs * 0.5, cs };`);
    check(hole.hole && hole.on, 'a press on a relic\'s empty cell is not on it; on its cells it is ' + JSON.stringify(hole));
    // held: turned with R, red where it does not fit, then let go back
    const mouse = (type, x, y) => p.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
    await mouse('mouseMoved', hole.x, hole.y); await mouse('mousePressed', hole.x, hole.y); await sleep(100);
    const tgt = await ev(`const g = document.querySelector('#inv-ui .iv-grid[data-grid="bag"]').getBoundingClientRect(); const IV = G.Inv, c = G.player.bag, it = c.items.find((o) => o.id === 'r_crown'), cs = g.width / c.cols;
      // a place over the bag's missing cells, nothing there to swap with
      let bx = 0, by = 0, hit = false; for (let y = 0; y <= c.rows - 3; y++) for (let x = 0; x <= c.cols - 3; x++) if (!hit && !IV.fitsAt(c, it, x, y, it.rot, it) && IV.cellsOf(it).some(([dx, dy]) => !IV.open(c, x + dx, y + dy)) && !IV.cellsOf(it).some(([dx, dy]) => c.items.some((o) => o !== it && IV.cellsOf(o).some(([ex, ey]) => o.x + ex === x + dx && o.y + ey === y + dy)))) { bx = x; by = y; hit = true; }
      return { x: g.left + g.width * 0.55, y: g.top + g.height * 0.45, x2: g.left + (bx + 0.5) * cs, y2: g.top + (by + 0.5) * cs, bx, by };`);
    await mouse('mouseMoved', tgt.x, tgt.y); await sleep(200);
    await shot(p, 'drag_relic');
    const held1 = await ev(`const g = document.querySelector('.iv-ghost'), hl = document.querySelector('#inv-ui .iv-hl'); return { ghost: !!g && /path/.test(g.style.clipPath), hl: !!hl, bad: !!hl && hl.classList.contains('bad') };`);
    await mouse('mouseMoved', tgt.x2, tgt.y2); await sleep(200);
    await shot(p, 'drag_relic_bad');
    const held2 = await ev(`const hl = document.querySelector('#inv-ui .iv-hl'); return { bad: !!hl && hl.classList.contains('bad') };`);
    await p.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyR', key: 'r', windowsVirtualKeyCode: 82 }); await p.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyR', key: 'r', windowsVirtualKeyCode: 82 });
    await mouse('mouseMoved', tgt.x, tgt.y); await sleep(200);
    await shot(p, 'drag_relic_turned');
    const held3 = await ev(`const g = document.querySelector('.iv-ghost'); return { turned: !!g && /rotate/.test(g.querySelector('.iv-art').getAttribute('style') || '') };`);
    await mouse('mouseReleased', tgt.x, tgt.y); await sleep(300);
    check(held1.ghost && held1.hl && held2.bad && held3.turned, 'held, a relic shows its own cells where it would go (red where it does not), and turns with R ' + JSON.stringify([held1, held2, held3]));
    const dropped = await ev(`const it = G.player.bag.items.find((o) => o.id === 'r_crown'); return { in: !!it, rot: !!(it && it.rot) };`);
    check(dropped.in, 'let go on the bag, it stays in the bag');
    // held, R turns it a quarter each time, four to come round: the picture of a plain thing too (a piece of armour, a gun)
    for (const kind of ['armor', 'gun', 'valuable']) {
      const at = await ev(`const IV = G.Inv, P = G.player; G.InvUI.close(); G.game.state = 'playing'; P.bag.items = []; const id = { armor: G.ARMOR.find((a) => a.slot === 'chest').id, gun: G.WEAPONS.find((w) => IV.gunSize(w)[0] === 3).id, valuable: 'r_keys' }['${kind}'];
        const it = IV.make('${kind}', id, 1); IV.put(P.bag, it); G.InvUI.open(null); const r = document.querySelector('#inv-ui .iv-it[data-uid="' + it.uid + '"]').getBoundingClientRect(); return { x: r.left + 12, y: r.top + 12, uid: it.uid };`);
      await mouse('mouseMoved', at.x, at.y); await mouse('mousePressed', at.x, at.y); await sleep(80); await mouse('mouseMoved', at.x + 9, at.y + 9); await sleep(80);
      const LOOK = `const g = document.querySelector('.iv-ghost'), i = g && g.querySelector('.ib-ic'), a = g && g.querySelector('.iv-art'), cv = g && g.querySelector('canvas.bv-gun'); return !g ? '' : cv ? cv.dataset.bv.split(',').pop() : ((a || i).getAttribute('style').match(/rotate\\((\\d+)deg/) || [0, '0'])[1];`;
      const looks = [await ev(LOOK)];
      for (let i = 0; i < 4; i++) { for (const type of ['keyDown', 'keyUp']) await p.send('Input.dispatchKeyEvent', { type, code: 'KeyR', key: 'r', windowsVirtualKeyCode: 82 }); await sleep(60); looks.push(await ev(LOOK)); if (i === 1) await shot(p, 'turned_twice_' + kind); }
      check(looks.join() === '0,90,180,270,0', `held, R turns it a quarter each time, all the way round (${kind}: ${looks})`);
      await p.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyR', key: 'r', windowsVirtualKeyCode: 82 }); await p.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyR', key: 'r', windowsVirtualKeyCode: 82 });
      await mouse('mouseReleased', at.x + 9, at.y + 9); await sleep(200);
      check(await ev(`const it = G.player.bag.items.find((o) => o.uid === ${at.uid}); return !!it && it.rot === 2 && G.Inv.de(G.Inv.ser(it)).rot === 2;`), `let go upside down it lies so, and is saved so (${kind})`);
    }
    await p.eval(`(() => { const IV = G.Inv, c = G.player.bag; G.InvUI.close(); G.game.state = 'playing'; c.items = []; for (const id of ['r_candle', 'r_chain']) IV.put(c, IV.make('valuable', id, 1)); return 1; })()`);
    // a picture: the candle and the chain turned a quarter, lying in the bag so
    await p.eval(`(() => { const IV = G.Inv, c = G.player.bag; for (const id of ['r_candle', 'r_chain']) { const it = c.items.find((o) => o.id === id); if (!it) continue;
      for (let y = 0; y < c.rows && !it.rot; y++) for (let x = 0; x < c.cols; x++) if (IV.fitsAt(c, it, x, y, 1, it)) { Object.assign(it, { x, y, rot: 1 }); break; } }
      IV.changed(c); G.InvUI.close(); G.game.state = 'playing'; G.InvUI.open(null); return 1; })()`);
    await sleep(400); await shot(p, 'relic_turned_in_bag');
    await p.eval('G.InvUI.close(); 1');

    // ---- the floor, the box by the gates, the pawn, the class screen
    await p.eval(`(() => { const IV = G.Inv, P = G.player, f = P.forward().setY(0).normalize(); for (const [i, id] of ['r_crown', 'r_chain', 'r_jaw', 'r_grave', 'r_keys'].entries()) IV.dropToGround(IV.make('valuable', id, 1), P.pos.clone().addScaledVector(f, 2.2).add(new THREE.Vector3((i - 2) * 0.7, 0.4, 0))); P.pitch = -0.6; return 1; })()`);
    await sleep(600); await shot(p, 'floor_relics');
    check(await p.eval(`G.Inv.ground.filter((g) => G.Inv.shaped(g.it)).length >= 5`), 'relics lie on the floor in their own look');
    await p.eval(`(() => { const IV = G.Inv, P = G.player; P.pitch = 0; G.Haul.haulIn([], true); const list = ['r_altar', 'r_sigil', 'r_shackle', 'r_spine', 'v_crown'].map((id) => ({ it: IV.make('valuable', id, 1), at: P.pos.clone(), box: true })); G.Haul.haulIn(list, true); return 1; })()`);
    await sleep(300);
    const box = await ev(`const b = G.Haul.boxes.find((x) => x.mine); if (b) { G.player.pos.set(b.pos.x + 1.5, b.pos.y, b.pos.z); G.game.state = 'playing'; G.InvUI.open(b.cont, b); } return !!b;`);
    await sleep(500); await shot(p, 'haul_box');
    check(box, 'relics go to the box by the gates and show in it');
    await p.eval('G.InvUI.close(); G.ui.clearScreen(); G.game.state = "playing"; G.Pawn.open(); 1'); await sleep(600); await shot(p, 'pawn');
    await p.eval('G.InvUI.close(); G.ui.clearScreen(); G.game.state = "playing"; 1');
    // (up as a screen of the game's: in play, the pointer the closing bag asks for - refused, headless - comes back as a pause a moment later,
    // and what puts the pause away above takes this screen with it)
    await p.eval("G.game.state = 'modal'; G.Classes.select(() => {}, () => {}); 1"); await sleep(800);
    for (const cl of ['grenadier', 'blade']) { await p.eval(`(() => { const b = document.querySelector('.nc-list .nu-row[data-i="${cl}"]'); b && b.click(); return 1; })()`); await sleep(500); await shot(p, 'class_' + cl); }
    await p.until(`!!document.querySelector('.nc-detail .nc-bag svg rect')`, 6000).catch(() => {}); // (a busy machine: the screen's detail may come after the fixed waits above)
    check(await p.eval(`!!document.querySelector('.nc-detail .nc-bag svg rect')`), 'the class screen shows the bag\'s shape ' + await p.eval("JSON.stringify({ state: G.game.state, screen: (document.querySelector('#screens > .screen > *') || {}).id || '', cleared: !!G.game.areaCleared, foes: G.enemies.list.filter((e) => e.alive).length })"));
    await p.eval('G.ui.clearScreen(); G.game.state = "playing"; 1');

    check(!p.errs.length, 'no errors on the page' + (p.errs.length ? ': ' + p.errs.slice(0, 3).join(' | ') : ''));
    await p.close();

    // ---- a phone held sideways
    const m = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`);
    await m.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false });
    await m.until("window.G && G.game && G.game.state === 'title' && window.__mobile", 90000);
    await m.booted();
    await m.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await m.until('!!G.game.run && !!G.world', 30000);
    await m.running();
    await m.eval("setInterval(() => { if (G.game.state === 'paused') { G.ui.clearScreen(); G.game.state = 'playing'; } }, 30); G.game.state = 'playing'; window.__mobile.layout(); 1");
    let mbOk = true;
    for (const cl of ['blade', 'assault', 'grenadier', 'heavy']) {
      await m.eval(`(() => { const IV = G.Inv, P = G.player; if (G.InvUI.isOpen()) G.InvUI.close(); P.cls = '${cl}'; IV.setupPlayer(P);
        for (const id of ['r_crown', 'r_sigil', 'r_chain', 'v_chalice', 'v_ring']) IV.put(P.bag, IV.make('valuable', id, 1));
        IV.put(P.bag, G.game.gunItem(G.weapons.make(G.WEAPONS.find((w) => IV.gunSize(w)[0] === 4).id))); G.game.state = 'playing'; G.InvUI.open(null); return 1; })()`);
      await sleep(600); await shot(m, 'mobile_' + cl);
      const mb = JSON.parse(await m.eval(`JSON.stringify((() => { const g = document.querySelector('#inv-ui .iv-grid[data-grid="bag"]'), r = g.getBoundingClientRect(); return { r: r.right, b: r.bottom, w: innerWidth, h: innerHeight, cs: +g.dataset.cs }; })())`));
      if (!(mb.r <= mb.w && mb.b <= mb.h && mb.cs >= 18)) { mbOk = false; console.log('  phone', cl, JSON.stringify(mb)); }
    }
    check(mbOk, 'on a phone every class bag fits the screen, its cells 18 px or more');
    check(!m.errs.length, 'no errors on the phone page' + (m.errs.length ? ': ' + m.errs.slice(0, 3).join(' | ') : ''));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL OK');
  process.exit(fails.length ? 1 : 0);
})();
