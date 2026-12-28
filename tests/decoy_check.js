'use strict';
// A decoy (combat.js addDecoy, decoyFor; enemies.js target, wayTo) in the game's own halls, checked without a browser (some seconds):
//   1 it draws those within 15 m of it on the level and 10 above or below, and nobody else
//   2 one drawn stays with it though it is taken out of its reach; a shot that gives you away takes it off
//   3 of two decoys the nearer one is gone for
//   4 those drawn walk to the decoy, the others to you, at the same time: each by its own ways; the player's own field is left as it was
//   5 the boons' numbers: 15, 18.75, 22.5, 28.5; the second decoy of 双子の幻 stands clear of walls
//   6 the bonus of the assassin's silencer asks for one a decoy has (C.luredBy), and nothing is left once the decoy is gone
//   7 the ring and the count shown as it is aimed; the ring left on the floor while it stands
//   8 a shot that bends goes after the one it was loosed at only
//   9 what a blow took off its time, or a skill gave it, is told once (C.decoyTold: co-op), its own running out never
//   node tests/decoy_check.js            (exit code 0 = all fine)
const S = require('./headless/game.js'), { G, THREE } = S, V3 = THREE.Vector3, P = G.player, C = G.combat, E = G.enemies, A = G.abilities;
const fails = [], check = (ok, what) => { if (!ok) fails.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const near = (a, b, d) => Math.abs(a - b) <= (d || 1e-6);

const fake = (x, z, y) => ({ pos: new V3(x, y || 0, z), alive: true });
const put = (x, z, o) => { const d = Object.assign({ pos: new V3(x, 0, z), t: 10, t0: 10, r: C.DECOY.r, got: new Set() }, o); C.decoys.push(d); return d; };
C.decoys.length = 0;
{
  const d = put(0, 0), at = (x, z, y) => C.decoyFor(fake(x, z, y));
  check(at(14.9, 0) === d && at(0, -14.9) === d && !at(15.1, 0) && !at(11, 11), '1 within 15 m on the level');
  check(at(5, 0, 9.9) === d && !at(5, 0, 10.1) && at(5, 0, -9.9) === d, '1 ten metres above or below');
  const e = fake(12, 0); C.decoyFor(e, true); e.pos.set(30, 0, 0); check(C.decoyFor(e) === d && !C.decoyFor(fake(30, 0)), '2 one drawn stays with it out of its reach');
  C.decoyDrop(e); check(!C.decoyFor(e), '2 taken off it');
  const d2 = put(20, 0), m = fake(9, 0); check(C.decoyFor(m) === d && (m.pos.x = 12, C.decoyFor(m) === d2), '3 of two the nearer');
  m.lured = d; m.pos.x = 10.5; check(C.decoyFor(m) === d, '3 not to and fro where both are as near');
  d.t = d2.t = 0; check(!C.decoyFor(m) && !C.luredBy(m), '6 gone: draws nobody'); C.decoys.length = 0;
}

// ---------------- in a hall ----------------
const w = S.area(5, 'combat', 'grave', 20261228); S.enter(w);
for (const e of E.list.slice()) { e.alive = false; e.removed = true; } E.list.length = 0;
const cells = []; for (let i = 0; i < w.N; i++) if (w.reachMask[i] && !w.nb[i] && w.nf[i] > -5) cells.push([i % w.Wn - w.xo + 0.5, w.nf[i], ((i / w.Wn) | 0) - w.zo + 0.5]);
const far = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
// (you, the decoy a good way off, one foe by it and one out of its reach)
let pick = null;
for (let i = 0; i < 4000 && !pick; i++) {
  const r = () => cells[Math.floor(Math.random() * cells.length)], [p, d, a, b] = [r(), r(), r(), r()];
  if (far(p, d) > 26 && far(a, d) > 9 && far(a, d) < 13 && far(a, p) > 18 && far(b, d) > 19 && far(b, p) > 12 && far(b, p) < 26 && Math.abs(a[1] - d[1]) < 5) pick = { p, d, a, b };
}
check(!!pick, 'a place for it in the hall');
if (pick) {
  const v = (q) => new V3(q[0], q[1], q[2]); S.put(...pick.p);
  const def = G.ENEMY_BY_ID.brute_normal, A1 = E.spawn(def, 5, v(pick.a), { noSplit: true }), B1 = E.spawn(def, 5, v(pick.b), { noSplit: true });
  for (const e of [A1, B1]) { e.state = 'chase'; e.stateT = 0; }
  const D = C.addDecoy(v(pick.d), 10, 0), dl = (e, q) => Math.hypot(e.pos.x - q[0], e.pos.z - q[2]);
  const was = [dl(A1, pick.d), dl(B1, pick.p), dl(A1, pick.p)]; let wrong = 0, both = 0;
  const run = (s) => { for (let t = 0; t < s; t += 1 / 60) { const nd = w.ndist, na = w.ndistA; G.game.time += 1 / 60; E.update(1 / 60); D.t -= 1 / 60; if (w.ndist !== nd || (na && w.ndistA !== na)) wrong++; if (A1.lured === D && !B1.lured) both++; } };
  run(3);
  check(A1.lured === D && C.luredBy(A1) && !B1.lured && both > 150, `4 the one by it is drawn, the other is not (${both} frames)`);
  check(was[0] - dl(A1, pick.d) > 3, `4 the one drawn comes to the decoy: ${was[0].toFixed(1)} -> ${dl(A1, pick.d).toFixed(1)} m`);
  check(was[1] - dl(B1, pick.p) > 3, `4 the other comes to you: ${was[1].toFixed(1)} -> ${dl(B1, pick.p).toFixed(1)} m`);
  check(!!D.field && D.field !== w.ndist && !wrong, '4 its own field of ways, the player\'s left as it was');
  const i = w.navIdx(D.pos.x, D.pos.z, D.pos.y), j = w.navIdx(P.pos.x, P.pos.z, P.pos.y); check(D.field[i] <= 3 && w.ndist[j] <= 3 && w.ndist[i] > 10, `4 each leads to its own (${D.field[i]}, ${w.ndist[j]}, ${w.ndist[i].toFixed(0)})`);
  A1.spotT = 4; run(0.2); check(!A1.lured && A1.target().isPlayer, '2 given away: it goes for you'); A1.spotT = 0;
  A1.pos.set(...pick.b); run(0.1); check(!A1.lured, '2 and it is not drawn again from out of reach');
  A1.pos.set(...pick.a); run(0.1); check(A1.lured === D, '2 but it is within it');
  check(C.decoyCount([D.pos], D.r) === E.list.filter((e) => e.alive && C.inDecoy(D.pos, D.r, e.pos)).length && C.decoyCount([D.pos], D.r) >= 1, '1 the count of those within it');
  D.t = 0; run(0.1); check(!C.luredBy(A1) && !A1.lured && A1.target().isPlayer, '6 gone: it comes for you');
}

// ---------------- the boons ----------------
{
  const def = G.SKILL_BY_ID.decoy, sk = { id: 'decoy', def, lv: 1, level: 1 }, m0 = A.skm, r = (area) => { A.skm = (id) => Object.assign({}, m0.call(A, id), { area }); try { return A.scaleP(sk).r; } finally { A.skm = m0; } };
  const L = [0, 0.25, 0.5, 0.9].map(r); check([15, 18.75, 22.5, 28.5].every((x, i) => near(L[i], x, 1e-6)), '5 how far it draws: ' + L.map((x) => +x.toFixed(2)).join(', '));
  const B = G.BUFFS.filter((b) => b.skill === 'decoy' && /area|lure/.test(b.id)); check(B.length === 2, '5 the two boons that widen it: ' + B.map((b) => `${b.name} ${b.desc}`).join(' / '));
  let inn = 0, n = 0, wide = 0;
  for (let k = 0; k < 300; k++) {
    const q = cells[Math.floor(Math.random() * cells.length)]; S.put(...q); P.yaw = Math.random() * 6.283; P.pitch = 0;
    const T = A.decoyAt(new V3(q[0], q[1], q[2]), 1); if (T.length !== 2) { inn++; continue; } const t = T[1]; n++; if (Math.hypot(t.x - q[0], t.z - q[2]) > 6) wide++;
    if (!(w.floorBelow(t.x, t.y + 0.5, t.z) > -50) || !w.los(new V3(q[0], q[1] + 1, q[2]), new V3(t.x, t.y + 1, t.z)) && Math.abs(t.y - q[1]) < 0.3) inn++;
  }
  check(inn <= n * 0.02, `5 the second one stands clear and in sight of the first (${inn} of ${n} not; ${wide} of them over 6 m apart)`);
  check(A.decoyAt(new V3(1, 0, 1), 0).length === 1, '5 one alone without the boon');
}

// ---------------- what is shown ----------------
{
  const SC = G.SkillCast, T = SC.T.decoy, sk = { id: 'decoy', def: G.SKILL_BY_ID.decoy, lv: 1, level: 1 }; let sp = null, er = null;
  try { sp = T.spot(sk, {}); } catch (e) { er = e; }
  check(!er && sp && sp.loops.length === 2 && Number.isInteger(sp.n) && T.tally(3) === '引きつける敵 3体', '7 the ring and the count as it is aimed' + (er ? ': ' + String(er.stack).slice(0, 300) : ''));
  if (sp) { const c = sp.at, q = sp.loops[1].pts; check(q.every((v) => near(Math.hypot(v[0] - c.x, v[1] - c.z), 15, 1e-3)), '7 the ring is as wide as it draws'); }
  let got = null; const l0 = SC.laidRing; SC.laidRing = function () { const r = l0.apply(this, arguments), s0 = r.set, f0 = r.free; got = { k: [], freed: 0 }; r.set = (k) => { got.k.push(k); s0(k); }; r.free = () => { got.freed++; f0(); }; return r; };
  C.decoys.length = 0; er = null; const D = C.addDecoy(new V3(P.pos.x, P.pos.y, P.pos.z), 4, 0); try { for (let t = 0; t < 4.2; t += 1 / 60) C.update(1 / 60); } catch (e) { er = e; } SC.laidRing = l0;
  check(!er && got && got.freed === 1 && !C.decoys.includes(D), '7 its ring is laid once and taken away with it' + (er ? ': ' + String(er.stack).slice(0, 300) : ''));
  if (got) { const mid = got.k.slice(30, 110), end = got.k.slice(125, 225); check(mid.every((k) => near(k, 0.7)) && Math.min(...end) < 0.3 && Math.max(...end) > 0.65 && got.k.every(Number.isFinite), '7 steady, then it blinks over its last two seconds'); }
}
// ---------------- a shot that bends goes after the one it was loosed at only ----------------
{
  const e = E.list.find((x) => x.alive), sp0 = C.spawnProjectile, D = C.addDecoy(e.pos.clone().add(new V3(3, 0, 0)), 8, 0); let got = null; C.spawnProjectile = (o) => { got = o; return o; };
  const at = { you: { pos: P.pos, eye: P.chestPos(), vel: new V3(), isPlayer: true }, decoy: { pos: D.pos, eye: D.pos.clone().setY(D.pos.y + 1.4), vel: new V3(), isPlayer: false, decoy: D } }, r = {};
  for (const k in at) { e.spit('orb', at[k], 10, 0, { homing: 1.6, life: 5 }); r[k] = got.homing; } C.spawnProjectile = sp0; D.t = 0;
  check(r.you === 1.6 && r.decoy === undefined, '8 an orb loosed at you bends after you, one loosed at a decoy goes straight at it: ' + JSON.stringify(r));
}
{
  C.decoys.length = 0; const told = [], t0 = C.decoyTold, D = C.addDecoy(P.pos.clone(), 6, 0); C.decoyTold = (d, s) => told.push(+s.toFixed(3));
  for (let i = 0; i < 300 && C.decoys.length; i++) { if (i === 30 || i === 60) D.t -= 1; if (i === 90) D.t += 2; if (i === 120) D.t -= 9; C.update(1 / 60); }
  C.decoyTold = t0; check(JSON.stringify(told) === '[-1,-1,2,-9]' && !C.decoys.includes(D), '9 each change of its time is told once, and as it was: ' + JSON.stringify(told));
}
console.log(fails.length ? `\nDECOY CHECK FAILED (${fails.length})` : '\nDECOY CHECK PASSED'); process.exit(fails.length ? 1 : 0);
