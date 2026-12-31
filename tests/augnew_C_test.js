'use strict';
// The new upgrades of フルバースト / 時止め / 亡者の軍勢 / 巨人化 / 断罪 (skillaug.js UQ2, ultimates.js - their block, A.ultC): each one taken
// alone does what it says, and the bare ultimate does not do it.
//   フルバースト: 冷えた銃身 (recoil and spread halved), 鋼芯弾 (a round through one foe), 持ち替え無用 (the other gun full; a gun up in half the
//     time), 爆ぜる弾 (every 5th shot bursts, 2.5 m, half its damage), 尽きぬ弾雨 (a kill: +0.5 s of it)
//   時止め: 自由な歩み (+30% speed), 余波 (-50% for 2 s after), 砕ける時 (a melee blow a crit), 止まった弾 (a foe's round you walk into
//     is gone), 溜まる傷 (30% of what was dealt, again as time moves)
//   亡者の軍勢: 骨の毒 (poison), 弓兵 (half of them bowmen, shooting), 盾持ち (shields; a foe goes for them), 将の号令 (they go for the foe
//     you shoot, +30%), 死者の列 (a kill: one more)
//   巨人化: 巨人の一歩 (+20% speed; a foe walked into thrown off), 投げ飛ばし (a foe struck thrown; one it meets takes half the blow),
//     巨人の腕 (melee reach +50%), 踏み潰し (40 a metre come down, 5 m), 地走り (a heavy blow's shock along the ground, 12 m)
//   断罪: 即決 (1 s, its motion with it), 見せしめ (the foes round one felled stunned 2 s), 罪の重さ (30% of what they took while marked),
//     二度目の裁き (the same again 3 s on, its motion)
//   node tests/augnew_C_test.js            (COOP_PORT: the port)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9880;

