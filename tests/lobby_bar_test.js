'use strict';
// Alt held on a PC (js/freeptr.js) and the hall's row of menus (js/lobby_bar.js).
// The row: at the top right while walking the hall, and nowhere else (the title, a screen open, going down, out of the hall); Alt+1..9 open
// each screen from the left, and the number is not also a weapon's key; a click on a sign while Alt is held opens its screen; Alt cannot be
// set to an action in the key settings and a save with an action on it gets that action's defaults back.
// Alt held, in the hall and in a run: the pointer out of its lock and the game goes on (time runs, the foes move, the keys move you), only
// the view and the mouse's buttons are left out (no turning, no firing, the wheel takes up nothing); the HUD's weapon slots, skill tiles
// and, in a run, a bag and a pause sign are pressed with the pointer; let go, the lock is asked for again at once; with a screen up Alt
// does nothing; the window lost with Alt held pauses.
// On a phone the row is a set of buttons a finger can press, along the top, clear of the phone's own buttons, the HUD, the guide's card and
// the middle of the view, wide and narrow, with the shared game's button too, and gone while the phone is upright; the phone's layout editor
// moves and sizes it as one block, kept in the save, and its 初期配置 puts it back. No settings sign: the pause menu (Esc, the phone's pause
// button) has the settings, in the hall as in a run.
// (headless, the pointer lock cannot be had: the lock is stood in for where it is asked for. The real lock - let go of Alt, the view back
// without a click, walking with Alt held - is seen in a headed Chrome)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9987;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    const J = async (expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.eval(`G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true;
      // (the lock, stood in for: asked for, it is had; let go, it is gone - as input.js would see the browser's)
      window.__asked = 0; window.__exits = 0;
      G.input.requestLock = () => { __asked++; if (!G.input.locked) { G.input.locked = true; G.emit('lockchange', true); } };
      G.input.exitLock = () => { __exits++; if (G.input.locked) { G.input.locked = false; G.emit('lockchange', false); } };
      window.play = () => { G.ui.clearScreen(); if (G.InvUI.isOpen()) G.InvUI.close(); G.game.state = 'playing'; G.input.locked = true; return 1; };
      window.bar = () => { const b = document.getElementById('lbar'); return { on: b.classList.contains('on'), alt: b.classList.contains('alt'), shown: !!b.getClientRects().length }; }; 1`);
    const key = (type, code, alt) => p.send('Input.dispatchKeyEvent', { type, code, key: /^Alt/.test(code) ? 'Alt' : code.replace('Digit', ''), windowsVirtualKeyCode: /^Alt/.test(code) ? 18 : /^Digit/.test(code) ? 48 + +code.slice(5) : 0, modifiers: alt ? 1 : 0, location: code === 'AltLeft' ? 1 : code === 'AltRight' ? 2 : 0 });
    const settle = async () => { await p.frames(3); await sleep(160); };

    // ---- the title: no row
    await settle();
    check(!(await J('return bar();')).on, 'the title: no row');

    // ---- in the hall
    await p.eval("G.Lobby.enter({ noAsk: true }); play()"); await settle();
    const b1 = await J("return Object.assign(bar(), { list: G.Lobby.bar.list(), meta: !!(G.Meta && G.Meta.openTable), r: (() => { const r = document.getElementById('lbar').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); })(), signs: [...document.querySelectorAll('#lbar .lb-i')].map((e) => !!e.querySelector('svg') && !/[\\u{1F300}-\\u{1FAFF}\\u2600-\\u27BF]/u.test(e.textContent)) });");
    const ids = b1.list.map((x) => x.id).join();
    const want = ['stele', 'armory'].concat(b1.meta ? ['merit'] : [], ['codex', 'range', 'training', 'bell', 'bag']).join();
    check(b1.on && b1.shown, 'walking the hall: the row is shown ' + JSON.stringify(b1.r));
    check(ids === want, 'in order: difficulty, class, (merits), codex, range, training, friends, bag (no settings) ' + ids);
    check(b1.list.every((x, i) => x.key === 'Alt+' + (i + 1)), 'their keys Alt+1.. from the left');
    check(b1.r[2] > 1400 && b1.r[1] < 40, 'at the top right');
    check(b1.signs.every(Boolean), 'each sign a line drawing, no emoji');
    // the class worn, at the top left under the place's name (and changed with it at the bench)
    const hc = async () => J("const e = document.getElementById('hall-cls'), r = e.getBoundingClientRect(), o = document.getElementById('objective').getBoundingClientRect(); return { on: e.classList.contains('on') && !!e.getClientRects().length, n: (e.querySelector('.hc-n') || {}).textContent || '', cls: G.Classes.of(G.player.cls).name, left: r.left < 120, over: r.bottom <= o.top + 1 };");
    const c0 = await p.eval('G.player.cls'), hc1 = await hc(); await p.eval(`G.Lobby.setClass('${c0 === 'mage' ? 'sniper' : 'mage'}'); 1`); await settle(); const hc2 = await hc();
    await p.eval(`G.Lobby.setClass('${c0}'); 1`); await settle();
    check(hc1.on && hc1.n === hc1.cls && hc1.left && hc1.over && hc2.on && hc2.n === hc2.cls && hc2.n !== hc1.n, 'the hall: the class worn at the top left, over the task, changed with the class ' + JSON.stringify([hc1, hc2]));

    // ---- Alt held: the pointer out, the row lit, the game going on; let go: the lock asked for again, the view back
    // (not in debug here: a pause on losing the lock would show)
    await p.eval('__asked = 0; __exits = 0; G.game.debug = false; 1');
    const t0 = await p.eval('G.game.time');
    await key('rawKeyDown', 'AltLeft', true); await settle(); await sleep(300);
    const a1 = await J("return Object.assign(bar(), { st: G.game.state, locked: G.input.locked, exits: __exits, held: G.Lobby.bar.alt(), t: G.game.time, names: getComputedStyle(document.querySelector('#lbar .lb-n')).opacity, op: getComputedStyle(document.getElementById('lbar')).opacity, btns: document.querySelectorAll('#hud .fp-btn').length });");
    check(a1.held && a1.alt && a1.st === 'playing' && !a1.locked && a1.exits === 1, 'Alt held: the pointer let out of its lock, the game still in play ' + JSON.stringify(a1));
    check(a1.t > t0 + 0.2, 'and time goes on ' + JSON.stringify([t0, a1.t]));
    check(+a1.names > 0.5 && +a1.op > 0.9, 'the row is lit, with its names');
    check(a1.btns >= 3, 'the HUD\'s slots and tiles are marked as pressable ' + a1.btns);
    await key('keyUp', 'AltLeft', false); await settle();
    const a2 = await J("return Object.assign(bar(), { st: G.game.state, locked: G.input.locked, asked: __asked, held: G.Lobby.bar.alt(), scr: document.querySelectorAll('#screens > *').length, btns: document.querySelectorAll('#hud .fp-btn').length });");
    check(!a2.held && a2.st === 'playing' && a2.locked && a2.asked === 1 && a2.scr === 0 && !a2.btns, 'Alt let go: the lock asked for again at once, back in play ' + JSON.stringify(a2));
    check(a2.on && !a2.alt, 'the row back to its faint self');
    const dim = await p.eval("+getComputedStyle(document.getElementById('lbar')).opacity");
    check(dim < 0.8, 'faint while walking ' + dim);
    await p.eval('G.game.debug = true; 1');

    // ---- Alt+n: each screen
    const close = "(document.querySelector('#screens :is(#c-cancel, #cx-back, #s-back, #cls-back, #fr-back, #df-back, #kc-back, #mt-back, #hs-back, #h-back, #ls-close)') || { click() {} }).click(); if (G.InvUI.isOpen()) G.InvUI.close(); 1";
    const SEEN = { stele: "/難易度の碑/.test(T)", armory: "!!document.querySelector('#screens .nc-page, #cls-back')", merit: "document.querySelectorAll('#screens > *').length > 0", codex: "!!document.querySelector('#cx-back')", range: "/試し撃ち/.test(T)", training: "/手引き/.test(T) && /操作|移動/.test(T)", bell: "/フレンド/.test(T)", bag: "G.InvUI.isOpen()" };
    for (let i = 0; i < b1.list.length; i++) {
      const it = b1.list[i];
      await p.eval('play()'); await settle();
      const w0 = await J('return { w: G.player.wIdx, m: !!G.player.meleeMode };');
      await key('rawKeyDown', 'AltLeft', true); await key('rawKeyDown', 'Digit' + (i + 1), true); await sleep(350);
      const r = await J(`const T = document.getElementById('screens').textContent; return { seen: ${SEEN[it.id] || 'false'}, st: G.game.state, held: G.Lobby.bar.alt(), on: bar().on };`);
      await key('keyUp', 'Digit' + (i + 1), true); await key('keyUp', 'AltLeft', false); await settle();
      const after = await J("return { st: G.game.state, open: document.querySelectorAll('#screens > *').length + (G.InvUI.isOpen() ? 1 : 0) };");
      check(r.seen && !r.held && !r.on && (r.st === 'modal' || r.st === 'inv'), `${it.key}: ${it.name} opens, the row gone under it ${JSON.stringify(r)}`);
      check(after.open > 0 && after.st !== 'playing', `${it.key}: letting go of Alt over it leaves it open ${JSON.stringify(after)}`);
      await p.eval(close); await sleep(300); await settle();
      const back = await J("return Object.assign(bar(), { st: G.game.state, w: G.player.wIdx, m: !!G.player.meleeMode });");
      check(back.st !== 'modal' && back.st !== 'inv' && (back.on || back.st !== 'playing'), `${it.name}: closed, back in the hall ${JSON.stringify(back)}`);
      if (i < 3) check(back.w === w0.w && back.m === w0.m, `${it.key}: the number is not also the weapon's key ${JSON.stringify([w0, back])}`);
      await p.eval('play()'); await settle();
      check((await J('return bar();')).on, `${it.name}: the row is back`);
    }

    // ---- the settings, without a sign of their own: Esc in the hall, the pause menu, its settings, back to the pause menu
    await p.eval('play()'); await settle();
    // (Esc lets the pointer's lock go, and the lock lost pauses: the stand-in lock let go, out of debug)
    await p.eval('G.game.debug = false; G.input.exitLock(); 1'); await sleep(300); await p.eval('G.game.debug = true; 1');
    const ps1 = await J("return { st: G.game.state, pause: !!document.querySelector('#p-resume'), set: !!document.querySelector('#p-settings') };");
    if (ps1.set) { await p.eval("document.querySelector('#p-settings').click(); 1"); await sleep(300); }
    const ps2 = await J("return { set: !!document.querySelector('#s-back') };");
    if (ps2.set) { await p.eval("document.querySelector('#s-back').click(); 1"); await sleep(300); }
    const ps3 = await J("return { pause: !!document.querySelector('#p-resume') };");
    check(ps1.st === 'paused' && ps1.pause && ps1.set && ps2.set && ps3.pause, 'in the hall, Esc: the pause menu, its settings, and back to it ' + JSON.stringify([ps1, ps2, ps3]));
    await p.eval("document.querySelector('#p-resume') && document.querySelector('#p-resume').click(); 1"); await sleep(300);

    // ---- a click on a sign while Alt is held
    await p.eval('play()'); await settle();
    await key('rawKeyDown', 'AltLeft', true); await settle();
    const pt = await J("const b = document.querySelector('#lbar .lb-i[data-id=codex] .lb-ic').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];");
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x: pt[0], y: pt[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1, modifiers: 1 });
    await sleep(350);
    const c1 = await J("return { cx: !!document.querySelector('#cx-back'), held: G.Lobby.bar.alt() };");
    check(c1.cx && !c1.held, 'Alt held, a click on the codex sign opens the codex ' + JSON.stringify(c1));
    await key('keyUp', 'AltLeft', false); await p.eval(close); await sleep(300);
    // without Alt (the pointer in its lock) the row takes no click
    await p.eval('play()'); await settle();
    check(await p.eval("getComputedStyle(document.querySelector('#lbar .lb-i')).pointerEvents === 'none'"), 'without Alt the row takes no click');

    // ---- the window lost with Alt held (Alt+Tab): the hold ends, paused
    await key('rawKeyDown', 'AltLeft', true); await settle();
    await p.eval("window.dispatchEvent(new Event('blur')); 1"); await settle();
    const bl = await J("return Object.assign(bar(), { st: G.game.state, held: G.Lobby.bar.alt(), pause: !!document.querySelector('#p-resume') });");
    await key('keyUp', 'AltLeft', false); await settle();
    check(!bl.held && bl.st === 'paused' && bl.pause && !bl.on, 'the window lost with Alt held: the hold ends, the pause menu ' + JSON.stringify(bl));
    check((await p.eval('G.game.state')) === 'paused', 'and letting go of Alt after does not take the game out of it');

    // ---- where it is not shown; where Alt does nothing
    await p.eval('play()'); await settle();
    await p.eval("G.game.transitioning = true; 1"); await settle();
    const hid1 = (await J('return bar();')).on;
    await key('rawKeyDown', 'AltLeft', true); await settle();
    const hid1s = await J('return { st: G.game.state, free: !!G.input.free };');
    await key('keyUp', 'AltLeft', false);
    await p.eval("G.game.transitioning = false; G.game.stage = 'combat'; 1"); await settle();
    const hid2 = (await J('return bar();')).on;
    await p.eval("G.game.stage = 'lobby'; play()"); await settle();
    check(!hid1 && !hid2 && hid1s.st === 'playing' && !hid1s.free, 'no row going down, nor out of the hall; going down, Alt does nothing ' + JSON.stringify([hid1, hid2, hid1s]));
    // a screen up (the bag): Alt does nothing
    await p.eval('G.InvUI.open(null); 1'); await settle();
    await key('rawKeyDown', 'AltLeft', true); await settle();
    const inv1 = await J('return { st: G.game.state, free: !!G.input.free, bag: G.InvUI.isOpen() };');
    await key('keyUp', 'AltLeft', false); await settle();
    const inv2 = await J('return { st: G.game.state, bag: G.InvUI.isOpen() };');
    check(inv1.st === 'inv' && !inv1.free && inv1.bag && inv2.bag && inv2.st === 'inv', 'the bag open: Alt does nothing, the bag stays ' + JSON.stringify([inv1, inv2]));
    await p.eval('G.InvUI.close(); play()'); await settle();

    // ---- Alt is no action's key
    const kb = await J(`const I = G.input, S = G.save.data.settings; S.keys = { jump: ['AltLeft', null], reload: ['KeyR', 'AltRight'] }; I.applyBinds();
      return { jump: G.BIND.jump.join(), reload: G.BIND.reload.join(), kept: Object.keys(S.keys).join() };`);
    check(kb.jump === 'Space' && kb.reload === 'KeyR' && !kb.kept, 'a save with an action on Alt: those actions back on their defaults ' + JSON.stringify(kb));
    await p.eval("G.save.data.settings.keys = {}; G.input.applyBinds(); G.game.state = 'paused'; G.ui.keyConfig(() => G.ui.clearScreen()); 1"); await sleep(300);
    await p.eval("document.querySelector('.kc-btn[data-a=jump][data-i=\"1\"]').click(); 1"); await sleep(150);
    await key('rawKeyDown', 'AltLeft', true); await key('keyUp', 'AltLeft', false); await sleep(200);
    const kc = await J("const S = G.save.data.settings; return { slot: (S.keys && S.keys.jump) || null, wait: !!document.querySelector('.kc-btn.wait'), any: JSON.stringify(S.keys || {}).includes('Alt') };");
    check(!kc.any && kc.wait, 'the key settings: Alt pressed for a slot is not taken, the slot still waits ' + JSON.stringify(kc));
    await p.eval("document.querySelector('#kc-back').click(); 1"); await sleep(200);

    // ---- a button the HUD carries (a task card's own, as the guide's): pressed with the pointer while Alt is held, not otherwise
    await p.eval("play(); window.__hb = 0; const b = document.createElement('button'); b.id = 'hb-test'; b.textContent = '飛ばす'; b.onclick = () => __hb++; document.getElementById('hud-tl').appendChild(b); 1"); await settle();
    const hbPt = await J("const b = document.getElementById('hb-test').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, getComputedStyle(document.getElementById('hb-test')).pointerEvents];");
    await key('rawKeyDown', 'AltLeft', true); await settle();
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x: hbPt[0], y: hbPt[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1, modifiers: 1 });
    await sleep(200);
    const hb = await J("return { n: __hb, focus: document.activeElement && document.activeElement.id, free: !!G.input.free };");
    await key('keyUp', 'AltLeft', false); await settle();
    check(hbPt[2] === 'none' && hb.n === 1 && hb.focus !== 'hb-test' && hb.free, 'a button on the HUD: no click without Alt, pressed with Alt held, keeping no focus ' + JSON.stringify([hbPt[2], hb]));
    await p.eval("document.getElementById('hb-test').remove(); 1");

    // ---- a run: no row while walking; Alt held: the game goes on, the HUD pressed with the pointer, a bag and a pause sign
    await p.eval("G.ui.clearScreen(); G.renderer.compile = () => {}; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.running(); await p.eval('play()'); await settle(); await sleep(800);
    const run1 = await J('return bar();');
    check(!run1.on, 'in a run, walking: no row ' + JSON.stringify(run1));
    check(!(await p.eval("document.getElementById('hall-cls').classList.contains('on') || !!document.getElementById('hall-cls').getClientRects().length")), 'in a run: no class plate of the hall');
    const mouse = (type, x, y, extra) => p.send('Input.dispatchMouseEvent', Object.assign({ type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1, modifiers: 1 }, extra || {}));
    const clickAt = async (pt, extra) => { await mouse('mouseMoved', pt[0], pt[1]); await mouse('mousePressed', pt[0], pt[1], extra); await sleep(60); await mouse('mouseReleased', pt[0], pt[1], extra); };
    const ctr = (sel) => J(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];`);
    const snap = "const P = G.player, w = P.weapon; return { st: G.game.state, free: !!G.input.free, locked: G.input.locked, t: G.game.time, x: P.pos.x, z: P.pos.z, yaw: P.yaw, pitch: P.pitch, mag: w ? w.mag : -1, melee: !!P.meleeMode, wIdx: P.wIdx, foes: G.enemies.list.filter((e) => e.alive).map((e) => [e.pos.x, e.pos.y, e.pos.z]), asked: __asked };";
    await p.eval('__asked = 0; __exits = 0; G.game.debug = false; 1');
    const r0 = await J(snap);
    await key('rawKeyDown', 'AltLeft', true); await settle();
    const r1 = await J(snap + '');
    const rb = await J("return Object.assign(bar(), { list: G.Lobby.bar.list().map((x) => x.id).join(), run: document.getElementById('lbar').classList.contains('run'), r: (() => { const a = document.getElementById('lbar').getBoundingClientRect(), b = document.getElementById('hud-tr').getBoundingClientRect(); return { top: a.top, bottom: a.bottom, trTop: b.top, trBottom: b.bottom, right: a.right }; })() });");
    check(r1.free && r1.st === 'playing' && !r1.locked, 'a run, Alt held: the pointer out, still in play ' + JSON.stringify(r1).slice(0, 200));
    check(rb.on && rb.run && rb.list === 'bag,pause' && (rb.r.top >= rb.r.trBottom || rb.r.bottom <= rb.r.trTop) && rb.r.right > 1400, 'a bag and a pause sign at the top right, clear of the coins and the time ' + JSON.stringify(rb));
    // the mouse moved: the view stays; a click on nothing: no shot, no lock asked for; the wheel: no weapon taken up
    await mouse('mouseMoved', 300, 300); await mouse('mouseMoved', 900, 600); await mouse('mouseMoved', 1300, 200);
    await clickAt([800, 450]); await clickAt([800, 450], { button: 'right' });
    await p.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 800, y: 450, deltaX: 0, deltaY: 120, modifiers: 1 });
    // walking with Alt held
    await key('rawKeyDown', 'KeyW', true); await sleep(700); await key('keyUp', 'KeyW', true); await settle();
    const r2 = await J(snap);
    const moved = r2.foes.some((f, i) => r1.foes[i] && Math.hypot(f[0] - r1.foes[i][0], f[1] - r1.foes[i][1], f[2] - r1.foes[i][2]) > 0.05);
    check(r2.free && r2.t > r1.t + 0.5, 'time goes on ' + JSON.stringify([r1.t, r2.t]));
    check(moved || !r1.foes.length, 'the foes move ' + r1.foes.length);
    check(Math.hypot(r2.x - r1.x, r2.z - r1.z) > 0.5, 'W walks ' + JSON.stringify([[r1.x, r1.z], [r2.x, r2.z]]));
    check(r2.yaw === r1.yaw && r2.pitch === r1.pitch, 'the mouse turns nothing ' + JSON.stringify([r1.yaw, r2.yaw]));
    check(r2.mag === r1.mag && r2.asked === 0, 'a click on nothing fires nothing and does not take the lock ' + JSON.stringify([r1.mag, r2.mag, r2.asked]));
    check(r2.wIdx === r1.wIdx && r2.melee === r1.melee, 'the wheel takes up nothing');
    // a weapon's slot: the melee weapon (3), then the gun (1)
    // (the PC's new look keeps the one in hand out of the row of slots: the gun's is looked for once the melee weapon is up)
    const s3 = await ctr('#weapon-slots .wslot.fp-btn:last-child');
    await clickAt(s3); await sleep(700);
    const r3 = await J(snap);
    const s1 = await J("const b = [...document.querySelectorAll('#weapon-slots .wslot.fp-btn')].find((e) => e.getClientRects().length).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];");
    await clickAt(s1); await sleep(900);
    const r4 = await J(snap);
    check(r3.melee && !r4.melee && r4.free, 'the weapon slots, pressed: the melee weapon taken up, then the gun ' + JSON.stringify([r3.melee, r4.melee]));
    // a skill's tile: the skill is used (its wait starts)
    const ski = await J("const P = G.player; for (let i = 1; i < P.skills.length; i++) if (P.skills[i] && P.skills[i].cd <= 0 && G.ui.abEls[i] && G.ui.abEls[i].classList.contains('fp-btn')) return i; return -1;");
    // (a throw goes off as the hand comes through, a moment after the press - castanim.js: looked at for up to 3 s)
    const castSeen = (i) => p.until(`G.player.skills[${i}].cd > 0`, 3000).catch(() => false);
    if (ski > 0) {
      const at = await J(`const b = G.ui.abEls[${ski}].getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];`);
      await clickAt(at); await castSeen(ski);
      const cd = await J(`const s = G.player.skills[${ski}]; return { cd: s.cd, id: s.id, free: !!G.input.free };`);
      check(cd.cd > 0 && cd.free, 'a skill\'s tile, pressed: the skill is used ' + JSON.stringify(cd));
    } else check(false, 'a skill tile to press');
    // every skill and item on the mouse's buttons and the wheel (no key of the keyboard): the tiles still work when pressed
    if (ski > 0) {
      await p.eval(`const S = G.save.data.settings, M = ['Mouse4', 'Mouse5', 'MouseMiddle', 'WheelUp', 'WheelDown'];
        S.keys = { skill1: [M[0], null], skill2: [M[1], null], skill3: [M[2], null], skill4: [M[3], null], skill5: [M[4], null], item1: [M[0], null], flask: [M[1], null], grenade: [M[2], null], grapple: [M[3], null], ping: [null, null] };
        G.input.applyBinds(); G.ui.buildAbilityRow(); G.ui.refreshItems && G.ui.refreshItems(); G.player.skills[${ski}].cd = 0; 1`);
      await settle(); await sleep(300);
      const bk = await J(`return { b: G.BIND['skill${ski + 1}'].join(), btn: G.ui.abEls[${ski}].classList.contains('fp-btn') };`);
      const at2 = await J(`const b = G.ui.abEls[${ski}].getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];`);
      await clickAt(at2); await castSeen(ski);
      const cd2 = await J(`const s = G.player.skills[${ski}]; return { cd: s.cd, free: !!G.input.free };`);
      check(!/Key|Digit/.test(bk.b) && bk.btn && cd2.cd > 0 && cd2.free, 'the keys all on the mouse: a skill\'s tile, pressed, still uses the skill ' + JSON.stringify([bk, cd2]));
      await p.eval('G.save.data.settings.keys = {}; G.input.applyBinds(); G.ui.buildAbilityRow(); 1'); await settle();
    }
    // the bag sign, then the pause sign
    await clickAt(await ctr('#lbar .lb-i[data-id=bag]')); await sleep(400);
    const bg = await J('return { st: G.game.state, bag: G.InvUI.isOpen(), free: !!G.input.free };');
    check(bg.bag && bg.st === 'inv' && !bg.free, 'the bag sign opens the bag ' + JSON.stringify(bg));
    await key('keyUp', 'AltLeft', false); await settle();
    await p.eval('G.InvUI.close(); play()'); await settle();
    await key('rawKeyDown', 'AltLeft', true); await settle();
    await clickAt(await ctr('#lbar .lb-i[data-id=pause]')); await sleep(400);
    const pz = await J("return { st: G.game.state, menu: !!document.querySelector('#p-resume'), free: !!G.input.free };");
    check(pz.st === 'paused' && pz.menu && !pz.free, 'the pause sign opens the pause menu ' + JSON.stringify(pz));
    await key('keyUp', 'AltLeft', false); await settle();
    check((await p.eval('G.game.state')) === 'paused', 'and letting go of Alt over it leaves it open');
    await p.eval("document.querySelector('#p-resume').click(); 1"); await sleep(300); await p.eval('play()'); await settle();
    // let go in a run: the lock asked for again
    await p.eval('__asked = 0; 1');
    await key('rawKeyDown', 'AltLeft', true); await settle(); await key('keyUp', 'AltLeft', false); await settle();
    const r5 = await J(snap + '');
    check(!r5.free && r5.locked && r5.st === 'playing' && r5.asked === 1 && !(await J('return bar();')).on, 'Alt let go in a run: the lock again, the signs gone ' + JSON.stringify({ free: r5.free, locked: r5.locked, st: r5.st, asked: r5.asked }));
    await p.eval('G.game.debug = true; 1');
    const errs = p.errs.filter((e) => !/favicon/i.test(e));
    check(!errs.length, 'no errors (PC) ' + errs.slice(0, 3).join(' | ').slice(0, 600));
    await p.close();

    // ---- a phone
    const m = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`);
    await m.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await m.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false });
    await m.until("window.G && G.game && G.game.state === 'title' && window.__mobile", 90000);
    await m.booted();
    const MJ = async (expr) => JSON.parse(await m.eval(`JSON.stringify((() => { ${expr} })())`));
    await m.eval(`G.save.data.settings.askTutorial = false; G.sfx.setVolume && G.sfx.setVolume(0); G.Lobby.enter({ noAsk: true }); G.ui.clearScreen(); G.game.state = 'playing'; G.input.requestLock();
      window.lay = () => { const box = (el) => { if (!el || !el.getClientRects().length) return null; const r = el.getBoundingClientRect(); return r.width && r.height ? [r.left, r.top, r.right, r.bottom] : null; };
        const mine = [...document.querySelectorAll('#lbar .lb-i')].map(box).filter(Boolean);
        const others = [...document.querySelectorAll('#m-btns .mb, #coop-qbtn, #hud-br, #area-title, #area-sub, #hall-cls, #objective, #tu.on .tu-row, #tu-note.on, #hud-bl, #m-gun, #m-top')].map((e) => [e.id || e.dataset.id, box(e)]).filter((x) => x[1]);
        const hit = []; for (const a of mine) for (const [n, o] of others) if (a[0] < o[2] - 1 && a[2] > o[0] + 1 && a[1] < o[3] - 1 && a[3] > o[1] + 1) hit.push(n);
        return { n: mine.length, ids: [...document.querySelectorAll('#lbar .lb-i')].map((e) => e.dataset.id).join(), min: Math.min(...mine.map((a) => Math.min(a[2] - a[0], document.querySelector('#lbar .lb-ic').getBoundingClientRect().height))), hit: [...new Set(hit)], on: document.getElementById('lbar').classList.contains('on'), W: innerWidth, H: innerHeight,
          inside: mine.every((a) => a[0] >= 0 && a[2] <= innerWidth && a[1] >= 0 && a[3] <= innerHeight), top: Math.round(Math.min(...mine.map((a) => a[1]))),
          // (the middle of the view: the middle third across, from a third down to two thirds down)
          mid: mine.some((a) => a[2] > innerWidth / 3 && a[0] < innerWidth * 2 / 3 && a[3] > innerHeight / 3 + 2 && a[1] < innerHeight * 2 / 3), low: Math.round(Math.max(...mine.map((a) => a[3]))) }; }; 1`);
    await m.frames(3); await sleep(400);
    const m1 = await MJ('return lay();');
    check(m1.on && m1.n >= 6 && !/bag|settings/.test(m1.ids), 'a phone (844x390): the row shown as buttons (the bag left to the phone\'s own bag button, no settings) ' + m1.ids);
    check(m1.min >= 43 && !m1.hit.length && m1.inside, 'big enough for a finger, clear of the phone\'s buttons and the HUD ' + JSON.stringify(m1));
    check(m1.top < 20 && m1.low < 390 * 0.34 && !m1.mid, 'along the top, in two lines at the most, clear of the middle of the view ' + JSON.stringify([m1.top, m1.low, m1.mid]));
    // a tap opens its screen
    const tp = await MJ("const b = document.querySelector('#lbar .lb-i[data-id=codex] .lb-ic').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];");
    await m.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: tp[0], y: tp[1] }] }); await sleep(60);
    await m.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(400);
    const m2 = await MJ("return { cx: !!document.querySelector('#cx-back'), st: G.game.state };");
    check(m2.cx && m2.st === 'modal', 'a tap on the codex button opens the codex ' + JSON.stringify(m2));
    await m.eval("document.querySelector('#cx-back').click(); 1"); await sleep(500);
    await m.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.input.requestLock(); 1"); await m.frames(3); await sleep(300);
    check((await MJ('return lay();')).on, 'and the row is back after it');
    // narrow, and with the shared game's call button at the top (a stand-in of its size and place, and marked .m-avoid as team.js marks it)
    for (const [w, h, q] of [[667, 375, false], [667, 375, true], [932, 430, true], [740, 360, true]]) {
      await m.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      await m.eval(`(() => { let q = document.getElementById('coop-qbtn'); if (${q} && !q) { q = document.createElement('div'); q.id = 'coop-qbtn'; q.className = 'm-avoid'; q.style.cssText = 'position:fixed;display:block;width:calc(var(--u)*40);height:calc(var(--u)*40);right:calc(var(--u)*150);top:calc(var(--u)*6)'; document.body.appendChild(q); } if (!${q} && q) q.remove(); window.dispatchEvent(new Event('resize')); return 1; })()`);
      await m.frames(4); await sleep(500);
      const r = await MJ('return lay();');
      check(r.on && r.min >= 43 && !r.hit.length && r.inside && !r.mid && r.low < h * 0.34, `${w}x${h}${q ? ' with the call button' : ''}: buttons of ${Math.round(r.min)} px, clear of the rest and of the middle ${JSON.stringify([r.hit, r.mid, r.top, r.low])}`);
    }
    // the guide's words up (the hall's first goal): clear of them too
    await m.send('Emulation.setDeviceMetricsOverride', { width: 667, height: 375, deviceScaleFactor: 1, mobile: false });
    await m.eval("G.Guide.restart(); window.dispatchEvent(new Event('resize')); 1"); await m.frames(4); await sleep(800);
    const gd = await MJ("return Object.assign(lay(), { card: G.Guide.state().step === 'class' });");
    check(gd.card && gd.on && !gd.hit.length && !gd.mid, 'the guide\'s goal up (667x375): the row clear of its words ' + JSON.stringify(gd));
    await m.eval("G.Guide.quit && G.Guide.quit(); 1");
    // ---- the layout editor: the row as one block, moved, kept in the save, put back by 初期配置
    await m.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false });
    await m.eval("window.dispatchEvent(new Event('resize')); 1"); await m.frames(4); await sleep(500);
    const e0 = await MJ("const b = document.querySelector('#lbar .lb-i').getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top)];");
    const eL = await MJ("const L = [...document.querySelectorAll('#lbar .lb-i')].map((b) => b.getBoundingClientRect()); return [Math.round(Math.min(...L.map((r) => r.left))), Math.round(Math.min(...L.map((r) => r.top)))];"); // (in two lines the first button is not the one furthest left)
    await m.eval("G.game.state = 'paused'; G.ui.pause(); document.querySelector('#p-settings').click(); 1"); await sleep(400);
    await m.eval("document.getElementById('m-layout').click(); 1"); await sleep(400);
    const ef = await MJ("const f = document.querySelector('#m-edit .me-b.grp'); if (!f) return null; const r = f.getBoundingClientRect(); return { r: [r.left, r.top, r.right, r.bottom].map(Math.round), rings: f.querySelectorAll('i').length, t: f.textContent };");
    check(!!ef && ef.rings === m1.n && /降下口のメニュー/.test(ef.t) && Math.abs(ef.r[0] + 3 - eL[0]) <= 2 && Math.abs(ef.r[1] + 3 - eL[1]) <= 2, 'the editor: the row as one frame, a ring for each button, where the row is ' + JSON.stringify([ef, eL]));
    if (ef) {
      // dragged by a finger from its middle to the left, down to a third of the screen
      const fx = (ef.r[0] + ef.r[2]) / 2, fy = (ef.r[1] + ef.r[3]) / 2, tx = fx - 200, ty = fy + 120;
      await m.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 3, x: fx, y: fy }] }); await sleep(50);
      for (let i = 1; i <= 6; i++) { await m.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 3, x: fx + (tx - fx) * i / 6, y: fy + (ty - fy) * i / 6 }] }); await sleep(30); }
      await m.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(200);
      const em = await MJ("const f = document.querySelector('#m-edit .me-b.grp').getBoundingClientRect(), o = G.save.data.settings.mLayout.i_lb; return { r: [f.left, f.top].map(Math.round), o: o || null, name: document.getElementById('me-name').textContent };");
      check(!!em.o && Math.abs(em.r[0] - (ef.r[0] - 200)) <= 3 && Math.abs(em.r[1] - (ef.r[1] + 120)) <= 3 && /降下口/.test(em.name), 'dragged: the frame follows the finger, the place kept ' + JSON.stringify([em, ef.r]));
      // its size: the size slider
      await m.eval("const s = document.getElementById('me-size'); s.value = '1.2'; s.dispatchEvent(new Event('input')); 1"); await sleep(100);
      await m.eval("document.getElementById('me-done').click(); G.ui.clearScreen(); G.game.state = 'playing'; G.input.requestLock(); 1"); await m.frames(4); await sleep(500);
      const ea = await MJ("const b = document.querySelector('#lbar .lb-i').getBoundingClientRect(), ic = document.querySelector('#lbar .lb-ic').getBoundingClientRect(); return { at: [Math.round(b.left), Math.round(b.top)], s: Math.round(ic.height) };");
      check(Math.abs(ea.at[0] - (em.r[0] + 3)) <= 3 && Math.abs(ea.at[1] - (em.r[1] + 3)) <= 3 && ea.s >= Math.round(m1.min * 1.15), 'in the hall: the row where it was put, bigger ' + JSON.stringify([ea, em.r]));
      // kept in the save as written (what a reload reads)
      const ks = await MJ("const d = JSON.parse(localStorage.getItem('abyssal_descent_save_v1') || 'null'), o = d && d.settings && d.settings.mLayout && d.settings.mLayout.i_lb; return o || null;");
      check(!!ks && Math.abs(ks.x - em.o.x) < 1e-6 && Math.abs(ks.y - em.o.y) < 1e-6 && ks.s === 1.2, 'kept in the save ' + JSON.stringify(ks));
      // 初期配置: back along the top
      await m.eval("G.game.state = 'paused'; G.ui.settings(() => G.ui.clearScreen()); document.getElementById('m-layout').click(); 1"); await sleep(400);
      await m.eval("document.getElementById('me-reset').click(); 1"); await sleep(300);
      await m.eval("document.getElementById('me-done').click(); G.ui.clearScreen(); G.game.state = 'playing'; G.input.requestLock(); 1"); await m.frames(4); await sleep(500);
      const ez = await MJ("const b = document.querySelector('#lbar .lb-i').getBoundingClientRect(); return { at: [Math.round(b.left), Math.round(b.top)], o: G.save.data.settings.mLayout.i_lb || null };");
      check(!ez.o && Math.abs(ez.at[0] - e0[0]) <= 2 && Math.abs(ez.at[1] - e0[1]) <= 2, '初期配置: the row back along the top ' + JSON.stringify([ez, e0]));
      // the editor opened in a run: the frame drawn where the row goes in the hall, with its name
      await m.eval("G.ui.clearScreen(); G.renderer.compile = () => {}; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); await m.running(); await sleep(400);
      await m.eval("G.game.state = 'paused'; G.ui.settings(() => G.ui.clearScreen()); document.getElementById('m-layout').click(); 1"); await sleep(400);
      const eR = await MJ("const f = document.querySelector('#m-edit .me-b.grp'); return f ? { t: f.textContent, r: [Math.round(f.getBoundingClientRect().left), Math.round(f.getBoundingClientRect().top)] } : null;");
      check(!!eR && /降下口のメニュー/.test(eR.t) && Math.abs(eR.r[0] + 3 - eL[0]) <= 4 && Math.abs(eR.r[1] + 3 - eL[1]) <= 4, 'the editor in a run: the frame where it goes in the hall, by its name ' + JSON.stringify([eR, eL]));
      await m.eval("document.getElementById('me-done').click(); G.ui.clearScreen(); 1"); await sleep(200);
    }
    // upright: the game stops, and no row
    await m.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    await m.frames(4); await sleep(500);
    check(!(await MJ('return lay();')).on, 'the phone upright: no row');
    const merrs = m.errs.filter((e) => !/favicon/i.test(e));
    check(!merrs.length, 'no errors (phone) ' + merrs.slice(0, 3).join(' | ').slice(0, 600));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nLOBBY BAR TEST FAILED (${fails.length})` : '\nLOBBY BAR TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
