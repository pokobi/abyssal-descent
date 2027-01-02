'use strict';
// Field foes made anew (2026-12-17, first stage: what they do and how they move; their bodies are borrowed for now):
//   地下墓所 骨蜘蛛       springs off the niche wall beside it at you / falls apart, crawls along the floor and rises under you
//   古戦場   大ガラス     climbs over you under the open sky and drops a spear / hangs before your face pecking (your sight dims)
//   廃村     人喰いの村人 drops off a roof onto you / hooks you with its fork and drags you into the pack
//   墓地     墓荒らし     throws its oil lantern (the oil burns) / flings grave dirt in your face (sight dims, slowed)
//   墓地     野犬         leaps a fence or a gravestone onto you / bites and hangs on (slowed, bitten again and again)
//   城門     牢番         drops a cage from the vault over you (held in it) / shoulders you into the wall behind you
//   城門     囚人         throws its iron ball and drags it back along the floor (jump the chain) / sweeps its chain at your shins
// Each has two, chosen by distance and the lie of the ground (SUB lists below, in order). They hook fieldfoes.js's attack table.
// What a strike shows (a falling spear, a cage, a ball on its chain) is made on every screen: show() makes it here and hands it to
// G.FieldFoesA.net (set by the shared game, coop/sync.js); the marks on the floor, the hits, the zones go as every foe's do.
(function () {
  const E = G.enemies, U = G.U, V = U.V;
  const K = G.FieldFoes.K;
  const C = () => G.combat, Pl = () => G.player, W = () => G.world;
  const FA = (G.FieldFoesA = { net: null });

  // ---------------------------------------------------------------- the foes
  const ENEMIES = G.ENEMIES;
  const base = { variant: 'field', vicon: '', flyer: false, hover: false, big: false, elem: null, el: null, elRes: null, shield: 0, revive: false, dodge: false, aura: false, undead: false, frontArmor: 0, split: false, web: false, cloak: false, blink: false, color: null, eye: null, orn: null, special: false, fieldFoe: true };
  const add = (o) => { const d = Object.assign({}, base, o); d.minArea = d.unlockK * 5 + 1; d.desc = d.desc + `\n【${G.Run && G.Run.FIELD_NAME ? o.fields.map((f) => G.Tex.BIOMES[f] ? G.Tex.BIOMES[f].name : f).join('・') : ''}限定】`; ENEMIES.push(d); return d; };
  add({ id: 'ff_ghoul', fields: ['hamlet'], plan: 'villager', name: '人喰いの村人', icon: '🧟', hp: 80, dmg: 13, speed: 6.4, size: 1, attack: 'fa_ghoul', range: 3.4, cd: 1.6, ai: 'flank', h: 1.6, undead: true, sound: 'groan', pitch: 0.9, unlockK: 0, rarity: 'common', pack: true,
    desc: '村を捨てきれなかった者の成れの果て。屋根の上から獲物へ跳び下りる。熊手で引き寄せて群れで囲む。' });
  add({ id: 'ff_bonecrawler', fields: ['catacombs'], plan: 'spider', name: '骨蜘蛛', icon: '🦴', hp: 70, dmg: 12, speed: 8.6, size: 0.95, attack: 'fa_bone', range: 9, cd: 2.2, ai: 'flank', h: 0.8, revive: true, undead: true, sound: 'chitter', pitch: 1.2, unlockK: 1, rarity: 'uncommon', color: '#d8cdb4', eye: '#80ff60', orn: 'bones',
    desc: '納骨堂の骨が寄り集まった蜘蛛。壁を蹴って飛びかかる。崩れて床を這い、足元で組み上がる。倒しても数秒後に起き上がる。' });
  add({ id: 'ff_crow', fields: ['battlefield'], plan: 'bat', name: '大ガラス', icon: '🐦‍⬛', hp: 38, dmg: 7, speed: 11, size: 0.8, attack: 'fa_crow', range: 20, cd: 2.6, ai: 'flyer', flyer: true, h: 0.8, sound: 'screech', pitch: 1.1, unlockK: 0, rarity: 'common', pack: true, color: '#1c1a20', eye: '#ff3a2a',
    desc: '戦場の屍をついばむ黒い鴉。拾った槍を空から落とす。近づくと顔に張りついて目をつつく。一羽は脆い。' });
  add({ id: 'ff_robber', fields: ['grave'], plan: 'villager', name: '火付けの墓荒らし', icon: '🏮', hp: 110, dmg: 11, speed: 4.6, size: 1, attack: 'fa_robber', range: 16, cd: 3.0, ai: 'ranged', h: 1.7, undead: true, sound: 'groan', pitch: 1.0, unlockK: 0, rarity: 'common', color: '#5a5048', eye: '#ffb060',
    desc: '夜ごと墓を掘り返す男。油のランタンを投げつけて火を広げる。近づくと墓土を浴びせて目をくらます。' });
  add({ id: 'ff_dog', fields: ['grave'], plan: 'hound', name: '墓場の野犬', icon: '🐕', hp: 60, dmg: 10, speed: 8.6, size: 0.9, attack: 'fa_dog', range: 2.3, cd: 1.8, ai: 'flank', h: 1.0, sound: 'snarl', pitch: 1.15, unlockK: 0, rarity: 'common', pack: true, color: '#4a4036', eye: '#ffd070',
    desc: '墓地をうろつく痩せた犬。柵も墓石も跳び越えて襲う。噛みついたら離さない。' });
  add({ id: 'ff_jailer', fields: ['gate'], plan: 'knight', name: '檻落としの牢番', icon: '🔑', hp: 200, dmg: 20, speed: 4.2, size: 1.05, attack: 'fa_jailer', range: 3.0, cd: 3.4, ai: 'melee', h: 2.0, undead: true, sound: 'groan', pitch: 0.75, unlockK: 1, rarity: 'uncommon', color: '#4a4440', eye: '#ffb050',
    desc: '城門の牢を預かる番人。天井から檻を落として獲物を閉じ込め、体当たりで壁へ突き飛ばす。鍵束を振って囚人を呼ぶ。' });
  add({ id: 'ff_prisoner', fields: ['gate'], plan: 'villager', name: '鉄球の囚人', icon: '🔗', hp: 150, dmg: 17, speed: 4.0, size: 1.05, attack: 'fa_prisoner', range: 3.0, cd: 2.8, ai: 'melee', h: 1.75, undead: true, sound: 'groan', pitch: 0.7, unlockK: 1, rarity: 'common', color: '#5e564c', eye: '#ff8a50',
    desc: '鉄球を足に繋がれたままの囚人。鉄球を投げつけて鎖ごと引き戻す。足元を薙ぐ鎖は跳んでかわせ。鎖をちぎると走って襲ってくる。' });
  G.ENEMY_BY_ID = Object.fromEntries(ENEMIES.map((e) => [e.id, e]));

  // ---------------------------------------------------------------- shared pieces (as fieldfoes.js's own)
  const endA = (e, cd) => { e.attackState = null; e.atk = 0; e.wind = 0; e.atkCd = (cd ?? e.def.cd) * (e.eliteMod && e.eliteMod.id === 'rage' ? 0.7 : 1) * U.rand(0.85, 1.2); if (e.tele) { G.fx.endTelegraph(e.tele); e.tele = null; } };
  const hitP = (e, tgt, dmg, src) => {
    if (tgt.decoy) { tgt.decoy.t -= 1; return 0; } if (tgt.ally) { tgt.ally.hurt(dmg, e.def.elem); return 0; }
    const P = Pl(), dealt = C().damagePlayer(dmg, { src: src || 'melee', attacker: e, pos: e.pos.clone(), elem: e.def.elem });
    if (e.mut && dealt > 0) G.Depth.onPlayerHit(e, dealt);
    if (e.eliteMod && e.eliteMod.id === 'vamp') e.hp = Math.min(e.maxHp, e.hp + dmg * 0.35);
    return dealt;
  };
  const isP = (tgt) => tgt === Pl() || !!tgt.isPlayer;
  const hd = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
  const segDistH = (p, a, b) => { const abx = b.x - a.x, abz = b.z - a.z, l2 = abx * abx + abz * abz || 1e-6; const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / l2)); return Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t)); };
  // struck along a blow from a to b (hw: half as wide): not behind where it starts, and no farther past its end than half of you
  const inStrip = (p, a, b, hw) => { const x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z) || 1e-6, u = ((p.x - a.x) * x + (p.z - a.z) * z) / l; return u > -0.1 && u < l + 0.3 && Math.abs((p.x - a.x) * z - (p.z - a.z) * x) / l < hw; };
  // the floor under a point (from just over it); null over the void
  const floorAt = (x, y, z) => { const f = W().floorBelow(x, y + 0.5, z); return f > -50 ? f : null; };
  const spotOf = (p) => { const f = floorAt(p.x, p.y, p.z); return f == null ? null : V(p.x, f, p.z); };
  // (what runs over the floor and is jumped by feet up over their own floor: how high that is, enemies.js E.all low)
  const overFloor = (up) => (t) => { const f = floorAt(t.pos.x, t.pos.y, t.pos.z); return f == null ? undefined : f + up; };
  const flat = (x, z) => { const l = Math.hypot(x, z) || 1; return V(x / l, 0, z / l); };
  const ring = (e, c, r, dur, col) => { e.tele = G.fx.telegraph(c.clone().setY(c.y + 0.02), r, dur, col); };
  const lane = (a, b, w, dur, col) => G.fx.teleLine(a, b, w, dur, col);
  const arr = (v) => [Math.round(v.x * 100) / 100, Math.round(v.y * 100) / 100, Math.round(v.z * 100) / 100];
  const v3 = (a) => V(a[0], a[1], a[2]);
  // a ballistic leap to `to` taking T s (the walkers' gravity, 22: enemies.js physics). Its run along the ground is given back each
  // frame as the move (fly below); the rise and fall are the body's own
  const leap = (e, A, to, T, vy) => {
    const dx = to.x - e.pos.x, dz = to.z - e.pos.z, L = Math.hypot(dx, dz) || 1e-3;
    A.lv = { x: dx / L, z: dz / L, sp: L / T, T, t0: A.t };
    e.vel.x = 0; e.vel.z = 0; e.leapUp(vy ?? (to.y - e.pos.y + 11 * T * T) / T, to, T);
  };
  const fly = (A) => (A.lv && A.t - A.lv.t0 < A.lv.T ? { x: A.lv.x, z: A.lv.z, speed: A.lv.sp } : { x: 0, z: 0, speed: 0 });
  // room straight along the floor from the foe to `to`: walkable, at its height, no step or wall in the way
  const clearRun = (e, to) => {
    const w = W(), dx = to.x - e.pos.x, dz = to.z - e.pos.z, L = Math.hypot(dx, dz);
    for (let s = 0.8; s < L; s += 0.8) {
      const x = e.pos.x + dx * s / L, z = e.pos.z + dz * s / L, f = floorAt(x, e.pos.y + 0.3, z);
      if (f == null || Math.abs(f - e.pos.y) > 0.5 || !E.walkOk(x, z, e.pos.y) || !w.boxFree(x - 0.3, f + 0.2, z - 0.3, x + 0.3, f + 0.8, z + 0.3)) return false;
    }
    return true;
  };
  // nothing over a spot up to h (a cage hung from the vault, a spear out of the sky)
  const headroom = (c, r, h) => W().query(c.x - r, c.y + 0.4, c.z - r, c.x + r, c.y + h, c.z + r).length === 0;
  const SUB = (subs) => ({
    subs, // (each apart, for the draw between them: foemoves_a.js)
    can(e, tgt, toT, d) { for (const s of subs) { const w = s.can(e, tgt, toT, d); if (w != null) { e._faSub = s; return w; } } return null; },
    update(e, A, dt, tgt, toT, d, inWind) { if (!A.sub) A.sub = e._faSub || subs[subs.length - 1]; return A.sub.update(e, A, dt, tgt, toT, d, inWind); },
  });

  // ---------------------------------------------------------------- 骨蜘蛛 (地下墓所)
  // the walls of the ossuary nave: it backs up to the one beside it (never the one toward you), coils, and springs off it down the lane
  const DIR8 = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
  const wallBeside = (e, toT, maxD) => {
    const w = W(), l = Math.hypot(toT.x, toT.z) || 1, lo = V(e.pos.x, e.pos.y + 0.45, e.pos.z), hi = V(e.pos.x, e.pos.y + 1.4, e.pos.z);
    let best = null;
    for (const [x, z] of DIR8) {
      if ((x * toT.x + z * toT.z) / l > 0.3) continue;
      const d = V(x, 0, z), a = w.raycast(lo, d, maxD, { bars: true }); if (!a || Math.abs(a.normal.y) > 0.5) continue;
      if (!w.raycast(hi, d, maxD + 0.4, { bars: true })) continue;
      if (!best || a.t < best.t) best = { t: a.t, x, z };
    }
    return best;
  };
  const BONE = { col: 0xd8cdb4, wallD: 2.4, leapSp: 14, crawlSp: 10, riseR: 1.6 };
  const boneLeap = {
    can(e, tgt, toT, d) {
      if (d < 3.5 || d > 9.5 || Math.abs(toT.y) > 2 || !e.grounded || e.barredFrom(tgt)) return null;
      const wb = wallBeside(e, toT, BONE.wallD); if (!wb) return null;
      e._faWall = wb; return 0.75;
    },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (!A.wall) {
        A.wall = e._faWall; A.back = Math.max(0, A.wall.t - e.radius - 0.1);
        const s = V(e.pos.x + A.wall.x * A.back, e.pos.y, e.pos.z + A.wall.z * A.back), t0 = spotOf(tgt.pos) || tgt.pos.clone(), dir = flat(t0.x - s.x, t0.z - s.z);
        let end = t0.clone().addScaledVector(dir, 1.2); const fe = floorAt(end.x, end.y + 0.3, end.z); if (fe == null || Math.abs(fe - t0.y) > 0.6 || !E.walkOk(end.x, end.z, t0.y)) end = t0; else end.y = fe;
        A.end = end; A.dir = dir; A.T = U.clamp(hd(s, end) / BONE.leapSp, 0.35, 0.7);
        lane(s, end, 1.6, A.wind + A.T, BONE.col);
        show('bw', arr(s.clone().add(V(A.wall.x * 0.3, 0.6, A.wall.z * 0.3))));
        G.sfx.monster(e.pos, 'chitter', e.def.pitch * 0.8, 1);
      }
      if (inWind) {
        // to the wall first (a third of the wind-up), then coiled against it, facing you
        if (A.t < A.wind * 0.4 && A.back > 0.05) { const sp = A.back / (A.wind * 0.4); return { x: A.wall.x, z: A.wall.z, speed: sp }; }
        e.yaw = Math.atan2(A.dir.x, A.dir.z); return { x: 0, z: 0, speed: 0 };
      }
      if (!A.lv) { leap(e, A, A.end, A.T); G.sfx.whoosh(0.25, 1.3); }
      e.atk = 1; e.yaw = Math.atan2(A.dir.x, A.dir.z);
      E.all(e, tgt, (t) => {
        if (E.had(A, t) || !(hd(t.pos, e.pos) < e.radius + 0.85 && Math.abs(t.pos.y - e.pos.y) < 1.6 && E.reaches(e, t))) return;
        E.got(A, t); hitP(e, t, e.dmg, 'melee');
        if (isP(t)) { const P = Pl(); P.vel.x += A.dir.x * 5; P.vel.z += A.dir.z * 5; }
      }, { A, r: e.radius + 0.85 });
      const s = A.t - A.lv.t0;
      if ((s > A.lv.T && e.grounded) || s > A.lv.T + 0.6) endA(e);
      return fly(A);
    },
  };
  const boneCrawl = {
    can(e, tgt, toT, d) {
      if (d < 4 || d > 13 || Math.abs(toT.y) > 1.0 || !e.grounded || e.barredFrom(tgt)) return null;
      const t0 = spotOf(tgt.pos); if (!t0 || !clearRun(e, t0)) return null;
      e._faTo = t0; return 0.5;
    },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (!A.to) {
        A.to = e._faTo; A.p0 = e.pos.clone(); A.len = hd(e.pos, A.to); A.dir = flat(A.to.x - e.pos.x, A.to.z - e.pos.z); A.go = A.len / BONE.crawlSp;
        lane(e.pos.clone(), A.to, 1.0, A.wind + A.go, BONE.col);
        ring(e, A.to, BONE.riseR, A.wind + A.go + 0.25, 0xe0d0a0);
        show('bc', arr(e.pos));
        G.sfx.monster(e.pos, 'chitter', e.def.pitch * 1.3, 0.9);
      }
      // (atk 0.3: it lies as a heap of bones - told to every screen's copy of it, animate below)
      e.atk = 0.3;
      if (inWind) return { x: 0, z: 0, speed: 0 };
      const s = A.t - A.wind;
      if (A.rise == null) {
        const moved = hd(e.pos, A.p0), last = A.lp || A.p0; A.stuck = hd(e.pos, last) < BONE.crawlSp * dt * 0.2 ? (A.stuck || 0) + dt : 0; A.lp = e.pos.clone();
        if (moved < A.len - 0.25 && s < A.go + 0.3 && A.stuck < 0.15) { if (Math.random() < dt * 20) G.fx.dust(e.pos.clone(), V(0, 0.4, 0), 0x9a907c, 1); return { x: A.dir.x, z: A.dir.z, speed: BONE.crawlSp }; }
        A.rise = s; e.atk = 1;
        if (e.tele) { G.fx.endTelegraph(e.tele); e.tele = null; }
        show('br', arr(e.pos), BONE.riseR);
        G.sfx.monster(e.pos, 'chitter', e.def.pitch * 0.7, 1);
        E.all(e, tgt, (t) => { if (hd(t.pos, e.pos) < BONE.riseR + 0.3 && t.pos.y - e.pos.y < 1.6 && t.pos.y - e.pos.y > -0.8 && E.reaches(e, t)) hitP(e, t, e.dmg * 1.2, 'aoe'); });
      }
      e.atk = 1;
      if (s - A.rise > 0.4) endA(e);
      return { x: 0, z: 0, speed: 0 };
    },
  };
  // (closer than the crawl's run-up it has no blow: it backs off to get it, fieldfoes.js decideMove - it stood still at arm's length)
  K.fa_bone = Object.assign(SUB([boneLeap, boneCrawl]), { min: 4 });

  // ---------------------------------------------------------------- 大ガラス (古戦場)
  const CROW = { R: 1.3, fall: 0.45, alt: 7, hang: 1.5, peck: 0.5, keep: 0.9, follow: 6.0, sky: 13 };
  const crowSpear = {
    can(e, tgt, toT, d) {
      if (d < 2 || d > 20 || (e._sky > 0 && d < 9)) return null;
      const c = spotOf(tgt.pos); if (!c || !E.airOk(c.x, c.z) || !headroom(c, 0.4, 10)) return null;
      e._faTo = c; return Math.min(2.3, 0.7 + d / 12);
    },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (!A.c) { A.c = e._faTo; ring(e, A.c, CROW.R, A.wind + CROW.fall, 0xe0a040); G.sfx.monster(e.pos, 'screech', e.def.pitch * 0.9, 0.9); }
      if (inWind) {
        e.alt = Math.min(CROW.alt, e.alt + dt * 6);
        const dx = A.c.x - e.pos.x, dz = A.c.z - e.pos.z, l = Math.hypot(dx, dz);
        return l > 0.4 ? { x: dx / l, z: dz / l, speed: Math.min(12, l / Math.max(dt, 0.05)), fly: true } : { x: 0, z: 0, speed: 0, fly: true };
      }
      const s = A.t - A.wind;
      e.atk = 1;
      if (!A.let) { A.let = true; A.y0 = e.centerPos().y; A.S = {}; show('sp', arr(e.centerPos()), arr(A.c), CROW.fall); G.sfx.whoosh(0.3, 0.9); }
      if (!A.hit && s < CROW.fall) { const u = s / CROW.fall; E.downOn(e, tgt, A.S, A.c, CROW.R + 0.25, A.y0 + (A.c.y + 1 - A.y0) * u * u - 1, { up: 2, top: A.y0 - A.c.y }, (t) => hitP(e, t, e.dmg * 1.4, 'ranged')); }
      if (!A.hit && s >= CROW.fall) {
        A.hit = true; e.tele = null;
        E.all(e, tgt, (t) => { if (!E.had(A.S, t) && hd(t.pos, A.c) < CROW.R + 0.25 && Math.abs(t.pos.y - A.c.y) < 2) hitP(e, t, e.dmg * 1.4, 'ranged'); });
      }
      if (s > CROW.fall + 0.15) { e.alt = U.rand(3, 5); endA(e); }
      return { x: 0, z: 0, speed: 0, fly: true };
    },
  };
  const crowPeck = {
    can(e, tgt, toT, d) { return d < 3.2 && Math.abs(tgt.eye.y - e.centerPos().y) < 2.5 && e.hasLOS ? 0.45 : null; },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (A.hp0 == null) { A.hp0 = e.hp; G.sfx.monster(e.pos, 'screech', e.def.pitch * 1.2, 1); G.sfx.whoosh(0.2, 1.6); }
      // before your face, a little to the side it came from
      const away = flat(e.pos.x - tgt.pos.x, e.pos.z - tgt.pos.z), gx = tgt.pos.x + away.x * CROW.keep, gz = tgt.pos.z + away.z * CROW.keep;
      if (!(e._sky > 0)) e.alt = U.damp(e.alt, 1.1, 6, dt);
      const dx = gx - e.pos.x, dz = gz - e.pos.z, l = Math.hypot(dx, dz);
      e.yaw = Math.atan2(-away.x, -away.z);
      const mv = l > 0.15 ? { x: dx / l, z: dz / l, speed: Math.min(e._sky > 0 ? CROW.sky : inWind ? 9 : CROW.follow, l / Math.max(dt, 0.05)), fly: true } : { x: 0, z: 0, speed: 0, fly: true };
      if (inWind) return mv;
      const s = A.t - A.wind;
      e.atk = 0.6 + 0.4 * Math.abs(Math.sin(s * 14));
      A.nt = (A.nt ?? 0) - dt;
      if (A.nt <= 0) {
        A.nt = CROW.peck;
        if (e.centerPos().distanceTo(tgt.eye) < 1.9 && E.reaches(e, tgt)) { hitP(e, tgt, e.dmg * 0.6, 'melee'); if (isP(tgt)) Pl().faBlind = 0.9; }
      }
      // shot at, left behind, or done: it flies off
      if (e.hp < A.hp0 || d > (e._sky > 0 ? 5 : 3.6) || s > CROW.hang) { e.alt = U.rand(3, 5); e.repoT = 0.8; endA(e); }
      return mv;
    },
  };
  K.fa_crow = SUB([crowPeck, crowSpear]);

  // ---------------------------------------------------------------- 人喰いの村人 (廃村)
  const GHOUL = { R: 1.7, vy: 4, rakeL: 2.2, rakeW: 1.4, pull: 8 };   // (rakeL: how far the fork's head comes out, for a body of size 1)
  const rakeAt = (e) => GHOUL.rakeL * e.model.scale;
  const ghoulDrop = {
    can(e, tgt, toT, d) {
      if (toT.y > -1.5 || toT.y < -7 || d < 1 || d > 9 || !e.grounded) return null;
      const c = spotOf(tgt.pos); if (!c || !E.walkOk(c.x, c.z, c.y)) return null;
      e._faTo = c; return 0.75;
    },
    update(e, A, dt, tgt, toT, d, inWind) {
      // (up off the edge first and down onto you: a plain fall from where it stands lands it back on the roof by the edge)
      if (!A.c) { A.c = e._faTo; const dy = A.c.y - e.pos.y; A.T = (GHOUL.vy + Math.sqrt(GHOUL.vy * GHOUL.vy - 44 * dy)) / 22; ring(e, A.c, GHOUL.R, A.wind + A.T, 0xd03830); G.sfx.monster(e.pos, 'groan', e.def.pitch, 1); }
      if (inWind) { e.yaw = Math.atan2(A.c.x - e.pos.x, A.c.z - e.pos.z); return { x: 0, z: 0, speed: 0 }; }
      if (!A.lv) leap(e, A, A.c, A.T, GHOUL.vy);
      e.atk = 1;
      const s = A.t - A.lv.t0;
      if (A.land == null && ((s > A.T - 0.05 && e.grounded) || s > A.T + 0.25)) {
        A.land = s; e.tele && G.fx.endTelegraph(e.tele); e.tele = null;
        show('th', arr(A.c), GHOUL.R);
        E.all(e, tgt, (t) => { if (hd(t.pos, A.c) < GHOUL.R + 0.25 && Math.abs(t.pos.y - A.c.y) < 1.8 && E.openAt(A.c, t)) { hitP(e, t, e.dmg * 1.3, 'aoe'); if (isP(t)) { const P = Pl(); P.st.slow = Math.max(P.st.slow || 0, 1.0); } else C().slowAlly(t, 1.0); } });
      }
      if (A.land != null && s - A.land > 0.45) endA(e);
      return fly(A);
    },
  };
  const ghoulRake = {
    can(e, tgt, toT, d) { return d < rakeAt(e) + 0.15 && Math.abs(toT.y) < 1.4 && e.hasLOS && !e.barredFrom(tgt) ? 0.55 : null; },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (!A.a) {
        A.dir = flat(toT.x, toT.z); A.a = e.pos.clone(); const f = floorAt(A.a.x, A.a.y, A.a.z); if (f != null) A.a.y = f;
        A.b = A.a.clone().addScaledVector(A.dir, E.clearTo(A.a, A.dir, rakeAt(e)));
        lane(A.a, A.b, GHOUL.rakeW, A.wind, 0xd03830);
      }
      if (inWind) { e.yaw = Math.atan2(A.dir.x, A.dir.z); return { x: 0, z: 0, speed: 0 }; }
      e.atk = 1;
      if (!A.done) {
        A.done = true; show('rk', arr(A.a), arr(A.dir), rakeAt(e)); G.sfx.whoosh(0.25, 1.1);
        E.all(e, tgt, (t) => {
          if (!(inStrip(t.pos, A.a, A.b, GHOUL.rakeW / 2 + 0.3) && Math.abs(t.pos.y - A.a.y) < 1.8 && E.reaches(e, t))) return;
          hitP(e, t, e.dmg * 0.8, 'melee');
          // hooked: dragged in to it, into the pack, and slow to get away
          if (isP(t)) { const P = Pl(); P.vel.x -= A.dir.x * GHOUL.pull; P.vel.z -= A.dir.z * GHOUL.pull; P.st.slow = Math.max(P.st.slow || 0, 1.2); } else C().slowAlly(t, 1.2);
        });
      }
      if (A.t - A.wind > 0.35) endA(e);
      return { x: 0, z: 0, speed: 0 };
    },
  };
  K.fa_ghoul = SUB([ghoulDrop, ghoulRake]);

  // ---------------------------------------------------------------- 墓荒らし (墓地)
  const ROB = { R: 2.0, fly: 0.7, burn: 3.5, dirtL: 4.8, dirtW: 2.4 };
  const robDirt = {
    can(e, tgt, toT, d) { return d < 4.6 && Math.abs(toT.y) < 1.5 && e.hasLOS ? 0.6 : null; },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (!A.a) {
        A.dir = flat(toT.x, toT.z); A.a = e.pos.clone(); const f = floorAt(A.a.x, A.a.y, A.a.z); if (f != null) A.a.y = f;
        A.b = A.a.clone().addScaledVector(A.dir, E.clearTo(A.a, A.dir, ROB.dirtL));
        lane(A.a, A.b, ROB.dirtW, A.wind, 0xb08040);
      }
      if (inWind) { e.yaw = Math.atan2(A.dir.x, A.dir.z); return { x: 0, z: 0, speed: 0 }; }
      e.atk = 1;
      if (!A.done) {
        A.done = true; show('dt', arr(A.a), arr(A.dir), hd(A.a, A.b)); G.sfx.whoosh(0.3, 0.8);
        E.all(e, tgt, (t) => {
          if (!(inStrip(t.pos, A.a, A.b, ROB.dirtW / 2 + 0.3) && Math.abs(t.pos.y - A.a.y) < 2 && E.reaches(e, t))) return;
          hitP(e, t, e.dmg * 0.5, 'melee');
          if (isP(t)) { const P = Pl(); P.faBlind = 1.6; P.st.slow = Math.max(P.st.slow || 0, 1.5); } else C().slowAlly(t, 1.5);
        });
      }
      if (A.t - A.wind > 0.4) endA(e);
      return { x: 0, z: 0, speed: 0 };
    },
  };
  const robLantern = {
    can(e, tgt, toT, d) { if (d < 5 || d > 16 || !e.hasLOS) return null; const c = spotOf(tgt.pos); if (!c) return null; e._faTo = c; return 0.85; },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (!A.c) { A.c = e._faTo; ring(e, A.c, ROB.R, A.wind + ROB.fly, 0xf06020); G.sfx.monster(e.pos, 'groan', e.def.pitch * 1.1, 0.8); }
      if (inWind) { e.yaw = Math.atan2(A.c.x - e.pos.x, A.c.z - e.pos.z); return { x: 0, z: 0 }; }
      const s = A.t - A.wind;
      e.atk = 1;
      if (!A.thrown) { A.thrown = true; A.o = e.centerPos().add(V(0, 0.5, 0)); A.S = {}; show('ln', arr(A.o), arr(A.c), ROB.fly); G.sfx.whoosh(0.3, 1.0); }
      { const u = s / ROB.fly; if (u > 0.5 && u < 1) { const p = A.o.clone().lerp(A.c, u), y = p.y + 10 * u * (1 - u); E.downOn(e, tgt, A.S, p.setY(A.c.y), 0.9, y, { up: 1.8, arc: true }, (t) => hitP(e, t, e.dmg, 'aoe')); } }
      if (!A.hit && s >= ROB.fly) {
        A.hit = true; e.tele = null;
        E.all(e, tgt, (t) => { if (!E.had(A.S, t) && hd(t.pos, A.c) < ROB.R && Math.abs(t.pos.y - A.c.y) < 1.8 && E.openAt(A.c, t)) hitP(e, t, e.dmg, 'aoe'); });
        C().zone(A.c.clone(), ROB.R, ROB.burn, 'fire', e.dmg * 0.3, { enemy: true, elem: 'fire' });
      }
      if (s > ROB.fly + 0.2) endA(e);
      return { x: 0, z: 0 };
    },
  };
  K.fa_robber = SUB([robDirt, robLantern]);

  // ---------------------------------------------------------------- 野犬 (墓地)
  const DOG = { R: 1.4, hold: 1.6, tick: 0.4, bite: 0.3, grip: 0.75, letGo: 0.2 };
  // a low thing between it and you (a fence, a gravestone, a tomb), with nothing over it: a leap clears it
  const lowBetween = (e, tgt, d) => {
    const w = W(), dir = flat(tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z);
    const a = w.raycast(V(e.pos.x, e.pos.y + 0.45, e.pos.z), dir, d - 0.6, { bars: true }); if (!a || !a.c) return 0;
    const top = a.c.y1 - e.pos.y; if (top < 0.35 || top > 1.6) return 0;
    if (w.raycast(V(e.pos.x, e.pos.y + top + 0.5, e.pos.z), dir, d, { bars: true })) return 0;
    return top;
  };
  const dogVault = {
    can(e, tgt, toT, d) {
      if (d < 2.2 || d > 8.5 || Math.abs(toT.y) > 1.2 || !e.grounded) return null;
      const top = lowBetween(e, tgt, d); if (!top) return null;
      const c = spotOf(tgt.pos); if (!c || !E.walkOk(c.x, c.z, c.y)) return null;
      e._faTo = c; e._faTop = top; return 0.5;
    },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (!A.c) {
        A.c = e._faTo;
        const vy = Math.sqrt(44 * (e._faTop + 0.45)), dy = A.c.y - e.pos.y;
        A.vy = vy; A.T = (vy + Math.sqrt(Math.max(0, vy * vy - 44 * dy))) / 22;
        ring(e, A.c, DOG.R, A.wind + A.T, 0xd03830); G.sfx.monster(e.pos, 'snarl', e.def.pitch, 1);
      }
      if (inWind) { e.yaw = Math.atan2(A.c.x - e.pos.x, A.c.z - e.pos.z); return { x: 0, z: 0, speed: 0 }; }
      if (!A.lv) leap(e, A, A.c, A.T, A.vy);
      e.atk = 1;
      const s = A.t - A.lv.t0;
      if (A.land == null && ((s > A.T - 0.05 && e.grounded) || s > A.T + 0.25)) {
        A.land = s; e.tele && G.fx.endTelegraph(e.tele); e.tele = null;
        show('th', arr(e.pos), DOG.R);
        E.all(e, tgt, (t) => { if (hd(t.pos, e.pos) < DOG.R + 0.25 && Math.abs(t.pos.y - e.pos.y) < 1.6 && E.reaches(e, t)) hitP(e, t, e.dmg * 1.2, 'melee'); });
      }
      if (A.land != null && s - A.land > 0.35) endA(e);
      return fly(A);
    },
  };
  const dogBite = {
    can(e, tgt, toT, d) { return d < 2.3 && Math.abs(toT.y) < 1.2 && e.hasLOS && !e.barredFrom(tgt) ? 0.4 : null; },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (inWind) { if (!A.snd) { A.snd = true; G.sfx.monster(e.pos, 'snarl', e.def.pitch * 0.9, 1); } e.yaw = Math.atan2(toT.x, toT.z); return { x: 0, z: 0, speed: 0 }; }
      const s = A.t - A.wind, dir = flat(toT.x, toT.z);
      e.atk = 1; e.yaw = Math.atan2(dir.x, dir.z);
      if (A.h0 == null) {
        if (d < e.radius + 1.0 && Math.abs(toT.y) < 1.4 && E.reaches(e, tgt)) { A.h0 = s; A.hp0 = e.hp; A.nt = DOG.tick; hitP(e, tgt, e.dmg * 0.6, 'melee'); G.sfx.monster(e.pos, 'snarl', e.def.pitch * 1.2, 1); }
        else if (s > 0.3) { endA(e); return { x: 0, z: 0, speed: 0 }; }
        else return { x: dir.x, z: dir.z, speed: 11 };
      }
      // hanging on: it goes where you go, you are slow, and it bites again until it is shot loose or lets go
      if (isP(tgt)) { const P = Pl(); P.st.slow = Math.max(P.st.slow || 0, 0.45); } else C().slowAlly(tgt, 0.45);
      A.nt -= dt;
      if (A.nt <= 0) { A.nt = DOG.tick; hitP(e, tgt, e.dmg * DOG.bite, 'melee'); }
      if (s - A.h0 > DOG.hold || e.hp < A.hp0 - e.maxHp * DOG.letGo || d > 2.8) { endA(e); return { x: 0, z: 0, speed: 0 }; }
      const gap = d - DOG.grip;
      return gap > 0.1 ? { x: dir.x, z: dir.z, speed: Math.min(14, gap / Math.max(dt, 0.02)) } : { x: 0, z: 0, speed: 0 };
    },
  };
  K.fa_dog = SUB([dogBite, dogVault]);
  K.fa_dog.blind = true;   // (the leap over a fence is chosen by its own look over it, not by a clear line to your eyes)

  // ---------------------------------------------------------------- 牢番 (城門)
  const JAIL = { R: 1.5, hold: 2.0, cageH: 3.4, shoveL: 1.15, shoveW: 1.6, knock: 12 };   // (shoveL: how far its shoulder and hands come out, for a body of size 1)
  const shoveAt = (e) => JAIL.shoveL * e.model.scale;
  const jailCage = {
    stop(A) { if (A.c && !A.done) show('off', 'cg', arr(A.c)); },
    can(e, tgt, toT, d) {
      if (d < 3.5 || d > 12 || Math.abs(toT.y) > 3 || !e.hasLOS) return null;
      const c = spotOf(tgt.pos); if (!c || !headroom(c, JAIL.R, JAIL.cageH)) return null;
      e._faTo = c; return 1.0;
    },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (!A.c) {
        A.c = e._faTo; ring(e, A.c, JAIL.R, A.wind, 0xc08050);
        show('cg', arr(A.c), JAIL.R, A.wind, JAIL.hold);
        G.sfx.chain(0.9, 0.7); G.sfx.monster(e.pos, 'groan', e.def.pitch, 0.9);
      }
      if (inWind) { e.yaw = Math.atan2(A.c.x - e.pos.x, A.c.z - e.pos.z); return { x: 0, z: 0, speed: 0 }; }
      e.atk = 1;
      if (!A.done) {
        A.done = true; e.tele = null;
        E.all(e, tgt, (t) => {
          if (!(hd(t.pos, A.c) < JAIL.R - 0.1 && Math.abs(t.pos.y - A.c.y) < 2) && !E.inFall(t.pos, A.c, JAIL.R - 0.1, { up: 2, top: 4.5 })) return; // (let down from 4.5 m)
          hitP(e, t, e.dmg * 0.6, 'aoe');
          if (isP(t)) { const P = Pl(); P.faCageT = JAIL.hold; P.faCageX = A.c.x; P.faCageZ = A.c.z; P.faCageR = JAIL.R - 0.4; }
        });
      }
      if (A.t - A.wind > 0.4) endA(e);
      return { x: 0, z: 0, speed: 0 };
    },
  };
  const jailShove = {
    can(e, tgt, toT, d) { return d < shoveAt(e) + 0.2 && Math.abs(toT.y) < 1.4 && e.hasLOS && !e.barredFrom(tgt) ? 0.6 : null; },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (!A.a) {
        A.dir = flat(toT.x, toT.z); A.a = e.pos.clone(); const f = floorAt(A.a.x, A.a.y, A.a.z); if (f != null) A.a.y = f;
        A.b = A.a.clone().addScaledVector(A.dir, E.clearTo(A.a, A.dir, shoveAt(e))); lane(A.a, A.b, JAIL.shoveW, A.wind, 0xe08a3a);
      }
      if (inWind) { e.yaw = Math.atan2(A.dir.x, A.dir.z); return { x: 0, z: 0, speed: 0 }; }
      const s = A.t - A.wind;
      e.atk = 1;
      if (!A.done) {
        A.done = true; G.sfx.monster(e.pos, 'groan', e.def.pitch * 0.9, 1);
        E.all(e, tgt, (t) => {
          if (!(inStrip(t.pos, A.a, A.b, JAIL.shoveW / 2 + 0.3) && Math.abs(t.pos.y - A.a.y) < 1.8 && E.reaches(e, t))) return;
          hitP(e, t, e.dmg * 0.7, 'melee');
          if (isP(t)) {
            const P = Pl(); P.vel.x += A.dir.x * JAIL.knock; P.vel.z += A.dir.z * JAIL.knock; P.vel.y = Math.max(P.vel.y, 3.5); P.grounded = false;
            // a wall behind you: thrown against it
            const h = W().raycast(V(t.pos.x, t.pos.y + 1.0, t.pos.z), A.dir, 3.5, { bars: true });
            if (h && Math.abs(h.normal.y) < 0.5) { E.per(A, t).wall = { at: 0.1 + h.t / 10, p: h.point }; A.flung = true; }
          }
        });
      }
      if (A.flung) E.all(e, tgt, (t) => {
        const S = E.per(A, t); if (!(S.wall && !S.slam && s >= S.wall.at)) return;
        S.slam = true;
        if (hd(t.pos, S.wall.p) < 1.4 && Math.abs(t.pos.y + 1 - S.wall.p.y) < 2) { hitP(e, t, e.dmg * 0.6, 'melee'); show('wh', arr(S.wall.p)); }
      }, { A, k: 'slam', r: shoveAt(e) + 5 });
      const wall = E.per(A, tgt).wall;
      if (s > Math.max(0.45, wall ? wall.at + 0.05 : 0)) endA(e);
      return { x: 0, z: 0, speed: 0 };
    },
  };
  K.fa_jailer = SUB([jailShove, jailCage]);

  // ---------------------------------------------------------------- 囚人 (城門)
  const PRIS = { R: 1.2, fly: 0.55, wait: 0.4, reel: 0.35, sweepR: 3.0, jump: 0.4, chainW: 0.85 };
  const prisBall = {
    can(e, tgt, toT, d) { if (d < 4 || d > 9.5 || Math.abs(toT.y) > 2.5 || !e.hasLOS) return null; const c = spotOf(tgt.pos); if (!c) return null; e._faTo = c; return 0.85; },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (!A.c) { A.c = e._faTo; ring(e, A.c, PRIS.R, A.wind + PRIS.fly, 0xc08050); G.sfx.chain(0.8, 0.6); }
      if (inWind) { e.yaw = Math.atan2(A.c.x - e.pos.x, A.c.z - e.pos.z); return { x: 0, z: 0, speed: 0 }; }
      const s = A.t - A.wind;
      e.atk = 1;
      if (!A.thrown) {
        A.thrown = true; A.home = e.pos.clone(); const f = floorAt(A.home.x, A.home.y, A.home.z); if (f != null) A.home.y = f;
        show('bl', arr(e.centerPos().add(V(0, 0.3, 0))), arr(A.c), arr(A.home), PRIS.fly, PRIS.wait, PRIS.reel);
        G.sfx.whoosh(0.35, 0.7);
      }
      if (!A.hit && s >= PRIS.fly) {
        A.hit = true; e.tele = null;
        lane(A.c, A.home, PRIS.chainW * 2, PRIS.wait, 0xc08050);
        E.all(e, tgt, (t) => { if (hd(t.pos, A.c) < PRIS.R + 0.2 && Math.abs(t.pos.y - A.c.y) < 1.8 && E.openAt(A.c, t)) { hitP(e, t, e.dmg * 1.1, 'aoe'); E.got(A, t, 'trip'); } });
      }
      // dragged back along the floor: whoever it meets with feet on the floor is knocked off them (jump it)
      const r0 = PRIS.fly + PRIS.wait;
      if (s >= r0) {
        const u = Math.min(1, (s - r0) / PRIS.reel), b = A.c.clone().lerp(A.home, u), a = A.bp || A.c;
        A.bp = b;
        E.all(e, tgt, (t) => {
          if (E.had(A, t, 'trip')) return;
          const f = floorAt(t.pos.x, t.pos.y, t.pos.z), up = f == null ? 9 : t.pos.y - f;
          if (segDistH(t.pos, a, b) < PRIS.chainW && up < PRIS.jump && Math.abs(t.pos.y - A.c.y) < 1.5 && E.openAt(b, t)) {
            E.got(A, t, 'trip'); hitP(e, t, e.dmg * 0.5, 'melee'); if (isP(t)) { const P = Pl(); P.st.slow = Math.max(P.st.slow || 0, 1.2); } else C().slowAlly(t, 1.2);
          }
        }, { A, k: 'trip', at: b, r: hd(a, b) + PRIS.chainW, low: overFloor(PRIS.jump) });
      }
      if (s > r0 + PRIS.reel + 0.1) endA(e);
      return { x: 0, z: 0, speed: 0 };
    },
  };
  const prisSweep = {
    can(e, tgt, toT, d) { return d < 3.0 && Math.abs(toT.y) < 1.2 && e.hasLOS ? 0.65 : null; },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (!A.c) { A.c = spotOf(e.pos) || e.pos.clone(); ring(e, A.c, PRIS.sweepR, A.wind, 0xc08050); G.sfx.chain(0.6, 0.8); }
      if (inWind) return { x: 0, z: 0, speed: 0 };
      e.atk = 1;
      if (!A.done) {
        A.done = true; e.tele = null; show('sw', arr(A.c), PRIS.sweepR); G.sfx.whoosh(0.3, 0.6);
        E.all(e, tgt, (t) => {
          const f = floorAt(t.pos.x, t.pos.y, t.pos.z), up = f == null ? 9 : t.pos.y - f;
          if (!(hd(t.pos, A.c) < PRIS.sweepR && up < PRIS.jump && Math.abs(t.pos.y - A.c.y) < 1.2 && E.reaches(e, t))) return;
          hitP(e, t, e.dmg * 0.8, 'melee');
          if (isP(t)) { const P = Pl(), o = flat(t.pos.x - A.c.x, t.pos.z - A.c.z); P.st.slow = Math.max(P.st.slow || 0, 1.4); P.vel.x += o.x * 5; P.vel.z += o.z * 5; } else C().slowAlly(t, 1.4);
        }, { low: overFloor(PRIS.jump) });
      }
      if (A.t - A.wind > 0.3) endA(e);
      return { x: 0, z: 0, speed: 0 };
    },
  };
  K.fa_prisoner = SUB([prisSweep, prisBall]);

  // ---------------------------------------------------------------- what the strikes show (on every screen)
  let GEO = null, MAT = null;
  const kit = () => {
    if (GEO) return;
    GEO = { shaft: new THREE.CylinderGeometry(0.025, 0.03, 2.2, 6), tip: new THREE.ConeGeometry(0.055, 0.3, 6), bar: new THREE.CylinderGeometry(0.035, 0.035, 1, 6), hoop: new THREE.TorusGeometry(1, 0.05, 6, 20), ball: new THREE.IcosahedronGeometry(0.28, 1), link: new THREE.CylinderGeometry(0.025, 0.025, 1, 5), lamp: new THREE.CylinderGeometry(0.1, 0.12, 0.26, 8), cap: new THREE.ConeGeometry(0.13, 0.14, 8) };
    MAT = { wood: new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.9 }), iron: new THREE.MeshStandardMaterial({ color: 0x3a3836, roughness: 0.6, metalness: 0.7 }), glass: new THREE.MeshStandardMaterial({ color: 0xffc070, emissive: 0xff8a30, emissiveIntensity: 1.4, roughness: 0.4 }) };
  };
  const mk = (g, geo, mat, x, y, z, rx, sx, sy, sz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); if (rx) m.rotation.x = rx; if (sx) m.scale.set(sx, sy, sz); g.add(m); return m; };
  const BUILD = {
    sp() { const g = new THREE.Group(); mk(g, GEO.shaft, MAT.wood, 0, 0, 0); mk(g, GEO.tip, MAT.iron, 0, -1.25, 0, Math.PI); return g; },
    ln() { const g = new THREE.Group(); mk(g, GEO.lamp, MAT.glass, 0, 0, 0); mk(g, GEO.cap, MAT.iron, 0, 0.2, 0); return g; },
    cg() { const g = new THREE.Group(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; mk(g, GEO.bar, MAT.iron, Math.cos(a), 1.1, Math.sin(a), 0, 1, 2.2, 1); } mk(g, GEO.hoop, MAT.iron, 0, 0.05, 0, Math.PI / 2); mk(g, GEO.hoop, MAT.iron, 0, 2.2, 0, Math.PI / 2); return g; },
    bl() { const g = new THREE.Group(); const b = mk(g, GEO.ball, MAT.iron, 0, 0, 0), l = mk(new THREE.Group(), GEO.link, MAT.iron, 0, 0.5, 0); g.userData.ball = b; g.userData.link = l.parent; g.add(l.parent); return g; },
    // three great keys (a bow, a stem, two wards: the stem's point down) and the chain from each to the next
    ky() {
      const g = new THREE.Group(), K3 = (g.userData.keys = []), L3 = (g.userData.links = []);
      for (let i = 0; i < 3; i++) {
        const q = new THREE.Group(); mk(q, GEO.bar, MAT.iron, 0, 0.5, 0, 0, 1.2, 1.1, 1.2); mk(q, GEO.hoop, MAT.iron, 0, 1.2, 0, 0, 0.17, 0.17, 0.7);
        for (const y of [0.16, 0.32]) mk(q, GEO.bar, MAT.iron, 0.11, y, 0, 0, 1, 1, 1).scale.set(5.2, 0.09, 1.1);
        g.add(q); K3.push(q);
        const l = new THREE.Group(); mk(l, GEO.link, MAT.iron, 0, 0.5, 0); g.add(l); L3.push(l);
      }
      return g;
    },
  };
  const pool = { sp: [], ln: [], cg: [], bl: [], ky: [] }, live = [];
  const take = (k) => {
    kit();
    let o = pool[k].find((q) => !q.on);
    if (!o) { o = { g: BUILD[k](), on: false }; pool[k].push(o); }
    if (o.g.parent !== G.scene) G.scene.add(o.g);
    o.on = true; o.g.visible = true; o.t = 0; o.k = k; o.up = null; o.hit = o.taut = o.shut = false; live.push(o);
    return o;
  };
  const drop = (o) => { o.on = false; o.g.visible = false; };
  const _up = V(0, 1, 0), _d = V();
  const nearShake = (p, k) => { const P = Pl(); if (P && P.addShake) P.addShake(Math.max(0, k - G.FoeMoves.at().distanceTo(p) * 0.05)); };
  // each: its arguments are plain (arrays for points), so a guest makes the same from what the host sent
  const FXS = {
    bw(p) { G.fx.dust(v3(p), V(0, 0.6, 0), 0xb8ae98, 8); },
    bc(p) { const q = v3(p); G.fx.dust(q.setY(q.y + 0.3), V(0, 0.8, 0), 0xc8bca4, 12); },
    br(p, r) { const q = v3(p); G.vfx.spikes([q.clone()], { kind: 'bone', r, h: 1.1, n: 6, dur: 0.55 }); G.fx.dust(q, V(0, 1, 0), 0xc8bca4, 10); },
    th(p, r) { const q = v3(p); G.fx.ring(q.clone().setY(q.y + 0.05), r, 0x8a7a60, 0.3); G.fx.dust(q, V(0, 1, 0), 0x7a6a54, 10); nearShake(q, 0.3); },
    rk(p, dir, L) { const q = v3(p), d = v3(dir); for (let i = 1; i <= 3; i++) G.fx.dust(q.clone().addScaledVector(d, i * L / 3).setY(q.y + 0.2), d.clone().setY(0.4), 0x6a5a44, 3); },
    dt(p, dir, len) { const q = v3(p), d = v3(dir); for (let i = 1; i <= 5; i++) G.fx.dust(q.clone().addScaledVector(d, i * len / 5).setY(q.y + 0.6 + i * 0.05), d.clone().setY(0.3), 0x3e3022, 5); },
    wh(p) { const q = v3(p); G.fx.dust(q, V(0, 0.5, 0), 0x8a8070, 10); if (G.fx.debris && G.world && G.world.mats) G.fx.debris(q, G.world.mats.rock, 5, 0.14, 4); nearShake(q, 0.4); if (G.sfx.impact) G.sfx.impact(q, 'stone'); },
    sw(p, r) { G.vfx.nova(v3(p), r, 0.22, { style: 'shock', dome: false, ground: 0x8a8070, walls: 1.1 }); },
    sp(from, to, fall) { const o = take('sp'); o.a = v3(from); o.b = v3(to); o.T = fall; o.hold = 3.0; o.g.rotation.set(0, Math.random() * 6.28, 0); },
    ln(from, to, T) { const o = take('ln'); o.a = v3(from); o.b = v3(to); o.T = T; },
    cg(c, r, wind, hold) { const o = take('cg'); o.c = v3(c); o.r = r; o.T = wind; o.hold = hold; o.g.scale.set(r, 1, r); },
    bl(from, c, home, tf, tw, tr) { const o = take('bl'); o.a = v3(from); o.c = v3(c); o.h = v3(home); o.tf = tf; o.tw = tw; o.tr = tr; },
    // one hung up there and not let down yet, whose blow will not come: drawn up out of sight (the cage)
    off(k, c) { const p = v3(c); for (const o of live) if (o.on && o.k === k && o.up == null && o.t < o.T && o.c && o.c.distanceTo(p) < 0.1) { o.up = o.t; o.y0 = o.g.position.y; } },
    ky(from, pts, c, tf, tw, th, tc) { const o = take('ky'); o.a = v3(from); o.p = pts.map(v3); o.c = v3(c); o.tf = tf; o.tw = tw; o.th = th; o.tc = tc; },
  };
  const show = (k, ...args) => { FXS[k](...args); if (FA.net) FA.net([k, args]); };
  FA.show = show; // (fieldfoes_b.js: the turnkey's keys)
  FA.remote = (m) => { const f = m && FXS[m[0]]; if (f && Array.isArray(m[1])) f(...m[1]); };
  // (a link of the chain from a to b)
  const linkTo = (L, a, b) => { _d.subVectors(b, a); const l = _d.length() || 1e-3; L.position.copy(a); L.quaternion.setFromUnitVectors(_up, _d.divideScalar(l)); L.scale.set(1, l, 1); };
  const TICK = {
    sp(o) {
      if (o.t < o.T) { const u = o.t / o.T; o.g.position.copy(o.a).lerp(o.b.clone().setY(o.b.y + 1.0), u * u); return true; }
      if (!o.hit) { o.hit = true; o.g.position.copy(o.b).setY(o.b.y + 1.0); G.fx.dust(o.b, V(0, 1, 0), 0x6a5a44, 10); if (G.sfx.impact) G.sfx.impact(o.b, 'wood'); }
      return o.t < o.T + o.hold;
    },
    ln(o) {
      if (o.t < o.T) { const u = o.t / o.T; o.g.position.copy(o.a).lerp(o.b, u); o.g.position.y += 2.5 * 4 * u * (1 - u); o.g.rotation.set(u * 9, 0, u * 5); return true; }
      G.fx.fireBurst(o.b.clone().setY(o.b.y + 0.2), 1.6, 0xff8a30); G.fx.flash(o.b.clone().setY(o.b.y + 0.5), 0xffa040, 6, 0.15, 7); if (G.sfx.fire) G.sfx.fire(o.b);
      return false;
    },
    cg(o) {
      const top = o.c.y + 4.5;
      if (o.t < o.T) { o.g.position.set(o.c.x + Math.sin(o.t * 5) * 0.08, top, o.c.z + Math.cos(o.t * 4) * 0.08); return true; }
      const s = o.t - o.T;
      if (s < 0.12) { o.g.position.set(o.c.x, top + (o.c.y - top) * (s / 0.12), o.c.z); return true; }
      if (!o.hit) { o.hit = true; o.g.position.copy(o.c); G.fx.dust(o.c, V(0, 1, 0), 0x7a7064, 12); if (G.sfx.impact) G.sfx.impact(o.c, 'metal'); nearShake(o.c, 0.35); }
      if (s < 0.12 + o.hold) return true;
      const u = (s - 0.12 - o.hold) / 0.4; o.g.position.y = o.c.y + u * u * 6;
      return u < 1;
    },
    bl(o) {
      const B = o.g.userData.ball;
      if (o.t < o.tf) { const u = o.t / o.tf; B.position.copy(o.a).lerp(o.c, u); B.position.y += 0.28 + 2.0 * 4 * u * (1 - u); }
      else if (o.t < o.tf + o.tw) { B.position.copy(o.c).setY(o.c.y + 0.28); if (!o.hit) { o.hit = true; G.fx.dust(o.c, V(0, 1, 0), 0x6a6050, 12); G.vfx.nova(o.c, PRIS.R, 0.16, { style: 'shock', dome: false, ground: 0x8a8070, walls: 1.1 }); if (G.fx.debris && G.world && G.world.mats) G.fx.debris(o.c.clone().setY(o.c.y + 0.2), G.world.mats.rock, 4, 0.12, 4); if (G.sfx.impact) G.sfx.impact(o.c, 'metal'); nearShake(o.c, 0.3); } }
      else { const u = Math.min(1, (o.t - o.tf - o.tw) / o.tr); B.position.copy(o.c).lerp(o.h, u); B.position.y += 0.28; if (Math.random() < 0.5) G.fx.dust(B.position.clone(), V(0, 0.4, 0), 0x6a6050, 1); }
      linkTo(o.g.userData.link, o.h.clone().setY(o.h.y + 0.9), B.position);
      return o.t < o.tf + o.tw + o.tr;
    },
    // thrown turning over, stuck in the floor (tf), the chains slack on the floor then snapped taut (tw), held (th), all hauled in to the middle (tc)
    ky(o) {
      const K3 = o.g.userData.keys, L3 = o.g.userData.links, t1 = o.tf + o.tw, t2 = t1 + o.th, top = [];
      for (let i = 0; i < 3; i++) {
        const q = K3[i], p = o.p[i];
        if (o.t < o.tf) { const u = o.t / o.tf; q.position.copy(o.a).lerp(p, u); q.position.y += 1.6 * 4 * u * (1 - u); q.rotation.set((1 - u) * 12.6, i * 2.1, 0); }
        else if (o.t < t2) { q.position.copy(p); q.rotation.set(0, i * 2.1, o.t < o.tf + 0.2 ? Math.sin(o.t * 70) * 0.12 : 0); }
        else { const u = Math.min(1, (o.t - t2) / o.tc); q.position.copy(p).lerp(o.c, u * u * 0.9); q.rotation.set(0, i * 2.1, 0); }
        top.push(q.position.clone().setY(q.position.y + (o.t < o.tf ? 0.9 : o.t < t1 ? 0.06 : 0.42)));
      }
      for (let i = 0; i < 3; i++) { L3[i].visible = o.t >= o.tf; linkTo(L3[i], top[i], top[(i + 1) % 3]); }
      if (!o.hit && o.t >= o.tf) { o.hit = true; for (const p of o.p) { G.fx.sparks(p.clone().setY(p.y + 0.1), V(0, 1, 0), 5, 0xffd090, 3); if (G.sfx.impact) G.sfx.impact(p, 'metal'); } }
      if (!o.taut && o.t >= t1) { o.taut = true; if (G.sfx.chain) G.sfx.chain(0.7, 0.9); for (let i = 0; i < 3; i++) G.fx.sparks(top[i].clone().lerp(top[(i + 1) % 3], 0.5), V(0, 1, 0), 4, 0xffd090, 3); }
      if (!o.shut && o.t >= t2 + o.tc) { o.shut = true; G.fx.dust(o.c, V(0, 1, 0), 0x7a6e60, 12); G.fx.sparks(o.c.clone().setY(o.c.y + 0.4), V(0, 1, 0), 12, 0xffd090, 5); if (G.sfx.impact) G.sfx.impact(o.c, 'metal'); nearShake(o.c, 0.3); }
      return o.t < t2 + o.tc + 0.35;
    },
  };
  // (fieldbody_c.js: the lantern, the ball and the cage made to match the bodies)
  FA.BUILD = BUILD; FA.TICK = TICK;
  const drawn = (o) => { const u = (o.t - o.up) / 0.5; o.g.position.y = o.y0 + u * u * 6; return u < 1; };
  const vu0 = G.vfx.update;
  G.vfx.update = function (dt) {
    const r = vu0.apply(this, arguments);
    for (let i = live.length - 1; i >= 0; i--) { const o = live[i]; o.t += dt; if (!o.on || !(o.up == null ? TICK[o.k] : drawn)(o)) { drop(o); live.splice(i, 1); } }
    return r;
  };
  // a new area: all of it gone, and nothing still held on you
  const vc0 = G.vfx.clear;
  G.vfx.clear = function () {
    const r = vc0.apply(this, arguments);
    for (const k in pool) for (const o of pool[k]) { drop(o); if (o.g.parent) o.g.parent.remove(o.g); }
    live.length = 0;
    const P = Pl(); if (P) { P.faCageT = 0; P.faBlind = 0; P._faBlindP = 0; }
    return r;
  };
  // (one of each, for the warm-up: warmup.js)
  FA.warmKit = () => { kit(); const g = new THREE.Group(); for (const k in BUILD) g.add(BUILD[k]()); return g; };

  // ---------------------------------------------------------------- what is held on you (each screen its own player; a guest is sent
  // these by the host with the rest of what a foe does to you: coop host.js / client.js)
  //   faBlind: dirt or a crow in your face, your sight dims for that long. faCageT: in a cage that long, kept within faCageR of (faCageX, faCageZ)
  const eu0 = E.update;
  E.update = function (dt) {
    const r = eu0.apply(this, arguments), P = Pl();
    if (P) {
      const b = P.faBlind || 0;
      if (b > (P._faBlindP || 0) + 1e-6 && G.ui.tint) G.ui.tint('cloak', b);
      P.faBlind = Math.max(0, b - dt); P._faBlindP = P.faBlind;
      if (P.faCageT > 0) {
        P.faCageT = P.dead ? 0 : Math.max(0, P.faCageT - dt);
        const dx = P.pos.x - P.faCageX, dz = P.pos.z - P.faCageZ, l = Math.hypot(dx, dz), R = P.faCageR || 1;
        if (P.faCageT > 0 && l > R) {
          P.pos.x = P.faCageX + dx / l * R; P.pos.z = P.faCageZ + dz / l * R;
          const vn = (P.vel.x * dx + P.vel.z * dz) / l; if (vn > 0) { P.vel.x -= dx / l * vn; P.vel.z -= dz / l * vn; }
        }
      }
    }
    return r;
  };
})();