function prep() {
  const GM = G.game, P = G.player, W = G.weapons, I = G.input, A = G.abilities, C = G.combat, V = (x, y, z) => new THREE.Vector3(x, y, z);
  G.enemies.clear(); GM.objective = null; GM.waves = null; G.ui.clearScreen(); GM.state = 'playing'; GM.dev = { god: true, speed: 1 };
  G.renderer.render = () => {}; G.renderer.compile = () => {};
  const S0 = G.save.data.settings; S0.autoSprint = false; S0.crouchToggle = false;
  const w = G.world, dt = 1 / 60;
  const flat = (c, fx, fz, d0, d1) => {
    for (let d = d0; d <= d1; d += 0.5) {
      const x = c.x + fx * d, z = c.z + fz * d, g = w.groundAt(V(x, c.y + 0.3, z), 0.35, 0.8);
      if (!(Math.abs(g - c.y) < 0.03) || !w.boxFree(x - 0.45, c.y + 0.05, z - 0.45, x + 0.45, c.y + 2.2, z + 0.45)) return false;
    }
    return true;
  };
  // open: 30 m of level floor ahead (and 4 m behind), nothing in the way for 34 m, the sky above
  let open = null;
  for (let tries = 0; tries < 2000 && !open; tries++) {
    const c = w.randomOpenCell({ next: Math.random }, () => true); if (!c) continue;
    if (w.raycast(V(c.x, c.y + 1.2, c.z), V(0, 1, 0), 40)) continue;
    for (let a = 0; a < 8 && !open; a++) {
      const yaw = a * Math.PI / 4, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      if (!w.raycast(V(c.x, c.y + 1.0, c.z), V(fx, 0, fz), 34) && !w.raycast(V(c.x, c.y + 0.4, c.z), V(fx, 0, fz), 34) && flat(c, fx, fz, -4, 30)) open = { x: c.x, y: c.y, z: c.z, yaw };
    }
  }
  if (!open) return JSON.stringify({ err: 'no open place for the tries' });
  let holds = { keys: {}, mouse: [false, false, false, false, false] };
  const u = window.__uc = { open, dt, ex: [], dm: [], dp: [], cracks: 0, slashes: 0, pj: [], motions: new Set() };
  const ex0 = C.explode; C.explode = function (pos, r, dmg, info) { u.ex.push({ t: GM.time, r, dmg, color: info && info.color, x: pos.x, y: pos.y, z: pos.z }); return ex0.apply(this, arguments); };
  const de0 = C.damageEnemy; C.damageEnemy = function (e, amt, info) { const r = de0.apply(this, arguments); u.dm.push({ t: GM.time, e, amt, r, src: info && info.src, proc: !!(info && info.proc), fixed: !!(info && info.fixed), ult: !!(info && info.ult), crit: !!(info && info.wasCrit), knock: info && info.knock }); return r; };
  const dp0 = C.damagePlayer; C.damagePlayer = function (amt, info) { u.dp.push({ t: GM.time, src: info && info.src }); return dp0.apply(this, arguments); };
  const dc0 = G.fx.decal; G.fx.decal = function (p, n, kind) { if (kind === 'crack') u.cracks++; return dc0.apply(this, arguments); };
  const sl0 = G.vfx.slash; G.vfx.slash = function () { u.slashes++; return sl0.apply(this, arguments); };
  const sp0 = C.spawnProjectile; C.spawnProjectile = function (o) { const r = sp0.apply(this, arguments); u.pj.push({ t: GM.time, kind: o.kind, owner: o.owner, src: o.info && o.info.src, poison: !!(o.info && o.info.elem === 'poison') }); return r; };
  u.frame = (press, mb) => {
    I.keys = Object.assign({}, holds.keys); I.mouse = holds.mouse.slice();
    for (const c of press || []) { I.keys[c] = true; I.pressed[c] = true; }
    if (mb !== undefined) { I.mouse[mb] = true; I.mpressed[mb] = true; }
    GM.step(dt, 1);
    const c = G.CastAnim && G.CastAnim.current(); if (c) u.motions.add(c.id);
  };
  u.frames = (n) => { for (let i = 0; i < n; i++) u.frame(); };
  u.secs = (s) => u.frames(Math.round(s / dt));
  u.key = (k, on) => { if (on) holds.keys[k] = true; else delete holds.keys[k]; };
  u.aug = (key, ult) => {
    for (const k of [...P.buffs.keys()]) { const b = G.BUFF_BY_ID[k]; if (b && b.skill) P.buffs.delete(k); }
    if (key) { const id = `sk_${ult}_${key}`; if (!G.BUFF_BY_ID[id]) throw new Error('no upgrade ' + id); P.buffs.set(id, 1); }
    P.recalc(); P._skm = null;
  };
  u.put = (sp) => {
    holds = { keys: {}, mouse: [false, false, false, false, false] }; I.keys = {}; I.mouse = [false, false, false, false, false];
    GM.state = 'playing'; if (A.clearUltAuras) A.clearUltAuras(); C.clear();
    for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0;
    for (const a of C.allies.slice()) { try { a.remove(); } catch (er) { /* gone */ } } C.allies.length = 0;
    for (const p of C.projectiles.slice()) C.dropProjectile(p);
    GM.slows.length = 0; GM.chronoT = 0;
    if (P.temps && P.temps.clear) P.temps.clear(); P.recalc(); P._skm = null;
    if (P.sliding) P.endSlide(); P.pileState = null; P.mantle = null; P.dragT = 0;
    if (P.grapple.state !== 'none') P.detachGrapple(false);
    P.pos.set(sp.x, sp.y + 0.01, sp.z); P.vel.set(0, 0, 0); P.yaw = sp.yaw; P.pitch = 0; P.grounded = true; P.crouching = false; P.sprinting = false; P.sprintToggle = false;
    if (P.meleeMode) W.switchTo(0); P.meleeMode = false; W.equip(true); W.switchT = 0; W.adsT = 0; W.anim.throwT = 0;
    const g = P.weapon; if (g) { g.reloading = false; g.reloadT = 0; g.mag = Math.max(1, W.stats(g).mag - 4); g.magAcc = 0; }
    u.ex.length = 0; u.dm.length = 0; u.dp.length = 0; u.cracks = 0; u.slashes = 0; u.pj.length = 0; u.motions.clear();
    u.frames(8);
  };
  u.slot = (id) => { const s = A.makeSlot(id); s.cd = 0; P.skills[0] = s; return s; };
  u.foe = (id, d, lat, sp, live) => {
    const f = V(-Math.sin(sp.yaw), 0, -Math.cos(sp.yaw)), sd = V(-f.z, 0, f.x);
    const e = G.enemies.spawn(G.ENEMY_BY_ID[id], 5, P.pos.clone(), { noSplit: true });
    e.maxHp = e.hp = 1e6; e.shield = e.maxShield = 0; if (!live) e.update = () => {}; e.state = 'chase';
    e.pos.set(sp.x, sp.y, sp.z).addScaledVector(f, d).addScaledVector(sd, lat || 0);
    const g = w.floorBelow(e.pos.x, e.pos.y + 1, e.pos.z); if (g > -50) e.pos.y = g;
    e.model.group.position.copy(e.pos); e.updateHits(); e.hasLOS = true; e.lastHitT = GM.time;
    return e;
  };
  // an ultimate with key taken (null: bare), cast where the open place is; setup() puts the foes first
  u.cast = (ult, key, setup) => {
    u.aug(key, ult); const s = u.slot(ult); u.put(u.open); u.aug(key, ult);
    const foes = setup ? setup(u.open) : null;
    // (one that is set where it is shown - skillcast.js place - goes off here as an echo of it does, about you: its key only takes it in hand)
    u.castT = GM.time; if (G.SkillCast && G.SkillCast.kind(ult) === 'place') { A.cast(s); u.frame([]); } else u.frame(['KeyQ']);
    return { s, foes };
  };
  u.dealt = (e) => u.dm.filter((d) => d.e === e);
  // two guns in the pockets, the first in the hand
  while (P.weapons.length < 2) P.weapons.push(W.make('starter'));
  return JSON.stringify({ open: !!open });
}

