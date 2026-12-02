'use strict';
// The co-op room in the hall of descent (js/coop/hall.js, the room's talk in core.js, the bell's dialog in lobby.js's frame): a room made at the
// bell, its code box (typed, pasted, an invite link pasted), a friend by the invite link straight into the hall, classes seen across, names
// changed at the bell (cut, emptied, never run as a tag), only the host changes the difficulty, the bell's rules, a third by the room's address
// and its leaving seen, the lift's count, the host's "everyone down" (offered from the shaft's board, asked first), one into the run under
// way from a hall of its own by the lift, the run's end (all down) back to the same hall with the late one now in the room, and the host
// leaving: the others alone in their halls, told the room closed.
// Rooms on the local test line (&local=1). Sound off.
//   COOP_PORT=n node tests/coop/lobby_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8797, ORIGIN = `http://127.0.0.1:${PORT}`;
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const PREP = `try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {}
  G.game.debug = true;
  window.goTo = (x, z, yaw) => { const P = G.player, O = G.Lobby.LAYOUT.origin; P.pos.set(x + O.x, 0.001, z + O.z); P.vel.set(0, 0, 0); P.yaw = yaw || 0; P.pitch = -0.08; return 1; };
  window.play = () => { if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } return 1; };
  window.ring = () => { const e = document.getElementById('hold-ring'); return e ? e.textContent : ''; };
  window.feed = () => (document.getElementById('coop-chat') || {}).textContent || ''; 1`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const open = async (q) => {
    const p = await ch.page(`${ORIGIN}/coop.html?local=1&pc=1${q ? '&' + q : ''}`);
    await p.until('window.G && G.Coop && G.Lobby && G.Lobby.active && G.game.stage === "lobby"', 150000);
    await p.booted(); await p.eval(PREP); return p;
  };
  const J = async (p, expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  const bell = async (p) => { await p.eval("play(); G.Lobby.open('bell'); 1"); await sleep(250); };
  const errs = [];
  try {
    const lift = { x: 0, z: -15.5 };
    // ---- a room made at the bell ----
    const h = await open('');
    await bell(h);
    check(await h.eval("['cl-name', 'cl-host', 'cl-code', 'cl-join', 'cl-solo'].every((i) => document.getElementById(i))"), 'the bell: name, make a room, the code and join, back to solo');
    // the code box: typed in capitals, five at most, letters a code cannot have left out, an invite link pasted gives its code
    const val = () => h.eval("document.getElementById('cl-code').value");
    await h.eval("document.getElementById('cl-code').focus(); 1");
    await h.send('Input.insertText', { text: 'ab' }); await h.send('Input.insertText', { text: '3' });
    check(await val() === 'AB3', 'the code: lower case made capitals');
    await h.send('Input.insertText', { text: 'cdEFG' });
    check(await val() === 'AB3CD', 'past five letters it stops');
    await h.eval("document.getElementById('cl-code').select(); 1"); await h.send('Input.insertText', { text: 'q1o0l-z9' });
    check(await val() === 'QZ9', 'pasted: the letters a code cannot have (I L O 0 1, signs) left out');
    await h.eval("document.getElementById('cl-code').select(); 1"); await h.send('Input.insertText', { text: 'https://example.org/coop.html?join=XY2ZQ' });
    check(await val() === 'XY2ZQ', 'a whole invite link pasted: its code taken out');
    await h.eval("document.getElementById('cl-code').value = 'AB'; document.getElementById('cl-join').click(); 1");
    check(await h.eval("/5文字/.test(document.getElementById('hb-err').textContent) && !G.Coop.net"), 'a code of the wrong length: said, nothing opened');
    await h.eval("document.getElementById('cl-name').value = 'ホスト'; document.getElementById('cl-host').click(); 1");
    await h.until("G.Coop.role === 'host' && G.Coop._inRoom && !!G.Coop.code && G.Coop.hall", 30000);
    const code = await h.eval('G.Coop.code');
    await h.eval(`play(); goTo(${lift.x}, ${lift.z}, 0)`); await h.gameFor(1.5);
    check(/一人では降りられない/.test(await h.eval('ring()')), 'alone in the room, the lift does not leave: it says so');
    await h.eval('goTo(-3, 3, 0)');
    // ---- a friend by the invite link ----
    const g = await open(`join=${code}`);
    await g.until("G.Coop.role === 'guest' && G.Coop._inRoom && G.Coop.hall", 60000);
    await h.until('G.Coop.players.size === 2', 15000).catch(() => {});
    check(await h.eval('G.Coop.players.size === 2') && await g.eval('G.Coop.players.size === 2'), 'two in the room on both sides');
    check(await h.eval("document.querySelectorAll('#coop-hall .hl-p:not(.empty)').length === 2 && document.querySelectorAll('#coop-hall .hl-p.empty').length === G.Coop.MAX - 2"), 'the host\'s panel shows two members and the empty places');
    // ---- the class seen across ----
    await g.eval("G.Lobby.setClass('heavy'); 1");
    await h.until("G.Coop.players.get(1).cls === 'heavy'", 8000).catch(() => {});
    check(await h.eval("G.Coop.players.get(1).cls === 'heavy' && !G.Coop.players.get(1).rdy && /重装兵/.test(document.getElementById('coop-hall').textContent)"), 'the guest put on heavy: the host sees it, not aboard');
    await h.eval("G.Lobby.setClass('mage'); 1");
    await g.until("G.Coop.players.get(0).cls === 'mage'", 8000).catch(() => {});
    check(await g.eval("G.Coop.players.get(0).cls === 'mage'"), 'the guest sees the host\'s class');
    // ---- names changed at the bell ----
    await bell(g);
    await g.eval("document.getElementById('cl-name').value = 'ミラ'; 1");
    await sleep(800);
    check(await h.eval("G.Coop.players.get(1).name !== 'ミラ'"), 'nothing goes while it is typed');
    await g.eval("document.getElementById('hb-rename').click(); G.Coop.UI.closeModal(); 1");
    await h.until("G.Coop.players.get(1).name === 'ミラ'", 8000).catch(() => {});
    check(await h.eval("G.Coop.players.get(1).name === 'ミラ' && /ミラ/.test(document.getElementById('coop-hall').textContent) && /に名前を変えた/.test(feed())"), 'the guest\'s new name on the host: its line on the panel, said in the chat lines');
    check(await g.eval("localStorage.getItem('abyss_coop_name') === 'ミラ' && G.Coop.name === 'ミラ'"), 'and it is kept for next time');
    await h.eval("G.Coop.setName('アルド'); 1");
    await g.until("G.Coop.players.get(0).name === 'アルド'", 8000).catch(() => {});
    check(await g.eval("G.Coop.players.get(0).name === 'アルド' && /アルド/.test(document.getElementById('coop-hall').textContent)"), 'the host\'s new name reaches the guest');
    await g.eval("G.Coop.setName('  あいうえおかきくけこさしすせそ  '); 1"); await h.until("G.Coop.players.get(1).name !== 'ミラ'", 8000).catch(() => {});
    check(await h.eval("G.Coop.players.get(1).name === 'あいうえおかきくけこさし'"), 'a long name is cut to 12 letters');
    await g.eval("G.Coop.setName('   '); 1"); await h.until("G.Coop.players.get(1).name === 'プレイヤー'", 8000).catch(() => {});
    check(await h.eval("G.Coop.players.get(1).name === 'プレイヤー'"), 'an empty name is プレイヤー');
    await g.eval("G.Coop.setName('<img src=x onerror=window.__x=1>'); 1"); await h.until("/img/.test(G.Coop.players.get(1).name)", 8000).catch(() => {});
    await sleep(500);
    // (the game's own drawn signs are pictures too - an icon's <i class="gx"><img>: those are not the name's)
    check(await h.eval("!window.__x && ![...document.querySelectorAll('#coop-hall img, #coop-chat img')].some((e) => !e.closest('.gx')) && /&lt;img/.test(document.getElementById('coop-hall').innerHTML)"), 'a name with a tag in it is shown as letters, never run');
    await g.eval("G.Coop.setName('ミラ'); 1"); await h.until("G.Coop.players.get(1).name === 'ミラ'", 8000).catch(() => {});
    // ---- only the host changes the difficulty ----
    await g.eval("G.Coop.setDiff({ id: 'hard', lv: 0 }); play(); G.Lobby.open('stele'); 1"); await sleep(600);
    check(await h.eval("G.Coop.diff.id === 'normal' && G.Coop.ff === true") && await g.eval("G.game.state !== 'modal' && /ホストが決める/.test(document.getElementById('toasts').textContent)"), 'the guest cannot change it (told so at the stele); a friend\'s blasts always hurt');
    await h.eval("play(); G.Lobby.setDiff({ id: 'hard', lv: 0 }); 1");
    await g.until("G.Coop.diff.id === 'hard' && G.Run.cur.id === 'hard'", 8000).catch(() => {});
    check(await g.eval("G.Coop.diff.id === 'hard' && G.Run.cur.id === 'hard' && /ハード|hard/i.test(document.getElementById('coop-hall').textContent + G.Run.label())"), 'the host changed it: the guest\'s hall follows');
    await g.eval(`play(); goTo(${lift.x + 1}, ${lift.z}, 0)`); await h.until('G.Coop.players.get(1).rdy', 8000).catch(() => {});
    await h.eval("G.Lobby.setDiff({ id: 'normal', lv: 0 }); 1"); await sleep(1500);
    check(await h.eval('!!G.Coop.players.get(1).rdy') && await g.eval("G.Run.cur.id === 'normal'"), 'a difficulty changed does not take the guest off the lift');
    check(await h.eval("JSON.parse(localStorage.getItem('abyss_coop_room')).d.id === 'normal'"), 'the host\'s choice is kept');
    await g.eval('goTo(3, 3, 0)'); await h.until('!G.Coop.players.get(1).rdy', 8000).catch(() => {});
    // ---- the rules, from the bell and back to it ----
    await bell(g);
    await g.eval("document.querySelector('[data-hb=rules]').click(); 1");
    check(await g.eval("!!document.querySelector('.lb-modal.on') && document.querySelectorAll('.lb-acc').length >= 7 && document.querySelectorAll('.lb-acc.open').length === 1 && /降下口/.test(document.querySelector('.lb-modal').textContent)"), 'the rules open, one item open at a time, the hall among them');
    await g.eval("document.querySelector('.lb-modal [data-n]').click(); 1");
    check(await g.eval("!!document.querySelector('.lb-modal.on #cl-link')"), 'closed: back at the bell');
    await g.eval("G.Coop.UI.closeModal(); 1");
    check(await g.eval("G.Coop.lobbyEl.style.display === 'none' && !document.querySelector('.lb-modal.on')"), 'the bell closed: nothing over the hall');
    // ---- a third by the room's address, and its leaving ----
    const t = await open(`room=${code}&name=サード`);
    await t.until('G.Coop._inRoom && G.Coop.hall', 60000);
    await h.until('G.Coop.players.size === 3', 8000).catch(() => {});
    await h.eval(`play(); goTo(${lift.x - 1}, ${lift.z}, 0)`); await h.gameFor(1.0);
    check(await h.eval('G.Coop.players.size === 3') && /1 \/ 3/.test(await h.eval('ring()')), 'a third in: the host on the lift waits for all three ' + await h.eval('ring()'));
    await t.close();
    await h.until('G.Coop.players.size === 2', 20000).catch(() => {});
    check(await h.eval('G.Coop.players.size === 2'), 'one who closes the page is let go (said as it went, or by its silence)');
    await g.until('G.Coop.players.size === 2', 8000).catch(() => {});
    check(await g.eval("G.Coop.players.size === 2 && /サード/.test(feed())"), 'the guest sees it go too, in the chat lines');
    // ---- everyone down: the host on the lift, the guest not ----
    await h.gameFor(0.5);
    const offer = await h.eval("(() => { const ids = []; G.Lobby.consider((p, r, d) => ids.push(d.id)); return ids.join(); })()");
    check(/coop_lift/.test(offer), 'the host on the lift, not all aboard: the shaft\'s board offers everyone down ' + offer);
    check(await g.eval("(() => { const ids = []; G.Lobby.consider((p, r, d) => ids.push(d.id)); return !/coop_lift/.test(ids.join()); })()"), 'a guest is not offered it');
    await h.eval("G.Lobby.open('coop_lift'); 1"); await sleep(300);
    check(await h.eval("/全員で降りる/.test(document.getElementById('screens').textContent) && !G.Coop.live"), 'it asks first');
    await h.eval("[...document.querySelectorAll('#screens .choice')].find((c) => /全員で降りる/.test(c.textContent)).click(); 1");
    await h.until('G.Coop.live && !!G.game.run && !G.game.run.lobby && !!G.world', 60000);
    await g.until('G.Coop.live && !!G.game.run && !G.game.run.lobby && !!G.world && G.Coop.fpOk !== undefined', 60000);
    check(await g.eval("G.player.cls === 'heavy' && G.Coop.fpOk") && await h.eval("G.player.cls === 'mage'"), 'started without waiting: each in the class it put on, the same world');
    await h.running(null, 90000); await g.running(null, 90000);
    await h.until("!document.getElementById('coop-depart').classList.contains('on')", 30000).catch(() => {});
    check(await h.eval("G.Coop.lobbyEl.style.display === 'none' && !document.getElementById('coop-depart').classList.contains('on') && document.getElementById('coop-hall').style.display === 'none'"), 'the dark before the area is gone; the hall\'s panel too');
    for (const p of [h, g]) await p.eval("G.game.dev = { god: true, speed: 1 }; play()");
    await sleep(1500);
    check(await h.eval("/ミラ/.test(document.getElementById('coop-hud').textContent)") && await g.eval("/アルド/.test(document.getElementById('coop-hud').textContent)"), 'the lines of the team on screen go by the changed names');
    // ---- one into the run under way, from a hall of its own ----
    const l = await open(`join=${code}`);
    await l.until('!!G.Coop.lateInfo && G.Coop._inRoom && G.Coop.hall', 60000).catch(() => {});
    const l0 = await J(l, "return { late: !!G.Coop.lateInfo, live: G.Coop.live, hall: G.Coop.hall, panel: document.getElementById('coop-hall').textContent, a: G.Coop.lateInfo && G.Coop.lateInfo.a };");
    check(l0.late && !l0.live && l0.hall && /仲間は降下中（エリア 1）/.test(l0.panel), 'a newcomer to a run under way stands in a hall of its own: "仲間は降下中（エリア 1）" ' + JSON.stringify(l0));
    check(await h.eval('G.Coop.pend.size === 1 && G.Coop.players.size === 2'), 'the host holds it apart meanwhile');
    await l.eval("play(); G.Lobby.open('stele'); 1"); await sleep(300);
    check(await l.eval("G.game.state !== 'modal' && /冒険の途中/.test(document.getElementById('toasts').textContent)"), 'it cannot change the difficulty');
    await l.eval("play(); G.Lobby.setClass('grenadier'); 1");
    await h.until("[...G.Coop.pend.values()][0].cls === 'grenadier'", 8000).catch(() => {});
    check(await h.eval("[...G.Coop.pend.values()][0].cls === 'grenadier'"), 'the host hears its class');
    await l.eval(`play(); goTo(${lift.x}, ${lift.z}, 0)`);
    await l.until('G.Coop.live && !!G.game.run && !G.game.run.lobby && !!G.world && G.Coop.fpOk !== undefined', 60000);
    check(await l.eval("G.player.cls === 'grenadier' && G.Coop.fpOk && G.game.area === 1") && await h.eval('G.Coop.players.size === 3 && G.Coop.pend.size === 0'), 'two seconds on its lift: it came into the run, in the class it chose, into the same world');
    await l.running(null, 90000); await l.eval("G.game.dev = { god: true, speed: 1 }; play()");
    // ---- all down: everyone back to the same hall, the room open ----
    await h.eval("G.Coop.send({ t: 'wipe' }); G.Coop.ended('全滅', 'エリア 1 で倒れた'); 1");
    for (const p of [g, l]) await p.until("!!document.getElementById('coop-tohall')", 15000).catch(() => {});
    check(await h.eval("!!document.getElementById('coop-tohall') && /降下口へ戻る/.test(document.getElementById('coop-tohall').textContent)") && await g.eval("!!document.getElementById('coop-tohall')"), 'all down: the end screen offers the way back to the hall');
    for (const p of [h, g, l]) await p.eval("document.getElementById('coop-tohall').click(); 1");
    for (const p of [h, g, l]) await p.until('G.Coop.hall && G.Lobby.active && !G.Coop.live', 20000).catch(() => {});
    await h.until('G.Coop.players.size === 3', 10000).catch(() => {});
    await l.until('G.Coop.players.size === 3', 10000).catch(() => {});
    const back = await Promise.all([h, g, l].map((p) => J(p, "return { hall: G.Coop.hall, room: G.Coop._inRoom, n: G.Coop.players.size, late: !!G.Coop.lateInfo, back: document.getElementById('coop-back').style.display };")));
    check(back.every((b) => b.hall && b.room && b.n === 3 && !b.late && b.back === 'none'), 'everyone back in the hall, the three of them in the room (the late one now a member) ' + JSON.stringify(back));
    // ---- the host leaves: the others alone in their halls ----
    await h.eval('G.Coop.quit(); 1');
    for (const p of [g, l]) await p.until('!G.Coop._inRoom && G.Coop.hall', 70000).catch(() => {});
    const alone = await Promise.all([g, l].map((p) => J(p, "return { room: G.Coop._inRoom, hall: G.Coop.hall, n: G.Coop.players.size, net: !!G.Coop.net, toast: /部屋が閉じました/.test(document.getElementById('toasts').textContent), conn: G.Coop.lobbyEl.classList.contains('conn-on') };")));
    check(alone.every((a) => !a.room && a.hall && a.n === 0 && !a.net && a.toast && !a.conn), 'the host gone: each guest alone in its hall, told the room closed ' + JSON.stringify(alone));
    for (const [n, p] of [['host', h], ['guest', g], ['late', l]]) { const e = p.errs.filter((x) => !/peerjs|cdn\.jsdelivr|favicon/i.test(x)); if (e.length) errs.push(n + ': ' + e.slice(0, 3).join(' | ')); }
    check(!errs.length, 'no errors on the pages ' + errs.join(' / ').slice(0, 400));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nLOBBY TEST FAILED (${fails.length})` : '\nLOBBY TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
