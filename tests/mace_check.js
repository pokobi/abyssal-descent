'use strict';
// 盾＆メイス (js/mace.js, js/melee.js) with no page: three light blows, the third striking all within 2 m of where it lands; a light blow from
// behind the raised shield at 60%; the heavy blow up to twice as hard for what the shield stopped; silver on the undead; the crozier's wave.
//   node tests/mace_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P, W = G.weapons, C = G.combat, I = G.input, V3 = H.THREE.Vector3;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
const near = (a, b, e) => Math.abs(a - b) <= (e || 0.02);
try {
  P.cls = 'priest'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun();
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
  arm('m_mace'); const a = put(plain.id, 1.6, 0), b = put(plain.id, 1.6, 1.9); b.yaw = 0;
  const n = [1, 2, 3].map(() => { const h = blow(); return [h.length, h[0] ? h[0].d : 0, new Set(h.map((x) => x.e)).size, W.ms.step]; });
  console.log(JSON.stringify(n)); check(n[0][1] > 0 && n[0][3] === 1 && n[1][3] === 2 && n[2][3] === 3, 'three light blows in turn'); check(n[0][2] <= n[2][2] && n[2][2] === 2, 'the third strikes one beside as well');
  run(2); const free = blow()[0].d; run(2); keys.reload = true; run(0.4); const g = W.guarding(), gh = blow(); check(g && gh.length && near(gh[0].d / free, 0.6), `from behind the shield x${gh.length ? (gh[0].d / free).toFixed(2) : '-'}`); keys.reload = false; run(1.5);
  const h0 = blow(true)[0].d; run(1); G.Mace.store(1); const h1 = blow(true)[0].d; run(1); const h2 = blow(true)[0].d; check(near(h1 / h0, 2) && near(h2 / h0, 1), `the heavy blow x${(h1 / h0).toFixed(2)} once full, then x${(h2 / h0).toFixed(2)}`); run(1);
  G.enemies.list.length = 0; arm('m_silvermace'); run(1); const u = put(undead.id, 1.6, 0), su = blow()[0].d; G.enemies.list.length = 0; run(2); put(plain.id, 1.6, 0); const sp = blow()[0].d; check(near(su / sp, 1.5), `silver on the undead x${(su / sp).toFixed(2)}`);
  G.enemies.list.length = 0; arm('m_crozier'); run(2); put(plain.id, 1.8, 0); const back = put(plain.id, -4, 0), far = put(plain.id, -7, 0); const t = blow(true), hb = t.filter((x) => x.e === back); check(hb.length === 1 && near(hb[0].d / t[0].d, 0.5) && !t.some((x) => x.e === far), `the wave: one behind at x${hb.length ? (hb[0].d / t[0].d).toFixed(2) : '-'}, none past 5 m`);
  G.enemies.list.length = 0; arm('m_mace'); run(1); put(plain.id, 1.6, 0); G.Mace.store(1); const kept = G.Mace.stored(); G.game.area++; const over = G.Mace.stored(); G.game.area--; W.stopSwing(); arm('m_flange'); const other = G.Mace.stored(); G.Mace.store(1); G.Mace.clear(); check(kept === 1 && over === 1 && other === 0 && G.Mace.stored() === 0, 'what is stored: kept into the next area, gone with another mace, and as a bout begins');
  { const d = P.melee; G.Mace.store(1); I.mpressed[2] = I.mouse[2] = true; run(0.1); I.mouse[2] = false; W.stopSwing(); run(0.3); check(P.melee === d && G.Mace.stored() === 1, 'a heavy blow cut short in its wind-up spends nothing'); }
  Math.random = rnd;
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
