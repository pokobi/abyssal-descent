'use strict';
// Getting a teammate up is the host's word (js/coop/team.js K.handlers.rv): a guest's 'rv' takes only when the one sending it stands,
// the one it is for is down, and the two are near (2.8 m where it is done, 4 m on the host for the lag). Its progress ('rvp') only
// when the one sending it stands and the other is down.
//   COOP_PORT=9910 node tests/coop/revive_check_test.js     (the page on 9910, the browser's port 9911)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9910;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  let h = null, g = null;
  try {
    const q = '&local=1&lat=30&jit=10', room = 'V' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const url = (n, host) => `http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}&name=${n}${q}`;
    h = await ch.page(url('Host', true));
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    g = await ch.page(url('Guest'));
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const off = 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); 1';
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    for (const pg of [h, g]) await pg.eval("G.game.dev = { god: true, speed: 1 }; G.enemies.clear(); G.ui.clearScreen(); G.game.state = 'playing'; 1");
    await sleep(1500);
    // the host down (no lantern: it stays down while the guest stands)
    await h.eval("G.game.dev = { god: false, speed: 1 }; G.player.revives = 0; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1");
    await h.until('G.player.dead === true', 5000);
    await g.until('G.Coop.players.get(0).dead === true', 5000);
    const hp = await h.eval('JSON.stringify([G.player.pos.x, G.player.pos.y, G.player.pos.z])');
    const put = async (dx) => { await g.eval(`(() => { const p = ${hp}; G.player.pos.set(p[0] + ${dx}, p[1], p[2]); G.player.vel.set(0, 0, 0); })(); 1`); await sleep(900); };
    const rv = "G.Coop.send({ t: 'rv', to: 0, n: 'Guest' }); 1";
    // far
    await put(14);
    const far = await h.eval('G.Coop.players.get(1).to.distanceTo(G.player.pos)');
    await g.eval(rv); await sleep(800);
    check(await h.eval('G.player.dead') === true, `a guest ${far.toFixed(1)} m away says it got the host up: the host stays down`);
    await g.eval("G.Coop.send({ t: 'rvp', to: 0, n: 'Guest', k: 0.5 }); 1"); await sleep(600);
    // the guest down too, beside the host
    await put(1.2);
    await g.eval("G.game.dev = { god: false, speed: 1 }; G.player.revives = 0; G.player.invulnT = 0; G.player.stats.dodge = 0; G.player.os = 0; G.player.hp = 1; G.player.revives = 3; G.combat.damagePlayer(99999, { src: 'melee', fixed: true }); 1");
    await sleep(300);
    const gd = await g.eval('G.player.dead');
    if (gd) {
      await h.until('G.Coop.players.get(1).dead === true', 5000).catch(() => {});
      await g.eval(rv); await sleep(800);
      check(await h.eval('G.player.dead') === true, 'a guest that is down itself, beside the host: the host stays down');
      await g.eval("G.Coop.lantern(true); 1"); await sleep(400);
    }
    await g.eval("G.game.dev = { god: true, speed: 1 }; G.ui.clearScreen(); G.game.state = 'playing'; 1");
    await g.until('G.player.dead === false', 5000);
    await put(1.5);
    await h.until('G.Coop.players.get(1).dead === false', 5000);
    const near = await h.eval('G.Coop.players.get(1).to.distanceTo(G.player.pos)');
    await g.eval(rv); await sleep(800);
    check(await h.eval('G.player.dead') === false, `a guest standing ${near.toFixed(1)} m away gets the host up`);
    const errs = h.errs.concat(g.errs);
    check(!errs.length, 'no errors ' + errs.slice(0, 3).join(' | ').slice(0, 500));
  } finally { if (h) await h.close(); if (g) await g.close(); ch.close(); srv.close(); }
  console.log(fails.length ? `\nREVIVE CHECK TEST FAILED (${fails.length})` : '\nREVIVE CHECK TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
