'use strict';
// 敵の技 (js/foeskill.js) and the stone it drops (js/skillstone.js): in one area of every few, one elite of the waves uses a skill of
// the players' and always drops it when it falls; taken up, the skill is learned.
//   - the table: every skill a foe may use is a real one, none ミシック, at least ten of them; every foe named in it is a real foe; each
//     warns at least 0.6 s; a foe uses it every 6 - 10 s
//   - which areas: the same from the same seed, one or two in a run of the normal difficulty, and with the shrines of trial three to
//     five ways to a skill without coins; the foe made one comes from the waves' own draw (GM.arng draws the same, with it or without)
//   - the foe: its name says what it uses (地裂使い・…), a chip 技 on its bar; it winds up with a warning on the floor, strikes, then
//     waits 6 - 10 s
//   - its fall: a stone of that skill before it, on the floor, clear of the body; the run's record says it has dropped; swept away
//     unbeaten by the area's clear, none; the stone taken: the skill is learned into a free slot
//   node tests/foeskill_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9853;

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
    const gt = () => p.eval('G.game.time');
    const waitT = async (dt) => { const t0 = await gt(); await p.until(`G.game.time - ${t0} > ${dt}`, 60000); };

    // ---------------- the table
    const t = await J(p, `const FS = G.FoeSkill, ids = Object.keys(FS.SK), used = new Set(); for (const k in FS.TABLE) for (const id of FS.TABLE[k]) used.add(id);
      const plans = new Set(G.ENEMIES.map((e) => e.plan).filter(Boolean));
      return { n: ids.length, used: used.size, missing: ids.filter((id) => !G.SKILL_BY_ID[id]), mythic: ids.filter((id) => G.SKILL_BY_ID[id] && G.SKILL_BY_ID[id].rarity === 'mythic'),
        notUsed: [...used].filter((id) => !FS.SK[id]), foes: Object.keys(FS.TABLE).filter((k) => !G.ENEMY_BY_ID[k] && !plans.has(k)),
        fast: ids.filter((id) => !(FS.SK[id].wind >= 0.6)), cd: FS.CD, prefix: ids.filter((id) => !/使い・$/.test(FS.prefix(id))) };`);
    check(t.missing.length === 0 && t.notUsed.length === 0, `every skill a foe may use is a real skill (${t.n}; missing ${t.missing.join(',') || 'none'})`);
    check(t.mythic.length === 0 && t.used >= 10, `none ミシック (${t.mythic.join(',') || 'none'}), ${t.used} of them in the foes' table (at least 10)`);
    check(t.foes.length === 0, `every foe in the table is a real foe or a kind of one (${t.foes.join(',') || 'all'})`);
    check(t.fast.length === 0 && t.cd[0] >= 6 && t.cd[1] <= 10, `each warns at least 0.6 s (${t.fast.join(',') || 'all'}); used every ${t.cd[0]} - ${t.cd[1]} s`);
    check(t.prefix.length === 0, 'each has its name for the foe (〇〇使い・)');

    // ---------------- which areas (the route taken as ordinary fights all the way)
    const plan = await J(p, `const GM = G.game, R = G.Run, s0 = GM.seed, r0 = GM.route, out = [];
      try {
        for (let k = 0; k < 8; k++) {
          GM.seed = (777 + k * 7919) >>> 0; GM.route = [];
          const fs = [], sh = [];
          for (let n = 1; n <= R.areas(); n++) { const kind = R.isBoss(n) ? 'boss' : 'combat'; if (G.FoeSkill.planned(n, kind)) fs.push(n); if (G.Shrine && G.Shrine.planned(n, kind)) sh.push(n); GM.route.push(kind); }
          const again = []; GM.route = []; for (let n = 1; n <= R.areas(); n++) { const kind = R.isBoss(n) ? 'boss' : 'combat'; if (G.FoeSkill.planned(n, kind)) again.push(n); GM.route.push(kind); }
          out.push({ fs, sh, same: fs.join() === again.join(), both: fs.filter((n) => sh.includes(n)).length });
        }
      } finally { GM.seed = s0; GM.route = r0; }
      return out;`);
    console.log('     ', plan.map((q) => `foes ${q.fs.join(',')} / shrines ${q.sh.join(',')}`).join(' | '));
    check(plan.every((q) => q.same), 'the same areas from the same seed');
    check(plan.every((q) => q.fs.length >= 1 && q.fs.length <= 3), `one to three skilled foes in a run of the normal difficulty (${plan.map((q) => q.fs.length).join(',')})`);
    check(plan.every((q) => q.fs.length + q.sh.length >= 3 && q.fs.length + q.sh.length <= 5), `with the shrines, three to five ways to a skill without coins (${plan.map((q) => q.fs.length + q.sh.length).join(',')})`);

    // ---------------- the waves' draw is not changed by it
    const d = await J(p, `const GM = G.game, FS = G.FoeSkill, P = G.player, p0 = FS.planned, O0 = GM.objective, run = (on) => {
        FS.planned = () => on; FS._resetPlan(); GM.run.fsk = null; GM.arng = new G.RNG(424242); GM.objective = { kind: 'exterminate', total: 6, spawned: 5, killed: 0 };
        const got = [];
        for (let i = 0; i < 4; i++) { const e = GM.spawnEnemy({ wave: true }); if (e) { got.push([e.def.id.replace(/^.*?・/, ''), Math.round(e.pos.x * 10), Math.round(e.pos.z * 10), e.level - (e.elite ? 2 : 0), !!e.fsk]); e.alive = false; e.noReward = true; e.remove && e.remove(); } }
        return { s: GM.arng.s, got };
      };
      let a, b;
      try { a = run(true); b = run(false); } finally { FS.planned = p0; FS._resetPlan(); GM.objective = O0; GM.run.fsk = null; }
      return { same: a.s === b.s, foes: JSON.stringify(a.got.map((q) => q.slice(0, 4))) === JSON.stringify(b.got.map((q) => q.slice(0, 4))), armed: a.got.filter((q) => q[4]).length, none: b.got.filter((q) => q[4]).length };`);
    check(d.armed === 1 && d.none === 0, `in its area one wave foe is made it (${d.armed}), elsewhere none (${d.none})`);
    check(d.same && d.foes, "the waves' draw (GM.arng) and the foes it gives are the same with it or without");

    // ---------------- the foe: its name, its warning, its blow, its wait
    // (d m before you, the way the floor runs on level and open toward the middle of the area: you are turned to face it)
    const spawn = (id, pl, dist) => `(() => { const P = G.player, w = G.world, V = (x, y, z) => new THREE.Vector3(x, y, z);
      const lvl = (x, z) => { const i = w.navIdx(x, z, P.pos.y + 1); return i >= 0 && !w.nb[i] && w.nf[i] > -50 && Math.abs(w.nf[i] - P.pos.y) < 0.6 && (!w.reachMask || w.reachMask[i]); };
      const a0 = Math.atan2(w.W / 2 - P.pos.x, w.D / 2 - P.pos.z); let f = null;
      for (let k = 0; k < 24 && !f; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.26, d = V(Math.sin(a), 0, Math.cos(a)); let ok = true; for (let s = 1; s <= ${dist} + 1 && ok; s += 0.5) ok = lvl(P.pos.x + d.x * s, P.pos.z + d.z * s) && w.boxFree(P.pos.x + d.x * s - 0.4, P.pos.y + 0.3, P.pos.z + d.z * s - 0.4, P.pos.x + d.x * s + 0.4, P.pos.y + 1.8, P.pos.z + d.z * s + 0.4); if (ok) f = d; }
      if (!f) return 0;
      P.yaw = Math.atan2(-f.x, -f.z); P.pitch = 0;
      const x = P.pos.x + f.x * ${dist}, z = P.pos.z + f.z * ${dist}, y = w.floorBelow(x, P.pos.y + 1.5, z);
      const def = G.ENEMIES.find((e) => e.plan === '${pl}' || e.id === '${pl}');
      const e = G.game.spawnEnemy({ at: V(x, y > -50 ? y : P.pos.y, z), def, elite: true, noMut: true });
      if (!e) return 0; G.FoeSkill.arm(e, '${id}'); e.aware = true; e.fsk.cd = 999; window._fe = e; return 1; })()`;
    // (the spawn: you stand where you come in)
    await p.eval("(() => { const w = G.world, P = G.player; G.enemies.clear(); G.game.objective = null; G.game.waves = null; G.game.dev = { god: false, speed: 1 }; P.pos.set(w.spawn.x, w.spawn.y || 0, w.spawn.z); P.vel.set(0, 0, 0); return 1; })()");
    await waitT(0.3);
    const ok = await p.eval(spawn('groundpound', 'brute', 7));
    check(!!ok, 'an elite brute armed with 地裂掌');
    if (ok) {
      await waitT(0.6);
      const n = await J(p, "const e = window._fe, c = G.FoeSkill.chip(e); return { name: e.def.name, chip: c, fsk: e.fsk && e.fsk.id, rec: G.game.run.fsk };");
      check(/^地裂使い・/.test(n.name) && n.chip && n.chip[0] === '技' && /を使う$/.test(n.chip[2]), `its name says what it uses (${n.name}), a chip on its bar (${n.chip && n.chip[2]})`);
      check(n.rec && n.rec.id === 'groundpound' && n.rec.got === 0, "the run's record of this area's one");
      // the cast: from the moment it begins
      await p.eval("(() => { const P = G.player; P.hp = P.stats.maxHp; P.invulnT = 0; window._d0 = G.game.run.dmgTaken || 0; window._fe.fsk.cd = 0; window._fe.atkCd = 0; return 1; })()");
      let began = false;
      for (let i = 0; i < 60 && !began; i++) { began = await p.eval("!!(window._fe.attackState && window._fe.attackState.kind === 'fsk')"); if (!began) await sleep(60); }
      check(began, 'it begins its skill with you before it');
      if (began) {
        const w0 = await J(p, "const e = window._fe, A = e.attackState; return { wind: A.wind, t: A.t, warn: !!(e.tele && e.tele.active) || !!(A.tl && A.tl.some((o) => o.active)), cd: e.fsk.cd };");
        check(w0.wind >= 0.6 && w0.warn, `a warning on the floor from the start of its wind-up (${w0.wind} s)`);
        check(w0.cd >= 5.5 && w0.cd <= 10, `its next one in ${w0.cd.toFixed(1)} s (6 - 10)`);
        for (let i = 0; i < 40; i++) { await waitT(0.1); if (await p.eval('(G.game.run.dmgTaken || 0) > window._d0 || !window._fe.attackState')) break; }
        await waitT(0.6);
        const hit = await J(p, "const e = window._fe; return { took: (G.game.run.dmgTaken || 0) - window._d0, power: Math.round(G.FoeSkill.power(e, G.FoeSkill.SK.groundpound.k)), blow: Math.round(e.dmg) };");
        check(hit.took > 0, `standing in its lane, it hits (${Math.round(hit.took)} taken; its blow ${hit.power}, its own ${hit.blow})`);
        check(hit.power >= hit.blow * 0.8 && hit.power <= hit.blow * 4, 'its blow is of the strength of a strong foe here');
      }
      // its fall
      await p.eval("(() => { const P = G.player; P.hp = P.stats.maxHp; G.game.dev = { god: true, speed: 1 }; const e = window._fe; window._fp = [e.pos.x, e.pos.z, e.radius || 0.6]; e.hp = 0; G.combat.killEnemy(e, { src: 'bullet', pos: e.centerPos() }, 0); return 1; })()");
      await waitT(1.0);
      const s = await J(p, "const t = G.SkillStone.list.find((q) => q.src === 'foe' && !q.gone), f = window._fp; return t ? { id: t.id, off: Math.hypot(t.pos.x - f[0], t.pos.z - f[1]), r: f[2], rec: G.game.run.fsk, n: G.game.run.foeSkills || 0, floor: Math.abs(G.world.floorBelow(t.pos.x, t.pos.y + 1, t.pos.z) - t.pos.y) } : null;");
      check(!!s && s.id === 'groundpound' && s.floor < 0.2, `its fall: a stone of 地裂掌 on the floor (${s && s.id})`);
      check(!!s && s.off >= s.r + 0.3, `before it, clear of the body (${s && s.off.toFixed(2)} m from where it stood)`);
      check(!!s && s.rec && s.rec.got === 1 && s.n >= 1, "the run's record: dropped");
      // taken
      await p.eval("(() => { const P = G.player; P.skills[2] = null; P.skills[3] = null; for (let i = 1; i < P.skills.length; i++) if (P.skills[i] && P.skills[i].id === 'groundpound') P.skills[i] = null; return 1; })()");
      const took = await p.eval("G.SkillStone.take(G.SkillStone.list.find((q) => q.src === 'foe' && !q.gone))");
      await waitT(1.4);
      const l = await J(p, "return { has: G.player.skills.some((s, i) => i > 0 && s && s.id === 'groundpound'), left: G.SkillStone.list.filter((q) => q.src === 'foe' && !q.gone).length };");
      check(took && l.has && l.left === 0, 'taken: 地裂掌 learned into a free slot, the stone gone');
    }
    // swept away unbeaten by the area's clear: no stone
    const ok2 = await p.eval(spawn('fireball', 'imp', 9));
    if (ok2) {
      await waitT(0.3);
      await p.eval("(() => { const e = window._fe; e.hp = 0; G.combat.killEnemy(e, { src: 'clear', pos: e.centerPos() }, 0); return 1; })()");
      await waitT(1.0);
      const none = await p.eval("G.SkillStone.list.filter((q) => q.src === 'foe' && !q.gone).length");
      check(none === 0, `swept away by the area's clear, unbeaten: no stone (${none})`);
    } else check(false, 'an elite imp armed with 火球');

    check(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | ').slice(0, 500));
  } catch (e) { console.error(e); fails.push(String(e)); }
  finally { await ch.close(); srv.close(); }
  console.log(fails.length ? `\nFOESKILL TEST FAILED (${fails.length})` : '\nFOESKILL TEST PASSED');
  process.exit(fails.length ? 1 : 0);
})();
