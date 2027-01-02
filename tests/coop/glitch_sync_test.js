'use strict';
// The broken world on two screens, and in a game taken up again (js/field_glitch.js):
//   - both pages stand in the same area: its floors, its boxes, its breakables, and its plates at the same places;
//   - a guest whose clock of them was put wrong has them where the host has them again within a few seconds;
//   - on either page one who stands on a plate falls as it goes, and both pages have the same plates there;
//   - a run left there and taken up again has the same floors, the player in nothing.
//   node tests/coop/glitch_sync_test.js      (COOP_PORT: another port)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = +process.env.COOP_PORT || 10290;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, x) => JSON.parse(await p.eval(`JSON.stringify((() => { ${x} })())`));
  try {
    const q = '&local=1&lat=40&jit=20', room = 'L' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`); await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000); await h.booted();
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`); await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 120000);
    const set = "G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); { const f = G.Run.field; G.Run.field = (a) => (a === 6 ? 'glitch' : f(a)); } G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1"; await h.eval(set); await g.eval(set);
    await h.until('G.Coop.players.size === 2', 60000); await h.eval('G.Coop.begin(); 1'); await h.running(null, 120000); await g.running(null, 120000);
    const god = "G.game.debug = true; G.game.dev = { god: true, speed: 1 }; G.game.state = 'playing'; 1"; await h.eval(god); await g.eval(god);
    await h.eval("G.game.area = 5; G.game.transitioning = false; G.Coop.go(6, 'combat'); 1"); await h.until("G.game.area === 6 && G.world && G.world.glPlan && !G.game.transitioning", 120000); await g.until("G.game.area === 6 && G.world && G.world.glPlan && !G.game.transitioning", 120000);
    await h.eval(god); await g.eval(god); await sleep(3500);
    const look = "const w = G.world, r = (v) => +v.toFixed(3); let n = 0; for (const c of w.colliders) if (!c.dead && !c.brk && !c.follow) n += c.x0 * 1.3 + c.y1 * 2.7 + c.z1 * 0.7; return { lay: w.layout, side: w.glPlan.side, ways: w.movers.map((m) => [r(m.x0), r(m.y), r(m.z0), r(m.dx), r(m.dy), r(m.period)]), boxes: r(n), brk: w.breakables ? w.breakables.length : 0, chests: w.interactables.filter((q) => q.type === 'chest').length };";
    const a = await J(h, look), b = await J(g, look); check(JSON.stringify(a) === JSON.stringify(b) && a.ways.length > 2, `the same floors and plates on both (${JSON.stringify(a).slice(0, 260)} / ${JSON.stringify(b).slice(0, 260)})`);
    // the clock: put wrong on the guest's side, it is the host's again
    const T = 'return { t: G.world.movers.map((m) => m.t), now: Date.now() };', gap = async () => { const [x, y] = await Promise.all([J(h, T), J(g, T)]); return Math.max(...x.t.map((v, i) => Math.abs(v - y.t[i] + (y.now - x.now) / 1000))); };
    await g.eval('G.world.movers.forEach((m) => { m.t += 5; }); 1'); const d0 = await gap(); await sleep(6000); const d1 = await gap(); check(d0 > 3 && d1 < 0.7, `the plates are where the host has them (${d0.toFixed(2)} s off, then ${d1.toFixed(2)})`);
    // the same plates there and gone on both, through a whole round; who stands on one falls at the same time
    const fall = "window.__r = null; (() => { const C = G.Glitch.CLOCK, m = G.world.movers[0], P = G.player, c = m.col; let st = 0, n = 0; const iv = setInterval(() => { const p = C.phase(m.t); if (st === 0 && p > 2 && p < 4) { P.pos.set((c.x0 + c.x1) / 2, c.y1 + 0.05, (c.z0 + c.z1) / 2); P.vel.set(0, 0, 0); st = 1; } else if (st === 1) { n++; if (P.pos.y < c.y1 - 0.5) { st = 2; window.__r = { at: p, n }; clearInterval(iv); } } }, 20); })(); 1";
    await h.eval(fall); await g.eval(fall); await h.until('window.__r', 60000); await g.until('window.__r', 60000); const fh = await J(h, 'return window.__r;'), fg = await J(g, 'return window.__r;');
    for (const [n, f] of [['host', fh], ['guest', fg]]) check(f.at > 7.4 && f.at < 8.6, `the ${n} falls as the plate goes (${JSON.stringify(f)})`);
    { let bad = 0, n = 0; for (let k = 0; k < 24; k++) { const q = 'return G.world.movers.map((m) => [m.col.alive, G.Glitch.CLOCK.phase(m.t)]);', [x, y] = await Promise.all([J(h, q), J(g, q)]); x.forEach((v, i) => { n++; const e = Math.min(Math.abs(v[1] - 7.5), v[1], 12 - v[1]); if (v[0] !== y[i][0] && e > 0.7) bad++; }); await sleep(500); } check(!bad, `the plates are there on both or on neither (${bad} of ${n})`); }
    check(!h.errs.length && !g.errs.length, 'no page error ' + h.errs.concat(g.errs).slice(0, 3).join(' | '));
    // ---- taken up again
    const s = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`); await s.until("window.G && G.game && G.game.state === 'title'", 120000); await s.booted(); await s.eval(set); await s.eval("G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); await s.until('!!G.game.run && !!G.world', 60000); await s.running(null, 120000);
    await s.eval(god); await s.eval("G.game.slot = G.game.slot || 1; G.game.transitioning = false; G.game.enterArea(6, 'combat'); 1"); await s.until('G.game.area === 6 && G.world.glPlan && !G.game.transitioning', 90000); await sleep(2500);
    const was = await J(s, look), slot = await J(s, 'G.MidSave.tick(); return G.game.slot;');
    await s.eval(`G.game.state = 'title'; G.game.continueRun(${slot}); 1`); await sleep(1500); await s.until('G.game.area === 6 && G.world && G.world.glPlan && !G.game.transitioning && G.game.run', 90000); await sleep(3000);
    const now = await J(s, look), at = await J(s, "const P = G.player, w = G.world; w.pp = true; const ok = w.boxFree(P.pos.x - P.hw + 0.05, P.pos.y + 0.1, P.pos.z - P.hw + 0.05, P.pos.x + P.hw - 0.05, P.pos.y + 1.6, P.pos.z + P.hw - 0.05); w.pp = false; return { ok, at: P.pos.toArray() };");
    const key = (q) => JSON.stringify([q.lay, q.side, q.ways, q.boxes]); check(key(now) === key(was) && at.ok, `taken up again: the same floors and plates (${JSON.stringify(at)} ${key(was).slice(0, 160)} / ${key(now).slice(0, 160)})`);
    check(!s.errs.length, 'no page error (alone) ' + s.errs.slice(0, 3).join(' | '));
  } catch (e) { check(false, 'threw ' + String(e.stack || e).slice(0, 500)); } finally { if (ch.close) await ch.close(); else if (ch.kill) await ch.kill(); srv.close(); }
  console.log(fails.length ? `GLITCH SYNC FAILED (${fails.length})` : 'GLITCH SYNC PASSED'); process.exit(fails.length ? 1 : 0);
})();
