'use strict';
// Melee weapon slot (key 3): viewmodels, light combo (LMB), heavy blow (RMB), hit detection and special traits.
(function () {
  const W = G.weapons, U = G.U, I = G.input;
  const V = G.U.V;
  let P, mm = null; // current melee viewmodel {group, r, l, tip, def}
  const ms = { ph: 'idle', t: 0, dur: 0, hitAt: 0, hitDone: false, side: 1, combo: 0, lungeT: 0 };
  W.ms = ms;

  W.makeMelee = function (id, rar) { if (id !== 'fists') G.save.mark('items', id); return { id, def: G.armAt(G.MELEE_BY_ID[id], rar), lv: 0, atts: {}, ver: 0 }; }; // (atts: its 属性コア socket; rar: raised by the whetstone, data_weapons.js G.armAt)
  W.meleeStats = function (m) {
    const d = m.def, st = G.player.stats;
    // (read every frame: made again only when what it is made of changed - the weapon, your stats, 連射狂, 連斬, 武器の真髄)
    const dyn = (G.player && G.player.dynFireRate) || 0, spd = G.Classes ? G.Classes.meleeSpeed() : 1, way = !!(G.player && G.player.has && G.player.has('k_weaponway')), rm = G.Classes ? G.Classes.meleeRangeMul() : 1;
    const c = m._msc, brk = W.broken(m); // (worn to nothing: half its damage, durability.js)
    if (c && c.d === d && c.ver === m.ver && c.st === st && c.dyn === dyn && c.spd === spd && c.way === way && c.rm === rm && c.brk === brk) { W.meleeCut = c.cut; return c.s; }
    const s = Object.assign({}, d);
    // 連射速度 counts at half for the light swings (and slows them at half when it is negative); with 近接攻撃の間隔 at most -50% in all
    W.meleeCut = Math.min(0.5, (st.meleeCd || 0) + 0.5 * ((st.fireRate || 0) + dyn));
    s.swing = d.swing * (1 - W.meleeCut) / spd; // (連斬 of the 剣士: its own factor, past the -50% cap)
    s.dmg = d.dmg * (brk ? G.Dur.BROKEN : 1); // (no forge levels: the rarity is in d.dmg, data_weapons.js)
    s.critChance = (d.critChance || 0);
    s.range = (d.range + (st.meleeRange || 0)) * (G.Classes ? G.Classes.meleeRangeMul() : 1); // (間合い of the 剣士)
    if (way) { if (d.mcat === 'spear') s.range += 1; if (d.mcat === 'knife') s.swing *= 0.85; } // (武器の真髄)
    s.heavy = [d.heavy[0], d.heavy[1] * (1 - Math.min(0.5, (st.meleeRecover || 0) * 0.5)), d.heavy[2] * (1 - Math.min(0.6, st.meleeRecover || 0))];
    m._msc = { d, ver: m.ver, st, dyn, spd, way, rm, brk, cut: W.meleeCut, s };
    return s;
  };
  W.meleeKind = function (def) { return def.mcat === 'fist' ? 'jab' : def.mcat === 'spear' || def.id === 'm_rapier' ? 'thrust' : 'slash'; };
  W.meleeMoveMul = function () {
    if (!P || !P.meleeMode || !P.melee) return null;
    const heavy = ms.ph === 'hwind' || ms.ph === 'hrec';
    return P.melee.def.moveMul * (1 + (P.stats.meleeMove || 0)) * (heavy ? 0.45 : 1) * (gd.on ? 0.6 : 1);
  };
  W.meleeBusy = () => ms.ph !== 'idle';
  // the guard numbers shown on a weapon's hover card: [label, value]
  W.guardStats = (d) => (d.guard ? [['近接防御率', Math.round(d.guard[0] * 100) + '%'], ['近接防御量', '' + d.guard[1]], ['近接防御範囲', d.guard[2] * 2 + '°']] : [['近接防御', '不可']]);

  // ---------------- guard (hold reload with a melee weapon) ----------------
  // While held: walk only, no attacks. Hits from in front (within the weapon's arc) lose part of their damage; what was cut drains the gauge.
  // An empty gauge drops the guard (no stun). A guard can only be raised with at least GUARD_MIN of the gauge; one already up holds below that until it runs out.
  // After a drop or a refused start the key has to be let go and pressed again. After a short rest the gauge refills by itself.
  const gd = { on: false, lock: false, k: 0, g: 1, rest: 9, lastT: 0, flash: 0, kick: 0 };
  W.gd = gd;
  const GUARD_MIN = 0.25, GUARD_REST = 1.6, GUARD_REGEN = 0.09; // seconds without a blocked hit before it refills; share of the gauge per second (the same for every weapon)
  W.guarding = () => !!(gd.on && P && P.meleeMode);
  W.meleePhase = () => (ms.draw ? 'draw' : ms.ph);   // what the melee weapon is doing: idle / light / hwind / hrec / draw
  // the hand weapon's left hand and what the weapon is (castanim.js: a skill's motion of the left hand alone may take its place)
  W.meleeLeft = () => (mm ? { l: mm.l, model: mm.def.model } : null);
  // a swing or a heavy blow cut short (frozen solid, another action began: player.js stopActions): it ends where it is, no blow lands
  W.stopSwing = () => { if (ms.ph !== 'idle') { ms.ph = 'idle'; ms.t = 0; ms.lungeT = 0; ms.hitDone = true; } };
  W.endDraw = () => { ms.draw = null; };
  W.dropGuard = () => { if (gd.on) { gd.on = false; gd.lock = true; } };   // (up again once the key is let go and pressed again)
  // a mace and its shield (mace.js): the guard stays up through its light swings, and can be raised in the middle of one
  const isMace = (d) => !!d && d.mcat === 'mace';
  function guardTick(dt, blocked) {
    // in a duel (duel.js) the key only parries: no guard is raised, a press shows a quick parry stance
    if (G.Duel && G.Duel.mine()) {
      const dn = I.down('reload'); if (dn && !gd.pdn && !P.dead) G.Duel.press(); gd.pdn = dn;
      gd.on = false; gd.k = U.damp(gd.k, gd.pk > 0 ? 1 : 0, 22, dt); gd.pk = Math.max(0, (gd.pk || 0) - dt);
      gd.kick = Math.max(0, gd.kick - dt * 6); gd.flash = 0; if (gEl && gEl._key !== null) { gEl.classList.remove('on'); gEl._key = null; }
      return;
    }
    if (I.down('reload') && !gd.pdn && G.Classes) G.Classes.parryPress(); // 見切り (剣士): the moment the guard key goes down
    gd.pdn = I.down('reload');
    const g = P.melee.def.guard;
    // the gauge refills even while the melee weapon is put away (measured by game time since the last tick)
    const el = Math.min(5, Math.max(0, G.game.time - (gd.lastT || G.game.time))); gd.lastT = G.game.time;
    gd.rest += el;
    // (not while the guard is held up: it refills only once it is lowered)
    if (gd.rest > GUARD_REST && gd.g < 1 && !gd.on) gd.g = Math.min(1, gd.g + el * GUARD_REGEN);
    if (!I.down('reload')) gd.lock = false;
    const held = !!g && I.down('reload') && !blocked && (ms.ph === 'idle' || (ms.ph === 'light' && isMace(P.melee.def))) && !P.dead;
    if (held && !gd.on && !gd.lock && gd.g < GUARD_MIN) { gd.lock = true; gd.flash = 1; G.sfx.ui('deny'); }
    const want = held && !gd.lock;
    if (want && !gd.on) { G.sfx.mech('boltBack', 0, 0.5); P.beginHands('melee'); }
    if (gd.on && !want) W.guardEndT = G.game.time; // (盾打ち: the moment the guard comes down)
    gd.on = want;
    gd.k = U.damp(gd.k, gd.on ? 1 : 0, 16, dt);
    gd.flash = Math.max(0, gd.flash - dt * 3); gd.kick = Math.max(0, gd.kick - dt * 6);
    gd.pk = Math.max(0, (gd.pk || 0) - dt); gd.brk = Math.max(0, (gd.brk || 0) - dt * 2); // (a parry's beat, a broken guard's stagger: avatar.js)
    if (gd.on) { P.sprinting = false; P.sprintToggle = false; }
    guardUI();
  }
  // called by damagePlayer with the damage left after armour: returns what still gets through
  W.guardAbsorb = function (dmg, info) {
    P = G.player;
    if (!W.guarding() || info.fixed || info.src === 'dot' || info.src === 'fall') return dmg;
    const g = P.melee.def.guard; if (!g) return dmg;
    const from = info.pos || (info.attacker && info.attacker.pos); if (!from) return dmg;
    const dx = from.x - P.pos.x, dz = from.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.35) return dmg; // something on top of you (a puddle, a field) has no front
    const f = P.forward(); const fl = Math.hypot(f.x, f.z) || 1;
    if ((dx * f.x + dz * f.z) / (d * fl) < Math.cos(g[2] * Math.PI / 180)) return dmg;
    const pool = g[1] * (1 + (P.stats.guardHp || 0)), cut = Math.min(dmg * (G.Classes && G.Classes.guardFull() ? 1 : g[0]), gd.g * pool); // (剣士: +30% guard; 完全防御 of the 重装兵: all of it)
    gd.g = Math.max(0, gd.g - cut / pool); gd.rest = 0; gd.flash = 1; gd.kick = 1;
    if (G.Mace) G.Mace.store(cut / pool); // (a mace: into its next heavy blow)
    if (G.Dur) G.Dur.guard(cut / pool); // (it wears by it)
    G.buffs.emit('onGuard', { cut, amount: dmg }); // (受け流し, 金剛)
    const fw = P.forward();
    const at = P.eyePos().addScaledVector(fw, 0.9).add(V(0, -0.15, 0));
    G.fx.sparks(at, fw.clone().negate(), 10, 0xffe0a0, 6);
    G.sfx.impact(at, 'metal'); G.sfx.mech('boltFwd', 0, 0.6);
    P.addShake(0.12);
    if (gd.g <= 0) { gd.on = false; gd.lock = true; gd.brk = 1; G.ui.toastSmall('🛡️ 近接防御量が尽きた'); if (G.sfx.shieldBreak) G.sfx.shieldBreak(at); }
    return dmg - cut;
  };
  let gEl = null;
  // (W.guardSeen: { show, g, on, flash } of the one watched, drawn in place of your own - js/coop/watch.js)
  function guardUI() {
    const g = P.melee && P.melee.def.guard, gd = W.guardSeen || W.gd;
    if (!gEl) { gEl = G.Sights.make('guard-gauge', 'left', { mark: GUARD_MIN }); }
    const show = W.guardSeen ? gd.show : !!g && P.meleeMode && (gd.on || gd.g < 0.999);
    // (every frame: the DOM is written only when something changed)
    const h = (gd.g * 100).toFixed(1) + '%', key = (show ? 1 : 0) + (gd.on ? 2 : 0) + (gd.g <= 0 ? 4 : 0) + (gd.g < GUARD_MIN ? 8 : 0) + (gd.flash > 0.5 ? 16 : gd.flash > 0.05 ? 32 : 0) + h;
    if (gEl._key === key) return; gEl._key = key;
    gEl.classList.toggle('on', show);
    gEl.classList.toggle('active', gd.on);
    gEl.classList.toggle('dim', !gd.on && !(gd.flash > 0.05));
    gEl.classList.toggle('empty', gd.g <= 0);
    gEl.classList.toggle('low', gd.g < GUARD_MIN);
    gEl.classList.toggle('hit', gd.flash > 0.5);
    G.Sights.set(gEl, gd.g);
  }
  W.guardUI = guardUI; W.guardSeen = null;
  W.guardRefill = () => { gd.g = 1; gd.lock = false; gd.flash = 1; }; // (残心)
  W.hideGuardUI = () => { if (gEl) { gEl.classList.remove('on'); gEl._key = null; } gd.on = false; gd.k = 0; };
  W.meleeFx = function (d) {
    const out = [];
    if (d.traitDesc) out.push('✦ ' + d.traitDesc); // (a status it gives is told in this line too, data_weapons.js mFx)
    if (d.el && G.Elem && G.Elem.BY[d.el]) out.push(`${G.Elem.BY[d.el].icon} ${G.Elem.BY[d.el].name}属性`);
    return out.concat(G.armPoints(d).map((p) => `${p.i} ${p.t}`)); // (what its numbers do, data_weapons.js)
  };

  // ---------------- viewmodels ----------------
  // fp: the one in your own hands (the hands that move, itemanim.js); else a model to show (shop, codex)
  function buildMelee(def, fp) {
    const mats = W.mats, PG = G.Props.PG;
    const root = new THREE.Group();
    const r = new THREE.Group(), l = new THREE.Group();
    root.add(r, l);
    const mk = (o) => { const m = new THREE.MeshStandardMaterial(o); m.envMapIntensity = 2.4; return m; };
    // (the finer surfaces of gfx.js where there are any: a blade's ground steel, the hide of a wrapped grip)
    const sx = (name, ns) => { const t = G.GFX && G.GFX.tex ? G.GFX.tex(name) : null; return t ? { map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, normalScale: new THREE.Vector2(ns, ns) } : null; };
    const blade = mk(Object.assign({ color: 0x8e9298, metalness: 0.95, roughness: 0.3 }, sx('steel', 0.45) ? Object.assign({ roughness: 0.42, color: 0x9a9ea4 }, sx('steel', 0.45)) : {}));   // (steel: grey and metal through, not white)
    const dark = mk({ color: 0x241e1c, metalness: 0.3, roughness: 0.62 });
    const wrap = mk(Object.assign({ color: 0x3a1a14, roughness: 0.9, map: G.Tex.tex.cloth.map }, sx('leather', 1) ? Object.assign({ color: 0x5a2c20, roughness: 1 }, sx('leather', 1)) : {}));
    const gold = mk({ color: 0x96783e, metalness: 0.85, roughness: 0.42 });   // (old gold: fittings, not a lamp)
    const goldBr = mk({ color: 0xa68a56, metalness: 0.86, roughness: 0.36 });
    let bladeM = blade;
    if (def.model === 'frostknife') bladeM = mk({ color: 0x9ab2bc, metalness: 0.3, roughness: 0.1, emissive: 0x24485c, emissiveIntensity: 0.12, transparent: true, opacity: 0.94 });
    if (def.model === 'emberblade') bladeM = mk({ color: 0x6e3a26, metalness: 0.8, roughness: 0.34, emissive: 0x8a2808, emissiveIntensity: 0.15 });
    if (def.model === 'holy') bladeM = mk(Object.assign({ color: 0xa8acb0, metalness: 0.95, roughness: 0.24 }, sx('steel', 0.3) || {}));   // (polished bright: its gold is in the inlay)
    if (def.model === 'twin') bladeM = mk(Object.assign({ color: 0x868a84, metalness: 0.92, roughness: 0.4 }, sx('steel', 0.45) || {}));   // (plain steel: the venom is in its stained fuller)
    // (a part is a box cut to its size with its edges rounded a little, as on the guns)
    const box = (p, w, h, d, x, y, z, m, rx, ry, rz) => { const rg = G.GFX && G.GFX.rbox ? G.GFX.rbox(w, h, d, Math.min(0.003, Math.min(Math.abs(w), Math.abs(h), Math.abs(d)) * 0.2)) : null; const o = new THREE.Mesh(rg || PG.box, m); if (!rg) o.scale.set(w, h, d); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, ry || 0, rz || 0); p.add(o); return o; };
    const cyl = (p, rad, len, x, y, z, m) => { const o = new THREE.Mesh(PG.cyl8, m); o.scale.set(rad, len, rad); o.position.set(x || 0, y || 0, z || 0); p.add(o); return o; };
    const cone = (p, rad, len, x, y, z, m, rx) => { const o = new THREE.Mesh(PG.cone, m); o.scale.set(rad, len, rad); o.position.set(x || 0, y || 0, z || 0); o.rotation.x = rx || 0; p.add(o); return o; };
    const flatTip = (p, w, len, d, x, y, z, m, rx) => { const o = new THREE.Mesh(PG.cone, m); o.scale.set(w * 0.58, len, d * 0.58); o.position.set(x || 0, y || 0, z || 0); o.rotation.set(rx || 0, Math.PI / 4, 0); p.add(o); return o; };
    const isMidas = def.id === 'm_midas' || def.trait === 'stormfist';
    const gDeep = isMidas ? mk({ color: 0x8a6a2c, metalness: 0.85, roughness: 0.4 }) : null;
    const gGold = isMidas ? mk(Object.assign({ color: 0x8a7444, metalness: 0.86, roughness: 0.56 }, sx('steel', 0.4) || {})) : null;   // (old gold: worn dull, its reflection of the sky held down)
    if (gGold) gGold.envMapIntensity = 1.2;
    const gBright = isMidas ? mk({ color: 0xb8964c, metalness: 0.88, roughness: 0.32 }) : null;
    const gSpike = isMidas ? mk({ color: 0xc4a464, metalness: 0.9, roughness: 0.3 }) : null;
    const gTrim = isMidas ? mk({ color: 0x2e1c14, metalness: 0.35, roughness: 0.6 }) : null;
    const gGem = isMidas ? mk({ color: 0x4a1210, metalness: 0.15, roughness: 0.2, emissive: 0x4a1210, emissiveIntensity: 0.1 }) : null;
    const NPg = G.GFX && G.GFX.meleeParts ? G.GFX.meleeParts : null;
    // (where the gilt plates of the gauntlet go on hand.js's fist: x, y, z, the turn about y)
    const MIDAS_FIT = W.MIDAS_FIT || [0.0203, 0, 0.0143, 0.25];
    const fist = (p, right) => {
      const s = right ? 1 : -1;
      if (isMidas && NPg && NPg('midas') && G.GFX.hand) {
        // (a gauntlet of gilt plates over the gloved fist: gfx.js midas, mirrored for the left hand)
        // (the glove under it black-brown, so the old gold stands off it; the engraved lines and rivets lit blue-white, the lightning in them: W.stormLine, flickered by mythic_stage.js stormPose)
        if (!buildMelee.midasGlove || buildMelee.midasGlove.map !== mats.glove.map) { const gm = mats.glove.clone(); gm.color.multiplyScalar(0.42); if (G.GFX.Hand && G.GFX.Hand.dress) G.GFX.Hand.dress(gm, 'glove'); buildMelee.midasGlove = gm; buildMelee.midasLine = mk({ color: 0x6a86b8, emissive: 0x7aa4ff, emissiveIntensity: 1.2, metalness: 0.3, roughness: 0.45 }); } W.stormLine = buildMelee.midasLine;
        const hs = G.GFX.hand(right, true), hand = new THREE.Mesh(hs.hand, buildMelee.midasGlove); p.add(hand, new THREE.Mesh(hs.strap, mats.gloveDk));
        const gm = new THREE.Group(), gp = new THREE.Group(); gp.userData.gaunt = true; if (!right) gm.scale.x = -1; gm.add(gp); p.add(gm);
        // (the plates were laid on an older, narrower fist: turned about its knuckles and set out onto the back of hand.js's fist)
        gp.rotation.y = MIDAS_FIT[3]; gp.position.set(MIDAS_FIT[0], MIDAS_FIT[1], MIDAS_FIT[2]);
        for (const q of NPg('midas').parts) { const o = new THREE.Mesh(q.g, q.m === 'gilt' ? gGold : buildMelee.midasLine); o.position.set(q.at[0], q.at[1], q.at[2]); gp.add(o); }
        const arm = new THREE.Mesh(PG.cyl8, mats.sleeve); arm.scale.set(0.04, 0.42, 0.04); arm.rotation.x = Math.PI / 2 - 0.25; arm.position.set(right ? 0.03 : -0.03, -0.06, 0.22); arm.userData.sleeve = true; p.add(arm);
        return hand;
      }
      if (isMidas) {
        // sculpted golden armored fist core + continuous tapered side cheek-guards
        const palm = box(p, 0.056, 0.042, 0.064, 0, -0.001, 0.000, gDeep);
        box(p, 0.012, 0.036, 0.096, s * 0.028, 0.002, 0.014, gGold, -0.12, -s * 0.08, -s * 0.25);
        box(p, 0.011, 0.032, 0.088, -s * 0.027, 0.002, 0.012, gGold, -0.12, s * 0.07, s * 0.22);
        // overlapping dorsal carapace lames + crimson-obsidian inlay + flared gothic cuff
        box(p, 0.060, 0.013, 0.062, 0, 0.020, -0.002, gGold, -0.10, 0, 0);
        box(p, 0.044, 0.008, 0.046, 0, 0.025, -0.001, gTrim, -0.10, 0, 0);
        box(p, 0.054, 0.012, 0.034, 0, 0.017, 0.036, gBright, -0.15, 0, 0);
        box(p, 0.052, 0.012, 0.042, 0, 0.013, 0.062, gGold, -0.18, 0, 0);
        box(p, 0.034, 0.010, 0.034, 0, 0.010, 0.080, gBright, -0.18, Math.PI / 4, 0);
        box(p, 0.048, 0.028, 0.054, 0, -0.004, 0.052, gDeep, -0.16, 0, 0);
        box(p, 0.046, 0.010, 0.048, 0, -0.017, 0.052, gGold, -0.16, 0, 0);
        // twin V-shaped golden chevron wings + continuous central spine + octagonal sun-crest & diamond ruby
        for (const [dz, w] of [[-0.014, 0.025], [0.012, 0.021], [0.038, 0.023]]) {
          const dy = dz > 0.02 ? 0.023 : 0.028;
          box(p, w, 0.007, 0.008, s * 0.011, dy, dz, gBright, -0.12, s * 0.42, 0);
          box(p, w, 0.007, 0.008, -s * 0.011, dy, dz, gBright, -0.12, -s * 0.42, 0);
        }
        box(p, 0.008, 0.009, 0.086, 0, 0.025, 0.018, gSpike, -0.14, 0, 0);
        const bez = new THREE.Mesh(PG.oct, gSpike); bez.scale.set(0.016, 0.007, 0.016); bez.position.set(0, 0.029, -0.002); bez.rotation.x = -0.10; p.add(bez);
        const gem = new THREE.Mesh(PG.oct3, gGem); gem.scale.set(0.011, 0.009, 0.014); gem.position.set(0, 0.032, -0.002); gem.rotation.x = -0.10; p.add(gem);
        // heavy cestus knuckle-duster bridge
        box(p, 0.070, 0.024, 0.022, 0, 0.008, -0.035, gGold);
        box(p, 0.068, 0.010, 0.024, 0, 0.019, -0.032, gBright, -0.35, 0, 0);
        box(p, 0.066, 0.008, 0.018, 0, -0.005, -0.036, gTrim);
        // 4 individual knuckle sockets, finger rings, faceted golden spikes & curled armored phalanges
        for (let i = 0; i < 4; i++) {
          const fx = (i - 1.5) * 0.016 * s;
          const archZ = [0.005, 0.008, 0.004, -0.001][i];
          const archY = [0.003, 0.006, 0.003, -0.001][i];
          const spkLen = [0.030, 0.036, 0.031, 0.025][i];
          box(p, 0.0135, 0.025, 0.018, fx, 0.008 + archY, -0.037 - archZ, gBright);
          const ring = new THREE.Mesh(PG.torus, gSpike); ring.scale.set(0.0074, 0.0074, 0.015); ring.rotation.x = 1.15; ring.position.set(fx, -0.002 + archY, -0.043 - archZ); p.add(ring);
          const spk = cone(p, 0.0054, spkLen, fx, 0.009 + archY, -0.045 - archZ - spkLen * 0.45, gSpike, -Math.PI / 2); spk.rotation.z = Math.PI / 4;
          box(p, 0.013, 0.020, 0.016, fx, -0.011 + archY, -0.038 - archZ * 0.6, gGold, 0.55, 0, 0);
          box(p, 0.012, 0.015, 0.022, fx, -0.021 + archY * 0.5, -0.022 - archZ * 0.3, gBright, 0.15, 0, 0);
          box(p, 0.011, 0.012, 0.016, fx, -0.020 + archY * 0.3, -0.006, gGold, -0.35, 0, 0);
        }
        // sculpted cestus palm-grip bar & ventral wrist buckle clasp (for 360-degree view)
        box(p, 0.062, 0.012, 0.014, 0, -0.016, -0.012, gSpike);
        box(p, 0.052, 0.008, 0.024, 0, -0.021, 0.012, gTrim);
        box(p, 0.026, 0.010, 0.022, 0, -0.022, 0.046, gBright, -0.16, 0, 0);
        // outer & inner wing guards + side spikes
        box(p, 0.012, 0.026, 0.034, s * 0.035, 0.007, -0.026, gBright, 0, s * 0.25, 0);
        const ws = cone(p, 0.0048, 0.022, s * 0.039, 0.008, -0.038, gSpike, -Math.PI / 2); ws.rotation.z = -s * 0.42;
        // articulated golden thumb locked across inner front
        box(p, 0.017, 0.022, 0.036, -s * 0.031, 0.000, -0.006, gGold, 0.28, s * 0.32, s * 0.22);
        box(p, 0.028, 0.016, 0.018, -s * 0.018, -0.015, -0.026, gBright, 0, s * 0.18, -s * 0.12);
        const arm = new THREE.Mesh(PG.cyl8, mats.sleeve); arm.scale.set(0.022, 0.34, 0.022); arm.rotation.x = Math.PI / 2 - 0.22; arm.position.set(s * 0.014, -0.048, 0.21); arm.userData.sleeve = true; p.add(arm);
        return palm;
      }
      // (a gloved hand closed to a fist round the grip: gfx.js)
      const hs = G.GFX && G.GFX.hand ? G.GFX.hand(right, true) : null;
      if (hs) {
        const hand = new THREE.Mesh(hs.hand, mats.glove); p.add(hand, new THREE.Mesh(hs.pad, mats.gloveDk), new THREE.Mesh(hs.strap, mats.gloveDk));
        const arm = new THREE.Mesh(PG.cyl8, mats.sleeve); arm.scale.set(0.04, 0.42, 0.04); arm.rotation.x = Math.PI / 2 - 0.25; arm.position.set(right ? 0.03 : -0.03, -0.06, 0.22); arm.userData.sleeve = true; p.add(arm);
        return hand;
      }
      const palm = box(p, 0.06, 0.08, 0.08, 0, 0, 0, mats.glove);
      box(p, 0.065, 0.04, 0.06, right ? -0.01 : 0.01, 0.035, -0.02, mats.glove);
      const arm = new THREE.Mesh(PG.cyl8, mats.sleeve); arm.scale.set(0.04, 0.42, 0.04); arm.rotation.x = Math.PI / 2 - 0.25; arm.position.set(right ? 0.03 : -0.03, -0.06, 0.22); arm.userData.sleeve = true; p.add(arm);
      const cuff = new THREE.Mesh(PG.cyl8, mats.glove); cuff.scale.set(0.036, 0.05, 0.036); cuff.rotation.x = Math.PI / 2 - 0.25; cuff.position.set(0, -0.015, 0.05); p.add(cuff);
      return palm;
    };
    // weapon pivot = grip, local +Y = blade direction
    const wg = new THREE.Group(); r.add(wg);
    let tipY = 0.3, glow = null;
    const gemM = (col, em) => { const c = new THREE.Color(col), h = {}; c.getHSL(h, THREE.SRGBColorSpace); c.setHSL(h.h, h.s * 0.45, h.l * 0.55, THREE.SRGBColorSpace); return mk({ color: c, metalness: 0.15, roughness: 0.14, emissive: c, emissiveIntensity: 0.12 }); };   // (stones dull and dark: none shines)
    // (the weapons shaped in gfx.js - blades lofted to an edge, turned grips, cut guards: a list of parts, each given its material here)
    const NP = G.GFX && G.GFX.meleeParts ? G.GFX.meleeParts : null, MMb = { blade: bladeM, dark, steel: mats.steel, wrap, gold, goldBr, wood: mats.wood };
    {
      // (what the shaped weapons are made of besides: forged iron, copper, bone, hide pale and dark, steel blued or blackened, rime,
      // steel coloured by heat (by its vertices), the frosted hardened edge, a dark stain, bronze gone green, wood stained black)
      const it = (n) => (G.GFX && G.GFX.itemTex ? G.GFX.itemTex(n) : null), cast = it('castIron'), stl = sx('steel', 0.45), hide = sx('leather', 1);
      const castM = (c) => mk(Object.assign({ color: c, roughness: 1 }, cast ? { map: cast.map, normalMap: cast.normalMap, roughnessMap: cast.orm, metalnessMap: cast.orm, metalness: 1 } : { metalness: 0.7, roughness: 0.6 }));
      Object.assign(MMb, {
        iron: castM(0x6e706c), verdigris: castM(0x5c6a50),
        copper: mk(Object.assign({ color: 0x8a5434, metalness: 0.9, roughness: 0.5 }, stl || {})), bone: mk({ color: 0xbcae92, metalness: 0, roughness: 0.6 }),
        leather: mk(Object.assign({ color: 0x3a2618, roughness: 1 }, hide || {})), leatherW: mk(Object.assign({ color: 0x8a7a60, roughness: 1 }, hide || {})), wrapRed: mk(Object.assign({ color: 0x4a1c16, roughness: 1 }, hide || {})),
        blued: mk(Object.assign({ color: 0x3c4856, metalness: 0.95, roughness: 0.42 }, stl || {})), blackSteel: mk(Object.assign({ color: 0x2a2c30, metalness: 0.92, roughness: 0.46 }, stl || {})),
        rime: mk({ color: 0x5e6a74, metalness: 0, roughness: 1 }), heat: mk(Object.assign({ color: 0xffffff, metalness: 0.9, roughness: 0.46, vertexColors: true }, stl || {})),
        hamon: mk(Object.assign({ color: 0xc4c8cc, metalness: 0.8, roughness: 0.62 }, stl || {})), stain: mk({ color: 0x1a2412, metalness: 0.3, roughness: 0.22 }), groove: mk({ color: 0x16120e, metalness: 0.2, roughness: 1 }),
        darkWood: mk(Object.assign({ color: 0x2a1c14, roughness: 1 }, sx('walnut', 0.5) || {})),
      });
      // (the knife of ice: its blade in a surface of its own, blued steel under hoarfrost (gfx.js frostBlade), as cast iron's maps are laid;
      // splinters of clear ice. The hammer of thunder: old copper, red-brown and gone green at its edges, by its vertices)
      if (def.model === 'frostknife') {
        const fb = G.GFX && G.GFX.frostBlade ? G.GFX.frostBlade() : null;
        MMb.frostBlade = fb ? mk({ color: 0xffffff, map: fb.map, normalMap: fb.normalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughnessMap: fb.orm, metalnessMap: fb.orm, roughness: 1, metalness: 1 }) : MMb.blued;
        MMb.ice = mk({ color: 0x56636a, metalness: 0, roughness: 0.12, transparent: true, opacity: 0.4, depthWrite: false });
      }
      if (def.model === 'thunder') MMb.oldCopper = mk(Object.assign({ color: 0xffffff, metalness: 0.62, roughness: 0.68, vertexColors: true }, stl || {}));
    }
    const maceM = isMace(def) && G.Mace ? G.Mace.mats(def, mk, sx, (c) => { const m = MMb.iron.clone(); m.color.set(c); m.envMapIntensity = 2.4; return m; }) : null;
    if (maceM) { Object.assign(MMb, maceM); root.userData.charge = maceM.charge; }
    if (G.Wrench && G.Wrench.is(def)) Object.assign(MMb, G.Wrench.mats(def, mk, sx));
    const has = (key) => !!(NP && NP(key));
    const put = (p, key, MM) => { const d = NP(key); for (const q of d.parts) { const o = new THREE.Mesh(q.g, MM[q.m] || dark); o.position.set(q.at[0], q.at[1], q.at[2]); if (q.glow) o.userData.glow = true; p.add(o); } return d.tipY; };
    const knife = (p, len, m) => {
      cyl(p, 0.015, 0.11, 0, 0, 0, dark); box(p, 0.022, 0.018, 0.024, 0, -0.06, 0, mats.steel);
      for (let i = 0; i < 3; i++) box(p, 0.032, 0.006, 0.028, 0, -0.032 + i * 0.028, 0, mats.steel);
      box(p, 0.028, 0.014, 0.072, 0, 0.06, 0, mats.steel);
      box(p, 0.007, len, 0.034, 0, 0.067 + len / 2, -0.002, m);
      box(p, 0.009, len * 0.85, 0.010, 0, 0.065 + len * 0.44, 0.012, dark);
      flatTip(p, 0.007, 0.055, 0.034, 0, 0.067 + len + 0.027, -0.002, m);
      return 0.067 + len + 0.055;
    };
    switch (def.model) {
      case 'fists': break;
      case 'knife': tipY = has('knife') ? put(wg, 'knife', MMb) : knife(wg, 0.18, bladeM); break;
      case 'sknife': {
        if (has('sknife')) { tipY = put(wg, 'sknife', MMb); break; }
        cyl(wg, 0.017, 0.12, 0, 0, 0, wrap); box(wg, 0.024, 0.02, 0.026, 0, -0.065, 0, mats.steel);
        box(wg, 0.030, 0.014, 0.078, 0, 0.065, 0, mats.steel);
        box(wg, 0.007, 0.18, 0.036, 0, 0.16, -0.003, bladeM);
        box(wg, 0.009, 0.16, 0.010, 0, 0.15, 0.014, dark);
        flatTip(wg, 0.007, 0.055, 0.036, 0, 0.277, -0.003, bladeM);
        tipY = 0.30; break;
      }
      case 'frostknife': {
        const iceGem = gemM(0x70e8ff, 0x30b8ff), iceHil = mk({ color: 0x2c3a48, metalness: 0.5, roughness: 0.4 });
        if (has('frostknife')) { tipY = put(wg, 'frostknife', Object.assign({ hilt: iceHil, gem: iceGem }, MMb)); break; }
        cyl(wg, 0.015, 0.11, 0, 0, 0, iceHil);
        for (const y of [-0.03, 0, 0.03]) box(wg, 0.032, 0.006, 0.032, 0, y, 0, goldBr);
        const pm = new THREE.Mesh(PG.oct3, iceGem); pm.scale.set(0.014, 0.022, 0.014); pm.position.set(0, -0.068, 0); wg.add(pm);
        box(wg, 0.026, 0.016, 0.044, 0, 0.062, 0, goldBr);
        for (const sz of [-1, 1]) box(wg, 0.014, 0.012, 0.045, 0, 0.070, sz * 0.032, bladeM, sz * 0.42, 0, 0);
        box(wg, 0.007, 0.20, 0.038, 0, 0.17, 0, bladeM);
        box(wg, 0.010, 0.17, 0.010, 0, 0.16, 0, iceGem);
        flatTip(wg, 0.008, 0.065, 0.038, 0, 0.30, 0, bladeM);
        tipY = 0.33; break;
      }
      case 'twin': {
        const vGem = gemM(0x50ff30, 0x30e818), vObs = mk({ color: 0x142214, metalness: 0.4, roughness: 0.45 });
        const buildVenom = (p) => {
          if (has('twin')) return put(p, 'twin', Object.assign({ hilt: vObs, gem: vGem }, MMb));
          cyl(p, 0.015, 0.11, 0, 0, 0, vObs);
          for (const y of [-0.032, 0, 0.032]) box(p, 0.031, 0.006, 0.031, 0, y, 0, gold);
          const pm = new THREE.Mesh(PG.oct3, vGem); pm.scale.set(0.014, 0.022, 0.014); pm.position.set(0, -0.068, 0); p.add(pm);
          box(p, 0.026, 0.018, 0.046, 0, 0.062, 0, gold);
          const cg = new THREE.Mesh(PG.oct3, vGem); cg.scale.set(0.016, 0.012, 0.012); cg.position.set(0, 0.064, 0); p.add(cg);
          for (const sz of [-1, 1]) {
            box(p, 0.014, 0.012, 0.046, 0, 0.072, sz * 0.034, goldBr, sz * 0.48, 0, 0);
            box(p, 0.009, 0.028, 0.016, 0, 0.135, sz * 0.022, bladeM, -sz * 0.38, 0, 0);
          }
          box(p, 0.008, 0.18, 0.036, 0, 0.16, 0, vObs);
          box(p, 0.006, 0.18, 0.042, 0, 0.16, 0, bladeM);
          box(p, 0.011, 0.15, 0.009, 0, 0.15, 0, vGem);
          flatTip(p, 0.008, 0.065, 0.042, 0, 0.28, 0, bladeM);
          return 0.31;
        };
        tipY = buildVenom(wg);
        const lg = new THREE.Group(); l.add(lg); buildVenom(lg); lg.rotation.order = 'ZXY'; lg.rotation.set(-0.9, 0, -0.2); l.userData.knife = lg;
        break;
      }
      case 'kukri': {
        if (has('kukri')) { tipY = put(wg, 'kukri', MMb); break; }
        cyl(wg, 0.016, 0.12, 0, 0, 0, mats.wood); box(wg, 0.026, 0.016, 0.034, 0, -0.065, 0, gold); box(wg, 0.028, 0.018, 0.052, 0, 0.065, 0, gold);
        box(wg, 0.007, 0.14, 0.042, 0, 0.135, -0.008, bladeM, -0.14); box(wg, 0.009, 0.14, 0.010, 0, 0.135, 0.012, dark, -0.14);
        box(wg, 0.007, 0.15, 0.058, 0, 0.265, -0.024, bladeM, 0.16); box(wg, 0.009, 0.15, 0.012, 0, 0.265, 0.000, dark, 0.16);
        flatTip(wg, 0.007, 0.065, 0.056, 0, 0.365, -0.012, bladeM, 0.16);
        tipY = 0.39; break;
      }
      case 'machete': {
        if (has('machete')) { tipY = put(wg, 'machete', MMb); break; }
        cyl(wg, 0.017, 0.13, 0, 0, 0, dark); box(wg, 0.026, 0.022, 0.036, 0, -0.07, 0, mats.steel); box(wg, 0.028, 0.014, 0.068, 0, 0.068, 0, mats.steel);
        box(wg, 0.006, 0.38, 0.054, 0, 0.265, -0.006, bladeM); box(wg, 0.009, 0.38, 0.014, 0, 0.265, 0.016, dark);
        flatTip(wg, 0.007, 0.07, 0.054, 0, 0.485, -0.006, bladeM);
        tipY = 0.52; break;
      }
      case 'katana': case 'emberblade': {
        const em = def.model === 'emberblade';
        if (def.id === 'm_kusanagi' && has('kusanagi')) { tipY = put(wg, 'kusanagi', MMb); break; }
        const spineM = em ? mk({ color: 0x1a0806, metalness: 0.45, roughness: 0.45 }) : dark;
        const fGem = em ? gemM(0xff3810, 0xff5010) : null;
        if (has(em ? 'emberblade' : 'katana')) { tipY = put(wg, em ? 'emberblade' : 'katana', Object.assign({ spine: spineM, gem: fGem }, MMb)); break; }
        cyl(wg, 0.016, 0.22, 0, -0.01, 0, wrap);
        box(wg, 0.026, 0.018, 0.032, 0, -0.125, 0, gold);
        for (let i = 0; i < 5; i++) box(wg, 0.034, 0.008, 0.028, 0, -0.09 + i * 0.038, 0, em ? gold : dark, 0.35);
        const tsuba = new THREE.Mesh(PG.oct, gold); tsuba.scale.set(0.038, 0.010, 0.044); tsuba.position.set(0, 0.105, 0); wg.add(tsuba);
        if (em) {
          for (const sz of [-1, 1]) box(wg, 0.016, 0.012, 0.052, 0, 0.112, sz * 0.038, goldBr, sz * 0.38, 0, 0);
          const cg = new THREE.Mesh(PG.oct3, fGem); cg.scale.set(0.016, 0.016, 0.016); cg.position.set(0, 0.132, 0); wg.add(cg);
        }
        box(wg, 0.014, 0.032, 0.036, 0, 0.126, 0, goldBr);
        const bl = box(wg, 0.006, 0.62, 0.034, 0, 0.45, -0.006, bladeM, 0.03);
        box(wg, 0.009, 0.62, 0.012, 0, 0.45, 0.008, spineM, 0.03);
        if (em) for (let i = 0; i < 3; i++) box(wg, 0.008, 0.045, 0.018, 0, 0.28 + i * 0.16, 0.016, bladeM, -0.45);
        flatTip(wg, 0.007, 0.075, 0.034, 0, 0.79, -0.016, bladeM, 0.05);
        tipY = 0.83; break;
      }
      case 'holy': {
        const hGem = gemM(0xff3018, 0xff4818), hSun = gemM(0xfff8b0, 0xffd850);
        const hTrim = mk({ color: 0x381018, metalness: 0.35, roughness: 0.5 });
        if (has('holy')) { tipY = put(wg, 'holy', Object.assign({ trim: hTrim, gem: hGem, sun: hSun }, MMb)); break; }
        // royal pommel with sun-ruby core & golden wings
        const pBez = new THREE.Mesh(PG.oct, goldBr); pBez.scale.set(0.022, 0.016, 0.022); pBez.position.set(0, -0.125, 0); pBez.rotation.z = Math.PI / 2; wg.add(pBez);
        const pGem = new THREE.Mesh(PG.oct3, hGem); pGem.scale.set(0.016, 0.024, 0.016); pGem.position.set(0, -0.132, 0); wg.add(pGem);
        cyl(wg, 0.016, 0.21, 0, -0.01, 0, hTrim);
        for (let i = 0; i < 5; i++) box(wg, 0.034, 0.007, 0.034, 0, -0.085 + i * 0.038, 0, goldBr);
        // multi-layered winged golden sun-crossguard + central medallion
        box(wg, 0.032, 0.032, 0.085, 0, 0.112, 0, gold);
        for (const sz of [-1, 1]) {
          box(wg, 0.024, 0.020, 0.11, 0, 0.122, sz * 0.068, goldBr, sz * 0.32, 0, 0);
          box(wg, 0.016, 0.014, 0.085, 0, 0.142, sz * 0.082, gold, sz * 0.52, 0, 0);
          box(wg, 0.012, 0.026, 0.024, 0, 0.215, sz * 0.036, goldBr, -sz * 0.45, 0, 0);
        }
        const cBez = new THREE.Mesh(PG.oct, goldBr); cBez.scale.set(0.026, 0.038, 0.026); cBez.position.set(0, 0.118, 0); cBez.rotation.z = Math.PI / 2; wg.add(cBez);
        const cGem = new THREE.Mesh(PG.oct3, hGem); cGem.scale.set(0.022, 0.022, 0.022); cGem.position.set(0, 0.118, 0); wg.add(cGem);
        // ornate golden ricasso collar + broad luminous sacred blade with radiant fuller
        box(wg, 0.016, 0.09, 0.056, 0, 0.175, 0, gold);
        box(wg, 0.019, 0.07, 0.032, 0, 0.175, 0, hTrim);
        const bl = box(wg, 0.008, 0.62, 0.050, 0, 0.48, 0, bladeM);
        box(wg, 0.012, 0.56, 0.018, 0, 0.46, 0, gold);
        box(wg, 0.015, 0.50, 0.008, 0, 0.44, 0, hSun);
        flatTip(wg, 0.009, 0.095, 0.050, 0, 0.835, 0, bladeM);
        tipY = 0.88; break;
      }
      case 'rapier': {
        if (has('rapier')) { tipY = put(wg, 'rapier', MMb); break; }
        cyl(wg, 0.014, 0.13, 0, -0.005, 0, dark);
        const pm = new THREE.Mesh(PG.oct3, goldBr); pm.scale.set(0.016, 0.022, 0.016); pm.position.set(0, -0.08, 0); wg.add(pm);
        const cup = new THREE.Mesh(PG.sph, gold); cup.scale.set(0.048, 0.028, 0.048); cup.position.y = 0.075; wg.add(cup);
        const ring = new THREE.Mesh(PG.torus, goldBr); ring.scale.set(0.048, 0.048, 0.06); ring.position.set(0, 0.075, 0); ring.rotation.x = Math.PI / 2; wg.add(ring);
        box(wg, 0.012, 0.010, 0.16, 0, 0.065, 0, goldBr);
        box(wg, 0.010, 0.11, 0.012, 0, 0.01, -0.052, goldBr, 0.25);
        box(wg, 0.007, 0.74, 0.018, 0, 0.46, 0, bladeM);
        box(wg, 0.010, 0.22, 0.008, 0, 0.20, 0, gold);
        flatTip(wg, 0.007, 0.07, 0.018, 0, 0.86, 0, bladeM);
        tipY = 0.89; break;
      }
      case 'axe': {
        if (has('axe')) { tipY = put(wg, 'axe', MMb); break; }
        cyl(wg, 0.018, 0.62, 0, 0.18, 0, mats.wood);
        for (const y of [-0.10, 0.10, 0.32, 0.48]) box(wg, 0.040, 0.016, 0.040, 0, y, 0, mats.steel);
        box(wg, 0.026, 0.12, 0.08, 0, 0.42, 0, dark);
        box(wg, 0.014, 0.19, 0.13, 0, 0.41, -0.07, dark);
        box(wg, 0.009, 0.22, 0.05, 0, 0.40, -0.135, bladeM, 0.12);
        flatTip(wg, 0.014, 0.09, 0.045, 0, 0.43, 0.075, bladeM, Math.PI / 2);
        flatTip(wg, 0.014, 0.07, 0.032, 0, 0.53, 0, bladeM);
        tipY = 0.56; break;
      }
      case 'buckler': {
        // an arming sword: leather grip, a plain crossguard, a straight double-edged blade with a fuller
        if (has('buckler')) { tipY = put(wg, 'buckler', MMb); break; }
        cyl(wg, 0.016, 0.12, 0, 0, 0, wrap); box(wg, 0.03, 0.03, 0.03, 0, -0.07, 0, mats.steel);
        box(wg, 0.022, 0.022, 0.15, 0, 0.07, 0, mats.steel);
        box(wg, 0.007, 0.36, 0.044, 0, 0.26, 0, bladeM); box(wg, 0.009, 0.32, 0.012, 0, 0.25, 0, dark);
        flatTip(wg, 0.007, 0.07, 0.044, 0, 0.475, 0, bladeM);
        tipY = 0.51; break;
      }
      case 'mace': case 'flange': case 'mstar': case 'silvermace': case 'crozier': {
        if (has(def.model)) { tipY = put(wg, def.model, MMb); break; }
        cyl(wg, 0.016, 0.44, 0, 0.12, 0, mats.wood); box(wg, 0.09, 0.09, 0.09, 0, 0.4, 0, mats.steel);
        tipY = 0.47; break;
      }
      case 'wrench': case 'monkey': case 'chainwrench': case 'hydwrench': case 'spanner': {
        if (has(def.model)) { tipY = put(wg, def.model, MMb); break; }
        cyl(wg, 0.016, 0.5, 0, 0.12, 0, mats.steel); box(wg, 0.03, 0.12, 0.1, 0, 0.44, -0.01, mats.steel);
        tipY = 0.52; break;
      }
      case 'tower': {
        // a short war hammer for the right hand
        if (has('tower')) { tipY = put(wg, 'tower', MMb); break; }
        cyl(wg, 0.018, 0.34, 0, 0.08, 0, mats.wood);
        for (const y of [-0.06, 0.12]) box(wg, 0.04, 0.016, 0.04, 0, y, 0, mats.steel);
        box(wg, 0.075, 0.075, 0.15, 0, 0.27, -0.01, dark); box(wg, 0.088, 0.088, 0.04, 0, 0.27, -0.08, mats.steel);
        flatTip(wg, 0.03, 0.07, 0.03, 0, 0.27, 0.1, bladeM, Math.PI / 2);
        tipY = 0.33; break;
      }
      case 'hammer': {
        // (破城鎚: the war hammer's shape in blackened steel and cast iron on a black-stained haft - a siege tool, not a knight's arm)
        if (has('hammer')) { tipY = put(wg, 'hammer', def.id === 'm_ram' ? Object.assign({}, MMb, { blade: MMb.blackSteel, steel: MMb.iron, gold: MMb.iron, goldBr: MMb.iron, wood: MMb.darkWood }) : MMb); break; }
        cyl(wg, 0.020, 0.62, 0, 0.20, 0, mats.wood);
        for (const y of [-0.09, 0.12, 0.38]) box(wg, 0.044, 0.018, 0.044, 0, y, 0, mats.steel);
        box(wg, 0.09, 0.09, 0.18, 0, 0.49, -0.01, dark);
        box(wg, 0.105, 0.105, 0.05, 0, 0.49, -0.09, mats.steel);
        const face = new THREE.Mesh(PG.oct, bladeM); face.scale.set(0.052, 0.024, 0.052); face.rotation.x = Math.PI / 2; face.position.set(0, 0.49, -0.12); wg.add(face);
        flatTip(wg, 0.036, 0.09, 0.036, 0, 0.49, 0.12, bladeM, Math.PI / 2);
        flatTip(wg, 0.028, 0.06, 0.028, 0, 0.57, 0, mats.steel);
        tipY = 0.58; break;
      }
      case 'thunder': {
        const tGem = gemM(0x60f0ff, 0x30c8ff), tSteel = mk({ color: 0x262c38, metalness: 0.6, roughness: 0.45 });
        if (has('thunder')) { tipY = put(wg, 'thunder', Object.assign({ tsteel: tSteel, gem: tGem }, MMb)); break; }
        // braided obsidian-and-gold haft + storm-crystal pommel & flared golden collar
        cyl(wg, 0.020, 0.64, 0, 0.19, 0, tSteel);
        for (const y of [-0.08, 0.04, 0.16, 0.28, 0.38]) box(wg, 0.046, 0.016, 0.046, 0, y, 0, gold);
        box(wg, 0.056, 0.026, 0.056, 0, -0.12, 0, goldBr);
        const pGem = new THREE.Mesh(PG.oct3, tGem); pGem.scale.set(0.020, 0.030, 0.020); pGem.position.set(0, -0.15, 0); wg.add(pGem);
        box(wg, 0.068, 0.036, 0.082, 0, 0.41, 0, gold);
        // massive Raijin warhammer head: dark-titanium & royal-gold beveled armor
        box(wg, 0.115, 0.115, 0.23, 0, 0.50, 0, tSteel);
        box(wg, 0.124, 0.028, 0.24, 0, 0.55, 0, gold);
        box(wg, 0.124, 0.024, 0.24, 0, 0.45, 0, gold);
        box(wg, 0.036, 0.132, 0.25, 0, 0.50, 0, goldBr);
        // front & rear octagonal golden striking rams + blazing cyan plasma coils
        for (const sz of [-1, 1]) {
          const ram = new THREE.Mesh(PG.oct, goldBr); ram.scale.set(0.058, 0.028, 0.058); ram.rotation.x = Math.PI / 2; ram.position.set(0, 0.50, sz * 0.128); wg.add(ram);
          const coil = new THREE.Mesh(PG.torus, tGem); coil.scale.set(0.056, 0.056, 0.09); coil.position.set(0, 0.50, sz * 0.095); wg.add(coil);
          const core = new THREE.Mesh(PG.oct, tGem); core.scale.set(0.032, 0.012, 0.032); core.rotation.x = Math.PI / 2; core.position.set(0, 0.50, sz * 0.142); wg.add(core);
        }
        // left & right Raijin thunder-drum medallions + swept golden lightning wings
        for (const sx of [-1, 1]) {
          const drum = new THREE.Mesh(PG.oct, goldBr); drum.scale.set(0.044, 0.016, 0.044); drum.rotation.z = Math.PI / 2; drum.position.set(sx * 0.062, 0.50, 0); wg.add(drum);
          const dGem = new THREE.Mesh(PG.oct3, tGem); dGem.scale.set(0.018, 0.024, 0.024); dGem.position.set(sx * 0.068, 0.50, 0); wg.add(dGem);
          box(wg, 0.016, 0.022, 0.14, sx * 0.064, 0.54, 0, goldBr, 0, sx * 0.18, 0);
        }
        // top lightning-spire crown
        const crB = new THREE.Mesh(PG.oct, goldBr); crB.scale.set(0.028, 0.020, 0.028); crB.position.set(0, 0.57, 0); wg.add(crB);
        const crS = new THREE.Mesh(PG.oct3, tGem); crS.scale.set(0.020, 0.042, 0.020); crS.position.set(0, 0.60, 0); wg.add(crS);
        tipY = 0.62; break;
      }
      case 'spear': {
        if (def.id === 'm_abyss' && has('abyss')) { tipY = put(wg, 'abyss', MMb); break; }
        if (has('spear')) { tipY = put(wg, 'spear', MMb); break; }
        cyl(wg, 0.016, 1.32, 0, 0.30, 0, mats.wood);
        for (const y of [-0.20, 0.25, 0.65, 0.90]) box(wg, 0.038, 0.018, 0.038, 0, y, 0, gold);
        box(wg, 0.032, 0.05, 0.048, 0, 0.96, 0, gold);
        for (const sz of [-1, 1]) box(wg, 0.014, 0.018, 0.065, 0, 0.98, sz * 0.042, goldBr, sz * 0.45, 0, 0);
        box(wg, 0.008, 0.16, 0.046, 0, 1.07, 0, bladeM);
        box(wg, 0.012, 0.15, 0.014, 0, 1.06, 0, gold);
        flatTip(wg, 0.009, 0.11, 0.046, 0, 1.20, 0, bladeM);
        tipY = 1.25; break;
      }
      case 'scythe': {
        const isDev = def.id === 'm_devour' || def.trait === 'devour';
        if (isDev) {
          const sGem = gemM(0xff1868, 0xff2080), sVoid = mk({ color: 0x1c1418, metalness: 0.6, roughness: 0.45 });
          const sEdge = mk({ color: 0x8e9298, metalness: 0.9, roughness: 0.32 });
          if (has('devour')) { tipY = put(wg, 'devour', Object.assign({ void: sVoid, gem: sGem, edge: sEdge }, MMb)); break; }
          // armored obsidian-and-gold snath + abyssal soul-crystal pommel
          cyl(wg, 0.019, 1.18, 0, 0.32, 0, sVoid);
          for (let i = 0; i < 6; i++) box(wg, 0.044, 0.018, 0.044, 0, -0.14 + i * 0.20, 0, gold);
          const pGem = new THREE.Mesh(PG.oct3, sGem); pGem.scale.set(0.022, 0.042, 0.022); pGem.position.set(0, -0.28, 0); wg.add(pGem);
          // demonic golden-and-obsidian maw collar + floating crimson-violet Soul Core & golden halo
          const bg = new THREE.Group(); bg.position.set(0, 0.88, 0); wg.add(bg);
          box(bg, 0.048, 0.085, 0.11, 0, 0.0, 0.01, sVoid);
          box(bg, 0.054, 0.032, 0.13, 0, 0.032, 0.01, gold);
          box(bg, 0.054, 0.024, 0.11, 0, -0.032, 0.01, gold);
          const halo = new THREE.Mesh(PG.torus, goldBr); halo.scale.set(0.058, 0.058, 0.08); halo.rotation.y = Math.PI / 2; halo.position.set(0, 0.01, -0.02); bg.add(halo);
          const core = new THREE.Mesh(PG.oct3, sGem); core.scale.set(0.032, 0.032, 0.032); core.position.set(0, 0.01, -0.02); bg.add(core);
          // swept rear counter-horns + top crown spike
          flatTip(bg, 0.024, 0.11, 0.038, 0, 0.02, 0.11, goldBr, Math.PI / 2 + 0.25);
          flatTip(bg, 0.018, 0.08, 0.028, 0, -0.02, 0.09, sEdge, Math.PI / 2 - 0.25);
          flatTip(bg, 0.022, 0.08, 0.036, 0, 0.08, 0.01, goldBr);
          // massive sweeping crescent soul-blade: royal-gold dorsal spine + blazing crimson-magenta plasma edge
          let cy = 0.02, cz = -0.02;
          for (let i = 0; i < 6; i++) {
            const w = 0.088 - i * 0.010, step = 0.105, rx = -0.06 - i * 0.115;
            const my = cy + Math.sin(rx) * step * 0.5, mz = cz - Math.cos(rx) * step * 0.5;
            box(bg, 0.015, w * 0.42, step + 0.025, 0, my + Math.cos(rx) * w * 0.28, mz + Math.sin(rx) * w * 0.28, i % 2 === 0 ? gold : sVoid, rx);
            box(bg, 0.008, w * 0.78, step + 0.025, 0, my - Math.cos(rx) * w * 0.16, mz - Math.sin(rx) * w * 0.16, sEdge, rx);
            cy += Math.sin(rx) * step; cz -= Math.cos(rx) * step;
          }
          // inner soul-ripper hook
          flatTip(bg, 0.014, 0.09, 0.036, 0, -0.055, -0.18, goldBr, -2.4);
          tipY = 0.95; break;
        }
        const boneM = mk({ color: 0xbcae92, metalness: 0, roughness: 0.6 });
        const rGem = gemM(0xff2030, 0xff1020);
        if (has('scythe')) { tipY = put(wg, 'scythe', Object.assign({ bone: boneM, gem: rGem }, MMb)); break; }
        cyl(wg, 0.018, 1.15, 0, 0.32, 0, dark);
        for (const y of [-0.15, 0.15, 0.45, 0.72]) box(wg, 0.038, 0.018, 0.038, 0, y, 0, boneM);
        const bg = new THREE.Group(); bg.position.set(0, 0.88, 0); wg.add(bg);
        box(bg, 0.042, 0.068, 0.095, 0, 0, 0.01, boneM);
        const eye = new THREE.Mesh(PG.oct3, rGem); eye.scale.set(0.024, 0.020, 0.020); eye.position.set(0, 0.005, -0.01); bg.add(eye);
        flatTip(bg, 0.018, 0.09, 0.032, 0, 0.01, 0.09, boneM, Math.PI / 2 + 0.15);
        let cy = 0.015, cz = -0.02;
        for (let i = 0; i < 5; i++) {
          const w = 0.076 - i * 0.009, step = 0.11, rx = -0.06 - i * 0.12;
          const my = cy + Math.sin(rx) * step * 0.5, mz = cz - Math.cos(rx) * step * 0.5;
          box(bg, 0.013, w * 0.38, step + 0.025, 0, my + Math.cos(rx) * w * 0.25, mz + Math.sin(rx) * w * 0.25, dark, rx);
          box(bg, 0.007, w * 0.74, step + 0.025, 0, my - Math.cos(rx) * w * 0.15, mz - Math.sin(rx) * w * 0.15, bladeM, rx);
          cy += Math.sin(rx) * step; cz -= Math.cos(rx) * step;
        }
        tipY = 0.92; break;
      }
    }
    // (your own hands: the hand of itemanim.js that bends at the wrist to its elbow. Round a hilt it turns with the weapon - hf, hl:
    // the weapon's turn without its spins and tosses - and about the hilt to its forearm; bare fists and Midas's closed on nothing)
    const IAH = fp && G.ItemAnim && G.ItemAnim.hand && G.GFX && G.GFX.openHand && G.GFX.Hand ? G.ItemAnim : null;
    let hf = null, hl = null, rh = null, lh = null;
    const gripFit = (o, frame) => { root.updateMatrixWorld(true); const f = IAH.fitAround ? IAH.fitAround(o, frame, 0) : null; return f ? { r: Math.min(f.r, 0.026) } : null; };
    if (IAH && def.model === 'fists') {
      rh = IAH.hand(r, true, null, { grip: 'bare' }); lh = IAH.hand(l, false, null, { grip: 'bare' });
      if (isMidas && NPg && NPg('midas')) {
        if (!buildMelee.midasGlove || buildMelee.midasGlove.map !== mats.glove.map) { const gm = mats.glove.clone(); gm.color.multiplyScalar(0.42); if (G.GFX.Hand && G.GFX.Hand.dress) G.GFX.Hand.dress(gm, 'glove'); buildMelee.midasGlove = gm; buildMelee.midasLine = mk({ color: 0x6a86b8, emissive: 0x7aa4ff, emissiveIntensity: 1.2, metalness: 0.3, roughness: 0.45 }); } W.stormLine = buildMelee.midasLine;
        for (const h of [rh, lh]) {
          const hd = h.userData.hold; hd.hq.children.forEach((o) => { if (o.isMesh && o.geometry === hd.oh.hand) o.material = buildMelee.midasGlove; });
          const gp = new THREE.Group(); gp.userData.gaunt = true; gp.rotation.y = MIDAS_FIT[3]; gp.position.set(MIDAS_FIT[0], MIDAS_FIT[1], MIDAS_FIT[2]); hd.mr.add(gp);
          for (const q of NPg('midas').parts) { const o = new THREE.Mesh(q.g, q.m === 'gilt' ? gGold : buildMelee.midasLine); o.position.set(q.at[0], q.at[1], q.at[2]); gp.add(o); }
        }
      }
    } else if (IAH) {
      hf = new THREE.Group(); hf.rotation.order = 'ZXY'; r.add(hf);
      rh = IAH.hand(hf, true, gripFit(wg, hf), { roll: true, tilt: W.meleeTilt(def) });   // (tilt: a thrusting weapon held across the palm)
      if (def.model === 'twin' && l.userData.knife) { hl = new THREE.Group(); l.add(hl); hl.rotation.copy(l.userData.knife.rotation); lh = IAH.hand(hl, false, gripFit(l.userData.knife, hl), { roll: true }); }
    } else fist(r, true);
    if (def.model === 'fists' || def.model === 'twin') { if (!IAH) fist(l, false); }
    else if (SHIELDS[def.model]) {
      const sg = buildShield(l, def.model, mk, mats, PG, box, gold, dark, !!fp, maceM && maceM.S);
      // (the shield is held: a leather grip upright across the back of it, the left hand closed round it, the arm behind)
      if (IAH) {
        const hg = new THREE.Group(); hg.rotation.y = sg.rotation.y; hg.position.set(0, 0, 0.045); l.add(hg);
        const grip = new THREE.Mesh(PG.cyl, dark); grip.scale.set(0.016, 0.11, 0.016); hg.add(grip);
        for (const y of [-0.055, 0.055]) box(hg, 0.03, 0.014, 0.05, 0, y, -0.022, dark);
        // (not rolled round the grip as a hilt is: the hand stays as it closed, its wrist bent to the forearm - and no search a frame)
        hl = new THREE.Group(); hg.add(hl); lh = IAH.hand(hl, false, gripFit(grip, hl));
      }
    } else l.visible = false;
    wg.rotation.order = 'ZXY';
    wg.rotation.set(0, 0, 0);
    root.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
    return { group: root, r, l, wg, tipY, glow, def, hf, hl, rh, lh };
  }
  // the shield on the left arm (its face looks away from you, along -z)
  const SHIELDS = { buckler: 1, tower: 1, mace: 1, flange: 1, mstar: 1, silvermace: 1, crozier: 1 };
  W.isShield = (model) => !!SHIELDS[model];
  // a shield in the hand at its true size (x, y, z on gfx.js's shapes): the round one some 85 cm across, the tower 135 cm high and 67 cm
  // wide; its face and rim thickened less than they are widened. The models to show (shop, codex, racks) keep the small measure
  W.SHIELD_SIZE = { buckler: [2.04, 2.04, 1.25], tower: [1.8, 2.33, 1.3] };
  W.shieldSize = (kind, o) => { const v = W.SHIELD_SIZE[kind] || W.SHIELD_SIZE.buckler; o = o || new THREE.Vector3(); return o.set(v[0], v[1], v[2]); };
  // a figure's shield (the co-op body): the shield of a model to show (W.meleeDisplayModel) taken onto the figure's left hand at its true size,
  // its face out past the back of the fist. null when the model has none
  W.shieldOnHand = function (root, hand, kind) {
    const l = root && root.children[1], sg = l && l.userData.shield; if (!sg || !hand) return null;
    l.remove(sg); const g = new THREE.Group(); g.add(sg);
    sg.position.set(0, 0, 0); sg.rotation.set(0, Math.PI, kind === 'tower' ? Math.PI / 2 : 0); W.shieldSize(kind, sg.scale);
    g.position.set(0, -0.05, 0.07); hand.add(g);
    return g;
  };
  function buildShield(l, kind, mk, mats, PG, box, gold, dark, big, own) {
    const sg = new THREE.Group(); l.add(sg); l.userData.shield = sg;
    if (big) W.shieldSize(kind, sg.scale); else sg.scale.setScalar(kind === 'tower' ? 0.52 : 0.5);
    sg.rotation.y = 0.35; // held a little turned, its face towards the middle of the view
    // (the shield shaped in gfx.js: a domed round one with rim, boss and studs; a tall plate bent round the arm)
    const SP = G.GFX && G.GFX.shieldParts ? G.GFX.shieldParts(kind) : null;
    if (SP && own) { for (const q of SP.parts) { const o = new THREE.Mesh(q.g, own[q.m] || dark); o.position.set(q.at[0], q.at[1], q.at[2]); sg.add(o); } return sg; }   // (a mace's shield: its surfaces are its own, mace.js)
    if (SP) {
      // (its cloth at the weave's own size on the large one: the texture laid over it three times)
      let cm = G.Tex.tex.cloth.map;
      if (big && cm && kind === 'buckler' && G.GFX.retile) { const c3 = buildShield.c3 || (buildShield.c3 = G.GFX.retile(cm)); if (c3 !== cm) { c3.repeat.set(3, 3); cm = c3; } else buildShield.c3 = null; }
      const MM = { face: kind === 'buckler' ? mk({ color: 0x6a2a20, metalness: 0.25, roughness: 0.55, map: cm }) : mk({ color: 0x3c3f48, metalness: 0.6, roughness: 0.38 }), steel: mats.steel, gold, dark };
      for (const q of SP.parts) { const o = new THREE.Mesh(q.g, MM[q.m] || dark); o.position.set(q.at[0], q.at[1], q.at[2]); sg.add(o); }
      return sg;
    }
    if (kind !== 'tower') {
      const face = mk({ color: 0x6a2a20, metalness: 0.25, roughness: 0.55, map: G.Tex.tex.cloth.map });
      const disk = new THREE.Mesh(PG.cyl, face); disk.scale.set(0.2, 0.03, 0.2); disk.rotation.x = Math.PI / 2; sg.add(disk);
      const rim = new THREE.Mesh(PG.torus, mats.steel); rim.scale.set(0.2, 0.2, 0.25); sg.add(rim);
      const boss = new THREE.Mesh(PG.sph, mats.steel); boss.scale.set(0.055, 0.055, 0.04); boss.position.z = -0.02; sg.add(boss);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; box(sg, 0.02, 0.15, 0.012, Math.cos(a) * 0.1, Math.sin(a) * 0.1, -0.018, gold, 0, 0, a + Math.PI / 2); }
      for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; const rv = new THREE.Mesh(PG.sph, mats.steel); rv.scale.setScalar(0.01); rv.position.set(Math.cos(a) * 0.175, Math.sin(a) * 0.175, -0.02); sg.add(rv); }
    } else {
      const face = mk({ color: 0x3c3f48, metalness: 0.6, roughness: 0.38 });
      box(sg, 0.36, 0.56, 0.03, 0, 0, 0, face);
      for (const y of [-0.27, 0.27]) box(sg, 0.38, 0.03, 0.045, 0, y, -0.004, dark);
      for (const x of [-0.175, 0.175]) box(sg, 0.03, 0.58, 0.045, x, 0, -0.004, dark);
      box(sg, 0.05, 0.5, 0.02, 0, 0, -0.022, mats.steel); box(sg, 0.3, 0.05, 0.02, 0, 0.07, -0.022, mats.steel);
      const boss = new THREE.Mesh(PG.oct, gold); boss.scale.set(0.05, 0.03, 0.05); boss.rotation.x = Math.PI / 2; boss.position.set(0, 0.07, -0.04); sg.add(boss);
      for (const x of [-0.15, 0.15]) for (const y of [-0.24, 0, 0.24]) { const rv = new THREE.Mesh(PG.sph, mats.steel); rv.scale.setScalar(0.013); rv.position.set(x, y, -0.03); sg.add(rv); }
    }
    return sg;
  }
  // the core of an element on a blade: at its root over the guard, on both flats; on a haft, near the head. [up the weapon, across it, how
  // far out that face is, its size]
  const CORE_AT = {
    sknife: [0.0895, 0, 0.003, 0.56], knife: [0.0885, 0.002, 0.0025, 0.56], kukri: [0.1, 0.004, 0.0025, 0.56], machete: [0.0965, 0, 0.0012, 0.6], katana: [0.147, 0, 0.0022, 0.56], rapier: [0.142, 0, 0.0028, 0.44], twin: [0.108, 0.002, 0.0025, 0.52],
    mace: [0.29, 0, 0.0145, 0.75], flange: [0.27, 0, 0.0118, 0.7], mstar: [0.225, 0, 0.0145, 0.75], silvermace: [0.26, 0, 0.0128, 0.7], crozier: [0.264, 0, 0.0138, 0.7],
    wrench: [0.098, 0, 0.0128, 0.6], monkey: [0.098, 0, 0.0116, 0.6], chainwrench: [0.17, 0, 0.0126, 0.7], hydwrench: [0.17, -0.014, 0.015, 0.6], spanner: [0.112, 0, 0.0128, 0.7],
    buckler: [0.1, 0, 0.0028, 0.6], holy: [0.14, 0, 0.003, 0.62], tower: [0.152, 0, 0.0212, 0.7], axe: [0.3, 0, 0.0135, 0.8], hammer: [0.29, 0, 0.0145, 0.85], spear: [0.72, 0, 0.0145, 0.8], scythe: [0.77, 0, 0.0155, 0.85],
  };
  // (that core by itself, its face to +x)
  W.coreModel = function (id, k) {
    const X = G.GFX, h = new THREE.Group(); if (!id || !X || !X.coreParts || !W.coreMats) return h;
    const el = G.attBase(id).slice(2), cm = W.coreMats(el);
    for (const q of X.coreParts(el, 0.0045, 1)) { const o = new THREE.Mesh(q.g, cm[q.m] || W.partMat(q.m)); if (q.m === 'glass') o.renderOrder = 2; h.add(o); }
    h.scale.setScalar(k || 1); return h;
  };
  // on the gauntlets of gilt plates: on the back of each hand, upon whatever plate is highest there
  function coreOnMidas(m, id) {
    const gps = []; m.group.traverse((o) => { if (o.userData.gaunt) gps.push(o); });
    for (const gp of gps) {
      const bx = new THREE.Box3(), v = new THREE.Vector3(), at = W.MIDAS_CORE || [0, 0]; let y = -1;
      for (const o of gp.children) { const q = o.geometry.attributes.position; for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i).add(o.position); bx.expandByPoint(v); if (Math.hypot(v.x - at[0], v.z - at[1]) < 0.012) y = Math.max(y, v.y); } }
      W._midasBox = bx; if (y < -0.5) continue;
      const c = W.coreModel(id, 0.8); c.rotation.z = Math.PI / 2; c.position.set(at[0], y - 0.001, at[1]); gp.add(c);
    }
  }
  function coreOn(m, def, id) {
    if (id && (def.id === 'm_midas' || def.trait === 'stormfist')) return coreOnMidas(m, id);
    const at = CORE_AT[def.model], X = G.GFX; if (!at || !id || !X || !X.coreParts || !W.coreMats) return;
    const el = G.attBase(id).slice(2), L = X.coreParts(el, 0.0045, 1), cm = W.coreMats(el), of = (n) => cm[n] || W.partMat(n);
    for (const w of [m.wg, def.model === 'twin' && m.l.userData.knife]) if (w) {
      const h = new THREE.Group(); h.position.set(0, at[0], at[1]); h.rotation.x = Math.PI / 2; w.add(h);
      for (const s of [-1, 1]) for (const q of s > 0 ? L : X.flipX(L)) { const o = new THREE.Mesh(q.g, of(q.m)); o.position.x = s * at[2]; o.scale.setScalar(at[3]); if (q.m === 'glass') o.renderOrder = 2; h.add(o); }
    }
  }
  W.meleeDisplayModel = function (def, atts) {
    if (!W.mats) return new THREE.Group();
    const m = buildMelee(def); if (atts && atts.core) coreOn(m, def, atts.core);
    if (SHIELDS[def.model]) {
      m.r.children.filter((o) => o !== m.wg).forEach((o) => m.r.remove(o));
      m.l.children.filter((o) => o !== m.l.userData.shield).forEach((o) => m.l.remove(o));
      m.wg.rotation.order = 'ZXY'; m.wg.rotation.set(0.18, 1.38, Math.PI / 3.1); m.r.position.set(0.05, -0.05, 0.06);
      m.l.position.set(-0.03, 0.03, -0.04); m.l.rotation.set(0, 1.0, 0); m.l.visible = true;
      return m.group;
    }
    if (def.model === 'fists') {
      for (const h of [m.r, m.l]) h.children.filter((o) => o.userData && o.userData.sleeve).forEach((o) => h.remove(o));
      m.r.rotation.order = 'YXZ'; m.r.position.set(0.064, 0.014, 0.016); m.r.rotation.set(0.78, 2.55, -0.22);
      m.l.rotation.order = 'YXZ'; m.l.position.set(-0.064, -0.012, -0.016); m.l.rotation.set(0.72, -0.35, 0.24);
      m.l.visible = true;
      return m.group;
    }
    if (def.model === 'twin') {
      const k2 = m.l.userData.knife;
      m.r.children.filter((o) => o !== m.wg).forEach((o) => m.r.remove(o));
      m.l.children.filter((o) => o !== k2).forEach((o) => m.l.remove(o));
      m.wg.rotation.order = 'ZXY'; m.r.position.set(0.042, -0.01, 0.015); m.wg.rotation.set(0.18, 1.35, Math.PI / 3.4);
      if (k2) { k2.rotation.order = 'ZXY'; m.l.position.set(-0.042, 0.01, -0.015); k2.rotation.set(-0.18, -1.35, -Math.PI / 3.4); }
      m.l.visible = true;
      return m.group;
    }
    m.r.children.filter((o) => o !== m.wg).forEach((o) => m.r.remove(o));
    m.group.remove(m.l);
    m.wg.rotation.order = 'ZXY';
    m.wg.rotation.set(0.18, 1.38, Math.PI / 3.1);
    return m.group;
  };

  const DRAW_DUR = { flip: 0.46, twirl: 0.5, toss: 0.56, baton: 0.56, fists: 0.42, knifetoss: 0.6 };
  W.drawStyle = function (def) {
    const m = def.model;
    if (m === 'fists') return 'fists';
    if (m === 'sknife') return 'knifetoss';
    if (m === 'knife' || m === 'frostknife' || m === 'kukri' || m === 'twin') return 'flip';
    if (m === 'axe' || m === 'hammer' || m === 'thunder' || (G.Wrench && G.Wrench.KINDS.includes(m))) return 'toss';
    if (m === 'spear' || m === 'scythe') return 'baton';
    return 'twirl';
  };
  // a melee weapon with an element: its motes in a dark shade of that colour, the trail of its swing tinted by it (trailStyle), and - an
  // element put on by a 属性コア - a faint skin of that colour over it. A weapon whose element is its own shows it in what it is made of
  // (gfx.js: frost on blued steel, steel coloured by heat, old copper): no skin
  function elFilm(m, el) {
    if (!m || !el || !G.Elem.BY[el]) return;
    const hex = G.Elem.BY[el].hex, dim = new THREE.Color(hex), h = {}; dim.getHSL(h, THREE.SRGBColorSpace); dim.setHSL(h.h, h.s * 0.4, h.l * 0.3, THREE.SRGBColorSpace);
    m.glow = dim.getHex(); m.el = el;
    if (m.def && m.def.el === el) return;
    const mat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false });
    const meshes = []; m.wg.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) { const f = new THREE.Mesh(o.geometry, mat); f.scale.setScalar(1.05); f.renderOrder = 2; o.add(f); }
    m.film = mat;
  }
  // ---- the trail a swing leaves (fx.js bladeTrail): a thin streak of the air the edge has cut, gone in about a tenth of a second. Its
  // colour is that of the metal at the point (steel, iron), dark, an element mixed in faintly (embers, rime, a dull blue-white, a murky
  // green for venom, old gold for the holy blade); its width and its life go by the weapon's weight: the heavy ones (axe, hammers,
  // scythes) broad and short, the light ones (knives, the rapier, the twin fangs) thin and quick. [width at the point (m), life (s), opacity]
  const TRAIL_W = { light: [0.018, 0.065, 0.5], mid: [0.03, 0.09, 0.52], heavy: [0.06, 0.085, 0.55] };
  const TRAIL_K = { knife: 'light', sknife: 'light', frostknife: 'light', twin: 'light', rapier: 'light', kukri: 'light', axe: 'heavy', hammer: 'heavy', thunder: 'heavy', scythe: 'heavy', tower: 'heavy', mace: 'heavy', flange: 'heavy', mstar: 'heavy', silvermace: 'heavy', crozier: 'heavy', wrench: 'heavy', monkey: 'heavy', chainwrench: 'heavy', hydwrench: 'heavy', spanner: 'heavy' };
  const TRAIL_C = { hammer: 0x6a6c6a, thunder: 0x6a6c6a, tower: 0x6a6c6a, axe: 0x72757a, wrench: 0x6a6c6a, monkey: 0x6a6c6a, chainwrench: 0x6a6c6a, hydwrench: 0x6a6c6a, spanner: 0x6a6c6a };
  const TRAIL_T = { fire: 0x7a3a22, ice: 0xb8c0c4, volt: 0x8e9aac, water: 0x52687a, wind: 0x7c867a, earth: 0x7c6a46, poison: 0x58644a, holy: 0x8c7646 };
  W.trailStyle = function (def, el) {
    const k = TRAIL_W[TRAIL_K[def.model] || 'mid'], c = new THREE.Color(def.id === 'm_devour' ? 0x5c5e62 : TRAIL_C[def.model] || 0x7e8288);
    const tint = TRAIL_T[el] || (def.elem === 'poison' ? TRAIL_T.poison : def.model === 'holy' ? TRAIL_T.holy : null);
    if (tint) c.lerp(new THREE.Color(tint), 0.4);
    return { col: c.getHex(), w: k[0], life: k[1], a: k[2] };
  };
  // someone else's swing (co-op: their figure, js/coop/body.js): the same trail, along a short arc before them at the pace of a blow,
  // a little wider so that it reads from across a room
  W.remoteSwingTrail = function (pos, yaw, id) {
    const def = G.MELEE_BY_ID[id]; if (!def || def.model === 'fists') return;
    const st = W.trailStyle(def, def.el || null), fx = -Math.sin(yaw), fz = -Math.cos(yaw), path = [];
    for (let i = 0; i <= 10; i++) { const a = 0.95 - i * 0.19; path.push(V(pos.x + (fx * Math.cos(a) - fz * Math.sin(a)) * 1.2, pos.y + 1.5 - i * 0.045, pos.z + (fz * Math.cos(a) + fx * Math.sin(a)) * 1.2)); }
    G.fx.bladeSweep(path, st.col, Math.max(st.w * 1.5, 0.028), st.life * 1.3, st.a, 0.13);
  };
  W.melee = {
    equip(immediate) {
      P = G.player;
      if (mm) { W.vmRoot.remove(mm.group); if (G.ItemAnim && G.ItemAnim.release) G.ItemAnim.release(mm.group); }
      mm = buildMelee(P.melee.def, true);
      elFilm(mm, G.Elem.wEl(P.melee));
      if (P.melee.atts && P.melee.atts.core) coreOn(mm, P.melee.def, P.melee.atts.core);
      mm.trail = W.trailStyle(P.melee.def, mm.el || null);
      W.wearShow(P.melee, mm.group, mm.wg);
      W.vmRoot.add(mm.group); mm.group.visible = !!P.meleeMode;   // (made again with a gun in hand - a new blade's skin, a trade - it stays out of sight)
      W.switchT = 0;
      ms.ph = 'idle'; ms.t = 0; lastR = lastL = ms.fromR = ms.fromL = null;
      // draw flourish (flip / twirl / toss / baton spin / knuckle bump); quick-draw makes it snappier
      const st = W.drawStyle(P.melee.def);
      ms.draw = immediate === true ? null : { t: 0, style: st, dur: DRAW_DUR[st] * (P.has('k_quickdraw') ? 0.6 : 1) };
      if (ms.draw) { G.sfx.whoosh(0.25, st === 'toss' ? 0.8 : 1.4); animateMelee(0); }
      W.adsT = 0;
      G.ui.refreshWeapon();
    },
    show(v) { if (mm) mm.group.visible = v; const gm = W.getModel(); if (gm) gm.group.visible = !v; },
    rebuild() { if (P && P.meleeMode) W.melee.equip(true); },
  };
  W.setMelee = function () {
    P = G.player;
    if (P.meleeMode) return;
    { const g = W.standGun(); if (g) { if (!g.quit) return; g.quit(); } }
    P.beginHands('switch');   // (a reload, an item, a throwable, a search ... are put down: player.js stopActions)
    const old = P.weapon; if (old) { W.interruptReload(old); old.charge = 0; old.spin = 0; old.burstQ = 0; old.ramp = 0; }
    if (W.flameLoop) { W.flameLoop.stop(); W.flameLoop = null; }
    if (W.spinLoop) { W.spinLoop.stop(); W.spinLoop = null; }
    P.meleeMode = true;
    G.sfx.mech('switch');
    W.melee.equip(false);
    W.meleeDrawT = G.game.time; W.quickUsed = false;
    W.melee.show(true);
    // 早替え (兵士): the gun thrown aside as the blade comes out (weapons.js W.flingOut), and the change counted (classes.js CL.onSwap)
    { const gm = W.getModel(); if (old && gm && G.Classes && G.Classes.quickDraw && G.Classes.quickDraw() && W.vmRoot && W.vmRoot.visible) W.flingOut(gm.group); }
    if (W.swapped) W.swapped(old);
    G.ui.scope(false); W.isScoped = false;
  };
  // ---------------- key layout ----------------
  // P.wOrder says what sits on keys 1, 2, 3 (anything past the third is reachable with the mouse wheel only).
  // Entries are gun objects or 'm' for the melee weapon. A gun replaced in the shop takes over its predecessor's key.
  W.order = function () {
    P = G.player;
    // keys 1 and 2 hold guns (swap them from the inventory screen or by holding a key), key 3 is always the melee weapon
    let g = [0, 1].map((k) => { const t = (P.wOrder || [])[k]; return t && t !== 'm' && P.weapons.includes(t) ? t : null; });
    if (g[0] && g[0] === g[1]) g[1] = null;
    const spare = P.weapons.filter((w) => !g.includes(w));
    g = g.map((t) => t || spare.shift() || null);
    const o = [g[0], g[1], 'm'].concat(spare);
    P.wOrder = o;
    return o;
  };
  W.orderList = () => W.order().filter(Boolean);
  // guns in key order, and a "[1] " style prefix for menus (forge, attachments, shop swaps follow the key layout)
  W.gunsInOrder = () => W.orderList().filter((t) => t !== 'm');
  // the two gun keys exactly as bound, an empty key staying null (what the inventory screen draws: slot i is key i + 1)
  W.gunSlots = () => { const o = W.order(); return [o[0] || null, o[1] || null]; };
  W.keyLabel = (t) => { const i = W.order().indexOf(t); return i < 0 ? '' : i < 3 ? `[${i + 1}] ` : '[⇕] '; };
  W.curTok = () => (G.player.meleeMode ? 'm' : G.player.weapon);
  W.selectTok = function (t) { if (G.player.handsBlocked()) return; if (t === 'm') W.setMelee(); else if (t) W.switchTo(G.player.weapons.indexOf(t)); }; // (not in the pile driver's slam)
  W.tokInfo = function (t) {
    if (t === 'm') { const d = G.player.melee.def; return { icon: d.icon, name: d.name, rarity: d.rarity, sub: '近接' }; }
    return { icon: t.def.icon, name: t.def.name, rarity: t.def.rarity, sub: '' };
  };
  // 1/2/3 switch straight to that slot (which gun sits on 1 or 2 is changed by drag & drop in the Tab screen)
  W.handleSwitch = function () {
    P = G.player;
    if (P.duelLock) return false; // a duel (duel.js) keeps the melee weapon in hand
    const o = W.order();
    for (let k = 0; k < 3; k++) if (I.hit('w' + (k + 1)) && o[k] && !(o[k] === W.curTok() && G.Dual && G.Dual.flip())) W.selectTok(o[k]); // (the key of the gun in hand: one gun or two, js/dual.js)
    if (I.wheel && !(G.SkillCast && G.SkillCast.wheels())) {
      const L = W.orderList(), cur = L.indexOf(W.curTok());
      W.selectTok(L[(cur + (I.wheel > 0 ? 1 : L.length - 1)) % L.length]);
    }
    return false;
  };

  // ---------------- logic ----------------
  W.updateMeleeMode = function (dt) {
    P = G.player;
    W.flashOff();
    if (!mm) W.melee.equip(true);
    const s = W.mStats = W.meleeStats(P.melee);
    W.adsT = Math.max(0, W.adsT - dt * 8); P.adsActive = false;
    if (W.switchT > 0) W.switchT -= dt;
    if (ms.draw && ms.draw.t > ms.draw.dur * 0.5 && (I.mpressed[0] || I.mpressed[2])) ms.draw = null;
    const blocked = !!ms.draw || W.switchT > 0 || P.mantle || P.pileState || W.anim.throwT > 0 || G.ItemAnim.busy() || G.GrenHold.active() || G.abilities.wheelOpen();
    guardTick(dt, blocked);
    if (P.duelLock) { /* no attacks in a duel (duel.js) */ } else if (ms.ph === 'idle' && !blocked && (!gd.on || isMace(P.melee.def))) {
      if (I.mpressed[2] || (W.heldHeavy && I.mouse[2])) { W.heldHeavy = false; startHeavy(s); }   // (heldHeavy: an item put down by this button, abilities.js tickUseCut)
      else if (I.mouse[0]) startLight(s);
    } else if (ms.ph === 'light' && !blocked && (!gd.on || isMace(P.melee.def)) && ms.t >= ms.dur * 0.8 && (I.mouse[0] || I.mpressed[0])) {
      if (I.mpressed[2]) startHeavy(s); else startLight(s);
    }
    if ((I.mouse[0] || I.mouse[2]) && P.sprinting) { P.sprinting = false; P.lastShotT = G.game.time - 0.1; }
    // advance
    if (ms.ph !== 'idle') {
      ms.t += dt;
      if (ms.ph === 'light') {
        if (!ms.hitDone && ms.t >= ms.hitAt) { ms.hitDone = true; doHit(s, false); }
        if (ms.t >= ms.dur) { ms.ph = 'idle'; ms.endT = G.game.time; }
      } else if (ms.ph === 'hwind') {
        if (Math.random() < dt * 30 && mm.glow) spawnGlow(mm.glow, 0.5);
        if (ms.t >= ms.dur) {
          ms.ph = 'hrec'; ms.t = 0; ms.dur = s.heavy[2]; ms.hitDone = false;
          ms.hitAt = 0.05;
          G.sfx.swing(true, P.melee.def.mcat);
          if (s.trait === 'lunge') { const f = P.forward(); f.y = 0; f.normalize(); P.vel.x = f.x * 19; P.vel.z = f.z * 19; ms.hitAt = 0.13; ms.lungeT = 0.18; P.invulnT = Math.max(P.invulnT || 0, 0.25); }
        }
      } else if (ms.ph === 'hrec') {
        if (ms.lungeT > 0) { ms.lungeT -= dt; const f = P.forward(); f.y = 0; f.normalize(); P.vel.x = f.x * 19; P.vel.z = f.z * 19; }
        if (!ms.hitDone && ms.t >= ms.hitAt) { ms.hitDone = true; doHit(s, true); }
        if (ms.t >= ms.dur) ms.ph = 'idle';
      }
    }
    animateMelee(dt, s);
  };
  function startLight(s) {
    // 剣鬼: every 4th light blow comes out as a heavy one, with no wind-up
    if (P.has('k_demon')) { W.demonN = (W.demonN || 0) + 1; if (W.demonN >= 4) { W.demonN = 0; startHeavy(s); ms.dur = 0.01; G.fx.sparks(G.camera.position.clone().addScaledVector(P.forward(), 1.2), null, 10, 0xff6a5a, 4); return; } }
    const kind = W.meleeKind(P.melee.def);
    P.beginHands('melee');   // (a search is put down)
    ms.fromR = lastR; ms.fromL = lastL;
    ms.ph = 'light'; ms.t = 0; ms.dur = s.swing; ms.hitDone = false; ms.combo++;
    const tok = ms.tok = {}; // (this swing's mark, info.tok: every blow that comes of it carries it - doHit, the dagger, the crescent of 飛燕 - for the boons that count a swing once)
    ms.side = ms.combo % 2 ? 1 : -1;
    // (a mace or a big wrench: from the right, from the left, then brought down - begun again once it has rested a moment)
    if (isMace(P.melee.def) || (G.Wrench && G.Wrench.is(P.melee.def))) { ms.step = ms.step > 0 && ms.step < 3 && G.game.time - (ms.stepT || 0) < s.swing + 0.7 ? ms.step + 1 : 1; ms.stepT = G.game.time; ms.side = ms.step === 2 ? -1 : 1; } else ms.step = 0;
    if (P.has('k_throw') && ms.combo % 3 === 0) setTimeout(() => W.throwDagger(s, tok), 60);
    ms.hitAt = s.swing * (kind === 'jab' ? 0.3 : kind === 'thrust' ? 0.34 : 0.36);
    G.sfx.swing(false, P.melee.def.mcat);
    if (P.weapon) P.weapon.reloading = false;
  }
  function startHeavy(s) {
    P.beginHands('melee');
    ms.fromR = lastR; ms.fromL = lastL;
    ms.ph = 'hwind'; ms.t = 0; ms.dur = s.heavy[1]; ms.hitDone = false; ms.step = 0; ms.parried = false; ms.tok = {}; ms.quick = false;
    if (G.game.time < (W.fastHeavyUntil || 0)) { ms.dur *= 0.5; ms.quick = P.has('k_chainheavy'); W.fastHeavyUntil = 0; } // (溜め返し)
    G.sfx.mech('boltBack', 0, 0.35);
  }
  function spawnGlow(col, k) {
    if (!mm) return;
    const tp = tipWorld();
    const c = new THREE.Color(col);
    G.fx.add.spawn(tp.x, tp.y, tp.z, U.rand(-0.3, 0.3), U.rand(0, 0.6), U.rand(-0.3, 0.3), 0.35, 0.05 * k, 0.01, c.r, c.g, c.b, 0.9, 0, 0);
  }
  // how far what a hand holds reaches from the hand's root (its farthest point, the sleeve's and the blade's alike), measured once
  function reachOf(o) {
    if (o.userData.reach !== undefined) return o.userData.reach;
    o.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(o.matrixWorld).invert(), m = new THREE.Matrix4(), c = V(0, 0, 0), sc = V(0, 0, 0);
    let r = 0;
    o.traverse((q) => {
      if (!q.isMesh || !q.geometry) return;
      const g = q.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      m.multiplyMatrices(inv, q.matrixWorld); c.copy(g.boundingSphere.center).applyMatrix4(m); sc.setFromMatrixScale(m);
      r = Math.max(r, c.length() + g.boundingSphere.radius * Math.max(sc.x, sc.y, sc.z));
    });
    return (o.userData.reach = r);
  }
  function tipWorld(left) {
    mm.group.updateMatrixWorld(true);
    const k2 = left ? mm.l.userData.knife : null;
    const p = (k2 || mm.wg).localToWorld(V(0, mm.tipY, 0));
    if (mm.def.model === 'fists') { mm.r.updateMatrixWorld(true); p.copy(mm.r.localToWorld(V(0, 0, -0.05))); }
    p.z *= 0.9;
    return G.camera.localToWorld(p);
  }

  // 深淵の槍: a heavy blow throws it (a gravity well where it sticks); the next heavy blow calls it back through everything on the way
  W.spear = null;
  W.spearClear = function () { if (W.spear && W.spear.mesh) G.scene.remove(W.spear.mesh); W.spear = null; };
  W.abyssSpear = function (o, f, dmg, own) {
    const C = G.combat;
    if (W.spear && W.spear.area === G.game.area) {
      // the recall: from where it stuck to your hand, piercing every foe on the line
      const from = W.spear.pos.clone(), to = P.chestPos(), d = to.clone().sub(from), L = d.length(); d.normalize();
      for (const e of G.enemies.inRadius(from.clone().addScaledVector(d, L / 2), L / 2 + 1.5)) {
        if (!e.alive || e.ally) continue;
        const c = e.centerPos(), t = c.clone().sub(from).dot(d); if (t < 0 || t > L) continue;
        if (c.clone().sub(from.clone().addScaledVector(d, t)).length() > 1.5 + e.radius) continue;
        C.damageEnemy(e, dmg * 1.4, Object.assign({ src: 'melee', pos: c, dir: d.clone(), knock: 6, shieldMul: 1.5 }, own));
      }
      G.fx.beam(from, to, 0x9a6aff, 0.3, 0.35); G.fx.beam(from, to, 0xe0d0ff, 0.08, 0.25); G.sfx.whoosh(0.6, 1.2); G.sfx.chain && G.sfx.chain(0.4, 0.5);
      W.spearClear();
      return;
    }
    W.spearClear();
    // the throw: up to 25 m, stopped by a wall or the first foe in the way
    const wh = G.world.raycast(o, f, 25), eh = G.enemies.raycast(o, f, wh ? wh.t : 25, 0.4);
    const L = eh ? eh.t : wh ? wh.t : 25, pos = o.clone().addScaledVector(f, Math.max(1, L - 0.2));
    G.fx.beam(o.clone().addScaledVector(f, 0.6), pos, 0x9a6aff, 0.12, 0.3);
    for (const e of G.enemies.inRadius(pos, 2.5)) if (e.alive && !e.ally) C.damageEnemy(e, dmg * 1.2, Object.assign({ src: 'melee', pos: e.centerPos(), dir: f.clone(), knock: 5 }, own));
    const fl = G.world.floorBelow(pos.x, pos.y + 0.3, pos.z), ground = V(pos.x, fl > -50 ? fl : pos.y, pos.z);
    C.zone(ground, 4.5, 6, 'gravity', 0);
    const m = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6), new THREE.MeshStandardMaterial({ color: 0x241c22, emissive: 0x3a2a4a, emissiveIntensity: 0.12, metalness: 0.6, roughness: 0.45 }));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.45, 6), new THREE.MeshStandardMaterial({ color: 0x8a8e96, emissive: 0x4a3a6a, emissiveIntensity: 0.12, metalness: 0.9, roughness: 0.32 }));
    tip.position.y = -1.3; tip.rotation.x = Math.PI; m.add(shaft); m.add(tip);
    m.position.copy(pos); m.quaternion.setFromUnitVectors(V(0, -1, 0), f.clone().normalize());
    G.scene.add(m);
    W.spear = { pos: pos.clone(), mesh: m, area: G.game.area, t: 8 };
    G.sfx.magic(pos, 'dark'); G.fx.ring(ground.clone().add(V(0, 0.1, 0)), 4.5, 0x9a6aff, 0.5);
  };
  W.spearTick = function (dt) { if (!W.spear) return; if (W.spear.area !== G.game.area) return W.spearClear(); W.spear.t -= dt; if (W.spear.t <= 0) { G.fx.sparks(W.spear.pos, null, 10, 0x9a6aff, 4); W.spearClear(); } };
  const MACE_GUARD = W.MACE_GUARD = 0.6;   // (a mace's light blow with the guard up)
  function doHit(s, heavy) {
    const C = G.combat;
    const o = P.eyePos(), f = P.forward();
    const def = P.melee.def;
    const cleave = heavy && P.has('k_cleave');
    let range = s.range + (heavy ? 0.6 : 0) + (cleave ? 0.8 : 0);
    if (heavy && def.mcat === 'axe' && P.has('k_weaponway')) range *= 1.5; // (武器の真髄: the axe's heavy blow)
    if (W.meleeReach) range = W.meleeReach(range, heavy, o, f, s.arc); // (a skill's longer reach, shown as it swings: 巨人化's 巨人の腕, ultimates.js)
    const arc = cleave ? -1.1 : heavy ? s.arc - 0.12 : s.arc;
    let dmg = s.dmg * (heavy ? s.heavy[0] : 1) * (def.trait === 'devour' ? 1 + 0.08 * (W.devour || 0) : 1); // (喰魂の大鎌: its own layers, in its own blows)
    const mace = isMace(def) && !!G.Mace, slam = mace && !heavy && ms.step === 3;
    if (mace) dmg *= heavy ? G.Mace.take() : W.guarding() ? MACE_GUARD : 1; // (盾＆メイス: what the shield stopped goes into the heavy blow; from behind the raised shield a light one is weaker)
    const maxT = s.trait === 'pierceLine' || cleave ? 99 : s.trait === 'sweep' || s.trait === 'reap' ? 8 : heavy ? 5 : 3;
    const targets = new Map();
    const ray = G.enemies.raycastAll(o, f, range, null, 0.45);
    ray.sort((a, b) => a.t - b.t);
    // (nothing past a wall on the line of the swing - a stone wall set down, a thin partition: the foes beside the line are tried by their
    // own line of sight below, as they always were)
    const wallT = (() => { const wh = G.world.raycast(o, f, range); return wh ? wh.t + 0.05 : Infinity; })();
    for (const h of ray) { if (h.t > wallT) break; targets.set(h.e, h.part === 'head'); if (s.trait !== 'pierceLine') break; }
    for (const e of G.enemies.inRadius(o, range)) {
      if (targets.size >= maxT) break;
      if (targets.has(e)) continue;
      const c = e.centerPos(); const to = c.clone().sub(o); const d = to.length(); to.divideScalar(Math.max(0.001, d));
      if (to.dot(f) < arc && d > e.radius + 0.7) continue;
      if (d - e.radius > range) continue;
      if (!G.world.los(o, c)) continue;
      targets.set(e, false);
    }
    if (slam) G.Mace.slam(o, f, targets);
    let hit = false;
    const ck = W.cloakMark(), tok = ms.tok; // (透明化: the whole of this swing)
    if (targets.size && G.Classes) G.Classes.onMeleeHit(); // 連斬 (剣士): a swing that lands
    for (const [e, head] of targets) {
      hit = true;
      // attacking from behind: the enemy faces away from us
      const ef = V(Math.sin(e.yaw || 0), 0, Math.cos(e.yaw || 0)), toMe = P.pos.clone().sub(e.pos).setY(0).normalize();
      const backstab = !e.boss && ef.dot(toMe) < -0.3;
      const info = { src: 'melee', heavy, backstab, head, headMul: s.headMul, part: head ? 'head' : 'body', dir: f.clone(), knock: s.knock * (heavy ? 1.8 : 1), pos: e.centerPos(), elem: s.elem, elemChance: s.elemChance, el: G.Elem.wEl(P.melee), elBonus: G.Elem.coreDmg(P.melee), burn: !!s.burn, iceSlow: s.iceSlow || 0, critSlash: s.critSlash || 0, shieldMul: s.shieldMul, critBonus: s.critChance, lifesteal: s.lifesteal, ck, tok };
      let d = dmg;
      if (s.trait === 'silver' && e.def && e.def.undead) { d *= 1.5; if (!e.boss) G.fx.sparks(info.pos, null, 7, 0xf4f6ff, 4); } // (銀のメイス: silver burns the undead)
      if (heavy && s.trait === 'reap' && !e.boss && e.hp < e.maxHp * 0.25) { d = e.hp + e.shield + 1; info.forceCrit = info.forceExecute = true; }
      C.damageEnemy(e, d, info);
      if (heavy) C.stun(e, s.trait === 'quake' ? 1.2 : s.trait === 'bash' ? 1.4 : 0.5);
      if (s.trait === 'thunder' && (heavy || Math.random() < 0.4)) { C.chain(e, 2, d * 0.35, 8, { src: 'melee', proc: true }); G.fx.strike(e.centerPos(), 0xcfe0ff, heavy); }
      G.fx.blood(e.centerPos(), f, e.bloodColor || 0x6a0a0a, heavy ? 10 : 5);
      if (def.trait === 'stormfist' && G.Thunderfist) G.Thunderfist.onHit(e, heavy ? 2 : 1, s.dmg); // (雷鳴の拳: a brand, the fifth a bolt - thunderfist.js)
      if (def.trait === 'devour' && C.felled(e) && (e.mut || e.mutView)) { W.devour = Math.min(10, (W.devour || 0) + 1); C.leech(P.stats.maxHp * 0.015); G.ui.toastSmall(`🌑 魂を喰らった（${W.devour}層）`); }
    }
    // destructibles
    for (const ds of G.world.destructibles) if (ds.alive && ds.pos.distanceTo(o) < range + 0.3) { const to = ds.pos.clone().sub(o).normalize(); if (to.dot(f) > 0.45) { C.damageDestructible(ds, 999, ds.pos); hit = true; } }
    if (G.Strata.doors.length) for (const dr of G.Strata.doorsNear(o, range + 0.3, f, 0.45)) { G.Strata.hitDoor(dr, dmg, 'melee'); hit = true; }
    if (G.Gim && G.Gim.list.length && G.Gim.swing(o, range + 0.3, f, 0.45, 'melee')) hit = true; // (a field's device: gimmick.js)
    if (G.Wrench && G.Wrench.is(def) && G.Wrench.mend(o, f, range + 0.3, heavy)) hit = true;   // (an engineer's machine, mended)
    // wall impact sparks when hitting nothing
    if (!hit) { const wh = G.world.raycast(o, f, range * 0.9); if (wh) { G.fx.sparks(wh.point, wh.normal, def.mcat === 'fist' ? 0 : 6, 0xffd090, 4); G.fx.dust(wh.point, wh.normal, 0x8a8070, 2); G.sfx.impact(wh.point, wh.c.surf); } }
    // slash wave (buff): light attacks reach further
    if (!heavy && P.has('k_wave')) lineStrike(o, f, 7, dmg * 0.45, targets, 1.0, 0xc8e0ff, null, ck);
    if (heavy && P.has('k_quake') && s.trait !== 'quake') {
      const pos = P.pos.clone();
      C.explode(pos, 3.5, dmg * 0.45, { src: 'melee', noFx: true, knock: 8, proc: true, ck });
      for (const e of G.enemies.inRadius(pos, 4)) C.stun(e, 0.9);
      G.fx.ring(pos.clone().setY(pos.y + 0.1), 3.5, 0xd0b080, 0.4); G.fx.dust(pos, V(0, 1, 0), 0x8a7a60, 10); G.sfx.explosion(pos, 0.35); P.addShake(0.4);
    }
    // heavy specials (with the weapon's own element, its 属性コア and its chance of a crit, as its blows have)
    if (heavy) {
      const tr = s.trait, own = { el: G.Elem.wEl(P.melee), elBonus: G.Elem.coreDmg(P.melee), critBonus: s.critChance, ck, tok };
      if (tr === 'quake') {
        const pos = P.pos.clone();
        C.explode(pos, 4.8, dmg * 0.55, Object.assign({ src: 'melee', noFx: true, knock: 10, proc: true }, own));
        for (const e of G.enemies.inRadius(pos, 5.3)) C.stun(e, 1.2);
        G.fx.ring(pos.clone().setY(pos.y + 0.1), 5, 0xd0b080, 0.5); G.fx.dust(pos, V(0, 1, 0), 0x8a7a60, 16); G.sfx.explosion(pos, 0.5); P.addShake(0.6);
      } else if (tr === 'toll' && mace) {
        G.Mace.toll(dmg, own);
      } else if (tr === 'flameWave' || tr === 'beam') {
        const bm = tr === 'beam', len = bm ? 28 : 16, wid = bm ? 2 : 1.4, from = o.clone().addScaledVector(f, 0.8); // (光刃 (the legendary 聖剣) reaches further, wider and harder than 炎波)
        const to = o.clone().addScaledVector(f, len);
        const wh = G.world.raycast(o, f, len); if (wh) to.copy(wh.point);
        const L = to.distanceTo(o);
        for (const e of G.enemies.inRadius(o.clone().addScaledVector(f, L / 2), L / 2 + 1.5)) {
          if (targets.has(e)) continue;
          const c = e.centerPos(); const t = c.clone().sub(o).dot(f); if (t < 0 || t > L) continue;
          const perp = c.clone().sub(o.clone().addScaledVector(f, t)).length(); if (perp > wid + e.radius || !C.openTo(o.clone().addScaledVector(f, t), e)) continue; // (not through a wall beside the line)
          C.damageEnemy(e, dmg * (bm ? 1.2 : 0.7), Object.assign({ src: 'melee', pos: c, dir: f.clone(), knock: 4, burn: tr === 'flameWave', noMarker: false, shieldMul: 1.4 }, own));
        }
        if (tr === 'flameWave') { G.fx.beam(from, to, 0xff7a20, 0.35, 0.3); for (let i = 0; i < 18; i++) { const p = from.clone().lerp(to, i / 18); G.fx.flameLick(p.x, p.y - 0.3, p.z, 1.2); } G.sfx.whoosh(0.5, 0.8); }
        else { G.fx.beam(from, to, 0xffe8a0, 0.55, 0.35); G.fx.beam(from, to, 0xffffff, 0.16, 0.25); G.fx.flash(from, 0xffe0a0, 30, 0.2, 10); G.sfx.launcher('rail'); }
      } else if (tr === 'iai') {
        // 居合: everything on a 20 m line in front is cut through at once; the cuts land together 0.6 s later
        const len = 20, wh = G.world.raycast(o, f, len), L = wh ? wh.t : len, to = o.clone().addScaledVector(f, L), hit = [];
        for (const e of G.enemies.inRadius(o.clone().addScaledVector(f, L / 2), L / 2 + 1.6)) {
          if (!e.alive || e.ally) continue;
          const c = e.centerPos(), t = c.clone().sub(o).dot(f); if (t < 0 || t > L) continue;
          if (c.clone().sub(o.clone().addScaledVector(f, t)).length() > 1.6 + e.radius || !C.openTo(o.clone().addScaledVector(f, t), e)) continue;
          hit.push(e); G.fx.sparks(c, null, 6, 0xe8f0ff, 3);
        }
        G.fx.beam(o.clone().addScaledVector(f, 0.6), to, 0xe8f0ff, 0.08, 0.5); G.fx.beam(o.clone().addScaledVector(f, 0.6), to, 0x9ab8ff, 0.25, 0.35); G.sfx.whoosh(0.7, 1.4);
        const area = G.game.area;
        setTimeout(() => {
          if (!G.game || G.game.area !== area) return; // (left for the next area before the cuts land: none do)
          for (const e of hit) if (e.alive) { const c = e.centerPos(); C.damageEnemy(e, dmg * 1.6, Object.assign({ src: 'melee', pos: c, dir: f.clone(), knock: 5, noMarker: false, shieldMul: 1.6 }, own)); G.fx.sparks(c, null, 12, 0xffffff, 6); }
          if (hit.length) { G.sfx.impact && G.sfx.impact(P.pos, 'metal'); P.addShake(0.35); }
        }, 600);
      } else if (tr === 'abyssSpear') {
        W.abyssSpear(o, f, dmg, own);
      } else if (tr === 'thunder') {
        let n = 0;
        for (const e of G.enemies.inRadius(o.clone().addScaledVector(f, 5), 7)) {
          if (n >= 4) break;
          if (!C.openTo(o, e)) continue; // (the four are foes you can see, none behind a wall)
          n++;
          const c = e.centerPos();
          G.fx.lightning(c.clone().add(V(U.rand(-1, 1), 14, U.rand(-1, 1))), c, 0xd8e4ff);
          C.damageEnemy(e, dmg * 0.6, { src: 'melee', pos: c, el: 'volt', critBonus: s.critChance, shieldMul: 2, noMarker: true, ck, tok });
        }
        if (n) { G.sfx.zap(o); G.fx.flash(o.clone().addScaledVector(f, 4), 0xc8d8ff, 40, 0.25, 14); P.addShake(0.4); }
      }
    }
    if (G.Wrench && G.Wrench.is(def)) G.Wrench.after(s, o, f, dmg, heavy, targets, { el: G.Elem.wEl(P.melee), elBonus: G.Elem.coreDmg(P.melee), critBonus: s.critChance, ck, tok });
    if (heavy && G.Classes) G.Classes.onHeavy(o, f, dmg, tok); // 飛燕 (剣士): the heavy blow's crescent flies on
    if (heavy && W.onHeavy) W.onHeavy(o, f, dmg); // (a skill's on a heavy blow: 巨人化's 地走り, ultimates.js)
    G.sfx.meleeHit(hit, def.mcat, heavy);
    if (hit) {
      P.addShake(heavy ? 0.45 : 0.18);
      G.buffs.emit('onMeleeHit', { heavy });
      if (G.abilities.shadows) G.abilities.shadowCopy(dmg, true); // (影分身: and strike with you)
    }
  }

  // damage everything along a short line ahead (slash waves)
  function lineStrike(o, f, len, dmg, skip, width, col, elem, ck) {
    const C = G.combat;
    const wh = G.world.raycast(o, f, len); const L = wh ? wh.t : len;
    const from = o.clone().addScaledVector(f, 0.8), to = o.clone().addScaledVector(f, L);
    for (const e of G.enemies.inRadius(o.clone().addScaledVector(f, L / 2), L / 2 + 1.5)) {
      if (skip && skip.has(e)) continue;
      const c = e.centerPos(); const t = c.clone().sub(o).dot(f); if (t < 0 || t > L) continue;
      if (c.clone().sub(o.clone().addScaledVector(f, t)).length() > width + e.radius || !C.openTo(o.clone().addScaledVector(f, t), e)) continue;
      C.damageEnemy(e, dmg, { src: 'melee', proc: true, pos: c, dir: f.clone(), knock: 2, elem, elemChance: elem ? 1 : 0, ck });
    }
    G.fx.beam(from, to, col, 0.18, 0.18);
  }
  function throwDagger(s, tok) {
    if (!P.meleeMode) return;
    const o = P.eyePos(), f = P.forward();
    const p = G.combat.spawnProjectile({ kind: 'nail', pos: o.clone().addScaledVector(f, 0.6), vel: f.clone().multiplyScalar(70), grav: 4, owner: 'player', dmg: s.dmg * 0.8, radius: 0.12, pierce: 3, life: 3, headMul: 2, info: { src: 'melee', el: G.Elem.wEl(P.melee), elBonus: G.Elem.coreDmg(P.melee), tok } });
    G.sfx.swing(false, 'knife');
    return p;
  }
  W.throwDagger = throwDagger;

  // ---------------- animation ----------------
  const L = (a, b, k) => a + (b - a) * k;
  const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  function lerp6(A, B, k) { return [L(A[0], B[0], k), L(A[1], B[1], k), L(A[2], B[2], k), L(A[3], B[3], k), L(A[4], B[4], k), L(A[5], B[5], k)]; }
  // A pose of the weapon hand is [x, y, z, rx, ry, rz]: where the grip is (the view's space: x right, y up, z back) and the weapon's turn
  // (wg, order ZXY: ry turns it about its own blade first). Between two poses the place goes straight and the turn the shortest way round
  // (blend6): a blend of the three angles each on its own swung the blade off its line - through upright in the middle of a cut.
  const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _ea = new THREE.Euler(0, 0, 0, 'ZXY');
  function blend6(A, B, k) {
    _qa.setFromEuler(_ea.set(A[3], A[4], A[5], 'ZXY')); _qb.setFromEuler(_ea.set(B[3], B[4], B[5], 'ZXY')); _qa.slerp(_qb, k); _ea.setFromQuaternion(_qa, 'ZXY');
    return [L(A[0], B[0], k), L(A[1], B[1], k), L(A[2], B[2], k), _ea.x, _ea.y, _ea.z];
  }
  // A pose laid down as the grip's place, the way the blade points and the way its edge looks (wg's -z; for a head, its face; for the
  // scythe, its crescent): [x, y, z, blade x, y, z, edge x, y, z]
  const _kd = V(), _kx = V(), _kz = V();
  function key(a) {
    _kd.set(a[3], a[4], a[5]).normalize();
    const rx = Math.asin(U.clamp(_kd.z, -1, 1)), rz = Math.atan2(-_kd.x, _kd.y);
    _qa.setFromEuler(_ea.set(rx, 0, rz, 'ZXY')); _kx.set(1, 0, 0).applyQuaternion(_qa); _kz.set(0, 0, 1).applyQuaternion(_qa);
    return [a[0], a[1], a[2], rx, Math.atan2(-(a[6] * _kx.x + a[7] * _kx.y + a[8] * _kx.z), -(a[6] * _kz.x + a[7] * _kz.y + a[8] * _kz.z)), rz];
  }
  // the same pose for the left hand (a mirror in x)
  const mirror = (A) => [-A[0], A[1], A[2], A[3], -A[4], -A[5]];
  // along a strike's poses, at an even pace of turn (and of the grip's travel)
  function path(Ks, s) {
    if (!Ks.cum) {
      Ks.cum = [0];
      for (let i = 1; i < Ks.length; i++) {
        const A = Ks[i - 1], B = Ks[i]; _qa.setFromEuler(_ea.set(A[3], A[4], A[5], 'ZXY')); _qb.setFromEuler(_ea.set(B[3], B[4], B[5], 'ZXY'));
        Ks.cum.push(Ks.cum[i - 1] + 2 * Math.acos(Math.min(1, Math.abs(_qa.dot(_qb)))) + 3 * Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]));
      }
    }
    const c = Ks.cum, T = c[c.length - 1] * U.clamp(s, 0, 1);
    let i = 0; while (i < Ks.length - 2 && c[i + 1] < T) i++;
    const g = c[i + 1] - c[i]; return blend6(Ks[i], Ks[i + 1], g > 1e-6 ? (T - c[i]) / g : 1);
  }
  // The motions. A hand closed on a hilt holds the blade square to its forearm, give or take what the wrist bends (hand.js LIM): a blade
  // run on along the forearm cannot be held so, and the hand's solver turns the hilt into reach (itemanim.js rollTo) - asked for, the
  // thrust came out as a sweep of the flat sideways and the cuts as a blade standing upright. So a cut sweeps the blade across the view,
  // the edge first and the forearm behind it, its strike through two or three poses (the turn between two is the shortest, never more
  // than half a circle): the first cut from high on the right down across to the left, the second rising back from low on the left; the
  // heavy blow raised over the shoulder and brought down steeply across. A thrusting weapon is held across the palm (THRUST_TILT, given
  // to the hand: itemanim.js) so that its point runs on from the forearm, and is driven out along its own line and drawn back.
  const THRUST_TILT = 0.8;
  const MK = {
    slash: {
      rest: key([0.2, -0.19, -0.4, -0.25, 0.85, -0.45, -0.4, 0, -1]),
      guard: key([0.14, -0.13, -0.42, -0.95, 0.3, -0.1, 0, 0.5, -0.9]),
      light: [
        [key([0.25, -0.01, -0.4, 0.35, 0.85, -0.25, -1, 0.3, -0.2]), key([0.12, -0.14, -0.43, -0.92, 0.25, -0.3, -0.2, -1, 0]), key([0.0, -0.19, -0.42, -0.8, -0.4, -0.45, 0.4, -0.9, 0])],
        [key([-0.01, -0.19, -0.42, -0.85, -0.3, -0.45, 0.2, 1, 0]), key([0.1, -0.13, -0.44, -0.35, 0.88, -0.3, 1, 0.35, 0]), key([0.23, -0.03, -0.42, 0.65, 0.65, -0.35, 0.8, -0.6, 0])],
      ],
      // (the blow lands early in its sweep - the lunge's a little later: the blade is across the middle of the view by then)
      // (its edge down and forward into the mark all the way: an edge turned square down would roll the hand half round the hilt)
      heavy: [key([0.25, 0.0, -0.42, 0.25, 0.85, -0.15, -0.8, 0.2, -0.55]), key([0.18, -0.1, -0.45, -0.8, 0.3, -0.5, 0, -0.45, -0.9]), key([0.14, -0.17, -0.44, -0.85, 0.05, -0.5, 0, -0.45, -0.9])],
    },
    // (a thrust: the grip driven out along the blade's own line - the point held on the mark, the blade drawn on the screen as it goes)
    thrust: {
      rest: key([0.17, -0.19, -0.4, -0.17, 0.17, -1.6, 1, 0, 0]),
      guard: key([0.13, -0.15, -0.42, -0.6, 0.75, -0.3, -1, 0, 0]),
      light: [
        [key([0.2, -0.2, -0.3, -0.2, 0.18, -1.7, 1, 0, 0]), key([0.165, -0.168, -0.6, -0.2, 0.18, -1.7, 1, 0, 0])],
        [key([0.21, -0.19, -0.3, -0.21, 0.22, -1.7, 1, 0.3, 0]), key([0.173, -0.152, -0.595, -0.21, 0.22, -1.7, 1, 0.3, 0])],
      ],
      heavy: [key([0.24, -0.16, -0.14, -0.24, 0.14, -1.86, 1, 0, 0]), key([0.176, -0.122, -0.635, -0.24, 0.14, -1.86, 1, 0, 0])],
      tilt: THRUST_TILT,
    },
    // (the scythe: its head a long haft away, so it is reaped - the haft held across the palm as a thrusting weapon's is, the crescent
    // swept flat across the middle of the view, leading with its edge: right to left, then turned over and back left to right)
    reap: {
      rest: key([0.2, -0.19, -0.4, 0.25, 0.7, -0.65, -0.9, 0, -0.35]),
      guard: key([0.14, -0.13, -0.42, -0.95, 0.3, -0.1, 0, 0.5, -0.9]),
      light: [
        [key([0.24, -0.12, -0.38, 0.55, 0.6, -0.6, -0.7, 0, -0.64]), key([0.12, -0.16, -0.45, 0, 0.4, -1, -1, 0, 0]), key([0.0, -0.2, -0.42, -0.6, 0.25, -0.75, -0.75, 0, 0.6])],
        [key([0.0, -0.18, -0.42, -0.5, 0.55, -0.65, 0.75, 0, -0.58]), key([0.12, -0.15, -0.45, 0.05, 0.45, -1, 1, 0, 0.05]), key([0.24, -0.14, -0.4, 0.6, 0.35, -0.7, 0.76, 0, 0.65])],
      ],
      heavy: [key([0.26, 0.0, -0.35, 0.5, 0.8, -0.35, -0.85, 0.3, -0.4]), key([0.12, -0.14, -0.46, 0, 0.3, -1, -1, 0, 0]), key([-0.02, -0.22, -0.4, -0.65, 0, -0.75, -0.75, 0, 0.65])],
      tilt: THRUST_TILT,
    },
    // (an axe or a hammer: the head is the haft's length off, so it is chopped - the haft across the palm, the head brought down through
    // the middle of the view in three-quarter view, the bit leading: from high on the right, then a backhand from high on the left; the
    // heavy blow from over the shoulder, steeper)
    chop: {
      rest: key([0.2, -0.2, -0.4, 0.25, 0.85, -0.45, -0.4, 0, -1]),
      guard: key([0.14, -0.13, -0.42, -0.95, 0.3, -0.1, 0, 0.5, -0.9]),
      light: [
        [key([0.27, 0.0, -0.4, 0.45, 0.85, -0.1, -0.6, 0.2, -0.75]), key([0.13, -0.1, -0.46, -0.35, 0.6, -0.72, -0.75, -0.55, 0.05]), key([0.02, -0.2, -0.42, -0.7, 0, -0.7, -0.6, -0.6, 0.6])],
        [key([0.04, -0.01, -0.42, -0.45, 0.85, -0.1, 0.6, 0.2, -0.75]), key([0.12, -0.1, -0.46, 0.3, 0.6, -0.74, 0.75, -0.55, 0]), key([0.2, -0.2, -0.42, 0.6, 0, -0.8, 0.6, -0.6, 0.45])],
      ],
      heavy: [key([0.26, 0.06, -0.38, 0.2, 0.85, 0.45, 0, 0.45, -0.85]), key([0.14, -0.08, -0.46, -0.2, 0.7, -0.68, -0.35, -0.65, -0.6]), key([0.12, -0.19, -0.45, -0.2, 0.0, -0.98, -0.3, -0.95, 0.25])],
      tilt: THRUST_TILT,
    },
  };
  // (a mace: chopped as an axe is, from the right and from the left; the third blow raised over the head and brought down before you; held
  // up and ready beside the raised shield)
  MK.mace = Object.assign({}, MK.chop, {
    guard: key([0.27, -0.19, -0.43, 0.04, 0.9, -0.26, -0.6, -0.1, -0.75]),
    light: MK.chop.light.concat([[key([0.2, 0.08, -0.4, 0.05, 0.9, 0.42, 0, 0.42, -0.9]), key([0.12, -0.06, -0.48, -0.1, 0.72, -0.68, -0.1, -0.68, -0.7]), key([0.09, -0.21, -0.46, -0.08, -0.05, -1, 0, -1, 0.1])]]),
  });
  // (a big wrench: swung flat from the right and back from the left with the jaws leading, then brought down from over the head; the heavy
  // blow drawn back behind the shoulder and driven through)
  MK.wrench = Object.assign({}, MK.chop, {
    rest: key([0.21, -0.2, -0.41, 0.12, 0.9, -0.42, -0.5, 0, -0.9]),
    light: [
      [key([0.29, -0.03, -0.38, 0.62, 0.72, 0.05, -0.62, 0.35, -0.7]), key([0.14, -0.11, -0.47, -0.2, 0.5, -0.85, -0.95, -0.2, 0.1]), key([-0.01, -0.17, -0.42, -0.88, 0.1, -0.46, -0.45, -0.3, 0.84])],
      [key([0.02, -0.04, -0.4, -0.62, 0.74, 0.05, 0.62, 0.35, -0.7]), key([0.12, -0.11, -0.47, 0.2, 0.5, -0.85, 0.95, -0.2, 0.1]), key([0.23, -0.17, -0.42, 0.8, 0.1, -0.6, 0.55, -0.3, 0.78])],
      MK.mace.light[2],
    ],
    heavy: [key([0.3, 0.05, -0.33, 0.42, 0.74, 0.52, -0.3, 0.6, -0.75]), key([0.15, -0.08, -0.48, -0.16, 0.66, -0.73, -0.5, -0.6, -0.6]), key([0.05, -0.2, -0.45, -0.42, -0.08, -0.9, -0.4, -0.88, 0.25])],
  });
  // (a knife: cut as a blade is; its heavy blow a short chop - raised by the right ear, the blade brought down across the middle of the
  // view point first, its edge into the mark, and on to low on the left. A stab with the blade upright, as it was, put the fist into
  // the mark and the point over it: the blow looked to be struck with the hilt)
  MK.knife = Object.assign({}, MK.slash, { heavy: [key([0.23, 0.05, -0.38, 0.3, 0.85, 0.15, -0.7, 0.2, -0.65]), key([0.13, -0.06, -0.46, -0.6, 0.6, -0.5, 0.1, -0.5, -0.85]), key([0.07, -0.16, -0.44, -0.8, -0.05, -0.55, 0.15, -0.6, -0.8])] });
  // (the twin fangs: each hand's quick cut kept up in the middle of the view, the short blade flat to the screen as it crosses - the
  // knife's cut ran low and pointed away, the blade hidden behind its own fist. Its heavy blow is the knife's chop
  // with both hands, crossing: raised a little lower, the two blades kept in the view as they rise)
  MK.twin = Object.assign({}, MK.knife, { light: [
    [key([0.25, -0.01, -0.4, 0.35, 0.85, -0.25, -1, 0.3, -0.2]), key([0.12, -0.13, -0.45, -0.75, 0.62, 0.05, -0.5, -0.8, 0]), key([0.0, -0.16, -0.45, -0.9, 0.25, 0.0, 0.2, -1, 0])],
    MK.knife.light[1],
  ], heavy: [key([0.2, -0.02, -0.4, 0.25, 0.9, -0.05, -0.7, 0.2, -0.65]), MK.knife.heavy[1], MK.knife.heavy[2]] });
  W.meleeTool = { key, mirror, blend6 };   // (gunlook.js: the poses of a weapon looked over are made as these are)
  // how a weapon is carried: the right hand's pose, and the left's (its shield, its other fang, its fist)
  const FIST = [0.19, -0.13, -0.36, 0.62, 0.36, 0.24];
  W.meleeRest = (def) => { const r = def.model === 'fists' ? FIST : W.meleeMotion(def).rest; return { R: r, L: def.model === 'fists' || def.model === 'twin' ? mirror(r) : SHIELD_POSE[def.model] ? SHIELD_POSE[def.model].rest : [-0.17, -0.2, -0.36, 0, 0, 0] }; };
  W.meleeKeys = MK;   // (for the tools that look at the motions: docs/tools)
  W.meleeVM = () => mm;
  // which motions a weapon is swung with (the scythe's own, an axe's or a hammer's; otherwise by its kind of blow)
  W.meleeMotion = (def) => (def.model === 'twin' ? MK.twin : def.model === 'scythe' ? MK.reap : isMace(def) ? MK.mace : G.Wrench && G.Wrench.is(def) ? MK.wrench : def.mcat === 'axe' || def.mcat === 'blunt' ? MK.chop : W.meleeKind(def) === 'thrust' ? MK.thrust : def.mcat === 'knife' ? MK.knife : MK.slash);
  W.meleeTilt = (def) => W.meleeMotion(def).tilt || 0;
  let wasStriking = false, lastR = null, lastL = null;
  // where the shield hand is (the shield's middle: [x, y, z, -, turn about y, -]): carried low at the left, an edge of it in the view;
  // guarded across the body, its top a little under the middle of the view (the aim and what is ahead seen over it); the heavy blow
  // drawn back to the left and driven out straight ahead, as low
  const SHIELD_POSE = {
    buckler: { rest: [-0.5, -0.5, -0.4, 0, 0.45, 0], guard: [-0.08, -0.52, -0.46, 0, 0.05, 0], wind: [-0.36, -0.54, -0.3, 0, 0.5, 0], bash: [-0.05, -0.5, -0.6, 0, -0.1, 0] },
    tower: { rest: [-0.56, -0.8, -0.4, 0, 0.5, 0], guard: [-0.08, -0.78, -0.48, 0, 0.05, 0], wind: [-0.4, -0.82, -0.32, 0, 0.5, 0], bash: [-0.05, -0.77, -0.6, 0, -0.1, 0] },
  };
  // (a mace's shield is half of the weapon: carried higher, more of it in the view; guarded, it stands up to just under the aim)
  const MACE_POSE = Object.assign({}, SHIELD_POSE.buckler, { rest: [-0.48, -0.445, -0.44, 0.08, 0.48, 0.04], guard: [-0.08, -0.45, -0.46, -0.06, 0.06, 0] });
  for (const k of ['mace', 'flange', 'mstar', 'silvermace', 'crozier']) SHIELD_POSE[k] = MACE_POSE;
  W.SHIELD_POSE = SHIELD_POSE;
  function animateMelee(dt, s) {
    if (!mm) return;
    const def = mm.def, kind = W.meleeKind(def);
    const fist = def.model === 'fists', twin = def.model === 'twin';
    // rest poses: [x, y, z, rx, ry, rz]
    const MV = W.meleeMotion(def);
    const REST = fist ? FIST : MV.rest;
    const LREST = fist ? [-0.19, -0.13, -0.36, 0.62, -0.36, -0.24] : twin ? mirror(MV.rest) : [-0.17, -0.2, -0.36, 0, 0, 0];
    let R = REST.slice(), Lp = LREST.slice();
    const t = ms.t, sd = ms.side;
    // (a swing begun while the last one was still coming back starts from where the hand was, not from rest: fromR, fromL)
    const fromR = ms.fromR || REST, fromL = ms.fromL || LREST;
    let striking = false;
    if (ms.ph === 'light') {
      const k = t / ms.dur;
      if (fist) {
        // jabs: alternate hands
        const right = sd > 0;
        const base = right ? REST : LREST;
        const E = right ? [0.05, -0.09, -0.54, 0.18, -0.12, -0.15] : [-0.05, -0.09, -0.54, 0.18, 0.12, 0.15];   // (as far as an arm reaches)
        const S = right ? [base[0] + 0.03, base[1] - 0.03, base[2] + 0.08, base[3], base[4], base[5]] : [base[0] - 0.03, base[1] - 0.03, base[2] + 0.08, base[3], base[4], base[5]];
        let P6;
        if (k < 0.15) P6 = lerp6(right ? fromR : fromL, S, k / 0.15);
        else if (k < 0.34) { P6 = lerp6(S, E, easeOut((k - 0.15) / 0.19)); striking = true; }
        else P6 = lerp6(E, base, ease((k - 0.34) / 0.66));
        if (right) R = P6; else Lp = P6;
      } else {
        // a cut or a thrust (the twin fangs: the right hand and the left in turn, the left's the right's in a mirror)
        const left = twin && sd < 0, Ks = MV.light[ms.step ? ms.step - 1 : sd > 0 || twin ? 0 : 1], from = left ? mirror(fromL) : fromR;
        const a = kind === 'thrust' ? 0.24 : 0.26, b = kind === 'thrust' ? 0.42 : 0.46;
        let P6;
        if (k < a) P6 = blend6(from, Ks[0], ease(k / a));
        else if (k < b) { P6 = path(Ks, ease((k - a) / (b - a))); striking = true; }
        else P6 = blend6(Ks[Ks.length - 1], ms.step && gd.k > 0.001 ? blend6(REST, MV.guard, ease(Math.min(1, gd.k))) : REST, ease((k - b) / (1 - b)));   // (a mace swung with the guard up goes back to the guard)
        if (left) { Lp = mirror(P6); R = blend6(fromR, REST, ease(Math.min(1, k / 0.3))); } else { R = P6; if (twin) Lp = blend6(fromL, LREST, ease(Math.min(1, k / 0.3))); }
      }
    } else if (ms.ph === 'hwind') {
      const k = Math.min(1, t / ms.dur);
      if (fist) R = lerp6(fromR, [0.26, -0.24, -0.12, 0.2, 0.3, 0], ease(k));
      else { R = blend6(fromR, MV.heavy[0], ease(k)); if (twin) Lp = mirror(blend6(mirror(fromL), MV.heavy[0], ease(k))); }
      const sh = k * 0.004; R[0] += U.rand(-sh, sh); R[1] += U.rand(-sh, sh);
    } else if (ms.ph === 'hrec') {
      // (the strike lasts until a little after the blow lands: the lunge's blow lands later)
      const ks = Math.max(0.1, ms.hitAt + 0.05), back = ease(Math.min(1, (t - ks) / Math.max(0.05, ms.dur - ks)));
      if (fist) {
        const H = [0.26, -0.24, -0.12, 0.2, 0.3, 0], E = [0.03, -0.1, -0.56, 0, -0.1, 0];
        if (t < ks) { R = lerp6(H, E, easeOut(t / ks)); striking = true; } else R = lerp6(E, REST, back);
      } else {
        const Ks = MV.heavy;
        if (t < ks) { R = path(Ks, ease(t / ks)); striking = true; } else R = blend6(Ks[Ks.length - 1], REST, back);
        if (twin) Lp = mirror(R);
      }
    }
    // (the twin fangs' heavy blow is both hands at once, the left the right's mirror: each kept to its own side, the fists not crossing)
    if (twin && (ms.ph === 'hwind' || ms.ph === 'hrec')) { const o = 0.07 * (ms.ph === 'hwind' ? ease(Math.min(1, t / ms.dur)) : 1 - (t < 0.1 ? 0 : Math.min(1, (t - 0.1) / 0.2))); R[0] += o; Lp[0] -= o; }
    // ---- shield: the heavy blow is a punch with the shield arm; the right hand only cocks back ----
    const shield = !!SHIELDS[def.model], SHP = shield ? SHIELD_POSE[def.model] : null;
    if (shield) {
      Lp = SHP.rest.slice();
      if (ms.step || (isMace(def) && ms.ph !== 'idle')) {
        // (a mace: the shield arm drawn in and up as the mace goes back, let out to the left as it comes down)
        const w = ms.ph === 'hwind' ? ease(Math.min(1, t / ms.dur)) : ms.ph === 'hrec' ? 1 - ease(Math.min(1, t / Math.max(0.1, ms.dur * 0.7))) : ms.ph === 'light' ? Math.sin(Math.min(1, t / ms.dur) * Math.PI) * (ms.step === 3 ? 0.8 : 0.4) : 0;
        // (the first light blow ends low on the left: the shield makes way for it, out and down)
        if (isMace(def) && ms.ph === 'light' && ms.step === 1) { Lp[0] -= 0.22 * w; Lp[1] -= 0.32 * w; Lp[4] += 0.3 * w; } else { Lp[0] += 0.07 * w; Lp[1] += 0.07 * w; Lp[4] += 0.12 * w; Lp[5] -= 0.06 * w; }
      } else if (ms.ph === 'hwind' || ms.ph === 'hrec') {
        R = ms.ph === 'hwind' ? blend6(fromR, REST, ease(Math.min(1, t / 0.15))) : REST.slice();
        const H = SHP.wind, E = SHP.bash;   // (E: as far as the arm reaches)
        if (ms.ph === 'hwind') { Lp = lerp6(Lp, H, ease(Math.min(1, t / ms.dur))); R[2] += 0.06 * ease(Math.min(1, t / ms.dur)); }
        else { const ks = 0.1; Lp = t < ks ? lerp6(H, E, easeOut(t / ks)) : lerp6(E, Lp, ease(Math.min(1, (t - ks) / Math.max(0.05, ms.dur - ks)))); }
        striking = false;
      }
    }
    // ---- guard: the weapon comes across in front (a shield is lifted to the middle) and is knocked back a little by each blocked hit ----
    if (gd.k > 0.001) {
      const k = ease(Math.min(1, gd.k)), kb = gd.kick * 0.05;
      const GR = isMace(def) ? MV.guard : shield ? [0.28, -0.32, -0.34, -1.05, 0.6, 0.35] : fist ? [0.1, -0.06, -0.3, 1.15, 0.25, 0.1] : MV.guard;
      const GL = shield ? SHP.guard : fist ? [-0.1, -0.06, -0.3, 1.15, -0.25, -0.1] : Lp;
      if (!(ms.step && ms.ph === 'light')) R = fist ? lerp6(R, GR, k) : blend6(R, GR, k); Lp = lerp6(Lp, GL, k);
      R[2] += kb; Lp[2] += kb; R[1] += kb * 0.4; Lp[1] += kb * 0.4;
    }
    // ---- draw flourish ----
    let spinX = 0, spinZ = 0, tossY = 0, tossZ = 0;
    if (ms.draw && ms.ph === 'idle') {
      const d = ms.draw; d.t += dt;
      const k = Math.min(1, d.t / d.dur);
      const sm = (a, b) => U.clamp((k - a) / (b - a), 0, 1);
      const low = [REST[0] + 0.05, REST[1] - 0.2, REST[2] + 0.06, REST[3], REST[4], REST[5]];
      const catchAt = { flip: 0.8, twirl: 0.74, toss: 0.72, baton: 0.78, fists: 0.4, knifetoss: 0.74 }[d.style];
      if (d.style === 'knifetoss') {
        // the knife leaves the hand: it is already in the air on the first frame (no dead frames), turns twice
        // around its own balance point at the top of a short arc, and drops back into the palm, which rises to meet it
        const f = sm(0, catchAt);
        const air = 0.05 + Math.sin((0.18 + f * 0.82) * Math.PI) * 0.12 * (1 - f * 0.35); // starts mid-rise, apex, falls into the hand
        tossY = f < 1 ? air * (1 - easeOut(Math.max(0, (f - 0.82) / 0.18))) : 0;
        const a = 0.7 * (1 - f) + easeOut(f) * Math.PI * 4; // two full turns (already turning on frame 1), ending upright
        spinX = -a;
        const open = [REST[0] + 0.01, REST[1] - 0.09, REST[2] + 0.03, REST[3], REST[4], REST[5]];
        if (k < catchAt) R = lerp6(open, [REST[0], REST[1] - 0.02, REST[2], REST[3], REST[4], REST[5]], ease(sm(0.35, catchAt)));
        else { R = REST.slice(); R[1] -= 0.035 * Math.sin(sm(catchAt, 1) * Math.PI); R[3] += 0.12 * Math.sin(sm(catchAt, 1) * Math.PI); }
        // rotate about the knife's middle, not the grip: keep the middle where the resting tilt (R[3]) puts it
        const cy = 0.13, t0 = R[3], t1 = R[3] + spinX;
        tossY += cy * Math.cos(t0) - cy * Math.cos(t1); tossZ = cy * Math.sin(t0) - cy * Math.sin(t1);
        tossZ -= 0.07 * Math.sin(Math.min(1, f) * Math.PI); // out in front of the hand, away from the lens
        if (f > 0 && f < 1) striking = true;
      } else if (d.style === 'flip') {
        // flick the blade up, it somersaults twice and lands back in the palm
        const up = [REST[0] - 0.02, REST[1] + 0.03, REST[2] - 0.02, REST[3], REST[4], REST[5]];
        if (k < 0.12) R = lerp6(low, up, easeOut(k / 0.12)); else if (k < catchAt) R = lerp6(up, REST, ease(sm(0.12, catchAt)));
        else { R = REST.slice(); R[1] -= 0.03 * Math.sin(sm(catchAt, 1) * Math.PI); }
        const f = sm(0, catchAt); tossY = Math.sin(f * Math.PI) * 0.24; spinX = 0.9 * (1 - f) - f * Math.PI * 4; // already mid-flip on the first frame
        if (f > 0 && f < 1) striking = true;
      } else if (d.style === 'twirl') {
        // rises from the hip while the blade spins a full circle in the wrist, then snaps into guard
        R = lerp6([REST[0] + 0.1, REST[1] - 0.22, REST[2] + 0.08, REST[3], REST[4], REST[5]], REST, easeOut(sm(0, 0.7)));
        const f = sm(0, catchAt); spinZ = 0.8 * (1 - f) - easeOut(f) * Math.PI * 2; spinX = Math.sin(f * Math.PI) * 0.5;
        if (f > 0 && f < 1) striking = true;
        if (k > catchAt) { const s2 = Math.sin(sm(catchAt, 1) * Math.PI); R[2] -= 0.04 * s2; R[3] -= 0.12 * s2; }
      } else if (d.style === 'toss') {
        // tossed up a little, flips once, caught with a heavy dip
        const up = [REST[0] - 0.01, REST[1] - 0.02, REST[2], REST[3], REST[4], REST[5]];
        if (k < 0.08) R = lerp6(low, up, easeOut(k / 0.08)); else if (k < catchAt) R = up.slice();
        else { R = lerp6(up, REST, ease(sm(catchAt, 1))); R[1] -= 0.08 * Math.sin(sm(catchAt, 1) * Math.PI); }
        const f = sm(0.04, catchAt); tossY = Math.sin(f * Math.PI) * 0.18; spinX = -f * Math.PI * 2;
        R[2] -= 0.16 * Math.sin(sm(0.08, catchAt) * Math.PI); R[0] -= 0.05 * Math.sin(sm(0.08, catchAt) * Math.PI); // keep the long haft away from the lens
        if (f > 0 && f < 1) striking = true;
      } else if (d.style === 'baton') {
        // the shaft spins like a baton twice in front of you while it swings into place
        R = lerp6([REST[0] - 0.24, REST[1] - 0.16, REST[2] - 0.04, REST[3], REST[4], REST[5]], REST, easeOut(sm(0, 0.85)));
        const f = sm(0, catchAt); spinZ = -easeOut(f) * Math.PI * 4;
        if (f > 0 && f < 1) striking = true;
      } else if (d.style === 'fists') {
        // both fists come up and bump knuckles, then settle into guard with a little roll of the wrists
        const RB = [0.05, -0.16, -0.42, 0, 0, 0.35], LB = [-0.05, -0.16, -0.42, 0, 0, -0.35];
        const lowL = [LREST[0] - 0.06, LREST[1] - 0.34, LREST[2] + 0.1, 0, 0, 0];
        if (k < catchAt) { R = lerp6(low, RB, easeOut(k / catchAt)); Lp = lerp6(lowL, LB, easeOut(k / catchAt)); }
        else { const f = sm(catchAt, 1); R = lerp6(RB, REST, ease(f)); Lp = lerp6(LB, LREST, ease(f)); R[5] += Math.sin(f * Math.PI * 2) * 0.25; R[3] -= Math.sin(f * Math.PI) * 0.3; }
      }
      if (!d.caught && k >= catchAt) {
        d.caught = true;
        if (d.style === 'fists') { G.sfx.melee && G.sfx.melee(false); P.addShake && P.addShake(0.05); }
        else if (d.style === 'toss') { G.sfx.mech('boltFwd', 0, 0.75); P.addShake && P.addShake(0.08); }
        else if (d.style === 'knifetoss') { G.sfx.mech('magIn', 0, 1.6); P.addShake && P.addShake(0.03); }
        else { G.sfx.mech('magIn', 0, d.style === 'twirl' ? 1.5 : 1.25); if (d.style === 'twirl' || mm.glow) for (let i = 0; i < 6; i++) spawnGlow(mm.glow || 0xffffff, 0.9); }
      }
      if (k >= 1) ms.draw = null;
    }
    if (G.GunLook) G.GunLook.meleePose(dt, R, Lp, mm);   // (looked over, idle hands: gunlook.js)
    lastR = R.slice(); lastL = Lp.slice();
    // grenade throw dips the hands
    if (W.anim.throwT > 0) { W.anim.throwT -= dt; const k = Math.sin(Math.min(1, W.anim.throwT / 0.4) * Math.PI); R[1] -= 0.2 * k; Lp[1] -= 0.2 * k; }
    // (let down for an item, a throw, a skill's motion: by as far as each hand's weapon reaches, so a long blade goes out of the view
    // with its hand and does not stand up in the middle of it without one)
    if (G.ItemAnim.lower > 0.001) { const k = G.ItemAnim.lower; R[1] -= (0.34 + reachOf(mm.r)) * k; Lp[1] -= (0.34 + reachOf(mm.l)) * k; }
    // bob / sway / sprint
    const bob = P.bobAmt || 0;
    const br = G.GunLook ? G.GunLook.breath(dt, mm.wt || (mm.wt = G.GunLook.wtArm(def)), 0) : { x: 0, y: 0, z: 0, rx: 0, rz: 0 };   // (the breath: gunlook.js)
    R[2] += br.z; R[3] += br.rx; R[5] += br.rz; Lp[2] += br.z; Lp[3] += br.rx; Lp[5] -= br.rz;
    const ox = Math.cos(P.bobPhase) * 0.012 * bob + W.anim.swayX + br.x, oy = -Math.abs(Math.sin(P.bobPhase)) * 0.014 * bob + W.anim.swayY + br.y + P.landDip * 0.15 + P.eyeOff * 0.1;
    W.anim.swayX = U.damp(W.anim.swayX, U.clamp(-I.mx * 0.0006, -0.05, 0.05), 10, dt);
    W.anim.swayY = U.damp(W.anim.swayY, U.clamp(I.my * 0.0006, -0.05, 0.05), 10, dt);
    const spr = W._spr = U.damp(W._spr || 0, P.sprinting || (G.Arrival && G.Arrival.noFight()) ? 1 : 0, 10, dt); // (held low in the lift chamber too: arrival.js)
    let sw = 0; if (W.switchT > 0) sw = W.switchT / 0.3;
    mm.r.position.set(R[0] + ox + 0.03 * spr, R[1] + oy - 0.04 * spr - 0.3 * sw, R[2]);
    mm.r.rotation.set(fist ? R[3] - 0.25 * spr : 0, R[4], fist ? R[5] : 0);
    if (!fist) { mm.wg.rotation.set(R[3] - 0.2 * spr - 0.6 * sw + spinX, R[4], R[5] + 0.3 * spr + spinZ); mm.wg.position.y = tossY; mm.wg.position.z = tossZ; mm.r.rotation.set(0, 0, 0); }
    if (mm.hf) mm.hf.rotation.set(R[3] - 0.2 * spr - 0.6 * sw, R[4], R[5] + 0.3 * spr);
    mm.l.position.set(Lp[0] + ox - 0.03 * spr, Lp[1] + oy - 0.04 * spr - 0.3 * sw, Lp[2]);
    mm.l.rotation.set(fist ? Lp[3] - 0.25 * spr : twin ? 0 : Lp[3], twin ? 0 : Lp[4], twin ? 0 : Lp[5]);
    // (the left fang: turned as the right one is, in a mirror; spun and tossed with it while it is drawn)
    if (twin && mm.l.userData.knife) {
      const k2 = mm.l.userData.knife, sp = ms.ph === 'idle';
      k2.rotation.set(Lp[3] - 0.2 * spr - 0.6 * sw + (sp ? spinX : 0), Lp[4], Lp[5] - 0.3 * spr); k2.position.set(0, sp ? tossY : 0, 0);
      if (mm.hl) mm.hl.rotation.set(Lp[3] - 0.2 * spr - 0.6 * sw, Lp[4], Lp[5] - 0.3 * spr);
    }
    if (!fist) mm.wg.position.x = 0;
    if (G.GunLook) G.GunLook.meleeTurn(mm);   // (turned round in the hand on the move: gunlook.js)
    const turned = !!(G.GunLook && G.GunLook.turning());
    if (G.MythicStage) G.MythicStage.meleePose(mm, ms, dt, striking); // (a mythic's motions, trail and effects: mythic_stage.js)
    // (each hand's wrist bent towards its elbow, now that it is where it will be drawn)
    // (a hilt held where no arm could hold it so is turned, with the weapon, into the hand's reach - not while it is in the air)
    if (G.ItemAnim.aim) {
      if (mm.rh) G.ItemAnim.aim(mm.rh, mm.hf && !tossY && !tossZ ? [mm.wg] : null);
      if (mm.lh) G.ItemAnim.aim(mm.lh, mm.l.userData.knife && (turned || !mm.l.userData.knife.position.y) ? [mm.l.userData.knife] : null);
    }
    if (G.GunLook) G.GunLook.meleeHands(mm, dt);   // (the free hand on it: gunlook.js)
    // the trail of the swing (trailStyle): from the point of the blade, and from the left one of the twin fangs; the heavy blow's a little
    // wider, the draw flourish's faint and short (no long chords across a spin)
    if ((striking || turned) && !fist) {
      if (!wasStriking) { G.fx.bladeCut('own'); G.fx.bladeCut('ownL'); }
      const st = mm.trail || W.trailStyle(def, null), fl = !!(spinX || spinZ || tossY || turned), w = st.w * (fl ? 0.45 : ms.ph === 'hrec' ? 1.3 : 1), life = fl ? 0.05 : st.life, a = st.a * (fl ? 0.5 : 1);
      G.fx.bladeTrail('own', tipWorld(), st.col, w, life, a, fl ? 0.3 : 0);
      if (twin && mm.l.userData.knife) G.fx.bladeTrail('ownL', tipWorld(true), st.col, w, life, a, fl ? 0.3 : 0);
    }
    wasStriking = (striking || turned) && !fist;
    if (mm.glow && Math.random() < dt * (mm.el ? 14 : 6)) spawnGlow(mm.glow, mm.el ? 0.55 : 0.4);
    if (G.Mace && isMace(def)) G.Mace.tick(dt, mm, tipWorld);   // (what the shield has stopped, seen on the metal: mace.js)
    if (mm.film) mm.film.opacity = 0.12 + Math.sin(G.game.time * 5) * 0.05 + (striking ? 0.12 : 0);
    W.isScoped = false;
    W.vmRoot.visible = G.game.state !== 'dead' && !G.player.dead && G.avatar.tpK < (G.avatar.returning ? 0.55 : 0.3);
    G.ui.scope(false);
  }
})();
