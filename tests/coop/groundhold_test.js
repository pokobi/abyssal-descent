'use strict';
// A thing on the ground two reach for, with the host's word a long time on its way: one of them has it, never both; asked for twice it is
// let go again; and whoever goes with the word still out holds it no longer.
//   node tests/coop/groundhold_test.js          (COOP_ROOT=<another copy>: the same on that one)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = process.env.COOP_ROOT || path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 10047;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=40&jit=20', room = 'L' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    for (const p of [h, g]) await p.eval('G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.volume = 0; G.sfx.setVolume(0); 1');
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1, freeze: true }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
    for (const p of [h, g]) { await p.running(); await p.eval('G.game.dev = { god: true, speed: 1, freeze: true }; 1'); }
    // __late: the host's word on a thing asked for comes this many ms later (< 0: not at all)
    await h.eval(`(() => { const K = G.Coop, s = K.send; window.__late = 0; window.__words = 0;
      K.send = function (m, to) { if (m && m.t === 'gy') { window.__words++; if (window.__late < 0) return; if (window.__late > 0) { setTimeout(() => s.call(K, m, to), window.__late); return; } } return s.apply(K, arguments); }; return 1; })()`);
    const ID = 'u_plate', HAS = `G.Inv.pcs(G.player).reduce((n, c) => n + c.items.filter((i) => i.id === '${ID}').reduce((k, i) => k + i.n, 0), 0)`, LIES = `G.Inv.ground.filter((x) => x.it.id === '${ID}').length`;
    const now = async () => ({ host: await h.eval(HAS), guest: await g.eval(HAS), lies: [await h.eval(LIES), await g.eval(LIES)] });
    const drop = async () => { await h.eval(`G.Inv.dropToGround(G.Inv.make('item', '${ID}', 1), G.player.pos.clone()); 1`); await g.until(`${LIES} === 1`, 5000); };
    const pick = (p) => p.eval(`(() => { const k = G.Inv.ground.find((x) => x.it.id === '${ID}'); return k ? !!G.Inv.pickUp(k) : null; })()`);
    const s0 = await now(), sum = (s) => s.host + s.guest - s0.host - s0.guest;

    // the word 5 s on its way, the host reaching for the thing after 3.6 s
    await drop(); await h.eval('__late = 5000; 1');
    await pick(g); await h.until('__words === 1', 3000); await sleep(3600);
    const took = await pick(h);
    await sleep(2600);
    const a = await now();
    check(took === false && sum(a) === 1 && a.guest === s0.guest + 1 && a.lies.join() === '0,0', `the word late, one of the two has it: the host was let ${took}, ${JSON.stringify(a)} (before ${JSON.stringify(s0)})`);

    // asked for twice before the first word is there
    await drop(); await h.eval('__late = 3200; __words = 0; 1');
    await pick(g); await sleep(2300); await pick(g); await h.until('__words >= 1', 3000);
    await sleep(6500);
    const b = await now();
    check(sum(b) === 2 && b.lies.join() === '0,0', `asked for twice, it is there once: ${JSON.stringify(b)}`);

    // let go again with the word taken in: the other can have it at once
    await drop(); await h.eval('__late = 0; __words = 0; 1');
    await g.eval('window.__pu = G.player.dead; G.player.dead = true; 1'); await pick(g); await h.until('__words === 1', 3000); await sleep(700); await g.eval('G.player.dead = window.__pu; 1');
    const t2 = await pick(h); await sleep(500);
    const c = await now();
    check(t2 === true && sum(c) === 3 && c.lies.join() === '0,0', `let go, the other has it: ${JSON.stringify(c)}`);

    // gone with the word still out
    await drop(); await h.eval('__late = -1; __words = 0; 1');
    await pick(g); await h.until('__words === 1', 3000);
    const t3 = await pick(h);
    await g.send('Page.navigate', { url: 'about:blank' });
    await h.until('G.Coop.players.size === 0 || ![...G.Coop.players.keys()].includes(1)', 30000).catch(() => {});
    const t4 = await pick(h);
    check(t3 === false && t4 === true, `the one it was kept for is gone, and it is free: ${t3} then ${t4}`);
    const errs = [...(h.errs || []), ...(g.errs || [])].filter((e) => !/favicon/.test(e));
    check(!errs.length, 'no errors on either page ' + errs.slice(0, 3).join(' | ').slice(0, 300));
  } catch (e) { check(false, 'ran to its end: ' + (e && e.stack || e)); }
  finally { try { await ch.close(); } catch (e) { /* gone */ } srv.close(); }
  console.log(fails.length ? `${fails.length} FAILED` : 'all passed');
  process.exit(fails.length ? 1 : 0);
})();
