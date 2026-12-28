'use strict';
// The elite hunt (js/hunt.js) on three pages: the host, a guest, and one who comes in halfway. Sound off.
//  1. the same guardians on both pages (two, or three from area 15 on), as tough, as big, their bars over them; none across the top;
//  2. all up as the area begins (nobody near them): each rises once on every page, the hunt's heading and bell once on each page;
//  3. awake it goes for the guest, and its blows reach that guest; on both pages it stands in the same place, on its own ground;
//  3b. held still on the host (a stun in the middle of a move): its warnings go out on the guest's page too, and the guest's bar shows
//     it held (the stun on its copy, the 隙 word over the bar), gone again when it is free;
//  4. one coming in halfway sees the same guardians;
//  5. one felled by a guest: gone on every page; each one felled pays every player its share of H.PAY; no chest on any page;
//  6. the last one down: clear on every page, the same reward, the gates open; no errors.
//   COOP_PORT=9590 node tests/coop/hunt_sync_test.js
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..');
const PORT = +process.env.COOP_PORT || 9590;
// (what each page tells, counted. The bell: the hunt's own - some of the guardians ring one in their moves)
const SPY = `(() => { if (window.__rc) return 1; const U = G.ui, R = window.__rc = { banner: [], toast: [], feed: [] };
  for (const k of ['banner', 'toast', 'feed']) { const f = U[k]; U[k] = function (a, b) { R[k].push(String(a) + '|' + String(b || '')); return f.apply(U, arguments); }; }
  const iv = setInterval(() => { if (!G.Hunt || !G.combat || !G.combat.damagePlayer) return; clearInterval(iv); const r0 = G.Hunt.rise; window.__rise = 0; window.__h = 0; window.__bell = 0; G.Hunt.rise = function () { window.__rise++; return r0.apply(this, arguments); }; const b0 = G.sfx.bell; if (b0) G.sfx.bell = function () { if (/cueTick/.test(new Error().stack)) window.__bell++; return b0.apply(this, arguments); }; const d0 = G.combat.damagePlayer; G.combat.damagePlayer = function () { if (!(G.Coop && G.Coop.swap)) window.__h++; return d0.apply(this, arguments); }; }, 5);
  return 1; })()`;
