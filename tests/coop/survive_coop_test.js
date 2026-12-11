'use strict';
// A survival fight's big clock on a guest's screen (js/survclock.js; js/coop/host.js objSnap sv; js/coop/client.js survWord /
// guestSurvive). The host keeps the clock; its word comes with the objective's, and the guest runs it on by its own clock between:
//  1. the guest's clock is up, with the start's banner and cue as the host's (the wave's word);
//  2. the time left on the guest is the host's, within half a second, sampled over some seconds (both read against the one wall clock
//     of the browser both pages are in);
//  3. the last ten seconds on the guest: the beat and a tick for each second, none twice;
//  4. a guest who drops out and comes back mid-fight finds the clock as the host has it;
//  5. a guest who is down (watching) still sees it run;
//  6. the end: 生き延びた on the guest too, then the clock goes;
//  7. no errors on any page.
//   COOP_PORT=9864 node tests/coop/survive_coop_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9864;
const AREA = 6;
// (every area drawn a survival fight, on both pages alike: the draw of its kind taken, then the kind put in its place - the same on both,
// so the guest builds the area the host does)
const FORCE = `(() => { const GM = G.game; if (GM._so0) return 1; const so = GM._so0 = GM.setupObjective;
  GM.setupObjective = function (n, v) { const r = GM.arng, w = r.weighted; r.weighted = function (a) { if (!(Array.isArray(a) && a.includes('survive'))) return w.apply(r, arguments); r.weighted = w; w.apply(r, arguments); return 'survive'; }; try { return so.call(GM, n, v); } finally { r.weighted = w; } }; return 1; })()`;
