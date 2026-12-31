'use strict';
// The three ultimates that took the place of the soldier's, the assault's and the sniper's (ultimates.js, castanim_ults.js, vfx.js):
//   支援砲撃 (ult_barrage): the key takes a flare in the hand; fire throws it (the sights' button underhand), the key again or a reload or
//     another weapon puts it away. The cooldown starts as it leaves the hand, and not at all when it is put away. While it is in the hand
//     the gun neither fires nor comes up to the sights. Where it lies, 2 s on, the shells come down within r of it (selfHit: 2% to you),
//     7 in 10 laid by a foe in the ring where he will be as it lands (a foe going round is met), the ground they cover ringed while the
//     flare burns; a foe in a blast slowed -40% a moment (not a guardian); a wider ring, more shells (as many to the m2)
//   突破 (ult_breach): a charge of dur s, turned after the view (not at once); a wall or a foe does not stop it. The fire button or the
//     key again ends it (the gun does not fire), as its time running out does: the fists come down and the ground is split there. The
//     small foes met are struck and stunned, a big one struck at most once a second; less damage taken while it runs
//   標的指定 (ult_mark): up to n foes in sight are marked; on a marked foe every hit is a crit, at the usual crit multiplier (nothing
//     added since 2026-11-29; a forced crit keeps its own); it ends after dur s. No foe in sight: nothing goes off and the cooldown waits
// And the tables: their place in the classes' table, epic, 110-125 s; the ones they replaced still there; co-op sends their pictures.
//   node tests/ults3_test.js            (COOP_PORT: the port)
const path = require('path'), fs = require('fs');
const { serve, launch, sleep } = require('./coop/cdp');
const ROOT = path.resolve(__dirname, '..');
const PORT = +process.env.COOP_PORT || 9897;

// ---- in the page: what every part uses (kept on window.__u3) ----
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
  // open: 24 m of level floor ahead, nothing in the way for 30 m, the sky above. wall: level floor up to a wall 7-13 m ahead
  let open = null, wall = null;
  for (let tries = 0; tries < 1500 && !(open && wall); tries++) {
    const c = w.randomOpenCell({ next: Math.random }, () => true); if (!c) continue;
    if (w.raycast(V(c.x, c.y + 1.2, c.z), V(0, 1, 0), 40)) continue;
    for (let a = 0; a < 8; a++) {
      const yaw = a * Math.PI / 4, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const h = w.raycast(V(c.x, c.y + 1.0, c.z), V(fx, 0, fz), 34), lo = w.raycast(V(c.x, c.y + 0.4, c.z), V(fx, 0, fz), 34);
      if (!open && !h && !lo && flat(c, fx, fz, -1, 24)) open = { x: c.x, y: c.y, z: c.z, yaw };
      // (the wall met square or near it, under 30 degrees off: one met glancing is slid along by design)
      else if (!wall && h && lo && h.t > 7 && h.t < 13 && Math.abs(h.t - lo.t) < 0.8 && Math.abs(fx * h.normal.x + fz * h.normal.z) > 0.87 && flat(c, fx, fz, -1, h.t - 1.4)) wall = { x: c.x, y: c.y, z: c.z, yaw, at: Math.min(h.t, lo.t) };
    }
  }
  if (!open) return JSON.stringify({ err: 'no open place for the tries' });
  let holds = { keys: {}, mouse: [false, false, false, false, false] };
  const u = window.__u3 = { open, wall, dt, shots: 0, proj: [], blasts: [], hurt: [], quakes: 0, smoke: [] };
  const sh0 = W.shoot; W.shoot = function () { u.shots++; return sh0.apply(this, arguments); };
  const sp0 = C.spawnProjectile; C.spawnProjectile = function (o) { const r = sp0.apply(this, arguments); if (o && o.kind === 'flare') u.proj.push({ t: GM.time, vel: o.vel.clone(), pj: r }); return r; };
  const ex0 = C.explode; C.explode = function (pos, r, dmg, info) { if (info && info.selfHit) u.blasts.push({ t: GM.time, x: pos.x, z: pos.z, r, dmg, d: u.track ? Math.hypot(pos.x - u.track.pos.x, pos.z - u.track.pos.z) : null }); return ex0.apply(this, arguments); };
  const scp0 = A.scaleP; A.scaleP = function (sk) { const p = scp0.apply(this, arguments); if (u.wide && sk && sk.id === 'ult_barrage') p.r *= u.wide; return p; };
  const dp0 = C.damagePlayer; C.damagePlayer = function (amt, info) { u.hurt.push({ amt, src: info && info.src }); return dp0.apply(this, arguments); };
  const qk0 = G.vfx.quake; G.vfx.quake = function () { u.quakes++; return qk0.apply(this, arguments); };
  const sm0 = G.vfx.flareSmoke; G.vfx.flareSmoke = function (pos, dur, wind, room, ring) { u.smoke.push({ t: GM.time, p: pos.clone(), ring }); return sm0.apply(this, arguments); };
  u.frame = (press, mb) => {
    I.keys = Object.assign({}, holds.keys); I.mouse = holds.mouse.slice();
    for (const c of press || []) { I.keys[c] = true; I.pressed[c] = true; }
    if (mb !== undefined) { I.mouse[mb] = true; I.mpressed[mb] = true; }
    GM.step(dt, 1);
  };
  u.frames = (n) => { for (let i = 0; i < n; i++) u.frame(); };
  u.secs = (s) => u.frames(Math.round(s / dt));
  u.hold = (mb, on) => { holds.mouse[mb] = on; };
  u.put = (sp) => {
    holds = { keys: {}, mouse: [false, false, false, false, false] }; I.keys = {}; I.mouse = [false, false, false, false, false];
    GM.state = 'playing'; if (A.clearUltAuras) A.clearUltAuras(); C.clear();
    for (const e of G.enemies.list.slice()) { e.alive = false; e.remove && e.remove(); } G.enemies.list.length = 0;
    if (P.temps && P.temps.clear) P.temps.clear(); P.recalc();
    if (P.sliding) P.endSlide(); P.pileState = null; P.mantle = null; P.dragT = 0;
    if (P.grapple.state !== 'none') P.detachGrapple(false);
    P.pos.set(sp.x, sp.y + 0.01, sp.z); P.vel.set(0, 0, 0); P.yaw = sp.yaw; P.pitch = 0; P.grounded = true; P.crouching = false; P.sprinting = false; P.sprintToggle = false;
    P.meleeMode = false; W.equip(true); W.switchT = 0; W.adsT = 0; W.anim.throwT = 0;
    const g = P.weapon; if (g) { g.reloading = false; g.reloadT = 0; g.mag = Math.max(1, W.stats(g).mag - 4); }
    u.frames(8);
  };
  u.slot = (id) => { const s = A.makeSlot(id); s.cd = 0; P.skills[0] = s; return s; };
  u.foe = (id, d, lat, sp) => {
    const f = V(-Math.sin(sp.yaw), 0, -Math.cos(sp.yaw)), sd = V(-f.z, 0, f.x);
    const e = G.enemies.spawn(G.ENEMY_BY_ID[id], 5, P.pos.clone(), { noSplit: true });
    e.maxHp = e.hp = 1e6; e.shield = e.maxShield = 0; e.update = () => {}; e.state = 'chase';
    e.pos.set(sp.x, sp.y, sp.z).addScaledVector(f, d).addScaledVector(sd, lat || 0);
    const g = w.floorBelow(e.pos.x, e.pos.y + 1, e.pos.z); if (g > -50) e.pos.y = g;
    e.model.group.position.copy(e.pos); e.updateHits(); e.hasLOS = true; e.lastHitT = GM.time;
    return e;
  };
  u.flat = (sp) => Math.hypot(P.pos.x - sp.x, P.pos.z - sp.z);
  return JSON.stringify({ open: !!open, wall: wall ? +wall.at.toFixed(2) : null });
}

