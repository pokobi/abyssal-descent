'use strict';
// 技師's machines on the fields' own ground, with no page (js/engineer.js): on the foundry's carriages and lifts they go with the plate, none
// stands on a belt or half on a plate that will leave; on a pillar that sinks they sink with it and are taken up once it is gone; the gun that
// walks after you (自走式) is never left in the air by any of it, and comes to rest neither in the way out, nor in a doorway, nor before a
// chest; a wall made of what stands between two walls is no wider than the gap.
//   node tests/engineer_ground_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P, V3 = H.THREE.Vector3;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  const EN = G.Engineer, F = G.FieldGen || G.Fields, DT = 1 / 60; P.cls = 'engineer'; EN.hud = () => {}; G.EngFx = null;
  const go = (field, seed) => { const w = H.area(1, 'combat', field, seed); H.enter(w); G.game.state = 'playing'; P.resetRun(); P.perks = []; G.enemies.list.length = 0; for (const m of EN.list.slice()) EN.drop(m, 'gone'); if (G.Arrival) G.Arrival.safe = () => false; G.Classes.state().scrap = 200; return G.world; };
  const stand = (x, y, z) => { P.pos.set(x, y, z); P.vel.set(0, 0, 0); P.grounded = true; P.dead = false; }, set = (k, c, o) => EN.land(Object.assign({ k, p: [c.x, c.y, c.z], y: 0, l: k === 'wall' ? 2 : 0, c: 10, g: k === 'gun' ? { id: 's_wasp', a: {} } : null }, o || {}));
  const spot = (k, x, y, z) => EN.spot(k, 0, { p: new V3(x, y, z), ok: true });
  const afloat = (m) => { const f = G.world.floorBelow(m.pos.x, m.pos.y + 0.4, m.pos.z); return f > -50 ? m.pos.y - f : 99; };
  const tickF = F && F.tickMovers, run = (s, f) => { for (let i = 0; i < s * 60; i++) { G.game.time += DT; if (G.world.movers) tickF(G.world, DT); if (G.world.pillars && F.tickPillars) F.tickPillars(G.world, DT); if (f) f(); EN.tick(DT); } };
  check(!!tickF, 'the foundry\'s machines can be turned');
  let plates = 0, lifts = 0, belts = 0, half = 0, off = 0, drift = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const w = go('foundry', seed); run(0.05);
    for (const m of (w.movers || [])) {
      const c = m.col, x = (c.x0 + c.x1) / 2, z = (c.z0 + c.z1) / 2; stand(x, c.y1, z + 1.2);
      const q = spot('supply', x, c.y1, z); if (!q.ok) { if (w.boxFree(x - 0.6, c.y1 + 0.15, z - 0.6, x + 0.6, c.y1 + 1.3, z + 0.6)) check(false, `seed ${seed}: a plate that takes none`); continue; } // (at its stop by a furnace: no room there)
      for (const k of EN.list.slice()) EN.drop(k, 'gone'); const s = set('supply', q.at); m.dy ? lifts++ : plates++;
      run(0.1); run(m.period * 1.05, () => { stand((c.x0 + c.x1) / 2, c.y1, (c.z0 + c.z1) / 2 + 1); off = Math.max(off, Math.abs(s.pos.y - c.y1)); drift = Math.max(drift, Math.abs(s.pos.x - (c.x0 + c.x1) / 2) + Math.abs(s.pos.z - (c.z0 + c.z1) / 2)); });
      if (s.gone) check(false, `seed ${seed}: one lost off a plate`);
      // half over its edge
      const e = spot('supply', c.x1 - 0.1, c.y1, z); if (e.ok && !EN.list.length) half++;
    }
    for (const b of w.belts || []) { belts++; const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2; stand(x, b.y, z + 1); if (spot('gun', x, b.y, z).ok || spot('fence', x, b.y, z).ok || spot('wall', x, b.y, z).ok) check(false, `seed ${seed}: one set down on a belt`); }
  }
  check(plates > 3 && lifts > 3 && belts > 3, `plates ${plates}, lifts ${lifts}, belts ${belts} looked at`);
  check(off < 0.1 && drift < 0.2, `on a plate it goes with it (off by ${off.toFixed(3)} m up, ${drift.toFixed(3)} along)`); check(!half, 'none half over the edge of one');
  // ---- 自走式 behind one who rides the plates
  let air = 0, lost = 0, trips = 0, left = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const w = go('foundry', seed); run(0.05); P.perks = ['engineer_2a'];
    for (const m of (w.movers || []).slice(0, 4)) {
      const c = m.col, a = m.dx ? { x: m.x0 - 3, z: (m.z0 + m.z1) / 2 } : m.dz ? { x: (m.x0 + m.x1) / 2, z: m.z0 - 3 } : null; let a2 = null; if (!a) { const t = [[-3, 0], [0, -3], [3, 0], [0, 3]].map(([x, z]) => ({ x: (m.x0 + m.x1) / 2 + x, z: (m.z0 + m.z1) / 2 + z })).find((p) => Math.abs(w.floorBelow(p.x, m.y + 0.5, p.z) - m.y) < 0.1); if (!t) continue; a2 = t; }
      const s0 = a || a2; for (const k of EN.list.slice()) EN.drop(k, 'gone'); const y = w.floorBelow(s0.x, m.y + 0.5, s0.z); if (Math.abs(y - m.y) > 0.3) continue;
      stand(s0.x, y, s0.z); const g = set('gun', { x: s0.x, y, z: s0.z }); if (!g) continue; trips++; let worst = 0; const L = []; const see = () => { L.push(g.gone || g.hop ? 0 : afloat(g)); if (L.length > 12) L.shift(); if (L.length === 12) worst = Math.max(worst, Math.min(...L)); }; // (a fifth of a second of it: a step down is not at once)
      const walkTo = (q, sp) => { for (let i = 0; i < 400; i++) { const t = q(), dx = t.x - P.pos.x, dz = t.z - P.pos.z, d = Math.hypot(dx, dz); if (d < 0.1) return; const s = Math.min(d, sp * DT); stand(P.pos.x + dx / d * s, t.y, P.pos.z + dz / d * s); run(DT, see); } };
      // (on to it, along with it there and back, and off again)
      for (let i = 0; i < 900 && (m.ox || m.oy || m.oz); i++) run(DT, see);
      walkTo(() => new V3((c.x0 + c.x1) / 2, c.y1, (c.z0 + c.z1) / 2), 5.5); run(m.period * 1.3, () => { stand((c.x0 + c.x1) / 2, c.y1, (c.z0 + c.z1) / 2); see(); });
      for (let i = 0; i < 900 && (m.ox || m.oy || m.oz); i++) run(DT, () => { stand((c.x0 + c.x1) / 2, c.y1, (c.z0 + c.z1) / 2); see(); });
      walkTo(() => new V3(s0.x, y, s0.z), 5.5); run(m.period, see);
      air = Math.max(air, worst); if (g.gone) lost++; else if (g.pos.distanceTo(P.pos) > 14) left++;
    }
  }
  check(trips > 8 && air < 0.45, `自走式 over ${trips} rides: never in the air (${air.toFixed(2)} m at most)`); check(!lost && !left, `and never lost or left behind (${lost}, ${left})`);
  // ---- a pillar that goes
  { const w = go('pillars', 5); let n = 0, gone = 0, high = 0; for (const p of (w.pillars || []).slice(0, 8)) {
    for (const k of EN.list.slice()) EN.drop(k, 'gone'); const x = (p.x0 + p.x1) / 2, z = (p.z0 + p.z1) / 2; stand(x, p.col.y1, z + 0.5); p.col.alive = true; const s = set('supply', { x, y: p.col.y1, z }); if (!s) continue; n++; run(0.1);
    for (let i = 0; i < 120; i++) { p.col.y1 -= 0.05; G.game.time += DT; EN.tick(DT); if (!s.gone) high = Math.max(high, Math.abs(s.pos.y - p.col.y1)); } p.col.alive = false; for (let i = 0; i < 240; i++) { G.game.time += DT; EN.tick(DT); } if (s.gone) gone++; p.col.alive = true; p.col.y1 = p.top; }
  check(n > 3 && high < 0.1, `on a pillar that sinks it sinks with it (${high.toFixed(2)})`); check(gone === n, `and is taken up once there is nothing under it (${gone} of ${n})`); }
  // ---- where the gun that walks comes to rest
  let rests = 0, badRest = [], far = 0;
  const DB = H.keys.filter((k) => !/backroom|blue/.test(k));
  for (const [i, field] of DB.entries()) {
    const w = go(field, 20 + i); P.perks = ['engineer_2a']; const ex = (w.exits || [])[0]; if (!ex || ex.gx0 === undefined) continue;
    const y0 = w.floorBelow(ex.x, 1.5, 9); if (!(Math.abs(y0) < 0.4) || !w.los(new V3(ex.x, 1.2, 9), new V3(ex.x, 1.2, 1.2))) continue;
    stand(ex.x, y0, 9); const g = set('gun', { x: ex.x, y: y0, z: 9 }); if (!g) continue;
    for (const stopZ of [1, 2, 3, 4.5, 6]) { stand(ex.x, y0, 9); g.pos.set(ex.x, y0, 9); g.q.length = 0; g.last = null; g.moving = false; for (let z = 9; z > stopZ; z -= 0.09) { stand(ex.x, w.floorBelow(ex.x, 1.5, z), z); run(DT); } run(1.5); rests++; if (Math.abs(g.pos.x - ex.x) < 2.5 && g.pos.z < 2.9) badRest.push(`${field} ${stopZ}: z ${g.pos.z.toFixed(1)}`); far = Math.max(far, g.pos.distanceTo(P.pos)); }
  }
  check(rests > 20 && !badRest.length, `it never comes to rest in the way out (${rests} tries${badRest.length ? ': ' + badRest.slice(0, 4).join(', ') : ''}; ${far.toFixed(1)} m behind at most)`);
  // a wall with one doorway in it, across open ground
  { const w = go(H.keys[0], 7); w.interactables = []; w.exits = []; const X = Math.round(w.W / 2), Z = Math.round(w.D / 2); w.addCollider(X - 15, 49, Z - 15, X + 15, 50, Z + 15); w.addCollider(X - 15, 50, Z - 0.3, X - 0.8, 54, Z + 0.3); w.addCollider(X + 0.8, 50, Z - 0.3, X + 15, 54, Z + 0.3); P.perks = ['engineer_2a']; let in_ = 0, n = 0, d1 = 0;
    for (let stop = 0.5; stop < 9; stop += 0.4) { for (const k of EN.list.slice()) EN.drop(k, 'gone'); stand(X, 50, Z - 7); const g = set('gun', { x: X, y: 50, z: Z - 7 }); for (let z = Z - 7; z < Z + stop; z += 0.09) { stand(X, 50, z); run(DT); } run(1.5); n++; if (Math.abs(g.pos.z - Z) < 1) in_++; d1 = Math.max(d1, g.pos.distanceTo(P.pos)); }
    check(!in_ && n > 15 && d1 < 9, `nor in a doorway (${in_} of ${n}; ${d1.toFixed(1)} m behind at most)`);
    const chest = { pos: new V3(X, 50, Z + 10), used: false }; w.interactables = [chest]; for (const k of EN.list.slice()) EN.drop(k, 'gone'); stand(X, 50, Z + 3); const g = set('gun', { x: X, y: 50, z: Z + 3 }); for (let z = Z + 3; z < Z + 13.2; z += 0.09) { stand(X, 50, z); run(DT); } run(1.5); check(g.pos.distanceTo(chest.pos) >= 1.35, `nor before a chest (${g.pos.distanceTo(chest.pos).toFixed(1)} m from it)`); w.interactables = [];
    // ---- joined in a gap of 1.6 m
    for (const k of EN.list.slice()) EN.drop(k, 'gone'); P.perks = ['engineer_2b']; stand(X, 50, Z - 3); P.yaw = 0; const t = set('supply', { x: X, y: 50, z: Z }), q = spot('wall', X, 50, Z); check(q.fuse === t && (!q.ok || q.len <= 1.65), `a wall joined to a 補給機 in a doorway is no wider than it (${q.ok ? q.len + ' m' : 'refused'})`);
    EN.drop(t, 'gone'); const t2 = set('supply', { x: X, y: 50, z: Z + 5 }); stand(X, 50, Z + 2); const q2 = spot('wall', X, 50, Z + 5); check(q2.ok && q2.len >= 2.9, `in the open its whole length (${q2.len} m)`); w.exits = [{ x: X, z: Z + 6, gx0: X - 2.5, gx1: X + 2.5 }]; check(!spot('wall', X, 50, Z + 5).ok && !spot('fence', X, 50, Z + 6.5).ok, 'and no wall before the way out'); EN.drop(t2, 'gone'); }
} catch (e) { console.error(e); bad++; }
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
