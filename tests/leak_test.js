'use strict';
// An area left is an area gone: made one after another, the old ones leave nothing behind - no world still held by something, no pile of
// shapes on the GPU, the memory of the page as it was (every area of a run used to stay, some 20 MB each: levelgen.js farMat, world.js dispose).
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
    check(!p.errs.length, 'no error ' + p.errs.slice(0, 2).join(' / '));
  } catch (e) { fails.push(e.message); console.log('FAIL', e.message); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `LEAK TEST FAILED (${fails.length})` : 'LEAK TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
