'use strict';
// What some of the common foes throw or spit at one who stays up in the air, besides their other blow at one up there (foemoves_air.js, which says which of the
// two comes next, and has how a thing thrown goes: out of the hand, at where you will be by then, on past you to the first thing in its way):
// the ogre a stone off the floor, the worm a clod of what it bores through, the sentinel light off the point of its spear, the ice warden a lump of ice,
// the rover a ball of its current. Nothing marks who it is for. Each screen draws what is in the hand from how far the move is (fx), and what flies from one word.
(function () {
  const A_ = G.Air, MV = G.FoeMoves, Kt = MV && MV.airKit, H = MV && MV.H, E = G.enemies, U = G.U, V = U.V, R = U.rand, sin = Math.sin, cos = Math.cos, ease = MV.ease, c01 = MV.c01, bump = MV.bump, TAU = Math.PI * 2;
  if (!Kt) return;
  const { reg, thrower, take, turnTo, wnd, THROW, lump, rough, rockGeo, iceGeo, iceMat, puff, armTo, tool, grip, foot, turn3, hipsAt, partOf, size, more, DUST, SUN, ARC, PS, PI_ } = Kt;
  const FX = () => G.fx, UP = V(0, 1, 0), lerp = (a, b, k) => a + (b - a) * k, T1 = V(), T2 = V(), mk = (pos, T, v, f) => G.sfx.make(pos, T, v, f);
  // where the hand (the mouth, the point) is, kept by its picture every frame; old: as it is reckoned to be
  const keep = (e, p) => { e._ftP = p; e._ftT = A_.clock(); return p; }, held = (e, old) => (e._ftP && A_.clock() - e._ftT < 0.12 ? e._ftP.clone() : old);
  const ahead = (e, y, f, h) => V(e.pos.x + sin(y) * f * size(e), e.pos.y + h * size(e), e.pos.z + cos(y) * f * size(e));
  const through = (n, dt, fn) => { let k = dt * n; while (k > 0) { if (Math.random() < k) fn(); k -= 1; } };
  // a round of it: w 0..1 wound up, th 0..1 through (the last of the wind-up and a moment after), down 0..1 the rest of the way, m how much of it is on the body
  const round = (q, back, rest) => ({ w: q.ph ? 1 : q.w, th: q.ph ? 0.35 + 0.65 * ease(q.k / 0.1) : 0.35 * ease((q.w - 0.9) / 0.1), dn: q.ph ? ease((q.k - 0.06) / 0.2) : 0, m: q.ph ? 1 - ease((q.k - back) / rest) : ease(q.w * 6) });

  // ================================================================ the ogre: down on one side, a stone as big as a head prised out of the floor with its free hand, and hurled over the shoulder
  THROW.stone = {
    make: () => lump(rockGeo(), G.world.mats.rock, 0.34), fly(o, p, v, dt) { const m = o.g.children[0]; m.rotation.x += dt * 9; m.rotation.z += dt * 4; through(34, dt, () => puff(p.x + R(-0.25, 0.25), p.y + R(-0.25, 0.25), p.z + R(-0.25, 0.25), 0, R(-0.5, 0), 0, 0.6, 0.1, 0.34, DUST, 0.3)); },
    end(p) { FX().debris(p, G.world.mats.rock, 9, 0.18, 4.4); FX().dust(p, V(0, 0.4, 0), DUST, 8); G.sfx.impact(p, 'stone'); if (MV.S.rockBreak) MV.S.rockBreak(p, 0.5); },
  };
  reg('brute', thrower({
    id: 'airstone', kind: 'stone', W: 1.2, v: 19, r: 0.42, g: 9, all: 2.05, k: 0.85, from: (e, y) => held(e, ahead(e, y, 0.8, 3)),
    pose(e, J, q) {
      const { w, th, dn, m } = round(q, 0.5, 0.4), bend = ease(w / 0.22) * (1 - ease((w - 0.32) / 0.22)), up = ease((w - 0.36) / 0.34), b = up * (1 - th), T = J.torso, a = J.arms[0], c = J.arms[1], tr = q.ph ? 0 : 0.02 * up * sin(q.gt * 39), pry = bend * 0.06 * sin(q.gt * 27);
      q.add(J.hips.position, 'y', (-0.5 * bend - 0.16 * b - 0.1 * th) * m); q.add(J.hips.position, 'z', (-0.18 * b + 0.25 * th) * m);
      q.to(T.rotation, 'x', lerp(0.95 * bend - 0.38 * b + 0.2 * th, 0.6, dn) + pry, m); q.to(T.rotation, 'y', lerp(0.35 * bend - 0.85 * b + 0.45 * th, 0.8, dn), m); q.to(J.head.rotation, 'x', -0.45 * bend - 0.5 * up, m); q.to(J.head.rotation, 'y', 0.6 * b - 0.4 * th, m);
      J.L.forEach((l, i) => { q.add(l.hip.rotation, 'x', (-1.05 * bend + (i ? -0.45 : 0.3) * (0.5 * b + th)) * m); q.add(l.kn.rotation, 'x', (1.5 * bend + 0.35 * b + (i ? 0.35 : 0.15) * th) * m); });
      q.to(a.sh.rotation, 'x', lerp(lerp(lerp(-0.6 - 0.35 * bend, -3.5, up), -2.45, th), -0.45, dn) + tr, m); q.to(a.sh.rotation, 'z', lerp(-0.1 - 0.35 * b, 0.35, dn), m); q.to(a.el.rotation, 'x', lerp(lerp(-0.25, -1.15, up), -0.1, th), m);
      q.to(c.sh.rotation, 'x', lerp(0.3 * bend - 1.15 * b + 0.35 * th, 0.6, dn), m); q.to(c.sh.rotation, 'z', 0.45, m * 0.8); q.to(c.el.rotation, 'x', -0.4, m);
    },
    fx(e, q) {
      const h = e.model.J.arms[0].hand, p = H.at(h, 0, -0.2, 0.08); if (q.ph) { if (q.k < 0.1) keep(e, p); return; } keep(e, p); const fy = e.pos.y;
      if (q.w > 0.1) { const g = MV.on(e, 'airstone', h, (o) => o.add(lump(rockGeo(), G.world.mats.rock, 0.34))); g.position.set(0, -0.2, 0.08); g.visible = q.w > 0.2; g.scale.setScalar(1 / size(e)); g.rotation.set(0.5, 0.9, 0.2); }
      if (q.w >= 0.22 && q.w - q.dt / q.W < 0.22) { const c = V(p.x, fy + 0.05, p.z); if (MV.S.rockTear) MV.S.rockTear(c); FX().debris(c, G.world.mats.rock, 6, 0.1, 3); FX().decal(V(c.x, fy + 0.02, c.z), UP, 'crack', 1.2, true); }
      through(50 * bump(q.w, 0.1, 0.2, 0.34, 0.5), q.dt, () => puff(p.x + R(-0.3, 0.3), Math.max(fy + 0.05, p.y - 0.3), p.z + R(-0.3, 0.3), R(-0.7, 0.7), R(0.3, 1.1), R(-0.7, 0.7), 0.8, 0.2, 0.8, DUST, 0.34));
      if (q.w > 0.4) through(14, q.dt, () => puff(p.x + R(-0.2, 0.2), p.y - 0.25, p.z + R(-0.2, 0.2), 0, 0, 0, 0.8, 0.04, 0.03, 0x5e554a, 1, 11, 0.3));
    },
  }));

  // ================================================================ the worm: up through the floor as far as its first rings, its throat working; then the head is flung at you and a clod comes out of it
  const SPIT = { up: 0.42, W: 1.35, W2: 0.95 }; let clodG = null, clodM = null;
  // (earth of the floor, and the stones that were in it)
  const clod = () => { const g = new THREE.Group(); g.add(earth()); for (const [x, y, z, r] of [[0.3, 0.12, 0.1, 0.12], [-0.2, 0.26, 0.12, 0.1], [-0.1, -0.12, 0.3, 0.13], [0.12, -0.3, -0.08, 0.11], [-0.28, -0.1, -0.14, 0.1], [0.1, 0.16, -0.29, 0.12]]) { const m = lump(rockGeo(), G.world.mats.rock, r); m.position.set(x, y, z); m.rotation.set(x * 9, y * 9, z * 9); g.add(m); } return g; };
  const earth = () => lump(clodG || (clodG = rough(1, 0.24, 2.7)), clodM || (clodM = new THREE.MeshStandardMaterial({ color: 0x2c2117, roughness: 1 })), 0.36);
  THROW.clod = {
    make: clod, fly(o, p, v, dt) { const m = o.g.children[0]; m.rotation.x += dt * 7; m.rotation.y += dt * 5; through(60, dt, () => puff(p.x + R(-0.25, 0.25), p.y + R(-0.25, 0.25), p.z + R(-0.25, 0.25), v.x * 0.1 + R(-0.3, 0.3), v.y * 0.1, v.z * 0.1 + R(-0.3, 0.3), 0.7, R(0.04, 0.09), 0.03, 0x4a3c2e, 1, 9, 0.3)); },
    end(p) { FX().debris(p, G.world.mats.rock, 7, 0.14, 4); for (let i = 0; i < 26; i++) { const a = R(0, TAU), u = R(-1, 1), k = Math.sqrt(1 - u * u), v = R(1.5, 5); puff(p.x, p.y, p.z, k * cos(a) * v, u * v + 1, k * sin(a) * v, R(0.5, 1), R(0.06, 0.13), 0.04, 0x4a3c2e, 1, 9, 0.5); } FX().dust(p, null, 0x6a5a48, 9); G.sfx.impact(p, 'dirt'); },
  };
  const maw = (e, y) => held(e, ahead(e, y, 0.9, 2.1));
  const spit = thrower({
    id: 'airspit', kind: 'clod', W: SPIT.W, v: 21, r: 0.45, g: 8, all: SPIT.W + 0.75, R: 20, from: maw, sent(e, A, a) { MV.show('spew', a, H.flat(A.P.x - a.x, A.P.z - a.z)); MV.sound('spew', a, 1); },
    pose(e, J, q) {
      const k = q.ph ? ease(q.k / 0.1) : 0, b = q.ph ? 1 - ease((q.k - 0.3) / 0.4) : 1, a = q.ph ? 1 : ease((q.w - (q.W > 1.1 ? 0.3 : 0)) / 0.3), h = J.head, w = a * b;
      q.to(h.rotation, 'x', lerp(-1.25, -0.72, k), w); q.to(h.rotation, 'z', 0, w); q.to(h.rotation, 'y', 0, w); q.add(h.position, 'y', (1.0 - 0.25 * k) * w); q.add(h.position, 'z', (-0.6 + 1.15 * k) * w);
      const mo = (0.14 * a + 0.26 * k) * b; q.add(J.mouth.scale, 'x', mo); q.add(J.mouth.scale, 'y', mo); if (!q.ph) q.add(J.mouth.rotation, 'z', 0.1 * sin(q.gt * 24) * a);
      J.segs.forEach((s, i) => { const u = Math.max(0, 1 - i * 0.3); q.add(s.position, 'y', (0.72 - 0.25 * k) * u * w); q.add(s.position, 'z', (-0.25 + 0.5 * k) * u * w); const p = q.ph ? 0 : 0.26 * Math.max(0, sin(q.gt * 10 + i * 1.1)) * a * (1 - i * 0.09); q.add(s.scale, 'x', p); q.add(s.scale, 'y', p); });
    },
    fx(e, q) { const m = e.model.J.mouth, p = H.at(m, 0, 0, 0.3); if (!e.model.group.visible) return; if (!q.ph || q.k < 0.1) keep(e, p); if (q.ph) return; if (q.w > 0.55) { const g = MV.on(e, 'airclod', m, (o) => o.add(clod())); g.position.set(0, 0, 0.12); g.scale.setScalar(ease((q.w - 0.55) / 0.3) * 0.85 / size(e)); } through(26 * q.w, q.dt, () => puff(p.x + R(-0.2, 0.2), p.y + R(-0.25, 0), p.z + R(-0.2, 0.2), R(-0.3, 0.3), 0, R(-0.3, 0.3), 0.7, R(0.03, 0.07), 0.03, 0x42362a, 1, 9, 0.2)); },
  });
  const begin0 = spit.begin, upd0 = spit.update;
  spit.can = (e, t, toT, d) => (d < 18 && A_.open(ahead(e, Math.atan2(toT.x, toT.z), 0.9, 2.1), A_.chest(t)) ? (e._ftUnder ? SPIT.W : SPIT.W2) : null);
  spit.begin = function (e, A, t) { e._ftP = null; A.down = e._ftUnder; A.under = !!A.down; begin0.apply(this, arguments); A.yaw = undefined; MV.sound('spew', e.centerPos(), 0); if (A.down) e.yaw = Math.atan2(t.pos.x - e.pos.x, t.pos.z - e.pos.z); };
  spit.update = function (e, A, dt, tgt) {
    e.surfaceT = Math.max(e.surfaceT || 0, 1.3); if (A.yaw === undefined) e.yaw += U.wrapAngle(Math.atan2(tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z) - e.yaw) * Math.min(1, dt * 6);
    if (A.down) { if (A.t < SPIT.up) { e.model.group.visible = false; if (Math.random() < dt * 30) FX().dust(V(e.pos.x + R(-0.6, 0.6), e.pos.y + 0.05, e.pos.z + R(-0.6, 0.6)), V(0, 1.2, 0), 0x6a5a48, 2); return MV.STAND; } A.down = A.under = false; e.burrowed = false; e.model.group.visible = true; e.emergeT = 0; MV.show('airBreach', H.onFloor(e.pos), 1.5); MV.sound('airLeap', e.pos); }
    return upd0.apply(this, arguments);
  };
  reg('worm', spit);

  // ================================================================ the sentinel: the spear laid back over its shoulder, the sun gathering on its point; then the thrust, and the light goes on without it
  let sunM = null, sunC = null; const sunMat = () => sunM || (sunM = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, 0.75), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), sunGl = () => sunC || (sunC = new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0xffa040, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  let spG = null; const spear = () => { if (!spG) spG = new THREE.OctahedronGeometry(1, 1); const g = new THREE.Group(), a = new THREE.Mesh(spG, sunMat()); a.scale.set(0.05, 0.75, 0.05); g.add(a); for (let i = 0; i < 7; i++) { const s = new THREE.Sprite(sunGl()), k = 1 - Math.abs(i - 3) / 4.5; s.position.y = (i - 3) * 0.24; s.scale.setScalar(0.62 * k); g.add(s); } return g; };
  THROW.sunlance = {
    make: spear, fly(o, p, v, dt) { const d = v.clone().normalize(); o.g.quaternion.setFromUnitVectors(UP, d); through(80, dt, () => FX().add.spawn(p.x - d.x * R(0, 1) + R(-0.08, 0.08), p.y - d.y * R(0, 1) + R(-0.08, 0.08), p.z - d.z * R(0, 1) + R(-0.08, 0.08), R(-0.4, 0.4), R(-0.4, 0.4), R(-0.4, 0.4), R(0.25, 0.5), 0.07, 0.015, 1.3, 0.68, 0.22, 0.9, 0, 0.5)); },
    end(p) { FX().flash(p, 0xffc070, 20, 0.22, 8); FX().sparks(p, null, 14, 0xffc080, 5); for (let i = 0; i < 20; i++) FX().add.spawn(p.x, p.y, p.z, R(-3, 3), R(-3, 3), R(-3, 3), R(0.25, 0.5), 0.09, 0.02, 1.3, 0.68, 0.22, 0.9, 0, 2); if (MV.S.airSun) MV.S.airSun(p, 1); },
  };
  const pointY = (e, sp) => { if (e._ftPt === undefined) { let y = 1.1; sp.traverse((o) => { if (o.geometry && o.geometry.attributes && o.geometry.attributes.position) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; if (b && isFinite(b.max.y)) y = Math.max(y, b.max.y); } }); e._ftPt = Math.min(2, y); } return e._ftPt; };
  reg('ff_sentinel', thrower({
    id: 'airlance', kind: 'sunlance', W: 1.05, v: 32, r: 0.45, all: 1.95, from: (e, y) => held(e, ahead(e, y, 1.3, 2.7)), begin: (e) => MV.sound('airSun', e.centerPos(), 0), sent: (e, A, a) => MV.sound('airSun', a, 1), hit: { src: 'beam' },
    pose(e, J, q) {
      const { w, th, dn, m } = round(q, 0.45, 0.4), u = ease(w * 1.7), b = u * (1 - th), sp = partOf(e, 'spear'), sh = partOf(e, 'shield'), tr = q.ph ? 0 : 0.008 * u * sin(q.gt * 41), hy = 0.9 - 0.07 * b - 0.04 * th, el = lerp(0.85, 0.7, dn);
      hipsAt(q, J, hy, -0.12 * b + 0.16 * th, m); turn3(q, J.hips, 0, -0.45 * b + 0.28 * th, 0, m); turn3(q, J.spine, -0.34 * b + 0.16 * th + tr, -0.45 * b + 0.4 * th, 0.1 * b, m); turn3(q, J.head, -0.45, 0.65 * b - 0.45 * th, 0, m);
      foot(q, J.L[0], PS, hy, -0.3 - 0.06 * b, 0, 0.35 * th, -0.12, m); foot(q, J.L[1], PS, hy, 0.26 + 0.12 * th, 0, 0, 0.12, m);
      if (sp) { tool(q, J, sp, lerp(-0.36, -0.2, th), lerp(1.6, 1.85, th) - 0.12 * dn, lerp(-0.34, 0.5, th), T1.set(0, -sin(el), -cos(el)), T2.set(0, cos(el), -sin(el)), m); grip(q, J.arms[0], PS, 0, -0.9, 0.1, -0.5, m); }
      if (sh) { tool(q, J, sh, lerp(0.42, 0.55, th), 1.3 - 0.15 * th, lerp(0.46, 0.05, th), T1.set(0, -1, 0.1), T2.set(0.15, 0.1, 1), m); grip(q, J.arms[1], PS, 0, 1, -0.3, -0.3, m); }
    },
    fx(e, q) {
      const sp = partOf(e, 'spear'); if (!sp || (q.ph && q.k > 0.1)) return; const p = H.at(sp, 0, pointY(e, sp), 0), w = q.ph ? 1 : q.w; keep(e, p); if (q.ph) return;
      const g = MV.on(e, 'airlance', sp, (o) => o.add(spear())), k = ease((w - 0.15) / 0.7); g.position.set(0, pointY(e, sp) - 0.3, 0); g.scale.set(1, Math.max(0.01, k), 1).multiplyScalar(1 / size(e));
      FX().add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.05, 0.1 + 0.3 * w * w, 0.08 + 0.2 * w, 0.9 * w, 0.46 * w, 0.14 * w, 0.7, 0, 0); through(12 + 40 * w, q.dt, () => { const T = R(0.3, 0.5), x = R(-0.9, 0.9), y = R(-0.5, 1.2), z = R(-0.9, 0.9); FX().add.spawn(p.x + x, p.y + y, p.z + z, -x / T, -y / T, -z / T, T, 0.045, 0.06, 1.15, 0.58, 0.2, 0.9, 0, 0); });
    },
  }));

  // ================================================================ the ice warden: one fist into the floor, and it comes up in a block of ice; that is thrown off it, from behind the shoulder
  const block = () => { const g = new THREE.Group(); for (const [x, y, z, r, l, a, b] of [[0, -0.34, 0, 0.3, 0.72, 0, 0], [0.12, -0.1, 0.05, 0.19, 0.5, 0.5, -0.8], [-0.13, -0.12, 0, 0.18, 0.46, -0.4, 0.9], [0, -0.1, -0.13, 0.17, 0.44, -1, 0.1]]) { const m = new THREE.Mesh(iceGeo(), iceMat()); m.castShadow = true; m.position.set(x, y, z); m.scale.set(r, l, r); m.rotation.set(a, 0, b); g.add(m); } const o = new THREE.Group(); o.add(g); return o; };
  THROW.iceblock = {
    make: block, fly(o, p, v, dt) { const m = o.g.children[0]; m.rotation.x += dt * 8; m.rotation.z += dt * 3; through(46, dt, () => puff(p.x + R(-0.25, 0.25), p.y + R(-0.25, 0.25), p.z + R(-0.25, 0.25), 0, R(-0.3, 0), 0, 0.6, 0.12, 0.4, 0xd4dfe8, 0.34)); },
    end(p) { FX().iceBurst(p, 22, 5, 1.2); for (let i = 0; i < 8; i++) puff(p.x, p.y, p.z, R(-1.5, 1.5), R(-0.5, 1.6), R(-1.5, 1.5), 0.8, 0.3, 0.9, 0xd4dfe8, 0.4, 0.3); G.sfx.breakObj(p, 'glass'); },
  };
  reg('ff_icewarden', thrower({
    id: 'airshard', kind: 'iceblock', W: 1.2, v: 20, r: 0.45, g: 8, all: 2.1, from: (e, y) => held(e, ahead(e, y, 0.8, 2.9)), begin: (e) => MV.sound('airIce', e.pos, 0), sent: (e, A, a) => G.sfx.ice(a),
    pose(e, J, q) {
      const { w, th, dn, m } = round(q, 0.5, 0.42), bend = ease(w / 0.24) * (1 - ease((w - 0.34) / 0.22)), up = ease((w - 0.36) / 0.34), b = up * (1 - th), tr = q.ph ? 0 : 0.014 * w * sin(q.gt * 43), hy = lerp(1.02 - 0.3 * bend - 0.08 * b, 1.04, th);
      hipsAt(q, J, hy, -0.14 * b + 0.2 * th, m); turn3(q, J.hips, 0, 0.15 * bend - 0.4 * b + 0.25 * th, 0, m); turn3(q, J.spine, lerp(0.85 * bend - 0.34 * b + 0.05 * th, 0.5, dn) + tr, lerp(0.3 * bend - 0.5 * b + 0.35 * th, 0.6, dn), 0, m); turn3(q, J.head, -0.4 * bend - 0.5 * up, 0.5 * b - 0.3 * th, 0, m);
      foot(q, J.L[0], PI_, hy, -0.2 - 0.1 * up, 0, 0.35 * th, -0.3, m); foot(q, J.L[1], PI_, hy, 0.2 + 0.14 * up, 0, 0, 0.3, m);
      const x = lerp(lerp(lerp(-0.5, -0.85, up), -0.3, th), 0.35, dn), y = lerp(lerp(lerp(0.16, 2.35, up), 2.75, th), 0.95, dn), z = lerp(lerp(lerp(0.85, -0.45, up), 0.85, th), 0.8, dn);
      armTo(q, J, J.arms[0], PI_, x, y + tr * 2, z, -0.95, lerp(0.3, -0.1, up), -0.5, -0.3, m); armTo(q, J, J.arms[1], PI_, lerp(0.75, 0.9, th), lerp(0.9 + 1.0 * up, 0.8, th), lerp(0.5 + 0.35 * up, -0.35, th), 0.95, -0.2, -0.4, 0.3, m);
    },
    fx(e, q) {
      const h = e.model.J.arms[0].hand, p = H.at(h, 0, -0.3, 0); if (q.ph) { if (q.k < 0.1) keep(e, p); return; } keep(e, p);
      if (q.w > 0.16) { const k = ease((q.w - 0.16) / 0.34), g = MV.on(e, 'airblock', h, (o) => o.add(block())); g.position.set(0, -0.3, 0); g.scale.setScalar(Math.max(0.01, k) / size(e)); }
      if (q.w >= 0.3 && q.w - q.dt / q.W < 0.3) { const c = V(p.x, e.pos.y + 0.1, p.z); FX().iceBurst(c, 12, 4, 1); FX().decal(V(c.x, e.pos.y + 0.02, c.z), UP, 'crack', 1.5, true); G.sfx.ice(c); }
      through(40 * bump(q.w, 0.05, 0.16, 0.5, 0.8), q.dt, () => puff(p.x + R(-0.3, 0.3), p.y + R(-0.2, 0.3), p.z + R(-0.3, 0.3), R(-0.5, 0.5), R(0.1, 0.8), R(-0.5, 0.5), 0.7, 0.18, 0.6, 0xd4dfe8, 0.3));
    },
  }));

  // ================================================================ the rover: the arm run up, a ball of its current swelling between the prongs at the end of it, and shot off with a kick
  let orbG = null, orbM = null, orbC = null; const orb = () => { if (!orbG) { orbG = new THREE.IcosahedronGeometry(1, 2); orbM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 2.2, 3.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); orbC = new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: 0x6a90ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }); } const g = new THREE.Group(), a = new THREE.Mesh(orbG, orbM), b = new THREE.Sprite(orbC); a.scale.setScalar(0.11); b.scale.setScalar(0.95); g.add(a, b); return g; };
  const jag = (p, r, w) => FX().arcBolt(p, V(p.x + R(-r, r), p.y + R(-r, r), p.z + R(-r, r)), { col: ARC, w, life: 0.08, branches: 0 });
  THROW.orb = {
    make: orb, fly(o, p, v, dt) { o.g.scale.setScalar(1 + 0.2 * sin(this.n = (this.n || 0) + dt * 60)); through(30, dt, () => jag(p, 0.45, 0.025)); through(50, dt, () => FX().add.spawn(p.x + R(-0.1, 0.1), p.y + R(-0.1, 0.1), p.z + R(-0.1, 0.1), R(-0.6, 0.6), R(-0.6, 0.6), R(-0.6, 0.6), 0.3, 0.06, 0.015, 0.6, 0.85, 1.6, 0.9, 0, 1)); },
    end(p) { for (let i = 0; i < 6; i++) jag(p, 1, 0.05); FX().flash(p, ARC, 24, 0.18, 8); FX().sparks(p, null, 12, ARC, 5); G.sfx.zap(p); },
  };
  reg('ff_rover', thrower({
    id: 'airorb', kind: 'orb', W: 0.95, v: 30, r: 0.5, all: 1.75, from: (e, y) => held(e, V(e.pos.x + sin(y) * 0.45, e.pos.y + 1.75 * size(e) / 1.2, e.pos.z + cos(y) * 0.45)), begin: (e) => MV.sound('airCable', e.centerPos(), 0), sent: (e, A, a) => G.sfx.zap(a), hit: { src: 'shock' },
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.5) / 0.35) : ease(q.w * 2.4), b = q.ph ? bump(q.k, 0, 0.03, 0.07, 0.4) : 0, c = q.ph ? 0 : ease((q.w - 0.45) / 0.45), tr = q.ph ? 0 : 0.02 * q.w * sin(q.gt * 67);
      q.to(J.arm0.rotation, 'y', 0, k); q.to(J.a1.rotation, 'x', 0.05 - 0.28 * c + tr - 0.3 * b, k); q.to(J.a2.rotation, 'x', 0.55 + 0.3 * c - tr + 0.4 * b, k); q.to(J.a3.rotation, 'x', 0.25 - 0.1 * c, k); q.add(J.body.rotation, 'x', -0.1 * k - 0.04 * c - 0.09 * b); q.add(J.body.position, 'y', -0.02 * k - 0.07 * b); q.to(J.pan.rotation, 'y', 0, k); q.to(J.cam.rotation, 'x', -0.75, k);
    },
    fx(e, q) { const t = e.model.J.tip, p = H.at(t, 0, 0, 0), w = q.w; if (!q.ph || q.k < 0.1) keep(e, p); if (q.ph) return; const g = MV.on(e, 'airorb', t, (o) => o.add(orb())); g.scale.setScalar(Math.max(0.01, ease((w - 0.1) / 0.75) * (1 + 0.1 * sin(q.gt * 50))) / size(e)); through(6 + 26 * w, q.dt, () => jag(p, 0.15 + 0.3 * w, 0.02)); through(40 * w, q.dt, () => { const x = R(-0.6, 0.6), y = R(-0.6, 0.6), z = R(-0.6, 0.6); FX().add.spawn(p.x + x, p.y + y, p.z + z, -x * 3, -y * 3, -z * 3, 0.32, 0.04, 0.05, 0.5, 0.75, 1.5, 0.9, 0, 0); }); },
  }));
  MV.WARM.push(() => { const g = new THREE.Group(); g.add(spear(), orb(), block()); return g; }, () => clod());

  const N = MV.AIRNAME; for (const [k, id, name] of [['brute', 'airstone', '石投げ'], ['worm', 'airspit', '土塊吐き'], ['ff_sentinel', 'airlance', '陽光の槍'], ['ff_icewarden', 'airshard', '氷塊投げ'], ['ff_rover', 'airorb', '電撃球']]) (N[k] = N[k] || []).push(id, name);
})();
