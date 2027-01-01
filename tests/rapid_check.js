'use strict';
// 連続射撃 (js/weapons.js W.rapidStart / rapidRun / rapidShot, js/abilities.js 'sk_rapid') with no page: how many rounds, how far apart, how
// hard, what they cost the gun, its five boons, and the 狙撃手's kit and branch (js/classes.js, js/meta.js).
//   node tests/rapid_check.js
const H = require('./headless/game.js'), G = H.G, P = H.P, W = G.weapons, A = G.abilities, C = G.combat, I = G.input;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
try {
  const M = G.Meta; try { if (M.init) M.init(); } catch (e) { /* no page */ }
  G.game.slot = 1; G.save.data.meta = { pts: 0, got: 1000, buy: {}, cls: { sniper: { k: { 'skill:ult_shadow': 1 }, pick: { ult: 'skill:ult_shadow' } } }, seeded: true, rev: 1 };
  const kit = M.kitOf('sniper'); check(kit.skill === 'sk_rapid' && kit.ult === 'ult_shadow', `the kit: ${kit.skill}, ${kit.ult}`);
  check(M.spent() === 0, 'what was paid for 闇討ち is given back');
  const L = M.kindList('sniper').map((k) => k.id); check(['mines', 'decoy', 'ult_mark'].every((k) => L.includes(k)), 'デコイ and 標的指定 are on the branch');

  P.cls = 'sniper'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun();
  I.mouse = I.mouse || []; I.mpressed = I.mpressed || [];
  for (const k of ['dressHands', 'animate', 'ejectCase', 'sightFx']) W[k] = () => {}; if (W.melee) W.melee.dressed = true; // (nothing is drawn here)
  const log = []; let kill = false, head = false, clock = 0; const shot0 = W.traceShot;
  const foe = () => ({ alive: !kill, hp: kill ? 0 : 100 }); const felled0 = C.felled; C.felled = (e) => !e.alive;
  W.traceShot = (w, s) => { log.push({ t: clock, d: s.dmg, h: s.headMul, p: s.pierce, sk: s.sk, trait: w.def.trait }); s.onHit(foe(), { head }); };
  const sk = A.makeSlot('sk_rapid'); P.skills[1] = sk;
  const go = (o) => {
    o = o || {}; log.length = 0; clock = 0; kill = !!o.kill; head = !!o.head; sk.cd = 0; P.temps.clear(); P.recalc(); W.cool = 1.4; W.switchT = 0; P._skm = null;
    const w = P.weapon; w.mag = o.mag === undefined ? 3 : o.mag; w.reloading = !!o.reload; w.reloadT = 2; w.reloadDur = 2; G.Classes.focusAdd(-G.Classes.focus());
    A.castNow(sk); I.mouse[0] = !o.idle;
    const dt = 1 / 60; for (let i = 0; i < (o.s || 3) * 60; i++) { clock += dt; G.game.time += dt; for (const [k, t] of P.temps) if ((t.t -= dt) <= 0) P.temps.delete(k); if (!W.rapidLeft()) break; W.update(dt); }
    I.mouse[0] = false; return { n: log.length, gap: log.length > 1 ? (log[log.length - 1].t - log[0].t) / (log.length - 1) : 0, mag: w.mag, f: G.Classes.focus() };
  };
  const near = (a, b, e) => Math.abs(a - b) <= e;
  let r = go(); check(r.n === 5 && near(r.gap, 0.2, 0.01), `held: ${r.n} rounds ${r.gap.toFixed(3)} s apart`);
  check(near(log[0].d, 75, 0.2) && log[0].h === 2 && log[0].p === 0 && log[0].sk === 'sk_rapid', `each ${log[0].d.toFixed(1)}, a head x${log[0].h}`);
  check(r.mag === 3 && near(A.cdOf(sk, true), 12, 0.01), `none from the magazine; ${A.cdOf(sk, true)} s to come back`); check(log[0].t < 0.25, 'the bolt of the shot before does not hold it up');
  r = go({ mag: 0 }); check(r.n === 5 && r.mag === 0 && !P.weapon.reloading, 'an empty gun fires them too');
  r = go({ reload: true }); check(r.n === 5 && !P.weapon.reloading, 'a reload under way gives way');
  r = go({ head: true }); check(near(r.f, 1, 0.06), `five heads: the gauge at ${r.f.toFixed(2)}`);
  r = go({ idle: true, s: 7 }); check(r.n === 0 && near(clock, 6, 0.1), `not fired: over after ${clock.toFixed(1)} s`);
  const M0 = A.skm, mod = (o) => { A.skm = (id) => (id === 'sk_rapid' ? new Proxy(o, { get: (t, k) => t[k] || 0 }) : M0(id)); };
  mod({ x_more: 1 }); check(go().n === 7, '追加弾: seven');
  mod({ x_through: 1 }); go(); check(log[0].p === 2, '二枚抜き: two gone through');
  mod({ x_last: 1 }); go(); check(near(log[4].d, 150, 0.4) && near(log[3].d, 75, 0.2), '決め弾: the last twice as hard');
  mod({ x_quick: 1 }); r = go(); check(near(r.gap, 0.14, 0.01), `引き金さばき: ${r.gap.toFixed(3)} s apart`);
  mod({ x_back: 1 }); r = go({ kill: true, s: 7 }); check(r.n > 20 && clock < 6.1, `撃破リロード: a kill each, ${r.n} rounds in ${clock.toFixed(1)} s`);
  // 撃ち切り: the sights' button; and what the HUD is told of it all
  mod({ x_all: 1, x_last: 1 }); { const u0 = W.update; let f = 0; W.update = function () { if (++f === 30) I.mpressed[2] = true; const v = u0.apply(this, arguments); I.mpressed[2] = false; return v; }; r = go({ idle: true, s: 2 }); W.update = u0; check(r.n === 5 && near(r.gap, 0.05, 0.012) && near(log[4].d, 150, 0.4), `撃ち切り: ${r.n} rounds ${r.gap.toFixed(3)} s apart, the last ${log[4] ? log[4].d.toFixed(0) : '-'}`); }
  mod({}); r = go({ idle: true, s: 0.6 }); { const q = W.standIn(), k = q && q.rack(); check(!!q && q.id === 'rapid' && q.n() === 5 && W.standGun().id === 'sk_snap' && k.n === 5 && k.t < 6, `its own arm in hand and told: ${q && q.name()}`); I.mouse[2] = true; for (let i = 0; i < 40; i++) W.update(1 / 60); check(!(W.adsT > 0), 'never aimed'); I.mouse[2] = false;
    const T = G.SkillCast.T.sk_rapid; check(T.on(sk), 'its key again'); T.end(sk); check(!W.rapidLeft() && !P.temps.has('sk_rapid') && !W.standIn(), '  puts it away'); }
  A.skm = M0; W.traceShot = shot0; C.felled = felled0;
  // the real rounds through the real combat, at a foe ahead
  G.enemies.list.length = 0; const def = (Array.isArray(G.ENEMIES) ? G.ENEMIES : Object.values(G.ENEMIES)).find((d) => d.id === 'hound_normal');
  const e = G.enemies.spawn(def, 1, P.pos.clone().add(new H.THREE.Vector3(0, 0, -8)), {}); e.maxHp = e.hp = 1e6; e.shield = 0; e.centerRef = e.pos.clone();
  let hits = 0; const all0 = G.enemies.raycastAll, dm0 = C.damageEnemy, info = []; G.enemies.raycastAll = () => { hits++; return [{ e, t: 8, part: 'body' }]; };
  C.damageEnemy = function (x, d, i) { info.push([d, i.src, i.sk]); return dm0.apply(this, arguments); };
  go({ s: 2 }); G.enemies.raycastAll = all0; C.damageEnemy = dm0;
  check(hits === 5 && e.hp < 1e6 - 370 && info.every((i) => i[1] === 'bullet' && i[2] === 'sk_rapid'), `fired for real: ${hits} hits, ${(1e6 - e.hp).toFixed(0)} dealt`);
  // a page closed under it and taken up again (js/midsave.js): the rounds left go on
  { const MS = G.MidSave, w = P.weapon, shut = (over) => { const s = JSON.parse(JSON.stringify(MS.snapshot())); if (over) over(s.player); W.rapidStart({ n: 1, dmg: 1, pierce: 0, iv: 1, last: 1 }); W.cloakOn(9); MS.apply(s); G.game.state = 'playing'; };
    const fire = (s) => { log.length = 0; clock = 0; I.mouse[0] = true; for (let i = 0; i < s * 60 && W.rapidLeft(); i++) { clock += 1 / 60; G.game.time += 1 / 60; W.update(1 / 60); } I.mouse[0] = false; return log.length; };
    W.traceShot = (x, s) => { log.push({ d: s.dmg }); }; mod({ x_last: 1 }); sk.cd = 0; P.temps.clear(); A.castNow(sk); W.cool = 0; W.rapidShot(P.weapon, W.stats(P.weapon)); W.rapidShot(P.weapon, W.stats(P.weapon));
    shut(); const lf = W.rapidLeft(); check(!!lf && lf.n === 3 && lf.max === 5, `taken up again: ${lf ? lf.n + '/' + lf.max : 'none'} left`);
    const n = fire(3); check(n === 3 && near(log[2].d, 150, 0.4) && !P.temps.has('sk_rapid'), `and they fire: ${n}, the last ${log[2] ? log[2].d.toFixed(0) : '-'}`);
    P.temps.set('sk_rapid', { t: 4, max: 6, mods: {}, icon: '🎳', label: '連続射撃' }); shut((p) => { delete p.rapid; }); check(!P.temps.has('sk_rapid') && !W.rapidLeft(), 'a save from before that was kept: over, not a badge with nothing under it');
    P.temps.set('cloak', { t: 4, max: 6, mods: { invis: 1 }, icon: '👻' }); W.cloakOn(0.7); shut(); const m = W.cloakMark(); check(!!m && m.c.add === 0.7, '透明化 likewise: the first blow under it is still the sure crit'); P.temps.clear();
    shut(); check(!W.cloakMark() && !W.rapidLeft(), 'with neither on: neither comes back'); A.skm = M0; W.traceShot = shot0; void w; }
  const augs = G.SKILL_AUGS.filter((b) => b.skill === 'sk_rapid').map((b) => b.name); check(['追加弾', '二枚抜き', '決め弾', '引き金さばき', '撃破リロード'].every((n) => augs.some((a) => a.includes(n))), 'its boons: ' + augs.join('・'));
} catch (e) { console.log('FAIL', e.stack); bad++; }
console.log(bad ? `${bad} FAILED` : 'ALL PASS'); process.exit(bad ? 1 : 0);
