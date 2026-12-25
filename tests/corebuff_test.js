'use strict';
// 属性コア's 属性ダメージ (data_weapons.js 'elDmg+', element.js EL.coreDmg, combat.js info.elBonus): +15% of its own element on the attacks of the
// weapon it is on (gun and melee), 混沌 +40% on whatever element it turns to; none on a weapon with an element of its own, a grenade,
// a skill, another weapon, a reaction or a status's ticks.
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9993;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.until("document.getElementById('loading').classList.contains('done')", 120000);
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(800);
    await p.eval(`(() => {
      window.T = {};
      T.def = G.ENEMY_BY_ID.brute_normal;
      T.clean = () => { for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0; };
      T.mk = (d) => { const P = G.player; const e = G.enemies.spawn(T.def, 5, new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z - 6), { noSplit: true }); e.maxHp = e.hp = 1e6; e.shield = e.maxShield = 0;
        const cam = G.camera; cam.updateMatrixWorld(); const f = new THREE.Vector3(); cam.getWorldDirection(f); e.pos.copy(cam.position).addScaledVector(f, d || 7); e.pos.y -= 1; e.centerRef.copy(e.pos); e.centerRef.y += 1; e.hasLOS = true; e.lastHitT = G.game.time; return e; };
      // a foe just made is still spawning and its hit spheres are not placed yet (the frame loop does that): ready it for a shot now
      T.ready = (e) => { e.spawning = false; for (const h of e.hitW || []) h.w.copy(e.centerRef); return e; };
      // the hits a real attack makes: [src, a copy of its info]
      T.rec = []; const dm = G.combat.damageEnemy; T.dm = dm;
      G.combat.damageEnemy = function (e, a, info) { if (info && !info.proc) T.rec.push([info.src, Object.assign({}, info)]); return dm.apply(this, arguments); };
      T.gun = (w) => { const P = G.player; T.clean(); T.rec.length = 0; P.weapons = [w]; P.wIdx = 0; P.weapon = w; P.meleeMode = false; w.ver++; for (let i = 0; i < 8 && !T.rec.length; i++) { const e = T.ready(T.mk()); P.adsActive = true; G.weapons.shoot(w, G.weapons.stats(w)); } P.adsActive = false; return T.rec.find(([s]) => s === 'bullet' || s === 'explosion'); };
      T.swing = (m) => { const P = G.player, W = G.weapons, I = G.input; T.clean(); T.rec.length = 0; P.melee = m; m.ver = (m.ver || 0) + 1; P.meleeMode = true; W.melee.equip(true); T.mk(1.6);
        for (let k = 0; k < 3 && !T.rec.length; k++) { I.mouse[0] = true; for (let i = 0; i < 60 && !T.rec.length; i++) W.updateMeleeMode(0.02); I.mouse[0] = false; for (let i = 0; i < 40; i++) W.updateMeleeMode(0.02); }
        I.mouse[0] = false; P.meleeMode = false; return T.rec.find(([s]) => s === 'melee'); };
      // one hit's damage on a fresh foe (optionally with an element left on it first)
      T.dmg = (info, aura) => { T.clean(); const e = T.mk(); if (aura) dm.call(G.combat, e, 1, { src: 'explosion', el: aura, noMarker: true }); return dm.call(G.combat, e, 100, Object.assign({}, info, { noMarker: true, head: false, forceCrit: false })); };
      G.player.stats.critChance = 0; G.player.stats.critDmg = 0;
      return 1; })()`);
    const ratio = (a, b) => Math.round(a / b * 1000) / 1000;
    // the 与ダメージ added on top of 1 for a plain hit of this kind, so that +x shows as (1+a+x)/(1+a)
    const base = await p.eval("T.dmg({ src: 'bullet', el: null }) / 100 - 1");
    const exp = (x) => Math.round((1 + base + x) / (1 + base) * 1000) / 1000;

    check(await p.eval("G.ATT_BY_ID.c_fire.mods['elDmg+'] === 0.15 && ['c_water', 'c_ice', 'c_volt', 'c_wind', 'c_earth'].every((id) => G.ATT_BY_ID[id].mods['elDmg+'] === 0.15) && G.ATT_BY_ID.c_chaos.mods['elDmg+'] === 0.4"), 'six cores +15%, 混沌 +40%');
    const ds = await p.eval("[G.ATT_BY_ID.c_fire.desc, G.ATT_BY_ID.c_earth.desc, G.ATT_BY_ID.c_chaos.desc]");
    check(ds[0].endsWith('炎属性ダメージ+15%。') && ds[1].includes('地属性になる。地属性ダメージ+15%。') && ds[2].endsWith('全属性ダメージ+40%。'), 'the cores say so ' + ds.join(' / '));

    // ---- a gun with 炎の属性コア
    const g = await p.eval("(() => { const w = G.weapons.make('starter'); w.atts.core = 'c_fire'; const r = T.gun(w); return r ? { src: r[0], el: r[1].el, b: r[1].elBonus } : null; })()");
    check(g && g.el === 'fire' && g.b === 0.15, 'its shot carries fire and +0.15 ' + JSON.stringify(g));
    let a = await p.eval("T.dmg({ src: 'bullet', el: 'fire', elBonus: 0.15 })"), b = await p.eval("T.dmg({ src: 'bullet', el: 'fire' })");
    check(ratio(a, b) === exp(0.15), `and hits +15% harder (${ratio(a, b)} vs ${exp(0.15)})`);
    // ---- a gun with an element of its own: none
    const own = await p.eval("(() => { const w = G.weapons.make('starter'); w.el = 'fire'; w.atts.core = 'c_fire'; const r = T.gun(w); const born = G.weapons.make('n_dragon'); return { el: r && r[1].el, b: r && r[1].elBonus, born: G.Elem.coreDmg(born) }; })()");
    check(own.el === 'fire' && own.b === 0 && own.born === 0, 'a gun with an element of its own: fire, no bonus ' + JSON.stringify(own));
    // ---- switching guns: the other gun's shots get nothing
    const sw = await p.eval("(() => { const a = G.weapons.make('starter'); a.atts.core = 'c_fire'; T.gun(a); const b = G.weapons.make('starter'); b.el = 'fire'; G.player.weapons = [a, b]; const r = T.gun(b); return r ? { el: r[1].el, b: r[1].elBonus } : null; })()");
    check(sw && sw.el === 'fire' && !sw.b, 'the other gun (fire of its own) gets nothing from the cored one ' + JSON.stringify(sw));
    // ---- melee with 氷の属性コア
    const m = await p.eval("(() => { const m = G.weapons.makeMelee('m_katana'); m.atts.core = 'c_ice'; const r = T.swing(m); return r ? { el: r[1].el, b: r[1].elBonus } : null; })()");
    check(m && m.el === 'ice' && m.b === 0.15, 'a melee blow with 氷の属性コア carries ice and +0.15 ' + JSON.stringify(m));
    const mb = await p.eval("(() => { const r = T.swing(G.weapons.makeMelee('m_frost')); return r ? { el: r[1].el, b: r[1].elBonus || 0 } : null; })()");
    check(mb && mb.el && mb.b === 0, 'a blade born with an element: none ' + JSON.stringify(mb));
    // ---- grenades and skills thrown while holding the cored gun: no bonus (their hits carry no elBonus)
    await p.eval("(() => { const w = G.weapons.make('starter'); w.atts.core = 'c_fire'; G.player.weapons = [w]; G.player.wIdx = 0; G.player.weapon = w; G.player.melee = G.weapons.makeMelee('m_katana'); G.player.melee.atts.core = 'c_fire'; return 1; })()");
    a = await p.eval("T.dmg({ src: 'explosion', grenade: true, el: 'fire', gid: 'g_fire' })"); b = await p.eval("T.dmg({ src: 'explosion', el: null })");
    check(ratio(a, b) === await p.eval("(() => { const P = G.player; const w = P.weapon; const c = w.atts.core; delete w.atts.core; delete P.melee.atts.core; const x = T.dmg({ src: 'explosion', grenade: true, el: 'fire', gid: 'g_fire' }) / T.dmg({ src: 'explosion', el: null }); w.atts.core = c; P.melee.atts.core = c; return Math.round(x * 1000) / 1000; })()"), 'a fire grenade is the same with or without the core on the gun');
    a = await p.eval("T.dmg({ src: 'skill', sk: 'fireball' })");
    check(a === await p.eval("(() => { const P = G.player; const w = P.weapon; delete w.atts.core; delete P.melee.atts.core; return T.dmg({ src: 'skill', sk: 'fireball' }); })()"), 'so is 火球 (a skill)');
    // ---- 混沌: whatever it turns to, +40%
    const c = await p.eval("(() => { const w = G.weapons.make('starter'); w.atts.core = 'c_chaos'; const P = G.player; T.clean(); T.rec.length = 0; P.weapons = [w]; P.wIdx = 0; P.weapon = w; w.ver++; let el = null; for (let i = 0; i < 8 && !T.rec.length; i++) { const e = T.ready(T.mk()); T.dm.call(G.combat, e, 1, { src: 'explosion', el: 'water', noMarker: true }); P.adsActive = true; G.weapons.shoot(w, G.weapons.stats(w)); el = T.rec.length ? T.rec[0][1].el : null; } P.adsActive = false; const r = T.rec.find(([s]) => s === 'bullet'); return r ? { b: r[1].elBonus, el, w: !!r[1].weapon } : null; })()");
    check(c && c.b === 0.4, '混沌: the shot carries +0.4 ' + JSON.stringify(c));
    a = await p.eval("(() => { const w = G.weapons.make('starter'); w.atts.core = 'c_chaos'; return T.dmg({ src: 'bullet', weapon: w, el: null, elBonus: 0.4 }, 'water'); })()");
    b = await p.eval("(() => { const w = G.weapons.make('starter'); w.atts.core = 'c_chaos'; return T.dmg({ src: 'bullet', weapon: w, el: null }, 'water'); })()");
    check(ratio(a, b) === exp(0.4), `on water it turns to volt and hits +40% harder (${ratio(a, b)} vs ${exp(0.4)})`);
    check(await p.eval("(() => { T.clean(); const e = T.mk(); T.dm.call(G.combat, e, 1, { src: 'explosion', el: 'ice', noMarker: true }); const w = G.weapons.make('starter'); w.atts.core = 'c_chaos'; const i = { src: 'bullet', weapon: w, el: null, elBonus: 0.4, noMarker: true }; T.dm.call(G.combat, e, 1, i); return i.el === 'fire'; })()"), 'on ice it turns to fire');
    // ---- reactions and ticks: never
    a = await p.eval("T.dmg({ src: 'react', el: 'fire', elBonus: 0.15 })"); b = await p.eval("T.dmg({ src: 'react', el: 'fire' })");
    check(a === b, `a reaction's own damage: none (${a} ${b})`);
    a = await p.eval("T.dmg({ src: 'dot', el: 'fire', elBonus: 0.15 })"); b = await p.eval("T.dmg({ src: 'dot', el: 'fire' })");
    check(a === b, `a status's tick: none (${a} ${b})`);
    // ---- the weapon card shows it
    check(await p.eval("(() => { const w = G.weapons.make('starter'); w.atts.core = 'c_volt'; return G.Elem.coreDmg(w) === 0.15; })()"), 'EL.coreDmg reads the core');
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nCOREBUFF TEST FAILED (${fails.length})` : '\nCOREBUFF TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
