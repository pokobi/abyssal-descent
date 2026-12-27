'use strict';
// The ritual in co-op when the host cannot help: the host down far off, its page put away (frozen, as a phone's on another app), a word of
// the host's lost on its way. The guest alone in the circles. Sound off. Checked one by one:
//  1. the host down far from the circles, the guest alone finishes every altar: each one done on the host and on the guest, the count on
//     the guest's panel goes up with each, the area clears on both;
//  2. the host's page frozen (its scripts stopped) while the guest stands in a circle: the guest's gauge does not run on to full ahead of the host - it stays
//     near what the host last said; the page back, the circle fills and the altar is done on both;
//  3. the word of an altar done lost on its way to the guest, and the word of the clear too: the guest catches up from the host's next
//     words - the altar done, the count, the clear;
//  4. no errors on any page.
//   COOP_PORT=9660 node tests/coop/ritual_down_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9660;
const AREA = 4;
const FORCE = `(() => { const GM = G.game; if (GM._so0) return 1; const so = GM._so0 = GM.setupObjective;
  GM.setupObjective = function (n, v) { const r = GM.arng, w = r.weighted; r.weighted = function (a) { if (!(Array.isArray(a) && a.includes('ritual'))) return w.apply(r, arguments); r.weighted = w; w.apply(r, arguments); return 'ritual'; }; try { return so.call(GM, n, v); } finally { r.weighted = w; } }; return 1; })()`;
