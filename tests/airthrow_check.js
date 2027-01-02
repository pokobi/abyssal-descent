'use strict';
// What the strong foes (js/hunt_throw.js) and some of the common ones (js/foemoves_air.js, js/foe_throw.js) throw or spit at one who stays up in the air, without a
// browser: the page's scripts in a bare node vm. For each of them, 8 m up:
//   1 it is wound up for AIR.WIND s at the least, the thing in its hand (its jaws) when it is let go, and it sets out from there; nothing marks who it is for
//   2 whoever hangs there is struck by most of them, once each, for no more than 45% of their health   3 whoever is gone by then is not, and it goes on past where
//   they were   4 a wall in its way ends it there, and it harms nobody behind it   5 the one who threw it dead, or the area over: nothing of it left
//   6 thrown seven times in ten where there is another blow too: never more than three running, the other never twice   7 none of it in a duel's hall
//   node tests/airthrow_check.js [boneking brute_normal ...]      (all of them: some minutes)
const H = require('./headless/game.js'), { G, P } = H, C = G.combat, BS = G.bosses, V = G.U.V, A = G.Air, MV = G.FoeMoves, HA = G.HuntAir, E = G.enemies;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); }; if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
{ const Q = H.THREE.Vector3.prototype; if (!Q.clampLength) Q.clampLength = function (a, b) { const l = this.length() || 1; return this.multiplyScalar(Math.max(a, Math.min(b, l)) / l); }; }
let bad = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; };
const FOES = ['brute_normal', 'worm_normal', 'ff_sentinel', 'ff_icewarden', 'ff_rover', 'ff_pikeman', 'ff_mannequin', 'ff_rockwarden', 'ff_slag', 'ff_scribe', 'ff_rigger', 'ff_welder'];
const arg = process.argv.slice(2), UP = 8, DT = 1 / 60, big = Object.keys(HA.T).filter((k) => !arg.length || arg.includes(k)), small = FOES.filter((k) => G.ENEMY_BY_ID[k] && (!arg.length || arg.includes(k)));
let S0 = Math.random; { let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; }
let fault = ''; G.fault = (k, e) => { fault = fault || k + ' ' + String(e && e.stack).slice(0, 300); }; const ce = console.error; console.error = (...a) => { fault = fault || String((a[0] && a[0].stack) || a[0]).slice(0, 300); }; H.ctx.console.error = console.error;
let hits = []; C.damagePlayer = (a) => { if (a > 0) hits.push(a * C.ENEMY_DMG * (P.grounded ? 1 : 1.2)); return a; };
let T = [], marks = 0, pend = {}, onGo = null; const show = G.vfx.foeMove;
G.vfx.foeMove = function (n, ...a) {
  if (n === 'airAim') marks++; if (n === 'htWind') pend[a[0]] = { W: a[4], t: A.clock() };
  if (n === 'htGo') { const o = HA.flying.find((x) => x.n === a[0]), q = { ...pend[a[0]], id: a[0], a: a[1].clone(), v: a[2][0], g: a[3], te: a[4][0], wall: a[5][0], t: A.clock(), W1: A.clock() - pend[a[0]].t, off: o ? Math.min(...o.ms.map((m) => m.position.distanceTo(a[1]))) : 99, seen: !!o && o.g.visible }; T.push(q); if (onGo) onGo(q); }
  if (n === 'airThrow') { const q = { id: a[6], a: a[1].clone(), v: a[2], g: a[3], te: a[4], wall: a[5], t: A.clock(), foe: true }; T.push(q); if (onGo) onGo(q); }
  if (n === 'htHit' || n === 'airThrowHit') { const q = T.find((x) => x.id === a[0]); if (q) q.hit = (q.hit || 0) + 1; } return show.apply(this, arguments); };
const way = (q, t) => V(q.a.x + q.v.x * t, q.a.y + q.v.y * t - q.g * t * t / 2, q.a.z + q.v.z * t);
let hold = null; const body = () => { P.hp = P.stats.maxHp; P.dead = false; P.st = {}; P.dragT = P.invulnT = P.pullT = 0; P.elFrozen = 0; P.pos.copy(hold); P.vel.set(0, 0, 0); P.grounded = false; G.camera.position.set(hold.x, hold.y + 1.6, hold.z); };
const frame = (s, fn) => { for (let i = 0; i < s * 60; i++) { G.game.time += DT; H.ctx.NOW += DT * 1000; body(); if (fn && fn(i * DT) === false) return; // (until it says so)
    E.update(DT); BS.tick(DT); C.update(DT); G.vfx.update(DT); } };
