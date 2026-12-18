'use strict';
// What a save holds is plain data (js/util.js U.plain). With every boon held and each of their hooks run against live foes, neither the
// save made on entering an area nor the mid-area one holds a thing of the game (a foe, a mesh): none is named in U.plainBad, the raw
// snapshot written out as it stands is small, writing it takes no time to speak of, and what was written is read back whole.
// (2026-12-18: the boon 弱点看破 kept the foe last hit in its state, which is written into the save. Written out by three, a foe's
// body is tens of millions of characters or fails outright: every save of the run was lost without a word, the game held up for
// 0.4 s every 3 s, and a run read back began its area again.)
//   node tests/save_plain_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9846;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = () => {}; G.renderer.compile = () => {}; G.Warm = null; 1");
    await p.eval("G.ui.clearScreen(); G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.running(null, 90000);
    await p.eval("G.ui.clearScreen(); G.game.state = 'playing'; G.game.dev = null; 1");

    // ---- the guard itself
    const g = await J(p, `const U = G.U, n0 = U.plainBad.length; const cyc = { a: 1 }; cyc.me = cyc; const ce = console.error; console.error = () => {};
      const out = U.plain({ n: 1, l: [1, { foe: G.enemies.list[0] || new (class Foe { constructor() { this.me = this; } })() }], v: new THREE.Vector3(1, 2, 3), m: new THREE.Mesh(), cyc, keep: { a: [1, { b: 2 }] } }, 'try');
      const told = U.plainBad.slice(n0); U.plainBad.length = n0; console.error = ce;
      return { out: JSON.stringify(out), told };`);
    check(g.out === '{"n":1,"l":[1,{}],"v":{"x":1,"y":2,"z":3},"cyc":{"a":1},"keep":{"a":[1,{"b":2}]}}', 'a foe, a mesh and an object holding itself are left out, a vector and plain data kept: ' + g.out.slice(0, 200));
    check(g.told.length === 3, 'each left out is named with where it was: ' + g.told.join(' | ').slice(0, 300));

    // ---- every boon held, every hook run against live foes
    const r = await J(p, `const GM = G.game, P = G.player, C = G.combat, U = G.U, MS = G.MidSave;
      const errs = [];
      for (const b of G.BUFFS) { try { if (!P.buffs.has(b.id)) P.addBuff(b.id); } catch (e) { errs.push(b.id + ' ' + e); } }
      const heal = () => { P.dead = false; P.hp = P.stats.maxHp; };
      const foes = () => G.enemies.list.filter((e) => e.alive && !e.ally && !e.custom);
      for (let i = 0; foes().length < 4 && i < 12; i++) GM.spawnEnemy({ near: true });
      const EVS = ['onShoot', 'onReload', 'onReloadEnd', 'onDash', 'onSlide', 'onJump', 'onLand', 'onGrapple', 'onPile', 'onSkill', 'onGrenade', 'onMeleeHit', 'onGuard', 'onExplode', 'onCoin', 'onShieldBreak', 'onDamaged', 'preDamaged', 'onChest', 'onWave'];
      let hits = 0, kills = 0;
      for (let k = 0; k < 12; k++) {
        heal(); GM.state = 'playing';
        for (const e of foes()) {
          const ctx = { e, enemy: e, target: e, dmg: 10, amount: 10, crit: true, pos: e.centerPos(), point: e.centerPos(), w: P.weapon, weapon: P.weapon, src: 'bullet', attacker: e, bonus: 0 };
          for (const ev of EVS) { try { G.buffs.emit(ev, ctx); } catch (er) { errs.push(ev + ' ' + er); } }
          try { C.damageEnemy(e, k === 6 ? 1e7 : 2, { src: 'bullet', pos: e.centerPos(), crit: k % 2 === 0 }); hits++; if (!e.alive) kills++; } catch (er) { errs.push('damage ' + er); }
        }
        for (let i = 0; foes().length < 3 && i < 8; i++) GM.spawnEnemy({ near: true });
        try { GM.step(0.033, 10); } catch (er) { errs.push('step ' + er); }
        if (k === 6) for (let i = 0; i < 3; i++) GM.spawnEnemy({ near: true });
      }
      heal(); GM.state = 'playing'; GM.transitioning = false; GM._boonDue = 0; GM._shopDue = 0;
      const states = Object.keys(P.buffState).length;
      // the raw snapshot, written out as it stands (what a save without the guard would have been)
      let raw = -1, rawErr = ''; const t0 = performance.now();
      try { raw = JSON.stringify(MS.snapshot()).length; } catch (e) { rawErr = String(e).slice(0, 120); }
      const rawMs = performance.now() - t0;
      // the two saves as the game makes them
      const n0 = U.plainBad.length;
      GM.saveRun(GM.area, GM.stage);
      const can = MS.canSave(), t1 = performance.now(); MS.tick(); const tickMs = performance.now() - t1;
      const stored = localStorage.getItem(GM.runKey()) || '', d = GM.loadRun();
      return { boons: P.buffs.size, all: G.BUFFS.length, states, hits, kills, raw, rawErr, rawMs: Math.round(rawMs), can, tickMs: Math.round(tickMs), len: stored.length,
        mid: !!(d && d.mid), midArea: d && d.mid ? d.mid.area : null, area: GM.area, foesSaved: d && d.mid && d.mid.enemies ? d.mid.enemies.length : -1, foes: foes().length,
        bad: U.plainBad.slice(n0), badAll: U.plainBad.slice(), errs: errs.slice(0, 5) };`);
    console.log(JSON.stringify(r).slice(0, 1500));
    check(r.boons >= r.all - 2 && r.hits > 20 && r.kills > 0, `every boon held (${r.boons}/${r.all}), their hooks run: ${r.hits} hits, ${r.kills} kills, ${r.states} boons with a state of their own`);
    check(!r.rawErr && r.raw > 0 && r.raw < 200000, `the snapshot written out as it stands is small: ${r.raw} characters ${r.rawErr} (${r.rawMs} ms)`);
    check(r.badAll.length === 0, 'nothing but plain data in the saves: ' + r.badAll.join(' | ').slice(0, 600));
    check(r.can && r.tickMs < 30, `the mid-area save takes no time to speak of: ${r.tickMs} ms (could save: ${r.can})`);
    check(r.len > 0 && r.len < 300000, `what is stored is small: ${r.len} characters`);
    check(r.mid && r.midArea === r.area && r.foesSaved === r.foes, `the mid-area save is there, of this area, with its foes: ${r.foesSaved} of ${r.foes}`);

    // ---- read back: the same area, the fight as it stood (not begun again)
    // (judged in the same turn as the read-back, against what the save holds: once the area runs, the boons held - all of them - and the
    // field go on fighting it, a foe falls or a wave comes, and a count taken a moment later no longer says what was read back)
    await p.eval("G.game.toTitle(); 1");
    await sleep(300);
    const rb = await J(p, `const GM = G.game, d = GM.loadRun(1), m = d && d.mid;
      const face = (id, hp) => id + ':' + Math.round(hp);
      const saved = m ? { area: m.area, kills: m.areaKills || 0, foes: (m.enemies || []).filter((s) => !s.hunt).map((s) => face(s.id, s.hp)).sort() } : null;
      GM.continueRun(1);
      const now = { area: GM.area, kills: GM.areaKills || 0, foes: G.enemies.list.filter((e) => e.alive && !e.ally && !e.custom).map((e) => face(e.def.id, e.hp)).sort() };
      return { saved, now };`);
    await p.running(null, 90000);
    const sv = rb.saved || { foes: [] }, nw = rb.now;
    check(rb.saved && nw.area === sv.area && nw.kills === sv.kills && nw.foes.join() === sv.foes.join(), `read back, the area stands as it was left: area ${nw.area}/${sv.area}, kills ${nw.kills}/${sv.kills}, foes ${nw.foes.join(' ')} / ${sv.foes.join(' ')}`);
    await sleep(200);
    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nSAVE PLAIN TEST FAILED (${fails.length})` : '\nSAVE PLAIN TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