// ---- フルバースト ----
function armory() {
  const u = window.__uc, GM = G.game, P = G.player, W = G.weapons, A = G.abilities, C = G.combat, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const R = {};
  const ULT = 'ult_armory';
  // 冷えた銃身 / 鋼芯弾: the gun's numbers while it lasts
  const nums = (key) => { u.cast(ULT, key); const s = W.stats(P.weapon); return { rec: s.recoil, sp: s.spread, ads: s.adsSpread, pierce: s.pierce, on: P.temps.has(ULT) }; };
  R.base0 = (() => { u.aug(null, ULT); u.put(u.open); const s = W.stats(P.weapon); return { rec: s.recoil, sp: s.spread, ads: s.adsSpread, pierce: s.pierce }; })();
  R.base = nums(null); R.cool = nums('x_cool'); R.ap = nums('x_ap');
  // 鋼芯弾 at work: one round straight down a line of two
  const line = (key) => {
    const r = u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 7, 0, sp), u.foe('skeleton_normal', 10, 0, sp)]);
    u.frames(2); P.pitch = -0.04; u.frames(1);
    const w = P.weapon, s = Object.assign({}, W.stats(w), { pellets: 1 }), o = G.camera.position.clone(), f = P.forward();
    W.traceShot(w, s, o, f, null, 1);
    return r.foes.map((e) => Math.round(1e6 - e.hp));
  };
  R.lineBase = line(null); R.line = line('x_ap');
  // 持ち替え無用: the other gun's magazine, and how long the next gun takes to come up
  const swap = (key) => {
    u.aug(key, ULT); u.slot(ULT); u.put(u.open); u.aug(key, ULT);
    const o = P.weapons[1]; o.mag = 1;
    u.frame(['KeyQ']); u.frames(2);
    const m1 = o.mag, max = W.stats(o).mag;
    W.switchTo(1); const sw = W.switchMax; u.secs(0.5); W.switchTo(0); u.frames(30);
    return { m1, max, sw: +sw.toFixed(3) };
  };
  R.swapBase = swap(null); R.swap = swap('x_swap');
  // 爆ぜる弾: ten shots at a foe close in front
  const boom = (key) => {
    u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 6, 0, sp)]); u.frames(2); P.pitch = -0.04;
    u.ex.length = 0;
    const w = P.weapon, yaw = P.yaw; // (each shot from the same aim: the kick of those before turned the gun off the foe, into the open sky)
    for (let i = 0; i < 10; i++) { if (P.resetRecoil) P.resetRecoil(); P.yaw = yaw; P.pitch = -0.04; u.frames(1); P.yaw = yaw; P.pitch = -0.04; w.bloom = 0; W.shoot(w, Object.assign({}, W.stats(w), { pellets: 1, spread: 0, adsSpread: 0 })); u.frames(3); }
    const b = u.ex.filter((x) => x.color === 0xff9a40);
    return { n: b.length, r: b[0] ? b[0].r : null, k: b[0] ? +(b[0].dmg / W.stats(w).dmg).toFixed(3) : null };
  };
  R.boomBase = boom(null); R.boom = boom('x_boom');
  // 尽きぬ弾雨: a foe killed, the time it has left before and after
  const storm = (key) => {
    const r = u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 6, 0, sp)]); u.frames(2);
    const t0 = P.temps.get(ULT).t; C.damageEnemy(r.foes[0], 1e8, { src: 'bullet', noBuffs: true }); u.frames(1);
    const tp = P.temps.get(ULT);
    return { dead: !r.foes[0].alive, add: tp ? +(tp.t - t0 + u.dt).toFixed(2) : null };
  };
  R.stormBase = storm(null); R.storm = storm('x_storm');
  u.aug(null, ULT); u.put(u.open);
  return JSON.stringify(R);
}

