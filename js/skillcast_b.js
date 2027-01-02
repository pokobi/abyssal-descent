'use strict';
// The ways of the skills and ultimates set down where they are shown, and more than a circle: the turret, the dead, the mines, the spikes, the rift, the blink, the leap, the satellite.
// Their entries (skillcast.js SC.T) and the arms while they are in hand (castanim_hold.js CH.move), each skill's together.
(function () {
  const SC = G.SkillCast, CH = G.CastHold, CA = G.CastAnim, KIT = CA.KIT, A = G.abilities, C = G.combat, U = G.U, V = U.V;
  const { pOf, zone, level } = SC.H, { fist, mk, quiet } = CH;
  const P = () => G.player;
  const TAU = Math.PI * 2, REST_Q = [-0.4, 0.1, 0.5];
  const X = () => G.GFX, PG = () => G.Props.PG;
  const floorY = (x, y, z) => G.world.floorBelow(x, y, z);

  // ================================================ shapes on the floor
  // round a stretch from (ax, az) to (bx, bz), r off it, about the height y
  function pill(ax, az, bx, bz, y, r, o) {
    const l = Math.hypot(bx - ax, bz - az), a0 = l > 1e-4 ? Math.atan2(bz - az, bx - ax) : 0, n = Math.max(1, Math.ceil(l / 0.8)), m = Math.max(5, Math.ceil(r * 5)), pts = [];
    const cap = (x, z, a) => { for (let i = 0; i <= m; i++) { const q = a - Math.PI * i / m; pts.push([x + Math.cos(q) * r, z + Math.sin(q) * r]); } };
    cap(bx, bz, a0 + Math.PI / 2);
    for (let i = 1; i < n; i++) { const u = i / n, s = Math.sin(a0), c = Math.cos(a0); pts.push([bx + (ax - bx) * u + s * r, bz + (az - bz) * u - c * r]); }
    cap(ax, az, a0 - Math.PI / 2);
    for (let i = 1; i < n; i++) { const u = i / n, s = Math.sin(a0), c = Math.cos(a0); pts.push([ax + (bx - ax) * u - s * r, az + (bz - az) * u + c * r]); }
    return Object.assign({ pts, y, closed: true }, o);
  }
  // the outline of circles laid over one another ([[x, z, r], ...]): the arcs of each that lie in none of the others, joined end to end
  function union(L, y, o) {
    const arcs = [], step = 0.7;
    L.forEach(([x, z, r], i) => {
      const cut = []; let gone = false;
      L.forEach(([x2, z2, r2], j) => {
        if (i === j || gone) return;
        const d = Math.hypot(x2 - x, z2 - z);
        if (d >= r + r2) return;
        if (d <= r2 - r + 1e-6) { if (r2 > r + 1e-6 || j < i || d > 1e-6) gone = true; return; }
        if (d <= r - r2) return;
        const th = Math.atan2(z2 - z, x2 - x), h = Math.acos(U.clamp((d * d + r * r - r2 * r2) / (2 * d * r), -1, 1)), a = ((th - h) % TAU + TAU) % TAU, b = a + 2 * h;
        if (b > TAU) cut.push([a, TAU], [0, b - TAU]); else cut.push([a, b]);
      });
      if (gone) return;
      if (!cut.length) return arcs.push({ x, z, r, a: TAU, b: 0, full: true });
      cut.sort((p, q) => p[0] - q[0]);
      const free = []; let at = 0;
      for (const [a, b] of cut) { if (a > at + 1e-5) free.push([at, a]); at = Math.max(at, b); }
      if (at < TAU - 1e-5) free.push([at, TAU]);
      if (free.length > 1 && free[0][0] === 0 && free[free.length - 1][1] === TAU) { const q = free.pop(); free[0][0] = q[0] - TAU; }
      for (const [a, b] of free) arcs.push({ x, z, r, a: b, b: a });
    });
    const end = (q, a) => [q.x + Math.cos(a) * q.r, q.z + Math.sin(a) * q.r], loops = [];
    while (arcs.length) {
      let q = arcs.shift(); const pts = [], p0 = end(q, q.a);
      for (let guard = 0; q && guard < 99; guard++) {
        const n = Math.max(1, Math.ceil((q.a - q.b) * q.r / step)), e = end(q, q.b);
        for (let i = 0; i < n; i++) pts.push(end(q, q.a + (q.b - q.a) * i / n));
        if (q.full) break;
        let bi = -1, bd = Math.hypot(e[0] - p0[0], e[1] - p0[1]);
        arcs.forEach((k, j) => { if (k.full) return; const s = end(k, k.a), d = Math.hypot(e[0] - s[0], e[1] - s[1]); if (d < bd) { bd = d; bi = j; } });
        q = bi < 0 ? null : arcs.splice(bi, 1)[0];
      }
      if (pts.length > 4) loops.push(Object.assign({ pts, y, closed: true }, o));
    }
    return loops;
  }
  // standing places round c (on the floor), r off it, n of them, the first straight ahead: one with no room, no floor near c's or no
  // clear way to it is drawn in towards c
  function stand(c, r, n) {
    const w = G.world, yaw = P().yaw, from = V(c.x, c.y + 0.9, c.z), out = [];
    for (let i = 0; i < n; i++) {
      const a = yaw + i * TAU / n; let at = [c.x, c.z, 0.45, c.y];
      for (const k of [1, 0.7, 0.4]) {
        const x = c.x - Math.sin(a) * r * k, z = c.z - Math.cos(a) * r * k, f = floorY(x, c.y + 1.2, z);
        if (f > -50 && Math.abs(f - c.y) < 1.3 && w.boxFree(x - 0.3, f + 0.55, z - 0.3, x + 0.3, f + 1.7, z + 0.3) && w.los(from, V(x, f + 0.9, z))) { at = [x, z, 0.45, f]; break; }
      }
      out.push(at);
    }
    return out;
  }
  // (a ghost of several bodies, each set where it will be: its own place is the world's)
  const O0 = { x: 0, y: 0, z: 0 };
  const ghosts = (n, make) => () => { const g = new THREE.Group(); for (let i = 0; i < n; i++) { const o = make(i); o.visible = false; g.add(o); } return g; };
  const seat = (g, L, yaw) => { if (!g) return; g.children.forEach((o, i) => { const m = L && L[i]; o.visible = !!m; if (m) { o.position.set(m[0], m[3], m[1]); o.rotation.y = yaw; } }); };

  // ================================================ things in the hands
  const wood = () => { const t = X().tex ? X().tex('wood') : null; return mk('wood', Object.assign({ color: 0x5a4030, roughness: 0.8 }, t ? { map: t.map, normalMap: t.normalMap } : {})); };
  const iron = () => { const t = X().itemTex ? X().itemTex('castIron') : null; return mk('ironB', Object.assign({ color: 0xa29d94, roughness: 0.55, metalness: 0.45 }, t ? { map: t.map, normalMap: t.normalMap } : {})); };
  const bone = () => { const t = X().tex ? X().tex('bone') : null; return mk('bone', Object.assign({ color: 0xb8aa8e, roughness: 0.88 }, t ? { map: t.map, normalMap: t.normalMap } : {})); };
  const once = (fn) => { let o = null; return () => o || (o = fn()); };
  // a thing held in both hands (or hung from one) is laid in the view's own space, not in one hand's: at p, turned r, s its size
  const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  function inView(o, arm, p, r, s) {
    if (!o || !arm) return;
    o.matrixAutoUpdate = false; arm.hand.updateWorldMatrix(true, false); arm.g.parent.updateWorldMatrix(true, false);
    _m1.copy(arm.hand.matrixWorld).invert().multiply(arm.g.parent.matrixWorld);
    _m2.compose(_p.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _s.setScalar(s));
    o.matrix.multiplyMatrices(_m1, _m2); o.matrixWorldNeedsUpdate = true;
  }
  // laid through both fists: from the right one's grip to the left one's, its own +z along that way, its point z0 at the right
  const _g1 = new THREE.Vector3(), _g2 = new THREE.Vector3(), _z = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3();
  function through(o, rig, z0, s) {
    if (!o) return;
    o.matrixAutoUpdate = false; const root = rig.L.g.parent; root.updateWorldMatrix(true, false);
    for (const [a, v] of [[rig.R, _g1], [rig.L, _g2]]) { a.hand.updateWorldMatrix(true, false); root.worldToLocal(a.hand.localToWorld(v.set(0.008, -0.052, -0.076))); }
    _z.subVectors(_g2, _g1).normalize(); _x.set(0, 1, 0).cross(_z).normalize(); _y.crossVectors(_z, _x);
    _m2.makeBasis(_x, _y, _z); _m2.scale(_s.setScalar(s)); _m2.setPosition(_p.copy(_g1).addScaledVector(_z, -z0 * s));
    _m1.copy(rig.L.hand.matrixWorld).invert().multiply(root.matrixWorld); o.matrix.multiplyMatrices(_m1, _m2); o.matrixWorldNeedsUpdate = true;
  }
  // where a wrist is now, in the view (x, y, z)
  const wrist = (arm) => { const q = arm.sol.W; return [q.x * arm.side, q.y, q.z]; };

  // ================================================ タレット
  // set down where it will stand, turned the way you face, and as far as it sees from there
  const RAYS = 72, _o = new THREE.Vector3(), _d = new THREE.Vector3();
  function sight(s, c) {
    const T = C.TURRET, L = s.rays || (s.rays = { r: new Float32Array(RAYS), i: -1 }), n = L.i < 0 ? RAYS : 24;
    if (L.i < 0) L.i = 0;
    _o.set(c.x, c.y + T.y + 0.05, c.z);
    for (let k = 0; k < n; k++) { const i = L.i, a = -i / RAYS * TAU, h = G.world.raycast(_o, _d.set(Math.cos(a), 0, Math.sin(a)), T.range); L.r[i] = h ? h.t : T.range; L.i = (i + 1) % RAYS; }
    const pts = [];
    for (let i = 0; i < RAYS; i++) { const a = -i / RAYS * TAU, r = Math.max(0.5, L.r[i] - 0.12); pts.push([c.x + Math.cos(a) * r, c.z + Math.sin(a) * r]); }
    return { pts, y: c.y, closed: true, fade: 0.35, k: 0.7 };
  }
  const turretSpot = (sk, s) => {
    const q = SC.aimAt(6), c = q.p, f = level(), L = [], tw = A.skm(sk.id).x_twin;
    for (const k of tw ? [-1.2, 1.2] : [0]) { const x = c.x - f.z * k, z = c.z + f.x * k, y = floorY(x, c.y + 0.8, z); L.push([x, z, 0.52, y > -50 ? y : c.y]); }
    return { ok: q.ok, at: c, r: 1, noCross: true, marks: L, loops: q.ok ? [sight(s, c)] : [], ghost: O0, yaw: 0, face: P().yaw + Math.PI };
  };
  const turretGhost = ghosts(2, () => {
    const S = C.turretGeo(), Ge = X().Geo, g = new THREE.Group(), T = C.TURRET;
    g.add(new THREE.Mesh(turretGhost.legs = turretGhost.legs || Ge.merge([S.legs, S.shoes]), SC.ghostMat(false)));
    const h = new THREE.Mesh(turretGhost.head = turretGhost.head || Ge.merge([S.stock, S.irons]), SC.ghostMat(false)); h.position.y = T.y; g.add(h);
    return g;
  });
  const turretFx = (s) => { seat(s.gh, s.spot && s.spot.marks, 0); if (s.gh && s.spot) for (const g of s.gh.children) g.children[1].rotation.y = s.spot.face; };
  // the crossbow of it carried before the body, the left hand under its fore-end and the right round its tail
  const bowProp = once(() => { const S = C.turretGeo(), g = new THREE.Group(); g.add(new THREE.Mesh(S.stock, wood()), new THREE.Mesh(S.irons, iron())); return quiet(g); });
  const BOW_L = Object.assign(fist([0.165, -0.235, -0.51], [0.24, 0.16, -1], [0.44, -0.4, -0.36]), { f: 'hold' }), BOW_R = Object.assign(fist([0.215, -0.3, -0.26], [-0.24, 0.16, -1], [0.42, -0.5, -0.04]), { f: 'hold' });
  const bowAt = (c, rig) => through(c.prop, rig, -0.42, 0.5);
  CH.move('turret_aim', { take: 0.28, prop: bowProp, a: BOW_L, start: { p: [0.2, -0.56, -0.24], q: BOW_L.q, f: 'relax' }, from: { p: [0.13, -0.42, -0.42], q: BOW_L.q, f: 'relax' },
    off: { a: BOW_R, start: { p: [0.24, -0.58, -0.24], q: BOW_R.q, f: 'relax', el: BOW_R.el }, from: { p: [0.225, -0.45, -0.26], q: BOW_R.q, f: 'relax', el: BOW_R.el } }, tick: (c, t, rig) => bowAt(c, rig), sway: 0.004, shake: [0.0008, 0.0008, 0.0008],
    body: { a: { d: 0.016, p: -0.01 } } });
  // let go: heaved forward and down onto its stand, the hands open round it and drawn back
  CA.move('turret_set', () => {
    const r = 0.12, k = (a, z) => [Object.assign({ t: 0 }, a), { t: r, p: [a.p[0] + 0.02, a.p[1] + 0.035, a.p[2] - z], q: a.q, f: a.f, el: a.el, e: 'i', on: true }, { t: r + 0.1, p: [a.p[0] + 0.07, a.p[1] + 0.02, a.p[2] - z], f: 'splay', e: 'o' }, { t: 0.38, p: [a.p[0] + 0.09, a.p[1] - 0.08, a.p[2] + 0.02], f: 'relax', e: 's' }, { t: 0.66, p: 'rest', q: REST_Q, f: 'rest', e: 'i' }];
    return { dur: 0.66, rel: r, hit: r, release: true, both: true, prop: bowProp, relP: [0, -0.2, -0.6], main: k(BOW_L, 0.09), off: k(BOW_R, 0.13), tick: (c, t, rig) => { if (c.prop) c.prop.visible = t < r; bowAt(c, rig); },
      body: [{ t: 0, d: 0.016, p: -0.01 }, { t: r + 0.02, d: 0.05, p: -0.05, f: 0.05 }, { t: 0.36, d: 0.016, p: -0.012, f: 0.012 }, { t: 0.66 }], jolt: [[r, 0.05]], snd: [[0, 'cl', 1], [0.03, 'sw', 0.18, 0.16]] };
  });

  // ================================================ スケルトン召喚、亡者の軍勢
  // the dead where they will climb out: up to CALL m off along the floor, the ring they stand in round it
  const CALL = 8;
  const deadSpot = (r, more) => (sk) => { const p = pOf(sk), n = p.n + (A.skm(sk.id).x_more ? more : 0), q = SC.nearAt(CALL); return { ok: q.ok, at: q.p, r: 1, noCross: true, loops: [], marks: stand(q.p, r, n), ghost: O0, yaw: 0, face: P().yaw + Math.PI }; };
  // (one of them standing, melted into one surface; made at the first use)
  const deadGeo = once(() => {
    const m = G.enemies.buildModel(G.ENEMY_BY_ID.skeleton_bone, { ally: true }), L = [];
    try { m.animate({ walk: 0, moving: false, atk: 0, t: 0, flinch: 0, state: 'chase' }); } catch (e) { /* as it was built */ }
    m.group.updateMatrixWorld(true);
    m.group.traverse((o) => {
      if (!o.isMesh || !o.geometry.attributes.position || (o.material && o.material.transparent)) return;
      for (let q = o; q; q = q.parent) if (!q.visible) return;
      const g0 = o.geometry, p0 = g0.attributes.position, pos = new Float32Array(p0.count * 3), g = new THREE.BufferGeometry(), v = new THREE.Vector3();
      for (let i = 0; i < p0.count; i++) { v.fromBufferAttribute(p0, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (g0.index) g.setIndex(g0.index);
      if (g0.attributes.normal) g.setAttribute('normal', g0.attributes.normal);
      L.push(g);
    });
    const g = X().Geo.merge(L); g.userData.shared = true; return g;
  });
  const deadGhost = (n) => ghosts(n, () => new THREE.Mesh(deadGeo(), SC.ghostMat(false)));
  const deadFx = (s) => seat(s.gh, s.spot && s.spot.marks, s.spot ? s.spot.face : 0);

  // a bundle of finger bones on a cord, hung from the fist over the ground they are called out of
  const bonesProp = once(() => {
    const Ge = X().Geo, rod = Ge.rod, L = [], c = [];
    const one = (x, z, l, a, r) => { const b = [rod([0, 0, 0], [0, -l, 0], r, 7, r * 0.82), Ge.xf(new THREE.SphereGeometry(r * 1.6, 8, 6), [0, 0, 0], null, [1, 0.8, 1]), Ge.xf(new THREE.SphereGeometry(r * 1.45, 8, 6), [0, -l, 0], null, [1, 0.75, 1])]; for (const g of b) L.push(Ge.xf(g, [x, -0.035, z], [a, 0, x * 5])); };
    one(0, 0.006, 0.098, 0.1, 0.0068); one(0.015, -0.004, 0.082, -0.12, 0.0062); one(-0.015, -0.002, 0.088, 0.05, 0.0064); one(0.007, 0.014, 0.07, 0.3, 0.0056); one(-0.009, -0.014, 0.076, -0.3, 0.0058);
    for (const s of [-1, 1]) c.push(rod([s * 0.004, 0.03, 0], [s * 0.011, -0.038, 0], 0.0022, 5));
    for (const y of [-0.046, -0.052, -0.058]) c.push(Ge.xf(new THREE.TorusGeometry(0.0225, 0.0024, 5, 16), [0, y, 0], [Math.PI / 2, 0.08, 0]));
    const g = new THREE.Group(); g.add(new THREE.Mesh(Ge.weld(Ge.merge(L)), bone()), new THREE.Mesh(Ge.merge(c), mk('cord', { color: 0x33261a, roughness: 0.95 }))); return quiet(g);
  });
  const HANG = { p: [0.14, -0.095, -0.52], q: [0.1, 0.05, -0.12], f: 'fist' };
  const bonesAt = (c, t, rig, k) => { const w = wrist(rig.L); inView(c.prop, rig.L, [w[0] + 0.012, w[1] - 0.075 + (k || 0), w[2] - 0.082], [0.1 * Math.sin(t * 2.3) + 0.05 * Math.sin(t * 5.1), 0.4 * Math.sin(t * 0.9), 0.13 * Math.sin(t * 1.9 + 0.6)], 1.15); };
  CH.move('summon_aim', { prop: bonesProp, a: HANG, sway: 0.006, shake: [0.0008, 0.0008, 0.0008], tick: (c, t, rig) => bonesAt(c, t, rig), body: { a: { d: 0.014, f: 0.014, p: -0.014 } } });
  // the cord jerked up and the bones let fall out of the opening hand; then the hand drawn up over them, the fingers curling, as the dead come
  CA.move('summon_go', () => ({ dur: 1.0, hit: 0.1, prop: bonesProp, main: [
    Object.assign({ t: 0 }, HANG),
    { t: 0.1, p: [0.14, -0.09, -0.5], q: [0.3, 0.05, -0.1], f: 'fist', e: 'o', on: true },
    { t: 0.2, p: [0.14, -0.175, -0.53], q: [0.05, 0, 0.02], f: 'splay', e: 'i' },
    { t: 0.34, p: [0.14, -0.18, -0.52], q: [0.16, 0, 0.05], f: 'relax', e: 's', s: 0.0012 },
    { t: 0.56, p: [0.14, -0.1, -0.49], q: [0.35, 0, 0.05], f: 'clawOpen', e: 's', s: 0.002 },
    { t: 0.64, p: [0.14, -0.06, -0.48], q: [0.3, 0, 0.05], f: 'claw', e: 'o' },
    { t: 0.74, p: [0.14, -0.07, -0.48], e: 's' },
    { t: 1.0, p: 'grip', f: 'grip', e: 's' }],
    tick: (c, t, rig) => { if (!c.prop) return; const f = Math.max(0, t - 0.17); c.prop.visible = f < 0.3; if (f <= 0) bonesAt(c, t, rig); else { if (!c.dropAt) { const w = wrist(rig.L); c.dropAt = [w[0] + 0.012, w[1] - 0.075, w[2] - 0.082]; } inView(c.prop, rig.L, [c.dropAt[0], c.dropAt[1] - 0.4 * f - 4.2 * f * f, c.dropAt[2] - 0.2 * f], [f * 5, f * 3, f * 2], 1.15); } },
    body: [{ t: 0, d: 0.014, f: 0.014, p: -0.014 }, { t: 0.2, p: -0.03, d: 0.014 }, { t: 0.56, p: 0.0, d: 0.0 }, { t: 0.66, p: 0.025, d: -0.008 }, { t: 1.0 }],
    jolt: [[0.64, 0.04]], snd: [[0, 'cl', 0.8], [0.04, 'sw', 0.14, 0.1], [0.3, 'cl', 0.7], [0.58, 'sw', 0.18, 0.12]] }));

  // a skull carried in both hands, looked in the face
  const skullProp = once(() => { const b = X().bones(), g = new THREE.Group(), i = new THREE.Group(); i.add(new THREE.Mesh(b.skull, bone())); const j = new THREE.Mesh(b.jaw, bone()); j.rotation.x = 0.03; i.add(j); i.position.y = -0.06; g.add(i); return quiet(g); });
  const SK_H = { p: [0.115, -0.2, -0.44], q: [0.12, 0.42, -1.2], f: 'hold', el: [0.36, -0.36, -0.12] }; // (its face to you)
  const skullAt = (c, rig, r) => { const L = wrist(rig.L), R = wrist(rig.R); inView(c.prop, rig.L, [(L[0] + R[0]) / 2, (L[1] + R[1]) / 2 + 0.03, (L[2] + R[2]) / 2 - 0.095], [r, 0.12, 0.03], 0.86); };
  CH.move('ult_legion_aim', { take: 0.3, t2: 0.7, t3: 1.4, prop: skullProp, a: SK_H, start: { p: [0.17, -0.56, -0.22], q: SK_H.q, f: 'hold' }, from: { p: [0.14, -0.4, -0.36], q: SK_H.q, f: 'hold' },
    off: { start: { p: [0.17, -0.56, -0.22], q: SK_H.q, f: 'hold' }, from: { p: [0.14, -0.4, -0.36], q: SK_H.q, f: 'hold' } }, sway: 0.006, shake: [0.001, 0.001, 0.001], tick: (c, t, rig) => skullAt(c, rig, -0.42), body: { a: { d: 0.03, p: -0.03, f: 0.01 } } });
  // it is turned over and pressed face down into the earth, and the rest is the raising (castanim_ults.js u_legion)
  CA.move('ult_legion_go', () => {
    const m = CA.MOVES.u_legion({}), k = (L) => [Object.assign({ t: 0 }, SK_H), { t: 0.07, p: [0.12, -0.15, -0.42], q: SK_H.q, f: 'hold', e: 'o' }, { t: 0.2, p: [0.115, -0.33, -0.5], q: [-0.2, 0.2, -0.9], f: 'hold', e: 'i', on: true }, { t: 0.3, p: [0.13, -0.29, -0.5], q: [-0.2, 0, -0.4], f: 'claw', e: 'o', s: 0.002 }].concat(L.filter((q) => q.t > 0.4));
    return Object.assign(m, { prop: skullProp, main: k(m.main), off: k(m.off), tick: (c, t, rig) => { if (!c.prop) return; c.prop.visible = t < 0.24; skullAt(c, rig, -0.42 + 1.6 * Math.min(1, t / 0.18)); }, body: [{ t: 0, d: 0.03, p: -0.03, f: 0.01 }].concat(m.body.slice(1)) });
  });

  // ================================================ 地雷散布
  // thrown up at 4 m/s and falling at 18, each at 7 to 10 m/s along the floor: how hard goes with how far off you aim, a little more or
  // less for each (settled as they are taken in hand), and each is shown where it comes down
  const MINE_G = 18, MINE_UP = 4, MINE_V = [7, 10], _a = new THREE.Vector3(), _b = new THREE.Vector3();
  // (its flight up to what it meets: { p, up: it lies on a floor }, null over an edge)
  function lob(o, v) {
    const dt = 1 / 30, g = MINE_G * G.gravK(); _a.copy(o);
    for (let i = 0, vy = v.y; i < (G.gravK() < 1 ? 120 : 60); i++, vy -= g * dt) {
      _b.set(v.x * dt, vy * dt - g * dt * dt / 2, v.z * dt); const l = _b.length(), h = G.world.raycast(_a, _b.divideScalar(l), l + 0.05);
      if (h) return { p: h.point.clone(), up: h.normal.y > 0.5 };
      _a.addScaledVector(_b, l); if (_a.y < G.world.killY) return null;
    }
    return null;
  }
  const mineSpot = (sk, s) => {
    const p = pOf(sk), m = A.skm(sk.id), fan = A.mineFan(sk, p), f = level(), o = P().handPos(), q = SC.aimAt(14), R = 4 * (1 + m.area + (P().stats.skillRad || 0)) * (1 + (P().stats.explosionRadius || 0));
    if (!s.jit || s.jit.length !== fan.length) s.jit = fan.map(() => U.rand(-0.8, 0.8));
    const mg = MINE_G * G.gravK(), T = (MINE_UP + Math.sqrt(MINE_UP * MINE_UP + 2 * mg * Math.max(0, o.y - P().pos.y))) / mg, v0 = U.clamp(Math.hypot(q.p.x - o.x, q.p.z - o.z) / T, MINE_V[0], MINE_V[1]);
    const way = fan.map((a, i) => { const d = f.clone().applyAxisAngle(V(0, 1, 0), a).multiplyScalar(U.clamp(v0 + s.jit[i], MINE_V[0], MINE_V[1])); d.y = MINE_UP; return d; });
    const hit = way.map((v) => lob(o, v)), on = hit.filter(Boolean), y = P().pos.y;
    return { ok: true, at: P().pos, way, land: hit.map((h) => (h && h.up ? h.p : null)), marks: on.map((h) => [h.p.x, h.p.z, 0.24, h.p.y]), loops: union(on.map((h) => [h.p.x, h.p.z, R]), on.length ? on[on.length >> 1].p.y : y, { fade: 0.9 }) };
  };
  // three of them held fanned between the fingers, the palm up; flung out across the body from the hip
  const minesProp = once(() => {
    const g = new THREE.Group(), geo = C.mineGeo(), M = iron(), lamp = mk('mineLamp', { color: 0x1a0402, emissive: 0xff3818, emissiveIntensity: 1.6 });
    for (let i = 0; i < 3; i++) { const o = new THREE.Group(), a = new THREE.Mesh(geo, M), b = new THREE.Mesh(PG().sph, lamp); b.position.y = 0.24; b.scale.setScalar(0.11); o.add(a, b); o.scale.setScalar(0.048); o.position.set(-0.05 + i * 0.045, -0.052 - i * 0.02, -0.085 - i * 0.03); o.rotation.set(Math.PI + 0.12, 0, 0.5 - i * 0.42); g.add(o); }
    return quiet(g);
  });
  const MINE_H = { p: [0.21, -0.235, -0.44], q: [0.38, 0.16, 2.8], f: 'hold', el: [0.36, -0.44, -0.08] };
  CH.move('mines_aim', { prop: minesProp, a: MINE_H, sway: 0.005, shake: [0.0008, 0.0008, 0.0008], tick: (c, t) => { if (c.prop) c.prop.visible = t > 0.09; }, body: { a: { d: 0.014, y: -0.014, p: -0.006 } } });
  CA.move('mines_sow', () => {
    const m = CA.MOVES.sk_sow({}), r = m.rel;
    return Object.assign(m, { prop: minesProp, tick: (c, t) => { if (c.prop) c.prop.visible = t < r; } });
  });

  // ================================================ 針の山
  // the twelve places the stone comes up at, 2 m round each, along each of the ways
  const spikeSpot = (sk) => {
    const p = pOf(sk), f = level(), c = P().pos, L = [];
    for (const a of A.skm(sk.id).x_triple ? [-0.36, 0, 0.36] : [0]) { const d = f.clone().applyAxisAngle(V(0, 1, 0), a); for (let i = 1; i <= 12; i++) L.push([c.x + d.x * i * p.len / 12, c.z + d.z * i * p.len / 12, 2]); }
    return { ok: true, at: c, loops: union(L, c.y, { fade: 0.7 }) };
  };
  // the hand clawed low over the ground, the grit on it trembling up round the fingertips
  const gritProp = once(() => {
    const g = new THREE.Group(), M = mk('bit', { color: 0x5c5650, roughness: 0.9 });
    for (let i = 0; i < 12; i++) { const b = new THREE.Mesh(PG().dode, M); b.userData = { a: i * 2.39, r: 0.035 + 0.085 * ((i * 5) % 12) / 12, w: 5 + (i * 7) % 5, h: 0.012 + 0.02 * ((i * 3) % 7) / 7, s: 0.0035 + 0.004 * ((i * 4) % 5) / 5 }; g.add(b); }
    return quiet(g);
  });
  const CLAW = { p: [0.13, -0.235, -0.5], q: [0.02, 0.05, 0.06], f: 'clawOpen', el: [0.34, -0.3, -0.18] };
  const gritAt = (c, t, rig, k) => {
    if (!c.prop) return; const w = wrist(rig.L); inView(c.prop, rig.L, [w[0] + 0.012, w[1] - 0.105, w[2] - 0.12], [0, 0, 0], 1);
    const up = Math.min(1, Math.max(0, (t - 0.16) / 0.3)) * k;
    for (const b of c.prop.children) { const d = b.userData, q = Math.abs(Math.sin(t * d.w + d.a * 3)); b.visible = up > 0.02; b.position.set(Math.cos(d.a) * d.r, q * d.h * up, Math.sin(d.a) * d.r * 0.8); b.rotation.set(t * d.w * 0.7, d.a, t * d.w * 0.4); b.scale.setScalar(d.s * up); }
  };
  CH.move('spikes_aim', { prop: gritProp, a: CLAW, sway: 0.003, shake: [0.0016, 0.0016, 0.0016], tick: (c, t, rig) => gritAt(c, t, rig, 1), body: { a: { d: 0.075, p: -0.05, f: 0.02 } } });
  CA.move('spikes_go', () => ({ dur: 0.72, hit: 0.09, prop: gritProp, main: [
    Object.assign({ t: 0 }, CLAW),
    { t: 0.04, p: [0.135, -0.205, -0.48], q: [0.25, 0.05, 0.06], f: 'claw', e: 'o' },
    { t: 0.09, p: [0.13, -0.285, -0.505], q: [-0.35, 0.05, 0.08], f: 'press', e: 'i', on: true },
    { t: 0.14, p: [0.13, -0.29, -0.51], e: 'o', s: 0.003 },
    { t: 0.27, p: [0.12, -0.19, -0.54], q: [0.55, 0, 0.05], f: 'claw', e: 'o' },
    { t: 0.37, p: [0.125, -0.14, -0.56], q: [0.95, 0, 0.05], f: 'clawOpen', e: 'o' },
    { t: 0.72, p: 'grip', f: 'grip', e: 's' }],
    tick: (c, t, rig) => { if (c.prop) c.prop.visible = t < 0.26; gritAt(c, t + 0.5, rig, 1 + 5 * Math.max(0, t - 0.09)); },
    body: [{ t: 0, d: 0.075, p: -0.05, f: 0.02 }, { t: 0.1, d: 0.1, p: -0.09, f: 0.025 }, { t: 0.28, d: 0.03, p: -0.03, f: 0.035 }, { t: 0.42, p: 0.005, f: 0.01 }, { t: 0.72 }],
    jolt: [[0.09, 0.09], [0.27, 0.04]], snd: [[0, 'cl', 0.9], [0.09, 'th', 0.26], [0.2, 'sw', 0.22, 0.14]] }));

  // ================================================ 次元斬
  // along the aim from 1.2 m before the chest (its far end no lower than chest height over the floor there), or, turned, across the way
  // you face at the spot aimed at, no farther off than the other reaches
  const RIFT_W = 1.1;
  const riftSpot = (sk, s) => {
    const p = pOf(sk), m = A.skm(sk.id), len = p.len * (m.x_long ? 1.5 : 1), f = P().forward(), h = level(), side = V(-h.z, 0, h.x), chest = P().chestPos(), cuts = []; let ok = true;
    s.pose = s.rot ? 'sk_rift_aimw' : 'sk_rift_aim';
    if (!s.rot) {
      const a = chest.addScaledVector(f, 1.2), b = a.clone().addScaledVector(f, len), y = floorY(b.x, Math.max(a.y, b.y) + 0.4, b.z);
      if (y > -50 && b.y < y + 1.1) { b.y = Math.min(a.y, y + 1.1); b.copy(b.sub(a).normalize().multiplyScalar(len).add(a)); }
      cuts.push([a, b]);
      if (m.x_twin) { const c = a.clone().add(b).multiplyScalar(0.5); cuts.push([c.clone().addScaledVector(side, -len / 2), c.clone().addScaledVector(side, len / 2)]); }
    } else {
      const q = SC.aimAt(1.2 + len), c = q.p.clone(); ok = q.ok; c.y = q.a.e ? q.a.e.centerPos().y : c.y + 1.2;
      cuts.push([c.clone().addScaledVector(side, -len / 2), c.clone().addScaledVector(side, len / 2)]);
      if (m.x_twin) cuts.push([c.clone().addScaledVector(h, -len / 2), c.clone().addScaledVector(h, len / 2)]);
    }
    const c = cuts[0][0].clone().add(cuts[0][1]).multiplyScalar(0.5), y0 = floorY(c.x, c.y + 0.4, c.z); if (y0 > -50) c.y = y0;
    return { ok, at: c, r: 1, noCross: true, cuts, loops: cuts.map(([a, b]) => pill(a.x, a.z, b.x, b.z, s.rot ? c.y : P().pos.y, RIFT_W, { fade: 0.6 })), ghost: O0, yaw: 0 };
  };
  // (a thin upright leaf of air from end to end)
  const riftGhost = ghosts(2, () => { const o = new THREE.Mesh(PG().sph, SC.ghostMat(false)); o.rotation.order = 'YXZ'; return o; });
  const riftFx = (s) => { if (!s.gh) return; s.gh.children.forEach((o, i) => { const c = s.spot && s.spot.cuts[i]; o.visible = !!c; if (!c) return; const d = c[1].clone().sub(c[0]), l = d.length(); o.position.copy(c[0]).addScaledVector(d, 0.5); o.rotation.set(-Math.asin(U.clamp(d.y / l, -1, 1)), Math.atan2(d.x, d.z), 0); o.scale.set(0.05, 0.62, l / 2); }); };
  // the edge of the hand held up along the cut, the air already parted a hair before it: upright, or laid flat across
  const slitProp = once(() => {
    const g = new THREE.Group(), a = new THREE.Mesh(PG().oct3, new THREE.MeshBasicMaterial({ color: 0x050308 })), b = new THREE.Mesh(PG().oct3, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.34, 0.26, 0.6), toneMapped: false, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    g.add(a, b); return quiet(g);
  });
  const slitAt = (c, t) => { if (!c.prop) return; const u = Math.min(1, Math.max(0, (t - 0.18) / 0.16)), w = 1 + 0.25 * Math.sin(t * 23) + 0.15 * Math.sin(t * 41); c.prop.visible = u > 0; c.prop.position.set(0.006, -0.016, -0.235); c.prop.children[0].scale.set(0.0036 * w, 0.0036, 0.085 * u); c.prop.children[1].scale.set(0.0062 * w, 0.0062, 0.096 * u); };
  const EDGE = { p: [0.15, -0.155, -0.46], q: [1.12, 0.05, -1.5], f: 'blade', el: [0.33, -0.38, -0.12] }, EDGE_W = { p: [0.13, -0.17, -0.47], q: [0.22, 0.85, 0.12], f: 'blade', el: [0.4, -0.27, -0.16] };
  // (turned over from the one to the other, it goes straight there: not down and up again)
  const over = { p: [0.14, -0.16, -0.46], q: [0.75, 0.45, -0.7], f: 'blade' }, turned = () => { const c = CA.current(); return !!(c && c.id.indexOf('sk_rift_aim') === 0); };
  const edge = (a, body) => () => Object.assign({ prop: slitProp, a, sway: 0.004, shake: [0.0008, 0.0008, 0.0008], tick: slitAt, body: { a: body } }, turned() ? { from: over, take: 0.16 } : null);
  CH.move('sk_rift_aim', edge(EDGE, { d: 0.008, r: -0.008, f: 0.006 }));
  CH.move('sk_rift_aimw', edge(EDGE_W, { d: 0.014, y: 0.022, f: 0.006 }));
  CA.move('sk_rift_go', () => ({ dur: 0.66, hit: 0.07, prop: slitProp, main: [
    Object.assign({ t: 0 }, EDGE),
    { t: 0.035, p: [0.17, -0.07, -0.4], q: [1.5, 0.05, -1.55], f: 'blade', e: 'o', el: [0.36, -0.28, -0.1] },
    { t: 0.07, p: [0.11, -0.12, -0.5], q: [0.85, 0.1, -1.57], e: 'i', on: true },
    { t: 0.12, p: [0.06, -0.27, -0.46], q: [0.1, 0.1, -1.57], e: 'o' },
    { t: 0.32, p: [0.065, -0.28, -0.45], f: 'relax', e: 's' },
    { t: 0.66, p: 'grip', f: 'grip', e: 's' }],
    tick: (c, t) => { if (c.prop) c.prop.visible = t < 0.1; },
    body: [{ t: 0, d: 0.008, r: -0.008, f: 0.006 }, { t: 0.04, p: 0.018, d: -0.006 }, { t: 0.1, p: -0.035, d: 0.016, f: 0.025 }, { t: 0.32, p: -0.01 }, { t: 0.66 }],
    jolt: [[0.07, 0.06]], snd: [[0, 'cl', 0.9], [0.02, 'sw', 0.34, 0.14]] }));
  CA.move('sk_rift_gow', () => ({ dur: 0.66, hit: 0.07, prop: slitProp, main: [
    Object.assign({ t: 0 }, EDGE_W),
    { t: 0.035, p: [0.05, -0.165, -0.42], q: [0.15, 1.05, 0.12], f: 'blade', e: 'o', el: [0.38, -0.25, -0.18] },
    { t: 0.07, p: [0.13, -0.15, -0.54], q: [0.12, 0.25, 0.1], e: 'i', on: true },
    { t: 0.13, p: [0.33, -0.16, -0.42], q: [0.1, -0.65, 0.08], e: 'o', el: [0.42, -0.28, -0.12] },
    { t: 0.26, p: [0.34, -0.3, -0.3], q: [0.25, -0.3, -0.6], f: 'relax', e: 's' },
    { t: 0.42, p: [0.22, -0.4, -0.34], q: [0.4, 0.1, -1.4], f: 'relax', e: 's' },
    { t: 0.66, p: 'grip', f: 'grip', e: 's' }],
    tick: (c, t) => { if (c.prop) c.prop.visible = t < 0.1; },
    body: [{ t: 0, d: 0.014, y: 0.022, f: 0.006 }, { t: 0.04, y: 0.032, r: 0.006 }, { t: 0.12, y: -0.034, r: -0.012, f: 0.022 }, { t: 0.34, y: -0.008 }, { t: 0.66 }],
    jolt: [[0.07, 0.06]], snd: [[0, 'cl', 0.9], [0.02, 'sw', 0.36, 0.16]] }));

  // ================================================ 衛星砲
  // a hand-held pointer: a black tube with a ribbed grip, a red glass at its end
  const lampProp = once(() => {
    const Ge = X().Geo, g = new THREE.Group(), i = new THREE.Group(), L = [Ge.lathe([[0.0004, -0.085], [0.013, -0.085], [0.0155, -0.08], [0.0155, -0.055], [0.0142, -0.052], [0.0142, 0.05], [0.0165, 0.056], [0.0195, 0.066], [0.0205, 0.072], [0.0205, 0.098], [0.0165, 0.098], [0.0165, 0.09], [0.0004, 0.09]], 18)];
    for (let k = 0; k < 9; k++) L.push(Ge.xf(new THREE.TorusGeometry(0.0144, 0.0013, 5, 18), [0, -0.044 + k * 0.0105, 0], [Math.PI / 2, 0, 0]));
    L.push(Ge.xf(X().makeRbox(0.007, 0.014, 0.007, 0.002, 1), [0, 0.062, 0.02]));
    const lens = new THREE.Mesh(Ge.lathe([[0.0004, 0.0945], [0.009, 0.0935], [0.0163, 0.091]], 18), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.16, 0.08), toneMapped: false, side: THREE.DoubleSide }));
    i.add(new THREE.Mesh(Ge.merge(L), mk('tube', { color: 0x191a1c, roughness: 0.42, metalness: 0.7 })), lens); i.rotation.z = -Math.PI / 2; const h = new THREE.Group(); h.add(i); h.rotation.y = -KIT.SLANT; h.position.set(0.008, -0.052, -0.076); g.add(h);
    return quiet(g);
  });
  // (held overhand, the forearm laid across: the light out of the little finger's side)
  // (its red dot on the floor: you alone see it)
  const dotFx = (s) => { const q = s.spot && s.spot.at; if (q && s.spot.ok) G.fx.add.spawn(q.x, q.y + 0.06, q.z, 0, 0, 0, 0.05, 0.3, 0.26, 2.6, 0.16, 0.08, 1, 0, 0); };
  const LAMP = () => Object.assign(fist([0.155, -0.145, -0.47], [0.1, -0.02, 1], [0.42, -0.27, -0.32]), { f: KIT.gripFist() });
  CH.move('ult_orbital_aim', () => ({ t2: 0.7, t3: 1.4, prop: lampProp, a: LAMP(), sway: 0.0035, shake: [0.0007, 0.0007, 0.0007], body: { a: { f: 0.018, y: 0.006, p: -0.006 } } }));
  // pushed at the spot and kept on it as the beam comes down and follows it
  CA.move('ult_orbital_go', () => {
    const a = LAMP(), at = (t, x, y, z, o) => Object.assign({ t, p: [a.p[0] + x, a.p[1] + y, a.p[2] + z], q: a.q, f: a.f, el: a.el }, o);
    return { dur: 1.55, hit: 0.12, prop: lampProp, main: [at(0, 0, 0, 0), at(0.05, 0.004, -0.004, 0.03, { e: 'o' }), at(0.12, -0.012, 0.022, -0.045, { e: 'i', on: true }), at(0.18, -0.01, 0.02, -0.04, { e: 'b', s: 0.0014 }), at(0.7, -0.016, 0.022, -0.043, { e: 's', s: 0.0014 }), at(1.2, -0.008, 0.02, -0.041, { e: 's', s: 0.0014 }), { t: 1.55, p: 'grip', f: 'grip', e: 's' }],
      tick: (c, t) => { if (c.prop) c.prop.visible = t < 1.4; }, body: [{ t: 0, f: 0.018, y: 0.006, p: -0.006 }, { t: 0.13, f: 0.045, p: -0.015, y: 0.01 }, { t: 0.7, f: 0.035, p: -0.012, y: 0.004 }, { t: 1.2, f: 0.035, p: -0.012 }, { t: 1.55 }], jolt: [[0.12, 0.07]], snd: [[0, 'cl', 0.9], [0.05, 'cl', 1.3]] };
  });

  // ================================================ ブリンク
  // yourself, standing where it ends, and the floor under it (its blast's reach with 到着の衝撃)
  const blinkSpot = (sk) => {
    const at = A.blinkTo(pOf(sk).range), y = floorY(at.x, at.y + 0.4, at.z), fl = y > -50 ? V(at.x, y, at.z) : null, far = at.distanceTo(P().pos), o = { ok: true, at: fl || at, ghost: at, yaw: P().yaw + Math.PI, far, noCross: true, loops: [], marks: fl ? [[at.x, at.z, 0.42, y]] : [] };
    if (fl && A.skm(sk.id).x_arrive) { const r = 4 * (1 + (P().stats.explosionRadius || 0)); o.loops = SC.ringAt(fl, r).loops; }
    return o;
  };
  const blinkFx = (s) => { if (s.gh) s.gh.visible = !!(s.spot && s.spot.far > 1.6); };
  const TWO = { p: [0.235, -0.165, -0.38], q: [0.95, 0.3, -1.25], f: 'seal', el: [0.38, -0.36, -0.06] };
  // two fingers up, drawn back beside the shoulder, the shoulder turned after them; flicked out at the place
  CH.move('blink_aim', { take: 0.2, a: TWO, sway: 0.004, shake: [0.0012, 0.0012, 0.0012], body: { a: { d: 0.012, y: 0.026, f: -0.012, r: -0.006 } } });
  CA.move('blink_go', () => ({ dur: 0.46, hit: 0.06, main: [
    Object.assign({ t: 0 }, TWO),
    { t: 0.06, p: [0.13, -0.125, -0.55], q: [0.22, 0.25, -1.35], f: 'seal', e: 'i', on: true },
    { t: 0.13, p: [0.135, -0.135, -0.53], q: [0.35, 0.2, -1.3], f: 'fist', e: 'o' },
    { t: 0.27, p: [0.16, -0.2, -0.52], q: [0.45, 0.15, -1.2], f: 'relax', e: 's' },
    { t: 0.46, p: 'grip', f: 'grip', e: 's' }],
    body: [{ t: 0, d: 0.012, y: 0.026, f: -0.012, r: -0.006 }, { t: 0.07, f: 0.036, p: -0.006, y: -0.004 }, { t: 0.2, f: 0.008 }, { t: 0.46 }],
    snd: [[0, 'cl', 0.7], [0.02, 'sw', 0.18, 0.12]] }));

  // ================================================ 雷落とし
  // where it comes down: the same steps player.js takes in the air (update, physics), with the keys as they are held now; null: no floor
  // under it (it is leapt all the same). Set down again within the first quarter second (a ledge close by), the blow waits for the end of
  // it (abilities.js), and the feet run on over the floor till then
  const LEAD = 1 / 288, SIM = 1 / 60, _v = new THREE.Vector3(), _vm = new THREE.Vector3(), _pp = new THREE.Vector3();
  const downNow = (k) => (G.input.down(k) ? 1 : 0);
  SC.leapLand = function (sk) {
    const p = P(), w = G.world, st = p.stats, g = 22 * (st.lowGrav > 0 ? 0.55 : 1) * G.gravK(), lf = 0.5 - LEAD / SIM, still = !!(p.holdsStill && p.holdsStill());
    const fw = still ? 0 : downNow('forward') - downNow('back'), rt = still ? 0 : downNow('right') - downNow('left'), sn = Math.sin(p.yaw), cs = Math.cos(p.yaw);
    let wx = -sn * fw + cs * rt, wz = -cs * fw - sn * rt; const wl = Math.hypot(wx, wz); if (wl > 0) { wx /= wl; wz /= wl; }
    const ac = G.MOVE_BASE.air, top = p.walkSpeed(), free = wl === 0 && !p.has('m_bunny'), drag = Math.exp(-0.6 * SIM), pos = _pp.copy(p.pos), v = _v.copy(A.leapVel(sk)), pp0 = w.pp;
    let coy = p.coyote, out = null, on = false, wt = w.windAir ? w.wind.up() : 0;
    w.pp = true;
    try {
      for (let i = 1; i <= (G.gravK() < 1 ? 420 : 210); i++) {
        coy -= SIM;
        const x0 = v.x, z0 = v.z, cur = Math.hypot(x0, z0);
        if (on) {
          const dx = wx * top - v.x, dz = wz * top - v.z, dl = Math.hypot(dx, dz), st1 = Math.min(1, (wl > 0 ? 70 : 45) * (p.fieldSlip || 1) * SIM / (dl || 1)); v.x += dx * st1; v.z += dz * st1;
        } else {
          v.x += wx * ac * SIM; v.z += wz * ac * SIM;
          const nl = Math.hypot(v.x, v.z), cap = Math.max(cur, top); if (nl > cap) { v.x *= cap / nl; v.z *= cap / nl; }
          if (free) { v.x *= drag; v.z *= drag; }
        }
        v.y -= g * SIM;
        const vm = _vm.set(v.x - (v.x - x0) * lf, v.y + g * SIM * lf, v.z - (v.z - z0) * lf);
        if (w.windAir && !on) { wt += SIM; const q = w.wind.air(wt, wl > 0); vm.x += w.wind.x * q; vm.z += w.wind.z * q; }
        const mx = vm.x, my = vm.y, mz = vm.z;
        for (let k = 0; k < 2; k++) w.moveBox(pos, vm, SIM / 2, p.hw, p.height, { canStep: on || coy > 0, stepH: 0.5 });
        if (mx !== 0 && vm.x === 0) v.x = 0; if (my !== 0 && vm.y === 0) v.y = 0; if (mz !== 0 && vm.z === 0) v.z = 0;
        const gy = w.groundAt(pos, p.hw, 0.08);
        p.clampBounds(pos);
        on = gy > -Infinity && pos.y - gy < 0.06 && v.y <= 0.01;
        if (on) { pos.y = Math.max(pos.y, gy); v.y = 0; if (i * SIM > 0.25) { out = { p: V(pos.x, gy, pos.z), t: i * SIM }; break; } }
        if (pos.y < w.killY) break;
      }
    } finally { w.pp = pp0; }
    return out;
  };
  const leapSpot = (sk) => { const l = SC.leapLand(sk); if (!l) return null; const o = SC.ringAt(l.p, pOf(sk).r * (1 + (P().stats.explosionRadius || 0))); o.land = l; return o; };
  // both fists drawn back low at the hips over bent knees, sparks running over them
  const SPK = 4, SEG = 7, spark = () => { const g = new THREE.Group(), M = spark.m = spark.m || new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 1.7, 3.0), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); for (let i = 0; i < SPK * SEG; i++) g.add(new THREE.Mesh(PG().box, M)); return quiet(g); };
  const sparkR = once(spark), sparkL = once(spark), _fw = new THREE.Vector3(0, 0, 1), _sa = new THREE.Vector3(), _sb = new THREE.Vector3(), _sd = new THREE.Vector3();
  // (each a thin crooked thread close over the glove, from the knuckles towards the wrist or round them, struck anew some twenty times a second)
  function crackle(g, t, k) {
    const n = Math.floor(t * 22); if (g.userData.n === n) return; g.userData.n = n;
    for (let j = 0; j < SPK; j++) {
      const on = Math.random() < k, along = Math.random() < 0.5; let a = (Math.random() - 0.5) * Math.PI + Math.PI / 2, z = along ? -0.115 : -0.05 - Math.random() * 0.06;
      const set = (v) => { const r = 0.041 + Math.random() * 0.012; v.set(0.004 + Math.cos(a) * r * 1.05, -0.03 + Math.sin(a) * r, z); };
      set(_sa);
      for (let i = 0; i < SEG; i++) {
        const m = g.children[j * SEG + i]; m.visible = on; if (!on) continue;
        a += along ? (Math.random() - 0.5) * 0.5 : 0.1 + Math.random() * 0.34; z += along ? 0.007 + Math.random() * 0.012 : (Math.random() - 0.5) * 0.016; set(_sb);
        const l = _sd.subVectors(_sb, _sa).length() || 1e-4, w = 0.001 * (1 - 0.7 * i / SEG); m.position.addVectors(_sa, _sb).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(_fw, _sd.divideScalar(l)); m.scale.set(w, w, l * 1.05); _sa.copy(_sb);
      }
    }
  }
  const FST = { p: [0.245, -0.2, -0.4], q: [0.45, 0.2, -1.1], f: 'fist', el: [0.4, -0.34, -0.02] };
  CH.move('leap_aim', { take: 0.22, prop: sparkR, a: FST, start: { p: [0.26, -0.5, -0.2], q: FST.q, f: 'relax' }, from: { p: [0.27, -0.34, -0.33], q: FST.q, f: 'fist' },
    off: { start: { p: [0.26, -0.5, -0.2], q: FST.q, f: 'relax' }, from: { p: [0.27, -0.34, -0.33], q: FST.q, f: 'fist' } }, sway: 0.003, shake: [0.002, 0.002, 0.002],
    tick: (c, t, rig) => { const k = Math.min(0.75, Math.max(0, (t - 0.12) * 2)); if (c.prop) crackle(c.prop, t, k); const g = sparkL(); if (g.parent !== rig.R.hand) rig.R.hand.add(g); crackle(g, t + 0.02, k); },
    body: { a: { d: 0.1, p: 0.012, f: -0.012 } } });

  SC.set({
    turret: { k: 'place', spot: turretSpot, ghost: turretGhost, fx: turretFx },
    summon: { k: 'place', spot: deadSpot(2, 3), ghost: deadGhost(6), fx: deadFx, go: 'summon_go' },
    ult_legion: { k: 'place', spot: deadSpot(2.5, 5), ghost: deadGhost(11), fx: deadFx, go: 'ult_legion_go' },
    mines: { k: 'place', spot: mineSpot, say: '距離と向きを指定' },
    spikes: { k: 'place', spot: spikeSpot, go: 'spikes_go', say: '向きを指定' },
    sk_rift: { k: 'place', turn: true, spot: riftSpot, ghost: riftGhost, fx: riftFx, go: (s) => (s.rot ? 'sk_rift_gow' : 'sk_rift_go'), say: '場所と向きを指定' },
    ult_orbital: { k: 'place', spot: zone(70), fx: dotFx, go: 'ult_orbital_go', say: '撃ち始めの場所を指定' },
    blink: { k: 'peek', spot: blinkSpot, fresh: true, ghost: () => (G.avatar && G.avatar.shade ? G.avatar.shade(SC.ghostMat(false)) : null) || new THREE.Group(), fx: blinkFx, go: 'blink_go', say: '行き先を表示' },
    leap: { k: 'peek', spot: leapSpot, off: () => { const g = sparkL(); if (g.parent) g.parent.remove(g); }, say: '着地点を表示' },
  });
  const T = {}; for (const id of ['turret_aim', 'summon_aim', 'summon_go', 'ult_legion_aim', 'ult_legion_go', 'mines_aim', 'spikes_aim', 'spikes_go', 'sk_rift_aim', 'sk_rift_aimw', 'sk_rift_go', 'sk_rift_gow', 'ult_orbital_aim', 'ult_orbital_go', 'blink_aim', 'blink_go', 'leap_aim']) T[id] = { m: id };
  T.turret = { m: 'turret_set' }; T.mines = { m: 'mines_sow' };
  CA.table(T);
})();
