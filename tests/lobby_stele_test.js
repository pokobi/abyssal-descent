'use strict';
// The difficulty stele of the hall of descent (js/lobby_stele.js): its card when walked up to; its screen in the hall's manner (the line
// drawing in its heading, one plain button that leaves, Esc, every thing pressed a button); a difficulty chosen turns the lift's sign and
// lights its band on the stone, and the lift goes down into it; the extra hidden until hard (or a harder one) is cleared, its levels, the
// ones still shut with what opens them; how each stands cleared (times for a real clear, a mark for one a harder clear passed); the arrows;
// opened from the row at the top right; a record of a run under way deleted, another taken up; a shared game's guest sees it but cannot
// choose, told why, no record offered (the hooks; the real guest: tests/coop/descent_lobby_test.js); on a phone, its button to close in
// view and pressed with a finger.
//   node tests/lobby_stele_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9971;
const EMOJI = '/[\\u{1F300}-\\u{1FAFF}\\u2600-\\u26FF\\u{1F000}-\\u{1F2FF}]/u'; // (the dingbats left out: the mark of a difficulty passed is one)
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
    await p.eval(`G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.data.settings.lobbyAsked = true; G.sfx.setVolume && G.sfx.setVolume(0); G.game.debug = true;
      G.input.requestLock = () => { if (!G.input.locked) { G.input.locked = true; G.emit('lockchange', true); } };
      G.input.exitLock = () => { if (G.input.locked) { G.input.locked = false; G.emit('lockchange', false); } };
      for (let i = 1; i <= G.game.SLOTS; i++) G.game.clearRun(i);
      G.save.data.records.clears = { normal: 1 }; delete G.save.data.extraLv; G.save.write();
      window.play = () => { G.ui.clearScreen(); G.game.state = 'playing'; G.input.locked = true; return 1; };
      window.goTo = (x, z, yaw) => { const P = G.player, O = G.Lobby.LAYOUT.origin; P.pos.set(x + O.x, 0.001, z + O.z); P.vel.set(0, 0, 0); P.yaw = yaw || 0; P.pitch = -0.12; return 1; };
      window.scr = () => { const s = document.querySelector('#screens .nd'); return s ? s.textContent.replace(/\\s+/g, ' ') : ''; };
      window.rowT = (id) => { const r = document.querySelector('#screens .nd-row[data-t=' + id + ']'); return r ? r.textContent.replace(/\\s+/g, ' ').trim() : null; };
      window.cardT = (t) => { const r = document.querySelector('#screens .nd-row[data-t="' + t + '"]'); return r ? r.textContent.replace(/\\s+/g, ' ').trim() : null; };
      window.crownsIn = (sel) => { const r = document.querySelector(sel); return r ? r.querySelectorAll('.nd-cr > i').length : -1; };
      window.lvs = () => ['1', '2', '3'].flatMap((t) => { const w = document.querySelector('#screens .nd-row[data-t="' + t + '"]'); return w ? w.querySelector('.nd-lv') ? [...w.querySelectorAll('.nd-lv [data-lv]')] : [w] : []; }).map((b) => b.classList.contains('shut') ? 'x' : 'o').join(''); // (a third shut whole is one)
      window.state = () => ({ key: G.Run.key(), sign: G.world.lobbyRefs && G.world.lobbyRefs.sign && G.world.lobbyRefs.sign.sig, glow: G.Lobby.stele.glow().sig, lit: Object.keys(G.Lobby.stele.glow().planes).filter((k) => G.Lobby.stele.glow().planes[k].visible && G.Lobby.stele.glow().planes[k].userData.k === 1).join() });
      G.Lobby.enter({ noAsk: true }); G.Lobby.setDiff({ id: 'normal', lv: 0 }); play(); 1`);
    const key = (code, vk) => p.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key: code, windowsVirtualKeyCode: vk }).then(() => p.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code, windowsVirtualKeyCode: vk }));
    const settle = async () => { await p.frames(3); await sleep(150); };

    // ---- the card, walked up to
    const S = await J('return G.Lobby.LAYOUT.stations.stele;');
    await p.eval(`play(); goTo(${S.x}, ${S.z + 3.2}, 0)`); await settle();
    const cd = await J("const el = G.ui.el.interact; return { on: !el.classList.contains('hidden'), t: el.textContent.replace(/\\s+/g, ' '), svg: !!el.querySelector(':is(.ip-icon, .nd-ic) svg') };");
    check(cd.on && /難易度の碑/.test(cd.t) && /昇降機：\s*ノーマル/.test(cd.t) && /敵のHP/.test(cd.t) && /魂の灯火/.test(cd.t) && /選ぶ/.test(cd.t) && cd.svg, 'walking up to it: its card says where the lift goes and what it holds, with its line drawing ' + JSON.stringify(cd.t.slice(0, 160)));

    // ---- its screen
    await p.eval("G.Lobby.open('stele'); 1"); await settle();
    const s1 = await J(`const s = document.querySelector('#screens .nd'), cl = document.querySelector('#ls-close'), E = ${EMOJI};
      const press = [...s.querySelectorAll('[data-d], [data-lv], [data-go], [data-del], #ls-close')];
      return { open: !!s, st: G.game.state, head: /難易度の碑/.test(s.querySelector('.nu-ttl').textContent), close: cl && cl.textContent.trim(), esc: cl && cl.hasAttribute('data-esc'), primary: !!s.querySelector('.nu-go, .btn.primary'), xs: !!s.querySelector('.nd-row[data-t="1"]'),
        buttons: press.every((b) => b.tagName === 'BUTTON'), emoji: E.test(s.querySelector('.nu-ttl').textContent) || [...s.querySelectorAll('button')].some((b) => E.test(b.textContent)), easy: rowT('easy'), normal: rowT('normal'), hard: rowT('hard'), extra: rowT('extra') };`);
    check(s1.open && s1.st === 'modal' && s1.head, 'E there: its screen, the line drawing in its heading ' + JSON.stringify(s1).slice(0, 200));
    check(/閉じる/.test(s1.close) && s1.esc && !s1.primary, 'one button that leaves, a plain one (no gold button on it), taken by Esc');
    check(s1.buttons && !s1.emoji, 'every thing pressed is a button, none with an emoji');
    check(s1.extra === null && !s1.xs, 'hard not cleared: no extra');
    check(/✓/.test(s1.easy) && !/回/.test(s1.easy) && /クリア 1 回/.test(s1.normal) && /まだクリアしていない/.test(s1.hard), 'cleared: times for normal, a mark for easy (passed by normal), hard not yet ' + JSON.stringify([s1.easy, s1.normal, s1.hard]));

    // ---- a difficulty chosen: the sign, the stone, the lift
    await p.eval("document.querySelector('#screens [data-d=hard]').click(); 1"); await settle();
    const h1 = await J("return Object.assign(state(), { on: (document.querySelector('#screens .nd-row.on') || { dataset: {} }).dataset.t, tag: true, now: (document.querySelector('#nd-lift') || {}).textContent });");
    check(h1.key === 'hard' && h1.sign === 'hard' && h1.on === 'hard' && h1.tag && /ハード/.test(h1.now), 'hard chosen: the lift\'s sign turns, the row marked ' + JSON.stringify(h1));
    check(h1.glow.startsWith('hard') && h1.lit === 'hard', 'and gold is laid in the cuts of its band on the stone ' + JSON.stringify([h1.glow, h1.lit]));
    // Esc
    await key('Escape', 27); await settle();
    const e1 = await J("return { gone: !document.querySelector('#screens .nd'), st: G.game.state, key: G.Run.key() };");
    check(e1.gone && e1.st !== 'modal' && e1.key === 'hard', 'Esc closes it, the choice kept ' + JSON.stringify(e1));
    // the card follows
    await p.eval(`play(); goTo(${S.x}, ${S.z + 3.2}, 0)`); await settle();
    check(/昇降機：\s*ハード/.test(await p.eval("G.ui.el.interact.textContent")), 'the card says hard now');
    // Alt held: the pointer out (js/freeptr.js), the card's key pressed with it opens the screen
    await p.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'AltLeft', key: 'Alt', windowsVirtualKeyCode: 18, modifiers: 1, location: 1 }); await settle();
    const ap = await J("const k = document.querySelector('#interact-panel:not(.hidden) .ip-key[data-press]'), r = k && k.getBoundingClientRect(); return { free: G.FreePtr.on(), st: G.game.state, k: !!k, at: r ? [r.left + r.width / 2, r.top + r.height / 2] : null, pe: k ? getComputedStyle(k).pointerEvents : '' };");
    if (ap.at) for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x: ap.at[0], y: ap.at[1], button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1, modifiers: 1 });
    await settle();
    const ap2 = await J("return { open: !!document.querySelector('#screens .nd'), st: G.game.state, free: G.FreePtr.on() };");
    check(ap.free && ap.st === 'playing' && ap.k && ap.pe === 'auto' && ap2.open && ap2.st === 'modal', 'Alt held: the card\'s key (E 選ぶ) pressed with the pointer opens the screen ' + JSON.stringify([ap, ap2]));
    // with the screen up, Alt lets nothing out (the screen has the pointer already)
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'AltLeft', key: 'Alt', windowsVirtualKeyCode: 18, location: 1 }); await settle();
    await p.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'AltLeft', key: 'Alt', windowsVirtualKeyCode: 18, modifiers: 1, location: 1 }); await settle();
    const ap3 = await J("return { open: !!document.querySelector('#screens .nd'), st: G.game.state, free: G.FreePtr.on() };");
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'AltLeft', key: 'Alt', windowsVirtualKeyCode: 18, location: 1 }); await settle();
    check(ap3.open && ap3.st === 'modal' && !ap3.free, 'with the screen up, Alt does not let the pointer out ' + JSON.stringify([ap2, ap3]));
    await p.eval("document.querySelector('#ls-close').click(); 1"); await settle();

    // ---- the extra: hidden until hard is cleared; its levels
    await p.eval("G.save.data.records.clears = { hard: 1 }; G.save.write(); play(); G.Lobby.open('stele'); 1"); await settle();
    const x1 = await J(`return { c1: cardT(1), c2: cardT(2), c3: cardT(3), n1: crownsIn('#screens .nd-row[data-t="1"]'), n2: crownsIn('#screens .nd-row[data-t="2"]'), n3: crownsIn('#screens .nd-row[data-t="3"]'), lv: lvs(), lock: !!document.querySelector('#screens .nd-lv [data-lv="2"] svg'), one: (document.querySelector('#screens .nd-lv [data-lv="1"]') || {}).textContent, easy: rowT('easy'), normal: rowT('normal'), row: rowT('extra') };`);
    check(/エクストラ/.test(x1.c1) && /ナイトメア/.test(x1.c2) && /アビス/.test(x1.c3) && x1.n1 === 1 && x1.n2 === 2 && x1.n3 === 3 && x1.row === null, 'hard cleared: the extra\'s three side by side, a crown for each guardian at once (1 / 2 / 3) ' + JSON.stringify(x1));
    check(x1.lv === 'oxxxxxx' && x1.lock && x1.one === '1' && /エクストラ5(を|\s*)クリアで解放/.test(x1.c2) && /ナイトメア5(を|\s*)クリアで解放/.test(x1.c3), 'level 1 open, 2-5 shut with a lock; the nightmare and the abyss locked with what opens them ' + JSON.stringify(x1));
    check(/✓/.test(x1.easy) && /✓/.test(x1.normal), 'hard cleared alone: easy and normal marked as passed');
    await p.eval("document.querySelector('#screens .nd-lv [data-lv=\"2\"]').click(); 1"); await settle();
    const x2 = await J("return { key: G.Run.key(), det: (document.querySelector('#nd-seen') || {}).textContent };");
    check(x2.key === 'hard' && /エクストラ1をクリアで解放/.test(x2.det), 'a shut level: not taken, what opens it shown ' + JSON.stringify(x2));
    await p.eval("G.save.data.records.clears = { hard: 1, extra2: 1 }; G.save.write(); play(); G.Lobby.open('stele'); 1"); await settle();
    const x3 = await J(`const c = (n) => document.querySelector('#screens .nd-lv [data-lv="' + n + '"]').className; return { lv: lvs(), c1: c(1), c2: c(2) };`);
    check(x3.lv === 'oooxxxx' && /pass/.test(x3.c1) && /clr/.test(x3.c2) && !/pass/.test(x3.c2), 'extra 2 cleared: levels 1-3 open; 1 marked as passed, 2 as cleared ' + JSON.stringify(x3));
    await p.eval("document.querySelector('#screens .nd-lv [data-lv=\"3\"]').click(); 1"); await settle();
    const x4 = await J('return state();');
    check(x4.key === 'extra3' && x4.sign === 'extra3' && x4.lit === 'extra' && G_ok(x4), 'extra 3 chosen: the sign and the extra\'s notches ' + JSON.stringify(x4));
    function G_ok(s) { return s.glow.startsWith('extra3'); }
    // the arrows
    await key('ArrowUp', 38); await settle();
    const k1 = await p.eval('G.Run.key()');
    await key('ArrowDown', 40); await settle();
    const k2 = await p.eval('G.Run.key()');
    await key('ArrowLeft', 37); await settle();
    const k3 = await p.eval('G.Run.key()');
    check(k1 === 'hard' && k2 === 'extra3' && k3 === 'extra2', 'the arrows: up and down through the difficulties, left and right through the levels ' + JSON.stringify([k1, k2, k3]));
    await key('Escape', 27); await settle();

    // ---- the nightmare: extra 5 cleared opens its level 1 (inner lv 6); the arrows cross from one card to the next
    await p.eval("G.save.data.records.clears = { hard: 1, extra5: 1 }; G.save.write(); play(); G.Lobby.open('stele'); 1"); await settle();
    const n1 = await J(`return { lv: lvs(), six: (document.querySelector('#screens .nd-lv [data-lv="6"]') || {}).textContent, c2: cardT(2), c3: cardT(3) };`);
    check(n1.lv === 'ooooooxxxxx' && n1.six === '1' && /ナイトメア[15](を|\s*)クリアで解放/.test(n1.c3), 'extra 5 cleared: the nightmare\'s level 1 opens (its own number), the abyss still locked ' + JSON.stringify(n1));
    await p.eval("document.querySelector('#screens .nd-lv [data-lv=\"6\"]').click(); 1"); await settle();
    const n2 = await J(`return Object.assign(state(), { lab: G.Run.label(), det: (document.querySelector('#screens .nd-h') || {}).textContent, cr: crownsIn('#screens .nd-h'), now: (document.querySelector('#nd-lift') || {}).textContent, on: (document.querySelector('#screens .nd-row.on') || {}).dataset });`);
    check(n2.key === 'extra6' && n2.lab === 'ナイトメア1' && /ナイトメア1/.test(n2.det) && n2.cr === 2 && /ナイトメア1/.test(n2.now) && n2.on && n2.on.t === '2' && n2.glow.startsWith('extra6'), 'nightmare 1 chosen: inner level 6, named and crowned as the nightmare, its card lit ' + JSON.stringify(n2));
    await key('ArrowLeft', 37); await settle();
    const n3 = await p.eval('G.Run.key()');
    await key('ArrowRight', 39); await settle();
    const n4 = await p.eval('G.Run.key()');
    check(n3 === 'extra5' && n4 === 'extra6', 'left and right cross from the nightmare to the extra and back ' + JSON.stringify([n3, n4]));
    await key('Escape', 27); await settle();

    // ---- the abyss: extra lv 10 (nightmare 5) cleared opens it; its card is one button
    await p.eval("G.save.data.records.clears = { hard: 1, extra10: 1 }; G.save.write(); play(); G.Lobby.open('stele'); 1"); await settle();
    const a1 = await J(`const b = document.querySelector('#screens .nd-row[data-t="3"] .nd-hit'); return { lv: lvs(), btn: !!b && b.tagName === 'BUTTON' && b.dataset.lv === '11', c3: cardT(3) };`);
    check(a1.lv === 'ooooooooooo' && a1.btn && /アビス/.test(a1.c3), 'nightmare 5 cleared: the abyss opens, its whole card the button ' + JSON.stringify(a1));
    await p.eval("document.querySelector('#screens .nd-row[data-t=\"3\"] .nd-hit').click(); 1"); await settle();
    const a2 = await J(`return Object.assign(state(), { lab: G.Run.label(), cr: crownsIn('#screens .nd-h'), det: (document.querySelector('#nd-seen') || {}).textContent, on: document.querySelector('#screens .nd-row[data-t="3"]').classList.contains('on') });`);
    check(a2.key === 'extra11' && a2.lab === 'アビス' && a2.cr === 3 && a2.on && /3体同時/.test(a2.det) && !/至高の試練/.test(a2.det), 'the abyss chosen: inner level 11, three crowns, three guardians at once ' + JSON.stringify(a2));
    await key('ArrowLeft', 37); await settle();
    const a3 = await p.eval('G.Run.key() + "|" + G.Run.label()');
    check(a3 === 'extra10|ナイトメア5', 'left from the abyss: nightmare 5 ' + a3);
    await key('Escape', 27); await settle();
    await p.eval("G.save.data.records.clears = { hard: 1, extra2: 1 }; G.save.write(); G.Lobby.setDiff({ id: 'extra', lv: 3 }); 1");

    // ---- from the row at the top right
    await p.eval('play()'); await settle();
    await p.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'AltLeft', key: 'Alt', windowsVirtualKeyCode: 18, modifiers: 1, location: 1 });
    await p.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code: 'Digit1', key: '1', windowsVirtualKeyCode: 49, modifiers: 1 }); await sleep(300);
    const b1 = await J("return { open: !!document.querySelector('#screens .nd'), first: G.Lobby.bar.list()[0].id };");
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Digit1', key: '1', windowsVirtualKeyCode: 49, modifiers: 1 });
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'AltLeft', key: 'Alt', windowsVirtualKeyCode: 18, location: 1 });
    check(b1.open && b1.first === 'stele', 'Alt+1 (the row\'s first, 難易度) opens it ' + JSON.stringify(b1));
    await p.eval("document.querySelector('#ls-close').click(); 1"); await settle();

    // ---- down the lift, into the difficulty chosen
    await p.eval("play(); G.Lobby.open('stele'); document.querySelector('#screens [data-d=hard]').click(); document.querySelector('#ls-close').click(); play(); G.Lobby.descend(); 1");
    await p.until("G.game.stage !== 'lobby' && !!G.world && !G.world.lobby && !!G.game.run && !G.game.run.lobby", 40000);
    await p.running(null, 90000); await p.eval('play()');
    const d1 = await J("return { area: G.game.area, diff: G.game.run.diff && G.game.run.diff.id, slot: G.game.slot };");
    check(d1.area === 1 && d1.diff === 'hard' && d1.slot === 1, 'down the lift: area 1 of hard, in the first free record ' + JSON.stringify(d1));
    await p.eval('G.game.saveRun(G.game.area, G.game.stage); G.game.toLobby(); 1'); await sleep(600);

    // ---- the records: one deleted, one taken up
    await p.eval(`(() => { const now = Date.now(); localStorage.setItem(G.game.runKey(2), JSON.stringify({ v: 1, area: 4, t: now - 9e6, cls: 'soldier', run: { diff: { id: 'normal', lv: 0 }, cls: 'soldier' } })); })(); play(); G.Lobby.open('stele'); 1`); await settle();
    const r1 = await J("return { go: [...document.querySelectorAll('#screens [data-go]')].map((b) => b.dataset.go).join(), t: ((document.querySelector('#screens [data-go=\"1\"]') || { parentNode: {} }).parentNode || {}).textContent };");
    check(r1.go === '1,2' && /ハード/.test(r1.t) && /エリア 1/.test(r1.t), 'its records: the two runs under way ' + JSON.stringify(r1));
    await p.eval("document.querySelector('#screens [data-del=\"2\"]').click(); 1"); await settle();
    const r2 = await J("return /記録を消しますか/.test(document.getElementById('screens').textContent);");
    await p.eval("[...document.querySelectorAll('#screens .choice')].find((c) => /消す/.test(c.textContent) && !/やめる/.test(c.textContent)).click(); 1"); await settle();
    const r3 = await J("return { back: !!document.querySelector('#screens .nd'), go: [...document.querySelectorAll('#screens [data-go]')].map((b) => b.dataset.go).join(), gone: !G.game.loadRun(2) };");
    check(r2 && r3.back && r3.go === '1' && r3.gone, 'one deleted (asked first): gone, back on the stele\'s screen ' + JSON.stringify(r3));
    await p.eval("document.querySelector('#screens [data-go=\"1\"]').click(); 1");
    await p.until("!G.Lobby.active && !!G.game.run && !G.game.run.lobby && !G.world.lobby", 40000);
    await p.running(null, 90000); await p.eval('play()');
    const r4 = await J("return { area: G.game.area, slot: G.game.slot, diff: G.game.run.diff && G.game.run.diff.id };");
    check(r4.area === 1 && r4.slot === 1 && r4.diff === 'hard', 'the other taken up: the run goes on from it ' + JSON.stringify(r4));
    await p.eval('G.game.toLobby(); 1'); await sleep(600);

    // ---- a guest of a shared game (the hooks)
    await p.eval("(() => { const H = G.Lobby.hooks; H.canSetDiff = () => false; H.diffWhy = () => '難易度は アルド が決める'; H.canResume = () => false; })(); play(); G.Lobby.open('stele'); 1"); await settle();
    const k0 = await p.eval('G.Run.key()');
    await p.eval("document.querySelector('#screens [data-d=easy]').click(); 1"); await settle();
    const g1 = await J("return { why: (document.querySelector('#screens .nd-shut') || {}).textContent, recs: !!document.querySelector('#screens .nd-rec') || !!document.querySelector('#screens [data-go]'), key: G.Run.key(), det: (document.querySelector('#nd-seen') || {}).textContent };");
    check(/アルド が決める/.test(g1.why) && !g1.recs && g1.key === k0 && /イージー/.test(g1.det), 'a guest: told why in one line, can look at each but not choose, no record offered ' + JSON.stringify([g1.why, g1.key]));
    await p.eval(`document.querySelector('#ls-close').click(); play(); goTo(${S.x}, ${S.z + 3.2}, 0)`); await settle();
    const g2 = await p.eval("G.ui.el.interact.textContent");
    check(/アルド が決める/.test(g2) && /見る/.test(g2), 'and its card says so');
    await p.eval("(() => { const H = G.Lobby.hooks; H.canSetDiff = H.diffWhy = H.canResume = null; })(); play(); 1");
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
    await m.eval("G.save.data.settings.askTutorial = false; G.sfx.setVolume && G.sfx.setVolume(0); G.Lobby.enter({ noAsk: true }); G.ui.clearScreen(); G.game.state = 'playing'; G.input.requestLock(); G.Lobby.open('stele'); 1");
    await m.frames(3); await sleep(500);
    for (const [w, h] of [[844, 390], [667, 375]]) {
      await m.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await m.frames(3); await sleep(400);
      const c = await MJ("const b = document.querySelector('#ls-close').getBoundingClientRect(), r = document.querySelector('#screens [data-d=normal]').getBoundingClientRect(); return { b: [b.left, b.top, b.right, b.bottom].map(Math.round), h: Math.round(b.height), row: Math.round(r.height), W: innerWidth, H: innerHeight };");
      check(c.b[0] >= 0 && c.b[1] >= 0 && c.b[2] <= c.W && c.b[3] <= c.H && c.h >= 36 && c.row >= 40, `a phone ${w}x${h}: its button to close in view, it and the rows big enough for a finger ` + JSON.stringify(c));
    }
    const tp = await MJ("const b = document.querySelector('#ls-close').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];");
    await m.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: tp[0], y: tp[1] }] }); await sleep(60);
    await m.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(400);
    check(await m.eval("!document.querySelector('#screens .ls-a') && G.game.state !== 'modal'"), 'a tap on it closes the screen');
    const merrs = m.errs.filter((e) => !/favicon/i.test(e));
    check(!merrs.length, 'no errors (phone) ' + merrs.slice(0, 3).join(' | ').slice(0, 600));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nLOBBY STELE TEST FAILED (${fails.length})` : '\nLOBBY STELE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
