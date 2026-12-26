'use strict';
// Keys, the pointer's hold and the screens over the play, where one thing comes in the middle of another (input.js, freeptr.js, game.js,
// ui.js, invui.js, hudextra.js, player.js):
//  - the pointer lock comes late: the bag shut and opened again at once, a screen right after another: the late lock is let go, the screen stays
//  - and it goes late: a chest emptied by E before the pointer is out, over and over: back in play, no pause menu
//  - a tap of Alt too short for the browser: the game goes on, no pause menu
//  - closing the page is asked about with the bag open and while the view comes back, too
//  - the key settings taken away while a key is waited for: I pauses again; the status sheet of the pause menu taken away: Esc is not its own any more
//  - Q / E turn the bag's tabs, but not the one that is bound to moving; the keys shown are the ones that work
//  - crouch as a toggle: a pile driver does not leave you crouched
//  - what a run left to show (its gains, the anomaly's card) is gone with it; a bag open as you fall is shut
// Headless Chrome gives no pointer lock: a stand-in gives and takes it as late as a browser does (PL.lag).
//   COOP_PORT=n node tests/keys_ui_test.js   (the browser on n+1)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9911;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    const J = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); 1");
    await p.eval(`(() => {
      window.PL = { el: null, lag: 150, asks: 0 };
      const say = () => document.dispatchEvent(new Event('pointerlockchange'));
      Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => PL.el });
      G.input.el.requestPointerLock = () => { PL.asks++; setTimeout(() => { PL.el = G.input.el; say(); }, PL.lag); return Promise.resolve(); };
      document.exitPointerLock = () => { setTimeout(() => { if (PL.el) { PL.el = null; say(); } }, 40); };
      window.kd = (code, up) => { const e = new KeyboardEvent(up ? 'keyup' : 'keydown', { code, key: code, bubbles: true, cancelable: true }); (document.activeElement || document.body).dispatchEvent(e); return e.defaultPrevented; };
      window.st = () => ({ state: G.game.state, locked: G.input.locked, held: !!PL.el, bag: G.InvUI.isOpen(), pause: !!document.querySelector('#screens #p-resume'), scr: !!document.querySelector('#screens > *') });
      // in play with the pointer held, nothing up
      window.play = () => { G.ui.statusOverlay(false); if (G.InvUI.isOpen()) G.InvUI.close(); G.ui.clearScreen(); G.game.escCloseT = 0; G.game.state = 'playing'; PL.el = G.input.el; say(); return 1; };
      return 1; })()`);
    await p.eval("G.Classes.remember('soldier'); G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.until('!!G.game.run && !G.game.run.lobby && !!G.world', 60000);
    await p.running(null, 90000);
    await p.eval("G.game.dev = Object.assign(G.game.dev || {}, { god: true, speed: 1 }); G.enemies.clear(); 1");
    const play = async () => { await p.eval('play()'); await p.frames(3); };
    await play(); await sleep(400);
    const s0 = await J('return st();');
    check(s0.state === 'playing' && s0.locked && !s0.scr, 'in play, the pointer held ' + JSON.stringify(s0));

    // ---- the lock that comes late ----
    await p.eval("kd('Tab'); kd('Tab', 1); 1"); await sleep(400);
    let s = await J('return st();');
    check(s.bag && s.state === 'inv' && !s.locked, 'Tab: the bag, the pointer free ' + JSON.stringify(s));
    await p.eval("kd('Tab'); kd('Tab', 1); kd('Tab'); kd('Tab', 1); 1");
    check((await J('return st();')).bag, 'shut and opened again at once: the bag is up');
    await sleep(900);
    s = await J('return st();');
    check(s.bag && s.state === 'inv' && !s.locked && !s.held, 'the lock asked for in between is let go as it comes: the pointer is free over the bag ' + JSON.stringify(s));
    await p.eval("kd('Tab'); kd('Tab', 1); 1"); await sleep(900);
    s = await J('return st();');
    check(!s.bag && s.state === 'playing' && s.locked, 'shut: back in play, the pointer held ' + JSON.stringify(s));
    await p.eval("G.game.modal('A', 'a', [{ icon: 'A', label: 'one', onPick: () => {} }]); 1"); await sleep(300);
    await p.eval("G.game.resume(); G.game.modal('B', 'b', [{ icon: 'B', label: 'two', onPick: () => {} }]); 1"); await sleep(900);
    s = await J('return st();');
    check(s.state === 'modal' && s.scr && !s.locked && !s.held, 'a screen right after another stays up, the pointer free ' + JSON.stringify(s));

    // ---- the lock that goes late: a chest opened and emptied by E pressed again and again ----
    // (as a browser has it: a lock asked for while the old one is on its way out is given at once, and lost with it)
    await p.eval(`(() => {
      window.PL2 = { req: G.input.el.requestPointerLock }; const say = () => document.dispatchEvent(new Event('pointerlockchange'));
      G.input.el.requestPointerLock = function () { if (PL.el) { PL.asks++; setTimeout(say, 0); return Promise.resolve(); } return PL2.req.apply(this, arguments); };
      window.PSEEN = 0; PL2.iv = setInterval(() => { if (document.querySelector('#screens #p-resume')) PSEEN++; }, 10); return 1; })()`);
    for (const [n, gap] of [[1, 0], [1, 15], [1, 60], [3, 20], [4, 90]]) {
      await play(); await sleep(150);
      await p.eval(`(async () => { const w = (ms) => new Promise((f) => setTimeout(f, ms)); PSEEN = 0;
        for (let i = 0; i < ${n}; i++) { const P = G.player, box = G.Inv.container(6, 4, '宝箱', 'chest'); if (G.game.state === 'playing' || G.game.state === 'resuming') { G.game.state = 'playing'; G.InvUI.open(box, { type: 'chest', pos: P.pos.clone(), cont: box }); }
          await w(${gap}); kd('KeyE'); kd('KeyE', 1); await w(${gap}); } return 1; })()`);
      await sleep(1300);
      const q = await J('return Object.assign(st(), { seen: PSEEN });');
      check(!q.bag && q.state === 'playing' && q.locked && !q.pause && !q.seen, `a chest emptied at once by E, ${n} time(s), ${gap} ms apart: back in play, no pause menu ` + JSON.stringify(q));
    }
    await p.eval('clearInterval(PL2.iv); G.input.el.requestPointerLock = PL2.req; 1');

    // ---- a short tap of Alt ----
    await play(); await sleep(200);
    await p.eval("kd('AltLeft'); kd('AltLeft', 1); 1"); await sleep(1100);
    s = await J('return st();');
    check(s.state === 'playing' && s.locked && !s.pause, 'a tap of Alt: the game goes on, the pointer held ' + JSON.stringify(s));

    // ---- the page closed: asked about ----
    const ask = await J(`const was = G.game.state, r = {}; for (const k of ['playing', 'paused', 'buff', 'inv', 'resuming', 'title', 'dead']) { G.game.state = k; const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); r[k] = e.defaultPrevented; } G.game.state = was; return r;`);
    check(ask.playing && ask.paused && ask.buff && ask.inv && ask.resuming && !ask.title && !ask.dead, 'closing the page is asked about in play, with the bag open and as the view comes back ' + JSON.stringify(ask));

    // ---- the key settings and the status sheet taken away ----
    await play();
    const cap = await J("G.game.state = 'paused'; G.ui.keyConfig(() => {}); document.querySelector('#screens .kc-btn').click(); return G.input.capturing;");
    await play();
    await p.eval("kd('KeyI'); kd('KeyI', 1); 1"); await sleep(300);
    s = await J('return Object.assign(st(), { cap: G.input.capturing });');
    check(cap === true && s.cap === false && s.pause && s.state === 'paused', 'the key settings taken away while a key was waited for: I pauses ' + JSON.stringify(s));
    await p.eval("document.querySelector('#screens #p-status').click(); 1"); await sleep(300);
    const sheet = await J("return !!document.querySelector('#status-overlay:not(.hidden) #st-back');");
    await p.eval("G.game.state = 'modal'; G.ui.clearScreen(); G.ui.statusOverlay(false); G.ui.screen('<div class=\"panel\" id=\"zz\">over</div>'); 1"); await sleep(100);
    await p.eval("kd('Escape'); kd('Escape', 1); 1"); await sleep(300);
    const over = await J("return { zz: !!document.querySelector('#screens #zz'), pause: !!document.querySelector('#screens #p-resume') };");
    check(sheet && over.zz && !over.pause, 'the status sheet taken away: Esc brings no pause menu over the screen that is up ' + JSON.stringify(over));

    // ---- the bag's tabs ----
    const tab = "(document.querySelector('.iv-tabs .on') || { dataset: {} }).dataset.tab", keys = "[...document.querySelectorAll('.iv-tabk kbd')].map((x) => x.textContent).join('')";
    const turn = async () => J(`const r = { keys: ${keys}, t: [${tab}] }; for (const c of ['KeyE', 'KeyE', 'KeyQ']) { kd(c); kd(c, 1); r.t.push(${tab}); } return r;`);
    await play(); await p.eval("G.InvUI.open(null); 1"); await sleep(300);
    const t1 = await turn();
    check(t1.keys === 'QE' && t1.t[1] !== t1.t[0] && t1.t[2] !== t1.t[1] && t1.t[3] === t1.t[1], 'E: the next tab, Q: the one before ' + JSON.stringify(t1));
    await play();
    await p.eval("window._k0 = JSON.stringify(G.save.data.settings.keys || {}); G.save.data.settings.keys = Object.assign({}, G.save.data.settings.keys, { forward: ['KeyE', null], interact: ['KeyF', null] }); G.input.applyBinds(); G.InvUI.open(null); 1"); await sleep(300);
    const t2 = await turn();
    check(t2.keys === 'Q' && t2.t[1] === t2.t[0] && t2.t[2] === t2.t[0] && t2.t[3] !== t2.t[0], 'E walks: only Q turns the tabs, and only Q is shown ' + JSON.stringify(t2));
    await play();
    await p.eval("G.save.data.settings.keys = JSON.parse(_k0); G.input.applyBinds(); 1");

    // ---- crouch as a toggle, the pile driver ----
    await p.eval("window._ct = G.save.data.settings.crouchToggle; G.save.data.settings.crouchToggle = true; const P = G.player; P.crouchToggle = false; P.pileCd = 0; P.pos.y += 6; P.vel.set(0, 0, 0); P.grounded = false; 1");
    await p.frames(3);
    await p.eval("kd(G.BIND.crouch[0]); 1"); await p.frames(3);
    const pile = await J('return !!G.player.pileState || G.player.pileCd > 0;');
    await p.eval("kd(G.BIND.crouch[0], 1); 1");
    await p.gameFor(2);
    const cr = await J('return { tg: !!G.player.crouchToggle, cr: !!G.player.crouching, gr: !!G.player.grounded };');
    check(pile && cr.gr && !cr.tg && !cr.cr, 'crouch as a toggle: up again after a pile driver ' + JSON.stringify({ pile, ...cr }));
    await p.eval("kd(G.BIND.crouch[0]); 1"); await p.frames(3); await p.eval("kd(G.BIND.crouch[0], 1); 1"); await p.gameFor(0.3);
    check(await J('return !!G.player.crouchToggle && !!G.player.crouching;'), 'on the ground the toggle crouches as before');
    await p.eval("G.player.crouchToggle = false; G.save.data.settings.crouchToggle = _ct; 1");

    // ---- what a run left to show ----
    await play();
    const g1 = await J("const B = G.BUFFS.filter((b) => b.name).slice(0, 3); G.game.quietUntil = 0; for (const b of B) G.ui.gain(b); G.HudX.anomalyAlert([G.Depth.ANOMS[0].id]); return { n: document.querySelectorAll('#gain-host > *').length, a: !!document.getElementById('anom-alert') };");
    await p.eval('G.game.clearScreenFx(); 1'); await sleep(1500);
    const g2 = await J("return { n: document.querySelectorAll('#gain-host > *').length, a: !!document.getElementById('anom-alert') };");
    check(g1.n > 0 && g1.a && g2.n === 0 && !g2.a, 'the gains and the anomaly\'s card go with the run ' + JSON.stringify([g1, g2]));

    // ---- felled with the bag open ----
    await play(); await p.eval("G.InvUI.open(null); 1"); await sleep(300);
    const b0 = await J('return st();');
    await p.eval('G.game.playerDied(); 1'); await sleep(300);
    s = await J('return st();');
    check(b0.bag && !s.bag && s.state === 'dead', 'felled with the bag open: it is shut ' + JSON.stringify(s));
    check(!p.errs.length, 'no errors on the page' + (p.errs.length ? ': ' + p.errs.slice(0, 3).join(' | ') : ''));
    await p.eval('G.game.debug = true; 1'); // (the "leave this page?" question is not for the test's end)
  } catch (e) { check(false, 'threw: ' + (e && e.stack || e)); }
  console.log(fails.length ? `KEYS UI TEST FAILED (${fails.length})` : 'KEYS UI TEST PASSED');
  try { ch.close(); } catch (e) { /* ignore */ }
  try { srv.close(); } catch (e) { /* ignore */ }
  process.exit(fails.length ? 1 : 0);
})();
