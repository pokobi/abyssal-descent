'use strict';
// 吸血 taken out as a stat (2026-12-04): no boon, part, enchantment or skill augment gives it, nothing reads P.stats.lifesteal, and every
// heal that follows the damage you deal or a kill (the drain of the arms and skills that keep it) is paid out of one pool (combat.js
// C.leech): 2% of max HP a second, at most 5% at once. A save from before (removed boons and augments, 吸血弾 on a gun and in the bag,
// an armour piece with 吸血) loads without a page error, and no screen shows 吸血 / undefined / ? for them.
//   node tests/nolife_test.js        SHOTS=<dir>: pictures of the status tab, a kept arm's card and 生命吸収's card (COOP_W/H for the size)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9940;
const SHOTS = process.env.SHOTS || '';
const GONE_BUFFS = ['s_lifesteal_1', 's_lifesteal_2', 's_lifesteal_3', 't_blood', 'd_vampcrit', 'd_vampaura', 'sa_vamp', 'k_bloodedge', 'o_bloodlust'];
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.save.data.settings.askTutorial = false; G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(600);

    // ---- nothing gives it any more
    let r = await J(p, `const gone = ${JSON.stringify(GONE_BUFFS)};
      const ids = gone.filter((id) => G.BUFF_BY_ID[id]);
      const augs = G.BUFFS.filter((b) => b.sm && (b.sm.oh_vamp || b.sm.x_blood || (b.skill === 'ult_shadow' && b.sm.x_vamp))).map((b) => b.id);
      const mods = G.BUFFS.filter((b) => b.mods && (b.mods.lifesteal || b.mods.techVamp)).map((b) => b.id);
      const words = G.BUFFS.filter((b) => b.skill !== 'lunge' && /吸血/.test(b.name + b.desc)).map((b) => b.id); // (吸血の刃 keeps its name)
      let vampEnch = 0; for (let i = 0; i < 20000; i++) for (const e of G.rollEnchants(['rare', 'epic', 'legendary', 'mythic'][i % 4], null, ['chest', 'legs', 'head', 'hands', 'feet'][i % 5])) if (e.id === 'vamp') vampEnch++;
      const P = G.player; let offered = 0; const seen = new Set();
      for (let i = 0; i < 400; i++) for (const b of G.game.rollBuffs(4, i % 2 === 0)) { seen.add(b.id); if (gone.includes(b.id) || (b.sm && b.sm.oh_vamp)) offered++; }
      return { ids, augs, mods, words, vampEnch, ench: G.ENCHANTS.some((e) => e.id === 'vamp' || e.stat === 'lifesteal'), att: !!G.ATT_BY_ID.a_vamp, attLs: G.ATTACHMENTS ? G.ATTACHMENTS.filter((a) => a.mods && a.mods['lifesteal+']).length : 0, offered, seen: seen.size,
        chalice: G.BUFF_BY_ID.r_chalice && G.BUFF_BY_ID.r_chalice.desc, way: G.BUFF_BY_ID.k_weaponway && G.BUFF_BY_ID.k_weaponway.desc, stat: 'lifesteal' in G.STAT_NAMES || 'lifesteal' in G.STAT_DESC };`);
    check(!r.ids.length && !r.augs.length && !r.mods.length && !r.words.length, `no boon or augment of 吸血 is left (${r.ids.concat(r.augs, r.mods, r.words).join(' ') || 'none'})`);
    check(!r.ench && r.vampEnch === 0 && !r.att && r.attLs === 0 && !r.stat, `no 吸血 enchantment drawn (${r.vampEnch} in 20000 pieces), no 吸血弾, no 吸血 row in the stat tables`);
    check(r.offered === 0 && r.seen > 20, `the boon draws never offer a removed one (${r.offered} in 400 draws, ${r.seen} kinds seen)`);
    check(!/回復/.test(r.chalice || 'x') && /与ダメ\+40%/.test(r.chalice || '') && /大鎌：近接ダメージ\+20%/.test(r.way || ''), `血盟の杯 keeps only +40% (${r.chalice}); 武器の真髄's scythe: +20% melee damage`);

    // ---- the pool: max HP 150 -> at most 7.5 at once, 3 a second, however many sources pour into it
    r = await J(p, `const P = G.player, C = G.combat, GM = G.game; P.recalc(); P.stats.maxHp = 150; P.stats.healMul = 0; P.stats.hpRegen = 0; P.hp = 1; P._lsB = undefined; P._lsT = undefined;
      let healed = 0; const h0 = C.heal; C.heal = function (a, s) { healed += a; return h0.apply(this, arguments); };
      try {
        for (let i = 0; i < 50; i++) { C.leech(1e5); C.leech(30); C.leech(1e5, true); }
        const once = healed; healed = 0;
        // 2 s of game time, a flood every 0.02 s
        const t0 = GM.time; for (let i = 0; i < 100; i++) { GM.time += 0.02; P.hp = 1; C.leech(1e5); C.leech(1e5); }
        const two = healed; healed = 0;
        // a pause of 10 s refills only up to the cap
        GM.time += 10; P.hp = 1; C.leech(1e5); const refill = healed; healed = 0;
        GM.time = t0 + 2;
        return { once, two, refill, max: P.stats.maxHp };
      } finally { C.heal = h0; P.recalc(); P.hp = P.stats.maxHp; }`);
    check(r.max === 150 && Math.abs(r.once - 7.5) < 1e-6, `max HP 150: a flood of drains heals 7.5 at once, no more (${r.once})`);
    check(r.two <= 6 + 1e-6 && r.two > 5.9 && Math.abs(r.refill - 7.5) < 1e-6, `then 3 a second (${r.two.toFixed(3)} in 2 s), and a long pause fills it back to 7.5 only (${r.refill})`);

    // the real sources through it: ブラッドヴァイパー's hits, 生命吸収, 吸血の刃, 血の嵐, 喰魂 - all at once stay inside the pool
    r = await J(p, `const P = G.player, C = G.combat, A = G.abilities, GM = G.game; P.recalc(); P.stats.healMul = 0; P.stats.hpRegen = 0;
      for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0;
      const mk = (dx, dz) => { const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, new THREE.Vector3(P.pos.x + dx, P.pos.y, P.pos.z + dz), { noSplit: true }); e.maxHp = e.hp = 1e7; e.shield = e.maxShield = 0; e.update = () => {}; return e; };
      const es = []; for (let i = 0; i < 6; i++) es.push(mk(Math.cos(i) * 3, Math.sin(i) * 3));
      let healed = 0; const h0 = C.heal; C.heal = function (a) { healed += a; return h0.apply(this, arguments); };
      const mx = P.stats.maxHp; P.hp = 1; P._lsB = undefined; P._lsT = undefined;
      try {
        const vip = G.weapons.make('s_viper');
        for (const e of es) for (let k = 0; k < 20; k++) C.damageEnemy(e, 5000, { src: 'bullet', weapon: vip, noMarker: true });
        const sk = A.makeSlot('drain'); sk.cd = 0; A.cast(sk);
        C.damageEnemy(es[0], 5000, { src: 'melee', lifesteal: 0.01, noMarker: true });
        return { healed, cap: mx * 0.05, mx };
      } finally { C.heal = h0; for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0; P.hp = P.stats.maxHp; }`);
    check(r.healed <= r.cap + 1e-6 && r.healed > r.cap * 0.9, `ブラッドヴァイパー's 120 hits, 生命吸収 and a scythe at once heal ${r.healed.toFixed(2)} of max HP ${r.mx} (the pool holds ${r.cap.toFixed(2)})`);

    // the kept numbers
    r = await J(p, `const tp = (id) => G.WEAPON_BY_ID[id].tp.ls; const T = (id) => G.traitInfo(G.WEAPON_BY_ID[id]).desc;
      return { viper: tp('s_viper'), doom: tp('g_doom'), phoenix: G.WEAPON_BY_ID.f_phoenix.trait, vt: T('s_viper'), scythe: G.MELEE_BY_ID.m_scythe.lifesteal, devour: G.MELEE_BY_ID.m_devour.lifesteal, ddesc: G.MELEE_BY_ID.m_devour.desc,
        drain: G.SKILL_BY_ID.drain.desc, lunge: G.SKILL_BY_ID.lunge.desc, storm: G.SKILL_BY_ID.ult_bloodstorm.desc, berserk: G.SKILL_BY_ID.berserk.desc, oni: G.SKILL_BY_ID.ult_berserk.desc };`);
    check(r.viper === 0.005 && r.doom === 0.01 && r.phoenix === 'wildfire' && /0\.5%を回復/.test(r.vt) && r.scythe === 0.01 && !r.devour && /HP1\.5%回復/.test(r.ddesc), `arms: ヴァイパー 0.5% (${r.vt}), 咆哮 1%, 吐息 野火 (no drain), 死神の大鎌 1%, 喰魂 0 and 1.5% a soul`);
    check(/7\.5%/.test(r.drain) && /5%/.test(r.lunge) && /5%/.test(r.storm) && !/吸血/.test(r.berserk + r.oni), `skills: 生命吸収 7.5%, 吸血の刃 5%, 血の嵐 5%; 狂戦士化・鬼神化 without 吸血`);

    // ---- an old save: removed boons and augments, 吸血弾 on a gun and in the bag, a 吸血 enchantment on a worn piece
    r = await J(p, `const P = G.player, GM = G.game, IV = G.Inv;
      const w = G.weapons.make('s_wasp'); w.atts.ammo = 'a_vamp'; P.weapons = [w]; P.wIdx = 0; P.meleeMode = false;
      P.skills[1] = G.abilities.makeSlot('chain2');
      for (const id of ${JSON.stringify(GONE_BUFFS)}.concat(['sk_chain2_oh_vamp', 'sk_ult_berserk_x_blood', 'sk_ult_shadow_x_vamp'])) P.buffs.set(id, 1);
      const piece = G.ARMOR.find((a) => a.slot === 'chest' && a.rarity === 'epic');
      P.equip.chest = IV.make('armor', piece.id, 1, { ench: [{ id: 'vamp', v: 2.5 }, { id: 'red', v: 3 }] });
      IV.put(P.bag, IV.make('att', 'a_vamp', 1));
      const S = JSON.parse(JSON.stringify(G.MidSave.snapshot()));
      G.MidSave.apply(S); P.recalc();
      const wn = P.weapons[0], ench = P.equip.chest && P.equip.chest.ench || [];
      return { atts: Object.values(wn.atts), buffs: [...P.buffs.keys()].filter((id) => !G.BUFF_BY_ID[id]), kept: [...P.buffs.keys()].filter((id) => /vamp|lifesteal|blood/.test(id)),
        bag: P.bag.items.filter((it) => it.id === 'a_vamp').length, txt: ench.map(G.enchantText), heal: P.stats.healMul, ls: P.stats.lifesteal };`);
    check(!r.atts.includes('a_vamp') && !r.buffs.length && !r.kept.length && r.bag === 0, `a mid-area save: 吸血弾 off the gun and out of the bag, removed boons and augments gone (${r.kept.join(' ') || 'none'})`);
    check(r.txt[0] === '回復力+2.5%' && r.heal >= 0.025 - 1e-9 && !r.ls, `an old 吸血 enchantment reads ${r.txt.join(' / ')} and adds to 回復力 (${r.heal})`);

    // ---- the screens: the status tab, the bag, the codex - no 吸血 row, no undefined / ?
    await p.eval("(() => { const P = G.player; P.weapons = [G.weapons.make('s_viper')]; P.wIdx = 0; P.meleeMode = false; G.weapons.equip(true); P.skills[1] = G.abilities.makeSlot('drain'); P.recalc(); G.ui.clearScreen(); G.game.state = 'playing'; G.InvUI.open(null); G.InvUI.setTab('stat'); return 1; })()");
    await p.frames(6); await sleep(400);
    r = await J(p, `const t = [...document.querySelectorAll('.iv-stw, #status-overlay, .sw')].map((e) => e.textContent).join(' ') || ''; const ls = t.match(/.{0,20}吸血.{0,20}/g) || [];
      return { has: t.length, ls, undef: /undefined|NaN/.test(t), q: /[+]\\?|^\\?$/m.test(t), heal: /回復力/.test(t) };`);
    check(r.has > 200 && !r.undef && !r.q && !r.ls.length && r.heal, `the status tab: no 吸血 row, no undefined, the old enchantment under 回復力 (${r.has} chars; ${r.ls.join(' | ').slice(0, 200)})`);
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.shot(path.join(SHOTS, 'status.png')); }
    await p.eval("(() => { G.InvUI.setTab('inv'); return 1; })()"); await p.frames(6); await sleep(300);
    // the hover cards of a kept arm and of 生命吸収
    for (const [sel, name] of [['[data-wslot="0"]', 'card_viper'], ['[data-sk="1"]', 'card_drain']]) {
      r = await J(p, `const el = document.querySelector('${sel}'); if (!el) return { none: 1 }; const b = el.getBoundingClientRect();
        el.dispatchEvent(new MouseEvent('mouseenter', { clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, bubbles: false }));
        el.dispatchEvent(new MouseEvent('mousemove', { clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, bubbles: true })); return { ok: 1 };`);
      await p.frames(4); await sleep(300);
      const t = await J(p, `const tips = [...document.querySelectorAll('.iv-tip')]; return tips.map((e) => e.style.display + ':' + e.textContent).join(' ') || ('no card; boxes ' + document.querySelectorAll('[data-wslot]').length);`);
      check(!r.none && t.length > 20 && !/undefined|NaN/.test(t) && (name === 'card_viper' ? /0\.5%を回復/.test(t) : /7\.5%/.test(t)), `${name}: its card tells the new number, no undefined (${t.replace(/\s+/g, ' ').slice(0, 160)})`);
      if (SHOTS) await p.shot(path.join(SHOTS, name + '.png'));
      await p.eval(`(() => { const el = document.querySelector('${sel}'); if (el) el.dispatchEvent(new MouseEvent('mouseleave')); return 1; })()`); await p.frames(2);
    }
    r = await J(p, `const t = G.InvUI.root ? G.InvUI.root().innerText : document.body.innerText; return { undef: /undefined|NaN/.test(t), ls: t.split('\\n').filter((l) => /吸血/.test(l)) };`);
    check(!r.undef && r.ls.every((l) => /ブラッドヴァイパー|与えたダメージ|吸血の刃/.test(l)), `the bag tab: no stray 吸血 / undefined (${r.ls.join(' | ').slice(0, 160)})`);
    await p.eval("(() => { G.InvUI.close && G.InvUI.close(); G.ui.clearScreen(); return 1; })()");

    await sleep(300);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nNOLIFE TEST FAILED (${fails.length})` : '\nNOLIFE TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
