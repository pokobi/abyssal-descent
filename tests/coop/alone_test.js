'use strict';
// The ping and the chat alone (js/coop/team.js), with the network off - nothing to send them to: in the hall of descent, in a run (a spot,
// a foe followed, danger by two quick presses, the marks going in time), back in the hall with the guide's card up (Enter, the wheel and
// H do what they always do) and on a phone (the short calls behind their button). The key settings name the ping without a word of co-op; the
// pause menu alone says the keys and nothing of teammates; Enter never stops the game nor opens over a menu.
//   COOP_PORT=n node tests/coop/alone_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8871, ORIGIN = `http://127.0.0.1:${PORT}`;
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const PREP = `try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {}
  G.game.debug = true;
  window.play = () => { if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } return 1; };
  window.key = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); return 1; };
  window.typed = (code) => { document.getElementById('coop-chatin').dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true })); return 1; };
  window.marks = () => [...document.querySelectorAll('#coop-marks .cm')].map((e) => e.textContent);
  window.chat = () => (document.getElementById('coop-chat') || {}).textContent || '';
  window.aim = (c) => { const P = G.player, o = G.camera.position; const dx = c.x - o.x, dy = c.y - o.y, dz = c.z - o.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); return 1; };
  window.wheel = () => { const I = G.input, was = I.locked; I.locked = true; window.dispatchEvent(new MouseEvent('mousedown', { button: 1, bubbles: true })); window.dispatchEvent(new MouseEvent('mouseup', { button: 1, bubbles: true })); I.locked = was; return 1; }; 1`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const open = async (q) => {
    const p = await ch.page(`${ORIGIN}/index.html?hall=1&net=off&${q}`);
    await p.until('window.G && G.Coop && G.Lobby && G.Lobby.active && G.game.stage === "lobby"', 150000);
    await p.booted(); await p.eval(PREP); return p;
  };
  // a key pressed while playing, until the game has read it (a frame between the press and the read can be lost on a busy machine)
  const press = async (p, code, cond) => { for (let i = 0; i < 6; i++) { await p.eval(`play(); key('${code}')`); await p.frames(3); if (await p.eval(cond)) return true; } return false; };
  try {
    const p = await open('pc=1');
    check(await p.eval("!G.Coop.net && G.input.BIND_LIST.some((b) => b[0] === 'ping' && b[1] === '📍 ピン') && !G.input.BIND_LIST.some((b) => /協力/.test(b[1])) && G.BIND.ping.includes('KeyH')"), 'alone, no line: the ping is in the key settings by its plain name');
    // ---- the hall alone ----
    const m0 = await p.eval('marks().length');
    check(await press(p, 'KeyH', `marks().length > ${m0}`), 'the hall alone: H pings ' + await p.eval('JSON.stringify(marks())'));
    await p.eval("play(); key('Enter'); 1");
    check(await p.eval("G.Coop.chatting === true && G.game.state === 'playing' && document.getElementById('coop-chatin').style.display === 'block'"), 'the hall alone: Enter opens the chat, the game goes on');
    await p.eval("document.getElementById('coop-chatin').value = 'ひとりの言葉'; typed('Enter'); 1");
    check(await p.eval("!G.Coop.chatting && chat().includes('ひとりの言葉') && G.game.state === 'playing'"), 'what is typed is in your own record, the box shut ' + await p.eval('chat()'));
    await p.eval("key('Enter'); typed('Digit1'); 1");
    check(await p.eval("!G.Coop.chatting && chat().includes('了解')"), 'a short call by its number alone');
    // Enter over a menu: the menu's (no chat opened behind it)
    await p.eval("G.game.state = 'modal'; key('Enter'); 1");
    check(await p.eval('!G.Coop.chatting'), 'Enter with a screen up does not open the chat');
    // the pause menu alone: the keys, nothing of teammates
    await p.eval("play(); G.ui.pause(); 1");
    const pz = await p.eval("document.getElementById('screens').textContent");
    check(/ピン/.test(pz) && /チャット/.test(pz) && !/起こす|蘇生|仲間|時間が止まらない/.test(pz) && !(await p.eval("!!document.querySelector('#screens .coop-stats')")), 'the pause menu alone says the keys, nothing of teammates');
    await p.eval("G.ui.clearScreen(); play(); 1");
    // ---- a run alone ----
    await p.eval("G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.running();
    await p.eval('play(); 1');
    await p.eval("(() => { const P = G.player, f = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); window.__foe = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, P.pos.clone().addScaledVector(f, 7), { noSplit: true }); })(); 1");
    await p.until("window.__foe.state !== 'spawn'", 15000).catch(() => {});
    await p.eval("G.game.dev = { god: true, speed: 1, freeze: true }; play(); aim(window.__foe.centerPos()); 1");
    await p.frames(3);
    const blocked = await p.eval("(() => { const c = window.__foe.centerPos(), o = G.camera.position.clone(), d = c.clone().sub(o), l = d.length(); d.normalize(); return !!G.world.raycast(o, d, l); })()");
    const name = await p.eval('window.__foe.def.name');
    const hit = await press(p, 'KeyH', `marks().some((t) => t.includes(${JSON.stringify(name)}))`);
    check(hit || blocked, `a run alone: a foe pinged is named (${name}${blocked ? ', a wall between this time' : ''})`);
    if (hit) {
      const xy = "(() => { const e = [...document.querySelectorAll('#coop-marks .cm')].find((m) => m.textContent.includes(" + JSON.stringify(name) + ")); const r = e.getBoundingClientRect(); return r.left + r.width / 2; })()";
      const x0 = await p.eval(xy);
      await p.eval("window.__foe.pos.x += 2.5; window.__foe.pos.z += 2.5; 1"); await p.frames(4);
      const x1 = await p.eval(xy);
      check(Math.abs(x1 - x0) > 8, `its mark follows the foe (${Math.round(x0)} -> ${Math.round(x1)} px)`);
    }
    await p.eval('G.game.dev = { god: true, speed: 1 }; 1');
    // danger: two presses quickly
    await p.eval("play(); G.player.pitch = -0.5; G.player.yaw += 1; 1");
    let dg = false;
    for (let i = 0; i < 5 && !dg; i++) { await p.eval("G.input.pressed.KeyH = true; key('KeyH'); 1"); await p.frames(2); await p.eval("G.input.pressed.KeyH = true; key('KeyH'); 1"); await p.frames(3); dg = await p.eval("marks().some((t) => t.includes('危険'))"); }
    check(dg, 'two quick presses: danger ' + await p.eval('JSON.stringify(marks())'));
    await p.gameFor(11);
    check(await p.eval('marks().length === 0'), 'the marks go in time ' + await p.eval('JSON.stringify(marks())'));
    await p.eval("play(); key('Enter'); 1");
    check(await p.eval("G.Coop.chatting && G.game.state === 'playing'"), 'a run alone: Enter opens the chat, the game goes on');
    const t0 = await p.eval('G.game.time'); await p.frames(10); const t1 = await p.eval('G.game.time');
    check(t1 > t0, `the world goes on while typing (${t0} -> ${t1})`);
    await p.eval("typed('Escape'); 1");
    check(await p.eval('!G.Coop.chatting'), 'Escape shuts the box');
    // ---- the guide's card up in the hall: the chat and the ping are as ever ----
    await p.eval("G.game.dev = null; G.Lobby.enter(); play(); G.Guide.restart(); 1");
    await p.until("G.game.stage === 'lobby' && G.Guide.state().step === 'class'", 30000).catch(() => {});
    await p.eval('play(); 1'); await p.frames(3);
    check(await p.eval("G.Guide.state().step === 'class'"), 'the guide: its goal is up in the hall');
    await p.eval("play(); key('Enter'); 1");
    check(await p.eval("G.Coop.chatting === true && G.game.state === 'playing'"), 'the guide up: Enter opens the chat');
    await p.eval("typed('Escape'); 1");
    check(await p.eval('!G.Coop.chatting'), 'the guide up: Escape shuts the box');
    let n0 = await p.eval('marks().length');
    let wp = false;
    for (let i = 0; i < 5 && !wp; i++) { await p.eval('play(); wheel(); 1'); await p.frames(4); wp = await p.eval(`marks().length > ${n0}`); }
    check(wp, 'the guide up: the wheel pings');
    // (a press soon after the last ping is the danger call, which takes that ping's place: a moment between them)
    await sleep(700);
    n0 = await p.eval('marks().length');
    check(await press(p, 'KeyH', `marks().length > ${n0}`), 'the guide up: H pings');
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | '));
    p.close();
    // ---- a phone ----
    const m = await open('mobile=1');
    await m.eval('play(); 1'); await sleep(600);
    check(await m.eval("(() => { const b = document.getElementById('coop-qbtn'), q = document.querySelector('[data-id=ping]'); return !!b && getComputedStyle(b).display !== 'none' && (!!q && getComputedStyle(q).display !== 'none') === !!G.save.data.settings.mPing; })()"), 'a phone alone: the calls\' button is there, the ping\'s when asked for');
    // (two quick taps on the empty view ping: where no button lies - a small window has the hall's bar and the round buttons over much of
    // it - and a moment between, for the hands to be free again after a screen)
    const tap2 = async (x, y) => { for (let k = 0; k < 2; k++) { await m.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 31, x, y }] }); await sleep(40); await m.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(90); } };
    await m.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const mn0 = await m.eval('marks().length'), spots = await m.eval("(() => { const L = [], ok = (x, y) => (document.elementFromPoint(x, y) || {}).id === 'm-look'; for (let v = 0.24; v < 0.8; v += 0.06) for (let u = 0.4; u < 0.8; u += 0.04) { const x = innerWidth * u, y = innerHeight * v; if ([[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]].every((d) => ok(x + d[0], y + d[1]))) L.push([x, y]); } return JSON.stringify(L); })()").then(JSON.parse); let tp = false;
    for (let i = 0; i < 4 && !tp && spots.length; i++) { const at = spots[Math.floor(spots.length * (i + 0.5) / 4)]; await m.eval('play(); 1'); await sleep(400); await tap2(at[0], at[1]); await sleep(500); tp = await m.eval(`marks().length > ${mn0}`); }
    check(tp, 'two quick taps ping (' + spots.length + ' free spots)');
    await m.eval("document.getElementById('coop-qbtn').dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); 1");
    check(await m.eval("getComputedStyle(document.getElementById('coop-qmenu')).display !== 'none'"), 'its calls open');
    await m.eval("document.querySelector('#coop-qmenu [data-q=\"3\"]').dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); 1");
    check(await m.eval("chat().includes('助けて') && getComputedStyle(document.getElementById('coop-qmenu')).display === 'none'"), 'a call picked is in your own record ' + await m.eval('chat()'));
    check(!m.errs.length, 'no errors on the phone ' + m.errs.slice(0, 3).join(' | '));
  } catch (e) { check(false, 'ERR ' + e.message); } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nALONE TEST FAILED (${fails.length})` : '\nALONE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
