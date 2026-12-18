'use strict';
// 狂宴 (js/arena2.js): the area ends at once when the second goal's kills are reached, with both boons, the foes gone and the gates open;
// one kill short of it nothing ends.
//   node tests/feast_end_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9848;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1");
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.running(null, 90000);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.dev = null; 1");
    await p.eval("G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(16, 'feast'); 1");
    await p.until("G.game.area === 16 && !!G.game.objective && G.game.objective.a2 && !!G.Arena2.cur()", 20000);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.player.godmode = true; G.game.objective.wait = 0.01; 1");
    await p.until("G.enemies.list.some((e) => e.alive && !e.custom && e.a2)", 20000).catch(() => {});
    const a = await J(p, "const O = G.game.objective; O.left = 25; O.kills = O.goal2 - 1; return { goal: O.goal, goal2: O.goal2, kills: O.kills };");
    await sleep(1200);
    const b = await J(p, "const O = G.game.objective; return { cleared: !!G.game.areaCleared, kills: O.kills, left: O.left };");
    check(a.goal2 > a.goal && !b.cleared, `one short of the second goal (${a.kills}/${a.goal2}, first ${a.goal}) the feast goes on (${b.left.toFixed(1)} s left)`);
    await p.eval("(() => { const O = G.game.objective; O.left = 25; O.kills = O.goal2; return 1; })()");
    await p.until('G.game.areaCleared', 5000).catch(() => {});
    await sleep(1500);
    const c = await J(p, "const GM = G.game, O = GM.objective, rp = GM.rewardPending; return { cleared: !!GM.areaCleared, left: O ? O.left : -1, rp: rp ? [rp.reward, rp.k] : null, foes: G.enemies.list.filter((e) => e.alive && !e.ally && !e.custom).length, sp: O && O.spoils ? O.spoils() : null };");
    check(c.cleared && c.left > 5, `at the second goal it ends at once, the clock not run out (${c.left.toFixed(1)} s left)`);
    check((c.rp && c.rp[1] === 2) || (c.sp && c.sp.k === 2), `with both boons (${JSON.stringify(c.rp)} / ${JSON.stringify(c.sp)})`);
    check(!c.foes, `and the foes gone (${c.foes})`);
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 4).join(' | ').slice(0, 1500));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nFEAST END TEST FAILED (${fails.length})` : '\nFEAST END TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
