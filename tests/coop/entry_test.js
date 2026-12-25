'use strict';
// The ways in, now that the game is one page (index.html): its title has 入る, 設定 and ゲーム終了 only, and the shared game is reached from the hall
// (the friends' bell). The old addresses still lead somewhere sensible: coop.html (and index.html?coop) to the hall, an old room link
// (coop.html?join=CODE) on to that code, an invite link (?f=CODE) to the friends' screen with the code filled in. A guest who leaves stands
// in its own hall again, alone. Everything runs on the local test line (cdp.js sets it): no broker is reached.
//   COOP_PORT=n node tests/coop/entry_test.js
const path = require('path');
// (the pages at a screen's size: the headless window alone is some 500 x 205 inside, where the title's 設定 hangs a pixel off its foot)
process.env.COOP_W = process.env.COOP_W || '1280'; process.env.COOP_H = process.env.COOP_H || '720';
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8796, ORIGIN = `http://127.0.0.1:${PORT}`;
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const netReq = (u) => /peerjs/i.test(u);
// the page alone: the room's parts loaded but not acting, Storage the browser's own
const ALONE = "!!G.Coop && !G.Coop.net && !G.Coop._inRoom && !G.Coop.live && !G.Coop.inRoom() && (!G.Coop.lobbyEl || G.Coop.lobbyEl.style.display === 'none')"
  + " && ['getItem', 'setItem', 'removeItem'].every((k) => /\\[native code\\]/.test(Storage.prototype[k].toString()))";
