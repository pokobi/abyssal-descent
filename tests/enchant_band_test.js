'use strict';
// Enchantment values by rarity (docs/enchant_plan.md): every kind drawn inside its rarity's band (G.enchantBand), the ends of the bands
// reached and equal to the plan's table; 属性ダメ (elDmg_*) only on a hit of your own that carries that element, added with 与ダメ, never
// on a reaction or a hit without the element; its boons (cat attr) more often for the 術士; the armour price factor.
// SHOTS=<dir>: pictures of the inventory (armour of every rarity) and the boon choice with 属性ダメ.
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9994;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(600);

    // ---- the bands
    let r = await p.eval(`(() => { const R = ['uncommon', 'rare', 'epic', 'legendary', 'mythic'], seen = {}; let out = 0;
      for (const rar of R) for (let i = 0; i < 30000; i++) for (const e of G.rollEnchants(rar, null, ['head', 'chest', 'legs', 'hands', 'feet'][i % 5])) {
        const E = G.ENCHANT_BY_ID[e.id], b = G.enchantBand(E, rar); if (e.v < b[0] - 1e-9 || e.v > b[1] + 1e-9) out++;
        const s = seen[rar + e.id] || (seen[rar + e.id] = [1e9, -1e9]); s[0] = Math.min(s[0], e.v); s[1] = Math.max(s[1], e.v); }
      const miss = []; for (const rar of R) for (const E of G.ENCHANTS) { const s = seen[rar + E.id], b = G.enchantBand(E, rar); if (!s || s[0] !== b[0] || s[1] !== b[1]) miss.push(rar + ':' + E.id); }
      return { out, miss }; })()`);
    check(r.out === 0 && r.miss.length === 0, `every value drawn inside its rarity's band, both ends of every band reached (${r.out} out, missed ends ${r.miss.slice(0, 4).join(' ')})`);
    r = await p.eval(`(() => { const B = (id, rar) => G.enchantBand(G.ENCHANT_BY_ID[id], rar).join('-');
      return [B('dmg', 'rare'), B('crit', 'legendary'), B('critd', 'rare'), B('eldmg', 'mythic'), B('elm', 'epic'), B('vamp', 'legendary'), B('cdr', 'rare'), B('luck', 'uncommon'), B('elres', 'rare')].join(' '); })()`);
    check(r === '2.5-4 6.2-11.5 6.2-16.7 13.6-20 18-37 1.6-2.9 2.1-5.6 3.5-5.5 4-10.5', 'the bands are the plan\'s table (' + r + ')');
    check(await p.eval("G.rollEnchants('common').length === 0 && G.enchantText({ id: 'eldmg', v: 12.3, el: 'fire' }) === '🔥炎属性ダメ+12.3%' && G.enchantText({ id: 'elres', v: 5, el: 'ice' }) === '❄️氷耐性+5%'"), 'a コモン has none; 属性ダメ reads 🔥炎属性ダメ+12.3%');
    check(await p.eval("(() => { const P = G.player, it = { type: 'armor', id: 'ar_head_cloth_rare', ench: [{ id: 'eldmg', v: 12.3, el: 'volt' }, { id: 'dmg', v: 9 }] }; const old = P.equip.head; P.equip.head = it; P.recalc(); const ok = Math.abs(P.stats.elDmg_volt - 0.123) < 1e-9; P.equip.head = old; P.recalc(); return ok; })()"), 'a worn 属性ダメ adds to elDmg of its element (an older value out of today\'s range still works)');

    // ---- 属性ダメ in the damage
    await p.eval(`(() => { for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0;
      window.T = {}; const P = G.player; P.stats.critChance = 0;
      T.mk = (dx) => { const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, new THREE.Vector3(P.pos.x + (dx || 0), P.pos.y, P.pos.z - 6), { noSplit: true }); e.maxHp = e.hp = 1e6; e.shield = e.maxShield = 0; e.update = () => {}; e.def = Object.assign({}, e.def, { frontArmor: 0 }); return e; };
      T.clean = () => { for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0; };
      T.hit = (el, extra) => { T.clean(); const e = T.mk(); return G.combat.damageEnemy(e, 100, Object.assign({ src: 'skill', el, noMarker: true }, extra || {})); };
      return 1; })()`);
    r = await p.eval(`(() => { const P = G.player, s = P.stats; const b = T.hit('fire'), n = T.hit(null);
      s.elDmg_fire = 0.5; const f = T.hit('fire'), w = T.hit('water'), none = T.hit(null);
      s.dmg += 0.5; const both = T.hit('fire'); s.dmg -= 0.5;
      const gun = G.weapons.make('starter'); gun.atts.core = 'c_fire'; gun.ver++; T.clean(); let e = T.mk(); const g1 = G.combat.damageEnemy(e, 100, { src: 'bullet', weapon: gun, el: G.Elem.wEl(gun), noMarker: true });
      const dot = (() => { T.clean(); const e = T.mk(); return G.combat.damageEnemy(e, 100, { src: 'dot', el: 'fire', noMarker: true }); })();
      s.elDmg_fire = 0; const g0 = (() => { T.clean(); const e = T.mk(); return G.combat.damageEnemy(e, 100, { src: 'bullet', weapon: gun, el: G.Elem.wEl(gun), noMarker: true }); })();
      const dot0 = (() => { T.clean(); const e = T.mk(); return G.combat.damageEnemy(e, 100, { src: 'dot', el: 'fire', noMarker: true }); })();
      const k = (x) => Math.round(x / b * 100) / 100; return [k(f), k(w), k(none), k(both), Math.round(g1 / g0 * 100) / 100, Math.round(dot / dot0 * 100) / 100, Math.round(n / b * 100) / 100].join(' '); })()`);
    check(r === '1.5 1 1 2 1.5 1 1', '炎属性ダメ +50%: a fire skill x1.5, water and no element x1, added to 与ダメ +50% (x2, not x2.25), a gun with a fire core x1.5, burning ticks x1 (' + r + ')');
    r = await p.eval(`(() => { const s = G.player.stats; const rxh = (el) => { T.clean(); const e = T.mk(); return G.combat.damageEnemy(e, 100, { src: 'react', rx: 'blast', proc: true, noBuffs: true, noMarker: true, el }); };
      const a = rxh(null), af = rxh('fire'); s.elDmg_fire = s.elDmg_volt = 1; const b = rxh(null), bf = rxh('fire'); s.elDmg_fire = s.elDmg_volt = 0; return [b / a, bf / af].map((x) => Math.round(x * 100) / 100).join(' '); })()`);
    check(r === '1 1', 'a reaction\'s own damage (爆轟) is not raised by 属性ダメ, even one marked with an element (' + r + ')');

    // ---- the boons
    check(await p.eval("['fire', 'water', 'ice', 'volt', 'wind', 'earth'].every((el) => [1, 2, 3].every((i) => { const b = G.BUFF_BY_ID['s_elDmg_' + el + '_' + i]; return b && b.cat === 'attr' && b.mods['elDmg_' + el] === [0.13, 0.22, 0.35][i - 1] && G.Elem.isElementBoon(b); }))"), 'six 属性ダメ boons in three tiers (+13/22/35%), element boons');
    r = await p.eval(`(() => { const P = G.player, cls0 = P.cls, b = G.BUFF_BY_ID.s_elDmg_fire_2; P.cls = 'mage'; const m = G.Classes.boonW(b); P.cls = 'assault'; const a = G.Classes.boonW(b); P.cls = cls0; return m + ':' + a; })()`);
    check(r === '1.3:1', 'the 術士 sees them x1.3, others x1 (' + r + ')');

    // ---- the price factor
    r = await p.eval(`(() => { const M = G.Inv.enchMul; return [M({ ench: [] }), M({ ench: [{ id: 'dmg', v: 2 }] }), M({ ench: [{ id: 'dmg', v: 5 }, { id: 'crit', v: 12 }] }), M({ ench: [{ id: 'dmg', v: 6 }] }), M({ ench: [{ id: 'gone', v: 3 }] })].map((x) => Math.round(x * 1000) / 1000).join(' '); })()`);
    check(r === '1 1.1 1.4 1.2 1.15', 'price factor 1 + sum(0.1 + 0.1 x quality): none 1, lowest 1.1, two at the top 1.4, an old value over the top 1.2, an unknown kind 1.15 (' + r + ')');

    // ---- pictures
    if (process.env.SHOTS) {
      const fs = require('fs'); fs.mkdirSync(process.env.SHOTS, { recursive: true });
      await p.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
      await p.eval(`(() => { const P = G.player; P.stats.elDmg_fire = 0; G.ui.clearScreen && G.ui.clearScreen(); G.game.state = 'playing';
        P.equip.head = { type: 'armor', id: 'ar_head_cloth_mythic', ench: [{ id: 'eldmg', v: 18.4, el: 'fire' }, { id: 'crit', v: 10.2 }, { id: 'critd', v: 21.5 }, { id: 'skill', v: 14.1 }] }; P.recalc();
        G.InvUI.open(null);
        const tips = document.createElement('div'); tips.id = 'shot-tips'; tips.style.cssText = 'position:fixed;left:8px;top:8px;display:flex;gap:6px;z-index:99999;align-items:flex-start';
        for (const r of ['uncommon', 'rare', 'epic', 'legendary', 'mythic']) { const d = G.ARMOR.find((a) => a.slot === 'chest' && a.mat === 'chain' && a.rarity === r); const it = G.Inv.makeArmor(d.id); const t = document.createElement('div'); t.className = 'iv-tip'; t.style.cssText = 'display:block;position:relative;left:0;top:0;max-width:300px'; t.innerHTML = G.InvUI.describe(it) + '<div class="ivt-r">買値の倍率 ×' + G.Inv.enchMul(it).toFixed(2) + '</div>'; tips.appendChild(t); }
        document.body.appendChild(tips); return 1; })()`);
      await p.frames(4); await p.shot(path.join(process.env.SHOTS, 'inventory_ench.png'));
      await p.eval("document.getElementById('shot-tips').remove(); G.InvUI.close(); G.game.state = 'playing'; 1");
      await p.eval("(() => { const GM = G.game, keep = GM.rollBuffs; GM.rollBuffs = () => [G.BUFF_BY_ID.s_elDmg_fire_2, G.BUFF_BY_ID.s_elDmg_volt_3, G.BUFF_BY_ID.s_elDmg_ice_1]; GM.offerBuffs(); GM.rollBuffs = keep; return 1; })()");
      await p.frames(30); await sleep(800); await p.shot(path.join(process.env.SHOTS, 'boon_eldmg.png'));
    }
    const errs = p.errs.filter((e) => !/favicon|Pointer ?Lock|pointerlock/i.test(e));
    check(errs.length === 0, 'no page errors (' + errs.slice(0, 3).join(' | ') + ')');
  } catch (e) { console.log('FAIL ' + e.message); fails.push(e.message); }
  ch.close(); srv.close();
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASSED');
  process.exit(fails.length ? 1 : 0);
})();
