'use strict';
// Mythic armour (data_armor.js): a mythic piece has the same two fixed effects of its part as a legendary one, at their stronger numbers
// (FXM), and nothing else.
//   - each mythic part: both effects, the stronger values, marked mythic (the cards show them in the mythic colour); a legendary: the
//     plain values; an epic: the first only; never the legendary ones on top of the mythic ones
//   - worn: the stats take exactly the mythic values; broken: none of them
//   - each one works at its full value in play (no cap or rounding holds it down): statuses wear off sooner, blasts and burns hurt
//     less, max HP, the recoil, the melee swing, the slide
//   - the five striking effects of before are gone: no G.MythicArmor, no sound of theirs, no co-op sync; a mythic chest does not block a
//     blow, mythic hands do not pierce after a reload, mythic legs' slide hurts no one, mythic feet do not kick off a wall
//   - no page errors
const fs = require('fs');
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9991;
(async () => {
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  // ---- the files: nothing of the striking effects is loaded ----
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), coop = fs.readFileSync(path.join(ROOT, 'coop.html'), 'utf8');
  const filesLine = (coop.match(/var FILES = \[[^\]]*\]/) || [''])[0];
  check(!/mythic_armor\.js/.test(html) && !fs.existsSync(path.join(ROOT, 'js/mythic_armor.js')), 'js/mythic_armor.js is gone and not loaded');
  check(!!filesLine && !/'mythic'/.test(filesLine) && !fs.existsSync(path.join(ROOT, 'js/coop/mythic.js')), 'co-op: js/coop/mythic.js is gone and not in coop.html\'s FILES');
  const jsAll = fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js')).map((f) => 'js/' + f)
    .concat(fs.readdirSync(path.join(ROOT, 'js/coop')).filter((f) => f.endsWith('.js')).map((f) => 'js/coop/' + f));
  const left = jsAll.filter((f) => /MythicArmor|installMythic|sfx\.myth\(|A\.myth =/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
  check(!left.length, 'no call into the old effects is left in js/ (' + left.join(', ') + ')');

  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: false, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(600);
    await p.eval(`G.ui.clearScreen(); G.game.state = 'playing'; G.enemies.clear(); G.game.objective = null; G.game.waves = null;
      window.MT = {};
      MT.V = (x, y, z) => new THREE.Vector3(x, y, z);
      MT.fr = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= (n || 3) ? r(1) : requestAnimationFrame(f)); requestAnimationFrame(f); });
      MT.wait = (s) => new Promise((r) => { const t0 = G.game.time; const f = () => (G.game.time >= t0 + s ? r(1) : requestAnimationFrame(f)); requestAnimationFrame(f); });
      MT.fwd = () => MT.V(-Math.sin(G.player.yaw), 0, -Math.cos(G.player.yaw));
      MT.right = () => MT.V(Math.cos(G.player.yaw), 0, -Math.sin(G.player.yaw));
      MT.face = () => { const P = G.player; let best = 0, by = 0; for (let i = 0; i < 16; i++) { const y = i / 16 * Math.PI * 2, d = MT.V(-Math.sin(y), 0, -Math.cos(y)), h = G.world.raycast(P.pos.clone().setY(P.pos.y + 1.0), d, 30), t = h ? h.t : 30; if (t > best) { best = t; by = y; } } P.yaw = by; P.pitch = 0; return best; };
      MT.mk = (ahead, side, id) => { const P = G.player, pos = P.pos.clone().addScaledVector(MT.fwd(), ahead).addScaledVector(MT.right(), side || 0);
        const e = G.enemies.spawn(G.ENEMY_BY_ID[id || 'skeleton_normal'], 5, pos, { noSplit: true, noLoot: true }); e.maxHp = e.hp = 10000; e.shield = e.maxShield = 0; e.elite = false;
        e.state = 'idle'; e.speed = 0; e.atkCd = 99; return e; };
      MT.clear = () => { for (const e of G.enemies.list.slice()) if (e.alive) { e.alive = false; e.remove && e.remove(); } };
      MT.reset = () => { const P = G.player; for (const k in P.equip) P.equip[k] = null; P.recalc(); P.invulnT = 0; P.hp = P.stats.maxHp; for (const k in P.st) if (typeof P.st[k] === 'number') P.st[k] = 0; MT.clear(); };
      // a piece of one part (plate) of a rarity, broken when asked; P.recalc lays its stats on
      MT.wear = (slot, rarity, broken) => { const P = G.player, it = G.Inv.makeArmor('ar_' + slot + '_plate_' + rarity); if (broken) it.broken = true; it.ench = []; P.equip[slot] = it; P.recalc(); return it; };
      1`);
    const run = async (code) => { let r; try { r = await p.eval(code); } catch (e) { r = 'EVAL ERR ' + e.message; } return r; };
    const J = async (code) => { const r = await run(code); try { return JSON.parse(r); } catch (e) { console.log('      ' + r); return null; } };

    // ---- the cards: two effects, the stronger values, marked mythic ----
    const STAT = { head1: 'statusRes', head2: 'blastRes', chest1: 'maxHp', chest2: 'dotRes', legs1: 'hpRegen', legs2: 'sprintRamp', hands1: 'recoil', hands2: 'meleeCd', feet1: 'slideBoost', feet2: 'airControl' };
    const MV = { head1: 0.4, head2: 0.4, chest1: 60, chest2: 0.6, legs1: 1.5, legs2: 0.08, hands1: -0.3, hands2: 0.35, feet1: 0.5, feet2: 0.8 };
    const LV = { head1: 0.2, head2: 0.2, chest1: 25, chest2: 0.3, legs1: 0.6, legs2: 0.05, hands1: -0.15, hands2: 0.2, feet1: 0.25, feet2: 0.4 };
    const cards = await J(`JSON.stringify(G.ARMOR.filter((d) => ['epic', 'legendary', 'mythic'].includes(d.rarity)).map((d) => [d.slot, d.rarity, G.armorFixed(d).map((f) => [f.id, Object.keys(f.mods)[0], Object.values(f.mods)[0], !!f.mythic, G.armorFixedText(f)])]))`);
    let bad = [];
    for (const [slot, r, fx] of cards || []) {
      const want = r === 'epic' ? [slot + '1'] : [slot + '1', slot + '2'], V = r === 'mythic' ? MV : LV;
      const ok = fx.length === want.length && fx.every(([id, st, v, my, txt], i) => id === want[i] && st === STAT[id] && Math.abs(v - V[id]) < 1e-9 && my === (r === 'mythic') && !!txt);
      if (!ok) bad.push(slot + ':' + r + ':' + JSON.stringify(fx));
    }
    check(!!cards && cards.length === 75 && !bad.length, `fixed effects: epic the first, legendary both (plain values), ミシック both at the stronger values and marked mythic, nothing more (${bad.slice(0, 2).join(' ')})`);
    const txt = await J(`JSON.stringify(G.armorFixed(G.ARMOR_BY_ID.ar_legs_cloth_mythic).map(G.armorFixedText))`);
    console.log('      ' + JSON.stringify(txt));
    check(!!txt && txt[0] === '毎秒HP+1.5回復' && txt[1] === 'スプリント開始から1秒ごとに移動速度+8%（最大+24%）', 'the text is the plain effect\'s, with the bigger numbers');

    // ---- worn: the stats take exactly the mythic values; legendary its own; broken nothing ----
    const stats = await J(`(() => { const P = G.player, out = {}; MT.reset(); const base = Object.assign({}, P.stats);
      for (const slot of ['head', 'chest', 'legs', 'hands', 'feet']) for (const r of ['mythic', 'legendary', 'broken']) {
        MT.reset(); MT.wear(slot, r === 'broken' ? 'mythic' : r, r === 'broken');
        for (const k of ['1', '2']) out[slot + k + ':' + r] = Math.round(((P.stats[${JSON.stringify(STAT)}[slot + k]] || 0) - (base[${JSON.stringify(STAT)}[slot + k]] || 0)) * 1000) / 1000;
      }
      MT.reset(); return JSON.stringify(out); })()`);
    bad = [];
    for (const id in STAT) {
      if (!stats || Math.abs(stats[id + ':mythic'] - MV[id]) > 1e-6) bad.push(id + ':mythic=' + (stats && stats[id + ':mythic']));
      if (!stats || Math.abs(stats[id + ':legendary'] - LV[id]) > 1e-6) bad.push(id + ':legendary=' + (stats && stats[id + ':legendary']));
      if (!stats || stats[id + ':broken'] !== 0) bad.push(id + ':broken=' + (stats && stats[id + ':broken']));
    }
    check(!bad.length, `worn: the stats take the mythic values (legendary its own), not both; broken: none (${bad.slice(0, 4).join(' ')})`);

    // ---- each at its full value in play ----
    // head1: a status wears off 1 / (1 - 0.4) as fast
    const st = await J(`(() => { MT.reset(); const P = G.player, r0 = P.stats.statusRes || 0; MT.wear('head', 'mythic'); P.st.slow = 2; P.st.slowLv = 1; P.updateStatuses(0.3); const a = 2 - P.st.slow; MT.reset();
      return JSON.stringify([+a.toFixed(3), +(0.3 / Math.max(0.3, 1 - r0 - 0.4)).toFixed(3)]); })()`);
    check(!!st && Math.abs(st[0] - st[1]) < 0.01 && st[1] >= 0.49, `頭: statuses wear off 40% sooner (0.3 s took ${st && st[0]} s off, want ${st && st[1]})`);
    // head2 / chest2: a blast and a burn tick against the same body with the defence held at 0 (only the effect differs)
    const hurt = await J(`(() => { const P = G.player, out = [];
      // (whatever the class itself brings of blastRes / dotRes is taken out, so only the piece's effect is left)
      const one = (slot, rarity, fn) => { MT.reset(); const b0 = P.stats.blastRes || 0, d0 = P.stats.dotRes || 0; if (slot) MT.wear(slot, rarity);
        P.stats.blastRes = (P.stats.blastRes || 0) - b0; P.stats.dotRes = (P.stats.dotRes || 0) - d0; P.stats.defense = 0; P.stats.armor = 0; P.stats.dodge = 0;
        P.os = 0; P.invulnT = 0; P.hp = P.stats.maxHp = 1000; const h0 = P.hp; fn(P); return h0 - P.hp; };
      const blast = (P) => G.combat.damagePlayer(100, { src: 'explosion' });
      const burn = (P) => { P.st.burn = 5; P.st.burnLv = 1; P.st.burnMul = 1; P.st.tick = 0; P.updateStatuses(0.01); };
      out.push(one(null, '', blast), one('head', 'mythic', blast), one(null, '', burn), one('chest', 'mythic', burn));
      MT.reset(); return JSON.stringify(out.map((x) => +x.toFixed(3))); })()`);
    console.log('      blast ' + (hurt && hurt[0]) + ' → ' + (hurt && hurt[1]) + ', burn tick ' + (hurt && hurt[2]) + ' → ' + (hurt && hurt[3]));
    check(!!hurt && hurt[0] > 0 && Math.abs(hurt[1] / hurt[0] - 0.6) < 0.02, '頭: a blast hurts 40% less');
    check(!!hurt && hurt[2] > 0 && Math.abs(hurt[3] / hurt[2] - 0.4) < 0.02, '胴: a burn hurts 60% less');
    // chest1: max HP; hands1: the gun's recoil; hands2: the melee swing; feet1: the slide's speed
    const play = await J(`(() => { const P = G.player, W = G.weapons, out = {};
      MT.reset(); const hp0 = P.stats.maxHp; MT.wear('chest', 'mythic'); out.hp = P.stats.maxHp - hp0;
      MT.reset(); const w = P.weapon, r0 = W.stats(w).recoil, k0 = P.stats.recoil || 0; MT.wear('hands', 'mythic'); out.rec = [W.stats(w).recoil / r0, Math.max(0.1, 1 + k0 - 0.3) / Math.max(0.1, 1 + k0)];
      MT.reset(); const m = P.melee, s0 = W.meleeStats(m).swing, cut0 = W.meleeCut; MT.wear('hands', 'mythic'); out.swing = W.meleeStats(m).swing / s0; out.cut = [cut0, W.meleeCut];
      const slide = () => { P.grounded = true; P.sliding = false; P.vel.set(MT.fwd().x * 8, 0, MT.fwd().z * 8); P.startSlide(MT.fwd().x, MT.fwd().z); const v = P.speedH; P.sliding = false; P.endSlide && P.endSlide(); P.vel.set(0, 0, 0); return v; };
      MT.reset(); const sb0 = P.stats.slideBoost, v0 = slide(); MT.wear('feet', 'mythic'); const v1 = slide(); out.slide = [v1 / v0, (1 + sb0 + 0.5) / (1 + sb0)];
      MT.reset(); return JSON.stringify(out); })()`);
    console.log('      ' + JSON.stringify(play));
    check(!!play && Math.abs(play.hp - 60) < 0.5, '胴: max HP +60');
    check(!!play && Math.abs(play.rec[0] - play.rec[1]) < 0.01 && play.rec[0] < 0.75, '手: the recoil 30% less');
    check(!!play && Math.abs(play.swing - (1 - play.cut[1]) / (1 - play.cut[0])) < 0.01 && Math.abs(play.cut[1] - play.cut[0] - 0.35) < 0.01, '手: the melee swing 35% quicker (under the -50% cap)');
    check(!!play && Math.abs(play.slide[0] - play.slide[1]) < 0.02, '足: the slide 50% faster');

    // ---- the old striking effects do nothing ----
    const gone = await J(`JSON.stringify([typeof G.MythicArmor, typeof G.sfx.myth])`);
    check(!!gone && gone[0] === 'undefined' && gone[1] === 'undefined', 'no G.MythicArmor and no sound of its own');
    const shell = await J(`(async () => { MT.reset(); MT.face(); MT.wear('chest', 'mythic'); await MT.fr(2); const P = G.player; P.stats.dodge = 0; P.invulnT = 0; const h0 = P.hp; G.combat.damagePlayer(30, { src: 'melee' }); return JSON.stringify([Math.round(h0 - P.hp)]); })()`);
    check(!!shell && shell[0] > 0, '胴: the first blow is not blocked (no shell)');
    const pierce = await J(`(async () => { MT.reset(); MT.face(); MT.wear('hands', 'mythic'); await MT.fr(2);
      const P = G.player, w = P.weapon, fs = [MT.mk(5, 0, 'brute_normal'), MT.mk(8, 0, 'brute_normal'), MT.mk(11, 0, 'brute_normal')]; await MT.fr(3);
      G.buffs.emit('onReloadEnd', { weapon: w }); await MT.fr(2);
      w.mag = Math.max(w.mag, 3); G.weapons.shoot(w, G.weapons.curStats || G.weapons.stats(w)); await MT.fr(2);
      const d = fs.map((e) => Math.round(10000 - e.hp)); MT.clear(); return JSON.stringify(d); })()`);
    console.log('      shot after a reload: ' + JSON.stringify(pierce));
    check(!!pierce && pierce[0] > 0 && pierce[2] === 0, '手: the first shot after a reload does not go through the line');
    const seam = await J(`(async () => { MT.reset(); MT.face(); MT.wear('legs', 'mythic'); await MT.fr(2);
      const a = MT.mk(4.5, 0.8), b = MT.mk(6.2, -0.7); await MT.fr(3);
      const P = G.player; P.grounded = true; P.sprinting = true; P.startSlide(MT.fwd().x, MT.fwd().z); await MT.wait(1.4);
      const d = [Math.round(10000 - a.hp), Math.round(10000 - b.hp)]; MT.clear(); return JSON.stringify(d); })()`);
    check(!!seam && seam[0] === 0 && seam[1] === 0, '脚: a slide splits no ground and hurts no one');
    const kick = await run(`(async () => { MT.reset(); MT.clear(); MT.wear('feet', 'mythic'); await MT.fr(2);
      const P = G.player; let hit = null;
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283, d = MT.V(Math.cos(a), 0, Math.sin(a)), h = G.world.raycast(P.pos.clone().setY(P.pos.y + 1), d, 15), h2 = G.world.raycast(P.pos.clone().setY(P.pos.y + 2.6), d, 15); if (h && h2 && Math.abs(h.t - h2.t) < 0.3 && Math.abs(h.normal.y) < 0.2 && (!hit || h.t < hit.t)) hit = h; }
      if (!hit) return 'no wall';
      const n = hit.normal; P.pos.set(hit.point.x + n.x * (P.hw + 0.14), P.pos.y, hit.point.z + n.z * (P.hw + 0.14)); P.vel.set(0, 0, 0); await MT.fr(3);
      P.pos.y += 0.8; P.grounded = false; P.coyote = 0; P.vel.set(0, 1, 0); P.jumps = 2; P.jumpBuf = 0.2; await MT.fr(2);
      return JSON.stringify([+P.vel.y.toFixed(1)]); })()`);
    console.log('      feet by a wall: ' + kick);
    check(kick !== 'no wall' && /^\[/.test(kick) && JSON.parse(kick)[0] < 3, '足: a jump in mid-air beside a wall does not kick off it');

    check(!p.errs.length, 'no errors' + (p.errs.length ? ': ' + p.errs.slice(-2).join(' | ').slice(0, 300) : ''));
  } catch (e) { check(false, 'crashed: ' + (e && e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nMYTHIC ARMOR TEST FAILED (${fails.length})` : '\nMYTHIC ARMOR TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
