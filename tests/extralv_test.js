'use strict';
// The extra level at the difficulty stele (js/lobby_stele.js): the one picked last time is the one it offers again; clearing the highest
// level you could play for the first time moves it to the one just opened; clearing a lower one again leaves your pick alone.
//   node tests/extralv_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9883;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0;
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    const boot = async () => {
      await p.until("window.G && G.game && G.game.state === 'title'", 90000);
      await p.booted();
      await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.lobbyAsked = true; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.debug = true; G.Lobby.enter({ noAsk: true }); 1");
    };
    await boot();
    // hard and extra 1-3 cleared: extra 4 is the highest you can play
    await p.eval("(() => { const c = G.Run.rec(); c.hard = c.hard || 1; for (let k = 1; k <= 11; k++) delete c['extra' + k]; c.extra1 = c.extra2 = c.extra3 = 1; delete G.save.data.extraLv; G.save.write(); })(); 1");
    // the stele's screen, the lift set to normal: the extra level it offers (the one its arrows step into from hard)
    const open = async () => {
      await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.Lobby.setDiff({ id: 'normal', lv: 0 }); G.Lobby.open('stele'); 1");
      await p.until("!!document.querySelector('#screens .ls-xs [data-lv]')", 5000); await sleep(150);
      return p.eval("(G.Lobby.stele.rows().find((d) => d.id === 'extra') || {}).lv");
    };
    const pickAt = async (lv) => {
      await p.eval(`document.querySelector('#screens [data-lv="${lv}"]').click(); 1`); await sleep(150);
      return p.eval('JSON.stringify(G.Run.cur)').then(JSON.parse);
    };
    const clear = (lv) => p.eval(`(() => { const keep = G.Run.cur; G.Run.cur = { id: 'extra', lv: ${lv} }; const f = G.Run.markClear(); G.Run.cur = keep; G.ui.clearScreen(); return f; })()`);

    let lv = await open();
    ok(lv === 4, `nothing picked before: the highest you can play (${lv})`);
    let pk = await pickAt(2);
    ok(pk && pk.id === 'extra' && pk.lv === 2 && (await p.eval('G.save.data.extraLv')) === 2, `extra 2 picked and kept (${JSON.stringify(pk)})`);
    lv = await open();
    ok(lv === 2, `next time: the level picked last time (${lv})`);
    await clear(2);
    lv = await open();
    ok(lv === 2, `extra 2 cleared again: the pick stays (${lv})`);
    pk = await pickAt(4);
    const first = await clear(4);
    lv = await open();
    ok(first && lv === 5, `the highest level (4) cleared for the first time: the one just opened (${lv})`);
    await p.eval('G.ui.clearScreen(); 1');
    // a reload keeps it
    await p.eval('G.save.write(); location.reload(); 1').catch(() => {});
    await sleep(1500);
    await boot();
    lv = await open();
    ok(lv === 5, `after a reload: still that level (${lv})`);
    const errs = p.errs || [];
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
    // the highest of all: nightmare 5 (lv 10) cleared for the first time opens the abyss (lv 11) and offers it; the abyss cleared offers it again
    pk = await pickAt(10).catch(() => null);
    await p.eval("(() => { const c = G.Run.rec(); for (let k = 1; k <= 9; k++) c['extra' + k] = 1; G.save.write(); })(); 1");
    const f10 = await clear(10);
    lv = await open();
    ok(f10 && lv === 11 && (await p.eval("G.Run.label({ id: 'extra', lv: 11 })")) === 'アビス', `nightmare 5 cleared for the first time: the abyss (${lv})`);
    const f11 = await clear(11);
    lv = await open();
    ok(f11 && lv === 11 && (await p.eval('G.Run.maxExtra()')) === 11, `the abyss cleared: nothing past it, it stays the pick (${lv})`);
    await p.eval("(() => { const c = G.Run.rec(); for (let k = 1; k <= 11; k++) delete c['extra' + k]; delete G.save.data.extraLv; G.save.write(); })(); 1");
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? '\nEXTRA LEVEL TEST FAILED (' + fails + ')' : '\nEXTRA LEVEL TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
