'use strict';
// 手配書 (js/bounty.js) and なじみの傭兵 (js/meta.js, js/rooms2.js), the merit table's rows:
//  - bought and refunded in full; the run gets its posters due and its mercenary's contract once;
//  - three posters in the lift chamber, held in until as many as were bought are chosen; put back by a second press; on a phone as well;
//  - counted: a real head shot, a skill's kill, chests, great foes; areas without a hit, an area's 40 s, a guardian's 90 s, its hits, kits;
//  - paid once: the coins at once, the boon and the relic once the area is clear and nothing else is up; owed on while the fight goes on;
//  - kept: a run taken up again mid-area has its counts and what it is owed, and is not paid twice; plain data in the save;
//  - one mercenary beside you, one after the run is taken up again.
//   COOP_PORT=9955 [SHOTS=<folder>] node tests/bounty_test.js      (about 1.5 min, the sound off)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9955;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(+process.env.CDP_PORT || PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const SHOTS = process.env.SHOTS || '';
  // (what became of every foe of the area, and what the area waited for: told when it was won under the test)
  const LOG = `(() => { if (window._log) return 1; window._log = []; const say = (k, e, c) => window._log.push([k, +G.game.time.toFixed(1), e.def && e.def.id, Math.round(e.hp), e.maxHp > 1e8 ? 'kept' : e.maxHp, e.state, c && (c.src + '/' + (c.sk || '') + (c.ally ? '/ally' : ''))].join(' '));
    const C = G.combat, k0 = C.killEnemy; C.killEnemy = function (e, c) { if (e && e.alive && !e.boss) say('killed', e, c); return k0.apply(this, arguments); };
    const c0 = G.game.clearArea; G.game.clearArea = function () { window._log.push('cleared by a call'); return c0.apply(this, arguments); };
    let had = new Set(), was = false; setInterval(() => { const now = new Set(G.enemies.list.filter((e) => e.alive && e.isEnemy && !e.ally)); for (const e of had) if (!now.has(e)) say('gone', e); for (const e of now) if (!had.has(e)) say('came', e); had = now; const O = G.game.objective; if (G.game.areaCleared && !was) window._log.push('the area is won: wave ' + (O && O.wave) + ' of ' + (O && O.waves && O.waves.length) + ' at ' + G.game.time.toFixed(1)); was = G.game.areaCleared; }, 20); return 1; })()`;
  const open = async (mobile) => {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?${mobile ? 'mobile=1' : 'pc=1'}`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval('G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume(0); 1');
    const ev = async (js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
    const ready = async () => {
      const t0 = Date.now(), READY = '!!G.game.run && !!G.world && G.game.area === 1 && !G.game.transitioning && !G.game._warming';
      await p.until(READY, 30000).catch(async () => { console.log('     30 s and the area not ready: ' + await p.eval('JSON.stringify([G.game.state, !!G.game.run, !!(G.game.run && G.game.run.lobby), G.game.area, G.game.stage, !!G.game.transitioning, !!G.game._warming, document.hidden, Math.round(performance.now()), G.game.frameN])')); await p.until(READY, 60000); console.log('     ready after ' + Math.round((Date.now() - t0) / 1000) + ' s'); });
      await p.running();
      await p.eval("if (G.game.state === 'title') { G.ui.clearScreen(); G.game.state = 'playing'; } clearInterval(window._keep); window._keep = setInterval(() => { if (G.game.state === 'paused' || G.game.state === 'resuming') { G.ui.clearScreen(); G.game.state = 'playing'; } for (const e of G.enemies.list) if (e.isEnemy && !e.ally && e.maxHp !== 1e9) { e.maxHp = 1e9; e.hp = 1e9; } }, 30); 1");
      // (the area's own foes cannot be brought down: the mercenary of the test, left to it, now and then cleared the area under it - those that come later too: the keeper above)
      await p.eval(LOG);
      await sleep(400);
    };
    // a run with these rows of the table; ids: the posters it shows, not drawn
    const start = async (buy, ids) => {
      await p.eval(`(() => { const m = G.Meta.data(); m.buy = ${JSON.stringify(buy)}; G.Classes.remember('soldier'); const R = G.Run, ff = R.fieldsFor; R.fieldsFor = function () { const r = ff.apply(this, arguments); R.fieldsFor = ff; if (Array.isArray(r) && r.length) r[0] = 'halls'; return r; };
        window.ABYSS_NOARR = 0; G.save.data.settings.askTutorial = false; G.game.slot = 3; G.game.startRun({ id: 'normal', lv: 0 }, 0); if (G.game.run.bounty && ${!!ids}) G.game.run.bounty.p = ${JSON.stringify(ids || [])}; return 1; })()`);
      await ready();
    };
    const again = async () => { await p.eval('G.MidSave.tick(); G.game.state = "title"; G.game.continueRun(3); 1'); await sleep(200); await ready(); };
    const up = () => p.until("G.game.state === 'buff' && document.querySelectorAll('#screens :is(.bty-card, .np-bty)').length > 0", 12000).then(() => true).catch(() => false);
    return { p, ev, start, again, up };
  };
  // (every count has to stand still but for what the test does: no foe acts on its own)
  const TAKE = (ids) => `const b = G.game.run.bounty; b.s = 1; b.o = []; b.t = ${JSON.stringify(ids)}.map((id) => ({ id, n: 0, d: 0 })); G.game.run._btyF = null;`;
  const N = "const n = (id) => { const t = G.game.run.bounty.t.find((x) => x.id === id); return t ? t.n + (t.d ? '!' : '') : null; };";
  try {
    const { p, ev, start, again, up } = await open(false);
    // ---- the table
    const T = await ev(`const M = G.Meta, m = M.data(); m.got = 20000; m.buy = {}; const o = { p0: M.data().pts };
      o.b = [M.buy({ common: 'bounty' }), M.buy({ common: 'bounty' }), M.buy({ common: 'bounty' }), M.buy({ common: 'merc' }), M.buy({ common: 'merc' })]; o.has = [M.has('bounty'), M.has('merc')]; o.p1 = M.data().pts;
      const kd = M.mercKinds(2)[4]; o.pick = M.pickMerc(kd) && M.data().merc === kd; o.r = [M.refund({ common: 'bounty' }), M.refund({ common: 'bounty' }), M.refund({ common: 'bounty' }), M.refund({ common: 'merc' }), M.refund({ common: 'merc' })]; o.p2 = M.data().pts; o.left = [M.has('bounty') | 0, M.has('merc') | 0, M.data().merc === undefined]; return o;`);
    check(T.pick && T.b.join() === 'true,true,false,true,true' && T.has.join() === '2,2' && T.p1 === 20000 - 500 - 1500 - 1200 - 2400, `bought: two steps each, ${20000 - T.p1} (${JSON.stringify(T)})`);
    check(T.r.join() === 'true,true,false,true,true' && T.p2 === 20000 && T.left.join() === '0,0,true', 'refunded in full, the mercenary chosen forgotten');

    // ---- the choice, two of three; the mercenary beside you
    await start({ bounty: 2, merc: 1 }, ['head', 'clean', 'hits']);
    const u = await up();
    const A = await ev("return { held: (G.Arrival.held() || {}).say, cards: [...document.querySelectorAll('#screens :is(.bty-card, .np-bty)')].map((e) => e.innerText.replace(/\\s+/g, ' ')), merc: G.game.run.merc && G.game.run.merc.left };");
    check(u && A.cards.length === 3 && /手配書/.test(A.held || ''), `three posters, held in (${JSON.stringify(A)})`);
    if (SHOTS) { await sleep(900); await p.shot(path.join(SHOTS, 'bounty_choice.png')); }
    await p.eval("{ const l = document.querySelectorAll('#screens :is(.bty-card, .np-bty)'); l[0].click(); l[0].click(); l[1].click(); } 1");
    await sleep(700);
    check(await p.eval('G.Bounty.due()'), 'one put back, one chosen: still open');
    if (SHOTS) await p.shot(path.join(SHOTS, 'bounty_one.png'));
    await p.eval("{ const c = document.querySelectorAll('#screens :is(.bty-card, .np-bty)')[2]; c.click(); if (c.classList.contains('nu-card')) { if (!G.Bounty.due()) console.error('two sealed: taken before it was said'); c.click(); } } 1");
    await p.until('!G.Bounty.due()', 4000).catch(() => {});
    await sleep(400);
    const B = await ev("return { t: G.game.run.bounty.t.map((t) => t.id), held: !!G.Arrival.held(), scr: !!document.querySelector('#screens :is(.bty-card, .np-bty)'), rows: G.ui.statusHTML(false).includes('bty-sr'), allies: [G.Rooms2.mercAlly].filter((a) => a && !a.dead).length };");
    check(B.t.join() === 'clean,hits' && !B.held && !B.scr, `two chosen: nothing holds (${JSON.stringify(B)})`);
    check(B.rows, 'on the status screen');
    check(B.allies === 1 && A.merc === 8, 'one mercenary, a contract of 8 areas');

    // ---- the counts: kills of the game's own (a head shot, a skill's), then the rest by their events
    const K = await ev(`${TAKE(['head', 'skill', 'chest', 'elite'])} ${N} const C = G.combat, P = G.player, o = {};
      const foe = () => { const c = G.world.randomOpenCell(G.game.arng || Math.random, () => true) || P.pos; return G.enemies.spawn(G.ENEMIES[0], 1, new THREE.Vector3(c.x, c.y || 0, c.z), {}); };
      const w = P.weapons[0]; let e = foe(); C.killEnemy(e, { src: 'bullet', head: true, part: 'head', weapon: w }, 0); o.a = [n('head'), n('skill')];
      e = foe(); C.killEnemy(e, { src: 'skill', sk: 'spear' }, 0); o.b = [n('head'), n('skill')];
      e = foe(); C.killEnemy(e, { src: 'dot', elem: 'fire' }, 0); o.c = [n('head'), n('skill')];
      for (let i = 0; i < 9; i++) G.buffs.emit('onChest', {}); o.d = n('chest'); o.co = G.game.run.coins; G.buffs.emit('onChest', {}); o.e = n('chest'); G.buffs.emit('onChest', {}); return o;`);
    check(K.a.join() === '1,0' && K.b.join() === '1,1' && K.c.join() === '1,1', `a head shot, a skill's kill, a burn that is neither (${JSON.stringify(K)})`);
    await p.gameFor(0.6);
    const K2 = await ev(`${N} return { c: G.game.run.coins - ${K.co}, o: G.game.run.bounty.o };`);
    const mul = await p.eval('1 + G.player.stats.coinMul');
    check(String(K.d) === '9' && K.e === '10!', `ten chests (${K.d}, ${K.e})`);
    check(K2.c >= Math.round(800 * mul) && K2.c < Math.round(800 * mul) * 2 && !K2.o.length, `paid 800 once (${K2.c})`);
    // (a guardian that falls takes every foe about it along: with an area of one wave the area itself was won by it. One more is held back for good)
    await p.eval('{ const O = G.game.objective; O.waves.push(O.waves[O.waves.length - 1]); O.wave = O.waves.length - 1; O.waveT = 1e9; } 1');
    const E = await ev(`${TAKE(['clean', 'rush', 'fast', 'hits', 'nokit'])} ${N} const GM = G.game, P = G.player, em = (k, c) => G.buffs.emit(k, c), o = {}, keep = { stage: GM.stage, ob: GM.objective, all: G.bosses.all, en: GM.bossEngaged, t: GM.time };
      const fell = () => { const b = Object.create(G.bosses.Boss.prototype); b.parts = []; b.dead = false; b.extraDispose = null; b.pos = P.pos.clone(); G.bosses.all = () => [b]; try { b.kill(); } finally { G.bosses.all = keep.all; } };
      const go = (s) => { GM.time += s; em('tick', s); };
      em('onAreaClear', { flawless: false }); em('onAreaClear', { flawless: true }); o.clean = n('clean');
      const guardian = (s, hits, kit) => { GM.stage = 'boss'; GM.bossEngaged = false; GM.areaCleared = false; go(0.1); GM.bossEngaged = true; go(0.1); go(s); for (let i = 0; i < hits; i++) { go(1); em('onDamaged', { amount: 5, src: 'melee', attacker: {} }); em('onDamaged', { amount: 5, src: 'dot' }); } if (kit) { P.kits = 1; G.Medkit.apply(); } fell(); };
      guardian(95, 4, true); o.g1 = [n('fast'), n('hits'), n('nokit')]; GM.areaCleared = true; guardian(60, 3, false); o.g2 = [n('fast'), n('hits'), n('nokit')];
      Object.assign(GM, { stage: keep.stage, objective: keep.ob, bossEngaged: keep.en, areaCleared: false }); G.game.run.bounty.o = []; return o;`);
    check(String(E.clean) === '1', `an area without a hit (${E.clean})`);
    check(E.g1.join() === '0,0,0' && E.g2.join() === '1!,1!,1', `a guardian: too slow, four hits, a kit used - then in time, three hits, none used (${JSON.stringify(E)})`);

    // ---- what is owed: not in the fight; after it, the boon, then the relic; each once
    await p.eval(`(() => { ${TAKE(['clean'])} const b2 = G.game.run.bounty; b2.t[0].n = 2; b2.o = ['b', 'r']; return 1; })()`);
    await p.gameFor(3);
    const st = await p.eval("G.game.state + ' ' + document.getElementById('screens').textContent.replace(/\\s+/g, ' ').slice(0, 90)");
    if (!/^playing/.test(st)) console.log('     ' + JSON.parse(await p.eval('JSON.stringify(window._log.slice(-40))')).join('\n     '));
    check(/^playing/.test(st), `nothing comes up in the fight (${st}${await p.eval("G.game.areaCleared ? ' - the area is cleared' : ''")})`);
    if (process.env.BTY_FIGHT) { await p.close(); await ch.close(); srv.close(); process.exit(fails.length ? 1 : 0); } // (BTY_FIGHT=1: to here only)
    await again();
    const R0 = await ev(`${N} return { o: G.game.run.bounty.o, n: n('clean'), due: G.Bounty.due(), plain: (G.U.plainBad || []).length, allies: [G.Rooms2.mercAlly].filter((a) => a && !a.dead).length };`);
    check(R0.o.join() === 'b,r' && String(R0.n) === '2', `taken up again: counted and owed as before (${JSON.stringify(R0)})`);
    check(!R0.due && R0.plain === 0 && R0.allies === 1, 'nothing to choose again, plain data, one mercenary');
    await p.eval("for (const e of G.enemies.list) { e.noReward = true; if (e.alive) { e.alive = false; e.remove(); } } G.game.clearArea({ noPay: true }); 1");
    const b1 = await p.until("G.game.state === 'buff' && !!document.querySelector('#screens :is(.bs-cards, [data-sig=pick-boon])')", 20000).then(() => true).catch(() => false);
    const rar = await ev("return [...document.querySelectorAll('#screens :is(.bs-cards .card, [data-sig=pick-boon] .nu-card) .c-rar, #screens :is(.bs-cards .card, [data-sig=pick-boon] .nu-card)')].length;");
    const n0 = await p.eval('G.player.buffs.size');
    check(b1 && rar > 0, `the area clear: the boon (${await p.eval("G.game.state + ' ' + document.getElementById('screens').textContent.replace(/\\s+/g, ' ').slice(0, 90)")})`);
    if (SHOTS) { await sleep(800); await p.shot(path.join(SHOTS, 'bounty_boon.png')); }
    await p.eval("document.querySelector('#screens :is(.card, .nu-card)').click(); document.querySelector('#screens :is(.card, .nu-card)').click(); 1");
    await p.until("G.game.run.bounty.o.join() === 'r'", 5000).catch(() => {});
    const got = await ev("return [...G.player.buffs.keys()].map((id) => G.RARITY[G.BUFF_BY_ID[id].rarity].tier);");
    check(got.length === n0 + 1 && got[got.length - 1] >= 2, `rare or better (${got.join()})`);
    const b2 = await p.until("G.game.state === 'buff' && !!document.querySelector('#screens :is(.bs-cards, [data-sig=pick-boon])')", 15000).then(() => true).catch(() => false);
    check(b2, 'then the relics');
    if (SHOTS) { await sleep(800); await p.shot(path.join(SHOTS, 'bounty_relic.png')); }
    await p.eval("document.querySelector('#screens :is(.card, .nu-card)').click(); document.querySelector('#screens :is(.card, .nu-card)').click(); 1");
    await p.until('G.game.run.bounty.o.length === 0', 5000).catch(() => {});
    check(await p.eval('G.game.relicCount() === 1 && G.game.run.bounty.o.length === 0'), 'one relic, nothing more owed');
    await p.gameFor(4);
    check(!(await p.eval("!!document.querySelector('#screens :is(.bs-cards, [data-sig=pick-boon])')")), 'and nothing comes up again');
    await p.eval('clearInterval(window._keep); G.game.clearRun(3); 1');

    // ---- not bought: nothing of either
    await start({}, null);
    await p.gameFor(2.5);
    const Z = await ev("return { b: G.game.run.bounty, m: G.game.run.merc, held: !!G.Arrival.held(), scr: !!document.querySelector('#screens :is(.bty-card, .np-bty)'), ally: !!G.Rooms2.mercAlly };");
    check(Z.b === null && Z.m === null && !Z.held && !Z.scr && !Z.ally, `not bought: nothing (${JSON.stringify(Z)})`);
    await p.eval('clearInterval(window._keep); G.game.clearRun(3); 1');
    const er = p.errs || [];
    check(!er.length, `no errors (${er.slice(0, 3).join(' | ')})`);
    await p.close();

    // ---- a phone: the three in view
    const m = await open(true);
    await m.p.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
    await m.start({ bounty: 1 }, null);
    const mu = await m.up(); await sleep(900);
    const Q = await m.ev("return { w: innerWidth, h: innerHeight, r: [...document.querySelectorAll('#screens :is(.bty-card, .np-bty)')].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }) };");
    check(mu && Q.r.length >= 2 && Q.r.every((r) => r[0] >= 0 && r[1] >= 0 && r[2] <= Q.w && r[3] <= Q.h), `a phone: all of them in view (${JSON.stringify(Q)})`);
    if (SHOTS) await m.p.shot(path.join(SHOTS, 'bounty_phone.png'));
    // (a phone: the poster tapped is sealed, the button under them takes it)
    await m.p.eval("document.querySelector('#screens :is(.bty-card, .np-bty)').click(); 1"); await sleep(700);
    check(await m.p.eval("G.Bounty.due() && !!document.querySelector('#screens :is(.bty-card.got, .np-bty.on)') && !document.querySelector('#screens :is(.pick-go, .nu-pickgo)').disabled"), 'a phone: a tap seals it and takes nothing yet');
    await m.p.eval("document.querySelector('#screens :is(.pick-go, .nu-pickgo)').click(); 1");
    check(await m.p.until('!G.Bounty.due()', 4000).then(() => true).catch(() => false), 'a phone: the button takes it');
    check(!(m.p.errs || []).length, `a phone: no errors (${(m.p.errs || []).slice(0, 2).join(' | ')})`);
  } catch (e) { check(false, 'the test stopped: ' + ((e && e.stack) || e)); }
  finally { try { ch.close(); } catch (e) { /* */ } try { srv.close(); } catch (e) { /* */ } }
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nBOUNTY TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