const READ = `JSON.stringify((() => { const GM = G.game, O = GM.objective, hr = document.getElementById('hold-ring'), ob = G.ui.el.objective;
  return { al: O && O.altars ? O.altars.map((a) => [+a.p.toFixed(3), a.done ? 1 : 0, a.beam ? 1 : 0]) : [], head: ob && ob._nh ? ob._nh.head.textContent.split(' ').join('') : '', sub: ob && ob._nh ? ob._nh.sub.textContent : '',
    ring: hr ? /\\bon\\b/.test(hr.className) : false, ringTxt: hr ? hr.textContent : '', cleared: !!GM.areaCleared, exits: G.world.exits.map((x) => !!x.open), dead: !!G.player.dead, wave: O && O.wave, time: GM.time }; })())`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [], errs = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const rd = async (pg) => JSON.parse(await pg.eval(READ));
  try {
    const q = '&local=1&lat=60&jit=30';
    let room = '';
    const off = 'G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1';
    const KEEP = "clearInterval(window.__keep); window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!G.player.dead) G.player.hp = G.player.stats.maxHp; }, 100); G.game.rewardIn = () => {}; G.Coop.noBack = true; if (G.Coop.backEl) G.Coop.backEl.style.display = 'none'; 1";
    const DEV = 'G.game.dev = { god: true, speed: 1, freeze: true }; 1';
    const pin = (pg, i) => pg.eval(`(() => { clearInterval(window.__pin); const P = G.player; window.__pin = setInterval(() => { if (P.dead) return; const a = ${i} >= 0 ? G.game.objective.altars[${i}] : null, w = G.world; if (a) P.pos.set(a.x, a.y + 0.1, a.z); else P.pos.set(w.spawn.x, w.spawn.y + 0.1, w.spawn.z); P.vel.set(0, 0, 0); }, 20); })(); 1`);
    // the host and a guest in a new ritual area (n: the area's number)
    const start = async () => {
      room = 'R' + Math.random().toString(36).slice(2, 6).toUpperCase();
      const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
      await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000);
      await h.booted(360000); await h.eval(off);
      await sleep(300);
      const g = await ch.page('about:blank');
      await g.send('Page.addScriptToEvaluateOnNewDocument', { source: `(function () { const iv = setInterval(function () { if (window.G && G.game && G.game.setupObjective) { clearInterval(iv); ${FORCE}; } }, 2); })();` });
      await g.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?room=${room}&name=Guest${q}` });
      await g.booted(360000);
      await g.until('window.G && G.Coop && G.Coop.id === 1', 120000);
      await g.eval(off);
      await h.eval(FORCE);
      await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1, freeze: true }; 1');
      await g.until('G.game.run && G.Coop.fpOk !== undefined', 90000);
      for (const pg of [h, g]) await pg.running(undefined, 120000);
      return { h, g };
    };
    const goArea = async (h, g, n) => {
      await g.eval('G.Coop.fpOk = undefined; 1');
      await h.eval(`G.game.area = ${n - 1}; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.Coop.go(${n}, 'combat'); 1`);
      await g.until(`G.game.area === ${n} && G.game.stage === 'combat' && G.Coop.fpOk !== undefined`, 90000);
      for (const pg of [h, g]) await pg.running(undefined, 120000);
      for (const pg of [h, g]) { await pg.eval(KEEP); await pg.eval(DEV); }
      await sleep(800);
    };
    const { h, g } = await start();
    await goArea(h, g, AREA);
    const nAl = (await rd(h)).al.length;
    check((await rd(g)).al.length === nAl && nAl >= 2, `a ritual on both pages (${nAl} altars)`);

    // ---- 1. the host down far off, the guest alone ----
    await pin(h, -1); await pin(g, -1); await sleep(500);
    await h.eval("G.game.dev = { god: false, speed: 1, freeze: true }; G.player.revives = 0; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1");
    await sleep(800);
    check((await rd(h)).dead, 'the host is down');
    for (let i = 0; i < nAl; i++) {
      await pin(g, i);
      const t0 = Date.now();
      const okH = await h.until(`G.game.objective.altars[${i}].done`, 25000).then(() => true).catch(() => false);
      const okG = await g.until(`G.game.objective.altars[${i}].done || G.game.areaCleared`, 5000).then(() => true).catch(() => false);
      await sleep(600); // (the panel is written every 0.2 s: ui.js)
      const a = await rd(h), b = await rd(g);
      check(okH && okG, `host down: the guest alone finishes altar ${i} (host ${JSON.stringify(a.al)} / guest ${JSON.stringify(b.al)} in ${((Date.now() - t0) / 1000).toFixed(1)} s, guest ring "${b.ringTxt}")`);
      if (i < nAl - 1) check(b.head.includes(`${i + 1}/${nAl}`), `host down: the guest's count says ${i + 1}/${nAl} ("${b.head}")`);
      if (!okH) break;
    }
    await pin(g, -1);
    { const okH = await h.until('G.game.areaCleared', 8000).then(() => true).catch(() => false);
      const okG = await g.until('G.game.areaCleared', 8000).then(() => true).catch(() => false);
      const b = await rd(g);
      check(okH && okG && b.exits.some(Boolean), `host down: the area clears on both, the gates open on the guest (host ${okH}, guest ${okG}, "${b.head}" ${b.sub})`); }
    await h.eval('G.Coop.rise(G.player.pos, G.player.stats.maxHp, false); G.game.dev = { god: true, speed: 1, freeze: true }; 1');

    // ---- 2. the host's page frozen (a phone on another app) ----
    await goArea(h, g, AREA + 1);
    await pin(h, -1); await pin(g, -1); await sleep(500);
    await pin(g, 0); await sleep(2000);
    const before = await rd(h);
    await h.send('Debugger.enable', {}); await h.send('Debugger.pause', {}); // (its scripts stopped where they stand: nothing of the page runs)
    // (the host's count goes on between its read above and the stop - a second and more on a loaded machine: the gauge is held to have
    // stopped, read twice once the stop has surely come, and to be nowhere near full)
    await sleep(2500);
    const g1 = await rd(g);
    await sleep(6500);
    const gf = await rd(g);
    check(gf.al[0][0] < Math.min(0.995, before.al[0][0] + 0.35) && gf.al[0][0] - g1.al[0][0] < 0.03 && !gf.al[0][1], `host frozen: the guest's gauge stays near the host's last word, not run on to full (host ${before.al[0][0]} before it froze, guest ${g1.al[0][0]} then ${gf.al[0][0]}, ring "${gf.ringTxt}")`);
    await h.send('Debugger.resume', {}); await h.send('Debugger.disable', {});
    { const okH = await h.until('G.game.objective.altars[0].done', 20000).then(() => true).catch(() => false);
      const okG = await g.until('G.game.objective.altars[0].done', 5000).then(() => true).catch(() => false);
      await sleep(600);
      const b = await rd(g);
      check(okH && okG && b.head.includes(`1/${nAl}`), `host back: the altar done on both, the count 1/${nAl} on the guest (host ${okH}, guest ${okG}, "${b.head}")`); }

    // ---- 2b. the host's page put away: paused by the game, no animation frames (only its timers run) ----
    // (a page out of view gets no frames and the game pauses itself; the host's world has to go on for the guest all the same)
    await pin(g, -1); await sleep(300);
    await h.eval("clearInterval(window.__keep); window.__raf = window.requestAnimationFrame; window.__held = []; window.requestAnimationFrame = (f) => { window.__held.push(f); return 0; }; G.game.state = 'paused'; 1");
    await sleep(500);
    await pin(g, 2 % nAl);
    const okAway = await g.until(`G.game.objective.altars[${2 % nAl}].done`, 16000).then(() => true).catch(() => false);
    { const a = JSON.parse(await h.eval(`JSON.stringify([G.game.state, G.game.objective.altars[${2 % nAl}].p, G.game.objective.altars[${2 % nAl}].done])`)), b = await rd(g);
      check(okAway, `host put away: the guest alone finishes the altar within 16 s all the same (host ${JSON.stringify(a)}, guest ${JSON.stringify(b.al)}, "${b.head}")`); }
    await pin(g, -1);
    await h.eval("window.requestAnimationFrame = window.__raf; const hd = window.__held; window.__held = []; hd.forEach((f) => window.__raf(f)); G.ui.clearScreen(); G.game.state = 'playing'; 1");
    await h.eval(KEEP);
    await sleep(500);

    // ---- 3. words lost on their way to the guest ----
    // (the guest drops the first word that says altar 1 is done, and the first word of the clear)
    await g.eval(`(() => { const K = G.Coop, o = K.handlers.o, c = K.handlers.clear; window.__drop = { o: 0, c: 0 };
      K.handlers.o = function (m) { if (!window.__drop.o && m.al && m.al[1] && m.al[1][1]) { window.__drop.o = 1; return; } return o.apply(this, arguments); };
      K.handlers.clear = function (m) { if (!window.__drop.c) { window.__drop.c = 1; return; } return c.apply(this, arguments); }; return 1; })()`);
    await pin(g, 1);
    await h.until('G.game.objective.altars[1].done', 25000).catch(() => {});
    await pin(g, -1);
    { const okG = await g.until('G.game.objective.altars[1].done', 5000).then(() => true).catch(() => false);
      await sleep(600);
      const b = await rd(g), dr = JSON.parse(await g.eval('JSON.stringify(window.__drop)'));
      const nd = b.al.filter((x) => x[1]).length;
      check(dr.o === 1 && okG && b.head.includes(`${nd}/${nAl}`), `a lost word of an altar done: the guest catches up (dropped ${dr.o}, done ${okG}, "${b.head}")`); }
    for (let i = 2; i < nAl; i++) { await pin(h, i); await h.until(`G.game.objective.altars[${i}].done`, 25000).catch(() => {}); }
    await pin(h, -1);
    { const okH = await h.until('G.game.areaCleared', 8000).then(() => true).catch(() => false);
      const okG = await g.until('G.game.areaCleared', 8000).then(() => true).catch(() => false);
      const b = await rd(g), dr = JSON.parse(await g.eval('JSON.stringify(window.__drop)'));
      check(okH && dr.c === 1 && okG && b.al.every((x) => x[1]) && b.exits.some(Boolean), `a lost word of the clear: the guest clears all the same (dropped ${dr.c}, host ${okH}, guest ${okG}, ${JSON.stringify(b.al)})`); }
    errs.push(...h.errs.map((e) => 'host: ' + e), ...g.errs.map((e) => 'guest: ' + e));
    check(!errs.length, 'no errors ' + errs.slice(0, 4).join(' | ').slice(0, 2500));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nRITUAL DOWN TEST FAILED (${fails.length})` : '\nRITUAL DOWN TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
