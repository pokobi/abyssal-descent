'use strict';
// 修練場 (js/rooms3.js): the room is entered (in a field's own shell and in the stone hall), its stele is walked up to and used: the
// menu comes up, a skill's level and the pile driver's go up by one and the coins come down by the price (areas.js AR.skillUpCost), a
// row it cannot pay for or at the top does nothing; the hall's first level is free (whichever row), the next ones paid, and the free one
// is not given back by the run read again from its save; the hands go through the form once the menu is left. The gates (areas.js): each
// kind's weight, the weight of a kind not offered for a while grows (and stops at its cap; the fights' never), what the gates showed is
// kept in the run (so a saved run draws the same), the draw is the seed's own, and a room not seen for long comes up more often.
//   node tests/dojo_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9897;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; G.save.data.settings.askTutorial = false; G.game.debug = true; G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    const waitJs = async (js, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { if (await p.eval(js)) return true; await sleep(150); } return false; };
    const enter = async (field, n) => {
      await p.eval(`G.Run.field = () => '${field}'; G.game.area = ${n - 1}; G.game.transitioning = false; G.game.rewardPending = null; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(${n}, 'dojo'); 1`);
      await p.until(`G.world && G.world.isRoom === 'dojo' && !G.game.transitioning`, 60000);
      await sleep(600);
      await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.enemies.clear(); 1");
    };

    // ---- the room, in two fields (one with a shell of its own round the room, one dark)
    for (const field of ['battlefield', 'catacombs']) {
      await enter(field, 4);
      const r = await J(p, `const w = G.world, it = w.interactables.find((i) => i.type === 'npc' && i.ev && i.ev.id === 'dojo');
        return { stage: G.game.stage, st: !!w.dojo, it: !!it, gates: (w.exits || []).filter((e) => e.open).length, name: G.Areas.TYPES.dojo && G.Areas.TYPES.dojo.name,
          free: it ? w.boxFree(it.pos.x - 0.3, 0.1, it.pos.z + 0.8, it.pos.x + 0.3, 1.8, it.pos.z + 1.4) : false };`);
      check(r.stage === 'dojo' && r.st && r.it && r.name === '修練場', `${field}: the training hall is built, its stele can be used (${JSON.stringify(r)})`);
      check(r.gates >= 1, `${field}: its gates are open from the start`);
      check(r.free, `${field}: there is room to stand before the stele`);
    }

    // ---- walk up to the stele and use it: the menu, a level bought, the coins paid
    const up = await J(p, `const P = G.player, GM = G.game, A = G.abilities, AR = G.Areas, w = G.world, it = w.interactables.find((i) => i.ev && i.ev.id === 'dojo');
      P.pos.set(it.pos.x, 0.06, it.pos.z + 1.3); P.vel.set(0, 0, 0);
      GM.run.coins = 50000; P.skills.forEach((s) => { if (s) s.lv = 0; }); P.pileTome = 0;
      return { n: P.skills.filter(Boolean).length };`);
    check(up.n >= 1, 'the player has a skill to raise');
    await sleep(300);
    await p.eval("(() => { const P = G.player, it = G.world.interactables.find((i) => i.ev && i.ev.id === 'dojo'), o = G.camera.position, dx = it.pos.x - o.x, dy = it.pos.y - o.y, dz = it.pos.z - o.z; P.yaw = Math.atan2(-dx, -dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); })(); 1");
    await sleep(200);
    await p.eval('G.input.pressed[G.BIND.interact[0]] = true; 1');
    const opened = await waitJs("G.game.state === 'modal' && !!document.querySelector('#screens .nu-ttl') && /修練の碑/.test(document.querySelector('#screens .nu-ttl').textContent)", 4000);
    check(opened, 'walking up and pressing the key opens the stele\'s menu');
    if (!opened) await p.eval("G.Areas.runEvent(G.world.interactables.find((i) => i.ev && i.ev.id === 'dojo')); 1");
    const rows = await J(p, `return [...document.querySelectorAll('#screens .ns-lift')].map((e) => { if (!e.classList.contains('on')) e.click(); return { t: e.innerText.replace(/\\n/g, ' / '), d: e.classList.contains('no'), n: document.querySelectorAll('#screens .ns-step').length }; });`);
    // (no row for leaving: the stele is left by its cancel button)
    check(rows.length === up.n + 1 && /パイルドライバー/.test(rows[rows.length - 1].t) && !rows.some((r) => /立ち去る/.test(r.t)), `a row for each skill and the pile driver (${rows.length})`);
    check(rows.every((r) => /Lv\d+[\s\/]*Lv\d+/.test(r.t) && /無料/.test(r.t) && r.n > 0), 'each row shows the next level, 無料 for the hall\'s first, and what changes (' + (rows[0] && rows[0].t) + ')');
    const buy = await J(p, `const P = G.player, GM = G.game, AR = G.Areas, s = P.skills.find(Boolean), i = P.skills.indexOf(s), c = AR.skillUpCost(s), c0 = GM.run.coins, lv0 = s.lv || 0;
      const up = (e) => { if (!e.classList.contains('on')) e.click(); document.querySelector('#screens [data-act="go"]').click(); }; up(document.querySelectorAll('#screens .ns-lift')[0]);
      const run = JSON.parse(JSON.stringify(GM.run)), r0 = GM.run; GM.run = run; const freeRead = G.Meta.free('dojo'); GM.run = r0;
      return { i, c, c0, c1: GM.run.coins, lv0, lv1: s.lv, modal: GM.state === 'modal', glow: G.world.dojo.glowT > 0, free: G.Meta.free('dojo'), freeRead, mf: GM.run.metaFree };`);
    check(buy.lv1 === buy.lv0 + 1 && buy.c1 === buy.c0 && buy.c > 0, `the hall's first level costs nothing: a skill's level up by one, no coins paid (${JSON.stringify(buy)})`);
    check(!buy.free && !buy.freeRead, 'the free one is used, and the run read back from its save does not give it again');
    check(buy.modal && buy.glow, 'the menu stays up for the next purchase; the carving is lit');
    await sleep(300);
    const flash = await p.eval(`document.querySelectorAll('#screens .ns-lift')[0].classList.contains('on') && document.querySelectorAll('#screens .ns-lift')[0].innerText.replace(/\\s+/g, '').includes('Lv' + G.abilities.dispLv(${buy.lv1}) + 'Lv' + G.abilities.dispLv(${buy.lv1} + 1))`);
    check(flash, 'the menu comes back with the raised one still chosen and its new level shown');
    const rows2 = await J(p, `return [...document.querySelectorAll('#screens .ns-lift')].map((e) => e.innerText.replace(/\\n/g, ' / '));`);
    await sleep(450); // (a different row picked within 350 ms of the last is let pass: ui.js UI.quickGuard)
    check(rows2.length && rows2.every((t) => /Lv\d+[\s\/]*Lv\d+[\s\/]*[\d,]+/.test(t) && !/無料/.test(t)), 'then every row shows its price again (' + rows2[0] + ')');
    const pile = await J(p, `const P = G.player, GM = G.game, AR = G.Areas, c = AR.skillUpCost('pile'), c0 = GM.run.coins, l0 = P.pileLevel();
      const up = (e) => { if (!e.classList.contains('on')) e.click(); document.querySelector('#screens [data-act="go"]').click(); }; up([...document.querySelectorAll('#screens .ns-lift')].find((e) => /パイルドライバー/.test(e.innerText)));
      return { c, c0, c1: GM.run.coins, l0, l1: P.pileLevel() };`);
    check(pile.l1 === pile.l0 + 1 && pile.c1 === pile.c0 - pile.c, `the pile driver's level up by one, paid (${JSON.stringify(pile)})`);
    await sleep(300);
    // short of coins: nothing happens; at the top level: the row says so and does nothing
    const poor = await J(p, `const P = G.player, GM = G.game, s = P.skills.find(Boolean); GM.run.coins = 5; const lv0 = s.lv;
      G.Areas.runEvent(G.world.interactables.find((i) => i.ev && i.ev.id === 'dojo')); const el = document.querySelectorAll('#screens .ns-lift')[0]; const dis = el.classList.contains('no'); el.click(); el.click();
      return { dis, lv0, lv1: s.lv, coins: GM.run.coins };`);
    check(poor.dis && poor.lv1 === poor.lv0 && poor.coins === 5, `short of coins the row is greyed and buys nothing (${JSON.stringify(poor)})`);
    const top = await J(p, `const P = G.player, GM = G.game, s = P.skills.find(Boolean); GM.run.coins = 1e9; s.lv = G.abilities.MAXLV;
      G.Areas.runEvent(G.world.interactables.find((i) => i.ev && i.ev.id === 'dojo')); const el = document.querySelectorAll('#screens .ns-lift')[0]; const t = el.innerText, dis = el.classList.contains('no'); el.click(); el.click();
      return { t, dis, lv: s.lv, coins: GM.run.coins, ok: G.Areas.skillUp(P.skills.indexOf(s)) };`);
    check(top.dis && /最大/.test(top.t) && top.lv === await p.eval('G.abilities.MAXLV') && top.coins === 1e9 && top.ok === false, `at the top level the row is closed (${top.t.split('\n')[0]})`);
    // the menu left: the hands go through the form
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; 1");
    const form = await waitJs("G.CastAnim.busy() && G.CastAnim.current().id === 'dojo_form'", 3000);
    check(form, 'the menu left, the hands go through the form');

    // ---- the gates
    const gw = await J(p, `const AR = G.Areas, GM = G.game, R = G.Run, T = AR.TYPES, out = {};
      out.w = { dojo: T.dojo.w, forge: T.forge.w, min: T.dojo.min };
      GM.run.gateSeen = { _from: 2 };
      out.fresh0 = AR.gateWeight('dojo', 3);
      // offered at area 3; the ordinary areas after it up to 12 (not the merchant's, not a guardian's)
      GM.run.gateSeen = { _from: 2, dojo: 3, combat: 3 };
      let k = 0; for (let a = 4; a < 12; a++) if (!R.isBoss(a) && !R.isPrep(a)) k++;
      out.k = k; out.unseen = AR.unseen('dojo', 12); out.w12 = AR.gateWeight('dojo', 12); out.want12 = T.dojo.w * Math.min(AR.GATE_FRESH_MAX, 1 + AR.GATE_FRESH * k);
      out.combat = AR.gateWeight('combat', 12); out.combat0 = T.combat.w * 0.8;
      GM.run.gateSeen = { _from: 2, dojo: 3 }; out.cap = AR.gateWeight('dojo', 60) / T.dojo.w; out.capWant = AR.GATE_FRESH_MAX;
      // the seed's own draw: the same twice; and what openGates shows is kept in the run (its save)
      GM.run.gateSeen = { _from: 2 }; const a1 = AR.rollGates(9).join(), a2 = AR.rollGates(9).join(); out.same = a1 === a2;
      for (const ex of G.world.exits) { ex.open = false; if (ex.label) G.world.group.remove(ex.label); }
      AR.openGates(true, ['dojo', 'forge', 'combat']); out.kept = GM.run.gateSeen.dojo === GM.area + 1 && JSON.stringify(GM.run).includes('gateSeen');
      // how often the hall is offered at area 12: just offered (at 11) or not for long (since 3)
      const seed0 = GM.seed; let fresh = 0, stale = 0;
      for (let s = 0; s < 400; s++) { GM.seed = 1000 + s * 7919; GM.run.gateSeen = { _from: 2, dojo: 11 }; if (AR.rollGates(12).includes('dojo')) fresh++; GM.run.gateSeen = { _from: 2, dojo: 3 }; if (AR.rollGates(12).includes('dojo')) stale++; }
      GM.seed = seed0; out.fresh = fresh; out.stale = stale;
      return out;`);
    check(gw.w.dojo === 2 && gw.w.forge === 2 && gw.w.min === 3, `the gates' weights: 修練場 ${gw.w.dojo}, 防具工房 ${gw.w.forge}, the hall from area ${gw.w.min}`);
    check(Math.abs(gw.fresh0 - gw.w.dojo) < 1e-9, 'a kind just counted from has its own weight');
    check(gw.unseen === gw.k && Math.abs(gw.w12 - gw.want12) < 1e-9 && gw.w12 > gw.w.dojo, `not offered for ${gw.k} areas: its weight ${gw.w12.toFixed(2)} (x${(gw.w12 / gw.w.dojo).toFixed(2)})`);
    check(Math.abs(gw.combat - gw.combat0) < 1e-9, 'the fights keep their own weight');
    check(Math.abs(gw.cap - gw.capWant) < 1e-9, `the growth stops at x${gw.capWant}`);
    check(gw.same, 'the draw is the seed\'s own (the same twice)');
    check(gw.kept, 'what the gates offered is kept in the run (its save)');
    check(gw.stale > gw.fresh * 1.2, `a hall not offered for long comes up more often (${gw.stale}/400 against ${gw.fresh}/400)`);

    check(p.errs.length === 0, 'no errors on the page' + (p.errs.length ? ': ' + p.errs.slice(0, 3).join(' | ') : ''));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nDOJO TEST FAILED (${fails.length})` : '\nDOJO TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
