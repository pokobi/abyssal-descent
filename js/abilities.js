'use strict';
// Active skills (Q/X/Z), consumables (G/T grenades, 4-7 utilities), grapple rope rendering.
(function () {
  const A = (G.abilities = {});
  const U = G.U, I = G.input;
  const V = G.U.V;
  let P, C;
  A.init = function () {
    P = G.player; C = G.combat; buildRope();
    // 盾突進's guard takes its share where the 重装兵's own shield does (after the armour, the same front): hooked in once
    const CL = G.Classes;
    if (CL && CL.shieldAbsorb && !CL.shieldAbsorb._rush) { const sa = CL.shieldAbsorb; CL.shieldAbsorb = function (dmg, info) { return sa.call(this, A.rushGuard ? A.rushGuard(dmg, info || {}) : dmg, info); }; CL.shieldAbsorb._rush = true; }
  };

  // ---------------- skill slots ----------------
  A.makeSlot = function (id) {
    const def = G.SKILL_BY_ID[id];
    const s = { id, def, cd: 0, maxCd: def.cd, charges: 0, maxCharges: def.p.charges || 0, lv: 0 };
    if (s.maxCharges) s.charges = s.maxCharges;
    G.save.mark('items', id);
    return s;
  };
  A.SKILL_CD_MUL = 1.2; A.SKILL_POW_MUL = 0.85;
  // a skill's text with the damage it deals at Lv1 (the table's number stands before SKILL_POW_MUL), for a card that shows the text as it is:
  // a stand, a stone, a tooltip. The skill's own card works its numbers out itself (js/statusui.js skillCard). Anything else: its own text
  const cardNum = (v) => String(+v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)); // (as statusui.js num writes it)
  A.saysOf = (d) => {
    if (!d || !d.desc || d.ult || !d.p || !G.SKILL_BY_ID || G.SKILL_BY_ID[d.id] !== d) return (d && d.desc) || '';
    return d.desc.replace(/\d+(?:\.\d+)?(?=ダメージ)/g, (n) => (+n === d.p.dmg || +n === d.p.dps ? cardNum(n * A.SKILL_POW_MUL) : n));
  };
  // Mastery boons add levels in a separate layer: shown as Lv(base+mastery), and the numbers use the total (so Lv 15 can be passed, up to 15+3)
  A.mastery = (sk) => { const p = G.player; return sk && p && p.buffs ? p.buffs.get('sk_' + sk.id + '_mastery') || 0 : 0; };
  A.totalLv = (sk) => ((sk && sk.lv) || 0) + A.mastery(sk);
  // the level in a skill is stored from 0 (the numbers use it as is); the player sees it from 1, so every Lv shown is the stored level + 1 (and the cap, 14 stored, shows as Lv15)
  A.dispLv = (n) => (n || 0) + 1;
  A.lvHTML = (sk) => { const b = A.dispLv(sk && sk.lv), m = A.mastery(sk); return m ? `<span class="lv-m"><i class="sdw">Lv${b}</i><i class="sdb">+${m}</i></span>` : `<span class="sdw">Lv${b}</span>`; };
  A.lvText = (sk) => { const b = A.dispLv(sk && sk.lv), m = A.mastery(sk); return m ? `Lv${b + m}(${b}+${m})` : 'Lv' + b; };
  A.cdOf = (sk, bare) => {
    const L = bare ? (sk && sk.lv) || 0 : A.totalLv(sk), lvK = 1 - Math.min(0.36, 0.02 * L);
    if (bare) return sk.def.cd * (sk.def.ult ? 1 : A.SKILL_CD_MUL) * lvK;
    const st = P.stats, own = 1 - Math.min(0.5, A.skm ? A.skm(sk.id).cd : 0);
    const cls = G.Classes ? G.Classes.cdMul(sk) : 1; // 詠唱短縮 (術士): the skills and ultimates of an element
    if (sk.def.ult) return sk.def.cd * (1 - st.cdr * 0.5) * (1 - (st.ultCd || 0)) * lvK * own * cls;
    return sk.def.cd * A.SKILL_CD_MUL * (1 - st.cdr) * (1 - (st.skillCd || 0)) * lvK * own * cls * (P.temps.has('ult_overcharge') ? (P.ocCd || 0.3) : 1);
  };
  // skill power grows with its level (raised with skill tomes / buying the same skill again)
  A.power = (sk, bare) => G.Nums.skill(bare ? (sk && sk.lv) || 0 : A.totalLv(sk)) * A.SKILL_POW_MUL * (1 + (!bare && sk && A.skm ? A.skm(sk.id).dmg : 0));
  // the other half of levelling: buffs and heals grow too (damage uses A.power). +10% of every buff amount per level; damage reduction closes in on a cap
  A.effK = (sk, bare) => 1 + 0.1 * (bare ? (sk && sk.lv) || 0 : A.totalLv(sk));
  const AMT = ['dmg', 'fireRate', 'moveSpeed', 'jumpPower', 'reloadSpeed', 'critChance', 'critMul', 'skillDmg', 'meleeDmg', 'pileDmg', 'maxHpPct', 'fanK'];
  // 弾幕 (overdrive): while it lasts every shot sends n more rounds out to each side (deg, and deg2 for the second with 厚い弾幕 x_rate),
  // each k of the shot's damage (kUp with 強装弾 x_dmg; k grows with the level as a buff does, 'fanK' above), none of them taken from
  // the magazine. Put on the player as the stats fanN / fanK by its temp; weapons.js W.shoot fires them (W.fanRounds)
  A.FAN = { n: 1, deg: 6, k: 0.4, kUp: 0.6, n2: 2, deg2: 12 };
  A.effStats = (sk, s, bare) => {
    const o = {}, k = A.effK(sk, bare), L = bare ? (sk && sk.lv) || 0 : A.totalLv(sk);
    for (const key in s) {
      const v = s[key];
      if (key === 'armor' && v > 0) o[key] = Math.min(0.92, 1 - (1 - v) * Math.pow(0.97, L));
      else if (AMT.includes(key) && v > 0) o[key] = key === 'critChance' ? Math.min(1, v * k) : v * k;
      else o[key] = v;
    }
    return o;
  };
  // what a level changes in the skills whose effect is not damage: [label, base, now, unit, decimals, lowerIsBetter, mid] (for the status screen; the numbers mirror castSkill / castUlt)
  A.effInfo = function (sk) {
    const id = sk.id, m = A.skm(id), k = A.effK(sk), k0 = A.effK(sk, true), L = A.totalLv(sk), L0 = (sk && sk.lv) || 0;
    const es = (key, v, bare) => A.effStats(sk, { [key]: v }, bare)[key], pc = (v) => v * 100;
    const row = (lab, key, v0, vCur) => { const v = vCur !== undefined ? vCur : v0; return [lab, pc(v0), pc(es(key, v, false)), '%', undefined, false, pc(es(key, v0, true))]; };
    switch (id) {
      case 'ult_bastion': { const r = m.x_regen ? 1.5 : 0.9, rk = A.bastionRegenK ? A.bastionRegenK(sk) : 1 + 0.04 * L, rk0 = A.bastionRegenK ? A.bastionRegenK(sk, true) : 1 + 0.04 * L0; return [row('被ダメージ軽減', 'armor', 0.48, m.x_fort ? 0.58 : 0.48), ['毎秒回復（最大HP比）', 0.9, r * rk, '%', 1, false, 0.9 * rk0]]; }
      case 'ult_berserk': return [row('与ダメージ', 'dmg', 0.8, 0.8 + (m.x_rage ? 0.4 : 0)), row('連射速度', 'fireRate', 0.4), row('移動速度', 'moveSpeed', 0.2)];
      case 'ult_armory': return [row('連射速度', 'fireRate', 0.5, m.x_rate ? 0.75 : 0.5)];
      case 'ult_shadow': return [row('会心率', 'critChance', 0.6), row('会心ダメージ', 'critMul', 0.5, m.x_lethal ? 1 : 0.5)];
      case 'ult_breach': return [row('突進中の被ダメージ軽減', 'armor', A.breachArmor || 0.48)];
      case 'ult_mark': return []; // (every hit on a marked foe a crit, at the usual multiplier: no number of its own)
      case 'ult_titan': return [row('最大HP', 'maxHpPct', 0.8), row('近接ダメージ', 'meleeDmg', 1.5), row('パイルドライバーのダメージ', 'pileDmg', 1), row('被ダメージ軽減', 'armor', 0.2, m.x_iron ? 0.32 : 0.2)];
      case 'ult_overcharge': return [['スキルのクールタイム短縮', 70, pc(1 - Math.max(0.12, 0.3 * Math.pow(0.95, L))), '%', 0, false, pc(1 - Math.max(0.12, 0.3 * Math.pow(0.95, L0)))]];
      case 'ult_sanctuary': { const h = m.x_heal ? 2 : 1.2; return [['毎秒回復（最大HP比）', 1.2, h * k, '%', 1, false, 1.2 * k0]]; }
      case 'berserk': return [row('与ダメージ', 'dmg', 0.5, m.x_fury ? 0.8 : 0.5), row('連射速度', 'fireRate', 0.3)];
      case 'haste': return [row('移動速度', 'moveSpeed', 0.6), row('ジャンプ力', 'jumpPower', 0.3, m.x_jump ? 0.6 : 0.3)];
      case 'overdrive': return [row('追加の弾のダメージ', 'fanK', A.FAN.k, m.x_dmg ? A.FAN.kUp : A.FAN.k)];
      case 'thornarmor': return [row('被ダメージ軽減', 'armor', 0.28, m.x_harden ? 0.4 : 0.28), ['反射ダメージ', 100, (m.x_reflect ? 200 : 100) * k, '%', 0, false, 100 * k0]];
      case 'healaura': return [row('被ダメージ軽減', 'armor', 0.16, m.x_armor ? 0.28 : 0.16)];
      case 'warcry': return [row('与ダメージ', 'dmg', 0.25, m.x_rally ? 0.45 : 0.25)];
      case 'sk_sacrament': { const n0 = A.power(sk, true) / A.SKILL_POW_MUL, n = G.Priest.nums(sk), b = G.Priest.nums(null), w = (lab, key) => [lab, pc(b[key]), pc(n[key]), '%', undefined, false, pc(b[key] * k0)]; return [w('治癒の回復量（最大HP比）', 'heal'), w('祝福の与ダメージ', 'dmg'), w('祝福の速度', 'spd'), w('アーマーブレイクの被ダメージ', 'ban'), ['ホーリークロスの落下ダメージ', b.hit, n.hit, '', 0, false, b.hit * n0], ['ホーリークロスの毎秒ダメージ', b.dps, n.dps, '', 0, false, b.dps * n0]]; }
      case 'sk_build': { const N = G.Engineer, b = N.supply(null), n = N.supply(sk), w = (lab, x, y, x0) => [lab, pc(x), pc(y), '%', undefined, false, pc(x0)]; return [w('銃座のダメージ（元の銃比）', N.GUN.share, N.share(sk), N.GUN.share * k0), ['電気柵の毎秒ダメージ', 60, N.fenceDps(sk), '', 0, false, 60], w('補給機のリロード速度', b.rel, n.rel, b.rel * k0), w('補給機のクールタイムの進み', b.cd, n.cd, b.cd * k0), ['防壁のHP', N.BY.wall.hp, N.hpOf('wall', sk), '', 0, false, N.BY.wall.hp * k0]]; }
      case 'sk_ride': { const B = G.Bike, w = (lab, k) => [lab, B.N[k], B.dmg(k, sk), '', 0, false, B.N[k] * A.power(sk, true) / A.SKILL_POW_MUL]; return [w('殴打のダメージ', 'swing'), w('突進のダメージ', 'charge'), w('体当たりのダメージ', 'ram'), w('足払いのダメージ', 'sweep'), w('落下攻撃の最大ダメージ', 'drop')]; }
      case 'ult_robot': { const d = sk.def.p, u = A.ultPower(sk), u0 = A.ultPower(sk, true); return [['機関砲のダメージ（毎秒10発）', d.gun, d.gun * u * (m.x_twin ? 1.5 : 1), '', 0, false, d.gun * u0], ['ロボットのHP', d.hp, d.hp * k * (m.x_plate ? 1.5 : 1), '', 0, false, d.hp * k0]]; }
      case 'ult_miracle': return [['回復量（最大HP比）', 40, 40 * k, '%', 0, false, 40 * k0], row('与ダメージ', 'dmg', 0.35), row('移動・攻撃・リロードの速度', 'moveSpeed', 0.2)];
      case 'cloak': return [['最初の一撃の会心ダメージ', 50, 50 * k, '%', 0, false, 50 * k0]];
      case 'chrono': { const b = m.x_deep ? 0.2 : 0.4; return [['減速量', 60, pc(1 - Math.max(0.08, b * Math.pow(0.93, L))), '%', 0, false, pc(1 - Math.max(0.08, 0.4 * Math.pow(0.93, L0)))]]; }
      case 'mark': return [['被ダメージ増加', 40, 40 * (1 + 0.5 * (k - 1)), '%', 0, false, 40 * (1 + 0.5 * (k0 - 1))]];
      case 'rewind': return [['巻き戻り時の回復（最大HP比）', 0, 0.6 * L, '%', 1, false, 0.6 * L0]];
      case 'flight': return [['上昇の勢い', 100, 100 * (1 + 0.02 * L), '%', 0, false, 100 * (1 + 0.02 * L0)]];
      case 'dash': case 'dash2': return [['突進の距離', 100, 100 * (1 + 0.03 * L), '%', 0, false, 100 * (1 + 0.03 * L0)]];
      case 'sk_rushcut': return [['1体へのダメージ', A.rushCutDmg(sk, 'base'), A.rushCutDmg(sk), '', 0, false, A.rushCutDmg(sk, 'mid')], ['駆け抜ける距離', 11, A.rushDist(sk), 'm', 0, false, 11]];
      case 'sk_shieldrush': return [['突進の距離', 8, A.shieldDist(sk), 'm', 0, false, 8], row('正面からの被ダメージ軽減', 'armor', 0.48, m.x_guard ? 0.6 : 0.48)];
      case 'ricostorm': return [['跳弾のダメージ', 100, 100 * (1 + 0.06 * L), '%', 0, false, 100 * (1 + 0.06 * L0)]];
    }
    return [];
  };
  A.isUlt = (sk) => !!(sk && sk.def && sk.def.ult);
  A.MAXLV = 14; // stored; shown as Lv15
  // 磁力弾's blast: blast, its reach as a share of the pull's; each foe it catches adds each to the damage of all of them, max at most
  A.MAG = { blast: 0.7, each: 0.1, max: 1 };
  A.caught = (pos, r) => { let n = 0; for (const e of G.enemies.inRadius(pos, r * (1 + P.stats.explosionRadius) + 0.6)) if (e.alive && !e.ally && !e.dying && !(G.Shrine && G.Shrine.cut(pos, e.pos))) n++; return n; }; // (as combat.js C.explode counts who is in it)
  A.magBlast = (pt, r, dmg) => C.explode(pt, r, dmg * (1 + Math.min(A.MAG.max, A.MAG.each * A.caught(pt, r))), { src: 'skill', color: 0xa060ff });
  A.ready = (sk) => sk && (sk.maxCharges ? sk.charges > 0 : sk.cd <= 0);
  // ---- what you put on yourself: its wait begins when it ends ----
  // The skills that change you for a time (a boon on you, a shape, a thing ridden, a gun of its own, what goes round you). While one of them
  // is on, its wait stands still (A.update); what is set down, called or left in the world has its wait run from the cast, as before.
  // on(sk): the seconds left of it, 0 when it is over (or was put out early)
  const temp = (id) => () => { const t = P.temps.get(id); return t ? Math.max(0, t.t) : 0; }, aura = (sk) => { const a = A.auras && A.auras.find((q) => q.follow && q.sk === sk.id && q.t > 0); return a ? a.t : 0; };
  const blades = (sk) => (P.bladesT > 0 && P.bladesSk === sk.id ? P.bladesT : 0);
  A.SELF = { blades, ult_bladestorm: blades, ult_bloodstorm: aura, ult_inferno: aura, sk_shadow: () => (A.shadows ? Math.max(0, A.shadows.t) : 0),
    ult_bombrun: () => (G.Para && G.Para.bombing() ? Math.max(0.01, G.Para.bomb().t || 0) : 0), ult_miracle: () => Math.max(0, Math.min(temp('ult_miracle')(), ((G.Priest && G.Priest.own) || 0) - G.game.time)), // (one's own: another priest's is on one as well)
      ult_robot: () => (G.EngRobot && G.EngRobot.riding() ? 1 : 0) };
  for (const id of ['berserk', 'cloak', 'sk_rapid', 'overdrive', 'ricostorm', 'haste', 'thornarmor', 'warcry', 'sk_scale', 'ult_bastion', 'ult_godfall', 'ult_berserk', 'ult_phoenix', 'ult_armory', 'ult_shadow', 'ult_overcharge', 'ult_titan', 'ult_breach']) A.SELF[id] = temp(id);
  A.lasting = (sk) => (sk && Object.prototype.hasOwnProperty.call(A.SELF, sk.id) ? A.SELF[sk.id](sk) : 0);
  A.consume = function (sk) {
    G.buffs.emit('onSkill', { skill: sk });
    if (P.stats.techShield) C.timedShield(20 * P.stats.techShield, 6, 120);
    if (C.skOnCast(sk.id)) return;
    if (P.has('s_echo') && Math.random() < 0.25) { G.ui.toastSmall('🔁 残響詠唱！'); return; }
    if (sk.maxCharges) { sk.charges--; if (sk.cd <= 0) sk.cd = A.cdOf(sk); }
    else sk.cd = A.cdOf(sk);
    if (sk.halfCd) { sk.cd *= 0.5; sk.halfCd = false; G.ui.toastSmall('🌾 豊作：クールタイム-50%'); }
    sk.maxCd = A.cdOf(sk);
    G.ui.abilityFlash(sk);
  };
  // ---- 次元斬 / 影分身 / 生贄 / 神降ろし: what lasts after the cast ----
  A.rifts = [];
  const segDist = (p, a, b) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / ab.lengthSq())); return p.distanceTo(a.clone().addScaledVector(ab, t)); };
  A.riftTick = function (dt) {
    for (let i = A.rifts.length - 1; i >= 0; i--) {
      const r = A.rifts[i]; r.t -= dt;
      if (r.t <= 0 || r.area !== G.game.area) { A.rifts.splice(i, 1); continue; }
      for (const e of G.enemies.list) {
        if (!e.alive || e.ally) continue;
        const c = e.centerPos(); if (!r.cuts.some(([a, b]) => segDist(c, a, b) < 1.1 + (e.radius || 0.5))) continue;
        if (e.boss || e.elite) { const t0 = r.hit.get(e) || 0; if (G.game.time - t0 < 1) continue; r.hit.set(e, G.game.time); C.damageEnemy(e, r.dmg, { src: 'skill', sk: 'sk_rift', noMarker: false }); }
        else { G.fx.sparks(c, null, 10, 0xffd8b0, 5); C.damageEnemy(e, e.hp + (e.shield || 0) + 1, { src: 'skill', sk: 'sk_rift', fixed: true, noMarker: true }); }
      }
      for (const p of C.projectiles || []) if (p.owner === 'enemy' && p.pos && r.cuts.some(([a, b]) => segDist(p.pos, a, b) < 1.2)) { p.life = 0; p.dead = true; }
    }
  };
  // 影分身's figures: you as you stand (avatar.js AV.shade), dark through and through. How each stands beside its maker (i of n: m to the
  // side, m behind) is the same on every screen of a shared game: a team-mate's are stood up there from its own figure (coop/body.js)
  let shM = null;
  A.shadowMat = () => shM || (shM = new THREE.MeshStandardMaterial({ color: 0x17131f, emissive: 0x2c2440, emissiveIntensity: 0.55, transparent: true, opacity: 0.74, roughness: 0.6 }));
  A.shadowAt = (i, n) => (n === 2 ? [(i ? 1 : -1) * 1.6, 0.4] : [(i - (n - 1) / 2) * 1.6, i === (n - 1) / 2 ? 1.2 : 0.4]);
  // where it stands now, by its maker's place and turn (the way from where it was gone over quickly, not at once), and its step
  A.shadowGo = function (g, pos, yaw, i, n, dt, mm) {
    const [sd, bk] = A.shadowAt(i, n), sx = Math.sin(yaw), cx = Math.cos(yaw), x0 = g.position.x, z0 = g.position.z;
    const to = V(pos.x + cx * sd + sx * bk, pos.y, pos.z - sx * sd + cx * bk);
    if (!g._at || g.position.distanceToSquared(to) > 144) { g._at = true; g.position.copy(to); } else g.position.lerp(to, Math.min(1, dt * 12 || 1));
    g.rotation.y = yaw + Math.PI;
    if (G.avatar.shadeStep) G.avatar.shadeStep(g, dt || 0, dt > 0 ? Math.min(9, Math.hypot(g.position.x - x0, g.position.z - z0) / dt) : 0, mm);
  };
  // one of them does as its maker does: a round to pt, or a blow
  A.shadowAct = function (g, isMelee, pt, id) {
    if (g._sh) { if (isMelee) g._sh.sw = 1; else g._sh.kick = 1; }
    if (isMelee) { if (G.weapons.remoteSwingTrail) G.weapons.remoteSwingTrail(g.position, g.rotation.y - Math.PI, id); return; }
    const y = g.rotation.y, from = g.position.clone().add(V(Math.sin(y) * 0.75, 1.36, Math.cos(y) * 0.75));
    G.fx.tracer(from, pt, 0xb4aeb8, 0.025, 0.12); G.fx.sparks(from, null, 2, 0xcfc6da, 2.5);
  };
  // what your own hold: the very gun or blade in your hands, built once for all of them, in their dark. (A team-mate's are copied with what
  // it holds: coop/body.js; your own body holds nothing but a small block, for its shadow on the ground)
  const shadowArm = (S) => {
    const W = G.weapons, mm = !!P.meleeMode, w = mm ? P.melee : P.weapon, key = w ? (mm ? 'm:' : 'g:') + w.id + ':' + (w.ver || 0) : '';
    if (S.arm === key) return; S.arm = key;
    let m = null; try { m = !w || w.id === 'fists' ? null : mm ? W.meleeDisplayModel(w.def) : W.displayModel(w.def, w.atts); } catch (e) { m = null; }
    if (m) m.traverse((o) => { if (o.isSprite || o.isPoints || o.isLight) o.visible = false; else if (o.isMesh) { o.material = A.shadowMat(); o.castShadow = o.receiveShadow = false; o.raycast = () => {}; } });
    if (m && mm) G.avatar.unturnBlade(m);
    S.list.forEach((s, i) => {
      const q = s.g._sh; if (!q || !q.hold) return;
      if (s.arm) q.hold.remove(s.arm); s.arm = null; if (!m) return;
      const c = i ? m.clone(true) : m, h = (s.arm = new THREE.Group()); h.add(c); q.hold.add(h); if (q.gun) { q.gun.visible = false; q.gun = null; }
      // (the hand's -y runs along the forearm: the barrel along it, the top of the gun up; a blade as your own body holds it, avatar.js AV.holdMelee)
      if (mm) { h.rotation.set(Math.PI, 0, 0); h.scale.setScalar(0.9); } else { c.rotation.set(0, 0, 0); c.position.set(0, 0, 0); h.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(-1, 0, 0), V(0, 0, 1), V(0, 1, 0))); }
      if (!mm) G.avatar.unturn(h);
    });
  };
  A.shadows = null;
  A.shadowEnd = function () { if (!A.shadows) return; for (const s of A.shadows.list) { G.scene.remove(s.g); G.fx.smoke(s.g.position, 6, 0.8, 0x1c1a1e, 0.5, 1); } A.shadows = null; };
  A.shadowTick = function (dt) {
    const S = A.shadows; if (!S) return;
    S.t -= dt; if (S.t <= 0 || S.area !== G.game.area || P.dead) return A.shadowEnd();
    shadowArm(S);
    S.list.forEach((s, i) => { if (s.g.parent !== G.scene) G.scene.add(s.g); A.shadowGo(s.g, P.pos, P.yaw, i, S.list.length, dt, !!P.meleeMode); });
  };
  // the shadows copy a shot / a blow: from where each one stands, at what you are aiming at
  // (dmg: the whole of yours, of which each does its share; fall: what the way to the foe leaves of a shot, as it does of yours; max: how
  // far it goes at all, a flamethrower's breath)
  A.shadowCopy = function (dmg, isMelee, fall, max) {
    const S = A.shadows; if (!S || !(dmg > 0)) return;
    const a = A.aim(isMelee ? 4 : 80), acts = [];
    for (const [i, s] of S.list.entries()) {
      const from = s.g.position.clone().add(V(0, 1.3, 0));
      let e = a.e;
      // (a blow, as your own: the nearest foe it can reach - not one through a wall, a stone wall set down, a partition)
      if (isMelee) { e = null; let bd = 3.2; for (const o of G.enemies.inRadius(s.g.position, 3.2)) { if (!o.alive || o.ally) continue; const d = o.pos.distanceTo(s.g.position); if (d < bd && G.world.los(from, o.centerPos())) { bd = d; e = o; } } }
      const pt = e && e.alive ? e.centerPos() : a.point.clone();
      if (max) { const L = from.distanceTo(pt); if (L > max) { if (!e || L > max + (e.radius || 0)) e = null; pt.sub(from).multiplyScalar(max / L).add(from); } }
      A.shadowAct(s.g, isMelee, pt, isMelee && P.melee ? P.melee.id : ''); acts.push([i, pt]);
      if (!e || !e.alive) continue;
      C.damageEnemy(e, dmg * S.k * (fall && !e.noFalloff ? fall(from.distanceTo(e.centerPos())) : 1), { src: isMelee ? 'melee' : 'bullet', proc: true, noMarker: true, noWear: true });
    }
    if (A.onShadow) A.onShadow(isMelee, acts); // (told to whoever else sees them)
  };
  // ---- what is left of the waits, written down and put back ----
  // The skills' (with their charges and the top of them), the grapple's and the pile driver's go with what the player carries (game.js
  // playerSnap). Put back wherever a run is gone on with - where it was left, from its area's entrance, by one whose line was cut -, not by
  // a soul lantern's restart (GM.revive: fresh). gone: s the run went on for meanwhile, taken off as they would have run down
  A.cdKeep = () => P.skills.map((s) => (s ? { cd: s.cd, charges: s.charges, max: s.maxCharges || 0 } : null));
  A.cdBack = function (d, gone) {
    const g = Math.max(0, gone || 0);
    // (the charges' top as saved with them: A.update moves the count by how much the top changed, and a slot made anew starts at the
    // skill's own top. A save from before this has none: its count is held to the slot's top)
    (d.skillCd || []).forEach((c, i) => {
      const s = P.skills[i]; if (!s || !c) return;
      s.cd = c.cd; if (c.max) s.maxCharges = c.max; s.charges = c.max || !s.maxCharges ? c.charges : Math.min(c.charges, s.maxCharges); s.maxCd = A.cdOf(s);
      for (let t = g; t > 0 && s.cd > 0;) {
        if (s.cd > t) { s.cd -= t; break; }
        t -= s.cd; s.cd = 0;
        if (s.maxCharges && s.charges < s.maxCharges && ++s.charges < s.maxCharges) s.cd = s.maxCd;
      }
    });
    P.grappleCd = Math.max(0, (d.grappleCd || 0) - g); P.pileCd = Math.max(0, (d.pileCd || 0) - g);
  };
  A.update = function (dt) {
    A.tickTasks(dt);
    A.updateUltAuras && A.updateUltAuras(dt);
    A.riftTick(dt); A.shadowTick(dt);
    if (P.temps && P.temps.has('ult_godfall')) for (const sk of P.skills) if (sk && !(sk.def && sk.def.ult) && sk.cd > 0) sk.cd = 0; // (神降ろし: no cooldowns)
    A.tickUseCut();
    A.tickUseQueue();
    if (P.skills.length < 1 + P.maxSkills()) P.fitSkills(); // (a kit or a save that laid out fewer slots: padded with empty ones)
    for (let i = 0; i < P.skills.length; i++) {
      const sk = P.skills[i]; if (!sk) continue;
      // charges: the skill's own + 予備充電 (charge skills only) + this skill's charge augments
      { const base = sk.def.p.charges || 0, ex = A.skm(sk.id).charges + (base && !sk.def.ult ? P.stats.skillCharges || 0 : 0), mc = base ? base + ex : ex ? 1 + ex : 0;
        if (mc !== sk.maxCharges) { if (!sk.maxCharges) sk.charges = sk.cd > 0 ? mc - 1 : mc; else sk.charges = Math.max(0, sk.charges + mc - sk.maxCharges); sk.maxCharges = mc; } }
      // (a charge skill whose cooldown something set to 0 while charges were missing keeps refilling)
      if (sk.cd > 0 || (sk.maxCharges && sk.charges < sk.maxCharges)) {
        if (!(A.lasting(sk) > 0)) sk.cd -= dt;
        if (sk.cd <= 0) {
          if (sk.maxCharges) { sk.charges = Math.min(sk.maxCharges, sk.charges + 1); if (sk.charges < sk.maxCharges) sk.cd = A.cdOf(sk); else sk.cd = 0; }
          else sk.cd = 0;
          if (A.isUlt(sk)) { G.sfx.ultReady ? G.sfx.ultReady() : G.sfx.ui('rare'); G.ui.toast(`⚡ アルティメット準備完了 — ${sk.def.icon} ${sk.def.name}（${G.input.skillKey(0)}）`, 'good'); }
          else G.sfx.ui('ready');
          G.ui.abilityFlash(sk);
        }
      }
      if (I.hit('skill' + (i + 1))) A.key(sk, i);
    }
    // consumables
    if (!P.duelLock) { A.updateItemKeys(dt); G.GrenHold.update(dt); } // a duel (duel.js) seals items and throwables
    // ongoing effects
    if (P.leap) {
      P.leap.t += dt;
      if (P.leap.t > 0.25 && P.grounded) {
        const pos = P.pos.clone(); pos.y += 0.3;
        C.explode(pos, P.leap.r, P.leap.dmg, { src: 'skill', sk: P.leap.sk, color: P.leap.sk === 'flight' ? 0xffd0a0 : 0xbfd8ff, knock: 10 });
        G.vfx.nova(P.pos.clone(), P.leap.r * (1 + (P.stats.explosionRadius || 0)), 0.12, { style: P.leap.sk === 'flight' ? 'gold' : 'emp', dome: false }); G.sfx.zap(pos);
        P.leap = null;
      } else if (P.leap.t > (P.leap.maxT || 4)) P.leap = null;
    }
    if (P.glideT > 0) { P.glideT -= dt; if (!P.grounded && P.vel.y < -2.2 && I.down('jump')) P.vel.y = -2.2; }
    if (P.lunge) {
      const L = P.lunge; L.t += dt;
      const k = Math.min(1, L.t / 0.16);
      if (L.via) { if (k < 0.5) P.pos.lerpVectors(L.from, L.via, k * 2); else P.pos.lerpVectors(L.via, L.to, k * 2 - 1); } // (up, then across)
      else P.pos.lerpVectors(L.from, L.to, k);
      P.vel.set(0, 0, 0);
      if (k >= 1) {
        // (something come into the way since, a door shut: as far as there is room now)
        if (!G.world.bodyFree(P.pos, P.hw, P.height)) { const o = L.via || L.from; P.pos.copy(A.bodyWay(o, L.to.clone().sub(o), o.distanceTo(L.to)).pos); }
        if (L.e.alive) {
          const d = C.damageEnemy(L.e, L.dmg, { src: 'skill', sk: L.sk, head: false, forceCrit: false, pos: L.e.centerPos() }); C.leech(d * (L.vamp || 0.05), false, L.big); G.fx.blood(L.e.centerPos(), null, L.e.bloodColor, 20);
          G.vfx.slash(L.e.centerPos(), L.e.pos.clone().sub(L.from).setY(0).normalize(), 1.9, 2.4, 0xff3050, { tilt: 0.7, dur: 0.14 });
          if (L.cleave) { G.vfx.nova(L.e.pos.clone(), 4, 0.12, { style: 'blood', dome: false }); for (const e of G.enemies.inRadius(L.e.pos, 4)) if (e !== L.e) C.damageEnemy(e, L.dmg * 0.6, { src: 'skill', sk: L.sk }); }
          if (L.reset && !L.e.alive && L.slot) { L.slot.cd = 0; G.ui.toastSmall('🔁 連撃：クールタイムリセット'); }
        }
        G.sfx.melee(true); P.addShake(0.4);
        P.lunge = null;
      }
    }
    for (const w of C.walls) { w.t -= dt; if (w.tick) w.tick(dt); }
    for (let i = C.walls.length - 1; i >= 0; i--) if (C.walls[i].t <= 0) { C.walls[i].remove(); C.walls.splice(i, 1); }
  };

  // the way a body is put along (ブリンク, 踏み込み, 巻き戻し): world.js sweepBody, held by the area's bounds as the player's step is - it
  // ends where the body last had room on the way, never past a wall, a ceiling, a floor, a closed door or a veil it may not pass
  A.bodyWay = (from, dir, dist) => G.world.sweepBody(from, dir, dist, P.hw, P.height, { inBounds: P.inBounds ? (x, y, z) => P.inBounds(x, y, z) : null });
  function aim(range, wantEnemy) {
    const o = P.eyePos(), d = P.forward();
    const wh = G.world.raycast(o, d, range);
    let e = null;
    const eh = G.enemies.raycast(o, d, wh ? wh.t : range, 0.6);
    if (eh) e = eh.e;
    if (!e && wantEnemy) {
      // soft lock: closest enemy to crosshair within 12 degrees
      let best = null, bd = Math.cos(THREE.MathUtils.degToRad(12));
      for (const en of G.enemies.inRadius(o, range)) {
        const to = en.centerPos().sub(o); const l = to.length(); to.divideScalar(l);
        const dot = to.dot(d);
        if (dot > bd && G.world.los(o, en.centerPos())) { bd = dot; best = en; }
      }
      e = best;
    }
    let point;
    if (e) point = e.pos.clone();
    else if (wh) point = wh.point.clone();
    else point = o.clone().addScaledVector(d, range);
    // project point to floor
    const fl = G.world.floorBelow(point.x, point.y + 0.3, point.z);
    const floorPt = V(point.x, fl > -50 ? fl : point.y, point.z);
    return { o, d, wh, e, point, floorPt };
  }
  A.aim = aim;
  // A thrown thing sent off along the line of the sights from the eye itself: it goes where they are at any distance, on through all it
  // pierces, drawn off by no foe beside them. Only its drawing starts at the hand (combat.js, vis)
  function sightShot(pr, hand) {
    const p = C.spawnProjectile(Object.assign(pr, { pos: P.eyePos() }));
    if (p && p.mesh && !p.vis) { p.vis = { off: hand.clone().sub(p.pos), T: 0.12, s0: 1 }; p.mesh.position.add(p.vis.off); }
    return p;
  }

  // What the step a held skill was let go at is worth to its cast (skillcast.js SC.worth): lv, n its step from 0 (0..3), i the same but
  // no more than 2 (what the cast has in threes), k its strength, t the time of a stun or a freeze, up what of its numbers grows. ONE: a skill just pressed. A.chg: while a cast goes off, its own
  A.ONE = { lv: 1, n: 0, i: 0, k: 1, t: 1, up: null };
  A.chg = null;
  A.chgOf = (id) => (A.chg && A.chg.id === id ? A.chg : A.ONE);
  A.full = (id) => A.chgOf(id).i >= 2;   // (asked in the cast itself: held to the last step, or past it)
  // a skill's key pressed (skillcast.js has its own way for those that are held or placed)
  A.key = (sk) => A.cast(sk);
  // o: { chg, place } from skillcast.js; left out, it goes off as a short press does, where you aim
  A.cast = function (sk, o) {
    if (!sk || P.dead) return;
    if (P.rewinding) { G.sfx.ui('deny'); G.ui.abilityDeny(sk); return; } // (巻き戻し's way back under way: rewind.js)
    if (P.liftLock || P.duelLock) { G.sfx.ui('deny'); G.ui.abilityDeny(sk); return; } // held up by the last guardian's gravity reversal (bosses6.js) / in a duel (duel.js)
    if (!A.ready(sk)) { G.sfx.ui('deny'); G.ui.abilityDeny(sk); return; }
    if (A.MOVE_SK.has(sk.id)) P.cutUse();
    if (A.isUlt(sk)) return A.castUlt(sk, o);
    const id = sk.id, CA = G.CastAnim, chg = (o && o.chg) || null, place = o && o.place;
    if (CA && CA.pending(id)) return;   // (its throw is being swung: it goes off as the hand comes through)
    const run = () => { const prev = C.curSk; C.curSk = id; A.chg = chg; try { castSkill(sk, place); } finally { C.curSk = prev; A.chg = null; } };
    // a throw holds its effect back until the hand is swung through (at most CA.MAX_DELAY s: castanim.js)
    if (CA && CA.hold(id, run)) return;
    run();
  };
  // A skill readied first and set down after (石壁: wallaim.js) goes off here, at place (A.wallSpot), with no readying. Without place,
  // where you aim now (for the tools and tests: one call for both steps). true when it went off
  A.castNow = function (sk, place) {
    if (!sk || P.dead || P.rewinding || !A.ready(sk)) return false;
    const prev = C.curSk; C.curSk = sk.id; A.lastCastOk = false;
    try { castSkill(sk, place); } finally { C.curSk = prev; }
    return !!A.lastCastOk;
  };
  // range / duration augments (all skills + this skill's own) scale the skill's numbers
  // 石壁: a slab of stone across the way you face, at whatever angle that is. The world's solids are boxes along the axes, so a slab
  // askew is a row of short ones along its line (one box where it lies along an axis); what is drawn is the one slab, turned.
  // (cx, y0, cz): the middle of its foot; (ux, uz): the way it runs; hw, ht: half its length and thickness; h: its height.
  // WALL_WARN s before it goes it shudders and sheds grit, in beats that come faster. o.net: one another player set down (co-op) - its
  // place is not tested again and it makes no sound of its own. Returns the wall (in C.walls), or null where there is no room for it
  const WALL_WARN = 2.5;
  // the boxes a slab stands on, along its line ([x0, z0, x1, z1] each)
  function wallBoxes(cx, cz, ux, uz, hw, ht) {
    const boxes = [];
    if (Math.abs(ux) < 0.02 || Math.abs(uz) < 0.02) { const ax = Math.abs(ux) > Math.abs(uz); boxes.push([cx - (ax ? hw : ht), cz - (ax ? ht : hw), cx + (ax ? hw : ht), cz + (ax ? ht : hw)]); }
    else {
      const n = Math.ceil(2 * hw / 0.25), st = 2 * hw / n, ex = Math.abs(ux) * st / 2 + Math.abs(uz) * ht, ez = Math.abs(uz) * st / 2 + Math.abs(ux) * ht;
      for (let i = 0; i < n; i++) { const s = -hw + st * (i + 0.5), x = cx + ux * s, z = cz + uz * s; boxes.push([x - ex, z - ez, x + ex, z + ez]); }
    }
    return boxes;
  }
  // is there room for a slab there (the world's solids only, as ever: a foe in the way does not stop it)? ignore: a wall of ours that
  // goes as this one comes (one of your own at a time) - it is not in the way
  A.wallFits = function (cx, y0, cz, ux, uz, hw, ht, h, ignore) {
    const w = G.world, off = ignore && ignore.cols ? ignore.cols.filter((c) => c.alive !== false) : [];
    for (const c of off) c.alive = false;
    try { for (const b of wallBoxes(cx, cz, ux, uz, hw, ht)) if (!w.boxFree(b[0], y0 + 0.05, b[1], b[2], y0 + h, b[3])) return false; return true; }
    finally { for (const c of off) c.alive = true; }
  };
  // You where another player's slab comes up (they set it down over you): put aside as it rises, to the nearest place there is room for you
  // on the floor you are on, with nothing on the way to it. Between it and a wall there was none, and you stood in it till it was gone
  // (2026-12-26). { p: that place, t: s to get there }; null: you are not in it, or there is no such place
  function asideOf(cols) {
    const w = G.world, p = P.pos, q = V(), d = V(), o = { inBounds: (x, y, z) => P.inBounds(x, y, z) };
    if (P.dead || !p || !w.sweepBody || !cols.some((c) => p.x + P.hw > c.x0 && p.x - P.hw < c.x1 && p.z + P.hw > c.z0 && p.z - P.hw < c.z1 && p.y + P.height > c.y0 && p.y < c.y1 - 0.05)) return null;
    for (let r = 0.1; r <= 3; r += 0.1) for (let i = 0; i < 16; i++) {
      d.set(Math.sin(i * Math.PI / 8), 0, Math.cos(i * Math.PI / 8)); q.copy(p).addScaledVector(d, r);
      if (!P.inBounds(q.x, q.y, q.z) || !w.bodyFree(q, P.hw, P.height)) continue;
      for (const c of cols) c.alive = false;
      const g = w.sweepBody(p, d, r, P.hw - 0.03, P.height - 0.05, o), f = w.groundAt(g.pos, P.hw, 8);
      for (const c of cols) c.alive = true;
      if (!g.stopped && f > p.y - (P.grounded ? 0.7 : 8) && w.bodyFree(g.pos, P.hw, P.height)) return { p: g.pos, t: Math.max(0.15, r / 12) };
    }
    return null;
  }
  A.stoneWall = function (cx, y0, cz, ux, uz, hw, ht, h, dur, o) {
    const w = G.world, net = !!(o && o.net), boxes = wallBoxes(cx, cz, ux, uz, hw, ht);
    if (!net && !A.wallFits(cx, y0, cz, ux, uz, hw, ht, h, o && o.replace)) return null;
    const cols = boxes.map((b) => Object.assign(w.addCollider(b[0], y0, b[1], b[2], y0 + h, b[3], { surf: 'stone' }), { temp: true }));   // (temp: it will be gone, combat.js reopen)
    let aside = asideOf(cols); if (aside) for (const c of cols) c.alive = false;   // (no solid to you till you are out of it)
    const mesh = new THREE.Mesh(G.Props.PG.box, w.mats.block);
    mesh.scale.set(hw * 2, h, ht * 2); mesh.rotation.y = Math.atan2(-uz, ux); mesh.position.set(cx, y0 + h / 2, cz); mesh.castShadow = true; mesh.receiveShadow = true;
    G.scene.add(mesh); G.vfx.rise(mesh, h, y0, 0.18);
    G.fx.dust(V(cx, y0, cz), V(0, 1, 0), 0x8a8070, 12);
    let beat = 0, said = 0;
    const wall = { t: dur, wall: [cx, y0, cz, ux, uz, hw, ht, h], cols, zones: [],
      tick(dt) {
        if (aside) {
          const k = Math.min(1, dt / Math.max(dt, aside.t)), q = aside.p; aside.t -= dt;
          if (P.dead || Math.hypot(q.x - P.pos.x, q.z - P.pos.z) > 3.2) aside.t = 0; else { P.pos.x += (q.x - P.pos.x) * k; P.pos.z += (q.z - P.pos.z) * k; P.vel.x = P.vel.z = 0; }
          if (!(aside.t > 0)) { aside = null; for (const c of cols) c.alive = true; }
        }
        if (this.t > WALL_WARN || this.t <= 0) return;
        const k = 1 - this.t / WALL_WARN, j = 0.014 + 0.036 * k;
        mesh.position.set(cx + (Math.random() - 0.5) * j, y0 + h / 2, cz + (Math.random() - 0.5) * j);
        if (!net && (said === 0 || (said === 1 && this.t < 1))) { said++; G.sfx.stoneGrind(V(cx, y0, cz), said === 1 ? 0.5 : 0.9); }
        beat -= dt; if (beat > 0) return;
        beat = 0.5 - 0.36 * k;
        const s = (Math.random() * 2 - 1) * hw, x = cx + ux * s, z = cz + uz * s;
        G.fx.debris(V(x, y0 + h * (0.45 + Math.random() * 0.55), z), w.mats.block, 2 + Math.round(3 * k), 0.11, 2);
        G.fx.dust(V(x, y0 + h, z), V(0, -1, 0), 0x8a8070, 2 + Math.round(4 * k));
      },
      remove(gone) { aside = null; for (const c of cols) c.alive = false; G.scene.remove(mesh); if (gone) return; G.fx.debris(V(cx, y0 + 1, cz), w.mats.block, 10, 0.3, 4); if (!net) G.sfx.breakObj(V(cx, y0, cz), 'stone'); } };
    C.walls.push(wall);
    return wall;
  };
  // A wall taken down before its time (one of your own put up again elsewhere): it crumbles as it does when its time is up, and the
  // fields that came with it (棘の壁, 癒しの壁) go with it
  A.dropWall = function (wl) {
    const i = C.walls.indexOf(wl); if (i < 0) return;
    C.walls.splice(i, 1); wl.remove();
    for (const z of wl.zones || []) { const j = C.zones.indexOf(z); if (j >= 0) { C.zones.splice(j, 1); G.vfx.zoneEnd(z); } }
  };
  // ---- 石壁: where it would stand. Its key readies it (wallaim.js), its preview stands on the floor where you aim, WALL_REACH m at the
  // most; fire sets it down there. rot 0: across the way you face; 1: along it. A wall of your own already standing is taken down as
  // the new one goes up (one at a time), so it is not counted as in the way. { x, y, z, ux, uz, hw, ht, h, ok }
  A.WALL_REACH = 8;
  A.wallDims = (sk) => { const m = A.skm((sk && sk.id) || 'barrier'); return { hw: 1.9 * (m.x_wide ? 1.6 : 1), ht: 0.3, h: 3.0 * (m.x_wide ? 1.3 : 1) }; };
  A.ownWallNow = () => (A.ownWall && C.walls.includes(A.ownWall) ? A.ownWall : null);
  A.wallSpot = function (sk, rot) {
    const d = A.wallDims(sk), R = A.WALL_REACH;
    const eye = P.eyePos(), dir = P.forward();
    const f = V(dir.x, 0, dir.z); if (f.lengthSq() < 1e-6) f.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); f.normalize();
    const ux = rot ? f.x : -f.z, uz = rot ? f.z : f.x;
    // (how far the slab reaches from its middle along the way you face, and how near it may come: clear of your body)
    const ext = Math.abs(ux * f.x + uz * f.z) * d.hw + Math.abs(ux * f.z - uz * f.x) * d.ht, near = ext + (P.hw || 0.35) + 0.25;
    const hd = Math.hypot(dir.x, dir.z), wh = G.world.raycast(eye, dir, Math.min(40, R / Math.max(0.2, hd) + 0.5));
    let dist = R, probe = P.pos.y + 1.2;
    // (a ceiling met, as the sky: WALL_REACH m off along the floor)
    if (wh && !(wh.normal && wh.normal.y < -0.5)) {
      const n = wh.normal, flat = !!(n && n.y > 0.6);
      dist = (wh.point.x - P.pos.x) * f.x + (wh.point.z - P.pos.z) * f.z;
      // (met a wall, a pillar: it stands just short of it, not in it)
      if (!flat) dist -= ext + 0.06;
      probe = flat ? wh.point.y + 0.3 : Math.min(wh.point.y, P.pos.y + 1.2) + 0.3;
    }
    dist = Math.max(near, Math.min(R, dist));
    const x = P.pos.x + f.x * dist, z = P.pos.z + f.z * dist;
    const fl = G.world.floorBelow(x, probe, z), y = fl > -50 ? fl : P.pos.y;
    const ok = fl > -50 && A.wallFits(x, y, z, ux, uz, d.hw, d.ht, d.h, A.ownWallNow());
    return { x, y, z, ux, uz, hw: d.hw, ht: d.ht, h: d.h, ok };
  };
  // 流星群, 隕石雨: where the stones beside the first one fall, in parts of its reach each way ([-1..1, -1..1] each). Drawn for the cast to
  // come, so that they fall where the floor showed them while it was in hand (put away and taken up again, the same); take: this is that cast
  const falls = new WeakMap();
  A.fallPlan = function (sk, n, take) {
    let L = falls.get(sk); if (!L || L.length !== n) falls.set(sk, (L = Array.from({ length: n }, () => [U.rand(-1, 1), U.rand(-1, 1)])));
    if (take) falls.delete(sk);
    return L;
  };
  A.HEAL_REACH = 8;
  A.scaleP = function (sk, bare) {
    const p = Object.assign({}, sk.def.p), L = bare ? (sk && sk.lv) || 0 : A.totalLv(sk);
    if (!bare) {
      const st = P.stats, m = A.skm(sk.id), ult = A.isUlt(sk);
      const rk = 1 + (ult ? 0 : st.skillRad || 0) + m.area, dk = 1 + (ult ? st.ultDur || 0 : st.skillDur || 0) + m.dur;
      for (const k of ['r', 'len', 'range', 'w']) if (p[k]) p[k] *= rk;
      if (p.dur) p.dur *= dk;
    }
    if (!p.dmg && !p.dps && p.range) p.range *= 1 + 0.04 * L; // a pure-utility jump goes farther
    { const up = bare ? null : A.chgOf(sk.id).up, i = A.chgOf(sk.id).n; if (up && i) for (const k in up) { const u = up[k]; if (p[k] !== undefined) p[k] = u[0] === '+' ? p[k] + u[i + 1] : p[k] * u[i]; } } // (held to a step: skillcast.js)
    if (sk.id === 'barrier' || sk.id === 'ult_timestop') p.dur *= 1 + 0.04 * L; // (the only two whose level stretches the time; every other duration stays as it is)
    return p;
  };
  // ブリンク: where the body ends (what its key held shows too: skillcast_b.js). How far: up to what the view meets from the eye (bars and
  // the rock round an area too), short of it; the body is then put along the view as far as that, and only as far as it has room on the
  // way (A.bodyWay): met on the way, a floor or a ceiling is gone along, a stair climbed
  A.blinkTo = function (range) {
    const d = P.forward(); d.y = U.clamp(d.y, -0.3, 0.5); d.normalize();
    const wh = G.world.raycast(P.pos.clone().add(V(0, P.eyeH || 1.62, 0)), d, range, { ghost: true, bars: true });
    return A.bodyWay(P.pos.clone(), d, wh ? Math.max(0, wh.t - 0.7) : range).pos;
  };
  // 雷落とし: the speed it is leapt off with
  A.leapVel = function (sk) { const f = P.forward(), k = A.skm(sk.id).x_far ? 1.4 : 1; f.y = 0; f.normalize(); return V(f.x * 16 * k, 11, f.z * 16 * k); };
  // 地雷散布: how many, and how far off the way you face each is thrown (rad)
  A.mineFan = function (sk, p) { const n = p.n + (A.skm(sk.id).x_more ? 3 : 0), o = []; for (let i = 0; i < n; i++) o.push((i - (n - 1) / 2) * 0.25 * 5 / n * 1.2); return o; };
  // デコイ: where it stands, and with 双子の幻 where the second does: C.DECOY.twin to the right of it (to the left, where there is more room
  // there), short of a wall and on a floor
  A.decoyAt = function (at, twin) {
    if (!twin) return [at];
    const f = P.forward(), far = C.DECOY.twin; f.y = 0; if (f.lengthSq() < 1e-6) f.set(0, 0, -1); f.normalize();
    let best = null, bl = 0;
    for (const s of [1, -1]) {
      const d = V(-f.z * s, 0, f.x * s), wh = G.world.raycast(at.clone().add(V(0, 1, 0)), d, far + 0.6, { ghost: true, bars: true });
      for (let l = wh ? Math.min(far, wh.t - 0.6) : far; l > bl + 0.5; l -= 1) {
        const x = at.x + d.x * l, z = at.z + d.z * l, y = G.world.floorBelow(x, at.y + 1.2, z);
        if (y > at.y - 3) { best = V(x, y, z); bl = l; break; }
      }
      if (bl > far * 0.75) break;
    }
    return [at, best || at.clone()];
  };
  // (thrown up at 4 m/s and falling at 18: the speed that brings it from a down onto b)
  A.lobOnto = function (a, b) { const g = 18 * G.gravK(), T = (4 + Math.sqrt(Math.max(0, 16 + 2 * g * (a.y - b.y)))) / g; return V((b.x - a.x) / T, 4, (b.z - a.z) / T); };
  function castSkill(sk, place) {
    if (A.MOVE_SK.has(sk.id)) P.endMantle();
    const p = A.scaleP(sk), m = A.skm(sk.id), ch = A.chgOf(sk.id), ult = A.isUlt(sk);
    // (a reach or a time written here and not in the skill's own numbers, p: it grows with the same boons, as scaleP has it)
    const wide = m.area + (ult ? 0 : P.stats.skillRad || 0), long = m.dur + (ult ? P.stats.ultDur || 0 : P.stats.skillDur || 0);
    const sc = (v) => v * A.power(sk) * ch.k;
    const ek = A.effK(sk), tmp = (a, d, s, i, l) => C.temp(a, d, A.effStats(sk, s), i, l);
    const id = sk.id;
    let ok = true;
    const handFx = (col) => { const h = P.handPos(); G.fx.sparks(h, null, 8, col || 0xffd8a0, 3); };
    // fan of projectiles for the "triple" augments
    const fan = (n) => (n ? [0, -0.18, 0.18] : [0]);
    switch (id) {
      case 'groundpound': {
        // a shock runs out over the floor (a fan of ±66°, a full ring with 全周) and hits each foe as its front reaches him; rock bursts up along it
        const f = P.forward(); f.y = 0; f.normalize();
        const c = P.pos.clone(), dur = 0.3, lift = m.x_heave && A.full(id) ? A.fullB.heave(sc(p.dmg)) : null; // (せり上がり: skillfull_b.js)
        if (m.x_full) G.vfx.nova(c, p.r, dur, { style: 'shock', dome: false }); else G.vfx.fan(c, f, p.r, Math.acos(0.4), dur, { near: 0.5, col: 0xe8c890 });
        A.radial(c, p.r, dur, (e) => { const to = e.pos.clone().sub(c).setY(0).normalize(); const got = C.damageEnemy(e, sc(p.dmg), { src: 'skill', knock: 10, dir: to.clone().setY(0.5) }); C.stun(e, m.x_stun ? 2 : 0.8); if (lift && got > 0) lift(e); },
          (e) => { if (m.x_full) return true; const to = e.pos.clone().sub(c).setY(0); const l = to.length(); return !(l > 0.5 && to.divideScalar(l).dot(f) < 0.4); });
        const dirs = m.x_full ? [0, 1, 2, 3, 4, 5, 6, 7].map((k) => f.clone().applyAxisAngle(V(0, 1, 0), k * Math.PI / 4)) : [f, f.clone().applyAxisAngle(V(0, 1, 0), 0.5), f.clone().applyAxisAngle(V(0, 1, 0), -0.5)];
        for (const df of dirs) for (let i = 1; i <= 10; i++) { const d = i * p.r / 10, pt = c.clone().addScaledVector(df, d); const fl = G.world.floorBelow(pt.x, pt.y + 1.5, pt.z); if (fl > -50) pt.y = fl; G.vfx.spikes([pt], { kind: 'rock', r: 0.7, h: 0.7 + 0.5 * (1 - i / 10), n: 2, dur: 0.45, delay: G.vfx.novaTime(d, p.r, dur) }); }
        P.pileCd = Math.max(0, (P.pileCd || 0) - (m.x_pile ? 5 : 2));
        G.sfx.explosion(P.pos, 0.8); P.addShake(0.4);
        break;
      }
      case 'anchorstorm': {
        const list = G.enemies.inRadius(P.pos, p.r).filter((e) => !C.unmoved(e) && G.world.los(P.chestPos(), e.centerPos())).slice(0, p.n + (m.x_more ? 4 : 0));
        if (!list.length) { G.ui.toastSmall('⛓️ 対象がいない'); ok = false; break; }
        // (e.haul: a rival, whose own page moves it)
        for (const e of list) { if (e.haul) e.haul(e.radius + 1.2, 24); else C.reel(e, e.radius + 1.2, 24); C.stun(e, 1.6); C.damageEnemy(e, sc(30), { src: 'skill' }); }
        A.chainsTo(list, m.x_slam ? () => C.explode(P.pos.clone().add(V(0, 1, 0)), 4, sc(100), { src: 'skill', color: 0xc0a080 }) : null);
        if (m.x_tie && A.full(id)) A.fullC.tie(list); // (数珠つなぎ: skillfull_c.js)
        G.sfx.chain(0.6, 0.8);
        break;
      }
      case 'dash': case 'dash2': {
        const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
        const f = (I.down('forward') ? 1 : 0) - (I.down('back') ? 1 : 0), r = (I.down('right') ? 1 : 0) - (I.down('left') ? 1 : 0);
        let dx = fx * f + rx * r, dz = fz * f + rz * r; const l = Math.hypot(dx, dz);
        if (l < 0.1) { dx = fx; dz = fz; } else { dx /= l; dz /= l; }
        const from = P.pos.clone(), to = from.clone().add(V(dx * 7, 0, dz * 7));
        const dpw = p.power * (1 + 0.03 * A.totalLv(sk)); P.vel.set(dx * dpw, P.grounded ? 2.5 : Math.max(P.vel.y, 1.5), dz * dpw);
        P.grounded = false; P.invulnT = Math.max(P.invulnT || 0, 0.18); P.fovKick = 12;
        G.sfx.whoosh(0.35, 0.9);
        G.vfx.tube(from.clone().add(V(0, 1.1, 0)), to.clone().add(V(0, 1.1, 0)), id === 'dash2' ? 0.8 : 0.45, id === 'dash2' ? 0x8ac0ff : 0xd8e0e8, 0.3, { core: id === 'dash2', alpha: 0.65, speed: 9 });
        if (id === 'dash2' || m.x_hit) G.vfx.area(from.clone().lerp(to, 0.5), 5, 'shock', 0.35);
        for (let i = 0; i < 16; i++) G.fx.norm.spawn(P.pos.x, P.pos.y + 0.8, P.pos.z, -dx * U.rand(2, 6) + U.rand(-1, 1), U.rand(0, 1), -dz * U.rand(2, 6) + U.rand(-1, 1), 0.5, 0.3, 0.9, 0.7, 0.7, 0.72, 0.35, 0, 2);
        if (id === 'dash2' || m.x_hit) {
          for (const e of G.enemies.inRadius(from.clone().lerp(to, 0.5), 5)) { C.damageEnemy(e, sc(id === 'dash2' ? p.dmg : 60), { src: 'skill', knock: m.x_hit ? 10 : 0, dir: V(dx, 0.4, dz) }); if (id === 'dash2') G.fx.lightning(P.chestPos(), e.centerPos()); }
        }
        if (m.x_fire) for (let i = 0; i < 3; i++) { const pt = from.clone().lerp(to, (i + 0.5) / 3); const fl = G.world.floorBelow(pt.x, pt.y + 0.5, pt.z); if (fl > -50) pt.y = fl; C.zone(pt, 2, 3, 'fire', sc(25)); }
        if (m.x_after) C.explode(from.clone().add(V(0, 1, 0)), 4, sc(80), { src: 'skill', el: 'volt', color: 0xcfe0ff });
        G.buffs.emit('onDash', {});
        if (G.Classes && G.Classes.onDash) G.Classes.onDash(); // (全力疾走 of the 突撃兵 fills while it lasts)
        break;
      }
      case 'blink': {
        const from = P.chestPos(), fromFeet = P.pos.clone();
        P.pos.copy(A.blinkTo(p.range));
        P.vel.multiplyScalar(0.4); P.grounded = false;
        G.fx.smoke(from, 10, 0.8, 0x5a5652, 0.5, 0.8); G.fx.dust(P.pos.clone(), new THREE.Vector3(0, 1, 0), 0x7a746a, 6); // (the air it left rushing in: a puff of dust where it stood and where it is)
        G.vfx.burst(from, 1.1, 0x8a8580); G.vfx.burst(P.chestPos(), 0.9, 0x8a8580); G.vfx.tube(from, P.chestPos(), 0.35, 0xa8a4a0, 0.25, { alpha: 0.3, speed: 10, core: false });
        G.sfx.magic(P.pos); G.sfx.whoosh(0.2, 0.7);
        if (m.x_arrive) C.explode(P.pos.clone().add(V(0, 1, 0)), 4, sc(100), { src: 'skill', color: 0xc0a0ff, knock: 8 });
        if (m.x_frost) C.zone(fromFeet, 4, 4, 'frost', 0);
        P.fovKick = 14;
        break;
      }
      case 'chrono':
        G.game.slowTime(1 - Math.max(0.08, (m.x_deep ? 0.2 : p.slow) * Math.pow(0.93, A.totalLv(sk))), p.dur); // p.slow = the speed that is left; levels leave less of it
        if (m.x_self || m.x_vuln) tmp('chrono_fx', p.dur, { moveSpeed: m.x_self ? 0.2 : 0, fireRate: m.x_self ? 0.2 : 0, dmg: m.x_vuln ? 0.25 : 0 }, '⏳');
        G.vfx.nova(P.pos.clone(), 30, 0.6, { style: 'time', hk: 0.25 });
        G.sfx.magic(P.pos, 'dark'); G.sfx.rumble(0.8, 0.5); G.ui.tint('chrono', p.dur); break;
      case 'shockwave': {
        const back = m.x_vacuum && A.full(id) ? A.fullB.vacuum(P.pos.clone(), P.forward(), p.r, m.x_full ? Math.PI : Math.acos(0.35), sc(p.dmg), p.shieldMul, m.x_double ? 0.4 : 0) : null; // (真空: skillfull_b.js)
        const wave = (k) => {
          const o = P.chestPos(), c = P.pos.clone(), f = P.forward(); f.y = 0; f.normalize();
          const dur = 0.25;
          if (m.x_full) G.vfx.nova(c, p.r, dur, { style: 'shock', dome: false }); else G.vfx.fan(c, f, p.r, Math.acos(0.35), dur, { near: 2, col: 0xe8dcc0 });
          A.radial(o, p.r, dur, (e) => { const to = e.pos.clone().sub(c).setY(0).normalize(); C.damageEnemy(e, sc(p.dmg) * k, { src: 'skill', shieldMul: p.shieldMul, knock: 18 * k, dir: to.clone().setY(0.4), emp: true }); if (back) back(e); },
            (e) => { if (m.x_full) return true; const to = e.pos.clone().sub(c).setY(0); const l = to.length(); to.divideScalar(l || 1); return !(to.dot(f) < 0.35 && l > 2); });
          G.sfx.whoosh(0.4, 1.0); G.sfx.explosion(o, 0.4); P.addShake(0.3);
          G.ItemPhys.blast(c, p.r, false, m.x_full ? null : f);
        };
        wave(1);
        if (m.x_double) A.task(() => wave(1), 0.4);
        break;
      }
      case 'emp': {
        const o = P.chestPos(), dur = 0.3, burn = m.x_fuse && A.full(id); // (焼き切り: skillfull_b.js)
        G.vfx.nova(P.pos.clone(), p.r, dur, { style: 'emp' });
        const n = A.radial(o, p.r, dur, (e) => { const had = e.shield > 0, sh0 = e.shield; C.damageEnemy(e, sc(p.dmg), { src: 'skill', shieldMul: p.shieldMul, emp: true, stunK: ch.t }); if (burn) A.fullB.fuse(e, sh0); if (had) C.stun(e, 2.5 * ch.t); else if (m.x_stunall && !C.ccBoss(e)) C.stun(e, 1.2 * ch.t); });
        if (m.x_absorb && n) C.timedShield(Math.min(60, 6 * n), 8, 150);
        for (const b of G.bosses.all()) if (b.emp) b.emp(o, p.r);
        G.fx.flash(o, 0xa8d0ff, 60, 0.2, 20);
        G.sfx.zap(o); G.sfx.shieldBreak(o);
        break;
      }
      case 'chain': case 'chain2': {
        const a = aim(40 * (1 + wide), true);
        if (!a.e) { G.ui.toastSmall('⚡ 対象がいない'); ok = false; break; }
        const from = (G.CastAnim && G.CastAnim.visFrom && G.CastAnim.visFrom()) || P.handPos();   // (drawn from the finger tip that lets it go: castanim.js)
        G.fx.lightning(from, a.e.centerPos(), 0xe0ecff);
        for (let i = 0; i < ch.i; i++) G.fx.arcBolt(from, a.e.centerPos(), { col: 0xe0ecff, w: 0.1 + 0.05 * i, life: 0.2, rough: 0.3, branches: 3 });   // (held: more than one channel of it at once)
        C.damageEnemy(a.e, sc(p.dmg), { src: 'skill', shieldMul: 2 });
        const hs = C.chain(a.e, p.n - 1 + (m.x_jumps ? 3 : 0), sc(p.dmg) * 0.8, 12 * (1 + wide), { src: 'skill' });
        if (A.full(id)) { if (m.x_back) A.fullC.back(id, hs, sc(p.dmg)); if (m.x_rod) A.fullC.rod(a.e, sc(p.dmg)); } // (折り返し・避雷針: skillfull_c.js)
        G.sfx.zap(a.e.pos);
        break;
      }
      case 'firestorm': {
        const a = place && place.at ? { floorPt: place.at.clone() } : aim(40); C.zone(a.floorPt, p.r, p.dur, 'fire', sc(p.dps)); G.vfx.nova(a.floorPt.clone(), p.r, 0.3, { style: 'fire', dome: false }); G.fx.fireBurst(a.floorPt.clone(), p.r * 0.6);
        if (m.x_pull) C.zone(a.floorPt, p.r, p.dur * 0.6, 'gravity', 0);
        if (m.x_twin) C.zone(P.pos.clone(), p.r * 0.6, p.dur, 'fire', sc(p.dps) * 0.6);
        G.sfx.fire(a.floorPt, true); handFx(0xff9a40); break;
      }
      case 'frostnova': {
        const o = P.chestPos(), dur = 0.3, hit = [], hoar = m.x_hoar && A.full(id) ? A.fullB.hoar(ch.t) : null; // (霜柱: skillfull_b.js)
        G.vfx.nova(P.pos.clone(), p.r, dur, { style: 'ice' });
        A.radial(o, p.r, dur, (e) => { hit.push(e); G.Elem.wet(e, ch.t); C.damageEnemy(e, sc(p.dmg), { src: 'skill', frz: ch.t }); if (hoar) hoar(e); });
        if (m.x_shatter) A.task(() => { for (const e of hit) if (e.alive && e.st && (e.st.frozen > 0 || (G.Elem && G.Elem.laid(e) === 'ice'))) { C.damageEnemy(e, sc(p.dmg), { src: 'skill' }); G.fx.sparks(e.centerPos(), null, 10, 0xd8f0ff, 5); G.vfx.spikes([e.pos.clone()], { kind: 'ice', r: 1, h: 1.3, n: 3, dur: 0.45 }); } G.sfx.ice(P.pos); }, 1.2);
        if (m.x_armor) tmp('frost_armor', 5, { armor: 0.2 }, '🛡️');
        for (let i = 0; i < 30; i++) { const an = Math.random() * 6.28; G.fx.norm.spawn(P.pos.x, P.pos.y + 0.3, P.pos.z, Math.cos(an) * U.rand(6, 14), U.rand(0, 2), Math.sin(an) * U.rand(6, 14), 0.7, 0.3, 1.0, 0.85, 0.93, 1.0, 0.6, 0, 3); }
        G.sfx.ice(o); C.zone(P.pos.clone(), p.r * (m.x_zone ? 1 : 0.7), m.x_zone ? 8 : 3, 'frost', 0);
        break;
      }
      case 'gravity': {
        const a = place && place.at ? { floorPt: place.at.clone() } : aim(40), pt = a.floorPt.clone();
        const ck = m.x_crush ? 1.6 : 1, rk = m.x_crush ? 1.4 : 1;
        C.zone(pt, p.r, p.dur, 'gravity', 0, { onEnd: () => C.explode(pt.clone().add(V(0, 1, 0)), p.r * 0.6 * rk, sc(p.dmg) * ck, { src: 'skill', color: 0xa070ff }) });
        if (m.x_tear) C.zone(pt, p.r, p.dur, 'grasp', sc(40), { interval: 0.5 });
        G.vfx.burst(pt.clone().add(V(0, 1.5, 0)), 1.6, 0xa070ff); G.sfx.magic(pt, 'dark'); G.sfx.rumble(p.dur, 0.6);
        break;
      }
      case 'healaura': {
        // (set down where it was shown, HEAL_REACH m off at the most: skillcast_a.js. What it heals is whoever stands in it; the armour is your
        // own for as long as it lasts, wherever you stand. 巡る泉 goes with you, so it begins at your feet)
        const c = place && place.at && !m.x_follow ? place.at.clone() : P.pos.clone();
        // (巡る泉: said as the spring is made, so that the others in co-op are told it goes with you - set afterwards, theirs stayed where it was cast)
        C.zone(c, p.r, p.dur, 'heal', 0, { hps: p.hps * ek * (m.x_potent ? 1.6 : 1), interval: 0.25, follow: !!m.x_follow });
        tmp('healaura', p.dur, { armor: m.x_armor ? 0.28 : 0.16 }, '💚');
        if (m.x_purge) { P.st = {}; G.ui.toastSmall('✨ 状態異常を浄化'); }
        G.vfx.nova(c.clone(), p.r, 0.3, { style: 'heal', dome: false });
        G.sfx.heal(); break;
      }
      case 'drain': {
        let tot = 0;
        for (const e of G.enemies.inRadius(P.pos, p.r)) { tot += C.damageEnemy(e, sc(p.dmg), { src: 'skill' }); G.fx.beam(e.centerPos(), P.chestPos(), 0xc02030, [0.05, 0.07, 0.1][ch.i], 0.4); }
        if (tot <= 0) { G.ui.toastSmall('🩸 範囲内に敵がいない'); ok = false; break; }
        G.vfx.area(P.pos.clone(), p.r, 'blood', 0.6);
        const ls = tot * (m.x_heal ? 0.125 : 0.075); if (m.x_over) C.leechOver(ls, true, !!m.x_heal, 80, 150); else C.leech(ls, true, !!m.x_heal);
        if (m.x_pool && A.full(id)) A.fullC.pool(p.r, sc(p.dmg), m.x_heal ? 0.125 : 0.075, m.x_over, !!m.x_heal); // (血の池: skillfull_c.js)
        G.sfx.magic(P.pos, 'dark');
        break;
      }
      case 'turret': {
        const a = aim(6), n = m.x_twin ? 2 : 1, at = place && place.marks;
        const f = P.forward(); f.y = 0; f.normalize(); const side = V(-f.z, 0, f.x);
        for (let i = 0; i < n; i++) { const pt = at ? V(at[i][0], at[i][3], at[i][1]) : a.floorPt.clone().addScaledVector(side, n > 1 ? (i ? 1.2 : -1.2) : 0); const t = C.spawnTurret(pt, p.dur, sc(p.dmg), P.yaw + Math.PI); if (m.x_rapid && t) t.rate = 1.5; }
        break;
      }
      case 'mines': {
        const f = P.forward(); f.y = 0; f.normalize();
        // (place: where each comes down as it was shown, thrown there from where the hand is by now; null: over an edge, its way then)
        const fan = A.mineFan(sk, p), land = place && place.land;
        for (let i = 0; i < fan.length; i++) {
          const d = f.clone().applyAxisAngle(V(0, 1, 0), fan[i]), o = P.handPos();
          const pr = { kind: 'mine', pos: o, vel: land ? (land[i] ? A.lobOnto(o, land[i]) : place.way[i].clone()) : d.multiplyScalar(U.rand(7, 10)).add(V(0, 4, 0)), grav: 18, owner: 'player', dmg: sc(p.dmg), explode: 4 * (1 + wide), mine: true, info: { src: 'explosion', sk: id, cluster: m.x_cluster ? 5 : 0 } };
          C.spawnProjectile(pr);
        }
        G.sfx.throwG();
        break;
      }
      case 'sk_rift': {
        // 次元斬: a 12 m tear along the aim or across it, at chest height, where it was shown (place.cuts: skillcast_b.js); touching it erases
        // plain foes and enemy shots, elites / guardians take heavy damage
        const len = p.len * (m.x_long ? 1.5 : 1), dur = p.dur + (m.x_linger ? 3 : 0);
        const f = P.forward(), o = P.chestPos().addScaledVector(f, 1.2), shown = place && place.cuts;
        const cuts = shown ? shown.map(([a, b]) => [a.clone(), b.clone()]) : [[o.clone(), o.clone().addScaledVector(f, len)]];
        if (m.x_twin && !shown) { const side = V(-f.z, 0, f.x).normalize(), mid = o.clone().addScaledVector(f, len / 2); cuts.push([mid.clone().addScaledVector(side, -len / 2), mid.clone().addScaledVector(side, len / 2)]); }
        for (const [a, b] of cuts) G.vfx.tear(a, b, 1.1, dur); // (a tear in the air, black inside: skillfull_c.js)
        A.rifts.push({ cuts, t: dur, dmg: sc(p.dmg), hit: new Map(), area: G.game.area });
        G.sfx.magic(P.pos, 'dark'); G.sfx.whoosh(0.8, 1.6);
        break;
      }
      case 'sk_shadow': {
        // 影分身: two (three) shadows stand beside you, move with you and copy your attacks at half strength
        A.shadowEnd();
        const n = p.n + (m.x_three ? 1 : 0), dur = p.dur + (m.x_long ? 5 : 0);
        A.shadows = { list: [], t: dur, k: m.x_strong ? 0.75 : 0.5, area: G.game.area };
        for (let i = 0; i < n; i++) {
          let g = null; try { g = G.avatar.shade(A.shadowMat()); } catch (e) { g = null; }
          if (!g) { g = new THREE.Group(); const b = new THREE.Mesh(G.Props.PG.cyl8, A.shadowMat()); b.scale.set(0.26, 1.7, 0.26); b.position.y = 0.85; g.add(b); }
          g.traverse((o) => { if (o.isMesh) o.raycast = () => {}; });
          G.scene.add(g); A.shadows.list.push({ g });
        }
        A.shadowTick(0); G.fx.smoke(P.pos, 10, 1.2, 0x1c1a1e, 0.6, 1.2); G.sfx.magic(P.pos, 'dark');
        break;
      }
      case 'sk_scale': {
        const dur = p.dur + (m.x_long ? 3 : 0);
        tmp('sk_scale', dur, {}, '⚖️', '生贄');
        A.scale = { r: p.r + (m.x_wide ? 6 : 0), heal: !!m.x_heal };
        G.fx.ring(P.pos.clone().setY(P.pos.y + 0.1), A.scale.r, 0xffe090, 0.8); G.vfx.area(P.pos.clone(), A.scale.r, 'holy', dur, { follow: P, alpha: 0.5 }); G.sfx.magic(P.pos, 'holy');
        break;
      }
      case 'meteor': {
        const a = place && place.at ? { floorPt: place.at.clone() } : aim(50); const pt = a.floorPt.clone();
        const drop = (q, r, dmg, delay) => {
          const tg = G.fx.telegraph(q, r, 1.2 + delay, 0xff7020);
          // (the burning rock is a picture, its blast comes on the floor as it gets there - as 流星群 has it, ultimates.js. A shot of its own burst on
          // the roof, where there is one, and did nothing below)
          A.task(() => {
            G.vfx.meteor(q.clone().add(V(8, 30, -6)), q.clone().add(V(0, 0.9, 0)), 1.2, 1.5);
            A.task(() => {
              G.fx.endTelegraph(tg); C.explode(q.clone().setY(q.y + 0.05), r, dmg, { src: 'skill', color: 0xff7020 });
              G.vfx.nova(q.clone(), r * (1 + (P.stats.explosionRadius || 0)), 0.25, { style: 'fire', dome: false }); G.fx.debris(q.clone().add(V(0, 0.5, 0)), G.world.mats.rock, 6, 0.3, 7);
              if (m.x_crater) C.zone(q, r * 0.7, 5, 'fire', sc(30));
            }, 1.2, id);
          }, delay, id);
        };
        drop(pt, p.r, sc(p.dmg), 0);
        if (m.x_shower) A.fallPlan(sk, 3, true).forEach((f, i) => drop(pt.clone().add(V(f[0] * p.r, 0, f[1] * p.r)), p.r * 0.6, sc(p.dmg) * 0.5, 0.35 + i * 0.3));
        G.sfx.rumble(1.4, 0.8);
        break;
      }
      case 'spear': case 'icespear': case 'fireball': {
        const o = P.handPos(), d0 = P.forward();
        const kind = id === 'spear' ? 'spear' : id === 'icespear' ? 'icespear' : 'fireball';
        for (const ang of fan(m.x_triple)) {
          const d = d0.clone().applyAxisAngle(V(0, 1, 0), ang), k = 1; // (the side ones as hard as the middle one)
          const pr = { kind, vel: d.multiplyScalar(id === 'fireball' ? 40 : 65 * [1, 1.15, 1.35][ch.i]), swell: id === 'fireball' ? [1, 1.25, 1.6][ch.i] : id === 'icespear' ? [1, 1.2, 1.5][ch.i] : 1, grav: 0, owner: 'player', dmg: sc(p.dmg) * k, radius: 0.25, pierce: id === 'fireball' ? 0 : 99, life: 4, info: { src: 'skill', shieldMul: p.shieldMul || 1, knock: 6 } };
          // (氷槍 throws water with its ice: the foe freezes - element.js EL.wet; 永久凍結: a second longer)
          // (held: what it freezes stays frozen ch.t times as long, whichever of its ice and its water comes to it last)
          if (id === 'icespear') { pr.info.frz = ch.t; pr.onHitEnemy = (e) => {
            G.Elem.wet(e, ch.t); if (!m.x_deep || !e.alive || !e._elFrozen || !(e.st.frozen > 0)) return;
            e.st.frozen += 1; if (G.Elem.onNetStatus) G.Elem.onNetStatus(e);
          }; }
          if (id === 'fireball') { pr.explode = p.r; pr.info = { src: 'skill', burn: true, color: 0xff8030 }; if (m.x_napalm) pr.onDetonate = (q) => { C.explode(q.pos, q.explode, q.dmg, Object.assign({ src: 'explosion' }, q.info)); /* (an onDetonate takes the place of the blast: the fireball's own blast first, then the fire left behind) */ const g = q.pos.clone(); const fl = G.world.floorBelow(g.x, g.y + 0.5, g.z); if (fl > -50) g.y = fl; C.zone(g, p.r * 0.7, 4, 'fire', sc(28)); }; }
          const shot = sightShot(pr, o); if (A.fullA) A.fullA.shot(id, shot, m, ch, sc); /* (串刺し・氷柱・火の尾: skillfull_a.js) */
        }
        G.sfx.whoosh(0.3, 0.8); if (id === 'fireball') G.sfx.fire(o); if (id === 'icespear') G.sfx.ice(o);
        break;
      }
      case 'waterbolt': {
        // 水弾: a ball of water that bursts on what it hits and soaks everything around (element.js)
        const o = P.handPos(), d0 = P.forward();
        for (const ang of fan(m.x_triple)) {
          const d = d0.clone().applyAxisAngle(V(0, 1, 0), ang), k = 1; // (the side ones as hard as the middle one)
          sightShot({ kind: 'waterorb', vel: d.multiplyScalar(48), swell: [1, 1.25, 1.6][ch.i], grav: 0, owner: 'player', dmg: sc(p.dmg) * k, radius: 0.25, pierce: 0, life: 4, explode: p.r, info: { src: 'skill', color: 0x3f9dff, small: true }, onEnd: m.x_puddle && A.full(id) ? (q) => A.fullA.puddle(q, p.r) : undefined }, o);
        }
        G.sfx.whoosh(0.3, 1.1);
        break;
      }
      case 'whirlpool': {
        // 渦潮: a whirl of water on the floor: it soaks, hurts and draws the small ones in
        const a = place && place.at ? { floorPt: place.at.clone() } : aim(40); const pt = a.floorPt.clone();
        C.zone(pt, p.r * (m.x_wide ? 1.3 : 1), p.dur, 'whirl', sc(p.dmg), { onEnd: m.x_spout ? A.fullB.spout(sc(100)) : null }); // (水柱: skillfull_b.js)
        G.sfx.whoosh(0.8, 0.5);
        break;
      }
      case 'sk_pile': {
        // 鉄杭: an iron stake shot where you look. Where it strikes (a foe or a wall), the foe it hit and every foe within r take the
        // blow and lose their defence (防御ダウン, combat.js C.defDown)
        // (貫通杭 x_pierce: it goes through every foe on its line, each struck as the one it hits is, and the blow round about falls where
        // it stops; 縫い付け x_nail: a foe the stake itself strikes is thrown back along it - A.augD.nail)
        const o = P.handPos(); const a = aim(80, true); const tgt = a.e ? a.e.centerPos() : a.wh ? a.wh.point : a.o.clone().addScaledVector(a.d, 80);
        const d = tgt.sub(o).normalize(), dir = d.clone();
        const down = p.down + 0.25 * (m.x_deep || 0), dt0 = p.t + 4 * (m.x_linger || 0), r = p.r, dmg = sc(p.dmg), wedge = m.x_wedge && A.full(id);
        const struck = (e) => { if (m.x_nail && A.augD && e.alive) A.augD.nail(e, dir); };
        const blow = (pt, skip) => {
          { const f = G.world.floorBelow(pt.x, pt.y + 0.2, pt.z); G.vfx.nova(f > pt.y - 3 ? V(pt.x, f, pt.z) : pt.clone(), r, 0.22, { style: 'shock', dome: false }); }   // (over the floor under it, not in the air at the height it struck)
          G.fx.sparks(pt, null, 22, 0xffd8a0, 8); G.fx.debris(pt, G.world.mats.rock, 5, 0.25, 6); G.fx.dust(pt, V(0, 1, 0), 0x7a6a50, 6);
          G.sfx.impact(pt, 'metal'); G.sfx.explosion(pt, 0.35); P.addShake(0.15);
          for (const e of G.enemies.inRadius(pt, r + 3)) {
            if (!e.alive || e.ally || (skip && skip.has(e)) || e.centerPos().distanceTo(pt) - (e.radius || 0.5) > r) continue;
            C.damageEnemy(e, dmg, { src: 'skill', sk: 'sk_pile', shieldMul: 1.5, knock: 4, dir: e.pos.clone().sub(pt).setY(0.3).normalize(), noMarker: true });
            C.defDown(e, 'sk_pile', down, dt0);
          }
        };
        if (m.x_pierce) {
          let pr = null, done = false;
          const end = (at) => { if (done || !pr) return; done = true; blow(at.clone(), pr.hit); if (wedge) A.fullA.wedge(at, null, dmg, dir); };
          pr = C.spawnProjectile({ kind: 'harpoon', pos: o, vel: d.multiplyScalar(70), swell: [1, 1.2, 1.45][ch.i], grav: 1.5, owner: 'player', dmg, pierce: 99, radius: 0.2, life: 3,
            info: { src: 'skill', sk: 'sk_pile', shieldMul: 1.5, headMul: 1, knock: 4, dir: dir.clone().setY(0.3).normalize(), noMarker: true },
            onHitEnemy: (e, hp) => { G.fx.sparks(hp, null, 12, 0xffd8a0, 7); G.fx.blood(hp, dir.clone(), e.bloodColor, 6); G.sfx.impact(hp, 'metal'); if (e.alive) C.defDown(e, 'sk_pile', down, dt0); struck(e); },
            onHitWorld: (wh) => end(wh.point), onEnd: (q) => end(q.pos) });
        } else {
          C.spawnProjectile({ kind: 'harpoon', pos: o, vel: d.multiplyScalar(70), swell: [1, 1.2, 1.45][ch.i], grav: 1.5, owner: 'player', dmg, explode: r, radius: 0.2, life: 3, info: { src: 'skill', shieldMul: 1.5 }, onDetonate: (pr) => {
            blow(pr.pos.clone(), null);
            for (const e of pr.hit) struck(e);
            if (wedge) { const e = [...pr.hit].find((o) => o.alive) || null; A.fullA.wedge(pr.pos, e, dmg, dir, !!(e && m.x_nail && !C.unmoved(e))); }
          } });
        }
        G.sfx.whoosh(0.25, 1.3); G.sfx.mech('grab');
        break;
      }
      case 'sk_acid': {
        // 腐食の雨: acid rain over the spot you aim at for dur s: 防御ダウン while inside and a little damage every second
        // (the pool's look: the acid zone, vfx.js; the rain: combat.js updateZones)
        const a = place && place.at ? { floorPt: place.at.clone() } : aim(45); const r = p.r + 2 * (m.x_wide || 0);
        C.zone(a.floorPt, r, p.dur, 'acid', sc(p.dps), { rain: true, down: p.down + 0.25 * (m.x_thick || 0), interval: 0.5 });
        G.sfx.whoosh(0.8, 0.45); G.sfx.spit(a.floorPt);
        break;
      }
      case 'spikes': {
        const f0 = P.forward(); f0.y = 0; f0.normalize();
        const start = P.pos.clone();
        const hitSet = new Set();
        for (const ang of fan(m.x_triple).map((x) => x * 2)) {
          const f = f0.clone().applyAxisAngle(V(0, 1, 0), ang);
          for (let i = 1; i <= 12; i++) {
            A.task(() => {
              const pt = start.clone().addScaledVector(f, i * p.len / 12);
              const fl = G.world.floorBelow(pt.x, pt.y + 1.5, pt.z); pt.y = fl > -50 ? fl : pt.y;
              G.vfx.spikes([pt], { kind: 'rock', r: 2.0, h: 1.9, n: 4, dur: 0.6 });
              G.fx.debris(pt, G.world.mats.rock, 2, 0.35, 5); G.fx.dust(pt, V(0, 1, 0), 0x7a6a50, 3);
              if (G.vfx.debug) G.vfx.dbgCircle(pt, 2.0);
              if (i % 3 === 0) G.sfx.breakObj(pt, 'stone');
              for (const e of G.enemies.inRadius(pt, 2.0)) { if (hitSet.has(e)) continue; hitSet.add(e); C.damageEnemy(e, sc(p.dmg), { src: 'skill', knock: 4, dir: V(0, 1, 0) }); if (!C.unmoved(e)) C.toss(e, 9); }
            }, i * 0.04);
          }
        }
        P.addShake(0.2);
        break;
      }
      case 'berserk': tmp('berserk', p.dur, { dmg: m.x_fury ? 0.8 : 0.5, fireRate: 0.3, armor: m.x_guard ? 0.16 : 0, moveSpeed: m.x_speed ? 0.25 : 0 }, '😡'); G.vfx.nova(P.pos.clone(), 4, 0.25, { style: 'blood' }); G.vfx.motes(P, 0xff3020, p.dur, 14); G.sfx.monster(null, 'roar', 1.6, 0.4); G.ui.tint('rage', p.dur); break;
      case 'barrier': {
        // (where the preview stood, at the angle it stood: A.wallSpot, wallaim.js; one of your own at a time - the one standing
        // crumbles as this one rises, its fields with it)
        const s = place || A.wallSpot(sk, 0), old = A.ownWallNow();
        const wl = s.ok !== false ? A.stoneWall(s.x, s.y, s.z, s.ux, s.uz, s.hw, s.ht, s.h, p.dur, { replace: old }) : null;
        if (!wl) { G.ui.toastSmall('🛡️ 設置できない'); ok = false; break; }
        if (old) A.dropWall(old);
        A.ownWall = wl;
        const c = V(s.x, s.y, s.z), hw = s.hw;
        G.fx.debris(V(c.x, c.y + 0.3, c.z), G.world.mats.rock, 6, 0.25, 5); G.sfx.stoneGrind(c, 0.5);
        if (m.x_spikes) wl.zones.push(C.zone(c, hw + 3, p.dur, 'grasp', sc(40), { interval: 0.5 }));
        if (m.x_heal) wl.zones.push(C.zone(c, hw + 3, p.dur, 'heal', 0, { hps: 1.8, interval: 0.5 }));
        break;
      }
      case 'decoy': {
        const a = place && place.at ? { floorPt: place.at.clone() } : aim(8);
        for (const pt of A.decoyAt(a.floorPt, m.x_twin)) {
          const d = C.addDecoy(pt, p.dur, sc(p.dmg) * (m.x_nova ? 1.5 : 1), p.r); if (d && m.x_nova) d.explodeR = 8;
          G.vfx.burst(pt.clone().add(V(0, 1, 0)), 1.2, 0x90a8c0);
        }
        if (m.x_cloak) { tmp('decoy_cloak', 2.5, { invis: 1 }, '👻'); }
        break;
      }
      case 'cloak':
        tmp('cloak', p.dur, { invis: 1, critMul: m.x_assassin ? 1.0 : 0, moveSpeed: m.x_speed ? 0.3 : 0, hpRegen: m.x_heal ? P.stats.maxHp * 0.012 : 0 }, '👻'); G.weapons.cloakOn(0.5 * ek + (P.temps.get('cloak').mods.critMul || 0));
        if (m.x_smoke) C.zone(P.pos.clone(), 5, 6, 'smoke', 0);
        G.vfx.nova(P.pos.clone(), 3, 0.25, { style: 'dark', dome: false }); G.fx.smoke(P.pos.clone().add(V(0, 0.8, 0)), 12, 1, 0x1a1024, 0.4, 1.1);
        G.sfx.magic(P.pos, 'dark'); break;
      case 'sk_rapid': // 連続射撃: its own rounds, fired by the trigger while it lasts (weapons.js W.rapidRun)
        if (!G.weapons.rapidStart({ n: p.n + 2 * (m.x_more || 0), dmg: sc(p.dmg), pierce: 2 * (m.x_through || 0), iv: m.x_quick ? 0.14 : 0.2, last: m.x_last ? 2 : 1, back: !!m.x_back, all: !!m.x_all })) { G.ui.toastSmall('銃がない'); ok = false; break; }
        tmp('sk_rapid', p.dur, {}, '🎳', '連続射撃');
        G.sfx.mech('boltBack'); G.sfx.mech('boltFwd', 0.13); break;
      case 'overdrive':
        tmp('overdrive', p.dur, { fanN: m.x_rate ? A.FAN.n2 : A.FAN.n, fanK: m.x_dmg ? A.FAN.kUp : A.FAN.k }, '🔫');
        if (m.x_reload) for (const w of G.Dual.all(P)) if (w && w.mag !== undefined) w.mag = G.weapons.stats(w).mag;
        G.vfx.motes(P, 0xffc060, p.dur, 10); G.sfx.mech('boltBack'); break;
      case 'blades': if (P.bladesUlt && P.bladesT > 0) { G.ui.toastSmall('⚔️ 剣舞の最中'); ok = false; break; } // (it would put out the ultimate's storm)
        P.bladesT = p.dur; P.bladesDps = sc(p.dps); P.bladesN = 6 + (m.x_more ? 3 : 0); P.bladesR = 3 + (m.x_wide ? 1.5 : 0) + wide * 3; P.bladesSk = id; P.bladesUlt = false; G.sfx.whoosh(0.5, 0.8); break;
      case 'leap': {
        P.vel.copy(A.leapVel(sk)); P.grounded = false;
        P.leap = { t: 0, r: p.r, dmg: sc(p.dmg), sk: id };
        G.vfx.nova(P.pos.clone(), 2.5, 0.2, { style: 'emp', dome: false });
        G.sfx.whoosh(0.5, 1.0, true); G.sfx.zap(P.pos);
        break;
      }
      case 'mark': {
        const a = aim(60, true); if (!a.e) { G.ui.toastSmall('🎯 対象がいない'); ok = false; break; }
        const targets = [a.e];
        if (m.x_multi) for (const e of G.enemies.inRadius(a.e.pos, 10)) { if (targets.length >= 3) break; if (!targets.includes(e)) targets.push(e); }
        for (const e of targets) { C.status(e, 'mark', p.dur); e.st.markMul = 1 + 0.4 * (1 + 0.5 * (ek - 1)); e.st.markKillReset = true; C.told(e); G.vfx.area(e.pos.clone(), 1.2, 'mark', p.dur, { follow: e, col: [0xff3a2a, 0xff9070], alpha: 0.85 }); }
        G.sfx.magic(a.e.pos, 'dark'); break;
      }
      case 'toxic': { const a = place && place.at ? { floorPt: place.at.clone() } : aim(40); C.zone(a.floorPt, p.r, p.dur, 'poison', sc(18), { stacks: m.x_virulent ? 2 : 1, drift: m.x_drift ? A.fullA.wind(a.floorPt) : undefined }); G.sfx.spit(a.floorPt); break; }
      case 'ricostorm': G.vfx.motes(P, 0xffe0a0, p.dur, 10); G.weapons._ricoMul = 1 + 0.06 * A.totalLv(sk); tmp('ricostorm', p.dur, { dmg: m.x_dmg ? 0.2 : 0, fireRate: m.x_rate ? 0.25 : 0 }, '↪️'); break;
      case 'grasp': {
        const a = place && place.at ? { floorPt: place.at.clone() } : aim(40), pt = a.floorPt.clone();
        const z = C.zone(pt, p.r, p.dur, 'grasp', sc(p.dps), { interval: 0.25, onEnd: m.x_crush ? () => C.explode(pt.clone().add(V(0, 1, 0)), p.r * 0.7, sc(150), { src: 'skill', color: 0x6a2080 }) : null });
        if (m.x_drag) A.fullB.drag(z); // (引きずり込み: skillfull_b.js)
        G.sfx.magic(a.floorPt, 'dark'); break;
      }
      case 'holynova': {
        const o = P.chestPos(), dur = 0.3;
        G.vfx.nova(P.pos.clone(), p.r, dur, { style: 'holy' });
        A.radial(o, p.r, dur, (e) => C.damageEnemy(e, sc(p.dmg) * (e.def.undead ? 3 : 1), { src: 'skill', knock: 6 }));
        C.heal(p.heal * ek * (m.x_heal ? 2 : 1));
        if (m.x_sanct) C.zone(P.pos.clone(), p.r * 0.6, 5, 'holy', sc(30), { interval: 0.5 });
        if (m.x_dawn && A.full(id)) A.fullC.dawn(p.r); // (朝日: skillfull_c.js)
        G.fx.flash(o, 0xffe8a0, [70, 95, 130][ch.i], 0.3, 25);
        for (let i = 0; i < [30, 45, 70][ch.i]; i++) { const an = Math.random() * 6.28, c = Math.cos(an), s = Math.sin(an), q = U.rand(1.4, 2.4); G.fx.add.spawn(P.pos.x + c * q, P.pos.y + U.rand(0.5, 1.6), P.pos.z + s * q, c * U.rand(5, 12), U.rand(-1, 3), s * U.rand(5, 12), 0.7, 0.05, 0.015, 1.4, 1.2, 0.7, 1, 0, 2); } // (motes, begun clear of the eye)
        G.sfx.bell();
        break;
      }
      case 'summon': { const n = p.n + (m.x_more ? 3 : 0); for (let i = 0; i < n; i++) A.summonSkeleton(place && place.marks ? V(place.marks[i][0], place.marks[i][3], place.marks[i][1]) : P.pos.clone().add(V(Math.cos(i * 6.28 / n) * 2, 0, Math.sin(i * 6.28 / n) * 2)), p.dur, sc(p.dmg), m.x_explode ? sc(100) : 0, { yaw: P.yaw + Math.PI }); G.sfx.monster(P.pos, 'groan', 1.3, 0.6); break; }
      case 'harvest': {
        // (the ordinary foes alone: no elite, no great one, no guardian)
        let n = 0; const th = m.x_thresh ? 0.45 : 0.3;
        for (const e of G.enemies.inRadius(P.pos, p.r)) {
          if (e.boss || e.elite || e.hp > e.maxHp * th) continue;
          G.fx.beam(e.centerPos(), P.chestPos(), 0x9fd8ff, 0.04, 0.5);
          C.damageEnemy(e, e.hp + e.shield + 1, { src: 'skill', fixed: true, forceExecute: true }); n++;
        }
        if (m.x_named && A.full(id)) n += A.fullB.named(p.r); // (名指し: skillfull_b.js)
        if (!n) { G.ui.toastSmall('⚰️ 収穫できる魂がない'); ok = false; break; }
        G.vfx.area(P.pos.clone(), p.r, 'dark', 0.6, { col: [0x2a4a6a, 0x9fd8ff] });
        C.heal((m.x_heal ? 3.5 : 1.5) * n * ek); G.sfx.magic(P.pos, 'dark'); G.ui.feed(`魂の収穫 ×${n}`, 'big');
        if (m.x_reset && n >= 3) sk.halfCd = true;
        break;
      }
      case 'magnet': {
        const o = P.handPos(); const a = aim(50, true); const tgt = a.e ? a.e.centerPos() : a.point;
        const d = tgt.sub(o).normalize(), scrap = m.x_scrap && A.full(id);
        C.spawnProjectile({ kind: 'darkorb', pos: o, vel: d.multiplyScalar(45), swell: [1, 1.2, 1.5][ch.i], owner: 'player', dmg: sc(p.dmg), explode: p.r, radius: 0.3, life: 3, info: { src: 'skill' }, onDetonate: (pr) => {
          const pt = pr.pos.clone();
          C.zone(pt, p.r, m.x_pull ? 2.0 : 1.0, 'gravity', 0, { onEnd: () => { A.magBlast(pt, p.r * A.MAG.blast, sc(p.dmg)); if (m.x_twin) A.task(() => A.magBlast(pt, p.r * A.MAG.blast, sc(p.dmg) * 0.6), 0.6, id); } });
          if (scrap) A.fullA.scrap(pt, p.r, m.x_pull ? 2.0 : 1.0);
          G.sfx.magic(pt, 'dark');
        } });
        break;
      }
      case 'haste': tmp('haste', p.dur, { moveSpeed: 0.6, jumpPower: m.x_jump ? 0.6 : 0.3, armor: m.x_dodge ? 0.12 : 0, reloadSpeed: m.x_reload ? 0.5 : 0, fireRate: m.x_reload ? 0.15 : 0 }, '🏃'); G.vfx.motes(P, 0x80e0ff, p.dur, 10); G.vfx.nova(P.pos.clone(), 2.5, 0.2, { style: 'shock', dome: false }); G.sfx.whoosh(0.4, 0.8, true); break;
      case 'rewind': {
        const t0 = G.game.time - p.t - (m.x_time ? 2 : 0);
        let h = P.history[0];
        for (const e of P.history) if (e.t <= t0) h = e;
        if (!h) { ok = false; break; }
        const from = P.pos.clone();
        G.fx.smoke(P.chestPos(), 8, 0.8, 0x5a6066, 0.4, 0.8); G.vfx.burst(P.chestPos(), 1.0, 0x9098a0);
        // back along the way walked, as it stands now: a door shut since, a room closed, a veil, the bounds hold it where they stand
        // (it stops at the last place on the way the body had room in). The way is laid out now; the body is carried along it over
        // G.Rewind.DUR s, and where it ends, the HP, the shield, the magazines and the statuses are put back then (rewind.js)
        let at = P.pos.clone(); const way = [at.clone()];
        for (let i = P.history.length - 1; i >= 0; i--) {
          const e = P.history[i], L = at.distanceTo(e.p);
          if (L > 1e-3) { const sw = A.bodyWay(at, e.p.clone().sub(at), L); at = sw.pos; if (sw.pos.distanceTo(way[way.length - 1]) > 1e-3) way.push(at.clone()); if (sw.pos.distanceTo(e.p) > 0.3) break; }
          if (e === h) break;
        }
        const R = G.Rewind.start({ sk, m, t0, way, from });
        if (R.past.hp == null) R.past.hp = h.hp;
        // (what happens where you stood happens now: 時の爆縮, 時の影. What is given to you comes at the end: rewind.js)
        if (A.augD) A.augD.rewind(sk, m, from.clone(), t0, 'cast');
        if (m.x_nova) C.explode(from.add(V(0, 1, 0)), 5, sc(120), { src: 'skill', color: 0x80b0ff });
        G.sfx.magic(P.pos);
        break;
      }
      case 'lunge': {
        const a = aim(p.range, true);
        if (!a.e || a.e.pos.distanceTo(P.pos) > p.range) { G.ui.toastSmall('🗡️ 対象がいない'); ok = false; break; }
        const to = a.e.pos.clone().sub(P.pos).setY(0); const l = to.length(); to.divideScalar(l || 1);
        const dest = a.e.pos.clone().addScaledVector(to, -(a.e.radius + 0.9)); dest.y = Math.max(a.e.pos.y, P.pos.y);
        // (the way there as the body has room for it: a foe behind bars, a wall or a closed door is not reached)
        let way = A.bodyWay(P.pos, dest.clone().sub(P.pos), P.pos.distanceTo(dest)), via = null;
        // (a foe up on a ledge: the straight way meets the ledge's face; up first, then across to it)
        if (way.pos.distanceTo(dest) > 1.0 && dest.y > P.pos.y + 0.3) {
          const up = A.bodyWay(P.pos, V(0, 1, 0), dest.y - P.pos.y + 0.15);
          const w2 = A.bodyWay(up.pos, dest.clone().sub(up.pos), up.pos.distanceTo(dest));
          if (w2.pos.distanceTo(dest) < way.pos.distanceTo(dest)) { way = w2; via = up.pos; }
        }
        if (way.pos.distanceTo(dest) > 1.0) { G.ui.toastSmall('🗡️ 届かない'); ok = false; break; }
        P.lunge = { t: 0, from: P.pos.clone(), via, to: way.pos, e: a.e, dmg: sc(p.dmg), sk: id, vamp: m.x_vamp ? 0.075 : 0.05, big: !!m.x_vamp, cleave: !!m.x_cleave, reset: !!m.x_reset, slot: sk };
        P.invulnT = Math.max(P.invulnT || 0, 0.3); G.sfx.whoosh(0.2, 1.0); P.fovKick = 16;
        break;
      }
      case 'sk_rushcut': ok = A.rushCut(sk, p, m); break;
      case 'sk_shieldrush': ok = A.shieldRush(sk, p, m); break;
      case 'warcry': { const c = P.pos.clone(), dur = 0.35; G.vfx.nova(c, p.r, dur, { style: 'shout' }); A.radial(c, p.r, dur, (e) => C.fear(e, m.x_long ? 5 : 3)); tmp('warcry', 8 * (1 + long), { dmg: m.x_rally ? 0.45 : 0.25 }, '📯'); G.sfx.monster(null, 'roar', 1.5, 0.5); break; }
      case 'arrowrain': {
        const a = place && place.at ? { floorPt: place.at.clone() } : aim(45), z = C.zone(a.floorPt, p.r, p.dur, 'arrowrain', sc(p.dps), { interval: 0.25 });
        if (A.augD) A.augD.rain(z, m); // (釘付け, 追い矢, 貫く矢, 止めの斉射)
        G.sfx.whoosh(0.8, 0.6); break;
      }
      case 'quake': {
        const sink = m.x_sink && A.full(id); // (地盤沈下: skillfull_b.js)
        const shake = (k) => {
          const c = P.pos.clone(), dur = 0.35, low = sink ? A.fullB.sink(dur) : null;
          G.vfx.nova(c, p.r, dur, { style: 'shock', dome: false });
          for (let i = 0, n = Math.round(p.r * 2.2 * k); i < n; i++) { const an = Math.random() * 6.28, d = Math.sqrt(Math.random()) * p.r * 0.95, q = V(c.x + Math.cos(an) * d, c.y, c.z + Math.sin(an) * d); const fl = G.world.floorBelow(q.x, q.y + 2, q.z); if (fl > -50) q.y = fl; G.vfx.spikes([q], { kind: 'rock', r: 0.8, h: 0.9, n: 2, dur: 0.5, delay: G.vfx.novaTime(d, p.r, dur) }); }
          A.radial(c, p.r, dur, (e) => { C.damageEnemy(e, sc(p.dmg) * k, { src: 'skill' }); C.stun(e, (m.x_long ? 3.5 : 2) * k); if (low) low(e); }, (e) => !(e.def.flyer && !e.grounded));
          P.addShake(k); G.sfx.rumble(1.2, 1.2 * k); G.sfx.explosion(P.pos, 1.2 * k);
          for (let i = 0; i < 20; i++) { const an = Math.random() * 6.28, d = Math.random() * p.r; G.fx.dust(V(c.x + Math.cos(an) * d, c.y + 0.1, c.z + Math.sin(an) * d), V(0, 1, 0), 0x7a6a50, 2); }
        };
        shake(1);
        if (m.x_after) A.task(() => shake(1), 1.0);
        break;
      }
      case 'thornarmor': tmp('thornarmor', p.dur, { armor: m.x_harden ? 0.4 : 0.28, hpRegen: m.x_heal ? 0.9 : 0 }, '🌵'); G.vfx.spikes(G.vfx.ringPts(P.pos.clone(), 1.3, 12), { kind: 'rock', r: 0.4, h: 0.8, n: 1, dur: 0.5 }); G.vfx.motes(P, 0x90d060, p.dur, 6); G.sfx.mech('grab'); break;
      case 'flight':
        P.vel.y = 17 * (1 + 0.02 * A.totalLv(sk)); P.grounded = false; P.glideT = p.dur + 1.5;
        if (m.x_sky) tmp('flight_sky', p.dur + 1.5, { dmg: 0.25 }, '🎯');
        if (m.x_dive) P.leap = { t: -0.6, r: 6 * (1 + m.area), dmg: sc(140), sk: id, maxT: p.dur + 6 };
        G.vfx.nova(P.pos.clone(), 3, 0.25, { style: 'shock', dome: false });
        G.sfx.whoosh(0.6, 1.0, true); P.fovKick = 12; for (let i = 0; i < 20; i++) G.fx.norm.spawn(P.pos.x, P.pos.y, P.pos.z, U.rand(-3, 3), U.rand(-1, 0), U.rand(-3, 3), 0.6, 0.3, 1.2, 0.8, 0.8, 0.8, 0.4, 0, 2); break;
      case 'sk_net': ok = A.netThrow(sk, p, ch, sc(p.dmg)); break;   // (skillnew_b.js)
      case 'sk_rail': ok = A.railShot(sk, p, ch, sc(p.dmg)); break;   // (skillnew_b.js)
      default: ok = !!(A.newCast && A.newCast[id] && A.newCast[id](sk, p, m, sc, place)); // (skillnew_a.js)
    }
    A.lastCastOk = ok;
    if (ok) { A.consume(sk); G.sfx.ui('skill'); if (P.cutReload) P.cutReload(); } // (a skill that went off puts down a reload under way: player.js cutReload)
    // the arms' motion of the cast (castanim.js; a held throw is already under way)
    if (G.CastAnim) { if (ok) G.CastAnim.cast(id); else G.CastAnim.fail(id); }
  }

  // ---------------- 居合斬り (剣士) / 盾突進 (重装兵) ----------------
  // 居合斬り: after a breath's draw (RUSH_WIND), a run along the view (up and down too; on the ground a look down runs along it) at
  // RUSH_SP, its 11 m in about 0.2 s, through the foes on the way. It moves by the player's own physics (moveBox, as a dash): a wall, a
  // floor or a ceiling ends it where it stops, and the map's bounds hold. Each foe it passes within p.w of (and in sight of) is cut with
  // the melee weapon held: a hit of the weapon's damage a second x RUSH_K (so a slow heavy blade is worth no more than a quick one; the
  // forge, 連斬 and the swing boons come in through meleeStats; bare fists cut as a RUSH_FLOOR-a-second blade), x the skill's power. It is a
  // melee hit (近接ダメージ, the weapon's element and crit, 連斬 +1 when it lands), struck a moment after the blade went through (the cut
  // seen first, the blood after). A kill with it gives the cooldown back.
  A.RUSH_K = 2.0; A.RUSH_SP = 55; A.RUSH_FLOOR = 60; A.RUSH_WIND = 0.06;
  A.rush = null; A.charge = null; A.guard = null;
  const rushMelee = () => P.melee || G.weapons.makeMelee(G.BARE_MELEE || 'fists');
  // (範囲拡張 and the skill-range boons stretch the run as they widen its reach)
  const rushStretch = (sk, bare) => (bare || !sk.def.p.w ? 1 : A.scaleP(sk).w / sk.def.p.w);
  // (CHARGE_CH: how much further 盾突進 runs for the step it was held to - skillcast.js; i left out: of the cast going off. 居合斬り goes
  // off as its key goes down, up and down the view as well)
  A.CHARGE_CH = [0, 1.5, 4, 6];
  A.rushDist = (sk, bare) => (11 + (!bare && A.skm(sk.id).x_far ? 3 : 0)) * rushStretch(sk, bare);
  A.rushRate = function () { const s = G.weapons.meleeStats(rushMelee()); return Math.max(A.RUSH_FLOOR, s.dmg / Math.max(0.15, s.swing)); };
  A.rushRaw = (sk) => A.rushRate() * A.RUSH_K * A.power(sk);
  // one foe's cut for the status card: base (the weapon as it comes, Lv1), mid (the levels alone), else all of it (与ダメージ and 近接ダメージ
  // are added in C.damageEnemy, as they are here)
  A.rushCutDmg = function (sk, mode) {
    const m = rushMelee(), d = m.def;
    if (mode === 'base') return Math.max(A.RUSH_FLOOR, d.dmg / d.swing) * A.RUSH_K * A.SKILL_POW_MUL;
    if (mode === 'mid') return Math.max(A.RUSH_FLOOR, d.dmg / d.swing) * A.RUSH_K * A.power(sk, true);
    const st = P.stats; return A.rushRaw(sk) * Math.max(0.1, 1 + (st.dmg || 0) + (st.meleeDmg || 0) + (G.ArmorSet ? G.ArmorSet.meleeAdd() : 0));
  };
  // (a foe of the host's on a guest's screen stands at 1 until the host's word comes: that is its kill here)
  const felled = (e, h0) => !e.alive || ((e._rep || (e.boss && e._nid)) && e.hp <= 1 && h0 > 1);
  const RUSH_COL = 0xcdd3da;
  A.rushCut = function (sk, p, m) {
    if (A.rush) return false;
    if (P.grapple && P.grapple.state === 'attached' && P.detachGrapple) P.detachGrapple(false);
    const d = P.forward();
    if (P.grounded && d.y < 0.05) d.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    d.normalize();
    const mel = rushMelee(), ms = G.weapons.meleeStats(mel);
    const R = A.rush = { sk, id: sk.id, m, t: 0, d, dist: A.rushDist(sk), went: 0, sp: 0, going: false, w: p.w, hit: new Set(), n: 0, raw: A.rushRaw(sk) * A.chgOf(sk.id).k, ms,
      el: G.Elem && G.Elem.wEl ? G.Elem.wEl(mel) : null, a: P.chestPos(), prev: P.pos.clone(), pts: [], area: G.game.area, landed: false, reset: false, ended: false };
    R.pts.push(R.a.clone());
    P.dragT = A.RUSH_WIND + 0.05; P.invulnT = Math.max(P.invulnT || 0, 0.3, A.RUSH_WIND + R.dist / A.RUSH_SP + 0.04);
    C.temp('sk_rushcut', 0.55, {}, '🔪', '居合斬り');
    if (G.sfx.rushCut) G.sfx.rushCut(1, P.chestPos()); else G.sfx.whoosh(0.3, 1);
    A.flow((dt) => rushTick(R, dt));
    return true;
  };
  function rushTick(R, dt) {
    if (A.rush !== R) return false;
    if (P.dead || G.game.area !== R.area) { rushEnd(R, false); return false; }
    R.t += dt;
    if (R.t < A.RUSH_WIND) { // the draw: the body gathers, what speed it had is let go
      const k = Math.exp(-22 * dt); P.vel.x *= k; P.vel.z *= k; if (!P.grounded) P.vel.y = Math.max(P.vel.y * k, -2);
      P.dragT = Math.max(P.dragT, 0.05);
      return true;
    }
    if (R.going) {
      // what the player's physics moved it this frame (P.update runs before this)
      const moved = P.pos.distanceTo(R.prev); R.went += moved;
      const b = P.chestPos();
      rushSweep(R, R.a, b);
      R.a = b; R.pts.push(b.clone());
      // a wall, the floor or a ceiling stopped it. The way made along the rush counts, not the slide along a face (as 盾突進): one met
      // square or near it, more than ~42 degrees off its face, stops it; a glancing one is slid along. (By the whole way moved, a pillar
      // met at 45 degrees was slid round and the rush went on past it)
      const fwd = (P.pos.x - R.prev.x) * R.d.x + (P.pos.y - R.prev.y) * R.d.y + (P.pos.z - R.prev.z) * R.d.z;
      if (moved < 0.45 * R.sp * dt || fwd < 0.55 * R.sp * dt) { rushEnd(R, true); return false; }
      if (R.d.y < -0.05 && P.grounded) { rushEnd(R, false); return false; } // (run down onto the floor: it ends there)
      if (R.went >= R.dist - 0.05 || R.t > A.RUSH_WIND + 0.6) { rushEnd(R, false); return false; }
    }
    R.going = true;
    R.sp = Math.min(A.RUSH_SP, (R.dist - R.went) / Math.max(dt, 1 / 240));
    P.vel.set(R.d.x * R.sp, R.d.y * R.sp, R.d.z * R.sp);
    P.dragT = Math.max(P.dragT, 0.06);
    R.prev.copy(P.pos);
    return true;
  }
  // the blade's way this frame (chest a to chest b): the foes within its reach are cut, what breaks on it breaks, and its wake is laid
  function rushSweep(R, a, b) {
    const L = a.distanceTo(b), n = Math.max(1, Math.ceil(L / 0.5)), q = V();
    for (let i = 0; i <= n; i++) {
      q.copy(a).lerp(b, i / n);
      for (const e of G.enemies.inRadius(q, R.w)) {
        if (e.ally || R.hit.has(e)) continue;
        const c = e.centerPos();
        if (!G.world.los(q, c)) continue;
        R.hit.add(e); rushStrike(R, e, c, R.n++, 1);
      }
    }
    for (const ds of G.world.destructibles) if (ds.alive && segDist(ds.pos, a, b) < R.w) C.damageDestructible(ds, 999, ds.pos);
    if (G.vfx.rushTrail) G.vfx.rushTrail(a, b, RUSH_COL, { w: 0.3 });
  }
  // one foe cut: its cut flashes across it at once; the blow lands (blood, sparks, the sound of it) a moment after - the later ones a
  // little later still, so that a line of them falls one after another. k: the share of a full cut (かまいたち's second one)
  function rushStrike(R, e, c, i, k) {
    const s = R.ms, dly = 0.1 + 0.035 * Math.min(i, 6), d = R.d.clone().setY(0);
    if (d.lengthSq() < 1e-4) d.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); d.normalize();
    if (G.vfx.rushMark) G.vfx.rushMark(c, d, RUSH_COL, Math.max(0.75, (e.radius || 0.5) * 1.7), dly);
    A.task(() => {
      if (!e.alive) return;
      const h0 = e.hp, at = e.centerPos();
      C.damageEnemy(e, R.raw * k, { src: 'melee', sk: R.id, pos: at, dir: d.clone(), knock: 3 * k, elem: s.elem, elemChance: s.elemChance, el: R.el, burn: !!s.burn, iceSlow: s.iceSlow || 0, critSlash: s.critSlash || 0, shieldMul: s.shieldMul, critBonus: s.critChance, lifesteal: s.lifesteal, tok: R.tok || (R.tok = {}) }); // (one cast is one swing: melee.js ms.tok)
      if (!R.landed) { R.landed = true; if (G.Classes) G.Classes.onMeleeHit(); G.buffs.emit('onMeleeHit', { heavy: false }); if (P.addShake) P.addShake(0.1); } // 連斬 +1 (剣士), once a cast; the blows landing behind you felt as they fall
      G.fx.blood(at, d, e.bloodColor || 0x6a0a0a, Math.round(12 * k));
      G.fx.sparks(at, d, Math.round(5 * k), 0xffe2b0, 5);
      if (G.sfx.rushSever) G.sfx.rushSever(at, k);
      if (felled(e, h0)) rushKill(R);
    }, dly);
  }
  function rushKill(R) {
    if (R.reset) return;
    R.reset = true;
    if (R.ended) rushReset(R.sk);
  }
  function rushReset(sk) {
    if (!P.skills.includes(sk)) return;
    if (sk.maxCharges) { if (sk.charges < sk.maxCharges) { sk.charges++; if (sk.charges >= sk.maxCharges) sk.cd = 0; } }
    else if (sk.cd > 0.01) sk.cd = 0.01; // (the ready sound and flash come with the next frame, as for any cooldown run out)
    G.ui.toastSmall('🔪 居合斬り：クールタイムリセット');
  }
  function rushEnd(R, hit) {
    if (A.rush === R) A.rush = null;
    R.ended = true;
    P.dragT = 0;
    G.world.depenetrate(P.pos, P.hw, P.height);
    const d = R.d;
    if (hit) {
      // run into it: a knock on the wall, grit off it
      const o = P.chestPos(), wh = G.world.raycast(o, d, 1.2, { bars: true });
      if (wh) { G.fx.dust(wh.point, wh.normal, 0x8a8070, 5); G.sfx.impact(wh.point, wh.c && wh.c.surf); }
      P.vel.set(0, P.grounded ? 0 : Math.min(0, P.vel.y), 0); P.addShake(0.22);
    } else P.vel.set(d.x * 5, P.grounded ? 0 : d.y * 5, d.z * 5); // (the body's own weight carries on a little)
    // 残心: the air the run tore open catches up with you; dust settles at the feet
    const c = P.chestPos();
    for (let i = 0; i < 12; i++) G.fx.norm.spawn(c.x - d.x * U.rand(0.5, 2.5), c.y + U.rand(-0.6, 0.4), c.z - d.z * U.rand(0.5, 2.5), d.x * U.rand(3, 7) + U.rand(-0.6, 0.6), U.rand(-0.2, 0.4), d.z * U.rand(3, 7) + U.rand(-0.6, 0.6), 0.45, 0.25, 0.9, 0.74, 0.74, 0.76, 0.3, 0, 2);
    if (P.grounded) G.fx.dust(P.pos.clone().setY(P.pos.y + 0.05), V(0, 1, 0), 0x8a8070, 5);
    const m = R.m;
    if (m.x_zan) C.temp('rush_zan', 3, A.effStats(R.sk, { armor: 0.24 }), '🧘', '残心');
    if (m.x_wake && R.pts.length > 1) A.task(() => rushWake(R), 0.6);
    if (R.reset) rushReset(R.sk);
  }
  // かまいたち: 0.6 s after the run, a second cut of the torn air down the same way (40%)
  function rushWake(R) {
    if (G.game.area !== R.area) return;
    const seen = new Set(), q = V();
    let n = 0;
    for (let j = 1; j < R.pts.length; j++) {
      const a = R.pts[j - 1], b = R.pts[j], L = a.distanceTo(b), k = Math.max(1, Math.ceil(L / 0.5));
      if (G.vfx.rushTrail) G.vfx.rushTrail(a, b, RUSH_COL, { w: 0.22, dur: 0.35, a: 0.6 });
      for (let i = 0; i <= k; i++) {
        q.copy(a).lerp(b, i / k);
        for (const e of G.enemies.inRadius(q, R.w)) { if (e.ally || seen.has(e)) continue; seen.add(e); if (G.world.los(q, e.centerPos())) rushStrike(R, e, e.centerPos(), n++, 0.4); }
      }
    }
    if (G.sfx.rushCut) G.sfx.rushCut(0.5, R.pts[R.pts.length - 1]);
  }

  // 盾突進: shield up and the shoulder in (CHARGE_WIND), then 8 m along the level of the view at CHARGE_SP. A foe in the way is thrown off
  // to the side it stood on (CHARGE_KNOCK) and stunned p.t s; a guardian is only struck (it does not give: the charge stops on it). What
  // comes from the front (70 degrees either side of the view) is cut by the guard for the charge and a moment after (A.rushGuard).
  // A wall stops it with a crash; a foe thrown into a wall hits it (stone dust, a dull blow: 壁打ち strikes and stuns it again).
  A.CHARGE_SP = 20; A.CHARGE_WIND = 0.1; A.CHARGE_KNOCK = 18;
  A.shieldDist = (sk, bare, i) => (8 + (!bare && A.skm(sk.id).x_far ? 3 : 0) + (bare ? 0 : A.CHARGE_CH[i === undefined ? A.chgOf(sk.id).n : i])) * rushStretch(sk, bare);
  // 盾突進's icon: a round shield of old bronze driven forward, the streaks of the rush behind it (its own drawing: the anvil it had
  // was the travelling smith's, GM.SVC_FORGE)
  {
    const IC = G.Icons, PA = G.ICON_PATHS || {};
    if (IC && IC.def && PA['round-shield']) {
      IC.def('sk:shieldrush', [
        { d: 'M24 168h118a16 16 0 0 1 0 32h-118a16 16 0 0 1 0 -32z', c: '#d8c49a' },
        { d: 'M4 240h150a16 16 0 0 1 0 32h-150a16 16 0 0 1 0 -32z', c: '#d8c49a' },
        { d: 'M24 312h118a16 16 0 0 1 0 32h-118a16 16 0 0 1 0 -32z', c: '#d8c49a' },
        { d: PA['round-shield'], c: '#c8a46a', s: 0.74, x: 132, y: 66 },
      ], '🐏');
      const d = G.SKILL_BY_ID && G.SKILL_BY_ID.sk_shieldrush; if (d) d.icon = IC.ch('sk:shieldrush', '🐏');
    }
  }
  // what speed you had, along the run alone (k: the share of it kept): none of it to the side, out of the lane
  const chargeLine = (d, k) => { const v = (P.vel.x * d.x + P.vel.z * d.z) * k; P.vel.x = d.x * v; P.vel.z = d.z * v; };
  A.shieldRush = function (sk, p, m) {
    if (A.charge) return false;
    if (P.grapple && P.grapple.state === 'attached' && P.detachGrapple) P.detachGrapple(false);
    const d = V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    const R = A.charge = { sk, id: sk.id, m, t: 0, d, dist: A.shieldDist(sk), went: 0, sp: 0, going: false, w: p.w, hit: new Set(), n: 0, dmg: p.dmg * A.power(sk) * A.chgOf(sk.id).k, stun: p.t,
      prev: P.pos.clone(), area: G.game.area, stepT: 0.04, dipT: 0 };
    A.guard = { cut: A.effStats(sk, { armor: m.x_guard ? 0.6 : 0.48 }).armor, until: Infinity, area: G.game.area };
    if (m.x_ram && A.full(sk.id)) A.fullA.ram(R); // (破城槌: skillfull_a.js)
    P.dragT = A.CHARGE_WIND + 0.05; chargeLine(d, 1);
    C.temp('sk_shieldrush', A.CHARGE_WIND + R.dist / A.CHARGE_SP + 0.3, {}, (G.SKILL_BY_ID.sk_shieldrush || {}).icon || '🐏', '盾突進');
    if (G.sfx.shieldCharge) G.sfx.shieldCharge(P.chestPos());
    A.flow((dt) => chargeTick(R, dt));
    return true;
  };
  function chargeTick(R, dt) {
    if (A.charge !== R) return false;
    if (P.dead || G.game.area !== R.area) { chargeEnd(R, null); return false; }
    R.t += dt;
    if (R.t < A.CHARGE_WIND) { chargeLine(R.d, Math.exp(-14 * dt)); P.dragT = Math.max(P.dragT, 0.05); return true; }
    if (R.going) {
      const moved = Math.hypot(P.pos.x - R.prev.x, P.pos.z - R.prev.z); R.went += moved;
      const stop = chargeHits(R);
      if (stop) { chargeEnd(R, stop); return false; }
      // (a wall met square or near it stops it: the way made along the charge, not the slide along the wall - a glancing one, under
      // ~40 degrees, is slid along)
      const fwd = (P.pos.x - R.prev.x) * R.d.x + (P.pos.z - R.prev.z) * R.d.z;
      if (fwd < 0.55 * R.sp * dt) { chargeEnd(R, 'wall'); return false; }
      if (R.went >= R.dist - 0.05 || R.t > A.CHARGE_WIND + 1.2) { chargeEnd(R, null); return false; }
    }
    R.going = true;
    // heavy footfalls: the view shaken with each, the ground scraped under them
    R.stepT -= dt;
    if (R.stepT <= 0 && P.grounded) {
      R.stepT = 0.13; P.addShake(0.07);
      if (G.sfx.shieldStomp) G.sfx.shieldStomp(P.surfaceBelow());
      if (G.vfx.scrape) G.vfx.scrape(P.pos.clone(), R.d);
    }
    R.dipT = Math.max(0, R.dipT - dt);
    R.sp = Math.min(A.CHARGE_SP * (R.dipT > 0 ? 0.55 : 1), (R.dist - R.went) / Math.max(dt, 1 / 240));
    P.vel.x = R.d.x * R.sp; P.vel.z = R.d.z * R.sp;
    P.dragT = Math.max(P.dragT, 0.06);
    R.prev.copy(P.pos);
    return true;
  }
  // what the shield runs into this frame: thrown off and stunned; a guardian stops the charge ('boss')
  function chargeHits(R) {
    const d = R.d, f = P.pos.clone().addScaledVector(d, 0.55); f.y += 1.0;
    const rt = V(-d.z, 0, d.x);
    let stop = null;
    for (const e of G.enemies.inRadius(f, R.w * 0.75)) {
      if (e.ally || R.hit.has(e)) continue;
      const to = e.pos.clone().sub(P.pos); to.y = 0;
      if (to.dot(d) < -0.3) continue; // (one already past the shield)
      R.hit.add(e);
      // (thrown off to its side and ahead, the charge's own speed passed on to it: faster than you, so it is not run over and through)
      const side = to.dot(rt) >= 0 ? 1 : -1, kd = d.clone().addScaledVector(rt, side * 0.6).normalize(), kn = A.CHARGE_KNOCK + R.sp;
      const c = e.centerPos(), rim = P.pos.clone().addScaledVector(d, 0.75).addScaledVector(rt, -0.2); rim.y += 1.15;
      G.fx.sparks(rim, V(rt.x * side, 0.5, rt.z * side), 14, 0xffd8a0, 6);
      G.fx.dust(c, kd, 0x8a8070, 4);
      if (C.unmoved(e)) { C.damageEnemy(e, R.dmg, { src: 'skill', pos: c, shieldMul: R.sm }); stop = 'boss'; }
      else {
        C.damageEnemy(e, R.dmg, { src: 'skill', pos: c, dir: kd, knock: kn, shieldMul: R.sm });
        C.stun(e, R.stun);
        chargeSlamWatch(R, e, kd, kn);
      }
      if (G.sfx.shieldSlam) G.sfx.shieldSlam(rim, false);
      P.addShake(0.35);
      if (!R.n++) R.dipT = 0.06; // (the first one jars the run for a moment)
    }
    for (const ds of G.world.destructibles) if (ds.alive && ds.pos.distanceTo(f) < R.w) C.damageDestructible(ds, 999, ds.pos);
    return stop;
  }
  // a foe thrown at a wall: where and when it meets it (the knock's way from its middle, the speed dying as enemies.js knockback has it:
  // e^(-6t)), so that on every screen it hits the wall when it gets there
  function chargeSlamWatch(R, e, kd, kn) {
    const f = (kn || A.CHARGE_KNOCK) * (e.def.plan === 'golem' ? 0.3 : e.big ? 0.5 : 1), rr = e.radius || 0.5;
    const o = e.centerPos(), wh = G.world.raycast(o, kd, f / 6 + rr, { bars: true });
    if (!wh || !wh.normal) return;
    const q = 1 - 6 * Math.max(0, wh.t - rr) / f; if (q <= 0.05) return;
    A.task(() => chargeSlam(R, e, wh.point.clone(), wh.normal.clone()), -Math.log(q) / 6);
  }
  function chargeSlam(R, e, pt, n) {
    if (G.game.area !== R.area || e.removed) return;
    if (Math.hypot(e.pos.x - pt.x, e.pos.z - pt.z) > (e.radius || 0.5) + 1.3) return; // (it was not thrown as far as that after all)
    const at = pt.clone().addScaledVector(n, 0.05);
    G.fx.dust(at, n, 0x8a8070, 10); G.fx.debris(at, G.world.mats.rock, 6, 0.2, 5); G.fx.decal(at, n, 'crack', U.rand(0.9, 1.2));
    G.fx.smoke(at, 4, 1.1, 0x6a6258, 0.5, 1.3);
    if (G.sfx.shieldSlam) G.sfx.shieldSlam(at, true);
    P.addShake(0.12);
    if (R.m.x_slam && e.alive) {
      C.damageEnemy(e, R.dmg, { src: 'skill', pos: e.centerPos() });
      if (e.alive && e.st && !C.stunImmune(e)) { e.st.stun = (e.st.stun || 0) + 1; C.stun(e, 0.05); } // (+1 s: past the stun's own wearing off with each new one)
    }
  }
  function chargeEnd(R, why) {
    if (A.charge === R) A.charge = null;
    if (A.guard) A.guard.until = G.game.time + (R.m.x_guard ? 2 : 0.3);
    P.dragT = 0;
    const d = R.d;
    if (why) {
      // met a wall (or a guardian that would not give): a crash on the shield's face
      const o = P.chestPos(), wh = why === 'wall' ? G.world.raycast(o, d, 1.4, { bars: true }) || G.world.raycast(P.pos.clone().setY(P.pos.y + 0.45), d, 1.4, { bars: true }) : null;
      if (wh || why === 'boss') {
        const at = wh ? wh.point.clone() : P.pos.clone().addScaledVector(d, 0.8).setY(P.pos.y + 1.15), n = wh && wh.normal ? wh.normal.clone() : d.clone().negate();
        // (no flash of light: an arm's length from the stone any lamp burned the wall white; the sparks are the light of it. The chips
        // small: they fly up at the face)
        G.fx.sparks(at, n, 22, 0xffd8a0, 7); G.fx.dust(at, n, 0x8a8070, 8);
        if (wh) {
          G.fx.debris(at, G.world.mats.rock, 4, 0.09, 4); G.fx.decal(at, n, 'crack', 0.9);
          // (stone dust shaken down off the face of it, at the head's height: the blow itself is at the chest, below the view and, seen
          // from behind, behind the body; and the feet's skid)
          const pf = at.clone().addScaledVector(n, 0.2); pf.y = Math.max(pf.y, P.pos.y + 1.45);
          G.fx.dust(pf, n, 0x8a8070, 10); G.fx.smoke(pf, 4, 0.5, 0x6a6258, 0.6, 1.2);
          G.fx.dust(P.pos.clone().setY(P.pos.y + 0.05), V(-d.x, 0.6, -d.z), 0x8a8070, 6);
        }
        if (G.sfx.shieldSlam) G.sfx.shieldSlam(at, !!wh);
        P.addShake(0.45);
        P.vel.x = -d.x * 2.5; P.vel.z = -d.z * 2.5; // (thrown back a step off it)
        return;
      }
    }
    P.vel.x = d.x * 4; P.vel.z = d.z * 4; // (run out: the weight carries on a little)
  }
  // the guard of 盾突進 (combat.js damagePlayer, by way of G.Classes.shieldAbsorb: hooked in A.init): what comes from in front of the view
  A.rushGuard = function (dmg, info) {
    const g = A.guard;
    if (!g || !(dmg > 0) || G.game.time > g.until || G.game.area !== g.area || info.fixed || info.src === 'dot' || info.src === 'fall') return dmg;
    const a = info.attacker, from = info.pos || (a && a.pos); if (!from) return dmg;
    const dx = from.x - P.pos.x, dz = from.z - P.pos.z, l = Math.hypot(dx, dz); if (l < 0.35) return dmg;
    const f = P.forward(), fl = Math.hypot(f.x, f.z) || 1;
    if ((dx * f.x + dz * f.z) / (l * fl) < Math.cos(70 * Math.PI / 180)) return dmg;
    const at = P.pos.clone(); at.y += 1.15; at.x += dx / l * 0.8; at.z += dz / l * 0.8;
    G.fx.sparks(at, V(dx / l, 0.3, dz / l), 8, 0xffd8a0, 5); G.sfx.impact(at, 'metal');
    return dmg * (1 - g.cut);
  };

  // ---------------- ally skeletons ----------------
  // o (亡者の軍勢's upgrades, ultimates.js): { bow (a hooded one with a longbow, shooting from afar), shield (a shield on its arm; the
  // drawing of the foes is C.tauntOf), poison (its blows poison), focus() (the foe it is to go for first, null: the nearest), focusK (its
  // damage on that one), yaw (the way it stands as it comes up) }. Returns the ally ({ ent, bow, ... }: what the upgrades read)
  const BOW = { range: 20, near: 6, cd: 1.2, speed: 60 };
  A.summonSkeleton = function (pos, dur, dmg, boom, o) {
    const sk = C.curSk;
    o = o || {};
    const def = o.bow ? G.ENEMY_BY_ID.ff_archer || G.ENEMY_BY_ID.skeleton_bone : G.ENEMY_BY_ID.skeleton_bone;
    const m = G.enemies.buildModel(def, { ally: true, shield: !!o.shield && !o.bow });
    { const fl = G.world.floorBelow(pos.x, pos.y + 1.5, pos.z); if (fl > -50) pos.y = fl; }
    m.group.position.copy(pos);
    G.scene.add(m.group);
    // it climbs out of a dark circle in the floor, through a burst of bone
    G.vfx.area(pos.clone(), 1.3, 'dark', 1.5, { col: [0x2a2028, 0x6a5a68] }); G.vfx.spikes([pos.clone()], { kind: 'bone', r: 1.4, h: 0.8, n: 5, dur: 0.45 });
    G.fx.smoke(pos.clone().add(V(0, 0.3, 0)), 8, 1, 0x3a2a4a, 1, 1);
    const ent = { pos: pos.clone(), vel: V(), yaw: o.yaw || 0, radius: 0.4, height: 1.8, def, anim: m, cd: 0, walk: 0, atk: 0 };
    let seekT = 0;
    // one blow on e (an arrow loosed at him for a bowman): the foe pointed out takes more of it; poison on it with 骨の毒
    const blow = (e) => {
      const k = o.focusK && o.focus && o.focus() === e ? o.focusK : 1;
      const info = { src: 'ally', sk, noMarker: true };
      if (o.poison) { info.elem = 'poison'; info.elemChance = 1; }
      if (o.bow) {
        const from = ent.pos.clone().add(V(0, 1.5, 0)), dir = C.aimAt(e, from, BOW.speed).sub(from).normalize();
        C.spawnProjectile({ kind: 'arrow', pos: from.clone().addScaledVector(dir, 0.6), vel: dir.multiplyScalar(BOW.speed), grav: 2, owner: 'player', dmg: dmg * k, radius: 0.12, info });
        G.sfx.launcher('crossbow');
        return;
      }
      info.pos = e.centerPos(); C.damageEnemy(e, dmg * k, info); G.sfx.melee(true);
      if (o.poison) G.fx.sparks(info.pos, null, 6, 0x8ad040, 3);
    };
    return C.addAlly({
      t: dur, ent, bow: !!o.bow, shield: !!o.shield && !o.bow,
      info() { return { icon: '💀', name: 'スケルトン', t: this.t, tMax: dur }; },
      update(dt) {
        ent.cd -= dt; seekT -= dt;
        const f = o.focus ? o.focus() : null;
        const e = f && f.alive && !f.unseen && f.pos.distanceTo(ent.pos) < 30 ? f : C.prey(ent.pos, 30);
        let moving = false;
        if (e) {
          const to = e.pos.clone().sub(ent.pos); to.y = 0; const l = to.length();
          ent.yaw = Math.atan2(to.x, to.z);
          if (o.bow) {
            // a bowman keeps off: in to BOW.range (or till it sees him), back from under BOW.near, and looses from there
            if ((l > BOW.range || seekT > 0) && l > BOW.near) { G.enemies.groundMove(ent, to.x / l, to.z / l, 5.5, dt); moving = true; }
            else if (l < BOW.near) { G.enemies.groundMove(ent, -to.x / l, -to.z / l, 4, dt); moving = true; }
            if (l <= BOW.range && ent.cd <= 0) {
              if (G.world.los(ent.pos.clone().add(V(0, 1.5, 0)), e.centerPos())) { ent.cd = BOW.cd; ent.atk = 0.4; blow(e); }
              else { seekT = 0.8; ent.cd = 0.3; }
            }
          } else if (l > e.radius + 1.2) { G.enemies.groundMove(ent, to.x / l, to.z / l, 5.5, dt); moving = true; }
          else if (ent.cd <= 0) { ent.cd = 0.9; ent.atk = 0.4; blow(e); }
        } else {
          const to = P.pos.clone().sub(ent.pos); to.y = 0; const l = to.length();
          if (l > 4) { G.enemies.groundMove(ent, to.x / l, to.z / l, 6, dt); moving = true; ent.yaw = Math.atan2(to.x, to.z); }
        }
        ent.atk = Math.max(0, ent.atk - dt);
        ent.walk += moving ? dt * 9 : 0;
        m.group.position.copy(ent.pos); m.group.rotation.y = ent.yaw;
        m.animate({ walk: ent.walk, moving, atk: ent.atk > 0 ? 1 - ent.atk / 0.4 : 0, t: G.game.time, flinch: 0, state: 'chase' });
      },
      remove(gone) { G.scene.remove(m.group); G.fx.smoke(ent.pos, 6, 1, 0x3a4a5a, 1, 1); if (boom && !gone) C.explode(ent.pos.clone().add(V(0, 1, 0)), 4, boom, { src: 'skill', sk, color: 0x9ab0c0 }); },
    });
  };

  // ---------------- grenades ----------------
  // ---- how many of a throwable are to hand: the 擲弾兵's fragmentation grenades never run out (classes.js CL.infFrag), with none in the
  // pockets too. Used by the readied throw (grenhold.js), the grenade launcher (weapons.js), the T key and the HUD ----
  A.grenInf = (id) => id === 'g_frag' && !!(G.Classes && G.Classes.infFrag && G.Classes.infFrag());
  A.grenHave = (id) => (A.grenInf(id) ? Infinity : (P.grenades && P.grenades[id]) || 0);
  A.grenOwned = function () {
    const o = Object.keys(P.grenades || {}).filter((k) => P.grenades[k] > 0);
    if (A.grenInf('g_frag') && o.indexOf('g_frag') < 0) o.unshift('g_frag');
    return o;
  };
  // one is used: none is taken for the endless kind, nor 30% of the time with 再利用
  A.grenSpend = function (id) {
    if (A.grenInf(id)) return;
    if (!(P.has('g_refund') && Math.random() < 0.3)) P.takeItem(id);
  };
  // ---- between players (the match after a run, GM.bout) nothing carried is used: not the flask, the kit, what is drunk or set down, what
  // mends or raises a thing, nor what is thrown - but the 擲弾兵's endless grenades, which are that class's own. A grenade launcher fires
  // what is carried as ever. itemOff: is it so now (id: of this throwable)? itemNo: the same, and it is said ----
  A.itemOff = (id) => !!G.game.bout && !(id && A.grenInf(id));
  A.itemNo = function (id) { if (!A.itemOff(id)) return false; G.ui.toastSmall('対戦中は使えない'); G.sfx.ui('deny'); return true; };
  // the throwable a readied throw takes: the chosen kind, else the first that may be thrown; null: none
  A.grenThrow = function () { const ok = (id) => A.grenHave(id) > 0 && !A.itemOff(id); return ok(P.grenadeSel) ? P.grenadeSel : A.grenOwned().find(ok) || null; };
  // is a kind of throwable worth choosing (a match: to throw the endless one, or for the launcher)?
  A.grenAny = () => !A.itemOff() || A.grenInf('g_frag') || (P.weapons || []).some((w) => w && w.def && w.def.arch === 'gl');
  // the chosen kind, or (none of it left) the first one there is, the way the readied throw picks (GrenHold.toggle); null: nothing
  A.grenPick = function () {
    if (A.grenHave(P.grenadeSel) > 0) return P.grenadeSel;
    const o = A.grenOwned()[0]; if (!o) return null;
    P.grenadeSel = o; if (G.GrenHold) G.GrenHold.refresh(); G.ui.refreshItems();
    return o;
  };
  A.cycleGrenade = function () {
    const owned = A.grenOwned();
    if (!owned.length) return;
    const i = owned.indexOf(P.grenadeSel);
    P.grenadeSel = owned[(i + 1) % owned.length];
    G.sfx.ui('click');
    G.ui.refreshItems();
  };
  A.releaseGrenade = function (id, under) {
    const it = G.ITEM_BY_ID[id], d = it.data;
    const { o, vel } = G.GrenHold.launch(under);
    const dmg = C.scale(d.dmg);
    const kind = id === 'g_dyna' ? 'dyna' : 'grenade';
    const pr = { kind, pos: o, vel, grav: 18, owner: 'player', dmg, radius: 0.12, life: 10, info: { src: 'explosion', grenade: true, rk: 'g:' + id, shieldMul: d.shieldMul || 1, emp: !!d.emp } };
    pr.fuse = d.fuse; pr.bounce = true; pr.explode = d.r;
    if (d.sticky) { pr.sticky = true; pr.bounce = false; }
    if (d.impact) pr.bounce = false; // (it breaks on what it meets first: combat.js, a projectile that bursts and does not bounce)
    pr.look = 'gl_' + id; // its own model and trail (grenfx.js)
    pr.onDetonate = (p) => A.grenadeEffect(id, p.pos.clone(), dmg);
    C.spawnProjectile(pr);
    G.sfx.throwG();
    G.buffs.emit('onGrenade', { id });
    G.ui.refreshItems();
  };
  // A throwable going off: a thrown one, a grenade launcher's round (weapons.js W.glLoad), a little one クラスター弾 scattered. x (all of it may
  // be left out): r the blast's radius (the throwable's own if not), k what its lasting fire or gas goes by in place of the depth (the
  // launcher's damage / 120), info more on the blast (the launcher, its element), elem2 a second status the blast puts on (霜嵐's cold),
  // child: one of the little ones (smaller in all, scatters none)
  A.grenadeEffect = function (id, pos, dmg, x) {
    x = x || {};
    const d = G.ITEM_BY_ID[id].data, R = x.r || d.r || 4, ch = !!x.child, cm = ch ? 0.35 : 1;
    const fl = G.world.floorBelow(pos.x, pos.y + 0.3, pos.z);
    const ground = V(pos.x, fl > -50 ? fl : pos.y, pos.z);
    const info = Object.assign({ src: 'explosion', grenade: true, shieldMul: d.shieldMul || 1, emp: !!d.emp, el: G.Elem.GREN[id] || null, gid: id }, x.info || {});
    if (ch) { info.isCluster = true; info.small = true; }
    const rb = d.bane ? R : R * (1 + (P.stats.explosionRadius || 0));   // (the phial of ill is no blast: its reach is its own)
    if (G.GrenFX) G.GrenFX.boom(id, pos, ground, Object.assign({}, d, { r: R, rb })); // what this one looks and sounds like on top of the shared blast below (rb: the blast's real radius)
    // the phial of ill (強酸瓶): no blast, no damage - every foe within its radius marked for d.bane s (combat.js C.bane: damage
    // taken +40%; a guardian's every part). It scatters no little ones
    if (d.bane) { for (const e of G.enemies.inRadius(pos, R)) C.bane(e, d.bane); return; }
    // クラスター弾 (擲弾兵): three little ones of the same kind (35% of the damage, 55% of the radius), not from a little one
    if (!ch && G.Classes && G.Classes.clusterAll()) A.grenScatter(id, pos, dmg, R, x);
    if (x.el2) for (const e of G.enemies.inRadius(pos, rb + 0.6)) G.Elem.give(e, x.el2, { iceSlow: x.iceSlow }); // (霜嵐's ice, before the blast: weapons.js W.glLoad)
    // 発煙弾: no blast - the can lies where it came to rest and pours out a cloud of its own size (not a launcher's blast or the blast
    // boons: a little one's 55%) that spreads in a second and lasts d.dur s (a little one's 60%): combat.js updateZones, vfx.js VX.smokeCloud
    if (d.zone === 'smoke') { C.zone(ground, d.r * (ch ? 0.55 : 1), d.dur * (ch ? 0.6 : 1), 'smoke', 0, { can: 1 }); return; }
    if (d.blackhole) {
      C.zone(ground, R, d.blackhole * (ch ? 0.6 : 1), 'gravity', 0, { noCore: true, onEnd: () => C.explode(ground.clone().add(V(0, 1, 0)), R * 0.7, dmg, Object.assign({}, info, { color: 0xa070ff })) });
      G.sfx.magic(pos, 'dark'); G.sfx.rumble(d.blackhole * (ch ? 0.5 : 1), ch ? 0.3 : 0.6);
      return;
    }
    if (d.stun) {
      G.fx.flash(pos, 0xffffff, ch ? 60 : 120, 0.3, ch ? 15 : 30); G.fx.add.spawn(pos.x, pos.y, pos.z, 0, 0, 0, 0.3, ch ? 3 : 6, 10, 2, 2, 2, 1, 0, 0);
      for (const e of G.enemies.inRadius(pos, R)) C.stun(e, d.stun * (ch ? 0.5 : 1));
      G.sfx.explosion(pos, 0.3);
      const dp = P.pos.distanceTo(pos); if (!ch && dp < 12 && G.world.los(G.camera.position, pos)) G.ui.whiteFlash(1 - dp / 12);
      return;
    }
    if (id === 'g_cryo') for (const e of G.enemies.inRadius(pos, R)) G.Elem.wet(e); // (water with its ice: the foes freeze - element.js EL.wet)
    C.explode(pos, R, dmg, Object.assign({}, info, { color: id === 'g_cryo' ? 0xbfe8ff : d.emp ? 0xa8d0ff : id === 'g_shock' ? 0xe0e8ff : undefined }));
    if (d.zone) { const v = d.zone === 'fire' ? 26 : 16; C.zone(ground, R, d.dur * (ch ? 0.6 : 1), d.zone, (x.k ? v * x.k : C.scale(v)) * cm, { el: G.Elem.GREN[id] || undefined }); }
    if (id === 'g_shock') for (const e of G.enemies.inRadius(pos, R)) C.chain(e, 2, dmg * 0.3, 8, { src: 'explosion' });
    if (d.emp) { G.fx.ring(ground, R, 0xa8d0ff, 0.5); G.sfx.zap(pos); for (const b of G.bosses.all()) if (b.emp) b.emp(pos, R); }
  };
  // ---- クラスター弾 (擲弾兵, classes.js CL.clusterAll): a throwable of yours going off scatters 3 little ones of its own kind, each going off as
  // that kind does with 35% of the damage and 55% of the radius (its fire or gas 35% as strong, 60% as long). They scatter none ----
  A.grenScatter = function (id, pos, dmg, R, x) {
    const d = G.ITEM_BY_ID[id].data, r = R * 0.55, k = x && x.k ? x.k : 0;
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2, sp = U.rand(3.5, 5.5);
      C.spawnProjectile({ kind: 'grenade', look: 'gl_' + id, lookS: 0.6, pos: pos.clone().add(V(0, 0.4, 0)), vel: V(Math.cos(a) * sp, U.rand(5, 8), Math.sin(a) * sp), grav: 18, owner: 'player',
        dmg: dmg * 0.35, radius: 0.08, life: 6, explode: r, fuse: U.rand(0.6, 1.0) * Math.min(1.6, (d.fuse || 1.4) / 1.4), bounce: true,
        info: { src: 'explosion', grenade: true, isCluster: true, small: true },
        onDetonate: (p) => A.grenadeEffect(id, p.pos.clone(), p.dmg, { r, k, child: true, info: x && x.info ? x.info : undefined }) });
    }
  };

  // ---------------- item keys: tap = use the selected item, hold = selection wheel ----------------
  const SLOTKEYS = [['grenade', 'g'], ['item1', 'c1']];
  A.press = null;
  A.wheelOpen = () => !!(A.press && A.press.wheel);
  A.updateItemKeys = function (dt) {
    if (I.hit('cycleGrenade') && (A.grenAny() || !A.itemNo())) A.cycleGrenade();
    // (the flask's key, js/flask.js: a tap uses the one chosen of the flask, the kit and the draughts, as it is let go; held, the wheel of
    // what there is, one kind or more. With nothing left in any of them: the flask's own word that it is empty, at once)
    if (I.hit('flask') && !A.press && G.Flask && !A.itemNo()) { if (G.Brew.list().some((id) => G.Brew.have(id))) A.press = { act: 'flask', slot: 'heal', t: 0 }; else G.Flask.use(); }
    if (!A.press) for (const [act, slot] of SLOTKEYS) if (I.hit(act)) { if (!(slot === 'g' && A.grenAny()) && A.itemNo()) break; A.press = { act, slot, t: 0 }; break; }
    const pr = A.press; if (!pr) return;
    if (I.down(pr.act)) {
      pr.t += dt;
      if (pr.slot === 'heal') {
        if (pr.t > 0.22 && !pr.wheel) { pr.wheel = true; G.ui.itemWheel('heal', G.Brew.list(), G.Brew.selId(), { head: '回復', entry: G.Brew.entry }); G.sfx.ui('open'); }
      } else if (pr.t > 0.22 && !pr.wheel) {
        const list = P.slotCells(pr.slot).map((id) => (id && (pr.slot !== 'g' || A.grenHave(id) > 0) ? id : null)); // a fixed ring: every cell keeps its place, empty ones stay empty
        if (list.some(Boolean)) { pr.wheel = true; G.ui.itemWheel(pr.slot, list, pr.slot === 'g' ? P.grenadeSel : P.selItem(pr.slot)); G.sfx.ui('open'); }
      }
      if (pr.wheel) { G.ui.itemWheelMove(I.mx, I.my); }
      return;
    }
    // released
    if (pr.wheel) {
      const id = G.ui.itemWheelClose();
      if (id) { if (pr.slot === 'heal') G.Brew.choose(id); else if (pr.slot === 'g') { P.grenadeSel = id; G.GrenHold.refresh(); } else P.isel[pr.slot] = id; G.sfx.ui('click'); G.ui.refreshItems(); }
    } else if (pr.slot === 'heal') G.Flask.useChosen();
    else if (pr.slot === 'g') {
      // readying a throwable takes the hands: what else had them is put down (player.js stopActions); the key again puts it away
      if (!G.GrenHold.active() && A.grenThrow()) { if (P.handsBlocked()) { A.press = null; return; } P.beginHands('grenade'); }
      G.GrenHold.toggle();
    }
    else A.useSlot(pr.slot);
    A.press = null;
  };
  A.useSlot = function (slot) {
    const id = P.selItem(slot);
    if (!id) { const S = G.ITEM_SLOTS.find((s) => s.id === slot); G.ui.toastSmall(`${S.icon} 消耗品を持っていない`); G.sfx.ui('deny'); return; }
    G.GrenHold.putAway(true);
    A.useItemId(id);
  };
  // ---------------- use all: every one of a kind queued, used one after another (each with its own motion) ----------------
  A.useQueue = null; // { id, left }
  A.queueUse = function (id, n) {
    const it = G.ITEM_BY_ID[id]; if (!it || n < 1 || A.itemNo()) return;
    A.useQueue = { id, left: n };
    G.ui.toastSmall(`${it.icon} ${it.name} を${n}個まとめて使う — 撃つ・ほかの消耗品で中止`);
  };
  A.cancelUseQueue = function (why) { if (!A.useQueue) return; A.useQueue = null; if (why) G.ui.toastSmall(why); };
  A.tickUseQueue = function () {
    const q = A.useQueue; if (!q) return;
    if (P.dead || !G.game.run || A.itemOff()) { A.useQueue = null; return; }
    if (I.mpressed[0] && G.game.state === 'playing') { A.cancelUseQueue('🍶 まとめて使うのを中止した'); return; }
    if (G.ItemAnim.busy() || G.game.state !== 'playing') return;
    const have = P.itemCount(q.id);
    if (q.left <= 0 || !have) { A.useQueue = null; return; }
    A.useItemId(q.id, true);
    if (P.itemCount(q.id) < have) q.left--;
    else A.useQueue = null; // refused (HP already full, no room to set it down ...): its own message says why
    if (q.left <= 0) A.useQueue = null;
  };
  // ---------------- an item in the hands put down by a fresh press of fire or of the sights ----------------
  // A press of either button that was not down already (down now and up the frame before, or pressed and let go within one frame - the
  // mobile buttons and a quick click alike) puts the item in the hands down the way any other action does (player.js stopActions: given
  // back if it has not taken effect yet, kept if it has; its sounds cut off), stops a queue, and brings the weapon back up over a weapon's
  // own draw (weapons.js equip: 0.35 s). A button held on through that then fires / aims with no new press. A button already down when
  // the use began does nothing until it is let go and pressed again. Not a throwable (no usingId), not with the bag, a sheet or the wheel up
  const USE_CUT_RAISE = 0.35;
  A.useCut = null;   // { fire, ads }: what cut the last use short, while the weapon comes back up
  const btnPrev = [false, false];
  A.tickUseCut = function () {
    const W = G.weapons, IA = G.ItemAnim;
    const fresh = (b, j) => !!((I.mpressed[b] && (!btnPrev[j] || I.mreleased[b])) || (I.mouse[b] && !btnPrev[j]));
    const f = fresh(0, 0), a = fresh(2, 1);
    btnPrev[0] = !!I.mouse[0]; btnPrev[1] = !!I.mouse[2];
    if (!I.mouse[2]) W.heldHeavy = false;
    const uc = A.useCut;
    if (uc) {
      // (a gun that fires a shot a pull, or a burst, fires off the trigger's buffer: kept full while the trigger is held through the draw)
      const du = !!G.Dual && G.Dual.on() && G.Dual.sided(); // (a gun in each hand: each button its own)
      if (W.switchT > 0 && uc.fire && I.mouse[0]) { if (du) G.Dual.buf('L', 0.13); else W.trigBuf = Math.max(W.trigBuf || 0, 0.13); }
      if (W.switchT > 0 && uc.ads && du && I.mouse[2]) G.Dual.buf('R', 0.13);
      if (!(W.switchT > 0)) A.useCut = null;
    }
    if (!(f || a)) return;
    const id = A.usingId;
    if (!id || !IA.busy() || !IA.left(id)) return;
    if (G.game.state !== 'playing' || P.dead || P.pileState || (G.ui.statusOpen && G.ui.statusOpen()) || A.wheelOpen() || (G.InvUI && G.InvUI.isOpen && G.InvUI.isOpen())) return;
    // (never back later than the use itself would have ended: the draw is cut to what was left of the motion)
    const raise = Math.min(USE_CUT_RAISE, IA.left(id)[1]);
    A.cancelUseQueue('🍶 まとめて使うのを中止した');
    P.beginHands('aim');
    W.switchT = Math.max(W.switchT || 0, raise);
    A.useCut = { fire: f, ads: a };
    if (a && P.meleeMode) W.heldHeavy = true;   // (melee.js: the heavy blow, which wants a fresh press, starts when the draw is done if the button is still down)
  };
  // ---------------- an item in the hands: slow, no run ----------------
  // From the start of its motion to its end (the flask, the kit and every item used with a motion - not a throwable, which sets no
  // usingId) you move at A.USE_MOVE of your pace and do not run (a jump is free: player.js). Anything that makes a use quicker (手際,
  // itemanim.js IA.useMul / the flask's F.timeMul) shortens this with it. A slide, the grapple, or a skill that moves you (A.MOVE_SK)
  // puts the item down (player.js cutUse: one that has not taken effect yet is given back)
  A.USE_MOVE = 0.6;
  A.slowUse = () => !!(A.usingId && G.ItemAnim.busy() && G.ItemAnim.left(A.usingId));
  A.MOVE_SK = new Set(['dash', 'dash2', 'blink', 'leap', 'flight', 'lunge', 'rewind', 'sk_rushcut', 'sk_shieldrush', 'ult_breach']);
  // ---------------- utility items ----------------
  A.useItemId = function (id, fromQueue) {
    if (P.duelLock) { G.sfx.ui('deny'); return; } // sealed in a duel (duel.js)
    if (A.itemNo()) return;
    if (!fromQueue && A.useQueue) A.useQueue = null; // using anything by hand ends a queue
    const it = G.ITEM_BY_ID[id], d = it.data;
    if (d.revive) { G.ui.toastSmall('🧚 所持しているだけで効果を発揮'); return; }
    if ((d.heal || d.brew) && P.hp >= P.stats.maxHp && !d.temp && !d.maxHp && !d.os && !d.cleanse && !d.ambrosia) { G.ui.toastSmall('❤️ HPは最大'); G.sfx.ui('deny'); return; }
    // (the spirit: not drunk while nothing is cooling down - it is kept)
    if (d.rekindle && !A.anyCooling()) { G.ui.toastSmall(`${it.icon} クールタイム中のスキルがない`); G.sfx.ui('deny'); return; }
    // the same item already in the hands: the key again changes nothing. Another one: the one in the hands is put down (given back if it
    // has not taken effect yet) and this one is used (player.js stopActions)
    if (G.ItemAnim.busy() && G.ItemAnim.left(id)) return;
    if (P.handsBlocked() || !P.itemCount(id)) return;
    if (d.chest) {
      const w = G.world; const f = P.forward(); f.y = 0; f.normalize(); const pt = P.pos.clone().addScaledVector(f, 2.5);
      if (!(w.boxFree(pt.x - 0.7, pt.y + 0.05, pt.z - 0.7, pt.x + 0.7, pt.y + 1, pt.z + 0.7) && w.groundAt(V(pt.x, pt.y + 0.3, pt.z), 0.3, 1) > -Infinity)) { G.ui.toastSmall('🗺️ ここには出せない'); return; }
    }
    P.beginHands(fromQueue ? 'queue' : 'item');
    if (!P.takeItem(id)) return;
    G.ui.refreshItems();
    A.usingId = id;   // (what is in the hands: given back if it is put down before it takes effect)
    G.ItemAnim.play(G.ItemAnim.kindOf(id), id, () => A.applyItem(id), () => { if (A.usingId === id) A.usingId = null; });
    // centre gauge until the item takes effect (hudextra.js): every item used with a motion, the healing and the boosting alike
    P.healGauge = { t: 0, id, over: d.over || 0, icon: it.icon };
  };
  // a skill or the ultimate cooling down (or short of its charges): what the spirit (火酒) has to work on
  A.anyCooling = () => P.skills.some((sk) => sk && (sk.cd > 0 || (sk.maxCharges && sk.charges < sk.maxCharges)));
  A.applyItem = function (id) {
    const u = { id };
    const it = G.ITEM_BY_ID[id], d = it.data;
    if (d.heal) {
      // (heal over time - 包帯, 再生の薬: used again while the last one still heals, what it had left is kept, its time added on, the
      // rate the same; it was thrown away, the time started again)
      if (d.over) { const hps = d.heal / d.over, key = 'regen_' + u.id, cur = P.temps.get(key), left = cur && cur.t > 0 ? cur.t : 0; C.temp(key, d.over + left, { hpRegen: hps }, it.icon); }
      else C.heal(d.heal);
      G.sfx.drink(); setTimeout(() => G.sfx.heal(), 300);
    }
    if (d.maxHp) { P.permMaxHp += d.maxHp; P.recalc(); }
    if (d.ambrosia) C.temp('ambrosia', d.ambrosia, {}, it.icon, '神酒'); // (combat.js: half of each hit taken comes straight back)
    if (d.os) { C.overshield(d.os); G.sfx.mech('cell'); G.fx.bubble(P.chestPos(), 1.2, 0xa8d0ff); }
    if (d.cleanse) { P.st = {}; P.elLeak = 0; P.elBrittle = 0; P.au = null; } // (what a reaction left on you, too: element.js)
    if (d.resist) C.temp('item_resist', d.resist, { statusRes: 0.7, dotRes: 0.5 }, it.icon, '状態異常耐性'); // status time -70%, burn / poison damage -50% (see player.js updateStatuses)
    if (d.temp) C.temp('item_' + u.id, d.dur, d.temp, it.icon);
    if (d.brew) G.Brew.apply(id);
    if (d.slowmo) { G.game.slowTime(0.5, d.slowmo); G.ui.tint('chrono', d.slowmo); }
    if (d.cdReset) { C.cdResetAll(); G.sfx.magic(P.pos); }
    // the spirit: every skill and the ultimate ready again (their charges full)
    if (d.rekindle) { for (const sk of P.skills) if (sk) { sk.cd = 0; if (sk.maxCharges) sk.charges = sk.maxCharges; } G.sfx.magic(P.pos); G.fx.bubble(P.chestPos(), 1.0, 0xc86a30); }
    if (d.turret) { const a = aim(5); C.spawnTurret(a.floorPt, d.turret, C.scale(26)); }
    if (d.decoy) { const a = aim(6); C.addDecoy(a.floorPt, d.decoy, 0); }
    if (d.grapple) P.grappleCd = 0;
    if (d.invis) { C.temp('invis_item', d.invis, { invis: 1 }, '👻'); }
    if (d.ward) { P.wardT = d.ward; G.fx.bubble(P.chestPos(), 3.2, 0xd0b0ff); G.sfx.magic(P.pos); }
    if (d.refill) { for (const w of G.Dual.all(P)) w.mag = G.weapons.stats(w).mag; G.sfx.mech('magIn'); }
    if (d.chest) {
      const w = G.world;
      const s = G.game.chestSpot(1);
      if (s) {
        G.Props.chest(w, s.x, s.z, s.y, s.ry, 1);
        w.flushDeferred();
        G.fx.smoke(V(s.x, s.y, s.z), 8, 1, 0x8a7a50, 0.5, 1); G.sfx.coins(4);
      } else { P.addItem(id, 1); G.ui.toastSmall('🗺️ ここには出せない'); return; }
    }
    G.ui.refreshItems();
    G.ui.toastSmall(`${it.icon} ${it.name}`);
  };

  // ---------------- grapple rope visuals ----------------
  let rope, hook, marker, anchorMk;
  const SEG = 28;
  function buildRope() {
    const geo = new THREE.CylinderGeometry(0.018, 0.018, 1, 5, 1); geo.translate(0, 0.5, 0); geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0x3a3632, metalness: 0.7, roughness: 0.5 });
    rope = new THREE.InstancedMesh(geo, mat, SEG); rope.frustumCulled = false; rope.visible = false;
    G.scene.add(rope);
    hook = new THREE.Group();
    const im = new THREE.MeshStandardMaterial({ color: 0x8a8a8a, metalness: 1, roughness: 0.3 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 6), im); shaft.rotation.x = Math.PI / 2; hook.add(shaft);
    for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.22, 5), im); const a = i / 3 * Math.PI * 2; c.position.set(Math.cos(a) * 0.08, Math.sin(a) * 0.08, -0.12); c.rotation.set(-Math.PI / 2 + Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); hook.add(c); }
    hook.visible = false; G.scene.add(hook);
    marker = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 24), new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true, opacity: 0.85, depthTest: false, side: THREE.DoubleSide }));
    marker.renderOrder = 20; marker.visible = false; G.scene.add(marker);
    anchorMk = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.45, 24), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    anchorMk.visible = false; G.scene.add(anchorMk);
  }
  A.rebuildVisuals = function () { G.scene.add(rope, hook, marker, anchorMk); };
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = new THREE.Vector3(), zAxis = new THREE.Vector3(0, 0, 1);
  // the chains of 鉄鎖: one from your hand to each foe of the list until it is in or comes no nearer, 0.35 s at the least; done: once, as the last of them is
  // (through your own eyes they run out of the fists, skillcast_c.js, and these are for the others; once the hands are taken off them - a shot fired - these
  // take over, from under the view)
  A.chainsTo = function (list, done) {
    const L = list.map((e) => ({ e, l: 1e9, still: 0, on: true })), H = (A.hauled = { on: list.slice(), t: G.game.time, seen: G.game.time + 0.1 }), w0 = G.world; let t = 0;
    A.flow((dt) => {
      if (G.world !== w0) { H.on = []; return false; }
      t += dt; let any = false; const h = P.handPos(), own = !(G.avatar.tpK > 0.3), low = own ? G.camera.localToWorld(V(-0.2, -0.95, -0.25)) : null;
      for (const c of L) {
        if (!c.on) continue;
        const e = c.e, l = Math.hypot(P.pos.x - e.pos.x, P.pos.z - e.pos.z);
        if (t > 0.35) { c.still = l > c.l - 2 * dt ? c.still + dt : 0; if (!e.alive || e.removed || t > 1.5 || c.still > 0.2 || l < e.radius + 1.35) { c.on = false; H.on = L.filter((q) => q.on).map((q) => q.e); continue; } }
        c.l = l; any = true; c.h = G.vfx.hold(c.h, 'chain'); c.h.hide = own && G.game.time - H.seen < 0.1; c.h.from = low; c.h.set(h, e.centerPos(), 0.045, Math.min(0.25, 0.4 / Math.max(1, l)));
      }
      if (any) return true;
      H.on = []; if (done) done(); return false;
    });
  };
  A.updateRope = function (gr, pl) {
    const t = G.game.time;
    // aim preview marker
    const pv = pl.grapplePreview;
    marker.visible = false; // (the aim preview marker is off: the HUD hint below shows the target)
    G.ui.grappleHint(pv, gr.state, pl.grappleCd);
    if (gr.state === 'none') { rope.visible = hook.visible = anchorMk.visible = false; return; }
    const a = pl.handPos(), b = gr.hook;
    const dir = b.clone().sub(a); const L = dir.length();
    if (L < 0.01) { rope.visible = false; return; }
    const ndir = dir.clone().divideScalar(L);
    const side = V().crossVectors(ndir, V(0, 1, 0)); if (side.lengthSq() < 0.01) side.set(1, 0, 0); side.normalize();
    const up = V().crossVectors(side, ndir).normalize();
    // rope shape: a travelling wave while flying, slight sag while attached
    const flying = gr.state === 'firing' || gr.state === 'miss' || gr.state === 'retract';
    const pts = [];
    for (let i = 0; i <= SEG; i++) {
      const k = i / SEG;
      const p = a.clone().addScaledVector(dir, k);
      const env = Math.sin(k * Math.PI);
      if (flying) { const amp = Math.min(0.5, L * 0.04); p.addScaledVector(up, Math.sin(k * 18 - t * 40) * amp * env); p.addScaledVector(side, Math.cos(k * 13 - t * 30) * amp * 0.6 * env); }
      else p.y -= env * Math.min(0.3, L * 0.006);
      pts.push(p);
    }
    for (let i = 0; i < SEG; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const d = p1.clone().sub(p0); const l = d.length();
      q4.setFromUnitVectors(zAxis, d.divideScalar(l || 1));
      s4.set(1, 1, l);
      m4.compose(p0, q4, s4);
      rope.setMatrixAt(i, m4);
    }
    rope.instanceMatrix.needsUpdate = true;
    rope.visible = true;
    hook.visible = true;
    hook.position.copy(b);
    hook.quaternion.setFromUnitVectors(V(0, 0, -1), ndir);
    if (gr.state === 'attached') {
      anchorMk.visible = true;
      anchorMk.position.copy(gr.point).addScaledVector(gr.normal, 0.04);
      anchorMk.lookAt(gr.point.clone().add(gr.normal));
      anchorMk.scale.setScalar(1 + 0.25 * Math.sin(t * 12));
    } else anchorMk.visible = false;
  };
})();
// ================================================================ 組D: the newer upgrades of 矢の雨 / 鉄杭 / 巻き戻し (A.augD)
// The cases of castSkill hand them here (A.augD.*). Watched besides: a foe killed (combat.js killEnemy, wrapped: 広がる亀裂, 二度目の機会),
// a hit (preHit put on the upgrade itself: 弱点打ち) and the damage you have dealt, sampled for 巻き戻る傷 (A.update, wrapped).
(function () {
  const A = G.abilities, U = G.U, V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), VX = G.vfx;
  let P, C;
  const env = () => { P = G.player; C = G.combat; };
  const D = (A.augD = {});
  // PIN: 釘付け's slow; CHASE: 追い矢's pace (m/s); FINAL: 止めの斉射 (seconds of the rain at once); NAIL: 縫い付け's throw, how long it
  // flies, the stun at a wall; WEAK: 弱点打ち's crit; CRACK_R: 広がる亀裂's reach; SHADE: 時の影's decoy (s); WOUND: 巻き戻る傷's share and
  // reach; AGAIN_T / AGAIN: 二度目の機会's window and the share of the cooldown given back
  const K = (D.K = { PIN: 0.4, CHASE: 2, FINAL: 2, NAIL: 24, NAIL_T: 0.8, NAIL_STUN: 2, WEAK: 0.2, CRACK_R: 4, SHADE: 3, WOUND: 0.2, WOUND_R: 8, AGAIN_T: 4, AGAIN: 0.5 });
  const skm = (id) => A.skm(id);
  const live = (e) => e && e.alive && !e.ally;

  // ---- the hooks (once) ----
  let hooked = false;
  function install() {
    env();
    if (hooked) return; hooked = true;
    const hk = (skill, key, hooks) => { const b = G.BUFF_BY_ID[`sk_${skill}_${key}`]; if (b) b.hooks = Object.assign({}, b.hooks || {}, hooks); };
    // 弱点打ち: a foe whose defence is down is easier to strike true (any blow of yours)
    hk('sk_pile', 'x_weak', { preHit(c, n) { if (c.e && C.defDownOf(c.e) > 0) c.critAdd = (c.critAdd || 0) + K.WEAK * (n || 1); } });
  }
  D.install = install;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install); else setTimeout(install, 0);

  // ================= 矢の雨 =================
  // a foe the rain falls on, as combat.js updateZones reads it
  const inRain = (z, e) => live(e) && Math.hypot(e.pos.x - z.pos.x, e.pos.z - z.pos.z) < z.r && !(Math.abs(e.pos.y - z.pos.y) > 3 && !e.def.flyer) && !(G.Shrine && G.Shrine.cut(z.pos, e.pos));
  D.rain = function (z, m) {
    env(); install();
    if (!z || !C.zones.includes(z)) return;
    if (m.x_pierce) z.armorPierce = true; // 貫く矢 (combat.js: past the front armour and the shield)
    if (m.x_final) z.onEnd = volley; // 止めの斉射
    if (m.x_pin || m.x_chase) { z._pinned = new Set(); A.flow((dt) => rainTick(z, m, dt), 'arrowrain'); }
  };
  function rainTick(z, m, dt) {
    if (!C.zones.includes(z)) return false;
    const R = Math.random;
    // 追い矢: the rain drifts after the foes under it (the middle of them), over floor it can be laid on, never through a wall
    if (m.x_chase && dt > 0) {
      let n = 0, x = 0, zz = 0;
      for (const e of G.enemies.inRadius(z.pos, z.r)) if (inRain(z, e)) { n++; x += e.pos.x; zz += e.pos.z; }
      if (n) {
        const to = V(x / n - z.pos.x, 0, zz / n - z.pos.z), l = to.length();
        if (l > 0.3) {
          to.divideScalar(l);
          const step = Math.min(l, K.CHASE * m.x_chase * dt), nx = z.pos.x + to.x * step, nz = z.pos.z + to.z * step;
          const wall = G.world.raycast(V(z.pos.x, z.pos.y + 0.6, z.pos.z), to, step + 0.3, { bars: true });
          const fl = G.world.floorBelow(nx, z.pos.y + 1.5, nz);
          if (!wall && fl > -50 && Math.abs(fl - z.pos.y) < 1.2) {
            z.pos.set(nx, fl, nz);
            if (R() < dt * 10) G.fx.dust(V(nx + to.x * z.r * 0.9, fl + 0.05, nz + to.z * z.r * 0.9), V(0, 1, 0), 0x8a8070, 1);
          }
        }
      }
    }
    // 釘付け: a foe under it is slowed while he is (shafts driven in round his feet, a ring where he is held)
    if (m.x_pin) {
      for (const e of G.enemies.inRadius(z.pos, z.r)) {
        if (!inRain(z, e) || C.unmoved(e)) continue;
        C.slowFor(e, 0.25, K.PIN * m.x_pin);
        const ft = V(e.pos.x, e.pos.y + 0.06, e.pos.z), rr = Math.max(0.9, (e.radius || 0.5) * 2.2);
        if (!z._pinned.has(e)) { z._pinned.add(e); G.fx.ring(ft, rr, 0xd8c8a0, 0.5); }
        if (R() < dt * 5) { const a = R() * 6.283, d = rr * (0.5 + R() * 0.4), x = e.pos.x + Math.cos(a) * d, q = e.pos.z + Math.sin(a) * d; G.fx.tracer(V(x + 0.8, e.pos.y + 8, q), V(x, e.pos.y, q), 0xcfc0a0, 0.022, 0.12); }
      }
    }
    return true;
  }
  // 止めの斉射: as it ends, the last of it comes down all at once - FINAL seconds of it, together
  function volley(z) {
    env();
    const c = z.pos.clone(), r = z.r, dmg = z.dps * K.FINAL, R = Math.random, fall = 0.16;
    for (let i = 0; i < 70; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * r, x = c.x + Math.cos(a) * d, q = c.z + Math.sin(a) * d, h = R() * 2; G.fx.tracer(V(x + 1.2, c.y + 11 + h, q + 0.3), V(x, c.y, q), 0xcfc0a0, 0.022, fall); }
    G.sfx.whoosh(0.5, 0.9);
    A.task(() => {
      VX.nova(c, r, 0.12, { style: 'shock', dome: false });
      for (let i = 0; i < 16; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * r; G.fx.dust(V(c.x + Math.cos(a) * d, c.y + 0.05, c.z + Math.sin(a) * d), V(0, 1, 0), 0x8a8070, 2); }
      G.sfx.impact(c, 'stone'); P.addShake(0.12, c);
      const zz = { pos: c, r };
      for (const e of G.enemies.inRadius(c, r)) if (inRain(zz, e)) C.damageEnemy(e, dmg, { src: 'skill', sk: z.sk || 'arrowrain', proc: true, noMarker: true, armorPierce: !!z.armorPierce });
    }, fall, z.sk || 'arrowrain');
  }

  // ================= 鉄杭 =================
  // 縫い付け: the foe the stake strikes is thrown back along it with the stake in him; one that meets a wall is pinned to it
  const stake = () => {
    const g = new THREE.Group(), PG = G.Props.PG, iron = G.world.mats.iron;
    const rod = new THREE.Mesh(PG.box, iron); rod.scale.set(0.07, 0.07, 1.2); g.add(rod); // (thick enough to be seen in him from across a room)
    const tip = new THREE.Mesh(PG.cone, iron); tip.scale.set(0.12, 0.28, 0.12); tip.position.z = -0.68; tip.rotation.x = -Math.PI / 2; g.add(tip);
    G.scene.add(g); return g;
  };
  const drop = (g) => { if (g && g.parent) g.parent.remove(g); };
  D.nail = function (e, dir) {
    env();
    if (!live(e) || C.unmoved(e)) return;
    const f = V(dir.x, 0, dir.z); if (f.lengthSq() < 1e-6) return; f.normalize();
    e.knockback(f, K.NAIL); e._blastHold = G.game.time + 0.35; // (while it flies it cannot dig its feet in: combat.js speedMul)
    const g = stake(), area = G.game.area;
    const put = (c) => { g.position.copy(c).addScaledVector(f, -0.25); g.lookAt(g.position.x - f.x, g.position.y, g.position.z - f.z); };
    put(e.centerPos());
    let t = 0, pv = 0;
    A.flow((dt) => {
      t += dt;
      if (!e.alive || e.dying || G.game.area !== area) { drop(g); return false; }
      const c = e.centerPos(); put(c);
      const sp = Math.hypot(e.vel.x, e.vel.z), hit = t > 0.03 && (e.rival ? C.metWall(e, f.x, f.z) : (e.hitWallFlag && sp >= 1) || (pv >= 1.5 && sp < 0.05));
      pv = sp;
      if (hit) { pin(e, f, g); return false; }
      if (t > K.NAIL_T) { G.fx.sparks(c, null, 5, 0xd8c8a0, 3); drop(g); return false; }
      return true;
    }, 'sk_pile');
  };
  function pin(e, f, g) {
    const c = e.centerPos(), wh = G.world.raycast(c, f, (e.radius || 0.5) + 1.5), at = wh ? wh.point.clone() : c.clone().addScaledVector(f, (e.radius || 0.5));
    e.vel.x *= 0.2; e.vel.z *= 0.2;
    C.stun(e, K.NAIL_STUN);
    // the stake driven on through him into the wall: its point in the stone, its end out of his chest
    g.position.copy(at).addScaledVector(f, -0.45); g.lookAt(g.position.x - f.x, g.position.y, g.position.z - f.z);
    G.fx.dust(at, V(-f.x, 0.3, -f.z), 0x7a6e5e, 9); G.fx.sparks(at, null, 10, 0xffd8a0, 5); G.fx.debris(at, G.world.mats.rock, 4, 0.2, 4);
    if (G.sfx.bodySlam) G.sfx.bodySlam(at); else G.sfx.impact(at, 'stone');
    G.sfx.impact(at, 'metal');
    if (P.pos.distanceTo(at) < 14) P.addShake(0.12, at);
    G.fx.dmgNum(c.clone().add(V(0, 0.5, 0)), '縫い付け', 'immune');
    const area = G.game.area;
    A.flow(() => { if (!e.alive || e.dying || !(e.st.stun > 0) || G.game.area !== area) { G.fx.sparks(g.position, null, 4, 0xd8c8a0, 3); drop(g); return false; } return true; }, 'sk_pile');
  }

  // ================= 巻き戻し =================
  // what you have dealt, sampled (for 巻き戻る傷): [{ t, d: the run's total so far }]
  D.dd = []; D.ddRun = null;
  function sample() {
    env();
    const run = G.game && G.game.run;
    if (!run || !P || !skm('rewind').x_wound) { if (D.dd.length) D.dd.length = 0; return; }
    if (D.ddRun !== run) { D.dd.length = 0; D.ddRun = run; }
    const t = G.game.time, L = D.dd;
    if (!L.length || t - L[L.length - 1].t >= 0.1 || t < L[L.length - 1].t) { L.push({ t, d: run.dmgDealt || 0 }); if (L.length > 80) L.shift(); }
  }
  const au = A.update;
  A.update = function () { const r = au.apply(this, arguments); try { sample(); } catch (err) { console.error(err); } return r; };
  // dealt since t0 (as far back as the samples go)
  D.dealtSince = function (t0) {
    const run = G.game && G.game.run; if (!run || !D.dd.length) return 0;
    let s = D.dd[0];
    for (const x of D.dd) if (x.t <= t0) s = x;
    return Math.max(0, (run.dmgDealt || 0) - s.d);
  };
  D.again = null;
  // sk: the rewind's slot; from: where you stood; t0: the moment you are taken back to
  // phase: 'cast' (as it is pressed: 時の影, where you stood) or 'end' (as the way back ends: 巻き戻る傷, 二度目の機会 - rewind.js); none, both
  D.rewind = function (sk, m, from, t0, phase) {
    env(); install();
    const now = phase !== 'end', end = phase !== 'cast';
    // 時の影: where you stood, a shade of you is left a moment, drawing the foes' eyes (combat.js decoy)
    if (m.x_shade && now) {
      const d = C.addDecoy(from.clone(), K.SHADE, 0);
      if (d && d.mat) { d.mat.color.setHex(0x10141c); d.mat.emissive.setHex(0x0c1a34); d.mat.opacity = 0.66; d.mc = [0.3, 0.42, 0.75]; } // (a dark shade, cold blue)
      VX.nova(from.clone(), 1.6, 0.25, { style: 'time', dome: false });
      G.fx.smoke(from.clone().add(V(0, 0.9, 0)), 8, 0.8, 0x8a96b0, 0.35, 0.9);
    }
    // 巻き戻る傷: what you dealt over the time wound back comes again, a share of it, to every foe round where you come back to
    if (m.x_wound && end) {
      const share = D.dealtSince(t0) * K.WOUND * m.x_wound;
      if (share > 0) {
        const c = P.pos.clone(), k = Math.max(0.1, 1 + (P.stats.dmg || 0) + (P.stats.skillDmg || 0)), dur = 0.3;
        VX.nova(c, K.WOUND_R, dur, { style: 'time', dome: false });
        G.fx.flash(c.clone().add(V(0, 1, 0)), 0x9ab0e0, 30, 0.25, 10);
        // (the share as it was dealt: not grown again by your damage boons)
        A.radial(c, K.WOUND_R, dur, (e) => { C.damageEnemy(e, share / k, { src: 'skill', sk: 'rewind', proc: true, noBuffs: true, noMarker: true }); G.fx.sparks(e.centerPos(), null, 8, 0xb0c4f0, 5); }, (e) => live(e));
      }
    }
    // 二度目の機会: a kill within the next seconds gives back half the cooldown (once)
    if (end) { D.again = m.x_again ? { until: G.game.time + K.AGAIN_T, sk, area: G.game.area } : null;
      if (D.again) VX.motes(P, 0x9ab0e0, K.AGAIN_T, 10); }
  };

  // ---- a foe killed (combat.js killEnemy, wrapped) ----
  const ke = G.combat.killEnemy;
  G.combat.killEnemy = function (e, info) {
    env();
    const had = live(e), h = had ? C.defHolder(e) : null;
    // (the 防御ダウン on him as he falls, read before the kill clears anything)
    const dd = had && h === e && e.defDown ? Object.keys(e.defDown).filter((id) => e.defDown[id].t > 0).map((id) => [id, e.defDown[id].v, e.defDown[id].t]) : null;
    const r = ke.apply(this, arguments);
    if (had && (!e.alive || e.dying) && !(info && info.src === 'clear')) { try { killed(e, info || {}, dd); } catch (err) { console.error(err); } }
    return r;
  };
  function killed(e, info, dd) {
    env();
    // 広がる亀裂: a foe whose defence was down falls, and the crack runs on into those round him (their time left as it was)
    if (dd && dd.length && skm('sk_pile').x_crack) {
      const c = V(e.pos.x, e.pos.y + 0.05, e.pos.z), from = e.centerPos(), dur = 0.22;
      const n = A.radial(c, K.CRACK_R, dur, (o) => {
        for (const [id, v, t] of dd) C.defDown(o, id, v, t, { raw: true });
        G.fx.beam(from, o.centerPos(), 0xe0a860, 0.06, 0.5); G.fx.sparks(o.centerPos(), null, 8, 0xffc880, 5);
      }, (o) => live(o) && o !== e);
      if (n) { VX.nova(c, K.CRACK_R, dur, { style: 'shock', dome: false }); G.fx.sparks(from, null, 12, 0xffc880, 6); }
    }
    // 二度目の機会
    const ag = D.again;
    if (ag && !info.ally && G.game.time <= ag.until && ag.area === G.game.area && P.skills.includes(ag.sk) && ag.sk.cd > 0) {
      D.again = null;
      const back = A.cdOf(ag.sk) * K.AGAIN;
      ag.sk.cd = Math.max(0, ag.sk.cd - back);
      G.fx.beam(e.centerPos(), P.chestPos(), 0x9ab0e0, 0.035, 0.3); G.fx.sparks(e.centerPos(), null, 6, 0xb0c4f0, 5);
      G.ui.toastSmall(`⏪ 二度目の機会：クールタイム-${Math.round(back * 10) / 10}秒`);
    }
  }
})();
