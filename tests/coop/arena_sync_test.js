'use strict';
// 防衛 and 狂宴 (js/arena2.js, js/coop/arena2.js) on three pages: the host, a guest, and one who comes in halfway. Sound off.
//  1. defense: the same beacons in the same places with the same strength, the clock the host's, its start told once on each page;
//  2. foes round a beacon strike it: it wears down alike on every page, and the guests see it struck at;
//  3. a foe with a guest close by turns on that guest; a guest's mending is the host's; a guest's kill takes its time off the clock;
//  4. one coming in halfway: the fight as it stands, its start not told again;
//  5. a beacon next to nothing still stands on every page; one falls: told once on each;
//  6. the host down: the fight goes on;
//  7. the end by the clock, a beacon falling in its last moment: the same number of boons on every page, the foes gone, the gates open;
//  8. every beacon down: told on every page, over within some seconds, no boon;
//  9. feast: the goal, the kills and the clock the host's, a guest's kill puts time back, the same boons at the end;
// 10. no errors on any page.
//   COOP_PORT=9585 node tests/coop/arena_sync_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9585;
// (what each page tells, counted)
const SPY = `(() => { if (window.__rc) return 1; const U = G.ui, R = window.__rc = { banner: [], toast: [], feed: [] };
  for (const k of ['banner', 'toast', 'feed']) { const f = U[k]; U[k] = function (a, b) { R[k].push(String(a) + '|' + String(b || '')); return f.apply(U, arguments); }; }
  return 1; })()`;
