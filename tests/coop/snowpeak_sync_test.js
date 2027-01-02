'use strict';
// The blizzard peak on two screens, and in a game taken up again (js/field_snowpeak.js):
//   - both pages stand in the same area: its shelves, its boxes, its bridges, its breakables, and the wind the same way and as strong;
//   - a guest who jumps is carried by it as the host is, and one who stands is not moved;
//   - a run left there and taken up again has the same mountain and the same wind, the player in nothing.
//   node tests/coop/snowpeak_sync_test.js      (COOP_PORT: another port)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = +process.env.COOP_PORT || 10261;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, x) => JSON.parse(await p.eval(`JSON.stringify((() => { ${x} })())`));
  try {
    const q = '&local=1&lat=40&jit=20', room = 'L' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`); await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000); await h.booted();
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`); await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 120000);
    const set = "G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); { const f = G.Run.field; G.Run.field = (a) => (a === 6 ? 'snowpeak' : f(a)); } G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1"; await h.eval(set); await g.eval(set);
    await h.until('G.Coop.players.size === 2', 60000); await h.eval('G.Coop.begin(); 1'); await h.running(null, 120000); await g.running(null, 120000);
    const god = "G.game.debug = true; G.game.dev = { god: true, speed: 1 }; G.game.state = 'playing'; 1"; await h.eval(god); await g.eval(god);
    await h.eval("G.game.area = 5; G.game.transitioning = false; G.Coop.go(6, 'combat'); 1"); await h.until("G.game.area === 6 && G.world && G.world.spPlan && !G.game.transitioning", 120000); await g.until("G.game.area === 6 && G.world && G.world.spPlan && !G.game.transitioning", 120000);
    await h.eval(god); await g.eval(god); await sleep(3500);
    const look = "const w = G.world, r = (v) => +v.toFixed(3); let n = 0; for (const c of w.colliders) if (!c.dead && !c.brk) n += c.x0 * 1.3 + c.y1 * 2.7 + c.z1 * 0.7; return { lay: w.layout, wind: [r(w.wind.x), r(w.wind.z), w.wind.k], br: w.spPlan.bridges.map((b) => [b.ax, r(b.u0), r(b.u1), r(b.c), r(b.h0), r(b.h1)]), boxes: r(n), brk: w.breakables ? w.breakables.length : 0, chests: w.interactables.filter((q) => q.type === 'chest').length };";
    const a = await J(h, look), b = await J(g, look); check(JSON.stringify(a) === JSON.stringify(b) && a.wind[2] > 0 && a.br.length > 0, `the same mountain and wind on both (${JSON.stringify(a).slice(0, 220)} / ${JSON.stringify(b).slice(0, 220)})`);
    // off the ground for a moment with no key held, then on it
    const fly = "window.__r = null; (() => { const P = G.player, W = G.world.wind, s = G.world.spawn; P.pos.set(s.x, (s.y || 0) + 7, s.z); P.vel.set(0, 0, 0); P.grounded = false; const a = P.pos.clone(); let land = null, feet = null, t0 = performance.now(); const iv = setInterval(() => { if (P.grounded && P.pos.y < a.y - 1 && !land) { land = P.pos.clone(); t0 = performance.now(); } else if (land && !feet && performance.now() - t0 > 500) { feet = P.pos.clone(); } else if (feet && performance.now() - t0 > 3500) { clearInterval(iv); window.__r = { along: (land.x - a.x) * W.x + (land.z - a.z) * W.z, aside: Math.abs((land.x - a.x) * W.z - (land.z - a.z) * W.x), slid: Math.hypot(feet.x - land.x, feet.z - land.z), stand: Math.hypot(P.pos.x - feet.x, P.pos.z - feet.z) }; } }, 15); })(); 1";
    await h.eval(fly); await g.eval(fly); await h.until('window.__r', 30000); await g.until('window.__r', 30000); const fh = await J(h, 'return window.__r;'), fg = await J(g, 'return window.__r;');
    for (const [n, f] of [['host', fh], ['guest', fg]]) check(f.along > 0.1 && f.along < 2.5 && f.aside < 0.25 && f.stand < 0.02 && f.slid < 0.3, `the ${n} is carried down the wind in the air and not on its feet (${JSON.stringify(f)})`);
    check(!h.errs.length && !g.errs.length, 'no page error ' + h.errs.concat(g.errs).slice(0, 3).join(' | '));
    // ---- taken up again
    const s = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`); await s.until("window.G && G.game && G.game.state === 'title'", 120000); await s.booted(); await s.eval(set); await s.eval("G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); await s.until('!!G.game.run && !!G.world', 60000); await s.running(null, 120000);
    await s.eval(god); await s.eval("G.game.slot = G.game.slot || 1; G.game.transitioning = false; G.game.enterArea(6, 'combat'); 1"); await s.until('G.game.area === 6 && G.world.spPlan && !G.game.transitioning', 90000); await sleep(2500);
    const was = await J(s, look), slot = await J(s, 'const b = G.world.spPlan.bridges[0]; G.MidSave.tick(); return G.game.slot;');
    await s.eval(`G.game.state = 'title'; G.game.continueRun(${slot}); 1`); await sleep(1500); await s.until('G.game.area === 6 && G.world && G.world.spPlan && !G.game.transitioning && G.game.run', 90000); await sleep(3000);
    const now = await J(s, look), at = await J(s, "const P = G.player, w = G.world; w.pp = true; const ok = w.boxFree(P.pos.x - P.hw + 0.05, P.pos.y + 0.1, P.pos.z - P.hw + 0.05, P.pos.x + P.hw - 0.05, P.pos.y + 1.6, P.pos.z + P.hw - 0.05); w.pp = false; return { ok, at: P.pos.toArray() };");
    const key = (q) => JSON.stringify([q.lay, q.wind, q.br, q.boxes]); check(key(now) === key(was) && at.ok, `taken up again: the same mountain and wind (${JSON.stringify(at)} ${key(was).slice(0, 160)} / ${key(now).slice(0, 160)})`);
    check(!s.errs.length, 'no page error (alone) ' + s.errs.slice(0, 3).join(' | '));
  } catch (e) { check(false, 'threw ' + String(e.stack || e).slice(0, 500)); } finally { if (ch.close) await ch.close(); else if (ch.kill) await ch.kill(); srv.close(); }
  console.log(fails.length ? `SNOWPEAK SYNC FAILED (${fails.length})` : 'SNOWPEAK SYNC PASSED'); process.exit(fails.length ? 1 : 0);
})();
