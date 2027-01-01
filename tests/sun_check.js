'use strict';
// サンバースト (js/priest.js) with no page: how far it goes and in what time, what it does to those it passes and to those about its end, that a wall
// stops it and hides what is behind, that it follows the floor, and that nothing of it is left over.
//   node tests/sun_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P, V3 = H.THREE.Vector3, C = G.combat;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; }, near = (a, b, e) => Math.abs(a - b) <= (e || 0.01);
try {
  const PR = G.Priest; P.cls = 'soldier'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun(); G.game.time = 100; PR.hud = () => {}; G.PriestFx = null;
  if (G.Arrival) G.Arrival.safe = G.Arrival.mine = () => false;
  const w = G.world, S = G.Classes.state(), sk = G.abilities.makeSlot('sk_sunburst'), o0 = { rc: w.raycast, fl: w.floorBelow, los: w.los }; let walls = [], floor = () => 0;
  // (a bare floor, and walls across the way at given z)
  w.floorBelow = (x, y, z) => { const f = floor(z); return f <= y + 0.02 ? f : -100; };
  w.raycast = (o, d, max) => { if (Math.abs(d.y) > 0.9) return null; let b = null; for (const z of walls) { const t = (z - o.z) / d.z; if (t >= 0 && t < max && (!b || t < b.t)) b = { t, point: o.clone().addScaledVector(d, t), normal: new V3(0, 0, 1) }; } return b; };
  w.los = (a, b) => !walls.some((z) => (a.z - z) * (b.z - z) < 0);
  P.pos.set(0, 0, 0); P.yaw = 0; P.pitch = 0; P.critChance = 0;
  const L = G.enemies.list; G.enemies.inRadius = (p, r) => L.filter((e) => e.alive && e.pos.distanceTo(p) < r);
  const foe = (x, z) => { const e = G.enemies.spawn(G.ENEMY_BY_ID.skeleton_normal, 1, new V3(x, 0, z), {}); e.pos.set(x, 0, z); e.centerRef = e.pos; e.radius = 0.5; e.alive = true; e.shield = 0; e.hp = e.maxHp = 1e6; e.burrowed = e.untargetable = false; if (!L.includes(e)) L.push(e); return e; };
  const rnd = Math.random, lost = (e) => 1e6 - e.hp, tick = (s, f) => { for (let i = 0; i < s * 60; i++) { G.game.time += 1 / 60; PR.tick(1 / 60); if (f) f(); } }, go = () => { sk.cd = 0; G.abilities.castNow(sk); tick(0.36); return G.abilities.lastCastOk; };
  Math.random = () => 0.999; L.length = 0; P.skills[1] = sk; // (no crit)
  const by = foe(0, -12), side = foe(7, -12), end = foe(6, -26.5), far = foe(0, -40);
  check(go() && sk.cd > 25 && PR.suns.length === 1, `let go by a soldier: cooldown ${sk.cd.toFixed(1)} s`); const o = PR.suns[0]; let t = 0, n = 0, z0 = o.pos.z; tick(6, () => { if (PR.suns.length) { t += 1 / 60; n = o.pos.z; } });
  check(near(o.T, 4) && near(z0 - n, 25, 0.8) && near(o.pos.y, 1.35, 0.1), `${(z0 - n).toFixed(1)} m in ${o.T} s, ${o.pos.y.toFixed(2)} m over the floor`);
  const p = lost(by); check(p >= 160 * 1.2 && p <= 160 * 1.9, `one it passes: ${p.toFixed(0)}`); check(lost(side) === 0 && lost(far) === 0, 'beyond 5 m of its way, beyond its end: nothing'); check(near(lost(end), 400, 1), `one 6 m from its end: ${lost(end).toFixed(0)}, no less for the distance`);
  { L.length = 0; const f = foe(0, -12), w0 = foe(1, -12), els = []; G.Elem.setAura(w0, 'water', 9); const h = G.Elem.onEnemyHit; G.Elem.onEnemyHit = function (e, i, s) { const r = h.apply(this, arguments); els.push(r && r.el); return r; }; go(); tick(5); G.Elem.onEnemyHit = h;
    check(els.length > 6 && els.includes('fire') && els.every((x) => x === 'fire' || x === null) && G.Elem.auraOf(f) === 'fire', `its blows are of fire (${els.filter((x) => x === 'fire').length} of ${els.length})`);
    L.length = 0; const d = foe(0, -12); go(); tick(5); const plain = lost(d); L.length = 0; const g = foe(0, -12); P.stats.elDmg_fire = 0.5; go(); tick(5); check(near(lost(g) / plain, 1.5, 0.02), `炎属性ダメージ+50%: ${plain.toFixed(0)} -> ${lost(g).toFixed(0)}`); P.stats.elDmg_fire = 0; }
  L.length = 0; const a = foe(0, -8), b = foe(0, -11.5); walls = [-10]; go(); const q = PR.suns[0]; tick(3.4); check(PR.suns.length === 1 && q.pos.z > -9 && q.pos.z < -8.4 && Math.abs(q.pos.x) < 0.1, `a wall met square: it stays before it (${q.pos.z.toFixed(2)}), not burst`); tick(1); check(!PR.suns.length && lost(a) > 400 && lost(b) === 0, `burst there when its time is up; behind the wall nothing (${lost(a).toFixed(0)}, ${lost(b)})`);
  walls = [-10]; P.yaw = -Math.PI / 4; go(); { const s = PR.suns[0]; tick(3.9); check(s.pos.z > -9 && Math.abs(s.pos.x) > 14 && s.pts.every((c) => c.z > -8.76), `a wall met at a slant: on along it, ${Math.abs(s.pos.x).toFixed(1)} m aside, never nearer than ${(10 + Math.min(...s.pts.map((c) => c.z))).toFixed(2)} m`); } tick(1); P.yaw = 0;
  walls = [-1]; go(); check(PR.suns.length === 1 && PR.suns[0].pos.z > -1, 'the wall right before one: on this side of it'); tick(3); check(PR.suns.length === 1 && PR.suns[0].pos.z > -1 && PR.suns[0].w >= 0.9, 'and it stays there, let off the wall'); tick(2); check(!PR.suns.length, 'till its time is up'); walls = [];
  floor = (z) => (z < -8 ? Math.min(3, Math.floor((-8 - z) / 0.5 + 1) * 0.25) : 0); go(); const u = PR.suns[0]; tick(5); check(near(u.pos.y, 4.35, 0.15), `up a stair with the floor: ${u.pos.y.toFixed(2)}`); floor = () => 0;
  go(); PR.reset(); check(!PR.suns.length, 'the kit dealt anew: gone'); go(); G.game.area++; tick(0.1); check(!PR.suns.length, 'another area: gone'); G.game.area--;
  L.length = 0; const m = foe(0, -12); m.boss = true; go(); L.length = 0; tick(5); check(!PR.suns.length, 'nobody there: nothing amiss'); { const t = G.abilities.saysOf(sk.def); check(/25m/.test(t) && /毎秒160ダメージ/.test(t) && /400ダメージ/.test(t), t); }
  for (const [lv, a, b] of [[0, 160, 400], [4, 280, 700], [9, 563, 1407], [14, 1132, 2830]]) { sk.lv = lv; go(); const d = PR.suns[0].d; check(Math.round(d.n) === a && Math.abs(d.e - b) < 1.2, `Lv${lv + 1}: ${d.n.toFixed(1)} a second, ${d.e.toFixed(1)} at the end`); PR.reset(); } sk.lv = 0;
  // (its own boons)
  const mod = (x) => { P._skm = { sk_sunburst: new Proxy(x, { get: (t, k) => t[k] || 0 }) }; };
  L.length = 0; { const c = foe(4.5, -8), g = foe(-6, -12), f2 = foe(9.5, -12), wl = foe(0, -19); g.boss = true; walls = []; mod({ x_pull: 1 }); let mn = 99; go(); tick(4.2, () => { const s = PR.suns[0]; if (s) mn = Math.min(mn, s.pos.distanceTo(c.pos)); }); check(c.pos.z < -20 && Math.abs(c.pos.x) < 1.5, `引力: drawn in and taken along to (${c.pos.x.toFixed(1)}, ${c.pos.z.toFixed(1)})`); check(g.pos.x === -6 && f2.pos.x === 9.5, 'a guardian not, nor one beyond 8 m'); tick(2);
    L.length = 0; const h = foe(0, -13); walls = [-10]; go(); tick(4.2); check(h.pos.z === -13, 'nor one behind a wall'); walls = []; tick(1);
    L.length = 0; const rv = foe(3, -10), at = []; rv.rival = true; rv.boss = true; rv.haul = (s, v) => at.push(v); go(); tick(4.2); check(at.length > 3 && at.length < 18 && rv.pos.x === 3, `a rival is told, ${at.length} times, and not moved here`); tick(1); }
  L.length = 0; { mod({ x_wide: 1 }); const c = foe(6.5, -12); go(); tick(3.7); check(lost(c) > 100, `巨大な太陽: one 6.5 m aside burns (${lost(c).toFixed(0)})`); tick(2); }
  L.length = 0; { mod({ x_long: 1 }); go(); const s = PR.suns[0]; tick(5.4); check(PR.suns.length === 1 && s.pos.z < -20, '沈まない太陽: still there after 5.4 s'); tick(1); check(!PR.suns.length && near(s.pos.z, -26.5, 1.2), `its way no longer (${s.pos.z.toFixed(1)})`); }
  L.length = 0; { mod({ x_dusk: 1 }); const c = foe(6, -26.5); go(); tick(5); check(near(lost(c), 700, 140), `ラストバースト: ${lost(c).toFixed(0)} at its end`); }
  L.length = 0; { mod({}); const a0 = foe(0, -8); go(); tick(9); const base = lost(a0); L.length = 0; mod({ x_ember: 1 }); const c = foe(0, -8), n1 = foe(3.4, -8); go(); let cnt = 0; tick(9, () => { cnt = Math.max(cnt, PR.embers.length); }); const x = lost(c) - base; check(x > 90 && x <= 245 && !PR.embers.length, `残り火: ${x.toFixed(0)} more to one on its way, ${cnt} spots, all out in the end`); go(); PR.reset(); check(!PR.embers.length, 'the kit dealt anew: out'); }
  P._skm = null; L.length = 0;
  Math.random = rnd; Object.assign(w, { raycast: o0.rc, floorBelow: o0.fl, los: o0.los });
  // (over real ground: every field, from where one comes in, eight ways)
  let runs = 0, low = 0, out = 0, through = 0; for (const k of H.keys.slice(0, 6)) { H.enter(H.area(3, 'combat', k, 11)); P.pos.copy(G.world.spawn); P.skills[1] = sk; for (let i = 0; i < 8; i++) { P.yaw = i * Math.PI / 4; if (!go()) continue; const s = PR.suns[0]; if (!s) continue; runs++; for (const c of s.pts) { if (![c.x, c.y, c.z].every(Number.isFinite)) out++; if (c.f !== null && c.y < c.f + 0.6) low++; } for (let j = 1; j < s.pts.length; j++) { const a = s.pts[j - 1], b = s.pts[j], v = new V3(b.x - a.x, b.y - a.y, b.z - a.z), l = v.length(); if (l > 0.01 && G.world.raycast(new V3(a.x, a.y, a.z), v.divideScalar(l), l, { bars: true })) through++; } PR.reset(); } }
  check(runs > 30 && !low && !out && !through, `over real ground: ${runs} let go, ${low} points in the floor, ${through} steps through a wall, ${out} not a number`);
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
