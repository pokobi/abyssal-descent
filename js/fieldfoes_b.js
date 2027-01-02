'use strict';
// Field foes, second set: each has two attacks of its own (def.skills: the first whose `can` answers is used; def.attack is its main
// one), and each leans on its field. Bodies are borrowed for now (plan); the attacks hook fieldfoes.js's switch (G.FieldFoes.K).
//   廃坑 鉱石虫 (rolls up and bounces off the gallery walls / sheds ore crystals round it)
//   廃坑 坑夫の亡者 (a lit charge thrown at you, rock falls with it under a low roof / a pick struck into the floor: three cracks)
//   石柱の海 闇泳ぎのエイ (glides over a marked lane and strikes down whoever is under it, a jumper into the dark / its tail)
//   古城 呪われた騎士 (shield up, it shoves you down a lane: crushed against a wall, or over the parapet / a turning cut when flanked)
//   水没回廊 大ヒル (swims under the water to you, then leaps out of a ring / spits slime up at you on a walkway)
//   大回廊 鍵番 (three keys thrown round you and chained together, then hauled in to the middle / a long key thrust out and turned)
//   大回廊 火夫 (a ladle of molten rock lobbed at you, three of them by the lava trench / hot cinders swept before it)
(function () {
  const E = G.enemies, U = G.U, V = U.V;
  const FF = G.FieldFoes, K = FF.K, hitP = FF.hitP, endA = FF.endA;
  const C = () => G.combat, Pl = () => G.player;
  const MV = () => G.FoeMoves;   // (what a blow shows as it lands goes by its seen / mirror: every screen has it, foemoves.js)
  const EP = E.Enemy.prototype;

  // ---------------------------------------------------------------- the foes
  const ENEMIES = G.ENEMIES;
  const base = { variant: 'field', vicon: '', flyer: false, hover: false, big: false, elem: null, el: null, elRes: null, shield: 0, revive: false, dodge: false, aura: false, undead: false, frontArmor: 0, split: false, web: false, cloak: false, blink: false, color: null, eye: null, orn: null, special: false, fieldFoe: true };
  const add = (o) => { const d = Object.assign({}, base, o); d.minArea = d.unlockK * 5 + 1; d.desc = d.desc + `\n【${G.Run && G.Run.FIELD_NAME ? o.fields.map((f) => G.Tex.BIOMES[f] ? G.Tex.BIOMES[f].name : f).join('・') : ''}限定】`; ENEMIES.push(d); return d; };
  add({ id: 'ff_knight', fields: ['castle'], plan: 'knight', name: '呪われた騎士', icon: '🛡️', hp: 230, dmg: 26, speed: 4.4, size: 1.12, attack: 'shieldpush', skills: ['wheel', 'shieldpush'], range: 5, cd: 2.2, ai: 'melee', h: 2.1, frontArmor: 0.65, shield: 0.25, undead: true, sound: 'groan', pitch: 0.7, unlockK: 1, rarity: 'rare', big: true,
    desc: '血の月に呼び戻された古城の騎士。大盾で壁際まで押し込み、回り込むと剣を振り回す。盾を捨てると守りを失う代わりに猛然と斬りかかる。' });
  add({ id: 'ff_leech', fields: ['flooded'], plan: 'leech', name: '大ヒル', icon: '🪱', hp: 85, dmg: 11, speed: 7.2, size: 1, attack: 'ambush', skills: ['slime', 'ambush'], range: 14, cd: 2.4, ai: 'flank', h: 0.75, sound: 'slosh', pitch: 0.8, unlockK: 2, rarity: 'uncommon', drain: 0.6,
    desc: '水路に潜む人ほどの大きさの蛭。水の中を寄ってきて足元から跳びつき、吸った血で傷を癒す。通路の上にいると粘液を吐きかける。' });
  add({ id: 'ff_miner', fields: ['mine'], plan: 'villager', name: '坑夫の亡者', icon: '⛏️', hp: 120, dmg: 18, speed: 5.2, size: 1.05, attack: 'blast', skills: ['pickstrike', 'blast'], range: 16, cd: 3.2, ai: 'melee', h: 1.75, undead: true, sound: 'groan', pitch: 0.75, unlockK: 2, rarity: 'common', color: '#6a5a48', eye: '#ffd060',
    desc: '落盤で坑道に閉じ込められた坑夫の亡霊。火のついた発破を投げ込み、天井の低い坑道では岩も崩れ落ちる。近づくとつるはしで床を割る。' });
  add({ id: 'ff_orebeetle', fields: ['mine'], plan: 'beetle', name: '鉱石虫', icon: '🪲', hp: 170, dmg: 16, speed: 4.4, size: 1.15, attack: 'oreroll', skills: ['oreshed', 'oreroll'], range: 14, cd: 2.6, ai: 'melee', h: 1.0, shield: 0.55, sound: 'chitter', pitch: 0.7, unlockK: 2, rarity: 'uncommon', color: '#4a5a6a', eye: '#60e0ff', orn: 'crystal',
    desc: '鉱石を食べて殻を固めた大きな甲虫。体を丸めて転がり、坑道の壁で跳ね返る。近くでは殻の結晶を振り落とす。鉱石をかじってシールドを戻す。' });
  add({ id: 'ff_voidray', fields: ['pillars'], plan: 'bat', name: '闇泳ぎのエイ', icon: '🦇', hp: 130, dmg: 10, speed: 7.5, size: 1.75, attack: 'shadowpass', skills: ['sting', 'shadowpass'], range: 18, cd: 3.2, ai: 'ranged', flyer: true, h: 1.0, sound: 'screech', pitch: 0.5, unlockK: 4, rarity: 'uncommon', color: '#2a2040', eye: '#e0a0ff',
    desc: '柱の間の闇を泳ぐ大きなエイ。印した筋の上を滑空し、下にいる獲物を打ち据える。跳んでいる獲物は闇へ叩き落とされる。近くでは尾の針で刺す。' });
  add({ id: 'ff_turnkey', fields: ['halls'], plan: 'villager', name: '鍵番', icon: '🗝️', hp: 150, dmg: 17, speed: 4.6, size: 1.1, attack: 'lock', skills: ['keythrust', 'lock'], range: 10, cd: 2.8, ai: 'melee', h: 1.85, undead: true, sound: 'groan', pitch: 0.65, unlockK: 2, rarity: 'common', color: '#4a4440', eye: '#ffb050',
    desc: '大回廊の扉を預かる亡者。三本の鍵を床に突き立て、張った鎖で囲んでから中央へ引き絞る。近くでは長い鍵で突き、ひねって弾く。' });
  add({ id: 'ff_stoker', fields: ['halls'], plan: 'smith', name: '火夫', icon: '🫕', hp: 125, dmg: 14, speed: 4.4, size: 1, attack: 'ladle', skills: ['cinders', 'ladle'], range: 22, cd: 3.6, ai: 'ranged', h: 1.8, el: 'fire', elRes: { fire: 0.6 }, elem: 'fire', sound: 'groan', pitch: 0.9, unlockK: 2, rarity: 'uncommon', color: '#3a3230', eye: '#ff8a30',
    desc: '谷底の溶岩を汲み続ける亡者。柄杓で溶岩を投げつけ、落ちた所はしばらく燃える。溶岩の谷の近くでは三杯まとめて撒く。近くでは焼けた灰を掻き出す。' });
  G.ENEMY_BY_ID = Object.fromEntries(ENEMIES.map((e) => [e.id, e]));

  // ---------------------------------------------------------------- helpers
  // the target is a player (this screen's own, or a guest the host is running the foe against: coop host.js swaps G.player for it)
  const isP = (tgt) => !!(tgt && tgt.isPlayer && !tgt.probe && !tgt.sheltered);
  const floorAt = (x, y, z, up) => { const fy = G.world.floorBelow(x, y + (up ?? 1), z); return isFinite(fy) && fy > -50 ? fy : null; };
  const onFloor = (p) => { const q = p.clone(), fy = floorAt(p.x, p.y, p.z); if (fy != null) q.y = fy; return q; };
  const inRing = (tgt, c, r, up, down) => Math.hypot(tgt.pos.x - c.x, tgt.pos.z - c.z) < r && tgt.pos.y - c.y < (up ?? 1.8) && tgt.pos.y - c.y > -(down ?? 1.2);
  const segDistH = (p, a, b) => { const abx = b.x - a.x, abz = b.z - a.z, l2 = abx * abx + abz * abz || 1e-6; const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.z - a.z) * abz) / l2)); return Math.hypot(p.x - (a.x + abx * t), p.z - (a.z + abz * t)); };
  // struck along a blow from a to b (hw: half as wide): not behind where it starts, and no farther past its end than half of you
  const inStrip = (p, a, b, hw) => { const x = b.x - a.x, z = b.z - a.z, l = Math.hypot(x, z) || 1e-6, u = ((p.x - a.x) * x + (p.z - a.z) * z) / l; return u > -0.1 && u < l + 0.3 && Math.abs((p.x - a.x) * z - (p.z - a.z) * x) / l < hw; };
  const UP = new THREE.Vector3(0, 1, 0), _o = new THREE.Vector3(), _d = new THREE.Vector3();
  // how much room there is over a point (a roof or the gallery's ceiling within max m), max if none
  const roomAbove = (p, max) => { _o.set(p.x + 0.013, p.y + 0.4, p.z + 0.017); const h = G.world.raycast(_o, UP, max); return h ? h.t + 0.4 : max; };
  // the first wall along a level direction from a point at waist height (its distance and the bounce off it), or null
  const wallAlong = (p, dir, max) => { _o.set(p.x, p.y + 0.6, p.z); _d.set(dir.x, 0.0001, dir.z).normalize(); const h = G.world.raycast(_o, _d, max, { bars: true }); if (!h || Math.abs(h.normal.y) > 0.5) return null; return { t: h.t, n: V(h.normal.x, 0, h.normal.z) }; };
  // a thing thrown in an arc from `from` to land on `to` after T s, no higher than `apex` over the higher end (a low roof keeps it down).
  // It is only what is seen flying: a projectile (sent to the other screens as every foe's is, coop host.js) that hurts only whoever it
  // strikes on the way; what it does where it lands is worked out by the attack itself
  const lob = (e, kind, from, to, T, apex, dmg, look) => {
    const h = Math.max(0.6, apex), g = 8 * h / (T * T);
    const vel = V((to.x - from.x) / T, (to.y - from.y) / T + g * T / 2, (to.z - from.z) / T);
    return C().spawnProjectile({ kind, look, lookS: look ? 1.3 : undefined, pos: from.clone(), vel, grav: g, owner: 'enemy', dmg, radius: 0.25, life: T + 0.05, attacker: e, elem: e.def.elem || null });
  };
  const knock = (tgt, dx, dz, k, up) => { if (!isP(tgt)) return; const P = Pl(); P.vel.x += dx * k; P.vel.z += dz * k; P.vel.y = Math.max(P.vel.y, up ?? 3.5); P.grounded = false; };
  const slowP = (tgt, s) => { if (isP(tgt)) { const P = Pl(); P.st.slow = Math.max(P.st.slow || 0, s); } else C().slowAlly(tgt, s); };
  // in the water of the area (w.waterZones: the flooded halls' floor, a stream), standing in it or under its face
  const inWater = (p) => { const w = G.world; for (const z of w.waterZones || []) { const y = z.y || 0; if (p.x > z.x0 && p.x < z.x1 && p.z > z.z0 && p.z < z.z1 && p.y < y + 0.35 && p.y > y - 1.5 - (z.deep || 0)) return true; } return false; };
  // how far a point is from the halls' lava trench (w.trench, strata.js), level only; Infinity if the area has none
  const trenchDist = (p) => {
    const T = G.world.trench; if (!T || !T.w) return Infinity;
    const zi = U.clamp(Math.floor(p.z), 0, T.w.length - 1), dz = Math.max(T.zN - p.z, 0, p.z - T.zS), dx = Math.max(T.w[zi] - p.x, 0, p.x - T.e[zi]);
    return Math.hypot(dx, dz);
  };
  const facing = (e) => V(Math.sin(e.yaw), 0, Math.cos(e.yaw));
  const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
  const STAND = { x: 0, z: 0, speed: 0 };

  // ---------------------------------------------------------------- 鉱石虫
  // It curls up (the wind-up: the lane marked to the first wall and on along the bounce off it), rolls down it, strikes that wall and
  // turns: the galleries' walls send it back across them. One blow a roll, and a shove along its way
  K.oreroll = {
    min: 3.5,
    can: (e, tgt, toT, d) => (d > 3.5 && d < e.def.range && Math.abs(toT.y) < 2 ? 1.0 : null),
    update(e, A, dt, tgt, toT, d, inWind) {
      const SP = 13;
      if (!A.legs) {
        const a = onFloor(e.pos), dir = V(toT.x, 0, toT.z).normalize(), max = Math.min(18, d + 5);
        const wa = wallAlong(a, dir, max), legs = [];
        if (wa && wa.t > 2) {
          const l1 = wa.t - e.radius - 0.3, b = a.clone().addScaledVector(dir, l1); legs.push({ a, b, dir, len: l1 });
          const r = dir.clone().addScaledVector(wa.n, -2 * dir.dot(wa.n)).normalize(), wb = wallAlong(b, r, 9), l2 = Math.max(0, Math.min(8, (wb ? wb.t : 9) - e.radius - 0.3));
          if (l2 > 1.5) legs.push({ a: b, b: b.clone().addScaledVector(r, l2), dir: r, len: l2 });
        } else legs.push({ a, b: a.clone().addScaledVector(dir, max), dir, len: max });
        A.legs = legs; A.li = 0; A.lt = 0; A.lockYaw = true;
        for (let i = 0; i < legs.length; i++) G.fx.teleLine(legs[i].a, legs[i].b, 1.6, A.wind + (i ? legs[0].len / SP : 0), 0x60c8e8);
        G.sfx.monster(e.pos, 'chitter', 0.55, 0.9);
      }
      const L = A.legs[A.li];
      if (inWind) { e.yaw = Math.atan2(L.dir.x, L.dir.z); e.atk = 0.25; return STAND; }   // (atk: how the body shows it, on every screen - fieldfoes_beasts.js)
      e.atk = 1; e.yaw = Math.atan2(L.dir.x, L.dir.z);
      if (!A.p0) { A.p0 = e.pos.clone(); A.lp = e.pos.clone(); A.stuck = 0; G.sfx.stoneGrind(e.pos, 0.5); }
      E.all(e, tgt, (t) => {
        if (E.had(A, t) || !(Math.hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z) < e.radius + 0.55 && Math.abs(t.pos.y - e.pos.y) < 1.6 && E.reaches(e, t))) return;
        E.got(A, t); hitP(e, t, e.dmg, 'melee'); knock(t, L.dir.x, L.dir.z, 9, 4); G.sfx.impact(t.pos, 'stone');
      }, { A, r: e.radius + 0.55 });
      const moved = Math.hypot(e.pos.x - A.lp.x, e.pos.z - A.lp.z); A.lp.copy(e.pos); A.stuck = moved < SP * dt * 0.2 ? A.stuck + dt : 0;
      A.lt += dt;
      if (Math.hypot(e.pos.x - A.p0.x, e.pos.z - A.p0.z) >= L.len - 0.2 || A.stuck > 0.15 || A.lt > L.len / SP + 0.5) {
        // the wall: a knock of stone, and on along the bounce if there is one
        MV().mirror(() => G.fx.dust(e.pos.clone(), V(-L.dir.x, 0.8, -L.dir.z), 0x6a6458, 6)); G.sfx.impact(e.pos, 'stone');
        if (A.li + 1 < A.legs.length && A.stuck <= 0.15) { A.li++; A.p0.copy(e.pos); A.lt = 0; A.stuck = 0; }
        else { endA(e); return STAND; }
      }
      if (Math.random() < dt * 25) G.fx.dust(e.pos.clone(), V(-L.dir.x, 0.5, -L.dir.z), 0x5a5a60, 1);
      const D = A.legs[A.li].dir;
      return { x: D.x, z: D.z, speed: SP };
    },
  };
  // up close: it shakes its shell and ore crystals fall about it into the floor (five rings, one where you stand); they burst
  K.oreshed = {
    melee: true,
    can: (e, tgt, toT, d) => (d <= 3.5 && Math.abs(toT.y) < 2 ? 0.7 : null),
    update(e, A, dt, tgt, toT, d, inWind) {
      const R = 1.3, BURST = 0.7;
      if (!A.spots) {
        A.spots = [];
        const c = onFloor(e.pos), a0 = Math.random() * Math.PI * 2, tp = onFloor(tgt.pos);
        if (Math.abs(tp.y - c.y) < 1.5) A.spots.push(tp);
        for (let k = 0; k < 4; k++) { const a = a0 + k * Math.PI / 2, r = U.rand(2.2, 3.2), q = V(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r), fy = floorAt(q.x, c.y + 0.5, q.z); if (fy == null || Math.abs(fy - c.y) > 1.5 || !G.world.los(V(c.x, c.y + 1.1, c.z), V(q.x, fy + 1.1, q.z))) continue; q.y = fy; A.spots.push(q); }   // (off its own shell: none past a wall)
        for (const q of A.spots) G.fx.telegraph(q, R, A.wind + BURST, 0x60d8ff);
      }
      if (inWind) { e.wind = A.t / A.wind; return STAND; }
      const t = A.t - A.wind;
      if (!A.fell) { A.fell = true; e.atk = 0.66; MV().seen('oreFall', A.spots); G.sfx.stoneGrind(e.pos, 0.3); }
      if (!A.done && t >= BURST) {
        A.done = true; e.atk = 0.8;
        MV().seen('oreBurst', A.spots, R);
        G.sfx.impact(e.pos, 'glass');
        E.all(e, tgt, (o) => { for (const q of A.spots) if (inRing(o, q, R + 0.2) && E.openAt(q, o)) { hitP(e, o, e.dmg * 0.9, 'aoe'); break; } });
      }
      if (t > BURST + 0.35) endA(e);
      return STAND;
    },
  };

  // ---------------------------------------------------------------- 坑夫の亡者
  // A charge lit (the wind-up) and thrown at you: it lands in a ring and the fuse burns, then it blows. Under a low roof (the galleries)
  // the blast brings rock down in two rings beside it a moment later. It backs off from the charge while it burns
  K.blast = {
    can: (e, tgt, toT, d) => (d > 4.5 && d < e.def.range && Math.abs(toT.y) < 4 ? 0.6 : null),
    update(e, A, dt, tgt, toT, d, inWind) {
      const R = 3.0, FLY = 0.8, FUSE = 1.2, RR = 1.8;
      if (!A.c) {
        A.c = onFloor(tgt.pos); A.low = roomAbove(A.c, 6) < 4.6;
        G.fx.telegraph(A.c, R, A.wind + FLY + FUSE, 0xff8030);
        A.rocks = [];
        if (A.low) for (const s of [-1, 1]) { const a = Math.random() * Math.PI * 2, r = U.rand(2.6, 3.6), q = V(A.c.x + Math.cos(a) * r * s, A.c.y, A.c.z + Math.sin(a) * r * s), fy = floorAt(q.x, A.c.y + 0.5, q.z); if (fy == null || Math.abs(fy - A.c.y) > 1.5) continue; q.y = fy; A.rocks.push(q); G.fx.telegraph(q, RR, A.wind + FLY + FUSE + 0.35, 0xd09050); }
        G.sfx.fire(e.pos, false);
      }
      if (inWind) { e.yaw = Math.atan2(toT.x, toT.z); return STAND; }
      const t = A.t - A.wind;
      if (!A.thrown) {
        A.thrown = true; e.atk = 1;
        const from = e.centerPos().add(V(0, 0.5, 0)), mid = V((from.x + A.c.x) / 2, Math.max(from.y, A.c.y), (from.z + A.c.z) / 2);
        lob(e, 'fireball', from, A.c.clone().setY(A.c.y + 0.15), FLY, Math.min(2.5, roomAbove(mid, 4) - 0.8), e.dmg * 0.3, 'gl_g_dyna');
        G.sfx.whoosh(0.35, 0.6); MV().tell('fuse', A.c, FLY, FUSE);
      }
      if (t > FLY && t < FLY + FUSE && Math.random() < dt * 30) G.fx.sparks(A.c.clone().setY(A.c.y + 0.2), V(0, 1, 0), 1, 0xffc060, 2);
      if (!A.boom && t >= FLY + FUSE) {
        A.boom = true;
        MV().seen('blast', A.c, R);
        G.sfx.impact(A.c, 'stone'); G.sfx.rumble(0.6, 0.6); MV().seen('felt', A.c, 0.5);
        E.all(e, tgt, (o) => { if (inRing(o, A.c, R) && E.openAt(A.c, o)) { hitP(e, o, e.dmg, 'aoe'); const dx = o.pos.x - A.c.x, dz = o.pos.z - A.c.z, l = Math.hypot(dx, dz) || 1; knock(o, dx / l, dz / l, 7, 4); } });
      }
      if (A.boom && !A.fall && t >= FLY + FUSE + 0.35) {
        A.fall = true;
        if (A.rocks.length) MV().seen('roofFall', A.rocks);
        if (A.rocks.length) G.sfx.stoneGrind(A.rocks[0], 0.5);
        E.all(e, tgt, (o) => { for (const q of A.rocks) if (inRing(o, q, RR) || E.inFall(o.pos, q, RR, { up: 1.8, top: 3.5 })) { hitP(e, o, e.dmg * 0.6, 'aoe'); break; } });
      }
      if (t > FLY + FUSE + 0.6) endA(e);
      // (it steps back from where the charge lies while the fuse burns)
      if (t > FLY && !A.boom) { const dx = e.pos.x - A.c.x, dz = e.pos.z - A.c.z, l = Math.hypot(dx, dz); if (l < R + 2.5 && l > 0.01) return { x: dx / l, z: dz / l, speed: 3.5 }; }
      return STAND;
    },
  };
  // close: the pick raised (three cracks marked out before it, fanned), then struck into the floor; the cracks run out and slow you
  K.pickstrike = {
    melee: true,
    can: (e, tgt, toT, d) => (d <= 4.5 && Math.abs(toT.y) < 1.8 ? 0.75 : null),
    update(e, A, dt, tgt, toT, d, inWind) {
      const LEN = 5.5;
      if (!A.lines) {
        const a = onFloor(e.pos), f = V(toT.x, 0, toT.z).normalize(); A.lines = [];
        for (const k of [-0.5, 0, 0.5]) { const c = Math.cos(k), s = Math.sin(k), dir = V(f.x * c - f.z * s, 0, f.x * s + f.z * c); const b = a.clone().addScaledVector(dir, E.clearTo(a, dir, LEN)); A.lines.push([a, b]); G.fx.teleLine(a, b, 1.0, A.wind, 0xe0a040); }
        A.yaw = Math.atan2(f.x, f.z); A.lockYaw = true;
      }
      e.yaw = A.yaw;
      if (inWind) return STAND;
      if (!A.done) {
        A.done = true; e.atk = 1;
        MV().seen('pickCracks', A.lines, LEN);
        G.sfx.impact(e.pos, 'stone'); G.sfx.stoneGrind(e.pos, 0.3);
        E.all(e, tgt, (t) => { for (const [a, b] of A.lines) if (inStrip(t.pos, a, b, 0.75) && Math.abs(t.pos.y - a.y) < 1.5 && E.reaches(e, t)) { hitP(e, t, e.dmg, 'melee'); slowP(t, 2); break; } });
      }
      if (A.t - A.wind > 0.5) endA(e);
      return STAND;
    },
  };

  // ---------------------------------------------------------------- 闇泳ぎのエイ
  // A lane marked across you (from under it, on past you), it sinks to the height of your chest, then it glides down it fast: whoever its
  // wings pass over the lane is struck, and one caught
  // in the air (jumping from pillar to pillar) is struck down into the dark
  const PASS = 1.6;   // (how high over your floor it is as it goes: its body hangs some 0.7 under that in the glide, fieldfoes_beasts.js)
  K.shadowpass = {
    can: (e, tgt, toT, d) => ((d > 5 || MV().aloft(tgt)) && d < e.def.range ? 0.9 : null),   // (one up in the air is out of the tail's reach)
    update(e, A, dt, tgt, toT, d, inWind) {
      const SP = A.up ? 30 : 16;
      // (you up in the air: it keeps to your height as it draws itself up, and goes for where you will be by then)
      if (A.up && inWind) { A.low = tgt.pos.y + PASS; e.yaw = Math.atan2(toT.x, toT.z); return STAND; }
      if (A.up === 1) {
        const T = Math.max(G.Air.HOLD, d / SP), c = G.Air.lead(T, 1, tgt), a = V(e.pos.x, c.y - 1, e.pos.z), dir = V(c.x - a.x, 0, c.z - a.z).normalize(), len = Math.min(26, d + 6); A.up = 2;
        A.lane = { a, b: a, dir, len: Math.min(E.clearTo(a, dir, len, PASS - 0.7), len) }; A.low = c.y - 1 + PASS; G.Air.lock(A.mk, c, T, e.centerPos());
      }
      if (!A.lane) {
        const dir = V(toT.x, 0, toT.z).normalize(), len = Math.min(26, d + 6), up = MV().aloft(tgt), fy = up ? null : floorAt(tgt.pos.x, tgt.pos.y, tgt.pos.z), y = fy != null ? fy : tgt.pos.y;
        const a = V(e.pos.x, y, e.pos.z);
        A.lane = { a, b: a.clone().addScaledVector(dir, Math.min(E.clearTo(a, dir, len, e.centerPos().y - y), E.clearTo(a, dir, len, PASS - 0.7))), dir, len };
        A.low = y + PASS; if (up) { A.up = 1; if (!A.told) G.Air.room(A.wind + 0.3, true); A.mk = MV().airMark(e, A, tgt, { from: e.centerPos(), T: A.wind, r: 1.6, col: 0xb070ff, later: true }); }
        if (!up) G.fx.teleLine(a, A.lane.b, 2.6, A.wind, 0xb070ff);
        G.sfx.monster(e.pos, 'screech', 0.45, 0.9); A.lockYaw = true;
      }
      const dir = A.lane.dir;
      e.yaw = Math.atan2(dir.x, dir.z);
      if (inWind) return STAND;
      e.atk = 1;
      if (!A.p0) { A.p0 = e.pos.clone(); G.sfx.whoosh(0.6, 0.7); }
      E.all(e, tgt, (t) => {
        const dy = e.pos.y - t.pos.y;
        if (E.had(A, t) || !(Math.hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z) < 1.6 && dy > -0.2 && dy < 2.9 && E.reaches(e, t))) return;
        E.got(A, t); hitP(e, t, e.dmg, 'melee');
        if (isP(t)) { const P = Pl(); if (!P.grounded && !MV().aloft(t)) { P.vel.y = Math.min(P.vel.y, -9); P.vel.x *= 0.3; P.vel.z *= 0.3; } }
        G.sfx.impact(t.pos, 'flesh');
      }, { A, r: 1.6 });
      if (Math.random() < dt * 20) G.fx.smoke(e.pos.clone(), 1, 0.4, 0x1a1428, 0.5, 0.8);
      if (Math.hypot(e.pos.x - A.p0.x, e.pos.z - A.p0.z) >= A.lane.len - 0.3 || A.t - A.wind > A.lane.len / SP + 0.6) { endA(e); return STAND; }
      return { x: dir.x, z: dir.z, speed: SP };
    },
  };
  // close: it hangs over you and its long tail comes down a short marked lane: a sting that numbs (slow)
  K.sting = {
    can: (e, tgt, toT, d) => (d <= 5 && Math.abs(toT.y) < 5 && !MV().aloft(tgt) ? 0.7 : null),
    update(e, A, dt, tgt, toT, d, inWind) {
      const LEN = 6;
      if (!A.a) {
        A.a = onFloor(e.pos); const f = V(toT.x, 0, toT.z); if (f.lengthSq() < 1e-4) f.copy(facing(e)); f.normalize(); A.f = f;
        const fy = floorAt(tgt.pos.x, tgt.pos.y, tgt.pos.z); A.a.y = fy != null ? fy : tgt.pos.y; A.b = A.a.clone().addScaledVector(f, E.clearTo(A.a, f, LEN));
        G.fx.teleLine(A.a, A.b, 1.1, A.wind, 0xc060ff); A.lockYaw = true;
      }
      e.yaw = Math.atan2(A.f.x, A.f.z);
      if (inWind) { e.atk = 0.2; return STAND; }   // (atk: the tail cocked, then how far the lash has gone - fieldfoes_beasts.js)
      if (!A.done) {
        A.done = true; G.sfx.whoosh(0.3, 1.0);
        MV().mirror(() => G.fx.sparks(A.b.clone().setY(A.b.y + 0.3), V(0, 1, 0), 5, 0xd090ff, 3));
        E.all(e, tgt, (t) => { if (inStrip(t.pos, A.a, A.b, 0.8) && t.pos.y - A.a.y < 2 && t.pos.y - A.a.y > -1 && E.reaches(e, t)) { hitP(e, t, e.dmg, 'melee'); slowP(t, 1.5); } });
      }
      e.atk = 0.9 - 0.25 * Math.min(1, (A.t - A.wind) / 0.4);
      if (A.t - A.wind > 0.4) endA(e);
      return STAND;
    },
  };

  // ---------------------------------------------------------------- 呪われた騎士
  // Shield up (a lane marked before it, the wind-up), it pushes down it. Met, you are carried before the shield: a wall at your back and you
  // are crushed against it (the heavy blow); carried to the end of the lane, a shove (a light one) - over a parapet's edge you go down
  K.shieldpush = {
    melee: true,
    min: 0,
    can: (e, tgt, toT, d) => (d < e.def.range + 0.5 && Math.abs(toT.y) < 1.5 && Math.abs(angDiff(Math.atan2(toT.x, toT.z), e.yaw)) < 1.0 ? 0.8 : null),
    update(e, A, dt, tgt, toT, d, inWind) {
      const LEN = 5, SP = 7;
      if (!A.lane) {
        const a = onFloor(e.pos), dir = V(toT.x, 0, toT.z).normalize();
        A.lane = { a, b: a.clone().addScaledVector(dir, E.clearTo(a, dir, LEN + 1)), dir };
        G.fx.teleLine(a, A.lane.b, 2.2, A.wind, 0xd04030);
        G.sfx.monster(e.pos, 'groan', 0.6, 1);
      }
      const dir = A.lane.dir;
      e.yaw = Math.atan2(dir.x, dir.z); A.lockYaw = true;
      if (inWind) return STAND;
      e.atk = 1;
      if (!A.p0) { A.p0 = e.pos.clone(); G.sfx.stoneGrind(e.pos, 0.4); }
      const t = A.t - A.wind;
      // (the shield's face: just before it)
      const fx = e.pos.x + dir.x * (e.radius + 0.6), fz = e.pos.z + dir.z * (e.radius + 0.6);
      const run = Math.hypot(e.pos.x - A.p0.x, e.pos.z - A.p0.z), over = run >= LEN || t > LEN / SP + 0.4;
      // (each who is met is carried by a hold of their own, S: alone, the blow itself keeps it)
      const last = (o, S) => { S.done = true; if (S.held) { hitP(e, o, e.dmg * 0.5, 'melee'); knock(o, dir.x, dir.z, 8, 3); G.sfx.impact(o.pos, 'metal'); } };
      if (!A.done) E.all(e, tgt, (o) => {
        const S = E.per(A, o), along = (o.pos.x - e.pos.x) * dir.x + (o.pos.z - e.pos.z) * dir.z, side = Math.abs((o.pos.x - e.pos.x) * dir.z - (o.pos.z - e.pos.z) * dir.x);
        if (!S.held && !S.done && along > 0 && along < e.radius + 0.95 && side < 1.2 && Math.abs(o.pos.y - e.pos.y) < 1.6 && E.reaches(e, o)) {
          S.held = true; S.ht = 0; S.pin = 0;
          if (!isP(o)) { S.done = true; hitP(e, o, e.dmg * 0.5, 'melee'); }
          else S.lp = o.pos.clone();
        }
        if (S.held && !S.done) {
          S.ht += dt;
          const P = Pl(), gone = (o.pos.x - S.lp.x) * dir.x + (o.pos.z - S.lp.z) * dir.z; S.lp.copy(o.pos);
          // (carried along at the shield's pace, out of your own control as a foe's pull takes you (player.js pullT / dragT; a guest is
          // sent them, coop host.js); held where it does not get on - a wall behind)
          if (!A.pd) A.pd = V(dir.x, 0, dir.z);
          P.pullDir = A.pd; P.pullSpd = SP; P.pullT = 0.12; P.dragT = 0.12;
          S.pin = gone < SP * dt * 0.3 && S.ht > 0.08 ? S.pin + dt : 0;
          if (S.pin > 0.1) { S.done = true; hitP(e, o, e.dmg * 1.3, 'melee'); MV().shake(0.35); G.sfx.impact(o.pos, 'metal'); MV().mirror(() => G.fx.dust(V(fx, e.pos.y + 1, fz), V(0, 1, 0), 0x6a6050, 6)); }
          else if (along > e.radius + 2.2) S.held = false;
        }
        if (!S.done && over) last(o, S);
      }, { r: e.radius + 2.2 });
      if (over || E.per(A, tgt).done) {
        A.done = true;
        // (it stops for the one it goes for: whoever else it has hold of by then is let go as at the end of its run)
        if (E.many() && !A.let) { A.let = true; E.all(e, tgt, (o) => { const S = E.per(A, o); if (S.held && !S.done) last(o, S); }, { r: e.radius + 2.2 }); }
      }
      if (A.done) { if (A.doneT == null) A.doneT = t; if (t - A.doneT > 0.3) endA(e); return STAND; }
      return { x: dir.x, z: dir.z, speed: SP };
    },
  };
  // flanked (you beside it or behind it, close): it turns on its heel with the greatsword out - a ring round it
  K.wheel = {
    melee: true,
    can: (e, tgt, toT, d) => (d < 3.6 && Math.abs(toT.y) < 1.6 && Math.abs(angDiff(Math.atan2(toT.x, toT.z), e.yaw)) > 1.2 ? 0.65 : null),
    update(e, A, dt, tgt, toT, d, inWind) {
      const R = 3.6;
      if (!A.c) { A.c = onFloor(e.pos); G.fx.telegraph(A.c, R, A.wind, 0xd04030); A.y0 = e.yaw; A.lockYaw = true; }
      if (inWind) { e.yaw = A.y0 - (A.t / A.wind) * 0.6; return STAND; }
      const t = A.t - A.wind;
      e.atk = Math.min(1, t / 0.15); e.yaw = A.y0 - 0.6 + Math.min(1, t / 0.3) * Math.PI * 2;
      if (!A.done) {
        A.done = true; G.sfx.whoosh(0.4, 0.9);
        MV().mirror(() => G.vfx.nova(A.c.clone(), R, 0.15, { style: 'shock', dome: false, ground: 0xb03028, walls: 1.1 }));
        E.all(e, tgt, (o) => { if (inRing(o, A.c, R, 1.6) && E.reaches(e, o)) { hitP(e, o, e.dmg * 0.9, 'melee'); const dx = o.pos.x - A.c.x, dz = o.pos.z - A.c.z, l = Math.hypot(dx, dz) || 1; knock(o, dx / l, dz / l, 6, 3); } });
      }
      if (t > 0.45) endA(e);
      return STAND;
    },
  };

  // ---------------------------------------------------------------- 大ヒル
  // In the water: it goes under (the wind-up) and swims to you fast, a wake behind it; a ring rises where you stand, and it leaps out of it
  K.ambush = {
    can: (e, tgt, toT, d) => (inWater(e.pos) && d < e.def.range && Math.abs(toT.y) < 1.2 ? 0.35 : null),
    update(e, A, dt, tgt, toT, d, inWind) {
      const R = 1.7, SWIM = 12, RISE = 0.6;
      if (inWind) { e.atk = 0.9; return STAND; }   // (atk: under the water, then the leap - fieldfoes_beasts.js)
      if (!A.ph) { A.ph = 'swim'; A.st = A.t; G.sfx.monster(e.pos, 'slosh', 0.7, 0.8); }
      if (A.ph === 'swim') {
        e.atk = 0.9;
        if (Math.random() < dt * 25) G.fx.dust(e.pos.clone(), V(0, 1, 0), 0x8ab0a8, 1);
        if (d < 2.8 || A.t - A.st > 1.2 || !inWater(e.pos)) {
          A.ph = 'rise'; A.rt = A.t; A.c = onFloor(tgt.pos);
          G.fx.telegraph(A.c, R, RISE, 0x58b0e0);
          return STAND;
        }
        const l = d || 1; return { x: toT.x / l, z: toT.z / l, speed: SWIM };
      }
      if (A.ph === 'rise') {
        if (A.t - A.rt < RISE) return STAND;
        A.ph = 'leap'; A.lt = A.t;
        const dx = A.c.x - e.pos.x, dz = A.c.z - e.pos.z, l = Math.hypot(dx, dz) || 1, sp = Math.min(11, l / 0.35);
        e.vel.x = dx / l * sp; e.vel.z = dz / l * sp; e.leapUp(5);
        MV().mirror(() => G.fx.dust(e.pos.clone(), V(0, 1, 0), 0x8ab0a8, 8)); G.sfx.monster(e.pos, 'slosh', 1.0, 1);
      }
      e.atk = 1;
      E.all(e, tgt, (t) => { if (!E.had(A, t) && inRing(t, A.c, R + 0.2) && Math.hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z) < e.radius + 1.2 && E.reaches(e, t)) { E.got(A, t); hitP(e, t, e.dmg); } }, { A, r: e.radius + 1.2 });
      if ((A.t - A.lt > 0.3 && e.grounded) || A.t - A.lt > 1.5) endA(e);
      return STAND;
    },
  };
  // out of the water, or you up on a walkway over it: it rears and spits slime up at you; it lands in a ring and lies there (slow)
  K.slime = {
    can: (e, tgt, toT, d) => ((!inWater(e.pos) || toT.y > 1.2) && d < 13 && d > 1.2 ? 0.7 : null),
    update(e, A, dt, tgt, toT, d, inWind) {
      const R = 2.4, FLY = 0.6;
      if (!A.c) { A.c = onFloor(tgt.pos); G.fx.telegraph(A.c, R, A.wind + FLY, 0x9ad040); }
      if (inWind) { e.yaw = Math.atan2(toT.x, toT.z); return STAND; }
      const t = A.t - A.wind;
      if (!A.thrown) { A.thrown = true; lob(e, 'acid', e.centerPos().add(V(0, 0.3, 0)), A.c.clone().setY(A.c.y + 0.2), FLY, Math.min(2, roomAbove(e.pos, 4) - 0.6), e.dmg * 0.3); G.sfx.spit(e.pos); }
      if (!A.done && t >= FLY) {
        A.done = true;
        C().zone(A.c.clone(), R, 4, 'web', 0, { enemy: true });
        E.all(e, tgt, (o) => { if (inRing(o, A.c, R) && E.openAt(A.c, o)) { hitP(e, o, e.dmg * 0.6, 'ranged'); slowP(o, 2); } });
      }
      e.atk = 0.85 - 0.25 * Math.min(1, t / (FLY + 0.3));   // (atk: how far the spit has gone - fieldfoes_beasts.js)
      if (t > FLY + 0.3) endA(e);
      return STAND;
    },
  };

  // ---------------------------------------------------------------- 鍵番
  // Three great keys thrown to stand in the floor round you (the wind-up: the three sides marked), the chains between them snapped taut:
  // a side strikes the shins of whoever is on it (jump it), then the lock is turned - all three hauled in to the middle of it (a ring)
  const LOCK = { R: 3.0, fly: 0.45, slack: 0.45, hold: 0.75, shut: 0.15, side: 0.4, jump: 0.5, mid: 1.7 };
  K.lock = {
    can(e, tgt, toT, d) {
      if (d < 4 || d > 11 || Math.abs(toT.y) > 2 || !e.hasLOS) return null;
      const c = onFloor(tgt.pos); if (Math.abs(c.y - tgt.pos.y) > 2) return null;
      // (a key to the foe's side and one to each other corner; nearer in where there is a wall; nowhere to stand one: not now)
      const a0 = Math.atan2(-toT.x, -toT.z), pts = [];
      for (let i = 0; i < 3; i++) {
        const a = a0 + i * Math.PI * 2 / 3, dir = V(Math.sin(a), 0, Math.cos(a)), w = wallAlong(c, dir, LOCK.R + 0.4), r = Math.min(LOCK.R, w ? w.t - 0.4 : LOCK.R);
        if (r < 1.9) return null;
        const q = V(c.x + dir.x * r, c.y, c.z + dir.z * r), fy = floorAt(q.x, c.y + 0.5, q.z); if (fy == null || Math.abs(fy - c.y) > 0.6) return null;
        q.y = fy; pts.push(q);
      }
      e._lock = { c, pts }; return 0.95;
    },
    update(e, A, dt, tgt, toT, d, inWind) {
      if (!A.c) {
        A.c = e._lock.c; A.p = e._lock.pts;
        for (let i = 0; i < 3; i++) G.fx.teleLine(A.p[i], A.p[(i + 1) % 3], LOCK.side * 2, A.wind + LOCK.fly + LOCK.slack, 0xe0a040);
        G.sfx.chain(0.5, 0.4);
      }
      if (inWind) { e.yaw = Math.atan2(A.c.x - e.pos.x, A.c.z - e.pos.z); return STAND; }
      const s = A.t - A.wind, taut = LOCK.fly + LOCK.slack, shut = taut + LOCK.hold + LOCK.shut;
      if (!A.thrown) {
        A.thrown = true; e.atk = 1; G.sfx.whoosh(0.35, 0.7);
        const f = e.centerPos().add(V(0, 0.3, 0)); G.FieldFoesA.show('ky', f.toArray(), A.p.map((q) => q.toArray()), A.c.toArray(), LOCK.fly, LOCK.slack, LOCK.hold, LOCK.shut);
      }
      if (s >= taut && !A.ringed) { A.ringed = true; e.atk = 0.5; G.fx.telegraph(A.c, LOCK.mid, LOCK.hold + LOCK.shut, 0xe0a040); }
      if (s >= taut && s < shut - LOCK.shut) E.all(e, tgt, (t) => {
        if (E.had(A, t, 'trip')) return;
        const f = floorAt(t.pos.x, t.pos.y, t.pos.z), up = f == null ? 9 : t.pos.y - f;
        if (up < LOCK.jump && Math.abs(t.pos.y - A.c.y) < 1.2 && [0, 1, 2].some((i) => segDistH(t.pos, A.p[i], A.p[(i + 1) % 3]) < LOCK.side)) {
          E.got(A, t, 'trip'); hitP(e, t, e.dmg * 0.6, 'melee'); slowP(t, 1.2); G.sfx.impact(t.pos, 'metal');
        }
      }, { A, k: 'trip', at: A.c, r: LOCK.R + LOCK.side, low: (t) => { const f = floorAt(t.pos.x, t.pos.y, t.pos.z); return f == null ? undefined : f + LOCK.jump; } });
      if (s >= shut && !A.done) { A.done = true; e.atk = 1; E.all(e, tgt, (t) => { if (inRing(t, A.c, LOCK.mid) && E.openAt(A.c, t)) hitP(e, t, e.dmg * 0.8, 'aoe'); }); }
      if (s > shut + 0.3) endA(e);
      return STAND;
    },
  };
  // close: the long key run straight out (a lane), then turned as in a lock (a ring at its end)
  // (the point of the key comes KEY from its middle, for a body of size 1)
  const KEY = 1.75, keyAt = (e) => KEY * e.model.scale;
  K.keythrust = {
    melee: true,
    can: (e, tgt, toT, d) => (d <= keyAt(e) + 0.15 && Math.abs(toT.y) < 1.6 ? 0.7 : null),
    update(e, A, dt, tgt, toT, d, inWind) {
      const L = keyAt(e), TURN = 0.45, R = 1.4;
      if (!A.a) {
        A.dir = V(toT.x, 0, toT.z).normalize(); A.a = onFloor(e.pos); const w = wallAlong(A.a, A.dir, L), l = w ? Math.max(1, w.t - 0.1) : L;
        A.b = A.a.clone().addScaledVector(A.dir, l); G.fx.teleLine(A.a, A.b, 0.9, A.wind, 0xe0a040); G.sfx.chain(0.35, 0.35);
      }
      e.yaw = Math.atan2(A.dir.x, A.dir.z);
      if (inWind) return STAND;
      const s = A.t - A.wind;
      if (!A.done) {
        A.done = true; e.atk = 1; G.sfx.whoosh(0.35, 0.9);
        E.all(e, tgt, (t) => { if (inStrip(t.pos, A.a, A.b, 0.45 + 0.3) && Math.abs(t.pos.y - A.a.y) < 1.8 && E.reaches(e, t)) hitP(e, t, e.dmg * 0.4, 'melee'); });
        A.c = onFloor(A.b); G.fx.telegraph(A.c, R, TURN, 0xe0a040);
      }
      if (s >= TURN && !A.turned) {
        A.turned = true; G.sfx.chain(0.6, 0.9); G.FieldFoesA.show('sw', A.c.toArray(), R);
        E.all(e, tgt, (t) => { if (inRing(t, A.c, R) && E.reaches(e, t)) { hitP(e, t, e.dmg * 0.4, 'melee'); knock(t, A.dir.x, A.dir.z, 6, 3); } });
      }
      if (s > TURN + 0.3) endA(e);
      return STAND;
    },
  };

  // ---------------------------------------------------------------- 火夫
  // A ladle of molten rock (the wind-up), lobbed at a ring where you stand: it splashes and burns there a while. Within 10 m of the lava
  // trench it has dipped a full ladle: three rings across the line it throws on
  K.ladle = {
    can: (e, tgt, toT, d) => (d > 5 && d < e.def.range ? 0.9 : null),
    update(e, A, dt, tgt, toT, d, inWind) {
      const R = 2.2, FLY = 0.9;
      if (!A.spots) {
        const c = onFloor(tgt.pos); A.spots = [c];
        if (trenchDist(e.pos) < 10) {
          const l = Math.hypot(toT.x, toT.z) || 1, sx = -toT.z / l, sz = toT.x / l;
          for (const s of [-1, 1]) { const q = V(c.x + sx * s * 3.2, c.y, c.z + sz * s * 3.2), fy = floorAt(q.x, c.y + 0.5, q.z); if (fy == null || Math.abs(fy - c.y) > 1.5) continue; q.y = fy; A.spots.push(q); }
        }
        for (const q of A.spots) G.fx.telegraph(q, R, A.wind + FLY, 0xff6020);
        G.sfx.fire(e.pos, false);
      }
      if (inWind) { e.yaw = Math.atan2(toT.x, toT.z); return STAND; }
      const t = A.t - A.wind;
      if (!A.thrown) {
        A.thrown = true; e.atk = 1;
        const from = e.centerPos().add(V(0, 0.6, 0));
        for (const q of A.spots) lob(e, 'fireball', from, q.clone().setY(q.y + 0.2), FLY, Math.min(3, roomAbove(e.pos, 5) - 0.8), e.dmg * 0.3);
        G.sfx.whoosh(0.4, 0.6);
      }
      if (!A.done && t >= FLY) {
        A.done = true;
        for (const q of A.spots) {
          MV().mirror(() => G.vfx.nova(q.clone(), R, 0.12, { style: 'fire', dome: false, ground: 0xff7030, walls: 1.1 }));
          C().zone(q.clone(), R * 0.85, 3, 'fire', e.dmg * 0.25, { enemy: true, elem: 'fire' });
          E.all(e, tgt, (o) => { if (!E.had(A, o) && inRing(o, q, R) && E.openAt(q, o)) { E.got(A, o); hitP(e, o, e.dmg, 'aoe'); } });
        }
        G.sfx.fire(A.spots[0], true);
      }
      if (t > FLY + 0.3) endA(e);
      return STAND;
    },
  };
  // close: the hot shovel dragged across the floor before it, throwing cinders in a ring there; they smoulder a moment
  K.cinders = {
    melee: true,
    can: (e, tgt, toT, d) => (d <= 3.7 && Math.abs(toT.y) < 1.6 ? 0.6 : null),
    update(e, A, dt, tgt, toT, d, inWind) {
      const R = 2;
      if (!A.c) { const l = Math.hypot(toT.x, toT.z) || 1, k = Math.min(1.8, d); A.c = onFloor(V(e.pos.x + toT.x / l * k, e.pos.y, e.pos.z + toT.z / l * k)); G.fx.telegraph(A.c, R, A.wind, 0xff6020); A.yaw = Math.atan2(toT.x, toT.z); A.lockYaw = true; }
      e.yaw = A.yaw;
      if (inWind) return STAND;
      const t = A.t - A.wind;
      if (!A.done) {
        A.done = true; e.atk = 1;
        MV().seen('cinders', A.c, R); G.sfx.fire(A.c, false); G.sfx.whoosh(0.3, 0.6);
        C().zone(A.c.clone(), 1.6, 2, 'fire', e.dmg * 0.2, { enemy: true, elem: 'fire' });
        E.all(e, tgt, (o) => { if (inRing(o, A.c, R, 1.6) && E.openAt(A.c, o)) hitP(e, o, e.dmg * 0.8, 'melee'); });
      }
      if (t > 0.4) endA(e);
      return STAND;
    },
  };

  // ---------------------------------------------------------------- choosing between the two
  // (the first of def.skills whose `can` answers: the situational one is listed first, the main one last. A blow is not struck through
  // prison bars, nor up out of deep water at you over it: as the plain foes' (enemies.js tryAttack))
  const try0 = EP.tryAttack;
  EP.tryAttack = function (tgt, toT, distH) {
    const S = this.def.skills; if (!S) return try0.call(this, tgt, toT, distH);
    if (this.atkCd > 0 || this.state === 'spawn') return;
    if (!this.hasLOS) return;
    for (const id of S) {
      const k = K[id]; if (!k) continue;
      if (k.melee && (this.barredFrom(tgt) || (this._deep && toT.y > 0.3))) continue;
      const w = k.can(this, tgt, toT, distH); if (w == null) continue;
      this.attackState = { kind: id, t: 0, wind: w }; this.wind = 0;
      G.sfx.attackWind(this.pos, this.big);
      return;
    }
  };
  G.FieldFoesB = { K, inWater, trenchDist, roomAbove, wallAlong };
})();
