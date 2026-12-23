'use strict';
// The ways of the skills and ultimates held to gather: what flies or strikes at the aim.
// Their entries (skillcast.js SC.T) and the arms while they are in hand (castanim_hold.js CH.move), each skill's together.
(function () {
  const SC = G.SkillCast, CH = G.CastHold, CA = G.CastAnim, KIT = CA.KIT, A = G.abilities, C = G.combat, U = G.U, V = U.V, R = SC.R;
  const { pOf, spot, zone, level } = SC.H, { fist, gather, mk, quiet } = CH;
  const P = () => G.player;
  const V3 = THREE.Vector3, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const hsh = (i, s) => { const n = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return n - Math.floor(n); };
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ================================================ what these holds are made with
  // The arm that does the motion and the other one; a point of the hand's own space (the wrist at the origin, the fingers to -z) or of the
  // forearm's (the glove's cuff at the origin, the elbow to +z) put into the view's (the eye at the origin, -z ahead)
  const armOf = (c, rig) => (c.side < 0 ? rig.L : rig.R), otherOf = (c, rig) => (c.side < 0 ? rig.R : rig.L);
  const put = (o, a, v) => { v.applyQuaternion(o.quaternion).add(o.position); v.x *= a.side; return v; };
  const fromHand = (a, v) => put(a.hand, a, v), fromFore = (a, v) => put(a.fore, a, v);
  // the tips of the fingers as they are now (thumb, first ... little), in the view's space
  const TIPS = [['thumb-tip', 3], ['index-finger-tip', 7], ['middle-finger-tip', 11], ['ring-finger-tip', 15], ['pinky-finger-tip', 19]], _tips = TIPS.map(() => new V3());
  const _f4 = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], _t4 = [0, 0, 0, 0], _w2 = [0, 0];
  function tipsOf(a) {
    const H = G.GFX.Hand, J = G.HandData.joints, k = a.fk; if (!k) return _tips;
    for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) _f4[i][j] = k[i * 4 + j]; _t4[i] = k[16 + i]; }
    _w2[0] = k[20]; _w2[1] = k[21]; H.solve(_f4, _t4, _w2); H.place();
    for (let i = 0; i < 5; i++) { const b = TIPS[i][1]; fromHand(a, _tips[i].fromArray(J[TIPS[i][0]]).applyQuaternion(H.BQ[b]).add(H.BT[b])); }
    return _tips;
  }
  // A thing held in the hand with a part of it (.view) laid in the view's space wherever the hand goes: the other arm's, what hangs in the air
  function withView(...parts) { const g = new THREE.Group(), w = new THREE.Group(); w.matrixAutoUpdate = false; for (const o of parts) w.add(o); g.add(w); g.userData.view = w; g.userData.u = {}; return g; }
  function layView(c, rig) { const a = armOf(c, rig), w = c.prop.userData.view; a.g.updateMatrix(); a.hand.updateMatrix(); w.matrix.multiplyMatrices(a.g.matrix, a.hand.matrix).invert(); }
  // the time since the last frame of a motion; -1 as it begins anew
  const clock = (u, t) => { const d = u.t === undefined || t < u.t ? -1 : Math.min(0.05, t - u.t); u.t = t; return d; };
  // how far it has come, 0 (the first step) to 2 (the third; FOUR: the fourth, a little past it), each step taken in D s; let go (rel): where it stood
  const FOUR = 2.35;
  const stepK = (g, t, D, rel) => (g.lv > 3 ? 2 + (FOUR - 2) * (rel ? 1 : sm(0, D, t - g.at)) : rel || g.lv < 2 ? g.lv - 1 : g.lv - 2 + sm(0, D, t - g.at));

  // Soft-edged light and smoke: squares facing the eye and lines turned to it, written into one mesh afresh each frame
  const softMats = {};
  function softMat(kind) {
    if (softMats[kind]) return softMats[kind];
    const o = { map: G.Tex.spr[kind === 'smoke' ? 'smoke' : 'soft'], vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false };
    if (kind !== 'smoke') o.blending = THREE.AdditiveBlending;
    return (softMats[kind] = new THREE.MeshBasicMaterial(o));
  }
  const EYE = new V3(), _d = new V3(), _s = new V3(), _l = new V3(), _r = new V3(), _pl = new V3(), _pr = new V3();
  function Soft(kind, n) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 12), col = new Float32Array(n * 16), uv = new Float32Array(n * 8), ix = new Uint16Array(n * 6);
    for (let i = 0; i < n; i++) { const a = i * 4, j = i * 6; ix[j] = a; ix[j + 1] = a + 1; ix[j + 2] = a + 2; ix[j + 3] = a + 2; ix[j + 4] = a + 1; ix[j + 5] = a + 3; }
    const dyn = (a, s) => new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', dyn(pos, 3)); g.setAttribute('color', dyn(col, 4)); g.setAttribute('uv', dyn(uv, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setDrawRange(0, 0);
    const m = new THREE.Mesh(g, softMat(kind)); m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.raycast = () => {}; m.renderOrder = kind === 'smoke' ? 6 : 7;
    let k = 0;
    const vert = (x, y, z, u, v, c, a) => { const i = k++; pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; uv[i * 2] = u; uv[i * 2 + 1] = v; col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2]; col[i * 4 + 3] = a; };
    const S = { m, clear() { k = 0; return S; },
      done() { g.setDrawRange(0, (k / 4) * 6); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.uv.needsUpdate = true; m.visible = k > 0; },
      // a square at p facing down the view, h half its size, turned by a; cell: which of the four pictures of the smoke's sheet
      dot(p, h, c, al, a, cell) {
        if (k / 4 >= n || !(al > 0.002)) return;
        const ca = Math.cos(a || 0) * h, sa = Math.sin(a || 0) * h, u0 = cell === undefined ? 0 : (cell & 1) * 0.5, v0 = cell === undefined ? 0 : (cell >> 1) * 0.5, w = cell === undefined ? 1 : 0.5;
        vert(p.x - ca + sa, p.y - sa - ca, p.z, u0, v0, c, al); vert(p.x + ca + sa, p.y + sa - ca, p.z, u0 + w, v0, c, al); vert(p.x - ca - sa, p.y - sa + ca, p.z, u0, v0 + w, c, al); vert(p.x + ca - sa, p.y + sa + ca, p.z, u0 + w, v0 + w, c, al);
      },
      // a line along the first m points of L, half as wide as w0 at its start and w1 at its end (far: that many times its distance from the eye), a0 to a1 seen
      line(L, m, w0, w1, c, a0, a1, eye, far) {
        const E = eye || EYE;
        for (let i = 0; i < m; i++) {
          _d.subVectors(L[Math.min(m - 1, i + 1)], L[Math.max(0, i - 1)]); _s.subVectors(L[i], E); const dl = far ? _s.length() : 1; _s.cross(_d); const l = _s.length(); if (l > 1e-9) _s.divideScalar(l);
          const u = i / (m - 1), w = (w0 + (w1 - w0) * u) * dl; _l.copy(L[i]).addScaledVector(_s, w); _r.copy(L[i]).addScaledVector(_s, -w);
          if (i && k / 4 < n) { const a = a0 + (a1 - a0) * (i - 1) / (m - 1), b = a0 + (a1 - a0) * u; vert(_pl.x, _pl.y, _pl.z, 0.5, 0, c, a); vert(_pr.x, _pr.y, _pr.z, 0.5, 1, c, a); vert(_l.x, _l.y, _l.z, 0.5, 0, c, b); vert(_r.x, _r.y, _r.z, 0.5, 1, c, b); }
          _pl.copy(_l); _pr.copy(_r);
        }
      } };
    return S;
  }
  const PTS = Array.from({ length: 40 }, () => new V3()), _a = new V3(), _b = new V3(), _c = new V3(), _e = new V3();
  // a crooked channel of light from a to b: struck along another way for every seed. k: how bright, w: half its width
  const VOLT = [1.5, 1.8, 2.6], VOLT_H = [0.3, 0.38, 0.66];
  function bolt(S, a, b, seed, k, w, rough, n) {
    n = Math.round((n || 8) * 1.6); const amp = a.distanceTo(b) * (rough || 0.13), way = (k, u) => { const x = u * 3.999, i = x | 0, h = (j) => (j < 1 || j > 3 ? 0 : hsh(j * 5 + k, seed) - 0.5); return (h(i) + (h(i + 1) - h(i)) * (x - i)) * 1.9; };
    for (let i = 0; i <= n; i++) { const u = i / n, f = i && i < n ? amp : 0; PTS[i].lerpVectors(a, b, u); PTS[i].x += (way(1, u) + (hsh(i * 3 + 1, seed) - 0.5) * 0.75) * f; PTS[i].y += (way(2, u) + (hsh(i * 3 + 2, seed) - 0.5) * 0.75) * f; PTS[i].z += way(3, u) * 0.5 * f; }
    S.line(PTS, n + 1, w * 6, w * 4, VOLT_H, 0.5 * k, 0.3 * k); S.line(PTS, n + 1, w, w * 0.6, VOLT, k, 0.7 * k);
  }
  // small things that live a moment: chips, drops, sparks, breaths of cold (x y z, their way, how long)
  function bits(max) {
    const L = [];
    return { L, add(p, vx, vy, vz, T, h, o) { if (L.length < max) L.push(Object.assign({ p: p.clone(), v: new V3(vx, vy, vz), t: 0, T, h, r: Math.random() * 6.28, c: (Math.random() * 4) | 0 }, o)); },
      step(dt, g) { for (let i = L.length - 1; i >= 0; i--) { const b = L[i]; b.t += dt; if (b.t >= b.T) { L.splice(i, 1); continue; } b.v.y -= (b.g === undefined ? g || 0 : b.g) * dt; b.p.addScaledVector(b.v, dt); } }, clear() { L.length = 0; } };
  }
  const streaks = (S, B, c, w) => { for (const b of B.L) { const u = b.t / b.T; PTS[0].copy(b.p); PTS[1].copy(b.p).addScaledVector(b.v, -0.02); S.line(PTS, 2, w, 0.0002, c, 1 - u, 0); } };
  const puffs = (S, B, c, al) => { for (const b of B.L) { const u = b.t / b.T; S.dot(b.p, b.h * (0.5 + 1.2 * u), c, al * Math.min(1, u * 5) * (1 - u) * (b.k || 1), b.r + u * 0.8, b.c); } };

  // A throw whose hold is still in play as it is let go (CA.hold asks for it by the skill's own name): fn (move as it is) gives the one to play,
  // with what the hold gathered still in the hand until it goes. A short press has the move as it always was
  const heldNow = (id) => { const c = CA.current(); return !!(c && c.id === id + '_ch'); };
  const throwOf = (move, id, fn) => { const m0 = CA.MOVES[move]; CA.move(move, (e) => (heldNow(id) ? fn(m0(e)) : m0(e))); };
  // (a move that takes the hand off the gun first: it is off it already)
  const offGun = (mv) => { mv.main = [{ t: 0, p: 'grip', f: 'grip' }].concat(mv.main.slice(2)); return mv; };

  // ================================================ 氷槍
  // Ice grown along the open left palm, laid out ahead with its point at the aim: a splinter, a blade's length, then a long spear reaching back past
  // the elbow, the rime climbing out of the palm round it and the cold running down off it; the arm drawn back a little further at each step, and driven
  // out from there
  const ice = { o: null };
  const LAY = new V3(0.0, -0.047, -0.07), TILT = -0.07;   // (where along the palm it lies, and how far its point stands off the fingers)
  const HOLDS = { f: [[0.1, 0.24, 0.14, -0.12], [0.12, 0.28, 0.16, -0.01], [0.17, 0.33, 0.18, 0.08], [0.26, 0.38, 0.2, 0.18]], t: [0.02, 0.16, 0.24, 0.4] }, GRIPS = { f: [[0.2, 0.5, 0.3, -0.16], [0.26, 0.62, 0.36, -0.02], [0.34, 0.7, 0.4, 0.1], [0.44, 0.76, 0.42, 0.22]], t: [0.2, 0.36, 0.4, 0.46] };
  function heldIce() {
    if (ice.o) return ice.o;
    const X = G.GFX, VX = G.vfx, IG = X && X.shotGeo ? X.shotGeo('icespear') : null; if (!IG || !VX || !VX.shellMat) return null;
    const body = mk('c_ice', { color: 0x9cb8cc, emissive: 0x1a3046, emissiveIntensity: 0.7, roughness: 0.05, metalness: 0.12, transparent: true, opacity: 0.6, depthWrite: false }), rim = VX.shellMat(0x5c7c94, 0xd0dee8, 'ice');
    const white = mk('c_iceW', { color: 0xdfe9ef, emissive: 0x33434e, roughness: 0.5 });
    const glow = Soft('glow', 60), cold = Soft('smoke', 26), g = withView(glow.m, cold.m), at = new THREE.Group(), sp = new THREE.Group(), rime = new THREE.Group();
    at.position.copy(LAY); at.rotation.x = TILT; at.add(sp, rime);
    for (const [q, m] of [[IG[1].g, white], [IG[0].g, body], [IG[0].g, rim]]) { const o = new THREE.Mesh(q, m); o.position.z = -0.62; sp.add(o); }
    // the rime: small crystals out of the palm on both sides of it, leaning away from it, no two alike
    const list = [];
    for (let j = 0; j < 34; j++) {
      const s = j + 40, an = (hsh(s, 1) - 0.5) * 3.6 + Math.PI / 2, z = 0.055 - 0.135 * hsh(s, 2), h = 0.012 + 0.024 * hsh(s, 3) * (1 - 0.5 * Math.abs(z + 0.015) / 0.07), q = new THREE.ConeGeometry(0.0022 + 0.003 * hsh(s, 4), h, 4);
      const w = new V3(Math.cos(an), Math.sin(an) * 0.35 - 0.25, (hsh(s, 5) - 0.5) * 1.1).normalize(), r = 0.013;
      q.translate(0, h * 0.42, 0); q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), w)); q.translate(Math.cos(an) * r, 0.019 - 0.004 * hsh(s, 6), z); list.push(q);
    }
    rime.add(new THREE.Mesh(X.Geo && X.Geo.merge ? X.Geo.merge(list) : list[0], white));
    g.add(at); Object.assign(g.userData.u, { sp, rime, glow, cold, chips: bits(26), breath: bits(24) });
    return (ice.o = quiet(g));
  }
  const ICE_Z = [0.15, 0.38, 0.72], ICE_W = [0.15, 0.175, 0.195];
  function iceTick(c, t, rig, rel) {
    if (!c.prop) return;
    const g = gather(t), u = c.prop.userData.u, dt = clock(u, t), k = stepK(g, t, 0.14, rel), i = Math.min(1, Math.floor(k)), f = k - i, up = rel ? 1 : sm(0.1, 0.27, t);
    layView(c, rig); if (dt < 0 && !rel) { u.chips.clear(); u.breath.clear(); u.lv = 1; }
    const a = armOf(c, rig), z = (ICE_Z[i] + (ICE_Z[i + 1] - ICE_Z[i]) * f) * (1 + 0.16 * (rel ? 0 : g.p)) * up, w = (ICE_W[i] + (ICE_W[i + 1] - ICE_W[i]) * f) * (0.4 + 0.6 * up);
    u.sp.scale.set(Math.max(1e-4, w), Math.max(1e-4, w), Math.max(1e-4, z)); u.rime.scale.setScalar(Math.max(1e-4, (0.45 + 0.4 * k) * up));
    // (where its butt and its point are now)
    const on = (zz, v) => fromHand(a, v.set(0, Math.sin(TILT) * -zz * z, Math.cos(TILT) * zz * z).add(LAY));
    on(-1.6, _a); on(0.1, _b);
    if (g.lv > (u.lv || 1) && !rel) { u.lv = g.lv; for (let j = 0; j < 14; j++) { _e.lerpVectors(_b, _a, Math.random()); u.chips.add(_e, rnd(-0.4, 0.4), rnd(-0.1, 0.5), rnd(-0.4, 0.2), rnd(0.2, 0.4), 0, {}); } }
    if (dt > 0) { u.acc = (u.acc || 0) + dt * (10 + 7 * k); while (u.acc > 1) { u.acc -= 1; _e.lerpVectors(_b, _a, Math.random() * 0.8); u.breath.add(_e, rnd(-0.02, 0.02), rnd(-0.1, -0.03), rnd(-0.02, 0.03), rnd(0.6, 1.0), rnd(0.02, 0.035) * (1 + 0.35 * k), { g: 0 }); } u.breath.step(dt); u.chips.step(dt, 2.2); }
    u.cold.clear(); puffs(u.cold, u.breath, [0.5, 0.6, 0.68], 0.1 + 0.035 * k); u.cold.done();
    u.glow.clear(); streaks(u.glow, u.chips, [0.9, 1.2, 1.5], 0.0016); u.glow.dot(_a, 0.012 + 0.008 * k, [0.4, 0.6, 0.8], 0.2 + 0.1 * k); u.glow.done();
  }
  CH.move('icespear_ch', () => ({ take: 0.26, prop: heldIce,
    a: { p: [0.185, -0.225, -0.47], q: [0.13, 0.12, -2.45], f: HOLDS }, b: { p: [0.2, -0.205, -0.425], q: [0.13, 0.11, -2.35], f: GRIPS }, c: { p: [0.22, -0.18, -0.36], q: [0.12, 0.1, -2.25] },
    from: { p: [0.2, -0.36, -0.4], q: [0.1, 0.12, -2.2], f: 'relax' }, shake: [0.0006, 0.0014, 0.0028], sway: 0.003, tick: (q, t, rig) => iceTick(q, t, rig),
    body: { a: { d: 0.012, y: 0.02 }, b: { d: 0.024, y: 0.04, f: -0.012 }, c: { d: 0.042, y: 0.065, f: -0.028, r: 0.01, s: 0.0005 } } }));
  throwOf('sk_dart', 'icespear', (mv) => {
    const r = mv.rel;
    return Object.assign(mv, { relP: [0.11, -0.1, -0.56], prop: heldIce, tick: (c, t, rig) => { if (c.prop) { c.prop.visible = t < r; if (c.prop.visible) iceTick(c, t, rig, true); } }, main: [
      { t: 0, p: [0.25, -0.18, -0.3], q: [0.12, 0.08, -2.2], f: GRIPS }, { t: 0.05, p: [0.25, -0.18, -0.3], q: [0.12, 0.08, -2.2], f: GRIPS, e: 'o' }, { t: r, p: [0.135, -0.155, -0.54], q: [0.16, 0.1, -2.0], f: GRIPS, e: 'i', on: true },
      { t: r + 0.06, p: [0.12, -0.14, -0.555], q: [0.35, 0.15, -1.6], f: 'release', e: 'o' }].concat(mv.main.slice(-2)) });
  });

  // ================================================ 水弾
  // Water drawn in round the open left hand: thin runs of it circling the wrist and the palm, one after another, wound up into a ball that
  // heaves before the palm; the arm laid further out to the side at each step, for the throw across
  const water = { o: null };
  // (a run of water: an arc round z, its head round and thick, thinning out behind it; 1 across from its middle)
  function runGeo() {
    const N = 22, M = 7, ps = [], id = []; for (let i = 0; i <= N; i++) { const u = i / N, a = -u * 3.4, r = 0.088 * Math.pow(1 - u, 0.75) * Math.min(1, Math.sqrt(u / 0.05 + 0.02)) + 0.002, q = 1 + 0.05 * Math.sin(u * 9);
      for (let j = 0; j < M; j++) { const b = j / M * Math.PI * 2; ps.push(Math.cos(a) * (q + Math.cos(b) * r), Math.sin(a) * (q + Math.cos(b) * r), Math.sin(b) * r + 0.07 * Math.sin(u * 5)); if (i < N) { const k = i * M + j, l = i * M + (j + 1) % M; id.push(k, l, k + M, l, l + M, k + M); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); g.setIndex(id); g.computeVertexNormals(); return g;
  }
  function heldWater() {
    if (water.o) return water.o;
    const VX = G.vfx, PG = G.Props && G.Props.PG; if (!VX || !VX.geo || !VX.shellMat || !PG) return null;
    const wm = mk('c_water', { color: 0x5b8296, emissive: 0x0c2430, roughness: 0.04, metalness: 0.05, transparent: true, opacity: 0.72, depthWrite: false }), rim = VX.shellMat(0x2c4a58, 0x8aa4b0, 'energy'), thin = VX.shellMat(0x101c22, 0x4a5a62, 'energy');
    const glow = Soft('glow', 40), g = withView(glow.m), ball = new THREE.Group(), geo = runGeo(), runs = [];
    ball.add(new THREE.Mesh(PG.sph, wm), new THREE.Mesh(VX.geo.sph, rim)); ball.children[1].scale.setScalar(1.12);
    for (let i = 0; i < 6; i++) { const o = new THREE.Group(); o.add(new THREE.Mesh(geo, wm), new THREE.Mesh(geo, thin)); o.userData = { u: i / 6, a: i * 2.1, tx: (hsh(i, 1) - 0.5) * 0.8, ty: (hsh(i, 2) - 0.5) * 0.8, w: 0.85 + 0.4 * hsh(i, 3) }; o.rotation.order = 'YXZ'; runs.push(o); g.add(o); }
    g.add(ball); Object.assign(g.userData.u, { ball, runs, glow, drops: bits(20) });
    return (water.o = quiet(g));
  }
  const WB = [0.017, 0.031, 0.047];
  function waterTick(c, t, rig, rel) {
    if (!c.prop) return;
    const g = gather(t), u = c.prop.userData.u, dt = clock(u, t), k = stepK(g, t, 0.18, rel), i = Math.min(1, Math.floor(k)), f = k - i, up = rel ? 1 : sm(0.1, 0.3, t), a = armOf(c, rig);
    layView(c, rig); if (dt < 0 && !rel) u.drops.clear();
    const r = (WB[i] + (WB[i + 1] - WB[i]) * f) * up * (1 + (rel ? 0 : 0.12 * g.p)), T = t * (1 + 0.5 * k), by = -0.036 - r;
    u.ball.position.set(0.004, by, -0.082); u.ball.scale.set(Math.max(1e-4, r * (1 + 0.09 * Math.sin(T * 9))), Math.max(1e-4, r * (1 + 0.09 * Math.sin(T * 7.3 + 1))), Math.max(1e-4, r * (1 + 0.09 * Math.sin(T * 8.1 + 2.5)))); u.ball.rotation.set(T * 1.3, T * 0.9, 0);
    const n = 2 + 2 * k;
    u.runs.forEach((o, j) => {
      const d = o.userData, on = Math.min(1, Math.max(0, n - j)) * up; o.visible = on > 0.02 && !rel; if (!o.visible) return;
      if (dt > 0) { d.u += dt * (0.85 + 0.35 * k) * d.w; if (d.u >= 1) d.u -= 1; d.a += dt * (7 + 3 * k + 7 * d.u * d.u) * d.w; }
      // (it comes on up the wrist, runs round the palm and is drawn in to the ball)
      const v = d.u, e = sm(0.62, 1, v), s = (0.084 + 0.012 * (j % 3)) * (1 - e) + r * 1.05 * e;
      o.position.set(0.004, -0.012 * (1 - e) + by * e, 0.05 - 0.135 * sm(0, 0.8, v)); o.rotation.set(d.tx * (1 - e), d.ty * (1 - e), d.a); const w = s * Math.min(1, v * 7) * on; o.scale.set(w, w, w * (0.75 + 0.3 * k));
    });
    if (dt > 0) { u.acc = (u.acc || 0) + dt * (8 + 12 * k) * (rel ? 0 : 1); while (u.acc > 1) { u.acc -= 1; fromHand(a, _e.set(0.004, by, -0.082)); _a.set(rnd(-1, 1), rnd(-1, 1), rnd(-0.6, 0.6)).normalize(); _b.copy(_e).addScaledVector(_a, 0.13 + 0.05 * Math.random()); const q = 0.3 + 0.15 * Math.random(); u.drops.add(_b, -_a.x * 0.13 / q, -_a.y * 0.13 / q, -_a.z * 0.13 / q, q, 0, { g: 0 }); } u.drops.step(dt); }
    u.glow.clear(); streaks(u.glow, u.drops, [0.45, 0.7, 0.85], 0.0018); u.glow.done();   // (water: no light of its own)
  }
  CH.move('waterbolt_ch', () => ({ take: 0.26, prop: heldWater,
    a: { p: [0.2, -0.17, -0.48], q: [0.62, 0.05, -1.35], f: 'relax' }, b: { p: [0.215, -0.16, -0.46], q: [0.75, -0.08, -1.2], f: 'hold' }, c: { p: [0.235, -0.15, -0.43], q: [0.9, -0.25, -1.0], f: 'clawOpen' },
    shake: [0.0008, 0.0016, 0.003], sway: 0.005, tick: (c, t, rig) => waterTick(c, t, rig), body: { a: { d: 0.008 }, b: { d: 0.014, y: 0.018 }, c: { d: 0.024, y: 0.04, r: 0.012, f: -0.008, s: 0.0004 } } }));
  throwOf('sk_skim', 'waterbolt', (mv) => Object.assign(mv, { prop: heldWater, tick: (c, t, rig) => { if (c.prop) { c.prop.visible = t < mv.rel; if (c.prop.visible) waterTick(c, t, rig, true); } } }));

  // ================================================ 鉄杭
  // The iron stake itself, set in the fist by a cross-bar with its shaft out between the fingers: held at the hip, then drawn back past the ribs
  // and up to the shoulder, the arm cocked and trembling, the iron ground against the glove until its point is dull red
  const pile = { o: null };
  function heldPile() {
    if (pile.o) return pile.o;
    const X = G.GFX; if (!X || !G.Tex || !G.Tex.spr) return null;
    const ci = X.itemTex ? X.itemTex('castIron') : null, iron = mk('c_stake', Object.assign({ color: 0xa8a49a, roughness: 0.46, metalness: 0.62 }, ci ? { map: ci.map, normalMap: ci.normalMap } : {}));
    const glow = Soft('glow', 60), g = withView(glow.m), st = new THREE.Group();
    // (forged: eight flats, a long point, the head spread by the hammer; and the heat in its point, the same shape drawn over it)
    const q = new THREE.LatheGeometry([[0.0004, 0.7], [0.0065, 0.655], [0.0145, 0.56], [0.0185, 0.44], [0.0195, 0.0], [0.0195, -0.035], [0.027, -0.045], [0.0275, -0.075], [0.0004, -0.08]].map(([x, y]) => new THREE.Vector2(x, y)), 8), hq = q.clone(), n = hq.attributes.position.count, cl = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = sm(0.3, 0.68, hq.attributes.position.getY(i)); cl[i * 3] = 1.7 * v; cl[i * 3 + 1] = 0.42 * v * v; cl[i * 3 + 2] = 0.1 * v * v * v; }
    hq.setAttribute('color', new THREE.BufferAttribute(cl, 3)); const heat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    for (const [k, m, w] of [[q, iron, 1], [hq, heat, 1.03]]) { const s = new THREE.Mesh(k, m); s.rotation.x = -Math.PI / 2; s.scale.set(w, 1, w); s.renderOrder = w > 1 ? 5 : 0; st.add(s); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.0105, 0.135, 8), iron); bar.rotation.set(0, -KIT.SLANT * 0.5, Math.PI / 2, 'YXZ'); st.add(bar);
    for (const x of [-1, 1]) { const k = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.01, 8), iron); k.position.set(Math.cos(KIT.SLANT * 0.5) * 0.068 * x, 0, Math.sin(KIT.SLANT * 0.5) * 0.068 * x); k.rotation.copy(bar.rotation); st.add(k); }
    st.position.set(0.004, -0.05, -0.074); g.add(st); Object.assign(g.userData.u, { st, glow, heat, sparks: bits(40) });
    return (pile.o = quiet(g));
  }
  function pileTick(c, t, rig, rel) {
    if (!c.prop) return;
    const g = gather(t), u = c.prop.userData.u, dt = clock(u, t), k = stepK(g, t, 0.2, rel), a = armOf(c, rig);
    layView(c, rig); if (dt < 0 && !rel) u.sparks.clear();
    // (it shivers in the grip, harder the further it is drawn)
    const j = 0.0004 + 0.0011 * k * k * 0.5; u.st.position.set(0.004 + (Math.random() - 0.5) * j, -0.05 + (Math.random() - 0.5) * j, -0.074 + 0.012 * k);
    const at = (z, v) => fromHand(a, v.set(0.004, -0.05, -0.074 + 0.012 * k + z));
    if (dt > 0) { u.acc = (u.acc || 0) + dt * (k < 0.6 ? 0 : 14 + 34 * (k - 1)); while (u.acc > 1) { u.acc -= 1; at(-0.05 - 0.03 * Math.random(), _e); u.sparks.add(_e, rnd(-0.35, 0.35), rnd(-0.1, 0.55), rnd(-0.1, 0.45), rnd(0.12, 0.3), 0, {}); } u.sparks.step(dt, 3.2); }
    const h = Math.max(0, k - 0.45) / 1.55, fl = 0.92 + 0.08 * Math.sin(t * 31);
    u.glow.clear(); streaks(u.glow, u.sparks, [2.2, 1.1, 0.35], 0.0012);
    u.heat.opacity = 0.95 * h * fl; if (h > 0) { at(-0.6, _e); u.glow.dot(_e.multiplyScalar(0.95), 0.036, [0.9, 0.16, 0.03], 0.2 * h * fl); }
    u.glow.done();
  }
  CH.move('sk_pile_ch', () => ({ take: 0.24, prop: heldPile,
    a: { p: [0.205, -0.25, -0.44], q: [0.12, 0.06, -1.45], f: KIT.gripFist(), el: [0.24, -0.42, -0.14] }, b: { p: [0.225, -0.2, -0.375], q: [0.06, 0.1, -1.4], el: [0.34, -0.36, -0.08] }, c: { p: [0.245, -0.125, -0.31], q: [-0.08, 0.14, -1.25], el: [0.45, -0.2, -0.08] },
    start: { p: [0.24, -0.46, -0.22], q: [0.12, 0.06, -1.45], f: KIT.gripFist() }, from: { p: [0.22, -0.34, -0.34], q: [0.12, 0.06, -1.45], f: KIT.gripFist() }, shake: [0.0006, 0.0018, 0.0036], sway: 0.003, tick: (c, t, rig) => pileTick(c, t, rig),
    body: { a: { d: 0.022, y: 0.015 }, b: { d: 0.034, y: 0.045, f: -0.012 }, c: { d: 0.05, y: 0.08, f: -0.032, r: 0.014, s: 0.0009 } } }));
  throwOf('sk_ram', 'sk_pile', (mv) => {
    const r = mv.rel, F = KIT.gripFist();
    return Object.assign(mv, { prop: heldPile, tick: (c, t, rig) => { if (c.prop) { c.prop.visible = t < r; if (c.prop.visible) pileTick(c, t, rig, true); } }, main: [
      { t: 0, p: [0.265, -0.12, -0.25], q: [-0.08, 0.16, -1.25], f: F, el: [0.47, -0.2, 0.0] }, { t: 0.05, p: [0.265, -0.12, -0.25], q: [-0.08, 0.16, -1.25], e: 'o', el: [0.47, -0.2, 0.0] }].concat(mv.main.slice(2)) });
  });

  // ================================================ 連鎖雷・雷雨・天罰
  // A new way for every bolt some twenty times a second, none in step with another
  const beat = (t, i, hz) => Math.floor(t * (hz || 19) + hsh(i, 7) * 5) + i * 131;

  // ---- 連鎖雷: the left hand held up open before the body, sparks jumping from finger to finger; then over the back of the hand to the wrist; at
  // the last all down the sleeve to the elbow, the fingers drawn into a claw by it
  const arcs = { o: null };
  function heldArcs() { if (arcs.o) return arcs.o; if (!G.Tex || !G.Tex.spr) return null; const glow = Soft('glow', 420), g = withView(glow.m); g.userData.u.glow = glow; return (arcs.o = quiet(g)); }
  const SK = (z, an, up) => _e.set(Math.cos(an) * (0.047 + up), Math.sin(an) * (0.04 + up), z);
  // what crawls over the hand and the arm. k: 0..2 as stepK, b: how bright
  function crawl(S, a, t, k, b) {
    const tp = tipsOf(a).map((q) => q.clone()), n1 = 2 + Math.round(1.5 * k);
    for (let i = 0; i < n1; i++) { const s = beat(t, i), p = Math.floor(hsh(s, 1) * 4), q = p + 1 + (hsh(s, 2) > 0.72 && p < 3 ? 1 : 0); if (hsh(s, 3) < 0.18) continue; bolt(S, tp[p], tp[Math.min(4, q)], s, b * (0.55 + 0.45 * hsh(s, 4)), 0.0011 + 0.0003 * k, 0.2, 7); }
    if (k > 0.05) for (let i = 0; i < 1 + Math.round(1.2 * k); i++) { const s = beat(t, i + 10, 15); if (hsh(s, 3) < 0.15) continue; fromHand(a, _a.set(-0.03 + 0.07 * hsh(s, 5), 0.026, 0.01)); bolt(S, tp[Math.floor(hsh(s, 1) * 5)], _a.clone(), s, b * Math.min(1, k) * 0.8, 0.0012 + 0.0003 * k, 0.14, 9); }
    if (k > 1.05) for (let i = 0; i < 4; i++) {
      const s = beat(t, i + 20, 14), z0 = 0.17 * hsh(s, 1), an = Math.PI * (0.1 + 0.9 * hsh(s, 2)), z1 = Math.min(0.215, z0 + 0.06 + 0.09 * hsh(s, 4)), a1 = an + (hsh(s, 5) - 0.5) * 2.2; if (hsh(s, 3) < 0.12) continue;
      fromFore(a, _a.copy(SK(i === 0 ? -0.04 : z0, an, 0.006))); fromFore(a, _b.copy(SK(z1, a1, 0.006))); bolt(S, _a.clone(), _b.clone(), s, b * (k - 1), 0.0011, 0.16, 9);
    }
    return tp;
  }
  function arcTick(c, t, rig, rel) {
    if (!c.prop) return; layView(c, rig);
    const g = gather(t), u = c.prop.userData.u, k = stepK(g, t, 0.12, rel), a = armOf(c, rig), up = rel ? 1 : sm(0.1, 0.22, t); u.glow.clear();
    const tp = crawl(u.glow, a, t, k, up); _c.copy(tp[1]).add(tp[3]).multiplyScalar(0.5); fromHand(a, _e.set(0.005, -0.04, -0.09)).lerp(_c, 0.4);
    u.glow.dot(_e, 0.075 + 0.022 * k, VOLT_H, (0.035 + 0.03 * k) * up * (0.75 + 0.25 * hsh(beat(t, 3, 24), 1))); u.glow.done();
  }
  CH.move('chain_ch', () => ({ take: 0.22, prop: heldArcs,
    a: { p: [0.165, -0.2, -0.47], q: [0.95, 0.05, -1.1], f: 'relax' }, b: { p: [0.16, -0.17, -0.47], q: [1.0, 0.08, -1.05], f: 'clawOpen' }, c: { p: [0.155, -0.125, -0.47], q: [1.05, 0.1, -1.0], f: { f: [[0.3, 0.85, 0.55, -0.24], [0.3, 0.9, 0.6, -0.03], [0.36, 0.95, 0.62, 0.12], [0.44, 1.0, 0.64, 0.28]], t: [0.1, 0.36, 0.45, 0.5] } },
    shake: [0.0012, 0.0026, 0.0048], sway: 0.003, tick: (c, t, rig) => arcTick(c, t, rig), body: { a: { d: 0.006 }, b: { d: 0.012, f: 0.006, s: 0.0004 }, c: { d: 0.022, f: 0.012, s: 0.0012 } } }));
  throwOf('sk_zap', 'chain', (mv) => { offGun(mv); mv.main[1] = Object.assign({}, mv.main[1], { p: [0.19, -0.17, -0.42] }); return Object.assign(mv, { prop: heldArcs, tick: (c, t, rig) => { if (c.prop) { c.prop.visible = t < 0.3; if (c.prop.visible) arcTick(c, t, rig, true); } } }); });

  // ---- 雷雨: two fingers held up at the edge of the view, a small dark cloud gathering over them: a few rags of it at first, then a mass that
  // turns and flickers within, then black, its lightning running down to the finger tips
  const cloud = { o: null };
  function heldCloud() {
    if (cloud.o) return cloud.o; if (!G.Tex || !G.Tex.spr) return null;
    const glow = Soft('glow', 300), sm1 = Soft('smoke', 40), g = withView(sm1.m, glow.m), L = [];
    for (let i = 0; i < 30; i++) L.push({ a: hsh(i, 1) * 6.28, r: Math.sqrt(hsh(i, 2)), y: hsh(i, 3) - 0.5, h: 0.6 + 0.7 * hsh(i, 4), s: hsh(i, 5) * 6.28, c: i & 3, w: 0.5 + hsh(i, 6) });
    L.sort((p, q) => q.y - p.y); Object.assign(g.userData.u, { glow, sm: sm1, L }); return (cloud.o = quiet(g));
  }
  const _cl = new V3();
  function cloudTick(c, t, rig, rel) {
    if (!c.prop) return; layView(c, rig);
    const g = gather(t), u = c.prop.userData.u, k = stepK(g, t, 0.3, rel !== undefined), a = armOf(c, rig), up = rel === undefined ? sm(0.05, 0.45, t) : 1 - sm(0.1, 0.42, t), tp = tipsOf(a), tip = _b.copy(tp[1]).lerp(tp[2], 0.5);
    // (over the finger tips, not on them, and never lower than the top of the view: the aim stays clear)
    if (rel === undefined || !u.at) { _cl.set(tip.x * 0.8, Math.max(0.215, tip.y + 0.09), tip.z - 0.1); u.at = (u.at || new V3()).copy(_cl); if (t < 0.02) u.fl = 0; } else _cl.copy(u.at);
    const n = Math.round(9 + 10 * k), W = 0.13 + 0.045 * k, S = u.sm.clear(), fl = Math.max(0, 1 - ((t * (1.6 + 1.3 * k)) % 1) * 5) * (hsh(Math.floor(t * (1.6 + 1.3 * k)), 2) < 0.35 + 0.3 * k ? 1 : 0) * (k > 0.3 ? 1 : 0.4);
    for (let i = 0; i < Math.min(30, n); i++) {
      const q = u.L[i], sp = 1 + (1 - up) * 1.6, an = q.a + t * (0.5 + 0.55 * k) * (1.3 - q.r), x = Math.cos(an) * q.r * W * sp, z = Math.sin(an) * q.r * W * 0.45, al = up * (0.5 + 0.2 * k) * (i < n - 1 ? 1 : 0.5);
      const d = 0.13 - 0.02 * k + 0.1 * (q.y + 0.5), lit = 0.7 * fl * Math.max(0, 1 - Math.hypot(x - W * 0.3, 0) / (W * 1.2));
      _e.set(_cl.x + x, _cl.y + q.y * 0.055 + 0.012 * Math.sin(t * q.w * 2 + q.s), _cl.z + z); S.dot(_e, (0.05 + 0.016 * k) * q.h, [d + 0.5 * lit, d * 1.02 + 0.6 * lit, d * 1.1 + 0.95 * lit], al, q.s + t * 0.15 * q.w, q.c);
    }
    S.done();
    const L = u.glow.clear(); if (fl > 0) { _e.set(_cl.x + W * 0.25, _cl.y, _cl.z - 0.02); L.dot(_e, W * 1.2, VOLT_H, 0.5 * fl * up); }
    if (rel === undefined || t < 0.12) {
      if (k < 0.9) { for (let i = 0; i < 2; i++) { const s = beat(t, i, 15); if (hsh(s, 3) < 0.45) continue; bolt(L, tp[1], tp[2], s, 0.7 * up, 0.001, 0.5, 5); } }
      const m = Math.round(k * 1.6); for (let i = 0; i < m; i++) { const s = beat(t, i + 4, 11 + 3 * i); if (hsh(s, 3) < 0.35 - 0.1 * k) continue; _a.set(_cl.x + (hsh(s, 5) - 0.5) * W * 1.5, _cl.y - 0.02, _cl.z + 0.02); bolt(L, _a.clone(), tip.clone(), s, Math.min(1, k) * up, 0.0013 + 0.0005 * k, 0.17, 9); }
      if (k > 1.05) for (let i = 0; i < 2; i++) { const s = beat(t, i + 9, 9); if (hsh(s, 3) < 0.5) continue; const x = (hsh(s, 5) - 0.5) * 2; _a.set(_cl.x + x * W * 0.4, _cl.y, _cl.z); _c.set(_cl.x + x * W * 1.6, _cl.y - 0.03 - 0.05 * hsh(s, 6), _cl.z); bolt(L, _a.clone(), _c.clone(), s, 0.8 * (k - 1), 0.001, 0.12, 9); }
      L.dot(tip, 0.03 + 0.01 * k, VOLT_H, (0.2 + 0.1 * k) * up);
    }
    L.done();
  }
  CH.move('chain2_ch', () => ({ take: 0.28, prop: heldCloud,
    a: { p: [0.225, -0.13, -0.47], q: [1.35, 0.0, -1.0], f: 'seal' }, b: { p: [0.235, -0.085, -0.46], q: [1.4, 0.0, -1.0] }, c: { p: [0.245, -0.045, -0.45], q: [1.45, 0.0, -1.05] },
    from: { p: [0.27, -0.32, -0.36], q: [0.7, 0.0, -1.2], f: 'seal' }, shake: [0.0008, 0.0018, 0.0036], sway: 0.004, tick: (c, t, rig) => cloudTick(c, t, rig), body: { a: { d: -0.002, p: 0.004 }, b: { d: -0.004, p: 0.01 }, c: { d: -0.006, p: 0.018, s: 0.0008 } } }));
  throwOf('sk_smite', 'chain2', (mv) => Object.assign(mv, { prop: heldCloud, tick: (c, t, rig) => { if (c.prop) { c.prop.visible = t < 0.42; if (c.prop.visible) cloudTick(c, t, rig, t); } } }));

  // ================================================ what is drawn out in the world
  // Fine lines in the air (from the foes to the hand, from the sky onto them), one mesh for them all; only you see them
  let air = null;
  function airOn() { if (!air) { air = Soft('air', 420); air.m.name = 'castAir'; air.m.renderOrder = 6; } if (air.m.parent !== G.scene) G.scene.add(air.m); return air.clear(); }
  const airOff = () => { if (air) { air.clear().done(); if (air.m.parent) air.m.parent.remove(air.m); } };
  const kit0 = SC.kitObj; SC.kitObj = function () { const g = kit0(); const S = Soft('air', 1); S.dot(new V3(), 0.01, [0, 0, 0], 1); S.done(); g.add(S.m); return g; };
  // the point of the world seen where v (the view's space, before the arms' camera) is, dist m out
  function through(v, dist, out) {
    const vc = G.weapons.vmCam, cam = G.camera; vc.updateMatrixWorld(); cam.updateMatrixWorld(); out.copy(v).project(vc); out.z = 0.5; out.unproject(cam); cam.getWorldPosition(_c); return out.sub(_c).normalize().multiplyScalar(dist).add(_c);
  }
  const near = (r, n) => { const p = P().pos; return G.enemies.inRadius(p, r).filter((e) => !e.dying).sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p)).slice(0, n); };

  // ---- 生命吸収: the open hand put out before the body, fine red threads drawn to it out of every foe in reach, beads of blood running along them;
  // they thicken step by step and what comes in winds up into a dark drop under the closing fingers
  const blood = { o: null };
  function heldBlood() {
    if (blood.o) return blood.o; const VX = G.vfx, PG = G.Props && G.Props.PG; if (!VX || !VX.shellMat || !PG) return null;
    const m = mk('c_blood', { color: 0x4a0508, emissive: 0x240204, roughness: 0.1, metalness: 0.1 }), glow = Soft('glow', 80), g = withView(glow.m), ball = new THREE.Group(), L = [];
    for (let i = 0; i < 5; i++) { const o = new THREE.Mesh(PG.sph, m); L.push(o); ball.add(o); }
    g.add(ball); Object.assign(g.userData.u, { ball, L, glow }); return (blood.o = quiet(g));
  }
  function bloodTick(c, t, rig, rel) {
    if (!c.prop) return; layView(c, rig);
    const g = gather(t), u = c.prop.userData.u, k = stepK(g, t, 0.2, rel), a = armOf(c, rig), up = rel ? Math.max(0, 1 - t / 0.16) : sm(0.12, 0.3, t), r = (0.0085 + 0.0075 * k + 0.004 * (rel ? 0 : g.p)) * up, T = t * (2 + k);
    // (a drop that heaves: a body and four lobes that come out of it and go back in)
    u.ball.position.set(0.004, -0.05 - r, -0.1); u.L.forEach((o, i) => { if (!i) { o.scale.set(r * (1 + 0.1 * Math.sin(T * 4)) + 1e-4, r * (1 + 0.1 * Math.sin(T * 5 + 1)) + 1e-4, r + 1e-4); return; } const an = i * 1.57 + T * 1.7, q = 0.45 + 0.4 * Math.sin(T * 2.3 + i * 2); o.position.set(Math.cos(an) * r * q * 1.3, Math.sin(an * 1.3 + i) * r * q, Math.sin(an) * r * q * 1.3); o.scale.setScalar(r * 0.62 + 1e-4); });
    // (and the last of the threads over the fingers into it)
    const S = u.glow.clear(), tp = tipsOf(a); fromHand(a, _c.set(0.004, -0.05 - r, -0.1));
    for (let i = 0; i < 5; i++) { const q = tp[i], n = 9, w = Math.sin(t * 3 + i * 1.9); for (let j = 0; j <= n; j++) { const v = j / n; PTS[j].lerpVectors(q, _c, v); const f = Math.sin(Math.PI * v) * 0.02; PTS[j].x += f * Math.sin(v * 5 + t * 4 + i); PTS[j].y += f * w; } S.line(PTS, n + 1, 0.0006 + 0.0005 * k, 0.0018 + 0.0006 * k, [1.0, 0.05, 0.05], 0.15 * up, (0.45 + 0.2 * k) * up); }
    S.dot(_c, 0.045 + 0.02 * k, [0.5, 0.02, 0.02], (0.2 + 0.12 * k) * up); S.done();
  }
  function bloodAir(s) {
    const S = airOn(), rig = CA.rig(), t = s.t, k = Math.min(FOUR, s.lv - 1), p = P(), eye = G.camera.getWorldPosition(new V3()); if (!rig || !rig.L.g.visible) { S.done(); return; }
    const to = through(fromHand(rig.L, _a.set(0.004, -0.06, -0.1)), 0.7, new V3()), up = sm(0.28, 0.5, t);
    near(s.shownR || pOf(s.sk).r, 14).forEach((e, i) => {
      const from = e.centerPos(), n = 15, d = from.distanceTo(to), m = 1 + (k > 1 ? 1 : 0);
      for (let h = 0; h < m; h++) {
        for (let j = 0; j <= n; j++) { const v = j / n, f = Math.sin(Math.PI * v); PTS[j].lerpVectors(from, to, v); PTS[j].y += f * (0.35 + 0.05 * d) * (h ? 0.5 : 1) + 0.07 * f * Math.sin(v * 9 - t * 6 + i * 2 + h * 3); const w = 0.12 * f * Math.sin(v * 7 - t * 4 + i * 3 + h * 2); PTS[j].x += w; PTS[j].z += w * 0.6; }
        S.line(PTS, n + 1, 0.0011 + 0.0007 * k, 0.0019 + 0.0011 * k, [1.0, 0.05, 0.04], (0.4 + 0.16 * k) * up, (0.5 + 0.2 * k) * up, eye, true);
        const c = Math.round(2 + k); for (let q = 0; q < c; q++) { const v = (t * (0.7 + 0.25 * k) + q / c + i * 0.37 + h * 0.2) % 1, x = v * n, j = Math.min(n - 1, x | 0); _e.lerpVectors(PTS[j], PTS[j + 1], x - j); const l = _e.distanceTo(eye) * (0.0042 + 0.0018 * k); PTS[20].copy(_e); PTS[21].lerpVectors(PTS[j], PTS[j + 1], x - j + 0.35); S.line([PTS[20], PTS[21]], 2, l, l * 0.2, [1.6, 0.12, 0.08], up * Math.min(1, v * 6), 0, eye); }
      }
    });
    S.done(); void p;
  }
  CH.move('drain_ch', () => ({ take: 0.24, prop: heldBlood,
    a: { p: [0.165, -0.19, -0.5], q: [0.55, 0.05, -0.9], f: 'relax' }, b: { p: [0.17, -0.175, -0.48], q: [0.6, 0.08, -0.95], f: 'clawOpen' }, c: { p: [0.175, -0.165, -0.45], q: [0.68, 0.1, -1.0], f: { f: [[0.42, 0.95, 0.6, -0.2], [0.44, 1.0, 0.66, -0.02], [0.5, 1.06, 0.7, 0.1], [0.58, 1.1, 0.72, 0.24]], t: [0.15, 0.4, 0.5, 0.5] } },
    shake: [0.001, 0.002, 0.004], sway: 0.004, tick: (c, t, rig) => bloodTick(c, t, rig), body: { a: { d: 0.008, f: 0.012 }, b: { d: 0.014, f: 0.016 }, c: { d: 0.024, f: 0.02, s: 0.0007 } } }));
  // let go: the fist closed on it and torn back to the body at once
  CA.move('drain_go', () => ({ dur: 0.8, hit: 0.04, prop: heldBlood, tick: (c, t, rig) => { if (c.prop) { c.prop.visible = t < 0.16; if (c.prop.visible) bloodTick(c, t, rig, true); } }, main: [
    { t: 0, p: [0.17, -0.165, -0.5], q: [0.6, 0.05, -0.95], f: 'claw' }, { t: 0.05, p: [0.165, -0.155, -0.51], q: [0.65, 0.05, -0.95], f: 'claw', e: 'o' }, { t: 0.1, f: 'fist', e: 'o' }, { t: 0.2, p: [0.21, -0.285, -0.36], q: [0.5, 0.15, -1.2], f: 'fist', e: 'q', on: true },
    { t: 0.42, p: [0.212, -0.29, -0.355], e: 's', s: 0.0022 }, { t: 0.8, p: 'grip', f: 'grip', e: 's' }],
    body: [{ t: 0 }, { t: 0.06, f: 0.015 }, { t: 0.2, f: -0.03, p: 0.014, d: -0.004 }, { t: 0.45, f: -0.012, p: 0.006 }, { t: 0.8 }], jolt: [[0.19, 0.07]], snd: [[0, 'cl', 1.2], [0.08, 'sw', 0.24, 0.14], [0.2, 'cl', 1.2]] }));

  // ================================================ 聖なる光
  // A light shut in between the two hands before the breast, the fingers laid into each other's gaps: it shows at every chink between them, and
  // as it grows its rays stand out between the fingers and force the palms apart
  const holy = { o: null };
  function heldLight() {
    if (holy.o) return holy.o; if (!G.vfx || !G.vfx.geo || !G.Tex) return null;
    const glow = Soft('glow', 120), g = withView(glow.m), core = new THREE.Mesh(G.vfx.geo.sph, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.0, 1.25), toneMapped: false })); glow.m.parent.add(core); Object.assign(g.userData.u, { glow, core }); return (holy.o = quiet(g));
  }
  const _o1 = new V3(), _o2 = new V3();
  function lightTick(c, t, rig, rel) {
    if (!c.prop) return; layView(c, rig);
    const g = gather(t), u = c.prop.userData.u, k = stepK(g, t, 0.16, rel), a = armOf(c, rig), b = otherOf(c, rig), up = rel ? Math.max(0, 1 - t / 0.3) : sm(0.14, 0.34, t), pop = rel || g.lv < 2 ? 0 : Math.max(0, 1 - (t - g.at) / 0.25);
    fromHand(a, _o1.set(0.004, -0.045, -0.092)); fromHand(b, _o2.set(0.004, -0.045, -0.092)); const o = _c.copy(_o1).add(_o2).multiplyScalar(0.5), S = u.glow.clear();
    if (rel) { if (!u.at) u.at = new V3(); if (t < 0.02) u.at.copy(o); o.copy(u.at); }
    const r = (0.008 + 0.0055 * k) * up; u.core.position.copy(o); u.core.scale.setScalar(Math.max(1e-4, rel ? r * (1 - t / 0.3) : r));
    const W = [1.9, 1.5, 0.8]; S.dot(o, (0.045 + 0.02 * k + 0.02 * pop) * (rel ? 1 + 3 * sm(0, 0.12, t) : 1), W, (0.75 + 0.1 * k) * up * (rel ? 1 - 0.55 * sm(0, 0.1, t) : 1)); S.dot(_e.copy(o).multiplyScalar(0.8), 0.07 + 0.045 * k + 0.05 * pop, [1.0, 0.75, 0.38], (0.05 + 0.04 * k + 0.14 * pop) * up);
    // (the rays: each keeps its own way and comes and goes in its own time; a hand in the way hides it)
    const n = 7 + Math.round(6 * k), Ln = (0.075 + 0.075 * k + 0.03 * pop) * (rel ? 1 + 0.7 * sm(0, 0.1, t) : 1), out = rel ? 1 - sm(0.02, 0.14, t) : 1;   // (let go, they go out where they are: no beams across the view)
    for (let i = 0; i < n; i++) { const an = i * 2.39996 + 0.12 * Math.sin(t * 0.7 + i), el = (hsh(i, 2) - 0.35) * 1.5, br = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * (1.1 + 1.7 * hsh(i, 3)) + i * 2.3), 2), l = Ln * (0.55 + 0.75 * hsh(i, 4)) * (0.7 + 0.3 * br);
      PTS[0].copy(o); PTS[1].set(o.x + Math.cos(an) * Math.cos(el) * l * 0.4, o.y + Math.sin(an) * Math.cos(el) * l * 0.4, o.z + Math.sin(el) * l * 0.4); PTS[2].set(o.x + Math.cos(an) * Math.cos(el) * l, o.y + Math.sin(an) * Math.cos(el) * l, o.z + Math.sin(el) * l); S.line(PTS, 3, 0.0015, 0.006 + 0.005 * k, W, 0.6 * br * up * out * (0.6 + 0.2 * k), 0); }
    S.done();
  }
  const NEST = { f: [[0.5, 0.52, 0.26, -0.04], [0.52, 0.54, 0.28, 0], [0.56, 0.58, 0.3, 0.02], [0.62, 0.62, 0.32, 0.05]], t: [0.3, 0.25, 0.22, 0.35] };
  const nest = (x, y, z, q, o) => ({ p: [x, y + (o ? 0.009 : 0), z], q, f: NEST });
  const HOLY = (o) => ({ a: nest(0.056, -0.245, -0.41, [0.72, -0.12, -1.42], o), b: nest(0.062, -0.235, -0.41, [0.76, -0.12, -1.4], o), c: nest(0.071, -0.222, -0.405, [0.8, -0.12, -1.36], o) });
  CH.move('holynova_ch', () => Object.assign({ take: 0.28, prop: heldLight, start: { p: 'grip', q: [0.35, 0.35, -2.3], f: 'grip' }, from: { p: [0.17, -0.34, -0.34], q: [0.8, 0.1, -1.2], f: 'relax' },
    off: Object.assign({ from: { p: [0.17, -0.34, -0.34], q: [0.8, 0.1, -1.2], f: 'relax' } }, HOLY(1)), shake: [0.0005, 0.0012, 0.0026], sway: 0.004, tick: (c, t, rig) => lightTick(c, t, rig),
    body: { a: { d: 0.012, p: -0.014 }, b: { d: 0.018, p: -0.02 }, c: { d: 0.026, p: -0.026, s: 0.0005 } } }, HOLY(0)));
  // let go: flung open at once, the light out between them
  CA.move('holynova_go', () => {
    const k = (d) => [{ t: 0, p: [0.07, -0.22, -0.44], q: [0.8, -0.1, -1.3], f: 'relax' }, { t: 0.07 + d, p: [0.27, -0.13, -0.5], q: [0.85, 0.3, -0.35], f: 'splay', e: 'o', on: true }, { t: 0.14 + d, p: [0.3, -0.13, -0.49], e: 'o', s: 0.002 }, { t: 0.34, p: [0.29, -0.17, -0.47], q: [0.7, 0.3, -0.5], f: 'relax', e: 's' }, { t: 0.7, p: 'rest', q: [-0.4, 0.1, 0.5], f: 'rest', e: 'q' }];
    return { dur: 0.7, hit: 0.07, both: true, main: k(0), off: k(0.008), prop: heldLight, tick: (c, t, rig) => { if (c.prop) { c.prop.visible = t < 0.3; if (c.prop.visible) lightTick(c, t, rig, true); } },
      body: [{ t: 0 }, { t: 0.1, d: -0.01, p: 0.024, f: 0.025 }, { t: 0.34, p: 0.01, f: 0.01 }, { t: 0.7 }], jolt: [[0.05, 0.08]], snd: [[0, 'cl', 1.2], [0.01, 'sw', 0.28, 0.2]] };
  });

  // ================================================ 天罰
  // The edge of the left hand raised over the shoulder and held there, higher at each step, cold light running along it; and from the sky a thread of
  // light let down onto every foe it will strike, brightening as it is held
  const edge = { o: null };
  function heldEdge() { if (edge.o) return edge.o; if (!G.Tex || !G.Tex.spr) return null; const glow = Soft('glow', 260), g = withView(glow.m); g.userData.u.glow = glow; return (edge.o = quiet(g)); }
  function edgeTick(c, t, rig, rel) {
    if (!c.prop) return; layView(c, rig);
    const g = gather(t), S = c.prop.userData.u.glow.clear(), k = stepK(g, t, 0.18, rel), a = armOf(c, rig), up = rel ? Math.max(0, 1 - Math.max(0, t - 0.1) / 0.16) : sm(0.16, 0.36, t), tp = tipsOf(a);
    // (along the little finger's side, from the heel of the hand to its tip, and over the ends of the others)
    fromHand(a, PTS[0].set(0.043, -0.012, 0.0)); fromHand(a, PTS[1].set(0.052, -0.012, -0.045)); fromHand(a, PTS[2].set(0.06, -0.012, -0.09)); PTS[3].copy(tp[4]); PTS[4].copy(tp[3]); PTS[5].copy(tp[2]); const fl = 0.85 + 0.15 * hsh(beat(t, 1, 24), 2);
    S.line(PTS, 6, 0.008 + 0.006 * k, 0.01 + 0.008 * k, VOLT_H, (0.3 + 0.2 * k) * up * fl, (0.45 + 0.25 * k) * up * fl); S.line(PTS, 6, 0.0012 + 0.0008 * k, 0.0016 + 0.0012 * k, VOLT, (0.4 + 0.25 * k) * up, (0.6 + 0.2 * k) * up);
    const e0 = PTS[1].clone(), e1 = PTS[3].clone(), top = tp[2].clone();
    for (let i = 0; i < Math.round(1 + 2.5 * k); i++) { const s = beat(t, i, 14); if (hsh(s, 3) < 0.3) continue; _a.lerpVectors(e0, e1, hsh(s, 1)); _b.set(_a.x + (hsh(s, 5) - 0.5) * 0.1, _a.y + 0.03 + 0.05 * hsh(s, 6) + 0.03 * k, _a.z - 0.03); bolt(S, _a.clone(), _b.clone(), s, 0.75 * up, 0.0011 + 0.0003 * k, 0.2, 6); }
    // (the third step: it comes down to the hand out of the sky)
    if (k > 1.05 && !rel) for (let i = 0; i < 2; i++) { const s = beat(t, i + 5, 10); if (hsh(s, 3) < 0.35) continue; _a.set(top.x + (hsh(s, 5) - 0.35) * 0.3, 0.4, top.z - 0.08); bolt(S, _a.clone(), top, s, (k - 1) * up, 0.0022, 0.13, 10); }
    S.dot(top, 0.045 + 0.018 * k, VOLT_H, (0.12 + 0.1 * k) * up * fl); S.done();
  }
  function skyAir(s) {
    const S = airOn(), t = s.t, k = s.lv - 1, eye = G.camera.getWorldPosition(new V3()), up = sm(0.2, 0.5, t), L = near(s.shownR || pOf(s.sk).r, 24);
    L.forEach((e, i) => {
      const y = e.pos.y, x = e.pos.x, z = e.pos.z, n = 8, fl = 0.7 + 0.3 * hsh(beat(t, i, 17), 1); for (let j = 0; j <= n; j++) PTS[j].set(x + 0.05 * Math.sin(j * 2.1 + t * 3 + i), y + 26 * Math.pow(1 - j / n, 1.6), z + 0.05 * Math.cos(j * 1.7 + t * 2.6 + i));
      S.line(PTS, n + 1, 0.0045 + 0.003 * k, 0.0035 + 0.0025 * k, VOLT_H, 0, (0.3 + 0.22 * k) * up * fl, eye, true); S.line(PTS, n + 1, 0.0009 + 0.0005 * k, 0.0009 + 0.0005 * k, VOLT, 0, (0.4 + 0.25 * k) * up * fl, eye, true);
      _e.set(x, y + 0.12, z); S.dot(_e, 0.35 + 0.15 * k, VOLT_H, (0.2 + 0.15 * k) * up * fl);
    });
    S.done();
  }
  CH.move('ult_judgement_ch', () => ({ take: 0.32, t2: 0.7, t3: 1.4, prop: heldEdge, from: { p: [0.3, -0.3, -0.28], q: [0.4, 0, -1.3], f: 'blade' },
    a: { p: [0.215, -0.12, -0.48], q: [1.0, 0.05, -1.5], f: 'blade' }, b: { p: [0.215, -0.07, -0.47], q: [1.1, 0.05, -1.5] }, c: { p: [0.21, -0.03, -0.455], q: [1.2, 0.05, -1.5] },
    shake: [0.0006, 0.0014, 0.003], sway: 0.004, tick: (c, t, rig) => edgeTick(c, t, rig), body: { a: { d: -0.004, p: 0.008 }, b: { d: -0.008, p: 0.016 }, c: { d: -0.012, p: 0.026, s: 0.001 } } }));
  CA.move('ult_judgement_go', (e) => { const mv = CA.MOVES.u_judgement(e); return Object.assign(mv, { prop: heldEdge, tick: (c, t, rig) => { if (c.prop) { c.prop.visible = t < 0.26; if (c.prop.visible) edgeTick(c, t, rig, true); } } }); });

  // ================================================ 鉄鎖
  // Both fists held up, a chain run from one to the other and wound on up the sleeves: a turn at the wrists and the rest hanging slack between them;
  // more turns, the slack taken in; then wound to the elbows and drawn taut across, the arms straining against it
  const iron = { o: null, w: null, N: 620 };   // (w: how far, how many and at which step it is let go)
  const LK = 0.0194, WIND = 78;
  // the outline of the sleeve as its pieces stand (the cuff, the folds, the bracer, its straps): how far out it is at z along it, a round it
  function sleeveFit(fore) {
    const Z = 24, W = 20, L = 0.21, M = new Float32Array(Z * W);
    for (const o of fore.children) { const q = o.geometry && o.geometry.attributes.position; if (!q || o.userData.c) continue; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = Math.round(q.getZ(i) / L * (Z - 1)); if (z < 0 || z >= Z) continue; const a = ((Math.round(Math.atan2(y, x) / (Math.PI * 2) * W) % W) + W) % W, j = z * W + a; M[j] = Math.max(M[j], Math.hypot(x, y)); } }
    for (let j = 0; j < Z * W; j++) if (!M[j]) M[j] = M[j - W] || 0.045;
    return (z, a) => { const u = Math.min(Z - 1.001, Math.max(0, z / L * (Z - 1))), i = u | 0, f = u - i, v = ((a / (Math.PI * 2) % 1) + 1) % 1 * W, b = v | 0, h = v - b, m = (p, q) => M[p * W + q % W]; return (m(i, b) * (1 - h) + m(i, b + 1) * h) * (1 - f) + (m(i + 1, b) * (1 - h) + m(i + 1, b + 1) * h) * f; };
  }
  function windings(fore) {
    const rAt = sleeveFit(fore), L = []; let a = -0.6, z = 0.014;
    for (let i = 0; i < WIND; i++) { const r = rAt(z, a) + 0.0062, da = LK / r, p = new V3(Math.cos(a) * r, Math.sin(a) * r, z), n = new V3(Math.cos(a), Math.sin(a), 0); a += da; z += da / (Math.PI * 2) * 0.031; const r2 = rAt(z, a) + 0.0062; L.push({ p, n, x: new V3(Math.cos(a) * r2, Math.sin(a) * r2, z).sub(p).normalize() }); }
    return L;
  }
  function heldChain() {
    if (iron.o) return iron.o; const X = G.GFX; if (!X || !THREE.InstancedMesh) return null;
    const ci = X.itemTex ? X.itemTex('castIron') : null, m = mk('c_chain', Object.assign({ color: 0xb2aea4, roughness: 0.44, metalness: 0.62 }, ci ? { map: ci.map, normalMap: ci.normalMap } : {})), q = new THREE.TorusGeometry(0.0078, 0.0025, 5, 10); q.scale(1.55, 1, 1);
    const M = new THREE.InstancedMesh(q, m, iron.N); M.instanceMatrix.setUsage(THREE.DynamicDrawUsage); M.count = 1; M.setMatrixAt(0, new THREE.Matrix4());
    const g = withView(M); Object.assign(g.userData.u, { M, w: null }); quiet(g); return (iron.o = g);
  }
  const _X = new V3(), _Y = new V3(), _Z = new V3(), _N = new V3(), _mt = new THREE.Matrix4(), _q0 = new V3(), _q1 = new V3();
  // a link at p, its length along x, its face towards n turned by half a right angle one way and the next the other; s: how large
  function link(M, p, x, n, s) {
    const i = M.count; if (i >= iron.N) return; _X.copy(x).normalize(); _N.copy(n).addScaledVector(_X, -n.dot(_X)); if (_N.lengthSq() < 1e-8) _N.set(0, 1, 0).addScaledVector(_X, -_X.y); _N.normalize(); _Y.crossVectors(_N, _X);
    _Z.copy(_N).multiplyScalar(0.72).addScaledVector(_Y, i & 1 ? 0.69 : -0.69).normalize(); _Y.crossVectors(_Z, _X); s = s || 1; _mt.makeBasis(_X.multiplyScalar(s), _Y.multiplyScalar(s), _Z.multiplyScalar(s)); _mt.setPosition(p.x, p.y, p.z); M.setMatrixAt(i, _mt); M.count = i + 1;
  }
  // links along a run of points f(0..1), l long
  const UPV = new V3(0, 1, 0);
  function lay(M, f, l) { const n = Math.max(1, Math.round(l / LK)); for (let i = 0; i < n; i++) { f((i + 0.5) / n, _q0); f(Math.min(1, (i + 0.6) / n), _q1); link(M, _q0, _q1.sub(_q0), UPV); } }
  // round the two arms: n links of the winding on each
  function wind(u, M, arms, n, t, loose) {
    if (!u.w) u.w = windings(arms[0].fore);
    for (const a of arms) {
      let e = null;
      for (let i = 0; i < Math.min(WIND, Math.floor(n)); i++) { const w = u.w[i]; _a.copy(w.x).applyQuaternion(a.fore.quaternion); _a.x *= a.side; _b.copy(w.n).applyQuaternion(a.fore.quaternion); _b.x *= a.side; fromFore(a, _c.copy(w.p)); link(M, _c, _a, _b); e = _e.copy(_c); }
      // (its end not yet laid on: a few links hanging from it, swinging round)
      if (e && loose > 0) { const sw = Math.sin(t * 9 + a.side) * 0.35 * loose; for (let i = 1; i <= 5; i++) { _q0.set(e.x + sw * i * LK * 0.5, e.y - i * LK * 0.92, e.z); link(M, _q0, _a.set(sw * 0.5, -1, 0), _b.set(0, 0, 1)); } }
      // (from the fist's lower side back to the first turn at the wrist)
      if (n >= 1) { fromHand(a, _a.set(0.05, -0.05, -0.066)); fromFore(a, _b.copy(u.w[0].p)); const A0 = _a.clone(), B0 = _b.clone(), m = fromHand(a, new V3(0.066, -0.05, -0.02)); lay(M, (v, o) => o.set(0, 0, 0).addScaledVector(A0, (1 - v) * (1 - v)).addScaledVector(m, 2 * v * (1 - v)).addScaledVector(B0, v * v), 0.075); }
    }
  }
  const thumbSide = (a, v) => fromHand(a, v.set(-0.034, -0.053, -0.082));
  const WN = [20, 44, WIND], SLACK = [1.34, 1.14, 1.004];
  function chainTick(c, t, rig) {
    if (!c.prop) return; layView(c, rig);
    const g = gather(t), u = c.prop.userData.u, M = u.M, k = stepK(g, t, 0.34, false), i = Math.min(1, Math.floor(k)), f = k - i, a = armOf(c, rig), b = otherOf(c, rig), up = sm(0.08, 0.42, t);
    M.count = 0; const n = (WN[i] + (WN[i + 1] - WN[i]) * f) * up, moving = f > 0.01 && f < 0.99 || up < 1 ? 1 : 0.35; wind(u, M, [a, b], n, t, k > 1.98 ? 0 : moving);
    const p0 = thumbSide(a, new V3()), p1 = thumbSide(b, new V3()), d = p0.distanceTo(p1), l = d * Math.max(1.002, SLACK[i] + (SLACK[i + 1] - SLACK[i]) * f), sag = Math.sqrt(Math.max(0, 3 * d * (l - d) / 8)), ring = k > 1.5 ? (k > 2 ? 0.0024 : 0.0012) * Math.sin(t * 70) : 0;
    lay(M, (v, o) => { o.lerpVectors(p0, p1, v); o.y -= 4 * v * (1 - v) * sag - ring * Math.sin(Math.PI * v); o.z += 0.01 * 4 * v * (1 - v); return o; }, l); M.instanceMatrix.needsUpdate = true;
  }
  CH.move('anchorstorm_ch', () => {
    const F = KIT.gripFist(), Q = [1.2, 0.12, -0.3];
    return { take: 0.28, prop: heldChain, a: { p: [0.155, -0.115, -0.475], q: Q, f: F, el: [0.24, -0.4, -0.38] }, b: { p: [0.17, -0.085, -0.475], q: [1.28, 0.14, -0.3], el: [0.26, -0.38, -0.38] }, c: { p: [0.2, -0.05, -0.47], q: [1.35, 0.18, -0.3], el: [0.31, -0.34, -0.38] },
      start: { p: 'grip', q: [0.35, 0.35, -2.3], f: 'grip' }, from: { p: [0.18, -0.36, -0.36], q: [0.7, 0.1, -0.7], f: F },
      off: { a: { p: [0.155, -0.122, -0.47], q: Q, f: F, el: [0.24, -0.4, -0.38] }, b: { p: [0.17, -0.09, -0.47], q: [1.28, 0.14, -0.3], el: [0.26, -0.38, -0.38] }, c: { p: [0.2, -0.056, -0.465], q: [1.35, 0.18, -0.3], el: [0.31, -0.34, -0.38] }, from: { p: [0.18, -0.38, -0.34], q: [0.7, 0.1, -0.7], f: F } },
      shake: [0.0008, 0.0016, 0.004], sway: 0.004, tick: (c, t, rig) => chainTick(c, t, rig), body: { a: { d: 0.01 }, b: { d: 0.018, f: 0.006 }, c: { d: 0.034, f: 0.01, p: -0.008, s: 0.0009 } } };
  });
  // let go: the arms thrown out, the chains off them and out to the foes, then hauled in hand over hand with them on the end, each until its foe is in
  // (abilities.js chainsTo: A.hauled, who is drawn in, since when; seen: when they were last drawn here). held: wound round the arms before
  const thrown = (held) => (e) => {
    const mv = CA.MOVES.sk_haul(e);
    return Object.assign(mv, { prop: heldChain, tick: (c, t, rig) => {
      if (!c.prop) return; c.prop.visible = t < mv.dur; if (!c.prop.visible) return; layView(c, rig);
      const u = c.prop.userData.u, M = u.M, dt = clock(u, t), a = armOf(c, rig), b = otherOf(c, rig), H = A.hauled; M.count = 0;
      if (dt < 0) { const w = iron.w, from = P().chestPos(); u.foes = !w ? [] : near(w.r, 99).filter((q) => !G.combat.unmoved(q) && G.world.los(from, q.centerPos())).slice(0, w.n); u.lv = w ? w.lv : 1; }
      if (H && G.game.time - H.t < 1.5) { u.foes = H.on; H.seen = G.game.time; }
      if (held) wind(u, M, [a, b], WN[Math.min(2, u.lv - 1)] * (1 - sm(0, 0.16, t)), t, 0);
      // (each runs from a fist to where its foe is seen: its links drawn larger the further out, so that a few reach; out in a moment, in as they come)
      const out = sm(0.0, 0.07, t), n = Math.round(40 * out), vc = G.weapons.vmCam, cam = G.camera; let k = 0;
      for (const q of u.foes || []) {
        if (k >= 9) break; _a.copy(q.centerPos()); _a.y += 0.3; const dist = _a.distanceTo(cam.getWorldPosition(_b)); _a.project(cam); if (!(_a.z < 1) || Math.abs(_a.x) > 1.2 || Math.abs(_a.y) > 1.2) continue;
        _a.z = 0.5; _a.unproject(vc).normalize().multiplyScalar(Math.min(3.4, dist)); const A0 = thumbSide(k & 1 ? b : a, new V3()), D = _a.clone().sub(A0), len = D.length(); D.divideScalar(len); k++;
        let s = 0; for (let i = 0; i < n; i++) { const z = 1 + i * 0.085; s += LK * z * 0.5; if (s > len) break; link(M, _q0.copy(A0).addScaledVector(D, s).setY(A0.y + D.y * s + 0.012 * Math.sin(i * 0.7 - t * 40) * (1 - out)), D, UPV, z); s += LK * z * 0.5; }
      }
      M.instanceMatrix.needsUpdate = true;
    } });
  };
  CA.move('anchorstorm_go', thrown(true)); CA.move('anchorstorm_tap', thrown(false));

  // ================================================ the entries
  const grown = (sk, w) => pOf(sk).r * (w && w.up && w.up.r ? w.up.r[w.n] : 1);   // (how far it reaches at the step it is at)
  const N1 = ['+', 0, 1, 3, 5], N2 = ['+', 0, 2, 5, 8], longest = (id, bare) => `凍結時間最大${SC.longest(id, bare)}倍`;
  const chains = (sk, lv) => { const p = pOf(sk); return { r: p.r, n: p.n + N1[lv] + (A.skm(sk.id).x_more ? 4 : 0), lv }; };
  CA.table({ icespear_ch: { m: 'icespear_ch' }, waterbolt_ch: { m: 'waterbolt_ch' }, sk_pile_ch: { m: 'sk_pile_ch' }, chain_ch: { m: 'chain_ch' }, chain2_ch: { m: 'chain2_ch' }, holynova_ch: { m: 'holynova_ch' }, holynova_go: { m: 'holynova_go' },
    drain_ch: { m: 'drain_ch' }, drain_go: { m: 'drain_go' }, anchorstorm_ch: { m: 'anchorstorm_ch' }, anchorstorm_go: { m: 'anchorstorm_go' }, anchorstorm: { m: 'anchorstorm_tap' }, ult_judgement_ch: { m: 'ult_judgement_ch' }, ult_judgement_go: { m: 'ult_judgement_go' } });
  SC.set({
    icespear: { k: 'charge', loop: 'ice', time: true, say: longest },
    waterbolt: { k: 'charge', loop: 'water', up: { r: R } },
    sk_pile: { k: 'charge', loop: 'steel', up: { r: R } },
    chain: { k: 'charge', loop: 'spark', up: { n: N1 } },
    chain2: { k: 'charge', loop: 'spark', up: { n: N2 } },
    holynova: { k: 'charge', loop: 'holy', up: { heal: SC.K.s }, ring: grown, go: 'holynova_go' },
    drain: { k: 'charge', loop: 'dark', ring: grown, fx: bloodAir, off: airOff, go: 'drain_go' },
    anchorstorm: { k: 'charge', loop: 'steel', dmg: false, up: { n: N1 }, ring: grown, go: 'anchorstorm_go', begin: (S) => { iron.w = chains(S.sk, 1); }, step: (S, lv) => { iron.w = chains(S.sk, lv); G.sfx.chain(0.35, 0.3); } },
    ult_judgement: { k: 'charge', loop: 'spark', up: { r: R }, ring: grown, fx: skyAir, off: airOff, go: 'ult_judgement_go' },
  });
})();
