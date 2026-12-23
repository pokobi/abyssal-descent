'use strict';
// The arms while a skill is held or aimed (skillcast.js): taken up, gathered, held until it is let go or put away. The motion of the cast
// itself (castanim_skills.js, castanim_ults.js) starts from wherever the hands are then, so a hold ends in the wind-up of its cast.
//
// CH.hold(o): the keys of one hold. A hold is a row of poses: at each, where the wrist is, how the hand is turned and shaped (as in
// castanim.js), and it is held there breathing, for as long as the key is down.
//   take: how long the hands take to come up (s); a: the pose they come to; b, c: the pose at the second and the third step (left out:
//   the one before); t2, t3: when those steps come (0.5 and 1.0 for a skill, 0.7 and 1.4 for an ultimate; in hand, as the boons have them:
//   stepsNow); from: a key on the way up. d: the pose at the fourth step (もう一息; left out, made of b and c: onward), t4: when it comes
//   shake: how much the hand trembles at each step (m), sway: how far it breathes (m)
//   A pose: { p, q, f, el }. off: the same for the other hand (its own a, b, c), or true for the same as the main one, a hair later
//   body: { a, b, c } the body's lean at each (d, f, r, s as in castanim.js; y and p, which turn the view, are left out: CH.hold)
(function () {
  const CA = G.CastAnim, CH = (G.CastHold = {});
  const END = 90;
  const REST_Q = [-0.4, 0.1, 0.5], GRIP_Q = [0.35, 0.35, -2.3];
  // when the steps of what is in hand come (skillcast.js SC.steps); null for what has none
  const stepsNow = () => { const S = G.SkillCast && G.SkillCast.now(); return S && S.st && !S.T.track ? S.st : null; };
  CH.stepsNow = stepsNow;
  // the fourth step's pose where a hold has none of its own: on the way it went from the second to the third, a centimetre or two. A hand
  // near the middle stays as far from it as it was (the two of them, or what is between, would meet)
  const onward = (b, c) => {
    const cut = (v, m) => Math.max(-m, Math.min(m, v)), on = (k, m, f) => (Array.isArray(c[k]) && Array.isArray(b[k]) ? c[k].map((v, i) => { const e = v - b[k][i]; return Math.abs(e) > 1 ? v : v + cut(f * e, m); }) : c[k]);
    const p = on('p', 0.022, 0.55); if (c.p[0] < 0.12) p[0] = c.p[0];
    return Object.assign({}, c, { p, q: on('q', 0.09, 0.45), el: on('el', 0.03, 0.4) });
  };
  CH.keys = function (o, late, melee) {
    const take = (o.take || 0.24) + late, t2 = o.t2 || 0.5, t3 = o.t3 || 1.0, a = o.a, b = Object.assign({}, a, o.b), c = Object.assign({}, b, o.c), sh = o.shake || [0.001, 0.002, 0.0035], sw = o.sway === undefined ? 0.004 : o.sway;
    const ks = [o.start ? Object.assign({ t: 0 }, o.start) : { t: 0, p: 'grip', q: GRIP_Q, f: 'grip' }];
    if (o.from) ks.push(Object.assign({ t: take * 0.45, e: 'o' }, o.from)); else ks.push({ t: take * 0.4, p: [0.16, -0.36, -0.42], q: [0.4, 0.1, -1.4], f: 'relax', e: 'o' });
    const put = (t, k, e, s) => ks.push({ t, p: k.p, q: k.q, f: k.f, el: k.el, e, s });
    put(take, a, 's', sh[0]);
    if (t2 - 0.1 > take) put(t2 - 0.1, a, 's', sh[0]);
    put(t2 + 0.06, b, 'o', sh[1]);
    if (t3 - 0.1 > t2 + 0.06) put(t3 - 0.1, b, 's', sh[1]);
    put(t3 + 0.08, c, 'o', sh[2]);
    // (a fourth step: it is held against what it holds, shaking harder and harder, and goes a little further)
    const t4 = o.t4, last = t4 ? o.d ? Object.assign({}, c, o.d) : onward(b, c) : c, s4 = t4 ? sh[3] || sh[2] * 1.7 : sh[2];
    if (t4) { put((t3 + t4) / 2, Object.assign({}, c, { p: [c.p[0], c.p[1] - sw * 0.6, c.p[2]] }), 's', sh[2] * 1.25); put(t4 - 0.1, c, 's', sh[2] * 1.45); put(t4 + 0.08, last, 'o', s4); }
    // (then it breathes: a little down and up, no two breaths alike)
    for (let t = (t4 || t3) + 0.08, i = 0; t < END; i++) { t += 0.9 + 0.13 * (i % 3); const d = i % 2 ? sw * 0.4 : -sw; put(t, Object.assign({}, last, { p: [last.p[0] + d * 0.4, last.p[1] + d, last.p[2]] }), 's', s4); }
    return ks;
  };
  CH.hold = function (o) {
    const st = stepsNow(); if (st) o = Object.assign({}, o, { t2: st[0], t3: st[1], t4: st[2] });
    const main = CH.keys(o, 0), off = o.off ? CH.keys(o.off === true ? o : Object.assign({}, o, { start: { p: 'rest', q: REST_Q, f: 'rest' }, from: null, d: null }, o.off === true ? null : o.off), 0.02) : null;
    // (the view is what aims while it is in hand: the body may sink, lean in and roll, but never turns it off the aim - with the shield up
    // the lane shown and the run itself went 6 degrees to the side of the sights)
    const lv = (k) => Object.assign({}, k, { y: 0, p: 0 }), B = o.body || {}, a = lv(B.a || { d: 0.012, f: 0.01 }), b = lv(Object.assign({}, a, B.b)), c = lv(Object.assign({}, b, B.c)), t2 = o.t2 || 0.5, t3 = o.t3 || 1.0, t4 = o.t4;
    // (the body at the fourth: as far on again as half the way from the second to the third, and trembling)
    const on = {}; if (t4) for (const k of ['d', 'f', 'r']) on[k] = (c[k] || 0) + 0.5 * ((c[k] || 0) - (b[k] || 0)); const tr = Math.max(0.0009, (c.s || 0) * 1.8), d = lv(Object.assign({}, c, on, { s: tr }, B.d));
    const body = [{ t: 0 }, Object.assign({ t: 0.24 }, a), Object.assign({ t: t2 }, a), Object.assign({ t: t2 + 0.12 }, b), Object.assign({ t: t3 }, b), Object.assign({ t: t3 + 0.14 }, c)]
      .concat(t4 ? [Object.assign({ t: t4 }, c, { s: (tr + (c.s || 0)) / 2 }), Object.assign({ t: t4 + 0.14 }, d), Object.assign({ t: END }, d)] : [Object.assign({ t: END }, c)]);
    return { dur: END, hit: 0, both: !!off, main, off, prop: o.prop, tick: o.tick, jolt: [], snd: [[0, 'cl', 0.9], [t2, 'cl', 0.7], [t3, 'cl', 1]].concat(t4 ? [[t4, 'cl', 1.3]] : []), body };
  };
  // name: the move, o: the hold as above (or a function that makes it, for a prop made at each use)
  CH.move = (name, o) => CA.move(name, (e) => CH.hold(Object.assign({}, typeof o === 'function' ? o(e) : o, e && e.over)));

  // ---- held to gather, with no motion of its own: the hand up before the body at the left, the palm turned up under what gathers
  // there, closing round it step by step
  CH.move('hold_gather', { a: { p: [0.17, -0.2, -0.47], q: [0.5, 0.1, 2.75], f: 'relax' }, b: { p: [0.16, -0.185, -0.45], f: 'clawOpen' }, c: { p: [0.15, -0.17, -0.43], f: 'claw' }, body: { a: { d: 0.01 }, b: { d: 0.016, f: 0.008 }, c: { d: 0.024, f: 0.012, s: 0.001 } } });
  // ---- aimed at a spot on the floor, with none of its own: the arm put out ahead, the palm down over the ground it will be at
  CH.move('hold_over', { a: { p: [0.17, -0.17, -0.54], q: [0.35, 0.05, -0.2], f: 'splay' }, sway: 0.006, shake: [0.001, 0.001, 0.001], body: { a: { d: 0.012, f: 0.016, p: -0.012 } } });
  CA.table({ cast_hold: { m: 'hold_gather' }, cast_aim: { m: 'hold_over' } });

  // ================================================ the classes' first ones, each with a hold of its own
  const KIT = CA.KIT, V3 = THREE.Vector3;
  // a thing held in the fist: the wrist at p, what sticks out of the thumb's side along b, the elbow at el (castanim_skills.js qHeld)
  const fist = (p, b, el) => ({ p, q: KIT.qHeld(b, [el[0] - p[0], el[1] - p[1], el[2] - p[2]], true), el });
  // how far it has gathered: 0..1 to the third step, q: 0..1 from there to the fourth (0 where there is none), the step, and when the last
  // step was (what the props go by)
  const gath = { p: 0, q: 0, lv: 1, at: 0, now: 0 };
  const gather = (t) => { const S = G.SkillCast && G.SkillCast.now(); if (S) { if (S.lv !== gath.lv || t < gath.now) gath.at = t; gath.p = S.p || 0; gath.q = S.q || 0; gath.lv = S.lv; } gath.now = t; return gath; };
  const mats = {};
  const mk = (k, o) => mats[k] || (mats[k] = Object.assign(new THREE.MeshStandardMaterial(o), { envMapIntensity: 1.6 }));
  const quiet = (g) => { g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } }); return g; };
  // (for the holds of the others: skillcast_a.js - _d.js)
  Object.assign(CH, { fist, gather, mk, quiet });

  // ---- 投槍: the spear itself taken up in the left fist beside the head, its point at the aim; drawn back past the ear step by step, the
  // left shoulder turned away after it, the shaft trembling at the last
  let spear = null;
  function heldSpear() {
    if (spear) return spear;
    const X = G.GFX, parts = X && X.shotGeo ? X.shotGeo('spear') : null; if (!parts) return null;
    const it = (k) => (X.itemTex ? X.itemTex(k) : null), wd = X.tex ? X.tex('wood') : null, ci = it('castIron');
    const M = { woodDark: mk('wood', Object.assign({ color: 0x5a4030, roughness: 0.8 }, wd ? { map: wd.map, normalMap: wd.normalMap } : {})), steel: mk('steel', { color: 0xc4cace, roughness: 0.34, metalness: 0.45 }),
      iron: mk('iron', Object.assign({ color: 0x6a6862, roughness: 0.6, metalness: 0.75 }, ci ? { map: ci.map, normalMap: ci.normalMap } : {})) };
    const g = new THREE.Group(), s = new THREE.Group();
    for (const q of parts) s.add(new THREE.Mesh(q.g, M[q.m] || M.iron));
    // (its point out of the little finger's side; slanted over the palm the other way from a hilt, as far as the wrist cannot bend it level)
    s.position.set(0.008, -0.052, -0.076); s.rotation.y = -Math.PI / 2 + 0.4; s.scale.setScalar(0.82);
    g.add(s); return (spear = quiet(g));
  }
  CH.move('spear_ch', () => {
    const T = [0.05, -0.05, 1], F = KIT.gripFist();
    const A = fist([0.235, -0.05, -0.42], T, [0.42, -0.34, -0.2]), B = fist([0.262, -0.02, -0.35], [0.06, -0.075, 1], [0.46, -0.26, -0.1]), C = fist([0.285, 0.012, -0.29], [0.065, -0.095, 1], [0.5, -0.18, -0.02]);
    return { take: 0.26, prop: heldSpear, a: Object.assign(A, { f: F }), b: B, c: C, start: { p: [0.3, -0.5, -0.3], q: A.q, f: F, el: [0.44, -0.5, 0] }, from: { p: [0.27, -0.24, -0.42], q: A.q, f: F, el: [0.44, -0.44, -0.12] },
      shake: [0.0006, 0.0014, 0.003], sway: 0.003, tick: (c, t) => { if (c.prop) { c.prop.visible = t > 0.03; c.prop.rotation.z = 0.05 + 0.09 * gather(t).p; } },
      body: { a: { r: -0.008, f: -0.006 }, b: { r: -0.016, f: -0.018, d: 0.008 }, c: { r: -0.026, f: -0.034, d: 0.018, s: 0.0006 } } };
  });

  // ---- 盾突進: the shield brought up before the shoulder, drawn in against it and the body sunk behind it step by step
  CH.move('sk_shieldrush_ch', () => {
    const P = G.player, tw = !!(P && P.melee && P.melee.def && P.melee.def.model === 'tower'), S = tw ? [0.12, -0.7, -0.26] : [0.13, -0.47, -0.37], Q = [0.06, 0.34, -1.57];
    return { take: 0.26, prop: KIT.heldShield, a: { p: S, q: Q, f: KIT.gripFist() }, b: { p: [S[0] - 0.012, S[1] + 0.022, S[2] + 0.03], q: [0.1, 0.42, -1.55] }, c: { p: [S[0] - 0.024, S[1] + 0.04, S[2] + 0.055], q: [0.13, 0.5, -1.53] },
      tick: (c, t) => { if (c.prop) c.prop.visible = t > 0.05; }, shake: [0.001, 0.0016, 0.003], sway: 0.003,
      body: { a: { d: 0.03 }, b: { d: 0.06, f: -0.02 }, c: { d: 0.095, f: -0.04, r: 0.012, s: 0.0007 } } };
  });

  // ---- 火球: the left hand palm up before the body, a fire lit over it that grows as it is fed, the fingers spreading round it and the arm
  // borne down by it at the last
  // (the fire: a flat patch that always faces the eye, burning upward - white in the middle, straw, orange, its edge torn into tongues that
  // run up and go out. No ball, no outline)
  const FL_VS = `varying vec2 vP; void main() { vP = position.xy; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(modelMatrix[0].xyz); gl_Position = projectionMatrix * (c + vec4(position.xy * s, 0.0, 0.0)); }`;
  const FL_FS = `uniform float uT; uniform float uHeat; varying vec2 vP; ${G.vfx.FLAME}
    void main() { gl_FragColor = flame(vP, uT, uHeat); if (gl_FragColor.a < 0.004) discard; }`;
  let ball = null;
  function heldFire() {
    if (ball) return ball;
    const m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uHeat: { value: 0.5 } }, vertexShader: FL_VS, fragmentShader: FL_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendEquation = THREE.AddEquation;
    ball = new THREE.Group(); const o = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 4.2).translate(0, 0.5, 0), m); o.renderOrder = 6; ball.add(o); quiet(ball);
    return ball;
  }
  // (over an open palm: its own size apart from the hand, the palm's normal is the hand's -y)
  const overPalm = (o, r, t, wob) => { const w = 1 + wob * Math.sin(t * 17) * 0.5 + wob * Math.sin(t * 29) * 0.5; o.scale.setScalar(Math.max(0.0001, r * w)); o.position.set(0.004, -0.05 - r * 0.95, -0.085); };
  CH.move('fireball_ch', () => ({ take: 0.24, prop: heldFire,
    a: { p: [0.17, -0.27, -0.46], q: [0.32, 0.12, 2.95], f: 'cup' }, b: { p: [0.165, -0.262, -0.455], q: [0.36, 0.12, 2.95], f: 'relax' }, c: { p: [0.17, -0.27, -0.44], q: [0.4, 0.1, 2.95], f: 'splay' },
    shake: [0.0008, 0.0018, 0.0036], tick: (c, t) => {
      const b = c.prop; if (!b) return; const g = gather(t), up = Math.min(1, Math.max(0, (t - 0.1) / 0.2)), pop = Math.max(0, 1 - (t - g.at) / 0.18) * (g.lv > 1 ? 0.22 : 0);
      overPalm(b, up * (0.026 + 0.05 * g.p + 0.018 * g.q) * (1 + pop), t, 0.05);
      const u = b.children[0].material.uniforms; u.uT.value = t + 3; u.uHeat.value = 0.3 + 0.5 * g.p + 0.2 * g.q;
    },
    body: { a: { d: 0.01 }, b: { d: 0.018, f: 0.006 }, c: { d: 0.034, f: 0.01, p: -0.01, s: 0.0006 } } }));

  // ---- 磁力弾: the left hand held out like a claw, bits of stone and iron pulled off the floor to turn about a dark core over its palm, nearer
  // and faster step by step, the hand dragged this way and that by it
  let lode = null;
  function heldLode() {
    if (lode) return lode;
    const VX = G.vfx, PG = G.Props && G.Props.PG; if (!VX || !VX.geo || !PG) return null;
    lode = new THREE.Group();
    lode.add(new THREE.Mesh(VX.geo.sph, new THREE.MeshBasicMaterial({ color: 0x07050a })), new THREE.Mesh(VX.geo.sph, VX.shellMat(0x7a50c0, 0xc8a8ff, 'rim')));
    const st = mk('bit', { color: 0x5c5650, roughness: 0.9 }), ir = mk('bitI', { color: 0x74706a, roughness: 0.45, metalness: 0.8 });
    for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(PG.dode, i % 3 ? st : ir); b.userData = { a: i * 2.4, w: 2.2 + (i % 4) * 0.7, r: 1.7 + (i % 3) * 0.55, y: ((i * 7) % 9) / 9 - 0.5, s: 0.006 + (i % 4) * 0.0025 }; lode.add(b); }
    return quiet(lode);
  }
  CH.move('magnet_ch', () => ({ take: 0.24, prop: heldLode,
    a: { p: [0.17, -0.25, -0.47], q: [0.45, 0.1, 2.85], f: 'relax' }, b: { p: [0.165, -0.235, -0.46], q: [0.5, 0.12, 2.85], f: 'clawOpen' }, c: { p: [0.16, -0.225, -0.445], q: [0.55, 0.12, 2.85], f: 'claw' },
    shake: [0.001, 0.0024, 0.0045], tick: (c, t) => {
      const L = c.prop; if (!L) return; const g = gather(t), up = Math.min(1, Math.max(0, (t - 0.1) / 0.2)), r = 0.018 + 0.024 * g.p + 0.009 * g.q, n = 3 + Math.round(6 * g.p);
      L.position.set(0.004, -0.075 - r * 1.2, -0.085);
      L.children[0].scale.setScalar(Math.max(0.0001, r * 0.8 * up)); L.children[1].scale.setScalar(Math.max(0.0001, r * up));
      const u = L.children[1].material.uniforms; if (u && u.uA) u.uA.value = 0.5 + 0.4 * g.p;
      for (let i = 2; i < L.children.length; i++) {
        const b = L.children[i], d = b.userData, on = i - 2 < n; b.visible = on; if (!on) { d.in = 0; continue; }
        d.in = Math.min(1, (d.in || 0) + 0.05); const a = d.a + t * d.w * (1 + 2.2 * g.p), R = r * d.r + (1 - d.in) * 0.09;
        b.position.set(Math.cos(a) * R, d.y * r * 2.2 + (1 - d.in) * 0.1, Math.sin(a) * R); b.rotation.set(a * 1.3, a, 0); b.scale.setScalar(d.s * (0.4 + 0.6 * d.in));
      }
    },
    body: { a: { d: 0.01 }, b: { d: 0.018, f: 0.01 }, c: { d: 0.03, f: 0.018, s: 0.0008 } } }));

  // ---- デコイ: the open hand put out palm up toward the spot, as one shows somebody to a place
  CH.move('decoy_aim', { a: { p: [0.15, -0.2, -0.54], q: [0.32, 0, 2.7], f: 'relax' }, sway: 0.005, shake: [0.0008, 0.0008, 0.0008], body: { a: { d: 0.008, f: 0.012 } } });
  // ---- 標的指定: the first finger levelled past the gun at whom you look at, the head put down behind it
  CH.move('ult_mark_ch', { take: 0.22, t2: 0.7, t3: 1.4, a: { p: [0.105, -0.125, -0.53], q: [0.12, 0.08, -0.65], f: 'point' }, sway: 0.003, shake: [0.0007, 0.0007, 0.0007], body: { a: { f: 0.022, p: -0.008, d: 0.006 } } });
  // ---- 大津波: both hands let down low before the knees, the palms up under the water that is to rise, the body bent over them
  CH.move('ult_tsunami_aim', { take: 0.3, t2: 0.7, t3: 1.4, a: { p: [0.215, -0.29, -0.45], q: [0.02, 0.1, -3.0], f: 'flat' }, start: { p: [0.26, -0.46, -0.28], q: [-0.6, 0, -3.0], f: 'relax' }, from: { p: [0.24, -0.38, -0.38], q: [-0.3, 0.05, -3.0], f: 'relax' },
    off: { start: { p: [0.26, -0.46, -0.28], q: [-0.6, 0, -3.0], f: 'relax' }, from: { p: [0.24, -0.38, -0.38], q: [-0.3, 0.05, -3.0], f: 'relax' } }, sway: 0.008, shake: [0.001, 0.001, 0.001], body: { a: { d: 0.05, p: -0.03, f: 0.01 } } });

  CA.table({
    spear_ch: { m: 'spear_ch' }, sk_shieldrush_ch: { m: 'sk_shieldrush_ch' }, fireball_ch: { m: 'fireball_ch' }, magnet_ch: { m: 'magnet_ch' },
    decoy_aim: { m: 'decoy_aim' }, ult_mark_ch: { m: 'ult_mark_ch' }, ult_tsunami_aim: { m: 'ult_tsunami_aim' },
  });
})();
