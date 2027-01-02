'use strict';
// The blows of the common foes at one who stays up in the air (js/foemoves_air.js, js/airguard.js), two pages: a guest hangs 8 m over the floor of a
// hall, the host stands on it. Each kind strikes at the guest (never at the host): the mark and the blow are on both pages, the hurt is sent to the guest,
// nothing is left over, and there are no errors. Sound off.
//   COOP_PORT=10167 node tests/coop/air_foe_test.js [brute_normal ...]
const fs = require('fs'), path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = process.env.ROOT ? path.resolve(process.env.ROOT) : path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 10005, N = 5, SHOTS = process.env.SHOTS || '';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), t0 = Date.now();
  const fails = [], check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const q = '&local=1&lat=30&jit=10', room = 'S' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const h = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&host=1&name=Host${q}`);
    await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
    const g = await ch.page(`http://127.0.0.1:${PORT}/coop.html?room=${room}&name=Guest${q}`);
    await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
    // (nothing is drawn but the guest's page, and that only when pictures are asked for - without the guardian, who stands between)
    for (const pg of [h, g]) await pg.eval(`G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); window.__draw = ${pg === g && SHOTS ? 1 : 0}; { const r = G.renderer.render; G.renderer.render = function (s, c) { if (window.__draw) { const b = G.bosses && G.bosses.active; if (b && b.root) b.root.visible = false; return r.apply(this, arguments); } if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; } if (!__draw) G.renderer.compile = () => {}; G.Warm = null; 1`);
    await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1 }; 1');
    await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 180000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    // (kept playing, alive, and where the test wants each of them, looking where it wants them to)
    for (const pg of [h, g]) await pg.eval(`G.game.dev = { god: true, speed: 1 }; G.Coop.noBack = true; window.__at = null; window.__look = null; setInterval(() => { const GM = G.game, P = G.player; if (GM.state === 'paused' || GM.state === 'modal' || GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } if (!P.dead) P.hp = P.stats.maxHp;
      if (window.__at) { P.pos.set(...__at); P.vel.set(0, 0, 0); } if (window.__look) { const x = __look[0] - P.pos.x, z = __look[2] - P.pos.z; P.yaw = Math.atan2(-x, -z); P.pitch = Math.atan2(__look[1] - P.pos.y - 1.6, Math.hypot(x, z)); } }, 15); 1`);
    // a wide flat floor: a guardian's hall, the guardian still and out of the way
    for (const pg of [h, g]) await pg.eval(`G.Run.field = () => 'castle'; G.bosses.forArea = () => G.Run.fixedBoss('castle'); 1`);
    await h.eval(`G.game.area = ${N} - 1; G.game.rewardPending = null; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; 1`);
    await g.eval('G.Coop.fpOk = undefined; G.ui.clearScreen(); G.game.state = "playing"; 1');
    await h.eval(`G.Coop.go(${N}, 'boss'); 1`);
    await g.until(`G.game.area === ${N} && G.game.stage === 'boss' && G.Coop.fpOk !== undefined`, 90000);
    for (const pg of [h, g]) await pg.running(null, 120000);
    for (const pg of [h, g]) await pg.eval(`(() => { const w = G.world, x = w.bossGate ? w.bossGate.x : w.W / 2, z = (w.ledgeZ && !w.slideDoor ? w.ledgeZ - 1 : w.arenaD - 2) + 6.5; __at = [x, w.floorBelow(x, 6, z) + 0.05, z]; return 1; })()`);
    await h.until('G.world._hallOpen === true', 15000).catch(() => {});
    const at = (pg, x, z) => pg.eval(`(() => { const w = G.world, X = w.arenaCenter.x + ${x}, Z = w.arenaCenter.z + ${z}; __at = [X, Math.max(0, w.floorBelow(X, 6, Z)) + 0.05, Z]; return 1; })()`);
    for (const pg of [h, g]) await at(pg, 0, 4);
    await h.until('G.bosses.active && G.game.bossEngaged', 40000); await g.until('G.bosses.active && G.game.bossEngaged', 20000);
    await h.eval(`(() => { const b = G.bosses.active; b.update = () => {}; b.pos.set(G.world.arenaCenter.x, b.pos.y, 6); return 1; })()`);
    for (const pg of [h, g]) await pg.eval(`(() => { window.__saw = {}; const V = G.FoeMoves.V; for (const k of Object.keys(V)) if (/^air/.test(k)) { const f = V[k]; V[k] = function () { __saw[k] = (__saw[k] || 0) + 1; if (k === 'airAim') (window.__who = window.__who || []).push(arguments[1]); return f.apply(this, arguments); }; } return 1; })()`);
    await h.eval(`(() => { window.__sent = []; const n = G.Coop.net, s = n.send; n.send = function (to, m) { if (m && m.t === 'dmg') __sent.push([to, m.a]); return s.apply(this, arguments); }; return 1; })()`);
    const H0 = 8, up = await g.eval(`(() => { const c = G.world.arenaCenter, y = G.world.floorBelow(c.x, 6, c.z + 4), r = G.Air.roof(new THREE.Vector3(c.x, y, c.z + 4), 30), q = Math.min(${H0}, r - y - 2.3); window.__at = [c.x, y + q, c.z + 4]; return q; })()`);
    await at(h, 6, 9); check(up > 4, `the guest hangs ${up.toFixed(1)} m up`); await sleep(3200);
    const EACH = { brute_normal: 'airPush', worm_normal: 'airBreach', ff_sentinel: 'airRay', ff_slag: 'airThrow', ff_icewarden: 'airIce', ff_pikeman: 'airThrow', ff_rockwarden: 'airThrow', ff_rover: 'airCable', ff_mannequin: 'airThrow', ff_scribe: 'airThrow', ff_cloudguard: 'airGust', ff_hookwraith: 'airLock', ff_vulture: 'airLock', ff_voidray: 'airLock', ff_seraph: 'airLock' };
    // (then once more for those that throw something besides: js/foe_throw.js. What is thrown has no mark)
    const TWO = ['brute_normal', 'worm_normal', 'ff_sentinel', 'ff_icewarden', 'ff_rover'];
    await h.eval(`(() => { const MV = G.FoeMoves; window.__thr = false; for (const k in MV.AIRMORE) { const a = MV.AIRMOVE[k], b = MV.AIRMORE[k], ca = a.can, cb = b.can; a.can = function () { return __thr ? null : ca.apply(this, arguments); }; b.can = function () { return __thr ? cb.apply(this, arguments) : null; }; } return 1; })()`);
    for (const pg of [h, g]) await pg.eval('if (G.FieldFoes.MALL) { G.FieldFoes.MALL.SEE.self = () => false; G.FieldFoes.MALL.SEE.others = () => []; } 1');
    const only = process.argv.slice(2);
    for (const [id, thr] of [...Object.keys(EACH).map((k) => [k, false]), ...TWO.map((k) => [k, true])].filter((x) => !only.length || only.includes(x[0]))) {
      await h.eval(`window.__thr = ${thr}; 1`); const show = thr ? 'airThrow' : EACH[id], bare = show === 'airThrow';
      for (const pg of [h, g]) await pg.eval('Object.keys(__saw).forEach((k) => delete __saw[k]); window.__who = []; 1');
      await h.eval(`(() => { if (window.T && !T.removed) { T.alive = false; T.remove(); T.removed = true; } for (const e of G.enemies.list) { e.alive = false; e.remove(); e.removed = true; } const c = G.world.arenaCenter, e = (window.T = G.enemies.spawn(G.ENEMY_BY_ID['${id}'], 1, new THREE.Vector3(c.x, 0.05, c.z - 3), { noLoot: true })); Object.assign(e, { maxHp: 5e6, hp: 5e6, ignoreCount: true, noReward: true, aware: true }); if (e.flyer || e.hover) e.pos.y = 8; __sent.length = 0; clearInterval(window.__go); window.__go = setInterval(() => { e.hp = e.maxHp; e.spotT = 9; e._spotBy = 1; }, 20); return 1; })()`);
      await h.until('__sent.some((x) => x[0] === 1) && (__saw.airLock || __saw.airThrow)', 40000).catch(() => {}); await g.until(`__saw['${show}'] && (${bare} || __saw.airLock)`, 5000).catch(() => {}); await sleep(500);   // (the guest's page may be some moments behind)
      const a = JSON.parse(await h.eval('JSON.stringify([__saw, __who, __sent])')), b = JSON.parse(await g.eval('JSON.stringify([__saw, __who])'));
      check((bare ? !a[0].airAim && !b[0].airAim : a[0].airAim >= 1 && b[0].airAim >= 1 && b[0].airLock >= 1) && b[0][show] >= 1 && a[0][show] >= 1, `${id}${thr ? ' (thrown)' : ''}: ${bare ? 'no mark, and what is thrown' : 'the mark and the blow'} on both pages (host ${JSON.stringify(a[0])}, guest ${JSON.stringify(b[0])})`);
      check(a[2].some((x) => x[0] === 1) && b[1].every((w) => w === 1), `  at the guest, and the guest is hurt (${JSON.stringify(a[2].slice(0, 3))}, aimed at ${[...new Set(b[1])]})`);
    }
    await h.eval('clearInterval(__go); if (!T.removed) { T.alive = false; T.remove(); T.removed = true; } 1'); await sleep(3500);
    const rest = await g.eval('G.Air.marks().length + G.FoeMoves.airLive.length'); check(rest === 0, `nothing of it left on the guest's page (${rest})`);
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 2).join(' | ').slice(0, 400));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 2).join(' | ').slice(0, 400));
  } catch (e) { fails.push('the test itself'); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(`${Math.round((Date.now() - t0) / 1000)} s`);
  console.log(fails.length ? `\nFOE SHOW TEST FAILED (${fails.length})\n  ` + fails.join('\n  ') : '\nFOE SHOW TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
