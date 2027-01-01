'use strict';
// The guardians' blows at one who stays up in the air (js/fboss_air.js) in a shared game, with no page: the host stands on the floor right by the guardian,
// a guest hangs 8 m up further off. The blow is begun at the guest though the host is nearer, stays theirs to its end, and hurts nobody else; the other way
// round (the host up, the guest on the floor) it is the host's; with both on the floor there is none; 不屈の城塞 on the floor draws the guardian off it.
//   node tests/coop/bossair_coop_check.js [fb_grave fb_castle ...]      (all of them: some minutes)
const H = require('../headless/game.js'), G = H.G, P = H.P, V3 = H.THREE.Vector3, C = G.combat, BS = G.bosses, A = G.Air, K = G.Coop;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); }; if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
{ const Q = V3.prototype; if (!Q.clampLength) Q.clampLength = function (a, b) { const l = this.length() || 1; return this.multiplyScalar(Math.max(a, Math.min(b, l)) / l); }; }
let bad = 0; const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) bad++; };
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(G.AirBoss), DT = 1 / 30, UP = 8;
let mine = [], sent = []; const air = () => { const b = BS.active; return !!(b && b.act && b.act.airB); };
C.damagePlayer = (a, o) => { if (a > 0 && !(o && o.src === 'aoe')) mine.push(air()); return a; };   // (what another of its blows left burning on the floor is not this one's)
K.net = {}; K.relay = () => {}; K.feed = () => {}; K.msg = () => {}; K.send = (m, to) => { if (m && m.t === 'dmg') sent.push([to, air()]); };
K.tollOf = () => 1; for (const m of require('fs').readFileSync(require('path').join(__dirname, '../../js/coop/host.js'), 'utf8').matchAll(/\bK\.(\w+)\(/g)) if (K[m[1]] === undefined) K[m[1]] = () => {}; // (the rest of a shared game is not here)
K.installHost();
const ours = new WeakSet(); { const sh = A.shoot; A.shoot = function () { const n = new Set(C.projectiles), r = sh.apply(this, arguments); for (const p of C.projectiles) if (!n.has(p)) ours.add(p); return r; }; }   // (the shots of these blows, not of its others)
for (const id of ids) {
  const f = id.slice(3), w = H.area(7, 'boss', f, 7001, {}), GM = G.game, AD = w.arenaD || w.D; H.enter(w); GM.state = 'playing'; GM.bossEngaged = true;
  let fault = ''; G.fault = (k, e) => { fault = fault || String(e && e.stack).slice(0, 300); };
  const rp = { id: 1, name: 'B', pos: new V3(), to: new V3(), vel: new V3(), dead: false, hp: 50, maxHp: 100, ps: 0, bz: 0, gnd: 1, st: {} };
  K.live = true; K.role = 'host'; K.id = 0; K.players.clear(); K.players.set(0, { id: 0 }); K.players.set(1, rp);
  const go = (upH, upG, T, bz) => {
    BS.clear(); G.enemies.list.length = 0; C.projectiles.length = 0; A.reset(); BS.startArea(7, w); const b = BS.active, c = b.bp || b.pos; b.state = 'fight'; if (b.cd > 3) b.cd = 1; mine = []; sent = []; rp.bz = bz || 0;
    const acts = new Map(), by = new Set();   // (a shot strikes a guest on the guest's own page: here it is enough that it goes through them)
    for (let i = 0; i < T / DT; i++) {
      GM.time += DT; H.ctx.NOW += DT * 1000; b.hp = b.maxHp; const s = c.z < AD / 2 ? 1 : -1, put = (v, d, y, x) => v.set(w.W / 2 + x, y, Math.max(3, Math.min(AD - 3, c.z + s * d)));
      const fl = (v) => { const y = w.floorBelow(v.x, 3, v.z); if (y > -50) v.y += y; };
      const still = air();   // (they hold still while it strikes: one that leaps at them is not backed away from)
      if (!still) { put(P.pos, upH ? 13 : 6, upH ? UP : 0, 3); fl(P.pos); } P.vel.set(0, 0, 0); P.grounded = !upH; P.dead = false; P.hp = P.stats.maxHp; P.st = {}; P.dragT = 0; P.invulnT = 0; P.liftVy = null;
      if (!still) { put(rp.to, upG ? 13 : 6, upG ? UP : 0, -3); fl(rp.to); } rp.pos.copy(rp.to); rp.gnd = upG ? 0 : 1;
      try { G.enemies.update(DT); BS.update(DT); C.update(DT); G.vfx.update(DT); } catch (e) { fault = fault || e.stack.slice(0, 400); }
      for (const p of C.projectiles) if (ours.has(p) && Math.hypot(p.pos.x - rp.to.x, p.pos.y - rp.to.y - 1, p.pos.z - rp.to.z) < 1.6) by.add(p);
      const a = b.act; if (a && a.airB) { const q = acts.get(a) || { who: new Set(), ph: -1 }; if (a.on) { q.who.add(a.who); q.who.add(b._cpT); q.ph = Math.max(q.ph, a.ph); } acts.set(a, q); }
    }
    return { n: acts.size, who: [...new Set([...acts.values()].flatMap((q) => [...q.who]))].join(), aimed: [...acts.values()].filter((q) => q.ph > 0).length, me: mine.filter((x) => x).length, them: sent.filter((x) => x[0] === 1 && x[1]).length + by.size };
  };
  let r = go(false, true, 30); check(r.n > 1 && r.who === '1' && r.them > 0 && !r.me, `${id}: a guest up, the host nearer on the floor: ${r.n} begun, ${r.aimed} aimed, at ${r.who}; struck: the guest ${r.them}, the host ${r.me}`);
  r = go(true, false, 30); check(r.n > 1 && r.who === '0' && r.me > 0 && !r.them, `${id}: the host up, a guest nearer on the floor: ${r.n} begun, ${r.aimed} aimed, at ${r.who}; struck: the host ${r.me}, the guest ${r.them}`);
  r = go(false, false, 15); check(!r.n, `${id}: both on the floor: none (${r.n})`);
  r = go(true, false, 15, 1); check(!r.n, `${id}: the guest on the floor with 不屈の城塞: none at the host up there (${r.n})`);
  check(!fault, id + ': no error ' + fault);
}
console.log(bad ? bad + ' FAILED' : 'all fine'); process.exit(bad ? 1 : 0);
