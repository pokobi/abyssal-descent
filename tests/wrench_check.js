'use strict';
// 大型レンチ (js/wrench.js, js/melee.js) with no page: three light blows in turn, a machine in the way mended (the heavy blow more), the ram of
// 油圧レンチ, 分解 of 造船所の大スパナ, and that all five have a shape, a rest and their own line of text.
//   node tests/wrench_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P, W = G.weapons, C = G.combat, I = G.input, V3 = H.THREE.Vector3;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
const near = (a, b, e) => Math.abs(a - b) <= (e || 0.02);
try {
  P.cls = 'soldier'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun();
  I.mouse = [false, false, false]; I.mpressed = [false, false, false]; const keys = {}; I.down = (k) => !!keys[k];
  G.enemies.list.length = 0; G.enemies.inRadius = (p, r) => G.enemies.list.filter((e) => e.alive && e.pos.distanceTo(p) < r + e.radius); C.openTo = () => true;
  P.yaw = 0; P.pitch = 0; P.stats.critChance = 0; const rnd = Math.random; Math.random = () => 0.999;
  const f = P.forward ? P.forward() : new V3(0, 0, -1), side = new V3(-f.z, 0, f.x);
  const hits = []; C.damageEnemy = (e, d, i) => { hits.push({ e, d, i: i || {} }); return d; };
  const put = (def, a, s) => { const e = G.enemies.spawn(G.ENEMY_BY_ID[def], 1, P.pos.clone().addScaledVector(f, a).addScaledVector(side, s), {}); e.pos.copy(P.pos).addScaledVector(f, a).addScaledVector(side, s); e.centerRef = e.pos; e.radius = 0.4; e.shield = 0; e.hp = e.maxHp = 1e6; e.burrowed = e.untargetable = false; return e; };
  const undead = G.ENEMIES.find((d) => d.undead && !d.boss), plain = G.ENEMIES.find((d) => !d.undead && !d.boss && !d.fly);
  const arm = (id) => { P.melee = G.weapons.makeMelee ? G.weapons.makeMelee(id) : Object.assign({}, P.melee, { id, def: G.MELEE_BY_ID ? G.MELEE_BY_ID[id] : G.MELEE.find((m) => m.id === id) }); P.recalc(); P.stats.critChance = 0; };
  G.ItemAnim.hand = null; // (no hands are drawn here)
  P.meleeMode = true; P.wIdx = 2; W.switchT = 0; let clock = 0;
  const run = (s) => { for (let i = 0; i < s * 60; i++) { G.game.time += 1 / 60; clock += 1 / 60; W.updateMeleeMode(1 / 60); I.mpressed = [false, false, false]; } };
  const blow = (heavy) => { hits.length = 0; const b = heavy ? 2 : 0; I.mpressed[b] = I.mouse[b] = true; run(0.05); I.mouse[b] = false; run(heavy ? 1.6 : 0.55); return hits.slice(); };
  const IDS = ['m_wrench', 'm_monkey', 'm_chainwrench', 'm_hydwrench', 'm_spanner'], defs = IDS.map((k) => G.MELEE_BY_ID[k]);
  check(defs.every((d) => d && d.mcat === 'blunt' && G.Wrench.is(d)), 'the five are there, struck with as blunt things'); check(!G.Wrench.is(G.MELEE_BY_ID.m_hammer), 'a hammer is none of them');
  check(new Set(defs.map((d) => d.rarity)).size === 5, 'one of each grade'); check(defs.every((d) => G.armPoints(d).some((p) => /修理/.test(p.text || p[1] || JSON.stringify(p)))), 'each tells that it mends');
  arm('m_wrench'); const mends = []; G.Engineer = Object.assign({}, G.Engineer, { wrench: (o, d, r, h) => { mends.push([r, h]); return 1; } });
  const n = [1, 2, 3, 4].map(() => { blow(); return W.ms.step; }); console.log(JSON.stringify(n)); check(n.join() === '1,2,3,1', 'three light blows in turn, then the first again');
  check(mends.length === 4 && mends.every((m) => !m[1] && m[0] > 2.5), `each asks for a machine to mend (${mends.length})`); run(1.5); blow(true); check(mends.length === 5 && mends[4][1] === true, 'the heavy one as well');
  const a = put(plain.id, 1.6, 0); run(1); const l = blow()[0].d; run(1.5); const h = blow(true)[0].d; check(near(h / l, defs[0].heavy[0]), `heavy x${(h / l).toFixed(2)}`);
  G.enemies.list.length = 0; arm('m_hydwrench'); run(1.5); const p1 = put(plain.id, 1.6, 0), p2 = put(plain.id, 3.9, 0), p3 = put(plain.id, 8, 0); const pr = blow(true), on = (e) => pr.filter((x) => x.e === e); check(on(p2).length === 1 && !on(p3).length && near(on(p2)[0].d / pr[0].d, 0.5), `the ram: ${on(p1).length} ${on(p2).length} ${on(p3).length}`);
  G.enemies.list.length = 0; arm('m_spanner'); run(1.5); const s1 = put(plain.id, 1.6, 0); blow(); const d1 = s1.defDown && s1.defDown.m_spanner ? s1.defDown.m_spanner.v : 0; for (let i = 0; i < 7; i++) blow(); const d7 = s1.defDown.m_spanner.v; check(near(d1, 0.06, 0.001) && near(d7, 0.3, 0.001), `分解 ${d1} -> ${d7}`);
  Math.random = rnd;
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
