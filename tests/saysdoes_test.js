'use strict';
// Boons and gear that did not do what their words say (all of it found by reading, 2026-12-23), solo. Each does it now:
//  (a) 雷の欠片's bolts fall; (b) 火事場の馬鹿力 and 金塊 are on you again after a run taken up or a revival, the health it was saved with kept;
//  (c) スライドリロード: a slide comes out of a run a reload holds up, and ends the reload; (d) a kill on the line frees the grapple once it is let go;
//  (e) 闘気 twice heals twice; 突進の勢い is at its most in a slide; (f) 帯電した杭 goes to those outside the blow only;
//  (g) スキル拡張 and 持続詠唱 on 雄叫び, 回転刃 and 連鎖雷; (h) 金貨の盾 pays nothing for what cannot be taken off; (i) 免疫 on a slow laid by hand;
//  (j) an execute goes through a shield and plate; (k) the chaos core in a launcher's blast; (l) marks do not shrink; (m) holy water clears a leak.
// And those stronger than their words (2026-12-23, the user's: down to the words): (n) 金剛 stores half of what the guard took, once; (o) 万病 is +50%
//  on burning and on poison, once; (p) 喰魂の大鎌's layers count in its own blows only.
// Up to their words: (q) 王の印章 crowns the same foe again once its mark is out; (r) 元素の王 on 沸騰 and 熱融, once; (s) 武器の真髄's blade adds to the
//  chance of a crit; (t) 回避本能 runs its second from the slide's end; (u) イージス waits for a blow.
// Rockets and launchers: (w) their blasts crit, one draw a blast, by the gun's parts and yours, a hand's throw as before; (x) they take no part that
//  does nothing on them, and a save's comes back to the stash; (y) the gun's boons count a blast once, by what it was fired with; (z) range is speed.
// Boons that undid each other: (A) the pile driver reaches 14 m at most, its ring and its blow alike; (B) 毒爆 bursts at the most stacks there are;
//  (C) 火葬 with 氷の棺, (D) 焼けた杭 with 凍った杭: one or the other on each foe, and as before with one alone.
// Settled with the user on 2026-12-23, evening: (E) a pillar stops 廃都の番兵's ray, 鎖の亡者's chain and 氷の番人's spikes, and nothing in between
//  they land; (F) 鉄鎖 draws a foe in to just before you, past you never, through a wall never; (G) a shadow shoots half your shot; (H) 透明化's sure
//  crit is on the whole of one attack, 暗殺術 with it, and on no other; (I) 刃の追加 cuts oftener; (J) 乱反射 on bolts and nails; (K) 鮮血 / 貪食 / 血の奔流
//  heal to 8% at once, nothing else over 5%; (L) the kit's own parts sell for 0 wherever they are, a save old or new; (M) EMP's 2.5 s; (N) 防弾盾 counts.
// Settled on 2026-12-25: (O) 抜刀術 and 受け流し are on every foe of the one swing, and on no other; (P) 手応え and 冴え come once a shot, however many
//  pellets or foes, once a swing, and once a moment of anything else.
//  (Q) the damage in a skill's text on a stand, a stone or a tooltip is what its own card says at Lv1, not the table's.
//  (R) 余剰の血 and 血の鎧 make a shield of all that is past full health, up to what they say, the heal still held to the pool; 茨の鎧 strikes a
//  field's own foe once a blow; 生贄 with nobody near leaves the blow to you; 回転刃 and 剣舞 cut as hard in any area.
//  (S) 弱点看破 counts on each foe an attack goes through or breathes on, as on one alone; two foes shot at in turn start anew each time.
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
        cast('warcry'); r.cry = +(P.temps.get('warcry') || { t: 0 }).t.toFixed(2); cast('blades'); r.blades = +P.bladesR.toFixed(2); P.bladesT = 0; T.foe(8); T.foe(3); /* (one close by too: on a slope the far one may be out of sight) */ let reach = 0; C.chain = function (a, n, dmg, range) { reach = range; }; try { P.pitch = 0; cast('chain'); } finally { C.chain = ch; } r.chain = +reach.toFixed(2); return r; };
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

    // ---- (n) 金剛
    const n = await J(p, "const P = T.clear([['k_kongo', 1]]); G.buffs.emit('onGuard', { cut: 35, amount: 100 }); return { store: (P.buffState.k_kongo || {}).store };");
    check(n.store === 50, `(n) half of what the guard took is stored (${JSON.stringify(n)})`);

    // ---- (o) 万病
    const o = await J(p, `const C = G.combat; const run = (ids) => { T.clear(ids); const e = T.foe(5); G.Elem.setAura(e, 'fire', 9); C.status(e, 'burn', 1); const burnK = e.st.burnK, burnT = e.st.burn; e.st = {}; C.status(e, 'poison', 4); const poisonT = e.st.poison;
      let tick = 0; const de = C.damageEnemy; C.damageEnemy = function (q, d, i) { if (i && i.elem === 'poison') tick = d; return 0; }; try { e.st.tick = 0; C.updateStatus(e, 0.01); } finally { C.damageEnemy = de; } return { burnK, burnT, poisonT, tick }; };
      const a = run(), b = run([['x_master', 1]]); return { burn: +(b.burnK / a.burnK).toFixed(3), poison: +(b.tick / a.tick).toFixed(3), burnT: +(b.burnT / a.burnT).toFixed(3), poisonT: +(b.poisonT / a.poisonT).toFixed(3) };`);
    check(o.burn === 1.5 && o.poison === 1.5 && o.burnT === 1.5 && o.poisonT === 1.5, `(o) burning and poison half as strong again, half as long again (${JSON.stringify(o)})`);

    // ---- (p) 喰魂の大鎌
    const pd = await J(p, `const C = G.combat, W = G.weapons, P = T.clear(), was = [P.melee, P.meleeMode, W.devour || 0];
      const swing = (id, layers) => { G.enemies.clear(); T.foe(1.6); P.melee = W.makeMelee(id); P.meleeMode = true; P.pitch = 0; W.devour = layers; let d = 0; const de = C.damageEnemy; C.damageEnemy = function (q, a, i) { if (i && i.src === 'melee' && !i.proc && !d) d = a; return 0; };
        try { W.updateMeleeMode(0.001); Object.assign(W.ms, { ph: 'light', t: 0, dur: 9, hitAt: 0, hitDone: false }); W.updateMeleeMode(0.001); } finally { C.damageEnemy = de; W.stopSwing(); } return d; };
      const other = G.MELEE.find((d) => d.mcat === 'blade' && d.trait !== 'devour').id, r = { own: +(swing('m_devour', 10) / swing('m_devour', 0)).toFixed(3), other: +(swing(other, 10) / swing(other, 0)).toFixed(3) };
      P.melee = was[0]; P.meleeMode = was[1]; W.devour = was[2]; return r;`);
    check(pd.own === 1.8 && pd.other === 1, `(p) its layers in its own blows, none in another's (${JSON.stringify(pd)})`);

    // ---- (q) 王の印章
    const q = await J(p, `const W = G.weapons, GM = G.game; T.clear(); const e = T.foe(5), t0 = GM.time, r = {}; W.crown(e); r.first = e.st.mark; e.st.mark = 4; W.crown(e); r.on = e.st.mark; e.st.mark = 0; GM.time = t0 + 10.1; W.crown(e); r.again = e.st.mark; r.mul = e.st.markMul; GM.time = t0;
      const o = T.foe(8); e.hp = 0; W.onKillTrait(e, { src: 'bullet' }); r.jump = o.st.mark; return r;`);
    check(q.first === 10 && q.on === 4 && q.again === 10 && q.mul === 1.6 && q.jump === 10, `(q) crowned again once the mark has run out, not before; it jumps as it did (${JSON.stringify(q)})`);

    // ---- (r) 元素の王
    const r = await J(p, "const E = G.Elem, run = (ids) => { T.clear(ids); return [E.ampMul('boil', 2), E.ampMul('thaw', 2), E.effMul('blast')]; }; const a = run(), b = run([['x_myth', 1]]); return a.map((v, i) => +(b[i] / v).toFixed(3));");
    check(r.every((v) => v === 1.6), `(r) 沸騰, 熱融 and the others 60% harder (${JSON.stringify(r)})`);

    // ---- (s) 武器の真髄
    const s = await J(p, `const W = G.weapons, P = T.clear([['k_weaponway', 1]]), was = P.melee; P.melee = W.makeMelee(G.MELEE.find((d) => d.mcat === 'blade').id); const c = { src: 'melee', bonus: 0, e: null }; G.buffs.emit('preHit', c);
      const rnd = Math.random; let n = 0; P.stats.critChance = 0.5; const e = T.foe(3); Math.random = () => 0.65; try { const i = { src: 'melee', pos: e.centerPos() }; G.combat.damageEnemy(e, 10, i); n = i.wasCrit; } finally { Math.random = rnd; } P.recalc(); P.melee = was; return { add: c.critAdd, force: !!c.forceCrit, at65: n };`);
    check(s.add === 0.2 && !s.force && s.at65, `(s) +20% on the chance itself: 50% is 70% (${JSON.stringify(s)})`);

    // ---- (t) 回避本能
    const t = await J(p, "const P = T.clear([['m_dashdodge', 1]]), left = () => +(P.temps.get('m_dashdodge') || { t: 0 }).t.toFixed(2), r = {}; P.sliding = true; G.buffs.emit('tick', 0.016); r.start = left(); P.temps.get('m_dashdodge').t = 0.2; G.buffs.emit('tick', 0.016); r.late = left(); P.sliding = false; G.buffs.emit('tick', 0.016); r.end = left(); T.clear([['m_dashdodge', 1]]); G.buffs.emit('onDash', {}); r.dash = left(); return r;");
    check(t.start === 1 && t.late === 1 && t.end === 1 && t.dash === 1, `(t) a whole second left at the slide's end (${JSON.stringify(t)})`);

    // ---- (u) イージス
    const u = await J(p, "const GM = G.game, C = G.combat, P = T.clear([['d_aegis', 1]]); GM.dev = null; const s = (P.buffState.d_aegis = { ready: true, t: 0 }), take = (i) => { P.invulnT = 0; P.hp = P.stats.maxHp; C.damagePlayer(5, i); return [s.ready, P.hp < P.stats.maxHp]; }; return { dot: take({ src: 'dot' }), fall: take({ src: 'fall' }), lava: take({ src: 'aoe', tick: true }), leak: take({ src: 'react', fixed: true }), blow: take({ src: 'melee' }) };");
    check([u.dot, u.fall, u.lava, u.leak].every((v) => v[0] && v[1]) && !u.blow[0] && !u.blow[1], `(u) held through ticks and a fall, spent on a blow (${JSON.stringify(u)})`);

    // ---- (w) crits of a rocket and a launcher's round
    await p.eval(`T.round = (id, atts, gren, mag) => { const W = G.weapons, C = G.combat, P = G.player, w = W.make(id); Object.assign(w.atts, atts || {}); w.ver++; if (mag !== undefined) w.mag = mag; let b = null; const sp = C.spawnProjectile; C.spawnProjectile = (o) => { b = o; return o; };
        try { W.fireProjectile(w, gren ? Object.assign({}, W.stats(w), { glRound: gren }) : W.stats(w), P.eyePos(), P.eyePos(), P.forward()); } finally { C.spawnProjectile = sp; } return b; };
      T.go = (b) => { const C = G.combat, es = [T.foe(5), T.foe(5, 0, 0.15), T.foe(5, 0, -0.15)], at = es[0].centerPos(); b.info.noFx = true; if (b.onDetonate) b.onDetonate({ pos: at, dmg: b.dmg, explode: b.explode }); else C.explode(at, b.explode, b.dmg, b.info); const r = es.map((e) => e.maxHp - e.hp); G.enemies.clear(); return r; }; 1`);
    const w = await J(p, `const P = T.clear(), lost = (cc, id, atts, gren) => { P.stats.critChance = cc; const v = T.go(T.round(id, atts, gren))[0]; return v; }, k = (id, atts, gren) => +(lost(1, id, atts, gren) / lost(0, id, {}, gren)).toFixed(3), r = {};
      r.rocket = k('k_bastion'); r.part2 = k('k_bastion', { trigger: 't_crit' }); r.gl = k('q_thumper', null, 'g_frag'); r.part = T.round('k_bastion', { trigger: 't_crit' }).info.critBonus;
      P.stats.critChance = 0.5; let same = 0, hit = 0; for (let i = 0; i < 40; i++) { const v = T.go(T.round('k_bastion')).map((x) => Math.round(x)), top = Math.round(v[0]); const c = [v[1] / v[0], v[2] / v[0]]; if (Math.abs(c[0] - c[1]) < 0.02 && c[0] > 0.8 && c[0] < 1.2) same++; r.lo = Math.min(r.lo || 1e9, top); r.hi = Math.max(r.hi || 0, top); }
      r.same = same; r.spread = +(r.hi / r.lo).toFixed(2); const hand = (cc) => { P.stats.critChance = cc; const e = T.foe(5); G.abilities.grenadeEffect('g_frag', e.centerPos(), 100); const v = e.maxHp - e.hp; G.enemies.clear(); return v; }; r.hand = +(hand(1) / hand(0)).toFixed(3); P.recalc(); return r;`);
    check(w.rocket === 1.5 && w.part2 === 1.8 && w.gl === 1.5 && w.part === 0.2 && w.same === 40 && w.spread === 1.5 && w.hand === 1, `(w) a blast crits, all of it or none (${JSON.stringify(w)})`);

    // ---- (x) parts a launcher has no use for
    const x = await J(p, `const GM = G.game, P = T.clear(), ok = (a, g) => G.attOk(G.ATT_BY_ID[a], G.WEAPON_BY_ID[g]), no = ['b_rifled', 'a_pierce', 'a_bleed', 'a_drill', 'a_match', 't_match', 'o_2x'], yes = ['t_crit', 'o_hunter', 'o_seer', 't_magic', 'b_long']; const boom = G.WEAPONS.filter((g) => g.proj && g.proj.explode).map((g) => g.id);
      const r = { n: boom.length, none: boom.every((g) => no.every((a) => !ok(a, g))), all: boom.every((g) => yes.every((a) => ok(a, g) === !G.WEAPON_BY_ID[g].one)), bolt: [...no, ...yes].every((a) => ok(a, 'c_hunter')) };
      const was = P.weapons, gun = G.weapons.make('k_bastion'), put = G.weapons.make('q_thumper'); gun.atts.barrel = 'b_rifled'; gun.atts.trigger = 't_crit'; put.atts.ammo = 'a_pierce'; P.weapons = [gun]; P.wIdx = 0; const it = GM.gunItem(put), s = G.Inv.findSpot(P.bag, it); if (s) { Object.assign(it, s); P.bag.items.push(it); } r.room = !!s;
      GM.saveRun(3, 'combat'); GM.applyPlayerSnap(GM.loadRun()); const st = [...P.attStash], g2 = P.weapons[0]; r.gun = [g2.id, g2.atts.barrel || null, g2.atts.trigger || null]; r.back = [st.includes('b_rifled') && st.includes('t_crit'), st.includes('a_pierce')]; P.attStash = []; P.bag.items = P.bag.items.filter((q) => q.id !== 'q_thumper'); P.weapons = was; P.recalc(); return r;`);
    check(x.n === 7 && x.none && x.all && x.bolt && x.gun[0] === 'k_bastion' && !x.gun[1] && !x.gun[2] && x.back[0] && (x.back[1] || !x.room), `(x) no part that does nothing, those a save has are back in the stash (${JSON.stringify(x)})`);

    // ---- (y) the gun's boons in a blast
    const y = await J(p, `const C = G.combat, r = {}, P = T.clear(), one = (ids, mag, st) => { T.clear(ids); P.stats.critChance = 0; if (st) P.buffState.h_firstb = st; const b = T.round('k_bastion', null, null, mag); return b; }, base = T.go(one([], 9))[0], k = (b) => +(T.go(b)[0] / base).toFixed(3);
      r.last = k(one([['h_last', 1]], 1)); r.notLast = k(one([['h_last', 1]], 5)); r.first = k(one([['h_firstb', 1]], 9, { k: 2, on: true })); const ads = P.adsActive; P.adsActive = false; let b = one([['h_hip', 1]], 9); P.adsActive = true; r.hip = k(b); b = one([['h_ads', 1]], 9); P.adsActive = false; r.ads = k(b); r.adsMod = 1 + P.stats.adsDmg; b = one([['h_ads', 1]], 9); P.adsActive = true; r.noAds = k(b); P.adsActive = ads;
      let bolts = 0; const sb = C.soulBolt; C.soulBolt = () => { bolts++; }; try { for (let i = 0; i < 4; i++) { const q = one([], 9); P.buffs = new Map([['h_echo', 1]]); if (!i) P.buffState = {}; else P.buffState = r.st; T.go(q); r.st = P.buffState; } } finally { C.soulBolt = sb; } r.bolts = bolts; delete r.st; P.recalc(); T.clear(); return r;`);
    check(y.last === 2 && y.notLast === 1 && y.first === 1.3 && y.hip === 1.15 && Math.abs(y.ads - y.adsMod) < 0.002 && y.adsMod > 1 && y.noAds === 1 && y.bolts === 1, `(y) the gun's boons in a blast, one round one count (${JSON.stringify(y)})`);

    // ---- (S) 弱点看破, by the foe
    const S = await J(p, `const C = G.combat, GM = G.game, t0 = GM.time; let now = t0; T.clear([['h_focus', 1]]); G.player.stats.critChance = -9; const r = {};
      const run = (n, tok, rounds, turn) => { G.enemies.clear(); const L = Array.from({ length: n }, (_, i) => T.foe(5 + i * 3)), o = L.map(() => []); for (let i = 0; i < rounds; i++) { GM.time = (now += 0.06); const t = tok ? {} : null; L.forEach((e, k) => { if (turn) GM.time = (now += 0.06); const h = e.hp; C.damageEnemy(e, 100, { src: 'bullet', tok: turn ? {} : t }); o[k].push(h - e.hp); }); } return o.map((a) => +(a[a.length - 1] / a[0]).toFixed(3)); };
      try { r.one = run(1, false, 12); r.flame = run(3, false, 12); r.through = run(2, true, 12); r.turn = run(2, true, 6, true); } finally { GM.time = t0; } T.clear(); return r;`);
    check([...S.one, ...S.flame, ...S.through].every((v) => v === 1.2) && S.turn.every((v) => v === 1), `(S) 弱点看破 on each foe of an attack, none on two in turn (${JSON.stringify(S)})`);

    // ---- (z) range is speed
    const z = await J(p, "T.clear(); const v = (id, atts) => T.round(id, atts).vel.length(); const r = G.WEAPONS.filter((g) => g.proj).map((g) => [+(v(g.id) / g.proj.speed).toFixed(3), +(v(g.id, { barrel: 'b_long' }) / g.proj.speed).toFixed(3)]); return { n: r.length, plain: r.every((q) => q[0] === 1), long: r.every((q) => q[1] === 1.25) };");
    check(z.n === 15 && z.plain && z.long, `(z) a longer barrel, a faster round on all fifteen (${JSON.stringify(z)})`);

    // ---- (A) the pile driver's reach
    const A1 = await J(p, `const P = T.clear([['p_myth', 1], ['p_rad3', 4]]), r = { r: +P.pileRadius().toFixed(2), shown: +P.pileInfo().radius.toFixed(2) }; const plain = T.clear([]).pileRadius(); r.base = +plain.toFixed(2); r.wide = +T.clear([['p_rad3', 4]]).pileRadius().toFixed(2);
      T.clear([['p_myth', 1], ['p_rad3', 4]]); const near = T.foe(17), far = T.foe(20), rs = [], ring = G.fx.ring; G.fx.ring = function (a, b) { rs.push(+b.toFixed(1)); return ring.apply(this, arguments); }; try { P.pileStartY = P.pos.y + 5; P.pileImpact(); } finally { G.fx.ring = ring; }
      r.ring = Math.max(...rs); r.near = near.maxHp - near.hp > 0; r.far = far.maxHp - far.hp > 0; r.los = G.combat.pileLos(P.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), near); G.enemies.clear(); P.pileLandT = 0; return r;`);
    check(A1.r === 18 && A1.shown === 18 && A1.wide === 14 && A1.base === 5.5 && A1.ring === 18 && (A1.near || !A1.los) && !A1.far, `(A) 14 m at most, 18 with 垂直落下 (${JSON.stringify(A1)})`);

    // ---- (B) 毒爆
    const B1 = await J(p, `const C = G.combat, run = (ids) => { T.clear(ids); const e = T.foe(5), gas = G.fx.gas; let n = 0, at = 0; G.fx.gas = () => { n++; }; try { for (let i = 1; i <= 25 && !n; i++) { C.status(e, 'poison', 1); at = i; } } finally { G.fx.gas = gas; } const r = [n, at, e.st.poisonStacks]; G.enemies.clear(); return r; };
      return { plain: run([['x_toxburst', 1]]), more: run([['x_toxburst', 1], ['h_corrode', 1]]), most: run([['x_toxburst', 1], ['h_corrode', 2]]) };`);
    check(B1.plain[1] === 8 && B1.more[1] === 13 && B1.most[1] === 18 && [B1.plain, B1.more, B1.most].every((q) => q[0] === 1 && q[2] === 0), `(B) bursts at the most it can hold (${JSON.stringify(B1)})`);

    // ---- (C) 火葬 and 氷の棺, (D) 焼けた杭 and 凍った杭
    const D1 = await J(p, `const C = G.combat, EL = G.Elem, n = (es) => [es.filter((e) => EL.auraOf(e) === 'fire').length, es.filter((e) => EL.auraOf(e) === 'ice').length], six = () => [0, 1, 2, 3, 4, 5].map((i) => T.foe(3, 0, -0.4 + i * 0.16)), r = {};
      const kill = (ids) => { T.clear(ids); const es = six(); G.buffs.emit('onKill', { e: es[0], pos: es[2].pos.clone(), src: 'bullet' }); const v = n(es); G.enemies.clear(); return v; };
      r.ash = kill([['k_ash', 1]]); r.grave = kill([['k_icegrave', 1]]); r.both = kill([['k_ash', 1], ['k_icegrave', 1]]);
      const pile = (ids) => { const P = T.clear(ids); C.zones.length = 0; const es = six(); P.pileStartY = P.pos.y; P.pileImpact(); const v = n(es), z = C.zones.find((q) => q.kind === 'fire'), ice = es.filter((e) => EL.auraOf(e) === 'ice'); const h0 = ice.map((e) => e.hp); if (z) { z.tick = 0; C.update(1 / 60); } const w = n(es), burnt = ice.filter((e) => e.st.burn > 0).length, hurt = ice.filter((e, i) => e.hp < h0[i]).length; C.zones.length = 0; G.enemies.clear(); P.pileLandT = 0; return [v, w, burnt, !!z && hurt === ice.length]; };
      r.pFire = pile([['p_fire', 1]]); r.pFrost = pile([['p_frost', 1]]); r.pBoth = pile([['p_fire', 1], ['p_frost', 1]]); return r;`);
    const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    check(eq(D1.ash, [6, 0]) && eq(D1.grave, [0, 6]) && eq(D1.both, [3, 3]), `(C) 火葬 and 氷の棺, half each (${JSON.stringify([D1.ash, D1.grave, D1.both])})`);
    check(eq(D1.pFire[0], [6, 0]) && eq(D1.pFrost[0], [0, 6]) && eq(D1.pBoth[0], [3, 3]) && eq(D1.pBoth[1], [3, 3]) && D1.pBoth[2] === 0 && D1.pBoth[3], `(D) 焼けた杭 and 凍った杭, half each, and the fire on the ground keeps to its own (${JSON.stringify([D1.pFire, D1.pFrost, D1.pBoth])})`);

    // ---- the ones settled in the evening: up on a floor of their own, high over the area, with nothing else about
    await p.eval(`Object.assign(T, { V: (x, y, z) => new THREE.Vector3(x, y, z), Y: 700, made: [],
      box: (x0, y0, z0, x1, y1, z1) => { const c = G.world.addCollider(x0, y0, z0, x1, y1, z1, { surf: 'stone' }); T.made.push(c); return c; },
      up: (ids) => { G.ui.clearScreen(); G.game.state = 'playing'; const P = T.clear(ids); if (!T.home) T.home = [P.pos.clone(), P.yaw, P.pitch]; const [h] = T.home; T.o = T.V(h.x, T.Y, h.z); T.box(h.x - 30, T.Y - 1, h.z - 30, h.x + 30, T.Y, h.z + 30); T.stand(); return P; },
      stand: () => { const P = G.player; P.pos.copy(T.o); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = 0; P.meleeMode = false; P.adsActive = false; const f = P.forward(), o = P.pos.clone(); o.y += P.height * 0.92; G.camera.position.copy(o); if (P._fpEye) P._fpEye.copy(o); G.camera.lookAt(o.add(f)); G.camera.updateMatrixWorld(true); return f; },
      down: () => { const P = G.player; for (const c of T.made) G.world.removeCollider(c); T.made = []; G.enemies.clear(); G.abilities.flows.length = 0; G.abilities.tasks.length = 0; P.temps = new Map(); P.recalc(); P.pos.copy(T.home[0]); P.yaw = T.home[1]; P.pitch = T.home[2]; T.home = null; },
      put: (id, d, hp, side) => { const P = G.player, f = P.forward(), e = G.enemies.spawn(G.ENEMY_BY_ID[id], 5, T.V(P.pos.x + f.x * d - f.z * (side || 0), P.pos.y, P.pos.z + f.z * d + f.x * (side || 0)), { noSplit: true }); e.state = 'idle'; e.shield = 0; e.maxHp = e.hp = hp || 1e6; e.model.inner.position.y = 0; e.model.group.scale.setScalar(1); e.model.group.position.copy(e.pos); e.model.group.updateMatrixWorld(true); e.updateHits(); return e; }, // (as it stands after its first frame: a round finds it)
      // every blow on a foe while fn runs, as it was asked for: [foe, damage, info]
      blows: (fn) => { const C = G.combat, dm = C.damageEnemy, L = []; C.damageEnemy = function (e, d, i) { const at = [e, d, i || {}]; L.push(at); return dm.apply(this, arguments); }; try { fn(); } finally { C.damageEnemy = dm; } return L; },
      aug: (sk, k) => G.BUFFS.find((b) => b.skill === sk && b.sm && b.sm[k]).id }); 1`);

    // ---- (E) behind a pillar
    const E1 = await J(p, `const r = {}, one = (id, d, wall) => { const P = T.up(), C = G.combat, f = P.forward(), e = T.put(id, d); let n = 0; if (wall) { const x = P.pos.x + f.x * 2.2, z = P.pos.z + f.z * 2.2; T.box(x - 1.6, T.Y, z - 0.5, x + 1.6, T.Y + 4, z + 0.5); }
        e.model.group.updateMatrixWorld(true); const dp = C.damagePlayer; C.damagePlayer = (a, i) => { if (i && i.attacker === e) n++; return 0; };
        try { const t = e.target(); e.attackState = { kind: e.def.attack, t: 0, wind: 0.6 }; for (let i = 0; i < 300 && e.attackState; i++) { const to = t.pos.clone().sub(e.pos); e.yaw = Math.atan2(to.x, to.z); e.updateAttack(1 / 60, t, to, Math.hypot(to.x, to.z)); } } finally { C.damagePlayer = dp; T.down(); } return n; };
      for (const [id, d] of [['ff_sentinel', 9], ['ff_hookwraith', 8], ['ff_icewarden', 8]]) r[id] = [one(id, d, false), one(id, d, true)]; return r;`);
    check(Object.values(E1).every((q) => q[0] > 0 && q[1] === 0), `(E) a pillar keeps the ray, the chain and the spikes off, without one they land [open, behind it] (${JSON.stringify(E1)})`);

    // ---- (F) 鉄鎖
    const F1 = await J(p, `const A = G.abilities, r = {}, one = (id, d, wall) => { const P = T.up(), f = P.forward(), e = T.put(id, d), sk = A.makeSlot('anchorstorm'); let past = false, ok; const at = () => (e.pos.x - P.pos.x) * f.x + (e.pos.z - P.pos.z) * f.z;
        try { P.skills[1] = sk; ok = A.castNow(sk); if (wall) { const x = P.pos.x + f.x * 4, z = P.pos.z + f.z * 4; T.box(x - 3, T.Y, z - 0.3, x + 3, T.Y + 5, z + 0.3); } for (let i = 0; i < 120; i++) { A.tickTasks(1 / 60); past = past || at() < 0; } return [ok, +(at() - e.radius).toFixed(2), past]; } finally { T.down(); } };
      const s0 = G.player.skills[1]; try { r.near = one('brute_normal', 4); r.far = one('brute_normal', 9); r.wall = one('brute_normal', 9, true); } finally { G.player.skills[1] = s0; } return r;`);
    check([F1.near, F1.far].every((q) => q[0] && Math.abs(q[1] - 1.2) < 0.15 && !q[2]) && F1.wall[1] > 3.5 && !F1.wall[2], `(F) drawn in to 1.2 m before you and no further, a wall holds it [cast, how far its body stops, past you] (${JSON.stringify(F1)})`);

    // ---- (G) a shadow's shot
    const G1 = await J(p, `const A = G.abilities, W = G.weapons, r = {}, was = [G.player.weapons, G.player.wIdx, G.player.stats.critChance], P = G.player, one = (id, d) => { T.up(); const w = W.make(id); P.weapons = [w]; P.wIdx = 0; const e = T.put('brute_normal', d);
        A.shadows = { list: [-1.5, 1.5].map((x) => { const g = new THREE.Group(); g.position.set(T.o.x + x, T.Y, T.o.z); G.scene.add(g); return { g }; }), t: 9, k: 0.5, area: G.game.area };
        try { const s = Object.assign({}, W.stats(w), { spread: 0, adsSpread: 0, doubleShot: 0, proj: null, ricochet: 0 }); T.stand(); const L = T.blows(() => W.shoot(w, s)); const own = L.filter((q) => !q[2].proc).reduce((a, q) => a + q[1], 0), sh = L.filter((q) => q[2].proc && q[2].src === 'bullet').map((q) => q[1]); return [sh.length, +(sh[0] / own).toFixed(3), +(sh[1] / own).toFixed(3)]; } finally { A.shadowEnd(); T.down(); } };
      try { r.rifle = one('a_ranger', 5); r.scout = one('n_scout', 12); } finally { P.weapons = was[0]; P.wIdx = was[1]; W.dirty = true; } return r;`);
    check([G1.rifle, G1.scout].every((q) => q[0] === 2 && q[1] > 0.46 && q[1] < 0.54 && q[2] > 0.46 && q[2] < 0.54), `(G) each shadow's shot is half of yours [shots, a half, a half] (${JSON.stringify(G1)})`);

    // ---- (H) 透明化
    const H1 = await J(p, `const A = G.abilities, W = G.weapons, C = G.combat, P = G.player, r = {}, was = [P.weapons, P.wIdx, P.skills[1], P.meleeMode], hide = (more) => { T.up(more ? [[T.aug('cloak', 'x_assassin'), 1]] : []); const sk = P.skills[1] = A.makeSlot('cloak'); A.castNow(sk); };
      const shot = (w) => { T.stand(); P.stats.critChance = 0; const s = Object.assign({}, W.stats(w), { spread: 0, adsSpread: 0, doubleShot: 0, critChance: 0 }); const L = T.blows(() => W.shoot(w, s)).filter((q) => !q[2].proc); return [L.length, L.filter((q) => q[2].forceCrit).length, L.length ? +(L[0][2].cloakAdd || 0).toFixed(2) : -1]; };
      const gun = (more) => { hide(more); try { const w = W.make('g_breacher'); w.mag = 5; P.weapons = [w]; P.wIdx = 0; T.put('brute_normal', 2.5); const on = P.temps.has('cloak'), a = shot(w), off = !P.temps.has('cloak'), b = shot(w); return { on, a, off, b }; } finally { T.down(); } };
      const blade = () => { hide(false); try { P.weapons = was[0]; P.wIdx = was[1]; T.put('brute_normal', 1.9, 0, -0.5); T.put('brute_normal', 1.9, 0, 0.5); T.stand(); P.meleeMode = true; W.melee.equip(true); P.stats.critChance = 0; const go = () => T.blows(() => { G.input.mouse[0] = true; for (let i = 0; i < 90; i++) { W.updateMeleeMode(1 / 60); G.input.mouse[0] = false; } }).filter((q) => q[2].src === 'melee' && !q[2].proc); const a = go(), off = !P.temps.has('cloak'), b = go(); return { a: [a.length, a.filter((q) => q[2].forceCrit).length], off, b: [b.length, b.filter((q) => q[2].forceCrit).length] }; } finally { G.input.mouse[0] = false; T.down(); } };
      try { r.gun = gun(false); r.more = gun(true).a; r.blade = blade(); } finally { P.weapons = was[0]; P.wIdx = was[1]; P.skills[1] = was[2]; P.meleeMode = was[3]; W.melee.equip(!!P.meleeMode); W.dirty = true; P.recalc(); } return r;`);
    check(H1.gun.on && H1.gun.a[0] > 4 && H1.gun.a[1] === H1.gun.a[0] && H1.gun.off && H1.gun.b[0] > 4 && H1.gun.b[1] === 0 && H1.gun.a[2] === 0.5 && H1.more[2] === 1.5, `(H) every pellet of the first shot, none of the next; 暗殺術 +100% on it (${JSON.stringify([H1.gun, H1.more])})`);
    check(H1.blade.a[0] === 2 && H1.blade.a[1] === 2 && H1.blade.off && H1.blade.b[0] === 2 && H1.blade.b[1] === 0, `(H) a swing at two: both, and the next none (${JSON.stringify(H1.blade)})`);

    // ---- (I) 刃の追加
    const I1 = await J(p, `const C = G.combat, P = G.player, t0 = G.game.time, one = (n) => { T.up(); const e = T.put('brute_normal', 3); P.bladesT = 9; P.bladesN = n; P.bladesR = 3; P.bladesDps = 100; P.bladesSk = 'blades'; P.bladesUlt = false; try { return T.blows(() => { for (let i = 0; i < 480; i++) { G.game.time += 1 / 60; P.pos.copy(T.o); C.update(1 / 60); } }).filter((q) => q[0] === e && q[2].sk === 'blades').length; } finally { P.bladesT = 0; G.game.time = t0; T.down(); } }; return [one(6), one(9)];`);
    check(I1[0] >= 18 && I1[0] <= 24 && I1[1] / I1[0] > 1.35 && I1[1] / I1[0] <= 1.55, `(I) three blades more, half as many cuts again in 8 s (${JSON.stringify(I1)})`);

    // ---- (J) 乱反射
    const J1 = await J(p, `const C = G.combat, W = G.weapons, P = G.player, was = [P.weapons, P.wIdx], one = (id, on, far) => { T.up(); const w = W.make(id); P.weapons = [w]; P.wIdx = 0; const es = [T.put('brute_normal', 5), T.put('brute_normal', 6, 0, 5), T.put('brute_normal', 6.5, 0, far ? 12 : 7.8)]; if (on) { W._ricoMul = 1; C.temp('ricostorm', 9, {}, ''); } try { T.stand(); const s = Object.assign({}, W.stats(w), { spread: 0, adsSpread: 0, doubleShot: 0, pierce: 0 }); const L = T.blows(() => { if (s.proj) W.fireProjectile(w, s, W.muzzleWorld(), G.camera.position.clone(), P.forward()); else W.traceShot(w, s, G.camera.position.clone(), P.forward(), W.muzzleWorld(), 1); for (let i = 0; i < 180; i++) C.update(1 / 60); }).filter((q) => !q[2].proc && q[2].src === 'bullet'); return es.map((e) => L.filter((q) => q[0] === e).length).join(''); } finally { T.down(); } };
      try { return { nail: [one('t_rivet', false), one('t_rivet', true)], bolt: [one('c_hunter', false), one('c_hunter', true)], far: ['t_rivet', 'a_ranger'].map((id) => one(id, true, true)) }; } finally { P.weapons = was[0]; P.wIdx = was[1]; W.dirty = true; }`);
    check([J1.nail, J1.bolt].every((q) => q[0] === '100' && q[1] === '111'), `(J) a nail and a bolt go on to two more foes, only while it lasts [the three foes' hits] (${JSON.stringify(J1)})`);
    // (the first is nearer to the second than the third is: it goes on to the third all the same)
    check(J1.far.every((q) => q === '111'), `(J) and never back to one it has been through, a nail and a plain round (${J1.far.join(' ')})`);

    // ---- (K) the pool of the healing blows
    const K1 = await J(p, `const C = G.combat, P = T.clear(), mx = P.stats.maxHp, k = P.stats.healMul || 0, t0 = G.game.time, one = (big, s) => { P.hp = 1; return +(C.leech(1e6, false, big) / mx).toFixed(3); }, fresh = () => { P._lsB = P._lsX = P._lsT = undefined; }, r = {};
      try { fresh(); r.plain = [one(false), one(false)]; fresh(); r.big = [one(true), one(true)]; G.game.time += 1; r.after = one(true); fresh(); r.mix = [one(false), one(true)]; } finally { G.game.time = t0; fresh(); P.hp = mx; } return r;`);
    check(K1.plain.join() === '0.05,0' && K1.big.join() === '0.08,0' && Math.abs(K1.after - 0.02) < 0.002 && K1.mix.join() === '0.05,0.03', `(K) 8% at once with the 派生, 5% without, 2% a second as before (${JSON.stringify(K1)})`);
    const K2 = await J(p, "return G.BUFFS.filter((b) => b.sm && /5%から8%/.test(b.desc)).map((b) => b.name);");
    check(['鮮血', '貪食', '血の奔流'].every((n) => K2.some((q) => q.includes(n))), `(K) the three of them say so (${K2.join(' ')})`);

    // ---- (L) the kit's own parts
    const L1 = await J(p, `const P = G.player, W = G.weapons, GM = G.game, PW = G.Pawn, IV = G.Inv, was = P.cls, r = {}, worth = () => P.bag.items.filter((q) => q.type === 'att').map((q) => q.id + ':' + IV.value(q)).join(), snap = GM.playerSnap();
      try { P.cls = 'sniper'; P.resetRun(); const w = P.weapons[0], id = w.atts.optic; r.id = id; r.same = G.attBase(id) === 'o_x2' && W.stats(w).zoom === 2; const mat = () => G.Areas.alchItems().filter((x) => x.cat === 'att' && x.d.id === 'o_x2').map((x) => x.uid.slice(0, 5)).join(); r.alch = [mat()]; r.on = PW.attValue(id); r.found = PW.attValue('o_x2') > 0;
        const g = W.make('n_scout'); P.weapons.push(g); P.bag.items = P.bag.items.filter((q) => q.type !== 'att'); GM.moveAtt(id, w, 'stash'); r.bag = worth(); r.alch.push(mat()); GM.moveAtt(id, 'stash', g); r.moved = [g.atts.optic, PW.attValue(g.atts.optic)]; r.gun = PW.attValue(g.atts.optic) + PW.weaponValue(g) === PW.weaponValue(W.make('n_scout'));
        GM.moveAtt(id, g, 'stash'); IV.noAuto = true; IV.give(P, 'att', 'o_x2', 1); IV.noAuto = false; GM.saveRun(3, 'combat'); GM.applyPlayerSnap(GM.loadRun()); r.saved = worth(); r.old = null;
        P.resetRun(); const d = JSON.parse(JSON.stringify(GM.playerSnap())); d.weapons[0].atts.optic = 'o_x2'; d.kitAtts = ['o_x2']; GM.applyPlayerSnap(d); r.old = P.weapons[0].atts.optic;
        P.cls = 'mage'; P.resetRun(); r.core = [P.weapons[0].atts.core, G.Elem.wEl(P.weapons[0])]; r.lists = G.ATTACHMENTS.every((a) => !a.given && a.price > 0); } finally { IV.noAuto = false; P.cls = was; P.resetRun(); GM.applyPlayerSnap(snap); W.dirty = true; } return r;`);
    check(L1.id !== 'o_x2' && L1.same && L1.on === 0 && L1.found && /:0$/.test(L1.bag) && L1.moved[0] === L1.id && L1.moved[1] === 0 && L1.gun && L1.old === L1.id && L1.lists && L1.core[1] === 'water', `(L) 0 on the gun, in the bag, on another gun, in an old save; one found sells (${JSON.stringify(L1)})`);
    check(L1.alch.join('|') === 'att:w|att:b', `(L) the transmutation takes it as the part it is, on the gun and in the bag (${JSON.stringify(L1.alch)})`);
    check(L1.saved.split(',').length === 2 && L1.saved.split(',').filter((q) => /:0$/.test(q)).length === 1, `(L) and after a save the two are told apart (${L1.saved})`);

    // ---- (M) EMP
    const M1 = await J(p, `const A = G.abilities, P = T.up(), s0 = P.skills[1], e = T.put('brute_normal', 4); e.maxShield = e.shield = 60; try { const sk = P.skills[1] = A.makeSlot('emp'); A.castNow(sk); for (let i = 0; i < 60 && !(e.st.stun > 0); i++) A.tickTasks(1 / 60); return { stun: +(e.st.stun || 0).toFixed(2), left: e.shield, says: (/([0-9.]+)秒スタン/.exec(G.SKILL_BY_ID.emp.desc) || [])[1] }; } finally { P.skills[1] = s0; T.down(); }`);
    check(M1.left === 0 && +M1.says === M1.stun, `(M) EMP's stun is what it says (${JSON.stringify(M1)})`);

    // ---- (N) 防弾盾
    const N1 = await J(p, `const C = G.combat, W = G.weapons, GM = G.game, P = T.up(), was = [P.cls, P.perks, W.adsT, GM.dev, GM.run.dmgTaken, P.hp]; const f = P.forward(), at = P.pos.clone().addScaledVector(f, 5); try { P.cls = 'heavy'; P.perks = ['heavy_2a']; P._cs = null; P.recalc(); P.hp = P.stats.maxHp; GM.dev = null; P.invulnT = 0; W.adsT = 1; P.adsActive = true; const hp = P.hp, up = G.Classes.shieldUp(), sh = () => (P._cs && P._cs.shHp); GM.run.dmgTaken = 0; C.damagePlayer(20, { src: 'ranged', pos: at }); return { up, held: +(P.stats.maxHp * 0.6 - P._cs.shHp).toFixed(2), lost: +(hp - P.hp).toFixed(2), taken: +GM.run.dmgTaken.toFixed(2) }; } finally { P.cls = was[0]; P.perks = was[1]; W.adsT = was[2]; P.adsActive = false; GM.dev = was[3]; GM.run.dmgTaken = was[4]; P._cs = null; P.recalc(); P.hp = Math.min(was[5], P.stats.maxHp); T.down(); }`);
    check(N1.up && N1.lost === 0 && N1.taken > 10 && N1.taken === N1.held, `(N) what the shield takes is damage taken (${JSON.stringify(N1)})`);

    // ---- (O) 抜刀術 and 受け流し
    const O1 = await J(p, `const W = G.weapons, P = G.player, was = P.meleeMode, one = (id) => { T.up(id ? [[id, 1]] : []); try { const es = [T.put('brute_normal', 1.9, 0, -0.5), T.put('brute_normal', 1.9, 0, 0.5)]; T.stand(); P.meleeMode = true; W.melee.equip(true); W.ms.ph = 'idle'; W.ms.combo = 0;
        W.meleeDrawT = G.game.time; W.quickUsed = false; if (id === 'k_parryhit') G.buffs.emit('onGuard', { cut: 1, amount: 1 });
        const go = () => { const h = es.map((e) => e.hp); P.stats.critChance = -9; G.input.mouse[0] = true; for (let i = 0; i < 90; i++) { W.updateMeleeMode(1 / 60); G.input.mouse[0] = false; } return es.map((e, i) => h[i] - e.hp); }; return [go(), go()]; } finally { G.input.mouse[0] = false; T.down(); } };
      try { const z = one(null), k = (id) => one(id).map((s, i) => s.map((v, j) => +(v / z[i][j]).toFixed(2))); return { base: z.flat().every((v) => v > 0), draw: k('k_quickdraw'), guard: k('k_parryhit') }; } finally { P.meleeMode = was; W.melee.equip(!!P.meleeMode); W.dirty = true; P.recalc(); }`);
    check(O1.base && [O1.draw, O1.guard].every((q) => q[0][0] > 1.2 && q[0][0] === q[0][1]) && O1.draw[1].every((v) => v === 1) && O1.guard[1].every((v) => v > 1.2) && O1.draw[0][0] > 1.7, `(O) a swing at two: both struck the harder, by the next only 受け流し, for its 3 s [the first swing, the second] (${JSON.stringify(O1)})`);

    // ---- (P) 手応え and 冴え
    const P1 = await J(p, `const C = G.combat, W = G.weapons, P = G.player, t0 = G.game.time, was = [P.weapons, P.wIdx, P.meleeMode], h0 = C.heal, c0 = C.cdReduce, r = {}; let h = 0, c = 0; const got = (n) => { const a = [n, h, c]; h = c = 0; return a; };
      const up = (at) => { T.up([['h_critheal', 1], ['h_critcd', 1]]); h = c = 0; C.heal = () => { h++; }; C.cdReduce = () => { c++; }; const es = at.map(([d, s]) => T.put('brute_normal', d, 0, s)); T.stand(); return es; }, down = () => { C.heal = h0; C.cdReduce = c0; T.down(); };
      const gun = (id, at, over) => { up(at); try { const w = W.make(id); w.mag = 9; P.weapons = [w]; P.wIdx = 0; const s = Object.assign({}, W.stats(w), { spread: 0, adsSpread: 0, doubleShot: 0 }, over), go = () => { P.stats.critChance = 9; const L = T.blows(() => { W.shoot(w, s); for (let i = 0; i < 90; i++) C.update(1 / 60); }).filter((q) => !q[2].proc && q[2].src === 'bullet'); return got(L.length); }; return [go(), go()]; } finally { down(); } };
      const blade = () => { up([[1.9, -0.5], [1.9, 0.5]]); try { P.meleeMode = true; W.melee.equip(true); const go = () => { P.stats.critChance = 9; const L = T.blows(() => { G.input.mouse[0] = true; for (let i = 0; i < 90; i++) { W.updateMeleeMode(1 / 60); G.input.mouse[0] = false; } }).filter((q) => q[2].src === 'melee' && !q[2].proc); return got(L.length); }; return [go(), go()]; } finally { G.input.mouse[0] = false; down(); } };
      const skill = () => { const es = up([[4, -1], [4, 0], [4, 1]]); try { return [0, 1].map(() => { G.game.time += 0.5; P.stats.critChance = 9; for (const e of es) C.damageEnemy(e, 10, { src: 'skill' }); return got(3); }); } finally { G.game.time = t0; down(); } };
      try { r.pellets = gun('g_breacher', [[2.5, 0]]); r.doubled = gun('g_breacher', [[2.5, 0]], { doubleShot: 1 }); r.through = gun('a_ranger', [[4, 0], [6, 0], [8, 0]], { pierce: 3 }); r.bolt = gun('c_hunter', [[4, 0], [6, 0], [8, 0]], { pierce: 3 }); r.blade = blade(); r.skill = skill(); } finally { P.weapons = was[0]; P.wIdx = was[1]; P.meleeMode = was[2]; W.melee.equip(!!P.meleeMode); W.dirty = true; P.recalc(); } return r;`);
    check(Object.values(P1).every((q) => q.every((v) => v[0] > 1 && v[1] === 1 && v[2] === 1)), `(P) one shot, one swing, one moment of a skill: once each, the next again [blows, 手応え, 冴え] (${JSON.stringify(P1)})`);

    const Q1 = await J(p, `const bad = [], seen = []; for (const d of G.SKILLS) for (const m of d.desc.matchAll(/(\\d+)ダメージ/g)) { const v = +m[1]; if (v !== d.p.dmg && v !== d.p.dps) continue;
      const card = String(G.StatusUI.skillParts(d.id).desc).replace(/<[^>]*>/g, ''), n = (/([\\d.]+)ダメージ/.exec(G.abilities.saysOf(d)) || [])[1]; seen.push(d.id + ' ' + v + '>' + n); if (!card.includes(n + 'ダメージ') && !card.includes(n + '〜')) bad.push([d.id, n, card]); }
      const u = G.ULTS.filter((d) => G.abilities.saysOf(d) !== d.desc).length; return { bad, seen, u };`);
    check(Q1.seen.length >= 5 && !Q1.bad.length && !Q1.u, `(Q) a skill's text on a stand says the damage its own card says at Lv1; an ultimate's stays (${JSON.stringify(Q1)})`);

    const R1 = await J(p, `const C = G.combat, A = G.abilities, r = {}, t0 = G.game.time, a0 = G.game.area, od = C.damageEnemy; let P = T.clear([]);
      C.leechOver(60, false, false, 80, 150); r.over = [Math.round(P.os)]; P.os = 0; P.tShields = []; C.leechOver(500, false, false, 80, 150); r.over.push(Math.round(P.os));
      P = T.clear([]); P.tShields = []; P.hp = P.stats.maxHp * 0.2; P._lsT = undefined; P._lsB = undefined; const h0 = P.hp, need = P.stats.maxHp - P.hp; C.leechOver(need * 0.9, false, false, 80, 150); r.short = [Math.round(P.os), +((P.hp - h0) / P.stats.maxHp).toFixed(3)];
      const blow = (e) => { P.hp = P.stats.maxHp; P.os = 0; P.invulnT = 0; C.damagePlayer(10, { src: 'melee', attacker: e || null, pos: P.pos.clone() }); return +(P.stats.maxHp - P.hp).toFixed(2); };
      const sc0 = A.scale; A.scale = { r: 12 }; P = T.clear([]); const bare = blow(null); P.temps.set('sk_scale', { t: 9, max: 9, mods: {} }); r.alone = blow(null) === bare && bare > 0; const e = T.foe(4); const eh = e.hp; r.taken = blow(null) === 0 && e.hp < eh; A.scale = sc0;
      const cut = (ar) => { P = T.clear([]); G.game.area = ar; const f = T.foe(3); let d = 0; C.damageEnemy = function (q, v) { if (!d && q === f) d = v; return od.apply(this, arguments); }; P.bladesT = 9; P.bladesN = 6; P.bladesR = 3; P.bladesDps = 100; P.bladesSk = 'blades'; for (let i = 0; i < 120 && !d; i++) { G.game.time += 1 / 60; C.update(1 / 60); } P.bladesT = 0; C.damageEnemy = od; return +d.toFixed(2); };
      try { r.cut = [cut(1), cut(14)]; } finally { G.game.area = a0; G.game.time = t0; C.damageEnemy = od; T.clear([]); } return r;`);
    check(R1.over.join() === '60,80' && R1.short[0] === 0 && R1.short[1] > 0 && R1.short[1] <= 0.0501 && R1.alone && R1.taken && R1.cut[0] === 35 && R1.cut[1] === 35, `(R) the shield as said, a blow with nobody near, the blades in any area (${JSON.stringify(R1)})`);

    check(!p.errs.length, 'no errors ' + p.errs.join(' | ').slice(0, 400));
  } catch (e) { fails.push(String(e)); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