// ---- 支援砲撃 ----
function barrage() {
  const u = window.__u3, GM = G.game, P = G.player, W = G.weapons, A = G.abilities, C = G.combat, CA = G.CastAnim, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const R = {};
  const s = u.slot('ult_barrage');
  // taken, lit, held: no cooldown yet; the gun neither fires nor comes up to the sights
  // (aimed a little down: it comes down within the 24 m of level floor found ahead, not over an edge)
  u.put(u.open); u.shots = 0; u.proj.length = 0; P.pitch = -0.15;
  u.frame(['KeyQ']);
  R.take = { held: A.flareHeld(), cd: s.cd, motion: CA && CA.current() ? CA.current().id : null };
  u.secs(1.2);
  R.idle = { held: A.flareHeld(), cd: s.cd, motion: CA && CA.current() ? CA.current().id : null, adsT: W.adsT };
  // thrown: a click
  u.frame(null, 0); u.secs(0.5);
  R.thrown = { flares: u.proj.length, cd: s.cd, shots: u.shots, vy: u.proj[0] ? +u.proj[0].vel.y.toFixed(2) : null };
  u.secs(1.0);
  R.after = { held: A.flareHeld(), motion: CA && CA.current() ? CA.current().id : null };
  // where it lies: the shells, by a foe put there (the guns aim at foes in the ring 4 times in 10)
  for (let i = 0; i < 300 && !u.smoke.length; i++) u.frame();
  R.landed = u.smoke.length ? +(u.smoke[0].t - u.proj[0].t).toFixed(2) : null;
  const c = u.smoke.length ? u.smoke[0].p : P.pos.clone();
  const sp = { x: c.x, y: c.y, z: c.z, yaw: 0 }, dummy = u.foe('skeleton_normal', 0, 0, sp);
  u.blasts.length = 0;
  const t0 = GM.time;
  // the ground the guns will cover, ringed on the floor round it (vfx.js areaRing: a mesh r m round where it lies, lit)
  u.secs(0.5);
  const r = s.def.p.r;
  const ringMesh = G.scene.children.some((o) => o.isMesh && o.geometry && o.geometry.boundingSphere && Math.abs(o.geometry.boundingSphere.radius - r) < 0.4
    && Math.hypot(o.geometry.boundingSphere.center.x - c.x, o.geometry.boundingSphere.center.z - c.z) < 0.6 && o.material && o.material.opacity > 0.05);
  R.ring = { arg: u.smoke[0] ? u.smoke[0].ring : null, mesh: ringMesh };
  u.secs(9.0);
  R.shells = { n: u.blasts.length, first: u.blasts.length ? +(u.blasts[0].t - t0).toFixed(2) : null, last: u.blasts.length ? +(u.blasts[u.blasts.length - 1].t - t0).toFixed(2) : null,
    far: u.blasts.length ? +Math.max(...u.blasts.map((b) => Math.hypot(b.x - c.x, b.z - c.z))).toFixed(2) : null, r, dummy: Math.round(1e6 - dummy.hp),
    near: u.blasts.filter((b) => Math.hypot(b.x - dummy.pos.x, b.z - dummy.pos.z) < 2).length };
  // a foe in a blast: slowed -40% a moment (C.speedMul, with and without it)
  const slowT = dummy.st.shellSlow || 0, m1 = C.speedMul(dummy); dummy.st.shellSlow = 0; const m0 = C.speedMul(dummy);
  R.slow = { t: +slowT.toFixed(2), k: m0 > 0 ? +(m1 / m0).toFixed(2) : null };
  // another throw, and the foe it is thrown for set up where it lands
  const volley = (setup) => {
    s.cd = 0; u.put(u.open); u.proj.length = 0; u.smoke.length = 0; P.pitch = -0.15;
    u.frame(['KeyQ']); u.secs(1.2); u.frame(null, 0); u.secs(1.5);
    for (let i = 0; i < 300 && !u.smoke.length; i++) u.frame();
    const cc = u.smoke.length ? u.smoke[0].p : P.pos.clone();
    const e = setup(cc);
    u.blasts.length = 0; u.secs(9.5);
    return { c: cc, e };
  };
  // a guardian going round in the ring at 3 m a second: the shells laid for him land where he is as they land, and he is not slowed
  const M = volley((cc) => {
    const e = u.foe('skeleton_normal', 0, 0, { x: cc.x, y: cc.y, z: cc.z, yaw: 0 }); e.boss = true;
    let a = 0;
    e.update = (dt) => { a += 0.75 * dt; e.pos.set(cc.x + Math.cos(a) * 4, cc.y, cc.z + Math.sin(a) * 4); e.model.group.position.copy(e.pos); };
    e.update(0); u.track = e;
    return e;
  });
  u.track = null;
  R.moving = { n: u.blasts.length, near: u.blasts.filter((b) => b.d !== null && b.d < 2).length, slow: +(M.e.st.shellSlow || 0).toFixed(2), hit: Math.round(1e6 - M.e.hp) };
  // a ring half as wide again: as many more shells as it has more ground (2.25 times), all within it
  u.wide = 1.5;
  const Wd = volley((cc) => u.foe('skeleton_normal', 0, 0, { x: cc.x, y: cc.y, z: cc.z, yaw: 0 }));
  u.wide = 0;
  R.wide = { n: u.blasts.length, r: r * 1.5, far: u.blasts.length ? +Math.max(...u.blasts.map((b) => Math.hypot(b.x - Wd.c.x, b.z - Wd.c.z))).toFixed(2) : null };
  // underhand: the sights' button, a lower flight; the sights do not come up
  s.cd = 0; u.put(u.open); u.proj.length = 0; P.pitch = -0.15;
  u.frame(['KeyQ']); u.secs(1.0);
  u.hold(2, true); u.frame(null, 2); let ads = 0; for (let i = 0; i < 18; i++) { u.frame(); ads = Math.max(ads, W.adsT); }
  u.hold(2, false); u.secs(0.6);
  R.under = { flares: u.proj.length, vy: u.proj[0] ? +u.proj[0].vel.y.toFixed(2) : null, ads: +ads.toFixed(3), cd: s.cd };
  // put away: the key again; a reload; another weapon - no flare, no cooldown
  const away = (how) => {
    s.cd = 0; u.put(u.open); u.proj.length = 0;
    u.frame(['KeyQ']); u.secs(0.7);
    const before = A.flareHeld();
    how(); u.secs(0.5);
    return { before, held: A.flareHeld(), cd: s.cd, flares: u.proj.length, throwT: +W.anim.throwT.toFixed(2) };
  };
  R.awayKey = away(() => u.frame(['KeyQ']));
  R.awayReload = away(() => u.frame(['KeyR']));
  R.awaySwitch = away(() => u.frame(['Digit3']));   // (the melee weapon: there is always one)
  // its blast hurts you 2% of what it deals (as a grenade's), only with selfHit
  u.put(u.open); u.hurt.length = 0;
  C.explode(P.pos.clone().add(V(0, 0.4, 0)), 4, 1000, { src: 'skill', ult: true, selfHit: true });
  const withSelf = u.hurt.filter((h) => h.src === 'explosion').reduce((a, h) => a + h.amt, 0);
  u.hurt.length = 0;
  C.explode(P.pos.clone().add(V(0, 0.4, 0)), 4, 1000, { src: 'skill', ult: true });
  const without = u.hurt.filter((h) => h.src === 'explosion').reduce((a, h) => a + h.amt, 0);
  R.self = { withSelf: +withSelf.toFixed(2), without, cap: +(1000 * G.GRENADE_SELF / ((C.ENEMY_DMG || 1) * Math.max(0.1, 1 + P.stats.enemyDmg))).toFixed(2) };
  // a shell's blast slows you too, as it does the foes (足止め: -40% for 1 s), and the screen shows it (dusted brown: pstatus.js); a
  // grenade's (no selfSlow) does not
  u.put(u.open); P.st.shellSlow = 0;
  const d0 = P.runDrag();
  C.explode(P.pos.clone().add(V(0, 0.4, 0)), 4, 1000, { src: 'skill', ult: true, selfHit: true });
  const plain = P.st.shellSlow || 0;
  C.explode(P.pos.clone().add(V(0, 0.4, 0)), 4, 1000, { src: 'skill', ult: true, selfHit: true, selfSlow: 1 });
  const t1 = P.st.shellSlow || 0, d1 = P.runDrag();
  u.secs(0.1); G.PStatus.update(0.1);
  const vig = document.getElementById('st-vig');
  const seen = { st: vig ? vig.dataset.st : null, op: vig ? +vig.style.opacity : 0, chip: G.PStatus.els.has('shellSlow') };
  u.secs(1.0); G.PStatus.update(0.1);
  R.selfSlow = { plain, t: +t1.toFixed(2), k: d0 > 0 ? +(d1 / d0).toFixed(2) : null, seen, after: { t: +(P.st.shellSlow || 0).toFixed(2), k: d0 > 0 ? +(P.runDrag() / d0).toFixed(2) : null, st: vig ? vig.dataset.st : null } };
  u.put(u.open);
  return JSON.stringify(R);
}

