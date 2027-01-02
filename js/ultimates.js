'use strict';
// ULTIMATES: the Q slot. Very strong, very long cooldowns (~95-150 s). Each class starts with its own (classes.js);
// others are found in shops / events like skills. They count as skills for damage (src 'skill', info.ult).
(function () {
  const U = G.U, V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  // [id, name, icon, rarity, price, cooldown, desc, params]
  const UL = [
    ['ult_bastion', '不屈の城塞', '🏰', 'epic', 5600, 110, '10秒間、被ダメージ-48%・毎秒最大HPの0.9%回復。周囲15mの敵の狙いを引きつけ、周囲8mの味方の被ダメージ-25%。', { dur: 10 }],
    ['ult_meteor', '流星群', '🌠', 'legendary', 6400, 125, '1秒後から照準地点の周囲に5つの巨大隕石を0.45秒ごとに落とす。', { r: 7, dmg: 520, n: 5 }],
    ['ult_timestop', '時止め', '⏱️', 'mythic', 6700, 140, '5秒間、敵と投射物の時間がほぼ止まる。', { dur: 5 }],
    ['ult_berserk', '鬼神化', '👹', 'epic', 5600, 120, '12秒間、与ダメージ+80%・連射速度+40%・移動速度+20%。', { dur: 12 }],
    ['ult_blackhole', '重力崩壊', '🌀', 'legendary', 6500, 130, '照準地点に巨大な重力場を5秒間生んで最後に大爆縮させる。', { r: 14, dur: 5, dmg: 800 }],
    ['ult_judgement', '天罰', '🏛️', 'epic', 5900, 120, '周囲40mの全ての敵に落雷してダメージと1.5秒のスタン。スタンはボスには無効。', { r: 40, dmg: 380 }],
    ['ult_phoenix', '鳳凰', '🐦', 'legendary', 6400, 150, '15秒間、炎の衣を纏い周囲を焼く。その間に倒れるとHP50%で復活して爆発を起こす。', { dur: 15, dps: 90, r: 6 }],
    ['ult_armory', 'フルバースト', '♾️', 'epic', 5500, 110, '12秒間、弾薬無限・連射速度+50%。', { dur: 12 }],
    ['ult_legion', '亡者の軍勢', '🦴', 'epic', 6000, 140, '6体のスケルトンを25秒間召喚して共に戦わせる。', { n: 6, dur: 25, dmg: 55 }],
    ['ult_tsunami', '大津波', '🌊', 'epic', 5800, 120, '前方30mを大波で押し流す。ダメージと大きなノックバック。', { len: 30, w: 14, dmg: 450 }],
    ['ult_cryo', '絶対零度', '🥶', 'epic', 5800, 120, '周囲25mの敵を凍結させてダメージを与える。', { r: 25, dmg: 300 }],
    ['ult_inferno', '煉獄', '🏮', 'epic', 5600, 120, '8秒間、自分の周囲12mを業火で包んで敵を炎上させる。', { r: 12, dur: 8, dps: 110 }],
    ['ult_shadow', '闇討ち', '🥷', 'epic', 5900, 125, '10秒間透明になり、会心率+60%・会心ダメージ+50%。', { dur: 10 }],
    ['ult_orbital', '衛星砲', '🛰️', 'legendary', 6600, 130, '6秒間、照準地点を追う天からの光線が地上を焼き払う。', { dur: 6, dps: 360, r: 3.2 }],
    ['ult_sanctuary', '結界', '⛩️', 'epic', 5200, 120, '10秒間、結界を展開。結界内では毎秒最大HPの1.2%回復・敵に継続ダメージと鈍化。', { r: 10, dur: 10, dps: 70 }],
    ['ult_bloodstorm', '血の雨', '🧛', 'epic', 5800, 120, '8秒間、周囲15mの敵からHPを吸い続けて与ダメージの5%を回復する。1回の回復は最大HPの5%まで。', { r: 15, dur: 8, dps: 110 }],
    ['ult_overcharge', 'オーバーチャージ', '🔋', 'epic', 5000, 95, '全スキル・グラップル・パイルドライバーのクールタイムをリセット。10秒間、スキルのクールタイム-70%。', { dur: 10 }],
    ['ult_titan', '巨人化', '🗿', 'epic', 6100, 140, '12秒間、最大HP+80%・近接ダメージ+150%・パイルドライバーのダメージ+100%・被ダメージ-20%。', { dur: 12 }],
    ['ult_bladestorm', '剣舞', '🤺', 'epic', 5900, 120, '10秒間、周囲を刃が高速回転して触れた敵を切り刻む。', { dur: 10, dps: 240 }],
    ['ult_execution', '断罪', '⚖️', 'mythic', 6800, 135, '周囲30mの敵に刻印。2秒後に最大HPの25%（ボス・強敵6%）のダメージ。HP20%以下の敵は即死。即死はボスと強敵には無効。', { r: 30 }],
    ['ult_bell', '弔いの鐘', '🔔', 'mythic', 7000, 150, '鐘を3回鳴らせる。1回ごとに見えている60m以内の敵へ最大HPの10%（ボス・強敵3%）のダメージと2秒のスタン。スタンはボスには無効。', { n: 3 }],
    ['ult_godfall', '神降ろし', '🌟', 'mythic', 7000, 160, '15秒間、与ダメージ・連射速度・リロード速度・移動速度・近接ダメージ・スキルダメージ+50%。被ダメージ-40%・スキルのクールタイムなし。', { dur: 15 }],
    // (the first ultimates of 兵士 / 突撃兵 / 狙撃手 since 2026-11-29, in place of フルバースト / 鬼神化 / 闇討ち, which are still found: their
    // own block at the end of this file)
    ['ult_barrage', '支援砲撃', '🎆', 'epic', 5600, 115, '発煙筒を投げた地点（半径8m）に2秒後から6秒間、敵を狙って砲弾が降る。ボス以外の敵は当たると1秒間移動速度-40%。', { r: 8, dur: 6, dmg: 260, br: 4 }],
    ['ult_breach', '強行突破', '🦏', 'epic', 5600, 115, '5秒間視点の方へ突進してぶつかった敵をノックバックする。突進中は被ダメージ-48%。射撃か時間切れで前へ跳んで地面を叩き、周囲7mに衝撃波を放つ。', { dur: 5, r: 7, dmg: 700, hit: 180 }],
    ['ult_mark', '標的指定', '💯', 'epic', 5900, 120, '見えている敵を照準に近い順に8体まで指定する。8秒間、指定した敵は壁越しに見えてどこに当てても会心。', { n: 8, dur: 8 }],
    // (擲弾兵's first ultimate: js/satchel.js. fuse: from the moment it lies there)
    ['ult_satchel', 'サッチェルチャージ', '🎒', 'epic', 5600, 120, '大きな爆薬を投げて設置する。3秒後に爆発して半径12mへ2600ダメージ。', { r: 12, dmg: 2600, fuse: 3 }],
    // (the one before it, still to be had at 功績: its own block at the end of this file)
    ['ult_bandolier', '絨毯爆撃', '💣', 'epic', 5600, 120, '前方へ扇状にグレネードを8個投げ撒く。所持している投擲物の種類が混ざる。所持数は減らない。', { n: 8 }],
    // (skillnew_a.js: len the line the shells walk along, one every len / n of it)
    ['ult_train', '列車砲', '🚂', 'legendary', 6500, 130, '始点から36mの線に沿って巨大な砲弾を6発落とす。1発ごとに半径6mへ480ダメージ。', { len: 36, r: 6, n: 6, dmg: 480 }],
    // (神官's: js/priest.js)
    ['ult_miracle', '奇跡', '👼', 'epic', 5900, 130, '自分と周囲25mの味方を最大HPの40%回復して状態異常を解除。倒れた仲間はHP50%で起き上がる。12秒間、与ダメージ+35%・移動速度・攻撃速度・リロード速度+20%。神官は信仰60回復。', { r: 25, dur: 12, heal: 0.4 }],
    // (技師's: js/engrobot.js)
    ['ult_robot', '作業用ロボット', '🤖', 'epic', 5900, 130, '12秒間、HP250のロボットに乗り込んで被ダメージを肩代わりさせる。射撃で毎秒10発の機関砲（16ダメージ・ヘッドショットは1.8倍）、照準で半径4mへ叩きつけ（140ダメージ）。HPが尽きるか、もう一度使うと降りる。', { dur: 12, r: 4, dmg: 140, gun: 16, hp: 250 }],
    // (空挺兵's: js/para.js)
    ['ult_bombrun', '爆撃', '🧨', 'epic', 5600, 120, '12秒間空中に浮き、射撃でロケットを12発まで撃てる。1発ごとに半径4mへ220ダメージ。ジャンプで上昇、しゃがみで下降。再使用でキャンセル。', { dur: 12, n: 12, r: 4, dmg: 220 }],
    // (二輪兵's: js/bike.js)
    ['ult_meteorride', '大跳躍', (G.Icons && G.Icons.ch ? G.Icons.ch('rd:leap', '🛷') : '🛷'), 'epic', 5600, 120, 'バイクで14m跳び上がる。空中で最大30m先の落下地点を選び、もう一度押すと落下して半径8mへ2000ダメージ。着地まで無敵。着地後8秒間、炉心が減らない。', { r: 8, dmg: 2000 }],
  ];
  G.ULTS = UL.map(([id, name, icon, rarity, price, cd, desc, p]) => ({ id, name, icon, rarity, price, cd, desc, p, kind: 'ult', ult: true }));
  G.ULTS.find((u) => u.id === 'ult_meteorride').only = 'rider'; // (nobody else finds it)
  for (const u of G.ULTS) G.SKILL_BY_ID[u.id] = u;
  G.DEFAULT_ULT = 'ult_bastion';

  const A = G.abilities, VX = G.vfx;
  let P, C;
  const env = () => { P = G.player; C = G.combat; };
  A.ultPower = (sk, bare) => Math.pow(1.25, bare ? (sk && sk.lv) || 0 : A.totalLv(sk)) * (1 + (!bare && sk ? A.skm(sk.id).dmg : 0));
  A.bastionRegenK = (sk, bare) => 1 + 0.04 * (bare ? (sk && sk.lv) || 0 : A.totalLv(sk));
  A.auras = [];
  A.BELL_T = 12;   // (弔いの鐘: how long its tolls can be rung after the first, s)
  A.castUlt = function (sk, o) {
    env();
    const prev = C.curSk; C.curSk = sk.id; A.chg = (o && o.chg) || null;
    try { castUlt(sk, o && o.place); } finally { C.curSk = prev; A.chg = null; }
  };
  function castUlt(sk, place) {
    if (A.MOVE_SK.has(sk.id)) P.endMantle();
    const ch = A.chgOf(sk.id), st = P.stats, def = sk.def, pw = A.ultPower(sk) * ch.k, id = sk.id, m = A.skm(id);
    const p = A.scaleP(sk);
    const sc = (v) => v * pw, tmp = (a, d, s, i, l) => C.temp(a, d, A.effStats(sk, s), i, l);
    const info = { src: 'skill', ult: true };
    const aimPt = (range) => A.aim(range || 50).floorPt.clone();
    let ok = true;
    switch (id) {
      case 'ult_bastion': {
        tmp('ult_bastion', p.dur, { armor: m.x_fort ? 0.58 : 0.48, hpRegen: st.maxHp * (m.x_regen ? 0.015 : 0.009) * A.bastionRegenK(sk) }, '🏰', '不屈の城塞');
        // a golden barrier around you for as long as it lasts; a ring runs out to the 15 m it draws foes' aim from
        A.bastTook = 0; A.bastAt = G.game.time; A.bastVx = VX.shield(P, 1.7, 0xffc040, p.dur, { c2: 0xfff4d0, alpha: 0.3, lift: 0.95 });
        VX.nova(P.pos.clone(), 15, 0.45, { style: 'gold', dome: false });
        if (m.x_nova) { const c = P.pos.clone(); VX.nova(c, 8, 0.25, { style: 'gold' }); A.radial(c, 8, 0.25, (e) => { const to = e.pos.clone().sub(c).setY(0).normalize(); C.damageEnemy(e, sc(150), Object.assign({ knock: 20, dir: to.setY(0.5) }, info)); }); }
        G.fx.flash(P.chestPos(), 0xffd070, 80, 0.4, 16); G.sfx.magic(P.pos, 'holy'); G.sfx.shieldUp ? G.sfx.shieldUp() : G.sfx.bell();
        for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; G.fx.add.spawn(P.pos.x + Math.cos(a) * 1.2, P.pos.y + 0.2, P.pos.z + Math.sin(a) * 1.2, Math.cos(a) * 2, U.rand(2, 5), Math.sin(a) * 2, 0.9, 0.12, 0.02, 1, 0.85, 0.4, 1, 0, 0); }
        break;
      }
      case 'ult_meteor': {
        // each one: a warning circle on the floor, a burning rock that falls into it in exactly 1 s, and the blast as it lands
        // (none falls in the next area: those still to come stay behind with this one)
        const c = place && place.at ? place.at.clone() : aimPt(60), n = p.n + (m.x_more ? 5 : 0), er = p.r * (1 + (st.explosionRadius || 0)), fall = A.fallPlan(sk, n - 1, true), w0 = G.world;
        for (let i = 0; i < n; i++) {
          const pt = i ? c.clone().add(V(fall[i - 1][0] * p.r, 0, fall[i - 1][1] * p.r)) : c.clone();
          A.task(() => {
            if (G.world !== w0) return;
            const fl = G.world.floorBelow(pt.x, pt.y + 3, pt.z); if (fl > -50) pt.y = fl;
            G.fx.telegraph(pt.clone().setY(pt.y + 0.02), er, 1.0, 0xff6020);
            VX.meteor(pt.clone().add(V(10, 38, -7)), pt.clone().add(V(0, 0.9, 0)), 1.0, 2.2);
            A.task(() => {
              if (G.world !== w0) return;
              C.explode(pt.clone().add(V(0, 1, 0)), p.r, sc(p.dmg), Object.assign({ color: 0xff7030 }, info));
              VX.nova(pt.clone(), er, 0.3, { style: 'fire', dome: false }); G.fx.debris(pt.clone().add(V(0, 0.5, 0)), G.world.mats.rock, 10, 0.4, 9);
              if (m.x_crater) C.zone(pt, p.r * 0.7, 5, 'fire', sc(40));
              G.sfx.explosion(pt, 1.6); P.addShake(0.4);
            }, 1.0);
          }, i * 0.45);
        }
        G.sfx.rumble(3, 1); break;
      }
      case 'ult_bell': {
        // a bell appears above you; at each toll a golden ring runs out to 60 m and every foe in sight is struck as it reaches him
        // (早鐘: the next toll can follow twice as soon; 余韻: a longer stun; 響き渡る: through walls; 割れ鐘: 防御ダウン; 最後の鐘: a foe it kills bursts, A.augB)
        // The first as it goes off, the others each as its key is pressed again (skillcast_d.js), within A.BELL_T s of the first
        const n = p.n + (m.x_four ? 1 : 0), gap = m.x_quick ? 0.45 : 0.9, R = 60, dur = 0.9, stun = m.x_linger ? 3 : 2, toll = m.x_toll ? sc(120) : 0;
        const ring = () => {
          G.sfx.bell(); G.fx.flash(P.chestPos(), 0xffe8b0, 90, 0.3, 30); P.addShake(0.3);
          const c = P.pos.clone(), eye = G.camera.position.clone();
          VX.nova(c, R, dur, { style: 'gold', dome: false });
          for (const e of G.enemies.list) {
            if (!e.alive || e.ally || e.pos.distanceTo(c) > R) continue;
            if (!m.x_far && !G.world.los(eye, e.centerPos())) continue;
            const d = Math.max(0, Math.hypot(e.pos.x - c.x, e.pos.z - c.z) - (e.radius || 0.5));
            A.task(() => {
              if (!e.alive) return;
              C.damageEnemy(e, e.maxHp * (e.boss ? 0.03 : 0.1), Object.assign({ noMarker: true, fixed: true, bellToll: toll }, info));
              if (!C.ccBoss(e)) C.stun(e, stun);
              G.fx.sparks(e.centerPos(), null, 8, 0xffe0a0, 4);
              if (m.x_crack && A.augB) A.augB.crack(e);
            }, VX.novaTime(d, R, dur));
          }
          if (m.x_heal) C.heal(P.stats.maxHp * 0.015);
        };
        A.bell = { sk: id, left: n - 1, n, gap, at: G.game.time, until: G.game.time + A.BELL_T, area: G.game.area, ring };
        A.bellPlan = { n: 1, gap, last: n < 2 }; // (one haul of the rope a toll: skillcast_d.js u_bell)
        VX.bell(P, n > 1 ? A.BELL_T : 1.5, [0]);
        A.task(ring, 0);
        break;
      }
      case 'ult_godfall': {
        const dur = p.dur + (m.x_long ? 5 : 0);
        tmp('ult_godfall', dur, { dmg: 0.5, fireRate: 0.5, reloadSpeed: 0.5, moveSpeed: 0.5 + (m.x_swift ? 0.2 : 0), jumpPower: m.x_swift ? 0.3 : 0, meleeDmg: 0.5, skillDmg: 0.5, armor: 0.4 }, '🌟', '神降ろし');
        if (A.augB) A.augB.godfall(sk, m, dur, sc);
        // a column of light comes down on you; the glow stays on you for as long as it lasts
        VX.pillar(P.pos.clone(), 2.2, 45, 0xffe8a0, 1.0, { c2: 0xffffff, groundKind: 'holy', speed: 6 });
        VX.motes(P, 0xffe090, dur, 26);
        if (m.x_nova) { const c = P.pos.clone(); VX.nova(c, 15, 0.4, { style: 'holy' }); A.radial(c, 15, 0.4, (e) => C.damageEnemy(e, sc(600), Object.assign({ noMarker: true }, info))); }
        else VX.nova(P.pos.clone(), 6, 0.35, { style: 'holy', dome: false });
        G.fx.flash(P.chestPos(), 0xfff0c0, 120, 0.5, 30); G.sfx.magic(P.pos, 'holy'); G.sfx.bell();
        break;
      }
      case 'ult_timestop':
        G.game.slowTime(0.95, p.dur); // enemies keep 5% of their speed
        tmp('ult_timestop', p.dur, { dmg: m.x_free ? 0.35 : 0, hpRegen: m.x_heal ? st.maxHp * 0.012 : 0, moveSpeed: m.x_walk ? 0.3 : 0 }, '⏱️', '時止め');
        VX.nova(P.pos.clone(), 45, 0.7, { style: 'time', hk: 0.25 });
        if (A.ultC) A.ultC.timestop(m, p.dur); // (its upgrades: the block below)
        G.ui.tint('chrono', p.dur); G.sfx.magic(P.pos, 'dark'); G.sfx.bell(); break;
      case 'ult_berserk':
        tmp('ult_berserk', p.dur, { dmg: 0.8 + (m.x_rage ? 0.4 : 0), fireRate: 0.4, moveSpeed: 0.2, reloadSpeed: m.x_reload ? 0.5 : 0, armor: m.x_iron ? 0.24 : 0 }, '👹', '鬼神化');
        if (A.augB) A.augB.berserk(sk, m);
        VX.nova(P.pos.clone(), 6, 0.3, { style: 'blood' }); VX.motes(P, 0xff3020, p.dur, 22);
        G.ui.tint('rage', p.dur); G.sfx.monster(null, 'roar', 1.3, 0.6); break;
      case 'ult_blackhole': {
        // a gravity well (its black heart and the disk turning round it: vfx.js, through the zone), then it collapses into a blast of r x 0.75
        const pt = place && place.at ? place.at.clone() : aimPt(45);
        C.zone(pt, p.r, p.dur, 'gravity', 0, { onEnd: () => { C.explode(pt.clone().add(V(0, 1, 0)), p.r * 0.75, sc(p.dmg) * (m.x_crush ? 1.6 : 1), Object.assign({ color: 0xa070ff }, info)); VX.nova(pt.clone(), p.r * 0.75 * (1 + (P.stats.explosionRadius || 0)), 0.25, { style: 'dark' }); P.addShake(0.6); } });
        if (m.x_tear) C.zone(pt, p.r, p.dur, 'grasp', sc(80), { interval: 0.5 });
        G.sfx.magic(pt, 'dark'); G.sfx.rumble(p.dur, 0.8); break;
      }
      case 'ult_judgement': {
        // a ring of storm runs out to r; each foe it reaches is struck by a bolt from the sky
        const strike = (k) => {
          const c = P.pos.clone(), dur = 0.6;
          VX.nova(c, p.r, dur, { style: 'emp', dome: false });
          const n = A.radial(c, p.r, dur, (e) => {
            const q = e.centerPos();
            VX.pillar(e.pos.clone(), [0.7, 0.9, 1.15][ch.i], 30, 0x9ab8ff, 0.28, { c2: 0xffffff, ground: false, speed: 10 });
            G.fx.lightning(q.clone().add(V(U.rand(-3, 3), 30, U.rand(-3, 3))), q, 0xe0e8ff);
            G.fx.ring(e.pos.clone(), 2, 0xc0d8ff, 0.3); G.fx.flash(q, 0xc0d0ff, 40, 0.15, 14);
            C.damageEnemy(e, sc(p.dmg) * k, Object.assign({ el: 'volt' }, info)); if (!C.ccBoss(e)) C.stun(e, m.x_stun ? 3 : 1.5);
          });
          G.sfx.thunder && G.sfx.thunder(1); P.addShake(0.4);
          return n;
        };
        if (!strike(1)) G.ui.toastSmall('⚡ 雷は天を裂いた — 敵がいない');
        if (m.x_twice) A.task(() => strike(1), 1.0);
        if (m.x_cloud && A.full(id)) A.fullC.cloud(p.r, sc(p.dmg)); // (雷雲: skillfull_c.js)
        break;
      }
      case 'ult_phoenix':
        tmp('ult_phoenix', p.dur, { hpRegen: m.x_heal ? st.maxHp * 0.006 : 0 }, '🐦', '鳳凰'); P.phoenixFull = !!m.x_rebirth;
        { const a = { kind: 'fire', t: p.dur, at: G.game.time, r: p.r, dps: sc(p.dps), follow: true, col: 0xff7030, sk: id }; A.auras.push(a); a.mt = VX.motes(P, 0xff8030, p.dur, 30, true); } // (at, mt: its last blow, skillcast_d.js)
        VX.nova(P.pos.clone(), p.r, 0.3, { style: 'fire' });
        G.sfx.fire && G.sfx.fire(P.pos, true); G.fx.fireBurst(P.pos.clone(), 3); break;
      case 'ult_armory':
        tmp('ult_armory', p.dur, { infAmmo: 1, fireRate: m.x_rate ? 0.75 : 0.5, dmg: m.x_dmg ? 0.25 : 0, recoil: m.x_cool ? -0.5 : 0, spread: m.x_cool ? -0.5 : 0, pierce: m.x_ap ? 1 : 0 }, '🔫', 'フルバースト'); C.refill && C.refill(1, true);
        VX.nova(P.pos.clone(), 3.5, 0.3, { style: 'gold', dome: false }); VX.motes(P, 0xffd060, p.dur, 14);
        if (A.ultC) A.ultC.armory(m); // (its upgrades: the block below)
        G.sfx.mech('boltBack'); G.sfx.mech('boltFwd', 0.15); break;
      case 'ult_legion': {
        const n = p.n + (m.x_more ? 5 : 0), L = A.ultC ? A.ultC.legion(m, p.dur, sc(p.dmg), m.x_explode ? sc(150) : 0) : null; // (its upgrades: the block below)
        for (let i = 0; i < n; i++) { const at = place && place.marks && place.marks[i], a = A.summonSkeleton(at ? V(at[0], at[3], at[1]) : P.pos.clone().add(V(Math.cos(i * 6.28 / n) * 2.5, 0, Math.sin(i * 6.28 / n) * 2.5)), p.dur, sc(p.dmg), m.x_explode ? sc(150) : 0, Object.assign({ yaw: P.yaw + Math.PI }, L ? L.opt() : null)); if (L) L.add(a); }
        G.sfx.monster(P.pos, 'groan', 1.1, 0.8); break;
      }
      case 'ult_tsunami': {
        // a wall of water rises in front of you and rolls 30 m along your aim: each foe in its lane is hit when its leading edge reaches him
        const f = P.forward(); f.y = 0; f.normalize();
        const a = P.pos.clone(), speed = 22, mid = a.clone().addScaledVector(f, p.len / 2);
        const ebb = m.x_ebb ? A.fullC.ebb(a, f, p, speed, m.x_second ? 0.8 : 0) : null; // (引き波: skillfull_c.js)
        const wave = (k) => {
          const W = VX.wave(a, f, p.len, p.w, speed, { start: 1.5 });
          if (VX.debug) VX.dbgLane(a, f, p.len, p.w);
          const hit = new Set(), w0 = G.world; let t = 0;
          A.flow((dt) => {
            if (G.world !== w0) return false;
            const front = VX.waveFront(t, W.start, speed, p.len, W.H);
            for (const e of G.enemies.inRadius(mid, p.len * 0.6 + 2)) {
              if (hit.has(e)) continue;
              const rx = e.pos.x - a.x, rz = e.pos.z - a.z, along = rx * f.x + rz * f.z, side = Math.abs(rx * f.z - rz * f.x);
              if (along < -1 || along > front || side > p.w / 2) continue;
              hit.add(e); if (ebb) ebb.add(e); C.damageEnemy(e, sc(p.dmg) * k, Object.assign({ knock: 22 * k, dir: f.clone().setY(0.4) }, info));
            }
            t += dt;
            return t <= W.travel + 0.05;
          });
          G.sfx.whoosh(1, 0.4); G.sfx.rumble(1.2, k);
        };
        wave(1);
        if (m.x_second) A.task(() => wave(1), 0.8);
        break;
      }
      case 'ult_cryo': {
        // a dome of frost swells out to r, freezing each foe as it reaches him; spikes of ice burst up along its edge
        const c = P.pos.clone(), dur = 0.6, hit = [], age = m.x_iceage && A.full(id) ? A.fullB.iceAge(c, p.r, dur) : null; // (氷河期: skillfull_b.js)
        VX.nova(c, p.r, dur, { style: 'ice' }); VX.area(c, p.r, 'frost', dur + 1.6, { grow: dur });
        A.radial(c, p.r, dur, (e) => { hit.push(e); G.Elem.wet(e, ch.t); C.damageEnemy(e, sc(p.dmg), Object.assign({ el: 'ice', frz: ch.t }, info)); if (age) age(e); });
        if (m.x_shatter) A.task(() => { for (const e of hit) if (e.alive) { C.damageEnemy(e, sc(p.dmg), Object.assign({ el: 'ice' }, info)); G.fx.sparks(e.centerPos(), null, 10, 0xd8f0ff, 5); VX.spikes([e.pos.clone()], { kind: 'ice', r: 1.2, h: 1.6, n: 4, dur: 0.5 }); } G.sfx.ice(P.pos); }, 1.5);
        if (m.x_armor) tmp('ult_cryo_armor', 8, { armor: 0.24 }, '🛡️');
        G.fx.flash(P.chestPos(), 0xd8f0ff, 70, 0.4, 30); G.sfx.magic(P.pos, 'ice'); break;
      }
      case 'ult_inferno':
        A.auras.push({ kind: 'fire', t: p.dur, at: G.game.time, r: p.r, dps: sc(p.dps), follow: true, col: 0xff5010, burn: true, sk: id, onEnd: m.x_end ? () => { C.explode(P.pos.clone().add(V(0, 1, 0)), 12, sc(400), Object.assign({ color: 0xff5010 }, info)); VX.nova(P.pos.clone(), 12 * (1 + (P.stats.explosionRadius || 0)), 0.3, { style: 'fire' }); } : null });
        VX.nova(P.pos.clone(), p.r, 0.35, { style: 'fire', dome: false });
        if (m.x_heal) tmp('ult_inferno_heal', p.dur, { hpRegen: st.maxHp * 0.006 }, '💚');
        G.sfx.fire && G.sfx.fire(P.pos, true); break;
      case 'ult_miracle': G.Priest.miracle(sk, p, ch.k); break;
      case 'ult_shadow':
        tmp('ult_shadow', p.dur, { invis: 1, critChance: 0.6, critMul: m.x_lethal ? 1.0 : 0.5, moveSpeed: m.x_speed ? 0.3 : 0 }, '🥷', '闇討ち');
        if (A.augB) A.augB.shadow(sk, m, p.dur);
        VX.nova(P.pos.clone(), 4, 0.3, { style: 'dark' }); G.fx.smoke(P.pos.clone().add(V(0, 0.6, 0)), 18, 1.3, 0x1a1024, 0.5, 1.3);
        G.sfx.magic(P.pos, 'dark'); break;
      case 'ult_orbital': A.auras.push({ kind: 'beam', t: p.dur, r: p.r, dps: sc(p.dps), pt: place && place.at ? place.at.clone() : aimPt(70), track: m.x_track ? 9 : 3, sk: id }); if (m.x_twin) A.fullC.twin(A.auras[A.auras.length - 1]); G.sfx.zap && G.sfx.zap(P.pos); break;
      case 'ult_sanctuary': { const c = place && place.at && !m.x_follow ? place.at.clone() : P.pos.clone(); A.auras.push({ kind: 'holy', t: p.dur, r: p.r, dps: sc(p.dps), c, heal: (m.x_heal ? 0.02 : 0.012) * A.effK(sk), follow: !!m.x_follow, sk: id }); VX.nova(c, p.r, 0.35, { style: 'holy', dome: false }); G.sfx.magic(P.pos, 'holy'); break; }
      case 'ult_bloodstorm': A.auras.push({ kind: 'drain', t: p.dur, at: G.game.time, r: p.r, dps: sc(p.dps), follow: true, ls: m.x_ls ? 0.08 : 0.05, big: !!m.x_ls, over: !!m.x_over, sk: id }); VX.nova(P.pos.clone(), p.r, 0.4, { style: 'blood', dome: false }); G.sfx.magic(P.pos, 'dark'); break;
      case 'ult_overcharge':
        P.ocCd = Math.max(0.12, 0.3 * Math.pow(0.95, A.totalLv(sk))); C.cdResetAll(); P.pileCd = 0; tmp('ult_overcharge', p.dur, { skillDmg: m.x_power ? 0.3 : 0, moveSpeed: m.x_volt ? 0.2 : 0 }, '🔋', 'オーバーチャージ');
        if (A.augB) A.augB.overcharge(sk, m, sc);
        VX.nova(P.pos.clone(), 4, 0.3, { style: 'emp' }); VX.motes(P, 0x80d0ff, p.dur, 16);
        G.sfx.zap && G.sfx.zap(P.pos); G.fx.flash(P.chestPos(), 0x80d0ff, 50, 0.3, 14); break;
      case 'ult_titan': {
        const before = st.maxHp;
        tmp('ult_titan', p.dur, { maxHpPct: 0.8, meleeDmg: 1.5, pileDmg: 1.0, armor: m.x_iron ? 0.32 : 0.2, moveSpeed: m.x_step ? 0.2 : 0 }, '🗿', '巨人化');
        if (A.ultC) A.ultC.titan(m, sc); // (its upgrades: the block below)
        P.grow = { k: 1.5, temp: 'ult_titan', area: G.game.area }; // (the body half as big again: player.js updateSize)
        P.hp += Math.max(0, P.stats.maxHp - before);
        if (m.x_heal) C.heal(P.stats.maxHp * 0.09);
        if (m.x_stomp) A.auras.push({ kind: 'stomp', t: p.dur, r: 8 * (1 + m.area), dmg: sc(80), follow: true, every: 1.5, sk: id });
        VX.nova(P.pos.clone(), 5, 0.3, { style: 'shock' }); G.fx.debris(P.pos.clone().add(V(0, 0.3, 0)), G.world.mats.rock, 8, 0.3, 6);
        G.sfx.monster(null, 'roar', 0.7, 0.8); P.addShake(0.5); break;
      }
      case 'ult_bladestorm': A.stormAt = G.game.time; P.bladesT = p.dur; P.bladesDps = sc(p.dps); P.bladesUlt = true; P.bladesN = 6; P.bladesR = 3 + (m.x_wide ? 1.5 : 0) + m.area * 3; P.bladesSk = id; G.sfx.whoosh(0.8, 0.6); break;
      case 'ult_execution': {
        // a red sigil under each foe within r; 2 s later (即決: 1 s) a blade of light comes down on every one still standing. Its other
        // upgrades (A.ultC, the block below): 罪の重さ (a share of what each took while marked, put on after the blade), 見せしめ (the foes
        // round each one it fells stunned), 二度目の裁き (the same again on the ones left, 3 s on)
        const list = G.enemies.inRadius(P.pos, p.r), X5 = A.ultC;
        const th = m.x_thresh ? 0.3 : 0.2, k = m.x_dmg ? 1.4 : 1, wait = m.x_quick ? 1 : 2;
        for (const e of list) VX.area(e.pos.clone(), 1.3, 'blood', wait + 0.1, { follow: e, col: [0xff2040, 0xff6070] });
        VX.nova(P.pos.clone(), p.r, 0.45, { style: 'blood', dome: false });
        const sin = m.x_sin && X5 ? X5.watch(list) : null;
        const strike = (first) => {
          let kills = 0; const fell = [];
          for (const e of list) {
            if (!e.alive) continue;
            VX.pillar(e.pos.clone(), 0.7, 14, 0xff2a48, 0.3, { c2: 0xffd0d8, ground: false, speed: 9 });
            VX.slash(e.centerPos(), P.pos.clone().sub(e.pos).setY(0).normalize(), 1.6, 2.6, 0xff4060, { tilt: 0.9, dur: 0.16 });
            if (!e.boss && e.hp < e.maxHp * th) { C.damageEnemy(e, e.hp + (e.shield || 0) + 1, Object.assign({ noBuffs: true }, info, { fixed: true, forceExecute: true })); kills++; fell.push(e); continue; }
            C.damageEnemy(e, e.maxHp * (e.boss ? 0.06 : 0.25) * k * (1 + (st.ultDmg || 0)) * (1 + m.dmg), Object.assign({ noBuffs: true }, info, { fixed: true }));
            if (first && sin && e.alive) X5.sin(e, sin);
            if (!e.alive) { kills++; fell.push(e); }
          }
          if (m.x_refund && kills) { C.ultReduce(3 * kills); G.ui.toastSmall(`🔁 断罪の連鎖：クールタイム-${3 * kills}秒`); }
          if (m.x_fear && X5) X5.fear(fell);
          G.sfx.bell(); P.addShake(0.4);
        };
        A.task(() => {
          if (sin) X5.unwatch(sin);
          strike(true);
          if (m.x_again && X5) X5.again(list, strike);
        }, wait);
        G.sfx.magic(P.pos, 'dark'); if (!list.length) G.ui.toastSmall('⚖️ 断罪すべき者がいない');
        break;
      }
      // (支援砲撃 / 突破 / 標的指定: their own block at the end of this file. False: nothing has gone off yet - the flare is only taken in
      // the hand, or put away again - and the cooldown waits)
      default: ok = A.newCast && A.newCast[id] ? !!A.newCast[id](sk, p, m, sc, place) : !!(A.ult3 && A.ult3(sk, { p, pw, sc, tmp, info, m, ch, place }));
    }
    if (!ok) return;
    if (G.CastAnim) G.CastAnim.cast(id);   // (the arms' motion of the cast: castanim.js)
    ultDone(sk);
  }
  // ---- casting an ultimate: what every one does as it goes off (支援砲撃: as its flare leaves the hand, A.ultDone) ----
  A.ultDone = function (sk) { env(); const prev = C.curSk; C.curSk = sk.id; try { ultDone(sk); } finally { C.curSk = prev; } };
  function ultDone(sk) {
    const st = P.stats, def = sk.def, id = sk.id;
    if (P.cutReload) P.cutReload(); // (an ultimate that went off puts down a reload under way: player.js cutReload)
    sk.cd = A.cdOf(sk); sk.maxCd = sk.cd;
    if (C.skOnCast(id)) sk.cd = 0;
    if (st.ultEcho && Math.random() < 0.2) { sk.cd *= 0.5; G.ui.toastSmall('🔁 アンコール：アルティメットのクールタイム-50%'); }
    if (st.ultHeal) C.heal(st.maxHp * st.ultHeal);
    if (st.ultShield) C.timedShield(80 * st.ultShield, 10, 200);
    if (st.ultOver) C.temp('ua_over', 20, { dmg: 0.3, fireRate: 0.2 }, '⚡', '覚醒');
    if (st.ultTech) { for (let i = 1; i < P.skills.length; i++) { const s = P.skills[i]; if (s) { s.cd = 0; if (s.maxCharges) s.charges = s.maxCharges; } } P.pileCd = 0; }
    G.buffs.emit('onSkill', { skill: sk, ult: true });
    G.ui.abilityFlash(sk);
    G.ui.banner(`${def.icon} ${def.name}`, '— ULTIMATE —');
    G.sfx.ultCast ? G.sfx.ultCast() : G.sfx.ui('rare');
  }

  // auras that follow you or stay put (fire coats, drain, sanctuary, orbital beam)
  A.updateUltAuras = function (dt) {
    env();
    for (let i = A.auras.length - 1; i >= 0; i--) {
      const a = A.auras[i]; a.t -= dt; a.tick = (a.tick || 0) - dt;
      const c = a.kind === 'beam' ? a.pt : a.follow ? P.pos : a.c;
      if (a.kind === 'stomp') {
        a.tick = (a.tick || 0); if (a.tick <= 0) { a.tick = a.every; const sc0 = P.pos.clone(); VX.nova(sc0, a.r, 0.25, { style: 'shock', dome: false }); A.radial(sc0, a.r, 0.25, (e) => { C.damageEnemy(e, a.dmg, { src: 'skill', ult: true, sk: a.sk }); if (!e.boss) C.stun(e, 0.4); }); G.fx.debris(sc0.clone().add(V(0, 0.3, 0)), G.world.mats.rock, 5, 0.25, 5); G.sfx.explosion(P.pos, 0.6); P.addShake(0.3); }
        if (a.t <= 0) A.auras.splice(i, 1);
        continue;
      }
      if (a.seek) a.seek(dt); else if (a.kind === 'beam') a.pt.lerp(A.aim(70).floorPt, Math.min(1, dt * (a.track || 3)));
      VX.auraTick(a, c, dt); // (its look: vfx.js, the same on every screen)
      if (a.tick <= 0) {
        a.tick = 0.5;
        let dealt = 0;
        let nb = 0;
        for (const e of G.enemies.inRadius(c, a.r)) { const d = C.damageEnemy(e, a.dps * 0.5, { src: 'skill', ult: true, proc: true, sk: a.sk, burn: !!a.burn }); dealt += d || 0; if (a.kind === 'holy' && G.Elem) G.Elem.give(e, 'ice'); if (a.kind === 'drain' && d > 0 && nb++ < 6) G.fx.beam(e.centerPos(), P.chestPos(), 0xc01828, 0.05, 0.35); }
        if (a.ls && dealt) { if (a.over) C.leechOver(dealt * a.ls, false, a.big, 120, 120); else C.leech(dealt * a.ls, false, a.big); }
        if (a.heal && Math.hypot(P.pos.x - c.x, P.pos.z - c.z) < a.r) C.heal(P.stats.maxHp * a.heal * 0.5, true);
        if (a.heal && G.Rooms2) G.Rooms2.mercBathe('sanct', c, a.r, 0, a.heal * 0.5 * C.healK());
      }
      if (a.t <= 0) { VX.auraEnd(a); A.auras.splice(i, 1); if (a.onEnd) A.withSk(a.sk, a.onEnd)(); }
    }
    if (P.bladesUlt && P.bladesT <= 0) P.bladesUlt = false;
    // time-limited shields expire (whatever of them is left is removed)
    if (P.tShields && P.tShields.length) for (let i = P.tShields.length - 1; i >= 0; i--) { const s = P.tShields[i]; s.t -= dt; if (s.t <= 0) { P.os = Math.max(0, P.os - Math.min(P.os, s.left)); P.tShields.splice(i, 1); } }
  };
  // the world is left: what was set down in it (a sanctuary, a beam from above) and what was still to come there (the second wave, the
  // blow a moment after) end there, and so does a leap or a lunge under way; what goes about with you goes on
  A.leaveAuras = function () {
    for (let i = A.auras.length - 1; i >= 0; i--) if (!A.auras[i].follow) { VX.auraEnd(A.auras[i]); A.auras.splice(i, 1); }
    for (let i = A.tasks.length - 1; i >= 0; i--) if (!A.tasks[i].stay) A.tasks.splice(i, 1);
    if (A.rifts) A.rifts.length = 0;
    if (G.player) G.player.leap = G.player.lunge = null;
  };
  A.clearUltAuras = function () {
    for (const a of A.auras) VX.auraEnd(a); A.auras.length = 0; A.bell = null; A.tasks.length = 0; A.flows.length = 0;
    // what a cast of the life that ended had going, its flow dropped above: a rush / charge cut off mid-way (else it stayed taken for
    // good, and the charge's guard held on with no end), the rifts, the shadows, a leap still in the air, a lunge, a glide
    A.rush = A.charge = A.guard = null; if (A.rifts) A.rifts.length = 0;
    if (G.player) { G.player.leap = G.player.lunge = null; G.player.dragT = G.player.glideT = 0; }
    if (A.shadows) { for (const s of A.shadows.list) G.scene.remove(s.g); A.shadows = null; }
  };
})();

