'use strict';
// Boons, statuses and the like that undid one another where they met (all of it found by reading, 2026-12-24), solo:
//  (a) the blow that fells a foe keeps its kill - its headshot, its weapon, what a kill sets off - whatever the boons on a hit deal of their own
//      (爆裂弾, 成金, 毒抜き, 金剛, 千刃), nothing is dealt or paid to one already down, and those boons still strike one that stands;
//  (b) a crystal of 晶壁 never takes off an overshield larger than its cap; (c) イージス, 金貨の盾 and 垂直落下 in any order: one of them stops the
//  blow, the others are not used up; (d) a status laid on you never cuts a longer one short; (e) 免疫 on the fires and the poison of the ground;
//  (f) 補給 and 空砲 once for each magazine run dry, however often its reload is cut short; (g) 見切り (the boon) on its own heavy blow only;
//  (h) a blow the Aegis (or the drop of 垂直落下) stops leaves nothing of its element on you;
//  (i) a live floor, the fire on a high place and a spilled pool of melt are the ground, not a blow: the Aegis waits through them.
//   node tests/bufffix_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9941;

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  const fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  const J = async (p, js) => JSON.parse(await p.eval(`JSON.stringify((() => { ${js} })())`));
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.save.write(); G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(800);
    await p.running();
    await J(p, "const GM = G.game; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.transitioning = false; G.player.dead = false; GM.enterArea(3, 'combat'); G.enemies.clear(); return 1;");
    await p.until('G.world && G.game.area === 3', 60000); await sleep(400);
    await p.running(); // (nothing hurts you while the area is still being made ready: combat.js C.damagePlayer)
    await J(p, "const GM = G.game; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 }; GM.areaCleared = true; G.enemies.clear(); return 1;"); // (cleared: no waves come in meanwhile)
    // what each check starts from: none but the boons it names, nothing on you, no foes; a foe that stands still and pays nothing; a draw that
    // is known (T.draw: what Math.random says while f runs); what a kill was told as
    await p.eval(`window.T = {
      clear: (ids) => { const P = G.player; G.game.state = 'playing'; G.enemies.clear(); P.buffs = new Map(ids || []); P.buffState = {}; P.temps = new Map(); P.st = {}; P.invulnT = 0; P.dead = false; P.recalc(); P.hp = P.stats.maxHp; P.os = 0; P.tShields = []; return P; },
      foe: (d, hp) => { const P = G.player, f = P.forward(), l = Math.hypot(f.x, f.z) || 1;
        const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, new THREE.Vector3(P.pos.x + f.x / l * d, P.pos.y, P.pos.z + f.z / l * d), { noSplit: true });
        e.state = 'idle'; e.shield = 0; e.maxHp = 1e6; e.hp = hp || 1e6; e.noReward = true; return e; },
      draw: (v, f) => { const r = Math.random; Math.random = () => v; try { return f(); } finally { Math.random = r; } },
      kill: (f) => { const em = G.buffs.emit, out = []; G.buffs.emit = function (k, c) { if (k === 'onKill') out.push({ src: c.src, head: c.head, gun: !!c.weapon, over: Math.round(c.overkill), stacks: c.e.st.poisonStacks || 0 }); return em.apply(this, arguments); }; try { f(); } finally { G.buffs.emit = em; } return out; } }; 1`);

    const lands = await J(p, "const GM = G.game, P = T.clear(), dev = GM.dev; GM.dev = null; G.combat.damagePlayer(10, { src: 'melee' }); const r = [P.stats.maxHp - P.hp, GM.state, !!GM._warming]; GM.dev = dev; T.clear(); return r;");
    check(lands[0] > 0, `a blow reaches you at all (${JSON.stringify(lands)})`);

    // ---- (a) whose kill it is
    const kills = [
      ['none', [], 'bullet', ''],
      ['爆裂弾', [['h_boom', 1]], 'bullet', ''],
      ['成金', [['e_midas', 1]], 'bullet', ''],
      ['毒抜き', [['h_hemorrhage', 1]], 'bullet', 'e.st.poison = 5; e.st.poisonStacks = 3; e.st.poisonPow = 100;'],
      ['金剛', [['k_kongo', 1]], 'melee', 'P.buffState.k_kongo = { store: 500 };'],
      ['千刃', [['k_myth', 1]], 'melee', 'e._blades = 4;'],
    ];
    for (const [name, ids, src, prep] of kills) {
      const r = await J(p, `const GM = G.game, C = G.combat, run = GM.run, P = T.clear(${JSON.stringify(ids)}), D = G.WEAPONS.find((d) => d.trait === 'killReload'), w = D ? G.weapons.make(D.id) : P.weapon;
        const go = (hp) => { const e = T.foe(5, hp); ${prep} w.mag = 1; run.coins = 500; const h0 = run.headshots, k0 = run.kills, d0 = run.dmgDealt || 0, hp0 = e.hp;
          const told = T.kill(() => T.draw(0, () => C.damageEnemy(e, 50, { src: '${src}', head: true, headMul: 2, weapon: ${src === 'bullet' ? 'w' : 'undefined'}, pos: e.centerPos() })));
          return { told, heads: run.headshots - h0, kills: run.kills - k0, dealt: Math.round(((run.dmgDealt || 0) - d0) * 100) / 100, lost: Math.round(hp0 - e.hp), coins: run.coins, mag: w.mag, slain: !!e._slain }; };
        return { full: D ? G.weapons.stats(w).mag : 0, felled: go(10), stands: go(1e6) };`);
      const f = r.felled, k = f.told[0] || {}, gun = src === 'bullet';
      check(f.told.length === 1 && k.src === src && k.head && k.gun === gun && k.over > 0 && f.heads === 1 && f.kills === 1 && (!gun || !r.full || f.mag === r.full), `(a) ${name}: the kill is the blow's own (${JSON.stringify(f)})`);
      check(f.dealt === 10 && f.coins === 500 && !f.slain && (name !== '毒抜き' || k.stacks === 3), `(a) ${name}: 10 dealt to one that had 10, nothing paid for more`);
      if (name === 'none') kills.bare = r.stands.lost; else check(r.stands.lost > kills.bare && !r.stands.told.length && r.stands.coins === (name === '成金' ? 490 : 500), `(a) ${name}: more on one that stands (${r.stands.lost} over ${kills.bare}, ${r.stands.coins} coins)`);
    }

    // ---- (b) 晶壁
    const b = await J(p, "const P = T.clear(), take = (os) => { P.os = os; G.Elem.pickCrystal({ el: 'volt' }); return P.os; }; const r = [take(0), take(70), take(150)]; T.clear(); return r;");
    check(b[0] === 40 && b[1] === 80 && b[2] === 150, `(b) a crystal on 0, 70 and 150 of overshield (${b.join(' / ')})`);

    // ---- (c) what stops a blow
    for (const ids of [['d_aegis', 'e_coinshield', 'p_myth'], ['p_myth', 'e_coinshield', 'd_aegis'], ['e_coinshield', 'd_aegis', 'p_myth']]) {
      const c = await J(p, `const GM = G.game, C = G.combat, P = T.clear(${JSON.stringify(ids.map((i) => [i, 1]))}), dev = GM.dev; GM.dev = null; const s = (P.buffState.d_aegis = { ready: true, t: 0 }); GM.run.coins = 5000;
        const take = (pile) => { P.invulnT = 0; P.hp = P.stats.maxHp; P.pileState = pile; try { C.damagePlayer(10, { src: 'melee' }); } finally { P.pileState = null; } return [s.ready, 5000 - GM.run.coins, P.hp < P.stats.maxHp]; };
        const out = { drop: take('fall'), aegis: take(null), coins: take(null) }; GM.dev = dev; T.clear(); return out;`);
      check(c.drop[0] && c.drop[1] === 0 && !c.drop[2] && !c.aegis[0] && c.aegis[1] === 0 && !c.aegis[2] && c.coins[1] > 0 && c.coins[2], `(c) ${ids.join(', ')}: the drop, then the Aegis, then the coins (${JSON.stringify(c)})`);
    }

    // ---- (d) the longer one stays
    const d = await J(p, "const C = G.combat, lay = (s, el, cl) => { C.layStatus(s, el, cl, 'x'); return s; }; return { poison: lay({ poison: 3.5, poisonStacks: 1 }, 'poison', 0.4), shock: lay({ shock: 1.5, shockLv: 1 }, 'shock', 1), slow: lay({ slow: 4, slowLv: 1 }, 'frost', 1), fresh: [lay({}, 'poison', 1).poison, lay({}, 'shock', 1).shock, lay({}, 'web', 1).slow, lay({}, 'fire', 1).burn] };");
    check(d.poison.poison === 3.5 && d.poison.poisonStacks === 2 && d.shock.shock === 1.5 && d.shock.shockLv === 2 && d.slow.slow === 4 && d.slow.slowLv === 2, `(d) none cut short, a level more of each (${JSON.stringify(d)})`);
    check(d.fresh.join() === '4,0.6,2.5,3', `(d) and as long as ever on one with none (${d.fresh.join(' / ')})`);

    // ---- (e) 免疫 on what the ground lays
    const e = await J(p, `const w = G.world, run = (ids) => { const P = T.clear(ids); P.placeFire(4, 3, 5); const fire = +P.st.burn.toFixed(3); P.st = {}; const was = w.fields, g = P.grounded; P.grounded = true;
        w.fields = [{ kind: 'poison', x0: P.pos.x - 1, x1: P.pos.x + 1, z0: P.pos.z - 1, z1: P.pos.z + 1, y: P.pos.y }]; try { G.Fields.update(0.3); } finally { w.fields = was; P.grounded = g; } return [fire, +(P.st.poison || 0).toFixed(3), P.st.poisonStacks || 0]; };
      const r = { bare: run(), with: run([['d_cleanse', 1]]) }; T.clear(); return r;`);
    check(e.bare.join() === '5,2.5,1' && e.with.join() === '2,1,1', `(e) a fierce fire 5 s and poison 2.5 s, 60% less with 免疫 (${JSON.stringify(e)})`);

    // ---- (f) one magazine, one empty reload
    const f = await J(p, `const W = G.weapons, P = T.clear([['d_supply', 1]]), w = P.weapon, s = W.stats(w), em = G.buffs.emit, told = [], hp = []; const start = () => { P.hp = 20; W.startReload(w, s); hp.push(P.hp > 20); W.interruptReload(w); };
      G.buffs.emit = function (k, c) { if (k === 'onReload') told.push(!!c.empty); return em.apply(this, arguments); };
      try { w.reloading = false; w.mag = 1; W.shoot(w, s); w.mag = 0; start(); start(); start(); w.mag = s.mag; W.shoot(w, s); start(); w.mag = 0; start(); start(); } finally { G.buffs.emit = em; w.mag = s.mag; w.reloading = false; T.clear(); } return { told, hp, id: w.def.id };`);
    check(f.told.join() === 'true,false,false,false,true,false' && f.hp.join() === f.told.join(), `(f) told and healed once for each magazine run dry (${JSON.stringify(f)})`);

    // ---- (g) 見切り, the boon
    const g = await J(p, `const C = G.combat, ms = G.weapons.ms, was = [ms.ph, ms.parried], hit = (ids, ph, par) => { T.clear(ids); const e = T.foe(3); ms.ph = ph; ms.parried = par; T.draw(0.999, () => C.damageEnemy(e, 100, { src: 'melee', heavy: true, pos: e.centerPos() })); return 1e6 - e.hp; };
      try { const b = hit([], 'hrec', true); return { b, own: hit([['k_parry', 1]], 'hrec', true) / b, other: hit([['k_parry', 1]], 'idle', true) / b, none: hit([['k_parry', 1]], 'hrec', false) / b }; } finally { [ms.ph, ms.parried] = was; T.clear(); }`);
    check(g.b > 0 && g.own > 1.3 && Math.abs(g.other - 1) < 1e-6 && Math.abs(g.none - 1) < 1e-6, `(g) more on the heavy blow it was struck in, none on another (${JSON.stringify(g)})`);

    // ---- (h) a blow stopped outright leaves nothing of its element
    const h = await J(p, `const GM = G.game, C = G.combat, EL = G.Elem, dev = GM.dev, was = { ids: [['d_aegis', 1]] }; const out = {};
      const take = (ids, on, el, ready) => { const P = T.clear(ids); EL.clear(); P.frzGrace = 0; GM.dev = null; if (ready) P.buffState.d_aegis = { ready: true, t: 0 }; P.au = on ? { el: on, t: GM.time + 5 } : null; C.damagePlayer(10, { src: 'melee', el });
        const r = { au: EL.playerAura(), frozen: P.elFrozen > 0, brittle: P.elBrittle > 0, leak: P.elLeak > 0, lost: +(P.stats.maxHp - P.hp).toFixed(4) }; EL.clear(); GM.dev = dev; return r; };
      out.held = take(was.ids, 'water', 'ice', true); out.bare = take(was.ids, null, 'fire', true); out.freeze = take([], 'water', 'ice'); out.fire = take([], null, 'fire'); out.same = take([], 'fire', 'fire'); out.volt = take([], null, 'volt'); out.brittle = take([], 'ice', 'volt'); out.leak = take([], 'water', 'volt'); T.clear(); return out;`);
    check(h.held.au === 'water' && !h.held.frozen && h.held.lost === 0 && h.bare.au === null && h.bare.lost === 0, `(h) behind the Aegis: no freeze, no fire on you (${JSON.stringify([h.held, h.bare])})`);
    check(h.freeze.frozen && h.freeze.au === null && h.fire.au === 'fire' && h.same.au === 'fire' && h.brittle.brittle && h.brittle.au === null && Math.abs(h.brittle.lost / h.volt.lost - 1.15) < 1e-3 && h.leak.leak && h.leak.au === null, `(h) one that lands does as it did (${JSON.stringify([h.freeze, h.fire, h.volt, h.brittle, h.leak])})`);

    // ---- (i) the ground you stand on is no blow
    const i1 = await J(p, `const GM = G.game, E = G.Elec, P = T.clear([['d_aegis', 1]]), was = [GM.dev, GM.areaCleared, E.list, P.grounded, E.follows], s = (P.buffState.d_aegis = { ready: true, t: 0 }), at = P.pos;
      const d = { kind: 'zone', id: 't', src: {}, state: 'on', t: 0, sleep: 0, fxT: 0, sndT: 0, x0: at.x - 1, x1: at.x + 1, z0: at.z - 1, z1: at.z + 1, y: at.y, c: at.clone(), hx: 1, hz: 1, light: { intensity: 0 } };
      try { GM.dev = null; GM.areaCleared = false; P.grounded = true; E.list = [d]; E.pT = 0; E.waveT = 99; E.follows = null; E.update(0.05); return { ready: s.ready, lost: P.stats.maxHp - P.hp }; } finally { E.teardown(); [GM.dev, GM.areaCleared, E.list, P.grounded, E.follows] = was; T.clear(); }`);
    check(i1.ready && i1.lost > 0, `(i) a live floor hurts and leaves the Aegis be (${JSON.stringify(i1)})`);
    await J(p, "const GM = G.game, w = G.world, P = T.clear([['d_aegis', 1]]), at = P.pos; P.buffState.d_aegis = { ready: true, t: 0 }; window.__fr = w.fireRects; w.fireRects = [{ x0: at.x - 3, x1: at.x + 3, z0: at.z - 3, z1: at.z + 3, y: at.y }]; GM.dev = null; return 1;");
    await p.gameFor(1.2);
    const i2 = await J(p, "const GM = G.game, P = G.player, r = { ready: !!(P.buffState.d_aegis || {}).ready, lost: +(P.stats.maxHp - P.hp).toFixed(2), state: GM.state }; G.world.fireRects = window.__fr; GM.dev = { god: true, speed: 1 }; T.clear(); return r;");
    check(i2.ready && i2.lost > 0, `(i) the fire on a high place likewise (${JSON.stringify(i2)})`);
    const pools = require('fs').readdirSync(path.join(ROOT, 'js')).filter((n) => n.endsWith('.js')).flatMap((n) => require('fs').readFileSync(path.join(ROOT, 'js', n), 'utf8').split('\n').filter((l) => /damagePlayer\(.*cause: '溶岩'/.test(l)).map((l) => [n, /cause: '溶岩', tick: true/.test(l)]));
    check(pools.length >= 2 && pools.every((q) => q[1]), `(i) every pool of melt says that it is the ground (${JSON.stringify(pools)})`);

    check(!p.errs.length, 'no errors ' + p.errs.join(' | ').slice(0, 400));
  } catch (e) { fails.push(String(e)); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
