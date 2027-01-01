'use strict';
// Moves of the foes of one field each (foemoves.js; their first blows: fieldfoes.js): the vulture, the castle's archer, the scarecrow, the
// drowned, the rime wraith, the pikeman, the chained dead, the lineman.
(function () {
  const E = G.enemies, MV = G.FoeMoves, H = MV.H, U = G.U, V = U.V, R = U.rand, sin = Math.sin, cos = Math.cos, bump = MV.bump, ease = MV.ease, c01 = MV.c01;
  const FX = () => G.fx, WARN = 0xff6040, TAU = Math.PI * 2, PI = Math.PI, UP = V(0, 1, 0);
  const lvl = (toT, h) => Math.abs(toT.y) < h, lerp = (a, b, k) => a + (b - a) * k;
  const dirTo = (toT) => H.flat(toT.x, toT.z), side = (f) => V(f.z, 0, -f.x);
  const along = (t, p, f) => (t.x - p.x) * f.x + (t.z - p.z) * f.z, off = (t, p, f) => Math.abs((t.x - p.x) * f.z - (t.z - p.z) * f.x);
  // struck by it once
  const once = MV.once;
  // whoever the front of what runs down its line (at s1 now) has come to since a frame ago
  const sweep = (A, tgt, s1, hw, up, fn, see) => {
    const s0 = (A.s1 === undefined ? 0 : A.s1) - 0.4; A.s1 = s1; const p = A.p, f = A.f, n = (A.n = (A.n || 0) + 1);
    MV.each(tgt, (t) => { const u = along(t.pos, p, f), y = t.pos.y - p.y; if (u > s0 && u <= s1 && off(t.pos, p, f) < hw + 0.3 && y < up && y > -1.5 && (!see || see(t)) && once(A, t, n)) fn(t); });
  };
  // its line on the floor, L long from p along f. The mark is flat: over ground that rises it is laid at the height of the highest of it (no more
  // than a step up), or the hill would cover it
  const lane = (A, p, f, L, w, dur) => { let y = p.y; for (let s = 1; s <= L; s += 1) { const h = H.floor(p.x + f.x * s, p.y + 0.5, p.z + f.z * s); if (h != null && h > y) y = Math.min(h, p.y + 0.4); } const a = V(p.x, y, p.z); return H.lane(A, a, a.clone().addScaledVector(f, L), w, dur, WARN); };
  // and a round one, laid the same way
  const ring = (A, c, r, dur, col) => { let y = c.y; for (let i = 0; i < 12; i++) { const a = i * TAU / 6, d = r * (i < 6 ? 0.5 : 0.95), h = H.floor(c.x + sin(a) * d, c.y + 0.5, c.z + cos(a) * d); if (h != null && h > y) y = Math.min(h, c.y + 0.4); } return H.ring(A, V(c.x, y, c.z), r, dur, col); };

  // an arm put where it is wanted (to: in the space of the back): worked out on a stand-in by the bodies' own two-bone reach
  // (fieldbody_c.js), and the joints brought to it by k. pole: which way the elbow goes, dir: which way what it holds runs
  const fake = { sh: new THREE.Object3D(), el: new THREE.Object3D(), hand: new THREE.Object3D() }, POLE = V();
  const arm = (q, a, x, y, z, pole, k, dir, twist) => {
    if (k <= 0) return; fake.sh.position.copy(a.sh.position); E._.HB.reach(fake, { A1: -a.el.position.y, A2: -a.hand.position.y, gripY: 0.1 }, x, y, z, POLE.copy(pole), dir || null, twist || 0);
    for (const n of ['sh', 'el', 'hand']) for (const ax of ['x', 'y', 'z']) q.add(a[n].rotation, ax, U.wrapAngle(fake[n].rotation[ax] - a[n].rotation[ax]) * k);
  };
  const pl = (x, y, z) => new THREE.Vector3(x, y, z);

  // ------------------------------------------------ the vulture: its dive, and a fan of its feathers beaten loose at you
  const FE = { n: 5, lat: [-0.95, -0.44, 0, 0.44, 0.95], v: 24 };
  // (a flight feather, its quill to the front (+z): a flat vane narrow at the root, cut slantwise at the end, and the quill's point)
  MV.shotShape('feather', () => {
    const P = [], N = 9, L = 0.62, w = (t) => 0.006 + 0.058 * Math.pow(Math.sin(PI * Math.min(1, 0.06 + t * 0.92)), 0.6), z = (t) => 0.12 - t * L, y = (t) => 0.03 * t * t, v = (x, t) => [x, y(t) + Math.abs(x) * 0.25, z(t)];
    for (let i = 0; i < N; i++) { const a = i / N, b = (i + 1) / N; for (const s of [-1, 1]) for (const [p, q, r] of [[v(0, a), v(s * w(a), a), v(0, b)], [v(s * w(a), a), v(s * w(b) * 0.96, b), v(0, b)]]) P.push(...p, ...q, ...r, ...p, ...r, ...q); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeVertexNormals();
    const quill = new THREE.CylinderGeometry(0.003, 0.009, 0.66, 5); quill.rotateX(PI / 2); quill.translate(0, 0.004, -0.09);
    const tip = new THREE.ConeGeometry(0.011, 0.1, 5); tip.rotateX(PI / 2); tip.translate(0, 0.004, 0.28);
    return [{ g, m: 'woodDark' }, { g: quill, m: 'iron' }, { g: tip, m: 'iron' }];
  });
  MV.S.feathers = (pos) => G.sfx.make(pos, 0.7, 0.9, (k) => { k.nz({ buf: 'brown', f: [['bandpass', 210, 0.8, 520, 0.16]], g: 1, a: 0.05, d: 0.24 }); k.nz({ buf: 'pink', f: [['bandpass', 1100, 0.8, 2600, 0.14]], g: 0.6, a: 0.05, d: 0.14 }); for (let i = 0; i < 5; i++) k.nz({ t: k.t + 0.05 + i * 0.022, f: [['bandpass', k.vr(3900, 0.15), 5, 2200, 0.12]], g: 0.35, a: 0.01, d: 0.1 }); });
  // (what comes loose with them: down, and dust off its wings)
  MV.V.feathers = (p, f) => { for (let i = 0; i < 22; i++) FX().norm.spawn(p.x + R(-0.7, 0.7), p.y + R(-0.2, 0.3), p.z + R(-0.7, 0.7), f.x * R(1, 5) + R(-1, 1), R(-0.4, 0.8), f.z * R(1, 5) + R(-1, 1), R(0.7, 1.5), R(0.03, 0.05), 0.03, 0.2, 0.16, 0.13, 0.95, 0.7, 2.6); for (let i = 0; i < 10; i++) FX().norm.spawn(p.x + R(-0.6, 0.6), p.y, p.z + R(-0.6, 0.6), f.x * R(2, 6), R(-0.8, 0.4), f.z * R(2, 6), R(0.4, 0.8), 0.2, 0.8, 0.45, 0.4, 0.34, 0.2, 0, 2.5); };
  const fan = {
    id: 'featherfan', k: 'n',
    can: (e, t, toT, d) => (d >= 8 && d <= 20 ? 0.7 : null),
    begin(e, A, t) { A.aim = t.eye.clone(); G.sfx.monster(e.pos, 'screech', e.def.pitch * 0.8, 0.7); },
    update(e, A, dt, tgt) {
      if (!A.on) { if (A.t < A.wind * 0.5) A.aim.copy(tgt.eye); else A.lockYaw = true; return MV.STAND; }
      if (!A.gone && A.s > 0.05) {
        A.gone = true; const c = V(e.pos.x, e.pos.y + 0.2, e.pos.z), f = H.flat(A.aim.x - c.x, A.aim.z - c.z), r = side(f);
        for (const l of FE.lat) { const p = c.clone().addScaledVector(r, l * 0.95).addScaledVector(f, 0.35), q = A.aim.clone().addScaledVector(r, l); H.shoot(e, 'arrow', p, q.sub(p).normalize(), FE.v, { look: 'feather', dmg: e.dmg * 0.35, radius: 0.13, life: 1.6 }); }
        MV.show('feathers', c, f); MV.sound('feathers', c);
      }
      if (A.s > 0.75) MV.end(e);
      return MV.STAND;
    },
    // reared back on the air, the wings heaved up and behind it, the feet down; both beaten forward and down together
    pose(e, J, q) {
      const b = J.body, w = q.ph ? 1 : ease(q.w * 1.35), c = q.ph ? 0 : ease((q.w - 0.65) / 0.35), k = q.ph ? ease(q.k / 0.09) : 0, bk = q.ph ? 1 - ease((q.k - 0.34) / 0.36) : 1, m = w * bk, tr = 0.03 * c * sin(q.gt * 44);
      q.to(b.rotation, 'x', lerp(-0.72 - 0.12 * c, 0.3, k), m); q.add(b.position, 'y', (0.12 * w + 0.08 * c - 0.3 * k) * bk); q.add(b.position, 'z', (-0.12 - 0.08 * c + 0.3 * k) * m); q.to(b.rotation, 'z', 0, m);
      for (const g of J.wings) {
        q.to(g.sh.rotation, 'z', g.s * (lerp(0.85 + 0.3 * c, -0.5, k) + tr), m); q.to(g.sh.rotation, 'y', g.s * lerp(0.45 + 0.15 * c, -0.95, k), m); q.to(g.sh.rotation, 'x', lerp(-0.25, 0.35, k), m);
        q.to(g.tip.rotation, 'z', g.s * lerp(0.3 + 0.2 * c, -0.35, k), m); q.to(g.tip.rotation, 'y', g.s * lerp(0.2, -0.3, k), m);
      }
      q.to(J.neck.rotation, 'x', lerp(0.5, -0.15, k), m); q.to(J.neck.rotation, 'y', 0, m); q.to(J.head.rotation, 'x', lerp(0.3, 0.05, k), m); q.to(J.head.rotation, 'y', 0, m); q.to(J.jaw.rotation, 'x', 0.42, m);
      q.to(J.tail.rotation, 'x', lerp(0.55, -0.2, k), m); for (const l of J.legs) { q.to(l.hip.rotation, 'x', lerp(-0.25, 0.5, k), m); q.to(l.foot.rotation, 'x', -0.2, m); }
    },
  };
  MV.set('ff_vulture', [MV.old('divebomb'), fan]);

  // ------------------------------------------------ the archer: its volley, and arrows sent over whatever you stand behind
  const LOB = { r: 1.5, gap: 0.14, loose: 0.76, fly: 0.3, off: 2.9, sky: 24 };
  // where the three come down: on you, and before and behind (you moving: along the way you go), each a floor to stand on under the open
  // sky; null if any is not
  const lob = (e, t) => {
    const w = G.world, open = (p) => !w.raycast(V(p.x, p.y + 2.3, p.z), UP, LOB.sky);
    if (!open(e.pos)) return null;
    const v = t.vel && Math.hypot(t.vel.x, t.vel.z) > 2.5 ? H.flat(t.vel.x, t.vel.z) : H.flat(t.pos.x - e.pos.x, t.pos.z - e.pos.z), out = [];
    for (const k of [0, 1, -1]) { const x = t.pos.x + v.x * LOB.off * k, z = t.pos.z + v.z * LOB.off * k, y = H.floor(x, t.pos.y + 0.5, z); if (y == null || Math.abs(y - t.pos.y) > 1.6 || !H.walk(x, z, y)) return null; const p = V(x, y, z); if (!open(p)) return null; out.push(p); }
    return out;
  };
  MV.S.lobLoose = (pos) => G.sfx.make(pos, 0.5, 0.85, (k) => { for (let i = 0; i < 3; i++) { const t = k.t + i * 0.05; k.tn({ t, type: 'triangle', f0: 190, f1: 92, g: 0.5, d: 0.07 }); k.nz({ t, f: [['bandpass', 1500, 2]], g: 0.4, d: 0.03 }); k.nz({ t: t + 0.01, buf: 'pink', f: [['bandpass', 2400, 1.2, 900, 0.3]], g: 0.35, a: 0.02, d: 0.25 }); } });
  MV.S.lobCreak = (pos) => G.sfx.make(pos, 0.8, 0.4, (k) => { for (let i = 0; i < 9; i++) k.nz({ t: k.t + i * 0.07, f: [['bandpass', 700 + i * 55, 9]], g: 0.5, a: 0.01, d: 0.05 }); });
  MV.S.lobFall = (pos) => G.sfx.make(pos, 0.7, 0.9, (k) => { k.nz({ f: [['bandpass', 3400, 3, 1300, 0.26]], g: 0.4, a: 0.2, d: 0.08 }); for (let i = 0; i < 4; i++) { const t = k.t + 0.26 + i * 0.028; k.nz({ t, f: [['bandpass', k.vr(900, 0.2), 1.6]], g: 0.7, d: 0.035 }); k.nz({ t, buf: 'brown', f: [['lowpass', 420]], g: 0.8, d: 0.07 }); } });
  // (arrows only seen: they strike nobody and stick where they come down)
  const seen = (p, v, life) => G.combat.spawnProjectile({ kind: 'arrow', pos: p, vel: v, grav: 0, owner: 'none', dmg: 0, radius: 0.02, life });
  MV.V.lobUp = (p, f) => { for (let i = 0; i < 3; i++) { const v = V(f.x + R(-0.05, 0.05), f.y, f.z + R(-0.05, 0.05)).multiplyScalar(44 + i * 3); seen(p.clone().addScaledVector(f, i * 0.4), v, 0.5); } };
  MV.V.lobFall = (c, f) => { const v = V(f.x * 0.42, -1, f.z * 0.42).normalize().multiplyScalar(42); for (let i = 0; i < 9; i++) { const a = i * 2.4 + R(-0.3, 0.3), r = LOB.r * 0.88 * Math.sqrt((i + 0.2) / 9), q = V(c.x + cos(a) * r, c.y, c.z + sin(a) * r); q.addScaledVector(v, -LOB.fly * (0.9 + 0.1 * R(0, 1.6))); seen(q, v, 3); FX().drops.spawn(q.x, q.y, q.z, v.x, v.y, v.z, LOB.fly * 0.92, 0.014, 0.62, 0.6, 0.56, 0, 0, 0.05); } };
  const lobbed = {
    id: 'lob', k: 'n', blind: true, away: (A) => !!A.gone,
    can(e, t, toT, d) { if (d < 12 || d > 30) return null; const c = lob(e, t); return c ? { wind: 1.3, c } : null; },
    begin(e, A, t, toT) { A.f = dirTo(toT); A.c.forEach((c, i) => ring(A, c, LOB.r, A.wind + i * LOB.gap, WARN)); A.i = A.j = 0; MV.sound('lobCreak', e.centerPos()); },
    update(e, A, dt, tgt) {
      const f = A.f;
      if (A.t > LOB.loose && !A.gone) { A.gone = true; A.lockYaw = true; const y = e.yaw, p = V(e.pos.x + sin(y) * 0.5, e.pos.y + 1.85, e.pos.z + cos(y) * 0.5); MV.show('lobUp', p, V(sin(y) * 0.5, 0.86, cos(y) * 0.5)); MV.sound('lobLoose', p); }
      if (A.j < 3 && A.t > A.wind + A.j * LOB.gap - LOB.fly) { const c = A.c[A.j++]; MV.show('lobFall', c.clone(), f); MV.sound('lobFall', c.clone()); }
      // (each of the three as it comes down, by whoever is up there: 38.7 m/s of its way is downwards)
      const B = A.S || (A.S = [{}, {}, {}]), on = (t, c) => H.hit(e, t, 1, { src: 'ranged', from: c, shake: 0.3 });
      for (let i = A.i; i < A.j; i++) { const c = A.c[i], l = A.wind + i * LOB.gap - A.t; if (l > 0) E.downOn(e, tgt, B[i], c, LOB.r + 0.3, c.y + 38.7 * l, { up: 2.2, each: MV.each }, (t) => on(t, c)); }
      if (A.i < 3 && A.t > A.wind + A.i * LOB.gap) { const S = B[A.i], c = A.c[A.i++]; FX().dust(c.clone().setY(c.y + 0.08), UP, 0x8a8070, 9); MV.each(tgt, (t) => { if (H.inRing(t, c, LOB.r, 2.2) && !E.roofOver(t.pos, c) && MV.once(S, t)) on(t, c); }); }
      if (A.s > 0.6) MV.end(e);
      return MV.STAND;
    },
    // leaning far back, the bow up at the sky, three arrows on the string, drawn to the ear; let go, the arm springing; and it looks after them, the bow coming down
    pose(e, J, q) {
      const t = q.ph ? q.W + q.k : q.t, d = ease((t - 0.08) / 0.5) * (t < LOB.loose ? 1 : 0), m = bump(t, 0, 0.42, LOB.loose + 0.45, q.W + 0.45), g = t < LOB.loose ? 0 : Math.exp(-(t - LOB.loose) * 9), back = -0.34, el = 1.02, A = J.arms, sh = 0.012 * d * sin(q.gt * 37);
      q.to(J.spine.rotation, 'x', back, m); q.to(J.spine.rotation, 'y', 0.42, m); q.to(J.head.rotation, 'x', -0.42, m); q.to(J.head.rotation, 'y', -0.4, m);
      q.to(A[0].sh.rotation, 'x', -(PI / 2 + el) - back + 0.12 * g + sh, m); q.to(A[0].sh.rotation, 'y', 0, m); q.to(A[0].sh.rotation, 'z', 0.32, m); q.to(A[0].el.rotation, 'x', 0, m); q.to(A[0].hand.rotation, 'x', PI / 2, m);
      const D = A[1], k = ease((t - 0.05) / 0.3); arm(q, D, lerp(0.1, 0.2, d) + 0.05 * g, lerp(0.62, 0.72, d), lerp(0.42, 0.06, d) - 0.1 * g, pl(0.9, 0.1, -0.5), m * k, null, 0);
      q.add(J.hips.position, 'y', -0.07 * m); q.add(J.L[0].hip.rotation, 'x', -0.35 * m); q.add(J.L[0].kn.rotation, 'x', 0.25 * m); q.add(J.L[1].hip.rotation, 'x', 0.28 * m); q.add(J.L[1].kn.rotation, 'x', 0.3 * m);
      const s = string(e, J); if (s) q.add(s.position, 'z', -0.3 * d); if (d > 0.15) nock(e, J, -0.16 - 0.3 * d);
    },
  };
  const string = (e, J) => { const K = e.model; if (K._string === undefined) { K._string = null; J.arms[0].hand.traverse((o) => { if (o.isMesh && Math.abs(o.scale.y - 1.56) < 0.01) K._string = o; }); } return K._string; };
  // (the three of them on the string, spread a little: the shape of the arrows that fly)
  const nock = (e, J, z) => { const s = string(e, J), SG = s && G.GFX && G.GFX.shotGeo && G.GFX.shotGeo('arrow'); if (!SG) return; const g = MV.on(e, 'nock', s.parent, (o) => { for (const a of [-0.07, 0, 0.07]) { const h = new THREE.Group(); h.rotation.y = PI + a; o.add(h); for (const p of SG) { const m = new THREE.Mesh(p.g, G.world.mats[p.m] || G.world.mats.iron); h.add(m); } } }); g.position.set(0, 0, z + 0.36); };
  MV.set('ff_archer', [MV.old('volley'), lobbed]);

  // ------------------------------------------------ the scarecrow: its sickles thrown, and swung round it on their cords
  const SPN = { r: 3.2, T: 0.5, w: 21 };
  MV.S.scareSpin = (pos) => G.sfx.make(pos, 0.9, 0.95, (k) => { for (let i = 0; i < 4; i++) { const t = k.t + i * 0.125; k.nz({ t, buf: 'pink', f: [['bandpass', 520, 1.1, 1500, 0.06]], g: 0.9, a: 0.045, d: 0.1 }); k.nz({ t: t + 0.02, f: [['bandpass', k.vr(3700, 0.08), 7]], g: 0.2, a: 0.02, d: 0.09 }); } k.nz({ t: k.t + 0.02, f: [['bandpass', 800, 3]], g: 0.25, a: 0.05, d: 0.5 }); });
  MV.S.scareWind = (pos) => G.sfx.make(pos, 0.7, 0.55, (k) => { for (let i = 0; i < 8; i++) k.nz({ t: k.t + i * 0.075, f: [['bandpass', k.vr(420 + i * 40, 0.1), 8]], g: 0.6, a: 0.012, d: 0.055 }); k.nz({ buf: 'pink', f: [['highpass', 1800]], g: 0.16, a: 0.3, d: 0.3 }); });
  let cordG = null;
  const cord = (e, J, i, len, s) => { if (len < 0.03) return; const g = MV.on(e, 'cord' + i, J.body, (o) => { cordG = cordG || new THREE.CylinderGeometry(0.008, 0.008, 1, 5); o.add(new THREE.Mesh(cordG, e.model.M.skin)); o.rotation.z = PI / 2; }); g.position.set(s * (0.93 + len / 2), 0.55, 0); g.scale.set(1, len, 1); };
  const reap = {
    id: 'reap', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < SPN.r - 0.3 && lvl(toT, 1.8) ? 0.7 : null),
    begin(e, A) { A.p = H.onFloor(e.pos); ring(A, A.p, SPN.r, A.wind, WARN); MV.sound('scareWind', e.centerPos()); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 0.9, 0.7); },
    update(e, A, dt, tgt) {
      if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; MV.sound('scareSpin', e.centerPos()); const c = V(e.pos.x, e.pos.y + 1.3, e.pos.z), f = H.ahead(e); for (const s of [1, -1]) G.vfx.slash(c, f.clone().multiplyScalar(s), SPN.r - 0.1, PI * 1.05, 0x6e675c, { r0: SPN.r - 0.7, dur: 0.2, tail: 0.8 }); }
      if (!A.two && A.s > 0.24) { A.two = true; const c = V(e.pos.x, e.pos.y + 1.22, e.pos.z), f = side(H.ahead(e)); for (const s of [1, -1]) G.vfx.slash(c, f.clone().multiplyScalar(s), SPN.r - 0.1, PI * 1.05, 0x6e675c, { r0: SPN.r - 0.7, dur: 0.22, tail: 0.8 }); }
      if (!A.hit && A.s > 0.07) { A.hit = true; MV.each(tgt, (t) => { if (H.inRing(t, A.p, SPN.r, 2) && E.reaches(e, t)) H.hit(e, t, 1.2, { from: A.p, knock: 6, up: 1.5, shake: 0.45 }); }); }
      if (A.s > 1) MV.end(e);
      return MV.STAND;
    },
    // twisted round on its pole as far as it goes, sinking, the arms drawn in and creaking; let go, it whirls, the sickles flying out on
    // their cords; slowing, they drop back to its hands and it rocks
    pose(e, J, q) {
      const b = J.body, w = q.ph ? 1 : ease(q.w * 1.25), tr = q.ph ? 0 : 0.03 * q.w * sin(q.gt * 39), W0 = -1.9;
      const y = q.ph ? W0 + spun(q.k) : W0 * w, out = q.ph ? bump(q.k, 0, 0.08, 0.42, 0.72) : 0, m = q.ph ? 1 - ease((q.k - 0.62) / 0.34) : w;
      q.add(b.rotation, 'y', U.wrapAngle(q.ph ? y * (q.k > 0.95 ? 1 : 1) : y)); q.add(b.position, 'y', q.ph ? -0.2 * m : -0.22 * w); q.to(b.rotation, 'x', q.ph ? 0.05 : 0.1, m); q.add(b.rotation, 'z', tr + (q.ph ? 0.13 * out * sin(q.k * 9) : 0)); q.to(J.head.rotation, 'y', q.ph ? 0.4 : 1.2 * w, m); q.add(J.head.rotation, 'x', 0.2 * w * m);
      J.arms.forEach((a, i) => { const s = i ? 1 : -1, L = 0.98 * out; q.to(a.rotation, 'z', s * (q.ph ? 1.45 * out : -0.5 * w), m); q.to(a.rotation, 'x', q.ph ? -0.1 : -0.75 * w, m); q.to(a.rotation, 'y', q.ph ? s * 0.4 * out : 0, m); q.add(a.position, 'x', s * L); for (const ax of ['x', 'y', 'z']) q.add(a.scale, ax, 0.3 * out); cord(e, J, i, L, s); });
    },
    fx(e, q) {
      if (q.ph && q.k < SPN.T) { let n = q.dt * 80; while (n > 0) { if (Math.random() < n) { const a = R(0, TAU), r = R(1.6, SPN.r), v = 6; FX().norm.spawn(e.pos.x + sin(a) * r, e.pos.y + 0.1, e.pos.z + cos(a) * r, cos(a) * v, R(0.2, 1), -sin(a) * v, R(0.4, 0.8), 0.12, 0.55, 0.52, 0.48, 0.42, 0.34, 0.2, 2.6); } n -= 1; } if (Math.random() < q.dt * 40) FX().norm.spawn(e.pos.x + R(-0.4, 0.4), e.pos.y + R(0.8, 2), e.pos.z + R(-0.4, 0.4), R(-4, 4), R(0, 2), R(-4, 4), R(0.6, 1.1), 0.045, 0.04, 0.55, 0.46, 0.28, 1, 4, 1.4); }
      else if (!q.ph && Math.random() < q.dt * 12 * q.w) FX().norm.spawn(e.pos.x + R(-0.4, 0.4), e.pos.y + R(0.8, 1.8), e.pos.z + R(-0.4, 0.4), R(-0.5, 0.5), R(-0.2, 0.3), R(-0.5, 0.5), R(0.6, 1.1), 0.035, 0.03, 0.55, 0.46, 0.28, 1, 4, 1);
    },
  };
  // how far round it has gone k seconds after it is let go: two turns and a part, the last of it slowing to where it faced
  const spun = (k) => { const all = TAU * 2 + 1.9, T = 0.62, u = c01(k / T); return all * (u < 0.7 ? u * 1.1765 : 1 - 0.1765 * Math.pow((1 - u) / 0.3, 2) * 1); };
  MV.set('ff_scarecrow', [MV.old('sickles'), reap]);

  // ------------------------------------------------ the drowned: its grasp, and the water in it brought up
  const SPW = { v: 21, hw: 0.55, L: 10.5, T: 0.42 };
  MV.S.spewWind = (pos) => G.sfx.make(pos, 0.8, 0.8, (k) => { let t = k.t; for (let i = 0; i < 8; i++) { const f = k.vr(120 + i * 16, 0.2); k.tn({ t, f0: f, f1: f * 1.9, g: 0.45, a: 0.008, d: 0.08 }); t += k.vr(0.085, 0.3); } k.nz({ buf: 'pink', f: [['bandpass', 300, 3, 520, 0.6]], g: 0.5, a: 0.3, d: 0.35 }); });
  MV.S.spew = (pos) => G.sfx.make(pos, 1.1, 1, (k) => { k.nz({ buf: 'pink', f: [['bandpass', 700, 0.8, 1300, 0.2]], g: 1, a: 0.04, d: 0.5 }); k.nz({ buf: 'brown', f: [['lowpass', 500]], g: 0.9, a: 0.02, d: 0.45 }); k.nz({ f: [['bandpass', 3200, 0.8]], g: 0.2, a: 0.08, d: 0.6 }); k.tn({ type: 'sawtooth', lp: 500, f0: 96, f1: 62, g: 0.35, a: 0.03, d: 0.4 }); for (let i = 0; i < 10; i++) k.nz({ t: k.t + 0.4 + Math.random() * 0.5, f: [['bandpass', k.vr(1500, 0.4), 5]], g: 0.25, d: 0.025 }); });
  MV.V.spewWet = (p, f, L) => { for (let i = 0; i < 5; i++) { const s = L * (0.3 + 0.17 * i), x = p.x + f.x * s + R(-0.3, 0.3), z = p.z + f.z * s + R(-0.3, 0.3), y = H.floor(x, p.y, z); if (y != null && Math.abs(y - p.y) < 0.8) G.vfx.after(() => FX().decal(V(x, y + 0.02, z), UP, 'splat', R(0.9, 1.6), true, 0x1c241f), s / SPW.v * 1000 + 60, true); } };
  const spew = {
    id: 'spew', k: 'n',
    can: (e, t, toT, d) => (d >= 4 && d <= 10 && lvl(toT, 1.6) && H.reach(e.pos, dirTo(toT), d, 1.2) > d - 0.4 ? 0.7 : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); A.lockYaw = true; A.L = H.reach(A.p, A.f, SPW.L, 1.2); lane(A, A.p, A.f, A.L, SPW.hw * 2, A.wind); MV.sound('spewWind', e.centerPos()); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; MV.sound('spew', e.centerPos()); MV.show('spewWet', A.p.clone(), A.f.clone(), A.L); }
      if (A.s < SPW.L / SPW.v + 0.1) sweep(A, tgt, Math.min(A.L + 0.3, 0.6 + SPW.v * A.s), SPW.hw, 2, (t) => { if (H.sees(V(e.pos.x, e.pos.y + 1.4, e.pos.z), t.eye)) { H.hit(e, t, 0.7, { dir: A.f, knock: 11.5, up: 3, shake: 0.4 }); if (t.isPlayer) G.player.grounded = false; } });
      if (A.s > 0.95) MV.end(e);
      return MV.STAND;
    },
    // bent back with its hands clutched to its belly, the belly swelling, the throat working; then doubled over from the hips, the arms
    // thrown out behind, the mouth at you, heaving; left hanging, dripping
    pose(e, J, q) {
      const w = q.ph ? 1 : ease(q.w * 1.6), k = q.ph ? ease(q.k / 0.08) : 0, m = q.ph ? 1 - ease((q.k - 0.62) / 0.33) : w, hv = q.ph ? sin(q.k * 34) * 0.05 * bump(q.k, 0, 0.05, 0.35, 0.6) : 0.045 * q.w * sin(q.gt * 19), S = J.spine;
      q.to(S.rotation, 'x', lerp(-0.34, 0.82, k) + hv, m); q.to(J.head.rotation, 'x', lerp(-0.12 + 0.35 * bump(q.w, 0.55, 0.7, 0.8, 1), -0.72, k) - hv, m); q.to(J.head.rotation, 'y', 0, m); q.add(J.head.position, 'z', 0.05 * k * m);
      const sw = (q.ph ? 1 - ease(q.k / 0.3) : ease((q.w - 0.2) / 0.8)) * 0.16; q.add(S.scale, 'z', sw); q.add(S.scale, 'x', sw * 0.6);
      J.arms.forEach((a, i) => { const s = i ? 1 : -1; arm(q, a, s * lerp(0.1, 0.42, k), lerp(0.2, 0.42, k), lerp(0.27, -0.42, k), pl(s * 0.9, -0.2, lerp(-0.4, 0.3, k)), m); });
      q.add(J.hips.position, 'y', (-0.05 * w - 0.12 * k) * m); q.add(J.hips.position, 'z', (0.06 * w - 0.2 * k) * m);
      J.L.forEach((l, i) => { q.to(l.hip.rotation, 'x', lerp(i ? 0.12 : -0.2, i ? 0.3 : -0.62, k), m); q.to(l.kn.rotation, 'x', lerp(0.22, i ? 0.35 : 0.75, k), m); });
    },
    fx(e, q) {
      const J = e.model.J, m = H.at(J.head, 0, 0.0, 0.17), f = H.ahead(e), v = SPW.v;
      if (!q.ph) { if (Math.random() < q.dt * 22 * q.w) FX().drops.spawn(m.x + R(-0.03, 0.03), m.y - 0.05, m.z + R(-0.03, 0.03), f.x * 0.4, -0.2, f.z * 0.4, 0.7, 0.012, 0.34, 0.4, 0.38, 9.8, 0.3, 0.03); return; }
      const on = q.k > 0.05 && q.k < SPW.T ? 1 - 0.5 * q.k / SPW.T : 0; let n = q.dt * 420 * on;
      // (it goes down with the floor before it, or up: over a pool's edge it would pass above the one standing in the pool)
      let vy = 0; if (on) { const y = H.floor(e.pos.x + f.x * 6, e.pos.y, e.pos.z + f.z * 6); if (y != null) vy = U.clamp(y - e.pos.y, -1.5, 1) / 6 * v; }
      while (n > 0) { if (Math.random() < n) { const s = R(0.82, 1.05) * v, d = R(0, q.dt) * v; FX().drops.spawn(m.x + f.x * d, m.y, m.z + f.z * d, f.x * s + R(-0.8, 0.8), vy + R(-0.6, 1.4), f.z * s + R(-0.8, 0.8), R(0.4, 0.62), R(0.008, 0.02), 0.34, 0.41, 0.38, 9.8, 0.25, R(0.015, 0.04)); } n -= 1; }
      n = q.dt * 330 * on; while (n > 0) { if (Math.random() < n) { const s = R(0.8, 1) * v * 1.25, d = R(0, q.dt) * v; FX().norm.spawn(m.x + f.x * d, m.y, m.z + f.z * d, f.x * s + R(-0.5, 0.5), vy + R(-0.2, 0.6), f.z * s + R(-0.5, 0.5), R(0.34, 0.5), 0.13, R(0.4, 0.75), 0.33, 0.4, 0.37, 0.62, 3.2, 0.7); } n -= 1; }
      if (q.k > SPW.T && Math.random() < q.dt * 24) FX().drops.spawn(m.x, m.y - 0.04, m.z, f.x * 0.5, -0.3, f.z * 0.5, 0.6, 0.014, 0.34, 0.4, 0.38, 9.8, 0.3, 0.04);
    },
  };
  MV.set('ff_drowned', [MV.old('grab'), spew]);

  // ------------------------------------------------ the rime wraith: its breath, and frost sent along the floor out of its hands
  const FR = { v: 17, hw: 0.7, L: 14, dx: 0.4 };
  MV.S.frostHands = (pos) => G.sfx.make(pos, 0.9, 0.55, (k) => { k.nz({ f: [['bandpass', 2600, 1.6, 4600, 0.75]], g: 0.35, a: 0.6, d: 0.2 }); for (let i = 0; i < 12; i++) k.nz({ t: k.t + 0.78 * Math.sqrt(i / 12), f: [['bandpass', k.vr(3300, 0.35), 11]], g: 0.4, d: 0.022 }); });
  MV.S.frostRun = (pos) => G.sfx.make(pos, 1.2, 0.95, (k) => { for (let i = 0; i < 18; i++) { const t = k.t + i * 0.044; k.nz({ t, f: [['bandpass', k.vr(1900, 0.4), 6]], g: 0.55 * (1 - i / 26), d: 0.035 }); if (i % 3 === 0) k.nz({ t, buf: 'brown', f: [['lowpass', 340]], g: 0.7, d: 0.06 }); } k.nz({ buf: 'pink', f: [['bandpass', 1400, 0.8, 3200, 0.7]], g: 0.3, a: 0.05, d: 0.8 }); });
  // the line of it: ice thrust up out of the floor one after another as the front goes by, rime spread under it, cold rolling off to both sides
  MV.V.frostRun = (p, f, L) => {
    const r = side(f), pts = [], n = Math.floor(L / FR.dx);
    for (let i = 1; i <= n; i++) { const s = i * FR.dx, x = p.x + f.x * s, z = p.z + f.z * s, y = H.floor(x, p.y, z); pts.push(V(x, y == null ? p.y : y, z).addScaledVector(r, sin(i * 2.1) * 0.24)); }
    G.vfx.spikes(pts, { kind: 'ice', r: 0.45, h: 0.62, n: 2, dur: 0.9, step: FR.dx / FR.v, rise: 0.06, foe: true });
    pts.forEach((c, i) => G.vfx.after(() => {
      for (let k = 0; k < 3; k++) { const s = R(-1, 1); FX().norm.spawn(c.x + r.x * s * 0.5, c.y + 0.12, c.z + r.z * s * 0.5, r.x * s * 1.4 + f.x * 1.5, R(0.1, 0.7), r.z * s * 1.4 + f.z * 1.5, R(0.8, 1.5), 0.25, R(0.7, 1.2), 0.8, 0.84, 0.88, 0.3, 0.1, 2); }
      for (let k = 0; k < 4; k++) FX().drops.spawn(c.x + R(-0.4, 0.4), c.y + 0.3, c.z + R(-0.4, 0.4), f.x * 3 + R(-1.6, 1.6), R(1.5, 3.6), f.z * 3 + R(-1.6, 1.6), R(0.35, 0.6), R(0.008, 0.016), 0.86, 0.9, 0.94, 9.8, 0.4, 0.014);
      if (i % 3 === 0) FX().decal(c.clone().setY(c.y + 0.02), UP, 'splat', R(1.2, 1.7), true, 0x8496a2);
    }, (i + 1) * FR.dx / FR.v * 1000, true));
  };
  const frostrun = {
    id: 'frostrun', k: 'n', lockYaw: true, away: (A) => !!A.gone,
    can(e, t, toT, d) { if (d < 2.5 || d > FR.L || !lvl(toT, 1.4)) return null; return H.run(H.onFloor(e.pos), dirTo(toT), d) > d - 0.8 ? 0.8 : null; },
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); A.L = H.run(A.p, A.f, FR.L); lane(A, A.p, A.f, A.L, FR.hw * 2, A.wind); MV.sound('frostHands', e.pos); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; MV.show('frostRun', A.p.clone(), A.f.clone(), A.L); MV.sound('frostRun', A.p.clone().addScaledVector(A.f, Math.min(4, A.L / 2))); G.sfx.ice(e.pos); }
      if (A.s < A.L / FR.v + 0.1) sweep(A, tgt, Math.min(A.L + 0.3, FR.v * A.s), FR.hw, 1.5, (t) => { const y = H.floor(t.pos.x, t.pos.y, t.pos.z); if (!H.over(t, y == null ? A.p.y : y)) H.hit(e, t, 0.9, { src: 'aoe', slow: 2, dir: A.f, knock: 3, shake: 0.35 }); }, (t) => E.openAt(A.p, t));
      if (A.s > 1) MV.end(e);
      return MV.STAND;
    },
    // let down till its feet drag, bowed over, both hands reaching for the floor and set on it, the arms shaking; driven down and
    // forward once; and drawn up again
    pose(e, J, q) {
      const w = q.ph ? 1 : ease(q.w * 1.7), k = q.ph ? bump(q.k, 0, 0.07, 0.3, 0.6) : 0, m = q.ph ? 1 - ease((q.k - 0.55) / 0.4) : w, tr = q.ph ? 0 : 0.012 * q.w * sin(q.gt * 43), S = J.spine;
      q.add(J.hips.position, 'y', (-0.62 - 0.05 * k) * m); q.add(J.hips.position, 'z', (-0.12 + 0.24 * k) * m); q.to(S.rotation, 'x', 0.98 + 0.14 * k + tr, m); q.to(J.head.rotation, 'x', -0.75 + 0.1 * k, m); q.to(J.head.rotation, 'y', 0, m);
      J.L.forEach((l, i) => { q.to(l.hip.rotation, 'x', i ? -1.25 : -0.55, m); q.to(l.kn.rotation, 'x', i ? 1.7 : 1.75, m); q.to(l.an.rotation, 'x', i ? -0.3 : 0.9, m); });
      // (the hands on the floor before it: a point of the body's own space, put into the back's)
      J.arms.forEach((a, i) => { const s = i ? 1 : -1, p = floorPt(J, s * 0.24, 0.13, 0.62 + 0.16 * k); arm(q, a, p.x, p.y, p.z, pl(s * 0.8, 0.5, -0.6), m, null, s * 0.6); });
    },
    fx(e, q) {
      const J = e.model.J; if (q.ph && q.k > 0.3) return; const k = q.ph ? 1 : q.w;
      for (const a of J.arms) if (Math.random() < q.dt * 26 * k) { const p = H.at(a.hand, 0, -0.1, 0); FX().norm.spawn(p.x + R(-0.15, 0.15), p.y, p.z + R(-0.15, 0.15), R(-0.7, 0.7), R(0, 0.3), R(-0.7, 0.7), R(0.8, 1.4), 0.18, R(0.5, 0.9), 0.8, 0.84, 0.88, 0.3, 0.12, 1.8); if (Math.random() < 0.3) FX().drops.spawn(p.x, p.y, p.z, R(-1, 1), R(0.6, 1.8), R(-1, 1), 0.4, 0.009, 0.86, 0.9, 0.94, 9.8, 0.3, 0.012); }
      const s = e._mv; if (!q.ph && !(s.rimeT > q.gt)) { s.rimeT = q.gt + 0.22; const p = H.at(J.arms[Math.random() < 0.5 ? 0 : 1].hand, 0, -0.1, 0), y = H.floor(p.x, e.pos.y, p.z); if (y != null && q.w > 0.45) FX().decal(V(p.x, y + 0.02, p.z), UP, 'splat', 0.4 + 0.7 * q.w, true, 0x8496a2); }
    },
  };
  // a point of the body's own space (its feet at 0, +z ahead) in the space of its back, the back as it stands now
  const _fp = V(), _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
  const floorPt = (J, x, y, z) => { J.hips.updateMatrix(); J.spine.updateMatrix(); _m1.multiplyMatrices(J.hips.matrix, J.spine.matrix); return _fp.set(x, y, z).applyMatrix4(_m2.copy(_m1).invert()); };
  MV.set('ff_rimewraith', [MV.old('frostfan'), frostrun]);

  // ------------------------------------------------ the pikeman: his charge, and three thrusts one after another at whoever is inside it
  // (the charge asked for its own distance by backing off from you (fieldfoes.js decideMove, min); up close he has these now. How far off
  // the charge itself is made from is in its `can`, as it was)
  if (G.FieldFoes && G.FieldFoes.K.lancecharge) delete G.FieldFoes.K.lancecharge.min;
  const JAB = { at: [0.07, 0.34, 0.61], r: 3.5, hw: 0.34, step: [0.75, 0.32, 0.32], len: 2.6, T: 1.05 };
  const jab = (k, i) => bump(k, JAB.at[i] - 0.08, JAB.at[i] + 0.02, JAB.at[i] + 0.06, JAB.at[i] + 0.19);
  MV.S.pikeJab = (pos, i) => G.sfx.make(pos, 0.4, 0.85, (k) => { k.nz({ f: [['bandpass', 1100 + 150 * i, 1.5, 2900, 0.09]], g: 0.8, a: 0.025, d: 0.09 }); k.nz({ buf: 'brown', f: [['lowpass', 380]], g: 0.9, d: 0.08 }); k.nz({ t: k.t + 0.02, f: [['bandpass', k.vr(2300, 0.1), 9]], g: 0.3, d: 0.09 }); });
  const thrusts = {
    id: 'thrusts', k: 'n', melee: true, own: false, lockYaw: true,
    can: (e, t, toT, d) => (d < JAB.r && lvl(toT, 1.5) ? 0.6 : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); A.i = 0; const L = H.reach(A.p, A.f, JAB.r, 1.1); lane(A, A.p, A.f, L, JAB.hw * 2, A.wind); G.sfx.monster(e.pos, e.def.sound, e.def.pitch, 0.7); },
    update(e, A, dt, tgt, toT) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      e.atk = 1; // (his own way of holding it level, while they last)
      const i = A.i, f = V(sin(A.yaw), 0, cos(A.yaw));
      if (i < 3 && A.s > JAB.at[i] - 0.03 && A.w !== i) { A.w = i; MV.sound('pikeJab', e.centerPos(), i);  }
      if (i < 3 && A.s >= JAB.at[i]) {
        A.i++; const a = H.onFloor(e.pos), L = H.reach(a, f, JAB.len, 1.1), b = a.clone().addScaledVector(f, L); MV.each(tgt, (t) => { if (H.inLane(t, a, b, JAB.hw, 1.9) && E.reaches(e, t)) H.hit(e, t, 0.45, { dir: f, knock: 2.5, shake: 0.25 }); });
      }
      // (between them he turns a little after you, no more than a hand's breadth at the point)
      else if (i > 0 && i < 3) A.yaw += U.clamp(U.wrapAngle(Math.atan2(toT.x, toT.z) - A.yaw), -0.5 * dt, 0.5 * dt);
      if (A.s > JAB.T) { MV.end(e); return MV.STAND; }
      const j = JAB.at.findIndex((t) => A.s > t - 0.07 && A.s < t + 0.03);
      return j >= 0 && Math.hypot(toT.x, toT.z) > 1.6 ? { x: f.x, z: f.z, speed: JAB.step[j] / 0.1 } : MV.STAND; // (the first with a long step in, the others with a stamp)
    },
    // (the pike brought down to level is his own; on it) three stamps of the front foot, the pike driven out each time to the length of
    // his arms and drawn back to the hip
    pose(e, J, q) {
      const pike = pikeOf(e, J), f = q.ph ? Math.max(jab(q.k, 0), jab(q.k, 1), jab(q.k, 2)) : 0, m = q.ph ? 1 - ease((q.k - JAB.T + 0.3) / 0.3) : 0, dr = q.ph ? m * (1 - f) : ease((q.w - 0.6) / 0.4), z = 0.4 * f - 0.22 * dr;
      if (!pike) return;
      q.add(J.hips.position, 'z', 0.42 * f - 0.05 * dr); q.add(J.hips.position, 'y', -0.1 * f - 0.05 * m); q.add(J.spine.rotation, 'x', 0.16 * f - 0.12 * dr); q.add(J.spine.rotation, 'y', 0.42 * f - 0.18 * dr); q.add(J.head.rotation, 'y', -0.36 * f + 0.15 * dr); q.add(J.head.rotation, 'x', -0.12 * f);
      // (kept level and pointed as it was while the back turns under it: what the back turned is taken out of it)
      const d = _d.set(0, -1, 0).applyQuaternion(pike.quaternion); q.add(pike.rotation, 'x', -(0.16 * f - 0.12 * dr)); q.add(pike.rotation, 'y', -(0.42 * f - 0.18 * dr)); d.set(0, -1, 0).applyQuaternion(pike.quaternion);
      q.add(pike.position, 'x', d.x * z); q.add(pike.position, 'y', d.y * z); q.add(pike.position, 'z', d.z * z);
      const g = pike.position, on = q.ph ? 1 : dr;
      arm(q, J.arms[0], g.x, g.y, g.z, pl(-0.6, -0.8, -0.3), on, d, 0); const s1 = 0.5 - 0.3 * f; arm(q, J.arms[1], g.x + d.x * s1, g.y + d.y * s1, g.z + d.z * s1, pl(0.7, -0.6, -0.2), on, d, 0);
      const F = J.L[1], B = J.L[0], lg = (l, h, n) => { q.to(l.hip.rotation, 'x', h, m); q.to(l.kn.rotation, 'x', n, m); q.to(l.an.rotation, 'x', -h - n, m); }; lg(F, -0.42 - 0.58 * f, 0.5 + 0.5 * f); lg(B, 0.12 + 0.48 * f, 0.34 - 0.2 * f);
    },
    fx(e, q) { if (q.ph && jab(q.k, 0) + jab(q.k, 1) + jab(q.k, 2) > 0.4 && Math.random() < q.dt * 40) { const f = H.ahead(e); FX().norm.spawn(e.pos.x + f.x * 0.6 + R(-0.2, 0.2), e.pos.y + 0.06, e.pos.z + f.z * 0.6 + R(-0.2, 0.2), R(-0.8, 0.8), R(0.2, 0.8), R(-0.8, 0.8), R(0.4, 0.8), 0.1, 0.45, 0.5, 0.46, 0.4, 0.34, 0.2, 2.4); } },
  };
  const _d = V();
  // his pike: the one thing hung on his back besides the arms and the head that holds two shapes, the pole and the point (fieldbody_e.js)
  const pikeOf = (e, J) => { const K = e.model; if (K._pike === undefined) K._pike = J.spine.children.find((o) => !o.isMesh && o !== J.head && !J.arms.some((a) => a.sh === o) && o.children.length === 2 && o.children[0].isMesh && o.children[1].isMesh) || null; return K._pike; };
  MV.set('ff_pikeman', [MV.old('lancecharge'), thrusts]);

  // ------------------------------------------------ the chained dead: the hook thrown, and the chain swung round at the height of a head
  const WH = { r: 4, a0: -1.3, w: 16, y: 1.56, n: 24, links: 64, T: 0.42 };
  MV.S.chainUp = (pos) => G.sfx.make(pos, 0.9, 0.7, (k) => { for (let i = 0; i < 16; i++) { const t = k.t + 0.8 * Math.pow(i / 16, 0.8); k.nz({ t, f: [['bandpass', k.vr(2700, 0.25), 8]], g: 0.35, d: 0.03 }); k.tn({ t, f0: k.vr(1150, 0.3), f1: 900, g: 0.09, d: 0.04 }); } for (let i = 0; i < 4; i++) k.nz({ t: k.t + 0.1 + i * (0.22 - i * 0.02), buf: 'pink', f: [['bandpass', 420 + i * 90, 1.4]], g: 0.6, a: 0.06, d: 0.1 }); });
  MV.S.chainWhirl = (pos) => G.sfx.make(pos, 0.9, 1, (k) => { k.nz({ buf: 'pink', f: [['bandpass', 360, 1, 1250, 0.16]], g: 1, a: 0.08, d: 0.3 }); k.nz({ buf: 'brown', f: [['bandpass', 170, 1, 90, 0.4]], g: 0.9, a: 0.06, d: 0.4 }); for (let i = 0; i < 14; i++) k.nz({ t: k.t + i * 0.035, f: [['bandpass', k.vr(3100, 0.25), 9]], g: 0.4, d: 0.035 }); });
  // where the chain is t seconds before it is let go (t < 0: after): its angle about him, 0 before him, going round to his left
  const turnAt = (q) => { if (!q.ph) { const l = (1 - q.w) * q.W; return WH.a0 - (WH.w * l - 0.3 * WH.w * l * l / q.W); } const k = q.k; return k < WH.T ? WH.a0 + WH.w * k : WH.a0 + WH.w * WH.T + WH.w * 0.16 * (1 - Math.exp(-(k - WH.T) / 0.16)); };
  const _a = V(), _b = V(), _h = V(), _u = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), ONE = V(1, 1, 1), PTS = Array.from({ length: WH.n + 1 }, () => V());
  const kit = (e, J) => { const K = e.model; if (K._chain === undefined) { let im = null, hook = null; for (const o of J.root.children) { if (o.isInstancedMesh && !o.userData.mine) im = o; else if (o !== J.hips && !o.isMesh && o.children.length === 1 && o.children[0].isMesh) hook = o; } K._chain = im && hook ? { im, hook } : null; } return K._chain; };
  const whirl = {
    id: 'whirl', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < WH.r - 0.3 && lvl(toT, 1.6) ? 0.7 : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.yaw = Math.atan2(toT.x, toT.z); ring(A, A.p, WH.r, A.wind, WARN); MV.sound('chainUp', e.centerPos()); G.sfx.monster(e.pos, e.def.sound, e.def.pitch, 0.7); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; A.a1 = WH.a0; MV.sound('chainWhirl', e.centerPos()); const f = H.ahead(e); G.vfx.slash(V(e.pos.x, e.pos.y + WH.y, e.pos.z), H.turn(f, 0), WH.r, TAU * 0.96, 0x9a948c, { r0: WH.r - 0.8, dur: WH.T + 0.05, tail: 0.5 }); }
      if (A.s < WH.T + 0.05) {
        // (struck as it comes round to you)
        const a0 = A.a1, a1 = Math.min(WH.a0 + TAU, WH.a0 + WH.w * A.s); A.a1 = a1; const n = (A.n = (A.n || 0) + 1);
        MV.each(tgt, (t) => { if (!H.inRing(t, A.p, WH.r, 1.6) || H.under(t)) return; let r = U.wrapAngle(Math.atan2(t.pos.x - A.p.x, t.pos.z - A.p.z) - A.yaw); if (r < WH.a0) r += TAU; if (r >= a0 - 0.25 && r <= a1 && E.reaches(e, t) && once(A, t, n)) H.hit(e, t, 0.9, { from: A.p, knock: 5, up: 1.5, shake: 0.4 }); });
      }
      if (A.s > 1.05) MV.end(e);
      return MV.STAND;
    },
    // the arm lifted straight over its hanging head and the hook sent round above it on more and more chain, the body turning after it as
    // if hung from it; brought down level and out, all the length of it, once round; and it drops slack and is gathered in
    pose(e, J, q) {
      const w = q.ph ? 1 : ease(q.w * 2.2), m = q.ph ? 1 - ease((q.k - 0.72) / 0.32) : w, lv = q.ph ? bump(q.k, -0.06, 0.05, 0.4, 0.7) : ease((q.w - 0.86) / 0.14) * 0.5, a = turnAt(q), S = J.spine, T = J.head.position.y;
      q.to(S.rotation, 'x', 0.06 + 0.1 * cos(a) * m, m); q.to(S.rotation, 'z', -0.12 * sin(a), m); q.add(J.hips.rotation, 'y', (0.35 * sin(a) + 0.2 * lv) * m); q.add(J.hips.position, 'y', (0.06 * w - 0.12 * lv) * m); q.add(J.hips.position, 'x', -0.07 * sin(a) * m); q.add(J.hips.position, 'z', -0.07 * cos(a) * m);
      for (const l of J.L) q.add(l.hip.rotation, 'x', 0.25 * cos(a + l.s) * m * 0.6);
      arm(q, J.arms[0], -0.1 + 0.13 * sin(a) * m + 0.18 * lv * sin(a), T + lerp(0.36, 0.2, lv), 0.06 + 0.13 * cos(a) + 0.18 * lv * cos(a), pl(-0.9, -0.1, 0.1), m, null, 0);
      arm(q, J.arms[1], 0.34, 0.12, 0.16, pl(0.7, -0.5, -0.3), m, null, 0.4);
      // (its own hook and chain, laid by the body as it hangs, are put by meanwhile and laid here instead)
      const K = kit(e, J); if (!K || (q.ph && q.k > 0.98)) return; K.im.count = 0; K.hook.visible = false;
      const g = MV.on(e, 'whirl', J.root, (o) => { const im = new THREE.InstancedMesh(K.im.geometry, K.im.material, WH.links); im.count = 0; im.frustumCulled = false; im.castShadow = true; im.userData.mine = true; const h = new THREE.Group(); h.add(new THREE.Mesh(K.hook.children[0].geometry, K.hook.children[0].material)); o.add(im, h); o.userData = { im, h }; });
      const sc = e.model.scale || 1, im = g.userData.im, hk = g.userData.h, R0 = WH.r / sc - 0.35, rr = q.ph ? lerp(lerp(1.7, R0, ease((q.k + 0.05) / 0.12)), 0.25, ease((q.k - 0.46) / 0.42)) : lerp(0.3, 1.7, ease(q.w * 1.1)), fall = q.ph ? ease((q.k - 0.5) / 0.4) : 0;
      J.arms[0].hand.updateWorldMatrix(true, false); E._.HB.inRoot(J.root, J.arms[0].hand, 0, -0.1, 0, _h); const ye = lerp(lerp(_h.y + 0.18 * w, WH.y / sc, Math.min(1, lv * 1.2)), 0.55, fall);
      // (from the hand out; each stretch a little behind the one before it)
      for (let i = 0; i <= WH.n; i++) { const u = i / WH.n, an = a + 0.1 * (1 - u) - 0.42 * u * u * (1 - fall), r = rr * u, k = 1 - u; PTS[i].set(_h.x * k + sin(an) * r, lerp(_h.y, ye, Math.pow(u, 0.65)) - 0.12 * sin(PI * u) * (1 - 0.7 * lv), _h.z * k + cos(an) * r); }
      let n = 0, carry = 0; const LK = 0.072;
      for (let i = 0; i < WH.n; i++) { _u.subVectors(PTS[i + 1], PTS[i]); const L = _u.length(); if (L < 1e-4) continue; _u.divideScalar(L); _q.setFromUnitVectors(UP, _u); let s = carry; for (; s < L && n < WH.links; s += LK) { _a.copy(PTS[i]).addScaledVector(_u, s); _q2.setFromAxisAngle(UP, n & 1 ? PI / 2 : 0); im.setMatrixAt(n++, _m.compose(_a, _b4.copy(_q).multiply(_q2), ONE)); } carry = s - L; }
      im.count = n; im.instanceMatrix.needsUpdate = true; hk.position.copy(PTS[WH.n]); hk.quaternion.setFromUnitVectors(_b.set(0, -1, 0), _u);
    },
    fx(e, q) { if (q.ph && q.k < WH.T && Math.random() < q.dt * 60) { const a = turnAt(q) + e.yaw - 0.4, r = R(2.6, WH.r); FX().norm.spawn(e.pos.x + sin(a) * r, e.pos.y + R(1.1, 1.6), e.pos.z + cos(a) * r, cos(a) * 7, R(-0.3, 0.5), -sin(a) * 7, R(0.3, 0.5), 0.1, 0.4, 0.5, 0.48, 0.45, 0.22, 0, 3); } },
  };
  const _b4 = new THREE.Quaternion();
  MV.set('ff_hookwraith', [MV.old('hook'), whirl]);

  // ------------------------------------------------ the lineman: his grip, and the current in him rolled into a ball and let drift after you
  const BL = { v: 6, turn: 2.2, life: 4.2, col: 0xc8d8f0 };
  MV.S.ballWind = (pos) => G.sfx.make(pos, 0.95, 0.75, (k) => { k.tn({ type: 'sawtooth', lp: 900, f0: 50, f1: 100, g: 0.45, a: 0.7, d: 0.15 }); k.tn({ type: 'square', lp: 1600, f0: 100, f1: 104, g: 0.14, a: 0.7, d: 0.15 }); for (let i = 0; i < 18; i++) k.nz({ t: k.t + 0.8 * Math.pow(i / 18, 0.7), f: [['highpass', k.vr(2700, 0.2)]], g: 0.35, d: 0.012 }); });
  MV.S.ballOut = (pos) => { G.sfx.make(pos, 0.7, 0.95, (k) => { k.tn({ f0: 150, f1: 48, g: 0.8, d: 0.16 }); k.tn({ type: 'sawtooth', lp: 1200, f0: 110, f1: 96, g: 0.4, a: 0.01, d: 0.5 }); k.nz({ f: [['bandpass', 2600, 0.8, 700, 0.3]], g: 0.6, d: 0.3 }); }); G.sfx.zap(pos); };
  MV.S.ballHum = (pos) => G.sfx.make(pos, 0.4, 0.4, (k) => { k.tn({ type: 'sawtooth', lp: 700, f0: 100, f1: 98, g: 0.4, a: 0.12, d: 0.26 }); for (let i = 0; i < 3; i++) k.nz({ t: k.t + Math.random() * 0.34, f: [['highpass', 3000]], g: 0.4, d: 0.01 }); });
  // the balls in the air, on every screen: arcs over each as it goes, now and then one to the floor under it, and its hum
  // (one flicker of it, k of its size: no shell to it, a knot of short arcs about a white heart that lights the air round it)
  MV.shotShape('arcball', () => [{ g: new THREE.IcosahedronGeometry(0.05, 1), m: 'silk' }]);
  const spark = (p, k) => {
    for (let i = 0; i < 4; i++) { const a = R(0, TAU), y = R(-1, 1), c = Math.sqrt(1 - y * y), r = R(0.2, 0.34) * k, b = a + R(1, 2.6), z = R(-1, 1), d = Math.sqrt(1 - z * z); FX().arcBolt(i < 2 ? p.clone() : V(p.x + cos(b) * d * r, p.y + z * r, p.z + sin(b) * d * r), V(p.x + cos(a) * c * r, p.y + y * r, p.z + sin(a) * c * r), { col: BL.col, w: 0.05 * k, life: 0.07, branches: i < 2 ? 1 : 0, minSeg: 0.05, rough: 0.45, restrike: 0 }); }
    FX().add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.09, 1.0 * k, 0.8 * k, 0.46, 0.56, 0.78, 1, 0, 0); FX().add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.09, 0.32 * k, 0.26 * k, 0.95, 0.98, 1, 1, 0, 0);
  };
  let rolling = -9;
  MV.V.balls = () => {
    if (Math.abs(G.game.time - rolling) < 0.3) return; let idle = 0, n = 0;
    const tick = () => {
      let any = 0; n++; rolling = G.game.time;
      for (const p of G.combat.projectiles) if (p.ball) {
        any++; spark(p.pos, 1); if (n % 9 === 0) MV.S.ballHum(p.pos.clone());
        if (n % 3 === 0) { const y = H.floor(p.pos.x, p.pos.y - 0.4, p.pos.z); if (y != null && p.pos.y - y < 2.4) FX().arcBolt(p.pos.clone(), V(p.pos.x + R(-0.7, 0.7), y + 0.03, p.pos.z + R(-0.7, 0.7)), { col: BL.col, w: 0.04, life: 0.07, branches: 1, minSeg: 0.09 }); }
        FX().add.spawn(p.pos.x + R(-0.2, 0.2), p.pos.y + R(-0.2, 0.2), p.pos.z + R(-0.2, 0.2), R(-0.4, 0.4), R(-0.3, 0.5), R(-0.4, 0.4), 0.35, 0.06, 0.01, 0.75, 0.85, 1, 0.8, 0, 1);
      }
      idle = any ? 0 : idle + 1; if (idle > 14 || !G.game.run) { rolling = -9; return; } G.vfx.after(tick, 40);
    };
    tick();
  };
  const ball = {
    id: 'ball', k: 'n',
    can: (e, t, toT, d) => (d >= 5 && d <= 12 && lvl(toT, 3) ? 0.8 : null),
    begin(e, A) { MV.sound('ballWind', e.centerPos()); },
    update(e, A, dt, tgt, toT) {
      if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; A.lockYaw = true; const f = H.ahead(e), p = V(e.pos.x + f.x * 0.75, e.pos.y + 1.15, e.pos.z + f.z * 0.75); H.shoot(e, 'arcball', p, tgt.eye.clone().sub(p).normalize(), BL.v, { dmg: e.dmg * 0.7, radius: 0.28, life: BL.life, homing: BL.turn, ball: 1 }); MV.show('balls'); MV.sound('ballOut', p); G.fx.flash(p, BL.col, 14, 0.15, 6); }
      if (A.s > 0.8) MV.end(e);
      return MV.STAND;
    },
    // bent over his own hands, the arms jerking, what is between them growing; both palms shoved out after it, thrown back on his heels by it
    pose(e, J, q) {
      const w = q.ph ? 1 : ease(q.w * 1.7), k = q.ph ? ease(q.k / 0.1) : 0, m = q.ph ? 1 - ease((q.k - 0.42) / 0.36) : w, jk = (q.ph ? 0.3 * Math.exp(-q.k * 6) : q.w) * 0.05 * Math.sign(sin(q.gt * 47)) * Math.abs(sin(q.gt * 23)), S = J.spine;
      q.to(S.rotation, 'x', lerp(0.4, -0.06, k) + jk, m); q.to(S.rotation, 'y', lerp(0.22, 0, k) + jk, m); q.to(J.head.rotation, 'x', lerp(0.28, 0.05, k) - jk * 2, m); q.to(J.head.rotation, 'y', jk * 3, m);
      const gr = 0.05 + 0.12 * (q.ph ? 1 : q.w), y = lerp(0.3, 0.44, k), z = lerp(0.3, 0.52, k);
      J.arms.forEach((a, i) => { const s = i ? 1 : -1; arm(q, a, s * lerp(gr + 0.05, 0.13, k), y + jk * s, z, pl(s * 0.9, -0.5, -0.2), m, null, s * lerp(1.2, 0, k)); });
      q.add(J.hips.position, 'y', -0.1 * w * m); q.add(J.hips.position, 'z', (-0.08 + 0.02 * k) * m); J.L.forEach((l, i) => { q.to(l.hip.rotation, 'x', i ? 0.18 : -0.52, m); q.to(l.kn.rotation, 'x', i ? 0.42 : 0.6, m); });
    },
    fx(e, q) {
      const J = e.model.J; if (q.ph && q.k > 0.25) return; const k = q.ph ? 0.6 : q.w, p = H.at(J.spine, 0, 0.32, 0.36);
      if (Math.random() < q.dt * (8 + 26 * k)) { const a = H.at(J.arms[Math.random() < 0.5 ? 0 : 1][Math.random() < 0.5 ? 'el' : 'hand'], 0, 0, 0); FX().arcBolt(a, p, { col: BL.col, w: 0.04, life: 0.06, branches: 0, minSeg: 0.05, rough: 0.35 }); }
      if (Math.random() < q.dt * 9 * k) { const a = R(0, TAU), y = H.floor(e.pos.x, e.pos.y, e.pos.z); FX().arcBolt(p, V(e.pos.x + cos(a) * 0.7, (y == null ? e.pos.y : y) + 0.03, e.pos.z + sin(a) * 0.7), { col: BL.col, w: 0.035, life: 0.06, branches: 1, minSeg: 0.08 }); FX().sparks(p, null, 2, 0xffd8a8, 3); }
      const s = e._mv; if (!q.ph && q.w > 0.1 && !(s.spT > q.gt && s.spT < q.gt + 0.1)) { s.spT = q.gt + 0.04; spark(p, 0.2 + 0.7 * q.w); }
    },
  };
  MV.set('ff_lineman', [MV.old('shockgrab'), ball]);
})();
