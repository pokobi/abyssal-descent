'use strict';
// レールガン (sk_rail) and 投網 (sk_net): what each does as it goes off (abilities.js castSkill asks A.railShot, A.netThrow), its way of being
// set off (skillcast.js SC.T), the arms and what they hold (castanim_hold.js CH.move, castanim.js CA.move), what is seen of it in the
// world (G.vfx.railShot, G.vfx.netCast: coop/fxsync.js replays these by name on the other screens) and its sounds.
(function () {
  const SC = G.SkillCast, CH = G.CastHold, CA = G.CastAnim, KIT = CA.KIT, A = G.abilities, C = G.combat, U = G.U, V = U.V, VX = G.vfx;
  const { gather, mk, quiet } = CH;
  const P = () => G.player;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const UP = new THREE.Vector3(0, 1, 0);

  // ---------------- what is seen in the world: a list of its own (as the block at the end of vfx.js), run and cleared with VX ----------------
  // each: { update(dt) => does it go on, dispose() }
  const live = [];
  const put = (o) => { if (G.scene) G.scene.add(o); return o; };
  const drop = (o) => { if (o && o.parent) o.parent.remove(o); };
  const vu0 = VX.update, vc0 = VX.clear, vl0 = VX.liveCount;
  VX.update = function (dt) {
    vu0.apply(VX, arguments);
    for (let i = live.length - 1; i >= 0; i--) { const e = live[i]; let ok = false; try { ok = e.update(dt); } catch (err) { console.error(err); } if (!ok) { e.dispose(); live.splice(i, 1); } }
  };
  VX.clear = function () { vc0.apply(VX, arguments); for (const e of live) e.dispose(); live.length = 0; };
  VX.liveCount = () => vl0() + live.length;
  // (a sample of each material of the world's, made with the area's shaders: skillcast.js SC.kitObj, asked for by warmup.js)
  const samples = [];
  const kit0 = SC.kitObj;
  SC.kitObj = function () { const g = kit0.apply(SC, arguments); for (const f of samples) { try { const o = f(); if (o) { o.traverse((m) => { m.frustumCulled = false; }); g.add(o); } } catch (e) { console.warn('kit skillnew_b', e); } } return g; };

  // where a point of something held in the hands is seen, put out into the world dist m along that line of sight
  const _sv = new THREE.Vector3();
  function seenAt(obj, x, y, z, dist) {
    const W = G.weapons, cam = G.camera;
    if (!obj || !W.vmCam || !cam) return null;
    let r = obj; while (r.parent) r = r.parent;
    if (r !== W.vmScene) return null;
    obj.updateWorldMatrix(true, false); _sv.set(x, y, z).applyMatrix4(obj.matrixWorld);
    W.vmCam.updateMatrixWorld(); _sv.project(W.vmCam); cam.updateMatrixWorld();
    const o = cam.getWorldPosition(new THREE.Vector3()), d = new THREE.Vector3(_sv.x, _sv.y, 0.5).unproject(cam).sub(o).normalize();
    return o.addScaledVector(d, dist);
  }

  // ================================================================ レールガン
  // One iron slug in a straight line from the eye, 80 m, through every foe on the way. A wall stops it; let go at the third step it goes on
  // through one up to RAIL_WALL m thick (measured square to its face, through as many as stand in the way), but never through the ground
  const RAIL_LEN = 80, RAIL_WALL = 1.0, RAIL_R = 0.1;
  A.RAIL = { len: RAIL_LEN, wall: RAIL_WALL };
  const _near = [];
  const solidAt = (p) => { _near.length = 0; const e = 0.004; for (const c of G.world.query(p.x - e, p.y - e, p.z - e, p.x + e, p.y + e, p.z + e, _near)) if (!c.ghost && !c.enemyOnly && !c.bars) return true; return false; };
  // how far on from where it struck (wh) the slug comes out behind the wall (m along d): 0 where it does not
  function behind(wh, d) {
    if (Math.abs(wh.normal.y) > 0.6 || wh.c.tg) return 0;
    const cos = Math.abs(d.x * wh.normal.x + d.y * wh.normal.y + d.z * wh.normal.z);
    if (cos < 0.05) return 0;
    const far = RAIL_WALL / cos + 0.02, p = V();
    for (let s = 0.03; s <= far; s += 0.03) if (!solidAt(p.copy(wh.point).addScaledVector(d, s))) return s;
    return 0;
  }
  // its way: { o, d, end (where it stops), wall (what stopped it, null: spent), through: [{ in: hit, p, n }] } ; pierce: goes through walls
  A.railWay = function (o, d, pierce) {
    const through = []; let at = o.clone(), gone = 0;
    for (let i = 0; i < 24; i++) {
      const wh = G.world.raycast(at, d, RAIL_LEN - gone);
      if (!wh) return { o, d, end: o.clone().addScaledVector(d, RAIL_LEN), wall: null, through };
      const s = pierce ? behind(wh, d) : 0;
      if (!s || gone + wh.t + s >= RAIL_LEN) return { o, d, end: wh.point.clone(), wall: wh, through };
      const q = wh.point.clone().addScaledVector(d, s);
      through.push({ in: wh, p: q }); gone += wh.t + s; at = q;
    }
    return { o, d, end: at, wall: null, through };
  };
  const strike = (wh, dmg, d) => {
    if (wh.c.dest) C.damageDestructible(wh.c.dest, dmg, wh.point);
    if (wh.c.gim && G.Gim) G.Gim.hit(wh.c.gim, dmg, 'bullet', wh.point, d);
    for (const b of G.bosses.all()) if (b.onWorldHit) b.onWorldHit(wh);
  };
  A.railShot = function (sk, p, ch, dmg) {
    const a = A.aim(RAIL_LEN), o = a.o, d = a.d.clone().normalize(), w = A.railWay(o, d, ch.i >= 2), len = o.distanceTo(w.end);
    const from = heldRail && seenAt(heldRail, 0, 0, TIP, 0.95) || tipAt() || P().handPos();
    const hits = G.enemies.raycastAll(o, d, len, null, RAIL_R), marks = [];
    for (const h of hits) if (marks.length < 12) marks.push(o.clone().addScaledVector(d, h.t));
    // (what is seen of a wall struck: the point, its face, the kind of its surface; where it comes out behind it, the same)
    const holes = []; for (const t of w.through) if (holes.length < 30) holes.push(t.in.point.clone(), t.in.normal.clone(), t.in.c.surf || '', t.p.clone());
    const wet = w.wall && G.Water && G.Water.shot(w.wall.point);
    VX.railShot(from, w.end, ch.i, marks, holes, w.wall && !wet ? [w.wall.point.clone(), w.wall.normal.clone(), w.wall.c.surf || ''] : []);
    G.sfx.railShot(from, ch.i);
    for (const h of hits) C.damageEnemy(h.e, dmg, { src: 'skill', sk: sk.id, head: h.part === 'head', part: h.part, headMul: 2, dir: d.clone(), pos: o.clone().addScaledVector(d, h.t) });
    if (G.Strata.doors.length) for (const [dr] of G.Strata.doorsOnRay(o, d, len)) G.Strata.hitDoor(dr, dmg, 'bullet');
    for (const t of w.through) strike(t.in, dmg, d);
    if (w.wall) strike(w.wall, dmg, d);
    P().addShake([0.1, 0.2, 0.34][ch.i]); P().fovKick = [2, 4, 7][ch.i];
    return true;
  };

  // ---- the slug's way through the air: a ribbon turned to the eye, white-hot where the slug has just gone, cooling through straw to a
  // thread of grey vapour that swells, breaks up and drifts
  const AIR_VS = `attribute float aS; attribute float aM; uniform float uW; uniform float uAge; uniform float uL; uniform vec3 uDir; varying float vS; varying float vM; varying float vDepth;
    void main() {
      vS = aS; vM = aM * uL;
      vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 dv = normalize((viewMatrix * vec4(uDir, 0.0)).xyz), side = cross(dv, normalize(mv.xyz)); float l = length(side);
      side = l > 0.02 ? side / l : vec3(1.0, 0.0, 0.0);
      float w = uW * (1.0 + 4.0 * (1.0 - exp(-uAge * 2.2))) * (0.3 + 0.7 * smoothstep(0.0, 3.5, vM));
      mv.xyz += side * aS * w; mv.y += 0.12 * uAge * uAge * smoothstep(0.0, 6.0, vM); vDepth = -mv.z; gl_Position = projectionMatrix * mv;
    }`;
  const AIR_FS = `uniform float uAge; uniform float uHead; uniform float uK; uniform float uLit; uniform float uSeed; uniform float uL; varying float vS; varying float vM; varying float vDepth;
    float h21(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * vn(p); p = p * 2.07 + vec2(3.1, 1.7); a *= 0.5; } return v; }
    void main() {
      if (vM > uHead) discard;
      float age = max(0.0, uAge - vM / 900.0), a = abs(vS), g = 1.0 + 4.0 * (1.0 - exp(-uAge * 2.2));
      // the heat: narrow (it does not widen with the vapour), uneven along its way as it goes out
      float x = a * g, n = vn(vec2(vM * 2.1 + uSeed, 3.0));
      float core = exp(-x * x * 14.0) * exp(-age / (0.045 + 0.05 * n)), rim = exp(-x * x * 3.6) * exp(-age / (0.09 + 0.09 * n));
      vec3 hot = vec3(3.4, 3.1, 2.7) * core + mix(vec3(1.5, 0.62, 0.2), vec3(1.6, 1.15, 0.7), exp(-age / 0.05)) * rim;
      // the vapour
      float f = fbm(vec2(vM * 0.9 + uSeed, vS * 1.3 + uAge * 0.7)), body = (1.0 - a * a), torn = smoothstep(0.2 + 0.42 * smoothstep(0.1, 1.3, uAge), 0.95, f + 0.32 * body);
      float d = body * torn * smoothstep(0.0, 0.05, age) * exp(-age / 0.6) * smoothstep(1.55, 0.7, uAge);
      float nearK = smoothstep(0.55, 1.6, vDepth), endK = smoothstep(0.0, 0.5, uL - vM + 0.25) * smoothstep(0.0, min(3.0, uL * 0.35), vM);   // (it comes out of the air ahead of the bars: seen along it, a sharp end stood there like a pipe's)
      float al = clamp(d * 0.42, 0.0, 0.42) * uK * mix(0.25, 1.0, nearK) * endK;
      vec3 c = vec3(0.62, 0.61, 0.59) * (0.18 + 0.72 * uLit);
      gl_FragColor = vec4(hot * uK * endK + c * al, al);
    }`;
  const airMat = () => { const m = new THREE.ShaderMaterial({ uniforms: { uW: { value: 0.05 }, uAge: { value: 0 }, uL: { value: 1 }, uHead: { value: 0 }, uK: { value: 1 }, uLit: { value: 1 }, uSeed: { value: 0 }, uDir: { value: new THREE.Vector3(0, 0, -1) } }, vertexShader: AIR_VS, fragmentShader: AIR_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendEquation = THREE.AddEquation; return m; };
  // a strip along -z .. laid from a to b by its corners: n pieces, closer together near the start (it is seen from there)
  function airGeo(a, b) {
    const n = 48, pos = new Float32Array((n + 1) * 6), s = new Float32Array((n + 1) * 2), m = new Float32Array((n + 1) * 2), idx = [];
    for (let i = 0; i <= n; i++) {
      const k = Math.pow(i / n, 1.8);
      for (let j = 0; j < 2; j++) { const q = i * 2 + j; pos[q * 3] = a.x + (b.x - a.x) * k; pos[q * 3 + 1] = a.y + (b.y - a.y) * k; pos[q * 3 + 2] = a.z + (b.z - a.z) * k; s[q] = j ? 1 : -1; m[q] = k; }
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1)); g.setAttribute('aM', new THREE.BufferAttribute(m, 1)); g.setIndex(idx); return g;
  }
  samples.push(() => new THREE.Mesh(airGeo(V(), V(0, 0, -1)), airMat()));
  // the slug: a pointed iron dart, its nose burnt white by the air
  let slugG = null; const slugM = {};
  function slug() {
    if (!slugG) slugG = new THREE.LatheGeometry([[0.0005, -0.16], [0.016, -0.16], [0.018, -0.1], [0.018, 0.06], [0.011, 0.16], [0.0005, 0.24]].map(([r, z]) => new THREE.Vector2(r, z)), 8).rotateX(-Math.PI / 2);
    if (!slugM.a) slugM.a = new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 0.6, metalness: 0.7, emissive: 0xff8a40, emissiveIntensity: 1.2 });
    return new THREE.Mesh(slugG, slugM.a);
  }
  samples.push(slug);
  // a, b: from where to where; i: the step it was let go at (0..2); marks: where it went through somebody; holes: [struck, face, surface, out behind] for each wall
  // it went through; stop: [where, face, surface] of what it ended in ([]: nothing)
  const SP = 900;
  VX.railShot = function (a, b, i, marks, holes, stop) {
    const d = b.clone().sub(a), L = Math.max(0.05, d.length()); d.divideScalar(L);
    const g = airGeo(a, b), m = airMat(), q = m.uniforms, air = new THREE.Mesh(g, m), dart = slug();
    q.uW.value = [0.034, 0.045, 0.06][i] || 0.034; q.uL.value = L; q.uDir.value.copy(d); q.uSeed.value = Math.random() * 90; q.uK.value = [0.8, 1, 1.2][i] || 0.8; q.uLit.value = clamp(G.fx.lit ? G.fx.lit() : 1, 0.15, 1.1);
    air.frustumCulled = false; air.renderOrder = 7; put(air);
    dart.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), d); dart.scale.set(1.6, 1.6, 1.6 + 0.6 * i); dart.frustumCulled = false; put(dart);
    G.fx.flash(a, 0xffe2bc, 9 + 5 * i, 0.1, 7 + 2 * i);
    // out of the rails: sparks thrown on ahead, the smoke pushed out before it
    const n0 = 8 + 7 * i;
    for (let k = 0; k < n0; k++) { const s = rnd(5, 16 + 5 * i), x = rnd(-1, 1), y = rnd(-0.8, 1), z = rnd(-1, 1), w = rnd(0.6, 2.6); G.fx.streak.spawn(a.x, a.y, a.z, d.x * s + x * w, d.y * s + y * w, d.z * s + z * w, rnd(0.1, 0.28), rnd(0.003, 0.007), 2.6, 1.9, 1.1, 9, 1.6, 0.03); }
    for (let k = 0; k < 4 + 2 * i; k++) { const s = rnd(0.8, 4.2), g0 = rnd(0.42, 0.6); G.fx.norm.spawn(a.x + d.x * 0.1, a.y + d.y * 0.1, a.z + d.z * 0.1, d.x * s + rnd(-0.25, 0.25), d.y * s + rnd(0, 0.35), d.z * s + rnd(-0.25, 0.25), rnd(0.5, 1.0), 0.03, rnd(0.2, 0.4), g0, g0 * 0.98, g0 * 0.94, 0.3, -0.12, 2.6); }
    // what happens along it, as the slug comes by
    const ev = []; const at = (p, f) => ev.push([p.distanceTo(a), f]);
    const back = d.clone().negate();
    for (const p of marks || []) at(p, () => {
      G.fx.sparks(p, back, 6, 0xffd9a8, 5); G.fx.sparks(p.clone().addScaledVector(d, 0.25), d, 10 + 5 * i, 0xffcf90, 11);
      for (let k = 0; k < 4; k++) { const s = rnd(1.5, 5); G.fx.norm.spawn(p.x, p.y, p.z, d.x * s + rnd(-0.8, 0.8), d.y * s + rnd(-0.4, 0.9), d.z * s + rnd(-0.8, 0.8), rnd(0.35, 0.7), 0.06, rnd(0.35, 0.6), 0.42, 0.38, 0.34, 0.34, 0, 2.8); }
    });
    const hole = (p, n, surf, out) => {
      const metal = surf === 'metal', wood = surf === 'wood', col = wood ? 0x6a4a30 : 0x8a8070;
      G.fx.decal(p, n, metal ? 'holeM' : wood ? 'holeW' : 'hole', 0.34 + 0.08 * i); if (!wood) G.fx.decal(p, n, 'crack', 0.9 + 0.35 * i);
      G.fx.sparks(p, n, metal ? 18 : 8 + 3 * i, 0xffd9a0, 8); if (!metal) G.fx.dust(p, n, col, out ? 9 + 3 * i : 6 + 3 * i);
      if (G.world && G.world.mats) G.fx.debris(p.clone().addScaledVector(n, 0.1), metal ? G.world.mats.iron : wood ? G.world.mats.woodDark || G.world.mats.block : G.world.mats.block, out ? 6 : 3, 0.09, out ? 5 : 3);
    };
    for (let k = 0; holes && k + 3 < holes.length; k += 4) { const [p, n, surf, q2] = [holes[k], holes[k + 1], holes[k + 2], holes[k + 3]]; at(p, () => hole(p, n, surf, false)); at(q2, () => hole(q2, n.clone().negate(), surf, true)); }
    if (stop && stop.length) at(stop[0], () => { hole(stop[0], stop[1], stop[2], false); G.fx.flash(stop[0], 0xffc890, 14 + 8 * i, 0.08, 5); G.sfx.railHit(stop[0], stop[2]); });
    // (the ground under the first of its way: dust drawn up after it)
    if (G.world) for (let s = 1.2; s < Math.min(L, 9 + 5 * i); s += 1.1) { const x = a.x + d.x * s, y = a.y + d.y * s, z = a.z + d.z * s, f = G.world.floorBelow(x, y, z); if (f < -50 || y - f > 2.2) continue; const sx = -d.z, sz = d.x; at(V(x, y, z), () => { for (const e of [-1, 1]) if (Math.random() < 0.45 + 0.25 * i) { const w = rnd(0.7, 1.8); G.fx.norm.spawn(x, f + 0.05, z, sx * e * w + d.x * 1.4, rnd(0.25, 0.7), sz * e * w + d.z * 1.4, rnd(0.5, 1.0), 0.08, rnd(0.4, 0.75), 0.4, 0.37, 0.32, 0.22, 0, 2.6); } }); }
    ev.sort((x, y) => x[0] - y[0]);
    let t = 0, k = 0;
    live.push({
      update(dt) {
        t += dt; const h = Math.min(L, Math.max(SP * t, 6));
        q.uAge.value = t; q.uHead.value = h >= L ? L + 1 : h;
        dart.visible = SP * t < L; dart.position.copy(a).addScaledVector(d, Math.min(L, SP * t));
        while (k < ev.length && ev[k][0] <= h + 0.01) ev[k++][1]();
        return t < 1.6;
      },
      dispose() { drop(air); drop(dart); g.dispose(); m.dispose(); },
    });
  };

  // ---- what is held: two flat steel rails lying side by side, a slot between them, lined with copper that the current eats; five coils of
  // copper wire wound round them, clamped in blocks of dark board; the breech behind with its two cans and their cables, a grip under it
  // wrapped in cord. In its own space it points along -z, its top is +y; the grip's middle is at (0, -0.062, 0.02)
  let heldRail = null, railBits = null, tip = null;
  const NC = 5, TIP = -0.5;
  // (the hold ends as it is let go, a moment before the slug is on its way: where the bars' ends were then)
  const tipAt = () => (tip && Math.abs((G.game.frameN | 0) - tip.n) < 3 ? tip.p : null), tipSeen = () => { const p = seenAt(heldRail, 0, 0, TIP, 0.95); if (p) tip = { p, n: G.game.frameN | 0 }; };
  function railModel() {
    if (heldRail) return heldRail;
    const X = G.GFX, tx = (k) => (X && X.tex ? X.tex(k) : null), it = (k) => (X && X.itemTex ? X.itemTex(k) : null), st = tx('steel'), ci = it('castIron'), lt = tx('leather');
    const M = {
      rail: mk('rlRail', Object.assign({ color: 0x9aa0a4, roughness: 0.42, metalness: 0.85 }, st ? { map: st.map, normalMap: st.normalMap } : {})),
      iron: mk('rlIron', Object.assign({ color: 0x4e4c48, roughness: 0.62, metalness: 0.7 }, ci ? { map: ci.map, normalMap: ci.normalMap } : {})),
      board: mk('rlBoard', { color: 0x3a281b, roughness: 0.72, metalness: 0.02, emissive: 0xff7a2a, emissiveIntensity: 0 }),
      brass: mk('rlBrass', { color: 0x9a7634, roughness: 0.4, metalness: 0.85 }),
      cord: mk('rlCord', Object.assign({ color: 0x4a3a2a, roughness: 0.92 }, lt ? { map: lt.map, normalMap: lt.normalMap } : {})),
      cable: mk('rlCable', { color: 0x17140f, roughness: 0.66 }),
      liner: new THREE.MeshStandardMaterial({ color: 0x8a4a24, roughness: 0.5, metalness: 0.8, emissive: 0xff9a50, emissiveIntensity: 0 }),
    };
    const box = (w, h, l, x, y, z) => { const g = new THREE.BoxGeometry(w, h, l); g.translate(x || 0, y || 0, z || 0); return g; };
    const cyl = (r, l, x, y, z, seg, r2) => { const g = new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, l, seg || 12); g.rotateX(-Math.PI / 2); g.translate(x || 0, y || 0, z || 0); return g; };
    const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2]))), 14, r, 6);
    const merge = (l) => { let n = 0; const L = l.map((g) => (g.index ? g.toNonIndexed() : g)); for (const g of L) n += g.attributes.position.count; const o = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) { const f = new Float32Array(n * s); let i = 0; for (const g of L) { f.set(g.attributes[k].array, i); i += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(f, s)); } return o; };
    const g = new THREE.Group(), add = (geo, m) => { const o = new THREE.Mesh(geo, m); g.add(o); return o; };
    // a rail: a bar 12 x 30 mm, cut away at its fore end to a blunt tooth, a hand's length of it bare before the coils
    const bar = (sx) => {
      const s = new THREE.Shape(); s.moveTo(0.06, -0.015); s.lineTo(-0.45, -0.015); s.lineTo(-0.5, -0.004); s.lineTo(-0.5, 0.006); s.lineTo(-0.475, 0.015); s.lineTo(0.06, 0.015); s.closePath();
      const e = new THREE.ExtrudeGeometry(s, { depth: 0.011, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 1 });
      e.rotateY(-Math.PI / 2); const p = e.attributes.uv; for (let i = 0; i < p.count; i++) p.setXY(i, p.getX(i) * 3, p.getY(i) * 3);
      e.translate(sx > 0 ? 0.0225 : -0.0105, 0, 0); return e;
    };
    add(merge([bar(1), bar(-1)]), M.rail);
    add(merge([box(0.0022, 0.0312, 0.47, 0.0094, 0.0006, -0.235), box(0.0022, 0.0312, 0.47, -0.0094, 0.0006, -0.235)]), M.liner);
    // the coils: each six turns of wire lying close, pressed oval by the bars
    const coils = [], CP = 0.05, CZ = (i) => -0.052 - i * CP;
    for (let i = 0; i < NC; i++) {
      const L = []; for (let k = 0; k < 6; k++) { const t = new THREE.TorusGeometry(0.03, 0.0029, 6, 26); t.scale(1, 0.86, 1); t.rotateZ(k * 0.4); t.translate(0, 0, CZ(i) + (k - 2.5) * 0.0054); L.push(t); }
      const m = new THREE.MeshStandardMaterial({ color: 0xb0642c, roughness: 0.36, metalness: 0.8, emissive: 0xff7424, emissiveIntensity: 0 }); m.envMapIntensity = 1.8;
      add(merge(L), m); coils.push(m);
    }
    // the blocks between the coils that hold the bars apart, each with its two bolts; the last of them at the muzzle's root
    const B = [], bolts = []; for (let i = 0; i <= NC; i++) { const z = CZ(0) + CP / 2 - i * CP; B.push(box(0.064, 0.05, 0.013, 0, 0, z)); for (const sx of [-1, 1]) bolts.push(cyl(0.0042, 0.018, sx * 0.0255, 0.019, z, 6), cyl(0.0042, 0.018, sx * 0.0255, -0.019, z, 6)); }
    add(merge(B), M.board); add(merge(bolts), M.brass);
    // the breech: a block of cast iron, its top plate, the latch, the slug's port at the side
    add(merge([box(0.066, 0.056, 0.088, 0, 0, 0.032), box(0.046, 0.012, 0.074, 0, 0.034, 0.03), box(0.02, 0.05, 0.03, 0, -0.04, -0.012), box(0.012, 0.01, 0.07, 0, -0.0665, 0.05)]), M.iron);
    const bolt = add(merge([cyl(0.0095, 0.05, 0, 0, 0, 10), (() => { const k = new THREE.CylinderGeometry(0.0045, 0.0045, 0.036, 8); k.rotateZ(Math.PI / 2); k.translate(0.026, 0, 0.012); return k; })(), (() => { const s = new THREE.SphereGeometry(0.0082, 10, 8); s.translate(0.046, 0, 0.012); return s; })()]), M.rail);
    bolt.position.set(0, 0.044, 0.05);
    // two cans along its sides, their ends capped, and the cables from them forward to the bars
    add(merge([cyl(0.0185, 0.108, 0.053, -0.004, 0.034, 16), cyl(0.0185, 0.108, -0.053, -0.004, 0.034, 16)]), M.iron);
    add(merge([-1, 1].flatMap((s) => [cyl(0.0196, 0.008, s * 0.053, -0.004, -0.02, 16), cyl(0.0196, 0.008, s * 0.053, -0.004, 0.088, 16), cyl(0.005, 0.014, s * 0.053, -0.004, -0.03, 8)])), M.brass);
    add(merge([-1, 1].map((s) => tube([[s * 0.053, -0.004, -0.034], [s * 0.056, 0.01, -0.058], [s * 0.044, 0.03, -0.07], [s * 0.026, 0.022, -0.062]], 0.0044)).concat([tube([[0.053, 0.014, 0.05], [0.04, 0.052, 0.066], [0, 0.058, 0.078], [-0.04, 0.052, 0.066], [-0.053, 0.014, 0.05]], 0.0036)])), M.cable);
    // the grip, raked back, its cord wound round it, and the bow of iron before the fingers
    const gr = []; for (let k = 0; k < 11; k++) { const t = new THREE.TorusGeometry(0.0172, 0.0044, 6, 16); t.rotateX(Math.PI / 2); t.scale(0.82, 1, 1.12); t.translate(0, -0.032 - k * 0.0078, 0.012 + k * 0.0016); gr.push(t); }
    add(merge(gr), M.cord);
    add(merge([box(0.024, 0.09, 0.03, 0, -0.07, 0.02), box(0.032, 0.008, 0.042, 0, -0.12, 0.03)]), M.iron);
    add(tube([[0, -0.03, -0.022], [0, -0.05, -0.034], [0, -0.078, -0.03], [0, -0.09, -0.004]], 0.0026), M.iron);
    // the sparks that jump the slot: two broken threads, made afresh as they go
    const arcs = []; for (let k = 0; k < 3; k++) { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(new Float32Array(7 * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage)); const ix = []; for (let i = 0; i < 6; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); ge.setIndex(ix); const m = new THREE.Mesh(ge, mkArc()); m.visible = false; g.add(m); arcs.push(m); }
    railBits = { coils, liner: M.liner, board: M.board, arcs, bolt };
    quiet(g);
    // (laid in the fist: its top out of the thumb's side, its muzzle ahead of the knuckles)
    const h = new THREE.Group(); g.position.set(-0.062, -0.046, -0.094); g.rotation.set(0, 0, Math.PI / 2); h.add(g); h.userData.rail = g;
    heldRail = g; return g;
  }
  let arcM = null;
  const mkArc = () => arcM || (arcM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.5, 3.2), transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  const railProp = () => { const g = railModel(); return g ? g.parent : null; };
  // a spark across the slot (or from a coil to the bar's end) at z, len long
  function arcAt(m, z, len) {
    const p = m.geometry.attributes.position, a = p.array, w = rnd(0.0006, 0.0015); let x = -0.0105, y = rnd(-0.008, 0.012), zz = z;
    const x1 = 0.0105, y1 = rnd(-0.008, 0.014);
    for (let i = 0; i <= 6; i++) { const k = i / 6, e = i && i < 6 ? 1 : 0, X = x + (x1 - x) * k, Y = y + (y1 - y) * k + e * rnd(-0.006, 0.013), Z = zz - len * k + e * rnd(-0.007, 0.007); a.set([X, Y - w, Z - w, X, Y + w, Z + w], i * 6); }
    p.needsUpdate = true; m.visible = true;
  }
  // how it looks: k 0..1 how far it is charged, fl the flash of a step just reached, heat what the shot has left in the bars (0..1)
  function railLook(k, fl, heat, t) {
    const b = railBits; if (!b) return;
    const hum = 0.9 + 0.1 * Math.sin(t * 61);
    for (let i = 0; i < NC; i++) { const on = smooth(i / NC, (i + 0.8) / NC, k); b.coils[i].emissiveIntensity = (on * (0.03 + 0.1 * k * k) + fl * on * 0.22) * hum + heat * 0.07; }
    b.board.emissiveIntensity = 0.05 * k * hum + 0.12 * fl + 0.03 * heat; b.liner.emissiveIntensity = 0.55 * k * k + 1.7 * heat;
    for (const a of b.arcs) a.visible = false;
    if (k > 0.12 && Math.random() < 0.1 + 0.5 * k) arcAt(b.arcs[0], -0.31 - Math.random() * 0.15, rnd(-0.02, 0.03));
    if (k > 0.55 && Math.random() < 0.6 * k) arcAt(b.arcs[1], -0.42 - Math.random() * 0.06, rnd(-0.02, 0.02));
    if ((k > 0.9 && Math.random() < 0.5) || heat > 0.55) arcAt(b.arcs[2], -0.3 - Math.random() * 0.16, rnd(-0.05, 0.05));
  }
  // the smoke off the bars after a shot, drawn into the air ahead of the hand
  function railSmoke(t, k) {
    const g = heldRail; if (!g || Math.random() > 0.55) return;
    const p = seenAt(g, rnd(-0.015, 0.015), 0.01, -rnd(0.14, 0.5), 0.9); if (!p) return;
    const c = rnd(0.4, 0.55), v = P().vel; G.fx.norm.spawn(p.x, p.y, p.z, v.x * 0.9 + rnd(-0.05, 0.05), rnd(0.16, 0.4), v.z * 0.9 + rnd(-0.05, 0.05), rnd(0.5, 1.0), 0.012, rnd(0.07, 0.14), c, c * 0.98, c * 0.95, 0.26 * k, -0.1, 1.2);
  }

  // ---- held: the left fist up before the chest with it, its bars laid along the line of sight; drawn back against the shoulder and the body
  // set behind it step by step, the whole of it shaking as the coils take the current
  const RF = { f: [[0.72, 1.05, 0.62, 0], [1.05, 1.05, 0.66, 0], [1.08, 1.08, 0.68, 0.02], [1.12, 1.1, 0.7, 0.05]], t: [0.35, 0.5, 0.3, 0.3] };
  const RA = { p: [0.185, -0.215, -0.33], q: [0.03, 0.06, -1.5], f: RF, el: [0.4, -0.42, 0.02] }, RB = { p: [0.178, -0.203, -0.31], q: [0.045, 0.075, -1.49] }, RC = { p: [0.168, -0.19, -0.29], q: [0.06, 0.09, -1.48] };
  const RS = { p: [0.27, -0.5, -0.2], q: [-0.5, 0.15, -1.4], f: RF, el: [0.42, -0.6, 0.1] };
  CH.move('sk_rail_ch', () => ({ take: 0.26, t2: 1.0, t3: 2.0, prop: railProp, a: RA, b: RB, c: RC, start: RS, from: { p: [0.23, -0.34, -0.29], q: [-0.2, 0.1, -1.46], f: RF, el: [0.42, -0.5, 0.05] },
    shake: [0.0006, 0.0015, 0.0032], sway: 0.0025, tick: (c, t) => {
      const g = gather(t), k = g.p; if (c.prop) c.prop.visible = t > 0.02;
      railLook(k, g.lv > 1 ? Math.max(0, 1 - (t - g.at) / 0.22) : 0, 0, t);
      if (railBits) railBits.bolt.position.z = 0.05 + 0.028 * (1 - smooth(0.2, 0.28, t));
      railHeld.lv = g.lv; railHeld.k = k; tipSeen();
    },
    body: { a: { d: 0.02, y: 0.03, p: -0.004 }, b: { d: 0.034, y: 0.05, p: -0.008, f: -0.01 }, c: { d: 0.052, y: 0.07, p: -0.014, f: -0.02, r: 0.01, s: 0.0007 } } }));
  // ---- let go: the kick throws it up and back into the shoulder, the bars white-hot and going out, smoke off them; it comes down slowly,
  // and is put away. (sk_rail: a tap - swung up to the eye's line and off at once; sk_rail_go: from the hold)
  const railHeld = { lv: 1, k: 0 };
  const after = (t0) => (c, t) => {
    if (c.prop) c.prop.visible = !t0 || t > 0.015;
    const s = t - t0; if (s < 0) tipSeen();
    if (s < 0) { railLook(0.35 * clamp(t / t0, 0, 1), 0, 0, t); return; }
    const lv = t0 ? 1 : railHeld.lv, heat = Math.exp(-s / (0.2 + 0.09 * lv)) * (0.55 + 0.15 * lv);
    railLook(0, 0, heat, t); if (s < 0.75) railSmoke(t, (0.45 + 0.18 * lv) * (1 - s / 0.75));
    if (railBits) railBits.bolt.position.z = 0.05 + 0.028 * smooth(0.3, 0.4, s) * (1 - smooth(0.52, 0.6, s));
  };
  const railKick = (t0, amp, k0) => [
    { t: t0 + 0.035, p: [RC.p[0] + 0.02 * amp, RC.p[1] + 0.045 * amp, RC.p[2] + 0.11 * amp], q: [0.05 + 0.26 * amp, 0.1, -1.46 + 0.05 * amp], f: RF, e: 'o', el: [0.44, -0.4, 0.12] },
    { t: t0 + 0.13, p: [RA.p[0] + 0.012, RA.p[1] + 0.018, RA.p[2] + 0.03], q: [0.12, 0.08, -1.48], e: 's', s: 0.0012 },
    { t: t0 + 0.24, p: [RA.p[0], RA.p[1] - 0.006, RA.p[2]], q: [0.02, 0.06, -1.5], e: 's' },
    { t: t0 + 0.5, p: [RA.p[0] + 0.004, RA.p[1] - 0.012, RA.p[2] + 0.004], q: [-0.03, 0.06, -1.5], e: 's' },
    { t: t0 + 0.72, p: [0.26, -0.47, -0.22], q: [-0.45, 0.15, -1.4], f: RF, e: 'i', el: [0.42, -0.6, 0.1] },
    { t: t0 + 0.92, p: 'grip', q: [0.35, 0.35, -2.3], f: 'grip', e: 'q' }];
  CA.move('sk_rail', () => { const r = 0.12; return { dur: r + 0.92, rel: r, hit: r, release: true, prop: railProp, tick: after(r), main: [
    { t: 0, p: [0.25, -0.42, -0.2], q: [-0.35, 0.12, -1.42], f: RF, el: [0.42, -0.56, 0.08] },
    { t: 0.09, p: [RA.p[0], RA.p[1] + 0.004, RA.p[2] - 0.01], q: [0.05, 0.06, -1.5], f: RF, e: 'o', el: [0.4, -0.42, 0.02] },
    { t: r, p: RA.p, q: RA.q, f: RF, e: 's', on: true, el: [0.4, -0.42, 0.02] }].concat(railKick(r, 0.7)),
    body: [{ t: 0 }, { t: r, d: 0.016, y: 0.02 }, { t: r + 0.04, d: 0.02, f: -0.045, p: 0.02, y: 0.03, r: 0.008 }, { t: r + 0.24, d: 0.012, f: -0.01 }, { t: r + 0.92 }],
    jolt: [[r, 0.08]], snd: [[0, 'cl', 1], [0.02, 'sw', 0.2, 0.18]] }; });
  CA.move('sk_rail_go', () => { const lv = railHeld.lv, amp = [0.7, 0.95, 1.3][lv - 1] || 0.7; return { dur: 0.92, hit: 0.01, prop: railProp, tick: after(0), main: [{ t: 0, p: RC.p, q: RC.q, f: RF, el: [0.4, -0.42, 0.02] }].concat(railKick(0, amp)),
    body: [{ t: 0, d: 0.04, y: 0.05, f: -0.02 }, { t: 0.04, d: 0.03, f: -0.05 - 0.03 * amp, p: 0.02 + 0.02 * amp, y: 0.045, r: 0.012 }, { t: 0.26, d: 0.02, f: -0.012, y: 0.02 }, { t: 0.92 }],
    jolt: [[0.02, 0.05 * lv]], snd: [[0.5, 'cl', 0.8]] }; });
  CA.table({ sk_rail_ch: { m: 'sk_rail_ch' }, sk_rail: { m: 'sk_rail' }, sk_rail_go: { m: 'sk_rail_go' } });
  // (let go from the hold it is at the eye's line already: off at once, not after a swing's time)
  let offAt = -1;
  const ho0 = CA.hold;
  CA.hold = function (id) { return id === 'sk_rail' && offAt === (G.game.frameN | 0) ? false : ho0.apply(CA, arguments); };

  // ---- its sounds. Held: the coils' hum climbing from a low growl, a crackle over it; a step: a relay thrown and a coil taking the current.
  // Off: the crack of the slug, the blow in the rails and what it leaves in the air behind it; a wall struck; the bolt drawn after
  const railHum = (k, a) => {
    const f = 48 * Math.pow(2, 2.1 * a);
    k.tn({ type: 'sawtooth', f0: f, f1: f * 1.03, g: 0.16 + 0.1 * a, a: 0.03, d: 0.13, lp: 260 + 900 * a }); k.tn({ type: 'triangle', f0: f * 2.01, f1: f * 2.07, g: 0.1 + 0.1 * a, a: 0.03, d: 0.13 });
    k.nz({ buf: 'brown', f: [['bandpass', f * 3, 3]], g: 0.3 + 0.3 * a, a: 0.03, d: 0.13 });
    if (Math.random() < 0.12 + 0.6 * a) k.nz({ f: [['highpass', k.vr(3000, 0.3), 1]], g: 0.3 + 0.25 * a, a: 0.001, d: 0.012 + 0.012 * Math.random() });
  };
  const railStep = (s, lv) => { G.sfx.make(null, 0.5, 0.5, (k) => {
    k.nz({ f: [['bandpass', 1700, 6]], g: 0.7, a: 0.001, d: 0.02 }); k.nz({ t: k.t + 0.035, f: [['bandpass', 900, 5]], g: 0.6, a: 0.001, d: 0.03 });
    k.tn({ type: 'sawtooth', f0: 90 * lv, f1: 150 * lv, g: 0.2, a: 0.01, d: 0.3, lp: 1400 }); }, 0.15); };
  G.sfx.railShot = function (pos, i) {
    G.sfx.make(pos, 1.6, [0.75, 0.9, 1.05][i] || 0.75, (k) => {
      const q = [1, 0.88, 0.76][i] || 1;
      k.nz({ f: [['highpass', 1800, 0.8]], g: 1.0, a: 0.0006, d: 0.035 }); k.nz({ f: [['bandpass', 3800 * q, 1.2, 700, 0.25]], g: 0.75, a: 0.001, d: 0.28 });
      k.tn({ type: 'triangle', f0: 170 * q, f1: 36, fd: 0.14, g: 0.95, a: 0.001, d: 0.34 + 0.14 * i }); k.nz({ buf: 'brown', f: [['lowpass', 520 * q, 0.8, 90, 0.5]], g: 1.6, a: 0.002, d: 0.4 + 0.2 * i });
      for (const [f, g, d] of [[1240, 0.09, 0.3], [2310, 0.055, 0.2], [3420, 0.03, 0.14]]) k.tn({ f0: k.vr(f * q, 0.02), f1: f * q * 0.985, g, a: 0.001, d: d + 0.08 * i });
      k.nz({ t: k.t + 0.05, buf: 'pink', f: [['bandpass', 1500 * q, 0.7, 260, 0.9]], g: 0.4 + 0.12 * i, a: 0.05, d: 0.7 + 0.25 * i });
      if (i) k.smp('explosion_tail', 0.3 + 0.2 * i, 1.25 - 0.15 * i);
    }, 0.55);
  };
  G.sfx.railHit = function (pos, surf) {
    G.sfx.make(pos, 0.7, 0.8, (k) => {
      k.nz({ f: [['bandpass', surf === 'metal' ? 2600 : 1300, 1.2]], g: 0.8, a: 0.001, d: 0.06 }); k.nz({ buf: 'brown', f: [['lowpass', 420, 0.8]], g: 1.3, a: 0.001, d: 0.22 });
      if (surf === 'metal') for (const f of [620, 1470, 2650]) k.tn({ f0: k.vr(f, 0.05), g: 0.12, a: 0.001, d: 0.35 });
      else k.nz({ t: k.t + 0.08, f: [['bandpass', 2100, 0.8]], g: 0.22, a: 0.03, d: 0.4 });
    }, 0.4);
  };

  // ================================================================ 投網
  // Thrown in an arc at what you aim at (25 m at most), it opens as it turns and comes down over all that stands in its circle: one blow
  // from the weights, and they are held where they are. A flyer is dragged down and lies on the ground until the net is gone; a guardian
  // is not held, its time runs 30% slower for as long
  const NET = { range: 25, up: 7, slow: 0.3, late: 0.1, near: 0.8 };
  A.NET = NET;
  // (what each step is worth: how wide, how long. The fourth: as much wider than the third as any other's is, SC.R; twice as long at most)
  const NET_UP = { r: [1, 4 / 3, 5.5 / 3, 5.5 / 3 * 1.4 / 1.25], dur: [1, 1.25, 1.6, 2] };
  const E = G.enemies, BS = G.bosses;
  const catchable = (e) => e.alive && !e.ally && !e.burrowed && !e.untargetable;
  const over = (e, x, z, r) => (e.multiPart && e.hitW ? e.hitW.some((h) => Math.hypot(h.w.x - x, h.w.z - z) < r + h.r) : Math.hypot(e.pos.x - x, e.pos.z - z) < r + (e.radius || 0.5));
  // (from two metres under the spot to three over it for one on its feet, NET.up over it for a flyer; a guardian by any part of it)
  const inReach = (e, fy) => { const dy = (e.multiPart && e.hitW && e.hitW.length ? Math.min(...e.hitW.map((h) => h.w.y - h.r)) : e.pos.y) - fy; return dy > -2.2 && dy < (e.flyer || e.boss ? NET.up : 3); };
  // the way it takes: from the hand, to end (the middle of it as it hangs open over the spot), floor (null: there is none), how high it
  // arcs over the straight line, how long it flies
  // (aimed past a flyer by less than NET.near, it is thrown at that one: open, it would have gone round it)
  const nearest = (a) => {
    let to = null, off = NET.near; const far = Math.min(NET.range, a.point.distanceTo(a.o));
    for (const e of E.list) { if (!e.flyer || !catchable(e)) continue; const c = e.centerPos(), v = c.clone().sub(a.o), s = v.dot(a.d), m = v.addScaledVector(a.d, -s).length() - (e.radius || 0.5); if (s > 1 && s < far + 0.5 && m < off && G.world.los(a.o, c)) { off = m; to = c; } }
    return to;
  };
  A.netWay = function (r, from) {
    const w = G.world, a = A.aim(NET.range), o = from || P().handPos(), fly = a.e ? null : nearest(a), q = fly || a.point.clone(); if (a.wh && !a.e && !fly) q.addScaledVector(a.wh.normal, 0.35);
    let f = w.floorBelow(q.x, q.y + 0.3, q.z); if (!(f > -50)) f = null;
    // (as high over the floor as the tallest it is to come down on, under the ceiling)
    const open = (x, z, fy) => {
      let y = fy + 1.7; for (const e of E.list) if (catchable(e) && over(e, x, z, r) && inReach(e, fy)) y = Math.max(y, Math.min(fy + NET.up + 0.6, e.pos.y + (e.height || 1.8) + 0.4));
      const c = w.raycast(V(x, fy + 0.4, z), UP, y - fy - 0.2); return c ? Math.max(fy + 0.6, c.point.y - 0.12) : y;
    };
    const end = V(q.x, f === null ? q.y : open(q.x, q.z, f), q.z), L = Math.hypot(end.x - o.x, end.z - o.z), up = clamp(0.35 + L * 0.075, 0.35, 2.2);
    const at = (k, u) => V(o.x + (end.x - o.x) * u, o.y + (end.y - o.y) * u + 4 * k * u * (1 - u), o.z + (end.z - o.z) * u);
    const bump = (k) => { let p = o.clone(); for (let i = 1; i <= 8; i++) { const n = at(k, i / 8), d = n.clone().sub(p), l = d.length(); if (l > 0.02) { const h = w.raycast(p, d.divideScalar(l), l); if (h) return h; } p = n; } return null; };
    let arc = up, hit = bump(arc);
    if (hit) { arc = up * 0.35; hit = bump(arc); } if (hit) { arc = 0; hit = bump(0); }
    if (hit) { // (nothing for it but to come down where it strikes)
      const c = hit.point.clone().addScaledVector(hit.normal, 0.35), g = w.floorBelow(c.x, c.y + 0.3, c.z); f = g > -50 ? g : null;
      end.set(c.x, f === null ? c.y : Math.max(f + 0.5, Math.min(c.y, open(c.x, c.z, f))), c.z);
    }
    return { from: o, end, floor: f, arc, T: clamp(0.3 + Math.hypot(end.x - o.x, end.z - o.z) / 25, 0.34, 1.3) };
  };
  A.netThrow = function (sk, p, ch, dmg) {
    const w = A.netWay(p.r, heldNet && heldNet.parent && seenAt(heldNet, 0, -0.1, 0, 0.9) || undefined), r = p.r, hold = p.dur;
    const c = V(w.end.x, w.floor === null ? w.end.y - 1.7 : w.floor, w.end.z), area = G.game.area;
    VX.netCast(w.from, w.end, w.floor === null ? -999 : w.floor, w.arc, w.T, r, hold);
    G.sfx.netThrow(w.from, ch.i);
    A.task(() => { if (G.game.area === area) netFall(sk, c, w.end, r, hold, dmg); }, w.T + NET.late);
    P().addShake([0.03, 0.05, 0.08][ch.i]);
    return true;
  };
  function netFall(sk, c, top, r, hold, dmg) {
    const w = G.world, low = V(c.x, c.y + 1.1, c.z), got = new Map();
    for (const e of E.list) {
      if (!catchable(e) || !over(e, c.x, c.z, r) || !inReach(e, c.y) || (G.Shrine && G.Shrine.cut(c, e.pos))) continue;
      const m = e.centerPos(); if (!w.los(low, m) && !w.los(top, m)) continue;   // (a wall it came down before keeps those behind it out)
      // (a guardian of many parts is struck once, on the part nearest the middle)
      const k = e.boss && BS.ownerOf(e) || e, d = Math.hypot(m.x - c.x, m.z - c.z), o = got.get(k); if (!o || d < o.d) got.set(k, { e, d });
    }
    for (const { e } of got.values()) {
      C.damageEnemy(e, dmg, { src: 'skill', sk: sk.id, dir: V(0, -1, 0), pos: e.centerPos() });
      if (e.alive && e.hp > 0) A.netHold(e, hold);
    }
  }
  // held in the net for t s. All of it goes the way every root goes (C.status 'root': what refuses one refuses this). net: a flyer that
  // cannot fly; bslow: a guardian's time slowed. (C.status with those two puts nothing on of itself: it is what sends a status to the others)
  A.netHold = function (e, t) {
    if (C.unmoved(e)) { e.st.bslow = Math.max(e.st.bslow || 0, t); C.status(e, 'bslow', t); return; }
    C.status(e, 'root', Math.max(e.st.root || 0, t));
    if (e.flyer && e.st.root > 0) { e.st.net = Math.max(e.st.net || 0, t); C.status(e, 'net', t); }
  };
  // a flyer in the net: down it comes and stays down, beating its wings on the ground; in the last quarter second it gathers itself
  // (where there is no floor under it, or none a foe may stand on, it is held in the air)
  const ph0 = E.Enemy.prototype.physics;
  E.Enemy.prototype.physics = function (dt) {
    const s = this.st, y0 = this.pos.y, r = ph0.apply(this, arguments);
    if (!this.flyer || !(s.net > 0)) { this._netV = 0; return r; }
    if (this.attackState) { this.attackState = null; this.atk = 0; this.wind = 0; }
    const fl = this.floorUnder(y0), w = G.world;
    if (!(fl > -50) || (w.trench && !w.walkerSafe(this.pos, this.pos.x, this.pos.z))) { this.pos.y = this._apy = y0; return r; }
    this._netV = Math.min(16, (this._netV || 0) + 26 * dt); this.climb = 0;
    const lo = fl + 0.06 + 0.29 * smooth(0.25, 0, s.net), was = y0 > lo + 0.3;
    let y = Math.max(lo, y0 - this._netV * dt);
    if (y <= lo + 0.001) { if (was && this._netV > 4) { G.fx.dust(V(this.pos.x, fl + 0.05, this.pos.z), UP, 0x8a8070, 6); G.sfx.netThud(this.pos); } this._netV = 0; if (y0 < lo) y = lo; }
    this.pos.y = this._apy = y;
    return r;
  };
  const bu0 = BS.update;
  BS.update = function (dt) {
    const b = BS.active; let on = false;
    if (b && !b.dead) for (const q of b.parts || []) if (q && q.st && q.st.bslow > 0) { on = true; break; }
    return on ? bu0.apply(this, [dt * (1 - NET.slow)].concat([].slice.call(arguments, 1))) : bu0.apply(this, arguments);
  };

  // ---- the net itself: cord knotted in squares, cut round, a heavier cord along its edge with a lead on it at every hand's breadth. In
  // the air it is laid along its way by the clock (gathered, turning, the leads swinging out ahead of the middle); over the spot it is let
  // go, and from there every knot falls and hangs on its cords, on the floor, on the bodies under it
  // (on a phone and at low quality its meshes are a third wider: half the cords to work out)
  function weave(r) {
    const s = Math.max(clamp(r / 11, 0.24, 0.4), r / 13.5) * (window.G_MOBILE || G.save.data.settings.quality === 'low' ? 1.35 : 1), X = [], id = new Map(), ed = [], n = Math.ceil(r / s) + 1, key = (i, j) => (i + 500) * 1000 + j + 500, lim = r - 0.42 * s;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (Math.hypot(i, j) * s <= lim) { id.set(key(i, j), X.length / 2); X.push(i * s, j * s); }
    const rim = X.length / 2, M = Math.max(12, Math.round(2 * Math.PI * r / (s * 1.25)));
    for (let k = 0; k < M; k++) { const a = k / M * 2 * Math.PI; X.push(Math.cos(a) * r, Math.sin(a) * r); }
    const had = new Set();
    for (const [k, a] of id) {
      const i = Math.floor(k / 1000) - 500, j = k % 1000 - 500;
      for (const [u, v] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        const b = id.get(key(i + u, j + v));
        if (b !== undefined) { if (u + v > 0) ed.push(a, b, 0); continue; }
        const q = rim + ((Math.round(Math.atan2(j + v * 0.6, i + u * 0.6) / (2 * Math.PI) * M) % M) + M) % M, h = a * 4096 + q; if (!had.has(h)) { had.add(h); ed.push(a, q, 0); }
      }
    }
    for (let k = 0; k < M; k++) ed.push(rim + k, rim + (k + 1) % M, 1);
    return { s, rim, M, n: X.length / 2, X, ed };
  }
  const cordG = () => { const g = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true); return g; };
  const leadG = () => new THREE.LatheGeometry([[0.0005, -0.5], [0.7, -0.46], [1, -0.2], [1, 0.2], [0.7, 0.46], [0.0005, 0.5]].map(([a, b]) => new THREE.Vector2(a, b)), 7);
  const NM = {};
  const netMats = () => { if (!NM.cord) { NM.cord = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 }); NM.lead = new THREE.MeshStandardMaterial({ color: 0x6b6d72, roughness: 0.55, metalness: 0.6 }); } return NM; };
  const inst = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return o; };
  const tone = (o, n, c, v) => { const q = new THREE.Color(), b = new THREE.Color(c); for (let i = 0; i < n; i++) { const k = 1 + rnd(-v, v); o.setColorAt(i, q.setRGB(b.r * k, b.g * k * (1 + rnd(-0.03, 0.03)), b.b * k)); } };
  samples.push(() => { const g = new THREE.Group(), M = netMats(), a = inst(cordG(), M.cord, 1), b = inst(leadG(), M.lead, 1); tone(a, 1, 0xa08a62, 0.1); a.setMatrixAt(0, new THREE.Matrix4()); b.setMatrixAt(0, new THREE.Matrix4()); g.add(a, b); return g; });
  const GRAV = 17, STEP = 1 / 75, SLACK = 1.16, CS = 0.35, SEC = 40;
  // from: the hand; end: the middle of it as it opens over the spot; floor: the floor there (-999: none); arc, T: its way (A.netWay);
  // r: its size; hold: how long it holds
  VX.netCast = function (from, end, floor, arc, T, r, hold) {
    hold += T; // (by its own clock: the cords give way that long after it is thrown)
    const W = weave(r), n = W.n, ne = W.ed.length / 3, p = new Float32Array(n * 3), q = new Float32Array(n * 3), M = netMats(), w = G.world;
    const gc = cordG(), gl = leadG(), cords = inst(gc, M.cord, ne), leads = inst(gl, M.lead, W.M); tone(cords, ne, 0xa08a62, 0.16);
    put(cords); put(leads);
    const rest = new Float32Array(ne), cut = new Float32Array(ne), im = new Float32Array(n).fill(1); for (let i = W.rim; i < n; i++) im[i] = 0.3; const im0 = im.slice();
    for (let i = 0; i < ne; i++) { const a = W.ed[i * 3], b = W.ed[i * 3 + 1]; rest[i] = Math.hypot(W.X[a * 2] - W.X[b * 2], W.X[a * 2 + 1] - W.X[b * 2 + 1]) * (W.ed[i * 3 + 2] ? 1.02 : SLACK); cut[i] = Math.random() * 0.24 + 0.34 * Math.min(1, Math.hypot(W.X[a * 2], W.X[a * 2 + 1]) / r); }   // (it gives way from the middle out)
    // its way: along flat, across side, up
    const flat = V(end.x - from.x, 0, end.z - from.z), dist = flat.length(); if (dist > 0.05) flat.divideScalar(dist); else flat.set(0, 0, -1);
    const side = V(-flat.z, 0, flat.x), turn = rnd(2.4, 3.4) * (Math.random() < 0.5 ? 1 : -1), ph = rnd(0, 6);
    // the floor under it, felt out a few points a frame while it flies; the walls round the spot, by their direction
    const R = r * 1.2, gn = Math.ceil(R * 2 / CS) + 1, hf = new Float32Array(gn * gn).fill(floor), y1 = end.y - 0.1; let hi = 0;
    const feel = (k) => { for (; k > 0 && hi < gn * gn; k--, hi++) { const x = end.x - R + (hi % gn) * CS, z = end.z - R + Math.floor(hi / gn) * CS, f = w.floorBelow(x, y1, z); hf[hi] = f > -50 ? f : -999; } };
    const lim = new Float32Array(SEC); for (let i = 0; i < SEC; i++) { const a = i / SEC * 2 * Math.PI, d = V(Math.cos(a), 0, Math.sin(a)), h1 = w.raycast(V(end.x, (floor > -900 ? floor : end.y - 1.7) + 0.9, end.z), d, R), h2 = w.raycast(V(end.x, end.y - 0.15, end.z), d, R); lim[i] = Math.max(h1 ? h1.t : R, h2 ? h2.t : R) - 0.05; }
    const shut = lim.some((v) => v < R - 0.1), wall = (o) => { if (!shut) return; const x = p[o] - end.x, z = p[o + 2] - end.z, l = Math.hypot(x, z); if (l < 0.2) return; const m = Math.max(0.1, lim[((Math.round(Math.atan2(z, x) / (2 * Math.PI) * SEC) % SEC) + SEC) % SEC]); if (l > m) { const k = m / l; p[o] = end.x + x * k; p[o + 2] = end.z + z * k; q[o] += (p[o] - q[o]) * 0.5; q[o + 2] += (p[o + 2] - q[o + 2]) * 0.5; } };
    const ax = V(), s2 = V(), c = V();
    const lay = (u) => {
      const k = 1 - u; c.set(from.x + (end.x - from.x) * u, from.y + (end.y - from.y) * u + 4 * arc * u * k, from.z + (end.z - from.z) * u);
      ax.set(flat.x * dist, end.y - from.y + 4 * arc * (1 - 2 * u), flat.z * dist).normalize(); const dn = smooth(0.3, 0.95, u); ax.multiplyScalar(1 - dn); ax.y -= dn; ax.normalize(); s2.crossVectors(ax, side).normalize();
      const o = 0.04 + 0.96 * smooth(0.1, 0.98, u), th = turn * Math.pow(k, 1.4), ct = Math.cos(th), st = Math.sin(th);
      for (let i = 0; i < n; i++) {
        const X = W.X[i * 2], Z = W.X[i * 2 + 1], l = Math.hypot(X, Z) / r, a = Math.atan2(Z, X), fo = 1 - o, g = o * (1 + 0.13 * fo * Math.sin(a * 5 + u * 8 + ph)) + 0.05 * fo * fo * (1 + 0.75 * Math.cos(a * 5 + l * 4 + ph));
        const sw = fo * fo * l * 0.11 * r, x = (X * ct - Z * st) * g + sw * Math.sin(l * 5 - u * 13 + ph), z = (X * st + Z * ct) * g + sw * Math.cos(l * 4 - u * 9 + ph), f = (l - 0.45) * Math.min(r, 3.4) * 0.5 * fo + (l * l * 0.2 + 0.035 * Math.sin(a * 4 + u * 11 + ph) * l) * r;
        p[i * 3] = c.x + side.x * x + s2.x * z + ax.x * f; p[i * 3 + 1] = c.y + side.y * x + s2.y * z + ax.y * f; p[i * 3 + 2] = c.z + side.z * x + s2.z * z + ax.z * f;
        if (u > 0.6) wall(i * 3);
      }
    };
    // the bodies under it: the balls a shot strikes (head, chest, hips ...), each with where it was a step ago
    let balls = [], groups = [], look = 0;
    const seek = () => {
      const old = new Map(balls.map((b) => [b.h, b])); balls = []; groups = [];
      for (const e of E.list) {
        if (!e.alive || !e.hitW || !e.model || (e.model.group && !e.model.group.visible) || Math.hypot(e.pos.x - end.x, e.pos.z - end.z) > r + 3 + (e.radius || 0)) continue;
        // (of a body with a ball to every joint of its legs, the greater ones)
        let top = null; const L = [], H = e.multiPart || e.hitW.length < 15 ? e.hitW : e.hitW.slice().sort((a, b) => b.r - a.r).slice(0, 14);
        for (const h of H) { if (balls.length + L.length > 70) break; const b = old.get(h) || { e, h, x: h.w.x, y: h.w.y, z: h.w.z, dx: 0, dy: 0, dz: 0, pin: -1, jt: rnd(0.1, 0.8) }; L.push(b); if (!top || h.w.y + h.r > top.h.w.y + top.h.r) top = b; }
        // (the topmost of each carries the net: the knot that comes down nearest to it stays on it. A head is narrower than the meshes, and
        // went through them)
        if (top && !L.some((b) => b.top)) top.top = true;
        balls.push(...L); if (L.length) groups.push({ L, x: 0, z: 0, r: 0 });
      }
      for (const [h, b] of old) if (b.pin >= 0 && !balls.includes(b)) unpin(b);
    };
    const unpin = (b) => { if (b.pin >= 0) { im[b.pin] = im0[b.pin]; b.pin = -1; } };
    const pin = (b) => {
      const y = b.y + b.h.r * 0.92; let best = -1, bd = Math.max(W.s * 0.8, b.h.r + 0.1);
      for (let i = 0; i < W.rim; i++) { const d = Math.hypot(p[i * 3] - b.x, p[i * 3 + 2] - b.z); if (d < bd && im[i] > 0) { bd = d; best = i; } }
      if (best < 0 || p[best * 3 + 1] > y + 0.04 || p[best * 3 + 1] < y - 0.7) return;
      b.pin = best; im[best] = 0; b.px = clamp(p[best * 3] - b.x, -b.h.r * 0.4, b.h.r * 0.4); b.pz = clamp(p[best * 3 + 2] - b.z, -b.h.r * 0.4, b.h.r * 0.4);
    };
    const step = (h) => {
      const g = GRAV * h * h;
      for (let i = 0; i < n; i++) { const o = i * 3, vx = (p[o] - q[o]) * 0.985, vy = (p[o + 1] - q[o + 1]) * 0.985, vz = (p[o + 2] - q[o + 2]) * 0.985; q[o] = p[o]; q[o + 1] = p[o + 1]; q[o + 2] = p[o + 2]; p[o] += vx; p[o + 1] += Math.max(-0.3, vy - g); p[o + 2] += vz; }
      const ed = W.ed, gone = t - hold;
      for (const b of balls) if (b.pin >= 0) { const o = b.pin * 3; p[o] = b.x + b.px; p[o + 1] = b.y + b.h.r * 0.92 + 0.02; p[o + 2] = b.z + b.pz; q[o] = p[o] - b.dx; q[o + 1] = p[o + 1] - b.dy; q[o + 2] = p[o + 2] - b.dz; }
      const draw_ = 1 - 0.03 * smooth(0.12, 0.6, t - T);   // (its edge draws in a little once it is down)
      // (how far round each body its balls reach: most knots are near none of them)
      for (const c of groups) { const a = c.L[0]; c.x = a.x; c.z = a.z; let m = 0; for (const b of c.L) m = Math.max(m, Math.hypot(b.x - a.x, b.z - a.z) + b.r); c.r = m * m; }
      for (let it = t - T < 1 ? 5 : 3; it > 0; it--) for (let i = 0; i < ne; i++) {
        if (gone > cut[i]) continue;
        const a = ed[i * 3] * 3, b = ed[i * 3 + 1] * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l2 = x * x + y * y + z * z, L = ed[i * 3 + 2] ? rest[i] * draw_ : rest[i];
        if (l2 <= L * L) continue; const l = Math.sqrt(l2), ma = im[a / 3], mb = im[b / 3]; if (ma + mb <= 0) continue; const k = (l - L) / l / (ma + mb);
        p[a] += x * k * ma; p[a + 1] += y * k * ma; p[a + 2] += z * k * ma; p[b] -= x * k * mb; p[b + 1] -= y * k * mb; p[b + 2] -= z * k * mb;
      }
      const ball = (o, x, y, z, s) => {
        if (im[o / 3] <= 0) return;
        for (const c of groups) { if ((x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) < c.r) for (const b of c.L) {
          const R2 = b.r, dx = x - b.x, dy = y - b.y, dz = z - b.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= R2 * R2 || d2 < 1e-8) continue;
          const d = Math.sqrt(d2), k = (R2 - d) / d * s; p[o] += dx * k; p[o + 1] += dy * k; p[o + 2] += dz * k;
          // (it lies on the body and goes with it, slipping a little)
          const vx = (p[o] - q[o] - b.dx) * 0.35 + b.dx, vy = (p[o + 1] - q[o + 1] - b.dy) * 0.5 + b.dy, vz = (p[o + 2] - q[o + 2] - b.dz) * 0.35 + b.dz; q[o] = p[o] - vx; q[o + 1] = p[o + 1] - vy; q[o + 2] = p[o + 2] - vz;
          if (b.jk) { q[o] -= b.jx * h; q[o + 1] -= b.jy * h; q[o + 2] -= b.jz * h; }
        } }
      };
      if (balls.length) {
        for (let i = 0; i < n; i++) ball(i * 3, p[i * 3], p[i * 3 + 1], p[i * 3 + 2], 1);
        for (let i = 0; i < ne; i++) { const a = ed[i * 3] * 3, b = ed[i * 3 + 1] * 3, x = (p[a] + p[b]) / 2, y = (p[a + 1] + p[b + 1]) / 2, z = (p[a + 2] + p[b + 2]) / 2; for (const c of groups) { if ((x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) < c.r && c.L.some((B) => (x - B.x) * (x - B.x) + (y - B.y) * (y - B.y) + (z - B.z) * (z - B.z) < B.r * B.r)) { ball(a, x, y, z, 0.8); ball(b, x, y, z, 0.8); break; } } }
      }
      for (let i = 0; i < n; i++) {
        const o = i * 3; wall(o);
        const gx = Math.round((p[o] - end.x + R) / CS), gz = Math.round((p[o + 2] - end.z + R) / CS), f = (gx < 0 || gz < 0 || gx >= gn || gz >= gn ? floor : hf[gz * gn + gx]) + (i < W.rim ? 0.012 : 0.03);
        if (p[o + 1] < f) { // (a step's edge it came against from the side holds it there; from over it, it lies on it)
          if (f - p[o + 1] > 0.5 && q[o + 1] < f - 0.3) { p[o] = q[o]; p[o + 2] = q[o + 2]; const g2 = Math.round((p[o] - end.x + R) / CS), g3 = Math.round((p[o + 2] - end.z + R) / CS), f2 = g2 < 0 || g3 < 0 || g2 >= gn || g3 >= gn ? floor : hf[g3 * gn + g2]; if (p[o + 1] < f2 + 0.012) p[o + 1] = f2 + 0.012; }
          else { p[o + 1] = f; q[o + 1] = f; q[o] = p[o] - (p[o] - q[o]) * 0.25; q[o + 2] = p[o + 2] - (p[o + 2] - q[o + 2]) * 0.25; if (i >= W.rim && !down) thud(o, f); }
        }
      }
    };
    let down = false, hits = 0;
    const thud = (o, f) => { hits++; if (Math.random() < 0.4) for (let k = 0; k < 2; k++) G.fx.norm.spawn(p[o], f + 0.04, p[o + 2], rnd(-0.5, 0.5), rnd(0.15, 0.5), rnd(-0.5, 0.5), rnd(0.4, 0.8), 0.05, rnd(0.2, 0.4), 0.42, 0.39, 0.34, 0.24, 0, 2.4); if (hits >= W.M * 0.3) { down = true; G.sfx.netLand(V(end.x, f, end.z), r); } };
    // the drawing: a cord from knot to knot, no thinner than a thread can be seen at that distance
    const mc = cords.instanceMatrix.array, ml = leads.instanceMatrix.array, cp = V();
    const draw = () => {
      G.camera.getWorldPosition(cp); const D = Math.hypot(cp.x - c.x, cp.y - c.y, cp.z - c.z), th = clamp(D * 0.00085, 0.0055, 0.02), gone = t - hold;
      const bar = (m, o, xa, ya, za, x, y, z, l, rad, len) => {
        const dx = x / l, dy = y / l, dz = z / l; let ux, uy, uz; if (dy > 0.9 || dy < -0.9) { ux = 0; uy = dz; uz = -dy; } else { ux = -dz; uy = 0; uz = dx; } const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
        const vx = uy * dz - uz * dy, vy = uz * dx - ux * dz, vz = ux * dy - uy * dx;
        m[o] = ux * rad; m[o + 1] = uy * rad; m[o + 2] = uz * rad; m[o + 3] = 0; m[o + 4] = dx * len; m[o + 5] = dy * len; m[o + 6] = dz * len; m[o + 7] = 0; m[o + 8] = vx * rad; m[o + 9] = vy * rad; m[o + 10] = vz * rad; m[o + 11] = 0; m[o + 12] = xa + dx * len / 2; m[o + 13] = ya + dy * len / 2; m[o + 14] = za + dz * len / 2; m[o + 15] = 1;
      };
      for (let i = 0; i < ne; i++) {
        const a = W.ed[i * 3] * 3, b = W.ed[i * 3 + 1] * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l = Math.hypot(x, y, z) || 1e-5;
        const near = Math.hypot(p[a] - cp.x, p[a + 1] - cp.y, p[a + 2] - cp.z), k = (gone > 0 ? 1 - smooth(cut[i] + 0.1, cut[i] + 0.62, gone) : 1) * (t < T ? 1 : smooth(0.45, 1.0, near));
        bar(mc, i * 16, p[a], p[a + 1], p[a + 2], x, y, z, l, th * k * (W.ed[i * 3 + 2] ? 1.7 : 1), gone > cut[i] ? Math.min(l, rest[i]) : l);
      }
      for (let i = 0; i < W.M; i++) {
        const a = (W.rim + i) * 3, b = (W.rim + (i + 1) % W.M) * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l = Math.hypot(x, y, z) || 1e-5, k = gone > 0 ? 1 - smooth(0.55 + cut[i], 0.85 + cut[i], gone) : 1, near = Math.hypot(p[a] - cp.x, p[a + 1] - cp.y, p[a + 2] - cp.z), s = k * clamp(D * 0.075, 0.75, 1.5) * (t < T ? 1 : smooth(0.45, 1.0, near));
        bar(ml, i * 16, p[a] - x / l * 0.035 * s, p[a + 1] - y / l * 0.035 * s, p[a + 2] - z / l * 0.035 * s, x, y, z, l, 0.021 * s, 0.07 * s);
      }
      cords.instanceMatrix.needsUpdate = true; leads.instanceMatrix.needsUpdate = true;
    };
    let t = 0, acc = 0, creak = rnd(0.3, 0.7), freed = false, drop0 = false;
    lay(0); draw();
    live.push({
      update(dt) {
        if (G.world !== w) return false;
        const was = t; t += dt;
        if (t < T) { feel(Math.ceil(gn * gn / Math.max(6, T / Math.max(dt, 0.004)) * 1.3)); const pr = p.slice(); lay(t / T); for (let i = 0; i < n * 3; i++) q[i] = p[i] - (p[i] - pr[i]) / Math.max(dt, 1e-3) * STEP; draw(); return true; }
        if (!drop0) { // over the spot: let go, the leads flung down first
          drop0 = true; feel(1e9); if (was === 0) { lay(1); q.set(p); }
          for (let i = 0; i < n; i++) { const o = i * 3, l = Math.min(1, Math.hypot(W.X[i * 2], W.X[i * 2 + 1]) / r); q[o] = p[o] - (p[o] - q[o]) * 0.2; q[o + 2] = p[o + 2] - (p[o + 2] - q[o + 2]) * 0.2; q[o + 1] = p[o + 1] + (2 + 5 * l * l) * STEP; }
        }
        if ((look -= dt) <= 0) { look = 0.2; seek(); }
        acc = Math.min(0.08, acc + dt); const k = Math.max(1, Math.floor(acc / STEP));
        for (const b of balls) { const m = b.h.w; b.nx = m.x; b.ny = m.y; b.nz = m.z; b.dx = (m.x - b.x) / k; b.dy = (m.y - b.y) / k; b.dz = (m.z - b.z) / k; if (Math.abs(b.dx) + Math.abs(b.dy) + Math.abs(b.dz) > 0.5) { b.x = m.x; b.y = m.y; b.z = m.z; b.dx = b.dy = b.dz = 0; } b.r = b.e.alive ? Math.max(0.2, b.h.r * 0.98) + 0.03 : 0;
          // (what is under it tears at it)
          b.jt -= dt; b.jk = false; if (b.jt <= 0 && b.e.alive && t < hold) { b.jt = rnd(0.35, 1.1); b.jk = true; b.jx = rnd(-1.5, 1.5); b.jy = rnd(0, 1.3); b.jz = rnd(-1.5, 1.5); } }
        for (let i = 0; acc >= STEP && i < 6; i++) { acc -= STEP; for (const b of balls) { b.x += b.dx; b.y += b.dy; b.z += b.dz; if (b.pin >= 0 ? !b.e.alive || t > hold + 0.05 : false) unpin(b); else if (b.top && b.pin < 0 && b.e.alive && t < hold) pin(b); } step(STEP); }
        for (const b of balls) if (b.jk) b.jk = false;
        draw();
        if (balls.some((b) => b.e.alive) && t < hold && (creak -= dt) <= 0) { creak = rnd(0.5, 1.1); const b = balls[Math.random() * balls.length | 0]; if (b) G.sfx.netCreak(V(b.x, b.y, b.z)); }
        if (!freed && t > hold) { freed = true; if (floor > -900) G.sfx.netFray(V(end.x, floor + 0.4, end.z)); }
        return t < hold + 1.45;
      },
      dispose() { drop(cords); drop(leads); cords.dispose(); leads.dispose(); gc.dispose(); gl.dispose(); },
    });
  };

  // ---- what is held: the net gathered by its middle in the left fist, its folds hanging, the leads knocking together at their ends, the
  // hand line in a few turns over the fist. In its own space the neck is at the origin and it hangs along -y
  let heldNet = null;
  const netHeld = { a: 0, v: 0, b: 0, w: 0, yaw: 0 };
  function netModel() {
    if (heldNet) return heldNet;
    const M = { cord: mk('nCord', { color: 0xa58d62, roughness: 0.95 }), dark: mk('nCord2', { color: 0x6e5c3e, roughness: 0.98 }), line: mk('nLine', { color: 0x8a7550, roughness: 0.95 }), lead: mk('nLead', { color: 0x74767a, roughness: 0.5, metalness: 0.6 }) };
    const pos = (l) => { let n = 0; const L = l.map((g) => (g.index ? g.toNonIndexed() : g)); for (const g of L) n += g.attributes.position.count; const o = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3]]) { const f = new Float32Array(n * s); let i = 0; for (const g of L) { f.set(g.attributes[k].array, i); i += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(f, s)); } return o; };
    const _q = new THREE.Quaternion(), cord = (a, b, r, seg) => { const d = b.clone().sub(a), l = d.length(), g = new THREE.CylinderGeometry(r, r, l * 1.04, seg || 4, 1, true); g.applyQuaternion(_q.setFromUnitVectors(UP, d.divideScalar(l || 1))); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return g; };
    // one layer of folds: rows of knots down a cone, pleated, joined crosswise
    const H = 0.3, layer = (R, rows, cols, f, seed, r, hem) => {
      const at = (k, j) => { const s = k / rows, a = (j + 0.5 * (k % 2)) / cols * 2 * Math.PI, pl = 1 + (0.12 + 0.4 * s) * Math.cos(a * f + seed + s * 1.5) + 0.12 * Math.sin(a * 3 + s * 7 + seed), rr = (0.009 + R * Math.pow(s, 0.85)) * pl; return V(Math.cos(a) * rr, -H * s - 0.012 * s * Math.sin(a * 2 + seed), Math.sin(a) * rr); };
      const L = []; for (let k = 0; k < rows; k++) for (let j = 0; j < cols; j++) { const a = at(k, j); L.push(cord(a, at(k + 1, j), r), cord(a, at(k + 1, j + (k % 2 ? 1 : -1)), r)); }
      const E2 = []; if (hem) for (let j = 0; j < cols; j++) E2.push([at(rows, j), at(rows, j + 1)]);
      return { L, E2 };
    };
    const g = new THREE.Group(), add = (geo, m) => { const o = new THREE.Mesh(geo, m); g.add(o); return o; };
    const A1 = layer(0.062, 11, 24, 5, 0.4, 0.0013, true), A2 = layer(0.04, 9, 18, 4, 2.1, 0.0014, false);
    add(pos(A1.L), M.cord); add(pos(A2.L), M.dark);
    add(pos(A1.E2.map(([a, b]) => cord(a, b, 0.0024, 5))), M.line);
    const LD = []; for (const [a] of A1.E2) { const l = new THREE.CapsuleGeometry(0.0052, 0.013, 3, 8); l.rotateZ(rnd(-0.35, 0.35)); l.rotateX(rnd(-0.35, 0.35)); l.translate(a.x, a.y - 0.009, a.z); LD.push(l); } add(pos(LD), M.lead);
    // the neck where it is wrung together, and the hand line's turns, hung over the back of the fist
    const nk = []; for (let k = 0; k < 7; k++) { const t = new THREE.TorusGeometry(0.0125 - k * 0.0002, 0.0028, 5, 16); t.rotateX(Math.PI / 2 + 0.14); t.translate(0, 0.012 - k * 0.0052, 0); nk.push(t); } add(pos(nk), M.line);
    const co = []; for (let k = 0; k < 4; k++) { const t = new THREE.TorusGeometry(0.044 + 0.004 * (k % 2), 0.0027, 6, 30); t.scale(1, 1.25, 1); t.rotateY(0.25 * k - 0.35); t.rotateZ(0.1 * (k - 1.5)); t.translate(0.012 * (k - 1.5), 0.03, 0.006 * k); co.push(t); }
    const coil = new THREE.Mesh(pos(co), M.line);
    quiet(g); coil.frustumCulled = false; coil.castShadow = false;
    const h = new THREE.Group(); g.position.set(0.03, -0.047, -0.086); coil.position.set(-0.052, -0.04, -0.07); coil.rotation.z = Math.PI / 2; h.add(g); h.add(coil);
    heldNet = g; return g;
  }
  const netProp = () => netModel().parent;
  // it hangs straight down from the fist however that is turned, swinging: sw the swing it is given (rad, fore and aft), and left behind as you turn
  // (the left hand is the right one mirrored: the way down is taken into its space, not its turn out of it)
  const _pm = new THREE.Matrix4(), _dn = new THREE.Vector3(), _hy = new THREE.Vector3(0, -1, 0);
  function netHang(sw, dt, big) {
    const g = heldNet; if (!g || !g.parent) return; const N = netHeld, yaw = P().yaw, dy = U.wrapAngle(yaw - N.yaw); N.yaw = yaw; dt = clamp(dt, 0, 0.05);
    const push = clamp(dy / Math.max(dt, 0.004), -6, 6) * 0.09;
    N.v += ((sw - N.a) * 90 - N.v * 9) * dt; N.a += N.v * dt; N.w += ((push - N.b) * 70 - N.w * 7) * dt; N.b += N.w * dt;
    g.parent.updateWorldMatrix(true, false); const pt = clamp(P().pitch || 0, -0.9, 0.9), a = pt - N.a;
    _dn.set(Math.sin(N.b), -Math.cos(a), Math.sin(a)).transformDirection(_pm.copy(g.parent.matrixWorld).invert()); g.quaternion.setFromUnitVectors(_hy, _dn);
    const s = 1 + big; g.scale.set(s, 1 + big * 0.6, s);
  }
  let netT = 0;
  const swing = (t, lv) => [0.1, 0.24, 0.42, 0.56][lv - 1] * Math.sin(t * 5.4);
  // ---- held: the fist up beside the head with the net hanging from it, swung to and fro to give it way; the arm drawn further back and
  // more of the net let down at each step. Let go: the arm goes round and across, the hand opens at the aim, and it is gone out of it
  const NT = [0.16, 1, 0.12], NC3 = [0.35, 0.055, -0.36];
  CH.move('sk_net_ch', () => {
    const F = KIT.gripFist(), a = Object.assign(CH.fist([0.29, 0.005, -0.46], NT, [0.46, -0.34, -0.22]), { f: F }), b = CH.fist([0.325, 0.03, -0.41], [0.24, 1, 0.2], [0.5, -0.28, -0.14]), c = CH.fist(NC3, [0.34, 1, 0.3], [0.54, -0.22, -0.06]);
    return { take: 0.24, prop: netProp, a, b, c, start: { p: [0.28, -0.5, -0.3], q: a.q, f: F, el: [0.44, -0.55, 0] }, from: { p: [0.23, -0.2, -0.44], q: a.q, f: F, el: [0.43, -0.45, -0.14] }, shake: [0.0006, 0.0012, 0.0022], sway: 0.004,
      tick: (ca, t) => { const g = gather(t); if (ca.prop) ca.prop.visible = t > 0.03; netHeld.lv = g.lv; netHeld.big = (netHeld.big || 0) + ((g.lv > 3 ? 0.4 : (g.lv - 1) * 0.16) - (netHeld.big || 0)) * 0.12; netHang(swing(t, g.lv), t - netT, netHeld.big); netT = t; },
      body: { a: { y: 0.035, r: -0.008, f: -0.004 }, b: { y: 0.07, r: -0.016, f: -0.012, d: 0.008 }, c: { y: 0.11, r: -0.026, f: -0.022, d: 0.016 } } };
  });
  const netGo = (r) => [
    { t: r, p: [0.03, 0.03, -0.6], q: [0.25, 0.1, -0.5], f: 'splay', e: 'i', on: true, el: [0.34, -0.26, -0.3] },
    { t: r + 0.07, p: [-0.06, -0.02, -0.6], q: [0.05, 0.25, -0.25], f: 'splay', e: 'o', el: [0.3, -0.3, -0.3] },
    { t: r + 0.22, p: [-0.03, -0.1, -0.54], q: [-0.1, 0.2, -0.3], f: 'relax', e: 's', el: [0.32, -0.36, -0.26] },
    { t: r + 0.42, p: [0.17, -0.36, -0.42], q: [0.3, 0.2, -1.3], f: 'relax', e: 's', el: [0.42, -0.5, -0.1] },
    { t: r + 0.6, p: 'grip', q: [0.35, 0.35, -2.3], f: 'grip', e: 'q' }];
  const netGone = (r, sw) => (c, t) => { if (c.prop) c.prop.visible = t < r; if (t < r) netHang(sw * Math.min(1, t / r), t < netT ? 0.016 : t - netT, netHeld.big || 0); else netHeld.big = 0; netT = t; };
  CA.move('sk_net', () => { const F = KIT.gripFist(), r = 0.13, w = CH.fist([0.28, 0.02, -0.4], [0.3, 1, 0.3], [0.48, -0.3, -0.12]); return { dur: r + 0.6, rel: r, hit: r, release: true, prop: netProp, tick: netGone(r, -0.5),
    main: [{ t: 0, p: [0.26, -0.24, -0.4], q: w.q, f: F, el: [0.44, -0.46, -0.1] }, { t: 0.07, p: w.p, q: w.q, f: F, e: 'o', el: w.el }].concat(netGo(r)),
    body: [{ t: 0 }, { t: 0.07, y: 0.06, r: -0.014, f: -0.01 }, { t: r + 0.05, y: -0.07, r: 0.016, f: 0.03, p: -0.012, d: 0.014 }, { t: r + 0.6 }], jolt: [[r, 0.03]], snd: [[0, 'cl', 0.9], [0.05, 'sw', 0.35, 0.22]] }; });
  CA.move('sk_net_go', () => { const F = KIT.gripFist(), lv = netHeld.lv || 1, r = 0.1, c = CH.fist(NC3, [0.34, 1, 0.3], [0.54, -0.22, -0.06]), k = [0.8, 1, 1.25, 1.45][lv - 1]; return { dur: r + 0.6, rel: r, hit: r, release: true, prop: netProp, tick: netGone(r, -0.7),
    main: [{ t: 0, p: c.p, q: c.q, f: F, el: c.el }, { t: 0.05, p: [0.24, 0.06, -0.47], q: CH.fist([0.24, 0.06, -0.47], [0.2, 1, -0.1], [0.47, -0.24, -0.14]).q, f: F, e: 'i', el: [0.47, -0.24, -0.14] }].concat(netGo(r)),
    body: [{ t: 0, y: 0.09, r: -0.02, f: -0.016, d: 0.01 }, { t: r + 0.05, y: -0.08 * k, r: 0.02 * k, f: 0.035 * k, p: -0.014 * k, d: 0.018 * k }, { t: r + 0.26, y: -0.03, f: 0.01, d: 0.008 }, { t: r + 0.6 }], jolt: [[r, 0.02 + 0.015 * lv]], snd: [[0, 'sw', 0.4 + 0.12 * lv, 0.26]] }; });
  CA.table({ sk_net_ch: { m: 'sk_net_ch' }, sk_net: { m: 'sk_net' }, sk_net_go: { m: 'sk_net_go' } });

  // ---- its sounds. Held: the cords creaking as it swings, a lead or two; thrown: the air through the meshes, the leads rattling out;
  // down: the leads on the floor one after another, the cords settling; what is under it pulling at them; the knots giving way
  let swT = 0;
  const netSway = (k, a) => {
    k.nz({ buf: 'pink', f: [['bandpass', 420 + 200 * a, 1.1]], g: 0.1 + 0.12 * a, a: 0.04, d: 0.12 });
    if (Math.random() < 0.1 + 0.16 * a) { const f = k.vr(2700, 0.3); k.tn({ f0: f, f1: f * 0.99, g: 0.05, a: 0.001, d: 0.05 }); }
    if (++swT % 5 === 0) k.nz({ f: [['bandpass', k.vr(760, 0.2), 9]], g: 0.3 + 0.2 * a, a: 0.02, d: 0.07 });
  };
  G.sfx.netThrow = (pos, i) => G.sfx.make(pos, 1.0, [0.75, 0.85, 1][i] || 0.75, (k) => {
    const d = 0.3 + 0.07 * i;
    k.nz({ f: [['bandpass', 480, 0.9, 1500 - 180 * i, d * 0.7]], g: 0.9, a: 0.05, d }); k.nz({ t: k.t + 0.06, buf: 'pink', f: [['bandpass', 1100, 0.7, 420, d * 1.4]], g: 0.5, a: 0.09, d: d * 1.5 });
    for (let j = 0; j < 7 + 2 * i; j++) { const f = k.vr(2500, 0.35), t = k.t + 0.03 + Math.random() * d; k.tn({ t, f0: f, f1: f * 0.98, g: 0.05, a: 0.001, d: 0.04 }); k.nz({ t, f: [['bandpass', f * 0.7, 4]], g: 0.12, a: 0.001, d: 0.016 }); }
  }, 0.25);
  G.sfx.netLand = (pos, r) => G.sfx.make(pos, 1.1, 0.85, (k) => {
    k.nz({ buf: 'brown', f: [['lowpass', 380, 0.8]], g: 0.9, a: 0.004, d: 0.2 }); k.nz({ t: k.t + 0.03, buf: 'pink', f: [['bandpass', 1500, 0.6, 600, 0.35]], g: 0.4, a: 0.03, d: 0.4 });
    for (let j = 0; j < 10 + r * 2; j++) { const t = k.t + Math.pow(Math.random(), 1.6) * 0.32, f = k.vr(900, 0.35); k.nz({ t, f: [['bandpass', f, 2.5]], g: 0.4 * Math.random() + 0.12, a: 0.001, d: 0.03 }); k.tn({ t, type: 'triangle', f0: f * 0.32, f1: f * 0.2, g: 0.14, a: 0.001, d: 0.045 }); }
  }, 0.35);
  G.sfx.netThud = (pos) => G.sfx.make(pos, 0.5, 0.7, (k) => { k.tn({ type: 'triangle', f0: 120, f1: 46, fd: 0.1, g: 0.8, a: 0.002, d: 0.2 }); k.nz({ buf: 'brown', f: [['lowpass', 600, 0.8]], g: 1.0, a: 0.002, d: 0.16 }); }, 0.3);
  G.sfx.netCreak = (pos) => G.sfx.make(pos, 0.5, 0.42, (k) => {
    const f = k.vr(118, 0.2); k.tn({ type: 'sawtooth', f0: f, f1: f * k.vr(1.25, 0.12), g: 0.12, a: 0.04, d: 0.22, lp: 1100 }); k.nz({ f: [['bandpass', k.vr(820, 0.25), 8, k.vr(1050, 0.2), 0.2]], g: 0.55, a: 0.04, d: 0.2 });
    if (Math.random() < 0.5) { const g = k.vr(2300, 0.3); k.tn({ t: k.t + 0.1, f0: g, f1: g * 0.98, g: 0.05, a: 0.001, d: 0.05 }); }
  }, 0.25);
  G.sfx.netFray = (pos) => G.sfx.make(pos, 1.1, 0.6, (k) => {
    for (let j = 0; j < 9; j++) { const t = k.t + Math.random() * 0.5; k.nz({ t, f: [['bandpass', k.vr(1900, 0.4), 3]], g: 0.35, a: 0.001, d: 0.018 }); k.tn({ t, type: 'triangle', f0: k.vr(320, 0.4), f1: 150, g: 0.08, a: 0.001, d: 0.03 }); }
    k.nz({ t: k.t + 0.08, buf: 'pink', f: [['bandpass', 1200, 0.7, 500, 0.6]], g: 0.3, a: 0.08, d: 0.6 });
  }, 0.3);
  // where it would come down now, as wide as the step makes it
  function netSpot(sk, s) {
    const r = A.scaleP(sk).r * NET_UP.r[s.lv - 1], w = A.netWay(r);
    s.shownR = s.shownR === undefined ? r : s.shownR + (r - s.shownR) * 0.18;
    return SC.ringAt(V(w.end.x, w.floor === null ? w.end.y - 1.7 : w.floor, w.end.z), s.shownR);
  }

  SC.set({
    sk_net: { k: 'charge', dmg: false, up: NET_UP, spot: netSpot, loop: netSway, go: 'sk_net_go' },
    sk_rail: { k: 'charge', steps: [1, 2], ks: [1, 300 / 190.4, 450 / 190.4], still: true, loop: railHum, step: railStep, go: 'sk_rail_go', off: (s) => { offAt = s.on ? G.game.frameN | 0 : -1; }, say: 'ため中は移動不可・最大で厚さ1mまでの壁を貫通' },
  });
})();
