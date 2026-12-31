'use strict';
// In a bout the other player's overshield is its shield (js/coop/versus.js, js/combat.js), with no page: what is worth more against a shield
// takes more of it, the rest of the blow goes on into the health, and what goes past a shield goes past it.
//   node tests/overshield_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P, C = G.combat;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; }, near = (a, b, e) => Math.abs(a - b) <= (e || 0.05);
try {
  P.cls = 'soldier'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun(); P.recalc(); G.game.time = 100; G.Arrival.safe = () => false; G.game._warming = false;
  // ---- the one it is dealt to ----
  const take = (os, info) => { P.hp = P.stats.maxHp; P.invulnT = 0; P.os = os; P.tShields = []; P.lastHurtT = -99; const h = P.hp; H.damagePlayer.call(C, 10, Object.assign({ src: 'skill', fixed: true }, info)); return { os: os - P.os, hp: h - P.hp }; };
  const base = take(0).hp; check(base > 1, `a blow by itself: ${base.toFixed(2)}`);
  let r = take(1000); check(near(r.os, base) && near(r.hp, 0), 'a plain blow: as much of the overshield as of the health');
  r = take(1000, { osK: 2 }); check(near(r.os, base * 2) && near(r.hp, 0), 'worth twice against a shield: twice of it');
  r = take(base, { osK: 2 }); check(near(r.os, base) && near(r.hp, base / 2), 'half the blow breaks it, the other half goes on');
  r = take(1000, { osK: 2, osP: 1 }); check(near(r.os, 0) && near(r.hp, base), 'one that goes past shields');
  r = take(1000, { osP: 2 }); check(near(r.os, base) && near(r.hp, base * 0.6), 'and one of which six tenths go through');
  // ---- the one who deals it ----
  const V = H.THREE.Vector3;
  const told = []; const e = G.enemies.spawn(G.ENEMY_BY_ID.skeleton_normal, 1, P.pos.clone().add(new V(0, 0, 5)), {});
  Object.assign(e, { centerRef: e.pos, radius: 0.5, hp: 1e6, maxHp: 1e6, shield: 0, struckAs: (d, k, p) => told.push([d, k, p]) }); e.def = Object.assign({}, e.def, { frontArmor: 0 });
  const hit = (o, sh) => { told.length = 0; e.st = {}; e.au = null; e.shield = sh || 0; C.damageEnemy(e, 100, Object.assign({ src: 'skill', noCrit: true }, o)); return told[0]; };
  e.rival = true; const C1 = C.damageEnemy; check(near(hit({})[1], 1) && near(hit({ src: 'bullet' })[1], 1), 'a plain blow is worth no less against it, a bullet neither'); check(near(hit({ shieldMul: 1.6 })[1], 1.6), 'シールドへのダメージ+60%: 1.6');
  P.stats.shieldDmg = 0.5; check(near(hit({})[1], 1.5), 'your own +50%: 1.5'); P.stats.shieldDmg = 0; check(hit({ armorPierce: true })[2] === 1, 'past the shield');
  e.rival = false; e.shield = 1e5; hit({ src: 'bullet' }, 1e5); check(near(1e5 - e.shield, told[0][0] * 0.6, 1), "a foe's own shield is as hard as ever");
  const K = G.Coop; let err = '';
  try { K.installVersus(); } catch (e) { err = e.stack.split('\n').slice(0, 2).join(' '); }
  check(!!K.VS, 'and versus goes in as it is ' + err);
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