// ---- 時止め ----
function timestop() {
  const u = window.__uc, GM = G.game, P = G.player, W = G.weapons, A = G.abilities, C = G.combat, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const R = {}, ULT = 'ult_timestop';
  const slowOf = (e) => { const t = e.st.shellSlow || 0, m1 = C.speedMul(e), s0 = e.st.shellSlow; e.st.shellSlow = 0; const m0 = C.speedMul(e); e.st.shellSlow = s0; return { t: +t.toFixed(2), k: m0 > 0 ? +(m1 / m0).toFixed(2) : null }; };
  // 自由な歩み
  const walk = (key) => { u.aug(key, ULT); u.put(u.open); const m0 = P.stats.moveSpeed || 0; u.cast(ULT, key); u.frames(2); return +((P.stats.moveSpeed || 0) - m0).toFixed(3); };
  R.walkBase = walk(null); R.walk = walk('x_walk');
  // 余波: a foe's slow right after time moves again
  const after = (key) => { const r = u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 6, 0, sp)]); const e = r.foes[0]; u.secs(4.9); const before = slowOf(e); u.secs(0.3); return { before, after: slowOf(e), on: P.temps.has(ULT) }; };
  R.afterBase = after(null); R.after = after('x_after');
  // 砕ける時: a melee blow on a foe while it is stopped (no crit by chance: critBonus -10), and once time moves
  const shat = (key) => {
    const r = u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 2, 0, sp)]); u.frames(2);
    const i1 = { src: 'melee', critBonus: -10 }; C.damageEnemy(r.foes[0], 100, i1);
    u.secs(5.3);
    const i2 = { src: 'melee', critBonus: -10 }; C.damageEnemy(r.foes[0], 100, i2);
    return { stopped: !!i1.wasCrit, later: !!i2.wasCrit };
  };
  R.shatBase = shat(null); R.shat = shat('x_shatter');
  // 止まった弾: a foe's rock hanging 1.6 m ahead at the chest; walk into it
  const cat = (key) => {
    u.cast(ULT, key); u.frames(2);
    const f = P.forward(); f.y = 0; f.normalize();
    const at = P.pos.clone().addScaledVector(f, 1.6); at.y += 1.2;
    C.spawnProjectile({ kind: 'rock', pos: at, vel: f.clone().multiplyScalar(-2), grav: 0, owner: 'enemy', dmg: 10, radius: 0.26, life: 8 });
    const pj = C.projectiles[C.projectiles.length - 1];
    u.key('KeyW', true); u.secs(0.7); u.key('KeyW', false); u.frames(2);
    return { gone: C.projectiles.indexOf(pj) < 0, hits: u.dp.filter((d) => d.src === 'ranged').length };
  };
  R.catchBase = cat(null); R.catch = cat('x_catch');
  // 溜まる傷: a blow while stopped, and the foe's HP as time moves
  const echo = (key) => {
    const r = u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 6, 0, sp)]); u.frames(2);
    const e = r.foes[0], d = C.damageEnemy(e, 2000, { src: 'bullet', critBonus: -10 });
    u.secs(4.9); const h0 = e.hp; u.secs(0.4); const h1 = e.hp;
    return { dealt: Math.round(d), again: Math.round(h0 - h1) };
  };
  R.echoBase = echo(null); R.echo = echo('x_echo');
  u.aug(null, ULT); u.put(u.open);
  return JSON.stringify(R);
}

// ---- 亡者の軍勢 ----
function legion() {
  const u = window.__uc, GM = G.game, P = G.player, W = G.weapons, A = G.abilities, C = G.combat, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const R = {}, ULT = 'ult_legion';
  const mine = () => C.allies.filter((a) => a.ent);
  // the kinds raised
  const kinds = (key) => { u.cast(ULT, key); u.frames(2); const a = mine(); return { n: a.length, bow: a.filter((x) => x.bow && x.ent.def.id === 'ff_archer').length, shield: a.filter((x) => x.shield).length }; };
  R.kindsBase = kinds(null); R.bow0 = kinds('x_bow'); R.shield0 = kinds('x_shield');
  // 骨の毒: a foe close by, after they have been at him
  const poison = (key) => { const r = u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 4, 0, sp)]); u.secs(3); const e = r.foes[0]; return { hit: u.dealt(e).filter((d) => d.src === 'ally').length, poison: +((e.st.poison || 0)).toFixed(2) }; };
  R.poisonBase = poison(null); R.poison = poison('x_poison');
  // 弓兵: a foe 14 m off; arrows loosed by them, and their hits
  const bow = (key) => { const r = u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 14, 0, sp)]); u.secs(3); const e = r.foes[0]; return { arrows: u.pj.filter((p) => p.kind === 'arrow' && p.src === 'ally').length, hit: u.dealt(e).filter((d) => d.src === 'ally').length }; };
  R.bowBase = bow(null); R.bow = bow('x_bow');
  // 盾持ち: a foe 8 m off - whom he goes for
  const taunt = (key) => { const r = u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 8, 0, sp)]); u.frames(2); const t = r.foes[0].target(); return { player: !!t.isPlayer, ally: !!t.ally }; };
  R.tauntBase = taunt(null); R.taunt = taunt('x_shield');
  // 将の号令: a foe near (4 m) and one further (11 m, off to the side); you shoot the far one now and then
  const cmd = (key) => {
    const r = u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 4, 0, sp), u.foe('skeleton_normal', 11, 4, sp)]);
    const [near, far] = r.foes;
    const a = (e) => u.dealt(e).filter((d) => d.src === 'ally');
    let n0 = -1;   // (blows on the near one before your first shot - before it there is no one pointed out - are not counted)
    for (let i = 0; i < 4; i++) { C.damageEnemy(far, 1, { src: 'bullet', noBuffs: true, noMarker: true }); if (n0 < 0) n0 = a(near).length; u.secs(1); }
    const fa = a(far), na = a(near).slice(n0);
    return { near: na.length, far: fa.length, amt: fa.length ? +fa[fa.length - 1].amt.toFixed(2) : null, nearAmt: na.length ? +na[na.length - 1].amt.toFixed(2) : null };
  };
  R.cmdBase = cmd(null); R.cmd = cmd('x_cmd');
  // 死者の列: a foe killed while they stand
  const rise = (key) => {
    const r = u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 6, 0, sp)]); u.secs(1);
    const n0 = mine().length; C.damageEnemy(r.foes[0], 1e8, { src: 'bullet', noBuffs: true }); u.frames(2);
    const a = mine(); const last = a[a.length - 1];
    return { n0, n1: a.length, t: last ? +last.t.toFixed(1) : null };
  };
  R.riseBase = rise(null); R.rise = rise('x_rise');
  u.aug(null, ULT); u.put(u.open);
  return JSON.stringify(R);
}

