'use strict';
// What a boon does to the foes and the areas is everyone's (js/coop/toll.js), two pages: a hardship the guest takes is on the host's next
// foes (their health, their blows, at solo's own rate) and on no foe already out; it is told in a marked line of both logs; 宝探し of the
// guest's is one more chest in the next area, at the same places on both pages; a cut line keeps the hardship in force while its place is
// kept, and with the guest gone for good it is gone. Nothing of a one-player run's.
//   COOP_PORT=n node tests/coop/cost_test.js        Sound off. About a minute and a half.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 8911;
const fails = [];
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
const near = (a, b, e) => Math.abs(a - b) < (e || 0.005);
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const pages = [];
  try {
    const room = 'C' + Math.random().toString(36).slice(2, 6).toUpperCase(), q = '&local=1&lat=40&jit=15&bk=8';
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`); pages.push(h);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`); pages.push(g);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    const both = (js) => Promise.all([h.eval(js), g.eval(js)]);
    await both('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1');
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    await Promise.all([h.running(null, 120000), g.running(null, 120000)]);
    await both("G.game.dev = { god: true, speed: 1 }; clearInterval(window.__keep); window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'paused') { G.ui.clearScreen(); GM.state = 'playing'; } }, 200); 1");
    const J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    const log = (pg) => J(pg, "return [...document.querySelectorAll('#coop-chat .cost')].map((d) => d.textContent);");
    // (a foe of the test's own, set down on the host: what it came with)
    const foe = (n) => J(h, `const P = G.player, e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal || G.ENEMIES[0], 5, P.pos.clone().add(new THREE.Vector3(3, 0, ${n})), {}); e.update = function () {}; e.noReward = true; window['__f${n}'] = e;
      return { hp: e.maxHp, sp: G.combat.speedMul(e), blow: 1 + G.Toll.dmg({ attacker: e }) };`);
    const again = (n) => J(h, `const e = window['__f${n}']; return { hp: e.maxHp, sp: G.combat.speedMul(e), blow: 1 + G.Toll.dmg({ attacker: e }) };`);
    const f0 = await foe(0);
    // ---- the guest takes 諸刃の剣 (foes' HP +20%), 呪われた金貨 (blows +15%), 招かれざる客 (foes +25%) ----
    const l0 = [(await log(h)).length, (await log(g)).length];
    await g.eval("for (const b of ['t_chaos', 't_cursed', 'c_horde']) G.player.addBuff(b); 1");
    await h.until("G.Toll.stat('extraEnemies') > 0", 5000).catch(() => {}); await sleep(500);
    const f1 = await foe(1), f0b = await again(0), more = await h.eval("G.Toll.stat('extraEnemies')");
    check(near(f1.hp / f0.hp, 1.2) && near(more, 0.25) && near(f1.blow / f0.blow, 1.15), `the guest's three hardships on the host: the next foe's HP x${(f1.hp / f0.hp).toFixed(3)}, blow x${(f1.blow / f0.blow).toFixed(3)}, foes to come +${more}`);
    check(f0b.hp === f0.hp && near(f0b.sp, f0.sp) && near(f0b.blow, f0.blow), 'the foe already out is as it was');
    const lh = await log(h), lg = await log(g);
    check(!l0[0] && !l0[1] && lh.length === 3 && JSON.stringify(lh) === JSON.stringify(lg) && lh.every((t) => /Guest/.test(t)) && lh.some((t) => /諸刃の剣.*敵のHP\+20%/.test(t)) && lh.some((t) => /呪われた金貨.*敵の攻撃力\+15%/.test(t)), `told in both logs, marked: ${JSON.stringify(lh)}`);
    // ---- the blow as it lands on each: a shot of that foe's on both pages ----
    await both("window.__b = []; (() => { const C = G.combat, o = C.spawnProjectile; C.spawnProjectile = function (p) { const r = o.apply(C, arguments); if (p.owner === 'enemy' && p.__ === 7) __b.push([p.tl, +(1 + G.Toll.dmg({ tl: p.tl })).toFixed(3)]); return r; }; })(); 1");
    await h.eval("G.combat.spawnProjectile({ owner: 'enemy', __: 7, attacker: __f1, kind: 'orb', pos: __f1.centerPos().add(new THREE.Vector3(0, 6, 0)), vel: new THREE.Vector3(0, 3, 0), dmg: 1, life: 0.5 }); 1"); await sleep(700);
    const bh = await J(h, 'return __b;'), bg = await J(g, 'return __b;');
    check(bh.length === 1 && bg.length === 1 && near(bh[0][1], 1.15) && near(bg[0][1], 1.15), `its shot lands x1.15 on the host and on the guest, once (${JSON.stringify(bh)} ${JSON.stringify(bg)})`);
    // ---- the host takes the same: added, as solo adds ----
    await h.eval("G.player.addBuff('t_chaos'); 1"); await sleep(700);
    const f2 = await foe(2);
    check(near(f2.hp / f0.hp, 1.4), `taken by both: HP x${(f2.hp / f0.hp).toFixed(3)}`);
    await h.eval("G.player.buffs.delete('t_chaos'); G.player.recalc(); for (const e of [__f0, __f1, __f2]) { e.alive = false; e.remove(); e.removed = true; } 1");
    // ---- what weakens the foes: everyone's together no more than one player's most of it ----
    for (const pg of [h, g]) await pg.eval("for (const b of ['x_curse', 'x_curse', 'x_heavyair', 'x_heavyair', 'x_heavyair']) G.player.addBuff(b); 1");
    await sleep(900);
    const weak = await J(h, "return ['enemyHp', 'enemySpeed'].map((k) => +G.Toll.stat(k).toFixed(3));");
    check(near(weak[0], 0.2 - 0.2) && near(weak[1], -0.24), `呪詛 x2 and 重い空気 x3 on both: HP ${weak[0]}, speed ${weak[1]} with the guest's own hardships`);
    await both("for (const b of ['x_curse', 'x_heavyair']) G.player.buffs.delete(b); G.player.recalc(); 1"); await sleep(700);
    // ---- 宝探し: the same area made without and with it ----
    const chests = (pg) => J(pg, "return [G.game.area, G.Coop.fpOk, ...G.world.interactables.filter((i) => i.type === 'chest').map((i) => [i.pos.x, i.pos.z].map((v) => +v.toFixed(1)).join('/'))];");
    const enter = async (n) => {
      await g.eval('window.__w = G.world; 1');
      await h.eval(`G.game.transitioning = false; G.game.enterArea(${n}, 'combat'); 1`);
      await g.until(`G.game.area === ${n} && G.world !== __w`, 90000); await sleep(1200);
      return [await chests(h), await chests(g)];
    };
    const [ah, ag] = await enter(2);
    await g.eval("G.player.addBuff('e_treasure'); 1"); await sleep(700);
    const [bh2, bg2] = await enter(2);
    check(JSON.stringify(ah.slice(2)) === JSON.stringify(ag.slice(2)) && ah.length > 2 && ag[1] !== false, `without 宝探し: ${ah.length - 2} chests, the same on both`);
    check(bh2.length === ah.length + 1 && JSON.stringify(bh2.slice(2)) === JSON.stringify(bg2.slice(2)) && bg2[1] !== false, `with the guest's 宝探し: ${bh2.length - 2} chests, the same places on both, the same world`);
    // ---- the guest cut off, then gone for good (bk: its place kept 8 s) ----
    const n1 = await h.eval('G.Toll.stat("enemyHp")');
    const ge = g.errs || []; pages.pop(); await g.close(); await h.until('G.Coop.players.size === 1', 30000); await sleep(500);
    const kept = await h.eval('[G.Coop.away.size, +G.Toll.stat("enemyHp").toFixed(2)].join()');
    check(near(n1, 0.2) && kept === '1,0.2', `cut off, its place kept: in force still (${kept})`);
    await h.until('G.Coop.away.size === 0', 20000); await sleep(700);
    const f3 = await foe(3);
    check(near(f3.hp / f0.hp, 1) && near(f3.sp / f0.sp, 1) && near(f3.blow, 1), `gone for good: the next foe is plain (HP x${(f3.hp / f0.hp).toFixed(3)})`);
    const c0 = (await log(h)).length; await h.eval("G.player.addBuff('t_cursed'); 1"); await sleep(800);
    check((await log(h)).length <= c0 && near(await h.eval('1 + G.Toll.dmg()'), 1.15), 'alone in it: in force, nothing told');
    const errs = ge.concat(h.errs || []); check(!errs.length, 'no errors ' + JSON.stringify(errs.slice(0, 4)).slice(0, 500));
  } catch (e) { console.error(e); fails.push('threw: ' + e.message);
    for (const p of pages) try { console.log('      ' + await p.eval(`JSON.stringify((() => { const K = G.Coop; return { role: K.role, id: K.id, live: K.live, state: G.game.state, area: G.game.area, tr: G.game.transitioning, n: K.players.size }; })())`)); } catch (x) { /* gone */ }
  }
  console.log(fails.length ? `COST TEST FAILED (${fails.length})` : 'COST TEST PASSED');
  try { await ch.close(); } catch (e) { /* gone */ } srv.close();
  setTimeout(() => process.exit(fails.length ? 1 : 0), 300);
})();
