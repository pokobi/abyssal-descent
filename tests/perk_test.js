'use strict';
// 秘伝 (js/classes.js, js/tome.js): after each guardian (its boon first) a 秘伝の書 falls; picked up, it offers the class's pair of perks
// (一の巻, then 二の巻; easy: two scrolls at the first; none at the last guardian); the choice is saved with the run and a perk still owed is offered later. Every one of the
// 28 perks does what its card says (the 擲弾兵's four: tests/grenadier_test.js), the class's start effects changed (sniper: the gauge, every shot through one, a head gives the gauge back; heavy: knocked about again), and the
// pictures (飛燕's crescent, 一閃's beam, 追加砲撃's shells, 早替え's draw) run without errors.
//   node tests/perk_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9891;

const PAGE = `
window.T = {
  // a dummy foe dz m ahead (dx to the side) that never moves, its body and hit spheres where it stands
  mk(dz, dx, hp) {
    const P = G.player, f = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), side = new THREE.Vector3(-f.z, 0, f.x);
    const pos = P.pos.clone().addScaledVector(f, dz).addScaledVector(side, dx || 0);
    const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, pos, { noSplit: true });
    e.maxHp = e.hp = hp || 1e6; e.shield = e.maxShield = 0; e.update = () => {}; e.state = 'chase';
    e.model.group.position.copy(e.pos); e.updateHits(); e.hasLOS = true;
    return e;
  },
  clean() { for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0; G.combat.clear(); },
  as(cls, perks) { const P = G.player; const GM = G.game; GM.areaCleared = false; GM.clearSweep = false; GM.rewardPending = null; G.Classes._offering = false; P.cls = cls; P.resetRun(); P.perks = (perks || []).slice(); P._cs = null; P.recalc(); P.hp = P.stats.maxHp; P.os = 0; P.invulnT = 0; P.stats.critChance = 0; G.game.state = 'playing'; G.game.dev = { speed: 1 }; return P; },
  step(sec) { const n = Math.max(1, Math.round(sec / 0.02)); G.game.step(0.02, n); },
};
1;`;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.debug = true; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1"); // (debug: no pause when the page gets no pointer lock - a test cannot click)
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await p.eval(PAGE);
    await p.eval("T.clean(); G.game.objective = null; 1");

    // ---------------- the data
    const d = await J(p, `const C = G.Classes; const out = { ok: true, bad: [] };
      for (const c of C.LIST) { const pr = C.PERKS[c.id]; if (!pr || pr.length !== 2 || pr.some((x) => x.length !== 2)) { out.ok = false; out.bad.push(c.id); continue; }
        for (const pk of pr.flat()) { if (!pk.name || !pk.desc || !pk.icon || C.PERK[pk.id] !== pk || pk.cls !== c.id) { out.ok = false; out.bad.push(pk.id); } if (/受付|合図|作りのメモ|【提案】/.test(pk.desc)) { out.ok = false; out.bad.push(pk.id + ' (rule words)'); } } }
      out.n = Object.keys(C.PERK).length; out.cols = C.LIST.map((c) => c.col).join(' '); return out;`);
    check(d.ok && d.n === 40, `ten classes, two scrolls of two perks each (${d.n}), the card text only what the player needs ${d.bad.join(',')}`);
    check(d.cols === '#9ab070 #ff6a50 #5aa8ff #ffb040 #c08a5a #b07aff #d9d05a #f0dc9a #34c07c #3fcfe0', 'the class colours: sniper blue, blade orange, heavy brown, mage purple, grenadier yellow, priest pale gold, engineer copper, paratrooper teal (' + d.cols + ')');

    // ---------------- the order after a guardian (normal): the boon, then 秘伝の書 falls (picked up: 一の巻); the next guardian: 二の巻; the last guardian: nothing
    const guardian = async (area) => {
      await p.eval(`(() => { const GM = G.game; G.ui.clearScreen(); GM.state = 'playing'; GM.rewardPending = null; G.Classes._offering = false; GM.area = ${area}; GM.stage = 'boss'; GM.areaCleared = false; GM._bossAt = G.player.pos.clone().add(new THREE.Vector3(0, 0, -4)); GM.clearArea({ boss: true }); })(); 1`);
    };
    const waitFor = async (sel, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { if (await p.eval(`!!document.querySelector('${sel}')`)) return true; await sleep(150); } return false; };
    const waitJs = async (js, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { if (await p.eval(js)) return true; await sleep(150); } return false; };
    // (the scrolls lying here, landed; one picked up as the interact key would)
    const tomes = 'G.Tome.list.filter((t) => t.landed && !t.gone).length';
    // (a card taken, the game asks for the pointer back (GM.resume: 'resuming' until the player's click locks it); a test has no click: given back here)
    // (first the card screen gone and its own hand-back done: the boon's and the perk's take effect a moment after the click)
    const back = async (pg) => {
      for (let i = 0; i < 40; i++) { if (await pg.eval("!document.querySelector('#screens :is(.bs-cards, [data-sig=pick-boon]), #screens :is(.pk-card, .nu-pk)') && G.game.state !== 'buff'")) break; await sleep(100); }
      await sleep(500);
      return pg.eval("(() => { const GM = G.game; if (GM.state === 'resuming') { G.ui.clearScreen(); GM.state = 'playing'; } return 1; })()");
    };
    const pickTome = async () => {
      await back(p);
      await waitJs(`${tomes} > 0 && G.game.state === 'playing'`, 6000);
      const t0 = Date.now(); const ok = await p.eval('(() => { const t = G.Tome.list.find((q) => q.landed && !q.gone); return !!t && G.Tome.pick(t); })()');
      const up = await waitFor(':is(.pk-card, .nu-pk)', 4000); return { ok, up, ms: Date.now() - t0 };
    };
    await p.eval("T.as('assault'); G.Run.set('normal'); 1");
    await guardian(7);
    const b0 = await waitFor(':is(.bs-cards .card, [data-sig=pick-boon] .nu-card)', 4000);
    const s0 = await J(p, "return { pk: !!document.querySelector(':is(.pk-card, .nu-pk)'), boon: (document.querySelector(':is(.bs-title, [data-sig=pick-boon] .nu-ttl)') || { textContent: '' }).textContent };");
    check(b0 && !s0.pk && /ROYAL BOON|強大な加護/.test(s0.boon), `1st guardian: the boon comes first, alone (${s0.boon}), no 秘伝 screen with it`);
    await p.eval('G.ui._buffApi.pick(0); 1'); await sleep(600); await back(p);
    const fell = await waitJs(`${tomes} === 1`, 5000);
    check(fell && !(await p.eval("!!document.querySelector(':is(.pk-card, .nu-pk)')")), `...and 秘伝の書 falls where the guardian fell: one in normal (${await p.eval(tomes)}) ${await p.eval("JSON.stringify({ st: G.game.state, n: G.Tome.list.length, rp: !!G.game.rewardPending, due: G.Classes.perkDue(), t: G.game.time })")}`);
    const k1 = await pickTome();
    const s1 = await J(p, "const t = document.querySelector(':is(.pk-title, .np-perk .nu-ttl)'); return { t: t && t.textContent, n: document.querySelectorAll(':is(.pk-card, .nu-pk)').length, txt: document.querySelector(':is(.pk-wrap, .np-perk)').textContent, tome: document.querySelector(':is(.pk-wrap, .np-perk)').classList.contains('tome'), st: G.game.state };");
    check(k1.ok && k1.up && /一の巻/.test(s1.t) && s1.n === 2 && s1.tome && /全速/.test(s1.txt) && /血の昂り/.test(s1.txt) && /滑り込み/.test(s1.txt) && s1.st === 'buff', `picked up: 秘伝 一の巻 on the open scroll with the two cards, the next scroll below (${s1.t}, ${s1.n} cards, ${k1.ms} ms)`);
    await p.eval("G.ui._buffApi.pick(1); 1"); await sleep(700);
    const r1 = await J(p, "return { perks: G.player.perks, pk: !!document.querySelector(':is(.pk-card, .nu-pk)'), st: G.game.state, left: G.Tome.list.length, boon: !!document.querySelector(':is(.bs-cards, [data-sig=pick-boon])') };");
    check(r1.perks.join() === 'assault_1b' && !r1.pk && !r1.boon && r1.st !== 'buff' && r1.left === 0, `key 2 takes the second card (${r1.perks}); the scroll is used up, back to the game (${r1.st})`);
    await guardian(14);
    await waitFor(':is(.bs-cards .card, [data-sig=pick-boon] .nu-card)', 4000); await p.eval('G.ui._buffApi && G.ui._buffApi.pick(0); 1'); await sleep(600); await back(p);
    await pickTome();
    const s2 = await J(p, "return { t: document.querySelector(':is(.pk-title, .np-perk .nu-ttl)').textContent, txt: document.querySelector(':is(.pk-wrap, .np-perk)').textContent };");
    check(/二の巻/.test(s2.t) && /滑り込み/.test(s2.txt) && /畳みかけ/.test(s2.txt) && /会得した秘伝.*血の昂り/.test(s2.txt), '2nd guardian: 二の巻, with what was taken before');
    await p.eval("document.querySelectorAll(':is(.pk-card, .nu-pk)')[0].click(); document.querySelectorAll(':is(.pk-card, .nu-pk)')[0].click(); 1"); await sleep(700); await back(p);
    check(await p.eval("G.player.perks.join() === 'assault_1b,assault_2a' && G.Classes.perkDue() === 0"), 'a click takes a card: 血の昂り and 滑り込み now');
    await guardian(21);
    await sleep(3500);
    check(await p.eval("!document.querySelector(':is(.pk-card, .nu-pk)') && G.Classes.perkDue() === 0 && G.Tome.list.length === 0"), 'the last guardian (the run ends): no 秘伝, no scroll');
    // easy: two scrolls fall at the first guardian; each picked up on its own (一の巻, then 二の巻)
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; T.as('mage'); G.Run.set('easy'); 1");
    await guardian(7);
    await waitFor(':is(.bs-cards .card, [data-sig=pick-boon] .nu-card)', 4000); await p.eval('G.ui._buffApi && G.ui._buffApi.pick(0); 1'); await sleep(600); await back(p);
    const two = await waitJs(`${tomes} === 2`, 6000);
    await pickTome();
    const e1 = await p.eval("document.querySelector(':is(.pk-title, .np-perk .nu-ttl)').textContent");
    await p.eval("G.ui._buffApi.pick(0); 1"); await sleep(700);
    const e1n = await J(p, "return { pk: !!document.querySelector(':is(.pk-card, .nu-pk)'), left: G.Tome.list.length };");
    await sleep(500);
    await pickTome();
    const e2 = await p.eval("document.querySelector(':is(.pk-title, .np-perk .nu-ttl)') ? document.querySelector(':is(.pk-title, .np-perk .nu-ttl)').textContent : ''");
    await p.eval('G.ui._buffApi.pick(1); 1'); await sleep(700); await back(p);
    const ep = await p.eval('G.player.perks.join()'), eLeft = await p.eval('G.Tome.list.length');
    check(two && /一の巻/.test(e1) && !e1n.pk && e1n.left === 1 && /二の巻/.test(e2) && ep === 'mage_1a,mage_2b' && eLeft === 0, `easy: two scrolls at the first guardian, each picked up on its own: 一の巻, then 二の巻 (its second taken) (${ep})`);
    await p.eval("G.Run.set('normal'); G.ui.clearScreen(); G.game.state = 'playing'; 1");
    // kept with the run; a perk still owed: its scroll appears once the area is quiet
    check(await p.eval("(() => { const P = T.as('heavy', ['heavy_1b']); const snap = G.game.playerSnap(); P.perks = []; G.game.applyPlayerSnap(snap); return snap.perks.join() === 'heavy_1b' && G.player.perks.join() === 'heavy_1b' && G.Classes.has('heavy_1b'); })()"), 'the perks are saved with the run and come back');
    await p.eval("(() => { const GM = G.game; T.as('blade'); GM.area = 10; GM.stage = 'combat'; GM.areaCleared = true; GM.rewardPending = null; G.Classes._offering = false; G.Classes._dueT = 0; GM.run.tomeAt = null; })(); 1");
    await p.eval('T.step(0.1); 1');
    const owed = await waitJs(`${tomes} === 1`, 4000);
    await pickTome();
    check(owed && /一の巻/.test(await p.eval("document.querySelector(':is(.pk-title, .np-perk .nu-ttl)') ? document.querySelector(':is(.pk-title, .np-perk .nu-ttl)').textContent : ''")), 'joined later (area 10, nothing chosen): a scroll appears once the area is clear, and gives 一の巻');
    await p.eval("G.ui._buffApi.pick(0); 1"); await sleep(700);
    check(await p.eval("G.player.perks.join() === 'blade_1a' && !document.querySelector(':is(.pk-card, .nu-pk)') && G.game.state !== 'buff'"), '...taken, and back to the game');

    // ---------------- the screens: the class screen shows the four, the status sheet the chosen one
    check(await p.eval("(() => { const c = G.Classes.BY.sniper, h = G.Classes.detailHTML(c); return ['鷹の目', '一発入魂', '急所撃ち', '一閃'].every((n) => h.includes(n)) && /秘伝/.test(h) && !/Lv3/.test(h) && /\\+40%/.test(h); })()"), 'class screen: the start effect (+40%) and the four perks, no Lv');
    check(await p.eval("(() => { const c = G.Classes.BY.heavy, h = G.Classes.perksHTML(c, ['heavy_1a']); const d = document.createElement('div'); d.innerHTML = h; return d.querySelectorAll('.cls-pk-c.on').length === 1 && d.querySelectorAll('.cls-pk-c.off').length === 1 && /次の守護者で選ぶ/.test(d.textContent); })()"), 'status sheet: the perk taken, the other one dimmed, the next scroll still to come');

    // every perk's icon on the page is its drawing, with nothing of the badge's look on it (2026-12-12: a bare "i" rule for the 会得 badge gave the
    // icons - <i class="gx"> - its round class-coloured back; an emoji with no drawing stayed an emoji)
    await p.eval("(() => { const d = document.createElement('div'); d.id = 't-pk-ic'; d.className = 'cls-wrap'; d.innerHTML = G.Classes.LIST.map((c) => G.Classes.perksHTML(c, [])).join(''); document.body.appendChild(d); return 1; })()");
    await p.frames(8); await sleep(300);
    const icBad = JSON.parse(await p.eval("JSON.stringify((() => { const bad = [], d = document.getElementById('t-pk-ic'); for (const el of d.querySelectorAll('.cls-pk-ic')) { const g = el.querySelector('.gx'), nm = el.parentNode.querySelector('b').textContent; if (!g || !g.firstElementChild) { bad.push(nm + ': no drawing'); continue; } const cs = getComputedStyle(g); if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(cs.paddingLeft) > 0 || parseFloat(cs.borderTopLeftRadius) > 0) bad.push(nm + ': ' + cs.backgroundColor + ' pad ' + cs.paddingLeft + ' r ' + cs.borderTopLeftRadius); } const n = d.querySelectorAll('.cls-pk-ic').length; d.remove(); return { n, bad }; })())"));
    check(icBad.n >= 28 && !icBad.bad.length, `every perk's icon is a drawing with no back, padding or rounding of its own (${icBad.n} icons) ${icBad.bad.slice(0, 6).join(' | ')}`);

    // ---------------- 兵士
    const so = await J(p, `const C = G.Classes; let P = T.as('soldier'); const ch0 = P.stats.buffChoices, rr0 = C.freeRerolls();
      P = T.as('soldier', ['soldier_1a']); const ch1 = P.stats.buffChoices; P = T.as('soldier', ['soldier_1b', 'soldier_2a', 'soldier_2b']); const rr1 = C.freeRerolls();
      const ids = ['h_synergy', 'x_master', 'rx_echo'], curse = Object.values(G.BUFF_BY_ID).find((b) => b.cat === 'curse');
      P = T.as('soldier'); for (const id of ids) P.buffs.set(id, 2); if (curse) P.buffs.set(curse.id, 1); P.recalc(); const d0 = P.stats.dmg;
      P.perks = ['soldier_1b']; P.recalc(); const d1 = P.stats.dmg;
      const R = { common: 0.01, uncommon: 0.01, rare: 0.015, epic: 0.03, legendary: 0.05, mythic: 0.1 }, want = ids.map((id) => R[G.BUFF_BY_ID[id].rarity] * 2).reduce((a, b) => a + b, 0);
      const r = (x) => Math.round(x * 10000) / 10000;
      return { ch: [ch0, ch1], rr: [rr0, rr1], dd: r(d1 - d0), want: r(want), curse: !!curse, rar: ids.map((id) => G.BUFF_BY_ID[id].rarity), rw: typeof C.rarW };`);
    check(so.ch[1] === so.ch[0] + 1 && so.rr[0] === 1 && so.rr[1] === 1 && so.rw === 'undefined', `兵士 選り取り: one more card (${so.ch}); one free reroll (目利き) whatever is held (${so.rr}); nothing makes rare boons likelier now`);
    check(so.dd === so.want && so.dd > 0 && so.curse, `兵士 歴戦: +${so.dd} damage for the boons held (two each of ${so.rar}: ${so.want}; the curse not counted)`);
    // 追加砲撃: a kill brings a shell down on the foe nearest the fallen one (10 m at most), 25% of a 支援砲撃 shell, 3 m; a kill by a shell
    // brings the next; nothing near: nothing. Its damage from the ultimate's own sum (its level while it is the ultimate held)
    const mo = await J(p, `const C = G.Classes, A = G.abilities; let P = T.as('soldier', ['soldier_2a']); P.pitch = 0; G.game.step(0.02, 2);
      const u = P.skills[0], md0 = C.mortarDmg(); u.lv = 2; const md2 = C.mortarDmg(); u.lv = 0; const ult = u.id;
      P.skills[0] = A.makeSlot('ult_bastion'); const mdB = C.mortarDmg(); P.skills[0] = u;
      let ins = 0, hits = 0; const i0 = C.mortarIn, h0 = C.mortarHit; C.mortarIn = function () { ins++; return i0.apply(this, arguments); }; C.mortarHit = function () { hits++; return h0.apply(this, arguments); };
      const st = P.stats, want = md0 * (1 + st.dmg + st.explosionDmg + (st.ultDmg || 0));
      try {
        // one foe falls; its neighbour 4 m off takes the shell, one 9 m further on does not
        const v = T.mk(6, 0, 1), a = T.mk(6, 4), far = T.mk(6, 13); G.combat.damageEnemy(v, 50, { src: 'bullet' });
        const q0 = C.shells.length; T.step(0.3); const early = [a.maxHp - a.hp, ins]; T.step(0.1); early.push(ins, a.maxHp - a.hp); T.step(0.8);
        const one = { a: Math.round(a.maxHp - a.hp), far: Math.round(far.maxHp - far.hp), q0, early, ins, hits };
        T.clean(); ins = hits = 0;
        // a chain: each foe 6 m from the last, the first two fall to a shell (1 HP), the last is only hurt
        const c0 = T.mk(5, 0, 1), c1 = T.mk(5, 6, 1), c2 = T.mk(5, 12, 1), c3 = T.mk(5, 18);
        G.combat.damageEnemy(c0, 50, { src: 'bullet' });
        const t0 = G.game.time; let tDead1 = 0, tDead2 = 0, tHit3 = 0;
        for (let i = 0; i < 200 && !tHit3; i++) { T.step(0.02); const t = G.game.time - t0; if (!tDead1 && !c1.alive) tDead1 = t; if (!tDead2 && !c2.alive) tDead2 = t; if (c3.hp < c3.maxHp) tHit3 = t; }
        const chain = { d1: !c1.alive, d2: !c2.alive, h3: Math.round(c3.maxHp - c3.hp), t: [tDead1, tDead2, tHit3].map((x) => Math.round(x * 100) / 100), ins, hits };
        T.clean(); ins = hits = 0;
        // alone: nothing to fall on; and a foe swept away by a clear calls nothing
        const lone = T.mk(6, 0, 1), away = T.mk(6, 11); G.combat.damageEnemy(lone, 50, { src: 'bullet' }); const nq = C.shells.length; T.step(1.2);
        const cl = T.mk(6, 3, 1); G.combat.killEnemy(cl, { src: 'clear', proc: true }, 0); const cq = C.shells.length;
        const alone = { nq, ins, away: Math.round(away.maxHp - away.hp), cq };
        T.clean();
        P = T.as('soldier'); const nv = T.mk(6, 0, 1), nb = T.mk(6, 3); G.combat.damageEnemy(nv, 50, { src: 'bullet' }); const none = C.shells.length; T.step(1.2); const noneHurt = nb.maxHp - nb.hp; T.clean();
        return { ult, md: [md0, md2, mdB].map((x) => Math.round(x * 100) / 100), want: Math.round(want), one, chain, alone, none: [none, noneHurt] };
      } finally { C.mortarIn = i0; C.mortarHit = h0; }`);
    check(mo.ult === 'ult_barrage' && mo.md[0] === 65 && mo.md[1] === Math.round(65 * 1.5625 * 100) / 100 && mo.md[2] === 65, `兵士 追加砲撃: a shell is 25% of a 支援砲撃 shell (${mo.md[0]}), grows with the ultimate's level (Lv3: ${mo.md[1]}), its bare numbers with another ultimate held (${mo.md[2]})`);
    check(mo.one.q0 === 1 && mo.one.early.join() === '0,0,1,0' && mo.one.ins === 1 && mo.one.hits === 1 && mo.one.a >= mo.want * 0.5 && mo.one.a <= mo.want * 1.25 && mo.one.far === 0, `兵士 追加砲撃: a kill calls one shell, marked 0.35 s on, landing 1 s on (${mo.one.early}); the nearest foe 4 m off takes ${mo.one.a} (at most ${mo.want}), the one 13 m off nothing (${mo.one.far})`);
    check(mo.chain.d1 && mo.chain.d2 && mo.chain.h3 > 0 && mo.chain.hits === 3 && mo.chain.t[0] > 0.9 && mo.chain.t[1] - mo.chain.t[0] > 0.9 && mo.chain.t[2] - mo.chain.t[1] > 0.9, `兵士 追加砲撃: a kill by a shell brings the next - three links, one a second (${mo.chain.t} s), the last foe hurt ${mo.chain.h3}`);
    check(mo.alone.nq === 0 && mo.alone.ins === 0 && mo.alone.away === 0 && mo.alone.cq === 0 && mo.none.join() === '0,0', `兵士 追加砲撃: no foe within 10 m - no shell (${mo.alone.nq}; the one 11 m off untouched); a clear's sweep calls none (${mo.alone.cq}); without the perk none (${mo.none})`);
    // 早替え: a change of weapon gives 3 s of +20% damage (the melee weapon too) and +15% fire rate; the gun put away is full 1.5 s on (a
    // reload under way or not), not if it was taken up again first; nothing without it. Its draw in the hands, the HUD's chip, the slot lit
    const qs = await J(p, `const C = G.Classes, W = G.weapons; let P = T.as('soldier', ['soldier_2b']); P.weapons.push(W.make('p_viper')); W.order(); P.wIdx = 0; P.meleeMode = false; W.equip(true); G.game.step(0.02, 2);
      const r = (x) => Math.round(x * 1000) / 1000;
      const w0 = P.weapons[0], w1 = P.weapons[1], s1 = W.stats(w1).rpm, d0 = C.dmgAdd(P, 5, 'bullet');
      w0.mag = 1; W.switchTo(1); const draw = [W.qsDraw, W.flinging()];
      const on = [r(C.qsLeft()), r(C.dmgAdd(P, 5, 'bullet') - d0), r(C.fireAdd()), r(W.stats(w1).rpm / s1)];
      G.ui.clsHud(); const chip = (document.getElementById('cls-ind') || {}).textContent || '';
      T.step(0.2); const mid = [W.flinging()];
      T.step(1.1); mid.push(W.qsDraw); const m13 = w0.mag; T.step(0.3); const m16 = w0.mag; const lit = !!document.querySelector('#weapon-slots .wslot.qsfill');
      T.step(1.5); const off = [r(C.qsLeft()), r(C.dmgAdd(P, 5, 'bullet') - d0), r(C.fireAdd())];
      // a reload under way when it is put away for the melee weapon: full all the same; the melee weapon's blows +20%
      w1.mag = 0; W.startReload(w1, W.stats(w1)); const rl = w1.reloading; W.setMelee(); const mel = [P.meleeMode, r(C.dmgAdd(P, 2, 'melee')), r(C.qsLeft())];
      T.step(1.6); const fill2 = [w1.mag === W.stats(w1).mag, w1.reloading];
      // taken up again before the 1.5 s: not filled
      W.switchTo(0); T.step(0.4); w0.mag = 1; W.switchTo(1); T.step(0.4); W.switchTo(0); T.step(1.4); const back = w0.mag;
      // without it: nothing
      P = T.as('soldier'); P.weapons.push(W.make('p_viper')); W.order(); P.wIdx = 0; P.meleeMode = false; W.equip(true); const b0 = P.weapons[0]; b0.mag = 1; const e0 = C.dmgAdd(P, 5, 'bullet'); W.switchTo(1); const no = [r(C.qsLeft()), r(C.dmgAdd(P, 5, 'bullet') - e0), W.qsDraw]; T.step(1.7); no.push(b0.mag);
      return { draw, mid, on, chip, m: [m13, m16, W.stats(w0).mag], lit, off, rl, mel, fill2, back, no };`);
    check(qs.on.join() === '3,0.2,0.15,1.15' && /早替え/.test(qs.chip), `兵士 早替え: a change of gun gives 3 s, +20% damage, +15% fire rate (${qs.on}), shown on the HUD ("${qs.chip}")`);
    check(qs.m[0] === 1 && qs.m[1] === qs.m[2] && qs.lit && qs.off.join() === '0,0,0', `兵士 早替え: the gun put away is full 1.5 s on (1.3 s: ${qs.m[0]}, 1.6 s: ${qs.m[1]}/${qs.m[2]}), its slot lit; all over after 3 s (${qs.off})`);
    check(qs.rl && qs.mel[0] && qs.mel[1] === 0.2 && qs.mel[2] > 2.9 && qs.fill2.join() === 'true,false' && qs.back === 1, `兵士 早替え: to the melee weapon counts (+${qs.mel[1]} on its blows), a reload cut short by it is full 1.5 s on (${qs.fill2}); a gun taken up again first is not filled (${qs.back})`);
    check(qs.draw[0] === true && qs.draw[1] >= 1 && qs.mid.join() === '0,false' && qs.no.join() === '0,0,false,1', `兵士 早替え: its own draw, the last gun thrown aside (${qs.draw}; done 0.2 s on: ${qs.mid}); nothing of it without the perk (${qs.no})`);

    // ---------------- 突撃兵
    const as = await J(p, `const C = G.Classes; let P = T.as('assault'); C.state().dash = 1; const a = [C.fireAdd(), C.reloadAdd(), C.spreadMul(0)]; P = T.as('assault', ['assault_1a']); C.state().dash = 1; const b = [C.fireAdd(), C.reloadAdd(), C.spreadMul(0)];
      P = T.as('assault', ['assault_2b']); const st = C.state(); st.dash = 0.98; const hi = [C.dmgAdd(P, 30)]; st.dash = 1; hi.push(C.dmgAdd(P, 30)); st.dash = 0.1; const ek = T.mk(5); ek.hp = 1; G.combat.damageEnemy(ek, 50, { src: 'bullet' }); const lo = [st.dash, C.dmgAdd(P, 30)]; T.clean();
      P = T.as('assault', ['assault_1b']); P.hp = 20; const m0 = C.moveAdd(); const e = T.mk(5); e.hp = 1; let beams = 0; const fb = G.fx.beam; G.fx.beam = function () { beams++; return fb.apply(this, arguments); }; try { G.combat.damageEnemy(e, 50, { src: 'bullet' }); } finally { G.fx.beam = fb; } const hp1 = P.hp, m1 = C.moveAdd();
      G.ui.clsHud(); const pop = document.querySelector('#hp-wrap .rush-pop'), ind = document.getElementById('cls-ind'); const fx = { pop: pop ? pop.textContent : '', flare: document.getElementById('hp-wrap').classList.contains('rush-heal'), veil: [!!document.querySelector('#rush-green.kick'), +((document.getElementById('rush-veil') || {}).style || {}).opacity || 0], lines: Math.round(C.rushLines() * 100) / 100, fov: P.fovKick, beams, chip: ind ? ind.textContent : '' };
      T.step(5.2); const m2 = C.moveAdd(); G.ui.clsHud(); fx.after = [Math.round(C.rushLines() * 100) / 100, ind ? ind.textContent : '', +document.getElementById('rush-veil').style.opacity]; T.clean();
      P = T.as('assault'); const sl0 = P.stats.slideBoost; P = T.as('assault', ['assault_2a']); const sl1 = P.stats.slideBoost;
      const r = (x) => Math.round(x * 1000) / 1000;
      return { a: a.map(r), b: b.map(r), hi: hi.map(r), lo: lo.map(r), heal: hp1 - 20, m: [m0, m1, m2].map(r), sl: r(sl1 - sl0), fx };`);
    check(as.a.join() === '0.25,0.3,0.6' && as.b.join() === '0.375,0.45,0.4', `突撃兵 全速: 全力疾走 full x1.5 (fire rate, reload, spread: ${as.b}; without: ${as.a})`);
    check(as.heal === 5 && as.m.join() === '0,0.25,0', `突撃兵 血の昂り: a kill heals 5 (${as.heal}) and +25% speed for 5 s (${as.m})`);
    check(/\+5\b/.test(as.fx.pop) && as.fx.flare && as.fx.veil[0] && as.fx.veil[1] >= 0.39 && as.fx.after[2] === 0 && as.fx.beams >= 1 && as.fx.fov >= 6 && as.fx.lines > 0.4 && /血の昂り/.test(as.fx.chip) && /移動\+25%/.test(as.fx.chip) && as.fx.after[0] === 0 && !/血の昂り/.test(as.fx.after[1]), `突撃兵 血の昂り shows: the life drawn in from the foe, "${as.fx.pop}" from the HP bar, the bar's flare, the view washed green, the red edge (${as.fx.veil[1]} -> ${as.fx.after[2]}), the view widened, speed lines, "${as.fx.chip}"; all gone 5 s on`);
    check(as.hi.join() === '0,0.35' && as.lo.join() === '1,0.35' && as.sl === 0.3, `突撃兵 畳みかけ: from 80% on the gauge +35% damage (${as.hi}), a kill fills it (${as.lo}); 滑り込み: slides +30% further (${as.sl})`);
    const tk = await J(p, `const C = G.Classes; const P = T.as('assault', ['assault_2a']); const w = P.weapon, full = G.weapons.stats(w).mag;
      w.mag = 1; C.onSlide(); const m1 = w.mag; w.mag = 1; C.onSlide(); const m2 = w.mag; T.step(4.1); C.onSlide(); const m3 = w.mag;
      P.sliding = true; const sp = C.spreadMul(0); P.sliding = false; const sp2 = C.spreadMul(0); T.clean(); return { m: [m1 === full, m2, m3 === full], sp, sp2 };`);
    check(tk.m.join() === 'true,1,true' && tk.sp === 0 && tk.sp2 === 1, `突撃兵 滑り込み: a slide begun reloads the gun (${tk.m}), once in 4 s; no spread in the slide (${tk.sp}, after: ${tk.sp2})`);
    // (what the slide loads is a reload done, to 仕切り直し and 撃ち始め: only as rounds come back)
    const tb = await J(p, `const C = G.Classes; const P = T.as('assault', ['assault_2a']); T.step(4.1); const w = P.weapon, full = G.weapons.stats(w).mag; for (const b of ['s_reloaddmg', 'h_firstb']) P.buffs.set(b, 1); P.recalc();
      const go = (mag) => { w.mag = mag; P.temps.delete('s_reloaddmg'); P.buffState.h_firstb = {}; C.onSlide(); return P.temps.has('s_reloaddmg') + ' ' + (P.buffState.h_firstb.k || 0); };
      const r = [go(full), go(1), go(1)]; for (const b of ['s_reloaddmg', 'h_firstb']) P.buffs.delete(b); P.temps.delete('s_reloaddmg'); P.recalc(); T.clean(); return r;`);
    check(tb.join() === 'false 0,true 5,false 0', `突撃兵 滑り込み: 仕切り直し and 撃ち始め come of it, not with the magazine full, nor again within 4 s (${tb})`);

    // ---------------- 狙撃手
    const sn = await J(p, `const C = G.Classes, W = G.weapons; let P = T.as('sniper'); const st = () => C.state(); const w = P.weapons[0]; const s = W.stats(w);
      W.adsT = 1; st().focus = 1; const a = C.shot(s); st().focus = 0.5; const h = C.shot(s); st().focus = 0; const z = C.shot(s);
      W.adsT = 0; st().focus = 1; const hip = C.shot(s); W.adsT = 1;
      const e1 = T.mk(6); st().focus = 0; C.focusHit(e1, { head: false }, z); const fb = st().focus; C.focusHit(e1, { head: true }, z); const f1 = st().focus; e1.alive = false; C.focusHit(e1, { head: true }, z); const f2 = st().focus; T.clean();
      const far0 = C.dmgAdd(P, 30, 'bullet');
      P = T.as('sniper', ['sniper_1a']); const far = [0, 15, 30, 60].map((d) => Math.round(C.dmgAdd(P, d, 'bullet') * 100) / 100).concat(Math.round(C.dmgAdd(P, 30, 'melee') * 100) / 100); T.clean();
      P = T.as('sniper', ['sniper_1b']); const w2 = P.weapons[0]; P.meleeMode = false; W.equip(true); G.game.state = 'playing'; st().focus = 0; for (let i = 0; i < 16; i++) { W.adsT = 1; C.tick(0.05); } const fill = Math.round(st().focus * 100) / 100;
      w2.mag = 1; st().focus = 1; W.adsT = 1; let q = C.shot(W.stats(w2)); const e2 = T.mk(6); C.focusHit(e2, { head: true }, q); const m1 = w2.mag; e2.alive = false; C.focusHit(e2, { head: true }, q); const m2 = w2.mag; C.focusHit(e2, { head: true }, q); const m3 = w2.mag;
      st().focus = 0.5; q = C.shot(W.stats(w2)); const e3 = T.mk(6); C.focusHit(e3, { head: true }, q); const m4 = w2.mag; T.clean();
      P = T.as('sniper', ['sniper_2a']); st().focus = 1; W.adsT = 1; q = C.shot(W.stats(P.weapons[0])); st().focus = 0.5; const q2 = C.shot(W.stats(P.weapons[0])); const sure = [C.sureCrit(q, { head: true }), C.sureCrit(q, { head: false }), C.sureCrit(q2, { head: true })];
      W.adsT = 0;
      const r2 = (v) => Math.round(v * 100) / 100;
      return { mul: [r2(a.dmg / s.dmg), r2(h.dmg / s.dmg), r2(z.dmg / s.dmg), r2(hip.dmg / s.dmg)], pierce: [a, h, z, hip].map((o) => (o.pierce || 0) - (s.pierce || 0)), f: [fb, f1, f2], far0, far, fill, m: [m1, m2, m3, m4], sure };`);
    check(sn.mul.join() === '1.4,1.2,1,1' && sn.pierce.join() === '1,1,1,1', `狙撃手 start: the shot as strong as the gauge (full / half / empty / hip ×${sn.mul}), every shot through one more (${sn.pierce})`);
    check(sn.f.join() === '0,0.5,1', `狙撃手 start: a body hit gives nothing back, a head half the gauge, a head kill all of it (${sn.f})`);
    check(sn.far0 === 0 && sn.far.join() === '0,0.2,0.4,0.4,0', `狙撃手 鷹の目: a gun's hit +0 / +20 / +40 / +40% at 0 / 15 / 30 / 60 m, not a melee blow; nothing without it (${sn.far}; ${sn.far0})`);
    check(sn.fill >= 0.99 && sn.m.join() === '2,3,3,3', `狙撃手 一発入魂: the gauge full in 0.8 s (${sn.fill}); a full shot's head a round, one more on the kill, no more, none for a shot not full (${sn.m})`);
    check(sn.sure.join() === 'true,false,false', `狙撃手 急所撃ち: a full shot to the head is a sure crit; not the body, not a shot that was not full (${sn.sure})`);
    // 一閃: more foes in a row than a plain full shot goes through (the beam takes them all); one foe just off the line, where a thin shot
    // misses it (the beam, 0.8 m across, still takes it). No spread on the shots.
    const beam = async (perks) => J(p, `const C = G.Classes, W = G.weapons; const P = T.as('sniper', ${JSON.stringify(perks)}); P.pitch = 0;
      { const y0 = P.yaw; for (let k = 0; k < 16; k++) { P.yaw = y0 + k * Math.PI / 8; const f = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); if (!G.world.raycast(P.pos.clone().add(new THREE.Vector3(0, 1.6, 0)), f, 13)) break; } } // (a way with no wall for 13 m: the beam stops at walls)
      G.game.step(0.02, 2);
      const w = P.weapons[0], through = (W.stats(w).pierce || 0) + 1, row = [];
      for (let i = 0; i < through + 3; i++) row.push(T.mk(3 + i * 1.6));
      let vb = 0; const f0 = G.vfx.focusBeam, sp0 = W.currentSpread; G.vfx.focusBeam = function () { vb++; return f0.apply(this, arguments); }; W.currentSpread = () => 0;
      const fire = () => { C.state().focus = 1; W.adsT = 1; w.mag = 5; W.shoot(w, W.stats(w)); };
      try {
        fire(); const n = row.filter((e) => e.hp < e.maxHp).length, of = row.length; T.clean();
        const e0 = T.mk(8); const rr = Math.max(...e0.hitW.map((h) => h.r + Math.hypot(h.w.x - e0.pos.x, h.w.z - e0.pos.z))); T.clean();
        const side = T.mk(8, rr + 0.1); fire(); const sideHit = side.hp < side.maxHp; T.clean();
        return { n, of, through, sideHit, off: Math.round((rr + 0.1) * 100) / 100, vb };
      } finally { G.vfx.focusBeam = f0; W.currentSpread = sp0; W.adsT = 0; }`);
    const bm0 = await beam([]), bm1 = await beam(['sniper_2b']);
    check(bm1.n === bm1.of && bm0.n < bm0.of && bm1.vb >= 1 && bm0.vb === 0, `狙撃手 一閃: through every foe in the row (${bm1.n}/${bm1.of}; a plain full shot ${bm0.n}), drawn as a beam`);
    check(bm1.sideHit && !bm0.sideHit, `狙撃手 一閃: a foe ${bm1.off} m off the line is taken by the beam's width, missed by a thin shot (${bm1.sideHit}, ${bm0.sideHit})`);

    // ---------------- 剣士
    const bl = await J(p, `const C = G.Classes; let P = T.as('blade'); for (let i = 0; i < 9; i++) C.onMeleeHit(); const n0 = C.blade();
      P = T.as('blade', ['blade_1a']); for (let i = 0; i < 9; i++) C.onMeleeHit(); const n1 = C.blade();
      const a0 = C.dmgAdd(P, 2, 'melee'), a1 = C.dmgAdd(P, 2, 'bullet');
      P = T.as('blade'); const r0 = G.weapons.meleeStats(P.melee).range; P = T.as('blade', ['blade_1b']); const r1 = G.weapons.meleeStats(P.melee).range;
      return { n: [n0, n1], a: [Math.round(a0 * 100), Math.round(a1 * 100)], rr: Math.round(r1 / r0 * 100) };`);
    check(bl.n.join() === '9,9' && bl.a.join() === '27,0' && bl.rr === 130, `剣士 乱れ斬り: +3% melee damage a stack (${bl.a}); 間合い: reach +30% (${bl.rr}%)`);
    const pa = await J(p, `const C = G.Classes; const P = T.as('blade', ['blade_2a']); P.meleeMode = true; const e = T.mk(1.5); const hp0 = e.hp;
      C.parryPress(); T.step(0.1); const h0 = P.hp; const a = G.combat.damagePlayer(40, { src: 'melee', attacker: e, pos: e.pos.clone() }); const keep = P.hp === h0, back = hp0 - e.hp;
      P.invulnT = 0; T.step(0.7); C.parryPress(); T.step(0.1); const r = G.combat.damagePlayer(40, { src: 'ranged', pos: e.pos.clone() }); const keep2 = P.hp === h0; const back2 = hp0 - e.hp;
      P.invulnT = 0; T.step(0.7); C.parryPress(); T.step(0.45); const late = G.combat.damagePlayer(40, { src: 'melee', attacker: e, pos: e.pos.clone() }); const hurt = P.hp < h0;
      P.invulnT = 0; P.hp = P.stats.maxHp; const h1 = P.hp; T.step(1); C.parryPress(); T.step(0.1); C.parryPress(); T.step(0.1); const mash = G.combat.damagePlayer(40, { src: 'melee', attacker: e, pos: e.pos.clone() });
      const ms = G.weapons.meleeStats(P.melee); P.meleeMode = false; T.clean();
      return { keep, back: Math.round(back), want: Math.round(ms.dmg * ms.heavy[0] * 2), keep2, back2: Math.round(back2 - back), hurt, mash: P.hp < h1 || mash > 0 };`);
    check(pa.keep && pa.back >= pa.want, `剣士 見切り: the guard key just before a blow: nothing taken, struck back at 200% of the heavy blow (${pa.back} >= ${pa.want})`);
    check(pa.keep2 && pa.back2 === 0 && pa.hurt, `剣士 見切り: a shot is stopped but not struck back (${pa.back2}); pressed too early (0.45 s) it does nothing`);
    const yb = await J(p, `const C = G.Classes; const P = T.as('blade', ['blade_2b']); P.pitch = 0; G.game.step(0.02, 2); const es = [T.mk(4), T.mk(8, 0.6), T.mk(15)]; let vs = 0; const f0 = G.vfx.skySlash; G.vfx.skySlash = function () { vs++; return f0.apply(this, arguments); };
      const f = P.forward(); try { C.onHeavy(G.camera.position.clone(), f, 100); } finally { G.vfx.skySlash = f0; } T.step(0.8);
      const d = es.map((e) => Math.round(e.maxHp - e.hp)); T.clean(); return { d, vs };`);
    check(yb.vs === 1 && yb.d[0] >= 60 && yb.d[1] >= 60 && yb.d[2] === 0, `剣士 飛燕: the crescent (drawn: ${yb.vs}) cuts through the foes on its way for 60% of the blow, not past 12 m (${yb.d})`);

    // ---------------- 重装兵
    const hv = await J(p, `const C = G.Classes; let P = T.as('heavy'); const ar0 = P.stats.armor; G.combat.damagePlayer(30, { src: 'melee' }); const iron = C.ironRed(), snap0 = !!P._knockSnap; P._knockSnap = null;
      P = T.as('heavy', ['heavy_1a']); const ar1 = P.stats.armor; P = T.as('heavy', ['heavy_1b']); const kk = G.Classes.guardFull();
      return { ar: Math.round((ar1 - ar0) * 100) / 100, iron, snap0, kk };`);
    check(hv.iron === 0.1 && !hv.snap0, `重装兵 start: 鉄壁 -10% after a hit, and knocked about like anyone (no immunity now)`);
    check(hv.ar === 0.1 && hv.kk === true, `重装兵 不動の城: -10% more at all times (${hv.ar}); 完全防御: a guard takes all of a blow (${hv.kk})`);
    const sh = await J(p, `const C = G.Classes, W = G.weapons; const P = T.as('heavy', ['heavy_2a']); P.meleeMode = false; P.pitch = 0; G.game.step(0.02, 2);
      const f = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), front = P.pos.clone().addScaledVector(f, 5), back = P.pos.clone().addScaledVector(f, -5);
      const mx = C.shMax(); W.adsT = 1; const up = C.shieldUp(); const h0 = P.hp; G.combat.damagePlayer(30, { src: 'ranged', pos: front }); const kept = P.hp === h0, sh1 = C.state().shHp;
      P.invulnT = 0; G.combat.damagePlayer(30, { src: 'ranged', pos: back }); const hurtBack = P.hp < h0; P.hp = P.stats.maxHp;
      W.adsT = 0; C.tick(0.02); const s0 = C.state().shHp; T.step(1); C.tick(1); const s1 = C.state().shHp; C.state().shUpT = G.game.time - 5; C.tick(1); const s2 = C.state().shHp;
      W.adsT = 1; const through = C.shieldAbsorb(1e4, { src: 'ranged', pos: front }); const broke = C.state().shBrokeT > G.game.time && through > 0, upB = C.shieldUp(); W.adsT = 0;
      C.state().shBrokeT = G.game.time - 0.01; C.tick(0.02); const back2 = C.state().shHp;
      return { up, kept, hurtBack, used: Math.round(mx - sh1), mx: Math.round(mx), regen: [Math.round(s1 - s0), Math.round(s2 - s1)], broke, upB, back2: Math.round(back2) };`);
    check(sh.up && sh.kept && sh.used > 0 && sh.hurtBack && sh.mx === Math.round(sh.mx), `重装兵 防弾盾: up with the sights, it takes a blow from the front (${sh.used} of ${sh.mx} = 60% of max HP), not one from behind`);
    check(sh.regen[0] === 0 && sh.regen[1] > 0 && sh.broke && !sh.upB && sh.back2 === sh.mx, `重装兵 防弾盾: refills only 2 s after it was down (${sh.regen}), broken it is down, then whole again after 20 s (${sh.back2})`);
    // (a gun being loaded is not aimed: the sights and the shield go down, and come up again at its end with the button still held)
    const ra = await J(p, `const C = G.Classes, W = G.weapons, I = G.input, P = T.as('heavy', ['heavy_2a']); P.meleeMode = false; G.game.step(0.02, 2);
      const w = P.weapon, at = (sec) => { I.mouse[2] = true; T.step(sec); return [w.reloading, W.adsT > 0.9, W.adsT < 0.05, C.shieldRaised()]; };
      w.reloading = false; w.mag = W.stats(w).mag; const aim = at(1);
      w.mag = 1; W.startReload(w, W.stats(w)); w.reloadT = w.reloadDur = 3; const first = [w.reloading, C.shieldRaised()], mid = at(1);
      w.reloadT = 0.01; const end = at(1); I.mouse[2] = false; T.step(0.5); return { aim, first, mid, end };`);
    check(String(ra.aim) === 'false,true,false,true' && String(ra.first) === 'true,false' && String(ra.mid) === 'true,false,true,false' && String(ra.end) === 'false,true,false,true',
      `a reload takes the sights and 防弾盾 down, and both are up again after it (${JSON.stringify(ra)})`);
    const gr = await J(p, `const C = G.Classes; const P = T.as('heavy', ['heavy_2b']); P.hp = 10; G.combat.damagePlayer(500, { src: 'melee', fixed: true }); const hp1 = P.hp, inv = P.invulnT;
      const left = C.gritLeft(), again = C.lethal(500); P.hp = P.stats.maxHp; P.invulnT = 0; return { hp1, inv: Math.round(inv * 10) / 10, left: Math.round(left), again };`);
    check(gr.hp1 === 1 && gr.inv >= 1.9 && gr.left >= 89 && gr.again === 500, `重装兵 不屈: a lethal blow leaves 1 HP and 2 s untouchable (${gr.hp1}, ${gr.inv} s), then not again for 90 s (${gr.left})`);

    // ---------------- 術士
    // (臨界: the dummy is taken away before the 8 s pass - the weather or the floor under it could set off a reaction of its own meanwhile)
    const mg = await J(p, `const C = G.Classes, A = G.abilities; let P = T.as('mage'); const rx0 = C.rxMul(); const fb = A.makeSlot('fireball'), dash = A.makeSlot('dash'); const c0 = [A.cdOf(fb), A.cdOf(dash)];
      P = T.as('mage', ['mage_1a']); const rx1 = C.rxMul(); P = T.as('mage', ['mage_1b']); const c1 = [A.cdOf(fb), A.cdOf(dash)];
      P = T.as('mage', ['mage_2a']); const e = T.mk(5); for (let i = 0; i < 12; i++) C.onReaction(e, 'boil', {}); const n = C.rxStacks(), add = C.dmgAdd(P, 5); C.onReaction(e, 'boil', { echo: true }); T.clean(); T.step(8.1); const n2 = C.rxStacks();
      P = T.as('mage', ['mage_2b']); P.os = 0; const e2 = T.mk(5); C.onReaction(e2, 'freeze', {}); const os1 = P.os; for (let i = 0; i < 20; i++) C.onReaction(e2, 'freeze', {}); const os2 = P.os; T.clean();
      const r = (x) => Math.round(x * 100) / 100; return { rx: [rx0, rx1], cd: [r(c1[0] / c0[0]), r(c1[1] / c0[1])], n, add: r(add), n2, os: [os1, os2] };`);
    check(mg.rx.join() === '0.2,0.35' && mg.cd.join() === '0.8,1', `術士 連鎖反応: reactions +35% (${mg.rx}); 詠唱短縮: the fireball cools 20% faster, a skill with no element not (${mg.cd})`);
    check(mg.n === 10 && mg.add === 0.4 && mg.n2 === 0, `術士 臨界: +4% a reaction up to 10 (${mg.n}, +${mg.add}), all gone 8 s after the last (${mg.n2})`);
    check(mg.os.join() === '8,80', `術士 魔法障壁: +8 overshield a reaction, up to 80 (${mg.os})`);

    // ---------------- the pictures: the crescent (on to a wall and broken there, in the open and spent), the beam; the HUD's chips and gauge
    const fx = await J(p, `const P = T.as('heavy', ['heavy_2a', 'heavy_1a']); const n0 = G.vfx.liveCount(); const f = P.forward(); f.y = 0; f.normalize(); const a = P.pos.clone(); a.y += 1.15;
      G.vfx.skySlash(a, f, 12, 32, 0xbfe4ff, 0, 0.3); G.vfx.skySlash(a, f.clone().negate(), 3, 32, 0xffa040, 1, -0.3); G.vfx.focusBeam(a, a.clone().addScaledVector(f, 30), 0x6ab8ff);
      const n1 = G.vfx.liveCount(); T.step(0.25); G.weapons.adsT = 1; G.ui.clsHud(); const g = document.getElementById('shield-gauge'), on = !!g && g.classList.contains('on'); G.weapons.adsT = 0; G.ui.clsHud(); T.step(3.2); const n2 = G.vfx.liveCount();
      return { n0, n1, n2, on };`);
    check(fx.n1 >= fx.n0 + 3 && fx.n2 <= fx.n0 && fx.on, `the pictures run and end (${fx.n0} -> ${fx.n1} -> ${fx.n2}); 防弾盾's gauge shows with the sights up`);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nPERK TEST FAILED (${fails.length})` : '\nPERK TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