// ---- 巨人化 ----
function titan() {
  const u = window.__uc, GM = G.game, P = G.player, W = G.weapons, A = G.abilities, C = G.combat, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const R = {}, ULT = 'ult_titan';
  // 巨人の一歩: the speed, and a foe close in front thrown off
  const step = (key) => {
    u.aug(key, ULT); u.put(u.open); const m0 = P.stats.moveSpeed || 0;
    const r = u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 1.0, 0, sp)]); u.frames(3);
    const e = r.foes[0];
    return { ms: +((P.stats.moveSpeed || 0) - m0).toFixed(3), v: +Math.hypot(e.vel.x, e.vel.z).toFixed(1) };
  };
  R.stepBase = step(null); R.step = step('x_step');
  // 投げ飛ばし: a melee blow on a foe (left to its own body) with another just behind him
  const thr = (key, alone) => {
    const r = u.cast(ULT, key, (sp) => alone ? [u.foe('skeleton_normal', 2, 0, sp, true), u.foe('skeleton_normal', 2, 6, sp)] : [u.foe('skeleton_normal', 2, 0, sp, true), u.foe('skeleton_normal', 2.9, 0, sp)]); u.frames(2);
    const [a, b] = r.foes, p0 = a.pos.clone(), dir = p0.clone().sub(P.pos).setY(0).normalize();
    C.damageEnemy(a, 100, { src: 'melee', critBonus: -10 });
    let far = -9; for (let i = 0; i < 40; i++) { u.frame(); far = Math.max(far, (a.pos.x - p0.x) * dir.x + (a.pos.z - p0.z) * dir.z); }
    const bh = u.dealt(b).filter((d) => d.src === 'melee');
    return { far: +far.toFixed(1), b: bh.length, amt: bh[0] ? +bh[0].amt.toFixed(1) : null };
  };
  R.throwBase = thr(null, true); R.throw = thr('x_throw'); R.throwFar = thr('x_throw', true).far;
  // 巨人の腕: a light blow at a foe a quarter further than the reach
  const reach = (key) => {
    u.aug(key, ULT); u.slot(ULT); u.put(u.open); u.aug(key, ULT);
    W.setMelee(); u.secs(1.2);
    u.frame(['KeyQ']); u.secs(1.6);
    const s = W.meleeStats(P.melee), sp = u.open, cam = G.camera.position.clone();
    // where the foe's middle is (s.range + radius) x 1.25 off the eye
    let d = s.range; const e = u.foe('skeleton_normal', d, 0, sp);
    for (let i = 0; i < 30; i++) { const c = e.centerPos(), dd = c.distanceTo(cam) - e.radius; if (Math.abs(dd - s.range * 1.25) < 0.02) break; d += s.range * 1.25 - dd; e.pos.set(sp.x - Math.sin(sp.yaw) * d, e.pos.y, sp.z - Math.cos(sp.yaw) * d); e.model.group.position.copy(e.pos); e.updateHits(); }
    u.slashes = 0;
    u.frame(null, 0); u.secs(0.8);
    return { hit: u.dealt(e).filter((x) => x.src === 'melee').length, slashes: u.slashes, range: +s.range.toFixed(2) };
  };
  R.reachBase = reach(null); R.reach = reach('x_reach');
  // 踏み潰し: cast 3 m up in the air, a foe where you come down; then a jump on the spot
  const crush = (key) => {
    u.aug(key, ULT); u.slot(ULT); u.put(u.open); u.aug(key, ULT);
    const e = u.foe('skeleton_normal', 2, 0, u.open);
    P.pos.y += 3; P.grounded = false; u.frame(['KeyQ']);
    for (let i = 0; i < 120 && !P.grounded; i++) u.frame();
    u.secs(0.6);
    const h = u.dealt(e).filter((d) => d.src === 'skill' && d.ult);
    const n0 = h.length;
    u.frame(['Space']); u.secs(1.2);
    return { n: n0, per: h[0] ? +(h[0].amt / 3 / A.ultPower(P.skills[0])).toFixed(1) : null, jump: u.dealt(e).filter((d) => d.src === 'skill' && d.ult).length - n0 };
  };
  R.crushBase = crush(null); R.crush = crush('x_crush');
  // 地走り: a heavy blow, a foe 9 m ahead (out of the blow's reach)
  const rift = (key) => {
    u.aug(key, ULT); u.slot(ULT); u.put(u.open); u.aug(key, ULT);
    W.setMelee(); u.secs(1.2);
    u.frame(['KeyQ']); u.secs(1.6);
    const e = u.foe('skeleton_normal', 9, 0.6, u.open);
    u.cracks = 0;
    u.frame(null, 2); u.secs(1.5);
    const h = u.dealt(e).filter((d) => d.src === 'melee');
    const s = W.meleeStats(P.melee);
    return { hit: h.length, amt: h[0] ? +h[0].amt.toFixed(1) : null, heavy: +(s.dmg * s.heavy[0]).toFixed(1), cracks: u.cracks };
  };
  R.riftBase = rift(null); R.rift = rift('x_rift');
  W.switchTo(0); u.aug(null, ULT); u.put(u.open);
  return JSON.stringify(R);
}

