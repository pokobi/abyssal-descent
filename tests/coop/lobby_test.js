'use strict';
// The co-op lobby (js/coop/lobby.js, the room's talk in core.js): two come into a room by its buttons, each sees the other's class and
// readiness, only the host changes the settings (the guest sees them change), the start lights when all are ready and can be pressed
// without waiting (after a question), one comes into the run under way by choosing a class in the lobby, and one leaving is seen.
// Rooms on the local test line (&local=1). Sound off.
//   COOP_PORT=n node tests/coop/lobby_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8797, ORIGIN = `http://127.0.0.1:${PORT}`;
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const MUTE = "try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {} 1";
const ROOM = 'document.querySelector("#coop-lobby.mode-room")';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const open = async (q) => {
    const p = await ch.page(`${ORIGIN}/coop.html?local=1&pc=1${q ? '&' + q : ''}`);
    await p.until("window.G && G.Coop && G.Coop.lobbyEl && G.game && G.game.state === 'title'", 120000);
    await p.booted(); await p.eval(MUTE); return p;
  };
  const errs = [];
  try {
    // ---- two come in by the buttons ----
    const h = await open('');
    check(await h.eval("!!document.querySelector('#coop-lobby.mode-entry') && ['cl-name', 'cl-host', 'cl-code', 'cl-join', 'cl-solo'].every((i) => document.getElementById(i))"), 'the way in: name, make a room, the code and join, back to solo');
    await h.eval("document.getElementById('cl-name').value = 'ホスト'; document.getElementById('cl-host').click(); 1");
    await h.until(`G.Coop.code && ${ROOM}`, 30000);
    const code = await h.eval('G.Coop.code');
    check(await h.eval(`document.querySelector('.lb-bigcode').textContent === '${code}' && !!document.getElementById('cl-link')`), 'the host sees its room code large and the invite link');
    check(await h.eval("document.getElementById('cl-start').disabled"), 'alone, the start cannot be pressed');
    {
      const c = await open('');
      const val = () => c.eval("document.getElementById('cl-code').value + '|' + [...document.querySelectorAll('.lb-cell')].map((x) => x.textContent).join('')");
      await c.eval("document.getElementById('cl-code').focus(); 1");
      await c.send('Input.insertText', { text: 'ab' }); await c.send('Input.insertText', { text: '3' });
      check(await val() === 'AB3|AB3', 'the code is one box: typed on, lower case made capitals, shown in the cells');
      await c.send('Input.insertText', { text: 'cdEFG' });
      check(await val() === 'AB3CD|AB3CD', 'past five letters it stops');
      await c.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 }); await c.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
      check(await val() === 'AB3C|AB3C', 'backspace takes the last one back');
      await c.eval("document.getElementById('cl-code').select(); 1");
      await c.send('Input.insertText', { text: 'q1o0l-z9' });
      check(await val() === 'QZ9|QZ9', 'pasted: the letters a code cannot have (I L O 0 1, signs) left out');
      await c.eval("document.getElementById('cl-code').select(); 1");
      await c.send('Input.insertText', { text: 'https://example.org/coop.html?join=XY2ZQ' });
      check(await val() === 'XY2ZQ|XY2ZQ', 'a whole invite link pasted: its code taken out');
      await c.close();
    }
    const g = await open(`join=${code}`);
    check(await g.eval(`document.getElementById('cl-code').value === '${code}' && document.querySelector('.lb-entry').classList.contains('invite') && document.getElementById('cl-join').classList.contains('primary')`), 'an invite link: the code in, joining first');
    await g.eval("document.getElementById('cl-name').value = 'ゲスト'; document.getElementById('cl-join').click(); 1");
    await g.until(ROOM, 30000);
    await sleep(1500);
    check(await h.eval('G.Coop.players.size === 2') && await g.eval('G.Coop.players.size === 2'), 'two in the room on both sides');
    check(await h.eval("document.querySelectorAll('.lb-slot:not(.empty):not(.out)').length === 2 && document.querySelectorAll('.lb-slot.empty').length === G.Coop.MAX - 2"), 'the host shows two members and the empty places');
    // ---- the class and the readiness are seen across ----
    await g.eval("document.querySelector('.lb-strip [data-k=heavy]').click(); 1");
    await h.until("G.Coop.players.get(1).cls === 'heavy'", 8000).catch(() => {});
    check(await h.eval("G.Coop.players.get(1).cls === 'heavy' && !G.Coop.players.get(1).rdy"), 'the guest chose heavy: the host sees it, not ready');
    check(await h.eval("/ゲストが選択中/.test(document.querySelector('.lb-strip [data-k=heavy]').textContent)"), 'the host\'s class list marks heavy as the guest\'s choice');
    await g.eval("document.getElementById('cl-ready').click(); 1");
    await h.until('G.Coop.players.get(1).rdy', 8000).catch(() => {});
    check(await h.eval('!!G.Coop.players.get(1).rdy && document.getElementById("cl-start").classList.contains("all")'), 'the guest is ready: the host\'s start lights');
    check(await h.eval("/準備OK/.test(document.querySelectorAll('.lb-slot')[1].textContent)"), 'and the guest\'s place says 準備OK');
    await g.eval("document.getElementById('cl-ready').click(); 1");
    await h.until('!G.Coop.players.get(1).rdy', 8000).catch(() => {});
    check(await h.eval('!G.Coop.players.get(1).rdy && !document.getElementById("cl-start").classList.contains("all")'), 'pressed again: ready taken back');
    await g.eval("G.Coop.setReady(true); 1"); await h.until('G.Coop.players.get(1).rdy', 8000).catch(() => {});
    await g.eval("document.querySelector('.lb-strip [data-k=sniper]').click(); 1");
    await h.until("G.Coop.players.get(1).cls === 'sniper'", 8000).catch(() => {});
    check(await h.eval("G.Coop.players.get(1).cls === 'sniper' && !G.Coop.players.get(1).rdy") && await g.eval('!G.Coop.rdy'), 'changing class takes the ready back');
    await h.eval("G.Coop.setClass('mage'); 1");
    await g.until("G.Coop.players.get(0).cls === 'mage'", 8000).catch(() => {});
    check(await g.eval("G.Coop.players.get(0).cls === 'mage'"), 'the guest sees the host\'s class');
    // ---- names changed in the room ----
    await g.send('Page.bringToFront');
    await g.eval("document.querySelector('.lb-slot.me [data-act=rename]').click(); 1");
    check(await g.eval("!!document.querySelector('.lb-nmed input') && document.querySelector('.lb-nmed input').value === 'ゲスト'"), 'pressing your own name opens it for typing');
    await g.eval("document.querySelector('.lb-nmed input').value = 'ミラ'; 1");
    await sleep(1200);
    check(await h.eval("G.Coop.players.get(1).name === 'ゲスト'"), 'nothing goes while it is typed');
    await g.eval("document.querySelector('.lb-nmed input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); 1");
    await h.until("G.Coop.players.get(1).name === 'ミラ'", 8000).catch(() => {});
    check(await h.eval("G.Coop.players.get(1).name === 'ミラ' && /ミラ/.test(document.querySelectorAll('.lb-slot')[1].textContent) && [...document.querySelectorAll('.lb-tag b')].some((b) => b.textContent === 'ミラ') && /ゲスト が ミラ に名前を変えた/.test(document.querySelector('.lb-log').textContent)"), 'the new name of the guest on the host: its place, the name at its feet, the record');
    check(await g.eval("localStorage.getItem('abyss_coop_name') === 'ミラ' && G.Coop.name === 'ミラ'"), 'and it is kept as the way in keeps it');
    await h.eval("G.Coop.setName('アルド'); 1");
    await g.until("G.Coop.players.get(0).name === 'アルド'", 8000).catch(() => {});
    check(await g.eval("G.Coop.players.get(0).name === 'アルド' && /アルド/.test(document.querySelectorAll('.lb-slot')[0].textContent) && /アルドが選択中/.test(document.querySelector('.lb-strip').textContent)"), 'the new name of the host reaches the guest (its place, the class list)');
    await g.eval("G.Coop.setName('  あいうえおかきくけこさしすせそ  '); 1"); await h.until("G.Coop.players.get(1).name !== 'ミラ'", 8000).catch(() => {});
    check(await h.eval("G.Coop.players.get(1).name === 'あいうえおかきくけこさし'"), 'a long name is cut to 12 letters');
    await g.eval("G.Coop.setName('   '); 1"); await h.until("G.Coop.players.get(1).name === 'プレイヤー'", 8000).catch(() => {});
    check(await h.eval("G.Coop.players.get(1).name === 'プレイヤー'"), 'an empty name is プレイヤー');
    await g.eval("G.Coop.setName('<img src=x onerror=window.__x=1>'); 1"); await h.until("/img/.test(G.Coop.players.get(1).name)", 8000).catch(() => {});
    check(await h.eval("!window.__x && !document.querySelector('#coop-lobby img[src=x]') && /&lt;img/.test(document.querySelectorAll('.lb-slot')[1].innerHTML)"), 'a name with a tag in it is shown as letters, never run');
    await g.eval("G.Coop.setName('ミラ'); 1"); await h.until("G.Coop.players.get(1).name === 'ミラ'", 8000).catch(() => {});
    // ---- only the host changes the settings ----
    check(await g.eval("!document.querySelector('[data-d]') && !document.getElementById('cl-ff')") && await h.eval("!!document.querySelector('[data-d=hard]') && !document.getElementById('cl-ff')"), 'the host has the difficulties to press, the guest only sees them; no switch for a friend\'s blasts');
    await g.eval("G.Coop.setDiff({ id: 'hard', lv: 0 }); 1");
    await sleep(600);
    check(await h.eval("G.Coop.diff.id === 'normal' && G.Coop.ff === true"), 'the guest cannot change them; a friend\'s blasts always hurt');
    await h.eval("document.querySelector('[data-d=hard]').click(); 1");
    await g.until("G.Coop.diff.id === 'hard'", 8000).catch(() => {});
    check(await g.eval("G.Coop.diff.id === 'hard' && G.Coop.ff === true && document.querySelector('.lb-diff.on').dataset.dv === 'hard'"), 'the host changed it: the guest sees hard');
    check(await g.eval('G.Coop.rdy === false') && await h.eval("!G.Coop.players.get(1).rdy"), '(the guest was not ready: still not)');
    await g.eval("G.Coop.setReady(true); 1"); await h.until('G.Coop.players.get(1).rdy', 8000).catch(() => {});
    await h.eval("G.Coop.setDiff({ id: 'normal', lv: 0 }); 1"); await sleep(1500);
    check(await h.eval('!!G.Coop.players.get(1).rdy'), 'a setting changed does not take the ready back');
    check(await h.eval("JSON.parse(localStorage.getItem('abyss_coop_room')).d.id === 'normal'"), 'the host\'s settings are kept');
    // ---- the rules open and close ----
    await g.eval("document.querySelector('[data-act=rules]').click(); 1");
    check(await g.eval("document.querySelector('.lb-modal.on') && document.querySelectorAll('.lb-acc').length >= 6 && document.querySelectorAll('.lb-acc.open').length === 1"), 'the rules open, one item open at a time');
    await g.eval("G.Coop.UI.closeModal(); 1");
    // ---- a third: the start asks when someone is not ready, then starts ----
    const t = await open(`room=${code}&name=サード`);
    await t.until(ROOM, 30000);
    await h.until('G.Coop.players.size === 3', 8000).catch(() => {});
    check(await h.eval('G.Coop.players.size === 3 && !document.getElementById("cl-start").classList.contains("all")') && await h.eval("/サード/.test(document.querySelector('.lb-say').textContent)"), 'a third comes in not ready: the host is told whom it waits for');
    // (the third leaves before the start: everyone sees it go)
    await t.close();
    await h.until('G.Coop.players.size === 2', 20000).catch(() => {});
    check(await h.eval('G.Coop.players.size === 2'), 'one who closes the page is let go (said as it went, or by its silence)');
    await g.until('G.Coop.players.size === 2', 8000).catch(() => {});
    check(await g.eval("G.Coop.players.size === 2 && /サード/.test(document.querySelector('.lb-log').textContent)"), 'the guest sees it go too, in the room\'s record');
    await g.eval("G.Coop.setReady(false); 1"); await h.until('!G.Coop.players.get(1).rdy', 8000).catch(() => {});
    await h.eval("document.getElementById('cl-start').click(); 1");
    check(await h.eval("!!document.querySelector('.lb-modal.on [data-y]') && !G.Coop.live"), 'not all ready: the start asks first');
    await h.eval("document.querySelector('.lb-modal.on [data-y]').click(); 1");
    await h.until('G.Coop.live && !!G.game.run && !!G.world', 60000).catch(async (e) => { console.log('host', await h.eval("JSON.stringify({ live: G.Coop.live, run: !!G.game.run, st: G.game.state, modal: !!document.querySelector('.lb-modal.on'), dp: document.getElementById('coop-depart').className, n: G.Coop.players.size })"), h.errs.slice(0, 4).join(' | ')); throw e; });
    await g.until('G.Coop.live && !!G.game.run && !!G.world', 60000);
    check(await g.eval("G.player.cls === 'sniper'") && await h.eval("G.player.cls === 'mage'"), 'started without waiting: each in the class it chose');
    await h.until("document.getElementById('coop-depart').style.display !== 'flex' && !document.getElementById('coop-depart').classList.contains('on')", 30000).catch(() => {});
    check(await h.eval("G.Coop.lobbyEl.style.display === 'none' && !document.getElementById('coop-depart').classList.contains('on')"), 'the lobby and the dark before the area are gone');
    for (const p of [h, g]) await p.eval("G.game.dev = { god: true, speed: 1 }; 1");
    check(await h.eval("G.Coop.players.get(1).name === 'ミラ' && G.Coop.name === 'アルド'") && await g.eval("G.Coop.players.get(0).name === 'アルド' && G.Coop.name === 'ミラ'"), 'in the run, everyone goes by the changed names');
    await sleep(2000);
    check(await h.eval("/ミラ/.test(document.getElementById('coop-hud').textContent)") && await g.eval("/アルド/.test(document.getElementById('coop-hud').textContent)"), 'the lines of the team on screen show them');
    // ---- one into the run under way, by the lobby ----
    const l = await open(`join=${code}`);
    await l.eval("document.getElementById('cl-name').value = 'ノエル'; document.getElementById('cl-join').click(); 1");
    await l.until(`${ROOM} && G.Coop.lateInfo`, 30000).catch(() => {});
    check(await l.eval('!!G.Coop.lateInfo && !!document.getElementById("cl-late") && !G.Coop.live'), 'a newcomer to a run under way waits in the lobby, choosing a class');
    check(await h.eval('G.Coop.pend.size === 1 && G.Coop.players.size === 2'), 'the host holds it apart meanwhile');
    await l.eval("document.querySelector('.lb-strip [data-k=grenadier]').click(); 1");
    await h.until("[...G.Coop.pend.values()][0].cls === 'grenadier'", 8000).catch(() => {});
    check(await h.eval("[...G.Coop.pend.values()][0].cls === 'grenadier'"), 'the host hears its class');
    await l.eval("document.getElementById('cl-late').click(); 1");
    await l.until('G.Coop.live && !!G.game.run && !!G.world && G.Coop.fpOk !== undefined', 60000);
    check(await l.eval("G.player.cls === 'grenadier' && G.Coop.fpOk") && await h.eval('G.Coop.players.size === 3 && G.Coop.pend.size === 0'), 'it came in, in the class it chose, into the same world');
    for (const [n, p] of [['host', h], ['guest', g], ['late', l]]) { if (p.errs.length) errs.push(n + ': ' + p.errs.slice(0, 3).join(' | ')); }
    check(!errs.length, 'no errors on the pages ' + errs.join(' / ').slice(0, 400));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nLOBBY TEST FAILED (${fails.length})` : '\nLOBBY TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
