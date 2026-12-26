'use strict';
// The screens are not built again on a press: a button pressed on a screen (or the screen drawn again by a timer or the net) leaves the
// screen's root and the pressed button the same nodes, the list it sits in where it was scrolled, and what the press changed shown.
//  - each case opens a screen, scrolls the list round the button a little (if it has one), presses the button with the mouse where it is
//    drawn (a real press: Input.dispatchMouseEvent), and checks: the screen's root the same node, the pressed button the same node and
//    still in it, the list's scroll where it was (a tab put back to its top where the screen says so), and what the case looks at changed;
//  - cases with no press (a redraw from outside: the friends' screen opened again, a dialog of the shared game asked again, the pause
//    menu drawn again) check that the node named stays;
//  - pictures before and after each press: E:/dev-work/abyssal-descent/out/noredraw/ (NOREDRAW_OUT to change).
//   NOREDRAW_PORT=9870 node tests/noredraw_test.js     (the page on 9870, the browser's port 9871)
const path = require('path');
const fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.NOREDRAW_PORT || 9870;
const OUT = process.env.NOREDRAW_OUT || 'E:/dev-work/abyssal-descent/out/noredraw';
(async () => {
  try { fs.mkdirSync(OUT, { recursive: true }); } catch (e) { /* no pictures then */ }
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const fails = [], rows = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    let p = null, tag = '';
    const J = async (expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
    // a page of the game, in a run: the PC's (1600 x 900) or a phone's (?mobile=1, touch, 844 x 390)
    const boot = async (phone) => {
    p = await ch.page(`http://127.0.0.1:${PORT}/index.html?${phone ? 'mobile=1' : 'pc=1'}`);
    if (phone) await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.send('Emulation.setDeviceMetricsOverride', phone ? { width: 844, height: 390, deviceScaleFactor: 1, mobile: false } : { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.eval(`G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.bgm && G.bgm.setVolume && G.bgm.setVolume(0);
      G.input.requestLock = () => { if (!G.input.locked) { G.input.locked = true; G.emit('lockchange', true); } };
      G.input.exitLock = () => { if (G.input.locked) { G.input.locked = false; G.emit('lockchange', false); } };
      // (the player is kept from harm: the run's first area has its foes, and on a busy machine the test is long enough for them to
      // bring the player down - the bag then does not open, invui.js UIV.open, and a case finds nothing to press. They stand still, and are
      // left where they are: taken away wave after wave - the world goes on under an open bag - the area is cleared, and its boon comes up
      // over whatever screen is being looked at. __why: what brought a boon up all the same, told with the case it spoils)
      window.__why = ''; { const GM = G.game, r0 = GM.rewardIn; GM.rewardIn = function (ms) { const O = GM.objective || {}; window.__why += ' [boon in ' + ms + ': ' + O.kind + ' wave ' + O.wave + '/' + (O.waves || []).length + ', foes ' + G.enemies.list.filter((e) => e.alive).length + ', kills ' + GM.run.kills + ', area cleared ' + !!GM.areaCleared + ', by ' + (new Error().stack || '').split('\\n').slice(2, 5).map((s) => s.trim().split(' ')[1]).join(' < ') + ']'; return r0.apply(this, arguments); }; }
      window.play = () => { G.ui.clearScreen(); if (G.InvUI.isOpen()) G.InvUI.close(); G.game.dev = Object.assign(G.game.dev || {}, { god: true, freeze: true, speed: 1 }); if (G.player.dead && G.Coop && G.Coop.rise) G.Coop.rise(G.player.pos, G.player.stats.maxHp, false); G.game.state = 'playing'; G.input.locked = true; return 1; };
      // the nearest box round el that scrolls
      const scroller = (el) => { for (let a = el && el.parentElement; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (a.scrollHeight > a.clientHeight + 8 && /auto|scroll/.test(cs.overflowY)) return a; } return null; };
      const shows = (el) => { const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || el.disabled) return null; const x = r.left + r.width / 2, y = r.top + r.height / 2; const at = document.elementFromPoint(x, y); return at && (at === el || el.contains(at)) ? { x: Math.round(x), y: Math.round(y) } : null; };
      // before a press: the root, the button (the first of sel that shows; pick: a test of it), its list scrolled a little
      window.NR0 = (rootSel, sel, pick, look, to) => {
        const root = document.querySelector(rootSel); if (!root) return { err: 'no root ' + rootSel };
        let all = [...root.querySelectorAll(sel)].filter((e) => !pick || pick(e));
        const sc = all.length && to !== 'none' ? scroller(all[0]) : null; // ('none': the button is at the top of what scrolls - a tab)
        if (sc) { sc.scrollTop = Math.min(to === 'end' ? 1e6 : 120, sc.scrollHeight - sc.clientHeight); all = [...root.querySelectorAll(sel)].filter((e) => !pick || pick(e)); }
        let b = null, at = null; for (const e of all) { at = shows(e); if (at) { b = e; break; } }
        if (!b) return { err: 'nothing to press: ' + sel + ' (' + all.length + ')' };
        window.__nr = { root, b, sc, top: sc ? sc.scrollTop : 0, look: look() };
        return { at, top: __nr.top, sc: !!sc, look: __nr.look };
      };
      window.NR1 = (rootSel, look) => {
        const n = window.__nr, root = document.querySelector(rootSel);
        return { root: root === n.root, alive: n.b.isConnected && n.root.contains(n.b), top: n.sc ? n.sc.scrollTop : 0, scAlive: !n.sc || n.sc.isConnected, look: look() };
      };
      1`);
    await p.eval("G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(600);
    await p.eval('play()');
    };
    await boot(false);

    const click = async (at) => {
      await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y, button: 'none' });
      await p.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button: 'left', clickCount: 1 });
      await p.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y, button: 'left', clickCount: 1 });
    };
    const still = () => p.until("[...document.querySelectorAll('#screens, #screens *')].every((e) => e.getAnimations().every((a) => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity))", 4000).catch(() => {});
    let shotN = 0;
    const shot = async (name, k) => { const f = path.join(OUT, `${String(++shotN).padStart(2, '0')}_${tag}${name.replace(/[\\/:*?"<>|\s]+/g, '_')}_${k}.png`); try { await p.shot(f); } catch (e) { /* no picture */ } };
    // c: { name, open (expr; '' = the screen as it is), root ('#screens > .screen'), press (selector), pick (js of e), look (js expr), top0 (the
    // scroll goes back to the top: a tab), gone (the pressed button is meant to go: only the root checked), keepScroll (default true) }
    const run = async (c) => {
      const rootSel = c.root || '#screens > .screen';
      if (c.open) { await p.eval(c.open); await p.frames(3); await sleep(c.wait || 350); await still(); }
      // (what is to be pressed is waited for a while - a screen drawn on a busy machine comes a frame or two late - and, if it never comes,
      // the page's state is told with it)
      let pre = null;
      for (let k = 0; k < 12; k++) { pre = await J(`return NR0(${JSON.stringify(rootSel)}, ${JSON.stringify(c.press)}, ${c.pick ? `(e) => (${c.pick})` : 'null'}, () => (${c.look}), ${JSON.stringify(c.scroll || '')});`); if (!pre.err || !/^nothing to press/.test(pre.err)) break; await sleep(300); }
      if (pre.err) pre.err += ' ' + await p.eval("JSON.stringify({ state: G.game.state, dead: G.player.dead, inv: G.InvUI.isOpen(), why: window.__why })");
      if (pre.err) { check(false, `${c.name}: ${pre.err}`); rows.push([c.name, 'NG', pre.err]); return; }
      await shot(c.name, 'a');
      await click(pre.at);
      await p.frames(3); await sleep(c.after || 120);
      const post = await J(`return NR1(${JSON.stringify(rootSel)}, () => (${c.look}));`);
      await sleep(250); await shot(c.name, 'b');
      const topOk = c.top0 ? post.top === 0 : !pre.sc || Math.abs(post.top - pre.top) <= 2;
      const ok = post.root && (c.gone || post.alive) && post.scAlive && topOk && JSON.stringify(post.look) !== JSON.stringify(pre.look);
      check(ok, `${c.name}: root kept ${post.root}, pressed kept ${c.gone ? '(not asked)' : post.alive}, scroll ${pre.sc ? pre.top + '->' + post.top : '-'}${c.top0 ? ' (to the top)' : ''}, changed ${JSON.stringify(pre.look)} -> ${JSON.stringify(post.look)}${ok ? '' : ' ' + await p.eval("G.game.state + (window.__why || '')")}`);
      rows.push([c.name, ok ? 'ok' : 'NG', '']);
    };
    // a redraw from outside: the node of keep stays through act
    const redraw = async (c) => {
      const rootSel = c.root || '#screens > .screen';
      if (c.open) { await p.eval(c.open); await p.frames(3); await sleep(350); await still(); }
      const pre = await J(`const r = document.querySelector(${JSON.stringify(rootSel)}), k = r && r.querySelector(${JSON.stringify(c.keep)}); window.__rd = { r, k }; return { r: !!r, k: !!k, look: (${c.look || "''"}) };`);
      await shot(c.name, 'a');
      await p.eval(c.act); await p.frames(3); await sleep(250);
      const post = await J(`const r = document.querySelector(${JSON.stringify(rootSel)}); return { root: r === __rd.r, keep: !!__rd.k && __rd.k.isConnected && __rd.r.contains(__rd.k), look: (${c.look || "''"}) };`);
      await shot(c.name, 'b');
      const ok = pre.r && pre.k && post.root && post.keep && (!c.look || JSON.stringify(post.look) !== JSON.stringify(pre.look));
      check(ok, `${c.name}: root kept ${post.root}, ${c.keep} kept ${post.keep}${c.look ? `, changed ${JSON.stringify(pre.look)} -> ${JSON.stringify(post.look)}` : ''}`);
      rows.push([c.name, ok ? 'ok' : 'NG', '']);
    };
    const Q = (s) => `document.querySelector(${JSON.stringify(s)})`;
    const T = (s) => `[...document.querySelectorAll(${JSON.stringify(s)})].map((e) => e.textContent.trim()).join('|')`;

    // ---- the bag screen (invui.js): its parts are patched in place (patch / G.ui.morph); the hover card and the right-click menu are one
    // element each, their lines brought up to date (G.ui.put)
    const BAG = "play(); G.player.hp = G.player.stats.maxHp; { const IV = G.Inv, P = G.player; P.bag.items = []; IV.changed(P.bag); for (const id of ['v_ring', 'v_chalice', 'v_scepter', 'r_keys', 'v_coinold']) IV.put(P.bag, IV.make('valuable', id, 1)); IV.put(P.bag, IV.make('item', G.ITEMS.find((i) => i.cat === 'heal').id, 2)); const r = P.bag.items.find((o) => o.id === 'v_ring'); r.x = P.bag.cols - 1; r.y = P.bag.rows - 1; IV.changed(P.bag); G.game.state = 'playing'; G.InvUI.open(null); } 1";
    await run({ name: 'bag: kind filter', open: BAG, root: '#inv-ui .iv-screen', press: '#inv-ui .iv-kf button', pick: "!e.classList.contains('on')", look: "document.querySelector('#inv-ui .iv-screen').dataset.kf", scroll: 'none' });
    await run({ name: 'bag: a thing chosen', open: '', root: '#inv-ui .iv-screen', press: '#inv-ui .iv-grid[data-grid="bag"] .iv-it', pick: "!e.classList.contains('iv-sel')", look: T('#inv-ui .ivc-nm'), scroll: 'none', after: 500 });
    await run({ name: 'bag: tidy-up', open: '', root: '#inv-ui .iv-screen', press: '#iv-sort', look: "G.player.bag.items.map((o) => o.x + ',' + o.y).join(' ')", scroll: 'none' });
    await run({ name: 'bag: tab to the status', open: '', root: '#inv-ui', press: '#inv-ui .iv-tabs [data-tab]', pick: "e.dataset.tab === 'stat'", look: 'G.InvUI.tab()', scroll: 'none' });
    await run({ name: 'bag: tab back to the things', open: '', root: '#inv-ui', press: '#inv-ui .iv-tabs [data-tab]', pick: "e.dataset.tab === 'inv'", look: 'G.InvUI.tab()', scroll: 'none' });
    // (the box by the gates grown far past the screen: a thing in it chosen with its frame scrolled - the frame kept, and where it was scrolled)
    const TALL = "play(); { const IV = G.Inv, c = IV.container(8, 40, '残りの品', 'box'), vs = G.VALUABLES.filter((x) => x.size[0] * x.size[1] === 1); for (let y = 0; y < 40; y++) for (let x = 0; x < 8; x += 2) { const it = IV.make('valuable', vs[(x + y) % vs.length].id, 1); it.x = x; it.y = y; c.items.push(it); } G.InvUI.open(c, { pos: G.player.pos.clone() }); } 1";
    await run({ name: 'tall box: a thing chosen', open: TALL, root: '#inv-ui .iv-screen', press: '#inv-ui .iv-contbody .iv-it', pick: "e.getBoundingClientRect().top > e.closest('.iv-contbody').getBoundingClientRect().top + 4 && !e.classList.contains('iv-sel')", look: "(document.querySelector('#inv-ui .iv-contbody .iv-it.iv-sel') || { dataset: {} }).dataset.uid || ''", after: 500 });
    await p.eval("G.Inv.setNoPick('valuable', 'v_bone', true); G.Inv.setNoPick('valuable', 'v_shard', true); G.InvUI.close(); 1");
    await run({ name: 'bag: the list of things not picked up', open: BAG, root: '#inv-ui .iv-screen', press: '#inv-ui [data-npt]', look: "!!document.querySelector('#inv-ui .iv-npl')", scroll: 'none' });
    await p.eval("G.Inv.setNoPick('valuable', 'v_bone', false); G.Inv.setNoPick('valuable', 'v_shard', false); 1");
    const at = (sel, i) => `(() => { const e = document.querySelectorAll(${JSON.stringify(sel)})[${i}], r = e.getBoundingClientRect(); return { e, x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`;
    // pointed at one thing, then at another: the words at the left change; the cells, their pictures and the weapons' stills stay the same nodes
    const over = (sel, i) => `{ const a = ${at(sel, i)}; for (const t of ['mouseenter', 'mousemove']) a.e.dispatchEvent(new MouseEvent(t, { clientX: a.x, clientY: a.y, bubbles: t === 'mousemove' })); } 1`;
    const NM = T('#inv-ui .iv-card .ivc-nm'), CELL = '#inv-ui .iv-grid[data-grid="bag"] .iv-it';
    await redraw({ name: 'bag: another thing pointed at', open: BAG + '; ' + over(CELL, 0), root: '#inv-ui .iv-screen', act: over(CELL, 1), keep: '.iv-grid[data-grid="bag"] .iv-it .iv-ic, .iv-grid[data-grid="bag"] .iv-it .ib-ic', look: NM });
    await redraw({ name: 'bag: a weapon pointed at', open: BAG + '; ' + over(CELL, 0), root: '#inv-ui .iv-screen', act: over('#inv-ui .iv-wbox[data-wslot]', 0), keep: '.iv-wbox canvas.bv-gun', look: NM });
    await redraw({ name: 'bag: a skill pointed at', open: BAG + '; ' + over(CELL, 0), root: '#inv-ui .iv-screen', act: over('#inv-ui .iv-sk[data-sk]', 1), keep: '.iv-wbox canvas.bv-gun', look: NM });
    await redraw({ name: 'looting: a thing in the box pointed at', open: TALL + '; ' + over('#inv-ui .iv-contbody .iv-it', 0), root: '#inv-ui .iv-screen', act: over('#inv-ui .iv-contbody .iv-it', 1), keep: '.iv-contbody .iv-it', look: NM });
    await redraw({ name: 'bag: the menu opened on another thing', open: BAG + `; { const a = ${at('#inv-ui .iv-grid[data-grid="bag"] .iv-it', 0)}; a.e.dispatchEvent(new PointerEvent('pointerdown', { button: 2, buttons: 2, clientX: a.x, clientY: a.y, bubbles: true })); } 1`, root: '.iv-menu',
      act: `{ const a = ${at('#inv-ui .iv-grid[data-grid="bag"] .iv-it', 1)}; a.e.dispatchEvent(new PointerEvent('pointerdown', { button: 2, buttons: 2, clientX: a.x, clientY: a.y, bubbles: true })); } 1`, keep: '[data-i="0"]', look: "document.querySelector('.iv-menu').style.left + ',' + document.querySelector('.iv-menu').style.top" });
    // the status tab scrolled, then the screen drawn again by a change in the bag (a pickup): the pane, its nodes and its scroll stay
    {
      await p.eval(BAG); await p.frames(3); await sleep(300);
      await p.eval("(() => { const b = [...document.querySelectorAll('#inv-ui .iv-tabs [data-tab]')].find((e) => e.dataset.tab === 'stat'); b.click(); return 1; })()"); await p.frames(3); await sleep(300);
      const pre = await J("const st = document.getElementById('iv-st'), k = st && st.firstElementChild; if (!st) return { err: 1 }; st.scrollTop = 160; window.__st = { st, k }; return { top: st.scrollTop, h: st.scrollHeight - st.clientHeight };");
      await shot('bag: status tab scrolled', 'a');
      await p.eval("G.Inv.put(G.player.bag, G.Inv.make('valuable', 'v_beads', 1)); G.Inv.changed(G.player.bag); 1"); await p.frames(4); await sleep(400);
      const post = await J("const st = document.getElementById('iv-st'); return { same: st === __st.st, kept: !!__st.k && __st.k.isConnected && st.contains(__st.k), top: st.scrollTop };");
      await shot('bag: status tab scrolled', 'b');
      const ok = !pre.err && pre.top > 0 && post.same && post.kept && Math.abs(post.top - pre.top) <= 2;
      check(ok, `bag: the status tab drawn again by a pickup: pane kept ${post.same}, its first part kept ${post.kept}, scroll ${pre.top}->${post.top} (of ${pre.h})`);
      rows.push(['bag: status tab drawn again', ok ? 'ok' : 'NG', '']);
      await p.eval("(() => { const b = [...document.querySelectorAll('#inv-ui .iv-tabs [data-tab]')].find((e) => e.dataset.tab === 'inv'); b && b.click(); return 1; })()");
    }
    // (closed, the game takes the screen back a moment later - the resume's own screen: waited for, so the next case opens on a clear page)
    await p.eval('G.InvUI.close(); play(); 1'); await sleep(800); await p.eval('play()');

    // ---- the HUD's flask tile (js/ui.js): a draught gone changes its count and marks, the tile and its marks stay the same nodes
    await redraw({ name: 'the flask tile after a draught', open: "play(); G.player.flask = G.Flask.max(); 1", root: '#hud', act: 'G.player.flask = G.Flask.max() - 1; 1', keep: '.ab.flask .fl-glass svg', look: T('#hud .ab.flask .cnt') });
    // ---- the HUD of the PC's new look (js/nuihud.js): what changes is written into the parts that stand there, a skill's picture, the gun's, the mate's row stay the same nodes
    await redraw({ name: 'hud: a skill waiting', open: "play(); for (const k of G.player.skills) if (k) k.cd = 0; 1", root: '#hud', act: "{ const k = G.player.skills.find((x) => x); k.cd = k.maxCd * 0.5; } 1", keep: '#ability-row .ab .ic svg', look: T('#ability-row .ab .cdt') });
    await redraw({ name: 'hud: a round fired', open: "play(); if (G.player.weapon) G.player.weapon.mag = 20; 1", root: '#hud', act: 'if (G.player.weapon) G.player.weapon.mag = 11; 1', keep: '.nh-sil svg, .nh-sil canvas, .nh-sil img', look: T('#hud #ammo') });
    await redraw({ name: 'hud: a draught gone', open: "play(); G.player.flask = G.Flask.max(); 1", root: '#hud', act: 'G.player.flask = G.Flask.max() - 1; 1', keep: '.nh-fl svg, .nh-fl .fl-s', look: T('#hud .nh-fl') });
    await redraw({ name: 'hud: health lost', open: 'play(); G.player.hp = G.player.stats.maxHp; 1', root: '#hud', act: 'G.player.hp = G.player.stats.maxHp * 0.5; 1', keep: '#hp-fill', look: T('#hp-text') });
    await redraw({ name: 'hud: the guardian\'s bar', open: "play(); G.ui.bossBar({ lv: 8, name: '鉱滓の王', title: '', hp: 90, max: 100 }); 1", root: '#hud', act: "G.ui.bossBar({ lv: 8, name: '鉱滓の王', title: '', hp: 40, max: 100, phase: '冷え固まり' }); 1", keep: '#boss-fill', look: "document.querySelector('#boss-phase').textContent + document.querySelector('#boss-fill').style.cssText" });
    await p.eval('G.ui.bossBar(null); 1');
    // ---- the menus of the game
    await redraw({ name: 'pause drawn again', open: "play(); G.game.state = 'paused'; G.ui.pause(); 1", act: 'G.ui.pause(); 1', keep: '#p-resume' });
    // the title with a run put aside (a record of record 3 made for it, taken away after): its 続きから stays the same node
    await redraw({ name: 'title with 続きから drawn again', open: "play(); window.__hs = G.save.data.settings.hallSlot; localStorage.setItem(G.game.runKey(3), JSON.stringify({ v: 1, t: Date.now(), seed: 1, area: 4, kind: 'combat', route: [], run: { diff: { id: 'normal', lv: 0 } }, cls: G.player.cls })); G.save.data.settings.hallSlot = 3; G.ui.title(); 1", act: 'G.ui.title(); 1', keep: '#t-cont' });
    await p.eval("G.game.clearRun(3); G.save.data.settings.hallSlot = window.__hs; play(); 1");
    await run({ name: 'settings tab', open: "play(); G.game.state = 'paused'; G.ui.settings(() => G.ui.pause()); 1", press: '.nz-m', pick: "!e.classList.contains('on')", look: T('.nz-m.on') });
    await run({ name: 'key settings slot', open: "play(); G.game.state = 'paused'; G.ui.keyConfig(() => G.ui.pause()); 1", press: '.kc-btn', look: T('.kc-btn.wait') });
    await p.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'Escape', key: 'Escape', windowsVirtualKeyCode: 27 }); await p.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Escape', key: 'Escape', windowsVirtualKeyCode: 27 });
    await run({ name: 'key settings reset asks', open: '', press: '#kc-reset', look: "!!document.querySelector('#kc-yes')", scroll: 'end', gone: true });
    await p.eval("G.save.data.settings.keys = { ping: ['KeyP', null] }; 1");
    await run({ name: 'key settings reset', open: '', press: '#kc-yes', look: "G.save.data.settings.keys ? Object.keys(G.save.data.settings.keys).length : -1", scroll: 'end', gone: true });
    await run({ name: 'a choice: a line chosen', open: "play(); G.game.state = 'modal'; G.ui.choice('テスト', '', [{ icon: '1', label: '一', onPick() {} }, { icon: '2', label: '二', onPick() {} }], () => {}); 1", press: '.choice', look: "document.querySelectorAll('.choice.on').length" });
    await run({ name: 'a choice asked again', open: "play(); G.game.state = 'modal'; window.__ch = (n) => G.ui.choice('テスト', '回 ' + n, [{ icon: '1', label: '押す ' + n, onPick: () => __ch(n + 1) }, { icon: '2', label: '別', onPick: () => {} }], () => {}); __ch(0); document.querySelector('.choice').click(); 1", press: '.choice', look: T('.choice b') });
    // ---- a skill coming with every slot full (game.js GM.skillSwap): the choice asked again for another skill is the same screen, its
    // buttons the same nodes, the new skill's card brought up to date
    const SKS = "G.SKILLS.filter((s) => !s.ult && !s.mythic).map((s) => s.id)";
    await redraw({ name: 'a skill choice asked again', open: `play(); { const P = G.player, ids = ${SKS}; for (let i = 1; i < 5; i++) P.skills[i] = G.abilities.makeSlot(ids[i]); G.game.skillSwap(ids[6], { trade: true }); } 1`,
      act: `G.game.skillSwap(${SKS}[7], { trade: true }); 1`, keep: '#c-cancel', look: T(':is(.skp-new .nm, .np-new .nu-name)') });
    await p.eval('play(); 1');
    // ---- the boon pick: a reroll
    await run({ name: 'boon pick reroll', open: "play(); G.game.run.coins = 99999; G.game.offerBuffs(false); 1", press: '#bs-reroll', look: T(':is(.card .c-name, .nu-card .nu-name)'), after: 400 });
    // ---- the workshop and the counters of a run
    await p.eval("for (const d of G.ARMOR.filter((x) => x.rarity === 'rare' && !x.mythic).slice(0, 2)) G.Inv.give(G.player, 'armor', d.id, 1); 1");
    await run({ name: 'workshop slot', open: "play(); G.game.run.coins = 99999; G.Forge.open('ench'); 1", press: '#screens [data-slot]', pick: "!e.classList.contains('on')", look: T('[data-slot].on') });
    await run({ name: 'workshop re-roll', open: "document.querySelector('#screens [data-slot=\"0\"]').click(); 1", press: '#fg-roll', look: "document.querySelectorAll('[data-cand]').length", gone: true });
    await run({ name: 'workshop candidate chosen', open: '', press: '[data-cand="-1"]', look: T('.ns-cand.on') }); await run({ name: 'workshop keep as it was', open: '', press: '[data-cand="-1"]', look: "document.querySelectorAll('[data-cand]').length", gone: true });
    await run({ name: 'workshop repair tab', open: '', press: '.ns-top [data-tab]', pick: "!e.classList.contains('on')", look: T('.ns-top .on') });
    // (the counter: the bag's screen with a table at its right. Four kinds of consumable, three of each in one cell)
    const PWR = '#inv-ui .iv-screen', PWI = "play(); { const IV = G.Inv, P = G.player; P.bag.items = []; for (const c of Object.values(P.spec)) c.items = []; for (const d of G.ITEMS.filter((i) => i.cat !== 'grenade' && IV.maxStack(IV.make('item', i.id, 1)) === 3).slice(0, 4)) IV.put(P.bag, IV.make('item', d.id, 3)); IV.put(P.bag, IV.make('valuable', 'v_ring', 1)); } G.Pawn.open(); 1";
    await run({ name: 'pawn counter: a thing chosen', open: PWI, root: PWR, press: '#inv-ui .iv-grid[data-grid="bag"] .iv-it', pick: "!e.classList.contains('iv-sel')", look: T('#inv-ui .ivc-nm'), scroll: 'none', after: 500 });
    // (what is laid down goes, the total and the kind's button change; everything else is the same nodes with the same words)
    const PWM = "{ window.__pwr = [...document.querySelectorAll('#inv-ui .iv-grid[data-grid=\"bag\"] .iv-it, #inv-ui .iv-wbox, #inv-ui .iv-sk, #inv-ui .iv-eq, #inv-ui .iv-as')].map((e) => [e, e.textContent]); } 1";
    const PWC = async (name, n) => { const r = await J('const l = __pwr.filter(([e, h]) => !e.isConnected || e.textContent !== h); return { n: __pwr.length, gone: l.length };'); check(r.gone === n, `${name}: of ${r.n} parts ${r.gone} went (${n}), the rest untouched`); rows.push([name + ' (the rest alone)', r.gone === n ? 'ok' : 'NG', '']); };
    await run({ name: 'pawn counter: a kind laid down', open: PWM, root: PWR, press: '#inv-ui [data-pw="k:item"]', look: T('#inv-ui .ib-tot b'), scroll: 'none' }); await PWC('pawn counter: a kind laid down', 4);
    await run({ name: 'pawn counter: all taken back', open: '', root: PWR, press: '#inv-ui [data-pw="back"]', look: T('#inv-ui .ib-tot b'), scroll: 'none' });
    await run({ name: 'pawn counter: laid down again', open: PWM, root: PWR, press: '#inv-ui [data-pw="k:valuable"]', look: T('#inv-ui .ib-tot b'), scroll: 'none' }); await PWC('pawn counter: laid down again', 1);
    await run({ name: 'pawn counter: sold', open: PWM, root: PWR, press: '#inv-ui [data-pw="sell"]', look: 'G.game.run.coins', scroll: 'none' }); await PWC('pawn counter: sold', 0);
    await p.eval("play(); window.__T = { of: (list, rar, n) => list.filter((d) => d.rarity === rar && !d.mythic).slice(0, n) }; for (const d of __T.of(G.ARMOR, 'common', 2)) { G.Inv.give(G.player, 'armor', d.id, 1); G.Inv.give(G.player, 'armor', d.id, 1); } 1");
    await run({ name: 'transmutation pick', open: "play(); G.Areas.useAlchemy(); 1", press: '.ns-tile', pick: "!/off/.test(e.className)", look: "document.querySelectorAll('.ns-mat:not(.none)').length" });
    await run({ name: 'transmutation tab', open: '', press: '.ns-kinds [data-tab]', pick: "!e.classList.contains('on') && !e.classList.contains('none')", look: T('.ns-kinds .on'), top0: true });
    await run({ name: 'workbench: another weapon', open: "play(); G.Dur.bench(); 1", press: '.ns-bw', pick: "!e.classList.contains('on')", look: T('.ns-card .nt-nm') });
    await run({ name: 'skill levels: another skill', open: "play(); G.game.run.coins = 99999; G.game.useWorkshop('tome'); 1", press: '.ns-lift', pick: "!e.classList.contains('on')", look: T('.ns-lc .nt-nm') });
    await run({ name: 'skill levels: raised', open: '', press: '.ns-act [data-act="go"]', look: "G.game.run.coins" });
    await run({ name: 'codex item', open: "play(); G.game.state = 'paused'; G.codex.open(() => G.ui.pause()); 1", press: '.nx-it', pick: "!e.classList.contains('on')", look: T('#nx-detail .nx-name') });
    await run({ name: 'codex page', open: '', press: '.nx-pg', pick: '!e.disabled', look: T('.nx-pn'), scroll: 'none' });
    await run({ name: 'codex tab', open: '', press: '.nx-tab', pick: "!e.classList.contains('on') && !e.classList.contains('none')", look: T('.nx-tab.on'), top0: true });
    await run({ name: 'codex: the records', open: '', press: '.nx-tab[data-t="rec"]', look: T('.nx-tab.on'), top0: true });
    await run({ name: 'merit table buy', open: "play(); G.save.data.meta.got = (G.save.data.meta.got || 0) + 50000; G.Meta.openTable(() => play()); 1", press: '[data-buy]', pick: "!!e.closest('.nb-one')", look: T('.nb-page .nu-chip b') });
    await run({ name: 'merit table: another one', open: '', press: '.nb-it', pick: "!e.classList.contains('on')", look: T('.nb-one .nb-nm') });
    await run({ name: 'class branch tab', open: "play(); G.Meta.openClass('assault', () => play()); 1", press: '.nc-list .nu-row', pick: "!e.classList.contains('on')", look: T('.nc-list .nu-row.on b') });
    await run({ name: 'class branch buy', open: '', press: '[data-g]', look: T('.nc-tree .nu-chip b') });
    await run({ name: 'class branch: another slot', open: '', press: '.nb-sl', pick: "!e.classList.contains('on')", look: T('.nb-one .nb-nm') });

    // ---- the big clock of a survival fight (survclock.js): made once, its number written in place as the seconds go
    const SURV = "play(); G.enemies.clear(); { const GM = G.game; window.__sv0 = [GM.stage, GM.areaCleared]; GM.stage = 'combat'; GM.areaCleared = false; } { const GM = G.game, r = GM.arng, w = r.weighted; r.weighted = function (a) { if (!(Array.isArray(a) && a.includes('survive'))) return w.apply(r, arguments); r.weighted = w; w.apply(r, arguments); return 'survive'; }; try { GM.setupObjective(6); } finally { r.weighted = w; } GM.objective.t = 5; } 1";
    await redraw({ name: 'survival clock: the seconds go', open: SURV, root: '#surv-clock', act: 'G.game.objective.t += 1.2; 1', keep: '.sv-n b', look: T('#surv-clock .sv-n b') });
    await redraw({ name: 'survival clock: into the last ten', open: '', root: '#surv-clock', act: 'G.game.objective.t = G.game.objective.dur - 9.5; 1', keep: '.sv-bar i', look: "document.getElementById('surv-clock').className" });
    await p.eval('G.game.objective = null; G.enemies.clear(); [G.game.stage, G.game.areaCleared] = window.__sv0; 1');

    // ---- the hall's stations
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.toLobby(); 1");
    await p.until('G.Lobby && G.Lobby.active && G.game.state === "playing"', 30000).catch(() => {});
    await sleep(800);
    await run({ name: 'difficulty stele', open: "play(); G.Lobby.open('stele'); 1", press: '[data-d]', pick: "!e.closest('.on') && !e.classList.contains('on')", look: T('#nd-seen') });
    await run({ name: 'bench class', open: "play(); G.Lobby.open('armory'); 1", press: '.nc-list .nu-row', pick: "!e.classList.contains('on')", look: T('.nc-list .nu-row.on b') });
    await run({ name: 'bench tab to the branches', open: '', press: '.nc-tabs .nu-tab', pick: "!e.classList.contains('on')", look: T('.nc-tabs .nu-tab.on') });
    await run({ name: 'bench tab back to the classes', open: '', press: '.nc-tabs .nu-tab', pick: "!e.classList.contains('on')", look: T('.nc-tabs .nu-tab.on'), scroll: 'none' });
    await run({ name: 'firing range power', open: "play(); G.Lobby.open('range'); 1", press: '[data-pow]', pick: "!e.classList.contains('on')", look: T('.nl-pow.on') });
    await run({ name: 'firing range クールタイムなし', open: '', press: '[data-sw=nocd]', look: "String(G.Lobby.range().nocd)" });
    // the rack (armory.js): a gun of the codex worn, a tab, a skill's slot chosen
    await run({ name: 'rack a gun worn', open: "play(); G.Lobby.setRange({ nocd: false }); for (const o of G.WEAPONS.slice(0, 8)) G.save.data.codex.items[o.id] = 1; G.Lobby.open('rack'); 1", press: '#nk-grid .nx-it', pick: "!e.classList.contains('on') && !e.classList.contains('unmet')", look: T('.nk-w.on .nk-wn b') });
    await run({ name: 'rack tab', open: '', press: '#nk-set .nk-k', pick: "!e.classList.contains('on')", look: T('.nk-at b') });
    await run({ name: 'rack back to the kit', open: '', press: '[data-a="reset"]', look: "String(G.Lobby.loaned)", scroll: 'none' });
    await run({ name: 'controls: another kind', open: "play(); G.Lobby.open('training'); 1", press: '.nz-tp', pick: "!e.classList.contains('on')", look: T('#nz-lines .nz-on') });
    await run({ name: 'controls: another one, the figure with it', open: '', press: '.nz-op', pick: "!e.classList.contains('on')", look: T('.nz-op.on .nz-on'), scroll: 'none' });
    await run({ name: 'controls: words alone', open: '', press: '.nz-tp[data-tp="7"]', look: T('#nz-lines li') });
    // the guide's word and its key (tutprompt.js): another one in place of it - the same nodes, written in place
    await redraw({ name: 'the guide: another control', open: "G.ui.clearScreen(); play(); G.Guide.quit(); G.Prompt.show({ id: 'n1', keys: ['jump'], text: 'ジャンプ' }); 1", root: '#tu', act: "G.Prompt.show({ id: 'n1', keys: ['crouch'], text: 'しゃがむ' }); 1", keep: '.tu-w', look: T('#tu .tu-w') });
    await p.eval('G.Prompt.clear(); 1');
    await p.eval('G.Guide.quit(); G.save.data.settings.askTutorial = false; 1');
    // the class worn, on the hall's HUD (lobby_bar.js): another class put on - the same plate, its name changed in place
    await redraw({ name: 'the hall HUD: the class worn changed', open: "G.ui.clearScreen(); play(); G.Lobby.setClass('soldier'); 1", root: '#hall-cls', act: "G.Lobby.setClass('mage'); 1", keep: '.hc-n', look: T('#hall-cls .hc-n') });
    await p.eval("G.Lobby.setClass('soldier'); 1");
    await redraw({ name: 'friends drawn again', open: "play(); G.Coop.Friends.open(); 1", act: 'G.Coop.Friends.open(); 1', keep: '#fr-back' });
    await redraw({ name: 'friends list from the net', open: '', act: "G.Coop.Friends.repaint(); 1", keep: '#fr-body' });
    // a friend's own page (friends.js plate): opened from its card and left by 戻る in the same frame; its record drawn again in place
    const FRIEND = "play(); { const r = G.Coop.Friends.store(); r.list = r.list.filter((e) => e.c !== 'BM6T2CWH').concat([{ c: 'BM6T2CWH', n: 'kaji', st: 'ok', at: 1 }]); r.fr = { BM6T2CWH: { v: 2, n: 2, a: 5, b: { normal: [2, 5, 1, 900] }, c: 1 } }; } G.Coop.Friends.open(); 1";
    await run({ name: 'friends: a line opens its record at the right', open: FRIEND + "; G.Coop.Friends.store().list.push({ c: 'CN7V3DXJ', n: 'mio', st: 'ok', at: 1 }); G.Coop.Friends.repaint(); 1", press: '.nf-row[data-open]', pick: "!e.classList.contains('on')", look: T('#nf-one .nf-head b') });
    await run({ name: 'friends: the record\'s next page', open: '', press: '.nf-pt', pick: "!e.classList.contains('on')", look: T('.nf-pt.on') });
    await redraw({ name: 'a friend\'s page from the net', open: '', act: "G.Coop.NuFriends.show('BM6T2CWH'); G.Coop.FriendRec.raw('BM6T2CWH').c = 3; G.Coop.Friends.repaint(); 1", keep: '#fr-back', look: T('.fp-num b') });
    await p.eval("G.Coop.Friends.remove('BM6T2CWH'); G.Coop.Friends.remove('CN7V3DXJ'); 1");
    await redraw({ name: 'a dialog of the shared game asked again', open: "play(); G.Coop.lobbyEl.style.display = ''; G.Coop.UI.confirm('一', '最初', 'はい', () => {}); 1", root: '#coop-lobby .lb-modal', act: "G.Coop.UI.confirm('二', '次', 'はい', () => {}); 1", keep: '[data-y]', look: T('#coop-lobby .lb-dlg-h') });
    await p.eval("G.Coop.UI.closeModal(); G.Coop.lobbyEl.style.display = 'none'; play(); 1");

    // ---- a room's counter (the bank, the casino, the mercenaries...): a purchase asks the same dialog again (game.js modal, _keepModal)
    await run({ name: 'a room counter asked again', open: "play(); window.__bn = 0; window.__bk = () => G.game.modal('🏦 深淵銀行', '預金 ' + __bn, [{ icon: '📥', label: '預ける ' + __bn, onPick: () => { __bn++; G.game._keepModal = true; setTimeout(__bk, 0); } }, { icon: '↩', label: '去る', onPick: () => {} }]); __bk(); document.querySelector('.choice').click(); 1", press: '.choice', look: T('.choice b'), after: 300 });

    // ---- a phone: the same screens set out for a hand (js/nuisp.js), pressed where they are drawn
    await p.close?.();
    tag = 'm_';
    await boot(true);
    await run({ name: 'phone: a choice asked again', open: "play(); G.game.state = 'modal'; window.__ch = (n) => G.ui.choice('テスト', '回 ' + n, [{ icon: '1', label: '押す ' + n, onPick: () => __ch(n + 1) }, { icon: '2', label: '別', onPick: () => {} }], () => {}); __ch(0); document.querySelector('.choice').click(); 1", press: '#screens [data-act="take"]', look: T('.choice b') });
    await run({ name: 'phone: codex item', open: "play(); G.game.state = 'paused'; G.codex.open(() => G.ui.pause()); 1", press: '.nx-it', pick: "!e.classList.contains('on')", look: T('#nx-detail .nx-name') });
    await run({ name: 'phone: codex page', open: '', press: '.nx-pg', pick: '!e.disabled', look: T('.nx-pn'), scroll: 'none' });
    await run({ name: 'phone: workshop, another piece', open: "play(); for (const d of G.ARMOR.filter((x) => x.rarity === 'rare' && !x.mythic).slice(0, 2)) G.Inv.give(G.player, 'armor', d.id, 1); G.game.run.coins = 99999; G.Forge.open('ench'); 1", press: '.ns-tile', pick: "!e.classList.contains('on')", look: T('.ns-card .nt-nm') });
    await run({ name: 'phone: workshop re-roll', open: "document.querySelector('#screens [data-slot=\"0\"]').click(); 1", press: '#fg-roll', look: "document.querySelectorAll('[data-cand]').length", gone: true });
    await run({ name: 'phone: boon chosen', open: "play(); G.game.offerBuffs(false); 1", press: '.nu-card', pick: "!e.classList.contains('on')", look: "[...document.querySelectorAll('.nu-card')].findIndex((e) => e.classList.contains('on'))" });
    await run({ name: 'phone: bag, a weapon chosen', open: BAG, root: '#inv-ui .iv-screen', press: '#inv-ui .iv-wbox[data-wslot], #inv-ui .iv-wbox[data-melee]', pick: "!e.classList.contains('iv-sel') && !e.classList.contains('empty')", look: T('#inv-ui .ivc-nm'), after: 400 });
    await run({ name: 'phone: bag, a thing chosen', open: '', root: '#inv-ui .iv-screen', press: '#inv-ui .iv-grid[data-grid="bag"] .iv-it', pick: "!e.classList.contains('iv-sel')", look: T('#inv-ui .ivc-nm'), scroll: 'none', after: 500 });
    await p.eval('G.InvUI.close(); play(); 1');
    await run({ name: 'phone: settings tab', open: "play(); G.game.state = 'paused'; G.ui.settings(() => G.ui.pause()); 1", press: '.nz-m', pick: "!e.classList.contains('on')", look: T('.nz-m.on') });
    // the layout editor: the hall's row of menus as one frame (lobby_bar.js G.mGroups), picked: the editor stays as it is, its name shown
    await run({ name: 'phone: layout editor, the hall menu picked', open: "play(); G.game.state = 'paused'; G.ui.settings(() => G.ui.pause()); document.querySelector('[data-sp=\"mlay\"]').click(); 1", root: '#m-edit', press: '.me-b.grp', look: "document.getElementById('me-name').textContent", scroll: 'none' });
    await p.eval("document.getElementById('me-done') && document.getElementById('me-done').click(); 1");
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  try { fs.writeFileSync(path.join(OUT, 'result.txt'), rows.map((r) => r.join('\t')).join('\n') + '\n'); } catch (e) { /* none */ }
  console.log(fails.length ? `\nNOREDRAW TEST FAILED (${fails.length})` : '\nNOREDRAW TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
