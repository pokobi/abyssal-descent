'use strict';
// 空挺兵 (js/para.js), what para_check.js cannot see:
//  save: a run left midway and gone on with has the fuel, the wait of 緊急噴射, the 秘伝 and the upgrades of its skills as they were; left
//    in the middle of 爆撃, nothing of that is left lying about
//  touch: a phone's fingers: the jump button held rises and let go falls, tapped in the air is 急加速 (with its 秘伝), tapped on the ground a mere
//    jump; the skill button drawn to the side and held takes the foes in its sights one by one, the finger turning the view, let go sends the missiles
//   COOP_PORT=n node tests/para_more_test.js [save|touch]      Sound off.
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9733, ONLY = process.argv[2] || '';
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  const open = async (q, phone) => {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?${q}`);
    if (phone) { await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await p.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false }); }
    await p.until("window.G && G.game && G.game.state === 'title'" + (phone ? ' && window.__mobile' : ''), 90000); await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.save.data.settings.lastClass = 'para'; G.player.cls = 'para'; G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.running(null, 90000);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; if (G.player.cls !== 'para') { G.player.cls = 'para'; G.player.resetRun(); G.weapons.equip(true); } 1");
    return p;
  };
  try {
    if (!ONLY || ONLY === 'save') {
      const p = await open('pc=1'), READ = "const P = G.player, S = G.Classes.state(); return { cls: P.cls, fuel: Math.round(S.fuel), em: Math.round((S.emT || 0) - G.game.time), perks: P.perks.slice().sort(), augs: ['sk_sk_missile_x_many', 'sk_ult_bombrun_x_more', 'jp_tank'].map((k) => P.buffs.get(k) || 0), n: G.Para.missiles(P.skills.find((s) => s && s.id === 'sk_missile')).n, max: G.Para.max(), temp: P.temps.has('ult_bombrun'), bomb: !!G.Para.bomb(), jet: P.jet | 0 };";
      const go = async (bomb) => J(p, `const P = G.player, S = G.Classes.state(), GM = G.game; G.ui.clearScreen(); GM.state = 'playing'; GM.transitioning = false; GM.rewardPending = null; GM._boonDue = GM._shopDue = 0; P.perks = ['para_1b', 'para_2a']; for (const k of ['sk_sk_missile_x_many', 'sk_ult_bombrun_x_more', 'jp_tank']) if (!P.buffs.has(k)) P.addBuff(k); P.recalc();
        ${bomb ? "const u = P.skills.find((s) => s && s.id === 'ult_bombrun'); u.cd = 0; G.abilities.castUlt(u); G.Para.tick(0.02);" : ''} S.fuel = 37; S.emT = GM.time + 40; const was = (() => { ${READ} })();
        GM.saveRun(GM.area, GM.stage); const can = G.MidSave.canSave(); G.MidSave.tick(); const d = GM.loadRun(1); return { was, can, mid: !!(d && d.mid) };`);
      for (const bomb of [false, true]) {
        const a = await go(bomb); await p.eval('G.game.toTitle(); 1'); await sleep(400);
        const b = await J(p, `G.game.continueRun(1); ${READ}`); await p.running(null, 90000); await sleep(300); const c = await J(p, READ), w = a.was, tell = JSON.stringify([a, b]);
        check(b.cls === 'para' && b.fuel === w.fuel && w.fuel === 37 && b.max === w.max, `${bomb ? 'midway through 爆撃' : 'left midway'}: the fuel as it was (${b.fuel} / ${b.max}) ` + tell);
        check(Math.abs(b.em - w.em) < 3, `the wait of 緊急噴射 (${b.em} / ${w.em} s)`);
        check(b.perks.join() === w.perks.join() && w.perks.length === 2 && b.augs.join() === w.augs.join() && w.augs.every((n) => n > 0) && b.n === w.n, `the 秘伝, the boons and the upgrades (${b.perks} ${b.augs} ${b.n})`);
        if (bomb) check(w.bomb && !c.bomb && !c.temp && !c.jet, 'nothing left of 爆撃 ' + JSON.stringify(c));
      }
      check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500)); await p.close();
    }
    if (!ONLY || ONLY === 'touch') {
      const p = await open('mobile=1', true); await p.until("document.documentElement.classList.contains('m-play')", 30000);
      await p.eval("(() => { const GM = G.game; GM.dev = { god: true, speed: 1 }; GM.waves = null; GM.objective = null; G.enemies.clear(); window.__s = []; const u = G.player.update; G.player.update = function () { const r = u.apply(this, arguments); __s.push([this.jet | 0, this.pos.y, G.Para.fuel(), Math.hypot(this.vel.x, this.vel.z)]); return r; }; const s = G.combat.spawnProjectile; window.__p = 0; G.combat.spawnProjectile = function (o) { if (o.look === 'pa_missile') __p++; return s.apply(this, arguments); }; return 1; })()");
      const at = async (id) => J(p, `const r = document.querySelector('#m-btns .mb[data-id=${id}]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2];`);
      const touch = (type, pts) => p.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
      const log = () => J(p, 'const s = __s.splice(0); return { jets: [...new Set(s.map((q) => q[0]))].sort(), y0: s[0][1], top: Math.max(...s.map((q) => q[1])), f0: s[0][2], f1: s[s.length - 1][2], v: Math.max(...s.map((q) => q[3])), last: s[s.length - 1][0] };');
      const down = () => p.until('G.player.grounded', 8000), jump = await at('jump');
      await down(); await p.gameFor(0.3); await p.eval('G.Classes.state().fuel = 100; __s.length = 0; 1');
      await touch('touchStart', [[1, ...jump]]); await sleep(60); await touch('touchEnd', []); await sleep(250); await down(); const tap = await log();
      check(tap.top - tap.y0 > 0.4 && tap.jets.join() === '0' && tap.f1 >= 99.9, 'the button tapped on the ground: a mere jump ' + JSON.stringify(tap));
      await touch('touchStart', [[1, ...jump]]); await p.gameFor(1.3); const up = await log();
      await touch('touchEnd', []); await p.gameFor(0.25); await p.eval('__s.length = 0; 1'); await p.gameFor(0.2); const off = await log();
      check(up.jets.includes(1) && up.top - up.y0 > Math.max(2, tap.top - tap.y0 + 1) && up.f1 < 90, 'held: up on the pack ' + JSON.stringify(up)); check(off.jets.join() === '0', 'let go: it is out ' + JSON.stringify(off)); await down();
      // 急加速
      await p.eval("G.player.perks = ['para_2a']; G.player.recalc(); G.Classes.state().fuel = 100; 1"); await p.gameFor(0.2);
      await touch('touchStart', [[1, ...jump]]); await sleep(60); await touch('touchEnd', []); await p.gameFor(0.3); await p.eval('__s.length = 0; 1');
      await touch('touchStart', [[2, ...jump]]); await sleep(60); await touch('touchEnd', []); await p.gameFor(0.4); const dash = await log();
      check(dash.jets.includes(4) && dash.v > 14 && dash.f0 - dash.f1 > 10, 'tapped in the air: 急加速 ' + JSON.stringify(dash)); await sleep(300); await down();
      // the missiles
      const set = await J(p, `const P = G.player, w = G.world, e0 = new THREE.Vector3(P.pos.x, P.pos.y + 1.6, P.pos.z); G.enemies.clear(); let best = null;
        for (let k = 0; k < 24 && !best; k++) { const y = k / 24 * 6.283, L = [-0.32, 0, 0.32].map((d) => { const x = P.pos.x - Math.sin(y + d) * 9, z = P.pos.z - Math.cos(y + d) * 9, f = w.floorBelow(x, P.pos.y + 1.5, z); return Math.abs(f - P.pos.y) < 1.2 && w.los(e0, new THREE.Vector3(x, f + 1, z)) ? new THREE.Vector3(x, f, z) : null; }); if (L.every(Boolean)) best = [y, L]; }
        if (!best) return null; P.yaw = best[0]; P.pitch = -0.06; window.__f = best[1].map((v) => { const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, v.clone(), { noSplit: true }); e.maxHp = e.hp = 1e6; e.shield = e.maxShield = 0; e.update = function () { this.pos.copy(v); if (this.model && this.model.group) this.model.group.position.copy(v); this.updateHits(); }; return e; });
        for (const s of P.skills) if (s) s.cd = 0; return { y: best[0], slot: P.skills.findIndex((s) => s && s.id === 'sk_missile') };`);
      check(!!set && set.slot >= 1 && set.slot <= 3, 'three foes stand before one ' + JSON.stringify(set)); await p.gameFor(0.3);
      const t = await at('tech'), way = [0, [-1, 0], [0, 1], [1, 0]][set.slot], x = t[0] + way[0] * 34, y = t[1] + way[1] * 34; let cx = x, cy = y;
      await touch('touchStart', [[1, ...t]]); await sleep(40); await touch('touchMove', [[1, x, y]]); await p.until('!!G.SkillCast.now()', 4000).catch(() => {});
      check(await p.eval("(() => { const c = G.SkillCast.now(); return !!c && (c.sk || G.player.skills[c.slot]).id === 'sk_missile'; })()"), 'the button drawn aside and held: the missiles are in the hand');
      const y0 = await p.eval('G.player.yaw'), seen = [];
      // (the finger brings the view onto each in turn: how far it turns for a finger's step is measured as it goes)
      let per = 0.005; for (const i of [1, 0, 2]) for (let k = 0; k < 16; k++) {
        const s = await J(p, `const P = G.player, c = G.SkillCast.now(), e = __f[${i}], d = e.pos.clone().sub(P.pos), a = Math.atan2(-d.x, -d.z), n = c ? (c.picks || (c.T && c.T.picks) || []).length : -1; return { off: Math.atan2(Math.sin(a - P.yaw), Math.cos(a - P.yaw)), yaw: P.yaw, got: !!(c && (c.picks || (c.T && c.T.picks) || []).includes(e)), n };`);
        if (s.got || s.n < 0) { seen.push(s.n); break; }
        if (Math.abs(s.off) > 0.03) { const dx = Math.max(-60, Math.min(60, -s.off / per)); cx += dx; await touch('touchMove', [[1, cx, cy]]); await p.gameFor(0.08); const y2 = await p.eval('G.player.yaw'), m = Math.abs(y2 - s.yaw) / Math.max(1, Math.abs(dx)); if (m > 0.0005) per = m; } else await p.gameFor(0.12);
      }
      const y1 = await p.eval('G.player.yaw'); check(seen.length === 3 && seen.every((n, i) => n >= i + 1), `held, the finger turns the view and takes them one by one (${seen}; turned ${(y1 - y0).toFixed(2)})`);
      check(await p.eval('__p') === 0, 'none gone while it is held'); await touch('touchEnd', []); await p.gameFor(1.6);
      const r = await J(p, 'return { p: __p, hurt: __f.map((e) => Math.round(1e6 - e.hp)), cd: G.player.skills.find((s) => s && s.id === "sk_missile").cd > 0, now: !!G.SkillCast.now() };');
      check(r.p >= 2 && r.hurt.filter((v) => v > 0).length >= Math.min(3, r.p) && r.cd && !r.now, 'let go: they fly and strike ' + JSON.stringify(r));
      check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
    }
  } catch (e) { check(false, 'ran to the end: ' + (e.stack || e)); }
  finally { try { await ch.close(); } catch (e) { /* gone */ } srv.close(); }
  console.log(fails.length ? `${fails.length} bad` : 'all good'); process.exit(fails.length ? 1 : 0);
})();
