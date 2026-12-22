'use strict';
// The calls' wheel (js/coop/callwheel.js): the ping's key held brings up the ring of the six calls, the mouse pushed toward one picks it,
// letting go sends it; let go in the middle sends nothing; a short press is still the ping (twice quickly: danger); the wheel slows
// nothing and the view does not turn under it; with the pointer out (Alt held) the pointer steers it. Alone, the call is written in your
// own log; with two, it reaches the other.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9975;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const keyOf = (p) => (type, code, mods) => p.send('Input.dispatchKeyEvent', { type, code, key: code.startsWith('Alt') ? 'Alt' : code.replace(/^Key/, '').toLowerCase(), windowsVirtualKeyCode: code.startsWith('Alt') ? 18 : code.charCodeAt(3), modifiers: mods || 0, location: code === 'AltLeft' ? 1 : 0 });
  // the mouse pushed: as the locked mouse moves it, a little every frame
  const push = (p, dx, dy) => p.eval(`(() => { let n = 0; const f = () => { G.input.mx += ${dx}; G.input.my += ${dy}; if (++n < 10) requestAnimationFrame(f); }; f(); return 1; })()`);
  try {
    // ---------------- alone (a run on the one page) ----------------
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.send('Page.bringToFront');
    const J = async (expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
    await p.eval(`G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true;
      G.input.requestLock = () => { if (!G.input.locked) { G.input.locked = true; G.emit('lockchange', true); } };
      G.input.exitLock = () => { if (G.input.locked) { G.input.locked = false; G.emit('lockchange', false); } };
      G.renderer.compile = () => {}; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1`);
    await p.running();
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.input.requestLock(); 1"); await sleep(600);
    const key = keyOf(p);
    const st = "const C = G.Coop.CallWheel; return { open: C.isOpen(), sel: C.sel(), marks: document.querySelectorAll('#coop-marks .cm').length, danger: [...document.querySelectorAll('#coop-marks .cm b')].some((b) => b.textContent === '危険！'), log: document.getElementById('coop-chat').textContent, yaw: G.player.yaw, ets: G.game.enemyTimeScale, ts: G.game.timeScale, el: !!document.querySelector('#iwheel.cw') };";
    // (held: until the wheel is up - a frame held up on a busy machine brings it later than its quarter second)
    const up = () => p.until('G.Coop.CallWheel.isOpen()', 4000).catch(() => {}).then(() => sleep(120));
    // a short press: the ping, no wheel
    const s0 = await J(st);
    // (waited for, not timed: on a busy machine the frame that sees the key comes late; what the page was doing is printed if none comes)
    const busy = () => p.eval("new Promise((r) => { const t = []; let l = performance.now(); const f = () => { const n = performance.now(); t.push(Math.round(n - l)); l = n; if (t.length < 8) requestAnimationFrame(f); else r(JSON.stringify({ state: G.game.state, chat: !!G.Coop.chatting, keys: Object.keys(G.input.keys).filter((k) => G.input.keys[k]), frames: t })); }; requestAnimationFrame(f); })").catch(String);
    await key('rawKeyDown', 'KeyH'); await sleep(80); await key('keyUp', 'KeyH');
    await p.until(`document.querySelectorAll('#coop-marks .cm').length > ${s0.marks}`, 4000).catch(() => {});
    const s1 = await J(st);
    if (s1.marks !== s0.marks + 1) console.log('no ping:', await busy());
    check(s1.marks === s0.marks + 1 && !s1.open && !s1.el, 'a short press of H: a ping, no wheel ' + JSON.stringify([s0.marks, s1.marks]));
    // twice quickly: danger
    // (a frame held up longer than the two presses takes them as one: tried again once)
    let dg = false;
    for (let i = 0; i < 6 && !dg; i++) {
      await sleep(700);
      await key('rawKeyDown', 'KeyH'); await sleep(60); await key('keyUp', 'KeyH'); await sleep(90);
      await key('rawKeyDown', 'KeyH'); await sleep(60); await key('keyUp', 'KeyH'); await sleep(300);
      dg = (await J(st)).danger;
    }
    if (!dg) console.log('no danger:', await busy());
    check(dg, 'pressed twice quickly: danger');
    await p.eval("document.querySelectorAll('#coop-marks .cm').forEach((e) => e.remove()); 1");
    // held: the wheel; pushed right and down; let go: the call (こっちへ, the third, down right) in the log, no ping
    await key('rawKeyDown', 'KeyH'); await up();
    const h1 = await J(st);
    check(h1.open && h1.el && h1.sel === -1, 'H held: the wheel comes up, nothing picked yet ' + JSON.stringify({ open: h1.open, sel: h1.sel }));
    check(h1.ets === 1 && h1.ts === 1, 'the wheel slows nothing ' + JSON.stringify([h1.ets, h1.ts]));
    await push(p, 14, 9); await sleep(400);
    const h2 = await J(st);
    check(h2.sel === 2 && h2.yaw === h1.yaw, 'the mouse pushed right and down picks こっちへ, and the view does not turn ' + JSON.stringify({ sel: h2.sel, yaw: [h1.yaw, h2.yaw] }));
    const names = await J("return [...document.querySelectorAll('#iwheel.cw .iw-it b')].map((b) => b.textContent);");
    check(names.join() === '了解,待って,こっちへ,助けて,ありがとう,先に行く', 'the six calls round the ring ' + names.join());
    await key('keyUp', 'KeyH'); await sleep(300);
    const h3 = await J(st);
    check(!h3.open && !h3.el && /こっちへ/.test(h3.log) && h3.marks === 0, 'let go: the call written in your own log, no ping ' + JSON.stringify({ open: h3.open, marks: h3.marks, log: h3.log.slice(-40) }));
    // held and let go in the middle: nothing
    await key('rawKeyDown', 'KeyH'); await up(); await key('keyUp', 'KeyH'); await sleep(300);
    const h4 = await J(st);
    check(!h4.open && h4.log === h3.log && h4.marks === 0, 'let go in the middle: nothing sent, no ping');
    // Alt held, the pointer out: the pointer steers it (straight down: 助けて)
    await key('rawKeyDown', 'AltLeft', 1); await sleep(300);
    check(await p.eval('!!G.input.free'), 'Alt held: the pointer out');
    await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 800, y: 450 + 150, button: 'none', modifiers: 1 });
    await key('rawKeyDown', 'KeyH', 1); await up();
    await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 801, y: 450 + 152, button: 'none', modifiers: 1 }); await sleep(200);
    const a1 = await J(st);
    await key('keyUp', 'KeyH', 1); await sleep(300); await key('keyUp', 'AltLeft'); await sleep(300);
    const a2 = await J(st);
    check(a1.open && a1.sel === 3 && /助けて/.test(a2.log), 'with the pointer out, the pointer steers it: 助けて ' + JSON.stringify({ sel: a1.sel }));
    // a menu over it closes it, sending nothing
    await key('rawKeyDown', 'KeyH'); await up();
    await push(p, 0, -15); await sleep(300);
    await p.eval("G.game.state = 'paused'; G.ui.pause(); 1"); await sleep(400);
    const m1 = await J(st);
    await key('keyUp', 'KeyH'); await sleep(200);
    const m2 = await J(st);
    check(!m1.open && !m1.el && m2.log === a2.log, 'the pause menu over it: the wheel goes, nothing sent');
    const errs = p.errs.filter((e) => !/favicon/i.test(e));
    check(!errs.length, 'no errors (alone) ' + errs.slice(0, 3).join(' | ').slice(0, 600));
    await p.close();

    // ---------------- two: the call reaches the other ----------------
    const q = '&local=1&lat=30&jit=10', room = 'W' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    // (nothing drawn: a slow frame on a busy machine lets the shared game step the world itself, and that lets go of the held key)
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.sfx.setVolume && G.sfx.setVolume(0); 1';
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await g.eval('G.game.dev = { god: true, speed: 1 }; G.game.debug = true; G.ui.clearScreen(); G.game.state = "playing"; 1');
    await g.send('Page.bringToFront');
    await g.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(1500);
    const gk = keyOf(g);
    await g.eval('G.ui.clearScreen(); G.game.state = "playing"; 1');
    // (the wheel is up on the first frame past its hold, and a page beside another has few frames: waited for, not timed)
    await gk('rawKeyDown', 'KeyH'); await g.until('G.Coop.CallWheel.isOpen()', 8000).catch(() => {}); await sleep(200);
    // straight up: 了解
    await push(g, 0, -15); await g.until('G.Coop.CallWheel.sel() === 0', 5000).catch(() => {});
    const gs = await g.eval('G.Coop.CallWheel.sel()');
    await gk('keyUp', 'KeyH'); await sleep(300);
    await h.until("document.getElementById('coop-chat').textContent.includes('了解')", 6000).catch(() => {});
    const hl = await h.eval("document.getElementById('coop-chat').textContent");
    check(gs === 0 && /Guest/.test(hl) && /了解/.test(hl), 'two in a room: the guest\'s call (了解) reaches the host ' + JSON.stringify({ sel: gs, log: hl.slice(-60) }));
    // Alt held: the team-mate's card opens their equipment; without Alt it takes no click
    await g.eval('G.input.requestLock = () => { if (!G.input.locked) { G.input.locked = true; G.emit("lockchange", true); } }; G.input.exitLock = () => { if (G.input.locked) { G.input.locked = false; G.emit("lockchange", false); } }; G.ui.clearScreen(); G.game.state = "playing"; G.input.requestLock(); 1');
    await sleep(300);
    const card = JSON.parse(await g.eval("JSON.stringify((() => { const e = document.querySelector('#coop-hud .ch-p'); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, getComputedStyle(e).pointerEvents]; })())"));
    await gk('rawKeyDown', 'AltLeft', 1); await sleep(300);
    const pe = await g.eval("getComputedStyle(document.querySelector('#coop-hud .ch-p')).pointerEvents");
    // (where it stands now: the column it is in moves as other cards come into it)
    const now = JSON.parse(await g.eval("JSON.stringify((() => { const b = document.querySelector('#coop-hud .ch-p').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })())"));
    if (card) for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await g.send('Input.dispatchMouseEvent', { type, x: now[0], y: now[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1, modifiers: 1 });
    await sleep(500);
    const insp = await g.eval("document.documentElement.classList.contains('insp-on')");
    await gk('keyUp', 'AltLeft'); await sleep(200);
    check(card && card[2] === 'none' && pe === 'auto' && insp, 'Alt held: a team-mate\'s card opens their equipment (no click without Alt) ' + JSON.stringify({ card, now, pe, insp }));
    await g.eval('G.Coop.Inspect && G.Coop.Inspect.close(true); 1');
    const errs2 = [...h.errs, ...g.errs].filter((e) => !/favicon/i.test(e));
    check(!errs2.length, 'no errors (two) ' + errs2.slice(0, 3).join(' | ').slice(0, 600));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nCALL WHEEL TEST FAILED (${fails.length})` : '\nCALL WHEEL TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
