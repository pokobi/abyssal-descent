'use strict';
// ホーリークロス (js/priest.js) with no page: what it takes, when it lands, its first blow and its light at Lv1/5/10/15, the undead, how far and how
// high it reaches, what hides one from it, a low roof, a ledge, how much weaker those in it strike and how soon that is over, and that nothing is left over.
//   node tests/cross_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P, V3 = H.THREE.Vector3, C = G.combat;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; }, near = (a, b, e) => Math.abs(a - b) <= (e || 0.01);
try {
  const PR = G.Priest, CR = PR.CROSS, A = G.abilities; P.cls = 'priest'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun(); G.game.time = 100; PR.hud = () => {}; G.PriestFx = null;
  if (G.Arrival) G.Arrival.safe = G.Arrival.mine = () => false;
  const w = G.world, S = G.Classes.state(), sk = P.skills[1], o0 = { rc: w.raycast, fl: w.floorBelow, los: w.los, aim: A.aim, rnd: Math.random }; let walls = [], floor = () => 0, roof = null;
  w.floorBelow = (x, y, z) => { const f = floor(z); return f <= y + 0.02 ? f : -100; };
  w.raycast = (o, d, max) => (d.y > 0.9 && roof !== null && roof > o.y && roof - o.y < max ? { t: roof - o.y, point: o.clone().setY(roof), normal: new V3(0, -1, 0) } : null);
  w.los = (a, b) => !walls.some((q) => (a.z - q.z) * (b.z - q.z) < 0 && a.y + (b.y - a.y) * (q.z - a.z) / (b.z - a.z) < q.h);
  P.pos.set(0, 0, 0); P.yaw = 0; P.pitch = 0;
  const L = G.enemies.list; G.enemies.inRadius = (p, r) => L.filter((e) => e.alive && e.pos.distanceTo(p) < r + e.radius);
  const mk = (id, x, z, y) => { const e = G.enemies.spawn(G.ENEMY_BY_ID[id], 1, new V3(x, y || 0, z), {}); e.pos.set(x, y || 0, z); e.centerRef = null; e.centerPos = () => e.pos.clone().setY(e.pos.y + 0.9); e.radius = 0.5; e.height = 1.8; e.alive = true; e.shield = 0; e.hp = e.maxHp = 1e7; e.burrowed = e.untargetable = false; if (!L.includes(e)) L.push(e); return e; };
  const live = Object.keys(G.ENEMY_BY_ID).find((k) => { const d = G.ENEMY_BY_ID[k]; return !d.undead && !d.flyer && !d.frontArmor && !d.boss && !/mimic/.test(k); }), foe = (x, z, y) => mk(live, x, z, y), bone = (x, z) => mk('skeleton_normal', x, z);
  const lost = (e) => 1e7 - e.hp, tick = (s, f) => { for (let i = 0; i < Math.round(s * 60); i++) { G.game.time += 1 / 60; PR.tick(1 / 60); if (f) f(); } };
  let to = new V3(0, 0, -12); A.aim = (r) => ({ floorPt: to.clone(), r }); const go = () => { S.faith = 100; G.Classes.state().faith = 100; PR.choose('cross'); return PR.perform(sk); };
  Math.random = () => 0.999; L.length = 0;
  check(CR.reach === 25 && PR.BY.cross.cost === 60, '信仰60, up to 25 m off');
  { const a = foe(0, -12.5), sixth = foe(6.3, -12), out = foe(6.8, -12); check(go() && PR.faith() === 40, `信仰 ${PR.faith()}`); let t = 0, hit = 0; tick(0.6, () => { t += 1 / 60; if (!hit && lost(a) > 0) hit = t; }); check(near(hit, 0.5, 0.03), `it strikes ${hit.toFixed(2)} s after the key`);
    check(near(lost(a), 300, 0.5) && near(lost(sixth), lost(a), 0.01) && lost(out) === 0, `its first blow ${lost(a).toFixed(1)}, as much at its rim; beyond 6 m nothing`); tick(6.2); check(near(lost(a), 300 + 480, 1) && !PR.crosses.length, `and ${(lost(a) - 300).toFixed(1)} in its 6 s; then it is gone`); }
  for (const [lv, a, b] of [[0, 300, 80], [4, 525, 140], [9, 1055, 281], [14, 2123, 566]]) { L.length = 0; sk.lv = lv; const e = foe(0, -12.5), u = bone(1, -12.5); go(); tick(0.52); const h = lost(e), hu = lost(u); tick(6.2); const d = (lost(e) - h) / 6, du = (lost(u) - hu) / 6;
    check(Math.abs(h - a) < 1.2 && Math.abs(d - b) < 0.8, `Lv${lv + 1}: ${h.toFixed(0)}, ${d.toFixed(1)} a second`); check(near(hu / h, 2, 0.01) && near(du / d, 2, 0.01), `  アンデッド: ${hu.toFixed(0)}, ${du.toFixed(1)} a second`); } sk.lv = 0;
  // ---- how high, what hides, a roof, a ledge ----
  { L.length = 0; const up = foe(2, -12, 5), over = foe(2, -11, 8); go(); tick(1); check(lost(up) > 0 && lost(over) === 0, 'one flying within its height is struck, one over it is not'); tick(6); }
  { L.length = 0; walls = [{ z: -14, h: 9 }]; const a = foe(0, -11), b = foe(0, -16); go(); tick(7); check(lost(a) > 700 && lost(b) === 0, 'behind a wall: nothing'); walls = [{ z: -14, h: 1.3 }]; L.length = 0; const c = foe(0, -15); go(); tick(1); check(lost(c) > 0, 'a waist-high wall hides nobody'); tick(6); walls = []; }
  { roof = 3; L.length = 0; const a = foe(0, -12.5); go(); tick(0.6); const o = PR.crosses[0]; check(o && near(o.h, 2.75, 0.01) && near(lost(a), 300, 1), `under a roof of 3 m: ${o.h.toFixed(2)} m tall, the same blow`); tick(6.5); roof = null; }
  { floor = (z) => (z < -14 ? -3 : z < -12.9 ? -0.8 : 0); L.length = 0; const a = foe(0, -13.3, -0.8), b = foe(0, -15, -3); go(); tick(1); check(lost(a) > 0 && lost(b) === 0, 'a step below it is reached, a floor below is not'); floor = () => -100; tick(3); check(PR.crosses.length === 1, 'the floor gone from under it: it stands on'); const h = lost(a); tick(0.5); check(lost(a) > h, 'and its light with it'); tick(4); floor = () => 0; }
  // ---- how those in it strike ----
  { L.length = 0; const a = foe(0, -12.5), d0 = a.dmg; go(); tick(0.45); const before = a.dmg; tick(0.1); const d1 = a.dmg; a.dmg *= 2; const dbl = a.dmg; a.dmg /= 2; check(before === d0 && near(d1 / d0, 0.75, 1e-6) && near(dbl / d0, 1.5, 1e-6), `a foe in it strikes at ${(d1 / d0 * 100).toFixed(0)}%`);
    PR.perform(sk); go(); tick(0.6); check(near(a.dmg / d0, 0.75, 1e-6), 'two crosses: no weaker than in one'); a.pos.x = 30; tick(0.95); check(near(a.dmg, d0, 1e-6) && !PR.dimmed(a), 'out of it: itself again within a second'); tick(7); }
  { L.length = 0; const a = foe(0, -12.5), B = { parts: [a], dmgScale: 4, def: {} }, own = G.bosses.ownerOf; a.boss = true; a.multiPart = true; a.hitW = [{ w: new V3(0, 1, -12.5), r: 1 }]; G.bosses.ownerOf = (e) => (e === a ? B : null); go(); tick(0.6); check(near(B.dmgScale, 3, 1e-6), `a guardian: ${B.dmgScale} of 4`); check(near(lost(a), 300, 1), 'and takes one blow of it'); tick(7); check(near(B.dmgScale, 4, 1e-6), 'then as it was'); G.bosses.ownerOf = own; }
  { const rv = { rival: true, isEnemy: true, alive: true, _dimT: G.game.time + 1 }, hurt = (a) => { P.hp = P.stats.maxHp; P.invulnT = 0; P.os = 0; const h = P.hp; H.damagePlayer.call(C, 20, { src: 'skill', attacker: a }); return h - P.hp; }; P.dead = false; G.game._warming = false; G.game.state = 'playing'; P.rewinding = false; P.stats.armor = 0; const x = hurt({ rival: true, alive: true }), y = hurt(rv); check(x > 0 && near(y / x, 0.75, 0.02), `a rival in it: ${y.toFixed(1)} instead of ${x.toFixed(1)}`); P.hp = P.stats.maxHp; }
  // ---- nothing left over, nothing of it in the save ----
  { L.length = 0; const a = foe(0, -12.5), d0 = a.dmg; go(); tick(0.6); PR.reset(); check(!PR.crosses.length && near(a.dmg, d0, 1e-6), 'the kit dealt anew: gone, and the foes as they were'); go(); tick(0.6); G.game.area++; tick(0.1); check(!PR.crosses.length, 'another area: gone'); G.game.area--; go(); tick(0.6); const t = JSON.stringify(G.Classes.keep()); check(t.length < 2000 && !/cross"\s*:\s*\[/.test(t), 'the save: only the rite chosen'); PR.reset(); }
  Object.assign(w, { raycast: o0.rc, floorBelow: o0.fl, los: o0.los }); A.aim = o0.aim; Math.random = o0.rnd;
  let n = 0, odd = 0; for (const k of H.keys.slice(0, 6)) { H.enter(H.area(3, 'combat', k, 11)); P.pos.copy(G.world.spawn); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = P.pos.clone().add(new V3(Math.sin(a) * 5, 0, Math.cos(a) * 5)), f = G.world.floorBelow(q.x, q.y + 1, q.z); if (f < -50) continue; q.y = f; const m = PR.crossRoom(q); n++; if (!(m.h >= 2.2 && m.h <= 7) || Math.abs(m.y - f) > 0.01) odd++; } }
  check(n > 20 && !odd, `over real ground: ${n} places, ${odd} odd`);
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
