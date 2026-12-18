'use strict';
// The elite hunt (js/hunt.js) on three pages: the host, a guest, and one who comes in halfway. Sound off.
//  1. the same great foes on both pages, as many and as tough, one 覇者 among them, dressed alike;
//  2. they all wake as the area begins (hunt.js, 2026-12-18), together - rising on every page, the hunt's heading and bell once on each;
//  3. awake they go for the guest, and their blows reach that guest;
//  4. one coming in halfway sees the same foes, awake, dressed, not rising again;
//  5. the 覇者 falls to a guest: its chest on every page, at the same place;
//  6. the last one down: clear on every page, the same reward, the gates open; no errors.
//   COOP_PORT=9590 node tests/coop/hunt_sync_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9590;
// (what each page tells, counted)
const SPY = `(() => { if (window.__rc) return 1; const U = G.ui, R = window.__rc = { banner: [], toast: [], feed: [] };
  for (const k of ['banner', 'toast', 'feed']) { const f = U[k]; U[k] = function (a, b) { R[k].push(String(a) + '|' + String(b || '')); return f.apply(U, arguments); }; }
  const iv = setInterval(() => { if (!G.Hunt || !G.combat || !G.combat.damagePlayer) return; clearInterval(iv); const r0 = G.Hunt.rise; window.__rise = 0; window.__h = 0; window.__riseAt = []; window.__bell = 0; G.Hunt.rise = function () { window.__rise++; window.__riseAt.push(performance.now()); return r0.apply(this, arguments); }; const b0 = G.sfx.bell; if (b0) G.sfx.bell = function () { window.__bell++; return b0.apply(this, arguments); }; const d0 = G.combat.damagePlayer; G.combat.damagePlayer = function () { if (!(G.Coop && G.Coop.swap)) window.__h++; return d0.apply(this, arguments); }; }, 5);
  return 1; })()`;
