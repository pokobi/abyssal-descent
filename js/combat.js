'use strict';
// Central combat: damage pipeline (shields, crits, headshots, statuses), explosions, projectiles, zones, pickups, allies, buff event bus.
(function () {
  const C = (G.combat = { projectiles: [], zones: [], pickups: [], mines: [], allies: [], decoys: [], walls: [] });
  const V = G.U.V;
  let P = null;
  const U = G.U;

  // ---------------- buff event bus ----------------
  G.buffs = {
    // (only(b): of the boons held, those it is said to - all, without it)
    emit(ev, ctx, only) {
      const pl = G.player; if (!pl) return;
      for (const [id, n] of pl.buffs) {
        const b = G.BUFF_BY_ID[id];
        if (!b || !b.hooks || !b.hooks[ev] || (only && !only(b))) continue;
        let st = pl.buffState[id]; if (!st) st = pl.buffState[id] = {};
        const R = G.RunLog, c0 = R.cur; R.cur = R.boon(id); // (what it deals is this boon's: runlog.js)
        try { b.hooks[ev](ctx, n, st); } catch (e) { console.warn('buff', id, e); } finally { R.cur = c0; }
      }
    },
  };

  C.init = function () { P = G.player; };
  C.area = () => (G.game && G.game.area) || 1;
  C.scale = (v) => v * G.Nums.depth(C.area()); // (grows with the area like the foes' health: nums.js)

  // ---------------- player-side helpers used by buffs/skills ----------------
  // every heal of yours that follows the damage you deal or a kill (the drain of a weapon or a skill) is paid out of one pool tied to max HP:
  // it refills 2% of max HP a second and holds at most 5%, however many sources pour into it. Returns what came out (before 回復力,
  // which C.heal applies). loud: the heal flashes the screen.
  // A skill with 鮮血 / 貪食 / 血の奔流 draws on up to 8% (big): what comes in past the 5% is kept for it alone, at the same 2% a second
  C.LEECH_RATE = 0.02; C.LEECH_CAP = 0.05; C.LEECH_BIG = 0.08;
  C.leech = function (amount, loud, big) {
    if (!P || P.dead || !(amount > 0)) return 0;
    const mx = P.stats.maxHp, now = G.game.time;
    const rate = mx * C.LEECH_RATE, cap = mx * C.LEECH_CAP;
    const capX = mx * (C.LEECH_BIG - C.LEECH_CAP), x0 = P._lsT === undefined || P._lsX === undefined ? capX : P._lsX;
    const b = (P._lsB ?? cap) + Math.max(0, now - (P._lsT ?? now)) * rate;
    P._lsB = Math.min(cap, b); P._lsX = Math.min(capX, x0 + Math.max(0, b - cap)); P._lsT = now;
    const x = big ? Math.min(amount, P._lsX) : 0, h1 = Math.min(amount - x, P._lsB), h = x + h1; P._lsX -= x; P._lsB -= h1;
    if (h > 0) C.heal(h, !loud);
    return h;
  };
  // the same for a skill that makes a shield of what is past full health (余剰の血, 血の鎧): the pool holds the heal back, not the shield.
  // most: what one draw may add to it; cap: what the shield may come to
  C.leechOver = function (amount, loud, big, most, cap) {
    if (!P || P.dead || !(amount > 0)) return 0;
    const over = amount - Math.max(0, P.stats.maxHp - P.hp), h = C.leech(amount, loud, big);
    if (over > 0) C.timedShield(Math.min(most, over), 8, cap);
    return h;
  };
  // 回復力 is the giver's: how much more what one gives mends, to oneself (a draught, a drop taken up, a boon: given by one's own hand) or to
  // those at one's side. So what comes from a team-mate has his in it already when it gets here (by: 1), and one's own is not laid on it.
  C.healK = () => Math.max(0, 1 + ((P && P.stats.healMul) || 0));
  C.heal = function (amount, silent, by) {
    if (!P || P.dead || amount <= 0) return;
    amount *= by === undefined ? C.healK() : by;
    const max = P.stats.maxHp;
    const over = P.hp + amount - max;
    P.hp = Math.min(max, P.hp + amount);
    if (over > 0 && P.has('d_overheal')) P.os = Math.min(Math.max(P.os, Math.min(60, C.osMax())), P.os + over);
    if (!silent && amount >= 5) G.ui.healFlash();
  };
  // each source has its own cap (cap), and nothing can take the overshield past twice your max HP
  C.osMax = () => P.stats.maxHp * 2;
  C.overshield = function (amount, cap) { if (!P) return; const lim = Math.min(cap || C.osMax(), C.osMax()); P.os = Math.min(Math.max(P.os, lim), P.os + amount); };
  // a shield that only lasts `dur` seconds
  // How much of the overshield is timed (it runs out by itself, ultimates.js), and spending it: a hit takes the timed part first, the part
  // that runs out soonest first of all (it would be gone anyway), then the lasting part. The HUD blinks the timed part (ui.js).
  C.osTemp = () => { const a = P && P.tShields; if (!a || !a.length) return 0; let s = 0; for (const x of a) s += Math.max(0, x.left); return Math.min(Math.max(0, P.os), s); };
  C.osTempLeft = () => { const a = P && P.tShields; let m = Infinity; if (a) for (const x of a) if (x.left > 0.01) m = Math.min(m, x.t); return m; };
  C.spendOs = function (n) {
    const a = P && P.tShields; if (!a || !a.length || !(n > 0)) return;
    a.sort((p, q) => p.t - q.t);
    for (const s of a) { const k = Math.min(Math.max(0, s.left), n); s.left -= k; n -= k; if (n <= 0) break; }
    for (let i = a.length - 1; i >= 0; i--) if (!(a[i].left > 0.01)) a.splice(i, 1);
  };
  C.timedShield = function (amount, dur, cap) { if (!P) return; const b = P.os; C.overshield(amount, cap); const add = P.os - b; if (add > 0) (P.tShields || (P.tShields = [])).push({ left: add, t: dur }); };
  // (hold: a kind of area its time stands still in - the bard's song waits for the fight after it: player.js)
  C.temp = function (id, dur, mods, icon, label, hold) {
    const ex = P.temps.get(id);
    P.temps.set(id, { t: dur, max: dur, mods, icon: icon || '✨', label, hold });
    if (!ex) P.recalc(); else ex.t = dur;
    P.recalc();
  };
  C.untemp = function (id) { if (P.temps.delete(id)) P.recalc(); };
  C.cdReduce = function (s) { for (const sk of P.skills) if (sk && !(sk.def && sk.def.ult) && sk.cd > 0) sk.cd = Math.max(0, sk.cd - s); if (P.pileCd > 0) P.pileCd = Math.max(0, P.pileCd - s); };
  C.cdResetAll = function () { for (const sk of P.skills) if (sk && !(sk.def && sk.def.ult)) { sk.cd = 0; if (sk.maxCharges) sk.charges = sk.maxCharges; } P.grappleCd = 0; P.pileCd = 0; };
  C.ultReduce = function (s) { const u = P.skills[0]; if (u && u.def.ult && u.cd > 0) u.cd = Math.max(0, u.cd - s); };
  C.refill = function (frac, silent) {
    const w = P.weapon; if (!w) return;
    if (G.weapons.isHeat(w)) return G.weapons.heatVent(w, frac); // (無尽 has no magazine: the share of one put back is that share of its heat taken off)
    const max = G.weapons.stats(w).mag;
    w.magAcc = (w.magAcc || 0) + frac * max;
    const add = Math.floor(w.magAcc);
    if (add > 0) { w.magAcc -= add; w.mag = Math.min(max, w.mag + add); }
  };
  C.refillN = function (n) { const w = P.weapon; if (!w) return; if (G.weapons.isHeat(w)) return G.weapons.heatVent(w, G.weapons.heatOfRounds(w, n)); w.mag = Math.min(G.weapons.stats(w).mag, w.mag + n); };
  // 撃ち始め: what is left of the first rounds after a reload, { k, on } - with a gun in each hand each gun's own (js/dual.js)
  C.firstRounds = (w) => (G.Dual && G.Dual.can() && (w || P.weapon) ? G.Dual.first(w || P.weapon) : P.buffState.h_firstb || (P.buffState.h_firstb = {}));
  C.finishReload = function () { const w = P.weapon; if (w && w.reloading) w.reloadT = 0.001; };
  C.inRadius = (pos, r) => G.enemies.inRadius(pos, r);
  C.nearest = (pos, r, excl) => G.enemies.nearest(pos, r, excl);
  // What goes for a foe by itself - a turret, one raised, a spirit, a cloud - asks here which: the nearest it can see, or the one it picked (e).
  // (in a bout the other's decoy draws it, coop/versus.js)
  C.prey = (pos, r, e) => (e !== undefined ? e : G.enemies.nearest(pos, r));
  C.randomEnemy = function (r) { const a = G.enemies.inRadius(P.pos, r); return C.prey(P.pos, r, a.length ? a[Math.floor(Math.random() * a.length)] : null); };
  // the kinds of status on a foe (相乗効果): burning, poison, a slow (its ice's, a shell's, a crippled leg: one kind)
  C.statusCount = function (e) { const s = e.st; if (!s) return 0; return (s.burn > 0 ? 1 : 0) + (s.poison > 0 ? 1 : 0) + (C.slowed(e) ? 1 : 0); };
  C.slowed = (e) => !!(e && e.st && (e.st.slow > 0 || e.st.shellSlow > 0 || (G.Elem && G.Elem.slowOf(e) > 0)));
  // stun with diminishing returns: repeated stuns get shorter, then the foe shrugs them off for a few seconds.
  // Bosses are immune outright, but for the elite hunt's guardians (hunt.js): what holds a foe still holds them as it holds a foe.
  // C.ccBoss: a body out of reach of stun, freezing, fear, knockback and slows (every place that asks goes through it)
  C.ccBoss = (e) => !!(e && e.boss && !e.huCC);
  // C.unmoved: a body nothing pulls, throws, pins or shakes (a guardian's part). A rival's (e.rival: it is struck as a guardian is, but
  // stands on two feet) is moved as a foe's is
  C.unmoved = (e) => !!(e && e.boss && !e.rival);
  // whether a foe has a mutation that says what a blow does to it (depth.js): its own, or - of one shown here and kept elsewhere - those it is shown with
  C.mutHas = (e, id) => !!(e.mut ? e.mut[id] : e.mutView && e.mutView.includes(id));
  // felled by the blow just struck (one kept elsewhere stands at 1 here till the word of its death comes)
  C.felled = (e) => !e.alive || (!!e._rep && e.hp <= 1);
  C.stunImmune = (e) => C.ccBoss(e) || C.mutHas(e, 'nullify') || G.game.time < (e.stunImmuneUntil || 0);
  C.stun = function (e, d) {
    if (!e.alive || C.stunImmune(e)) return;
    if (e.ordeal && G.Shrine && G.Shrine.blockStatus(e, 'stun')) return; // (the shrine's veil between you: shrine.js)
    C.stunIn(e, d);
  };
  // the stun itself, each one shorter than the last while they come close together, and none for a while after. In a shared game how used to them a
  // foe is, is one count for all the players: the host keeps it (coop/client.js, coop/host.js 'sn')
  C.stunIn = function (e, d) {
    const now = G.game.time;
    e.stunRes = Math.max(0, (e.stunRes || 0) - (now - (e.stunResT ?? now)) * 0.2); e.stunResT = now;
    const dur = d * (1 - Math.min(0.8, e.stunRes));
    if (dur < 0.08) return;
    e.st.stun = Math.max(e.st.stun || 0, dur);
    e.stunRes += 0.3 + Math.min(0.3, d * 0.15);
    if (e.stunRes >= 0.85) { e.stunImmuneUntil = now + e.st.stun + 3.5; e.stunRes = 0; G.fx.dmgNum(e.centerPos().add(new THREE.Vector3(0, 0.6, 0)), 'スタン耐性', 'immune'); }
  };
  // a foe slowed by k (0.4 = -40%) for t s, shown as a shell's slow is (🐌); a guardian is not slowed. While a slow is on it, the
  // strongest of them holds
  C.slowFor = function (e, t, k) {
    if (!e || !e.alive || C.ccBoss(e)) return;
    C.status(e, 'shellSlow', t);
    if (e.st.shellSlow > 0) { e.st.shellSlowK = Math.max(e.st.shellSlowK || 0.4, k); C.told(e); }
  };
  // a status written on a foe by hand, not through C.status / C.stun: in a shared game the one who keeps the foe is told of it (element.js's own hook)
  C.told = (e) => { if (G.Elem && G.Elem.onNetStatus) G.Elem.onNetStatus(e); };
  C.fear = function (e, d) { if (!e.alive || C.ccBoss(e) || C.mutHas(e, 'nullify')) return; e.st.fear = Math.max(e.st.fear || 0, d); C.told(e); };
  // a foe thrown up off the ground (its climb, m/s). onToss, onReel (the hook drags one along: player.js): a shared game's, for a foe kept elsewhere
  C.toss = function (e, vy) { e.vel.y = vy; if (C.onToss) C.onToss(e, vy); };
  // drawn in by a chain of who's (yours, if nobody is named) to stop gap m from them, at v m/s and slower at the end: round no wall, over no edge, never past
  // them (enemies.js dragTo). What is only shown here is drawn in where it lives (C.onReel)
  C.reel = function (e, gap, v, who) {
    if (!e.alive || C.unmoved(e) || !e.dragTo) return;
    if (e._rep) { if (C.onReel) C.onReel(e, gap, v); return; }
    who = who || P; const w = G.world, tok = (e.reeled = {}); let t = 1.4, still = 0; e.vel.x = e.vel.z = 0;
    G.abilities.flow((dt) => {
      if (e.reeled !== tok) return false;
      const left = Math.hypot(who.pos.x - e.pos.x, who.pos.z - e.pos.z) - gap; t -= dt; e.reelY = who.pos.y + 0.5;
      if (t > 0 && left > 0.03 && still < 0.15 && e.alive && !e.removed && G.world === w) { const m = Math.min(left, Math.min(v, 5 + left * 7) * dt); still = e.dragTo(who.pos, m) < m * 0.3 ? still + dt : 0; return true; }
      e.reeled = null; return false;
    });
  };
  // you in the blast of a shell of 支援砲撃 (yours, or a friend's in co-op: coop/fxsync.js): -40% to your speed for t s (player.js),
  // the screen dusted brown while it lasts (pstatus.js 足止め)
  C.selfSlow = function (t) { const P = G.player; if (!P || P.dead || !(t > 0)) return; P.st.shellSlow = Math.max(P.st.shellSlow || 0, t); };

  // ---------------- coins & pickups ----------------
  // 技 augments: every skill / pile / ultimate hit may send lightning on or stun
  C.techOnHit = function (e, dealt, info) {
    const st = P.stats;
    if (st.techShock && Math.random() < 0.25 * st.techShock && e.alive) C.chain(e, 2, dealt * 0.3, 8, { src: 'skill', proc: true, noTech: true });
    if (st.techStun && e.alive && !C.ccBoss(e) && Math.random() < 0.15) C.stun(e, 0.6);
  };
  // what an amount comes to with the boons that bring more coins
  C.coinsOf = (amount) => Math.max(1, Math.round(amount * (1 + P.stats.coinMul)));
  C.coins = function (amount, pos, reason, isBonus) {
    if (!G.game.run || C._noCoins) return;
    const a = C.coinsOf(amount);
    if (pos) {
      // drop physical coins that fly to the player
      const n = Math.min(8, Math.max(1, Math.ceil(a / 6)));
      for (let i = 0; i < n; i++) C.spawnPickup('coin', pos, Math.floor(a / n) + (i < a % n ? 1 : 0));
    } else {
      G.game.run.coins += a; G.game.run.coinsTotal += a;
      G.ui.coinPop(a, reason);
      G.sfx.coins(Math.min(5, Math.ceil(a / 20)));
      G.buffs.emit('onCoin', { amount: a });
    }
  };
  // coins handed back as they are (a bank's deposit, a bet's winnings): no coin-gain bonus on them and no onCoin; only `earned` of it counts as coins gained
  C.payout = function (amount, reason, earned) {
    if (!G.game.run) return;
    const a = Math.max(0, Math.round(amount));
    G.game.run.coins += a; G.game.run.coinsTotal += Math.max(0, Math.round(earned || 0));
    G.ui.coinPop(a, reason);
    G.sfx.coins(Math.min(5, Math.ceil(a / 20)));
  };
  // kind 'coin', or 'loot': a thing the fallen carried coming in (haul.js) - the very thing (o.it; groundlook.js), a line of its rarity's
  // colour (o.color) round it, tumbling as it goes, flying the way the coins do; o.to(): where it flies (a point; else to you), o.land():
  // what is done when it gets there
  // what kind of thing it is: o.shape, one of C.LOOT_SHAPES (by number to the others' screens, which are told no more of it than that and
  // its colour: one of its kind flies there)
  C.LOOT_SHAPES = ['gun', 'melee', 'armor', 'use', 'throw', 'val', 'att'];
  C.lootShapeOf = function (it) {
    if (!it) return null;
    if (it.type === 'gun' || it.type === 'melee' || it.type === 'armor' || it.type === 'att') return it.type;
    if (it.type === 'valuable') return 'val';
    if (it.type === 'item') { const d = G.ITEM_BY_ID[it.id]; return d && d.cat === 'grenade' ? 'throw' : 'use'; }
    return null;
  };
  C.spawnPickup = function (kind, pos, value, o) {
    const GL = G.GroundLook; let L;
    if (kind === 'coin') L = GL.loot('coin');
    else if (kind === 'loot') { L = GL.loot(o && o.shape, { it: o && o.it, color: (o && o.color) || 0xffffff }); L.group.rotation.set(Math.random() * 6.28, 0, Math.random() * 6.28); }
    else if (kind === 'orb') L = GL.loot('orb', { color: 0xc0281c });   // a drop of healing (game.js GM.healDrops): a small phial of it, a red line round it
    else return null; // (a coin, a thing carried or a drop of healing: nothing else is picked up)
    const m = L.group;
    m.position.copy(pos);
    G.scene.add(m);
    const a = Math.random() * 6.28;
    const pk = { kind, m, v: V(Math.cos(a) * U.rand(1, 3), U.rand(3, 6), Math.sin(a) * U.rand(1, 3)), value, t: 0, floor: G.world.floorBelow(pos.x, pos.y + 0.5, pos.z) };
    pk.L = L; if (o) { pk.to = o.to || null; pk.land = o.land || null; }
    pk.b = G.ItemPhys.bit(pk, L); // (it bounces about as anything does until it flies to you)
    C.pickups.push(pk);
    return pk;
  };
  function updatePickups(dt) {
    const eye = P.pos.clone(); eye.y += 1.0;
    for (let i = C.pickups.length - 1; i >= 0; i--) {
      const p = itNow = C.pickups[i];
      p.t += dt;
      if (p.kind === 'orb') { if (orbTick(p, dt, eye)) C.pickups.splice(i, 1); continue; }
      const at = p.to ? p.to() || eye : eye; // (a thing coming in to a box by the gates, or to a friend)
      const d = p.m.position.distanceTo(at);
      const range = P.stats.pickupRange;
      if ((p.t > 0.5 && d < range) || p.t > 1.6 || p.homing) {
        p.homing = true;
        const dir = at.clone().sub(p.m.position).normalize();
        const sp = 10 + p.t * 12;
        p.m.position.addScaledVector(dir, sp * dt);
      } else if (p.b) G.ItemPhys.bitStep(p, dt);
      else {
        p.v.y -= 20 * G.gravK() * dt;
        p.m.position.addScaledVector(p.v, dt);
        if (p.m.position.y < p.floor + 0.1) { p.m.position.y = p.floor + 0.1; p.v.y = Math.abs(p.v.y) * 0.4; p.v.x *= 0.6; p.v.z *= 0.6; }
      }
      if (p.homing || !p.b) { p.m.rotation.y += dt * 8; if (p.kind === 'loot') p.m.rotation.x += dt * 6; }
      if (d < 0.9 || p.t > 6) {
        if (p.kind === 'loot') { if (p.land) { try { p.land(); } catch (e) { console.error(e); } } }
        else if (p.kind === 'coin') {
          G.game.run.coins += p.value; G.game.run.coinsTotal += p.value;
          G.ui.coinPop(p.value);
          G.sfx.coin();
          G.buffs.emit('onCoin', { amount: p.value });
        }
        G.scene.remove(p.m);
        C.pickups.splice(i, 1);
      }
    }
  }

  // A drop of healing: it falls and lies, bobbing, until someone short of health comes near; then it flies to them and heals p.value of
  // their max HP (by C.heal: what raises or lowers healing counts). With your health full it lies where it is. Taken: p.took() (a shared
  // game tells the others it is gone, coop/sync.js). True: gone.
  function orbTick(p, dt, eye) {
    const pm = p.m.position, d = pm.distanceTo(eye), want = !P.dead && P.hp < P.stats.maxHp - 0.5;
    if (want && p.t > 0.5 && d < Math.max(3, P.stats.pickupRange)) {
      const dir = eye.clone().sub(pm).normalize();
      p.hs = Math.min(18, (p.hs || 3) + dt * 14);
      pm.addScaledVector(dir, p.hs * dt);
      if (d < 0.7) {
        C.heal(P.stats.maxHp * p.value); G.sfx.healDrop && G.sfx.healDrop();
        if (p.took) p.took();
        G.scene.remove(p.m); return true;
      }
    } else {
      // (it was on its way to you and is not wanted now: it falls from where it is)
      if (p.hs) { const f = G.world.floorBelow(pm.x, pm.y + 0.3, pm.z); p.b = null; p.rest = false; p.v.set(0, 0, 0); if (f > -50) p.floor = f; }
      p.hs = 0;
      if (p.b && !p.rest) { G.ItemPhys.bitStep(p, dt); if (!p.b.awake) { p.rest = true; p.floor = p.b.y - p.b.hy; } }
      else if (!p.rest) {
        p.v.y -= 20 * G.gravK() * dt; pm.addScaledVector(p.v, dt);
        if (pm.y < p.floor + 0.25) { pm.y = p.floor + 0.25; p.v.y = Math.abs(p.v.y) * 0.4; p.v.x *= 0.6; p.v.z *= 0.6; if (p.v.y < 0.6) p.rest = true; }
      } else pm.y += (p.floor + 0.3 + Math.sin(p.t * 2.4) * 0.05 - pm.y) * Math.min(1, dt * 6);
    }
    if (p.rest || !p.b) p.m.rotation.y += dt * 2;
    return false;
  }
  // ---------------- enemy defence (防御ダウン / 防御無視) ----------------
  // Every foe holds a defence that keeps half of a blow out (its toughness so far already counts it in). What strips it lets more
  // through: a hit is x 2 / (2 - down - ignore), the two together at most 100% (x2). Nothing stripped: x1, the numbers as before.
  // 防御ダウン sits on the foe: per source { v: share, t: seconds left }; a source put on again keeps the larger share and the longer
  // time, different sources add up. A guardian's whole body shares one (the boss, not each part) and takes it at half; the duel's break
  // (duel.js) is its own 70% and is not halved. 防御無視 is the attacker's: P.stats.defIgnore, the gun's (its parts, 穿岩),
  // a skill augment's, a boon's for this one blow, info.defIgnore. 鉄面 (a mutation) takes both at half.
  // Not scaled: what is an exact share or amount (info.fixed: the break's 12%, executes, a share of max HP), the field's own harm (src 'env').
  C.DEF_BREAK = 0.7;
  const defHolder = (e) => { const B = e && e.multiPart && G.bosses && G.bosses.ownerOf(e); return B || e; };
  C.defHolder = defHolder;
  const ddBoost = () => (P && P.has('o_collapse') ? 1.5 : 1); // 総崩れ: every share you put on x1.5 (the break is not yours)
  C.defDown = function (e, id, v, t, o) {
    const h = defHolder(e); if (!h || h.dead || (e.alive === false && !e.multiPart)) return;
    if (!(o && o.raw)) v *= ddBoost();
    const m = h.defDown || (h.defDown = {}), c = m[id];
    if (c && c.t > 0) { c.v = Math.max(c.v, v); c.t = Math.max(c.t, t); } else m[id] = { v, t };
  };
  // a share that builds a step a hit up to max, held for t s from the last hit (削岩弾, 対物ライフル, 削り刃)
  C.defStack = function (e, id, step, max, t) {
    const h = defHolder(e); if (!h || h.dead || (e.alive === false && !e.multiPart)) return;
    const k = ddBoost(), m = h.defDown || (h.defDown = {}), c = m[id];
    m[id] = { v: Math.min(max * k, (c && c.t > 0 ? c.v : 0) + step * k), t };
  };
  // 曳光弾: a foe it has struck takes so much more from everyone for a while. Kept in the same map as the 防御ダウン (id 'tracer'), so that it lies on
  // the whole of a guardian and goes to the other players as that does; it takes nothing off the defence
  C.tracedK = (e) => { const h = defHolder(e), c = h && h.defDown && h.defDown.tracer; return c && c.t > 0 ? 1 + c.v : 1; };
  // the 防御ダウン on a foe now, as it counts (a guardian's halved, the break added), 0..1
  C.defDownOf = function (e) {
    const h = defHolder(e); if (!h) return 0;
    let s = 0;
    let full = 0; // (削岩弾's bites into a guardian as deep as into any other)
    if (h.defDown) for (const id in h.defDown) { const c = h.defDown[id]; if (id === 'tracer' || !(c.t > 0)) continue; if (id === 'gnaw') full += c.v; else s += c.v; }
    if (e.st && e.st.burn > 0 && P && P.has('el_heatarmor')) s += 0.15 * ddBoost(); // 熱で緩む鎧: while it burns
    if (e.boss || h.boss) s *= 0.5;
    s += full;
    if (h.duelSt && h.duelSt.stunT > 0) s += (G.Duel && G.Duel.STUN_DOWN) || C.DEF_BREAK; // (the duel's break: duel.js)
    return Math.min(1, s);
  };
  C.defIgnoreOf = function (e, info, src, crit) {
    let v = (P.stats.defIgnore || 0) + (info.defIgnore || 0);
    const w = info.weapon, gun = (src === 'bullet' || src === 'explosion') && w && w.def && w.def.kind === 'weapon';
    if (gun) { v += P.stats.defIgnoreGun || 0; v += G.weapons.stats(w).defIgnore || 0; if (w.def.trait === 'borer') v += 0.25; }
    if (crit && P.has('o_vital')) v += 0.3;
    if (src === 'melee' && info.backstab && P.has('k_rearstrike')) v += 0.4;
    if (src === 'melee' && P.has('k_steel')) v += 0.15;
    const sk = info.sk || ((src === 'skill' || src === 'explosion') && C.curSk);
    if (sk && G.abilities && G.abilities.skm) v += 0.4 * (G.abilities.skm(sk).x_dpierce || 0); // 貫く穂先 (投槍)
    return Math.max(0, v);
  };
  C.defK = function (e, info, src, crit) {
    if (info.fixed || info.forceExecute || src === 'env') return 1;
    let down = C.defDownOf(e), ig = C.defIgnoreOf(e, info, src, crit);
    if (C.mutHas(e, 'ironface')) { down *= 0.5; ig *= 0.5; }
    const t = Math.min(1, down + ig);
    return (t > 0 ? 2 / (2 - t) : 1) * C.tracedK(e);
  };
  // what strips the defence as a blow lands: 削岩弾 (each round), 対物ライフル (each headshot), 破城鎚 (a heavy blow)
  C.defOnHit = function (e, info, src) {
    const w = info.weapon;
    if ((src === 'bullet' || info.shot) && w && w.def && w.def.kind === 'weapon') {
      const ws = G.weapons.stats(w), h = defHolder(e);
      // (削岩弾: a step a shot, however many of its pellets land; more of a gun that fires slowly: weapons.js W.slowStep)
      if (ws.gnaw) { const same = info.tok && h._gnTok === info.tok; h._gnTok = info.tok || null; C.defStack(e, 'gnaw', same ? 0 : 0.05 * (info.tok ? G.weapons.slowStep(ws) : 1), 0.5, 4); }
      if (ws.tracer) C.defDown(e, 'tracer', ws.tracer, 3, { raw: true });
      if (w.def.trait === 'borer' && info.head) C.defStack(e, 'borer', 0.1, 0.3, 5);
    }
    if (src === 'melee' && info.heavy && P.melee && P.melee.def && P.melee.def.trait === 'breach') C.defDown(e, 'breach', 0.6, 8);
  };
  function tickDefMap(m, dt) { for (const id in m) { m[id].t -= dt; if (m[id].t <= 0) delete m[id]; } }
  function updateDefence(dt) {
    const L = G.enemies && G.enemies.list;
    if (L) for (const e of L) if (e.defDown) { if (!e.alive && !e.multiPart) e.defDown = null; else tickDefMap(e.defDown, dt); }
    if (G.bosses) for (const b of G.bosses.all()) if (b.defDown) tickDefMap(b.defDown, dt);
  }

  // ---------------- damage to enemies ----------------
  const SHIELD_BASE ={ bullet: 0.6, melee: 0.6, explosion: 0.9, skill: 1.0, buff: 0.7, dot: 0.3, ally: 0.6, react: 1.0 };
  C.damageEnemy = function (e, amount, info) {
    if (!e || !e.alive || e.dying || e.state === 'undying') return 0; // an undying foe lying down before it rises takes nothing
    if (e._slain) return 0; // (felled by the blow whose boons are at work just now: the kill is that blow's, see onHit below)
    info = info || {};
    // the shrine's veil: what it should have stopped (it stops shots, throws, blasts, zones and chains where they meet it) and reached
    // a foe of the trial across it all the same lands nothing, shows nothing (shrine.js SH.blockHit: a ring on the veil, counted)
    if (e.ordeal && G.Shrine && G.Shrine.blockHit(e, info)) return 0;
    // no weak spot while a shield holds (the shot is an ordinary hit; see also enemies.js raycastAll)
    const info0 = info; // (the caller's: what it reads back, wasCrit, goes on it too)
    if (info.head && e.shield > 0 && !e.rival) info = Object.assign({}, info, { head: false, part: 'body' });
    const src = info.src || 'bullet';
    const pos = info.pos || e.centerPos();
    if (e.invuln || (e.isInvuln && e.isInvuln(info)) || (e.multiPart && G.bosses.held && G.bosses.held(e))) {
      if (!info.silent && src !== 'dot') { G.fx.dmgNum(pos, '無効', 'immune'); if (src === 'bullet') { G.fx.sparks(pos, null, 4, 0xcfcfcf, 5); G.sfx.impact(pos, 'metal'); } }
      if (e.onImmuneHit) e.onImmuneHit(info);
      return 0;
    }
    if (info.ck) G.weapons.cloakHit(info); // (透明化: an attack made under it; the cloak, and what it gives you, is off before the blow is worked out)
    const st = P.stats, dist = P.pos.distanceTo(e.pos);
    const ctx = { e, bonus: 0, head: !!info.head, src, dist, weapon: info.weapon, proc: !!info.proc, execute: false, crit: false, part: info.part, lowHit: info.lowHit, blast: info.blast || null, nth: 0, fired: info.fired || null, tok: info.tok || null, shieldBonus: 0, heavy: !!info.heavy, backstab: !!info.backstab, forceCrit: false, pile: !!info.pile, sk: info.sk || ((src === 'skill' || src === 'explosion') && C.curSk) || null, ult: !!info.ult };
    if (!info.noBuffs && src !== 'dot') G.buffs.emit('preHit', ctx);
    let add = st.dmg + ctx.bonus;
    if (src === 'skill') add += st.skillDmg; if (info.ult) add += st.ultDmg || 0; // (an ultimate's own damage whatever its source: the grenades of 絨毯爆撃 are blasts)
    if (src === 'explosion') add += st.explosionDmg;
    if (info.grenade) add += st.grenadeDmg;
    if (src === 'melee') add += st.meleeDmg + (G.ArmorSet ? G.ArmorSet.meleeAdd() : 0);
    if (e.boss) add += st.bossDmg;
    if (e.elite || e.boss) add += st.eliteDmg + (info.eliteBonus || 0);
    if ((src === 'bullet' || info.blast) && (info.fired ? info.fired.ads : P.adsActive)) add += st.adsDmg;
    if (G.Classes && !info.enemy && src !== 'dot' && src !== 'react') add += G.Classes.dmgAdd(P, dist, src);
    // 属性ダメージ: a hit of your own carrying an element (the gun's / blade's, a skill's, a grenade's), added with 与ダメージ (not reactions, not ticks); elBonus: the 属性コア's, on its weapon's own attacks only
    const hel = G.Elem && src !== 'dot' ? G.Elem.preHit(e, info, src) : null; if (hel) add += (st['elDmg_' + hel] || 0) + (info.elBonus || 0);
    if (hel && G.ArmorSet) G.ArmorSet.onElem(hel, info, src);
    if (src === 'dot' || src === 'react') add = 0; // (a reaction's strength is its own: 属性熟練 and the reaction boons, see element.js)
    let dmg = amount * Math.max(0.1, 1 + add);
    const baseHit = dmg; // what a status this hit applies is measured by (no crit, head or mark: those would make it swing wildly)
    if (G.game.dev && G.game.dev.oneHit && src !== 'dot') dmg = Math.max(dmg, (e.hp + (e.shield || 0)) * 4 + 1e5);
    // pile driver vs. shock-resistant foes (and flyers hovering above the shockwave)
    if (info.pile) { if (e.pileRes) dmg *= [1, 0.7, 0.45, 0.25][e.pileRes]; if (e.flyer && e.pos.y - P.pos.y > 2.2) dmg *= 0.5; if (e.boss) dmg *= 0.5; } // guardians brace against the shockwave
    if (info.head) dmg *= info.headMul || 2;
    // crits
    let crit = false, tmk = null;
    if (src === 'bullet' || src === 'melee' || src === 'skill' || src === 'ally' || info.blast) { // (info.blast: a gun's own round going off, one draw for all it reaches - C.explode)
      const cm = st.critMul + (G.ArmorSet ? G.ArmorSet.critMulAdd() : 0);
      let cc = st.critChance + (G.ArmorSet ? G.ArmorSet.critAdd() : 0) + (info.critBonus || 0) + (ctx.critAdd || 0); // (ctx.critAdd: a boon's preHit, 弱点打ち)
      // 標的指定 (ultimates.js, vfx.js foeMark): on a marked foe every hit is a crit, at the usual crit multiplier (nothing added since 2026-11-29)
      const tm = e._tmarkUntil > G.game.time;
      // (the marker's own upgrades on a foe of his marks: more crit damage, the first blow harder, the front armour gone - ultimates.js C.tmarkHit)
      tmk = tm && C.tmarkHit ? C.tmarkHit(e, info, src) : null;
      if (info.forceCrit || ctx.forceCrit || tm || (info.blast ? info.blast.r : Math.random()) < cc) { crit = true; if (info.blast) info.blast.crit = true; dmg *= (info.cloakAdd != null ? cm + info.cloakAdd : info.forceCrit ? Math.max(info.cloakMul || 2.5, cm) : cm) + (tmk ? tmk.critAdd : 0) + (info.critMulAdd || 0); } // (透明化's first blow: your own crit multiplier and its bonus on top - info.cloakAdd)
      if (tmk && tmk.first) dmg *= tmk.first;
    }
    ctx.crit = crit; info.wasCrit = info0.wasCrit = crit; // (read back by the gun that fired: 月影, 魔弾のトリガー)
    if (e.st.mark > 0) dmg *= e.st.markMul || 1.6; // 'mark' skill levels raise it
    // elements (element.js): resistance, the element left on the foe, an amplifying reaction; 脆化 makes every blow land harder
    const er = G.Elem && src !== 'dot' ? G.Elem.onEnemyHit(e, info, src) : null;
    if (er) dmg *= er.mul;
    if (e.st.brittle > 0) dmg *= 1 + (e.st.brittleK || 0.25);
    if (e.st.vuln > 0) dmg *= 1.15;
    if (e.st.bane > 0) dmg *= 1 + C.BANE.mul; // (強酸瓶: C.bane)
    // (アーマーブレイク, and 祝福 / 奇跡 on those who fight beside you: priest.js. A guest's blow comes with it counted already)
    if (e._ban && info.remote === undefined) dmg *= G.Priest.banK(e);
    if (src === 'ally' && !info.upped && G.Priest) dmg *= G.Priest.allyK();
    // nails left in the foe (nail guns): +3% damage taken each, up to 5, for 8 s
    if (e.st.nails > 0) dmg *= 1 + 0.03 * e.st.nails;
    if (src === 'bullet' || src === 'explosion' || src === 'melee' || src === 'skill') {
      const ws = (src === 'bullet' || info.shot) && info.weapon && info.weapon.def && info.weapon.def.kind === 'weapon' ? G.weapons.stats(info.weapon) : null;
      // 破砕弾: the same gun on the same foe without a break of 1.5 s grows +3% a step (up to +30%): a step a shot, more of a gun that fires slowly
      if (ws && ws.shred && src === 'bullet') {
        const sh = e._shred, now = G.game.time;
        if (sh && sh.w === info.weapon && now - sh.t < 1.5) { if (!info.tok || sh.tok !== info.tok) sh.n = Math.min(10, sh.n + (info.tok ? G.weapons.slowStep(ws) : 1)); sh.t = now; sh.tok = info.tok; } else e._shred = { w: info.weapon, n: 0, t: now, tok: info.tok };
        dmg *= 1 + 0.03 * e._shred.n;
      }
      // 狩猟弾: the first blow of yours a foe takes, if it is a shot of this gun - the whole of that shot, every pellet
      if (!info.proc) { const h = defHolder(e); if (!h._hit1) h._hit1 = info.tok || true; if (ws && ws.firstHit && info.tok && h._hit1 === info.tok) dmg *= 1 + ws.firstHit; }
    }
    // (a guardian's part: struck - what the blow sets going there, a count of hits, a chill ... - is told of each blow that lands, once;
    // dmgMul only says how hard one lands there now, and can be asked at any time)
    if (e.struck) e.struck(info, ctx);
    if (e.dmgMul) dmg *= e.dmgMul(info, ctx);
    // the foe's defence (防御ダウン / 防御無視): before the front armour and the shield, so a shield takes it too
    { const dk = C.defK(e, info, src, crit); if (dk !== 1) dmg *= dk; }
    // front armour (beetles etc.)
    let armored = false;
    if (e.def.frontArmor && src !== 'dot' && !e.st.stun && !(src === 'melee' && P.has('k_steel')) && !(tmk && tmk.pierce) && !info.armorPierce && !(e._ban && G.Priest.bare(e))) { // (斬鉄: melee ignores front armour)
      const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
      const tx = P.pos.x - e.pos.x, tz = P.pos.z - e.pos.z, tl = Math.hypot(tx, tz) || 1;
      if ((fx * tx + fz * tz) / tl > 0.45) { dmg *= 1 - e.def.frontArmor; armored = true; }
    }
    // (struck down at one blow: past the front armour and the shield, either of which held it up. Not where no blow does it harm)
    const exe = (info.forceExecute || (ctx.execute && !e.boss)) && dmg > 0;
    if (exe) { e.shield = 0; dmg = e.hp + 1; }
    // ---- shields ----
    let shieldDealt = 0;
    // (another player's overshield: a plain blow takes of it what it is worth; all that makes a blow worth more against a shield does there
    // too. The other's own page parts the blow between it and the health: js/coop/versus.js)
    const shEff = (info.shieldMul || 1) * (e.rival ? 1 : SHIELD_BASE[src] ?? 0.6) * (1 + st.shieldDmg + (ctx.shieldBonus || 0)) * (hel === 'volt' ? 1.5 : 1);
    if (e.struckAs) e.struckAs(dmg, shEff, info.armorPierce || exe ? 1 : P.has('o_shieldpierce') ? 2 : 0);
    if (e.shield > 0 && !info.armorPierce) { // (info.armorPierce: past the front armour and the shield both, 貫く矢)
      // (a blow of volt bites into a shield half again as hard)
      const eff = shEff;
      const sd = dmg * eff;
      if (sd >= e.shield) {
        shieldDealt = e.shield;
        dmg = (sd - e.shield) / eff;
        e.shield = 0;
        G.fx.bubble(e.centerPos(), e.radius * G.enemies.shieldK * 1.06, 0xd8eeff);
        G.fx.sparks(e.centerPos(), null, 26, 0xcfe8ff, 9);
        G.sfx.shieldBreak(e.pos);
        G.fx.dmgNum(pos, 'BREAK', 'shield');
        G.buffs.emit('onShieldBreak', { e, info });
        if (info.emp && !C.ccBoss(e)) C.stun(e, 2.5 * (info.stunK || 1));
        if (e.onShieldBreak) e.onShieldBreak();
      } else {
        e.shield -= sd; shieldDealt = sd;
        dmg = P.has('o_shieldpierce') ? dmg * 0.6 : 0;
        if (src !== 'dot' && !info.silent) {
          if (!e._bubT || G.game.time - e._bubT > 0.08) { e._bubT = G.game.time; G.fx.bubble(e.centerPos(), e.radius * G.enemies.shieldK, 0xbfe2ff, e.centerRef, pos); }
          if (src === 'bullet') { G.fx.sparks(pos, null, 7, 0xcfe8ff, 6); G.sfx.hitShield(pos); }
        }
      }
      if (shieldDealt > 0 && !info.silent && src !== 'dot') G.fx.dmgNum(pos, '⬡' + Math.max(1, Math.round(shieldDealt)), 'shield');
    }
    // ---- health ----
    let dealt = 0, overkill = 0;
    if (dmg > 0) {
      dealt = Math.max(0, Math.min(e.hp, dmg)); // (0 on one that is down already: the rest of a shot's pellets on a target of the hall)
      overkill = Math.max(0, dmg - e.hp);
      e.hp -= dmg;
      e.lastHitT = G.game.time;
      if (src !== 'dot') e.hitByT = G.game.time; // (struck or shot, not a burn's tick: arena2.js, a foe of a defense turns on whoever did it)
      e.flinch = Math.min(1, e.flinch + (src === 'dot' ? 0.05 : 0.35));
      if (e.struck && src !== 'dot') e.struck(info, dealt); // (it gives the way the blow came: foemotion.js)
      if (!info.silent) {
        // colour = the element of the hit (white: none), a gold glow, bigger and leaning = a headshot, '!!' after the number = a crit, a reaction's damage in its own colour
        const ncls = src === 'dot' ? (info.elem === 'poison' ? 'poison' : 'dot') : src === 'react' ? 'rxn rx-' + (info.rx || 'blast') : (info.head ? 'head ' : '') + (er && er.el ? 'el-' + er.el : '') + (er && er.rx ? ' rxn' : '');
        G.fx.dmgNum(pos, crit && src !== 'dot' ? Math.max(1, Math.round(dmg)) + '!!' : dmg, ncls);
        if (src === 'bullet' || src === 'melee') {
          G.fx.blood(pos, info.dir ? info.dir.clone() : null, e.bloodColor, info.head ? 12 : 6);
          G.sfx.hitFlesh(pos, false, dmg > 60);
          if (info.head) G.sfx.headshot(e.hp <= 0);
          if (Math.random() < 0.3) G.fx.decal(V(pos.x, G.world.floorBelow(pos.x, pos.y, pos.z) + 0.01, pos.z), V(0, 1, 0), 'splat', U.rand(0.4, 0.9), true, e.bloodColor);
        }
        if (armored && src === 'bullet') { G.fx.sparks(pos, null, 6, 0xffe0b0, 6); G.sfx.impact(pos, 'metal'); }
      }
      // a weapon's own drain (direct hits only): a gun's trait, a melee weapon's share
      if (!info.proc && src !== 'dot') {
        const ls = (info.weapon && info.weapon.def && info.weapon.def.trait === 'lifesteal' ? info.weapon.def.tp.ls : 0) + (info.lifesteal || 0);
        if (ls > 0) C.leech(dealt * ls);
      }
    }
    if ((src === 'bullet' || src === 'melee') && !info.noMarker) G.ui.hitMarker(e.hp <= 0 ? 'kill' : info.head ? 'head' : shieldDealt > 0 && dmg <= 0 ? 'shield' : '');
    // ---- statuses ----
    if (src !== 'dot') {
      // Poison: by its chance. Burning (info.burn: what sets foes alight - a gun of 焼夷, a flamethrower, a fire skill, a fire on the
      // ground ...): the blow is a fire blow first (element.js EL.hitEl). Where it set off a reaction nothing burns; where it left fire
      // (or found it there) the foe burns, as strong as burnK of what such blows dealt it in the last second (C.fireLog)
      const hit0 = C._hit; C._hit = baseHit;
      try {
        if (info.elem === 'poison' && Math.random() < (info.elemChance ?? 1)) C.status(e, 'poison', info.stacks || 1);
        if (info.burn && !(er && er.rx) && e.alive && G.Elem && G.Elem.auraOf(e) === 'fire') { C.fireLog(e, baseHit * (info.burn === true ? C.BURN_K : info.burn)); C.status(e, 'burn', info.stacks || 1); }
      } finally { C._hit = hit0; }
      { const wd = info.weapon && info.weapon.def; if (wd && wd.trait === 'wildfire' && e.st.burn > 0) { e.st.burnWR = Math.max(e.st.burnWR || 0, wd.tp.r); e.st.burnWN = Math.max(e.st.burnWN || 0, wd.tp.n); } } // 野火: a fire this gun lit spreads further
      if (info.knock && !C.ccBoss(e)) e.knockback(info.dir || e.pos.clone().sub(P.pos).setY(0).normalize(), info.knock);
      if (info.slam && !C.unmoved(e) && e.hp > 0) C.slamWatch(e, info.slam, info);
    }
    ctx.dmg = dealt + shieldDealt; ctx.pos = pos;
    if (!info.proc && src !== 'dot' && dealt + shieldDealt > 0) C.defOnHit(e, info, src);
    if (G.ArmorSet && dealt + shieldDealt > 0) G.ArmorSet.onHit(info, src);
    if (info.blast) ctx.nth = info.blast.n++; // (which of the foes in the blast this is: a round counts once for what counts rounds)
    // (what the boons deal of their own to a foe this blow has just felled would take the kill for itself: its headshot, its weapon, its overkill)
    if (!info.proc && src !== 'dot') { const down = e.hp <= 0; if (down) e._slain = true; try { G.buffs.emit('onHit', ctx); } finally { if (down) e._slain = false; } }
    G.enemies.onDamaged(e, info);
    if (e.mut) G.Depth.onHurt(e, info, dealt + shieldDealt);
    if (e.lobbyDummy && !info.proc && src !== 'dot') e.def.blowT = G.game.time; // (the last blow of your own on any target: lobby.js die)
    if (e.hp <= 0) C.killEnemy(e, info, overkill);
    // (a target is down till the frame's end; the rest of one shot's pellets still land on it)
    if (e.lobbyDummy && !e.alive && src === 'bullet' && !info.proc && info.weapon && (G.weapons.stats(info.weapon).pellets || 1) > 1) e.alive = true;
    if (er && er.rx) G.Elem.after(e, er.rx, er.rxWith, info);
    if (src === 'bullet' && info.weapon && info.weapon.def && info.weapon.def.arch === 'nail' && e.alive) { e.st.nails = Math.min(5, (e.st.nails || 0) + 1); e.st.nailT = 8; }
    // ククリ: a crit cuts once more for half
    if (crit && src === 'melee' && info.critSlash && e.alive && !info.proc) C.damageEnemy(e, amount * info.critSlash, { src: 'melee', proc: true, noBuffs: true, noMarker: true, pos: info.pos });
    if (src === 'skill' && !info.proc && !info.noTech && dealt + shieldDealt > 0) C.techOnHit(e, dealt + shieldDealt, info);
    { const skId = info.sk || ((src === 'skill' || src === 'explosion') && C.curSk); if (skId && !info.noSkOn && dealt + shieldDealt > 0 && C.skOnHit) C.skOnHit(e, dealt + shieldDealt, skId, info); }
    if (G.game.run && !e.ally && !info.ally && info.remote === undefined) { G.game.run.dmgDealt = (G.game.run.dmgDealt || 0) + dealt + shieldDealt; const rk = G.RunLog.key(info, src); G.RunLog.add(rk, dealt + shieldDealt); G.Dur.wear(e, dealt, info, rk); } // the run's total damage (result screen; a friend's blow taken here - info.remote - is counted on that friend's own screen); what a weapon of yours took off its health wears that weapon (durability.js)
    return dealt + shieldDealt;
  };
  C.killEnemy = function (e, info, overkill) {
    const run = G.game.run;
    const really = e.die(info);
    if (!really) return;
    if (e.ally) return;
    const dummy = !!e.lobbyDummy; // (a target of the hall's range: what a kill sets off goes off, nothing is counted or paid - lobby.js)
    if (!dummy) {
      run.kills++;
      if (G.Rooms2 && G.Rooms2.mercKill) G.Rooms2.mercKill(e); // XP for the mercenary
      if (info.head) run.headshots++;
      G.save.mark('kills', e.def.id); G.save.data.records.totalKills++;
    }
    // combo & multikill
    const now = G.game.time;
    run.combo = now - run.lastKillT < 3 ? run.combo + 1 : 1;
    run.lastKillT = now;
    run.multi = now - run.multiT < 0.6 ? run.multi + 1 : 1;
    run.multiT = now;
    // rewards
    if (!e.noReward && !e.bossSpawn) {
      // fewer foes per area (waves) -> each kill is worth more
      let base = (7 + Math.max(1, e.level - G.Run.lvOff()) * 1.1) * 1.8 * (e.def.big ? 1.6 : 1) * (e.elite ? 4 : 1) * (e.boss ? 0 : 1) * (G.game.yieldK ?? 1); // (yieldK: an area of many more foes pays the same in all, arena2.js)
      if (e.elite && P.has('e_bounty')) base *= 2;
      if (P.has('k_combo')) base *= 1 + Math.min(1, (run.combo - 1) * 0.1);
      if (info.head) base += 3;
      C.coins(Math.round(G.Run.income(base)), e.centerPos());
      if (run.multi >= 2) {
        const bonus = Math.round(run.multi * 6 * (P.has('k_multi') ? 4 : 1));
        G.ui.feed(`マルチキル ×${run.multi}  +${bonus}`, 'big');
        C.coins(Math.round(G.Run.income(bonus)), null);
      }
      if (info.head) G.ui.feed('ヘッドショット', 'hs');
      if (e.elite) G.ui.feed(`精鋭撃破 ${e.def.name}`, 'big');
    }
    C._noCoins = !!e.bossSpawn || dummy; // kill hooks (bounties, midas...) pay nothing for boss adds either
    try { G.buffs.emit('onKill', { e, pos: e.centerPos(), head: !!info.head, src: info.src, overkill: overkill || 0, weapon: info.weapon, proc: info.proc, info }); } finally { C._noCoins = false; }
    if (G.Classes) G.Classes.onKill(e, info); // (the class's own effect: 一点集中)
    if (G.weapons && G.weapons.onKillTrait) G.weapons.onKillTrait(e, info); // (a crowned foe passes its crown on: 王権)
    if (info.weapon && info.weapon.def && info.weapon.def.trait === 'killReload') { info.weapon.mag = G.weapons.stats(info.weapon).mag; info.weapon.reloading = false; }
    if (e.st.markKillReset && e.st.mark > 0) { // (only while the mark lasts)
      const sk = P.skills.find((s) => s && s.id === 'mark'); if (sk) sk.cd = 0;
      const m = G.abilities.skm('mark');
      if (m.x_heal) C.heal(4.5);
      if (m.x_spread) { let n = 0; for (const o of G.enemies.inRadius(e.pos, 12)) { if (o === e || !o.alive || n >= 3) continue; C.status(o, 'mark', 8); o.st.markMul = e.st.markMul; o.st.markKillReset = true; C.told(o); G.fx.beam(e.centerPos(), o.centerPos(), 0xff4030, 0.04, 0.3); n++; } }
    }
    if (!dummy) G.game.onEnemyKilled(e);
  };

  // ---------------- statuses ----------------
  // How hard a status bites follows the hit that applied it (C._hit, set by damageEnemy): a stronger weapon or build makes stronger statuses.
  // A status applied by something else (a skill zone, an augment, a spreading fire) measures itself by what your weapon in hand would hit for.
  // The area-scaled old value stays as a floor. The power of a running status is the strongest that fed it, until it runs out.
  // (a stack of poison: POISON_FLOOR a second, grown with the area, or 10% of the hit that put it on - twice what it was, 2026-12-05:
  // one stack was a third of a burn's first level, and a fifth of it by the hit)
  const DOT_K = { burn: 0.25, poison: 0.1 };
  // burning (2026-12-20): 10% of what the blows that set the foe alight dealt in the last second, a flamethrower's 25% (info.burn)
  C.BURN_K = 0.1; C.BURN_K_FLAME = 0.25;
  const POISON_FLOOR = 4.8;
  C.refHit = function () {
    const W = G.weapons;
    if (P.meleeMode && P.melee) return W.meleeStats(P.melee).dmg * W.meleeDmgMul();
    if (P.weapon) { const s = W.stats(P.weapon); return s.dmg * (s.pellets || 1) * W.dmgMul(); }
    return 0;
  };
  const dotPow = (kind, floor) => Math.max(floor, (C._hit || C.refHit() * 0.6) * DOT_K[kind]);
  // Burning (2026-12-17, 2026-12-20). Its strength: C.BURN_K of what the blows that set the foe alight dealt in the last second (C.fireLog;
  // a flamethrower's at C.BURN_K_FLAME; a burning put on by something other than a blow - a boon, a fire on the ground - a quarter of what
  // your weapon in hand would hit for), kept at its highest while it burns. It goes only on a foe that carries fire (element.js), and its
  // fire stays on while it burns (C.updateStatus). Its level has no cap:
  // 1 more every 0.5 s while fire keeps landing (however many hits), 1 less every 0.5 s once none has for 1 s; it ends 4 s after the last.
  // Each second it deals strength x (1 + 0.6 x sqrt(level - 1)): x1.0 at 1, x2.2 at 5, x2.8 at 10, x3.6 at 20.
  // A foe burning at 10 or more sets one foe within 3 m that is not burning alight each second, at half its level (C.burnSpread).
  const BURN_T = 4, BURN_STEP = 0.5, BURN_SPREAD_LV = 10;
  C.burnK = (lv) => 1 + 0.6 * Math.sqrt(Math.max(0, (lv || 1) - 1));
  C.burnSet = function (s) { s.burnDps = (s.burnPow || 0) * (s.burnK || 1) * C.burnK(s.burnLv); };
  // the blows that set a foe alight: four quarter-second buckets on it (no list grows, nothing is made per hit)
  // (d: the share of a blow that goes to the burning, already taken: C.damageEnemy)
  C.fireLog = function (e, d) {
    const s = e.st, i = Math.floor(G.game.time * 4), b = s.fw || (s.fw = [0, 0, 0, 0]);
    if (s.fwI !== i) { for (let k = Math.max((s.fwI ?? i - 4) + 1, i - 3); k <= i; k++) b[k & 3] = 0; s.fwI = i; }
    b[i & 3] += d;
    if (s.burn > 0) s.burnHit = G.game.time;
  };
  C.fireSum = function (s) {
    if (!s.fw) return 0;
    const i = Math.floor(G.game.time * 4); let n = 0;
    for (let k = Math.max(s.fwI - 3, i - 3); k <= s.fwI; k++) n += s.fw[k & 3];
    return n;
  };
  // A boon, a skill's augment or a status passed on sets a foe alight without a blow of its own: fire is laid on it first (it may set off
  // a reaction instead), and it burns if it carries fire then. key: the boon's laying, once in 2.5 s on each foe (element.js EL.give)
  C.ignite = function (e, stacks, key) {
    if (!e || !e.alive || e.hp <= 0) return;
    if (G.Elem && G.Elem.give(e, 'fire', key ? { key } : null)) return;
    C.status(e, 'burn', stacks);
  };
  // 延焼 (the boon) and 野火 (a gun's trait: a fire it lit, s.burnWR / s.burnWN) reach further and set more alight
  C.burnSpread = function (e) {
    const s = e.st, r = 3 + (P.has('x_spread') ? 3 : 0) + (s.burnWR || 0);
    let n = 1 + (P.has('x_spread') ? 2 : 0) + (s.burnWN || 0);
    for (const o of C.inRadius(e.pos, r)) {
      if (n <= 0) break;
      if (o === e || !o.alive || o.st.burn > 0) continue;
      // (fire laid first, as a boon lays it: a wet foe boils instead of catching - element.js EL.give)
      if (G.Elem && G.Elem.give(o, 'fire', { key: 'spread' })) continue;
      C._burnFrom = s;
      try { C.status(o, 'burn', Math.max(1, Math.floor(s.burnLv / 2))); } finally { C._burnFrom = null; }
      if (o.st.burn > 0) { n--; G.fx.flameLick(o.pos.x, o.pos.y + o.height * 0.5, o.pos.z, 1.4); }
    }
  };
  // 万病 (dotTime): burning and poison last longer
  C.dotT = (t) => t * (1 + ((P && P.stats.dotTime) || 0));
  C.status = function (e, kind, stacks) {
    // (e.hp <= 0: the blow that put it on has already killed it, and its kill is still to be counted as that blow's - a reaction from
    // here would take the kill first and lose the headshot, the reload on kill and so on)
    if (!e || !e.alive || e.hp <= 0 || C.mutHas(e, 'nullify')) return;
    if (e.ordeal && G.Shrine && G.Shrine.blockStatus(e, kind)) return; // (the shrine's veil between you: shrine.js)
    const s = e.st; stacks = stacks || 1;
    const st = P.stats;
    const dotMul = 1 + (st.dotDmg || 0);
    switch (kind) {
      case 'fire': case 'burn': {
        // (only on a foe that carries fire: what sets foes alight lays it first - C.damageEnemy, C.ignite)
        if (!G.Elem || G.Elem.auraOf(e) !== 'fire') break;
        // (C._burnFrom: a fire spreading from another foe brings that one's strength: C.burnSpread)
        const now = G.game.time, on = s.burn > 0, from = C._burnFrom;
        const pow = from ? from.burnPow || 0 : Math.max(C.scale(7), C.fireSum(s), C._hit ? 0 : C.refHit() * 0.6 * DOT_K.burn);
        s.burnPow = Math.max(on ? s.burnPow || 0 : 0, pow);
        s.burnK = from ? from.burnK || 1 : (1 + st.burnDmg) * dotMul;
        if (!on) { s.burnLv = stacks; s.burnUpT = now; }
        else if (now - (s.burnUpT || 0) >= BURN_STEP) { s.burnLv = (s.burnLv || 1) + stacks; s.burnUpT = now - s.burnUpT < BURN_STEP * 2 ? s.burnUpT + BURN_STEP : now; }
        s.burn = C.dotT(BURN_T); s.burnHit = now; C.burnSet(s);
        break;
      }
      case 'poison': {
        const max = 8 + (st.poisonStacks || 0);
        s.poisonPow = Math.max(s.poison > 0 ? s.poisonPow || 0 : 0, dotPow('poison', C.scale(POISON_FLOOR)));
        s.poisonStacks = Math.min(max, (s.poisonStacks || 0) + stacks); s.poison = C.dotT(5);
        if (P.has('x_toxburst') && s.poisonStacks >= max) { // (at its most, whatever that is with 猛毒: the stacks are worth having first)
          s.poisonStacks = 0;
          G.fx.gas(e.centerPos(), 10, 1.5);
          for (const o of C.inRadius(e.pos, 4)) { C.damageEnemy(o, C.scale(30), { src: 'buff', proc: true, silent: o !== e }); if (o !== e) C.status(o, 'poison', 2); }
        }
        break;
      }
      case 'slow': s.slow = 4; break;
      case 'shellSlow': if (!(s.shellSlow > 0)) s.shellSlowK = 0.4; s.shellSlow = Math.max(s.shellSlow || 0, stacks); break;   // (支援砲撃's shells: stacks = the s it lasts, ultimates.js; -40%, or more by C.slowFor)
      // (one of 死刑宣告's on it already: its harder mark and its longer time stay)
      case 'mark': s.mark = Math.max(s.mark > 0 ? s.mark : 0, stacks); break;
      case 'bane': s.bane = Math.max(s.bane || 0, stacks); break;   // (stacks: the seconds; put on again, its time starts over and no more)
      case 'root': s.root = stacks; break;
    }
  };
  // The gap a 144 Hz screen gave a wait of iv that was started afresh each time (the screen the game's feel was set on): whole 1/144 s
  // frames until it was spent - iv made up to a whole number of them, and where it was a whole number already, often one more (the
  // floating point leaves a crumb: 0.5 s was 73 frames, 0.507 s). The ticks below keep those gaps at every frame rate.
  const H144 = 1 / 144, w144 = new Map();
  function wait144(iv) {
    let r = w144.get(iv); if (r !== undefined) return r;
    let t = iv, n = 0; while (t > 0 && n < 100000) { t -= H144; n++; }
    r = n * H144; if (w144.size > 512) w144.clear(); w144.set(iv, r); return r;
  }
  const TICK144 = wait144(0.5);
  // 災い (the phial of ill, data_items.js g_bane): damage taken x (1 + mul) for t s. On a guardian it goes on every part of it (any part
  // in reach marks the whole), on anything else on the foe alone
  C.BANE = { mul: 0.4 };
  C.bane = function (e, t) {
    if (!e || !e.alive) return;
    const b = G.bosses && G.bosses.ownerOf(e), parts = b ? b.parts : [e];
    for (const q of parts) if (q && q.alive && q.st) C.status(q, 'bane', t);
  };
  C.updateStatus = function (e, dt) {
    const s = e.st;
    if (G.Elem) G.Elem.tick(e, dt);
    for (const k of ['stun', 'fear', 'root', 'slow', 'shellSlow', 'wade', 'mark', 'frozen', 'vuln', 'bane', 'swirlDn', 'net', 'bslow']) if (s[k] > 0) s[k] -= dt;
    // (its fire does not run out while it burns: kept a second past the burning, sent on to co-op screens only when it is put further)
    if (s.burn > 0 && G.Elem && !e.auFix && e.au && e.au.el === 'fire' && G.Elem.auraLeft(e) < s.burn + 0.25) G.Elem.setAura(e, 'fire', s.burn + 1);
    if (s.nailT > 0) { s.nailT -= dt; if (s.nailT <= 0) s.nails = 0; }
    // the burning / poison ticks, every "0.5 s" on the foe's own clock: the 73 frames a 144 Hz screen counted for it (TICK144). The time
    // past a tick is carried to the next (no frame rate stretches the gap: a 30 Hz screen gave 0.53 s, a 60 Hz one 0.52 s). A tick counts
    // if the status still covered the moment it fell due (at: how far into this frame that was; a status covers the frame it was put on
    // from that frame's start to its end, the end included): never a 9th on the frame a burn's time runs out on, as at 120 Hz.
    // (A foe's first tick falls at the end of its first frame.)
    if (s.tick === undefined) s.tick = dt;
    s.tick -= dt;
    if (s.tick <= 1e-9) {
      const at = dt + s.tick;
      s.tick = Math.max(s.tick, -TICK144) + TICK144;
      if (s.burn > 0 && s.burn - at > -1e-7) {
        C.damageEnemy(e, s.burnDps * 0.5, { src: 'dot', elem: 'fire' });
        G.fx.flameLick(e.pos.x, e.pos.y + e.height * 0.5, e.pos.z, 1.2);
      }
      if (s.poison > 0 && s.poison - at > -1e-7 && s.poisonStacks > 0) C.damageEnemy(e, (s.poisonPow || C.scale(POISON_FLOOR)) * s.poisonStacks * 0.5 * (1 + P.stats.poisonDmg + (P.stats.dotDmg || 0)), { src: 'dot', elem: 'poison' });
    }
    if (s.burn > 0) {
      // (cooling: 1 s with no fire landing, then a level off every 0.5 s; spreading: once a second from level 10)
      const now = G.game.time;
      if (s.burnLv > 1 && now - (s.burnHit || 0) >= 1 && now - (s.burnDn || 0) >= BURN_STEP) { s.burnDn = now; s.burnLv--; C.burnSet(s); }
      if (s.burnLv >= BURN_SPREAD_LV) { s.spreadT = (s.spreadT || 0) - dt; if (s.spreadT <= 0) { s.spreadT = 1; C.burnSpread(e); } } else s.spreadT = 0;
    }
    if (s.burn > 0) { s.burn -= dt; if (s.burn <= 0) { s.burnLv = 0; s.burnWR = 0; s.burnWN = 0; } if (Math.random() < dt * 14) G.fx.flameLick(e.pos.x + U.rand(-0.3, 0.3), e.pos.y + e.height * U.rand(0.2, 0.8), e.pos.z + U.rand(-0.3, 0.3), 0.8); }
    if (s.poison > 0) { s.poison -= dt; if (s.poison <= 0) s.poisonStacks = 0; if (Math.random() < dt * 16) G.fx.drops.spawn(e.pos.x + U.rand(-0.3, 0.3) * e.radius, e.pos.y + e.height * U.rand(0.3, 0.8), e.pos.z + U.rand(-0.3, 0.3) * e.radius, 0, -0.2, 0, 0.6, 0.02, 0.24, 0.27, 0.07, 9.8, 0.3, 0.05); if (Math.random() < dt * 8) G.fx.norm.spawn(e.pos.x + U.rand(-0.6, 0.6) * e.radius, e.pos.y + 0.15, e.pos.z + U.rand(-0.6, 0.6) * e.radius, U.rand(-0.3, 0.3), 0.08, U.rand(-0.3, 0.3), 2.0, 0.45, 1.8, 0.34, 0.36, 0.14, 0.55, 0.04, 1.2); } // (it drips a sick fluid; a murk pools at its feet)
  };
  C.speedMul = function (e) {
    const s = e.st;
    if (s.frozen > 0 || s.stun > 0 || s.root > 0) return 0;
    if (e._blastHold > G.game.time && Math.hypot(e.vel.x, e.vel.z) >= 1.5) return 0; // 爆風 (擲弾兵): thrown, no steps of its own (C.slamWatch)
    let m = 1;
    { const k = G.Elem ? G.Elem.slowOf(e) : 0; if (k > 0) m *= 1 - k; } // (the ice laid on it: element.js EL.slowOf)
    if (s.slow > 0) m *= 0.7;
    if (s.shellSlow > 0) m *= 1 - (s.shellSlowK || 0.4); // (in a shell's blast a moment ago: 支援砲撃, ultimates.js; C.slowFor)
    if (s.wade > 0) m *= 0.5; // (chest-deep in the drowned town's water: as slow as you are there, fields.js)
    if (s.elSlow > 0) m *= 0.4; // a guardian caught in 凍結 (element.js)
    if (G.game.enemyTimeScale < 1) m *= 1;
    return m * (1 + G.Toll.stat('enemySpeed', e)) * G.Depth.speedMul(e);
  };
  // 毒抜き: a headshot on a poisoned foe spends every stack at once for what the poison had left to do
  C.burstPoison = function (e) {
    const s = e.st; if (!(s.poison > 0 && s.poisonStacks > 0)) return;
    const d = (s.poisonPow || C.scale(POISON_FLOOR)) * s.poisonStacks * s.poison * (1 + P.stats.poisonDmg + (P.stats.dotDmg || 0));
    s.poison = 0; s.poisonStacks = 0;
    C.damageEnemy(e, d, { src: 'dot', elem: 'poison' });
    G.fx.gas(e.centerPos(), 10, 1.4);
  };
  // 疫病: what the foe that fell had passes on to those round it - burning (its fire laid first), poison, the slow of its ice (ice laid).
  // A boon's laying: once in 2.5 s on each foe (element.js EL.give)
  C.spreadStatus = function (e, r) {
    const s = e.st, ice = G.Elem ? G.Elem.slowOf(e) : 0;
    for (const o of C.inRadius(e.pos, r)) {
      if (o === e) continue;
      if (s.burn > 0) C.ignite(o, 1, 'k_plague');
      if (s.poisonStacks > 0) C.status(o, 'poison', Math.ceil(s.poisonStacks / 2));
      if (ice > 0 && G.Elem) G.Elem.give(o, 'ice', { key: 'k_plague_ice', iceSlow: e.boss ? 0 : ice });
    }
  };

  // ---------------- AoE ----------------
  // does an enemy blast at pos reach you? the blast point must see your chest or your waist. It is first pulled back a little, away
  // from you: a shot that bursts on the near face of a pillar then has to cross the pillar to reach you (a ray that starts inside a box ignores it)
  C.blastReaches = function (pos) {
    const pl = G.player, w = G.world, c = pl.chestPos(), waist = V(pl.pos.x, pl.pos.y + 0.6, pl.pos.z);
    const o = pos.clone(); o.y += 0.35; const toP = c.clone().sub(o); const L = toP.length();
    if (L < 1.2) return true; // right on top of you
    o.addScaledVector(toP, -0.3 / L);
    return w.los(o, c) || w.los(o, waist);
  };
  // your own throwable (by hand, from the ultimate, a grenade launcher's round: info.grenade) or launcher round (a grenade launcher's or
  // a rocket launcher's: info.launcher, weapons.js fireProjectile) throws you too, away from its middle, whatever your class. At your feet
  // (within 1.5 m) about three times a jump's height (13.2 m/s up against a jump's 7.6 at g 22), less toward the edge (40% there),
  // nothing outside it; a little one (クラスター弾, a cluster's) half as hard. 爆風 (擲弾兵) doubles how high and far it throws you (the speed by
  // √2: twice the speed would be four times the height). Skills, boons, melee shocks, the pile driver and barrels throw you nowhere (C.explode)
  C.selfKnock = function (pos, r, info) {
    if (!pos || !(r > 0)) return;
    const P = G.player; if (!P || P.dead || P.swimming) return;
    const c = P.pos.clone(); c.y += 0.9;
    const dx = c.x - pos.x, dy = c.y - pos.y, dz = c.z - pos.z, d = Math.hypot(dx, dy, dz);
    if (d >= r) return;
    const t = d <= 1.5 ? 1 : 1 - 0.6 * (d - 1.5) / Math.max(0.01, r - 1.5);
    const sp = 13.2 * t * (G.Classes && G.Classes.blastKnockK() > 1 ? Math.SQRT2 : 1) * (info && info.small ? 0.5 : 1);
    let nx = dx, ny = dy + 0.35 * Math.max(d, 0.5), nz = dz; const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    if (ny > 0) P.vel.y = Math.max(P.vel.y, ny * sp); else P.vel.y += ny * sp;
    P.vel.x += nx * sp; P.vel.z += nz * sp;
    if (ny > 0.2) { P.grounded = false; P.coyote = 0; if (P.jumps != null) P.jumps = Math.max(P.jumps, 1); }
    if (ny > 0.2) G.fx.dust(P.pos.clone(), V(0, 1, 0), 0x6a6258, 8);
    G.sfx.whoosh(0.45, 0.9 * t, true); P.fovKick = Math.max(P.fovKick || 0, 8 * t);
  };
  C.explode = function blast(pos, r, dmg, info) {
    if (as && info && info.enemy) return C.asSelf(() => blast.call(C, pos, r, dmg, info));
    if (info && info.enemy) G.Blame.mark(info, info.attacker || G.Blame.actor); // (on what was given: it goes to the others with it)
    info = Object.assign({ src: 'explosion' }, info || {});
    if (!info.enemy && !info.sk && C.curSk) info.sk = C.curSk;
    if (!info.enemy && !info.flat) r *= 1 + P.stats.explosionRadius; // (info.flat: just as wide as it says, and as strong at its rim as in its middle)
    // a gun's own round going off (info.shot: a rocket, a launcher's round and what they scatter; weapons.js W.fireProjectile): it crits as a
    // shot does, by the gun's chance and yours, and takes the gun's boons. Drawn once a blast (r): a crit on every foe in it or on none
    // (info.rim: a small rocket's. The foe it struck - struck - takes all of it, every other that share however near: js/carbine.js. One
    // struck by a rocket of 爆撃 takes all of it too: js/para.js)
    const struck = info.struck || null; delete info.struck;
    info.blast = info.shot && !info.proc && !info.enemy ? { r: Math.random(), crit: false, n: 0 } : null;
    if (!info.noFx) {
      if (info.small) { G.fx.explosion(pos, r * 0.7, info.color || 0xff9a40, { noSmoke: false, decal: false }); G.sfx.explosion(pos, 0.4); }
      else { G.fx.explosion(pos, r, info.color || 0xff9a40, info.quick ? { quick: info.quick } : undefined); G.sfx.explosion(pos, r / 4); }
    }
    const d = P.pos.distanceTo(pos);
    G.player.addShake(Math.max(0, (info.shake ?? (info.small ? 0.25 : 0.7)) * (1 - d / (r * 4))), pos); // (thrown away from the blast; info.shake: its own strength, 追加砲撃's shell)
    G.ItemPhys.blast(pos, r, info.enemy || info.pjx);
    if (info.enemy) {
      // enemy explosion hurts the player (info.top: one whose feet are higher than this is over it - as high as its mark is laid, bosses.js mark)
      if (d < r + 0.4 && !(P.pos.y > info.top) && C.blastReaches(pos)) { if (!(info.spare && info.spare())) C.damagePlayer(dmg * (1 - 0.5 * d / (r + 0.4)), { src: 'explosion', pos, attacker: info.attacker, elem: info.elem, blW: info.blW, blA: info.blA, tl: info.tl }); } // (info.spare: whether it has struck you already, on its way down)
      // (info.fall: what bursts here came down out of the air, from that high over it. Whoever was over the blast, in its way, was struck by it)
      else if (info.fall && G.enemies.inFall(P.pos, V(pos.x, pos.y - 0.4, pos.z), r, { up: 1, top: info.fall })) C.damagePlayer(dmg * (1 - 0.5 * Math.hypot(P.pos.x - pos.x, P.pos.z - pos.z) / (r + 0.4)), { src: 'explosion', pos, attacker: info.attacker, elem: info.elem, blW: info.blW, blA: info.blA, tl: info.tl });
      return;
    }
    // your own grenade hurts you too: inside the blast you take G.GRENADE_SELF (5%) of its damage (it was 20%: far too much deep down, where grenades hit hard)
    // (the 擲弾兵 is not hurt by its own blasts: classes.js CL.selfBlastSafe)
    if ((info.grenade || info.selfHit) && !info.isCluster && !info.noSelf && d < r && !(G.Classes && G.Classes.selfBlastSafe())) {
      C.damagePlayer(dmg * G.GRENADE_SELF / ((C.ENEMY_DMG || 1) * Math.max(0.1, 1 + G.Toll.dmg())), { src: 'explosion', pos, blW: '自分', blA: G.Blame.own(info) }); // exactly 5% of the grenade's damage (before your armour)
      if (info.selfSlow) C.selfSlow(info.selfSlow); // (支援砲撃's shell: slowed as the foes in it are)
    }
    // your own grenade, launcher round or rocket throws you too (C.selfKnock; not what a friend's blast shows here)
    if ((info.grenade || info.launcher) && !info.pile && !info.remoteViz && !info.ally) C.selfKnock(pos, r, info);
    // 爆風 (擲弾兵): the blast throws twice as hard, and a foe it throws into a wall is struck by half the blast again (slamWatch)
    const kb = (info.knock ?? 6) * (G.Classes ? G.Classes.blastKnockK() : 1), slam = !!(G.Classes && G.Classes.slam()) && kb > 0;
    const near = G.enemies.inRadius(pos, r + 0.6); if (struck && struck.alive && !near.includes(struck)) near.push(struck); // (struck on the head of something tall: its middle lies out of a small blast)
    for (const e of near) {
      if (info.los && !C.pileLos(pos, e)) continue;
      if (G.Shrine && G.Shrine.cut(pos, e.pos)) continue; // (a blast does not spread through the shrine's veil)
      const dd = Math.max(0, e.pos.distanceTo(pos) - e.radius);
      const k = e === struck ? 1 : info.rim ? info.rim : info.flat ? 1 : 1 - 0.5 * Math.min(1, dd / r);
      const dir = e.pos.clone().sub(pos).setY(0); dir.y = 0.5; dir.normalize();
      C.damageEnemy(e, dmg * k, Object.assign({}, info, { pos: e.centerPos(), dir, knock: kb, slam: slam ? dmg * k * 0.5 : 0, noMarker: true }));
    }
    if (info.blast && info.blast.n && info.onBlast) info.onBlast({ wasCrit: info.blast.crit }); // (told to the gun that fired: 魔弾のトリガー)
    for (const ds of G.world.destructibles) if (ds.alive && ds.pos.distanceTo(pos) < r + 0.5) C.damageDestructible(ds, dmg, pos);
    if (G.Strata.doors.length) for (const dr of G.Strata.doorsNear(pos, r + 0.5)) G.Strata.hitDoor(dr, dmg, 'explosion');
    if (G.Gim && G.Gim.list.length) G.Gim.blast(pos, r); // (a field's device in the blast: gimmick.js)
    if (G.Water) G.Water.blast(pos, r); // (the water under it thrown up: water.js)
    for (const b of G.bosses.all()) if (b.aoe) b.aoe(pos, r, dmg, info);
    if (!info.proc) G.buffs.emit('onExplode', { pos, radius: r });
    if (G.Fields) G.Fields.onExplode(pos, r);
    if (info.cluster) for (let i = 0; i < info.cluster; i++) C.spawnProjectile({ kind: 'grenade', pos: pos.clone().add(V(0, 0.4, 0)), vel: V(U.rand(-5, 5), U.rand(5, 8), U.rand(-5, 5)), grav: 18, owner: 'player', dmg: dmg * 0.4, explode: r * 0.55, fuse: U.rand(0.5, 0.9), bounce: true, info: { src: 'explosion', sk: info.sk, isCluster: true, small: true } });
    // (クラスター弾 of the 擲弾兵 scatters little ones of the throwable's own kind instead: abilities.js grenadeEffect. Not both)
    if (info.grenade && P.has('g_cluster') && !info.isCluster && !(G.Classes && G.Classes.clusterAll())) {
      for (let i = 0; i < 3; i++) C.spawnProjectile({ kind: 'grenade', pos: pos.clone().add(V(0, 0.4, 0)), vel: V(U.rand(-5, 5), U.rand(5, 8), U.rand(-5, 5)), grav: 18, owner: 'player', dmg: dmg * 0.35, explode: r * 0.55, fuse: U.rand(0.6, 1.0), bounce: true, info: { src: 'explosion', grenade: true, isCluster: true, small: true } });
    }
  };
  // (info.not: foes it does not go to)
  C.chain = function (from, n, dmg, range, info) {
    const hit = new Set(), not = info && info.not; if (not) { info = Object.assign({}, info); delete info.not; }
    let cur = from && from.isEnemy ? from : null;
    let pos = cur ? cur.centerPos() : from.clone();
    if (cur) hit.add(cur);
    for (let i = 0; i < n; i++) {
      let best = null, bd = range;
      for (const e of G.enemies.inRadius(pos, range)) { if (hit.has(e) || (not && not.includes(e)) || (G.Shrine && G.Shrine.cut(pos, e.pos))) continue; const d = e.centerPos().distanceTo(pos); if (d < bd) { bd = d; best = e; } }
      if (!best) break;
      const np = best.centerPos();
      G.fx.lightning(pos, np, 0xd0e4ff);
      hit.add(best);
      C.damageEnemy(best, dmg, Object.assign({ src: 'skill', el: 'volt', proc: true, shieldMul: 1.5 }, info));
      pos = np;
    }
    if (hit.size > 0) G.sfx.zap(pos);
    return hit; // (in the order it went: 折り返し, skillfull_c.js)
  };
  C.lightningStrike = function (e, dmg) {
    const p = e.centerPos();
    const top = p.clone(); top.y += 18; top.x += U.rand(-2, 2);
    G.fx.lightning(top, p, 0xe0ecff);
    G.fx.flash(p, 0xcfe0ff, 60, 0.15, 20);
    G.sfx.zap(p); G.sfx.explosion(p, 0.3);
    C.damageEnemy(e, dmg, { src: 'skill', el: 'volt', proc: true, shieldMul: 2 });
  };
  C.spiritBite = function (e, dmg) {
    const p = e.centerPos();
    for (let i = 0; i < 3; i++) G.fx.tracer(p.clone().add(V(U.rand(-0.8, 0.8), 0.8, U.rand(-0.8, 0.8))), p.clone().add(V(U.rand(-0.5, 0.5), -0.4, U.rand(-0.5, 0.5))), 0xbfd8ff, 0.05, 0.2);
    G.fx.sparks(p, null, 10, 0xbfd8ff, 5);
    G.sfx.monster(p, 'snarl', 1.3, 0.6);
    C.damageEnemy(e, dmg, { src: 'skill', proc: true });
    if (e.alive) e.st.vuln = Math.max(e.st.vuln || 0, 8); // the spirit wolf's bite: 8 s of +15% damage taken
  };
  C.damageDestructible = function (d, dmg, pos) {
    if (!d.alive) return;
    d.hp -= dmg;
    if (d.mesh) { d.mesh.position.x += U.rand(-0.03, 0.03); d.mesh.position.z += U.rand(-0.03, 0.03); }
    if (d.hp <= 0) C.breakDestructible(d);
  };
  // what stood in the cells about it is gone: they are open to walk, and count as reached where they can be walked to
  function reopen(d) {
    const W = G.world, open = [];
    for (let z = Math.floor(d.col.z0) - 1; z <= Math.ceil(d.col.z1); z++) for (let x = Math.floor(d.col.x0) - 1; x <= Math.ceil(d.col.x1); x++) {
      const i0 = W.navIdx(x + 0.5, z + 0.5); if (i0 < 0) continue;
      for (let k = 0; k < (W.L || 1); k++) {
        const i = i0 + k * W.N; if (!W.nb[i] || W.nf[i] === -Infinity || (W.nhz && W.nhz[i]) || (W.nbk && W.nbk[i])) continue;
        const a = W.query(x + 0.5 - 0.32, W.nf[i] + 0.85, z + 0.5 - 0.32, x + 0.5 + 0.32, W.nf[i] + 1.9, z + 0.5 + 0.32);
        // (as world.js reads the floor: a gate they batter down does not shut it. Nor does a stone wall, put up for a while)
        if (!a.some((c) => !c.navIgnore && !c.temp)) { W.nb[i] = 0; open.push(i); }
      }
    }
    if (open.length) W.reachOpen(open);
  }
  // restore helper: remove an already-broken object without effects or loot
  C.removeDestructibleSilent = function (d) {
    if (!d.alive) return;
    d.alive = false; G.world.removeCollider(d.col); if (d.mesh) { G.world.group.remove(d.mesh); G.world.broken.push(d.mesh); }
    reopen(d);
  };
  C.breakDestructible = function (d) {
    if (!d.alive) return;
    d.alive = false;
    G.world.removeCollider(d.col);
    if (d.mesh) { G.world.group.remove(d.mesh); G.world.broken.push(d.mesh); }
    const mats = G.world.mats;
    G.fx.debris(d.pos, d.mat === 'ceramic' ? mats.ceramic : mats.wood, d.type === 'urn' ? 10 : 12, d.type === 'urn' ? 0.12 : 0.2, 6);
    G.fx.dust(d.pos, null, 0x7a6a50, 6);
    G.sfx.breakObj(d.pos, d.mat);
    reopen(d);
    const mul = P.has('e_destroy') ? 2 : 1;
    if (d.explosive) {
      setTimeout(() => C.explode(d.pos.clone(), 5, C.scale(140), { src: 'explosion', hurtsPlayer: false }), 60);
      // barrels also hurt the player if close
      const dd = P.pos.distanceTo(d.pos);
      if (dd < 4) C.damagePlayer(25 * (1 - dd / 4), { src: 'explosion', pos: d.pos, cause: G.Blame.barrel(d) });
    } else if (Math.random() < 0.55) C.coins(Math.round(G.Run.income(U.randi(d.coins[0], d.coins[1]) * mul * (1 + C.area() * 0.08))), d.pos);
    G.game.run.destroyed++;
  };

  // ---------------- what the foes' blows leave behind ----------------
  // One rule for everyone they land on: s is a player's P.st or a mercenary's own (rooms2.js). cl: the share of its time that is left
  // (免疫), who: the foe's name. A foe's attacks raise a burning to 5 at most; a fire where you stand has no cap and cools when you leave
  // it (player.js placeFire). 免疫 on a slow, whoever lays it, is in C.wearStatus. None cuts short what is on you for longer already
  C.cleanseK = () => (P.has('d_cleanse') ? 0.4 : 1); // 免疫: the share of a status's time that is left of it
  C.layStatus = function (s, elem, cl, who) {
    if (elem === 'fire') { const lv = s.burn > 0 ? s.burnLv || 1 : 0; if (!lv) { s.burnMul = 1; s.placeT = undefined; } s.burnLv = Math.max(lv, Math.min(5, lv + 1)); s.burn = Math.max(s.burn || 0, 3 * cl); s.burnBy = who; }
    else if (elem === 'poison') { s.poisonStacks = Math.min(5, (s.poison > 0 ? s.poisonStacks || 0 : 0) + 1); s.poison = Math.max(s.poison || 0, 4 * cl); s.poisonBy = who; }
    else if (elem === 'shock') { s.shockLv = Math.min(3, (s.shock > 0 ? s.shockLv || 1 : 0) + 1); s.shock = Math.max(s.shock || 0, 0.6 * cl); }
    else if (elem === 'frost' || elem === 'web') { s.slowLv = Math.min(3, (s.slow > 0 ? s.slowLv || 1 : 0) + 1); s.slow = Math.max(s.slow || 0, 2.5); }
  };
  // how fast a slow leaves them
  C.slowK = (s) => Math.max(0.4, 0.7 - 0.1 * ((s.slowLv || 1) - 1));
  // Its time running out, and what burning and poison take. sdt: dt as it wears off (armour: sooner), cl as above, k: what each tick is
  // multiplied by, hit(kind, amount, s): deals it
  C.wearStatus = function (s, dt, sdt, cl, k, hit) {
    // (免疫: a slow wears off 2.5 times as fast; most are laid by a foe's own hand, not by a blow, where the rest are cut short)
    if (s.slow > 0) { s.slow -= sdt / cl; if (s.slow <= 0) s.slowLv = 0; }
    if (s.shock > 0) { s.shock -= sdt; if (s.shock <= 0) s.shockLv = 0; }
    if (s.shellSlow > 0) s.shellSlow -= sdt;
    // the ticks come every 0.5 s on the clock: what a frame runs past one is carried to the next (the same number of ticks at every frame
    // rate). A tick is dealt by what is still there at its moment in the frame: none at or after the moment a burn / poison runs out
    s.tick = (s.tick || 0) - dt;
    if (s.tick < -0.5) s.tick = 0; // (a long stall: one tick, not a burst of them)
    while (s.tick <= 0) {
      const worn = (dt + s.tick) * (sdt / Math.max(1e-9, dt)); // (how much of each has worn off by the tick's moment)
      s.tick += 0.5;
      const sc = (1 + 0.1 * (G.game.area - 1)) * k;
      if (s.burn - worn > 1e-6) hit('burn', 1.6 * sc * (s.burnMul || 1) * C.burnK(s.burnLv), s);
      if (s.poison - worn > 1e-6) hit('poison', 0.8 * sc * (s.poisonStacks || 1) * (s.poisonMul || 1), s);
    }
    if (s.burn > 0 && s.placeT !== undefined) { const now = G.game.time; if (now - s.placeT >= 1) { s.burnMul = 1; if (s.burnLv > 1 && now - (s.burnDn || 0) >= 0.5) { s.burnDn = now; s.burnLv--; } } } // (out of the fire: it cools)
    if (s.burn > 0) { s.burn -= sdt; if (s.burn <= 0) { s.burnMul = 1; s.burnLv = 0; s.placeT = undefined; s.burnBy = ''; } }
    if (s.poison > 0) { s.poison -= sdt; if (s.poison <= 0) { s.poisonStacks = 0; s.poisonBy = ''; s.poisonMul = 1; } }
  };
  // a slow a foe lays by its own hand (not by its blow's element) on an ally it goes for: t seconds. You: P.st.slow, at the blow itself
  C.slowAlly = (tgt, t) => { if (tgt && tgt.ally && tgt.ally.lay) tgt.ally.lay('slow', t); };
  // While a guardian or a great foe goes for the mercenary or a decoy it works with "the player" standing where that one is (bosses.js,
  // hunt.js). What it lays on "the player" by hand meanwhile is that one's: the mercenary's own (ally.st), or nobody's. What lands on you
  // all the same - a blast you are in - finds you where you stand, and marks you (asSelf). Gives back what ends it
  let as = null;
  C.standIn = function (at, ally) {
    const was = as, me = as = { pos: P.pos.clone(), vel: P.vel.clone(), st: P.st, blind: P.faBlind }, st = (ally && ally.st) || {};
    P.pos.copy(at); P.vel.set(0, 0, 0); P.st = st;
    return () => {
      as = was; P.pos.copy(me.pos); P.vel.copy(me.vel); P.st = me.st; P.faBlind = me.blind;
      if (ally && !ally.st && ally.lay) for (const k of ['slow', 'shock']) if (st[k] > 0) ally.lay(k, st[k]); // (another player's mercenary: worn on their page)
    };
  };
  C.asSelf = function (fn) {
    if (!as) return fn();
    const me = as, pos = P.pos.clone(), vel = P.vel.clone(), st = P.st, blind = P.faBlind;
    as = null; P.pos.copy(me.pos); P.vel.copy(me.vel); P.st = me.st; P.faBlind = me.blind;
    try { return fn(); } finally { me.pos.copy(P.pos); me.vel.copy(P.vel); me.st = P.st; me.blind = P.faBlind; as = me; P.pos.copy(pos); P.vel.copy(vel); P.st = st; P.faBlind = blind; }
  };

  // ---------------- damage to player ----------------
  C.ENEMY_DMG = 1.25; // tuned for a player wearing armour (defence)
  C.defMul = (def) => 100 / (100 + Math.max(0, def || 0));
  C.damagePlayer = function hurt(amount, info) {
    if (as) return C.asSelf(() => hurt.call(C, amount, info));
    if (!P || P.dead || (G.game.state !== 'playing' && G.game.state !== 'inv')) return 0;
    info = info || {};
    if (G.game._warming) return 0; // (the area still being made ready behind the black: a shared game goes on meanwhile where it is ready - game.js enterArea)
    if (P.invulnT > 0 || (G.game.dev && G.game.dev.god) || (G.Lobby && G.Lobby.active)) return 0; // (the hall of descent hurts nobody: lobby.js)
    if (P.rewinding) return 0; // (巻き戻し's way back: nothing reaches you - no blow, shot, blast, ground, fall or status: rewind.js)
    if (G.Arrival && G.Arrival.safe()) return 0; // (nor the lift chamber, before its threshold is once crossed: arrival.js)
    if (G.Shrine && G.Shrine.blockHurt(info)) return 0; // (a foe of the trial, the shrine's veil between it and you: shrine.js)
    if (G.Classes && G.Classes.parry(amount, info)) return 0; // 見切り (剣士): parried
    // info.fixed: an exact share of max HP (the last guardian's gravity crash): no scaling, defence, armour or dodge; shields and guard buffs still count.
    // A fall into the void (src 'fall') is fixed and more: straight off the HP, past the overshield, the guard, the shield and the caps below
    const fall = info.src === 'fall';
    if (fall) info.fixed = true;
    const bl = (G.Blame.last = G.Blame.of(info, info.src || 'melee')); // (whose it is and what: blame.js. Kept for the reaction it sets off)
    const land = []; // (what its element leaves on you: only if nothing stops it outright, below)
    if (!info.fixed) {
      amount *= 1 + G.Toll.dmg(info); // (what boons do to the foes' blows: data_buffs.js)
      if (G.game.enrage && G.game.enrage.lv && info.src !== 'fall' && info.src !== 'dot') amount *= G.game.enrage.dmg; // a fight that drags on (see game.js updateEnrage)
      // defence (from armour) is its own reduction, applied before the percentage ones
      amount *= C.ENEMY_DMG * C.defMul(P.stats.defense);
      // an element on the blow: resistance, the element left on you, a reaction (element.js); 脆化 on you makes everything land harder
      const atkEl = info.el || (info.src !== 'dot' && info.src !== 'react' && info.src !== 'fall' && info.attacker && info.attacker.elAtk) || null;
      if (atkEl && G.Elem) amount *= G.Elem.onPlayerHit(atkEl, land);
      if (P.elBrittle > 0 || land.brittle) amount *= 1.15;
      if (G.Classes && G.Classes.allyGuard()) amount *= 0.75;
    }
    // (info.rawK: how many times larger a blow counts where it is sent back - one who strikes on another scale than the foes do)
    const rawK = info.rawK || 1;
    if (!fall && P.temps.has('ult_bastion')) G.abilities.bastTook = (G.abilities.bastTook || 0) + amount * rawK; // (不屈の城塞: what it stood up to, given back by its last blow - skillcast_t.js)
    const ctx = { amount, red: 0, src: info.src || 'melee', attacker: info.attacker, elem: info.elem, fixed: !!info.fixed, tick: !!info.tick }; // (fixed: nothing takes any off it; tick: the ground you stand on, again and again)
    G.buffs.emit('preDamaged', ctx);
    if (ctx.block) return 0;
    // (what stops it by being used up, and what is paid for it: only once every boon has had its say, whatever order they were taken in)
    if (ctx.stop) { ctx.stop(); return 0; }
    if (ctx.pay > 0) G.game.run.coins -= ctx.pay;
    for (const f of land) f();
    if (P.pileState === 'charge') ctx.red += 0.3; // (the pile driver's wind-up: 30% less taken)
    let armor = info.fixed ? 0 : U.clamp(P.stats.armor + ctx.red, -1, 0.85);
    const iron = !info.fixed && G.Classes ? G.Classes.ironRed() : 0; // 鉄壁 (重装兵): its own factor, the total still at most 85%
    if (iron > 0) armor = Math.min(0.85, 1 - (1 - armor) * (1 - iron));
    const press = !info.fixed && G.ArmorSet ? G.ArmorSet.red() : 0; // (four of 板金: its own factor too, under the same 85%)
    if (press > 0) armor = Math.min(0.85, 1 - (1 - armor) * (1 - press));
    const jet = !info.fixed && G.Para ? G.Para.takenK() : 1; // (空挺兵: more in the air, less under 空中装甲 / 緊急噴射)
    if (jet !== 1) armor = Math.min(0.85, 1 - (1 - armor) * jet);
    const ride = !info.fixed && G.Bike ? G.Bike.taken() : 1; // (二輪兵: less on the machine)
    if (ride !== 1) armor = Math.min(0.85, 1 - (1 - armor) * ride);
    let dmg = amount * (1 - armor);
    // (what the guard took counts as damage taken too: the run's figure, and each one's on the team's board. So does the shield's: classes.js)
    if (G.weapons.guardAbsorb && !fall) { const d0 = dmg; dmg = G.weapons.guardAbsorb(dmg, info); if (d0 > dmg && G.game.run) G.game.run.dmgTaken = (G.game.run.dmgTaken || 0) + (d0 - dmg); }
    if (G.Bike && !fall) { const d0 = dmg; dmg = G.Bike.absorb(dmg, info); if (d0 > dmg && G.game.run) G.game.run.dmgTaken = (G.game.run.dmgTaken || 0) + (d0 - dmg); } // (ウィリー)
    if (G.EngRobot && !fall) dmg = G.EngRobot.absorb(dmg, info); // (作業用ロボット: it is the machine that is struck)
    if (G.Classes && !fall) dmg = G.Classes.shieldAbsorb(dmg, info); // 防弾盾 (重装兵): the shield raised with the sights
    if (P.has('d_iron') && !fall) dmg = Math.min(dmg, P.stats.maxHp * 0.25);
    // 生贄: the foes around you take the blow instead (x3: their health runs on a bigger scale). Nobody there to take it: it is yours
    if (dmg > 0 && P.temps.has('sk_scale') && G.abilities.scale && !fall) {
      const A = G.abilities, r = A.scale.r, foes = G.enemies.inRadius(P.pos, r).filter((e) => e.alive && !e.ally).slice(0, 3);
      if (foes.length) {
        for (const e of foes) { G.fx.beam(P.chestPos(), e.centerPos(), 0xffe090, 0.05, 0.25); C.damageEnemy(e, dmg * 3 * rawK, { src: 'skill', sk: 'sk_scale', proc: true, noMarker: true }); }
        if (A.scale.heal) C.heal(dmg * 0.06, true);
        G.fx.ring(P.pos.clone().setY(P.pos.y + 1), 1, 0xffe090, 0.25);
        return 0;
      }
    }
    if (dmg > 0 && P.temps.has('ambrosia') && !fall) setTimeout(() => { if (!P.dead) C.heal(dmg * 0.5, true); }, 0); // (神酒)
    if (dmg <= 0) return 0;
    if (G.Classes && !info.fixed) G.Classes.onHurt();
    if (G.ArmorSet) G.ArmorSet.onHurt(ctx.src);
    let osHit = 0;
    // (info.osK: how much harder it bites into the overshield than into the health; osP 1: past it, 2: six tenths of it go through)
    if (P.os > 0 && !fall && info.osP !== 1) {
      const k = info.osK || 1, can = dmg * k; osHit = Math.min(P.os, can); P.os -= osHit; C.spendOs(osHit);
      dmg = can > osHit ? dmg - osHit / k : info.osP === 2 ? dmg * 0.6 : 0;
    }
    // lethal-blow protection (buffs: 踏みとどまり / 不死身): from high HP a single hit can't kill you outright
    const und = P.has('d_undying');
    if ((und || P.has('d_grit')) && dmg >= P.hp && P.hp >= P.stats.maxHp * (und ? 0.5 : 0.6) && G.game.time - (P.lastGuardT ?? -99) > (und ? 30 : 45)) {
      dmg = Math.max(0, P.hp - 1); P.lastGuardT = G.game.time; P.invulnT = Math.max(P.invulnT || 0, 0.8);
      G.ui.toast('💢 致命の一撃を耐えた！', 'warn'); G.sfx.heartbeat(1);
    }
    if (G.Classes) dmg = G.Classes.lethal(dmg); // 不屈 (重装兵): before a soul lantern
    if (P.temps.has('ult_bastion') && G.PStatus && G.PStatus.guardHit) G.PStatus.guardHit(amount, dmg + osHit);
    const atk = info.attacker;
    if (atk && atk.alive && atk.isEnemy) {
      if (P.temps.has('ult_bastion') && G.abilities.skm('ult_bastion').x_thorns) C.damageEnemy(atk, amount * 2 * rawK, { src: 'skill', ult: true, sk: 'ult_bastion', proc: true, noBuffs: true });
      if (P.temps.has('thornarmor') && ctx.src === 'melee') C.damageEnemy(atk, amount * rawK * (G.abilities.skm('thornarmor').x_reflect ? 2 : 1) * G.abilities.effK(P.skills.find((s) => s && s.id === 'thornarmor')), { src: 'skill', sk: 'thornarmor', proc: true, noBuffs: true });
    }
    P.hp -= dmg;
    if (G.Inv && G.Inv.wear && !G.game.bout && ctx.src !== 'dot' && ctx.src !== 'fall') G.Inv.wear(P, dmg + osHit); // worn armour takes the hit
    P.lastHurtT = G.game.time;
    G.game.run.dmgTaken += dmg + osHit;
    G.game.areaDamage += dmg + osHit;
    G.ui.damageFlash(Math.min(1, (dmg + osHit) / 30), info.pos || (info.attacker && info.attacker.pos));
    G.sfx.hurt(dmg + osHit);
    P.addShake(Math.min(0.6, 0.15 + (dmg + osHit) / 60), info.pos || (info.attacker && info.attacker.pos) || null); // (knocked away from what struck)
    P.hurtKick = Math.min(1, (dmg + osHit) / 25);
    C.layStatus(P.st, info.elem, C.cleanseK(), bl.who);
    G.game.lastCause = G.Blame.say(bl.who, bl.what); // (info.cause: a place or a state - 溶岩, 炎上, 剣山 ...)
    G.RunLog.hurt(bl.who, bl.what, dmg + osHit, P.hp, ctx.src);
    G.buffs.emit('onDamaged', { amount: dmg + osHit, raw: amount * rawK, src: ctx.src, attacker: info.attacker });
    if (P.hp <= 0) P.onLethal();
    return dmg;
  };

  // ---------------- projectiles ----------------
  const projMeshes = {};
  // the materials of the shots' own stuff (gfx.js shotGeo names them in m), each made once; the mine's lamp is the area's own (in the
  // blue depths the area's materials are a wrapped copy, world.js G.Blue.mats, and the lamp keeps its warm light), the rest the world's
  const PMAT_DEF = {
    silk: { color: 0xcfccc0, emissive: 0x161614, roughness: 0.55, transparent: true, opacity: 0.6, depthWrite: false },
    slime: { color: 0xbab5a2, emissive: 0x121210, roughness: 0.12, transparent: true, opacity: 0.8 },
    spit: { color: 0x4a4626, emissive: 0x0e0e04, roughness: 0.12, transparent: true, opacity: 0.94 },
    acid: { color: 0x9aa83a, emissive: 0x1a2004, roughness: 0.06, transparent: true, opacity: 0.6, depthWrite: false },
    acidB: { color: 0xd4dc96, emissive: 0x1a2004, roughness: 0.04, transparent: true, opacity: 0.45, depthWrite: false },
    sporeSac: { color: 0x4a4630, emissive: 0x0a0a04, roughness: 0.92 },
    sporeDust: { color: 0x5e5a46, emissive: 0x0c0c08, roughness: 1, metalness: 0 },
    edge: { color: 0x8c8a84, roughness: 0.32, metalness: 0.85 },
    ember: { color: 0x2a1a12, emissive: 0x801800, emissiveIntensity: 0.9, roughness: 0.9 },
  };
  const pmats = {};
  const pmat = (m, mats) => m.isMaterial ? m : m === 'lamp' ? (Object.getPrototypeOf(mats).glow || mats.glow) : PMAT_DEF[m] ? (pmats[m] || (pmats[m] = new THREE.MeshStandardMaterial(PMAT_DEF[m]))) : mats[m] || mats.iron;
  const SG_OWN = { icespear: 1, rock: 1, bigfire: 1 };   // (shaped in gfx.js too, but put together below: the ice's own ice, the stone's spin, the fire about its core)
  // (a ball of water, pulled about: 1 from its middle, give or take a sixth)
  let wG = null;
  function waterG() {
    if (wG) return wG;
    const s = new THREE.SphereGeometry(1, 26, 18), p = s.attributes.position, v = V();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + 0.09 * Math.sin(v.x * 3.1 + 1.3) * Math.cos(v.y * 2.7) + 0.08 * Math.sin(v.z * 3.7 - v.y * 1.9 + 0.6)); p.setXYZ(i, v.x, v.y, v.z); }
    s.computeVertexNormals(); wG = G.GFX && G.GFX.Geo && G.GFX.Geo.weld ? G.GFX.Geo.weld(s) : s; wG.userData.shared = true; return wG;
  }
  function projMesh(kind) {
    const pool = projMeshes[kind] || (projMeshes[kind] = []);
    const m = pool.pop();
    if (m) { m.visible = true; return m; }
    const mats = G.world.mats;
    const PG = G.Props.PG;
    let g;
    if (kind.startsWith('gl_')) { g = G.GrenFX.build(kind.slice(3)); g.userData.kind = kind; G.scene.add(g); return g; } // a throwable's own model
    if (kind === 'flare' && G.vfx.flareProj) { g = G.vfx.flareProj(); g.userData.kind = kind; G.scene.add(g); return g; } // 支援砲撃's flare, lit (vfx.js)
    const add = (geo, mat, sx, sy, sz, x, y, z, rx, ry, rz) => { const mm = new THREE.Mesh(geo, mat); mm.scale.set(sx, sy, sz); mm.position.set(x || 0, y || 0, z || 0); mm.rotation.set(rx || 0, ry || 0, rz || 0); g.add(mm); return mm; };
    g = new THREE.Group();
    const glow = (c, s) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: G.fx.tone ? G.fx.tone(c) : c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); sp.scale.setScalar(s); g.add(sp); return sp; };
    // (the shots that are things - a rocket, a shell, an arrow, a nail, a harpoon, a spear, a boulder - are shaped in gfx.js shotGeo;
    // their glows are as they were. Without those shapes, the rods and cones below)
    const SG = !SG_OWN[kind] && G.GFX && G.GFX.shotGeo ? G.GFX.shotGeo(kind) : null;
    if (SG) {
      for (const q of SG) { const mm = add(q.g, pmat(q.m, mats), 1, 1, 1); mm.castShadow = true; } if (SG.roll) g.userData.roll = SG.roll; // (one that tumbles on its way, so fast)
      if (kind === 'rocket') glow(0xffa050, 0.6).position.z = 0.35; else if (kind === 'pa_rocket') glow(0xffa050, 0.34).position.z = 0.36; else if (kind === 'pa_missile') glow(0xffa858, 0.2).position.z = 0.27; else if (kind === 'minirocket') glow(0xffa858, 0.3).position.z = 0.16; else if (kind === 'spear') (g.userData.halo = glow(0xffe0a0, 0.5)).position.z = -1;
      else if (kind === 'acid') { const rim = new THREE.Mesh(SG[0].g, G.vfx.shellMat(0x56621c, 0x76862a, 'ice')); rim.scale.setScalar(1.02); g.add(rim); glow(0x9ad040, 0.45); } // (only its rim glows, faintly)
      else if (kind === 'sickle') glow(0xff8030, 0.5);
      g.userData.kind = kind; G.scene.add(g); return g;
    }
    switch (kind) {
      case 'rocket': add(PG.cyl8, mats.iron, 0.07, 0.6, 0.07, 0, 0, 0, Math.PI / 2); add(PG.cone, mats.iron, 0.07, 0.18, 0.07, 0, 0, -0.38, -Math.PI / 2); glow(0xffa050, 0.6).position.z = 0.35; break;
      case 'grenade': add(PG.sph, mats.iron, 0.09, 0.11, 0.09); add(PG.cyl8, mats.brass, 0.03, 0.05, 0.03, 0, 0.11, 0); break;
      case 'bottle': add(PG.cyl8, mats.water, 0.07, 0.2, 0.07); add(PG.cyl8, mats.cloth2, 0.025, 0.1, 0.025, 0, 0.14, 0); glow(0xff9040, 0.3).position.y = 0.2; break;
      case 'dyna': for (let i = 0; i < 3; i++) add(PG.cyl8, mats.ceramic, 0.035, 0.25, 0.035, (i - 1) * 0.07, 0, 0); break;
      case 'mine': add(C.mineGeo(), mats.iron, 0.2, 0.2, 0.2); add(PG.sph, Object.getPrototypeOf(mats).glow || mats.glow, 0.03, 0.03, 0.03, 0, 0.04, 0); break; // (your own mine keeps its warm lamp in the blue depths: the area's materials are a wrapped copy there, world.js G.Blue.mats)
      case 'bolt': case 'arrow': add(PG.box, mats.woodDark, 0.025, 0.025, 0.7); add(PG.cone, mats.iron, 0.03, 0.1, 0.03, 0, 0, -0.38, -Math.PI / 2); add(PG.box, mats.cloth2, 0.005, 0.06, 0.12, 0, 0, 0.3); break;
      case 'sblade': { const b = add(PG.oct3, new THREE.MeshStandardMaterial({ color: 0xe0e8ff, metalness: 1, roughness: 0.18, emissive: 0x5068a8, emissiveIntensity: 0.8 }), 0.13, 0.035, 0.8); b.castShadow = true; glow(0x7088d8, 0.42); break; } // (剣舞's blades sent off: skillcast_t.js)
      case 'phoenix': g.add(G.vfx.fireWings()); glow(0xff7a20, 3.4).material.opacity = 0.16; break; // (鳳凰's last blow: skillcast_d.js, its nose to +z)
      case 'nail': add(PG.box, mats.iron, 0.012, 0.012, 0.12); break;
      case 'harpoon': add(PG.box, mats.iron, 0.03, 0.03, 1.0); add(PG.cone, mats.iron, 0.06, 0.2, 0.06, 0, 0, -0.55, -Math.PI / 2); break;
      case 'sickle': { if (!C._sickGeo) C._sickGeo = new THREE.TorusGeometry(0.42, 0.06, 4, 14, Math.PI * 1.25); const b = new THREE.Mesh(C._sickGeo, mats.iron); g.add(b); add(PG.box, mats.woodDark, 0.05, 0.42, 0.05, 0.42, -0.2, 0); glow(0xff8030, 0.5); break; } // (the scarecrow's: spun as it flies)
      case 'spear': add(PG.cyl8, mats.woodDark, 0.03, 1.8, 0.03, 0, 0, 0, Math.PI / 2); add(PG.cone, mats.iron, 0.07, 0.35, 0.07, 0, 0, -1.05, -Math.PI / 2); (g.userData.halo = glow(0xffe0a0, 0.5)).position.z = -1; break;
      // the magic ones: a body you can see (boiling fire, a fresnel shell, a crystal) inside the glow; the hit size is SHOT_VIS below
      case 'icespear': { // a crystal of ice (gfx.js shotGeo): clear pale ice about a white core, its edges and cracks catching blue light
        const IG = G.GFX && G.GFX.shotGeo ? G.GFX.shotGeo('icespear') : null, ice = new THREE.MeshStandardMaterial({ color: 0x9cb8cc, emissive: 0x1a3046, emissiveIntensity: 0.8, roughness: 0.04, metalness: 0.15, transparent: true, opacity: 0.58, depthWrite: false });
        if (IG) { add(IG[1].g, new THREE.MeshBasicMaterial({ color: 0xf2f8fc }), 1, 1, 1); add(IG[0].g, ice, 1, 1, 1); const rim = new THREE.Mesh(IG[0].g, G.vfx.shellMat(0x5c7c94, 0xd0dee8, 'ice')); rim.scale.setScalar(1.015); g.add(rim); glow(0xa8c8dc, 0.55); break; }
        add(PG.oct3, new THREE.MeshStandardMaterial({ color: 0xd4e0e8, emissive: 0x2a3e4a, emissiveIntensity: 0.8, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.9 }), 0.14, 0.14, 1.0); add(PG.oct3, new THREE.MeshBasicMaterial({ color: 0xffffff }), 0.05, 0.05, 0.7); glow(0xbfe8ff, 1.0); break; }
      case 'orb': { const sh = new THREE.Mesh(G.vfx.geo.sph, G.vfx.shellMat(0x6a5e68, 0xb0a4ac, 'energy')); sh.scale.setScalar(0.32); g.add(sh); add(PG.sph, new THREE.MeshBasicMaterial({ color: 0x9a8e96 }), 0.12, 0.12, 0.12); glow(0xc070ff, 0.5); break; }
      case 'soul': { const sh = new THREE.Mesh(G.vfx.geo.sph, G.vfx.shellMat(0x6ab8ff, 0xe0f4ff, 'energy')); sh.scale.setScalar(0.28); g.add(sh); add(PG.sph, new THREE.MeshBasicMaterial({ color: 0x8a96a2 }), 0.1, 0.1, 0.1); glow(0x9fd8ff, 0.4); break; }
      case 'fireball': { const fb = G.vfx.flameBall(); fb.scale.setScalar(0.4); g.add(fb); glow(0x6a2a0a, 1.7); break; } // (the fire that was in the hand; the air lit a little round it)
      case 'bigfire': { const BG = G.GFX && G.GFX.shotGeo ? G.GFX.shotGeo('bigfire') : null; if (BG) add(BG[0].g, pmat('ember', mats), 1, 1, 1); else add(PG.dode, pmat('ember', mats), 0.55, 0.55, 0.55); const fb = new THREE.Mesh(G.vfx.geo.sph, G.vfx.fireMat()); fb.scale.setScalar(0.95); g.add(fb); glow(0xff7a20, 2.6); glow(0xffe0a0, 0.9); break; }
      case 'spit': add(PG.sph, new THREE.MeshStandardMaterial({ color: 0x4e5420, emissive: 0x141800, roughness: 0.2 }), 0.14, 0.14, 0.14); break;
      case 'acid': add(PG.sph, new THREE.MeshStandardMaterial({ color: 0x5c6224, emissive: 0x1c2200, roughness: 0.2 }), 0.3, 0.3, 0.3); glow(0x9ad040, 0.8); break;
      case 'web': add(PG.sph, new THREE.MeshStandardMaterial({ color: 0xe8e8e0, roughness: 0.9 }), 0.16, 0.16, 0.16); break;
      case 'spore': add(PG.sph, new THREE.MeshStandardMaterial({ color: 0x8aa040, emissive: 0x1a2a00, roughness: 0.9, transparent: true, opacity: 0.8 }), 0.25, 0.25, 0.25); break;
      case 'boulder': add(PG.dode, mats.rock, 0.6, 0.55, 0.6); break;
      case 'rock': { const sp = new THREE.Group(); g.add(sp); g.userData.spin = sp; const RG = G.GFX && G.GFX.shotGeo ? G.GFX.shotGeo('rock') : null; if (RG) sp.add(new THREE.Mesh(RG[0].g, mats.rock)); else { const st = new THREE.Mesh(PG.dode, mats.rock); st.scale.setScalar(0.26); sp.add(st); } break; } // a tumbling stone: scale = the held one, radius = what hits
      case 'frostorb': { const sh = new THREE.Mesh(G.vfx.geo.sph, G.vfx.shellMat(0x9ad8ff, 0xffffff, 'ice')); sh.scale.setScalar(0.38); g.add(sh); add(PG.oct3, new THREE.MeshBasicMaterial({ color: 0xe8f8ff }), 0.14, 0.14, 0.14); glow(0xbfe8ff, 1.0); break; }
      case 'waterorb': { // (a lump of water that rolls and slops as it goes: no round bubble, no light of its own)
        const w = new THREE.Group(), wm = new THREE.MeshStandardMaterial({ color: 0x5b8296, emissive: 0x081820, roughness: 0.04, metalness: 0.05, transparent: true, opacity: 0.84 }), a = new THREE.Mesh(waterG(), wm), b = new THREE.Mesh(waterG(), G.vfx.shellMat(0x1c323c, 0x7c929c, 'energy'));
        w.scale.setScalar(0.24); w.add(a, b); b.scale.setScalar(1.03); g.add(w); g.userData.slop = w; break; }
      case 'darkorb': { add(PG.sph, new THREE.MeshBasicMaterial({ color: 0x0a0410 }), 0.24, 0.24, 0.24); const sh = new THREE.Mesh(G.vfx.geo.sph, G.vfx.shellMat(0x4a3e4a, 0x9a8c96, 'spiral')); sh.scale.setScalar(0.34); g.add(sh); glow(0x6a5a6a, 0.8); break; }
      default: glow(0xffffff, 0.4);
    }
    g.userData.kind = kind;
    G.scene.add(g);
    return g;
  }
  // a shot's own model to hold in the hand (castanim_hold.js): one of its own, never given back to the shots
  C.shotModel = (kind) => { const m = projMesh(kind); if (m.parent) m.parent.remove(m); if (m.userData.halo) m.userData.halo.visible = false; return m; };
  function releaseMesh(m) { m.visible = false; (projMeshes[m.userData.kind] = projMeshes[m.userData.kind] || []).push(m); }
  // a guardian falls: its shots, fields and anything it still had queued vanish with it
  C.purgeHostile = function () {
    C.muteHostileUntil = G.game.time + 4;
    for (let i = C.projectiles.length - 1; i >= 0; i--) { const p = C.projectiles[i]; if (p.owner !== 'player') { releaseMesh(p.mesh); C.projectiles.splice(i, 1); } }
    for (let i = C.zones.length - 1; i >= 0; i--) { const z = C.zones[i]; if (z.enemy) { if (z.pos) G.fx.smoke(z.pos.clone().setY(z.pos.y + 0.3), 4, 1, 0x1a1412, 1, 1); G.vfx.zoneEnd(z); C.zones.splice(i, 1); } }
  };
  // one guardian of a group falls (multiboss.js): only its own shots and fields go, the others' stay (and nothing is muted)
  C.purgeWhere = function (fn) {
    for (let i = C.projectiles.length - 1; i >= 0; i--) { const p = C.projectiles[i]; if (p.owner !== 'player' && fn(p)) { releaseMesh(p.mesh); C.projectiles.splice(i, 1); } }
    for (let i = C.zones.length - 1; i >= 0; i--) { const z = C.zones[i]; if (z.enemy && fn(z)) { if (z.pos) G.fx.smoke(z.pos.clone().setY(z.pos.y + 0.3), 4, 1, 0x1a1412, 1, 1); G.vfx.zoneEnd(z); C.zones.splice(i, 1); } }
  };
  // can the pile shockwave reach this foe? (a wall in between blocks it; checked low and high so a waist-high ledge doesn't)
  C.pileLos = function (pos, e) {
    const w = G.world; if (!w || !w.los) return true;
    const a = pos.clone(); a.y += 0.5;
    const c = e.centerPos ? e.centerPos() : e.pos.clone().setY(e.pos.y + 1);
    return w.los(a, c) || w.los(a.clone().setY(a.y + 1.2), c.clone().setY(Math.max(c.y, e.pos.y + (e.height || 1.6))));
  };
  // whether nothing stands between a and the body of e: its middle, or near its top (a waist-high ledge hides nobody). For your blows that take
  // in what is beside their line (the flamethrower, the waves of a melee weapon)
  C.openTo = function (a, e) { const w = G.world, c = e.centerPos(); return w.los(a, c) || w.los(a, V(c.x, Math.max(c.y, e.pos.y + (e.height || 1.6) * 0.9), c.z)); };
  // A gun's round that follows (追尾: weapons.js fireProjectile, 流星 and 黄金の長弓). seekFoe: the foe nearest the line from from along dir,
  // within deg degrees of it, no farther than r, nothing in between
  C.seekFoe = function (from, dir, deg, r) {
    const l = [], least = Math.cos(deg * Math.PI / 180);
    for (const e of G.enemies.list) {
      if (!e.alive || e.ally || e.burrowed || e.untargetable || e.unseen) continue;
      const c = e.centerPos(), d = c.distanceTo(from), k = d > 0.01 ? ((c.x - from.x) * dir.x + (c.y - from.y) * dir.y + (c.z - from.z) * dir.z) / d : 1;
      if (d <= r && k >= least) l.push([k, e, c]);
    }
    l.sort((a, b) => b[0] - a[0]);
    const f = l.find((x) => G.world.los(from, x[2])); return f ? f[1] : null;
  };
  // Its heading turned towards its foe by at most p.seek radians a second; its speed stays. Not while a wall is between the two. Past its
  // foe it flies straight on; if the foe falls first it goes over to another ahead of it, once
  const _sk = V();
  function seekTurn(p, dt) {
    const sp = p.vel.length(); if (!(sp > 0)) return;
    if (!p.target || !p.target.alive) {
      p.target = p.sought ? null : C.seekFoe(p.pos, _sk.copy(p.vel).divideScalar(sp), 45, 30); p.sought = true; p.seeT = 0;
      if (!p.target) { p.seek = 0; return; }
    }
    const c = p.target.centerPos(), to = _sk.subVectors(c, p.pos), d = to.length(); if (d < 0.05) return;
    to.divideScalar(d);
    const v = p.vel.divideScalar(sp), cs = Math.max(-1, Math.min(1, v.dot(to)));
    if (cs < 0) { p.seek = 0; v.multiplyScalar(sp); return; }
    if ((p.seeT = (p.seeT || 0) - dt) <= 0) { p.seeT = 0.1; p.seen = G.world.los(p.pos, c); }
    if (p.seen) {
      const an = Math.acos(cs), st = p.seek * dt;
      if (an <= st || an < 1e-4) v.copy(to); else { const s = Math.sin(an); v.multiplyScalar(Math.sin(an - st) / s).addScaledVector(to, Math.sin(st) / s).normalize(); }
    }
    v.multiplyScalar(sp);
  }
  C.seekTurn = seekTurn;
  C.spawnProjectile = function (o) {
    if (o.owner === 'enemy' && G.game.time < (C.muteHostileUntil || 0)) return Object.assign({}, o, { dead: true });
    if (o.owner === 'enemy') G.Blame.mark(o, o.attacker || G.Blame.actor);
    const p = Object.assign({ grav: 0, life: 6, radius: 0.15, pierce: 0, hit: new Set(), t: 0 }, o);
    p.pos = o.pos.clone(); p.vel = o.vel.clone();
    if (p.grav && (p.owner === 'player' || p.owner === 'remote')) p.grav *= G.gravK(); // (what players throw and shoot; what the foes throw is thrown to land where it is told to)
    if (C.curSk && p.owner === 'player') {
      p.info = Object.assign({}, p.info || {}); if (!p.info.sk) p.info.sk = C.curSk;
      for (const k of ['onDetonate', 'onHitEnemy', 'onEnd']) if (p[k]) p[k] = G.abilities.withSk(p.info.sk, p[k]);
    }
    if (p.owner === 'player' && G.RunLog.cur) p.info = Object.assign({ rk: G.RunLog.cur }, p.info || {}); // (sent off by a boon, or scattered by a throwable: its blows count there - runlog.js)
    p.mesh = projMesh(o.look || o.kind); if (p.mesh.userData.halo) p.mesh.userData.halo.visible = p.owner === 'enemy';   // (the light at a spear's head: only on one that comes at you)
    p.mesh.position.copy(p.pos);
    // a shot thrown from the hand (castanim.js visFrom, while a held throw is let go): drawn from where the hand lets go on the screen and
    // carried onto its own way over its first moments (visStep). Only the drawing: where it is, and what it hits, are p.pos as ever
    // (how far behind the hand, along the line of sight, its drawn start is: a long thing - a spear, a stake - further, so that the whole
    // of it lies ahead of the eye; and how small a ball of fire or water is drawn as it leaves the hand, growing to its own size)
    if (p.mesh.userData.visS) { p.mesh.scale.setScalar(1); p.mesh.userData.visS = false; }
    if (p.swell > 1) { p.mesh.scale.setScalar(p.swell); p.mesh.userData.visS = true; } // (one held to gather is larger: skillcast.js)
    // a throwable's own model drawn smaller (the little ones a blast scatters: lookS); set every time, the models being used again
    if (typeof o.look === 'string' && o.look.startsWith('gl_')) p.mesh.scale.setScalar(o.lookS || 1);
    // (the shots with a point are shaped with it to -z, and an object's lookAt turns its +z to where it looks: they flew point last.
    // Turned the other way round, they fly point first; by the shape drawn, so a foe's, yours and a friend's fly alike)
    p.headFwd = NOSE_FWD[p.mesh.userData.kind] !== undefined;
    if (p.owner === 'player' && G.CastAnim && G.CastAnim.visFrom) {
      const vk = VIS_K[p.kind] || VIS_K.def, vf = G.CastAnim.visFrom(vk[0]);
      if (vf) {
        p.vis = { off: vf.sub(p.pos), T: G.CastAnim.VIS_T || 0.12, s0: vk[1] }; p.mesh.position.add(p.vis.off);
        if (vk[1] < 1) { p.mesh.scale.setScalar(vk[1] * (p.swell || 1)); p.mesh.userData.visS = true; }
        if (p.vel.lengthSq() > 0.01) { const fl = p.headFwd ? -1 : 1; p.mesh.lookAt(p.mesh.position.x + p.vel.x * fl, p.mesh.position.y + p.vel.y * fl, p.mesh.position.z + p.vel.z * fl); }
      }
    }
    C.projectiles.push(p);
    return p;
  };
  // the shapes that have a point (gfx.js shotGeo, and the rods of projMesh), all with it to -z: the number is how much of the drawn
  // shape lies ahead of its middle less how deep its point goes in when it sticks in a wall (the middle is where it met the wall: the
  // drawing is drawn back by this along its own length, so that only the point is in; a nail goes in nearly to its head)
  const NOSE_FWD = { rocket: 0, pa_missile: 0, pa_rocket: 0, pa_bomb: 0, minirocket: 0, grenade: 0, icespear: 0, web: 0, spit: 0, acid: 0, bolt: 0.31, arrow: 0.31, nail: -0.035, fpknife: 0.24, harpoon: 0.42, spear: 1.0 };
  // the drawn way of a shot off the hand (spawnProjectile): from the hand, onto its own way, smoothly (at its own speed from the first)
  const VIS_K = { spear: [1.6, 1], harpoon: [1.25, 1], icespear: [1.5, 0.75], fireball: [1.15, 0.3], waterorb: [1.0, 0.45], darkorb: [1.0, 0.45], mine: [1.5, 0.45], def: [0.9, 1] };
  function visStep(p) {
    const k = p.t / p.vis.T;
    if (k >= 1 || p.stuck) { visEnd(p); return; }
    const e = k * k * (3 - 2 * k);
    p.mesh.position.addScaledVector(p.vis.off, 1 - e);
    if (p.mesh.userData.visS) p.mesh.scale.setScalar((p.vis.s0 + (1 - p.vis.s0) * e) * (p.swell || 1));
  }
  function visEnd(p) { p.vis = null; if (p.mesh.userData.visS) { p.mesh.scale.setScalar(p.swell || 1); p.mesh.userData.visS = p.swell > 1; } }
  function trail(p, dt) {
    if (p.look) { if (!(G.ParaFx && G.ParaFx.trail(p, dt))) G.GrenFX.trail(p, dt); return; } // (空挺兵's: parafx.js)
    const pos = p.vis ? p.mesh.position : p.pos;   // (what it sheds is shed where it is seen)
    // a player's projectile with an element leaves a trail of its colour
    if (p.owner === 'player' && p.info && p.info.el && G.Elem && G.Elem.BY[p.info.el] && Math.random() < 0.8) { const c = G.fx.tone ? G.fx.tone(G.Elem.BY[p.info.el].hex) : new THREE.Color(G.Elem.BY[p.info.el].hex); G.fx.add.spawn(pos.x, pos.y, pos.z, U.rand(-0.3, 0.3), U.rand(-0.3, 0.3), U.rand(-0.3, 0.3), 0.32, 0.22, 0.02, c.r, c.g, c.b, 0.9, 0, 1); }
    switch (p.kind) {
      case 'rocket': G.fx.norm.spawn(pos.x, pos.y, pos.z, U.rand(-0.3, 0.3), U.rand(0, 0.5), U.rand(-0.3, 0.3), 1.2, 0.2, 1.0, 0.5, 0.48, 0.45, 0.5, -0.3, 1); G.fx.flame.spawn(pos.x, pos.y, pos.z, 0, 0, 0, 0.08, 0.35, 0.1, 1.5, 0.9, 0.4, 1, 0, 0); break;
      case 'minirocket': { // (a thin line of smoke unbroken at its speed, the flame of its nozzle)
        const n = Math.min(4, Math.max(1, Math.round(p.vel.length() * dt / 0.45))); for (let i = 0; i < n; i++) { const b = -dt * i / n - 0.004; G.fx.norm.spawn(pos.x + p.vel.x * b, pos.y + p.vel.y * b, pos.z + p.vel.z * b, U.rand(-0.15, 0.15), U.rand(0, 0.3), U.rand(-0.15, 0.15), U.rand(0.45, 0.75), 0.07, 0.34, 0.52, 0.5, 0.48, 0.34, -0.2, 1); }
        G.fx.flame.spawn(pos.x, pos.y, pos.z, p.vel.x * 0.5, p.vel.y * 0.5, p.vel.z * 0.5, 0.05, 0.17, 0.05, 1.5, 0.9, 0.4, 1, 0, 0); break; }
      case 'flare': if (G.vfx.flareTrail) G.vfx.flareTrail(p, dt); break; // (its fire and smoke, tumbling end over end: vfx.js)
      case 'fireball': case 'bigfire': G.fx.flameLick(pos.x, pos.y - 0.1, pos.z, p.kind === 'bigfire' ? 2.5 : 1.0); break;
      case 'phoenix': { // (it opens out as it leaves the hands, and sheds flame and embers along its wings)
        p.mesh.scale.setScalar(Math.min(1, 0.3 + p.t * 4));
        const l = Math.hypot(p.vel.x, p.vel.z) || 1, u = U.rand(-2.6, 2.6), x = pos.x + p.vel.z / l * u, z = pos.z - p.vel.x / l * u, y = pos.y - 0.3 + u * u * 0.08;
        if (Math.random() < 0.6) G.fx.flameLick(x, y, z, 1.5); G.fx.streak.spawn(x, y + 0.3, z, p.vel.x * 0.25 + U.rand(-1.5, 1.5), U.rand(0.5, 3), p.vel.z * 0.25 + U.rand(-1.5, 1.5), U.rand(0.4, 0.9), 0.02, 1.7, 0.6, 0.18, 5, 0.8, 0.03);
        break; }
      case 'orb': G.fx.add.spawn(pos.x, pos.y, pos.z, U.rand(-0.3, 0.3), U.rand(-0.3, 0.3), U.rand(-0.3, 0.3), 0.4, 0.22, 0.02, 0.5, 0.42, 0.55, 0.8, 0, 1); break;
      case 'darkorb': if (Math.random() < 0.85) G.fx.norm.spawn(pos.x + U.rand(-0.1, 0.1), pos.y + U.rand(-0.1, 0.1), pos.z + U.rand(-0.1, 0.1), U.rand(-0.25, 0.25), U.rand(-0.05, 0.3), U.rand(-0.25, 0.25), U.rand(0.7, 1.2), 0.25, U.rand(0.55, 0.9), 0.04, 0.036, 0.038, 0.6, -0.12, 1.4); if (Math.random() < 0.12) G.fx.add.spawn(pos.x, pos.y, pos.z, U.rand(-0.4, 0.4), U.rand(0, 0.5), U.rand(-0.4, 0.4), 0.45, 0.035, 0.01, 0.65, 0.2, 0.05, 0.9, -0.2, 0.6); break; // (dark smoke behind it, an ember now and then)
      case 'soul': G.fx.add.spawn(pos.x, pos.y, pos.z, 0, 0, 0, 0.3, 0.2, 0.02, 0.58, 0.68, 0.78, 0.8, 0, 1); break;
      case 'waterorb': { // (it is drawn long by the air and rolls over; what it sheds hangs behind it as drops)
        const w = p.mesh.userData.slop, k = 0.12 * Math.sin(p.t * 23); if (w) { w.rotation.set(p.t * 9, p.t * 5, p.t * 3); w.scale.set(0.24 * (1 + k), 0.24 * (1 - k), 0.24 * (1 + 0.5 * k)); }
        for (let i = 0; i < 2; i++) G.fx.drops.spawn(pos.x + U.rand(-0.12, 0.12), pos.y + U.rand(-0.12, 0.12), pos.z + U.rand(-0.12, 0.12), p.vel.x * 0.25 + U.rand(-0.7, 0.7), p.vel.y * 0.25 + U.rand(-0.6, 0.5), p.vel.z * 0.25 + U.rand(-0.7, 0.7), U.rand(0.3, 0.55), U.rand(0.008, 0.018), 0.5, 0.58, 0.62, 9.8, 0.3, 0.03); break; }
      case 'frostorb': case 'icespear': G.fx.norm.spawn(pos.x, pos.y, pos.z, U.rand(-0.3, 0.3), U.rand(-0.4, 0.1), U.rand(-0.3, 0.3), 0.6, 0.12, 0.45, 0.78, 0.82, 0.86, 0.4, 0.2, 1); break; // (cold air trailing off it)
      case 'rock': { const sp = p.mesh.userData.spin; if (sp) { sp.rotation.x += dt * 11; sp.rotation.z += dt * 6; } if (Math.random() < 0.5) G.fx.norm.spawn(pos.x, pos.y, pos.z, U.rand(-0.2, 0.2), U.rand(-0.1, 0.3), U.rand(-0.2, 0.2), 0.45, 0.06, 0.16, 0.55, 0.52, 0.47, 0.5, -0.1, 1); break; }
      case 'acid': case 'spit': if (Math.random() < 0.5) G.fx.drops.spawn(pos.x, pos.y, pos.z, 0, -1, 0, 0.5, 0.014, 0.26, 0.28, 0.08, 9.8, 0.2, 0.03); break;
      case 'bolt': case 'harpoon': case 'spear': case 'arrow': if (Math.random() < 0.4) G.fx.norm.spawn(pos.x, pos.y, pos.z, 0, 0, 0, 0.3, 0.04, 0.08, 0.7, 0.7, 0.7, 0.25, 0, 0); break;
    }
  }
  // a mine, one across from its middle to its rim: a flat pot of iron, ribbed round its side, its pressure plate held off it by a gap, three
  // prongs and the lamp's collar on the plate (made once; the hand that throws them holds the same: skillcast_b.js)
  let mineG = null;
  C.mineGeo = function () {
    if (mineG) return mineG;
    const Ge = G.GFX.Geo, L = [Ge.lathe([[0.0004, -0.15], [0.86, -0.15], [0.97, -0.1], [1, -0.03], [1, 0.05], [0.94, 0.1], [0.74, 0.125], [0.72, 0.095], [0.66, 0.095], [0.66, 0.16], [0.6, 0.19], [0.22, 0.2], [0.2, 0.235], [0.13, 0.24], [0.11, 0.19], [0.0004, 0.19]], 28)];
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; L.push(Ge.xf(G.GFX.makeRbox(0.05, 0.15, 0.09, 0.015, 1), [Math.cos(a) * 0.99, 0.0, Math.sin(a) * 0.99], [0, -a, 0])); }
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.4, c = Math.cos(a), s = Math.sin(a); L.push(Ge.rod([c * 0.42, 0.17, s * 0.42], [c * 0.5, 0.34, s * 0.5], 0.028, 5, 0.012)); }
    mineG = Ge.weld(Ge.merge(L)); mineG.userData.shared = true;
    return mineG;
  };
  const tmpD = V(), tmpS = V();
  // A round that bounces and rolls (a grenade, a flare) is a thing of some size, not a point: it does not go down a crack narrower than itself.
  // 石柱の海's pillars stand 0.18-0.26 m apart over the void (field_pillars.js), and a flare or a grenade coming down on a join fell
  // through it. Coming down past a top's edge, it lands on that edge only when it is in a crack: another stone stands across the gap, no
  // more than CRACK_W away and at least as high, the round between the two, and the crack is deep (no floor close under it). An edge with
  // open space past it (a cliff, a pillar over a channel, a ledge thrown off on purpose) is as it was: the round falls.
  const CRACK_W = 0.3;
  const boxGap = (x, z, c) => Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.z0 - z, 0, z - c.z1));
  const solidFor = (c) => !(c.ghost || c.enemyOnly || c.bars); // (as the ray passes them)
  // the crack's near edge it comes down on within maxT along d (a unit vector going down), as world.raycast gives a hit, or null
  function crackLand(p, d, maxT) {
    const o = p.pos, ex = o.x + d.x * maxT, ez = o.z + d.z * maxT, ey = o.y + d.y * maxT, pad = CRACK_W;
    const a = G.world.query(Math.min(o.x, ex) - pad, ey - 0.01, Math.min(o.z, ez) - pad, Math.max(o.x, ex) + pad, o.y + 0.01, Math.max(o.z, ez) + pad);
    let best = maxT, hit = null;
    for (const c of a) {
      if (!solidFor(c) || c.y1 > o.y) continue; // (its top above the round: a side it may strike, the ray's to find)
      const t = (c.y1 - o.y) / d.y; if (!(t >= 0 && t < best)) continue;
      const x = o.x + d.x * t, z = o.z + d.z * t, g = boxGap(x, z, c);
      if (g === 0 || g > pad) continue; // (over the top itself the ray finds it; too far off its edge for a crack)
      // the stone across the gap: as high at least, the point between the two
      let across = false;
      for (const c2 of G.world.query(x - CRACK_W, c.y1 - 0.05, z - CRACK_W, x + CRACK_W, c.y1, z + CRACK_W)) {
        if (c2 === c || !solidFor(c2) || c2.y1 < c.y1 - 0.05 || c2.y0 > c.y1) continue;
        const w = Math.hypot(Math.max(c2.x0 - c.x1, c.x0 - c2.x1, 0), Math.max(c2.z0 - c.z1, c.z0 - c2.z1, 0));
        if (w > 0 && w <= CRACK_W && g + boxGap(x, z, c2) <= w + 0.02) { across = true; break; }
      }
      if (!across || G.world.floorBelow(x, c.y1 - 0.05, z) > c.y1 - 1.5) continue; // (below the top: not the top itself, just off its edge)
      best = t; hit = c;
    }
    return hit ? { t: best, point: V(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best), normal: V(0, 1, 0), c: hit } : null;
  }
  // The game's feel was set on a 144 Hz screen (H144, above), and the rounds' flight is kept to what that screen gave at every rate:
  //  - a round under gravity moved each frame by its speed after that frame's gravity. On a 144 Hz screen that is the exact arc of a
  //    launch grav/288 m/s lower than the real one; a frame of dt now moves by that speed plus grav·dt·(dt − 1/144)/2 upward (nothing
  //    at 144 Hz), which flies that same arc whatever dt is (a 30 Hz screen dropped them short, a 240 Hz one carried them long);
  //  - the rounds that bounce and roll (grenades, the launcher's, the clusters) bounce on the frame they meet the floor, and roll as many
  //    small bounces: they move in fixed steps of 1/144 s instead, so where they bounce, where they come to rest and when they blow are
  //    those of a 144 Hz screen at any rate. (On a faster screen, a frame with no step of its own draws it between its last two.)
  let itNow = null; // (the one of a list being gone through: C.update takes it off if it fails again and again)
  function updateProjectiles(dt) {
    const pdt = dt;
    for (let i = C.projectiles.length - 1; i >= 0; i--) {
      const p = itNow = C.projectiles[i]; if (!p) continue;
      const sdt = p.owner === 'enemy' ? pdt * G.game.enemyTimeScale : pdt;
      if (p.bounce && p.fuse !== undefined) {
        p.acc = (p.acc || 0) + sdt;
        let gone = false;
        for (let n = 0; p.acc >= H144 * 0.9999 && n < 40 && !gone; n++) { p.acc -= H144; (p.prev || (p.prev = V())).copy(p.pos); gone = stepProjectile(p, H144); }
        if (!gone && sdt < H144 * 0.9999 && p.prev && !p.stuck) p.mesh.position.lerpVectors(p.prev, p.pos, U.clamp(p.acc / H144, 0, 1));
      } else stepProjectile(p, sdt);
    }
  }
  // 近接信管: a round that passes a foe goes off where it is nearest to it - within p.prox m of its body, in plain sight -, one lying still as
  // soon as a foe comes that near. (One that meets a foe goes off on it as ever)
  function proxFuse(p) {
    if (p.t < 0.1) return false;
    let best = null, bd = p.prox;
    for (const e of G.enemies.inRadius(p.pos, p.prox + 3)) { if (!e.alive || e.ally || e.untargetable) continue; const d = e.centerPos().distanceTo(p.pos) - (e.radius || 0.5); if (d < bd) { bd = d; best = e; } }
    if (!best) { p.nearE = null; return false; }
    if (!p.rest && (p.nearE !== best || bd < p.nearD - 1e-4)) { p.nearE = best; p.nearD = bd; return false; }
    return G.world.los(p.pos, best.centerPos());
  }
  // ---- 感圧信管 (擲弾兵, classes.js CL.glLay): a launcher's round that struck nobody, lying where it came to rest (p.lay: its number). It goes
  // off as a foe's body comes within r m of it in plain sight, arm seconds after it is laid, just as it would have (detonate). One over max
  // sets off the oldest where it lies. Gone with the area; never in a save ----
  C.LAID = { max: 6, r: 2.5, arm: 0.3 };
  C.laid = [];
  const LEDS = []; let ledM = null;
  // the small red light on one laid: bright for a moment about once a second, a dim point between. led(pos) -> { set(k), free() }
  C.laidLed = function (pos) {
    if (!ledM) ledM = { g: new THREE.SphereGeometry(0.035, 8, 6), m: new THREE.MeshBasicMaterial({ color: 0xff3018, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }) };
    const m = LEDS.pop() || new THREE.Mesh(ledM.g, ledM.m); m.position.set(pos.x, pos.y + 0.13, pos.z); m.visible = true; G.scene.add(m);
    return { set(k) { m.scale.setScalar(0.55 + 1.1 * k); if (k > 0.98) G.fx.add.spawn(m.position.x, m.position.y, m.position.z, 0, 0, 0, 0.16, 0.34, 0.1, 1.3, 0.22, 0.1, 0.9, 0, 0); }, free() { if (m.parent) { G.scene.remove(m); LEDS.push(m); } } };
  };
  // (its light at t seconds after it was laid: 1 as it flashes)
  C.laidBlink = (t, dt) => { const a = t % 0.9; return a < Math.max(dt, 1e-3) ? 1 : a < 0.12 ? 0.9 : 0; };
  const offLaid = (q) => { q.led.free(); if (q.p.mesh) releaseMesh(q.p.mesh); };
  function layDown(p) {
    const j = C.projectiles.indexOf(p); if (j >= 0) C.projectiles.splice(j, 1);
    if (p.vis) visEnd(p);
    p.vel.set(0, 0, 0); p.rest = true; p.mesh.position.copy(p.pos);
    C.laid.push({ p, t: 0, chk: 0.3, wall: !!p.stuck, led: C.laidLed(p.pos) });
    G.sfx.fuseTick(p.pos);
    while (C.laid.length > C.LAID.max) goOff(C.laid.reduce((a, b) => (b.p.lay < a.p.lay ? b : a)));
    return true;
  }
  function goOff(q) {
    const i = C.laid.indexOf(q); if (i < 0) return; C.laid.splice(i, 1);
    offLaid(q); G.sfx.fuseTick(q.p.pos); detonate(q.p); if (q.p.onEnd) endOf(q.p);
  }
  const _lp = V();
  function updateLaid(dt) {
    for (let i = C.laid.length - 1; i >= 0; i--) {
      const q = itNow = C.laid[i]; if (!q) continue;
      const p = q.p; q.t += dt; q.led.set(C.laidBlink(q.t, dt));
      // (what it lay on is gone: it falls, and is laid anew)
      if (!q.wall && (q.chk -= dt) <= 0) {
        q.chk = 0.3;
        if (G.world.floorBelow(p.pos.x, p.pos.y + 0.2, p.pos.z) < p.pos.y - 0.5) { C.laid.splice(i, 1); q.led.free(); p.rest = false; p.grav = 18; p.life = 6; p.vel.set(0, -0.5, 0); C.projectiles.push(p); continue; }
      }
      if (q.t < C.LAID.arm) continue;
      for (const e of G.enemies.inRadius(p.pos, C.LAID.r + 3)) {
        if (!e.alive || e.dying || e.ally || e.untargetable || e.centerPos().distanceTo(p.pos) - (e.radius || 0.5) > C.LAID.r) continue;
        if (!G.world.los(_lp.set(p.pos.x, p.pos.y + 0.25, p.pos.z), e.centerPos())) continue;
        goOff(q); break;
      }
    }
  }
  // (another player's: its look and its light where it lies, coop/fxsync.js)
  C.laidPic = function (look, s, pos) {
    const m = projMesh(typeof look === 'string' && /^(gl_\w+|grenade)$/.test(look) ? look : 'grenade'), led = C.laidLed(pos); let t = 0;
    m.scale.setScalar(s > 0 && s < 3 ? s : 1); m.position.copy(pos);
    return { tick(dt) { t += dt; led.set(C.laidBlink(t, dt)); }, free() { led.free(); releaseMesh(m); } };
  };
  C.clearLaid = function () { for (const q of C.laid) offLaid(q); C.laid.length = 0; };
  // (one to be laid whose flight runs out: on a floor close under it, laid there; in the air - one after a foe, which does not fall -, it
  // falls from there, once)
  function layLate(p) {
    if (G.world.floorBelow(p.pos.x, p.pos.y + 0.2, p.pos.z) > p.pos.y - 0.6) p.rest = true;
    else if (!p.fell) { p.fell = true; p.seek = 0; p.homing = 0; p.grav = 18; p.life = 5; }
  }
  // one step of dt for a round: true when it is gone (blown, spent, laid, stuck as a mine)
  function stepProjectile(p, sdt) {
      p.t += sdt; p.life -= sdt;
      if (p.vis && p.stuck) visEnd(p);
      if (p.stuck) {
        if (p.stuckTo && p.stuckTo.alive) p.pos.copy(p.stuckTo.centerPos()).add(p.stuckOff);
        p.mesh.position.copy(p.pos);
        if (p.stickBack) p.mesh.position.add(p.stickBack);
        if (p.fuse !== undefined) { p.fuse -= sdt; if (p.fuse <= 0) { detonate(p); return remove(p); } }
        else if (p.life <= 0) return remove(p);
        return false;
      }
      if (p.lay && p.owner === 'player') { if (p.life <= 0 && !p.rest) layLate(p); if (p.rest) return layDown(p); }
      if (p.prox && proxFuse(p)) { G.sfx.fuseTick(p.pos); detonate(p); return remove(p); }
      if (p.seek) seekTurn(p, sdt);
      // homing
      if (p.homing) {
        let tgt = p.target && p.target.alive ? p.target : null;
        if (!tgt && p.owner === 'player') { tgt = G.enemies.nearest(p.pos, 30); p.target = tgt; }
        const tp = p.owner === 'enemy' ? (C.homeTo ? C.homeTo(p) : G.player.chestPos()) : tgt ? tgt.centerPos() : null; // (homeTo: with others, the one it was loosed at - js/coop/host.js, client.js)
        if (tp) {
          const desired = tp.sub(p.pos).normalize().multiplyScalar(p.vel.length());
          p.vel.lerp(desired, sdt === H144 ? Math.min(1, p.homing * sdt) : 1 - Math.pow(Math.max(0, 1 - p.homing * H144), sdt / H144)); // (as far round a frame of a 144 Hz screen turned it, at any rate)
        }
      }
      p.vel.y -= p.grav * sdt;
      const arc = p.grav && sdt !== H144; // (no lift to add on a 1/144 s frame: the old sums, to the last bit)
      if (arc) { tmpS.copy(p.vel).multiplyScalar(sdt); tmpS.y += p.grav * sdt * (sdt - H144) / 2; }
      const step = arc ? tmpS.length() : p.vel.length() * sdt;
      if (step <= 1e-6) {
        p.mesh.position.copy(p.pos);
        if (p.vis) visStep(p);
        let fin = false;
        if (p.fuse !== undefined && !p.lay) { p.fuse -= sdt; if (p.fuse <= 0) { detonate(p); fin = true; } }
        if (!fin && p.life <= 0) { if (p.explode) detonate(p); fin = true; }
        if (fin) return remove(p);
        return false;
      }
      if (arc) tmpD.copy(tmpS).divideScalar(step); else tmpD.copy(p.vel).divideScalar(p.vel.length());
      let done = false, bounced = false;
      // world
      let wh = G.world.raycast(p.pos, tmpD, step + p.radius * 0.5);
      if (p.bounce && p.fuse !== undefined && tmpD.y < -1e-6) { const eh = crackLand(p, tmpD, wh ? wh.t : step + p.radius * 0.5); if (eh) wh = eh; }
      let enemyHit = null;
      if (p.owner === 'player') enemyHit = G.enemies.raycast(p.pos, tmpD, wh ? wh.t : step, p.radius, p.hit);
      if (p.owner === 'player' && !enemyHit && G.Strata.doors.length) for (const [dr] of G.Strata.doorsOnRay(p.pos, tmpD, wh ? wh.t : step)) G.Strata.hitDoor(dr, p.dmg, 'bullet');
      if (enemyHit) {
        const e = enemyHit.e;
        p.hit.add(e);
        const hp = p.pos.clone().addScaledVector(tmpD, enemyHit.t);
        if (p.sticky) { p.stuck = true; p.stuckTo = e; p.stuckOff = hp.clone().sub(e.centerPos()); p.pos.copy(hp); G.sfx.bounce(hp, 4); return false; }
        if (p.explode) { p.pos.copy(hp); p.struck = e; detonate(p); done = true; }
        else {
          const info = Object.assign({ src: 'bullet', head: enemyHit.part === 'head', headMul: p.headMul || 2, dir: tmpD.clone(), pos: hp, part: enemyHit.part, weapon: p.weapon, pj: p.hit }, p.info || {}); // (pj: which flight it is, for one guardian in two bodies)
          if (p.preHitEnemy) p.preHitEnemy(e, info); // (the shooter's say before the blow lands: a sure crit)
          C.damageEnemy(e, p.dmg, info);
          if (p.onHitEnemy) p.onHitEnemy(e, hp, info);
          if (p.pierce-- <= 0) done = true;
          else { p.pos.copy(hp); bounced = true; } // (through it: the flight goes on from that foe, so the next one close behind it is hit too and a wall there stops it, however long the step)
        }
      } else if (p.owner === 'enemy' && hitPlayer(p, wh ? Math.max(0, wh.t) : step)) { // only up to the wall this shot hits: never through a pillar
        done = true;
      } else if (p.owner === 'enemy' && hitMerc(p, step)) {
        done = true;
      } else if (p.owner === 'enemy' && C.shotAt && C.shotAt(p, step, tmpD, detonate)) { // (a beacon of a defense in its way: arena2.js)
        done = true;
      } else if (wh) {
        p.pos.copy(wh.point);
        if (wh.c.dest) C.damageDestructible(wh.c.dest, p.dmg, wh.point);
        if (wh.c.gim && p.owner === 'player' && G.Gim) G.Gim.hit(wh.c.gim, p.dmg, p.explode ? 'explosion' : 'bullet', wh.point, tmpD);
        if (p.bounce && p.fuse !== undefined) {
          // reflect
          const n = wh.normal; const vn = p.vel.dot(n);
          p.vel.addScaledVector(n, -1.6 * vn).multiplyScalar(0.55);
          bounced = true;
          p.pos.addScaledVector(n, 0.05);
          if (Math.abs(vn) > 2) G.sfx.bounce(p.pos, Math.abs(vn));
          if (p.vel.length() < 1.2 && n.y > 0.5) { p.vel.set(0, 0, 0); p.grav = 0; p.rest = true; }
        } else if (p.sticky) { p.stuck = true; p.pos.addScaledVector(wh.normal, 0.05); G.sfx.bounce(p.pos, 3); return p.lay && p.owner === 'player' ? layDown(p) : false; }
        else if (p.mine) { if (p.vis) visEnd(p); p.mesh.rotation.set(0, Math.atan2(p.vel.x, p.vel.z), 0); p.vel.set(0, 0, 0); p.grav = 0; p.armed = 0.6; p.pos.y += 0.05; p.mesh.position.copy(p.pos); C.mines.push({ pos: p.pos.clone(), mesh: p.mesh, dmg: p.dmg, r: p.explode || 4, armed: 0.6, info: p.info }); const j = C.projectiles.indexOf(p); if (j >= 0) C.projectiles.splice(j, 1); return true; }
        else {
          if (p.explode) detonate(p);
          else {
            if (!(G.Water && G.Water.shot(wh.point))) { G.fx.sparks(wh.point, wh.normal, 5, 0xffd0a0, 4); G.fx.dust(wh.point, wh.normal, 0x8a8070, 3); } // (into the water: a splash)
            if (p.onHitWorld) p.onHitWorld(wh);
            if (p.kind === 'bolt' || p.kind === 'harpoon' || p.kind === 'spear' || p.kind === 'arrow' || p.kind === 'nail') { p.stuck = true; p.life = Math.min(p.life, 4); p.mesh.position.copy(p.pos); stickBack(p); return false; }
          }
          done = true;
        }
      }
      if (!done && !p.stuck) {
        if (!p.rest && !bounced) p.pos.addScaledVector(tmpD, step);
        p.mesh.position.copy(p.pos);
        if (p.vis) visStep(p);
        if (p.vel.lengthSq() > 0.01) { const fl = p.headFwd ? -1 : 1; p.mesh.lookAt(p.mesh.position.x + p.vel.x * fl, p.mesh.position.y + p.vel.y * fl, p.mesh.position.z + p.vel.z * fl); }
        if (p.mesh.userData.roll) { const q = p.t * p.mesh.userData.roll; p.mesh.rotateX(q); p.mesh.rotateZ(q * 0.43); }
        if (p.look === 'sickle') { p.mesh.rotateX(p.t * 16); p.mesh.rotateY(Math.PI / 2); } // (a thrown blade wheels over and over, its blade upright along its way: the ring is turned into that plane, then spun top first)
        trail(p, sdt);
        // ward / orbs / player-side interceptors
        if (p.owner === 'enemy' && interceptors(p)) done = true;
      }
      if (!done && p.fuse !== undefined && !p.stuck && !p.lay) { p.fuse -= sdt; if (p.fuse <= 0) { detonate(p); done = true; } }
      if (!done && p.life <= 0) { if (p.explode) detonate(p); done = true; }
      if (p.pos.y < G.world.killY - 10) done = true;
      if (done) return remove(p);
      return false;
    function remove(p) { const j = C.projectiles.indexOf(p); if (j < 0) return true; releaseMesh(p.mesh); C.projectiles.splice(j, 1); if (p.onEnd) endOf(p); return true; }
  }
  // a round taken out of the air where it is, nothing set off by it (時止め's 止まった弾: ultimates.js)
  // (what a foe's shot leaves where it ends is put down to that shot: blame.js)
  const endOf = (p) => (p.owner === 'enemy' ? G.Blame.with(p, () => p.onEnd(p)) : p.onEnd(p));
  C.dropProjectile = function (p) { const j = C.projectiles.indexOf(p); if (j < 0) return; if (p.vis) visEnd(p); releaseMesh(p.mesh); C.projectiles.splice(j, 1); if (p.onEnd) endOf(p); };
  // a pointed shot stuck in a wall: its drawing drawn back along its own length (NOSE_FWD), the point in and the shaft out. Only the drawing
  function stickBack(p) {
    const k = p.headFwd ? NOSE_FWD[p.mesh.userData.kind] : 0;
    if (!k) return;
    p.stickBack = V(0, 0, k).applyQuaternion(p.mesh.quaternion);
    p.mesh.position.add(p.stickBack);
  }
  function interceptors(p) {
    const pl = G.player;
    if (pl.wardT > 0 && p.pos.distanceTo(pl.chestPos()) < 3.2) { G.fx.bubble(pl.chestPos(), 3.2, 0xd0b0ff, null, p.pos); G.fx.sparks(p.pos, null, 6, 0xffd8b0, 4); return true; }
    if (pl.has('z_orbs')) {
      for (const o of pl.orbPositions || []) if (o.distanceTo(p.pos) < 0.7) { G.fx.sparks(p.pos, null, 10, 0xd0e0ff, 5); G.sfx.hitShield(p.pos); return true; }
    }
    return false;
  }
  function hitMerc(p, step) {
    const mc = G.Rooms2 && G.Rooms2.mercAlly;
    if (!mc || mc.dead || !mc.targetable || !mc.targetable()) return false;
    const c = mc.ent.pos, a = p.pos, b = p.pos.clone().addScaledVector(tmpD, step);
    for (let k = 0; k <= 4; k++) {
      const q = a.clone().lerp(b, k / 4);
      const dy = U.clamp(q.y - c.y, 0, 2);
      if (Math.hypot(q.x - c.x, q.z - c.z, q.y - (c.y + dy)) < 0.55 + p.radius) {
        if (p.explode) { p.pos.copy(q); detonate(p); mc.hurt(p.dmg * 0.6, p.info && p.info.elem); return true; }
        mc.hurt(p.dmg, p.elem); if (p.slow) mc.lay('slow', p.slow); G.fx.sparks(q, null, 6, 0xffa080, 4);
        return true;
      }
    }
    return false;
  }
  // how big an enemy shot looks (the bright core / the solid part, not its soft glow): a shot only hits you with what you can see of it
  const SHOT_VIS = { soul: 0.28, orb: 0.32, darkorb: 0.34, frostorb: 0.38, fireball: 0.46, bigfire: 0.95, acid: 0.34, web: 0.2, spit: 0.16, spore: 0.27, boulder: 0.62, icespear: 0.16, rock: 0.26 };
  function hitPlayer(p, step) {
    const pl = G.player, rad = Math.min(p.radius, (SHOT_VIS[p.kind] ?? p.radius) * (p.swell || 1)); // (one drawn larger strikes as large as that)
    // segment vs vertical capsule
    const a = p.pos, b = p.pos.clone().addScaledVector(tmpD, step);
    const ph = pl.height;
    for (let k = 0; k <= 4; k++) {
      const q = a.clone().lerp(b, k / 4);
      const dy = U.clamp(q.y - pl.pos.y, 0, ph);
      const dx = q.x - pl.pos.x, dz = q.z - pl.pos.z;
      const dist = Math.hypot(dx, dz, q.y - (pl.pos.y + dy));
      if (dist < pl.hw + 0.07 + rad) {
        if (rad > 0.2 && !G.world.los(q, V(pl.pos.x, pl.pos.y + dy, pl.pos.z))) continue; // the edge of a big orb brushing past cover
        if (p.explode) { p.pos.copy(q); detonate(p); return true; }
        C.damagePlayer(p.dmg, { src: 'ranged', pos: p.pos.clone(), attacker: p.attacker, elem: p.elem, blW: p.blW, blA: p.blA, tl: p.tl });
        if (p.slow) pl.st.slow = Math.max(pl.st.slow || 0, p.slow); // (a web's: said by the shot itself, which flies on every page)
        if (p.onHitPlayer) p.onHitPlayer(q);
        G.fx.sparks(q, null, 6, 0xffa080, 4);
        return true;
      }
    }
    return false;
  }
  function detonate(p) {
    const info = Object.assign({ src: 'explosion' }, p.info || {});
    if (p.owner === 'enemy') { C.explode(p.pos, p.explode, p.dmg, Object.assign(info, { enemy: true, attacker: p.attacker, blW: p.blW, blA: p.blA, tl: p.tl })); if (p.onEnd) endOf(p); p.onEnd = null; return; }
    G.RunLog.as(p.weapon && !info.weapon && !info.rk && !info.sk ? G.RunLog.key({ weapon: p.weapon }) : G.RunLog.key(info), () => blowUp(p, info));
  }
  function blowUp(p, info) {
    if (p.onDetonate) { p.onDetonate(p); return; }
    if (info.rim && p.struck) info.struck = p.struck;
    if (p.kind === 'minirocket') info.quick = 2.4; // (one after another at the same foe: out of the way before the next)
    C.explode(p.pos, p.explode, p.dmg, info);
    if (p.onBlown) p.onBlown(p); // (gone off: 八艘, js/carbine.js)
    if (p.cluster) for (let i = 0; i < p.cluster; i++) C.spawnProjectile({ kind: 'grenade', pos: p.pos.clone().add(V(0, 0.4, 0)), vel: V(U.rand(-6, 6), U.rand(5, 9), U.rand(-6, 6)), grav: 18, owner: 'player', dmg: p.dmg * (p.clusterK || 0.4), explode: p.explode * 0.6, fuse: U.rand(0.5, 1.0), bounce: true, info: Object.assign({}, info, { small: true, isCluster: true }) });
  }

  // ---------------- zones ----------------
  // whether pos stands in a smoke field: out from its middle as far as the cloud has spread (vfx.js VX.smokeReach), as high as it stands.
  // The one test for hiding in smoke - one's own field here, a friend's smoke can drawn on this screen (coop/fxsync.js)
  C.inSmoke = (z, pos) => { const p = z.pos, r = G.vfx.smokeReach ? z.r * G.vfx.smokeReach(z.t) : z.r, dy = pos.y - p.y;
    return Math.hypot(pos.x - p.x, pos.z - p.z) < r && dy < 3 && dy > -1.5; };
  // kind: fire, poison, smoke, heal, acid(enemy), web(enemy), frost, gravity, holy, arrowrain, grasp
  C.zone = function (pos, r, dur, kind, dps, opts) {
    if (opts && opts.enemy && G.game.time < (C.muteHostileUntil || 0)) return Object.assign({ pos: pos.clone(), r, dur, t: dur, kind }, opts);
    if (opts && opts.enemy) G.Blame.mark(opts, opts.attacker || G.Blame.actor);
    const z = Object.assign({ pos: pos.clone(), r, dur, t: 0, kind, dps: dps || 0, tick: 0 }, opts || {});
    if (!z.sk && C.curSk && !z.enemy) z.sk = C.curSk;
    if (!z.enemy && !z.rk && G.RunLog.cur) z.rk = G.RunLog.cur;
    if (kind === 'acid' || kind === 'web') { G.fx.decal(V(pos.x, pos.y + 0.02, pos.z), V(0, 1, 0), 'splat', r * 2, true, kind === 'acid' ? 0x6a9a10 : 0xd8d8d0); }
    if (kind === 'fire' && r > 2) G.fx.decal(V(pos.x, pos.y + 0.02, pos.z), V(0, 1, 0), 'scorch', r * 1.8, true);
    C.zones.push(z);
    return z;
  };
  // what an area does to the foes in it all the time it lasts: a whirl and a well of gravity draw them in. far: another player's, whose own
  // page can neither move nor hold the foes that stand here (coop/fxsync.js) - then the hands' hold too, given with their blows above
  C.WELL = 1.2;   // (a gravity well draws in and holds as far as this many times its r: its look on the floor and the ring it is set by are as wide)
  C.zoneHold = function (z, dt, far) {
    const p = z.pos, r = z.r;
    if (z.kind === 'whirl') { for (const e of G.enemies.inRadius(p, r)) { if (C.unmoved(e) || e.def.big) continue; const d = p.clone().sub(e.pos); d.y = 0; const l = d.length(); if (l > 0.8) G.enemies.pullTo(e, d.normalize(), Math.min(l, 2.5 * dt)); } }
    if (z.kind === 'gravity') {
      for (const e of G.enemies.inRadius(p, r * C.WELL)) { if (C.unmoved(e)) continue; const d = p.clone().sub(e.pos); d.y = 0; const l = d.length(); if (e.haul) { if (l > 0.7) e.haul(0.5, 9, p); } else if (l > 0.5) G.enemies.pullTo(e, d.normalize(), Math.min(l, 9 * dt)); e.st.stun = Math.max(e.st.stun || 0, 0.1); }   // (e.haul: a rival, whose own page moves it: coop/versus.js)
    }
    // (drag: what the pile driver leaves where it lands - drawn in, not held)
    if (z.kind === 'drag') for (const e of G.enemies.inRadius(p, r)) { if (C.unmoved(e) || Math.abs(e.pos.y - p.y) > 4 || (G.Shrine && G.Shrine.cut(p, e.pos))) continue; const d = p.clone().sub(e.pos); d.y = 0; const l = d.length(); if (e.haul) { if (l > 1.2) e.haul(1, 5, p); } else if (l > 1) G.enemies.pullTo(e, d.normalize(), Math.min(l - 1, 7 * dt)); }
    if (far && z.kind === 'grasp') for (const e of G.enemies.inRadius(p, r)) { if ((Math.abs(e.pos.y - p.y) > 3 && !e.def.flyer) || (G.Shrine && G.Shrine.cut(p, e.pos))) continue; e.st.root = Math.max(e.st.root || 0, 0.35); }
  };
  function updateZones(dt) {
    const pl = G.player;
    for (let i = C.zones.length - 1; i >= 0; i--) {
      const z = itNow = C.zones[i];
      // (a zone's own hit can end the fight - the guardian falls, its zones are swept away: C.purgeHostile - and the list is shorter
      // than this loop's place in it: nothing there to run)
      if (!z) continue;
      if (!z._tk) { z._tk = 1; if (z.tick <= 0) z.tick = dt; } // (its first tick falls at the end of its first frame)
      z.t += dt; z.tick -= dt;
      if (z.follow) z.pos.set(pl.pos.x, pl.pos.y, pl.pos.z);
      // (smoke works as far as it is seen: out from its middle as the cloud spreads - vfx.js VX.smokeReach, the one curve for both)
      const p = z.pos, r = z.kind === 'smoke' && G.vfx.smokeReach ? z.r * G.vfx.smokeReach(z.t) : z.r;
      G.vfx.zoneTick(z, dt); // (its look: a ground area drawn exactly to r, and what rises from it: vfx.js, shared with the co-op pictures)
      // 腐食の雨: the acid pool's look (vfx.js) and the rain coming down into it - thin dull streaks and the hiss where they land
      if (z.rain && z.t < z.dur - 0.2) {
        // (falling streaks, slanting a little with the wind, dying out in the last 3 m; where they land, a small pale hiss)
        for (let n = 0, m = dt * r * r * 6; n < m || Math.random() < m - n; n++) {
          if (n > 14) break;
          const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r, x = p.x + Math.cos(a) * d, zz = p.z + Math.sin(a) * d, h = Math.random() * 3;
          G.fx.tracer(V(x + 0.3, p.y + h + 4, zz + 0.08), V(x, p.y + h, zz), 0xb0b08a, 0.014, 0.13); // (4 m: a flying streak, fx.js)
          if (Math.random() < 0.35) G.fx.norm.spawn(x, p.y + 0.08, zz, 0, 0.35, 0, 0.6, 0.14, 0.55, 0.46, 0.47, 0.34, 0.32, -0.05, 0.5);
        }
      }
      // its ticks, every interval of its own time from its first frame - the gap a 144 Hz screen counted for it (wait144: 0.5 s was
      // 0.507 s there). The time past one is carried to the next, and one counts while the area still lasts at the moment it falls due
      // (its end not included): as many as a 144 Hz screen gave, at every frame rate
      const iv = z.interval || 0.5, gap = wait144(iv);
      if (z.tick <= 1e-9 && z.t + z.tick >= z.dur - 1e-7) z.tick = 1; // (falls due only at or after its end: none)
      if (z.tick <= 1e-9) {
        z.tick = Math.max(z.tick, -gap) + gap;
        const dmg = z.dps * iv;
        if (z.enemy) {
          // (矢の雨, 腐食の雨: what comes down in it strikes one who is over the floor of it too, as high as it is seen to come from: arrows out of the sky)
          const top = z.kind === 'arrowrain' ? undefined : 7, rained = (q) => (z.kind === 'arrowrain' || z.rain) && G.enemies.inFall(q, p, r, { up: 2, top });
          // hazard to the player (flat: it lies on its own floor, and is not felt up on something that stands in it)
          if (Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < r && (Math.abs(pl.pos.y - p.y) < 2 || rained(pl.pos)) && !(z.flat && Math.abs(G.bosses.standY() - p.y) > 0.6) && !(G.Shrine && G.Shrine.cut(p, pl.pos))) {
            if (z.kind === 'web') { pl.st.slow = Math.max(pl.st.slow || 0, 0.7); }
            else C.damagePlayer(dmg, { src: 'aoe', elem: z.kind === 'acid' ? 'poison' : z.elem, pos: p, blW: z.blW, blA: z.blA || G.Blame.zone(z.kind), tl: z.tl, tick: true });
          }
          // and to the mercenary, whose page this is: as often, as much, with what it leaves
          const mc = G.bosses.mercOf(), at = mc && mc.ent.pos;
          if (mc && Math.hypot(at.x - p.x, at.z - p.z) < r && (Math.abs(at.y - p.y) < 2 || rained(at)) && !(G.Shrine && G.Shrine.cut(p, at))) {
            if (z.kind === 'web') mc.lay('slow', 0.7);
            else if (dmg > 0) mc.hurt(dmg, z.kind === 'acid' ? 'poison' : z.elem, true);
          }
        } else {
          const list = G.enemies.inRadius(p, r), rk0 = G.RunLog.cur; G.RunLog.cur = z.rk || null;
          for (const e of list) {
            if (Math.abs(e.pos.y - p.y) > 3 && !e.def.flyer) continue;
            if (G.Shrine && G.Shrine.cut(p, e.pos)) continue; // (a zone stops at the shrine's veil)
            // (焼けた杭's fire with 凍った杭 yours too: a foe on the ice's side is hurt by it and does not catch)
            const cold = z.pile && P.stats.pileFrost && G.Elem && G.Elem.side(e) === 'ice';
            if (z.kind === 'fire') C.damageEnemy(e, dmg, { src: 'skill', sk: z.sk, el: cold ? null : z.el, burn: !cold, silent: false, proc: true, noMarker: true });
            else if (z.kind === 'poison') { C.status(e, 'poison', z.stacks || 1); if (dmg) C.damageEnemy(e, dmg, { src: 'skill', sk: z.sk, proc: true, noMarker: true }); }
            else if (z.kind === 'frost') { if (G.Elem) G.Elem.give(e, z.el || G.Elem.skEl(z.sk) || 'ice'); }
            else if (z.kind === 'smoke') e.blindT = 1;
            else if (z.kind === 'gravity') { /* pull handled continuously below, as drag's */ }
            else if (z.kind === 'whirl') C.damageEnemy(e, dmg, { src: 'skill', sk: z.sk, proc: true, noMarker: true });
            else if (z.kind === 'acid') { if (z.down) C.defDown(e, 'acidrain', z.down, iv + 0.15); if (dmg) C.damageEnemy(e, dmg, { src: 'skill', sk: z.sk, proc: true, noMarker: true }); } // 腐食の雨: 防御ダウン while inside
            else if (z.kind === 'arrowrain' || z.kind === 'grasp' || z.kind === 'holy') { C.damageEnemy(e, dmg * (z.kind === 'holy' && e.def.undead ? 3 : 1), { src: 'skill', sk: z.sk, proc: true, noMarker: true, armorPierce: !!z.armorPierce }); if (z.kind === 'grasp') e.st.root = Math.max(e.st.root || 0, 0.6); }
          }
          G.RunLog.cur = rk0;
          if (z.kind === 'heal' && Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < r) { C.heal(z.hps * iv, true); pl.healZoneT = 0.6; }
          if (z.kind === 'heal' && G.Rooms2) G.Rooms2.mercBathe(z.sk === 'barrier' ? 'wall' : 'spring', p, r, z.hps * iv * C.healK());
          if (z.kind === 'smoke' && C.inSmoke(z, pl.pos)) pl.smokeT = 0.6;
        }
      }
      C.zoneHold(z, dt);
      if (z.t >= z.dur) { G.vfx.zoneEnd(z); if (z.onEnd) G.abilities.withSk(z.sk || null, z.onEnd)(z); const j = C.zones.indexOf(z); if (j >= 0) C.zones.splice(j, 1); } // (by itself, not by its place: the list may have changed under the loop)
    }
  }

  // ---------------- mines / allies / decoys ----------------
  C.dropMine = function (pos, dmg) {
    const m = projMesh('mine');
    m.position.copy(pos); m.position.y += 0.05;
    C.mines.push({ pos: pos.clone(), mesh: m, dmg, r: 4, armed: 0.8, info: { src: 'explosion', rk: G.RunLog.cur || undefined } });
  };
  function updateMines(dt) {
    for (let i = C.mines.length - 1; i >= 0; i--) {
      const m = itNow = C.mines[i];
      m.armed -= dt;
      if (m.armed > 0) continue;
      if (Math.random() < dt * 2) G.fx.add.spawn(m.pos.x, m.pos.y + 0.12, m.pos.z, 0, 0, 0, 0.15, 0.12, 0.05, 1.2, 0.3, 0.2, 1, 0, 0);
      const near = G.enemies.inRadius(m.pos, 2.2);
      if (near.length) { C.explode(m.pos.clone().add(V(0, 0.3, 0)), m.r, m.dmg, m.info); releaseMesh(m.mesh); C.mines.splice(i, 1); }
    }
  }
  C.addAlly = function (a) { C.allies.push(a); return a; };
  C.getDecoy = function () { for (const d of C.decoys) if (d.t > 0) return d; return null; };
  // How far a decoy draws: a foe that comes within r of it on the level and h above or below, walls or not (shown as a ring on the floor).
  // One it has drawn (d.got) goes for it until it is gone, however far it backs off; one that two would draw goes for the nearer.
  // twin: how far apart the two of 双子の幻 stand
  C.DECOY = { r: 15, h: 10, twin: 8 };
  C.inDecoy = (at, r, p) => Math.abs(p.y - at.y) <= C.DECOY.h && Math.hypot(p.x - at.x, p.z - at.z) <= r;
  // the decoy that draws e, or null (take: it is drawn from now on)
  C.decoyFor = function (e, take) {
    let best = null, bd = Infinity;
    for (const d of C.decoys) {
      if (!(d.t > 0) || !(d.got && d.got.has(e)) && !C.inDecoy(d.pos, d.r || C.DECOY.r, e.pos)) continue;
      const l = Math.hypot(e.pos.x - d.pos.x, e.pos.z - d.pos.z) * (e.lured === d ? 0.8 : 1);
      if (l < bd) { bd = l; best = d; }
    }
    if (best && take && best.got) best.got.add(e);
    return best;
  };
  C.decoyDrop = (e) => { for (const d of C.decoys) if (d.got) d.got.delete(e); };
  // whether a decoy has e now: it goes for that one, not for you (e.lured: enemies.js, hunt.js; on a guest's page the host's word of it, luredT)
  C.luredBy = (e) => !!e && (!!(e.lured && e.lured.t > 0) || e.luredT > G.game.time);
  // how many foes would be drawn from the places L
  C.decoyCount = function (L, r) {
    let n = 0;
    for (const e of G.enemies.list) if (e.alive && !e.dying && !e.ally && !e.isTarget && (!(e.custom || e.boss) || e.hunt) && !(e.def && e.def.ai === 'flee') && L.some((c) => C.inDecoy(c, r, e.pos))) n++;
    return n;
  };
  // how plainly its ring is drawn (another player's: fainter)
  C.decoyShow = (d) => (d.who === undefined ? 1 : 0.45);
  function decoyRing(d) {
    const SC = G.SkillCast;
    if (d.ring === undefined) d.ring = SC && SC.laidRing ? SC.laidRing(d.pos, d.r) : null;
    if (!d.ring) return;
    const k = Math.min(1, (d.t0 - d.t) / 0.25, Math.max(0, d.t) / 0.2) * (d.t < 2 ? 0.35 + 0.65 * (0.5 + 0.5 * Math.cos(d.t * Math.PI * 4)) : 1);
    d.ring.set(0.7 * Math.max(0, k) * C.decoyShow(d));
  }
  // A decoy: a likeness of you the foes go for (enemies.js: their target while it stands). Drawn as your own figure, gun up (avatar.js
  // AV.shade), in one material of its own that its maker may colour (囮 grey-blue, 時の影 and 闇討ち dark); it fades in and out
  // (r: how far it draws, if not DECOY.r)
  C.addDecoy = function (pos, dur, explodeDmg, r) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x8090a0, emissive: 0x203040, roughness: 0.5, transparent: true, opacity: 0.75 });
    let g = null; try { g = G.avatar && G.avatar.shade ? G.avatar.shade(mat) : null; } catch (e) { g = null; }
    const fig = !!g;
    if (fig) { const P = G.player; g.rotation.y = (P ? P.yaw : 0) + Math.PI; } // (facing the way you faced)
    else {
      g = new THREE.Group();
      const body = new THREE.Mesh(G.Props.PG.cyl8, mat); body.scale.set(0.3, 1.2, 0.3); body.position.y = 0.9; g.add(body);
      const head = new THREE.Mesh(G.Props.PG.sph, mat); head.scale.setScalar(0.2); head.position.y = 1.7; g.add(head);
    }
    g.position.copy(pos); G.scene.add(g);
    const d = { pos: pos.clone(), t: dur, t0: dur, sy: dur, mesh: g, mat, fig, explodeDmg, r: r > 0 ? r : C.DECOY.r, got: new Set(), sk: C.curSk, mc: [0.5, 0.7, 1.0] };
    C.decoys.push(d);
    G.sfx.magic(pos);
    return d;
  };
  function updateAllies(dt) {
    for (let i = C.decoys.length - 1; i >= 0; i--) {
      const d = C.decoys[i];
      // (what a blow took off its time, or a skill gave it, since the last frame: the other players' pages are told, coop/fxsync.js)
      if (C.decoyTold && Math.abs(d.t - d.sy) > 0.05) C.decoyTold(d, d.t - d.sy);
      d.t -= dt; d.sy = d.t;
      if (d.fig) {
        // (a figure stands: it breathes, and it fades in over a moment and out over its last half second, from the opacity its maker set)
        if (d.op === undefined) d.op = d.mat.opacity;
        d.mat.opacity = d.op * Math.min(1, (d.t0 - d.t) / 0.15, Math.max(0, d.t) / 0.5);
        d.mesh.position.y = d.pos.y + Math.sin((d.t0 - d.t) * 2.2) * 0.012;
      } else d.mesh.rotation.y += dt * 2;
      decoyRing(d);
      const mc = d.mc || [0.5, 0.7, 1.0];
      if (Math.random() < dt * 6) G.fx.add.spawn(d.pos.x + U.rand(-0.3, 0.3), d.pos.y + U.rand(0.3, 1.8), d.pos.z + U.rand(-0.3, 0.3), 0, 0.5, 0, 0.6, 0.1, 0.02, mc[0], mc[1], mc[2], 0.6, 0, 0);
      if (d.t <= 0) {
        if (d.explodeDmg) C.explode(d.pos.clone().add(V(0, 1, 0)), d.explodeR || 5, d.explodeDmg, { src: 'skill', sk: d.sk });
        if (d.ring) d.ring.free();
        G.scene.remove(d.mesh); C.decoys.splice(i, 1);
      }
    }
    for (let i = C.allies.length - 1; i >= 0; i--) {
      const a = itNow = C.allies[i];
      a.t -= dt;
      a.update(dt);
      if (a.t <= 0 || a.dead) { a.remove(); C.allies.splice(i, 1); }
    }
  }
  // Where what shoots by itself at speed m/s aims: at the middle of a foe, as it stands; a rival in a bout (versus.js) is led - it is never
  // still, and every bolt went by behind it
  C.aimAt = (e, from, speed) => { const c = e.centerPos(); return e.lead ? e.lead(c, c.distanceTo(from) / speed) : c; };
  // automatic ballista turret
  // its shapes, made once (what is shown before it is set down and what the hands carry are made of them too: skillcast_b.js): the stand on
  // three shod legs (its foot at the origin) and the crossbow that turns on it (its pivot at the origin, its bolt to +z), of wood and of iron
  let turG = null;
  C.TURRET = { y: 1.05, range: 32 };
  C.turretGeo = function () {
    if (turG) return turG;
    const X = G.GFX, Ge = X.Geo, rb = (w, h, d, r, at, rot) => Ge.xf(X.makeRbox(w, h, d, r, 1), at, rot), rod = Ge.rod, T = C.TURRET.y;
    const lw = [], li = [], hw = [], hi = [];
    for (let k = 0; k < 3; k++) {
      const a = Math.PI / 2 + k / 3 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), a2 = a + Math.PI * 2 / 3, q = 0.29;
      lw.push(rod([c * 0.045, T - 0.13, s * 0.045], [c * 0.43, 0.07, s * 0.43], 0.034, 6, 0.027));
      li.push(rod([c * 0.415, 0.11, s * 0.415], [c * 0.452, 0, s * 0.452], 0.031, 6, 0.006), rod([c * q, 0.37, s * q], [Math.cos(a2) * q, 0.37, Math.sin(a2) * q], 0.008, 5));
      li.push(rod([c * 0.27, 0.36, s * 0.27], [c * 0.31, 0.39, s * 0.31], 0.042, 6));
    }
    li.push(Ge.xf(Ge.lathe([[0.0004, -0.2], [0.05, -0.2], [0.058, -0.17], [0.058, -0.12], [0.092, -0.105], [0.092, -0.085], [0.034, -0.075], [0.03, -0.045], [0.0004, -0.045]], 14), [0, T, 0]));
    // the stock, its tail bent down to a grip; the bolt lying in its groove
    hw.push(rb(0.078, 0.07, 1.02, 0.012, [0, 0.005, 0.04]), rb(0.058, 0.07, 0.24, 0.014, [0, -0.045, -0.53], [-0.5, 0, 0]), rb(0.1, 0.05, 0.16, 0.012, [0, -0.012, 0.42]));
    hw.push(rod([0, 0.056, -0.13], [0, 0.056, 0.63], 0.0095, 6));
    // the fork it turns in, the groove's irons, the prod of three leaves strapped to the nose, its string drawn back to the nut, the bolt's
    // head and vanes, the windlass at the tail with its two cranks
    for (const s of [-1, 1]) {
      hi.push(rb(0.012, 0.17, 0.07, 0.004, [s * 0.05, -0.055, 0]), rb(0.014, 0.014, 0.74, 0.003, [s * 0.026, 0.045, 0.17]));
      let p0 = [s * 0.02, 0.02, 0.475];
      for (let i = 1; i <= 6; i++) { const u = i / 6, p1 = [s * (0.02 + 0.56 * u), 0.02 + 0.012 * u, 0.475 - 0.2 * u * u]; const g = X.makeRbox(1, 1, 1, 0.12, 1), L = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]); hi.push(Ge.xf(g, [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2], [0, -Math.atan2(p1[2] - p0[2], p1[0] - p0[0]), 0], [L * 1.06, 0.052 - 0.03 * u, 0.026 - 0.013 * u])); p0 = p1; }
      hi.push(rod(p0, [s * 0.012, 0.056, -0.13], 0.0045, 5), rod([s * 0.03, 0.0, 0.44], [s * 0.03, 0.045, 0.5], 0.01, 5));
      hi.push(rod([s * 0.13, -0.005, -0.37], [s * 0.145, -0.005, -0.37], 0.03, 10), rod([s * 0.14, -0.005, -0.37], [s * 0.14, 0.075 * s, -0.37 - 0.05 * s], 0.0085, 5), rod([s * 0.135, 0.075 * s, -0.37 - 0.05 * s], [s * 0.2, 0.075 * s, -0.37 - 0.05 * s], 0.011, 6));
      hi.push(rb(0.002, 0.022, 0.1, 0.0008, [s * 0.012, 0.062, -0.06], [0, 0, s * 0.9]));
    }
    hi.push(rod([-0.14, -0.005, -0.37], [0.14, -0.005, -0.37], 0.017, 8), rod([-0.062, -0.01, 0], [0.062, -0.01, 0], 0.014, 8), rb(0.03, 0.034, 0.03, 0.006, [0, 0.052, -0.145]), rb(0.092, 0.012, 0.012, 0.003, [0, -0.034, -0.16]), rod([0, -0.03, -0.16], [0, -0.095, -0.24], 0.006, 5));
    hi.push(rod([0, 0.056, 0.62], [0, 0.056, 0.655], 0.013, 6), rod([0, 0.056, 0.65], [0, 0.056, 0.74], 0.017, 4, 0.0012));
    turG = { legs: Ge.weld(Ge.merge(lw)), shoes: Ge.weld(Ge.merge(li)), stock: Ge.weld(Ge.merge(hw)), irons: Ge.weld(Ge.merge(hi)) };
    for (const k in turG) turG[k].userData.shared = true;
    return turG;
  };
  // yaw: the way it looks until it has a foe
  C.spawnTurret = function (pos, dur, dmg, yaw) {
    const g = new THREE.Group();
    const mats = G.world.mats, S = C.turretGeo();
    g.add(new THREE.Mesh(S.legs, mats.woodDark), new THREE.Mesh(S.shoes, mats.iron));
    const head = new THREE.Group(); head.position.y = C.TURRET.y; head.rotation.y = yaw || 0; g.add(head);
    head.add(new THREE.Mesh(S.stock, mats.wood), new THREE.Mesh(S.irons, mats.iron));
    g.position.copy(pos); g.traverse((o) => { o.castShadow = true; }); G.scene.add(g);
    G.sfx.mech('boltFwd'); G.fx.dust(pos, V(0, 1, 0), 0x8a8070, 6);
    let cd = 0; const sk = C.curSk;
    return C.addAlly({
      t: dur, mesh: g,
      info() { return { icon: '🏹', name: 'タレット', t: this.t, tMax: dur }; },
      update(dt) {
        cd -= dt;
        const e = C.prey(pos, C.TURRET.range);
        if (!e) return;
        const tp = e.centerPos();
        const from = pos.clone(); from.y += 1.1;
        head.lookAt(tp);
        if (cd <= 0 && G.world.los(from, tp)) {
          cd = 0.55 / (this.rate || 1);
          const dir = C.aimAt(e, from, 70).sub(from).normalize();
          C.spawnProjectile({ kind: 'arrow', pos: from.clone().addScaledVector(dir, 0.6), vel: dir.multiplyScalar(70), grav: 2, owner: 'player', dmg, radius: 0.12, info: { src: 'ally', sk, noMarker: true } });
          G.sfx.launcher('crossbow');
        }
      },
      remove() { G.scene.remove(g); G.fx.dust(pos, V(0, 1, 0), 0x8a8070, 6); },
    });
  };

  // ---------------- player passive auras (orbit blades / guard orbs) ----------------
  let bladeMeshes = [], orbMeshes = [];
  function updateAuras(dt) {
    const pl = G.player;
    const nb = pl.buffs.get('z_blades') || 0;
    const skillBlades = pl.bladesT > 0 ? pl.bladesN || 6 : 0;
    const total = nb * 2 + skillBlades;
    while (bladeMeshes.length < total) {
      // a blade: a long double-edged leaf of steel with a faint glow, lying along its path
      const m = new THREE.Mesh(G.Props.PG.oct3, new THREE.MeshStandardMaterial({ color: 0xe0e8ff, metalness: 1, roughness: 0.18, emissive: 0x5068a8, emissiveIntensity: 0.8 }));
      m.scale.set(0.09, 0.025, 0.55); G.scene.add(m); bladeMeshes.push(m);
    }
    for (let i = 0; i < bladeMeshes.length; i++) bladeMeshes[i].visible = i < total;
    const t = G.game.time, nB = nb * 2;
    // each ring of blades is evenly spaced on its own; the band they sweep (their reach either side, 1.2 m) is drawn behind them
    if (!C._spinA) { C._spinA = G.vfx.spinRing(); C._spinB = G.vfx.spinRing(); }
    C._spinA.set(pl.pos, pl.pos.y + 1.0, 2.0, 1.2, Math.max(1, nB), t * 3.2, nB ? 0.75 : 0, 0xd0dcff);
    C._spinB.set(pl.pos, pl.pos.y + 1.0, pl.bladesR || 3.0, 1.2, Math.max(1, skillBlades), t * 3.2 + 0.3, skillBlades ? 0.9 : 0, pl.bladesUlt ? 0xe0c8ff : 0xc0d8ff);
    for (let i = 0; i < total; i++) {
      const own = i < nB, a = own ? t * 3.2 + i / nB * Math.PI * 2 : t * 3.2 + 0.3 + (i - nB) / skillBlades * Math.PI * 2;
      const r = own ? 2.0 : pl.bladesR || 3.0;
      const m = bladeMeshes[i];
      m.position.set(pl.pos.x + Math.cos(a) * r, pl.pos.y + 1.0, pl.pos.z + Math.sin(a) * r);
      m.rotation.set(0, -a, 0);
      for (const e of G.enemies.inRadius(m.position, 0.9 + 0.3)) {
        const k = own ? '_bladeT' : '_bladeS';
        if ((e[k] || 0) > t) continue; // (a clock for each ring: 浮かぶ剣 took the turns of 回転刃 and 剣舞 when both ran)
        e[k] = t + (own ? 0.35 : 0.35 * 6 / skillBlades); // (刃の追加: more blades in the ring cut that much oftener, and not only look it)
        C.damageEnemy(e, i < nb * 2 ? C.scale(14) : pl.bladesDps * 0.35, { src: 'skill', sk: i < nb * 2 ? null : pl.bladesSk, rk: i < nb * 2 ? 'b:z_blades' : undefined, ult: i >= nb * 2 && pl.bladesUlt, proc: true, noMarker: true });
        G.fx.sparks(m.position, null, 4, 0xe0e8ff, 4);
      }
    }
    // guard orbs
    const no = pl.has('z_orbs') ? 3 : 0;
    while (orbMeshes.length < no) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0xc0d8ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      sp.scale.setScalar(0.45); G.scene.add(sp); orbMeshes.push(sp);
    }
    pl.orbPositions = [];
    const ot = pl.orbClock ? pl.orbClock() : t; // (orbClock: a clock that somebody else goes by too)
    for (let i = 0; i < orbMeshes.length; i++) {
      orbMeshes[i].visible = i < no;
      if (i >= no) continue;
      const a = -ot * 2 + i / no * Math.PI * 2;
      orbMeshes[i].position.set(pl.pos.x + Math.cos(a) * 1.3, pl.pos.y + 1.2 + Math.sin(ot * 3 + i) * 0.2, pl.pos.z + Math.sin(a) * 1.3);
      pl.orbPositions.push(orbMeshes[i].position);
    }
  }

  C.soulBolt = function (pos, dmg, target) {
    const t = target || G.enemies.nearest(pos, 30);
    if (!t) return;
    const dir = t.centerPos().sub(pos).normalize();
    dir.y += 0.4; dir.normalize();
    C.spawnProjectile({ kind: 'soul', pos: pos.clone(), vel: dir.multiplyScalar(22), owner: 'player', dmg, homing: 9, target: t, radius: 0.3, life: 3, info: { src: 'buff', proc: true, noMarker: true } });
  };

  // (each by itself: what throws keeps none of the others from going on, util.js G.fault; itNow: the thing of the list in hand)
  const offMesh = (o) => { if (o.mesh) G.scene.remove(o.mesh); };
  const LISTS = [['弾', updateProjectiles, () => C.projectiles, (p) => { if (p.mesh) releaseMesh(p.mesh); }], ['地面の効果', updateZones, () => C.zones, (z) => G.vfx.zoneEnd(z)], ['落とし物', updatePickups, () => C.pickups, offMesh],
    ['地雷', updateMines, () => C.mines, offMesh], ['感圧信管', updateLaid, () => C.laid, offLaid], ['設置物', updateAllies, () => C.allies, (a) => a.remove()], ['光輪', updateAuras], ['防御', updateDefence], ['爆風', updateSlams]];
  C.update = function (dt) {
    if (G.Elem) try { G.Elem.update(dt); } catch (e) { G.fault('属性', e); }
    for (const [k, f, list, off] of LISTS) { itNow = null; try { f(dt); } catch (e) { if (list) G.faultOf(k, e, list(), itNow, off); else G.fault(k, e); } }
    itNow = null;
  };
  // ---- 爆風 (擲弾兵, classes.js CL.slam): a foe a blast of yours throws is watched for 0.6 s; meeting a wall while still flying (1 m/s
  // and faster, its own walking not counted: that is not in vel) it is stunned for 1 s and takes half the blast's damage again, once.
  // A foe the host runs is watched there (coop/host.js, from the blow sent up) ----
  C.slams = [];
  C.slamWatch = function (e, dmg, info) {
    if (!e || !e.alive || C.unmoved(e) || e._rep || !(dmg > 0)) return;
    e._blastHold = G.game.time + 0.35; // (while it flies it cannot dig its feet in: C.speedMul; else its own steps toward you undo the throw)
    for (const s of C.slams) if (s.e === e) { s.t = 0.6; s.dmg = Math.max(s.dmg, dmg); return; }
    const x = info || {};
    // (a friend's blow, from the host's side: its plain damage, none of the host's own boons on it, as the friend's hits are taken)
    const hi = x.remote !== undefined ? { src: 'dot', silent: true, noBuffs: true, remote: x.remote, proc: true, noSkOn: true, slamHit: true }
      : { src: 'explosion', grenade: !!x.grenade, weapon: x.weapon, sk: x.sk, noMarker: true, slamHit: true, rk: 'o:slam' };
    C.slams.push({ e, dmg, t: 0.6, wait: 0.03, info: hi, dx: x.dir && e.rival ? x.dir.x : undefined, dz: x.dir && e.rival ? x.dir.z : undefined });
  };
  // (a rival in a bout is moved by its own page, coop/versus.js: here it is asked whether it has a wall close before it, the way it was thrown)
  C.metWall = (e, dx, dz) => { const l = Math.hypot(dx, dz); return l > 1e-3 && !!G.world.raycast(e.centerPos(), V(dx / l, 0, dz / l), (e.radius || 0.5) + 0.3, { bars: true }); };
  // (A foe thrown up to a wall is often stopped short of touching it: enemies.js halts a body where floor it cannot walk to begins - the
  // strip along a wall, a step, a pit's lip - and drops its speed to nothing. Stopped dead like that while still flying (1.5 m/s and
  // faster the frame before), it has met the wall too: the way it was going says where)
  function updateSlams(dt) {
    for (let i = C.slams.length - 1; i >= 0; i--) {
      const s = C.slams[i], e = s.e; s.t -= dt; s.wait -= dt;
      if (!e.alive || e.dying || s.t <= 0) { C.slams.splice(i, 1); continue; }
      const sp = Math.hypot(e.vel.x, e.vel.z), pv = s.pv || 0;
      if (sp > 0.01 && !e.rival) { s.dx = e.vel.x / sp; s.dz = e.vel.z / sp; }
      s.pv = sp;
      if (s.wait > 0 || !(e.rival ? s.dx !== undefined && C.metWall(e, s.dx, s.dz) : (e.hitWallFlag && sp >= 1) || (pv >= 1.5 && sp < 0.05 && s.dx !== undefined))) continue;
      C.slams.splice(i, 1);
      const c = e.centerPos(), at = c.clone(); at.x += s.dx * e.radius; at.z += s.dz * e.radius;
      G.fx.dust(at, V(-s.dx, 0.3, -s.dz), 0x7a6e5e, 9); G.fx.sparks(at, null, 6, 0xd8c8a0, 4);
      if (G.sfx.bodySlam) G.sfx.bodySlam(at); else G.sfx.impact(at, 'stone');
      if (P.pos.distanceTo(at) < 14) P.addShake(0.12, at);
      e.vel.x *= 0.2; e.vel.z *= 0.2;
      C.stun(e, 1);
      C.damageEnemy(e, s.dmg, s.info);
      G.fx.dmgNum(c.clone().add(V(0, 0.5, 0)), '叩きつけ', 'immune');
      e._slamT = G.game.time;
    }
  }
  C.clear = function () {
    C.slams.length = 0;
    for (const p of C.projectiles) releaseMesh(p.mesh);
    C.projectiles.length = 0;
    C.clearLaid();
    C.zones.length = 0;
    for (const p of C.pickups) G.scene.remove(p.m);
    C.pickups.length = 0;
    for (const m of C.mines) releaseMesh(m.mesh);
    C.mines.length = 0;
    // (true: the area is left - they are gone with it, and neither go off nor crumble)
    for (const a of C.allies) a.remove(true);
    C.allies.length = 0;
    // (the hired one too: kept from a run that is over, foes went on aiming at where it last stood. Each area gives it anew: rooms2.js)
    if (G.Rooms2 && G.Rooms2.mercAlly) { G.Rooms2.mercAlly.dead = true; G.Rooms2.mercAlly = null; }
    for (const d of C.decoys) { d.t = 0; if (d.ring) d.ring.free(); G.scene.remove(d.mesh); }
    C.decoys.length = 0;
    for (const w of C.walls) w.remove(true);
    C.walls.length = 0;
  };
  C.collectAllPickups = function () { for (const p of C.pickups) { if (p.kind === 'orb') continue; p.homing = true; p.t = Math.max(p.t, 2); } }; // (a drop of healing waits for one who needs it)
})();
