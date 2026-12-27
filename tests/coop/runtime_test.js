'use strict';
// The run's clock in a shared game (js/runclock.js, coop/core.js K.runClock): the host's clock is the run's - the guest shows the same time,
// a menu of the host's does not stop it (the world goes on), one who comes in late is given the run's time and the areas so far and keeps
// its own time in the run apart; written down at its end with both.
//   node tests/coop/runtime_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9842;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const T = (pg) => pg.eval('JSON.stringify({ t: G.game.run.playT, s: G.game.run.selfT, a: G.game.area, log: G.game.run.areaLog || [], cur: G.game.run.areaCur }) ').then(JSON.parse);
  // the pages read at the same moment, for up to 5 s: the reading where they are nearest. The host tells its clock every 2 s and each page's own runs
  // between; a page that draws a few frames a second (a frame counts for 0.05 s at most) falls behind till the next word, so one reading alone proves nothing
  const near = async (...pgs) => { let best = null, far = 0; const spread = (l) => Math.max(...l.map((x) => x.t)) - Math.min(...l.map((x) => x.t)); for (let i = 0; i < 20; i++) { const l = await Promise.all(pgs.map(T)), d = spread(l); far = Math.max(far, d); if (!best || d < spread(best)) best = l; await sleep(250); } console.log(`     (apart: ${spread(best).toFixed(2)} s at the nearest, ${far.toFixed(2)} s at the farthest)`); return best; };
  let h, g, t;
  try {
    const q = '&local=1&lat=30&jit=10', room = 'T' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    h = await ch.page(url('Host', true));
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    g = await ch.page(url('Guest'));
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = 'G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    await g.eval('G.game.dev = { god: true, speed: 1 }; 1');
    await sleep(5000);
    // ---- the same time on both
    let [a, b] = await near(h, g);
    check(a.t > 3 && Math.abs(a.t - b.t) < 0.8, `host ${a.t.toFixed(1)} s, guest ${b.t.toFixed(1)} s: the same run time`);
    // ---- a menu of the host's: the world goes on, and so does the clock
    await h.eval("G.game.state = 'paused'; 1");
    const p0 = (await T(h)).t; await sleep(3000); const p1 = (await T(h)).t;
    await h.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
    check(p1 - p0 > 2, `the host's pause menu up 3 s: the shared run's clock went on (+${(p1 - p0).toFixed(1)} s)`);
    // ---- one who comes in late
    t = await ch.page(url('Late'));
    await t.until('window.G && G.Coop && G.Coop.id >= 2 && G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 90000);
    // (its area is still being made for some seconds, and no clock of its own runs till then; what draws is put away only after it: the making waits on G.Warm)
    await t.eval('window.__god = setInterval(() => { if (G.game.run) G.game.dev = { god: true, speed: 1 }; }, 50); 1');
    await t.until('!G.game._warming && !G.game.transitioning && G.game.run.selfT > 0.5', 60000).catch(async (e) => { console.log('     the late one: ' + await t.eval('JSON.stringify([G.game.state, !!G.game._warming, !!G.game.transitioning, !!G.game.deathFrozen, G.game.run.selfT, G.game.area, !!G.world, document.hidden])')); throw e; });
    await t.eval(off);
    await sleep(3000);
    let c; [a, c] = await near(h, t);
    check(Math.abs(a.t - c.t) < 0.8, `the late one shows the run's time: host ${a.t.toFixed(1)} s, late ${c.t.toFixed(1)} s`);
    check(c.s < a.t - 5 && c.s > 0.5, `...and keeps its own time in it apart (${c.s.toFixed(1)} s)`);
    check(c.cur && a.cur && c.cur[0] === a.cur[0] && Math.abs(c.cur[2] - a.cur[2]) < 0.5, `...and the area's start as the host's (${JSON.stringify(c.cur)} / ${JSON.stringify(a.cur)})`);
    // ---- the next area: everyone closes the first at the same time
    await h.eval("G.game.transitioning = false; G.game.enterArea(G.game.area + 1, 'shop'); 1");
    for (const pg of [g, t]) await pg.until('G.game.area === 2 && !G.game._warming', 30000);
    await sleep(2500);
    let d; [a, b, d] = await near(h, g, t);
    const l = (x) => x.log.map((e) => e[0] + ':' + e[1]).join(',');
    check(l(a) === '1:combat' && l(b) === l(a) && l(d) === l(a), `the areas left behind: ${l(a)} / ${l(b)} / ${l(d)}`);
    check(Math.abs(a.log[0][2] - b.log[0][2]) < 2 && Math.abs(a.log[0][2] - d.log[0][2]) < 2, `...each with the same time (${a.log[0][2]} / ${b.log[0][2]} / ${d.log[0][2]} s)`);
    check(Math.abs(a.t - b.t) < 0.8 && Math.abs(a.t - d.t) < 0.8, `and the run's time still one (${a.t.toFixed(1)} / ${b.t.toFixed(1)} / ${d.t.toFixed(1)})`);
    // ---- leaving (G.Coop.quit, as the pause menu's 抜ける): written down once, with both times; its result shown before the page goes -
    // the team's numbers and the 功績 breakdown, the others told at once, the world standing still behind it; its button to the hall
    const n0 = await h.eval('G.Coop.players.size');
    const e = JSON.parse(await t.eval(`(() => { const K = G.Coop, M = G.Meta, toasts = [], t0 = G.ui.toast; G.ui.toast = function (x) { toasts.push(String(x)); return t0.apply(this, arguments); };
      const g0 = M.got(); K.quit(); K.payRun('quit'); G.ui.toast = t0; // (K.quit again from here would go at once, as from K.ended's screen)
      const box = document.querySelector('#coop-back .ne-room.out'), L = G.RunClock.lastEnt;
      return JSON.stringify({ e: L, n: Object.values(G.save.data.runlog.recent).reduce((s, Q) => s + Q.filter((x) => x.id === (L || {}).id).length, 0),
        box: !!box && getComputedStyle(document.getElementById('coop-back')).display === 'flex', title: box ? box.querySelector('.ne-jp b').textContent : '', stats: box ? box.querySelectorAll('.coop-stats tr').length : 0,
        res: box ? (box.querySelector('.ne-merit') || {}).textContent || '' : '', total: M.last && M.last.total, mine: !!M.last && M.last.run === G.game.run, gain: M.got() - g0,
        live: K.live, net: !!K.net, state: G.game.state, here: /room=/.test(location.search), toasts });
    })()`));
    check(e.e && e.e.e === 'q' && Math.abs(e.e.t - d.t) < 3 && e.e.s && e.e.s < e.e.t - 5 && e.n === 1, `the late one leaving: one entry, the run's ${e.e && e.e.t} s and its own ${e.e && e.e.s} s`);
    check(e.box && /抜けた/.test(e.title) && e.stats >= 3 && e.mine && e.res.includes('+' + e.total) && e.gain === e.total, `...its result before the page goes: ${e.title}, ${e.stats - 1} rows of the team, the 功績 +${e.total} (gain ${e.gain}) - ${e.res.replace(/\s+/g, ' ').slice(0, 100)}`);
    check(e.here && !e.live && !e.net && e.state === 'modal' && !e.toasts.some((x) => /\+\d/.test(x)), `...out of the room at once, the page still there, the game standing (${e.state}), no notice besides (${e.toasts.join(' | ') || 'none'})`);
    let gone = false; try { await h.until(`G.Coop.players.size < ${n0}`, 15000); gone = true; } catch (err) { /* checked below */ }
    check(gone, 'the host lets the late one go at once (not after its silence)');
    await t.eval("document.getElementById('coop-out').click(); 1");
    let hall = false; try { await t.until("/hall=1/.test(location.search) && !/room=/.test(location.search)", 30000); hall = true; } catch (err) { /* checked below */ }
    check(hall, "its button: the page comes up in the hall, out of the room");
    await sleep(500);
    check(!h.errs.length && !g.errs.length && !t.errs.length, 'no errors ' + h.errs.concat(g.errs, t.errs).slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nCOOP RUNTIME TEST FAILED (${fails.length})` : '\nCOOP RUNTIME TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
