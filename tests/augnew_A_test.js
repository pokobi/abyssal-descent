'use strict';
// The new upgrades of the first three ultimates (skillaug.js UQ2, ultimates.js): each one taken alone does what it says, and the bare
// ultimate does not do it.
//   支援砲撃: 即応射撃 (the shells from 1 s after it lands), 大型榴弾 (a blast half as wide again), 制圧 (-60% for 2 s), 焼夷砲弾 (a fire where
//     each lands), 弾着観測 (a mark on a foe hit), 移動弾幕 (the ring goes on the way it was thrown), 止めの一発 (one shell over the whole
//     ring at the end, three shells' damage), 無線手 (each foe it kills: the cooldown -2 s)
//   突破: 轢き潰し (a big foe met stunned 1.5 s too), 駆け込みリロード (the magazine full), 余勢 (faster after the blow), 火の跡 (fires along the
//     run), 勢いのまま (the blow +15% a foe met), 突き上げ (the foes thrown up and marked), 二段叩き (a second blow, 1.5 times as wide, its
//     own motion), 止まらない (a foe killed: the run 1 s longer)
//   標的指定: 追加の標的 (+4), 足封じ (-50% for 1.5 s), 弾の回収 (10% of the magazine back), 弱点露出 (crit damage +40%), 狩りの時間 (the
//     marks 1 s longer a kill), 徹甲指定 (the front armour no use), 一射一殺 (the first blow on each x2.5), 連鎖指定 (a kill passes the mark on)
//   node tests/augnew_A_test.js            (COOP_PORT: the port)
const path = require('path');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9870;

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
  // open: 30 m of level floor ahead, nothing in the way for 34 m, the sky above
  // (of those the one with the most room at its sides: a run of 突破 goes round in a circle of 5 m to the left, the flare may roll 3 m off
  // the line - with a wall there the run ended at 1.7 s, and the ring had nowhere to go: one run in three)
  const side = (c, yaw) => {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), lx = -Math.cos(yaw), lz = Math.sin(yaw); let n = 0;
    const at = (f, l) => { const x = c.x + fx * f + lx * l, z = c.z + fz * f + lz * l, g = w.groundAt(V(x, c.y + 0.3, z), 0.35, 0.8); if (Math.abs(g - c.y) < 0.3 && w.boxFree(x - 0.6, c.y + 0.35, z - 0.6, x + 0.6, c.y + 2.2, z + 0.6)) n++; };
    for (let f = -6; f <= 7; f++) for (let l = 1; l <= 11; l++) at(f, l);
    for (let f = 8; f <= 30; f++) for (let l = -3; l <= 3; l++) at(f, l);
    return n / (14 * 11 + 23 * 7);
  };
  let open = null, room = -1;
  for (let tries = 0; tries < 2000 && room < 0.995; tries++) {
    const c = w.randomOpenCell({ next: Math.random }, () => true); if (!c) continue;
    if (w.raycast(V(c.x, c.y + 1.2, c.z), V(0, 1, 0), 40)) continue;
    for (let a = 0; a < 8 && room < 0.995; a++) {
      const yaw = a * Math.PI / 4, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      if (!w.raycast(V(c.x, c.y + 1.0, c.z), V(fx, 0, fz), 34) && !w.raycast(V(c.x, c.y + 0.4, c.z), V(fx, 0, fz), 34) && flat(c, fx, fz, -1, 30)) { const r = side(c, yaw); if (r > room) { room = r; open = { x: c.x, y: c.y, z: c.z, yaw }; } }
    }
  }
  if (!open) return JSON.stringify({ err: 'no open place for the tries' });
  let holds = { keys: {}, mouse: [false, false, false, false, false] };
  const u = window.__ua = { open, dt, proj: [], blasts: [], smoke: [], quakes: [], slams: [], fires: 0, ultRed: [], motions: new Set() };
  const sp0 = C.spawnProjectile; C.spawnProjectile = function (o) { const r = sp0.apply(this, arguments); if (o && o.kind === 'flare') u.proj.push({ t: GM.time }); return r; };
  const ex0 = C.explode; C.explode = function (pos, r, dmg, info) { if (info && info.selfHit) u.blasts.push({ t: GM.time, x: pos.x, z: pos.z, r, dmg }); return ex0.apply(this, arguments); };
  const sm0 = G.vfx.flareSmoke; G.vfx.flareSmoke = function (pos, dur, wind, room, ring, creep) { u.smoke.push({ t: GM.time, p: pos.clone(), ring, creep: creep || null }); return sm0.apply(this, arguments); };
  const qk0 = G.vfx.quake; G.vfx.quake = function (c, r) { u.quakes.push({ t: GM.time, r }); return qk0.apply(this, arguments); };
  const de0 = C.damageEnemy; C.damageEnemy = function (e, amt, info) { if (info && info.ult && info.knock === 14 && !info.selfHit) u.slams.push({ t: GM.time, amt }); return de0.apply(this, arguments); };
  const ur0 = C.ultReduce; C.ultReduce = function (s) { u.ultRed.push(s); return ur0.apply(this, arguments); };
  u.frame = (press, mb) => {
    I.keys = Object.assign({}, holds.keys); I.mouse = holds.mouse.slice();
    for (const c of press || []) { I.keys[c] = true; I.pressed[c] = true; }
    if (mb !== undefined) { I.mouse[mb] = true; I.mpressed[mb] = true; }
    GM.step(dt, 1);
    u.fires = Math.max(u.fires, C.zones.filter((z) => z.kind === 'fire' && !z.enemy).length);
    const c = G.CastAnim && G.CastAnim.current(); if (c) u.motions.add(c.id);
  };
  u.frames = (n) => { for (let i = 0; i < n; i++) u.frame(); };
  u.secs = (s) => u.frames(Math.round(s / dt));
  u.hold = (mb, on) => { holds.mouse[mb] = on; };
  u.aug = (key, ult) => {
    for (const k of [...P.buffs.keys()]) { const b = G.BUFF_BY_ID[k]; if (b && b.skill) P.buffs.delete(k); }
    if (key) { const id = `sk_${ult}_${key}`; if (!G.BUFF_BY_ID[id]) throw new Error('no upgrade ' + id); P.buffs.set(id, 1); }
    P.recalc(); P._skm = null;
  };
  u.put = (sp) => {
    holds = { keys: {}, mouse: [false, false, false, false, false] }; I.keys = {}; I.mouse = [false, false, false, false, false];
    GM.state = 'playing'; if (A.clearUltAuras) A.clearUltAuras(); C.clear();
    for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0;
    if (P.temps && P.temps.clear) P.temps.clear(); P.recalc(); P._skm = null;
    if (P.sliding) P.endSlide(); P.pileState = null; P.mantle = null; P.dragT = 0;
    if (P.grapple.state !== 'none') P.detachGrapple(false);
    P.pos.set(sp.x, sp.y + 0.01, sp.z); P.vel.set(0, 0, 0); P.yaw = sp.yaw; P.pitch = 0; P.grounded = true; P.crouching = false; P.sprinting = false; P.sprintToggle = false;
    P.meleeMode = false; W.equip(true); W.switchT = 0; W.adsT = 0; W.anim.throwT = 0;
    const g = P.weapon; if (g) { g.reloading = false; g.reloadT = 0; g.mag = Math.max(1, W.stats(g).mag - 4); g.magAcc = 0; }
    u.blasts.length = 0; u.smoke.length = 0; u.proj.length = 0; u.quakes.length = 0; u.slams.length = 0; u.fires = 0; u.ultRed.length = 0; u.motions.clear();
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
  return JSON.stringify({ open: !!open, room: +room.toFixed(3) });
}