const READ = `new Promise((res) => requestAnimationFrame(() => { const GM = G.game, P = G.player;
  res(JSON.stringify({ at: Date.now(), time: GM.time, cleared: !!GM.areaCleared, rp: GM.rewardPending ? [GM.rewardPending.reward, GM.rewardPending.k] : null, exits: G.world.exits.map((x) => !!x.open),
    f: G.enemies.list.filter((e) => e.alive && e.hunt && e._nid).map((e) => ({ id: e._nid, k: e.def.id, t: e.hunt, hp: Math.round(e.hp), max: e.maxHp, x: +e.pos.x.toFixed(1), z: +e.pos.z.toFixed(1), h: +e.height.toFixed(2), rise: e._riseT !== undefined, awake: !!(e.lair && e.lair.awake), rg: e.def.range || 0 })).sort((a, b) => a.id - b.id),
    ch: G.world.interactables.filter((i) => i.type === 'chest').map((i) => [+i.pos.x.toFixed(1), +i.pos.z.toFixed(1)]), hits: window.__h || 0, rises: window.__rise || 0, riseSpan: window.__riseAt && window.__riseAt.length ? Math.max(...window.__riseAt) - Math.min(...window.__riseAt) : -1, bell: window.__bell || 0, pos: [P.pos.x, P.pos.z], rc: window.__rc || null })); }))`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const rd = async (pg) => JSON.parse(await pg.eval(READ));
  const J = async (p, js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
  try {
    const q = '&local=1&lat=60&jit=30', room = 'H' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const guest = async (name) => {
      const pg = await ch.page('about:blank');
      await pg.send('Page.addScriptToEvaluateOnNewDocument', { source: `(function () { const iv = setInterval(function () { if (window.G && G.ui && G.ui.feed && G.ui.banner && G.ui.toast) { clearInterval(iv); ${SPY}; } }, 2); })();` });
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
    const N = 10;
    for (const pg of [h, g]) await pg.eval('G.Coop.fpOk = undefined; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = "playing"; window.__rise = 0; window.__riseAt = []; window.__bell = 0; if (window.__rc) window.__rc.banner.length = 0; 1');
    await h.eval(`G.game.area = ${N - 1}; G.game.transitioning = false; G.Coop.go(${N}, 'elite'); 1`);
    for (const pg of [h, g]) { await pg.until(`G.game.area === ${N} && G.game.stage === 'elite'`, 120000); await pg.running(undefined, 120000); }
    await g.until('G.Coop.fpOk !== undefined', 60000).catch(() => {});
    const pin = (pg, x, z, r) => pg.eval(`(() => { clearInterval(window.__pin); window.__pin = setInterval(() => { const P = G.player, w = G.world; ${x === null ? 'P.pos.set(w.spawn.x, w.spawn.y + 0.1, w.spawn.z);' : `P.pos.set(${x}, w.navFloor(${x}, ${z}, 50) + 0.05, ${z});`} P.vel.set(0, 0, 0); }, 30); return 1; })()`);
    await pin(h, null); await pin(g, null); await sleep(2500);
    const key = (r) => JSON.stringify(r.f.map((e) => [e.id, e.k, e.t, e.max]));
    let A = await rd(h), B = await rd(g);
    check(await g.eval('G.Coop.fpOk') === true && A.f.length === 3 && A.f.filter((e) => e.t === 2).length === 1, `the hunt: the same area, three great foes, one 覇者 (${A.f.length})`);
    check(key(A) === key(B), `the same foes, dressed and as tough on both pages (${key(B)} / ${key(A)})`);
    check(A.f.every((e, i) => B.f[i] && Math.hypot(e.x - B.f[i].x, e.z - B.f[i].z) < 2.5 && Math.abs(e.h - B.f[i].h) < 0.05), `in the same places, as tall (${JSON.stringify(B.f.map((e) => [e.x, e.z, e.h]))} / ${JSON.stringify(A.f.map((e) => [e.x, e.z, e.h]))})`);
    // ---- all awake as the area begins, on every page at once ----
    const cue = (r) => r.rc.banner.filter((b) => b.startsWith('精鋭狩り|') && b.includes('目覚めた')).length;
    check(A.f.every((e) => e.awake), `all awake as the area begins, nobody near them (${A.f.map((e) => e.awake ? 1 : 0)})`);
    check(A.rises === A.f.length && B.rises === A.rises, `each rises once on both pages (${B.rises} / ${A.rises} of ${A.f.length})`);
    check(A.riseSpan >= 0 && A.riseSpan < 500 && B.riseSpan >= 0 && B.riseSpan < 1000, `together (host ${Math.round(A.riseSpan)} ms, guest ${Math.round(B.riseSpan)} ms between the first and the last)`);
    // ---- the guest away from the start, 9 m from where one of them lay (the gravity pull below holds it there) ----
    const first = A.f.find((e) => e.t === 1);
    const spot = await J(h, `const e = G.enemies.list.find((x) => x._nid === ${first.id}), w = G.world, o = e.lair.home; for (let a = 0; a < 6.28; a += 0.3) { const x = o.x + Math.sin(a) * 9, z = o.z + Math.cos(a) * 9, y = w.navFloor(x, z, o.y + 0.5); if (Math.abs(y - o.y) < 0.6 && G.enemies.walkOk(x, z, o.y)) return [x, z, y]; } return [o.x + 4, o.z, o.y];`);
    await g.eval(`(() => { clearInterval(window.__pin); window.__pin = setInterval(() => { const P = G.player; P.pos.set(${spot[0]}, ${spot[2]} + 0.05, ${spot[1]}); P.vel.set(0, 0, 0); }, 30); window.__h = 0; return 1; })()`);
    await sleep(9500);
    A = await rd(h); B = await rd(g);
    // (the hunt's heading and bell wait for the area's own heading to go: hunt.js cue - looked at here, a while after the rising)
    check(cue(A) === 1 && cue(B) === 1 && A.bell === 1 && B.bell === 1, `the hunt's heading and bell once on each page (heading ${cue(B)} / ${cue(A)}, bell ${B.bell} / ${A.bell})`);
    // (within 6 m, or within its reach: since 2026-12-18 a body that shoots from afar can be one of them)
    const near = A.f.filter((e) => e.awake).map((e) => [Math.hypot(e.x - spot[0], e.z - spot[1]), Math.max(6, e.rg)]);
    check(near.some((d) => d[0] < d[1]), `awake they go for the guest (${JSON.stringify(near.map((d) => [+d[0].toFixed(1), d[1]]))} m, reach)`);
    check(B.hits > 0, `their blows reach that guest (${B.hits})`);
    check(A.f.every((e, i) => B.f[i] && Math.hypot(e.x - B.f[i].x, e.z - B.f[i].z) < 2.5), 'in the same places on both pages while they fight');
    // ---- what a foe does to that guest besides the damage: slowed, while the host is slowed for longer itself ----
    await g.eval('G.player.st.slow = 0; G.player.st.slowLv = 0; window.__sl = [0, 0]; setInterval(() => { const s = G.player.st; if (s.slow > __sl[0]) __sl = [s.slow, s.slowLv]; }, 20); 1');
    await h.eval(`(() => { const P = G.player; P.st.slow = 9; P.st.slowLv = 3; window.__did = 0; for (const e of G.enemies.list) { if (!e.alive || !e.hunt) continue; const p0 = e.physics; e.physics = function () { if (!window.__did && G.Coop.swap) { window.__did = 1; P.st.slow = Math.max(P.st.slow || 0, 1.5); P.st.slowLv = Math.max(P.st.slowLv || 1, 2); } return p0.apply(this, arguments); }; } return 1; })()`);
    await sleep(1500);
    { const did = await h.eval('window.__did'), hs = JSON.parse(await h.eval('JSON.stringify([G.player.st.slow, G.player.st.slowLv])')), gs = JSON.parse(await g.eval('JSON.stringify(__sl)'));
      check(did && gs[0] > 1 && gs[0] <= 1.5 && gs[1] === 2, `a foe slows the guest: told for how long and how much, whatever slows the host (${gs})`);
      check(hs[0] > 5 && hs[1] === 3, `the host's own slow is as it was (${hs})`); await h.eval('G.player.st.slow = 0; 1'); }
    // ---- 重力: the warning on the guest's own screen, the pull with its speed, and then a rest - whatever the host had of it before ----
    await h.eval('(() => { const D = G.Depth, s0 = D.gravShow; window.__gv = 0; D.gravShow = function () { window.__gv++; return s0.apply(this, arguments); }; const P = G.player; P.pullSpd = 4.5 / 0.4; P.faCageR = 2; return 1; })()');
    await g.eval('(() => { const D = G.Depth, s0 = D.gravShow; window.__gv = 0; window.__pl = [0, 0]; D.gravShow = function () { window.__gv++; return s0.apply(this, arguments); }; setInterval(() => { const P = G.player; if (P.pullT > 0) __pl = [P.pullT, P.pullSpd || 0]; }, 15); return 1; })()');
    await h.eval(`(() => { const e = G.enemies.list.find((x) => x.alive && x._nid === ${first.id}), hm = e.lair.home, ph = e.physics; e.mut = Object.assign({}, e.mut, { gravity: true }); Object.defineProperty(e, 'hasLOS', { get: () => true, set() {}, configurable: true });
      e.physics = function () { const r = ph.apply(this, arguments); this.pos.copy(hm); return r; }; clearInterval(window.__mt); window.__mt = setInterval(() => { if (!e.gravWarn) e.mutT = 0; }, 50); return 1; })()`);
    await sleep(6000);
    { const gg = JSON.parse(await g.eval('JSON.stringify([__gv, __pl])')), hh = await h.eval('__gv');
      check(gg[0] === 1 && hh === 0, `the gravity pull warns the guest on its own screen, once in its rest (guest ${gg[0]}, host ${hh})`);
      check(gg[1][1] > 5, `and draws it in (${gg[1]})`); await h.eval('clearInterval(window.__mt); 1'); }
    // ---- one comes in halfway ----
    const t3 = await guest('Third');
    await t3.until(`window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.world && G.game.area === ${N} && G.Coop.fpOk !== undefined`, 240000);
    await t3.eval(off); await t3.running(undefined, 120000); await t3.eval(KEEP); await sleep(2500);
    { const a = await rd(h), c = await rd(t3); check(JSON.stringify(a.f.map((e) => [e.id, e.k, e.t])) === JSON.stringify(c.f.map((e) => [e.id, e.k, e.t])), `come in halfway: the same great foes, dressed (${c.f.length} / ${a.f.length})`); check(c.f.every((e) => !e.rise), 'none of them rising again'); }
    // ---- every kind as big on a guest's page as on the host's (a kind's own size was counted twice there) ----
    await h.eval(`(() => { const s = G.world.spawn; window.__sz = []; for (const id of ['brute_normal', 'hound_elder', 'ff_icewarden', 'imp_normal', 'ff_voidray']) { const d = G.ENEMY_BY_ID[id]; if (!d) continue; for (const elite of [false, true]) window.__sz.push(G.enemies.spawn(d, 5, new THREE.Vector3(s.x, s.y, s.z), { elite, scale: 1.1 })); } return 1; })()`);
    await sleep(1500);
    { const q = (pg) => pg.eval('JSON.stringify(G.enemies.list.filter((e) => e._nid && !e.hunt).map((e) => [e._nid, e.def.id, e.elite ? 1 : 0, +e.height.toFixed(2), +e.radius.toFixed(2)]).sort((a, b) => a[0] - b[0]))');
      const a = JSON.parse(await q(h)), c = JSON.parse(await q(g)); const same = a.length >= 8 && a.length === c.length && a.every((x, i) => x[0] === c[i][0] && Math.abs(x[3] - c[i][3]) < 0.03 && Math.abs(x[4] - c[i][4]) < 0.03);
      check(same, `every kind as tall and as broad on both pages (${same ? a.length : JSON.stringify(c) + ' / ' + JSON.stringify(a)})`);
      await h.eval('for (const e of window.__sz) { e.alive = false; e.remove(); e.removed = true; } 1'); await sleep(500); }
    // ---- felled by the guest ----
    const pgs = [h, g, t3], ch0 = []; for (const pg of pgs) ch0.push((await rd(pg)).ch.length);
    const fell = async (id) => { for (let k = 0; k < 12; k++) { await g.eval(`(() => { const e = G.enemies.list.find((x) => x._nid === ${id} && x.alive); if (e) G.combat.damageEnemy(e, 1e7, { src: 'bullet', pos: e.centerPos() }); return 1; })()`); await sleep(500); if (!(await rd(h)).f.some((e) => e.id === id)) break; } await sleep(900); };
    const king = A.f.find((e) => e.t === 2); await fell(king.id);
    { const r = []; for (const pg of pgs) r.push(await rd(pg));
      check(r.every((x) => !x.f.some((e) => e.id === king.id)), 'the 覇者 felled by the guest lies on every page');
      check(r.every((x, i) => x.ch.length === ch0[i] + 1), `its chest on every page (${r.map((x, i) => x.ch.length - ch0[i])})`);
      const last = r.map((x) => JSON.stringify(x.ch[x.ch.length - 1])); check(r.every((x) => { const p = x.ch[x.ch.length - 1], q = r[0].ch[r[0].ch.length - 1]; return p && q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.2; }), `at the same place (${last.join(' ')})`); }
    for (const e of (await rd(h)).f) await fell(e.id);
    await sleep(1500);
    { const r = []; for (const pg of pgs) r.push(await rd(pg));
      check(r.every((x) => x.cleared && !x.f.length), 'the last one down: clear on every page');
      check(r[0].rp && r.every((x) => JSON.stringify(x.rp) === JSON.stringify(r[0].rp)), `the same reward (${r.map((x) => JSON.stringify(x.rp)).join(' / ')})`);
      check(r.every((x) => x.exits.some(Boolean) && JSON.stringify(x.exits) === JSON.stringify(r[0].exits)), 'the gates open alike'); }
    const errs = [...h.errs.map((e) => 'host: ' + e), ...g.errs.map((e) => 'guest: ' + e), ...t3.errs.map((e) => 'newcomer: ' + e)];
    check(!errs.length, 'no errors ' + errs.slice(0, 4).join(' | ').slice(0, 2000));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nHUNT SYNC TEST FAILED (${fails.length})` : '\nHUNT SYNC TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
