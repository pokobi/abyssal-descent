'use strict';
// The hall of descent's row of menus (js/lobby_bar.js): shown at the top right while walking the hall, and nowhere else (the title, a
// screen open, the training, a run); Alt+1..9 open each screen from the left, and the number is not also a weapon's key; Alt held lets
// the pointer out (the game stands as under a screen) and letting go asks for the lock again; a click on a sign while Alt is held opens
// its screen; the window lost with Alt held pauses; Alt cannot be set to an action in the key settings and a save with an action on it
// gets that action's defaults back; on a phone the row is a set of buttons a finger can press, clear of the phone's own buttons and the
// HUD, wide and narrow, with the shared game's button too, and gone while the phone is upright.
// (headless, the pointer lock cannot be had: the page is in debug, and the lock is stood in for where it is asked for. The real lock -
// let go of Alt, the view back without a click - was seen in a headed Chrome when this was made)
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
    const want = ['stele', 'armory'].concat(b1.meta ? ['merit'] : [], ['codex', 'range', 'training', 'bell', 'bag', 'settings']).join();
    check(b1.on && b1.shown, 'walking the hall: the row is shown ' + JSON.stringify(b1.r));
    check(ids === want, 'in order: difficulty, class, (merits), codex, range, training, friends, bag, settings ' + ids);
    check(b1.list.every((x, i) => x.key === 'Alt+' + (i + 1)), 'their keys Alt+1.. from the left');
    check(b1.r[2] > 1400 && b1.r[1] < 40, 'at the top right');
    check(b1.signs.every(Boolean), 'each sign a line drawing, no emoji');

    // ---- Alt held: the pointer out, the row lit; let go: the lock asked for again, the view back
    await p.eval('__asked = 0; __exits = 0; 1');
    await key('rawKeyDown', 'AltLeft', true); await settle();
    const a1 = await J("return Object.assign(bar(), { st: G.game.state, locked: G.input.locked, exits: __exits, held: G.Lobby.bar.alt(), names: getComputedStyle(document.querySelector('#lbar .lb-n')).opacity, op: getComputedStyle(document.getElementById('lbar')).opacity });");
    check(a1.held && a1.alt && a1.st === 'modal' && !a1.locked && a1.exits === 1, 'Alt held: the pointer let out of its lock, the game stands (no turning, no firing) ' + JSON.stringify(a1));
    check(+a1.names > 0.5 && +a1.op > 0.9, 'and the row is lit, with its names');
    await key('keyUp', 'AltLeft', false); await settle();
    const a2 = await J("return Object.assign(bar(), { st: G.game.state, locked: G.input.locked, asked: __asked, held: G.Lobby.bar.alt(), scr: document.querySelectorAll('#screens > *').length });");
    check(!a2.held && a2.st === 'playing' && a2.locked && a2.asked === 1 && a2.scr === 0, 'Alt let go: the lock asked for again at once, back in play ' + JSON.stringify(a2));
    check(a2.on && !a2.alt, 'the row back to its faint self');
    const dim = await p.eval("+getComputedStyle(document.getElementById('lbar')).opacity");
    check(dim < 0.8, 'faint while walking ' + dim);

    // ---- Alt+n: each screen
    const close = "(document.querySelector('#screens :is(#c-cancel, #cx-back, #s-back, #cls-back, #fr-back, #df-back, #kc-back, #mt-back, #hs-back)') || { click() {} }).click(); if (G.InvUI.isOpen()) G.InvUI.close(); 1";
    const SEEN = { stele: "/難易度の碑/.test(T)", armory: "!!document.querySelector('#screens .cls-wrap, #cls-back')", merit: "document.querySelectorAll('#screens > *').length > 0", codex: "!!document.querySelector('#cx-back')", range: "/試し撃ち/.test(T)", training: "/訓練場/.test(T)", bell: "/フレンド/.test(T)", bag: "G.InvUI.isOpen()", settings: "!!document.querySelector('#s-back')" };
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

    // ---- where it is not shown
    await p.eval('play()'); await settle();
    await p.eval("G.game.transitioning = true; 1"); await settle();
    const hid1 = (await J('return bar();')).on;
    await p.eval("G.game.transitioning = false; G.game.stage = 'tutorial'; 1"); await settle();
    const hid2 = (await J('return bar();')).on;
    await key('rawKeyDown', 'AltLeft', true); await settle();
    const hid2s = await p.eval('G.game.state');
    await key('keyUp', 'AltLeft', false);
    await p.eval("G.game.stage = 'lobby'; play()"); await settle();
    check(!hid1 && !hid2 && hid2s === 'playing', 'not while going down, nor out of the hall (the training): Alt does nothing there ' + JSON.stringify([hid1, hid2, hid2s]));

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

    // ---- a run: no row, Alt does nothing
    await p.eval("G.ui.clearScreen(); G.renderer.compile = () => {}; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.running(); await p.eval('play()'); await settle();
    const run1 = await J('return bar();');
    await key('rawKeyDown', 'AltLeft', true); await settle();
    const run2 = await p.eval('G.game.state');
    await key('keyUp', 'AltLeft', false);
    check(!run1.on && run2 === 'playing', 'in a run: no row, and Alt does nothing ' + JSON.stringify([run1, run2]));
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
        const others = [...document.querySelectorAll('#m-btns .mb, #coop-qbtn, #hud-br, #area-title, #area-sub, #objective, #hud-bl, #ability-row, #item-row')].map((e) => [e.id || e.dataset.id, box(e)]).filter((x) => x[1]);
        const hit = []; for (const a of mine) for (const [n, o] of others) if (a[0] < o[2] - 1 && a[2] > o[0] + 1 && a[1] < o[3] - 1 && a[3] > o[1] + 1) hit.push(n);
        return { n: mine.length, ids: [...document.querySelectorAll('#lbar .lb-i')].map((e) => e.dataset.id).join(), min: Math.min(...mine.map((a) => Math.min(a[2] - a[0], document.querySelector('#lbar .lb-ic').getBoundingClientRect().height))), hit: [...new Set(hit)], on: document.getElementById('lbar').classList.contains('on'), W: innerWidth, H: innerHeight,
          inside: mine.every((a) => a[0] >= 0 && a[2] <= innerWidth && a[1] >= 0 && a[3] <= innerHeight), top: Math.round(Math.min(...mine.map((a) => a[1]))) }; }; 1`);
    await m.frames(3); await sleep(400);
    const m1 = await MJ('return lay();');
    check(m1.on && m1.n >= 7 && !/bag/.test(m1.ids), 'a phone (844x390): the row shown as buttons (the bag left to the phone\'s own bag button) ' + m1.ids);
    check(m1.min >= 32 && !m1.hit.length && m1.inside, 'big enough for a finger, clear of the phone\'s buttons and the HUD ' + JSON.stringify(m1));
    check(m1.top < 60, 'along the top');
    // a tap opens its screen
    const tp = await MJ("const b = document.querySelector('#lbar .lb-i[data-id=codex] .lb-ic').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];");
    await m.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: tp[0], y: tp[1] }] }); await sleep(60);
    await m.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(400);
    const m2 = await MJ("return { cx: !!document.querySelector('#cx-back'), st: G.game.state };");
    check(m2.cx && m2.st === 'modal', 'a tap on the codex button opens the codex ' + JSON.stringify(m2));
    await m.eval("document.querySelector('#cx-back').click(); 1"); await sleep(500);
    await m.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.input.requestLock(); 1"); await m.frames(3); await sleep(300);
    check((await MJ('return lay();')).on, 'and the row is back after it');
    // narrow, and with the shared game's call button at the top (a stand-in of its size and place, team.js)
    for (const [w, h, q] of [[667, 375, false], [667, 375, true], [932, 430, true], [740, 360, true]]) {
      await m.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      await m.eval(`(() => { let q = document.getElementById('coop-qbtn'); if (${q} && !q) { q = document.createElement('div'); q.id = 'coop-qbtn'; q.style.cssText = 'position:fixed;display:block;width:calc(var(--u)*40);height:calc(var(--u)*40);right:calc(var(--u)*150);top:calc(var(--u)*6)'; document.body.appendChild(q); } if (!${q} && q) q.remove(); window.dispatchEvent(new Event('resize')); return 1; })()`);
      await m.frames(4); await sleep(500);
      const r = await MJ('return lay();');
      check(r.on && r.min >= 32 && !r.hit.length && r.inside, `${w}x${h}${q ? ' with the call button' : ''}: buttons of ${Math.round(r.min)} px, clear of the rest ${JSON.stringify(r.hit)}`);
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