// ---- 支援砲撃 ----
function barrage() {
  const u = window.__ua, GM = G.game, P = G.player, C = G.combat, A = G.abilities;
  const R = {};
  // a throw with key taken (null: bare); setup(c) puts foes where it lies; the shells for secs after it lands
  const volley = (key, setup, secs) => {
    u.aug(key, 'ult_barrage'); const s = u.slot('ult_barrage');
    u.put(u.open); P.pitch = -0.15; u.aug(key, 'ult_barrage');
    u.frame(['KeyQ']); u.secs(1.2); u.frame(null, 0); u.secs(0.3);
    for (let i = 0; i < 400 && !u.smoke.length; i++) u.frame();
    const sm = u.smoke[0]; if (!sm) return { err: 'no smoke' };
    const c = sm.p, foes = setup ? setup(c) : [];
    const t0 = sm.t; u.blasts.length = 0;
    const cd0 = s.cd;
    u.secs(secs || 10);
    const bl = u.blasts.map((b) => ({ t: +(b.t - t0).toFixed(2), r: +b.r.toFixed(2), dmg: Math.round(b.dmg), x: b.x - c.x, z: b.z - c.z }));
    return { c, foes, sm, bl, fires: u.fires, s, cd0, red: u.ultRed.slice() };
  };
  const dummy = (c) => [u.foe('skeleton_normal', 0, 0, { x: c.x, y: c.y, z: c.z, yaw: 0 })];
  const slowOf = (e) => { const t = e.st.shellSlow || 0, m1 = C.speedMul(e), s0 = e.st.shellSlow; e.st.shellSlow = 0; const m0 = C.speedMul(e); e.st.shellSlow = s0; return { t: +t.toFixed(2), k: m0 > 0 ? +(m1 / m0).toFixed(2) : null }; };
  // bare
  let v = volley(null, dummy);
  if (v.err) return JSON.stringify({ err: v.err });
  R.base = { n: v.bl.length, first: v.bl[0] ? v.bl[0].t : null, r: v.bl[0] ? v.bl[0].r : null, dmg: v.bl[0] ? v.bl[0].dmg : null, fires: v.fires, mark: v.foes[0].st.mark > 0, creep: v.sm.creep, big: v.bl.filter((b) => b.r > 6).length };
  // 即応射撃
  v = volley('x_quick', dummy); R.quick = { first: v.bl[0] ? v.bl[0].t : null, n: v.bl.length };
  // 大型榴弾
  v = volley('x_frag', dummy); R.frag = { r: v.bl[0] ? v.bl[0].r : null };
  // 制圧: a foe in a blast, read right after the shells begin (the base slow then too)
  const slowRead = (key) => {
    u.aug(key, 'ult_barrage'); const s = u.slot('ult_barrage');
    u.put(u.open); P.pitch = -0.15; u.aug(key, 'ult_barrage');
    u.frame(['KeyQ']); u.secs(1.2); u.frame(null, 0); u.secs(0.3);
    for (let i = 0; i < 400 && !u.smoke.length; i++) u.frame();
    const c = u.smoke[0].p, e = dummy(c)[0];
    let best = { t: 0, k: 1 };
    for (let i = 0; i < 360; i++) { u.frame(); const o = slowOf(e); if (o.t > best.t) best = o; }
    return best;
  };
  R.slowBase = slowRead(null);
  R.pin = slowRead('x_pin');
  // 焼夷砲弾
  v = volley('x_fire', dummy); R.fire = { fires: v.fires };
  // 弾着観測
  v = volley('oh_mark', dummy); R.mark = { mark: v.foes[0].st.mark > 0 || v.foes[0].st.markMul === 1.6 };
  // 移動弾幕: the ring goes after a foe who stands 8 m off: the late shells nearer to him than the early ones
  // (the ring made 1 m wide for this one volley: where in a ring of 8 m a shell lands is chance, and the few early and the few late ones
  // told the way the ring goes only four runs in five)
  { const bd = A.makeSlot('ult_barrage').def, r8 = bd.p.r; bd.p.r = 1; v = volley('x_creep', (c) => { const g = G.world.floorBelow; for (let a = 0; a < 16; a++) { const x = c.x + Math.cos(a * 0.3927) * 8, z = c.z + Math.sin(a * 0.3927) * 8, f = g.call(G.world, x, c.y + 2, z); if (Math.abs(f - c.y) < 1) return [u.foe('skeleton_normal', 0, 0, { x, y: c.y, z, yaw: 0 })]; } return dummy(c); }, 10); bd.p.r = r8; }
  { const cr = v.sm.creep, far = v.foes[0].pos, pr = (b) => -Math.hypot(v.sm.p.x + b.x - far.x, v.sm.p.z + b.z - far.z), early = v.bl.filter((b) => b.t < 3.5), late = v.bl.filter((b) => b.t > 6.5);
    const avg = (a) => a.length ? a.reduce((s, b) => s + pr(b), 0) / a.length : null;
    R.creep = { creep: cr, early: avg(early) === null ? null : +avg(early).toFixed(2), late: avg(late) === null ? null : +avg(late).toFixed(2), n: v.bl.length }; }
  // 止めの一発
  v = volley('x_final', dummy, 11);
  { const big = v.bl.filter((b) => b.r > 7); R.final = { big: big.length, r: big[0] ? big[0].r : null, dmg: big[0] ? big[0].dmg : null, t: big[0] ? big[0].t : null, last: v.bl.filter((b) => b.r < 7).map((b) => b.t).pop() || null, shell: v.bl[0] ? v.bl[0].dmg : null }; }
  // 無線手: three weak foes in the ring, killed by the shells
  const weak = (c) => [0, 1, 2].map((i) => { const e = u.foe('skeleton_normal', 0, i - 1, { x: c.x, y: c.y, z: c.z, yaw: 0 }); e.maxHp = e.hp = 30; return e; });
  v = volley('x_radio', weak); R.radio = { dead: v.foes.filter((e) => !e.alive).length, red: v.red };
  v = volley(null, weak); R.radioBase = { dead: v.foes.filter((e) => !e.alive).length, red: v.red };
  u.aug(null); u.put(u.open);
  return JSON.stringify(R);
}