// ---- 突破 ----
function breach() {
  const u = window.__u3, GM = G.game, P = G.player, W = G.weapons, A = G.abilities, CA = G.CastAnim;
  const R = {};
  const hits = [];
  const bs0 = G.sfx.breach; G.sfx.breach = function (what, pos) { if (what === 'hit') hits.push({ t: GM.time, p: pos && pos.clone() }); return bs0.apply(this, arguments); };
  const run = (sp, setup) => {
    const s = u.slot('ult_breach'); u.put(sp); u.quakes = 0; u.shots = 0; hits.length = 0;
    const foes = setup ? setup(sp) : {};
    return { s, foes, a0: P.stats.armor };
  };
  const foeOut = (foes) => { const o = {}; for (const k in foes) o[k] = { dmg: Math.round(1e6 - foes[k].hp), stun: +((foes[k].st && foes[k].st.stun) || 0).toFixed(2) }; return o; };
  const motion = () => (CA && CA.current() ? CA.current().id : null);
  try {
    // ended by the fire button after a second: the gun does not fire, the fists come down, the ground split there (a moment on)
    let r = run(u.open);
    u.frame(['KeyQ']); u.secs(0.35);
    const mid = { temp: P.temps.has('ult_breach'), armor: +(P.stats.armor - r.a0).toFixed(3), hands: P.handsBlocked(), motion: motion() };
    u.hold(0, true); u.secs(0.5); u.hold(0, false);   // (the button held: the charge goes on, nothing fires)
    const held = { quakes: u.quakes, on: A.breaching() };
    u.frame([], 0);
    const at = +u.flat(u.open).toFixed(2), justAfter = { quakes: u.quakes, motion: motion(), on: A.breaching() };
    u.secs(1.5);
    R.fire = { mid, held, at, justAfter, moved: +u.flat(u.open).toFixed(2), quakes: u.quakes, shots: u.shots, cd: r.s.cd, hands: P.handsBlocked(), inside: P.pos.y > G.world.killY + 1 };
    // ended by the ultimate's key again: the same
    r = run(u.open);
    u.frame(['KeyQ']); u.secs(0.7);
    u.frame(['KeyQ']); u.secs(1.5);
    R.key = { moved: +u.flat(u.open).toFixed(2), quakes: u.quakes, cd: r.s.cd, on: A.breaching() };
    // ended by fire held down: nothing at all until the blow's motion is over (no shot, no skill, no jump, no move), and the gun not
    // until the button is let go
    r = run(u.open);
    u.frame(['KeyQ']); u.secs(0.6);
    u.hold(0, true); u.frame([], 0);
    const y0 = P.pos.y;
    let lockShots = 0, lockSkill = 0;
    const cast1 = A.cast; A.cast = function (sk) { lockSkill++; return cast1.apply(this, arguments); };
    for (let i = 0; i < Math.round(1.2 / u.dt); i++) { u.frame(i === 50 ? ['KeyQ', 'Space'] : []); }
    A.cast = cast1;
    const lk = { on: A.breaching(), hands: P.handsBlocked(), shots: u.shots, motion: motion(), quakes: u.quakes };
    u.secs(0.6);
    const after = { on: A.breaching(), shots: u.shots, motion: motion() };
    u.hold(0, false); u.frame(); u.frame([], 0); u.secs(0.2);
    R.lock = { lk, after, freed: u.shots, keyTried: lockSkill };
    // a fire button held down from before the cast (a phone's is pressed anew every frame while it is held) does not end it; let go
    // and pressed again, it does
    r = run(u.open); u.hold(0, true);
    u.frame(['KeyQ'], 0); for (let i = 0; i < 40; i++) u.frame([], 0);
    const still = A.breaching();
    u.hold(0, false); u.frame(); u.frame([], 0); u.secs(1.5);
    R.hold = { still, quakes: u.quakes, on: A.breaching() };
    // turned after the view: a quarter turn of the view, followed at no more than ~200 degrees a second
    r = run(u.open);
    u.frame(['KeyQ']); u.secs(0.4);
    const h0 = Math.atan2(P.vel.x, P.vel.z); P.yaw += Math.PI / 2;
    u.secs(0.1); const h1 = Math.atan2(P.vel.x, P.vel.z);
    u.secs(0.5); const h2 = Math.atan2(P.vel.x, P.vel.z);
    const ang = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    R.turn = { early: +ang(h1, h0).toFixed(2), late: +ang(h2, h0).toFixed(2), roll: +P.roll.toFixed(3) };
    u.frame([], 0); u.secs(1.5);   // (the blow of this one is 0.52 s after the press: over before the next is begun)
    // its time out: the whole 5 s run (the field's walls slid along), then the fists down by themselves
    r = run(u.open);
    // (the view turned round all the while: it runs in a ring about 12 m across, and stays on the floor found)
    u.frame(['KeyQ']); for (let i = 0, n = Math.round((r.s.def.p.dur + 0.3) / u.dt); i < n; i++) { P.yaw += 3.0 * u.dt; u.frame(); }
    const before = u.quakes;
    u.secs(1.5);
    R.time = { before, quakes: u.quakes, on: A.breaching(), cd: r.s.cd, inside: P.pos.y > G.world.killY + 1 };
    // a small foe on the way struck and stunned; a big one does not stop it, and is struck at most once a second
    r = run(u.open, (sp) => ({ small: u.foe('skeleton_normal', 3.5, 0.3, sp), big: u.foe('brute_normal', 9, 0, sp) }));
    u.frame(['KeyQ']); u.secs(2.4);
    const bp = r.foes.big.pos, onBig = hits.filter((h) => h.p && Math.hypot(h.p.x - bp.x, h.p.z - bp.z) < 1.5).map((h) => h.t);
    const q2 = u.quakes, gaps = onBig.slice(1).map((t, i) => +(t - onBig[i]).toFixed(2));
    u.frame([], 0); u.secs(1.5);
    R.big = Object.assign({ quakesBefore: q2, quakes: u.quakes, hits: onBig.length, gaps }, foeOut(r.foes));
    // a wall does not stop it
    if (u.wall) {
      r = run(u.wall);
      u.frame(['KeyQ']); u.secs(1.5);
      const q3 = u.quakes, on = A.breaching();
      u.frame([], 0); u.secs(1.5);
      R.wall = { quakesBefore: q3, on, quakes: u.quakes };
    }
  } finally { G.sfx.breach = bs0; }
  u.put(u.open);
  return JSON.stringify(R);
}

