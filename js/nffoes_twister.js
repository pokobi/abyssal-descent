'use strict';
// The two foes of 竜巻の中, all of them here: what they are, their bodies, their blows, how they sound.
//   風乗り       one who lives on the wind: a padded coat, a harness of car belts, goggles and a wound scarf, and from either wrist down to the
//               ankle a wing sewn of curtains, tablecloths and tarpaulin. The spear is a pipe with a cut-up road sign for a head. It glides in
//               low with the spear before it and comes down on one knee behind you, where it stays a good while getting its breath; it throws
//               its spear; and whoever is near under it is thrown back by a beat of both wings
//   瓦礫の人形    what the storm has made of a house: a window for a breast, a drawer for its hips, roof tiles on its shoulder, a post for one
//               arm, a drainpipe for the other, a table leg and a pier of bricks to walk on, bound with its own electric wire, and a street
//               lamp for a head. It throws three tiles in a fan, brings the post down, and lets all of itself fly round on the wind
// What they do in their flight, their walk and their waiting is worked out by each screen from how the foe moves there, so a guest's copy
// does as the host's does. (Read after fieldvars.js and foemoves_*.js: the variants are made here, by the same sum.)
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, HB = X.HB, FF = G.FieldFoes, MV = G.FoeMoves;
  if (!HB || !FF || !MV) return;
  const { gk, sculpt, paint, xf, cmerge, flipX, sheet, put, joint, coat, mkMat, clock, fbm, vn, skeleton, trunkFn, pelvisFn, thighFn, shinFn, footFn, upperArmFn, forearmFn, handFn, headFn, HAND, reach, step, gait } = HB;
  const H = MV.H, SS = () => G.GFX.S, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, R = U.rand, UP = V(0, 1, 0), WARN = 0xff6040;
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1), sm = (k) => k * k * (3 - 2 * k), lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const hsh = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const damp = (v, to, k, dt) => (dt ? U.damp(v, to, k, dt) : to);

  // ---------------------------------------------------------------- what they are
  const base = { variant: 'field', vicon: '', flyer: false, hover: false, big: false, elem: null, el: null, elRes: null, shield: 0, revive: false, dodge: false, aura: false, undead: false, frontArmor: 0, split: false, web: false, cloak: false, blink: false, color: null, eye: null, orn: null, special: false, fieldFoe: true, fields: ['twister'] };
  const mine = [], add = (o) => { const d = Object.assign({}, base, o); d.minArea = d.unlockK * 5 + 1; d.desc += '\n【竜巻の中限定】'; G.ENEMIES.push(d); mine.push(d); return d; };
  add({ id: 'ff_windrider', plan: 'villager', look: 'windrider', nw: 'rider', name: '風乗り', icon: '🪂', hp: 90, dmg: 14, speed: 7.8, size: 1, attack: 'glide', range: 19, cd: 3.0, ai: 'flyer', flyer: true, h: 1.8, sound: 'windrider', pitch: 1, unlockK: 0, rarity: 'common', eye: '#ffb040',
    desc: '布の翼で竜巻を渡る槍使い。低く滑空して槍で突き抜け、降り立った後はしばらく膝をついて動けない。離れた相手には槍を投げ、真下の相手は翼で吹き飛ばす。' });
  add({ id: 'ff_scrapdoll', plan: 'villager', look: 'scrapdoll', nw: 'doll', name: '瓦礫の人形', icon: '🏚️', hp: 185, dmg: 17, speed: 3.9, size: 1, attack: 'tiles', range: 3.4, cd: 3.0, ai: 'melee', h: 2.15, sound: 'scrapdoll', pitch: 1, unlockK: 1, rarity: 'uncommon', eye: '#ffc060',
    desc: '壊れた家の部品が電線で繋がった人形。瓦を3枚まとめて投げ、近い相手には柱の腕を振り下ろす。体をばらして周りを薙ぎ払うこともある。' });
  const FV = G.FOE_VARY, VR = G.FieldVars;
  if (FV && VR) {
    VR.BODY.ff_scrapdoll = ['shell'];   // (nothing in it to get up again as bones)
    const tier = (r) => (G.RARITY && G.RARITY[r] ? G.RARITY[r].tier : 0);
    for (const d of mine) for (const v of G.ENEMY_VARIANTS) {
      if (v.key === 'normal') continue; if (!VR.fits(d, v.key)) { VR.left.push([d.id, v.key]); continue; }
      const s = FV.vary(d, v), unlockK = FV.unlockK[v.key], [text, home] = d.desc.split('\n');
      G.ENEMIES.push(Object.assign({}, d, s, { id: d.id + '_' + v.key, base: d.id, variant: v.key, unlockK, minArea: unlockK * 5 + 1, rarity: tier(d.rarity) > tier(s.rarity) ? d.rarity : s.rarity, desc: text + FV.varyDesc(v) + FV.elDesc(v.el) + (home ? '\n' + home : '') }));
    }
  }
  G.ENEMY_BY_ID = Object.fromEntries(G.ENEMIES.map((e) => [e.id, e]));

  // ---------------------------------------------------------------- what each frame a foe of these tells its own body
  const feeder = (stride) => ({ on: false, v: 0, m: 0, ph: 0, seed: Math.random() * 97, rise: 1, rT: 0, px: 0, py: 0, pz: 0, yaw: 0, s: 1, vx: 0, vz: 0, vy: 0, lf: 0, ls: 0, tw: 0, gap: 0, stride });
  const feed = (e, b, dt) => {
    const p = e.pos, s = e.model.scale || 1;
    if (b.on && dt > 1e-5) {
      const d = Math.min(Math.hypot(p.x - b.px, p.z - b.pz), 24 * dt), v = d / dt, top = e.speed > 0 ? e.speed : e.def.speed, f = d > 1e-4 ? cl(((p.x - b.px) * sin(e.yaw) + (p.z - b.pz) * cos(e.yaw)) / d, -1, 1) : 1;
      b.v = U.damp(b.v, v, 10, dt); b.m = U.damp(b.m, c01(b.v / (top * 0.42)), 12, dt); b.fw = U.damp(b.fw === undefined ? 1 : b.fw, f, 9, dt); b.ph += d / s * TAU / b.stride;
      b.vx = U.damp(b.vx, cl((p.x - b.px) / dt, -24, 24), 7, dt); b.vz = U.damp(b.vz, cl((p.z - b.pz) / dt, -24, 24), 7, dt); b.vy = U.damp(b.vy, cl((p.y - b.py) / dt, -24, 24), 7, dt);
      b.tw = U.damp(b.tw, cl(U.wrapAngle(e.yaw - b.yaw) / dt, -6, 6), 7, dt); const sy = sin(e.yaw), cy = cos(e.yaw); b.lf = b.vx * sy + b.vz * cy; b.ls = b.vx * cy - b.vz * sy;
    }
    b.px = p.x; b.py = p.y; b.pz = p.z; b.yaw = e.yaw; b.s = s; b.on = true;
    if (e.state === 'spawn') { b.rT += dt; b.rise = c01(b.rT / 0.9); } else b.rise = 1;
    const S = e.st, ice = S && S.frozen > 0; b.sk = U.damp(b.sk || 0, S && S.stun > 0 && !ice ? 1 : 0, 6, dt); b.fk = U.damp(b.fk || 0, S && S.fear > 0 && !ice ? 1 : 0, 6, dt);
  };
  const winding = (b, a, dt) => (b.wd = Math.max(a.wind || 0, (b.wd || 0) - dt * 6));   // (a skill's wind-up, foeskill.js)
  // ---------------------------------------------------------------- shapes (cord, tubeOf, tubeOn: as nffoes_mall.js has them)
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
  // the pose of a blow is the body's own, reached for afresh; handed over as what it adds to the pose it had, so that one broken off lets go little by little
  const layOver = (list, q, fn) => {
    const S0 = list.map((o) => [o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z]); fn(); const wr = (v) => v - TAU * Math.round(v / TAU);
    for (let i = 0; i < list.length; i++) {
      const o = list[i], s = S0[i], p = [o.position.x, o.position.y, o.position.z], r = [o.rotation.x, o.rotation.y, o.rotation.z]; o.position.set(s[0], s[1], s[2]); o.rotation.set(s[3], s[4], s[5]);
      for (let k = 0; k < 3; k++) { const ax = 'xyz'[k]; if (p[k] !== s[k]) q.add(o.position, ax, p[k] - s[k]); if (r[k] !== s[k + 3]) q.add(o.rotation, ax, wr(r[k] - s[k + 3])); }
    }
  };
  const hold = (list) => list.map((o) => [o.position.clone(), o.quaternion.clone()]), back = (list, S0) => { for (let i = 0; i < list.length; i++) { list[i].position.copy(S0[i][0]); list[i].quaternion.copy(S0[i][1]); } };

  // ---------------------------------------------------------------- 風乗り
  X.PLANCOL.windrider = { skin: '#8a6a4c', sec: '#2a211a', rough: 0.85, blood: 0x5a1612, tex: 'skin' };
  const PW = { hipY: 0.93, hipX: 0.088, L1: 0.44, L2: 0.42, ank: 0.075, spY: 0.1, T: 0.48, shX: 0.178, A1: 0.31, A2: 0.275, g: 0.94, gn: 0.9, hs: 1.05, hd: 1.0, gripY: 0.09, nz: 0.012 };
  const COATC = [0.5, 0.37, 0.19], TROUS = [0.25, 0.27, 0.27], BELTC = [0.55, 0.1, 0.07], SCARF = [0.78, 0.3, 0.1], HIDE = [0.24, 0.14, 0.08], BRASSC = [0.66, 0.5, 0.22], IRONC = [0.42, 0.41, 0.4], DIRT = [0.17, 0.135, 0.1];
  const used = (c, seed, wet) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 9 + seed, y * 7, z * 9), f = fbm(x * 64, y * 64 + seed, z * 64), d = c01((n - 0.5) * 2.4 + (wet ? wet(x, y, z) : 0)) * 0.55, k = 0.8 + 0.42 * f, s = c01(ny) * 0.16; for (let i = 0; i < 3; i++) o[i] = lerp(lerp(c[i] * k, 0.5, s * 0.5), DIRT[i], d); };
  const ironC = (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 34, y * 34, z * 34), r = c01((n - 0.52) * 5), k = 0.75 + 0.5 * n; o[0] = lerp(IRONC[0] * k, 0.34, r * 0.8); o[1] = lerp(IRONC[1] * k, 0.18, r * 0.8); o[2] = lerp(IRONC[2] * k, 0.09, r * 0.8); };
  const riderGeo = () => gk('nw_rider', () => {
    const P = PW, S = SS(), Gm = {}, T = P.T, trunk = trunkFn(P), pel = pelvisFn(P), ck = used(COATC, 3);
    // the coat: quilted in lozenges, belted, a high collar; its skirt short, cut for a man who lies on the wind
    const coatF = (x, y, z) => { const q = S.ell(x, y, z, 0, 0.22, 0, 0.3, 0.42, 0.2); if (q > 0.035) return q; const a = Math.atan2(x, z); let d = S.smin(trunk(x, y, z) - 0.022, S.cone(x, y, z, 0, 0.06, 0.002, 0, -0.1, 0, 0.128, 0.15), 0.05); d = S.smin(d, S.cap(Math.abs(x), y, z, 0.07, T * 0.95, -0.014, P.shX + 0.006, T - 0.03, -0.012, 0.062), 0.03); const u = a * 3.2, v = y * 15, l = Math.min(Math.abs(sin(u + v)), Math.abs(sin(u - v))); return d - 0.005 * Math.min(1, l * 1.8); };
    Gm.coat = sculpt((x, y, z) => { let d = coatF(x, y, z); d = S.smin(d, S.cone(x, y, z, 0, T * 0.9, -0.014, 0, T + 0.055, -0.002, 0.09, 0.076), 0.014); return S.smax(d, -0.035 - y, 0.006); }, [-0.29, -0.045, -0.21], [0.29, T + 0.1, 0.22], 0.0138, (x, y, z, nx, ny, nz, o) => { ck(x, y, z, nx, ny, nz, o); const a = Math.atan2(x, z), u = a * 3.2, v = y * 15, l = Math.min(Math.abs(sin(u + v)), Math.abs(sin(u - v))), k = 0.62 + 0.38 * c01(l * 3.5); for (let i = 0; i < 3; i++) o[i] *= k; }, 8);
    Gm.tail = paint(sheet((u, v, o) => { const g = 0.06 + 0.2 * v, a = lerp(g, TAU - g, u), r = lerp(0.143, 0.205, v) + 0.009 * sin(a * 8) * v + 0.004 * sin(a * 3 + v * 4); o[0] = sin(a) * r; o[1] = 0.085 - 0.24 * v + 0.012 * sin(a * 5) * v; o[2] = cos(a) * r * 0.9 - 0.004; }, 40, 6, 0.006), used(COATC, 7, (x, y) => 0.5 * c01((-0.06 - y) * 9)), 9);
    Gm.seat = sculpt((x, y, z) => pel(x, y, z) - 0.018, [-0.24, -0.2, -0.2], [0.24, 0.13, 0.2], 0.02, used(TROUS, 9), 12);
    // the harness: a car's belts crossed on breast and back, one round the waist, a buckle where they meet
    const fz = (fn, x, y, sg) => { let z = 0.3; for (let i = 0; i < 70 && z > 0; i++) { const d = fn(x, y, z * sg); if (d < 0.0005) break; z -= Math.max(0.0008, d * 0.75); } return z * sg; };
    const loop = (c, ax, ay, w, th, n) => sheet((u, v, o) => { const f = u * TAU, q = (v - 0.5) * 2 * w, l = Math.hypot(ax, ay), X0 = ax / l, Y0 = ay / l, dx = X0 * cos(f), dy = Y0 * cos(f), dz = sin(f), ox = c[0] - Y0 * q, oy = c[1] + X0 * q; let r = 0.42; for (let i = 0; i < 60 && r > 0.03; i++) { const d = coatF(ox + dx * r, oy + dy * r, dz * r); if (d < 0.001) break; r -= Math.max(0.0008, Math.min(0.05, d * 0.7)); } r += th; o[0] = ox + dx * r; o[1] = oy + dy * r; o[2] = dz * r; }, n, 2, th, true);
    const beltC = used(BELTC, 13); Gm.strap = paint(cmerge([loop([0, 0.27, 0], 0.58, 0.81, 0.021, 0.006, 56), loop([0, 0.27, 0], -0.58, 0.81, 0.021, 0.0075, 56), loop([0, 0.035, 0], 1, 0, 0.022, 0.0085, 44)]), beltC, 12);
    const fzS = (x, y, s) => fz(coatF, x, y, s) + 0.008 * s, zc = fzS(0, 0.27, 1), zb = fzS(0, 0.27, -1), zw = fzS(0.05, 0.035, 1);
    Gm.brass = cmerge([paint(cmerge([rod(0.032, 0.034, 0.012, 20, [0, 0.27, zc + 0.006], [PI / 2, 0, 0]), rod(0.012, 0.012, 0.02, 12, [0, 0.27, zc + 0.008], [PI / 2, 0, 0]), rod(0.03, 0.03, 0.01, 16, [0, 0.27, zb - 0.004], [PI / 2, 0, 0]), ...[[0.05, 0.035, 0], [-0.07, 0.035, 0]].flatMap(([x, y]) => [bx(0.05, 0.006, 0.008, x, y + 0.024, zw + 0.004), bx(0.05, 0.006, 0.008, x, y - 0.024, zw + 0.004), bx(0.006, 0.054, 0.008, x - 0.024, y, zw + 0.004), bx(0.006, 0.054, 0.008, x + 0.024, y, zw + 0.004)])]), flat(BRASSC, 0.35)),
      // (a climber's snap-hook at the hip, a coil of rope behind it)
      paint(xf(new THREE.TorusGeometry(0.03, 0.0052, 7, 20), [0.165, -0.015, 0.075], [0, 0.7, 0], [0.7, 1.25, 1]), flat([0.6, 0.6, 0.58], 0.3))]);
    Gm.rope = paint(cmerge([0, 1, 2, 3].map((i) => xf(new THREE.TorusGeometry(0.075 - 0.006 * (i % 2), 0.0085, 6, 26), [-0.185 - 0.01 * (i % 2), -0.03 - 0.004 * i, -0.02 + 0.014 * (i - 1.5)], [0.1 * (i - 1.5), PI / 2 + 0.12 * (i - 1.5), 0], [1, 1.35, 1]))), (x, y, z, nx, ny, nz, o) => { const k = 0.7 + 0.4 * sin(Math.atan2(y, z) * 60); o[0] = 0.62 * k; o[1] = 0.53 * k; o[2] = 0.36 * k; }, 12);
    // the spare spears' heads and butts in a tube on his back
    Gm.quiver = cmerge([paint(xf(new THREE.CylinderGeometry(0.045, 0.04, 0.44, 14), [0.03, 0.2, -0.2], [0.06, 0, -0.42]), used(HIDE, 17)), paint(cmerge([0.34, 0.1].map((y) => xf(new THREE.TorusGeometry(0.045, 0.006, 6, 16), [0.03 + (y - 0.2) * 0.44, y, -0.2 + (y - 0.2) * 0.06], [PI / 2 + 0.06, -0.42, 0]))), flat(BRASSC, 0.3)),
      ...[[0, 0], [0.022, 0.012], [-0.016, 0.016]].map(([a, c], i) => xf(cmerge([paint(rod(0.0095, 0.0095, 0.5, 8, [a, 0.3, c]), ironC), xf(signHead(0.62, i), [a, 0.53, c])]), [0.03, 0.2, -0.2], [0.06, i * 0.5, -0.42]))]);
    // sleeves, gloves with long cuffs, trousers bound with strips from the knee down, boots
    const ua = upperArmFn(P), fa = forearmFn(P), CU = -P.A2 + 0.03;
    const armF = (x, y, z) => { const a = Math.atan2(x, z), v = y + P.A1; let u = S.smin(ua(x, y, z) - 0.015, S.cone(x, y, z, 0, -0.02, 0, 0, -P.A1 - 0.01, 0, 0.071, 0.056), 0.03); let d = S.smin(fa(x, v, z) - 0.013, S.cone(x, v, z, 0, -0.01, 0, 0, CU, 0, 0.053, 0.044), 0.02); d = S.smin(u, d, 0.02); return d - 0.006 * Math.abs(sin(y * 42)) * c01((y + P.A1 + 0.06) * 12) - 0.003 * sin(v * 90 + a) * c01(-v * 9); };
    Gm.slv = tubeOf(armF, [0.105, 0, -0.03, -0.06, -0.09, -0.12, -0.15, -0.18, -0.21, -0.235, -0.255, ...[...Array(10)].map((_, k) => -0.27 - k * 0.0142), -0.42, -0.45, -0.48, -0.51, -P.A1 + CU], 20, { yj: -P.A1, band: 0.062, cap: 3, inner: 0.008, uv: 7, col: (x, y, z, nx, ny, nz, o) => { ck(x, y, z, nx, ny, nz, o); if (y > -0.3) { const k = 0.66 + 0.34 * c01(Math.abs(sin(y * 42)) * 3); for (let i = 0; i < 3; i++) o[i] *= k; } } });
    const gl = used(HIDE, 21, (x, y) => 0.1), gf = handFn(P, HAND.grip, [0.8, 0.7]), go = handFn(P, [[0.2, 0.3, 0.2], [0.25, 0.3, 0.2], [0.3, 0.35, 0.25], [0.35, 0.4, 0.3]], [0.4, 0.3]), cuff = (x, y, z, d) => S.smin(d - 0.002, S.smax(S.cone(x, y, z, 0, 0.1, 0, 0, -0.02, 0, 0.058, 0.034), y - 0.085, 0.003), 0.012);
    Gm.handR = sculpt((x, y, z) => cuff(x, y, z, gf(x, y, z)), [-0.07, -0.22, -0.08], [0.1, 0.1, 0.09], 0.0088, gl, 14); Gm.handL = flipX(sculpt((x, y, z) => cuff(x, y, z, go(x, y, z)), [-0.07, -0.24, -0.08], [0.11, 0.1, 0.09], 0.0088, gl, 14));
    const th = thighFn(P), sh = shinFn(P), HEM = -P.L2 + 0.03, tr = used(TROUS, 23), wr = used([0.5, 0.44, 0.33], 25, (x, y) => 0.5 * c01((-P.L1 - 0.24 - y) * 5));
    const legF = (x, y, z) => { const v = y + P.L1, a = Math.atan2(x, z), kn = Math.exp(-Math.pow(v / 0.085, 2)); const u = S.smin(th(x, y, z) - 0.018, S.cone(x, y, z, 0, -0.1, 0, 0, -P.L1, 0.004, 0.086, 0.068), 0.03) - 0.004 * sin(y * 40 + x * 26 + z * 10) * c01((-y - 0.2) * 5) * (1 - kn); let d = S.smin(S.cone(x, v, z, 0, 0, 0.004, 0, HEM, -0.002, 0.06, 0.046), sh(x, v, z) - 0.013, 0.02) - (v < -0.07 ? 0.0055 * (1 - Math.pow(Math.abs(((-v * 21 + a * 0.16 * 1) % 1 + 1) % 1 * 2 - 1), 4)) : 0); d = S.smin(u, d, 0.025); return d; };
    Gm.leg = tubeOf(legF, [0.1, 0, -0.05, -0.1, -0.15, -0.2, -0.25, -0.3, -0.335, ...[...Array(10)].map((_, k) => -0.36 - k * 0.0156), ...[...Array(20)].map((_, k) => lerp(-0.52, HEM - P.L1, k / 19))], 20, { yj: -P.L1, band: 0.07, cap: 3, inner: 0.008, uv: 12, col: (x, y, z, nx, ny, nz, o) => { const v = y + P.L1; if (v < -0.07) { wr(x, y, z, nx, ny, nz, o); const a = Math.atan2(x, z), q = Math.abs(((-v * 21 + a * 0.16) % 1 + 1) % 1 * 2 - 1), k = 1 - 0.5 * Math.pow(q, 5); for (let i = 0; i < 3; i++) o[i] *= k; } else tr(x, y, z, nx, ny, nz, o); } });
    Gm.boot = sculpt((x, y, z) => { const a = -P.ank; let d = footFn(P, false)(x, y, z) - 0.012; d = S.smin(d, S.box(x, y, z, 0, a + 0.006, 0.045, 0.052, 0.016, 0.138, 0.012), 0.012); d = S.smin(d, S.cap(x, y, z, 0, 0, 0, 0, 0.075, -0.002, 0.05), 0.02); return S.smax(d, -(y - a + 0.012), 0.004); }, [-0.08, -P.ank - 0.025, -0.11], [0.08, 0.13, 0.22], 0.0125, (x, y, z, nx, ny, nz, o) => { used(HIDE, 29, (a, b) => 0.5 * c01((-0.02 - b) * 12))(x, y, z, nx, ny, nz, o); if (y < -P.ank + 0.014) for (let i = 0; i < 3; i++) o[i] *= 0.5; }, 9);
    // the head: a leather cap with ear flaps, the scarf wound over mouth and nose, goggles between them
    const skull = headFn(P, { gaunt: 0.2 });
    Gm.face = sculpt((x, y, z) => S.smax(skull(x, y, z), 0.13 - y, 0.01), [-0.09, 0.11, -0.05], [0.09, 0.22, 0.14], 0.0095, (x, y, z, nx, ny, nz, o) => { const k = 0.8 + 0.4 * fbm(x * 40, y * 40, z * 40); o[0] = 0.5 * k; o[1] = 0.34 * k; o[2] = 0.23 * k; }, 9);
    Gm.cap = sculpt((x, y, z) => { const ax = Math.abs(x); let d = S.ell(x, y, z, 0, 0.205, -0.016, 0.09, 0.103, 0.111); d = S.smin(d, S.box(ax, y, z, 0.072, 0.13, -0.012, 0.012, 0.055, 0.036, 0.012), 0.022); d = S.smax(d, -S.box(x, y, z, 0, 0.12, 0.1, 0.064, 0.096, 0.09, 0.02), 0.01); d = S.smin(d, S.smax(S.smax(S.ell(x, y, z, 0, 0.205, -0.016, 0.096, 0.109, 0.117), ax - 0.008, 0.003), 0.2 - y, 0.003), 0.004); return S.smax(d, 0.07 - y, 0.006); }, [-0.12, 0.05, -0.15], [0.12, 0.34, 0.13], 0.0102, used(HIDE, 31), 9);
    Gm.wrap = sculpt((x, y, z) => { const q = S.ell(x, y, z, 0, 0.07, 0.01, 0.16, 0.13, 0.17); if (q > 0.03) return q; const a = Math.atan2(x, z), r = Math.hypot(x, (z - 0.004) * 0.94); let d = 1e9; for (const [y0, R0, t, w, ph] of [[0.0, 0.098, 0.05, 0.034, 0.4], [0.045, 0.092, -0.07, 0.034, 1.7], [0.088, 0.085, 0.06, 0.032, 3]]) d = S.smin(d, Math.hypot((r - R0 - 0.014 * c01(cos(a)) - 0.006 * sin(a * 2 + ph)) / 0.62, y - y0 - t * sin(a + ph)) * 0.66 - w * 0.62 - 0.0028 * sin(a * 7 + y * 120 + ph * 5), 0.012); d = S.smin(d, S.ell(x, y, z, 0, 0.118, 0.062, 0.05, 0.036, 0.05), 0.02); return d; }, [-0.16, -0.06, -0.15], [0.16, 0.175, 0.18], 0.0112, used(SCARF, 33), 11);
    Gm.gog = cmerge([paint(cmerge([-1, 1].flatMap((s) => [xf(new THREE.CylinderGeometry(0.031, 0.027, 0.03, 20, 1, true), [s * 0.036, 0.178, 0.1], [PI / 2, 0, -s * 0.16]), xf(new THREE.TorusGeometry(0.0305, 0.0045, 7, 22), [s * 0.038, 0.178, 0.1155], [0, s * 0.16, 0])]).concat([bx(0.018, 0.009, 0.012, 0, 0.181, 0.106)])), flat(BRASSC, 0.35)), paint(xf(new THREE.TorusGeometry(0.096, 0.0105, 5, 34), [0, 0.181, -0.012], [PI / 2, 0, 0], [0.97, 1.12, 1.7]), used([0.13, 0.11, 0.1], 35))]);
    Gm.lens = paint(cmerge([-1, 1].map((s) => xf(new THREE.SphereGeometry(0.0285, 16, 8, 0, TAU, 0, 0.9), [s * 0.0365, 0.178, 0.094], [PI / 2, 0, -s * 0.16]))), flat([1, 1, 1]));
    Gm.spear = spearGeo();
    return named(Gm);
  });
  // the head of the spear: a corner cut from a road sign, its edge ground bright, bound on with wire; the tip along +y, k its size
  function signHead(k, i) {
    const sh = new THREE.Shape(); sh.moveTo(-0.018, 0); sh.lineTo(-0.066, 0.07); sh.lineTo(-0.03, 0.115); sh.lineTo(0, 0.33); sh.lineTo(0.034, 0.1); sh.lineTo(0.06, 0.055); sh.lineTo(0.018, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 1, curveSegments: 2 }); g.translate(0, 0, -0.003);
    return xf(cmerge([paint(g, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 40 + i, y * 40, 3), e = Math.abs(nz) < 0.9 ? 1 : 0, red = y > 0.085 && Math.abs(x) < 0.05 && y < 0.2 + x, sc = c01((vn(x * 160, y * 50, i) - 0.72) * 5); const c = z < 0 && !e ? [0.5, 0.5, 0.49] : red ? [0.72, 0.09, 0.06] : [0.86, 0.83, 0.74]; for (let j = 0; j < 3; j++) o[j] = e ? 0.72 + 0.2 * n : lerp(c[j] * (0.75 + 0.4 * n), 0.35, sc * 0.6); }), paint(cmerge([0, 1, 2, 3, 4].map((j) => xf(new THREE.TorusGeometry(0.0165, 0.0032, 5, 12), [0, -0.012 + j * 0.009, 0], [PI / 2 + 0.1 * (j % 2), 0, 0]))), flat([0.5, 0.3, 0.15], 0.3))]), [0, 0, 0], [0, 0, 0], [k, k, k]);
  }
  // the spear, along +z through the grip of the right hand: 0.75 behind it, 1.35 before
  const SP = { b: -0.75, f: 1.05 };
  function spearGeo() {
    const gy = -PW.gripY, A = new THREE.Vector3(0.02, gy, 0), L = SP.f - SP.b, m = (SP.f + SP.b) / 2;
    const sh = cmerge([paint(rod(0.0145, 0.0145, L, 10, [0, m, 0]), ironC), paint(cmerge([rod(0.019, 0.019, 0.05, 10, [0, SP.b + 0.02, 0]), rod(0.0185, 0.0185, 0.035, 10, [0, 0.42, 0])]), flat([0.3, 0.29, 0.28], 0.3)),
      paint(cmerge([...Array(13)].map((_, i) => xf(new THREE.TorusGeometry(0.0165, 0.0055, 5, 12), [0, -0.1 + i * 0.0155, 0], [PI / 2 + 0.12, 0, 0]))), used(HIDE, 41)), xf(signHead(1, 0), [0, SP.f - 0.01, 0]),
      // (a strip of the same red tied under the head)
      paint(sheet((u, v, o) => { o[0] = (u - 0.5) * 0.035 + 0.03 * sin(v * 5); o[1] = SP.f - 0.05 - v * 0.24; o[2] = 0.018 + 0.05 * v + 0.014 * sin(v * 9 + u * 2); }, 2, 8, 0.002), used(SCARF, 43))]);
    sh.rotateX(PI / 2); sh.translate(A.x, A.y, A.z); return sh;
  }

  // ---- the cloth of the wings: patches of whatever curtains, tablecloths and tarpaulin the storm brought by, sewn edge to edge
  const wingTex = () => gk('nw_wing', () => G.Tex.pixTex(512, (u, v, o) => {
    const rw = [0, 0.27, 0.5, 0.74, 1.01], v1 = v + 0.012 * sin(u * 7), r = v1 < rw[1] ? 0 : v1 < rw[2] ? 1 : v1 < rw[3] ? 2 : 3, cuts = [[0, 0.44, 1.01], [0, 0.3, 0.68, 1.01], [0, 0.55, 1.01], [0, 0.26, 0.62, 1.01]][r], u1 = u + 0.014 * sin(v * 9 + r); let c = 0; while (c < cuts.length - 2 && u1 >= cuts[c + 1]) c++;
    const du = Math.min(u1 - cuts[c], cuts[c + 1] - u1), dv = Math.min(v1 - rw[r], rw[r + 1] - v1), e = Math.min(du, dv), K = [[1, 2], [3, 0, 4], [2, 1], [0, 5, 3]][r][c]; let q;
    if (K === 0) { const w = 0.9 + 0.1 * sin(u * 900) * sin(v * 900), cr = Math.abs(fbm(u * 9, v * 9, 4) - 0.5) < 0.02 ? 1.35 : 1; q = [0.11 * w * cr, 0.27 * w * cr, 0.5 * w * cr]; }                                   // tarpaulin
    else if (K === 1) { const gx = u * 11, gy = v * 11 + (Math.floor(gx) % 2) * 0.5, fx = gx - Math.floor(gx) - 0.5, fy = gy - Math.floor(gy) - 0.5, d = Math.hypot(fx, fy), a = Math.atan2(fy, fx), p = 0.22 + 0.08 * cos(a * 5 + Math.floor(gx)); q = d < 0.07 ? [0.85, 0.65, 0.2] : d < p ? [0.68, 0.2, 0.2] : d < p + 0.1 && Math.abs(sin(a * 2.5)) > 0.8 ? [0.28, 0.4, 0.22] : [0.82, 0.77, 0.64]; }   // a flowered curtain
    else if (K === 2) { const k = 0.9 + 0.16 * vn(u * 200, v * 30, 1); q = [0.62 * k, 0.53 * k, 0.37 * k]; }                       // sailcloth
    else if (K === 3) { const a = Math.floor(u * 26) % 2, b = Math.floor(v * 26) % 2, k = (a + b) / 2; q = [lerp(0.84, 0.56, k), lerp(0.8, 0.1, k), lerp(0.72, 0.09, k)]; }   // a checked tablecloth
    else if (K === 4) { const k = 0.92 + 0.12 * fbm(u * 20, v * 4, 2); q = [0.85 * k, 0.42 * k, 0.07 * k]; }                       // a windsock's orange
    else { const gx = u * 16, gy = v * 16, d = Math.hypot(gx - Math.floor(gx) - 0.5, gy - Math.floor(gy) - 0.5); q = d < 0.17 ? [0.74, 0.72, 0.66] : [0.16, 0.2, 0.34]; }          // bedding
    const st = e > 0.008 && e < 0.014 && Math.floor((du < dv ? v : u) * 70) % 2 ? 1 : 0, n = fbm(u * 5, v * 5, 7), dirt = c01((n - 0.48) * 2.6) * 0.5 + c01((v - 0.8) * 3) * 0.3, f = fbm(u * 40, v * 40, 2), sh = e < 0.006 ? 0.5 : e < 0.02 ? 0.86 : 1;
    for (let i = 0; i < 3; i++) o[i] = st ? [0.84, 0.8, 0.7][i] : lerp(q[i] * (0.84 + 0.3 * f) * sh, DIRT[i], dirt);
    // torn along the outer edge (v: 1), a few holes
    const h = (x) => 0.5 + 0.5 * sin(x), rag = 0.045 + 0.05 * h(u * 23) * h(u * 9 + 1) + 0.045 * vn(u * 42, 1, 3), hole = vn(u * 8 + 3, v * 8, 5) > 0.9 && v > 0.45 ? 1 : 0; o[3] = v > 1 - rag || hole ? 0 : 1;
  }, true));
  const clothMat = (M, map, col) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.94, side: THREE.DoubleSide, color: col || 0xffffff, map: map || null, alphaTest: map ? 0.5 : 0 }); if (M) M.all.push(m); return m; };
  // a sheet of nt by ns cells, laid point by point (at) before it is drawn
  const NS = 12, NT = 11;
  function cloth(parent, mat, nt, ns, lay, name, b) {
    const W = ns + 1, n = W * (nt + 1), P = new Float32Array(n * 3), N = new Float32Array(n * 3), uv = new Float32Array(n * 2), I = [];
    for (let j = 0; j <= nt; j++) for (let i = 0; i < W; i++) { uv[(j * W + i) * 2] = i / ns; uv[(j * W + i) * 2 + 1] = 1 - j / nt; if (j < nt && i < ns) { const a = j * W + i, c = a + W; I.push(a, c, a + 1, a + 1, c, c + 1); } }
    const geo = new THREE.BufferGeometry(), pa = new THREE.BufferAttribute(P, 3), na = new THREE.BufferAttribute(N, 3); pa.setUsage(THREE.DynamicDrawUsage); na.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', pa); geo.setAttribute('normal', na); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(I); geo.boundingSphere = new THREE.Sphere(V(0, 0.9, 0), 2.6); geo.name = name; let laid = false;
    const normals = () => { for (let j = 0; j <= nt; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 3, a = (j * W + Math.max(0, i - 1)) * 3, c = (j * W + Math.min(ns, i + 1)) * 3, d = (Math.max(0, j - 1) * W + i) * 3, f = (Math.min(nt, j + 1) * W + i) * 3, ux = P[c] - P[a], uy = P[c + 1] - P[a + 1], uz = P[c + 2] - P[a + 2], vx = P[f] - P[d], vy = P[f + 1] - P[d + 1], vz = P[f + 2] - P[d + 2]; let x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux; const l = Math.hypot(x, y, z) || 1; N[k] = x / l; N[k + 1] = y / l; N[k + 2] = z / l; } };
    return sew(parent, geo, mat, () => { if (laid && unseen(b)) return; laid = true; lay(P, W); normals(); pa.needsUpdate = na.needsUpdate = true; });
  }

  B.windrider = function (root, M) {
    const P = PW, T = P.T, Gm = riderGeo(), body = joint(root, 0, 0, 0), J = skeleton(body, P), { hips, spine, head, arms, L } = J, hy0 = P.hipY; J.body = body;
    const wool = mkMat(M, { roughness: 0.95 }, 'linen'), kit = mkMat(M, { roughness: 0.45, metalness: 0.35 }, 'steel'), web = mkMat(M, { roughness: 0.7 }, 'weave'), hide = coat(M.sec, 'leather', { roughness: 0.6 }), skin = coat(M.skin, 'skin', { roughness: 0.75 }), wing = clothMat(M, wingTex()), red = clothMat(M, null, 0xb04a18), b = feeder(1.5), ck = {}, sewn = [];
    put(spine, Gm.coat, wool); put(hips, Gm.tail, wool); put(hips, Gm.seat, wool); put(spine, Gm.strap, web); put(spine, Gm.brass, kit); put(hips, Gm.rope, web); put(spine, Gm.quiver, hide);
    for (const A of arms) { sewn.push(tubeOn(A.sh, A.el, Gm.slv, wool, b, A.s > 0, 'sleeve')); put(A.hand, A.s < 0 ? Gm.handR : Gm.handL, hide); }
    for (const l of L) { sewn.push(tubeOn(l.hip, l.kn, Gm.leg, web, b, l.s > 0, 'leg')); put(l.an, Gm.boot, hide); }
    put(head, Gm.face, skin); put(head, Gm.cap, hide); put(head, Gm.wrap, wool); put(head, Gm.gog, kit); const lens = put(head, Gm.lens, M.eye); lens.castShadow = false; M.eye.emissiveIntensity = 0.85;
    for (const s of [-1, 1]) put(head, HB.eyeGeo(), M.eye, s * 0.034, 0.18, 0.09, 0, 0, 0, 0.002).castShadow = false;   // (behind the glasses: where a variant's horns are set by)
    const spear = joint(arms[0].hand, 0, 0, 0); put(spear, Gm.spear, kit);
    const all = [body, hips, spine, head, spear, ...arms.flatMap((A) => [A.sh, A.el, A.hand]), ...L.flatMap((l) => [l.hip, l.kn, l.an])], at0 = all.map((o) => o.position.clone()), tg = V(), to = V(), pole = V(), dir = V(), d2 = V(), ZA = V(0, 0, 1), qh = new THREE.Quaternion(), qs1 = new THREE.Quaternion(); let last = { t: 0 };
    // where the air comes at him from, in his own space; C: how full the cloth stands, where the floor is
    const air = V(0, -0.9, 0.2), C = { full: 1, floor: -9 };
    // ---- the wings, from the line of the arm to the line of flank and leg. What the spread does not take up of the cloth hangs, or is blown out
    const MI = new THREE.Matrix4(), ML = new THREE.Matrix4(), pt = (j, x, y, z, out) => out.set(x, y, z).applyMatrix4(ML.multiplyMatrices(MI, j.matrixWorld));
    const a0 = V(), a1 = V(), a2 = V(), b1 = V(), b2 = V(), b3 = V(), bk = V(), PA = V(), PB = V(), nn = V(), dd = V(), e1 = V();
    const wingLay = (A, l) => (Q, W) => {
      MI.copy(root.matrixWorld).invert(); const s = A.s, t0 = last.t || 0; pt(A.sh, 0, -0.03, -0.05, a0); pt(A.el, 0, 0, -0.045, a1); pt(A.hand, 0, -0.02, -0.03, a2); pt(hips, s * 0.15, 0.02, -0.07, b1); pt(l.kn, s * 0.05, 0, -0.04, b2); pt(l.an, s * 0.045, 0.03, -0.03, b3); pt(spine, 0, 0.2, -1, bk); pt(spine, 0, 0.2, 0, e1); bk.sub(e1).normalize();
      for (let j = 0; j <= NT; j++) {
        const t = j / NT, Wd = 1.3 * t * (1 - 0.16 * t);
        for (let i = 0; i < W; i++) {
          const u = i / NS, tt = t * (1 - 0.17 * sin(PI * u) * t), ta = tt * 2, tb = tt * 3; if (ta < 1) PA.copy(a0).lerp(a1, ta); else PA.copy(a1).lerp(a2, ta - 1); if (tb < 1) PB.copy(a0).lerp(b1, tb); else if (tb < 2) PB.copy(b1).lerp(b2, tb - 1); else PB.copy(b2).lerp(b3, tb - 2);
          dd.subVectors(PB, PA); const w = dd.length(), slack = Math.sqrt(Math.max(0, Wd * Wd - w * w)), arch = sin(PI * u), k = (j * W + i) * 3;
          // blown: away from the air, the more the cloth is stretched the flatter; slack: folds hanging down
          const bl = (0.16 * w + 0.3 * slack) * arch * C.full, wv = 0.05 * sin(t0 * 11 + u * 7 - t * 9 + s) * t * arch + 0.03 * sin(t0 * 17 - t * 15 + u * 3) * t * t, fold = 0.085 * slack * sin(u * 21 + 2 * t + s) * t * Math.min(1, 5 * arch) * (1 - 0.6 * C.full);
          nn.copy(air).multiplyScalar(-(bl + wv)).addScaledVector(bk, 0.3 * bl + fold + 0.02 * arch); nn.y -= 0.42 * slack * arch * (1 - C.full) + 0.03 * arch * t;
          const x = PA.x + dd.x * u + nn.x, z = PA.z + dd.z * u + nn.z; let y = PA.y + dd.y * u + nn.y; if (y < C.floor) y = C.floor + 0.004 * ((i * 7 + j * 3) % 5); Q[k] = x; Q[k + 1] = y; Q[k + 2] = z;
        }
      }
    };
    const own = []; for (let i = 0; i < 2; i++) own.push(cloth(root, wing, NT, NS, wingLay(arms[i], L[i]), 'nw_wing', b));
    // ---- the scarf's two ends, streaming from the nape
    const tailLay = (k) => (Q, W) => { MI.copy(root.matrixWorld).invert(); const t0 = last.t || 0, n = Q.length / 3 / W; pt(head, k ? 0.05 : -0.04, 0.05, -0.1, a0); pt(head, k ? 0.05 : -0.04, 0.05, -1.1, bk); bk.sub(a0).normalize(); const x0 = a0.x, y0 = a0.y, z0 = a0.z; let x = x0, y = y0, z = z0; const h = (k ? 0.58 : 0.72) / (n - 1), sp = C.full;
      for (let j = 0; j < n; j++) { const t = j / (n - 1); if (j) { dd.copy(bk).multiplyScalar(0.8 * (1 - t)).addScaledVector(air, -1.1 * (0.25 + 0.75 * sp)); dd.y -= 1.3 * (1 - sp) + 0.15; dd.x += 0.6 * sin(t0 * 9 - t * 7 + k * 2) * t * (0.3 + sp); dd.y += 0.55 * sin(t0 * 12 - t * 8 + k) * t * (0.25 + 0.75 * sp); dd.normalize(); x += dd.x * h; y += dd.y * h; z += dd.z * h; } const w = 0.05 * (1 - 0.3 * t), tw = 0.9 * sin(t0 * 6 - t * 5 + k); for (let i = 0; i < W; i++) { const q = (i / (W - 1) - 0.5) * 2 * w, c = (j * W + i) * 3; Q[c] = x + q * cos(tw); Q[c + 1] = Math.max(C.floor, y + q * sin(tw) * 0.8); Q[c + 2] = z; } } };
    for (let k = 0; k < 2; k++) own.push(cloth(root, red, 9, 2, tailLay(k), 'nw_scarf', b));
    // the whole of him leant by f (+: forward, on to his face) about the hips, which stay where they are
    const lean = (f, roll, hy) => { body.rotation.set(f, 0, roll, 'YXZ'); tg.set(0, hy, 0); to.set(0, hy0, 0).applyEuler(body.rotation); body.position.set(tg.x - to.x, tg.y - to.y, tg.z - to.z); };
    // act: { k: 'glide' | 'throw' | 'flap', w, s }
    function pose(a, act) {
      for (let i = 0; i < all.length; i++) all[i].position.copy(at0[i]); spear.rotation.set(0, 0, 0);
      const t = a.t || 0, fl = a.flinch || 0, k = act && act.k, w = act ? act.w : 0, s = act ? act.s : -1, sn = b.sk || 0, fr = b.fk || 0, sd = b.seed, g = k === 'glide', th = k === 'throw', fp = k === 'flap';
      // glide: up and banking (..0.7), the spear brought before him (..1); through (s); down at b.landT: skid, one knee, spear in the floor
      const ld = g && s >= 0 && b.landT !== undefined ? t - b.landT : -1, aim = g ? (s < 0 ? seg(w, 0.35, 0.9) : ld < 0 ? 1 : 1 - seg(ld, 0, 0.12)) : 0, kn = ld >= 0 ? seg(ld, 0, 0.16) * (1 - seg(ld, b.up || 1.6, (b.up || 1.6) + 0.25)) : 0;
      const dr = th ? (s < 0 ? seg(w, 0, 0.65) : 1 - seg(s, 0, 0.1)) : 0, rel = th && s >= 0 ? seg(s, 0, 0.1) * (1 - seg(s, 0.35, 0.65)) : 0, fet = th && s > 0.35 ? seg(s, 0.35, 0.6) * (1 - seg(s, 0.75, 1)) : 0;
      const fu = fp ? (s < 0 ? seg(w, 0, 0.7) : 1 - seg(s, 0, 0.09)) : 0, fd = fp && s >= 0 ? seg(s, 0, 0.1) * (1 - seg(s, 0.3, 0.7)) : 0;
      const busy = Math.max(aim, kn, dr, rel, fet, fu, fd, sn), sway = sin(t * 1.3 + sd), sw2 = sin(t * 2.1 + sd * 2), fwd = cl(b.lf / 8, -0.6, 1), m = b.on ? b.m : c01(a.mv || 0);
      // how he lies on the air: near upright hanging, along it at speed
      let f = lerp(0.42 + 0.72 * Math.max(0, fwd) * m + 0.05 * sway, 1.42, aim); f = lerp(f, 0.12, Math.max(dr, rel, fet, fu, fd)); f = lerp(f, 0.0, kn) - 0.3 * fl - 0.45 * fu + 0.35 * fd - 0.15 * dr + 0.3 * rel + 0.5 * sn * sin(t * 5);
      const roll = (cl(-b.tw * 0.25 - b.ls * 0.06, -0.75, 0.75) + 0.06 * sw2) * (1 - busy) + (g && s < 0 ? 0.5 * sin(PI * c01(w / 0.75)) : 0) + 0.5 * sn * sin(t * 3.3);
      const hy = lerp(hy0 + 0.05 * sway * (1 - busy) + 0.1 * fu - 0.06 * fd, 0.545, kn) - (kn > 0 || ld >= 0 ? b.gap / (b.s || 1) * seg(ld, -0.01, 0.1) * (ld < (b.up || 1.6) ? 1 : 1 - seg(ld, b.up || 1.6, (b.up || 1.6) + 0.25)) : 0) - 0.2 * aim;
      lean(f, roll, hy); hips.position.set(0, hy0, 0); hips.rotation.set(0.08 * aim, 0, 0); const br = sin(t * 5.2) * kn;
      spine.rotation.set(-0.16 * (1 - busy) * m - 0.22 * aim + 0.42 * kn + 0.03 * br - 0.2 * dr + 0.35 * rel + 0.3 * fd - 0.15 * fu, -0.12 * sway * (1 - busy) + 0.5 * dr - 0.45 * rel, 0);
      const look = f + spine.rotation.x; head.rotation.set(-look * 0.72 * (1 - kn) + 0.3 * kn + 0.04 * br - 0.3 * fl, -spine.rotation.y * 0.8 + 0.25 * sin(t * 0.8 + sd) * (1 - busy), -roll * 0.55 + 0.03 * fr * sin(t * 50));
      const spread = 1 - Math.max(kn, 0.55 * aim);
      for (const l of L) {
        const q = l.s, kk = 0.24 + 0.1 * sin(t * 1.9 + q + sd) * (1 - busy);
        if (kn > 0.001 && ld >= 0) { const R0 = q < 0; l.hip.rotation.set(lerp(0.1, R0 ? 0.25 : -1.5, kn), 0, q * lerp(0.1, 0.12, kn)); l.kn.rotation.set(lerp(0.3, R0 ? 1.62 : 1.5, kn), 0, 0); l.an.rotation.set(lerp(0.6, R0 ? 0.9 : 0.02, kn), 0, 0); } else { l.hip.rotation.set(0.16 - 0.3 * (1 - m) * (1 - busy) + 0.1 * sin(t * 1.9 + q * 1.5 + sd) * (1 - busy) - 0.55 * fd + 0.35 * fu - 0.35 * dr * (q > 0 ? 1 : -0.3) - 0.12 * aim + 0.4 * sn * sin(t * 6 + q), 0, q * (0.3 * spread + 0.02)); l.kn.rotation.set(kk + 0.3 * fu + 0.5 * fd + 0.35 * dr + 0.25 * (1 - m) * (1 - busy), 0, 0); l.an.rotation.set(0.62, 0, 0); }
      }
      for (const A of arms) {
        const q = A.s, R0 = q < 0; let hd = null;
        tg.set(q * (0.7 + 0.02 * sw2), T * 0.94 + 0.06 * sway * q + 0.05 * sin(t * 2.7 + q), 0.02 - 0.05 * sw2); pole.set(0, -0.35, -1); if (sn) { tg.y += 0.25 * sn * sin(t * 7 + q); tg.z += 0.2 * sn; }
        if (fu) { to.set(q * 0.56, T * 1.45, -0.34); tg.lerp(to, fu); } if (fd) { to.set(q * 0.3, T * 0.55, 0.52); tg.lerp(to, fd); }
        if (R0) {
          dir.set(-0.1, 1, 0.12);
          if (aim) { to.set(-0.21, T * 1.02, 0.28); tg.lerp(to, aim); d2.set(0.06, 1, 0.14); dir.lerp(d2, aim); }
          if (kn) { to.set(-0.13, T * 0.55, 0.5); tg.lerp(to, kn); d2.set(0.02, -0.9, 0.34); dir.lerp(d2, kn); if (dir.lengthSq() < 0.02) dir.x += 0.3; }
          if (dr || rel || fet) { to.set(-0.34, T * 1.16, -0.3); tg.lerp(to, dr); const dn = -0.28; d2.set(0.05, dn, 0.85); dir.lerp(d2, Math.max(dr, rel)); if (rel) { to.set(-0.02, T * 0.72, 0.58); tg.lerp(to, rel); } if (fet) { to.set(-0.12, T * 1.0, -0.2); tg.lerp(to, fet); } pole.set(-0.8, -0.1, -0.6); }
          hd = dir.normalize();
        } else {
          if (aim) { to.set(0.5, T * 0.42, -0.14); tg.lerp(to, aim); } if (kn) { to.set(0.1, T * 0.76, 0.43); tg.lerp(to, kn); pole.set(0.7, -0.6, -0.3); } if (dr) { to.set(0.3, T * 0.86, 0.48); tg.lerp(to, dr); } if (rel) { to.set(0.5, T * 0.5, -0.2); tg.lerp(to, rel); }
        }
        if (fl) { tg.y += 0.1 * fl; tg.z -= 0.15 * fl; } reach(A, P, tg.x, tg.y, tg.z, pole, hd, q * 0.5);
      }
      // (the haft runs as it is meant to, not only square to the forearm: the wrist gives up to 0.9)
      { const A = arms[0]; qh.copy(A.sh.quaternion).multiply(A.el.quaternion).multiply(A.hand.quaternion).invert(); d2.copy(dir).applyQuaternion(qh); const an = Math.acos(cl(d2.z, -1, 1)); qs1.setFromUnitVectors(ZA, d2); spear.quaternion.identity().slerp(qs1, an > 0.9 ? 0.9 / an : 1); tg.set(0.02, -P.gripY, 0); to.copy(tg).applyQuaternion(spear.quaternion); spear.position.copy(tg).sub(to); }
      spear.visible = !(th && s > 0.045 && s < 0.68);
      // the cloth: full on the wind, let down when he kneels
      C.full = 1 - 0.95 * kn - 0.35 * sn; C.floor = b.gap < 2 ? -b.gap / (b.s || 1) + 0.012 : -9;
      // (air: where it comes from - from below, and from ahead as he goes)
      air.set(cl(b.ls, -9, 9) * 0.09, lerp(-0.85, -0.5, aim), cl(b.lf, -4, 12) * 0.05 + 0.3 * aim - 0.25 * (1 - m)); if (fu) air.set(0, 0.3, 0.8); if (fd) air.set(0, 0.2, 1.3); air.y -= 0.12 * sin(t * 3.1 + sd);
    }
    function die(T1) {
      for (let i = 0; i < all.length; i++) all[i].position.copy(at0[i]); hips.position.set(0, hy0, 0); const u = seg(T1, 0, 0.45), sp = (1 - seg(T1, 0.3, 0.6)); b.gap = 0.3;
      lean(lerp(0.4, 1.5, u), 0.5 * sin(T1 * 6) * sp * u, lerp(hy0, -0.155, u)); hips.rotation.set(0.05, 0, 0.1 * u); spine.rotation.set(-0.06 * u, 0.1 * u, 0.06 * u); head.rotation.set(-0.35 * u, 0.9 * u, 0);
      for (const l of L) { const q = l.s; l.hip.rotation.set(0.05 - 0.1 * u, 0, q * 0.25); l.kn.rotation.set(0.15 + (q > 0 ? 0.5 * u : 0) + 0.4 * sp * sin(T1 * 9 + q), 0, 0); l.an.rotation.set(0.85, 0, 0); } hips.updateMatrix();
      for (const A of arms) { const q = A.s; reach(A, P, q * lerp(0.6, q < 0 ? 0.5 : 0.62, u), T * (q < 0 ? 1.45 : 0.7), lerp(-0.2 * sp, 0.07, u), pole.set(q * 0.2, -0.3, -1), q < 0 ? dir.set(0.5, 0.8, 0).normalize() : null, 0); }
      C.full = 1 - seg(T1, 0.25, 1); C.floor = -0.29; air.set(0, -0.9, 0.1); spear.visible = true; spear.rotation.set(0, 0, 0); spear.position.set(0, 0, 0);
    }
    const model = {
      J, h: 1.85, r: 0.45, fly: true, fa: { vy: 0, blood: 0x5a1612 }, nw: b, spear, core: { r: 0.18, o: V(0, hy0 + 0.2, 0) },
      hits: [{ n: head, r: 0.13, part: 'head', o: V(0, 0.17, 0) }, { n: spine, r: 0.2, part: 'body', o: V(0, T * 0.5, 0), mid: true }, { n: hips, r: 0.18, part: 'body', o: V(0, -0.05, 0) }].concat(L.map((l) => ({ n: l.kn, r: 0.11, part: 'body', o: V(0, -0.05, 0) }))),
      orn: { head, back: spine, backZ: [-0.16, -0.16], backY: T * 0.6 }, mats: [wool, kit, web, wing, red], sewn: sewn.map((q) => q.mesh), own: sewn.concat(own).map((q) => q.geo),
      animate(a) { const dt = clock(ck, a.t || 0), w = winding(b, a, dt); last = a; pose(a, w > 0 ? { k: 'flap', w, s: -1 } : null); },
      strike(k, q) { layOver(all, q, () => pose(last, { k, w: q.w, s: q.k })); },
      die(e) { root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); last = { t: (last.t || 0) + 0.016 }; die(e.deathT); }, down(k) { if (k > 0.002) die(k * 0.9); },
    };
    return model;
  };

  // ---------------------------------------------------------------- 瓦礫の人形
  X.PLANCOL.scrapdoll = { skin: '#8a6b48', sec: '#6e6a66', rough: 0.9, blood: 0x8a7a66, tex: 'smooth' };
  const PD = { hipY: 0.98, hipX: 0.165, L1: 0.44, L2: 0.44, ank: 0.07, spY: 0.13, T: 0.62, shX: 0.37, A1: 0.4, A2: 0.36, g: 1, gripY: 0.12, nz: 0.02 };
  const PINE = [0.72, 0.54, 0.33], OLDW = [0.46, 0.36, 0.26], PAINTW = [0.78, 0.76, 0.68], DOORG = [0.27, 0.42, 0.37], KAWARA = [0.3, 0.335, 0.39], TERRA = [0.66, 0.27, 0.15], CONC = [0.6, 0.59, 0.55], BRICK = [0.6, 0.235, 0.16], ASPH = [0.19, 0.19, 0.2], ZINC = [0.58, 0.6, 0.61];
  const rb = (w, h, d, r) => G.GFX.makeRbox(w, h, d, r || Math.min(w, h, d) * 0.12, 1);
  // sawn wood, its grain along the way ax; p: how much of the coat of paint pc is left on it
  const woodC = (c, seed, ax, pc, p) => (x, y, z, nx, ny, nz, o) => { const l = ax === 0 ? x : ax === 2 ? z : y, a = ax === 0 ? y : x, b = ax === 2 ? y : z, g = vn(a * 130 + seed, l * 5, b * 130), n = fbm(a * 22 + seed, l * 4, b * 22), end = Math.abs(ax === 0 ? nx : ax === 2 ? nz : ny) > 0.75, k = (0.66 + 0.5 * n + 0.2 * (g - 0.5)) * (end ? 1.15 : 1), on = pc && !end && fbm(a * 9 + seed * 2, l * 6, b * 9) < p ? 1 : 0, w = c01((fbm(x * 5 + seed, y * 5, z * 5) - 0.55) * 4) * 0.45; for (let i = 0; i < 3; i++) o[i] = lerp(on ? pc[i] * (0.86 + 0.2 * n) : c[i] * k, DIRT[i], w); };
  const stoneC = (c, seed, j) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 14 + seed, y * 14, z * 14), f = vn(x * 150 + seed, y * 150, z * 150), k = 0.74 + 0.36 * n + (j || 0.16) * (f - 0.5), w = c01((fbm(x * 6, y * 6 + seed, z * 6) - 0.52) * 4) * 0.4; for (let i = 0; i < 3; i++) o[i] = lerp(c[i] * k, DIRT[i], w); };
  const zincC = (seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 9 + seed, y * 9, z * 9), v = vn(x * 34 + seed, y * 34, z * 34), r = c01((n - 0.5) * 5), k = 0.82 + 0.24 * v; for (let i = 0; i < 3; i++) o[i] = lerp(ZINC[i] * k, [0.42, 0.2, 0.09][i] * (0.7 + 0.6 * v), r); };
  const bar = (w, h, d, p, r, c) => xf(paint(rb(w, h, d), c, 2), p, r || [0, 0, 0]);
  // the broken end of a timber of section w by d: long splinters, pale where it tore (up along sg * y)
  const torn = (w, d, sg, seed, c) => { const L = []; for (let i = 0; i < 9; i++) { const h = 0.05 + 0.13 * hsh(seed + i), g = new THREE.ConeGeometry(0.018 + 0.014 * hsh(seed + i + 20), h, 4); g.rotateY(hsh(seed + i + 3) * 3); g.translate((hsh(seed + i + 7) - 0.5) * (w - 0.03), h * 0.42, (hsh(seed + i + 9) - 0.5) * (d - 0.03)); L.push(g); } const g = cmerge(L); if (sg < 0) g.rotateX(PI); return paint(g, woodC(c || PINE, seed, 1), 4); };
  // a roof tile: a wave across, its near edge thick
  const tileG = (c, seed, w, l) => paint(sheet((u, v, o) => { const x = u - 0.5; o[0] = x * (w || 0.24); o[1] = (0.5 - v) * (l || 0.27) + (v > 0.9 && u > 0.72 && seed % 3 === 1 ? 0.05 : 0); o[2] = 0.03 * sin(u * TAU * 0.92 + 0.6) + 0.012 * v; }, 10, 3, 0.016), (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 18 + seed, y * 18, 2), k = 0.72 + 0.45 * n, ch = c01((vn(x * 60 + seed, y * 60, 3) - 0.84) * 9), e = Math.abs(nz) < 0.3 ? 0.7 : 1, m = c01((fbm(x * 9 + seed, y * 9, 8) - 0.58) * 6) * 0.5; for (let i = 0; i < 3; i++) o[i] = lerp(lerp(c[i] * k * e, [0.55, 0.5, 0.45][i], ch), [0.3, 0.33, 0.16][i], m); });
  const wire = (P, r, c, n) => paint(cord(P, r, { sides: 4, rings: n || (P.length - 1) * 4 }), flat(c, 0.15));
  // wire wound n times round a limb of radius r, from y0 down to y1
  const wound = (r, y0, y1, n, c, x, z) => wire([...Array(n * 6 + 1)].map((_, i) => { const u = i / (n * 6), a = u * n * TAU, q = r * (1 + 0.07 * sin(i * 2.3)); return [(x || 0) + q * sin(a), lerp(y0, y1, u) + 0.008 * sin(i * 1.7), (z || 0) + q * cos(a)]; }), 0.0062, c, n * 10);
  const WB = [0.055, 0.055, 0.06], WR = [0.55, 0.08, 0.06], WY = [0.72, 0.55, 0.1], WW = [0.7, 0.69, 0.64];
  const dollGeo = () => gk('nw_doll', () => {
    const P = PD, T = P.T, S = SS(), D = {}, A = (j, m, ...g) => { const k = j + '_' + m; (D[k] = D[k] || []).push(...g); };
    // ---- the trunk: four studs, a window between the front two, what was inside the walls behind it
    for (const [x, z, r, l, s] of [[-0.235, 0.1, 0.05, 0.7, 1], [0.235, 0.1, -0.03, 0.66, 2], [-0.2, -0.13, 0.04, 0.72, 3], [0.2, -0.13, -0.06, 0.64, 4]]) { A('spine', 'wood', bar(0.06, l, 0.09, [x, T * 0.5, z], [0.02 * s - 0.05, 0, r], woodC(PINE, s, 1)), xf(torn(0.06, 0.09, 1, s * 11), [x - r * l * 0.5, T * 0.5 + l / 2 - 0.01, z], [0, 0, r])); }
    A('spine', 'wood', bar(0.62, 0.085, 0.07, [0, T - 0.05, 0.0], [0, 0, 0.05], woodC(OLDW, 7, 0)), bar(0.5, 0.06, 0.07, [0.01, 0.03, 0.08], [0, 0, -0.04], woodC(PINE, 8, 0)), bar(0.48, 0.05, 0.05, [0, 0.06, -0.14], [0, 0, 0.1], woodC(OLDW, 9, 0)));
    const wz = 0.165, ww = 0.4, wh = 0.44, wy = 0.3, wp = woodC(OLDW, 11, 1, PAINTW, 0.56), wq = woodC(OLDW, 12, 0, PAINTW, 0.56), W = [];
    for (const s of [-1, 1]) W.push(bar(0.044, wh, 0.05, [s * ww / 2, 0, 0], null, wp), bar(ww + 0.06, 0.044, 0.056, [0, s * wh / 2, 0], null, wq)); W.push(bar(0.02, wh - 0.03, 0.028, [0, 0, 0], [0, 0, 0.02], wp), bar(ww * 0.52, 0.02, 0.028, [-ww * 0.24, 0.02, 0], null, wq), bar(ww * 0.3, 0.02, 0.028, [ww * 0.13, 0.03, 0.01], [0, 0.2, -0.5], wq), bar(ww + 0.12, 0.028, 0.085, [0, -wh / 2 - 0.03, 0.016], null, wq));
    const winM = [0, wy, wz, -0.05, 0.05, -0.05]; for (const g of W) A('spine', 'wood', xf(g, [0, wy, wz], winM.slice(3)));
    // (what is left of the panes)
    const pane = (pts) => { const sh = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y))); return new THREE.ExtrudeGeometry(sh, { depth: 0.005, bevelEnabled: false }); };
    A('spine', 'glass', xf(paint(cmerge([pane([[-0.18, 0.2], [-0.01, 0.2], [-0.01, 0.13], [-0.07, 0.09], [-0.09, 0.035], [-0.18, 0.03]]), pane([[-0.18, -0.2], [-0.18, -0.06], [-0.13, -0.1], [-0.08, -0.07], [-0.05, -0.15], [-0.01, -0.13], [-0.01, -0.2]]), pane([[0.18, 0.2], [0.18, 0.04], [0.12, 0.09], [0.1, 0.16], [0.04, 0.2]]), pane([[0.18, -0.2], [0.18, -0.13], [0.11, -0.16], [0.05, -0.2]])]), flat([0.66, 0.78, 0.78])), [0, wy, wz - 0.002], winM.slice(3)));
    // (the wool out of the walls, and the knot of wire that is the heart of it)
    A('spine', 'wool', sculpt((x, y, z) => { let d = S.smin(S.ell(x, y, z, 0.03, 0.3, -0.03, 0.17, 0.24, 0.095), S.ell(x, y, z, -0.1, 0.14, 0.02, 0.1, 0.1, 0.09), 0.06); d = S.smin(d, S.ell(x, y, z, 0.12, 0.5, 0.0, 0.1, 0.08, 0.08), 0.05); return d - 0.045 * (fbm(x * 15, y * 15, z * 15) - 0.5) - 0.018 * (vn(x * 60, y * 60, z * 60) - 0.5); }, [-0.26, -0.03, -0.2], [0.27, 0.66, 0.15], 0.024, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 30, y * 30, z * 30), k = 0.5 + 0.7 * n; o[0] = 0.86 * k; o[1] = 0.66 * k; o[2] = 0.34 * k; }, 9));
    for (let i = 0; i < 9; i++) { const q = (j) => hsh(i * 5 + j) - 0.5, c = [WB, WB, WR, WB, WY, WB, WW, WB, WR][i]; A('spine', 'wire', wire([[q(1) * 0.3, 0.56 + q(2) * 0.1, 0.05], [q(3) * 0.28, 0.42, 0.1 + 0.03 * q(4)], [q(5) * 0.3, 0.3, 0.085], [q(6) * 0.3, 0.18, 0.11], [q(7) * 0.34, 0.02, 0.04], [q(8) * 0.4, -0.1 - 0.16 * hsh(i), 0.1 + 0.08 * q(9)]], 0.0062, c)); }
    // his left flank: corrugated iron, wrapped round to the back; his right: lath and plaster, the paper still on it
    A('spine', 'iron', paint(sheet((u, v, o) => { const a = lerp(0.95, 3.75, u), r = 0.3 + 0.012 * sin(u * TAU * 11), rag = v > 0.98 ? 0.03 * sin(u * 30) : 0; o[0] = sin(a) * r * 1.02; o[1] = lerp(T + 0.02, 0.0 - 0.1 * u, v) + rag + 0.05 * sin(u * 3); o[2] = cos(a) * r * 0.76 - 0.01; }, 66, 4, 0.005), zincC(3)));
    const pl = (x, y, z, nx, ny, nz, o) => { const f = Math.floor((y + 1) * 26) % 2, g = Math.hypot(((z * 16) % 1 + 1) % 1 - 0.5, ((y * 16) % 1 + 1) % 1 - 0.5), c = nx > -0.5 ? [0.8, 0.78, 0.7] : g < 0.2 ? [0.5, 0.22, 0.2] : [0.64, 0.66, 0.52], k = 0.78 + 0.34 * fbm(x * 20, y * 20, z * 20); for (let i = 0; i < 3; i++) o[i] = c[i] * k * (f ? 1 : 0.985); };
    for (let i = 0; i < 9; i++) A('spine', 'wood', bar(0.012, 0.034, 0.25 - 0.05 * hsh(i), [-0.285, 0.04 + i * 0.062, -0.02 + 0.03 * (hsh(i + 4) - 0.5)], [0, 0.03, 0], woodC(OLDW, i + 20, 2)));
    A('spine', 'stone', sculpt((x, y, z) => S.smax(S.smax(Math.abs(x + 0.3) - 0.011, Math.abs(z + 0.02) - 0.13 + 0.05 * (fbm(y * 9, z * 9, 1) - 0.3) * 1.6, 0.003), Math.hypot(y - 0.36, (z + 0.03) * 1.1) - 0.17 - 0.1 * (fbm(y * 8, z * 8, 5) - 0.5), 0.003), [-0.325, 0.1, -0.2], [-0.275, 0.62, 0.14], 0.016, pl, 6));
    // the shoulders: his left a corner of the roof, its boards under three rows of tiles; his right a slab out of the road, the line still on it
    const RT = [0.4, T + 0.0, 0.0], RR = [0.0, 0.0, -0.62]; const roof = [];
    for (let i = 0; i < 3; i++) roof.push(['wood', bar(0.44, 0.02, 0.13, [0, -0.02, (i - 1) * 0.14], null, woodC(PINE, 30 + i, 0))]);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) { const g = tileG((r * 2 + c) % 5 === 3 ? TERRA : KAWARA, r * 7 + c * 3); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-PI / 2, -0.12, -PI / 2, 'YXZ'))); roof.push(['stone', xf(g, [-0.15 + r * 0.165, 0.028 + 0.012 * (2 - r), (c - 0.5) * 0.225], [0, 0, 0.02 * (hsh(r + c) - 0.5)])]); }
    roof.push(['stone', xf(paint(new THREE.CylinderGeometry(0.062, 0.062, 0.48, 14, 1, false, 0, TAU), stoneC(KAWARA, 5)), [-0.25, 0.045, 0], [PI / 2, 0, 0])], ['stone', xf(paint(new THREE.CylinderGeometry(0.082, 0.082, 0.03, 18), stoneC(KAWARA, 6)), [-0.25, 0.05, 0.25], [PI / 2, 0, 0])], ['stone', xf(paint(new THREE.TorusGeometry(0.06, 0.011, 6, 18), stoneC(KAWARA, 6)), [-0.25, 0.05, 0.268], [0, 0, 0])]);
    for (const [m, g] of roof) A('spine', m, xf(g, RT, RR));
    const road = (x, y, z) => { const e = 0.05 * (fbm(x * 9, z * 9, 2) - 0.5); let d = S.box(x, y, z, 0, 0, 0, 0.19 + e, 0.05, 0.17 + e * 1.4, 0.012); return S.smax(d, 0.15 - 0.36 * (x + 0.19) - 0.2 * (0.17 - z) - 0.12 + (y < 0 ? -0.02 - y * 0.4 : 0), 0.01) + 0.006 * (vn(x * 90, y * 90, z * 90) - 0.5); };
    A('spine', 'stone', xf(sculpt(road, [-0.24, -0.08, -0.22], [0.24, 0.08, 0.22], 0.0168, (x, y, z, nx, ny, nz, o) => { const top = ny > 0.6, ln = top && Math.abs(x + 0.03 - z * 0.05) < 0.042 && fbm(x * 26, z * 26, 3) < 0.62; stoneC(y < -0.012 ? [0.44, 0.4, 0.34] : ln ? [0.86, 0.85, 0.8] : ASPH, 3, 0.4)(x, y, z, nx, ny, nz, o); }, 6), [-0.37, T + 0.06, 0], [0.06, 0.2, 0.36]), paint(cmerge([-0.1, 0.02, 0.1].map((z, i) => xf(new THREE.CylinderGeometry(0.008, 0.008, 0.2 + 0.1 * hsh(i), 6), [-0.6, T - 0.05 + 0.02 * i, z], [0, 0.3 * (i - 1), 1.25 + 0.2 * i]))), ironC));
    // the back: a television aerial, bent
    A('spine', 'iron', paint(cmerge([xf(new THREE.CylinderGeometry(0.011, 0.011, 0.95, 8), [0.08, 0.72, -0.27], [-0.16, 0, 0.12]), xf(new THREE.CylinderGeometry(0.008, 0.008, 0.62, 6), [0.03, 1.12, -0.33], [PI / 2 - 0.2, 0, 0.9]), ...[...Array(6)].map((_, i) => { const u = i / 5 - 0.5; return xf(new THREE.CylinderGeometry(0.0055, 0.0055, 0.46 - 0.045 * i, 5), [0.03 + u * 0.46, 1.12 - u * 0.1, -0.33 + u * 0.36], [0.5 + (i === 4 ? 0.5 : 0), 0.9 - PI / 2, PI / 2 + (i === 1 ? 0.35 : 0) - 0.15]); })]), zincC(9)));
    A('spine', 'wire', wire([[0.08, 0.95, -0.28], [0.13, 0.7, -0.33], [0.05, 0.45, -0.31], [0.14, 0.2, -0.3], [0.1, -0.05, -0.2], [0.16, -0.25, -0.16]], 0.007, WB), wire([[-0.3, T, 0.1], [-0.4, 0.42, 0.17], [-0.28, 0.24, 0.24], [-0.1, 0.1, 0.25], [0.12, 0.13, 0.25], [0.3, 0.3, 0.17], [0.34, T - 0.05, 0.1]], 0.009, WB, 40), wire([[0.3, T, -0.1], [0.1, 0.4, -0.3], [-0.2, 0.25, -0.26], [-0.34, 0.1, -0.05], [-0.25, -0.02, 0.18]], 0.008, WR, 30));
    // ---- the hips: a drawer, pulled a little out, on a beam
    const dr = woodC(OLDW, 41, 0, DOORG, 0.62); A('hips', 'wood', bar(0.5, 0.12, 0.12, [0, -0.02, -0.06], [0, 0, 0.03], woodC(OLDW, 42, 0)), ...[bar(0.36, 0.15, 0.022, [0, 0, 0.17], null, dr), bar(0.4, 0.19, 0.02, [0, 0, 0.05], null, woodC(OLDW, 44, 0)), bar(0.018, 0.13, 0.26, [-0.16, 0, 0.04], null, woodC(PINE, 45, 2)), bar(0.018, 0.13, 0.26, [0.16, 0, 0.04], null, woodC(PINE, 46, 2)), bar(0.32, 0.014, 0.26, [0, -0.06, 0.04], null, woodC(PINE, 47, 0))].map((g) => xf(g, [0, 0.02, 0.0], [0.05, 0.07, -0.06])), xf(torn(0.12, 0.12, 1, 77, OLDW), [0.25, -0.01, -0.06], [0, 0, -PI / 2]), xf(torn(0.12, 0.12, 1, 78, OLDW), [-0.25, -0.03, -0.06], [0, 0, PI / 2]));
    A('hips', 'iron', paint(cmerge([xf(new THREE.SphereGeometry(0.02, 12, 9), [0.01, 0.02, 0.215]), xf(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 8), [0.01, 0.02, 0.195], [PI / 2, 0, 0]), ...[-0.19, 0.19].flatMap((x) => [xf(rb(0.012, 0.13, 0.14), [x, -0.02, -0.05]), ...[-1, 1].map((q) => xf(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 6), [x * 1.05, -0.02 + q * 0.04, -0.05], [0, 0, PI / 2]))])]), flat(BRASSC, 0.5)));
    // (a length of curtain shut in it)
    A('hips', 'wool', paint(sheet((u, v, o) => { const f = sin(u * 15 + v * 2); o[0] = (u - 0.5) * (0.17 + 0.07 * v) - 0.05; o[1] = -0.03 - v * 0.4 + (v > 0.97 ? 0.03 * sin(u * 19) : 0); o[2] = 0.2 + 0.018 * f * (0.5 + v) + 0.03 * sin(v * 3); }, 22, 9, 0.003), (x, y, z, nx, ny, nz, o) => { const gx = x * 21, gy = y * 21, d = Math.hypot(gx - Math.floor(gx) - 0.5, gy - Math.floor(gy) - 0.5), k = 0.75 + 0.4 * fbm(x * 20, y * 20, z * 20), c = d < 0.26 ? [0.7, 0.25, 0.22] : [0.8, 0.74, 0.58], w = c01((-0.26 - y) * 4); for (let i = 0; i < 3; i++) o[i] = lerp(c[i] * k, DIRT[i], w * 0.7); }));
    // ---- the head: a street lamp on a bent pipe, its shade enamelled green without and white within
    A('head', 'iron', paint(cord([[0.0, -0.12, -0.06], [0.0, 0.02, -0.05], [0.01, 0.14, -0.05], [0.0, 0.23, -0.02], [0, 0.26, 0.03]], 0.021, { sides: 10, rings: 20 }), ironC), xf(paint(cmerge([new THREE.CylinderGeometry(0.03, 0.03, 0.03, 12).translate(0, -0.1, -0.06), new THREE.CylinderGeometry(0.029, 0.029, 0.024, 6).translate(0, 0.1, -0.05)]), ironC), [0, 0, 0]));
    const TL = [-1.02, 0, 0.0], HP = [0, 0.25, 0.03], prof = [[0.0, 0.075], [0.03, 0.074], [0.042, 0.06], [0.044, 0.03], [0.075, 0.012], [0.13, -0.03], [0.168, -0.085], [0.176, -0.1], [0.17, -0.1], [0.126, -0.04], [0.07, 0.0], [0.03, 0.012], [0.0, 0.014]].map(([r, y]) => new THREE.Vector2(r, y)).reverse();
    A('head', 'iron', xf(paint(new THREE.LatheGeometry(prof, 30), (x, y, z, nx, ny, nz, o) => { const r = Math.hypot(x, z), inn = r * nx * (x / (r || 1)) + r * nz * (z / (r || 1)) < 0 || (ny < -0.2 && y < 0.02), n = fbm(x * 30, y * 30, z * 30), ch = c01((vn(x * 50, y * 50, z * 50) - 0.76) * 8), c = inn ? [0.86, 0.84, 0.76] : [0.08, 0.27, 0.21], k = 0.76 + 0.4 * n; for (let i = 0; i < 3; i++) o[i] = lerp(c[i] * k, [0.24, 0.12, 0.07][i], ch); }), HP, TL), xf(paint(cmerge([0, 1, 2].map((i) => xf(new THREE.TorusGeometry(0.088, 0.0036, 5, 22, PI), [0, -0.055, 0], [PI, i * PI / 3, 0], [1, 0.95, 1])).concat([xf(new THREE.TorusGeometry(0.06, 0.0036, 5, 24), [0, -0.118, 0], [PI / 2, 0, 0])])), ironC), HP, TL));
    D.bulb = [xf(paint(cmerge([xf(new THREE.SphereGeometry(0.047, 18, 14), [0, -0.062, 0], null, [1, 1.14, 1]), new THREE.CylinderGeometry(0.022, 0.03, 0.05, 12).translate(0, -0.015, 0)]), flat([1, 1, 1])), HP, TL)];
    A('head', 'wire', wire([[0.02, 0.24, 0.0], [0.07, 0.17, -0.06], [0.05, 0.05, -0.1], [-0.02, -0.06, -0.09]], 0.007, WB), wire([[-0.03, 0.27, 0.0], [-0.09, 0.2, -0.03], [-0.07, 0.1, 0.0], [-0.1, 0.02, 0.03]], 0.0055, WR));
    // ---- the right arm: two boards bolted together, then a post, torn off short, the nails still in it
    A('armR', 'wood', bar(0.042, P.A1 + 0.1, 0.1, [-0.034, -P.A1 / 2, 0], [0, 0, 0.02], woodC(PINE, 51, 1)), bar(0.042, P.A1 + 0.06, 0.1, [0.034, -P.A1 / 2 - 0.01, 0.008], [0, 0, -0.02], woodC(OLDW, 52, 1, DOORG, 0.45)));
    A('armR', 'iron', paint(cmerge([-0.06, -0.3].flatMap((y) => [xf(new THREE.CylinderGeometry(0.009, 0.009, 0.16, 8), [0, y, 0.0], [0, 0, PI / 2]), ...[-1, 1].map((s) => xf(new THREE.CylinderGeometry(0.019, 0.019, 0.016, 6), [s * 0.067, y, 0], [0, 0, PI / 2]))]).concat([new THREE.SphereGeometry(0.06, 14, 10)])), ironC)); A('armR', 'wire', wound(0.085, 0.05, -0.05, 3, WB));
    const PL = 0.84; A('foreR', 'wood', bar(0.135, PL, 0.135, [0, -PL / 2 + 0.05, 0], null, woodC(OLDW, 55, 1)), xf(torn(0.15, 0.15, -1, 91, PINE), [0, -PL + 0.06, 0]), xf(torn(0.14, 0.14, -1, 97, PINE), [0, -PL + 0.055, 0], [0.1, 0.7, 0.1]), bar(0.05, 0.3, 0.02, [0.03, -0.36, 0.077], [0, 0, 0.22], woodC(PINE, 56, 1)));
    A('foreR', 'iron', paint(cmerge([...Array(9)].map((_, i) => { const a = hsh(i + 2) * TAU, y = -0.5 - 0.24 * hsh(i + 5); return xf(new THREE.CylinderGeometry(0.0045, 0.0025, 0.12, 5), [sin(a) * 0.1, y, cos(a) * 0.1], [PI / 2 + 0.3 * (hsh(i) - 0.5), a, 0]); }).concat([xf(rb(0.15, 0.05, 0.15), [0, -0.12, 0]), xf(rb(0.004, 0.16, 0.07), [-0.071, -0.33, 0]), ...[-0.28, -0.38].map((y) => xf(new THREE.SphereGeometry(0.011, 8, 6), [-0.075, y, 0.01]))])), ironC)); A('foreR', 'wire', wound(0.1, 0.06, -0.06, 3, WB), wound(0.098, -0.2, -0.26, 2, WY));
    // ---- the left arm: a downpipe and its bracket, then bars out of the concrete twisted together, opening in four hooks
    A('armL', 'iron', xf(paint(new THREE.CylinderGeometry(0.048, 0.048, P.A1 + 0.02, 16), zincC(13)), [0, -P.A1 / 2, 0]), paint(cmerge([0.01, -0.2, -P.A1 + 0.02].map((y) => xf(new THREE.TorusGeometry(0.05, 0.0075, 6, 20), [0, y, 0], [PI / 2, 0, 0])).concat([new THREE.SphereGeometry(0.058, 14, 10), xf(rb(0.03, 0.06, 0.09), [0, -0.2, -0.06])])), zincC(15))); A('armL', 'wire', wound(0.07, 0.05, -0.06, 3, WR), wire([[0.05, 0.02, -0.02], [0.1, -0.15, -0.05], [0.07, -0.3, -0.07], [0.05, -0.42, -0.03]], 0.007, WB));
    const hooks = [[-0.8, 0.07], [-0.1, 0.085], [0.55, 0.075], [2.6, 0.06]]; A('foreL', 'iron', paint(cmerge([0, 1, 2, 3].map((i) => cord([...Array(7)].map((_, j) => { const u = j / 6, a = i * PI / 2 + u * 3.4; return [0.026 * sin(a), 0.03 - (P.A2 + 0.02) * u, 0.026 * cos(a)]; }), 0.0125, { sides: 6, rings: 22 })).concat([new THREE.SphereGeometry(0.045, 12, 9)])), ironC), xf(paint(new THREE.CylinderGeometry(0.052, 0.046, 0.1, 9), stoneC(CONC, 21)), [0.004, -0.17, 0], [0.1, 0, 0.06])); A('foreL', 'wire', wound(0.045, -0.27, -0.34, 4, WB), wound(0.06, 0.04, -0.04, 3, WB));
    A('handL', 'iron', paint(cmerge(hooks.map(([a, r]) => { const c = sin(a), s = cos(a); return cord([[0, 0.03, 0], [c * r * 0.8, -0.05, s * r * 0.8], [c * r * 1.25, -0.13, s * r * 1.25], [c * r * 0.9, -0.21, s * r * 0.9], [c * r * 0.35, -0.245, s * r * 0.35]], (t) => 0.011 - 0.006 * t * t, { sides: 6, rings: 14 }); })), ironC)); A('handL', 'wire', wound(0.032, 0.02, -0.02, 3, WR));
    D.held = [0, 1, 2].map((i) => xf(tileG(i === 1 ? TERRA : KAWARA, i * 5 + 1), [(i - 1) * 0.035, -0.2, 0.015 * i], [0.05 * i, PI / 2 + 0.22 * (i - 1), 0.16 * (i - 1)]));
    // ---- the right leg: a table's turned leg, then a stump of a concrete pole, its bars showing; for a foot a paving slab
    const turned = [[0.0, 0.06], [0.045, 0.06], [0.05, 0.02], [0.046, 0.0], [0.03, -0.015], [0.04, -0.04], [0.056, -0.07], [0.06, -0.11], [0.05, -0.17], [0.036, -0.23], [0.032, -0.26], [0.048, -0.275], [0.048, -0.295], [0.033, -0.31], [0.037, -0.35], [0.046, -0.39], [0.044, -0.43], [0.03, -0.46], [0, -0.46]].map(([r, y]) => new THREE.Vector2(r * 1.25, y)).reverse();
    A('thighR', 'wood', paint(new THREE.LatheGeometry(turned, 18), woodC([0.4, 0.2, 0.11], 61, 1)), bar(0.13, 0.11, 0.13, [0, 0.0, 0], [0, 0.1, 0], woodC([0.4, 0.2, 0.11], 62, 1))); A('thighR', 'wire', wound(0.085, 0.07, -0.03, 3, WB));
    A('shinR', 'stone', sculpt((x, y, z) => { const r = Math.hypot(x, z), e = 0.03 * (fbm(x * 12, z * 12, 1) - 0.5); let d = r - lerp(0.098, 0.082, c01((y + P.L2) / P.L2)) - 0.004 * (vn(x * 50, y * 50, z * 50) - 0.5); d = S.smax(d, y + 0.045 + e * 2.2, 0.008); return S.smax(S.smax(d, -(y + P.L2 - 0.01), 0.008), -S.ell(x, y, z, 0.085, -0.19, 0.06, 0.06, 0.07, 0.05), 0.012); }, [-0.12, -P.L2 - 0.01, -0.12], [0.12, 0.0, 0.12], 0.0168, stoneC(CONC, 23), 6)); A('shinR', 'iron', paint(cmerge([...Array(5)].map((_, i) => { const a = i * 1.26; return xf(new THREE.CylinderGeometry(0.0075, 0.0075, 0.13, 6), [0.058 * sin(a), 0.0, 0.058 * cos(a)], [0.25 * cos(a), 0, -0.25 * sin(a)]); }).concat([new THREE.SphereGeometry(0.052, 12, 9), xf(new THREE.TorusGeometry(0.095, 0.007, 6, 24), [0, -0.33, 0], [PI / 2, 0, 0]), xf(new THREE.CylinderGeometry(0.007, 0.007, 0.12, 6), [0.07, -0.19, 0.045], [0.2, 0, 0.1])])), ironC)); A('shinR', 'wire', wound(0.07, 0.04, -0.03, 3, WB));
    A('footR', 'stone', sculpt((x, y, z) => S.smax(S.box(x, y, z, 0, -0.042, 0.045, 0.135, 0.027, 0.19, 0.008), x + z * 0.9 - 0.27 + 0.05 * (fbm(x * 20, z * 20, 3) - 0.5), 0.006) + 0.003 * (vn(x * 70, y * 70, z * 70) - 0.5), [-0.16, -0.08, -0.17], [0.16, 0.0, 0.26], 0.0168, stoneC([0.62, 0.56, 0.46], 27), 6), xf(paint(new THREE.CylinderGeometry(0.06, 0.085, 0.05, 12), stoneC(CONC, 28)), [0, -0.005, 0]));
    // ---- the left leg: a gas pipe with its red wheel at the knee, then four bricks in their mortar, on a hollow block
    A('thighL', 'iron', paint(cmerge([xf(new THREE.CylinderGeometry(0.036, 0.036, P.L1 + 0.04, 14), [0, -P.L1 / 2, 0]), new THREE.SphereGeometry(0.056, 14, 10), ...[-0.05, -0.34].map((y) => xf(new THREE.CylinderGeometry(0.048, 0.048, 0.045, 8), [0, y, 0]))]), (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 24, y * 24, z * 24), r = c01((n - 0.5) * 5), k = 0.8 + 0.3 * n; o[0] = lerp(0.74 * k, 0.34, r); o[1] = lerp(0.58 * k, 0.17, r); o[2] = lerp(0.16 * k, 0.08, r); })); A('thighL', 'wire', wound(0.065, 0.06, -0.03, 2, WB), wound(0.05, -0.18, -0.24, 2, WW));
    A('shinL', 'iron', paint(cmerge([new THREE.SphereGeometry(0.06, 14, 10), xf(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 8), [0, 0, 0.09], [PI / 2, 0, 0])]), ironC), xf(paint(cmerge([new THREE.TorusGeometry(0.078, 0.0105, 7, 26), new THREE.SphereGeometry(0.02, 10, 8), ...[0, 1, 2, 3].map((i) => xf(new THREE.CylinderGeometry(0.007, 0.007, 0.15, 6), [0, 0, 0], [0, 0, i * PI / 4]))]), (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 30, y * 30, z * 30), k = 0.75 + 0.45 * n, r = c01((n - 0.58) * 6); o[0] = lerp(0.66 * k, 0.26, r); o[1] = lerp(0.07 * k, 0.13, r); o[2] = lerp(0.05 * k, 0.07, r); }), [0, 0, 0.145], [0.06, 0, 0.2]));
    for (let i = 0; i < 5; i++) { const y = -0.085 - i * 0.074, h = (j) => hsh(i * 3 + j) - 0.5; A('shinL', 'stone', xf(paint(rb(i === 0 ? 0.13 : 0.19, 0.06, 0.13, 0.006), stoneC([BRICK[0] * (0.85 + 0.4 * hsh(i)), BRICK[1], BRICK[2]], i + 33, 0.3), 3), [0.014 * h(1) + (i === 0 ? 0.03 : 0), y, 0.012 * h(2)], [0, 0.16 * h(3), 0.03 * h(4)]), xf(paint(rb(0.17, 0.018, 0.115, 0.006), stoneC([0.66, 0.64, 0.58], 39 + i)), [0.006 * h(5), y - 0.037, 0])); } A('shinL', 'wire', wire([[0.05, 0.04, 0], [0.13, -0.08, 0.04], [0.1, -0.2, 0.08], [-0.05, -0.23, 0.085], [-0.115, -0.2, 0.0], [0, -0.25, -0.085], [0.115, -0.3, 0.0], [0.07, -0.38, 0.08]], 0.008, WB, 40));
    A('footL', 'stone', sculpt((x, y, z) => { let d = S.box(x, y, z, 0, -0.022, 0.03, 0.1, 0.05, 0.19, 0.008); for (const q of [-0.085, 0.03, 0.145]) d = S.smax(d, -S.box(x, y, z, 0, -0.022, q, 0.2, 0.028, 0.042, 0.01), 0.005); return d + 0.003 * (vn(x * 80, y * 80, z * 80) - 0.5); }, [-0.12, -0.085, -0.18], [0.12, 0.04, 0.24], 0.0168, stoneC(CONC, 43), 6));
    const out = {}; for (const k in D) out[k] = cmerge(D[k]); return named(out);
  });
  const shardGeo = () => gk('nw_shard', () => { const g = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.7 + 0.5 * hsh(Math.round(p.getX(i) * 9) + Math.round(p.getY(i) * 9) * 3 + Math.round(p.getZ(i) * 9) * 7); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.3, p.getZ(i) * k * 0.62); } g.computeVertexNormals(); return paint(g, flat([0.9, 0.88, 0.84], 0.2), 1); });
  const NO = 9, WHR = 3.0;
  B.scrapdoll = function (root, M) {
    const P = PD, T = P.T, Gm = dollGeo(), body = joint(root, 0, 0, 0), J = skeleton(body, P), { hips, spine, head, arms, L } = J, hy0 = P.hipY; J.body = body;
    const mats = { wood: coat(M.skin, 'walnut', { roughness: 0.9 }), iron: coat(M.sec, 'steel', { roughness: 0.6, metalness: 0.3 }), stone: mkMat(M, { roughness: 0.92 }, 'rock'), wool: mkMat(M, { roughness: 1 }, 'wool'), wire: mkMat(M, { roughness: 0.5 }, null), glass: mkMat(M, { roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide }, null) };
    mats.wood.map = null; mats.stone.map = null; mats.iron.map = null;   // (their colours are in the paint; of the sheets only the grain)
    const at = { spine, hips, head, armR: arms[0].sh, foreR: arms[0].el, armL: arms[1].sh, foreL: arms[1].el, handL: arms[1].hand, thighR: L[0].hip, shinR: L[0].kn, footR: L[0].an, thighL: L[1].hip, shinL: L[1].kn, footL: L[1].an };
    for (const k in at) for (const m in mats) { const g = Gm[k + '_' + m]; if (g) { const q = put(at[k], g, mats[m]); if (m === 'glass') q.castShadow = false; } }
    put(head, Gm.bulb, M.eye).castShadow = false; M.eye.emissiveIntensity = 1.5; for (const s of [-1, 1]) put(head, HB.eyeGeo(), M.eye, s * 0.035, 0.22, 0.05, 0, 0, 0, 0.002).castShadow = false;
    const held = put(arms[1].hand, Gm.held, mats.stone);
    // the small stuff the wind carries round it
    const bits = new THREE.InstancedMesh(shardGeo(), mats.stone, NO), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), eu = new THREE.Euler(), vp = V(), vs = V(), col = new THREE.Color(); bits.frustumCulled = false; root.add(bits); for (let i = 0; i < NO; i++) bits.setColorAt(i, col.setRGB(...[[0.1, 0.12, 0.15], [0.45, 0.28, 0.13], [0.35, 0.07, 0.04], [0.35, 0.34, 0.3]][i % 4]));
    const b = feeder(1.35), ck = {}, all = [body, hips, spine, head, ...arms.flatMap((A) => [A.sh, A.el, A.hand]), ...L.flatMap((l) => [l.hip, l.kn, l.an])], at0 = all.map((o) => o.position.clone()), tg = V(), to = V(), pole = V(); let last = { t: 0 };
    // ---- come apart. Each piece (PT: its joint, whose it hangs from, where it ends up on the floor and how it lies) goes its own way from
    // where the body has it, k of it (k by piece); fn gives the place and the turn it goes to, in the root's space
    const PT = [[hips, body, [0.05, 0.1, 0.05], [0.1, 0.5, 0.15]], [spine, hips, [0.0, 0.2, 0.0], [-1.42, 0.2, 0.1]], [head, spine, [-0.34, 0.12, 0.62], [0.4, 0.9, 1.35]], [arms[0].sh, spine, [-0.5, 0.1, -0.1], [0.1, 0.4, 1.5]], [arms[0].el, arms[0].sh, [-0.25, 0.3, 0.45], [-1.45, 0.9, 0.1]], [arms[0].hand, arms[0].el, null], [arms[1].sh, spine, [0.62, 0.08, -0.25], [1.5, 0.7, 0.1]], [arms[1].el, arms[1].sh, [0.6, 0.07, 0.35], [1.5, -0.9, 0]], [arms[1].hand, arms[1].el, [0.78, 0.09, 0.62], [1.45, 0.4, 0]], [L[0].hip, hips, [-0.5, 0.09, -0.55], [1.52, 1.9, 0]], [L[0].kn, L[0].hip, [-0.75, 0.1, 0.1], [1.5, -0.5, 0]], [L[0].an, L[0].kn, [-0.42, 0.1, 0.75], [0.15, 0.6, 0.2]], [L[1].hip, hips, [0.25, 0.07, -0.75], [1.52, -1.1, 0]], [L[1].kn, L[1].hip, [0.9, 0.12, -0.1], [1.45, 2.2, 0]], [L[1].an, L[1].kn, [0.25, 0.09, 0.8], [0.02, -0.5, 1.52]]];
    const W0 = new Map(), wm = new THREE.Matrix4(), iv = new THREE.Matrix4(), ps = V(), sc = V(), qs = new THREE.Quaternion();
    function apart(fn, kOf) {
      body.updateMatrix(); W0.set(body, (W0.get(body) || new THREE.Matrix4()).copy(body.matrix));
      PT.forEach(([o, par, p, r], i) => { const PM0 = W0.get(par), k = kOf(i); if (p && k > 0) { fn(i, p, r, vp, q4); wm.compose(vp, q4, sc.set(1, 1, 1)); iv.copy(PM0).invert().multiply(wm).decompose(ps, qs, sc); o.position.lerp(ps, k); o.quaternion.slerp(qs, k); } o.updateMatrix(); W0.set(o, (W0.get(o) || new THREE.Matrix4()).multiplyMatrices(PM0, o.matrix)); });
    }
    const lie = (i, p, r, op, oq) => { op.set(p[0], p[1], p[2]); oq.setFromEuler(eu.set(r[0], r[1], r[2])); };
    const round = (t, rad) => (i, p, r, op, oq) => { const a = -t * 9.5 + i * 2.4, h = [0.95, 1.15, 1.9, 1.35, 0.85, 1, 1.5, 0.6, 1.1, 0.7, 1.25, 0.45, 1.0, 0.75, 1.6][i], q = i < 2 ? 0.28 : rad * (0.5 + 0.34 * ((i * 0.618) % 1)); op.set(sin(a) * q, h + 0.12 * sin(t * 7 + i), cos(a) * q); oq.setFromEuler(eu.set(i < 2 ? 0.25 * sin(t * 9 + i) : 1.35 + 0.3 * sin(t * 8 + i), i < 2 ? a : a + 0.5, 0.2 * i % 1)); };
    const swirl = (t, k, rad) => { for (let i = 0; i < NO; i++) { const a = -(t * (1.3 + 0.9 * hsh(i) + 7 * k) + i * 2.4), r = lerp(0.52 + 0.3 * hsh(i + 3), rad * (0.55 + 0.42 * hsh(i + 3)), k), z = 0.035 + 0.035 * hsh(i + 9); m4.compose(vp.set(sin(a) * r, 0.25 + 1.9 * ((hsh(i + 5) + t * 0.06) % 1), cos(a) * r), q4.setFromEuler(eu.set(t * 3 + i, t * 2.3, i)), vs.set(z, z, z)); bits.setMatrixAt(i, m4); } bits.instanceMatrix.needsUpdate = true; };
    // act: { k: 'tiles' | 'slam' | 'whirl', w, s }
    function pose(a, act) {
      for (let i = 0; i < all.length; i++) { all[i].position.copy(at0[i]); } for (const A of arms) A.hand.rotation.set(0, 0, 0); body.rotation.set(0, 0, 0);
      const m = b.on ? b.m : c01(a.mv || 0), t = a.t || 0, w0 = b.on ? b.ph : a.walk || 0, s1 = sin(w0), fl = a.flinch || 0, still = 1 - m, k = act && act.k, w = act ? act.w : 0, s = act ? act.s : -1, fw = b.on && b.fw < 0 ? -1 : 1, sn = b.sk || 0, sd = b.seed;
      const ti = k === 'tiles', sl = k === 'slam', wh = k === 'whirl', up = sl ? (s < 0 ? seg(w, 0, 0.72) : 1 - seg(s, 0, 0.1)) : 0, dn = sl && s >= 0 ? seg(s, 0, 0.1) * (1 - seg(s, 0.6, 1.05)) : 0, qk = (sl || wh || ti) && s < 0 && w > 0.5 ? sin(t * 55) * 0.014 * w : 0;
      const bk = ti ? (s < 0 ? seg(w, 0.05, 0.7) : 1 - seg(s, 0, 0.1)) : 0, fo = ti && s >= 0 ? seg(s, 0, 0.11) * (1 - seg(s, 0.45, 0.8)) : 0, hug = wh ? (s < 0 ? seg(w, 0, 0.6) : 1) : 0;
      // (the wind has hold of it: it leans and is pulled upright again, one joint after the other)
      const ws = (q) => sin(t * 1.15 + sd + q) * 0.6 + sin(t * 2.7 + sd * 2 + q * 2) * 0.25, g = gait(w0, 0.6 * m * fw, 0.13, 0), hy = hy0 - 0.03 - 0.035 * m * Math.abs(cos(w0)) - 0.09 * dn - 0.13 * hug - 0.03 * up - 0.06 * fl;
      hips.position.set(0.03 * s1 * m, hy, 0); hips.rotation.set(0.02, 0.1 * s1 * m + 0.3 * fo - 0.2 * bk, 0.05 * s1 * m + 0.02 * ws(0) * still);
      spine.rotation.set(0.1 + 0.06 * m + 0.03 * ws(1) - 0.24 * up + 0.5 * dn + 0.34 * hug - 0.1 * bk + 0.22 * fo - 0.3 * fl + 0.3 * sn, -0.14 * s1 * m - 0.34 * up + 0.3 * dn + 0.5 * bk * -1 + 0.72 * fo + qk, 0.05 * ws(2) - 0.08 * s1 * m + 0.14 * up + qk + 0.1 * sn * sin(t * 4)); spine.position.y += 0.012 * ws(3);
      const ry = spine.rotation.y + hips.rotation.y, sc0 = sin(t * 0.7 + sd); head.rotation.set(-0.12 - 0.1 * up + 0.1 * dn + 0.12 * ws(4) * 0.4 + 0.5 * fl + 0.5 * sn, -ry * 0.85 + 0.45 * Math.sign(sc0) * Math.pow(Math.abs(sc0), 0.4) * still * (act ? 0 : 1), 0.12 * ws(5) + 0.1 * s1 * m + 3 * qk);
      step(L[0], P, hy, g[0] - 0.03 * still - 0.12 * dn - 0.05 * up, g[1], g[2] * 0.5, 0.05 - hips.rotation.z); step(L[1], P, hy, g[3] + 0.06 * still + 0.26 * dn + 0.1 * bk, g[4], g[5] * 0.5, 0.06 - hips.rotation.z);
      for (const A of arms) {
        const q = A.s;
        if (q < 0) { tg.set(-0.5, T - 0.05 - 0.72, 0.08 + 0.13 * s1 * m + 0.03 * ws(6)); pole.set(-0.6, -0.2, -1); if (up) { to.set(-0.34, T + 0.6, -0.22); tg.lerp(to, up); pole.set(-1, 0.1, 0.2); } if (dn) { to.set(-0.12, T * 0.32, 0.72); tg.lerp(to, dn); } if (bk) { to.set(-0.52, T * 0.25, 0.3); tg.lerp(to, bk); } }
        else { tg.set(0.5, T - 0.05 - 0.6, 0.2 - 0.14 * s1 * m + 0.03 * ws(7)); pole.set(0.7, -0.3, -1); if (bk) { to.set(0.72, T * 1.06, -0.42); tg.lerp(to, bk); } if (fo) { to.set(-0.18, T * 0.72, 0.66); tg.lerp(to, fo); } if (up) { to.set(0.52, T * 0.6, 0.4); tg.lerp(to, up); } }
        if (hug) { to.set(q * 0.2, T * (q < 0 ? 0.35 : 0.6), 0.4); tg.lerp(to, hug); } if (fl) { tg.x += q * 0.16 * fl; tg.y += 0.1 * fl; } reach(A, P, tg.x, tg.y, tg.z, pole, null, q < 0 ? 0 : 0.3 - 0.8 * bk + 0.5 * fo);
      }
      held.visible = !(ti && s > 0.06 && s < 0.85); let kw = 0;
      if (wh) { const sp = s < 0 ? 0 : seg(s, 0, 0.15) * (1 - seg(s, 0.66, 1.05)); kw = sp; if (sp > 0) { apart(round(Math.max(0, s), WHR), (i) => c01(sp * 1.25 - 0.016 * i) ); } else if (s < 0) for (const A of arms) { A.sh.position.x += A.s * 0.05 * w * sin(t * 40); A.el.position.y += 0.03 * w * sin(t * 47 + A.s); } }
      if (sn > 0.02) apart((i, p, r, op, oq) => { lie(i, p, r, op, oq); }, () => 0.06 * sn);
      swirl(t, wh && s < 0 ? 0.25 * seg(w, 0.2, 1) : kw, WHR); b.fk2 = kw;
    }
    // (a piece is let go of after the next above it has lost its hold: from the feet up; lands, and hops once)
    const heap = (T1) => { const k = (i) => Math.pow(c01((T1 - 0.02 * ((i * 7) % 15)) / 0.42), 1.9); apart((i, p, r, op, oq) => { lie(i, p, r, op, oq); const u = T1 - 0.42 - 0.02 * ((i * 7) % 15); if (u > 0 && u < 0.26) op.y += 0.1 * sin(PI * u / 0.26) * (0.4 + hsh(i)); }, k); };
    let D0 = null;
    function die(T1) { if (!D0) D0 = hold(all); back(all, D0); heap(T1); for (let i = 0; i < NO; i++) { const a = i * 2.4, r = 0.5 + 0.8 * hsh(i + 3) * c01(T1 * 2.5), y = Math.max(0.03, 0.4 + 1.2 * hsh(i + 5) - 4.5 * T1 * T1), z = 0.035 + 0.035 * hsh(i + 9); m4.compose(vp.set(sin(a) * r, y, cos(a) * r), q4.setFromEuler(eu.set(y > 0.04 ? T1 * 7 : 0.1, i, 0)), vs.set(z, z, z)); bits.setMatrixAt(i, m4); } bits.instanceMatrix.needsUpdate = true; }
    const model = {
      J, h: 2.2, r: 0.5, fa: { vy: 0, blood: 0x8a7a66 }, nw: b, held, bulb: M.eye, core: { r: 0.2, o: V(0, hy0 + 0.3, 0) },
      hits: [{ n: head, r: 0.17, part: 'head', o: V(0, 0.25, 0.06) }, { n: spine, r: 0.3, part: 'body', o: V(0, T * 0.5, 0), mid: true }, { n: hips, r: 0.2, part: 'body', o: V(0, 0, 0.02) }].concat(L.map((l) => ({ n: l.kn, r: 0.12, part: 'body', o: V(0, -0.12, 0) })), arms.map((A) => ({ n: A.el, r: 0.11, part: 'body', o: V(0, -0.12, 0) }))),
      orn: { head, back: spine, backZ: [-0.25, -0.25], backY: T * 0.6 }, mats: [mats.stone, mats.wool, mats.wire, mats.glass],
      animate(a) {
        const dt = clock(ck, a.t || 0), w = winding(b, a, dt); last = a; D0 = null; pose(a, w > 0 ? { k: 'whirl', w, s: -1 } : null);
        // put together out of a heap on the floor (the ground itself does not give it up: what enemies.js sinks it by is taken back)
        if (b.rise < 1) { apart(lie, (i) => 1 - seg(b.rise, 0.05 + 0.028 * (PT.length - i), 0.5 + 0.028 * (PT.length - i))); root.position.y = 0; }
      },
      strike(k, q) { layOver(all, q, () => pose(last, { k, w: q.w, s: q.k })); },
      die(e) { root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); die(e.deathT); }, down(k) { if (k > 0.002) die(k * 1.1); },
    };
    return model;
  };

  // ---------------------------------------------------------------- the sounds (made of audio.js's pieces)
  const mk = (pos, dur, vol, fn) => { if (G.sfx && G.sfx.make) G.sfx.make(pos, dur, vol, fn); };
  const SD = MV.S, camD = (p) => p.distanceTo(G.camera.position), _w = V(), FX = () => G.fx;
  // knock: wood on wood; clank: pipe and iron sheet; tick: fired clay; flap: a sheet of cloth filling; gust: the wind in it
  const knock = (k, t, f, g) => { k.tn({ t, type: 'triangle', f0: f, f1: f * 0.82, g: g * 0.8, a: 0.0008, d: 0.06 }); k.tn({ t, type: 'sine', f0: f * 2.4, f1: f * 2.2, g: g * 0.3, a: 0.0006, d: 0.03 }); k.nz({ t, buf: 'pink', f: [['bandpass', f * 4, 2]], g: g * 0.6, a: 0.0005, d: 0.02 }); };
  const clank = (k, t, f, g) => { for (const [m, q] of [[1, 1], [1.58, 0.6], [2.43, 0.5], [3.9, 0.25]]) k.tn({ t, type: 'sine', f0: f * m, f1: f * m * 0.99, g: g * 0.26 * q, a: 0.0006, d: 0.22 / m + 0.03 }); k.nz({ t, f: [['bandpass', f * 5, 1.5]], g: g * 0.5, a: 0.0005, d: 0.025 }); };
  const tick = (k, t, f, g) => { k.tn({ t, type: 'sine', f0: f, f1: f * 0.96, g: g * 0.5, a: 0.0005, d: 0.035 }); k.tn({ t, type: 'sine', f0: f * 1.71, f1: f * 1.66, g: g * 0.3, a: 0.0005, d: 0.02 }); k.nz({ t, f: [['bandpass', f * 1.6, 1.4]], g: g * 0.7, a: 0.0004, d: 0.016 }); };
  const flapS = (k, t, g, d) => { k.nz({ t, buf: 'brown', f: [['lowpass', 620, 0.8, 200, d]], g, a: d * 0.2, d }); k.nz({ t: t + d * 0.1, buf: 'pink', f: [['bandpass', 1300, 0.9, 500, d]], g: g * 0.4, a: d * 0.15, d: d * 0.7 }); };
  const gust = (k, t, d, g, f0, f1) => k.nz({ t, buf: 'pink', f: [['bandpass', f0, 1, f1, d * 0.6]], g, a: d * 0.3, d });
  const rattle = (k, t, d, n, g) => { for (let i = 0; i < n; i++) { const u = t + d * Math.pow(i / n, 0.8) * (0.9 + 0.2 * Math.random()), r = Math.random(); if (r < 0.45) knock(k, u, k.vr(260, 0.35), g * (0.5 + 0.5 * Math.random())); else if (r < 0.72) tick(k, u, k.vr(1500, 0.3), g * 0.8); else clank(k, u, k.vr(520, 0.3), g * 0.55); } };
  SD.nwBank = (pos) => mk(pos, 0.9, 0.8, (k) => { flapS(k, k.t, 0.8, 0.22); flapS(k, k.t + 0.3, 1, 0.26); gust(k, k.t + 0.3, 0.55, 0.5, 400, 1500); });
  SD.nwGlide = (pos) => mk(pos, 1, 1, (k) => { gust(k, k.t, 0.85, 1, 500, 2100); for (let i = 0; i < 9; i++) k.nz({ t: k.t + 0.06 + i * 0.07, buf: 'pink', f: [['bandpass', k.vr(900, 0.2), 1.4]], g: 0.3, a: 0.004, d: 0.035 }); });
  SD.nwLand = (pos) => mk(pos, 0.7, 0.9, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 380]], g: 1, a: 0.002, d: 0.12 }); k.nz({ t: k.t + 0.02, buf: 'pink', f: [['bandpass', 1500, 1, 500, 0.3]], g: 0.6, a: 0.02, d: 0.32 }); clank(k, k.t + 0.13, 760, 0.7); flapS(k, k.t + 0.1, 0.7, 0.3); });
  SD.nwDraw = (pos) => mk(pos, 0.6, 0.6, (k) => { flapS(k, k.t, 0.8, 0.24); clank(k, k.t + 0.3, 980, 0.2); });
  SD.nwThrow = (pos) => mk(pos, 0.5, 0.9, (k) => { gust(k, k.t, 0.26, 1, 600, 2400); k.nz({ t: k.t + 0.05, f: [['bandpass', 3200, 5, 1900, 0.25]], g: 0.3, a: 0.03, d: 0.25 }); });
  SD.nwStick = (pos) => mk(pos, 0.9, 1, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 500]], g: 1, a: 0.001, d: 0.09 }); clank(k, k.t, 610, 1); for (let i = 0; i < 12; i++) k.tn({ t: k.t + 0.03 + i * 0.032, type: 'triangle', f0: 190, f1: 180, g: 0.3 * (1 - i / 12), a: 0.002, d: 0.022 }); });
  SD.nwSpread = (pos) => mk(pos, 0.8, 0.85, (k) => { flapS(k, k.t, 1, 0.34); gust(k, k.t + 0.25, 0.4, 0.5, 300, 900); });
  SD.nwFlap = (pos) => mk(pos, 0.9, 1, (k) => { flapS(k, k.t, 1, 0.3); flapS(k, k.t + 0.03, 1, 0.2); gust(k, k.t, 0.55, 1, 900, 320); });
  SD.nwBeat = (pos, v) => mk(pos, 0.4, 0.3 * v, (k) => flapS(k, k.t, 1, 0.24));
  SD.nwStep = (pos, v, l) => mk(pos, 0.3, 0.5 * v, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 360]], g: 1, a: 0.0015, d: 0.08 }); if (l) tick(k, k.t, k.vr(900, 0.1), 0.6); else knock(k, k.t, k.vr(210, 0.1), 0.6); if (Math.random() < 0.6) rattle(k, k.t + 0.04, 0.1, 2, 0.3); });
  SD.nwReach = (pos) => mk(pos, 0.9, 0.75, (k) => { rattle(k, k.t, 0.3, 5, 0.5); for (let i = 0; i < 3; i++) tick(k, k.t + 0.38 + i * 0.07, k.vr(1700, 0.1), 0.7); });
  SD.nwTiles = (pos) => mk(pos, 0.5, 0.9, (k) => { gust(k, k.t, 0.25, 1, 400, 1700); rattle(k, k.t, 0.1, 3, 0.5); });
  SD.nwBreak = (pos) => mk(pos, 0.5, 0.85, (k) => { for (let i = 0; i < 9; i++) tick(k, k.t + 0.16 * Math.pow(i / 9, 1.5), k.vr(1400, 0.4), 0.9 * Math.pow(0.88, i)); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 1500, 0.8]], g: 0.7, a: 0.0008, d: 0.05 }); });
  SD.nwHeave = (pos) => mk(pos, 0.9, 0.9, (k) => { for (let i = 0; i < 24; i++) k.nz({ t: k.t + i * 0.02, f: [['bandpass', 420 + i * 16, 14]], g: 0.7, a: 0.001, d: 0.014 }); rattle(k, k.t + 0.3, 0.25, 4, 0.5); });
  SD.nwSlam = (pos) => mk(pos, 0.9, 1, (k) => { k.nz({ t: k.t + 0.04, buf: 'brown', f: [['lowpass', 420]], g: 1, a: 0.001, d: 0.2 }); k.tn({ t: k.t + 0.04, f0: 90, f1: 40, g: 0.8, a: 0.001, d: 0.16 }); knock(k, k.t + 0.04, 170, 1); rattle(k, k.t + 0.08, 0.3, 7, 0.6); });
  SD.nwShake = (pos) => mk(pos, 1.3, 0.9, (k) => { rattle(k, k.t, 1.1, 20, 0.5); gust(k, k.t + 0.3, 0.9, 0.7, 250, 1100); });
  SD.nwWhirl = (pos) => mk(pos, 1.3, 1, (k) => { gust(k, k.t, 1, 1, 380, 900); gust(k, k.t + 0.15, 0.7, 0.7, 1200, 500); rattle(k, k.t, 0.9, 16, 0.7); });
  const callR = (pos, v, p) => mk(pos, 0.7, 0.55 * v, (k) => { const f = 300 * p; k.tn({ t: k.t, type: 'sawtooth', lp: 900, f0: f, f1: f * 1.5, g: 0.5, a: 0.05, d: 0.2 }); k.tn({ t: k.t + 0.2, type: 'sawtooth', lp: 1000, f0: f * 1.5, f1: f * 1.15, g: 0.5, a: 0.02, d: 0.3 }); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 900, 1.2]], g: 0.25, a: 0.05, d: 0.4 }); });
  const callD = (pos, v) => mk(pos, 0.9, 0.6 * v, (k) => { for (let i = 0; i < 16; i++) k.nz({ t: k.t + i * 0.026, f: [['bandpass', k.vr(340 + 14 * i, 0.08), 12]], g: 0.8 * sin(PI * (i + 1) / 17), a: 0.001, d: 0.016 }); rattle(k, k.t + 0.25, 0.4, 7, 0.5); });
  if (G.sfx && G.sfx.monster) {
    const mon0 = G.sfx.monster, die0 = G.sfx.monsterDie;
    G.sfx.monster = function (pos, kind, pitch, vol) { if (kind === 'windrider') return callR(pos, vol || 1, pitch || 1); if (kind === 'scrapdoll') return callD(pos, vol || 1); return mon0.apply(this, arguments); };
    G.sfx.monsterDie = function (pos, kind, pitch) { if (kind === 'windrider') return callR(pos, 1, 0.7); if (kind === 'scrapdoll') return mk(pos, 1.2, 1, (k) => { k.nz({ t: k.t + 0.25, buf: 'brown', f: [['lowpass', 400]], g: 1, a: 0.01, d: 0.25 }); rattle(k, k.t, 0.9, 24, 0.9); }); return die0.apply(this, arguments); };
  }

  // ---------------------------------------------------------------- what their blows show
  const DUST = 0x9a8a70, paintM = () => gk('nw_paintm', () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })), chipM = () => gk('nw_chipm', () => new THREE.MeshStandardMaterial({ color: 0x5a6068, roughness: 0.9 })), woodM = () => gk('nw_woodm', () => new THREE.MeshStandardMaterial({ color: 0x8a6a42, roughness: 0.9 }));
  const SHOWN = [], pool = (n, make) => { const L = []; let i = 0; return () => { let s = L.find((o) => !o.on); if (!s && L.length < n) { s = make(); L.push(s); SHOWN.push(s); } if (!s) s = L[i++ % n]; s.id = (s.id || 0) + 1; s.on = true; s.g.visible = true; if (s.g.parent !== G.scene) G.scene.add(s.g); return s; }; };
  const run = (s, T, fn) => { const id = s.id; let t = 0; const off = () => { if (s.id === id) { s.on = false; s.g.visible = false; } }; fn(0, 0); MV.goOn(T, (dt) => { if (s.id !== id) return; t += dt; if (t >= T - 0.034) return off(); fn(t, dt); }); };
  const clear0 = E.clear; E.clear = function () { const r = clear0.apply(this, arguments); for (const s of SHOWN) { s.on = false; s.g.visible = false; } return r; };
  // the spear in the air, and where it stays standing; p: the hand, d: the way, L: how far its point goes
  const SPV = 28, TIP = 1.38, spearP = pool(4, () => { const g = new THREE.Group(), m = new THREE.Mesh(gk('nw_spear1', () => { const q = spearGeo(); q.translate(-0.02, PW.gripY, 0); return q; }), paintM()); m.castShadow = true; m.frustumCulled = false; g.add(m); return { g, m }; });
  MV.V.nwSpear = (p, d, L, wall, v) => {
    const s = spearP(), sp = v || SPV, far = Math.max(0.05, L - TIP + 0.22), T1 = far / sp; let hit = false; s.g.position.copy(p); s.g.lookAt(_w.copy(p).add(d)); s.g.scale.setScalar(1);
    /* (2: into the open air, gone by the end of its way) */ run(s, wall === 2 ? T1 : T1 + 2, (t) => { const u = Math.min(far, sp * t), a = t - T1; s.g.position.copy(p).addScaledVector(d, u); s.m.rotation.z = Math.min(t, T1) * 9; s.m.rotation.x = a > 0 ? 0.06 * sin(a * 52) * Math.exp(-a * 7) : 0; s.g.scale.setScalar(wall === 2 ? Math.max(0.01, Math.min(1, -a * 8)) : a > 1.6 ? Math.max(0.01, 1 - (a - 1.6) * 3) : 1); if (!hit && a >= 0 && wall !== 2) { hit = true; const q = p.clone().addScaledVector(d, L - 0.05); SD.nwStick(q); FX().dust(q, V(0, 0.6, 0), DUST, wall ? 4 : 8); FX().sparks(q, null, 6, 0xffd8a0, 3); FX().debris(q, chipM(), 4, 0.03, 2.4); } });
  };
  // three tiles, spinning flat; each breaks at the end of its own way
  const TLV = 17, tileP = pool(4, () => { const g = new THREE.Group(), L = [0, 1, 2].map((i) => { const m = new THREE.Mesh(gk('nw_tile' + (i === 1 ? 1 : 0), () => tileG(i === 1 ? TERRA : KAWARA, i * 5 + 1)), paintM()); m.castShadow = true; m.frustumCulled = false; g.add(m); return m; }); return { g, L }; });
  MV.V.nwTiles = (p, ds, Ls) => { const s = tileP(); s.p = p.clone(); s.Ls = Ls.slice(); s.out = [0, 0, 0]; run(s, Math.max(...Ls) / TLV + 0.25, (t) => { s.L.forEach((m, i) => { const u = TLV * t; if (s.out[i]) return; if (u >= s.Ls[i]) { s.out[i] = 1; m.visible = false; const q = p.clone().addScaledVector(ds[i], Math.max(0, s.Ls[i] - 0.08)); FX().debris(q, chipM(), 7, 0.045, 3.2); FX().dust(q, V(0, 0.3, 0), 0x8a8680, 3); SD.nwBreak(q); return; } m.visible = true; m.position.copy(p).addScaledVector(ds[i], u); m.rotation.set(PI / 2 + 0.2 * sin(t * 9 + i), 0, t * 21 + i * 2, 'YXZ'); }); }); };
  MV.V.nwTileHit = (p, i, L) => { for (const s of SHOWN) if (s.on && s.Ls && s.p.distanceToSquared(p) < 0.05) s.Ls[i] = Math.min(s.Ls[i], L); };
  // the beat of the wings, going out over the floor
  MV.V.nwGust = (p, yaw, r, half) => { for (let i = 0; i < 14; i++) { const a = yaw + (i / 13 - 0.5) * 2 * half, d = V(sin(a), 0, cos(a)); FX().dust(V(p.x + d.x * (0.7 + 0.5 * (i % 3)), p.y + 0.12 + 0.3 * (i % 2), p.z + d.z * (0.7 + 0.5 * (i % 3))), V(d.x * r * 2.1, 0.5, d.z * r * 2.1), DUST, 2); } };
  MV.V.nwPound = (a, b) => { for (let i = 0; i < 5; i++) { const q = V().lerpVectors(a, b, 0.35 + 0.15 * i); FX().dust(q, V(0, 0.7, 0), DUST, 3); } const q = V().lerpVectors(a, b, 0.8); q.y += 0.1; FX().debris(q, woodM(), 8, 0.05, 3.4); if (G.player.pos.distanceTo(b) < 8) MV.shake(0.18); };
  MV.V.nwWhirl = (p, r) => { for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, x = sin(a), z = cos(a); FX().dust(V(p.x + x * r * 0.8, p.y + 0.15, p.z + z * r * 0.8), V(-z * 4, 1, x * 4), DUST, 2); } FX().debris(V(p.x, p.y + 0.8, p.z), chipM(), 8, 0.04, 4); if (G.player.pos.distanceTo(p) < 8) MV.shake(0.16); };

  // ---------------------------------------------------------------- their blows
  const act = (id) => (e, J, q) => { const f = e.model.strike; if (f) f(id, q); }, along = (t, p, f) => (t.x - p.x) * f.x + (t.z - p.z) * f.z, off = (t, p, f) => Math.abs((t.x - p.x) * f.z - (t.z - p.z) * f.x), yawOf = (f) => Math.atan2(f.x, f.z);
  // (brought down to the height y for the frame: see nffoes_library.js. Its own height is given back once no blow holds it: EP.animate)
  const sink = (e, A, y) => { A.low = y; e.alt = y - G.player.pos.y; e.climb = 0; e._nsunk = true; }, STILL = { x: 0, z: 0, speed: 0, fly: true };
  const clearBody = (p, d, L, r) => { let l = L; const s = V(d.z, 0, -d.x); if (s.lengthSq() < 1e-4) s.set(1, 0, 0); s.normalize(); const u = V().crossVectors(s, d).normalize(); for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -0.6]]) l = Math.min(l, E.clearTo(p.clone().addScaledVector(s, a * r).addScaledVector(u, b * r), d, L, 1e-6)); return l; };
  const turnTo = (e, yaw, dt, k) => { e.yaw += U.wrapAngle(yaw - e.yaw) * Math.min(1, dt * (k || 10)); };
  // a mark along the floor, no lower than the highest floor under it
  const lane = (A, p, f, L, w, dur) => { let y = p.y; for (let s = 1; s <= L; s += 1) { const h = H.floor(p.x + f.x * s, p.y + 0.5, p.z + f.z * s); if (h != null && h > y) y = Math.min(h, p.y + 0.4); } const a = V(p.x, y, p.z); return H.lane(A, a, a.clone().addScaledVector(f, L), w, dur, WARN); };

  // glide: round in the air to face you, the spear brought before him; down in a slant on to the floor some way off, and along it, through
  // where you stand and past; he comes down on one knee and stays there (GL.rest). Only ever to where there is floor to come down on
  const GL = { wind: 1.05, v: 19, up: 3.4, low: 0.42, hw: 0.6, back: 3.2, over: 4, rest: 1.5, min: 5.5, max: 19, h: 1.9 };
  const glideWay = (e, t, toT, d) => {
    const y = H.floor(t.pos.x, t.pos.y, t.pos.z); if (y == null || t.pos.y - y > 1.8 || !H.walk(t.pos.x, t.pos.z, y)) return null; const c = V(t.pos.x, y, t.pos.z), f = H.flat(toT.x, toT.z), bk = H.run(c, f.clone().negate(), 9), ov = H.run(c, f, GL.over + 0.5) - 0.5;
    if (bk < 1.5) return null; const p = V(e.pos.x, y + GL.up, e.pos.z), b = c.clone().addScaledVector(f, -Math.min(bk, GL.back)); b.y = y + GL.low; const q = V(p.x, p.y + 0.5, p.z), v = V(b.x - p.x, b.y - p.y, b.z - p.z), l = v.length(); if (Math.hypot(v.x, v.z) < 2 || clearBody(q, v.divideScalar(l), l, 0.35) < l - 0.3) return null;
    // (from where on the slant he is low enough to run anyone through)
    const s0 = Math.min(bk, GL.back) + Math.hypot(b.x - p.x, b.z - p.z) * (GL.h - GL.low) / (GL.up - GL.low); return { c, f, b, a: c.clone().addScaledVector(f, -Math.min(bk, s0)), z: c.clone().addScaledVector(f, Math.max(0, ov)), y };
  };
  const glide = {
    id: 'glide', k: 'n', lockYaw: true,
    can: (e, t, toT, d) => (d > GL.min && d < GL.max && glideWay(e, t, toT, d) ? GL.wind : null),
    begin(e, A, t, toT, d) { const w = glideWay(e, t, toT, d); if (!w) { A.bad = true; return; } Object.assign(A, { c: w.c, f: w.f, b: w.b, a: w.a, z: w.z, y: w.y, yaw: yawOf(w.f), Lz: along(w.z, w.a, w.f) }); lane(A, A.a, A.f, A.Lz, GL.hw * 2, A.wind + e.pos.distanceTo(A.z) / GL.v); MV.sound('nwBank', e.centerPos()); G.sfx.monster(e.pos, 'windrider', e.def.pitch, 1); },
    update(e, A, dt, tgt) {
      if (A.bad) { MV.end(e, 0.4); return STILL; } turnTo(e, A.yaw, dt, A.on ? 20 : 8);
      if (!A.on) { sink(e, A, A.y + GL.up); return STILL; }
      if (!A.gone) { A.gone = true; A.p = e.pos.clone(); const v = A.b.clone().sub(A.p); A.l1 = Math.max(0.01, v.length()); A.d1 = v.divideScalar(A.l1); const fr = clearBody(V(A.p.x, A.p.y + 0.5, A.p.z), A.d1, A.l1, 0.3); A.L2 = along(A.z, A.b, A.f); A.L = A.l1 + A.L2; if (fr < A.l1 - 0.35) { A.L = Math.max(0, fr - 1.1); A.short = true; MV.wipe(A.marks, true); } else { const f2 = clearBody(V(A.b.x, A.b.y + 0.5, A.b.z), A.f, A.L2, 0.3); if (f2 < A.L2) A.L = A.l1 + Math.max(0, f2 - 1.1); } A.u = 0; MV.sound('nwGlide', e.pos.clone()); }
      if (!A.hit) {
        // (the last of it he brakes)
        const left = A.L - A.u, v = GL.v * (left < 2.4 ? 0.35 + 0.65 * left / 2.4 : 1), u = Math.min(A.L, A.u + v * dt), at = e.pos.clone(), n = u - A.u; A.u = u; if (u < A.l1) { e.pos.x += A.d1.x * n; e.pos.z += A.d1.z * n; e.pos.y = A.p.y + A.d1.y * u; } else { e.pos.x += A.f.x * n; e.pos.z += A.f.z * n; e.pos.y = A.b.y; } sink(e, A, e.pos.y);
        if (!A.short) { const s1 = along(e.pos, A.a, A.f), s0 = along(at, A.a, A.f); MV.each(tgt, (t) => { const q = along(t.pos, A.a, A.f), y = t.pos.y - e.pos.y; if (q > -0.1 && q < A.Lz + 0.2 && q > s0 - 0.5 && q < s1 + 1.3 && off(t.pos, A.a, A.f) < GL.hw + 0.2 && y > -GL.h && y < 1.2 && E.open(V(e.pos.x, e.pos.y + 0.5, e.pos.z), t) && MV.once(A, t)) H.hit(e, t, 1.25, { src: 'melee', dir: A.f, knock: 6, shake: 0.5 }); }); }
        if (u >= A.L - 0.01 || A.s > A.L / GL.v + 0.8) { A.hit = A.s + 1e-4; const y = H.floor(e.pos.x, e.pos.y, e.pos.z); A.land = y != null && e.pos.y - y < 0.9; A.g = y; }
        return STILL;
      }
      MV.wipe(A.marks, true); if (A.land && A.s - A.hit < GL.rest + 0.2) { sink(e, A, A.g + 0.36); e.vel.x = e.vel.z = 0; return STILL; }
      A.low = undefined; MV.end(e); return STILL;
    },
    pose: act('glide'),
    fx(e, q) { if (q.ph && q.k < 1.2 && e.model.nw.landT === undefined && e.model.nw.gap < 1.3 && Math.random() < q.dt * 40) FX().dust(V(e.pos.x, e.pos.y - e.model.nw.gap + 0.08, e.pos.z), V(0, 0.5, 0), DUST, 1); },
  };
  // throw: both wings back, and the spear at the place where you stand; he draws another from his back
  // (one who stays up in the air, H over the floor or out over nothing: at the body itself, where it will be if it goes on as it did when the spear left the hand, and on past it to whatever is behind. No mark: his arm and the spear are to be seen)
  const TH = { wind: 0.95, r: 1.15, min: 0, max: 20, H: 3.5, past: 32, air: 0.8, v: 18 };
  const highUp = (t) => { const y = H.floor(t.pos.x, t.pos.y, t.pos.z), u = t.pos.y > -1 && !(t.updraft && t.updraft.on); return u && (y == null || t.pos.y - y > TH.H); }, chest = (t) => V(t.pos.x, t.pos.y + 1, t.pos.z);
  const thro = {
    id: 'throw', k: 'n', w: 7, lockYaw: true, away: (A) => !!A.gone,
    can(e, t, toT, d) { if (d < TH.min || d > TH.max || (e._nwT || 0) > G.game.time) return null; if (highUp(t)) { const a = V(e.pos.x, e.pos.y + 1.35, e.pos.z), v = chest(t).sub(a), l = v.length() || 1; return l < TH.max && E.clearTo(a, v.divideScalar(l), l, 1e-6) > l - 0.5 ? TH.wind : null; } const y = H.floor(t.pos.x, t.pos.y, t.pos.z); if (y == null || t.pos.y - y > 1.8) return null; const a = V(e.pos.x, e.pos.y + 1.5, e.pos.z), v = V(t.pos.x - a.x, y + 0.1 - a.y, t.pos.z - a.z), l = v.length(); return E.clearTo(a, v.divideScalar(l), l, 1e-6) > l - 0.5 ? TH.wind : null; },
    begin(e, A, t, toT, d) { if (highUp(t)) { e._nwT = G.game.time + R(3.5, 5.5); A.air = true; A.c = chest(t); MV.sound('nwDraw', e.centerPos()); return; } e._nwT = G.game.time + R(6.5, 10); A.c = H.onFloor(t.pos); A.fl = Math.hypot(d, e.pos.y - A.c.y) / SPV; H.ring(A, A.c, TH.r, A.wind + A.fl, WARN); MV.sound('nwDraw', e.centerPos()); },
    update(e, A, dt, tgt) {
      if (A.air && !A.gone) { A.c = chest(tgt); if (A.on && G.Air && tgt.isPlayer) A.c = G.Air.lead(Math.max(G.Air.HOLD, A.c.distanceTo(e.pos) / TH.v), 1, tgt); }
      if (!A.gone || e.attackState === A) turnTo(e, Math.atan2(A.c.x - e.pos.x, A.c.z - e.pos.z), dt); if (!A.on) return STILL;
      if (A.air) {
        if (!A.gone) { A.gone = true; A.s0 = A.s; A.u = 0; A.p = V(e.pos.x + sin(e.yaw) * 0.5, e.pos.y + 1.35, e.pos.z + cos(e.yaw) * 0.5); A.d = A.c.clone().sub(A.p); A.L = A.d.length() || 1; A.d.divideScalar(A.L); const far = A.L + TH.past; A.L = H.reach(A.p, A.d, far, 1e-6); MV.show('nwSpear', A.p, A.d, A.L, A.L < far - 0.1 ? 1 : 2, TH.v); MV.sound('nwThrow', A.p.clone()); }
        const u = Math.min(A.L, TH.v * (A.s - A.s0)); if (!A.over) MV.each(tgt, (t) => { const q = chest(t).sub(A.p), al = q.dot(A.d), n = Math.max(A.u - 0.4, Math.min(u + 0.4, al)); if (!A.over && q.addScaledVector(A.d, -n).length() < TH.air && E.openAt(A.p.clone().addScaledVector(A.d, Math.max(0, n)), t) && MV.once(A, t)) { A.over = true; H.hit(e, t, 1.0, { src: 'ranged', dir: A.d, knock: 3, shake: 0.35 }); } });
        A.u = u; if (A.s - A.s0 > 1.3) MV.end(e); return STILL;
      }
      if (!A.gone) { A.gone = true; A.p = V(e.pos.x + sin(e.yaw) * 0.5, e.pos.y + 1.35, e.pos.z + cos(e.yaw) * 0.5); const v = A.c.clone().sub(A.p); A.l = v.length(); A.d = v.divideScalar(A.l); A.L = Math.min(A.l, H.reach(A.p, A.d, A.l, 1e-6)); A.wall = A.L < A.l - 1.3; A.q = A.p.clone().addScaledVector(A.d, A.L).setY(A.c.y); A.t1 = A.s + Math.max(0, A.L - TIP) / SPV; MV.show('nwSpear', A.p, A.d, A.L, A.wall); MV.sound('nwThrow', A.p.clone()); if (A.wall) MV.wipe(A.marks, true); }
      if (!A.over && A.s >= A.t1) { A.over = true; if (!A.wall) MV.each(tgt, (t) => { if (H.inRing(t, A.c, TH.r - 0.1, 1.5) && E.openAt(A.q, t) && MV.once(A, t)) H.hit(e, t, 1.0, { src: 'aoe', from: A.c, knock: 3, shake: 0.35 }); }); MV.wipe(A.marks, true); }
      if (A.s > 1.05 && A.over) MV.end(e); return STILL;
    },
    pose: act('throw'),
  };
  // flap: low over whoever has come near, both wings high; and down. A push more than a wound
  const FL = { wind: 0.8, r: 4.2, half: 0.62, max: 3.7 };
  const flap = {
    id: 'flap', k: 'n', w: 9, lockYaw: true,
    can(e, t, toT, d) { if (d > FL.max || Math.abs(toT.y) > 5.5) return null; const y = H.floor(t.pos.x, t.pos.y, t.pos.z), h = H.floor(e.pos.x, t.pos.y, e.pos.z); return y != null && h != null && Math.abs(y - h) < 0.7 && t.pos.y - y < 1.8 ? FL.wind : null; },
    begin(e, A, t, toT) { A.p = V(e.pos.x, H.floor(e.pos.x, t.pos.y, e.pos.z), e.pos.z); A.f = H.flat(toT.x, toT.z); A.yaw = yawOf(A.f); H.fan(A, A.p, A.yaw, FL.r, FL.half, A.wind + 0.06, WARN); MV.sound('nwSpread', e.centerPos()); },
    update(e, A, dt, tgt) {
      turnTo(e, A.yaw, dt, 14); if (A.s < 0.5 || !A.on) { sink(e, A, A.p.y + 0.95); e.vel.x = e.vel.z = 0; } else A.low = undefined; if (!A.on) return STILL;
      if (!A.gone) { A.gone = true; MV.show('nwGust', A.p, A.yaw, FL.r, FL.half); MV.sound('nwFlap', e.centerPos()); }
      if (A.s > 0.03 && A.s < 0.16) MV.each(tgt, (t) => { if (H.inFan(t, A.p, A.yaw, FL.r - 0.2, FL.half, 2) && E.openAt(A.p, t) && MV.once(A, t)) H.hit(e, t, 0.7, { src: 'aoe', dir: A.f, knock: 11, up: 3, shake: 0.3 }); });
      if (A.s > 0.8) MV.end(e); return STILL;
    },
    pose: act('flap'),
  };
  MV.set('ff_windrider', [glide, thro, flap]);

  // tiles: three at once off the left hand, flat and level, one at you and one to either side; each breaks on whoever or whatever it meets first
  const TI = { wind: 0.85, L: 13, hw: 0.3, h: 1.0, sp: 0.235, min: 3 };
  const tiles = {
    id: 'tiles', k: 'n', lockYaw: true, away: (A) => !!A.gone,
    can(e, t, toT, d) { if ((e._nwT || 0) > G.game.time || d < TI.min || d > TI.L - 1 || Math.abs(toT.y) > 0.9) return null; const a = V(e.pos.x, e.pos.y + TI.h, e.pos.z); return E.clearTo(a, H.flat(toT.x, toT.z), d, 1e-6) > d - 0.5 ? TI.wind : null; },
    begin(e, A, t, toT) { e._nwT = G.game.time + R(3.5, 5.5); A.f = H.flat(toT.x, toT.z); A.yaw = yawOf(A.f); A.g = H.onFloor(e.pos); A.p = V(A.g.x, A.g.y + TI.h, A.g.z); A.ds = [0, 1, -1].map((i) => H.turn(A.f, i * TI.sp)); A.Ls = A.ds.map((d) => H.reach(A.p, d, TI.L, 1e-6)); A.ds.forEach((d, i) => { if (A.Ls[i] > 0.9) lane(A, A.g.clone().addScaledVector(d, 0.5), d, A.Ls[i] - 0.5, TI.hw * 2, A.wind + A.Ls[i] / TLV); }); MV.sound('nwReach', e.centerPos()); },
    update(e, A, dt, tgt) {
      if (!A.gone || e.attackState === A) turnTo(e, A.yaw, dt, 14); if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; A.t0 = A.s; A.Ls = A.ds.map((d, i) => Math.min(A.Ls[i], H.reach(A.p, d, TI.L, 1e-6))); A.out = [0, 0, 0]; A.u = 0; MV.show('nwTiles', A.p, A.ds, A.Ls); MV.sound('nwTiles', A.p.clone()); }
      const u = TLV * (A.s - A.t0), u0 = A.u; A.u = u; if (A.out.some((x) => !x)) A.ds.forEach((d, i) => { if (A.out[i]) return; MV.each(tgt, (t) => { if (A.out[i]) return; const s = along(t.pos, A.p, d), y = A.p.y - t.pos.y; if (s > u0 - 0.3 && s <= u + 0.25 && s < A.Ls[i] + 0.1 && off(t.pos, A.p, d) < TI.hw + 0.25 && y > -0.1 && y < (H.under(t) ? 1.1 : 1.8) && E.openAt(A.g, t) && MV.once(A, t)) { A.out[i] = 1; H.hit(e, t, 0.9, { src: 'aoe', dir: d, knock: 3, shake: 0.35 }); MV.show('nwTileHit', A.p, i, Math.max(0.2, s - 0.25)); } }); if (u >= A.Ls[i]) A.out[i] = 1; }); else if (!A.wp) { A.wp = true; MV.wipe(A.marks, true); }
      if (A.s > 1.0) MV.end(e); return MV.STAND;
    },
    pose: act('tiles'),
  };
  // airtile: at one who stays up in the air (foemoves_air.js): the same three, sent up after them side by side, and on to whatever is behind
  const AT = { wind: 1.0, r: 0.5, sp: 0.06, far: 40, up: 1.45 };
  (MV.AIRLATE = MV.AIRLATE || []).push((X) => {
    const A_ = G.Air, from = (e, y) => V(e.pos.x + sin(y) * 0.5 + cos(y) * 0.2, e.pos.y + AT.up, e.pos.z + cos(y) * 0.5 - sin(y) * 0.2);
    X.reg('ff_scrapdoll', {
      id: 'airtile', stop: X.stop, away: (A) => !!A.gone,
      can: (e, t, toT, d) => (d < 24 && A_.open(from(e, e.yaw), A_.chest(t)) ? X.wnd(e, AT.wind) : null),
      begin(e, A, t) { X.take(e, A, { t, plain: true, from: from(e, e.yaw), T: X.wnd(e, AT.wind), all: 2.2 }); MV.sound('nwReach', e.centerPos()); },
      update(e, A, dt, tgt) {
        X.turnTo(e, A, dt); if (!A.on) { A.el = Math.atan2(tgt.pos.y + 1 - e.pos.y - AT.up, Math.max(1, Math.hypot(tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z))); return MV.STAND; }
        if (!A.gone) { const T = Math.max(A_.HOLD, A_.chest(tgt).distanceTo(e.pos) / TLV), P = A_.lead(T, 1, tgt), p = from(e, Math.atan2(P.x - e.pos.x, P.z - e.pos.z)); if (!X.aimed(e, A, tgt, T, p, P)) return MV.STAND; A.gone = true; A.t0 = A.s; A.p = p; A.u = 0; const d = A.P.clone().sub(p).normalize(); A.ds = [0, 1, -1].map((i) => d.clone().applyAxisAngle(V(0, 1, 0), i * AT.sp)); A.Ls = A.ds.map((q) => H.reach(p, q, AT.far, 1e-6)); A.out = [0, 0, 0]; MV.show('nwTiles', p, A.ds, A.Ls); MV.sound('nwTiles', p.clone()); }
        const u = TLV * (A.s - A.t0), u0 = A.u; A.u = u; A.ds.forEach((d, i) => { const L = A.Ls[i]; if (A.out[i] || u0 >= L) return; const a = A.p.clone().addScaledVector(d, u0), b = A.p.clone().addScaledVector(d, Math.min(u, L)); MV.each(tgt, (t) => { if (!A.out[i] && A_.nearLine(a, b, t) < AT.r + 0.2 && E.openAt(a, t) && MV.once(A, t)) { A.out[i] = 1; X.hit(e, t, 0.9, { src: 'ranged', dir: d, knock: 3, shake: 0.35 }); MV.show('nwTileHit', A.p, i, Math.max(0.2, A_.chest(t).distanceTo(A.p) - 0.3)); } }); });
        if (A.s > 1.25) MV.end(e); return MV.STAND;
      },
      // (bent back from the hips as far as they are high, so that the arm goes up after them)
      pose(e, J, q) { act('tiles')(e, J, q); const k = q.ph ? 1 - cl((q.k - 0.4) / 0.5, 0, 1) : cl(q.w * 2, 0, 1), el = cl((e.attackState && e.attackState.el) || 0.5, 0, 1.2); q.add(J.spine.rotation, 'x', -0.55 * el * k); q.add(J.head.rotation, 'x', -0.25 * el * k); },
    });
  });
  // slam: the post up over its head, and down along the floor before it
  const SL = { wind: 0.85, L: 2.9, hw: 0.55, max: 2.6 };
  const slam = {
    id: 'slam', k: 'n', melee: true, lockYaw: true, w: 9,
    can: (e, t, toT, d) => (d < SL.max && Math.abs(toT.y) < 1.5 ? SL.wind : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = H.flat(toT.x, toT.z); A.yaw = yawOf(A.f); lane(A, A.p, A.f, SL.L, SL.hw * 2, A.wind + 0.06); MV.sound('nwHeave', e.centerPos()); },
    update(e, A, dt, tgt) {
      turnTo(e, A.yaw, dt, 14); if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.sound('nwSlam', e.centerPos()); }
      if (!A.dn && A.s > 0.07) { A.dn = true; MV.show('nwPound', A.p, A.p.clone().addScaledVector(A.f, SL.L)); }
      if (A.s > 0.05 && A.s < 0.17) MV.each(tgt, (t) => { const s = along(t.pos, A.p, A.f); if (s > -0.2 && s < SL.L + 0.1 && off(t.pos, A.p, A.f) < SL.hw + 0.25 && Math.abs(t.pos.y - A.p.y) < 1.7 && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1.2, { src: 'melee', dir: A.f, knock: 5, shake: 0.5 }); });
      if (A.s > 1.1) MV.end(e); return MV.STAND;
    },
    pose: act('slam'),
  };
  // whirl: it comes apart, and everything it is made of goes round on the wind, out to the ring and back
  const WH = { wind: 1.15, max: 3.2, r: WHR };
  const whirl = {
    id: 'whirl', k: 'b', lockYaw: true,
    can: (e, t, toT, d) => (d < WH.max && Math.abs(toT.y) < 1.5 ? WH.wind : null),
    begin(e, A) { A.p = H.onFloor(e.pos); H.ring(A, A.p, WH.r, A.wind + 0.1, WARN); MV.sound('nwShake', e.centerPos()); G.sfx.monster(e.pos, 'scrapdoll', 1, 1); },
    update(e, A, dt, tgt) {
      if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.show('nwWhirl', A.p, WH.r); MV.sound('nwWhirl', e.centerPos()); }
      if (A.s > 0.07 && A.s < 0.24) MV.each(tgt, (t) => { if (H.inRing(t, A.p, WH.r - 0.25, 1.8) && E.openAt(A.p, t) && MV.once(A, t)) H.hit(e, t, 1.3, { src: 'aoe', from: A.p, knock: 8, shake: 0.5 }); });
      if (A.s > 1.3) MV.end(e); return MV.STAND;
    },
    pose: act('whirl'),
  };
  MV.set('ff_scrapdoll', [tiles, slam, whirl]);

  // ---------------------------------------------------------------- each frame, on every screen
  const AMB = {
    rider(e, b, dt, near) {
      const s = e._mv, M = MV.T.ff_windrider, on = s && s.i && M[s.i - 1].id === 'glide' && s.ph === 1, y = G.world.floorBelow(e.pos.x, e.pos.y + 0.3, e.pos.z); b.gap = y > -50 ? Math.max(0, e.pos.y - y) : 99; b.up = GL.rest;
      if (!on) b.landT = undefined; else if (b.landT === undefined && b.gap < 0.62 && s.pt > 0.15 && b.v < 9) { b.landT = e.animT || 0; if (near) { const q = V(e.pos.x, y + 0.08, e.pos.z); SD.nwLand(q); FX().dust(q, V(sin(e.yaw) * 1.4, 0.5, cos(e.yaw) * 1.4), DUST, 8); } }
      const beat = Math.floor((e.animT || 0) * 0.8 + b.seed); if (near && beat !== b.bt && b.landT === undefined) { if (b.bt !== undefined) SD.nwBeat(e.centerPos(), 0.6 + 0.4 * b.m); b.bt = beat; }
    },
    doll(e, b, dt, near) {
      const st = Math.floor(b.ph / PI + 0.5); if (st !== b.st0) { if (b.st0 !== undefined && near && b.v > 0.5) { SD.nwStep(e.pos, 1, st & 1); FX().dust(V(e.pos.x, e.pos.y + 0.05, e.pos.z), V(0, 0.2, 0), DUST, 1); } b.st0 = st; }
      if (near && Math.random() < dt * 0.35) { e.model.J.head.localToWorld(_w.set(0, 0.2, 0.1)); FX().sparks(_w, null, 2, 0xfff0c0, 1.6); }
      // (its lamp: a bad contact)
      const f = vn((e.animT || 0) * 3 + b.seed, b.seed, 1); e.model.bulb.emissiveIntensity = 1.5 * (f > 0.72 ? 0.35 + 0.5 * Math.random() : 1);
    },
  };
  const DFX = {
    rider(e, T0, T) { if (!e._nwDown && T > 0.3 && !(e._bodyFl > -50 && e.pos.y > e._bodyFl + 0.05)) { e._nwDown = true; const p = V(e.pos.x, e.pos.y - 0.2, e.pos.z); mk(p, 0.7, 0.9, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 320]], g: 1, a: 0.002, d: 0.16 }); clank(k, k.t + 0.07, 700, 0.6); flapS(k, k.t + 0.15, 0.8, 0.4); }); FX().dust(p, V(0, 0.4, 0), DUST, 8); } },
    doll(e, T0, T) { if (T0 < 0.4 && T >= 0.4) { const p = V(e.pos.x, e.pos.y + 0.15, e.pos.z); FX().dust(p, V(0, 0.5, 0), DUST, 14); FX().debris(p, chipM(), 7, 0.045, 2.6); FX().debris(p, woodM(), 6, 0.05, 2.4); e.model.bulb.emissiveIntensity = 0.1; } },
  };
  // in the air and with nothing to do he keeps some 8 m off, going round you to one side; stopped by a wall or the edge of the air, to the other
  const EP0 = E.Enemy.prototype, move0 = EP0.decideMove;
  EP0.decideMove = function (tgt, toT, d, dt) {
    const o = move0.call(this, tgt, toT, d, dt), b = this.def.nw === 'rider' && this.model && this.model.nw; if (!b || !this.hasLOS || this.repoT > 0 || d > 9 || this._sky > 0) return o;
    b.side = b.side || (Math.random() < 0.5 ? -1 : 1); b.stop = (b.v < 1.2 || this.hitWallFlag ? (b.stop || 0) + dt : 0); if (b.stop > 0.35) { b.side = -b.side; b.stop = -0.5; }
    const l = d || 1, x = toT.x / l, z = d > 0.05 ? toT.z / l : 1, k = cl((8 - d) / 3, 0, 1), a = -z * b.side * (1 - 0.5 * k) - x * k, c = x * b.side * (1 - 0.5 * k) - z * k, n = Math.hypot(a, c) || 1; return { x: a / n, z: c / n, speed: this.speed * 0.75 };
  };
  const EP = E.Enemy.prototype, an0 = EP.animate, ud0 = EP.updateDeath;
  EP.animate = function (dt) {
    const m = this.model, b = m && m.nw; if (!b) return an0.call(this, dt);
    if (this._nsunk && !(this.attackState && typeof this.attackState.low === 'number')) { this._nsunk = false; this.alt = R(2.6, 3.8); }
    // (up a wall he is pressed to no more than 2 m: higher, and he hung out of reach. Round it, or the other way)
    if (this.def.nw === 'rider' && this.climb > 2) this.climb = 2;
    const k0 = b.rT; feed(this, b, dt); const near = camD(this.pos) < 26;
    if (this.state === 'spawn' && !(k0 > 0) && b.rT > 0 && near) { if (this.def.nw === 'rider') SD.nwBank(this.centerPos()); else mk(this.pos.clone(), 1, 0.8, (k) => rattle(k, k.t, 0.8, 18, 0.7)); }
    if (dt > 0 && this.alive && !this.dying && this.state !== 'spawn' && camD(this.pos) < 70) AMB[this.def.nw](this, b, dt, near);
    return an0.call(this, dt);
  };
  EP.updateDeath = function (dt) { const T0 = this.deathT, r = ud0.call(this, dt), f = this.model && this.model.nw && DFX[this.def.nw]; if (f && !this.removed && camD(this.pos) < 40) f(this, T0, this.deathT); return r; };

  // (what the blows show, one of each, for the warm-up before an area)
  MV.WARM.push(() => { const g = new THREE.Group(); g.add(new THREE.Mesh(gk('nw_tile0', () => tileG(KAWARA, 1)), paintM()), new THREE.Mesh(rb(0.1, 0.1, 0.1), chipM()), new THREE.Mesh(rb(0.1, 0.1, 0.1), woodM())); return g; });
  // the names of what they do, and the skills one of them may be given: put in once the tables are read (blame.js, foeskill.js)
  const names = () => { if (G.Blame && G.Blame.FOE) { G.Blame.FOE.ff_windrider = { glide: '滑空突き', throw: '槍投げ', flap: '翼の風' }; G.Blame.FOE.ff_scrapdoll = { tiles: '瓦投げ', airtile: '瓦の投げ上げ', slam: '柱の叩きつけ', whirl: '部品の渦' }; } if (G.FoeSkill && G.FoeSkill.TABLE) { G.FoeSkill.TABLE.ff_windrider = ['chain']; G.FoeSkill.TABLE.ff_scrapdoll = ['groundpound']; } };
  if (document.readyState === 'loading' && document.addEventListener) document.addEventListener('DOMContentLoaded', names); else names();
})();
