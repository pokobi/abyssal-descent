'use strict';
// 作業用ロボット (js/engrobot.js) with no page: in and out, its own health in your stead, the gun and the arm with their numbers, what the hands
// cannot do meanwhile, each of its eleven boons, a passage too narrow, another area, a death, and the word sent to the others.
//   node tests/engrobot_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P, W = G.weapons, A = G.abilities, C = G.combat, I = G.input, V = G.U.V;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
const near = (a, b, e) => Math.abs(a - b) <= (e || 0.02), F = 1 / 60;
try {
  const ER = G.EngRobot, UL = ER.UL, N = ER.N, w = () => G.world;
  P.cls = 'engineer'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun();
  C.damagePlayer = H.damagePlayer; G.enemies.inRadius = H.foes.inRadius; if (G.Arrival) G.Arrival.safe = () => false;
  I.mouse = [false, false, false]; I.mpressed = [false, false, false]; ER.hud = () => {}; ER.view = () => {}; ER.build = null;
  const sk = P.skills[0]; check(sk && sk.id === UL && P.melee.id === 'm_wrench', `the kit (${sk && sk.id}, ${P.melee.id})`);
  const Y = 300; w().addCollider(-80, Y - 2, -80, 80, Y, 80, { surf: 'stone' }); P.clampBounds = () => {}; if (w().killY > -40) w().killY = -40;
  const key = (d, h) => { H.K.down = new Set(d || []); H.K.hit = new Set(h || []); };
  const step = () => { H.frame(F); A.tickTasks(F); ER.tick(F); I.mpressed = [false, false, false]; };
  const run = (s, d) => { for (let i = 0; i < Math.round(s / F); i++) { key(d); step(); } key(); };
  const hits = []; C.damageEnemy = (e, d, i) => { hits.push({ e, d, i: i || {} }); return d; }; C.openTo = () => true; C.explode = (p, r, d, i) => { hits.push({ boom: 1, p: p.clone(), r, d, i }); };
  const shots = []; C.spawnProjectile = (o) => { shots.push(o); return o; };
  const boon = (...k) => { P.buffs.clear(); for (const id of k) P.buffs.set(`sk_${UL}_${id}`, 1); P._skm = null; P.recalc(); };
  const zero = (...k) => { ER.reset(); A.tasks.length = 0; key(); H.put(0, Y, 0); P.temps.clear(); P.yaw = 0; P.pitch = 0; P.dead = false; P.invulnT = 0; P.os = 0; boon(...k); P.hp = P.stats.maxHp; sk.cd = 0; hits.length = shots.length = 0; G.enemies.list.length = 0; I.mouse = [false, false, false]; for (let i = 0; i < 20; i++) step(); G.game.time += 5; };
  const plain = G.ENEMIES.find((d) => !d.boss && !d.fly && !d.undead);
  const foe = (a, s) => { const f = P.forward().setY(0).normalize(), at = P.pos.clone().addScaledVector(f, a).add(V(s || 0, 0, 0)), e = G.enemies.spawn(plain, 1, at, {}); e.pos.copy(at); e.spawning = 0; e.radius = 0.5; e.hp = e.maxHp = 1e9; e.shield = 0; e.hitW = [{ w: at.clone().add(V(0, 1.2, 0)), r: 1.2, part: 'body' }]; e.centerRef = at.clone().add(V(0, 1.2, 0)); e.centerPos = () => at.clone().add(V(0, 1.2, 0)); return e; };
  const ride = () => { A.cast(sk); run(N.in + 0.05); };
  const hurt = (d, i) => { P.invulnT = 0; return C.damagePlayer(d, Object.assign({ src: 'bullet' }, i || {})); };

  // ---- in, its time, out
  zero(); A.cast(sk); check(ER.riding() && ER.cur().max === 250 && near(ER.cur().T, 12) && sk.cd > 100, `in: health ${ER.cur() && ER.cur().max}, ${ER.cur() && ER.cur().T} s, cooldown ${sk.cd.toFixed(0)}`);
  run(1.5); check(near(P.size, 1.3, 0.02) && P.handsBlocked() && !P.handsBlocked('grapple'), `the body is ${P.size.toFixed(2)} times as large, the hands are taken, the grapple is not`);
  { let t = 1.5; while (ER.riding() && t < 20) { step(); t += F; } check(near(t, 12.85, 0.1), `down again after ${t.toFixed(2)} s`); run(1.5); check(near(P.size, 1, 0.01) && !P.temps.has(UL) && !P.handsBlocked(), 'as large as before, the hands free'); }
  zero(); ride(); A.cast(sk); check(!ER.riding(), 'the same key puts you down'); zero(); A.cast(sk); run(0.2); A.cast(sk); check(ER.riding(), 'but not while still climbing in');
  { zero(); ride(); const s2 = P.skills[1]; let went = false; const c0 = A.castUlt; A.castUlt = () => { went = true; }; if (s2) A.cast(s2); A.castUlt = c0; check(!went && ER.riding(), 'another skill waits'); }
  // ---- what it takes
  zero(); ride(); { const h = P.hp, r = hurt(50); check(P.hp === h && r === 0 && ER.cur().hp < 250 && ER.cur().hp >= 180, `a blow goes to the machine (${ER.cur().hp.toFixed(0)} left), none to you`); const h2 = ER.cur().hp; hurt(9, { src: 'dot', fixed: true }); check(near(ER.cur().hp, h2 - 9, 0.1) && P.hp === h, 'a burn too'); }
  { const h = P.hp; hurt(5000); check(P.hp === h, 'the blow that breaks it goes no further'); run(0.05); check(!ER.riding() && P.hp === h && P.invulnT > 0.3, 'broken: you are put down, unhurt'); P.invulnT = 0; hurt(10); check(P.hp < h, 'and are hurt again after'); }
  // ---- the gun and the arm
  zero(); { const e = foe(12); ride(); hits.length = 0; I.mouse[0] = true; run(2); I.mouse[0] = false; const l = hits.filter((x) => x.e === e); check(near(l.length, 20, 2) && l.every((x) => near(x.d, 16, 0.01) && x.i.sk === UL && x.i.ult), `the gun: ${l.length} rounds in 2 s, ${l[0] && l[0].d} each`); }
  zero(); { I.mouse[0] = true; const e = foe(12); A.cast(sk); run(N.in + 0.4); check(!hits.length, 'a button held since before does not fire it'); I.mouse[0] = false; run(0.05); I.mouse[0] = true; run(0.3); I.mouse[0] = false; check(hits.length > 1, 'pressed anew it does'); }
  const press = () => { I.mpressed[2] = true; W.update(F); };
  zero(); { const a = foe(2.3), b = foe(5.6), c = foe(9); ride(); hits.length = 0; press(); run(1.2); const on = (e) => hits.filter((x) => x.e === e); check(on(a).length === 1 && on(b).length === 1 && !on(c).length && near(on(a)[0].d, 140, 0.1), `the arm: ${on(a)[0] && on(a)[0].d} within 4 m of where it lands, none past it`); }
  { const s0 = sk.lv; zero(); sk.lv = 5; ride(); const r = ER.cur(); console.log(`     level 5: gun ${r.gun.toFixed(0)}, arm ${r.dmg.toFixed(0)}, health ${r.max.toFixed(0)}`); check(r.gun > 16 * 2 && r.max > 250, 'its level tells on all three'); sk.lv = s0; }
  // ---- the eleven
  zero('x_plate'); ride(); check(near(ER.cur().max, 375), '追加装甲: health 375');
  zero('x_arm'); ride(); check(near(ER.cur().r, 5.6), '大型の腕: 5.6 m');
  zero('x_burn'); { foe(12); ride(); I.mouse[0] = true; run(0.5); I.mouse[0] = false; check(hits.length && hits.every((x) => x.i.burn), '焼夷機関砲: its rounds set alight'); }
  zero('x_flame'); { const e = foe(5.8, 1); const far = foe(9); ride(); hits.length = 0; press(); run(1); const l = hits.filter((x) => x.e === e && x.i.burn); check(l.length === 1 && near(l[0].d, 56, 0.1) && !hits.some((x) => x.e === far), `火炎放射器: ${l[0] && l[0].d} within 6 m`); }
  zero('x_eject'); { ride(); P.hp = 30; hurt(5000); run(0.05); check(near(P.hp, 30 + P.stats.maxHp * 0.3, 1.5), `緊急脱出: health ${P.hp.toFixed(0)}`); zero('x_eject'); ride(); P.hp = 30; A.cast(sk); check(P.hp < 35, 'none when you get down yourself'); }
  zero('x_salv'); { ER.tick(F); check(G.Engineer.gainK() === 1, '資源回収: as ever on foot'); ride(); check(G.Engineer.gainK() === 2, 'twice while you ride'); }
  zero('x_pod'); { foe(12); foe(14, 3); ride(); run(4.4); check(shots.length === 8 && near(shots[0].dmg, 64, 0.1) && shots[0].explode === 2, `ミサイルポッド: ${shots.length} in 4.4 s, ${shots[0] && shots[0].dmg} each`); }
  zero('x_twin'); ride(); check(near(ER.cur().gun, 24, 0.01), '二門目: 24 a round');
  zero('x_field'); { let n = 0, up = G.Engineer.upgradeNear; G.Engineer.upgradeNear = (p, r) => { n++; check(r === 15, 'within 15 m'); return 0; }; ride(); check(n === 1, '現地改造: once, as you are in'); G.Engineer.upgradeNear = up; }
  zero('x_boom'); { ride(); A.cast(sk); const b = hits.filter((x) => x.boom); check(b.length === 1 && b[0].r === 8 && near(b[0].d, 560, 0.1), `突撃自爆: ${b[0] && b[0].d} within ${b[0] && b[0].r} m`); }
  zero('x_auto'); { const e = foe(12); ride(); A.cast(sk); check(!ER.riding() && ER.bot(), '自動操縦: it goes on'); hits.length = 0; const p0 = ER.bot().pos.clone(); let t = 0; while (ER.bot() && t < 12) { step(); t += F; } check(near(t, 8, 0.1), `for ${t.toFixed(1)} s`); const l = hits.filter((x) => x.e === e); check(l.length > 40, `${l.length} blows struck`); zero('x_auto'); ride(); hurt(5000); run(0.05); check(!ER.bot(), 'not when it was broken'); }
  // ---- where it could go wrong
  zero(); { ride(); run(1); const w0 = w(); w0.addCollider(-3, Y, -8, -0.42, Y + 4, -2); w0.addCollider(0.42, Y, -8, 3, Y + 4, -2); w0.addCollider(-3, Y + 1.95, -8, 3, Y + 4, -2); run(2.2, ['forward']); check(P.pos.z < -4, `through a gap 0.84 m wide and 1.95 m high (z ${P.pos.z.toFixed(1)}, size ${P.size.toFixed(2)})`); }
  zero(); { ride(); G.game.area++; run(0.05); check(!ER.riding() && !P.temps.has(UL) && !P.grow, 'another area: out of it, nothing left'); G.game.area--; }
  zero('x_boom'); { ride(); P.dead = true; run(0.05); check(!ER.riding() && !hits.some((x) => x.boom), 'a death: out of it, no blast'); P.dead = false; }
  zero(); { P.temps.set(UL, { t: 9, max: 12, mods: {} }); run(0.05); check(!P.temps.has(UL), 'a save halfway: what is left of its time goes'); }
  zero(); { check(ER.word() === undefined, 'nothing said on foot'); ride(); hurt(100); const o = ER.word(); check(o[0][0] === 1 && o[0][1] === 1 && o[0][2] < 1 && o[0].length === 6 && JSON.stringify(o).length < 60, `the word: ${JSON.stringify(o)}`); A.cast(sk); check(ER.word()[0][0] === 2, 'and that it is over'); G.game.time += 1; check(ER.word() === undefined, 'then nothing'); }
  const D = A.effInfo(sk); check(Array.isArray(D) && D.length === 2, 'its two other numbers on the status screen');
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
