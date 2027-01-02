'use strict';
// The number curves in one place (js/nums.js): a weapon is as strong as its rarity (no forge levels; an old save's levels are left
// behind), a skill grows x1.15 a level, the foes' health and damage by their level, the extra levels' strength, and the foes' damage
// climbing slower than their health (hard and the extra levels alike).
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9957;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const near = (a, b, tol) => Math.abs(a - b) <= (tol || 1e-9) * Math.max(1, Math.abs(b));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); G.game.dev = { god: true, speed: 1 }; 1");
    await p.until('!!G.game.run && !!G.world', 30000);
    await p.running();
    await sleep(600);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");

    // ---- 1. the curves themselves
    const c = JSON.parse(await p.eval(`(() => { const N = G.Nums, R = G.Run, A = G.abilities;
      const sk = A.makeSlot(G.SKILLS.find((s) => !s.ult).id); sk.lv = 0; const p0 = A.power(sk, true); sk.lv = 4; const p4 = A.power(sk, true); sk.lv = A.MAXLV; const pMax = A.power(sk, true);
      const out = { skill1: N.skill(1), skill14: N.skill(14), pow4: p4 / p0, powMax: pMax / p0, maxLv: A.MAXLV, foeHp0: N.foeHp(0), foeHp10: N.foeHp(10), foeDmg10: N.foeDmg(10),
        x1: N.extraMul(1), x5: N.extraMul(5), x10: N.extraMul(10), d4: N.dmgOf(4), dEasy: N.dmgOf(0.65), depth1: N.depth(1), depth21: N.depth(21) };
      const cur = Object.assign({}, R.cur);
      R.set('extra', 10); out.base10 = R.baseMul();
      // the foes' damage multiplier is their health multiplier ^ 0.5 (the level offset taken out again), the guardians' the same
      const dm = {}; for (const [id, lv] of [['easy', 0], ['normal', 0], ['hard', 0], ['extra', 1], ['extra', 5], ['extra', 10]]) { R.set(id, lv); let ok = true;
        for (let n = 1; n <= R.areas(); n++) { if (R.isBoss(n) || R.isPrep(n)) continue; const want = Math.max(0.15, N.dmgOf(R.mul(n)) * R.blend(n, R.stiff('dmg')) * N.foeDmg(n - 1) / N.foeDmg(n - 1 + R.lvOff())); if (Math.abs(R.dmgMul(n) - want) > 1e-9) ok = false; }
        for (let n = R.CYCLE; n <= R.areas(); n += R.CYCLE) if (Math.abs(R.bossDmgMul(n) - N.bossBlow(N.dmgOf(R.stepMul(n)))) > 1e-9) ok = false;
        dm[id + lv] = { ok, last: Math.round(R.mul(R.areas() - 1) * 100) / 100, dmg: Math.round(N.dmgOf(R.mul(R.areas() - 1)) * 100) / 100 }; }
      out.dm = dm;
      // the guardians' blows at the top: nothing changes up to the last guardian of extra Lv4; above, still rising, extra Lv10's last one under 2.3
      const bl = []; for (let lv = 1; lv <= 10; lv++) { R.set('extra', lv); bl.push(R.bossDmgMul(R.areas())); }
      R.set('hard', 0); out.blowHard = Math.abs(R.bossDmgMul(R.areas()) - N.dmgOf(R.stepMul(R.areas()))) < 1e-9;
      out.blow = bl; out.blowUp = bl.every((v, i) => !i || v > bl[i - 1]); out.blow4 = Math.abs(bl[3] - N.dmgOf(N.extraMul(4))) < 1e-9;
      R.set(cur.id, cur.lv);
      return JSON.stringify(out); })()`));
    console.log('      ' + JSON.stringify(c));
    check(near(c.skill1, 1.15) && near(c.skill14, Math.pow(1.15, 14)) && near(c.pow4, Math.pow(1.15, 4)) && near(c.powMax, Math.pow(1.15, c.maxLv)) && c.maxLv === 14, `a skill: x1.15 a level, Lv15 the cap (x${c.powMax.toFixed(2)})`);
    check(c.foeHp0 === 1 && near(c.foeHp10, 1.4) && near(c.foeDmg10, 1.4), 'a foe: health and damage +4% a level');
    check(near(c.depth1, 1) && near(c.depth21, 1.8), 'what grows with the area by itself (grenades, boons, reactions): +4% an area, like the foes');
    check(near(c.x1, 3) && near(c.x5, 3 * Math.pow(1.15, 4)) && near(c.x10, 3 * Math.pow(1.15, 9)) && near(c.base10, c.x10), `the extra levels: x3 at Lv1, x1.15 a level (Lv5 x${c.x5.toFixed(2)}, Lv10 x${c.x10.toFixed(2)})`);
    check(near(c.d4, 2) && near(c.dEasy, Math.pow(0.65, 0.8)), 'damage = health ^ 0.5 above x1, easy keeps its ^0.8 below');
    check(Object.values(c.dm).every((x) => x.ok), 'every difficulty: the foes\' and the guardians\' damage multiplier follow it');
    check(c.blowHard && c.blow4 && c.blowUp && c.blow[9] < 2.3 && c.blow[9] > 2.15, `the guardians' blows: as before up to extra Lv4's last, still rising above, extra Lv10's last x${c.blow[9].toFixed(2)} (was x3.25)`);
    check(c.dm.hard0.dmg < c.dm.hard0.last && c.dm.extra10.dmg < 4, `hard deep down x${c.dm.hard0.dmg} for x${c.dm.hard0.last} health; extra Lv10 x${c.dm.extra10.dmg} for x${c.dm.extra10.last}`);

    // ---- 2. a foe as it comes into the game
    const f = JSON.parse(await p.eval(`(() => { const P = G.player, N = G.Nums; const def = G.ENEMY_BY_ID.brute_normal; const L = 6;
      const e = G.enemies.spawn(def, L, new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z - 8), { noSplit: true }); e.update = () => {};
      const a = G.game.area, ease = a <= 2 ? 0.7 : a <= 4 ? 0.82 : a <= 7 ? 0.92 : 1;
      const r = { hp: e.maxHp, wantHp: Math.round(def.hp * N.foeHp(L - 1) * Math.max(0.3, 1 + P.stats.enemyHp)), dmg: e.dmg, wantDmg: ease * def.dmg * N.foeDmg(L - 1), elite: !!e.elite };
      e.alive = false; e.remove(); return JSON.stringify(r); })()`));
    console.log('      ' + JSON.stringify(f));
    check(!f.elite && f.hp === f.wantHp && near(f.dmg, f.wantDmg), `a foe of level 6: health ${f.hp} and damage ${f.dmg.toFixed(1)} by the curves`);

    // ---- 3. the rarities: a type's base x the rarity's step, the flavours averaging 1
    // (the maces, slow beside their shield, and the wrenches are one weapon a rarity up to legendary: with no mythic of theirs they would
    // pull the common average down and not the mythic's. Each of the two is held against its own common one instead)
    const r = JSON.parse(await p.eval(`(() => { const N = G.Nums, A = G.WEAPON_ARCH, out = {}, OWN = { mace: ['m_mace', 'm_flange', 'm_mstar', 'm_silvermace', 'm_crozier'], wrench: ['m_wrench', 'm_monkey', 'm_chainwrench', 'm_hydwrench', 'm_spanner'] }, apart = [].concat(...Object.values(OWN));
      const dps = (w) => w.dmg * (w.pellets || 1) * w.rpm / 60 * (w.burst ? 0.6 : 1), mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
      for (const k of ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic']) {
        const g = G.WEAPONS.filter((w) => w.rarity === k && w.id !== 'starter'), m = G.MELEE.filter((x) => x.rarity === k && x.id !== (G.BARE_MELEE || 'fists') && x.id !== G.DEFAULT_MELEE && x.id !== 'm_basic' && !apart.includes(x.id));
        out[k] = { step: N.arms(k), gun: Math.round(mean(g.map((w) => dps(w) / dps(A[w.arch]))) * 1000) / 1000, melee: Math.round(mean(m.map((x) => x.dmg / x.swing)) * 10) / 10 };
      }
      const own = {}; for (const k in OWN) { const L = OWN[k].map((id) => G.MELEE_BY_ID[id]), v = (x) => x.dmg / x.swing; own[k] = L.map((x) => Math.round(v(x) / v(L[0]) / N.arms(x.rarity) * 1000) / 1000); }
      return JSON.stringify({ out, own }); })()`));
    console.log('      ' + JSON.stringify(r));
    const own = r.own; Object.assign(r, r.out); delete r.out; delete r.own; const ks = Object.keys(r);
    // (5%, not 3: every shotgun was made a tenth stronger, the weak ones more, on their own - the uncommon guns' average came out 3.9% over)
    check(ks.every((k) => Math.abs(r[k].gun / r[k].step - 1) < 0.05), `guns: each rarity's average strength over its type is the rarity's step within 5% (${ks.map((k) => k + ' ' + (r[k].gun / r[k].step).toFixed(3)).join(', ')})`);
    check(ks.every((k, i) => !i || (r[k].step > r[ks[i - 1]].step && r[k].gun > r[ks[i - 1]].gun && r[k].melee > r[ks[i - 1]].melee)), 'guns and melee weapons: stronger with every rarity, in order');
    check(ks.every((k) => Math.abs(r[k].melee / (r.common.melee * r[k].step) - 1) < 0.05), 'melee weapons: each rarity is the common strength x its step (within 5%)');
    check(Object.values(own).every((a) => a.every((v, i) => v > 0.95 && v < 1.15 && (!i || v >= a[i - 1] - 0.03))), `the maces and the wrenches: each the common one's strength x its step, the finer a little over (${JSON.stringify(own)})`);

    // ---- 4. no forge levels: a level set on a weapon changes nothing
    const g = JSON.parse(await p.eval(`(() => { const W = G.weapons, PW = G.Pawn;
      const w = W.make(G.WEAPONS.find((x) => x.rarity === 'epic' && !x.mythic).id), a = W.stats(w), s0 = { dmg: a.dmg, rpm: a.rpm, mag: a.mag }, v0 = PW.weaponValue(w);
      w.lv = 10; w.forge = 5000; w.ver++; const b = W.stats(w);
      const m = W.makeMelee(G.MELEE.find((x) => x.rarity === 'rare' && !x.mythic).id), m0 = W.meleeStats(m).dmg, mv0 = PW.meleeValue(m); m.lv = 10; m.forge = 5000; const m1 = W.meleeStats(m).dmg;
      return JSON.stringify({ s0, s1: { dmg: b.dmg, rpm: b.rpm, mag: b.mag }, v: [v0, PW.weaponValue(w)], m: [m0, m1], mv: [mv0, PW.meleeValue(m)], sub: W.tokInfo(w).sub }); })()`));
    console.log('      ' + JSON.stringify(g));
    check(JSON.stringify(g.s0) === JSON.stringify(g.s1) && g.m[0] === g.m[1], 'a forge level on a gun / melee weapon: its damage, rate and magazine stay as they are');
    check(g.v[0] === g.v[1] && g.mv[0] === g.mv[1] && g.sub === '', 'and it sells for the same, with no "+n" by its name');

    // ---- 5. an old save: the forge levels on the guns in hand, the melee weapon and the guns in the bag are left behind
    const s = JSON.parse(await p.eval(`(() => { const P = G.player, W = G.weapons, IV = G.Inv;
      P.weapons = [W.make(G.WEAPONS.find((x) => x.rarity === 'rare' && !x.mythic).id)]; P.wIdx = 0; P.wOrder = null; W.order(); W.equip(false);
      P.melee = W.makeMelee(G.MELEE.find((x) => x.rarity === 'epic' && !x.mythic).id);
      const d0 = W.stats(P.weapons[0]).dmg, m0 = W.meleeStats(P.melee).dmg;
      const snap = G.game.playerSnap(); snap.weapons[0].lv = 7; snap.weapons[0].forge = 3000; snap.melee.lv = 5; snap.melee.forge = 2000;
      const gid = G.WEAPONS.find((x) => x.rarity === 'legendary' && !x.mythic).id;
      snap.invGrid.bag = [{ t: 'gun', id: gid, n: 1, x: 0, y: 0, r: 0, g: { lv: 6, forge: 900, kills: 2, atts: {} } }];
      G.game.applyPlayerSnap(snap);
      const w = P.weapons[0], it = P.bag.items.find((o) => o.type === 'gun' && o.id === gid);
      const plain = IV.make('gun', gid, 1, { gun: { kills: 2, atts: {} } });
      return JSON.stringify({ wl: w.lv || 0, wf: w.forge || 0, ml: P.melee.lv || 0, mf: P.melee.forge || 0, d: [d0, W.stats(w).dmg], m: [m0, W.meleeStats(P.melee).dmg],
        bag: !!it, bl: it && it.gun ? it.gun.lv || 0 : -1, bf: it && it.gun ? it.gun.forge || 0 : -1, bk: it && it.gun ? it.gun.kills : -1, val: [it ? IV.value(it) : -1, IV.value(plain)],
        snapAgain: JSON.stringify(G.game.playerSnap().weapons) + JSON.stringify(G.game.playerSnap().melee) }); })()`));
    console.log('      ' + JSON.stringify(Object.assign({}, s, { snapAgain: s.snapAgain.length + ' chars' })));
    check(!s.wl && !s.wf && !s.ml && !s.mf && s.d[0] === s.d[1] && s.m[0] === s.m[1], 'an old save\'s forge levels on the gun and the melee weapon in hand are dropped; they hit as before');
    check(s.bag && !s.bl && !s.bf && s.bk === 2 && s.val[0] === s.val[1], 'a gun in the bag loses its old forge level but keeps the rest (kills), and is worth as much as an unforged one');
    check(!/"lv"|"forge"/.test(s.snapAgain), 'a new save writes no forge level for a weapon');

    // ---- 6. the retired forge hammer is gone from the shelves and paid back in a saved run
    check(await p.eval("!G.ITEM_BY_ID.u_hammer && G.RETIRED_ITEMS.u_hammer > 0"), 'the forge hammer (鍛冶神の槌) is retired: no longer an item, turned into coins from an old save');

    check(!p.errs.length, 'no errors' + (p.errs.length ? ': ' + p.errs.slice(-2).join(' | ').slice(0, 300) : ''));
  } catch (e) { check(false, 'crashed: ' + (e && e.message || e)); }
  finally { ch.close(); srv.close(); }
  console.log(fails.length ? `\nNUMS TEST FAILED (${fails.length})` : '\nNUMS TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
