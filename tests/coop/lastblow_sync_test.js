'use strict';
// The last foe of an area falls while two play (js/lastblow.js): the world stands for a moment on both screens, from nearly the same moment,
// whoever felled it - the host, or the guest, who hears of the clear only after the way to the host and back - and both are themselves again.
// The clear goes on as ever after it on both: the way on opens, the boon is offered. The same with the last of an elite hunt, and with a guardian's fall.
//   node tests/coop/lastblow_sync_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = +process.env.COOP_PORT || 9927;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=150&jit=40', room = 'B' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000); await h.booted();
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 120000);
    for (const p of [h, g]) await p.eval('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1');
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 90000);
    for (const p of [h, g]) { await p.running(undefined, 120000); await p.eval('G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; if (G.Coop.backEl) G.Coop.backEl.style.display = "none"; 1'); }
    // every frame for so long: the world's pace against the wall clock both pages share
    const REC = (ms) => `(async () => { const r = [], t0 = performance.now(), sb = G.sfx.lastBlow, k0 = G.game.run.kills; let at = 0; G.sfx.lastBlow = function () { at = Date.now(); return sb.apply(this, arguments); }; while (performance.now() - t0 < ${ms}) { await new Promise((q) => requestAnimationFrame(q)); r.push([Date.now(), G.game.timeScale, G.game.areaCleared ? 1 : 0]); } G.sfx.lastBlow = sb; const s = r.filter((x) => x[1] < 0.5); return JSON.stringify({ n: G.LastBlow.n, min: Math.min(...r.map((x) => x[1])), from: at, len: s.length && at ? s[s.length - 1][0] - at : 0, kills: G.game.run.kills - k0, end: r[r.length - 1][1], clear: r[r.length - 1][2] }); })()`;
    const judge = (who, n0, a, b, apart) => {
      check(a.clear && b.clear, `${who}: the area is cleared on both`);
      for (const [nm, r, i] of [['the host', a, 0], ['the guest', b, 1]]) check(r.n === n0[i] + 1 && r.min < 0.2 && r.len > 450 && r.len < 1000 && r.end > 0.99, `${who}: on ${nm}'s screen the world stands once, ${r.len} ms (${r.n - n0[i]} time(s), pace ${r.min.toFixed(2)}, then ${r.end})`);
      check(Math.abs(a.from - b.from) < apart, `${who}: from nearly the same moment (${b.from - a.from} ms apart)`);
    };
    const onward = async (who) => { for (const [nm, p] of [['the host', h], ['the guest', g]]) {
      const boon = await p.until("G.game.state === 'buff'", 8000).then(() => true, () => false), st = await p.eval("JSON.stringify([G.game.state, G.world.exits.map((x) => !!x.open), !!G.game.rewardPending, G.game.timeScale])");
      check(boon, `${who}: ${nm} is offered the boon ${st}`); check(await p.until('G.world.exits.some((x) => x.open)', 8000).then(() => true, () => false), `${who}: the way on is open for ${nm}`);
    } };
    for (const [n, who] of [[3, 'the host fells it'], [4, 'the guest fells it'], [5, 'the guest again'], [6, 'the host again'], [7, 'the guest a third time']]) {
      const own = n === 3 || n === 6;
      for (const p of [h, g]) await p.eval("G.Coop.fpOk = undefined; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; 1");
      await h.eval(`G.game.area = ${n - 1}; G.game.transitioning = false; G.Coop.go(${n}, 'combat'); 1`);
      for (const p of [h, g]) { await p.until(`G.game.area === ${n} && G.game.stage === 'combat' && !G.game.transitioning && !!G.game.objective`, 120000); await p.running(undefined, 120000); }
      await sleep(1500);
      // one foe of its last wave left, held still
      const id = await h.eval(`(async () => { const GM = G.game, O = GM.objective; O.kind = 'exterminate'; O.wave = (O.waves || (O.waves = [])).length; O.waveT = 99; O.t = 0; O.dur = 9e9; GM.enrageReset && GM.enrageReset();
        const e = GM.spawnEnemy({ def: G.ENEMY_BY_ID.skeleton_normal, near: true }); for (const x of G.enemies.list.slice()) if (x !== e && x.alive) { x.alive = false; x.remove(); x.removed = true; }
        e.stunT = 99; if (e.state === 'spawn') e.state = 'chase'; for (let i = 0; i < 40 && !e._nid; i++) await new Promise((r) => setTimeout(r, 50)); return e._nid || 0; })()`);
      await g.eval("G.game.objective.kind = 'exterminate'; 1");
      const has = await g.until(`G.enemies.list.some((e) => e._nid === ${id} && e.alive)`, 15000).then(() => true, () => false);
      check(id > 0 && has, `${who}: one foe is left, on both screens (${id})`);
      const n0 = [await h.eval('G.LastBlow.n'), await g.eval('G.LastBlow.n')];
      const rec = [h, g].map((p) => p.eval(REC(5000)).then(JSON.parse)); await sleep(300);
      await (own ? h : g).eval(`(() => { const e = G.enemies.list.find((x) => x._nid === ${id}); e.shield = 0; G.combat.damageEnemy(e, 1e6, { src: 'bullet', pos: e.centerPos() }); return 1; })()`);
      const [a, b] = await Promise.all(rec);
      judge(who, n0, a, b, 700); check((own ? a : b).kills === 1, `${who}: the kill counts for the one who felled it (the host ${a.kills}, the guest ${b.kills})`); await onward(who);
    }
    // the last of an elite hunt
    for (const p of [h, g]) await p.eval("G.Run.field = () => 'hamlet'; G.Coop.fpOk = undefined; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; 1");
    await h.eval("G.game.area = 8; G.game.transitioning = false; G.Coop.go(9, 'elite'); 1");
    for (const p of [h, g]) { await p.until("G.game.area === 9 && G.game.stage === 'elite' && !G.game.transitioning && G.bosses.all().some((b) => b && b.hu)", 120000); await p.running(undefined, 120000); }
    await sleep(2500);
    { const ne = [await h.eval('G.LastBlow.n'), await g.eval('G.LastBlow.n')], re = [h, g].map((p) => p.eval(REC(5000)).then(JSON.parse)); await sleep(300);
      await h.eval("(() => { for (const b of G.bosses.all().slice()) if (b && b.hu && !b.dead) { b.hp = 0; b.kill(); } return 1; })()");
      const [a, b] = await Promise.all(re); judge('the last of an elite hunt falls', ne, a, b, 700); await onward('the last of an elite hunt falls'); }
    // a guardian
    for (const p of [h, g]) await p.eval("G.Run.field = () => 'castle'; G.bosses.forArea = () => G.Run.fixedBoss('castle'); G.Coop.fpOk = undefined; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; 1");
    await h.eval("G.game.area = 9; G.game.transitioning = false; G.Coop.go(10, 'boss'); 1");
    for (const p of [h, g]) { await p.until("G.game.area === 10 && G.game.stage === 'boss' && !G.game.transitioning", 120000); await p.running(undefined, 120000); }
    for (const p of [h, g]) await p.eval("(() => { clearInterval(window.__pin); window.__pin = setInterval(() => { const w = G.world, P = G.player, x = w.arenaCenter.x, z = w.arenaCenter.z + 8; if (G.game.stage === 'boss' && !G.game.areaCleared) { P.pos.set(x, Math.max(0, w.floorBelow(x, 6, z)) + 0.05, z); P.vel.set(0, 0, 0); } }, 50); return 1; })()");
    for (const p of [h, g]) await p.until('!!G.bosses.active && G.game.bossEngaged', 60000);
    await sleep(1500);
    const n1 = [await h.eval('G.LastBlow.n'), await g.eval('G.LastBlow.n')], rc = [h, g].map((p) => p.eval(REC(12000)).then(JSON.parse)); await sleep(300);
    await h.eval("(() => { const BS = G.bosses, L = BS.list && BS.list.length ? BS.list.slice() : [BS.active]; for (const b of L) if (!b.dead) { b.hp = 0; b.kill(); } return 1; })()");
    { const [a, b] = await Promise.all(rc); judge('a guardian falls', n1, a, b, 900); }
    for (const p of [h, g]) await p.eval('clearInterval(window.__pin); 1');
    await onward('a guardian falls');
    check(!h.errs.length && !g.errs.length, 'no errors ' + h.errs.concat(g.errs).slice(0, 3).join(' | ').slice(0, 300));
  } catch (e) { check(false, 'the test ran: ' + (e.stack || e)); }
  if (ch.close) await ch.close(); else if (ch.kill) await ch.kill(); srv.close();
  console.log(fails.length ? `\n${fails.length} failure(s)` : '\nall fine'); process.exit(fails.length ? 1 : 0);
})();
