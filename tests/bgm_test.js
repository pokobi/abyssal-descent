'use strict';
// The music (js/bgm.js) in the page: every field names a track that is there (or silence, by design), the guardians' own by segment,
// and every track of B.TRACKS loads, plays and comes round its own end - a seamless file by itself, one that ends by its crossfade.
//   node tests/bgm_test.js [track ids]     (about a minute; nothing reaches the speakers)
const path = require('path'), fs = require('fs');
const { serve, launch } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9975;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what, more) => { console.log((ok ? 'ok   ' : 'FAIL ') + what + (ok || more === undefined ? '' : '  ' + more)); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title' && G.bgm", 90000);
    await p.eval('G.save.data.settings.askTutorial = false; G.ui.clearScreen(); G.bgm.silent = true; 1');
    await p.send('Runtime.evaluate', { expression: 'G.sfx.init(); G.sfx.resume(); G.bgm.init(); G.sfx.setVolume(0.8); 1', userGesture: true });
    for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x: 5, y: 5, button: 'left', clickCount: 1 });
    const J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    const t = await J('const B = G.bgm, f = G.Run.TIERS.flat(); return { tr: B.TRACKS, tb: B.TABLE, f, none: f.filter((x) => B.TABLE.field[x] === undefined), boss: [0, 1, 2, 3].map((seg) => B.trackOf({ st: "playing", stage: "boss", fight: true, field: "grave", seg })) };');
    const used = [...Object.values(t.tb.field), t.tb.title, t.tb.fieldOther, ...t.tb.deep, t.tb.shop, t.tb.room, ...Object.values(t.tb.boss).flat()].filter((x) => x);
    check(!t.none.length, `every field of a run has its line (${t.f.length})`, t.none.join(' '));
    check(used.every((x) => t.tr[x]), 'every name in the table is a track', used.filter((x) => !t.tr[x]).join(' '));
    check(Object.keys(t.tr).every((x) => used.includes(x)), 'no track is never played', Object.keys(t.tr).filter((x) => !used.includes(x)).join(' '));
    const gone = Object.values(t.tr).filter((x) => !fs.existsSync(path.join(ROOT, 'snd/bgm', x.f))).map((x) => x.f); check(!gone.length, 'every file is there', gone.join(' '));
    check(t.boss.every((x) => t.tr[x]) && t.boss[0] !== t.boss[1] && t.boss[0] === t.boss[2], 'the guardians in turn, segment by segment', t.boss.join(' '));
    await p.until('!!G.bgm.state().track && !G.bgm.state().want', 30000);   // (the title's own first)
    const only = process.argv.slice(2);
    for (const id of Object.keys(t.tr).filter((x) => !only.length || only.includes(x))) {
      const r = await J(`const B = G.bgm, nap = (ms) => new Promise((r) => setTimeout(r, ms)), id = ${JSON.stringify(id)}; B.force = id; const t0 = performance.now(); while (performance.now() - t0 < 12000 && (B.state().track !== id || B.state().want)) await nap(40);
        if (B.state().track !== id) return { no: 1 }; await nap(250); const len = B._seek(${t.tr[id].tail || 0} + 1); await nap(${((t.tr[id].tail || 0) + 1) * 1000 + 900}); let e = B._at(); for (let k = 0; k < 50 && !(e.t > 0.05 && e.t < 30); k++) { await nap(100); e = B._at(); } return { len, at: e.t, paused: e.paused, turns: e.turns };`);
      check(!r.no && !r.paused && r.at < 30 && r.at > 0.05 && (!t.tr[id].tail || r.turns === 1), `${id}: plays, and goes on past its end`, JSON.stringify(r));
    }
    const errs = p.errs; check(!errs.length, 'no errors', String(errs[0] || '').slice(0, 300));
  } catch (e) { check(false, 'threw: ' + ((e && e.message) || e)); } finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `BGM TEST FAILED (${fails.length})` : 'BGM TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
