'use strict';
// Classes (js/classes.js): seven of them, their starting kit at one strength (common gun + melee, an uncommon skill, an epic ultimate; the 擲弾兵's launcher uncommon), their strength and
// weakness, the grapple's cooldown, the choice screen after the difficulty, the class kept in a saved run, the records per class, the third-person clothes,
// 不屈の城塞 (epic, drawing foes in).
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9995;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; 1");
    // ---- the data
    check(await p.eval("G.Classes.LIST.length === 7 && G.Classes.LIST[6].id === 'grenadier'"), 'seven classes (the 擲弾兵 the last)');
    const kits = JSON.parse(await p.eval("JSON.stringify(G.Classes.LIST.map((c) => [c.id, G.WEAPON_BY_ID[c.gun].rarity, G.MELEE_BY_ID[c.melee].rarity, G.SKILL_BY_ID[c.skill].rarity, G.SKILL_BY_ID[c.ult].rarity, G.WEAPON_BY_ID[c.gun].arch]))"));
    console.log('      ' + JSON.stringify(kits));
    // (the 擲弾兵's gun is the one apart: the grenade launcher サンパー GL, uncommon - there is no common launcher)
    check(kits.every(([id, g, m, s, u, a]) => (id === 'grenadier' ? g === 'uncommon' && a === 'gl' : g === 'common') && m === 'common' && s === 'uncommon' && u === 'epic'), 'every class: a common gun and melee weapon, an uncommon skill, an epic ultimate (擲弾兵: an uncommon launcher)');
    check(await p.eval("G.SKILL_BY_ID.ult_bastion.rarity === 'epic' && G.SKILL_BY_ID.ult_bastion.price === 7800 && G.Classes.BY.heavy.ult === 'ult_bastion' && G.Classes.BY.soldier.ult === 'ult_barrage' && G.Classes.BY.assault.ult === 'ult_breach' && G.Classes.BY.sniper.ult === 'ult_mark' && !!G.SKILL_BY_ID.ult_armory && !!G.SKILL_BY_ID.ult_berserk && !!G.SKILL_BY_ID.ult_shadow"), '不屈の城塞 is epic now and belongs to the heavy; the soldier has 支援砲撃, the assault 突破, the sniper 標的指定 (全弾発射, 鬼神化, 闇討ち are still found)');
    check(await p.eval("G.WEAPON_BY_ID.n_scout.rarity === 'common' && G.WEAPON_BY_ID.n_scout.arch === 'sniper' && G.MELEE_BY_ID.m_woodshield.rarity === 'common' && !!G.MELEE_BY_ID.m_woodshield.guard"), 'new: a common sniper rifle (スカウト SR), a common shield (木の円盾)');
    // ---- the choice at the bench of the hall of descent (lobby.js): the class is put on there, and the lift takes it down
    await p.eval("G.game.debug = true; G.save.data.settings.lobbyAsked = true; G.Lobby.enter({ noAsk: true, quiet: true }); G.Lobby.open('armory'); 1"); await sleep(500);
    check(await p.eval("document.querySelectorAll('.cls-item').length === 7 && !!document.querySelector('.cls-host canvas, .cls-noview')"), 'the bench: the list of seven on the left, the preview (a 3D figure) on the right');
    await p.eval("document.querySelector('.cls-item[data-c=\"mage\"]').click(); 1"); await sleep(200);
    const card = await p.eval("document.querySelector('.cls-detail').textContent.replace(/\\s+/g, ' ')");
    console.log('      ' + card.slice(0, 260));
    check(/火球/.test(card) && /大津波/.test(card) && /固有効果/.test(card) && /反応強化/.test(card) && /秘伝/.test(card) && /連鎖反応/.test(card) && /魔法障壁/.test(card) && !/Lv3/.test(card) && /短所/.test(card) && /CT 20秒/.test(card) && /リベッター/.test(card), 'a card names the skill and the ultimate with what they do, the strength, the weakness, the grapple');
    await p.eval("document.querySelector('#cls-go').click(); 1"); await sleep(300);
    check(await p.eval("G.Lobby.active && G.player.cls === 'mage' && G.player.weapons[0].id === G.Classes.BY.mage.gun && G.save.data.settings.lastClass === 'mage'"), 'the bench puts the class on at once, its kit in hand, and remembers it');
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.Lobby.descend(); 1");
    await p.until('!!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby', 30000); await sleep(800);
    check(await p.eval("G.save.data.settings.lastClass === 'mage' && G.player.cls === 'mage' && G.game.run.cls === 'mage'"), 'the lift takes the class down into the run');
    check(await p.eval("(() => { G.game.saveRun(G.game.area, G.game.stage); const r = G.game.loadRun(G.game.slot); const menu = G.ui.slotText(G.game.slot).label; return !!r && r.cls === 'mage' && /術士/.test(menu); })()"), 'the saved run records its class, and the slot\'s line names it');
    // ---- each kit
    for (const id of ['soldier', 'assault', 'sniper', 'blade', 'heavy', 'mage', 'grenadier']) {
      const r = JSON.parse(await p.eval(`(() => { const P = G.player; P.cls = '${id}'; P.resetRun(); const c = G.Classes.BY['${id}']; return JSON.stringify({ w: P.weapons[0].id, m: P.melee.id, s0: P.skills[0].id, s1: P.skills[1].id, cd: G.grappleCdOf(P.stats), hp: P.stats.maxHp, ok: P.weapons[0].id === c.gun && P.melee.id === c.melee && P.skills[0].id === c.ult && P.skills[1].id === c.skill && P.hp === P.stats.maxHp }); })()`));
      check(r.ok, `${id}: ${r.w} / ${r.m} / ${r.s1} / ${r.s0}, grapple ${r.cd} s, HP ${r.hp}`);
    }
    check(await p.eval("(() => { const P = G.player; const o = {}; for (const id of ['soldier', 'assault', 'blade', 'heavy', 'sniper', 'mage', 'grenadier']) { P.cls = id; P.resetRun(); o[id] = G.grappleCdOf(P.stats); } return o.assault === 15 && o.blade === 15 && o.soldier === 18 && o.sniper === 18 && o.grenadier === 18 && o.mage === 20 && o.heavy === 28; })()"), 'grapple cooldowns: 15 / 15 / 18 / 18 / 18 / 20 / 28 s');
    check(await p.eval("(() => { const P = G.player; const r = {}; P.cls = 'heavy'; P.resetRun(); r.h = [P.stats.maxHp, P.stats.armor, P.stats.moveSpeed]; P.cls = 'sniper'; P.resetRun(); r.s = [P.stats.maxHp, P.stats.headMul]; P.cls = 'mage'; P.resetRun(); r.m = [P.stats.maxHp, P.stats.elMastery, G.Elem.wEl(P.weapons[0])]; P.cls = 'blade'; P.resetRun(); r.b = [P.stats.meleeDmg, P.stats.guardHp, P.stats.magSize]; return JSON.stringify(r); })()").then((s) => { console.log('      ' + s); const r = JSON.parse(s); return r.h[0] === 150 && Math.abs(r.h[1] - 0.1) < 1e-9 && Math.abs(r.h[2] + 0.2) < 1e-9 && r.s[0] === 80 && !r.s[1] && r.m[0] === 80 && !r.m[1] && r.m[2] === 'water' && !r.b[0] && Math.abs(r.b[2] + 0.25) < 1e-9; }), 'what is left as stats: heavy 基礎HP 150, -10% damage and -20% speed, sniper and mage 基礎HP 80, a water core, blade -25% magazine');
    // 突撃兵 全力疾走: the gauge moves the fire rate, the reload and the spread (none of it at a distance); empty, the guns fire 10% slower; a kill +25%
    {
      const r = await p.eval(`(() => { const P = G.player, C = G.Classes, W = G.weapons; G.game.state = 'playing'; P.cls = 'assault'; P.resetRun(); const st = C.state(); const at = (g) => { st.dash = g; return [Math.round(C.fireAdd() * 100), Math.round(C.reloadAdd() * 100), Math.round(C.spreadMul(0) * 100), Math.round(C.dmgAdd(P, 25, 'bullet') * 100)]; };
        const o = [at(0), at(0.5), at(1)]; P.perks = ['assault_1a']; o.push(at(1)); P.perks = []; st.dash = 0.5; const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, P.pos.clone().add(new THREE.Vector3(0, 0, -4)), { noSplit: true }); C.onKill(e, {}); o.push(Math.round(st.dash * 100)); st.dash = 0; e.alive = false; e.remove(); return JSON.stringify(o); })()`);
      console.log('      ' + r);
      check(r === '[[-10,0,100,0],[13,15,80,0],[25,30,60,0],[38,45,40,0],75]', '突撃兵 全力疾走: empty -10% fire rate; full +25% fire rate, +30% reload, -40% spread (全速 x1.5); no damage by distance; a kill +25% (' + r + ')');
    }
    // ---- a saved run keeps the class
    check(await p.eval("(() => { const P = G.player; P.cls = 'sniper'; P.resetRun(); const snap = G.game.playerSnap(); P.cls = 'soldier'; G.game.applyPlayerSnap(snap); return P.cls === 'sniper' && P.weapons[0].id === 'n_scout'; })()"), 'a saved run keeps its class');
    // ---- records per class
    check(await p.eval("(() => { const P = G.player; P.cls = 'blade'; G.game.state = 'playing'; const R = G.save.data.records; const b0 = (R.byClass && R.byClass.blade && R.byClass.blade.bestArea) || 0; G.Run.markClear(); return !!R.byClass.blade && R.byClass.blade.clears.normal >= 1; })()"), 'clears are kept per class');
    // ---- the clothes
    const looks = JSON.parse(await p.eval("JSON.stringify(G.Classes.LIST.map((c) => { const P = G.player; P.cls = c.id; G.avatar.update(0.016, P); const r = G.avatar.root; let n = 0; r.traverse(() => n++); return [c.id, n]; }))"));
    console.log('      ' + JSON.stringify(looks));
    check(new Set(looks.map((l) => l[1])).size >= 3 && looks.every((l) => l[1] > 45), 'each class wears its own clothes in third person');
    // (an orb: a group named 'orb' - a core inside two shells of light, js/avatar.js dressMage - with a ball in it that is drawn, and
    // apart from the other orbs)
    check(await p.eval("(() => { const P = G.player; P.cls = 'mage'; G.avatar.update(0.016, P); const J = G.avatar.root; const at = []; J.traverse((o) => { if (o.name === 'orb' && o.visible && o.children.some((c) => c.isMesh && c.visible && c.geometry.attributes.position.count > 50)) at.push(o.getWorldPosition(new THREE.Vector3())); }); return at.length === 3 && at.every((p, i) => at.every((q, j) => i === j || p.distanceTo(q) > 0.2)); })()"), 'the mage has three orbs around it');
    // ---- 不屈の城塞 draws foes in
    check(await p.eval("(() => { const P = G.player; const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z - 6), { noSplit: true }); e.update = () => {}; const dec = { pos: P.pos.clone().add(new THREE.Vector3(3, 0, 0)), t: 9 }; const gd = G.combat.getDecoy; G.combat.getDecoy = () => dec; const a = !!e.target().decoy; P.temps.set('ult_bastion', { t: 5, max: 10, mods: {} }); const b = !e.target().decoy; P.temps.delete('ult_bastion'); G.combat.getDecoy = gd; e.alive = false; e.remove(); return a && b; })()"), '不屈の城塞: a foe within 15 m leaves the decoy for you');
    // ---- the nail guns make a sound when they fire (they shoot projectiles, but have a gun voice of their own); blink waits longer
    check(await p.eval("(() => { const P = G.player; P.cls = 'mage'; P.resetRun(); G.game.state = 'playing'; const got = []; const g0 = G.sfx.gun, l0 = G.sfx.launcher; G.sfx.gun = (k) => got.push('gun:' + k); G.sfx.launcher = (k) => got.push('launcher:' + k); try { const w = P.weapons[0]; G.weapons.shoot(w, G.weapons.stats(w)); } finally { G.sfx.gun = g0; G.sfx.launcher = l0; } return got.includes('gun:nail') && !got.includes('launcher:nail'); })()"), 'the rivet gun (a nail gun) sounds when it fires');
    check(await p.eval("G.SKILL_BY_ID.blink.cd === 11"), 'blink: 11 s before the skill multiplier and levels (was 6 s)');
    // ---- selling the starting kit: the ultimate can't be sold, the gun / melee are worth nothing (no forge levels any more), a skill only its levels
    check(await p.eval(`(() => { const P = G.player; P.cls = 'soldier'; P.resetRun(); const PW = G.Pawn; const w = P.weapons[0], m = P.melee, s1 = P.skills[1], u = P.skills[0];
      const v = [PW.weaponValue(w), PW.meleeValue(m), PW.skillValue(s1)]; s1.lv = 1; const v2 = [PW.weaponValue(w), PW.skillValue(s1)];
      const found = G.weapons.make('a_ranger'); const fv = PW.weaponValue(found);
      return JSON.stringify({ v, v2, fv, ultKit: !!u.kit }); })()`).then((s) => { console.log('      ' + s); const r = JSON.parse(s); return r.v.every((x) => x === 0) && r.v2[0] === 0 && r.v2[1] > 0 && r.fv > 0 && r.ultKit; }), 'starting gun / melee sell for nothing, a starting skill only once levelled; the same gun found later sells as usual');
    check(await p.eval(`(() => { const P = G.player; P.cls = 'mage'; P.resetRun(); const before = G.game.run.coins; const html = (() => { G.Pawn.open && G.Pawn.open(); return document.querySelector('#screens').textContent; })(); G.ui.clearScreen(); G.game.state = 'playing';
      const coreFree = G.Pawn.attValue('c_water') === 0; return /初期装備のアルティメットは売れません/.test(html) && coreFree; })()`), 'the pawn says the starting ultimate cannot be sold; the mage\'s water core is worth nothing');
    check(await p.eval(`(() => { const P = G.player; P.cls = 'blade'; P.resetRun(); P.skills[0] = G.abilities.makeSlot('ult_meteor'); const snap = G.game.playerSnap(); G.game.applyPlayerSnap(snap); return P.weapons[0].kit && P.melee.kit && P.skills[1].kit && !P.skills[0].kit; })()`), 'the kit marks survive a save; a found ultimate is not kit');
    // ---- the stats explain themselves; dodge is gone
    check(await p.eval("(() => { const keys = ['elMastery', 'elRes_fire', 'defense', 'armor', 'luck', 'cdr']; return keys.every((k) => /data-tip=/.test(G.statTip(k))) && !G.STAT_NAMES.dodge && !G.BUFF_BY_ID.s_dodge_1 && /被ダメ/.test(G.BUFF_BY_ID.d_light.desc) && /被ダメ/.test(G.BUFF_BY_ID.m_dashdodge.desc); })()"), 'stats carry a tooltip; no dodge rate left (its boons now cut damage instead)');
    check(await p.eval("(() => { G.player.stats.dodge = 0.99; G.game.dev.god = false; G.player.invulnT = 0; G.player.os = 0; const h = G.player.hp; G.combat.damagePlayer(5, { src: 'melee' }); const hit = G.player.hp < h; G.game.dev.god = true; G.player.stats.dodge = 0; G.player.hp = G.player.stats.maxHp; return hit; })()"), 'no hit is dodged any more');
    // ---- one drawing per thing: consumables, skills + ultimates
    check(await p.eval(`(() => { const sil = (o) => { const t = document.createElement('div'); t.textContent = o.icon; return o.icon; }; const dup = (l) => { const m = {}; for (const o of l) { const k = (o.icon || '').replace(/\uFE0F/g, ''); (m[k] = m[k] || []).push(o.name); } return Object.values(m).filter((v) => v.length > 1).map((v) => v.join('/')); };
      return JSON.stringify({ items: dup(G.ITEMS), skills: dup([...G.SKILLS, ...G.ULTS]) }); })()`).then((s) => { console.log('      ' + s); const r = JSON.parse(s); return !r.items.length && !r.skills.length; }), 'no two consumables or skills / ultimates share an icon');
    // ---- the class screen's numbers are the game's own
    check(await p.eval(`(() => { const out = []; for (const c of G.Classes.LIST) {
        const P = G.player; P.cls = c.id; P.resetRun(); const A = G.abilities;
        const game = { hp: P.stats.maxHp, move: Math.round((1 + P.stats.moveSpeed) * 100), grapple: Math.round(G.grappleCdOf(P.stats) * 10) / 10, cd1: Math.round(A.cdOf(P.skills[1]) * 10) / 10, cd0: Math.round(A.cdOf(P.skills[0]) * 10) / 10 };
        const n = G.Classes.numbers(c); const html = G.Classes.detailHTML(c);
        const cds = html.split('クールタイム</label>').slice(1).map((x) => parseFloat(x.slice(x.indexOf('>') + 1)));
        const r1 = (v) => Math.round(v * 10) / 10; out.push([c.id, game.hp === n.hp && game.move === n.move && game.grapple === n.grapple, r1(cds[0]) === game.cd1 && r1(cds[1]) === game.cd0, cds.join('/'), game.cd1 + '/' + game.cd0]); }
      return JSON.stringify(out); })()`).then((s) => { console.log('      ' + s); return JSON.parse(s).every((r) => r[1] && r[2]); }), 'class screen: HP, speed, grapple and both cooldowns equal what the run starts with');
    // ---- the common guns to one standard (no class: the soldier adds nothing to a gun)
    check(await p.eval(`(() => { const P = G.player; P.cls = 'soldier'; P.resetRun(); const W = G.weapons; const d = {}; for (const id of ['p_viper', 's_wasp', 'a_ranger', 't_rivet', 'g_breacher', 'n_scout']) d[id] = Math.round(W.gunDps(W.make(id))); P.cls = 'soldier'; P.resetRun(); return JSON.stringify(d); })()`).then((s) => { console.log('      ' + s); const d = JSON.parse(s); const near = (v, t) => Math.abs(v - t) <= t * 0.04; return near(d.p_viper, 150) && near(d.s_wasp, 150) && near(d.a_ranger, 150) && near(d.t_rivet, 150) && near(d.g_breacher, 170) && near(d.n_scout, 120); }), 'common guns: 150 DPS (the shotgun 170 with every pellet, the sniper rifle 120 on the body)');
    // (the rest runs in a run)
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 2); 1"); await p.until('!!G.game.run && !G.game.run.lobby && !!G.world && !G.world.lobby', 30000); await sleep(800);
    // ---- 連射速度 counts at half for the melee light swing, capped with 近接攻撃の間隔 at -50%; the heavy swing is left alone
    check(await p.eval("(() => { const P = G.player, st = P.stats, k = [st.fireRate, st.meleeCd]; P.melee = G.weapons.makeMelee('m_katana'); const d = P.melee.def; const r = (a, b) => { st.fireRate = a; st.meleeCd = b; P.melee.ver = (P.melee.ver || 0) + 1; const s = G.weapons.meleeStats(P.melee); return [Math.round(s.swing / d.swing * 1000) / 1000, s.heavy[1] === d.heavy[1]]; }; const out = [r(0.3, 0), r(0.6, 0.4), r(-0.15, 0)]; st.fireRate = k[0]; st.meleeCd = k[1]; return JSON.stringify(out); })()").then((r) => { console.log('      ' + r); const o = JSON.parse(r); return o[0][0] === 0.85 && o[1][0] === 0.5 && o[2][0] === 1.075 && o.every((x) => x[1]); }), 'fire rate shortens the melee swing at half, at most -50% with the melee boons');
    // ---- the classes' own effects (固有効果)
    check(await p.eval(`(() => { const R = G.Run, GM = G.game, k = [GM.area, GM.areaCleared, R.cur]; const P = G.player, pk = P.perks; P.perks = []; const lv = (a, c) => { GM.area = a; GM.areaCleared = !!c; return G.Classes.perkDue(); }; R.set('normal'); const n = [lv(1), lv(7), lv(7, 1), lv(8), lv(15), lv(21, 1)]; R.set('easy'); const e = [lv(7), lv(7, 1), lv(14, 1)]; R.cur = k[2]; GM.area = k[0]; GM.areaCleared = k[1]; P.perks = pk; return JSON.stringify([n, e]); })()`).then((r) => { console.log('      ' + r); return r === '[[0,0,1,1,2,2],[0,2,2]]'; }), 'the 秘伝 owed: one for each guardian, two at most (normal: 1 then 2; easy: 2 after the first)');
    check(await p.eval(`(() => { const P = G.player; P.cls = 'soldier'; P.resetRun(); const ch = P.stats.buffChoices; let free = 0; G.game.offerBuffs(false, {}); const b = document.querySelector('#bs-reroll'); free = b ? b.textContent : ''; const cards = document.querySelectorAll('.bs-cards .card').length; G.ui.clearScreen(); G.game.state = 'playing'; return JSON.stringify([ch, cards, free]); })()`).then((r) => { console.log('      ' + r); const a = JSON.parse(r); return a[0] === 4 && a[1] === 4 && /残り2/.test(a[2]); }), '兵士: four cards and two free rerolls');
    for (const [w, h] of [[1280, 720], [1024, 640]]) {
    await p.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    check(await p.eval(`(async () => { const P = G.player; P.cls = 'soldier'; P.resetRun(); P.buffs.set('e_choice', 2); P.recalc(); G.game.offerBuffs(false, {}); await new Promise((r) => setTimeout(r, 1500)); const g = document.querySelector('.bs-cards'); const cards = [...g.querySelectorAll('.card')]; const rows = new Set(cards.map((c) => c.offsetTop)).size; const inView = cards.every((c) => { const r = c.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 && r.left >= -1; }); G.ui.clearScreen(); G.game.state = 'playing'; P.buffs.delete('e_choice'); P.recalc(); return JSON.stringify([cards.length, g.dataset.rows, rows, inView]); })()`).then((r) => { console.log('      ' + r); const a = JSON.parse(r); return a[0] === 6 && a[1] === '2' && a[2] === 2 && a[3]; }), `six boon cards sit in two rows, all on the screen (${w}x${h})`);
    }
    await p.send('Emulation.clearDeviceMetricsOverride', {});
    check(await p.eval(`(() => { const P = G.player, C = G.Classes; const o = {}; for (const id of ['assault', 'blade', 'soldier']) { P.cls = id; P.resetRun(); o[id] = Math.round(P.stats.moveSpeed * 100); } P.cls = 'assault'; P.resetRun(); G.game.state = 'playing'; const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z - 4), { noSplit: true }); e.hp = 1; G.combat.damageEnemy(e, 50, { src: 'bullet' }); return JSON.stringify([o.assault, o.blade, o.soldier, Math.round(C.dash() * 100), 100, typeof C.mom]); })()`).then((r) => { console.log('      ' + r); return r === '[10,10,0,25,100,"undefined"]'; }), '突撃兵 and 剣士 move at 110%; a kill near by gives 全力疾走 25%');
    check(await p.eval(`(() => { const P = G.player, C = G.Classes, W = G.weapons; P.cls = 'sniper'; P.resetRun(); G.game.state = 'playing'; const st = C.state(); st.focus = 1; W.adsT = 1; const s = W.stats(P.weapons[0]); const a = C.shot(s); const after = st.focus; st.focus = 0.5; const b = C.shot(s); W.adsT = 0; const hip = C.spreadMul(0); return JSON.stringify([Math.round(a.dmg / s.dmg * 100), a.pierce - (s.pierce || 0), after, Math.round(b.dmg / s.dmg * 100), b.pierce - (s.pierce || 0), hip]); })()`).then((r) => { console.log('      ' + r); return r === '[140,1,0,120,1,1.4]'; }), '狙撃手: the shot as strong as the gauge (full +40%, half +20%), every shot pierces one, any shot empties it, from the hip +40% spread');
    check(await p.eval(`(() => { const P = G.player, C = G.Classes, W = G.weapons; P.cls = 'blade'; P.resetRun(); P.melee = W.makeMelee('m_katana'); const s0 = W.meleeStats(P.melee).swing; for (let i = 0; i < 9; i++) C.onMeleeHit(); const n = C.blade(); const s1 = W.meleeStats(P.melee).swing; const mv = C.moveAdd(); const gun = W.stats(P.weapons[0]).rpm; C.state().bladeT = G.game.time - 1; const gone = C.blade(); return JSON.stringify([n, Math.round(s0 / s1 * 100), Math.round(mv * 100), gone]); })()`).then((r) => { console.log('      ' + r); return r === '[9,127,18,0]'; }), '剣士: 連斬 stacks (9 hits: +27% melee speed, +18% move; up to 10), all gone when it runs out');
    check(await p.eval(`(() => { const P = G.player, C = G.Classes; P.cls = 'heavy'; P.resetRun(); G.game.state = 'playing'; G.game.dev = null; P.os = 0; P.hp = P.stats.maxHp = 1e5; const a = G.combat.damagePlayer(100, { src: 'melee' }); const on = C.ironOn(); const b = G.combat.damagePlayer(100, { src: 'melee' }); C.state().ironT = 0; return JSON.stringify([Math.round(b / a * 100), on]); })()`).then((r) => { console.log('      ' + r); return r === '[90,true]'; }), '重装兵: after a hit 鉄壁 takes 10% off the next ones');
    check(await p.eval(`(() => { const P = G.player, E = G.Elem; P.cls = 'soldier'; P.resetRun(); const e0 = E.effMul('blast'), a0 = E.ampMul('boil', 2); P.cls = 'mage'; P.resetRun(); const e1 = E.effMul('blast'), a1 = E.ampMul('boil', 2); return JSON.stringify([Math.round(e1 / e0 * 100), Math.round((a1 - a0) * 100)]); })()`).then((r) => { console.log('      ' + r); return r === '[120,10]'; }), '術士: reactions +20% and 沸騰・熱融 +0.1');
    // ---- the Tab screen's 能力値 tab: the class effect is there, and a stat shows its explanation under the mouse
    {
      await p.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
      const pos = JSON.parse(await p.eval(`(async () => { const P = G.player; P.cls = 'blade'; P.resetRun(); G.ui.clearScreen(); G.game.state = 'playing'; G.input.exitLock && G.input.exitLock(); G.InvUI.open(); G.InvUI.setTab('stat'); await new Promise((r) => setTimeout(r, 300)); const ov = document.getElementById('iv-st'); const el = ov.querySelector('.sg[data-tip]'); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return JSON.stringify([r.left + 20, r.top + r.height / 2, /連斬/.test(ov.textContent)]); })()`));
      await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
      await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos[0], y: pos[1] });
      await sleep(300);
      const tip = JSON.parse(await p.eval("JSON.stringify([document.getElementById('tooltip').style.display, document.getElementById('tooltip').textContent.slice(0, 30)])"));
      await p.eval("G.InvUI.close && G.InvUI.close(); G.game.state = 'playing'; 1");
      await p.send('Emulation.clearDeviceMetricsOverride', {});
      check(pos[2] && tip[0] === 'block' && tip[1].length > 3, 'Tab: the class effect is on the sheet, and hovering a stat shows its explanation ' + JSON.stringify([pos[2], tip]));
    }
    check(await p.eval(`(() => { const P = G.player, C = G.Classes; P.cls = 'blade'; P.resetRun(); G.game.state = 'playing'; C.onMeleeHit(); G.ui.update(0.016); const bb = document.getElementById('blade-bar'); const a = [bb.classList.contains('on'), bb.classList.contains('dim')]; C.state().bladeT = G.game.time + 5; G.ui.update(0.016); const b = bb.classList.contains('dim'); C.state().blade = 0; G.ui.update(0.016); return JSON.stringify([a, b, bb.classList.contains('on')]); })()`).then((r) => { console.log('      ' + r); return r === '[[true,false],true,false]'; }), '連斬 gauge: full for 1.5 s after a hit, faint after that, gone with no stacks');
    // ---- what suits the class turns up more often: boons and weapon parts
    check(await p.eval(`(() => { const P = G.player, C = G.Classes; const cnt = (cls) => { P.cls = cls; let n = 0, f = 0; for (let i = 0; i < 2000; i++) for (const b of G.game.rollBuffs(3)) { n++; if (C.boonFav(b, 'sniper')) f++; } return f / n; }; const a = cnt('soldier'), b = cnt('sniper'); P.cls = 'soldier'; return JSON.stringify([Math.round(a * 1000) / 10, Math.round(b * 1000) / 10]); })()`).then((r) => { console.log('      ' + r); const a = JSON.parse(r); return a[1] > a[0] * 1.4; }), 'the sniper sees its boons about twice as often');
    check(!p.errs.length, 'no errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nCLASS TEST FAILED (${fails.length})` : '\nCLASS TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