// ================================================================ フルバースト・時止め・亡者の軍勢・巨人化・断罪: their upgrades
// (skillaug.js UQ2, read with A.skm). castUlt above calls A.ultC as each goes off (and puts the ones that are only numbers into its own
// temp); the rest is hooked here - a hit, a kill, a shot, a melee blow, each frame - and dropped with an area left. The places they
// reach into: weapons.js (W.switchK, s.hitBlast), melee.js (W.meleeReach, W.onHeavy), abilities.js (summonSkeleton's o), enemies.js
// (C.tauntOf), combat.js (C.dropProjectile); the second yank of 断罪: castanim_ults.js u_execution_again
(function () {
  const A = G.abilities, U = G.U, V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), UP = new THREE.Vector3(0, 1, 0);
  const W = G.weapons, VX = G.vfx, Cm = G.combat;
  let P, C;
  const env = () => { P = G.player; C = G.combat; };
  const X = (A.ultC = {});
  const now = () => G.game.time;
  const on = (id) => !!(P && P.temps && P.temps.has(id));
  const skm = (id) => A.skm(id);

  // ---------------------------------------------------------------- フルバースト
  // 冷えた銃身 (recoil and spread -50%) and 鋼芯弾 (+1 pierce): in its own temp (castUlt). 持ち替え無用 (as it goes off the magazines of the
  // other guns you carry full; while it lasts a gun comes up in SWAP.k of the time: weapons.js W.switchK), 爆ぜる弾 (every BOOM.n-th shot
  // while it lasts a round that bursts where it strikes, a foe or the wall it stops at: BOOM.r m, BOOM.k of its damage - weapons.js
  // s.hitBlast, its tracer orange), 尽きぬ弾雨 (each foe killed while it lasts: STORM.t s more of it)
  const SWAP = { k: 0.5 }, BOOM = { n: 5, r: 2.5, k: 0.5 }, STORM = { t: 0.5 };
  let boomN = 0;
  X.armory = function (m) {
    env(); boomN = 0;
    if (!m.x_swap) return;
    let n = 0;
    for (const w of G.Dual.all(P)) {
      if (!w || w === P.weapon || (W.isHeat && W.isHeat(w))) continue;
      const mx = W.stats(w).mag; if (w.mag < mx) { w.mag = mx; w.magAcc = 0; n++; }
    }
    if (n) { G.sfx.mech('magIn', 0.12, 0.6); G.ui.toastSmall('🔄 持ち替え無用：ほかの銃もマガジン全回復'); }
  };
  W.switchK = () => (on('ult_armory') && skm('ult_armory').x_swap ? SWAP.k : 1);
  const shoot0 = W.shoot;
  W.shoot = function (w, s) {
    if (on('ult_armory') && skm('ult_armory').x_boom && ++boomN >= BOOM.n) { boomN = 0; s = Object.assign({}, s, { hitBlast: { r: BOOM.r, k: BOOM.k } }); }
    return shoot0.apply(this, [w, s].concat(Array.prototype.slice.call(arguments, 2)));
  };
  function stormKill(e) {
    const tp = P.temps.get('ult_armory'); if (!tp) return;
    tp.t += STORM.t; tp.max += STORM.t;
    G.fx.dmgNum(e.centerPos().add(V(0, 0.9, 0)), `+${STORM.t}秒`, 'crit');
    G.fx.sparks(e.centerPos(), UP, 8, 0xffd060, 3);
  }

  // ---------------------------------------------------------------- 時止め
  // 自由な歩み (+30% speed): in its own temp (castUlt). While it lasts the foes are stopped (X.stopped). 余波 (time moving again: every foe
  // AFTER.k slower for AFTER.t s, a guardian not - C.slowFor), 砕ける時 (a melee blow on a stopped foe a crit: the hit hook below), 止まった
  // 弾 (a foe's round that comes within CATCH.r of you while they are stopped falls apart where it is), 溜まる傷 (ECHO.k of all you dealt
  // each foe while they were stopped, on him again as time moves - as it is, nothing added to it or taken off it)
  const AFTER = { t: 2, k: 0.5 }, ECHO = { k: 0.3 }, CATCH = { r: 0.6 };
  let TS = null;   // { area, acc: Map(foe -> damage dealt), m }
  X.timestop = function (m, dur) {
    env();
    const area = G.game.area, S = { area, acc: TS && TS.area === area ? TS.acc : new Map(), m };
    TS = S;
    if (m.x_catch) A.flow(() => { if (TS !== S || G.game.area !== area || !on('ult_timestop')) return false; catchRounds(); return true; });
    if (m.x_after || m.x_echo) A.task(() => release(S), dur, undefined, true);
  };
  X.stopped = () => !!(TS && on('ult_timestop') && G.game.area === TS.area);
  function catchRounds() {
    const px = P.pos.x, py = P.pos.y, pz = P.pos.z, ph = P.height || 1.8;
    for (let i = C.projectiles.length - 1; i >= 0; i--) {
      const p = C.projectiles[i]; if (!p || p.owner !== 'enemy' || p.stuck) continue;
      const dy = U.clamp(p.pos.y - py, 0, ph);
      if (Math.hypot(p.pos.x - px, p.pos.z - pz, p.pos.y - (py + dy)) > CATCH.r + (p.radius || 0.1)) continue;
      const at = p.pos.clone();
      C.dropProjectile(p);
      // (it shatters like glass where it hung: pale shards, a glint)
      G.fx.sparks(at, null, 14, 0xc8e0ff, 3); G.fx.flash(at, 0xa8c8ff, 6, 0.14, 4);
      if (G.sfx.hitShield) G.sfx.hitShield(at);
    }
  }
  function release(S) {
    if (TS !== S) return;
    TS = null;
    if (G.game.area !== S.area) return;
    env();
    const m = S.m;
    // time let go: a ring of it runs back out over the ground
    VX.nova(P.pos.clone(), 30, 0.45, { style: 'time', dome: false });
    if (m.x_after) for (const e of G.enemies.list) {
      if (!e.alive || e.ally || C.unmoved(e)) continue;
      C.slowFor(e, AFTER.t, AFTER.k);
      G.fx.ring(V(e.pos.x, e.pos.y + 0.06, e.pos.z), Math.max(0.6, (e.radius || 0.5) * 1.6), 0x9cc8ff, 0.4);
    }
    if (m.x_echo) for (const [e, d] of S.acc) {
      if (!e.alive || !(d > 0)) continue;
      const at = e.centerPos();
      const r = C.damageEnemy(e, d * ECHO.k, { src: 'dot', fixed: true, silent: true, noBuffs: true, ult: true, c5: true });
      if (r > 0) G.fx.dmgNum(at.clone().add(V(0, 0.4, 0)), r, 'crit');
      // the wounds it took all at once: shards of pale light burst off it
      G.fx.sparks(at, null, 18, 0xd8ecff, 6); G.fx.flash(at, 0xb8d8ff, 10, 0.18, 6);
    }
    if (m.x_echo && S.acc.size) P.addShake(0.25);
  }

  // ---------------------------------------------------------------- 亡者の軍勢
  // 骨の毒 (their blows and arrows poison), 弓兵 (every other one a hooded bowman: abilities.js summonSkeleton o.bow), 盾持ち (the ones with
  // a sword carry a shield, and every foe within TAUNT.r of one, a guardian not, goes for the nearest of them - C.tauntOf, enemies.js;
  // the blows they take only chip the bone, as nothing has ever worn them down), 将の号令 (the foe you last struck with a shot or a blow,
  // within CMD.t s: every one of them goes for him first and CMD.k as hard on him; a ring of old bone at his feet as you pick him),
  // 死者の列 (each foe killed while they stand rises where he fell as one more, for the time the rest have left)
  const TAUNT = { r: 14 }, CMD = { t: 3, k: 1.3 };
  let LG = null;   // { until, area, dmg, boom, m, list: [allies], n, focus, focusT }
  X.legion = function (m, dur, dmg, boom) {
    env();
    const L = { until: now() + dur, area: G.game.area, dmg, boom, m, list: [], n: 0, focus: null, focusT: -99 };
    L.focusOf = () => (L.focus && L.focus.alive && now() - L.focusT < CMD.t ? L.focus : null);
    L.opt = () => ({ bow: !!m.x_bow && L.n++ % 2 === 1, shield: !!m.x_shield, poison: !!m.x_poison, focus: m.x_cmd ? L.focusOf : null, focusK: m.x_cmd ? CMD.k : 0 });
    L.add = (a) => { if (a) L.list.push(a); };
    LG = L;
    return L;
  };
  const legionOn = () => !!(LG && G.game.area === LG.area && now() < LG.until);
  Cm.tauntOf = function (e) {
    if (!LG || !LG.m.x_shield || e.boss || e.ally || !legionOn()) return null;
    let best = null, bd = TAUNT.r;
    for (const a of LG.list) {
      if (!a.shield || !(a.t > 0) || a.dead) continue;
      const d = a.ent.pos.distanceTo(e.pos); if (d < bd) { bd = d; best = a; }
    }
    if (!best) return null;
    const t = best._tgt || (best._tgt = { pos: best.ent.pos, eye: V(), vel: V(), invisible: false, isPlayer: false, ally: { hurt: () => chip(best) } });
    t.eye.set(best.ent.pos.x, best.ent.pos.y + 1.3, best.ent.pos.z);
    return t;
  };
  function chip(a) {
    const at = a.ent.pos.clone().add(V(0, 1.15, 0));
    G.fx.sparks(at, null, 6, 0xe8dcc0, 3);
    if (G.sfx.impact && (!a._chipT || now() - a._chipT > 0.25)) { a._chipT = now(); G.sfx.impact(at, 'metal'); }
  }
  function aim(e) {
    if (LG.focus === e) { LG.focusT = now(); return; }
    LG.focus = e; LG.focusT = now();
    G.fx.ring(V(e.pos.x, e.pos.y + 0.06, e.pos.z), Math.max(0.7, (e.radius || 0.5) * 1.8), 0xd8ccb0, 0.45);
  }
  function rise(e) {
    const left = LG.until - now(), fl = G.world.floorBelow(e.pos.x, e.pos.y + 1.5, e.pos.z);
    if (!(left > 0.3) || fl < -50) return;
    const L = LG;
    const a = A.withSk('ult_legion', () => A.summonSkeleton(V(e.pos.x, fl, e.pos.z), left, L.dmg, L.boom, L.opt()))();
    L.add(a);
  }

  // ---------------------------------------------------------------- 巨人化
  // 巨人の一歩 (its speed in its own temp; a foe you walk into or that walks into you, a guardian not, thrown off STEP.knock - each one
  // once in STEP.gap s), 投げ飛ばし (a melee blow on a foe, a guardian not: thrown THROW.knock away and THROW.up up; for THROW.t s each other
  // foe it is thrown into takes THROW.k of that blow, once), 巨人の腕 (the melee reach REACH.k as far: melee.js W.meleeReach, its sweep
  // drawn out as far), 踏み潰し (coming down CRUSH.min m or more below where you left the ground: a shock of CRUSH.dmg for every m come down,
  // CRUSH.r m round where you land), 地走り (a heavy blow sends a shock along the ground ahead, RIFT.len m, RIFT.w m to either side, at RIFT.v
  // m/s - a crack opening as it runs, a foe hit as it reaches him - as hard as the blow; not through a wall, not off a drop)
  const STEP = { knock: 12, gap: 0.6 }, THROW = { knock: 40, up: 7, t: 1.0, k: 0.5 }, REACH = { k: 1.5 }, CRUSH = { min: 1, dmg: 40, r: 5 }, RIFT = { len: 12, w: 1.5, v: 24 };
  let TT = null;   // { m, sc, area, from, air }
  X.titan = function (m, sc) {
    env();
    const area = G.game.area, T = TT = { m, sc, area, from: P.pos.y, air: !P.grounded };
    if (m.x_step || m.x_crush) A.flow(() => {
      if (TT !== T || G.game.area !== area || !on('ult_titan') || P.dead) return false;
      if (m.x_step) bump();
      if (m.x_crush) landing(T);
      return true;
    });
  };
  function bump() {
    const t = now();
    for (const e of G.enemies.inRadius(P.pos, 3)) {
      if (!e.alive || e.ally || C.unmoved(e) || (e._tStep || 0) > t) continue;
      const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, l = Math.hypot(dx, dz);
      if (l > 0.5 + (e.radius || 0.5) + 0.2 || Math.abs(e.pos.y - P.pos.y) > 1.6) continue;
      e._tStep = t + STEP.gap;
      const f = P.forward(), dir = l > 1e-3 ? V(dx / l, 0, dz / l) : V(f.x, 0, f.z).normalize();
      e.knockback(dir, STEP.knock);
      G.fx.dust(e.pos.clone().add(V(0, 0.2, 0)), UP, 0x8a7a60, 8);
      if (G.sfx.breach) G.sfx.breach('hit', e.centerPos());
      P.addShake(0.14);
    }
  }
  function landing(T) {
    if (!P.grounded) { T.air = true; return; }
    if (T.air) { T.air = false; const drop = T.from - P.pos.y; if (drop >= CRUSH.min) crush(drop, T); }
    T.from = P.pos.y;
  }
  function crush(drop, T) {
    const c = P.pos.clone(), r = CRUSH.r * (1 + T.m.area), d = T.sc(CRUSH.dmg) * drop, f = P.forward(); f.y = 0; f.normalize();
    VX.nova(c, r, 0.3, { style: 'shock', dome: false }); VX.quake(c, r, f);
    G.fx.debris(c.clone().add(V(0, 0.3, 0)), G.world.mats.rock, 10, 0.3, 7); G.fx.dust(c.clone().add(V(0, 0.1, 0)), UP, 0x8a7a60, 22);
    G.sfx.explosion(c, 0.8); P.addShake(0.6);
    A.radial(c, r, 0.3, (e) => {
      const to = e.pos.clone().sub(c).setY(0); if (to.lengthSq() < 1e-4) to.copy(f); to.normalize(); to.y = 0.5;
      C.damageEnemy(e, d, { src: 'skill', ult: true, knock: 12, dir: to.normalize(), sk: 'ult_titan' });
    }, (e) => !e.ally);
  }
  function throwFoe(e, amount) {
    const f = P.forward(), dir = e.pos.clone().sub(P.pos).setY(0); if (dir.lengthSq() < 1e-4) dir.set(f.x, 0, f.z); dir.normalize();
    e.knockback(dir, THROW.knock);
    if (!e.flyer) { C.toss(e, Math.max(e.vel.y || 0, THROW.up)); e.grounded = false; }
    e.kbT = Math.max(e.kbT || 0, THROW.t);
    const hit = new Set([e]), area = G.game.area; let t = 0;
    A.flow((dt) => {
      t += dt; if (t > THROW.t || !e.alive || G.game.area !== area) return false;
      if (Math.random() < dt * 30) G.fx.dust(e.pos.clone().add(V(0, 0.3, 0)), UP, 0x8a7a60, 2);
      for (const o of G.enemies.inRadius(e.pos, 3)) {
        if (hit.has(o) || !o.alive || o.ally) continue;
        if (Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) > (o.radius || 0.5) + (e.radius || 0.5) + 0.3 || Math.abs(o.pos.y - e.pos.y) > 1.8) continue;
        hit.add(o);
        C.damageEnemy(o, amount * THROW.k, { src: 'melee', proc: true, noMarker: true, noWear: true, knock: 8, dir: dir.clone().setY(0.4).normalize(), pos: o.centerPos() });
        G.fx.dust(o.centerPos(), UP, 0x8a7a60, 12);
        if (G.sfx.breach) G.sfx.breach('hit', o.centerPos());
        P.addShake(0.12);
      }
      return true;
    }, 'ult_titan');
  }
  W.meleeReach = function (range, heavy, o, f, arc) {
    if (!on('ult_titan') || !skm('ult_titan').x_reach) return range;
    const r = range * REACH.k, full = Math.min(2.6, 2 * Math.acos(U.clamp(arc === undefined ? 0.3 : arc, -1, 1)));
    // the sweep, as far as it now reaches: a pale arc about the chest
    VX.slash(o.clone().add(V(0, -0.35, 0)), V(f.x, 0, f.z).normalize(), r, full, 0xe8dcc0, { tilt: heavy ? 0.5 : -0.25, dur: 0.2, r0: range * 0.55 });
    return r;
  };
  W.onHeavy = function (o, f, dmg) {
    if (!on('ult_titan') || !skm('ult_titan').x_rift) return;
    rift(f, dmg);
  };
  function rift(f0, dmg) {
    env();
    const f = V(f0.x, 0, f0.z); if (f.lengthSq() < 1e-4) return; f.normalize();
    const a = P.pos.clone(), area = G.game.area, hit = new Set();
    let y = a.y, d = 0, next = 0.8, lim = RIFT.len;
    { const wh = G.world.raycast(V(a.x, a.y + 0.5, a.z), f, RIFT.len); if (wh) lim = Math.max(0, wh.t - 0.3); }
    P.addShake(0.35);
    A.flow((dt) => {
      if (G.game.area !== area) return false;
      const d1 = Math.min(lim, d + RIFT.v * dt);
      // the crack opens along the floor as the front goes; a drop or a step up stops it there
      while (next <= d1) {
        const x = a.x + f.x * next, z = a.z + f.z * next, fl = G.world.floorBelow(x, y + 1.2, z);
        if (fl < -50 || Math.abs(fl - y) > 1.2) { lim = Math.max(0, next - 0.5); break; }
        y = fl;
        const pt = V(x, fl, z);
        G.fx.decal(V(x, fl + 0.02, z), UP, 'crack', 1.3);
        G.fx.debris(pt.clone().add(V(0, 0.2, 0)), G.world.mats.rock, 3, 0.18, 5);
        G.fx.dust(pt.clone().add(V(0, 0.1, 0)), UP, 0x8a7a60, 5);
        next += 1;
      }
      d = Math.min(d1, lim);
      const mid = V(a.x + f.x * d / 2, y, a.z + f.z * d / 2);
      for (const e of G.enemies.inRadius(mid, d / 2 + RIFT.w + 1.5)) {
        if (hit.has(e) || !e.alive || e.ally) continue;
        const rx = e.pos.x - a.x, rz = e.pos.z - a.z, along = rx * f.x + rz * f.z, side = Math.abs(rx * f.z - rz * f.x);
        if (along < 0 || along > d + (e.radius || 0.5) || side > RIFT.w + (e.radius || 0.5) || Math.abs(e.pos.y - y) > 2.5) continue;
        hit.add(e);
        C.damageEnemy(e, dmg, { src: 'melee', proc: true, noWear: true, pos: e.centerPos(), dir: f.clone().setY(0.6).normalize(), knock: 6 });
        G.fx.debris(e.pos.clone().add(V(0, 0.3, 0)), G.world.mats.rock, 4, 0.2, 6);
      }
      if (d >= lim - 1e-6) { if (d > 1) G.sfx.explosion(V(a.x + f.x * d, y, a.z + f.z * d), 0.4); return false; }
      return true;
    }, 'ult_titan');
    G.sfx.rumble && G.sfx.rumble(0.6, 0.6);
  }

  // ---------------------------------------------------------------- 断罪
  // 即決: castUlt (and its motion: castanim_ults.js). 罪の重さ (what each marked foe takes from you while marked - the hit hook - SIN.k of
  // it put on after the blade, as it is), 見せしめ (a ring of red from each one it fells: every foe within FEAR.r stunned FEAR.t s as it
  // reaches him, a guardian not), 二度目の裁き (the sigils again under the ones left, and AGAIN.t s on the same blade on them, the lever
  // yanked again: castanim_ults.js u_execution_again)
  const SIN = { k: 0.3 }, FEAR = { r: 5, t: 2 }, AGAIN = { t: 3 };
  const WATCH = new Set();   // { set: the foes marked, acc: Map(foe -> damage) }
  X.watch = (list) => { const w = { set: new Set(list), acc: new Map() }; WATCH.add(w); return w; };
  X.unwatch = (w) => { WATCH.delete(w); };
  X.sin = function (e, w) {
    const d = w.acc.get(e); if (!(d > 0) || !e.alive) return;
    const at = e.centerPos();
    const r = C.damageEnemy(e, d * SIN.k, { src: 'dot', fixed: true, silent: true, noBuffs: true, ult: true, c5: true });
    if (r > 0) { G.fx.dmgNum(at.clone().add(V(0, 0.5, 0)), r, 'crit'); G.fx.sparks(at, null, 12, 0xff3a50, 5); }
  };
  X.fear = function (fell) {
    for (const e of fell) {
      const c = e.pos.clone();
      VX.nova(c, FEAR.r, 0.3, { style: 'blood', dome: false });
      A.radial(c, FEAR.r, 0.3, (o) => C.stun(o, FEAR.t), (o) => o !== e && !o.ally && !C.ccBoss(o));
    }
  };
  X.again = function (list, strike) {
    const area = G.game.area, left = list.filter((e) => e.alive);
    if (!left.length) return;
    for (const e of left) VX.area(e.pos.clone(), 1.3, 'blood', AGAIN.t + 0.1, { follow: e, col: [0xff2040, 0xff6070] });
    const CA = G.CastAnim, inf = CA && CA.info ? CA.info('ult_execution_again') : null, h = inf ? inf.hit || 0 : 0;
    A.task(() => { if (G.game.area === area && CA && CA.play) CA.play('ult_execution_again'); }, Math.max(0, AGAIN.t - h));
    A.task(() => { if (G.game.area === area) strike(false); }, AGAIN.t);
  };

  // ---------------------------------------------------------------- the hooks
  // a hit: 砕ける時 (made a crit before it lands), then 溜まる傷 / 罪の重さ (what it dealt, kept), 将の号令 (the foe you are on), 投げ飛ばし.
  // Only your own (not a foe's on a foe, not a friend's in co-op, not these upgrades' own second blows)
  const de0 = Cm.damageEnemy;
  Cm.damageEnemy = function (e, amount, info) {
    env();
    const mine = !!(info && !info.enemy && info.remote === undefined && !info.c5), src = info && info.src;
    if (mine && src === 'melee' && !info.forceCrit && e && e.alive && X.stopped() && skm('ult_timestop').x_shatter) { info.forceCrit = true; info.cloakMul = info.cloakMul || 1; }
    const was = !!(e && e.alive && !e.ally);
    const r = de0.apply(this, arguments);
    if (!mine || !was) return r;
    try {
      if (r > 0) {
        if (TS && TS.m.x_echo && X.stopped()) TS.acc.set(e, (TS.acc.get(e) || 0) + r);
        for (const w of WATCH) if (w.set.has(e)) w.acc.set(e, (w.acc.get(e) || 0) + r);
      }
      if ((src === 'bullet' || src === 'melee') && !info.proc && LG && LG.m.x_cmd && legionOn()) aim(e);
      if (src === 'melee' && !info.proc && e.alive && !C.unmoved(e) && on('ult_titan') && skm('ult_titan').x_throw) throwFoe(e, amount);
    } catch (er) { console.error(er); }
    return r;
  };
  // a foe killed (by you, your summons, your blasts - not a friend's in co-op): 尽きぬ弾雨, 死者の列
  const kill0 = Cm.killEnemy;
  Cm.killEnemy = function (e, info) {
    const was = !!(e && e.alive && !e.ally);
    const r = kill0.apply(this, arguments);
    if (was && !e.alive && !(info && (info.remote !== undefined || info.src === 'clear'))) {
      try {
        env();
        if (on('ult_armory') && skm('ult_armory').x_storm) stormKill(e);
        if (legionOn() && LG.m.x_rise) rise(e);
      } catch (er) { console.error(er); }
    }
    return r;
  };
  // an area left: nothing of them goes on
  const cua = A.clearUltAuras;
  A.clearUltAuras = function () { TS = null; LG = null; TT = null; WATCH.clear(); boomN = 0; return cua.apply(A, arguments); };
})();

