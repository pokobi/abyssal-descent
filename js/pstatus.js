'use strict';
// Player status-effect feedback: ring-gauge icons, tinted HP bar, coloured screen edges, tinted hands / weapon / avatar, and particles.
(function () {
  const PS = (G.PStatus = {});
  const U = G.U;
  const V = G.U.V;
  PS.DEFS = {
    burn: { icon: '🔥', name: '炎上', col: '#FF8A2B', rgb: [1, 0.45, 0.1] },
    poison: { icon: '☠️', name: '毒', col: '#A9D62B', rgb: [0.35, 0.85, 0.2] },
    shock: { icon: '⚡', name: '感電', col: '#FFE04A', rgb: [1, 0.9, 0.35] },
    slow: { icon: '🐌', name: '鈍化', col: '#6E97FF', rgb: [0.45, 0.7, 1] },
    shellSlow: { icon: '💥', name: '足止め', col: '#C99A62', rgb: [0.72, 0.52, 0.28], noLv: true },   // (a shell of 支援砲撃: combat.js C.selfSlow)
  };
  const ORDER = ['burn', 'poison', 'shock', 'shellSlow', 'slow'];
  const ROMAN = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ'];
  const lvOf = (s, k) => Math.max(1, k === 'poison' ? s.poisonStacks || 1 : s[k + 'Lv'] || 1);
  // what the foes have left on someone, as one small number (a mercenary's: its tag, its line on the HUD, the others' screens) - 3 bits each
  const PACK = ['burn', 'poison', 'shock', 'slow'];
  PS.pack = (s) => PACK.reduce((n, k, i) => (s[k] > 0 ? n | Math.min(7, lvOf(s, k)) << i * 3 : n), 0);
  PS.packed = (n, k) => n >> PACK.indexOf(k) * 3 & 7;
  PS.marks = (n) => PACK.filter((k) => PS.packed(n, k)).map((k) => ({ k, icon: PS.DEFS[k].icon, col: PS.DEFS[k].col, rm: ROMAN[PS.packed(n, k)] }));
  const max = {}, prev = {};
  let host = null, vig = null, hpFill = null, ghost = null, acc = 0;
  PS.els = new Map();
  const tmpC = new THREE.Color(), baseKey = new THREE.Color();
  let baseSaved = false;

  function ensureDom() {
    if (host) return;
    const hp = G.ui.el && G.ui.el.hpFill;
    hpFill = hp;
    host = document.createElement('div'); host.id = 'pstatus';
    const anchor = document.getElementById('hp-wrap');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(host, anchor); else G.ui.el.hud.appendChild(host);
    vig = document.createElement('div'); vig.id = 'st-vig'; document.body.appendChild(vig);
    // projected HP from heal-over-time items (bandage, regen...) drawn behind the HP fill
    ghost = document.createElement('div'); ghost.id = 'hp-ghost';
    if (hp && hp.parentNode) hp.parentNode.insertBefore(ghost, hp);
  }
  // emissive glow on every viewmodel material (weapon, melee weapon, hands); originals are restored afterwards
  let vmMats = [], vmScan = 0, lastTint = null;
  const glowC = new THREE.Color();
  function tintViewmodel(top, t, dt, look) {
    const W = G.weapons; if (!W.vmRoot) return;
    vmScan -= dt;
    if (vmScan <= 0 || (top && !vmMats.length)) {
      vmScan = 0.5;
      const set = new Set();
      W.vmRoot.traverse((o) => { if (o.isMesh && o.material && o.material.emissive) set.add(o.material); });
      for (const m of set) if (!m.userData.baseE) m.userData.baseE = m.emissive.clone();
      // restore anything that left the viewmodel (weapon switched) before forgetting it
      for (const m of vmMats) if (!set.has(m) && m.userData.baseE) m.emissive.copy(m.userData.baseE);
      vmMats = [...set];
    }
    if (!top && !lastTint) return;
    if (top) {
      const d = look || PS.DEFS[top];
      let k = (look ? look.glow : 0.16) + Math.sin(t * (look ? (look.inv ? 11 : 3) : 5)) * (look && look.inv ? 0.2 : 0.07) + (look ? guardT * 0.4 : 0);
      if (top === 'burn') k = 0.14 + Math.random() * 0.14;
      if (top === 'shock') k = Math.random() < 0.3 ? 0.45 : 0.08;
      // (the arms and the gun take only a little of it, its colour taken down: a warmth or a chill on them, not a lit model)
      glowC.setRGB(d.rgb[0], d.rgb[1], d.rgb[2]); if (G.fx.tone) G.fx.tone(glowC.getHex(), glowC); glowC.multiplyScalar(k * 0.09);
      // (and in place of a colour over the gun: a few faint motes of that light rising off the hand that holds it)
      { const P = G.player; if (P && P.handPos && Math.random() < dt * 9) { const h = P.handPos(), c = glowC.clone().multiplyScalar(7); G.fx.add.spawn(h.x + U.rand(-0.15, 0.15), h.y + U.rand(-0.12, 0.05), h.z + U.rand(-0.15, 0.15), U.rand(-0.05, 0.05), U.rand(0.15, 0.35), U.rand(-0.05, 0.05), U.rand(0.5, 0.9), 0.012, 0.004, Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b), 0.8, -0.05, 0.6); } }
      for (const m of vmMats) m.emissive.copy(m.userData.baseE).add(glowC);
      lastTint = top;
    } else {
      for (const m of vmMats) if (m.userData.baseE) m.emissive.copy(m.userData.baseE);
      lastTint = null;
    }
  }
  // self-buff ultimates change your look the same way statuses do (a status wins if both are active)
  PS.LOOKS = {
    // real invulnerability (not dash i-frames): the grandest look of all, in icy cyan / blue
    invuln: { rgb: [0.45, 0.9, 1], col: '120,220,255', glow: 0.55, shield: true, inv: true, mote: [0.75, 0.97, 1], hex: 0x6fd8ff, hex2: 0xe0faff },
    ult_bastion: { rgb: [1, 0.78, 0.3], col: '255,200,90', glow: 0.3, shield: true, mote: [1, 0.85, 0.4], hex: 0xffd070, hex2: 0xffe9a0 },
    // buff ultimates: a coloured aura, a sweeping screen edge and their own particles (grander than skills)
    ult_berserk: { ult: true, rgb: [1, 0.15, 0.08], col: '255,40,20', glow: 0.32, mote: [1, 0.25, 0.1], fx: 'rage' },
    ult_titan: { ult: true, rgb: [0.95, 0.6, 0.3], col: '230,150,80', glow: 0.28, mote: [0.9, 0.6, 0.3], fx: 'stone' },
    ult_shadow: { ult: true, rgb: [0.55, 0.3, 1], col: '140,80,255', glow: 0.3, mote: [0.5, 0.3, 1], fx: 'shade' },
    ult_phoenix: { ult: true, rgb: [1, 0.5, 0.15], col: '255,120,30', glow: 0.36, mote: [1, 0.55, 0.15], fx: 'flame' },
    ult_armory: { ult: true, rgb: [1, 0.7, 0.2], col: '255,170,40', glow: 0.28, mote: [1, 0.75, 0.3], fx: 'spark' },
    ult_overcharge: { ult: true, rgb: [0.4, 0.85, 1], col: '100,210,255', glow: 0.32, mote: [0.5, 0.9, 1], fx: 'arc' },
    ult_timestop: { ult: true, rgb: [0.55, 0.75, 1], col: '140,190,255', glow: 0.3, mote: [0.8, 0.9, 1], fx: 'clock' },
    ult_inferno: { ult: true, rgb: [1, 0.35, 0.05], col: '255,90,20', glow: 0.34, mote: [1, 0.45, 0.1], fx: 'flame' },
    ult_bloodstorm: { ult: true, rgb: [0.85, 0.05, 0.12], col: '210,20,40', glow: 0.3, mote: [0.9, 0.1, 0.15], fx: 'blood' },
    ult_bladestorm: { ult: true, rgb: [0.85, 0.9, 1], col: '210,225,255', glow: 0.28, mote: [0.9, 0.95, 1], fx: 'spark' },
    ult_robot: { ult: true, rgb: [1, 0.72, 0.28], col: '236,176,70', glow: 0, mote: [1, 0.72, 0.3], body: 0 },
    ult_miracle: { ult: true, rgb: [1, 0.82, 0.5], col: '255,214,140', glow: 0.26, mote: [1, 0.8, 0.46], fx: 'grace' },
    // buff skills: the same idea, toned down
    berserk: { rgb: [1, 0.25, 0.15], col: '255,70,40', glow: 0.18, mote: [1, 0.3, 0.15] },
    overdrive: { rgb: [1, 0.75, 0.25], col: '255,190,70', glow: 0.16, mote: [1, 0.8, 0.35] },
    sk_rapid: { rgb: [0.5, 0.75, 1], col: '130,185,240', glow: 0.1, mote: [0.6, 0.8, 1], body: 0.06 },
    // 神官's rites: old gold on what is held
    pr_bless: { rgb: [1, 0.74, 0.32], col: '236,186,96', glow: 0.18, mote: [1, 0.66, 0.24] },
    haste: { rgb: [0.4, 1, 0.75], col: '110,255,190', glow: 0.16, mote: [0.5, 1, 0.8] },
    thornarmor: { rgb: [0.55, 0.85, 0.3], col: '140,215,80', glow: 0.16, mote: [0.6, 0.85, 0.35] },
    ricostorm: { rgb: [1, 0.95, 0.4], col: '255,240,110', glow: 0.15, mote: [1, 0.95, 0.5] },
    warcry: { rgb: [1, 0.6, 0.25], col: '255,160,70', glow: 0.16, mote: [1, 0.65, 0.3] },
    healaura: { rgb: [0.4, 1, 0.5], col: '110,255,140', glow: 0.15, mote: [0.5, 1, 0.6] },
    cloak: { rgb: [0.65, 0.55, 0.9], col: '170,150,230', glow: 0.14, mote: [0.7, 0.6, 0.95] },
    chrono_fx: { rgb: [0.55, 0.75, 1], col: '140,190,255', glow: 0.15, mote: [0.7, 0.85, 1] },
    blades: { rgb: [0.85, 0.9, 1], col: '210,225,255', glow: 0.15, mote: [0.9, 0.95, 1] },
    flight_sky: { rgb: [0.8, 0.95, 1], col: '200,240,255', glow: 0.14, mote: [0.85, 0.95, 1] },
    // 居合斬り (the run, a moment: cold steel) / its 残心 / 盾突進 (the charge and its guard: iron and old gold)
    sk_rushcut: { rgb: [0.8, 0.84, 0.9], col: '205,215,228', glow: 0.1, mote: [0.85, 0.88, 0.92], body: 0.07 },
    rush_zan: { rgb: [0.72, 0.76, 0.82], col: '185,195,210', glow: 0.1, mote: [0.8, 0.82, 0.86], body: 0.05 },
    sk_shieldrush: { rgb: [0.85, 0.68, 0.42], col: '215,175,110', glow: 0.12, mote: [0.82, 0.66, 0.42], body: 0.08 },
    // 突破 (the charge, under a second: earth and dust) / 標的指定 (the marks' time: old brass, quiet - the marks themselves are the show)
    ult_breach: { ult: true, rgb: [0.82, 0.62, 0.4], col: '210,160,105', glow: 0.22, mote: [0.34, 0.29, 0.22], fx: 'stone' },
    ult_bombrun: { ult: true, rgb: [1, 0.6, 0.25], col: '255,150,60', glow: 0.12, mote: [1, 0.62, 0.25], body: 0.05 },
    ult_mark: { rgb: [0.85, 0.76, 0.52], col: '216,192,132', glow: 0.08, mote: [0.36, 0.32, 0.23] },
  };
  // the active look: invulnerability, then any buff temp (ultimates first), then the follow-auras / blades
  function pickLook(P, invOn) {
    if (invOn) return ['invuln', null];
    for (const id in PS.LOOKS) if (id !== 'invuln' && P.temps.has(id)) return [id, P.temps.get(id)];
    const A = G.abilities;
    const au = A && A.auras && A.auras.find((a) => a.follow && (a.kind === 'fire' || a.kind === 'drain') && a.t > 0);
    if (au) return [au.kind === 'drain' ? 'ult_bloodstorm' : 'ult_inferno', au];
    if (P.bladesT > 0) return [P.bladesUlt ? 'ult_bladestorm' : 'blades', { t: P.bladesT }];
    return [null, null];
  }
  // (the light a buff gives off, as one number: a team-mate's on the others' screens, coop/body.js. 0: none)
  PS.glowHex = function (P) {
    for (const id in PS.LOOKS) if (P.temps.has(id)) { const c = PS.LOOKS[id].rgb; return Math.round(c[0] * 255) << 16 | Math.round(c[1] * 255) << 8 | Math.round(c[2] * 255); }
    return 0;
  };
  // ultimate-only particles around the body / weapon hand
  function ultFx(look, P, dt, t) {
    const AV = G.avatar, tp = AV && AV.tpK > 0.4;
    const body = () => P.pos.clone().add(V(U.rand(-0.5, 0.5), U.rand(0.1, 1.9), U.rand(-0.5, 0.5)));
    const hand = () => (tp ? body() : (P.handPos ? P.handPos() : P.chestPos()).add(V(U.rand(-0.12, 0.12), U.rand(-0.1, 0.06), U.rand(-0.12, 0.12))));
    const n = Math.random() < dt * 30 ? 1 : 0; if (!n) return;
    const q = Math.random() < 0.5 ? hand() : body();
    switch (look.fx) {
      case 'rage': case 'flame': G.fx.flameLick(q.x, q.y, q.z, tp ? 1.1 : 0.45, look.fx === 'rage' ? 0xff3010 : 0xff8a28); break;
      case 'stone': G.fx.dust(P.pos.clone().add(V(U.rand(-0.8, 0.8), 0.05, U.rand(-0.8, 0.8))), V(0, 1, 0), 0x8a7050, 2); break;
      case 'shade': G.fx.norm.spawn(q.x, q.y, q.z, U.rand(-0.2, 0.2), U.rand(0.2, 0.6), U.rand(-0.2, 0.2), 1.2, tp ? 0.2 : 0.06, tp ? 0.6 : 0.2, 0.25, 0.12, 0.45, 0.6, -0.1, 0.5); break;
      case 'spark': G.fx.sparks(q, null, 2, look.fx === 'spark' && look.col === '210,225,255' ? 0xe0ecff : 0xffc050, 2.5); break;
      case 'arc': if (Math.random() < 0.4) { const b = hand(); G.fx.lightning(b, b.clone().add(V(U.rand(-0.3, 0.3), U.rand(-0.2, 0.3), U.rand(-0.3, 0.3))), 0x9fdcff); } break;
      case 'grace': G.fx.add.spawn(P.pos.x + U.rand(-0.9, 0.9), P.pos.y + U.rand(0, 0.4), P.pos.z + U.rand(-0.9, 0.9), 0, U.rand(0.6, 1.3), 0, 1.2, tp ? 0.05 : 0.026, 0.01, 1, 0.74, 0.4, 0.9, 0, 0.3); break;
      case 'clock': if (Math.random() < 0.15) G.fx.ring(P.pos.clone().setY(P.pos.y + 0.05), 1.6, 0x9fc4ff, 0.5); break;
      case 'blood': G.fx.norm.spawn(q.x, q.y, q.z, U.rand(-0.6, 0.6), U.rand(-0.2, 0.6), U.rand(-0.6, 0.6), 0.8, tp ? 0.06 : 0.025, 0.02, 0.7, 0.03, 0.06, 0.9, 1.5, 0.5); break;
    }
  }
  let bvig = null, bubble = null, shards = null, guardT = 0;
  function ensureBubble() {
    if (bubble) return;
    bubble = new THREE.Group();
    const add = (geo, o) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial(Object.assign({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }, o)));
    const m1 = add(new THREE.SphereGeometry(1.15, 24, 16), { opacity: 0.12, side: THREE.DoubleSide });
    const m2 = add(new THREE.IcosahedronGeometry(1.2, 1), { wireframe: true, opacity: 0.35 });
    const m3 = add(new THREE.IcosahedronGeometry(1.32, 2), { wireframe: true, opacity: 0.3 });
    const halo = add(new THREE.TorusGeometry(1.45, 0.05, 8, 64), { opacity: 0.8 }); halo.rotation.x = Math.PI / 2;
    bubble.add(m1, m2, m3, halo); bubble.userData = { m1, m2, m3, halo };
    shards = new THREE.Group();
    const sm = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    for (let i = 0; i < 8; i++) { const h = new THREE.Mesh(i < 4 ? new THREE.CircleGeometry(0.2, 6) : new THREE.OctahedronGeometry(0.16, 0), sm); h.userData.a = (i % 4) / 4 * Math.PI * 2 + (i >= 4 ? Math.PI / 4 : 0); h.userData.hi = i >= 4; shards.add(h); }
    shards.userData.mat = sm;
  }
  PS.warm = function () {
    ensureDom(); frostDom();
    if (!bvig) { bvig = document.createElement('div'); bvig.id = 'buff-vig'; bvig.style.opacity = 0; document.body.appendChild(bvig); }
    ensureBubble();
    if (G.scene && bubble.parent !== G.scene) { G.scene.add(bubble); G.scene.add(shards); }
    bubble.visible = true; shards.visible = true;
    if (G.renderer && G.scene && G.camera) { try { if (G.Post) { G.Post.withTarget(() => G.renderer.compile(G.scene, G.camera)); G.Post.drawWarm(G.scene, G.camera); } else G.renderer.compile(G.scene, G.camera); } catch (e) { /* ignore */ } }
    bubble.visible = false; shards.visible = false;
  };
  // a hit softened by the bastion: golden ring + chime + "-N 軽減"
  PS.guardHit = function (raw, taken) {
    guardT = 1;
    const P = G.player;
    G.fx.ring(P.pos.clone().setY(P.pos.y + 1), 1.6, 0xffd070, 0.3);
    G.fx.sparks(P.chestPos(), null, 10, 0xffe090, 4);
    if (G.sfx.shieldHit) G.sfx.shieldHit();
    let el = document.getElementById('guard-pop');
    if (!el) { el = document.createElement('div'); el.id = 'guard-pop'; document.body.appendChild(el); }
    el.textContent = `🛡 ${Math.max(1, Math.round(raw - taken))} 軽減`;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  };
  function updateLook(id, look, dt, t, P, tmp, seen) {
    if (!bvig) { bvig = document.createElement('div'); bvig.id = 'buff-vig'; document.body.appendChild(bvig); }
    guardT = Math.max(0, guardT - dt * 2.5);
    if (hpFill) hpFill.classList.toggle('hp-guard', !!(look && look.shield));
    // a buff ultimate running out: blink, accelerating ticks, a warning, and a closing chime when it ends
    if (endId && endId !== id) { if (G.sfx.invulnOff) G.sfx.invulnOff(); endId = null; }
    if (!look) { bvig.style.opacity = 0; if (bubble) { bubble.visible = false; shards.visible = false; } return; }
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);
    bvig.dataset.look = id;
    bvig.style.setProperty('--lc', look.col);
    bvig.style.opacity = Math.min(1, (look.ult || look.shield ? 0.6 : 0.38) + pulse * (look.ult ? 0.25 : 0.12) + guardT * 0.5).toFixed(2);
    if (look.inv) tmp = null;
    if (look.ult && !look.shield && !seen) ultFx(look, P, dt, t);
    if (tmp && tmp.t < 2) {
      const k = 1 - tmp.t / 2;
      bvig.style.opacity = (0.3 + Math.abs(Math.sin(t * (10 + k * 22))) * 0.7).toFixed(2);
      if (endId !== id) { endId = id; endTick = 0; }
      endTick -= dt; if (endTick <= 0) { endTick = 0.32 - k * 0.2; if (G.sfx.invulnTick) G.sfx.invulnTick(k); }
      guardT = Math.max(guardT, Math.abs(Math.sin(t * (10 + k * 22))) * 0.35);
    } else if (endId === id && (!tmp || tmp.t >= 2)) endId = null;
    bvig.classList.toggle('shield', !!look.shield);
    bvig.classList.toggle('inv', !!look.inv);
    bvig.classList.toggle('ult', !!look.ult && !look.shield);
    bvig.classList.toggle('skill', !look.ult && !look.shield && !look.inv);
    if (look.inv) { const left = G.player.invulnT || 0; bvig.style.opacity = (left < 1 ? 0.35 + Math.abs(Math.sin(t * (14 + (1 - left) * 20))) * 0.65 : 0.85 + pulse * 0.15).toFixed(2); }
    if (!look.shield || seen) { if (bubble) { bubble.visible = false; shards.visible = false; } return; }
    // the barrier around your body (third person) and golden plates orbiting you (visible at the view edges)
    ensureBubble();
    if (bubble.parent !== G.scene) { G.scene.add(bubble); G.scene.add(shards); }
    const U2 = bubble.userData, inv = !!look.inv;
    const tn = (c, m) => (G.fx.tone ? G.fx.tone(c, m.color) : m.color.set(c));
    tn(look.hex, U2.m1.material); tn(look.hex2, U2.m2.material); tn(look.hex, U2.m3.material); tn(look.hex2, U2.halo.material); tn(inv ? 0xc8f4ff : look.hex, shards.userData.mat);
    const tp = G.avatar && G.avatar.tpK > 0.4;
    bubble.visible = tp; shards.visible = true;
    U2.m2.visible = U2.m3.visible = U2.halo.visible = false;   // (no wire lattice or hoop: the ward is a faint shimmer of its light, and the plates)
    bubble.position.set(P.pos.x, P.pos.y + 0.95, P.pos.z); bubble.rotation.y += dt * (inv ? 1.4 : 0.6);
    U2.m3.rotation.y -= dt * 2.2; U2.m3.rotation.x += dt * 0.7;
    U2.halo.position.y = Math.sin(t * 2.4) * 0.7; U2.halo.material.opacity = 0.5 + pulse * 0.4;
    U2.m1.material.opacity = (inv ? 0.16 + pulse * 0.08 : 0.1) + guardT * 0.3; U2.m2.material.opacity = 0.25 + pulse * 0.15 + guardT * 0.5; U2.m3.material.opacity = 0.2 + (1 - pulse) * 0.2;
    // first person: the plates circle below and above the eye line so they frame the view instead of crossing it
    shards.position.set(P.pos.x, P.pos.y + (tp ? 1.0 : 0.55), P.pos.z);
    const r = tp ? 1.35 : 1.25;
    shards.userData.mat.opacity = tp ? 0.5 : 0.3;
    shards.children.forEach((h, i) => {
      h.visible = inv || !h.userData.hi;
      const hi = h.userData.hi, a = h.userData.a + t * (inv ? (hi ? -2.6 : 2.2) : 1.6), rr = r * (hi ? 1.15 : 1);
      h.position.set(Math.cos(a) * rr, (hi ? (tp ? 0.55 : 2.05) : 0) + Math.sin(t * 2 + i) * (tp ? 0.25 : 0.1), Math.sin(a) * rr);
      h.rotation.set(hi ? t * 3 : 0, -a + Math.PI / 2, hi ? t * 2 : 0);
    });
    // invulnerability: a storm of sparkles all around you, and a bright pulse ring now and then
    if (inv && !P.dead) {
      const n = Math.random() < dt * 40 ? 2 : 0;
      for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, d = U.rand(0.6, 1.6); G.fx.add.spawn(P.pos.x + Math.cos(a) * d, P.pos.y + U.rand(0.1, 2.2), P.pos.z + Math.sin(a) * d, 0, U.rand(0.3, 1.2), 0, U.rand(0.5, 0.9), U.rand(0.05, 0.1), 0.01, U.rand(0.6, 1), U.rand(0.9, 1), 1, 1, 0, 0); }
      invRingT -= dt; if (invRingT <= 0) { invRingT = 0.9; G.fx.ring(P.pos.clone().setY(P.pos.y + 0.1), 2.2, 0x8fe4ff, 0.6); }
    }
  }
  // The sparkles of being beyond harm fly right round the eye: a screen comes up and stops the world, and they would hang there before its
  // words until it is closed. Those near you are put out as such a screen comes (ui.js scrMarks)
  PS.hush = function () {
    const P = G.player, A = G.fx && G.fx.add; if (!A || !P || !P.pos || !(P.invulnT > 0)) return;
    for (let i = 0; i < A.n; i++) if (Math.hypot(A.p[i * 3] - P.pos.x, A.p[i * 3 + 2] - P.pos.z) < 2.4 && Math.abs(A.p[i * 3 + 1] - P.pos.y - 1.2) < 2.6) A.life[i] = 0;
    A.update(0);
    if (shards) shards.visible = false;
  };
  let invRingT = 0, invLast = 0, invMax = 0, endId = null, endTick = 0;
  PS.active = function () {
    const s = G.player.st || {};
    return ORDER.filter((k) => s[k] > 0);
  };
  // ---- invisibility: the hands and whatever they hold (first person) and your body (third person) turn see-through,
  // and the screen edges shimmer. The see-through look uses copies of the materials (gun materials are shared with weapons
  // lying around); the original goes back when the effect has faded out. The copies are kept, one for each material (never
  // disposed): their shader programs stay made, and the warm-up makes them once at the start (PS.ghostWarm), so turning
  // invisible never makes a shader on the spot (it held the frame ~0.4 s).
  let ghostK = 0, ghostVig = null;
  const ghosted = new Set();
  const ghostOf = new WeakMap();
  const ghostMat = (m) => { let c = ghostOf.get(m); if (!c) { c = m.clone(); c.transparent = true; c.depthWrite = false; ghostOf.set(m, c); } return c; };
  const ghostable = (arr) => !arr.some((m) => m.transparent || m.blending !== THREE.NormalBlending || m.isShaderMaterial);
  PS.ghostWarm = function (root) { root.traverse((o) => { if (!o.isMesh || !o.material) return; const arr = Array.isArray(o.material) ? o.material : [o.material]; if (ghostable(arr)) o.material = Array.isArray(o.material) ? arr.map(ghostMat) : ghostMat(arr[0]); }); };
  function ghostMesh(o, op) {
    if (!o.isMesh || !o.material || o.userData._noGhost) return;
    let g = o.userData._ghost;
    if (!g) {
      const src = o.material, arr = Array.isArray(src) ? src : [src];
      if (!ghostable(arr)) { o.userData._noGhost = true; return; } // flashes / glows / lenses / the scope picture keep their own look
      const cl = arr.map(ghostMat);
      g = o.userData._ghost = { src, cl, shadow: o.castShadow };
      o.material = Array.isArray(src) ? cl : cl[0];
      o.castShadow = false;
      ghosted.add(o);
    }
    for (const m of g.cl) m.opacity = op;
  }
  function unghostAll() {
    for (const o of ghosted) { const g = o.userData._ghost; if (!g) continue; o.material = g.src; o.castShadow = g.shadow; delete o.userData._ghost; } // (the copies are kept: ghostMat)
    ghosted.clear();
  }
  function updateInvis(dt, t, P) {
    const on = (P.stats.invis || 0) > 0 && !P.dead;
    ghostK = U.clamp(ghostK + (on ? dt * 4 : -dt * 3), 0, 1);
    if (!ghostVig) { ghostVig = document.createElement('div'); ghostVig.id = 'invis-vig'; document.body.appendChild(ghostVig); }
    ghostVig.style.opacity = (ghostK * (0.8 + 0.2 * Math.sin(t * 2.2))).toFixed(2);
    if (ghostK <= 0) { if (ghosted.size) unghostAll(); return; }
    const op = 1 - ghostK * (0.7 + 0.08 * Math.sin(t * 5));
    if (G.weapons.vmScene) G.weapons.vmScene.traverse((o) => ghostMesh(o, op));
    if (G.avatar && G.avatar.root) G.avatar.root.traverse((o) => ghostMesh(o, op));
  }
  // ---- frozen solid (凍結, element.js) ----
  // The view shut in ice. On medium and high quality the frame draws it (post.js, from Post.frost, set here every frame): the shell
  // closes in from the edges in 0.3 s; through it the world is bent, clouded and blue-grey, thick and white at the edges and thin in the
  // middle (the foes stay in sight); the hands and the gun are shut in a block of it. Each press of jump runs a crack out from where it
  // struck (on a phone the jump button; else a place on the ice toward the edges) and clouds it more, and the view jolts a little.
  // Thawed, the shell breaks into pieces that fly off the screen and the view is clear at once. On low quality (no frame passes) a
  // picture of the same is laid over the screen (#frz-vig, painted once at the start) and the cracks are drawn on it. Under it all: 凍結
  // and the key to press, the time left as a thin bar; on a phone the jump button marked; the hands and the gun a cold white.
  const FR = { on: false, t: 0, k: 0, thaw: -1, cloud: 0, taps: [] };
  let frEl = null, frPic = null, frCrk = null, frMsg = null, frBar = null, frKey = null, frJump = null, frCss = false;
  const FW = 1280, FHt = 720;
  // (how far toward the edge a point of the screen is: 0 in the middle, 1 at the edges, more in the corners; as post.js has it)
  const edgeOf = (u, v) => { const ex = Math.abs(u - 0.5) * 2, ey = Math.abs(v - 0.5) * 2; return Math.hypot(ex, ey) * 0.74 * 0.45 + Math.max(ex, ey) * 0.55; };
  function frostCss() {
    if (frCss) return; frCss = true;
    const st = document.createElement('style'); st.id = 'frz-css';
    st.textContent = `#frz-vig { position: absolute; inset: 0; pointer-events: none; opacity: 0; transform-origin: 50% 50%; --r: 0%;
  -webkit-mask-image: radial-gradient(ellipse 72% 72% at 50% 50%, transparent var(--r), #000 calc(var(--r) + 18%)); mask-image: radial-gradient(ellipse 72% 72% at 50% 50%, transparent var(--r), #000 calc(var(--r) + 18%)); }
#frz-vig canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
#frz-vig.on { opacity: 1; transition: opacity .15s ease-out; }
#frz-vig.brk { opacity: 0; transform: scale(1.22); transition: opacity .38s ease-in, transform .38s ease-in; }
#frz-msg { position: absolute; left: 50%; bottom: 25%; transform: translateX(-50%); min-width: 300px; padding: 9px 22px 10px; text-align: center; pointer-events: none;
  background: linear-gradient(180deg, rgba(22,26,30,.82), rgba(14,16,19,.86)); border: 1px solid rgba(196,208,216,.45); border-radius: 4px;
  box-shadow: 0 4px 22px rgba(0,0,0,.55), inset 0 1px 0 rgba(230,236,240,.12); color: #e6eaed; opacity: 0; transition: opacity .15s; }
#frz-msg.on { opacity: 1; }
#frz-msg b { font-family: 'Cinzel', 'Noto Sans JP', serif; font-weight: 900; font-size: 19px; letter-spacing: 3px; color: #eef2f4; text-shadow: 0 1px 3px #000; }
#frz-msg span { font-size: 15px; color: #c9d2d8; margin-left: 8px; }
#frz-msg kbd { display: inline-block; padding: 1px 8px; margin: 0 4px; border: 1px solid rgba(214,222,228,.6); border-bottom-width: 2px; border-radius: 3px; background: rgba(214,222,228,.1); font-family: inherit; font-size: 14px; color: #f1f4f6; }
#frz-msg i { display: block; height: 3px; margin-top: 8px; background: rgba(214,222,228,.16); border-radius: 2px; overflow: hidden; }
#frz-msg i em { display: block; height: 100%; width: 100%; background: linear-gradient(90deg, #aebcc6, #e8edf0); transform-origin: 0 50%; }
#frz-msg.tap b { animation: frzTap .16s ease-out; }
@keyframes frzTap { 0% { transform: translateX(-3px); } 50% { transform: translateX(3px); } 100% { transform: none; } }
.mb.frz { border-color: rgba(232,238,242,.95); background: rgba(196,208,216,.3); box-shadow: 0 0 0 3px rgba(214,222,228,.25), 0 2px 10px rgba(0,0,0,.5); animation: frzBtn .7s ease-in-out infinite alternate; }
@keyframes frzBtn { from { box-shadow: 0 0 0 2px rgba(214,222,228,.2), 0 2px 10px rgba(0,0,0,.5); } to { box-shadow: 0 0 0 7px rgba(214,222,228,.32), 0 2px 10px rgba(0,0,0,.5); } }`;
    document.head.appendChild(st);
  }
  // the picture of the shell, for low quality: the ice's body pale and thick at the edges and thin to the middle, clouded patches, frost
  // grown from points toward the edges (six arms, branches off each at 60 degrees), bubbles. Painted once (a fixed seed: always the same)
  function paintFrost(cv) {
    cv.width = FW; cv.height = FHt;
    const x = cv.getContext('2d'); let sd = 7919;
    const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const at = () => { for (let i = 0; i < 30; i++) { const u = R(), v = R(), e = edgeOf(u, v); if (R() < Math.pow(Math.min(1, e), 2.2)) return [u * FW, v * FHt, e]; } return [R() * FW, 0, 1]; };
    const g = x.createRadialGradient(FW / 2, FHt / 2, FHt * 0.18, FW / 2, FHt / 2, FW * 0.6);
    g.addColorStop(0, 'rgba(120,134,146,0.06)'); g.addColorStop(0.42, 'rgba(140,154,166,0.2)'); g.addColorStop(0.72, 'rgba(176,188,198,0.58)'); g.addColorStop(1, 'rgba(214,221,226,0.9)');
    x.fillStyle = g; x.fillRect(0, 0, FW, FHt);
    for (let i = 0; i < 90; i++) { const [px, py, e] = at(), r = 30 + R() * 110, b = x.createRadialGradient(px, py, 0, px, py, r); b.addColorStop(0, `rgba(226,232,236,${(0.06 + 0.16 * e).toFixed(3)})`); b.addColorStop(1, 'rgba(226,232,236,0)'); x.fillStyle = b; x.fillRect(px - r, py - r, r * 2, r * 2); }
    x.lineCap = 'round';
    const grain = (px, py) => Math.sin(px * 0.004 + 1.3) * 2.2 + Math.cos(py * 0.005 - 0.7) * 2.6 + Math.sin((px + py) * 0.0021) * 1.5;
    for (let i = 0; i < 520; i++) {
      const [px, py, e] = at(), L = (14 + R() * 46) * (0.55 + Math.min(1, e) * 0.6), an = grain(px, py) + (R() - 0.5) * 0.7, dx = Math.cos(an), dy = Math.sin(an);
      x.strokeStyle = `rgba(236,240,243,${(0.14 + 0.36 * Math.min(1, e) * (0.4 + 0.6 * R())).toFixed(3)})`; x.lineWidth = 0.6 + R() * 0.9;
      x.beginPath();
      { const ox = px - dx * L * 0.5, oy = py - dy * L * 0.5;
        x.moveTo(ox, oy); x.lineTo(ox + dx * L, oy + dy * L);
        const sides = R() < 0.6 ? [-1, 1] : [R() < 0.5 ? -1 : 1];
        for (let s = L * 0.08; s < L * 0.92; s += L * (0.07 + R() * 0.06)) { const bl = (L - s) * (0.22 + R() * 0.14); for (const sg of sides) { const b2 = an + sg * 0.96; x.moveTo(ox + dx * s, oy + dy * s); x.lineTo(ox + dx * s + Math.cos(b2) * bl, oy + dy * s + Math.sin(b2) * bl); } } }
      x.stroke();
    }
    for (let i = 0; i < 160; i++) { const [px, py, e] = at(), r = 1.5 + R() * 4.5; x.strokeStyle = `rgba(232,238,242,${(0.15 + 0.3 * R()).toFixed(3)})`; x.lineWidth = 1; x.beginPath(); x.arc(px, py, r, 0, 6.283); x.stroke(); }
  }
  // a crack on the low-quality picture: (u, v) where it struck, its arms run out with a little wander, a ring part-way out, the white
  function crackAt(u, v, s) {
    if (!frCrk) return;
    const x = frCrk.getContext('2d'), px = u * FW, py = v * FHt, L = (0.16 + 0.3 * s) * FHt, R = Math.random;
    const g = x.createRadialGradient(px, py, 0, px, py, L * 0.55); g.addColorStop(0, 'rgba(230,236,240,0.5)'); g.addColorStop(1, 'rgba(230,236,240,0)'); x.fillStyle = g; x.fillRect(px - L, py - L, L * 2, L * 2);
    x.strokeStyle = 'rgba(244,247,249,0.85)'; x.lineCap = 'round';
    for (let k = 0; k < 9; k++) {
      let an = (k + R() * 0.6) / 9 * 6.283, cx = px, cy = py; const len = L * (0.45 + R() * 0.55);
      x.lineWidth = 1.6; x.beginPath(); x.moveTo(cx, cy);
      for (let d = 0; d < len; d += 14) { an += (R() - 0.5) * 0.35; cx += Math.cos(an) * 14; cy += Math.sin(an) * 14; x.lineTo(cx, cy); }
      x.stroke();
    }
    x.lineWidth = 1.1; x.beginPath(); for (let a = 0; a < 6.283; a += 0.25) { if (R() < 0.45) continue; const r = L * (0.38 + R() * 0.06); x.moveTo(px + Math.cos(a) * r, py + Math.sin(a) * r); x.arc(px, py, r, a, a + 0.25); } x.stroke();
  }
  function frostDom() {
    if (frEl) return;
    frostCss();
    frEl = document.createElement('div'); frEl.id = 'frz-vig';
    frPic = document.createElement('canvas'); paintFrost(frPic);
    frCrk = document.createElement('canvas'); frCrk.width = FW; frCrk.height = FHt;
    frEl.appendChild(frPic); frEl.appendChild(frCrk); (document.getElementById('canvas-wrap') || document.body).appendChild(frEl); // (over the world, under the HUD)
    frMsg = document.createElement('div'); frMsg.id = 'frz-msg';
    frMsg.innerHTML = '<b>凍結</b><span><kbd></kbd>連打で解除</span><i><em></em></i>';
    frKey = frMsg.querySelector('kbd'); frBar = frMsg.querySelector('em');
    (G.ui.el && G.ui.el.hud || document.body).appendChild(frMsg);
  }
  PS.frostWarm = function () { frostDom(); };
  // where a press of jump struck the ice: the jump button on a phone, else somewhere on the ice toward the edges
  function tapSpot() {
    const b = document.querySelector('#m-btns .mb[data-id="jump"]');
    if (b && b.offsetParent) { const r = b.getBoundingClientRect(); return [(r.left + r.width / 2) / innerWidth, (r.top + r.height / 2) / innerHeight]; }
    const a = Math.random() * 6.283, d = 0.55 + Math.random() * 0.35;
    return [0.5 + Math.cos(a) * d * 0.5, 0.5 + Math.sin(a) * d * 0.5];
  }
  // a press of jump while frozen (element.js EL.onFrostTap): a crack from where it struck, the ice clouding, the view jolted
  PS.frostTap = function () {
    const [u, v] = tapSpot(), s = 0.6 + Math.random() * 0.4;
    FR.taps.unshift({ x: u, y: 1 - v, age: 0, s }); if (FR.taps.length > 6) FR.taps.length = 6;   // (post.js: y up)
    FR.cloud = Math.min(1, FR.cloud + 0.14);
    if (!(G.Post && G.Post.active)) crackAt(u, v, s);
    const P = G.player; if (P && P.addShake) P.addShake(0.16);
    if (frMsg) { frMsg.classList.remove('tap'); void frMsg.offsetWidth; frMsg.classList.add('tap'); }
  };
  function updateFrost(dt, P) {
    const fz = P.elFrozen > 0 && !P.dead, post = !!(G.Post && G.Post.active);
    if (fz && !FR.on) { frostDom(); FR.on = true; FR.t = 0; FR.thaw = -1; FR.cloud = 0; FR.taps = []; if (frCrk) frCrk.getContext('2d').clearRect(0, 0, FW, FHt); frEl.classList.remove('brk'); }
    if (!fz && FR.on) { FR.on = false; FR.thaw = 0; FR.k = 1; }
    if (FR.on) { FR.t += dt; const k = Math.min(1, FR.t / 0.3); FR.k = 1 - Math.pow(1 - k, 2); }
    else if (FR.thaw >= 0) { FR.thaw += dt; if (FR.thaw > 0.5) { FR.thaw = -1; FR.k = 0; FR.taps = []; } }
    for (const t of FR.taps) t.age += dt;
    const show = FR.on || FR.thaw >= 0;
    if (G.Post) G.Post.frost = show ? FR : null;
    // low quality: the picture over the screen, closing in from the edges (a shrinking clear oval), breaking off scaled out and faded
    if (frEl) {
      const low = show && !post;
      if (low && FR.on) { frEl.classList.add('on'); frEl.classList.remove('brk'); frEl.style.setProperty('--r', (Math.max(0, 1 - FR.k) * 100).toFixed(1) + '%'); }
      else if (low && FR.thaw >= 0) { frEl.style.setProperty('--r', '0%'); frEl.classList.add('brk'); frEl.classList.remove('on'); }
      else if (!low) { frEl.classList.remove('on'); if (!show) frEl.classList.remove('brk'); }
    }
    // the word, the key, the time left
    if (frMsg) {
      frMsg.classList.toggle('on', FR.on);
      if (FR.on) {
        const kn = G.K ? G.K('jump') : 'Space'; if (frKey.textContent !== kn) frKey.textContent = kn;
        frBar.style.transform = `scaleX(${Math.max(0, Math.min(1, P.elFrozen / (P.frzT0 || 1))).toFixed(3)})`;
      }
    }
    if (!frJump || !frJump.isConnected) frJump = document.querySelector('#m-btns .mb[data-id="jump"]');
    if (frJump) frJump.classList.toggle('frz', FR.on);
  }
  PS.frostState = () => FR;
  if (G.Elem) G.Elem.onFrostTap = () => PS.frostTap();
  // (the hands and the gun while frozen: a cold white on them, frost motes off the hand)
  const FROZEN = { rgb: [0.78, 0.85, 0.9], col: '200,214,224', glow: 0.32, mote: [0.85, 0.9, 0.94], body: 0.06 };
  // (watching another: the HUD's part of it - the rings, the bar, the edges of the screen - is drawn for the one watched, PS.seen, called while
  // G.player stands for them: js/coop/watch.js. PS.away: your own leaves the HUD alone meanwhile. What is of the body - the hands, the motes,
  // the ice - stays yours, and so do its sounds)
  PS.away = false;
  PS.update = function (dt) { run(dt, false); };
  PS.seen = function (dt) { run(dt, true); };
  // nothing of what the HUD shows kept, for another to be drawn in it from the beginning
  PS.hudReset = function () {
    if (!host) return;
    for (const k of ORDER) { max[k] = 0; prev[k] = 0; if (hpFill) hpFill.classList.remove('hp-' + k); }
    if (hpFill) { hpFill._top = null; hpFill.classList.remove('hp-guard'); }
    PS.els.clear(); host.textContent = ''; acc = 0; invLast = 0; invMax = 0; endId = null; guardT = 0;
    if (ghost) { ghost._w = '0.0%'; ghost.style.width = '0%'; ghost._o = 0; ghost.style.opacity = 0; }
    for (const el of [vig, bvig, ghostVig]) if (el) el.style.opacity = 0;
    if (vig) vig.dataset.st = '';
  };
  function run(dt, seen) {
    const P = G.player; if (!P || !P.st) return;
    ensureDom();
    if (!seen) updateFrost(dt, P);
    const s = P.st, act = [], hud = seen || !PS.away;
    for (const k of ORDER) {
      const v = s[k] > 0 ? s[k] : 0;
      // a status that was (re)applied grows -> remember its full length for the ring gauge
      if (hud) { if (v > (prev[k] || 0) + 1e-3) max[k] = Math.max(v, 0.1); prev[k] = v; }
      if (v > 0) act.push(k);
    }
    const t = G.game.time;
    const top = act[0];
    // ---- heal over time (timed items only; permanent regen buffs are not shown) ----
    let pending = 0, healing = false;
    for (const [id, tm] of P.temps) if (id.startsWith('regen_') && tm.t > 0 && tm.mods && tm.mods.hpRegen) { healing = true; pending += tm.t * tm.mods.hpRegen * Math.max(0, 1 + (P.stats.healMul || 0)); }
    // a healing item in the hands that has not taken effect yet (its motion still running: abilities.js useItemId, itemanim.js): the heal it
    // will give, the instant ones and the over-time ones alike. Put down before it takes effect (given back, player.js stopActions), or once it
    // has taken effect (then the HP itself, or the heal-over-time above, carries on), it no longer counts
    { const A = G.abilities, IA = G.ItemAnim, id = A && A.usingId, it = id && G.ITEM_BY_ID[id], lf = it && it.data && it.data.heal > 0 && IA && IA.busy() ? IA.left(id) : null;
      if (lf && lf[0] > 0) pending += it.data.heal * Math.max(0, 1 + (P.stats.healMul || 0));
      // (the flask and the kit: what one gives, js/flask.js - its 回復量 already in it)
      const fl = G.Flask && (id === G.Flask.ID || (G.Medkit && id === G.Medkit.ID)) && IA && IA.busy() ? IA.left(id) : null;
      if (fl && fl[0] > 0) pending += G.Flask.amount(P);
      // (a slow draught: its whole share; the one it would take the place of no longer counts)
      if (G.Brew && G.Brew.is(id) && IA && IA.busy() && IA.left(id) && IA.left(id)[0] > 0) { const bt = G.Brew.cur(P); pending += G.Brew.amount(id, P) - (bt && bt.mods ? bt.t * bt.mods.hpRegen * Math.max(0, 1 + (P.stats.healMul || 0)) : 0); } }
    const mx = P.stats.maxHp;
    if (ghost && hud) {
      // heal-over-time (bandage, regen potion) and a healing item being used: a guide segment shows where the HP bar will end up
      const hpNow = Math.max(0, P.hp);
      const tgt = pending > 0 && !P.dead ? Math.min(mx, hpNow + pending) : 0;
      const gw = (tgt > 0 ? U.clamp(tgt / mx, 0, 1) * 100 : 0).toFixed(1) + '%', go = tgt > hpNow + 0.5 ? 1 : 0;
      PS.healTo = go ? tgt : 0; // (the PC's HUD writes it as a figure too: nuihud.js)
      if (ghost._w !== gw) { ghost._w = gw; ghost.style.width = gw; }
      if (ghost._o !== go) { ghost._o = go; ghost.style.opacity = go; }
    }
    // ---- HUD icons with ring gauges (throttled) ----
    if (hud) acc -= dt;
    if (hud && acc <= 0) {
      acc = 0.06;
      // persistent elements (rebuilding them every tick restarted their animations = flicker)
      const want = [];
      // (heal-over-time is shown on the HP bar only: no ring)
      for (const k of act) { const d = PS.DEFS[k], lv = lvOf(s, k), rm = ROMAN[lv] || String(lv); want.push({ key: k, cls: 'bad st-' + k, col: d.col, icon: d.icon, name: d.name + (d.noLv ? '' : rm), frac: U.clamp(s[k] / (max[k] || 1), 0, 1), badge: d.noLv ? '' : rm, t: s[k] }); }
      // the element on you and what a reaction left on you (element.js)
      { const EL = G.Elem, au = EL && EL.playerAura();
        if (au) { const left = Math.max(0, P.au.t - G.game.time), D = EL.BY[au]; want.push({ key: 'el', cls: 'bad st-el', icon: D.icon, name: D.name + '属性', col: D.col, frac: Math.min(1, left / EL.SELF_T), t: left, badge: '' }); }
        if (P.elFrozen > 0) want.push({ key: 'elfz', cls: 'bad st-el st-elfz', icon: '🧊', name: '凍結', col: '#c8d4dc', frac: Math.min(1, P.elFrozen / (P.frzT0 || 1)), t: P.elFrozen, badge: '' });
        if (P.elLeak > 0) want.push({ key: 'ellk', cls: 'bad st-el st-ellk', icon: '🔌', name: '漏電', col: '#7aa8ff', frac: Math.min(1, P.elLeak / 3), t: P.elLeak, badge: '' });
        if (P.elBrittle > 0) want.push({ key: 'elbr', cls: 'bad st-el st-elbr', icon: '💔', name: '脆化', col: '#d0b8ff', frac: Math.min(1, P.elBrittle / 5), t: P.elBrittle, badge: '' }); }
      // a slow draught healing (js/flask.js G.Brew): its time left
      { const bt = G.Brew && G.Brew.cur(P); if (bt && !P.dead) want.push({ key: 'brew', cls: 'st-brew', icon: bt.icon, name: bt.label || '', col: '#8ac46a', frac: Math.min(1, bt.t / (bt.max || bt.t)), t: bt.t, badge: '' }); }
      const keep = new Set(want.map((w) => w.key));
      for (const [key, el] of PS.els) if (!keep.has(key)) { el.classList.add('out'); PS.els.delete(key); setTimeout(() => el.remove(), 220); }
      want.forEach((w, i) => {
        let el = PS.els.get(w.key);
        if (!el) {
          el = document.createElement('div'); el.className = 'pst in ' + w.cls; el.title = w.name;
          el.innerHTML = '<div class="pst-ring"><span class="pst-ic"></span><b class="pst-b"></b></div><i class="pst-t"></i><em class="pst-n"></em>';
          el.style.setProperty('--c', w.col); { const ic = el.querySelector('.pst-ic'); if (G.ui.putIc) G.ui.putIc(ic, w.icon); else ic.textContent = w.icon; } el.querySelector('.pst-n').textContent = w.name;
          host.appendChild(el); PS.els.set(w.key, el);
          setTimeout(() => el.classList.remove('in'), 400);
        }
        // re-applied (timer jumped up): a short shake, not a re-pop
        if (w.t > (el._t || 0) + 0.3 && el._t !== undefined) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
        el._t = w.t;
        el.style.setProperty('--p', (w.frac * 100).toFixed(1) + '%');
        const b = el.querySelector('.pst-b'); if (b.textContent !== w.badge) { b.textContent = w.badge; b.style.display = w.badge ? '' : 'none'; }
        const nm = el.querySelector('.pst-n'); if (nm && nm.textContent !== w.name) { nm.textContent = w.name; el.title = w.name; }
        { const te = el.querySelector('.pst-t'), v = G.ui.cdText ? G.ui.cdText(w.t) : w.t.toFixed(1) + 's'; if (te.textContent !== v) te.textContent = v; }
        el.classList.toggle('low', w.frac < 0.25);
        if (host.children[i] !== el) host.insertBefore(el, host.children[i] || null);
      });
      // HP bar tint
      // only ailments that eat HP (burn / poison) tint the HP bar; slow and shock don't
      if (hpFill) { const hpTop = s.burn > 0 ? 'burn' : s.poison > 0 ? 'poison' : null; if (hpFill._top !== hpTop) { hpFill._top = hpTop; for (const k of ORDER) hpFill.classList.toggle('hp-' + k, k === hpTop); } }
    }
    // ---- screen: strong coloured edges + a light full-screen wash, each status with its own motion ----
    if (!hud) { /* the edges of the screen are the watched one's */ }
    else if (top) {
      const d = PS.DEFS[top];
      const [r, g, b] = d.rgb.map((v) => Math.round(v * 255));
      let a = 0.6, spread = 55, wash = 0.035;
      if (top === 'burn') { a = 0.55 + Math.random() * 0.25; spread = 60 + Math.random() * 25; wash = 0.03 + Math.random() * 0.03; }
      if (top === 'poison') { const st = Math.min(5, s.poisonStacks || 1); a = 0.5 + Math.sin(t * 3) * 0.12 + st * 0.04; spread = 45 + Math.sin(t * 2) * 12 + st * 6; wash = 0.025 + st * 0.008; }
      if (top === 'shock') { const fl = Math.random() < 0.35; a = fl ? 0.85 : 0.35; spread = fl ? 90 : 40; wash = fl ? 0.1 : 0.02; }
      if (top === 'slow') { a = 0.6; spread = 70; wash = 0.03; }
      if (top === 'shellSlow') { const f = Math.min(1, s.shellSlow / 0.35); a = 0.5 + 0.35 * f; spread = 70 + 40 * f; wash = 0.05 + 0.07 * f; }   // (dust thrown over the view: thick at first, thinning as it wears off)
      vig.style.boxShadow = `inset 0 0 ${200 + spread}px ${spread}px rgba(${r},${g},${b},${a.toFixed(2)})`;
      vig.style.background = `radial-gradient(ellipse at center, rgba(${r},${g},${b},0) 55%, rgba(${r},${g},${b},${(wash * 4).toFixed(3)}) 100%), rgba(${r},${g},${b},${wash.toFixed(3)})`;
      vig.style.opacity = 1;
      if (vig.dataset.st !== top) vig.dataset.st = top;
    } else { vig.style.opacity = 0; if (vig.dataset.st) vig.dataset.st = ''; } // (the mark written only when it changes: every frame it was an attribute change)
    // ---- active self-buff look (the body tint only when no status is showing) ----
    const iv = P.invulnT || 0;
    if (hud) { if (iv > invLast + 0.05) invMax = iv; invLast = iv; }
    const invOn = hud && iv > 0 && invMax >= 0.6 && iv < 1e6;
    const [lookId, lookTmp] = hud ? pickLook(P, invOn) : [null, null];
    const look = lookId ? PS.LOOKS[lookId] : null;
    if (hud) updateLook(lookId, look, dt, t, P, lookTmp, seen);
    if (seen) {
      if (healing && P.hp < mx && !top) { vig.style.boxShadow = `inset 0 0 120px 20px rgba(90,255,140,${(0.12 + Math.sin(t * 4) * 0.05).toFixed(2)})`; vig.style.opacity = 1; }
      if (ghostVig && (P.stats.invis || 0) > 0) ghostVig.style.opacity = (0.8 + 0.2 * Math.sin(t * 2.2)).toFixed(2);
      return;
    }
    updateInvis(dt, t, P);
    const frozen = P.elFrozen > 0 && !P.dead;
    const vis = frozen ? FROZEN : invOn ? look : top ? PS.DEFS[top] : look;
    // ---- recolour the held weapon (gun or melee) and the hands ----
    const key = G.weapons.vmKey;
    if (key) {
      if (!baseSaved) { baseKey.copy(key.color); baseSaved = true; }
      if (vis) { tmpC.setRGB(...vis.rgb); key.color.copy(baseKey).lerp(tmpC, invOn ? 0.7 + Math.sin(t * 12) * 0.15 : 0.55 + Math.sin(t * 6) * 0.1); }
      else key.color.lerp(baseKey, Math.min(1, dt * 6));
    }
    if (frozen) tintViewmodel('frozen', t, dt, FROZEN); else tintViewmodel(invOn ? lookId : top || lookId, t, dt, invOn || !top ? look : null);
    const AV = G.avatar;
    // (body: how much of it the figure itself takes - a look that is steel or iron, not a light, keeps it to a faint sheen. The rest take
    // a tenth: a warmth or a chill over the figure, its shape and its gear still seen - whole, it was one flat pale shape behind a guard)
    if (AV && AV.root && AV.ice) AV.ice(AV.root, frozen); // (your own body in third person: shut in ice as a team-mate's is)
    if (AV && AV.mats) for (const m of AV.mats) { if (!m.emissive) continue; if (vis) { const k = (invOn ? 0.6 + Math.sin(t * 10) * 0.2 : top ? 0.35 : 0.45 + guardT * 0.4) * (vis.body != null ? vis.body : 0.09); m.emissive.setRGB(vis.rgb[0] * k, vis.rgb[1] * k, vis.rgb[2] * k); } else m.emissive.setRGB(0, 0, 0); }
    // motes rising from the hands / body while a buff look is active
    if (look && !P.dead && Math.random() < dt * (invOn ? 40 : look.ult || look.shield ? 18 : 9)) {
      const tp2 = AV && AV.tpK > 0.4;
      const h2 = tp2 ? P.pos.clone().add(V(U.rand(-0.5, 0.5), U.rand(0.1, 1.8), U.rand(-0.5, 0.5))) : (P.handPos ? P.handPos() : P.chestPos()).add(V(U.rand(-0.1, 0.1), U.rand(-0.1, 0.05), U.rand(-0.1, 0.1)));
      G.fx.add.spawn(h2.x, h2.y, h2.z, 0, U.rand(0.4, 1.0), 0, 0.9, tp2 ? 0.07 : 0.03, 0.01, look.mote[0], look.mote[1], look.mote[2], 0.9, 0, 0);
    }
    // ---- particles: around the hand (first person) or the whole body (third person) ----
    const tp = AV && AV.tpK > 0.4;
    if (healing && !P.dead && P.hp < mx) {
      // rising green motes + soft green rim at the screen edge while healing
      if (Math.random() < dt * (tp ? 16 : 8)) {
        const b = tp ? P.pos.clone().add(V(U.rand(-0.4, 0.4), U.rand(0.1, 1.5), U.rand(-0.4, 0.4))) : P.pos.clone().add(V(U.rand(-0.6, 0.6), U.rand(0.2, 0.9), U.rand(-0.6, 0.6)));
        G.fx.add.spawn(b.x, b.y, b.z, 0, U.rand(0.5, 1.0), 0, 1.0, tp ? 0.07 : 0.05, 0.01, 0.4, 1, 0.55, 0.9, 0, 0);
      }
      if (!top) { vig.style.boxShadow = `inset 0 0 120px 20px rgba(90,255,140,${(0.12 + Math.sin(t * 4) * 0.05).toFixed(2)})`; vig.style.opacity = 1; }
    }
    if (!act.length || P.dead) return;
    const hp = P.handPos ? P.handPos() : P.chestPos();
    for (const k of act) {
      const rate = (tp ? 18 : 14) * dt;
      if (Math.random() > rate) continue;
      const base = tp ? P.pos.clone().add(V(U.rand(-0.35, 0.35), U.rand(0.2, 1.6), U.rand(-0.35, 0.35))) : hp.clone().add(V(U.rand(-0.08, 0.08), U.rand(-0.1, 0.04), U.rand(-0.08, 0.08)));
      if (k === 'burn') G.fx.flameLick(base.x, base.y, base.z, tp ? 0.7 : 0.35);
      else if (k === 'poison') G.fx.norm.spawn(base.x, base.y, base.z, U.rand(-0.1, 0.1), U.rand(0.3, 0.6), U.rand(-0.1, 0.1), 0.9, tp ? 0.08 : 0.03, tp ? 0.14 : 0.05, 0.4, 0.9, 0.2, 0.75, -0.2, 1);
      else if (k === 'shock') G.fx.sparks(base, null, 1, 0xfff0a0, tp ? 3 : 1.5);
      else if (k === 'slow') G.fx.norm.spawn(base.x, base.y, base.z, 0, -0.1, 0, 1.0, tp ? 0.08 : 0.03, tp ? 0.12 : 0.05, 0.75, 0.88, 1, 0.6, 0, 1);
      else if (k === 'shellSlow') G.fx.norm.spawn(base.x, base.y, base.z, U.rand(-0.15, 0.15), -U.rand(0.2, 0.6), U.rand(-0.15, 0.15), 0.8, tp ? 0.1 : 0.035, tp ? 0.16 : 0.06, 0.55, 0.45, 0.32, 0.7, 0.8, 1);   // (grit and dust falling off you)
    }
  }
  // leaving a run (title, the clear screen): the update stops there, so the screen looks it drives are put out here
  PS.clearFx = function () {
    for (const el of [vig, bvig, ghostVig]) if (el) el.style.opacity = 0;
    if (vig) vig.dataset.st = '';
    if (bubble) { bubble.visible = false; shards.visible = false; }
    const gp = document.getElementById('guard-pop'); if (gp) gp.classList.remove('on');
    guardT = 0; endId = null; ghostK = 0;
    FR.on = false; FR.thaw = -1; FR.k = 0; FR.taps = []; if (G.Post) G.Post.frost = null;
    if (frEl) frEl.classList.remove('on', 'brk'); if (frMsg) frMsg.classList.remove('on'); if (frJump) frJump.classList.remove('frz');
  };
})();