// standing in the hall
const HALL = "window.G && G.Coop && G.Lobby && G.Lobby.active && G.game.state !== 'title'";
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const open = async (url) => { const p = await ch.page('about:blank'); await p.send('Network.enable'); await p.send('Page.navigate', { url }); return p; };
  const pages = [];
  try {
    // ---- 1. the title: 入る and 設定, on screen, neither over the other; nothing of the network asked for ----
    const s = await open(ORIGIN + '/index.html'); pages.push(s);
    await s.until("window.G && G.game && G.game.state === 'title'", 90000);
    await s.booted();
    const btns = await s.eval(`JSON.stringify([...document.querySelectorAll('.title-menu button')].map((b) => { const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { id: b.id, h: r.height, inView: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, top: !!hit && (hit === b || b.contains(hit)) }; }))`).then(JSON.parse);
    console.log('title', JSON.stringify(btns));
    check(btns.map((b) => b.id).join(',') === 't-enter,t-settings,t-quit' && btns.every((b) => b.inView && b.top && b.h >= 28), 'the title: 入る, 設定 and ゲーム終了 only, on screen, not covered');
    check(await s.eval(ALONE + " && CoopNet.station.state === 'off'") && !s.reqs.some(netReq), 'the title alone: the station not up, nothing of the network asked for');
    // ---- 2. 入る: the hall alone, the station up (the friend code its address) ----
    await s.eval("document.getElementById('t-enter').click(); 1");
    await s.until(`${HALL} && CoopNet.station.state === 'up'`, 60000);
    check(await s.eval(ALONE + ' && CoopNet.station.id === G.Coop.Friends.code() && /^[A-Z2-9]{8}$/.test(CoopNet.station.id)'), 'into the hall: alone, the station up at the friend code ' + await s.eval('CoopNet.station.id'));
    check(!s.reqs.some(netReq), 'the test line: no network library fetched');
    await s.close();
    // ---- 3. the old addresses: coop.html and index.html?coop stand in the hall, alone; the address is the page's own after ----
    const o1 = await open(ORIGIN + '/coop.html'); pages.push(o1);
    await o1.until(`${HALL} && location.pathname === '/index.html'`, 120000);
    await o1.booted();
    check(await o1.eval(ALONE + " && location.search === ''"), 'coop.html: moved to index.html, standing in the hall alone, the address cleaned ' + await o1.eval('location.search'));
    await o1.close();
    const o2 = await open(ORIGIN + '/index.html?coop'); pages.push(o2);
    await o2.until(HALL, 120000);
    await o2.booted();
    check(await o2.eval(ALONE + " && location.search === ''"), 'index.html?coop (an old address): standing in the hall alone');
    await o2.close();
    // ---- 4. an old room link (coop.html?join=CODE): on to that code. A test's room (?room=X&host=1) takes anyone ----
    const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', room = 'E' + Array.from({ length: 6 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
    const h = await open(`${ORIGIN}/index.html?room=${room}&host=1&name=Host`); pages.push(h);
    await h.until(`${HALL} && G.Coop.role === 'host' && G.Coop._inRoom && CoopNet.station.id === '${room}'`, 120000);
    await h.booted();
    const g1 = await open(`${ORIGIN}/coop.html?join=${room}&name=G1`); pages.push(g1);
    await g1.until(`${HALL} && G.Coop.role === 'guest' && G.Coop.id >= 1 && G.Coop._inRoom`, 120000);
    await g1.booted();
    check(await g1.eval("location.pathname === '/index.html' && !/join/.test(location.search)"), 'an old room link (coop.html?join=): straight into that room\'s hall');
    const g2 = await open(`${ORIGIN}/index.html?coop&join=${room}&name=G2`); pages.push(g2);
    await g2.until(`${HALL} && G.Coop.id >= 1 && G.Coop._inRoom`, 120000);
    await g2.booted();
    await h.until('G.Coop.players.size === 3', 20000).catch(() => 0);
    check(await h.eval('G.Coop.players.size') === 3, 'index.html?coop&join= too; the room has 3');
    check(await g2.eval('CoopNet.station.temp') === true, 'a second tab of the same browser stands on an address of its own for now (not the friend code)');
    // ---- 5. a guest leaves: its own hall again, alone; the room has 2 ----
    await g2.eval('window.__old = 1; G.Coop.quit(); 1');
    await g2.until(`!window.__old && ${HALL} && !G.Coop._inRoom && !/room|join/.test(location.search)`, 120000);
    await g2.booted();
    await g2.until(ALONE, 20000).catch(() => 0);
    check(await g2.eval(ALONE), 'the one who left stands in its own hall, alone');
    await h.until('G.Coop.players.size === 2', 20000).catch(() => 0);
    check(await h.eval('G.Coop.players.size') === 2, 'the one who left is gone from the room');
    // ---- 6. an invite link (?f=CODE): the friends' screen, the code filled in ----
    const iv = await open(`${ORIGIN}/index.html?f=ABCD2345&fid=WXYZ6789`); pages.push(iv);
    await iv.until(`${HALL} && !!document.getElementById('fr-add')`, 120000);
    check(await iv.eval("document.getElementById('fr-add').value === 'ABCD-2345' && !/f=/.test(location.search.replace(/fid=/, ''))"), 'an invite link: the friends\' screen with its code filled in ' + await iv.eval("document.getElementById('fr-add').value"));
    // (six pages drawn at once: a browser short of the card's memory takes the drawing away from one of them, and every shader of it then
    // reads as failed with nothing in its log; a shader of ours that is wrong says why there)
    const lost = (e) => /VALIDATE_STATUS false/.test(e) && !/Program Info Log:\s*\S/.test(e);
    const all = pages.map((p) => p.errs).flat(), errs = all.filter((e) => !/peerjs|cdn\.jsdelivr/i.test(e) && !lost(e));
    if (all.some(lost)) console.log('      (the drawing was taken away from a page: ' + all.filter(lost).length + ' empty shader errors left out)');
    check(!errs.length, 'no errors on any page ' + errs.slice(0, 3).join(' | '));
    check(!pages.some((p) => p.reqs.some(netReq)), 'no network library fetched (the local line only)');
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nENTRY TEST FAILED (${fails.length})` : '\nENTRY TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
