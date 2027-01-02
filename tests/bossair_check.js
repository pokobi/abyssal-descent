'use strict';
// The guardians' blows at one who stays up in the air (js/fboss_air.js), without a browser: the page's scripts in a bare node vm.
// For each guardian that has one, 8 m up, a few times over:
//   1 whoever hangs there is struck, AIR.HOLD s after the aim at the soonest (but for the size of the thing: 0.05)   2 so is whoever drifts one way on the pack, most of the time   3 whoever
//   turns about as it is aimed, or lets go and falls, is out of half of them, the turn the surer way (2 and 3: over all the guardians asked for)
//   4 two and three of it in one hall: none of these blows is called off before it is aimed (multiboss.js isBig), one guardian at a time
//   5 cut short, it leaves no mark behind
//   node tests/bossair_check.js [fb_grave fb_castle ...]      (all of them: some minutes)
const H = require('./headless/game.js'), { G, P, K } = H, C = G.combat, BS = G.bosses, V = G.U.V, A = G.Air;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); }; if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
{ const Q = H.THREE.Vector3.prototype; if (!Q.clampLength) Q.clampLength = function (a, b) { const l = this.length() || 1; return this.multiplyScalar(Math.max(a, Math.min(b, l)) / l); }; }
let bad = 0; const SUM = { side: [0, 0], turn: [0, 0], drop: [0, 0] }; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; };
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(G.AirBoss), N = 3, UP = 8, DT = 1 / 60;
A.only = 'B';   // (of one that has both, what is not thrown: for that, bossthrow_check.js)
P.cls = 'para'; G.game.stage = 'boss'; let hits = 0; C.damagePlayer = (a) => { if (a > 0) hits++; return a; };
for (const id of ids) {
  const f = id.slice(3), w = H.area(7, 'boss', f, 7001, {}), GM = G.game, AD = w.arenaD || w.D; H.enter(w); GM.state = 'playing'; GM.bossEngaged = true;
  let b = null, hold = null, fault = ''; G.fault = (k, e) => { fault = fault || String(e && e.stack).slice(0, 300); };
  const step = (n, fn) => { for (let i = 0; i < n; i++) {
    GM.time += DT; H.ctx.NOW += DT * 1000; P.hp = P.stats.maxHp; P.st = {}; P.dragT = 0; P.invulnT = 0;
    if (hold) { P.pos.copy(hold); P.vel.set(0, 0, 0); P.grounded = false; } else { G.Para.add(999); H.frame(DT); }
    G.enemies.update(DT); (BS.list.length > 1 ? BS.tick : BS.update).call(BS, DT); C.update(DT); G.vfx.update(DT); if (fn && fn(i) === false) return; } };
  const start = (n) => { const s = BS.setFor; if (n > 1) BS.setFor = () => Array(n).fill(id); BS.clear(); G.enemies.list.length = 0; C.projectiles.length = 0; K.down.clear(); hold = V(w.W / 2, UP, AD / 2 + 8); BS.startArea(7, w); BS.setFor = s; b = BS.active; for (const q of BS.list.length ? BS.list : [b]) { q.state = 'fight'; q.cd = 99; } A.reset(); hits = 0; };
  const go = () => { start(1); const s = b.bp || b.pos; hold = V(s.x + 1, UP, s.z + (s.z < AD / 2 ? 14 : -14)); step(200, () => !A.up()); b.act = null; b.state = 'fight'; if (!A.bossMay(b, A.bossPick(b))) { hold = V(s.x + 1, UP, s.z + (s.z < AD / 2 ? 14 : -14)); step(20); b.act = null; } if (!A.bossMay(b, A.bossPick(b))) return null; b.act = A.bossAct(b); b.act.sp = Object.assign({}, b.act.sp, { row: 1 }); return b.act; };
  for (const mode of ['none', 'side', 'turn', 'drop']) {
    let n = 0, hit = 0, soon = 9;
    for (let r = 0; r < N; r++) {
      const a = go(); if (!a) continue; n++; hits = 0; let lock = 0, got = 0, after = 0;
      step(600, () => {
        b.cd = 9; const q = b.bp || b.pos; if (a.ph === 1 && !lock) lock = A.clock();
        if (mode !== 'none' && a.on && (mode === 'drop' ? a.ph === 1 : a.ph === 0 && A.clock() - a.ts > 0.1)) hold = null;
        if (!hold) { K.down.clear(); if (b.act === a) P.yaw = Math.atan2(q.x - P.pos.x, q.z - P.pos.z) + Math.PI; if (mode !== 'drop') { K.down.add(mode === 'turn' && a.ph > 0 ? 'right' : 'left'); if (P.pos.y < UP) K.down.add('jump'); } }
        if (hits && !got) { got = 1; soon = Math.min(soon, A.clock() - lock); } return b.act === a || ++after < 60;
      });
      hit += got;
    }
    if (mode === 'none') { check(n > 0 && hit === n, id + ': struck where they hang ' + hit + '/' + n); check(soon >= A.HOLD - 0.05, id + ': ' + soon.toFixed(2) + ' s from the aim at the soonest'); }
    else { SUM[mode][0] += hit; SUM[mode][1] += n; console.log('     ' + id + ' ' + mode + ': ' + hit + '/' + n + ' struck'); }
  }
  for (const n of [2, 3]) {
    start(n); const L = BS.list.slice(), S = new Map(); let most = 0; L.forEach((q, i) => { q.cd = i; });
    for (const q of L) { const ch = q.choose; q.choose = function () { const r = ch.apply(this, arguments); if (this.act && this.act.airB) S.set(this.act, -1); return r; }; }
    step(60 * 25, () => { let k = 0; for (const q of L) if (q.act && q.act.airB) { k++; if (q.act.on) S.set(q.act, Math.max(S.get(q.act) ?? -1, q.act.ph)); } most = Math.max(most, k); });
    const cut = [...S.keys()].slice(0, -1).filter((a) => a.ph < 1).length; check(S.size > 0 && cut === 0 && most === 1, `${id} x${n}: ${S.size} begun, ${cut} called off before the aim, ${most} at a time`);
  }
  { const a = go(); if (a) { step(40); b.act = null; step(60, () => { b.cd = 9; b.act = null; }); check(!b._air && !A.marks().length, id + ': cut short, nothing left of it'); } }
  { const a = go(); if (a) { step(3); const m = A.marks().length, plain = a.sp.plain; /* (a thing thrown by hand has no mark) */ b.act = A.bossAct(b); step(2); const n = A.marks().length; b.act = null; step(60, () => { b.act = null; b.cd = 9; }); check((m > 0 || plain) && !A.marks().length, `${id}: one begun in the frame another was cut, ${m} then ${n} marks, ${A.marks().length} after`); } }
  check(!fault, id + ': no error ' + fault);
}
{ const q = (m) => SUM[m][0] / Math.max(1, SUM[m][1]), s = (m) => m + ' ' + SUM[m].join('/'); check(q('side') >= 0.7, 'one who drifts straight on is struck: ' + s('side')); check(q('turn') <= 0.4 && q('turn') + q('drop') <= 1.1, 'one who turns about, or lets go, as it is aimed is out of it: ' + s('turn') + ', ' + s('drop')); }
console.log(bad ? bad + ' FAILED' : 'all fine'); process.exit(bad ? 1 : 0);
