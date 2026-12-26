'use strict';
// What a foe's older attacks (js/enemies.js, js/fieldfoes*.js) show and sound as they strike is on a guest's page too (js/foemoves.js MV.seen, MV.C),
// two pages: the host and a guest who stands by. Sound off.
//  1. a slam, a gust, a breath of fire and a hook on a chain, let go at the host: the guest's page draws them and hears them;
//  2. the fire is put out with the one who breathes it: put down in the middle of it, frozen in the middle of it, there is no more of it a moment later;
//  3. of the newer moves two that are jumped (the sentinel's ring of light, the rover's low beam) come to the guest with the height they are jumped at;
//  4. no errors on either page.
//   COOP_PORT=10005 node tests/coop/foe_show_test.js      (ROOT=<another copy of the game>; SHOTS=<folder>: pictures of the guest's page as well, nothing but the scene on them; COOP_W=1280 COOP_H=720 for their size)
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
    // what the guest's page draws and sounds, told apart by name (a flame by its colour as well: the hall's own torches are not the foe's); and what of the host's blows is sent to it
    await g.eval(`(() => { window.__saw = {}; const see = (o, nm, ks) => { for (const k of ks) { const f = o[k]; if (typeof f !== 'function') throw new Error('no ' + nm + k); o[k] = function () { if (k !== 'flameLick' || arguments[4] === 0xff7020) __saw[nm + k] = (__saw[nm + k] || 0) + 1; return f.apply(this, arguments); }; } };
      see(G.fx, 'fx.', ['flameLick', 'debris', 'dust', 'decal', 'sparks']); see(G.vfx, 'vfx.', ['fan', 'nova', 'hold', 'breath']); see(G.sfx, 'sfx.', ['explosion', 'whoosh', 'fire']); return 1; })()`);
    await h.eval(`(() => { window.__sent = []; const n = G.Coop.net, s = n.send; n.send = function (to, m) { if (m && m.t === 'dmg') __sent.push([to, m.a, m.j]); return s.apply(this, arguments); }; return 1; })()`);

    // the foe `id` alone in the hall, letting go its move `mv` at the one asked for (0: the host, 1: the guest); each time it begins one, __n goes up
    const foe = async (id, mv, aim, far) => {
      await h.eval(`(() => { clearInterval(window.__go); if (window.T && !T.removed) { T.alive = false; T.remove(); T.removed = true; } for (const e of G.enemies.list) { e.alive = false; e.remove(); e.removed = true; } if (G.combat.purgeHostile) G.combat.purgeHostile(); return 1; })()`);
      await sleep(700); await g.eval('__saw = {}; 1');
      await h.eval(`(() => { const c = G.world.arenaCenter, e = window.T = G.enemies.spawn(G.ENEMY_BY_ID['${id}'], 1, new THREE.Vector3(c.x, 0.05, c.z + 4 - ${far}), { noLoot: true }); Object.assign(e, { maxHp: 5e6, hp: 5e6, ignoreCount: true, noReward: true, aware: true }); __sent.length = 0; window.__n = 0; window.__stop = false; let was = null;
        window.__go = setInterval(() => { if (!e.alive) return; e.hp = e.maxHp; e.spotT = 9; e._spotBy = ${aim}; if (e.atkCd > 0.4) e.atkCd = 0.4; if (__stop) e.atkCd = 9; if (e._mv) { e._mv.force = '${mv}'; e._mv.cd = {}; e._mv.last = ''; if (e._mv.seen < 6) e._mv.seen = 6; }
          if (e.attackState && e.attackState !== was) __n++; was = e.attackState; }, 10); return 1; })()`);
    };
    const struck = '!!T.attackState && T.attackState.t > (T.attackState.wind || 0)', saw = async () => JSON.parse(await g.eval('JSON.stringify(__saw)')), say = (o) => JSON.stringify(o);
    const over = async (n) => { await h.until(`__n >= ${n} && !!T.attackState`, 15000); await h.eval('__stop = true; 1'); await h.until('!T.attackState', 15000); await sleep(400); };
    // the guest's page as it stands a moment (ms) after `when` first held there: its frames are held back while the picture is taken
    if (SHOTS) {
      await g.eval(`(() => { const raf = window.requestAnimationFrame.bind(window), kept = []; window.__held = false; window.requestAnimationFrame = (f) => (window.__held ? (kept.push(f), 0) : raf(f)); window.__free = () => { __held = false; for (const f of kept.splice(0)) raf(f); }; return 1; })()`);
      // (each kind of picture drawn once beforehand: what draws it is made at its first sight, and the page stands still for that)
      await at(g, 7, 1.5); await g.eval(`(() => { const c = G.world.arenaCenter, p = new THREE.Vector3(c.x, 0.05, c.z + 1), f = new THREE.Vector3(0, 0, 1); __look = [p.x, 1, p.z]; setTimeout(() => { for (const col of [0xdff0ff, 0xff6a20]) G.vfx.fan(p, f, 5, 0.4, 0.6, { col, walls: 1.1 }); for (let i = 0; i < 4; i++) G.fx.flameLick(p.x, 0.5, p.z + i, 0.8, 0xff7020); G.vfx.nova(p, 3, 0.4, { style: 'shock', dome: false, walls: 1.1 }); G.fx.debris(p, G.world.mats.rock, 4, 0.2, 4); }, 300); return 1; })()`);
      await sleep(4000); await g.frames(5);
    }
    const picture = async (name, when, ms) => {
      if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true });
      const ok = await g.eval(`new Promise((r) => { const t0 = performance.now(), f = () => { if (${when}) setTimeout(() => { __held = true; r(1); }, ${ms}); else if (performance.now() - t0 > 20000) r(0); else requestAnimationFrame(f); }; f(); })`);
      await g.eval(`(() => { const c = G.renderer.domElement; c.classList.add('shot-cv'); let st = document.getElementById('shot-st'); if (!st) { st = document.createElement('style'); st.id = 'shot-st'; document.head.append(st); } st.textContent = '*:not(.shot-cv) { visibility: hidden !important; } .shot-cv { visibility: visible !important; filter: none !important; }'; return 1; })()`);
      await sleep(80); await g.shot(path.join(SHOTS, name)); await g.eval("document.getElementById('shot-st').textContent = ''; __free(); 1"); check(!!ok, `picture ${name}`);
    };
    // (the host before it, the guest at its side a few steps off)
    const stand = async (side, mid, y) => { await at(h, 0, 4); await at(g, side, 4 - mid); await g.eval(`__look = [G.world.arenaCenter.x, __at[1] + ${y}, __at[2]]; 1`); await sleep(400); };

    // ---- 1. what each shows on the guest's page
    await stand(7, 2.5, 1);
    await foe('brute_normal', 'slam', 0, 5); await over(1); let s = await saw();
    check(s['vfx.nova'] >= 1 && s['fx.debris'] >= 1 && s['fx.decal'] >= 1 && s['sfx.explosion'] >= 1, `a slam: the ring on the floor, the broken stone, the crack and the sound of it (${say(s)})`);
    if (SHOTS) { await h.eval('__stop = false; 1'); await g.eval('__saw = {}; 1'); await picture('slam_guest.png', "__saw['vfx.nova'] >= 1", 70); }

    await stand(7, 3.5, 1.4);
    await foe('ff_cloudguard', 'gust', 0, 8); await over(1); s = await saw();
    check(s['vfx.fan'] >= 1 && s['sfx.whoosh'] >= 1, `a gust: the sweep of it and its sound (${say(s)})`);
    if (SHOTS) { await h.eval('__stop = false; 1'); await g.eval('__saw = {}; 1'); await picture('gust_guest.png', "__saw['vfx.fan'] >= 1", 130); }

    await stand(7, 3, 1.1);
    await foe('ff_smith', 'flame', 0, 6); await over(1); s = await saw();
    check(s['vfx.breath'] >= 12 && s['sfx.fire'] >= 1, `a breath of fire: the stream of it as long as it lasts (${say(s)})`);
    await sleep(700); const s2 = await saw(), fire = '[G.vfx.breathCount(), G.world.lightSources.filter((l) => l.breath).length].join()', left = await g.eval(fire); check(s2['vfx.breath'] === s['vfx.breath'] && left === '0,0', `  and none once it is over (${s2['vfx.breath']}; puffs and lights left: ${left})`);
    if (SHOTS) { await h.eval('__stop = false; 1'); await g.eval('__saw = {}; 1'); await picture('flame_guest.png', "__saw['vfx.breath'] >= 1", 650); }

    // ---- 2. cut short in the middle of it: nothing of it goes on
    for (const [what, how] of [['frozen', 'T.st.frozen = 5'], ['put down', "G.combat.killEnemy(T, { src: 'bullet' }, 0)"]]) {
      await foe('ff_smith', 'flame', 0, 6); await h.until(struck, 15000); await g.until("__saw['vfx.breath'] > 0", 8000);
      await h.eval(how + '; 1'); await sleep(700); const a = (await saw())['vfx.breath']; await sleep(900); const b = (await saw())['vfx.breath'], l2 = await g.eval(fire);
      check(a > 0 && a === b && l2 === '0,0', `one ${what} while it breathes: its fire is out on the guest's page (${a}, ${b}; left: ${l2})`);
    }
    await foe('ff_hookwraith', 'hook', 0, 9); await over(1); s = await saw();
    check(s['vfx.hold'] >= 6, `a hook on its chain: the chain as long as it is out (${say(s)})`);
    await sleep(500); check((await saw())['vfx.hold'] === s['vfx.hold'], '  and none of it after that');

    // ---- 3. a newer move that is jumped, at the guest
    await at(h, 8, 4); await at(g, 0, 4); await sleep(400);
    const blows = async () => JSON.parse(await h.eval('JSON.stringify(__sent)')).filter((x) => x[0] === 1);
    await foe('ff_sentinel', 'ring', 1, 3.5); await over(1); let L = await blows();
    check(L.length >= 1 && L.every((x) => x[2] > 0.1), `the ring of light at the guest: with the height it is jumped at (${say(L)})`);
    await foe('ff_rover', 'lowbeam', 1, 5); await over(1); L = await blows(); s = await saw();
    check(L.length >= 1 && L.every((x) => x[2] > 0.1) && s['vfx.hold'] >= 6, `the low beam at the guest: the same, and the beam itself is seen (${say(L)}, ${say(s)})`);
    await h.eval('clearInterval(__go); if (!T.removed) { T.alive = false; T.remove(); T.removed = true; } 1');
    check(!h.errs.length, 'no errors on the host ' + h.errs.slice(0, 2).join(' | ').slice(0, 400));
    check(!g.errs.length, 'no errors on the guest ' + g.errs.slice(0, 2).join(' | ').slice(0, 400));
  } catch (e) { fails.push('the test itself'); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(`${Math.round((Date.now() - t0) / 1000)} s`);
  console.log(fails.length ? `\nFOE SHOW TEST FAILED (${fails.length})\n  ` + fails.join('\n  ') : '\nFOE SHOW TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