const READ = `new Promise((res) => requestAnimationFrame(() => { const GM = G.game, O = GM.objective, s = G.Arena2.cur();
  res(JSON.stringify({ at: Date.now(), kind: O && O.kind, left: O && O.left, wait: O && O.wait, kills: O && O.kills, goal: O && O.goal, goal2: O && O.goal2,
    b: s ? s.beacons.map((b) => ({ x: +b.x.toFixed(2), y: +b.y.toFixed(2), z: +b.z.toFixed(2), hp: b.hp, max: b.max, al: b.alive, hit: GM.time - b.hitT, dead: b.shown === 'dead' })) : [],
    cleared: !!GM.areaCleared, rp: GM.rewardPending ? [GM.rewardPending.reward, GM.rewardPending.k] : null, exits: G.world.exits.map((x) => !!x.open),
    foes: G.enemies.list.filter((e) => e.alive && !e.custom && e._nid).length, time: GM.time, hud: document.querySelector('#a2-hud.on') ? document.querySelector('#a2-hud .a2-n').textContent : '', rc: window.__rc || null })); }))`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const rd = async (pg) => JSON.parse(await pg.eval(READ));
  const J = async (p, js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
  try {
    const q = '&local=1&lat=60&jit=30', room = 'A' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const guest = async (name) => {
      const pg = await ch.page('about:blank');
      await pg.send('Page.addScriptToEvaluateOnNewDocument', { source: `(function () { const iv = setInterval(function () { if (document.readyState === 'complete' && window.G && G.ui && G.ui.feed && G.ui.banner && G.ui.toast) { clearInterval(iv); ${SPY}; } }, 2); })();` });
      await pg.send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html?room=${room}&name=${name}${q}` });
      return pg;
    };
    const off = 'G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.renderer.compile = () => {}; G.Warm = null; 1';
    const KEEP = "clearInterval(window.__keep); window.__keep = setInterval(() => { const GM = G.game; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!G.player.dead) G.player.hp = G.player.stats.maxHp; }, 100); G.game.rewardIn = () => {}; G.Coop.noBack = true; if (G.Coop.backEl) G.Coop.backEl.style.display = 'none'; G.game.dev = { god: true, speed: 1 }; 1";
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 120000);
    await h.booted(360000); await h.eval(off); await h.eval(SPY);
    const g = await guest('Guest');
    await g.booted(360000); await g.until('window.G && G.Coop && G.Coop.id === 1', 120000); await g.eval(off);
    await h.eval('G.Coop.begin(); 1');
    await g.until('G.game.run && G.Coop.fpOk !== undefined', 90000);
    for (const pg of [h, g]) { await pg.running(undefined, 120000); await pg.eval(KEEP); }
    const go = async (n, kind, pgs) => {
      for (const pg of pgs) await pg.eval('G.Coop.fpOk = undefined; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = "playing"; __rc.banner.length = __rc.toast.length = __rc.feed.length = 0; 1');
      await h.eval(`G.game.area = ${n - 1}; G.game.transitioning = false; G.Coop.go(${n}, '${kind}'); 1`);
      for (const pg of pgs) { await pg.until(`G.game.area === ${n} && G.game.stage === '${kind}' && !!G.Arena2.cur() && G.Arena2.cur().w === G.world`, 120000); }
      for (const pg of pgs.slice(1)) await pg.until('G.Coop.fpOk !== undefined', 60000).catch(() => {});
      for (const pg of pgs) await pg.running(undefined, 120000);
    };
    // where a player stands: r m from beacon i on the side a, or (i < 0) at the start
    const pin = (pg, i, r, a) => pg.eval(`(() => { clearInterval(window.__pin); const P = G.player; window.__pin = setInterval(() => { const s = G.Arena2.cur(), b = ${i} >= 0 && s ? s.beacons[${i}] : null, w = G.world; if (b) P.pos.set(b.x + Math.sin(${a || 0}) * ${r || 3}, b.y + 0.05, b.z + Math.cos(${a || 0}) * ${r || 3}); else P.pos.set(w.spawn.x, w.spawn.y + 0.1, w.spawn.z); P.vel.set(0, 0, 0); }, 30); return 1; })()`);
    // n skeletons of the host's round beacon i, the fight's own foes kept away
    const foes = (i, n, r) => J(h, `const s = G.Arena2.cur(), b = s.beacons[${i}]; s.acc = -1e9; s.tells.length = 0; for (const e of G.enemies.list.slice()) if (e.alive && !e.custom) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: 'clear', proc: true }, 0); }
      const out = []; for (let k = 0; k < ${n}; k++) { const a = k * Math.PI * 2 / ${n} + 0.3, e = G.game.spawnEnemy({ def: G.ENEMY_BY_ID.skeleton_normal, at: { x: b.x + Math.cos(a) * ${r || 2.6}, y: b.y, z: b.z + Math.sin(a) * ${r || 2.6} } }); if (e) out.push(e._nid || 0); } return out.length;`);
    // the clock of a page against the host's, read either side
    const clock = async (pg, what, tol) => {
      let mx = 0;
      for (let k = 0; k < 4; k++) { const a = await rd(h), b = await rd(pg), c = await rd(h); const w = (b.at - a.at) / Math.max(1, c.at - a.at); mx = Math.max(mx, Math.abs(b.left - (a.left + (c.left - a.left) * w))); await sleep(250); }
      check(mx <= (tol || 0.8), `${what}: the clock within ${tol || 0.8} s of the host's (largest ${mx.toFixed(2)})`);
    };
    const alike = async (pg, what, tol) => { const a = await rd(h), b = await rd(pg), d = Math.max(...a.b.map((x, i) => Math.abs(x.hp / x.max - b.b[i].hp / b.b[i].max))); check(d <= (tol || 0.06) && a.b.every((x, i) => x.al === b.b[i].al), `${what}: the beacons as the host has them (off by ${(d * 100).toFixed(1)}%)`); };
    const count = (rc, k, t) => rc[k].filter((x) => x.includes(t)).length;

    // a foe's share of coins and things: the same on every page
    const pay = async (pgs, what) => { const v = []; for (const pg of pgs) v.push(+(await pg.eval('G.game.yieldK'))); check(v[0] > 0 && v.every((x) => Math.abs(x - v[0]) < 0.001), `${what}: a foe pays the same on every page (${v.map((x) => x.toFixed(3)).join(' / ')})`); };

    // ================= defense =================
    await go(10, 'defense', [h, g]);
    await pin(h, -1); await pin(g, -1);
    await h.until('G.game.objective.wait <= 0', 20000); await sleep(1500);
    { const a = await rd(h), b = await rd(g);
      check(await g.eval('G.Coop.fpOk') === true, 'defense: the same area on both pages');
      const where = (r) => JSON.stringify(r.b.map((x) => [x.x, x.y, x.z, x.max]));
      check(a.b.length === 3 && where(a) === where(b), `the same beacons in the same places, as strong (${where(b)} / ${where(a)})`);
      check(count(a.rc, 'banner', '守り抜け') === 1 && count(b.rc, 'banner', '守り抜け') === 1, `its start told once on each page (${count(a.rc, 'banner', '守り抜け')} / ${count(b.rc, 'banner', '守り抜け')})`);
      check(!!b.hud && !!a.hud, `the clock on both screens (${b.hud} / ${a.hud})`);
      await pay([h, g], 'defense'); }
    await clock(g, 'defense');
    // ---- struck at ----
    const n0 = await foes(0, 4); await sleep(600);
    const s0 = await rd(h);
    await sleep(7000);
    { const a = await rd(h), b = await rd(g);
      const lost = (s0.b[0].hp - a.b[0].hp) / a.b[0].max, t = a.time - s0.time;
      check(lost > 0.02, `${n0} foes round a beacon wear it down (${(lost * 100).toFixed(1)}% in ${t.toFixed(1)} s)`);
      check(b.foes === a.foes, `the same foes on both pages (${b.foes} / ${a.foes})`);
      await alike(g, 'struck at');
      let hit = 0; for (let k = 0; k < 12; k++) { if ((await rd(g)).b[0].hit < 1) hit++; await sleep(250); }
      check(hit >= 3, `the guest sees it struck at (${hit} of 12 looks)`); }
    // ---- a guest close by ----
    await pin(g, 0, 2.6, 0.3);
    { let turned = 0; for (let k = 0; k < 24; k++) { if (await J(h, "return G.enemies.list.filter((e) => e.alive && e._cp === 1 && !e._a2t).length;")) turned++; await sleep(250); }
      check(turned >= 2, `a foe with a guest close by turns on that guest now and then (${turned} of 24 looks)`); }
    // ---- mended by the guest ----
    await h.eval("(() => { for (const e of G.enemies.list.slice()) if (e.alive && !e.custom) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: 'clear', proc: true }, 0); } const b = G.Arena2.cur().beacons[0]; b.hp = b.max * 0.5; return 1; })()"); await sleep(700);
    { const m0 = await rd(h);
      await g.eval("(() => { const b = G.Arena2.cur().beacons[0], I = G.input, d = I.down; window.__mend = setInterval(() => { G.Arena2.prompt({ b }, { down: () => true }); }, 33); return 1; })()"); await sleep(1500);
      // (the host sees the guest's arms at it: core.js mb, body.js)
      const mb = await h.eval("[...G.Coop.players.values()].some((rp) => rp.id !== G.Coop.id && rp.mb === 1)"); await sleep(1500);
      await g.eval('clearInterval(window.__mend); 1'); await sleep(600);
      check(mb && !(await h.eval("[...G.Coop.players.values()].some((rp) => rp.mb)")), `the host sees the guest at work on it, and no longer once it stops (${mb})`);
      const m1 = await rd(h), up = (m1.b[0].hp - m0.b[0].hp) / m1.b[0].max;
      const ex = 3 * await h.eval('G.Arena2.DEF.MEND * G.Arena2.DEF.CO_MEND'); // (what 3 s of it comes to in a shared game)
      check(up > ex * 0.8 && up < ex * 1.6, `3 s of a guest's mending is the host's too (+${(up * 100).toFixed(1)}%, by the numbers ${(ex * 100).toFixed(1)}%)`);
      await alike(g, 'mended'); }
    // ---- a guest's kill ----
    await foes(1, 1, 5); await sleep(900);
    { const a = await rd(h), k0 = a.kills;
      await g.eval("(() => { const e = G.enemies.list.find((x) => x.alive && !x.custom && x._nid); if (e) G.combat.damageEnemy(e, 1e7, { src: 'bullet', pos: e.centerPos() }); return 1; })()"); await sleep(900);
      const b = await rd(h), c = await rd(g);
      check(b.kills === k0 + 1 && c.kills === b.kills, `a guest's kill counts on both pages (${k0} -> ${b.kills} / ${c.kills})`);
      const off2 = (a.left - b.left) - (b.time - a.time);
      const [kl, ke] = JSON.parse(await h.eval('JSON.stringify([G.Arena2.DEF.KILL, G.Arena2.DEF.KILL_ELITE].map((v) => v / Math.max(1, G.Arena2.foeMul())))')); // (less for each the more play: more foes come)
      check(off2 > kl - 0.35 && off2 < ke + 0.6, `and takes its time off the clock (${off2.toFixed(1)} s, by the numbers ${kl.toFixed(1)})`); }
    // ---- one comes in halfway ----
    await h.eval('G.game.objective.left = 90; 1');
    const t3 = await guest('Third');
    await t3.until(`window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.world && G.game.area === 10 && G.Coop.fpOk !== undefined`, 240000);
    await t3.eval(off); await t3.running(undefined, 120000); await t3.eval(KEEP); await sleep(2000);
    { const c = await rd(t3);
      check(c.kind === 'defense' && await t3.eval('G.Coop.fpOk') === true, 'come in halfway: the same fight in the same area');
      check(c.wait <= 0 && count(c.rc, 'banner', '守り抜け') === 0, `its start is not told again (${count(c.rc, 'banner', '守り抜け')})`);
      await alike(t3, 'come in halfway'); await clock(t3, 'come in halfway'); }
    // ---- next to nothing, then down ----
    await pin(g, -1); await h.eval('G.Arena2.cur().beacons[2].hp = 0.3; 1'); await sleep(1500);
    { const a = await rd(h), b = await rd(g), c = await rd(t3); check(a.b[2].al && b.b[2].al && c.b[2].al, `a beacon next to nothing stands on every page (${b.b[2].hp} / ${c.b[2].hp} / ${a.b[2].hp})`);
      check(count(b.rc, 'toast', '消えかけ') >= 1, 'and the guest is warned of it'); }
    await h.eval('G.Arena2.hurt(G.Arena2.cur().beacons[2], 5); 1'); await sleep(1500);
    for (const [pg, w] of [[h, 'host'], [g, 'guest'], [t3, 'newcomer']]) { const a = await rd(pg); check(!a.b[2].al && a.b[2].dead && count(a.rc, 'feed', '灯火が倒れた') === 1, `a beacon falls on the ${w}'s page, told once (${count(a.rc, 'feed', '灯火が倒れた')})`); }
    // ---- the host down ----
    await h.eval('G.player.dead = true; 1'); await sleep(400);
    { const a = await rd(h); await sleep(2000); const b = await rd(h); check(a.left - b.left > 1, `the host down: the clock goes on (${(a.left - b.left).toFixed(1)} s in 2)`); }
    await h.eval('G.player.dead = false; 1'); await sleep(300);
    // ---- the end, a beacon falling in its last moment ----
    await foes(0, 3, 6);
    await h.eval("(() => { const O = G.game.objective, s = G.Arena2.cur(); O.left = 2; const iv = setInterval(() => { if (O.left < 0.05 || O.done) { clearInterval(iv); if (!O.done) { const b = s.beacons[1]; b.hp = 0; b.alive = false; } } }, 1); return 1; })()");
    await h.until('G.game.areaCleared', 15000).catch(() => {}); await sleep(1500);
    { const a = await rd(h), b = await rd(g), c = await rd(t3);
      check(a.cleared && b.cleared && c.cleared, 'the clock out: clear on every page');
      check(a.rp && JSON.stringify(a.rp) === JSON.stringify(b.rp) && JSON.stringify(a.rp) === JSON.stringify(c.rp), `the same boons on every page (${JSON.stringify(a.rp)} / ${JSON.stringify(b.rp)} / ${JSON.stringify(c.rp)})`);
      check(!a.foes && !b.foes && !c.foes, `the foes gone (${a.foes} / ${b.foes} / ${c.foes})`);
      check(a.exits.some(Boolean) && JSON.stringify(a.exits) === JSON.stringify(b.exits) && JSON.stringify(a.exits) === JSON.stringify(c.exits), `the gates open alike (${JSON.stringify(b.exits)})`);
      check(!a.hud && !b.hud && !c.hud, 'the clock gone from every screen'); }

    // ================= defense, every beacon down =================
    const all = [[h, 'host'], [g, 'guest'], [t3, 'newcomer']], pgs = [h, g, t3];
    await go(11, 'defense', pgs);
    for (const pg of pgs) await pin(pg, -1);
    await h.until('G.game.objective.wait <= 0', 20000); await sleep(1200);
    await foes(0, 2, 6);
    await h.eval('for (const b of G.Arena2.cur().beacons) G.Arena2.hurt(b, 1e9); 1');
    await h.until('G.game.areaCleared', 8000).catch(() => {}); await sleep(1500);
    for (const [pg, w] of all) { const a = await rd(pg); check(a.cleared && !a.rp && count(a.rc, 'toast', '灯火が全て倒れた') === 1 && !a.foes && a.exits.some(Boolean), `every beacon down, the ${w}: told once (${count(a.rc, 'toast', '灯火が全て倒れた')}), over, no boon (${JSON.stringify(a.rp)}), the foes gone (${a.foes}), a gate open`); }

    // ================= feast =================
    await go(12, 'feast', pgs);
    for (const pg of pgs) await pin(pg, -1);
    await h.until('G.game.objective.wait <= 0', 20000); await sleep(1500);
    { const r = []; for (const pg of pgs) r.push(await rd(pg)); const [a, b, c] = r;
      check(a.goal > 0 && a.goal === b.goal && a.goal === c.goal && a.goal2 === b.goal2 && a.goal2 === c.goal2, `feast: the same goal on every page (${a.goal}/${a.goal2}, ${b.goal}/${b.goal2}, ${c.goal}/${c.goal2})`);
      check(r.every((x) => count(x.rc, 'banner', 'で加護 —') === 1), `its start told once on each (${r.map((x) => count(x.rc, 'banner', 'で加護 —'))})`);
      await pay([h, g, t3], 'feast'); }
    await h.eval('G.game.objective.left = 15; 1'); await sleep(900); await clock(g, 'feast'); await h.eval('G.game.objective.left = 15; 1'); await sleep(900); await clock(t3, 'feast, the newcomer');
    await h.eval('G.game.objective.left = 15; 1');
    await h.until("G.enemies.list.some((e) => e.alive && !e.custom && e._nid)", 15000).catch(() => {}); await sleep(600);
    { const a = await rd(h);
      await g.eval("(() => { const e = G.enemies.list.find((x) => x.alive && !x.custom && x._nid); if (e) G.combat.damageEnemy(e, 1e7, { src: 'bullet', pos: e.centerPos() }); return 1; })()"); await sleep(900);
      const b = await rd(h), c = await rd(g), up = (b.left - a.left) + (b.time - a.time);
      check(b.kills === a.kills + 1 && c.kills === b.kills, `a guest's kill counts on both pages (${a.kills} -> ${b.kills} / ${c.kills})`);
      check(up > 2, `and puts its time back on the clock (+${up.toFixed(1)} s)`); }
    await h.eval('(() => { const O = G.game.objective; O.kills = O.goal + 1; O.left = 0.5; G.Arena2.cur().acc = -1e9; return 1; })()');
    await h.until('G.game.areaCleared', 8000).catch(() => {}); await sleep(1500);
    { const r = []; for (const pg of pgs) r.push(await rd(pg));
      check(r.every((x) => x.cleared && x.rp && x.rp[1] === 1), `the clock out past the goal: one boon on every page (${r.map((x) => JSON.stringify(x.rp)).join(' / ')})`);
      check(r.every((x) => !x.foes && x.exits.some(Boolean)), `the foes gone, the gates open (${r.map((x) => x.foes).join(' / ')})`); }
    const errs = [...h.errs.map((e) => 'host: ' + e), ...g.errs.map((e) => 'guest: ' + e), ...t3.errs.map((e) => 'newcomer: ' + e)];
    check(!errs.length, 'no errors ' + errs.slice(0, 4).join(' | ').slice(0, 2000));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nARENA SYNC TEST FAILED (${fails.length})` : '\nARENA SYNC TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
