'use strict';
// 作業用ロボット in a bout against the machine (js/engrobot.js; js/coop/versus.js, js/coop/vsbot.js): climbed into, its gun and its blow on the other one; the
// other one's shots on it and not on you; broken by them; one that falls while you sit in it, the next bout begun with none of it; left working
// by itself as the bout ends; the bouts over while you sit in it: as tall as before, your hands your own, nothing on the HUD.
//   COOP_PORT=n [SHOT=folder] node tests/coop/engrobot_vs_test.js      Sound off.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = +process.env.COOP_PORT || 9736;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`); await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    const J = async (e) => JSON.parse(await p.eval(`JSON.stringify((() => { ${e} })())`)), got = (e, ms) => p.until(e, ms || 15000).then(() => true, () => false), phase = (ph, n, ms) => got(`G.Coop.VS && G.Coop.VS.S.ph === '${ph}' && G.Coop.VS.S.n === ${n}`, ms || 25000);
    await p.eval(`G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.Dev.enable();
      { const st = document.createElement('style'); st.textContent = '#coop-back{display:none!important}'; document.head.appendChild(st); }
      window.__v = { fire: false, aim: false, whole: true, jet: 0 }; window.__k = new Set(); { const I = G.input, d = I.down; I.down = (a) => __k.has(a) || d.call(I, a); }
      { const P = G.player, I = G.input, pu = P.update; let was = false; P.update = function () { const v = __v, K = G.Coop, on = K.boutOn && K.boutOn(), R = on ? K.VS.rival() : null;
        if (on && K.VS.S.ph === 'fight' && v.whole && !this.dead) this.hp = this.stats.maxHp;
        if (v.aim && R && !this.dead) { const t = R.hitW[1].w, dx = t.x - this.pos.x, dz = t.z - this.pos.z; this.yaw = Math.atan2(-dx, -dz); this.pitch = Math.atan2(t.y - this.pos.y - this.eyeH, Math.hypot(dx, dz)); }
        if (v.fire && R && !this.dead) { I.mouse[0] = true; if (!was) I.mpressed[0] = true; was = true; } else if (was) { was = false; I.mouse[0] = false; I.mreleased[0] = true; }
        const r = pu.apply(this, arguments); if (this.jet) v.jet = this.jet; return r; }; }
      setInterval(() => { const K = G.Coop, GM = G.game; if (K.boutOn && K.boutOn() && K.VS.S.ph !== 'rest' && !document.getElementById('dev-panel') && (GM.state === 'resuming' || GM.state === 'paused')) { G.ui.clearScreen(); GM.state = 'playing'; } }, 50); 1`);
    const near = () => p.eval(`(() => { const P = G.player, w = G.world, b = G.Dev.versus.bots()[0], eye = new THREE.Vector3(b.pos.x, b.pos.y + 1.4, b.pos.z);
      for (let r = 7; r < 15; r += 2) for (let k = 0; k < 16; k++) { const x = b.pos.x + Math.cos(k / 16 * 6.283) * r, z = b.pos.z + Math.sin(k / 16 * 6.283) * r, y = w.floorBelow(x, b.pos.y + 1, z); if (Math.abs(y - b.pos.y) < 0.6 && w.boxFree(x - 0.6, y + 0.1, z - 0.6, x + 0.6, y + 1.9, z + 0.6) && w.los(new THREE.Vector3(x, y + 1.6, z), eye)) { P.pos.set(x, y + 0.02, z); P.vel.set(0, 0, 0); return true; } } return false; })()`);
    const hp = () => p.eval('G.Dev.versus.bots()[0].hp'), whole = () => p.eval('{ const b = G.Dev.versus.bots()[0]; b.hp = b.max; } 1');
    const ride = (boons) => p.eval(`(() => { const P = G.player, s = P.skills.find((q) => q && q.id === 'ult_robot'); for (const k of [...P.buffs.keys()]) if (k.startsWith('sk_ult_robot_')) P.buffs.delete(k); for (const b of ${JSON.stringify(boons || [])}) P.buffs.set('sk_ult_robot_' + b, 1); P._skm = null; P.recalc(); s.cd = 0; G.abilities.castUlt(s); return G.EngRobot.riding(); })()`);
    const left = () => J("const E = G.EngRobot, P = G.player; return { on: E.riding(), bot: !!E.bot(), temp: P.temps.has('ult_robot'), grow: !!P.grow, size: +P.size.toFixed(2), hands: !!P.handsBlocked(), hud: !!document.querySelector('#eng-robot.on') };"), bare = (o) => !o.on && !o.bot && !o.temp && !o.grow && o.size < 1.03 && !o.hands && !o.hud;
    const ai = (k) => p.eval(`G.Dev.versus.set('ai', '${k}'); 1`);
    await p.eval("for (const [k, v] of [['ai', 'still'], ['w', 'rifle'], ['ar', 'same'], ['n', 1], ['at', 'hall']]) G.Dev.versus.set(k, v); G.save.data.settings.lastClass = G.player.cls = 'engineer'; G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1"); await p.running(null, 90000);
    await p.eval("(() => { const P = G.player; G.ui.clearScreen(); G.game.state = 'playing'; G.game.dev = { god: false, speed: 1 }; if (P.cls !== 'engineer') { P.cls = 'engineer'; P.resetRun(); G.weapons.equip(true); } G.enemies.clear(); G.Dev.enable(); return 1; })()");
    // sat in it as the bouts begin
    check(await ride(), 'in it, in the run'); await p.gameFor(1.2);
    await p.eval("G.Dev.open(null); { const t = document.querySelector('#dev-panel .dv-tab[data-t=run]'); if (t && !t.classList.contains('on')) t.click(); } 1"); await sleep(300); await p.eval("document.querySelector('#dev-panel [data-act=vbGo]').click(); 1");
    check(await phase('ready', 1, 90000), 'the bouts begin'); await sleep(500); const l0 = await left(); check(bare(l0), 'none of it taken along ' + JSON.stringify(l0)); check(await phase('fight', 1), 'the fight');
    // ---- its gun, its blow
    check(await near() && await ride(), 'climbed in there'); await p.eval('__v.aim = true; 1'); await p.gameFor(1.3); await whole(); const h0 = await hp(); await p.eval('__v.fire = true; 1'); await p.gameFor(0.7); await p.eval('__v.fire = false; 1'); const h1 = await hp(); check(h1 < h0 - 1, `its gun strikes the other one (${h0.toFixed(1)} to ${h1.toFixed(1)})`);
    await p.eval("{ const P = G.player, b = G.Dev.versus.bots()[0], d = new THREE.Vector3(P.pos.x - b.pos.x, 0, P.pos.z - b.pos.z).normalize(); P.pos.set(b.pos.x + d.x * 2.2, b.pos.y + 0.02, b.pos.z + d.z * 2.2); P.vel.set(0, 0, 0); } 1"); await whole(); await p.gameFor(0.3); const h2 = await hp(); await p.eval('G.input.mpressed[2] = true; 1'); await p.gameFor(1.1); const h3 = await hp(); check(h3 < h2 - 1, `its blow too (${h2.toFixed(1)} to ${h3.toFixed(1)})`); await whole();
    if (process.env.SHOT) await p.shot(path.join(process.env.SHOT, 'vs_in.png')).catch(() => 0);
    // ---- the other one's shots
    await p.eval("__v.whole = false; { const P = G.player; P.hp = P.stats.maxHp; } window.__low = 1e9; window.__lowP = 1e9; window.__iv = setInterval(() => { const r = G.EngRobot.cur(); if (r) { __low = Math.min(__low, r.hp); __lowP = Math.min(__lowP, G.player.hp); } }, 4); 1"); await near(); await p.eval('G.EngRobot.reset(); 1'); await p.gameFor(0.3); await ride(); await p.gameFor(1.2); await p.eval('window.__low = window.__lowP = 1e9; 1'); const top = await p.eval('G.EngRobot.cur() ? G.EngRobot.cur().hp : 0'); await ai('strong');
    const hit = await got(`window.__low < ${top} - 0.2`, 20000), m1 = await J('return [__low, __lowP, G.player.stats.maxHp];'); check(hit && m1[1] >= m1[2] - 0.5, `its shots go into the machine, not into you (${top.toFixed(1)} to ${m1[0].toFixed(1)}, you ${m1[1]} of ${m1[2]}; on the HUD ${await p.eval("document.querySelector('#eng-robot .rb-n').textContent")}) ` + await p.eval("(() => { const b = G.Dev.versus.bots()[0], P = G.player; return JSON.stringify([G.Dev.versus.opt && G.Dev.versus.opt.ai, +b.pos.distanceTo(P.pos).toFixed(1), b.dead, b.cast, P.invulnT, G.Coop.VS.S.ph, +(G.EngRobot.cur() || {}).t]); })()"));
    await p.eval('{ const r = G.EngRobot.cur(); if (r) r.hp = Math.min(r.hp, 3); } 1'); const t0 = await p.eval('G.EngRobot.cur() ? G.EngRobot.cur().t : 0'), g0 = await p.eval('G.game.time'), br = await got('!G.EngRobot.riding()', 15000), g1 = await p.eval('G.game.time'); await ai('still'); await p.eval('clearInterval(__iv); __v.whole = true; 1'); check(br && t0 > 0 && g1 - g0 < t0 - 0.1 && !(await p.eval('G.player.dead')), `broken by them with ${t0.toFixed(1)} s left, ${(g1 - g0).toFixed(1)} s on: out of it, alive`); await p.gameFor(1); const l1 = await left(); check(bare(l1), 'nothing of it on you ' + JSON.stringify(l1));
    // ---- it falls while you sit in it
    await near(); await ride(); await p.gameFor(1.3); await p.eval('{ const b = G.Dev.versus.bots()[0]; b.hp = Math.min(b.hp, 2); __v.fire = true; } 1');
    check(await phase('end', 1, 12000) && await p.eval('G.Coop.VS.S.wn === 0'), 'felled by its gun: the bout is yours'); await p.eval('__v.fire = __v.aim = false; 1'); check(await phase('rest', 1) && await got('G.Coop.VS.S.rdy.includes(1)', 8000), 'the scores'); await p.eval('G.Coop.VS.sayReady(); 1'); check(await phase('ready', 2, 8000), 'the next one'); await sleep(400); const l2 = await left(); check(bare(l2), 'begun with none of it ' + JSON.stringify(l2)); check(await phase('fight', 2), 'the fight');
    // ---- left working by itself as you fall
    await near(); await ride(['x_auto']); await p.gameFor(1.3); await whole(); const h4 = await hp(); await p.eval('G.EngRobot.leave(); 1'); await p.gameFor(0.3); const on = await p.eval('!!G.EngRobot.bot()'); await p.gameFor(2.5); const h5 = await hp(); check(on && h5 < h4 - 0.5, `left working by itself: it shoots the other one (${h4.toFixed(1)} to ${h5.toFixed(1)})`);
    await p.eval('__v.whole = false; G.player.hp = 2; 1'); await whole(); await ai('strong'); check(await phase('end', 2, 60000), 'you fall, or it does: an end'); check(await phase('rest', 2) && await got('G.Coop.VS.S.rdy.includes(1)', 8000), 'the scores'); await ai('still'); await p.eval('__v.whole = true; G.Coop.VS.sayReady(); 1'); check(await phase('ready', 3, 8000), 'the third'); await sleep(400); const l3 = await left(); check(bare(l3), 'begun with none of it ' + JSON.stringify(l3)); await phase('fight', 3);
    // ---- the bouts over while you sit in it
    await ride(); await p.gameFor(1.3); check(await p.eval('G.EngRobot.riding() && G.player.size > 1.2'), 'in it once more');
    await p.eval("if (!document.getElementById('dev-panel')) G.Dev.open(null); { const t = document.querySelector('#dev-panel .dv-tab[data-t=run]'); if (t && !t.classList.contains('on')) t.click(); } { const b = document.querySelector('#dev-panel [data-act=vbEnd]'); if (b) b.click(); } 1"); check(await got('!G.game.bout', 15000), 'the bouts ended'); await sleep(300); const l4 = await left(); check(!l4.on && !l4.bot && !l4.temp && !l4.hud, 'none of it left ' + JSON.stringify(l4));
    await got("!!document.getElementById('vs-home')", 8000); await p.eval("{ const b = document.getElementById('vs-home'); if (b) b.click(); } 1"); await got("G.Lobby.active || G.game.state === 'title'", 40000); await p.eval("G.game.debug = true; if (!G.Lobby.active) G.Lobby.enter(); G.ui.clearScreen(); G.game.state = 'playing'; 1"); await p.gameFor(0.5); const l5 = await left(); check(bare(l5), 'nor in the hall afterwards ' + JSON.stringify(l5));
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 4).join(' | ').slice(0, 700));
  } catch (e) { check(false, 'ran to the end: ' + (e.stack || e)); }
  finally { try { await ch.close(); } catch (e) { /* gone */ } srv.close(); }
  console.log(fails.length ? `${fails.length} bad` : 'all good'); process.exit(fails.length ? 1 : 0);
})();
