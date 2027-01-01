'use strict';
// 技師 (js/engineer.js) with no page: スクラップ, the six machines and their numbers at Lv 1/5/10/15, making them better, taking them up, whom the
// foes go for, the wall, the six joined pairs, the 秘伝, the skill's own boons, the save.
//   node tests/engineer_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P, W = G.weapons, A = G.abilities, C = G.combat, I = G.input, V3 = H.THREE.Vector3;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); }; }
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
const near = (a, b, e) => Math.abs(a - b) <= (e === undefined ? 0.01 : e);
try {
  const EN = G.Engineer, CL = G.Classes, E = G.enemies, S = CL.state;
  P.cls = 'engineer'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun();
  I.mouse = [false, false, false]; I.mpressed = [false, false, false];
  EN.hud = () => {}; G.EngFx = null;
  const sk = P.skills[1], w = G.world;
  check(sk.id === 'sk_build' && P.skills[0] && P.skills[0].id === 'ult_robot' && P.melee.id === 'm_wrench' && P.weapon.id === 's_wasp' && P.stats.maxHp === 100, `the kit: ${P.skills.map((s) => s && s.id)}, ${P.melee.id}, ${P.weapon.id}`);
  let skmod = null; const tick = (s) => { for (let i = 0; i < Math.max(1, Math.round(s * 60)); i++) { G.game.time += 1 / 60; EN.tick(1 / 60); } };
  const mod = (o) => { skmod = P._skm = { sk_build: new Proxy(o, { get: (t, k) => t[k] || 0 }) }; }, clear = () => { for (const m of EN.list.slice()) EN.drop(m, 'gone'); };
  const lv0 = sk.lv, lv = (n) => { sk.lv = n - 1; };
  E.inRadius = (p, r) => E.list.filter((x) => x.alive && x.pos.distanceTo(p) < r);
  E.nearest = (p, r, not) => { let b = null, d = r; for (const e of E.list) { if (!e.alive || (not && not.has && not.has(e))) continue; const q = e.pos.distanceTo(p); if (q < d) { d = q; b = e; } } return b; };
  // (one spot of open floor to build on: the page-less world's own walls are not what is looked at here)
  if (G.Arrival) G.Arrival.safe = () => false; const at = P.pos.clone(); w.los = () => true; w.floorBelow = () => at.y; w.boxFree = () => true; w.raycast = () => null; w.interactables = []; w.exits = []; w.query = () => [];
  const spotAt = (id, x, z, rot) => EN.spot(id, rot || 0, { p: new V3(at.x + x, at.y, at.z + z), ok: true });
  const set = (id, x, z) => { S().scrap = 200; EN.choose(id); EN.perform(sk, spotAt(id, x, z)); tick(0.3); return EN.list[EN.list.length - 1]; };
  // ---- スクラップ ----
  P._cs = null; check(EN.scrap() === 100 && EN.max() === 200, '100 of 200 as a run begins');
  CL.onKill({}, {}); check(EN.scrap() === 110, 'a kill: 10'); CL.onKill({ elite: true }, {}); check(EN.scrap() === 140, 'an elite: 30'); CL.onKill({ boss: true }, { engG: 1 }); check(EN.scrap() === 170, 'a boss, felled by a machine: 30');
  EN.gain(99); check(EN.scrap() === 200, 'never past the most');
  const ids = ['en_salvage', 'en_thrift', 'en_belt', 'en_rack', 'en_strip', 'en_stock'], pool = () => G.game.buffPool().filter((b) => ids.includes(b.id)).length, n0 = pool(); P.cls = 'soldier'; const n1 = pool(); P.cls = 'engineer';
  check(n0 === 6 && n1 === 0, `its six boons: offered to a 技師 alone (${n0}, ${n1})`);
  const with1 = (id, f) => { P.buffs.set(id, 1); P.recalc(); f(); P.buffs.delete(id); P.recalc(); };
  with1('en_salvage', () => { S().scrap = 0; CL.onKill({}, {}); check(EN.scrap() === 14, '廃品回収: 14'); }); with1('en_thrift', () => check(EN.price('gun') === 30 && EN.upCost({ up: 0 }) === 23, '節約: 40 -> 30')); with1('en_rack', () => check(EN.max() === 300, '大型荷台: 300')); with1('en_belt', () => { P.buffs.set('en_rack', 1); check(EN.max() === 350, '工具ベルト + 大型荷台: 350'); P.buffs.delete('en_rack'); check(EN.max() === 250, '工具ベルト: 250'); });
  { S().scrap = 150; P.addBuff('en_rack'); check(EN.scrap() === 250 && G.BUFF_BY_ID.en_rack.rarity === 'rare', `大型荷台 taken: 150 -> ${EN.scrap()}`); P.buffs.delete('en_rack'); P.recalc(); S().scrap = 100; }
  // ---- the numbers by level ----
  const T = { 1: [0.3, 60, 300, 0.2, 0.15, 40], 5: [0.4, 105, 420, 0.28, 0.21, 37], 10: [0.525, 211, 570, 0.38, 0.285, 33], 15: [0.65, 425, 720, 0.48, 0.36, 29] };
  for (const L in T) { lv(+L); const q = EN.supply(sk, 0), t = T[L]; check(near(EN.share(sk, 0), t[0]) && near(EN.fenceDps(sk, 0), t[1], 1) && near(EN.hpOf('wall', sk, 0), t[2], 1) && near(q.rel, t[3]) && near(q.cd, t[4]) && EN.price('gun') === t[5], `Lv${L}: 銃座 ${(EN.share(sk, 0) * 100).toFixed(1)}%, 柵 ${EN.fenceDps(sk, 0).toFixed(0)}, 防壁 ${EN.hpOf('wall', sk, 0)}, 補給機 +${(q.rel * 100).toFixed(0)}% / +${(q.cd * 100).toFixed(0)}%, cost ${EN.price('gun')}`); }
  lv(1);
  // ---- setting down, making better, taking up ----
  for (const k of EN.KINDS) { clear(); const m = set(k.id, 0, -4); check(m && m.k === k.id && EN.scrap() === 200 - k.cost && m.hp === k.hp && sk.cd === 0, `${k.name}: ${k.cost}, HP ${m && m.hp}`); }
  clear(); { const f = set('fence', 0, -4); check(f.len === 8, '電気柵: 8 m'); mod({ x_long: 1 }); clear(); check(set('fence', 0, -4).len === 14, '延長ケーブル: 14 m'); mod({}); }
  clear(); { const m = set('gun', 0, -4); S().scrap = 100; check(EN.upgrade(m) && m.up === 1 && EN.scrap() === 70 && near(EN.share(sk, 1), 0.4) && EN.upgrade(m) && EN.scrap() === 30 && near(EN.share(sk, 2), 0.5) && !EN.upgrade(m), '改造: 30, then 40, and no more; 40% -> 50%'); check(EN.recover(m) === 55 && EN.scrap() === 85 && !EN.list.length, '回収: half of 110');
    const b = set('gun', 0, -4); S().scrap = 0; with1('en_strip', () => check(EN.recover(b) === 32, '分解上手: 80%')); }
  { const w1 = set('wall', 0, -4); EN.upgrade(w1, true); check(near(w1.max, 450, 1), '防壁 made better: +50% HP'); const q = EN.supply(sk, 2); check(near(q.rel, 0.3) && near(q.cd, 0.25) && near(EN.fenceDps(sk, 2), 90) && EN.pullIv(2) === 3 && near(EN.jumpH(2), 6), 'the others: +5% each, +25%, -1 s, +25% each'); clear(); }
  { S().scrap = 20; EN.choose('gun'); check(!A.ready(sk) && EN.perform(sk, spotAt('gun', 0, -4)) === false && EN.scrap() === 20, 'not enough: nothing spent'); EN.choose('jump'); check(A.ready(sk), 'a cheaper one still'); }
  { set('fence', 0, -3); set('fence', 0, -4.5); set('supply', 3, 3); set('jump', -3, 3); check(EN.list.length === 3 && near(EN.list[0].pos.z, at.z - 4.5), 'four: the oldest is taken up'); set('gun', 0, 5); set('gun', 4, -2); check(EN.list.filter((m) => m.k === 'gun').length === 1 && EN.list.length === 4, 'one 銃座 beside them'); clear(); }
  { const a0 = w.boxFree; w.boxFree = () => false; check(!spotAt('gun', 0, -4).ok, 'not within a wall'); w.boxFree = a0; const f0 = w.floorBelow; w.floorBelow = (x) => (x > at.x + 0.2 ? at.y - 3 : at.y); check(!spotAt('gun', 0, -4).ok, 'nor over an edge'); w.floorBelow = f0; w.raycast = (o, d, m) => (m > 1 ? { t: 1.5, normal: new V3(), point: o.clone() } : null); check(near(spotAt('fence', 0, -4).len, 2.9, 0.2), 'a 柵 between two walls 3 m apart fits itself to them'); w.raycast = () => null; }
  // ---- 銃座 ----
  const foe = (x, z) => { const e = E.spawn(G.ENEMY_BY_ID.skeleton_normal, 1, new V3(at.x + x, at.y, at.z + z), {}); e.centerRef = e.pos; e.centerPos = () => e.pos.clone().setY(e.pos.y + 1); e.radius = 0.5; e.height = 1.8; e.burrowed = e.untargetable = false; e.unseen = false; e.shield = 0; e.hp = e.maxHp = 1e6; e.pos.set(at.x + x, at.y, at.z + z); if (!E.list.includes(e)) E.list.push(e); return e; };
  E.list.length = 0; const e = foe(0, -12), away = () => { e.pos.set(at.x + 300, at.y, at.z); }, back = () => { e.pos.set(at.x, at.y, at.z - 12); e.vel.set(0, 0, 0); };
  E.raycastAll = (o, d, m, ex) => E.list.filter((x) => x.alive).map((x) => ({ e: x, t: x.pos.distanceTo(o), part: 'body' })).filter((h) => h.t <= m && !(ex && ex.has(h.e))).sort((a, b) => a.t - b.t); E.raycast = () => null;
  { const rc = P.recalc; P.recalc = function () { const r = rc.apply(P, arguments); P.stats.critChance = 0; if (skmod) P._skm = skmod; return r; }; P.recalc(); }
  const dealt = (s) => { e.hp = 1e6; tick(s); return 1e6 - e.hp; }, shots = (m, s) => { const n = m.shots || 0; tick(s); return (m.shots || 0) - n; };
  clear(); tick(0.1); const w0 = P.weapons[0], st = Object.assign({}, W.stats(w0));
  { const m = set('gun', 0, -4); tick(1); e.hp = 1e6; m.mag = 1e9; const n = shots(m, 5), one = (1e6 - e.hp) / Math.max(1, n); check(near(n / 5, st.rpm / 60, 1) && one / st.dmg > 0.2 && one / st.dmg < 0.32, `銃座: ${(n / 5).toFixed(1)} a second (the gun ${(st.rpm / 60).toFixed(1)}), ${(one / st.dmg * 100).toFixed(0)}% a shot`);
    m.mag = 1; tick(0.3); check(m.rel > 0 && near(m.rel0, st.reload, 0.05), `empty: it reloads by itself (${m.rel0} s, the gun ${st.reload})`); tick(st.reload + 0.1); check(!(m.rel > 0) && m.mag > 1, 'and goes on');
    P.weapons[0] = W.make('g_breacher'); tick(0.2); check(m.w.def.id === 's_wasp', 'another gun taken in hand: it keeps its own'); P.weapons[0] = w0;
    e.pos.z = at.z - 40; tick(1); check(shots(m, 1) === 0, 'nothing past 20 m'); back();
    P.perks = ['engineer_1b']; check(near(EN.share(sk, 0), 0.42) && near(EN.hpOf('gun', sk, 0), 200), '最高傑作: x1.4, HP x2'); P.perks = ['engineer_1a']; check(near(EN.share(sk, 0), 0.225) && EN.guns() === 2, '量産: two, 75% each'); P.perks = [];
    const of = (a) => (G.WEAPONS.find((x) => x.arch === a) || {}).id;
    for (const id of ['g_breacher', 'b_triad', of('rocket'), of('gl'), of('minigun'), of('flamer') || of('flame'), of('rail'), of('sniper'), of('crossbow')]) {
      if (!id) { check(false, 'no such gun'); continue; } clear(); P.weapons[0] = W.make(id); const pj0 = C.spawnProjectile; let pj = 0; C.spawnProjectile = function (o) { pj++; return pj0.call(C, o); }; const g = set('gun', 0, -4); e.hp = 1e6; const k = shots(g, 6); C.spawnProjectile = pj0; const s1 = W.stats(g.w.real); check(k > 0 && (s1.proj ? pj >= k : e.hp < 1e6), `${W.stats && P.weapons[0].def.name} (${P.weapons[0].def.arch}): ${k} shots, ${s1.proj ? pj + ' rounds in the air' : Math.round(1e6 - e.hp) + ' dealt'}`); }
    P.weapons[0] = w0; clear(); }
  { let hits = 0; const em = G.buffs.emit; G.buffs.emit = function (n) { if (n === 'onHit' || n === 'onShoot') hits++; return em.apply(this, arguments); }; const m = set('gun', 0, -4); tick(2); G.buffs.emit = em; check(m.shots > 0 && hits === 0, 'none of your own boons go off by it'); clear(); }
  // ---- 電気柵 ----
  { clear(); const m = set('fence', 0, -4), T = E.Enemy.prototype.target, hit = () => { const t = T.call(e); return t && t.ally ? (t.ally.hurt(10), true) : false; }; P.pos.set(at.x, at.y, at.z + 6); e.pos.set(at.x, at.y, at.z - 6); e._enZ = e._enH = undefined; e.spotT = 0; e._enB = null; e.hp = 1e6; tick(0.05); const h0 = m.hp;
    const got = hit(), d1 = 1e6 - e.hp; check(got && near(d1, 60, 1) && m.hp < h0, `a foe that strikes it from 2 m: ${d1.toFixed(0)} back`); hit(); tick(0.5); hit(); check(near(1e6 - e.hp, 60, 1), 'once a second'); tick(0.6); hit(); check(near(1e6 - e.hp, 120, 1), 'and again after one');
    e.pos.z = at.z - 4; tick(0.02); check(near(1e6 - e.hp, 120, 1), 'walked into it at once: not twice over'); tick(1.5); const d2 = 1e6 - e.hp; hit(); check(1e6 - e.hp === d2, 'nor while it burns in it'); e.pos.z = at.z - 14; tick(2); e.hp = 1e6; const t = { m, ally: null }; EN.bitten(m, e); check(e.hp === 1e6, 'nor one that shoots it from afar'); P.pos.copy(at); clear(); }
  { e.pos.set(at.x, at.y, at.z - 7); set('fence', 0, -4); e.pos.z = at.z - 4; e._enZ = null; e.hp = 1e6; tick(0.01); check(near(1e6 - e.hp, 60, 1), `電気柵, touched: ${(1e6 - e.hp).toFixed(0)}`); tick(1.1); const d = dealt(4) / 4; check(near(d, 60, 5), `then ${d.toFixed(0)} a second`); set('fence', 1, -4.1); const d2 = dealt(4) / 4; check(EN.list.length === 2 && near(d2, 60, 5), `two over one another: ${d2.toFixed(0)}`); e.pos.z = at.z - 7; tick(1); check(dealt(1) === 0, 'and nothing beside it'); clear(); }
  // ---- 補給機, ジャンプ台, 引き寄せ機 ----
  { away(); const m = set('supply', 0, -2), q = P.skills[0]; q.cd = 100; tick(2); check(near(P.stats.reloadSpeed, 0.2) && near(q.cd, 100 - 2 * 0.15, 0.03), `補給機: reload +${P.stats.reloadSpeed.toFixed(2)}, クールタイム ${(100 - q.cd).toFixed(2)} s more in 2 s`); P.pos.x += 9; tick(0.1); check(near(P.stats.reloadSpeed, 0), 'gone past 6 m'); P.pos.copy(at); mod({ x_over: 1 }); tick(0.6); check(m.n.r === 10, '過剰供給: 10 m'); mod({}); clear(); tick(0.1); q.cd = 0; }
  { const m = set('jump', 0, -1.5); P.pos.set(at.x, at.y, at.z - 1.5); P.grounded = true; P.crouching = true; P.vel.y = 0; tick(0.1); check(P.vel.y === 0, 'crouched: no jump'); P.sliding = true; P.vel.set(9, 0, -9); m.pT = 0; tick(0.01); check(near(Math.hypot(P.vel.x, P.vel.z), 20, 0.1) && near(P.vel.x, -P.vel.z, 0.01) && near(P.vel.y * P.vel.y / 44, 2.4, 0.5) && !P.sliding, `slid onto: ${Math.hypot(P.vel.x, P.vel.z).toFixed(1)} m/s the way one slid, ${(P.vel.y * P.vel.y / 44).toFixed(1)} m up`); P.vel.set(0, 0, 0); P.grounded = true; P.pos.set(at.x, at.y, at.z - 1.5); mod({ x_run: 1 }); tick(0.6); P.crouching = false; P.pos.y = at.y; m.pT = 0; tick(0.01); check(near(P.vel.y * P.vel.y / 44, 4, 0.8) && P.temps.has('en_run') && near(P.stats.dmg, 0.15), `ジャンプ台: ${(P.vel.y * P.vel.y / 44).toFixed(1)} m, 助走台 +15%`); mod({}); P.temps.clear(); P.recalc(); P.pos.copy(at); P.vel.set(0, 0, 0); P.grounded = true;
    e.pos.copy(m.pos); e.vel.set(0, 0, 0); e._enJ = 0; tick(0.01); check(Math.hypot(e.vel.x, e.vel.z) > 5, 'a foe on it is thrown'); e.boss = true; e.pos.copy(m.pos); e.vel.set(0, 0, 0); e._enJ = 0; tick(0.01); check(Math.hypot(e.vel.x, e.vel.z) < 0.01, 'not a guardian'); e.boss = false; clear(); }
  { E.pullTo = (x, d, s) => { x.pos.x += d.x * s; x.pos.z += d.z * s; return true; }; away(); const m = set('magnet', 0, -4); m.t = 0; e.pos.set(at.x + 6, at.y, at.z - 4); tick(0.7); check(e.pos.distanceTo(m.pos) < 2.5 && near(m.t, 5, 0.8), `引き寄せ機: 6 m -> ${e.pos.distanceTo(m.pos).toFixed(1)} m, the next in 5 s`); e.boss = true; m.t = 0; e.pos.set(at.x + 6, at.y, at.z - 4); tick(0.7); check(near(e.pos.distanceTo(m.pos), 6), 'not a guardian'); e.boss = false; mod({ x_mag: 1 }); check(EN.pullIv(0) === 3, '強力磁石: 3 s'); mod({}); clear(); }
  // ---- 防壁 ----
  { away(); const m = set('wall', 0, -4), sh = (z0, dz, dmg) => { const p = { owner: 'enemy', pos: new V3(at.x + 0.5, at.y + 1.2, at.z + z0), vel: new V3(0, 0, dz * 20), dmg, radius: 0.1 }; return [C.shotAt(p, 1, new V3(0, 0, dz), () => {}), p]; }; let r = sh(-4.5, 1, 10); check(r[0] && near(m.hp, 300 - 10 * C.ENEMY_DMG, 0.5) && near(r[1].pos.z, at.z - 4, 0.05), '防壁: a shot of theirs ends in it'); r = sh(-6, 1, 10); check(!r[0], 'one that is not there yet does not');
    e.pos.set(at.x, at.y, at.z - 5); e.vel.set(0, 0, 3); tick(0.05); e.pos.z = at.z - 3.8; tick(0.01); check(e.pos.z < at.z - 4.4, 'a foe that walks is held on its side'); const t = E.Enemy.prototype.target.call(e); check(t && t.ally && !t.isPlayer && near(t.pos.z, at.z - 4), 'and goes for the wall'); const h0 = m.hp; t.ally.hurt(50); check(near(m.hp, h0 - 50 * C.ENEMY_DMG), 'which it can break');
    let inn = 0; const sp = C.spawnProjectile; C.spawnProjectile = (o) => { if (o.owner === 'player') inn = o.dmg; return {}; }; mod({ x_mirror: 1 }); sh(-4.5, 1, 10); C.spawnProjectile = sp; check(inn === 30, '反射板: back at three times'); mod({ x_blow: 1 }); e.pos.set(at.x, at.y, at.z - 5); e.hp = 1e6; EN.hurt(m, 1e4); check(!EN.list.length && near(1e6 - e.hp, 180, 3), `自爆装置: ${Math.round(1e6 - e.hp)}`); mod({}); clear(); }
  { const m = set('gun', 0, -4); e.pos.set(at.x, at.y, at.z - 8); P.pos.set(at.x, at.y, at.z + 3); e.spotT = 0; e._enB = null; check(!!E.Enemy.prototype.target.call(e).ally, 'a foe nearer to the 銃座 goes for it'); P.pos.set(at.x, at.y, at.z - 7); e._enM = null; check(E.Enemy.prototype.target.call(e).isPlayer, 'nearer to you: for you'); P.pos.copy(at); clear(); }
  // ---- 不屈の城塞 draws over everything ----
  { clear(); away(); const m = set('gun', 0, -6), E = G.enemies, T = E.Enemy.prototype.target, e = Object.assign(Object.create(E.Enemy.prototype), { pos: m.pos.clone().setX(m.pos.x + 1), spotT: 0, aggroM: false, height: 1.8 }); P.pos.copy(at);
    check(T.call(e).isPlayer === false, 'beside the 銃座 a foe goes for it');
    const a0 = E.aimAt, inv = P.stats.invis, d = { pos: e.pos.clone(), t: 9, r: 15, got: new Set() }, me = () => { const r = T.call(e); return r.isPlayer && r.taunted && !r.invisible; }; P.temps.set('ult_bastion', { t: 9 });
    check(me(), '不屈の城塞: for you, over the 銃座'); C.decoys.push(d); check(me(), 'over a decoy'); E.aimAt = () => ({ pos: e.pos, isPlayer: false }); check(me(), 'over a beacon'); P.stats.invis = 1; check(me(), 'unseen too'); P.stats.invis = inv;
    e.pos.set(at.x + E.TAUNT + 1, at.y, at.z); check(!T.call(e).isPlayer, 'not from beyond its reach'); E.aimAt = a0; C.decoys.length = 0; P.temps.delete('ult_bastion'); clear(); }
  // ---- a guardian's blow (engblow.js): by its own shape, once, and nothing of it after the blow ----
  { clear(); away(); const m = set('gun', 0, -6), B = G.bosses.Boss.prototype, hd = (c) => Math.hypot(P.pos.x - c.x, P.pos.z - c.z), v0 = P.vel.clone(), b = Object.create(B); let pl = 0, thrown = 0; P.pos.copy(at);
    Object.assign(b, { dead: false, dmgScale: 1, act: {}, pos: m.pos.clone(), floorOf: () => 0 }); b.hurtPlayer = () => { pl++; };
    const c = m.pos.clone(), a = {}, blow = (r, late) => b.area(() => { if (!a.hit && hd(c) < r) { if (!late) a.hit = true; b.hurtPlayer(40, 'aoe', c); a.hit = true; thrown++; } }, a, 0, { hit: false });
    a.hit = false; blow(3); const d1 = m.max - m.hp; blow(3); check(near(d1, 40 * 0.6 * (C.ENEMY_DMG || 1), 0.1) && m.max - m.hp === d1 && !a.hit && !pl && !thrown, `a guardian's blow over the 銃座: ${d1.toFixed(0)}, once, none of it yours`);
    check(P.pos.distanceTo(at) < 0.001 && P.vel.distanceTo(v0) < 0.001 && !G.EngBlow.on && b.hurtPlayer(1) === undefined && pl === 1, 'and you are as you were'); m.hp = m.max; G.game.time += 1; const a2 = a; a2.hit = false;
    const o = {}; o.hit = false; const late = () => b.area(() => { if (!o.hit && hd(c) < 3) { b.hurtPlayer(40, 'aoe', c); o.hit = true; } }, o, 0, { hit: false }); late(); G.game.time += 1; late(); check(near(m.max - m.hp, d1, 0.1), 'one that marks it after the blow: once too');
    m.hp = m.max; G.game.time += 1; b.area(() => { if (hd(c) > 1 && hd(c) < 3) b.hurtPlayer(40); }); check(m.hp === m.max, 'beside its shape: none');
    b.hu = { s: 0 }; G.game.time += 1; const g1 = {}; g1.hit = false; b.area(() => { if (!g1.hit && hd(c) < 3) { g1.hit = true; b.hurtPlayer(40, 'aoe', c); } }, g1, 0, { hit: false }); check(near(m.max - m.hp, d1, 0.1), 'a great foe\'s shock: as a guardian\'s');
    m.hp = m.max; G.game.time += 1; const H = G.Hunt; if (H) { H.swapT = { ally: { m } }; b.area(() => { if (hd(c) < 3) b.hurtPlayer(40); }); H.swapT = null; check(m.hp === m.max, 'the one it goes for: not twice over'); }
    clear(); }
  // ---- the 銃座 a guardian goes for (engblow.js BS.gunFor) ----
  { clear(); away(); const m = set('gun', 0, -6), BS = G.bosses, r0 = Math.random, b = Object.assign(Object.create(BS.Boss.prototype), { dead: false, dmgScale: 1, act: null, pos: m.pos.clone().setX(m.pos.x + 2), parts: [{ pos: m.pos.clone() }], floorOf: () => 0 }); P.pos.copy(at);
    const ask = (v, had) => { b._hadAct = had; Math.random = () => v; try { return BS.gunFor(b, false); } finally { Math.random = r0; } };
    check(!ask(0.99, true) && !!ask(0, true) && !!ask(0.99, false) && !!BS.gunFor(b, true), 'a guardian goes for the 銃座, from one attack to the end of the next'); P.temps.set('ult_bastion', { t: 9 }); check(!ask(0, true), '不屈の城塞 goes before it'); P.temps.delete('ult_bastion');
    const q = ask(0, true), d0 = C.damagePlayer, c = m.pos.clone(); let got = 0; C.damagePlayer = (v) => { got += v; }; P.pos.copy(c).setX(c.x + 2); const me = P.pos.clone(), g = { hit: false }, back = C.standIn(q.ent.pos, q); BS.swapMerc = q;
    try { for (let i = 0; i < 3; i++) b.area(() => { if (!g.hit && Math.hypot(P.pos.x - c.x, P.pos.z - c.z) < 3) { g.hit = true; b.hurtPlayer(20, 'aoe', c); } }, g, 0, { hit: false }); } finally { BS.swapMerc = null; back(); C.damagePlayer = d0; }
    check(near(m.max - m.hp, 20 * (C.ENEMY_DMG || 1), 0.1) && near(got, 12, 0.1) && P.pos.distanceTo(me) < 0.001, `its blow: ${(m.max - m.hp).toFixed(0)} on the 銃座, ${got.toFixed(0)} of 20 on you beside it, once`);
    b.hu = { s: 0 }; check(!ask(0, true), 'a great foe has its own way'); P.pos.copy(at); clear(); }
  // ---- a foe's blow on a piece of ground (engblow.js): those in it, once a blow ----
  { clear(); away(); const m = set('gun', 0, -6), e = { alive: true, pos: m.pos.clone() }, you = { pos: P.pos, isPlayer: true }, c = m.pos.clone(), E = G.enemies, MV = G.FoeMoves, A = {}; let yours = 0;
    const fn = (t) => { if (!E.had(A, t) && Math.hypot(t.pos.x - c.x, t.pos.z - c.z) < 3) { E.got(A, t); if (t.ally) t.ally.hurt(50); else yours++; } };
    E.all(e, you, fn, { A }); check(near(m.max - m.hp, 37.5, 0.1) && !A.hit && !yours, `a foe's slam beside you: ${m.max - m.hp} of 50 on the 銃座, and you may still be struck`);
    G.game.time += 1; E.all(e, you, fn, { A }); check(near(m.max - m.hp, 37.5, 0.1), 'once a blow'); E.all(e, { pos: m.pos, isPlayer: false, ally: { m, hurt() {} } }, () => {}, {}); m.hp = m.max; G.game.time += 1;
    const B = {}; G.EngBlow.cur = e; for (let i = 0; i < 40; i++) { G.game.time += 0.05; MV.each(you, (t) => { if (Math.hypot(t.pos.x - c.x, t.pos.z - c.z) < 3 && MV.once(B, t)) t.ally ? t.ally.hurt(50) : yours++; }); } G.EngBlow.cur = null;
    check(near(m.max - m.hp, 37.5, 0.1) && !yours, 'a wave that lasts two seconds: once too'); clear(); }
  // ---- 大型レンチ ----
  { away(); const m = set('supply', 0, -2), o = new V3(at.x, at.y + 1.6, at.z), f = new V3(0, 0, -1); m.hp = 50; check(EN.wrench(o, f, 2.6, false) === 1 && near(m.hp, 62) && EN.wrench(o, f, 2.6, true) === 1 && near(m.hp, 92) && EN.wrench(o, new V3(0, 0, 1), 2.6, false) === 0, 'レンチ: 10%, 25%, and only what is before it'); clear(); }
  // ---- 合体 ----
  P.perks = ['engineer_2b'];
  { clear(); away(); const m = set('gun', 0, -4), sk2 = S(), ui = G.ui, s0 = ui.showInteract; let o = null; ui.showInteract = (q) => { o = q; }; m.hp = m.max / 2;
    EN.choose('fence'); const T = EN.way('fence'), hold0 = G.SkillCast.now; T.last = null; G.SkillCast.now = () => ({ on: true, sk, T }); const sp = EN.spot, by = (z) => () => sp('fence', 0, { p: new V3(at.x, at.y, at.z + z), ok: true }); EN.spot = by(-4);
    try { const q = T.spot(sk, { rot: 0 }); check(q.fuse === m && /合体　銃座＋電気柵/.test(T.tally()), `aimed over it: ${T.tally()}`); EN.prompt({ m }, { hit: () => false, down: () => false }); check(!!o && o.name === '銃座＋電気柵' && o.desc === EN.FUSED['gun+fence'] && /165\/220/.test(o.stats) && m.hp === m.max / 2 && EN.list.length === 1, `told before it is done: ${o && o.stats.replace(/<[^>]+>/g, ' ')}`);
      EN.spot = by(2); T.spot(sk, { rot: 0 }); check(T.near.length === 1 && /銃座に重ねると合体/.test(T.tally()), `beside it: ${T.tally()}`); o = null; EN.prompt({ m }, { hit: () => false, down: () => false }); check(o.name === '銃座', 'and the machine is told as ever'); } finally { EN.spot = sp; G.SkillCast.now = hold0; ui.showInteract = s0; T.last = null; }
    check(EN.KINDS.reduce((n, k) => n + EN.pairsOf(k.id).length, 0) === Object.keys(EN.FUSED).length * 2 && EN.pairsOf('gun').some((q) => q.k.id === 'supply' && q.say === 'リロードなし') && EN.KINDS.every((k) => EN.pairsOf(k.id).every((q) => q.say)), 'what each kind can be joined with'); clear(); }
  for (const [a, b, k] of [['fence', 'gun', 'gun'], ['gun', 'supply', 'gun'], ['gun', 'wall', 'gun'], ['magnet', 'fence', 'magnet'], ['fence', 'jump', 'jump'], ['wall', 'supply', 'wall']]) { clear(); away(); set(a, 0, -4); const m = set(b, 0, -4); back(); check(EN.list.length === 1 && m.k === k && m.f === (k === a ? b : a) && m.max === EN.BY[a].hp + EN.BY[b].hp && m.spent === EN.BY[a].cost + EN.BY[b].cost, `合体 ${a} + ${b}: one ${m.k} with ${m.f}, HP ${m.max}`);
    if (k === 'gun' && m.f === 'supply') { m.mag = 1; tick(6); check(!(m.rel > 0) && m.shots > 10, 'never reloads'); }
    if (k === 'gun' && m.f === 'fence') { let el = null; const d0 = G.Elem.preHit; G.Elem.preHit = function (x, i) { el = i.el; return d0.apply(this, arguments); }; tick(2); G.Elem.preHit = d0; check(el === 'volt', 'its rounds carry volts'); }
    if (k === 'gun' && m.f === 'wall') { m.ay = 0; const p = { owner: 'enemy', pos: new V3(at.x, at.y + 1.1, at.z - 5.2), vel: new V3(0, 0, 20), dmg: 10, radius: 0.1 }, h = m.hp; check(C.shotAt(p, 1, new V3(0, 0, 1), () => {}) && m.hp === h, 'a shot from the front does it no harm'); const p2 = { owner: 'enemy', pos: new V3(at.x, at.y + 1.1, at.z - 3.2), vel: new V3(0, 0, -20), dmg: 10, radius: 0.1 }; check(C.shotAt(p2, 1, new V3(0, 0, -1), () => {}) && m.hp < h, 'one from behind does'); }
    if (k === 'magnet') { m.t = 0; e.pos.set(at.x + 5, at.y, at.z - 4); e.hp = 1e6; tick(0.8); check(near(1e6 - e.hp, 120, 3), `drawn in, then ${Math.round(1e6 - e.hp)}`); }
    if (k === 'jump') { e.pos.copy(m.pos); e.hp = 1e6; e._enJ = 0; tick(0.01); check(near(1e6 - e.hp, 120, 3), `thrown, and ${Math.round(1e6 - e.hp)}`); }
    if (k === 'wall') { P.pos.set(at.x, at.y, at.z - 2.5); tick(0.1); check(near(P.stats.reloadSpeed, 0.2), 'behind it: reload +20%'); P.pos.copy(at); clear(); tick(0.1); } }
  check(EN.pairOf('gun', 'jump') === null && EN.pairOf('gun', 'gun') === null, 'no other pair'); clear();
  // ---- 自走式 ----
  P.perks = ['engineer_2a']; { away(); const m = set('gun', 0, -2); for (let i = 0; i < 40; i++) { P.pos.z += 0.4; P.grounded = true; tick(0.08); } tick(2); const d = m.pos.distanceTo(P.pos); check(d > 2 && d < 5.5, `自走式: after 16 m it is ${d.toFixed(1)} m behind`); const fb = w.floorBelow; w.floorBelow = () => at.y + 3; P.pos.y += 3; P.pos.z += 6; tick(3); check(m.pos.distanceTo(P.pos) < 5, 'and up after you'); w.floorBelow = fb; P.pos.copy(at); clear(); }
  P.perks = [];
  // ---- the skill's own boons ----
  for (const k of ['drum', 'volt', 'run', 'long', 'over', 'rate', 'pierce', 'mag', 'mend', 'blow', 'plate', 'focus', 'mirror', 'ready', 'chain', 'slot']) if (!G.BUFF_BY_ID['sk_sk_build_x_' + k]) check(false, 'boon x_' + k);
  check(!G.BUFF_BY_ID.sk_sk_build_cd && !G.BUFF_BY_ID.sk_sk_build_area && !!G.BUFF_BY_ID.sk_sk_build_dmg && !!G.BUFF_BY_ID.sk_sk_build_mastery, 'sixteen of them, 威力強化 and 習熟; none for a cooldown it has not');
  mod({ x_volt: 1 }); check(near(EN.fenceDps(sk, 0), 90), '高圧電流: x1.5'); mod({ x_plate: 1 }); check(near(EN.hpOf('supply', sk, 0), 180), '厚い鉄板: +50%'); mod({ x_slot: 1 }); check(EN.slots() === 5, '追加枠: 5'); { clear(); const say = (k) => { const T = EN.way(k); T.spot(sk, null); return T.tally() + '|' + T.warn(); }; const t0 = say('supply'); mod({}); set('supply', 0, -4); set('jump', 3, -4); const t1 = say('supply'); set('supply', -3, -4); const t2 = say('jump'), t3 = say('gun'); set('gun', 0, -8); const t4 = say('gun');
      check(t0 === '設置数 0/5|false' && t1 === '設置数 2/3|false' && /^設置数 3\/3　一番古い補給機を回収\|true$/.test(t2) && t3 === '銃座 0/1|false' && /^銃座 1\/1　一番古い銃座を回収\|true$/.test(t4), `as a place is chosen: ${[t0, t1, t2, t3, t4].join(' / ')}`); clear(); } mod({ dmg: 0.35 }); check(near(EN.share(sk, 0), 0.405) && near(EN.fenceDps(sk, 0), 81), '威力強化: both by 35%'); mod({ x_ready: 1 }); check(set('gun', 0, -4).up === 1, '改造済み'); clear();
  back(); { mod({ x_drum: 1 }); const m = set('gun', 0, -4); tick(0.1); check(m.top === 2 * st.mag, '予備弾倉: twice'); mod({ x_rate: 1 }); m.mag = 1e9; const n = shots(m, 5); check(near(n / 5, st.rpm / 60 * 1.3, 1), `連射機構: ${(n / 5).toFixed(1)} a second`); m.mag = 0; m.rel = 0; tick(0.1); check(near(m.rel0, st.reload / 1.3, 0.05), `and reloads in ${m.rel0.toFixed(2)} s (the gun ${st.reload})`);
    mod({ x_mend: 1 }); m.hp = 60; tick(5); check(near(m.hp, 70, 1), '自動修理: 2% a second'); mod({ x_pierce: 1 }); const e2 = foe(0, -14); m.mag = 1e9; tick(1); check(e2.hp < 1e6, '貫通弾: the one behind it too'); mod({}); e2.hp = 1e6; tick(1); check(e2.hp === 1e6, 'without it, not'); mod({ x_focus: 1 }); m.tg = null; EN._foc = e2; EN._focT = G.game.time; tick(0.3); check(m.tg === e2 && EN.focusOn(e2), '同時射撃: the one you shot'); E.list.splice(E.list.indexOf(e2), 1);
    mod({ x_chain: 1 }); const bl = [], ex = C.explode; C.explode = (p, r, v) => bl.push([r, v]); CL.onKill({ maxHp: 1000, centerPos: () => e.pos.clone(), pos: e.pos }, { engG: 1 }); C.explode = ex; check(bl.length === 1 && bl[0][0] === 3 && near(bl[0][1], 150), '誘爆装置: 3 m, 15%'); mod({}); clear(); }
  // ---- another player ----
  { away(); const r = foe(0, -5); r.rival = true; C.damageEnemy(r, 100, { src: 'skill', sk: 'sk_build' }); check(near(1e6 - r.hp, 50, 1), `to another player: half (${(1e6 - r.hp).toFixed(0)} of 100)`); G.game.bout = true; P.perks = ['engineer_1a']; check(EN.guns() === 1, 'and one 銃座'); G.game.bout = false; P.perks = []; E.list.splice(E.list.indexOf(r), 1); }
  // ---- the save, and the next area ----
  { set('gun', 0, -4); EN.upgrade(EN.list[0], true); set('fence', 3, -6); EN.list[0].hp = 77; S().scrap = 123; EN.choose('wall'); const o = JSON.parse(JSON.stringify(CL.keep())); clear(); P._cs = null; CL.back(o, 0); tick(0.05); const g = EN.list.find((m) => m.k === 'gun'), f = EN.list.find((m) => m.k === 'fence'); check(EN.scrap() === 123 && EN.cur().id === 'wall' && EN.list.length === 2 && g.up === 1 && g.hp === 77 && g.w.def.id === 's_wasp' && f.len === 8, 'a run taken up again: the store, the one chosen, both machines as they were');
    G.game.area++; tick(0.05); check(!EN.list.length && EN.scrap() === 123 + 20 + 15, `the next area: taken up by themselves (${EN.scrap()})`); with1('en_stock', () => { S().scrap = 50; G.game.area++; tick(0.05); check(EN.scrap() === 110, '朝の仕入れ: +60'); }); set('gun', 0, -4); EN.choose('gun'); CL.fresh(); check(EN.scrap() === 100 && EN.cur().id === 'gun', 'a lantern\'s restart: 100, the machine chosen kept'); G.game.area = 1; tick(0.05); check(!EN.list.length && EN.scrap() === 100, 'and nothing paid back for what stood before it'); }
  // ---- its tag: what it does now, and what the next step makes of it, as it then is ----
  for (const k of EN.KINDS.map((q) => q.id)) {
    const m = set(k, 3, -4), a = EN.rows(m), said = a.filter((r) => r[2] !== null).map((r) => r[2]); S().scrap = 200; EN.upgrade(m); const b = EN.rows(m);
    check(said.length > 0 && a.every((r, i) => (r[2] === null ? r[1] : r[2]) === b[i][1]), `${k}: ${a.map((r) => r[0] + ' ' + r[1] + (r[2] === null ? '' : ' > ' + r[2])).join(' / ')}`);
    EN.upgrade(m); check(EN.rows(m).every((r) => r[2] === null) && EN.rows(m).slice(-1)[0][1] === String(m.max), `${k} at its best: ${EN.rows(m).map((r) => r[0] + ' ' + r[1]).join(' / ')}`);
    let o = null; const s0 = G.ui.showInteract; G.ui.showInteract = (q) => { o = q; }; P.crouching = false; EN.prompt({ m }, { hit: () => false, down: () => false }); G.ui.showInteract = s0; check(o && /en-r/.test(o.stats) && !/undefined|NaN/.test(JSON.stringify(o)), `${k}: told on its tag`);
    EN.recover(m);
  }
  // ---- turned before it is set down: an eighth with the sights' button, 15 degrees with the wheel, all the way round ----
  {
    const SC = G.SkillCast, I = G.input, near = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.002, seen = new Set();
    check(near(spotAt('wall', 0, -4, 0.7).yaw, P.yaw + 0.7), 'a wall stands at any angle');
    if (SC && SC.now) {
      S().scrap = 200; EN.choose('wall'); P.skills[0] = sk; sk.cd = 0; const aim0 = SC.aimAt; SC.aimAt = () => ({ p: new V3(at.x, at.y, at.z - 4), ok: true });
      const T = G.Engineer.way('wall'), h0 = P.handsBlocked; P.handsBlocked = null; SC.take(sk, 0, T); const s = SC.now(); check(!!s && s.on, 'in hand');
      const step = (right, wheel) => { G.game.frameN = (G.game.frameN | 0) + 1; I.mpressed[2] = right; I.wheel = wheel; G.abilities.update(1 / 60); I.mpressed[2] = false; I.wheel = 0; };
      if (s && s.on) {
        for (let i = 0; i < 8; i++) { step(true, 0); const q = SC.now(); if (q) seen.add(Math.round(q.rot * 180 / Math.PI) % 360); }
        check(seen.size === 4, `the button: four ways (${[...seen].join(' ')})`);
        const r0 = SC.now() ? SC.now().rot : 9; step(false, -1); check(SC.now() && near(SC.now().rot, (r0 + Math.PI / 2) % (2 * Math.PI)), 'the wheel: a quarter'); step(false, 1); step(false, 1); check(SC.now() && near(SC.now().rot, (r0 + Math.PI * 1.5) % (2 * Math.PI)), 'and back'); check(SC.wheels(), 'the wheel is its own while it is in hand');
        const y = P.yaw + SC.now().rot, n0 = EN.list.length; SC.loose(); tick(0.3); const m = EN.list[EN.list.length - 1]; check(EN.list.length > n0 && m.k === 'wall' && near(m.yaw, y), 'set down as it was shown'); check(!SC.wheels(), 'and the wheel is the weapons\' again');
      }
      SC.aimAt = aim0; P.handsBlocked = h0;
    } else check(false, 'no SkillCast here');
  }
  P.cls = 'soldier'; P._cs = null; tick(0.1); check(!EN.is() && EN.perform(sk) === false, 'no one else can');
  sk.lv = lv0;
} catch (e) { console.log(e.stack); bad++; }
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
