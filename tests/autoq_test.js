'use strict';
// The graphics step picked for the machine on a first visit (autoq.js).
// Seen here: the graphics-card name table (strong names high without measuring, the rest measured); the choice from a measured time
// (CFG, cost); a first visit only (no save -> settings.autoQ { st: 'wait' }, a save from before -> 0 and nothing happens); a weak card
// measured slow is put down at the next area's fade, with one notice; the one look again raises it when there is room, with one notice,
// and nothing changes after that; a strong name changes nothing and tells nothing; a hand on the settings screen ends it all.
// The machine here is strong (an RTX 3060 Ti): a weak card is played by a name put in its place (AutoQ.debug.name) and a factor on
// the measured time (AutoQ.debug.k).
// Run: COOP_PORT=9966 node tests/autoq_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9966;
const HOOK = "window.__errs = []; window.addEventListener('error', (e) => { window.__errs.push(String((e && e.message) || e)); });";
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page('about:blank');
    await p.send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK });
    await p.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?pc=1` });
    await p.until("window.G && G.game && G.game.state === 'title'", 120000);
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); 1");
    await p.booted(180000); await sleep(800);
    const J = async (expr) => JSON.parse(await p.eval(expr));

    // 1. the name table
    const names = {
      'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Ti (0x00002486) Direct3D11 vs_5_0 ps_5_0, D3D11)': 'high',
      'ANGLE (NVIDIA, NVIDIA GeForce RTX 2050 Direct3D11 vs_5_0 ps_5_0, D3D11)': 'weak',
      'ANGLE (NVIDIA, NVIDIA RTX A2000 Laptop GPU Direct3D11 vs_5_0 ps_5_0, D3D11)': 'high',
      'ANGLE (NVIDIA, NVIDIA RTX A500 Laptop GPU Direct3D11 vs_5_0 ps_5_0, D3D11)': 'weak',
      'ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 6GB Direct3D11 vs_5_0 ps_5_0, D3D11)': 'high',
      'ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)': 'weak',
      'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 SUPER Direct3D11 vs_5_0 ps_5_0, D3D11)': 'high',
      'ANGLE (NVIDIA, NVIDIA GeForce GTX 970 Direct3D11 vs_5_0 ps_5_0, D3D11)': 'weak',
      'ANGLE (NVIDIA, NVIDIA GeForce MX450 Direct3D11 vs_5_0 ps_5_0, D3D11)': 'weak',
      'ANGLE (AMD, AMD Radeon RX 580 2048SP Direct3D11 vs_5_0 ps_5_0, D3D11)': 'high',
      'ANGLE (AMD, AMD Radeon RX 570 Series Direct3D11 vs_5_0 ps_5_0, D3D11)': 'weak',
      'ANGLE (AMD, AMD Radeon RX 6600M Direct3D11 vs_5_0 ps_5_0, D3D11)': 'high',
      'ANGLE (AMD, AMD Radeon RX 6500 XT Direct3D11 vs_5_0 ps_5_0, D3D11)': 'weak',
      'ANGLE (AMD, AMD Radeon RX 7900 XTX Direct3D11 vs_5_0 ps_5_0, D3D11)': 'high',
      'ANGLE (AMD, AMD Radeon RX 9070 XT Direct3D11 vs_5_0 ps_5_0, D3D11)': 'high',
      'ANGLE (AMD, Radeon RX Vega 56 Direct3D11 vs_5_0 ps_5_0, D3D11)': 'high',
      'ANGLE (AMD, AMD Radeon(TM) Vega 8 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)': 'weak',
      'ANGLE (AMD, AMD Radeon 780M Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)': 'weak',
      'ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)': 'high',
      'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)': 'high',
      'ANGLE (Intel, Intel(R) Arc(TM) A380 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)': 'weak',
      'ANGLE (Intel, Intel(R) Arc(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)': 'weak',
      'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)': 'weak',
      'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)': 'weak',
      'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)': 'soft',
      'llvmpipe (LLVM 15.0.7, 256 bits)': 'soft',
      'Apple GPU': null, '': null,
    };
    const got = await J(`JSON.stringify(${JSON.stringify(Object.keys(names))}.map((n) => G.AutoQ.verdict(n)))`);
    Object.keys(names).forEach((n, i) => check(got[i] === names[n], `name "${n.slice(0, 60)}" -> ${got[i]} (want ${names[n]})`));

    // 2. the choice from a measured time (the numbers as they are in CFG; screen density 1)
    const ch1 = await J("JSON.stringify((() => { const A = G.AutoQ, b = A.CFG.budget * A.CFG.lean; return { lo: A.choose(b * 0.9, 'high', null, 1), edge: A.choose(b * 0.999, 'high', null, 1), over: A.choose(b * 1.05, 'high', null, 1), far: A.choose(b * 30, 'high', null, 1), up: A.choose(A.CFG.budget * A.rel('low', 1) / A.rel('med', 1) * 0.8, 'low', A.CFG.raise, 1), stay: A.choose(A.CFG.budget * 0.99, 'low', A.CFG.raise, 1) }; })())");
    check(ch1.lo === 'high' && ch1.edge === 'high', `under budget x lean on high: high (${ch1.lo}, ${ch1.edge})`);
    check(ch1.over !== 'high', `just over budget x lean on high: one step down (${ch1.over})`);
    check(ch1.far === 'low', `far over: low (${ch1.far})`);
    check(ch1.up !== 'low' && ch1.stay === 'low', `the look again on low: up with room (${ch1.up}: low is cheaper per frame, A.rel), not without (${ch1.stay})`);
    const pk = await J("JSON.stringify(G.AutoQ.pick([30, 4, 5, 6, 200, 5, 4, 5, 7, 6, 5, 400]))");
    check(pk <= 5, `the value taken is one of the faster frames, the slow ones do not count (${pk})`);

    // 3. a first visit only
    const ld = await J(`JSON.stringify((() => { const k = 'abyssal_descent_save_v1', keep = localStorage.getItem(k);
      localStorage.removeItem(k); const fresh = G.save.load().settings.autoQ;
      localStorage.setItem(k, JSON.stringify({ settings: { quality: 'high', volume: 0 } })); const old = G.save.load().settings.autoQ;
      localStorage.setItem(k, keep); G.save.load(); return { fresh, old }; })())`);
    check(ld.fresh && ld.fresh.st === 'wait', `no save: marked for the choice (${JSON.stringify(ld.fresh)})`);
    check(ld.old === 0, `a save from before: not marked (${JSON.stringify(ld.old)})`);
    // (this page's own save came from the test tool: not a first visit)
    check((await J('JSON.stringify(G.save.data.settings.autoQ)')) === 0, 'the test page (a save already there): nothing to do');

    await p.eval("window.__toasts = []; { const o = G.ui.toast; G.ui.toast = function (t) { window.__toasts.push(String(t)); return o.apply(this, arguments); }; } 1");
    const toasts = () => J("JSON.stringify(window.__toasts.filter((t) => /画質を/.test(t)))");
    const st = () => J('G.AutoQ.state()');
    const nextArea = async () => { await p.eval("G.ui.clearScreen(); G.game.transitioning = false; G.game.state = 'playing'; G.enemies.clear(); G.game.enterArea(G.game.area + 1, 'combat'); 1"); await p.until("!G.game._warming && G.game.state === 'playing'", 60000); await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.enemies.clear(); G.game.objective = null; G.game.waves = null; 1"); };
    const waitSt = async (want, ms) => { try { await p.until(`JSON.parse(G.AutoQ.state()).mark && JSON.parse(G.AutoQ.state()).mark.st === '${want}'`, ms || 60000); return true; } catch (e) { return false; } };

    // 4. a strong name: high, nothing measured, nothing told
    const s0 = await J("G.AutoQ.debug.name = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Ti Direct3D11 vs_5_0 ps_5_0, D3D11)'; G.AutoQ.restart()");
    check(s0.mark.st === 'done' && s0.mark.by === 'name' && s0.quality === 'high', `strong name: high at once, by the name (${JSON.stringify(s0.mark)})`);

    // 5. a weak card measured slow: down at the next fade, told once
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.running(null, 90000); await sleep(1000);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.enemies.clear(); G.game.objective = null; G.game.waves = null; 1");
    await p.eval("G.AutoQ.debug.name = 'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)'; G.AutoQ.debug.k = 40; G.AutoQ.CFG.reviewAfter = 3; 1");
    const s1 = await J('G.AutoQ.restart()');
    check(s1.mark.st === 'wait' && s1.mark.v === 'weak', `weak name: measured (${JSON.stringify(s1.mark)})`);
    check(await waitSt('apply', 180000), `measured slow: a lower step chosen (${JSON.stringify((await st()).mark)})`);
    check((await st()).quality === 'high', 'the step is not changed in play (it waits for the fade)');
    check((await toasts()).length === 0, 'nothing told before the change');
    await nextArea();
    const s2 = await st();
    check(s2.quality === 'low' && s2.mark.st === 'rev', `at the next area: put down (${s2.quality}, ${s2.mark.st})`);
    await sleep(1500);
    const t1 = await toasts();
    check(t1.length === 1 && /「低」/.test(t1[0]), `told once (${JSON.stringify(t1)})`);

    // 6. the one look again: room now (the factor off) -> up at the next fade, told once; then nothing more
    await p.eval('G.AutoQ.debug.k = 0.2; 1');
    check(await waitSt('apply2', 180000), `the look again with room: raised (${JSON.stringify((await st()).mark)})`);
    await nextArea();
    const s3 = await st();
    check(s3.quality === 'high' && s3.mark.st === 'done', `at the next area: back up (${s3.quality}, ${s3.mark.st})`);
    await sleep(1500);
    const t2 = await toasts();
    check(t2.length === 2 && /「高」/.test(t2[1]), `told once more (${JSON.stringify(t2)})`);
    await p.eval('G.AutoQ.debug.k = 40; 1'); await sleep(8000); await nextArea(); await sleep(1500);
    const s4 = await st();
    check(s4.quality === 'high' && s4.mark.st === 'done' && (await toasts()).length === 2, `after the look again: never changed again (${s4.quality}, ${s4.mark.st})`);

    // 7. a look again with no room: stays down, the look is over
    await p.eval('G.AutoQ.debug.k = 40; 1'); await p.eval('G.AutoQ.restart(); 1');
    // (no room whatever the view is: looking at a near wall in a small window, a strong card's frame is a third of a millisecond)
    await waitSt('apply', 180000); await nextArea(); await p.eval('G.AutoQ.debug.k = 400; 1');
    const over = await waitSt('done', 180000);
    if (!over) console.log('      still ' + await p.eval("(() => { const GM = G.game, P = G.player, f = G.enemies.list.filter((e) => e.alive).map((e) => [e.def.id, Math.round(e.pos.distanceTo(P.pos))]); return JSON.stringify({ q: G.AutoQ.state(), state: GM.state, stage: GM.stage, area: GM.area, warming: !!GM._warming, moving: !!GM.transitioning, hidden: document.hidden, boss: !!(G.bosses && G.bosses.active), dead: !!P.dead, foes: f.length, near: f.sort((a, b) => a[1] - b[1]).slice(0, 4) }); })()"));
    check(over, 'the look again without room: done');
    const s5 = await st();
    check(s5.quality === 'low' && s5.mark.end === 'stay', `stays where it was (${s5.quality}, ${s5.mark.end})`);

    // 8. a hand on the settings screen: never changed again
    await p.eval('G.AutoQ.debug.k = 40; 1'); await p.eval('G.AutoQ.restart(); 1');
    await p.eval("(() => { const s = document.createElement('select'); s.id = 's-quality'; s.innerHTML = '<option value=\"med\">中</option>'; document.body.appendChild(s); G.save.data.settings.quality = 'med'; s.dispatchEvent(new Event('change', { bubbles: true })); s.remove(); return 1; })()");
    const s6 = await st();
    check(s6.mark.st === 'done' && s6.mark.end === 'hand', `set by hand: done (${JSON.stringify(s6.mark)})`);
    await sleep(8000); await nextArea();
    check((await st()).quality === 'med', 'set by hand: the setting kept');
    // (and a setting changed under it some other way: the same)
    await p.eval('G.AutoQ.restart(); 1'); await p.eval("G.save.data.settings.quality = 'low'; 1"); await p.frames(5);
    check((await st()).mark.st === 'done', 'the setting changed some other way: done');

    check(await p.eval('window.__errs.length') === 0, `no error (${await p.eval('JSON.stringify(window.__errs.slice(0, 3))')})`);
  } catch (e) { console.error(e); fails.push('crash: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK');
  process.exit(fails.length ? 1 : 0);
})();
