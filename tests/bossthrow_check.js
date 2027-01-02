'use strict';
// What the guardians throw at one who stays up in the air (js/fboss_throw.js), without a browser. For each of them, 8 m up:
//   1 it takes the thing up 0.6 s and more before it leaves the hand, and no mark is laid on anyone   2 the thing leaves from where it was held, and no faster than can be followed
//   3 whoever hangs there is struck   4 one that misses goes on past them and ends at something solid, going through nothing on its way   5 cut short, or the guardian gone,
//   nothing is left in the hand, in the air or on the floor   6 of ten such blows seven are thrown, where it has both
//   node tests/bossthrow_check.js [fb_mall ...]      (all of them: some minutes)
const H = require('./headless/game.js'), { G, P } = H, C = G.combat, BS = G.bosses, V = G.U.V, A = G.Air;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); }; if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
{ const Q = H.THREE.Vector3.prototype; if (!Q.clampLength) Q.clampLength = function (a, b) { const l = this.length() || 1; return this.multiplyScalar(Math.max(a, Math.min(b, l)) / l); }; }
let bad = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; };
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(A.throws), UP = 8, DT = 1 / 60, N = 4;
let hits = 0; C.damagePlayer = (a) => { if (a > 0) hits++; return a; };
for (const id of ids) {
  const w = H.area(7, 'boss', id.slice(3), 7001, {}), GM = G.game, AD = w.arenaD || w.D, sp = A.throws[id]; H.enter(w); GM.state = 'playing'; GM.bossEngaged = true; A.only = 'T';
  let b = null, hold = null, fault = ''; G.fault = (k, e) => { fault = fault || String(e && e.stack).slice(0, 300); }; const ce = H.ctx.console.error; H.ctx.console.error = (...a) => { G.fault('', a.find((x) => x && x.stack) || a[0]); };
  const step = (n, fn) => { for (let i = 0; i < n; i++) { GM.time += DT; H.ctx.NOW += DT * 1000; P.hp = P.stats.maxHp; P.st = {}; P.dragT = 0; P.invulnT = 0; P.pos.copy(hold); P.vel.set(0, 0, 0); P.grounded = false; G.enemies.update(DT); BS.update(DT); C.update(DT); G.vfx.update(DT); if (fn && fn(i) === false) return; } };
  const go = () => {
    BS.clear(); G.enemies.list.length = 0; C.projectiles.length = 0; C.muteHostileUntil = 0; hold = V(w.W / 2, UP, AD / 2 + 8); BS.startArea(7, w); b = BS.active; b.state = 'fight'; b.cd = 99; A.reset(); hits = 0; const s = b.bp || b.pos;
    for (const d of [13, 10, 16]) { const z = s.z + (s.z < AD / 2 ? d : -d); hold = V(s.x + 1, UP, z); step(110, () => { b.cd = 9; b.act = null; b.state = 'fight'; }); if (A.bossMay(b, A.bossPick(b))) break; } if (!A.bossMay(b, A.bossPick(b))) return null; b.act = A.bossAct(b); b.act.sp = Object.assign({}, b.act.sp, { row: 1 }); return b.act;
  };
  const mine = () => C.projectiles.filter((p) => p.th), shown = () => Object.values(b._th).some((h) => h.visible);
  let n = 0, hit = 0, off = 0, fast = 0, slow = 9, marks = 0, air = 0, late = 9, past = 0, ends = 0, thru = 0, gone = 0; const kinds = new Set();
  for (let r = 0; r < N * 2; r++) {
    const a = go(); if (!a) continue; b._thK = r; const miss = r >= N; let took = 0, w0 = null, L = null, from = null, at = null, far = 0, was = null, solid = false, sky = false; if (!miss) n++;
    step(420, () => {
      b.cd = 9; marks = Math.max(marks, A.marks().length); if (a.took && !took) took = A.clock(); if (a.ph === 0 && b._thW) w0 = b._thW.clone();
      const S = mine(); if (S.length && !L) { L = S[0]; kinds.add(L.th); from = a.from.clone(); at = a.at.clone(); off = Math.max(off, w0 ? from.distanceTo(w0) : 9); slow = Math.min(slow, A.clock() - took); late = Math.min(late, a.W); fast = Math.max(fast, L.vel.length()); air = Math.max(air, a.T); was = L.pos.clone(); sky = !L.grav && !w.raycast(L.pos, L.vel.clone().normalize(), 180); const h0 = L.onHitWorld; L.onHitWorld = function () { solid = true; h0.apply(this, arguments); }; if (miss) hold = V(hold.x, UP, hold.z + (hold.z > w.arenaCenter.z ? -0.01 : 0.01)).add(V(-(at.z - from.z), 0, at.x - from.x).normalize().multiplyScalar(5)); }
      if (L) { if (!L.stuck && !A.open(was, L.pos)) thru++; was = L.pos.clone(); far = Math.max(far, L.pos.distanceTo(from)); if (!C.projectiles.includes(L) || L.stuck) return false; }
      return true;
    });
    if (!miss) hit += hits ? 1 : 0; else if (L) { gone++; if (solid || sky || was.y < -2) ends++;   // (sky: nothing at all that way; or down off the edge of everything)
      if (solid || far > from.distanceTo(at) + 3) past++; }
  }
  check(n === N && !marks && late >= 0.6 && slow >= 0.3, `${id} ${[...kinds].join('+')}: begun ${n}/${N}, no mark (${marks}), ${late.toFixed(2)} s to the throw, in the hand for ${slow.toFixed(2)} s`);
  check(off < 0.35 && fast < 36, `${id}: it leaves the hand (${off.toFixed(2)} m from it), ${fast.toFixed(0)} m/s, ${air.toFixed(2)} s on its way at the most`);
  check(hit === n, `${id}: whoever hangs there is struck ${hit}/${n}`);
  check(gone > 0 && past === gone && ends === gone && !thru, `${id}: one that misses ends at something solid ${ends}/${gone}, through nothing (${thru})`);
  { const a = go(); if (a) { step(300, () => { b.cd = 9; return !a.took || a.s.w < 0.5; }); const had = sp.own || shown(); b.act = null; step(3, () => { b.cd = 9; b.act = null; }); check(had && !shown() && !b._air, id + ': cut short, the hand is empty'); } }
  { const a = go(); if (a) { step(300, () => { b.cd = 9; return !mine().length; }); const m = mine().length; C.purgeHostile(); check(m > 0 && !mine().length && !A.thrownLeft.length, id + ': the guardian gone, so is what it threw'); C.muteHostileUntil = 0; } }
  if (sp.way) { A.only = null; let t = 0, k = 0; go(); for (let i = 0; i < 10; i++) { b.act = null; const o = G.AirBoss[id], f = o.ok, h = o.hi && o.hi.ok, r = o.reach; o.reach = 99; o.ok = () => true; b.airD = i; if (A.bossAct(b).id === 'airT') t++; k++; o.ok = f; o.reach = r; } check(t === 7, `${id}: thrown ${t} of ${k}`); }
  check(!fault, id + ': no error ' + fault); H.ctx.console.error = ce;
}
console.log(bad ? bad + ' FAILED' : 'all fine'); process.exit(bad ? 1 : 0);
