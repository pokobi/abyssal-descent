'use strict';
// The phone layer with real multi-touch events: which finger aims, tapping things, the layout editor. A PC page stays free of all of it.
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9981;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const pc = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await pc.until("window.G && G.game && G.game.state === 'title'", 90000);
    check(await pc.eval('!document.getElementById("m-hometip")'), 'a PC page shows no iPhone note');
    check(await pc.eval('!document.getElementById("m-ui") && !window.__mobile && !document.getElementById("m-btns")'), 'a PC page has none of the phone layer');
    await pc.close();
    // iPhone: the page declares itself a home-screen app, and Safari is told how to get there
    const ip = await ch.page('about:blank');
    await ip.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
    await ip.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html` });
    await ip.until("window.G && G.game && G.game.state === 'title' && window.__mobile", 90000);
    await ip.until('!!document.getElementById("m-hometip")', 5000).catch(() => {});
    check(await ip.eval('!!document.getElementById("m-hometip") && document.getElementById("m-hometip").textContent.includes("ホーム画面に追加")'), 'iPhone Safari is told how to play fullscreen');
    check(await ip.eval('!!document.querySelector("link[rel=manifest]") && document.querySelector("meta[name=apple-mobile-web-app-capable]").content === "yes"'), 'the page can run as a home-screen app');
    check((await ip.eval('fetch("manifest.webmanifest").then((r) => r.json()).then((m) => m.display)')) === 'fullscreen', 'the app manifest is served');
    check((await ip.eval('fetch("icons/icon-180.png").then((r) => r.status)')) === 200, 'with its icon');
    check(await ip.eval('!!document.querySelector("#m-rotate .mr-ios")'), 'the turn-the-phone screen tells iPhone about the rotation lock');
    await ip.eval('document.querySelector("#m-hometip [data-a=later]").click(); 1');
    await sleep(800);
    check(await ip.eval('!document.getElementById("m-hometip")'), 'and it steps aside for this visit when asked');
    await ip.close();
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`);
    await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await p.until("window.G && G.game && G.game.state === 'title' && window.__mobile", 90000);
    // (the title is up before the boot is over: the loading screen still covers it, its shaders and the faces of the text are still being
    // made, and the game's frames have not begun - game.js boot. A player cannot start a run then; the test waits for the same moment)
    await p.booted();
    await p.eval("G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    // (the run going: its area's shaders made (_warming), and its frames running - the game's time moving)
    await p.until("document.documentElement.classList.contains('m-play')", 60000); await p.running('playing'); await p.gameFor(0.3);   // (a phone keeps playing: no pointer lock to lose)
    // (counts the phone layer's fullscreen requests, for the messages below)
    await p.eval('(() => { const f = document.documentElement.requestFullscreen; window.__fsN = 0; document.documentElement.requestFullscreen = function () { window.__fsN++; return f.apply(this, arguments); }; })(); 1');
    const W = await p.eval('innerWidth'), H = await p.eval('innerHeight');
    console.log('screen', W, H, 'field', await p.eval('G.world.biome + (G.world.layout ? "/" + G.world.layout : "")'));
    // (the skills on one button, each a flick its own way; the thrown things, the grapple, the reload and the left trigger on buttons of their own)
    // (the bag made ready and put away lay unseen over the sticks: nothing moved and nothing turned)
    check(await p.eval('(() => { if (G.InvUI.warm) G.InvUI.warm(); const at = (x, y) => { const e = document.elementFromPoint(innerWidth * x, innerHeight * y); return !!e && !e.closest("#inv-ui") && !!e.closest("#m-ui"); }; return at(0.2, 0.7) && at(0.6, 0.35); })()'), 'a finger on the left finds the stick and one on the right the view, with the bag made and put away');
    check(await p.eval('["fire", "fireL", "ads", "tech", "jump", "crouch", "hook", "nade", "reload", "pause", "bag"].filter((id) => { const e = document.querySelector("#m-btns .mb[data-id=" + id + "]"); return !e || !e.getClientRects().length; }).join()') === '', 'every button of the fight is on the screen');
    check(await p.eval('(() => { const P = G.player, n = P.skills.filter(Boolean).length, w = [...document.querySelectorAll("#m-btns .mb[data-id=tech] .sat, #m-btns .mb[data-id=tech] .mi, #m-btns .mb[data-id=tech] .pc")].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && /url/.test(getComputedStyle(e).backgroundImage)).length; return n > 0 && w >= n; })()'), 'and every skill had is drawn on the skills\' one ' + await p.eval('JSON.stringify([G.player.skills.map((s) => s && s.id), document.querySelector("#m-btns .mb[data-id=tech]").outerHTML.length])'));
    check(await p.eval('document.querySelector("[data-id=use]").style.display') === 'none', 'there is no interact button by default');
    // the buttons' signs are drawn (an emoji is drawn by the phone in its own bright colours), and nothing on the screen covers anything else
    const bare = await p.eval('[...document.querySelectorAll("#m-btns .mb")].filter((b) => b.getClientRects().length).filter((b) => !(b.querySelector(".mi svg") || [...b.querySelectorAll(".pc")].some((e) => /url/.test(getComputedStyle(e).backgroundImage))) || /[\\u{1F300}-\\u{1FAFF}\\u2600-\\u27BF]/u.test(b.textContent)).map((b) => b.dataset.id + ":" + b.textContent).join()');
    check(!bare, 'every button on the screen carries a drawn sign, no emoji ' + bare);
    check(await p.eval('document.querySelector("[data-id=ping]").style.display') === 'none', 'nor a ping button (two taps on the view ping; a button of its own can be asked for in the layout screen)');
    // (at the sizes of real phones, landscape: the test's own window is far smaller than any phone. Round buttons are compared as circles)
    const touchF = (type, pts) => p.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
    for (const [sw, sh] of [[844, 390], [667, 375], [932, 430]]) {
      await p.send('Emulation.setDeviceMetricsOverride', { width: sw, height: sh, deviceScaleFactor: 1, mobile: false }); await sleep(400); await p.eval('window.__mobile.layout(); 1'); await sleep(500);
      const lay = await p.eval(`(() => { const W = innerWidth, H = innerHeight, els = [...document.querySelectorAll('#m-btns .mb')].filter((e) => e.offsetParent && getComputedStyle(e).display !== 'none'), bad = [];
        const R = els.map((e) => [e.dataset.id || e.className.split(' ').slice(0, 2).join('.'), e.getBoundingClientRect(), e.classList.contains('mb')]);
        for (const [n, r] of R) if (r.left < 0 || r.top < 0 || r.right > W || r.bottom > H) bad.push(n + ' off screen');
        for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
          const [na, a, ca] = R[i], [nb, b, cb] = R[j];
          const hit = ca && cb ? Math.hypot(a.left + a.width / 2 - b.left - b.width / 2, a.top + a.height / 2 - b.top - b.height / 2) < (a.width + b.width) / 2 - 1
            : Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
          if (hit) bad.push(na + ' x ' + nb);
        }
        const small = R.filter(([n, r]) => Math.min(r.width, r.height) < (W >= 800 ? 40 : 31)).map(([n, r]) => n + ':' + Math.round(r.width));
        const hb = document.getElementById('hud-bl').getBoundingClientRect(), fr = document.querySelector('[data-id=fire]').getBoundingClientRect();
        return JSON.stringify({ W, H, n: R.length, bad, small, hp: Math.round(hb.right), fire: Math.round(fr.left) }); })()`);
      const lyo = JSON.parse(lay);
      check(lyo.W === sw && lyo.n >= 11 && !lyo.bad.length, `${sw}x${sh}: the buttons lie apart, all on the screen ` + lay);
      check(!lyo.small.length, `${sw}x${sh}: and none is smaller than ${sw >= 800 ? 40 : 31} px (a small phone: all of it smaller) ` + lyo.small.join(','));
      if (sw !== 844) continue;
      // a tap on the gun's name takes up the next weapon
      { const tok0 = await p.eval('String(G.weapons.curTok() === "m" ? "m" : G.player.wIdx)'), wi = await p.eval('(() => { const r = document.getElementById("m-gun").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()');
        // (a tap is a finger down and up within 300 ms: a slow frame of the headless browser can hold the two apart for longer - then it is tapped once more)
        for (let i = 0; i < 2; i++) {
          await touchF('touchStart', [[3, wi[0], wi[1]]]); await touchF('touchEnd', []);
          if (await p.until(`String(G.weapons.curTok() === "m" ? "m" : G.player.wIdx) !== ${JSON.stringify(tok0)}`, 3000).then(() => true, () => false)) break;
        }
        check(await p.eval('String(G.weapons.curTok() === "m" ? "m" : G.player.wIdx)') !== tok0, 'a tap on the gun\'s name takes up the next weapon ' + await p.eval(`JSON.stringify([innerWidth, innerHeight, !!document.fullscreenElement, window.__fsN || 0, ${JSON.stringify(wi)}, (document.elementFromPoint(${wi[0]}, ${wi[1]}) || {}).id, G.game.state, G.input.locked])`));
        await p.eval('window.__mobile.tapKey(G.BIND.w1[0]); 1'); await p.until('G.player.meleeMode === false && G.weapons.switchT <= 0', 4000).catch(() => {}); }
    }
    await p.send('Emulation.clearDeviceMetricsOverride'); await sleep(400); await p.eval('window.__mobile.layout(); 1'); await sleep(300);
    // the controls screen names the phone's controls; the settings hold the phone's options and none of the keyboard's
    await p.eval('G.game.state = "modal"; G.ui.help(() => {}); 1'); await sleep(200);
    const helpTxt = await p.eval('(document.querySelector("#screens .keys") || {}).textContent || ""');
    check(helpTxt.includes('右側をドラッグ') && !/クリック|マウス|Ctrl|Shift|Esc/.test(helpTxt), 'the controls screen lists the touch controls');
    await p.eval('G.ui.settings(() => {}); 1'); await sleep(200);
    check(await p.eval('!document.getElementById("s-keys") && !!document.getElementById("m-menu") && !!document.getElementById("m-vib")'), 'the settings offer the touch options, not the key binding');
    const mz0 = await p.eval('getComputedStyle(document.documentElement).getPropertyValue("--mz")');
    await p.eval('(() => { const m = document.getElementById("m-menu"); m.value = 1.2; m.onchange(); })(); 1');
    const mz1 = await p.eval('getComputedStyle(document.documentElement).getPropertyValue("--mz")');
    check(+mz1 > +mz0, `the menus can be made bigger (${mz0} -> ${mz1})`);
    await p.eval('(() => { const m = document.getElementById("m-menu"); m.value = 1; m.onchange(); })(); G.ui.clearScreen(); G.game.state = "playing"; 1'); await sleep(200);
    // the bag: a second finger's tap turns the item being carried (the R key), and it is the first finger that drops it
    // (a stock or a barrel: two cells by one, so that a turn shows)
    await p.eval('(() => { const a = G.ATTACHMENTS.find((d) => d.slot === "barrel" || d.slot === "stock"); if (a) G.Inv.stow(G.player, G.Inv.make("att", a.id, 1)); })(); G.game.state = "inv"; G.InvUI.open(null); 1'); await sleep(400);
    const turn = await p.eval(`(() => { const ev = (el, t, id, x, y) => el.dispatchEvent(new PointerEvent(t, { pointerId: id, button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch' }));
      for (const el of document.querySelectorAll('#inv-ui .iv-it')) {
        const r = el.getBoundingClientRect(); if (!r.width) continue;
        ev(el, 'pointerdown', 51, r.left + 4, r.top + 4); ev(window, 'pointermove', 51, r.left + 30, r.top + 20);
        const g = document.querySelector('.iv-ghost'); if (!g) continue;
        const a = [g.style.width, g.style.height]; if (a[0] === a[1]) { ev(window, 'pointerup', 51, r.left + 4, r.top + 4); continue; }
        ev(document.body, 'pointerdown', 52, 20, 20); const b = [g.style.width, g.style.height]; ev(window, 'pointerup', 52, 20, 20);
        const still = !!document.querySelector('.iv-ghost'); ev(window, 'pointerup', 51, r.left + 4, r.top + 4);
        return JSON.stringify({ a, b, still, gone: !document.querySelector('.iv-ghost') });
      } return 'null'; })()`);
    const tn = JSON.parse(turn);
    if (tn) check(tn.b[0] === tn.a[1] && tn.b[1] === tn.a[0] && tn.still && tn.gone, 'a second finger turns the item being carried in the bag, the first one drops it ' + turn);
    else console.log('   (no item of two sizes in the bag: the turn is not tried)');
    // a finger held still on an item opens its menu (the PC's right click), and lifting it leaves the menu up
    const held = await p.eval(`(() => { const el = [...document.querySelectorAll('#inv-ui .iv-it')].find((e) => e.getBoundingClientRect().width); if (!el) return null; const r = el.getBoundingClientRect(), x = r.left + 6, y = r.top + 6;
      el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 61, button: 0, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch' })); window.__hold = [x, y]; return 1; })()`);
    if (held) {
      await sleep(900);
      const m1 = await p.eval('JSON.stringify([!!document.querySelector(".iv-menu"), !!document.querySelector(".iv-ghost")])');
      await p.eval('window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 61, button: 0, clientX: __hold[0], clientY: __hold[1], bubbles: true, cancelable: true, pointerType: "touch" })); 1'); await sleep(200);
      const m2 = await p.eval('!!document.querySelector(".iv-menu")');
      check(m1 === '[true,false]' && m2, 'a finger held on an item in the bag opens its menu ' + m1 + ' ' + m2);
    }
    await p.eval('G.InvUI.isOpen() && G.InvUI.close(); G.game.state = "playing"; 1'); await sleep(300);
    // the bag under real touches (the browser's own touch events, not made-up pointer events): its close button closes it, a carry whose
    // touch is taken by the system leaves nothing held, and a skill dropped on another skill trades places with it
    {
      await p.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false }); await sleep(400);
      const rt = (type, pts) => p.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
      const at = (sel) => p.eval(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find((n) => n.getBoundingClientRect().width); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      const openInv = async () => { await p.eval('if (!G.InvUI.isOpen()) { G.ui.clearScreen(); G.game.state = "playing"; G.game.state = "inv"; G.InvUI.open(null); } 1'); await sleep(300); };
      const tapX = async (id) => { const x = await at('#iv-x'); if (!x) return false; await rt('touchStart', [[id, x[0], x[1]]]); await rt('touchEnd', []); return p.until('!G.InvUI.isOpen()', 2000).then(() => true, () => false); };
      let shut = 0;
      for (let i = 0; i < 4; i++) { await openInv(); if (i === 1) await sleep(600); if (i === 2) { const t = await at('#inv-ui .iv-tabs [data-tab=stat]'); await rt('touchStart', [[70, t[0], t[1]]]); await rt('touchEnd', []); await sleep(200); } if (await tapX(71 + i)) shut++; else await p.eval('G.InvUI.close(); 1'); await sleep(200); }
      check(shut === 4, `a finger's tap on the bag's close button closes it (${shut} of 4: at once, after a wait, after a tab)`);
      await openInv();
      const xb = await p.eval(`(() => { const x = document.getElementById('iv-x'), r = x.getBoundingClientRect(), on = (a, b) => document.elementFromPoint(a, b) === x;
        return JSON.stringify({ w: Math.round(r.width), mid: on(r.left + r.width / 2, r.top + r.height / 2), left: on(r.left - 6, r.top + r.height / 2), below: on(r.left + r.width / 2, r.bottom + 12) }); })()`);
      const xo = JSON.parse(xb);
      check(xo.w >= 44 && xo.mid && xo.left && xo.below, 'the close button is at least 44 px wide, nothing lies on it, and it takes a press a little round it ' + xb);
      // (a thing to carry: a valuable put in the bag)
      await p.eval('G.InvUI.close(); G.Inv.stow(G.player, G.Inv.make("valuable", G.VALUABLES.find((v) => !v.shape).id, 1)); 1'); await openInv();
      const it = await at('#inv-ui .iv-bagwrap .iv-it');
      check(!!it, 'a thing lies in the bag to carry');
      if (it) {
        await rt('touchStart', [[75, it[0], it[1]]]); await rt('touchMove', [[75, it[0] + 30, it[1] + 10]]); 
        // (waited for, up to 3 s each: a busy machine's page is late with a touch)
        const held = await p.until('!!document.querySelector(".iv-ghost")', 3000).then(() => true, () => false);
        await rt('touchCancel', []);
        const gone = held && await p.until('!document.querySelector(".iv-ghost")', 3000).then(() => true, () => false);
        check(held && gone, 'a carry whose touch is cancelled is put back, its ghost gone' + (!held ? ' - never taken up: no ghost in 3 s' : !gone ? ' - its ghost still there 3 s after' : ''));
        check(await tapX(76), 'and the close button still closes the bag after it');
        // a finger already down elsewhere lifting while another carries: the thing stays carried (it used to be let go where that finger was)
        // (pointer events made here: the touch protocol lifts all fingers at once)
        await openInv();
        const two = await p.eval(`(() => { const ev = (el, t, id, x, y) => el.dispatchEvent(new PointerEvent(t, { pointerId: id, button: 0, buttons: t === 'pointerup' ? 0 : 1, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch' }));
          const it = document.querySelector('#inv-ui .iv-bagwrap .iv-it'), b = it.getBoundingClientRect(), gr = document.querySelector('#inv-ui .iv-bagwrap [data-grid]'), g = gr.getBoundingClientRect();
          ev(gr, 'pointerdown', 201, g.right - 10, g.bottom - 10); ev(it, 'pointerdown', 202, b.left + 6, b.top + 6); ev(window, 'pointermove', 202, b.left + 20, b.top + 10);
          const gl = document.querySelector('.iv-ghost'), at0 = gl ? gl.style.left : '';
          ev(window, 'pointermove', 201, g.right - 30, g.bottom - 10); const kept = !!gl && gl.style.left === at0;
          ev(window, 'pointerup', 201, g.right - 30, g.bottom - 10); const held = !!document.querySelector('.iv-ghost');
          ev(window, 'pointerup', 202, b.left + 6, b.top + 6);
          return JSON.stringify({ kept, held, gone: !document.querySelector('.iv-ghost') }); })()`);
        const tw = JSON.parse(two);
        check(tw.kept && tw.held && tw.gone, 'another finger on the glass neither moves nor lets go of the thing being carried; its own finger does ' + two);
        await p.eval('G.InvUI.isOpen() && G.InvUI.close(); 1');
      }
      // (two skills of the plain kind in the second and third places)
      await p.eval(`(() => { const P = G.player, pl = G.SKILLS.filter((s) => !/^ult/.test(s.id)); P.skills[1] = G.abilities.makeSlot(pl[0].id); P.skills[2] = G.abilities.makeSlot(pl[1].id); G.ui.buildAbilityRow && G.ui.buildAbilityRow(); })(); 1`);
      await openInv();
      const sk0 = await p.eval('JSON.stringify(G.player.skills.slice(1, 3).map((s) => s && s.def.id))');
      const s1 = await at('#inv-ui .iv-sk[data-sk="1"]'), s2 = await at('#inv-ui .iv-sk[data-sk="2"]');
      await rt('touchStart', [[77, s1[0], s1[1]]]);
      for (let k = 1; k <= 6; k++) await rt('touchMove', [[77, s1[0] + (s2[0] - s1[0]) * k / 6, s1[1] + (s2[1] - s1[1]) * k / 6]]);
      await rt('touchEnd', []); await sleep(300);
      const sk1 = await p.eval('JSON.stringify(G.player.skills.slice(1, 3).map((s) => s && s.def.id))');
      check(JSON.stringify(JSON.parse(sk0).reverse()) === sk1 && await p.eval('!document.querySelector(".iv-ghost")'), `a skill carried by a finger onto another skill trades places with it (${sk0} -> ${sk1})`);
      await p.eval('G.InvUI.isOpen() && G.InvUI.close(); G.game.state = "playing"; 1');
      await p.send('Emulation.clearDeviceMetricsOverride'); await sleep(400); await p.eval('window.__mobile.layout(); 1'); await sleep(300);
    }
    // fingers: touch points are sent as the whole current set
    const touch = (type, pts) => p.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
    const yaw = () => p.eval('G.player.yaw');
    const fire = await p.eval('(() => { const r = document.querySelector("[data-id=fire]").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()');
    const lx = W * 0.6, ly = H * 0.3;
    // (MDBG=1: what lies under the first finger, and what its pointerdown reached)
    const dbgAt = (x, y) => p.eval(`(() => { const path = (el) => { const a = []; for (let e = el; e && e !== document.body && a.length < 6; e = e.parentElement) a.push(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/).slice(0, 3).join('.') : '')); return a.join(' < '); };
      return JSON.stringify({ top: path(document.elementFromPoint(${x}, ${y})), state: G.game.state, trans: !!G.game.transitioning, t: +G.game.time.toFixed(2), locked: G.input.locked, pd: (window.__pdLog || []).slice(-4) }); })()`);
    // (MDBG: every frame's state, the keys pressed in it, the bag, a search - the last 90 frames)
    if (process.env.MDBG) await p.eval(`window.__fr = []; (() => { const I = G.input, ef = I.endFrame; I.endFrame = function () { __fr.push([+G.game.time.toFixed(2), G.game.state, !!G.game._warming, G.InvUI.isOpen(), !!G.game.search, Object.keys(I.pressed).join('+'), document.getElementById('screens') ? document.getElementById('screens').children.length : -1]); if (__fr.length > 90) __fr.shift(); return ef.apply(this, arguments); }; })(); 1`);
    if (process.env.MDBG) await p.eval("window.__pdLog = []; window.addEventListener('pointerdown', (e) => __pdLog.push([e.pointerId, e.pointerType, e.target.id || e.target.className || e.target.tagName, Math.round(e.clientX), Math.round(e.clientY)]), true); 1");
    if (process.env.MDBG) console.log('   dbg before', await dbgAt(lx, ly));
    await touch('touchStart', [[1, lx, ly]]);
    await touch('touchMove', [[1, lx + 40, ly]]);
    await p.gameFor(0.1);   // (frames, not the clock: the move is taken by the next frame)
    if (process.env.MDBG) console.log('   dbg after', await dbgAt(lx, ly));
    const y1 = await yaw();
    await touch('touchMove', [[1, lx + 80, ly]]);
    let y2 = y1;
    for (let i = 0; i < 12 && Math.abs(y2 - y1) <= 0.01; i++) { await p.gameFor(0.05); y2 = await yaw(); }
    check(Math.abs(y2 - y1) > 0.01, 'the first finger aims');
    // a second finger on the fire button, dragging: the aim stays with the first
    // (the gun's recoil is held off while the fingers are compared: it sways the view by itself, a little either way - since its rework
    // more than this check's margin - and what is tested here is which finger steers. Back on once the fingers are up)
    const tr0 = await p.eval('G.weapons.TOUCH_RECOIL'); await p.eval('G.weapons.TOUCH_RECOIL = 0; G.player.resetRecoil && G.player.resetRecoil(); 1');
    await touch('touchStart', [[1, lx + 80, ly], [2, fire[0], fire[1]]]);
    await sleep(100);
    check(await p.eval('G.input.mouse[0] === true || !!G.input.mpressed[0]'), 'the second finger fires');
    const y3 = await yaw();
    await touch('touchMove', [[1, lx + 80, ly], [2, fire[0] + 30, fire[1] - 20]]);
    await p.gameFor(0.1);   // (the gun fires all the while: a longer wait lets its recoil sway the view more)
    const y4 = await yaw();
    check(Math.abs(y4 - y3) < 0.008, `moving the fire finger does not move the aim (${(y4 - y3).toFixed(4)})`);
    // a third and fourth finger change nothing, the first still aims
    await touch('touchStart', [[1, lx + 80, ly], [2, fire[0] + 30, fire[1] - 20], [3, W * 0.55, H * 0.6]]);
    await touch('touchMove', [[1, lx + 80, ly], [2, fire[0] + 30, fire[1] - 20], [3, W * 0.55 + 50, H * 0.6]]);
    await p.gameFor(0.1);
    const y5 = await yaw();
    check(Math.abs(y5 - y4) < 0.008, 'neither does a third finger on the look area (the gun recoils a little) ' + (y5 - y4).toFixed(4));
    await touch('touchMove', [[1, lx + 120, ly], [2, fire[0] + 30, fire[1] - 20], [3, W * 0.55 + 50, H * 0.6]]);
    let y6 = y5;
    for (let i = 0; i < 12 && Math.abs(y6 - y5) <= 0.01; i++) { await p.gameFor(0.05); y6 = await yaw(); }
    check(Math.abs(y6 - y5) > 0.01, 'the first finger still aims with three down');
    await touch('touchEnd', []);
    await sleep(200);
    check(await p.eval('G.input.mouse[0] === false'), 'all fingers up: firing stops');
    await p.eval(`G.weapons.TOUCH_RECOIL = ${tr0}; 1`);
    // the first finger lifts: the next one takes over, with no jump (driven by pointer events: the touch protocol can only lift all fingers at once)
    const hand = await p.eval(`(() => { const L = document.getElementById('m-look'), ev = (t, id, x, y) => L.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true })), I = G.input;
      ev('pointerdown', 101, 100, 50); ev('pointerdown', 102, 200, 50); I.mx = 0;
      ev('pointermove', 102, 240, 50); const second = I.mx; ev('pointermove', 101, 130, 50); const first = I.mx;
      ev('pointerup', 101, 130, 50); const up = I.mx; ev('pointermove', 102, 260, 50); const after = I.mx - up; ev('pointerup', 102, 260, 50); I.mx = 0;
      return JSON.stringify({ second, first, jump: up - first, after }); })()`);
    const hd = JSON.parse(hand);
    check(hd.second === 0 && hd.first !== 0, 'with two fingers on the look area the first one aims ' + hand);
    check(hd.jump === 0, 'lifting it causes no jump');
    check(hd.after !== 0 && Math.abs(hd.after) < 60, 'the next finger takes over from where it is');
    // tapping: empty ground does nothing, a chest is searched
    // (the view is put by hand: what the gun's recoil from the firing above still had to bring back is dropped, or it goes on
    // easing the view down for a moment - player.js updateRecoil)
    await p.eval('G.player.resetRecoil && G.player.resetRecoil(); 1');
    const y8 = await yaw();
    await p.eval('G.player.pitch = 0.5; 1');
    await p.gameFor(0.1);
    await touch('touchStart', [[5, W * 0.7, H * 0.4]]); await touch('touchEnd', []);
    await p.gameFor(0.25);
    check(Math.abs(await p.eval('G.player.pitch') - 0.5) < 0.01 && Math.abs(await yaw() - y8) < 0.01, 'a tap on nothing leaves the view where it was');
    // beside the chest, 2 m from it on the floor it stands on (a chest can stand below the entrance's level: the sunken market of the dusk city),
    // on free ground, turned towards it and a little past it (so the tap is what turns the view onto it)
    await p.eval(`(() => { const w = G.world, it = w.interactables.find((x) => x.type === 'chest'), P = G.player, fy = it.pos.y - 0.5;
      let at = null;
      for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2], [1.5, 1.5], [-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5]]) {
        const x = it.pos.x + dx, z = it.pos.z + dz, f = w.navFloor(x, z, fy + 0.3);
        if (!isFinite(f) || Math.abs(f - fy) > 0.9 || !w.boxFree(x - 0.4, f + 0.05, z - 0.4, x + 0.4, f + 1.85, z + 0.4)) continue;
        at = [x, f, z]; break;
      }
      if (!at) at = [it.pos.x + 2, fy, it.pos.z];
      P.pos.set(at[0], at[1] + 0.02, at[2]); P.vel.set(0, 0, 0); P.yaw = Math.atan2(-(it.pos.x - at[0]), -(it.pos.z - at[2])) + 0.3; P.pitch = -0.55; G.game.dev.freeze = true; })(); 1`);
    // (the camera follows on the next frames: waited for by the game's time, not the clock)
    await p.gameFor(0.3);
    // (the chest has to show where a finger reaches the view: not under a panel of the HUD at the top or a button. Where the field puts it
    // too high or too low, the view is tipped a little until it does - what is tested, a tap on it, stays the same)
    const chestPt = "(() => { const it = G.world.interactables.find((x) => x.type === 'chest'), v = it.pos.clone().project(G.camera), x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight, e = document.elementFromPoint(x, y); return [x, y, !!e && e.id === 'm-look'] })()";
    let pt = await p.eval(chestPt);
    for (let i = 0; i < 8 && !pt[2]; i++) { await p.eval(`G.player.pitch += ${pt[1] < H / 2 ? 0.1 : -0.1}; 1`); await p.gameFor(0.2); pt = await p.eval(chestPt); }
    console.log('chest on screen at', pt.slice(0, 2).map(Math.round));
    // (a tap is a finger down and up within 280 ms, mobile.js; a slow frame of the headless browser can hold the two touch events further apart
    // than that, and then no tap was made at all: it is made again, once. A tap that was made and found nothing still fails.)
    await p.eval("window.__tapLog = []; (() => { const L = document.getElementById('m-look'); if (!L.__tl) { L.__tl = true; for (const t of ['pointerdown', 'pointerup']) L.addEventListener(t, () => window.__tapLog.push([t, performance.now()]), true); } })(); 1");
    const tapChest = async (id) => {
      await p.eval('window.__tapLog.length = 0; 1');
      await touch('touchStart', [[id, pt[0], pt[1]]]); await touch('touchEnd', []);
      await p.until('!!G.game.search || G.world.interactables.find((x) => x.type === "chest").opened', 2500).catch(() => {}); await sleep(100);
      const lg = await p.eval('JSON.stringify(window.__tapLog)').then(JSON.parse), d = lg.find((e) => e[0] === 'pointerdown'), u = lg.find((e) => e[0] === 'pointerup');
      return d && u ? u[1] - d[1] : -1;
    };
    let gap = await tapChest(6);
    if (!(await p.eval('!!G.game.search || G.world.interactables.find((x) => x.type === "chest").opened')) && !(gap >= 0 && gap < 270)) { console.log(`   (the finger was held ${Math.round(gap)} ms: no tap was made; tapping again)`); gap = await tapChest(7); }
    if (process.env.MDBG) console.log('   dbg chest frames', await p.eval('JSON.stringify(window.__fr.slice(-40))'));
    check(await p.eval('!!G.game.search || G.world.interactables.find((x) => x.type === "chest").opened'), `a tap on a chest starts searching it (finger held ${Math.round(gap)} ms) ` + await p.eval('JSON.stringify([G.game.state, G.player.dead, G.input.locked, G.world.interactables.find((x) => x.type === "chest").pos.distanceTo(G.camera.position), G.player.yaw, G.player.pitch])'));
    await p.eval('G.game.cancelSearch && G.game.cancelSearch(); 1');
    // a melee weapon's guard stays up as long as the reload button is held, and drops when it is let go
    await p.eval('if (G.InvUI.isOpen()) G.InvUI.close(); G.game.cancelSearch && G.game.cancelSearch(); 1'); // (the chest may have been searched to the end by now, its contents open on the screen: keys would go to them)
    await sleep(150);
    if (process.env.MDBG) await p.eval(`window.__swLog = []; (() => { const W = G.weapons, st = W.selectTok, I = G.input; W.selectTok = function (t) { __swLog.push(['selectTok', t === 'm' ? 'm' : 'gun', G.game.state]); return st.apply(this, arguments); };
      window.addEventListener('keydown', (e) => __swLog.push(['keydown', e.code, G.game.state, !!I.locked, G.InvUI.isOpen()]), true);
      const ef = I.endFrame; I.endFrame = function () { if (I.pressed.Digit3) __swLog.push(['frame sees Digit3', G.game.state, G.player.meleeMode, !!G.game.search, G.InvUI.isOpen()]); return ef.apply(this, arguments); }; })(); 1`);
    await p.eval('G.game.dev.freeze = false; G.game.state = "playing"; G.ui.clearScreen(); window.__mobile.tapKey(G.BIND.w3[0]); 1');
    await p.until('G.player.meleeMode === true', 5000).catch(() => {});   // (by the state: a slow frame of the headless browser takes its time)
    await sleep(300);
    const rl = await p.eval('(() => { const r = document.querySelector("[data-id=reload]").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()');
    if (process.env.MDBG) console.log('   dbg switch', await p.eval('JSON.stringify(window.__swLog)'), '\n   frames', await p.eval('JSON.stringify(window.__fr.slice(-45))'));
    check(await p.eval('G.player.meleeMode === true'), 'the melee weapon is in hand ' + await p.eval('JSON.stringify([innerWidth, innerHeight, !!document.fullscreenElement, window.__fsN, G.game.state, !!G.game.search, G.player.dead, G.player.pileState, G.player.grapple.state, G.player.melee && G.player.melee.id, G.player.weapons.length])'));
    await touch('touchStart', [[8, rl[0], rl[1]]]);
    // (the headless game runs slowly: give the guard up to 3 s of real time to come up)
    for (let i = 0; i < 30 && !(await p.eval('G.weapons.guarding() === true')); i++) await sleep(100);
    check(await p.eval('G.weapons.guarding() === true'), 'holding the reload button keeps the guard up');
    await touch('touchEnd', []);
    await p.until('G.weapons.guarding() === false', 3000).catch(() => {});
    check(await p.eval('G.weapons.guarding() === false'), 'and it drops when the finger lifts');
    await p.eval('window.__mobile.tapKey(G.BIND.w1[0]); 1');
    await p.until('G.player.meleeMode === false && G.weapons.switchT <= 0', 5000).catch(() => {});
    const mag0 = await p.eval('G.player.weapon.mag = Math.max(0, G.player.weapon.mag - 5); G.player.weapon.mag');
    await touch('touchStart', [[9, rl[0], rl[1]]]); await touch('touchEnd', []);
    await p.until('G.player.meleeMode === false && !!G.player.weapon.reloading', 3000).catch(() => {});
    check(await p.eval('G.player.meleeMode === false && !!G.player.weapon.reloading'), 'a gun still reloads from a tap on the same button');
    // the layout editor
    await p.eval('G.game.state = "modal"; G.ui.settings(() => {}); 1');
    await sleep(300);
    check(await p.eval('!!document.getElementById("m-layout")'), 'the settings offer the layout screen');
    await p.eval('document.getElementById("m-layout").click(); 1');
    await sleep(300);
    const b = await p.eval('(() => { const e = [...document.querySelectorAll(".me-b")].find((x) => x.textContent.includes("ジャンプ")), r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()');
    await touch('touchStart', [[7, b[0], b[1]]]); await touch('touchMove', [[7, b[0] - 90, b[1] + 30]]); await touch('touchEnd', []);
    await sleep(200);
    await p.eval('document.getElementById("me-done").click(); 1');
    await sleep(200);
    const pos = await p.eval('JSON.stringify(G.save.data.settings.mLayout.jump)');
    check(!!pos && pos !== 'undefined', 'a moved button is remembered ' + pos);
    const jr = await p.eval('(() => { const e = document.querySelector("[data-id=jump]"); return parseFloat(e.style.left) + parseFloat(e.style.width) / 2; })()');
    check(Math.abs(jr - (b[0] - 90)) < 12, `and stands where it was put (${Math.round(jr)} / ${Math.round(b[0] - 90)})`);
    // the information panels can be placed and sized like the buttons
    await p.eval('G.game.state = "modal"; G.ui.settings(() => {}); 1');
    await sleep(300);
    await p.eval('document.getElementById("m-layout").click(); 1');
    await sleep(300);
    const frames = await p.eval('[...document.querySelectorAll(".me-b.panel")].map((e) => e.textContent).join(",")');
    check(frames.includes('コイン') && frames.includes('HP・薬瓶') && frames.includes('方位・目標') && frames.includes('エリア'), 'the editor offers the information panels too (' + frames + ')');
    const before = await p.eval('(() => { const r = document.getElementById("hud-tr").getBoundingClientRect(); return [r.left, r.top, r.width]; })()');
    const fr = await p.eval('(() => { const e = [...document.querySelectorAll(".me-b.panel")].find((x) => x.textContent === "コイン"), r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()');
    await touch('touchStart', [[11, fr[0], fr[1]]]); await touch('touchMove', [[11, fr[0] - 120, fr[1] + 90]]); await touch('touchEnd', []);
    await sleep(200);
    await p.eval('document.getElementById("me-done").click(); 1');
    await sleep(300);
    const after = await p.eval('(() => { const r = document.getElementById("hud-tr").getBoundingClientRect(); return [r.left, r.top, r.width]; })()');
    check(Math.abs(after[0] - (before[0] - 120)) < 6 && Math.abs(after[1] - (before[1] + 90)) < 6, `a moved information panel stands where it was put (${Math.round(before[0])},${Math.round(before[1])} -> ${Math.round(after[0])},${Math.round(after[1])})`);
    check(await p.eval('!!G.save.data.settings.mLayout.i_tr && G.save.data.settings.mLayout.i_tr.x > 0'), 'and is remembered');
    // its size
    await p.eval('G.game.state = "modal"; G.ui.settings(() => {}); document.getElementById("m-layout").click(); 1');
    await sleep(300);
    await p.eval('(() => { const e = [...document.querySelectorAll(".me-b.panel")].find((x) => x.textContent === "コイン"); e.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 31, clientX: 5, clientY: 5, bubbles: true })); e.dispatchEvent(new PointerEvent("pointerup", { pointerId: 31, bubbles: true })); const s = document.getElementById("me-size"); s.value = 1.6; s.oninput({ target: s }); })(); 1');
    await sleep(200);
    const zoomed = await p.eval('getComputedStyle(document.querySelector("#hud-tr > *")).zoom');
    check(+zoomed > 0.6 * 0.8 * 1.5, 'a panel can be made bigger (zoom ' + zoomed + ')');
    await p.eval('document.getElementById("me-reset").click(); 1');
    await sleep(300);
    await p.eval('document.getElementById("me-done").click(); 1');
    await sleep(300);
    const back = await p.eval('(() => { const r = document.getElementById("hud-tr").getBoundingClientRect(); return [r.left, r.top]; })()');
    check(Math.abs(back[0] - before[0]) < 6 && Math.abs(back[1] - before[1]) < 6, 'and "初期配置" puts it back');
    // the pause and bag buttons: a press whose pointerup never came (the button was hidden under the finger) does not lock the button
    await p.eval('G.game.state = "playing"; G.ui.clearScreen(); G.input.locked = true; 1');
    await sleep(400);
    const stuck = await p.eval('(() => { const b = document.querySelector("[data-id=pause]"); b.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 41, clientX: 5, clientY: 5, bubbles: true, cancelable: true })); return G.game.state; })()');
    check(stuck === 'paused', 'the pause button pauses');
    await p.eval('G.game.resume(); 1');
    await sleep(500);
    const pb = await p.eval('(() => { const r = document.querySelector("[data-id=pause]").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()');
    await touch('touchStart', [[12, pb[0], pb[1]]]); await touch('touchEnd', []);
    await p.until("G.game.state === 'paused'", 3000).catch(() => {});
    check(await p.eval('G.game.state') === 'paused', 'and it still works after a press that never ended');
    await p.eval('G.game.resume(); 1');
    await sleep(500);
    // states nothing on the screen could answer are put right
    await p.eval('G.game.state = "inv"; 1');
    await p.until('G.game.state === "playing"', 4000).catch(() => {});
    check(await p.eval('G.game.state') === 'playing', 'a bag that is "open" with no bag on screen is closed by itself');
    await p.eval('G.game.state = "resuming"; 1');
    await p.until('G.game.state === "playing"', 4000).catch(() => {});
    check(await p.eval('G.game.state') === 'playing', 'so is a resume that never finished');
    await p.eval('G.game.state = "paused"; G.ui.clearScreen(); 1');
    await p.until('G.game.state === "playing"', 4000).catch(() => {});
    check(await p.eval('G.game.state') === 'playing', 'and a pause with no menu');
    await touch('touchStart', [[13, pb[0], pb[1]]]); await touch('touchEnd', []);
    await p.until("G.game.state === 'paused'", 3000).catch(() => {});
    check(await p.eval('G.game.state') === 'paused', 'and the pause button still answers after all that');
    await p.eval('G.game.resume(); 1');
    await sleep(500);
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
    await p.close();
    // the guide on a phone: the card has its own buttons, a finger passes every goal with them, and the goals name the on-screen buttons
    const t = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`);
    await t.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await t.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false });
    await t.until("window.G && G.game && G.game.state === 'title' && window.__mobile", 90000);
    await t.booted();
    await t.eval("G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.Lobby.enter(); G.ui.clearScreen(); G.game.state = 'playing'; G.Guide.restart(); 1");
    await t.until("G.game.state === 'playing' && !!document.querySelector('#guide.on button[data-a=skip]')", 30000);
    await sleep(500);
    const tap = async (sel) => {
      const pt = await t.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; })()`);
      if (!pt) return false;
      await t.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 21, x: pt[0], y: pt[1] }] });
      await t.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      return true;
    };
    const seen = [], badWords = /ホイール|マウス|クリック|Esc|Enter|WASD|Shift|Ctrl|Space/;
    let bad = [], noBtn = 0, total = 0;
    for (let i = 0; i < 40; i++) {
      const g = await t.eval("JSON.stringify({ s: G.Guide.state(), txt: (document.querySelector('#guide.on') || {}).innerText || '' })").then(JSON.parse);
      if (!g.s.step) break;
      total = g.s.n; if (!seen.includes(g.s.step)) seen.push(g.s.step);
      // (the line of the key held to skip is not shown on a phone: innerText leaves it out)
      if (badWords.test(g.txt)) bad.push(g.s.step + ': ' + (g.txt.match(badWords) || [])[0]);
      if (!(await tap('#guide.on button[data-a=skip]'))) noBtn++;
      for (let j = 0; j < 12; j++) { await sleep(120); if ((await t.eval('G.Guide.state().step')) !== g.s.step) break; }
    }
    check(total > 0 && seen.length === total && !(await t.eval('G.Guide.state().step')), 'a phone can tap its way past every goal of the guide (' + seen.length + ' of ' + total + ')');
    check(noBtn === 0, 'every goal has a button to tap');
    check(!bad.length, 'no goal names a mouse or a key a phone does not have ' + bad.join(' | '));
    check(!t.errs.length, 'no errors in the guide ' + t.errs.slice(0, 3).join(' | ').slice(0, 500));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nMOBILE TEST FAILED (${fails.length})` : '\nMOBILE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
