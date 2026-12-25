'use strict';
// A page in a fight against the machine (js/coop/vsbot.js) whose clock is turned by hand, as fast as the computer goes: a frame is a sixtieth of a
// second however long it took; and two players in a fight of their own (two). For vsall_test.js and vsroom_test.js.  Sound off, nothing drawn.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9941;
const CLOCK = `(() => {
  const raf0 = window.requestAnimationFrame.bind(window), pn0 = performance.now.bind(performance), st0 = window.setTimeout.bind(window), ct0 = window.clearTimeout.bind(window);
  const VC = window.__vc = { on: false, t: 0, off: 0, q: [], tm: new Map(), id: 1e8 };
  window.requestAnimationFrame = (cb) => (VC.on ? VC.q.push(cb) : raf0((t) => { if (VC.on) VC.q.push(cb); else cb(t + VC.off); }));
  performance.now = () => (VC.on ? VC.t : pn0() + VC.off);
  window.setTimeout = (f, ms, ...a) => { if (!VC.on) return st0(f, ms, ...a); const id = ++VC.id; VC.tm.set(id, { at: VC.t + (+ms || 0), f, a }); return id; };
  window.clearTimeout = (id) => { if (VC.tm.has(id)) VC.tm.delete(id); else ct0(id); };
  VC.start = () => { if (!VC.on) { VC.t = pn0() + VC.off; VC.on = true; } };
  // the page's own clock again, on from where the hand left it; what waits for a frame or a time gets it
  VC.stop = () => { if (!VC.on) return; VC.off = VC.t - pn0(); VC.on = false; const L = VC.q, M = [...VC.tm.values()]; VC.q = []; VC.tm.clear(); for (const f of L) window.requestAnimationFrame(f); for (const q of M) st0(q.f, Math.max(0, q.at - VC.t), ...q.a); };
  VC.random = (seed) => { let a = seed >>> 0; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  VC.step = (n) => { for (let i = 0; i < n; i++) { VC.t += 1000 / 60; for (const [id, q] of [...VC.tm]) if (q.at <= VC.t) { VC.tm.delete(id); try { q.f(...q.a); } catch (e) { console.error(e); } } const L = VC.q; VC.q = []; for (const f of L) f(VC.t); } };
})();`;
exports.sleep = sleep; exports.ROOT = ROOT;
exports.begin = async () => { const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000); return { srv, ch, end() { ch.close(); srv.close(); } }; };
exports.open = async (H) => {
  const p = await H.ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`, CLOCK);
  await p.until("window.G && G.game && G.game.state === 'title'", 120000); await p.booted();
  await p.eval(`G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.save.data.settings.askTutorial = false;
    { const st = document.createElement('style'); st.textContent = '#coop-back{display:none!important}'; document.head.appendChild(st); } Object.defineProperty(G.input, 'locked', { get: () => true, set: () => {}, configurable: true }); 1`);
  p.J = async (e) => JSON.parse((await p.eval(`JSON.stringify(${e})`)) || 'null');
  // begun, and the first bout under way (the clock is the page's own till then)
  p.bout = async (o) => {
    o = Object.assign({ ai: 'still', w: 'rifle', ar: 'none', n: 1, at: 'hall' }, o || {});
    await p.eval(`G.Dev.enable(); for (const [k, v] of Object.entries(${JSON.stringify(o)})) G.Dev.versus.set(k, v); G.Dev.versus.start(['normal', '0']); 1`);
    await p.until("G.Coop.VS && G.Coop.VS.S.ph === 'fight' && !!G.Coop.VS.rival()", 90000);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; __vc.start(); 1");
    await p.until('__vc.q.length > 0', 20000); // (the game's own loop is in the hand's keeping: turned before that, nothing would go on)
  };
  return p;
};
// a host and a guest, their run won and the first bout of their fight under way, by the page's own clock. Kept in play (there is no pointer to be had)
exports.two = async (H) => {
  const q = `&local=1&lat=${process.env.COOP_LAT || 40}&jit=${process.env.COOP_JIT || 20}`, room = 'V' + Math.random().toString(36).slice(2, 6).toUpperCase(), at = `http://127.0.0.1:${PORT}/coop.html?room=${room}`;
  const h = await H.ch.page(at + '&host=1&name=Host' + q); await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
  const g = await H.ch.page(at + '&name=Guest' + q); await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 180000);
  await h.eval('G.Coop.begin(); 1'); await g.until('G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 120000);
  for (const p of [h, g]) {
    await p.running();
    await p.eval(`G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null;
      { const st = document.createElement('style'); st.textContent = '#coop-back{display:none!important}'; document.head.appendChild(st);
        const P = G.player, u0 = P.update; P.update = function () { const GM = G.game; if (GM.bout && G.Coop.boutOn() && G.Coop.VS.S.ph !== 'rest' && (GM.state === 'resuming' || GM.state === 'paused' || document.querySelector('#screens .screen'))) { G.ui.clearScreen(); GM.state = 'playing'; } return u0.apply(this, arguments); }; }
      G.bosses.forArea = () => 'madman'; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
  }
  await h.eval('G.game.area = 4; G.game.transitioning = false; 1'); await g.eval('G.Coop.fpOk = undefined; 1'); await h.eval("G.Coop.go(5, 'boss'); 1");
  await g.until('G.game.stage === "boss" && G.Coop.fpOk !== undefined', 120000); for (const p of [h, g]) await p.running(); await sleep(600);
  for (const p of [h, g]) await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.bosses.clear(); G.enemies.clear(); G.game.areaCleared = true; 1");
  await h.eval('G.game.victory(); 1');
  for (const p of [h, g]) { await p.until("!!document.getElementById('v-duel')", 20000); await p.eval("document.getElementById('v-duel').click(); 1"); }
  for (const p of [h, g]) await p.until("G.Coop.VS.S.ph === 'fight' && !!G.Coop.VS.rival()", 30000);
  return [h, g];
};
