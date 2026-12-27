'use strict';
// The inventory screen (js/invui.js): what a hand does with it, through the browser's own mouse and keys. (How it is laid out on a PC in
// every class and window: bagview_test.js)
//  1. the tabs: 持ち物 / 能力値 / 加護 on Q and E (looting, E closes the box: Q alone goes round); each opening starts on 持ち物
//  2. the left side: nothing pointed at, the body stands there; a thing pointed at, its words take the body's place
//  3. the lock on worn armour: its icon is always there on a worn piece (off), a press turns it on and off; a re-rolled piece put on is
//     locked by itself; a bare place has no icon
//  4. Shift held with the button, drawn over things: each goes to the other side once; letting go ends it; no drag starts meanwhile
//  5. let go over the card (a place that takes nothing): the thing is thrown away; over a place that takes it but where it does not fit
//     (a pocket for its own kind only, a full box): nothing is thrown away
//  5b. E over a chest: all that fits is taken and the screen is closed; what is not to be picked up and what does not fit stay in it
//  6. an open right-click menu is not closed by a change in the bag (the screen waits for it)
//  7. closed: nothing of the screen takes a press (the root parked and cut off whole: a press anywhere on it reaches what is under)
//  8. the hall: let go out in the dark, nothing is thrown away (noDrop)
//  6b. (between 6 and 7) the right button held on a gun's box throws it away (a ring fills; on the ground); a short press opens its
//     menu; let go early, nothing; a fitted part keeps its own menu
// Lines: "ok   what" / "FAIL what". Run alone, muted, on its own port: COOP_PORT=9870 node tests/inventory_ui_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9975;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  let p;
  try {
    p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    await p.until("window.G && G.game && G.game.state === 'title'", 120000);
    await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 60000);
    await p.running();
    await sleep(600);
    // helpers in the page: a clean bag, things put in by hand, the middle of an element
    await p.eval(`(() => {
      window.__clean = () => { const P = G.player, IV = G.Inv; for (const k in P.equip) P.equip[k] = null; P.armLock = {}; P.bag.items = []; for (const k in P.spec) P.spec[k].items = []; IV.ground.length = 0; IV.changed(P.bag); P.recalc(); return 1; };
      window.__put = (c, type, id, n, x, y, extra) => { const it = G.Inv.make(type, id, n || 1, Object.assign({ x, y }, extra || {})); c.items.push(it); G.Inv.changed(c); return it; };
      window.__mid = (sel) => { const e = typeof sel === 'string' ? document.querySelector(sel) : sel; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
      window.__cell = (where, uid) => __mid('#inv-ui .iv-it[data-where="' + where + '"][data-uid="' + uid + '"]');
      window.__open = (c) => { if (G.InvUI.isOpen()) G.InvUI.close(); G.ui.clearScreen(); G.game.state = 'playing'; G.InvUI.open(c || null, c ? { pos: G.player.pos.clone() } : null); return 1; };
      window.__val = (i) => G.VALUABLES.filter((v) => v.size[0] === 1 && v.size[1] === 1)[i || 0].id;
      return 1; })()`);
    const mouse = (type, x, y, button, buttons, mods) => p.send('Input.dispatchMouseEvent', { type, x, y, button: button || 'none', buttons: buttons || 0, clickCount: type === 'mouseMoved' ? 0 : 1, modifiers: mods || 0 });
    const key = async (k, code, kc, type) => { if (type !== 'keyUp') await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: kc }); if (type !== 'keyDown') await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: kc }); };
    const dragTo = async (a, b, hold) => { await mouse('mouseMoved', a.x, a.y); await mouse('mousePressed', a.x, a.y, 'left', 1); for (let i = 1; i <= 10; i++) { await mouse('mouseMoved', a.x + (b.x - a.x) * i / 10, a.y + (b.y - a.y) * i / 10, 'left', 1); await sleep(16); } if (hold) return; await mouse('mouseReleased', b.x, b.y, 'left', 0); await p.frames(3); };

    // ---- 1. the tabs ----
    await p.eval('__clean(); __open(); 1'); await p.frames(3);
    const tabs = [await p.eval('G.InvUI.tab()')];
    for (const [k, c, kc] of [['e', 'KeyE', 69], ['e', 'KeyE', 69], ['e', 'KeyE', 69], ['q', 'KeyQ', 81]]) { await key(k, c, kc); await p.frames(2); tabs.push(await p.eval('G.InvUI.tab()')); }
    const shown = await p.eval("(() => { G.InvUI.setTab('stat'); const st = document.getElementById('iv-st'), sc = document.querySelector('#inv-ui .iv-screen'); return [getComputedStyle(st).display !== 'none' && st.textContent.length > 50, !sc || getComputedStyle(sc).visibility === 'hidden' || getComputedStyle(sc).display === 'none' || sc.getBoundingClientRect().width === 0 || +getComputedStyle(sc).opacity === 0].join(); })()");
    check(tabs.join() === 'inv,stat,boon,inv,boon', `1. E steps 持ち物 → 能力値 → 加護 → 持ち物, Q steps back (${tabs.join()})`);
    check(shown.startsWith('true'), `1. ... the 能力値 tab shows the status in the screen (${shown})`);
    await p.eval('G.InvUI.close(); __open(); 1'); await p.frames(2);
    check(await p.eval("G.InvUI.tab() === 'inv'"), '1. ... a new opening starts on 持ち物');
    await p.eval("(() => { const c = G.Inv.container(4, 3, 'test', 'chest'); window.__box = c; __open(c); return 1; })()"); await p.frames(2);
    const lt = [await p.eval('G.InvUI.tab()')]; await key('q', 'KeyQ', 81); await p.frames(2); lt.push(await p.eval('G.InvUI.tab()'));
    await key('e', 'KeyE', 69); await p.frames(2); lt.push(await p.eval('G.InvUI.isOpen()'));
    check(lt.join() === 'inv,stat,false', `1. looting: Q goes round (${lt[1]}), E closes the box (open after E: ${lt[2]})`);

    // ---- 2. the card ----
    await p.eval("(() => { __clean(); window.__a = __put(G.player.bag, 'valuable', __val(0), 1, 3, 2); __open(); return 1; })()"); await p.frames(3);
    const empty = await p.eval("[!document.querySelector('#inv-ui .iv-card .ivc-nm'), !!document.querySelector('#inv-ui .bv-fig')].join()");
    const ca = await p.eval("__cell('bag', __a.uid)"); await mouse('mouseMoved', ca.x, ca.y); await p.frames(3);
    const card = await p.eval("(() => { const c = document.querySelector('#inv-ui .iv-card'); const d = G.Inv.def(__a); return [c.textContent.includes(d.name), !!document.querySelector('#inv-ui .iv-it:is(.iv-sel, .ib-lit)[data-uid=\"' + __a.uid + '\"]')].join(); })()");
    check(empty === 'true,true', `2. nothing pointed at: no words, the body stands there (${empty})`);
    check(card === 'true,true', `2. pointed at: the card shows the thing, the cell marked chosen (${card})`);

    // ---- 3. the lock ----
    const lk = await p.eval(`(async () => { __clean(); const P = G.player, IV = G.Inv; const head = G.ARMOR.find((a) => a.slot === 'head').id, chest = G.ARMOR.find((a) => a.slot === 'chest').id;
      IV.equip(P, IV.make('armor', head, 1), null); __open(); await new Promise((r) => requestAnimationFrame(r));
      const q = () => document.querySelector('#inv-ui .iv-eq[data-eq="head"] .iv-lk'), o = [!!q(), !!(q() && q().classList.contains('on')), !!document.querySelector('#inv-ui .iv-eq[data-eq="chest"] .iv-lk')];
      return JSON.stringify(o); })()`);
    const lr = await p.eval("__mid('#inv-ui .iv-eq[data-eq=\"head\"] .iv-lk')");
    await mouse('mouseMoved', lr.x, lr.y); await mouse('mousePressed', lr.x, lr.y, 'left', 1); await mouse('mouseReleased', lr.x, lr.y, 'left', 0); await p.frames(3);
    const lk2 = await p.eval("[G.Inv.locked(G.player, 'head'), !!document.querySelector('#inv-ui .iv-eq[data-eq=\"head\"] .iv-lk.on')].join()");
    await mouse('mousePressed', lr.x, lr.y, 'left', 1); await mouse('mouseReleased', lr.x, lr.y, 'left', 0); await p.frames(3);
    const lk3 = await p.eval("[G.Inv.locked(G.player, 'head'), !!document.querySelector('#inv-ui .iv-eq[data-eq=\"head\"] .iv-lk.on')].join()");
    const lk4 = await p.eval("(() => { const P = G.player, IV = G.Inv; const it = IV.make('armor', G.ARMOR.find((a) => a.slot === 'chest').id, 1, { rr: 1 }); IV.equip(P, it, null); return IV.locked(P, 'chest'); })()");
    check(lk === '[true,false,false]', `3. a worn piece shows the lock, off; a bare place has none (${lk})`);
    check(lk2 === 'true,true' && lk3 === 'false,false', `3. a press on the icon locks (${lk2}), another unlocks (${lk3})`);
    check(lk4 === false, '3. a re-rolled piece put on is not locked by itself (the auto-lock is gone)');
    await p.eval('G.InvUI.close(); 1');

    // ---- 4. the sweep ----
    const sw = await p.eval(`(() => { __clean(); const P = G.player; window.__s = [0, 1, 2, 3].map((i) => __put(P.bag, 'valuable', __val(i % 2), 1, i, 0)); window.__box = G.Inv.container(8, 6, 'test', 'chest'); __open(__box); return 1; })()`);
    await p.frames(3);
    const s0 = await p.eval("__cell('bag', __s[0].uid)"), s3 = await p.eval("__cell('bag', __s[3].uid)");
    await key('Shift', 'ShiftLeft', 16, 'keyDown');
    await mouse('mouseMoved', s0.x, s0.y, 'none', 0, 8); await mouse('mousePressed', s0.x, s0.y, 'left', 1, 8);
    for (let i = 1; i <= 12; i++) { await mouse('mouseMoved', s0.x + (s3.x - s0.x) * i / 12, s0.y, 'left', 1, 8); await sleep(16); }
    const mid = await p.eval("JSON.stringify({ box: __box.items.length, ghost: !!document.querySelector('.iv-ghost'), shown: document.querySelectorAll('#inv-ui .iv-it[data-where=\"cont\"]').length })");
    // back over the same cells: nothing goes back
    for (let i = 12; i >= 0; i--) { await mouse('mouseMoved', s0.x + (s3.x - s0.x) * i / 12, s0.y, 'left', 1, 8); await sleep(10); }
    await mouse('mouseReleased', s0.x, s0.y, 'left', 0, 8); await key('Shift', 'ShiftLeft', 16, 'keyUp'); await p.frames(3);
    const sw2 = await p.eval("JSON.stringify({ box: __box.items.length, bag: G.player.bag.items.length, sweeping: G.InvUI.sweeping(), hand: __box.items.every((o) => !o.auto) })");
    const m1 = JSON.parse(mid), m2 = JSON.parse(sw2);
    check(m1.box === 4 && !m1.ghost, `4. Shift + button drawn over four things: all four went to the box, no drag began (${mid})`);
    check(m1.shown === 4, `4. ... and the box shows them while the sweep goes on (${m1.shown} drawn)`);
    check(m2.box === 4 && m2.bag === 0 && !m2.sweeping && m2.hand, `4. ... back over them: none went back; let go: the sweep is over; moved by hand (${sw2})`);

    // ---- 5. let go where nothing takes it / where it does not fit ----
    await p.eval("(() => { __clean(); window.__d = __put(G.player.bag, 'valuable', __val(0), 1, 0, 0); __open(); return 1; })()"); await p.frames(3);
    const d0 = await p.eval("__cell('bag', __d.uid)"), cardC = await p.eval("__mid('#inv-ui .iv-card')");
    await dragTo(d0, cardC, true);
    const cue = await p.eval("(() => { const g = document.querySelector('.iv-ghost'); return !!g && g.classList.contains('iv-out') && getComputedStyle(g.querySelector('.iv-binl')).display !== 'none'; })()");
    await mouse('mouseReleased', cardC.x, cardC.y, 'left', 0); await p.frames(3);
    const gone = await p.eval("JSON.stringify({ bag: G.player.bag.items.includes(__d), ground: G.Inv.ground.some((g) => g.it === __d) })");
    check(cue, '5. held over the card: the held thing says 捨てる');
    check(gone === '{"bag":false,"ground":true}', `5. let go over the card: thrown away, on the ground (${gone})`);
    // a pocket takes only its own kind: a valuable let go over it stays in the bag
    await p.eval("(() => { __clean(); window.__d = __put(G.player.bag, 'valuable', __val(0), 1, 0, 0); __open(); return 1; })()"); await p.frames(3);
    const d1 = await p.eval("__cell('bag', __d.uid)"), pk = await p.eval("__mid('#inv-ui .iv-spec[data-spec=\"c1\"] .iv-grid') || __mid('#inv-ui .iv-spec[data-spec=\"c1\"]')");
    await dragTo(d1, pk, true);
    const cue2 = await p.eval("(() => { const g = document.querySelector('.iv-ghost'); return !!g && g.classList.contains('iv-out'); })()");
    await mouse('mouseReleased', pk.x, pk.y, 'left', 0); await p.frames(3);
    const kept = await p.eval("JSON.stringify({ bag: G.player.bag.items.includes(__d), ground: G.Inv.ground.length })");
    check(!cue2 && kept === '{"bag":true,"ground":0}', `5. let go over a pocket that does not take it: kept in the bag, no 捨てる shown (${cue2} ${kept})`);
    // a full box: a thing let go over it stays (bigger than the box, so no swap with what is there either)
    await p.eval(`(() => { __clean(); const big = G.VALUABLES.find((v) => v.size[0] * v.size[1] >= 2).id; window.__d = __put(G.player.bag, 'valuable', big, 1, 0, 0); const c = G.Inv.container(2, 1, 'full', 'chest'); __put(c, 'valuable', __val(1), 1, 0, 0); __put(c, 'valuable', __val(1), 1, 1, 0); window.__box = c; __open(c); return 1; })()`);
    await p.frames(3);
    const d2 = await p.eval("__cell('bag', __d.uid)"), bx = await p.eval("__mid('#inv-ui .iv-contbody .iv-grid')");
    await dragTo(d2, bx);
    const kept2 = await p.eval("JSON.stringify({ bag: G.player.bag.items.includes(__d), box: __box.items.length, ground: G.Inv.ground.length })");
    const where2 = kept2 === '{"bag":true,"box":2,"ground":0}' ? '' : await p.eval("JSON.stringify({ spec: Object.keys(G.player.spec).filter((k) => G.player.spec[k].items.includes(__d)), boxHas: __box.items.includes(__d), drag: !!document.querySelector('.iv-ghost'), d2: " + JSON.stringify(d2) + ", bx: " + JSON.stringify(bx) + " })");
    check(kept2 === '{"bag":true,"box":2,"ground":0}', `5. let go over a full box: kept in the bag (${kept2} ${where2})`);

    // ---- 5b. E over a chest ----
    const take = async (fill) => { await p.eval(`(() => { __clean(); const c = G.Inv.container(4, 3, 'chest', 'chest'); window.__box = c; ${fill} __open(c); return 1; })()`); await p.frames(3); await key('e', 'KeyE', 69); await p.frames(3); return p.eval("[G.InvUI.isOpen(), __box.items.length, G.player.bag.items.length].join()"); };
    const ea = await take("__put(c, 'valuable', __val(0), 1, 0, 0); __put(c, 'valuable', __val(1), 1, 1, 0);");
    check(ea === 'false,0,2', `5b. E over a chest: everything taken, the screen closed (open, in it, in the bag: ${ea})`);
    await p.eval("G.Inv.setNoPick('valuable', __val(1), true); 1");
    const eb = await take("__put(c, 'valuable', __val(0), 1, 0, 0); __put(c, 'valuable', __val(1), 1, 1, 0);");
    await p.eval("G.Inv.setNoPick('valuable', __val(1), false); 1");
    check(eb === 'false,1,1', `5b. ... what is not to be picked up stays in it (${eb})`);
    const ec = await take("const B = G.player.bag; for (let y = 0; y < B.rows; y++) for (let x = 0; x < B.cols; x++) if (G.Inv.open(B, x, y) && x + y > 0) __put(B, 'valuable', __val(0), 1, x, y); window.__n = B.items.length; __put(c, 'valuable', __val(1), 1, 0, 0); __put(c, 'valuable', __val(1), 1, 1, 0);");
    const ed = await p.eval('__box.items.length + G.player.bag.items.length - __n');
    check(/^false,[12],/.test(ec) && ed === 2, `5b. ... what there is no room for stays in it, nothing lost (${ec}; the two of the chest: ${ed})`);

    // ---- 6. a menu stays open through a change in the bag ----
    await p.eval("(() => { __clean(); window.__m = __put(G.player.bag, 'valuable', __val(0), 1, 0, 0); __put(G.player.bag, 'valuable', __val(1), 1, 5, 5); __open(); return 1; })()"); await p.frames(3);
    const mc = await p.eval("__cell('bag', __m.uid)");
    await mouse('mouseMoved', mc.x, mc.y); await mouse('mousePressed', mc.x, mc.y, 'right', 2); await mouse('mouseReleased', mc.x, mc.y, 'right', 0); await p.frames(2);
    const menu0 = await p.eval("!!document.querySelector('.iv-menu')");
    await p.eval("(() => { const P = G.player; P.bag.items.pop(); G.Inv.changed(P.bag); return 1; })()"); await p.frames(4);
    const menu1 = await p.eval("!!document.querySelector('.iv-menu')");
    await key('Escape', 'Escape', 27); await p.frames(2);
    check(menu0 && menu1, `6. a right-click menu stays open when the bag changes under it (${menu0}/${menu1})`);

    // ---- 6b. the right button held on a gun's box: thrown away (on the ground); a short press its menu; let go early, nothing ----
    // (pressed on an empty socket - those open when the box is pointed at - and once on the header; a fitted part keeps its own menu)
    const guns = async () => { await p.eval(`(() => { __clean(); const P = G.player; if (G.InvUI.isOpen()) G.InvUI.close();
      while (P.weapons.length < 2) G.game.giveWeapon(G.WEAPONS.find((d) => d.id[0] === 'a' && !P.weapons.some((w) => w.id === d.id)).id);
      const w = G.weapons.gunSlots()[1]; for (const k in w.atts) delete w.atts[k];
      const o = G.ATTACHMENTS.find((a) => a.slot === 'optic' && G.attOk(a, w)); if (o) w.atts.optic = o.id; w.ver++;
      __open(); return 1; })()`); await p.frames(4); };
    const hold = async (sel, ms) => {
      const over = await p.eval("__mid('#inv-ui .iv-wbox[data-wslot=\"1\"] .iv-wh')"); await mouse('mouseMoved', over.x, over.y); await p.frames(2); await sleep(250);
      const at = await p.eval(`__mid('#inv-ui .iv-wbox[data-wslot="1"] ${sel}')`); if (!at) return null;
      const id = await p.eval('G.weapons.gunSlots()[1].id');
      await mouse('mouseMoved', at.x, at.y); await mouse('mousePressed', at.x, at.y, 'right', 2);
      const t0 = Date.now(); let ring = false, gone = false;
      while (Date.now() - t0 < ms) { await sleep(50); if (await p.eval("!!document.getElementById('iv-dropring')")) ring = true; if (!gone && !(await p.eval(`G.player.weapons.some((w) => w.id === '${id}')`))) gone = true; }
      await mouse('mouseReleased', at.x, at.y, 'right', 0); await p.frames(3);
      return { ring, gone: !(await p.eval(`G.player.weapons.some((w) => w.id === '${id}')`)), ground: await p.eval(`G.Inv.ground.some((g) => g.it.type === 'gun' && g.it.id === '${id}')`), menu: await p.eval("!!document.querySelector('.iv-menu')"), left: await p.eval("!!document.getElementById('iv-dropring')") };
    };
    const shut = async () => { await key('Escape', 'Escape', 27); await p.frames(2); };
    await guns();
    const hq = await hold('.iv-wh', 0); await shut();
    check(hq && !hq.gone && hq.menu && !hq.ground, `6b. a short right click on a gun: its menu, the gun kept (${JSON.stringify(hq)})`);
    await guns();
    const hm = await hold('.iv-as:not(.on):not(.iv-none):not(.iv-lock)', 450);
    check(hm && hm.ring && !hm.gone && !hm.menu && !hm.ground && !hm.left, `6b. held 0.45 s and let go: the ring shown, then nothing (${JSON.stringify(hm)})`);
    await guns();
    const hl = await hold('.iv-as:not(.on):not(.iv-none):not(.iv-lock)', 1300);
    check(hl && hl.ring && hl.gone && hl.ground && !hl.menu && !hl.left, `6b. held on an empty socket: the ring fills, the gun thrown away onto the ground (${JSON.stringify(hl)})`);
    await guns();
    const hh = await hold('.iv-wh', 1300);
    check(hh && hh.gone && hh.ground, `6b. held on its header: thrown away too (${JSON.stringify(hh)})`);
    await guns();
    // (a part on the gun is thrown away by itself, the gun kept: a short click its menu, held its ring)
    const parts = "JSON.stringify([Object.values(G.weapons.gunSlots()[1].atts || {}).filter(Boolean).length, G.Inv.ground.filter((g) => g.it.type === 'att').length])";
    const ht = await hold('.iv-as.on', 0); await shut();
    check(ht && !ht.gone && !ht.ground && ht.menu, `6b. a short right click on a fitted part: its menu, the gun kept (${JSON.stringify(ht)})`);
    await guns(); const at0 = JSON.parse(await p.eval(parts));
    const hp = await hold('.iv-as.on', 1300), at1 = JSON.parse(await p.eval(parts));
    check(hp && hp.ring && !hp.gone && !hp.ground && !hp.menu && !hp.left && at1[0] === at0[0] - 1 && at1[1] === at0[1] + 1, `6b. held on a fitted part: the part thrown away onto the ground, the gun kept (${JSON.stringify(hp)}, on it / on the ground ${at0} → ${at1})`);
    await p.eval('__clean(); 1');

    // ---- 6c. a box taller than the screen (the one by the gates grows without a top): it scrolls, and every hand on it meets the cell under it ----
    await p.eval(`(() => { __clean(); const c = G.Inv.container(8, 40, 'tall', 'box'); window.__tall = c; for (let y = 0; y < 40; y += 3) __put(c, 'valuable', __val(0), 1, 0, y); window.__low = __put(c, 'valuable', __val(1), 1, 7, 39); window.__d = __put(G.player.bag, 'valuable', __val(0), 1, 0, 0); __open(c); return 1; })()`); await p.frames(3);
    const T0 = JSON.parse(await p.eval(`JSON.stringify((() => { const f = document.querySelector('#inv-ui .iv-contbody'), r = f.getBoundingClientRect(), l = __cell('cont', __low.uid); return { scroll: f.classList.contains('iv-scroll'), sh: f.scrollHeight, ch: f.clientHeight, top: f.scrollTop, hidden: !!l && l.y > r.bottom, fr: { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top, bottom: r.bottom } }; })())`));
    check(T0.scroll && T0.sh > T0.ch + 100 && T0.top === 0 && T0.hidden, `6c. a box of forty rows opens at its top in a frame that scrolls (${JSON.stringify(T0)})`);
    // the wheel over it scrolls it
    await mouse('mouseMoved', T0.fr.x, T0.fr.y);
    await p.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: T0.fr.x, y: T0.fr.y, deltaX: 0, deltaY: 600 }); await sleep(400); await p.frames(3);
    const wh = await p.eval("document.querySelector('#inv-ui .iv-contbody').scrollTop");
    check(wh > 50, `6c. ... the wheel scrolls it (${wh})`);
    // at its bottom: the lowest thing taken into the bag by a drag, the box staying where it was scrolled to
    await p.eval("(() => { const f = document.querySelector('#inv-ui .iv-contbody'); f.scrollTop = f.scrollHeight; return 1; })()"); await p.frames(3);
    const st0 = await p.eval("document.querySelector('#inv-ui .iv-contbody').scrollTop");
    const lo = await p.eval('__cell("cont", __low.uid)'), bagFree = await p.eval(`(() => { const g = document.querySelector('#inv-ui [data-grid="bag"]'), r = g.getBoundingClientRect(), cs = +g.dataset.cs, P = G.player; for (let y = 0; y < P.bag.rows; y++) for (let x = 1; x < P.bag.cols; x++) if (G.Inv.open(P.bag, x, y) && G.Inv.fitsAt(P.bag, __low, x, y, false)) return { x: r.left + (x + 0.5) * cs, y: r.top + (y + 0.5) * cs }; return null; })()`);
    if (lo && bagFree) await dragTo(lo, bagFree);
    const tk = JSON.parse(await p.eval("JSON.stringify({ bag: G.player.bag.items.includes(__low), box: __tall.items.includes(__low), top: document.querySelector('#inv-ui .iv-contbody').scrollTop })"));
    check(!!lo && tk.bag && !tk.box && st0 > 0 && Math.abs(tk.top - st0) < 2, `6c. scrolled to its bottom, its lowest thing dragged into the bag; the box stays where it was scrolled (${JSON.stringify(tk)} from ${st0})`);
    // a thing let go over a low cell of it lands in that very cell
    const cellAt = await p.eval(`(() => { const g = document.querySelector('#inv-ui .iv-contbody .iv-grid'), r = g.getBoundingClientRect(), cs = +g.dataset.cs; return { x: r.left + 3.5 * cs, y: r.top + 38.5 * cs }; })()`);
    await dragTo(await p.eval('__cell("bag", __d.uid)'), cellAt);
    const lt2 = JSON.parse(await p.eval("JSON.stringify({ box: __tall.items.includes(__d), x: __d.x, y: __d.y })"));
    check(lt2.box && lt2.x === 3 && lt2.y === 38, `6c. ... a thing let go over a low cell of it lands in that cell (${JSON.stringify(lt2)})`);
    // a thing held at its top edge: the box scrolls up under it
    await p.eval("(() => { const f = document.querySelector('#inv-ui .iv-contbody'); f.scrollTop = f.scrollHeight; return 1; })()"); await p.frames(3);
    const e0 = await p.eval("document.querySelector('#inv-ui .iv-contbody').scrollTop"), fr2 = JSON.parse(await p.eval("JSON.stringify((() => { const r = document.querySelector('#inv-ui .iv-contbody').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 4 }; })())"));
    const dl = await p.eval('__cell("cont", __d.uid)');
    await dragTo(dl, fr2, true); await sleep(700); await mouse('mouseMoved', fr2.x, fr2.y + 1, 'left', 1); await p.frames(2);
    const e1 = await p.eval("document.querySelector('#inv-ui .iv-contbody').scrollTop");
    await mouse('mouseMoved', dl.x, dl.y, 'left', 1); await mouse('mouseReleased', dl.x, dl.y, 'left', 0); await p.frames(3);
    check(e1 < e0 - 50 && !(await p.eval("!!document.querySelector('.iv-ghost')")), `6c. ... a thing held at its top edge scrolls it up (${e0} → ${e1})`);
    // a box that fits: no frame to scroll, as before
    await p.eval("(() => { __clean(); const c = G.Inv.container(8, 3, 'low', 'box'); __put(c, 'valuable', __val(0), 1, 0, 0); __open(c); return 1; })()"); await p.frames(3);
    const sm = JSON.parse(await p.eval("JSON.stringify((() => { const f = document.querySelector('#inv-ui .iv-contbody'); return { scroll: f.classList.contains('iv-scroll'), mh: f.style.maxHeight, over: f.scrollHeight > f.clientHeight + 1 }; })())"));
    check(!sm.scroll && !sm.mh && !sm.over, `6c. a box that fits has no scroll frame (${JSON.stringify(sm)})`);
    await p.eval('G.InvUI.close(); __clean(); 1');

    // ---- 7. closed: nothing takes a press ----
    await p.eval('G.InvUI.isOpen() && G.InvUI.close(); G.game.state = "playing"; 1'); await p.frames(3);
    const closed = await p.eval("(() => { const r = document.getElementById('inv-ui'); const hit = []; for (const x of [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95]) for (const y of [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95]) { const at = document.elementFromPoint(innerWidth * x, innerHeight * y); if (at && at.closest('#inv-ui')) hit.push([x, y]); } return JSON.stringify({ parked: r.classList.contains('parked'), hit }); })()");
    check(closed === '{"parked":true,"hit":[]}', `7. closed: the screen is parked and a press at none of 49 places on it reaches it (${closed})`);

    check(!p.errs.length, 'no errors' + (p.errs.length ? ': ' + p.errs.slice(-2).join(' | ').slice(0, 300) : ''));

    // ---- 8. the hall: nothing is thrown away ----
    await p.eval("(() => { G.ui.clearScreen(); G.game.toTitle(); G.Lobby.enter({ noAsk: true, quiet: true }); G.ui.clearScreen(); G.game.state = 'playing'; return 1; })()");
    await p.until('!!G.game.run && !!G.world && !G.game.transitioning && G.Lobby.active', 60000); await p.running(); await sleep(500);
    await p.eval("(() => { G.ui.clearScreen(); G.game.state = 'playing'; G.InvUI.open(null); return 1; })()"); await p.frames(4);
    const n0 = await p.eval('G.player.bag.items.length + Object.values(G.player.spec).reduce((n, c) => n + c.items.length, 0)');
    const h = await p.eval("__mid('#inv-ui .iv-it')");
    if (h) {
      await dragTo(h, { x: 960, y: 1066 }, true);
      const cue3 = await p.eval("(() => { const g = document.querySelector('.iv-ghost'); return !!g && g.classList.contains('iv-out'); })()");
      await mouse('mouseReleased', 960, 1066, 'left', 0); await p.frames(3);
      const n1 = await p.eval('G.player.bag.items.length + Object.values(G.player.spec).reduce((n, c) => n + c.items.length, 0)');
      check(!cue3 && n1 === n0 && (await p.eval('G.Inv.ground.length')) === 0, `8. the hall: dragged out to the dark, no 捨てる shown, nothing thrown away (${n0} → ${n1})`);
    } else check(false, '8. the hall: nothing in the bag to drag');
    check(!p.errs.length, 'no errors (hall)' + (p.errs.length ? ': ' + p.errs.slice(-2).join(' | ').slice(0, 300) : ''));
  } catch (e) { check(false, 'crashed: ' + (e && e.stack || e)); }
  finally { try { p && p.close(); } catch (e) { /* gone */ } ch.close(); srv.close(); }
  console.log(fails.length ? `\nINVENTORY UI TEST FAILED (${fails.length})` : '\nINVENTORY UI TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