// ================================================================ 支援砲撃・突破・標的指定
// The first ultimates of 兵士 (支援砲撃), 突撃兵 (突破) and 狙撃手 (標的指定) since 2026-11-29 (classes.js). castUlt hands them here
// (A.ult3); true when the ultimate has gone off (its motion, its cooldown and the rest: castUlt), false when nothing has yet.
// Their arms: castanim_ults.js; their pictures: vfx.js (the block at its end); their sounds: audio.js (the block at its end).
(function () {
  const A = G.abilities, U = G.U, V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), UP = new THREE.Vector3(0, 1, 0);
  let P, C;
  const env = () => { P = G.player; C = G.combat; };
  const CA = G.CastAnim;
  const play = (id, opts) => !!(CA && CA.play && CA.play(id, opts));
  const caIs = (id) => { const c = CA && CA.current ? CA.current() : null; return !!(c && c.id === id); };

  A.ult3 = function (sk, o) {
    env();
    if (sk.id === 'ult_barrage') { flareKey(sk); return false; }
    if (sk.id === 'ult_breach') { breach(sk, o); return true; }
    if (sk.id === 'ult_mark') return mark(sk, o);
    return false;
  };

  // ---------------------------------------------------------------- 支援砲撃
  // The ultimate's key takes a flare in the right hand (the gun lowered): its cap pulled off with the left and it is lit. Fire throws it
  // as a grenade is thrown (GrenHold.launch: the same flight), the sights' button rolls it underhand; held, its flight is drawn with the
  // ring of ground the guns will cover. The key again, another weapon, a reload, an item, a grenade, the pile driver, death: it is put
  // away and the cooldown is not spent - that is spent as the flare leaves the hand (A.ultDone). Where it comes to rest it burns with a
  // red smoke blown off on the wind, the ground the guns will cover ringed round it (vfx.js flareSmoke) for as long as it burns; 2 s
  // after it lands the shells start to come down within r of it, 2 a second for dur s (more in a wider ring, as many to the m2: r over
  // its own r, squared), each one heard fired far off, then whistling in over 1 s with its shadow on the ground, then bursting (br m,
  // G.GRENADE_SELF (5%) of it to you and your team: selfHit, as a grenade's). 7 in 10 are laid by a foe in the ring, where he will be
  // as it lands (AIM: his pace watched while the guns fire, watchFoes), the rest anywhere in it; a foe in a blast is slowed a moment
  // (shellSlow: -40% for AIM.slow s, combat.js; not a guardian), and so are you and a friend caught in one (selfSlow: C.selfSlow, as the
  // 5% of it is dealt). Under a roof it comes through the roof
  const FT = { take: 0.8, lit: 0.42 };
  const MINE = new Set(['ult_barrage', 'ult_barrage_hold', 'ult_barrage_wind', 'ult_barrage_windU', 'ult_barrage_throw', 'ult_barrage_throwU', 'ult_barrage_away']);
  let FL = null;   // { sk, ph: 'take' | 'idle' | 'wind' | 'throw', t, under, btn, rel, queued, weapon, melee, area, lit, hiss, hush, thrown, throwId }
  A.flareHeld = () => !!FL;
  A.flareAway = () => flareEnd(false);
  A.flareEase = () => { if (FL && FL.ph === 'wind') { FL.ph = 'idle'; FL.t = 0; FL.queued = -1; hideGuide(); } }; // (GH.ease's)
  const prop = () => (CA && CA.flareProp ? CA.flareProp() : null);
  // (while it is in the hand no other motion takes the arms - a skill goes off without one, as with a grenade in the hand - and the
  // buttons that throw it do not cut its motion short as they would a skill's: the sights' button, a fire press with a hand weapon)
  if (CA) {
    const play0 = CA.play;
    CA.play = function (id, opts) {
      if (FL && !MINE.has(id) && !(opts && opts.freeze !== undefined)) return false;
      if (id !== 'ult_barrage' && CA.flareCapOff) CA.flareCapOff();
      return play0.call(CA, id, opts);
    };
    const up0 = CA.update;
    CA.update = function (dt) {
      if (!FL) return up0.call(CA, dt);
      const I = G.input, m2 = I.mouse[2], p0 = I.mpressed[0];
      I.mouse[2] = false; I.mpressed[0] = false;
      try { return up0.call(CA, dt); } finally { I.mouse[2] = m2; I.mpressed[0] = p0; }
    };
  }
  function flareKey(sk) {
    if (FL) { if (FL.ph !== 'throw') flareEnd(false, true); return; }
    if (P.handsBlocked && P.handsBlocked()) { G.sfx.ui('deny'); G.ui.abilityDeny(sk); return; }
    P.handsHooks = P.handsHooks || {};
    if (!P.handsHooks.flare) P.handsHooks.flare = { active: () => !!FL && FL.ph !== 'throw', stop: () => flareEnd(false), word: '🎆 発煙筒をしまった' };
    P.beginHands('flare');   // (what else had the hands is put down: player.js stopActions)
    FL = { sk, ph: 'take', t: 0, weapon: P.weapon, melee: !!P.meleeMode, area: G.game.area, lit: false, hiss: null, queued: -1 };
    const pr = prop(); if (pr) pr.userData.light(false);
    G.weapons.anim.throwT = 0.6;
    play('ult_barrage');
    hint(true);
  }
  function light() {
    if (!FL || FL.lit) return;
    FL.lit = true;
    const pr = prop(); if (pr) pr.userData.light(true);
    if (G.sfx.flareIgnite) G.sfx.flareIgnite();
    hiss(FL, true);
  }
  // the hiss of it in the hand. hush: silent while the game stands still (a pause, the bag, a result screen), heard again as it goes on
  function hiss(f, on) {
    if (f.hiss) { try { f.hiss.stop(); } catch (e) { /* gone */ } }
    f.hiss = on && G.sfx.flareHiss ? G.sfx.flareHiss(null, 90) : null; f.hush = false;
  }
  G.on('lockchange', (on) => { if (!on && FL && FL.hiss) { hiss(FL, false); FL.hush = true; } });
  // put away (ok: thrown and its motion done). soft: by its own key, the hand lowered with it rather than dropped from the view
  function flareEnd(ok, soft) {
    const f = FL; if (!f) return;
    FL = null;
    hideGuide(); hint(false);
    hiss(f, false);
    const W = G.weapons; if (W && W.anim) W.anim.throwT = 0;
    if (CA && CA.flareCapOff) CA.flareCapOff();
    if (ok) return;
    const c = CA && CA.current ? CA.current() : null;
    if (c && MINE.has(c.id)) { if (!(soft && play('ult_barrage_away'))) CA.cut('switch'); }
    if (soft) G.sfx.mech('click', 0, 0.6);
  }
  function flareTick(dt) {
    if (!FL) return;
    env();
    const W = G.weapons, I = G.input, GM = G.game;
    if (P.dead || GM.area !== FL.area || GM.state === 'dead' || !P.skills.includes(FL.sk)) { flareEnd(false); return; }
    if (FL.hush) hiss(FL, true);
    if (FL.ph !== 'throw' && (P.weapon !== FL.weapon || !!P.meleeMode !== FL.melee || W.switchT > 0 || P.pileState || G.ItemAnim.busy() || G.GrenHold.active() || P.duelLock || P.liftLock)) { flareEnd(false); return; }
    W.anim.throwT = 0.6;   // (the gun neither fires nor swings while it is in the hand: weapons.js, melee.js)
    FL.t += dt;
    if (FL.ph === 'take') {
      if (FL.t >= FT.lit) light();
      if (FL.queued < 0 && (I.mpressed[0] || I.mpressed[2])) FL.queued = I.mpressed[0] ? 0 : 2;
      if (FL.t >= FT.take - 0.03) { FL.ph = 'idle'; FL.t = 0; play('ult_barrage_hold'); }
    } else if (FL.ph === 'idle') {
      if (!caIs('ult_barrage_hold')) play('ult_barrage_hold');
      const b = FL.queued >= 0 ? FL.queued : I.mpressed[0] ? 0 : I.mpressed[2] ? 2 : -1;
      if (b >= 0 && !P.mantle) {
        FL.ph = 'wind'; FL.t = 0; FL.under = b === 2; FL.btn = b; FL.rel = !I.mouse[b]; FL.queued = -1;
        play(FL.under ? 'ult_barrage_windU' : 'ult_barrage_wind');
        G.sfx.whoosh(0.25, 0.15);
      }
    } else if (FL.ph === 'wind') {
      if (!caIs(FL.under ? 'ult_barrage_windU' : 'ult_barrage_wind')) play(FL.under ? 'ult_barrage_windU' : 'ult_barrage_wind');
      if (!I.mouse[FL.btn]) FL.rel = true;
      // (the flight drawn only for a deliberate hold, not a quick click)
      if (FL.t > 0.12 && !FL.rel) drawGuide(dt, FL.under, A.scaleP(FL.sk).r); else hideGuide();
      if (FL.rel && FL.t >= 0.14 && !P.mantle) throwIt();
    } else if (FL.ph === 'throw') {
      // (its motion cut short or never begun - a third-person view: it goes from the hand at once)
      if (!FL.thrown && !caIs(FL.throwId)) FL.fire();
      if (FL && FL.thrown && !caIs(FL.throwId)) { flareEnd(true); return; }
    }
    if (FL && FL.lit && !FL.thrown) burnInHand(dt);
  }
  function throwIt() {
    const f = FL, sk = f.sk;
    f.ph = 'throw'; f.t = 0; f.thrown = false; hideGuide(); hint(false);
    f.throwId = f.under ? 'ult_barrage_throwU' : 'ult_barrage_throw';
    f.fire = () => {
      if (FL !== f || f.thrown) return;
      f.thrown = true;
      hiss(f, false);
      A.withSk(sk.id, () => launch(sk, f.under))();
    };
    if (!play(f.throwId, { fire: f.fire })) f.fire();
  }
  function launch(sk, under) {
    env();
    const { o, vel } = G.GrenHold.launch(under);
    const p = A.scaleP(sk), pw = A.ultPower(sk), from = P.pos.clone();
    let done = false;
    const settle = (pj) => { if (done) return; done = true; landed(pj.pos.clone(), p, pw, sk.def.p.r); };
    const pj = C.spawnProjectile({ kind: 'flare', pos: o, vel, grav: 18, bounce: true, fuse: 6, life: 8, explode: 0.01, dmg: 0, radius: 0.06, owner: 'player', info: { src: 'skill', ult: true }, onDetonate: settle, onEnd: settle });
    // (come to rest: down where it lies)
    A.flow(() => { if (done || C.projectiles.indexOf(pj) < 0) return false; if (pj.rest) pj.fuse = 0; return true; });
    G.sfx.whoosh(0.3, 0.3);
    A.ultDone(sk);
  }
  // where a thing above p is (a ceiling, a roof, an arch), or null under the sky. (The invisible columns over the roofs that nobody may
  // stand on are not in a ray's way: world.js raycast)
  function ceilAbove(p, maxH) { const wh = G.world.raycast(V(p.x, p.y + 0.3, p.z), UP, maxH || 40); return wh ? wh.point.y : null; }
  // the shells laid by a foe: k of them, within ±jit m of where he will be as it lands (lead s on, at most maxLead m off where he is);
  // a foe in a blast slowed (shellSlow) for slow s
  const AIM = { k: 0.7, jit: 1, lead: 1, maxLead: 4, slow: 1 };
  // the foes round the ring, watched while the guns fire: how fast each goes and which way (smoothed; one lost sight of a moment, or
  // gone in a jump - a blink, a burrow - starts again from where it is)
  function watchFoes(c, r, until, area) {
    const vel = new Map();
    A.flow((dt) => {
      if (G.game.time > until || G.game.area !== area) return false;
      if (!(dt > 0)) return true;
      const now = G.game.time;
      for (const e of G.enemies.inRadius(c, r + 8)) {
        if (!e.alive || e.ally) continue;
        const o = vel.get(e);
        if (!o || now - o.t > 0.2) { vel.set(e, { x: e.pos.x, z: e.pos.z, vx: 0, vz: 0, t: now }); continue; }
        let vx = (e.pos.x - o.x) / dt, vz = (e.pos.z - o.z) / dt;
        if (vx * vx + vz * vz > 144) vx = vz = 0;
        const k = Math.min(1, dt * 6);
        o.vx += (vx - o.vx) * k; o.vz += (vz - o.vz) * k; o.x = e.pos.x; o.z = e.pos.z; o.t = now;
      }
      return true;
    });
    return vel;
  }
  // a point on the floor within r of c for a shell: by a foe there (AIM.k), else anywhere in the ring; not in a wall, not over a drop
  function shellPoint(c, r, vel) {
    const foes = G.enemies.inRadius(c, r).filter((e) => e.alive && !e.ally);
    for (let k = 0; k < 6; k++) {
      let x, z;
      if (foes.length && Math.random() < AIM.k) {
        const e = foes[Math.floor(Math.random() * foes.length)], v = vel && vel.get(e);
        let lx = v ? v.vx * AIM.lead : 0, lz = v ? v.vz * AIM.lead : 0;
        const ll = Math.hypot(lx, lz); if (ll > AIM.maxLead) { lx *= AIM.maxLead / ll; lz *= AIM.maxLead / ll; }
        x = e.pos.x + lx + U.rand(-AIM.jit, AIM.jit); z = e.pos.z + lz + U.rand(-AIM.jit, AIM.jit);
      }
      else { const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r; x = c.x + Math.cos(a) * d; z = c.z + Math.sin(a) * d; }
      const dx = x - c.x, dz = z - c.z, dl = Math.hypot(dx, dz); if (dl > r) { x = c.x + dx / dl * r; z = c.z + dz / dl * r; }
      const fl = G.world.floorBelow(x, c.y + 2.5, z);
      if (fl < -50 || Math.abs(fl - c.y) > 6) continue;
      if (G.world.query(x - 0.05, fl + 0.25, z - 0.05, x + 0.05, fl + 1.4, z + 0.05).some((q) => q.alive !== false && !q.ghost && !q.enemyOnly)) continue;
      return V(x, fl, z);
    }
    return c.clone();
  }
  // its upgrades (skillaug.js UQ2): 即応射撃 (the shells from 1 s after it lands, not 2), 大型榴弾 (a shell's blast half as wide again),
  // 制圧 (a foe in a blast slowed PIN.k for PIN.t s), 焼夷砲弾 (a fire of FIRE.t s left where each lands), 移動弾幕 (the ring goes
  // after the nearest foe, CREEP.v m a second from when the shells start - not into a wall or over a drop: vfx.js VX.chase), 止めの一発 (after
  // the last one a shell over the whole ring, FINAL.k shells' damage), 無線手 (each foe they kill: the cooldown -2 s, the kill hook below)
  const PIN = { k: 0.6, t: 2 }, FIRE = { t: 3, dps: 25 }, CREEP = { v: 3 }, FINAL = { k: 3, lead: 1.2 };
  function landed(pos, p, pw, r0) {
    env();
    const m = A.skm('ult_barrage');
    // (its floor within the round's size of it: it may lie in a crack on the edge of a stone, combat.js crackLand)
    const c = pos.clone(), fl = G.world.floorBelow(c.x, c.y + 0.4, c.z, 0.2);
    // (thrown over an edge into the void: nothing to call the guns down on - it is lost, as a grenade thrown there is)
    if (fl < -50 || c.y < G.world.killY + 1) { G.ui.toastSmall('🎆 発煙筒は奈落へ落ちた'); return; }
    c.y = fl;
    const start = m.x_quick ? 1 : 2, fin = m.x_final ? start + p.dur + 0.6 : 0;
    // 移動弾幕: where the middle of the ring is now (live: the picture of it here follows this very spot, one on another screen goes by the same rule)
    let creep = null; const now = c.clone();
    if (m.x_creep) { creep = { v: CREEP.v, t0: start }; Object.defineProperty(creep, 'live', { value: now, enumerable: false }); }
    const mid = () => (creep ? now.clone() : c);
    const ceil = ceilAbove(c, 40), room = ceil === null ? 40 : ceil - c.y, burn = fin ? fin + 0.4 : start + p.dur + 0.6;
    G.vfx.flareSmoke(c, burn, Math.random() * Math.PI * 2, room, p.r, creep);
    if (G.sfx.flareHiss) G.sfx.flareHiss(c.clone(), burn);
    const er = 1 + (P.stats.explosionRadius || 0), br = p.br * (1 + 0.5 * m.x_frag), brV = br * er, dens = Math.pow(p.r / (r0 || p.r), 2), n = Math.max(3, Math.round(p.dur * 2 * dens)), dmg = p.dmg * pw;
    const slowT = m.x_pin ? PIN.t : AIM.slow, slowK = m.x_pin ? PIN.k : 0.4;
    const area = G.game.area, vel = watchFoes(c, p.r + (creep ? CREEP.v * burn : 0), G.game.time + burn, area);
    if (creep) { let t = 0; A.flow((dt) => { if (G.game.area !== area || t > burn) return false; t += dt; if (t > start) G.vfx.chase(now, p.r, CREEP.v, dt, c.y); return true; }); }
    // a blast: its damage, its earth thrown up, the foes in it slowed, its fire left
    // (none in the next area: what is still in the air stays behind with this one)
    const w0 = G.world, task = (fn, sec) => A.task(() => { if (G.world === w0) fn(); }, sec);
    const blast = (pt, r, rV, d, o) => {
      const at = pt.clone().add(V(0, 0.4, 0));
      C.explode(at, r, d, { src: 'skill', ult: true, selfHit: true, selfSlow: AIM.slow, color: 0xff8a40, knock: o.knock });
      G.vfx.shellBlast(pt, rV);
      if (G.game.area !== area) return;
      for (const e of G.enemies.inRadius(at, rV + 0.6)) if (e.alive && !e.ally && !C.ccBoss(e) && !(G.Shrine && G.Shrine.cut(at, e.pos))) C.slowFor(e, slowT, slowK);
      if (m.x_fire) C.zone(pt, rV * 0.5, FIRE.t, 'fire', FIRE.dps * pw);
    };
    for (let i = 0; i < n; i++) {
      const ti = start + (i + Math.random() * 0.7) * p.dur / n;
      // fired far off (under a roof the dust it shakes down), then coming in for 1 s, then the blast
      task(() => { if (G.sfx.artyBoom) G.sfx.artyBoom(c.clone()); if (ceil !== null) G.vfx.ceilSand(V(c.x + U.rand(-3, 3), ceil, c.z + U.rand(-3, 3)), 2.5, 1.2); }, Math.max(0.05, ti - 1.8));
      task(() => {
        const pt = shellPoint(mid(), p.r, vel), cy = ceilAbove(pt, 60);
        G.vfx.shellIn(pt, brV, 1.0, cy);
        if (G.sfx.shellWhistle) G.sfx.shellWhistle(pt.clone(), 1.0);
        if (cy !== null && cy > pt.y + 1) A.task(() => G.sfx.breakObj && G.sfx.breakObj(V(pt.x, cy, pt.z), 'stone'), 0.72);
        task(() => blast(pt, br, brV, dmg, { knock: 9 }), 1.0);
      }, ti - 1.0);
    }
    // 止めの一発: heard fired, then its shadow over the whole ring for FINAL.lead s, then the ground heaved across all of it
    if (fin) {
      task(() => { if (G.sfx.artyBoom) G.sfx.artyBoom(c.clone()); }, Math.max(0.05, fin - FINAL.lead - 0.8));
      task(() => {
        const pt = mid().clone(), cy = ceilAbove(pt, 60);
        G.vfx.shellIn(pt, p.r * er, FINAL.lead, cy);
        if (G.sfx.shellWhistle) G.sfx.shellWhistle(pt.clone(), FINAL.lead);
        task(() => {
          blast(pt, p.r, p.r * er, dmg * FINAL.k, { knock: 14 });
          G.vfx.nova(pt, p.r * er, 0.3, { style: 'shock', dome: false });
          if (G.sfx.artyBoom) G.sfx.artyBoom(pt.clone());
          if (P.pos.distanceTo(pt) < p.r * 3) P.addShake(0.45);
        }, FINAL.lead);
      }, fin - FINAL.lead);
    }
  }
  // the burning flare in the hand gives off its fire, sparks and a thin smoke into the world: from where its head is seen on the screen
  // (the arms' camera), as far out along that line of sight as it is from the eye; and its light on what is round
  const _h = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3();
  let flT = 0;
  function burnInHand(dt) {
    const pr = prop(), W = G.weapons, cam = G.camera; if (!pr || !pr.parent || !W.vmCam || !cam) return;
    pr.userData.burn(dt, 1);
    if (G.avatar && G.avatar.tpK > 0.3) return;
    pr.updateWorldMatrix(true, false);
    _h.copy(pr.userData.head); pr.localToWorld(_h);
    _d.set(0, 1, 0).transformDirection(pr.matrixWorld);
    W.vmCam.updateMatrixWorld();
    const dist = Math.max(0.25, _h.distanceTo(W.vmCam.getWorldPosition(_o)));
    _h.project(W.vmCam);
    cam.updateMatrixWorld();
    const eye = cam.getWorldPosition(new THREE.Vector3()), ray = V(_h.x, _h.y, 0.5).unproject(cam).sub(eye).normalize();
    const wp = eye.addScaledVector(ray, dist);
    _d.transformDirection(W.vmCam.matrixWorldInverse).transformDirection(cam.matrixWorld);
    G.vfx.flareFire(wp, _d, dt, { k: 0.5, smoke: 0.22, s: 0.3 });
    flT -= dt; if (flT <= 0) { flT = U.rand(0.22, 0.32); G.fx.flash(wp, 0xff4a1c, U.rand(2.5, 4), flT + 0.05, 7); }
  }
  // ---- what is shown while it is in the hand: the buttons (grenhold.js GH.keys), and its flight
  function hint(on) {
    const M = document.documentElement.classList.contains('m');
    G.GrenHold.keys(on ? { icon: '🎆', name: '支援砲撃', keys: [[M ? '射撃' : '左クリック', '投げる'], [M ? '構え' : '右クリック', '下投げ'], ['長押し', '軌道表示'], [M ? 'ULT' : G.input.skillKey(0), 'しまう']] } : null);
  }
  const NDOT = 44;
  let guide = null;
  function ensureGuide() {
    if (!guide) {
      const add = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }, o));
      const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), add(0xffa070, { opacity: 0.85 }), NDOT); dots.frustumCulled = false; dots.renderOrder = 5;
      const mark = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), add(0xff9a58, { opacity: 0.95 })); mark.renderOrder = 6;
      const rg = new THREE.RingGeometry(0.975, 1, 72); rg.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(rg, add(0xc85a2a, { opacity: 0.55, side: THREE.DoubleSide })); ring.renderOrder = 5;
      guide = { dots, mark, ring, k: 0 };
    }
    for (const o of [guide.dots, guide.mark, guide.ring]) if (o.parent !== G.scene) G.scene.add(o);
    return guide;
  }
  function hideGuide() { if (guide) { guide.dots.visible = guide.mark.visible = guide.ring.visible = false; guide.k = 0; } }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
  function drawGuide(dt, under, r) {
    const g = ensureGuide();
    g.k = Math.min(1, g.k + dt * 6);
    const { o, vel } = G.GrenHold.launch(under);
    const pos = o.clone(), v = vel.clone(), stepT = 1 / 40, dir = V(), pts = []; let hit = null;
    for (let i = 0; i < 160 && !hit; i++) {
      v.y -= 18 * stepT;
      const L = v.length() * stepT; dir.copy(v).divideScalar(v.length());
      const wh = G.world.raycast(pos, dir, L + 0.06);
      if (wh) { pos.addScaledVector(dir, wh.t); hit = { p: pos.clone(), n: wh.normal || UP }; break; }
      const eh = G.enemies.raycast && G.enemies.raycast(pos, dir, L, 0.06);
      if (eh) { pos.addScaledVector(dir, eh.t); hit = { p: pos.clone(), n: UP }; break; }
      pos.addScaledVector(dir, L);
      if (pos.distanceToSquared(G.camera.position) > 0.2) pts.push(pos.clone());
      if (pos.y < G.world.killY - 10) break;
    }
    const n = Math.min(NDOT, pts.length), every = Math.max(1, pts.length / NDOT), t = G.game.time;
    for (let i = 0; i < NDOT; i++) {
      if (i >= n) { _m.makeScale(0, 0, 0); g.dots.setMatrixAt(i, _m); continue; }
      const p = pts[Math.min(pts.length - 1, Math.floor(i * every))];
      const near = Math.min(1, 0.12 + p.distanceTo(G.camera.position) * 0.16);
      const s = (0.042 + 0.018 * Math.max(0, Math.sin(t * 10 - i * 0.5))) * g.k * (0.6 + 0.4 * i / NDOT) * near;
      _m.compose(p, _q.identity(), _s.set(s, s, s)); g.dots.setMatrixAt(i, _m);
    }
    g.dots.count = NDOT; g.dots.instanceMatrix.needsUpdate = true; g.dots.visible = true;
    if (hit) {
      const x = hit.p.x + hit.n.x * 0.2, z = hit.p.z + hit.n.z * 0.2, fl = G.world.floorBelow(x, hit.p.y + 0.3, z), y = fl > -50 ? fl : hit.p.y;
      g.mark.position.set(x, y + 0.14, z); g.mark.scale.setScalar((0.9 + 0.2 * Math.sin(t * 9)) * (0.6 + 0.4 * g.k)); g.mark.visible = true;
      g.ring.position.set(x, y + 0.06, z); g.ring.scale.setScalar(r * (0.97 + 0.03 * Math.sin(t * 3))); g.ring.material.opacity = 0.5 * g.k; g.ring.visible = true;
    } else g.mark.visible = g.ring.visible = false;
  }

  // ---------------------------------------------------------------- 突破
  // A breath to throw the weight forward (0.2 s, held to the spot), then a charge of p.dur s at BR.spd m/s along the way you head, which
  // turns after the view at no more than BR.turn rad/s (the weight of it: a flick of the view is followed, not jumped to; the view leans
  // into the turn). Every foe met is struck with the shoulder (hit), a foe at most once every BR.every s: the small ones thrown ahead and
  // aside and stunned a moment, a big one (a brute, a golem, a guardian) only struck. A wall or a foe does not stop it (a wall is slid
  // along, as a run is); a drop is run off and the charge goes on below. It ends when its time is out, or at the ultimate's key or the
  // fire button pressed again (after BR.minT s): a hop on (BR.hop: up, and on at that speed, out of your own control), both fists swung
  // up over it and hammered down into the ground as you come down (castanim_ults.js u_breach_end: down at BR.slamAt s); where they land
  // the ground is split by a shock out to r (dmg, thrown off, stunned 1.5 s; a guardian is not stunned). (Not yet down by then - a hop off
  // an edge - the blow waits for the ground, BR.slamMax s at most.) From the press until the blow's motion is over (BR.after s after the
  // blow) nothing else can be done: no move, jump, slide, hook, shot, sight, skill, item or grenade; a fire button still held then does
  // not fire until it is let go. Nothing under
  // it ahead (the edge of the world) ends it there too. While it runs the hands are held to it: the gun neither fires nor comes up to the
  // sights, and no skill, item or grenade can be taken up (player.js handsBlocked). From the cast until a moment after the slam,
  // BR.armor less damage taken (as 不屈の城塞's: its level adds to it the same way)
  const BR = { wind: 0.2, spd: 13, turn: 3.5, every: 1, minT: 0.3, slamAt: 0.52, slamMax: 1.2, after: 0.83, hop: [5.7, 5], armor: 0.48, seg: 0.42 };
  A.breachArmor = BR.armor;
  let BRK = null;   // the charge running: { want: the key or fire pressed to end it, at: the game time it last ran, free: fire seen let go, end: the hop and the blow }
  let FIREHOLD = false;   // (the blow over with the fire button still down: the gun waits until it is let go)
  // (a charge whose flow no longer runs - the run or the area left, the flows cleared - holds nothing back)
  const brk = () => (BRK && G.game.time - BRK.at < 0.5 ? BRK : null);
  A.breaching = () => !!brk();
  (G.weapons.standIns || (G.weapons.standIns = [])).push({ id: 'breach', on: () => !!brk(), name: () => '強行突破', icon: () => G.SKILL_BY_ID.ult_breach.icon, n: () => null, slots: '<div class="wslot rb-sl"><b>左クリック</b><span class="nh-none">叩きつけ</span></div>',
    rack: () => { const b = brk(); return b && !b.end && b.left ? { n: null, t: b.left(), T: b.of() } : null; } });
  // its upgrades (skillaug.js UQ2): 轢き潰し (every foe met stunned RUN.stun s, a big one too; not a guardian), 余勢 (the blow's motion
  // over, AFTER.t s faster by AFTER.k), 火の跡 (a fire of TRAIL.t s left every TRAIL.step m of the run), 勢いのまま (the blow MOM.k
  // harder for each foe met), 突き上げ (the blow throws the foes up, LAUNCH.vy m/s, and marks them 3 s: +60% damage taken), 二段叩き (the
  // fists hauled up and hammered down once more TW.gap s after the blow, the shock TW.k as wide, the same damage), 止まらない (a foe
  // killed while it runs: the run MORE.t s longer; the kill hook below)
  const RUN = { stun: 1.5 }, AFTER = { t: 3, k: 0.25 }, TRAIL = { t: 3, step: 1.6, r: 1.6, dps: 25 }, MOM = { k: 0.15 }, LAUNCH = { vy: 9, mark: 3 }, TW = { gap: 0.3, hit: 0.3, k: 1.5, end: 0.75 }, MORE = { t: 1 };
  function breach(sk, o) {
    const { p, sc, tmp } = o, id = sk.id, area = G.game.area, m = A.skm(id);
    let runMax = p.dur;
    const f = P.forward(); f.y = 0; if (f.lengthSq() < 1e-6) f.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); f.normalize();
    const side = V(-f.z, 0, f.x);
    let hd = Math.atan2(-f.x, -f.z);   // the heading, as a yaw
    tmp('ult_breach', BR.wind + runMax + BR.slamAt + 0.4, { armor: BR.armor }, '🦏', '強行突破');
    if (P.grapple && (P.grapple.state === 'attached' || P.grapple.state === 'firing')) P.detachGrapple(false);
    if (P.sliding) P.endSlide();
    G.sfx.breach('wind', P.pos.clone());
    const B = BRK = { want: false, at: G.game.time, free: false }, hitAt = new Map(), last = P.pos.clone();
    let t = 0, ph = 0, scr = 0, trl = 0, ended = false, sndT = 0, segN = 0;
    // 止まらない: the run made longer (and its guard with it), a burst of dust thrown up from the feet
    B.more = () => {
      if (ended || !m.x_more) return;
      runMax += MORE.t * m.x_more;
      tmp('ult_breach', (ph === 0 ? BR.wind - t + runMax : runMax - t) + BR.slamAt + 0.4, { armor: BR.armor }, '🦏', '強行突破');
      G.fx.dust(P.pos.clone().add(V(0, 0.2, 0)), UP, 0xc8a070, 14); P.fovKick = Math.max(P.fovKick || 0, 10);
      G.ui.toastSmall(`🦏 止まらない：+${MORE.t * m.x_more}秒`);
    };
    B.left = () => (ph === 0 ? runMax : Math.max(0, runMax - t)); B.of = () => runMax;
    const quit = () => { ended = true; if (BRK === B) BRK = null; P.breachRoll = 0; };
    const stop = (dt) => {
      if (ended) return;
      ended = true; P.breachRoll = 0;
      B.end = true; B.want = false; B.at = G.game.time;   // (the charge over: the hop and the blow still hold everything else back)
      // the hop: up and on (the run's speed let go of); the blow as the fists come down, on the ground
      const fs = f.clone(), on = B.edge ? 0 : BR.hop[1];   // (at the edge of the world: straight up, not on over it)
      P.vel.x = fs.x * on; P.vel.z = fs.z * on;
      if (P.launchY) P.launchY(BR.hop[0], dt || 1 / 60); else P.vel.y = BR.hop[0];
      P.grounded = false; P.dragT = BR.slamMax;
      tmp('ult_breach', BR.slamMax + BR.after + 0.2 + (m.x_twice ? TW.gap + TW.hit + TW.end : 0), { armor: BR.armor }, '🦏', '強行突破');
      play('ult_breach_end');
      let st = 0, hitT = -1, t2 = -1, hit2 = false;
      const sl = { m, mul: 1 + MOM.k * m.x_mom * hitAt.size, n: hitAt.size };
      const done = () => {
        P.dragT = 0; if (BRK === B) BRK = null;
        // 余勢: free to move again, and faster a while (the dust kicked up off the feet as you go: vfx.js motes)
        if (m.x_after) { C.temp('ult_breach_after', AFTER.t, { moveSpeed: AFTER.k * m.x_after }, '👟', '余勢'); G.vfx.motes(P, 0xc8b088, AFTER.t, 18); }
      };
      A.flow((dt2) => {
        if (P.dead || G.game.area !== area) { done(); return false; }
        st += dt2; B.at = G.game.time;
        if (P.sliding) P.endSlide();
        if (P.grounded && st > 0.15) { const k = Math.max(0, 1 - dt2 * 16); P.vel.x *= k; P.vel.z *= k; }   // (landed: held there)
        P.dragT = Math.max(P.dragT || 0, 0.1);
        if (hitT < 0) {
          if (st < BR.slamAt || (!P.grounded && st < BR.slamMax)) return true;
          hitT = st; P.vel.x *= 0.3; P.vel.z *= 0.3;
          slam(p, sc, fs, sl);
        }
        // 二段叩き: the fists hauled up off the ground and hammered down once more (castanim_ults.js u_breach_twice), a wider shock
        if (m.x_twice) {
          if (t2 < 0 && st - hitT >= TW.gap) { t2 = st; if (!play('ult_breach_twice')) t2 -= TW.hit; }
          if (t2 >= 0 && !hit2 && st - t2 >= TW.hit) { hit2 = true; slam(p, sc, fs, Object.assign({}, sl, { r: p.r * TW.k, again: true })); }
          if (!hit2 || st - t2 < TW.hit + TW.end) return true;
        } else if (st - hitT < BR.after) return true;
        done(); FIREHOLD = true;
        return false;
      }, id);
    };
    A.flow((dt) => {
      if (ended) return false;
      if (P.dead || G.game.area !== area) { quit(); if (caIs('ult_breach') && CA.stop) CA.stop(); return false; }
      t += dt; B.at = G.game.time;
      if (ph === 0) {
        P.dragT = Math.max(P.dragT || 0, 0.05);
        const k = Math.max(0, 1 - dt * 14); P.vel.x *= k; P.vel.z *= k;
        B.want = false;
        if (t >= BR.wind) { ph = 1; t = 0; last.copy(P.pos); sndT = 0; }
        else return true;
      }
      if (t >= runMax || (B.want && t >= BR.minT)) { stop(dt); return false; }
      B.want = false;
      // the heading turned after the view, at most BR.turn rad/s; the view leans into the turn
      let dy = P.yaw - hd; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      hd += U.clamp(dy, -BR.turn * dt, BR.turn * dt);
      f.set(-Math.sin(hd), 0, -Math.cos(hd)); side.set(-f.z, 0, f.x);
      P.breachRoll = U.clamp(dy, -0.7, 0.7) * 0.1;
      const mv = Math.hypot(P.pos.x - last.x, P.pos.z - last.z);
      last.copy(P.pos);
      // the sound of it, laid down a piece at a time where you will be in the middle of the piece (heard from there in co-op too)
      sndT -= dt;
      if (sndT <= 0) { sndT = BR.seg; G.sfx.breach('run', P.pos.clone().addScaledVector(f, BR.spd * BR.seg * 0.5), BR.seg + 0.14, segN++); }
      // a foe in the way, at the shoulder: struck, once every BR.every s; the small ones thrown aside and stunned
      const c0 = V(P.pos.x + f.x * 0.6, P.pos.y + 0.9, P.pos.z + f.z * 0.6), now = G.game.time;
      for (const e of G.enemies.inRadius(c0, 1.6)) {
        if (!e.alive || e.ally) continue;
        if (hitAt.has(e) && now - hitAt.get(e) < BR.every) continue;
        const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, fw = dx * f.x + dz * f.z, sd = dx * side.x + dz * side.z, er = e.radius || 0.5;
        if (fw < -er || Math.abs(sd) > er + P.hw + 0.45) continue;
        if (e.pos.y > P.pos.y + P.height + 0.2 || e.pos.y + (e.height || 1.8) < P.pos.y - 0.3) continue;
        hitAt.set(e, now);
        const big = C.unmoved(e) || e.big || (e.def && e.def.plan === 'golem');
        const kd = f.clone().multiplyScalar(0.75).addScaledVector(side, (sd < 0 ? -1 : 1) * 0.6); kd.y = 0.55; kd.normalize();
        C.damageEnemy(e, sc(p.hit), { src: 'skill', ult: true, knock: big ? 0 : 18, dir: kd, pos: e.centerPos() });
        // (轢き潰し: every one met stunned longer, a big one too - the stars knocked out of it)
        if (m.x_run) { if (e.alive && !C.ccBoss(e)) { C.stun(e, RUN.stun); G.fx.sparks(e.centerPos().add(V(0, (e.height || 1.6) * 0.45, 0)), UP, 10, 0xffe6a0, 3); } }
        else if (e.alive && !big) C.stun(e, 1.2);
        G.sfx.breach('hit', e.centerPos()); G.fx.dust(e.pos.clone().add(V(0, 0.2, 0)), UP, 0x8a7a60, 8); P.addShake(big ? 0.22 : 0.14);
      }
      // nothing under it ahead (the edge of the world): it ends there. (A drop to a floor below is run off; in the air the look runs
      // further ahead, as far as the next half second takes you. A wall in the way is slid along: what lies behind it is not looked at)
      const ah = P.grounded ? 1.2 : Math.max(1.2, BR.spd * 0.5), eye = V(P.pos.x, P.pos.y + 1.0, P.pos.z);
      if (!G.world.raycast(eye, f, ah, { bars: true })) {
        const fl = G.world.floorBelow(P.pos.x + f.x * ah, P.pos.y + 0.6, P.pos.z + f.z * ah);
        if (fl < -50 || fl < G.world.killY + 1) { B.edge = true; stop(dt); return false; }
      }
      P.dragT = Math.max(P.dragT || 0, 0.1);
      P.vel.x = f.x * BR.spd; P.vel.z = f.z * BR.spd;
      P.fovKick = Math.max(P.fovKick || 0, 7);
      scr += mv; if (scr > 1.4 && P.grounded) { scr = 0; G.vfx.scrape(P.pos.clone(), f); }
      // 火の跡: a fire left burning on the ground behind
      if (m.x_trail) { trl += mv; if (trl > TRAIL.step && P.grounded) { trl = 0; C.zone(P.pos.clone(), TRAIL.r, TRAIL.t, 'fire', sc(TRAIL.dps)); } }
      // dust hanging in the air ahead, off to the sides and low: met and passed at the charge's speed, it streams by (the speed is seen
      // without the view itself being shaken)
      for (let i = 0; i < 2; i++) {
        const a = Math.random() < 0.5 ? -1 : 1, lat = a * U.rand(1.2, 3.2), ah2 = U.rand(4, 9);
        G.fx.norm.spawn(P.pos.x + f.x * ah2 + side.x * lat, P.pos.y + U.rand(0.1, 2.4), P.pos.z + f.z * ah2 + side.z * lat, 0, U.rand(-0.1, 0.1), 0, U.rand(0.35, 0.6), 0.03, 0.06, 0.62, 0.58, 0.52, 0.3, 0, 0);
      }
      return true;
    }, id);
  }
  // while it runs: the ultimate's key ends it, every other skill is held back; the fire button ends it too, and neither it nor the
  // sights' button reaches the gun or the arms' motion (it would fire, or cut the motion short: castanim.js cutBy)
  const cast0 = A.cast;
  A.cast = function (sk) {
    const b = brk();
    if (b) { if (!b.end && sk && A.isUlt(sk)) b.want = true; else if (sk) { G.sfx.ui('deny'); G.ui.abilityDeny(sk); } return; }
    return cast0.apply(A, arguments);
  };
  const wu0 = G.weapons.update;
  G.weapons.update = function (dt) {
    const b = brk();
    if (!b) {
      const I = G.input;
      const held = FIREHOLD;   // (the frame it is let go held back too: a phone's held fire button pressed fire again at the last frame's end)
      if (FIREHOLD && !I.mouse[0]) FIREHOLD = false;
      if (!held) return wu0.call(G.weapons, dt);
      const m0 = I.mouse[0], p0 = I.mpressed[0];
      I.mouse[0] = false; I.mpressed[0] = false;
      try { return wu0.call(G.weapons, dt); } finally { I.mouse[0] = m0; I.mpressed[0] = p0; }
    }
    // (only a press after the button has been let go: one held down from before the cast - a phone's fire button, held, is pressed anew
    // every frame - does not end it)
    const I = G.input, m0 = I.mouse[0], m2 = I.mouse[2], p0 = I.mpressed[0], p2 = I.mpressed[2];
    if (!b.end) { if (!m0) b.free = true; else if (p0 && b.free) b.want = true; }
    I.mouse[0] = I.mouse[2] = false; I.mpressed[0] = I.mpressed[2] = false;
    try { return wu0.call(G.weapons, dt); } finally { I.mouse[0] = m0; I.mouse[2] = m2; I.mpressed[0] = p0; I.mpressed[2] = p2; }
  };
  if (CA) {
    const cu0 = CA.update;
    CA.update = function (dt) {
      if (!brk()) return cu0.call(CA, dt);
      const I = G.input, m2 = I.mouse[2], p0 = I.mpressed[0];
      I.mouse[2] = false; I.mpressed[0] = false;
      try { return cu0.call(CA, dt); } finally { I.mouse[2] = m2; I.mpressed[0] = p0; }
    };
  }
  // o: { r (the shock's reach, p.r if not given), mul (勢いのまま), n (the foes met), m (the upgrades), again (二段叩き's second) }
  function slam(p, sc, f, o) {
    o = o || {};
    const m = o.m || {}, r = o.r || p.r, mul = o.mul || 1;
    const c = P.pos.clone(), fl = G.world.floorBelow(c.x, c.y + 0.3, c.z); if (fl > -50) c.y = fl;
    G.vfx.quake(c, r, f);
    A.radial(c, r, 0.3, (e) => {
      const to = e.pos.clone().sub(c).setY(0); if (to.lengthSq() < 1e-4) to.copy(f); to.normalize(); to.y = 0.5;
      C.damageEnemy(e, sc(p.dmg) * mul, { src: 'skill', ult: true, knock: 14, dir: to.normalize() });
      if (e.alive && !C.ccBoss(e)) C.stun(e, 1.5);
      // 突き上げ: thrown up off the ground and marked (combat.js: +60% damage taken, a red cross daubed on it)
      if (m.x_launch && e.alive && !C.unmoved(e)) {
        if (!e.flyer) { C.toss(e, Math.max(e.vel.y || 0, LAUNCH.vy)); e.grounded = false; e.kbT = Math.max(e.kbT || 0, 0.8); }
        if (!(e.st.mark > 0)) { e.st.markMul = 1.6; e.st.markKillReset = false; }
        C.status(e, 'mark', LAUNCH.mark);
        G.fx.dust(e.pos.clone().add(V(0, 0.15, 0)), UP, 0x8a7a60, 8);
      }
    }, (e) => !e.ally);
    // (the things set about the floor near it shaken loose: barrels, crates, urns)
    for (const ds of G.world.destructibles || []) if (ds.alive && ds.pos.distanceTo(c) < r * 0.55) C.damageDestructible(ds, sc(p.dmg) * mul, c);
    G.sfx.breach('slam', c.clone());
    P.addShake(o.again ? 0.75 : 0.6);
    G.fx.dust(c.clone().add(V(0, 0.1, 0)), UP, 0x8a7a60, o.again ? 34 : 24);
    // 勢いのまま: how much harder the blow came down, shown over it
    if (m.x_mom && o.n > 0 && !o.again) G.fx.dmgNum(c.clone().add(V(0, 1.7, 0)).addScaledVector(f, 2), `勢い +${Math.round((mul - 1) * 100)}%`, 'crit');
  }

  // ---------------------------------------------------------------- 標的指定
  // The foes in sight (on the screen, 80 m at most, nothing in the way to their middle or their head), nearest the aim first, up to n:
  // marked one by one a moment apart (vfx.js foeMark: the mark, the outline seen through walls, and the crit it brings - every hit a
  // crit, at the usual crit multiplier: nothing is added to it since 2026-11-29, so it has no 威力強化 either, skillaug.js NODMG).
  // None in sight: nothing goes off, and the cooldown waits
  function mark(sk, o) {
    const { p } = o, cam = G.camera; cam.updateMatrixWorld();
    const eye = cam.getWorldPosition(V()), fw = P.forward();
    // (through a scope: all that would be on the screen without it)
    const pm = cam.projectionMatrix.clone(), zk = P.baseV > cam.fov ? Math.tan(cam.fov * Math.PI / 360) / Math.tan(P.baseV * Math.PI / 360) : 1; pm.elements[0] *= zk; pm.elements[5] *= zk;
    const fr = new THREE.Frustum().setFromProjectionMatrix(pm.multiply(cam.matrixWorldInverse));
    const cand = [];
    for (const e of G.enemies.inRadius(eye, 80)) {
      if (!e.alive || e.ally || e.dying || e.unseen) continue;
      const c = e.centerPos();
      if (!fr.containsPoint(c)) continue;
      if (!G.world.los(eye, c) && !G.world.los(eye, V(c.x, e.pos.y + (e.height || 1.6) * 0.9, c.z))) continue;
      cand.push({ e, k: c.sub(eye).normalize().dot(fw) });
    }
    // (o.place: the foes looked at while its key was held, in that order - skillcast_t.js. They come first, wherever they are by now; the
    // marks left over go to the others in sight, so that a key held a moment too long over one foe does not leave the rest unmarked)
    const picks = Array.isArray(o.place) ? o.place.filter((e) => e.alive && !e.dying) : [];
    if (!cand.length && !picks.length) { G.ui.toastSmall('💯 見えている敵がいない'); G.sfx.ui('deny'); G.ui.abilityDeny(sk); return false; }
    cand.sort((a, b) => b.k - a.k);
    const m = A.skm(sk.id), list = picks.concat(cand.map((x) => x.e).filter((e) => !picks.includes(e))).slice(0, A.markMax(sk)), dur = p.dur;
    MK.list = list.slice();
    list.forEach((e, i) => {
      const d = 0.14 + i * 0.08;
      G.vfx.foeMark(ref(e), d, dur);
      A.task(() => { if (G.sfx.markLock) G.sfx.markLock(i); }, d + 0.16);
      A.task(() => own(e, dur, m), d);
    });
    const all = 0.14 + (list.length - 1) * 0.08 + dur;
    MK.until = G.game.time + all;
    C.temp('ult_mark', all, {}, '💯', '標的指定');
    // (its end heard when the last of them is over: 狩りの時間 and 連鎖指定 can make it later)
    A.flow(() => { if (G.game.time < MK.until) return true; if (G.sfx.markOut) G.sfx.markOut(); return false; });
    return true;
  }
  // its upgrades (skillaug.js UQ2): 追加の標的 (MARK.more more), 足封じ (marked: slowed SLOW.k for SLOW.t s), 弾の回収 (one of them killed:
  // MARK.ammo of the magazine back), 弱点露出 (crit damage +MARK.weak on them), 狩りの時間 (one of them killed: every mark MARK.hunt s
  // longer), 徹甲指定 (their front armour no use), 一射一殺 (the first blow on each MARK.first harder), 連鎖指定 (one of them killed: the
  // nearest foe not marked within MARK.chain m marked for what time it had left). They go with the marks made here (e._tmkOwn), on
  // your own blows; a teammate's blows on them are crits as before
  const MARK = { more: 4, ammo: 0.1, weak: 0.4, hunt: 1, first: 2.5, chain: 20 }, SLOW = { t: 1.5, k: 0.5 };
  const MK = { list: [], until: 0 };
  A.markMax = (sk) => A.scaleP(sk).n + MARK.more * A.skm(sk.id).x_more;
  const ref = (e) => (e._nid !== undefined ? e._nid : e);
  function own(e, dur, m) {
    if (!e.alive) return;
    e._tmkOwn = Math.max(e._tmkOwn || 0, G.game.time + dur); e._tmkFirst = false;
    // 足封じ: held a moment where it stands - a ring of the mark's brass thrown out over the ground at its feet
    if (m.x_slow && !C.ccBoss(e)) { C.slowFor(e, SLOW.t, SLOW.k); G.fx.ring(V(e.pos.x, e.pos.y + 0.06, e.pos.z), Math.max(1.3, (e.radius || 0.5) * 2.6), 0xe0c890, 0.55); }
  }
  G.combat.tmarkHit = function (e, info, src) {
    if (!(e._tmkOwn > G.game.time) || info.remote !== undefined || info.enemy) return null;
    const m = A.skm('ult_mark');
    if (!m.x_weak && !m.x_pierce && !m.x_first) return null;
    let first = 0;
    if (m.x_first && !e._tmkFirst && !info.proc && src !== 'ally') {
      e._tmkFirst = true; first = MARK.first;
      // (the blow that takes it: a burst of brass where it lands)
      const at = info.pos || e.centerPos();
      G.fx.sparks(at, null, 16, 0xffe2a0, 7); G.fx.flash(at, 0xffd890, 4, 0.14, 5);
    }
    return { critAdd: MARK.weak * m.x_weak, pierce: !!m.x_pierce, first };
  };
  function markKill(e) {
    const now = G.game.time; if (!(e._tmkOwn > now)) return;
    const m = A.skm('ult_mark');
    let left = e._tmkOwn - now; e._tmkOwn = 0;
    const at = e.centerPos();
    // 弾の回収: rounds back into the gun in the hand
    if (m.x_ammo) { C.refill(MARK.ammo * m.x_ammo); G.sfx.mech('magIn', 0, 0.5); G.fx.dmgNum(at.clone().add(V(0, 0.5, 0)), '弾 +' + Math.round(MARK.ammo * m.x_ammo * 100) + '%', 'crit'); }
    // 狩りの時間: every mark still on longer, its line under it grown back (on every screen: vfx.js foeMarkMore)
    if (m.x_hunt) {
      const s = MARK.hunt * m.x_hunt;
      for (const o of MK.list) if (o.alive && o._tmkOwn > now) { o._tmkOwn += s; G.vfx.foeMarkMore(ref(o), s); }
      MK.until += s; left += s;
      const tp = P.temps.get('ult_mark'); if (tp) { tp.t += s; tp.max += s; }
      G.fx.dmgNum(at.clone().add(V(0, 0.9, 0)), `+${s}秒`, 'crit');
    }
    // 連鎖指定: the nearest one not marked takes it over, a thread of brass drawn from the one fallen to it
    if (m.x_chain && left > 0.3) {
      let best = null, bd = MARK.chain;
      for (const o of G.enemies.inRadius(e.pos, MARK.chain)) {
        if (o === e || !o.alive || o.ally || o.dying || o._tmarkUntil > now) continue;
        const d = o.pos.distanceTo(e.pos); if (d < bd) { bd = d; best = o; }
      }
      if (best) {
        const dl = 0.12;
        G.vfx.foeMark(ref(best), dl, left - dl);
        G.fx.beam(at, best.centerPos(), 0xe8d8b0, 0.055, 0.55);
        own(best, left, m); MK.list.push(best);
        MK.until = Math.max(MK.until, now + left);
        if (G.sfx.markLock) A.task(() => G.sfx.markLock(0), dl + 0.16);
      }
    }
  }

  // ---- a foe killed: 無線手 (支援砲撃), 止まらない (突破), 標的指定's upgrades
  const kill0 = G.combat.killEnemy;
  G.combat.killEnemy = function (e, info) {
    const was = !!(e && e.alive && !e.ally);
    const r = kill0.apply(this, arguments);
    if (was && !e.alive) {
      try {
        env(); info = info || {};
        const u = P.skills[0];
        if (info.sk === 'ult_barrage' && u && u.id === 'ult_barrage') { const k = A.skm('ult_barrage').x_radio; if (k && u.cd > 0) { C.ultReduce(2 * k); G.ui.toastSmall(`📻 無線手：クールタイム-${2 * k}秒`); } }
        const b = brk(); if (b && !b.end && b.more) b.more();
        markKill(e);
      } catch (er) { console.error(er); }
    }
    return r;
  };

  // ---- each frame, and an area left
  const uua = A.updateUltAuras;
  A.updateUltAuras = function (dt) { uua.call(A, dt); try { flareTick(dt); } catch (e) { console.error(e); flareEnd(false); } };
  const cua = A.clearUltAuras;
  // (a throw being swung as the life ended stood still with the world, and went off as you were up again: its motion is dropped with it)
  A.clearUltAuras = function () { if (FL) flareEnd(false); if (CA && CA.stop) CA.stop(true); BRK = null; FIREHOLD = false; if (G.player) G.player.breachRoll = 0; cua.call(A); };
})();