// ---- 突破 ----
function breach() {
  const u = window.__ua, GM = G.game, P = G.player, W = G.weapons, A = G.abilities, C = G.combat;
  const R = {};
  const run = (key, setup) => { u.aug(key, 'ult_breach'); const s = u.slot('ult_breach'); u.put(u.open); u.aug(key, 'ult_breach'); const foes = setup ? setup(u.open) : {}; return { s, foes }; };
  const foeOut = (foes) => { const o = {}; for (const k in foes) o[k] = { dmg: Math.round(1e6 - foes[k].hp), stun: +((foes[k].st && foes[k].st.stun) || 0).toFixed(2), alive: foes[k].alive }; return o; };
  const two = (sp) => ({ small: u.foe('skeleton_normal', 3.5, 0.3, sp), big: u.foe('brute_normal', 6, -0.2, sp) });
  // 轢き潰し: read the stuns right after each is met
  const stuns = (key) => {
    const r = run(key, two); u.frame(['KeyQ']);
    let sm = 0, bg = 0;
    for (let i = 0; i < 70; i++) { u.frame(); sm = Math.max(sm, r.foes.small.st.stun || 0); bg = Math.max(bg, r.foes.big.st.stun || 0); }
    u.frame([], 0); u.secs(1.6);
    return { small: +sm.toFixed(2), big: +bg.toFixed(2) };
  };
  R.runBase = stuns(null); R.run = stuns('x_run');
  // 駆け込みリロード
  const ammo = (key) => { run(key); const g = P.weapon, m0 = g.mag; u.frame(['KeyQ']); u.frames(3); const m1 = g.mag; u.frame([], 0); u.secs(1.6); return { m0, m1, max: W.stats(g).mag }; };
  R.ammoBase = ammo(null); R.ammo = ammo('oc_ammo');
  // 余勢: after the blow's motion, faster for 3 s
  const after = (key) => {
    run(key); const ms0 = P.stats.moveSpeed || 0;
    u.frame(['KeyQ']); u.secs(0.6); u.frame([], 0); u.secs(1.5);
    const a = { temp: P.temps.has('ult_breach_after'), ms: +((P.stats.moveSpeed || 0) - ms0).toFixed(3), on: A.breaching() };
    u.secs(3.2);
    a.gone = !P.temps.has('ult_breach_after');
    return a;
  };
  R.afterBase = after(null); R.after = after('x_after');
  // 火の跡
  const trail = (key) => { run(key); u.frame(['KeyQ']); u.secs(1.5); const n = u.fires; u.frame([], 0); u.secs(1.6); return { fires: n }; };
  R.trailBase = trail(null); R.trail = trail('x_trail');
  // 勢いのまま: the blow's damage with three met on the way
  const three = (sp) => ({ a: u.foe('skeleton_normal', 3, 0.2, sp), b: u.foe('skeleton_normal', 5, -0.2, sp), c: u.foe('skeleton_normal', 7, 0.2, sp) });
  const mom = (key) => { run(key, three); u.frame(['KeyQ']); u.secs(0.9); u.frame([], 0); u.secs(1.6); return { slam: u.slams.length ? Math.round(u.slams[0].amt) : null, n: u.slams.length }; };
  R.momBase = mom(null); R.mom = mom('x_mom');
  // 突き上げ: a foe left to its own body near where the blow lands - thrown up, and marked
  const launch = (key) => {
    const r = run(key, (sp) => ({ e: u.foe('skeleton_normal', 10, 2.5, sp, true) }));
    const e = r.foes.e;
    u.frame(['KeyQ']); u.secs(0.5);
    u.frame([], 0);
    let y0 = null, top = -1e9, vy = 0, mark = 0;
    for (let i = 0; i < 120; i++) { u.frame(); if (u.quakes.length && y0 === null) y0 = e.pos.y; if (y0 !== null) { top = Math.max(top, e.pos.y - y0); vy = Math.max(vy, e.vel.y); mark = Math.max(mark, e.st.mark || 0); } }
    u.secs(1);
    return { rise: y0 === null ? null : +top.toFixed(2), vy: +vy.toFixed(2), mark: +mark.toFixed(2), dmg: Math.round(1e6 - e.hp) };
  };
  R.launchBase = launch(null); R.launch = launch('x_launch');
  // 二段叩き: two blows, the second 1.5 times as wide, its own motion, held until it is over
  const twice = (key) => {
    run(key); u.frame(['KeyQ']); u.secs(0.6); u.frame([], 0);
    let heldAt2 = null;
    for (let i = 0; i < 150; i++) { u.frame(); if (u.quakes.length === 2 && heldAt2 === null) heldAt2 = A.breaching(); }
    const o = { q: u.quakes.map((q) => +q.r.toFixed(2)), gap: u.quakes.length > 1 ? +(u.quakes[1].t - u.quakes[0].t).toFixed(2) : null, motion: u.motions.has('ult_breach_twice'), heldAt2, on: A.breaching() };
    u.secs(1); return o;
  };
  R.twiceBase = twice(null); R.twice = twice('x_twice');
  // 止まらない: a weak foe on the way killed by the shoulder - the run, left to its time, a second longer
  const more = (key) => {
    const r = run(key, (sp) => { const e = u.foe('skeleton_normal', 4, 0.2, sp); e.maxHp = e.hp = 5; return { e }; });
    const t0 = GM.time;
    u.frame(['KeyQ']);
    for (let i = 0; i < Math.round(8 / u.dt) && !u.quakes.length; i++) { P.yaw += 3.0 * u.dt; u.frame(); }
    const o = { t: u.quakes.length ? +(u.quakes[0].t - t0).toFixed(2) : null, dead: !r.foes.e.alive };
    u.secs(1.6); return o;
  };
  R.moreBase = more(null); R.more = more('x_more');
  u.aug(null); u.put(u.open);
  return JSON.stringify(R);
}

