'use strict';
// 防衛, 狂宴 and the elite hunt over a slow line (js/arena2.js, js/hunt.js): what arena_sync_test.js and hunt_sync_test.js leave out. Sound off.
//  1. two guests mending one beacon at once: both count, every page agrees afterwards; it falls under their hands: they stop;
//  2. a guest drops out in the middle of a defense and comes back: the fight as it stands, its start not told again, and it can still
//     mend and kill; meanwhile the fight goes on;
//  3. a defense right after a defense, then a feast, then an ordinary fight: each starts whole on every page, nothing of the one before left;
//  4. the elite hunt: a guardian felled while a guest is away: not there when it comes back, the rest as the host has them;
//  5. no errors on any page.
//   COOP_PORT=9595 node tests/coop/arena_more_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9595;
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
    const q = '&local=1&lat=200&jit=90', room = 'M' + Math.random().toString(36).slice(2, 6).toUpperCase();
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

    const calm = () => h.eval("(() => { const s = G.Arena2.cur(); if (s) { s.acc = -1e9; s.tells.length = 0; } for (const e of G.enemies.list.slice()) if (e.alive && !e.custom) { e.noReward = true; e.hp = 0; G.combat.killEnemy(e, { src: 'clear', proc: true }, 0); } return 1; })()");
    const mendOn = (pg, i) => pg.eval(`(() => { const I = G.input; clearInterval(window.__mend); window.__mend = setInterval(() => { const s = G.Arena2.cur(), b = s && s.beacons[${i}]; if (b && b.alive && !s.O.done) G.Arena2.prompt({ b }, { down: () => true }); }, 33); return 1; })()`);
    const mendOff = (pg) => pg.eval('clearInterval(window.__mend); 1');
    const back = async (name, n, kind) => {
      const pg = await guest(name);
      await pg.until(`window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.world && G.game.area === ${n} && G.game.stage === '${kind}' && G.Coop.fpOk !== undefined`, 240000);
      await pg.eval(off); await pg.running(undefined, 120000); await pg.eval(KEEP); await sleep(2500);
      return pg;
    };
    const errs = [];
    let b2 = await guest('Second');
    await b2.until('window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.Coop.fpOk !== undefined', 240000);
    await b2.eval(off); await b2.running(undefined, 120000); await b2.eval(KEEP);

    // ================= two guests at one beacon =================
    let pgs = [h, g, b2];
    await go(10, 'defense', pgs);
    for (const pg of pgs) await pin(pg, -1);
    await h.until('G.game.objective.wait <= 0', 20000); await calm(); await sleep(1200);
    await h.eval('(() => { const b = G.Arena2.cur().beacons[1]; b.hp = b.max * 0.2; return 1; })()'); await sleep(900);
    await pin(g, 1, 2.2, 0.4); await pin(b2, 1, 2.2, 2.6); await sleep(900);
    { const m0 = await rd(h);
      await mendOn(g, 1); await mendOn(b2, 1); await sleep(3000); await mendOff(g); await mendOff(b2); await sleep(1500);
      // (arena2.js DEF.MEND, 0.04 of a beacon a second each since 2026-12-18: one alone 0.12 in 3 s, both 0.24)
      const m1 = await rd(h), up = (m1.b[1].hp - m0.b[1].hp) / m1.b[1].max;
      const ex = 6 * await h.eval('G.Arena2.DEF.MEND * G.Arena2.DEF.CO_MEND');
      check(up > ex * 0.75 && up < ex * 1.6, `3 s of two guests' mending at once: both count (+${(up * 100).toFixed(1)}%, by the numbers ${(ex * 100).toFixed(1)}%)`);
      await alike(g, 'two mending, the first', 0.02); await alike(b2, 'two mending, the second', 0.02); }
    await mendOn(g, 1); await mendOn(b2, 1); await sleep(700);
    await h.eval('G.Arena2.hurt(G.Arena2.cur().beacons[1], 1e9); 1'); await sleep(1800);
    for (const [pg, w] of [[g, 'first'], [b2, 'second']]) { const a = await rd(pg), busy = await pg.eval('G.Arena2.mending()'); check(!a.b[1].al && a.b[1].dead && !busy && count(a.rc, 'feed', '灯火が倒れた') === 1, `it falls under the ${w} guest's hands: down there too, told once, the hands free (${a.b[1].al} ${a.b[1].hp} ${busy} ${count(a.rc, 'feed', '灯火が倒れた')})`); }
    await mendOff(g); await mendOff(b2);
    { const a = await rd(h); check(!a.b[1].al && a.b[1].hp === 0, `no late word of mending raises it on the host's (${a.b[1].hp})`); }

    // ================= out and back =================
    await h.eval('G.game.objective.left = 88; (() => { const s = G.Arena2.cur(); s.beacons[0].hp = s.beacons[0].max * 0.45; return 1; })()'); await sleep(800);
    await pin(g, -1);
    errs.push(...b2.errs.map((e) => 'second: ' + e)); await b2.close();
    const l0 = await rd(h); await sleep(9500);
    { const a = await rd(h); check(await h.eval('G.Coop.players.size') === 2, 'the guest dropped out'); const went = (l0.left - a.left) / Math.max(0.1, a.time - l0.time); check(went > 0.9 && went < 1.1, `the fight goes on without them (${(l0.left - a.left).toFixed(1)} s of the clock in ${(a.time - l0.time).toFixed(1)} s)`); }
    await h.eval('G.game.objective.left = Math.max(G.game.objective.left, 80); 1');
    b2 = await back('Second', 10, 'defense'); pgs = [h, g, b2];
    { const c = await rd(b2), a = await rd(h);
      check(c.kind === 'defense' && await b2.eval('G.Coop.fpOk') === true, 'back: the same fight in the same area');
      check(c.wait <= 0 && count(c.rc, 'banner', '守り抜け') === 0, `its start not told again (${count(c.rc, 'banner', '守り抜け')})`);
      check(!c.b[1].al && c.b[1].dead && JSON.stringify(a.b.map((x) => [x.x, x.y, x.z, x.max])) === JSON.stringify(c.b.map((x) => [x.x, x.y, x.z, x.max])), 'the beacon that fell lies, the others where they were');
      await alike(b2, 'back'); await clock(b2, 'back', 1); await pay([h, g, b2], 'back'); }
    await pin(b2, 0, 2.2, 1.2); await sleep(900);
    { const m0 = await rd(h); await mendOn(b2, 0); await sleep(2000); await mendOff(b2); await sleep(1200); const m1 = await rd(h), up = (m1.b[0].hp - m0.b[0].hp) / m1.b[0].max;
      const ex = 2 * await h.eval('G.Arena2.DEF.MEND * G.Arena2.DEF.CO_MEND');
      check(up > ex * 0.75, `back, it can mend (+${(up * 100).toFixed(1)}%, by the numbers ${(ex * 100).toFixed(1)}%)`); }
    await foes(2, 1, 5); await sleep(1500);
    { const a = await rd(h);
      await b2.eval("(() => { const e = G.enemies.list.find((x) => x.alive && !x.custom && x._nid); if (e) G.combat.damageEnemy(e, 1e7, { src: 'bullet', pos: e.centerPos() }); return 1; })()"); await sleep(1500);
      const r = []; for (const pg of pgs) r.push((await rd(pg)).kills);
      check(r[0] === a.kills + 1 && r.every((x) => x === r[0]), `and its kill counts on every page (${a.kills} -> ${r.join(' / ')})`); }

    // ================= one after another =================
    await pin(b2, -1);
    await h.eval('G.game.objective.left = 0.4; 1'); await h.until('G.game.areaCleared', 15000).catch(() => {}); await sleep(1800);
    { const r = []; for (const pg of pgs) r.push(await rd(pg)); check(r.every((x) => x.cleared && JSON.stringify(x.rp) === JSON.stringify(r[0].rp)), `cleared with two standing: the same boons on every page (${r.map((x) => JSON.stringify(x.rp)).join(' / ')})`); }
    const left = "JSON.stringify({ hud: !!document.querySelector('#a2-hud.on'), marks: [...document.querySelectorAll('#a2-marks > *')].filter((m) => m.style.display !== 'none').length, g: [...document.querySelectorAll('#a2-hud .a2-bc')].map((x) => x.className), edge: !!document.querySelector('#a2-edge.on'), y: +G.game.yieldK.toFixed(3), cur: !!G.Arena2.cur() && G.Arena2.cur().O === G.game.objective, mend: G.Arena2.mending() })";
    await go(11, 'defense', pgs);
    for (const pg of pgs) await pin(pg, -1);
    await h.until('G.game.objective.wait <= 0', 20000); await calm(); await sleep(1800);
    for (const [pg, w] of [[h, 'host'], [g, 'first guest'], [b2, 'one who came back']]) { const a = await rd(pg); check(a.b.length === 3 && a.b.every((x) => x.al && !x.dead && x.hp >= x.max * 0.9) && a.left > 80 && count(a.rc, 'banner', '守り抜け') === 1 && count(a.rc, 'toast', '消えかけ') === 0, `a defense after a defense, the ${w}: three whole beacons, a full clock, its start told once (${a.b.map((x) => (x.hp / x.max).toFixed(2))}, ${a.left.toFixed(1)} s, ${count(a.rc, 'banner', '守り抜け')}, ${count(a.rc, 'toast', '消えかけ')})`); }
    await clock(b2, 'a defense after a defense', 1); await pay(pgs, 'a defense after a defense');
    await go(12, 'feast', pgs);
    for (const pg of pgs) await pin(pg, -1);
    await h.until('G.game.objective.wait <= 0', 20000); await calm(); await sleep(1800);
    for (const [pg, w] of [[h, 'host'], [g, 'first guest'], [b2, 'one who came back']]) { const a = await rd(pg), l = JSON.parse(await pg.eval(left)); check(a.kind === 'feast' && a.kills <= 2 && !l.g.length && count(a.rc, 'banner', 'で加護 —') === 1, `a feast after it, the ${w}: the count from nothing, no beacon of before on the screen (${a.kills}, ${l.g.length}, ${count(a.rc, 'banner', 'で加護 —')})`); }
    for (const pg of pgs) await pg.eval('G.Coop.fpOk = undefined; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = "playing"; 1');
    await h.eval("G.game.area = 12; G.game.transitioning = false; G.Coop.go(13, 'combat'); 1");
    for (const pg of pgs) { await pg.until("G.game.area === 13 && G.game.stage === 'combat' && !!G.game.objective", 120000); await pg.running(undefined, 120000); }
    await sleep(2500);
    { const r = []; for (const pg of pgs) r.push(JSON.parse(await pg.eval(left))); check(r.every((l) => !l.hud && !l.marks && !l.edge && !l.cur && l.y === r[0].y), `an ordinary fight after it: no clock, no marks, a foe pays as ever on every page (${JSON.stringify(r)})`); }

    // ================= the elite hunt =================
    for (const pg of pgs) await pg.eval('G.Coop.fpOk = undefined; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = "playing"; 1');
    await h.eval("G.game.area = 14; G.game.transitioning = false; G.Coop.go(15, 'elite'); 1");
    for (const pg of pgs) { await pg.until("G.game.area === 15 && G.game.stage === 'elite'", 120000); await pg.running(undefined, 120000); }
    for (const pg of pgs) await pin(pg, -1);
    await sleep(2500);
    const hunt = async (pg) => JSON.parse(await pg.eval("JSON.stringify({ f: G.bosses.list.filter((b) => b && b.hu && !b._gone && !b.dead).map((b) => [b.mbI, b.def.id, Math.round(b.maxHp), Math.round(b.hp / b.maxHp * 50)]).sort((a, b) => a[0] - b[0]), od: !G.game.objective || !!G.game.objective.done, txt: G.game.objective && G.game.objective.text ? G.game.objective.text() : 0, cl: !!G.game.areaCleared })"));
    const n0 = (await hunt(h)).f.length;
    errs.push(...b2.errs.map((e) => 'second, back: ' + e)); await b2.close(); await sleep(9500);
    await h.eval("(() => { const l = G.bosses.list.filter((b) => b && b.hu && !b.dead); G.Hunt.wake(l[0]); G.combat.damageEnemy(l[0].main, l[0].maxHp * 50, { src: 'bullet', pos: l[0].main.centerPos() }); l[1].hp = l[1].maxHp * 0.4; return 1; })()"); await sleep(4500);
    b2 = await back('Second', 15, 'elite'); pgs = [h, g, b2];
    { const r = []; for (const pg of pgs) r.push(await hunt(pg));
      check(n0 >= 3 && r[0].f.length === n0 - 1 && r.every((x) => JSON.stringify(x.f) === JSON.stringify(r[0].f)), `a guardian felled while a guest was away: the same ones left, as hurt, on every page (${r.map((x) => JSON.stringify(x.f)).join(' / ')})`);
      check(r.every((x) => JSON.stringify(x.txt) === JSON.stringify(r[0].txt) && !x.cl), `the count of them the same (${r.map((x) => JSON.stringify(x.txt)).join(' / ')})`); }
    // (a guardian is not felled by one blow of a guest's: struck until the host says it lies, as hunt_sync_test.js does)
    for (let k = 0; k < 40 && (await hunt(h)).f.length; k++) { await b2.eval("(() => { for (const b of G.bosses.list) if (b && b.hu && !b.dead && b.main) G.combat.damageEnemy(b.main, 1e7, { src: 'bullet', pos: b.main.centerPos() }); return 1; })()"); await sleep(500); }
    for (const pg of pgs) await pg.until('G.game.areaCleared', 15000).catch(() => {}); await sleep(1500);
    { const r = []; for (const pg of pgs) r.push(await rd(pg)); check(r.every((x) => x.cleared && x.exits.some(Boolean) && JSON.stringify(x.rp) === JSON.stringify(r[0].rp)), `the rest felled by the one who came back: clear on every page, the same reward (${r.map((x) => JSON.stringify([x.cleared, x.rp])).join(' / ')})`); }
    errs.push(...h.errs.map((e) => 'host: ' + e), ...g.errs.map((e) => 'guest: ' + e), ...b2.errs.map((e) => 'second, back again: ' + e));
    check(!errs.length, 'no errors ' + errs.slice(0, 4).join(' | ').slice(0, 2000));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nARENA MORE TEST FAILED (${fails.length})` : '\nARENA MORE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
