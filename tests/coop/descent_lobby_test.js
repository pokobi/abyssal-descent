'use strict';
// The hall of descent shared (js/coop/hall.js): alone in it, it is solo's; a friend (friends.js: the two already friends) sees you in the
// hall on the bell's list and comes in with one press, straight into the same hall; each sees the other there (body, name, class, the gun in hand; a change of class seen at
// once); only the host changes the difficulty (the guest is told so; the host's choice reaches the guest's stele, sign and targets); the
// lift waits for everyone (the count on its board and ring), and with both aboard for two seconds the two go down into the same run, in
// their classes, at the host's difficulty; after the run (won) each comes back to the same hall from the clear screen, the room still
// open, and sees the other again only once the other is back.
// Two players of their own in one browser (?fid=), on the local test line (cdp.js). Sound off.
//   COOP_PORT=n node tests/coop/descent_lobby_test.js
//   COOP_SHOTS=<folder>: pictures of the two in the hall, and of the lift being waited on, saved there
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8851, ORIGIN = `http://127.0.0.1:${PORT}`;
const SHOTS = process.env.COOP_SHOTS || '';
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
// (debug: a headless page cannot hold the pointer and would pause at once. play(): back to playing from any screen of the game)
const PREP = `try { G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.volume = 0; } catch (e) {}
  G.game.debug = true;
  window.goTo = (x, z, yaw) => { const P = G.player, O = G.Lobby.LAYOUT.origin; P.pos.set(x + O.x, 0.001, z + O.z); P.vel.set(0, 0, 0); P.yaw = yaw || 0; P.pitch = -0.08; return 1; };
  window.play = () => { if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } return 1; };
  window.ring = () => { const e = document.getElementById('hold-ring'); return e ? e.textContent : ''; }; 1`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const open = async (q) => {
    const p = await ch.page(`${ORIGIN}/index.html?hall=1&pc=1${q ? '&' + q : ''}`);
    await p.until('window.G && G.Coop && G.Lobby && G.Lobby.active && G.game.stage === "lobby"', 150000);
    await p.booted(); await p.eval(PREP); return p;
  };
  const J = async (p, expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  const shot = async (p, name) => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, { recursive: true });
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await p.frames(8); await sleep(400);
    await p.shot(path.join(SHOTS, name));
    await p.send('Emulation.clearDeviceMetricsOverride'); await p.frames(3);
    console.log('     picture', name);
  };
  try {
    // ---- two friends (their lists kept in the browser before either page is up) ----
    const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', rc = () => Array.from({ length: 8 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
    const HC = rc(), GC = rc();
    const seed = await ch.page(ORIGIN + '/css/style.css');
    await seed.until("document.readyState === 'complete'", 20000);
    await seed.eval(`(() => { const f = (me, o, n) => localStorage.setItem('abyss_friends_v1@' + me, JSON.stringify({ code: me, list: [{ c: o, n, st: 'ok', at: 1 }], pol: 'open', recent: [], block: [] }));
      f('${HC}', '${GC}', 'ゲスト'); f('${GC}', '${HC}', 'ホスト'); localStorage.setItem('abyss_coop_name@${HC}', 'ホスト'); localStorage.setItem('abyss_coop_name@${GC}', 'ゲスト'); return 1; })()`);
    await seed.close();
    // ---- alone in the hall: solo's ----
    const h = await open(`fid=${HC}`);
    await h.until(`CoopNet.station.state === 'up' && CoopNet.station.id === '${HC}'`, 30000);
    const a0 = await J(h, "const H = G.Lobby.hooks; return { net: !!G.Coop.net, room: !!G.Coop._inRoom, hall: G.Coop.hall, seams: !!(H.descend || H.canDescend || H.onBoard), panel: document.getElementById('coop-hall').style.display, name: G.Coop.Friends.name() };");
    check(a0.hall && !a0.net && !a0.room && !a0.seams && a0.panel === 'none' && a0.name === 'ホスト', 'alone in the hall: solo\'s (no room, the lift its own, no panel), the station up at its friend code ' + JSON.stringify(a0));
    const lift = await J(h, 'return G.Lobby.LAYOUT.lift;');
    // its invite link, from the bell
    await h.eval("Object.defineProperty(navigator, 'clipboard', { value: { writeText: (u) => { window.__link = u; return Promise.resolve(); } }, configurable: true }); G.Lobby.open('bell'); 1"); await sleep(300);
    check(await h.eval(`document.getElementById('fr-code').textContent.startsWith('${HC.slice(0, 4)}-${HC.slice(4)}')`), 'the bell: the friends\' screen, its own code shown');
    await h.eval("document.getElementById('fr-link').click(); 1");
    const link = await h.until('window.__link', 5000);
    check(link === `${ORIGIN}/index.html?f=${HC}`, 'the invite link copied is index.html?f=CODE ' + link);
    await h.eval('G.Coop.Friends.close(); play()');
    // ---- the friend: sees the host in the hall on its list, and goes to it ----
    const g = await open(`fid=${GC}`);
    await g.eval("G.Lobby.open('bell'); 1");
    await g.until(`(() => { const c = document.querySelector('.fr-card[data-c="${HC}"]'); return !!c && /降下口にいる/.test(c.textContent) && !!c.querySelector('[data-go]'); })()`, 30000).catch(() => {});
    const card = await g.eval(`(document.querySelector('.fr-card[data-c="${HC}"]') || {}).textContent || ''`);
    check(/ホスト/.test(card) && /降下口にいる/.test(card), 'the friend\'s list: the host, in its hall ' + card.replace(/\s+/g, ' '));
    // (from its own hall: no page loaded again - its steps over the hall, then the host's hall)
    await g.eval("document.querySelector('[data-go]').click(); 1");
    await g.until("window.G && G.Coop && G.Coop.role === 'guest' && G.Coop._inRoom && G.Coop.hall && G.Lobby.active", 90000);
    await g.eval(PREP);
    await h.until('G.Coop.players.size === 2', 15000).catch(() => {});
    check(await h.eval("G.Coop.players.size === 2 && G.Coop.role === 'host' && G.Coop.inRoom()") && await g.eval("G.Coop.players.size === 2 && G.Coop.lobbyEl.style.display === 'none'"), 'one press: the friend came straight into the host\'s hall, the room open there');
    check(await h.eval("document.getElementById('coop-hall').style.display !== 'none' && document.querySelectorAll('#coop-hall .hl-p:not(.empty)').length === 2"), 'two in the hall: the panel shows them');
    // its name, changed at the bell
    // (its friends' screen was up when it went: back in the game first - the click that takes the hall up again)
    await g.eval("play(); G.Lobby.open('bell'); 1"); await g.until("!!document.getElementById('fr-name')", 5000);
    await g.eval("document.getElementById('fr-name').value = 'ゲスト2'; document.getElementById('fr-rename').click(); G.Coop.Friends.close(); play()");
    await h.until("G.Coop.players.get(1).name === 'ゲスト2'", 8000).catch(() => {});
    check(await h.eval("G.Coop.players.get(1).name === 'ゲスト2'") && await g.eval(`localStorage.getItem('abyss_coop_name@${GC}') === 'ゲスト2'`), 'a name changed at the bell reaches the host, and is kept as this player\'s');
    // ---- each sees the other ----
    await h.eval('play(); goTo(-2, 2, -Math.PI / 2)'); await g.eval('play(); goTo(2, 2, Math.PI / 2)');
    await h.until("(() => { const rp = G.Coop.players.get(1); return rp && rp.body && rp.body.root.visible && rp.inHall && rp.pos.distanceTo(G.Lobby.toWorld(2, 0, 2)) < 0.6; })()", 15000).catch(() => {});
    await g.until("(() => { const rp = G.Coop.players.get(0); return rp && rp.body && rp.body.root.visible && rp.inHall && rp.pos.distanceTo(G.Lobby.toWorld(-2, 0, 2)) < 0.6; })()", 15000).catch(() => {});
    const see = async (p, id, x) => J(p, `const rp = G.Coop.players.get(${id}); return { body: !!(rp && rp.body), vis: !!(rp && rp.body && rp.body.root.visible), hall: !!(rp && rp.inHall), d: rp ? +rp.pos.distanceTo(G.Lobby.toWorld(${x}, 0, 2)).toFixed(2) : -1, hp: !!(rp && rp.body && rp.body.hpFg.visible) };`);
    const s1 = await see(h, 1, 2), s2 = await see(g, 0, -2);
    check(s1.vis && s1.hall && s1.d < 0.6 && !s1.hp, 'the host sees the guest standing where it stands, no health bar in the hall ' + JSON.stringify(s1));
    check(s2.vis && s2.hall && s2.d < 0.6, 'the guest sees the host where it stands ' + JSON.stringify(s2));
    // a class put on at the bench: the other sees the clothes change, and the gun in hand
    await g.eval("G.Lobby.setClass('heavy'); 1");
    await h.until("(() => { const rp = G.Coop.players.get(1); return rp.cls === 'heavy' && rp.body && rp.body.cls === 'heavy'; })()", 10000).catch(() => {});
    const gw = await g.eval('G.player.weapon ? G.player.weapon.id : ""');
    await h.until(`G.Coop.players.get(1).w === '${gw}'`, 5000).catch(() => {});
    const c1 = await J(h, "const rp = G.Coop.players.get(1); return { cls: rp.cls, body: rp.body && rp.body.cls, w: rp.w, panel: /重装兵/.test(document.getElementById('coop-hall').textContent) };");
    check(c1.cls === 'heavy' && c1.body === 'heavy' && c1.w === gw && c1.panel, 'the guest changed class at the bench: its body is dressed for it on the host, its kit\'s gun in hand, the panel says so ' + JSON.stringify(c1));
    await h.eval("G.Lobby.setClass('mage'); 1");
    // (as the other way round: the class comes with the host's next 'p', and the body is dressed for it at the guest's next frame after that
    // (core.js updateBodies) - so what is waited for is the body, the gun and the panel, not the class alone)
    const hw = await h.eval('G.player.weapon ? G.player.weapon.id : ""');
    await g.until(`(() => { const rp = G.Coop.players.get(0); return rp.cls === 'mage' && rp.body && rp.body.cls === 'mage' && rp.w === '${hw}' && /術士/.test(document.getElementById('coop-hall').textContent); })()`, 10000).catch(() => {});
    const c2 = await J(g, "const rp = G.Coop.players.get(0); return { cls: rp.cls, body: rp.body && rp.body.cls, w: rp.w, panel: /術士/.test(document.getElementById('coop-hall').textContent) };");
    check(c2.cls === 'mage' && c2.body === 'mage' && c2.w === hw && c2.panel, 'and the host\'s class the same way on the guest: its body, its kit\'s gun in hand, the panel ' + JSON.stringify(c2));
    await h.eval('goTo(-2, 2, -Math.PI / 2 + 0.05)'); // (looking at the guest: a yaw of -pi/2 faces +x)
    await shot(h, 'progress_1_hall.png');
    // ---- the difficulty: the host's ----
    await g.eval("play(); G.Lobby.open('stele'); 1"); await sleep(300);
    const gs = await J(g, "const w = document.querySelector('#screens .ls-why'); const b = document.querySelector('#screens [data-d=hard]'); if (b) b.click(); const o = { open: !!document.querySelector('#screens .ls-a'), why: w ? w.textContent : '', recs: !!document.querySelector('#screens .ls-recs') || !!document.querySelector('#screens [data-go]'), d: G.Coop.diff.id, run: G.Run.cur.id }; document.querySelector('#ls-close').click(); return o;");
    check(gs.open && /ホスト が決める/.test(gs.why) && !gs.recs && gs.d === 'normal' && gs.run === 'normal', 'the guest at the stele sees it, is told the host chooses, and cannot change it (no solo records offered) ' + JSON.stringify(gs));
    await h.eval("play(); G.Lobby.open('stele'); 1"); await sleep(300);
    check(await h.eval("!document.querySelector('#screens .ls-why') && /仲間全員の碑と昇降機の札も変わる/.test(document.getElementById('screens').textContent)"), 'the host at the stele can choose (told the others follow)');
    await h.eval("document.querySelector('#screens [data-d=hard]').click(); document.querySelector('#ls-close').click(); play(); 1");
    await g.until("G.Coop.diff.id === 'hard' && G.Run.cur.id === 'hard'", 8000).catch(() => {});
    const gd = await J(g, "return { diff: G.Coop.diff.id, run: G.Run.cur.id, hall: G.game.run && G.game.run.diff && G.game.run.diff.id, hp: G.Lobby.dummies()[0] && G.Lobby.dummies()[0].maxHp, hp1: G.Lobby.dummyHp(G.Lobby.range().power) };");
    check(gd.diff === 'hard' && gd.run === 'hard' && gd.hall === 'hard' && gd.hp === gd.hp1, 'the host chose hard: the guest\'s stele, sign and targets follow ' + JSON.stringify(gd));
    // ---- the lift: waits for everyone ----
    await h.eval(`play(); goTo(${lift.x - 1}, ${lift.z}, 0)`);
    await h.gameFor(2.8);
    await g.until('G.Coop.players.get(0).rdy', 8000).catch(() => {});
    const l1 = await J(h, "return { st: G.game.stage, live: G.Coop.live, ring: ring(), board: G.world.lobbyRefs && true };");
    const l1g = await J(g, "const rp = G.Coop.players.get(0); return { rdy: !!rp.rdy, mark: !!(rp.body && rp.body.ab && rp.body.ab.visible), panel: document.getElementById('coop-hall').textContent };");
    check(l1.st === 'lobby' && !l1.live && /1 \/ 2/.test(l1.ring), 'the host alone on the lift: it waits, its ring counts who is aboard ' + JSON.stringify(l1));
    check(l1g.rdy && l1g.mark && /昇降機/.test(l1g.panel), 'the guest sees the host aboard: the mark over its name, the panel ' + JSON.stringify(l1g));
    await g.eval('play(); goTo(0, -7, 0)');
    await shot(g, 'progress_2_lift.png');
    // the guest steps on: two seconds, and both go down
    await g.eval(`play(); goTo(${lift.x + 1}, ${lift.z}, 0)`);
    await h.until("G.Coop.live && !!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby", 60000);
    await g.until("G.Coop.live && !!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby && G.Coop.fpOk !== undefined", 60000);
    await h.running(null, 90000); await g.running(null, 90000);
    for (const p of [h, g]) await p.eval("G.game.dev = { god: true, speed: 1 }; play()");
    const rh = await J(h, "return { area: G.game.area, diff: G.Run.cur.id, cls: G.player.cls, lobby: G.Lobby.active };");
    const rg = await J(g, "return { area: G.game.area, diff: G.Run.cur.id, cls: G.player.cls, fp: G.Coop.fpOk, lobby: G.Lobby.active };");
    check(rh.area === 1 && rg.area === 1 && rh.diff === 'hard' && rg.diff === 'hard' && rg.fp && !rh.lobby && !rg.lobby, 'both aboard: down into the same run, at the host\'s difficulty, the same world ' + JSON.stringify([rh, rg]));
    check(rh.cls === 'mage' && rg.cls === 'heavy', 'each in the class put on at the bench ' + JSON.stringify([rh.cls, rg.cls]));
    // (both come in at the same entrance: one standing where you stand is not drawn round your eyes - a step aside first)
    await g.eval('G.player.pos.x += 2; G.player.pos.z += 2; 1');
    await h.until("(() => { const rp = G.Coop.players.get(1); return !rp.inHall && rp.body && rp.body.root.visible; })()", 8000).catch(() => {});
    check(await h.eval("(() => { const rp = G.Coop.players.get(1); return !rp.inHall && rp.body.root.visible; })()"), 'in the run the host sees the guest there');
    // ---- the run won: back to the same hall, the room open ----
    await h.eval('G.game.run.dev = true; G.game.victory(); 1');
    await g.until("!!document.getElementById('v-title')", 20000).catch(() => {});
    const vs = await J(g, "return { title: (document.getElementById('v-title') || {}).textContent || '', again: !!document.getElementById('v-again') };");
    check(/降下口へ戻る/.test(vs.title) && !vs.again, 'the clear screen on both: back to the hall, no "the same again" ' + JSON.stringify(vs));
    // (one's word alone takes nobody back: it is shown to both, may be taken back, and the last one's takes everyone at once)
    const say = (p) => J(p, "return { b: (document.getElementById('v-title') || {}).textContent || '', l: (document.getElementById('hm-say') || {}).textContent || '', x: (document.getElementById('hm-x') || {}).textContent || '', hall: !!G.Coop.hall };");
    await h.eval("document.getElementById('v-title').click(); 1"); await g.until("/1\\/2/.test((document.getElementById('v-title') || {}).textContent || '')", 6000).catch(() => {}); await sleep(600);
    const w1 = [await say(h), await say(g)];
    check(/確認済み 1\/2/.test(w1[0].b) && /全員で戻る/.test(w1[0].x) && /降下口へ戻る 1\/2/.test(w1[1].b) && !w1[1].x && w1.every((q) => /の確認待ち/.test(q.l) && !q.hall), 'one done with the clear screen: both still on it, told who is waited for ' + JSON.stringify(w1));
    await h.eval("document.getElementById('v-title').click(); 1"); await g.until("/0\\/2/.test((document.getElementById('v-title') || {}).textContent || '')", 6000).catch(() => {});
    const w2 = [await say(h), await say(g)];
    check(/降下口へ戻る 0\/2/.test(w2[0].b) && !w2[0].x && /0\/2/.test(w2[1].b), 'the word taken back ' + JSON.stringify(w2));
    await g.eval("document.getElementById('v-title').click(); 1"); await g.until("!!document.getElementById('hm-x')", 6000).catch(() => {});
    const w3 = await say(g); check(/確認済み 1\/2/.test(w3.b) && /抜ける/.test(w3.x), 'a guest kept waiting may leave the room ' + JSON.stringify(w3));
    await h.eval("document.getElementById('v-title').click(); 1");
    for (const p of [h, g]) await p.until('G.Coop.hall && G.Lobby.active', 20000);
    check(true, 'the last one\'s word: both back in the hall');
    await h.eval('play(); goTo(-2, 2, Math.PI / 2)');
    await sleep(1200);
    const b1 = await J(h, "const rp = G.Coop.players.get(1); return { live: G.Coop.live, room: G.Coop._inRoom, n: G.Coop.players.size, diff: G.Run.cur.id, cls: G.player.cls };");
    check(!b1.live && b1.room && b1.n === 2 && b1.diff === 'hard' && b1.cls === 'mage', 'the host back in the hall: the room still open, its difficulty and class kept ' + JSON.stringify(b1));
    await g.eval('play(); goTo(2, 2, -Math.PI / 2)');
    await h.until("(() => { const rp = G.Coop.players.get(1); return rp.inHall && rp.body && rp.body.root.visible && rp.pos.distanceTo(G.Lobby.toWorld(2, 0, 2)) < 0.8; })()", 15000).catch(() => {});
    const b2 = await J(h, "const rp = G.Coop.players.get(1); return { vis: !!(rp.body && rp.body.root.visible), hall: !!rp.inHall, rdy: !!rp.rdy };");
    const b2g = await J(g, "const rp = G.Coop.players.get(0); return { live: G.Coop.live, room: G.Coop._inRoom, vis: !!(rp && rp.body && rp.body.root.visible), diff: G.Run.cur.id, cls: G.player.cls };");
    check(b2.vis && b2.hall && !b2.rdy, 'the guest back too: the two see each other in the same hall again, nobody aboard ' + JSON.stringify(b2));
    check(!b2g.live && b2g.room && b2g.vis && b2g.diff === 'hard' && b2g.cls === 'heavy', 'on the guest: the room open, the host seen, the difficulty and class kept ' + JSON.stringify(b2g));
    const errs = [];
    for (const [n, p] of [['host', h], ['guest', g]]) { const e = p.errs.filter((x) => !/peerjs|cdn\.jsdelivr|favicon/i.test(x)); if (e.length) errs.push(n + ': ' + e.slice(0, 3).join(' | ')); }
    check(!errs.length, 'no errors on the pages ' + errs.join(' / ').slice(0, 600));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nDESCENT LOBBY TEST FAILED (${fails.length})` : '\nDESCENT LOBBY TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
