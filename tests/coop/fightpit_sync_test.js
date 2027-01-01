'use strict';
// The fighting pit's blades on two screens, and in a game taken up again (js/field_fightpit.js, coop/sync.js 'mv'):
//   - both pages stand in the same area with the same grooves, and each blade is at the same place on both, whatever a guest's clock said;
//   - a guest on the groove is cut on his own page, once a passing, and is thrown into nothing; the host is not;
//   - a run left in the fighting pit and taken up again has the same grooves, the player in nothing.
//   node tests/coop/fightpit_sync_test.js      (COOP_PORT: another port)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = +process.env.COOP_PORT || 10251;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, x) => JSON.parse(await p.eval(`JSON.stringify((() => { ${x} })())`));
  try {
    const q = '&local=1&lat=40&jit=20', room = 'F' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`); await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000); await h.booted();
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`); await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 120000);
    const set = "G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); { const f = G.Run.field; G.Run.field = (a) => (a === 6 ? 'fightpit' : f(a)); } G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1"; await h.eval(set); await g.eval(set);
    await h.until('G.Coop.players.size === 2', 60000); await h.eval('G.Coop.begin(); 1'); await h.running(null, 120000); await g.running(null, 120000);
    const god = "G.game.debug = true; G.game.dev = { god: true, speed: 1 }; G.game.state = 'playing'; 1"; await h.eval(god); await g.eval(god);
    await h.eval("G.game.area = 5; G.game.transitioning = false; G.Coop.go(6, 'combat'); 1"); await h.until("G.game.area === 6 && G.world && G.world.fp && !G.game.transitioning", 120000); await g.until("G.game.area === 6 && G.world && G.world.fp && !G.game.transitioning", 120000);
    await h.eval(god); await g.eval(god); await sleep(3500);
    const pos = 'return G.world.fp.discs.map((q) => [q.x, q.z]);'; await g.eval('G.world.fp.m.t = (G.world.fp.m.t + 3.1) % G.world.fp.m.period; 1'); await sleep(3200);
    let worst = 0, n = 0; for (let i = 0; i < 14; i++) { const [a, b] = await Promise.all([J(h, pos), J(g, pos)]); n = Math.min(a.length, b.length); a.forEach((m, k) => { worst = Math.max(worst, b[k] ? Math.hypot(m[0] - b[k][0], m[1] - b[k][1]) : 99); }); await sleep(500); }
    check(n > 2, `the same ${n} blades on both pages`); check(worst < 2.2, `each at the same place on both (the farthest apart ${worst.toFixed(2)} m, 6.5 m a second, two pages asked at one moment)`);
    for (const p of [h, g]) await p.eval("window.__cut = 0; { const f = G.combat.damagePlayer; G.combat.damagePlayer = function (a, i) { if (i && i.cause === '回る刃') window.__cut++; return f.apply(this, arguments); }; } 1");
    await g.eval("{ const S = G.world.fp, q = S.discs[0], a = G.Fightpit.at(q.p, q.i, S.m.t + 1.2); G.player.pos.set(a[0], 0.01, a[1]); G.player.vel.set(0, 0, 0); } 1"); await sleep(3000);
    const c = [await J(h, 'return window.__cut;'), await J(g, 'const w = G.world, P = G.player; w.pp = true; const ok = w.boxFree(P.pos.x - P.hw + 0.05, P.pos.y + 0.1, P.pos.z - P.hw + 0.05, P.pos.x + P.hw - 0.05, P.pos.y + 1.6, P.pos.z + P.hw - 0.05); w.pp = false; return [window.__cut, ok];')];
    check(c[0] === 0 && c[1][0] === 1 && c[1][1], `a guest on the groove is cut once, on his own page (${JSON.stringify(c)})`);
    check(!h.errs.length && !g.errs.length, 'no page error ' + h.errs.concat(g.errs).slice(0, 3).join(' | '));
    // ---- taken up again
    const s = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`); await s.until("window.G && G.game && G.game.state === 'title'", 120000); await s.booted(); await s.eval(set); await s.eval("G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); await s.until('!!G.game.run && !!G.world', 60000); await s.running(null, 120000);
    await s.eval(god); await s.eval("G.game.slot = G.game.slot || 1; G.game.transitioning = false; G.game.enterArea(6, 'combat'); 1"); await s.until('G.game.area === 6 && G.world.fp && !G.game.transitioning', 90000); await sleep(2500);
    const was = await J(s, "const m = { x0: G.world.fp.paths[0].L }; G.player.pos.set(45, 0.01, G.world.D - 12); G.MidSave.tick(); return { c: G.world.colliders.length, lay: G.world.layout, n: G.world.movers.length, x: m.x0, slot: G.game.slot };");
    await s.eval(`G.game.state = 'title'; G.game.continueRun(${was.slot}); 1`); await sleep(1500); await s.until('G.game.area === 6 && G.world && G.world.fp && !G.game.transitioning && G.game.run', 90000); await sleep(3000);
    const now = await J(s, "const m = { x0: G.world.fp.paths[0].L }, P = G.player, w = G.world; w.pp = true; const ok = w.boxFree(P.pos.x - P.hw + 0.05, P.pos.y + 0.1, P.pos.z - P.hw + 0.05, P.pos.x + P.hw - 0.05, P.pos.y + 1.6, P.pos.z + P.hw - 0.05); w.pp = false; return { lay: w.layout, n: w.movers.length, x: m.x0, ok, at: P.pos.toArray() };");
    check(now.lay === was.lay && now.n === was.n && Math.abs(now.x - was.x) < 1e-3 && now.ok, `taken up again: the same fighting pit (${JSON.stringify([was, now])})`);
    check(!s.errs.length, 'no page error (alone) ' + s.errs.slice(0, 3).join(' | '));
  } catch (e) { check(false, 'threw ' + String(e.stack || e).slice(0, 500)); } finally { if (ch.close) await ch.close(); else if (ch.kill) await ch.kill(); srv.close(); }
  console.log(fails.length ? `FIGHTPIT SYNC FAILED (${fails.length})` : 'FIGHTPIT SYNC PASSED'); process.exit(fails.length ? 1 : 0);
})();