// ---- 標的指定 ----
function mark() {
  const u = window.__u3, GM = G.game, P = G.player, A = G.abilities, C = G.combat;
  const R = {};
  const s = u.slot('ult_mark');
  // none in sight: nothing, no cooldown
  u.put(u.open);
  u.frame(['KeyQ']); u.secs(0.3);
  R.none = { cd: s.cd };
  // 10 in sight: 8 marked, one after another
  u.put(u.open);
  const foes = [];
  for (let i = 0; i < 10; i++) foes.push(u.foe('skeleton_normal', 7 + i * 1.6, (i % 2 ? 1 : -1) * 0.5, u.open));
  u.frames(4);
  const marked = () => foes.filter((e) => e._tmarkUntil > GM.time);
  u.frame(['KeyQ']);
  const seq = []; for (let i = 0; i < 70; i++) { u.frame(); seq.push(marked().length); }
  R.marked = { n: marked().length, cd: s.cd, first: seq.findIndex((n) => n > 0), all: seq.findIndex((n) => n >= 8), steps: [...new Set(seq)].length };
  // the crit on a marked foe: every hit, at the usual crit multiplier (nothing added; a forced crit keeps its own)
  const e = marked()[0], st = P.stats;
  const hit = (info) => { st.critChance = 0; const h0 = e.hp; C.damageEnemy(e, 100, Object.assign({ src: 'bullet', noBuffs: true }, info)); return h0 - e.hp; };
  const onMark = [hit({}), hit({}), hit({})], forcedOn = hit({ forceCrit: true });
  const cm = st.critMul, noAug = !G.BUFF_BY_ID.sk_ult_mark_dmg, desc = s.def.desc || '';
  // a foe not marked, at the same time: an ordinary hit
  const other = foes.find((f) => f.alive && !(f._tmarkUntil > GM.time));
  let unmarked = null;
  if (other) { st.critChance = 0; const h0 = other.hp; C.damageEnemy(other, 100, { src: 'bullet', noBuffs: true }); unmarked = +(h0 - other.hp).toFixed(2); }
  // after it: an ordinary hit again
  u.secs(s.def.p.dur + 1.2);
  const plain = hit({}), forcedOff = hit({ forceCrit: true });
  R.crit = { onMark: onMark.map((d) => +d.toFixed(2)), plain: +plain.toFixed(2), forcedOn: +forcedOn.toFixed(2), forcedOff: +forcedOff.toFixed(2), cm, left: marked().length, unmarked, noAug, noBonusText: !/会心ダメージ/.test(desc), noCm: s.def.p.cm === undefined && !A.markMul };
  u.put(u.open);
  return JSON.stringify(R);
}

