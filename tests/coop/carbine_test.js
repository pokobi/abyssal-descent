'use strict';
// The rocket carbine (js/carbine.js) in the running game. A shared run: the guest's rounds, their blasts and 八艘's leaps are drawn on the host,
// each foe loses there what the guest worked out and loses it once; run dry, the host sees no rocket in its mouth till it is loaded again. One
// alone: the rounds left are there after the run is taken up again. The CPU with it: its rounds strike you, yours strike it once each. The phone.
//   node tests/coop/carbine_test.js [coop] [save] [bot] [phone]      COOP_SHOTS=<folder>: pictures saved there
const path = require('path'), { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = +process.env.COOP_PORT || 9941, SHOTS = process.env.COOP_SHOTS, WANT = process.argv.slice(2), on = (n) => !WANT.length || WANT.includes(n);
const MUTE = "G.save.data.settings.volume = 0; G.save.data.settings.bgm = 0; G.sfx.setVolume(0); G.save.data.settings.askTutorial = false;";
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`)), shot = async (p, n) => { if (SHOTS) await p.shot(path.join(SHOTS, n + '.png')); };
  const got = (p, e, ms) => p.until(e, ms || 8000).then(() => true, () => false);
  const ARM = (id, mag) => `const P = G.player, W = G.weapons, w = W.make('${id}'); w.mag = ${mag}; P.weapons[0] = w; P.wIdx = 0; P.meleeMode = false; W.equip(true); P.stats.critChance = 0;`;
  const FIRE = "(() => { const W = G.weapons, w = G.player.weapon, o = W.currentSpread; W.currentSpread = () => 0; try { w.mag--; W.shoot(w, W.stats(w)); } finally { W.currentSpread = o; } return 1; })()";
  try {
    if (on('coop')) {
      const q = '&local=1&lat=40&jit=20', room = 'R' + Math.random().toString(36).slice(2, 6).toUpperCase(), base = `http://127.0.0.1:${PORT}/coop.html?room=${room}`;
      const h = await ch.page(`${base}&host=1&name=Host${q}`); await h.until('window.G && G.Coop && G.Coop.role === "host" && G.game.state === "title"', 90000); await h.booted(); await sleep(300);
      const g = await ch.page(`${base}&name=Guest${q}`); await g.booted(); await g.until('window.G && G.Coop && G.Coop.id === 1', 90000);
      for (const p of [h, g]) await p.eval(MUTE + '1');
      await h.eval('G.Coop.begin(); G.game.dev = { god: true, speed: 1, freeze: true }; 1'); await g.until('G.game.run && G.game.state === "playing" && G.Coop.fpOk !== undefined', 60000);
      for (const p of [h, g]) { await p.running(); await p.eval('G.game.dev = { god: true, speed: 1, freeze: true }; 1'); } await sleep(2000);
      // (open ground for the guest and a line of foes before it, the host beside it looking the same way)
      const at = await J(h, `const w = G.world, P = G.player; for (const e of G.enemies.list.slice()) if (e.alive && !e.custom) G.combat.damageEnemy(e, 1e9, { src: 'explosion', proc: true }); const y = P.pos.y;
        for (let n = 0; n < 900; n++) { const R = 2 + n / 14, a = n * 2.4, x = P.pos.x + Math.cos(a) * R, z = P.pos.z + Math.sin(a) * R; for (let k = 0; k < 8; k++) { const yaw = k * Math.PI / 4, f = [-Math.sin(yaw), -Math.cos(yaw)], r = [-f[1], f[0]];
          const pts = [[0, 0], [0, 7], [-3, 9], [3, 9], [0, 13], [-2, -1]].map(([s, d]) => [x + f[0] * d + r[0] * s, z + f[1] * d + r[1] * s]), ys = pts.map((q) => w.floorBelow(q[0], y + 2, q[1]));
          if (!ys.every((v, i) => Math.abs(v - ys[0]) < 0.5 && w.boxFree(pts[i][0] - 0.8, v + 0.2, pts[i][1] - 0.8, pts[i][0] + 0.8, v + 2.6, pts[i][1] + 0.8))) continue; const eye = new THREE.Vector3(x, ys[0] + 1.6, z);
          if (!pts.slice(1).every((q, i) => w.los(eye, new THREE.Vector3(q[0], ys[i + 1] + 1.4, q[1])))) continue; return { yaw, pts: pts.map((q, i) => [q[0], ys[i], q[1]]) }; } } return null;`);
      if (!at) throw new Error('no open ground in this area');
      await h.eval(`(() => { const P = G.player, q = ${JSON.stringify(at.pts)}; P.pos.set(...q[5]); P.pos.y += 0.02; P.yaw = ${at.yaw}; P.pitch = 0; for (let i = 1; i < 5; i++) { const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, new THREE.Vector3(...q[i]), { noSplit: true }); e.maxHp = e.hp = 1e5; e.shield = e.maxShield = 0; e.state = 'chase'; } return 1; })()`);
      const FO = "G.enemies.list.filter((e) => e.alive && !e.custom && e._nid && e.def.id === 'brute_normal' && e.maxHp > 9e4)"; await got(g, FO + '.length === 4', 15000);
      await g.eval(`(() => { const P = G.player; P.pos.set(...${JSON.stringify(at.pts[0])}); P.pos.y += 0.02; P.vel.set(0, 0, 0); P.yaw = ${at.yaw}; P.pitch = -0.03; window.__own = {}; const de = G.combat.damageEnemy; G.combat.damageEnemy = function (e, d, i) { const h = e.hp, r = de.apply(this, arguments); if (e._nid) (__own[e._nid] = __own[e._nid] || []).push(+(r > 0 ? r : h - e.hp).toFixed(1)); return r; }; return 1; })()`);
      await h.eval(`window.__seen = { rk: 0, ex: 0, quick: 0 }; { const a = G.combat.projectiles, pu = a.push; a.push = function (p) { if (p && p.owner === 'remote' && p.kind === 'minirocket') __seen.rk++; return pu.apply(a, arguments); }; const ex = G.fx.explosion; G.fx.explosion = function (p, r, c, o) { if (G.Coop._fxNet) { __seen.ex++; if (o && o.quick) __seen.quick++; } return ex.apply(this, arguments); }; } 1`);
      const HP = `const o = {}; for (const e of ${FO}) o[e._nid] = +e.hp.toFixed(1); return o;`;
      for (const [id, most] of [['para_carbine', 1], ['y_hasso', 4]]) {
        await g.eval(`(() => { ${ARM(id, 8)} window.__own = {}; return 1; })()`); await sleep(900); await h.eval('__seen.rk = __seen.ex = __seen.quick = 0; 1');
        const a = await J(h, HP); await g.eval(FIRE); await sleep(130); await shot(h, 'coop_' + id + '_host'); await sleep(1800);
        const b = await J(h, HP), own = await J(g, 'return __own;'), sn = await J(h, 'return __seen;'), lost = Object.keys(a).map((k) => +(a[k] - (b[k] || 0)).toFixed(1)), said = Object.keys(a).map((k) => +(own[k] || []).reduce((s, v) => s + v, 0).toFixed(1));
        check(lost.some((v) => v > 0) && lost.every((v, i) => Math.abs(v - said[i]) <= Math.max(1.5, said[i] * 0.03)), `${id}: each foe loses on the host what the guest's round did, once: ${lost} / ${said}`);
        check(sn.rk === most && sn.ex === most && sn.quick === most, `${id}: ${most} round(s) and as many blasts drawn on the host ${JSON.stringify(sn)}`);
      }
      const HID = "(() => { const b = [...G.Coop.players.values()].find((r) => r.id === 1).body; if (!b || !b.hold) return -1; let n = 0; b.hold.traverse((o) => { if (o.isMesh && !o.visible) n++; }); return n; })()";
      await g.eval(`(() => { ${ARM('para_carbine', 1)} return 1; })()`); await h.eval(`(() => { const P = G.player, q = ${JSON.stringify(at.pts)}; const f = [-Math.sin(${at.yaw}), -Math.cos(${at.yaw})]; P.yaw = ${at.yaw} - 2.2; return 1; })()`); await sleep(900); const full = +(await h.eval(HID)); await g.eval(FIRE); const dry = await got(h, HID + ' > ' + full, 5000);
      check(full >= 0 && dry, `run dry, the host sees its rockets gone (${full} -> ${await h.eval(HID)} hidden)`); await g.eval('(() => { const w = G.player.weapon; w.mag = 0; G.weapons.startReload(w, G.weapons.stats(w)); return 1; })()');
      check(await got(h, HID + ' === ' + full, 8000), 'and back once it is loaded'); for (const p of [h, g]) check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
      await h.close?.(); await g.close?.();
    }
    if (on('save')) {
      const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`); await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
      await p.eval(MUTE + "G.renderer.render = () => {}; G.game.startRun({ id: 'normal', lv: 0 }, 1); 1"); await p.until('!!G.game.run && !!G.world', 60000); await p.running(null, 90000); await sleep(600);
      const s = await J(p, `${ARM('para_carbine', 3)} const GM = G.game; P.stats.critChance = 0; GM.saveRun(GM.area, GM.stage); const can = G.MidSave.canSave(); G.MidSave.tick(); const d = GM.loadRun(1); return { can, mid: !!(d && d.mid) };`);
      await p.eval('G.game.toTitle(); 1'); await sleep(300); await p.eval('G.game.continueRun(1); 1'); await p.running(null, 90000); const r = await J(p, 'const w = G.player.weapons[0]; return { id: w && w.id, mag: w && w.mag };');
      check(s.mid && r.id === 'para_carbine' && r.mag === 3, `taken up again with three left ${JSON.stringify([s, r])}`); check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500)); await p.close?.();
    }
    if (on('bot')) {
      const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`); await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
      await p.eval(MUTE + `window.__v = { ex: 0, hits: [] }; { const st = document.createElement('style'); st.textContent = '#coop-back{display:none!important}'; document.head.appendChild(st); }
        setInterval(() => { const K = G.Coop, GM = G.game; if (K.boutOn && K.boutOn() && K.VS.S.ph !== 'rest') { if (GM.state === 'resuming' || GM.state === 'paused') { G.ui.clearScreen(); GM.state = 'playing'; } const P = G.player; if (K.VS.S.ph === 'fight' && P.hp < P.stats.maxHp - 0.01) { __v.hits.push(+(P.stats.maxHp - P.hp).toFixed(1)); P.hp = P.stats.maxHp; } } }, 30);
        { const ex = G.fx.explosion; G.fx.explosion = function (p, r, c, o) { if (o && o.quick) __v.ex++; return ex.apply(this, arguments); }; }
        G.Dev.enable(); for (const [k, v] of [['ai', 'normal'], ['w', 'carbine'], ['ar', 'same'], ['n', 1], ['at', 'hall']]) G.Dev.versus.set(k, v); G.Dev.versus.start(['normal', '0']); 1`);
      check(await got(p, "G.Coop.VS && G.Coop.VS.S.ph === 'fight'", 60000), 'a fight with the CPU, a rocket carbine in its hands'); check(await got(p, '__v.hits.length >= 2', 60000), 'its rounds land on you'); await shot(p, 'bot');
      const v = await J(p, 'return { v: __v, w: G.Dev.versus.bots()[0].w.id };'); check(/^para_/.test(v.w) && v.v.ex > 0, JSON.stringify(v));
      await p.eval(`G.Dev.versus.set('ai', 'still'); (() => { ${ARM('para_carbine', 8)} const b = G.Dev.versus.bots()[0], wd = G.world, eye = new THREE.Vector3(b.pos.x, b.pos.y + 1.2, b.pos.z); for (let r = 7; r < 14; r += 1) for (let k = 0; k < 24; k++) { const x = b.pos.x + Math.cos(k / 24 * 6.283) * r, z = b.pos.z + Math.sin(k / 24 * 6.283) * r, y = wd.floorBelow(x, b.pos.y + 1, z); if (Math.abs(y - b.pos.y) < 0.6 && wd.boxFree(x - 0.6, y + 0.1, z - 0.6, x + 0.6, y + 1.9, z + 0.6) && wd.los(new THREE.Vector3(x, y + 1.6, z), eye)) { P.pos.set(x, y + 0.02, z); P.vel.set(0, 0, 0); return 1; } } return 0; })()`); await sleep(900);
      const aim = "(() => { const b = G.Dev.versus.bots()[0], P = G.player, dx = b.pos.x - P.pos.x, dz = b.pos.z - P.pos.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(b.pos.y + 1.1 - P.pos.y - P.eyeH, Math.hypot(dx, dz)); return b.hp; })()"; await p.eval(`window.__n = []; { const de = G.combat.damageEnemy; G.combat.damageEnemy = function (e, d, i) { const r = de.apply(this, arguments); if (i && i.src === 'explosion') __n.push(+(+d).toFixed(1)); return r; }; } ${aim}`); await sleep(150);
      const h0 = +(await p.eval(aim)); await p.eval(FIRE); await sleep(900); await got(p, `G.Dev.versus.bots()[0].hp < ${h0}`, 4000); const h1 = +(await p.eval('G.Dev.versus.bots()[0].hp')), n = await J(p, 'return __n;'); check(h1 < h0 && n.length === 1, `yours strikes it, once: ${h0} -> ${h1}, ${n}`);
      check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500)); await p.close?.();
    }
    if (on('phone')) {
      const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?mobile=1`); await p.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: false }); await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
      await p.eval(MUTE + "G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); await p.until('!!G.game.run && !!G.world', 60000); await p.running(null, 90000); await sleep(800);
      await p.eval(`(() => { G.game.dev = { god: true, speed: 1, freeze: true }; ${ARM('para_carbine', 8)} let best = 0, by = 0; const o = P.pos.clone(); o.y += 1.6; for (let k = 0; k < 32; k++) { const y = k * Math.PI / 16, h = G.world.raycast(o, new THREE.Vector3(-Math.sin(y), 0, -Math.cos(y)), 40), t = h ? h.t : 40; if (t > best) { best = t; by = y; } } P.yaw = by; P.pitch = 0; const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 1, P.pos.clone().add(new THREE.Vector3(-Math.sin(by) * 8, 0, -Math.cos(by) * 8)), { noSplit: true }); e.hp = e.maxHp = 1e5; return 1; })()`); await sleep(1800); await shot(p, 'phone_hold');
      await p.eval(FIRE); await sleep(170); await shot(p, 'phone_fire'); await sleep(500); await p.eval('G.player.weapon.mag = 1; 1'); await p.eval(FIRE); await sleep(120); const M = "(() => { const m = G.weapons.dbgModel(); return m.tips.every((o) => o.visible) ? 2 : m.rnds.some((o) => o.visible) ? 1 : 0; })()"; await got(p, M + ' === 0', 1500);
      const empty = await p.eval(M); await p.eval('(() => { const w = G.player.weapon; w.reloading = false; w.mag = 0; w.reloadT = 0; return 1; })()'); await sleep(100); await p.eval('(() => { const w = G.player.weapon; if (!w.reloading) G.weapons.startReload(w, G.weapons.stats(w)); return 1; })()'); const st = []; for (let i = 0; i < 40; i++) { const v = await p.eval(M); if (st[st.length - 1] !== v) st.push(v); await sleep(70); }
      check(empty === 0 && st.join() === '0,1,2', `in the hand: none when dry, the new magazine's, then one in the mouth (${empty}; ${st})`); await shot(p, 'phone_loaded'); check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500)); await p.close?.();
    }
  } catch (e) { check(false, String(e.stack || e).slice(0, 600)); } finally { try { await ch.close(); } catch (e) { /* gone */ } srv.close(); }
  console.log(fails.length ? `\nCARBINE TEST FAILED (${fails.length})` : '\nCARBINE TEST PASSED'); process.exit(fails.length ? 1 : 0);
})();
