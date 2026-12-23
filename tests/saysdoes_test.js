'use strict';
// Boons and gear that did not do what their words say (all of it found by reading, 2026-12-23), solo. Each does it now:
//  (a) 雷の欠片's bolts fall; (b) 火事場の馬鹿力 and 金塊 are on you again after a run taken up or a revival, the health it was saved with kept;
//  (c) 滑りながら装填: a slide comes out of a run a reload holds up, and ends the reload; (d) a kill on the line frees the grapple once it is let go;
//  (e) 闘気 twice heals twice; 突進の勢い is at its most in a slide; (f) 帯電した杭 goes to those outside the blow only;
//  (g) スキル拡張 and 持続詠唱 on 雄叫び, 回転刃 and 連鎖雷; (h) 金貨の盾 pays nothing for what cannot be taken off; (i) 免疫 on a slow laid by hand;
//  (j) an execute goes through a shield and plate; (k) the chaos core in a launcher's blast; (l) marks do not shrink; (m) holy water clears a leak.
//   node tests/saysdoes_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9867;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    const go = async (n) => {
      await J(p, `const GM = G.game; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.transitioning = false; G.player.dead = false; GM.enterArea(${n}, 'combat'); G.enemies.clear(); return 1;`);
      await p.until(`G.world && G.game.area === ${n}`, 60000); await sleep(400);
      await J(p, "const GM = G.game; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; G.enemies.clear(); return 1;");
    };
    // what each check starts from: none but the boons it names, nothing on you, no foes; and a foe that stands still
    await p.eval(`window.T = {
      clear: (ids) => { const P = G.player; G.enemies.clear(); P.buffs = new Map(ids || []); P.buffState = {}; P.temps = new Map(); P.st = {}; P.invulnT = 0; P.dead = false; P.recalc(); P.hp = P.stats.maxHp; P.os = 0; return P; },
      foe: (d, hp, s) => { const P = G.player, f = P.forward(), l = Math.hypot(f.x, f.z) || 1, a = s || 0, fx = f.x / l, fz = f.z / l;
        const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, new THREE.Vector3(P.pos.x + (fx * Math.cos(a) - fz * Math.sin(a)) * d, P.pos.y, P.pos.z + (fx * Math.sin(a) + fz * Math.cos(a)) * d), { noSplit: true });
        e.state = 'idle'; e.shield = 0; e.maxHp = e.hp = hp || 1e6; return e; } }; 1`);
    await go(3);

    // ---- (a) 雷の欠片
    const a = await J(p, "const P = T.clear([['r_thunder', 1]]), e = T.foe(6); G.buffs.emit('onPile', { pos: P.pos.clone(), dmg: 1000 }); return { lost: Math.round(e.maxHp - e.hp) };");
    check(a.lost > 0, `(a) the pile driver's bolts fall (${JSON.stringify(a)})`);

    // ---- (b) kept on you
    const b = await J(p, `const GM = G.game, P = T.clear([['d_adren', 1], ['e_goldweight', 1]]); GM.dev = null; const mx = P.stats.maxHp; GM.run.coins = 15000; P.hp = 10; G.buffs.emit('tick', 0.6);
      const on = [P.temps.has('d_adren'), P.stats.maxHp - mx]; P.temps = new Map(); P.recalc(); G.buffs.emit('tick', 0.6); const again = [P.temps.has('d_adren'), P.stats.maxHp - mx];
      P.hp = P.stats.maxHp; const full = P.hp; GM.saveRun(3, 'combat'); const d = GM.loadRun(); GM.applyPlayerSnap(d); return { on, again, full, back: P.hp, top: P.stats.maxHp };`);
    check(b.on[0] && b.on[1] > 50 && b.again[0] && b.again[1] === b.on[1] && b.back === b.full && b.top === b.full, `(b) on you again, your health as it was saved (${JSON.stringify(b)})`);

    // ---- (c) a slide out of a run held up by a reload
    const c0 = await J(p, "const P = T.clear([['m_slidereload', 1]]), W = G.weapons, w = P.weapon; G.game.dev = { god: true, speed: 1 }; P.yaw = 0; P.pitch = 0; P.sprintToggle = true; w.mag = 0; w.reserve = 200; const k = (G.BIND.forward || G.BIND.up || ['KeyW'])[0]; window._c = k; G.input.keys[k] = true; return { k, mag: w.mag };");
    await sleep(500);
    const c1 = await J(p, "const P = G.player, W = G.weapons, w = P.weapon; w.mag = 0; w.reloading = false; W.startReload(w, W.stats(w)); return { reloading: !!w.reloading, held: !!P.sprintToggle, sprinting: !!P.sprinting };");
    await sleep(200);
    const c2 = await J(p, "const P = G.player, w = P.weapon, r = { held: !!P.sprintToggle, sprinting: !!P.sprinting, reloading: !!w.reloading, t: w.reloadT }; G.input.pressed[G.BIND.crouch[0]] = true; G.input.keys[G.BIND.crouch[0]] = true; return r;");
    await sleep(250);
    const c3 = await J(p, "const P = G.player, w = P.weapon, r = { slid: !!P.sliding || (G.game.time - (P.slideEndT || -9)) < 1, reloading: !!w.reloading, mag: w.mag }; G.input.keys[window._c] = false; G.input.keys[G.BIND.crouch[0]] = false; P.sprintToggle = false; if (P.sliding) P.endSlide(); return r;");
    check(c1.reloading && c2.reloading && c2.held && c3.slid && !c3.reloading && c3.mag > 0, `(c) a slide in the middle of a reload ends it (${JSON.stringify([c0, c1, c2, c3])})`);

    // ---- (d) the grapple
    const d = await J(p, `const P = T.clear([['g_aerial', 1]]), gr = P.grapple, out = {}; gr.state = 'attached'; gr.t = 0; P.grappleCd = 0; G.buffs.emit('onKill', { src: 'bullet', pos: P.pos }); P.detachGrapple(false); out.kill = P.grappleCd;
      gr.state = 'attached'; P.detachGrapple(false); out.none = +P.grappleCd.toFixed(1); gr.state = 'none'; P.grappleCd = 0; return out;`);
    check(d.kill === 0 && d.none > 1, `(d) a kill on the line: ready again once let go, none: its cooldown (${JSON.stringify(d)})`);

    // ---- (e) 闘気 and 突進の勢い
    const e = await J(p, `const P = T.clear([['k_vigor', 1]]), heal = () => { P.hp = 50; G.buffs.emit('onKill', { src: 'melee', pos: P.pos }); return +(P.hp - 50).toFixed(2); }; const h1 = heal(); P.buffs.set('k_vigor', 2); const h2 = heal();
      T.clear([['k_momentum', 1]]); P.speedH = 3; const hit = (s) => { P.sliding = s; const c = { src: 'melee', bonus: 0, e: null }; G.buffs.emit('preHit', c); P.sliding = false; return +c.bonus.toFixed(3); }; return { h1, h2, walk: hit(false), slide: hit(true) };`);
    check(e.h1 > 0 && Math.abs(e.h2 - e.h1 * 2) < 0.05 && e.slide === 0.45 && e.walk < 0.2, `(e) two heal twice, a slide is at the most (${JSON.stringify(e)})`);

    // ---- (f) 帯電した杭
    const f = await J(p, "const P = T.clear(), near = T.foe(2), far = T.foe(9, 0, 0.5); G.combat.chain(P.pos.clone(), 4, 100, 14, { src: 'skill', pile: true, not: [near] }); return { near: Math.round(near.maxHp - near.hp), far: Math.round(far.maxHp - far.hp) };");
    check(f.near === 0 && f.far > 0, `(f) the pile driver's bolts go to those outside its blow (${JSON.stringify(f)})`);

    // ---- (g) the skills' reach and time
    const g = await J(p, `const A = G.abilities, C = G.combat, out = {}, ch = C.chain; const run = (ids) => { const P = T.clear(ids), r = {}; const cast = (id) => { const s = A.makeSlot(id); s.cd = 0; A.castNow(s); };
        cast('warcry'); r.cry = +(P.temps.get('warcry') || { t: 0 }).t.toFixed(2); cast('blades'); r.blades = +P.bladesR.toFixed(2); P.bladesT = 0; T.foe(8); let reach = 0; C.chain = function (a, n, dmg, range) { reach = range; }; try { P.pitch = 0; cast('chain'); } finally { C.chain = ch; } r.chain = +reach.toFixed(2); return r; };
      out.bare = run(); out.with = run([['sa_area', 1], ['sa_dur', 1]]); T.clear(); return out;`);
    check(g.bare.cry === 8 && Math.abs(g.with.cry - 9.2) < 0.02 && g.with.blades > g.bare.blades && g.bare.chain > 0 && Math.abs(g.with.chain / g.bare.chain - 1.12) < 0.01, `(g) a cry lasts longer, blades and lightning reach farther (${JSON.stringify(g)})`);

    // ---- (h) 金貨の盾
    const h = await J(p, "const GM = G.game, P = T.clear([['e_coinshield', 1]]), C = G.combat; GM.dev = null; GM.run.coins = 5000; C.damagePlayer(10, { src: 'fall', fixed: true }); const fall = GM.run.coins; P.invulnT = 0; P.hp = P.stats.maxHp; C.damagePlayer(10, { src: 'melee' }); return { fall, blow: GM.run.coins };");
    check(h.fall === 5000 && h.blow < 5000, `(h) coins for a blow, none for a fall (${JSON.stringify(h)})`);

    // ---- (i) 免疫
    const i = await J(p, "const wear = (ids) => { const P = T.clear(ids); P.st = { slow: 3, slowLv: 1 }; P.updateStatuses(0.4); return +(3 - P.st.slow).toFixed(3); }; return { bare: wear(), with: wear([['d_cleanse', 1]]) };");
    check(Math.abs(i.bare - 0.4) < 0.01 && Math.abs(i.with - 1) < 0.01, `(i) a slow wears off 2.5 times as fast (${JSON.stringify(i)})`);

    // ---- (j) executes
    const j = await J(p, "T.clear([['h_execute', 1]]); const e = T.foe(5, 1000); e.hp = 60; e.shield = 5000; e.maxShield = 5000; G.combat.damageEnemy(e, 5, { src: 'bullet', dir: G.player.forward(), pos: e.centerPos() }); return { alive: e.alive && e.hp > 0, hp: Math.round(e.hp) };");
    check(!j.alive, `(j) an execute goes through a shield (${JSON.stringify(j)})`);

    // ---- (k) the chaos core in a blast
    const k = await J(p, "T.clear(); const e = T.foe(5), w = G.weapons.make('starter'); w.atts.core = 'c_chaos'; const el = (info, src) => { G.Elem.preHit(e, info, src); return info.el || null; }; return { blast: el({ src: 'explosion', weapon: w }, 'explosion'), own: el({ src: 'explosion', weapon: w, el: 'fire' }, 'explosion'), bolt: el({ src: 'melee', weapon: w, el: 'volt', proc: true }, 'melee') };");
    check(!!k.blast && k.own === 'fire' && k.bolt === 'volt', `(k) the chaos core lays an element in a blast, and leaves one that is there (${JSON.stringify(k)})`);

    // ---- (l) marks
    const l = await J(p, "T.clear(); const e = T.foe(5); G.weapons.markPlain(e, 8); const a = [e.st.mark, e.st.markMul]; e.st.markMul = 2; G.weapons.markPlain(e, 3); return { a, b: [e.st.mark, e.st.markMul] };");
    check(l.a[0] === 8 && l.a[1] >= 1.6 && l.b[0] === 8 && l.b[1] === 2, `(l) a shorter, weaker mark does not take the place of the one there (${JSON.stringify(l)})`);

    // ---- (m) holy water
    const m = await J(p, "const P = T.clear(); P.elLeak = 5; P.elBrittle = 5; P.st = { burn: 3, burnLv: 2 }; G.abilities.applyItem('h_water'); return { leak: P.elLeak, brittle: P.elBrittle, au: P.au || null, burn: P.st.burn || 0 };");
    check(!m.leak && !m.brittle && !m.au && !m.burn, `(m) holy water clears what a reaction left too (${JSON.stringify(m)})`);

    check(!p.errs.length, 'no errors ' + p.errs.join(' | ').slice(0, 400));
  } catch (e) { fails.push(String(e)); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
