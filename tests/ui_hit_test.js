'use strict';
// What a press lands on: the buttons of the screens are hit where they are drawn, and a press is not lost on the way.
//  - nothing unseen lies over a screen: the bag put away (#inv-ui parked: its kind filter, its 整理 and すべて取る asked for the pointer
//    of themselves), the warm-up drawings (ui.js warmChoice, duel.js warm), the room's panel of a shared hall. For every button, card and
//    choice of a screen, the point at its middle and near its corners is that button (document.elementFromPoint);
//  - the screens checked so: the pause menu, settings, the key settings, a choice, the boon pick, the parts bench (組み立て / 繰り上げ),
//    the armour workshop and a stand's enchant re-roll, the pawn counter, the codex - each after the bag was opened on a corpse and on the
//    Tab view and put away;
//  - a screen built again (the same heading) does not come in again: no fade, no pop of its panel (UI.screen 'again'), so a second quick
//    press lands where the first did;
//  - a part of a screen drawn again during a press (UI.afterPress) waits: the press's click arrives on the button pressed;
//  - Alt held, a sign of the hall's row pressed and Alt let go before the mouse's button: the sign's screen opens (freeptr.js).
//   COOP_PORT=9894 node tests/ui_hit_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9894;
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
    await p.eval(`G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.bgm && G.bgm.setVolume && G.bgm.setVolume(0);
      // (the lock, stood in for, as lobby_bar_test does)
      G.input.requestLock = () => { if (!G.input.locked) { G.input.locked = true; G.emit('lockchange', true); } };
      G.input.exitLock = () => { if (G.input.locked) { G.input.locked = false; G.emit('lockchange', false); } };
      // every pressable thing of the screen: is the point at its middle (and a little in from its corners) the thing itself?
      window.HIT = (sel) => {
        const bad = [], n = { all: 0 };
        for (const el of document.querySelectorAll(sel || '#screens :is(button, .btn, .choice, .card, .choice-aside, [data-i], [data-r], [data-f], [data-slot], [data-tab])')) {
          if (el.disabled) continue;
          const r0 = el.getBoundingClientRect(); if (r0.width < 4 || r0.height < 4 || getComputedStyle(el).visibility === 'hidden') continue;
          // (the part of it that can be seen: inside the window and inside every box round it that clips what it holds - a list
          // scrolled, the rest of it out of sight below, is pressed where it shows, not where it is hidden)
          let L = Math.max(0, r0.left), T = Math.max(0, r0.top), R = Math.min(innerWidth, r0.right), B = Math.min(innerHeight, r0.bottom);
          for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
            const cs = getComputedStyle(a); if (!/auto|scroll|hidden|clip/.test(cs.overflowX + ' ' + cs.overflowY)) continue;
            const q = a.getBoundingClientRect(), ql = q.left + a.clientLeft, qt = q.top + a.clientTop;
            L = Math.max(L, ql); T = Math.max(T, qt); R = Math.min(R, ql + a.clientWidth); B = Math.min(B, qt + a.clientHeight);
          }
          // (one mostly out of sight is not counted: what shows of it is a sliver at the edge of its list)
          if (R - L < Math.min(12, r0.width * 0.5) || B - T < Math.min(12, r0.height * 0.5)) continue;
          const r = { left: L, top: T, width: R - L, height: B - T };
          n.all++;
          const pts = [[0.5, 0.5], [0.15, 0.25], [0.85, 0.25], [0.15, 0.75], [0.85, 0.75]];
          for (const [fx, fy] of pts) {
            const x = r.left + r.width * fx, y = r.top + r.height * fy;
            const at = document.elementFromPoint(x, y);
            if (!at || !(at === el || el.contains(at))) { bad.push({ el: (el.id || el.className || el.tagName).toString().slice(0, 40), fx, fy, at: at ? ((at.id ? '#' + at.id : '') + '.' + String(at.className).slice(0, 40)) : null }); break; }
          }
        }
        return { n: n.all, bad: bad.slice(0, 6) };
      };
      window.play = () => { G.ui.clearScreen(); if (G.InvUI.isOpen()) G.InvUI.close(); G.game.state = 'playing'; G.input.locked = true; return 1; };
      1`);
    await p.eval("G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(600);
    // (a PC page pauses at once headless: kept running here unless a test puts a screen up itself)
    await p.eval('play()');

    // ---- the bag opened on a corpse's things and on the Tab view, then put away: nothing of it takes a press any more
    await p.eval(`const IV = G.Inv, c = IV.container(6, 4, '亡骸', 'corpse'); c.items.push(IV.make('item', G.ITEMS[0].id, 1)); G.InvUI.open(c, { pos: G.player.pos.clone() }); 1`);
    await p.frames(3);
    await p.eval('G.InvUI.close(); play(); G.InvUI.open(null); 1'); await p.frames(3);
    await p.eval('G.InvUI.close(); play()'); await p.frames(2);
    const park = await J("const r = document.getElementById('inv-ui'); const kids = r ? [...r.querySelectorAll('button, .btn')].filter((b) => getComputedStyle(b).pointerEvents !== 'none').length : -1; return { parked: !!r && r.classList.contains('parked'), kids };");
    check(park.parked && park.kids === 0, 'the bag put away: parked, and none of its buttons takes the pointer ' + JSON.stringify(park));

    const screen = async (name, open) => {
      await p.eval('play()'); await p.eval(open); await p.frames(3); await sleep(380);
      // (cards turning in, a panel popping up: looked at once they stand still - a card half turned is not where it will be pressed)
      await p.until("[...document.querySelectorAll('#screens, #screens *')].every((e) => e.getAnimations().every((a) => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity))", 5000).catch(() => {});
      const h = await J('return HIT();');
      check(h.n > 0 && !h.bad.length, `${name}: every button is hit where it is drawn (${h.n}) ${JSON.stringify(h.bad)}`);
    };
    await screen('the pause menu', "G.game.state = 'paused'; G.ui.pause(); 1");
    await screen('the settings', "G.game.state = 'paused'; G.ui.settings(() => G.ui.pause()); 1");
    await screen('the key settings', "G.game.state = 'paused'; G.ui.keyConfig(() => G.ui.pause()); 1");
    await screen('a choice', "G.game.state = 'modal'; G.ui.choice('テスト', '説明', [{ icon: '1', label: 'ひとつ', onPick: () => {} }, { icon: '2', label: 'ふたつ', onPick: () => {} }], () => {}); 1");
    await screen('the boon pick', "G.game.offerBuffs(false); 1");
    await screen('the parts bench', "const P = G.player; P.parts = {}; for (const r of G.Parts.R) G.Inv.addParts(P, r, 4, true); G.game.run.coins = 99999; G.Parts.open(true); 1");
    // (the bench opens on the highest rarity held - every one is held here, and the highest has nothing above it to go up to: the
    // rarity below it picked, as one would)
    await p.eval("const R = G.Parts.R, b = document.querySelector(`#screens [data-r='${R[R.length - 2]}']`); if (b) b.click(); 1"); await p.frames(2);
    const up = await J("const b = document.getElementById('pb-up'); return { here: !!b, on: !!b && !b.disabled };");
    check(up.here && up.on, 'the bench: 繰り上げ is there and can be pressed ' + JSON.stringify(up));
    // (the 繰り上げ pressed as a player does - a real press where it is drawn - and taken: three parts of that rarity gone, one of the next come)
    const upHit = await J("const b = document.getElementById('pb-up'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };");
    if (upHit) {
      const c0 = await J("const R = G.Parts.R; return [G.Parts.count(R[R.length - 2]), G.Parts.count(R[R.length - 1]), G.Parts.NEED];");
      await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: upHit.x, y: upHit.y, button: 'none' });
      await p.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: upHit.x, y: upHit.y, button: 'left', clickCount: 1 });
      await p.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: upHit.x, y: upHit.y, button: 'left', clickCount: 1 });
      await p.frames(2);
      const c1 = await J("const R = G.Parts.R; return [G.Parts.count(R[R.length - 2]), G.Parts.count(R[R.length - 1])];");
      check(c1[0] === c0[0] - c0[2] && c1[1] === c0[1] + 1, `the bench: a press on 繰り上げ goes up a rarity (${JSON.stringify([c0, c1])})`);
    } else check(false, 'the bench: a press on 繰り上げ goes up a rarity (no button)');
    await screen('the parts bench, a kind picked', "(() => { const P = G.player; P.parts = {}; for (const r of G.Parts.R) G.Inv.addParts(P, r, 4, true); G.Parts.open(true); const b = document.querySelector('#screens [data-f]'); if (b) b.click(); return 1; })()");
    await screen('the armour workshop', "G.game.run.coins = 99999; G.Forge.open('ench'); 1");
    await screen('a stand’s enchant re-roll', "G.game.run.coins = 99999; const o = { price: 0, free: false }; G.Forge.rerollTargets().length ? G.Forge.standReroll(o, () => {}) : G.Forge.open('ench'); 1");
    await screen('the pawn counter', "G.Pawn && G.Pawn.open ? G.Pawn.open() : G.ui.pause(); 1");
    await screen('the codex', "G.game.state = 'paused'; G.codex.open(() => G.ui.pause()); 1");

    // ---- a screen built again: no coming in again
    await p.eval("play(); G.game.state = 'paused'; G.ui.settings(() => G.ui.pause()); 1"); await p.frames(2);
    const ag = await J("const s0 = document.querySelector('#screens > .screen'); const a0 = s0.classList.contains('again'); G.ui.settings(() => G.ui.pause()); const s = document.querySelector('#screens > .screen'), pn = s.querySelector('.panel'); return { a0, again: s.classList.contains('again'), anim: [s, pn].map((e) => e ? e.getAnimations().length : -1) };");
    check(!ag.a0 && ag.again && ag.anim.every((n) => n === 0), 'the same screen built again does not fade or pop in again ' + JSON.stringify(ag));

    // ---- a redraw during a press waits for it: the click arrives on the button pressed
    await p.eval(`play(); G.game.state = 'modal'; window.__hit = 0; window.__drawn = 0;
      G.input.exitLock(); // (as every screen does when it comes up: a press with the pointer locked is the game's, not a button's)
      const draw = () => { const s = G.ui.screen('<div class="panel"><h2>押し</h2><button class="btn" id="ht-b">押す</button></div>', 'dim'); s.querySelector('#ht-b').onclick = () => { __hit++; }; };
      window.HTdraw = draw; draw(); 1`);
    await p.frames(2); await sleep(350);
    const pt = await J("const r = document.getElementById('ht-b').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };");
    await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pt.x, y: pt.y, button: 'none' });
    await p.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
    const mid = await J("G.ui.afterPress(() => { __drawn++; HTdraw(); }); return { pressing: G.ui.pressing(), drawn: __drawn };");
    await p.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
    await sleep(100);
    const aft = await J('return { hit: __hit, drawn: __drawn };');
    check(mid.pressing && mid.drawn === 0 && aft.hit === 1 && aft.drawn === 1, 'a redraw asked for during a press waits; the click arrives, then it is drawn ' + JSON.stringify([mid, aft]));

    // ---- the hall: Alt held, a sign pressed, Alt let go before the mouse's button - its screen opens
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.toLobby ? G.game.toLobby() : null; 1");
    await p.until('G.Lobby && G.Lobby.active', 20000).catch(() => {});
    await sleep(800);
    await p.eval('play(); G.game.debug = true; 1'); await p.frames(3);
    const key = (type, code, alt) => p.send('Input.dispatchKeyEvent', { type, code, key: 'Alt', windowsVirtualKeyCode: 18, modifiers: alt ? 1 : 0, location: 1 });
    await key('rawKeyDown', 'AltLeft', true); await p.frames(3); await sleep(200);
    const sp = await J("const e = document.querySelector('#lbar .lb-i[data-id=codex] .lb-ic'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };");
    if (sp) {
      await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: sp.x, y: sp.y, button: 'none', modifiers: 1 });
      await p.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: sp.x, y: sp.y, button: 'left', clickCount: 1, modifiers: 1 });
      await key('keyUp', 'AltLeft', false);
      await p.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: sp.x, y: sp.y, button: 'left', clickCount: 1 });
      await sleep(400);
    }
    const cx = await J("return { codex: !!document.querySelector('#screens .codex'), free: G.input.free, st: G.game.state };");
    check(!!sp && cx.codex && !cx.free, 'Alt let go before the mouse: the sign’s screen still opens, and the hold is over ' + JSON.stringify([sp, cx]));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nUI HIT TEST FAILED (${fails.length})` : '\nUI HIT TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
