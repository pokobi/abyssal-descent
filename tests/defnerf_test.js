'use strict';
// The toughness cut of 2026-12-04 (docs/defense_plan.md, the 標準 column): armour sets give 0.65 of their old defence, 鎧 I/II/III
// (2.5 / 4 / 6%) and HP強化 (+10 / 15 / 25) stack 3 times, 鎧 I's card and the status screen read 2.5%, a skill's damage cut starts at
// 0.8 of its old number and grows with 0.97^level (不屈の城塞 48% at Lv1, 66% at Lv15), 不死身 holds once in 30 s, the boon 不屈 comes
// back with a guardian's fall (not with the next area), and a guardian's blow is the number its spec says (no hidden halving past 40).
//   node tests/defnerf_test.js        (COOP_PORT: the page's port, the browser's is 1000 above)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9930;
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
    // a bare player: no boons, no armour, no class bonus to the damage cut
    await p.eval(`(() => { window.T = {}; const P = G.player;
      T.bare = () => { P.buffs.clear(); P.buffState = {}; P.temps.clear(); P.perks = []; P.os = 0; P.invulnT = 0; for (const k in P.equip) P.equip[k] = null; P.cls = 'soldier'; P.recalc(); P.hp = P.stats.maxHp; };
      T.bare(); return 1; })()`);

    // ---- armour: the full sets (head + chest + legs + hands + feet) from コモン to ミシック
    let r = await J(p, `const R = G.RARITY_ORDER, S = G.ARMOR_SLOTS.map((s) => s.id), set = (mat) => R.map((r) => S.reduce((a, s) => a + G.ARMOR_BY_ID['ar_' + s + '_' + mat + '_' + r].def, 0));
      const P = G.player; T.bare(); for (const s of S) P.equip[s] = G.Inv.make('armor', 'ar_' + s + '_plate_mythic', 1); P.recalc(); const worn = P.stats.defense; T.bare();
      return { R, plate: set('plate'), scale: set('scale'), worn };`);
    check(r.R.join() === 'common,uncommon,rare,epic,legendary,mythic', `the rarities run コモン to ミシック (${r.R.join(' ')})`);
    check(r.plate.join('/') === '32/42/53/66/81/97', `plate sets: 32/42/53/66/81/97 (${r.plate.join('/')})`);
    check(r.scale.join('/') === '21/27/34/42/51/60', `scale sets: 21/27/34/42/51/60 (${r.scale.join('/')})`);
    check(r.worn === 97, `a full ミシック plate set worn: defence 97 (${r.worn})`);

    // ---- 鎧 and HP強化 stack 3 times; the other stat boons still 5; a save holding 5 keeps them
    r = await J(p, `const B = G.BUFF_BY_ID, P = G.player, ids = ['s_armor_1', 's_armor_2', 's_armor_3', 's_maxHp_1', 's_maxHp_2', 's_maxHp_3'];
      const max = ids.map((id) => B[id].max), other = ['s_dmg_1', 's_critChance_3', 's_cdr_2'].map((id) => B[id].max);
      T.bare(); const hp0 = P.stats.maxHp, ar0 = P.stats.armor; for (const id of ids) P.buffs.set(id, 3); P.recalc();
      let offered = 0; for (let i = 0; i < 300; i++) for (const b of G.game.rollBuffs(4, i % 2 === 0)) if (ids.includes(b.id)) offered++;
      const at3 = { armor: +(P.stats.armor - ar0).toFixed(4), hp: P.stats.maxHp - hp0 };
      T.bare(); P.buffs.set('s_armor_3', 5); P.buffs.set('s_maxHp_3', 5); P.recalc(); const old = { armor: +(P.stats.armor - ar0).toFixed(4), hp: P.stats.maxHp - hp0, n: P.buffs.get('s_armor_3') };
      T.bare(); return { max, other, offered, at3, old };`);
    check(r.max.every((m) => m === 3) && r.other.every((m) => m === 5), `鎧 I-III and HP強化 I-III stack at most 3 times (${r.max.join(' ')}), the rest 5 (${r.other.join(' ')})`);
    check(r.offered === 0, `with 3 of each held, 300 boon draws never offer them again (${r.offered})`);
    check(Math.abs(r.at3.armor - 0.375) < 1e-6 && r.at3.hp === 150, `3 of each: damage cut +37.5% (${r.at3.armor}), max HP +150 (${r.at3.hp})`);
    check(r.old.n === 5 && Math.abs(r.old.armor - 0.3) < 1e-6 && r.old.hp === 125, `a save holding 5 鎧 III / 5 HP強化 III keeps all 5 (${JSON.stringify(r.old)})`);

    // ---- 鎧 I reads 2.5% on its card and on the status screen; the effect is 2.5%
    r = await J(p, `const P = G.player, b = G.BUFF_BY_ID.s_armor_1; T.bare(); const eff0 = P.stats.armor; P.buffs.set('s_armor_1', 1); P.recalc();
      const tab = document.createElement('div'); tab.innerHTML = G.StatusUI.tabHTML('stat');
      const row = [...tab.querySelectorAll('.sg')].map((e) => e.textContent).find((t) => /被ダメージ軽減/.test(t)) || '';
      const card = G.U.descHTML(b.desc).replace(/<[^>]+>/g, ''); const eff = P.stats.armor; T.bare();
      return { desc: b.desc, card, row, eff, eff0, d2: G.BUFF_BY_ID.s_armor_2.desc, d3: G.BUFF_BY_ID.s_armor_3.desc };`);
    check(r.desc === '被ダメージ-2.5%。' && /2\.5%/.test(r.card) && r.d2 === '被ダメージ-4%。' && r.d3 === '被ダメージ-6%。', `鎧 I/II/III: ${r.desc} ${r.d2} ${r.d3} (card: ${r.card})`);
    check(Math.abs(r.eff - r.eff0 - 0.025) < 1e-9 && /2\.5%/.test(r.row), `鎧 I worn: the damage cut is 0.025 and the status screen says so (${r.row.trim()})`);

    // ---- 不屈の城塞: 48% at Lv1, 66% at Lv15 (the status screen's numbers are the cast's)
    r = await J(p, `const A = G.abilities, def = G.SKILL_BY_ID.ult_bastion, sk = (lv) => ({ id: 'ult_bastion', def, lv, cd: 0 });
      const at = (lv) => A.effStats(sk(lv), { armor: 0.48 }).armor * 100, info = (lv) => A.effInfo(sk(lv))[0];
      return { l1: at(0), l15: at(A.MAXLV), i1: info(0), i15: info(A.MAXLV), max: A.MAXLV };`);
    check(Math.abs(r.l1 - 48) <= 1 && Math.abs(r.l15 - 66) <= 1, `不屈の城塞: ${r.l1.toFixed(1)}% at Lv1, ${r.l15.toFixed(1)}% at Lv15`);
    check(r.i1[1] === 48 && Math.abs(r.i1[2] - r.l1) < 1e-6 && Math.abs(r.i15[2] - r.l15) < 1e-6, `its status rows: base ${r.i1[1]}%, now ${r.i1[2].toFixed(1)}% / ${r.i15[2].toFixed(1)}%`);

    // ---- 不死身: once in 30 s
    r = await J(p, `const P = G.player, GM = G.game, C = G.combat; T.bare(); const hp0 = P.stats.maxHp; P.buffs.set('d_undying', 1); P.recalc(); GM.dev.god = false;
      const ol = P.onLethal, safe = G.Arrival && G.Arrival.safe; let died = 0; P.onLethal = function () { died++; this.hp = this.stats.maxHp; };
      if (G.Arrival) G.Arrival.safe = () => false; // (the lift chamber hurts nobody: let the blow land)
      const st0 = GM.state; GM.state = 'playing'; // (a page without focus pauses itself; blows land only in play)
      const hit = (since) => { P.hp = P.stats.maxHp; P.invulnT = 0; P.lastGuardT = GM.time - since; const d0 = died; const got = C.damagePlayer(1e6, { src: 'melee' }); T.last = [got, died - d0, P.hp, GM.state]; return died === d0 && P.hp === 1; };
      try { return { s31: hit(31), d31: T.last, s29: hit(29), s10: hit(10), desc: G.BUFF_BY_ID.d_undying.desc, grit: G.BUFF_BY_ID.d_grit.desc, hp: P.stats.maxHp - hp0 }; }
      finally { P.onLethal = ol; GM.state = st0; if (G.Arrival) G.Arrival.safe = safe; GM.dev.god = true; T.bare(); }`);
    check(r.s31 && !r.s29 && !r.s10, `不死身 holds 31 s after the last time, not 29 s or 10 s (${r.s31} ${r.s29} ${r.s10}; the first blow: dealt, lethal calls, HP, state ${JSON.stringify(r.d31)})`);
    check(/30秒に1回/.test(r.desc) && /最大HP\+40/.test(r.desc) && /45秒に1回/.test(r.grit) && r.hp === 40, `the cards: ${r.desc} / ${r.grit}`);

    // ---- 不屈 (the boon): once, not back with the next area, back with a guardian's fall
    r = await J(p, `const P = G.player, GM = G.game; T.bare(); P.buffs.set('d_secondwind', 1); P.recalc();
      const life = () => { P.hp = 0; P.dead = false; P.onLethal(); const up = !P.dead; P.dead = false; P.hp = P.stats.maxHp; return up; };
      const a = life(), b = life(); G.buffs.emit('onAreaStart', {}); const c = life();
      GM.areaCleared = false; GM.clearArea({ boss: true }); const used = P.buffState.d_secondwind && P.buffState.d_secondwind.used; const d = life(), e = life();
      return { a, b, c, used, d, e, desc: G.BUFF_BY_ID.d_secondwind.desc };`);
    check(r.a && !r.b && !r.c, `不屈 saves once, not a second time in the area, nor after the next area starts (${r.a} ${r.b} ${r.c})`);
    check(!r.used && r.d && !r.e, `a guardian's fall gives it back, once (${r.d} ${r.e})`);
    check(/守護者を倒すと/.test(r.desc), `its card: ${r.desc}`);
    await p.eval("(() => { G.player.dead = false; G.player.hp = G.player.stats.maxHp; G.ui.clearScreen && G.ui.clearScreen(); return 1; })()");

    // ---- a guardian's blows: BS.fair leaves the damage as the spec writes it
    r = await J(p, `const BS = G.bosses, out = [], big = [], breath = [];
      for (const id in BS.SPECS) for (const a of BS.SPECS[id].attacks || []) { const f = BS.fair(Object.assign({ t: 0, step: 0 }, a), null); if (f.dmg !== a.dmg) out.push(id + ':' + a.k + ' ' + a.dmg + '->' + f.dmg); if (a.dmg > 40) big.push(id + ':' + a.k + ' ' + a.dmg); if (a.k === 'breath') breath.push(a.dmg); }
      const t = [46, 44, 42, 11].map((d) => BS.fair({ k: 'leap', dmg: d, t: 0 }, null).dmg), tb = BS.fair({ k: 'breath', dmg: 12, t: 0 }, null).dmg;
      return { out, big, breath, t, tb };`);
    check(!r.out.length, `no guardian's attack has its damage changed on the way (${r.out.slice(0, 4).join(' ')})`);
    check(r.t.join() === '46,44,42,11' && r.tb === 12, `no halving past 40, no cap on a breath (${r.t.join(' ')} / ${r.tb})`);
    check(r.big.length === 7 && r.big.every((s) => / (41|42|43)$/.test(s)), `the 7 heavy blows carry the numbers they used to end at: ${r.big.join(', ')}`);
    check(r.breath.length && r.breath.every((d) => typeof d === 'number' && d <= 10), `every breath has its own number, at most 10 (${r.breath.join(' ')})`);

    await sleep(300);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nDEFNERF TEST FAILED (${fails.length})` : '\nDEFNERF TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
