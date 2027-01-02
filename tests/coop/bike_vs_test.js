'use strict';
// 二輪兵 in a bout against the machine (js/coop/vsbot.js; the core: js/coop/versus.js keep.co): on the motorcycle there, each blow strikes the other
// one, it falls, the next bout begins on foot with half a core, and once it is all over the core is what it was before.
//   COOP_PORT=n node tests/coop/bike_vs_test.js      Sound off.
const path = require('path');
const { serve, launch, sleep } = require('./cdp');
const ROOT = path.resolve(__dirname, '..', '..'), PORT = +process.env.COOP_PORT || 9734;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`); await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    let n0 = 0;
    const J = async (e) => JSON.parse(await p.eval(`JSON.stringify((() => { ${e} })())`)), got = (e, ms) => p.until(e, ms || 15000).then(() => true, () => false), phase = (ph, n, ms) => got(`G.Coop.VS && G.Coop.VS.S.ph === '${ph}' && G.Coop.VS.S.n === ${n0 + n}`, ms || 25000);
    await p.eval(`G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.Dev.enable();
      { const st = document.createElement('style'); st.textContent = '#coop-back{display:none!important}'; document.head.appendChild(st); }
      window.__v = { fire: false, aim: false, whole: true, jet: 0 }; window.__k = new Set(); { const I = G.input, d = I.down; I.down = (a) => __k.has(a) || d.call(I, a); }
      { const P = G.player, I = G.input, pu = P.update; let was = false; P.update = function () { const v = __v, K = G.Coop, on = K.boutOn && K.boutOn(), R = on ? K.VS.rival() : null;
        if (on && K.VS.S.ph === 'fight' && v.whole && !this.dead) this.hp = this.stats.maxHp;
        if (v.aim && R && !this.dead) { const t = R.hitW[1].w, dx = t.x - this.pos.x, dz = t.z - this.pos.z; this.yaw = Math.atan2(-dx, -dz); this.pitch = Math.atan2(t.y - this.pos.y - this.eyeH, Math.hypot(dx, dz)); }
        if (v.fire && R && !this.dead) { I.mouse[0] = true; if (!was) I.mpressed[0] = true; was = true; } else if (was) { was = false; I.mouse[0] = false; I.mreleased[0] = true; }
        const r = pu.apply(this, arguments); if (this.jet) v.jet = this.jet; return r; }; }
      setInterval(() => { const K = G.Coop, GM = G.game; if (K.boutOn && K.boutOn() && K.VS.S.ph !== 'rest' && !document.getElementById('dev-panel') && (GM.state === 'resuming' || GM.state === 'paused')) { G.ui.clearScreen(); GM.state = 'playing'; } }, 50); 1`);
    // (the one the machine wears is drawn by lot: the paratrooper put first in it when it is its turn)
    await p.eval("window.__first = null; { const s = G.U.shuffle; G.U.shuffle = function (a) { const r = s.apply(this, arguments); if (__first && Array.isArray(r) && r.includes(__first)) { r.splice(r.indexOf(__first), 1); r.unshift(__first); } return r; }; } 1");
    const near = () => p.eval(`(() => { const P = G.player, w = G.world, b = G.Dev.versus.bots()[0], eye = new THREE.Vector3(b.pos.x, b.pos.y + 1.4, b.pos.z);
      for (let r = 7; r < 15; r += 2) for (let k = 0; k < 16; k++) { const x = b.pos.x + Math.cos(k / 16 * 6.283) * r, z = b.pos.z + Math.sin(k / 16 * 6.283) * r, y = w.floorBelow(x, b.pos.y + 1, z); if (Math.abs(y - b.pos.y) < 0.6 && w.boxFree(x - 0.6, y + 0.1, z - 0.6, x + 0.6, y + 1.9, z + 0.6) && w.los(new THREE.Vector3(x, y + 1.6, z), eye)) { P.pos.set(x, y + 0.02, z); P.vel.set(0, 0, 0); return true; } } return false; })()`);
    const hp = () => p.eval('G.Dev.versus.bots()[0].hp'), whole = () => p.eval('{ const b = G.Dev.versus.bots()[0]; b.hp = b.max; } 1');
    // (the bouts are counted on through the page's life, n0: those before this one; the core comes back on the ground for the frames up to the first)
    for (const mine of [true, false]) {
      n0 = await p.eval('G.Coop.VS ? G.Coop.VS.S.n : 0');
      const who = mine ? 'worn by you' : 'worn by the machine'; await p.eval(`__first = ${mine ? "'soldier'" : "'rider'"}; for (const [k, v] of [['ai', 'normal'], ['w', 'rifle'], ['ar', 'same'], ['n', 1], ['at', 'hall']]) G.Dev.versus.set(k, v); 1`);
      // a run of one's own, some of the core gone; the bout begun out of it
      await p.eval(`G.save.data.settings.lastClass = G.player.cls = '${mine ? 'rider' : 'soldier'}'; G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1`); await p.running(null, 90000);
      await p.eval(`(() => { const P = G.player; G.ui.clearScreen(); G.game.state = 'playing'; G.game.dev = { god: false, speed: 1 }; if (P.cls !== '${mine ? 'rider' : 'soldier'}') { P.cls = '${mine ? 'rider' : 'soldier'}'; P.resetRun(); G.weapons.equip(true); } G.enemies.clear(); G.Dev.enable(); return 1; })()`);
      await p.eval("G.Dev.open(null); { const t = document.querySelector('#dev-panel .dv-tab[data-t=run]'); if (t && !t.classList.contains('on')) t.click(); } 1"); await sleep(300);
      // (what it had as the first bout began: begin() keeps it)
      await p.eval("if (G.player.cls === 'rider') { const S = G.Classes.state(); window.__hold = setInterval(() => { if (G.Coop.VS && G.Coop.VS.S.ph !== 'none') clearInterval(__hold); else G.Classes.state().core = 41; }, 5); } document.querySelector('#dev-panel [data-act=vbGo]').click(); 1");
      check(await phase('ready', 1, 90000) && await phase('fight', 1), `${who}: the fight begins ` + await p.eval("JSON.stringify([G.game.state, !!G.game._warming, G.game.area, G.game.stage, G.Coop.VS && G.Coop.VS.S.ph, G.Coop.VS && G.Coop.VS.S.n, G.Dev.versus.bots().length, !!G.game.transitioning, !!(G.Lobby && G.Lobby.active), G.Dev.on(), !!document.getElementById('dev-panel')])"));
      const s0 = await J("const P = G.player, b = G.Dev.versus.bots()[0]; return { me: P.cls, it: b.rp.cls, core: G.Bike.is() ? G.Bike.core() : null, max: G.Bike.is() ? G.Bike.max() : null, sk: P.skills.map((s) => s && s.id) };");
      check(mine ? s0.me === 'rider' && Math.abs(s0.core - 50) < 2 : s0.it === 'rider', 'the one it should be, half a core ' + JSON.stringify(s0));
      const a0 = await J('const b = G.Dev.versus.bots()[0]; return [b.pos.x, b.pos.z];'); await sleep(2500); const a1 = await J('const b = G.Dev.versus.bots()[0]; return [b.pos.x, b.pos.z];');
      check(Math.hypot(a0[0] - a1[0], a0[1] - a1[1]) > 1, 'the machine gets about');
      if (mine) {
        await p.eval("G.Dev.versus.set('ai', 'still'); __v.aim = true; G.game.dev.speed = 1; 1"); check(await near(), 'set down where it is seen'); await whole();
        await p.eval('G.Classes.state().core = 10; 1'); const hg = await hp(); await p.eval('__v.fire = true; 1'); await p.gameFor(0.4); await p.eval('__v.fire = false; 1'); await sleep(800); const hg1 = await hp(), cg = await p.eval('G.Bike.core()'); check(hg1 < hg - 1 && cg > 10 && Math.abs(cg - 10 - (hg - hg1) * 120 / 100) < 8, `the gun: ${hg} to ${hg1}, the core 10 to ${cg.toFixed(1)}`); await whole(); await near();
        const on = await J("const s = G.player.skills.find((q) => q && q.id === 'sk_ride'); s.cd = 0; G.Classes.state().core = 100; G.abilities.cast(s); return G.Bike.on();"); await p.gameFor(0.5); check(on, 'on the machine there');
        const by = (d) => p.eval(`(() => { const P = G.player, b = G.Dev.versus.bots()[0], a = P.pos.clone().sub(b.pos).setY(0).normalize().multiplyScalar(${d}); P.pos.set(b.pos.x + a.x, b.pos.y + 0.02, b.pos.z + a.z); P.vel.set(0, 0, 0); G.Classes.state().core = 100; if (!G.Bike.on()) { const s = P.skills.find((q) => q && q.id === 'sk_ride'); s.cd = 0; G.abilities.cast(s); } return 1; })()`);
        let h0; await by(2.2); await p.gameFor(0.45); await by(2.2); h0 = await hp(); await p.eval('__v.fire = true; 1'); await p.gameFor(0.4); await p.eval('__v.fire = false; 1'); await sleep(500); let h1 = await hp(); check(h1 < h0 - 1, `殴打 strikes it (${h0} to ${h1})`); await whole();
        await by(7); await p.gameFor(0.3); await by(7); await p.gameFor(0.6); h0 = await hp(); await p.eval('G.input.mouse[2] = true; 1'); await p.gameFor(0.25); await p.eval('__v.fire = true; 1'); await p.gameFor(0.6); await p.eval('__v.fire = G.input.mouse[2] = false; 1'); await sleep(500); h1 = await hp(); check(h1 < h0 - 1, `突進 strikes it (${h0} to ${h1})`); await whole();
        await by(6); await p.gameFor(0.6); h0 = await hp(); await p.eval("{ const u = G.player.skills.find((s) => s && s.id === 'ult_meteorride'); u.cd = 0; G.abilities.cast(u); } 1"); await p.gameFor(1.1); await p.eval("G.abilities.cast(G.player.skills.find((s) => s && s.id === 'ult_meteorride')); 1"); await p.gameFor(0.9); await sleep(500); h1 = await hp(); check(h1 < h0 - 1, `大跳躍 strikes it (${h0} to ${h1})`);
        // felled by a swing, from the machine
        await by(2.2); await p.gameFor(0.6); await by(2.2); await p.eval('{ const b = G.Dev.versus.bots()[0]; b.hp = Math.min(b.hp, 2); __v.fire = true; } 1');
      }
      else { await p.eval("G.Dev.versus.set('ai', 'still'); __v.aim = true; 1"); await near(); await p.eval('{ const b = G.Dev.versus.bots()[0]; b.hp = Math.min(b.hp, 2); __v.fire = true; } 1'); }
      check(await phase('end', 1, 12000) && await p.eval('G.Coop.VS.S.wn === 0'), 'it falls: the bout is yours'); await p.eval('__v.fire = __v.aim = false; 1');
      check(await phase('rest', 1) && await got('G.Coop.VS.S.rdy.includes(1)', 8000), 'the scores'); await p.eval("G.Dev.versus.set('ai', 'normal'); G.Coop.VS.sayReady(); 1");
      check(await phase('ready', 2, 8000) && await phase('fight', 2), 'the next bout begins');
      const s2 = await J('return { on: G.Bike.on(), c: G.Bike.core() };'); check(!s2.on && Math.abs(s2.c - 50) < 2, 'on foot, half a core ' + JSON.stringify(s2));
      // lost, this one: the machine left to it, if it can; whoever stands, it comes to an end
      await p.eval('__v.whole = false; G.player.hp = 5; 1'); const lost = await phase('end', 2, 60000); check(lost, 'it ends when you fall ' + await p.eval('JSON.stringify([G.Coop.VS.S.wn, G.player.dead])')); await phase('rest', 2);
      await p.eval("if (!document.getElementById('dev-panel')) G.Dev.open(null); { const t = document.querySelector('#dev-panel .dv-tab[data-t=run]'); if (t && !t.classList.contains('on')) t.click(); } window.__end = null; { const id = setInterval(() => { if (!G.game.bout) { clearInterval(id); __end = [G.player.cls, G.Classes.state().core, 0, G.Bike.on()]; } }, 1); } { const b = document.querySelector('#dev-panel [data-act=vbEnd]'); if (b) b.click(); } 1");
      check(await got('!!window.__end', 10000), 'ended'); const end = await J('return window.__end;'); if (mine) check(end && Math.abs(end[1] - 41) < 15 && !end[3], 'the core is what it was before the bouts (41) ' + JSON.stringify(end));
      await got("!!document.getElementById('vs-home')", 8000); await p.eval("{ const b = document.getElementById('vs-home'); if (b) b.click(); __v.whole = true; } 1"); await got("G.Lobby.active || G.game.state === 'title'", 40000); await sleep(800);
    }
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 4).join(' | ').slice(0, 700));
  } catch (e) { check(false, 'ran to the end: ' + (e.stack || e)); }
  finally { try { await ch.close(); } catch (e) { /* gone */ } srv.close(); }
  console.log(fails.length ? `${fails.length} bad` : 'all good'); process.exit(fails.length ? 1 : 0);
})();