// ================================================================ 絨毯爆撃
// 擲弾兵's, had at 功績. castUlt hands it here (A.ult3, wrapped): n grenades drawn from the bandolier and thrown out in a fan of
// BD.fan degrees ahead. Their kinds: the ones you carry, taken in turn from the one picked (none carried: 手榴弾; 重力子 and
// ダイナマイト at most BD.cap each, the rest of their turns given to the next kind); what you carry is not spent. Each is the one thrown by
// hand (abilities.js releaseGrenade: its damage, blast, fuse kind, stickiness), its damage raised by the ultimate's level and 威力強化
// (A.ultPower), with a fuse a little longer than the one before it from left to right, so they go off one after another across the fan.
// The arms (castanim_ults.js u_bandolier): both hands down to the bandolier, a grenade between each two fingers drawn out of its loop
// (the pins stay in the loops), the arms crossed before the chest and flung apart; each grenade leaves its hand as the hand sweeps past
// its line (BD.relAt), its spoon flying off. In co-op the others see the throw (P.ubT: coop/core.js) and every grenade (fxsync.js).
// Its sounds: audio.js bandolier
(function () {
  const A = G.abilities, U = G.U, V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), UP = new THREE.Vector3(0, 1, 0);
  // fan: the spread (deg, the outer lines' angle apart); rel0 / relW: when the first pair of grenades leaves the hands and over how
  // long the rest follow (s into the motion); fuse0 / fuseStep: the left-most one's fuse and how much longer each next one's is
  // aimFan / aimPow: 狙い撒き's fan (a share of fan) and how much harder each is thrown; again: when 二投目's second motion starts (s after the first)
  const BD = (A.BANDOLIER = { fan: 70, rel0: 0.79, relW: 0.12, fuse0: 1.45, fuseStep: 0.14, cap: { g_hole: 2, g_dyna: 2 }, cur: null, aimFan: 0.45, aimPow: 1.35, again: 1.5, chFan: [1, 0.5, 0.12], early: 0.52 });
  // the kinds of n grenades, in the order they are drawn
  A.bandolierKinds = function (n) {
    // (what is carried: abilities.js grenOwned, with the 擲弾兵's endless 手榴弾 in it)
    const P = G.player, ok = (k) => G.ITEM_BY_ID[k] && G.ITEM_BY_ID[k].data;
    const have = !P ? [] : (A.grenOwned ? A.grenOwned() : Object.keys(P.grenades || {}).filter((k) => P.grenades[k] > 0)).filter(ok);
    if (!have.length) return new Array(n).fill('g_frag');
    const s = Math.max(0, have.indexOf(P.grenadeSel)), ring = have.slice(s).concat(have.slice(0, s)), used = {}, out = [];
    for (let i = 0, k = 0; out.length < n && k < n * ring.length + 1; k++) {
      const id = ring[i++ % ring.length], cap = BD.cap[id];
      if (cap !== undefined && (used[id] || 0) >= cap) continue;
      used[id] = (used[id] || 0) + 1; out.push(id);
    }
    while (out.length < n) out.push('g_frag');
    return out;
  };
  // when the j-th grenade (counted from the middle out) of a hand that throws per of them leaves it (s into the motion)
  BD.relAt = (j, per) => BD.rel0 + (per > 1 ? (BD.relW * j) / (per - 1) : 0);
  const u3 = A.ult3;
  A.ult3 = function (sk, o) {
    if (sk.id === 'ult_bandolier') return bandolier(sk, o);
    return u3 ? u3.call(A, sk, o) : false;
  };
  // which grenade goes where, and what each hand holds: called as the hands take them (held: skillcast_t.js), or as it goes off
  A.bandolierPlan = function (sk, o) {
    const m = (o && o.m) || A.skm(sk.id), ch = (o && o.ch) || A.ONE, n = (sk.def.p.n || 8) + (m.x_more ? 4 : 0), per = Math.ceil(n / 2);
    // (held: the kinds the hands took are the ones thrown)
    const kinds = ch.held && BD.kept && BD.kept.length === n ? BD.kept : A.bandolierKinds(n); BD.kept = kinds;
    // (the lines, left to right; the right hand throws the right half, each hand from the middle out as it sweeps away from it)
    const L = [];
    // (狙い撒き: a narrower fan, thrown harder - throwOne; held to a step: narrower yet, all of them on one spot at the last - skillcast.js)
    const fan = BD.fan * (m.x_aim ? BD.aimFan : 1) * BD.chFan[ch.i];
    for (let i = 0; i < n; i++) L.push({ i, a: n > 1 ? (i / (n - 1) - 0.5) * fan : 0, kind: null });
    const order = [];
    for (let j = 0; j < per; j++) { const r = Math.floor(n / 2) + j, l = Math.ceil(n / 2) - 1 - j; if (r < n) order.push({ ln: L[r], side: 1, j }); if (l >= 0 && l !== r) order.push({ ln: L[l], side: -1, j }); }
    order.forEach((x, k) => { x.ln.kind = kinds[k]; });
    // (what the hands hold: castanim_ults.js reads it as the motion starts - the kinds in each hand, from the middle out)
    BD.cur = { per, R: order.filter((x) => x.side > 0).map((x) => x.ln.kind), L: order.filter((x) => x.side < 0).map((x) => x.ln.kind), t0: G.game.time };
    return { n, per, order };
  };
  function bandolier(sk, o) {
    // (held: the grenades are out of their loops and crossed before the chest already, so they leave the hands BD.early s sooner)
    const early = o.ch && o.ch.held ? BD.early : 0;
    const P = G.player, m = o.m || A.skm(sk.id), pw = o.pw || A.ultPower(sk), area = G.game && G.game.area, { n, per, order } = A.bandolierPlan(sk, o);
    P.ubT = G.game.time;
    for (const x of order) A.task(() => { if (P.dead || (G.game && G.game.area !== area)) return; throwOne(sk, x, pw, n); }, BD.relAt(x.j, per) - early);
    if (!early) { A.task(() => { if (G.sfx.bandolier) G.sfx.bandolier('draw'); }, 0.27); A.task(() => { if (G.sfx.bandolier) G.sfx.bandolier('cross'); }, 0.5); }
    if (!o.again) {
      // 補充: one of what you carry back in the pocket. 二投目: the whole motion again BD.again s on, as many thrown again
      if (m.x_refill) refill();
      if (m.x_twice) A.task(() => {
        if (P.dead || (G.game && G.game.area !== area)) return;
        bandolier(sk, Object.assign({}, o, { again: true, ch: Object.assign({}, o.ch || A.ONE, { held: false }) }));
        if (G.CastAnim && G.CastAnim.play) G.CastAnim.play('ult_bandolier');
      }, BD.again - early);
    }
    return true;
  }
  // 補充: the kind chosen, or (that one never runs out) the first other kind carried; none: a 手榴弾
  function refill() {
    const P = G.player, ok = (k) => G.ITEM_BY_ID[k] && G.ITEM_BY_ID[k].cat === 'grenade' && !(A.grenInf && A.grenInf(k));
    const have = A.grenOwned ? A.grenOwned() : [];
    const id = ok(P.grenadeSel) ? P.grenadeSel : have.find(ok) || 'g_frag';
    if (!G.ITEM_BY_ID[id] || !G.Inv) return;
    G.Inv.give(P, 'item', id, 1);
    if (P.refillPockets) P.refillPockets();
    if (G.ui.refreshItems) G.ui.refreshItems();
    const it = G.ITEM_BY_ID[id]; G.ui.toastSmall(`${it.icon} ${it.name} +1`);
    if (G.sfx.mech) G.sfx.mech('magIn');
  }
  const _v = new THREE.Vector3();
  function throwOne(sk, x, pw, n) {
    const P = G.player, C = G.combat, id = x.ln.kind, it = G.ITEM_BY_ID[id]; if (!it || !it.data) return;
    const d = it.data, cam = G.camera; cam.updateMatrixWorld();
    const eye = cam.getWorldPosition(V()), f = P.forward();
    // (from the hand that throws it, out at its side; in a wall: from just behind the eye, as a grenade thrown by hand)
    let o;
    if (G.avatar && G.avatar.tpK > 0.5) o = P.handPos();
    else o = cam.localToWorld(V(x.side * (0.16 + 0.05 * x.j), -0.1, -0.38));
    const dd = o.clone().sub(eye), dl = dd.length();
    if (dl > 1e-3 && G.world.raycast(eye, dd.divideScalar(dl), dl + 0.15)) o = eye.clone().addScaledVector(f, -0.1);
    const dir = f.clone().applyAxisAngle(UP, (-x.ln.a * Math.PI) / 180);
    // (thrown as hard as by hand; every other one a little short, so they do not all come down on one line)
    const k = [1, 0.84, 0.95, 0.78, 0.9, 0.82][x.j % 6] * U.rand(0.97, 1.03), m = A.skm(sk.id), far = m.x_aim ? BD.aimPow : 1;
    const vel = dir.multiplyScalar(20 * (1 + (P.stats.throwPow || 0)) * k * far).add(V(0, 8 * (0.9 + 0.1 * k) * far, 0)).addScaledVector(P.vel, 0.5);
    const dmg = C.scale(d.dmg) * pw;
    const pr = { kind: id === 'g_dyna' ? 'dyna' : 'grenade', pos: o, vel, grav: 18, owner: 'player', dmg, radius: 0.12, life: 10,
      info: { src: 'explosion', grenade: true, ult: true, shieldMul: d.shieldMul || 1, emp: !!d.emp } };
    const sh = m.x_short;
    pr.fuse = (sh ? BD.fuse0 - 0.4 : BD.fuse0) + x.ln.i * BD.fuseStep * (sh ? 0.5 : 1) * (8 / Math.max(8, n)); pr.bounce = true; pr.explode = d.r;
    if (d.sticky || m.x_glue) { pr.sticky = true; pr.bounce = false; } // (粘着: every kind sticks where it first meets a foe, the floor or a wall)
    pr.look = 'gl_' + id;
    // (the ultimate's: boons to an ultimate's damage count, the little ones of クラスター弾 too. bdBlast: what 誘爆 goes by - A.augB)
    pr.onDetonate = (p) => A.grenadeEffect(id, p.pos.clone(), dmg, { info: { ult: true, bdBlast: dmg } });
    const p = C.spawnProjectile(pr);
    // (drawn from where it is seen leaving the hand - the grenade held in the arms' view - and carried onto its own way, as a shot thrown
    // from a held throw is: combat.js visFrom / visStep)
    const vp = CA_held(x);
    if (p && p.mesh && vp && !p.vis) { p.vis = { off: vp.sub(p.pos), T: (G.CastAnim && G.CastAnim.VIS_T) || 0.12, s0: 1 }; p.mesh.position.add(p.vis.off); }
    spoon(x);
    if (G.sfx.bandolier) G.sfx.bandolier('fling', null, x.j);
    if (x.j === 0 && x.side > 0) G.sfx.throwG();
  }
  // where the grenade x is seen in its hand now, out along the line of sight there (null: not drawn - no motion, or another one)
  function CA_held(x) {
    const CA = G.CastAnim, W = G.weapons, cam = G.camera, h = CA && CA.bandolierHeld ? CA.bandolierHeld(x.side, x.j) : null;
    if (!h || !W.vmCam) return null;
    h.updateMatrixWorld(true); h.getWorldPosition(_v); W.vmCam.updateMatrixWorld(); _v.project(W.vmCam);
    if (Math.abs(_v.x) > 1.2 || Math.abs(_v.y) > 1.2) return null;
    const e = cam.getWorldPosition(V()), d = V(_v.x, _v.y, 0.5).unproject(cam).sub(e).normalize();
    return e.addScaledVector(d, 0.9);
  }
  // (the spoons still flying when the flows are dropped - a death, another area: A.clearUltAuras - are taken out of the view with them;
  // left, they hung before the eyes for good)
  const SPOONS = [], cua = A.clearUltAuras;
  A.clearUltAuras = function () { for (const ms of SPOONS) if (ms.parent) ms.parent.remove(ms); SPOONS.length = 0; return cua.apply(this, arguments); };
  // the spoon of the grenade x thrown off as it leaves the hand: spinning away out of the view, outward and up (as grenhold.js spoonOff)
  function spoon(x) {
    const CA = G.CastAnim, W = G.weapons, h = CA && CA.bandolierHeld ? CA.bandolierHeld(x.side, x.j) : null;
    const sp = h && h.userData.spoon; if (!sp || !W.vmScene) return;
    sp.updateMatrixWorld(true);
    const ms = new THREE.Mesh(sp.geometry, sp.material); sp.matrixWorld.decompose(ms.position, ms.quaternion, ms.scale); W.vmScene.add(ms); SPOONS.push(ms);
    const v = V(x.side * U.rand(0.8, 1.3), U.rand(0.9, 1.4), U.rand(-0.6, -0.2)), w = V(U.rand(14, 26), U.rand(-6, 6), U.rand(6, 12));
    let t = 0;
    A.flow((dt) => {
      t += dt; v.y -= 6 * dt; ms.position.addScaledVector(v, dt); ms.rotation.x += w.x * dt; ms.rotation.y += w.y * dt; ms.rotation.z += w.z * dt;
      if (t > 0.5) { if (ms.parent) ms.parent.remove(ms); const i = SPOONS.indexOf(ms); if (i >= 0) SPOONS.splice(i, 1); return false; }
      return true;
    });
  }
  // its icon: three grenades fanned out over a strap of the bandolier
  const IC = G.Icons, PA = G.ICON_PATHS || {};
  if (IC && IC.def && PA.grenade) {
    const gr = (a, c, y) => ({ d: PA.grenade, c, s: 0.56, x: 113, y: y, gr: a });
    IC.def('ult:bandolier', [
      gr(-34, '#8f8a44', 34), gr(34, '#8f8a44', 34), gr(0, '#d0c656', 22),
      { d: 'M40 392L472 318L482 372L50 446Z', c: '#5a3e26' },
      { d: 'M96 392a14 14 0 1 1 28 0a14 14 0 1 1 -28 0z M196 375a14 14 0 1 1 28 0a14 14 0 1 1 -28 0z M296 358a14 14 0 1 1 28 0a14 14 0 1 1 -28 0z M396 341a14 14 0 1 1 28 0a14 14 0 1 1 -28 0z', c: '#c8a24a' },
    ], '💣');
    const u = G.SKILL_BY_ID.ult_bandolier; if (u) u.icon = IC.ch('ult:bandolier', u.icon);
  }
})();

