'use strict';
// 擲弾兵's kit with no page: サッチェルチャージ (js/satchel.js: the throw, the three seconds, the blast and who is in it, its four boons, its
// strength by level), 磁力弾's damage by what it catches (js/abilities.js A.magBlast), 感圧信管 (js/combat.js C.LAID: laid, six at most, set off
// by what comes near), 基礎HP and where 絨毯爆撃 is had (js/classes.js, js/meta.js).
//   node tests/satchel_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P, A = G.abilities, C = G.combat, W = G.weapons, V = G.U.V, ID = 'ult_satchel';
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; }, near = (a, b, e) => Math.abs(a - b) <= e;
try {
  // who has what
  const M = G.Meta; try { if (M.init) M.init(); } catch (e) { /* no page */ }
  const c = G.Classes.LIST.find((q) => q.id === 'grenadier'); check(c.ult === ID && c.hp === 100 && c.skill === 'magnet', `the class: ${c.ult}, ${c.hp}`);
  G.game.slot = 1; G.save.data.meta = { pts: 0, got: 0, buy: {}, cls: {}, seeded: true, rev: 1 }; check(M.kitOf('grenadier').ult === ID, 'its kit begins with it');
  const br = M.kindList('grenadier').find((k) => k.id === 'ult_bandolier'); check(!!br && br.t === 'ult' && !br.base, '絨毯爆撃 is on the branch');
  G.save.data.meta.cls.grenadier = { k: { 'skill:ult_bandolier': 1 }, pick: { ult: 'skill:ult_bandolier' } }; check(M.kitOf('grenadier').ult === 'ult_bandolier', '  bought and chosen: taken along'); G.save.data.meta.cls = {};
  P.cls = 'grenadier'; H.enter(H.area(1, 'combat', 'battlefield', 7)); G.game.state = 'playing'; P.resetRun(); check(P.stats.maxHp === 100, `最大HP ${P.stats.maxHp}`);

  // foes of straw, and the blasts they take (the real lists of who is near are a page's)
  const E = G.enemies, foes = [], took = []; const foe = (x, y, z, o) => { const e = Object.assign({ alive: true, hp: 1e9, maxHp: 1e9, shield: 0, radius: 0.5, height: 2, def: {}, st: {}, vel: V(), pos: V(x, y, z), centerPos() { return V(this.pos.x, this.pos.y + 1, this.pos.z); }, knockback() {} }, o); foes.push(e); return e; };
  E.inRadius = (p, r) => foes.filter((e) => e.alive && e.centerPos().distanceTo(p) < r + e.radius); E.raycast = () => null; E.nearest = () => null;
  const dm0 = C.damageEnemy; C.damageEnemy = (e, d, i) => { took.push({ e, d, i }); return d; };
  const at0 = P.pos.clone(), dt = 1 / 60, run = (s, f) => { for (let i = 0; i < s * 60; i++) { G.game.time += dt; G.game.frameN = (G.game.frameN | 0) + 1; A.tickTasks(dt); C.update(dt); G.vfx.update(dt); if (f) f(i * dt); } };
  const M0 = A.skm, mod = (id, o) => { A.skm = (k) => (k === id ? new Proxy(o, { get: (t, q) => t[q] || 0 }) : M0(k)); };
  const blasts = [], ex0 = C.explode; C.explode = function (p, r, d, i) { blasts.push({ t: G.game.time, p: p.clone(), r, d, i }); return ex0.apply(this, arguments); };
  // a clear spot ahead
  // (the widest place there is near the way in: a flat floor, nothing in the way for 9 m about `to`, and 7 m from you to it)
  let to = null, best = 0; { const w = G.world, s = w.spawn || P.pos; for (let i = -12; i <= 12; i++) for (let k = -12; k <= 12; k++) { const x = s.x + i * 4, z = s.z + k * 4, f = w.floorBelow(x, s.y + 6, z); if (!(f > -50)) continue; let m = 30; for (let a = 0; a < 16 && m > best; a++) { const v = V(Math.cos(a * 0.393), 0, Math.sin(a * 0.393)), h = w.raycast(V(x, f + 1, z), v, 30), q = w.floorBelow(x + v.x * 7, f + 1, z + v.z * 7); m = Math.min(m, h ? h.t : 30, Math.abs(q - f) < 0.3 ? 30 : 0); } if (m > best) { best = m; to = V(x, f, z); } } }
  for (let a = 0; a < 16; a++) { const x = to.x + Math.cos(a * 0.393) * 7, z = to.z + Math.sin(a * 0.393) * 7, f = G.world.floorBelow(x, to.y + 1, z); if (Math.abs(f - to.y) < 0.3) { at0.set(x, f, z); break; } } P.pos.copy(at0);
  console.log(`     an open place: ${best.toFixed(0)} m about it`);
  P.eyePos = () => V(P.pos.x, P.pos.y + 1.6, P.pos.z);   // (the page's is set as it draws)
  P.forward = () => to.clone().sub(P.eyePos()).normalize();
  const go = (o) => { o = o || {}; P.skills[0] = A.makeSlot(ID); const sk = P.skills[0]; sk.lv = o.lv || 0; mod(ID, o.m || {}); P._skm = null; took.length = blasts.length = 0; const t0 = G.game.time; A.castUlt(sk, { place: { ok: true, at: to } }); return { sk, t0 }; };

  // ---- サッチェルチャージ
  if (G.CastAnim) G.CastAnim.cast = G.CastAnim.play = () => {};   // (the arms need a page's quaternions)
  const d = G.SKILL_BY_ID[ID]; check(d.p.r === 12 && d.p.dmg === 2600 && d.p.fuse === 3 && d.cd === 120 && d.rarity === 'epic', 'r 12, 2600, 3 s');
  foe(to.x + 1, to.y, to.z); foe(to.x, to.y + 9, to.z); foe(to.x + 14, to.y, to.z); foe(to.x + 17, to.y, to.z); foe(to.x, to.y + 17, to.z);
  let r = go(), land = 0; run(5.5, () => { if (!land && G.Satchel.own[0] && G.Satchel.own[0].down) land = G.game.time; });
  check(blasts.length === 1 && near(blasts[0].t - land, 3, 0.06), `goes off ${blasts.length ? (blasts[0].t - land).toFixed(2) : '-'} s after it lies there (${(land - r.t0).toFixed(2)} s after its key)`);
  check(blasts[0].p.distanceTo(to) < 1.2 && near(blasts[0].d, 2600, 1) && blasts[0].r === 12 && blasts[0].i.src === 'skill' && blasts[0].i.ult, `where it was aimed, ${blasts[0].d.toFixed(0)} in ${blasts[0].r} m`);
  check([1, 1, 1, 0, 0].every((n, i) => took.filter((q) => q.e === foes[i]).length === n), 'who is in it: near, in the air over it, out at the rim of 15 m (爆発の半径+25%); not past it, not far above');
  check(P.hp === P.stats.maxHp && G.Satchel.own.length === 0, 'you are not hurt by it');
  for (const [lv, n] of [[4, 6348], [9, 19371], [14, 59116]]) { r = go({ lv }); run(5.5); check(near(blasts[0].d, n, 2), `Lv${lv + 1}: ${blasts[0].d.toFixed(0)}`); }
  r = go({ m: { x_twin: 1 } }); run(6); check(blasts.length === 2 && near(blasts[1].d, 1560, 1) && blasts[1].p.distanceTo(blasts[0].p) > 1 && blasts[1].t > blasts[0].t, `予備のかばん: a second, ${blasts[1] && blasts[1].d.toFixed(0)}`);
  const Z = [], z0 = C.zone; C.zone = function (p, rr, s, k, dps) { Z.push({ t: G.game.time, r: rr, s, k, dps }); return z0.apply(this, arguments); };
  r = go({ m: { x_pull: 1, x_fire: 1 } }); run(5.5); { const q = Z.find((z) => z.k === 'drag'), f = Z.find((z) => z.k === 'fire'); check(!!q && near(blasts[0].t - q.t, 1, 0.06) && q.r === 12, '誘引: a second before'); check(!!f && f.r === 6 && f.s === 5 && f.dps === 80, '残り火: 6 m, 5 s, 80 a second'); }
  { const SC = G.SkillCast, T = SC.T[ID]; r = go({ m: { x_early: 1 } }); run(1); check(!T.on(r.sk), '手動起爆: not in the air'); run(1); check(T.on(r.sk) && SC.ending(r.sk), '  once it lies there'); const n = blasts.length, t = G.game.time; A.key(r.sk, 0); run(0.1); check(n === 0 && blasts.length === 1 && blasts[0].t - t < 0.05, '  its key sets it off'); check(!SC.ending(r.sk), '  and is its own again'); }
  r = go({}); run(2); check(!G.SkillCast.ending(r.sk), 'without the boon its key does nothing more'); run(4);
  r = go({}); run(2); G.game.area++; run(3); check(blasts.length === 0, 'the area left: no blast'); G.game.area--; C.clear(); G.vfx.clear();
  // thrown at a wall: it stops there and drops to the floor
  { let wall = null; for (let k = 0; k < 64 && !wall; k++) { const a = k / 64 * 6.283, v = V(Math.cos(a), 0, Math.sin(a)), h = G.world.raycast(at0.clone().setY(at0.y + 1.2), v, 12); if (h && h.t > 3) wall = { p: h.point, v }; }
    const far = wall.p.clone().addScaledVector(wall.v, 5).setY(at0.y), L = G.Satchel.path(at0.clone().setY(at0.y + 1.2), far), e = G.Satchel.endOf(L); check(Math.hypot(e.p.x - far.x, e.p.z - far.z) > 3 && G.world.los(at0.clone().setY(at0.y + 1.2), e.p.clone().setY(e.p.y + 0.3)), 'a wall on the way stops it on this side'); }
  const ids = G.SKILL_AUGS.filter((b) => b.skill === ID).map((b) => b.id.slice(('sk_' + ID).length + 1)); check(['dmg', 'mastery', 'cd', 'area', 'x_twin', 'x_pull', 'x_fire', 'x_early'].every((k) => ids.includes(k)) && !ids.includes('dur'), `its boons: ${ids.join(', ')}`);
  A.skm = M0;

  // ---- 磁力弾
  { const m = G.SKILL_BY_ID.magnet; check(m.p.r === 8 && m.p.dmg === 320 && m.cd === 12, `磁力弾: ${m.p.dmg}, ${m.p.r} m, ${m.cd} s`);
    foes.length = 0; const base = 100, mul = (n) => { foes.length = 0; for (let i = 0; i < n; i++) foe(to.x + 0.1 * i, to.y, to.z); blasts.length = 0; A.magBlast(to, 5.6, base); return blasts[0].d / base; };
    check(near(mul(0), 1, 1e-9) && near(mul(1), 1.1, 1e-9) && near(mul(6), 1.6, 1e-9) && near(mul(10), 2, 1e-9) && near(mul(15), 2, 1e-9), '  +10% for each in it, +100% at most'); foes.length = 0; }

  // ---- 感圧信管
  { P.perks = ['grenadier_1a']; check(G.Classes.glLay() && !G.Classes.glImpact(), '感圧信管 taken'); const fw = to.clone().sub(at0).setY(0).normalize(), fire = (x, n) => { const s = W.stats(w); s.glRound = null; W.fireProjectile(w, s, at0.clone().setY(at0.y + 1.4), at0.clone().setY(at0.y + 1.4), V(fw.x - fw.z * x, 0.2, fw.z + fw.x * x).normalize()); };
    const w = W.make('q_thumper'); blasts.length = 0; C.projectiles.length = 0; for (let i = 0; i < 6; i++) { fire(0.25 - i * 0.1); run(0.4); } run(6);
    check(C.laid.length === 6 && blasts.length === 0 && C.projectiles.length === 0, `six fired at nobody: ${C.laid.length} laid, none gone off`);
    const first = C.laid.reduce((a, b) => (a.p.lay < b.p.lay ? a : b)), fp = first.p.pos.clone(), dd = first.p.dmg, rr = first.p.explode; fire(-0.35); run(6);
    check(C.laid.length === 6 && blasts.length === 1 && blasts[0].p.distanceTo(fp) < 0.01 && blasts[0].d === dd && blasts[0].r === rr, 'a seventh: the oldest goes off where it lies, as hard and as wide as it would have');
    const q = C.laid[2], n0 = C.laid.length; foe(q.p.pos.x + 4.5, q.p.pos.y, q.p.pos.z); const alone = C.laid.every((o) => o === q || foes[0].centerPos().distanceTo(o.p.pos) - 0.5 > 2.5); blasts.length = 0; run(0.5); check(!alone || blasts.length === 0, 'a foe 4 m off: still lying');
    foes[0].pos.set(q.p.pos.x + 1.6, q.p.pos.y, q.p.pos.z); run(0.2); check(!C.laid.includes(q) && blasts.length >= 1 && C.laid.length < n0, 'one that comes near sets it off'); foes.length = 0;
    C.clear(); check(C.laid.length === 0, 'gone with the area'); P.perks = ['grenadier_1b']; blasts.length = 0; fire(0); run(3); check(C.laid.length === 0 && blasts.length === 1, '着発信管: none laid'); P.perks = []; blasts.length = 0; fire(0); run(3); check(C.laid.length === 0 && blasts.length === 1, 'neither: on its fuse'); }

  // ---- told in the weapon's place while it is in the hands
  { P.skills[0] = A.makeSlot(ID); const sn = G.SkillCast.now; G.SkillCast.now = () => ({ on: true, sk: P.skills[0], pts: null }); G.game.frameN = (G.game.frameN | 0) + 1; const q = W.standIn(); check(!!q && q.name() === 'サッチェルチャージ' && q.n() === 1, 'held: told where the weapon is'); G.SkillCast.now = sn; G.game.frameN++; check(W.standIn() === null, '  and not after'); }
  C.damageEnemy = dm0; C.explode = ex0; C.zone = z0;
  for (const [k, n] of H.errs) if (/satchel|combat\.js|fxsync/.test(k)) check(false, `threw ${n}x ${k}`);
} catch (e) { check(false, e.stack); }
console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
