'use strict';
// A skill that changes you for a time waits for its end before its cooldown runs (js/abilities.js A.SELF, A.lasting), and one that is left in the
// world does not; and 回復力 is the giver's (js/combat.js C.heal): on what one gives oneself, a team-mate (js/priest.js) and a mercenary, once.
//   node tests/lasting_check.js
const { G, P, ...H } = require('./headless/game.js'), A = G.abilities, C = G.combat;
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; }, near = (a, b, e) => Math.abs(a - b) <= (e || 0.01);
try {
  P.cls = 'priest'; H.enter(H.area(1, 'combat', H.keys[0], 7)); P.resetRun(); G.game.state = 'playing'; G.game.time = 100; G.PriestFx = null; G.Priest.hud = () => {}; G.CastAnim.play = () => null;
  P.skills = [null, null, null, null, null];
  const unknown = Object.keys(A.SELF).filter((id) => !G.SKILL_BY_ID[id]); check(!unknown.length, `every id is a skill ${unknown.join(' ')}`);
  const ult = (id) => !!G.SKILL_BY_ID[id].ult;
  const run = (id, on, off) => {
    const i = ult(id) ? 0 : 1, sk = A.makeSlot(id); P.skills = [null, null, null, null, null]; P.skills[i] = sk; P.temps.clear(); sk.cd = sk.maxCd = 20; on(sk);
    A.update(1); const a = sk.cd, l = A.lasting(sk); off(sk); A.update(1); return [a, l, sk.cd];
  };
  const wrong = [], special = ['blades', 'ult_bladestorm', 'ult_bloodstorm', 'ult_inferno', 'sk_shadow', 'ult_bombrun', 'ult_robot', 'ult_miracle'];
  for (const id of Object.keys(A.SELF)) {
    if (special.includes(id)) continue;
    const r = run(id, () => C.temp(id, 8, {}, '', ''), () => P.temps.clear()); if (!(r[0] === 20 && r[1] > 0 && near(r[2], 19))) wrong.push(id + ' ' + r.join('/'));
  }
  check(!wrong.length, `held while it is on, runs when it is over (${Object.keys(A.SELF).length - special.length}) ${wrong.join(', ')}`);
  { const r = run('blades', () => { P.bladesT = 5; P.bladesSk = 'blades'; }, () => { P.bladesT = 0; }); check(r[0] === 20 && near(r[2], 19), `回転刃 ${r.join('/')}`); }
  { const r = run('ult_miracle', () => { G.Priest.own = 0; C.temp('ult_miracle', 12, {}, '', ''); }, () => P.temps.clear()); check(near(r[0], 19), `another priest's 奇跡 does not hold one's own ${r.join('/')}`); }
  { const r = run('ult_miracle', () => { G.Priest.own = G.game.time + 12; C.temp('ult_miracle', 12, {}, '', ''); }, () => P.temps.clear()); check(r[0] === 20 && near(r[2], 19), `one's own does ${r.join('/')}`); }
  for (const id of ['turret', 'toxic', 'healaura', 'chrono', 'summon']) { const r = run(id, () => C.temp(id, 8, {}, '', ''), () => {}); check(near(r[0], 19), `${id}: from the cast ${r.join('/')}`); }
  // ---- 回復力 ----
  P.skills = [null, null, null, null, null]; P.temps.clear(); P.buffs.clear(); P.recalc(); const at = P.pos.toArray(), mx = P.stats.maxHp;
  const gain = (f) => { P.hp = 1; f(); return P.hp - 1; };
  P.stats.healMul = 0.5; check(near(gain(() => C.heal(10, true)), 15), 'to oneself: with it');
  check(near(gain(() => C.heal(10, true, 1)), 10), "a team-mate's: one's own is not laid on it");
  P.stats.healMul = -0.35; check(near(gain(() => G.Priest.land({ k: 'heal', p: at, r: 15, v: 0.3, t: 0 })), mx * 0.3), 'a rite told from elsewhere: as it was given');
  P.stats.healMul = 0.5; let told = null; const t0 = G.Priest.tell; G.Priest.tell = (d) => { told = d; }; P.skills[0] = A.makeSlot('ult_miracle');
  const v = gain(() => G.Priest.miracle(P.skills[0], { r: 25, heal: 0.4, dur: 12 }, 1)); G.Priest.tell = t0; check(told && near(told.v, 0.6) && near(v, mx * 0.6), `奇跡: what is told has it in it once (${told && told.v})`);
} catch (e) { console.log('FAIL ' + e.stack); bad++; }
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