const fresh = () => { T = []; hits = []; marks = 0; pend = {}; onGo = null; A.reset(); };
// one of them, by what makes it, kills it, clears it away and counts what is left of its throws
function trial(id, name, o) {
  fault = ''; const far = o.hang;
  o.make(); fresh(); hold = far.clone(); frame(26); if (T.length < 3) frame(60, () => T.length < 3 || A.clock() - T[T.length - 1].t < 2.5); const n = T.length, cap = P.stats.maxHp * 0.45 * 1.25, h = o.burst ? Math.min(n, hits.length) : T.filter((q) => q.hit).length;
  check(n >= 3 && !marks && T.every((q) => q.foe || (q.W1 >= A.WIND - 0.02 && q.seen)), `${name}: ${n} let go, wound up ${Math.min(...T.map((q) => (q.foe ? 9 : q.W1))).toFixed(2)} s at the least, no mark (${marks})`);
  check(T.every((q) => (q.foe ? q.gap === undefined || q.gap < 0.9 : q.off < (HA.P[id] && HA.T[id].tether ? 1.6 : 0.75))), `${name}: out of its hand (${Math.max(...T.map((q) => q.off || 0)).toFixed(2)} m from it at the most)`);
  check(h >= n * 0.75 && T.every((q) => !(q.hit > 1)) && hits.every((a) => a <= cap), `${name}: ${h} of ${n} strike who hangs there, ${Math.round(Math.max(0, ...hits))} of ${P.stats.maxHp} at the most, ${Math.max(...T.map((q) => Math.hypot(q.v.x, q.v.y, q.v.z))).toFixed(0)} m/s`);
  // gone by the time it is there
  o.make(); fresh(); onGo = (q) => { q.d = q.a.distanceTo(hold); const l = Math.hypot(q.v.x, q.v.z) || 1, k = V(q.v.z / l * 6, 0, -q.v.x / l * 6), f = hold.clone().add(k), g = hold.clone().sub(k); hold = f.distanceTo(far) < g.distanceTo(far) ? f : g; }; hold = far.clone(); frame(16); if (T.length < 2) frame(40, () => T.length < 2 || A.clock() - T[T.length - 1].t < 2.5); const m = T.filter((q) => q.hit).length, past = T.filter((q) => q.d && !q.wall && !o.bursts).every((q) => { const e = way(q, q.te); return e.distanceTo(q.a) > q.d + 2.5; });
  check(T.length >= 2 && m <= T.length * 0.34 && past, `${name}: ${m} of ${T.length} strike who is 6 m off by then, and those that miss go on`);
  // a wall between, from the moment it is let go
  o.make(); fresh(); hold = far.clone(); const ray = G.world.raycast; let wall = false, c = null, u = null, D = 0; // (square to the way there, six tenths of it - eight, for the one that lets go of it that far up -, from the middle of it as it winds up)
  const put = () => { c = o.at().clone().setY(2); u = far.clone().setY(UP + 1).sub(c); D = u.length() * (id === 'behemoth' ? 0.8 : 0.6); u.normalize(); return true; };
  G.world.raycast = function (p, d, L) { const r = ray.apply(this, arguments); if (!wall) return r; const k = d.dot(u), s = D - p.clone().sub(c).dot(u); if (k <= 1e-6 || s < 0) return r; const t = s / k; return t <= L && (!r || r.t > t) ? { t, point: p.clone().addScaledVector(d, t), normal: u.clone().negate(), c: {} } : r; };
  let w = 0, thru = 0; onGo = (q) => { const e = way(q, q.te); if (!wall) return; w++; q.wl = true; if (e.sub(c).dot(u) > D + 0.15) thru++; };
  const mid = () => { wall = o.act() && put(); }; frame(14, mid); if (!w) frame(40, () => { mid(); return !w; }); if (w) frame(2.5, mid); G.world.raycast = ray; check(w > 0 && !thru && !T.some((q) => q.hit && q.wl), `${name}: ${w} thrown with a wall between, ${thru} through it, ${T.filter((q) => q.hit && q.wl).length} strike`);
  // dead with it in the air, dead with it in the hand, and the area over
  const ends = []; for (const how of ['fly', 'hand', 'clear']) { o.make(); fresh(); hold = far.clone(); let done = false; onGo = () => { if (how !== 'hand') done = true; }; frame(24, () => { if (how === 'hand' && o.hand()) done = true; if (done) return false; }); if (how === 'clear') o.clear(); else o.kill(); frame(0.6); ends.push(done ? o.left() : -1); }
  check(ends.every((x) => x === 0), `${name}: dead with it in the air, in the hand, the area over: ${ends.join(' ')} left`);
  check(!fault, `${name}: no errors ${fault}`);
}
if (big.length) {
  for (const id in HA.TH) { const b = { def: { id } }, D = HA.T[id]; let t = 0, run = 0, most = 0, two = 0, last = null; for (let i = 0; i < 4000; i++) { const d = HA.order(b)[0]; HA.took(b, d); if (d === D) { if (last === D) two++; run = 0; } else { t++; most = Math.max(most, ++run); } last = d; } if (arg.length ? arg.includes(id) : id === 'boneking') check(Math.abs(t / 4000 - 0.7) < 0.06 && most <= 3 && !two, `${id}: thrown ${Math.round(t / 40)}% of the time, ${most} running at the most, the other twice running ${two} times`); }
  const w = H.area(7, 'elite', 'battlefield', 7001, {}), GM = G.game; H.enter(w); GM.state = 'playing'; GM.transitioning = false; GM.stage = 'elite'; const S = G.Hunt.plan.list.slice().sort((a, b) => b.s.a - a.s.a)[0].s; HA.order = (b) => [HA.TH[b.def.id] || HA.T[b.def.id]]; let b = null; P.cls = 'soldier';
  const clear = () => { BS.clear(); G.vfx.clear(); }, hang = (() => { for (let r = 8; r > 3; r -= 1) for (let a = 0; a < 6.28; a += 0.3) { const p = V(S.x + r * Math.sin(a), UP, S.z + r * Math.cos(a)); if (w.boxFree(p.x - 1, 4, p.z - 1, p.x + 1, 11, p.z + 8) && w.los(V(S.x, 3, S.z), p) && G.Hunt.inside({ hu: { s: S } }, p.x, p.z) !== false) return p; } return V(S.x + 5, UP, S.z); })();
  for (const id of big) trial(id, id, {
    hang, at: () => b.pos, act: () => b.act && b.act.k === 'air' && b.act.st && !b.act.st.on && b.act.st.t > 0.3, hand: () => b.act && b.act.k === 'air' && b.act.st && !b.act.st.on && b.act.st.t > 0.4, bursts: !!(HA.TH[id] || HA.T[id]).fuse || !!(HA.TH[id] || HA.T[id]).tether,
    make() { BS.clear(); G.vfx.clear(); E.list.length = 0; for (const k of ['zones', 'projectiles']) if (C[k]) C[k].length = 0; G.Hunt.plan = { w, n: GM.area, done: false, list: [{ id, s: S, i: 0, hpK: 2, frac: 1, down: false, awake: false, b: null }] }; GM.objective = { kind: 'elite', total: 1, waves: [] }; BS.tick(0.001); b = BS.active; b.cd = 1; b.graceT = 0; },
    kill() { b.hp = 0; b.dead = true; b.act = null; }, clear, left: () => HA.flying.length + HA.FLY.length,
  });
  BS.clear(); G.Hunt.plan = null;
}
if (small.length) {
  const w = H.area(1, 'combat', H.keys[0], 7), GM = G.game; H.enter(w); GM.state = 'playing'; P.cls = 'soldier'; P.resetRun(); if (G.Arrival) G.Arrival.safe = G.Arrival.mine = () => false; w.updateFlow = () => {}; w.floorBelow = (x, y, z) => (y >= -0.05 ? 0 : -100); w.los = () => true; w.boxFree = () => true; w.bodyFree = () => true; w.destructibles.length = 0;
  w.raycast = (o, d, max) => { if (d.y >= -1e-6) return null; const t = -o.y / d.y; return t >= 0 && t <= max ? { t, point: o.clone().addScaledVector(d, t), normal: V(0, 1, 0), c: { surf: 'stone' } } : null; };
  const can0 = {}; for (const k in MV.AIRMORE) { const m = MV.AIRMOVE[k]; can0[k] = m.can; m.can = () => null; } let e = null;
  for (const id of small) trial(id, id, {
    hang: V(0, UP, -7), at: () => e.pos, bursts: id === 'ff_slag', burst: id === 'ff_slag', act: () => (e.attackState && e.attackState.wind && !e.attackState.on && e.attackState.t > 0.3), hand: () => e.attackState && !e.attackState.on && e.attackState.t > 0.4,
    make() { E.list.length = 0; G.vfx.clear(); for (const k of ['zones', 'projectiles']) if (C[k]) C[k].length = 0; e = E.spawn(G.ENEMY_BY_ID[id], 1, V(0, 0, 0), {}); if (!E.list.includes(e)) E.list.push(e); e.awake = e.aggro = e.alerted = true; e.speed = 0.01; e.hp = e.maxHp = 1e9; },
    kill() { e.hp = 0; if (e.die) e.die({}); e.alive = false; }, clear() { E.list.length = 0; G.vfx.clear(); }, left: () => MV.airLive.length,
  });
  for (const k in can0) MV.AIRMOVE[k].can = can0[k];
}
if (!arg.length) { G.Duel = G.Duel || {}; const d = G.Duel.authority; G.Duel.authority = false; fresh(); frame(8); check(!T.length, `none of it in a duel's hall (${T.length})`); G.Duel.authority = d; }
console.log(bad ? `\nAIR THROW CHECK FAILED (${bad})` : '\nAIR THROW CHECK PASSED'); process.exit(bad ? 1 : 0);
