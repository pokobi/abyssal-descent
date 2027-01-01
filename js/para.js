'use strict';
// 空挺兵 (the paratrooper): the jet pack and its fuel, its skill 誘導ミサイル (sk_missile), its ultimate 爆撃 (ult_bombrun), the 秘伝 and its boons.
//  - 燃料: a gauge (0..PA.max()) kept with the class's state (CL.state().fuel, saved by CL.keep). It comes back on the ground, and a foe felled
//    from the air gives some at once. Only the pack spends it: up FUEL.rise a second, held up at its height FUEL.hold, a 滑走 FUEL.glide, a 急加速
//    FUEL.burst at a stroke.
//  - the pack: the jump key held in the air (PA.move, from Player.update: after the jump, the wall jump, the water and the ladders have had
//    their say). It lifts as long as there is fuel, however high: to keep a height, the key is let go and
//    pressed again. Only where no fuel is spent does it stop, PA.HIGH m over the last floor. Walls, ceilings and the bounds of the map are the player's own (Player.physics).
//  - 滑走 (para_2b): the run on the ground, on the pack's thrust. It is no run to the weapons: they stay up and fire.
//  - 急加速 (para_2a): the run key in the air (a phone: the jump button tapped there): BURST.len m level, the way one steers.
//  - in the air every blow taken is harder (PA.takenK, asked by combat.js damagePlayer).
//  - P.jet tells the figure, the hands and the other screens what the pack does: 0 nothing, 1 lifting, 2 held up, 3 gliding, 4 a burst.
// What is seen and heard is parafx.js's (G.ParaFx), told by js/coop/parasync.js to the others.
(function () {
  const PA = (G.Para = {}), A = G.abilities, C = G.combat, I = G.input, U = G.U, V = U.V;
  const CL = () => G.Classes, P = () => G.player, now = () => G.game.time;
  const SK = (PA.SK = 'sk_missile'), UL = (PA.UL = 'ult_bombrun');
  const FUEL = (PA.FUEL = { max: 100, rise: 40, hold: 20, glide: 20, burst: 15, back: 40, wait: 1.5, kill: 30, dry: 30 }); // (wait: s on the ground after the last of it was spent before any comes back. dry: run out in a glide, it glides again from here)
  PA.HIGH = 30; PA.UP = 5.5; PA.UP2 = 11; PA.AIR = 0.2;
  // (急加速: off at v0 + out, dying away towards out with no step in it, over len m; the push holds the height for push s, then the fall comes back bit by bit)
  const BURST = (PA.BURST = { len: 14, v0: 27, out: 13, fade: 0.2, push: 0.22, T: 0.68, turn: 2, cd: 3 }), GLIDE = (PA.GLIDE = 1.6);
  const EMERG = (PA.EMERG = { hp: 0.3, t: 3, red: 0.4, cd: 60 });
  const S = () => CL().state(), has = (id) => CL().has(id), boon = (id) => !!P() && P().has(id), FX = () => G.ParaFx;
  PA.phone = () => document.documentElement.classList.contains('m');
  PA.is = () => !!P() && P().cls === 'para';

  // ---------------- the fuel ----------------
  PA.max = () => (has('para_1a') ? 150 : FUEL.max) + (boon('jp_tank') ? 50 : 0);
  PA.fuel = () => { const s = S(); return s.fuel === undefined ? PA.max() : Math.min(PA.max(), s.fuel); };
  PA.useK = () => (boon('jp_light') ? 0.8 : 1);
  PA.backRate = () => FUEL.back * (boon('jp_pump') ? 1.5 : 1);
  const free = () => !!((G.Lobby && G.Lobby.active && G.Lobby.range().nocd) || (G.game.dev && G.game.dev.noCd));
  PA.add = function (v) { if (PA.is()) S().fuel = U.clamp(PA.fuel() + v, 0, PA.max()); };
  const spend = (v) => { if (!free()) { PA.add(-v * PA.useK()); J.rest = 0; } };
  // (what comes in at one stroke is shown beside the gauge; several within a second as one number)
  let upN = 0, upFrom = 0, upAge = 9, upSeq = 0;
  PA.gain = function (v, big) {
    if (!PA.is()) return; const f = PA.fuel(); PA.add(v); const g = PA.fuel() - f; if (!(g > 0.01)) return;
    if (upAge > 0.9) { upN = 0; upFrom = f; } upN += g; upAge = 0; upSeq++;
    if (FX()) FX().snd(big || g >= 25 ? 'refill' : 'fuel');
  };
  PA.now = () => ({ '燃料の最大': String(PA.max()), '地上での回復': '毎秒' + Math.round(PA.backRate()), '回復の開始': '着地の' + FUEL.wait + '秒後', '上昇の消費': '毎秒' + Math.round(FUEL.rise * PA.useK()), '上昇できる高さ': '約' + Math.round(PA.reach()) + 'm', '空中での撃破': '+' + FUEL.kill });
  // (how high it goes is what the fuel gives; only where no fuel is spent - the range in the hall - it stops somewhere)
  PA.high = () => (free() ? PA.HIGH : Infinity);
  PA.reach = () => (PA.max() / (FUEL.rise * PA.useK())) * PA.upV();
  PA.upV = () => (has('para_1b') ? PA.UP2 : PA.UP);

  // ---------------- in the air ----------------
  // (off the ground by itself: not swimming, on a ladder or a rope, climbing a ledge, or in a guardian's hold)
  PA.airborne = () => { const p = P(); return !!p && !p.grounded && !p.swimming && !p.climbing && !p.mantle && !(G.Strata && G.Strata.onRope) && !(p.coyote > 0); };
  // what every blow taken is multiplied by (combat.js). 空中装甲 goes with the ultimate, whoever has it
  PA.takenK = function () {
    let k = 1;
    if (PA.is() && PA.airborne()) k *= 1 + PA.AIR;
    if (B && B.m.x_plate) k *= 0.6;
    if (PA.is() && P().temps.has('jp_emerg')) k *= 1 - EMERG.red;
    return k;
  };
  const J = { rest: 9, h: 9, need: 0.04, used: true, base: null, burst: null, burstT: -9, glide: false, dry: false, mode: 0, low: false, tap: false };
  PA.J = J;
  // the floor the height is counted from: under the feet (deep water: its face), or the last there was
  PA.base = function (p) {
    const w = G.world, q = p.pos;
    let f = w.floorBelow(q.x, q.y + 0.05, q.z, 0.3);
    if (f > -50 && f > w.killY) {
      const d = w.deepWater && w.deepWater.find((o) => q.x > o.x0 && q.x < o.x1 && q.z > o.z0 && q.z < o.z1);
      if (d && d.y <= q.y + 1) f = Math.max(f, d.y);
      J.base = f; J.w = w;
    } else if (J.base === null || J.w !== w) { J.base = p.lastSafe ? p.lastSafe.y : q.y; J.w = w; }
    return J.base;
  };
  const freeBody = (p) => !p.dead && !p.swimming && !p.climbing && p.grapple.state !== 'attached' && !p.pileState && !(p.dragT > 0) && p.liftVy == null && !(p.elFrozen > 0) && !p.mantle && !p.liftLock && !p.duelLock && !p.rewinding
    && !(G.abilities.breaching && G.abilities.breaching()) && !(G.Arrival && G.Arrival.noFight());
  // the speed up set outright for this frame: from what it was at the frame's start (this frame's fall not yet on it) towards v, by at most acc
  function lift(p, v, acc, dt) {
    const vs = p.vel.y + (p._gN || 0) * dt; p.vel.y = vs + U.clamp(v - vs, -(p._gN || 22) * dt, acc * dt);
    if (p._corr) p._corr.y = 0; p._ay = 0;
  }
  // wx, wz: the way the keys steer (level, a unit vector or 0), jumped: this frame's press of jump was a jump
  PA.move = function (p, dt, wx, wz, wl) {
    if (p !== P()) return;
    const w = G.world; let mode = 0;
    if (B) { if (freeBody(p)) { floatMove(p, dt, wx, wz, wl); J.burst = null; p.jet = B.t > 0 ? 2 : 0; return; } }
    if (!PA.is()) { J.burst = null; J.glide = false; p.jet = 0; return; }
    if (p.grounded) { J.base = p.pos.y; J.w = w; }
    const ok = freeBody(p) && !(p.glideT > 0);
    // (a press: held long enough it is the pack's - longer after a jump it made, so that a tap is a jump and no more)
    if (I.hit('jump')) { J.h = 0; const leap = p.vel.y > 4; J.need = leap ? 0.2 : 0.05; J.tap = !leap && !p.grounded && !(p.jumpBuf > 0 && p.coyote > 0); }
    const down = I.down('jump'); if (down) J.h += dt;
    // ---- 急加速
    const air = !p.grounded && !(p.coyote > 0);
    if (J.burst) {
      const b = J.burst, hs = Math.hypot(p.vel.x, p.vel.z);
      // (over: on the ground, held by something, run into a wall, steered back against - what speed there is stays with you)
      if (!ok || p.grounded || b.t >= BURST.T || (b.v && hs < b.v * 0.5) || (b.t > BURST.push && wl > 0 && wx * b.d.x + wz * b.d.z < -0.3)) J.burst = null;
      else {
        if (wl > 0) { const a = U.clamp(Math.atan2(b.d.x * wz - b.d.z * wx, b.d.x * wx + b.d.z * wz), -BURST.turn * dt, BURST.turn * dt), c = Math.cos(a), n = Math.sin(a), x = b.d.x; b.d.x = x * c - b.d.z * n; b.d.z = x * n + b.d.z * c; }
        const t1 = b.t + dt, v = BURST.out + BURST.v0 * BURST.fade / dt * (Math.exp(-b.t / BURST.fade) - Math.exp(-t1 / BURST.fade)); b.t = t1; b.v = v;
        p.vel.x = b.d.x * v; p.vel.z = b.d.z * v; if (p._corr) p._corr.x = p._corr.z = 0;
        if (t1 < BURST.push) { p.vel.y = 0; if (p._corr) p._corr.y = 0; p._ay = 0; p.jet = 4; return; }
      }
    }
    const asked = PA.phone() ? J.tap && !down && J.h > 0 && J.h < 0.18 : I.hit('sprint'); if (!down) J.tap = false;
    if (asked && air && ok && has('para_2a')) {
      if (PA.dashLeft() > 0) { if (now() - J.burstT > 0.3) { J.dashNo = now(); if (FX()) FX().snd('dry'); } } else if (PA.fuel() < FUEL.burst * PA.useK() && !free()) { if (FX()) FX().snd('dry'); G.ui.toastSmall(CL().PERK.para_1a.icon + ' 燃料が足りない'); } else { startBurst(p, wx, wz, wl); p.jet = 4; return; }
    }
    // ---- the pack
    if (ok && air && down && J.h >= J.need) {
      if (PA.fuel() > 0) {
        const top = PA.base(p) + PA.high(), y = p.pos.y, up = PA.upV();
        // (over its height - a floor it left behind was higher -: let down gently, never dropped)
        const v = y > top + 0.4 ? -2.2 : U.clamp(Math.min((top - y) * 5, Math.sqrt(Math.max(0, top - y) * 36)), 0, up), roof = J.got > 0.6 && p.vel.y + (p._gN || 0) * dt < 0.01, rise = v > 0.6 && !roof; // (held up under a ceiling: it hangs)
        lift(p, v, has('para_1b') ? 70 : 48, dt); J.got = p.vel.y;
        spend((rise ? FUEL.rise : FUEL.hold) * dt); mode = rise ? 1 : 2;
        if (PA.fuel() <= 0) { mode = 0; if (FX()) FX().snd('dry'); }
      } else if (!J.told) { J.told = true; if (FX()) FX().snd('dry'); }
    } else J.got = 0;
    if (!down) J.told = false;
    if (J.burst && !mode && p.vel.y < 0) { p.vel.y += (p._gN || 0) * dt * (1 - U.clamp((J.burst.t - BURST.push) / (BURST.T - BURST.push), 0, 1)); mode = 4; }
    if (J.glide) mode = 3;
    else if (p.grounded || p.swimming) { if (J.rest < FUEL.wait) J.rest += dt; else PA.add(PA.backRate() * dt); } // (a plain jump stops the count, it does not begin it anew)
    p.jet = mode;
  };
  function startBurst(p, wx, wz, wl) {
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), d = V();
    // (the way one steers, or not at all: the way one faces. Always level: it does not lift)
    if (wl > 0) d.set(wx, 0, wz); if (d.lengthSq() < 1e-4) d.set(fx, 0, fz); d.normalize();
    J.burst = { d, t: 0, v: 0 }; if (!p.grounded) p.vel.y = 0; J.burstT = now(); spend(FUEL.burst);
    p.sprintToggle = true; p._spCancel = false; p.fovKick = Math.max(p.fovKick || 0, 9); if (p.sliding) p.endSlide();
    if (p.wj) p.wj = null; if (p.cutUse) p.cutUse();
    if (FX()) FX().burst(p.pos.clone(), d.clone());
  }
  // (s until the next one)
  PA.dashLeft = () => Math.max(0, BURST.cd - (now() - J.burstT));

  // ---------------- 滑走 ----------------
  // (asked as the run is decided: Player.update. While it goes the run is off to everything else, and its speed is PA.glideK runs)
  PA.gliding = () => J.glide;
  PA.glideTick = function (p, dt, wl, crouchHit, ads) {
    if (p !== P()) return;
    const on = J.glide, W = G.weapons, st = G.save.data.settings;
    if (!PA.is() || !has('para_2b')) { J.glide = false; return; }
    const can = freeBody(p) && (p.grounded || p.coyote > 0) && !p.sliding && !p.crouching && wl > 0 && !(W.guarding && W.guarding()) && !(p.st.shock > 0) && !B && !(G.abilities.slowUse && G.abilities.slowUse());
    if (J.dry && PA.fuel() >= Math.min(FUEL.dry, PA.max())) J.dry = false;
    if (!on) { if (can && p.sprinting && !J.dry && PA.fuel() > 1) { J.glide = true; if (FX()) FX().glide(p.pos.clone()); } else return; }
    else if (!can) J.glide = false;
    else if (crouchHit) { J.glide = false; p.sprinting = true; return; } // (a slide out of it, as out of a run)
    else if (st.autoSprint ? I.down('sprint') : st.sprintTap === false ? !I.down('sprint') : I.hit('sprint')) { J.glide = false; p.sprintToggle = false; p.sprinting = false; p._spCancel = true; return; }
    if (!J.glide) return;
    spend(FUEL.glide * dt);
    if (PA.fuel() <= 0) { J.glide = false; J.dry = true; p.sprintToggle = true; if (FX()) FX().snd('dry'); return; }
    p.sprinting = false; p.sprintToggle = true;
  };
  PA.glideK = () => GLIDE;

  // ---------------- 誘導ミサイル ----------------
  const MS = (PA.MS = { pick: 0.24, cone: Math.cos(0.11), far: 20, v: 30, seek: 8.5, gap: 0.075, wall: 1.5, wallK: 0.5, burnT: 3, burnR: 2, burnK: 0.2, clus: 3, clusK: 0.5, late: 2, lateK: 1, fuel: 10, cut: 1, cutMax: 5 });
  PA.missiles = (sk) => { const p = A.scaleP(sk), m = A.skm(sk.id), n = p.n + (m.x_many ? 3 : 0); return { n, max: n, per: m.x_all ? 6 : 2, range: p.range + (m.x_far ? MS.far : 0), pick: MS.pick * (m.x_far ? 0.5 : 1) }; };
  const seen = (e, eye) => G.world.los(eye, e.centerPos()) || G.world.los(eye, V(e.pos.x, e.pos.y + (e.height || 1.6) * 0.9, e.pos.z));
  const fit = (e) => e.alive && !e.ally && !e.dying && !e.burrowed && !e.untargetable && !e.unseen;
  function lockTrack(s, dt) {
    const q = PA.missiles(s.sk), L = (s.picks = (s.picks || []).filter((e) => e.alive && !e.dying)), max = q.max;
    if (L.length < max) {
      const eye = G.camera.getWorldPosition(V()), f = P().forward(); let best = null, bk = MS.cone;
      for (const e of G.enemies.inRadius(eye, q.range)) {
        if (!fit(e) || L.includes(e)) continue;
        const c = e.centerPos().sub(eye), l = c.length(), k = c.dot(f) / (l || 1), wide = Math.cos(Math.min(0.6, Math.atan2((e.radius || 0.5) * 0.9, l) + 0.07));
        if (k > Math.min(bk, wide) && (!best || k > bk) && seen(e, eye)) { best = e; bk = Math.max(k, bk); }
      }
      if (best !== s.look) { s.look = best; s.lookT = 0; } else if (best && (s.lookT += dt) >= q.pick * G.SkillCast.quick()) { L.push(best); s.look = null; if (G.sfx.markLock) G.sfx.markLock(L.length - 1); P().addShake(0.02); }
    }
    s.max = max; if (G.vfx.markNums) G.vfx.markNums(L);
    return L.length / Math.max(1, max);
  }
  const lockSpot = (sk, s) => ({ ok: true, loops: [], marks: (s.picks || []).map((e) => [e.pos.x, e.pos.z, Math.max(0.7, (e.radius || 0.5) * 1.5), e.pos.y]) });
  if (G.SkillCast) G.SkillCast.set({ [SK]: { k: 'charge', dmg: false, track: lockTrack, count: (s) => `${(s.picks || []).length}/${s.max || 0}`, spot: lockSpot, say: '照準を合わせた敵を順に捕捉' } });
  // who gets how many: one each in the order they were taken, round and round, no more than per each
  PA.share = function (L, n, per) { const o = []; for (let r = 0; r < per && o.length < n; r++) for (const e of L) if (o.length < n) o.push(e); return o; };
  const footOf = (q) => { const f = G.world.floorBelow(q.x, q.y + 0.4, q.z); return f > -50 && q.y - f < 4 ? V(q.x, f, q.z) : null; };
  // the way over what stands between: up, across and down on it (上昇弾道). Null: no room for it anywhere
  function arch(from, to) {
    const w = G.world, x = to.x - from.x, z = to.z - from.z, hi = Math.max(from.y, to.y);
    for (const h of [9, 6.5, 4.5, 3, 14, 20]) for (const k of [0.25, 0.08, 0.5]) {
      const a = V(from.x + x * k, hi + h, from.z + z * k), b = V(to.x, hi + h, to.z);
      if (w.los(from, a) && w.los(a, b) && w.los(b, to)) return [a, b];
    }
    return null;
  }
  // one missile on its way to e. o: { dmg, m (the upgrades), sk, cast (what this pull has given back), i (which of them), from }
  function missile(e, o) {
    const p = P(), m = o.m, f = p.forward(), r = V(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), side = o.i % 2 ? 1 : -1, w = G.world;
    const at = o.from ? o.from.clone() : p.pos.clone().add(V(0, (p.eyeH || 1.62) - 0.12, 0)).addScaledVector(r, side * 0.42).addScaledVector(f, -0.1);
    if (!o.from && !w.los(p.chestPos(), at)) at.copy(p.chestPos());
    const dir = o.from ? V(0, -1, 0) : f.clone().multiplyScalar(0.8).add(V(0, 0.5 + 0.06 * (o.i % 3), 0)).addScaledVector(r, side * (0.28 + 0.07 * (o.i % 3))).normalize();
    // (no room over the shoulder - a low ceiling, a wall -: straight at it)
    const to0 = e.centerPos().sub(at).normalize(); if (!o.from && (w.raycast(at, dir, 3.2) || dir.dot(to0) < 0.05)) dir.copy(to0);
    const way = m.x_high && !o.from ? arch(at, e.centerPos()) : null; if (way) dir.copy(way[0]).sub(at).normalize();
    const hurt = (t, v, q) => { const was = t.alive && !C.felled(t); C.damageEnemy(t, v, Object.assign({ src: 'skill', sk: SK, pos: q, noMarker: true }, o.info)); if (was && C.felled(t)) felled(o); };
    const pr = C.spawnProjectile({ kind: 'rocket', look: 'pa_missile', pos: at, vel: dir.multiplyScalar(MS.v), owner: 'player', dmg: o.dmg, radius: 0.35, life: 5, seek: way ? 0 : MS.seek, target: e,
      info: Object.assign({ src: 'skill', sk: SK, head: false, knock: 5 }, o.info),
      onHitEnemy: (t, hp) => {
        if (G.vfx.paraHit) G.vfx.paraHit(hp, 1);
        if (C.felled(t)) felled(o);
        if (m.x_fuel) PA.gain(MS.fuel * m.x_fuel);
        if (m.x_burn) burn(hp, MS.burnR, o.dmg * MS.burnK, SK);
        if (m.x_cluster) for (const q of G.enemies.inRadius(hp, MS.clus)) if (q !== t && q.alive && !q.ally) hurt(q, o.dmg * MS.clusK, q.centerPos());
        if (m.x_late && !o.late && !o.cast.late.has(t)) { o.cast.late.add(t); A.task(() => later(t, o), MS.late, SK); }
      },
      onHitWorld: (wh) => { if (G.vfx.paraHit) G.vfx.paraHit(wh.point, 0.8); const q = wh.point.clone().addScaledVector(wh.normal, 0.15); C.explode(q, MS.wall, o.dmg * MS.wallK, Object.assign({ src: 'skill', sk: SK, noFx: true, los: true, small: true, knock: 3 }, o.info)); if (m.x_burn) burn(q, MS.burnR, o.dmg * MS.burnK, SK); },
    });
    if (pr && way) { let k = 0; const area = G.game.area; A.flow((dt) => {
      if (pr.life <= 0 || !C.projectiles.includes(pr) || G.game.area !== area) return false;
      if (e.alive) { const c = e.centerPos(); way[1].x = c.x; way[1].z = c.z; }
      const to = V().subVectors(way[k], pr.pos), l = to.length();
      if (l < 1.6 || k > 1) { k++; if (k > 1) { pr.seek = 14; pr.sought = false; pr.vel.copy(e.alive ? e.centerPos().sub(pr.pos).normalize() : V(0, -1, 0)).multiplyScalar(MS.v); return false; } return true; }
      const v = pr.vel.clone().normalize().lerp(to.divideScalar(l), Math.min(1, dt * 16)); pr.vel.copy(v.lengthSq() > 1e-4 ? v.normalize() : to).multiplyScalar(MS.v); return true;
    }, SK); }
    if (!o.from && G.vfx.paraShot) G.vfx.paraShot(at.clone(), dir.clone().normalize(), 0.8);
    return pr;
  }
  function burn(at, r, dps, sk) { const f = footOf(at); if (f) C.zone(f, r, MS.burnT, 'fire', dps, { sk }); }
  // (時間差弾頭: it comes down on the one still standing, from as high over it as there is room)
  function later(t, o) {
    if (!t.alive || t.dying) return; const c = t.centerPos(), h = G.world.raycast(c, V(0, 1, 0), 9), up = h ? Math.max(0.8, h.t - 0.5) : 8;
    missile(t, Object.assign({}, o, { dmg: o.dmg * MS.lateK, late: true, from: V(c.x, c.y + up, c.z) }));
  }
  // (撃破再装填: up to MS.cutMax s of one pull)
  function felled(o) { const m = o.m; if (!m.x_reset || !(o.cast.cut < MS.cutMax)) return; const s = Math.min(MS.cut * m.x_reset, MS.cutMax - o.cast.cut); o.cast.cut += s; const sk = o.sk; if (sk && sk.cd > 0) sk.cd = Math.max(0, sk.cd - s); else o.cast.owe = (o.cast.owe || 0) + s; }
  A.newCast = A.newCast || {};
  A.newCast[SK] = function (sk, p, m, sc, place) {
    const q = PA.missiles(sk), me = P(), eye = G.camera.getWorldPosition(V());
    let L = Array.isArray(place) ? place.filter((e) => e.alive && !e.dying) : [];
    if (!L.length) { // (a tap: those in the middle of the view, nearest the sights first)
      const f = me.forward(), c = [];
      for (const e of G.enemies.inRadius(eye, q.range)) { if (!fit(e)) continue; const d = e.centerPos().sub(eye), k = d.dot(f) / (d.length() || 1); if (k > 0.86 && seen(e, eye)) c.push([k, e]); }
      L = c.sort((a, b) => b[0] - a[0]).map((x) => x[1]).slice(0, q.max);
    }
    if (!L.length) { G.ui.toastSmall(`${sk.def.icon} 狙える敵がいない`); return false; }
    const T = PA.share(L, q.n, q.per), dmg = sc(p.dmg) * (m.x_air && !me.grounded ? 1.4 : 1), cast = { cut: 0, late: new Set() };
    const info = {}; if (m.x_volt) info.el = 'volt'; if (m.x_ap) info.shieldMul = 1.6;
    if (G.ParaFx) G.ParaFx.salvo();
    T.forEach((e, i) => A.task(() => {
      if (me.dead) return; const t = e.alive ? e : L.find((x) => x.alive) || C.seekFoe(me.chestPos(), me.forward(), 40, q.range); if (!t) return;
      missile(t, { dmg, m, sk, cast, i, info }); me.addShake(0.07);
    }, 0.12 + i * MS.gap, SK));
    return true;
  };

  // ---------------- 爆撃 ----------------
  // B: what is going on of it: { t (s left), n (rockets left), max, dmg, r, cd, k (which side next), ext (s given), m, base (the height it goes to) }
  let B = null;
  const BR = (PA.BR = { gap: 0.3, v: 46, up: 4.5, burnT: 3, burnK: 0.12, side: 0.16, sideK: 0.45, ext: 0.5, extMax: 4, cut: 2, nukeR: 10, nukeK: 5, climb: 6.5 });
  PA.bomb = () => B;
  PA.bombing = () => !!B && !!P() && !P().dead;
  A.newCast[UL] = function (sk, p, m, sc) {
    const me = P(), W = G.weapons; if (me.dead || me.liftLock || me.duelLock) return false;
    const i = me.weapons[me.wIdx] ? me.wIdx : me.weapons.findIndex((x) => x); if (me.meleeMode && i >= 0 && W.switchTo) W.switchTo(i);
    if (i >= 0 && W.interruptReload) W.interruptReload(me.weapons[i]);
    const n = p.n + (m.x_more ? 6 : 0);
    B = { t: p.dur, T: p.dur, n, max: n, dmg: sc(p.dmg), r: p.r * (m.x_wide ? 1.4 : 1), cd: 0.45, k: 0, ext: 0, m, sk, area: G.game.area, y0: null, was: me.grounded };
    C.temp(UL, p.dur, {}, sk.def.icon, sk.def.name);
    if (m.x_fill) PA.gain(999);
    if (me.sliding) me.endSlide(); J.glide = false; me.grounded = false; me.coyote = 0; me.vel.y = Math.max(me.vel.y, 5);
    if (G.vfx.paraLift) G.vfx.paraLift(me.pos.clone());
    return true;
  };
  function floatMove(p, dt, wx, wz, wl) {
    const sp = G.MOVE_BASE.sprint * (1 + p.stats.moveSpeed) * p.moveMul(); // (it hangs still with no key held, and steers at once)
    if (!p.grounded) { p.vel.x = U.damp(p.vel.x, wl > 0 ? wx * sp : 0, 5, dt); p.vel.z = U.damp(p.vel.z, wl > 0 ? wz * sp : 0, 5, dt); if (p._corr) p._corr.x = p._corr.z = 0; }
    const base = PA.base(p), top = base + PA.high(), y = p.pos.y; if (B.y0 === null) B.y0 = Math.min(top, Math.max(y, base + BR.up));
    let v = 0;
    if (I.down('jump')) { B.y0 = null; v = y < top ? Math.min(BR.climb, (top - y) * 5) : 0; B.hold = y; } else if (I.down('crouch')) { v = -BR.climb; B.hold = y; } else v = U.clamp(((B.hold !== undefined ? B.hold : B.y0) - y) * 5, -BR.climb, BR.climb);
    if (I.down('jump')) B.y0 = y; if (v > 0 && y > top + 0.2) v = 0;
    lift(p, v, 60, dt); if (v > 0) { p.grounded = false; }
  }
  // the rockets: from over the shoulders, one side and the other, at what the sights are on
  function rocket(k, small) {
    const p = P(), f = p.look ? p.look() : p.forward(), r = V(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), w = G.world, side = B.k % 2 ? 1 : -1, eye = G.camera.position.clone();
    const at = p.pos.clone().add(V(0, (p.eyeH || 1.62) + 0.06, 0)).addScaledVector(r, side * 0.5).addScaledVector(f, 0.25); if (!w.los(p.chestPos(), at)) at.copy(p.chestPos());
    const h = w.raycast(eye, f, 120), eh = G.enemies.raycast(eye, f, h ? h.t : 120, 0.1), to = eye.clone().addScaledVector(f, Math.max(4, eh ? eh.t : h ? h.t : 120));
    const dir = to.sub(at).normalize(); if (k) dir.applyAxisAngle(V(0, 1, 0), k);
    const b = B, m = b.m, dmg = b.dmg * (small ? BR.sideK : 1), rr = b.r * (small ? 0.6 : 1);
    C.spawnProjectile({ kind: 'rocket', look: 'pa_rocket', pos: at, vel: dir.clone().multiplyScalar(BR.v), owner: 'player', dmg, explode: rr, radius: 0.22, life: 4, info: { src: 'skill', sk: UL, ult: true, small: !!small, knock: small ? 4 : 9, eliteBonus: m.x_ap ? 0.3 : 0 },
      onDetonate: (q) => boom(b, q.pos.clone(), rr, dmg, Object.assign({}, q.info, { struck: q.struck })) });
    if (!small && G.vfx.paraShot) G.vfx.paraShot(at.clone(), dir.clone(), 1.2);
  }
  // one of its blasts, and what those it fells give back
  function boom(b, at, r, dmg, info) {
    const L = G.enemies.inRadius(at, r * (1 + P().stats.explosionRadius) + 3).filter((e) => e.alive && !e.ally && !C.felled(e)), m = b.m;
    C.explode(at, r, dmg, Object.assign({}, info));
    if (m.x_burn) burn(at.clone(), r * 0.6, dmg * BR.burnK, UL);
    let n = 0; for (const e of L) if (C.felled(e)) n++; if (!n) return;
    if (m.x_supply) C.ultReduce(BR.cut * n);
    if (m.x_long && b === B && b.ext < BR.extMax) {
      const k = Math.min(n, Math.round((BR.extMax - b.ext) / BR.ext)); b.ext += k * BR.ext; b.t += k * BR.ext; b.T = Math.max(b.T, b.t); b.n += k; b.max = Math.max(b.max, b.n);
      const tp = P().temps.get(UL); if (tp) { tp.t = b.t; tp.max = Math.max(tp.max, b.t); }
    }
  }
  function fire() {
    const p = P(); B.cd = BR.gap; B.n--; rocket(0); if (B.m.x_carpet) { rocket(BR.side, true); rocket(-BR.side, true); } B.k++;
    p.lastShotT = now(); p.addShake(0.16); if (G.CastAnim) G.CastAnim.cut('fire'); if (G.ParaFx) G.ParaFx.kick(B.k);
    if (G.game.search) G.game.cancelSearch('射撃で探索を中断');
  }
  function bombTick(dt) {
    if (!B) return; const p = P(), b = B;
    if (p.dead || b.area !== G.game.area || !p.temps.has(UL)) { if (b.area !== G.game.area || p.dead) { p.temps.delete(UL); p.recalc(); B = null; return; } b.t = 0; }
    b.t -= dt; b.cd -= dt;
    if (b.n > 0 && !p.weapon && I.mouse[0] && b.cd <= 0) fire();
    if (b.t > 0) return;
    B = null; C.untemp(UL); J.h = 0; J.need = 0.05;
    if (b.m.x_fill) PA.gain(999);
    if (G.ParaFx) G.ParaFx.snd('bombEnd');
    if (b.m.x_nuke) {
      const at = p.pos.clone().add(V(0, 0.2, 0));
      C.spawnProjectile({ kind: 'rocket', look: 'pa_bomb', pos: at, vel: V(0, -6, 0), grav: 26, owner: 'player', dmg: b.dmg * BR.nukeK, explode: BR.nukeR, radius: 0.3, life: 6, info: { src: 'skill', sk: UL, ult: true, knock: 16, eliteBonus: b.m.x_ap ? 0.3 : 0 },
        onDetonate: (q) => { if (G.vfx.paraNuke) G.vfx.paraNuke(q.pos.clone(), BR.nukeR); boom(b, q.pos.clone(), BR.nukeR, b.dmg * BR.nukeK, Object.assign({}, q.info, { noFx: !!G.vfx.paraNuke, los: true })); } });
    }
  }
  // (the trigger of the gun in hand is the rockets' while there are any: as 連続射撃's is - weapons.js W.rapidLeft, W.rapidRun)
  { const W = G.weapons, l0 = W.rapidLeft, r0 = W.rapidRun, pod = { n: 0, max: 0, pod: true };
    W.rapidLeft = function () { const p = P(); if (B && B.n > 0 && p && !p.dead && p.weapon && !p.meleeMode) { pod.n = B.n; pod.max = B.max; return pod; } return l0.apply(W, arguments); };
    W.rapidRun = function (w, s, trig) { const q = W.rapidLeft(); if (!q || !q.pod) return r0.apply(W, arguments); if (!(trig || W.trigBuf > 0)) return; if (B.cd > 0) return; W.trigBuf = 0; W.cool = 0.12; fire(); }; }

  // ---------------- each frame (classes.js CL.tick), a foe felled, a kit dealt anew ----------------
  PA.tick = function (dt) {
    const p = P(); if (!p) return;
    // (a save midway through 爆撃: nothing of it is kept, so what is left of its time goes too)
    if (!B && p.temps.has(UL)) C.untemp(UL);
    bombTick(dt);
    if (PA.is()) {
      const s = S();
      if (boon('jp_emerg') && !p.dead && p.hp > 0 && p.hp < p.stats.maxHp * EMERG.hp && !(s.emT > now())) {
        s.emT = now() + EMERG.cd; PA.gain(999); C.temp('jp_emerg', EMERG.t, {}, G.BUFF_BY_ID.jp_emerg.icon, '緊急噴射'); if (G.vfx.paraLift) G.vfx.paraLift(p.pos.clone());
      }
    } else if (!B) p.jet = 0;
    if (p.dead) { p.jet = 0; J.burst = null; J.glide = false; }
    if (FX()) FX().tick(dt);
    PA.hud(dt); PA.rack(); dashHud();
  };
  PA.onKill = function () { if (PA.airborne()) PA.gain(FUEL.kill, true); };
  PA.reset = function () { B = null; Object.assign(J, { rest: 9, h: 9, need: 0.05, base: null, burst: null, burstT: -9, glide: false, dry: false, told: false, tap: false, got: 0 }); upAge = 9; const p = P(); if (p) { p.jet = 0; if (p.temps) p.temps.delete(UL); } };

  // ---------------- the gauge: under the health, and a thin one by the sights while the pack is at work ----------------
  let el = null, eg = null, seenT = 0;
  const cls = (e, k, on) => { const c = e._c || (e._c = {}); on = !!on; if (c[k] !== on) { c[k] = on; e.classList.toggle(k, on); } };
  const txt = (e, v) => { if (e._t !== v) { e._t = v; e.textContent = v; } };
  const wid = (e, v) => { v = v.toFixed(1) + '%'; if (e._w !== v) { e._w = v; e.style.width = v; } };
  function build() {
    const bl = document.getElementById('hud-bl'), hud = document.getElementById('hud'); if (!bl || !hud) return false;
    if (!el || !el.isConnected) {
      el = document.createElement('div'); el.id = 'jetfuel'; el.style.setProperty('--jc', CL().BY.para.col);
      el.innerHTML = '<div class="jf-top"><span class="jf-name">燃料</span><b class="jf-n"></b><span class="jf-mx"></span></div><div class="jf-bar"><b class="jf-fill"></b><b class="jf-new"></b></div><b class="jf-up"></b>';
      const q = (c) => el.querySelector(c); el._n = q('.jf-n'); el._mx = q('.jf-mx'); el._fill = q('.jf-fill'); el._new = q('.jf-new'); el._up = q('.jf-up'); el._seq = upSeq; bl.appendChild(el);
    }
    if (!eg || !eg.isConnected) { eg = document.createElement('div'); eg.id = 'jetgauge'; eg.innerHTML = '<b class="jg-fill"></b><b class="jg-new"></b><b class="jg-up"></b><span class="jg-ic"></span>'; eg.lastChild.innerHTML = G.Icons && G.Icons.of ? G.Icons.of(CL().BY.para.pas.icon) : ''; eg.style.setProperty('--jc', CL().BY.para.col); eg._f = eg.firstChild; eg._new = eg.children[1]; eg._up = eg.children[2]; eg._seq = upSeq; hud.appendChild(eg); }
    return true;
  }
  PA.hud = function (dt) {
    if (!PA.is()) { if (el) cls(el, 'on', false); if (eg) cls(eg, 'on', false); return; }
    if (!build()) return;
    const p = P(), f = PA.fuel(), mx = PA.max(), low = f < Math.max(FUEL.burst, mx * 0.2), work = p.jet > 0;
    cls(el, 'on', true); cls(el, 'low', low); cls(el, 'work', work); cls(el, 'wait', !work && J.rest < FUEL.wait && f < mx - 0.01);
    txt(el._n, String(Math.floor(f + 1e-6))); txt(el._mx, '/ ' + mx); wid(el._fill, f / mx * 100);
    upAge += dt;
    if (el._seq !== upSeq) {
      el._seq = upSeq; txt(el._up, '+' + Math.round(upN)); el._new.style.left = (upFrom / mx * 100).toFixed(1) + '%'; el._new.style.width = (Math.max(0, f - upFrom) / mx * 100).toFixed(1) + '%';
      const a = !el._alt; el._alt = a; cls(el, 'upa', a); cls(el, 'upb', !a);
    } else if (upAge > 1.4) { cls(el, 'upa', false); cls(el, 'upb', false); }
    seenT = f >= mx - 0.01 || (p.grounded && !work) ? Math.min(seenT, Math.max(0, seenT - dt * 3)) : 0.7; // (full, or on the ground: gone in a moment)
    // (what came in at one stroke is told where one looks: the piece it added lights up, its number beside it)
    if (eg._seq !== upSeq) {
      eg._seq = upSeq; txt(eg._up, '+' + Math.round(upN)); eg._new.style.bottom = (upFrom / mx * 100).toFixed(1) + '%'; eg._new.style.height = (Math.max(0, f - upFrom) / mx * 100).toFixed(1) + '%';
      const a = !eg._alt; eg._alt = a; cls(eg, 'upa', a); cls(eg, 'upb', !a);
    } else if (upAge > 1.2) { cls(eg, 'upa', false); cls(eg, 'upb', false); }
    if (upAge < 1.2) seenT = Math.max(seenT, 0.1);
    const show = seenT > 0 && !p.dead; cls(eg, 'on', show); if (!show) return;
    cls(eg, 'low', low); const h = (f / mx * 100).toFixed(1) + '%'; if (eg._h !== h) { eg._h = h; eg._f.style.height = h; }
  };

  // ---------------- 急加速's own sign: a round face left of the sights while you are off the ground or it is not ready, and a line of its own under the fuel ----------------
  let dg = null, dl = null, readyT = 9, wasLeft = 0;
  function dashHud() {
    const p = P(), on = PA.is() && has('para_2a') && !p.dead;
    if (!on) { if (dg) cls(dg, 'on', false); if (dl) cls(dl, 'on', false); wasLeft = 0; return; }
    const hud = document.getElementById('hud'), bl = document.getElementById('hud-bl'); if (!hud || !bl) return;
    const ic = () => (G.Icons && G.Icons.of ? G.Icons.of(CL().PERK.para_2a.icon) : '💨');
    if (!dg || !dg.isConnected) { dg = document.createElement('div'); dg.id = 'jetdash'; dg.innerHTML = `<span class="jd-disc"><span class="jd-ic">${ic()}</span></span><b class="jd-n"></b>`; dg._n = dg.querySelector('.jd-n'); dg._d = dg.firstChild; hud.appendChild(dg); }
    if (!dl || !dl.isConnected) { dl = document.createElement('div'); dl.id = 'jetdash-l'; dl.innerHTML = `<div class="jl-top"><span class="jl-ic">${ic()}</span><span class="jl-name">急加速</span><span class="jl-key"></span><b class="jl-n"></b></div><div class="jl-bar"><b class="jl-fill"></b></div>`; dl._k = dl.querySelector('.jl-key'); dl._n = dl.querySelector('.jl-n'); dl._f = dl.querySelector('.jl-fill'); bl.appendChild(dl); }
    const left = PA.dashLeft(), k = 1 - left / BURST.cd, poor = PA.fuel() < FUEL.burst * PA.useK() && !free(), t = now();
    if (wasLeft > 0 && left <= 0) { readyT = t; if (FX()) FX().snd('ready'); } wasLeft = left;
    const fresh = t - readyT < 0.5 && t >= readyT, sec = left > 0 ? left.toFixed(1) : '', no = t - (J.dashNo || -9) < 0.25;
    txt(dg._n, sec); const a = Math.round(k * 120) * 3 + 'deg'; if (dg._a !== a) { dg._a = a; dg._d.style.setProperty('--a', a); }
    cls(dg, 'cool', left > 0); cls(dg, 'poor', poor && left <= 0); cls(dg, 'fresh', fresh); cls(dg, 'no', no); cls(dg, 'on', !p.grounded || left > 0 || fresh);
    txt(dl._k, PA.phone() ? '' : G.K('sprint')); txt(dl._n, left > 0 ? sec + '秒' : poor ? '燃料不足' : '使用可'); wid(dl._f, k * 100); cls(dl, 'cool', left > 0); cls(dl, 'poor', poor && left <= 0); cls(dl, 'fresh', fresh); cls(dl, 'on', true);
  }

  // ---------------- the rockets left in 爆撃: a rack of them under the sights, each gone up out of it as it is fired, and their number ----------------
  // (the pieces are made once for a rack of that many; a shot only marks one of them)
  const RKT = '<svg viewBox="0 0 26 66" class="bk-r"><path class="bk-fl" d="M8 54 L13 66 L18 54 Z"/><path d="M7 40 L1 53 L1 57 L7 53 Z M19 40 L25 53 L25 57 L19 53 Z" fill="#8f5a2c"/><path d="M7 18 H19 V53 H7 Z" fill="#dfe3e0"/><path d="M14.5 18 H19 V53 H14.5 Z" fill="#aab1b0"/><path d="M13 1 C17.5 6 19 12 19 18 H7 C7 12 8.5 6 13 1 Z" fill="#ff8a34"/><path d="M13 1 C17.5 6 19 12 19 18 H14.5 C14.5 11 14 6 13 1 Z" fill="#d9651c"/><path d="M7 24 H19 V28 H7 Z" fill="#ff8a34"/><path d="M9 53 H17 V56 H9 Z" fill="#4a4540"/></svg>';
  const GONE = '<svg viewBox="0 0 26 66" class="bk-g"><path d="M13 2 C17.5 7 19 12 19 18 V40 L25 53 V57 L19 53 H7 L1 57 V53 L7 40 V18 C7 12 8.5 7 13 2 Z" fill="rgba(12,11,10,.5)" stroke="rgba(244,239,228,.5)" stroke-width="1.6"/></svg>';
  let rk = null;
  PA.rack = function () {
    const b = PA.bombing() ? B : null; if (!b) { if (rk) cls(rk, 'on', false); return; }
    const hud = document.getElementById('hud'); if (!hud) return;
    if (!rk || !rk.isConnected) { rk = document.createElement('div'); rk.id = 'bombrack'; rk.innerHTML = '<div class="bk-num"><b class="bk-n"></b><span class="bk-mx"></span></div><div class="bk-body"><div class="bk-row"></div><div class="bk-life"><div class="bk-time"><b class="bk-left"></b></div><span class="bk-sec"><b class="bk-s1"></b><small>秒</small></span></div></div>'; hud.appendChild(rk); rk._n = rk.querySelector('.bk-n'); rk._mx = rk.querySelector('.bk-mx'); rk._row = rk.querySelector('.bk-row'); rk._left = rk.querySelector('.bk-left'); rk._s1 = rk.querySelector('.bk-s1'); }
    if (rk._max !== b.max) { rk._max = b.max; rk._row.innerHTML = Array.from({ length: b.max }, (q, i) => `<span class="bk-s" style="--i:${i}">${GONE}${RKT}</span>`).join(''); rk._row.style.setProperty('--n', b.max); txt(rk._mx, '/ ' + b.max); rk._at = null; }
    if (rk._b !== b || rk._at !== b.n) {
      const shot = rk._b === b && rk._at !== null && b.n < rk._at, S = rk._row.children;
      for (let i = 0; i < S.length; i++) { const out = i >= b.n; cls(S[i], 'out', out); cls(S[i], 'fly', out && (S[i].classList.contains('fly') || (shot && i < rk._at))); cls(S[i], 'next', i === b.n - 1); if (!out) cls(S[i], 'fly', false); }
      if (shot) { const a = !rk._alt; rk._alt = a; cls(rk, 'sha', a); cls(rk, 'shb', !a); } else { cls(rk, 'sha', false); cls(rk, 'shb', false); }
      rk._b = b; rk._at = b.n; txt(rk._n, String(b.n)); cls(rk, 'low', b.n <= 3); cls(rk, 'none', b.n === 0);
    }
    wid(rk._left, U.clamp(b.t / b.T, 0, 1) * 100); txt(rk._s1, Math.max(0, b.t).toFixed(1)); cls(rk, 'late', b.t <= 2.5); cls(rk, 'on', true);
  };

  // ---------------- its drawings (parafx.js) on the class's own things ----------------
  { const ic = (k, e) => (G.Icons && G.Icons.has && G.Icons.has('pa:' + k) ? G.Icons.ch('pa:' + k, e) : e), c = CL().BY.para;
    if (c) { c.pas.icon = ic('fuel', c.pas.icon); for (const pair of CL().PERKS.para) for (const k of pair) k.icon = ic(k.id.slice(5), k.icon); }
    for (const id of ['jp_light', 'jp_pump', 'jp_tank', 'jp_shot', 'jp_emerg']) { const b = G.BUFF_BY_ID[id]; if (b) b.icon = ic(id, b.icon); }
    for (const [sk, t] of [[SK, 'm'], [UL, 'b']]) for (const b of G.SKILL_AUGS || []) if (b.skill === sk) b.icon = ic(t + '_' + b.id.slice(4 + sk.length), b.icon); }
  // (満タン離陸 and 燃料回収 fill what only this class has)
  for (const id of [`sk_${SK}_x_fuel`, `sk_${UL}_x_fill`]) { const b = G.BUFF_BY_ID[id]; if (b) b.need = () => PA.is(); }
})();
