'use strict';
// The last foe of an area falls while two play (js/lastblow.js): the world stands about two seconds on both screens, from nearly the same moment,
// whoever felled it - the host, or the guest, who hears of the clear only after the way to the host and back - and both are themselves again.
//   node tests/coop/lastblow_sync_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = +process.env.COOP_PORT || 9927;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=150&jit=40', room = 'B' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000); await h.booted();
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 120000);
    for (const p of [h, g]) await p.eval('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1');
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 90000);
    for (const p of [h, g]) { await p.running(undefined, 120000); await p.eval("G.game.rewardIn = () => {}; G.game.dev = { god: true, speed: 1 }; 1"); }
    // every frame for so long: the world's pace against the wall clock both pages share
    const REC = (ms) => `(async () => { const r = [], t0 = performance.now(); while (performance.now() - t0 < ${ms}) { await new Promise((q) => requestAnimationFrame(q)); r.push([Date.now(), G.game.timeScale, G.game.areaCleared ? 1 : 0]); } const s = r.filter((x) => x[1] < 0.5); return JSON.stringify({ n: G.LastBlow.n, min: Math.min(...r.map((x) => x[1])), from: s.length ? s[0][0] : 0, len: s.length ? s[s.length - 1][0] - s[0][0] : 0, end: r[r.length - 1][1], clear: r[r.length - 1][2] }); })()`;
    for (const [n, who] of [[3, 'host'], [4, 'guest']]) {
      for (const p of [h, g]) await p.eval("G.Coop.fpOk = undefined; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; 1");
      await h.eval(`G.game.area = ${n - 1}; G.game.transitioning = false; G.Coop.go(${n}, 'combat'); 1`);
      for (const p of [h, g]) { await p.until(`G.game.area === ${n} && G.game.stage === 'combat' && !G.game.transitioning && !!G.game.objective`, 120000); await p.running(undefined, 120000); }
      await sleep(1500);
      // one foe of its last wave left, held still
      const id = await h.eval(`(async () => { const GM = G.game, O = GM.objective; O.kind = 'exterminate'; O.wave = (O.waves || (O.waves = [])).length; O.waveT = 99; O.t = 0; O.dur = 9e9; GM.enrageReset && GM.enrageReset();
        const e = GM.spawnEnemy({ def: G.ENEMY_BY_ID.skeleton_normal, near: true }); for (const x of G.enemies.list.slice()) if (x !== e && x.alive) { x.alive = false; x.remove(); x.removed = true; }
        e.stunT = 99; if (e.state === 'spawn') e.state = 'chase'; for (let i = 0; i < 40 && !e._nid; i++) await new Promise((r) => setTimeout(r, 50)); return e._nid || 0; })()`);
      await g.eval("G.game.objective.kind = 'exterminate'; 1");
      const has = await g.until(`G.enemies.list.some((e) => e._nid === ${id} && e.alive)`, 15000).then(() => true, () => false);
      check(id > 0 && has, `${who}: one foe is left, on both screens (${id})`);
      const n0 = [await h.eval('G.LastBlow.n'), await g.eval('G.LastBlow.n')];
      const rec = [h, g].map((p) => p.eval(REC(5000)).then(JSON.parse)); await sleep(300);
      await (who === 'host' ? h : g).eval(`(() => { const e = G.enemies.list.find((x) => x._nid === ${id}); e.shield = 0; G.combat.damageEnemy(e, 1e6, { src: 'bullet', pos: e.centerPos() }); return 1; })()`);
      const [a, b] = await Promise.all(rec);
      check(a.clear && b.clear, `${who}: the area is cleared on both`);
      for (const [nm, r, i] of [['the host', a, 0], ['the guest', b, 1]]) check(r.n === n0[i] + 1 && r.min < 0.2 && r.len > 1500 && r.len < 2300 && r.end > 0.99, `${who} fells it: on ${nm}'s screen the world stands once, ${r.len} ms (pace ${r.min.toFixed(2)}, then ${r.end})`);
      check(Math.abs(a.from - b.from) < 700, `${who}: from nearly the same moment (${b.from - a.from} ms apart)`);
    }
    check(!h.errs.length && !g.errs.length, 'no errors ' + h.errs.concat(g.errs).slice(0, 3).join(' | ').slice(0, 300));
  } catch (e) { check(false, 'the test ran: ' + (e.stack || e)); }
  if (ch.close) await ch.close(); else if (ch.kill) await ch.kill(); srv.close();
  console.log(fails.length ? `\n${fails.length} failure(s)` : '\nall fine'); process.exit(fails.length ? 1 : 0);
})();
