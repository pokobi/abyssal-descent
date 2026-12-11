'use strict';
// 鏡面 (depth.js): the stance's clock and its signs. A foe with the mutation stands before the host under burn, poison, frost and shock; its
// stance is set off and every frame is recorded on both screens: the warning (0.8 s) and the reflecting (2 s) as the clock says, the shell of
// plates there through both (closing over the warning, shut while it reflects), bursting and gone after; the HP bar's mark (blinking class,
// then steady); the hold-fire mark round the crosshair while it lies on the foe; the next stance 7-10 s away. The guest sees the same
// stance (host.js mirRow) with its own shell and marks. Then the bounce: a guest's round on the shut shell comes back at that guest (host.js
// mirrorGuest, client.js 'mrf') at the share solo's does, the shell flaring on the guest's screen and the tip shown once; not while the shell
// is open, not for the guest's melee, skills, blasts or procs; the host's own rounds bounce as before, at the host alone.
// No shader error on either page.
//   node tests/coop/depth_mirror_test.js        (COOP_PORT: the page's port, the browser's is +1000; default 9741)
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9741;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'M' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000);
    await h.booted();
    await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted();
    await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    for (const pg of [h, g]) await pg.eval('G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); 1');
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    await g.eval('G.game.dev = { god: true, speed: 1 }; 1');
    const J = async (pg, js) => JSON.parse(await pg.eval(`JSON.stringify((() => { ${js} })())`));
    const e0h = h.errs.length, e0g = g.errs.length;
    // the bench: no other foes; the foe 6 m down the longest clear way from the host, the host looking at its middle
    const set = await J(h, `
      const P = G.player, GM = G.game; GM.areaCleared = false; GM.state = 'playing';
      for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); }
      const o = P.pos.clone().add(new THREE.Vector3(0, 1.6, 0)); let best = -1, by = 0;
      for (let k = 0; k < 16; k++) { const y = k * Math.PI / 8, hh = G.world.raycast(o, new THREE.Vector3(-Math.sin(y), 0, -Math.cos(y)), 40), t = hh ? hh.t : 40; if (t > best) { best = t; by = y; } }
      const f = new THREE.Vector3(-Math.sin(by), 0, -Math.cos(by)), at = P.pos.clone().addScaledVector(f, Math.min(6, Math.max(3, best - 1.5)));
      at.y = G.world.floorBelow(at.x, at.y + 2, at.z);
      const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 10, at, { noSplit: true, noLoot: true });
      e.hp = e.maxHp = 1e7; e.speed = 0; e.state = 'chase'; e.stateT = 0;
      e.mut = { mirror: true }; e.mutT = 99; e.mutIcons = '🪞'; e.mutCol = G.Depth.MUT_BY_ID.mirror.col; e.mirT = 99;
      window.__e = e;
      window.__st = () => { const s = e.st; s.burn = 5; s.burnLv = 2; s.poison = 5; s.poisonStacks = 2; s.frost = 5; s.frostStacks = 2; s.shock = 5; e.atkCd = 99; };
      __st();
      return { room: best, at: [at.x, at.y, at.z], yaw: by };`);
    console.log('   bench', JSON.stringify(set));
    // the guest stands beside the host, looking the same way
    await g.eval(`(() => { const P = G.player, a = new THREE.Vector3(${set.at[0]}, ${set.at[1]}, ${set.at[2]}); const f = new THREE.Vector3(-Math.sin(${set.yaw}), 0, -Math.cos(${set.yaw})); P.pos.copy(a).addScaledVector(f, -6).addScaledVector(new THREE.Vector3(-f.z, 0, f.x), 1.2); P.pos.y = G.world.floorBelow(P.pos.x, a.y + 2, P.pos.z) + 0.05; P.yaw = ${set.yaw}; P.pitch = -0.1; return 1; })()`);
    const gotRep = await g.until("G.enemies.list.some((e) => e._rep && e.alive && (e.mutView || []).includes('mirror'))", 15000).then(() => true, () => false);
    check(gotRep, 'the guest has the foe, its 鏡面 on its bar');
    // the recorder: each frame [game time, warning, reflecting, shell (1 on / 2 bursting), how shut, bar mark (1 blink / 2 steady), crosshair mark]
    const REC = `window.__rec = (get, ms) => { const R = []; const t0 = performance.now(); window.__recDone = null;
      const f = () => { const e = get(); if (e) { const s = e._mirS, b = e.bar, mx = document.getElementById('mir-x');
          R.push([+G.game.time.toFixed(3), e.mirWarn > 0 ? 1 : 0, e.mirOn > 0 ? 1 : 0, s ? (s.brk >= 0 ? 2 : 1) : 0, s ? +s.m.material.uniforms.uClose.value.toFixed(2) : -1,
            b ? (b.el.classList.contains('mirw') ? 1 : b.el.classList.contains('miron') ? 2 : 0) : -1, mx ? (mx.classList.contains('on') ? 2 : mx.classList.contains('warn') ? 1 : 0) : -1]); }
        if (e && e.mirWarn > 0 && window.__mt === undefined) window.__mt = e.mirT;
        if (window.__st) __st();
        if (performance.now() - t0 < ms) requestAnimationFrame(f); else window.__recDone = R; };
      requestAnimationFrame(f); }; 1`;
    for (const pg of [h, g]) await pg.eval(REC);
    // the host faces the foe's middle; then the stance is set off (its own clock: tickEnemy)
    await h.eval(`(() => { const P = G.player, e = __e, c = e.centerPos(), eye = P.pos.clone(); eye.y += 1.6; const d = c.clone().sub(eye); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); e.hasLOS = true; return 1; })()`);
    await sleep(400);
    await g.eval("__rec(() => G.enemies.list.find((e) => e._rep && e.alive && (e.mutView || []).includes('mirror')), 5200); 1");
    await h.eval('__rec(() => __e, 5000); __e.mirT = 0.01; 1');
    await sleep(5600);
    const rh = JSON.parse(await h.until('window.__recDone && JSON.stringify(__recDone)', 10000));
    const rg = JSON.parse(await g.until('window.__recDone && JSON.stringify(__recDone)', 10000));
    const span = (R, i) => { const a = R.filter((r) => r[i]); return a.length ? a[a.length - 1][0] - a[0][0] : 0; };
    const share = (R, pick, ok) => { const a = R.filter(pick); return a.length ? a.filter(ok).length / a.length : 0; };
    const after = (R) => { let last = -1; R.forEach((r, i) => { if (r[1] || r[2]) last = i; }); return last < 0 ? [] : R.slice(last + 1); };
    // ---- the host (the clock, solo's own)
    const wH = span(rh, 1), oH = span(rh, 2);
    console.log('   host frames', rh.length, 'warning', wH.toFixed(2), 's, reflecting', oH.toFixed(2), 's');
    check(Math.abs(wH - 0.8) < 0.12, `host: the warning lasts 0.8 s (${wH.toFixed(2)})`);
    check(Math.abs(oH - 2.0) < 0.15, `host: the stance lasts 2 s (${oH.toFixed(2)})`);
    check(share(rh, (r) => r[1] || r[2], (r) => r[3] === 1) > 0.95, 'host: the shell is there through the warning and the stance');
    { const w = rh.filter((r) => r[1] && r[3] === 1).map((r) => r[4]); check(w.length > 3 && w[0] < 0.4 && w[w.length - 1] > 0.8 && w.every((v, i) => !i || v >= w[i - 1] - 0.001), `host: it closes over the warning (${w.length ? w[0] + ' -> ' + w[w.length - 1] : 'none'})`); }
    check(share(rh, (r) => r[2], (r) => r[4] === 1) > 0.95, 'host: shut while it reflects');
    const aH = after(rh);
    check(aH.length > 5 && aH[0][3] === 2, 'host: the shell bursts as the stance ends');
    check(aH.length > 5 && aH.some((r) => r[3] === 0) && aH.filter((r) => r[0] - aH[0][0] > 0.7).every((r) => r[3] === 0), 'host: and is gone within 0.7 s');
    check(share(rh, (r) => r[1], (r) => r[5] === 1) > 0.8 && share(rh, (r) => r[2], (r) => r[5] === 2) > 0.9, 'host: the HP bar shows the blinking mark, then the steady one');
    check(aH.length > 0 && aH.every((r) => r[5] === 0 || r[5] === -1), 'host: and neither after');
    check(share(rh, (r) => r[2], (r) => r[6] === 2) > 0.9 && share(rh, (r) => r[1], (r) => r[6] === 1) > 0.7, 'host: the hold-fire mark round the crosshair (warning, then struck through)');
    check(aH.length > 0 && aH.every((r) => r[6] === 0), 'host: and not after');
    const nx = await J(h, 'return window.__mt === undefined ? -1 : +window.__mt.toFixed(2);');
    check(nx >= 6.95 && nx <= 10, `host: the next stance 7-10 s after this one began (${nx})`);
    // ---- the guest (the host's stance, sent)
    const wG = span(rg, 1), oG = span(rg, 2);
    console.log('   guest frames', rg.length, 'warning', wG.toFixed(2), 's, reflecting', oG.toFixed(2), 's');
    check(wG > 0.4 && wG < 1.2, `guest: the warning is seen (${wG.toFixed(2)} s)`);
    check(oG > 1.6 && oG < 2.4, `guest: the stance is seen about 2 s (${oG.toFixed(2)})`);
    check(share(rg, (r) => r[1] || r[2], (r) => r[3] === 1) > 0.9 && share(rg, (r) => r[2], (r) => r[4] === 1) > 0.9, 'guest: its own shell, shut while it reflects');
    check(share(rg, (r) => r[2], (r) => r[5] === 2) > 0.9, 'guest: the steady mark on the HP bar');
    const aG = after(rg);
    check(aG.length > 5 && aG[0][3] === 2 && aG.filter((r) => r[0] - aG[0][0] > 0.7).every((r) => r[3] === 0 && r[5] <= 0), 'guest: it bursts and is gone after, the marks with it');
    // ---- the bounce (the stance held shut on the host's clock; spies on D.mirBack: [due, what was taken])
    const SPY = `window.__mb = []; window.__tips = 0; { const D = G.Depth, mb = D.mirBack, tp = D.mirTipShow;
      D.mirBack = function (e, due, c) { const d = mb.call(D, e, due, c); __mb.push([due, d, +(G.player.stats.maxHp * D.MIR_CAP).toFixed(3)]); return d; };
      D.mirTipShow = function () { __tips++; return tp.call(D); }; } 1`;
    for (const pg of [h, g]) await pg.eval(SPY);
    await h.eval('__e.mirT = 99; __e.mirWarn = 0; __e.mirOn = 30; __e.mirrorAcc = 0; __e.mirrorT = -9; __e._mirG = null; 1');
    const REP = "G.enemies.list.find((e) => e._rep && e.alive && (e.mutView || []).includes('mirror'))";
    const shut = await g.until(`(${REP} || {}).mirOn > 1`, 5000).then(() => true, () => false);
    check(shut, 'guest: the held stance is seen');
    await sleep(300);
    await g.eval('G.player.mirTip = false; 1');
    // a guest's round on the shut shell
    const gs = await J(g, `const e = ${REP}; const h0 = e.hp; G.combat.damageEnemy(e, 200, { src: 'bullet' }); return { dh: h0 - e.hp, flare: !!(e._mirS && e._mirS.hit > 0) };`);
    const gotB = await g.until('__mb.length > 0', 4000).then(() => true, () => false);
    const mbG = await J(g, 'return __mb.slice();'), tipsG = await J(g, 'return __tips;');
    console.log('   guest round', JSON.stringify(gs), 'bounce', JSON.stringify(mbG));
    check(gs.flare, 'guest: the shell flares where the round strikes it');
    check(gotB && mbG.length === 1, 'guest: a round on the shut shell bounces back at the guest');
    check(gotB && gs.dh > 0 && Math.abs(mbG[0][0] - gs.dh * 0.1) < 0.02 + gs.dh * 0.002, `guest: a tenth of what it did, as solo (${gotB ? mbG[0][0] : '-'} of ${gs.dh})`);
    check(gotB && Math.abs(mbG[0][1] - Math.min(mbG[0][0], mbG[0][2])) < 0.01, `guest: capped at 4% of the guest's own max HP (${gotB ? mbG[0][1] + ' / ' + mbG[0][2] : '-'})`);
    check(tipsG === 1, `guest: the tip shown once (${tipsG})`);
    const hostGot = await J(h, 'return { mb: __mb.length, tally: !!(__e._mirG && __e._mirG[1]) };');
    check(hostGot.mb === 0 && hostGot.tally, 'host: the guest\'s bounce is not the host\'s, kept in a tally of the guest\'s own');
    // the guest's melee, skills, blasts and procs: never
    await sleep(700);
    await g.eval(`(() => { const e = ${REP}; for (const src of ['melee', 'skill', 'explosion']) G.combat.damageEnemy(e, 200, { src }); G.combat.damageEnemy(e, 200, { src: 'bullet', proc: true }); return 1; })()`);
    await sleep(1500);
    check((await J(g, 'return __mb.length;')) === 1, 'guest: melee, skills, blasts and procs do not bounce');
    // the host's own round: as before, at the host alone
    const hs = await J(h, `const e = __e; e.mirrorT = -9; e.mirrorAcc = 0; const h0 = e.hp; G.combat.damageEnemy(e, 200, { src: 'bullet' }); return { dh: h0 - e.hp, mb: __mb.slice() };`);
    console.log('   host round', JSON.stringify(hs));
    check(hs.mb.length === 1 && Math.abs(hs.mb[0][0] - hs.dh * 0.1) < 0.01 && Math.abs(hs.mb[0][1] - Math.min(hs.mb[0][0], hs.mb[0][2])) < 0.01, 'host: its own round bounces as before (a tenth, capped)');
    await sleep(1200);
    check((await J(g, 'return __mb.length;')) === 1, 'guest: the host\'s round does not bounce at the guest');
    // the shell open: no bounce
    await h.eval('__e.mirOn = 0; __e.mirWarn = 0; __e.mirT = 99; 1');
    const open = await g.until(`!((${REP} || {}).mirOn > 0)`, 5000).then(() => true, () => false);
    await sleep(800);
    const go = await J(g, `const e = ${REP}; const h0 = e.hp; G.combat.damageEnemy(e, 200, { src: 'bullet' }); return h0 - e.hp;`);
    await sleep(1500);
    check(open && go > 0 && (await J(g, 'return __mb.length;')) === 1, 'guest: no bounce while the shell is open');
    const eh = h.errs.slice(e0h), eg = g.errs.slice(e0g);
    check(!eh.length && !eg.length, 'no errors on either page' + (eh.length + eg.length ? ': ' + JSON.stringify(eh.concat(eg).slice(0, 3)) : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails.push('crashed'); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK');
  process.exit(fails.length ? 1 : 0);
})();
