'use strict';
// A teammate's mark and figure are one each, whatever came before: a run ended with a teammate down, back to the hall and into another
// run - no mark of one down left from the last one, no second mark or figure of the same teammate. A ping stays meanwhile.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9971;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'M' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    const h = await ch.page(url('Host', true));
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const g = await ch.page(url('Guest'));
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    const mute = 'G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); 1';
    for (const p of [h, g]) { await p.eval(off); await p.eval(mute); }
    const play = "G.game.rewardPending = null; if (G.game.state !== 'playing') { G.ui.clearScreen(); G.game.state = 'playing'; } 1";
    // what the host's page shows of the guest: its marks (pings apart), the down ones, and the figures of teammates in the scene
    const look = `JSON.stringify((() => { const all = [...document.querySelectorAll('#coop-marks > .cm')];
      const rps = [...G.Coop.players.values()].filter((p) => p.id !== G.Coop.id), mine = new Set(rps.map((p) => p.mk).filter(Boolean));
      const figs = G.scene.children.filter((o) => o.userData && o.userData.coopBody).length;
      return { all: all.length, mine: mine.size, down: all.filter((e) => e.classList.contains('down')).length, figs, bodies: rps.filter((p) => p.body && p.body.root.parent === G.scene).length, stray: all.filter((e) => !mine.has(e)).length };
    })())`;
    // (a figure of a teammate is known by the body it was built as: marked once here so a stray one, left in the scene, is counted)
    const tag = "for (const p of G.Coop.players.values()) if (p.body) p.body.root.userData.coopBody = 1; 1";
    const begin = async () => {
      await h.eval('G.Coop.begin(); 1');
      await g.until('G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 90000);
      for (const p of [h, g]) { await p.running(null, 90000); await p.eval(off); }
      await h.eval('G.game.dev = { god: true, speed: 1 }; ' + play);
      await sleep(2500);
    };
    await begin();
    await h.eval(tag);
    const hit = "G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1";
    await g.eval('G.player.revives = 0; 1'); await sleep(600);
    await g.eval(hit);
    await h.until('[...G.Coop.players.values()].some((p) => p.id && p.dead)', 6000);
    await sleep(1500);
    let a = JSON.parse(await h.eval(look));
    check(a.down === 1 && a.mine === 1 && a.stray === 0, 'the guest down: its one mark, as one down ' + JSON.stringify(a));
    // a ping of the host's own: it stays through the marks' sweep
    await h.eval(play + "; window.dispatchEvent(new KeyboardEvent('keydown', { code: G.BIND.ping[0], key: 'q', bubbles: true })); 1");
    await sleep(80);
    await h.eval("window.dispatchEvent(new KeyboardEvent('keyup', { code: G.BIND.ping[0], key: 'q', bubbles: true })); 1");
    await sleep(300);
    const p0 = JSON.parse(await h.eval(look)).stray;
    await sleep(2300);
    const p1 = JSON.parse(await h.eval(look)).stray;
    check(p0 >= 1 && p1 === p0, `a ping stays through the sweep of the marks (${p0} -> ${p1})`);
    // everyone down: the run ends; both back to the hall
    await h.eval('G.game.dev = { god: false, speed: 1 }; G.player.revives = 0; ' + hit);
    await h.until("document.getElementById('coop-back').textContent.includes('全滅')", 12000);
    await g.until("document.getElementById('coop-back').textContent.includes('全滅')", 12000);
    for (const p of [h, g]) await p.eval("document.getElementById('coop-tohall').click(); 1");
    for (const p of [h, g]) await p.until('G.Lobby && G.Lobby.active && !G.game._warming', 60000);
    await sleep(7500); // (the ping's own time over)
    await h.eval(tag);
    a = JSON.parse(await h.eval(look));
    check(a.down === 0 && a.stray === 0 && a.mine <= 1 && a.bodies <= 1 && a.figs <= 1, 'back in the hall: no mark of one down, nothing doubled ' + JSON.stringify(a));
    // another run
    for (const p of [h, g]) await p.eval("G.Coop.rdy = true; 1");
    await begin();
    await h.eval(tag);
    await sleep(1500);
    a = JSON.parse(await h.eval(look));
    check(a.down === 0 && a.stray === 0 && a.mine === 1 && a.bodies === 1 && a.figs === 1, 'the next run: one mark, one figure, nobody down ' + JSON.stringify(a));
    check(!h.errs.length && !g.errs.length, 'no errors ' + h.errs.concat(g.errs).slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nMARKS TEST FAILED (${fails.length})` : '\nMARKS TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
