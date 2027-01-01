'use strict';
// 空挺兵: what its jet pack, its missiles and its rocket run look and sound like. Nothing here decides anything (js/para.js does).
//   JF.tick(dt)             each frame: the pack's flames, smoke, sound and shake by G.player.jet and the mates' (JF.mates, told by js/coop/parasync.js)
//   JF.burst(pos, dir) / JF.glide(pos) / JF.salvo() / JF.kick(n)   a 急加速, a 滑走 begun, the missiles sent off, one rocket of 爆撃 (your own)
//   JF.snd(name, pos)       fuel dry ignite burst launch hit bombEnd nuke (audio.js A.para)
//   JF.pose(J, who, dt)     laid over a figure's pose (avatar.js, coop/body.js): legs trailing under the thrust, lying forward in a glide
//   VX.paraShot(at, dir, k) VX.paraHit(p, k) VX.paraLift(p) VX.paraNuke(p, r): shown on every screen alike (VX.shared)
// The flames stand at the nozzles of the figure's own pack (classlook2.js AV.jetNozzles); in first person only what the pack throws down past
// you is seen.
(function () {
  const JF = (G.ParaFx = {});
  const CA = G.CastAnim, CH = G.CastHold, VX = G.vfx, IC = G.Icons, U = G.U, V3 = THREE.Vector3, V = (x, y, z) => new V3(x || 0, y || 0, z || 0);
  const rnd = (a, b) => a + Math.random() * (b - a), c01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), sm = (a, b, x) => { const t = c01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const me = () => G.player, outside = () => !!(G.avatar && G.avatar.tpK > 0.5);
  JF.snd = (name, pos) => { if (G.sfx && G.sfx.para) G.sfx.para(name, pos || null); };

  // ================================================================ the flames
  // one flame: a tapering sleeve lit from inside, its light torn along its length by a noise that runs down it; k its strength
  const TIME = { value: 0 }, FOG = { value: 0.02 };
  { const f0 = VX.setFog; VX.setFog = function (c, d) { FOG.value = d; return f0.apply(VX, arguments); }; }
  const FV = 'varying vec2 vU; varying float vD; varying float vN; void main() { vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; vec3 n = normalize(normalMatrix * normal); vN = abs(dot(n, normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }';
  const FF = `uniform float uT; uniform float uK; uniform float uS; uniform vec3 uA; uniform vec3 uB; uniform float uFogD; varying vec2 vU; varying float vD; varying float vN;
    float h(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main() {
      float y = 1.0 - vU.y, a = vU.x * 8.0; float q = n(vec2(a, y * 5.0 - uT * 15.0 + uS)) * 0.6 + n(vec2(a * 2.0, y * 11.0 - uT * 27.0 + uS)) * 0.4;
      float body = smoothstep(1.0, 0.25, y + (q - 0.5) * 0.9 * y), rings = 1.0 + 0.45 * sin(y * 34.0 - uT * 4.0) * exp(-y * 3.4);
      float l = body * rings * smoothstep(0.0, 0.55, vN) * uK * exp(-uFogD * uFogD * vD * vD);
      gl_FragColor = vec4(mix(uA, uB, smoothstep(0.0, 0.75, y + (q - 0.5) * 0.3)) * l, 1.0); }`;
  let geo = null; const fGeo = () => geo || (geo = (() => { const g = new THREE.LatheGeometry([[0.034, 0], [0.047, -0.09], [0.05, -0.2], [0.042, -0.42], [0.026, -0.7], [0.006, -1]].map((p) => new THREE.Vector2(p[0], p[1])), 12); const u = g.attributes.uv, y = g.attributes.position; for (let i = 0; i < u.count; i++) u.setY(i, 1 + y.getY(i)); g.userData.shared = true; return g; })());
  const fMat = (a, b) => new THREE.ShaderMaterial({ uniforms: { uT: TIME, uK: { value: 0 }, uS: { value: Math.random() * 50 }, uA: { value: new THREE.Color(...a) }, uB: { value: new THREE.Color(...b) }, uFogD: FOG }, vertexShader: FV, fragmentShader: FF, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  // (the burning throat, blue-white; the orange it draws out behind it)
  const flame = () => { const g = new THREE.Group(), mk = (a, b, w, l) => { const m = new THREE.Mesh(fGeo(), fMat(a, b)); m.scale.set(w, l, w); m.userData.w = w; m.userData.l = l; m.frustumCulled = false; g.add(m); return m; }; mk([1.5, 1.15, 0.8], [1.25, 0.34, 0.05], 1.25, 0.95); mk([1.3, 1.7, 2.6], [0.5, 0.75, 1.7], 0.72, 0.42); g.visible = false; return g; };
  const sets = new Map(), _q = new THREE.Quaternion(), _p = V(), _d = V();
  const setOf = (who) => { let s = sets.get(who); if (!s) sets.set(who, (s = { f: [flame(), flame()], k: 0, sm: 0, seen: 0 })); for (const f of s.f) if (f.parent !== G.scene) G.scene.add(f); return s; };
  const drop = (who) => { const s = sets.get(who); if (!s) return; for (const f of s.f) { if (f.parent) f.parent.remove(f); for (const m of f.children) m.material.dispose(); } sets.delete(who); };
  const STR = [0, 1, 0.55, 0.8, 1.7];
  // the pack of one body: J the figure (null: none seen), jet what it does, pos its feet
  function pack(who, J, jet, pos, vel, dt, fp) {
    const s = setOf(who), to = STR[jet] || 0; s.seen = TIME.value; s.k += (to - s.k) * Math.min(1, dt * (to > s.k ? 22 : 11)); if (s.k < 0.01 && !to) s.k = 0;
    const N = J && !fp && G.avatar.jetNozzles ? G.avatar.jetNozzles(J) : null; if (J && G.avatar.jetGlow) G.avatar.jetGlow(J, Math.min(1, s.k));
    s.f.forEach((f, i) => {
      f.visible = !!N && s.k > 0.02; if (!f.visible) return;
      N[i].updateWorldMatrix(true, false); N[i].getWorldPosition(f.position); N[i].getWorldQuaternion(f.quaternion);
      const j = 0.9 + 0.2 * Math.random(); for (const m of f.children) { m.scale.set(m.userData.w * (0.8 + 0.25 * s.k), m.userData.l * s.k * j, m.userData.w * (0.8 + 0.25 * s.k)); m.material.uniforms.uK.value = Math.min(1.05, 0.25 + 0.6 * s.k); }
    });
    if (s.k <= 0.05) return s;
    // what it throws down: hot gas that turns to grey smoke, and where the floor is near, dust driven out from under it
    s.sm -= dt * (jet === 2 ? 26 : jet === 4 ? 90 : 42); const cy = Math.cos(who.yaw || 0), sy = Math.sin(who.yaw || 0);
    while (s.sm < 0) {
      s.sm++; const side = Math.random() < 0.5 ? -1 : 1;
      if (N) { N[side < 0 ? 0 : 1].getWorldPosition(_p); _d.set(0, -1, 0).applyQuaternion(N[0].getWorldQuaternion(_q)); } else { _p.set(pos.x + cy * side * 0.13 + sy * 0.34, pos.y + 0.95, pos.z - sy * side * 0.13 + cy * 0.34); _d.set(sy * 0.25, -1, cy * 0.25).normalize(); }
      const v = rnd(5, 8) * (0.6 + 0.4 * s.k), x = _p.x + _d.x * 0.5, y = _p.y + _d.y * 0.5, z = _p.z + _d.z * 0.5;
      const g = rnd(0.42, 0.56); G.fx.norm.spawn(x, y, z, vel.x * 0.35 + _d.x * v + rnd(-0.5, 0.5), vel.y * 0.2 + _d.y * v, vel.z * 0.35 + _d.z * v + rnd(-0.5, 0.5), rnd(0.5, 1), 0.07, rnd(0.45, 0.8), g, g * 0.97, g * 0.93, 0.24, -0.25, 3.2);
      if (Math.random() < 0.3) G.fx.streak.spawn(x, y, z, vel.x * 0.3 + _d.x * v * 1.3 + rnd(-1, 1), _d.y * v * 1.3, vel.z * 0.3 + _d.z * v * 1.3 + rnd(-1, 1), rnd(0.18, 0.4), 0.011, 1.8, 0.75, 0.22, 4, 1, 0.03);
    }
    s.gT = (s.gT || 0) - dt; if (s.gT <= 0) { s.gT = 0.05; const f = G.world.floorBelow(pos.x, pos.y + 0.1, pos.z), h = pos.y - f; s.h = f > -50 ? h : 99; s.fy = f; }
    if (s.h < 4.5 && Math.random() < dt * 60 * (1 - s.h / 4.5) * s.k) { const a = Math.random() * 6.283, r = 0.25 + s.h * 0.12, v = rnd(2.5, 5) * (1 - s.h / 6); G.fx.norm.spawn(pos.x + Math.cos(a) * r, s.fy + 0.06, pos.z + Math.sin(a) * r, Math.cos(a) * v, rnd(0.1, 0.5), Math.sin(a) * v, rnd(0.5, 1), 0.12, rnd(0.6, 1), 0.5, 0.47, 0.42, 0.2, -0.05, 2.6); }
    if (jet === 3 && Math.random() < dt * 30) G.fx.streak.spawn(pos.x + rnd(-0.25, 0.25), pos.y + 0.05, pos.z + rnd(-0.25, 0.25), -vel.x * 0.3 + rnd(-1, 1), rnd(0.5, 2), -vel.z * 0.3 + rnd(-1, 1), 0.3, 0.01, 1.7, 0.7, 0.25, 9, 1, 0.03);
    return s;
  }
  let loop = null, rum = 0, ranAt = 0, watch = 0;
  // (paused, or a screen over the game: the roar goes with the game's own time)
  const hush = () => { watch = 0; if (!loop) return; if (performance.now() - ranAt > 250) { loop.stop(); loop = null; } else watch = setTimeout(hush, 120); };
  JF.mates = () => [];
  JF.tick = function (dt) {
    TIME.value += dt; ranAt = performance.now(); const P = me(), fp = !outside(), jet = P.dead ? 0 : P.jet | 0;
    if (jet || sets.has(P)) {
      const s = pack(P, G.avatar && G.avatar._J, jet, P.pos, P.vel, dt, fp);
      if (jet && !loop) { loop = G.sfx.loop('jet'); JF.snd('ignite'); if (!watch) watch = setTimeout(hush, 120); } if (loop) { if (s.k > 0.02) loop.set(0.35 + 0.75 * Math.min(1.3, s.k), 700 + 900 * s.k); else { loop.stop(); loop = null; } }
      // (carried on two burners: the view trembles, never so that it moves the aim)
      if (jet) { rum += dt * (jet === 2 ? 0.45 : 1); if (rum > 0.12) { rum = 0; P.shake = Math.max(P.shake || 0, jet === 4 ? 0.3 : jet === 2 ? 0.1 : 0.16); } }
    }
    for (const [w, J] of JF.mates()) { const j = w.dead ? 0 : w.jet | 0; if (!j && !sets.has(w)) continue; const s = pack(w, J, j, w.pos, w.vel || _zero, dt, false); if (s.k > 0.05 && G.sfx.loopFrom) G.sfx.loopFrom('jet' + w.id, 'jet', w.pos, 0.35 + 0.6 * Math.min(1.3, s.k)); }
    for (const [w, s] of sets) if (w !== P && TIME.value - s.seen > 1) drop(w);
  };
  const _zero = V();
  JF.quietAll = () => { if (loop) { loop.stop(); loop = null; } for (const s of sets.values()) { s.k = 0; for (const f of s.f) f.visible = false; } };
  { const cl = VX.clear; VX.clear = function () { JF.quietAll(); return cl.apply(VX, arguments); }; }

  // ================================================================ one-off effects, the same on every screen
  VX.shared = VX.shared || []; VX.shared.push('paraShot', 'paraHit', 'paraLift', 'paraNuke', 'paraBurst');
  const puff = (p, d, v, n, s0, s1, a, g0) => { for (let i = 0; i < n; i++) { const g = rnd(g0 || 0.45, (g0 || 0.45) + 0.14), k = rnd(0.35, 1); G.fx.norm.spawn(p.x, p.y, p.z, d.x * v * k + rnd(-0.7, 0.7), d.y * v * k + rnd(-0.4, 0.7), d.z * v * k + rnd(-0.7, 0.7), rnd(0.5, 1.2), s0, rnd(s1 * 0.6, s1), g, g * 0.97, g * 0.93, a, -0.25, 2.6); } };
  // a tube let off: the flash ahead, the back blast out behind
  VX.paraShot = function (at, dir, k) {
    const p = V(at.x, at.y, at.z), d = V(dir.x, dir.y, dir.z); k = k || 1; const back = d.clone().multiplyScalar(-1);
    G.fx.flash(p, 0xffb060, 26 * k, 0.09, 9); puff(p.clone().addScaledVector(back, 0.3), back, 7 * k, Math.round(9 * k), 0.08, 0.7 * k, 0.4);
    for (let i = 0; i < 5; i++) G.fx.flame.spawn(p.x, p.y, p.z, back.x * rnd(2, 7) + rnd(-0.6, 0.6), back.y * rnd(2, 7) + rnd(-0.6, 0.6), back.z * rnd(2, 7) + rnd(-0.6, 0.6), rnd(0.07, 0.15), 0.18 * k, 0.05, 1.7, 0.95, 0.45, 1, 0, 2);
    G.fx.sparks(p, back, 5, 0xffc070, 6); JF.snd(k > 1 ? 'rocket' : 'launch', p);
  };
  VX.paraHit = function (at, k) { const p = V(at.x, at.y, at.z); G.fx.explosion(p, 1.5 * (k || 1), 0xff9a40, { noSmoke: false, decal: false }); G.fx.sparks(p, null, 8, 0xffd080, 8); puff(p, V(0, 1, 0), 2, 5, 0.2, 0.9, 0.34, 0.24); JF.snd('hit', p); };
  VX.paraLift = function (at) {
    const p = V(at.x, at.y, at.z), f = G.world.floorBelow(p.x, p.y + 0.3, p.z), y = f > -50 && p.y - f < 3 ? f + 0.06 : null;
    if (y !== null) { for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + rnd(-0.1, 0.1), v = rnd(4, 9); G.fx.norm.spawn(p.x + Math.cos(a) * 0.4, y, p.z + Math.sin(a) * 0.4, Math.cos(a) * v, rnd(0.2, 1), Math.sin(a) * v, rnd(0.7, 1.4), 0.16, rnd(0.8, 1.5), 0.5, 0.47, 0.42, 0.34, -0.06, 2.4); } }
    puff(V(p.x, p.y + 0.8, p.z), V(0, -1, 0), 6, 10, 0.1, 0.9, 0.4); G.fx.flash(V(p.x, p.y + 0.7, p.z), 0xffa050, 44, 0.22, 12); JF.snd('lift', p);
  };
  VX.paraBurst = function (at, dir) { const p = V(at.x, at.y + 1, at.z), b = V(-dir.x, -dir.y, -dir.z); puff(p, b, 11, 18, 0.12, 1.1, 0.42); G.fx.flash(p, 0xffa858, 50, 0.16, 12); for (let i = 0; i < 9; i++) G.fx.flame.spawn(p.x, p.y, p.z, b.x * rnd(4, 11) + rnd(-1, 1), b.y * rnd(4, 11) + rnd(-1, 1), b.z * rnd(4, 11) + rnd(-1, 1), rnd(0.1, 0.24), 0.3, 0.06, 1.7, 0.9, 0.4, 1, 0, 2); JF.snd('burst', p); };
  // what one leaves on its way (combat.js trail): a line of smoke unbroken at its speed, the flame at its nozzle
  JF.trail = (p, dt) => {
    const w = p.look; if (typeof w !== 'string' || !w.startsWith('pa_')) return false; const q = p.vis ? p.mesh.position : p.pos, v = p.vel, big = w === 'pa_rocket'; if (w === 'pa_bomb') { if (Math.random() < 0.5) puff(q, V(0, 1, 0), 1, 1, 0.1, 0.4, 0.2); return true; }
    const n = Math.min(7, Math.max(1, Math.round(v.length() * dt / (big ? 0.34 : 0.22)))); for (let i = 0; i < n; i++) { const b = -dt * i / n - 0.006, g = rnd(0.44, 0.58); G.fx.norm.spawn(q.x + v.x * b, q.y + v.y * b, q.z + v.z * b, rnd(-0.2, 0.2), rnd(0, 0.35), rnd(-0.2, 0.2), rnd(0.6, 1.1), big ? 0.14 : 0.08, big ? rnd(0.6, 0.9) : rnd(0.32, 0.5), g, g * 0.97, g * 0.93, big ? 0.42 : 0.38, -0.12, 1.2); }
    G.fx.flame.spawn(q.x, q.y, q.z, v.x * 0.5, v.y * 0.5, v.z * 0.5, 0.05, big ? 0.36 : 0.22, 0.05, 1.6, 0.95, 0.45, 1, 0, 0); return true;
  };
  // the great bomb: a white moment, a ball of fire, the ring of its blast along the floor, earth thrown up, a dark column left standing
  VX.paraNuke = function (at, r) {
    const p = V(at.x, at.y + 0.3, at.z), P = me(); r = r || 10;
    G.fx.explosion(p, r * 0.8, 0xff9a40); G.fx.flash(V(p.x, p.y + 2, p.z), 0xfff0d0, 260, 0.35, r * 4); if (VX.shellBlast) VX.shellBlast(V(p.x, p.y - 0.3, p.z), r * 0.8, true); G.fx.shockRing(V(p.x, p.y - 0.2, p.z), 0xffd8a0, 1.2, r * 1.15);
    G.fx.debris(p, G.world.mats.rock, 22, 0.16, 15); G.fx.sparks(p, V(0, 1, 0), 46, 0xffb050, 17);
    for (let i = 0; i < 34; i++) { const a = rnd(0, 6.283), v = rnd(5, 13); G.fx.norm.spawn(p.x + Math.cos(a), p.y, p.z + Math.sin(a), Math.cos(a) * v, rnd(0.3, 2), Math.sin(a) * v, rnd(1, 2), 0.5, rnd(1.6, 2.8), 0.36, 0.33, 0.3, 0.4, -0.05, 2.2); }
    for (let i = 0; i < 20; i++) { const g = rnd(0.12, 0.24); G.fx.norm.spawn(p.x + rnd(-1.4, 1.4), p.y + rnd(0, 1.2), p.z + rnd(-1.4, 1.4), rnd(-0.6, 0.6), rnd(3, 11), rnd(-0.6, 0.6), rnd(1.8, 3.2), 1, rnd(2, 3.6), g, g * 0.95, g * 0.9, 0.5, -0.4, 1.1); }
    if (P) P.addShake(1.1 * c01(1.3 - P.pos.distanceTo(p) / (r * 4))); JF.snd('nuke', p);
  };
  JF.burst = (pos, dir) => { VX.paraBurst(pos, dir); const P = me(); P.addShake(0.32); };
  JF.glide = (pos) => { VX.paraLift(pos); };
  JF.salvo = () => { const P = me(); P.addShake(0.12); };
  JF.kick = (n) => { const P = me(); P.landDip = Math.min(P.landDip || 0, -0.05); P.fovKick = Math.max(P.fovKick || 0, 2.5); void n; };

  // ================================================================ what flies (gfx.js SHOT; the nose is drawn along +, laid to -z)
  { const K = G.GFX && G.GFX.gunKit && G.GFX.gunKit(), kit = G.GFX && G.GFX._kit;
    if (K && K.SHOT && kit) {
      const { lathe } = kit, Geo = G.GFX.Geo, HX = Math.PI / 2, fin = (n, w, h, l, r, z, o) => Array.from({ length: n }, (_, i) => { const g = new THREE.BoxGeometry(w, h, l); g.translate(0, r + h / 2, z); g.rotateZ(i * 2 * Math.PI / n + (o || 0)); return g; });
      // the missile: slim, a dark seeker's glass at its nose, a brass band, small wings amidships and tail fins
      K.SHOT.pa_missile = () => [{ g: Geo.merge([lathe([[0.0005, -0.22], [0.022, -0.22], [0.03, -0.245], [0.034, -0.235], [0.036, 0.17]], 16)].concat(fin(4, 0.004, 0.05, 0.09, 0.034, 0.17), fin(4, 0.0035, 0.03, 0.07, 0.034, -0.03, HX / 2))), m: 'iron' }, { g: Geo.merge([lathe([[0.036, 0.17], [0.0385, 0.172], [0.0385, 0.192], [0.036, 0.194]], 16), lathe([[0.0365, -0.12], [0.038, -0.118], [0.038, -0.1], [0.0365, -0.098]], 16), lathe([[0.036, 0.194], [0.033, 0.225], [0.024, 0.252], [0.012, 0.268], [0.0005, 0.273]], 16)]), m: 'brass' }];
      // the rocket of the run: thick, a long blunt head on a thinner motor
      K.SHOT.pa_rocket = () => [{ g: Geo.merge([lathe([[0.0005, -0.3], [0.03, -0.3], [0.042, -0.335], [0.046, -0.32], [0.046, 0.06], [0.064, 0.1]], 16)].concat(fin(6, 0.005, 0.055, 0.11, 0.044, 0.25))), m: 'iron' }, { g: Geo.merge([lathe([[0.064, 0.1], [0.067, 0.105], [0.067, 0.14], [0.064, 0.145], [0.064, 0.28], [0.05, 0.34], [0.026, 0.385], [0.0005, 0.4]], 16), lathe([[0.0465, -0.2], [0.049, -0.197], [0.049, -0.175], [0.0465, -0.172]], 16)]), m: 'brass' }];
      // the great bomb: an egg of iron with riveted belts, a boxed tail
      K.SHOT.pa_bomb = () => { const riv = []; for (const z of [-0.12, 0.1]) for (let i = 0; i < 14; i++) { const g = new THREE.SphereGeometry(0.009, 6, 4); g.translate(0, 0.178, z); g.rotateZ(i / 14 * Math.PI * 2); riv.push(g); } const box = [0, 1, 2, 3].map((i) => { const g = new THREE.BoxGeometry(0.24, 0.006, 0.13); g.translate(0, 0.118, 0.47); g.rotateZ(i * HX); return g; });
        return [{ g: Geo.merge([lathe([[0.0005, -0.52], [0.035, -0.5], [0.06, -0.38], [0.12, -0.24], [0.165, -0.08], [0.172, 0.08], [0.15, 0.24], [0.1, 0.36], [0.05, 0.41]], 22)].concat(fin(4, 0.006, 0.085, 0.24, 0.05, 0.42), box)), m: 'iron' }, { g: Geo.merge([lathe([[0.171, 0.085], [0.177, 0.087], [0.177, 0.113], [0.169, 0.116]], 22), lathe([[0.158, -0.135], [0.177, -0.133], [0.177, -0.107], [0.163, -0.104]], 22), lathe([[0.05, 0.41], [0.04, 0.44], [0.018, 0.452], [0.0005, 0.455]], 14)].concat(riv)), m: 'brass' }]; };
    } }

  // ================================================================ the arms
  // 誘導ミサイル: the finder of the missiles, a box of olive tin with a hooded glass and a trigger lever, held up at the left of the sights
  let finder = null;
  let fm = null; const FM = () => { if (fm) return fm; const M = (o) => Object.assign(new THREE.MeshStandardMaterial(o), { envMapIntensity: 1.3 }); return (fm = { tin: M({ color: 0x4b5138, roughness: 0.62, metalness: 0.35, roughnessMap: grain(), bumpMap: grain(), bumpScale: 0.6 }), steel: M({ color: 0x74787a, roughness: 0.36, metalness: 0.9 }), dark: M({ color: 0x16181a, roughness: 0.5, metalness: 0.5 }), brass: M({ color: 0xa07a3c, roughness: 0.38, metalness: 0.85 }), glass: new THREE.MeshBasicMaterial({ map: scope(), toneMapped: false }), lamp: new THREE.MeshBasicMaterial({ color: 0x3a0a06, toneMapped: false }) }); };
  let gT = null; const grain = () => { if (gT) return gT; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#b0b0b0'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 900; i++) { const v = rnd(110, 235) | 0; g.fillStyle = `rgba(${v},${v},${v},${rnd(0.1, 0.4)})`; g.fillRect(rnd(0, 128), rnd(0, 128), rnd(1, 9), rnd(0.6, 1.6)); } gT = new THREE.CanvasTexture(c); gT.wrapS = gT.wrapT = THREE.RepeatWrapping; return gT; };
  let sC = null, sT = null; const scope = () => { sC = document.createElement('canvas'); sC.width = sC.height = 128; sT = new THREE.CanvasTexture(sC); sT.colorSpace = THREE.SRGBColorSpace; glass(0, 6, 0); return sT; };
  // (its glass: a ring, a cross, and a square for each missile taken up)
  let gKey = ''; function glass(n, max, k) { const key = n + ':' + max + ':' + Math.round(k * 12); if (key === gKey || !sC) return; gKey = key; const g = sC.getContext('2d'); g.fillStyle = '#07140f'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#3fae7c'; g.lineWidth = 3; g.beginPath(); g.arc(64, 54, 34, 0, 7); g.stroke(); g.beginPath(); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(64 + x * 12, 54 + y * 12); g.lineTo(64 + x * 42, 54 + y * 42); } g.stroke(); g.strokeStyle = '#ffb04a'; g.lineWidth = 5; g.beginPath(); g.arc(64, 54, 34, -1.57, -1.57 + 6.283 * k); g.stroke(); const w = 108 / max; for (let i = 0; i < max; i++) { g.fillStyle = i < n ? '#ff8a3a' : '#1d3a2c'; g.fillRect(11 + i * w, 104, w - 4, 14); } sT.needsUpdate = true; }
  function finderProp() {
    if (finder) return finder; const M = FM(), g = (finder = new THREE.Group()), rb = (w, h, d, r) => (G.GFX && G.GFX.makeRbox ? G.GFX.makeRbox(w, h, d, r, 2) : new THREE.BoxGeometry(w, h, d)), add = (ge, m, x, y, z, rx, ry, rz) => { const q = new THREE.Mesh(ge, m); q.position.set(x, y, z); q.rotation.set(rx || 0, ry || 0, rz || 0); g.add(q); return q; }, cyl = (r, h, n) => new THREE.CylinderGeometry(r, r, h, n || 16);
    add(rb(0.09, 0.07, 0.075, 0.006), M.tin, 0, 0.072, 0); add(rb(0.094, 0.008, 0.079, 0.002), M.steel, 0, 0.041, 0); add(rb(0.028, 0.075, 0.034, 0.008), M.dark, 0, 0, 0.004);
    add(new THREE.PlaneGeometry(0.062, 0.05), M.glass, 0, 0.074, 0.0384); for (const [w, h, x, y] of [[0.074, 0.006, 0, 0.1025], [0.074, 0.006, 0, 0.0455], [0.006, 0.062, -0.034, 0.074], [0.006, 0.062, 0.034, 0.074]]) add(rb(w, h, 0.018, 0.0015), M.dark, x, y, 0.045);
    add(cyl(0.019, 0.03), M.steel, -0.018, 0.078, -0.05, Math.PI / 2); add(cyl(0.0145, 0.002), new THREE.MeshStandardMaterial({ color: 0x102430, roughness: 0.05, metalness: 0.4, emissive: 0x04121a }), -0.018, 0.078, -0.0655, Math.PI / 2); add(cyl(0.011, 0.022), M.brass, 0.022, 0.086, -0.046, Math.PI / 2);
    add(cyl(0.0022, 0.13, 6), M.steel, 0.036, 0.17, -0.018); add(new THREE.SphereGeometry(0.0042, 8, 6), M.brass, 0.036, 0.236, -0.018); g.userData.lamp = add(new THREE.SphereGeometry(0.0055, 10, 8), M.lamp, -0.032, 0.111, 0.024); g.userData.lever = add(rb(0.008, 0.05, 0.01, 0.002), M.steel, 0, 0.004, -0.02, 0.18);
    for (const [x, z] of [[-0.04, 0.034], [0.04, 0.034], [-0.04, -0.034], [0.04, -0.034]]) add(cyl(0.0032, 0.003, 8), M.steel, x, 0.108, z);
    g.traverse((o) => { o.frustumCulled = false; }); g.visible = false; return g;
  }
  // (its grip in the closed fist; itself always square to the eye, whatever way the wrist turns)
  const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _g = V(), ONE = V(1, 1, 1), TILT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0.16, 0.04));
  const seat = (c, rig) => { const g = c.prop, h = g && g.parent; if (!h || !rig || !rig.L || !rig.L.g) return; g.visible = true; g.matrixAutoUpdate = false; const root = rig.L.g.parent; root.updateWorldMatrix(true, false); h.updateWorldMatrix(true, false); _inv.copy(root.matrixWorld).invert(); _g.set(0.004, -0.05, -0.074).applyMatrix4(h.matrixWorld).applyMatrix4(_inv); g.matrix.copy(h.matrixWorld).invert().multiply(root.matrixWorld).multiply(_m.compose(_g, TILT, ONE)); g.matrixWorldNeedsUpdate = true; };
  const lockTick = (c, t, rig) => { seat(c, rig); const S = G.SkillCast && G.SkillCast.now(), n = S && S.picks ? S.picks.length : 0, mx = (S && S.max) || 6, q = S && S.look && G.Para ? c01(S.lookT / (G.Para.MS.pick * G.SkillCast.quick())) : 0; glass(n, mx, n >= mx ? 1 : q); if (finder) finder.userData.lamp.material.color.setHex(n ? (Math.sin(performance.now() / 45) > 0 ? 0xff5a28 : 0x6a1a0a) : 0x3a0a06); };
  const FF2 = { f: [[0.9, 1.05, 0.5, 0], [1.1, 1.15, 0.6, 0], [1.15, 1.2, 0.62, 0.02], [1.2, 1.2, 0.65, 0.05]], t: [0.42, 0.35, 0.35, 0.35] };
  const LA = { p: [0.15, -0.2, -0.46], q: [0.35, 0.18, -1.45], f: FF2, el: [0.36, -0.42, -0.02] };
  CH.move('pa_lock', { take: 0.2, t2: 0.7, t3: 1.4, prop: finderProp, a: LA, start: { p: [0.24, -0.46, -0.24], q: [-0.4, 0.15, -1.4], f: FF2, el: [0.4, -0.58, 0.08] }, from: { p: [0.2, -0.3, -0.36], q: [0.05, 0.15, -1.45], f: FF2, el: [0.38, -0.5, 0.03] }, tick: lockTick, sway: 0.0025, shake: [0.0006, 0.0006, 0.0006], body: { a: { f: 0.02, d: 0.008, p: -0.006 } } });
  CA.move('pa_launch', () => ({ dur: 1.12, hit: 0.1, both: false, prop: finderProp, tick: (c, t, rig) => { seat(c, rig); if (c.prop) { c.prop.visible = t < 0.98; c.prop.userData.lever.rotation.x = 0.18 - 0.42 * sm(0.04, 0.1, t) * (1 - sm(0.5, 0.62, t)); c.prop.userData.lamp.material.color.setHex(t > 0.1 && t < 0.7 ? 0xff5a28 : 0x3a0a06); } }, main: [
    { t: 0, p: [0.21, -0.36, -0.32], q: [-0.1, 0.15, -1.42], f: FF2, el: [0.4, -0.52, 0.05] }, { t: 0.09, p: LA.p, q: LA.q, e: 'o', on: true, el: LA.el }, { t: 0.15, p: [0.156, -0.187, -0.435], q: [0.46, 0.18, -1.43], e: 'o', s: 0.003, el: LA.el },
    { t: 0.32, p: [0.152, -0.201, -0.452], q: [0.4, 0.17, -1.45], e: 's', s: 0.0032, el: LA.el }, { t: 0.62, p: [0.15, -0.205, -0.46], q: [0.34, 0.18, -1.45], e: 's', s: 0.0012, el: LA.el }, { t: 0.9, p: [0.25, -0.46, -0.24], q: [-0.4, 0.15, -1.4], e: 'i', el: [0.4, -0.58, 0.08] }, { t: 0.97, p: [0.22, -0.46, -0.28], q: [0, 0.2, -1.8], f: 'relax', e: 'l' }, { t: 1.12, p: 'grip', f: 'grip', e: 's' }],
    body: [{ t: 0 }, { t: 0.09, f: 0.012 }, { t: 0.16, f: -0.03, p: 0.012, d: 0.014 }, { t: 0.4, f: -0.018, p: 0.008, d: 0.016, s: 0.001 }, { t: 0.7, f: 0 }, { t: 1.12 }], jolt: [[0.12, 0.05], [0.3, 0.05], [0.46, 0.04]], snd: [[0, 'cl', 0.9], [0.09, 'cl', 1.3], [0.68, 'cl', 0.8]] }));
  // 爆撃: the left hand goes up to the strap at the shoulder, takes the red pull of the pack and rips it down across the breast
  let pull = null; const pullProp = () => { if (pull) return pull; const M = FM(), g = (pull = new THREE.Group()), r = new THREE.Mesh(new THREE.CylinderGeometry(0.0112, 0.0112, 0.012, 14), M.steel), h = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.128, 14), new THREE.MeshStandardMaterial({ color: 0x9a2a1c, roughness: 0.55, roughnessMap: grain() })); h.rotation.z = Math.PI / 2; const c = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.24, 6), M.steel); c.rotation.x = Math.PI / 2; c.position.z = -0.12; r.rotation.z = Math.PI / 2; r.position.x = 0.058; const r2 = r.clone(); r2.position.x = -0.058; g.add(r, r2, h, c); g.traverse((o) => { o.frustumCulled = false; }); g.visible = false; return g; };
  CA.move('pa_pull', () => ({ dur: 1.0, hit: 0.24, both: false, prop: pullProp, tick: (c, t) => { if (c.prop) { c.prop.visible = t > 0.12 && t < 0.66; c.prop.position.set(0.004, -0.05, -0.074); } }, main: [
    { t: 0, p: 'grip', q: [0.35, 0.35, -2.3], f: 'grip' }, { t: 0.09, p: [0.2, -0.16, -0.36], q: [0.7, 0.3, -1.2], f: 'clawOpen', e: 'o', el: [0.42, -0.36, -0.02] }, { t: 0.17, p: [0.175, -0.095, -0.36], q: [0.95, 0.35, -1.1], f: 'fist', e: 's', on: true, el: [0.42, -0.3, 0] },
    { t: 0.27, p: [0.045, -0.2, -0.45], q: [0.25, 0.45, -1.2], e: 'i', el: [0.38, -0.42, 0] }, { t: 0.36, p: [0.03, -0.22, -0.46], q: [0.18, 0.45, -1.2], e: 'b', s: 0.0022, el: [0.38, -0.44, 0] }, { t: 0.58, p: [0.06, -0.26, -0.44], q: [0.2, 0.35, -1.35], e: 's', s: 0.001 }, { t: 0.72, p: [0.15, -0.38, -0.42], q: [0.3, 0.2, -1.7], f: 'relax', e: 's' }, { t: 1.0, p: 'grip', f: 'grip', e: 's' }],
    body: [{ t: 0 }, { t: 0.14, d: 0.012, p: -0.01 }, { t: 0.27, d: 0.04, f: 0.012, r: 0.01 }, { t: 0.42, d: -0.035, p: 0.02, f: -0.01 }, { t: 0.7, d: -0.01 }, { t: 1.0 }], jolt: [[0.26, 0.16]], snd: [[0, 'cl', 1], [0.16, 'cl', 1.2], [0.2, 'sw', 0.28, 0.12]] }));
  // 急加速: the free hand flung back off the gun by the push, and brought to it again
  CA.move('pa_burst', () => ({ dur: 0.52, hit: 0.02, both: false, main: [{ t: 0, p: 'grip', q: [0.35, 0.35, -2.3], f: 'grip' }, { t: 0.08, p: [0.25, -0.25, -0.33], q: [0.45, -0.1, -1.6], f: 'splay', e: 'o', el: [0.46, -0.42, 0.06] }, { t: 0.26, p: [0.27, -0.27, -0.31], q: [0.4, -0.15, -1.6], e: 's', s: 0.004, el: [0.46, -0.44, 0.06] }, { t: 0.52, p: 'grip', f: 'grip', e: 's' }], body: [{ t: 0 }, { t: 0.07, f: -0.05, d: 0.02 }, { t: 0.28, f: -0.03, d: 0.012 }, { t: 0.52 }], snd: [[0, 'cl', 1.1]] }));
  CA.table({ sk_missile_ch: { m: 'pa_lock' }, sk_missile: { m: 'pa_launch' }, ult_bombrun: { m: 'pa_pull' }, pa_burst: { m: 'pa_burst' } });
  { const b0 = JF.burst; JF.burst = function (pos, dir) { b0(pos, dir); if (!me().meleeMode && !CA.busy() && !(G.weapons.adsT > 0.3)) CA.play('pa_burst'); }; }

  // ================================================================ the figure
  // (its own turns, eased from one to the next on their own, laid over whatever the figure's walk gave its limbs this frame)
  let _S = null, _k = 0, _K = 0; const rot = (n, o, x, y, z) => { const a = _S[n] || (_S[n] = [x, y, z]); a[0] += (x - a[0]) * _k; a[1] += (y - a[1]) * _k; a[2] += (z - a[2]) * _k; o.rotation.x += (a[0] - o.rotation.x) * _K; o.rotation.y += (a[1] - o.rotation.y) * _K; o.rotation.z += (a[2] - o.rotation.z) * _K; };
  // your own arms: up in the air the figure's reach for a hook, avatar.js. Here the gun itself is in both hands, up, its barrel where you look, as a mate's
  // is (coop/body.js); a hand weapon low and ready. A hook thrown keeps the arms that threw it
  const hooked = (w) => { const g = w.grapple && w.grapple.state; return g === 'attached' || g === 'firing' || g === 'reelEnemy'; };
  function arms(J, w) { if (!w.meleeMode || hooked(w)) return; rot('rs', J.arms[1].sh, -0.7 - (J.body.rotation.x + J.chest.rotation.x) * 0.5, 0, 0); rot('re', J.arms[1].el, -1.1, 0, 0); rot('ls', J.arms[0].sh, -0.4, 0, 0.1); rot('le', J.arms[0].el, -0.6, 0, 0); }
  const mine = {}; { const AV = G.avatar, u0 = AV.update; AV.update = function () { if (AV.gunOff) AV.gunOff(mine); return u0.apply(this, arguments); }; }
  function own(J, w, dt) {
    const AV = G.avatar, g = w.weapon, up = w.cls === 'para' && !w.dead && !!g && !w.meleeMode && !hooked(w) && (w.jet > 0 || !w.grounded && !(w.coyote > 0)) && !(w.pileLandT > 0);
    if (!AV.gunOn || !up && !mine.hold) return;
    const C = G.Carbine, rp = { w: g ? g.def.id : '', gx: g && AV.attCode ? AV.attCode(g.atts) : '', rl: g && g.reloading ? 1 : 0, ads: G.weapons.adsT || 0, shT: w.lastShotT, em: g && C && g.def.arch === 'carbine' ? 2 - C.seen(g) : 0 };
    if (AV.gunOn(mine, J, rp, dt, up, w.pitch || 0)) J.gun.visible = false;
  }
  JF.pose = function (J, w, dt) { lean(J, w, dt); if (J && J.legs && w === me()) own(J, w, dt); };
  function lean(J, w, dt) {
    if (!J || !J.legs || !w) return; const jet = w.dead ? 0 : w.jet | 0; w._jtK = c01((w._jtK || 0) + (jet ? dt / 0.16 : -dt / 0.2)); if (w._jtK <= 0) { J._jp = null; return; } if (jet) w._jtM = jet; _S = J._jp || (J._jp = {});
    _k = Math.min(1, dt * 12); _K = w._jtK; const t = performance.now() / 1000, v = w.vel || _zero, c = Math.cos(w.yaw || 0), s = Math.sin(w.yaw || 0), fw = U.clamp((-v.x * s - v.z * c) / 11, -1, 1), rt = U.clamp((v.x * c - v.z * s) / 11, -1, 1), m = w._jtM, sway = Math.sin(t * 2.3) * 0.05;
    const L = J.legs[0], R = J.legs[1];
    if (w === me()) arms(J, w);
    if (m === 3) { rot('b', J.body, 0.62, 0, -rt * 0.25); rot('c', J.chest, -0.2, 0, 0); rot('h', J.head, -0.34, 0, 0); rot('lh', L.hip, 0.18 + sway, 0, 0); rot('lk', L.kn, 0.42, 0, 0); rot('rh', R.hip, -0.24 - sway, 0, 0); rot('rk', R.kn, 0.86, 0, 0); return; }
    if (m === 4) { rot('b', J.body, 0.95 * fw, 0, -rt * 0.8); rot('h', J.head, -0.5 * fw, 0, 0); rot('lh', L.hip, 0.22, 0, 0.05); rot('lk', L.kn, 0.2, 0, 0); rot('rh', R.hip, 0.08, 0, -0.05); rot('rk', R.kn, 0.5, 0, 0); return; }
    rot('b', J.body, 0.1 + 0.34 * fw, 0, -rt * 0.24); rot('c', J.chest, 0.04, 0, 0); rot('lh', L.hip, 0.12 + 0.2 * fw + sway, 0, 0.06); rot('lk', L.kn, m === 1 ? 0.3 : 0.55, 0, 0); rot('rh', R.hip, -0.22 + 0.2 * fw - sway, 0, -0.06); rot('rk', R.kn, m === 1 ? 0.55 : 0.95, 0, 0);
  }

  // ---------------- made behind the loading screen, and kept
  let warmG = null; const ws0 = VX.warmShow;
  VX.warmShow = function () {
    const back = ws0 ? ws0.apply(VX, arguments) : null;
    try { if (!warmG && G.scene) { warmG = new THREE.Group(); const f = flame(); f.visible = true; warmG.add(f, finderProp().clone(), pullProp().clone()); if (G.combat.shotModel) for (const n of ['pa_missile', 'pa_rocket', 'pa_bomb']) warmG.add(G.combat.shotModel(n)); warmG.traverse((o) => { o.visible = true; o.frustumCulled = false; }); } if (warmG && G.scene) { warmG.position.set(0, -500, 0); G.scene.add(warmG); } } catch (e) { /* made at their first use */ }
    return () => { if (back) back(); if (warmG && warmG.parent) warmG.parent.remove(warmG); };
  };

  // ================================================================ the drawings ('pa:*', 'item:sk_missile', 'item:ult_bombrun')
  if (IC && IC.def) {
    const f1 = (v) => Math.round(v * 10) / 10, O = (x, y, r) => `M${f1(x - r)} ${f1(y)}a${f1(r)} ${f1(r)} 0 1 1 ${f1(2 * r)} 0a${f1(r)} ${f1(r)} 0 1 1 ${f1(-2 * r)} 0Z`, PG = (...a) => 'M' + a.map((v, i) => (i % 2 ? f1(v) + (i < a.length - 1 ? 'L' : 'Z') : f1(v) + ' ')).join(''), R = (x, y, w, h) => PG(x, y, x + w, y, x + w, y + h, x, y + h), L = (d, c, o) => Object.assign({ d, c }, o);
    const ST = '#8f989f', LT = '#d4dadf', DK = '#3a4046', BR = '#c4923e', OR = '#ff8a2c', YE = '#ffe08a', RD = '#c23a2a', GN = '#6f7a4a', TE = '#3fcfe0';
    // shapes in a space of their own (0,0 the middle, up is -y), turned by a (deg) and put at x, y, k times as large
    const at = (x, y, a, k) => { const c = Math.cos(a * Math.PI / 180) * k, s = Math.sin(a * Math.PI / 180) * k; return (...p) => { const o = []; for (let i = 0; i < p.length; i += 2) o.push(x + p[i] * c - p[i + 1] * s, y + p[i] * s + p[i + 1] * c); return PG(...o); }; };
    const mis = (x, y, a, k, head) => { const T = at(x, y, a, k); return [L(T(-22, 104, 22, 104, 38, 150, 14, 176, 0, 220, -14, 176, -38, 150), OR), L(T(-10, 108, 10, 108, 14, 140, 0, 172, -14, 140), YE), L(T(-26, 40, -70, 92, -70, 122, -26, 100) + T(26, 40, 70, 92, 70, 122, 26, 100) + T(-26, -34, -52, 0, -52, 18, -26, 8) + T(26, -34, 52, 0, 52, 18, 26, 8), DK), L(T(-27, -84, 27, -84, 27, 106, -27, 106), ST), L(T(-19, -80, -7, -80, -7, 102, -19, 102), LT), L(T(-27, -84, 27, -84, 23, -122, 12, -150, 0, -160, -12, -150, -23, -122), head || RD), L(T(-29, -94, 29, -94, 29, -76, -29, -76) + T(-29, 72, 29, 72, 29, 86, -29, 86), BR)]; };
    const flameP = (x, y, k) => [L(at(x, y, 0, k)(0, -150, 34, -84, 58, -106, 92, -10, 84, 60, 44, 108, -44, 108, -86, 62, -94, -4, -62, -92, -30, -56), OR), L(at(x, y, 0, k)(4, -66, 32, -10, 48, 34, 28, 86, -28, 86, -50, 38, -34, -14, -16, 4), YE)];
    const boom = (x, y, k, c, c2) => { const p = (n, a, b, o) => { const q = []; for (let i = 0; i < n * 2; i++) { const t = i / n * Math.PI + o, r = (i % 2 ? b : a) * k; q.push(x + Math.cos(t) * r, y + Math.sin(t) * r); } return PG(...q); }; return [L(p(10, 150, 88, 0.1), c || OR), L(p(9, 88, 52, 0.3), c2 || YE)]; };
    const tank = (x, y, k, fill, col) => { const T = at(x, y, 0, k), h = 220 * fill; return [L(T(-34, -166, 34, -166, 34, -128, -34, -128), BR), L(T(-84, -132, 84, -132, 100, -112, 100, 128, 84, 148, -84, 148, -100, 128, -100, -112), ST), L(T(-78, -108, 78, -108, 78, 124, -78, 124), '#20262a'), L(T(-78, 124 - h, 78, 124 - h, 78, 124, -78, 124), col || TE), L(T(-64, 112 - h * 0.9, -44, 112 - h * 0.9, -44, 112, -64, 112), '#c8f2f8', { o: 0.7 }), L(T(-100, -70, 100, -70, 100, -56, -100, -56) + T(-100, 60, 100, 60, 100, 74, -100, 74), DK)]; };
    const bolt = (x, y, k, c) => L(at(x, y, 0, k)(24, -120, -66, 18, -10, 18, -30, 122, 70, -30, 12, -30), c || '#ffe04a'), arrow = (x, y, a, k, c) => L(at(x, y, a, k)(0, -100, 74, -14, 30, -14, 30, 96, -30, 96, -30, -14, -74, -14), c || '#72d46a');
    const ring = (x, y, r, w, c) => L(O(x, y, r) + O(x, y, r - w), c, { ev: 1 }), cross = (x, y, r, c) => L(R(x - 7, y - r - 26, 14, 56) + R(x - 7, y + r - 30, 14, 56) + R(x - r - 26, y - 7, 56, 14) + R(x + r - 30, y - 7, 56, 14), c);
    const plate = (x, y, k, c) => [L(at(x, y, 0, k)(-120, -140, 0, -170, 120, -140, 112, 30, 70, 112, 0, 168, -70, 112, -112, 30), c || '#7f8a93'), L(at(x, y, 0, k)(-96, -118, 0, -142, 0, 136, -56, 92, -90, 22), LT, { o: 0.45 })];
    // the pack: two tanks, straps, burning
    const pack = (x, y, k, fl) => { const T = at(x, y, 0, k), one = (s) => [L(T(s * 74 - 30, 108, s * 74 + 30, 108, s * 74 + 44, 150, s * 74, 150 + 96 * fl, s * 74 - 44, 150), OR), L(T(s * 74 - 14, 110, s * 74 + 14, 110, s * 74 + 18, 146, s * 74, 146 + 48 * fl, s * 74 - 18, 146), YE), L(T(s * 74 - 24, 84, s * 74 + 24, 84, s * 74 + 36, 118, s * 74 - 36, 118), DK), L(T(s * 74 - 52, -96, s * 74 - 30, -140, s * 74, -152, s * 74 + 30, -140, s * 74 + 52, -96, s * 74 + 52, 90, s * 74 - 52, 90), ST), L(T(s * 74 - 38, -92, s * 74 - 20, -92, s * 74 - 20, 78, s * 74 - 38, 78), LT), L(T(s * 74 - 54, -60, s * 74 + 54, -60, s * 74 + 54, -38, s * 74 - 54, -38) + T(s * 74 - 54, 40, s * 74 + 54, 40, s * 74 + 54, 60, s * 74 - 54, 60), BR)]; return [...one(-1), ...one(1), L(T(-24, -76, 24, -76, 24, 58, -24, 58), '#6a4a30')]; };
    const D = (k, l, fb) => IC.def('pa:' + k, l, fb);
    D('fuel', pack(256, 200, 1.18, 1), '🚀'); D('1a', [...tank(256, 262, 1.36, 0.92)], '📦'); D('1b', [...pack(196, 210, 0.98, 1.5), arrow(420, 190, 0, 1.25, YE)], '🚀');
    D('2a', [L(R(28, 150, 150, 20) + R(10, 246, 130, 20) + R(28, 342, 150, 20), LT, { o: 0.75 }), ...mis(300, 256, 90, 0.01), ...pack(330, 212, 0.86, 0.9)].filter((x) => x.d.length), '💨');
    D('2b', [L(R(30, 420, 452, 18), LT), L(PG(60, 402, 190, 340, 220, 402) + PG(20, 402, 110, 366, 140, 402), '#b8a890'), L(O(388, 116, 38), LT), L(PG(352, 140, 404, 176, 316, 270, 246, 232), TE), L(PG(260, 226, 316, 266, 236, 330, 118, 366, 106, 336, 210, 296), '#23869a'), L(PG(278, 246, 330, 268, 344, 354, 410, 384, 398, 408, 304, 376), '#23869a'), L(PG(250, 140, 322, 128, 338, 156, 262, 222, 236, 196), ST), L(PG(238, 196, 256, 218, 150, 268, 176, 226), OR)], '🏃');
    D('jp_light', [L('M96 432Q120 200 392 64Q420 210 300 316Q220 384 132 396L104 448Z', LT), L(PG(110, 436, 340, 130, 350, 138, 122, 442), '#8a949c'), L(PG(196, 330, 300, 312, 284, 330, 184, 346) + PG(246, 262, 356, 226, 344, 244, 236, 278), '#8a949c')], '🪶');
    D('jp_pump', [...tank(196, 268, 1.12, 0.6), arrow(412, 300, 0, 1.1)], '🔋'); D('jp_tank', [...tank(178, 268, 1.05, 0.9), ...tank(382, 316, 0.72, 0.9, '#ffb04a')], '📦'); D('jp_shot', [ring(256, 256, 190, 26, LT), cross(256, 256, 190, LT), ...pack(256, 226, 0.7, 0.8)], '🎯');
    D('jp_emerg', [...plate(256, 256, 1.35, '#8a3428'), ...pack(256, 218, 0.78, 1)], '🚨');
    D('m_x_far', [...mis(150, 354, 45, 0.92), L(PG(276, 210, 330, 156, 430, 220, 340, 310), DK), ring(396, 140, 84, 22, LT), L(O(396, 140, 58), '#2f6f8a'), L(O(376, 120, 16), '#d8f0ff')], '🔭'); D('m_x_burn', [...flameP(256, 330, 1.4), ...mis(256, 170, 180, 0.9)], '🔥');
    D('m_x_volt', [...mis(216, 262, 30, 1.3), bolt(406, 330, 1.1)], '⚡'); D('m_x_ap', [...plate(330, 256, 1.2), ...mis(176, 330, 52, 1.2, DK), L(PG(300, 180, 340, 214, 392, 196, 356, 238, 380, 288, 330, 262, 290, 290, 304, 238), YE)], '🔩');
    D('m_x_many', [...mis(120, 300, 0, 1), ...mis(392, 300, 0, 1), ...mis(256, 220, 0, 1.2)], '🎆'); D('m_x_air', [L('M20 236Q120 110 236 212L244 260Q150 200 60 300Q90 252 20 236ZM492 236Q392 110 276 212L268 260Q362 200 452 300Q422 252 492 236Z', LT), ...mis(256, 250, 0, 1.25)], '🪽');
    D('m_x_fuel', [...tank(330, 278, 1.05, 0.75), ...mis(140, 190, 40, 0.95)], '🔋'); D('m_x_late', [...mis(150, 268, 0, 1.2), ring(366, 268, 118, 24, BR), L(O(366, 268, 94), '#f0e8d0'), L(PG(358, 190, 374, 190, 374, 262, 424, 296, 414, 310, 358, 276), DK)], '⏳');
    D('m_x_cluster', [...boom(256, 250, 1), ...boom(96, 120, 0.52), ...boom(420, 128, 0.52), ...boom(112, 404, 0.5), ...boom(408, 400, 0.5)], '💥'); D('m_x_reset', [...mis(256, 262, 0, 0.86), L('M256 40A216 216 0 0 1 466 206L508 200L446 288L386 218L426 212A176 176 0 0 0 256 80ZM256 472A216 216 0 0 1 46 306L4 312L66 224L126 294L86 300A176 176 0 0 0 256 432Z', '#72d46a')], '🔁');
    D('m_x_high', [L(R(214, 236, 84, 240), '#7a7068'), L(R(224, 246, 18, 220), '#a89c90'), L('M84 470Q70 120 256 92Q400 84 420 250L396 252Q376 112 256 118Q100 140 110 470Z', LT, { o: 0.7 }), ...mis(412, 330, 176, 0.72)], '🌠'); D('m_x_all', [ring(256, 256, 176, 26, RD), L(O(256, 256, 40), RD), ...mis(110, 402, 45, 0.76), ...mis(402, 402, -45, 0.76), ...mis(256, 118, 180, 0.76)], '🎯');
    D('b_x_burn', [...flameP(330, 330, 1.2), ...flameP(150, 366, 0.9), ...mis(230, 160, 200, 0.95, GN)], '🔥'); D('b_x_fill', [...tank(256, 300, 1.1, 1), arrow(256, 104, 0, 0.9)], '🔋'); D('b_x_more', [...[92, 200, 312, 420].flatMap((x, i) => mis(x, i % 2 ? 236 : 276, 0, 1.02, GN))], '📦'); D('b_x_wide', [ring(256, 256, 244, 18, LT), ...boom(256, 256, 1.45)], '💥');
    D('b_x_plate', [...plate(256, 256, 1.45), L(PG(256, 120, 330, 214, 290, 214, 290, 350, 222, 350, 222, 214, 182, 214), TE)], '🧱'); D('b_x_supply', [L(PG(110, 196, 402, 196, 402, 440, 110, 440), GN), L(R(132, 218, 110, 110), '#20262a'), ...[0, 1, 2].map((i) => L(R(142, 234 + i * 32, 90, 12), '#a8b070')), L(O(320, 270, 44), BR), L(O(320, 270, 26), DK), L(R(142, 364, 226, 18), DK), L(R(352, 40, 14, 158), LT), L(O(359, 40, 18), RD), L('M270 60Q300 20 340 20L340 40Q306 44 288 74ZM448 60Q418 20 378 20L378 40Q412 44 430 74Z', '#ffe08a')], '📻');
    D('b_x_long', [...pack(170, 220, 0.86, 1.1), ring(372, 300, 104, 22, BR), L(O(372, 300, 84), '#f0e8d0'), L(PG(364, 234, 380, 234, 380, 292, 424, 292, 424, 308, 364, 308), DK)], '⏳'); D('b_x_ap', [...mis(256, 176, 180, 1.05, DK), L(PG(96, 344, 256, 306, 416, 344, 416, 396, 256, 444, 96, 396), '#7f8a93'), L(PG(214, 342, 256, 322, 300, 342, 282, 390, 256, 412, 232, 388), YE)], '🔩');
    D('b_x_carpet', [...mis(256, 236, 0, 1.3, GN), ...mis(96, 316, -16, 0.72), ...mis(416, 316, 16, 0.72)], '🎇'); D('b_x_nuke', [L(PG(190, 60, 322, 60, 296, 150, 216, 150), DK), L(R(180, 44, 152, 26), BR), L('M256 480Q146 400 146 268Q150 172 216 138H296Q362 172 366 268Q366 400 256 480Z', '#59626a'), L('M228 420Q176 350 178 266Q184 200 218 168L234 172Q206 220 206 280Q208 352 236 420Z', LT, { o: 0.7 }), L('M150 224H362L366 256H146ZM150 330H362L352 360H160Z', BR), L(O(256, 294, 26), RD)], '💣');
    IC.def('item:sk_missile', [ring(362, 150, 112, 20, RD), L(O(362, 150, 22), RD), cross(362, 150, 112, RD), ...mis(196, 316, 45, 1.42)], '🚀'); IC.def('item:ult_bombrun', [...pack(256, 122, 0.74, 0.8), ...mis(110, 330, 200, 0.86, GN), ...mis(402, 330, 160, 0.86, GN), ...boom(256, 432, 0.62)], '🧨');
    const B = G.SKILL_BY_ID || {}; for (const id of ['sk_missile', 'ult_bombrun']) if (B[id]) B[id].icon = IC.ch('item:' + id, B[id].icon);
  }
})();