// (the time left and the wall's clock when it was read; a page's clock moves only at its frames: read just after one)
const LEFT = `new Promise((res) => requestAnimationFrame((t1) => requestAnimationFrame((t2) => { const O = G.game.objective, el = document.getElementById('surv-clock');
  res(JSON.stringify({ left: O && O.dur > 0 ? O.dur - O.t : null, at: Date.now(), on: !!(el && el.classList.contains('on')), done: !!(el && el.classList.contains('done')),
    n: el ? el.querySelector('.sv-n b').textContent : '', made: G.SurvClock.stat.made, ends: G.SurvClock.stat.ends, ticks: G.SurvClock.stat.ticks.map((x) => x[0]), snd: G.sfx.surviveStat, kind: O && O.kind, gap: Math.round(t2 - t1) })); })))`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [], errs = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const rd = async (pg) => JSON.parse(await pg.eval(LEFT));
  try {
    const q = '&local=1&lat=30&jit=10', room = 'S' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    // (a guest's page: the draw put in place from its first moment - a guest coming in mid-fight builds its area before a test could reach it)
    const guest = async () => {
      const pg = await ch.page('about:blank');
      await pg.send('Page.addScriptToEvaluateOnNewDocument', { source: `(function () { const iv = setInterval(function () { if (window.G && G.game && G.game.setupObjective) { clearInterval(iv); ${FORCE}; } }, 2); })();` });
      await pg.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?room=${room}&name=Guest${q}` });
      return pg;
    };
    const h = await ch.page(url('Host', true));
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000);
    await h.booted();
    await sleep(300);
    let g = await guest();
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 120000);
    console.log('      (the guest is in the room)');
    const off = 'G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    await h.eval(off); await g.eval(off);
    await h.eval(FORCE);
    const SPY = `(() => { window.__cue = []; const U = G.ui, b = U.banner; U.banner = function (a, c) { window.__cue.push(['banner', String(a), String(c || '')]); return b.apply(U, arguments); }; return 1; })()`;
    await g.eval(SPY);
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 90000);
    for (const pg of [h, g]) await pg.running(undefined, 120000);
    await g.eval('G.Coop.fpOk = undefined; 1');
    await h.eval(`G.game.area = ${AREA - 1}; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.Coop.go(${AREA}, 'combat'); 1`);
    await g.until(`G.game.area === ${AREA} && G.game.stage === 'combat' && G.Coop.fpOk !== undefined`, 90000);
    for (const pg of [h, g]) await pg.running(undefined, 120000);
    const play = 'G.ui.clearScreen(); G.game.state = "playing"; G.game.rewardIn = () => {}; 1';
    await h.eval(play); await g.eval(play);
    await h.eval('G.game.dev = { god: true, speed: 1, freeze: true }; G.game.run.arrGo = 1; 1');
    await g.eval('G.game.dev = { god: true, speed: 1, freeze: true }; 1');
    check(await g.eval('G.Coop.fpOk') === true && await h.eval('G.game.objective.kind') === 'survive' && await g.eval('G.game.objective.kind') === 'survive', 'a survival fight, the same area on both pages');

    // ---------------- 1. the clock and the start ----------------
    await h.until('G.game.objective.wave >= 1', 20000);
    await g.until("document.getElementById('surv-clock') && document.getElementById('surv-clock').classList.contains('on')", 10000).catch(() => {});
    await g.until('window.__cue.some((c) => c[0] === "banner")', 6000).catch(() => {});
    let gr = await rd(g);
    const cue = JSON.parse(await g.eval('JSON.stringify(window.__cue)'));
    check(gr.on && gr.n !== '', `the guest's clock is up (${gr.n})`);
    check(cue.some((c) => c[1] === '生き延びろ') && gr.snd.start === 1, `with the start's banner and cue (${JSON.stringify(cue)}, ${JSON.stringify(gr.snd)})`);
    // (the host's clock given room: the test takes longer than a fight - it is set where each part wants it)
    await h.eval('G.game.objective.dur += 120; 1');
    await g.until('G.game.objective.dur > 100', 5000).catch(() => {});

    // ---------------- 2. the time left, the host's ----------------
    // (a reading is the clock as the page's last frame left it: on a busy machine a page's frame can take 150 ms and more - a reading
    // taken in or next to such a frame says how slowly the page draws, not how far the clocks are apart. Those are set aside and more
    // taken, up to three times as many; at least n count, or the test says how many it could not use)
    const drift = async (n, what) => {
      const ds = []; let slow = 0;
      for (let i = 0; i < n * 3 && ds.length < n; i++) {
        const a = await rd(h), b = await rd(g), c = await rd(h);
        // (the host's time left at the moment the guest's was read: between its two readings, by the wall's clock)
        const hl = a.left + (c.left - a.left) * ((b.at - a.at) / Math.max(1, c.at - a.at));
        if (Math.max(a.gap, b.gap, c.gap) > 120 || c.at - a.at > 600) { slow++; console.log(`      (a reading set aside: frames host ${a.gap} / ${c.gap} ms, guest ${b.gap} ms, ${c.at - a.at} ms to read; ${(b.left - hl).toFixed(2)} s apart)`); await sleep(250); continue; }
        ds.push(b.left - hl); if (Math.abs(b.left - hl) > 0.3) console.log(`      (a sample ${(b.left - hl).toFixed(2)} s off: the frames then - host ${a.gap} / ${c.gap} ms, guest ${b.gap} ms)`);
        await sleep(250);
      }
      const mx = ds.length ? Math.max(...ds.map(Math.abs)) : 99;
      check(ds.length >= n && mx < 0.5, `${what}: the guest's time left is the host's within half a second (largest ${mx.toFixed(3)} s of ${ds.length}, ${slow} set aside; ${ds.map((d) => d.toFixed(2)).join(' ')})`);
      return mx;
    };
    await sleep(1500);
    const d1 = await drift(16, 'in the fight');
    gr = await rd(g);
    check(gr.made === 1, `the guest's clock made once (${gr.made})`);

    // ---------------- 3. the last ten seconds ----------------
    await h.eval('G.game.objective.t = G.game.objective.dur - 10.6; 1');
    await g.until('G.SurvClock.stat.ticks.some((x) => x[0] === 8)', 12000).catch(() => {});
    await sleep(300);
    gr = await rd(g);
    const tk = gr.ticks.filter((x) => x <= 10);
    check(tk.slice(0, 3).join(',') === '10,9,8' && gr.snd.tick >= 3, `the guest ticks each second from ten, none twice (${gr.ticks.join(',')}; ${JSON.stringify(gr.snd)})`);
    check(await g.eval("document.getElementById('surv-clock').classList.contains('warn')"), 'and its number beats in the warm colour');
    // (back to the middle of the fight for what follows)
    await h.eval('G.game.objective.t = 20; 1');
    await sleep(1500);

    // ---------------- 4. a guest who drops out and comes back ----------------
    errs.push(...g.errs.map((e) => 'guest: ' + e));
    await g.close();
    await h.until('G.Coop.players.size === 1', 30000).catch(() => {});
    g = await guest();
    await g.until(`window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.world && G.game.area === ${AREA} && G.Coop.fpOk !== undefined`, 180000);
    await g.eval(off);
    await g.running(undefined, 120000);
    await g.eval('G.game.dev = { god: true, speed: 1, freeze: true }; ' + play);
    await g.until("document.getElementById('surv-clock') && document.getElementById('surv-clock').classList.contains('on')", 10000).catch(() => {});
    await g.frames(3);
    // (a page come back in draws its first frames slowly for a few seconds: its clock is read once they come as before)
    await sleep(2500);
    gr = await rd(g);
    check(gr.on && gr.kind === 'survive', `back again: the clock is up on the guest (${gr.n})`);
    const d2 = await drift(10, 'back again');

    // ---------------- 5. down, watching ----------------
    await g.eval("G.game.dev = { god: false, speed: 1, freeze: true }; G.player.revives = 0; G.game.rewardPending = null; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1");
    await sleep(600);
    const down = await g.eval('G.player.dead === true');
    const a0 = await rd(g); await sleep(1600); const a1 = await rd(g);
    check(down && a1.on && a0.left - a1.left > 1, `down, the guest still sees the clock run (dead ${down}; ${a0.left.toFixed(2)} -> ${a1.left.toFixed(2)})`);
    const d3 = await drift(6, 'down');

    // ---------------- 6. the end ----------------
    const e0 = (await rd(g)).ends;
    await h.eval('G.game.objective.t = G.game.objective.dur - 0.4; 1');
    // (looked for as it comes: the words stay 1.6 s of the wall's clock)
    const sawDone = await g.until("document.getElementById('surv-clock').classList.contains('done')", 10000).then(() => true, () => false);
    gr = await rd(g);
    check(sawDone && gr.ends === e0 + 1, `the end: 生き延びた on the guest (${JSON.stringify([sawDone, gr.ends])})`);
    await sleep(2500);
    gr = await rd(g);
    check(!gr.on && !gr.done, 'then the guest\'s clock goes');
    console.log(`      drift: in the fight ${d1.toFixed(3)} s, back again ${d2.toFixed(3)} s, down ${d3.toFixed(3)} s`);

    // ---------------- 7. no errors ----------------
    errs.push(...h.errs.map((e) => 'host: ' + e), ...g.errs.map((e) => 'guest again: ' + e));
    check(!errs.length, 'no errors ' + errs.slice(0, 4).join(' | ').slice(0, 2500));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nSURVIVE COOP TEST FAILED (${fails.length})` : '\nSURVIVE COOP TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