// ---- 支援砲撃 on 石柱の海 (field_pillars.js): the pillars stand 0.18 m apart, and a flare (or a grenade) coming down on the join or
// rolling over it lands on the stone (combat.js crackLand), the shells come; one thrown out over the dark, or rolled off a pillar's
// edge into it, is still lost
function pillars() {
  const u = window.__u3, GM = G.game, P = G.player, C = G.combat, w = G.world, V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const q of w.pillars) q.next = 1e9; // (nothing sinks while it is tried)
  w.sky = null; if (G.Weather && G.Weather.reset) G.Weather.reset();
  const toasts = []; const ts0 = G.ui.toastSmall; G.ui.toastSmall = function (m) { toasts.push(String(m)); return ts0.apply(this, arguments); };
  // the flare that leaves the hand set going from where the test wants it (the throw itself as ever)
  const sp1 = C.spawnProjectile; C.spawnProjectile = function (o) { if (o && o.kind === 'flare' && u.aim) { o.pos = u.aim.pos.clone(); o.vel = u.aim.vel.clone(); u.aim = null; } return sp1.apply(this, arguments); };
  const kind = (x, z) => (G.FieldGen.pillarAt(w, x, z) ? 'sink' : w.groundTop(x, z) === null ? 'dark' : 'stand');
  // joins between two pillars side by side (along x: the cells are 4 m, the join at a multiple of 4), the side by the landing first
  const joins = [];
  for (let z = 13; z < w.D - 10; z += 4) for (let x = 4; x < w.W - 4; x += 4) {
    const a = kind(x - 2, z), b = kind(x + 2, z); if (a !== 'stand' || b === 'dark') continue;
    joins.push({ x, z, ha: w.groundTop(x - 2, z), hb: b === 'stand' ? w.groundTop(x + 2, z) : (G.FieldGen.pillarAt(w, x + 2, z) || {}).top, b });
  }
  // a pillar's edge with the dark past it (along x)
  let brink = null;
  for (let z = 13; z < w.D - 10 && !brink; z += 4) for (let x = 4; x < w.W - 4 && !brink; x += 4) if (kind(x - 2, z) === 'stand' && kind(x + 2, z) === 'dark' && kind(x + 5, z) === 'dark') brink = { x, z, ha: w.groundTop(x - 2, z), hb: w.groundTop(x - 2, z) };
  const same = joins.find((j) => j.b === 'stand' && j.ha === j.hb), step = joins.find((j) => j.b === 'stand' && j.ha !== j.hb), sink = joins.find((j) => j.b === 'sink' && j.ha === j.hb);
  let dark = null;
  for (let z = 15; z < w.D - 12 && !dark; z += 4) for (let x = 6; x < w.W - 6 && !dark; x += 4) if ([[0, 0], [-2.5, 0], [2.5, 0], [0, -2.5], [0, 2.5]].every(([dx, dz]) => kind(x + dx, z + dz) === 'dark')) dark = { x, z };
  const R = { joins: joins.length, same: !!same, step: !!step, sink: !!sink, dark: !!dark };
  const throwAt = (j, pos, vel) => {
    const s = u.slot('ult_barrage'); s.cd = 0;
    u.put({ x: j.x - 2, y: j.ha, z: j.z, yaw: Math.PI / 2 });
    u.proj.length = 0; u.smoke.length = 0; u.blasts.length = 0; toasts.length = 0;
    u.aim = { pos, vel };
    u.frame(['KeyQ']); u.secs(1.0); u.frame(null, 0);
    for (let i = 0; i < 600 && !u.smoke.length && !toasts.some((t) => /発煙筒/.test(t)); i++) u.frame();
    const pj = u.proj[0] && u.proj[0].pj;
    const r = { smoke: u.smoke.length, y: u.smoke[0] ? +u.smoke[0].p.y.toFixed(2) : pj ? +pj.pos.y.toFixed(2) : null, lost: toasts.some((t) => /発煙筒は奈落/.test(t)), cd: +s.cd.toFixed(1), shells: 0 };
    if (r.smoke) { u.secs(8.5); r.shells = u.blasts.length; }
    return r;
  };
  const top = (j) => Math.max(j.ha, j.hb);
  // dropped on the join itself, and rolled over it from the pillar beside it
  if (same) { R.sameDrop = throwAt(same, V(same.x + 0.01, top(same) + 1.5, same.z), V(0.3, -1, 0.2)); R.sameRoll = throwAt(same, V(same.x - 1.2, top(same) + 0.3, same.z), V(4.5, 0, 0)); R.sameTop = top(same); }
  if (step) { R.stepDrop = throwAt(step, V(step.x, top(step) + 1.5, step.z), V(-0.3, -1, 0.1)); R.stepRoll = throwAt(step, V(step.x - 1.2, step.ha + 0.3, step.z), V(4.5, 0, 0)); R.stepTops = [step.ha, step.hb]; }
  if (sink) { R.sinkDrop = throwAt(sink, V(sink.x + 0.02, top(sink) + 1.5, sink.z), V(0.2, -1, -0.2)); R.sinkTop = top(sink); }
  // out over the dark: lost as it ever was (the cooldown spent: it left the hand)
  if (dark && same) R.dark = throwAt(same, V(dark.x, 3, dark.z), V(0, -1, 0));
  // rolled slowly off a pillar's edge into the dark: no stone across, it falls as it did
  if (brink) R.brink = throwAt(brink, V(brink.x - 0.5, brink.ha + 0.08, brink.z), V(3, 0, 0));
  // a grenade on the join: it blows on the stone, not down the crack
  if (same) {
    u.put({ x: same.x - 2, y: same.ha, z: same.z, yaw: 0 });
    const g = C.spawnProjectile({ kind: 'grenade', pos: V(same.x, top(same) + 1.5, same.z + 0.3), vel: V(0.2, -1, 0), grav: 18, owner: 'player', dmg: 0, explode: 3, fuse: 1.6, bounce: true, info: { src: 'explosion', grenade: true } });
    let y = null; for (let i = 0; i < 90 && C.projectiles.indexOf(g) >= 0; i++) { y = g.pos.y; u.frame(); }
    R.gren = { y: y === null ? null : +y.toFixed(2), top: top(same) };
  }
  G.ui.toastSmall = ts0; C.spawnProjectile = sp1;
  u.put({ x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: 0 });
  return JSON.stringify(R);
}

