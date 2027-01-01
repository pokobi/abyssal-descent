'use strict';
// What is done for those round you reaches a mercenary too, with no page: the priest's rites, a healing ground, a sanctuary, the bastion's
// guard, 朝日; its marks; none of it out of reach. And the faith a foe felled brings is told beside the gauge (js/rooms2.js, js/priest.js).
//   node tests/mercup_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P, C = G.combat, R2 = G.Rooms2, PR = G.Priest;
G.avatar.drawnIn = (g) => g; // (no screen: the bodies are not shaped, this check is of their numbers)
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; }, near = (a, b, e) => Math.abs(a - b) <= (e || 0.05);
try {
  P.cls = 'priest'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun(); P.recalc(); G.game.time = 100;
  G.game.run.merc = { type: 'sword', lv: 1, xp: 0, left: 3 }; if (!R2.MERCS.sword) G.game.run.merc.type = Object.keys(R2.MERCS)[0];
  const a = R2.spawnMerc() || R2.mercAlly; check(!!a && !!a.up, 'a mercenary at your side');
  const names = () => a.info().ups.map((q) => q.k).join(), top = R2.mercStats(G.game.run.merc).full, dps = R2.mercStats(G.game.run.merc);
  const at = P.pos.toArray(), rite = (k, o) => PR.land(Object.assign({ k, p: at, r: 15, v: 0.2, t: 10 }, o)), fresh = () => { a.hp = top * 0.2; a.st = {}; };
  const step = (s) => { for (let i = 0; i < s * 10; i++) { G.game.time += 0.1; a.update(0.1); } };
  a.lastHurt = 1e9; fresh(); a.st = { burn: 3 }; rite('heal', { v: 0.1 }); check(near(a.hp, top * 0.3, 1) && !a.st.burn, '治癒: a tenth of its HP, and rid of what burns it');
  check(names() === '', 'nothing done for it: no mark');
  rite('bless'); check(names() === 'bless' && a.info().ups[0].s === 10, '祝福: its mark, ten seconds'); check(PR.allyK() === 1, 'its own, not counted twice');
  step(10.2); check(names() === '', 'over in ten seconds');
  fresh(); rite('heal', { v: 0.1, os: 0.15 }); check(names() === 'guard', '守護: its mark'); { const h = a.hp; a.hurt(top * 0.1); check(near(a.hp, h, 0.01) && names() === 'guard', 'the overshield takes it'); a.hurt(top * 0.1); check(a.hp < h && names() === '', 'and is gone with what it can'); } fresh();
  const blow = (k, o) => { let n = null; const d0 = C.damageEnemy; if (k) rite(k, o); const e = G.enemies.spawn(G.ENEMY_BY_ID.skeleton_normal, 1, a.ent.pos.clone().add(new H.THREE.Vector3(1, 0, 0)), {}); e.centerRef = e.pos; e.radius = 0.5; e.alive = true; e.spawnT = 0; if (!G.enemies.list.includes(e)) G.enemies.list.push(e); a.ent.cd = 0; G.Arrival.mine = () => false;
    C.damageEnemy = (x, v) => { if (n === null) n = [v, 0]; return 0; }; try { for (let i = 0; i < 60 && !n; i++) { G.game.time += 0.05; e.pos.copy(a.ent.pos).x += 1; a.update(0.05); } if (n) n[1] = a.ent.cd; } finally { C.damageEnemy = d0; G.enemies.list.length = 0; } return n; };
  const b0 = blow(); if (!b0) check(false, 'it strikes'); else {
    check(near(b0[0], dps.dmg, 0.1), 'its blow as it is'); const b1 = blow('bless'); check(near(b1[0], dps.dmg * 1.2, 0.1), '祝福: +20%'); step(10.2);
    const b2 = blow('bless', { v: 0.15, s: 0.1 }); check(near(b2[0], dps.dmg * 1.15, 0.1) && b2[1] < b0[1] - 0.02, `祝福's speed: the next comes sooner (${b0[1].toFixed(2)} -> ${b2[1].toFixed(2)} s)`); step(10.2);
  }
  fresh(); rite('miracle', { v: 0.4, dm: 0.35, sp: 0.2, t: 12, r: 25 }); check(near(a.hp, top * 0.6, 1) && names() === 'miracle', '奇跡: healed and marked'); step(12.2);
  a.hurt(1e6); check(a.down > 0 && names() === '', 'down: no mark'); rite('miracle', { v: 0.4, dm: 0.35, sp: 0.2, t: 12, r: 25 }); a.update(0.1); check(!(a.down > 0) && names() === 'miracle', '奇跡 gets it up, and it has what the rite gives'); step(12.2);
  // ---- grounds ----
  G.game.run.merc.downs = 0; fresh(); R2.mercBathe('spring', a.ent.pos, 4, 5); check(near(a.hp, top * 0.2 + 5, 0.1) && names() === 'spring', '癒しの泉: as much as you get'); step(1);
  fresh(); R2.mercBathe('sanct', a.ent.pos, 4, 0, 0.01); check(near(a.hp, top * 0.21, 0.1) && names() === 'sanct', '結界: by its own full HP'); step(1); check(names() === '', 'out of it: over');
  fresh(); C.zone(a.ent.pos.clone(), 4, 5, 'heal', 0, { hps: 10, interval: 0.25, sk: 'healaura' }); let up = 0; const h0 = a.hp; for (let i = 0; i < 20; i++) { G.game.time += 0.05; C.update(0.05); if (names().includes('spring')) up++; } check(a.hp - h0 > 5 && up > 5, 'a healing ground set down heals it where it stands'); C.zones.length = 0; step(1);
  // ---- the guard, the shield ----
  const took = () => { a.hp = top; const h = a.hp; a.hurt(10); return h - a.hp; }, plain = took();
  P.pos.copy(a.ent.pos); P.temps.set('ult_bastion', { t: 5, mods: {} }); check(near(took(), plain * 0.75, 0.05) && names() === 'bast', '不屈の城塞: a quarter off'); P.pos.x += 30; check(near(took(), plain, 0.05) && names() === '', 'not from 30 m off'); P.pos.x -= 30; P.temps.delete('ult_bastion');
  a.cover(30, 8); check(took() === 0 && names() === 'dawn', '朝日: its shield takes the blow'); a.hurt(100); check(names() === '', 'and is gone with it');
  fresh(); PR.land({ k: 'heal', p: [at[0] + 60, at[1], at[2]], r: 15, v: 0.1, t: 0 }); check(near(a.hp, top * 0.2, 0.1), 'out of reach: nothing');
  check(R2.upList(R2.upBits([{ k: 'guard' }, { k: 'dawn' }])).map((q) => q.k).join() === 'guard,dawn' && R2.upList(255).every((q) => q.icon && q.icon !== '✨'), 'the marks go to the others, each with its picture');
  // ---- the faith a foe felled brings ----
  const set = (v) => { PR.add(-1000); PR.add(v); };
  set(50); PR.onKill(); check(PR.faith() === 55, 'a foe felled: 5 more'); set(98); PR.onKill(); check(PR.faith() === 100, 'and no more than full');
} catch (e) { console.log('FAIL ' + e.stack); bad++; } finally { console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0); }
