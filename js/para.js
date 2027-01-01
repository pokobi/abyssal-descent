'use strict';
// 空挺兵 (the paratrooper): the jet pack and its fuel, its skill 誘導ミサイル (sk_missile), its ultimate 爆撃 (ult_bombrun), the 秘伝 and its boons.
//  - 燃料: a gauge (0..PA.max()) kept with the class's state (CL.state().fuel, saved by CL.keep). It comes back on the ground, and a foe felled
//    from the air gives some at once. Only the pack spends it: up FUEL.rise a second, held up at its height FUEL.hold, a 急加速
//    FUEL.burst at a stroke.
//  - the pack: the jump key held in the air (PA.move, from Player.update: after the jump, the wall jump, the water and the ladders have had
//    their say). It lifts as long as there is fuel, however high: to keep a height, the key is let go and
//    pressed again. Only where no fuel is spent does it stop, PA.HIGH m over the last floor. Walls, ceilings and the bounds of the map are the player's own (Player.physics).
//  - セカンドタンク (para_2b): run dry in the air, the tank is full again at once, every PA.SECOND s.
//  - 急加速 (para_2a): the run key in the air (a phone: the jump button tapped there): BURST.len m level, the way one steers.
//  - in the air every blow taken is harder (PA.takenK, asked by combat.js damagePlayer).
//  - P.jet tells the figure, the hands and the other screens what the pack does: 0 nothing, 1 lifting, 2 held up, 4 a burst.
// What is seen and heard is parafx.js's (G.ParaFx), told by js/coop/parasync.js to the others.
(function () {
  const PA = (G.Para = {}), A = G.abilities, C = G.combat, I = G.input, U = G.U, V = U.V;
  const CL = () => G.Classes, P = () => G.player, now = () => G.game.time;
  const SK = (PA.SK = 'sk_missile'), UL = (PA.UL = 'ult_bombrun');
  const FUEL = (PA.FUEL = { max: 100, rise: 40, hold: 20, burst: 15, back: 20, wait: 1.5, kill: 30 }); // (wait: s on the ground after the last of it was spent before any comes back)
  PA.HIGH = 30; PA.UP = 5.5; PA.UP2 = 11; PA.AIR = 0.2;
  // (急加速: off at v0 + out, dying away towards out with no step in it, over len m; the push holds the height for push s, then the fall comes back bit by bit)
  const BURST = (PA.BURST = { len: 9, v0: 2, out: 17, fade: 0.25, push: 0.2, T: 0.5, turn: 2, cd: 3, run: 11, air: 1.8, slide: 0.45 });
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
  // (the warning as it runs low: once each as 30%, 20% and 10% of the tank are passed on the way down, higher every time; another as it is out)
  const LOW = (PA.LOW = [0.3, 0.2, 0.1]), under = () => { const k = PA.fuel() / PA.max(); return LOW.filter((q) => k <= q).length; };
  const spend = (v) => { if (free()) return; const n = under(); PA.add(-v * PA.useK()); J.rest = 0; if (PA.fuel() <= 0 && second()) return; const m = under(); if (m > n && PA.fuel() > 0 && FX()) FX().snd('low' + m); };
  const out = () => { if (FX()) { FX().snd('dry'); FX().snd('empty'); } };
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
  const J = { rest: 9, h: 9, need: 0.04, used: true, base: null, burst: null, burstT: -9, t2: -99, mode: 0, low: false, tap: false };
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
    if (!PA.is()) { J.burst = null; p.jet = 0; return; }
    if (p.grounded) { J.base = p.pos.y; J.w = w; }
    const ok = freeBody(p) && !(p.glideT > 0);
    // (a press: held long enough it is the pack's - longer after a jump it made, so that a tap is a jump and no more)
    if (I.hit('jump')) { J.h = 0; const leap = p.vel.y > 4; J.need = leap ? 0.2 : 0.05; J.tap = !leap && !p.grounded && !(p.jumpBuf > 0 && p.coyote > 0); }
    const down = I.down('jump'); if (down) J.h += dt;
    // ---- 急加速
    const air = !p.grounded && !(p.coyote > 0);
    if (J.burst) J.run = 2.5; else if (J.run > 0) runOut(p, dt, wx, wz, wl, ok);
    if (J.burst) {
      const b = J.burst, hs = Math.hypot(p.vel.x, p.vel.z);
      // (over: on the ground, held by something, run into a wall, steered back against - what speed there is stays with you)
      if (!ok || p.grounded || b.t >= BURST.T || (b.v && hs < b.v * 0.5) || (b.t > BURST.push && wl > 0 && wx * b.d.x + wz * b.d.z < -0.3)) J.burst = null;
      else {
        if (wl > 0) { const a = U.clamp(Math.atan2(b.d.x * wz - b.d.z * wx, b.d.x * wx + b.d.z * wz), -BURST.turn * dt, BURST.turn * dt), c = Math.cos(a), n = Math.sin(a), x = b.d.x; b.d.x = x * c - b.d.z * n; b.d.z = x * n + b.d.z * c; }
        const t1 = b.t + dt, v1 = BURST.out + BURST.v0 * BURST.fade / dt * (Math.exp(-b.t / BURST.fade) - Math.exp(-t1 / BURST.fade)), v = Math.max(b.e, v1); b.t = t1; b.v = v;
        p.vel.x = b.d.x * v; p.vel.z = b.d.z * v; if (p._corr) p._corr.x = p._corr.z = 0;
        if (t1 < BURST.push) { p.vel.y = 0; if (p._corr) p._corr.y = 0; p._ay = 0; p.jet = 4; return; }
      }
    }
    const asked = PA.phone() ? J.tap && !down && J.h > 0 && J.h < 0.18 : I.hit('sprint'); if (!down) J.tap = false;
    if (asked && air && ok && has('para_2a')) {
      if (PA.dashLeft() > 0) { if (now() - J.burstT > 0.3) { if (FX()) FX().snd('dry'); } } else if (PA.fuel() < FUEL.burst * PA.useK() && !free()) { if (FX()) FX().snd('dry'); G.ui.toastSmall(CL().PERK.para_1a.icon + ' 燃料が足りない'); } else { startBurst(p, wx, wz, wl); p.jet = 4; return; }
    }
    // ---- the pack
    if (ok && air && down && J.h >= J.need) {
      if (PA.fuel() > 0) {
        const top = PA.base(p) + PA.high(), y = p.pos.y, up = PA.upV();
        // (over its height - a floor it left behind was higher -: let down gently, never dropped)
        const v = y > top + 0.4 ? -2.2 : U.clamp(Math.min((top - y) * 5, Math.sqrt(Math.max(0, top - y) * 36)), 0, up), roof = J.got > 0.6 && p.vel.y + (p._gN || 0) * dt < 0.01, rise = v > 0.6 && !roof; // (held up under a ceiling: it hangs)
        lift(p, v, has('para_1b') ? 70 : 48, dt); J.got = p.vel.y;
        spend((rise ? FUEL.rise : FUEL.hold) * dt); mode = rise ? 1 : 2;
        if (PA.fuel() <= 0) { mode = 0; J.told = true; out(); }
      } else if (!J.told) { J.told = true; out(); }
    } else J.got = 0;
    if (!down) J.told = false;
    if (J.burst && !mode && p.vel.y < 0) { p.vel.y += (p._gN || 0) * dt * (1 - U.clamp((J.burst.t - BURST.push) / (BURST.T - BURST.push), 0, 1)); mode = 4; }
    if (p.grounded || p.swimming) { if (J.rest < FUEL.wait) J.rest += dt; else PA.add(PA.backRate() * dt); } // (a plain jump stops the count, it does not begin it anew)
    p.jet = mode;
  };
  // what speed the burst left: in the air what is over a run wears off slowly (BURST.air); come down on the ground it runs out over BURST.slide s,
  // where the legs would have had it back at a run, or at a stand, within a stride. A wall, or steering back against it, ends it
  function runOut(p, dt, wx, wz, wl, ok) {
    J.run -= dt; const hs = Math.hypot(p.vel.x, p.vel.z), g = p.grounded && !p.sliding;
    if (!ok || p.sliding || (p.grounded && p.vel.y > 2)) { J.run = 0; J.gv = 0; return; }
    if (!g) { J.gv = 0; if (hs > BURST.run) { const k = (BURST.run + (hs - BURST.run) * Math.exp(-dt / BURST.air)) / hs; p.vel.x *= k; p.vel.z *= k; J.ax = p.vel.x; J.az = p.vel.z; J.av = hs * k; } else J.av = 0; return; }
    if (!J.gv) { if (!(J.av > BURST.run)) { J.run = 0; return; } J.gv = J.av; J.gx = J.ax / J.av; J.gz = J.az / J.av; J.av = 0; J.run = 1.2; }
    J.gv *= Math.exp(-dt / BURST.slide); const on = p.vel.x * J.gx + p.vel.z * J.gz;
    if (J.gv < 1.5 || on >= J.gv || on < J.gv * 0.3 || (wl > 0 && wx * J.gx + wz * J.gz < -0.3)) { J.run = 0; J.gv = 0; return; }
    p.vel.x += J.gx * (J.gv - on); p.vel.z += J.gz * (J.gv - on); if (p._corr) p._corr.x = p._corr.z = 0;
  }
  function startBurst(p, wx, wz, wl) {
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), d = V();
    // (the way one steers, or not at all: the way one faces. Always level: it does not lift)
    if (wl > 0) d.set(wx, 0, wz); if (d.lengthSq() < 1e-4) d.set(fx, 0, fz); d.normalize();
    // (e: the speed one had that way already - it is never slower than that)
    J.burst = { d, t: 0, v: 0, e: Math.max(0, p.vel.x * d.x + p.vel.z * d.z) }; if (!p.grounded) p.vel.y = 0; J.burstT = now(); spend(FUEL.burst);
    p.sprintToggle = true; p._spCancel = false; p.fovKick = Math.max(p.fovKick || 0, 9); if (p.sliding) p.endSlide();
    if (p.wj) p.wj = null; if (p.cutUse) p.cutUse();
    if (FX()) FX().burst(p.pos.clone(), d.clone());
  }
  // (s until the next one)
  PA.dashLeft = () => Math.max(0, BURST.cd - (now() - J.burstT));

  // ---------------- セカンドタンク (para_2b) ----------------
  // (run dry in the air, the tank is full again at once: PA.SECOND s until the next. Not written down with a run: a run taken up again has it ready)
  PA.SECOND = 30;
  PA.secondLeft = () => Math.max(0, PA.SECOND - (now() - J.t2));
  function second() {
    if (!has('para_2b') || PA.secondLeft() > 0 || !PA.airborne()) return false;
    J.t2 = now(); PA.gain(999, true); if (G.vfx.paraLift) G.vfx.paraLift(P().pos.clone()); return true;
  }

  // ---------------- 誘導ミサイル ----------------
  const MS = (PA.MS = { pick: 0.12, ring: 0.25, far: 20, v: 30, seek: 8.5, gap: 0.075, wall: 1.5, wallK: 0.5, burnT: 3, burnR: 2, burnK: 0.2, clus: 3, clusK: 0.5, late: 2, lateK: 1, fuel: 10, cut: 1, cutMax: 5 });
  PA.missiles = (sk) => { const p = A.scaleP(sk), m = A.skm(sk.id), n = p.n + (m.x_many ? 3 : 0); return { n, max: n, per: m.x_all ? 6 : 2, range: p.range + (m.x_far ? MS.far : 0), pick: MS.pick * (m.x_far ? 0.5 : 1) }; };
  const seen = (e, eye) => G.world.los(eye, e.centerPos()) || G.world.los(eye, V(e.pos.x, e.pos.y + (e.height || 1.6) * 0.9, e.pos.z));
  const fit = (e) => e.alive && !e.ally && !e.dying && !e.burrowed && !e.untargetable && !e.unseen;
  // (every foe inside the ring of PA.lockUi is taken, one after another, the nearest the sights first; what was begun on one is kept while another is in the way)
  function lockTrack(s, dt) {
    const q = PA.missiles(s.sk), L = (s.picks = (s.picks || []).filter((e) => e.alive && !e.dying)), max = q.max, eye = G.camera.getWorldPosition(V()), f = P().look ? P().look() : P().forward();
    const prog = s.prog || (s.prog = new Map()), cand = (s.cand = []); let best = null, ba = 9;
    if (L.length < max) for (const e of G.enemies.inRadius(eye, q.range)) {
      if (!fit(e) || L.includes(e)) continue;
      const c = e.centerPos().sub(eye), l = c.length() || 1, a = Math.acos(Math.max(-1, Math.min(1, c.dot(f) / l))) - Math.atan2((e.radius || 0.5) * 0.8, l);
      if (a > 1 || !seen(e, eye)) continue;
      cand.push(e); if (a > MS.ring) continue;
      const w = a - (e === s.look ? 0.05 : 0); if (w < ba) { best = e; ba = w; }
    }
    s.look = best;
    if (best) { const t = (prog.get(best) || 0) + dt, need = (s.need = q.pick * G.SkillCast.quick()); prog.set(best, t); if (t >= need) { L.push(best); s.look = null; if (G.sfx.markLock) G.sfx.markLock(L.length - 1); P().addShake(0.02); } }
    s.max = max; s.n = q.n; s.per = q.per;
    return L.length / Math.max(1, max);
  }
  if (G.SkillCast) G.SkillCast.set({ [SK]: { k: 'charge', dmg: false, noArc: true, track: lockTrack, spot: () => ({ ok: true, loops: [], marks: [] }), say: '円に入れた敵をロックオン' } });
  // ---- the sign of it, from the moment the key goes down: a ring as wide as what it takes, brackets closing on each foe, and how many it has ----
  let lk = null, lkWas = null;
  const SQ = 'M-1 -.5 V-1 H-.5 M.5 -1 H1 V-.5 M1 .5 V1 H.5 M-.5 1 H-1 V.5';
  PA.lockUi = function () {
    const c = G.SkillCast && G.SkillCast.now(), p = P(), id = c && ((c.sk && c.sk.id) || (p && p.skills[c.slot] && p.skills[c.slot].id)), s = id === SK && p && !p.dead ? c : null;
    if (!s) { if (lkWas) { lkWas = null; if (lk) cls(lk, 'on', false); } return; }
    const hud = document.getElementById('hud'); if (!hud) return;
    if (!lk || !lk.isConnected) {
      lk = document.createElement('div'); lk.id = 'lockon';
      lk.innerHTML = '<svg class="lk-ring" viewBox="-100 -100 200 200"><circle class="lk-e" r="96"/><circle class="lk-c" r="96"/><path class="lk-t" d="M0 -100V-86M0 100V86M-100 0H-86M100 0H86"/></svg><div class="lk-w"><span>ロックオン</span><b></b><small></small></div><div class="lk-f"></div>';
      hud.appendChild(lk); const q = (k) => lk.querySelector(k); lk._r = q('.lk-ring'); lk._w = q('.lk-w'); lk._b = q('.lk-w b'); lk._s = q('.lk-w small'); lk._f = q('.lk-f'); lk._pool = [];
    }
    lkWas = s; cls(lk, 'on', true);
    const W = innerWidth, H = innerHeight, cam = G.camera, m5 = cam.projectionMatrix.elements[5], R = Math.round(Math.tan(MS.ring) * m5 * H / 2), box = hud.getBoundingClientRect(), zk = box.width / (hud.offsetWidth || box.width || 1) || 1;
    if (lk._R !== R || lk._z !== zk) { lk._R = R; lk._z = zk; lk._r.style.width = lk._r.style.height = (2 * R / zk).toFixed(0) + 'px'; lk._w.style.top = `calc(50% - ${(R / zk).toFixed(0)}px)`; }
    const L = s.picks || [], max = s.max || PA.missiles(s.sk || p.skills[c.slot]).max; cls(lk, 'got', L.length > 0); txt(lk._b, `${L.length} / ${max}`);
    txt(lk._s, L.length ? '離すと発射' : '敵を円に入れる');
    const share = new Map(); if (L.length && s.n) for (const e of PA.share(L, s.n, s.per)) share.set(e, (share.get(e) || 0) + 1);
    let n = 0; const eye = cam.getWorldPosition(V());
    for (const e of L.concat(s.cand || [])) {
      if (n >= 24) break; const at = e.centerPos(), d = at.distanceTo(eye), v = at.project(cam); if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
      let o = lk._pool[n]; if (!o) { o = lk._pool[n] = document.createElement('div'); o.innerHTML = `<svg viewBox="-1.1 -1.1 2.2 2.2"><path class="lk-se" d="${SQ}"/><path class="lk-sq" d="${SQ}"/></svg><b></b>`; o._t2 = o.querySelector('b'); lk._f.appendChild(o); } n++;
      const got = L.includes(e), k = got ? 1 : Math.min(1, ((s.prog && s.prog.get(e)) || 0) / (s.need || 1)), h = U.clamp((e.height || 1.8) * 0.62 * m5 * H / 2 / Math.max(1, d), 15, 150) * (got ? 1 : 1.7 - 0.7 * k);
      cls(o, 'lk-o', true); cls(o, 'got', got); cls(o, 'near', !got && e === s.look); cls(o, 'hide', false); txt(o._t2, got ? '×' + (share.get(e) || 0) : '');
      o.style.transform = `translate(${(((v.x + 1) / 2 * W - box.left) / zk).toFixed(1)}px, ${(((1 - v.y) / 2 * H - box.top) / zk).toFixed(1)}px)`; const sz = (2 * h / zk).toFixed(0) + 'px'; if (o._sz !== sz) { o._sz = sz; o.style.setProperty('--s', sz); }
    }
    for (let i = n; i < lk._pool.length; i++) cls(lk._pool[i], 'hide', true);
  };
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
        if (G.vfx.paraHit) G.vfx.paraHit(hp, 1, o.info && o.info.el);
        if (C.felled(t)) felled(o);
        if (m.x_fuel) PA.gain(MS.fuel * m.x_fuel);
        if (m.x_burn) burn(hp, MS.burnR, o.dmg * MS.burnK, SK);
        if (m.x_cluster) for (const q of G.enemies.inRadius(hp, MS.clus)) if (q !== t && q.alive && !q.ally) hurt(q, o.dmg * MS.clusK, q.centerPos());
        if (m.x_late && !o.late && !o.cast.late.has(t)) { o.cast.late.add(t); A.task(() => later(t, o), MS.late, SK); }
      },
      onHitWorld: (wh) => { if (G.vfx.paraHit) G.vfx.paraHit(wh.point, 0.8, o.info && o.info.el); const q = wh.point.clone().addScaledVector(wh.normal, 0.15); C.explode(q, MS.wall, o.dmg * MS.wallK, Object.assign({ src: 'skill', sk: SK, noFx: true, los: true, small: true, knock: 3 }, o.info)); if (m.x_burn) burn(q, MS.burnR, o.dmg * MS.burnK, SK); },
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
  const BR = (PA.BR = { gap: 0.3, v: 46, up: 4.5, burnT: 3, burnK: 0.12, side: 0.16, sideK: 0.45, ext: 0.5, extMax: 4, cut: 3, nukeR: 10, nukeK: 5, climb: 6.5, take: 0.4, stop: 0.6 });
  PA.bomb = () => B;
  PA.bombing = () => !!B && !!P() && !P().dead;
  // (the launcher is carried while there are rockets, and until the last has kicked - or may still bring more back, 連鎖 - then the gun is taken up again, floating or not)
  const armed = () => PA.bombing() && (B.n > 0 || B.cd > (B.m.x_long && B.ext < BR.extMax ? -1.1 : -0.1));
  A.newCast[UL] = function (sk, p, m, sc) {
    const me = P(), W = G.weapons; if (me.dead || me.liftLock || me.duelLock) return false;
    const i = me.weapons[me.wIdx] ? me.wIdx : me.weapons.findIndex((x) => x); if (me.meleeMode && i >= 0 && W.switchTo) W.switchTo(i);
    if (i >= 0 && W.interruptReload) W.interruptReload(me.weapons[i]);
    const n = p.n + (m.x_more ? 6 : 0);
    B = { t: p.dur, T: p.dur, el: 0, n, max: n, dmg: sc(p.dmg), r: p.r * (m.x_wide ? 1.4 : 1), cd: 0.45, k: 0, ext: 0, m, sk, area: G.game.area, y0: null, was: me.grounded };
    C.temp(UL, p.dur, {}, sk.def.icon, sk.def.name);
    if (m.x_fill) PA.gain(999);
    if (me.sliding) me.endSlide(); me.grounded = false; me.coyote = 0; me.vel.y = Math.max(me.vel.y, 5);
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
  // the rockets: from the launcher's tubes, one after another (over the shoulders, one side and the other, with none in the hands), at what the sights are on
  function rocket(k, small) {
    const p = P(), f = p.look ? p.look() : p.forward(), r = V(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), w = G.world, side = B.k % 2 ? 1 : -1, eye = G.camera.position.clone();
    const at = p.pos.clone().add(V(0, (p.eyeH || 1.62) + 0.06, 0)).addScaledVector(r, side * 0.5).addScaledVector(f, 0.25); if (G.weapons.stood === LAUNCHER) { const q = TUBES[B.k % 4]; at.copy(G.weapons.muzzleWorld()).addScaledVector(r, q[0]); at.y += q[1]; } if (!w.los(p.chestPos(), at)) at.copy(p.chestPos());
    const h = w.raycast(eye, f, 120), eh = G.enemies.raycast(eye, f, h ? h.t : 120, 0.1), to = eye.clone().addScaledVector(f, Math.max(4, eh ? eh.t : h ? h.t : 120));
    const dir = to.sub(at).normalize(); if (k) dir.applyAxisAngle(V(0, 1, 0), k);
    const b = B, m = b.m, dmg = b.dmg * (small ? BR.sideK : 1), rr = b.r * (small ? 0.6 : 1);
    C.spawnProjectile({ kind: 'rocket', look: 'pa_rocket', pos: at, vel: dir.clone().multiplyScalar(BR.v), owner: 'player', dmg, explode: rr, radius: 0.22, life: 4, info: { src: 'skill', sk: UL, ult: true, small: !!small, knock: small ? 4 : 9, eliteBonus: m.x_ap ? 0.3 : 0 },
      onDetonate: (q) => boom(b, q.pos.clone(), rr, dmg, Object.assign({}, q.info, { struck: q.struck })) });
    if (!small && G.vfx.paraShot) G.vfx.paraShot(at.clone(), dir.clone(), 1.2, G.weapons.stood === LAUNCHER ? 1.25 : 0.3);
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
    p.lastShotT = now(); p.addShake(0.16); if (G.CastAnim) G.CastAnim.cut('fire'); if (G.ParaFx) G.ParaFx.kick(B.k); G.weapons.standKick(0.9);
    if (G.game.search) G.game.cancelSearch('射撃で探索を中断');
  }
  // 大型爆弾: once a run, lobbed at what the sights are on as the last rocket is away (or as the time runs out with some left); a low arc, so that no ceiling is in its way
  function nuke(b) {
    if (!b.m.x_nuke || b.nuked) return; b.nuked = true;
    const p = P(), w = G.world, f = p.look ? p.look() : p.forward(), eye = G.camera.position.clone(), h = w.raycast(eye, f, 120), lim = h ? h.t : 60, eh = G.enemies.raycast(eye, f, lim, 0.1);
    const at = p.chestPos().clone(), d = eye.addScaledVector(f, Math.max(4, eh ? eh.t : lim)).sub(at), T = U.clamp(d.length() / 42, 0.4, 2.6), g = Math.min(26, 9.6 / (T * T));
    const vel = d.multiplyScalar(1 / T); vel.y += g * (G.gravK ? G.gravK() : 1) * T / 2;
    C.spawnProjectile({ kind: 'rocket', look: 'pa_bomb', pos: at, vel, grav: g, owner: 'player', dmg: b.dmg * BR.nukeK, explode: BR.nukeR, radius: 0.3, life: 6, info: { src: 'skill', sk: UL, ult: true, knock: 16, eliteBonus: b.m.x_ap ? 0.3 : 0 },
      onDetonate: (q) => { if (G.vfx.paraNuke) G.vfx.paraNuke(q.pos.clone(), BR.nukeR); boom(b, q.pos.clone(), BR.nukeR, b.dmg * BR.nukeK, Object.assign({}, q.info, { noFx: !!G.vfx.paraNuke, los: true })); } });
    p.addShake(0.4); if (G.ParaFx) { G.ParaFx.kick(b.k); G.ParaFx.snd('launch'); }
  }
  // (what the gun in hand gives way to meanwhile: weapons.js W.standIn)
  // (its launcher: in the hands once the pack has been pulled. No arm of the shops or the codex: known by its id alone)
  const LAUNCHER = (G.WEAPON_BY_ID.pa_pod = { id: 'pa_pod', name: '爆撃ロケット', arch: 'rocket', parts: 'pod', rarity: 'common', finish: 'olive', one: true, own: true, aim: { zoom: 1.8, time: 0.25 } });
  const TUBES = [[-0.028, 0.028], [0.028, -0.028], [0.028, 0.028], [-0.028, -0.028]];
  const POD = '<svg class="nh-si" viewBox="0 0 264 104" fill="#F4EFE4"><path d="M8 20h150v14H8zM8 70h150v14H8zM22 38h122v28H22zM164 24h44l26 5-26 5h-44zM164 74h44l26 5-26 5h-44zM170 44h48c16 0 30 4 40 8-10 4-24 8-40 8h-48l-10-8z"/></svg>';
  G.weapons.standIns.push({ id: 'bomb', on: armed, name: () => '爆撃ロケット', icon: () => G.SKILL_BY_ID[UL].icon, art: () => POD, n: () => B.n, max: () => Math.max(B.max, B.n), gun: () => (B.el >= BR.take ? LAUNCHER : null) });
  function bombTick(dt) {
    if (!B) return; const p = P(), b = B;
    if (p.dead || b.area !== G.game.area || !p.temps.has(UL)) { if (b.area !== G.game.area || p.dead) { p.temps.delete(UL); p.recalc(); B = null; return; } b.t = 0; }
    b.t -= dt; b.cd -= dt; b.el += dt; { const M = G.weapons.stood === LAUNCHER && G.weapons.getModel && G.weapons.getModel(); if (M && M.noses) M.noses.forEach((o, i) => { o.visible = i < b.n; }); }
    if (b.n > 0 && !p.weapon && I.mouse[0] && b.cd <= 0) fire();
    if (b.n <= 0 && b.cd <= 0) nuke(b);
    if (b.t > 0) return;
    B = null; C.untemp(UL); J.h = 0; J.need = 0.05;
    if (b.m.x_fill) PA.gain(999);
    if (G.ParaFx) G.ParaFx.snd('bombEnd');
    nuke(b);
  }
  // (its key once more: over at once, as when its time is up; its cooldown runs from there)
  PA.stop = () => { if (!PA.bombing() || B.el < BR.stop) return false; B.t = 0; return true; };
  if (G.SkillCast) G.SkillCast.T[UL] = { k: 'finish', on: () => PA.bombing() && B.t > 0, rest: () => (B ? B.t : 0), end: () => PA.stop() };
  // (the trigger of the gun in hand is the rockets' while there are any: as 連続射撃's is - weapons.js W.rapidLeft, W.rapidRun)
  { const W = G.weapons, l0 = W.rapidLeft, r0 = W.rapidRun, pod = { n: 0, max: 0, pod: true };
    W.rapidLeft = function () { const p = P(); if (p && armed() && p.weapon && !p.meleeMode) { pod.n = B.n; pod.max = B.max; return pod; } return l0.apply(W, arguments); };
    W.rapidRun = function (w, s, trig) { const q = W.rapidLeft(); if (!q || !q.pod) return r0.apply(W, arguments); if (!(trig || W.trigBuf > 0)) return; if (B.cd > 0 || B.n <= 0) return; W.trigBuf = 0; W.cool = 0.12; fire(); }; }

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
    if (p.dead) { p.jet = 0; J.burst = null; }
    if (FX()) FX().tick(dt);
    PA.hud(dt); PA.rack(); PA.lockUi();
  };
  PA.onKill = function () { if (PA.airborne()) PA.gain(FUEL.kill, true); };
  PA.reset = function () { B = null; Object.assign(J, { rest: 9, h: 9, need: 0.05, base: null, burst: null, burstT: -9, t2: -99, told: false, tap: false, got: 0 }); upAge = 9; const p = P(); if (p) { p.jet = 0; if (p.temps) p.temps.delete(UL); } };

  // ---------------- the gauge: under the health, and a thin one by the sights while the pack is at work ----------------
  let el = null, eg = null, seenT = 0;
  const cls = (e, k, on) => { const c = e._c || (e._c = {}); on = !!on; if (c[k] !== on) { c[k] = on; e.classList.toggle(k, on); } };
  const txt = (e, v) => { if (e._t !== v) { e._t = v; e.textContent = v; } };
  const wid = (e, v) => { v = v.toFixed(1) + '%'; if (e._w !== v) { e._w = v; e.style.width = v; } };
  function build() {
    const bl = document.getElementById('hud-bl'), hud = document.getElementById('hud'); if (!bl || !hud) return false;
    if (!el || !el.isConnected) {
      el = document.createElement('div'); el.id = 'jetfuel'; el.style.setProperty('--jc', CL().BY.para.col);
      el.innerHTML = '<div class="jf-top"><span class="jf-name">燃料</span><b class="jf-n"></b><span class="jf-mx"></span><b class="jf-t2"></b></div><div class="jf-bar"><b class="jf-fill"></b><b class="jf-new"></b></div><div class="jf-two"><u></u></div><b class="jf-up"></b>';
      const q = (c) => el.querySelector(c); el._n = q('.jf-n'); el._mx = q('.jf-mx'); el._fill = q('.jf-fill'); el._new = q('.jf-new'); el._up = q('.jf-up'); el._t2 = q('.jf-t2'); el._two = q('.jf-two u'); el._seq = upSeq; bl.appendChild(el);
    }
    if (!eg || !eg.isConnected) { eg = document.createElement('div'); eg.id = 'jetgauge'; eg.innerHTML = '<svg viewBox="-120 -60 240 120" class="ja-svg"><path class="ja-edge" d="M86.6 50.0 A100 100 0 0 0 86.6 -50.0" pathLength="100"/><path class="ja-bed" d="M86.6 50.0 A100 100 0 0 0 86.6 -50.0" pathLength="100"/><path class="jg-fill" d="M86.6 50.0 A100 100 0 0 0 86.6 -50.0" pathLength="100"/><path class="jg-new" d="M86.6 50.0 A100 100 0 0 0 86.6 -50.0" pathLength="100"/><path class="j2-edge" d="M78 45 A90 90 0 0 0 78 -45" pathLength="100"/><path class="j2-bed" d="M78 45 A90 90 0 0 0 78 -45" pathLength="100"/><path class="j2-fill" d="M78 45 A90 90 0 0 0 78 -45" pathLength="100"/></svg><b class="jg-n"></b><b class="jg-up"></b>'; eg.style.setProperty('--jc', CL().BY.para.col); const g = (c) => eg.querySelector(c); eg._f = g('.jg-fill'); eg._new = g('.jg-new'); eg._two = g('.j2-fill'); eg._n = g('.jg-n'); eg._up = g('.jg-up'); eg._seq = upSeq; hud.appendChild(eg); }
    return true;
  }
  PA.hud = function (dt) {
    if (!PA.is()) { if (el) cls(el, 'on', false); if (eg) cls(eg, 'on', false); return; }
    if (!build()) return;
    const p = P(), f = PA.fuel(), mx = PA.max(), low = f <= mx * LOW[0], work = p.jet > 0;
    cls(el, 'on', true); cls(el, 'low', low); cls(el, 'work', work); cls(el, 'wait', !work && J.rest < FUEL.wait && f < mx - 0.01);
    txt(el._n, String(Math.floor(f + 1e-6))); txt(el._mx, '/ ' + mx); wid(el._fill, f / mx * 100);
    const t2 = has('para_2b'), l2 = t2 ? PA.secondLeft() : 0, k2 = 1 - l2 / PA.SECOND;
    cls(el, 'two', t2); cls(el, 'cool2', l2 > 0); cls(eg, 'two', t2); cls(eg, 'cool2', l2 > 0); if (t2) { wid(el._two, k2 * 100); txt(el._t2, l2 > 0 ? String(Math.ceil(l2)) : ''); const h2 = (k2 * 100).toFixed(1) + ' 200'; if (eg._h2 !== h2) { eg._h2 = h2; eg._two.style.strokeDasharray = h2; } }
    upAge += dt;
    if (el._seq !== upSeq) {
      el._seq = upSeq; txt(el._up, '+' + Math.round(upN)); el._new.style.left = (upFrom / mx * 100).toFixed(1) + '%'; el._new.style.width = (Math.max(0, f - upFrom) / mx * 100).toFixed(1) + '%';
      const a = !el._alt; el._alt = a; cls(el, 'upa', a); cls(el, 'upb', !a);
    } else if (upAge > 1.4) { cls(el, 'upa', false); cls(el, 'upb', false); }
    seenT = f >= mx - 0.01 ? Math.max(0, seenT - dt) : 0.5; // (there until it is full again)
    // (what came in at one stroke is told where one looks: the piece it added lights up, its number beside it)
    if (eg._seq !== upSeq) {
      eg._seq = upSeq; txt(eg._up, '+' + Math.round(upN)); eg._new.style.strokeDasharray = `0 ${(upFrom / mx * 100).toFixed(1)} ${(Math.max(0, f - upFrom) / mx * 100).toFixed(1)} 200`;
      const a = !eg._alt; eg._alt = a; cls(eg, 'upa', a); cls(eg, 'upb', !a);
    } else if (upAge > 1.2) { cls(eg, 'upa', false); cls(eg, 'upb', false); }
    if (upAge < 1.2) seenT = Math.max(seenT, 0.1);
    // (爆撃 has its own sign there, and burns none of it)
    const show = seenT > 0 && !p.dead && !B; cls(eg, 'on', show); if (!show) return;
    cls(eg, 'dim', !work && upAge > 1.2); cls(eg, 'low', low); cls(eg, 'wait', !work && J.rest < FUEL.wait && f < mx - 0.01); txt(eg._n, String(Math.floor(f + 1e-6)));
    const h = (f / mx * 100).toFixed(1) + ' 200'; if (eg._h !== h) { eg._h = h; eg._f.style.strokeDasharray = h; }
  };

  // 急加速 as the row of keys tells it (ui.js, mobilehud.js): null for who has none, else the s left of cd, and whether the fuel is short of it
  PA.dash = () => (PA.is() && has('para_2a') ? { left: PA.dashLeft(), cd: BURST.cd, poor: PA.fuel() < FUEL.burst * PA.useK() && !free() } : null);

  // ---------------- 爆撃's own sign, well under the sights so that they stand free: the rockets left in a row, one by one, and under them the time left as a thin line ----------------
  const ROCKET = 'M0 -17 C2.7 -13.5 3.7 -10 3.7 -6 V8 H-3.7 V-6 C-3.7 -10 -2.7 -13.5 0 -17 Z M-3.7 10.5 H3.7 V16 H-3.7 Z';
  const rockets = (n) => { const w = Math.min(22, 290 / n); return Array.from({ length: n }, (q, i) => `<path transform="translate(${((i - (n - 1) / 2) * w).toFixed(1)} 0)" d="${ROCKET}"/>`).join(''); };
  let rk = null;
  PA.rack = function () {
    const b = PA.bombing() ? B : null; if (!b) { if (rk) { cls(rk, 'on', false); rk._b = null; } return; }
    const hud = document.getElementById('hud'); if (!hud) return;
    if (!rk || !rk.isConnected) {
      rk = document.createElement('div'); rk.id = 'bombrack';
      rk.innerHTML = '<svg viewBox="-150 -20 300 40" class="bk-row"></svg><b class="bk-n"></b><div class="bk-bar"><i class="bk-time"></i></div><b class="bk-sec"></b><span class="bk-stop"><kbd></kbd>キャンセル</span>';
      hud.appendChild(rk); const q = (c) => rk.querySelector(c); rk._n = q('.bk-n'); rk._s1 = q('.bk-sec'); rk._row = q('.bk-row'); rk._time = q('.bk-time'); rk._key = q('kbd');
    }
    const max = Math.max(b.max, b.n); if (rk._max !== max) { rk._max = max; rk._row.innerHTML = rockets(max); rk._at = null; }
    if (rk._b !== b || rk._at !== b.n) {
      const L = rk._row.children; for (let i = 0; i < L.length; i++) cls(L[i], 'bk-gone', i >= b.n);
      rk._b = b; rk._at = b.n; txt(rk._n, String(b.n)); cls(rk, 'low', b.n <= 3); cls(rk, 'out', b.n <= 0);
    }
    txt(rk._key, I.skillKey(0));
    wid(rk._time, U.clamp(b.t / b.T, 0, 1) * 100); txt(rk._s1, Math.max(0, b.t).toFixed(1)); cls(rk, 'late', b.t <= 2.5); cls(rk, 'on', true);
  };

  // ---------------- its drawings (parafx.js) on the class's own things ----------------
  { const ic = (k, e) => (G.Icons && G.Icons.has && G.Icons.has('pa:' + k) ? G.Icons.ch('pa:' + k, e) : e), c = CL().BY.para;
    if (c) { c.pas.icon = ic('fuel', c.pas.icon); for (const pair of CL().PERKS.para) for (const k of pair) k.icon = ic(k.id.slice(5), k.icon); }
    for (const id of ['jp_light', 'jp_pump', 'jp_tank', 'jp_shot', 'jp_emerg']) { const b = G.BUFF_BY_ID[id]; if (b) b.icon = ic(id, b.icon); }
    for (const [sk, t] of [[SK, 'm'], [UL, 'b']]) for (const b of G.SKILL_AUGS || []) if (b.skill === sk) b.icon = ic(t + '_' + b.id.slice(4 + sk.length), b.icon); }
  // (満タン離陸 and 燃料回収 fill what only this class has)
  for (const id of [`sk_${SK}_x_fuel`, `sk_${UL}_x_fill`]) { const b = G.BUFF_BY_ID[id]; if (b) b.need = () => PA.is(); }
})();