// ---- 断罪 ----
function execution() {
  const u = window.__uc, GM = G.game, P = G.player, W = G.weapons, A = G.abilities, C = G.combat, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const R = {}, ULT = 'ult_execution';
  const blades = (e, t0) => u.dealt(e).filter((d) => d.fixed && d.ult && d.src === 'skill').map((d) => +(d.t - t0).toFixed(2));
  // 即決: when the blades come down, and the yank of the motion
  const when = (key) => { const r = u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 8, 0, sp)]), t0 = u.castT; const inf = G.CastAnim.info('ult_execution'); u.secs(2.6); return { at: blades(r.foes[0], t0), yank: inf ? +inf.hit.toFixed(2) : null, motion: u.motions.has('ult_execution') }; };
  R.whenBase = when(null); R.when = when('x_quick');
  // 見せしめ: a weak foe (felled by it) and a strong one 3 m from him
  const fear = (key) => {
    const r = u.cast(ULT, key, (sp) => { const a = u.foe('skeleton_normal', 8, 0, sp), b = u.foe('skeleton_normal', 8, 3, sp); a.maxHp = 1000; a.hp = 100; return [a, b]; });
    u.secs(2.4);
    return { felled: !r.foes[0].alive, stun: +((r.foes[1].st.stun || 0)).toFixed(2) };
  };
  R.fearBase = fear(null); R.fear = fear('x_fear');
  // 罪の重さ: a blow of yours on a marked foe before the blades; what the blades take off him
  const sin = (key) => {
    const r = u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 8, 0, sp)]); u.frames(2);
    const e = r.foes[0], d = C.damageEnemy(e, 4000, { src: 'bullet', critBonus: -10 });
    u.secs(1.5); const h0 = e.hp; u.secs(0.8);
    return { dealt: Math.round(d), took: Math.round(h0 - e.hp) };
  };
  R.sinBase = sin(null); R.sin = sin('x_sin');
  // 二度目の裁き
  const again = (key) => { const r = u.cast(ULT, key, (sp) => [u.foe('skeleton_normal', 8, 0, sp)]), t0 = u.castT; u.secs(5.6); return { at: blades(r.foes[0], t0), motion: u.motions.has('ult_execution_again') }; };
  R.againBase = again(null); R.again = again('x_again');
  u.aug(null, ULT); u.put(u.open);
  return JSON.stringify(R);
}

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0;
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  const near = (a, b, k) => a !== null && a !== undefined && b !== null && b !== undefined && Math.abs(a - b) <= k;
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(400);
    await p.running();
    // the table: 24, their rarities
    const UL = ['ult_armory', 'ult_timestop', 'ult_legion', 'ult_titan', 'ult_execution'];
    const T = JSON.parse(await p.eval(`JSON.stringify(${JSON.stringify(UL)}.map((s) => G.SKILL_AUGS.filter((b) => b.skill === s && /^sk_[a-z_]+_x_/.test(b.id) && ${JSON.stringify(['x_cool', 'x_ap', 'x_swap', 'x_boom', 'x_storm', 'x_walk', 'x_after', 'x_shatter', 'x_catch', 'x_echo', 'x_poison', 'x_bow', 'x_shield', 'x_cmd', 'x_rise', 'x_step', 'x_throw', 'x_reach', 'x_crush', 'x_rift', 'x_quick', 'x_fear', 'x_sin', 'x_again'])}.includes(b.id.slice(4 + s.length))).map((b) => b.id.slice(4 + s.length) + ':' + b.rarity + ':' + b.max)))`));
    console.log('     table: ' + JSON.stringify(T));
    const want = [
      ['x_cool:uncommon:1', 'x_ap:rare:1', 'x_swap:rare:1', 'x_boom:epic:1', 'x_storm:epic:1'],
      ['x_walk:uncommon:1', 'x_after:uncommon:1', 'x_shatter:rare:1', 'x_catch:rare:1', 'x_echo:legendary:1'],
      ['x_poison:uncommon:1', 'x_bow:epic:1', 'x_shield:rare:1', 'x_cmd:rare:1', 'x_rise:legendary:1'],
      ['x_step:rare:1', 'x_throw:rare:1', 'x_reach:rare:1', 'x_crush:epic:1', 'x_rift:legendary:1'],
      ['x_quick:uncommon:1', 'x_fear:rare:1', 'x_sin:rare:1', 'x_again:legendary:1']];
    const NM = ['フルバースト', '時止め', '亡者の軍勢', '巨人化', '断罪'];
    for (let i = 0; i < 5; i++) for (const w of want[i]) ok(T[i].includes(w), `the table has ${NM[i]} ${w}`);
    await p.eval("(() => { G.Run.field = () => 'dusk'; G.game.seed = 4242; G.game.area = 1; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(2, 'combat'); })(); 1");
    await p.until("G.world && G.world.field === 'dusk' && G.game.state === 'playing' && !G.game.transitioning", 40000).catch(() => {});
    await sleep(1500);
    const S = JSON.parse(await p.eval('(' + prep.toString() + ')()'));
    if (S.err) { ok(false, S.err); throw new Error(S.err); }

    const Ar = JSON.parse(await p.eval('(' + armory.toString() + ')()'));
    console.log('     armory: ' + JSON.stringify(Ar));
    ok(near(Ar.base.rec, Ar.base0.rec, 1e-6) && near(Ar.base.sp, Ar.base0.sp, 1e-6) && Ar.base.pierce === Ar.base0.pierce, `フルバースト bare: recoil ${Ar.base.rec}, spread ${Ar.base.sp}, pierce ${Ar.base.pierce} as without it`);
    ok(near(Ar.cool.rec, Ar.base0.rec * 0.5, 1e-4) && near(Ar.cool.sp, Ar.base0.sp * 0.5, 1e-4) && near(Ar.cool.ads, Ar.base0.ads * 0.5, 1e-4), `冷えた銃身: recoil ${Ar.cool.rec} (was ${Ar.base0.rec}), spread ${Ar.cool.sp} (was ${Ar.base0.sp})`);
    ok(Ar.ap.pierce === Ar.base0.pierce + 1 && Ar.lineBase[0] > 0 && Ar.lineBase[1] === 0 && Ar.line[0] > 0 && Ar.line[1] > 0, `鋼芯弾: pierce ${Ar.ap.pierce}; a line of two hit ${JSON.stringify(Ar.line)} (bare ${JSON.stringify(Ar.lineBase)})`);
    ok(Ar.swapBase.m1 === 1 && near(Ar.swapBase.sw, 0.35, 1e-3) && Ar.swap.m1 === Ar.swap.max && near(Ar.swap.sw, 0.175, 1e-3), `持ち替え無用: the other gun ${Ar.swap.m1}/${Ar.swap.max}, up in ${Ar.swap.sw} s (bare ${Ar.swapBase.m1}, ${Ar.swapBase.sw} s)`);
    ok(Ar.boomBase.n === 0 && Ar.boom.n === 2 && near(Ar.boom.r, 2.5, 1e-6) && near(Ar.boom.k, 0.5, 0.02), `爆ぜる弾: ${Ar.boom.n} bursts in ten shots, ${Ar.boom.r} m, x${Ar.boom.k} of a round (bare ${Ar.boomBase.n})`);
    ok(Ar.storm.dead && near(Ar.storm.add, 0.5, 0.02) && near(Ar.stormBase.add, 0, 0.02), `尽きぬ弾雨: a kill +${Ar.storm.add} s (bare +${Ar.stormBase.add})`);

    const Ts = JSON.parse(await p.eval('(' + timestop.toString() + ')()'));
    console.log('     timestop: ' + JSON.stringify(Ts));
    ok(near(Ts.walkBase, 0, 1e-3) && near(Ts.walk, 0.3, 1e-3), `自由な歩み: speed +${Ts.walk} (bare +${Ts.walkBase})`);
    ok(Ts.afterBase.after.t === 0 && Ts.after.before.t === 0 && near(Ts.after.after.k, 0.5, 0.02) && Ts.after.after.t > 1.6 && Ts.after.after.t <= 2.01 && !Ts.after.on, `余波: -50% for 2 s as time moves (${JSON.stringify(Ts.after.after)}; bare ${Ts.afterBase.after.t})`);
    ok(!Ts.shatBase.stopped && Ts.shat.stopped && !Ts.shat.later, `砕ける時: a blow while stopped a crit (${Ts.shat.stopped}), not after (${Ts.shat.later}); bare ${Ts.shatBase.stopped}`);
    ok(Ts.catchBase.hits === 1 && Ts.catch.gone && Ts.catch.hits === 0, `止まった弾: the rock walked into is gone, no hit (bare: hit ${Ts.catchBase.hits})`);
    ok(Ts.echoBase.again === 0 && Ts.echo.dealt > 0 && near(Ts.echo.again, Ts.echo.dealt * 0.3, 2), `溜まる傷: ${Ts.echo.again} again of ${Ts.echo.dealt} (bare ${Ts.echoBase.again})`);

    const Lg = JSON.parse(await p.eval('(' + legion.toString() + ')()'));
    console.log('     legion: ' + JSON.stringify(Lg));
    ok(Lg.kindsBase.n === 6 && Lg.kindsBase.bow === 0 && Lg.kindsBase.shield === 0, `亡者の軍勢 bare: ${Lg.kindsBase.n} skeletons, no bow, no shield`);
    ok(Lg.poisonBase.hit > 0 && Lg.poisonBase.poison === 0 && Lg.poison.hit > 0 && Lg.poison.poison > 0, `骨の毒: poison ${Lg.poison.poison} after ${Lg.poison.hit} blows (bare ${Lg.poisonBase.poison})`);
    ok(Lg.bow0.bow === 3 && Lg.bowBase.arrows === 0 && Lg.bow.arrows > 0 && Lg.bow.hit > 0, `弓兵: ${Lg.bow0.bow} of ${Lg.bow0.n} bowmen, ${Lg.bow.arrows} arrows, ${Lg.bow.hit} hits (bare arrows ${Lg.bowBase.arrows})`);
    ok(Lg.shield0.shield === 6 && Lg.tauntBase.player && !Lg.taunt.player && Lg.taunt.ally, `盾持ち: ${Lg.shield0.shield} shields, the foe goes for them (bare: for you ${Lg.tauntBase.player})`);
    ok(Lg.cmdBase.near > 0 && Lg.cmd.far > 0 && Lg.cmd.near === 0 && near(Lg.cmd.amt, Lg.cmdBase.nearAmt * 1.3, 0.05), `将の号令: ${Lg.cmd.far} blows on the one you shoot, ${Lg.cmd.near} on the near one, ${Lg.cmd.amt} each (x1.3 of ${Lg.cmdBase.nearAmt}); bare near ${Lg.cmdBase.near}, far ${Lg.cmdBase.far}`);
    ok(Lg.riseBase.n1 === Lg.riseBase.n0 && Lg.rise.n1 === Lg.rise.n0 + 1 && near(Lg.rise.t, 24, 0.3), `死者の列: one more (${Lg.rise.n0} -> ${Lg.rise.n1}), ${Lg.rise.t} s left (bare ${Lg.riseBase.n0} -> ${Lg.riseBase.n1})`);

    const Tt = JSON.parse(await p.eval('(' + titan.toString() + ')()'));
    console.log('     titan: ' + JSON.stringify(Tt));
    ok(near(Tt.stepBase.ms, 0, 1e-3) && near(Tt.step.ms, 0.2, 1e-3) && Tt.stepBase.v < 1 && Tt.step.v > 5, `巨人の一歩: speed +${Tt.step.ms}, a foe walked into thrown at ${Tt.step.v} m/s (bare ${Tt.stepBase.v})`);
    ok(Tt.throwFar > 3 && Tt.throwBase.far < 1 && Tt.throwBase.b === 0 && Tt.throw.b === 1 && near(Tt.throw.amt, 50, 0.01), `投げ飛ばし: thrown ${Tt.throwFar} m (bare ${Tt.throwBase.far}; ${Tt.throw.far} m into the one behind), the one behind took ${Tt.throw.amt} of 100`);
    ok(Tt.reachBase.hit === 0 && Tt.reach.hit === 1 && Tt.reach.slashes > 0 && Tt.reachBase.slashes === 0, `巨人の腕: a foe at 1.25x the reach (${Tt.reach.range} m) hit, its sweep drawn (bare: hit ${Tt.reachBase.hit})`);
    ok(Tt.crushBase.n === 0 && Tt.crush.n === 1 && near(Tt.crush.per, 40, 3) && Tt.crush.jump === 0, `踏み潰し: come down 3 m, ${Tt.crush.per} a metre; a jump on the spot nothing (bare ${Tt.crushBase.n})`);
    ok(Tt.riftBase.hit === 0 && Tt.rift.hit === 1 && near(Tt.rift.amt, Tt.rift.heavy, 0.5) && Tt.rift.cracks >= 8 && Tt.riftBase.cracks === 0, `地走り: the foe 9 m off hit for ${Tt.rift.amt} (the heavy blow ${Tt.rift.heavy}), ${Tt.rift.cracks} cracks (bare: hit ${Tt.riftBase.hit})`);

    const Ex = JSON.parse(await p.eval('(' + execution.toString() + ')()'));
    console.log('     execution: ' + JSON.stringify(Ex));
    ok(Ex.whenBase.at.length === 1 && near(Ex.whenBase.at[0], 2, 0.1) && near(Ex.whenBase.yank, 2, 0.01) && Ex.when.at.length === 1 && near(Ex.when.at[0], 1, 0.1) && near(Ex.when.yank, 1, 0.01) && Ex.when.motion, `即決: the blades at ${Ex.when.at} s, the yank at ${Ex.when.yank} s (bare ${Ex.whenBase.at} / ${Ex.whenBase.yank})`);
    ok(Ex.fearBase.felled && Ex.fearBase.stun === 0 && Ex.fear.felled && Ex.fear.stun > 1.5, `見せしめ: the one 3 m from the felled foe stunned ${Ex.fear.stun} s (bare ${Ex.fearBase.stun})`);
    ok(Ex.sin.dealt > 0 && near(Ex.sin.took - Ex.sinBase.took, Ex.sin.dealt * 0.3, 3), `罪の重さ: the blades took ${Ex.sin.took} (bare ${Ex.sinBase.took}): +${Ex.sin.took - Ex.sinBase.took} for ${Ex.sin.dealt} dealt`);
    ok(Ex.againBase.at.length === 1 && Ex.again.at.length === 2 && near(Ex.again.at[1] - Ex.again.at[0], 3, 0.1) && Ex.again.motion, `二度目の裁き: the blades at ${Ex.again.at} s, its motion (bare ${Ex.againBase.at})`);
    const errs = p.errs || [];
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? `\nAUGNEW C TEST FAILED (${fails})` : '\nAUGNEW C TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
