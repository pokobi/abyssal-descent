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
go(0); ok(!e._sky, 'you on the ground: none of it'); const o = go(8); ok(e._sky > 0 && o.speed > e.speed, `you 8 m up: it hunts (${(o.speed || 0).toFixed(1)} m/s against ${e.speed.toFixed(1)})`);
go(0); e._skyT = 0; go(0); ok(!e._sky && e.alt >= 2.5 && e.alt <= 4.5, 'you down again: back to where it hovers'); w.floorBelow = floor0;
ok(E.SWOOP.speed === 17 && E.SWOOP.turn === 0.8 && E.SWOOP_UP.turn < 3, 'the dive at one on the ground is as it was');
// the element shown
const sk = G.abilities.makeSlot('sk_missile'), EL = G.Elem, put = (id) => { P.buffs.clear(); if (id) P.buffs.set(id, 1); P._skm = null; P.recalc(); return EL.ofSlot(sk); };
ok(put() === null && EL.skEl('sk_missile') === null, 'a missile as it is: no element');
ok(put('sk_sk_missile_x_volt') === 'volt' && EL.skEl('sk_missile') === 'volt', 'turned to lightning: one of it in everything');
ok(put('sk_sk_missile_x_burn') === 'fire', 'one that leaves a fire shows it'); ok(EL.ofSlot(G.abilities.makeSlot('fireball')) === 'fire', 'a fireball: its own');
put('t_gamble'); ok(P.stats.critChance >= 0, 'the crit rate never under nothing');
console.log(fails.length ? `SKYHUNT CHECK FAILED (${fails.length})` : 'SKYHUNT CHECK OK'); process.exit(fails.length ? 1 : 0);