// ================================================================ 組B's upgrades (2026-12-11)
// 絨毯爆撃 / 闇討ち / 弔いの鐘 / 鬼神化 / 神降ろし / オーバーチャージ: their upgrades (skillaug.js UQ2) that need more than a number in castUlt.
// The cases of castUlt hand them here (A.augB.*); what has to be watched while the ultimate lasts is watched from here: a foe killed
// (combat.js killEnemy, wrapped), a hit (preHit / onHit, hooks put on the upgrades themselves), a skill used (onSkill), a shot heard
// (enemies.js heardShot, wrapped) and a skill's reach (A.scaleP, wrapped).
(function () {
  const A = G.abilities, U = G.U, V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), VX = G.vfx;
  let P, C;
  const env = () => { P = G.player; C = G.combat; };
  const B = (A.augB = {});
  // AWE_R: 神威's reach; PIN: 影縫い's stun and how often a foe may be pinned; CHAIN_R: 誘爆's blast
  const K = (B.K = { AWE_R: 5, HALO_R: 5, ROAR_R: 8, BURST_R: 8, TOLL_R: 5, CHAIN_R: 3, PIN: 1, PIN_GAP: 2, WALK: 1, BLOOD: 0.5, RAPID: 2 });
  const on = (id) => { const p = G.player; return !!(p && p.temps && p.temps.has(id)); };
  const skm = (id) => A.skm(id);
  const ultSlot = (id) => { const s = G.player && G.player.skills[0]; return s && s.id === id ? s : null; };
  const pwOf = (id) => { const s = ultSlot(id); return s ? A.ultPower(s) : 1; };
  const live = (e) => e && e.alive && !e.ally;

  // ---- the hooks (once; again whenever the shot heard has been wrapped over since) ----
  let hooked = false;
  function install() {
    env();
    hush();
    if (hooked) return; hooked = true;
    const hk = (skill, key, hooks) => { const b = G.BUFF_BY_ID[`sk_${skill}_${key}`]; if (b) b.hooks = Object.assign({}, b.hooks || {}, hooks); };
    // 影打ち: the first shot (or blow) that lands on each foe while it lasts, +100% (every pellet of that one shot: the same moment)
    hk('ult_shadow', 'x_first', { preHit(c) {
      const f = B.first; if (!f || !on('ult_shadow') || c.proc || (c.src !== 'bullet' && c.src !== 'melee')) return;
      const now = G.game.time, t0 = f.seen.get(c.e); if (t0 === undefined) f.seen.set(c.e, now); else if (t0 !== now) return;
      c.bonus += 1;
      if (t0 === undefined) { const p = c.e.centerPos(); G.fx.sparks(p, null, 16, 0x9a6cff, 8); G.fx.flash(p, 0x8a60ff, 40, 0.18, 8); G.fx.dmgNum(p.clone().add(V(0, 0.7, 0)), '影打ち', 'crit'); }
    } });
    // 影縫い: a foe struck from behind is pinned to his shadow a moment (not a guardian; a foe once in PIN_GAP s)
    hk('ult_shadow', 'x_pin', { onHit(c) {
      env(); const e = c.e; if (!on('ult_shadow') || c.proc || c.src === 'ally' || !live(e) || C.unmoved(e)) return;
      const now = G.game.time; if (now - (e._pinT ?? -99) < K.PIN_GAP) return;
      const to = V(P.pos.x - e.pos.x, 0, P.pos.z - e.pos.z); if (to.lengthSq() < 1e-6) return; to.normalize();
      if (Math.sin(e.yaw || 0) * to.x + Math.cos(e.yaw || 0) * to.z >= -0.3) return; // (as melee.js reads a blow from behind)
      e._pinT = now; C.stun(e, K.PIN);
      if (e.st.stun > 0) pinFx(e);
    } });
    // 羅刹: half of the share of HP you have lost, added to every blow while it lasts
    hk('ult_berserk', 'x_rakshasa', { preHit(c, n) {
      if (!on('ult_berserk')) return; env();
      const lost = 1 - P.hp / Math.max(1, P.stats.maxHp); if (!(lost > 0)) return;
      c.bonus += 0.5 * lost * n;
      if (lost > 0.15 && Math.random() < 0.4) G.fx.sparks(c.e.centerPos(), null, Math.round(3 + lost * 10), 0xff2a14, 4 + lost * 5);
    } });
    // 後光 / 余剰電力: a skill used while it lasts (not an ultimate, not the pile driver)
    const isSkill = (c) => !c.ult && c.skill && c.skill.def && !c.skill.def.ult;
    hk('ult_godfall', 'x_halo', { onSkill(c) { if (isSkill(c) && on('ult_godfall')) A.withSk('ult_godfall', halo)(); } });
    hk('ult_overcharge', 'x_surplus', { onSkill(c) { if (isSkill(c) && on('ult_overcharge')) A.withSk('ult_overcharge', surplus)(); } });
  }
  B.install = install;
  // 忍び足: while it lasts the foes do not hear your shots (the outermost wrap: what is told of the shot goes nowhere either)
  function hush() {
    const E = G.enemies; if (!E || !E.heardShot || E.heardShot._hush) return;
    const hs = E.heardShot;
    const f = function () { if (on('ult_shadow') && skm('ult_shadow').x_hush) return; return hs.apply(this, arguments); };
    f._hush = true; E.heardShot = f;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);

  // ---- a foe killed (combat.js killEnemy, wrapped) ----
  const ke = G.combat.killEnemy;
  G.combat.killEnemy = function (e, info, ov) {
    const had = live(e);
    const r = ke.apply(this, arguments);
    if (had && (!e.alive || e.dying) && !(info && info.src === 'clear')) { try { killed(e, info || {}); } catch (err) { console.error(err); } }
    return r;
  };
  function killed(e, info) {
    env();
    const pos = e.centerPos();
    // 誘爆: a foe a grenade of 絨毯爆撃 killed bursts again, small (not one its burst killed)
    if (info.bdBlast && !info.bdChain && skm('ult_bandolier').x_chain) {
      const dmg = info.bdBlast * 0.5;
      A.task(() => { C.explode(pos, K.CHAIN_R, dmg, { src: 'explosion', ult: true, sk: 'ult_bandolier', bdChain: true, small: true, color: 0xffb050 }); G.fx.flash(pos, 0xffa040, 40, 0.15, 10); }, 0.18, 'ult_bandolier');
    }
    // 最後の鐘: a foe the bell killed bursts in a ring of gold
    if (info.bellToll > 0) {
      const dmg = info.bellToll, fl = G.world.floorBelow(pos.x, pos.y + 0.3, pos.z), g = V(pos.x, fl > -50 ? fl : e.pos.y, pos.z);
      A.task(() => {
        C.explode(pos, K.TOLL_R, dmg, { src: 'skill', ult: true, sk: 'ult_bell', color: 0xffd890 });
        VX.nova(g, K.TOLL_R * (1 + (P.stats.explosionRadius || 0)), 0.25, { style: 'gold', dome: false });
      }, 0.15, 'ult_bell');
    }
    // 影渡り / 血気: a kill while it lasts makes it last longer
    if (on('ult_shadow') && skm('ult_shadow').x_walk) extend('ult_shadow', K.WALK * skm('ult_shadow').x_walk, pos, 0x8050e0);
    if (on('ult_berserk') && skm('ult_berserk').x_zeal) extend('ult_berserk', K.BLOOD * skm('ult_berserk').x_zeal, pos, 0xff2a14);
    // 急速充電: a kill by a skill (not an ultimate) while it lasts takes 2 s off this one's cooldown
    if (on('ult_overcharge') && skm('ult_overcharge').x_rapid) {
      const id = info.sk || ((info.src === 'skill' || info.src === 'explosion') && C.curSk), d = id && G.SKILL_BY_ID[id];
      if (d && !d.ult && ultSlot('ult_overcharge')) { C.ultReduce(K.RAPID * skm('ult_overcharge').x_rapid); G.fx.beam(pos, P.chestPos(), 0x80d0ff, 0.035, 0.3); G.fx.sparks(pos, null, 6, 0x9ad8ff, 5); }
    }
  }
  // an ultimate's time made longer by s: what it shows (the decoy of 残像, the red of 鬼神化 and its motes) lasts as long
  function extend(id, s, from, col) {
    const t = P.temps.get(id); if (!t) return;
    const left = t.t; t.t += s; t.max = Math.max(t.max || 0, t.t);
    G.fx.beam(from, P.chestPos(), col, 0.04, 0.3);
    if (id === 'ult_shadow' && B.decoy && C.decoys.includes(B.decoy)) B.decoy.t += s;
    if (id === 'ult_berserk') { A.task(() => VX.motes(P, 0xff3020, s, 22), left, id, true); if (G.ui.tintK === 'rage') G.ui.tint('rage', t.t); }
  }

  // ---- 闇討ち ----
  B.shadow = function (sk, m, dur) {
    install();
    B.first = m.x_first ? { seen: new WeakMap() } : null;
    B.decoy = null;
    if (m.x_after) {
      // 残像: a dark likeness of you left where you stood, drawing the foes' eyes (combat.js decoy) for as long as it lasts
      const at = P.pos.clone(), d = C.addDecoy(at, dur, 0);
      if (d && d.mat) { d.mat.color.setHex(0x0a080e); d.mat.emissive.setHex(0x150a2a); d.mat.opacity = 0.72; d.mc = [0.32, 0.16, 0.55]; } // (near black, a violet sheen)
      B.decoy = d;
      G.fx.smoke(at.clone().add(V(0, 0.9, 0)), 14, 1.1, 0x1a1024, 0.4, 1.2);
    }
  };
  function pinFx(e) {
    // the foe's shadow holds him: a dark pool under him for as long as he is held, dark threads drawn down into it
    VX.area(e.pos.clone(), Math.max(0.7, (e.radius || 0.5) * 1.5), 'dark', K.PIN, { follow: e, alpha: 0.9 });
    const c = e.centerPos();
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + U.rand(-0.3, 0.3), r = (e.radius || 0.5) + 0.2; G.fx.beam(V(c.x + Math.cos(a) * r * 0.4, c.y, c.z + Math.sin(a) * r * 0.4), V(e.pos.x + Math.cos(a) * r, e.pos.y + 0.03, e.pos.z + Math.sin(a) * r), 0x4a2a80, 0.02, 0.45); }
    G.fx.sparks(c, null, 8, 0x7048c0, 4);
  }

  // ---- 弔いの鐘 ----
  // 割れ鐘: the toll cracks his guard
  B.crack = function (e) {
    if (!e || !e.alive) return;
    C.defDown(e, 'ult_bell_crack', 0.2, 8);
    G.fx.sparks(e.centerPos(), null, 7, 0xd8c8a0, 5);
  };

  // ---- 鬼神化 ----
  B.berserk = function (sk, m) {
    install();
    if (m.x_roar) {
      // 鬼の咆哮: the roar throws every foe within ROAR_R away and stuns him (not a guardian), as its front reaches him
      const c = P.pos.clone();
      VX.nova(c, K.ROAR_R, 0.3, { style: 'shout' });
      A.radial(c, K.ROAR_R, 0.3, (e) => {
        if (e.ally || C.unmoved(e)) return;
        const d = V(e.pos.x - c.x, 0, e.pos.z - c.z); if (d.lengthSq() < 1e-6) d.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); d.normalize(); d.y = 0.55; d.normalize();
        e.knockback(d, 20); C.stun(e, 1.5);
        G.fx.dust(e.pos.clone().add(V(0, 0.2, 0)), null, 0x8a7a60, 6);
      });
      G.sfx.monster(null, 'roar', 1.0, 1.0); P.addShake(0.35);
    }
    if (m.x_trample) {
      // 踏み荒らし: a foe you run into (or that runs into you) is thrown aside, a foe once in 0.8 s
      const hit = new Map();
      A.flow(() => { env(); if (!on('ult_berserk') || P.dead) return false; trample(hit); return true; }, 'ult_berserk');
    }
  };
  function trample(hit) {
    const now = G.game.time;
    for (const e of G.enemies.inRadius(P.pos, 2.4)) {
      if (!live(e) || C.unmoved(e)) continue;
      const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz);
      if (d > (e.radius || 0.5) + P.hw + 0.3) continue;
      if (e.pos.y > P.pos.y + P.height + 0.2 || e.pos.y + (e.height || 1.8) < P.pos.y - 0.3) continue;
      if (now - (hit.get(e) ?? -99) < 0.8) continue;
      hit.set(e, now);
      const k = d > 1e-3 ? V(dx / d, 0.5, dz / d) : V(-Math.sin(P.yaw), 0.5, -Math.cos(P.yaw)); k.normalize();
      e.knockback(k, 16);
      G.fx.dust(e.pos.clone().add(V(0, 0.2, 0)), null, 0x8a7a60, 8); G.fx.sparks(e.centerPos(), null, 5, 0xff5030, 4);
      if (G.sfx.breach) G.sfx.breach('hit', e.centerPos()); P.addShake(0.12);
    }
  }

  // ---- 神降ろし ----
  B.godfall = function (sk, m, dur, sc) {
    install();
    if (m.x_awe) {
      // 神威: a ring of light round you; a foe inside it moves 40% slower (as a shell of 支援砲撃 slows: shellSlow)
      const ring = VX.area(P.pos.clone(), K.AWE_R, 'holy', dur, { follow: P, alpha: 0.5 });
      let tick = 0;
      A.flow((dt) => {
        env(); if (!on('ult_godfall') || P.dead) { ring.end(0.3); return false; }
        tick -= dt; if (tick > 0) return true; tick = 0.15;
        for (const e of G.enemies.inRadius(P.pos, K.AWE_R)) if (!e.ally) C.status(e, 'shellSlow', 0.3);
        return true;
      }, 'ult_godfall');
    }
    if (m.x_ascend) A.task(() => ascend(sc), dur, 'ult_godfall', true); // 昇天の一撃: as it ends
  };
  // 後光: a skill used under it sends a ring of light out HALO_R
  function halo() {
    env(); const c = P.pos.clone(), dmg = 80 * pwOf('ult_godfall');
    VX.nova(c, K.HALO_R, 0.22, { style: 'holy' });
    A.radial(c, K.HALO_R, 0.22, (e) => { if (!e.ally) C.damageEnemy(e, dmg, { src: 'skill', ult: true, sk: 'ult_godfall', noMarker: true }); });
    G.fx.flash(P.chestPos(), 0xfff0c0, 40, 0.2, 10); G.sfx.magic(P.pos, 'holy');
  }
  function ascend(sc) {
    env(); if (P.dead) return;
    const c = P.pos.clone();
    VX.pillar(c.clone(), 2.6, 45, 0xffe8a0, 0.9, { c2: 0xffffff, groundKind: 'holy', speed: 6 });
    VX.nova(c, 15, 0.4, { style: 'holy' });
    A.radial(c, 15, 0.4, (e) => { if (!e.ally) C.damageEnemy(e, sc(600), { src: 'skill', ult: true, sk: 'ult_godfall', noMarker: true }); });
    G.fx.flash(P.chestPos(), 0xfff0c0, 120, 0.5, 30); G.sfx.magic(P.pos, 'holy'); G.sfx.bell(); P.addShake(0.3);
  }

  // ---- オーバーチャージ ----
  B.overcharge = function (sk, m, sc) {
    install();
    if (m.x_burst) {
      // 一斉放電: arcs run out to every foe within BURST_R as the ring reaches him; then from those struck to the 2 nearest beyond
      const c = P.pos.clone(), dmg = sc(100), hit = [];
      VX.nova(c, K.BURST_R, 0.25, { style: 'emp' });
      const info = { src: 'skill', ult: true, sk: 'ult_overcharge', el: 'volt' };
      A.radial(c, K.BURST_R, 0.25, (e) => {
        if (e.ally) return;
        hit.push({ e, p: e.centerPos() });
        G.fx.lightning(P.chestPos(), e.centerPos(), 0xd0e4ff); C.damageEnemy(e, dmg, info);
      });
      A.task(() => {
        if (!hit.length) return;
        const near = [];
        for (const e of G.enemies.list) {
          if (!live(e) || hit.some((h) => h.e === e)) continue;
          let best = null, bd = K.BURST_R;
          for (const h of hit) { const d = h.p.distanceTo(e.centerPos()); if (d < bd) { bd = d; best = h; } }
          if (best) near.push({ e, from: best.p, d: bd });
        }
        near.sort((a, b) => a.d - b.d);
        for (const n of near.slice(0, 2)) { G.fx.lightning(n.from, n.e.centerPos(), 0xd0e4ff); C.damageEnemy(n.e, dmg, Object.assign({ proc: true }, info)); }
        if (near.length) G.sfx.zap(near[0].e.centerPos());
      }, 0.32, 'ult_overcharge');
    }
  };
  // 余剰電力: a skill used under it calls a bolt down on the nearest foe within 20 m in sight
  function surplus() {
    env();
    const eye = G.camera.position.clone(); let best = null, bd = 20;
    for (const e of G.enemies.list) { if (!live(e) || e.burrowed || e.untargetable) continue; const d = e.pos.distanceTo(P.pos); if (d < bd && G.world.los(eye, e.centerPos())) { bd = d; best = e; } }
    if (!best) return;
    const p = best.centerPos(), top = p.clone().add(V(U.rand(-2, 2), 18, U.rand(-2, 2)));
    G.fx.lightning(top, p, 0xe0ecff); G.fx.flash(p, 0xcfe0ff, 60, 0.15, 20); G.sfx.zap(p);
    C.damageEnemy(best, 60 * pwOf('ult_overcharge'), { src: 'skill', ult: true, sk: 'ult_overcharge', el: 'volt', proc: true });
  }
  // 出力全開: a skill used under it reaches 30% farther (every reach A.scaleP gives it: radius, length, range, width)
  const sp = A.scaleP;
  A.scaleP = function (sk, bare) {
    const p = sp.apply(this, arguments);
    if (!bare && sk && !A.isUlt(sk) && on('ult_overcharge')) { const k = skm('ult_overcharge').x_amp; if (k) for (const key of ['r', 'len', 'range', 'w']) if (p[key]) p[key] *= 1 + 0.3 * k; }
    return p;
  };
  if (G.Icons) G.Icons.ownIcons(); // (before the boons for them are written: their words begin with the picture)
})();
