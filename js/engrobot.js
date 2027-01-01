'use strict';
// 作業用ロボット (技師's ultimate, ult_robot): a big working machine climbed into for a while. Here all of it: the ride itself, the gun and the
// arm brought down, its own health, the eleven boons, the seat as seen from inside, the machine as seen from outside (yours, a team-mate's,
// and the one that goes on alone under 自動操縦), its sounds and its plate on the HUD.
//  - R: the ride under way (null: none). Its times run on the game's clock (ER.tick, from ultimates.js updateUltAuras).
//  - While you ride: the weapons, the items and every other skill are out of reach (player.js handsBlocked, W.update and A.cast below); you
//    walk, run, jump and use the grapple as ever. The ultimate's key again, or the end of its time or its health, puts you down.
//  - What strikes you strikes it (combat.js damagePlayer: ER.absorb). The blow that breaks it goes no further.
//  - The body is a third larger for as long as it lasts (P.grow, player.js: smaller again in a passage or under a ceiling too low for it).
//  - In a shared game each page says how its own machine stands with every word of where it is (ER.word, js/coop/core.js), and draws the
//    others' from that alone (ER.other, ER.alone): so it is right for one who comes in halfway. What is hit is worked out as for any skill.
(function () {
  const ER = (G.EngRobot = {}), A = G.abilities, U = G.U, V = U.V, X = G.GFX, TAU = Math.PI * 2;
  const UL = (ER.UL = 'ult_robot'), I = G.input;
  const P = () => G.player, C = () => G.combat, now = () => G.game.time;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k, ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  // k: how much larger the body; in / out: the climb in, and the machine folding away (s). gap: between two rounds. spread: rad. slam: the arm
  // up, the blow, the arm free again (s); fwd: how far ahead it lands. flame / pod / boom: 火炎放射器, ミサイルポッド, 突撃自爆. auto: 自動操縦
  const N = (ER.N = { k: 1.3, in: 0.85, out: 0.45, gap: 0.1, range: 80, spread: 0.011, head: 1.8, slam: { hit: 0.34, free: 0.95, fwd: 2.3 }, twin: 1.5, plate: 1.5, arm: 1.4,
    flame: { r: 6, k: 0.4, cos: 0.62 }, pod: { every: 2, n: 4, k: 4, r: 2, range: 30 }, boom: { r: 8, k: 4 }, heal: 0.3, field: 15, auto: { t: 8, v: 4.2, near: 6, range: 45 } });
  let R = null, BOT = null, HOLD = false, outT = 9, seq = 0, said = null;
  ER.cur = () => R; ER.bot = () => BOT;
  ER.riding = () => !!R && !!P() && !P().dead;
  const deny = (sk) => { G.sfx.ui('deny'); if (sk) G.ui.abilityDeny(sk); };
  const snd = (k, pos, v) => { if (G.sfx.robot) G.sfx.robot(k, pos || null, v); };
  // (what is done in here in the skill's name: its blows count as its own, and its pictures go to the others)
  const own = (fn) => { const c = C(), o = c.curSk; c.curSk = UL; try { return fn(); } finally { c.curSk = o; } };
  const plain = (fn) => { const c = C(), o = c.curSk; c.curSk = null; try { return fn(); } finally { c.curSk = o; } };

  // ================================================================ in, and out
  A.newCast = A.newCast || {};
  A.newCast[UL] = function (sk, p, m, sc) {
    const me = P(), c = C(); if (R || me.dead || me.pileState || me.liftLock || me.duelLock) return false;
    if (BOT) endBot(true);
    const hp = p.hp * A.effK(sk) * (m.x_plate ? N.plate : 1);
    R = { t: p.dur, T: p.dur, in: N.in, hp, max: hp, gun: sc(p.gun) * (m.x_twin ? N.twin : 1), dmg: sc(p.dmg), r: p.r * (m.x_arm ? N.arm : 1), m, sk, area: G.game.area, gcd: 0, st: -1, hitDone: false, pod: 1, n: 0, slams: 0, k: 0, fire: 0, spin: 0, jolt: 0, warn: 0, walk: 0, lift: 0 };
    if (me.sliding && me.endSlide) me.endSlide();
    if (G.game.search) G.game.cancelSearch();
    c.temp(UL, p.dur + N.in, {}, sk.def.icon, sk.def.name);
    me.grow = { k: N.k, temp: UL, area: G.game.area };
    outT = 9; seq++; HOLD = true;
    snd('in'); me.addShake(0.12);
    const g = me.pos.clone(); G.fx.dust(g.clone().add(V(0, 0.1, 0)), V(0, 1, 0), 0x8a8070, 12); if (G.fx.steam) G.fx.steam(g.clone().add(V(0, 0.5, 0)), 6, 0.8);
    return true;
  };
  // it is over: how ('time', 'key', 'broken', 'gone' - the area left or a death: nothing more comes of it)
  function end(how) {
    const r = R, me = P(), c = C(); if (!r) return; R = null; HOLD = true; seq++;
    c.untemp(UL); me.grow = null; outT = 0; said = { how, at: now() };
    if (how === 'gone') { outT = 9; if (fp) fp.g.visible = false; return; }
    own(() => {
      const at = me.pos.clone();
      me.invulnT = Math.max(me.invulnT || 0, how === 'broken' ? 0.55 : 0.35);
      if (how === 'broken') {
        burst(at, 1); snd('broken'); me.addShake(0.6); G.ui.toastSmall(`${r.sk.def.icon} ロボットが壊れた`);
        if (r.m.x_eject) { c.heal(me.stats.maxHp * N.heal * r.m.x_eject); if (G.vfx.motes) G.vfx.motes(me, 0x8fe0a0, 1.2, 16); }
      } else { snd('out'); if (G.fx.steam) G.fx.steam(at.clone().add(V(0, 0.9, 0)), 8, 1); G.fx.sparks(at.clone().add(V(0, 1.2, 0)), null, 8, 0xffc070, 4); }
      if (me.grounded && !me.grapple.anchor) me.launchY(4.2, 0);
      if (r.m.x_auto && how !== 'broken') startBot(r, at); else if (r.m.x_boom) boom(r, at);
    });
  }
  ER.leave = () => { if (R && R.in <= 0) end('key'); };
  ER.reset = function () { R = null; HOLD = false; outT = 9; said = null; if (BOT) endBot(true); if (fp) fp.g.visible = false; const p = P(); if (p && p.temps && p.temps.has(UL)) { p.temps.delete(UL); p.grow = null; } };
  // plates and bolts thrown about, smoke, oil alight
  function burst(at, k) {
    const c = at.clone().add(V(0, 0.8, 0)).addScaledVector(P().forward().setY(0).normalize(), 0.9); mats();   // (before the eye, not in it)
    G.fx.explosion(c, 2.4 * k, 0xff9a40, { decal: false }); G.sfx.explosion(c, 0.6);
    G.fx.debris(c, M.scrap, 9, 0.17, 7); G.fx.debris(c, M.scrapDk, 8, 0.12, 8); G.fx.sparks(c, null, 26, 0xffb860, 9);
  }
  function boom(r, at) {
    const c = at.clone().add(V(0, 0.9, 0)), rr = N.boom.r;
    C().explode(c, rr, r.dmg * N.boom.k, { src: 'skill', sk: UL, ult: true, knock: 16 });
    mats(); G.fx.debris(c.clone().addScaledVector(P().forward().setY(0).normalize(), 1), M.scrap, 12, 0.18, 11); G.fx.ring(at.clone(), rr * (1 + P().stats.explosionRadius), 0xffb060, 0.45); P().addShake(0.7);
  }

  // ================================================================ hurt: what it takes in your stead
  ER.absorb = function (d, info) {
    const r = R; if (!r || !(d > 0)) return d;
    const h0 = r.hp; r.hp = Math.max(0, r.hp - d); r.jolt = Math.min(1, r.jolt + 0.25 + d / 60); r.hurtT = now();
    const from = info && (info.pos || (info.attacker && info.attacker.pos)) || null;
    G.ui.damageFlash(Math.min(0.35, d / 90), from); P().addShake(Math.min(0.35, 0.08 + d / 120), from);
    snd('hit', null, clamp(d / 40, 0.3, 1));
    if (r.hp <= 0) r.broken = true; else if (h0 >= r.max * 0.35 && r.hp < r.max * 0.35) snd('warn');
    return 0;
  };

  // ================================================================ the gun
  const right = (yaw) => V(Math.cos(yaw), 0, -Math.sin(yaw));
  // from where its rounds are seen to come: the end of the barrels as drawn
  function muzzle(side) {
    const me = P(); if (G.avatar.tpK > 0.3 && mine && mine.root.visible && mine.root.parent) { const q = (side < 0 && mine.J.muz2) || mine.J.muz; return q.getWorldPosition(V()); }
    G.camera.updateMatrixWorld(); return G.camera.localToWorld(side < 0 ? V(-0.36, 0.2, -1.5) : V(0.4, -0.3, -1.62));
  }
  // one round along d from o: whom it meets, else the wall. by: whose picture (the muzzle)
  function round(o, d, muz, r) {
    const c = C(), w = G.world, h = w.raycast(o, d, N.range), lim = h ? h.t : N.range, e = G.enemies.raycastAll(o, d, lim, null, 0.12)[0], t = e ? e.t : lim, at = o.clone().addScaledVector(d, t);
    if (e) {
      const info = { src: 'skill', ult: true, sk: UL, pos: at.clone(), dir: d.clone(), knock: 0.6, head: e.part === 'head', part: e.part, headMul: N.head + ((P().stats || {}).headMul || 0) }; if (r.m.x_burn) info.burn = true;
      c.damageEnemy(e.e, r.gun, info); G.fx.sparks(at, d.clone().negate(), 9, 0xffc070, 7);
    } else if (h) {
      if (h.c && h.c.dest) c.damageDestructible(h.c.dest, r.gun, h.point); if (h.c && h.c.gim && G.Gim) G.Gim.hit(h.c.gim, r.gun, 'bullet', h.point, d);
      for (const b of G.bosses.all()) if (b.onWorldHit) b.onWorldHit(h);
      if (!(G.Water && G.Water.shot(h.point))) { const metal = h.c && h.c.surf === 'metal'; if (metal) G.fx.sparks(h.point, h.normal, 12, 0xffd090, 8); else { G.fx.dust(h.point, h.normal, 0x8a8070, 7); G.fx.sparks(h.point, h.normal, 4, 0xffb060, 6); } G.fx.decal(h.point, h.normal, metal ? 'holeM' : 'hole', 0.36); if (Math.random() < 0.4) G.sfx.impact(h.point, h.c && h.c.surf); }
      if (r.m.x_burn && Math.random() < 0.4) G.fx.flameLick(h.point.x, h.point.y, h.point.z, 0.7);
    }
    if (G.Strata.doors.length) for (const [dr] of G.Strata.doorsOnRay(o, d, t)) G.Strata.hitDoor(dr, r.gun, 'bullet');
    shotFx(muz, at, r.m.x_burn);
  }
  // (drawn on each page from what it knows of the machine: never sent, ten a second)
  function shotFx(muz, at, hot) {
    G.fx.tracer(muz, at, hot ? 0xff7a2a : 0xffb050, 0.065, 0.075); G.fx.tracer(muz, at, 0xfff0d0, 0.022, 0.06); G.fx.flash(muz, 0xffa048, 34, 0.06, 11); if (Math.random() < 0.34) G.fx.smoke(muz, 1, 0.35);
    const d = at.clone().sub(muz).normalize(); for (let i = 0; i < 4; i++) G.fx.add.spawn(muz.x + d.x * i * 0.09, muz.y + d.y * i * 0.09, muz.z + d.z * i * 0.09, d.x * 5, d.y * 5, d.z * 5, 0.06, 0.34 - i * 0.05, 0.12, 2.4, 1.5, 0.7, 1, 0, 0);
  }
  const jit = (d, k) => { const a = Math.random() * TAU, q = Math.sqrt(Math.random()) * k, s = Math.abs(d.y) < 0.99 ? V(0, 1, 0).cross(d).normalize() : V(1, 0, 0), u = d.clone().cross(s); return d.clone().addScaledVector(s, Math.cos(a) * q).addScaledVector(u, Math.sin(a) * q).normalize(); };
  function gunTick(dt) {
    const r = R, me = P(), on = r.in <= 0 && I.mouse[0] && !HOLD;
    r.gcd -= dt; r.fire = on ? 0.16 : Math.max(0, r.fire - dt);
    if (!on) { r.gcd = Math.max(0, r.gcd); if (r.loud && r.fire <= 0) { r.loud = false; snd('rest'); } return; }
    if (G.game.search) G.game.cancelSearch();
    let k = 0;
    while (r.gcd <= 0 && k++ < 4) {
      r.gcd += N.gap; r.n++; const side = r.m.x_twin && r.n % 2 ? -1 : 1, mz = muzzle(side), eye = G.camera.position.clone(), f = me.look ? me.look() : me.forward();
      plain(() => round(eye, jit(f, N.spread), mz, r));
      if (!r.loud) { r.loud = true; snd('spin'); } snd('shot'); r.kick = 1; r.side = side; me.lastShotT = now(); me.addShake(0.05);
      if (G.fx.casing) { const rt = right(me.yaw), q = G.camera.position.clone().addScaledVector(rt, side * 0.55).add(V(0, -0.45, 0)).addScaledVector(f, 0.5); G.fx.casing(q, rt.multiplyScalar(side * (1.6 + Math.random())).add(V(0, 1.6 + Math.random(), 0)).add(me.vel), 'rifle'); }
    }
  }

  // ================================================================ the arm brought down
  function slam(at, f, r, eye) {
    const c = C(), w = G.world, h = w.raycast(eye, f, N.slam.fwd), ctr = at.clone().addScaledVector(f, h ? Math.max(0.3, h.t - 0.3) : N.slam.fwd), fl = w.floorBelow(ctr.x, ctr.y + 1.1, ctr.z);
    if (fl > ctr.y - 3) ctr.y = fl;
    own(() => {
      if (G.vfx.quake) G.vfx.quake(ctr, r.r, f); G.fx.ring(ctr, r.r, 0xe0b060, 0.3); G.fx.dust(ctr.clone().add(V(0, 0.1, 0)), V(0, 1, 0), 0x8a7a60, 18); G.fx.sparks(ctr.clone().add(V(0, 0.2, 0)), V(0, 1, 0), 14, 0xffc070, 7);
      for (const e of G.enemies.inRadius(ctr, r.r + 1)) {
        if (!e.alive || e.ally || e.spawning) continue; const q = e.centerPos(); if (Math.hypot(e.pos.x - ctr.x, e.pos.z - ctr.z) - (e.radius || 0.5) > r.r || Math.abs(q.y - ctr.y - 1) > 3.2 || !c.openTo(ctr.clone().add(V(0, 0.8, 0)), e)) continue;
        const d = e.pos.clone().sub(at).setY(0); if (d.lengthSq() < 1e-4) d.copy(f); d.normalize(); d.y = 0.45;
        c.damageEnemy(e, r.dmg, { src: 'skill', ult: true, sk: UL, pos: q, dir: d.normalize(), knock: c.unmoved && c.unmoved(e) ? 0 : 11 });
      }
      for (const ds of w.destructibles || []) if (ds.alive && ds.pos.distanceTo(ctr) < r.r) c.damageDestructible(ds, r.dmg, ctr);
      if (G.Strata.doors.length) for (const dr of G.Strata.doorsNear(ctr.clone().add(V(0, 0.8, 0)), 2.6)) G.Strata.hitDoor(dr, r.dmg, 'melee');
      if (G.Gim && G.Gim.list.length) G.Gim.swing(eye, N.slam.fwd + 1.4, f, 0.4, 'melee');
      if (r.m.x_flame) flame(at, f, r);
    });
    return ctr;
  }
  // 火炎放射器: a fan of fire thrown out as the arm comes round
  function flame(at, f, r) {
    const c = C(), o = at.clone().add(V(0, 1.1, 0)), L = N.flame.r, b = Math.atan2(f.x, f.z);
    for (let i = 0; i < 46; i++) { const a = b + (Math.random() - 0.5) * 1.7, sp = 9 + Math.random() * 7, y = (Math.random() - 0.45) * 1.6; G.fx.flame.spawn(o.x + Math.sin(a) * 0.7, o.y + (Math.random() - 0.5) * 0.4, o.z + Math.cos(a) * 0.7, Math.sin(a) * sp, y, Math.cos(a) * sp, L / sp * (0.8 + Math.random() * 0.4), 0.34, 1.0, 2.2, 1.15, 0.4, 0.8, -0.6, 0.9, 0.9, 0.24, 0.05); }
    G.sfx.fire(o); G.fx.flash(o, 0xff8a30, 40, 0.3, 12);
    for (const e of G.enemies.inRadius(o, L + 1)) {
      if (!e.alive || e.ally || e.spawning) continue; const q = e.centerPos().sub(o), d = Math.hypot(q.x, q.z); if (d - (e.radius || 0.5) > L || (d > 1 && (q.x * f.x + q.z * f.z) / d < N.flame.cos) || !c.openTo(o, e)) continue;
      c.damageEnemy(e, r.dmg * N.flame.k, { src: 'skill', ult: true, sk: UL, pos: e.centerPos(), burn: true });
    }
  }
  function slamTick(dt) {
    const r = R, me = P(), S = N.slam;
    if (r.st < 0) { if (r.in <= 0 && r.want) { r.st = 0; r.hitDone = false; r.slams++; snd('wind'); } r.want = false; return; }
    r.st += dt; if (r.want && r.st > S.free - 0.25) r.again = true; r.want = false;
    if (!r.hitDone && r.st >= S.hit) { r.hitDone = true; const f = me.forward().setY(0).normalize(); slam(me.pos.clone(), f, r, me.chestPos()); snd('slam'); me.addShake(0.42); }
    if (r.st >= S.free) { r.st = -1; if (r.again || I.mouse[2]) r.want = true; r.again = false; }
  }

  // ================================================================ ミサイルポッド
  function pods(r, from, yaw, dt) {
    if (!r.m.x_pod) return; r.pod -= dt; if (r.pod > 0) return;
    const c = C(), L = G.enemies.inRadius(from, N.pod.range).filter((e) => e.alive && !e.ally && !e.spawning && !e.dying && !e.unseen && G.world.los(from, e.centerPos())).sort((a, b) => a.pos.distanceToSquared(from) - b.pos.distanceToSquared(from));
    if (!L.length) { r.pod = 0.25; return; } r.pod = N.pod.every;
    for (let i = 0; i < N.pod.n; i++) A.task(() => {
      const e = L[i % L.length].alive ? L[i % L.length] : L.find((x) => x.alive); if (!e) return; const s = i % 2 ? 1 : -1, q = (r === R ? P().pos : r.pos || from).clone().add(V(0, 2.1, 0)).addScaledVector(right(yaw), s * 0.35); if (!G.world.los(from, q)) q.copy(from);
      const v = e.centerPos().sub(q).normalize().multiplyScalar(13).add(V(0, 7, 0));
      c.spawnProjectile({ kind: 'rocket', pos: q, vel: v, owner: 'player', dmg: r.gun / (r.m.x_twin ? N.twin : 1) * N.pod.k, explode: N.pod.r, radius: 0.2, life: 4, homing: 9, target: e, info: { src: 'skill', sk: UL, ult: true, small: true, knock: 3 } });
      G.fx.smoke(q, 3, 0.5); snd('pod', q);
    }, i * 0.09, UL);
  }

  // ================================================================ 自動操縦: it goes on by itself
  function startBot(r, at) {
    const f = P().forward();
    BOT = { r: Object.assign({}, r, { pos: at.clone(), pod: 0.5 }), pos: at.clone(), yaw: P().yaw, pitch: 0, t: N.auto.t, T: N.auto.t, area: G.game.area, gcd: 0.5, st: -1, slams: 0, fire: 0, walk: r.walk || 0, n: 0, look: 0, sp: 0, foe: null, f };
  }
  function endBot(quiet) {
    const b = BOT; if (!b) return; BOT = null;
    if (quiet) { drop('me'); return; }
    own(() => { if (b.r.m.x_boom) boom(b.r, b.pos); else { burst(b.pos, 0.8); snd('broken', b.pos.clone()); } }); drop('me');
  }
  function botTick(dt) {
    const b = BOT; if (!b) return; const w = G.world, n = N.auto, c = C();
    if (b.area !== G.game.area || G.game.state === 'dead') return endBot(true);
    b.t -= dt; if (b.t <= 0) return endBot(false);
    const eye = b.pos.clone().add(V(0, 1.75, 0)); b.look -= dt;
    if (b.look <= 0 || !b.foe || !b.foe.alive) { b.look = 0.3; let bd = 1e9; b.foe = null; for (const e of G.enemies.inRadius(b.pos, n.range)) { if (!e.alive || e.ally || e.spawning || e.dying || e.unseen) continue; const d = e.pos.distanceTo(b.pos); if (d < bd && w.los(eye, e.centerPos())) { bd = d; b.foe = e; } } }
    const e = b.foe; b.gcd -= dt; b.fire = Math.max(0, b.fire - dt); let sp = 0;
    if (e) {
      const q = e.centerPos().sub(eye), d = Math.hypot(q.x, q.z), yw = Math.atan2(-q.x, -q.z); let dy = (yw - b.yaw) % TAU; if (dy > Math.PI) dy -= TAU; else if (dy < -Math.PI) dy += TAU;
      b.yaw += clamp(dy, -6 * dt, 6 * dt); b.pitch = U.damp(b.pitch, Math.atan2(q.y, d), 10, dt); const f = V(-Math.sin(b.yaw), 0, -Math.cos(b.yaw)), reach = d - (e.radius || 0.5);
      if (Math.abs(dy) < 0.35) {
        if (b.gcd <= 0) { b.gcd = Math.max(b.gcd + N.gap, 0); b.n++; b.fire = 0.16; const D = q.clone().normalize(), mz = botMuzzle(b); plain(() => round(eye, jit(D, N.spread * 1.6), mz, b.r)); snd('shot', mz, 0.85); }
        if (b.st < 0 && reach < N.slam.fwd + b.r.r * 0.6) { b.st = 0; b.hit = false; b.slams++; snd('wind', b.pos.clone()); }
      }
      if (reach > 2.6 && b.st < 0) {
        const step = n.v * dt, x = b.pos.x + f.x * step, z = b.pos.z + f.z * step, r = 0.42, fl = w.floorBelow(x, b.pos.y + 0.7, z);
        if (Math.abs(fl - b.pos.y) < 0.75 && w.boxFree(x - r, fl + 0.55, z - r, x + r, fl + 2.1, z + r)) { b.pos.x = x; b.pos.z = z; b.gy = fl; sp = n.v; }
      }
      if (b.st >= 0) { b.st += dt; if (!b.hit && b.st >= N.slam.hit) { b.hit = true; slam(b.pos.clone(), f, b.r, eye.clone().setY(b.pos.y + 1.2)); snd('slam', b.pos.clone()); } if (b.st >= N.slam.free) b.st = -1; }
    } else if (b.st >= 0) { b.st += dt; if (b.st >= N.slam.free) b.st = -1; }
    const fl = w.floorBelow(b.pos.x, b.pos.y + 0.5, b.pos.z); b.vy = fl < b.pos.y - 0.02 ? (b.vy || 0) - 22 * G.gravK() * dt : 0; b.pos.y = fl > -50 ? Math.max(fl, Math.min(b.pos.y + b.vy * dt, fl > b.pos.y ? b.pos.y + 4 * dt : 1e9)) : b.pos.y;
    b.sp = U.damp(b.sp, sp, 9, dt); b.r.pos.copy(b.pos);
    own(() => pods(b.r, eye, b.yaw, dt));
  }
  const botMuzzle = (b) => { const m = figs.get('me'); return m && m.root.visible && m.root.parent ? m.J.muz.getWorldPosition(V()) : b.pos.clone().add(V(0, 1.4, 0)); };

  // ================================================================ each frame
  ER.tick = function (dt) {
    const me = P(); if (!me) return;
    if (G.Engineer && G.Engineer.gainK && !G.Engineer._ride) { const k0 = G.Engineer.gainK; G.Engineer.gainK = () => k0() * (ER.riding() && R.m.x_salv ? 2 : 1); G.Engineer._ride = true; }
    if (HOLD && !I.mouse[0]) HOLD = false;
    // (a save halfway through it: the machine is not kept, so what is left of its time goes too)
    if (!R && me.temps.has(UL)) { C().untemp(UL); me.grow = null; }
    if (R) {
      const r = R;
      // (all that is laid on you wiped before its time - a bout begun or over -, or a duel: it is gone with the rest)
      if (me.dead || r.area !== G.game.area || me.duelLock || (!me.temps.has(UL) && r.t > 0.5)) end('gone');
      else if (r.broken) end('broken');
      else {
        if (r.in > 0) { r.in -= dt; if (r.in <= 0) { snd('ready'); own(() => { if (r.m.x_field && G.Engineer && G.Engineer.upgradeNear) G.Engineer.upgradeNear(me.pos, N.field); }); } }
        else r.t -= dt;
        r.jolt = Math.max(0, r.jolt - dt * 3); r.kick = Math.max(0, (r.kick || 0) - dt * 11); r.spin += dt * (r.fire > 0 ? 21 : 0);
        // (it is their time that the buff's sign counts)
        gunTick(dt); slamTick(dt); if (r.in <= 0) own(() => pods(r, me.chestPos(), me.yaw, dt));
        const sp = me.speedH || 0, w0 = r.walk; if (me.grounded && sp > 0.6) r.walk += dt * (0.9 + sp * 0.2) * Math.PI; if (Math.floor(w0 / Math.PI) !== Math.floor(r.walk / Math.PI)) step(me.pos, sp);
        if (me.grounded && r.air > 0.35) { snd('land'); me.addShake(0.2); G.fx.dust(me.pos.clone().add(V(0, 0.1, 0)), V(0, 1, 0), 0x8a8070, 10); } r.air = me.grounded ? 0 : (r.air || 0) + dt;
        if (r.hp < r.max * 0.35) { r.warn -= dt; if (r.warn <= 0) { r.warn = 0.16 + Math.random() * 0.2; const q = me.pos.clone().addScaledVector(right(me.yaw), Math.random() - 0.5).add(V(0, 1.4, 0)).addScaledVector(me.forward().setY(0).normalize(), -0.5); G.fx.smoke(q, 1, 0.4); if (Math.random() < 0.5) G.fx.sparks(q, null, 4, 0xffb060, 3); } }
        if (r.t <= 0) end('time');
      }
    }
    botTick(dt); outT += dt;
    if (BOT) { const b = BOT; b.r.spin += dt * (b.fire > 0 ? 21 : 0); alone('me', b.pos, b.yaw, { pitch: b.pitch, sp: b.sp, fire: b.fire > 0, slams: b.slams, spin: b.r.spin, hp: 1, twin: !!b.r.m.x_twin, pod: !!b.r.m.x_pod }, dt); }
    for (const [id, m] of figs) if (id !== 'me' && now() - m.seen > 0.6) drop(id);
    ER.hud();
  };
  function step(at, sp) { snd('step', null, clamp(sp / 8, 0.5, 1)); P().addShake(0.045); if (sp > 5) G.fx.dust(at.clone().add(V(0, 0.05, 0)), V(0, 1, 0), 0x8a8070, 3); }
  { const u0 = A.updateUltAuras; A.updateUltAuras = function (dt) { u0.apply(A, arguments); try { ER.tick(dt); } catch (e) { console.error(e); } }; }
  { const c0 = A.clearUltAuras; A.clearUltAuras = function () { ER.reset(); return c0.apply(A, arguments); }; }
  // every other skill waits; the ultimate's own key is the way out
  { const k0 = A.cast; A.cast = function (sk) { if (!ER.riding()) return k0.apply(A, arguments); if (sk && sk.id === UL) { if (R.in <= 0) end('key'); return; } deny(sk); }; }
  // the weapons see nothing of the hands while you ride, and nothing of a button held since before you came down
  const NOKEY = {}, blind = (fn, all) => {
    const m0 = I.mouse[0], m2 = I.mouse[2], p0 = I.mpressed[0], p2 = I.mpressed[2], k = I.keys, d = I.pressed, wh = I.wheel;
    if (R && all) { if (p2) R.want = true; if (I.hit('w3')) R.want = true; I.keys = NOKEY; I.pressed = {}; I.wheel = 0; I.mouse[2] = I.mpressed[2] = false; }
    I.mouse[0] = I.mpressed[0] = false;
    try { return fn(); } finally { I.mouse[0] = m0; I.mpressed[0] = p0; if (all) { I.mouse[2] = m2; I.mpressed[2] = p2; I.keys = k; I.pressed = d; I.wheel = wh; } }
  };
  { const W = G.weapons, u0 = W.update; W.update = function (dt) { const go = () => u0.call(W, dt), r = ER.riding() ? blind(go, true) : HOLD ? blind(go, false) : go(); try { ER.view(dt); } catch (e) { console.error(e); } return r; }; }
  if (G.CastAnim) { const ca = G.CastAnim, c0 = ca.cast; ca.cast = function (id) { if (id === UL) { if (ca.stop) ca.stop(true); return; } return c0.apply(ca, arguments); }; }
  // (something to be opened or taken in reach while you ride: said once in a while why nothing comes of it. A door is opened as ever)
  let handT = -9;
  ER.mayOpen = (it) => { if (!ER.riding()) return false; if (it && it.door) return true; if (now() - handT > 1.5) { handT = now(); G.sfx.ui('deny'); G.ui.toastSmall(`${G.SKILL_BY_ID[UL].icon} 搭乗中は使えない`); } return false; };

  // ================================================================ its surfaces
  const M = {}; let made = false;
  function mats() {
    if (made) return M; made = true;
    const it = (n) => (X && X.itemTex ? X.itemTex(n) : null), pw = it('paintWorn'), ci = it('castIron'), st = (X && X.tex && X.tex('steel')) || {}, mk = (o) => new THREE.MeshStandardMaterial(o);
    const coat = (c, r) => mk(Object.assign({ color: c, roughness: r || 1 }, pw ? { map: pw.map, normalMap: pw.normalMap, roughnessMap: pw.orm, metalnessMap: pw.orm, metalness: 1 } : { metalness: 0.2, roughness: 0.6 }));
    M.paint = coat(0xc08a24); M.paintDk = coat(0x656b69); M.red = coat(0x8e2c1c);
    M.iron = mk(Object.assign({ color: 0x989b9e, metalness: 0.62, roughness: 0.58 }, ci ? { map: ci.map, normalMap: ci.normalMap } : {}));
    M.steel = mk(Object.assign({ color: 0x9a9ea2, metalness: 0.94, roughness: 0.4 }, st.map ? { map: st.map, normalMap: st.normalMap || null } : {}));
    M.rod = mk({ color: 0xd0d4d8, metalness: 1, roughness: 0.16 }); M.rubber = mk({ color: 0x17181a, metalness: 0, roughness: 0.8 }); M.seat = mk({ color: 0x3a2a1e, metalness: 0, roughness: 0.7 });
    M.brass = mk({ color: 0xa07c3c, metalness: 0.92, roughness: 0.4 }); M.dial = mk({ color: 0xcfc7ae, metalness: 0, roughness: 0.4 });
    M.lamp = mk({ color: 0xfff0d0, emissive: 0xffd890, emissiveIntensity: 2.4, roughness: 0.3 }); M.hot = mk({ color: 0x2a1408, emissive: 0xff6a20, emissiveIntensity: 1.6, roughness: 0.8 });
    M.warnOk = mk({ color: 0x1c3a20, emissive: 0x4ad070, emissiveIntensity: 1.3, roughness: 0.35 }); M.warnNo = mk({ color: 0x3a1410, emissive: 0xff3a20, emissiveIntensity: 1.8, roughness: 0.35 });
    // (what flies off it in a blast, a light's own breadth away: burnt dark, or it was a white patch)
    M.scrap = coat(0x3e2e10); M.scrapDk = mk({ color: 0x1c1d1e, metalness: 0.3, roughness: 0.85 });
    // (about your own seat in the dark: its surfaces keep a little of their colour where no light falls)
    for (const [k, v] of [['paint', 0.07], ['paintDk', 0.16], ['red', 0.1], ['iron', 0.2], ['steel', 0.07], ['rubber', 0.7], ['brass', 0.06]]) { const m = M[k].clone(); m.emissive.copy(M[k].color); m.emissiveMap = m.map; m.emissiveIntensity = v; M[k + 'In'] = m; }
    return M;
  }

  // ================================================================ its shape. Figures face +z, their right hand at -x; y from the floor, in a man's own measure (the body carries the size)
  const bx = (w, h, d, r, x, y, z, rot) => X.Geo.xf(X.makeRbox(w, h, d, r, 2), [x, y, z], rot);
  const drum = (r, l, x, y, z, ax, seg, r2, b) => { b = b === undefined ? Math.min(r, l) * 0.12 : b; const q = r2 === undefined ? r : r2, g = X.Geo.lathe([[0, -l / 2], [r - b, -l / 2], [r, -l / 2 + b], [q, l / 2 - b], [q - b, l / 2], [0, l / 2]], seg || 20); return X.Geo.xf(g, [x, y, z], ax === 'x' ? [0, 0, -Math.PI / 2] : ax === 'z' ? [Math.PI / 2, 0, 0] : Array.isArray(ax) ? ax : undefined); };
  const pipe = (pts, r, seg) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'catmullrom', 0.12), pts.length * 7, r, seg || 10, false);
  const rod = (a, b, r, seg) => X.Geo.rod(a, b, r, seg || 10);
  const plate = (pts, t, b, x, y, z, rot, holes) => X.Geo.xf(X.armKit().ext(pts, t, b, holes, 2), [x, y, z], rot);
  const bolts = (L, r, ax) => L.map(([x, y, z]) => drum(r, r * 0.9, x, y, z, ax, 6, r * 0.9, r * 0.15));
  const mir = (f) => [-1, 1].flatMap((s) => f(s));
  const uvs = (g, k) => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), c = Math.abs(n.getZ(i)); if (a >= b && a >= c) u.setXY(i, p.getZ(i) * k, p.getY(i) * k); else if (b >= c) u.setXY(i, p.getX(i) * k, p.getZ(i) * k); else u.setXY(i, p.getX(i) * k, p.getY(i) * k); } return g; };
  let SH = null;
  // (each joint's parts: { material: [geometry…] }, joined once a session)
  function shapes() {
    if (SH) return SH; const S = {}, put = (j, o) => { S[j] = Object.entries(o).map(([m, l]) => [m, uvs(X.Geo.weld ? X.Geo.merge(l) : X.Geo.merge(l), 1.6)]); };
    // the hips: a turntable under the seat, the two big bearings the legs hang from
    put('hips', { iron: [drum(0.2, 0.12, 0, 0, -0.06, 'y', 28), bx(0.44, 0.1, 0.2, 0.02, 0, -0.03, -0.06)], paintDk: mir((s) => [drum(0.1, 0.1, s * 0.27, 0, -0.06, 'x', 24)]), steel: mir((s) => [drum(0.045, 0.14, s * 0.29, 0, -0.06, 'x', 14)]).concat([drum(0.215, 0.03, 0, 0.055, -0.06, 'y', 32)]) });
    put('thigh', { paint: [plate([[-0.075, 0.05], [0.075, 0.05], [0.09, -0.1], [0.06, -0.33], [-0.06, -0.33], [-0.085, -0.1]], 0.1, 0.014, 0, 0, 0, [0, Math.PI / 2, 0])], iron: [bx(0.07, 0.3, 0.07, 0.012, 0, -0.17, -0.055), drum(0.062, 0.15, 0, -0.35, 0, 'x', 22)], steel: [drum(0.03, 0.175, 0, -0.35, 0, 'x', 12)].concat(bolts(mir((s) => [[s * 0.052, 0.01, 0.03], [s * 0.052, -0.25, 0.02]]), 0.012, 'x')), rod: [rod([0, -0.04, 0.09], [0, -0.3, 0.075], 0.014)], rubber: [drum(0.024, 0.14, 0, -0.1, 0.088, [0.06, 0, 0], 14)] });
    put('shin', { paint: [plate([[-0.06, 0.03], [0.07, 0.02], [0.1, -0.08], [0.085, -0.3], [-0.05, -0.3], [-0.08, -0.12]], 0.115, 0.016, 0, 0, 0, [0, -Math.PI / 2, 0])], paintDk: [bx(0.09, 0.2, 0.03, 0.01, 0, -0.14, 0.098, [-0.06, 0, 0])], iron: [drum(0.05, 0.13, 0, -0.31, 0, 'x', 20)], steel: bolts([[0.03, -0.07, 0.112], [-0.03, -0.07, 0.112], [0.03, -0.21, 0.118], [-0.03, -0.21, 0.118]], 0.009, 'z'), rod: mir((s) => [rod([s * 0.045, -0.05, -0.09], [s * 0.045, -0.29, -0.06], 0.011)]) });
    put('foot', { iron: [bx(0.17, 0.055, 0.36, 0.018, 0, -0.058, 0.035), bx(0.12, 0.07, 0.14, 0.02, 0, -0.01, -0.02)], paint: [plate([[-0.13, -0.035], [0.2, -0.035], [0.17, 0.005], [0.03, 0.05], [-0.09, 0.05]], 0.15, 0.012, 0, 0, 0.02, [0, -Math.PI / 2, 0])], rubber: [-0.11, -0.04, 0.03, 0.1, 0.17].map((z) => bx(0.165, 0.022, 0.045, 0.006, 0, -0.088, z)), steel: mir((s) => [drum(0.022, 0.03, s * 0.08, -0.005, -0.02, 'x', 10)]) });
    // the body: a tub to sit in, the engine behind it, a cage of tube over the head with two lamps, a guard before the knees
    const cage = mir((s) => [pipe([[s * 0.33, 0.3, -0.28], [s * 0.35, 0.8, -0.3], [s * 0.33, 1.1, -0.2], [s * 0.31, 1.17, 0.02], [s * 0.31, 1.1, 0.24], [s * 0.33, 0.78, 0.38], [s * 0.34, 0.3, 0.44], [s * 0.31, 0.02, 0.4]], 0.021), pipe([[s * 0.34, 0.33, 0.43], [s * 0.4, 0.34, 0.1], [s * 0.36, 0.34, -0.26]], 0.017)])
      .concat([rod([-0.32, 1.13, -0.13], [0.32, 1.13, -0.13], 0.017), rod([-0.31, 1.1, 0.24], [0.31, 1.1, 0.24], 0.019), rod([-0.34, 0.36, 0.435], [0.34, 0.36, 0.435], 0.019)]);
    put('torso', {
      paint: [bx(0.66, 0.09, 0.62, 0.025, 0, -0.02, 0.09), plate([[-0.29, -0.16], [0.29, -0.16], [0.33, 0.03], [0.27, 0.16], [-0.27, 0.16], [-0.33, 0.03]], 0.035, 0.01, 0, 0.13, 0.46, [-0.12, 0, 0], [[[-0.1, 0.02], [0.1, 0.02], [0.1, 0.09], [-0.1, 0.09]].reverse()]),
        bx(0.52, 0.42, 0.2, 0.04, 0, 0.42, -0.42)].concat(mir((s) => [plate([[-0.2, -0.02], [0.27, -0.02], [0.3, 0.2], [0.1, 0.27], [-0.2, 0.2]], 0.03, 0.009, s * 0.35, 0.03, 0.1, [0, -Math.PI / 2, 0]), bx(0.18, 0.12, 0.24, 0.03, s * 0.42, 0.72, -0.12)])),
      paintDk: cage.concat([bx(0.36, 0.05, 0.16, 0.014, 0, -0.12, 0.42)]),
      iron: [bx(0.44, 0.34, 0.16, 0.02, 0, 0.4, -0.55), bx(0.5, 0.08, 0.2, 0.02, 0, 0.12, -0.4), bx(0.3, 0.1, 0.12, 0.02, 0, 0.7, -0.45)].concat([0, 1, 2, 3, 4, 5].map((i) => bx(0.36, 0.018, 0.03, 0.004, 0, 0.28 + i * 0.05, -0.635)), mir((s) => [drum(0.05, 0.3, s * 0.27, 0.5, -0.52, 'y', 18), pipe([[s * 0.18, 0.62, -0.52], [s * 0.2, 0.8, -0.56], [s * 0.2, 1.02, -0.58]], 0.03, 14)])),
      hot: mir((s) => [drum(0.024, 0.008, s * 0.2, 1.018, -0.58, 'y', 14)]),
      seat: [bx(0.32, 0.07, 0.3, 0.03, 0, 0.1, 0.0), bx(0.32, 0.44, 0.07, 0.03, 0, 0.36, -0.25, [-0.1, 0, 0]), bx(0.2, 0.12, 0.06, 0.025, 0, 0.7, -0.27)],
      steel: bolts(mir((s) => [[s * 0.24, 0.2, 0.485], [s * 0.27, 0.05, 0.47], [s * 0.12, 0.24, 0.49]]), 0.012, 'z').concat(mir((s) => [drum(0.075, 0.05, s * 0.5, 0.7, -0.1, 'x', 24), rod([s * 0.2, 0.15, 0.3], [s * 0.2, 0.44, 0.27], 0.012)]), [bx(0.3, 0.02, 0.1, 0.006, 0, -0.095, 0.44)]),
      rubber: mir((s) => [drum(0.02, 0.11, s * 0.2, 0.47, 0.265, 'y', 12), pipe([[s * 0.22, 0.3, -0.5], [s * 0.42, 0.42, -0.46], [s * 0.46, 0.62, -0.28], [s * 0.45, 0.68, -0.14]], 0.016), pipe([[s * 0.2, 0.05, -0.46], [s * 0.34, -0.05, -0.32], [s * 0.3, -0.12, -0.12]], 0.015)]),
      brass: mir((s) => [drum(0.05, 0.05, s * 0.2, 1.15, 0.26, 'z', 20)]), lamp: mir((s) => [drum(0.041, 0.02, s * 0.2, 1.15, 0.288, 'z', 20)]), red: [bx(0.14, 0.05, 0.02, 0.008, 0, 0.6, -0.525)],
    });
    // an upper arm (both sides alike)
    put('upper', { paint: [bx(0.13, 0.3, 0.14, 0.03, 0, -0.17, 0)], iron: [drum(0.085, 0.16, 0, 0, 0, 'x', 24), drum(0.065, 0.15, 0, -0.35, 0, 'x', 22)], steel: [drum(0.04, 0.18, 0, 0, 0, 'x', 14), drum(0.03, 0.17, 0, -0.35, 0, 'x', 12)], rod: [rod([0, -0.04, -0.1], [0, -0.32, -0.08], 0.014)], rubber: [drum(0.024, 0.15, 0, -0.11, -0.095, [-0.06, 0, 0], 14)] });
    // the gun's forearm: the bore along +z. The barrels turn (a joint of their own)
    // (a cannon, not a toy of thin pipes: three thick bores in a cooling jacket, each with its own brake, and a belt of long rounds)
    put('gun', { paint: [bx(0.19, 0.2, 0.3, 0.03, 0, 0, 0.08)], iron: [drum(0.094, 0.26, 0, 0, 0.31, 'z', 32), bx(0.13, 0.13, 0.16, 0.022, 0, 0, -0.1), bx(0.07, 0.06, 0.36, 0.014, 0, 0.125, 0.2), rod([0.075, -0.1, 0.0], [0.075, -0.1, 0.42], 0.02, 14), rod([-0.075, -0.1, 0.0], [-0.075, -0.1, 0.42], 0.02, 14)], paintDk: [bx(0.18, 0.25, 0.27, 0.022, -0.185, -0.06, 0.07)],
      brass: Array.from({ length: 7 }, (_, i) => drum(0.016, 0.1, -0.09 - i * 0.004 + 0.01, 0.085 - Math.abs(i - 3) * 0.005, -0.03 + i * 0.036, 'x', 10)), rod: [rod([0.075, -0.1, 0.4], [0.075, -0.1, 0.5], 0.011, 10), rod([-0.075, -0.1, 0.4], [-0.075, -0.1, 0.5], 0.011, 10)],
      steel: bolts([[0.097, 0.065, -0.02], [0.097, -0.065, -0.02], [0.097, 0.065, 0.18], [0.097, -0.065, 0.18]], 0.015, 'x').concat([0.2, 0.26, 0.32, 0.38, 0.44].map((z) => drum(0.103, 0.022, 0, 0, z, 'z', 32))) });
    const br = [], brk = []; for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5, x = Math.cos(a) * 0.045, y = Math.sin(a) * 0.045; br.push(rod([x, y, 0], [x, y, 0.62], 0.0225, 18)); brk.push(drum(0.034, 0.05, x, y, 0.55, 'z', 20), drum(0.034, 0.05, x, y, 0.625, 'z', 20), drum(0.027, 0.03, x, y, 0.59, 'z', 18)); }
    put('barrels', { steel: br, iron: brk.concat([drum(0.083, 0.035, 0, 0, 0.17, 'z', 28), drum(0.083, 0.04, 0, 0, 0.4, 'z', 28), drum(0.024, 0.5, 0, 0, 0.25, 'z', 12)]) });
    // the other forearm: a pile of a fist, two jaws at its end
    put('fist', { paint: [bx(0.17, 0.18, 0.3, 0.035, 0, 0, 0.14)], iron: [drum(0.1, 0.09, 0, 0, 0.32, 'z', 28), bx(0.1, 0.1, 0.12, 0.02, 0, 0, -0.05)], paintDk: [bx(0.2, 0.05, 0.22, 0.014, 0, 0.1, 0.14)], steel: [drum(0.106, 0.022, 0, 0, 0.285, 'z', 28)].concat(bolts([[0.087, 0.05, 0.06], [0.087, -0.05, 0.06], [0.087, 0.05, 0.22], [0.087, -0.05, 0.22]], 0.013, 'x')), rod: mir((s) => [rod([s * 0.06, -0.1, 0.02], [s * 0.05, -0.095, 0.3], 0.013)]), rubber: mir((s) => [drum(0.022, 0.15, s * 0.06, -0.1, 0.1, 'z', 12)]) });
    put('jaw', { iron: [plate([[-0.05, 0.0], [0.05, 0.0], [0.06, 0.1], [0.05, 0.2], [0.01, 0.26], [-0.035, 0.25], [-0.01, 0.17], [-0.02, 0.09]], 0.14, 0.016, 0, 0, 0, [Math.PI / 2, 0, Math.PI / 2])], steel: [drum(0.026, 0.17, 0, 0, 0.01, 'x', 12)].concat([0.1, 0.14, 0.18].map((z) => bx(0.12, 0.018, 0.018, 0.003, 0, -0.018, z, [Math.PI / 4, 0, 0]))) });
    put('pod', { paintDk: [bx(0.2, 0.2, 0.3, 0.02, 0, 0, 0)], iron: [bx(0.21, 0.03, 0.31, 0.008, 0, 0.09, 0), bx(0.05, 0.12, 0.08, 0.01, 0, -0.14, -0.04)], red: [-1, 1].flatMap((a) => [-1, 1].map((b) => drum(0.032, 0.02, a * 0.047, b * 0.047, 0.15, 'z', 16, 0.018))), steel: [-1, 1].flatMap((a) => [-1, 1].map((b) => new THREE.TorusGeometry(0.038, 0.006, 6, 20).translate(a * 0.047, b * 0.047, 0.151))) });
    // inside: the bar before the knees with its instruments; a post of the cage; the crossbar with a lamp
    put('dash', { paint: [plate([[-0.3, -0.06], [0.3, -0.06], [0.26, 0.05], [0.12, 0.075], [-0.12, 0.075], [-0.26, 0.05]], 0.05, 0.012, 0, 0, 0, [-0.5, 0, 0])], paintDk: [rod([-0.9, -0.05, -0.02], [0.9, -0.05, -0.02], 0.022, 14)], iron: mir((s) => [drum(0.036, 0.03, s * 0.09, 0.03, 0.022, [Math.PI / 2 - 0.5, 0, 0], 24), bx(0.05, 0.03, 0.05, 0.008, s * 0.2, 0.012, 0.03)]).concat([bx(0.05, 0.02, 0.012, 0.004, 0, 0.0, 0.038, [-0.5, 0, 0])]), dial: mir((s) => [drum(0.03, 0.006, s * 0.09, 0.037, 0.036, [Math.PI / 2 - 0.5, 0, 0], 24)]), steel: bolts([[0.235, -0.01, 0.034], [-0.235, -0.01, 0.034], [0.25, 0.022, 0.018], [-0.25, 0.022, 0.018]], 0.008, [Math.PI / 2 - 0.5, 0, 0]).concat(mir((s) => [new THREE.TorusGeometry(0.034, 0.004, 6, 28).rotateX(-0.5).translate(s * 0.09, 0.037, 0.036)])) });
    put('needle', { red: [bx(0.003, 0.024, 0.002, 0.0006, 0, 0.009, 0)] });
    put('light', { warn: [drum(0.009, 0.01, 0, 0, 0, [Math.PI / 2 - 0.5, 0, 0], 14)] });
    put('lever', { steel: [rod([0, -0.16, 0], [0, 0.0, 0], 0.009)], rubber: [drum(0.0165, 0.1, 0, 0.02, 0, 'y', 18)], red: [drum(0.013, 0.018, 0, 0.08, 0, 'y', 14)] });
    put('post', { paintDk: [pipe([[0, -0.9, 0.16], [0, -0.45, 0.03], [0, 0, 0], [0, 0.34, 0.02], [-0.03, 0.5, 0.12]], 0.02, 14)], iron: [drum(0.028, 0.05, 0, -0.12, 0.006, 'y', 16), drum(0.028, 0.03, 0, 0.27, 0.014, 'y', 16)], rubber: [pipe([[0.012, -0.5, 0.07], [0.028, -0.2, 0.03], [0.026, 0.1, 0.03], [0.012, 0.32, 0.05]], 0.007, 8)] });
    put('bar', { paintDk: [rod([-1, 0, 0], [1, 0, 0], 0.019, 14)], iron: mir((s) => [bx(0.03, 0.04, 0.045, 0.008, s * 0.16, 0.022, 0)]), brass: mir((s) => [drum(0.034, 0.05, s * 0.16, 0.055, -0.01, 'z', 20)]) });
    return (SH = S);
  }
  const part = (j, p, x, y, z) => { const g = new THREE.Group(); for (const [m, geo] of shapes()[j]) { const o = new THREE.Mesh(geo, M[m] || M.warnOk); o.castShadow = true; o.userData.m = m; g.add(o); } g.position.set(x || 0, y || 0, z || 0); if (p) p.add(g); return g; };
  // the whole machine, as seen from outside
  function build(o) {
    mats(); const root = new THREE.Group(), J = {}, HY = 0.75;
    J.hips = part('hips', root, 0, HY, 0); J.torso = part('torso', J.hips, 0, 0.09, 0);
    J.legs = [-1, 1].map((s) => { const hip = part('thigh', J.hips, s * 0.37, 0, -0.06), kn = part('shin', hip, 0, -0.35, 0), an = part('foot', kn, 0, -0.31, 0); return { hip, kn, an, s }; });
    J.shR = part('upper', J.torso, -0.6, 0.7, -0.1); J.elR = part('gun', J.shR, 0, -0.35, 0); J.brl = part('barrels', J.elR, 0, 0, 0.36); J.muz = new THREE.Object3D(); J.muz.position.set(0, 0, 1.04); J.elR.add(J.muz);
    J.shL = part('upper', J.torso, 0.6, 0.7, -0.1); J.elL = part('fist', J.shL, 0, -0.35, 0); J.jaw = [-1, 1].map((s) => { const j = part('jaw', J.elL, 0, s * 0.045, 0.35); j.scale.y = s; return j; });
    J.gun2 = part('gun', J.torso, 0.42, 0.98, -0.05); J.brl2 = part('barrels', J.gun2, 0, 0, 0.36); J.muz2 = new THREE.Object3D(); J.muz2.position.set(0, 0, 1.04); J.gun2.add(J.muz2); J.gun2.scale.setScalar(0.8);
    J.pods = [part('pod', J.torso, 0.17, 1.0, -0.42), part('pod', J.torso, -0.17, 1.0, -0.42)]; for (const q of J.pods) q.rotation.x = -0.35;
    if (o && o.shadow === false) root.traverse((m) => { if (m.isMesh) m.castShadow = false; });
    return { root, J, walk: 0, sl: -1, slams: null, up: 0, spin: 0, seen: 0, HY };
  }
  ER.build = build; ER.shapes = shapes; ER.mats = mats;
  // set the machine as it stands: s { in (0..1 of the climb), pitch, sp, fwd, air, low, fire, slams, spin, jolt, twin, pod }
  const SW = (t) => { const S = N.slam; return t < 0 ? 0 : t < S.hit - 0.09 ? ease(t / (S.hit - 0.09)) : t < S.hit ? 1 - 2 * ((t - S.hit + 0.09) / 0.09) : t < S.hit + 0.18 ? -1 : -1 + ease((t - S.hit - 0.18) / (S.free - S.hit - 0.18)); };
  function set(m, s, dt) {
    const J = m.J, k = Math.min(1, dt * 14), sp = s.sp || 0;
    if (m.slams === null) m.slams = s.slams | 0; if ((s.slams | 0) !== m.slams) { m.slams = s.slams | 0; m.sl = 0; } if (m.sl >= 0) { m.sl += dt; if (m.sl > N.slam.free) m.sl = -1; }
    if (s.walk !== undefined) m.walk = s.walk; else if (sp > 0.6) m.walk += dt * (0.9 + sp * 0.2) * Math.PI;
    const st = s.air ? 0 : Math.min(1, sp / 4), ph = m.walk, bob = Math.abs(Math.sin(ph)) * 0.035 * st, low = (m.low = lerp(m.low || 0, s.low ? 1 : 0, k)), up = s.in === undefined ? 1 : ease(s.in), sw = SW(m.sl), dir = s.fwd === undefined ? 1 : s.fwd;
    J.hips.position.y = m.HY - 0.05 - bob - low * 0.2 - (1 - up) * 0.42 - (s.air ? -0.02 : 0); J.torso.rotation.set((0.05 + st * 0.05) + (sw > 0 ? -0.16 * sw : 0.3 * -sw), Math.sin(ph) * 0.05 * st + sw * 0.25, Math.sin(ph) * 0.03 * st + (s.jolt || 0) * 0.06 * Math.sin(now() * 40));
    J.legs.forEach((l, i) => { const a = Math.sin(ph + (i ? Math.PI : 0)), lift = Math.max(0, Math.cos(ph + (i ? Math.PI : 0))), bend = 0.36 + low * 0.7 + (1 - up) * 0.95 + (s.air ? 0.35 + i * 0.25 : 0), h = -bend - a * 0.42 * st * dir - lift * 0.22 * st, kn = bend * 2 - 0.06 + lift * 0.5 * st; l.hip.rotation.x = lerp(l.hip.rotation.x, h, k * 1.4 > 1 ? 1 : k * 1.4); l.kn.rotation.x = lerp(l.kn.rotation.x, kn, k * 1.4 > 1 ? 1 : k * 1.4); l.an.rotation.x = -(l.hip.rotation.x + l.kn.rotation.x) + (s.air ? 0.3 : 0); l.hip.rotation.z = l.s * 0.05; });
    // the gun's arm looks where the rider looks; the other hangs ready, goes up over the head and comes down before the feet
    const pit = clamp(s.pitch || 0, -0.9, 0.9), rk = s.fire ? (Math.random() - 0.5) * 0.03 : 0, tx = J.torso.rotation.x, fold = (1 - up) * 1.1;
    J.shR.rotation.set(-0.25 + fold * 0.4, 0, -0.1); J.elR.rotation.set(0.25 - pit - tx - fold + rk, 0.06, 0); J.elR.position.z = s.fire ? -0.05 * Math.random() : 0; J.brl.rotation.z = J.brl2.rotation.z = s.spin || 0;
    if (sw >= 0) { J.shL.rotation.set(lerp(-0.3 + fold * 0.4, -2.75, sw), 0, lerp(0.12, 0.05, sw)); J.elL.rotation.set(lerp(0.15 - fold, -0.35, sw), lerp(-0.12, -0.5, sw), 0); } else { const q = -sw; J.shL.rotation.set(lerp(-0.3, -0.95, q), 0, lerp(0.12, -0.12, q)); J.elL.rotation.set(lerp(0.15, 0.75, q), -0.3, 0); }
    const jw = sw > 0.05 ? 0.05 : 0.28 + 0.06 * Math.sin(now() * 1.7); J.jaw[0].rotation.x = jw; J.jaw[1].rotation.x = -jw;
    J.gun2.visible = !!s.twin; J.gun2.rotation.set(-pit - tx, 0, 0); if (!J.fl) J.fl = [J.muz, J.muz2].filter(Boolean).map((q) => { const f = burstOf(); q.add(f); return f; }); J.fl.forEach((f, i) => { f.visible = !!s.fire && Math.random() < 0.6 && (!i || !!s.twin); if (f.visible) blink(f, 0.7); }); for (const q of J.pods) q.visible = !!s.pod;
  }
  // the flame at the muzzle: the guns' own picture of it (weapons.js), four of them, turned any way
  let fmap; function burstOf() {
    if (fmap === undefined) { const s = G.weapons.vmScene && G.weapons.vmScene.children.find((c) => c.isSprite && c.material.map && c.material.map.repeat.x === 0.5); fmap = s ? s.material.map : G.Tex.spr.flame1; }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fmap, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.visible = false; return s;
  }
  function blink(s, z) { const k = Math.floor(Math.random() * 4); if (fmap.repeat.x === 0.5) fmap.offset.set((k % 2) * 0.5, Math.floor(k / 2) * 0.5); s.material.rotation = Math.random() * 6.28; s.scale.setScalar(z * (1.1 + Math.random() * 0.6)); }
  // ---- worn by a figure (its root carries the size and the way it faces) ----
  let mine = null;
  // the rider: sat in the tub, a hand on each lever
  function sit(J, dt, st) {
    // (the figure's own walk is set anew each frame before this: how far it is out of that is kept here, nought to one)
    const S = J._sit || (J._sit = { k: 0, at: -9, w: 0 }), t = now(); if (t - S.at > 0.3) S.k = S.w = 0; S.at = t; S.k = Math.min(1, S.k + dt * 5); S.w = lerp(S.w, st.slam ? 0.5 : 0, Math.min(1, dt * 14));
    const k = ease(S.k), q = J.body, r = (g, x, y, z) => { g.rotation.x = lerp(g.rotation.x, x, k); g.rotation.y = lerp(g.rotation.y, y, k); g.rotation.z = lerp(g.rotation.z, z, k); };
    q.position.y = lerp(q.position.y, 0.97 - (st.low ? 0.2 : 0) - (1 - (st.in === undefined ? 1 : ease(st.in))) * 0.3, k); r(q, 0, 0, 0); if (J.chest) r(J.chest, 0.04, 0, 0);
    J.legs.forEach((l, i) => { r(l.hip, -1.02, 0, (i ? 1 : -1) * 0.05); r(l.kn, 1.05, 0, 0); }); const w = S.w; J.arms.forEach((a, i) => { r(a.sh, -0.62 - (i ? 0 : w * 0.5), 0, (i ? 1 : -1) * -0.02); r(a.el, -0.72 + (i ? 0 : w), 0, 0); });
  }
  ER.pose = function (J, p, dt) {
    if (!ER.riding()) { if (mine) mine.root.visible = false; return false; }
    const r = R, f = p.forward().setY(0).normalize(), root = G.avatar.root; if (!root) return false;
    if (!mine) mine = build(); if (mine.root.parent !== root) { root.add(mine.root); mine.root.position.z = 0.08; } mine.root.visible = true;
    const s = { in: 1 - Math.max(0, r.in) / N.in, pitch: p.pitch, sp: p.speedH || 0, fwd: (p.vel.x * f.x + p.vel.z * f.z) < -0.3 ? -1 : 1, air: !p.grounded, low: p.crouching, fire: r.fire > 0, slams: r.slams, spin: r.spin, jolt: r.jolt, twin: !!r.m.x_twin, pod: !!r.m.x_pod, walk: r.walk, slam: r.st >= 0 };
    set(mine, s, dt); sit(J, dt, s); if (J.gun) J.gun.visible = false; if (J.gH && J.gH.w) J.gH.w.visible = false; if (J.hold) J.hold.visible = false; hidden = J;
    return true;
  };
  let hidden = null; ER.unpose = () => { if (!hidden || ER.riding()) return; const J = hidden; hidden = null; if (J.gH && J.gH.w) J.gH.w.visible = true; if (J.hold) J.hold.visible = true; };

  // ================================================================ in a shared game: what is said of it, and the others' as drawn from that
  const f2 = (v) => +v.toFixed(2);
  ER.word = function () {
    const o = []; if (R) o.push(1, f2(1 - Math.max(0, R.in) / N.in), f2(R.hp / R.max), R.fire > 0 ? 1 : 0, R.slams & 255, (R.m.x_twin ? 1 : 0) | (R.m.x_pod ? 2 : 0) | (R.m.x_burn ? 4 : 0)); else if (said && now() - said.at < 0.7) o.push(said.how === 'broken' ? 3 : 2); else o.push(0);
    if (!BOT) return o[0] ? [o] : undefined; const b = BOT; return [o, [f2(b.pos.x), f2(b.pos.y), f2(b.pos.z), f2(b.yaw), f2(b.pitch), b.fire > 0 ? 1 : 0, b.slams & 255, (b.r.m.x_twin ? 1 : 0) | (b.r.m.x_pod ? 2 : 0) | (b.r.m.x_burn ? 4 : 0), f2(b.sp)]];
  };
  const num = (a, n) => Array.isArray(a) && a.length >= n && a.every((v) => Number.isFinite(v));
  // a team-mate's figure (js/coop/body.js, each frame). True: it sits in the machine, and is posed
  ER.other = function (rp, B, J, dt) {
    const w = Array.isArray(rp.rb) ? rp.rb : null, o = w && num(w[0], 1) ? w[0] : null, b = w && num(w[1], 9) ? w[1] : null, on = o && o[0] === 1 && o.length >= 6 && !rp.dead;
    if (b) { const id = 'o' + rp.id; alone(id, V(b[0], b[1], b[2]), b[3], { pitch: b[4], fire: !!b[5], slams: b[6], twin: !!(b[7] & 1), pod: !!(b[7] & 2), burn: !!(b[7] & 4), sp: b[8] }, dt); far(figs.get(id), figs.get(id).root.position, b[3], b[4], !!b[5], !!(b[7] & 4), b[6], dt); }
    let m = B.robot; const was = m && m.on;
    if (!on) { if (was) { m.on = false; m.root.visible = false; const at = rp.pos.clone(), bad = o && o[0] === 3; snd(bad ? 'broken' : 'out', at); hands(J, B, true); } return false; }
    if (!m) { m = B.robot = build(); B.root.add(m.root); m.root.position.z = 0.08; } if (!was) { m.on = true; m.root.visible = true; m.slams = null; m.fs = o[4]; m.gt = 0; if (o[1] < 0.6) snd('in', rp.pos.clone()); }
    const f = V(-Math.sin(rp.yaw), 0, -Math.cos(rp.yaw)), sp = Math.hypot(rp.vel.x, rp.vel.z); m.spin += dt * (o[3] ? 21 : 0);
    const s = { in: o[1], pitch: rp.pitch, sp, fwd: rp.vel.x * f.x + rp.vel.z * f.z < -0.3 ? -1 : 1, air: !rp.gnd, low: rp.cr, fire: !!o[3], slams: o[4], spin: m.spin, twin: !!(o[5] & 1), pod: !!(o[5] & 2), slam: m.sl >= 0 }, w0 = m.walk;
    set(m, s, dt); sit(J, dt, s); hands(J, B, false); if (Math.floor(w0 / Math.PI) !== Math.floor(m.walk / Math.PI) && rp.gnd) snd('step', rp.pos.clone(), 0.6);
    far(m, rp.pos, rp.yaw, rp.pitch, !!o[3], !!(o[5] & 4), o[4], dt);
    if (o[2] < 0.35 && Math.random() < dt * 5) G.fx.smoke(rp.pos.clone().add(V(0, 1.8, 0)).addScaledVector(f, -0.5), 1, 0.4);
    return true;
  };
  function hands(J, B, show) { for (const g of [J.gun, J.hold, B.gun, B.wpn, B.held]) if (g && g.isObject3D) g.visible = show; }
  // the shots and the blow of a machine somewhere else
  function far(m, at, yaw, pitch, fire, hot, slams, dt) {
    if (m.fs === undefined) m.fs = slams; if (slams !== m.fs) { m.fs = slams; snd('wind', at.clone()); m.ht = N.slam.hit; } if (m.ht > 0) { m.ht -= dt; if (m.ht <= 0) snd('slam', at.clone()); }
    m.gt = (m.gt || 0) - dt; if (!fire || m.gt > 0) return; m.gt = N.gap; const cp = Math.cos(pitch), d = jit(V(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp), N.spread), mz = m.J.muz.getWorldPosition(V()), eye = at.clone().add(V(0, 2.05, 0)), h = G.world.raycast(eye, d, N.range), e = G.enemies.raycastAll(eye, d, h ? h.t : N.range, null, 0.12)[0];
    plain(() => shotFx(mz, eye.addScaledVector(d, e ? e.t : h ? h.t : N.range), hot)); snd('shot', mz, 0.85);
  }
  // ---- a machine by itself in the room ----
  const figs = new Map();
  function alone(id, pos, yaw, s, dt) {
    let m = figs.get(id); if (!m) { m = build(); m.root.name = 'engrobot'; m.root.scale.setScalar(N.k); m.root.position.copy(pos); figs.set(id, m); m.slams = s.slams | 0; }
    if (m.root.parent !== G.scene) G.scene.add(m.root); m.seen = now(); m.root.position.lerp(pos, id === 'me' ? 1 : Math.min(1, dt * 12)); m.root.rotation.y = yaw + Math.PI; m.root.visible = true;
    if (s.spin === undefined) { m.spin += dt * (s.fire ? 21 : 0); s.spin = m.spin; } set(m, s, dt); return m;
  }
  function drop(id) { const m = figs.get(id); if (!m) return; figs.delete(id); if (m.root.parent) m.root.parent.remove(m.root); }

  // ================================================================ from the seat (the hands' own scene: weapons.js vmScene; the eye at the origin, -z ahead)
  let fp = null;
  function buildFp() {
    mats(); const W = G.weapons; if (!W.vmScene || !X || !X.Geo) return null; const g = new THREE.Group(); W.vmScene.add(g); const o = { g };
    o.cab = new THREE.Group(); g.add(o.cab); o.dash = part('dash', o.cab, 0, -0.34, -0.62);
    o.ned = [-1, 1].map((s) => { const n = part('needle', o.dash, s * 0.09, 0.037, 0.0395); n.rotation.order = 'XYZ'; n.rotation.x = -0.5; return n; });
    o.lt = [-1, 0, 1].map((i) => part('light', o.dash, i * 0.022, 0.056, 0.005));
    o.lev = [-1, 1].map((s) => { const l = part('lever', o.cab, s * 0.2, -0.27, -0.5); return l; });
    o.hand = o.lev.map((l, i) => { const p = new THREE.Group(); l.add(p); p.position.y = 0.02; return G.ItemAnim && G.ItemAnim.hand ? G.ItemAnim.hand(p, i === 1, { r: 0.0165 }) : null; });
    o.post = [-1, 1].map((s) => { const q = part('post', o.cab, s * 0.55, 0, -0.62); q.scale.x = s; return q; }); o.bar = part('bar', o.cab, 0, 0.34, -0.6);
    o.arm = new THREE.Group(); g.add(o.arm); const ga = part('gun', o.arm, 0, 0, 0); ga.rotation.y = Math.PI; o.brl = part('barrels', ga, 0, 0, 0.36); o.up = part('upper', o.arm, 0, 0.0, 0.05); o.up.rotation.x = -1.15 + Math.PI;
    o.arm2 = new THREE.Group(); g.add(o.arm2); const g2 = part('gun', o.arm2, 0, 0, 0); g2.rotation.y = Math.PI; o.brl2 = part('barrels', g2, 0, 0, 0.36); o.up3 = part('upper', o.arm2, 0, 0, 0.05); o.up3.rotation.x = Math.PI + 0.35;
    o.fist = new THREE.Group(); g.add(o.fist); const fi = part('fist', o.fist, 0, 0, 0); fi.rotation.y = Math.PI; o.jaw = [-1, 1].map((s) => { const j = part('jaw', fi, 0, s * 0.045, 0.35); j.scale.y = s; return j; }); o.up2 = part('upper', o.fist, 0, 0, 0.05); o.up2.rotation.x = -1.15 + Math.PI;
    o.fl = [ga, g2].map((a) => { const s = burstOf(); s.position.set(0, 0, 1.14); a.add(s); return s; });
    for (const k of Object.keys(M)) if (M[k + 'In']) g.traverse((m) => { if (m.isMesh && m.material === M[k]) m.material = M[k + 'In']; });
    g.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; m.castShadow = false; } }); g.visible = false; o.y = o.x = 0; o.vy = 0; return o;
  }
  // (called each frame after the weapons' own: weapons.js W.update)
  ER.view = function (dt) {
    const r = R, me = P(), W = G.weapons, out = !r && outT < N.out; ER.unpose();
    if (!r && !out) { if (fp && fp.g.visible) { fp.g.visible = false; } return; }
    if (!fp) fp = buildFp(); if (!fp) return;
    const o = fp, tp = G.avatar.tpK > 0.3 || me.dead; o.g.visible = !tp; if (r && W.hidden) W.hidden(true); if (tp) return;
    const s = r || o.last || {}; if (r) o.last = r; const k = r ? 1 - Math.max(0, r.in) / N.in : 1 - outT / N.out, asp = W.vmCam ? W.vmCam.aspect : 16 / 9, hw = Math.tan(29 * Math.PI / 180), t = now(), st = me.grounded ? Math.min(1, (me.speedH || 0) / 6) : 0;
    if (r && o.was !== r) { o.was = r; o.sl = -1; o.slams = r.slams; }
    // (the walk: each foot put down goes through the seat; the look: the machine is heavy, and comes after the eye)
    const wy = Math.abs(Math.sin(s.walk || 0)), by = -0.012 * (1 - wy) * st, bxx = Math.sin(s.walk || 0) * 0.008 * st, dy = me.yaw - (o.py === undefined ? me.yaw : o.py), dp = me.pitch - (o.pp === undefined ? me.pitch : o.pp); o.py = me.yaw; o.pp = me.pitch;
    o.x = U.damp(o.x, clamp(Math.abs(dy) < 1 ? dy / Math.max(dt, 0.004) * 0.012 : 0, -0.05, 0.05), 9, dt); o.y = U.damp(o.y, clamp(dp / Math.max(dt, 0.004) * -0.01, -0.03, 0.03) + clamp(me.vel.y * -0.003, -0.03, 0.03), 9, dt);
    const j = s.jolt || 0, jx = Math.sin(t * 61) * j * 0.012, jy = Math.sin(t * 73) * j * 0.012, a = (d) => ease((k - d) / (1 - 0.38));
    o.cab.position.set(jx, by * 0.5 + jy, 0); o.cab.rotation.z = o.x * 0.25;
    const xe = hw * 0.62 * asp, k0 = a(0), k1 = a(0.12), k2 = a(0.3); o.dash.position.set(0, -0.345 - (1 - k0) * 0.3, -0.62);
    o.post.forEach((p, i) => { const q = i ? 1 : -1; p.position.set(q * (xe * 0.965 + (1 - k0) * 0.3), 0, -0.62); }); o.bar.position.set(0, hw * 0.6 * 0.985 + (1 - k1) * 0.3, -0.6);
    o.lev.forEach((l, i) => { const q = i ? 1 : -1, pull = i ? (s.fire > 0 ? 0.05 : 0) : o.sl >= 0 ? -0.45 * SW(o.sl) : 0; l.position.set(q * 0.185, -0.275 - (1 - k1) * 0.32, -0.5); l.rotation.set(0.12 + pull + o.y * 2, 0, -q * 0.05 + o.x * 1.5); });
    o.hand.forEach((h) => { if (h && G.ItemAnim.aim) G.ItemAnim.aim(h); });
    // the needles: health on one, time on the other
    const hp = s.max ? s.hp / s.max : 0, tm = s.T ? s.t / s.T : 0; o.ned.forEach((n, i) => { n.rotation.z = U.damp(n.rotation.z, 2.1 - 4.2 * (i ? tm : hp), 10, dt); });
    const bad = hp < 0.35; o.lt.forEach((l, i) => { const m = bad ? (Math.floor(t * 5) % 2 ? M.warnNo : M.ironIn) : hp > i * 0.33 + 0.02 ? M.warnOk : M.ironIn; if (l.children[0].material !== m) l.children[0].material = m; });
    // the gun's arm
    const kk = s.kick || 0, rs = () => (Math.random() - 0.5) * 0.006 * kk, one = !s.m || !s.m.x_twin || s.side > 0;
    o.arm.position.set(xe * 0.93 * 0.62 + 0.08 - o.x * 0.7 + bxx + rs(), -0.35 + by + o.y - (1 - k2) * 0.5 + rs() + jy, -0.62 + (one ? kk * 0.06 : 0)); o.arm.rotation.set(0.05 + (1 - k2) * -0.9 + o.y, 0.1 + o.x * 0.8, 0.04); o.brl.rotation.z = o.brl2.rotation.z = s.spin || 0;
    o.arm2.visible = !!(s.m && s.m.x_twin); o.arm2.scale.setScalar(0.8); o.arm2.position.set(-xe * 0.66 - o.x * 0.7 + bxx, 0.27 + by * 0.6 + o.y + (1 - k2) * 0.4, -0.75 + (one ? 0 : kk * 0.06)); o.arm2.rotation.set(-0.05 + o.y, -0.1 + o.x * 0.8, 0);
    o.fl.forEach((f, i) => { const on = kk > 0.45 && (i ? !one : one); f.visible = on; if (on) blink(f, 0.36); });
    // the other: hangs at the side, up over the eye, and down before it
    if (r && r.slams !== o.slams) { o.slams = r.slams; o.sl = 0; } if (o.sl >= 0) { o.sl += dt; if (o.sl > N.slam.free) o.sl = -1; }
    const sw = SW(o.sl), up = Math.max(0, sw), dn = Math.max(0, -sw), fx = -(xe * 0.93 * 0.62 + 0.09);
    o.fist.position.set(lerp(lerp(fx, -0.17, up), -0.13, dn) - o.x * 0.7 + bxx, lerp(lerp(-0.37, 0.2, up), -0.36, dn) + by + o.y - (1 - k2) * 0.5 + jy, lerp(lerp(-0.62, -0.62, up), -0.98, dn)); o.fist.rotation.set(lerp(lerp(0.05, 0.95, up), -0.75, dn) - (1 - k2) * 0.9 + o.y, -0.12 + 0.05 * up + o.x * 0.8, lerp(-0.05, 0.12, up));
    const jw = sw !== 0 ? 0.04 : 0.26 + 0.05 * Math.sin(t * 1.7); o.jaw[0].rotation.x = jw; o.jaw[1].rotation.x = -jw;
  };
  // the shaders made before it is first climbed into (warmup.js, with the hands' other things)
  ER.warm = function () { const g = new THREE.Group(); mats(); for (const k of ['paint', 'paintDk', 'red', 'iron', 'steel', 'rod', 'rubber', 'seat', 'brass', 'dial', 'lamp', 'hot', 'warnOk', 'warnNo', 'scrap', 'scrapDk', 'paintIn', 'paintDkIn', 'redIn', 'ironIn', 'steelIn', 'rubberIn', 'brassIn']) g.add(new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), M[k])); return g; };

  // ================================================================ its plate on the HUD, by your own health
  let el = null; const cls = (e, k, on) => { const c = e._c || (e._c = {}); on = !!on; if (c[k] !== on) { c[k] = on; e.classList.toggle(k, on); } }, txt = (e, v) => { if (e._t !== v) { e._t = v; e.textContent = v; } }, wid = (e, v) => { v = v.toFixed(1) + '%'; if (e._w !== v) { e._w = v; e.style.width = v; } };
  function plateEl() {
    if (el && el.isConnected) return true; const bl = document.getElementById('hud-bl'); if (!bl) return false; const m = document.documentElement.classList.contains('m'), row = (k, t) => `<span class="rb-key"><b class="rb-cap">${G.U.esc(k)}</b>${t}</span>`;
    el = document.createElement('div'); el.id = 'eng-robot'; el.innerHTML = `<div class="rb-top"><span class="rb-name">ロボット</span><b class="rb-n"></b><span class="rb-mx"></span></div><div class="rb-bar"><b class="rb-lag"></b><b class="rb-fill"></b></div>${m ? `<div class="rb-keys">${row('射撃', '機関砲') + row('構え', '叩きつけ') + row('アルティメット', '降りる')}</div>` : ''}`;
    const q = (c) => el.querySelector(c); el._n = q('.rb-n'); el._mx = q('.rb-mx'); el._fill = q('.rb-fill'); el._lag = q('.rb-lag'); bl.appendChild(el); return true;
  }
  // (what stands in the weapon's place meanwhile: nuihud.js refreshWeapon, mobilehud.js gunTick)
  const gunShape = (y) => `<path d="M4 ${y + 6}h40v-6h44v6h8v32h-8v6h-52v8h-26v-12h-6zM99 ${y + 3}h8v38h-8zM110 ${y + 3}h8v38h-8zM121 ${y + 3}h8v38h-8zM132 ${y + 5}h100v10h-100zM132 ${y + 17}h108v10h-108zM132 ${y + 29}h100v10h-100zM184 ${y + 2}h10v40h-10zM236 ${y + 3}h22v14h-22zM243 ${y + 15}h19v14h-19zM236 ${y + 27}h22v14h-22z"/>`;
  ER.gunName = () => '機関砲'; ER.spread = N.spread;
  ER.gunArt = () => `<svg class="nh-si rb-gun" viewBox="0 0 264 104" fill="#F4EFE4">${R && R.m.x_twin ? gunShape(2) + gunShape(54) : gunShape(28)}</svg>`;
  G.weapons.standIns.push({ id: 'robot', on: () => ER.riding(), name: () => ER.gunName(), icon: () => ER.gunIcon, art: () => ER.gunArt(), slots: '<div class="wslot rb-sl"><b>右クリック</b><span class="nh-none">叩きつけ</span></div>' });
  let rode = false;
  ER.hud = function () {
    const r = R, hud = document.getElementById('hud'); if (!!r !== rode) { rode = !!r; if (hud) hud.classList.toggle('nh-ride', rode); if (G.ui.refreshWeapon) G.ui.refreshWeapon(); }
    if (hud && !!hud._rbS !== !!(r && r.st >= 0)) { hud._rbS = !!(r && r.st >= 0); hud.classList.toggle('rb-slam', hud._rbS); }
    // (the time it has left: the arc on the right of the sights, a wider one than the gun's and the pack's)
    const ta = ER._arc && ER._arc.isConnected ? ER._arc : r && hud && G.Sights ? (ER._arc = G.Sights.make('robot-time', 'right')) : null;
    if (ta) { G.Sights.on(ta, 'on', !!r); if (r) { G.Sights.set(ta, r.t / r.T); G.Sights.on(ta, 'low', r.t < 3); } }
    if (!r) { if (el) cls(el, 'on', false); return; } if (!plateEl()) return;
    const h = r.hp / r.max; if (!el._c || !el._c.on) { el._lk = h; } cls(el, 'on', true); cls(el, 'low', h < 0.35); el._lk = Math.max(h, (el._lk || h) - 0.006);
    const hk = G.ui.hpK || 1; txt(el._n, String(Math.ceil(r.hp * hk))); txt(el._mx, '/ ' + Math.round(r.max * hk)); // (hpK: ten times, in a bout, as your own HP is shown)
    wid(el._fill, h * 100); wid(el._lag, el._lk * 100);
  };

  // ================================================================ its sounds: iron, oil under pressure, small motors
  G.sfx.robot = function (what, pos, v) {
    const S = G.sfx, mk = S.make; if (!mk) return; v = v === undefined ? 1 : v;
    const clang = (k, t, g, s) => { for (const [f, q, d] of [[214, 0.6, 0.22], [532, 0.42, 0.16], [1180, 0.26, 0.11], [2460, 0.13, 0.07]]) k.tn({ t, f0: k.vr(f * s, 0.05), f1: f * s * 0.985, d, g: q * g, a: 0.001 }); k.nz({ t, buf: 'pink', f: [['lowpass', 2400]], g: 0.6 * g, d: 0.03 }); };
    const servo = (k, t, a, b, d, g) => { k.tn({ t, type: 'sawtooth', f0: a, f1: b, fd: d, g: 0.1 * g, a: 0.03, d, lp: 1500 }); k.nz({ t, buf: 'pink', f: [['bandpass', a * 6, 3, b * 6, d]], g: 0.16 * g, a: 0.04, d }); };
    const hiss = (k, t, d, g) => k.nz({ t, buf: 'white', f: [['highpass', 2600]], g: 0.3 * g, a: 0.01, d });
    const thud = (k, t, g, f) => { k.tn({ t, type: 'triangle', f0: f || 92, f1: 34, fd: 0.09, g, a: 0.001, d: 0.2 }); k.nz({ t, buf: 'brown', f: [['lowpass', 500]], g: g * 0.8, d: 0.09 }); };
    if (what === 'in') mk(pos, 1.3, 0.62, (k) => { servo(k, k.t, 90, 260, 0.5, 1); clang(k, k.t + 0.16, 0.4, 1.1); clang(k, k.t + 0.36, 0.45, 0.95); thud(k, k.t + 0.5, 0.7); servo(k, k.t + 0.5, 240, 120, 0.26, 0.8); clang(k, k.t + 0.72, 0.7, 0.8); hiss(k, k.t + 0.76, 0.3, 0.9); });
    else if (what === 'ready') mk(pos, 0.6, 0.4, (k) => { servo(k, k.t, 60, 150, 0.4, 1.2); k.tn({ t: k.t + 0.03, f0: 880, f1: 880, d: 0.06, g: 0.1 }); k.tn({ t: k.t + 0.13, f0: 1175, f1: 1175, d: 0.09, g: 0.1 }); });
    else if (what === 'out') mk(pos, 0.8, 0.55, (k) => { hiss(k, k.t, 0.4, 1.2); clang(k, k.t + 0.05, 0.5, 0.9); servo(k, k.t + 0.05, 220, 80, 0.4, 0.9); thud(k, k.t + 0.34, 0.6); });
    else if (what === 'broken') mk(pos, 1.6, 0.85, (k) => { thud(k, k.t, 1.1, 120); clang(k, k.t, 1, 0.7); clang(k, k.t + 0.13, 0.6, 1.2); clang(k, k.t + 0.3, 0.4, 0.95); clang(k, k.t + 0.52, 0.25, 1.4); servo(k, k.t + 0.05, 300, 40, 0.9, 1.4); hiss(k, k.t + 0.1, 0.9, 1); });
    // (one round of the cannon: the recorded shot of a heavy gun pitched far down, and under it a blow one feels, the breech's iron, the mouth's blast. Ten a second: all short)
    else if (what === 'shot') {
      S.gun('lmg', pos ? { pos, vol: 0.75 * v, pitch: 0.66 } : { id: UL, vol: 0.9 * v, pitch: 0.66 });
      mk(pos, 0.2, 0.78 * v, (k) => {
        k.tn({ type: 'triangle', f0: k.vr(128, 0.05), f1: 40, fd: 0.05, g: 1.05, a: 0.001, d: 0.12 }); k.tn({ f0: k.vr(62, 0.04), f1: 34, fd: 0.07, g: 0.75, a: 0.002, d: 0.14 });
        k.nz({ buf: 'brown', f: [['lowpass', 620, 0.7, 140, 0.1]], g: 1.25, a: 0.001, d: 0.11 }); k.nz({ buf: 'pink', f: [['bandpass', k.vr(1350, 0.08), 0.9, 500, 0.05]], g: 0.5, a: 0.001, d: 0.045 });
        k.tn({ t: k.t + 0.034, f0: k.vr(236, 0.04), f1: 228, g: 0.2, a: 0.001, d: 0.05 }); k.nz({ t: k.t + 0.034, buf: 'pink', f: [['bandpass', k.vr(820, 0.1), 4]], g: 0.42, a: 0.001, d: 0.035 });
      }, 0.3);
    } else if (what === 'spin') mk(pos, 0.3, 0.4, (k) => { servo(k, k.t, 70, 190, 0.22, 1.1); clang(k, k.t, 0.3, 0.7); });
    else if (what === 'rest') mk(pos, 1.1, 0.5, (k) => { servo(k, k.t, 180, 46, 0.55, 0.9); clang(k, k.t + 0.03, 0.4, 0.62); k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 420, 0.6, 90, 0.8]], g: 0.9, a: 0.01, d: 0.8 }); hiss(k, k.t + 0.25, 0.5, 0.45); }, 0.7);
    else if (what === 'step') mk(pos, 0.35, 0.34 * v, (k) => { thud(k, k.t, 0.8, 84); clang(k, k.t + 0.004, 0.16, 0.8); servo(k, k.t - 0, 150, 110, 0.12, 0.35); });
    else if (what === 'land') mk(pos, 0.6, 0.6, (k) => { thud(k, k.t, 1.1, 100); clang(k, k.t, 0.4, 0.75); hiss(k, k.t + 0.05, 0.2, 0.5); });
    else if (what === 'wind') mk(pos, 0.4, 0.5, (k) => { servo(k, k.t, 110, 330, 0.24, 1.3); hiss(k, k.t + 0.2, 0.08, 0.7); });
    else if (what === 'slam') { mk(pos, 1.0, 0.95, (k) => { thud(k, k.t, 1.2, 116); clang(k, k.t, 0.7, 0.62); k.nz({ t: k.t + 0.01, buf: 'brown', f: [['lowpass', 900, 0.6, 110, 0.6]], g: 0.9, a: 0.004, d: 0.6 }); for (let i = 0; i < 7; i++) k.nz({ t: k.t + 0.2 + Math.random() * 0.5, buf: 'pink', f: [['bandpass', k.vr(1200, 0.5), 3]], g: 0.06, d: 0.04 }); hiss(k, k.t + 0.12, 0.16, 0.5); }); }
    else if (what === 'hit') mk(pos, 0.4, 0.5 * v, (k) => clang(k, k.t, 0.9, k.vr(1.05, 0.12)));
    else if (what === 'warn') mk(pos, 0.7, 0.35, (k) => { for (let i = 0; i < 3; i++) k.tn({ t: k.t + i * 0.18, type: 'square', f0: 740, f1: 740, d: 0.09, g: 0.12, lp: 2200 }); });
    else if (what === 'pod') mk(pos, 0.5, 0.4, (k) => { k.nz({ buf: 'pink', f: [['bandpass', 700, 0.8, 2600, 0.3]], g: 0.7, a: 0.01, d: 0.32 }); thud(k, k.t, 0.4, 140); });
  };

  // ---------------- its drawings (icons.js's own way of layers, 512 x 512), and what only 技師 can make use of ----------------
  if (G.Icons && G.Icons.def) {
    const IC = G.Icons, r = (x, y, w, h, q) => { q = Math.min(q || 0, w / 2, h / 2); return q ? `M${x + q} ${y}h${w - 2 * q}a${q} ${q} 0 0 1 ${q} ${q}v${h - 2 * q}a${q} ${q} 0 0 1 ${-q} ${q}h${2 * q - w}a${q} ${q} 0 0 1 ${-q} ${-q}v${2 * q - h}a${q} ${q} 0 0 1 ${q} ${-q}Z` : `M${x} ${y}h${w}v${h}h${-w}Z`; };
    const o = (x, y, q) => `M${x - q} ${y}a${q} ${q} 0 1 0 ${2 * q} 0a${q} ${q} 0 1 0 ${-2 * q} 0Z`, g = (...p) => { let s = `M${p[0]} ${p[1]}`; for (let i = 2; i < p.length; i += 2) s += `L${p[i]} ${p[i + 1]}`; return s + 'Z'; }, l = (d, c, m) => Object.assign({ d, c }, m || {}), ev = (d, c) => l(d, c, { ev: 1 });
    const YE = '#d09a30', YL = '#f4cc68', YD = '#8e6218', IR = '#5a626a', ID = '#343a40', ST = '#b8c0c8', SL = '#e2e8ec';
    const flame = (x, y, s) => { const p = (a, b) => `${Math.round(x + a * s)} ${Math.round(y + b * s)}`; return [l(`M${p(0, -100)}C${p(24, -58)} ${p(66, -40)} ${p(62, 18)}C${p(60, 62)} ${p(30, 86)} ${p(0, 86)}C${p(-32, 86)} ${p(-62, 60)} ${p(-60, 16)}C${p(-58, -16)} ${p(-36, -26)} ${p(-34, -58)}C${p(-16, -46)} ${p(-8, -66)} ${p(0, -100)}Z`, '#e4581c'), l(`M${p(2, -34)}C${p(14, -8)} ${p(36, 6)} ${p(34, 36)}C${p(32, 62)} ${p(16, 76)} ${p(0, 76)}C${p(-18, 76)} ${p(-34, 60)} ${p(-32, 34)}C${p(-28, 10)} ${p(-6, 0)} ${p(2, -34)}Z`, '#ffc04a'), l(`M${p(0, 18)}C${p(12, 34)} ${p(16, 42)} ${p(14, 54)}C${p(10, 72)} ${p(-10, 72)} ${p(-14, 54)}C${p(-14, 42)} ${p(-8, 34)} ${p(0, 18)}Z`, '#fff4c8')]; };
    const cog = (x, y, a, b, n) => { const p = []; for (let i = 0; i < n * 4; i++) { const t = (i + 0.5) / (n * 4) * TAU, q = i % 4 < 2 ? b : a; p.push(Math.round(x + Math.cos(t) * q), Math.round(y + Math.sin(t) * q)); } return g(...p); };
    const star = (x, y, a, b, n) => { const p = []; for (let i = 0; i < n * 2; i++) { const t = i / (n * 2) * TAU - Math.PI / 2, q = i % 2 ? a : b * (i % 4 ? 0.86 : 1); p.push(Math.round(x + Math.cos(t) * q), Math.round(y + Math.sin(t) * q)); } return g(...p); };
    // its face: the cage with its two lamps over a guard of plate (dx, dy, k: where and how large)
    const face = (dx, dy, k) => { const X2 = (v) => Math.round(dx + v * k), rr = (x, y, w, h, q) => r(X2(x), Math.round(dy + y * k), Math.round(w * k), Math.round(h * k), Math.round((q || 0) * k)), oo = (x, y, q) => o(X2(x), Math.round(dy + y * k), Math.round(q * k)), gg = (...p) => g(...p.map((v, i) => (i % 2 ? Math.round(dy + v * k) : X2(v))));
      return [l(gg(-120, -10, -92, -118, 92, -118, 120, -10, 96, -10, 74, -94, -74, -94, -96, -10), IR), l(rr(-84, -98, 168, 92, 14), ID), l(oo(0, -46, 34), '#caa27c'), l(gg(-38, -52, -30, -86, 30, -86, 38, -52), '#b8862e'), l(rr(-34, -56, 68, 20, 9), '#8fd0e8'), l(gg(-136, -14, 136, -14, 122, 78, 74, 112, -74, 112, -122, 78), YE), l(gg(-136, -14, 136, -14, 132, 10, -132, 10), YL), l(rr(-52, 32, 104, 44, 8), YD), l([-36, -14, 8, 30].map((x) => rr(x - 4, 38, 10, 32, 3)).join(''), ID), l(oo(-62, -120, 25) + oo(62, -120, 25), '#8a6a30'), l(oo(-62, -120, 17) + oo(62, -120, 17), '#fff2b8')]; };
    const D = {
      ult: [l(r(176, 356, 52, 100, 10) + r(284, 356, 52, 100, 10), YD), l(g(148, 444, 236, 444, 236, 492, 132, 492) + g(276, 444, 364, 444, 380, 492, 276, 492), ID), l(r(200, 334, 112, 46, 10), IR), l(r(66, 196, 62, 62, 28) + r(384, 196, 62, 62, 28), ID), l(r(72, 244, 52, 92, 12) + r(388, 244, 52, 92, 12), YE), l(g(60, 326, 136, 326, 130, 392, 66, 392), YD), l(g(62, 388, 90, 388, 86, 446, 104, 468, 80, 470, 58, 436) + g(134, 388, 106, 388, 110, 446, 92, 468, 116, 470, 138, 436), ST), l(r(378, 326, 72, 62, 10), YD), l(r(386, 384, 16, 100, 4) + r(406, 384, 16, 106, 4) + r(426, 384, 16, 100, 4), ST), l(r(380, 416, 68, 14, 4), ID)].concat(face(256, 226, 1.06)),
      x_plate: [l(g(256, 34, 440, 92, 420, 300, 256, 478, 92, 300, 72, 92), YD), l(g(256, 58, 416, 108, 398, 290, 256, 446, 114, 290, 96, 108), YE), l(g(256, 58, 256, 446, 114, 290, 96, 108), YL, { i: 1 }), l(g(256, 128, 346, 156, 336, 262, 256, 350, 176, 262, 166, 156), IR), l(g(256, 148, 256, 326, 192, 256, 184, 170), ST), l([[128, 138], [384, 138], [150, 272], [362, 272], [256, 404], [256, 90]].map(([x, y]) => o(x, y, 13)).join(''), SL)],
      x_arm: [l(o(116, 118, 62), ID), l(o(116, 118, 34), ST), l(g(96, 150, 164, 88, 318, 210, 256, 280), YE), l(g(164, 88, 318, 210, 298, 232, 146, 106), YL), l(o(292, 250, 50), ID), l(o(292, 250, 26), ST), l(g(262, 284, 334, 226, 408, 300, 342, 366), YD), l(g(396, 288, 470, 300, 484, 388, 430, 452, 440, 384, 416, 352, 372, 344), ST), l(g(336, 356, 328, 430, 404, 478, 472, 470, 404, 440, 392, 404, 394, 362), ST), l(g(396, 288, 470, 300, 474, 324, 412, 318), SL)],
      x_burn: [l(r(52, 286, 150, 130, 16), YE), l(r(52, 286, 150, 32, 12), YL), l(r(188, 300, 34, 102, 8), ID), l(r(216, 306, 170, 22, 6) + r(216, 340, 178, 22, 6) + r(216, 374, 170, 22, 6), ST), l(r(216, 308, 170, 7) + r(216, 342, 178, 7) + r(216, 376, 170, 7), SL), l(r(300, 298, 26, 106, 6), ID)].concat(flame(392, 210, 1.5)),
      x_flame: [l(g(34, 372, 142, 264, 196, 318, 88, 426), YE), l(g(34, 372, 142, 264, 160, 282, 52, 390), YL), l(g(134, 274, 172, 236, 226, 290, 188, 328), ID), l(g(172, 256, 196, 214, 250, 268, 206, 290), ST), l('M214 268C250 210 268 120 352 60C348 112 380 116 398 84C414 122 446 130 470 104C486 188 436 238 456 282C420 270 412 312 424 344C360 330 306 306 214 268Z', '#e4581c'), l('M232 258C286 220 292 162 342 124C344 158 374 164 394 146C410 188 392 226 396 262C366 252 352 276 356 298C312 292 276 280 232 258Z', '#ffb03a'), l('M262 252C304 232 314 204 346 186C358 214 344 236 340 262C316 266 288 262 262 252Z', '#fff0b8')],
      x_eject: [l(r(150, 226, 178, 44, 16), '#6a4630'), l(g(150, 90, 206, 78, 226, 236, 166, 246), '#8a5e40'), l(r(144, 60, 56, 44, 14), '#a87850'), l(r(168, 270, 22, 60) + r(288, 270, 22, 60), IR), l(r(140, 326, 198, 24, 8), ID), l(o(238, 118, 34), '#caa27c'), l('M206 152C262 146 280 190 276 232L206 232Z', '#5c6a4e'), l(g(376, 60, 456, 156, 410, 156, 410, 330, 342, 330, 342, 156, 296, 156), '#7ed06a'), l(g(376, 60, 376, 330, 342, 330, 342, 156, 296, 156), '#b8f09c')].concat(flame(190, 424, 0.72), flame(288, 424, 0.72)),
      x_salv: [ev(cog(206, 218, 122, 162, 9) + o(206, 218, 56), ST), ev(o(206, 218, 98) + o(206, 218, 70), SL), ev(cog(366, 366, 74, 104, 8) + o(366, 366, 34), YE), ev(o(366, 366, 58) + o(366, 366, 42), YL), l(r(366, 60, 34, 116, 6) + r(325, 101, 116, 34, 6), '#7ed06a'), l(r(366, 60, 12, 116) + r(325, 101, 116, 12), '#c8f4b0')],
      x_pod: [l(g(40, 300, 226, 206, 296, 344, 110, 438), YD), l(g(40, 300, 226, 206, 240, 234, 54, 328), YL), l(o(116, 366, 30) + o(188, 330, 30), ID), l(o(236, 304, 26) + o(150, 296, 24), ID), l(g(236, 214, 382, 100, 414, 140, 268, 254), SL), l(g(382, 100, 456, 62, 414, 140), '#c83a24'), l(g(236, 214, 252, 234, 398, 120, 382, 100), ST), l(g(258, 200, 232, 170, 214, 226), '#c83a24'), l(g(290, 236, 312, 268, 252, 260), '#c83a24'), l(g(330, 330, 424, 268, 446, 300, 352, 362), SL), l(g(424, 268, 482, 246, 446, 300), '#c83a24'), l(g(330, 330, 306, 372, 352, 362), '#ffb03a')],
      x_twin: [0, 1].flatMap((i) => { const y = 92 + i * 180; return [l(r(44, y, 154, 142, 18), i ? YE : YD), l(r(44, y, 154, 32, 14), YL), l(r(188, y + 14, 38, 114, 8), ID), l(r(220, y + 22, 236, 24, 6) + r(220, y + 59, 248, 24, 6) + r(220, y + 96, 236, 24, 6), ST), l(r(220, y + 24, 236, 8) + r(220, y + 61, 248, 8) + r(220, y + 98, 236, 8), SL), l(r(328, y + 12, 28, 118, 7), ID)]; }),
      x_field: [l(g(96, 470, 58, 432, 262, 228, 300, 266), IR), l(g(58, 432, 262, 228, 274, 240, 70, 444), ST), l('M246 250C222 184 254 112 322 96L300 164L342 206L410 184C394 252 322 284 262 266Z', ST), l('M246 250C222 184 254 112 322 96L316 114C262 134 240 190 262 246Z', SL), l(g(410, 292, 474, 356, 440, 390, 410, 360, 380, 390, 346, 356) + g(410, 374, 474, 438, 440, 472, 410, 442, 380, 472, 346, 438), '#7ed06a'), l(g(410, 292, 410, 326, 363, 373, 346, 356) + g(410, 374, 410, 408, 363, 455, 346, 438), '#c0f0a4')],
      x_boom: [l(star(256, 256, 150, 250, 11), '#d8481c'), l(star(256, 256, 118, 200, 11), '#ffa030'), l(star(256, 256, 92, 156, 11), '#ffe48a')].concat(face(256, 268, 0.78)),
      x_auto: face(256, 300, 1.08).concat([l(r(250, 92, 12, 84, 4), ST), l(o(256, 86, 20), '#e04a34'), l(o(250, 80, 7), '#ffc0b0'), ev('M150 30C108 66 108 116 150 152L170 132C142 106 142 76 170 50Z', '#8fd8f4'), ev('M362 30C404 66 404 116 362 152L342 132C370 106 370 76 342 50Z', '#8fd8f4'), ev('M106 4C40 56 40 126 106 178L124 160C74 118 74 64 124 22Z', '#5aa8cc'), ev('M406 4C472 56 472 126 406 178L388 160C438 118 438 64 388 22Z', '#5aa8cc')]),
    };
    IC.def('rb:gun', [l(r(44, 184, 154, 142, 18), YE), l(r(44, 184, 154, 32, 14), YL), l(r(188, 198, 38, 114, 8), ID), l(r(220, 206, 236, 24, 6) + r(220, 243, 248, 24, 6) + r(220, 280, 236, 24, 6), ST), l(r(220, 208, 236, 8) + r(220, 245, 248, 8) + r(220, 282, 236, 8), SL), l(r(328, 196, 28, 118, 7), ID)], '🔫'); ER.gunIcon = IC.ch('rb:gun', '🔫');
    IC.def('item:' + UL, D.ult); const u = G.SKILL_BY_ID[UL]; if (u) u.icon = IC.ch('item:' + UL, u.icon);
    for (const b of G.SKILL_AUGS || []) if (b.skill === UL) { const k = b.id.slice(4 + UL.length), d = D[k]; if (d) { IC.def('rb:' + k, d, b.icon); b.icon = IC.ch('rb:' + k, b.icon); } }
  }
  for (const id of ['x_salv', 'x_field']) { const b = G.BUFF_BY_ID && G.BUFF_BY_ID[`sk_${UL}_${id}`]; if (b) b.need = () => P().cls === 'engineer'; }
})();
