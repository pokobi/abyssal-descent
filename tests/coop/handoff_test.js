'use strict';
// The host gone in the middle of a run (hall.js K.handoff): the guest is offered to go on alone, from the entrance of the area it stood in.
// What goes with it: the kit, the coins, the boons, the class, the area's number, the difficulty, the road so far, the gates seen, the free
// reroll spent; the run is saved in a free record and plays on as solo's (no room, nothing of the shared game acting). The 功績 of the run is
// not paid at the cut (the run goes on): it is paid once, at the end of the run.
// A test room on the local test line (cdp.js). Sound off.
//   COOP_PORT=n node tests/coop/handoff_test.js            COOP_SHOTS=<folder>: pictures saved there
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8865, ORIGIN = `http://127.0.0.1:${PORT}`;
const SHOTS = process.env.COOP_SHOTS || '';
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const AL = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', room = 'H' + Array.from({ length: 6 }, () => AL[Math.floor(Math.random() * AL.length)]).join('');
const play = 'G.ui.clearScreen(); G.game.state = "playing"; 1';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const J = async (p, expr) => JSON.parse(await p.eval(`JSON.stringify((() => { ${expr} })())`));
  const shot = async (p, name) => {
    if (!SHOTS) return;
    fs.mkdirSync(SHOTS, { recursive: true });
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await p.frames(6); await sleep(300);
    await p.shot(path.join(SHOTS, name));
    await p.send('Emulation.clearDeviceMetricsOverride'); await p.frames(2);
    console.log('     picture', name);
  };
  let h, g;
  try {
    // (no records of runs left over in this browser: the run goes on in the first free one)
    h = await ch.page(`${ORIGIN}/index.html?room=${room}&host=1&name=Host`);
    await h.until("window.G && G.Coop && G.Coop.role === 'host' && G.Lobby.active", 150000); await h.booted();
    g = await ch.page(`${ORIGIN}/index.html?room=${room}&name=Gst`);
    await g.until('window.G && G.Coop && G.Coop._inRoom && G.Coop.players.size === 2', 150000); await g.booted();
    await g.eval("G.game.debug = true; G.Lobby.setClass('heavy'); for (let i = 1; i <= 3; i++) G.game.clearRun(i); 1");
    await h.eval("G.game.debug = true; G.Lobby.setDiff({ id: 'hard', lv: 0 }); 1");
    await sleep(800);
    await h.eval('G.Coop.begin(); 1');
    await h.running(null, 90000); await g.running(null, 90000);
    for (const p of [h, g]) await p.eval(`G.game.dev = { god: true, speed: 1 }; ${play}`);
    // on to area 2, the guest's run as it goes: coins, a boon, the free reroll spent
    await h.eval(`G.game.transitioning = false; G.Coop.go(2, 'combat'); 1`);
    await h.running(null, 90000); await g.until('G.game.area === 2 && !G.game.transitioning && !G.game._warming', 90000);
    for (const p of [h, g]) await p.eval(`G.game.dev = { god: true, speed: 1 }; ${play}`);
    await g.eval("G.game.run.coins = 432; G.game.run.metaFree = { forge: 1 }; G.player.buffs.set('d_iron', 1); G.player.recalc(); 1");
    const before = await J(g, "const P = G.player, R = G.game.run; return { area: G.game.area, cls: P.cls, coins: R.coins, w: P.weapons.map((w) => w.id), buffs: [...P.buffs.keys()].sort(), diff: G.Run.cur.id, route: G.game.route.slice(), gs: R.gateSeen || null, free: R.metaFree || null, paid: G.save.data.meta ? JSON.stringify(G.save.data.meta).length : 0, runs: G.save.data.records.runs };");
    console.log('before', JSON.stringify(before));
    // ---- the host goes ----
    await h.close(); h = null;
    await g.until("!!document.getElementById('coop-alone')", 40000).catch(() => {});
    const offer = await J(g, "const b = document.getElementById('coop-back'); return { shown: !!b && b.style.display === 'flex', alone: !!document.getElementById('coop-alone'), text: b ? b.textContent.replace(/\\s+/g, ' ') : '' };");
    check(offer.shown && offer.alone && /エリア 2 の入口から/.test(offer.text), 'the host gone: the guest is offered ▶ 一人で続ける (from the entrance of area 2) ' + offer.text.slice(0, 120));
    await shot(g, 'progress_30_host_gone.png');
    // ---- on alone ----
    await g.eval("window.__old = 1; document.getElementById('coop-alone').click(); 1");
    await g.until('!window.__old && window.G && G.game && !!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby && !G.game._warming && !G.game.transitioning', 150000);
    await g.booted(); await g.running(null, 90000);
    await g.eval(`G.game.debug = true; G.game.dev = { god: true, speed: 1 }; ${play}`);
    const after = await J(g, "const P = G.player, R = G.game.run; return { area: G.game.area, cls: P.cls, coins: R.coins, w: P.weapons.map((w) => w.id), buffs: [...P.buffs.keys()].sort(), diff: G.Run.cur.id, route: G.game.route.slice(), gs: R.gateSeen || null, free: R.metaFree || null, slot: G.game.slot, saved: !!(G.game.slot && G.game.loadRun(G.game.slot)), live: G.Coop.live, net: !!G.Coop.net, solo: G.Coop.soloRun(), runs: G.save.data.records.runs };");
    console.log('after', JSON.stringify(after));
    check(after.area === 2 && after.cls === before.cls && after.diff === 'hard', 'on alone: area 2, the same class, the same difficulty');
    check(after.coins === before.coins && JSON.stringify(after.w) === JSON.stringify(before.w) && JSON.stringify(after.buffs) === JSON.stringify(before.buffs), 'the coins, the guns, the boons as they were');
    check(JSON.stringify(after.route) === JSON.stringify(before.route) && JSON.stringify(after.gs) === JSON.stringify(before.gs) && after.free && after.free.forge === 1, 'the road so far, the gates seen, the free reroll spent: kept ' + JSON.stringify([after.route, after.gs]));
    check(!after.live && !after.net && after.solo, 'solo\'s run now: no room, nothing of the shared game acting');
    check(after.slot >= 1 && after.saved, 'saved in a free record (to go on with later) ' + after.slot);
    check(after.runs === before.runs, 'the save does not count a new run');
    await g.gameFor(3);
    check(!g.errs.filter((t) => !/peerjs|cdn\.jsdelivr|favicon/i.test(t)).length, 'it plays on with no errors ' + g.errs.slice(0, 3).join(' | '));
    await shot(g, 'progress_31_on_alone.png');
    try { await g.eval(`G.game.clearRun(${after.slot || 0}); 1`); } catch (e) { /* gone */ }
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nHANDOFF TEST FAILED (${fails.length})` : '\nHANDOFF TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