// ---- a guardian killed by your own field (fire) while its fields are on the ground: they go with it (C.purgeHostile), from inside the
// fields' own loop (combat.js updateZones) - no page error, nothing left
function zoneKill() {
  const u = window.__u3, C = G.combat, b = G.bosses.active, P = G.player;
  if (!b || !b.parts || !b.parts[0]) return JSON.stringify({ err: 'no guardian' });
  G.game.state = 'playing'; C.muteHostileUntil = 0; C.zones.length = 0;
  const part = b.parts.find((q) => q.alive) || b.parts[0], at = part.pos.clone();
  P.pos.set(at.x + 6, at.y, at.z); P.vel.set(0, 0, 0);
  // its own three fields first in the list, then yours over it: the loop runs from the end, and the guardian falls at your field's tick
  for (let i = 0; i < 3; i++) C.zone(at.clone().setX(at.x + 8 + i * 3), 2, 20, 'acid', 1, { enemy: true });
  C.zone(at.clone(), 4, 3, 'fire', 400);
  const n0 = C.zones.length;
  b.gates = null; b.hp = 1; // (no stop at a change of phase: bosses.js toGate)
  let err = null;
  try { for (let i = 0; i < 30 && !b.dead; i++) G.game.step(1 / 60, 1); for (let i = 0; i < 240; i++) G.game.step(1 / 60, 1); } catch (e) { err = String(e && e.message || e); }
  return JSON.stringify({ id: b.def.id, n0, dead: !!b.dead, hostile: C.zones.filter((z) => z.enemy).length, left: C.zones.length, err });
}

