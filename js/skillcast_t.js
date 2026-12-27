'use strict';
// Which way each skill and ultimate is set off, and what is shown and gathered while it is in hand (skillcast.js: the kinds, and what an entry
// may have). One that is not here goes off as its key goes down.
(function () {
  const SC = G.SkillCast, A = G.abilities, C = G.combat, U = G.U, V = U.V;
  const P = () => G.player, R = SC.R;
  // the numbers of a skill as its cast has them now (its augments and boons in them)
  const pOf = (sk) => A.scaleP(sk);
  // a circle where you aim, as far as the skill's own aim goes: r (sk) the reach of what lands there
  const spot = (range, r) => (sk) => { const q = SC.aimAt(range), o = SC.ringAt(q.p, r(sk)); o.ok = q.ok; return o; };
  const zone = (range) => spot(range, (sk) => pOf(sk).r);
  // a gravity well: the ring as far as it draws in and holds (combat.js zoneHold), and in it, broken, how far its blast at the end goes: k times its r
  const well = (range, k) => (sk) => { const r = pOf(sk).r, o = spot(range, () => r * C.WELL)(sk), c = o.at; o.loops.push({ pts: SC.ringPts(c.x, c.z, r * k(sk) * (1 + (P().stats.explosionRadius || 0)), 64), y: c.y, closed: true, fade: 0, w: 0.07, k: 0.75, dash: true }); return o; };
  const level = () => { const f = P().forward(); f.y = 0; return f.lengthSq() > 1e-6 ? f.normalize() : V(0, 0, -1); };
  // (for the other tables: skillcast_a.js - _d.js)
  SC.H = { pOf, spot, zone, well, level };
  // the way a rush goes, on the floor: in the air, on the floor under you
  const foot = () => { const p = P(), c = p.pos.clone(); if (!p.grounded) { const f = G.world.floorBelow(c.x, c.y + 0.5, c.z); if (f > -50) c.y = f; } return c; };
  const rush = (len, w) => (sk, s) => { s.len = s.len === undefined ? len(sk, s.lv - 1) : s.len + (len(sk, s.lv - 1) - s.len) * 0.2; return SC.bandAt(foot(), level(), s.len, w(sk)); };

  // ---------------- 標的指定: the foes looked at while its key is held, one after another ----------------
  // (the one nearest the sights within PICK of them is taken once it has been looked at for PICK_T s; a ring at its feet and its number on
  // it, seen through walls (vfx.js markNums), from then on, and how many of how many by the crosshair. Let go before any was taken, it marks those in sight as it always did. 手早い仕込み: looked at for less)
  const PICK = Math.cos(0.075), PICK_T = 0.1;
  const seen = (e) => { const eye = G.camera.getWorldPosition(V()); return G.world.los(eye, e.centerPos()) || G.world.los(eye, V(e.pos.x, e.pos.y + (e.height || 1.6) * 0.9, e.pos.z)); };
  function markTrack(s, dt) {
    const max = A.markMax(s.sk), L = s.picks = (s.picks || []).filter((e) => e.alive && !e.dying);
    if (L.length < max) {
      const eye = G.camera.getWorldPosition(V()), f = P().forward(); let best = null, bk = PICK;
      for (const e of G.enemies.inRadius(eye, 80)) {
        if (!e.alive || e.ally || e.dying || L.includes(e)) continue;
        const c = e.centerPos().sub(eye), l = c.length(), k = c.dot(f) / (l || 1);
        // (a big one, or one close by, is as wide as it looks)
        const wide = Math.cos(Math.min(0.6, Math.atan2((e.radius || 0.5) * 0.9, l) + 0.05));
        if (k > Math.min(bk, wide) && (!best || k > bk) && seen(e)) { best = e; bk = Math.max(k, bk); }
      }
      if (best !== s.look) { s.look = best; s.lookT = 0; } else if (best && (s.lookT += dt) >= PICK_T * SC.quick()) { L.push(best); s.look = null; if (G.sfx.markLock) G.sfx.markLock(L.length - 1); P().addShake(0.02); }
    }
    s.max = max; if (G.vfx.markNums) G.vfx.markNums(L);
    return L.length / Math.max(1, max);
  }
  const markSpot = (sk, s) => ({ ok: true, loops: [], marks: (s.picks || []).map((e) => [e.pos.x, e.pos.z, Math.max(0.7, (e.radius || 0.5) * 1.5), e.pos.y]) });

  // ---------------- 剣舞: what is left of it, in six blades sent to one spot ----------------
  const stormOn = () => { const p = P(); return !!(p.bladesUlt && p.bladesT > 0 && !(G.game.time - (A.stormAt || -9) < 0.6)); };
  function stormEnd(sk) {
    const p = P(), n = p.bladesN || 6, left = p.bladesT, dmg = (p.bladesDps * left) / n, r = p.bladesR || 3, t = G.game.time, aim = A.aim(60, true);
    const to = aim.e ? aim.e.centerPos() : aim.point ? aim.point.clone() : p.chestPos().addScaledVector(p.forward(), 40);
    p.bladesT = 0; p.bladesUlt = false;
    for (let i = 0; i < n; i++) {
      const a = t * 3.2 + 0.3 + (i / n) * Math.PI * 2, o = V(p.pos.x + Math.cos(a) * r, p.pos.y + 1, p.pos.z + Math.sin(a) * r);
      // (a blade behind a wall comes from beside you)
      const from = G.world.los(p.chestPos(), o) ? o : p.chestPos();
      A.task(() => {
        const pr = C.spawnProjectile({ kind: 'sblade', pos: from.clone(), vel: to.clone().sub(from).normalize().multiplyScalar(42), owner: 'player', dmg: C.scale(dmg), radius: 0.4, pierce: 99, life: 2.4,
          info: { src: 'skill', sk: 'ult_bladestorm', ult: true, knock: 5 } });
        if (pr) G.fx.sparks(from, null, 5, 0xe0e8ff, 5);
        G.sfx.whoosh(0.5, 0.9 + i * 0.05);
      }, 0.1 + i * 0.035);
    }
    if (G.CastAnim) G.CastAnim.play('ult_bladestorm_end');
    p.addShake(0.12);
  }

  // ---------------- 不屈の城塞: what it stood up to, given back all round ----------------
  const BACK = 0.3, BACK_R = 8;
  const bastOn = () => { const p = P(), q = p.temps && p.temps.get('ult_bastion'); return !!(q && q.t > 0 && !(G.game.time - (A.bastAt || -9) < 0.6)); };
  function bastEnd(sk) {
    const p = P(), took = A.bastTook || 0, dmg = took * BACK * A.ultPower(sk), c = p.pos.clone(), dur = 0.3;
    A.bastTook = 0; C.untemp('ult_bastion');
    if (A.bastVx) { A.bastVx.end(0.15); A.bastVx = null; }
    if (G.CastAnim) G.CastAnim.play('ult_bastion_end');
    A.task(() => {
      if (p.dead) return;
      G.vfx.nova(c, BACK_R, dur, { style: 'gold' }); G.sfx.explosion && G.sfx.explosion(c, 0.7); G.sfx.magic(c, 'holy'); p.addShake(0.35);
      A.radial(c, BACK_R, dur, (e) => {
        const d = e.pos.clone().sub(c).setY(0); if (d.lengthSq() < 1e-4) d.copy(level()); d.normalize();
        if (dmg >= 1) C.damageEnemy(e, dmg, { src: 'skill', sk: 'ult_bastion', ult: true, knock: 16, dir: d.setY(0.35) }); else e.knockback(d, 16);
      });
    }, 0.17);
  }

  SC.set({
    // ---- held to gather
    spear: { k: 'charge', loop: 'steel' },
    fireball: { k: 'charge', loop: 'fire', up: { r: R } },
    magnet: { k: 'charge', loop: 'dark', up: { r: R } },
    sk_shieldrush: { k: 'charge', loop: 'air', spot: rush((sk, i) => A.shieldDist(sk, false, i), (sk) => pOf(sk).w * 2) },
    ult_mark: { k: 'charge', dmg: false, track: markTrack, count: (s) => `${(s.picks || []).length}/${s.max || 0}`, spot: markSpot, say: '照準を合わせた敵を順に指定' },
    ult_bandolier: { k: 'charge', dmg: false, loop: 'steel', begin: (s) => { A.bandolierPlan(s.sk); }, go: 'ult_bandolier_go', say: '1か所に集中' },
    // ---- set where it is shown
    gravity: { k: 'place', spot: well(40, (sk) => (A.skm(sk.id).x_crush ? 0.84 : 0.6)) },
    decoy: { k: 'place', spot: (sk) => {
      const q = SC.aimAt(8), o = SC.ringAt(q.p, 0.55), L = A.decoyAt(q.p, A.skm(sk.id).x_twin), r = pOf(sk).r; o.ok = q.ok; o.noCross = true;
      if (L[1]) o.marks = [[L[1].x, L[1].z, 0.55, L[1].y]];
      // (how far each draws, and how many foes stand in it)
      for (const c of L) o.loops.push({ pts: SC.ringPts(c.x, c.z, r, Math.max(48, Math.min(96, Math.round(r * 4)))), y: c.y, closed: true, fade: 0.6, w: 0.08, k: 0.8 });
      o.n = q.ok ? C.decoyCount(L, r) : 0;
      o.yaw = P().yaw + Math.PI; return o;
    }, tally: (n) => `引きつける敵 ${n}体`, fresh: true, ghost: () => (G.avatar && G.avatar.shade ? G.avatar.shade(SC.ghostMat(false)) : null) || new THREE.Group() },
    ult_tsunami: { k: 'place', spot: (sk) => { const p = pOf(sk); return SC.bandAt(P().pos, level(), p.len + G.vfx.waveLead(), p.w); }, say: '向きを指定' },   // (as far as its front strikes: the crest leans on ahead of its foot)
    // ---- shown while the key is down
    // ---- its last blow
    ult_bladestorm: { k: 'finish', on: stormOn, rest: () => P().bladesT, end: stormEnd, say: '残り時間分のダメージを照準へ放つ' },
    ult_bastion: { k: 'finish', on: bastOn, rest: () => P().temps.get('ult_bastion').t, end: bastEnd, say: () => `受け止めたダメージの${Math.round(BACK * 100)}%を周囲${BACK_R}mに放つ` },
  });
})();
