'use strict';
// An area left is an area gone: made one after another, the old ones leave nothing behind - no world still held by something, no pile of
// shapes on the GPU, the memory of the page as it was (every area of a run used to stay, some 20 MB each: levelgen.js farMat, world.js dispose).
// Then in a run: what the hands do over and over - a drink, a grenade got ready, a blade drawn - makes nothing new each time (each hand made
// used to stay with the renderer, 170 KB: hand.js), and the elite hunt's plan is let go of with its area (hunt.js).
//   node tests/leak_test.js [fields, default grave,foundry,plant]
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9889;

(async () => {
  const fields = (process.argv[2] || 'grave,foundry,plant').split(',');
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`); await p.booted(); await sleep(500);
    await p.eval('G.sfx.setVolume(0); window.__w = []; 1');
    // (what the start leaves to be cut later, on the title - the foes' bodies, the classes' clothes: js/warmup.js W.later - all made first. Made
    // bit by bit while the areas are counted, it was a pile that grew: once each, not once an area)
    for (let k = 1; k;) k = await p.eval('(() => { const L = G.Warm.later, t = performance.now(); for (let k; (k = L.left()[0]) && performance.now() - t < 1000;) L.now(k); return L.left().length; })()');
    const now = async () => { await p.send('HeapProfiler.collectGarbage'); await sleep(300); await p.send('HeapProfiler.collectGarbage'); return JSON.parse(await p.eval('JSON.stringify({ geo: G.renderer.info.memory.geometries, tex: G.renderer.info.memory.textures, mb: Math.round(performance.memory.usedJSHeapSize / 1048576), old: __w.filter((r) => r.deref()).length })')); };
    for (const f of fields) for (const kind of ['combat', 'boss']) {
      // (the first of a kind also makes what is kept for the session: the count is from the second)
      const one = () => p.eval(`(async () => { await G.game.bootArea('${f}', '${kind}'); __w.push(new WeakRef(G.world)); return 1; })()`);
      await one(); await one(); const a = await now(); for (let i = 0; i < 3; i++) await one(); const b = await now();
      console.log(`${f} ${kind}`, JSON.stringify(a), JSON.stringify(b));
      // (a few things keep the last area they were in - a sound's place, a figure waiting for its next use: one each, never one more an area)
      check(b.old <= 4 && b.old <= a.old, `${f} ${kind}: the worlds left are gone (${b.old} held, ${a.old} before)`);
      check(b.geo - a.geo <= 12, `${f} ${kind}: no pile of shapes (${b.geo - a.geo} more after three areas)`);
      check(b.tex - a.tex <= 3, `${f} ${kind}: nor of textures (${b.tex - a.tex} more)`);
      check(b.mb - a.mb <= 12, `${f} ${kind}: nor memory (${b.mb - a.mb} MB more)`);
    }
    await p.eval('G.game.bootAreaEnd(); 1'); await sleep(600);
    // the hands, in a run
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1"); await p.until('!!G.game.run && !!G.world', 60000); await p.running(undefined, 120000);
    const enter = async (n, kind) => {
      await p.eval(`(() => { const GM = G.game; G.Run.field = () => 'grave'; GM.area = ${n - 1}; GM.transitioning = false; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.enterArea(${n}, '${kind}'); })(); 1`);
      await p.until(`G.world && G.game.area === ${n} && !G.game.transitioning && !G.game._warming`, 90000);
    };
    await enter(6, 'shop'); await sleep(1500);
    const uses = JSON.parse(await p.eval(`(async () => {
      const GM = G.game, P = G.player, IA = G.ItemAnim, GH = G.GrenHold, W = G.weapons, n = { drink: 0, throw: 0, blade: 0 }, at = [];
      const go = (s) => { for (let i = 0; i < s * 20; i++) { if (GM.state !== 'playing') { G.ui.clearScreen(); GM.state = 'playing'; } GM.step(0.05, 1); } };
      const have = G.abilities.grenHave; G.abilities.grenHave = () => 9; P.grenadeSel = 'g_frag';
      for (let r = 0; r < 9; r++) {
        if (IA.play('drink', 'flask', () => {}, () => {})) n.drink++; go(IA.durOf('flask', 'drink') + 0.2);
        GH.toggle(); if (GH.active()) n.throw++; go(0.5); GH.putAway(true); go(0.1);
        P.meleeMode = true; W.melee.equip(true); n.blade++; go(0.3); P.meleeMode = false; W.equip(true); go(0.2);
        if (r === 2 || r === 8) { await new Promise((q) => setTimeout(q, 200)); at.push(G.renderer.info.memory.geometries); }
      }
      G.abilities.grenHave = have; return JSON.stringify({ n, at });
    })()`));
    console.log('the hands', JSON.stringify(uses));
    check(uses.n.drink === 9 && uses.n.throw === 9, `the flask and the grenade were in hand each time (${uses.n.drink}, ${uses.n.throw} of 9)`);
    check(uses.at[1] - uses.at[0] <= 6, `six more rounds of drink, grenade and blade leave no pile of shapes (${uses.at[1] - uses.at[0]} more; 15 a round before)`);
    // the elite hunt's plan
    await enter(7, 'elite'); await p.until('G.Hunt.plan && G.Hunt.plan.done', 30000);
    check(await p.eval('G.Hunt.plan.w === G.world && G.Hunt.plan.list.length > 0'), 'the hunt has its plan in its own area');
    await enter(8, 'shop'); await sleep(500);
    check(await p.eval('G.Hunt.plan === null'), 'and lets go of it in the next');
    check(!p.errs.length, 'no error ' + p.errs.slice(0, 2).join(' / '));
  } catch (e) { fails.push(e.message); console.log('FAIL', e.message); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `LEAK TEST FAILED (${fails.length})` : 'LEAK TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