(async () => {
  const srv = await serve(ROOT, PORT), ch = await launch(PORT + 1000);
  let fails = 0;
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
  const near = (a, b, k) => Math.abs(a - b) <= k;
  try {
    // co-op: the new pictures and sounds go across (fxsync.js names them), the 2% to a friend too
    const fx = fs.readFileSync(path.join(ROOT, 'js/coop/fxsync.js'), 'utf8');
    const miss = ['flareSmoke', 'shellIn', 'shellBlast', 'ceilSand', 'scrape', 'quake', 'foeMark', 'artyBoom', 'shellWhistle', 'flareHiss', 'breach'].filter((n) => !fx.includes(`'${n}'`));
    ok(!miss.length, 'co-op sends the new pictures and sounds' + (miss.length ? ': missing ' + miss.join(', ') : ''));
    ok(/info\.grenade \|\| info\.selfHit/.test(fx), "co-op: a shell's 2% reaches a friend as a grenade's does");

    const p = await ch.page(`http://127.0.0.1:${PORT}/index.html?pc=1`);
    await p.until("window.G && G.game && G.game.state === 'title'", 90000);
    await p.booted();
    await p.eval("G.save.data.settings.askTutorial = false; G.save.data.settings.volume = 0; G.sfx.setVolume(0); G.game.startRun({ id: 'normal', lv: 0 }, 0); 1");
    await p.until('!!G.game.run && !!G.world', 30000); await sleep(400);
    await p.running();
    // the tables
    const T = JSON.parse(await p.eval(`JSON.stringify((() => {
      const B = G.Classes.BY, S = G.SKILL_BY_ID, row = (id) => S[id] ? { r: S[id].rarity, cd: S[id].cd, ult: !!S[id].ult, p: S[id].p } : null;
      return { cls: [B.soldier.ult, B.assault.ult, B.sniper.ult], rows: ['ult_barrage', 'ult_breach', 'ult_mark'].map(row), old: ['ult_armory', 'ult_berserk', 'ult_shadow'].map((id) => !!S[id]) };
    })())`));
    ok(T.cls.join() === 'ult_barrage,ult_breach,ult_shadow', `the classes' ultimates: ${T.cls.join(', ')}`);
    ok(T.rows.every((r) => r && r.ult && r.r === 'epic' && r.cd >= 110 && r.cd <= 125), 'the three are epic ultimates of 110-125 s: ' + T.rows.map((r) => r && `${r.r} ${r.cd}`).join(', '));
    ok(T.old.every(Boolean), 'the ultimates they replaced are still there');
    // a level, open ground under the sky (dusk), as the action test uses
    await p.eval("(() => { G.Run.field = () => 'dusk'; G.game.seed = 4242; G.game.area = 1; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(2, 'combat'); })(); 1");
    await p.until("G.world && G.world.field === 'dusk' && G.game.state === 'playing' && !G.game.transitioning", 40000).catch(() => {});
    await sleep(1500);
    const S = JSON.parse(await p.eval('(' + prep.toString() + ')()'));
    if (S.err) { ok(false, S.err); throw new Error(S.err); }
    console.log('     places: ' + JSON.stringify(S));

    const B = JSON.parse(await p.eval('(' + barrage.toString() + ')()'));
    console.log('     barrage: ' + JSON.stringify(B));
    ok(B.take.held && B.take.cd === 0 && B.take.motion === 'ult_barrage', `支援砲撃: the key takes the flare in the hand, no cooldown yet (${B.take.motion})`);
    ok(B.idle.held && B.idle.cd === 0 && B.idle.motion === 'ult_barrage_hold' && B.idle.adsT === 0, `held lit in the hand, waiting (${B.idle.motion})`);
    ok(B.thrown.flares === 1 && B.thrown.cd > 100 && B.thrown.shots === 0, `a click throws it: one flare, the cooldown starts (${B.thrown.cd.toFixed(1)} s), no shot from the gun (${B.thrown.shots})`);
    ok(!B.after.held && !/^ult_barrage/.test(B.after.motion || ''), `the hand comes back to the gun (${B.after.motion})`);
    ok(B.landed !== null && B.landed < 4.5, `the flare comes to rest and smokes (${B.landed} s after the throw)`);
    ok(B.shells.n >= 10 && B.shells.n <= 14, `the shells: ${B.shells.n} come down`);
    ok(B.shells.first !== null && B.shells.first > 1.6 && B.shells.last < 9, `from 2 s after it lands for 6 s (${B.shells.first} .. ${B.shells.last} s)`);
    ok(B.shells.far !== null && B.shells.far <= B.shells.r + 0.6, `all within ${B.shells.r} m of it (the farthest ${B.shells.far} m; the blast from 0.4 m up)`);
    ok(B.shells.dummy > 0, `a foe where it lies is hit (${B.shells.dummy})`);
    ok(B.shells.near >= 5, `the guns aim at a foe in the ring: ${B.shells.near} of ${B.shells.n} shells within 2 m of him`);
    ok(B.ring.arg === B.shells.r && B.ring.mesh, `the ground they cover is ringed on the floor while it burns (r ${B.ring.arg}, ring drawn ${B.ring.mesh})`);
    ok(B.slow.t > 0 && B.slow.k !== null && Math.abs(B.slow.k - 0.6) < 0.02, `a foe in a blast is slowed -40% a moment (${B.slow.t} s left, speed x${B.slow.k})`);
    // (7 in 10 aimed, each a metre astray either way, the lead a straight line on a curve: about 7 of 12 come within 2 m, 4 or fewer one time in ten;
    // with no lead at all about 1 of 12 would)
    ok(B.moving.near >= 4 && B.moving.hit > 0, `a foe going round is met where he is as they land: ${B.moving.near} of ${B.moving.n} within 2 m of him`);
    ok(B.moving.slow === 0, `a guardian is not slowed (${B.moving.slow})`);
    ok(B.wide.n >= 22 && B.wide.n <= 32 && B.wide.far !== null && B.wide.far <= B.wide.r + 0.6, `a ring half as wide again: ${B.wide.n} shells (12 x 2.25), all within ${B.wide.r} m (${B.wide.far})`);
    ok(B.under.flares === 1 && B.under.vy !== null && B.thrown.vy !== null && B.under.vy < B.thrown.vy - 1 && B.under.ads < 0.05 && B.under.cd > 100, `the sights' button rolls it underhand (up ${B.under.vy} against ${B.thrown.vy} m/s), the sights stay down (${B.under.ads})`);
    for (const [k, how] of [['awayKey', 'the key again'], ['awayReload', 'a reload'], ['awaySwitch', 'another weapon']]) {
      const a = B[k];
      ok(a.before && !a.held && a.cd === 0 && a.flares === 0 && a.throwT === 0, `${how} puts it away: no flare thrown, no cooldown (${JSON.stringify(a)})`);
    }
    ok(B.self.withSelf > 0 && B.self.withSelf <= B.self.cap + 0.01 && B.self.without === 0, `a shell at your feet hurts you 2% (${B.self.withSelf}, at most ${B.self.cap}); without selfHit nothing`);
    const SS = B.selfSlow;
    ok(SS.plain === 0 && SS.t === 1 && Math.abs(SS.k - 0.6) < 0.02, `a shell's blast slows you -40% for 1 s (x${SS.k}, ${SS.t} s); a grenade's does not (${SS.plain})`);
    ok(SS.seen.st === 'shellSlow' && SS.seen.op > 0 && SS.seen.chip, `the screen shows it: dusted edges (${SS.seen.st}, ${SS.seen.op}), its mark by the HP bar (${SS.seen.chip})`);
    ok(SS.after.t <= 0 && SS.after.k === 1 && SS.after.st !== 'shellSlow', `1 s on it is over: speed back (x${SS.after.k}), the screen clear (${SS.after.st || 'none'})`);

    const R = JSON.parse(await p.eval('(' + breach.toString() + ')()'));
    console.log('     breach: ' + JSON.stringify(R));
    const F = R.fire;
    ok(F.mid.temp && F.mid.armor >= 0.45, `突破: less damage taken while it runs (armour +${F.mid.armor})`);
    ok(F.mid.hands && F.mid.motion === 'ult_breach' && !F.hands, `the hands held to it while it runs (${F.mid.hands}, ${F.mid.motion}), free after (${F.hands})`);
    ok(F.held.on && F.held.quakes === 0, `the fire button held from before does not end it (${JSON.stringify(F.held)})`);
    ok(F.justAfter.on && F.justAfter.quakes === 0 && F.justAfter.motion === 'ult_breach_end' && F.quakes === 1, `a press of fire ends it: a hop on, the fists swung down (${F.justAfter.motion}), the ground split as they land (${F.justAfter.quakes} -> ${F.quakes})`);
    ok(F.shots === 0 && F.cd > 100 && F.inside, `the gun did not fire (${F.shots}); the cooldown runs (${Math.round(F.cd)})`);
    ok(F.at > 6.5 && F.at < 10.5 && F.moved - F.at > 1 && F.moved - F.at < 4.5, `about 13 m a second (${F.at} m in ~0.65 s of the run), then a hop on (${F.moved})`);
    ok(R.hold.still && R.hold.quakes === 1 && !R.hold.on, `fire held down from before the cast (pressed anew every frame, as on a phone) does not end it; let go and pressed, it does (${JSON.stringify(R.hold)})`);
    ok(R.lock.lk.on && R.lock.lk.hands && R.lock.lk.shots === 0 && R.lock.lk.motion === 'ult_breach_end' && R.lock.lk.quakes === 1, `from the press to the end of the blow's motion nothing else: no shot with fire held (${R.lock.lk.shots}), the hands held (${R.lock.lk.hands}), the motion on (${R.lock.lk.motion})`);
    ok(!R.lock.after.on && R.lock.after.shots === 0, `the motion over, fire still held: no shot until it is let go (${R.lock.after.shots})`);
    ok(R.lock.freed >= 1, `let go and pressed: the gun fires again (${R.lock.freed})`);
    ok(R.key.quakes === 1 && !R.key.on && R.key.cd > 100 && R.key.moved > 4 && R.key.moved < 14, `the key again ends it too: ${R.key.moved} m, split (${R.key.quakes})`);
    ok(R.turn.early > 0.15 && R.turn.early < 0.75 && Math.abs(R.turn.late - Math.PI / 2) < 0.12, `turned after the view, not at once: ${R.turn.early} rad in 0.1 s, ${R.turn.late} rad after 0.6 s (the view a quarter turn)`);
    ok(R.time.before === 0 && R.time.quakes === 1 && !R.time.on && R.time.inside, `its time out: the fists down by themselves (${R.time.before} -> ${R.time.quakes}), still in the field`);
    ok(R.big.small && R.big.small.dmg > 0 && R.big.small.stun > 0, `a small foe on the way struck and stunned (${JSON.stringify(R.big.small)})`);
    ok(R.big.big.dmg > 0 && R.big.quakesBefore === 0 && R.big.quakes === 1, `a big foe is struck (${R.big.big.dmg}) and does not stop it (${R.big.quakesBefore})`);
    ok(R.big.hits >= 1 && R.big.gaps.every((g) => g >= 0.95), `the same foe struck at most once a second (${R.big.hits} blows, gaps ${R.big.gaps.join(', ')})`);
    if (R.wall) ok(R.wall.quakesBefore === 0 && R.wall.on && R.wall.quakes === 1, `a wall does not stop it (${JSON.stringify(R.wall)})`);
    else console.log('     (no wall 7-13 m off over level floor found: the wall not tried)');

    const M = JSON.parse(await p.eval('(' + mark.toString() + ')()'));
    console.log('     mark: ' + JSON.stringify(M));
    ok(M.none.cd === 0, '標的指定: no foe in sight, no cooldown');
    ok(M.marked.n === 8 && M.marked.cd > 100, `10 in sight: 8 marked (${M.marked.n}), the cooldown starts`);
    ok(M.marked.first >= 0 && M.marked.all > M.marked.first && M.marked.steps >= 5, `one after another (frames ${M.marked.first} .. ${M.marked.all}, ${M.marked.steps} counts on the way)`);
    const c = M.crit, k = c.onMark[0] / c.plain, kf = c.forcedOn / c.plain;
    ok(c.onMark.every((d) => near(d, c.onMark[0], 0.01)), `every hit on a marked foe a crit (${c.onMark.join(', ')})`);
    ok(near(k, c.cm, 0.02), `the crit on a marked foe at the usual multiplier, nothing added: ${k.toFixed(3)} = ${c.cm}`);
    ok(near(kf, Math.max(2.5, c.cm), 0.02) && near(c.forcedOff / c.plain, Math.max(2.5, c.cm), 0.02), `a forced crit on it keeps its own multiplier (${kf.toFixed(3)})`);
    ok(c.unmarked !== null && near(c.unmarked, c.plain, 0.01), `a foe not marked at the same time: an ordinary hit (${c.unmarked} vs ${c.plain})`);
    ok(c.noAug && c.noBonusText && c.noCm, `no crit-damage bonus left: no 威力強化 for it (${c.noAug}), none in its text (${c.noBonusText}), no cm (${c.noCm})`);
    ok(c.left === 0, 'the marks end after their time, the hits ordinary again');
    // 石柱の海: the flare on the joins between the pillars
    await p.eval("(() => { G.Run.field = () => 'pillars'; G.game.seed = 4242; G.game.area = 15; G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(16, 'combat'); })(); 1");
    await p.until("G.world && G.world.biome === 'pillars' && !!G.world.pillars && G.game.state === 'playing' && !G.game.transitioning", 40000).catch(() => {});
    await sleep(1500);
    await p.eval("G.enemies.clear(); G.game.objective = null; G.game.waves = null; G.ui.clearScreen(); G.game.state = 'playing'; 1");
    const PL = JSON.parse(await p.eval('(' + pillars.toString() + ')()'));
    console.log('     pillars: ' + JSON.stringify(PL));
    ok(PL.same && PL.step && PL.dark, `石柱の海: joins found (${PL.joins}; level ${PL.same}, a step between ${PL.step}, by a sinking one ${PL.sink}), the dark ${PL.dark}`);
    const shelled = (r, top) => r && r.smoke === 1 && !r.lost && r.shells >= 10 && Math.abs(r.y - top) < 0.6;
    if (PL.sameDrop) ok(shelled(PL.sameDrop, PL.sameTop), `a flare dropped on the join of two pillars lands on the stone, the shells come (${JSON.stringify(PL.sameDrop)}, top ${PL.sameTop})`);
    if (PL.sameRoll) ok(shelled(PL.sameRoll, PL.sameTop), `one rolled over the join stops on the stone, the shells come (${JSON.stringify(PL.sameRoll)})`);
    if (PL.stepDrop) ok(PL.stepDrop.smoke === 1 && !PL.stepDrop.lost && PL.stepDrop.shells >= 10 && PL.stepTops.some((t) => Math.abs(PL.stepDrop.y - t) < 0.6), `on the join of two pillars a step apart (${PL.stepTops}): ${JSON.stringify(PL.stepDrop)}`);
    if (PL.stepRoll) ok(PL.stepRoll.smoke === 1 && !PL.stepRoll.lost && PL.stepRoll.shells >= 10, `rolled over that join: ${JSON.stringify(PL.stepRoll)}`);
    if (PL.sinkDrop) ok(shelled(PL.sinkDrop, PL.sinkTop), `on the join by a sinking pillar: ${JSON.stringify(PL.sinkDrop)}`);
    if (PL.dark) ok(PL.dark.lost && !PL.dark.smoke && PL.dark.cd > 100, `one out over the dark is lost as before: the toast, no shells, the cooldown spent (${JSON.stringify(PL.dark)})`);
    if (PL.brink) ok(PL.brink.lost && !PL.brink.smoke, `one rolled off a pillar's edge into the dark is lost as before (${JSON.stringify(PL.brink)})`);
    if (PL.gren) ok(PL.gren.y !== null && Math.abs(PL.gren.y - PL.gren.top) < 0.6, `a grenade on the join blows on the stone (at ${PL.gren.y}, top ${PL.gren.top})`);

    // a guardian killed by your fire field while its own fields lie about
    await p.eval("G.bosses.forArea = () => 'minotaur'; G.bosses.clear(); G.game.transitioning = false; G.ui.clearScreen(); G.game.state = 'playing'; G.game.enterArea(5, 'boss'); 1");
    await p.until("G.game.stage === 'boss' && !!G.world.arenaCenter", 30000).catch(() => {});
    await sleep(500);
    await p.eval("(() => { const w = G.world, P = G.player; G.ui.clearScreen(); G.game.state = 'playing'; P.pos.set(w.arenaCenter.x, (w.roadFloorY ? 0 : P.pos.y) + 0.1, w.ledgeZ ? w.ledgeZ - 4 : w.arenaD - 6); P.vel.set(0, 0, 0); return 1; })()");
    await p.until('!!G.bosses.active && !G.bosses.active.dead', 20000).catch(() => {});
    await sleep(800);
    const e0 = (p.errs || []).length;
    const ZK = JSON.parse(await p.eval('(' + zoneKill.toString() + ')()'));
    console.log('     zones: ' + JSON.stringify(ZK));
    ok(!ZK.err && ZK.dead && ZK.n0 === 4 && ZK.hostile === 0 && (p.errs || []).length === e0, `a guardian falls to your fire field with its own fields about: they go with it, no error (${JSON.stringify(ZK)}${(p.errs || []).length > e0 ? ' ' + p.errs.slice(e0, e0 + 2).join(' | ') : ''})`);
    const errs = p.errs || [];
    ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  } catch (e) { console.log('crashed', e && e.stack || e); fails++; }
  finally { ch.close(); srv.close(); }
  console.log(fails ? `\nULTS3 TEST FAILED (${fails})` : '\nULTS3 TEST PASSED');
  process.exit(fails ? 1 : 0);
})();
