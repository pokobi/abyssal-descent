'use strict';
// The moves of the foes that had two of their own already (foemoves.js): both plain, but for the miner's charge and the turnkey's locks,
// which are strong ones.
(function () {
  const MV = G.FoeMoves, E = G.enemies, O = MV.OLD, old = MV.old, sub = MV.sub;
  MV.set('spider', [O.pounce, O.web]);
  // (the beetle's bite: drawn back on its legs with its jaws wide, then all of it thrown forward as they shut; and settled again)
  const bite = Object.assign({}, O.bite, {
    pose(e, J, q) {
      const w = q.ph ? 0 : MV.ease(q.w * 1.6), k = q.ph ? MV.bump(q.k, 0, 0.05, 0.14, 0.42) : 0, g = q.ph ? 1.15 * (1 - MV.ease(q.k / 0.06)) - 0.3 * k : 0.85 * w;
      q.add(J.body.position, 'z', -0.16 * w + 0.36 * k); q.add(J.body.position, 'y', 0.03 * w - 0.05 * k); q.add(J.body.rotation, 'x', -0.14 * w + 0.12 * k);
      q.add(J.head.rotation, 'x', -0.12 * w - 0.1 * k); q.add(J.head.position, 'z', 0.06 * k);
      J.mand.forEach((m, i) => q.add(m.rotation, 'y', (i ? 1 : -1) * g));
    },
  });
  MV.set('beetle', [O.charge, bite]);
  MV.CLOSE.beetle = [(e) => E.ARM.bite(e) - 0.25, 4];
  MV.set('ff_bonecrawler', [sub('fa_bone', 0, 'leap'), sub('fa_bone', 1, 'crawl')]);
  MV.set('ff_crow', [sub('fa_crow', 0, 'peck'), sub('fa_crow', 1, 'spear')]);
  MV.set('ff_dog', [sub('fa_dog', 0, 'bite'), sub('fa_dog', 1, 'vault')]);
  // (how near each of these comes for its short blow: the fork's, the key's)
  MV.CLOSE.ff_ghoul = [(e) => 2.05 * e.model.scale, 1e9]; MV.CLOSE.ff_turnkey = [(e) => 1.7 * e.model.scale, 4];
  MV.set('ff_ghoul', [sub('fa_ghoul', 1, 'rake'), sub('fa_ghoul', 0, 'drop')]);
  MV.set('ff_robber', [sub('fa_robber', 1, 'lantern'), sub('fa_robber', 0, 'dirt')]);
  MV.set('ff_leech', [old('ambush'), old('slime')]);
  MV.set('ff_voidray', [old('shadowpass'), old('sting')]);
  MV.set('ff_stoker', [old('ladle'), old('cinders')]);
  MV.set('ff_miner', [old('pickstrike'), old('blast', 'b')]);
  MV.set('ff_turnkey', [old('keythrust'), old('lock', 'b')]);

  // ------------------------------------------------ what the older blows show (enemies.js, fieldfoes.js, fieldfoes_b.js; MV.seen), here and on every other
  // screen: the pictures of one, and those of its sounds that nothing else tells the others of (a burst, a stone broken, steel on steel). Its
  // growls, swings and grinding of stone go by themselves, and are left where the blow is worked out
  const U = G.U, V = U.V, P = () => G.player, UP = () => V(0, 1, 0), rock = () => G.world.mats.rock, PIC = MV.V;
  const nova = (c, R, T, ground, style) => G.vfx.nova(c.clone(), R, T, { style: style || 'shock', dome: false, ground, walls: 1.1 });
  // the ground felt: k where it struck, less with the way from there. (jolt: k itself, by whoever is near)
  const felt = (PIC.felt = (c, k) => P().addShake(Math.max(0, k - MV.at().distanceTo(c) * 0.04)));
  const jolt = (PIC.jolt = (c, k) => { if (MV.heard(c)) P().addShake(k); });
  PIC.thud = (c, v) => G.sfx.explosion(c, v);
  PIC.swung = (c) => { if (MV.heard(c, 10)) G.sfx.melee(false); };   // (a swing not heard from a place: only by those beside it)
  // ---- enemies.js
  PIC.slam = (c, R) => {
    G.vfx.nova(c, R, 0.12, { style: 'shock', dome: false, walls: 1.1 }); G.fx.debris(c.clone().add(V(0, 0.3, 0)), rock(), 6, 0.2, 6); G.fx.dust(c, UP(), 0x8a7a60, 14); G.fx.decal(c.clone().setY(c.y + 0.02), UP(), 'crack', R * 1.4, true);
    G.sfx.explosion(c, 0.5); felt(c, 0.6);
  };
  PIC.splat = (c, r) => { G.fx.ring(c, r, 0x6aa040, 0.35); G.vfx.area(c.clone(), r, 'acid', 0.4); };
  PIC.crash = (c, at) => { G.sfx.explosion(c, 0.3); jolt(c, 0.2); G.fx.dust(at, null, 0x8a7a60, 8); };
  // (r: how wide the shield put on it is; 0: healed)
  PIC.mend = (a, b, r) => { G.vfx.tube(a, b, 0.22, 0x7ac8ff, 0.5, { alpha: 0.7, speed: 6 }); if (r) G.fx.bubble(b, r, 0xbfe2ff); else G.fx.dmgNum(b, '+回復', 'heal'); };
  PIC.upburst = (c) => { G.fx.debris(c, rock(), 10, 0.3, 7); G.fx.dust(c, UP(), 0x7a6a50, 16); G.sfx.explosion(c, 0.6); };
  // ---- fieldfoes.js
  PIC.dive = (c, R) => { nova(c, R, 0.12, 0xc8a070); G.fx.dust(c, UP(), 0x8a7a60, 12); G.sfx.explosion(c, 0.4); };
  PIC.risen = (c) => { G.fx.dust(c, UP(), 0x6a5a48, 10); G.fx.debris(c.clone().setY(c.y + 0.3), rock(), 5, 0.12, 4); };
  PIC.tinted = (who, k, t) => { if (MV.isMe(who)) G.ui.tint(k, t); };   // (before the eyes of whoever was taken hold of, and nobody else)
  PIC.wetGrip = (c) => G.fx.norm.spawn(c.x, c.y + 0.4, c.z, 0, 2, 0, 0.6, 0.3, 0.1, 0.5, 0.7, 0.8, 0.6, 4, 0);
  PIC.slagSlam = (c, R) => { nova(c, R, 0.12, 0xff7030, 'fire'); G.fx.debris(c.clone().add(V(0, 0.3, 0)), rock(), 6, 0.2, 6); G.sfx.explosion(c, 0.6); felt(c, 0.6); };
  PIC.shards = (rows) => { for (const [h, pts] of rows) G.vfx.spikes(pts, { kind: 'ice', r: 0.55, h, n: 1, dur: 0.8, step: 0.025 }); };
  PIC.rocks = (c, R) => { G.fx.debris(c.clone().setY(c.y + 6), rock(), 7, 0.45, 6); G.fx.dust(c, UP(), 0x7a6e60, 10); G.vfx.nova(c.clone(), R, 0.12, { style: 'shock', dome: false, ground: 0x9a8a70 }); };
  PIC.tremor = (c, R) => { G.vfx.nova(c.clone(), R, 0.14, { style: 'shock', dome: false, ground: 0x9a70d0 }); G.fx.dust(c, UP(), 0x6a5a80, 10); };
  // (from o on the floor along f, R long, half as wide either way; up: how high over the floor it is that walls are looked for)
  PIC.gust = (o, f, R, half, up) => {
    const W = G.fx.wallsAt(o, up, R, Math.atan2(f.z, f.x), half + 0.06); G.vfx.fan(o.clone().setY(o.y + 0.05), f, R, half, 0.45, { col: 0xdff0ff, walls: up });
    // (what it carries with it, too, gets no further than the first wall)
    for (let i = 0; i < 14; i++) { const d = MV.H.turn(f, (Math.random() - 0.5) * half * 2), r = Math.random() * Math.min(R, W.at(Math.atan2(d.z, d.x)) - 0.15), q = o.clone().addScaledVector(d, Math.max(0, r)), y = o.y + 0.5 + Math.random() * 2, v = Math.min(14, E.clearTo(q, f, 7, 1.1) / 0.5); G.fx.norm.spawn(q.x, y, q.z, f.x * v, 0.5, f.z * v, 0.5, 0.25, 0.6, 0.9, 0.95, 1, 0.4, 0, 0); }
  };
  PIC.shockGrip = (to, hands, col) => {
    for (const h of hands) G.fx.arcBolt(h, to.clone().add(V((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.3)), { col, w: 0.045, life: 0.14, branches: 1, rough: 0.3 });
    G.fx.sparks(to, null, 8, 0xd8e4ff, 4);
  };
  PIC.discharge = (c, R, tip, col) => {
    nova(c, R, 0.3, 0xa8c0ff, 'emp');
    for (let i = 0; i < 5; i++) { const a = Math.random() * 6.283, v = V(Math.cos(a), 0, Math.sin(a)), q = c.clone().addScaledVector(v, E.clearTo(c, v, R * 0.8, 1.1)).setY(c.y + 0.05); G.fx.arcBolt(tip, q, { col, w: 0.05, life: 0.13, branches: 1, rough: 0.3 }); }
    G.fx.flash(tip, 0xbcd4ff, 12, 0.12, 8);
  };
  // ---- fieldfoes_b.js
  PIC.oreFall = (L) => { for (const q of L) G.fx.sparks(q.clone().setY(q.y + 0.2), UP(), 4, 0x80e8ff, 3); };
  PIC.oreBurst = (L, R) => { for (const q of L) { nova(q, R, 0.12, 0x60c8e8); G.fx.sparks(q.clone().setY(q.y + 0.3), null, 6, 0xa0f0ff, 5); } };
  // (the charge on the floor: its fuse, from when it lands till it goes. Thrown, it goes whatever becomes of the one who threw it)
  PIC.fuse = (c, fly, T) => { let t = 0; MV.goOn(fly + T, (dt) => { t += dt; if (t > fly && Math.random() < dt * 30) G.fx.sparks(c.clone().setY(c.y + 0.2), UP(), 1, 0xffc060, 2); }); };
  PIC.blast = (c, R) => { nova(c, R, 0.14, 0xff7030, 'fire'); G.fx.dust(c, UP(), 0x6a5a48, 14); G.fx.debris(c.clone().setY(c.y + 0.3), rock(), 6, 0.2, 6); };
  PIC.roofFall = (L) => { for (const q of L) { G.fx.debris(q.clone().setY(q.y + 3.5), rock(), 6, 0.4, 4); G.fx.dust(q, UP(), 0x7a6e60, 8); } };
  PIC.pickCracks = (lines, len) => {
    for (const [a, b] of lines) for (let k = 1; k <= 3; k++) G.fx.dust(a.clone().lerp(b, k / 3), UP(), 0x6a5a48, 3);
    // (the cracks themselves: the floor's own stone broken up along all three, one after the other from the pick)
    const pts = []; for (let k = 1.1; k < len; k += 0.62) for (const [a, b] of lines) if (k < a.distanceTo(b)) pts.push(a.clone().lerp(b, k / a.distanceTo(b)));
    if (pts.length) G.vfx.spikes(pts, { kind: 'rock', r: 0.45, h: 0.55, n: 2, dur: 0.6, step: 0.004 });
  };
  PIC.cinders = (c, R) => { G.fx.sparks(c.clone().setY(c.y + 0.3), UP(), 14, 0xffa040, 5); G.fx.ring(c.clone().setY(c.y + 0.08), R, 0xff7a28, 0.35); };

  // ---- foeskill.js
  PIC.skillSound = (k, c, el) => { if (G.sfx.foeSkill) G.sfx.foeSkill(k, c, el); };
  PIC.bashEnd = (at, c) => { G.fx.dust(at, null, 0x8a7a60, 8); if (G.sfx.clang) G.sfx.clang(c); };

  // ------------------------------------------------ what the older attacks go on showing (foemoves.js MV.C): the like of it on the screens that do not work them out
  const R = Math.random, back = (e, y) => V(-Math.sin(e.yaw), y, -Math.cos(e.yaw));
  // thrown up behind one that runs: n of them a second, y how steeply (bare: straight up), seen while `when` holds
  const wake = (n, y, col, when, bare) => ({ row: (e, A) => (when(A) ? [] : null), fx(e, a, dt) { if (R() < dt * n) G.fx.dust(e.pos.clone(), bare ? V(0, y, 0) : back(e, y), col, 1); } });
  const struck = (A) => A.t >= A.wind;
  Object.assign(MV.C, {
    // (a worm under the floor: the ground working over it)
    burrow: { fx(e, a, dt) { if (R() < dt * 12) { const y = G.world.navFloor(e.pos.x, e.pos.z, e.pos.y); G.fx.dust(V(e.pos.x, (isFinite(y) ? y : e.pos.y) + 0.05, e.pos.z), UP(), 0x6a5a48, 2); } } },
    charge: { row: (e, A) => (A.t < A.wind && !A.bite ? [] : null), fx(e, a, dt) { if (R() < dt * 18) G.fx.dust(e.pos, UP(), 0x7a6a50, 1); } },
    rockthrow: { row: (e, A) => (A.t < A.wind ? [] : null), fx(e, a, dt) { if (R() < dt * 14) G.fx.dust(e.model.J.rock.getWorldPosition(V()), V(0, -1, 0), 0x8a8070, 1); } },
    lancecharge: wake(30, 0.6, 0x6a6050, struck),
    surge: wake(25, 0.5, 0x6a6050, (A) => struck(A) && A.stop == null),
    oreroll: wake(25, 0.5, 0x5a5a60, struck),
    crawl: wake(20, 0.4, 0x9a907c, (A) => struck(A) && A.rise == null, true),
    ambush: wake(25, 1, 0x8ab0a8, (A) => struck(A) && A.ph === 'swim', true),
    shadowpass: { row: (e, A) => (struck(A) ? [] : null), fx(e, a, dt) { if (R() < dt * 20) G.fx.smoke(e.pos.clone(), 1, 0.4, 0x1a1428, 0.5, 0.8); } },
    // (its fire: from wherever it stands and turns to by now)
    flame: { far: true, row: (e, A) => (struck(A) ? [] : null), fx(e, a, dt, o) { if ((o.n = (o.n || 0) - dt) <= 0) { o.n = 0.25; G.FieldFoes.puff(e, G.FieldFoes.jet(e)); } } },
    // (the ray: its far end, and whether that is a wall; and the far ends of those on either side of it, foemoves_f.js)
    sunray: {
      far: true, row: (e, A) => (struck(A) && A.at ? [A.at.x, A.at.y, A.at.z, A.wall ? 1 : 0].concat(...(A.more || []).map((q) => [q.x, q.y, q.z])) : null),
      fx(e, a, dt, o) {
        const c = e.centerPos(), p = V(a[0], a[1], a[2]), L = o.rays || (o.rays = []), ray = (i, q) => { L[i] = G.vfx.hold(L[i], 0xffa040, 0xfff0c0); L[i].set(c, q, 0.6); };
        ray(0, p); for (let i = 4; i + 2 < a.length; i += 3) ray((i - 1) / 3, V(a[i], a[i + 1], a[i + 2]));
        if (a[3] && R() < dt * 20) G.fx.sparks(p, c.sub(p).normalize(), 2, 0xffc080, 3);
      },
    },
    // (the chain: on its way to that point and left lying to it; or to the one it caught - a player by their number, anyone else by where they are)
    hook: {
      far: true, row: (e, A) => (!struck(A) || !A.at ? null : !A.caught ? [A.at.x, A.at.y, A.at.z] : A.who >= 0 ? [A.who] : [A.held.x, A.held.y + 1, A.held.z, 1]),
      fx(e, a, dt, o) {
        const c = e.centerPos(); let p;
        if (a.length === 1) { const w = MV.where(a[0]); if (!w) return; p = w.clone().setY(w.y + 1); }
        else { p = V(a[0], a[1], a[2]); if (a.length === 3) p.sub(c).multiplyScalar(Math.min(1, o.t * 34 / (p.length() || 1))).add(c); }
        o.ray = G.vfx.hold(o.ray, 'chain'); o.ray.set(c, p, 0.055);
      },
    },
  });
})();
