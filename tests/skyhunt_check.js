'use strict';
// node tests/skyhunt_check.js : the flying foes against someone up in the air (js/skyhunt.js), and the element a skill's augment gives it
// (element.js EL.ofSlot). No browser.
const { G, P, THREE, enter, area, keys } = require('./headless/game.js');
const fails = []; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails.push(m); };
P.cls = 'para'; enter(area(1, 'combat', keys[0], 7)); P.resetRun(); G.game.state = 'playing';
const E = G.enemies, MV = G.FoeMoves, SK = E.SKY, V = (x, y, z) => new THREE.Vector3(x, y, z);
const fly = {}; for (const d of G.ENEMIES) if (d.flyer) fly[MV.keyOf(d)] = d;
for (const k in fly) ok(SK.kinds[k], `${fly[k].name}: has its own way of hunting in the air`);
for (const k in SK.kinds) { ok(fly[k], `${k} is a flyer there is`); const c = SK.kinds[k]; ok(!fly[k] || c.near < (c.far || 12), `${k} keeps near enough to strike`); }
// up in the air: it closes in and comes to their height; on the ground it is as it was
const w = G.world, f = w.floorBelow(P.pos.x, P.pos.y + 1, P.pos.z), e = E.spawn(fly.bat, 1, V(P.pos.x + 9, f + 3, P.pos.z), {});
const go = (h) => { e.attackState = null; e.repoT = 0; e.atkCd = 9; e.hasLOS = true; e._skyT = 0; P.pos.y = f + h; const d = V(P.pos.x - e.pos.x, P.pos.y - e.pos.y, P.pos.z - e.pos.z); return e.decideMove({ isPlayer: true, pos: P.pos, vel: P.vel, eye: P.pos }, d, Math.hypot(d.x, d.z), 1 / 60); };
const floor0 = w.floorBelow; w.floorBelow = () => f;
go(0); ok(!e._sky, 'you on the ground: none of it'); go(8); ok(!e._sky, 'a jump: not followed up'); let o, was = null, most = 0, top = 0, lift = 0;
for (let i = 0; i < 240; i++) { const t = i / 60; P.vel.set(Math.cos(t * 9) * 9, 0, 0); G.game.time += 1 / 60; if (i % 30 === 0) e._skyN = 1; o = go(8); if (was && e._sky > 0.1) { const x = o.x * o.speed - was.x * was.speed, z = o.z * o.speed - was.z * was.speed; most = Math.max(most, Math.hypot(x, z) * 60); } was = { x: o.x, z: o.z, speed: o.speed }; if (i > 120) top = Math.max(top, o.speed); if (e._fw) { lift = Math.max(lift, Math.abs(e._fw.vy)); e.pos.y = e._fw.y; } e.pos.x += o.x * o.speed / 60; e.pos.z += o.z * o.speed / 60; }
P.vel.set(0, 0, 0); const c0 = SK.kinds.bat; ok(e._sky > 0 && top > 4, `you 8 m up: it hunts (${top.toFixed(1)} m/s)`);
ok(most < c0.acc * 1.75, `someone darting to and fro: it turns as a thing with weight (${most.toFixed(0)} m/s2 at the most)`); ok(lift > 1 && lift < 9, `it climbs on the wing (${lift.toFixed(1)} m/s at the most)`); ok(Math.abs(e.pos.y - P.pos.y - c0.lvl) < 1.6, `and is at their height (${(e.pos.y - P.pos.y).toFixed(1)} over their feet)`);
go(0); e._skyT = 0; go(0); ok(!e._sky && e.alt >= 2.5 && e.alt <= 4.5, 'you down again: back to where it hovers'); w.floorBelow = floor0;
ok(E.SWOOP.speed === 17 && E.SWOOP.turn === 0.8 && E.SWOOP_UP.turn < 3, 'the dive at one on the ground is as it was');
// the element shown
const sk = G.abilities.makeSlot('sk_missile'), EL = G.Elem, put = (id) => { P.buffs.clear(); if (id) P.buffs.set(id, 1); P._skm = null; P.recalc(); return EL.ofSlot(sk); };
ok(put() === null && EL.skEl('sk_missile') === null, 'a missile as it is: no element');
ok(put('sk_sk_missile_x_volt') === 'volt' && EL.skEl('sk_missile') === 'volt', 'turned to lightning: one of it in everything');
ok(put('sk_sk_missile_x_burn') === 'fire', 'one that leaves a fire shows it'); ok(EL.ofSlot(G.abilities.makeSlot('fireball')) === 'fire', 'a fireball: its own');
put('t_gamble'); ok(P.stats.critChance >= 0, 'the crit rate never under nothing');
console.log(fails.length ? `SKYHUNT CHECK FAILED (${fails.length})` : 'SKYHUNT CHECK OK'); process.exit(fails.length ? 1 : 0);
