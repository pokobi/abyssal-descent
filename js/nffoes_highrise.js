'use strict';
// The two foes of 建設中の高層ビル, all of them here: what they are (their numbers, G.ENEMIES, and their variants), their bodies, how they get about,
// their blows (foemoves.js), what comes off them and how they sound.
//   下りてこない鉄骨工   a steel erector: wide trousers gathered at the calf, split-toed boots, a harness of orange webbing, a towel about his neck; goggles and a
//               mask with two filters under a white helmet. A rivet gun in both hands, its air from a bottle on his back: six rivets, red hot, swept
//               from one side to the other; the hook of his safety line flung round him at whoever comes close
//   火を止めない溶接工       a heavy man in hides: jacket, apron to the shin, gauntlets; two gas bottles on his back, a cutting torch. He wears his mask tipped up, and
//               nods it shut before he strikes: a spray of sparks before him, or a cut drawn along the floor, that runs to you and stays hot a while
// What they do in their walk and their waiting is worked out by each screen from how the foe moves there.
// (Read after fieldvars.js and foemoves_*.js: the variants are made here, by the same sum.)
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, H = X.HB, MV = G.FoeMoves, FV = G.FOE_VARY;
  if (!H || !MV) return;
  const { gk, sculpt, paint, xf, cmerge, flipX, sheet, put, joint, coat, mkMat, clock, fbm, vn, skeleton, trunkFn, pelvisFn, thighFn, shinFn, footFn, upperArmFn, forearmFn, handFn, headFn, deadSkin, HAND, reach, step, gait } = H;
  const SS = () => G.GFX.S, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos;
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1), sm = (k) => k * k * (3 - 2 * k), lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a)));

  // ---------------------------------------------------------------- what they are
  const base = { variant: 'field', vicon: '', flyer: false, hover: false, big: false, elem: null, el: null, elRes: null, shield: 0, revive: false, dodge: false, aura: false, undead: false, frontArmor: 0, split: false, web: false, cloak: false, blink: false, color: null, eye: null, orn: null, special: false, fieldFoe: true, fields: ['highrise'] };
  const add = (o) => {
    const d = Object.assign({}, base, o); d.minArea = d.unlockK * 5 + 1; d.desc += '\n【建設中の高層ビル限定】'; G.ENEMIES.push(d);
    // (its variants, as fieldvars.js makes those of the foes before it)
    const F = G.FieldVars, tier = (r) => (G.RARITY && G.RARITY[r] ? G.RARITY[r].tier : 0); if (!F || !FV) return d;
    for (const v of G.ENEMY_VARIANTS) {
      if (v.key === 'normal') continue; if (!F.fits(d, v.key)) { F.left.push([d.id, v.key]); continue; }
      const s = FV.vary(d, v), unlockK = FV.unlockK[v.key], [text, home] = d.desc.split('\n');
      G.ENEMIES.push(Object.assign({}, d, s, { id: d.id + '_' + v.key, base: d.id, variant: v.key, unlockK, minArea: unlockK * 5 + 1, rarity: tier(d.rarity) > tier(s.rarity) ? d.rarity : s.rarity, desc: text + FV.varyDesc(v) + FV.elDesc(v.el) + (home ? '\n' + home : '') }));
    }
    return d;
  };
  add({ id: 'ff_rigger', plan: 'villager', look: 'rigger', hr: 'rigger', name: '下りてこない鉄骨工', icon: '🔩', hp: 120, dmg: 12, speed: 4.6, size: 1, attack: 'rivets', range: 20, cd: 2.8, ai: 'ranged', h: 1.9, undead: true, sound: 'groan', pitch: 0.95, unlockK: 0, rarity: 'common', eye: '#ffb45a',
    desc: '足場に取り残された作業員。焼けたリベットを左右に撃ち流し、近づくと命綱のフックを振り回す。' });
  add({ id: 'ff_welder', plan: 'villager', look: 'welder', hr: 'welder', name: '火を止めない溶接工', icon: '🔥', hp: 185, dmg: 15, speed: 4.0, size: 1, attack: 'shower', range: 9, cd: 2.8, ai: 'melee', h: 1.95, undead: true, el: 'fire', elRes: { fire: 0.5 }, elem: 'fire', sound: 'groan', pitch: 0.62, unlockK: 1, rarity: 'uncommon', eye: '#9fd0ff',
    desc: '溶接の面を下ろすと攻撃してくる。目の前に火花を浴びせ、離れた相手には床を焼き切る溶断を走らせる。どちらも炎上する。' });
  G.ENEMY_BY_ID = Object.fromEntries(G.ENEMIES.map((e) => [e.id, e]));
  // ---------------------------------------------------------------- shapes (cord, tubeOf, tubeOn: as fieldfoes_c.js has them)
  const _p = V(), _q = V(), _t = V(), _u = V(), _s = V();
  const crv = (P, t, out) => {
    const n = P.length - 1, x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), k = x - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)], k2 = k * k, k3 = k2 * k;
    const f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * k + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * k2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * k3);
    return out.set(f(0), f(1), f(2));
  };
  function cord(P, r, o) {
    o = o || {}; const sides = o.sides || 6, rings = o.rings || Math.max(4, (P.length - 1) * 5), flat = o.flat || 1, rad = typeof r === 'number' ? () => r : r, pos = [], nor = [], uv = [], idx = [];
    _u.set(...(o.up || [0.13, 0.98, 0.11])).normalize();
    for (let j = 0; j <= rings; j++) {
      const t = j / rings; crv(P, t, _p); crv(P, Math.min(1, t + 0.004), _t); crv(P, Math.max(0, t - 0.004), _q); _t.sub(_q).normalize();
      _u.addScaledVector(_t, -_u.dot(_t)); if (_u.lengthSq() < 1e-6) _u.set(_t.y, _t.z, _t.x).addScaledVector(_t, -(_t.y * _t.x + _t.z * _t.y + _t.x * _t.z)); _u.normalize(); _s.crossVectors(_t, _u);
      const R = Math.max(0.0004, rad(t));
      for (let i = 0; i < sides; i++) { const a = i / sides * TAU, c = cos(a), s = sin(a); pos.push(_p.x + (_s.x * c + _u.x * s * flat) * R, _p.y + (_s.y * c + _u.y * s * flat) * R, _p.z + (_s.z * c + _u.z * s * flat) * R); const nx = _s.x * c * flat + _u.x * s, ny = _s.y * c * flat + _u.y * s, nz = _s.z * c * flat + _u.z * s, l = Math.hypot(nx, ny, nz) || 1; nor.push(nx / l, ny / l, nz / l); uv.push(i / sides, t * rings * 0.2); }
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + (i + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides); }
    if (!o.open) for (const e of [0, 1]) { const t0 = e ? 1 : 0; crv(P, t0, _p); const c = pos.length / 3; crv(P, e ? 0.99 : 0.01, _q); _t.subVectors(_p, _q).normalize(); pos.push(_p.x, _p.y, _p.z); nor.push(_t.x, _t.y, _t.z); uv.push(0, 0); const f = e * rings * sides, first = pos.length / 3; for (let i = 0; i < sides; i++) { pos.push(pos[(f + i) * 3], pos[(f + i) * 3 + 1], pos[(f + i) * 3 + 2]); nor.push(_t.x, _t.y, _t.z); uv.push(0, 0); } for (let i = 0; i < sides; i++) { const a = first + i, b = first + (i + 1) % sides; if (e) idx.push(c, a, b); else idx.push(c, b, a); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  // A sleeve, a trouser leg: one cloth from the shoulder to the cuff, over the joint in its middle. fn: its shape laid out straight, in the
  // upper part's space; Y: where its rings lie, from the top (the first: how high its rounded end stands over the shoulder); yj: the height
  // of the joint, band: how far to either side of it the bend is spread; hem(a): how much higher its last ring stands. A ring has one turn
  // (w: 0 the upper part's .. 1 the lower's), its points their place and the way they face
  function tubeOf(fn, Y, NC, q) {
    const W = NC + 1, R = [], yb = Y[Y.length - 1]; for (let k = 0; k <= q.cap; k++) R.push([0, PI / 2 * (1 - k / (q.cap + 1))]); for (let k = 1; k < Y.length; k++) R.push([Y[k], 0]);
    const n1 = R.length, NR = n1 + 3, A = { W, NR, w: new Float32Array(NR), p: new Float32Array(W * NR * 3), n: new Float32Array(W * NR * 3), uv: new Float32Array(W * NR * 2), col: new Float32Array(W * NR * 3), idx: [], yj: q.yj }, o = [0, 0, 0];
    for (let j = 0; j < NR; j++) {
      const inn = j - n1 + 1, J = Math.min(j, n1 - 1), [y0, ph] = R[J]; A.w[j] = seg(q.yj + q.band - y0, 0, q.band * 2);
      for (let i = 0; i < W; i++) {
        const a = (i % NC) / NC * TAU, v = j * W + i, cy = sin(ph), cr = cos(ph), y1 = y0 + (q.hem ? q.hem(a) * seg(y0, yb + 0.05, yb) : 0); let r = 0.16;
        if (inn > 0) { const f = (n1 - 1) * W + i; for (let c = 0; c < 3; c++) A.col[v * 3 + c] = A.col[f * 3 + c] * (0.6 - 0.15 * inn); const k = 1 - q.inner / (Math.hypot(A.p[f * 3], A.p[f * 3 + 2]) || 1); A.p[v * 3] = A.p[f * 3] * k; A.p[v * 3 + 1] = A.p[f * 3 + 1] + (inn === 1 ? 0.001 : 0.022 * (inn - 1)); A.p[v * 3 + 2] = A.p[f * 3 + 2] * k; A.n.set(inn === 1 ? [-sin(a) * 0.5, -0.87, -cos(a) * 0.5] : [-sin(a), 0, -cos(a)], v * 3); A.uv.set([A.uv[f * 2], A.uv[f * 2 + 1]], v * 2); continue; }
        for (let k = 0; k < 60 && r > 0.01; k++) { const d = fn(sin(a) * cr * r, y1 + cy * r, cos(a) * cr * r); if (d < 0.0004) break; r -= Math.max(0.0006, d * 0.72); }
        const x = sin(a) * cr * r, y = y1 + cy * r, z = cos(a) * cr * r, h = 0.0035, d0 = fn(x, y, z); let nx = fn(x + h, y, z) - d0, ny = fn(x, y + h, z) - d0, nz = fn(x, y, z + h) - d0; const l = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l;
        const a1 = c01(fn(x + nx * 0.018, y + ny * 0.018, z + nz * 0.018) / 0.018), a2 = c01(fn(x + nx * 0.05, y + ny * 0.05, z + nz * 0.05) / 0.05), oc = (0.5 + 0.5 * a1) * (0.72 + 0.28 * a2);
        A.p.set([x, y, z], v * 3); A.n.set([nx, ny, nz], v * 3); A.uv.set([i / NC * 0.34 * q.uv, (y0 + cy * 0.07) * q.uv], v * 2); q.col(x, y, z, nx, ny, nz, o); for (let c = 0; c < 3; c++) A.col[v * 3 + c] = Math.pow(o[c], 2.2) * oc;
      }
    }
    for (let j = 0; j < NR - 1; j++) for (let i = 0; i < NC; i++) { const p = j * W + i, r = p + W; A.idx.push(p, r, p + 1, p + 1, r, r + 1); }
    return A;
  }
  // a cloth laid anew as the joints under it turn is laid when it is drawn, after whatever has moved them: a blow, a blow taken, a fall.
  // One behind you is left as it is
  const unseen = (b) => { const C = b.on && G.camera; if (!C) return false; const c = C.matrixWorld.elements, dx = b.px - c[12], dy = b.py + 1 - c[13], dz = b.pz - c[14]; return dx * dx + dy * dy + dz * dz > 9 && dx * c[8] + dy * c[9] + dz * c[10] > 1.5; };
  const sew = (parent, geo, mat, lay) => { const mesh = put(parent, geo, mat), up0 = mesh.updateMatrixWorld; mesh.updateMatrixWorld = function (f) { lay(); return up0.call(this, f); }; return { mesh, geo }; };
  const clothGeo = (A, pa, na, name, r, y) => { const g = new THREE.BufferGeometry(), ps = new THREE.BufferAttribute(pa, 3), nr = new THREE.BufferAttribute(na, 3); ps.setUsage(THREE.DynamicDrawUsage); nr.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', ps); g.setAttribute('normal', nr); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(A.uv), 2)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(A.col), 3)); g.boundingSphere = new THREE.Sphere(V(0, y, 0), r); g.name = name; return g; };
  // a sleeve or a leg over its joint: each ring of it turned about the joint by its share of the bend
  const QI = new THREE.Quaternion(), QR = new THREE.Quaternion(), MR = new THREE.Matrix4();
  function tubeOn(upper, lower, A, mat, b, flip, name) {
    const p0 = new Float32Array(A.p), n0 = new Float32Array(A.n), pa = new Float32Array(p0), na = new Float32Array(n0), W3 = A.W * 3; if (flip) for (let i = 0; i < p0.length; i += 3) { p0[i] = -p0[i]; n0[i] = -n0[i]; }
    pa.set(p0); na.set(n0); const geo = clothGeo(A, pa, na, name, 0.75, -0.35), at = geo.attributes, jx = lower.position.x, jy = lower.position.y, jz = lower.position.z; let qx = 0, qy = 0, qz = 0, laid = false;
    if (flip) { const I = A.idx.slice(); for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } geo.setIndex(I); } else geo.setIndex(A.idx);
    return sew(upper, geo, mat, () => {
      const q = lower.quaternion; if ((Math.abs(q.x - qx) < 2e-4 && Math.abs(q.y - qy) < 2e-4 && Math.abs(q.z - qz) < 2e-4) || (laid && unseen(b))) return; laid = true; qx = q.x; qy = q.y; qz = q.z;
      for (let j = 0, i = 0; j < A.NR; j++) {
        const w = A.w[j]; if (w <= 0) { i += W3; continue; } QR.copy(QI).slerp(q, w); const m = MR.makeRotationFromQuaternion(QR).elements, a = m[0], d = m[1], g = m[2], b1 = m[4], e = m[5], h = m[6], c = m[8], f = m[9], k = m[10];
        for (const E1 = i + W3; i < E1; i += 3) {
          const x = p0[i] - jx, y = p0[i + 1] - jy, z = p0[i + 2] - jz, X = n0[i], Y = n0[i + 1], Z = n0[i + 2];
          pa[i] = jx + a * x + b1 * y + c * z; pa[i + 1] = jy + d * x + e * y + f * z; pa[i + 2] = jz + g * x + h * y + k * z; na[i] = a * X + b1 * Y + c * Z; na[i + 1] = d * X + e * Y + f * Z; na[i + 2] = g * X + h * Y + k * Z;
        }
      }
      at.position.needsUpdate = at.normal.needsUpdate = true;
    });
  }
  const flat = (c, j) => (x, y, z, nx, ny, nz, o) => { const k = 1 + (j || 0) * (fbm(x * 40, y * 40, z * 40) - 0.5) * 2; o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; };
  const named = (Gm) => { for (const k in Gm) if (Gm[k] && Gm[k].isBufferGeometry) Gm[k].name = k; return Gm; };
  const bx = (w, h, d, x, y, z, r) => xf(new THREE.BoxGeometry(w, h, d), [x, y, z], r || [0, 0, 0]);
  const rod = (r0, r1, l, n, p, r) => xf(new THREE.CylinderGeometry(r0, r1, l, n || 10), p || [0, 0, 0], r || [0, 0, 0]);

  // what each frame a foe of these tells its own body: how fast it really goes, how far along its stride it is, how far it has risen
  const feeder = (stride) => ({ on: false, v: 0, m: 0, ph: 0, seed: Math.random() * 97, rise: 1, rT: 0, px: 0, pz: 0, stride, rock: 0, rockV: 0, near: 0 });
  const feed = (e, b, dt) => {
    const p = e.pos, s = e.model.scale || 1;
    if (b.on && dt > 1e-5) {
      const d = Math.min(Math.hypot(p.x - b.px, p.z - b.pz), 14 * dt), v = d / dt, top = e.speed > 0 ? e.speed : e.def.speed;
      b.v = U.damp(b.v, v, 10, dt); b.m = U.damp(b.m, c01(b.v / (top * 0.42)), 12, dt); b.ph += d / s * TAU / b.stride;
      b.fw = U.damp(b.fw === undefined ? 1 : b.fw, d > 1e-4 ? cl(((p.x - b.px) * sin(e.yaw) + (p.z - b.pz) * cos(e.yaw)) / d, -1, 1) : 1, 9, dt);
    }
    b.px = p.x; b.py = p.y; b.pz = p.z; b.s = s; b.on = true;
    if (e.state === 'spawn') { b.rT += dt; b.rise = c01(b.rT / 0.9); } else b.rise = 1;
  };
  const winding = (b, a, dt) => (b.wd = Math.max(a.wind || 0, (b.wd || 0) - dt * 6));   // (a skill's wind-up, foeskill.js: let down in a sixth of a second)
  // the pose of a blow is the body's own, reached for afresh; handed over as what it adds to the pose it had, so that one broken off lets go little by little
  const layOver = (list, q, fn) => {
    const S0 = list.map((o) => [o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z]); fn(); const wr = (v) => v - TAU * Math.round(v / TAU);
    for (let i = 0; i < list.length; i++) {
      const o = list[i], s = S0[i], p = [o.position.x, o.position.y, o.position.z], r = [o.rotation.x, o.rotation.y, o.rotation.z]; o.position.set(s[0], s[1], s[2]); o.rotation.set(s[3], s[4], s[5]);
      for (let k = 0; k < 3; k++) { const ax = 'xyz'[k]; if (p[k] !== s[k]) q.add(o.position, ax, p[k] - s[k]); if (r[k] !== s[k + 3]) q.add(o.rotation, ax, wr(r[k] - s[k + 3])); }
    }
  };

  // a skirt over the legs under it: at each height, all round, it hangs no nearer than what the thighs and shins there reach to
  const skirtOn = (hips, L, geo0, mat, b, P, RR0) => {
    const src = geo0.attributes.position.array, geo = geo0.clone(), pa = geo.attributes.position, n = pa.count, sa = new Float32Array(n), ca = new Float32Array(n), r0 = new Float32Array(n), inn = new Float32Array(n), nm = geo0.attributes.normal.array; pa.setUsage(THREE.DynamicDrawUsage); let was = '', laid = false;
    for (let i = 0; i < n; i++) { const x = src[i * 3], z = src[i * 3 + 2], r = Math.hypot(x, z) || 1e-6; sa[i] = x / r; ca[i] = z / r; r0[i] = r; inn[i] = nm[i * 3] * sa[i] + nm[i * 3 + 2] * ca[i] < 0 ? -0.007 : 0; } geo.boundingSphere = new THREE.Sphere(V(0, -0.2, 0), 0.75);
    const q = V(), pts = [0, 1].map(() => [V(), V(), V()]), RR = RR0 || [0.092, 0.066, 0.05], NB = 24, Y0 = 0.14, DY = 0.026, bx0 = new Float32Array(NB * 2), bz = new Float32Array(NB * 2), br = new Float32Array(NB * 2);
    return sew(hips, geo, mat, () => {
      const key = L.map((l) => [l.hip.rotation.x, l.hip.rotation.y, l.hip.rotation.z, l.kn.rotation.x].map((v) => v.toFixed(3)).join()).join(); if (key === was || (laid && unseen(b))) return; was = key; laid = true;
      L.forEach((l, i) => { const p = pts[i]; p[0].copy(l.hip.position); l.hip.updateMatrix(); l.kn.updateMatrix(); p[1].copy(l.kn.position).applyMatrix4(l.hip.matrix); p[2].set(0, -P.L2, 0).applyMatrix4(l.kn.matrix).applyMatrix4(l.hip.matrix); });
      for (let k = 0; k < NB; k++) for (let s = 0; s < 2; s++) {
        const y = Y0 - k * DY, p = pts[s], i = k * 2 + s; br[i] = -1; let far = -1;
        for (let j = 0; j < 2; j++) { const a = p[j], c = p[j + 1], u = c01((y - a.y) / (c.y - a.y || 1e-4)); if (j === 0 ? y < c.y : y > a.y) continue; q.copy(a).lerp(c, u); const d = q.x * q.x + q.z * q.z; if (d > far) { far = d; bx0[i] = q.x; bz[i] = q.z; br[i] = lerp(RR[j], RR[j + 1], u) * Math.min(1.9, a.distanceTo(c) / Math.max(1e-3, a.y - c.y)) * (y > a.y ? c01(1 - (y - a.y) / 0.12) : 1); } }
        // (cloth off a knee held up falls straight from it)
        if (k && br[i - 2] > 0 && bz[i - 2] > bz[i]) { bz[i] = lerp(bz[i - 2], bz[i], 0.12); bx0[i] = lerp(bx0[i - 2], bx0[i], 0.12); br[i] = Math.max(br[i], br[i - 2] * 0.94); }
      }
      const A = pa.array;
      for (let i = 0; i < n; i++) { const f = cl((Y0 - src[i * 3 + 1]) / DY, 0, NB - 1.001), k = f | 0, u = f - k; let need = 0; for (let s = 0; s < 2; s++) { const a = k * 2 + s, c = a + 2, X0 = lerp(bx0[a], bx0[c], u), Z0 = lerp(bz[a], bz[c], u), R0 = lerp(br[a], br[c], u); if (R0 > 0) need = Math.max(need, X0 * sa[i] + Z0 * ca[i] + R0); } const e0 = c01((need + inn[i] - r0[i] + 0.03) / 0.06), r = lerp(r0[i], need + inn[i], e0) + 0.015 * e0 * (1 - e0) * 2; A[i * 3] = sa[i] * r; A[i * 3 + 2] = ca[i] * r; }
      pa.needsUpdate = true;
    });
  };

  // where a point of a joint's lies in the space of one above it (the matrices as they are posed now)
  const _im = new THREE.Matrix4();
  const under = (o, top, x, y, z, out) => { out.set(x, y, z); for (let j = o; j && j !== top; j = j.parent) { j.updateMatrix(); out.applyMatrix4(j.matrix); } return out; };
  const turned = (o, top, x, y, z, out) => { out.set(x, y, z); for (let j = o; j && j !== top; j = j.parent) out.applyQuaternion(j.quaternion); return out; };
  // a hose, a line: laid along four points each time it is drawn. pts(P): puts them where they are now, in the parent's space; false: as it lay
  const HR = 15;
  const hoseOn = (parent, r, sides, mat, b, pts, col) => {
    const W = sides + 1, n = W * (HR + 1), pa = new Float32Array(n * 3), na = new Float32Array(n * 3), ca = new Float32Array(n * 3), ua = new Float32Array(n * 2), idx = [], Q = [V(), V(), V(), V()], p = V(), q = V(), t = V(), u = V(), s = V(), P = Q.map(() => [0, 0, 0]);
    for (let j = 0; j <= HR; j++) for (let i = 0; i < W; i++) { const k = j * W + i, f = 0.8 + 0.4 * fbm(i * 1.7, j * 2.3, 4); for (let c = 0; c < 3; c++) ca[k * 3 + c] = Math.pow(col[c] * f, 2.2); ua[k * 2] = i / sides; ua[k * 2 + 1] = j * 0.4; if (j < HR && i < sides) idx.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
    const g = new THREE.BufferGeometry(), ps = new THREE.BufferAttribute(pa, 3), nr = new THREE.BufferAttribute(na, 3); ps.setUsage(THREE.DynamicDrawUsage); nr.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', ps); g.setAttribute('normal', nr); g.setAttribute('uv', new THREE.BufferAttribute(ua, 2)); g.setAttribute('color', new THREE.BufferAttribute(ca, 3)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(V(0, 0.4, 0), 4); g.name = 'hose';
    let laid = false;
    return sew(parent, g, mat, () => {
      if ((laid && unseen(b)) || pts(Q) === false) return; laid = true; for (let i = 0; i < 4; i++) { P[i][0] = Q[i].x; P[i][1] = Q[i].y; P[i][2] = Q[i].z; } u.set(0.13, 0.98, 0.11).normalize();
      for (let j = 0; j <= HR; j++) {
        const k = j / HR; crv(P, k, p); crv(P, Math.min(1, k + 0.01), t); crv(P, Math.max(0, k - 0.01), q); t.sub(q); if (t.lengthSq() < 1e-10) t.set(0, 1, 0); t.normalize(); u.addScaledVector(t, -u.dot(t)); if (u.lengthSq() < 1e-6) u.set(t.y, t.z, t.x).addScaledVector(t, -(t.y * t.x + t.z * t.y + t.x * t.z)); u.normalize(); s.crossVectors(t, u);
        for (let i = 0; i < W; i++) { const a = i / sides * TAU, c = cos(a), d = sin(a), o = (j * W + i) * 3; for (let m = 0; m < 3; m++) { const v = m === 0 ? s.x * c + u.x * d : m === 1 ? s.y * c + u.y * d : s.z * c + u.z * d; na[o + m] = v; pa[o + m] = (m === 0 ? p.x : m === 1 ? p.y : p.z) + v * r; } }
      }
      ps.needsUpdate = nr.needsUpdate = true;
    });
  };
  const face = (f, x, y) => { let z = 0.26; for (let i = 0; i < 80 && z > 0; i++) { const d = f(x, y, z); if (d < 0.0005) break; z -= Math.max(0.0008, d * 0.7); } return z; };
  const backOf = (f, x, y) => { let z = -0.28; for (let i = 0; i < 80 && z < 0; i++) { const d = f(x, y, z); if (d < 0.0005) break; z += Math.max(0.0008, d * 0.7); } return z; };
  // every triangle turned to the side its corners' normals say is out (fieldbody_c.js's sheets and the cords are wound the other way: their outsides
  // would not be drawn, and their insides, lit from behind, would)
  const faced = (Gm) => {
    for (const g of Object.values(Gm)) {
      if (!g || !g.isBufferGeometry || g.index) continue; const p = g.attributes.position.array, n = g.attributes.normal.array, As = Object.values(g.attributes);
      for (let t = 0; t < p.length / 3; t += 3) { const a = t * 3, x1 = p[a + 3] - p[a], y1 = p[a + 4] - p[a + 1], z1 = p[a + 5] - p[a + 2], x2 = p[a + 6] - p[a], y2 = p[a + 7] - p[a + 1], z2 = p[a + 8] - p[a + 2]; if ((y1 * z2 - z1 * y2) * (n[a] + n[a + 3] + n[a + 6]) + (z1 * x2 - x1 * z2) * (n[a + 1] + n[a + 4] + n[a + 7]) + (x1 * y2 - y1 * x2) * (n[a + 2] + n[a + 5] + n[a + 8]) < 0) for (const A of As) { const s = A.itemSize, r = A.array; for (let c = 0; c < s; c++) { const q = r[(t + 1) * s + c]; r[(t + 1) * s + c] = r[(t + 2) * s + c]; r[(t + 2) * s + c] = q; } } }
    }
    return Gm;
  };
  // corners that are one made one (a cloth laid anew each frame is laid by its corners)
  const welded = (g) => { const As = Object.entries(g.attributes), n = g.attributes.position.count, at = new Map(), keep = [], ix = []; for (let i = 0; i < n; i++) { let k = ''; for (const [, A] of As) for (let c = 0; c < A.itemSize; c++) k += Math.round(A.array[i * A.itemSize + c] * 2000) + ','; let q = at.get(k); if (q === undefined) { at.set(k, (q = keep.length)); keep.push(i); } ix.push(q); } const o = new THREE.BufferGeometry(); for (const [nm, A] of As) { const a = new Float32Array(keep.length * A.itemSize); keep.forEach((i, j) => { for (let c = 0; c < A.itemSize; c++) a[j * A.itemSize + c] = A.array[i * A.itemSize + c]; }); o.setAttribute(nm, new THREE.BufferAttribute(a, A.itemSize)); } o.setIndex(ix); o.name = g.name; return o; };
  // a strip of webbing or hide laid on a shape: path(v) -> [x, y, a]: a 0 straight before, PI / 2 up over the top, PI behind (from there it is let down on the
  // shape, whatever it is); w: half its width, t: how thick. Given from the front up and over, its face is outward
  const _so = [0, 0, 0], strip = (f, path, w, t, n, m) => sheet((u, v, o) => { const q = path(v, _so), x = q[0] + (u - 0.5) * 2 * w * (q[3] === undefined ? 1 : q[3]), y = q[1] + (q[4] || 0) * (u - 0.5) * 2 * w, c = cos(q[2]), s = sin(q[2]); let r = 0.34; for (let i = 0; i < 70 && r > 0.02; i++) { const d = f(x, y + s * r, c * r); if (d < 0.0006) break; r -= Math.max(0.0009, d * 0.72); } r += t; o[0] = x; o[1] = y + s * r; o[2] = c * r; }, m || 3, n, t);
  // worn cloth and hide: clouds of dirt, the nap rubbed pale where it looks up, the grey dust of the floors (DUST) from the feet up
  const DUST = [0.52, 0.5, 0.46], SOOT = [0.085, 0.075, 0.068];
  const worn = (c, seed, dust, dark) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 9 + seed, y * 7, z * 9), f = fbm(x * 66, y * 66 + seed, z * 66), d = c01((n - 0.52) * 2.6 + (dark ? dark(x, y, z) : 0)) * 0.6, g = c01((dust ? dust(x, y, z) : 0) + c01(ny) * 0.1 + (f - 0.5) * 0.25) * 0.6, k = 0.78 + 0.44 * f; for (let i = 0; i < 3; i++) o[i] = lerp(lerp(c[i] * k, SOOT[i] * 1.4, d), DUST[i], g); };
  // painted iron: chipped to the metal at its edges and where it is handled, rust under the chips
  const enamel = (c, seed, chip) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 30 + seed, y * 30, z * 30), f = fbm(x * 90, y * 90 + seed, z * 90), w = c01((n - 0.6 + (chip || 0)) * 9), r = c01((f - 0.5) * 5) * w, k = 0.84 + 0.3 * f; o[0] = lerp(lerp(c[0] * k, 0.4, w), 0.33, r); o[1] = lerp(lerp(c[1] * k, 0.385, w), 0.19, r); o[2] = lerp(lerp(c[2] * k, 0.36, w), 0.11, r); };
  const BLACK = [0.1, 0.098, 0.096], STEEL = [0.44, 0.43, 0.41], BRASS = [0.58, 0.45, 0.2], PALE = [0.56, 0.53, 0.46];

  // ---------------------------------------------------------------- 下りてこない鉄骨工
  X.PLANCOL.rigger = { skin: '#8a8478', sec: '#1c1a1a', rough: 0.85, blood: 0x4a1a12, tex: 'skin' };
  const PR = { hipY: 0.945, hipX: 0.094, L1: 0.445, L2: 0.43, ank: 0.07, spY: 0.1, T: 0.48, shX: 0.19, A1: 0.315, A2: 0.27, g: 0.98, gn: 0.9, hs: 1.06, hd: 1.0, gripY: 0.09, nz: 0.014 };
  const SHIRT = [0.35, 0.42, 0.47], PLUM = [0.29, 0.215, 0.3], ORANGE = [0.8, 0.29, 0.07], TOWEL = [0.74, 0.73, 0.68], GLOVE = [0.56, 0.44, 0.27], TEAL = [0.17, 0.36, 0.36], WHITE = [0.84, 0.83, 0.79], BOTTLE = [0.66, 0.57, 0.14];
  // the gun, its barrel along +z, the trigger hand's grip at its root: where either hand closes, its muzzle, where the hose goes in
  const RG = { r: [0, -0.05, -0.012], l: [0, -0.082, 0.235], muz: [0, 0, 0.47], tail: [0, -0.115, -0.03] };
  const rigGeo = () => gk('nf_rigger', () => {
    const P = PR, S = SS(), Gm = {}, T = P.T, trunk = trunkFn(P);
    const wrk = (d, x, y, z, s) => (d > 0.03 || d < -0.03 ? 0 : 0.01 * (fbm(x * 8 + s, y * 12, z * 8) - 0.5));
    // the work shirt: cut loose and square, blousing over the belt; its collar turned down, a placket with buttons, a pocket on the left breast
    const shirt = (x, y, z) => { const q = S.ell(x, y, z, 0, 0.23, 0, 0.3, 0.4, 0.19); if (q > 0.035) return q; const a = Math.atan2(x, z); let d = S.smin(S.smin(trunk(x, y, z) - 0.014, S.ell(x, y, z, 0, T * 0.44, 0.004, P.shX * 0.9, T * 0.52, 0.124), 0.06), S.ell(x, y, z, 0, 0.055, 0.004, 0.155, 0.085, 0.132), 0.05); d = S.smin(d, S.cap(Math.abs(x), y, z, 0.07, T * 0.95, -0.014, P.shX + 0.004, T - 0.03, -0.012, 0.059), 0.03); return d - 0.0042 * sin(y * 44 + a * 3) * c01((0.2 - y) * 7) - 0.0035 * sin(a * 9 + y * 12) * c01((0.18 - y) * 8) - 0.003 * sin(y * 30 - Math.abs(x) * 42 + z * 10) * c01((y - 0.2) * 8) - wrk(d, x, y, z, 3); };
    const shc = worn(SHIRT, 3, (x, y) => 0.1 * c01((0.2 - y) * 4), (x, y, z) => 0.5 * c01(1 - Math.hypot(Math.abs(x) - 0.17, y - T * 0.72, z) * 8));
    Gm.shirt = sculpt((x, y, z) => S.smax(S.smin(shirt(x, y, z), S.cone(x, y, z, 0, T * 0.9, -0.014, 0, T + 0.03, -0.006, 0.084, 0.064), 0.014), -0.02 - y, 0.006), [-0.28, -0.04, -0.2], [0.28, T + 0.06, 0.2], 0.0126, shc, 8);
    Gm.trim = paint(cmerge([strip(shirt, (v) => [0.006, lerp(0.02, T * 0.9, v), 0], 0.015, 0.004, 16), strip(shirt, (v) => [0.1, lerp(T * 0.5, T * 0.72, v), 0], 0.043, 0.005, 5, 4), strip(shirt, (v) => [0.1, lerp(T * 0.66, T * 0.735, v), 0], 0.046, 0.0085, 2, 4), ...[0.12, 0.3, 0.48, 0.66, 0.82].map((k) => rod(0.0065, 0.0065, 0.005, 8, [0.006, T * k, face(shirt, 0.006, T * k) + 0.006], [PI / 2, 0, 0]))]), worn([0.3, 0.365, 0.41], 5, () => 0.1), 8);
    Gm.collar = paint(sheet((u, v, o) => { const a = lerp(0.3, TAU - 0.3, u), r = lerp(0.064, 0.094, v) + 0.004 * sin(a * 3); o[0] = -sin(a) * r * 1.05; o[1] = T + lerp(0.05, -0.012, v) - 0.024 * cos(a) * v - 0.012 * cos(a); o[2] = cos(a) * r * 1.02 - 0.004; }, 20, 4, 0.006), worn([0.33, 0.4, 0.45], 7, () => 0.1), 9);
    // the harness over it, of webbing: a strap up from the belt over either shoulder, crossed behind at a ring, one across the breast
    const over = (s) => (v) => { const k = v * 1.0; if (k < 0.42) return [s * lerp(0.1, 0.082, k / 0.42), lerp(0.02, T * 0.8, k / 0.42), 0]; if (k < 0.62) { const q = (k - 0.42) / 0.2; return [s * lerp(0.082, 0.07, q), T * 0.8, PI * q]; } const q = (k - 0.62) / 0.38; return [s * lerp(0.07, -0.135, q), lerp(T * 0.8, 0.03, q), PI, 1.1, s * -0.5]; };
    const webC = (x, y, z, nx, ny, nz, o) => { worn(ORANGE, 7, () => 0.08)(x, y, z, nx, ny, nz, o); };
    Gm.harness = paint(cmerge([strip(shirt, over(1), 0.021, 0.006, 40), strip(shirt, over(-1), 0.021, 0.0075, 40), sheet((u, v, o) => { const x = lerp(0.1, -0.1, u), y = T * 0.6 + 0.017 * (1 - 2 * v); o[0] = x; o[1] = y; o[2] = face(shirt, x, y) + 0.009; }, 14, 2, 0.005)]), webC, 11);
    const fz = (x, y) => face(shirt, x, y) + 0.01, bz = (x, y) => backOf(shirt, x, y) - 0.01, ring = (x, y, z, r, rx) => xf(new THREE.TorusGeometry(r, 0.0042, 6, 16), [x, y, z], [rx || 0, 0, 0]);
    Gm.rings = paint(cmerge([ring(0, T * 0.62, bz(0, T * 0.62) - 0.006, 0.022, 0.2), ...[-1, 1].flatMap((s) => [bx(0.046, 0.032, 0.006, s * 0.088, T * 0.3, fz(s * 0.088, T * 0.3), [-0.1, 0, 0]), bx(0.03, 0.006, 0.01, s * 0.088, T * 0.3, fz(s * 0.088, T * 0.3) + 0.002)]), bx(0.034, 0.042, 0.008, 0, T * 0.6, fz(0, T * 0.6) + 0.002), ring(0.086, T * 0.53, fz(0.086, T * 0.53) + 0.004, 0.016, 0.1)]), enamel(STEEL, 3, 0.1));
    // the towel: once about the neck, its ends tucked in at the throat
    Gm.towel = paint(cmerge([cord([...Array(15)].map((_, i) => { const a = lerp(-0.25, TAU + 0.35, i / 14), w = 0.004 * sin(i * 2.3); return [sin(a) * (0.081 + w), T + 0.04 - 0.036 * cos(a) + 0.007 * sin(i * 1.7), cos(a) * (0.083 + w) - 0.002]; }), (t) => 0.03 + 0.006 * sin(t * 31), { sides: 8, rings: 36, flat: 0.75 }), cord([[0.02, T + 0.005, 0.1], [0.038, T - 0.055, 0.128], [0.034, T - 0.14, 0.14]], (t) => 0.029 - 0.004 * t, { sides: 7, rings: 7, flat: 0.5 }), cord([[-0.008, T + 0.005, 0.1], [-0.026, T - 0.05, 0.13], [-0.016, T - 0.11, 0.14]], (t) => 0.028 - 0.004 * t, { sides: 7, rings: 7, flat: 0.5 })]), worn(TOWEL, 9, () => 0.12, (x, y, z) => 0.12 + 0.2 * c01(-z * 9)), 12);
    // on his back: the bottle of air in its cradle, its valve and gauge
    const bb = bz(0, T * 0.4) - 0.055;
    Gm.bottle = cmerge([paint(cmerge([rod(0.062, 0.062, 0.27, 20, [0, T * 0.42, bb]), xf(new THREE.SphereGeometry(0.062, 20, 8, 0, TAU, 0, PI / 2), [0, T * 0.42 + 0.135, bb], [0, 0, 0], [1, 0.72, 1]), xf(new THREE.SphereGeometry(0.062, 20, 7, 0, TAU, PI / 2, PI / 2), [0, T * 0.42 - 0.135, bb], [0, 0, 0], [1, 0.5, 1])]), enamel(BOTTLE, 5, 0.03), 8), paint(cmerge([rod(0.0655, 0.0655, 0.024, 20, [0, T * 0.42 + 0.08, bb]), rod(0.0655, 0.0655, 0.024, 20, [0, T * 0.42 - 0.08, bb]), bx(0.11, 0.26, 0.014, 0, T * 0.42, bb + 0.056), rod(0.014, 0.018, 0.04, 10, [0, T * 0.42 + 0.19, bb]), rod(0.021, 0.021, 0.016, 8, [0, T * 0.42 + 0.215, bb])]), enamel(BLACK, 7, -0.02)),
      paint(cmerge([rod(0.0085, 0.0085, 0.05, 8, [-0.026, T * 0.42 + 0.19, bb], [0, 0, PI / 2]), rod(0.022, 0.022, 0.012, 14, [0.032, T * 0.42 + 0.195, bb - 0.004], [PI / 2, 0, 0])]), enamel(BRASS, 9)), paint(rod(0.018, 0.018, 0.0135, 14, [0.032, T * 0.42 + 0.195, bb - 0.0045], [PI / 2, 0, 0]), flat([0.78, 0.76, 0.68], 0.1))]);
    Gm.valve = [-0.052, T * 0.42 + 0.19, bb];
    // the belt with its pouches, what hangs from it: spanners, a podger, a loop of wire
    const pel = pelvisFn(P), beltF = (x, y, z) => S.smin(pel(x, y, z) - 0.034, S.ell(x, y, z, 0, 0.06, 0, 0.168, 0.12, 0.13), 0.03);
    const tan = worn([0.42, 0.27, 0.145], 15, (x, y) => 0.05), tool = (x, y, z, l, a, r) => cmerge([rod(0.006, 0.0075, l, 7, [x, y, z], [a, 0, r]), xf(new THREE.TorusGeometry(0.013, 0.005, 5, 12, 5), [x + sin(r) * l * -0.5, y + l * 0.5, z + sin(a) * l * 0.5], [0, 0.5, 0])]);
    Gm.belt = cmerge([sculpt((x, y, z) => S.smax(beltF(x, y, z), Math.abs(y - 0.066) - 0.028, 0.004), [-0.24, 0.02, -0.19], [0.24, 0.12, 0.19], 0.0122, worn(ORANGE, 17, () => 0.05, () => 0.15), 9), paint(bx(0.058, 0.048, 0.01, 0.01, 0.066, face(beltF, 0, 0.066) + 0.003), enamel(STEEL, 5, 0.08)),
      paint(cmerge([bx(0.05, 0.105, 0.088, -0.186, -0.006, 0.05, [0.06, 0.25, -0.1]), bx(0.055, 0.03, 0.094, -0.186, 0.05, 0.05, [0.06, 0.25, -0.1]), bx(0.046, 0.125, 0.075, 0.19, -0.016, 0.03, [0.03, -0.2, 0.1]), bx(0.05, 0.03, 0.08, 0.189, 0.046, 0.03, [0.03, -0.2, 0.1]), bx(0.085, 0.07, 0.036, 0.085, 0.0, -0.168, [0.1, 0, 0])]), tan, 9), paint(cmerge([tool(-0.215, 0.05, 0.03, 0.15, 0.1, 0.12), tool(-0.2, 0.06, 0.072, 0.13, -0.1, 0.05), rod(0.003, 0.009, 0.21, 7, [0.218, -0.03, 0.06], [0.1, 0, 0.1])]), enamel(STEEL, 11, 0.06)), paint(xf(new THREE.TorusGeometry(0.046, 0.0065, 6, 22), [-0.11, -0.005, -0.162], [0.15, 0.5, 0]), flat([0.3, 0.27, 0.23], 0.3))]);
    // the trousers: cut wide, full about the calf, gathered hard under it into the boots
    const plum = worn(PLUM, 12, (x, y) => 0.5 * c01((-y - 0.5) * 1.6), null), th = thighFn(P), sh = shinFn(P), HEM = -0.298;
    Gm.seat = sculpt((x, y, z) => pel(x, y, z) - 0.024, [-0.25, -0.22, -0.21], [0.25, 0.13, 0.21], 0.0165, plum, 15);
    const pl = (x, y, z, k) => 0.0052 * k * sin(Math.atan2(x, z) * 8 + 0.9 * sin(y * 9));
    const legF = (x, y, z) => { const v = y + P.L1, kn = Math.exp(-Math.pow(v / 0.1, 2)); let u = S.cone(x, y, z, 0, 0, 0, 0, -P.L1 + 0.02, 0.0, 0.098, 0.103); u = S.smin(u, th(x, y, z) - 0.014, 0.03); let d = S.cone(x, v, z, 0, 0.02, 0, 0, -0.17, -0.006, 0.103, 0.119); d = S.smin(d, S.ell(x, v, z, 0, -0.19, -0.006, 0.124, 0.105, 0.126), 0.02); d = S.smax(d, v < -0.2 ? Math.hypot(x, z) - lerp(0.132, 0.057, c01((-v - 0.2) / 0.098)) : -1, 0.03); return S.smin(u, d, 0.03) - pl(x, y, z, c01((-y - 0.05) * 5)) - 0.004 * sin(v * 50) * kn - wrk(0, x, y, z, 15); };
    Gm.leg = tubeOf(legF, [0.1, 0, -0.05, -0.1, -0.15, -0.2, -0.25, -0.295, -0.33, ...[...Array(10)].map((_, k) => -0.355 - k * 0.02), -0.565, -0.595, -0.625, -0.65, -0.672, -0.692, -0.71, -0.727, HEM - P.L1], 21, { yj: -P.L1, band: 0.09, cap: 3, inner: 0.008, uv: 15, col: plum });
    // split-toed boots, laced up the shin in dark cloth, their soles of crude rubber
    const INDIGO = [0.13, 0.15, 0.22];
    Gm.boot = sculpt((x, y, z) => S.smax(S.smax(sh(x, y, z) - 0.009, y + 0.262, 0.004), -(y + P.L2 + 0.01), 0.004), [-0.08, -P.L2 - 0.02, -0.1], [0.08, -0.25, 0.08], 0.0098, (x, y, z, nx, ny, nz, o) => { worn(INDIGO, 21, (a, b) => 0.3 * c01((-P.L2 + 0.1 - b) * 9))(x, y, z, nx, ny, nz, o); if (z < 0 && Math.abs(x - 0.012) < 0.006 && sin(y * 180) > 0) { o[0] = o[1] = o[2] = 0.5; } }, 12);
    Gm.foot = sculpt((x, y, z) => { const a = -P.ank; let d = footFn(P, false)(x, y, z) - 0.006; d = S.smin(d, S.cap(x, y, z, 0, 0.0, 0, 0, 0.05, -0.002, 0.04), 0.02); d = S.smin(d, S.box(x, y, z, 0.002, a + 0.006, 0.05, 0.045, 0.012, 0.128, 0.01), 0.01); d = S.smax(d, -S.box(x, y, z, 0.018, a + 0.03, 0.17, 0.0025, 0.06, 0.055, 0.002), 0.006); return S.smax(d, -(y - a + 0.008), 0.004); }, [-0.075, -P.ank - 0.02, -0.1], [0.075, 0.08, 0.215], 0.0102, (x, y, z, nx, ny, nz, o) => { const sole = y < -P.ank + 0.02; worn(sole ? [0.45, 0.33, 0.2] : INDIGO, 23, () => 0.22)(x, y, z, nx, ny, nz, o); }, 9);
    const ua = upperArmFn(P), fa = forearmFn(P), CU = -P.A2 + 0.02;
    const armF = (x, y, z) => { const a = Math.atan2(x, z), v = y + P.A1, el = Math.exp(-Math.pow(v / 0.075, 2)); let u = S.smin(ua(x, y, z) - 0.014, S.cone(x, y, z, 0, -0.02, 0, 0, -P.A1 - 0.01, 0, 0.071, 0.06), 0.03), d = S.smin(fa(x, v, z) - 0.012, S.cone(x, v, z, 0, -0.01, 0, 0, CU, 0, 0.056, 0.042), 0.02); d = S.smin(u, d, 0.02) - 0.005 * sin(y * 50 + 2.2 * sin(a + 0.6)) * c01((-y - 0.12) * 9) * c01((v - CU - 0.03) * 20); return d - 0.004 * sin(v * 112 + 1.4 * sin(a * 2)) * el * c01(0.55 + cos(a)) - wrk(0, x, y, z, 8); };
    Gm.sleeve = tubeOf(armF, [0.105, 0, -0.03, -0.06, -0.09, -0.12, -0.15, -0.18, -0.21, -0.235, -0.255, ...[...Array(12)].map((_, k) => -0.27 - k * 0.0118), -0.415, -0.435, -0.46, -0.49, -0.515, -0.535, -0.55, -P.A1 + CU], 18, { yj: -P.A1, band: 0.062, cap: 3, inner: 0.008, uv: 7, col: worn(SHIRT, 8, (x, y) => 0.1, (x, y) => 0.5 * c01((-y - 0.46) * 9)) });
    const gl = worn(GLOVE, 21, () => 0.05, (x, y) => 0.15 + 0.5 * c01((-y - 0.09) * 12)), gf = handFn(P, HAND.grip, [0.8, 0.7]);
    Gm.handR = sculpt((x, y, z) => S.smin(gf(x, y, z) - 0.002, S.cone(x, y, z, 0, 0.045, 0, 0, -0.02, 0, 0.038, 0.03), 0.01), [-0.06, -0.22, -0.08], [0.1, 0.055, 0.09], 0.0078, gl, 14); Gm.handL = flipX(Gm.handR);
    // --- the head: the face behind goggles and mask, grey with dust
    const hf = headFn(P, { gaunt: 0.7, gape: 0 });
    Gm.head = sculpt(hf, [-0.1, -0.06, -0.13], [0.1, 0.31, 0.14], 0.0108, (x, y, z, nx, ny, nz, o) => { deadSkin(PALE, 5)(x, y, z, nx, ny, nz, o); const h = S.ell(x, y, z, 0, 0.212, -0.024, 0.074, 0.084, 0.09), g = 0.35 * fbm(x * 40, y * 40, z * 40) + 0.1, sk = c01(1.3 - Math.hypot((Math.abs(x) - 0.031) / 0.024, (y - 0.174) / 0.018)) * (z > 0.05 ? 1 : 0); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], DUST[i], g) * (1 - 0.7 * sk); if (z < 0.03 && y > 0.08 && y - z * 0.6 > 0.12 && h > -0.004) { const q = 0.6 + 0.8 * vn(x * 190, y * 60, z * 190); o[0] = 0.11 * q; o[1] = 0.1 * q; o[2] = 0.09 * q; } }, 12);
    // the mask of rubber over nose and mouth, a filter either side, its breathing valve before, its straps round the back of the head
    const mf = (x, y, z) => { let d = S.smin(S.ell(x, y, z, 0, 0.13, 0.082, 0.048, 0.05, 0.048), S.ell(x, y, z, 0, 0.095, 0.074, 0.038, 0.026, 0.038), 0.02); d = S.smin(d, S.cone(x, y, z, 0, 0.168, 0.1, 0, 0.135, 0.12, 0.016, 0.026), 0.014); return S.smax(d, 0.045 - z, 0.01); };
    Gm.mask = cmerge([sculpt(mf, [-0.07, 0.05, 0.03], [0.07, 0.2, 0.16], 0.0078, worn([0.2, 0.2, 0.205], 31, () => 0.16), 12), paint(cmerge([-1, 1].map((s) => cmerge([rod(0.03, 0.032, 0.024, 18, [s * 0.06, 0.112, 0.112], [PI / 2 - 0.25, 0, -s * 0.85]), rod(0.016, 0.02, 0.024, 12, [s * 0.046, 0.116, 0.1], [PI / 2 - 0.25, 0, -s * 0.85])]))), flat([0.16, 0.16, 0.165], 0.2)), paint(cmerge([-1, 1].map((s) => rod(0.025, 0.025, 0.0265, 18, [s * 0.0612, 0.1118, 0.1128], [PI / 2 - 0.25, 0, -s * 0.85]))), worn([0.72, 0.5, 0.5], 33, () => 0.35), 20), paint(rod(0.014, 0.016, 0.018, 14, [0, 0.108, 0.13], [PI / 2 + 0.2, 0, 0]), flat([0.13, 0.13, 0.13], 0.2)),
      paint(cmerge([0.118, 0.1].map((y, i) => cord([...Array(13)].map((_, k) => { const a = lerp(0.62, TAU - 0.62, k / 12); return [sin(a) * 0.084, y + 0.03 * c01(-cos(a)) * (i ? -0.6 : 1), cos(a) * 0.098 - 0.004]; }), 0.0052, { sides: 5, rings: 26, flat: 1.6 }))), flat([0.24, 0.235, 0.22], 0.2))]);
    // goggles: a deep rim of rubber and its strap; the glass is apart
    Gm.goggles = paint(cmerge([...[-1, 1].map((s) => cmerge([xf(new THREE.TorusGeometry(0.0275, 0.0075, 6, 16), [s * 0.033, 0.179, 0.101], [-0.04, s * 0.22, 0]), rod(0.033, 0.029, 0.03, 20, [s * 0.034, 0.179, 0.088], [PI / 2, 0, 0])])), bx(0.016, 0.01, 0.012, 0, 0.184, 0.104), cord([...Array(13)].map((_, k) => { const a = lerp(0.6, TAU - 0.6, k / 12); return [sin(a) * 0.088, 0.184 + 0.014 * c01(-cos(a)), cos(a) * 0.104 - 0.008]; }), 0.0065, { sides: 5, rings: 26, flat: 2 })]), worn([0.17, 0.15, 0.13], 35, () => 0.2), 12);
    Gm.glass = cmerge([-1, 1].map((s) => xf(new THREE.SphereGeometry(0.024, 14, 6, 0, TAU, 0, PI / 2), [s * 0.0335, 0.179, 0.1], [PI / 2 - 0.04, 0, -s * 0.22], [1, 0.36, 1])));
    // the helmet: a white dome with a low ridge, a lip all round and little more before, the strap under his chin
    const dome = (x, y, z) => { let d = S.ell(x, y, z, 0, 0.0, -0.004, 0.108, 0.108, 0.13); d = S.smin(d, S.smax(S.ell(x, y, z, 0, 0.0, -0.004, 0.1, 0.12, 0.137), Math.abs(x) - 0.016, 0.006), 0.008); d = S.smin(d, S.smax(S.ell(x, y, z, 0, 0.0, 0.006, 0.117, 0.05, 0.147), Math.abs(y - 0.006) - 0.005, 0.003), 0.008); d = S.smax(d, -0.002 - y, 0.003); return S.smax(d, -S.ell(x, y, z, 0, -0.03, -0.004, 0.091, 0.096, 0.108), 0.003); };
    Gm.helmet = cmerge([sculpt(dome, [-0.13, -0.01, -0.16], [0.13, 0.14, 0.17], 0.0088, (x, y, z, nx, ny, nz, o) => { worn(WHITE, 41, (a, b) => 0.18)(x, y, z, nx, ny, nz, o); const n = fbm(x * 22 + 5, y * 22, z * 22), sc = c01((vn(x * 60, y * 22, z * 60 + 3) - 0.74) * 8) * 0.5; if (Math.abs(y - 0.03) < 0.008) { o[0] = lerp(0.12, o[0], 0.25); o[1] = lerp(0.33, o[1], 0.25); o[2] = lerp(0.36, o[2], 0.25); } for (let i = 0; i < 3; i++) o[i] = lerp(o[i], [0.3, 0.24, 0.18][i], c01((n - 0.62) * 5) * 0.7 + sc); }, 9),
      paint(cmerge([-1, 1].map((s) => cord([[s * 0.095, 0.004, 0.02], [s * 0.088, -0.06, 0.03], [s * 0.05, -0.125, 0.045], [0, -0.148, 0.055]], 0.005, { sides: 5, rings: 12, flat: 1.5 }))), flat([0.2, 0.2, 0.21], 0.2))]);
    // --- the gun
    const coil = (z) => xf(new THREE.TorusGeometry(0.0275, 0.0044, 6, 16), [0, 0, z], [0.12, 0, 0]);
    Gm.gun = cmerge([paint(cmerge([rod(0.04, 0.037, 0.2, 18, [0, 0, 0.06], [PI / 2, 0, 0]), rod(0.044, 0.044, 0.018, 16, [0, 0, -0.03], [PI / 2, 0, 0]), rod(0.043, 0.043, 0.02, 18, [0, 0, 0.15], [PI / 2, 0, 0]), bx(0.05, 0.07, 0.1, 0, 0.055, 0.07), bx(0.03, 0.03, 0.06, 0, -0.03, 0.0)]), enamel(TEAL, 3, 0.05), 9),
      paint(cmerge([rod(0.034, 0.04, 0.02, 18, [0, 0, -0.046], [PI / 2, 0, 0]), rod(0.02, 0.022, 0.27, 14, [0, 0, 0.29], [PI / 2, 0, 0]), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => coil(0.275 + i * 0.0165)), rod(0.031, 0.028, 0.035, 16, [0, 0, 0.415], [PI / 2, 0, 0]), rod(0.0275, 0.031, 0.02, 16, [0, 0, 0.442], [PI / 2, 0, 0]), rod(0.029, 0.029, 0.028, 14, [0, 0, 0.235], [PI / 2, 0, 0]), rod(0.0095, 0.0095, 0.03, 8, [0, -0.118, -0.028], [0.2, 0, 0])]), enamel(STEEL, 7, 0.08)),
      paint(cmerge([bx(0.03, 0.105, 0.042, 0, -0.06, -0.013, [0.17, 0, 0]), rod(0.0155, 0.0155, 0.1, 12, [0, -0.08, 0.235]), rod(0.02, 0.02, 0.01, 12, [0, -0.132, 0.235]), bx(0.008, 0.03, 0.01, 0, -0.05, 0.022, [-0.2, 0, 0]), ...[0, 1, 2].map((i) => bx(0.052, 0.006, 0.07, 0, 0.038 + i * 0.016, 0.07))]), flat(BLACK, 0.35)), paint(cmerge([...Array(5)].map((_, i) => rod(0.008, 0.008, 0.02, 8, [0.0265, 0.052, 0.035 + i * 0.0175], [0, 0, PI / 2]))), flat([0.5, 0.34, 0.2], 0.3))]);
    Gm.rivet = cmerge([rod(0.0105, 0.0105, 0.05, 10, [0, 0, 0.462], [PI / 2, 0, 0]), xf(new THREE.SphereGeometry(0.0195, 12, 6, 0, TAU, 0, PI / 2), [0, 0, 0.484], [PI / 2, 0, 0], [1, 0.75, 1])]);
    // the safety line's hook: a big snap hook of forged steel, its eye at 0, hanging down -y
    Gm.hook = paint(cmerge([xf(new THREE.TorusGeometry(0.018, 0.0055, 6, 14), [0, -0.014, 0]), rod(0.012, 0.014, 0.05, 10, [0, -0.052, 0]), cord([[0, -0.075, 0], [0.028, -0.1, 0], [0.05, -0.145, 0], [0.036, -0.198, 0], [-0.004, -0.212, 0], [-0.034, -0.186, 0], [-0.037, -0.16, 0]], (t) => 0.0125 - 0.005 * t, { sides: 8, rings: 24 }), rod(0.0055, 0.0055, 0.095, 7, [-0.022, -0.118, 0], [0, 0, -0.3])]), enamel(STEEL, 13, 0.05), 20);
    return faced(named(Gm));
  });
  // the hook flung round him: where it is, s after it is let go: the angle from straight ahead (+: to his left), how far out
  const HK = { R: 3.05, half: 1.15, t0: 0.05, t1: 0.27, h: 1.05, wind: 0.72 };
  HK.ang = (s) => lerp(-HK.half - 0.1, HK.half + 0.1, sm(c01((s - HK.t0) / (HK.t1 - HK.t0))) * 0.5 + 0.5 * c01((s - HK.t0) / (HK.t1 - HK.t0)));
  const SWEEP = { n: 7, every: 0.1, half: 0.145 };
  SWEEP.at = (s) => lerp(-SWEEP.half, SWEEP.half, c01(s / (SWEEP.every * (SWEEP.n - 1))));
  B.rigger = function (root, M) {
    const P = PR, T = P.T, Gm = rigGeo(), J = skeleton(root, P), { hips, spine, head, arms, L } = J, hy0 = P.hipY;
    const wool = mkMat(M, { roughness: 0.97 }, 'weave'), web = mkMat(M, { roughness: 0.8 }, 'linen'), kit = mkMat(M, { roughness: 0.5, metalness: 0.25 }, 'polymer'), glove = coat(M.sec, 'leather', { roughness: 0.85 }), skin = coat(M.skin, 'skin', { roughness: 0.75 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x1a0f06, roughness: 0.08, metalness: 0.5, emissive: 0xff8a30, emissiveIntensity: 0.35 }), hot = new THREE.MeshStandardMaterial({ color: 0x3a2c26, roughness: 0.6, emissive: 0xff5a14, emissiveIntensity: 0 }); M.all.push(glass, hot);
    const b = feeder(1.5), ck = {}, sewn = [];
    put(spine, Gm.shirt, wool); put(spine, Gm.trim, wool); put(spine, Gm.collar, wool); put(spine, Gm.harness, web); put(spine, Gm.rings, kit); put(spine, Gm.towel, web); put(spine, Gm.bottle, kit); put(hips, Gm.belt, kit); put(hips, Gm.seat, wool);
    for (const A of arms) { sewn.push(tubeOn(A.sh, A.el, Gm.sleeve, wool, b, A.s > 0, 'sleeve')); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, glove); }
    for (const l of L) { sewn.push(tubeOn(l.hip, l.kn, Gm.leg, wool, b, l.s > 0, 'leg')); put(l.kn, Gm.boot, web); put(l.an, l.s < 0 ? (Gm.footR || (Gm.footR = flipX(Gm.foot))) : Gm.foot, web); }
    put(head, Gm.head, skin); put(head, Gm.mask, kit); put(head, Gm.goggles, kit); const gls = put(head, Gm.glass, glass); gls.castShadow = false; const hat = joint(head, 0, 0.203, -0.01); put(hat, Gm.helmet, kit);
    for (const s of [-1, 1]) put(head, H.eyeGeo(), M.eye, s * 0.033, 0.179, 0.085, 0, 0, 0, 0.002).castShadow = false;
    const gun = joint(spine, 0, 0, 0); put(gun, Gm.gun, kit); const riv = put(gun, Gm.rivet, hot); riv.castShadow = false;
    const hook = joint(root, 0, 0, 0); hook.rotation.order = 'YXZ'; put(hook, Gm.hook, kit);
    // the hose from the bottle round under his right arm to the gun; the line from his harness (or his hand) to the hook
    const v0 = Gm.valve; sewn.push(hoseOn(spine, 0.0095, 6, kit, b, (Q) => { Q[0].set(v0[0], v0[1], v0[2]); Q[1].set(-0.27, T * 0.28, -0.14); under(gun, spine, RG.tail[0], RG.tail[1] - 0.11, RG.tail[2] - 0.05, Q[2]); under(gun, spine, RG.tail[0], RG.tail[1], RG.tail[2], Q[3]); }, [0.3, 0.1, 0.07]));
    const LN = { a: V(), b: V(), sag: 0.12 }; sewn.push(hoseOn(root, 0.0075, 5, web, b, (Q) => { Q[0].copy(LN.a); Q[3].copy(LN.b); Q[1].copy(LN.a).lerp(LN.b, 0.33); Q[2].copy(LN.a).lerp(LN.b, 0.67); Q[1].y -= LN.sag; Q[2].y -= LN.sag; if (LN.out) { Q[1].x += LN.out.x * 0.7; Q[1].z += LN.out.z * 0.7; Q[2].x += LN.out.x; Q[2].z += LN.out.z; } }, [0.82, 0.68, 0.2]));
    const all = [root, hips, spine, head, hat, gun, hook, ...arms.flatMap((A) => [A.sh, A.el, A.hand]), ...L.flatMap((l) => [l.hip, l.kn, l.an])], at0 = all.map((o) => o.position.clone()), tg = V(), to = V(), pole = V(), d2 = V(), p1 = V(); let last = { t: 0 };
    const gunAt = (x, y, z, rx, ry, rz) => { gun.position.set(x, y, z); gun.rotation.set(rx, ry, rz); };
    // a hand closed on one of the gun's two grips
    const hold2 = (A, g, k, x, y, z) => { under(gun, spine, g[0], g[1], g[2], tg); turned(gun, spine, 0, 1, A.s < 0 ? 0.18 : 0, d2); if (k > 0) { tg.lerp(to.set(x, y, z), k); } reach(A, P, tg.x, tg.y, tg.z, A.s < 0 ? pole.set(-0.75, -0.75, -0.45) : pole.set(0.7, -0.9, 0), d2, 0); };
    // the line's rest: from the ring behind to the hook clipped at his right side
    const rest = () => { under(hips, root, -0.16, 0.03, 0.13, LN.b); under(spine, root, -0.07, T * 0.44, -0.16, LN.a); LN.sag = 0.16; LN.out = null; hook.position.copy(LN.b); hook.rotation.set(0.1, 0.9, 0); };
    // act: { k: 'rivets' | 'hook', w, s, el (how far up he shoots) }
    function pose(a, act) {
      for (let i = 0; i < all.length; i++) all[i].position.copy(at0[i]); hat.rotation.set(-0.05, 0, 0.03);
      const m = b.on ? b.m : c01(a.mv || 0), w = b.on ? b.ph : a.walk || 0, t = a.t || 0, still = 1 - m, fl = a.flinch || 0, s1 = sin(w), fw = b.on && b.fw < 0 ? -1 : 1, br = sin(t * 1.7 + b.seed);
      const rv = act && act.k === 'rivets', hk = act && act.k === 'hook', aw = act ? act.w : 0, as = act ? act.s : -1, TN = SWEEP.every * (SWEEP.n - 1);
      const aim = !rv ? 0 : as < 0 ? seg(aw, 0, 0.45) : 1 - seg(as, TN + 0.2, TN + 0.6), sh = rv && as >= 0 && as < TN + SWEEP.every ? (as % SWEEP.every) / SWEEP.every : 1, kick = rv && as >= 0 ? (1 - sh) * (1 - sh) : 0, sw = rv ? (as < 0 ? -SWEEP.half * aim : SWEEP.at(as) * aim) : 0;
      const up = !hk ? 0 : as < 0 ? seg(aw, 0, 0.3) : 1 - seg(as, 0, 0.06), fling = hk && as >= 0 ? seg(as, 0, 0.05) * (1 - seg(as, 0.5, 0.85)) : 0, hs = hk && as >= 0 ? c01((as - HK.t0) / (HK.t1 - HK.t0)) : 0, hv = Math.max(up, fling);
      const sc = sin(t * 0.47 + b.seed), scan = still * (1 - aim) * (1 - hv) * 0.5 * Math.sign(sc) * Math.pow(Math.abs(sc), 0.5);
      const g = gait(w, 0.66 * m * fw, 0.085, 0.1), hy = hy0 - 0.02 - 0.024 * m * Math.abs(cos(w)) - 0.07 * aim - 0.05 * hv - 0.05 * fl + 0.003 * br;
      root.rotation.set(0, 0, 0.02 * s1 * m); root.position.set(0, 0, 0); hips.position.set(0.015 * still, hy, 0);
      hips.rotation.set(0.03 * m, 0.1 * s1 * m - 0.3 * aim + 0.25 * up * (1 - fling) - fling * (0.35 - 0.7 * hs), 0.03 * s1 * m - 0.02 * still);
      spine.rotation.set(0.13 + 0.06 * m + 0.09 * aim - 0.05 * kick + 0.02 * up + 0.16 * fling - 0.3 * fl + 0.008 * br, -0.13 * s1 * m - 0.1 * aim + sw * 0.6 + 0.3 * up * (1 - fling) - fling * (0.55 - 1.2 * hs) + scan * 0.3, 0.02 * still + 0.1 * aim - 0.1 * fling * (hs - 0.5));
      const ry = hips.rotation.y + spine.rotation.y, tilt = spine.rotation.x + hips.rotation.x, el = act && act.el ? act.el * aim : 0;
      head.rotation.set(-0.06 - 0.06 * aim - el * 0.6 + 0.02 * kick - 0.25 * fl, scan - ry * Math.max(aim, hv, m * 0.8) + sw * aim, 0.06 * still - 0.15 * aim);
      step(L[0], P, hy, g[0] - 0.04 * still - 0.2 * aim - 0.16 * hv, g[1], g[2], 0.07 + 0.06 * hv - hips.rotation.z); step(L[1], P, hy, g[3] + 0.05 * still + 0.22 * aim + 0.18 * hv, g[4], g[5], 0.07 + 0.06 * hv - hips.rotation.z);
      // the gun: across him, its muzzle down to his left; up before him to shoot, its tail against his side; under his left arm while the hook flies
      const k = aim, ya = -ry + sw, x0 = lerp(-0.13, 0.02, hv), y0 = lerp(T * 0.17, T * 0.1, hv) + 0.01 * s1 * m, z0 = lerp(0.19, 0.2, hv);
      gunAt(lerp(x0, -0.1, k), lerp(y0, T * 0.6, k) + 0.012 * kick, lerp(z0, 0.17, k) - 0.05 * kick, lerp(0.42, -tilt - el, k) - 0.07 * kick + 0.15 * hv, lerp(0.62, ya, k), lerp(-0.1, 0, k));
      hold2(arms[1], RG.l, 0);
      if (hv > 0) {
        // the hook: whirled upright at his right side, then out round him in one flat sweep
        const A = arms[0]; to.set(-0.34, T * 0.95, 0.12); const wa = (as < 0 ? aw * HK.wind : HK.wind) * 19, th = HK.ang(as);
        under(gun, spine, RG.r[0], RG.r[1], RG.r[2], tg); if (as < 0) tg.lerp(to, up); else { tg.copy(to); p1.set(0.5 * sin(th * 0.9 - ry), T * 0.62, 0.5 * cos(th * 0.9 - ry) + 0.03); tg.lerp(p1, fling); if (as > 0.5) { under(gun, spine, RG.r[0], RG.r[1], RG.r[2], p1); tg.lerp(p1, seg(as, 0.5, 0.85)); } }
        reach(A, P, tg.x, tg.y, tg.z, pole.set(-0.9, -0.5 + 0.4 * fling, -0.3), null, -0.2); rest(); p1.copy(LN.b);
        const out = as < 0 ? up : fling; under(A.hand, root, 0.02, -P.gripY, 0, LN.a);
        if (as < 0) { to.set(LN.a.x - 0.03, LN.a.y + 0.52 * cos(wa), LN.a.z - 0.52 * sin(wa)); LN.sag = 0; hook.position.copy(p1).lerp(to, seg(out, 0.1, 0.9)); hook.rotation.set(wa + PI, 0, 0); }
        else {
          let R = lerp(0.55, HK.R - 0.2, seg(as, 0, HK.t0 + 0.02)) * (1 - 0.72 * seg(as, 0.3, 0.55)); const wd = G.world, yw = (b.yaw || 0) + th; if (wd && b.on && R > 0.9 && wd.los) R = Math.min(R, Math.max(0.6, MV.H.reach(V(b.px, b.py + HK.h, b.pz), V(sin(yw), 0, cos(yw)), R + 0.2) - 0.15) / (b.s || 1));
          const drop = seg(as, 0.3, 0.55); to.set(sin(th) * R, lerp(lerp(1.35, HK.h, hs), 0.12, drop), cos(th) * R); hook.position.copy(to); hook.rotation.set(-PI / 2, th, 0); LN.sag = 0.04 + 0.2 * drop; LN.out = { x: -cos(th) * 0.28 * (1 - drop) * hs, z: sin(th) * 0.28 * (1 - drop) * hs };
          const bk = seg(as, 0.55, 0.88); if (bk > 0) { rest(); hook.position.copy(to).lerp(LN.b, bk); hook.position.y += 0.3 * sin(PI * bk); p1.copy(LN.a); under(A.hand, root, 0.02, -P.gripY, 0, LN.a); LN.a.lerp(p1, bk); LN.sag = 0.16; }
        }
        LN.b.copy(hook.position);
      } else { hold2(arms[0], RG.r, 0); rest(); }
      if (fl > 0) gun.rotation.x -= 0.25 * fl;
      // the rivet in its mouth goes from dark to white hot; one after another is driven up from below
      const ht = rv ? (as < 0 ? seg(aw, 0.12, 0.95) : as < TN + 0.05 ? 1 : 1 - seg(as, TN + 0.05, TN + 0.3)) : 0; hot.emissiveIntensity = 3.2 * ht * ht + 0.02; riv.position.z = rv && as >= 0 && as < TN + SWEEP.every ? -0.06 * (1 - seg(sh, 0.3, 0.9)) : 0; riv.visible = !(rv && as >= TN && as < TN + 0.5);
      glass.emissiveIntensity = 0.35 + 0.9 * Math.max(aim, hv);
    }
    // down on his knees (a: how far), then over on his face (u). c: how far what comes loose has come
    const felled = (a, u, c) => {
      const KY = 0.085, f = 1.5 * u, z = b.s || 1; for (let i = 0; i < all.length; i++) all[i].position.copy(at0[i]);
      root.rotation.set(f, 0, 0.05 * u); root.position.set(0, (KY - KY * cos(f) + 0.085 * u) * z, -KY * sin(f) * z + 0.1 * a * (1 - u) * z);
      hips.position.set(0, lerp(hy0 - 0.02, KY + P.L1 + 0.03, a), lerp(0, -0.02, a)); hips.rotation.set(-0.05 * u, 0.06 * u, 0); spine.rotation.set(lerp(0.14, 0.4, a) * (1 - u) - 0.06 * u, 0.1 * u, 0.06 * a); head.rotation.set(0.35 * a * (1 - u) - 0.1 * u, 0.75 * u, 0.1 * a);
      for (const l of L) { const s = l.s; l.hip.rotation.set(lerp(-0.25, 0.03, a) * (1 - u), 0, s * (0.05 + 0.1 * u)); l.kn.rotation.set(lerp(0.3, PI / 2 + 0.05, a) * (1 - u) + 0.04 * u + (s > 0 ? 0.25 * u : 0), 0, 0); l.an.rotation.set(lerp(-0.05, 1.1, a), 0, s * 0.3 * u); }
      for (const A of arms) { const s = A.s; to.set(s * 0.3, -0.06, 0.1); tg.set(s < 0 ? -0.34 : 0.4, s < 0 ? T + 0.28 : 0.02, s < 0 ? 0.09 : 0.06); to.lerp(tg, u); reach(A, P, to.x, to.y, to.z, pole.set(s, s < 0 ? -0.5 : 0.5, 0.1 - 0.4 * (1 - u)), null, s * lerp(0.3, 1.4, u)); }
      gunAt(lerp(-0.16, -0.5, c), lerp(T * 0.1, T * 0.72, c), lerp(0.2, 0.07, c), lerp(0.6, -1.2, c), lerp(0.5, 0.2, c), 1.45 * c); hat.position.set(0.05 * c, 0.203 + 0.2 * c, -0.01 + 0.06 * c); hat.rotation.set(-0.05 - 0.5 * c, 0.3 * c, 0.8 * c);
      hot.emissiveIntensity = 0.02; riv.visible = true; riv.position.z = 0; rest(); LN.sag = 0.16 * (1 - u); glass.emissiveIntensity = 0.35;
    };
    function die(T1) { const a = Math.pow(c01(T1 / 0.36), 1.6), u = Math.pow(c01((T1 - 0.34) / 0.5), 2.1), bn = T1 > 0.84 ? 0.035 * Math.exp(-(T1 - 0.84) * 11) * Math.abs(sin((T1 - 0.84) * 17)) : 0; felled(a, u - bn, seg(T1, 0.62, 1.05)); glass.emissiveIntensity = 0.35 * (1 - c01(T1 / 0.8)); }
    const model = {
      J, h: hy0 + P.spY + T + 0.34, r: 0.4, fa: { vy: 0, blood: 0x4a1a12 }, hr: b, core: { r: 0.18, o: V(0, hy0 + 0.22, 0) }, joints: all, gun, hook,
      hits: [{ n: head, r: 0.125, part: 'head', o: V(0, 0.19, 0) }, { n: spine, r: 0.195, part: 'body', o: V(0, T * 0.52, 0.0) }, { n: hips, r: 0.175, part: 'body', o: V(0, -0.06, 0) }],
      orn: { head, back: spine, backZ: [-0.16, -0.16], backY: T * 0.6 }, mats: [wool, web, kit, glass, hot], own: sewn.map((q) => q.geo),
      animate(a) {
        const dt = clock(ck, a.t || 0); last = a; const w = winding(b, a, dt); pose(a, w > 0 ? { k: 'rivets', w, s: -1 } : null);
        if (b.rise < 1) { const k = b.rise, u = 1 - seg(k, 0.05, 0.5), q = 1 - seg(k, 0.5, 0.98); if (q > 0) { const A0 = all.map((o) => [o.position.clone(), o.quaternion.clone()]); felled(1, u, 0); if (q < 1) for (let i = 0; i < all.length; i++) { const P1 = all[i].position.clone(), Q1 = all[i].quaternion.clone(); all[i].position.copy(A0[i][0]).lerp(P1, q); all[i].quaternion.copy(A0[i][1]).slerp(Q1, q); } } }
      },
      strike(k, q, el) { layOver(all, q, () => pose(last, { k, w: q.w, s: q.k, el })); },
      die(e) { die(e.deathT); }, down(k) { if (k > 0.002) die(k * 1.5); },
    };
    return model;
  };

  // ---------------------------------------------------------------- 火を止めない溶接工
  X.PLANCOL.welder = { skin: '#8a6a58', sec: '#2a211a', rough: 0.85, blood: 0x4a1a12, tex: 'skin' };
  const PW = { hipY: 0.915, hipX: 0.104, L1: 0.425, L2: 0.412, ank: 0.078, spY: 0.1, T: 0.5, shX: 0.218, A1: 0.325, A2: 0.275, g: 1.2, gn: 1.25, hs: 1.16, hd: 1.04, belly: 0.028, gripY: 0.095, nz: 0.022 };
  const SUEDE = [0.4, 0.315, 0.235], CANVAS = [0.4, 0.45, 0.33], APRON = [0.36, 0.34, 0.31], BUFF = [0.67, 0.56, 0.39], DENIM = [0.27, 0.31, 0.38], REDB = [0.43, 0.125, 0.085], GREYB = [0.23, 0.27, 0.285], MASKC = [0.2, 0.21, 0.215];
  // burns in hide: little black holes ringed with brown, where the sparks of years have landed
  const burnt = (fn, seed, k) => (x, y, z, nx, ny, nz, o) => { fn(x, y, z, nx, ny, nz, o); const v = vn(x * 62 + seed, y * 62, z * 62), h = c01((v - (k || 0.8) - 0.075) * 16) * 0.75; o[0] = lerp(o[0], 0.09, h); o[1] = lerp(o[1], 0.06, h); o[2] = lerp(o[2], 0.045, h); };
  // the torch in his right hand: where its nozzle ends, in the hand's own space; which way it blows
  const TIP = [0.02, -0.232, 0.212], BLOW = [0, -0.97, 0.24];
  const weldGeo = () => gk('nf_welder', () => {
    const P = PW, S = SS(), Gm = {}, T = P.T, trunk = trunkFn(P);
    const wrk = (d, x, y, z, s) => (d > 0.035 || d < -0.035 ? 0 : 0.013 * (fbm(x * 6 + s, y * 9, z * 6) - 0.5));
    const jack = (x, y, z) => { const q = S.ell(x, y, z, 0, 0.23, 0.02, 0.34, 0.43, 0.24); if (q > 0.04) return q; const a = Math.atan2(x, z); let d = S.smin(S.smin(trunk(x, y, z) - 0.02, S.ell(x, y, z, 0, T * 0.5, 0.012, P.shX * 0.92, T * 0.56, 0.182), 0.07), S.cone(x, y, z, 0, 0.1, 0.012, 0, -0.1, 0.004, 0.158, 0.168), 0.06); d = S.smin(d, S.cap(Math.abs(x), y, z, 0.08, T * 0.96, -0.014, P.shX + 0.008, T - 0.03, -0.012, 0.072), 0.035); return d - 0.005 * sin(y * 36 + a * 3) * c01((0.24 - y) * 6) - 0.004 * sin(y * 26 - Math.abs(x) * 34 + z * 8) * c01((y - 0.2) * 8) - wrk(d, x, y, z, 3); };
    const suede = burnt(worn(SUEDE, 3, null, (x, y) => 0.12), 5), canv = burnt(worn(CANVAS, 3, null, (x, y) => 0.12), 5);
    Gm.jacket = sculpt((x, y, z) => { let d = jack(x, y, z); const c = S.smax(S.cone(x, y, z, 0, T * 0.86, -0.01, 0, T + 0.095, 0.01, 0.122, 0.098), -S.cone(x, y, z, 0, T * 0.94, 0.0, 0, T + 0.13, 0.014, 0.062, 0.084), 0.006); d = S.smin(d, c, 0.014); return S.smax(d, -0.06 - y, 0.006); }, [-0.32, -0.08, -0.22], [0.32, T + 0.115, 0.25], 0.0145, (x, y, z, nx, ny, nz, o) => { const ax = Math.abs(x), yk = ax > P.shX - 0.03; (yk ? suede : canv)(x, y, z, nx, ny, nz, o); const s1 = Math.abs(y - T * 0.74) < 0.004 && z < 0, s2 = Math.abs(ax - 0.15 - 0.05 * c01((y - T * 0.6) * 4)) < 0.004 && y > T * 0.5; if (s1 || s2) { o[0] *= 0.5; o[1] *= 0.5; o[2] *= 0.5; } }, 8);
    // a storm flap down the front with its studs
    Gm.flap = paint(cmerge([strip(jack, (v) => [0.03, lerp(T * 0.7, T * 0.97, v), 0], 0.024, 0.006, 8), ...[0.76, 0.88].map((k) => rod(0.0085, 0.0085, 0.006, 10, [0.034, T * k, face(jack, 0.034, T * k) + 0.008], [PI / 2, 0, 0]))]), burnt(worn([0.31, 0.35, 0.25], 6, null, () => 0.1), 5), 8);
    const fz = (x, y) => face(jack, x, y), bz = (x, y) => backOf(jack, x, y);
    // the apron: its bib held by straps that cross behind, a pocket with chalk and a rod in it; below the belt it hangs free (skirtOn)
    const aprC = burnt(worn(APRON, 9, null, (x, y) => 0.1), 11, 0.76), bw = (y) => lerp(0.185, 0.112, c01(y / (T * 0.74)));
    const ost = (s) => (v) => { if (v < 0.25) return [s * lerp(0.098, 0.094, v * 4), lerp(T * 0.7, T * 0.8, v * 4), 0]; if (v < 0.55) { const q = (v - 0.25) / 0.3; return [s * lerp(0.094, 0.085, q), T * 0.8, PI * q]; } const q = (v - 0.55) / 0.45; return [s * lerp(0.085, -0.15, q), lerp(T * 0.8, 0.05, q), PI, 1, s * -0.5]; };
    Gm.bib = paint(cmerge([sheet((u, v, o) => { const y = lerp(T * 0.755, -0.03, v), x = lerp(1, -1, u) * bw(y); o[0] = x; o[1] = y - 0.012 * (1 - v) * (1 - Math.pow(Math.abs(u - 0.5) * 2, 2)); o[2] = face(jack, x, y) + 0.0125 + 0.004 * sin(y * 30 + u * 5); }, 16, 16, 0.006), sheet((u, v, o) => { const y = lerp(T * 0.757, T * 0.715, v), x = lerp(1, -1, u) * bw(y) * 1.005; o[0] = x; o[1] = y - 0.012 * (1 - Math.pow(Math.abs(u - 0.5) * 2, 2)); o[2] = face(jack, x, y) + 0.0175; }, 14, 1, 0.005), strip(jack, ost(1), 0.019, 0.007, 30), strip(jack, ost(-1), 0.019, 0.0085, 30)]), aprC, 8);
    Gm.pocket = cmerge([paint(bx(0.1, 0.085, 0.012, 0.03, T * 0.5, fz(0.03, T * 0.5) + 0.014, [-0.08, 0, 0]), aprC, 9), paint(cmerge([rod(0.0035, 0.0035, 0.17, 6, [0.055, T * 0.64, fz(0.05, T * 0.6) + 0.018], [0.06, 0, -0.06]), rod(0.0035, 0.0035, 0.16, 6, [0.046, T * 0.63, fz(0.05, T * 0.6) + 0.02], [0.06, 0, 0.05])]), flat([0.5, 0.48, 0.44], 0.2)), paint(rod(0.006, 0.006, 0.05, 8, [0.012, T * 0.6, fz(0.01, T * 0.6) + 0.016], [0.1, 0, 0.1]), flat([0.82, 0.8, 0.75], 0.1)), paint(cmerge([-1, 1].map((s) => bx(0.034, 0.026, 0.008, s * 0.098, T * 0.72, fz(s * 0.098, T * 0.72) + 0.016, [-0.3, 0, 0]))), enamel(STEEL, 3, 0.05))]);
    const pel = pelvisFn(P), beltF = (x, y, z) => S.smin(pel(x, y, z) - 0.034, S.ell(x, y, z, 0, 0.05, 0.008, 0.186, 0.12, 0.158), 0.04), yb = 0.075;
    Gm.apron = paint(sheet((u, v, o) => { const a = lerp(1.2, -1.2, u), e = Math.abs(u - 0.5) * 2, r = 0.188 + 0.03 * v + 0.007 * sin(u * 15 + v * 2) * v + 0.012 * Math.pow(e, 4) * v; o[0] = sin(a) * r * 1.08; o[1] = lerp(0.1, -0.585, v) + 0.02 * Math.pow(e, 3) * v + 0.004 * sin(u * 23) * v; o[2] = cos(a) * r * (0.94 - 0.02 * v) + 0.004; }, 18, 12, 0.007), (x, y, z, nx, ny, nz, o) => { aprC(x, y, z, nx, ny, nz, o); const e = c01((-0.44 - y) * 5), f = fbm(x * 22, y * 22, z * 22); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], [0.1, 0.085, 0.07][i], e * c01(f * 1.5) * 0.85); }, 8);
    Gm.belt = cmerge([sculpt((x, y, z) => S.smax(beltF(x, y, z) - 0.006, Math.abs(y - yb) - 0.021, 0.004), [-0.27, 0.03, -0.22], [0.27, 0.12, 0.23], 0.0135, worn([0.2, 0.135, 0.085], 7), 9), paint(bx(0.05, 0.04, 0.01, 0.02, yb, face(beltF, 0.02, yb) + 0.009), enamel(BRASS, 5)),
      paint(cmerge([rod(0.0085, 0.0095, 0.24, 8, [0.222, -0.06, 0.02], [0.05, 0, 0.1]), bx(0.016, 0.022, 0.12, 0.212, 0.05, 0.02)]), enamel(STEEL, 9, 0.02))]);
    Gm.seat = sculpt((x, y, z) => pel(x, y, z) - 0.02, [-0.27, -0.22, -0.22], [0.27, 0.13, 0.22], 0.0175, worn(DENIM, 15), 15);
    // --- on his back: two bottles in a frame of angle iron, strapped; a regulator with its gauges on either
    const b0 = bz(0, T * 0.4) - 0.022, zb = b0 - 0.078, tank = (x, r, l, y) => cmerge([rod(r, r, l, 16, [x, y, zb]), xf(new THREE.SphereGeometry(r, 16, 7, 0, TAU, 0, PI / 2), [x, y + l / 2, zb], [0, 0, 0], [1, 0.8, 1]), rod(r * 1.03, r * 1.03, 0.022, 20, [x, y - l / 2 + 0.011, zb])]), neck = (x, r, l, y) => { const h = y + l / 2 + r * 0.8; return cmerge([rod(0.016, 0.02, 0.05, 10, [x, h + 0.01, zb]), rod(0.0225, 0.0225, 0.014, 8, [x, h + 0.046, zb]), rod(0.0095, 0.0095, 0.07, 8, [x, h + 0.016, zb - 0.02], [PI / 2, 0, 0]), rod(0.021, 0.021, 0.014, 14, [x - 0.022, h + 0.034, zb - 0.052], [PI / 2, 0, 0]), rod(0.019, 0.019, 0.014, 14, [x + 0.024, h + 0.026, zb - 0.052], [PI / 2, 0, 0])]); };
    const TA = [0.079, 0.07, 0.44, T * 0.48], TB = [-0.08, 0.077, 0.33, T * 0.42];
    Gm.tanks = cmerge([paint(tank(...TA), enamel(GREYB, 5, 0.03), 8), paint(tank(...TB), enamel(REDB, 9, 0.03), 8), paint(cmerge([neck(...TA), neck(...TB)]), enamel(BRASS, 3)), paint(cmerge([TA, TB].flatMap(([x, r, l, y]) => { const h = y + l / 2 + r * 0.8; return [rod(0.0165, 0.0165, 0.0155, 14, [x - 0.022, h + 0.034, zb - 0.053], [PI / 2, 0, 0]), rod(0.0145, 0.0145, 0.0155, 14, [x + 0.024, h + 0.026, zb - 0.053], [PI / 2, 0, 0])]; })), flat([0.8, 0.78, 0.7], 0.08)),
      paint(cmerge([bx(0.022, 0.5, 0.012, -0.11, T * 0.46, b0 + 0.004), bx(0.022, 0.5, 0.012, 0.11, T * 0.46, b0 + 0.004), bx(0.3, 0.012, 0.17, 0, T * 0.46 - 0.262, zb + 0.01), bx(0.24, 0.022, 0.012, 0, T * 0.74, b0 + 0.002), ...[T * 0.3, T * 0.66].map((y) => sheet((u, v, o) => { const a = lerp(-1.9, 1.9, u), s = Math.sign(a), q = Math.abs(a); if (q > 0.6) { const c = lerp(0, 1.5, (q - 0.6) / 1.3); o[0] = -s * (0.08 + 0.082 * sin(c)); o[2] = zb - 0.082 * cos(c); } else { o[0] = -s * 0.08 * q / 0.6; o[2] = zb - 0.082; } o[1] = y + 0.012 - 0.024 * v; }, 26, 1, 0.004))]), enamel([0.2, 0.2, 0.19], 11, 0.02))]);
    Gm.ports = [[TA[0], TA[3] + TA[2] / 2 + TA[1] * 0.8 + 0.01, zb - 0.056], [TB[0], TB[3] + TB[2] / 2 + TB[1] * 0.8 + 0.01, zb - 0.056]];
    // --- arms and legs
    const ua = upperArmFn(P), fa = forearmFn(P), CU = -P.A2 + 0.07;
    const armF = (x, y, z) => { const a = Math.atan2(x, z), v = y + P.A1, el = Math.exp(-Math.pow(v / 0.085, 2)); let u = S.smin(ua(x, y, z) - 0.018, S.cone(x, y, z, 0, -0.02, 0, 0, -P.A1 - 0.01, 0, 0.09, 0.073), 0.03), d = S.smin(fa(x, v, z) - 0.014, S.cone(x, v, z, 0, -0.01, 0, 0, CU, 0, 0.069, 0.058), 0.02); d = S.smin(u, d, 0.02) - 0.0085 * sin(y * 40 + 2.2 * sin(a + 0.6)) * c01((-y - 0.1) * 9); return d - 0.006 * sin(v * 84 + 1.4 * sin(a * 2)) * el * c01(0.55 + cos(a)) - wrk(0, x, y, z, 8); };
    Gm.sleeve = tubeOf(armF, [0.12, 0, -0.035, -0.07, -0.1, -0.13, -0.16, -0.19, -0.22, -0.245, -0.265, ...[...Array(11)].map((_, k) => -0.282 - k * 0.0125), -0.43, -0.455, -0.48, -0.505, -P.A1 + CU], 18, { yj: -P.A1, band: 0.068, cap: 3, inner: 0.01, uv: 7, col: burnt(worn(SUEDE, 8, null, (x, y) => 0.4 * c01((-y - 0.42) * 7)), 3, 0.78) });
    const buff = burnt(worn(BUFF, 21, null, (x, y) => 0.1 + 0.9 * c01((-y - 0.08) * 9)), 9, 0.79), gf = handFn(P, HAND.grip, [0.8, 0.7]);
    Gm.handR = sculpt((x, y, z) => S.smin(gf(x, y, z) - 0.006, S.cone(x, y, z, 0, 0.04, 0, 0, -0.03, 0, 0.044, 0.036), 0.012), [-0.07, -0.24, -0.09], [0.11, 0.05, 0.1], 0.0078, buff, 12); Gm.handL = flipX(Gm.handR);
    Gm.cuff = paint(sheet((u, v, o) => { const a = u * TAU, r = lerp(0.079, 0.043, Math.pow(v, 0.8)) + 0.004 * sin(a * 5 + 1) * (1 - v); o[0] = sin(a) * r; o[1] = lerp(-P.A2 + 0.175, -P.A2 - 0.01, v); o[2] = cos(a) * r; }, 18, 7, 0.006, true), (x, y, z, nx, ny, nz, o) => { burnt(worn(BUFF, 23, null, () => 0.12), 7, 0.79)(x, y, z, nx, ny, nz, o); if (Math.abs(y + P.A2 - 0.155) < 0.004) { o[0] *= 0.5; o[1] *= 0.5; o[2] *= 0.5; } }, 10);
    const th = thighFn(P), sh = shinFn(P), HEM = -P.L2 + 0.1, den = worn(DENIM, 12, null, (x, y) => 0.1 + 0.5 * c01((-y - 0.55) * 3));
    const legF = (x, y, z) => { const v = y + P.L1, a = Math.atan2(x, z), kn = Math.exp(-Math.pow(v / 0.09, 2)); let u = S.smin(th(x, y, z) - 0.014, S.cone(x, y, z, 0, -0.1, 0, 0, -P.L1, 0.004, 0.096, 0.08), 0.03) - 0.004 * sin(y * 36 + x * 24 + z * 10) * c01((-y - 0.2) * 5) * (1 - kn), d = S.smin(S.cone(x, v, z, 0, 0, 0.004, 0, HEM, -0.002, 0.08, 0.072), sh(x, v, z) - 0.012, 0.02); d = S.smin(u, d, 0.025); return d - 0.005 * sin(v * 78 + 1.3 * sin(a * 2)) * kn * c01(0.4 - cos(a)) - wrk(0, x, y, z, 15); };
    Gm.leg = tubeOf(legF, [0.1, 0, -0.05, -0.1, -0.15, -0.2, -0.25, -0.29, -0.32, ...[...Array(10)].map((_, k) => -0.345 - k * 0.0155), -0.515, -0.555, -0.6, -0.65, -0.695, HEM - P.L1], 18, { yj: -P.L1, band: 0.07, cap: 3, inner: 0.01, uv: 15, col: den });
    // spats of hide over heavy boots with a steel toe
    Gm.spat = paint(sheet((u, v, o) => { const a = u * TAU, r = lerp(0.068, 0.078, Math.pow(v, 1.6)) * (1 - 0.1 * sin(PI * v)); const f = c01(cos(a)) * c01((v - 0.72) / 0.28); o[0] = sin(a) * r; o[1] = lerp(-P.L2 + 0.24, -P.L2 - 0.035, v) + 0.012 * f; o[2] = cos(a) * r * 1.04 + 0.055 * f + 0.004; }, 18, 9, 0.007, true), (x, y, z, nx, ny, nz, o) => { burnt(worn([0.34, 0.265, 0.2], 27, (a, b) => 0.35 * c01((-P.L2 + 0.05 - b) * 9), () => 0.25), 13, 0.77)(x, y, z, nx, ny, nz, o); if (x > 0.03 && Math.abs(z) < 0.012) { const q = sin(y * 150) > 0.5; o[0] = lerp(o[0], 0.4, q ? 0.7 : 0); o[1] = lerp(o[1], 0.37, q ? 0.7 : 0); o[2] = lerp(o[2], 0.3, q ? 0.7 : 0); } }, 9);
    Gm.boot = sculpt((x, y, z) => { const a = -P.ank; let d = footFn(P, false)(x, y, z) - 0.008; d = S.smin(d, S.box(x, y, z, 0.0, a + 0.007, 0.045, 0.058, 0.017, 0.142, 0.014), 0.012); d = S.smin(d, S.ell(x, y, z, 0.002, a + 0.038, 0.135, 0.052, 0.036, 0.06), 0.014); d = S.smin(d, S.cap(x, y, z, 0, 0, 0, 0, 0.05, -0.002, 0.05), 0.02); return S.smax(d, -(y - a + 0.014), 0.004); }, [-0.085, -P.ank - 0.03, -0.12], [0.085, 0.09, 0.22], 0.0115, (x, y, z, nx, ny, nz, o) => { const sole = y < -P.ank + 0.016, toe = z > 0.115 && y > -P.ank + 0.02; if (toe) enamel([0.17, 0.165, 0.155], 21, 0.0)(x, y, z, nx, ny, nz, o); else worn(sole ? [0.1, 0.09, 0.085] : [0.2, 0.14, 0.095], 31, () => 0.25)(x, y, z, nx, ny, nz, o); }, 9);
    // --- the head: what the light has done to it: red, blistered, the brows gone; a cap of hide over the skull and down the neck
    Gm.head = sculpt(headFn(P, { gaunt: 0.45, gape: 0.25 }), [-0.11, -0.06, -0.14], [0.11, 0.33, 0.15], 0.0092, (x, y, z, nx, ny, nz, o) => {
      deadSkin([0.5, 0.43, 0.37], 7)(x, y, z, nx, ny, nz, o); const n = fbm(x * 26, y * 26, z * 26), ax = Math.abs(x), r = c01((n - 0.5) * 5) * c01(z * 12) * 0.55, so = c01((fbm(x * 14 + 3, y * 11, z * 14) - 0.36) * 2.2) * c01((z + 0.02) * 9) * 0.62, sk = c01(1.4 - Math.hypot((ax - 0.032) / 0.029, (y - 0.181) / 0.022)) * (z > 0.05 ? 1 : 0), mt = c01(1.2 - Math.hypot(x / 0.026, (y - 0.121) / 0.011)) * (z > 0.07 ? 1 : 0), st = y < 0.15 && z > 0 ? 0.3 * vn(x * 240, y * 240, z * 240) : 0, k = (1 - 0.82 * sk) * (1 - 0.75 * mt) * (1 - st);
      o[0] = lerp(lerp(o[0], 0.43, r), SOOT[0], so) * k; o[1] = lerp(lerp(o[1], 0.235, r), SOOT[1], so) * k; o[2] = lerp(lerp(o[2], 0.18, r), SOOT[2], so) * k;
    }, 12);
    Gm.eyes = paint(cmerge([-1, 1].map((s) => new THREE.SphereGeometry(0.0112, 12, 9).translate(s * 0.0322, 0.1805, 0.0725))), (x, y, z, nx, ny, nz, o) => { const r = Math.hypot(Math.abs(x) - 0.0318, y - 0.179), k = (z > 0.075 && r < 0.0055 ? 0.3 : 1) * (1 - 0.6 * c01((y - 0.181) * 150)); o[0] = 0.42 * k; o[1] = 0.38 * k; o[2] = 0.32 * k; }, 9);
    const sku = (x, y, z) => { let d = S.ell(x, y, z, 0, 0.212, -0.018, 0.084, 0.098, 0.108); d = S.smin(d, S.cone(x, y, z, 0, 0.16, -0.05, 0, 0.0, -0.045, 0.072, 0.088), 0.04); d = S.smax(d, -S.ell(x, y, z, 0, 0.14, 0.1, 0.07, 0.095, 0.09), 0.01); return S.smax(d - 0.002 * sin(y * 70 + x * 20), -0.01 - y, 0.006); };
    Gm.cap = sculpt(sku, [-0.11, -0.03, -0.16], [0.11, 0.33, 0.1], 0.0115, (x, y, z, nx, ny, nz, o) => { burnt(worn([0.31, 0.27, 0.22], 33, null, () => 0.15), 15, 0.8)(x, y, z, nx, ny, nz, o); if (Math.abs(x) < 0.0035 || Math.abs(y - 0.19) < 0.003) { o[0] *= 0.5; o[1] *= 0.5; o[2] *= 0.5; } }, 9);
    // the mask, on its own hinge at the temples (its root there): one curved plate from brow to throat, a raised frame, a small dark pane
    const pw = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e), MA = (u, v, o) => { const a = lerp(1.42, -1.42, u), q = v * v; o[0] = pw(sin(a), 0.72) * lerp(0.108, 0.082, q); o[1] = lerp(0.082, -0.2, v) + 0.016 * c01(1 - v * 5) * (1 - Math.abs(u - 0.5) * 2) + 0.03 * v * Math.pow(Math.abs(u - 0.5) * 2, 3); o[2] = pw(cos(a), 0.62) * (lerp(0.128, 0.118, v) + 0.014 * sin(PI * Math.min(1, v * 1.15))) - 0.006; };
    const mc = (x, y, z, nx, ny, nz, o) => { enamel(MASKC, 5, 0.03)(x, y, z, nx, ny, nz, o); const s = burnt(() => 0, 19, 0.8), h = c01((-0.03 - y) * 7) * 0.5 * fbm(x * 30, y * 14, z * 30) * 0.6; for (let i = 0; i < 3; i++) o[i] = lerp(o[i], [0.42, 0.36, 0.3][i], h); s(x, y, z, nx, ny, nz, o); };
    Gm.mask = cmerge([paint(sheet(MA, 24, 14, 0.006), mc, 9), paint(cmerge([bx(0.126, 0.014, 0.022, 0, 0.033, 0.137), bx(0.126, 0.014, 0.022, 0, -0.041, 0.139), bx(0.014, 0.088, 0.022, 0.058, -0.004, 0.137), bx(0.014, 0.088, 0.022, -0.058, -0.004, 0.137), bx(0.02, 0.05, 0.01, 0, -0.1, 0.136, [0.05, 0, 0]), ...[-1, 1].flatMap((s) => [rod(0.02, 0.02, 0.022, 14, [s * 0.108, 0.012, 0.0], [0, 0, PI / 2]), bx(0.012, 0.03, 0.07, s * 0.104, 0.006, 0.03)])]), enamel([0.13, 0.13, 0.125], 15, 0.06), 12), paint(cmerge([[0.058, 0.033], [-0.058, 0.033], [0.058, -0.041], [-0.058, -0.041]].map(([x, y]) => rod(0.0048, 0.0048, 0.006, 7, [x, y, 0.15], [PI / 2, 0, 0]))), flat([0.5, 0.49, 0.46], 0.2)), paint(cord([...Array(13)].map((_, k) => { const a = lerp(1.5, TAU - 1.5, k / 12); return [sin(a) * 0.1, 0.012 + 0.02 * c01(-cos(a)), cos(a) * 0.118 - 0.012]; }), 0.007, { sides: 5, rings: 20, flat: 2 }), flat([0.2, 0.17, 0.14], 0.2))]);
    Gm.pane = bx(0.104, 0.062, 0.006, 0, -0.004, 0.139);
    // --- the torch: a brass handle, its two valves and pipes, the head bent over
    const g = [0.02, -P.gripY];
    Gm.torch = cmerge([paint(cmerge([rod(0.0155, 0.0155, 0.17, 12, [g[0], g[1], 0.01], [PI / 2, 0, 0]), ...[-0.05, -0.03, -0.01, 0.01, 0.03, 0.05].map((z) => rod(0.0172, 0.0172, 0.008, 12, [g[0], g[1], z], [PI / 2, 0, 0]))]), flat([0.13, 0.12, 0.11], 0.3)), paint(cmerge([rod(0.0165, 0.014, 0.05, 12, [g[0], g[1], 0.12], [PI / 2, 0, 0]), cord([[g[0] - 0.007, g[1] - 0.003, 0.13], [g[0] - 0.007, g[1] - 0.006, 0.19], [g[0] - 0.004, g[1] - 0.05, 0.215], [g[0], g[1] - 0.1, 0.212]], 0.005, { sides: 6, rings: 14 }), cord([[g[0] + 0.007, g[1] + 0.003, 0.13], [g[0] + 0.007, g[1] + 0.006, 0.2], [g[0] + 0.004, g[1] - 0.05, 0.227], [g[0], g[1] - 0.1, 0.216]], 0.005, { sides: 6, rings: 14 }), rod(0.013, 0.008, 0.05, 12, [g[0], g[1] - 0.112, 0.2135], [0.1, 0, 0]), rod(0.0115, 0.0115, 0.01, 8, [g[0] + 0.019, g[1], 0.108], [0, 0, PI / 2]), rod(0.0115, 0.0115, 0.01, 8, [g[0], g[1] + 0.02, 0.116])]), enamel(BRASS, 21))]);
    faced(named(Gm)); Gm.apron = welded(Gm.apron); return Gm;
  });
  let flG = null; const flameGeo = () => flG || (flG = [new THREE.ConeGeometry(0.0085, 0.075, 10, 1, true).rotateX(PI).translate(0, -0.0375, 0), new THREE.ConeGeometry(0.024, 0.24, 12, 3, true).rotateX(PI).translate(0, -0.12, 0)]);
  B.welder = function (root, M) {
    const P = PW, T = P.T, Gm = weldGeo(), J = skeleton(root, P), { hips, spine, head, arms, L } = J, hy0 = P.hipY;
    const hide = mkMat(M, { roughness: 0.93 }, 'leather'), cloth = mkMat(M, { roughness: 0.97 }, 'weave'), kit = mkMat(M, { roughness: 0.5, metalness: 0.3 }, 'polymer'), skin = coat(M.skin, 'skin', { roughness: 0.6 }), wet = mkMat(M, { roughness: 0.2 }, null), dark = coat(M.sec, 'leather', { roughness: 0.75 });
    const pane = new THREE.MeshStandardMaterial({ color: 0x0c1410, roughness: 0.06, metalness: 0.4, emissive: 0x9fc4ff, emissiveIntensity: 0.1 }), core = new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }), halo = new THREE.MeshBasicMaterial({ color: 0x3a6cff, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); M.all.push(pane, core, halo);
    const b = feeder(1.35), ck = {}, sewn = [];
    put(spine, Gm.jacket, hide); put(spine, Gm.flap, hide); put(spine, Gm.bib, hide); put(spine, Gm.pocket, kit); put(spine, Gm.tanks, kit); put(hips, Gm.belt, dark); put(hips, Gm.seat, cloth); sewn.push(skirtOn(hips, L, Gm.apron, hide, b, P, [0.136, 0.118, 0.102]));
    for (const A of arms) { sewn.push(tubeOn(A.sh, A.el, Gm.sleeve, hide, b, A.s > 0, 'sleeve')); put(A.el, Gm.cuff, hide); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, hide); }
    for (const l of L) { sewn.push(tubeOn(l.hip, l.kn, Gm.leg, cloth, b, l.s > 0, 'leg')); put(l.kn, Gm.spat, hide); put(l.an, Gm.boot, dark); }
    put(head, Gm.head, skin); put(head, Gm.eyes, wet); put(head, Gm.cap, hide); const mask = joint(head, 0, 0.19, 0.004); put(mask, Gm.mask, kit); put(mask, Gm.pane, pane).castShadow = false;
    for (const s of [-1, 1]) put(head, H.eyeGeo(), M.eye, s * 0.0325, 0.18, 0.072, 0, 0, 0, 0.002).castShadow = false;
    const torch = joint(arms[0].hand, 0, 0, 0); put(torch, Gm.torch, kit); const fire = joint(torch, TIP[0], TIP[1], TIP[2]), FG = flameGeo(), f0 = put(fire, FG[0], core), f1 = put(fire, FG[1], halo); f0.castShadow = f1.castShadow = false; fire.rotation.x = -0.24;
    // the two hoses, over his right shoulder blade and down to the torch's tail
    Gm.ports.forEach((p, i) => sewn.push(hoseOn(spine, 0.0085, 6, kit, b, (Q) => { Q[0].set(p[0], p[1], p[2]); under(torch, spine, 0.02, -P.gripY + (i ? 0.007 : -0.007), -0.09, Q[3]); under(torch, spine, 0.02, -P.gripY, -0.2, Q[2]); Q[1].set(-0.3 - 0.03 * i, T * (0.55 - 0.1 * i), -0.2 + 0.03 * i); Q[2].lerp(Q[1], 0.25); }, i ? [0.44, 0.1, 0.08] : [0.1, 0.25, 0.3])));
    const all = [root, hips, spine, head, mask, ...arms.flatMap((A) => [A.sh, A.el, A.hand]), ...L.flatMap((l) => [l.hip, l.kn, l.an])], at0 = all.map((o) => o.position.clone()), tg = V(), to = V(), pole = V(), d2 = V(), d3 = V(); let last = { t: 0 }; b.mk = 0; b.mkT = -9;
    const burn = (k, t) => { const q = 0.85 + 0.15 * sin(t * 71 + b.seed); fire.visible = k > 0.01; f0.scale.set(0.8 + 0.5 * k, (0.35 + 0.75 * k) * q, 0.8 + 0.5 * k); f1.scale.set(0.6 + 0.8 * k, (0.25 + 1.0 * k) * q, 0.6 + 0.8 * k); };
    const MASKUP = -1.22;
    // act: { k: 'shower' | 'cut', w, s }
    function pose(a, act) {
      for (let i = 0; i < all.length; i++) all[i].position.copy(at0[i]);
      const m = b.on ? b.m : c01(a.mv || 0), w = b.on ? b.ph : a.walk || 0, t = a.t || 0, still = 1 - m, fl = a.flinch || 0, s1 = sin(w), fw = b.on && b.fw < 0 ? -1 : 1, br = sin(t * 1.25 + b.seed);
      const sh = act && act.k === 'shower', ct = act && act.k === 'cut', aw = act ? act.w : 0, as = act ? act.s : -1;
      if (act && (as >= 0 || aw > 0.24)) b.mkT = t + 1.5;
      // his left hand up to the mask's edge, and the nod that shuts it
      const gr = act && as < 0 ? seg(aw, 0.02, 0.22) * (1 - seg(aw, 0.3, 0.5)) : 0, nod = act && as < 0 ? seg(aw, 0.2, 0.3) * (1 - seg(aw, 0.36, 0.6)) : 0;
      const aim = !sh ? 0 : as < 0 ? seg(aw, 0.3, 0.8) : 1 - seg(as, SH.T + 0.1, SH.T + 0.5), on = sh && as >= 0 && as < SH.T ? 1 : 0, jit = on ? sin(t * 83) * 0.008 : 0, lean = sh ? (as < 0 ? -0.1 * seg(aw, 0.4, 0.95) : 0.2 * seg(as, 0, 0.1) * (1 - seg(as, SH.T, SH.T + 0.4))) : 0;
      const low = !ct ? 0 : as < 0 ? seg(aw, 0.3, 0.75) : 1 - seg(as, 0.55, 1.0), drag = ct && as >= 0 ? seg(as, 0, 0.16) : 0;
      const g = gait(w, 0.6 * m * fw, 0.065, 0.2), hy = hy0 - 0.02 - 0.02 * m * Math.abs(cos(w)) - 0.05 * aim - 0.31 * low - 0.04 * fl + 0.004 * br;
      root.rotation.set(0, 0, 0.045 * s1 * m); root.position.set(0, 0, 0); hips.position.set(0.012 * still, hy, 0); hips.rotation.set(0.02 * m + 0.1 * low, 0.13 * s1 * m + 0.16 * aim - low * (0.45 - 0.6 * drag), 0.045 * s1 * m);
      spine.rotation.set(0.16 + 0.05 * m + lean + 0.42 * low - 0.25 * fl + 0.014 * br + 0.05 * nod, -0.18 * s1 * m + 0.1 * aim - low * (0.5 - 0.95 * drag) + jit, -0.03 * s1 * m - 0.1 * low * (1 - drag));
      const ry = hips.rotation.y + spine.rotation.y; head.rotation.set(-0.1 - 0.35 * low + 0.34 * nod - lean * 0.7 - 0.2 * fl, 0.12 * sin(t * 0.43 + b.seed) * still * (1 - aim) * (1 - low) - ry * Math.max(aim, low, m * 0.8), 0.05 * still + 0.08 * aim);
      mask.rotation.x = MASKUP * (1 - b.mk);
      step(L[0], P, hy, g[0] - 0.05 * still - 0.14 * aim - 0.34 * low, g[1], g[2] + 0.55 * low, 0.09 + 0.05 * low - hips.rotation.z); step(L[1], P, hy, g[3] + 0.06 * still + 0.18 * aim + 0.3 * low, g[4], g[5], 0.09 + 0.05 * low - hips.rotation.z);
      const tilt = spine.rotation.x + hips.rotation.x;
      for (const A of arms) {
        const s = A.s;
        if (s < 0) {
          // the torch: low at his side, its nozzle to the floor; held out before him, upright; drawn along the floor from behind him to the front
          tg.set(-0.315, T - 0.635 + 0.012 * s1 * m, 0.17 + 0.1 * -s1 * m * 0.6); d2.set(0.1, 0.35, 0.95); pole.set(-0.8, -0.3, -0.5);
          to.set(-0.1 * cos(ry) - 0.42 * sin(ry) + jit, T * 0.62 - tilt * 0.34, 0.46 * cos(ry)); tg.lerp(to, aim); d3.set(0.1, cos(tilt), sin(tilt) * -1 + 0.1); d2.lerp(d3, aim); pole.lerp(to.set(-0.7, -0.9, -0.2), aim);
          if (low > 0) { const q = lerp(-1.15, 0.35, drag), R = lerp(0.5, 0.62, drag); toSp(to.set(sin(q) * R - 0.08, lerp(0.4, 0.27, drag), cos(q) * R * 0.95 + 0.1)); tg.lerp(to, low); dirSp(d3.set(sin(q) * 0.7, 0.25, cos(q) * 0.7)); d2.lerp(d3, low); pole.lerp(to.set(-0.8, 0.6, -0.4), low); }
          d2.normalize(); reach(A, P, tg.x, tg.y, tg.z, pole, d2, 0);
        } else {
          tg.set(0.3 + 0.012 * m, T - 0.69 + 0.012 * br, 0.09 + 0.12 * s1 * m); pole.set(0.8, -0.1, -0.5); let tw = 0.35;
          to.set(0.13, T + 0.33, 0.16); tg.lerp(to, gr); pole.lerp(to.set(0.9, -0.3, 0.1), gr);
          to.set(0.06 * cos(ry) - 0.34 * sin(ry), T * 0.5 - tilt * 0.3, 0.36 * cos(ry)); tg.lerp(to, aim);
          // (down on the floor to hold him up as he cuts)
          if (low > 0) { toSp(to.set(0.36, 0.3, 0.3)); tg.lerp(to, low * (1 - gr)); pole.lerp(to.set(0.9, 0.5, -0.3), low); }
          reach(A, P, tg.x, tg.y, tg.z, pole, null, tw - 0.9 * aim);
        }
      }
      const p = 0.16 + (sh ? (as < 0 ? 0.5 * seg(aw, 0.35, 1) : on ? 1.1 : 0.3 * (1 - seg(as, SH.T, SH.T + 0.3))) : 0) + (ct ? (as < 0 ? 0.7 * seg(aw, 0.35, 1) : 1.1 * (1 - seg(as, 0.3, 0.7))) : 0); burn(p, t); pane.emissiveIntensity = 0.08 + (p > 0.3 ? p * (1.1 + 0.3 * sin(t * 57)) : 0);
    }
    // out of the root's space into the spine's as it is posed
    const _mi = new THREE.Matrix4(); const inv = () => { hips.updateMatrix(); spine.updateMatrix(); return _mi.multiplyMatrices(hips.matrix, spine.matrix).invert(); }, toSp = (v) => v.applyMatrix4(inv()), dirSp = (v) => v.transformDirection(inv());
    // down on his knees (a), then over on his right side (u): the bottles will not let him lie on his back
    const felled = (a, u) => {
      for (let i = 0; i < all.length; i++) all[i].position.copy(at0[i]); const z = b.s || 1, f = 1.5 * u, KY = 0.09;
      root.rotation.set(0, 0, f); root.position.set(0.0, (0.26 * sin(f)) * z, 0); hips.position.set(0, lerp(hy0 - 0.02, KY + P.L1 + 0.01, a) * (1 - 0.0 * u), lerp(0, -0.05, a)); hips.rotation.set(0.12 * u, 0, 0); spine.rotation.set(lerp(0.16, 0.45, a) - 0.1 * u, 0.15 * u, 0.1 * u); head.rotation.set(0.45 * a - 0.2 * u, 0.1 * u, 0.28 * u);
      for (const l of L) { const s = l.s; l.hip.rotation.set(lerp(-0.1, lerp(-0.05, s < 0 ? -0.95 : -0.45, u), a), 0, s * 0.1 * (1 - u) + 0.05 * u); l.kn.rotation.set(lerp(0.15, lerp(PI / 2 + 0.1, s < 0 ? 1.35 : 0.8, u), a), 0, 0); l.an.rotation.set(lerp(-0.05, lerp(1.0, 0.5, u), a), 0, 0); }
      for (const A of arms) { const s = A.s; to.set(s * 0.33, -0.06, 0.12); tg.set(s < 0 ? -0.24 : 0.1, s < 0 ? T * 0.72 : T * 0.2, s < 0 ? 0.56 : 0.42); to.lerp(tg, u); reach(A, P, to.x, to.y, to.z, pole.set(s * (1 - 0.6 * u), -0.5, s < 0 ? -0.1 : 0.4 * u - 0.3), null, s * 0.3); }
      mask.rotation.x = MASKUP * (1 - b.mk);
    };
    function die(T1) { const a = Math.pow(c01(T1 / 0.42), 1.5), u = Math.pow(c01((T1 - 0.4) / 0.55), 2.2), bn = T1 > 0.95 ? 0.03 * Math.exp(-(T1 - 0.95) * 11) * Math.abs(sin((T1 - 0.95) * 16)) : 0; felled(a, u - bn); b.mk = Math.max(b.mk, seg(T1, 0.22, 0.4)); mask.rotation.x = MASKUP * (1 - b.mk); const k = T1 < 0.9 ? 0.3 * Math.abs(sin(T1 * 23)) : 0.12 * (1 - seg(T1, 1.0, 1.6)); burn(k, T1); pane.emissiveIntensity = k * 0.8; }
    const model = {
      J, h: hy0 + P.spY + T + 0.36, r: 0.46, fa: { vy: 0, blood: 0x4a1a12 }, hr: b, core: { r: 0.2, o: V(0, hy0 + 0.24, 0) }, joints: all, torch, fire,
      hits: [{ n: head, r: 0.135, part: 'head', o: V(0, 0.19, 0.01) }, { n: spine, r: 0.235, part: 'body', o: V(0, T * 0.5, -0.02) }, { n: hips, r: 0.2, part: 'body', o: V(0, -0.06, 0) }],
      orn: { head, back: spine, backZ: [-0.2, -0.2], backY: T * 0.6 }, mats: [hide, cloth, kit, wet, pane, core, halo], own: sewn.map((q) => q.geo),
      animate(a) {
        const dt = clock(ck, a.t || 0); last = a; const t = a.t || 0, wd = winding(b, a, dt), want = b.mkT > t && b.mkT < t + 3 ? 1 : 0; b.mk = want ? Math.min(1, b.mk + dt * 11) : Math.max(0, b.mk - dt * 2.2); pose(a, wd > 0 ? { k: 'shower', w: wd, s: -1 } : null);
        if (b.rise < 1) { const k = b.rise, u = 1 - seg(k, 0.05, 0.55), q = 1 - seg(k, 0.5, 0.98); if (q > 0) { const A0 = all.map((o) => [o.position.clone(), o.quaternion.clone()]); felled(1, u); if (q < 1) for (let i = 0; i < all.length; i++) { const P1 = all[i].position.clone(), Q1 = all[i].quaternion.clone(); all[i].position.copy(A0[i][0]).lerp(P1, q); all[i].quaternion.copy(A0[i][1]).slerp(Q1, q); } } }
      },
      strike(k, q) { layOver(all, q, () => pose(last, { k, w: q.w, s: q.k })); },
      die(e) { die(e.deathT); }, down(k) { if (k > 0.002) die(k * 1.6); },
    };
    return model;
  };
  // the spray of sparks: how far, how wide, how long; the cut along the floor: how far and how fast it runs, half its width, how long it stays hot
  const SH = { R: 4.4, half: 0.5, T: 1.0, every: 0.25, lead: 0.1, turn: 0.55, wind: 0.85 };
  const CUT = { L: 9, v: 14, hw: 0.5, stay: 2.4, wind: 0.95, gap: 1.05 };

  // ---------------------------------------------------------------- how they sound (made here of audio.js's pieces)
  const mk = (pos, dur, vol, fn, wet) => { if (G.sfx && G.sfx.make) G.sfx.make(pos, dur, vol, fn, wet); };
  const clank = (k, t, f, g, d) => { for (const [m, q] of [[1, 1], [2.76, 0.55], [5.4, 0.3]]) k.tn({ t, type: 'sine', f0: f * m, f1: f * m * 0.99, g: g * q * 0.4, a: 0.0006, d: (d || 0.12) / Math.sqrt(m) }); k.nz({ t, f: [['bandpass', f * 3.3, 3]], g: g * 0.5, a: 0.0005, d: 0.012 }); };
  const crackle = (k, t, d, n, g) => { for (let i = 0; i < n; i++) k.nz({ t: t + Math.random() * d, f: [['highpass', k.vr(2400, 0.35)]], g: g * (0.4 + 0.6 * Math.random()), a: 0.0005, d: 0.005 + 0.012 * Math.random() }); };
  const SND = {
    step(pos, v, big) { mk(pos, 0.2, 0.42 * v, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', big ? 360 : 560]], g: 1, a: 0.0015, d: big ? 0.09 : 0.055 }); k.nz({ t: k.t + 0.003, buf: 'pink', f: [['bandpass', k.vr(big ? 1000 : 1700, 0.2), 1.3]], g: 0.35, a: 0.001, d: 0.025 }); if (Math.random() < 0.6) clank(k, k.t + 0.03, k.vr(big ? 520 : 1900, 0.25), 0.12, 0.05); }); },
    leak(pos, v) { mk(pos, 0.5, 0.32 * v, (k) => { k.nz({ t: k.t, f: [['bandpass', 4200, 1.1, 2600, 0.35]], g: 0.8, a: 0.01, d: 0.34 }); }); },
    hiss(pos) { mk(pos, 1.4, 0.7, (k) => { k.nz({ t: k.t, f: [['bandpass', 5200, 0.9, 1500, 1.1]], g: 0.9, a: 0.01, d: 1.1 }); k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 500]], g: 0.4, a: 0.01, d: 0.3 }); }); },
    spit(pos, v) { mk(pos, 0.25, 0.3 * v, (k) => { crackle(k, k.t, 0.14, 7, 0.8); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 1900, 1.2]], g: 0.25, a: 0.01, d: 0.12 }); }); },
    thud(pos, iron) { mk(pos, 0.7, 0.95, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 320]], g: 1, a: 0.002, d: 0.2 }); k.tn({ t: k.t, type: 'sine', f0: 92, f1: 40, g: 0.7, a: 0.002, d: 0.16 }); clank(k, k.t + 0.01, iron, 0.9, 0.32); clank(k, k.t + 0.14, iron * 1.31, 0.45, 0.2); clank(k, k.t + 0.23, iron * 1.06, 0.25, 0.2); }); },
    mask(pos) { mk(pos, 0.2, 0.6, (k) => { clank(k, k.t, 760, 0.7, 0.05); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 900, 1.5]], g: 0.7, a: 0.0008, d: 0.03 }); }); },
  };

  // ---------------------------------------------------------------- each frame, on every screen
  const FX = () => G.fx, _w = V(), _v = V(), RR = U.rand, UP = V(0, 1, 0), camD = (p) => p.distanceTo(G.camera.position);
  // one spark: thrown from p so that it comes down t later at (x, y, z), red as it dies
  const SG = 13, spark = (p, x, y, z, t, w, r, g, b, l) => FX().streak.spawn(p.x, p.y, p.z, (x - p.x) / t, (y - p.y) / t + 0.5 * SG * t, (z - p.z) / t, t, w, r, g, b, SG, 0, l || 0.035);
  const tipOf = (e) => e.model.fire.localToWorld(_w.set(0, -0.02, 0));
  const AMB = {
    rigger(e, b, d, dt) {
      const st = Math.floor(b.ph / PI + 0.35); if (st !== b.st0) { if (b.st0 !== undefined && b.v > 0.6 && d < 24) SND.step(e.pos, st & 1 ? 1 : 0.8, false); b.st0 = st; }
      if (d < 22 && Math.random() < dt * 0.12) { e.model.gun.localToWorld(_w.set(0, -0.12, -0.03)); SND.leak(_w.clone(), 0.8); FX().norm.spawn(_w.x, _w.y, _w.z, RR(-0.5, 0.5), -0.4, RR(-0.5, 0.5), 0.5, 0.04, 0.25, 0.7, 0.7, 0.7, 0.25, -0.1, 2); }
    },
    welder(e, b, d, dt) {
      const st = Math.floor(b.ph / PI + 0.35); if (st !== b.st0) { if (b.st0 !== undefined && b.v > 0.5 && d < 26) SND.step(e.pos, st & 1 ? 1.25 : 1, true); b.st0 = st; }
      const mk1 = b.mk > 0.9; if (mk1 && !b.mk0 && d < 26) SND.mask(e.centerPos()); b.mk0 = mk1;
      if (d < 26 && Math.random() < dt * 3.2) { const p = tipOf(e), n = Math.random() < 0.3 ? 5 : 1; for (let i = 0; i < n; i++) spark(p, p.x + RR(-0.35, 0.35), e.pos.y + 0.02, p.z + RR(-0.35, 0.35), RR(0.22, 0.4), 0.007, 2.2, 1.2, 0.4); if (n > 1) SND.spit(p.clone(), 0.8); }
    },
  };
  const back = (e, l, y) => V(e.pos.x + sin(e.yaw) * l, e.pos.y + y, e.pos.z + cos(e.yaw) * l);
  const DFX = {
    rigger(e, T0, T, dt) {
      if (camD(e.pos) > 45) return; const s = e.model.scale || 1;
      // (the bottle on his back blows off what is left in it)
      if (T0 <= 0) SND.hiss(e.centerPos()); if (T < 1.3) { e.model.J.spine.localToWorld(_w.set(-0.07, 0.4, -0.22)); e.model.J.spine.localToWorld(_v.set(-0.6, 0.55, -0.5)).sub(_w).normalize(); for (let n = dt * 70 * (1.3 - T); n > Math.random(); n--) FX().norm.spawn(_w.x, _w.y, _w.z, _v.x * RR(3, 5), _v.y * RR(3, 5), _v.z * RR(3, 5), RR(0.3, 0.5), 0.05, RR(0.3, 0.5), 0.75, 0.75, 0.74, 0.3, -0.1, 3.5); }
      if (T0 < 0.36 && T >= 0.36) FX().dust(back(e, 0.1, 0.05), V(0, 0.25, 0), 0x9a958a, 3);
      if (T0 < 0.84 && T >= 0.84) { const p = back(e, 1.0 * s, 0.05); SND.thud(p, 620); FX().dust(p, V(0, 0.25, 0), 0x9a958a, 7); }
    },
    welder(e, T0, T, dt) {
      if (camD(e.pos) > 45) return; const s = e.model.scale || 1;
      if (T < 1.1 && Math.random() < dt * 22) { const p = tipOf(e).clone(); FX().sparks(p, null, 4, 0xffc878, 3.4); if (Math.random() < 0.4) SND.spit(p, 1); }
      if (T0 < 0.95 && T >= 0.95) { const p = V(e.pos.x - cos(e.yaw) * 0.8 * s, e.pos.y + 0.05, e.pos.z + sin(e.yaw) * 0.8 * s); SND.thud(p, 300); FX().dust(p, V(0, 0.3, 0), 0x8f887c, 9); }
    },
  };
  const EP = E.Enemy.prototype, an0 = EP.animate, ud0 = EP.updateDeath;
  EP.animate = function (dt) {
    const m = this.model, b = m && m.hr; if (!b) return an0.call(this, dt);
    const k0 = this.state === 'spawn' && !(b.rT > 0) ? 0 : b.rise; feed(this, b, dt); b.yaw = this.yaw; const d = camD(this.pos);
    if (this.state === 'spawn' && k0 <= 0.5 && b.rise > 0.5 && d < 40) SND.step(this.pos.clone(), 1.5, this.def.hr === 'welder');
    const r = an0.call(this, dt); if (dt > 0 && this.alive && !this.dying && this.state !== 'spawn' && d < 45) AMB[this.def.hr](this, b, d, dt); return r;
  };
  EP.updateDeath = function (dt) { const T0 = this.deathT, r = ud0.call(this, dt), f = this.model && this.model.hr && DFX[this.def.hr]; if (f && !this.removed) f(this, T0, this.deathT, dt); return r; };

  // ---------------------------------------------------------------- their blows
  const Hm = MV.H, WARN = 0xff6040;
  const lvl = (toT, h) => Math.abs(toT.y) < h, dirTo = (toT) => Hm.flat(toT.x, toT.z);
  const along = (t, p, f) => (t.x - p.x) * f.x + (t.z - p.z) * f.z, off = (t, p, f) => Math.abs((t.x - p.x) * f.z - (t.z - p.z) * f.x);
  const stance = (id) => (e, J, q) => { const f = e.model.strike; if (f) f(id, q); };

  // rivets: he levels the gun, the rivet in its mouth heats from dark to white; seven of them, always from his right to his left across where
  // you stood. Each is a thing that flies: cover stops it
  const RV = { v: 32, h: 1.36, out: 0.8, wind: 0.85, k: 0.36, L: 20 };
  if (MV.shotShape) MV.shotShape('hrrivet', () => { const a = new THREE.CylinderGeometry(0.014, 0.014, 0.09, 8).rotateX(PI / 2), h = new THREE.SphereGeometry(0.023, 10, 6, 0, TAU, 0, PI / 2).scale(1, 0.8, 1).rotateX(PI / 2).translate(0, 0, 0.045); return [{ g: a, m: 'edge' }, { g: h, m: 'ember' }]; });
  MV.WARM.push(() => { const g = new THREE.Group(), m = G.combat.shotModel && G.combat.shotModel('hrrivet'); if (m) g.add(m); return g; });
  MV.S.rigAim = (pos) => mk(pos, 1.0, 0.8, (k) => { clank(k, k.t, 1250, 0.5, 0.04); clank(k, k.t + 0.07, 900, 0.5, 0.05); k.nz({ t: k.t + 0.12, f: [['bandpass', 1800, 1.6, 5200, 0.62]], g: 0.34, a: 0.45, d: 0.22 }); k.tn({ t: k.t + 0.12, type: 'sawtooth', lp: 900, f0: 70, f1: 150, fd: 0.65, g: 0.2, a: 0.3, d: 0.35 }); });
  MV.S.rigShot = (pos) => mk(pos, 0.3, 1, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 900]], g: 1, a: 0.0006, d: 0.045 }); clank(k, k.t, k.vr(640, 0.05), 0.9, 0.06); k.nz({ t: k.t + 0.012, f: [['bandpass', 3600, 1]], g: 0.5, a: 0.004, d: 0.05 }); k.tn({ t: k.t, type: 'triangle', f0: 190, f1: 70, g: 0.6, a: 0.0008, d: 0.05 }); });
  MV.V.rigShot = (p, f) => { FX().sparks(p, f, 5, 0xffb060, 6); FX().add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.05, 0.22, 0.1, 2.2, 1.2, 0.4, 0.9, 0, 0); FX().flash(p, 0xffa050, 3, 0.06, 5); FX().norm.spawn(p.x, p.y, p.z, f.x * 2.5, f.y * 2.5 + 0.3, f.z * 2.5, 0.35, 0.05, 0.3, 0.72, 0.72, 0.72, 0.28, -0.1, 4); };
  const rivets = {
    id: 'rivets', k: 'n', lockYaw: true,
    can(e, t, toT, d) { if (d < 2.4 || d > RV.L - 0.5 || Math.abs(toT.y) > d * 0.7) return null; return G.world.los(V(e.pos.x, e.pos.y + RV.h * (e.model.scale || 1), e.pos.z), t.eye) ? RV.wind : null; },
    begin(e, A, t, toT) {
      const s = e.model.scale || 1; A.p = V(e.pos.x, e.pos.y + RV.h * s, e.pos.z); A.f = V(t.pos.x - A.p.x, t.pos.y + Math.min(1.15, Math.max(0.6, t.eye.y - t.pos.y - 0.2)) - A.p.y, t.pos.z - A.p.z).normalize(); A.yaw = Math.atan2(A.f.x, A.f.z); A.i = 0; A.sz = s;
      const g = Hm.flat(A.f.x, A.f.z), c = Hm.onFloor(e.pos); if (Math.abs(A.f.y) < 0.3) { let L = 1.5; for (let u = 2; u <= Math.min(RV.L, Hm.reach(A.p, A.f, RV.L, 0.001)); u += 1) { const y = Hm.floor(c.x + g.x * u, c.y + 0.4, c.z + g.z * u); if (y == null || Math.abs(y - c.y) > 0.5) break; L = u; } Hm.fan(A, c, A.yaw, L, SWEEP.half + 0.35 / Math.max(3, L), A.wind, WARN); }
      MV.sound('rigAim', e.centerPos());
    },
    update(e, A) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      while (A.i < SWEEP.n && A.s >= A.i * SWEEP.every) { const f = Hm.turn(A.f, -SWEEP.at(A.i * SWEEP.every)), o = Math.min(RV.out * A.sz, Hm.reach(A.p, f, RV.out * A.sz + 0.2, 0.001) - 0.12); A.i++; if (o < 0.1) continue; const q = A.p.clone().addScaledVector(f, o); Hm.shoot(e, 'hrrivet', q, f, RV.v, { dmg: e.dmg * RV.k, radius: 0.22, life: RV.L / RV.v }); MV.show('rigShot', q, f); MV.sound('rigShot', q); }
      if (A.s > SWEEP.n * SWEEP.every + 0.5) MV.end(e); return MV.STAND;
    },
    pose(e, J, q) { const f = e.model.strike; if (!f) return; const A = e.attackState, t = MV.at(); let y; if (A && A.f && A.mid === 'rivets') y = A.f.y; else { const d = Math.hypot(t.x - e.pos.x, t.z - e.pos.z); y = cl((t.y + 1.1 - e.pos.y - RV.h) / Math.max(2, d), -0.6, 0.6); } f('rivets', q, Math.asin(cl(y, -0.9, 0.9))); },
    fx(e, q) { if (q.ph ? q.k > 0.7 : q.w < 0.5) return; if (Math.random() < q.dt * 16) { const p = e.model.gun.localToWorld(_w.set(0, 0, 0.49)); spark(p, p.x + RR(-0.2, 0.2), e.pos.y + 0.02, p.z + RR(-0.2, 0.2), RR(0.3, 0.45), 0.006, 2.2, 1.1, 0.35); } },
  };
  // hook: the big snap hook of his safety line whirled at his side, then flung round him in one flat sweep, from his right to his left at the height of your
  // breast: it goes over one who ducks. A wall in its way stops it
  MV.S.rigWhirl = (pos) => mk(pos, 0.9, 0.85, (k) => { for (let i = 0; i < 3; i++) k.nz({ t: k.t + 0.08 + i * 0.21, buf: 'pink', f: [['bandpass', 520 + 120 * i, 1.5, 1300 + 150 * i, 0.1]], g: 0.55 + 0.15 * i, a: 0.05, d: 0.1 }); clank(k, k.t, 1500, 0.35, 0.05); });
  MV.S.rigFling = (pos) => mk(pos, 0.6, 1, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 560, 1.1, 2700, 0.16]], g: 1, a: 0.06, d: 0.16 }); clank(k, k.t + 0.4, 820, 0.6, 0.14); clank(k, k.t + 0.5, 1040, 0.3, 0.1); });
  const hook = {
    id: 'hook', k: 'n', melee: true, lockYaw: true, w: 9,
    can: (e, t, toT, d) => (d < HK.R - 0.05 && lvl(toT, 1.5) ? HK.wind : null),
    begin(e, A, t, toT) { A.p = Hm.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); A.a = -9; Hm.fan(A, A.p, A.yaw, HK.R, HK.half, A.wind + HK.t0, WARN); MV.sound('rigWhirl', e.centerPos()); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.sound('rigFling', e.centerPos()); }
      if (A.s >= HK.t0 && A.a < HK.half) { const a = HK.ang(A.s); MV.each(tgt, (t) => { const q = U.wrapAngle(Math.atan2(t.pos.x - A.p.x, t.pos.z - A.p.z) - A.yaw); if (q <= a + 0.1 && q > A.a - 0.12 && Hm.inFan(t, A.p, A.yaw, HK.R - 0.15, HK.half, 1.7) && !Hm.under(t) && E.reaches(e, t) && MV.once(A, t)) Hm.hit(e, t, 1.15, { src: 'melee', knock: 4, shake: 0.4 }); }); A.a = a; }
      if (A.s > 0.95) MV.end(e); return MV.STAND;
    },
    pose: stance('hook'),
  };
  MV.set('ff_rigger', [rivets, hook]);

  // shower: his mask nodded shut, the torch held out at arm's length, its flame drawn long and blue; then a second of sparks over all that is before him.
  // Out of the fan, behind something, or well back: none of them reaches you
  MV.S.weldReady = (pos) => mk(pos, 1.1, 0.8, (k) => { k.nz({ t: k.t + 0.25, buf: 'pink', f: [['bandpass', 700, 1.3, 2600, 0.6]], g: 0.55, a: 0.42, d: 0.2 }); k.tn({ t: k.t + 0.3, type: 'sawtooth', lp: 1400, f0: 96, f1: 132, fd: 0.5, g: 0.16, a: 0.3, d: 0.25 }); k.nz({ t: k.t + 0.24, buf: 'brown', f: [['lowpass', 600]], g: 0.7, a: 0.004, d: 0.08 }); });
  MV.S.weldSpray = (pos) => mk(pos, 1.3, 1, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 2400, 0.8, 3200, 0.9]], g: 0.7, a: 0.03, d: SH.T }); k.tn({ t: k.t, type: 'sawtooth', lp: 2200, f0: 100, f1: 104, g: 0.3, a: 0.02, d: SH.T * 0.95 }); crackle(k, k.t, SH.T, 60, 0.6); });
  const shower = {
    id: 'shower', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < SH.R - 0.7 && lvl(toT, 1.4) ? SH.wind : null),
    begin(e, A, t, toT) { A.p = Hm.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); A.tick = SH.lead; Hm.fan(A, A.p, A.yaw, SH.R, SH.half, A.wind, WARN); MV.sound('weldReady', e.centerPos()); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.sound('weldSpray', e.centerPos()); }
      while (A.tick <= A.s && A.tick < SH.T) { A.tick += SH.every; MV.each(tgt, (t) => { if (Hm.inFan(t, A.p, A.yaw, SH.R - 0.15, SH.half, 1.6) && E.reaches(e, t)) Hm.hit(e, t, 0.35, { src: 'aoe', shake: 0.12 }); }); }
      if (A.s > SH.T + 0.55) MV.end(e); return MV.STAND;
    },
    pose: stance('shower'),
    fx(e, q) {
      if (!q.ph) { if (q.w > 0.45 && Math.random() < q.dt * 20) { const p = tipOf(e); spark(p, p.x + RR(-0.3, 0.3), e.pos.y + 0.02, p.z + RR(-0.3, 0.3), RR(0.3, 0.45), 0.007, 2.2, 1.5, 0.7); } return; }
      if (q.k > SH.T) return; const b = e.model.hr, p = tipOf(e).clone(), s = e.model.scale || 1, cx = e.pos.x, cz = e.pos.z, y0 = e.pos.y; b.wl = (b.wl || 0) - q.dt; if (b.wl <= 0 || !b.W) { b.wl = 0.2; b.W = FX().wallsAt(V(cx, y0, cz), 1.1, SH.R, Math.atan2(cos(e.yaw), sin(e.yaw)), SH.half + 0.2); }
      const far = (a) => { const W = b.W; return Math.min(SH.R, W && W.at ? W.at(Math.atan2(cos(a), sin(a))) : SH.R); };
      for (let n = q.dt * 460; n > Math.random(); n--) { const a = e.yaw + RR(-1, 1) * SH.half * 0.96, L = far(a) - 0.1, d = Math.max(0.75 * s, L * Math.sqrt(RR(0.12, 1))), t = 0.12 + 0.07 * d * RR(0.8, 1.2), h = Math.random(); spark(p, cx + sin(a) * d, y0 + 0.03 + (h < 0.45 ? RR(0.1, 1.3) * (1 - 0.4 * d / SH.R) : 0), cz + cos(a) * d, t, RR(0.014, 0.034), 4.2, h < 0.3 ? 3.4 : 1.9, h < 0.3 ? 2.4 : 0.4, RR(0.045, 0.085)); }
      // where they strike the floor they spring up again
      for (let n = q.dt * 110; n > Math.random(); n--) { const a = e.yaw + RR(-1, 1) * SH.half * 0.92, L = far(a) - 0.15, d = Math.max(0.8 * s, L * Math.sqrt(Math.random())); _v.set(cx + sin(a) * d, y0 + 0.03, cz + cos(a) * d); const r = Math.min(0.5, L - d + 0.05); spark(_v, _v.x + sin(a) * r * RR(0, 1) + RR(-0.2, 0.2), y0 + 0.02, _v.z + cos(a) * r * RR(0, 1) + RR(-0.2, 0.2), RR(0.18, 0.36), 0.013, 3.4, 1.3, 0.25); if (Math.random() < 0.3) FX().add.spawn(_v.x, _v.y + 0.04, _v.z, 0, 0.3, 0, RR(0.1, 0.22), RR(0.1, 0.22), 0.04, 2.6, 1.1, 0.25, 0.8, 0, 0); }
      FX().add.spawn(p.x, p.y, p.z, 0, 0, 0, 0.05, RR(0.25, 0.5), 0.12, 1.5, 1.8, 2.4, 0.9, 0, 0); if (Math.random() < q.dt * 14) FX().norm.spawn(p.x, p.y + 0.05, p.z, sin(e.yaw) * 1.5, 0.9, cos(e.yaw) * 1.5, 0.9, 0.1, 0.6, 0.5, 0.5, 0.52, 0.22, -0.3, 1.6);
      if ((b.fl = (b.fl || 0) - q.dt) <= 0) { b.fl = 0.07; FX().flash(p, 0xbfd8ff, RR(2.2, 4), 0.09, 8); }
    },
  };
  // cut: down on one knee, the torch swung back; drawn along the floor to the front, and the cut runs on by itself, straight to where you stood: a knee-high
  // spout of sparks (to be jumped), and behind it the floor left molten a while
  const SEG = 30; let cutM = null; const CUTS = [];
  const cutMat = () => cutM || (cutM = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  const cutSet = () => { const g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 4 * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage)); for (let j = 0; j < SEG; j++) for (let i = 0; i < 3; i++) { const a = j * 4 + i; idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); } g.setIndex(idx); const mesh = new THREE.Mesh(g, cutMat()); mesh.frustumCulled = false; return { g: mesh, on: false, n: 0 }; };
  const takeCut = () => { let o = CUTS.find((x) => !x.on); if (!o) { if (CUTS.length < 10) CUTS.push((o = cutSet())); else o = CUTS.reduce((a, x) => (x.n < a.n ? x : a)); } if (o.g.parent !== G.scene) G.scene.add(o.g); o.on = true; o.n = (takeCut.n = (takeCut.n || 0) + 1); o.g.visible = true; return o; };
  MV.WARM.push(() => { const g = new THREE.Group(); g.add(cutSet().g); return g; });
  const cl0 = E.clear; E.clear = function () { const r = cl0.apply(this, arguments); for (const o of CUTS) { o.on = false; o.g.visible = false; } return r; };
  MV.V.weldCut = (p, f, L) => {
    const o = takeCut(), n = o.n, A = o.g.geometry.attributes, sx = f.z, sz = -f.x, Y = []; let t = 0, seen = 0, sm1 = 0;
    for (let j = 0; j <= SEG; j++) { const u = j / SEG, d = L * u, x = p.x + f.x * d, z = p.z + f.z * d, fl = Hm.floor(x, p.y + 0.3, z), y = fl == null ? p.y : fl; Y.push(y); const w = 0.022 + 0.012 * Math.random(), W = 0.1 + 0.05 * Math.random(), q = 0.03 * sin(d * 5 + p.x) + RR(-0.008, 0.008), e1 = u > 0.94 || u < 0.03 ? 0.25 : 1; [-W, -w, w, W].forEach((s, i) => A.position.setXYZ(j * 4 + i, x + sx * (q + s * e1), y + 0.022, z + sz * (q + s * e1))); }
    A.position.needsUpdate = true;
    MV.goOn(L / CUT.v + CUT.stay + 0.6, (dt) => {
      if (o.n !== n || !o.on) return; t += dt; const front = Math.min(L, t * CUT.v), C = A.color.array;
      for (let j = 0; j <= SEG; j++) { const d = L * j / SEG, age = t - d / CUT.v, h = age < 0 ? 0 : Math.max(0, 1 - age / (CUT.stay + 0.3)), fk = 0.9 + 0.1 * sin(t * 13 + j * 1.9), c = h * h * fk, k = j * 12; C[k] = C[k + 9] = 0; C[k + 1] = C[k + 2] = C[k + 10] = C[k + 11] = 0; C[k + 3] = C[k + 6] = 2.6 * Math.sqrt(h) * fk * (age < 0 ? 0 : 1); C[k + 4] = C[k + 7] = 1.5 * c; C[k + 5] = C[k + 8] = 0.9 * c * c; }
      A.color.needsUpdate = true;
      const at = (d, v) => v.set(p.x + f.x * d, Y[Math.min(SEG, Math.round(d / L * SEG))] + 0.03, p.z + f.z * d);
      if (front < L || t < L / CUT.v + 0.05) {
        for (let d = seen; d <= front; d += 0.8) { at(d, _v); FX().decal(V(_v.x, _v.y - 0.01, _v.z), UP, 'scorch', 0.75, true); seen = d + 0.8; }
        for (let m = dt * 420; m > Math.random(); m--) { at(Math.max(0, front - Math.random() * 0.5), _v); spark(_v, _v.x + f.x * RR(-0.1, 0.9) + sx * RR(-0.45, 0.45), _v.y, _v.z + f.z * RR(-0.1, 0.9) + sz * RR(-0.45, 0.45), RR(0.18, 0.5), RR(0.012, 0.026), 4, RR(1.6, 3), RR(0.4, 1.8), 0.06); }
        at(front, _v); FX().add.spawn(_v.x, _v.y + 0.08, _v.z, 0, 0, 0, 0.06, 0.55, 0.2, 1.8, 1.9, 2.2, 0.9, 0, 0); if ((sm1 -= dt) <= 0) { sm1 = 0.06; FX().flash(V(_v.x, _v.y + 0.3, _v.z), 0xcfe0ff, 4, 0.1, 7); }
      } else if (t < CUT.stay) for (let m = dt * 9 * L / 9; m > Math.random(); m--) { at(Math.random() * L, _v); spark(_v, _v.x + RR(-0.12, 0.12), _v.y, _v.z + RR(-0.12, 0.12), RR(0.14, 0.26), 0.005, 2.2, 0.9, 0.25); }
      if (t > L / CUT.v + CUT.stay + 0.4) { o.on = false; o.g.visible = false; }
    });
  };
  MV.S.weldCut = (pos) => mk(pos, 1.2, 1, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 1500, 0.9, 4200, 0.5]], g: 1, a: 0.02, d: 0.6 }); k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 500]], g: 0.8, a: 0.004, d: 0.3 }); crackle(k, k.t, 0.9, 50, 0.7); for (let i = 0; i < 4; i++) clank(k, k.t + i * 0.07, k.vr(900, 0.4), 0.2, 0.05); });
  const cut = {
    id: 'cut', k: 'n', lockYaw: true, away: (A) => !!A.gone,
    can(e, t, toT, d) { if (d < 3.3 || d > CUT.L - 0.5 || !lvl(toT, 1)) return null; return Hm.run(Hm.onFloor(e.pos), dirTo(toT), d) > d - 0.75 ? CUT.wind : null; },
    begin(e, A, t, toT) { A.p = Hm.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); A.a = A.p.clone().addScaledVector(A.f, 0.6); A.L = Math.max(1, Hm.run(A.p, A.f, CUT.L) - 0.6 + 0.2); Hm.lane(A, A.a, A.a.clone().addScaledVector(A.f, A.L), CUT.hw * 2, A.wind + 0.1, WARN); MV.sound('weldReady', e.centerPos()); },
    update(e, A, dt, tgt) {
      if (!A.gone || e.attackState === A) e.yaw = A.yaw; if (!A.on || A.s < 0.1) return MV.STAND;
      // (as far as the way is open now: a wall come up in it stops it there; a step no higher than the knee does not)
      if (!A.gone) { A.gone = true; A.t1 = A.s; A.s1 = 0; A.z = 0.55; const o = A.p.clone().setY(A.p.y + 1); A.L = Math.max(0.4, Math.min(A.L, Hm.reach(o, A.f, A.L + 0.6, 0.001) - 0.65)); MV.show('weldCut', A.a, A.f, A.L); MV.sound('weldCut', A.a); }
      if (!A.over) {
        const s0 = A.s1, s1 = (A.s1 = Math.min(A.L, CUT.v * (A.s - A.t1)));
        MV.each(tgt, (t) => { const u = along(t.pos, A.a, A.f), y = t.pos.y - A.p.y; if (u > s0 - 0.45 && u < s1 + 0.35 && off(t.pos, A.a, A.f) < CUT.hw + 0.2 && y > -1 && y < 1.2 && !Hm.over(t, Hm.onFloor(t.pos).y) && E.openAt(A.a.clone().addScaledVector(A.f, Math.max(0, Math.min(s1, u))), t) && MV.once(A, t)) Hm.hit(e, t, 1.1, { src: 'aoe', up: 2.5, shake: 0.4 }); });
        while (A.z <= s1 && A.z < A.L + 0.1) { const c = A.a.clone().addScaledVector(A.f, A.z); A.z += CUT.gap; const h = Hm.floor(c.x, A.p.y + 0.3, c.z); if (h != null) { c.y = h; G.combat.zone(c, CUT.hw, CUT.stay, 'fire', e.dmg * 0.3, { enemy: true, elem: 'fire', attacker: e, flat: true }); } }
        if (s1 >= A.L - 0.01) A.over = true;
      }
      if (A.s > 1.15) MV.end(e); return MV.STAND;
    },
    pose: stance('cut'),
    fx(e, q) { if (q.ph ? q.k > 0.3 : q.w < 0.4) return; if (Math.random() < q.dt * (q.ph ? 200 : 26)) { const p = tipOf(e); for (let i = 0; i < (q.ph ? 3 : 1); i++) spark(p, p.x + RR(-0.4, 0.4), e.pos.y + 0.02, p.z + RR(-0.4, 0.4), RR(0.16, 0.4), 0.008, 2.6, 1.7, 0.8); } },
  };
  MV.set('ff_welder', [shower, cut]);
  MV.CLOSE.ff_welder = [() => 2.6, 30];
  // (what killed you, by its name: blame.js; read after this)
  const names = () => { if (G.Blame && G.Blame.FOE) { const F = G.Blame.FOE; F.ff_rigger = { rivets: 'リベット銃', hook: '命綱のフック', ...F.ff_rigger }; F.ff_welder = { shower: '火花', cut: '溶断', ...F.ff_welder }; } if (G.FoeSkill && G.FoeSkill.TABLE) Object.assign(G.FoeSkill.TABLE, { ff_rigger: ['spear', 'spikes'], ff_welder: ['fireball', 'firestorm'] }); };
  if (document.readyState === 'loading' && document.addEventListener) document.addEventListener('DOMContentLoaded', names); else names();
})();
