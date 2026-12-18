'use strict';
// Guardians in groups in a shared game (js/multiboss.js + js/coop/host.js, client.js, bossobj.js, duel.js), a host and a guest:
// the host decides the group and the guest sees every one of it (its copies, its bars, each with the host's health); a guest's blow lands on
// the guardian it hit and no other; a duel reaches the guest with the waiting one held on the host; one falls on both and the fight goes on;
// the last falls and both clear the area once.
//   node tests/coop/multiboss_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9563;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, code) => JSON.parse(await p.eval('JSON.stringify(' + code + ')'));
  try {
    const q = `&local=1&lat=${process.env.COOP_LAT || 40}&jit=${process.env.COOP_JIT || 20}`, room = 'M' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 180000);
    const off = 'G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1';
    await h.eval(off); await g.eval(off);
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 60000);
    for (const pg of [h, g]) await pg.running();
    const rig = "G.combat.damagePlayer = function (dmg, info) { return 0; }; window.__clr = 0; { const c = G.game.onBossDefeated; G.game.onBossDefeated = function () { __clr++; return c.apply(this, arguments); }; } 1";
    await h.eval(rig); await g.eval(rig);
    const settle = async () => { await h.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1"); await g.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1"); };
    const hall = async (set) => {
      await h.eval(`G.bosses.forceSet = ${JSON.stringify(set)}; G.game.area = 4; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
      await g.eval(`G.bosses.forceSet = ${JSON.stringify(set)}; G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
      await h.eval("G.Coop.go(5, 'boss'); 1");
      await g.until('G.game.stage === "boss" && G.Coop.fpOk !== undefined', 90000);
      await sleep(600); await settle();
      await h.eval("G.player.pos.set(G.world.arenaCenter.x, 0.1, (G.world.ledgeZ || G.world.arenaD) - 6); G.player.grounded = true; 1");
      await h.until(`G.bosses.all().length === ${set.length}`, 30000);
      await g.until(`G.bosses.all().length === ${set.length}`, 60000);
      await sleep(1500); await settle();
    };

    // ---------------- three ----------------
    await hall(['lich', 'arbiter', 'foxfire']);
    const HB = "G.bosses.all().map((b) => ({ id: b.def.id, mx: Math.round(b.maxHp), hp: Math.round(b.hp), i: b.mbI, x: +b.pos.x.toFixed(0) }))";
    const hb = await J(h, HB), gb = await J(g, HB);
    console.log('      host', JSON.stringify(hb), '\n      guest', JSON.stringify(gb));
    check(gb.length === 3 && gb.map((b) => b.id).join() === hb.map((b) => b.id).join(), 'the guest has the host\'s three, in the same order');
    check(gb.every((b, i) => Math.abs(b.mx - hb[i].mx) <= 1), 'each with the host\'s health (two players counted)');
    const gbar = await J(g, "(() => { const m = document.getElementById('boss-multi'); return { n: m ? m.children.length : 0, multi: document.getElementById('bossbar').classList.contains('multi'), names: m ? [...m.querySelectorAll('.bm-nm')].map((e) => e.textContent) : [] }; })()");
    check(gbar.multi && gbar.n === 3, 'the guest shows three bars ' + JSON.stringify(gbar));
    // a guest's blow on the second lands on the second only
    const before = await J(h, HB);
    await g.eval("(() => { const b = G.bosses.all()[1], q = b.parts.find((p) => p.alive) || b.parts[0]; G.combat.damageEnemy(q, Math.round(b.maxHp * 0.1), { src: 'bullet', pos: q.centerPos() }); return 1; })()");
    await sleep(1500);
    const after = await J(h, HB);
    check(after[1].hp < before[1].hp && after[0].hp === before[0].hp && after[2].hp === before[2].hp, `the guest's blow lands on the one it hit (${before.map((b) => b.hp)} -> ${after.map((b) => b.hp)})`);
    // the host fells the first: the fight goes on for both
    await h.eval("(() => { const b = G.bosses.all()[0]; for (const q of b.parts) q.hp = 0; b.hp = 0; b.kill(); return 1; })()");
    await g.until('G.bosses.list.length === 3 && G.bosses.list[0].dead', 10000).catch(() => {});
    await sleep(4000);
    const one = { h: await J(h, '({ left: G.bosses.all().length, clr: __clr })'), g: await J(g, "({ left: G.bosses.all().filter((b) => !b.dead).length, clr: __clr, bars: document.getElementById('boss-multi').children.length })") };
    check(one.h.left === 2 && one.g.left === 2 && !one.h.clr && !one.g.clr, 'one falls on both, the fight goes on ' + JSON.stringify(one));
    await h.eval("(() => { for (const b of G.bosses.all()) { for (const q of b.parts) q.hp = 0; b.hp = 0; b.kill(); } return 1; })()");
    await h.until('G.game.areaCleared', 15000).catch(() => {});
    await g.until('G.game.areaCleared', 15000).catch(() => {});
    await sleep(1000);
    const fin = { h: await J(h, '({ c: !!G.game.areaCleared, clr: __clr })'), g: await J(g, '({ c: !!G.game.areaCleared, clr: __clr, list: G.bosses.list.length })') };
    check(fin.h.c && fin.g.c && fin.h.clr === 1 && fin.g.clr <= 1 && fin.g.list === 0, 'the last falls: both clear the area, the host\'s fight ends once ' + JSON.stringify(fin));

    // ---------------- one guardian three times: each with its place's colours on both sides (bosses.js setVariant, client.js) ----------------
    const spy = "(() => { const C = G.bosses.CLS.warden.prototype; window.__sv0 = Object.prototype.hasOwnProperty.call(C, 'setVariant') ? C.setVariant : undefined; const own = C.setVariant; C.setVariant = function (i) { this.__tv = i; if (own) return own.apply(this, arguments); }; return 1; })()";
    const unspy = "(() => { const C = G.bosses.CLS.warden.prototype; if (window.__sv0) C.setVariant = __sv0; else delete C.setVariant; return 1; })()";
    await h.eval(spy); await g.eval(spy);
    try {
      await hall(['warden', 'warden', 'warden']);
      const TV = "(() => { const m = document.getElementById('boss-multi'); return { tv: G.bosses.all().map((b) => b.mbI + ':' + b.__tv), names: m ? [...m.querySelectorAll('.bm-nm')].map((e) => e.textContent) : [] }; })()";
      const th = await J(h, TV), tg = await J(g, TV);
      console.log('      host', JSON.stringify(th), '\n      guest', JSON.stringify(tg));
      check(th.tv.join() === '0:0,1:1,2:2' && tg.tv.join() === th.tv.join(), 'the same guardian three times: each one\'s colours by its place, the same on the guest');
      check(new Set(tg.names).size === 3, 'the guest tells them apart on their bars ' + JSON.stringify(tg.names));
      await h.eval("(() => { for (const b of G.bosses.all()) { for (const q of b.parts) q.hp = 0; b.hp = 0; b.kill(); } return 1; })()");
      await h.until('G.game.areaCleared', 15000).catch(() => {});
      await g.until('G.game.areaCleared', 15000).catch(() => {});
      await sleep(800);
    } finally { await h.eval(unspy); await g.eval(unspy); }

    // ---------------- a duel in a pair ----------------
    await hall(['hollowknight', 'lich']);
    await g.eval("(() => { const b = G.bosses.all()[0], P = G.player; P.pos.set(b.pos.x, P.pos.y, b.pos.z + 5); return 1; })()");
    await sleep(1500); await settle();
    await h.eval('(() => { const b = G.bosses.all()[0]; b.hp = b.maxHp * 0.69; return 1; })()');
    await h.until('!!G.Duel.cur', 8000).catch(() => {});
    await g.until('!!G.Duel.cur', 8000).catch(() => {});
    await sleep(2500);
    const dh = await J(h, "(() => { const D = G.Duel.cur, [a, b] = G.bosses.all(); return { on: !!D, b0: D && D.b === a, held: !!b._held, out: D ? Math.hypot(b.pos.x - D.c.x, b.pos.z - D.c.z) > D.R : false }; })()");
    const dg = await J(g, "(() => { const D = G.Duel.cur, [a, b] = G.bosses.all(); return { on: !!D, b0: D && D.b === a, out: D ? Math.hypot(b.pos.x - D.c.x, b.pos.z - D.c.z) > D.R : false, gauge: !!document.querySelector('#boss-multi .bm-duel.on') }; })()");
    console.log('      host', JSON.stringify(dh), 'guest', JSON.stringify(dg));
    check(dh.on && dh.b0 && dh.held && dh.out, 'the host: the first duels, the other waits outside the ring');
    check(dg.on && dg.b0 && dg.out, 'the guest sees the duel with the same guardian, the other outside the ring');
    check(dg.gauge, 'the guest shows the white gauge on the duellist\'s bar');
    await h.eval('G.Duel.finish(false); 1'); // (as a duel that runs out: its end goes to the guest)
    await sleep(1500);
    check(!(await g.eval('!!G.Duel.cur')), 'the duel ends on the guest too');
    const errs = [...h.errs, ...g.errs].filter((e) => !/favicon|404/.test(e));
    check(!errs.length, 'no error on either page ' + errs.slice(0, 3).join(' | '));
  } catch (e) { console.error(e); fails.push('exception: ' + e.message); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nCOOP MULTIBOSS FAILED (${fails.length})` : '\nCOOP MULTIBOSS PASSED');
  process.exit(fails.length ? 1 : 0);
})();
