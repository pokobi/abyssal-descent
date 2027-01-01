'use strict';
// Moves of the fields' own foes (foemoves.js): the dusk city's sentinel, the foundry's slag giant, the ice warden, the cursed knight.
(function () {
  const E = G.enemies, EP = E.Enemy.prototype, MV = G.FoeMoves, H = MV.H, U = G.U, V = U.V, R = U.rand, sin = Math.sin, cos = Math.cos, bump = MV.bump, ease = MV.ease, c01 = MV.c01, TAU = Math.PI * 2;
  const FX = () => G.fx, HB = E._.HB, lerp = (a, b, k) => a + (b - a) * k;

  // ------------------------------------------------ things of these moves' own out in the area, on every screen: each { g, step(dt, t) -> false once it is over }
  const live = [], up0 = G.vfx.update, clr0 = G.vfx.clear;
  const done = (o) => { o.g.visible = false; o.on = false; if (o.g.parent) o.g.parent.remove(o.g); };
  const SH = { uT: { value: 0 }, uFogD: { value: 0.02 }, uFogC: { value: new THREE.Color() }, uLit: { value: 1 } };
  G.vfx.update = function (dt) { up0.apply(this, arguments); SH.uT.value = (SH.uT.value + dt) % 600; const fg = G.scene && G.scene.fog; if (fg) { SH.uFogD.value = fg.density; SH.uFogC.value.copy(fg.color); } SH.uLit.value = FX().lit(); for (let i = live.length - 1; i >= 0; i--) { const o = live[i]; o.t += dt; if (!o.step(dt, o.t)) { live.splice(i, 1); done(o); } } };
  G.vfx.clear = function () { clr0.apply(this, arguments); for (const o of live) done(o); live.length = 0; };
  const pool = {};
  const out = (kind, make, step) => { const L = pool[kind] || (pool[kind] = []); let o = L.find((x) => !x.on); if (!o) { o = { g: make(), on: false }; L.push(o); } o.on = true; o.t = 0; o.step = step; o.g.visible = true; G.scene.add(o.g); live.push(o); return o; };

  // ------------------------------------------------ light and cold drawn on the floor, round a body, over its skin (premultiplied: what they add, and how much they hide)
  const NOISE = `uniform float uT; uniform float uFogD; uniform vec3 uFogC; uniform float uLit; varying float vDepth;
    float h21(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
    float pn(vec2 p, float P) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = mod(i.x, P), b = mod(i.x + 1.0, P);
      return mix(mix(h21(vec2(a, i.y)), h21(vec2(b, i.y)), f.x), mix(h21(vec2(a, i.y + 1.0)), h21(vec2(b, i.y + 1.0)), f.x), f.y); }
    float pf(vec2 p, float P) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * pn(p, P); p = vec2(p.x * 2.0, p.y * 2.0 + 1.7); P *= 2.0; a *= 0.5; } return v; }
    float fogK() { return exp(-uFogD * uFogD * vDepth * vDepth); }`;
  const shade = (vs, fs, u, o) => new THREE.ShaderMaterial(Object.assign({ uniforms: Object.assign({}, SH, u), vertexShader: vs, fragmentShader: NOISE + fs, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation }, o));
  // a front running out over the floor (uR: how far it has come), what it is behind it: uCol the light of it, uCov what it lays down
  const BAND_VS = 'varying vec2 vP; varying float vDepth; void main() { vP = position.xz; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }';
  const BAND_FS = `uniform float uR; uniform float uA; uniform float uSeed; uniform vec3 uCol; uniform vec3 uCov; uniform float uCovK; varying vec2 vP;
    void main() {
      float d = length(vP); if (d > uR + 0.3) discard;
      vec2 q = vP + uSeed * 31.0 + 64.0; float n = pf(q * 0.9, 512.0), n2 = pf(q * 3.1 - uT * 0.7, 512.0), ray = pf(vP / max(d, 0.01) * 9.0 + 40.0 + uSeed * 9.0, 512.0);
      float s = uR - d + (n2 - 0.47) * 0.22, front = smoothstep(-0.1, 0.05, s) * exp(-max(s, 0.0) * 4.6), tail = smoothstep(0.0, 0.3, s) * exp(-max(s, 0.0) * 1.15) * smoothstep(0.3, 0.62, n * 0.45 + ray * 0.6);
      float a = clamp(front * 0.75 + tail * (0.35 + 0.65 * smoothstep(0.35, 0.6, n2)), 0.0, 1.0) * uCovK * uA; vec3 em = uCol * (front * (0.75 + 0.7 * n2) + tail * 0.3) * uA; float f = fogK();
      if (a + em.r < 0.004) discard;
      gl_FragColor = vec4(em * f + mix(uFogC, uCov * uLit, f) * a, a);
    }`;
  // an upright round wall of it (x around, y up): kind 0 a low sheet of light standing on the front; 1 driven snow; 2 a shaft of light coming down
  const WALL_VS = 'varying vec2 vUv; varying float vDepth; varying float vFace; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; vFace = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }';
  const WALL_FS = `uniform float uKind; uniform float uA; uniform float uSeed; uniform float uSpin; uniform float uP; uniform vec3 uCol; varying vec2 vUv; varying float vFace;
    void main() {
      float y = vUv.y, f = fogK(); vec2 q = vec2(vUv.x * uP, y);
      if (uKind < 0.5) { float n = pf(vec2(q.x * 2.0, y * 1.6 - uT * 1.1 + uSeed * 9.0), uP * 2.0); vec3 em = uCol * exp(-y * 3.4) * smoothstep(1.0, 0.55, y) * smoothstep(0.25, 0.62, n) * uA * smoothstep(0.05, 0.6, vFace); if (em.r < 0.003) discard; gl_FragColor = vec4(em * f, 0.0); return; }
      if (uKind > 1.5) { float n = pf(vec2(q.x * 2.0 + uT * 0.05, uSeed * 7.0 + y * 0.25 - uT * 0.12), uP * 2.0); vec3 em = uCol * smoothstep(0.0, 0.22, y) * smoothstep(1.0, 0.35, y) * (0.35 + 1.0 * smoothstep(0.3, 0.65, n)) * uA * vFace * vFace; if (em.r < 0.003) discard; gl_FragColor = vec4(em * f, 0.0); return; }
      vec2 w = vec2(q.x + y * uP * 0.09 + uT * uSpin, y * 3.4 + uSeed * 13.0 - uT * 0.25); float n = pf(w, uP), n2 = pf(vec2(w.x * 3.0, y * 17.0 + uSeed * 5.0), uP * 3.0);
      float top = 0.55 + 0.45 * pf(vec2(q.x + uT * uSpin * 0.8, uSeed * 3.0 + 0.5), uP), a = smoothstep(0.36, 0.68, n * 0.66 + n2 * 0.42) * (1.0 - smoothstep(top - 0.42, top, y)) * smoothstep(0.0, 0.07, y) * uA * smoothstep(0.06, 0.92, vFace);
      if (a < 0.006) discard;
      gl_FragColor = vec4(mix(uFogC, uCol * uLit * (0.72 + 0.55 * n2), f) * a, a);
    }`;
  const col3 = (r, g, b) => ({ value: new THREE.Color().setRGB(r, g, b) });
  const DISC = new THREE.CircleGeometry(1, 48); DISC.rotateX(-Math.PI / 2);
  const TUBE = new THREE.CylinderGeometry(1, 1, 1, 56, 6, true); TUBE.translate(0, 0.5, 0);
  const CONE = new THREE.CylinderGeometry(1, 0.34, 1, 28, 6, true); CONE.translate(0, 0.5, 0);
  const picture = (geo, m, order) => { const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.renderOrder = order || 7; o.raycast = () => {}; return o; };
  const bandMat = (col, cov, k) => shade(BAND_VS, BAND_FS, { uR: { value: 0.01 }, uA: { value: 1 }, uSeed: { value: Math.random() }, uCol: col, uCov: cov, uCovK: { value: k } });
  const wallMat = (kind, col, P, spin) => shade(WALL_VS, WALL_FS, { uKind: { value: kind }, uA: { value: 1 }, uSeed: { value: Math.random() }, uSpin: { value: spin || 0 }, uP: { value: P }, uCol: col });
  // the front and what stands on it: h how high; R(u) the disc is scaled so that a metre stays a metre
  const frontOf = (o, R, u, a, h, aw) => { const [b, w] = o.g.children; b.material.uniforms.uR.value = u; b.material.uniforms.uA.value = a; w.scale.set(Math.max(0.05, u), h, Math.max(0.05, u)); w.material.uniforms.uA.value = aw; };
  const frontMesh = (R, col, cov, k, wall) => () => { const g = new THREE.Group(), geo = new THREE.CircleGeometry(R + 0.4, 48); geo.rotateX(-Math.PI / 2); const b = picture(geo, bandMat(col, cov, k), 6); b.position.y = 0.1; g.add(b, picture(TUBE, wall(), 7)); return g; };
  // red heat in the cracks of a crust: over its own shape, where the stone is thin first, wider and further as uK goes to 1 (one material: how hot each is, is told as it is drawn)
  const HOT_VS = 'varying vec3 vP; varying float vDepth; void main() { vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }';
  const HOT_FS = `uniform float uK; varying vec3 vP;
    float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.11369, 0.13787) * 7.0); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
    float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
    void main() {
      vec3 p = vP * 4.6 + 60.0; float n = n3(p) * 0.6 + n3(p * 2.3 + 5.0) * 0.28 + n3(p * 5.1) * 0.12, m = n3(p * 0.55 + 21.0) * 0.7 + n3(p * 1.7 + 9.0) * 0.3;
      float on = smoothstep(1.02 - uK, 1.22 - uK, m + 0.28), e = abs(n - 0.5), wd = 0.012 + 0.021 * uK;
      float core = (1.0 - smoothstep(wd * 0.35, wd, e)) * on, halo = exp(-e * 21.0) * on;
      vec3 c = mix(vec3(0.8, 0.045, 0.008), vec3(1.0, 0.2, 0.028), clamp(uK * 0.9 - 0.3 + 0.7 * n3(p * 3.0), 0.0, 1.0)) * core * (0.4 + 0.95 * uK) + vec3(0.42, 0.026, 0.005) * halo * (0.12 + 0.75 * uK) + vec3(0.05, 0.003, 0.0) * uK * on * m;
      if (c.r < 0.004) discard;
      gl_FragColor = vec4(c * fogK(), 0.0);
    }`;
  let hotM = null; const hotMat = () => hotM || (hotM = shade(HOT_VS, HOT_FS, { uK: { value: 0 } }, { side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  const glow = (e, mat, k) => {
    if (!(k > 0.01)) return; const L = e._crust || (e._crust = (() => { const a = []; e.model.group.traverse((o) => { if (o.isMesh && o.material === mat && !o.userData.rime) a.push(o); }); return a; })()); e._hotK = Math.min(1.25, k);
    L.forEach((o, i) => MV.on(e, 'hot' + i, o, (g) => { const h = picture(o.geometry, hotMat(), 3); h.frustumCulled = true; h.onBeforeRender = () => { hotM.uniforms.uK.value = e._hotK; hotM.uniformsNeedUpdate = true; }; g.add(h); }));
  };
  // a thing hung on the body but standing upright in the world, a metre of it a metre: at p, its own y along up
  const upQ = new THREE.Quaternion(), upS = V(), upP = V(), UP = V(0, 1, 0);
  const upright = (g, p, up) => { const o = g.parent; o.updateWorldMatrix(true, false); o.matrixWorld.decompose(upP, upQ, upS); g.position.copy(p); o.worldToLocal(g.position); g.quaternion.copy(upQ.invert()); if (up) g.quaternion.multiply(QA.setFromUnitVectors(UP, up)); g.scale.setScalar(1 / (upS.x || 1)); };

  // ------------------------------------------------ the limbs and the tools of the bodies of fieldbody_*.js, laid over what they do: k how far
  const dO = () => new THREE.Object3D(), dA = { sh: dO(), el: dO(), hand: dO() }, dL = { hip: dO(), kn: dO(), an: dO() }, pole = V(), T1 = V(), T2 = V(), T3 = V(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion();
  const lay = (q, o, d, k) => { for (const ax of ['x', 'y', 'z']) q.to(o.rotation, ax, o.rotation[ax] + U.wrapAngle(d.rotation[ax] - o.rotation[ax]), k); };
  // the hand of A to (x, y, z) in the spine's space, the elbow out toward (px, py, pz); dir: the way a haft in it runs
  const arm = (q, A, P, x, y, z, px, py, pz, tw, k, dir) => { if (k <= 0) return; for (const n of ['sh', 'el', 'hand']) dA[n].rotation.order = A[n].rotation.order; dA.sh.position.copy(A.sh.position); HB.reach(dA, P, x, y, z, pole.set(px, py, pz), dir || null, tw || 0); lay(q, A.sh, dA.sh, k); lay(q, A.el, dA.el, k); lay(q, A.hand, dA.hand, k); };
  // the same to a point of the body's own space (its feet at 0), wherever the trunk leans
  const armTo = (q, J, A, P, x, y, z, px, py, pz, tw, k) => { if (k <= 0) return; HB.toSpine(J, T3.set(x, y, z)); arm(q, A, P, T3.x, T3.y, T3.z, px, py, pz, tw, k); };
  const foot = (q, L, P, hy, fz, fy, pitch, fx, k) => { if (k <= 0) return; HB.step(dL, P, hy, fz, fy, pitch, fx); lay(q, L.hip, dL.hip, k); lay(q, L.kn, dL.kn, k); lay(q, L.an, dL.an, k); };
  // a tool (a group under the spine: its grip at its origin, its haft along -y, its face +z) brought to the grip (x, y, z), the haft along d, the
  // face toward f, all in the body's own space. TP, TD: where its grip and its haft are then, in the spine's (grip: a hand on it, s along the haft)
  const TP = V(), TD = V(), tf = V(), tx = V(), ty = V(), tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), te = new THREE.Euler();
  const tool = (q, J, g, x, y, z, d, f, k) => {
    if (k > 0) {
      HB.toSpine(J, TP.set(x, y, z)); HB.dirToSpine(J, TD.copy(d).normalize()); HB.dirToSpine(J, tf.copy(f));
      ty.copy(TD).negate(); tf.addScaledVector(ty, -tf.dot(ty)); if (tf.lengthSq() < 1e-6) tf.set(0, 0, 1); tf.normalize(); tx.crossVectors(ty, tf);
      tq.setFromRotationMatrix(tm.makeBasis(tx, ty, tf)); QB.copy(g.quaternion).slerp(tq, k); te.setFromQuaternion(QB, g.rotation.order);
      const ex = te.x, ey = te.y, ez = te.z, r = g.rotation, rx = r.x, ry = r.y, rz = r.z;
      for (const ax of ['x', 'y', 'z']) q.to(g.position, ax, TP[ax], k);
      q.add(r, 'x', U.wrapAngle(ex - rx)); q.add(r, 'y', U.wrapAngle(ey - ry)); q.add(r, 'z', U.wrapAngle(ez - rz));
    }
    TP.copy(g.position); TD.set(0, -1, 0).applyQuaternion(g.quaternion);
  };
  const grip = (q, A, P, s, px, py, pz, k) => { if (k > 0) arm(q, A, P, TP.x + TD.x * s, TP.y + TD.y * s, TP.z + TD.z * s, px, py, pz, 0, k, TD); };
  // the tool that has this part (they are named by it: fieldbody_*.js), once for each body
  const toolOf = (e, n) => { const c = e._fTool || (e._fTool = {}); if (c[n] === undefined) c[n] = e.model.J.spine.children.find((g) => g.children.some((m) => m.geometry && m.geometry.name === n)) || null; return c[n]; };
  const once = MV.once;
  // a blow of what strengthens it: put down to that, not to the move it happens to be in (blame.js reads mid)
  const as = (e, id, fn) => { const s = e._mv, m = s.mid; s.mid = id; try { return fn(); } finally { s.mid = m; } };
  const lvl = (toT, h) => Math.abs(toT.y) < h;

  // ================================================================ the sentinel: its ray; a ring of light struck out of the floor; the evening sun drawn into it - its next rays come three abreast
  const PS = { L1: 0.44, L2: 0.43, ank: 0.08, T: 0.52, A1: 0.32, A2: 0.28, gripY: 0.105 }, S_Y = 1.01;
  const RG = { r: 8, v: 11, W: 0.9, band: 0.5 }, SUN = 0xffa040;
  MV.S.sunButt = (pos) => G.sfx.make(pos, 1.3, 1, (k) => {
    k.nz({ f: [['bandpass', 1500, 1.4, 700, 0.06]], g: 1, a: 0.001, d: 0.07 }); k.tn({ f0: 128, f1: 46, g: 0.9, a: 0.001, d: 0.26 }); k.nz({ buf: 'brown', f: [['lowpass', 420]], g: 1, a: 0.001, d: 0.34 });
    for (const f of [612, 1016, 1490]) k.tn({ t: k.t + 0.012, type: 'triangle', f0: f, f1: f * 0.985, g: 0.1, a: 0.002, d: 0.5 });   // (the bronze shoe of the spear)
    k.nz({ t: k.t + 0.03, buf: 'pink', f: [['bandpass', 420, 0.9, 1500, 0.65]], g: 0.55, a: 0.05, d: 0.7 });   // (the light running out over the stone)
  });
  const LIGHT = () => col3(1.5, 0.66, 0.2);
  const sunMesh = frontMesh(RG.r, LIGHT(), col3(0.5, 0.34, 0.18), 0.22, () => wallMat(0, col3(1.05, 0.46, 0.14), 24));
  MV.WARM.push(sunMesh);
  // the light struck out of the floor, running out over it: the front of it, the glow it drags, dust and sparks thrown up along it
  MV.V.sunRing = (c, r, v) => {
    const T = r / v, o = out('sunring', sunMesh, function (dt, t) {
      const u = Math.min(r, t * v), a = t < T ? 1 : c01(1 - (t - T) / 0.4); frontOf(this, r, u, a * Math.min(1, 0.4 + u), 0.62, a * Math.min(1, u)); if (t >= T) return a > 0;
      let n = dt * (46 + 24 * u);
      while (n > 0) {
        if (Math.random() < n) {
          const an = R(0, TAU), ox = cos(an), oz = sin(an), x = c.x + ox * u, z = c.z + oz * u, y = H.floor(x, c.y, z);
          if (y != null && Math.abs(y - c.y) < 0.7) { if (Math.random() < 0.45) FX().norm.spawn(x, y + 0.12, z, ox * v * 0.3, R(0.25, 0.9), oz * v * 0.3, R(0.8, 1.3), 0.5, R(1.5, 2.2), 0.56, 0.46, 0.35, 0.15, -0.15, 2.4); else FX().streak.spawn(x, y + 0.06, z, ox * R(3, 7), R(0.6, 2.4), oz * R(3, 7), R(0.2, 0.42), R(0.008, 0.016), 1.5, 0.68, 0.2, 6, 1.6, 0.03); }
        }
        n -= 1;
      }
      return true;
    });
    o.g.position.copy(c); o.step(0, 0);
  };
  const ring = {
    id: 'ring', k: 'n', melee: true, lockYaw: true, away: (A) => A.g0 !== undefined,
    can: (e, t, toT, d) => (d < RG.r - 0.6 && lvl(toT, 1.6) ? RG.W : null),
    begin(e, A) { A.p = H.onFloor(e.pos); H.ring(A, A.p, RG.r, A.wind, SUN); G.sfx.stoneGrind(e.pos, 0.35); },
    update(e, A, dt, tgt) {
      if (!A.on) return MV.STAND;
      const T = RG.r / RG.v, c = A.p;
      if (A.g0 === undefined) { A.g0 = G.game.time; A.u = 0; const b = V(c.x + sin(e.yaw) * 0.75, c.y + 0.25, c.z + cos(e.yaw) * 0.75); MV.show('sunRing', c, RG.r, RG.v); MV.sound('sunButt', b); FX().flash(b, 0xffa850, 9, 0.24, 7); FX().dust(b, V(0, 0.5, 0), 0xa89070, 6); FX().sparks(b, V(0, 0.6, 0), 9, 0xffb060, 4); }
      // (once struck out it runs on by itself, whatever is done to the one who struck it: held still meanwhile, it does not wait for it)
      const u1 = Math.min(RG.r, (G.game.time - A.g0) * RG.v), u0 = Math.max(A.u, u1 - 0.9), n = (A.n = (A.n || 0) + 1); A.u = u1;
      // (it catches you as it goes by, at your feet: jumped over, it is past)
      if (u0 < RG.r) MV.each(tgt, (t) => { const d = Math.hypot(t.pos.x - c.x, t.pos.z - c.z); if (d < u0 - RG.band || d > u1 + RG.band || d > RG.r + 0.3 || H.over(t, c.y) || t.pos.y < c.y - 1.5) return; if (!H.sees(V(c.x, c.y + 0.9, c.z), V(t.pos.x, t.pos.y + 0.9, t.pos.z)) || !once(A, t, n)) return; H.hit(e, t, 0.9, { src: 'aoe', from: c, knock: 4, up: 2, shake: 0.3 }); });
      if (A.s > T + 0.3) MV.end(e);
      return MV.STAND;
    },
    // the spear drawn up over it to the length of its arm, the shield swung out wide; then its foot is driven into the floor with all its weight, and it kneels over it
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.44) / 0.4) : ease(q.w * 5), hit = q.ph ? 1 : ease((q.w - 0.88) / 0.12), r = (q.ph ? 1 : ease(q.w * 1.9)) * (1 - hit), tr = q.ph ? 0.03 * Math.exp(-q.k * 9) * sin(q.k * 70) : 0.006 * r * sin(q.gt * 40), sp = toolOf(e, 'spear'), sh = toolOf(e, 'shield');
      q.to(J.hips.position, 'x', 0, k); q.to(J.hips.position, 'y', 0.9 + 0.02 * r - 0.17 * hit, k); q.to(J.hips.position, 'z', -0.05 * r + 0.05 * hit, k); const hy = lerp(J.hips.position.y, 0.9 + 0.02 * r - 0.17 * hit, 1);
      q.to(J.hips.rotation, 'x', 0, k); q.to(J.hips.rotation, 'y', -0.28 * r + 0.14 * hit, k); q.to(J.hips.rotation, 'z', 0, k);
      q.to(J.spine.rotation, 'x', -0.16 * r + 0.46 * hit + tr, k); q.to(J.spine.rotation, 'y', -0.2 * r + 0.12 * hit, k); q.to(J.spine.rotation, 'z', 0.1 * r, k);
      q.to(J.head.rotation, 'x', 0.06 * r - 0.36 * hit, k); q.to(J.head.rotation, 'y', 0.42 * r - 0.2 * hit, k); q.to(J.head.rotation, 'z', 0, k);
      foot(q, J.L[0], PS, hy, -0.2 - 0.16 * hit, 0, 0.3 * hit, -0.1, k); foot(q, J.L[1], PS, hy, 0.14 + 0.16 * hit, 0, 0, 0.1, k);
      if (sh) { tool(q, J, sh, lerp(0.5, 0.46, hit), lerp(S_Y + 0.34, S_Y - 0.12, hit), lerp(0.12, -0.02, hit), T1.set(0.25, -1, -0.15), T2.set(0.85, 0.1, 0.5 - 0.4 * hit), k); grip(q, J.arms[1], PS, 0, 1, -0.4, -0.3, k); }
      if (sp) { tool(q, J, sp, lerp(-0.3, -0.2, hit), lerp(S_Y + 0.74, 0.85, hit), lerp(0.1, 0.44, hit), T1.set(0.03, -1, 0.1 * r), T2.set(0, 0, 1), k); grip(q, J.arms[0], PS, 0, -0.7, -0.3, -0.6, k); }
    },
    fx(e, q) {
      if (q.ph) return;   // (the light of the sky caught on the spear's head and running down the shaft)
      const sp = toolOf(e, 'spear'); if (!sp || q.w < 0.2) return;
      let n = q.dt * (30 + 60 * q.w); while (n > 0) { if (Math.random() < n) { const p = H.at(sp, 0, R(-0.8, 1.05), 0); FX().add.spawn(p.x, p.y, p.z, R(-0.06, 0.06), -2.6 * q.w, R(-0.06, 0.06), 0.3, 0.09, 0.03, 1.0, 0.5, 0.17, 0.8, 0, 0.5); } n -= 1; }
    },
  };

  // the cracks in its breast: thin strips laid on the stone (x, y of each line, and how wide it is half way across), each a little proud of it
  const CRACKS = [
    [[[0.0, 0.40, 0.003], [0.012, 0.35, 0.009], [-0.008, 0.30, 0.013], [0.01, 0.25, 0.012], [-0.012, 0.19, 0.009], [0.004, 0.13, 0.006], [-0.006, 0.07, 0.002]], [[-0.008, 0.30, 0.01], [0.045, 0.325, 0.007], [0.075, 0.31, 0.004]], [[0.01, 0.25, 0.01], [-0.04, 0.262, 0.007], [-0.075, 0.24, 0.004]]],
    [[[0.075, 0.31, 0.006], [0.105, 0.345, 0.007], [0.125, 0.40, 0.005], [0.12, 0.44, 0.002]], [[-0.075, 0.24, 0.006], [-0.11, 0.20, 0.007], [-0.125, 0.15, 0.003]], [[0.012, 0.35, 0.007], [-0.04, 0.385, 0.007], [-0.075, 0.43, 0.004], [-0.085, 0.46, 0.002]]],
    [[[0.105, 0.345, 0.006], [0.15, 0.33, 0.006], [0.185, 0.30, 0.003]], [[-0.11, 0.20, 0.006], [-0.155, 0.225, 0.006], [-0.185, 0.27, 0.003]], [[-0.012, 0.19, 0.007], [0.045, 0.16, 0.006], [0.08, 0.10, 0.005], [0.09, 0.05, 0.002]], [[-0.04, 0.385, 0.006], [-0.10, 0.36, 0.006], [-0.15, 0.385, 0.002]]],
  ];
  let crackG = null;
  const crackGeo = (src) => {
    if (crackG) return crackG;
    const p = src.attributes.position, nr = src.attributes.normal, F = []; for (let i = 0; i < p.count; i++) if (nr.getZ(i) > 0.15 && p.getZ(i) > 0) F.push(i);
    const at = (x, y) => { const B = []; for (const i of F) { const d = (p.getX(i) - x) ** 2 + (p.getY(i) - y) ** 2; if (B.length < 5 || d < B[4][0]) { B.push([d, i]); B.sort((a, b) => a[0] - b[0]); if (B.length > 5) B.length = 5; } } let w = 0, z = 0, zm = -9; const n = V(); for (const [d, i] of B) { const k = 1 / (d + 2e-5); w += k; z += k * p.getZ(i); zm = Math.max(zm, p.getZ(i)); n.x += k * nr.getX(i); n.y += k * nr.getY(i); n.z += k * nr.getZ(i); } return [V(x, y, lerp(z / w, zm, 0.5)), n.normalize()]; };
    crackG = CRACKS.map((set, gi) => {
      const pos = [], nor = [], idx = [];
      set.forEach((L, li) => {
        const pts = []; for (let i = 0; i < L.length - 1; i++) { const [ax, ay, aw] = L[i], [bx, by, bw] = L[i + 1], m = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.016)); for (let j = i ? 1 : 0; j <= m; j++) { const u = j / m, wob = 0.0035 * sin((gi * 7 + li * 3 + i) * 5 + j * 2.7); pts.push([lerp(ax, bx, u) + wob, lerp(ay, by, u) - wob * 0.6, lerp(aw, bw, u)]); } }
        const S = pts.map(([x, y, w]) => [...at(x, y), w]), b0 = pos.length / 3;
        S.forEach(([c, n, w], i) => { const t = S[Math.min(S.length - 1, i + 1)][0].clone().sub(S[Math.max(0, i - 1)][0]).normalize(), s = t.cross(n).normalize(); for (const k of [-1, 1]) { pos.push(c.x + s.x * w * k + n.x * 0.005, c.y + s.y * w * k + n.y * 0.005, c.z + s.z * w * k + n.z * 0.005); nor.push(n.x, n.y, n.z); } if (i) { const a = b0 + (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
      });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
    });
    return crackG;
  };
  const crackMat = () => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff7a1c, emissiveIntensity: 1 });
  // lit from within, v bright, the cracks run out as far as n (1..3) of the three sets
  const cracks = (e, v, n) => {
    const J = e.model.J, src = J.spine.children.find((m) => m.geometry && m.geometry.name === 'cuirass'); if (!src) return;
    const g = MV.on(e, 'cracks', J.spine, (o) => { const m = (o._m = crackMat()); e.model.M.all.push(m); for (const c of crackGeo(src.geometry)) { const s = new THREE.Mesh(c, m); s.position.copy(src.position); s.quaternion.copy(src.quaternion); s.scale.copy(src.scale); o.add(s); } });
    g._m.emissiveIntensity = v; g.children.forEach((c, i) => { c.visible = i < n; });
  };
  const eye0 = (e) => { const m = e.model.M.eye; if (e._eye0 === undefined) e._eye0 = m.emissiveIntensity; return m; };
  MV.S.sunIn = (pos, w) => G.sfx.make(pos, 1.1, 0.3 + 0.5 * w, (k) => { k.tn({ type: 'triangle', f0: 92 + 40 * w, f1: 104 + 60 * w, g: 0.45, a: 0.35, d: 0.6 }); k.tn({ type: 'triangle', f0: 139 + 60 * w, f1: 156 + 90 * w, g: 0.25, a: 0.35, d: 0.6 }); k.nz({ buf: 'pink', f: [['bandpass', 500 + 500 * w, 1.6, 1000 + 900 * w, 0.8]], g: 0.3, a: 0.3, d: 0.6 }); for (let i = 0; i < 3 + 4 * w; i++) k.nz({ t: k.t + R(0, 0.8), f: [['bandpass', k.vr(2100, 0.4), 6]], g: 0.3, d: 0.03 }); });   // (the stone ticking as it heats)
  MV.S.sunFull = (pos) => G.sfx.make(pos, 1.5, 1, (k) => { for (const f of [318, 477, 806, 1190]) k.tn({ type: 'triangle', f0: f, f1: f * 0.98, g: 0.2, a: 0.002, d: 0.9 }); k.nz({ f: [['bandpass', 1900, 1.2, 600, 0.2]], g: 0.8, a: 0.001, d: 0.16 }); k.nz({ buf: 'pink', f: [['bandpass', 380, 0.8, 1300, 0.4]], g: 0.7, a: 0.05, d: 0.7 }); k.tn({ f0: 110, f1: 60, g: 0.5, a: 0.002, d: 0.3 }); });
  const FAN = { a: 0.36, hw: 0.95 };
  const unlane = (b) => { const L = b.L; if (!L) return; b.L = null; if (!L.struck) MV.wipe(L.marks, true); };
  MV.B.sunset = {
    on(e, real) { eye0(e); if (real) { MV.sound('sunFull', e.centerPos()); const f = H.ahead(e), c = e.centerPos(); FX().flash(V(c.x + f.x * 1.5, c.y + 0.5, c.z + f.z * 1.5), 0xffa850, 11, 0.4, 9); } },
    off(e, real, b) { eye0(e).emissiveIntensity = e._eye0; if (real) unlane(b); },
    // its ray (fieldfoes.js sunray) has marked its lane: one more on either side, for as long as that one has yet to wait, and a ray down each with it
    tick(e, dt, b) {
      const A = e.attackState;
      if (b.L && b.L.A !== A) unlane(b);
      if (!A || A.kind !== 'sunray' || !A.lane) return;
      let L = b.L;
      if (!L) {
        L = b.L = { A, marks: [], lanes: [] }; const { a, dir, len: D } = A.lane;
        for (const s of [-1, 1]) { const v = H.turn(dir, s * FAN.a), n = H.reach(a, v, D, 1.2); if (n < 2) continue; const z = a.clone().addScaledVector(v, n); L.lanes.push([a, z]); MV.mark(L.marks, FX().teleLine(a, z, FAN.hw * 2, Math.max(0.05, A.wind - A.t), SUN)); }
      }
      if (A.t < A.wind) return;
      if (!L.struck) { L.struck = true; MV.wipe(L.marks, false); }
      const t = A.t - A.wind, n = (L.n = (L.n || 0) + 1); if (t > 0.5) return;
      // (each to the first wall in its way now, as the one between them)
      const c = e.centerPos(), ends = L.lanes.map(([, z]) => { const v = z.clone().setY(z.y + 1.2).sub(c), l = v.length() || 1, r = G.FieldFoes.toWall(c, v.divideScalar(l), l); return v.multiplyScalar(r).add(c); });
      L.rays = ends.map((p, i) => { const h = G.vfx.hold(L.rays && L.rays[i], SUN, 0xfff0c0); h.set(c, p, 0.6); return h; }); A.more = ends;
      if (t > 0.05) MV.each(e.target(), (o) => { if (H.side(o.pos, A.lane.a, A.lane.b) < FAN.hw || o.pos.y - A.lane.a.y > 2.4 || !L.lanes.some(([a], i) => H.side(o.pos, a, ends[i]) < FAN.hw) || !E.open(c, o) || !once(L, o, n)) return; as(e, 'sunray', () => H.hit(e, o, 1, { src: 'ranged' })); });
    },
    fx(e, dt, left) {
      const g = e.animT || 0, w = Math.max(e.wind || 0, e.atk || 0), f = c01(left / 0.6), v = (1.5 + 0.35 * sin(g * 2.3) + 1.8 * w) * f;
      cracks(e, v, 3); eye0(e).emissiveIntensity = e._eye0 + (1.3 + 1.6 * w) * f;
      if (Math.random() < dt * 7 * f) { const p = H.at(e.model.J.spine, R(-0.12, 0.12), R(0.1, 0.42), 0.16); FX().add.spawn(p.x, p.y, p.z, R(-0.15, 0.15), R(0.25, 0.6), R(-0.15, 0.15), R(0.6, 1.1), 0.045, 0.012, 1.1, 0.52, 0.16, 0.85, -0.1, 0.6); }
    },
  };
  const shaftMesh = () => { const m = picture(CONE, wallMat(2, LIGHT(), 14), 8); return m; };
  MV.WARM.push(shaftMesh);
  const sunDir = V(), shaftAt = V();
  // the light coming down to it out of the sky, from where the sun stands (never flatter than to clear its helm)
  const shaft = (e, a) => {
    const g = MV.on(e, 'shaft', e.model.group, (o) => o.add(shaftMesh())), m = g.children[0], b = (G.world.mats && G.world.mats.biome) || {}, d = b.sunDir || [0.4, 0.7, 0.5];
    sunDir.set(d[0], Math.max(0.45 * Math.hypot(d[0], d[2]), d[1]), d[2]).normalize(); shaftAt.copy(H.at(e.model.J.spine, 0, 0.34, 0.1)).addScaledVector(sunDir, -0.5);
    upright(g, shaftAt, sunDir); m.scale.set(1.25, 7.5, 1.25); m.material.uniforms.uA.value = a;
  };
  const gather = {
    id: 'gather', k: 'u', charge: 3.5, buff: 'sunset', col: 0xe08a3a, glow: true,
    can: (e, t, toT, d) => (d < 28 && !MV.has(e, 'sunset') ? 1 : null),
    update(e, A) { if (A.on && A.s > 0.62) MV.end(e, 0.4); return MV.STAND; },
    // its breast bared to the sky: the spear planted out at one side, the shield laid open on its hand at the other like a dish, the head thrown back, higher and
    // higher; then the shield is swung in before it with the light in it
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.36) / 0.24) : ease(q.w * 7), o = q.ph ? ease(q.k / 0.12) : 0, w = q.w, tr = q.ph ? 0.02 * Math.exp(-q.k * 6) * sin(q.k * 60) : 0.009 * w * w * sin(q.gt * 37), hy = 0.88 + 0.03 * w - 0.08 * o, sp = toolOf(e, 'spear'), sh = toolOf(e, 'shield');
      q.to(J.hips.position, 'x', 0, k); q.to(J.hips.position, 'y', hy, k); q.to(J.hips.position, 'z', 0.05 * w * (1 - o) - 0.02 * o, k); for (const ax of ['x', 'z']) q.to(J.hips.rotation, ax, 0, k); q.to(J.hips.rotation, 'y', -0.2 * o, k);
      q.to(J.spine.rotation, 'x', lerp(-0.1 - 0.24 * w, 0.14, o) + tr, k); q.to(J.spine.rotation, 'y', -0.1 * o, k); q.to(J.spine.rotation, 'z', tr * 0.6, k);
      q.to(J.head.rotation, 'x', lerp(-0.25 - 0.32 * w, -0.08, o), k); q.to(J.head.rotation, 'y', 0.28 * o, k); q.to(J.head.rotation, 'z', 0, k);
      foot(q, J.L[0], PS, hy, -0.12 - 0.12 * o, 0, 0, -0.13, k); foot(q, J.L[1], PS, hy, 0.1 + 0.12 * o, 0, 0, 0.13, k);
      if (sh) { tool(q, J, sh, lerp(0.56, 0.05, o), lerp(S_Y + 0.3 + 0.16 * w, S_Y + 0.29, o), lerp(0.2, 0.46, o), T1.set(0.25 * (1 - o), -0.12 - 0.88 * o, -1 + o), T2.set(-0.25 * (1 - o), 1 - 0.96 * o, 0.12 + 0.88 * o), k); grip(q, J.arms[1], PS, 0, 1, -0.4, -0.3, k); }
      if (sp) { tool(q, J, sp, lerp(-0.6, -0.42, o), 0.93, lerp(0.02, 0.16, o), T1.set(0.1, -1, -0.02), T2.set(0, 0, 1), k); grip(q, J.arms[0], PS, 0, -0.7, -0.3, -0.6, k); }
      if (!q.ph) q.add(eye0(e), 'emissiveIntensity', 3.2 * w * w + 0.6 * w);
    },
    fx(e, q) {
      const J = e.model.J, s = e._mv; if (q.ph) { if (q.k < 0.3) shaft(e, 0.55 * (1 - q.k / 0.3)); return; }
      const w = q.w; shaft(e, 0.08 + 0.47 * ease(w * 1.15)); cracks(e, 0.25 + 3.6 * w * w, w > 0.62 ? 3 : w > 0.3 ? 2 : 1);
      // (the evening light coming down to it, slant, in motes; what is caught in the dish of the shield)
      let n = q.dt * (12 + 62 * w); const c = H.at(J.spine, 0, 0.3, 0.16);
      while (n > 0) { if (Math.random() < n) { const T = R(0.5, 0.9), a = R(-1.3, 1.3) + e.yaw, r = R(1.6, 3.4), x = c.x + sin(a) * r, y = c.y + R(0.9, 2.6), z = c.z + cos(a) * r; FX().add.spawn(x, y, z, (c.x - x) / T, (c.y - y) / T, (c.z - z) / T, T, 0.05, 0.075, 1.15, 0.58, 0.2, 0.9, 0, 0); } n -= 1; }
      const sh = toolOf(e, 'shield'); if (sh && Math.random() < q.dt * (10 + 50 * w)) { const p = H.at(sh, R(-0.2, 0.2), 0.07 + R(-0.2, 0.2), 0.1); FX().add.spawn(p.x, p.y, p.z, 0, R(0.05, 0.3), 0, 0.45, 0.24 + 0.2 * w, 0.1, 0.5 * w + 0.1, 0.24 * w + 0.05, 0.07 * w + 0.01, 0.6, 0, 0.5); }
      if (!(s.sndT > q.gt)) { s.sndT = q.gt + 0.62; MV.S.sunIn(e.centerPos(), w); }
    },
    broke(e, m) { MV.scatter(e, m); G.sfx.stoneGrind(e.pos, 0.5); },
  };
  MV.set('ff_sentinel', [MV.old('sunray'), ring, gather]);

  // ================================================================ the slag giant: its blow; molten iron slung three ways; made red-hot, quicker, the floor alight where it has trodden
  const PL = { L1: 0.55, L2: 0.52, ank: 0.12, T: 1.0, A1: 0.66, A2: 0.64, gripY: 0.28 };
  const SPT = { n: 3, r: 1.55, gap: 3.9, W: 0.6, go: 0.05, fly: 0.35, k: 0.7, dps: 0.25, T: 2.5 }, HOT = 0xff6020;
  const melt = (e) => e.model.mats && e.model.mats[1];
  let globM = null, globG = null;
  const globMat = () => { if (globM) return globM; const lt = G.GFX && G.GFX.tex ? G.GFX.tex('lava') : null; globM = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff7a28, emissiveIntensity: 3.2, roughness: 0.6 }); if (lt) globM.emissiveMap = lt.map; return globM; };
  const globGeo = () => { if (globG) return globG; const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.16 * sin(x * 4.1 + 1) * cos(z * 3.7) + 0.12 * sin(y * 5.3 + z * 2.1); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return (globG = g); };
  MV.WARM.push(() => new THREE.Mesh(globGeo(), globMat())); MV.WARM.push(() => new THREE.Mesh(new THREE.SphereGeometry(0.1, 4, 3), crackMat()));
  MV.S.slagSling = (pos) => G.sfx.make(pos, 0.9, 1, (k) => { k.nz({ buf: 'brown', f: [['bandpass', 240, 0.8, 620, 0.22]], g: 1, a: 0.06, d: 0.34 }); k.nz({ buf: 'pink', f: [['bandpass', 900, 1, 2300, 0.18]], g: 0.6, a: 0.05, d: 0.26 }); for (let i = 0; i < 5; i++) k.nz({ t: k.t + 0.06 + i * 0.03, f: [['bandpass', k.vr(700, 0.4), 3]], g: 0.35, d: 0.05 }); });
  MV.S.slagLand = (pos) => G.sfx.make(pos, 1.6, 0.9, (k) => { k.nz({ buf: 'brown', f: [['lowpass', 500]], g: 1, a: 0.001, d: 0.24 }); k.nz({ f: [['bandpass', 760, 1.2, 330, 0.12]], g: 0.9, a: 0.002, d: 0.14 }); k.nz({ t: k.t + 0.04, f: [['highpass', 2600], ['lowpass', 7000]], g: 0.5, a: 0.03, d: 1.1 }); for (let i = 0; i < 7; i++) k.nz({ t: k.t + 0.1 + R(0, 0.9), f: [['bandpass', k.vr(1700, 0.5), 5]], g: 0.3, d: 0.03 }); });
  // a gob of it through the air, stretched the way it goes, dripping; and what it is where it lands
  const splash = (p, r) => {
    FX().fireBurst(p, r * 0.55); FX().decal(V(p.x, p.y + 0.02, p.z), V(0, 1, 0), 'scorch', r * 1.9, true); FX().debris(p.clone().setY(p.y + 0.15), G.world.mats.rock, 3, 0.09, 4);
    for (let i = 0; i < 16; i++) { const a = R(0, TAU), v = R(1.2, 4.2); FX().drops.spawn(p.x, p.y + 0.15, p.z, cos(a) * v, R(1.6, 4.6), sin(a) * v, R(0.45, 0.8), R(0.02, 0.05), 2.6, 0.85, 0.2, 11, 0.3, 0.03); }
    for (let i = 0; i < 5; i++) FX().norm.spawn(p.x + R(-0.4, 0.4), p.y + 0.3, p.z + R(-0.4, 0.4), R(-0.5, 0.5), R(0.6, 1.5), R(-0.5, 0.5), R(0.9, 1.5), 0.4, 1.7, 0.13, 0.11, 0.1, 0.4, -0.25, 1.4);
  };
  MV.V.slagGob = (a, b, T, r, s) => {
    const h = 0.7 + 0.1 * Math.hypot(b.x - a.x, b.z - a.z), at = (u, o) => o.set(lerp(a.x, b.x, u), lerp(a.y, b.y, u) + 4 * h * u * (1 - u), lerp(a.z, b.z, u)); let drip = 0;
    out('gob', () => { const g = new THREE.Group(); g.add(new THREE.Mesh(globGeo(), globMat())); return g; }, function (dt, t) {
      const u = Math.min(1, t / T), p = at(u, this.g.position), n = at(Math.min(1, u + 0.04), T1).sub(at(Math.max(0, u - 0.04), T2)).normalize();
      this.g.quaternion.setFromUnitVectors(T2.set(0, 1, 0), n); this.g.scale.set(s, s * 1.75, s); this.g.children[0].rotation.y += dt * 9;
      drip += dt * 70; while (drip > 1) { drip -= 1; FX().flame.spawn(p.x + R(-0.1, 0.1), p.y + R(-0.1, 0.1), p.z + R(-0.1, 0.1), 0, 0.2, 0, R(0.18, 0.32), s * 1.5, s * 0.5, 2.6, 0.95, 0.24, 0.8, -0.3, 1, 1.1, 0.3, 0.06); if (Math.random() < 0.35) FX().drops.spawn(p.x, p.y, p.z, R(-0.6, 0.6), R(-0.4, 0.4), R(-0.6, 0.6), 0.5, 0.022, 2.4, 0.8, 0.2, 9.8, 0.4, 0.03); }
      if (u < 1) return true; splash(b, r); return false;
    });
  };
  const spatter = {
    id: 'spatter', k: 'n', lockYaw: true, away: (A) => !!A.gone,
    can: (e, t, toT, d) => (d > 5.8 && d < 14 && lvl(toT, 4) && H.floor(t.pos.x, t.pos.y, t.pos.z) != null ? SPT.W : null),
    // where you stand, and two more places a stride and a half off it, to either side where there is floor
    begin(e, A, t, toT) {
      const c = H.onFloor(t.pos), f = H.flat(toT.x, toT.z), L = (A.L = [c]), a0 = R(-0.35, 0.35);
      for (const a of [1.57, -1.57, 1.05, -1.05, 2.1, -2.1, 0.5, -0.5, 2.7, -2.7]) {
        if (L.length >= SPT.n) break; const v = H.turn(f, a + a0), x = c.x + v.x * SPT.gap, z = c.z + v.z * SPT.gap, y = H.floor(x, c.y + 0.6, z);
        if (y == null || Math.abs(y - c.y) > 1.2 || L.some((p) => Math.hypot(p.x - x, p.z - z) < SPT.gap - 0.3) || !H.sees(V(c.x, c.y + 0.8, c.z), V(x, y + 0.8, z))) continue; L.push(V(x, y, z));
      }
      for (const p of L) H.ring(A, p, SPT.r, SPT.W + SPT.go + SPT.fly, HOT); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 1.1, 0.8);
    },
    update(e, A, dt, tgt) {
      if (!A.on) return MV.STAND;
      if (!A.gone && A.s >= SPT.go) { A.gone = G.game.time; const h = H.at(e.model.J.arms[0].hand, 0, -0.3, 0); A.o = h.clone(); MV.sound('slagSling', h); A.L.forEach((p, i) => MV.show('slagGob', h, p, SPT.fly, SPT.r, i ? 0.19 : 0.24)); }
      // (each gob in its bow, by whoever is in its way as it comes down; B: one book, a gob strikes nobody twice and the three of them nobody more than once)
      const B = A.B || (A.B = {}), on = (t, p) => H.hit(e, t, SPT.k, { src: 'aoe', from: p, knock: 3, up: 1.5, shake: 0.35 }), u = A.gone ? (G.game.time - A.gone) / SPT.fly : 0;
      if (u > 0.5 && u < 1 && !A.land) A.L.forEach((c, i) => { const b = B[i] || (B[i] = { L0: B.L0 || (B.L0 = []) }), p = A.o.clone().lerp(c, u), y = p.y + 4 * (0.7 + 0.1 * Math.hypot(c.x - A.o.x, c.z - A.o.z)) * u * (1 - u); E.downOn(e, tgt, b, p.setY(c.y), 0.7, y, { up: 1.7, arc: true, each: MV.each }, (t) => on(t, c)); });
      if (A.gone && !A.land && A.s >= SPT.go + SPT.fly) {
        A.land = true; if (G.game.time - A.gone < SPT.fly + 0.3) {   // (held still meanwhile, by ice say: they came down without it)
          MV.each(tgt, (t) => { const p = A.L.find((c) => H.inRing(t, c, SPT.r, 1.7) && E.openAt(c, t)); if (p && MV.once(B, t)) on(t, p); });
          for (const p of A.L) { MV.sound('slagLand', p); FX().flash(p.clone().setY(p.y + 0.6), 0xff8030, 16, 0.25, 7); G.combat.zone(p.clone(), SPT.r, SPT.T, 'fire', e.dmg * SPT.dps, { enemy: true, elem: 'fire', tick: 0.5, blW: e.def.name, blA: '溶鉄のしぶき' }); }
        }
      }
      if (A.s > 0.95) MV.end(e);
      return MV.STAND;
    },
    // the club of its arm let down and back behind it, the trunk wound after it, the other hand held out at you; then slung through, low past its knee and up
    pose(e, J, q) {
      const b = q.ph ? 1 : ease(q.w * 1.7), sl = q.ph ? 0.12 + 0.88 * ease(q.k / 0.15) : 0.12 * ease((q.w - 0.84) / 0.16), k = q.ph ? 1 - ease((q.k - 0.46) / 0.44) : ease(q.w * 5), B = b * (1 - sl), tr = q.ph ? 0 : 0.01 * b * sin(q.gt * 36), hy = 1.04 - 0.16 * B + 0.05 * sl;
      q.to(J.hips.position, 'y', hy, k); q.to(J.hips.position, 'z', -0.12 * B + 0.12 * sl, k); q.to(J.hips.rotation, 'x', 0, k); q.to(J.hips.rotation, 'y', -0.34 * B + 0.3 * sl, k); q.to(J.hips.rotation, 'z', 0, k);
      q.to(J.spine.rotation, 'x', 0.72 * B + 0.06 * sl + tr, k); q.to(J.spine.rotation, 'y', -0.5 * B + 0.42 * sl, k); q.to(J.spine.rotation, 'z', 0.2 * B - 0.1 * sl, k);
      q.to(J.head.rotation, 'x', -0.62 * B - 0.1 * sl, k); q.to(J.head.rotation, 'y', 0.62 * B - 0.5 * sl, k); q.to(J.head.rotation, 'z', 0, k);
      foot(q, J.L[0], PL, hy, -0.26 - 0.04 * sl, 0, 0.35 * sl, -0.18, k); foot(q, J.L[1], PL, hy, 0.36, 0, 0, 0.16, k);
      // (the way the club goes: round its shoulder, th from straight down)
      const Rr = J.arms[0], th = lerp(-0.2 - 0.95 * b, 2.2, sl); J.hips.updateMatrix(); J.spine.updateMatrix(); T2.copy(Rr.sh.position).applyMatrix4(J.spine.matrix).applyMatrix4(J.hips.matrix);
      const L = 1.42 - 0.06 * B; armTo(q, J, Rr, PL, T2.x - 0.16 * (1 - sl), Math.max(0.46, T2.y - cos(th) * L), T2.z + sin(th) * L, -1, -0.1, -0.5, -0.25, k);
      armTo(q, J, J.arms[1], PL, lerp(0.62, 0.95, sl), lerp(1.75, 1.0, sl), lerp(1.15, -0.25, sl), 0.9, -0.2, -0.4, 0.3, k);
      if (melt(e)) q.add(melt(e), 'emissiveIntensity', 1.3 * b * k);
    },
    // (iron gathering at the end of the arm, running off it)
    fx(e, q) {
      const h = e.model.J.arms[0].hand; if (q.ph && q.k > 0.2) return;
      if (Math.random() < q.dt * (q.ph ? 90 : 16 + 40 * q.w)) { const p = H.at(h, R(-0.2, 0.2), R(-0.45, 0), R(-0.2, 0.2)); FX().drops.spawn(p.x, p.y, p.z, R(-0.3, 0.3), q.ph ? 2 : 0, R(-0.3, 0.3), 0.7, 0.03, 2.4, 0.8, 0.2, 9.8, 0.3, 0.03); if (Math.random() < 0.6) FX().flameLick(p.x, p.y, p.z, 1.1, 0xff7a30); }
    },
  };
  MV.S.bellows = (pos, w) => G.sfx.make(pos, 1, 0.4 + 0.5 * w, (k) => { k.nz({ buf: 'brown', f: [['bandpass', 170, 0.9, 380 + 260 * w, 0.4]], g: 1, a: 0.22, d: 0.5 }); k.nz({ buf: 'pink', f: [['bandpass', 700, 0.8, 1500 + 900 * w, 0.4]], g: 0.35, a: 0.25, d: 0.4 }); for (let i = 0; i < 2 + 5 * w; i++) k.nz({ t: k.t + 0.2 + R(0, 0.5), f: [['bandpass', k.vr(1600, 0.4), 6]], g: 0.35, d: 0.03 }); });
  MV.S.redhot = (pos) => G.sfx.make(pos, 1.8, 1, (k) => { k.nz({ buf: 'brown', f: [['lowpass', 300, 0.7, 900, 0.5]], g: 1, a: 0.03, d: 1.1 }); k.nz({ buf: 'pink', f: [['bandpass', 800, 0.7, 2600, 0.5]], g: 0.7, a: 0.03, d: 0.9 }); k.tn({ f0: 70, f1: 44, g: 0.8, a: 0.004, d: 0.6 }); for (let i = 0; i < 10; i++) k.nz({ t: k.t + R(0.02, 0.9), f: [['bandpass', k.vr(1500, 0.5), 5]], g: 0.4, d: 0.04 }); });
  // the crust itself warm: a dull red under it (after the body's own colours of the frame are set: enemies.js animate writes them over again in the next)
  const heat = (e, k) => { const m = e.model.M.skin; if (!(m && m.emissive && k > 0)) return; m.emissive.r += 0.013 * k; m.emissive.g += 0.0012 * k; glow(e, m, k); };
  MV.WARM.push(() => picture(globGeo(), hotMat(), 3));
  const TREAD = { gap: 1.25, r: 0.95, T: 3.5, dps: 0.25 };
  MV.B.redhot = {
    speed: 1.2,
    on(e, real, b) { b.p = null; if (real) { MV.sound('redhot', e.centerPos()); G.sfx.monster(e.pos, e.def.sound, e.def.pitch, 1); const f = H.ahead(e); FX().flash(V(e.pos.x + f.x * 1.6, e.pos.y + 0.8, e.pos.z + f.z * 1.6), 0xff7030, 12, 0.4, 9); FX().fireBurst(e.pos, 1.1); FX().smoke(e.centerPos(), 7, 1.1, 0x241c18, 1.6, 1.4); } },
    // (each place it has trodden, once it has gone on from it)
    tick(e, dt, b) {
      const p = e.pos; if (!e.grounded) { b.p = null; return; } if (!b.p) { b.p = p.clone(); return; }
      if (Math.hypot(p.x - b.p.x, p.z - b.p.z) < TREAD.gap) return;
      const y = H.floor(b.p.x, b.p.y, b.p.z); if (y != null) G.combat.zone(V(b.p.x, y, b.p.z), TREAD.r, TREAD.T, 'fire', e.dmg * TREAD.dps, { enemy: true, elem: 'fire', tick: 0.25, blW: e.def.name, blA: '赤熱' });
      b.p.copy(p);
    },
    fx(e, dt, left) {
      const f = c01(left / 0.8), g = e.animT || 0; if (melt(e)) melt(e).emissiveIntensity += (1.7 + 0.35 * sin(g * 3.1)) * f; heat(e, (1 + 0.15 * sin(g * 3.1)) * f);
      if (Math.random() < dt * 22 * f) { const a = R(0, TAU), r = e.radius * R(0.3, 0.8), y = e.pos.y + e.height * R(0.25, 0.85); if (Math.random() < 0.6) FX().add.spawn(e.pos.x + cos(a) * r, y, e.pos.z + sin(a) * r, R(-0.4, 0.4), R(0.8, 2), R(-0.4, 0.4), R(0.6, 1.1), 0.045, 0.012, 1.7, 0.6, 0.16, 0.95, -0.4, 0.5); else FX().flameLick(e.pos.x + cos(a) * r, y, e.pos.z + sin(a) * r, R(0.9, 1.5), 0xff7a30); }
      if (Math.random() < dt * 5 * f) FX().norm.spawn(e.pos.x + R(-0.4, 0.4), e.pos.y + e.height * 0.95, e.pos.z + R(-0.4, 0.4), R(-0.2, 0.2), R(0.8, 1.4), R(-0.2, 0.2), R(1.2, 1.8), 0.35, 1.5, 0.1, 0.085, 0.08, 0.32, -0.3, 0.9);
    },
  };
  const breath = (q) => 0.5 - 0.5 * cos(q.t * 3.2 + q.t * q.t * 0.75);
  const redhot = {
    id: 'redhot', k: 'u', charge: 3, buff: 'redhot', blind: true, col: 0xd8602a, glow: true,
    can: (e, t, toT, d) => (d < 26 && !MV.has(e, 'redhot') ? 1 : null),
    update(e, A) { if (A.on && A.s > 0.78) MV.end(e, 0.3); return MV.STAND; },
    // down on one knee, both fists on the floor, its back going up and down like a bellows, deeper and quicker; then up, the arms flung wide, the head back
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.44) / 0.34) : ease(q.w * 5.5), o = q.ph ? ease(q.k / 0.17) : 0, b = q.ph ? 0 : breath(q) * (0.4 + 0.6 * q.w), w = q.w, tr = q.ph ? 0.012 * sin(q.gt * 45) * (1 - o * 0.5) : 0.006 * w * sin(q.gt * 41), hy = lerp(0.78 + 0.07 * b, 1.1, o);
      q.to(J.hips.position, 'y', hy, k); q.to(J.hips.position, 'z', -0.1 * (1 - o), k); q.to(J.hips.rotation, 'x', 0, k); q.to(J.hips.rotation, 'y', 0, k); q.to(J.hips.rotation, 'z', 0, k);
      q.to(J.spine.rotation, 'x', lerp(1.0 - 0.26 * b, -0.02, o) + tr, k); q.to(J.spine.rotation, 'y', 0, k); q.to(J.spine.rotation, 'z', tr, k);
      q.to(J.head.rotation, 'x', lerp(0.1 - 0.35 * w - 0.15 * b, -0.62, o), k); q.to(J.head.rotation, 'y', 0, k); q.to(J.head.rotation, 'z', 0, k);
      foot(q, J.L[0], PL, hy, lerp(-0.56, -0.2, o), lerp(0.1, 0, o), lerp(0.95, 0, o), -0.16, k); foot(q, J.L[1], PL, hy, lerp(0.36, 0.2, o), 0, 0, 0.2, k);
      for (const A of J.arms) armTo(q, J, A, PL, A.s * lerp(0.6, 1.35, o), lerp(0.3, 1.75, o), lerp(0.95, 0.05, o), A.s * 1, lerp(0.3, -0.3, o), -0.45, A.s * 0.3, k);
      if (!q.ph && melt(e)) q.add(melt(e), 'emissiveIntensity', (0.3 + 2.4 * w) * (0.55 + 0.45 * b) * k);
    },
    fx(e, q) {
      if (q.ph) return; const w = q.w, b = breath(q), s = e._mv, c = e.centerPos(); heat(e, w * w * (0.7 + 0.3 * b));
      if (Math.random() < q.dt * (6 + 44 * w * b)) { const a = R(0, TAU), r = e.radius * R(0.2, 0.9); FX().add.spawn(c.x + cos(a) * r, c.y + R(-0.6, 0.4), c.z + sin(a) * r, R(-0.3, 0.3), R(0.8, 2.2), R(-0.3, 0.3), R(0.6, 1.1), 0.045, 0.012, 1.7, 0.6, 0.16, 0.95, -0.4, 0.5); }
      if (w > 0.35 && Math.random() < q.dt * 16 * w) FX().flameLick(c.x + R(-0.6, 0.6), c.y + R(-0.5, 0.5), c.z + R(-0.6, 0.6), R(0.8, 1.6), 0xff7a30);
      if (Math.random() < q.dt * (3 + 9 * w)) FX().norm.spawn(c.x + R(-0.5, 0.5), c.y + 0.4, c.z + R(-0.5, 0.5), R(-0.2, 0.2), R(0.7, 1.4), R(-0.2, 0.2), R(1.1, 1.8), 0.4, 1.7, 0.11, 0.095, 0.09, 0.36, -0.3, 0.9);
      if (b > 0.5 && !(s.sndT > q.gt)) { s.sndT = q.gt + 0.7; MV.S.bellows(c, w); }
    },
    broke(e, m) { MV.scatter(e, m); FX().steam(e.centerPos(), 10, 1.2); },
  };
  MV.set('ff_slag', [MV.old('slagslam'), spatter, redhot]);

  // ================================================================ the ice warden: its line of spikes; both fists driven down at its sides; a storm of snow about it
  const PI_ = { L1: 0.54, L2: 0.5, ank: 0.11, T: 0.95, A1: 0.66, A2: 0.68, gripY: 0.2 };
  const FS = { r: 3.8, W: 1.0 }, COLD = 0x9ac8e8;
  MV.S.iceFists = (pos) => G.sfx.make(pos, 1.6, 1, (k) => { k.tn({ f0: 104, f1: 34, g: 1, a: 0.001, d: 0.42 }); k.nz({ buf: 'brown', f: [['lowpass', 380]], g: 1, a: 0.001, d: 0.45 }); k.nz({ f: [['bandpass', 2300, 1.4, 900, 0.1]], g: 0.9, a: 0.001, d: 0.1 }); for (let i = 0; i < 12; i++) k.nz({ t: k.t + 0.02 + i * R(0.02, 0.06), f: [['bandpass', k.vr(3400, 0.45), 7]], g: 0.4 * (1 - i / 14), d: 0.035 }); for (let i = 0; i < 4; i++) k.tn({ t: k.t + 0.05 + i * 0.07, type: 'triangle', f0: k.vr(2700, 0.3), g: 0.06, a: 0.001, d: 0.18 }); });
  const SNOW = [0.74, 0.79, 0.84];
  const frostMesh = frontMesh(FS.r + 0.2, col3(0.05, 0.06, 0.07), col3(0.86, 0.91, 0.95), 0.62, () => wallMat(1, col3(...SNOW), 14, 1.2));
  MV.WARM.push(frostMesh);
  // ice driven up out of the floor, leaning away from what struck it: P: [x, y, z, which way it leans, how far, height, width, when] ...
  let iceG = null, iceM = null; const ICE_N = 60, iM = new THREE.Matrix4(), iS = V(), iP = V(), iAx = V();
  const iceMesh = () => {
    if (!iceG) { iceG = new THREE.CylinderGeometry(0.05, 1, 1, 6, 3); iceG.translate(0, 0.5, 0); const q = iceG.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i), k = y > 0.3 && y < 0.7 ? 1.18 : 1, a = Math.atan2(q.getZ(i), q.getX(i)), j = 1 + 0.16 * sin(a * 3 + y * 5); q.setX(i, q.getX(i) * k * j + 0.18 * y * y); q.setZ(i, q.getZ(i) * k * j); } iceG = iceG.toNonIndexed(); iceG.computeVertexNormals(); }
    if (!iceM) iceM = new THREE.MeshStandardMaterial({ color: 0x7fa9c8, emissive: 0x0a1822, roughness: 0.16, metalness: 0, flatShading: true, transparent: true, opacity: 0.93 });
    const m = new THREE.InstancedMesh(iceG, iceM, ICE_N); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; return m;
  };
  MV.WARM.push(() => { const m = iceMesh(); m.count = 1; m.setMatrixAt(0, iM.makeScale(0.05, 0.05, 0.05)); return m; });
  const iceUp = (P, dur) => out('ice', iceMesh, function (dt, t) {
    let n = 0; for (const [x, y, z, a, l, h, w, d] of P) { const u = t - d; if (u < 0 || n >= ICE_N) continue; const k = Math.min(1, u / 0.07) * (u > dur ? 1 - (u - dur) / 0.35 : 1); if (k <= 0) continue; QA.setFromAxisAngle(iAx.set(cos(a), 0, -sin(a)), l); QB.setFromAxisAngle(UP, a * 7); this.g.setMatrixAt(n++, iM.compose(iP.set(x, y - 0.04 - (1 - k) * h * 0.4, z), QA.multiply(QB), iS.set(w, h * k, w))); }
    this.g.count = n; this.g.instanceMatrix.needsUpdate = true; return t < dur + 1;
  });
  // cold running out over the floor: the floor whitened as it goes, a low bank of it at the front, a ridge of small ice pushed up where it stops
  MV.V.frostWave = (c, r, T) => {
    const o = out('frost', frostMesh, function (dt, t) {
      const k = Math.min(1, t / T), u = r * (1 - (1 - k) * (1 - k)), a = t < T ? 1 : c01(1 - (t - T) / 0.9); frontOf(this, r, u, a, 0.55, 0.75 * a * Math.min(1, u)); if (k >= 1) return a > 0;
      let n = dt * (90 / T) * 0.55; while (n > 0) { if (Math.random() < n) { const an = R(0, TAU), ox = cos(an), oz = sin(an), v = r / T * 0.22; FX().norm.spawn(c.x + ox * u, c.y + 0.15, c.z + oz * u, ox * v, R(0.1, 0.7), oz * v, R(0.9, 1.5), 0.45, R(1.4, 2.1), 0.8, 0.85, 0.9, 0.2, 0.02, 2.4); FX().drops.spawn(c.x + ox * u, c.y + 0.1, c.z + oz * u, ox * v * R(0.6, 1.4), R(1, 3.2), oz * v * R(0.6, 1.4), R(0.35, 0.6), R(0.008, 0.016), 0.88, 0.92, 0.96, 9.8, 0.5, 0.016); } n -= 1; }
      return true;
    });
    o.g.position.copy(c); o.step(0, 0); FX().flash(V(c.x, c.y + 0.35, c.z), 0xd8e8f4, 7, 0.22, 6);
    const P = []; for (let i = 0; i < ICE_N; i++) { const a = (i + R(-0.4, 0.4)) / ICE_N * TAU, d = r * R(0.88, 1), h = R(0.12, 0.36); P.push([c.x + sin(a) * d, c.y, c.z + cos(a) * d, a, R(0.15, 0.6), h, h * R(0.16, 0.26), T * R(0.8, 1.05)]); } iceUp(P, 0.9);
  };
  MV.V.iceFists = (a, b) => { for (const p of [a, b]) { FX().iceBurst(p.clone().setY(p.y + 0.15), 20, 5.5, 1.5); FX().decal(V(p.x, p.y + 0.02, p.z), V(0, 1, 0), 'crack', 1.7, true); const P = []; for (let i = 0; i < 15; i++) { const an = i * 2.4 + R(-0.3, 0.3), d = R(0.38, 0.85), h = R(0.35, 0.85) * (1.25 - d * 0.7); P.push([p.x + sin(an) * d, p.y, p.z + cos(an) * d, an, R(0.3, 0.75), h, h * R(0.13, 0.22), R(0, 0.05)]); } iceUp(P, 1.0); } };
  const fists = {
    id: 'fists', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < FS.r - 0.2 && lvl(toT, 1.6) ? FS.W : null),
    begin(e, A) { A.p = H.onFloor(e.pos); H.ring(A, A.p, FS.r, A.wind, COLD); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 1.1, 0.8); },
    update(e, A, dt, tgt) {
      if (!A.on) return MV.STAND;
      if (!A.gone) {
        A.gone = true; const c = A.p, f = H.ahead(e), P = [-1, 1].map((s) => V(c.x + f.x * 0.42 + f.z * s * 0.75, c.y, c.z + f.z * 0.42 - f.x * s * 0.75));
        MV.show('frostWave', c, FS.r, 0.16); MV.show('iceFists', P[0], P[1]); MV.sound('iceFists', c);
        MV.each(tgt, (t) => { if (H.inRing(t, c, FS.r) && !H.over(t, c.y) && E.reaches(e, t)) H.hit(e, t, 1.1, { src: 'aoe', from: c, knock: 7, up: 3, shake: 0.6 }); });
      }
      if (A.s > 0.95) MV.end(e);
      return MV.STAND;
    },
    // the arms opened wide and high, the breast bare between them, held there trembling; then both down at once on either side, the whole of it dropping after them
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.46) / 0.42) : ease(q.w * 5), hit = q.ph ? 1 : ease((q.w - 0.88) / 0.12), up = (q.ph ? 1 : ease(q.w * 1.9)) * (1 - hit), tr = q.ph ? 0.035 * Math.exp(-q.k * 9) * sin(q.k * 62) : 0.009 * up * sin(q.gt * 38), hy = lerp(1.04 + 0.05 * up, 0.72, hit);
      q.to(J.hips.position, 'y', hy, k); q.to(J.hips.position, 'z', -0.06 * up + 0.06 * hit, k); for (const ax of ['x', 'y', 'z']) q.to(J.hips.rotation, ax, 0, k);
      q.to(J.spine.rotation, 'x', lerp(0.42 - 0.56 * up, 0.86, hit) + tr, k); q.to(J.spine.rotation, 'y', 0, k); q.to(J.spine.rotation, 'z', 0, k);
      q.to(J.head.rotation, 'x', lerp(-0.3 + 0.32 * up, -0.72, hit), k); q.to(J.head.rotation, 'y', 0, k); q.to(J.head.rotation, 'z', 0, k);
      foot(q, J.L[0], PI_, hy, -0.12, 0, 0, -0.12 - 0.2 * hit, k); foot(q, J.L[1], PI_, hy, 0.1, 0, 0, 0.12 + 0.2 * hit, k);
      for (const A of J.arms) { const s = A.s; armTo(q, J, A, PI_, s * lerp(0.75 + 0.55 * up, 0.86, hit), lerp(1.1 + 1.95 * up, 0.24, hit) + tr * 3, lerp(0.3 - 0.35 * up, 0.44, hit), s * 0.9, lerp(-0.2, 0.5, hit), -0.6, s * 0.3, k); }
    },
    fx(e, q) { if (q.ph || q.w < 0.15) return; for (const A of e.model.J.arms) if (Math.random() < q.dt * (8 + 26 * q.w)) { const p = H.at(A.hand, R(-0.2, 0.2), R(-0.3, 0.1), R(-0.2, 0.2)); FX().norm.spawn(p.x, p.y, p.z, R(-0.2, 0.2), R(-0.9, -0.3), R(-0.2, 0.2), R(0.45, 0.75), 0.25, 0.9, 0.8, 0.85, 0.9, 0.15, 0.5, 1.4); } },
  };
  // the storm: the reach of it on the floor (held from frame to frame on each screen), the cold off it, the snow driven round
  const BZ = { r: 4, iv: 0.5, dps: 0.25 };
  const chillFloor = (e, r, a) => { let h = e._chill; if (!h || h.dead || h.dur !== Infinity) h = e._chill = G.vfx.area(e.pos.clone(), r, 'frost', Infinity, { follow: e, lease: 0.25, fadeIn: 0.3, alpha: a }); h.touch(); h.r = r; h.a0 = a; };
  MV.S.coldUp = (pos, w) => G.sfx.make(pos, 1.3, 0.3 + 0.6 * w, (k) => { k.nz({ buf: 'pink', f: [['bandpass', 420 + 200 * w, 2.4, 900 + 700 * w, 0.8]], g: 0.8, a: 0.4, d: 0.7 }); k.nz({ f: [['bandpass', 2600, 3, 3600, 0.8]], g: 0.16 + 0.2 * w, a: 0.4, d: 0.6 }); for (let i = 0; i < 2 + 4 * w; i++) k.nz({ t: k.t + R(0.1, 1), f: [['bandpass', k.vr(3600, 0.3), 9]], g: 0.25, d: 0.03 }); });
  MV.S.blizzard = (pos) => G.sfx.make(pos, 2, 1, (k) => { k.nz({ buf: 'pink', f: [['bandpass', 340, 1.1, 1500, 0.45]], g: 1, a: 0.06, d: 1.5 }); k.nz({ f: [['bandpass', 1900, 1.6, 4200, 0.5]], g: 0.4, a: 0.08, d: 1.2 }); k.nz({ buf: 'brown', f: [['lowpass', 260]], g: 0.9, a: 0.01, d: 0.7 }); });
  const stormMesh = () => { const g = new THREE.Group(); g.add(picture(TUBE, wallMat(1, col3(...SNOW), 9, 3.1), 7), picture(TUBE, wallMat(1, col3(...SNOW), 16, 3.4), 8)); return g; };
  MV.WARM.push(stormMesh);
  // the snow driven round it: a bank close about it and the edge of the storm itself (r how far out, h how high, a how thick)
  const storm = (e, r, h, a, r2, h2, a2) => {
    const g = MV.on(e, 'storm', e.model.group, (o) => o.add(stormMesh())), [m, n] = g.children[0].children; upright(g, e.pos);
    m.scale.set(r, h, r); m.material.uniforms.uA.value = a; n.visible = a2 > 0.01; if (n.visible) { n.scale.set(r2, h2, r2); n.material.uniforms.uA.value = a2; }
  };
  MV.B.blizzard = {
    on(e, real, b) { b.n = BZ.iv; if (real) { MV.sound('blizzard', e.centerPos()); G.sfx.monster(e.pos, e.def.sound, e.def.pitch, 1); MV.show('frostWave', H.onFloor(e.pos), BZ.r, 0.3); } },
    tick(e, dt, b) {
      if (e.st.frozen > 0) return; b.n -= dt; if (b.n > 0) return; b.n += BZ.iv;
      MV.each(e.target(), (t) => { const y = t.pos.y - e.pos.y; if (Math.hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z) > BZ.r || y > 3 || y < -1.8 || !H.sees(e.centerPos(), V(t.pos.x, t.pos.y + 0.9, t.pos.z))) return; as(e, 'blizzard', () => H.hit(e, t, BZ.dps * BZ.iv, { src: 'aoe', slow: 0.8 })); });
    },
    fx(e, dt, left) {
      const f = c01(left / 0.7), y0 = e.pos.y, g = e.animT || 0; chillFloor(e, BZ.r, 0.55 * f); storm(e, 1.7, 3.0, 0.6 * f, BZ.r * 0.97, 1.7, 0.66 * f);
      // (driven round it: flakes, quick and low at the edge, higher near it; banks of it dragged after; now and then the wind heard)
      let n = dt * 150 * f; while (n > 0) { if (Math.random() < n) { const a = R(0, TAU), r = BZ.r * Math.sqrt(R(0.12, 1)), v = R(5, 8.5), h = R(0.08, 2.9) * (1.15 - 0.55 * r / BZ.r); FX().drops.spawn(e.pos.x + cos(a) * r, y0 + h, e.pos.z + sin(a) * r, -sin(a) * v, R(-0.6, 0.6), cos(a) * v, R(0.22, 0.4), R(0.012, 0.022), 0.93, 0.95, 0.98, 0, 0.1, 0.022); } n -= 1; }
      n = dt * 26 * f; while (n > 0) { if (Math.random() < n) { const a = R(0, TAU), r = BZ.r * R(0.35, 0.95), v = R(2.6, 4.2); FX().norm.spawn(e.pos.x + cos(a) * r, y0 + R(0.15, 1.1), e.pos.z + sin(a) * r, -sin(a) * v, R(0, 0.3), cos(a) * v, R(0.7, 1.1), 0.7, 1.9, 0.82, 0.86, 0.91, 0.2, 0, 0.7); } n -= 1; }
      const s = e._mv; if (!(s.bzT > g)) { s.bzT = g + 1.05; MV.S.coldUp(e.centerPos(), 0.45 * f); }
    },
  };
  const blizzard = {
    id: 'blizzard', k: 'u', charge: 3.5, buff: 'blizzard', blind: true, col: 0xd8e4ec,
    can: (e, t, toT, d) => (d < 20 && !MV.has(e, 'blizzard') ? 1 : null),
    update(e, A) { if (A.on && A.s > 0.72) MV.end(e, 0.3); return MV.STAND; },
    // it closes on itself: the arms crossed over its breast, the head sunk between them, lower and lower, shuddering; then it flings itself open and the wind goes out of it
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.42) / 0.3) : ease(q.w * 5), o = q.ph ? ease(q.k / 0.13) : 0, w = q.w, tr = q.ph ? 0 : 0.013 * w * sin(q.gt * 46), hy = lerp(1.0 - 0.2 * w, 1.1, o);
      q.to(J.hips.position, 'y', hy, k); q.to(J.hips.position, 'z', 0, k); for (const ax of ['x', 'y', 'z']) q.to(J.hips.rotation, ax, 0, k);
      q.to(J.spine.rotation, 'x', lerp(0.52 + 0.2 * w, -0.12, o) + tr, k); q.to(J.spine.rotation, 'y', tr * 0.7, k); q.to(J.spine.rotation, 'z', tr, k);
      q.to(J.head.rotation, 'x', lerp(0.12 + 0.24 * w, -0.5, o), k); q.to(J.head.rotation, 'y', 0, k); q.to(J.head.rotation, 'z', 0, k);
      foot(q, J.L[0], PI_, hy, -0.1, 0, 0, -0.14, k); foot(q, J.L[1], PI_, hy, 0.14, 0, 0, 0.14, k);
      for (const A of J.arms) {
        const s = A.s; if (o <= 0) { arm(q, A, PI_, -s * 0.24 + tr, PI_.T * (s > 0 ? 0.74 : 0.6), s > 0 ? 0.62 : 0.52, s * 1, -0.5, 0.15, s * 0.6, k); continue; }
        HB.toSpine(J, T1.set(s * 1.28, 1.0, -0.3)); T2.set(-s * 0.24, PI_.T * 0.67, 0.6).lerp(T1, o); T2.z += 0.5 * sin(o * Math.PI); arm(q, A, PI_, T2.x, T2.y, T2.z, s * 1, -0.2, -0.2, s * lerp(0.6, -0.4, o), k);
      }
    },
    // (cold air standing up off the floor at its feet, wider and higher; the floor whitening out as far as the storm will reach; its breath)
    fx(e, q) {
      if (q.ph) return; const w = q.w, s = e._mv, y = e.pos.y; chillFloor(e, lerp(0.8, BZ.r, ease(w)), 0.2 + 0.35 * w); storm(e, lerp(0.9, 1.5, w), lerp(0.5, 2.7, ease(w * 1.1)), 0.3 + 0.5 * w, 0, 0, 0);
      let n = q.dt * (20 + 46 * w); while (n > 0) { if (Math.random() < n) { const a = R(0, TAU), r = lerp(0.6, 1.7, w) * Math.sqrt(R(0.1, 1)), v = 0.6 + 1.1 * w; FX().norm.spawn(e.pos.x + cos(a) * r, y + R(0.02, 0.3), e.pos.z + sin(a) * r, -sin(a) * v, R(0.35, 0.8) * (0.7 + 1.5 * w), cos(a) * v, R(0.9, 1.5), 0.4, 1.3 + 0.5 * w, 0.84, 0.88, 0.92, 0.17 + 0.08 * w, -0.05, 0.9); } n -= 1; }
      if (w > 0.4 && Math.random() < q.dt * 60 * w) { const a = R(0, TAU), r = R(0.8, 2.2), v = 1.5 + 3 * w; FX().drops.spawn(e.pos.x + cos(a) * r, y + R(0.1, 2.4), e.pos.z + sin(a) * r, -sin(a) * v, R(0, 0.8), cos(a) * v, R(0.3, 0.5), R(0.011, 0.02), 0.93, 0.95, 0.98, 0, 0.2, 0.03); }
      if (!(s.sndT > q.gt)) { s.sndT = q.gt + 0.75; MV.S.coldUp(e.pos, w); }
    },
    broke(e, m) { MV.scatter(e, m); FX().iceBurst(e.centerPos(), 16, 4, 1.4); },
  };
  // (the spikes run out along the lane by themselves: they are up, and hurt, whatever is done to it by then)
  G.FieldFoes.K.shardline.away = (A) => !!A.done && !A.hit;
  MV.set('ff_icewarden', [MV.old('shardline'), fists, blizzard]);

  // ================================================================ the cursed knight: its push, its wheel; the shield thrown away - both hands on the sword, quicker, nothing before it any more
  const PK = { L1: 0.45, L2: 0.44, ank: 0.08, T: 0.52, A1: 0.33, A2: 0.29, gripY: 0.105 }, K_Y = 1.03;
  const slitOf = (e) => { if (e._slit === undefined) { const h = e.model.J.head.children.find((m) => m.material && m.material.emissiveIntensity > 2); e._slit = h ? h.material : null; e._slit0 = h ? h.material.emissiveIntensity : 0; } return e._slit; };
  MV.S.shieldOff = (pos) => G.sfx.make(pos, 0.8, 0.9, (k) => { k.nz({ buf: 'brown', f: [['bandpass', 300, 0.8, 700, 0.2]], g: 0.9, a: 0.05, d: 0.25 }); for (let i = 0; i < 5; i++) k.nz({ t: k.t + i * 0.03, f: [['bandpass', k.vr(2500, 0.3), 8]], g: 0.35, d: 0.03 }); });
  const clang = (pos, v) => G.sfx.make(pos, 1.5, v, (k) => { for (const [f, g, d] of [[338, 0.4, 0.7], [527, 0.34, 0.6], [893, 0.26, 0.5], [1420, 0.2, 0.36], [2260, 0.12, 0.24]]) k.tn({ type: 'triangle', f0: k.vr(f, 0.03), f1: f * 0.985, g, a: 0.001, d }); k.nz({ f: [['bandpass', 1700, 0.9, 800, 0.06]], g: 1, a: 0.001, d: 0.07 }); k.nz({ buf: 'brown', f: [['lowpass', 360]], g: 0.9, a: 0.001, d: 0.18 }); });
  const mist = (p, k, v) => Math.random() < 0.4 ? FX().add.spawn(p.x, p.y, p.z, R(-0.12, 0.12), R(0.2, 0.6) * v, R(-0.12, 0.12), R(0.6, 1.0), 0.1, 0.36 + 0.22 * k, 0.32 + 0.24 * k, 0.012, 0.01, 0.6, -0.1, 0.9) : FX().norm.spawn(p.x, p.y, p.z, R(-0.12, 0.12), R(0.2, 0.6) * v, R(-0.12, 0.12), R(0.7, 1.2), 0.08 + 0.05 * k, 0.4 + 0.28 * k, 0.55, 0.026, 0.022, 0.34 + 0.18 * k, -0.1, 0.9);
  // the gaps of its armour: the throat, under the arms, the waist, behind the knees
  const GAPS = [['spine', 0, 0.53, 0.06], ['spine', -0.2, 0.36, 0.06], ['spine', 0.2, 0.36, 0.06], ['spine', -0.1, 0.0, 0.13], ['spine', 0.1, 0.0, 0.13], ['spine', 0, 0.3, -0.16], ['hips', -0.12, -0.2, 0.1], ['hips', 0.12, -0.2, 0.1], ['head', 0.03, 0.17, 0.12]];
  const seep = (e, k, v) => { const [j, x, y, z] = GAPS[(Math.random() * GAPS.length) | 0]; mist(H.at(e.model.J[j], x + R(-0.03, 0.03), y, z), k, v); };
  // the shield out of its hand: a short way through the air to its left, down on its back, rocking to rest; there for as long as the knight stands
  const castOff = (e, sh) => {
    sh.updateWorldMatrix(true, false); const p0 = V(), q0 = new THREE.Quaternion(), s0 = V(); sh.matrixWorld.decompose(p0, q0, s0);
    const f = H.ahead(e), l = V(f.z, 0, -f.x), d = H.flat(l.x + f.x * 0.25, l.z + f.z * 0.25), D = Math.min(1.5, Math.max(0.3, H.reach(H.onFloor(e.pos), d, 2.2, 0.6) - 0.7)), x = p0.x + d.x * D, z = p0.z + d.z * D, y = H.floor(x, e.pos.y, z), Tf = 0.46, ga = 12;
    let lo = 9; for (const m of sh.children) if (m.geometry && m.geometry.name !== 'grip') { m.geometry.computeBoundingBox(); lo = Math.min(lo, m.geometry.boundingBox.min.z); }
    const y1 = y == null ? p0.y - 14 : y + 0.012 - (lo > 8 ? 0 : lo) * s0.x, vy = (y1 - p0.y) / Tf + 0.5 * ga * Tf, a = e.yaw + 1.9, by = V(sin(a), 0, cos(a)), bz = V(0, 1, 0), bx = V().crossVectors(by, bz), q1 = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(bx, by, bz)), ax = V(); let rung = 0, gone = 0;
    const o = out('shield', () => new THREE.Group(), function (dt, t) {
      const g = this.g, u = Math.min(1, t / Tf), w = t - Tf;
      g.position.set(lerp(p0.x, x, u), w < 0 ? p0.y + vy * t - 0.5 * ga * t * t : y1, lerp(p0.z, z, u)); g.quaternion.copy(q0).slerp(q1, ease(u));
      if (w >= 0) {
        if (y == null) return false;
        const tl = 0.3 * Math.exp(-w * 4.2) * Math.abs(sin(w * 11)); if (tl > 0.002) { ax.set(cos(a + w * 2.6), 0, sin(a + w * 2.6)); g.quaternion.premultiply(QA.setFromAxisAngle(ax, tl)); g.position.y += tl * 0.34 * s0.x; }
        if (!rung) { rung = 1; clang(g.position, 0.9); FX().dust(g.position, V(0, 0.4, 0), 0x6a6056, 7); FX().sparks(g.position, V(0, 0.5, 0), 6, 0xffb070, 3); } else if (rung === 1 && w > 0.285) { rung = 2; clang(g.position, 0.4); } else if (rung === 2 && w > 0.57) { rung = 3; clang(g.position, 0.18); }
      }
      if (e.removed) return false;
      if (!e.alive || e.dying) { gone += dt; g.position.y -= ease(gone / 0.7) * 0.3; }
      return gone < 0.7;
    });
    o.g.clear(); for (const m of sh.children) { const c = new THREE.Mesh(m.geometry, m.material); c.position.copy(m.position); c.quaternion.copy(m.quaternion); c.scale.copy(m.scale); c.castShadow = c.receiveShadow = true; o.g.add(c); }
    o.g.position.copy(p0); o.g.quaternion.copy(q0); o.g.scale.copy(s0); return o;
  };
  MV.B.bare = {
    T: Infinity, speed: 1.3, cd: 0.7,
    on(e, real, b) {
      b.def = e.def; e.def = Object.assign({}, e.def, { frontArmor: 0 }); e._bare = { t: 0, a: 0, sq: 0, sp: 0 };
      const sh = toolOf(e, 'shield'); if (sh) { castOff(e, sh); sh.visible = false; }
      if (real) { MV.sound('shieldOff', e.centerPos()); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 1.25, 1); }
    },
    off(e, real, b) { e._bare = null; const m = slitOf(e); if (m) m.emissiveIntensity = e._slit0; if (!e.alive) return; if (b.def) e.def = b.def; const sh = toolOf(e, 'shield'); if (sh) sh.visible = true; },
    fx(e, dt) { const m = slitOf(e); if (m) m.emissiveIntensity = e._slit0 + 1.5 + 0.5 * sin((e.animT || 0) * 5); if (Math.random() < dt * (e.mv > 0.4 ? 30 : 22)) seep(e, 0.4, 1.2); },
  };
  // how it carries the sword then: in both hands, at its right shoulder; across before it, one hand on the blade, where it used to push behind the shield; in the
  // wheel the free arm goes out behind it. (On every screen, held in ice too: after the body's own standing, whatever draws it)
  const RAW = { add: (o, ax, v) => { o[ax] += v; }, to: (o, ax, v, k) => { o[ax] += (v - o[ax]) * (k === undefined ? 1 : k); } };
  const bladeAt = (J, g) => { T1.set(0, -1, 0).applyQuaternion(g.quaternion).applyQuaternion(J.spine.quaternion).applyQuaternion(J.hips.quaternion); return T1.y; };
  const D1 = V(), D2 = V(), F1 = V(), F2 = V();
  const twoHands = (e, b, dt) => {
    const J = e.model.J, sw = toolOf(e, 'blade'); if (!sw) return;
    b.t += dt; const a = ease((b.t - 0.3) / 0.34); if (a <= 0) return;
    // (which of its two blows the body is in, read off the body itself: only the push moves its hips forward, only the wheel levels the blade)
    const mv = e.mv || 0, wk = e.walk || 0, sq = c01(J.hips.position.z / 0.04), lv = e._mv && e._mv.i ? 0 : c01((bladeAt(J, sw) + 0.45) / 0.32) * (1 - sq), g = a * (1 - lv);
    RAW.add(J.spine.rotation, 'x', (0.1 + 0.08 * mv) * g * (1 - sq)); RAW.add(J.spine.rotation, 'y', 0.16 * g * (1 - sq)); RAW.add(J.head.rotation, 'x', -0.08 * g * (1 - sq));
    const bob = 0.025 * sin(wk * 2) * mv, y = K_Y + J.hips.position.y - 0.92;
    D1.set(-0.16, 0.92, -0.38 + 0.05 * sin(wk) * mv); D2.set(1, 0.1, 0.1); F1.set(0, 0.35, 0.93); F2.set(0, 0.2, 1);
    tool(RAW, J, sw, lerp(-0.2, -0.3, sq), y + lerp(PK.T * 0.56 + bob, PK.T * 0.42, sq), lerp(0.27, 0.44, sq), D1.lerp(D2, sq).normalize(), F1.lerp(F2, sq), g);
    if (g > 0) grip(RAW, J.arms[0], PK, 0, -0.75, -0.35, -0.5, 1);
    // the left hand: on the haft under the right (or out along the blade); let go of it as the blade goes round
    const s = lerp(0.098, 0.6, sq), A = J.arms[1], hx = TP.x + TD.x * (sq > 0.02 ? s : -0.098), hyy = TP.y + TD.y * (sq > 0.02 ? s : -0.098), hz = TP.z + TD.z * (sq > 0.02 ? s : -0.098);
    HB.toSpine(J, T1.set(0.62, y + PK.T * 0.62, -0.22)); T1.lerp(T2.set(hx, hyy, hz), 1 - lv); arm(RAW, A, PK, T1.x, T1.y, T1.z, 0.9, -0.35, -0.25, 0, a, TD);
  };
  const an0 = EP.animate;
  EP.animate = function (dt) { an0.call(this, dt); const b = this._bare; if (b && this.alive && !this.dying && !this.getUp && !this.dyingVisual && this.state !== 'undying' && this.state !== 'spawn') twoHands(this, b, this.st.frozen > 0 ? 0 : dt); };
  const dropshield = {
    id: 'dropshield', k: 'u', charge: 3, buff: 'bare', col: 0x6a1414,
    can: (e, t, toT, d) => (d < 22 && !MV.has(e, 'bare') ? 1 : null),
    update(e, A) { if (A.on && A.s > 0.66) MV.end(e, 0.2); return MV.STAND; },
    // the shield sinks to its side as if it had grown too heavy, the point of the sword to the floor, the head bowed, the shoulders going up and down; then it looks up,
    // and with one sweep of the arm the shield is gone
    pose(e, J, q) {
      const k = q.ph ? 1 - ease((q.k - 0.34) / 0.3) : ease(q.w * 4.5), o = q.ph ? ease(q.k / 0.13) : 0, w = q.w, b = q.ph ? 0 : 0.5 - 0.5 * cos(q.t * 3.4 + q.t * q.t * 0.7), up = ease((w - 0.72) / 0.24) * (1 - o), tr = q.ph ? 0 : 0.008 * w * w * sin(q.gt * 43), hy = lerp(0.88 + 0.015 * b, 0.86, o), sw = toolOf(e, 'blade'), sh = toolOf(e, 'shield');
      q.to(J.hips.position, 'y', hy, k); q.to(J.hips.position, 'z', 0, k); q.to(J.hips.rotation, 'x', 0, k); q.to(J.hips.rotation, 'y', lerp(0.12, 0.3, o), k); q.to(J.hips.rotation, 'z', 0, k);
      q.to(J.spine.rotation, 'x', lerp(0.42 - 0.1 * b * (0.4 + 0.6 * w) - 0.18 * up, -0.1, o) + tr, k); q.to(J.spine.rotation, 'y', lerp(0, 0.35, o), k); q.to(J.spine.rotation, 'z', lerp(-0.07, 0.04, o) + tr, k);
      q.to(J.head.rotation, 'x', lerp(0.42 - 0.75 * up, -0.38, o), k); q.to(J.head.rotation, 'y', lerp(-0.1, -0.45, o), k); q.to(J.head.rotation, 'z', 0, k);
      foot(q, J.L[0], PK, hy, -0.16, 0, 0, -0.1, k); foot(q, J.L[1], PK, hy, 0.18, 0, 0, 0.12, k);
      const y = hy + 0.11, A = J.arms[1];
      if (!q.ph && sh) { tool(q, J, sh, 0.42, y - 0.2 + 0.02 * b, 0.1, T1.set(0.1, -1, 0.12), T2.set(1, 0, 0.35), k); grip(q, A, PK, 0, 1, -0.3, -0.2, k); }
      else { HB.toSpine(J, T1.set(lerp(0.42, 0.82, o), y + lerp(-0.2, 0.62, o), lerp(0.12, 0.02, o))); arm(q, A, PK, T1.x, T1.y, T1.z, 0.8, -0.6, -0.1, 0, k); }
      if (sw) { tool(q, J, sw, lerp(-0.33, -0.5, o), y + lerp(-0.12, 0.05, o), lerp(0.22, 0.12, o), T1.set(lerp(-0.18, -0.75, o), lerp(-0.7, -0.35, o), lerp(0.66, 0.5, o)), T2.set(0, lerp(0, 0.5, o), 1), k); grip(q, J.arms[0], PK, 0, -0.7, -0.3, -0.6, k); }
      const m = slitOf(e); if (m && !q.ph) q.add(m, 'emissiveIntensity', 2.4 * w * w);
    },
    fx(e, q) {
      if (q.ph) { if (q.k < 0.25 && Math.random() < q.dt * 130) seep(e, 1, 3); return; }
      const w = q.w, s = e._mv; let n = q.dt * (12 + 90 * w * w); while (n > 0) { if (Math.random() < n) seep(e, w, 1 + w); n -= 1; }
      if (!(s.sndT > q.gt)) { s.sndT = q.gt + 0.95 - 0.35 * w; G.sfx.make(e.centerPos(), 0.9, 0.35 + 0.4 * w, (k) => { k.nz({ buf: 'pink', f: [['bandpass', 480, 1.6, 260, 0.5]], g: 0.8, a: 0.12, d: 0.5 }); for (let i = 0; i < 4; i++) k.nz({ t: k.t + 0.05 + i * R(0.04, 0.1), f: [['bandpass', k.vr(2300, 0.3), 8]], g: 0.25, d: 0.025 }); }); }   // (its breath in the helm, the plates of it stirring)
    },
    broke(e, m) { MV.scatter(e, m); G.sfx.chain(0.35, 0.7); },
  };
  // (with no shield the same push is made with the sword: the word for what struck you is not the shield's any more)
  const push = MV.old('shieldpush'); push.begin = (e) => { if (MV.has(e, 'bare')) e._mv.mid = 'ram'; };
  MV.set('ff_knight', [push, MV.old('wheel'), dropshield]);
})();
