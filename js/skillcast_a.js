'use strict';
// The ways of the skills and ultimates set down where they are shown: the storms, clouds, pools and circles.
// Their entries (skillcast.js SC.T) and the arms while they are in hand (castanim_hold.js CH.move), each skill's together.
//
// Each has three things: <id>_aim, the arms while its place is looked for, with what is in the hand for it; <id>_go, the cast from there (the
// cast's own motion in castanim_skills.js and castanim_ults.js starts at the gun: with this one the hands go straight on from the hold);
// and its entry, whose ring on the floor is as wide as what lands there.
(function () {
  const SC = G.SkillCast, CH = G.CastHold, CA = G.CastAnim, KIT = CA.KIT, A = G.abilities, C = G.combat, U = G.U, V = U.V, R = SC.R;
  const { pOf, spot, zone, level } = SC.H, { fist, gather, mk, quiet } = CH;
  const P = () => G.player;
  const V3 = THREE.Vector3, QT = THREE.Quaternion, TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), cl = (x, a, b) => Math.max(a, Math.min(b, x));
  const END = 90, GRIP_Q = [0.35, 0.35, -2.3], REST_Q = [-0.4, 0.1, 0.5];
  // hand shapes of these: a hand cupped under something, the fingers flung out of a fist, a hand that has let go (castanim.js FING)
  const CUP = { f: [[0.34, 0.48, 0.28, -0.1], [0.42, 0.55, 0.32, 0], [0.5, 0.6, 0.35, 0.07], [0.58, 0.66, 0.38, 0.15]], t: [0.28, 0.24, 0.2, 0.3] };
  const HEAP = { f: [[0.42, 0.72, 0.42, -0.2], [0.5, 0.78, 0.46, -0.02], [0.58, 0.82, 0.48, 0.12], [0.66, 0.86, 0.5, 0.26]], t: [0.22, 0.3, 0.32, 0.5] };

  // ---------------- the hold and the cast from it ----------------
  // a hold that is taken up once and kept: it has no steps, so nothing rustles after the first and the hand stays as it came. going (a) =>
  // pose: what the hand goes on doing, a (rad) once round in per s
  const aim = (name, make, going, per) => CA.move(name, (e) => {
    const o = typeof make === 'function' ? make(e) : make, h = CH.hold(Object.assign({ shake: [0.0008, 0.0008, 0.0008] }, o, e && e.over)), up = o.take || 0.24, N = 10;
    h.snd = [[0, 'cl', 0.9]];
    if (going) for (const s of ['main', 'off']) if (h[s]) {
      const L = h[s].filter((k) => k.t <= up + 0.021), t0 = L[L.length - 1].t, step = per / N;
      for (let i = 1; t0 + i * step < END; i++) L.push(Object.assign({ t: t0 + i * step, e: 'l', s: 0.0006 }, going(i / N * TAU, s === 'off')));
      h[s] = L;
    }
    return h;
  });
  const go = (name, f) => CA.move(name, f);
  // the hand with what it holds let down out of the view, and back on the gun without it
  const away = (t, k) => [Object.assign({ t, p: [0.27, -0.52, -0.28], el: [0.44, -0.5, 0], e: 'i' }, k), { t: t + 0.2, p: 'grip', q: GRIP_Q, f: 'grip', e: 'o' }];

  // ---------------- what is in the hand ----------------
  // The air about a hand (a group in it): the space of its arm, the view's with x out to the arm's own side, so that what hangs, falls and
  // rises does so whichever way the hand is turned
  const inAir = (g) => { const h = g.parent, a = g.userData.air; if (!h || !a) return; a.quaternion.copy(h.quaternion).invert(); a.position.copy(h.position).negate().applyQuaternion(a.quaternion); };
  const _m = new V3();
  // a point of o (somewhere in the hand) in that space
  const toArm = (o, x, y, z, out) => { const v = (out || new V3()).set(x, y, z); for (let q = o; q; q = q.parent) { q.updateMatrix(); v.applyMatrix4(q.matrix); if (q.userData.prop) break; } const h = P_of(o); if (h) { h.updateMatrix(); v.applyMatrix4(h.matrix); } return v; };
  const P_of = (o) => { let q = o; while (q && !q.userData.prop) q = q.parent; return q ? q.parent : null; };
  // straight down as it is seen: ahead as well while you look at the ground
  const down = (out) => { const a = P().pitch || 0; return out.set(0, -Math.cos(a), Math.sin(a)); };
  const _g = new V3(), _u = new V3();
  // a thing for a motion, made once: make(g, air) fills it. run (g, c, t, dt, rig): each frame
  const thing = (make) => {
    let g = null;
    const get = () => {
      if (g) return g;
      const X = G.GFX, W = G.vfx; if (!X || !X.Geo || !X.Hand || !W || !W.geo || !G.Tex || !G.Tex.spr || !G.renderer) return null;
      const o = new THREE.Group(), air = new THREE.Group(); o.userData.prop = true; o.userData.air = air; o.add(air);
      make(o, air); g = quiet(o); return g;
    };
    return get;
  };
  const ticking = (run) => (c, t, rig) => {
    const g = c.prop; if (!g || !g.parent) return; const D = g.userData;
    // (a new hold: what was in the air of the last one is gone. The cast from it goes on with it)
    if (D.of !== c) { D.at = t; if (!D.of || /_aim$/.test(c.id)) { for (const o of D.air.children) if (o.wipe) o.wipe(); D.t0 = true; } D.of = c; }
    const dt = cl(t - D.at, 0, 0.05); D.at = t;
    // (not yet while the hand is still on the gun)
    if (/_aim$/.test(c.id)) g.visible = t > 0.05; else if (D.t0) g.visible = true;
    inAir(g); down(_g); run(g, c, t, dt, rig); for (const o of D.air.children) if (o.run) o.run(dt); D.t0 = false;
  };
  // a thing stood in the fist: its own y out of the thumb's side, its middle in the palm, r thick there (gfx.js hand, as castanim_skills.js heldBlade
  // has a hilt). F: the fingers closed round it
  function inFist(o, r) {
    const H = G.GFX.Hand, IA = G.ItemAnim; let F = null; try { F = IA && IA.fitOf ? IA.fitOf({ r }) : null; } catch (e) { F = null; }
    const pl = H.placement(H.GRIP.fist), qi = pl.q.clone().invert(), off = pl.t.clone(); off.x += F ? F.sx || 0 : 0;
    const g = new THREE.Group(); g.position.copy(off).applyQuaternion(qi).negate(); g.quaternion.setFromAxisAngle(new V3(0, 1, 0), KIT.SLANT).invert().multiply(qi);
    g.add(o); g.userData.F = F ? { f: F.f, t: F.t } : KIT.gripFist(); return g;
  }
  const fitF = (get) => { const g = get(); return (g && g.userData.F) || KIT.gripFist(); };
  // the stuffs (each made once: castanim_hold.js mk)
  const surf = (k, name, o, tex) => { const X = G.GFX, t = tex ? (X.tex ? X.tex(name) : null) : X.itemTex ? X.itemTex(name) : null; return mk('a_' + k, Object.assign(o, t ? { map: t.map, normalMap: t.normalMap } : {})); };
  // (hot where the stone's own picture is light: the glow in its cracks and pits, not all over it)
  const hot = (o) => { const t = G.GFX.tex ? G.GFX.tex('rock') : null; return Object.assign(o, t ? { map: t.map, normalMap: t.normalMap, emissiveMap: t.map } : {}); };
  const M = {
    wood: () => surf('wood', 'wood', { color: 0x54402f, roughness: 0.85 }, true),
    iron: () => surf('iron', 'castIron', { color: 0x6a6862, roughness: 0.6, metalness: 0.75 }),
    head: () => mk('a_head', { color: 0x9a9a94, roughness: 0.42, metalness: 0.7 }),
    char: () => mk('a_char', { color: 0x1b1613, roughness: 1 }),
    coal: () => mk('a_coal', hot({ color: 0x1c0f0a, emissive: 0xc83a08, emissiveIntensity: 0.75, roughness: 1 })),
    cord: () => mk('a_cord', { color: 0x5e4d38, roughness: 1 }),
    vane: () => mk('a_vane', { color: 0x8a7e68, roughness: 1, side: THREE.DoubleSide }),
    fume: () => mk('a_fume', { color: 0x1a200c, emissive: 0x7f9428, emissiveIntensity: 0.26, roughness: 1 }),
    glass: () => mk('a_glass', { color: 0xa9b8a4, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.4, depthWrite: false }),
    acid: () => mk('a_acid', { color: 0xa8921c, roughness: 0.1, transparent: true, opacity: 0.9, emissive: 0x4a3e06, emissiveIntensity: 0.8 }),
    star: () => mk('a_star', (() => { const t = G.GFX.tex ? G.GFX.tex('rock') : null; return Object.assign({ color: 0x6b5f56, roughness: 1, emissive: 0x240600, emissiveIntensity: 0.6 }, t ? { map: t.map, normalMap: t.normalMap } : {}); })()),
    spark: () => (mats.spark = mats.spark || new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.55, 0.09), toneMapped: false })),
  }, mats = {};

  // ---- small things that fall or fly up: each from a place of the arm's space with a way of its own, under down x its own pull, until its time
  // is over
  function bits(n, geo, mat) {
    const g = new THREE.Group(), L = []; let k = 0;
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, mat); m.visible = false; g.add(m); L.push({ m, p: m.position, v: new V3(), t: 0, l: 0, s: 1, pull: 9 }); }
    g.put = (p, x, y, z, life, size, pull) => { const q = L[k++ % n]; q.p.copy(p); q.v.set(x, y, z); q.t = 0; q.l = life; q.s = size; q.pull = pull; q.m.rotation.set(rnd(0, 6), rnd(0, 6), 0); q.m.scale.setScalar(size); q.m.visible = true; return q; };
    g.wipe = () => { for (const q of L) { q.l = 0; q.m.visible = false; } };
    g.run = (dt) => { for (const q of L) { if (!q.l) continue; q.t += dt; if (q.t >= q.l) { q.l = 0; q.m.visible = false; continue; } q.v.addScaledVector(_g, q.pull * dt); q.p.addScaledVector(q.v, dt); q.m.scale.setScalar(q.s * Math.min(1, (q.l - q.t) / (q.l * 0.35))); } };
    return g;
  }
  // ---- tongues of flame and puffs of smoke by the hand: cards turned to the eye, of the pictures the world's own are made of (fx.js), each with a stuff
  // of its own so that each fades by itself
  const cells = [];
  const cell = (i) => { if (cells[i]) return cells[i]; const g = new THREE.PlaneGeometry(1, 1), u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, (u.getX(k) + (i & 1)) / 2, (1 - u.getY(k) + (i >> 1)) / 2); return (cells[i] = g); };
  function cards(n, fire) {
    const g = new THREE.Group(), L = []; let k = 0;
    for (let i = 0; i < n; i++) {
      const M1 = new THREE.MeshBasicMaterial({ map: fire ? G.Tex.spr.flame : G.Tex.spr.smoke, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, opacity: 0, blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending });
      const m = new THREE.Mesh(cell(i & 3), M1); m.visible = false; m.renderOrder = fire ? 4 : 3; g.add(m); L.push({ m, p: m.position, v: new V3(), t: 0, l: 0, c0: new THREE.Color(), c1: new THREE.Color() });
    }
    // o: { v: its way, life, s0, s1: how big, a: how thick, c0, c1: its colour, drag, spin, tilt }
    g.put = (p, o) => { const q = L[k++ % n]; q.p.copy(p); q.v.copy(o.v); q.t = 0; q.l = o.life; q.o = o; q.c0.copy(o.c0); q.c1.copy(o.c1 || o.c0); q.m.rotation.z = fire ? rnd(-0.25, 0.25) + (o.tilt || 0) : rnd(0, 6.28); q.m.visible = true; return q; };
    g.wipe = () => { for (const q of L) { q.l = 0; q.m.visible = false; } };
    g.run = (dt) => {
      for (const q of L) {
        if (!q.l) continue; q.t += dt; if (q.t >= q.l) { q.l = 0; q.m.visible = false; continue; }
        const u = q.t / q.l, o = q.o; q.v.multiplyScalar(Math.max(0, 1 - (o.drag || 0) * dt)); q.p.addScaledVector(q.v, dt); const s = o.s0 + (o.s1 - o.s0) * Math.sqrt(u); q.m.scale.set(s, s, 1); if (!fire) q.m.rotation.z += (o.spin || 0.4) * dt;
        q.m.material.opacity = o.a * Math.min(1, u * 6) * (1 - u) * (fire ? 1.4 : 1); q.m.material.color.copy(q.c0).lerp(q.c1, u);
      }
    };
    return g;
  }
  const up = (k, sx) => { const v = down(new V3()).multiplyScalar(-k); v.x += rnd(-1, 1) * (sx || 0); v.z += rnd(-1, 1) * (sx || 0); return v; };
  const every = (g, key, s, dt, f) => { const D = g.userData; D[key] = (D[key] || 0) + dt; let n = 0; while (D[key] >= s && n++ < 4) { D[key] -= s; f(); } };

  // ================================================ 火災旋風
  // a pitch torch, lit, held low and tipped at the ground it is to be put to, going round there; its fire stands up from it however it is held
  const FL0 = new THREE.Color(1.5, 0.56, 0.13), FL1 = new THREE.Color(0.9, 0.17, 0.02), SOOT = new THREE.Color(0.05, 0.045, 0.04);
  const torch = thing((g, air) => {
    const L = G.GFX.Geo.lathe, t = new THREE.Group();
    t.add(new THREE.Mesh(L([[0.0005, -0.1], [0.0115, -0.1], [0.0125, -0.09], [0.0118, 0.02], [0.0135, 0.14], [0.0005, 0.14]], 9), M.wood()));
    const wad = L([[0.013, 0.106], [0.02, 0.112], [0.0245, 0.124], [0.0225, 0.132], [0.027, 0.142], [0.025, 0.152], [0.0285, 0.163], [0.026, 0.174]], 12), top = L([[0.026, 0.174], [0.0275, 0.184], [0.024, 0.196], [0.017, 0.204], [0.0005, 0.207]], 12);
    for (const q of [wad, top]) { const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i), k = 1 + 0.07 * Math.sin(a * 3 + y * 90) + 0.05 * Math.sin(a * 5 - y * 140); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } q.computeVertexNormals(); }
    t.add(new THREE.Mesh(wad, M.char()), new THREE.Mesh(top, M.coal()));
    for (const y of [0.116, 0.121, 0.147]) { const r = new THREE.TorusGeometry(y > 0.13 ? 0.0262 : 0.0225, 0.0022, 5, 16); r.rotateX(Math.PI / 2 + (y - 0.12) * 4); r.translate(0, y, 0); t.add(new THREE.Mesh(r, M.cord())); }
    const h = inFist(t, 0.0125); g.add(h); g.userData.F = h.userData.F; g.userData.t = t;
    g.userData.smk = cards(5, false); g.userData.fire = cards(12, true); g.userData.spk = bits(10, G.Props.PG.dode, M.spark()); air.add(g.userData.smk, g.userData.fire, g.userData.spk);
  });
  const burn = (g, k, dt) => {
    const D = g.userData;
    every(g, 'f', 0.032, dt, () => { const y = rnd(0.15, 0.2), p = toArm(D.t, rnd(-0.012, 0.012), y, rnd(-0.012, 0.012)), s = rnd(0.075, 0.105) * k; p.addScaledVector(_g, -s * 0.32); D.fire.put(p, { v: up(0.2 * k, 0.02), life: rnd(0.2, 0.34), s0: s, s1: s * 0.62, a: 0.85, c0: FL0, c1: FL1 }); });
    every(g, 's', 0.2, dt, () => D.smk.put(toArm(D.t, 0, 0.2, 0).addScaledVector(_g, -0.08), { v: up(0.24, 0.02), life: 0.8, s0: 0.05, s1: 0.15, a: 0.3, c0: SOOT }));
    every(g, 'e', 0.16 / (k * k), dt, () => { const v = up(rnd(0.2, 0.5) * k, 0.12); D.spk.put(toArm(D.t, 0, 0.19, 0), v.x, v.y, v.z, rnd(0.3, 0.7), rnd(0.0009, 0.0017), -0.4); });
  };
  const TB = (a, r) => fist([0.2 + Math.cos(a) * r, -0.19 + Math.sin(a) * r * 0.45, -0.45 + Math.sin(a) * r * 0.6], [-0.72 + Math.cos(a) * r * 5, 0.04 + Math.sin(a) * r * 2.2, -0.66], [0.43, -0.36, -0.16]);
  const UPR = [-0.3, 0.92, -0.2];
  aim('firestorm_aim', () => { const F = fitF(torch), a = Object.assign(TB(0, 0.022), { f: F }), q0 = fist([0.25, -0.26, -0.42], UPR, [0.46, -0.4, 0]).q; return { take: 0.3, prop: torch, a, start: { p: [0.3, -0.56, -0.3], q: q0, f: F, el: [0.46, -0.5, 0] }, from: { p: [0.25, -0.27, -0.42], q: q0, f: F, el: [0.46, -0.42, -0.02] },
    tick: ticking((g, c, t, dt) => burn(g, 1, dt)), body: { a: { d: 0.02, f: 0.012, y: 0.012 } } }; }, (a) => Object.assign(TB(a, 0.022), { f: fitF(torch) }), 2.6);
  // (once round, wider and higher, and flung up with the fire standing tall on it)
  go('firestorm_go', () => {
    const F = fitF(torch), ks = [{ t: 0, p: TB(0, 0.022).p, q: TB(0, 0.022).q, f: F }];
    for (let i = 1; i <= 8; i++) { const u = i / 8, a = u * TAU * 1.05, k = TB(a, 0.026 + 0.03 * u); k.p[1] += u * 0.045; ks.push(Object.assign(k, { t: 0.05 + 0.27 * u, f: F, e: 'l' })); }
    const T = fist([0.2, -0.085, -0.46], [-0.22, 0.96, -0.16], [0.5, -0.22, 0]), T1 = fist([0.203, -0.1, -0.455], UPR, [0.5, -0.24, 0]);
    ks.push(Object.assign(T, { t: 0.43, f: F, e: 'o' }), Object.assign(T1, { t: 0.6, f: F, e: 's' }));
    return { dur: 1.05, hit: 0.08, prop: torch, main: ks.concat(away(0.84, { q: T1.q, f: F })),
      tick: ticking((g, c, t, dt) => { burn(g, 1 + 0.9 * cl((t - 0.05) / 0.35, 0, 1) * cl((0.8 - t) / 0.25, 0, 1), dt); if (t > 0.38 && t - dt <= 0.38) for (let i = 0; i < 9; i++) g.userData.spk.put(toArm(g.userData.t, 0, 0.19, 0), rnd(-0.3, 0.3), rnd(0.3, 1.1), rnd(-0.4, 0.1), rnd(0.35, 0.7), rnd(0.001, 0.0019), 1.4); g.visible = t < 0.86; }),
      body: [{ t: 0, d: 0.02, f: 0.012 }, { t: 0.3, d: 0.014, f: 0.016 }, { t: 0.45, p: 0.026, d: -0.006 }, { t: 0.62, p: 0.02 }, { t: 1.05 }],
      jolt: [[0.41, 0.04]], snd: [[0, 'cl', 0.7], [0.06, 'sw', 0.14, 0.26], [0.34, 'sw', 0.26, 0.14]] };
  });

  // ================================================ 毒霧
  // an iron censer on a chain, what smoulders in it sick and green, let hang and swinging; its smoke trails down off it
  const HANG = 0.176, MURK0 = new THREE.Color(0.15, 0.17, 0.06), MURK1 = new THREE.Color(0.07, 0.085, 0.035);
  const censer = thing((g, air) => {
    const X = G.GFX.Geo, L = X.lathe, D = g.userData, h = new THREE.Group(), I = M.iron();
    const shell = [L([[0.0005, -0.037], [0.013, -0.036], [0.015, -0.041], [0.011, -0.0425], [0.0005, -0.0425]], 14), L([[0.013, -0.036], [0.025, -0.028], [0.0335, -0.014], [0.0365, 0], [0.0385, 0.002], [0.0385, 0.006], [0.036, 0.008], [0.033, 0.018], [0.025, 0.029], [0.015, 0.036], [0.011, 0.038], [0.0115, 0.046], [0.007, 0.05], [0.0005, 0.051]], 18)];
    const holes = []; for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) { const a = (i + j * 0.5) / 8 * TAU, y = j ? 0.027 : 0.0155, r = j ? 0.0272 : 0.0342, c = new THREE.CircleGeometry(j ? 0.0036 : 0.0044, 8); c.rotateX(j ? -0.85 : -0.42); c.translate(0, 0, r + 0.0006); c.rotateY(a); c.translate(0, y, 0); holes.push(c); }
    const top = 0.078; for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.3; shell.push(X.rod([Math.cos(a) * 0.036, 0.004, Math.sin(a) * 0.036], [Math.cos(a) * 0.004, top, Math.sin(a) * 0.004], 0.0011, 5)); }
    h.add(new THREE.Mesh(X.merge(shell), I), new THREE.Mesh(X.merge(holes), M.fume()));
    const links = [], n = 9; for (let i = 0; i <= n; i++) { const q = new THREE.TorusGeometry(0.0062, 0.0014, 5, 10); q.scale(0.68, 1.1, 1); if (i % 2) q.rotateY(Math.PI / 2); q.translate(0, top + (HANG - top) * i / n, 0); links.push(q); }
    h.add(new THREE.Mesh(X.merge(links), I)); air.add(h);
    const f = inFist(new THREE.Group(), 0.009); g.add(f);
    D.F = f.userData.F; D.f = f; D.h = h; D.w = new V3(); D.v = new V3(); D.a = new V3(); D.p = new V3(); D.d = new V3(); D.smk = cards(14, false); air.add(D.smk);
  });
  // (a weight on a chain: it falls and is held at HANG from the hand, the hand's way in the frame shared out over the steps. lim: how far out
  // from straight down it may swing - it goes slack before it stands up over the hand)
  const swing = (g, dt, lim) => {
    const D = g.userData, a = toArm(D.f, 0, 0.034, 0, D.a), cs = Math.cos(lim), sn = Math.sin(lim);
    if (D.t0) { D.w.copy(a).addScaledVector(_g, HANG); D.v.set(0.1, 0, 0.06); D.p.copy(a); }
    const n = Math.ceil(dt / 0.009), s = dt / Math.max(1, n); D.d.copy(a).sub(D.p).divideScalar(Math.max(1, n));
    for (let i = 0; i < n; i++) {
      D.p.add(D.d); D.v.addScaledVector(_g, 9.8 * s).multiplyScalar(1 - 2.2 * s); _m.copy(D.w); D.w.addScaledVector(D.v, s); _u.copy(D.w).sub(D.p).normalize();
      const k = _u.dot(_g); if (k < cs) _u.addScaledVector(_g, -k).normalize().multiplyScalar(sn).addScaledVector(_g, cs);
      D.w.copy(D.p).addScaledVector(_u, HANG); D.v.copy(D.w).sub(_m).divideScalar(s);
    }
    D.p.copy(a);
    D.h.position.copy(D.w); D.h.quaternion.setFromUnitVectors(_u.set(0, 1, 0), _m.copy(a).sub(D.w).normalize());
  };
  const reek = (g, k, dt) => { const D = g.userData; every(g, 's', 0.085 / k, dt, () => D.smk.put(_m.copy(D.w).add(new V3(rnd(-0.02, 0.02), rnd(0, 0.02), rnd(-0.01, 0.02))), { v: up(0.05, 0.035).addScaledVector(D.v, 0.12), life: rnd(0.8, 1.2), s0: 0.04, s1: rnd(0.13, 0.18) * (0.8 + 0.2 * k), a: 0.5, c0: MURK0, c1: MURK1, drag: 0.8 })); };
  const CN = [0.2, -0.035, -0.47], CNQ = [0.35, 0.3, -0.95], CNE = [0.43, -0.3, -0.16];
  aim('toxic_aim', () => { const F = fitF(censer); return { take: 0.28, prop: censer, a: { p: CN, q: CNQ, f: F, el: CNE }, start: { p: [0.3, -0.42, -0.3], q: CNQ, f: F, el: [0.44, -0.5, 0] }, from: { p: [0.26, -0.18, -0.42], q: CNQ, f: F, el: [0.44, -0.42, -0.1] }, sway: 0.007,
    tick: ticking((g, c, t, dt) => { swing(g, dt, 0.6); reek(g, 1, dt); }), body: { a: { d: 0.008, f: 0.012 } } }; });
  // (drawn back and swung out ahead at the full of the chain, the smoke flung off it)
  go('toxic_go', () => { const F = fitF(censer); return { dur: 1.05, hit: 0.1, prop: censer, main: [{ t: 0, p: CN, q: CNQ, f: F }, { t: 0.09, p: [0.24, -0.05, -0.36], q: [0.2, 0.3, -1.0], f: F, el: CNE, e: 'o' }, { t: 0.25, p: [0.15, -0.03, -0.56], q: [0.62, 0.16, -0.8], f: F, el: CNE, e: 'i' },
    { t: 0.4, p: [0.155, -0.045, -0.55], e: 'o', el: CNE }, { t: 0.56, p: [0.2, -0.12, -0.46], q: CNQ, e: 's', el: CNE }].concat(away(0.84, { q: CNQ, f: F })),
    tick: ticking((g, c, t, dt) => { swing(g, dt, 1.25); reek(g, t < 0.5 ? 2.6 : 1, dt); g.visible = t < 0.86; }),
    body: [{ t: 0, d: 0.008, f: 0.012 }, { t: 0.1, f: -0.008, d: 0.01 }, { t: 0.27, f: 0.036, d: 0.012 }, { t: 0.55, f: 0.01 }, { t: 1.05 }], jolt: [[0.25, 0.03]], snd: [[0, 'cl', 0.8], [0.12, 'sw', 0.24, 0.2]] }; });

  // ================================================ 腐食の雨
  // a long phial of acid, its stopper out, tipped over the place: it runs to the neck and drips
  const phial = thing((g, air) => {
    const L = G.GFX.Geo.lathe, D = g.userData, t = new THREE.Group();
    t.add(new THREE.Mesh(L([[0.0005, -0.076], [0.0185, -0.075], [0.021, -0.07], [0.021, 0.052], [0.0185, 0.064], [0.0105, 0.077], [0.0085, 0.086], [0.0085, 0.112], [0.0125, 0.115], [0.0125, 0.121], [0.0065, 0.121]], 18), M.glass()));
    t.add(new THREE.Mesh(L([[0.0005, -0.022], [0.0188, -0.02], [0.0188, 0.05], [0.0165, 0.062], [0.0088, 0.075], [0.0068, 0.086], [0.0062, 0.12], [0.0005, 0.122]], 16), M.acid()));
    t.add(new THREE.Mesh(new THREE.CylinderGeometry(0.0216, 0.0216, 0.03, 14, 1, true, -1.1, 2.2).translate(0, -0.045, 0), mk('a_label', { color: 0x8d8064, roughness: 1, side: THREE.DoubleSide })));
    for (const y of [0.09, 0.0935]) { const r = new THREE.TorusGeometry(0.0092, 0.0011, 5, 12); r.rotateX(Math.PI / 2); r.translate(0, y, 0); t.add(new THREE.Mesh(r, M.cord())); }
    t.position.y = 0.058; t.scale.setScalar(1.12); const in1 = new THREE.Group(); in1.add(t); const h = inFist(in1, 0.0235); g.add(h); D.F = h.userData.F; D.t = t; D.drop = bits(16, G.vfx.geo.sph, M.acid()); D.smk = cards(5, false); air.add(D.drop, D.smk);
  });
  const PALE = new THREE.Color(0.24, 0.23, 0.13);
  const drip = (g, s, v, dt) => { const D = g.userData; every(g, 'd', s, dt, () => { const p = toArm(D.t, 0, 0.123, 0); D.drop.put(p, rnd(-0.02, 0.02) + v[0], v[1], rnd(-0.02, 0.02) + v[2], 0.6, rnd(0.0028, 0.0042), 7); }); every(g, 's', 0.32, dt, () => D.smk.put(toArm(D.t, 0, 0.125, 0), { v: up(0.05, 0.02), life: 0.9, s0: 0.02, s1: 0.09, a: 0.2, c0: PALE })); };
  const PH = (x, y, z, b) => fist([x, y, z], b || [-0.74, -0.4, -0.5], [0.44, -0.14, -0.16]);
  aim('sk_acid_aim', () => { const F = fitF(phial), a = Object.assign(PH(0.19, -0.1, -0.47), { f: F }), q0 = PH(0.19, -0.1, -0.47, [-0.4, 0.75, -0.5]).q; return { take: 0.3, prop: phial, a, start: { p: [0.3, -0.5, -0.3], q: q0, f: F, el: [0.44, -0.5, 0] }, from: { p: [0.23, -0.17, -0.44], q: q0, f: F, el: [0.44, -0.4, -0.1] }, sway: 0.005,
    tick: ticking((g, c, t, dt) => { if (t > 0.3) drip(g, 0.42, [0, 0, 0], dt); }), body: { a: { d: 0.006, f: 0.014 } } }; });
  // (shaken out over it: three throws of the wrist)
  go('sk_acid_go', () => {
    const F = fitF(phial), B0 = [-0.74, -0.4, -0.5], B1 = [-0.55, -0.68, -0.48], B2 = [-0.82, 0.0, -0.56], k = (t, y, z, b, e) => Object.assign(PH(0.18, y, z, b), { t, f: F, e });
    return { dur: 1.0, hit: 0.08, prop: phial, main: [{ t: 0, p: [0.19, -0.1, -0.47], q: PH(0.19, -0.1, -0.47).q, f: F }, k(0.06, -0.075, -0.45, B2, 'o'), k(0.13, -0.125, -0.52, B1, 'i'), k(0.22, -0.08, -0.46, B2, 'q'), k(0.29, -0.13, -0.525, B1, 'i'), k(0.38, -0.085, -0.465, B2, 'q'), k(0.45, -0.14, -0.53, B1, 'i'), k(0.56, -0.14, -0.5, B0, 'o')].concat(away(0.8, { q: PH(0.19, -0.1, -0.47, [-0.4, 0.75, -0.5]).q, f: F })),
      tick: ticking((g, c, t, dt) => { const on = [0.1, 0.26, 0.42].some((x) => t >= x && t < x + 0.07); if (on) drip(g, 0.014, [rnd(-0.35, 0.1), rnd(-0.1, 0.35), rnd(-1.7, -1.0)], dt); g.visible = t < 0.82; }),
      body: [{ t: 0, d: 0.006, f: 0.014 }, { t: 0.13, f: 0.022 }, { t: 0.22, f: 0.014 }, { t: 0.45, f: 0.024 }, { t: 1.0 }], jolt: [[0.13, 0.015], [0.29, 0.015], [0.45, 0.02]], snd: [[0, 'cl', 0.6], [0.08, 'sw', 0.13, 0.08], [0.24, 'sw', 0.13, 0.08], [0.4, 'sw', 0.15, 0.08]] };
  });

  // ================================================ 矢の雨
  // a sheaf of arrows taken by the middle, their heads up at the sky beside the head
  const sheafGeo = () => {
    const X = G.GFX, parts = X.shotGeo ? X.shotGeo('arrow') : null, by = {}, k = 0.62; if (!parts) return [];
    for (let i = 0; i < 7; i++) {
      const a = i / 6 * TAU, r = i < 6 ? 0.0085 : 0, tx = Math.cos(a) * r, tz = Math.sin(a) * r, f = i < 6 ? 0.045 : 0;
      for (const q of parts) { const s = q.g.clone(); s.rotateX(Math.PI / 2); s.rotateY(i * 1.9); X.Geo.xf(s, null, null, k); X.Geo.xf(s, [tx, 0.05 + ((i * 5) % 7 - 3) * 0.006, tz], [Math.sin(a) * f, 0, -Math.cos(a) * f]); (by[q.m] = by[q.m] || []).push(s); }
    }
    return Object.keys(by).map((m) => new THREE.Mesh(X.Geo.merge(by[m]), m === 'iron' ? M.head() : m === 'cloth2' ? M.vane() : M.wood()));
  };
  const sheaf = thing((g, air) => {
    const D = g.userData, t = new THREE.Group(), L = sheafGeo(); if (L.length) t.add(...L); const tie = new THREE.TorusGeometry(0.0135, 0.0018, 5, 16); tie.rotateX(Math.PI / 2); for (const y of [0.052, 0.056]) { const q = new THREE.Mesh(tie, M.cord()); q.position.y = y; t.add(q); }
    const h = inFist(t, 0.0165); g.add(h); D.F = h.userData.F; D.t = t; D.h = h;
    // (the same loosed: laid in the air, each of them going its own way)
    D.fly = new THREE.Group(); const one = G.GFX.shotGeo ? G.GFX.shotGeo('arrow') || [] : []; for (let i = 0; i < 7; i++) { const q = new THREE.Group(); for (const s of one) q.add(new THREE.Mesh(s.g, s.m === 'iron' ? M.head() : s.m === 'cloth2' ? M.vane() : M.wood())); q.scale.setScalar(0.62); q.userData.v = new V3(); D.fly.add(q); } D.fly.visible = false; air.add(D.fly);
  });
  const SB = [-0.2, 0.86, -0.46], SE = [0.45, -0.3, -0.12], SP = [0.235, -0.075, -0.42];
  aim('arrowrain_aim', () => { const F = fitF(sheaf), a = Object.assign(fist(SP, SB, SE), { f: F }); return { take: 0.28, prop: sheaf, a, start: { p: [0.32, -0.6, -0.26], q: a.q, f: F, el: [0.46, -0.55, 0] }, from: { p: [0.28, -0.32, -0.36], q: a.q, f: F, el: [0.46, -0.44, -0.08] }, sway: 0.004,
    tick: ticking((g) => { g.userData.h.visible = true; g.userData.fly.visible = false; }), body: { a: { d: -0.004, p: 0.006, y: 0.01 } } }; });
  // (thrown up at the sky, and the flat hand brought down on the place)
  const LOOSE = 0.12;
  go('arrowrain_go', () => {
    const F = fitF(sheaf), a = fist(SP, SB, SE), b = fist([0.265, -0.13, -0.36], [-0.14, 0.93, -0.3], SE), c = fist([0.225, 0.075, -0.42], [-0.2, 0.8, -0.56], [0.44, -0.18, -0.12]);
    return { dur: 0.92, hit: 0.1, prop: sheaf, main: [{ t: 0, p: SP, q: a.q, f: F }, Object.assign(b, { t: 0.055, f: F, e: 'o' }), Object.assign(c, { t: LOOSE, f: F, e: 'i' }), { t: 0.17, p: [0.225, 0.13, -0.36], q: [0.5, 0, -0.5], f: 'splay', e: 'o', el: [0.43, -0.1, -0.06] }, { t: 0.31, p: [0.235, 0.135, -0.33], q: [0.2, 0, -0.5], f: 'blade', e: 's', el: [0.42, -0.1, 0] },
      { t: 0.42, p: [0.13, -0.15, -0.52], q: [0.3, 0.1, -1.5], f: 'blade', e: 'i' }, { t: 0.52, p: [0.13, -0.166, -0.51], e: 'o' }, { t: 0.92, p: 'grip', q: GRIP_Q, f: 'grip', e: 's' }],
      tick: ticking((g, c1, t, dt) => {
        const D = g.userData, off = t >= LOOSE; D.h.visible = !off;
        if (off && !D.loosed) { D.fly.visible = true; const p = toArm(D.t, 0, 0.05, 0), n = toArm(D.t, 0, 1.05, 0).sub(p).normalize(); D.fly.children.forEach((q, i) => { q.position.copy(p).add(_m.set(rnd(-0.012, 0.012), rnd(-0.02, 0.02), rnd(-0.012, 0.012))); q.userData.v.copy(n).add(_m.set(rnd(-0.12, 0.12), 0, rnd(-0.12, 0.12))).normalize(); q.quaternion.setFromUnitVectors(_m.set(0, 0, -1), q.userData.v); q.userData.v.multiplyScalar(rnd(3.4, 4.4)); }); }
        D.loosed = off; if (off) { for (const q of D.fly.children) q.position.addScaledVector(q.userData.v, dt); if (t > LOOSE + 0.3) D.fly.visible = false; }
      }),
      body: [{ t: 0, p: 0.006 }, { t: 0.06, d: 0.012 }, { t: 0.16, p: 0.026, d: -0.012 }, { t: 0.31, p: 0.026 }, { t: 0.44, p: -0.018, f: 0.032, d: 0.008 }, { t: 0.92 }],
      jolt: [[LOOSE, 0.03], [0.42, 0.04]], snd: [[0, 'cl', 1], [0.05, 'sw', 0.26, 0.1], [0.35, 'sw', 0.3, 0.12]] };
  });

  // ================================================ 渦潮
  // the flat hand led round over a small funnel of water that turns under it, drops flung off its rim
  const whirl = thing((g, air) => {
    const D = g.userData, N = 48, K = 16, pos = [], idx = [], col = [];
    // (v: 0 the lip .. 1 the tip; tw: how far round a streak has run by there)
    const wide = (v) => 0.0045 + 0.06 * Math.pow(1 - v, 2.7) + 0.009 * (1 - v), tw = (v) => 9 * Math.pow(v, 0.7);
    for (let j = 0; j <= K; j++) { const v = Math.pow(j / K, 1.35); for (let i = 0; i <= N; i++) {
      const a = i / N * TAU, w = Math.sin(a * 3 + tw(v)), w2 = Math.sin(a * 7 + tw(v) * 1.6 + 1), r = wide(v) * (1 + 0.05 * w), b = 0.3 + 0.55 * Math.pow(Math.max(0, w), 5) + 0.3 * Math.pow(Math.max(0, w2), 7) + 0.75 * Math.pow(1 - v, 14);
      pos.push(Math.cos(a) * r, -0.125 * v + 0.003 * w * (1 - v), Math.sin(a) * r); col.push(b * 0.92, b, b * 1.02);
    } }
    for (let j = 0; j < K; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(pos.length / 3 * 2, 2)); q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); q.setIndex(idx); q.computeVertexNormals();
    // (the froth along its lip, in bits)
    const foam = []; for (let i = 0; i < 46; i++) { const a = i / 46 * TAU + rnd(-0.05, 0.05), r = wide(0) * rnd(0.9, 1.03), s = rnd(0.0012, 0.0032); foam.push(G.GFX.Geo.xf(G.Props.PG.dode.clone(), [Math.cos(a) * r, rnd(-0.002, 0.003), Math.sin(a) * r], [a * 3, a, 0], [s * 1.5, s * 0.7, s * 1.5])); }
    D.w = new THREE.Group(); D.w.add(new THREE.Mesh(q, mk('a_water', { color: 0x9fb4b8, vertexColors: true, roughness: 0.08, transparent: true, opacity: 0.8, side: THREE.DoubleSide, emissive: 0x0c1416, emissiveIntensity: 0.8 })), new THREE.Mesh(G.GFX.Geo.merge(foam), mk('a_foam', { color: 0xaab8b8, roughness: 0.6, transparent: true, opacity: 0.75 })));
    D.top = new THREE.Group(); D.top.add(D.w); D.drop = bits(18, G.vfx.geo.sph, mk('a_drop', { color: 0x8ea6ac, roughness: 0.05, transparent: true, opacity: 0.85 })); air.add(D.top, D.drop);
  });
  const _w = new V3();
  // (k: how wide, l: how long, sh: 0 there .. 1 gone)
  const spin = (g, k, l, rate, dt) => {
    const D = g.userData, h = g.parent; D.a = (D.a || 0) - dt * rate; if (D.t0) D.c = null;
    _w.copy(h.position).add(_m.set(-0.055, -0.058, -0.08)); if (!D.c) D.c = _w.clone(); else D.c.lerp(_w, Math.min(1, dt * 14));
    D.top.position.copy(D.c); D.top.quaternion.setFromUnitVectors(_u.set(0, -1, 0), _g); D.w.rotation.y = D.a; D.w.scale.set(k, l, k); D.top.visible = k > 0.02;
    if (k > 0.2) every(g, 'd', 0.07, dt, () => { const a = rnd(0, TAU), r = 0.055 * k; D.drop.put(_m.set(D.c.x + Math.cos(a) * r, D.c.y, D.c.z + Math.sin(a) * r), Math.sin(a) * 0.3 * k, rnd(0.1, 0.35), -Math.cos(a) * 0.3 * k, rnd(0.25, 0.45), rnd(0.0016, 0.0032), 5); });
  };
  const WC = [0.17, -0.12, -0.5], WP = (a, r) => ({ p: [WC[0] + Math.cos(a) * r, WC[1], WC[2] - Math.sin(a) * r * 0.75], q: [0.5 + 0.06 * Math.sin(a), 0.05, 0.02 + 0.1 * Math.cos(a)], f: 'splay' });
  aim('whirlpool_aim', { take: 0.26, prop: whirl, a: WP(0, 0.024),
    tick: ticking((g, c, t, dt) => { const k = cl((t - 0.16) / 0.3, 0, 1); spin(g, k, 0.5 + 0.5 * k, 7, dt); }), body: { a: { d: 0.012, f: 0.014 } } }, (a) => WP(a, 0.024), 2.2);
  // (led round faster and closer, and pressed down after the water)
  go('whirlpool_go', () => {
    const ks = [{ t: 0, p: WP(0, 0.024).p, q: WP(0, 0.024).q, f: 'splay' }];
    for (let i = 1; i <= 12; i++) { const u = i / 12, a = u * TAU * 1.5, k = WP(a, 0.055 - 0.042 * u); k.p[1] += 0.012 - 0.055 * u; ks.push(Object.assign(k, { t: 0.03 + 0.37 * u, e: 'l', f: u < 0.6 ? 'splay' : CUP })); }
    return { dur: 0.95, hit: 0.1, prop: whirl, main: ks.concat([{ t: 0.52, p: [0.165, -0.245, -0.49], q: [0.35, 0.05, 0], f: 'splay', e: 'i' }, { t: 0.62, p: [0.167, -0.25, -0.485], e: 'o' }, { t: 0.95, p: 'grip', q: GRIP_Q, f: 'grip', e: 's' }]),
      tick: ticking((g, c, t, dt) => { const D = g.userData, e = cl((t - 0.38) / 0.14, 0, 1); spin(g, (1 + 0.35 * cl(t / 0.12, 0, 1)) * (1 - 0.6 * cl((t - 0.1) / 0.3, 0, 1)) * (1 - e), 1 + 0.7 * cl(t / 0.4, 0, 1), 11 + 22 * t, dt);
        if (t >= 0.5 && t - dt < 0.5) for (let i = 0; i < 14; i++) { const a = rnd(0, TAU); D.drop.put(D.c.clone().addScaledVector(_g, 0.1), Math.cos(a) * rnd(0.2, 0.7), rnd(0.4, 1.0), Math.sin(a) * rnd(0.2, 0.7), rnd(0.3, 0.5), rnd(0.002, 0.004), 7); } }),
      body: [{ t: 0, d: 0.012, f: 0.014 }, { t: 0.38, d: 0.01, f: 0.02 }, { t: 0.54, d: 0.03, p: -0.018, f: 0.018 }, { t: 0.95 }], jolt: [[0.51, 0.04]], snd: [[0, 'cl', 0.7], [0.05, 'sw', 0.1, 0.36], [0.42, 'sw', 0.16, 0.12]] };
  });

  // ================================================ 亡者の手
  // a handful of a grave's earth, small bones of a hand in it, held up on the palm and running out between the fingers
  const earth = thing((g, air) => {
    const D = g.userData, X = G.GFX.Geo, PG = G.Props.PG, cl0 = [], h = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
    for (let i = 0; i < 40; i++) { const a = h(i, 1) * TAU, r = Math.sqrt(h(i, 2)) * 0.038, y = (0.026 - r * r * 16) * (0.35 + 0.65 * h(i, 3)), s = 0.0055 + 0.0065 * h(i, 4); cl0.push(X.xf(PG.dode.clone(), [Math.cos(a) * r * 0.85, y, Math.sin(a) * r * 1.15], [h(i, 5) * 6, h(i, 6) * 6, 0], [s, s * 0.75, s * 0.9])); }
    const heap = PG.sph.clone(), p = heap.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.9 + 0.2 * h(i % 19, 7); p.setXYZ(i, p.getX(i) * 0.034 * k, p.getY(i) * 0.02 * k, p.getZ(i) * 0.043 * k); } heap.computeVertexNormals(); cl0.push(heap);
    const bone = (l, r) => X.lathe([[0.0005, -l], [r * 1.4, -l * 0.96], [r * 1.5, -l * 0.84], [r * 0.9, -l * 0.6], [r * 0.75, 0], [r * 0.85, l * 0.6], [r * 1.35, l * 0.84], [r * 1.25, l * 0.97], [0.0005, l]], 8);
    const bs = [[0.021, 0.0032, [0.012, 0.024, -0.012], [0.7, 0, -0.9]], [0.017, 0.0028, [-0.014, 0.025, 0.006], [-0.5, 0.4, 0.95]], [0.013, 0.0026, [0.004, 0.027, 0.022], [1.25, 0, 0.4]]].map((b) => X.xf(bone(b[0], b[1]), b[2], b[3]));
    const rk = G.GFX.tex ? G.GFX.tex('rock') : null, soil = mk('a_soil', Object.assign({ color: 0x6a523a, roughness: 1 }, rk ? { normalMap: rk.normalMap } : {}));
    D.o = new THREE.Group(); D.o.add(new THREE.Mesh(X.merge(cl0), soil), new THREE.Mesh(X.merge(bs), mk('a_bone', { color: 0xb3a484, roughness: 0.75 })));
    // (on the palm, whose face is the hand's -y)
    D.o.position.set(0.004, -0.03, -0.088); D.o.rotation.x = Math.PI; g.add(D.o); D.cr = bits(22, PG.dode, soil); air.add(D.cr);
  });
  const crumble = (g, s, dt) => every(g, 'c', s, dt, () => { const D = g.userData, a = rnd(0, TAU); D.cr.put(toArm(D.o, Math.cos(a) * 0.034, -0.008, Math.sin(a) * 0.045), rnd(-0.03, 0.03), 0, rnd(-0.03, 0.03), 0.5, rnd(0.0016, 0.0038), 8); });
  const EP = [0.155, -0.225, -0.49], EQ = [0.3, 0.1, 2.85];
  aim('grasp_aim', { take: 0.28, prop: earth, a: { p: EP, q: EQ, f: CUP }, sway: 0.005,
    tick: ticking((g, c, t, dt) => { g.userData.o.scale.setScalar(1); g.userData.o.visible = t > 0.12; if (t > 0.2) crumble(g, 0.09, dt); }), body: { a: { d: 0.012, f: 0.008 } } });
  // (sunk, thrust up and crushed: what it takes from below it does not let go of)
  go('grasp_go', () => ({ dur: 0.98, hit: 0.1, prop: earth, main: [{ t: 0, p: EP, q: EQ, f: CUP }, { t: 0.07, p: [0.16, -0.26, -0.475], q: [0.2, 0.1, 2.9], f: CUP, e: 'o' }, { t: 0.2, p: [0.145, -0.15, -0.51], q: [0.38, 0.05, 2.9], f: 'clawOpen', e: 'i' },
    { t: 0.27, p: [0.145, -0.145, -0.51], q: [0.45, 0.05, 2.8], f: 'fist', e: 'i' }, { t: 0.5, p: [0.147, -0.155, -0.505], e: 'l', s: 0.0035 }, { t: 0.62, p: [0.17, -0.24, -0.45], q: [0.5, 0.05, 2.6], e: 'i' }, { t: 0.98, p: 'grip', q: GRIP_Q, f: 'grip', e: 's' }],
    tick: ticking((g, c, t, dt) => {
      const D = g.userData, k = 1 - cl((t - 0.23) / 0.08, 0, 1); D.o.scale.set(0.4 + 0.6 * k, Math.max(0.01, k), 0.4 + 0.6 * k); D.o.visible = k > 0.02; if (t < 0.2) crumble(g, 0.05, dt); else if (t < 0.5) every(g, 'c', 0.03, dt, () => D.cr.put(_w.copy(g.parent.position).add(_m.set(rnd(-0.03, 0.03), -0.02, rnd(-0.12, -0.05))), rnd(-0.05, 0.05), 0, rnd(-0.05, 0.05), 0.45, rnd(0.0014, 0.003), 8));
      if (t >= 0.25 && t - dt < 0.25) for (let i = 0; i < 16; i++) { const a = rnd(0, TAU); D.cr.put(_w.copy(g.parent.position).add(_m.set(0, 0.03, -0.085)), Math.cos(a) * rnd(0.15, 0.6), rnd(0.2, 0.9), Math.sin(a) * rnd(0.15, 0.6), rnd(0.3, 0.55), rnd(0.002, 0.0055), 8); }
    }),
    body: [{ t: 0, d: 0.012, f: 0.008 }, { t: 0.08, d: 0.024, p: -0.008 }, { t: 0.27, p: 0.012, f: 0.018 }, { t: 0.5, p: 0.008, f: 0.014, s: 0.0012 }, { t: 0.64, d: 0.02, p: -0.012 }, { t: 0.98 }], jolt: [[0.27, 0.06]], snd: [[0, 'cl', 0.8], [0.1, 'sw', 0.18, 0.1], [0.25, 'cl', 1.5]] }));

  // ================================================ 隕石落とし
  // a stone fallen from the sky, still hot in its cracks, borne up on the raised hand
  const star = thing((g, air) => {
    const D = g.userData, S = G.GFX.shotGeo ? G.GFX.shotGeo('bigfire') : null, X = G.GFX.Geo, ic = G.Props.PG.ico.attributes.position, seen = {}, bits0 = [];
    for (let i = 0; i < ic.count; i++) { const x = ic.getX(i), y = ic.getY(i), z = ic.getZ(i), k = x.toFixed(2) + y.toFixed(2) + z.toFixed(2); if (seen[k]) continue; seen[k] = 1; const s = S ? 0.041 + 0.006 * Math.sin(i * 7) : 0.022, d = 0.0285 + 0.003 * Math.sin(i * 13); bits0.push(X.xf((S ? S[0].g : G.Props.PG.dode).clone(), [x * d, y * d * 0.92, z * d], [i * 1.7, i * 2.9, i], s)); }
    const rk = G.GFX.tex ? G.GFX.tex('rock') : null; D.M = new THREE.MeshBasicMaterial({ color: 0xffffff, map: rk ? rk.map : null, toneMapped: false }); D.o = new THREE.Group(); const heart = new THREE.Mesh(G.Props.PG.sph, D.M); heart.scale.setScalar(0.035); D.o.add(new THREE.Mesh(X.merge(bits0), M.star()), heart); D.o.position.set(0.004, -0.07, -0.085); g.add(D.o);
    D.spk = bits(26, G.Props.PG.dode, M.spark()); D.smk = cards(5, false); air.add(D.smk, D.spk);
  });
  const sear = (g, k, dt) => { const D = g.userData, c = toArm(D.o, 0, 0, 0); const b = (0.8 + 0.14 * Math.sin(G.game.time * 5.3) + 0.08 * Math.sin(G.game.time * 13.7)) * k; D.M.color.setRGB(2.4 * b, 0.42 * b * Math.sqrt(k), 0.04 * b * k);
    every(g, 'e', 0.13 / k, dt, () => { const v = up(rnd(0.1, 0.3), 0.07); D.spk.put(c.clone().add(_m.set(rnd(-0.03, 0.03), rnd(0, 0.04), rnd(-0.03, 0.03))), v.x, v.y, v.z, rnd(0.35, 0.8), rnd(0.0008, 0.0015), -0.35); });
    every(g, 's', 0.26, dt, () => D.smk.put(c.clone().addScaledVector(_g, -0.04), { v: up(0.13, 0.02), life: 1.0, s0: 0.05, s1: 0.13, a: 0.26, c0: SOOT })); };
  aim('meteor_aim', { take: 0.3, prop: star, a: { p: [0.235, -0.085, -0.43], q: [0.55, 0.05, 2.75], f: HEAP }, sway: 0.005, shake: [0.0014, 0.0014, 0.0014],
    tick: ticking((g, c, t, dt) => { g.userData.o.visible = t > 0.12; if (t > 0.12) sear(g, 1, dt); }), body: { a: { d: -0.004, p: 0.008, y: 0.012 } } });
  // (raised to the full of the arm, held there against what it draws, and wrenched down into a fist, the stone going to sparks in it)
  go('meteor_go', () => ({ dur: 1.1, hit: 0.1, prop: star, main: [{ t: 0, p: [0.235, -0.085, -0.43], q: [0.55, 0.05, 2.75], f: HEAP }, { t: 0.13, p: [0.255, 0.075, -0.36], q: [0.35, 0.1, 2.75], f: HEAP, e: 'o', el: [0.46, -0.2, 0] }, { t: 0.3, p: [0.257, 0.082, -0.357], e: 's', s: 0.002, el: [0.46, -0.2, 0] }, { t: 0.46, p: [0.255, 0.085, -0.36], q: [0.3, 0.1, 2.4], f: 'claw', e: 'l', s: 0.004, el: [0.46, -0.2, 0] },
    { t: 0.6, p: [0.155, -0.18, -0.5], q: [0.55, 0.1, -1.3], f: 'fist', e: 'i', el: [0.42, -0.3, -0.12] }, { t: 0.68, p: [0.157, -0.175, -0.495], e: 'o', s: 0.002, el: [0.42, -0.3, -0.12] }, { t: 1.1, p: 'grip', q: GRIP_Q, f: 'grip', e: 's' }],
    tick: ticking((g, c, t, dt) => { const D = g.userData; D.o.visible = t < 0.47; if (t < 0.47) sear(g, 1 + 1.4 * cl(t / 0.4, 0, 1), dt); if (t >= 0.47 && t - dt < 0.47) { const q = toArm(D.o, 0, 0, 0); for (let i = 0; i < 24; i++) D.spk.put(q, rnd(-0.7, 0.5), rnd(-0.5, 0.6), rnd(-0.7, 0.4), rnd(0.25, 0.7), rnd(0.001, 0.0026), 2.4); } }),
    body: [{ t: 0, p: 0.008, d: -0.004 }, { t: 0.15, p: 0.035, d: -0.012 }, { t: 0.46, p: 0.045, d: -0.014, s: 0.0012 }, { t: 0.62, p: -0.035, d: 0.022, f: 0.02 }, { t: 0.78, p: -0.015, d: 0.01 }, { t: 1.1 }], jolt: [[0.6, 0.08]], snd: [[0, 'cl', 1], [0.03, 'sw', 0.16, 0.12], [0.54, 'sw', 0.3, 0.12]] }));

  // ================================================ 癒しの泉
  // water taken up in both hands and carried to where it is to be let run
  const water = thing((g, air) => {
    const D = g.userData, q = G.Props.PG.sph.clone(), p = q.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) * 0.12); q.computeVertexNormals();
    D.o = new THREE.Mesh(q, mk('a_pool', { color: 0x6f8a90, roughness: 0.02, transparent: true, opacity: 0.6, emissive: 0x0c1a1c, emissiveIntensity: 0.8 })); air.add(D.o); D.drop = bits(30, G.vfx.geo.sph, mk('a_drop', { color: 0x8ea6ac, roughness: 0.05, transparent: true, opacity: 0.85 })); air.add(D.drop);
  });
  const PQ = [0.12, -0.2, 2.55], CP = [0.027, -0.21, -0.5], CEL = [0.3, -0.42, -0.2];
  const cupped = (g, k) => { const D = g.userData, h = g.parent.position; D.o.visible = k > 0.02; D.o.position.set(0, h.y + 0.044, h.z - 0.092); D.o.scale.set(0.064 * k, 0.03 * k, 0.05 * k); D.o.rotation.set(P().pitch || 0, 0, 0); };
  aim('healaura_aim', { take: 0.32, prop: water, a: { p: CP, q: PQ, f: CUP, el: CEL }, start: { p: [0.14, -0.5, -0.32], q: [0.1, -0.1, 2.85], f: 'relax', el: [0.36, -0.5, 0] }, from: { p: [0.032, -0.35, -0.46], q: [0.05, -0.2, 2.6], f: CUP, el: CEL }, off: true, sway: 0.005,
    tick: ticking((g, c, t, dt) => { cupped(g, cl((t - 0.1) / 0.18, 0, 1)); const D = g.userData; if (t > 0.3) every(g, 'd', 0.3, dt, () => D.drop.put(_w.copy(D.o.position).add(_m.set(rnd(-0.02, 0.02), -0.05, rnd(-0.02, 0.03))), 0, 0, 0, 0.45, rnd(0.0022, 0.0036), 8)); }), body: { a: { d: 0.02, p: -0.01 } } });
  // (put out ahead and opened, the water running away over the fingers)
  go('healaura_go', () => {
    const k = (d) => [{ t: 0, p: CP, q: PQ, f: CUP }, { t: 0.07 + d, p: [0.027, -0.23, -0.47], q: [0.2, -0.2, 2.55], f: CUP, e: 'o', el: CEL }, { t: 0.22 + d, p: [0.029, -0.165, -0.56], q: [-0.02, -0.2, 2.65], f: CUP, e: 'i', el: CEL }, { t: 0.36 + d, p: [0.16, -0.185, -0.56], q: [0.12, 0.05, 2.7], f: 'splay', e: 'o', el: [0.4, -0.38, -0.2] },
      { t: 0.58 + d, p: [0.2, -0.205, -0.54], q: [0.12, 0.1, 2.75], f: 'relax', e: 's', el: [0.4, -0.38, -0.2] }, { t: 0.92, p: 'rest', q: REST_Q, f: 'rest', e: 'i' }];
    return { dur: 0.92, hit: 0.1, both: true, prop: water, main: k(0), off: k(0.01),
      tick: ticking((g, c, t, dt) => { const D = g.userData, e = cl((t - 0.17) / 0.09, 0, 1); cupped(g, 1 - e); if (t > 0.16 && t < 0.32) every(g, 'd', 0.006, dt, () => D.drop.put(_w.copy(D.o.position).add(_m.set(rnd(-0.04, 0.04), 0, rnd(-0.05, 0))), rnd(-0.25, 0.25), rnd(0.1, 0.6), rnd(-1.6, -0.7), rnd(0.3, 0.5), rnd(0.002, 0.0048), 8)); }),
      body: [{ t: 0, d: 0.02, p: -0.01 }, { t: 0.08, d: 0.026, p: -0.014 }, { t: 0.26, f: 0.03, d: 0.012 }, { t: 0.5, f: 0.014 }, { t: 0.92 }], jolt: [], snd: [[0, 'cl', 0.8], [0.14, 'sw', 0.12, 0.18], [0.4, 'cl', 0.6]] };
  });

  // ================================================ 流星群
  // both hands held up to the sky, feeling for what is up there; its first sparks and ash come down to them
  const sky = thing((g, air) => { const D = g.userData; D.spk = bits(34, G.Props.PG.dode, M.spark()); D.ash = bits(12, G.Props.PG.dode, mk('a_ash', { color: 0x54504a, roughness: 1 })); air.add(D.spk, D.ash); });
  const fall = (g, s, dt) => { const D = g.userData, h = g.parent.position;
    every(g, 'e', s, dt, () => { const x = Math.random() < 0.5 ? 1 : -1, to = _w.set((h.x + rnd(-0.05, 0.03)) * x, h.y + rnd(-0.02, 0.1), h.z - 0.03), p = new V3(to.x + rnd(-0.1, 0.1) + 0.05, 0.3, to.z + rnd(-0.1, 0.04)), T = rnd(0.4, 0.7); D.spk.put(p, (to.x - p.x) / T, (to.y - p.y) / T, (to.z - p.z) / T, T * rnd(0.9, 1.15), rnd(0.0009, 0.0021), 0.3); });
    every(g, 'a', 0.16, dt, () => D.ash.put(_w.set(rnd(-0.34, 0.34), 0.24, rnd(-0.5, -0.36)), rnd(-0.03, 0.03), -0.05, 0, 1.6, rnd(0.0009, 0.0017), 0.22)); };
  const MP = [0.285, -0.055, -0.43], MQ = [1.25, -0.25, -0.4], MEL = [0.46, -0.36, -0.1], LOW = [0.2, -0.38, -0.27], LOWQ = [0.6, 0.05, -0.6], UPK = { p: [0.31, -0.27, -0.34], q: [1.0, -0.2, -0.4], f: 'relax', el: [0.46, -0.44, -0.05] };
  aim('ult_meteor_aim', { take: 0.34, prop: sky, a: { p: MP, q: MQ, f: 'clawOpen', el: MEL }, start: { p: LOW, q: LOWQ, f: 'relax' }, from: UPK, off: { start: { p: LOW, q: LOWQ, f: 'relax' }, from: UPK }, shake: [0.0016, 0.0016, 0.0016], sway: 0.007, tick: ticking((g, c, t, dt) => { if (t > 0.25) fall(g, 0.045, dt); }), body: { a: { p: 0.012, d: -0.01 } } });
  go('ult_meteor_go', () => {
    const k = (d) => [{ t: 0, p: MP, q: MQ, f: 'clawOpen' }, { t: 0.2 + d, p: [0.285, 0.05, -0.4], q: [1.3, -0.25, -0.35], f: 'splay', e: 'o', el: MEL }, { t: 0.36 + d, p: [0.283, 0.045, -0.4], q: CA.FIST_Q || [1.3, 0.3, -0.2], f: 'fist', e: 'i', on: true, el: MEL }, { t: 0.72, p: [0.285, 0.062, -0.39], e: 's', s: 0.003, el: MEL }, { t: 0.88, p: [0.26, 0.03, -0.4], q: CA.FIST_Q || [1.3, 0.3, -0.2], e: 'i' },
      { t: 0.95, p: [0.2, -0.17, -0.45], q: [-0.29, 0, -0.74], e: 'l', on: true }, { t: 1.02, p: [0.2, -0.175, -0.448], e: 'b', s: 0.003 }, { t: 1.2, p: [0.202, -0.177, -0.447], e: 'l', s: 0.0015 }, { t: 1.5, p: 'rest', q: REST_Q, f: 'rest', e: 's' }];
    return { dur: 1.5, hit: 0.95, both: true, prop: sky, main: k(0), off: k(0.02),
      tick: ticking((g, c, t, dt) => { const D = g.userData, h = g.parent.position; if (t < 0.7) fall(g, 0.018, dt); if (t > 0.88 && t < 1.0) every(g, 'x', 0.008, dt, () => D.spk.put(_w.set(h.x * (Math.random() < 0.5 ? 1 : -1), h.y + 0.02, h.z - 0.05), rnd(-0.4, 0.4), rnd(0.2, 1.0), rnd(-0.5, 0.1), rnd(0.25, 0.6), rnd(0.001, 0.0022), 3)); }),
      body: [{ t: 0, p: 0.012, d: -0.01 }, { t: 0.25, p: 0.075, d: -0.015 }, { t: 0.72, p: 0.085, d: -0.02, s: 0.0008 }, { t: 0.97, p: -0.09, d: 0.065, f: 0.04 }, { t: 1.15, p: -0.07, d: 0.055, f: 0.03 }, { t: 1.5 }],
      jolt: [[0.36, 0.05], [0.95, 0.2]], snd: [[0, 'cl', 1], [0.05, 'sw', 0.14, 0.16], [0.34, 'cl', 1.4], [0.8, 'sw', 0.42, 0.22]] };
  });

  // ================================================ 重力崩壊
  // a hole held between the two hands: black, dust going round it in a tilted ring and falling in, the hands dragged at by it
  const hole = thing((g, air) => {
    const D = g.userData, W = G.vfx, PG = G.Props.PG; D.c = new THREE.Group(); air.add(D.c);
    D.core = new THREE.Mesh(W.geo.sph, new THREE.MeshBasicMaterial({ color: 0x020203 })); D.rim = new THREE.Mesh(W.geo.sph, W.shellMat(0x5c4c78, 0xb0a4c4, 'rim')); D.c.add(D.core, D.rim);
    D.disc = new THREE.Group(); D.disc.rotation.set(0.42, 0, 0.2); D.c.add(D.disc);
    const rg = new THREE.RingGeometry(0.036, 0.085, 48, 3), u = rg.attributes.uv, p = rg.attributes.position; for (let i = 0; i < u.count; i++) { const r = (Math.hypot(p.getX(i), p.getY(i)) - 0.036) / 0.049, a = Math.atan2(p.getY(i), p.getX(i)); u.setXY(i, 0.25 + Math.cos(a) * (0.06 + 0.17 * r), 0.25 + Math.sin(a) * (0.06 + 0.17 * r)); } rg.rotateX(-Math.PI / 2);
    D.veil = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: G.Tex.spr.smoke, color: 0x6e6152, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide })); D.disc.add(D.veil);
    const st = mk('bit', { color: 0x5c5650, roughness: 0.9 }); D.g = []; for (let i = 0; i < 20; i++) { const b = new THREE.Mesh(PG.dode, st); D.disc.add(b); D.g.push({ b, a: i * 2.399, r: 0.04 + 0.06 * ((i * 7) % 20) / 20, s: 0.0014 + 0.0026 * ((i * 11) % 20) / 20 }); }
  });
  const well = (g, k, dt) => { const D = g.userData, h = g.parent.position, t = G.game.time; D.c.visible = k > 0.02; D.c.position.set(0, h.y + 0.014, h.z - 0.09); const w = k * (1 + 0.035 * Math.sin(t * 9) + 0.02 * Math.sin(t * 23)); D.c.scale.setScalar(Math.max(0.001, w)); D.core.scale.setScalar(0.03); D.rim.scale.setScalar(0.034); const u = D.rim.material.uniforms; if (u && u.uA) u.uA.value = 0.75; D.veil.rotation.y -= dt * 5;
    for (const q of D.g) { q.r -= dt * (0.018 + 0.0007 / q.r); if (q.r < 0.028) q.r = rnd(0.085, 0.11); q.a -= dt * (0.32 / q.r); q.b.position.set(Math.cos(q.a) * q.r, 0.004 * Math.sin(q.a * 2 + q.s * 900), Math.sin(q.a) * q.r); q.b.rotation.set(q.a * 2, q.a, 0); q.b.scale.setScalar(q.s * Math.min(1, (0.115 - q.r) / 0.02)); } };
  const BP = [0.148, -0.155, -0.47], BQ = [0.12, 0.42, -1.35], BEL = [0.34, -0.32, -0.18];
  aim('ult_blackhole_aim', { take: 0.32, prop: hole, a: { p: BP, q: BQ, f: 'clawOpen', el: BEL }, start: { p: LOW, q: LOWQ, f: 'relax' }, from: { p: [0.2, -0.27, -0.4], q: [0.2, 0.2, -1.2], f: 'relax', el: BEL }, off: { start: { p: LOW, q: LOWQ, f: 'relax' }, from: { p: [0.2, -0.27, -0.4], q: [0.2, 0.2, -1.2], f: 'relax', el: BEL } }, shake: [0.0022, 0.0022, 0.0022], sway: 0.005,
    tick: ticking((g, c, t, dt) => well(g, cl((t - 0.14) / 0.3, 0, 1), dt)), body: { a: { f: 0.02, d: 0.014 } } });
  go('ult_blackhole_go', () => {
    const EL = [0.25, -0.2, -0.26], k = (d, w) => [{ t: 0, p: BP, q: BQ, f: 'clawOpen' }, { t: 0.13 + d, p: [0.08, -0.15, -0.465], q: [-0.05, 0.58, -0.4], f: 'claw', e: 'i', el: EL }, { t: 0.24 + d, p: [0.073, -0.152, -0.458], q: [-0.12, 0.64, 0.07], f: 'fist', e: 's', el: EL }, { t: 0.56, p: [0.07, -0.155, -0.455], q: w > 0 ? [-0.5, 0.58, 0.0] : [0.35, 0.58, 0.03], e: 's', s: 0.002, el: EL },
      { t: 0.66, p: [0.068, -0.158, -0.45], q: w > 0 ? [-0.79, 0.53, -0.07] : [0.54, 0.52, 0.0], e: 'i', el: EL }, { t: 0.74, e: 'b', s: 0.004, el: EL }, { t: 0.96, p: [0.17, -0.2, -0.42], q: [0.2, 0, -0.3], f: 'relax', e: 'o' }, { t: 1.4, p: 'rest', q: REST_Q, f: 'rest', e: 's' }];
    return { dur: 1.4, hit: 0.13, both: true, prop: hole, main: k(0, 1), off: k(0.012, -1), tick: ticking((g, c, t, dt) => well(g, 1 - cl((t - 0.02) / 0.17, 0, 1), dt)),
      body: [{ t: 0, f: 0.02, d: 0.014 }, { t: 0.14, f: 0.03 }, { t: 0.58, f: 0.035, r: -0.02, d: 0.015, s: 0.002 }, { t: 0.68, f: 0.03, r: -0.025, d: 0.028, p: -0.02 }, { t: 0.96, f: -0.01 }, { t: 1.4 }], jolt: [[0.14, 0.05], [0.66, 0.14]], snd: [[0, 'cl', 1], [0.31, 'cl', 1.2], [0.64, 'cl', 1.6], [0.9, 'sw', 0.22, 0.18]] };
  });

  // ================================================ 結界
  // the hands laid together, a string of dark wooden beads and an iron tag hung over them
  const beads = thing((g, air) => {
    const D = g.userData, X = G.GFX.Geo, PG = G.Props.PG, bs = [], N = 30, at = (i) => { const a = i / N * TAU; return [Math.sin(a) * 0.026 * (1 + 0.35 * Math.cos(a)), -0.082 + Math.cos(a) * 0.082, Math.sin(a * 2) * 0.004]; };
    for (let i = 0; i < N; i++) { const s = i % 10 === 5 ? 0.0072 : 0.0052, q = PG.sph.clone(); q.scale(s, s, s); q.translate(...at(i)); bs.push(q); }
    const cord = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(N)].map((_, i) => new V3(...at(i))), true), 60, 0.0011, 4, true);
    const tag = [X.xf(new THREE.BoxGeometry(0.013, 0.03, 0.0022), [0, -0.19, 0]), X.xf(new THREE.TorusGeometry(0.0042, 0.001, 5, 12), [0, -0.171, 0])];
    D.o = new THREE.Group(); D.o.add(new THREE.Mesh(X.merge(bs), mk('a_bead', { color: 0x46281a, roughness: 0.32 })), new THREE.Mesh(cord, M.cord()), new THREE.Mesh(X.merge(tag), M.iron())); air.add(D.o);
  });
  // (hung at the root of the thumb: it swings after the hand)
  const hang = (g, dt) => { const D = g.userData, a = toArm(g, -0.012, -0.004, -0.062, _w); if (D.t0) { D.s = new V3(); D.v = new V3(); D.p = a.clone(); } const n = Math.ceil(dt / 0.012), s = dt / Math.max(1, n); if (dt) _m.copy(a).sub(D.p).divideScalar(dt); D.p.copy(a);
    for (let i = 0; i < n; i++) { D.v.x += (-_m.x * 5 - D.s.x * 58 - D.v.x * 3) * s; D.v.z += (-_m.z * 5 - D.s.z * 58 - D.v.z * 3) * s; D.s.x += D.v.x * s; D.s.z += D.v.z * s; }
    D.o.position.copy(a); D.o.quaternion.setFromUnitVectors(_u.set(0, -1, 0), new V3(cl(D.s.x, -0.8, 0.8), 0, cl(D.s.z, -0.8, 0.8)).add(_g).normalize()); };
  const YP = [0.028, -0.185, -0.52], YQ = [0.75, 0, -1.57], DO = [0.3, -0.3, -0.07], LQ = [0.9, 0.1, -1.2];
  aim('ult_sanctuary_aim', { take: 0.3, prop: beads, a: { p: YP, q: YQ, f: 'pray' }, start: { p: LOW, q: LQ, f: 'relax' }, from: { p: [0.09, -0.3, -0.44], q: [0.8, 0.05, -1.45], f: 'flat' }, off: { start: { p: LOW, q: LQ, f: 'relax' }, from: { p: [0.09, -0.3, -0.44], q: [0.8, 0.05, -1.45], f: 'flat' } }, sway: 0.004, shake: [0.0005, 0.0005, 0.0005],
    tick: ticking((g, c, t, dt) => hang(g, dt)), body: { a: { d: 0.02, p: -0.012 } } });
  go('ult_sanctuary_go', () => {
    const k = (d) => [{ t: 0, p: YP, q: YQ, f: 'pray' }, { t: 0.08 + d, p: [0.028, -0.175, -0.505], q: [0.95, 0, -1.57], f: 'pray', e: 'o' }, { t: 0.26 + d, p: [0.1, -0.16, -0.5], q: [0.3, -0.25, -0.5], f: 'flat', e: 's' }, { t: 0.48 + d, p: [0.22, -0.185, -0.5], q: DO, f: 'splay', e: 'i' }, { t: 0.7, p: [0.245, -0.19, -0.49], e: 'l', s: 0.0006 }, { t: 1.05, p: 'rest', q: REST_Q, f: 'rest', e: 's' }];
    return { dur: 1.05, hit: 0.1, both: true, prop: beads, main: k(0), off: k(0.006), tick: ticking((g, c, t, dt) => hang(g, dt)),
      body: [{ t: 0, d: 0.02, p: -0.012 }, { t: 0.1, d: 0.022, p: -0.02 }, { t: 0.48, d: 0.045, p: -0.06 }, { t: 0.7, d: 0.045, p: -0.06 }, { t: 1.05 }], jolt: [[0.46, 0.05]], snd: [[0, 'cl', 1], [0.02, 'cp', 0.4], [0.2, 'sw', 0.15, 0.26]] };
  });

  // ---------------- their entries ----------------
  const MINE = ['firestorm', 'toxic', 'sk_acid', 'arrowrain', 'whirlpool', 'grasp', 'meteor', 'healaura', 'ult_meteor', 'ult_blackhole', 'ult_sanctuary'];
  // how much wider than its number a blast reaches (爆発範囲)
  const wide = () => 1 + (P().stats.explosionRadius || 0);
  // the edge of several circles taken together ([[x, z, r], ...]): of each, the parts of it that lie in none of the others, run out to where they meet
  function outline(L, y) {
    const out = [], pt = (c, a) => [c[0] + Math.cos(a) * c[2], c[1] + Math.sin(a) * c[2]], n = Math.max(24, Math.round(210 / Math.sqrt(L.length + 1)));
    L.forEach((c, i) => {
      const free = (a) => { const q = pt(c, a); return !L.some((d, j) => j !== i && (Math.hypot(q[0] - d[0], q[1] - d[1]) < d[2] - 1e-3 || (j < i && Math.hypot(c[0] - d[0], c[1] - d[1]) < 1e-3))); };
      const st = TAU / n, on = []; for (let k = 0; k < n; k++) on.push(free(k * st));
      if (on.every((q) => q)) return out.push({ pts: on.map((_, k) => pt(c, k * st)), y, closed: true });
      const meet = (a, b) => { for (let k = 0; k < 7; k++) { const m = (a + b) / 2; if (free(m)) a = m; else b = m; } return a; };
      for (let k = 0; k < n; k++) {
        if (!on[k] || on[(k + n - 1) % n]) continue;
        const pts = [pt(c, meet(k * st, (k - 1) * st))]; let q = k; for (; on[q % n]; q++) pts.push(pt(c, q * st)); pts.push(pt(c, meet((q - 1) * st, q * st))); out.push({ pts, y, closed: false });
      }
    });
    return out;
  }
  // the way a stone from the sky comes, over the floor: three barbs from the ring in to its middle, on the side it comes from
  const barbs = (c, r) => { const f = [-0.8, 0.6], s = [-0.6, -0.8], o = []; for (let i = 0; i < 3; i++) { const d = r * (0.3 + i * 0.22), w = Math.min(0.75, r * 0.11), x = c.x - f[0] * d, z = c.z - f[1] * d; o.push({ pts: [[x - f[0] * w + s[0] * w, z - f[1] * w + s[1] * w], [x, z], [x - f[0] * w - s[0] * w, z - f[1] * w - s[1] * w]], y: c.y, closed: false, fade: 0, w: 0.12, k: 1 - i * 0.24 }); } return o; };
  // near you, HEAL_REACH m off at the most; round your own feet where it goes with you (巡る泉, 聖者の歩み)
  const beside = (sk) => { const r = pOf(sk).r; if (A.skm(sk.id).x_follow) return Object.assign(SC.ringAt(P().pos.clone(), r), { noCross: true }); const q = SC.nearAt(A.HEAL_REACH), o = SC.ringAt(q.p, r); o.ok = q.ok; return o; };
  const NEAR = () => `${A.HEAL_REACH}mまでの場所を指定`;
  SC.set({
    // (火種: a smaller fire at your own feet as well)
    firestorm: { k: 'place', go: 'firestorm_go', spot: (sk) => { const o = zone(40)(sk), p = P(); if (A.skm(sk.id).x_twin) o.loops.push({ pts: SC.ringPts(p.pos.x, p.pos.z, pOf(sk).r * 0.6), y: p.pos.y, closed: true, fade: 0.4, k: 0.7 }); return o; } },
    toxic: { k: 'place', go: 'toxic_go', spot: zone(40) },
    sk_acid: { k: 'place', go: 'sk_acid_go', spot: spot(45, (sk) => pOf(sk).r + 2 * (A.skm(sk.id).x_wide || 0)) },
    arrowrain: { k: 'place', go: 'arrowrain_go', spot: zone(45) },
    whirlpool: { k: 'place', go: 'whirlpool_go', spot: spot(40, (sk) => pOf(sk).r * (A.skm(sk.id).x_wide ? 1.3 : 1)) },
    grasp: { k: 'place', go: 'grasp_go', spot: zone(40) },
    // (its blast, the way it falls, and with 隕石雨 the three smaller ones beside it)
    meteor: { k: 'place', go: 'meteor_go', spot: (sk) => {
      const p = pOf(sk), w = wide(), o = spot(50, () => p.r * w)(sk), c = o.at; o.loops.push(...barbs(c, o.r));
      if (A.skm(sk.id).x_shower) for (const f of A.fallPlan(sk, 3)) o.loops.push({ pts: SC.ringPts(c.x + f[0] * p.r, c.z + f[1] * p.r, p.r * 0.6 * w, 30), y: c.y, closed: true, fade: 0, w: 0.06, k: 0.7 });
      return o;
    } },
    healaura: { k: 'place', go: 'healaura_go', spot: beside, say: NEAR },
    // (every place a stone will land, a small ring there, and the edge of all their blasts together)
    ult_meteor: { k: 'place', go: 'ult_meteor_go', spot: (sk) => {
      const p = pOf(sk), q = SC.aimAt(60), c = q.p, r = p.r * wide(), L = [[c.x, c.z, r]].concat(A.fallPlan(sk, p.n + (A.skm(sk.id).x_more ? 5 : 0) - 1).map((f) => [c.x + f[0] * p.r, c.z + f[1] * p.r, r]));
      return { ok: q.ok, at: c, r, loops: outline(L, c.y), marks: L.slice(1).map((m) => [m[0], m[1], 0.6]) };
    } },
    // (as far as it draws them in; within it, as far as it bursts)
    ult_blackhole: { k: 'place', go: 'ult_blackhole_go', spot: SC.H.well(45, () => 0.75) },
    ult_sanctuary: { k: 'place', go: 'ult_sanctuary_go', spot: beside, say: NEAR },
  });
  CA.table(Object.fromEntries(Object.keys(SC.T).filter((id) => MINE.includes(id)).flatMap((id) => [[id + '_aim', { m: id + '_aim' }], [id + '_go', { m: id + '_go' }]])));
})();
