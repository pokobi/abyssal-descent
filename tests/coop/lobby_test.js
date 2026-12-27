'use strict';
// The shared hall of descent (js/coop/hall.js, the room's talk in core.js): a room of a test's (?room=X&host=1) - alone in it, the hall is
// solo's -, a friend into it by an old room link (?join=), classes seen across, names changed at the friends' bell (cut, emptied, never run
// as a tag), only the host changes the difficulty, the rules from the friends' screen, a third by the room's address
// and its leaving seen, the lift's count, the host's "everyone down" (offered from the shaft's board, asked first), one into the run under
// way from a hall of its own by the lift, the run's end (all down) back to the same hall with the late one now in the room, and the host
// leaving: the others alone in their halls, told the room closed.
// Rooms on the local test line (cdp.js). Sound off.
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
    const p = await ch.page(`${ORIGIN}/index.html?pc=1${q ? '&' + q : ''}`);
    await p.until('window.G && G.Coop && G.Lobby && G.Lobby.active && G.game.stage === "lobby"', 150000);
    await p.booted(); await p.eval(PREP); return p;
  };
  const J = async (p, expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  const bell = async (p) => { await p.eval("play(); G.Lobby.open('bell'); 1"); await sleep(250); };
  const errs = [];
  try {
    const lift = { x: 0, z: -17.5 };
    // ---- a room of a test's: alone in it, the hall is solo's ----
    const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', code = 'L' + Array.from({ length: 6 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
    const h = await open(`room=${code}&host=1&name=ホスト`);
    await h.until("G.Coop.role === 'host' && G.Coop._inRoom && G.Coop.hall", 30000);
    check(await h.eval("!G.Coop.inRoom() && !G.Lobby.hooks.descend && !G.Lobby.hooks.canDescend && document.getElementById('coop-hall').style.display === 'none'"), 'the host alone: the hall is solo\'s (the lift its own, no panel)');
    // ---- a friend by an old room link ----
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
    // ---- the hall's rules on both pages: every wait one second at most; the range's 弾を減らさない each one's own ----
    const waits = "(() => { const P = G.player, A = G.abilities, s = P.skills.find((x) => x && !A.isUlt(x)), u = P.skills[0]; s.cd = 0; u.cd = 0; A.consume(s); A.consume(u); P.grapple.state = 'attached'; P.detachGrapple(false); P.grapple.state = 'none'; P.pileCd = P.pileCdMax(); G.Lobby.tick(0.016); const r = [s.cd, u.cd, P.grappleCd, P.pileCd].every((x) => x > 0.9 && x <= 1); for (const k of P.skills) if (k) k.cd = 0; P.grappleCd = 0; P.pileCd = 0; return r; })()";
    check(await h.eval(waits) && await g.eval(waits), 'in the shared hall too, every wait after a use is one second at most (host and guest)');
    await g.eval("G.Lobby.setRange({ inf: true }); G.Lobby.tick(0.016); 1"); await h.eval('G.Lobby.tick(0.016); 1');
    const infG = await g.eval("G.player.stats.infAmmo > 0"), infH = await h.eval("G.player.stats.infAmmo > 0");
    await g.eval("G.Lobby.setRange({ inf: false }); G.Lobby.tick(0.016); 1");
    check(infG && !infH && !(await g.eval("G.player.stats.infAmmo > 0")), 'the guest\'s 弾を減らさない is the guest\'s alone, and goes off again ' + JSON.stringify([infG, infH]));
    // ---- names changed at the friends' bell ----
    await bell(g);
    await g.eval("document.getElementById('fr-name').value = 'ミラ'; 1");
    await sleep(800);
    check(await h.eval("G.Coop.players.get(1).name !== 'ミラ'"), 'nothing goes while it is typed');
    await g.eval("document.getElementById('fr-name').onblur(); G.Coop.Friends.close(); 1"); // (the field left: the name is taken)
    await h.until("G.Coop.players.get(1).name === 'ミラ'", 8000).catch(() => {});
    check(await h.eval("G.Coop.players.get(1).name === 'ミラ' && /ミラ/.test(document.getElementById('coop-hall').textContent) && /に名前を変えた/.test(feed())"), 'the guest\'s new name on the host: its line on the panel, said in the chat lines');
    check(await g.eval("localStorage.getItem('abyss_coop_name') === 'ミラ' && G.Coop.name === 'ミラ' && G.Coop.Friends.name() === 'ミラ'"), 'and it is kept for next time');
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
    check(await h.eval("G.Coop.diff.id === 'normal' && G.Coop.ff === true") && await g.eval("(() => { const w = document.querySelector('#screens .nd-shut'), b = document.querySelector('#screens [data-d=extra], #screens [data-d=easy]'); if (b) b.click(); const ok = /アルド が決める/.test(w ? w.textContent : '') && G.Run.cur.id === 'normal'; document.querySelector('#ls-close').click(); return ok; })()"), 'the guest cannot change it (told so at the stele); a friend\'s blasts always hurt');
    await h.eval("play(); G.Lobby.setDiff({ id: 'hard', lv: 0 }); 1");
    await g.until("G.Coop.diff.id === 'hard' && G.Run.cur.id === 'hard'", 8000).catch(() => {});
    check(await g.eval("G.Coop.diff.id === 'hard' && G.Run.cur.id === 'hard' && /ハード|hard/i.test(document.getElementById('coop-hall').textContent + G.Run.label())"), 'the host changed it: the guest\'s hall follows');
    await g.eval(`play(); goTo(${lift.x + 1}, ${lift.z}, 0)`); await h.until('G.Coop.players.get(1).rdy', 8000).catch(() => {});
    await h.eval("G.Lobby.setDiff({ id: 'normal', lv: 0 }); 1"); await sleep(1500);
    check(await h.eval('!!G.Coop.players.get(1).rdy') && await g.eval("G.Run.cur.id === 'normal'"), 'a difficulty changed does not take the guest off the lift');
    check(await h.eval("JSON.parse(localStorage.getItem('abyss_coop_room')).d.id === 'normal'"), 'the host\'s choice is kept');
    await g.eval('goTo(3, 3, 0)'); await h.until('!G.Coop.players.get(1).rdy', 8000).catch(() => {});
    // ---- the rules, from the friends' screen and back to it ----
    await bell(g);
    await g.eval("document.getElementById('fr-rules').click(); 1");
    check(await g.eval("!!document.querySelector('.lb-modal.on') && document.querySelectorAll('.lb-modal .nr-h').length >= 7 && document.querySelectorAll('.lb-modal .nr-h.on').length === 1 && document.querySelectorAll('.lb-modal .nr-say li').length > 0 && /降下口/.test(document.querySelector('.lb-modal').textContent)"), 'the rules open, one item open at a time, the hall among them');
    await g.eval("document.querySelector('.lb-modal [data-n]').click(); 1");
    check(await g.eval("!document.querySelector('.lb-modal.on') && !!document.getElementById('fr-add')"), 'closed: back at the friends\' screen');
    await g.eval("G.Coop.Friends.close(); 1");
    check(await g.eval("G.Coop.lobbyEl.style.display === 'none' && !document.querySelector('.lb-modal.on') && !document.getElementById('fr-add')"), 'the screen closed: nothing over the hall');
    // ---- a third by the room's address, and its leaving ----
    const t = await open(`room=${code}&name=サード`);
    await t.until('G.Coop._inRoom && G.Coop.hall', 60000);
    await h.until('G.Coop.players.size === 3', 8000).catch(() => {});
    // (the board on the shaft's wall says how many are aboard; the words in the hand say it only while the board is out of sight, js/coop/hall.js boardSeen)
    await h.eval(`window.__said = []; { const C = CanvasRenderingContext2D.prototype, f = C.fillText; C.fillText = function (x) { if (/^\\d+ \\/ \\d+$/.test(x)) __said.push(x); return f.apply(this, arguments); }; } play(); goTo(${lift.x - 1}, ${lift.z}, 0)`); await h.gameFor(1.0);
    const facing = await h.eval('ring()'), board = await h.eval('__said[__said.length - 1] || ""');
    await h.eval(`play(); goTo(${lift.x - 1}, ${lift.z}, Math.PI)`); await h.gameFor(0.5);
    const away = await h.eval('ring()');
    check(await h.eval('G.Coop.players.size === 3') && board === '1 / 3' && !/1 \/ 3/.test(facing) && /1 \/ 3/.test(away), `a third in: the host on the lift waits for all three (the board: ${board}; in the hand, facing it: ${facing}, turned away: ${away})`);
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
    await h.eval("{ const c = [...document.querySelectorAll('#screens .choice')].find((c) => /全員で降りる/.test(c.textContent)); c.click(); if (c.classList.contains('on')) c.click(); } 1");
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
    check(await l.eval("(() => { const w = document.querySelector('#screens .nd-shut'), k = G.Run.key(), b = document.querySelector('#screens [data-d=easy]'); if (b) b.click(); const ok = /ランの途中/.test(w ? w.textContent : '') && G.Run.key() === k; document.querySelector('#ls-close').click(); return ok; })()"), 'it cannot change the difficulty');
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
    // (the toasts of the page that comes up next are written down as they are shown: one lives 3.1 s, and the two pages are waited for one
    // after the other - the first one's could be gone by the time both are looked at)
    const SEEN = "window.__toastsSeen = ''; document.addEventListener('DOMContentLoaded', () => new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.classList && n.classList.contains('toast')) window.__toastsSeen += n.textContent + '|'; }).observe(document.body, { childList: true, subtree: true }));";
    for (const p of [g, l]) await p.send('Page.addScriptToEvaluateOnNewDocument', { source: SEEN });
    for (const p of [g, l]) await p.eval('window.__old = 1; 1');
    await h.eval('G.Coop.quit(); 1');
    for (const p of [g, l]) { await p.until('!window.__old && window.G && G.Coop && G.Lobby && G.Lobby.active && !G.Coop._inRoom', 90000).catch(() => {}); await p.booted().catch(() => {}); await sleep(1200); }
    const alone = await Promise.all([g, l].map((p) => J(p, "return { old: !!window.__old, room: G.Coop._inRoom, solo: !G.Coop.inRoom() && !G.Lobby.hooks.descend, net: !!G.Coop.net, toast: /部屋が閉じた/.test(document.getElementById('toasts').textContent + (window.__toastsSeen || '')), conn: !!G.Coop.lobbyEl && G.Coop.lobbyEl.classList.contains('conn-on') };")));
    check(alone.every((a) => !a.old && !a.room && a.solo && !a.net && a.toast && !a.conn), 'the host gone: each guest\'s page up again in its own hall, alone, told the room closed ' + JSON.stringify(alone));
    for (const [n, p] of [['host', h], ['guest', g], ['late', l]]) { const e = p.errs.filter((x) => !/peerjs|cdn\.jsdelivr|favicon/i.test(x)); if (e.length) errs.push(n + ': ' + e.slice(0, 3).join(' | ')); }
    check(!errs.length, 'no errors on the pages ' + errs.join(' / ').slice(0, 400));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nLOBBY TEST FAILED (${fails.length})` : '\nLOBBY TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