const READ = `new Promise((res) => requestAnimationFrame(() => { const GM = G.game, P = G.player, top = document.getElementById('boss');
  res(JSON.stringify({ at: Date.now(), time: GM.time, cleared: !!GM.areaCleared, rp: GM.rewardPending ? [GM.rewardPending.reward, GM.rewardPending.k] : null, exits: G.world.exits.map((x) => !!x.open),
    f: G.bosses.list.filter((b) => b && b.hu && !b._gone && !b.dead).map((b) => ({ i: b.mbI | 0, k: b.def.id, hp: Math.round(b.hp), max: Math.round(b.maxHp), x: +b.pos.x.toFixed(1), z: +b.pos.z.toFixed(1), s: +b.root.scale.x.toFixed(2), r: +b.main.hitW[0].r.toFixed(2), bar: !!(b.main.showBar && b.main.hunt), awake: !!b.hu.awake, c: b.hu.c ? [b.hu.c.x, b.hu.c.z] : null, in: G.Hunt.inside(b, b.pos.x, b.pos.z) })).sort((a, b) => a.i - b.i),
    top: !top || top.classList.contains('hidden'), ch: G.world.interactables.filter((i) => i.type === 'chest').map((i) => [+i.pos.x.toFixed(1), +i.pos.z.toFixed(1)]), hits: window.__h || 0, rises: window.__rise || 0, bell: window.__bell || 0, pos: [P.pos.x, P.pos.z], rc: window.__rc || null, coins: GM.run.coins, pay: G.Hunt.payOf(GM.area) })); }))`;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const rd = async (pg) => JSON.parse(await pg.eval(READ));
  try {
    const q = '&local=1&lat=60&jit=30', room = 'H' + Math.random().toString(36).slice(2, 6).toUpperCase();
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
    const N = 16;
    for (const pg of [h, g]) await pg.eval('G.Coop.fpOk = undefined; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = "playing"; window.__rise = 0; window.__bell = 0; if (window.__rc) window.__rc.banner.length = 0; 1');
    await h.eval(`G.game.area = ${N - 1}; G.game.transitioning = false; G.Coop.go(${N}, 'elite'); 1`);
    for (const pg of [h, g]) { await pg.until(`G.game.area === ${N} && G.game.stage === 'elite'`, 120000); await pg.running(undefined, 120000); }
    await g.until('G.Coop.fpOk !== undefined', 60000).catch(() => {});
    const pin = (pg, x, z) => pg.eval(`(() => { clearInterval(window.__pin); window.__pin = setInterval(() => { const P = G.player, w = G.world; ${x === null ? 'P.pos.set(w.spawn.x, w.spawn.y + 0.1, w.spawn.z);' : `P.pos.set(${x}, Math.max(0, w.floorBelow(${x}, 3, ${z})) + 0.05, ${z});`} P.vel.set(0, 0, 0); }, 30); return 1; })()`);
    await pin(h, null); await pin(g, null);
    await h.until('G.bosses.list.filter((b) => b && b.hu).length >= 3', 20000).catch(() => {});
    await g.until('G.bosses.list.filter((b) => b && b.hu).length >= 3', 20000).catch(() => {});
    await sleep(1500);
    const key = (r) => JSON.stringify(r.f.map((e) => [e.i, e.k, e.max, e.s, e.r, e.bar]));
    let A = await rd(h), B = await rd(g);
    // (three to an area this deep, fewer where its ground is broad enough for fewer only: hunt.js O.placed)
    const N3 = await h.eval('G.game.objective.placed');
    check(await g.eval('G.Coop.fpOk') === true && N3 >= 2 && A.f.length === N3 && new Set(A.f.map((e) => e.k)).size === N3, `the hunt: the same area, ${N3} different guardians (${A.f.map((e) => e.k)})`);
    check(key(A) === key(B), `the same guardians on both pages, as tough and as big, their bars over them (${key(B)} / ${key(A)})`);
    check(A.top && B.top, 'no guardian bar across the top on either page');
    check(A.f.every((e, i) => B.f[i] && Math.hypot(e.x - B.f[i].x, e.z - B.f[i].z) < 4), `in the same places (on the move, read a moment apart) (${JSON.stringify(B.f.map((e) => [e.x, e.z]))} / ${JSON.stringify(A.f.map((e) => [e.x, e.z]))})`);
    check(A.f.every((e) => e.awake) && B.f.every((e) => e.awake), `all up as the area begins, nobody near them, on both pages (${A.f.map((e) => e.awake ? 1 : 0)} / ${B.f.map((e) => e.awake ? 1 : 0)})`);
    // ---- the guest walks onto the first one's ground ----
    // (a place on the first one's ground, 3 to 6 m from where it stands)
    const t = A.f[0], spot = JSON.parse(await h.eval(`(() => { const b = G.bosses.list.find((q) => q && q.hu && (q.mbI | 0) === ${t.i}), c = b.pos; for (let r = 6; r >= 3; r -= 0.5) for (let a = 0; a < 6.28; a += 0.2) { const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r; if (G.Hunt.inside(b, x, z)) return JSON.stringify([x, z]); } return JSON.stringify([c.x + 2, c.z]); })()`));
    // (the host unseen meanwhile: the guardians go for the guest, as foes go for one they see - coop/host.js pick)
    await h.eval('clearInterval(window.__hid); window.__hid = setInterval(() => { G.player.smokeT = 1; }, 100); 1');
    await pin(g, spot[0], spot[1]); await g.eval('window.__h = 0; 1');
    await sleep(9500);
    A = await rd(h); B = await rd(g);
    const cue = (r) => r.rc.banner.filter((b) => b.startsWith('精鋭狩り|') && b.includes('来る')).length;
    check(A.rises === N3 && B.rises === N3, `each rose once on each page (${B.rises} / ${A.rises})`);
    check(cue(A) === 1 && cue(B) === 1 && A.bell === 1 && B.bell === 1, `the hunt's heading and bell once on each page (heading ${cue(B)} / ${cue(A)}, bell ${B.bell} / ${A.bell})`);
    const dg = Math.hypot(A.f[0].x - spot[0], A.f[0].z - spot[1]);
    check(dg < 12, `awake it goes for the guest (${dg.toFixed(1)} m)`);
    check(B.hits > 0, `its blows reach that guest (${B.hits})`);
    check(Math.hypot(A.f[0].x - B.f[0].x, A.f[0].z - B.f[0].z) < 2.5 && A.f[0].in, 'in the same place on both pages while it fights, on its own ground');
    // ---- held in the middle of a move, on the host ----
    {
      const H = await h.eval(`(async () => { const b = G.bosses.list.find((q) => q && q.hu && (q.mbI | 0) === ${t.i}); const mine = () => G.fx.teleAll().filter((o) => o.active && o.mbOwner === b && o.ml - o.t > 0.9);
        for (let k = 0; k < 40 && !mine().length; k++) { if (!b.act && b.cd > 0.3) b.cd = 0.2; await new Promise((r) => setTimeout(r, 100)); }
        const at = mine().map((o) => [o.m.position.x, o.m.position.z]); for (const p of b.parts) { p.stunImmuneUntil = 0; p.stunRes = 0; }
        G.combat.stun(b.main, 2.5); await new Promise((r) => setTimeout(r, 120));
        return JSON.stringify({ at, held: b.hu.cc || 0, act: !!b.act, left: mine().length });
      })()`).then(JSON.parse);
      await sleep(700);
      // (the word over the bar is put there by the page's own next frames: looked for over a second, the hold is a longer one. A bar is
      // only there for a foe in front of the camera, over its head: that guest looks at it, up at one that stands close)
      const Gs = JSON.parse(await g.eval(`(async () => JSON.stringify(await (async () => { const b = G.bosses.list.find((q) => q && q.hu && (q.mbI | 0) === ${t.i}), m = b && b.main, bar = () => m && m.bar && m.bar.el;
        for (let k = 0; k < 10 && !(bar() && bar().querySelector('.hn .op')); k++) { const P = G.player; P.yaw = Math.atan2(-(b.pos.x - P.pos.x), -(b.pos.z - P.pos.z)); P.pitch = Math.atan2(m.pos.y + m.height - G.camera.position.y, Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z)) * 0.8; await new Promise((r) => setTimeout(r, 100)); }
        const el = bar();
        const left = ${JSON.stringify(H.at)}.filter(([x, z]) => G.fx.teleAll().some((o) => o.active && Math.hypot(o.m.position.x - x, o.m.position.z - z) < 0.3)).length;
        return { stun: m ? +(m.st.stun || 0).toFixed(2) : -1, chip: !!(el && el.querySelector('.hn .op')), icon: el ? el.querySelector('.st').textContent : '', left }; })()))()`));
      check(H.held === 1 && !H.act && H.left === 0, `held on the host in the middle of a move: the move put away, its warnings out (${JSON.stringify(H)})`);
      check(Gs.left === 0, `its warnings gone on the guest's page too (${H.at.length} warnings, ${Gs.left} left)`);
      check(Gs.stun > 0 && Gs.chip, `the guest's bar shows it held: the stun on its copy, 隙 over the bar (${JSON.stringify(Gs)})`);
      await sleep(3200);
      const G2 = JSON.parse(await g.eval(`JSON.stringify((() => { const b = G.bosses.list.find((q) => q && q.hu && (q.mbI | 0) === ${t.i}), m = b && b.main, el = m && m.bar && m.bar.el; return { stun: m ? +(m.st.stun || 0).toFixed(2) : -1, chip: !!(el && el.querySelector('.hn .op')) }; })())`));
      check(!(G2.stun > 0) && !G2.chip, `free again: gone from the guest's bar (${JSON.stringify(G2)})`);
    }
    await h.eval('clearInterval(window.__hid); G.player.smokeT = 0; 1');
    // ---- one comes in halfway ----
    const t3 = await guest('Third');
    await t3.until(`window.G && G.Coop && G.Coop.id >= 2 && G.game.run && G.world && G.game.area === ${N} && G.Coop.fpOk !== undefined && !G.game._warming`, 240000); // (off takes G.Warm away: not while its first black still needs it)
    await t3.eval(off); await t3.running(undefined, 120000); await t3.eval(KEEP); await sleep(2500);
    { const a = await rd(h), c = await rd(t3); check(JSON.stringify(a.f.map((e) => [e.i, e.k, e.s])) === JSON.stringify(c.f.map((e) => [e.i, e.k, e.s])), `come in halfway: the same guardians (${c.f.map((e) => e.k)} / ${a.f.map((e) => e.k)})`); }
    // ---- every kind of foe as big on a guest's page as on the host's ----
    await h.eval(`(() => { const s = G.world.spawn; window.__sz = []; for (const id of ['brute_normal', 'hound_elder', 'ff_icewarden', 'imp_normal', 'ff_voidray']) { const d = G.ENEMY_BY_ID[id]; if (!d) continue; for (const elite of [false, true]) window.__sz.push(G.enemies.spawn(d, 5, new THREE.Vector3(s.x, s.y, s.z), { elite, scale: 1.1 })); } return 1; })()`);
    await sleep(1500);
    { const q2 = (pg) => pg.eval('JSON.stringify(G.enemies.list.filter((e) => e._nid && !e.boss).map((e) => [e._nid, e.def.id, e.elite ? 1 : 0, +e.height.toFixed(2), +e.radius.toFixed(2)]).sort((a, b) => a[0] - b[0]))');
      const a = JSON.parse(await q2(h)), c = JSON.parse(await q2(g)); const same = a.length >= 8 && a.length === c.length && a.every((x, i) => x[0] === c[i][0] && Math.abs(x[3] - c[i][3]) < 0.03 && Math.abs(x[4] - c[i][4]) < 0.03);
      check(same, `every kind as tall and as broad on both pages (${same ? a.length : JSON.stringify(c) + ' / ' + JSON.stringify(a)})`);
      await h.eval('for (const e of window.__sz) { e.alive = false; e.remove(); e.removed = true; } 1'); await sleep(500); }
    // ---- felled by the guest ----
    const pgs = [h, g, t3], ch0 = [], co0 = []; for (const pg of pgs) { const x = await rd(pg); ch0.push(x.ch.length); co0.push(x.coins); }
    const fell = async (i) => { for (let k = 0; k < 16; k++) { await g.eval(`(() => { const b = G.bosses.list.find((q) => q && q.hu && (q.mbI | 0) === ${i} && !q.dead); if (b) G.combat.damageEnemy(b.main, 1e7, { src: 'bullet', pos: b.main.centerPos() }); return 1; })()`); await sleep(500); if (!(await rd(h)).f.some((e) => e.i === i)) break; } await sleep(4200); };
    await fell(A.f[0].i);
    // (its coins fly to you one by one, slower where the pages get few frames: counted once none is on its way)
    for (const pg of pgs) await pg.until("!G.combat.pickups.some((p) => p.kind === 'coin')", 8000).catch(() => {});
    { const r = []; for (const pg of pgs) r.push(await rd(pg));
      check(r.every((x) => !x.f.some((e) => e.i === A.f[0].i) && x.f.length === N3 - 1), `the one felled by the guest is gone on every page (${r.map((x) => x.f.length)})`);
      check(r.every((x, i) => x.ch.length === ch0[i]) && r.every((x) => !x.cleared), `no chest, not cleared (${r.map((x, i) => x.ch.length - ch0[i])})`);
      check(r.every((x, i) => x.coins - co0[i] >= x.pay * 0.95), `every player is paid for it (${r.map((x, i) => Math.round(x.coins - co0[i]))}, a share ${Math.round(r[0].pay)})`); }
    for (const e of (await rd(h)).f) await fell(e.i);
    await sleep(1500);
    { const r = []; for (const pg of pgs) r.push(await rd(pg));
      check(r.every((x) => x.cleared && !x.f.length), 'the last one down: clear on every page');
      check(r.every((x, i) => x.ch.length === ch0[i]), `no chest on any page (${r.map((x, i) => x.ch.length - ch0[i])})`);
      check(r[0].rp && r.every((x) => JSON.stringify(x.rp) === JSON.stringify(r[0].rp)), `the same reward (${r.map((x) => JSON.stringify(x.rp)).join(' / ')})`);
      check(r.every((x) => x.exits.some(Boolean) && JSON.stringify(x.exits) === JSON.stringify(r[0].exits)), 'the gates open alike'); }
    const errs = [...h.errs.map((e) => 'host: ' + e), ...g.errs.map((e) => 'guest: ' + e), ...t3.errs.map((e) => 'newcomer: ' + e)];
    check(!errs.length, 'no errors ' + errs.slice(0, 4).join(' | ').slice(0, 2000));
  } catch (e) { console.error(e); fails.push(String(e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nHUNT SYNC TEST FAILED (${fails.length})` : '\nHUNT SYNC TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