// ---- 標的指定 ----
function mark() {
  const u = window.__ua, GM = G.game, P = G.player, W = G.weapons, A = G.abilities, C = G.combat;
  const R = {};
  const cast = (key, n, id) => {
    u.aug(key, 'ult_mark'); const s = u.slot('ult_mark'); u.put(u.open); u.aug(key, 'ult_mark');
    const foes = []; for (let i = 0; i < n; i++) foes.push(u.foe(id || 'skeleton_normal', 7 + i * 1.3, (i % 2 ? 1 : -1) * 0.5, u.open));
    u.frames(4); u.frame(['KeyQ']); u.secs(1.6);
    return { s, foes, marked: foes.filter((e) => e._tmarkUntil > GM.time) };
  };
  const hit = (e, info) => { P.stats.critChance = 0; const h0 = e.hp; C.damageEnemy(e, 100, Object.assign({ src: 'bullet', noBuffs: true }, info)); return +(h0 - e.hp).toFixed(2); };
  // 追加の標的
  R.moreBase = cast(null, 14).marked.length; R.more = cast('x_more', 14).marked.length;
  // 足封じ
  const slow = (key) => {
    u.aug(key, 'ult_mark'); u.slot('ult_mark'); u.put(u.open); u.aug(key, 'ult_mark');
    const e = u.foe('skeleton_normal', 8, 0, u.open); u.frames(4); u.frame(['KeyQ']);
    let best = { t: 0, k: 1 };
    for (let i = 0; i < 40; i++) { u.frame(); const t = e.st.shellSlow || 0; if (t > best.t) { const m1 = C.speedMul(e), s0 = e.st.shellSlow; e.st.shellSlow = 0; const m0 = C.speedMul(e); e.st.shellSlow = s0; best = { t: +t.toFixed(2), k: +(m1 / m0).toFixed(2) }; } }
    return best;
  };
  R.slowBase = slow(null); R.slow = slow('x_slow');
  // 弾の回収
  const ammo = (key) => {
    const r = cast(key, 3); const g = P.weapon, max = W.stats(g).mag; g.mag = 5; g.magAcc = 0;
    C.damageEnemy(r.marked[0], 1e7, { src: 'bullet', noBuffs: true }); u.frame();
    return { mag: g.mag, acc: +(g.magAcc || 0).toFixed(2), want: +(5 + max * 0.1).toFixed(2), max };
  };
  R.ammoBase = ammo(null); R.ammo = ammo('x_ammo');
  // 弱点露出 / 一射一殺: the hits on a marked foe, against a plain one after it is over
  const hits = (key) => { const r = cast(key, 2); const e = r.marked[0]; const a = [hit(e), hit(e), hit(e)]; u.secs(9); return { a, plain: hit(e), cm: P.stats.critMul }; };
  R.hitBase = hits(null); R.weak = hits('x_weak'); R.first = hits('x_first');
  // 狩りの時間: one killed, the others' marks a second longer
  const hunt = (key) => {
    const r = cast(key, 3); const [a, b] = r.marked; const t0 = b._tmarkUntil;
    C.damageEnemy(a, 1e7, { src: 'bullet', noBuffs: true }); u.frame();
    return { add: +(b._tmarkUntil - t0).toFixed(2), temp: P.temps.get('ult_mark') ? +P.temps.get('ult_mark').t.toFixed(2) : null };
  };
  R.huntBase = hunt(null); R.hunt = hunt('x_hunt');
  // 徹甲指定: a beetle facing you, marked
  const pierce = (key) => {
    const r = cast(key, 1, 'beetle_normal'); const e = r.foes[0];
    if (!e || !(e._tmarkUntil > GM.time)) return { err: 'beetle not marked' };
    e.yaw = Math.atan2(P.pos.x - e.pos.x, P.pos.z - e.pos.z); e.st.stun = 0;
    return { d: hit(e), armor: e.def.frontArmor };
  };
  R.pierceBase = pierce(null); R.pierce = pierce('x_pierce');
  // 連鎖指定: nine in sight, eight marked; one of them killed - the ninth takes it over
  const chain = (key) => {
    const r = cast(key, 9); const rest = r.foes.filter((e) => !(e._tmarkUntil > GM.time));
    const k = r.marked[0], left = k._tmarkUntil - GM.time;
    C.damageEnemy(k, 1e7, { src: 'bullet', noBuffs: true }); u.secs(0.4);
    const o = rest[0];
    return { rest: rest.length, took: !!(o && o._tmarkUntil > GM.time), left: +left.toFixed(2), its: o ? +((o._tmarkUntil || 0) - GM.time + 0.4).toFixed(2) : null, crit: o ? hit(o) : null };
  };
  R.chainBase = chain(null); R.chain = chain('x_chain');
  u.aug(null); u.put(u.open);
  return JSON.stringify(R);
}

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0;
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  const near = (a, b, k) => a !== null && b !== null && Math.abs(a - b) <= k;
  try {
    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(400);
    await p.running();
    // the table: 24, their rarities
    const T = JSON.parse(await p.eval(`JSON.stringify(['ult_barrage', 'ult_breach', 'ult_mark'].map((s) => G.SKILL_AUGS.filter((b) => b.skill === s && !['dmg', 'mastery', 'cd', 'area', 'dur', 'elT', 'elCd'].includes(b.id.slice(4 + s.length))).map((b) => b.id.slice(4 + s.length) + ':' + b.rarity + ':' + b.max)))`));
    console.log('     table: ' + JSON.stringify(T));
    const want = [
      ['x_quick:uncommon:1', 'x_frag:uncommon:1', 'x_pin:uncommon:1', 'x_fire:rare:1', 'oh_mark:epic:1', 'x_creep:epic:1', 'x_final:legendary:1', 'x_radio:epic:1'],
      ['x_run:rare:1', 'oc_ammo:uncommon:1', 'x_after:uncommon:1', 'x_trail:rare:1', 'x_mom:rare:1', 'x_launch:epic:1', 'x_twice:legendary:1', 'x_more:epic:1'],
      ['x_more:rare:2', 'x_slow:uncommon:1', 'x_ammo:uncommon:1', 'x_weak:rare:1', 'x_hunt:epic:1', 'x_pierce:rare:1', 'x_first:legendary:1', 'x_chain:legendary:1']];
    for (let i = 0; i < 3; i++) for (const w of want[i]) ok(T[i].includes(w), `the table has ${['支援砲撃', '突破', '標的指定'][i]} ${w}`);
    await p.eval("(() => { G.Run.field = () => 'dusk'; G.game.seed = 4242; G.game.area = 1; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(2, 'combat'); })(); 1");
    await p.until("G.world && G.world.field === 'dusk' && G.game.state === 'playing' && !G.game.transitioning", 40000).catch(() => {});
    await sleep(1500);
    const S = JSON.parse(await p.eval('(' + prep.toString() + ')()'));
    if (S.err) { ok(false, S.err); throw new Error(S.err); }

    const B = JSON.parse(await p.eval('(' + barrage.toString() + ')()'));
    console.log('     barrage: ' + JSON.stringify(B));
    if (B.err) { ok(false, B.err); throw new Error(B.err); }
    ok(B.base.first > 1.6 && B.base.r < 5 && B.base.fires === 0 && !B.base.mark && !B.base.creep && B.base.big === 0, `支援砲撃 bare: from ${B.base.first} s, blast ${B.base.r} m, no fire, no mark, no creep, no big shell`);
    ok(B.quick.first > 0.6 && B.quick.first < 1.6 && B.quick.n >= 10, `即応射撃: the shells from ${B.quick.first} s after it lands (${B.quick.n})`);
    ok(near(B.frag.r, B.base.r * 1.5, 0.05), `大型榴弾: a blast ${B.frag.r} m (bare ${B.base.r})`);
    ok(near(B.slowBase.k, 0.6, 0.02) && B.slowBase.t <= 1.01, `bare: a foe slowed -40% for 1 s (x${B.slowBase.k}, ${B.slowBase.t} s)`);
    ok(near(B.pin.k, 0.4, 0.02) && B.pin.t > 1.5 && B.pin.t <= 2.01, `制圧: -60% for 2 s (x${B.pin.k}, ${B.pin.t} s)`);
    ok(B.fire.fires >= 3, `焼夷砲弾: fires left where they land (${B.fire.fires} at once)`);
    ok(B.mark.mark, '弾着観測: a foe hit is marked');
    ok(B.creep.creep && B.creep.creep.v === 3 && B.creep.late - B.creep.early > 2, `移動弾幕: the ring goes on (${JSON.stringify(B.creep)})`);
    ok(B.final.big === 1 && near(B.final.dmg, B.final.shell * 3, 2) && B.final.r >= 7.9 && B.final.t > B.final.last, `止めの一発: one shell over the whole ring after the last (${JSON.stringify(B.final)})`);
    ok(B.radio.dead >= 2 && B.radio.red.length === B.radio.dead && B.radio.red.every((s) => s === 2), `無線手: -2 s for each of ${B.radio.dead} killed (${B.radio.red.join(',')})`);
    ok(B.radioBase.dead >= 1 && B.radioBase.red.length === 0, `bare: kills take nothing off (${B.radioBase.dead} killed)`);

    const R = JSON.parse(await p.eval('(' + breach.toString() + ')()'));
    console.log('     breach: ' + JSON.stringify(R));
    ok(R.runBase.big === 0 && near(R.runBase.small, 1.2, 0.05), `突破 bare: a big foe met not stunned, a small one 1.2 s (${JSON.stringify(R.runBase)})`);
    ok(near(R.run.big, 1.5, 0.05) && near(R.run.small, 1.5, 0.05), `轢き潰し: both stunned 1.5 s (${JSON.stringify(R.run)})`);
    ok(R.ammoBase.m1 < R.ammoBase.max && R.ammo.m1 === R.ammo.max, `駆け込みリロード: the magazine full (${R.ammo.m0} -> ${R.ammo.m1} of ${R.ammo.max}; bare ${R.ammoBase.m1})`);
    ok(!R.afterBase.temp && R.after.temp && near(R.after.ms, 0.25, 0.01) && !R.after.on && R.after.gone, `余勢: free after the blow, +25% speed (${JSON.stringify(R.after)})`);
    ok(R.trailBase.fires === 0 && R.trail.fires >= 5, `火の跡: fires along the run (${R.trail.fires}; bare ${R.trailBase.fires})`);
    ok(R.momBase.slam > 0 && R.mom.slam > 0 && near(R.mom.slam / R.momBase.slam, 1.45, 0.02), `勢いのまま: three met, the blow x${(R.mom.slam / R.momBase.slam).toFixed(3)}`);
    ok(R.launchBase.mark === 0 && R.launch.vy >= 8.5 && R.launch.rise > 1 && R.launch.mark > 2.5, `突き上げ: thrown up ${R.launch.rise} m and marked (bare: up ${R.launchBase.rise} m, mark ${R.launchBase.mark})`);
    ok(R.twiceBase.q.length === 1 && R.twice.q.length === 2 && near(R.twice.q[1], R.twice.q[0] * 1.5, 0.05) && R.twice.motion && R.twice.heldAt2 && !R.twice.on, `二段叩き: a second blow ${R.twice.gap} s on, ${R.twice.q.join(' -> ')} m, its motion, held until it is over`);
    ok(R.more.dead && R.moreBase.dead && near(R.more.t - R.moreBase.t, 1, 0.1), `止まらない: the run ${R.more.t} s against ${R.moreBase.t} s`);

    const M = JSON.parse(await p.eval('(' + mark.toString() + ')()'));
    console.log('     mark: ' + JSON.stringify(M));
    ok(M.moreBase === 8 && M.more === 12, `追加の標的: ${M.more} marked (bare ${M.moreBase})`);
    ok(M.slowBase.t === 0 && near(M.slow.k, 0.5, 0.02) && M.slow.t > 1.3 && M.slow.t <= 1.51, `足封じ: -50% for 1.5 s (${JSON.stringify(M.slow)})`);
    ok(M.ammoBase.mag === 5 && near(M.ammo.mag + M.ammo.acc, M.ammo.want, 0.01), `弾の回収: ${JSON.stringify(M.ammo)}`);
    const k0 = M.hitBase.a[0] / M.hitBase.plain, kw = M.weak.a[0] / M.weak.plain;
    ok(near(k0, M.hitBase.cm, 0.02) && near(kw, M.weak.cm + 0.4, 0.02), `弱点露出: the crit x${kw.toFixed(3)} (bare x${k0.toFixed(3)})`);
    ok(near(M.first.a[0] / M.first.a[1], 2.5, 0.02) && near(M.first.a[1], M.first.a[2], 0.01) && near(M.hitBase.a[0], M.hitBase.a[1], 0.01), `一射一殺: the first blow x${(M.first.a[0] / M.first.a[1]).toFixed(3)}, then as before`);
    ok(near(M.huntBase.add, 0, 0.01) && near(M.hunt.add, 1, 0.02), `狩りの時間: one killed, the others +${M.hunt.add} s (bare +${M.huntBase.add})`);
    ok(!M.pierceBase.err && !M.pierce.err && M.pierceBase.d > 0 && near(M.pierceBase.d / M.pierce.d, 1 - M.pierce.armor, 0.02), `徹甲指定: ${M.pierce.d} through the front armour (bare ${M.pierceBase.d})`);
    ok(M.chainBase.rest === 1 && !M.chainBase.took && M.chain.took && near(M.chain.its, M.chain.left, 0.25) && M.chain.crit > 100, `連鎖指定: the ninth takes it over (${JSON.stringify(M.chain)}; bare ${M.chainBase.took})`);
    const errs = p.errs || [];
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? `\nAUGNEW A TEST FAILED (${fails})` : '\nAUGNEW A TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
