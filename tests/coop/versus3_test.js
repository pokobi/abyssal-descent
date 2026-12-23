'use strict';
// A fight between players with three in the room (js/coop/versus.js): two ask for it and the third watches; from the scores the third joins in,
// and from there whoever wins stays in and whoever loses gives their place to the one waiting; the one who watches has the watched one's
// health, gun, skills and their waits in place of their own; one of them leaving lets the other two go on; the host gone, the scores come up.
//   node tests/coop/versus3_test.js      VS_OUT=folder: pictures of the one who watches (VS_PHONE=1: on a phone)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9943, OUT = process.env.VS_OUT || '';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (pg, e) => JSON.parse(await pg.eval(`JSON.stringify(${e})`));
  try {
    const q = '&local=1&lat=40&jit=20', room = 'W' + Math.random().toString(36).slice(2, 6).toUpperCase(), P = [];
    const open = async (name, host) => { const ph = name === 'Cid' && !!process.env.VS_PHONE, pg = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}${host ? '&host=1' : ''}${ph ? '&mobile=1' : ''}&name=${name}${q}`); if (ph) { await pg.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await pg.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true }); } await pg.until(host ? 'window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"' : `window.G && G.Coop && G.Coop.id === ${P.length}`, 180000); await pg.booted(); P.push(pg); return pg; };
    const a = await open('Ann', true), b = await open('Ben'), c = await open('Cid');
    const all = (e) => Promise.all(P.map((pg) => pg.eval(e)));
    await a.eval('G.Coop.begin(); 1');
    for (const pg of [b, c]) await pg.until('G.game.run && !G.game.run.lobby && G.Coop.fpOk !== undefined', 120000);
    for (const pg of P) await pg.running();
    await all(`G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); ${OUT ? '' : 'G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null;'} 1`);
    await all(`(() => { const st = document.createElement('style'); st.textContent = '#coop-back{display:none!important}'; document.head.appendChild(st); const p = G.player, pu = p.update; p.update = function (dt) { const GM = G.game; if (GM.bout && G.Coop.boutOn() && G.Coop.VS.S.ph !== 'rest' && (GM.state === 'resuming' || GM.state === 'paused')) { G.ui.clearScreen(); GM.state = 'playing'; } return pu.call(this, dt); }; return 1; })()`);
    await a.eval("G.bosses.forArea = () => 'madman'; G.game.area = 4; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1");
    for (const pg of [b, c]) await pg.eval("G.bosses.forArea = () => 'madman'; G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = 'playing'; 1");
    await a.eval("G.Coop.go(5, 'boss'); 1"); for (const pg of [b, c]) await pg.until('G.game.stage === "boss" && G.Coop.fpOk !== undefined', 120000);
    for (const pg of P) await pg.running(); await sleep(600);
    await all("G.ui.clearScreen(); G.game.state = 'playing'; G.bosses.clear(); G.enemies.clear(); G.game.areaCleared = true; 1");
    await a.eval('G.game.victory(); 1'); for (const pg of P) await pg.until("G.game.won && !!document.getElementById('v-duel')", 25000);
    const phase = (pg, ph, n, ms) => pg.until(`G.Coop.VS.S.ph === '${ph}' && G.Coop.VS.S.n === ${n}`, ms || 25000);
    const each = async (ph, n, ms) => { for (const pg of P) await phase(pg, ph, n, ms); };
    const pair = () => J(a, '[G.Coop.VS.S.a, G.Coop.VS.S.b]');
    const fell = async (i) => { await P[i].eval("G.player.invulnT = 0; G.player.hp = 1; G.combat.damagePlayer(500, { src: 'fall', cause: '落下' }); 1"); };
    const ready = async (ids) => { for (const i of ids) await P[i].eval("(document.getElementById('vs-ok') || { click() {} }).click(); 1"); };
    // the first two ask for it, the third says nothing
    for (const pg of [a, b]) await pg.eval("document.getElementById('v-duel').click(); 1");
    await each('ready', 1); await each('fight', 1);
    check(JSON.stringify(await pair()) === '[0,1]', 'the two who asked fight first');
    await sleep(700);
    const w = await J(c, '{ dead: G.player.dead, rival: !!G.Coop.VS.rival(), foes: G.enemies.list.length, hud: getComputedStyle(document.getElementById("vs-bar")).display, st: G.game.state, spec: G.Coop.specId }');
    console.log('      the third', JSON.stringify(w));
    check(w.dead && !w.rival && !w.foes && w.hud === 'block', 'the third watches: no foe of its own, the fight over its screen');
    check(await a.eval('!G.Coop.players.get(2).body || !G.Coop.players.get(2).body.root.visible'), 'and no figure of the third stands in the room');
    // (the watched one's own state, in the place of the watcher's: read off both pages)
    await a.eval("{ const s = G.player.skills.find((q) => q && !q.maxCharges); if (s) s.cd = Math.max(s.cd, 25); } 1"); await sleep(900);
    const pan = await J(c, `(() => { const q = (s) => document.querySelector(s), h = document.documentElement.classList; return { on: h.contains('watching') && !h.contains('wt-hush') && getComputedStyle(q('#watch-rim')).display === 'block', nm: q('#coop-spec b').textContent, spec: q('#coop-spec').textContent, hn: q('#hp-text .hp-cur').textContent, sk: G.ui.abEls.map((e) => (e.querySelector('.ic') || {})._v || ''), cd: G.ui.abEls.map((e) => e.querySelector('.cdt').textContent), gun: q('#weapon-name').textContent, am: q('#ammo-mag').textContent }; })()`);
    const wat = P[pan.nm === 'Ann' ? 0 : 1], has = await J(wat, `{ sk: G.player.skills.map((s) => (s ? s.def.icon : '·')), cd: G.player.skills.map((s) => (s ? s.cd : 0)), gun: G.player.meleeMode ? G.player.melee.def.name : G.player.weapon.def.name, hp: G.ui.hpN(G.player.hp), mag: G.player.meleeMode ? '⚔' : String(G.player.weapon.mag) }`);
    console.log('      the HUD', JSON.stringify(pan), JSON.stringify(has));
    check(pan.on && /観戦中/.test(pan.spec) && /Ann|Ben/.test(pan.nm) && pan.sk.join() === has.sk.join() && pan.gun.includes(has.gun) && pan.am === has.mag && +pan.hn === +has.hp, 'the watched one\'s health, gun and skills stand in one\'s own HUD, the frame round it');
    check(has.cd.every((t, i) => Math.abs((+pan.cd[i] || 0) - t) < 1.6), 'and the waits of their skills run on');
    if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await c.send('Page.bringToFront'); await c.frames(3); await sleep(400); await c.shot(path.join(OUT, process.env.VS_PHONE ? 'm30_watch.png' : '30_watch.png')); }
    await fell(1); await each('end', 1); check(await c.eval('G.Coop.VS.S.wn === 0'), 'the first bout is Ann\'s, on the third\'s screen too');
    await each('rest', 1);
    if (OUT) { await c.send('Page.bringToFront'); await c.frames(3); await sleep(400); await c.shot(path.join(OUT, process.env.VS_PHONE ? 'm31_watch_rest.png' : '31_watch_rest.png')); }
    check(await c.eval("!!document.getElementById('vs-in') && !document.getElementById('vs-ok') && !G.player.dead"), 'the third is offered a place');
    await c.eval("document.getElementById('vs-in').click(); 1"); await a.until('G.Coop.VS.S.w.includes(2)', 5000);
    let nx = await J(a, 'G.Coop.VS.S.nx'); await ready([0, 1, 2]);
    for (let n = 2; n <= 5; n++) {
      await each('fight', n, 30000); const p = await pair(), out = [0, 1, 2].find((i) => !p.includes(i));
      if (n === 2) check(JSON.stringify(p) === JSON.stringify(nx), 'the pair is the one said on the scores ' + JSON.stringify(p));
      const st = await Promise.all(P.map((pg) => J(pg, '{ dead: G.player.dead, r: G.Coop.VS.rival() ? G.Coop.VS.rival().rid : -1, foes: G.enemies.list.length }')));
      check(st[out].dead && st[out].r === -1 && !st[p[0]].dead && !st[p[1]].dead && st[p[0]].r === p[1] && st[p[1]].r === p[0] && st.every((s, i) => s.foes === (i === out ? 0 : 1)), `bout ${n}: ${p} fight, ${out} watches`);
      const win = p[1 - n % 2], side = 1 - n % 2; await fell(p[n % 2]); await each('rest', n, 15000);
      nx = await J(a, 'G.Coop.VS.S.nx'); check(nx[side] === win && nx[1 - side] === out, `${win} won and stays on that side, ${out} comes in for ${p[n % 2]}: ${nx}`); await ready([0, 1, 2]);
    }
    // one leaves in the middle of a bout: the other two go on
    await each('fight', 6, 30000); const p6 = await pair(), lone = p6.includes(2) ? 2 : 1; // (never the host here)
    await P[lone].eval("G.Coop.quit(); 1"); await a.until("G.Coop.VS.S.ph === 'end'", 12000);
    const o6 = p6.find((i) => i !== lone); check(await a.eval(`G.Coop.VS.S.wn === ${o6}`), 'one leaves the bout: it is the other\'s');
    const rest = [1, 2].find((i) => i !== lone); await phase(a, 'fight', 7, 30000); check(JSON.stringify((await pair()).sort()) === JSON.stringify([0, rest]), 'the two who are left go on');
    // the host gone: what is known of the scores is the result
    await a.eval('G.Coop.quit(); 1'); await P[rest].until("!!document.getElementById('vs-home')", 30000).catch(() => {});
    check(await P[rest].eval("!!document.getElementById('vs-home') && !G.game.bout && /Ann/.test(document.querySelector('.vs-tb').textContent)"), 'the host gone: the scores come up');
    await sleep(3000); check(await P[rest].eval("!!document.getElementById('vs-home')"), 'and stay up'); 
    await P[rest].eval("document.getElementById('vs-home').click(); 1"); await P[rest].until('G.Lobby.active', 60000).catch(() => {}); check(await P[rest].eval('G.Lobby.active'), 'and lead back to the hall');
    P.forEach((pg, i) => check(!pg.errs.length, `no errors on page ${i} ` + pg.errs.slice(0, 3).join(' | ').slice(0, 700)));
  } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nCOOP VERSUS3 TEST FAILED (${fails.length})` : '\nCOOP VERSUS3 TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
