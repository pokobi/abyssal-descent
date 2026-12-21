'use strict';
// The solo game's gate: run before every merge of co-op work. Exit code 0 = playing alone is untouched and still plays.
//   node tests/coop/solo_gate.js [seconds of bot play, default 45]      (COOP_PORT=n: its server on n, its browser on n + 1000, or on COOP_CDP / CDP_PORT)
// The game is one page (index.html): it loads js/coop/ too, but alone none of it acts. What must hold:
//   - the solo scripts (js/*.js, outside js/coop/) have no co-op code in them (the shared game wraps them from outside, through their seams)
//   - index.html names the scripts of js/coop/ and nothing more: the network part (PeerJS) is fetched only when the station is first wanted
//   - alone, at the title and in the hall: no network part asked for, Storage the browser's own, no seam of the hall filled but the
//     always-on ones, the room's panel and the lift's lights not shown, the world stopping behind a menu as solo's does; a run plays as solo's
//   - with the network off (?net=off) the game plays alone just the same
//   - a shared run in the same browser writes the one save: its settings and progress are the solo game's too, and a page writing beside
//     it loses nothing of its own (util.js save.write takes in the larger of each count); the old co-op key is taken in once
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8790, CDP = +process.env.COOP_CDP || +process.env.CDP_PORT || (process.env.COOP_PORT ? PORT + 1000 : 9333), ORIGIN = `http://127.0.0.1:${PORT}`;
const KEY = 'abyssal_descent_save_v1', OWN = 'abyssal_descent_coop_v1';
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const netReq = (u) => /peerjs/i.test(u);
// the hall alone, as solo has it: only the seams that are always there are filled (the bell, standing in the hall, the difficulty and the class
// noted, the way back from a run - which passes on when nobody is here), the room's panel and the lift's lights hidden
const ALONE = "(() => { const H = G.Lobby.hooks, on = Object.keys(H).filter((k) => H[k]).sort().join(','); const p = document.getElementById('coop-hall'); return JSON.stringify({ on, panel: !p || p.style.display === 'none', room: G.Coop.inRoom(), live: G.Coop.live, net: !!G.Coop.net }); })()";
const ALONE_OK = JSON.stringify({ on: 'bell,onClass,onDiff,onEnter,onReturn', panel: true, room: false, live: false, net: false });
(async () => {
  const js = fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js'));
  const coop = fs.existsSync(path.join(ROOT, 'js', 'coop')) ? fs.readdirSync(path.join(ROOT, 'js', 'coop')).map((f) => 'coop/' + f) : [];
  const bad = js.concat(coop).filter((f) => { try { execFileSync('node', ['--check', path.join(ROOT, 'js', f)], { stdio: 'pipe' }); return false; } catch (e) { return true; } });
  check(!bad.length, 'syntax of every script ' + bad.join(' '));
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const tags = [...html.matchAll(/<script src="js\/coop\/([a-z0-9]+)\.js(?:\?v=[0-9a-f]+)?"><\/script>/g)].map((m) => m[1] + '.js').sort();
  const files = coop.map((f) => f.slice(5)).filter((f) => f.endsWith('.js')).sort();
  check(!/peerjs/i.test(html) && JSON.stringify(tags) === JSON.stringify(files), 'index.html loads every script of js/coop/ and no network library ' + JSON.stringify(tags));
  check(/window\.BUILD = '(dev|[0-9a-f]{7,})';/.test(html), "index.html says its build ('dev' in the working tree, the release tool's mark once out)");
  const leaks = js.filter((f) => /\bCoop\b|CoopNet/.test(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8')));
  check(!leaks.length, 'the solo scripts do not mention co-op ' + leaks.join(' '));
  const srv = await serve(ROOT, PORT), ch = await launch(CDP);
  // a page whose every request is seen: opened blank, the Network domain on, then sent to the address
  const open = async (url) => { const p = await ch.page('about:blank'); await p.send('Network.enable'); await p.send('Page.navigate', { url }); return p; };
  // the save as it lies in the browser, read on a page of the same site that runs no game
  const rawSave = async (p) => {
    await p.send('Page.navigate', { url: ORIGIN + '/css/style.css' });
    await p.until("location.pathname === '/css/style.css' && document.readyState === 'complete'", 20000);
    return p.eval(`JSON.stringify([localStorage.getItem('${KEY}'), localStorage.getItem('${OWN}')])`).then(JSON.parse);
  };
  const bot = JSON.stringify(fs.readFileSync(path.join(ROOT, 'tests', 'bot.js'), 'utf8'));
  const play = async (p, secs) => {
    await p.eval(`G.game.debug = true; (0, eval)(${bot}); 1`);
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    const end = await p.eval(`__bot(${secs * 1000}, { fastBoss: true }).then((r) => JSON.stringify({ r, area: G.game.area, errs: window.__errs, live: G.Coop.live, net: !!G.Coop.net }))`);
    console.log('bot', end.slice(0, 300));
    return JSON.parse(end);
  };
  try {
    const p = await open(ORIGIN + '/index.html');
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    check(await p.eval("!!G.Coop && !document.getElementById('t-mp') && !!document.getElementById('t-enter') && !!document.getElementById('t-settings') && CoopNet.station.state === 'off'"), 'the title: 入る and 設定 only, the shared game loaded but not started');
    check(await p.eval("['getItem', 'setItem', 'removeItem'].every((k) => /\\[native code\\]/.test(Storage.prototype[k].toString()))"), 'Storage is the browser\'s own (not wrapped)');
    check(await p.eval(`(() => { const s = localStorage.getItem('${KEY}'); return !!s && JSON.parse(s).settings.volume === G.save.data.settings.volume; })()`), 'the save key is read as it is');
    // ---- the hall alone ----
    await p.eval("document.getElementById('t-enter').click(); 1");
    await p.until("G.Lobby.active && CoopNet.station.state === 'up'", 30000);
    await p.frames(10);
    const al = await p.eval(ALONE);
    check(al === ALONE_OK, 'the hall alone is solo\'s: no seam of the room filled, no panel, no room ' + al);
    // (a menu stops the world alone, as solo's does: the game's own clock does not move behind the stele's screen)
    // (headless the pointer is never held, so the hall stands at "click to go on": walked in as a player does first)
    await p.eval("if (G.game.state === 'paused') { G.ui.clearScreen(); G.game.state = 'playing'; } G.Lobby.open('stele'); 1"); await p.frames(3);
    const t0 = await p.eval('G.game.time'); await sleep(1200); const t1 = await p.eval('G.game.time');
    check(t1 === t0 && (await p.eval("G.game.state === 'modal' && !!document.querySelector('#screens .choice, #screens .card, #screens .panel')")), `a screen in the hall stops the world alone (time ${t0} -> ${t1})`);
    check(await p.eval("/途中の記録/.test(document.getElementById('screens').textContent) && !document.querySelector('#screens .ls-why')"), 'the stele alone is solo\'s (its records are there, nothing held from you)');
    await p.eval("G.Lobby.closeUI(); 1");
    check(!p.reqs.some(netReq), 'no network library asked for alone (the test line runs between tabs) ' + p.reqs.filter(netReq).slice(0, 2).join(' '));
    const o = await play(p, +process.argv[2] || 45);
    check(o.area >= 1 && !o.errs.length && !p.errs.length && !o.live && !o.net, `bot played alone with no errors (reached area ${o.area}), nothing of the room acting ${p.errs.slice(0, 3).join(' | ')}`);
    // ---- the network off: alone just the same ----
    await p.send('Page.navigate', { url: ORIGIN + '/index.html?net=off' });
    await p.until("window.G && G.game && G.game.state === 'title' && location.search === '?net=off'", 90000);
    await p.booted();
    await p.eval("document.getElementById('t-enter').click(); 1");
    await p.until("G.Lobby.active && CoopNet.station.state === 'fail'", 30000);
    check(await p.eval(ALONE) === ALONE_OK && !(await p.eval('!!window.__loadFail')), 'the network off: the hall is solo\'s, nothing said of a failed load');
    await p.eval("G.Lobby.open('bell'); 1"); await p.frames(3);
    check(await p.eval("/通信に繋がっていない/.test(document.getElementById('screens').textContent)"), 'the friends\' screen says the network is not there');
    await p.eval("G.Coop.Friends.close(); 1");
    const o2 = await play(p, 20);
    check(o2.area >= 1 && !o2.errs.length && !p.errs.length, `the network off: the bot played on (area ${o2.area}) ${p.errs.slice(0, 3).join(' | ')}`);
    // ---- a shared run in the same browser, then the save again ----
    await p.send('Page.navigate', { url: ORIGIN + '/index.html' });
    await p.until("window.G && G.game && G.game.state === 'title' && location.search === ''", 90000);
    await p.eval("G.save.data.settings.quality = 'low'; G.save.data.settings.fov = 93; G.save.write(); 1");
    const [before, own0] = await rawSave(p);
    check(!!before && own0 === null, 'the save is there before the shared run');
    // (a co-op save from before, under the key co-op once had: its progress is taken into the save once, the larger of each, its settings not)
    await p.eval(`localStorage.setItem('${OWN}', JSON.stringify({ settings: { quality: 'high', fov: 77, volume: 0 }, codex: {}, records: { runs: 123 } })); 1`);
    await p.send('Page.navigate', { url: `${ORIGIN}/index.html?room=G${Math.random().toString(36).slice(2, 6).toUpperCase()}&host=1&name=Gate&local=1` });
    await p.until('window.G && G.Coop && G.Coop.role === "host" && G.Lobby.active', 90000);
    await p.booted();
    const runs0 = Math.max(JSON.parse(before).records.runs, 123);
    check(await p.eval(`G.save.data.settings.quality === 'low' && G.save.data.settings.fov === 93 && G.save.data.records.runs === ${runs0} && localStorage.getItem('${OWN}') === null`), 'the page opens with its own settings (not the old co-op ones), the old co-op records taken in, the old key gone ' + await p.eval("JSON.stringify([G.save.data.settings.quality, G.save.data.settings.fov, G.save.data.records.runs])"));
    await p.eval('G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await p.running(null, 90000);
    await p.gameFor(3);
    check(await p.eval('G.Coop.live === true'), 'the room\'s run is a shared one (its wraps act)');
    // a page open at the same time writes its records: the shared run's writing after it takes nothing of them away
    const s = await ch.page(ORIGIN + '/index.html');
    await s.until("window.G && G.game && G.game.state === 'title'", 90000);
    check(await s.eval("G.save.data.settings.quality === 'low' && !G.Coop.net"), 'a page beside it reads the same settings, and is alone');
    await s.eval("G.save.data.records.runs += 5; G.save.data.codex.enemies.__gate = 9; G.save.write(); 1");
    const mid = await s.eval(`localStorage.getItem('${KEY}')`);
    await s.eval('G.save._dirty2 = false; G.save.write = () => {}; 1');
    await s.close();
    await p.eval('G.save.data.settings.shake = 0.5; G.save.data.settings.quality = "high"; G.save.data.records.runs += 7; G.save.data.codex.kills.__gate = 3; G.save.write(); 1');
    // (a run begun in a room is kept in a slot of the host's: leaving it shows no result - it goes straight to the hall, and the run waits
    // there to be gone on with, as one brought in from a slot always has: core.js K.keptRun)
    const slot = await p.eval('G.game.saveRun && G.game.saveRun(); G.game.slot || 0');
    check(slot > 0 && await p.eval('G.Coop.keptRun()'), 'the shared run is kept in a slot of the host\'s (' + slot + ')');
    await p.eval('window.__old = 1; setTimeout(() => G.Coop.quit(), 50); 1');
    await p.until('!window.__old && window.G && G.Coop && G.Lobby.active && !G.Coop.live && /hall=1/.test(location.search) === false && G.game.state !== "title"', 90000);
    await p.booted();
    check(await p.eval(ALONE) === ALONE_OK, 'leaving the room: the page comes up again in the hall, alone, solo\'s ' + await p.eval(ALONE));
    check(await p.eval(`!!G.game.loadRun(${slot})`), 'the run left is there to be gone on with');
    const [after, own1] = await rawSave(p);
    const a1 = JSON.parse(after), mS = JSON.parse(mid), want = Math.max(mS.records.runs, runs0 + 7);
    check(a1.records.runs >= want && a1.codex.enemies.__gate === 9 && a1.codex.kills.__gate === 3, `the one save holds the shared run's progress and keeps the other page's (runs ${a1.records.runs}, want ${want})`);
    check(a1.settings.shake === 0.5 && a1.settings.quality === 'high' && a1.settings.fov === 93, 'the settings changed in the shared run are the settings');
    check(own1 === null, 'no co-op key of its own any more');
    // ---- on a phone: the buttons' places and sizes are settings too; the first launch's medium graphics happen once only ----
    await p.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
    await p.send('Page.navigate', { url: ORIGIN + '/index.html?mobile=1' });
    await p.until("window.G && G.game && G.game.state === 'title' && window.G_MOBILE === true", 90000);
    await p.booted();
    const ms = "JSON.stringify((() => { const S = G.save.data.settings; return [S.mobileInit, S.quality, S.mHud, S.mLayout && S.mLayout.fire && S.mLayout.fire.s]; })())";
    const m0 = JSON.parse(await p.eval(ms));
    check(m0[0] === 2 && m0[1] === 'med', 'the game on a phone the first time: medium graphics ' + JSON.stringify(m0));
    await p.eval("(() => { const S = G.save.data.settings; S.quality = 'low'; S.mHud = 0.8; S.mLayout = Object.assign(S.mLayout || {}, { fire: { x: 0.8, y: 0.6, s: 1.3 } }); G.save.write(); return 1; })()");
    await p.send('Page.navigate', { url: `${ORIGIN}/index.html?mobile=1&hall=1&local=1` });
    await p.until('window.G && G.Coop && G.Lobby.active && window.G_MOBILE === true', 90000);
    await p.booted();
    check(await p.eval(ms) === JSON.stringify([2, 'low', 0.8, 1.3]), 'the phone again: the buttons\' places and sizes kept, its graphics not set back to medium ' + await p.eval(ms));
    // a phone that played before the first launch chose medium (mobileInit 1, low, a menu factor of the old count): medium once, the menus the same size
    const mzOf = "+getComputedStyle(document.documentElement).getPropertyValue('--mz')";
    // (the menus' size follows the window's height: js/mobile.js menuZoom - the factor the phone chose is on top of that)
    // (an old phone's factor was counted without MENU_K (0.85): mobile.js divides it by MENU_K once, so the menus stay the size they had -
    // the window's own size times the factor chosen, with no MENU_K)
    const mzBase = "Math.max(0.72, Math.min(1, innerHeight / 520))";
    await p.eval("(() => { const S = G.save.data.settings; S.mobileInit = 1; S.quality = 'low'; S.mMenu = 1.1; G.save.write(); return 1; })()");
    await p.send('Page.navigate', { url: `${ORIGIN}/index.html?mobile=1&hall=1&local=1` });
    await p.until('window.G && G.Coop && G.Lobby.active && window.G_MOBILE === true', 90000);
    await p.booted();
    const old1 = JSON.parse(await p.eval(`JSON.stringify([G.save.data.settings.mobileInit, G.save.data.settings.quality, ${mzOf}, ${mzBase}])`));
    check(old1[0] === 2 && old1[1] === 'med' && Math.abs(old1[2] - old1[3] * 1.1) < 0.005, 'a phone from before: medium once, its menus the size it chose ' + JSON.stringify(old1));
    await p.eval("G.save.data.settings.quality = 'low'; G.save.write(); 1");
    await p.send('Page.navigate', { url: `${ORIGIN}/index.html?mobile=1&hall=1&local=1` });
    await p.until('window.G && G.Coop && G.Lobby.active && window.G_MOBILE === true', 90000);
    await p.booted();
    const old2 = JSON.parse(await p.eval(`JSON.stringify([G.save.data.settings.mobileInit, G.save.data.settings.quality, ${mzOf}, ${mzBase}])`));
    check(old2[1] === 'low' && Math.abs(old2[2] - old2[3] * 1.1) < 0.005, 'and not again: low stays low, the menus as they were ' + JSON.stringify(old2));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nGATE FAILED (${fails.length})` : '\nGATE PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
