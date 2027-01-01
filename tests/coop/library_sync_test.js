'use strict';
// The library's moving cases on two screens, and in a game taken up again (js/field_library.js, coop/sync.js 'mv'):
//   - both pages stand in the same area with the same cases, and each case is at the same place on both, all through half a round;
//   - a guest on top of one goes with it, a guest in the opening one is shutting is moved out to the side and is never inside anything;
//   - a run left in the library and taken up again has the same cases, the player in nothing.
//   node tests/coop/library_sync_test.js      (COOP_PORT: another port)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = +process.env.COOP_PORT || 10221;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, x) => JSON.parse(await p.eval(`JSON.stringify((() => { ${x} })())`));
  try {
    const q = '&local=1&lat=40&jit=20', room = 'L' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`); await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000); await h.booted();
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`); await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 120000);
    const set = "G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); { const f = G.Run.field; G.Run.field = (a) => (a === 6 ? 'library' : f(a)); } G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1"; await h.eval(set); await g.eval(set);
    await h.until('G.Coop.players.size === 2', 60000); await h.eval('G.Coop.begin(); 1'); await h.running(null, 120000); await g.running(null, 120000);
    const god = "G.game.debug = true; G.game.dev = { god: true, speed: 1 }; G.game.state = 'playing'; 1"; await h.eval(god); await g.eval(god);
    await h.eval("G.game.area = 5; G.game.transitioning = false; G.Coop.go(6, 'combat'); 1"); await h.until("G.game.area === 6 && G.world && G.world.lib && !G.game.transitioning", 120000); await g.until("G.game.area === 6 && G.world && G.world.lib && !G.game.transitioning", 120000);
    await h.eval(god); await g.eval(god); await sleep(3500);
    const pos = 'return G.world.movers.map((m) => [m.x0, m.z0, m.ox, m.period, m.t]);'; let worst = 0, same = true, n = 0;
    for (let i = 0; i < 14; i++) { const [a, b] = await Promise.all([J(h, pos), J(g, pos)]); n = a.length; if (a.length !== b.length) same = false; else a.forEach((m, k) => { if (Math.abs(m[0] - b[k][0]) > 1e-3 || Math.abs(m[1] - b[k][1]) > 1e-3) same = false; worst = Math.max(worst, Math.abs(m[2] - b[k][2])); }); await sleep(900); }
    check(same && n > 2, `the same ${n} cases on both pages`); check(worst < 0.35, `each at the same place on both (the farthest apart ${worst.toFixed(2)} m, two pages asked at one moment)`);
    const ride = await J(g, 'const w = G.world, P = G.player, m = w.movers[0]; m.t = m.period * 0.28; P.pos.set((m.col.x0 + m.col.x1) / 2, m.y + 0.02, (m.z0 + m.z1) / 2); P.vel.set(0, 0, 0); return [P.pos.x - m.col.x0];');
    await h.eval('{ const m = G.world.movers[0]; m.t = m.period * 0.28; } 1'); await sleep(4000); const r2 = await J(g, 'const m = G.world.movers[0], P = G.player; return [P.pos.x - m.col.x0, P.pos.y - m.y, m.ox];');
    check(Math.abs(r2[0] - ride[0]) < 0.4 && Math.abs(r2[1]) < 0.3, `a guest on top goes with it (${JSON.stringify([ride, r2])})`);
    await g.eval("window.__in = 0; window.__n = 0; { const w = G.world, P = G.player, m = w.movers.find((q) => q.bay); window.__m = w.movers.indexOf(m); m.t = m.period * 0.21; P.pos.set(m.x1 + m.dx - 0.5, 0.01, (m.z0 + m.z1) / 2); P.vel.set(0, 0, 0); window.__iv = setInterval(() => { window.__n++; w.pp = true; try { if (!w.boxFree(P.pos.x - P.hw + 0.05, P.pos.y + 0.1, P.pos.z - P.hw + 0.05, P.pos.x + P.hw - 0.05, P.pos.y + P.height - 0.05, P.pos.z + P.hw - 0.05)) window.__in++; } finally { w.pp = false; } }, 50); } 1");
    await h.eval('{ const m = G.world.movers.find((q) => q.bay); m.t = m.period * 0.21; } 1'); await sleep(8500); const p2 = await J(g, 'clearInterval(window.__iv); const m = G.world.movers[window.__m]; return { in: window.__in, n: window.__n, dz: Math.abs(G.player.pos.z - (m.z0 + m.z1) / 2), ox: m.ox };');
    check(p2.n > 50 && p2.in < 3 && p2.dz > 0.9, `a guest in the opening that shuts is moved out to the side (${JSON.stringify(p2)})`);
    check(!h.errs.length && !g.errs.length, 'no page error ' + h.errs.concat(g.errs).slice(0, 3).join(' | '));
    // ---- taken up again
    const s = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`); await s.until("window.G && G.game && G.game.state === 'title'", 120000); await s.booted(); await s.eval(set); await s.eval("G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); await s.until('!!G.game.run && !!G.world', 60000); await s.running(null, 120000);
    await s.eval(god); await s.eval("G.game.slot = G.game.slot || 1; G.game.transitioning = false; G.game.enterArea(6, 'combat'); 1"); await s.until('G.game.area === 6 && G.world.lib && !G.game.transitioning', 90000); await sleep(2500);
    const was = await J(s, "const m = G.world.movers[0]; G.player.pos.set((m.x0 + m.x1) / 2, 0.01, m.z1 + 1.4); G.MidSave.tick(); return { c: G.world.colliders.length, lay: G.world.layout, n: G.world.movers.length, x: m.x0, slot: G.game.slot };");
    await s.eval(`G.game.state = 'title'; G.game.continueRun(${was.slot}); 1`); await sleep(1500); await s.until('G.game.area === 6 && G.world && G.world.lib && !G.game.transitioning && G.game.run', 90000); await sleep(3000);
    const now = await J(s, "const m = G.world.movers[0], P = G.player, w = G.world; w.pp = true; const ok = w.boxFree(P.pos.x - P.hw + 0.05, P.pos.y + 0.1, P.pos.z - P.hw + 0.05, P.pos.x + P.hw - 0.05, P.pos.y + 1.6, P.pos.z + P.hw - 0.05); w.pp = false; return { lay: w.layout, n: w.movers.length, x: m.x0, ok, at: P.pos.toArray() };");
    check(now.lay === was.lay && now.n === was.n && Math.abs(now.x - was.x) < 1e-3 && now.ok, `taken up again: the same library (${JSON.stringify([was, now])})`);
    check(!s.errs.length, 'no page error (alone) ' + s.errs.slice(0, 3).join(' | '));
  } catch (e) { check(false, 'threw ' + String(e.stack || e).slice(0, 500)); } finally { if (ch.close) await ch.close(); else if (ch.kill) await ch.kill(); srv.close(); }
  console.log(fails.length ? `LIBRARY SYNC FAILED (${fails.length})` : 'LIBRARY SYNC PASSED'); process.exit(fails.length ? 1 : 0);
})();
