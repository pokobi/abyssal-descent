'use strict';
// The words a thing carries (js/labels.js) held against the damage itself, with no page: which weapons, throwables, skills and foes have
// which; every skill cast at a ring of foes with 爆発ダメージ, スキルダメージ, 与ダメージ and the crit chance each at nothing and raised; every
// gun's round on a head and on a body; and whom the texts of the boons name (精鋭, 強敵, ボス) against whom the boons work on.
//   node tests/labels_check.js            (TABLE=1: what was measured of every skill; ONLY=<id>: that skill alone)
const H = require('./headless/game.js'), G = H.G, P = H.P, W = G.weapons, A = G.abilities, C = G.combat, V = G.U.V, LB = G.Labels;
{ const Q = H.THREE.Quaternion.prototype; if (!Q.angleTo) Q.angleTo = function (q) { return 2 * Math.acos(Math.min(1, Math.abs(this.x * q.x + this.y * q.y + this.z * q.z + this.w * q.w))); };
  if (!Q.rotateTowards) Q.rotateTowards = function (q, st) { const a = this.angleTo(q); return a ? this.slerp(q, Math.min(1, st / a)) : this; }; }
let bad = 0; const check = (ok, t) => { console.log((ok ? 'ok   ' : 'FAIL ') + t); if (!ok) bad++; };
const near = (a, b, e) => Math.abs(a - b) <= (e || 0.01), F = 1 / 30, has = (d, k) => LB.of(d).includes(k), names = (L) => L.map((d) => d.name).join(' ');
const R0 = Math.random; let seed = 1; const reseed = () => { seed = 7; }; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
try {
  // ---- who carries what, by the defs alone
  const guns = G.WEAPONS, boom = guns.filter((d) => has(d, 'blast')), nohead = guns.filter((d) => has(d, 'nohead'));
  check(boom.length > 0 && boom.every((d) => d.proj && d.proj.explode) && guns.every((d) => !(d.proj && d.proj.explode) || has(d, 'blast')), `爆発, guns (${boom.length}): ${names(boom)}`);
  check(nohead.length > boom.length && nohead.every((d) => has(d, 'blast') || d.arch === 'flame'), `ヘッドショットなし (${nohead.length}): those and ${names(nohead.filter((d) => !has(d, 'blast')))}`);
  check(!guns.some((d) => /ヘッドショットなし|ヘッドショット不可/.test(d.desc + (d.traitDesc || ''))), 'no weapon says it again in its text');
  const thrown = G.ITEMS.filter((d) => has(d, 'nocrit')); check(thrown.length > 8 && thrown.every((d) => d.cat === 'grenade'), `会心なし, throwables (${thrown.length}): ${names(thrown)}; not ${names(G.ITEMS.filter((d) => d.cat === 'grenade' && !has(d, 'nocrit')))}`);
  const E0 = G.ENEMIES; for (const [k, f] of [['undead', 'undead'], ['flyer', 'flyer'], ['big', 'big'], ['armor', 'frontArmor']]) { const L = E0.filter((d) => has(d, k)); check(L.length > 0 && E0.every((d) => has(d, k) === !!d[f]), `${LB.KIND[k]}: ${L.length} of ${E0.length} foes`); }
  check(LB.foe({ boss: true, def: { big: true, flyer: true, undead: true } }).join() === 'undead' && !LB.foe({ boss: true, def: { big: true, flyer: true } }).length, "a guardian's part: アンデッド or nothing");
  check(LB.html(['blast', 'nohead']) === '<span class="lb" data-lb="blast">爆発</span><span class="lb" data-lb="nohead">ヘッドショットなし</span><u class="lb-alt2">Alt</u>' && !/lb-alt2/.test(LB.html(['nohead'])) && LB.html(G.ENEMY_BY_ID.nobody) === '', 'the chips');
  const all = JSON.stringify([G.WEAPONS, G.MELEE, G.ITEMS, G.ATTACHMENTS, G.BUFFS.map((b) => b.desc), G.SKILLS, G.ENEMIES]); check(!/不死の(敵|魔物|兵士)/.test(all), '不死 is nobody\'s kind in a text any more');
  check(/属性反応のダメージは対象外/.test(G.STAT_DESC.dmg), '与ダメージ says it is not for the reactions');

  // ---- a place of its own, and foes round it
  P.cls = 'soldier'; H.enter(H.area(1, 'combat', H.keys[0], 7)); G.game.state = 'playing'; P.resetRun();
  const w = G.world, Y = 300; w.addCollider(-80, Y - 2, -80, 80, Y, 80, { surf: 'stone' }); P.clampBounds = () => {}; if (w.killY > -40) w.killY = -40;
  G.enemies.inRadius = (p, r) => G.enemies.list.filter((x) => x.alive && x.centerPos().distanceTo(p) < r + (x.radius || 0)); G.enemies.raycast = (o, d, mt, pad) => (G.enemies.raycastAll(o, d, mt, null, pad)[0] || null);
  const foe = (x, z) => { const e = G.enemies.spawn(G.ENEMY_BY_ID.skeleton_normal, 1, V(x, Y, z), {}); e.pos.set(x, Y, z); e.centerRef = null; e.centerPos = () => V(e.pos.x, e.pos.y + 1, e.pos.z); e.radius = 0.5; e.height = 1.8; Object.defineProperty(e, 'hitW', { configurable: true, get: () => [{ w: V(e.pos.x, e.pos.y + 1, e.pos.z), r: 0.7, part: 'body' }] }); e.burrowed = e.untargetable = e.spawning = false; e.state = 'chase'; e.hasLOS = true; e.update = () => {}; e.knockback = () => {}; e.invuln = false; e.isInvuln = null; e.shield = 0; e.maxHp = e.hp = 1e12; e.def = Object.assign({}, e.def, { frontArmor: 0 }); return e; };
  // ---- what the words say of themselves (LB.SAY)
  { const on = (src, amt) => { const e = foe(0, -6); e.hp = e.maxHp = 1e6; e.maxShield = e.shield = 1e5; const r = Math.random; Math.random = () => 0.999; try { C.damageEnemy(e, amt, { src }); } finally { Math.random = r; } return (1e5 - e.shield) / amt; };
    const q = ['explosion', 'bullet', 'melee', 'ally', 'skill'].map((k) => on(k, 1000)); check(near(q[0], 0.9) && near(q[1], 0.6) && near(q[2], 0.6) && near(q[3], 0.6) && near(q[4], 1), 'on a shield: a blast 90%, guns, melee and what is called 60%, skills 100% ' + q.map((x) => x.toFixed(2)));
    { const q = G.ENEMIES.filter((d) => d.frontArmor).map((d) => d.frontArmor); check(LB.SAY.armor[0].includes(`-${Math.min(...q) * 100}〜${Math.max(...q) * 100}%`), `正面装甲: ${Math.min(...q)} to ${Math.max(...q)} of them all, as it says`); } check(Object.keys(LB.SAY).every((k) => LB.KIND[k]), 'no line for a word that is none'); G.enemies.list.length = 0; }
  let LOG = []; { const d0 = C.damageEnemy; C.damageEnemy = function (e, a, i) { const r = d0.apply(C, arguments); LOG.push({ e, a: r || 0, i: i || {} }); return r; }; }
  const add = { dmg: 0, skillDmg: 0, explosionDmg: 0, crit: 0 }; { const r0 = P.recalc; P.recalc = function () { const r = r0.apply(P, arguments); P.stats.dmg += add.dmg; P.stats.skillDmg += add.skillDmg; P.stats.explosionDmg += add.explosionDmg; P.stats.critChance = add.crit; return r; }; }
  const clear = () => { for (const e of G.enemies.list) e.alive = false; G.enemies.list.length = 0; try { A.clearUltAuras(); } catch (e) { /* (looks) */ } C.clear(); A.tasks.length = 0; P.bladesT = 0; P.temps.clear(); LOG = []; };
  const world = (s) => { for (let i = 0; i < Math.round(s / F); i++) { G.game.time += F; A.tickTasks(F); C.update(F); if (A.update) try { A.update(F); } catch (e) { /* (a part that asks for the page) */ } } };
  const put = () => { H.put(0, Y, 0); P.temps.clear(); P.yaw = 0; P.pitch = -0.12; P.vel.set(0, 0, 0); P.grounded = true; P.dead = false; P.hp = P.stats.maxHp; G.camera.position.set(0, Y + 1.62, 0); G.camera.rotation.set && G.camera.rotation.set(P.pitch, 0, 0, 'YXZ'); G.camera.updateMatrixWorld && G.camera.updateMatrixWorld(true); };
  // what one cast of it comes to with so much added
  function total(d, o, rank) {
    Object.assign(add, { dmg: 0, skillDmg: 0, explosionDmg: 0, crit: 0 }, o); clear(); G.game.time += 60; world(0.2); clear(); reseed(); Math.random = rnd;
    try {
      put(); P.grenades = { g_frag: 3 }; P.grenadeSel = 'g_frag'; const sk = P.skills[d.ult ? 0 : 1] = A.makeSlot(d.id); P._skm = null; P.recalc();
      for (const [x, z] of [[0, -3], [0.9, -3.4], [-1.2, -4], [0, -7], [2, -8], [-2, -9], [0, -12], [3, -5], [-3, -5], [2, 3], [-2, 3]]) { const e = foe(x, z); if (rank) e.elite = true; }
      const c0 = C.curSk; C.curSk = d.id; try { if (d.ult) A.castUlt(sk); else A.castNow(sk); } finally { C.curSk = c0; }
      world(9); return { sum: LOG.reduce((a, l) => a + l.a, 0), src: [...new Set(LOG.filter((l) => l.a > 0).map((l) => l.i.src || '-'))].join('+'), n: LOG.length };
    } finally { Math.random = R0; clear(); }
  }
  const skills = G.SKILLS.concat(G.ULTS.filter((d) => !G.SKILLS.includes(d))).filter((d) => !d.own && (!process.env.ONLY || d.id === process.env.ONLY)), quiet = [], T = {};
  for (const d of skills) {
    let a, r; const E = console.error; console.error = () => {};
    try { a = total(d, {}); if (!(a.sum > 0)) { quiet.push(d); continue; } const plain = total(d, { dmg: 0.5 }).sum / a.sum, rank = near(plain, 1, 0.005); if (rank) { a = total(d, {}, 1); if (!(a.sum > 0)) { quiet.push(d); continue; } } const k = (o) => total(d, o, rank).sum / a.sum; r = T[d.id] = { x: k({ explosionDmg: 0.5 }), s: k({ skillDmg: 0.5 }), d: k({ dmg: 0.5 }), c: k({ crit: 1 }), src: a.src }; } catch (e) { quiet.push(d); if (process.env.TABLE) console.log('  (' + d.id + ': ' + String(e.stack).split('\n').slice(0, 3).join(' ') + ')'); continue; } finally { console.error = E; }
    if (process.env.TABLE) console.log(`     ${d.name} (${d.id}): 爆発 x${r.x.toFixed(2)} スキル x${r.s.toFixed(2)} 与ダメージ x${r.d.toFixed(2)} 会心 x${r.c.toFixed(2)} ${r.src}`);
  }
  const ms = (f) => skills.filter((d) => T[d.id] && f(T[d.id]));
  for (const d of skills) { const r = T[d.id]; if (!r) continue; const b = near(r.x, 1.5, 0.03), c = near(r.c, 1, 0.005), s = near(r.s, 1, 0.005) && near(r.x, 1, 0.005) && near(r.d, 1.5, 0.03);
    if (b !== has(d, 'blast') || c !== has(d, 'nocrit') || s !== has(d, 'summon')) check(false, `${d.name} (${d.id}): says ${LB.of(d)}; measured 爆発 x${r.x.toFixed(2)}, スキル x${r.s.toFixed(2)}, 与ダメージ x${r.d.toFixed(2)}, 会心 x${r.c.toFixed(2)} (${r.src})`); }
  check(Object.keys(T).length > 0, `${Object.keys(T).length} skills measured; 爆発: ${names(ms((r) => near(r.x, 1.5, 0.03)))}; スキルダメージ for nothing: ${names(ms((r) => near(r.s, 1, 0.005)))}`);
  console.log(`     nothing to measure (no damage of their own, or a page needed): ${quiet.map((d) => d.id).join(' ')}`);
  for (const id of LB.BLAST.concat(LB.SUMMON)) if (!process.env.ONLY) check(!!T[id], `${id} was measured`);
  if (process.env.ONLY) process.exit(bad ? 1 : 0);

  // ---- throwables: no crit is drawn for one, 爆発ダメージ counts
  { const one = (d, o) => { Object.assign(add, { dmg: 0, skillDmg: 0, explosionDmg: 0, crit: 0 }, o); clear(); G.game.time += 60; reseed(); Math.random = rnd; try { put(); P.recalc(); foe(0, -6); A.grenadeEffect(d.id, V(0, Y + 0.3, -6), d.data.dmg, {}); const L = LOG.filter((l) => l.i.src === 'explosion'); return L.reduce((s, l) => s + l.a, 0); } finally { Math.random = R0; } };
    const odd = []; for (const d of thrown) { let a = 0; try { a = one(d, {}); if (a > 0 && (!near(one(d, { crit: 1 }) / a, 1, 0.005) || !near(one(d, { explosionDmg: 0.5 }) / a, 1.5, 0.03))) odd.push(d.id); } catch (e) { odd.push(d.id + '?' + e.message); } } check(!odd.length, `throwables never crit${odd.length ? ': ' + odd : ''}`); }

  // ---- guns: a round on a head and on a body
  { const odd = [], shot = (d, part) => { Object.assign(add, { dmg: 0, skillDmg: 0, explosionDmg: 0, crit: 0 }); clear(); G.game.time += 60; reseed(); Math.random = rnd; try { put(); const g = W.make(d.id); P.weapons = [g]; P.wIdx = 0; P.meleeMode = false; P.recalc(); const e = foe(0, -5); Object.defineProperty(e, 'hitW', { configurable: true, get: () => [{ w: V(0, Y + 1.62, -5), r: 0.9, part }] }); P.pitch = 0; G.camera.position.set(0, Y + 1.62, 0);
      const s = W.stats(g); s.ads = true; if (s.flame) W.fireFlame(g, s); else if (s.proj) W.fireProjectile(g, s, V(0, Y + 1.62, -0.3), V(0, Y + 1.62, 0), V(0, 0, -1)); else return null; world(1.2); return LOG.filter((l) => l.i.src === 'bullet' || l.i.src === 'explosion').reduce((t, l) => t + l.a, 0); } finally { Math.random = R0; } };
    let n = 0; for (const d of guns) { let b, h; try { b = shot(d, 'body'); if (b === null) continue; h = shot(d, 'head'); } catch (e) { odd.push(d.id + '?' + e.message); continue; } n++; if (!(b > 0) || (near(h / b, 1, 0.01) !== has(d, 'nohead'))) odd.push(`${d.id} ${b && b.toFixed(0)}/${h && h.toFixed(0)}`); }
    check(n >= nohead.length && !odd.length, `${n} guns that throw something: those with the word do the same to a head as to a body, the others more${odd.length ? ': ' + odd : ''}`); }

  // ---- 強敵: whom the boons work on is whom they name
  { clear(); put(); const mk = (o) => Object.assign(foe(0, -5), o), plain = { boss: false, elite: false }, elite = { elite: true }, boss = { boss: true }, great = { boss: true, huCC: true };
    const hit = (o) => { clear(); const e = mk(o); reseed(); Math.random = rnd; try { return C.damageEnemy(e, 100, { src: 'bullet', noMarker: true }); } finally { Math.random = R0; } };
    const says = (id) => G.BUFF_BY_ID[id].desc; Object.assign(add, { dmg: 0, skillDmg: 0, explosionDmg: 0, crit: 0 });
    for (const [id, re, who] of [['h_elite', /精鋭・強敵・ボスへのダメージ/, [0, 1, 1, 1]], ['o_sharp', /精鋭・強敵・ボスへのダメージ/, [0, 1, 1, 1]], ['o_myth', /精鋭・強敵・ボスへのダメージ/, [0, 1, 1, 1]], ['h_boss', /^強敵・ボスへのダメージ/, [0, 0, 1, 1]]]) {
      P.recalc(); const a = [plain, elite, great, boss].map(hit); P.buffs.set(id, 1); P.recalc(); const b = [plain, elite, great, boss].map(hit); P.buffs.delete(id); P.recalc();
      check(re.test(says(id)) && who.every((y, i) => (b[i] > a[i] * 1.05) === !!y), `${G.BUFF_BY_ID[id].name}: ${says(id)}`); }
    { P.buffs.set('h_execute', 1); P.recalc(); const dies = (o) => { clear(); const e = mk(o); e.maxHp = 1e6; e.hp = 1e5; C.damageEnemy(e, 1, { src: 'bullet', noMarker: true }); return !(e.hp > 0); }; check(dies(plain) && dies(elite) && !dies(great) && !dies(boss) && /ボスと強敵には無効/.test(says('h_execute')), '慈悲なき刃: an elite as well, no great foe and no guardian'); P.buffs.delete('h_execute'); P.recalc(); }
    check(!C.unmoved(mk(plain)) && C.unmoved(mk(great)) && C.unmoved(mk(boss)) && !C.ccBoss(mk(great)) && C.ccBoss(mk(boss)), 'a great foe can be stunned, not moved');
    { const g = G.BUFF_BY_ID.d_eliteguard, red = (o) => { const c = { attacker: o, red: 0 }; g.hooks.preDamaged(c, 1, {}); return c.red; }; const b = require('fs').readFileSync(require('path').join(__dirname, '../js/hunt.js'), 'utf8'); // (a great foe fights as the one part that is marked elite)
      check(red({ elite: true, boss: true }) > 0 && red({ boss: true }) === 0 && /b\.main \|\| b\.parts\[0\]/.test(b) && ['d_eliteguard', 'k_elite'].every((id) => /^精鋭・強敵/.test(says(id))), '決闘者の鎧, 精鋭狩り: an elite and a great foe, no guardian'); }
    const loose = G.BUFFS.filter((b) => /精鋭・ボス|(^|。)ボスへのダメージ|(^|。)ボスからの/.test(b.desc || '')).map((b) => b.id); check(!loose.length && !/精鋭・ボス/.test(JSON.stringify([G.WEAPONS, G.ATTACHMENTS])), `no text leaves the great foes out${loose.length ? ': ' + loose : ''}`); }

  // ---- 銃の命中時: a gun alone sets it off
  { const b = G.BUFF_BY_ID.h_boom, x0 = C.explode; let n = 0; C.explode = () => { n++; }; Math.random = () => 0; const by = (c) => { n = 0; b.hooks.onHit(Object.assign({ pos: V(), dmg: 10, e: {} }, c), 1, {}); return n; }; const r = [by({ src: 'bullet' }), by({ src: 'explosion', blast: true }), by({ src: 'melee' }), by({ src: 'skill' }), by({ src: 'explosion' })]; Math.random = R0; C.explode = x0;
    check(r.join() === '1,1,0,0,0' && /^銃の命中時/.test(b.desc), `爆裂弾: ${b.desc}`);
    const st0 = C.status; let k = 0; C.status = () => { k++; }; Math.random = () => 0; const p = G.BUFF_BY_ID.h_poison; for (const src of ['bullet', 'melee', 'skill']) p.hooks.onHit({ src, e: {} }, 1, {}); Math.random = R0; C.status = st0; check(k === 3 && /^命中時/.test(p.desc), `毒塗り: by a blade and a skill too`); }
} catch (e) { Math.random = R0; console.log(e.stack); bad++; }
console.log(bad ? `NG ${bad}` : 'labels_check: all ok'); process.exit(bad ? 1 : 0);
