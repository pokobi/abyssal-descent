'use strict';
// The boons on a bullet, on a round that flies (a bolt: weapons.js W.fireProjectile), as on a hitscan one: 重い弾丸 pushes harder, 跳弾 goes on to the
// next foe, 壁跳ね comes back off a wall to one, 追尾弾 turns to one after it has met none - each once, none without its boon, and 追尾弾 never for a
// round that struck. And 溢れる生命 gives the health it adds; the rings of 浮かぶ剣 and 回転刃 cut each by its own clock.
//   node tests/projboon_test.js
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.COOP_PORT || 9941;
(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000), fails = [];
  const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what); };
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`), J = async (js) => JSON.parse(await p.eval(`(async () => JSON.stringify(await (async () => { ${js} })()))()`));
    await p.until("window.G && G.game && G.game.state === 'title'", 90000); await p.booted();
    await p.eval("G.save.data.settings.volume = 0; G.save.data.settings.askTutorial = false; G.sfx.setVolume && G.sfx.setVolume(0); G.renderer.render = (s, c) => { if (c && c.updateMatrixWorld) c.updateMatrixWorld(); }; G.Run.field = () => 'castle'; G.game.startRun({ id: 'normal', lv: 0 }, 1); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await p.running(undefined, 90000); await sleep(600);
    await J("const GM = G.game; GM.rewardPending = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1, freeze: true }; GM.areaCleared = true; G.enemies.clear(); return 1;");
    // a wall 5 - 14 m off at the height of the eye, level ground before it; a foe 3 m out from it and 2.5 m to its side, out of the round's way
    const found = await J(`const P = G.player, w = G.world, eye = () => P.pos.clone().setY(P.pos.y + 1.5);
      window.T = {
        clear(ids) { G.game.state = 'playing'; G.enemies.clear(); P.buffs = new Map(ids || []); P.buffState = {}; P.temps = new Map(); P.st = {}; P.recalc(); P.hp = P.stats.maxHp; return P; },
        foe(x, y, z) { const e = G.enemies.spawn(G.ENEMY_BY_ID.brute_normal, 5, new THREE.Vector3(x, y, z), { noSplit: true }); e.state = 'idle'; e.stunT = 99; e.shield = 0; e.maxHp = e.hp = 1e6; e.noReward = true; e.push = 0; const kb = e.knockback; e.knockback = function (d, f) { e.push = Math.max(e.push, f); return kb.apply(this, arguments); }; return e; },
        gun() { const d = G.WEAPONS.find((q) => q.arch === 'crossbow' && !q.trait); return (T.w = T.w || G.weapons.make(d.id)); },
        wait: (ms) => new Promise((r) => setTimeout(r, ms)), eye, wall: null };
      const p0 = P.pos.clone(); // (from where you stand, or from another open spot of the area)
      for (let n = 0; n < 160 && !T.wall; n++) { if (n) { const x = 4 + (n * 0.618034 % 1) * (w.W - 8), z = 4 + (n * 0.754878 % 1) * (w.D - 8), y = w.floorBelow(x, p0.y + 1.2, z); if (Math.abs(y - p0.y) > 1.2 || !w.boxFree(x - 0.6, y + 0.2, z - 0.6, x + 0.6, y + 2, z + 0.6)) continue; P.pos.set(x, y, z); P.vel.set(0, 0, 0); }
      for (let i = 0; i < 48 && !T.wall; i++) { const a = i * Math.PI / 24, d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), h = w.raycast(eye(), d, 16); if (!h || h.t < 5 || h.normal.dot(d) > -0.97) continue; // (met square on: beside the foe, not through it)
        for (const s of [1, -1]) { const t = new THREE.Vector3(-h.normal.z, 0, h.normal.x).multiplyScalar(s * 2.5), q = h.point.clone().addScaledVector(h.normal, 3).add(t), y = w.floorBelow(q.x, P.pos.y + 1, q.z); if (Math.abs(y - P.pos.y) > 0.6 || !w.boxFree(q.x - 0.9, y + 0.2, q.z - 0.9, q.x + 0.9, y + 2.2, q.z + 0.9)) continue; if (!w.los(h.point.clone().addScaledVector(h.normal, 0.1), new THREE.Vector3(q.x, y + 1.2, q.z))) continue; T.wall = { d, at: [q.x, y, q.z], t: h.t }; break; } }
      }
      return { gun: T.gun().def.id, wall: T.wall && +T.wall.t.toFixed(1), side: T.wall && T.wall.at }; `);
    check(!!found.wall, `a wall to shoot at (${JSON.stringify(found)})`);
    // the round into the foe before you, another one beside it: what each loses, how hard the first is pushed
    const shot = (ids, over) => J(`const P = T.clear(${JSON.stringify(ids)}), w = T.gun(), f = T.wall.d, r = new THREE.Vector3(f.z, 0, -f.x), a = P.pos.clone().addScaledVector(f, 4), b = a.clone().addScaledVector(r, 2.6), A = T.foe(a.x, a.y, a.z), B = T.foe(b.x, b.y, b.z); await T.wait(250);
      const s = Object.assign({}, G.weapons.stats(w), ${JSON.stringify(over || {})}), e = T.eye(), d = A.centerPos().sub(e).normalize(); G.weapons.fireProjectile(w, s, e, e.clone(), d); await T.wait(900); return { a: Math.round(1e6 - A.hp), b: Math.round(1e6 - B.hp), push: +A.push.toFixed(2), rico: +G.weapons.stats(w).ricochet.toFixed(3) };`);
    const bare = await shot([]), heavy = await shot([['h_heavy', 1]]), rico = await shot([['h_ricochet', 1]], { ricochet: 1 });
    check(bare.a > 0 && bare.b === 0 && bare.rico === 0, `no boon: the one it struck, and it alone (${JSON.stringify(bare)})`);
    check(heavy.push > bare.push + 2, `重い弾丸 pushes harder (${bare.push} -> ${heavy.push})`);
    check(rico.rico === 0.15 && rico.b > 0, `跳弾 goes on to the next (${JSON.stringify(rico)})`);
    // the round into the wall, a foe out of its way: how often it is struck, and how hard, of n
    const wall = (ids, n) => J(`const P = T.clear(${JSON.stringify(ids)}), w = T.gun(), [x, y, z] = T.wall.at, B = T.foe(x, y, z); await T.wait(250); let k = 0; const s = G.weapons.stats(w), out = [];
      for (let i = 0; i < ${n}; i++) { const h0 = B.hp, e = T.eye(); G.weapons.fireProjectile(w, Object.assign({}, s, { critChance: -9 }), e, e.clone(), T.wall.d.clone()); await T.wait(${n > 5 ? 160 : 900}); if (B.hp < h0) { k++; out.push(Math.round(h0 - B.hp)); } } await T.wait(700); return { k, lost: Math.round(1e6 - B.hp), out: out.slice(0, 4), dmg: Math.round(s.dmg) };`);
    const none = await wall([], 4), seek = await wall([['h_myth', 1]], 3), back = await wall([['o_ricochetwall', 1]], 40);
    check(none.lost === 0, `into a wall, no boon: nobody (${JSON.stringify(none)})`);
    check(seek.k === 3, `追尾弾 finds the foe each time (${JSON.stringify(seek)})`);
    check(back.k >= 3 && back.k <= 26, `壁跳ね comes back to it about three times in ten (${JSON.stringify(back)})`);
    const met = await shot([['h_myth', 1]]);
    check(met.a > 0 && met.b === 0, `追尾弾: not for a round that struck (${JSON.stringify(met)})`);
    const life = await J("const P = T.clear([]); P.hp = 60; const m = P.stats.maxHp; P.addBuff('d_bloodpact'); return { hp: P.hp, was: 60, more: P.stats.maxHp - m };");
    check(life.more > 0 && Math.abs(life.hp - 60 - life.more) < 0.6, `溢れる生命 gives the health it adds (${JSON.stringify(life)})`);
    const rings = await J("const P = T.clear([['z_blades', 1]]); P.bladesT = 6; const f = T.wall.d, a = P.pos.clone().addScaledVector(f, 1.9), A = T.foe(a.x, a.y, a.z); let own = 0, skill = 0, l1, l2; for (let i = 0; i < 60; i++) { await T.wait(50); if (A._bladeT !== l1) { own++; l1 = A._bladeT; } if (A._bladeS !== l2) { skill++; l2 = A._bladeS; } } P.bladesT = 0; return { own, skill };");
    check(rings.own >= 2 && rings.skill >= 2, `浮かぶ剣 and 回転刃 each by its own clock (${JSON.stringify(rings)})`);
    check(!p.errs.length, 'no errors ' + p.errs.join(' | ').slice(0, 300));
  } catch (e) { fails.push(String(e)); console.error(e); } finally { ch.close(); srv.close(); }
  console.log(fails.length ? `FAILED ${fails.length}` : 'ALL OK'); process.exit(fails.length ? 1 : 0);
})();
