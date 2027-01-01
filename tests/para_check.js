'use strict';
// 空挺兵 (js/para.js) with no page: the kit, the fuel and the pack (how high, how fast, under a roof, over the void, with the jumps), 秘伝,
// 誘導ミサイル and 爆撃 with their numbers and each of their boons, the five boons of the pack, and flights over every field.
//   node tests/para_check.js          (FLY=0: without the flights; FLY=<field>: that one alone)
const H = require('./headless/game.js'), G = H.G, P = H.P, W = G.weapons, A = G.abilities, C = G.combat, I = G.input, V = G.U.V;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
const near = (a, b, e) => Math.abs(a - b) <= (e || 0.01), F = 1 / 60;
try {
  const PA = G.Para, CL = G.Classes, S = CL.state, K = H.K;
  P.cls = 'para'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun();
  I.mouse = [false, false, false]; I.mpressed = [false, false, false]; PA.hud = () => {}; G.ParaFx = null; PA.phone = () => false;
  const mi = P.skills[1], ul = P.skills[0], w = G.world;
  check(mi.id === 'sk_missile' && ul.id === 'ult_bombrun' && P.melee.id === 'm_basic' && P.weapon.id === 'para_carbine' && P.stats.maxHp === 100, 'the kit');
  // a floor of the test's own, high over the field
  const Y = 300, X = 0; w.addCollider(X - 80, Y - 2, -80, X + 80, Y, 80, { surf: 'stone' }); P.clampBounds = () => {}; if (w.killY > -40) w.killY = -40;
  const key = (d, h) => { K.down = new Set(d || []); K.hit = new Set(h || []); };
  const step = () => { H.frame(F); PA.tick(F); C.update ? 0 : 0; };
  const run = (s, d, each) => { for (let i = 0; i < Math.round(s / F); i++) { key(d); step(); if (each) each(); } key(); };
  const land = (x) => { key(); PA.reset(); H.put(x || X, Y, 0); P.temps.clear(); P.jumpBuf = -1; P.coyote = 0; P.yaw = 0; P.pitch = 0; P.sprintToggle = false; P.buffs.clear(); P.perks = []; P.recalc(); S().fuel = PA.max(); G.game.time += 5; for (let i = 0; i < 5; i++) step(); };
  const jump = (d) => { key(['jump'].concat(d || []), ['jump']); step(); };
  // ---- the pack
  land(); check(PA.fuel() === 100 && PA.max() === 100, 'full as a run begins');
  let top = 0; jump(); run(0.1, []); run(1.2, [], () => { top = Math.max(top, P.pos.y - Y); }); check(top < 1.6 && PA.fuel() === 100, `a tap is a jump and no more (${top.toFixed(2)} m, fuel ${PA.fuel()})`);
  land(); top = 0; jump(); let used = 0; run(1.6, ['jump'], () => { top = Math.max(top, P.pos.y - Y); }); used = 100 - PA.fuel(); let lo = 1e9, hi = 0, sec = 0; const y1 = P.pos.y; while (PA.fuel() > 1 && sec < 9) { run(F, P.pos.y < y1 && P.vel.y < 1 ? ['jump'] : []); sec += F; lo = Math.min(lo, P.pos.y); hi = Math.max(hi, P.pos.y); }
  check(top > 8 && hi - lo < 2.5 && sec > 1.2, `held: up past ${top.toFixed(2)} m; let go and pressed again it stays within ${(hi - lo).toFixed(1)} m for ${sec.toFixed(1)} s (jet ${P.jet}, fuel -${used.toFixed(0)})`);

  { let t = 0; while (PA.fuel() > 0 && t < 9) { run(F, ['jump']); t += F; } run(2.5, ['jump']); check(P.grounded, 'the tank empty: it comes down'); check(PA.fuel() < 1 || PA.J.rest >= 1.5, 'nothing comes back at once'); run(1.6, []); const f0 = PA.fuel(); run(0.5, []); check(f0 < 78 && near((PA.fuel() - f0) * 2, 20, 1.5), `on the ground ${((PA.fuel() - f0) * 2).toFixed(1)} a second`); }
  { const L = []; land(); G.ParaFx = new Proxy({}, { get: (o, k) => (k === 'snd' ? (q) => L.push(q) : () => {}) }); jump(); run(3.4, ['jump']); run(0.5, []); G.ParaFx = null; check(L.join(' ') === 'low1 low2 low3 dry empty', `the warnings on the way down, each once: ${L.join(' ')}`); }
  { land(); jump(); run(0.25, ['jump']); const f0 = PA.fuel(), y0 = P.pos.y; run(0.5, ['jump']); check(near(f0 - PA.fuel(), 20, 1.5) && near((P.pos.y - y0) / 0.5, 5.5, 0.6), `rising: ${(2 * (f0 - PA.fuel())).toFixed(0)} a second, ${((P.pos.y - y0) * 2).toFixed(1)} m/s`); }
  { land(); jump(); run(0.8, ['jump']); let t = 0; while (!P.grounded && t < 5) { run(F, []); t += F; } const f0 = PA.fuel(); run(1.35, []); const f1 = PA.fuel(); run(0.65, []); check(near(f1, f0, 0.01) && PA.fuel() > f1 + 7, `down again: 1.35 s with none (${(f1 - f0).toFixed(1)}), then it comes (+${(PA.fuel() - f1).toFixed(0)})`);
    jump(); run(0.9, []); check(PA.fuel() > 80 || PA.J.rest >= 1.5, 'a plain jump does not begin the wait anew'); }
  { const J = (f) => require('fs').readFileSync(require('path').join(__dirname, '..', f), 'utf8'); for (const f of ['css/nui_hud.css', 'css/mobile.css']) { const s = J(f); check(['bk-gone', 'bk-n', 'bk-time', 'jg-new', 'jg-up'].every((k) => s.includes('.' + k)), `${f}: the rack and the refill are dressed`); } }
  { land(); jump(); run(0.8, ['jump']); S().fuel = 20; CL.onKill({}, {}); check(near(PA.fuel(), 50), 'a foe felled from the air: +30'); land(); S().fuel = 20; CL.onKill({}, {}); check(near(PA.fuel(), 20, 1), 'from the ground: none'); }
  { const c = w.addCollider(20, Y + 3, -6, 32, Y + 4, 6, { surf: 'stone' }); land(26); jump(); let mx = 0; const f0 = PA.fuel(); run(1.5, ['jump'], () => { mx = Math.max(mx, P.pos.y + P.height - Y); }); check(mx <= 3.01 && P.jet === 2 && !H.embed(), `under a roof 3 m up it hangs under it (head at ${mx.toFixed(2)}, fuel -${(f0 - PA.fuel()).toFixed(0)})`); w.removeCollider(c); }
  { land(79); P.yaw = -Math.PI / 2; jump(['forward']); for (let i = 0; i < 90; i++) { S().fuel = 100; run(F, ['jump', 'forward']); } check(P.pos.x > X + 82 && P.pos.y - Y > 7, `out over nothing: it lifts all the same (${(P.pos.y - Y).toFixed(1)} m at x ${P.pos.x.toFixed(0)})`); run(1.2, []); check(P.pos.y < Y, 'let go there: it falls'); }
  { const c = w.addCollider(40, Y, -5, 50, Y + 6, 5, { surf: 'stone' }); land(45); P.pos.y = Y + 6.01; P.yaw = -Math.PI / 2; for (let i = 0; i < 4; i++) step(); jump(['forward']); run(1.2, ['jump', 'forward']); const a = P.pos.y - Y; let v = 0; for (let i = 0; i < 150; i++) { S().fuel = 100; run(F, ['jump', 'forward'], () => { v = Math.min(v, P.vel.y); }); } check(a > 11 && P.pos.y - Y > 20, `off a 6 m block: it lifts on (${a.toFixed(1)} -> ${(P.pos.y - Y).toFixed(1)} m, ${v.toFixed(1)} m/s)`); w.removeCollider(c); }
  { land(); P.hp = 100; const a = PA.takenK(); jump(); run(0.6, ['jump']); check(a === 1 && near(PA.takenK(), 1.2), 'in the air every blow is x1.2'); P.cls = 'soldier'; check(PA.takenK() === 1 , 'nobody else\'s'); P.cls = 'para'; }
  { land(); P.buffs.set('m_djump', 1); P.stats.maxJumps = 2; jump(); run(0.3, []); jump(); const v = P.vel.y; run(0.1, ['jump']); const f0 = PA.fuel(); run(0.5, ['jump']); check(v > 6 && f0 > 99 && PA.fuel() < 97, `二段ジャンプ first, then the pack (${v.toFixed(1)} m/s, fuel ${PA.fuel().toFixed(0)})`); }
  { land(); S().fuel = 40; const o = CL.keep(); S().fuel = 0; CL.back(o); check(near(PA.fuel(), 40), 'the fuel is written down with the rest'); }
  // ---- 秘伝
  { land(); P.perks = ['para_1a']; check(PA.max() === 150, '大型タンク: 150'); }
  { land(); P.perks = ['para_1b']; jump(); let mx = 0, y0 = 0, t = 0; run(0.4, ['jump']); y0 = P.pos.y; run(0.3, ['jump']); const v = (P.pos.y - y0) / 0.3; S().fuel = 100; run(1.6, ['jump'], () => { mx = Math.max(mx, P.pos.y - Y); }); void t; check(mx > 20 && near(v, 11, 1), `全開噴射: ${mx.toFixed(1)} m, ${v.toFixed(1)} m/s`); }
  for (const [n, d, yaw, ax, az] of [['ahead', ['forward'], 0, 0, -1], ['to the right', ['right'], 0, 1, 0], ['back', ['back'], 0, 0, 1]]) {
    land(); P.perks = ['para_2a']; P.yaw = yaw; jump(); run(0.5, ['jump']); const a = P.pos.clone(), f0 = PA.fuel(); key(d.concat('sprint'), ['sprint']); step(); const j = P.jet; let jump1 = 0, v0 = P.speedH || 0, v1 = 0; run(0.5, d, () => { const v = Math.hypot(P.vel.x, P.vel.z); if (v1) jump1 = Math.max(jump1, v1 - v); v1 = v; }); void v0; run(0, d); const left = PA.dashLeft(); key(d.concat('sprint'), ['sprint']); const f1 = PA.fuel(); step(); check(jump1 < 4 && v1 > 8 && left > 2.2 && left < 2.7 && near(PA.fuel(), f1, 0.1), `... it runs out with no step (${jump1.toFixed(1)} m/s at most in a frame, ${v1.toFixed(1)} m/s carried on), and none for 3 s (${left.toFixed(1)} left)`); const m = (P.pos.x - a.x) * ax + (P.pos.z - a.z) * az;
    check(j === 4 && near(m, 9, 0.8) && near(f0 - PA.fuel(), 15, 0.1), `急加速 ${n}: ${m.toFixed(1)} m, fuel -${(f0 - PA.fuel()).toFixed(0)}`);
  }
  { land(); P.perks = ['para_2a']; P.pitch = 1.4; jump(); run(0.3, ['jump']); key(['forward', 'sprint'], ['sprint']); step(); let mx = 0; run(0.6, [], () => { mx = Math.max(mx, P.pos.y - Y); }); check(mx < 3.5, `急加速 looking up goes level (${mx.toFixed(1)} m)`); P.pitch = 0; const c = w.addCollider(-20, Y, -8, 20, Y + 20, -7.5, { surf: 'stone' }); land(); P.perks = ['para_2a']; jump(); run(0.5, ['jump']); key(['forward', 'sprint'], ['sprint']); step(); run(0.5, ['forward']); check(P.pos.z > -7.5 && !H.embed(), `a wall 7.5 m ahead stops it (z ${P.pos.z.toFixed(2)})`); w.removeCollider(c); }
  { land(); P.perks = ['para_2b']; PA.reset(); S().fuel = 8; const t2 = () => PA.secondLeft(); jump([]); let top = 0; for (let k = 0; k < 90; k++) { run(F, ['jump']); top = Math.max(top, PA.fuel()); } check(top > 90 && t2() > 27 && t2() <= 30, `セカンドタンク: run dry in the air, full again at once (${top.toFixed(0)}, ${t2().toFixed(1)} s to the next)`);
    S().fuel = 4; for (let k = 0; k < 40; k++) run(F, ['jump']); check(PA.fuel() <= 0, 'not twice within its 30 s'); PA.J.t2 -= 31; check(t2() === 0, 'and ready again after them'); land(); S().fuel = 0; run(0.3, []); check(t2() === 0, 'on the ground it is not spent'); }
  // ---- the pack's boons
  const boon = (id, f) => { land(); P.buffs.set(id, 1); P.recalc(); f(); P.buffs.delete(id); P.recalc(); };
  boon('jp_light', () => { jump(); run(0.3, ['jump']); const f0 = PA.fuel(); run(0.5, ['jump']); check(near(f0 - PA.fuel(), 16, 1), `軽量化: ${(2 * (f0 - PA.fuel())).toFixed(0)} a second`); });
  boon('jp_pump', () => { S().fuel = 10; const f0 = PA.fuel(); run(1, []); check(near(PA.fuel() - f0, 30, 1.5), `急速補給: ${(PA.fuel() - f0).toFixed(0)} a second`); });
  boon('jp_tank', () => check(PA.max() === 150, '予備燃料: 150'));
  boon('jp_emerg', () => { S().fuel = 5; P.hp = 25; const k0 = PA.takenK(); step(); check(near(PA.fuel(), 100) && near(PA.takenK() / k0, 0.6), '緊急噴射: full, blows x0.6'); run(3.2, []); check(near(PA.takenK(), 1), 'for 3 s'); S().fuel = 5; run(0.1, []); check(PA.fuel() < 20, 'not again within the minute'); P.hp = 100; });
  // ---- foes of the test's own
  G.enemies.inRadius = (p, r) => G.enemies.list.filter((x) => x.alive && x.centerPos().distanceTo(p) < r); // (the page-less game's finds nobody)
  G.enemies.raycast = (o, d, mt, pad) => (G.enemies.raycastAll(o, d, mt, null, pad)[0] || null);
  const foe = (x, z, y) => { const e = G.enemies.spawn(G.ENEMY_BY_ID.skeleton_normal, 1, V(x, y || Y, z), {}); e.pos.set(x, y || Y, z); e.centerRef = null; e.centerPos = () => V(e.pos.x, e.pos.y + 1, e.pos.z); e.radius = 0.5; e.height = 1.8; Object.defineProperty(e, 'hitW', { configurable: true, get: () => [{ w: V(e.pos.x, e.pos.y + 1, e.pos.z), r: 0.7, part: 'body' }] }); e.burrowed = e.untargetable = e.spawning = false; e.invuln = false; e.isInvuln = null; e.shield = 0; e.maxHp = e.hp = 1e7; e.def = Object.assign({}, e.def, { frontArmor: 0 }); return e; };
  const LOG = []; { const d0 = C.damageEnemy; C.damageEnemy = function (e, a, i) { LOG.push({ e, a, i }); return d0.apply(C, arguments); }; }
  const clear = () => { for (const e of G.enemies.list) e.alive = false; G.enemies.list.length = 0; C.projectiles.length = 0; C.zones && (C.zones.length = 0); LOG.length = 0; };
  const mods = (o) => { P._skm = { sk_missile: new Proxy(o, { get: (t, k) => t[k] || 0 }), ult_bombrun: new Proxy(o, { get: (t, k) => t[k] || 0 }) }; };
  const world = (s, each) => { for (let i = 0; i < Math.round(s / F); i++) { G.game.time += F; PA.tick(F); A.tickTasks(F); C.update(F); if (each) each(i * F); } };
  const cast = (sk, picks) => { sk.cd = 0; A.lastCastOk = false; if (sk === ul) { const p0 = C.curSk; C.curSk = sk.id; A.castUlt(sk); C.curSk = p0; } else A.castNow(sk, picks); return A.lastCastOk || sk.cd > 0; };
  const hits = (e) => LOG.filter((l) => l.e === e && l.a > 0), sum = (L) => L.reduce((a, l) => a + l.a, 0);
  P.stats.critChance = 0;
  // ---- 誘導ミサイル: the numbers of a level
  land(); { const L = [[0, 115, 18], [4, 201, 16.6], [9, 405, 14.8], [14, 814, 13]]; for (const [lv, d, c] of L) { mi.lv = lv; const v = A.power(mi) * mi.def.p.dmg, cd = A.cdOf(mi); check(near(v, d, d * 0.02) && near(cd, c, 0.12), `誘導ミサイル Lv${lv + 1}: ${v.toFixed(0)} a missile, ${cd.toFixed(1)} s`); } mi.lv = 0;
    const U = [[0, 220, 120], [4, 540, 110], [9, 1640, 98], [14, 5000, 86]]; for (const [lv, d, c] of U) { ul.lv = lv; const v = A.ultPower(ul) * ul.def.p.dmg, cd = A.cdOf(ul); check(near(v, d, d * 0.03) && near(cd, c, 1), `爆撃 Lv${lv + 1}: ${v.toFixed(0)} a rocket, ${cd.toFixed(1)} s`); } ul.lv = 0; }
  const D = A.power(mi) * mi.def.p.dmg;
  const six = (n, z) => { const L = []; for (let i = 0; i < n; i++) L.push(foe((i - (n - 1) / 2) * 5, z || -20)); return L; };
  const shoot = (n, o, z, before) => { land(); clear(); mods(o || {}); const L = six(n, z); if (before) before(L); const ok = cast(mi, L.slice()); world(4); return { L, ok, n: L.map((e) => hits(e).length), sum: sum(LOG) }; };
  { const r = shoot(6); check(r.ok && r.n.join() === '1,1,1,1,1,1' && near(r.sum, 6 * D, 1), `six foes, one each (${r.n}; ${r.sum.toFixed(0)})`); }
  { const r = shoot(3); check(r.n.join() === '2,2,2', `three, two each (${r.n})`); const q = shoot(1); check(q.n.join() === '2', `one: two and no more (${q.n})`); }
  { land(); clear(); mods({}); mi.cd = 0; check(!cast(mi) && mi.cd === 0, 'nobody there: nothing spent'); foe(3, -15); check(cast(mi), 'a tap takes whom one sees'); foe(0, -50); check(PA.missiles(mi).range === 40, '40 m'); }
  { land(); clear(); mods({}); const c = w.addCollider(-20, Y, -10.5, 20, Y + 12, -10, { surf: 'stone' }), e = foe(0, -20); cast(mi, [e]); let boom = 0; const x0 = C.explode; C.explode = function () { boom++; return x0.apply(C, arguments); }; world(3); check(hits(e).length === 0 && boom === 2, `a wall between: they burst on it (${boom}), the foe unhurt`);
    clear(); mods({ x_high: 1 }); const f = foe(0, -20); cast(mi, [f]); let up = 0; world(4, () => { for (const p of C.projectiles) up = Math.max(up, p.pos.y - Y); }); check(hits(f).length === 2 && up > 12, `上昇弾道: over the wall and down on it (${hits(f).length} hits, ${up.toFixed(0)} m up)`); C.explode = x0; w.removeCollider(c); }
  mods({ x_far: 1 }); { const q = PA.missiles(mi); check(q.range === 60 && near(q.pick, PA.MS.pick / 2), '長距離照準: 60 m, half the time'); }
  { const z = []; const z0 = C.zone; C.zone = (...a) => { z.push(a); return {}; }; shoot(6, { x_burn: 1 }); C.zone = z0; check(z.length === 6 && z[0][2] === 3 && z[0][3] === 'fire', `焼夷弾頭: ${z.length} fires of ${z[0] && z[0][2]} s`); }
  { shoot(2, { x_volt: 1 }); check(LOG.length && LOG.every((l) => l.i.el === 'volt'), '電撃弾頭: 雷'); }
  { const sh = (o) => { const r = shoot(1, o, -20, (L) => { L[0].shield = L[0].maxShield = 1e5; }); return 1e5 - r.L[0].shield; }; const R0 = Math.random; Math.random = () => 0.99; const a = sh({}), b = sh({ x_ap: 1 }); Math.random = R0; /* (no crit among them) */ check(near(b / a, 1.6, 0.03), `徹甲弾頭: a shield loses x${(b / a).toFixed(2)}`); }
  { const r = shoot(9, { x_many: 1 }, -25); check(r.n.join() === '1,1,1,1,1,1,1,1,1' && PA.missiles(mi).max === 9, '多弾頭: nine at nine'); }
  { const a = shoot(1).sum; land(); clear(); mods({ x_air: 1 }); const e = foe(0, -20); P.grounded = false; cast(mi, [e]); world(3); P.grounded = true; check(near(sum(LOG) / a, 1.4, 0.01), `空中発射: x${(sum(LOG) / a).toFixed(2)}`); }
  { S().fuel = 10; land(); clear(); mods({ x_fuel: 1 }); S().fuel = 10; const e = six(3); const b0 = PA.backRate; PA.backRate = () => 0; cast(mi, e); world(3); PA.backRate = b0; check(near(PA.fuel(), 70, 0.5), `燃料回収: six hits, +${(PA.fuel() - 10).toFixed(0)}`); }
  { const r = shoot(1, { x_late: 1 }); const h = hits(r.L[0]); check(h.length === 3 && near(h[2].a / h[0].a, 1), `時間差弾頭: one more, as strong (${h.map((x) => x.a.toFixed(0))})`); }
  { land(); clear(); mods({ x_cluster: 1 }); const a = foe(0, -20), b = foe(2, -20); cast(mi, [a]); world(3); const h = hits(b); check(h.length === 2 && near(h[0].a / hits(a)[0].a, 0.5), `クラスター弾頭: the one beside it takes half (${h.length})`); }
  { land(); clear(); mods({ x_reset: 1 }); const L = six(6); for (const e of L) e.hp = 1; cast(mi, L); const c0 = mi.cd = A.cdOf(mi); world(3); const dead = L.filter((e) => C.felled(e)).length; check(dead === 6 && near(c0 - mi.cd, 5, 0.01), `撃破再装填: six down, -${(c0 - mi.cd).toFixed(1)} s`); }
  { const r = shoot(1, { x_all: 1 }); check(r.n.join() === '6', `全弾集中: ${r.n} at one`); }
  // ---- 爆撃
  const bomb = (o) => { land(); clear(); mods(o || {}); cast(ul); };
  { bomb(); check(PA.bombing() && P.temps.has('ult_bombrun'), '爆撃: up'); let mx = 0; run(2.4, [], () => { mx = P.pos.y - Y; }); check(mx > 4 && mx < 5, `it hangs ${mx.toFixed(1)} m up`); run(1.2, ['jump']); const a = P.pos.y - Y; run(2, ['crouch']); check(a > 11 && P.pos.y - Y < 4 && !P.pileState, `jump up (${a.toFixed(1)}), crouch down (${(P.pos.y - Y).toFixed(1)}), no pile driver`); const x0 = P.pos.x; run(1, ['right']); check(P.pos.x - x0 > 4, 'it steers'); run(8, []); check(!PA.bombing() && !P.temps.has('ult_bombrun') && P.grounded, 'over after 12 s, and down'); }
  const pull = (s) => { const q = W.rapidLeft(); let n = 0; for (let i = 0; i < Math.round(s / F); i++) { G.game.time += F; PA.tick(F); A.tickTasks(F); C.update(F); if (W.rapidLeft()) { const b = PA.bomb().n; W.rapidRun(P.weapon, {}, true, () => 0); if (PA.bomb() && PA.bomb().n < b) n++; } } return n + (q ? 0 : 0); };
  { bomb(); P.pitch = -0.6; const n = pull(7); check(n === 12 && !W.rapidLeft(), `${n} rockets, then the gun again`); check(PA.bombing() && !W.standIn(), 'the last away: the gun and its own sign are back, still floating'); }
  { bomb(); run(0.6, []); const D = G.WEAPON_BY_ID.pa_pod; check(W.standGun() === D && D.aim.zoom > 1, 'the launcher can be aimed'); const b = PA.bomb(); b.n = 0; b.cd = 0.3; check(!!W.standIn(), 'it stays through the last one\'s kick'); b.cd = -0.2; check(!W.standIn(), 'then it goes'); b.m = { x_long: 1 }; check(!!W.standIn(), '延長飛行: kept while the last may bring more'); b.cd = -1.2; check(!W.standIn(), 'and no longer'); PA.reset(); }
  const wait = () => { while (PA.bomb().cd > 0) world(F); };
  const near1 = (o, f) => { bomb(o); P.pos.y = Y + 4; P.pitch = -Math.atan2(4.6, 12); G.camera.position.set(P.pos.x, P.pos.y + 1.62, P.pos.z); const e = foe(0, -12); if (f) f(e); return e; };
  const one = (o, f) => { const e = near1(o, f); wait(); const n0 = PA.bomb().n; void n0; pull(F); world(1.2); return e; };
  const U1 = A.ultPower(ul) * 220; { const e = one(); const h = hits(e); check(h.length === 1 && h[0].a > U1 * 0.8 && h[0].a <= U1 * 1.001, `one rocket: ${h.map((x) => x.a.toFixed(0))} of ${U1.toFixed(0)}`); }
  { const z = [], z0 = C.zone; C.zone = (...a) => { z.push(a); return {}; }; one({ x_burn: 1 }); C.zone = z0; check(z.length === 1 && z[0][2] === 3, '焼夷ロケット: a fire of 3 s'); }
  { land(); mods({ x_fill: 1 }); S().fuel = 5; cast(ul); const a = PA.fuel(); S().fuel = 5; run(12.2, []); check(a === 100 && PA.fuel() > 90, '満タン離陸: full at its start and its end'); }
  { bomb({ x_more: 1 }); check(PA.bomb().n === 18, '追加弾薬: 18'); bomb({ x_wide: 1 }); check(near(PA.bomb().r, 5.6), '大型弾頭: 5.6 m'); land(); bomb({ x_plate: 1 }); P.grounded = true; check(near(PA.takenK(), 0.6), '空中装甲: x0.6'); }
  { ul.cd = 0; const e = near1({ x_supply: 1 }, (q) => { q.hp = 1; }); ul.cd = 50; const c = ul.cd; wait(); pull(F); world(1.2); check(C.felled(e) && near(c - ul.cd, 3, 0.01), `補給無線: -${(c - ul.cd).toFixed(1)} s`); }
  { const e = near1({ x_long: 1 }, (q) => { q.hp = 1; }); for (let i = 0; i < 11; i++) { const f = foe((i % 4) * 0.3, -12 - (i % 3) * 0.3); f.hp = 1; } wait(); const b = PA.bomb(), n = b.n; const t = b.t; pull(F); let dt = F; const N0 = n - 1; while (b.n === N0 && dt < 2) { world(F); dt += F; } check(C.felled(e) && near(b.ext, 4, 0.01) && b.n === N0 + 8 && near(b.t, t + 4 - dt, 0.05), `延長飛行: twelve down, +${b.ext} s and ${b.n - N0} rockets, no more`); }
  { one({ x_ap: 1 }); check(LOG[0].i.eliteBonus === 0.3, '徹甲ロケット: +30% on the strong'); }
  { land(); bomb({ x_carpet: 1 }); wait(); C.projectiles.length = 0; pull(F); const L = C.projectiles.map((p) => p.dmg / U1).sort(); check(L.length === 3 && near(L[0], 0.45) && near(L[2], 1), `左右同時発射: ${L.map((x) => x.toFixed(2))}`); }
  { const big = () => C.projectiles.filter((p) => p.explode === 10), aim = (d) => { P.pos.y = Y + 4; P.pitch = -Math.atan2(4.6, d); G.camera.position.set(P.pos.x, P.pos.y + 1.62, P.pos.z); };
    for (const d of [12, 40]) { bomb({ x_nuke: 1 }); aim(d); const e = foe(0, -d), h0 = P.hp; for (let i = 0; i < 11; i++) { wait(); pull(F); } world(1); const early = big().length; wait(); pull(F); const left = PA.bomb().n; world(0.34); const q = big()[0], n = big().length; LOG.length = 0; const at = q && q.pos.clone(); world(2.4);
      check(early === 0 && left === 0 && n === 1 && near(q.dmg / U1, 5, 0.01) && big().length === 0 && PA.bombing(), `大型爆弾, ${d} m off: after the twelfth rocket, once, five rockets' worth`); check(!!at && hits(e).some((l) => l.a > U1 * 1.5) && P.hp === h0, `it goes where the sights are (${hits(e).map((l) => (l.a / U1).toFixed(1))}) and does not hurt you`); }
    bomb({ x_nuke: 1 }); let t = 0; while (PA.bomb() && t < 13) { key(); step(); t += F; } check(big().length === 1, 'the time out with rockets left: it falls then'); world(3); }
  { bomb(); const sk = P.skills[0]; A.key(sk, 0); step(); const early = PA.bombing(); run(0.7, []); A.key(sk, 0); step(); check(early && !PA.bombing() && !P.temps.has('ult_bombrun'), 'its key again: over (not in its first moment)'); const c = sk.cd; run(0.5, []); check(!c || sk.cd < c, 'and its cooldown runs'); }
  { bomb(); W.reloading = false; PA.reset(); check(!PA.bombing() && !P.temps.has('ult_bombrun'), 'a kit dealt anew: nothing left of it'); P.temps.set('ult_bombrun', { t: 5, max: 8, mods: {} }); step(); check(!P.temps.has('ult_bombrun'), 'a save midway through it: over'); }
  { land(); clear(); const e = foe(0, -10), h = (g) => { P.grounded = g; const a = e.hp, r0 = Math.random; Math.random = () => 0.999; try { C.damageEnemy(e, 100, { src: 'bullet', weapon: P.weapon }); } finally { Math.random = r0; } return a - e.hp; }; P.buffs.set('jp_shot', 1); P.recalc(); h(true); const a = h(true), b = h(false); P.grounded = true; check(near(b / a, 1.2, 0.02), `空中射撃: x${(b / a).toFixed(2)}`); P.buffs.clear(); P.recalc(); }
  // ---- offered to whom
  { const pool = () => G.game.buffPool().map((b) => b.id), jp = (L) => L.filter((i) => /^jp_/.test(i)).length; P._skm = null; const a = pool(); P.cls = 'soldier'; const b = pool(); P.cls = 'para'; check(jp(a) === 5 && jp(b) === 0, `the pack's boons: ${jp(a)} for it, ${jp(b)} for others`); check(!b.includes('sk_sk_missile_x_fuel') && a.includes('sk_sk_missile_x_fuel') && b.includes('sk_sk_missile_x_far'), 'and those that only fill the tank'); }
  check(G.SKILL_AUGS.filter((b) => b.skill === 'sk_missile' && /_x_/.test(b.id)).length === 12 && G.SKILL_AUGS.filter((b) => b.skill === 'ult_bombrun' && /_x_/.test(b.id)).length === 10, 'twelve and ten of their own');
} catch (e) { console.log('FAIL threw', e.stack); bad++; }
console.log(bad ? bad + ' bad' : 'all good'); process.exit(bad ? 1 : 0);
