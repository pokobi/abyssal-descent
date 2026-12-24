'use strict';
// How a weapon looks as it wears (durability.js), without a step anywhere: its materials take one value, the wear (1 - what is left), and
// draw by it - the finish rubbed off to bare steel, then rust, spreading from the same spots as it goes on; wood and polymer scuffed and
// stained. Broken: rust all over, cracks through it, and the shape itself - the barrel or the blade out of true, wire bound round it,
// tape round that.
//   W.wearShow(w, group, core): the weapon w's own model just built (weapons.js W.equip, melee.js); core: what its blade stands in (else
//   the group). W.wearShow(w) alone: the one shown last, broken or mended since. WL.dress(w, group, core): any other model of it
//   (itemanim.js); WL.free(group) when it goes. WL.ground(m, it): a material as it is on the ground for that item (groundlook.js), and
//   WL.mangle(group): the broken shape of a model made for it. WL.ahead(w): that of the one shown, worked out before it breaks, a
//   little at a time. WL.shot(w, muzzle, fwd): what a broken gun's shot throws off.
(function () {
  const W = G.weapons, WL = (G.WearLook = {}), V = (x, y, z) => new THREE.Vector3(x, y, z);
  // ---------------- the surface ----------------
  const HEAD_V = 'varying vec3 vWk, vWn;\n';
  // (in metres of the part's own, so that the spots are as large on every part and stay where they are as it moves)
  const BODY_V = '\nvWk = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); vWn = normal;';
  const HEAD_F = `uniform float uWear, uBrk;
varying vec3 vWk, vWn;
float wkHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wkNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wkHash(i), wkHash(i + vec3(1, 0, 0)), f.x), mix(wkHash(i + vec3(0, 1, 0)), wkHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(wkHash(i + vec3(0, 0, 1)), wkHash(i + vec3(1, 0, 1)), f.x), mix(wkHash(i + vec3(0, 1, 1)), wkHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 wkPerturb(vec3 sp, vec3 sn, vec2 dh, float fd) {
  vec3 sx = dFdx(sp), sy = dFdy(sp), r1 = cross(sy, sn), r2 = cross(sn, sx);
  float det = dot(sx, r1) * fd;
  vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
  return normalize(abs(det) * sn - grad);
}
`;
  // (steel that was bright already goes dull and spotted instead)
  // wkA: where the finish goes first; wkB: where rust takes first (partly the same spots). Each has a line it must pass, and the wear lowers it.
  // wkE: an edge that sticks out - a rounded one by how sharply the surface turns there, a bevelled one by its flat face lying askew to
  // the part's own axes - rubbed bare long before the flats; wkS: thin scratches, most of
  // them along the weapon; wkRub: where hands and cloth polish it, a soft shine and no more
  const BODY_F = `
  float wkH = 0.0;
  if (uWear > 0.002) {
    vec3 wkP = vWk + 3.7;
    float wkPx = length(fwidth(vWk)) + 1e-6, wkFar = clamp(1.6 - wkPx / 0.0006, 0.0, 1.0);
    float wk1 = wkNoise(wkP * 57.0), wk2 = wkNoise(wkP * 190.0), wk3 = mix(0.5, wkNoise(wkP * 640.0), wkFar), wk4 = wkNoise(wkP * 21.0 + 9.0);
    float wkA = wk1 * 0.3 + wk4 * 0.2 + wk2 * 0.3 + wk3 * 0.2, wkB = wkA * 0.45 + wk4 * 0.4 + wk3 * 0.15;
    float wkM = smoothstep(0.25, 0.4, metalness), wkE = 0.0;
#ifndef FLAT_SHADED
    vec3 wkQx = dFdx(vViewPosition), wkQy = dFdy(vViewPosition);
    float wkCv = -(dot(dFdx(vNormal), wkQx) + dot(dFdy(vNormal), wkQy)) / (dot(wkQx, wkQx) + dot(wkQy, wkQy) + 1e-12);
    vec3 wkAn = abs(normalize(vWn));
    wkE = max(smoothstep(90.0, 420.0, wkCv), 0.5 * smoothstep(0.1, 0.2, 1.0 - max(wkAn.x, max(wkAn.y, wkAn.z))) * (1.0 - smoothstep(8.0, 30.0, abs(wkCv)))) * wkFar;
#endif
    float wkS = max(smoothstep(0.8, 0.88, wkNoise(vec3(dot(wkP, vec3(0.55, 0.8, 0.22)) * 620.0, wkP.z * 24.0, wkP.x * 17.0))), smoothstep(0.82, 0.9, wkNoise(vec3(dot(wkP, vec3(0.8, 0.42, -0.43)) * 540.0, wkP.y * 31.0, wkP.z * 15.0 + 4.0)))) * wkFar;
    float wkT = mix(0.84, 0.54, sqrt(uWear)), wkChip = smoothstep(wkT, wkT + 0.06, wkA + wkE * (0.08 + 0.2 * uWear));
    wkChip = max(wkChip, wkS * smoothstep(0.75, 0.35, wk4 + 0.3 * (1.0 - uWear)) * min(1.0, uWear * 1.3) * 0.75);
    float wkRub = smoothstep(0.4, 0.75, wk4 * 0.65 + wk1 * 0.35) * uWear;
    float wkR = mix(0.78, mix(0.47, 0.12, uBrk), pow(uWear, 1.3)), wkRust = smoothstep(wkR, wkR + 0.18, wkB + 0.1 * wkChip * uWear) * (1.0 - 0.6 * wkE * uBrk);
    float wkLit = smoothstep(0.12, 0.35, diffuseColor.g) * wkM, wkDirt = uWear * (0.16 + 0.24 * wk4) * (1.0 + 0.9 * wkLit);
    vec3 wkBase = mix(diffuseColor.rgb * (1.0 - wkDirt), diffuseColor.rgb * 1.12 + 0.012, wkRub * 0.6 * (1.0 - wkLit));
    vec3 wkSteel = mix(vec3(0.2, 0.197, 0.2), wkBase * 0.24, wkLit) * (0.75 + 0.5 * wk3), wkOx = mix(vec3(0.03, 0.013, 0.009), mix(vec3(0.1, 0.031, 0.014), vec3(0.21, 0.08, 0.03), smoothstep(0.5, 0.8, wk1)), clamp(wk3 * 0.55 + wk2 * 0.75 + wk4 * 0.5 - 0.5, 0.0, 1.0));
    vec3 wkScuff = wkBase * 1.35 + 0.02;
    diffuseColor.rgb = mix(wkBase, mix(wkScuff, wkSteel, wkM), wkChip * mix(0.55, 0.92, wkM));
    diffuseColor.rgb = mix(diffuseColor.rgb, wkOx, wkRust * mix(0.5 * uBrk + 0.12 * uWear, 0.95, wkM));
    roughnessFactor = clamp(mix(mix(roughnessFactor + 0.18 * uWear - 0.16 * wkRub, 0.42 + 0.2 * wk3, wkChip * wkM), 0.96, wkRust * mix(0.4, 1.0, wkM)), 0.04, 1.0);
    metalnessFactor = mix(mix(metalnessFactor, 0.92, wkChip * wkM), 0.08, wkRust * wkM);
    wkH = (-0.00007 * wkChip + 0.00016 * wkRust * (wk3 - 0.25) * wkM) * wkFar;
    if (uBrk > 0.5) {
      float wkC = abs(wkNoise(wkP * 33.0 + 5.0) + 0.16 * (wk2 - 0.5) - 0.5), wkW = 0.016 + wkPx * 22.0;
      float wkCr = (1.0 - smoothstep(wkW * 0.5, wkW * 1.6, wkC)) * smoothstep(0.42, 0.54, wk4) * clamp(1.6 - wkPx / 0.0028, 0.0, 1.0);
      diffuseColor.rgb *= 1.0 - 0.93 * wkCr; roughnessFactor = mix(roughnessFactor, 1.0, wkCr); metalnessFactor *= 1.0 - wkCr; wkH -= wkCr * 0.0005 * wkFar;
    }
  }
`;
  const BODY_N = '\nif (uWear > 0.002) normal = wkPerturb(-vViewPosition, normal, vec2(dFdx(wkH), dFdy(wkH)), faceDirection);';
  WL.patch = function (sh) {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD_V).replace('#include <begin_vertex>', '#include <begin_vertex>' + BODY_V);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD_F)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>' + BODY_F)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + BODY_N);
  };
  const MINE = new WeakSet();
  // (one program for each kind of material, whatever the weapon. A copy of one - see-through, pstatus.js - is worn as it is)
  function age(c, U) {
    c.onBeforeCompile = (sh) => { sh.uniforms.uWear = U.w; sh.uniforms.uBrk = U.b; WL.patch(sh); };
    c.customProgramCacheKey = () => 'arm-wear';
    // (a tint laid on it for a moment - pstatus.js - is not what it is made of)
    if (c.userData.baseE !== undefined) delete c.userData.baseE;
    const cl = c.clone; c.clone = function () { return age(cl.call(this), U); };
    MINE.add(c); return c;
  }
  // what wears: not the hands, not what is seen through or glows, not what is drawn in a way of its own
  let NOT = null;
  const wears = (m) => {
    if (!m || !m.isMeshStandardMaterial || MINE.has(m) || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return false;
    if (!NOT) { const M = W.mats || {}; NOT = new Set([M.glove, M.gloveDk, M.sleeve, M.bracer, M.iron, M.lens]); }
    if (NOT.has(m) || (m.transparent && m.opacity < 0.9)) return false;
    const e = m.emissive; return !e || (e.r + e.g + e.b) * m.emissiveIntensity < 0.35;
  };
  WL.wears = wears;
  // what goes with the shape when it is bent: all of it but the hands on it
  const moves = (m) => !!m && !Array.isArray(m) && (MINE.has(m) || wears(m) || (!NOT.has(m) && !m.isShaderMaterial && !(m.userData && m.userData.handDress)));
  const makeU = () => ({ w: { value: 0 }, b: { value: 0 }, of: new WeakMap() });
  const aged = (m, U) => { let c = U.of.get(m); if (!c) { c = m.clone(); if (m.userData.baseE) c.emissive.copy(m.userData.baseE); U.of.set(m, age(c, U)); } return c; };

  // ---------------- the broken shape ----------------
  const REC = new WeakMap();   // a model's group -> { was: [[mesh, its own shape], ...], bind }
  // (what was worked out for a model, by the shapes it is made of: its broken shapes - by the part - and its bindings. The last few, so
  // that one drawn again and again is not worked out each time)
  const KEPT = new Map();
  function keep(key, K) { KEPT.set(key, K); if (KEPT.size > 8) { const [k, old] = KEPT.entries().next().value; KEPT.delete(k); for (const g of old.geo) if (g) g.dispose(); for (const b of old.bind) b[0].dispose(); } }
  // every edge of the model that goes through the plane at t across the axis k, in core's space: the points there (g: a part's shape)
  // (q.t: how far along k each of its points is)
  function along(q, k) { const p = q.g.attributes.position, e = q.m4.elements; q.t = new Float32Array(p.count); for (let i = 0; i < p.count; i++) q.t[i] = e[k] * p.getX(i) + e[k + 4] * p.getY(i) + e[k + 8] * p.getZ(i) + e[k + 12]; }
  function cut(parts, k, t) {
    const out = [], P = [V(), V(), V()];
    for (const q of parts) {
      if (t < q.lo || t > q.hi || q.o.material.transparent) continue;
      const g = q.g, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count;
      if (!q.t) along(q, k);
      for (let i = 0; i + 2 < n; i += 3) {
        const i0 = ix ? ix.getX(i) : i, i1 = ix ? ix.getX(i + 1) : i + 1, i2 = ix ? ix.getX(i + 2) : i + 2, c = (q.t[i0] < t) + (q.t[i1] < t) + (q.t[i2] < t); if (c === 0 || c === 3) continue;
        P[0].fromBufferAttribute(p, i0).applyMatrix4(q.m4); P[1].fromBufferAttribute(p, i1).applyMatrix4(q.m4); P[2].fromBufferAttribute(p, i2).applyMatrix4(q.m4);
        for (let j = 0; j < 3; j++) { const a = P[j], b = P[(j + 1) % 3], x = a.getComponent(k) - t, y = b.getComponent(k) - t; if (x * y < 0) out.push(a.clone().lerp(b, x / (x - y))); }
      }
    }
    return out;
  }
  const BX = new THREE.Box3();
  const partOf = (o, g, m4, k) => { if (!g.boundingBox) g.computeBoundingBox(); BX.copy(g.boundingBox).applyMatrix4(m4); return { o, g, m4, lo: BX.min.getComponent(k), hi: BX.max.getComponent(k), box: BX.clone() }; };
  function partsOf(core) {
    core.updateWorldMatrix(true, true); const inv = core.matrixWorld.clone().invert(), out = [];
    core.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.attributes.position || !moves(o.material)) return;
      out.push(partOf(o, o.geometry, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), 2));
    });
    return out;
  }
  const keyOf = (parts) => parts.map((q) => q.g.id).join();
  // round what is cut there: its middle and its half sizes across, and whether it is round or square; null where nothing is
  function girth(parts, k, t, near) {
    const a = (k + 1) % 3, b = (k + 2) % 3; let pts = cut(parts, k, t); if (near) pts = pts.filter((p) => Math.hypot(p.getComponent(a) - near[0], p.getComponent(b) - near[1]) < near[2]);
    if (pts.length < 3) return null;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of pts) { const x = p.getComponent(a), y = p.getComponent(b); a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b1 = Math.max(b1, y); }
    const c = [(a0 + a1) / 2, (b0 + b1) / 2], h = [Math.max(0.0015, (a1 - a0) / 2), Math.max(0.0015, (b1 - b0) / 2)]; let sq = 0;
    for (const p of pts) sq = Math.max(sq, Math.pow((p.getComponent(a) - c[0]) / h[0], 2) + Math.pow((p.getComponent(b) - c[1]) / h[1], 2));
    return { a, b, c, h, n: sq < 1.2 ? 2 : 5 };
  }
  // the place at angle th round it, off mm further out, at t along the axis
  const round = (G1, k, t, th, off) => { const p = V(), f = (v) => Math.sign(v) * Math.pow(Math.abs(v), 2 / G1.n); p.setComponent(k, t); p.setComponent(G1.a, G1.c[0] + f(Math.cos(th)) * (G1.h[0] + off)); p.setComponent(G1.b, G1.c[1] + f(Math.sin(th)) * (G1.h[1] + off)); return p; };
  let WIRE = null, TAPE = null;
  const binds = () => { if (!WIRE) { const M = W.mats; WIRE = M.steel.clone(); WIRE.color.setHex(0x6a4630); WIRE.roughness = 1; WIRE.metalness = 0.45; TAPE = M.sleeve.clone(); TAPE.color.setHex(0x55503f); TAPE.side = THREE.FrontSide; } };
  // wire: wound round and round, never quite even, its end twisted off and standing out
  function wireAt(g, k, t, turns, r) {
    const L = [], n = Math.round(turns * 14), pitch = r * 2.15;
    for (let i = 0; i <= n; i++) { const u = i / 14; L.push(round(g, k, t + (u - turns / 2) * pitch + 0.0009 * Math.sin(u * 5.1), u * Math.PI * 2, r * (0.8 + 0.7 * Math.abs(Math.sin(u * 2.3))))); }
    const e = L[L.length - 1], out = V(); out.setComponent(g.a, e.getComponent(g.a) - g.c[0]); out.setComponent(g.b, e.getComponent(g.b) - g.c[1]); out.normalize();
    L.push(e.clone().addScaledVector(out, 0.006), e.clone().addScaledVector(out, 0.013).add(V().setComponent(k, 0.004)));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(L, false, 'catmullrom', 0.5), n * 2, r, 5);
  }
  // tape: three turns of a strip, each laid a little aslant over the last
  function tapeAt(g, k, t, w) {
    const P = [], N = [], T = [], I = [], S = 36;
    for (let q = 0; q < 3; q++) {
      const base = P.length / 3, lean = [0.35, -0.3, 0.12][q], at = t + (q - 1) * w * 0.34;
      for (let i = 0; i <= S; i++) {
        const th = i / S * Math.PI * 2, c = round(g, k, 0, th, 0.0009 + q * 0.0006 + 0.0004 * Math.sin(th * 5 + q)), nn = V(); nn.setComponent(g.a, Math.cos(th) / g.h[0]); nn.setComponent(g.b, Math.sin(th) / g.h[1]); nn.normalize();
        for (const s of [-1, 1]) { const p = c.clone().setComponent(k, at + s * w / 2 + Math.sin(th + q) * lean * w * 0.4); P.push(p.x, p.y, p.z); N.push(nn.x, nn.y, nn.z); T.push(i / S * 3, s * 0.2 + q * 0.3); }
        if (i < S) { const j = base + i * 2; I.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); }
      }
    }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); o.setIndex(I); return o;
  }
  // a model broken: from a third of the way out its barrel hangs and turns aside (what stands on the line of sight stays on it), a blade
  // is bent over its flat; then the bindings
  WL.mangle = function (group, core) {
    unmangle(group);
    const melee = !!core; core = core || group; const R = { was: [], bind: null };
    const parts = partsOf(core); if (!parts.length) return;
    const key = keyOf(parts), put = (K) => {
      REC.set(group, R); parts.forEach((q, i) => { const g = K.geo[i], g0 = q.g; if (!g || q.o.material.isMeshBasicMaterial) return; for (const o of [q.o, ...q.o.children.filter((c) => c.isMesh && c.geometry === g0)]) { R.was.push([o, g0]); o.geometry = g; } });   // (with an element's film over it: melee.js)
      R.bind = new THREE.Group(); core.add(R.bind); for (const [g, m] of K.bind) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; R.bind.add(o); }
    };
    const had = KEPT.get(key); if (had) { KEPT.delete(key); KEPT.set(key, had); put(had); return; }
    const it = shape(parts, melee); let r; do r = it.next(); while (!r.done);
    JOBS.delete(key); if (r.value) { keep(key, r.value); put(r.value); }
  };
  // (worked out a part at a time. null: too short a thing to bend)
  function* shape(parts, melee) {
    const K = { geo: [], bind: [] };
    const all = new THREE.Box3(); for (const q of parts) all.union(q.box); const s = all.getSize(V());
    // (the axis it runs along, and which way is out: a gun's -z; a blade's longest side, away from the hand at the origin)
    let k = 2; if (melee) { k = s.y >= s.x && s.y >= s.z ? 1 : s.z >= s.x ? 2 : 0; for (const q of parts) { q.lo = q.box.min.getComponent(k); q.hi = q.box.max.getComponent(k); } }
    const lo = all.min.getComponent(k), hi = all.max.getComponent(k), out = !melee ? -1 : Math.abs(hi) >= Math.abs(lo) ? 1 : -1, L = out < 0 ? -lo : hi; if (!(L > 0.08)) return null;
    const a = (k + 1) % 3, b = (k + 2) % 3, s0 = L * 0.36;
    // (a gun: down (y) and a little aside (x), all of it under the line of sight, none on it. A blade: over its thin side)
    const flat = melee ? (s.getComponent(a) < s.getComponent(b) ? a : b) : 1, side = melee ? -1 : 0, tip = L * (melee ? 0.045 : 0.032);
    const end = girth(parts, k, out * L * 0.97, null), yb = !melee && end ? (end.a === 1 ? end.c[0] : end.c[1]) : 0, yt = yb + 0.045;
    const im = new THREE.Matrix4(), v = V(); yield;
    for (const [n, q] of parts.entries()) {
      const far = out < 0 ? -q.lo : q.hi; if (far <= s0) continue;
      const g = q.g.clone(), p = g.attributes.position; g.userData = {}; im.copy(q.m4).invert();
      for (let i = 0; i < p.count; i++) {
        if (i % 2000 === 1999) yield;
        v.fromBufferAttribute(p, i).applyMatrix4(q.m4); const u = (out * v.getComponent(k) - s0) / (L - s0); if (u <= 0) continue;
        const f = tip * u * u * (melee ? 1 : 1 - THREE.MathUtils.smoothstep(v.y, yb + 0.012, yt));
        v.setComponent(flat, v.getComponent(flat) - f); if (side >= 0) v.setComponent(side, v.getComponent(side) + f * 0.45);
        v.applyMatrix4(im); p.setXYZ(i, v.x, v.y, v.z);
      }
      yield; p.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); K.geo[n] = g; yield;
    }
    // (the bindings lie on it as it is bent)
    binds(); const bent = parts.map((q, n) => partOf(q.o, (!q.o.material.isMeshBasicMaterial && K.geo[n]) || q.g, q.m4, k));
    for (const q of bent) { yield; along(q, k); }
    const near = melee ? null : end ? [end.c[0], end.c[1], 0.055] : [0, 0, 0.055];
    const about = (t) => girth(bent, k, t, near) || girth(bent, k, t, null), fat = (g) => (g ? Math.max(g.h[0], g.h[1]) : 9);
    // (a gun: round its fore part; a blade: where it is narrowest past the hand, clear of a guard)
    let kt = 0.6; if (melee) { let least = 8; kt = 0.3; for (const u of [0.26, 0.3, 0.34, 0.38, 0.42]) { yield; const f = fat(about(out * L * u)); if (f < least - 0.001) { kt = u; least = f; } } }
    const kw = kt + (melee ? 0.1 : 0.16); yield;
    const w1 = about(out * L * kw); yield; const t1 = about(out * L * kt); yield;
    if (w1) { K.bind.push([wireAt(w1, k, out * L * kw, 6, 0.0013), WIRE]); yield; }
    if (t1) K.bind.push([tapeAt(t1, k, out * L * kt, 0.02), TAPE]);
    return K;
  }
  // The shape a weapon will have once it breaks, made ahead - from its warning on - a millisecond or so of a frame at a time, so that
  // nothing is held as it breaks. (key -> what is left to do of it)
  const JOBS = new Map(); let tm = 0;
  function work() {
    tm = 0; const [key, it] = JOBS.entries().next().value || []; if (!it) return;
    try { const t = performance.now(); let r; do r = it.next(); while (!r.done && performance.now() - t < 1); if (r.done) { JOBS.delete(key); if (r.value) keep(key, r.value); } } catch (e) { JOBS.delete(key); }   // (made as it breaks, then)
    if (JOBS.size) tm = setTimeout(work, 30);
  }
  WL.ahead = function (w) {
    const h = [HELD.gun, HELD.blade].find((q) => q && q.w === w), k = W.wearK(w); if (!h || !bends(w) || !(k > 0 && k <= G.Dur.LOW)) return;
    const parts = partsOf(h.core || h.group), key = keyOf(parts); if (!parts.length || KEPT.has(key) || JOBS.has(key)) return;
    JOBS.set(key, shape(parts, !!h.core)); if (!tm) tm = setTimeout(work, 30);
  };
  function unmangle(group) {
    const R = REC.get(group); if (!R) return; REC.delete(group);
    for (const [o, g] of R.was) o.geometry = g; R.bind.removeFromParent();
  }
  WL.free = unmangle;

  // ---------------- a weapon's own model ----------------
  const OF = new WeakMap(), HELD = {};   // (w -> its value and its materials; the model last shown of a gun, and of a blade: both stand ready at once)
  const recOf = (w) => { let u = OF.get(w); if (!u) OF.set(w, (u = makeU())); return u; };
  const now = (w, u) => { const k = W.wearK(w); u.w.value = 1 - k; u.b.value = k <= 0 ? 1 : 0; };
  // (what has a shape to bend and bind: not fists)
  const bends = (w) => w.def.model !== 'fists';
  WL.dress = function (w, group, core) {
    const u = recOf(w), tick = () => now(w, u); now(w, u);
    group.traverse((o) => { if (!o.isMesh || Array.isArray(o.material) || !wears(o.material)) return; o.material = aged(o.material, u); o.onBeforeRender = tick; });
    if (W.wearK(w) <= 0 && bends(w)) { try { WL.mangle(group, core); } catch (e) { console.warn('wearlook', w.id, e); } } else unmangle(group);
  };
  W.wearShow = function (w, group, core) {
    if (!w || !G.Dur.wears(w)) return;
    const s = w === G.player.melee ? 'blade' : 'gun', h = HELD[s];
    if (group) { if (h && h.group !== group) unmangle(h.group); HELD[s] = { w, group, core }; } else if (!h || h.w !== w) return;
    WL.dress(w, HELD[s].group, HELD[s].core); WL.ahead(w);
  };

  // ---------------- on the ground ----------------
  // (a set for each hundredth of wear there is: every weapon worn as far shares it)
  const STEP = new Map();
  WL.ground = function (m, it) {
    const k = W.wearK(it), n = k <= 0 ? 'x' : Math.ceil(k * 100); if (n === 100 || !wears(m) || m === WIRE || m === TAPE) return m;
    let u = STEP.get(n); if (!u) { STEP.set(n, (u = makeU())); u.w.value = n === 'x' ? 1 : 1 - n / 100; u.b.value = n === 'x' ? 1 : 0; }
    return aged(m, u);
  };

  // ---------------- its shaders, ahead of time (warmup.js) ----------------
  // one mesh of each kind of surface among what is under root that wears, worn
  WL.warm = function (root) {
    const g = new THREE.Group(), u = makeU(), had = new Set(); u.w.value = 0.5;
    root.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material) || !wears(o.material)) return; const m = o.material;
      const k = [!!m.map, !!m.normalMap, !!m.roughnessMap, !!m.metalnessMap, !!m.aoMap, !!m.emissiveMap, m.transparent, m.side, m.vertexColors, m.flatShading, Object.keys(o.geometry.attributes).sort().join()].join(); if (had.has(k)) return; had.add(k);
      const c = new THREE.Mesh(o.geometry, aged(m, u)); c.frustumCulled = false; g.add(c);
    });
    return g;
  };

  // ---------------- a broken gun's shot ----------------
  // sparks thrown off the breech and a thread of black smoke, a dry crack over the shot; none closer together than 0.07 s
  let at = -1;
  const _q = V();
  WL.shot = function (w, muzzle, fwd) {
    if (W.wearK(w) > 0) return; const t = performance.now(); if (t - at < 70 && t >= at) return; at = t;
    if (G.sfx.armSpoil) G.sfx.armSpoil();
    if (!muzzle) return;
    G.fx.sparks(_q.copy(muzzle).addScaledVector(fwd, -0.12), fwd, 5, 0xffa040, 3.2);
    for (let i = 0; i < 2; i++) G.fx.norm.spawn(muzzle.x, muzzle.y, muzzle.z, fwd.x * 1.1 + (Math.random() - 0.5) * 0.4, 0.7 + Math.random() * 0.5, fwd.z * 1.1 + (Math.random() - 0.5) * 0.4, 0.55 + Math.random() * 0.4, 0.05, 0.34, 0.02, 0.018, 0.016, 0.42, -0.5, 1);
  };
})();
