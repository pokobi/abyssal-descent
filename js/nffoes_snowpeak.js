'use strict';
// The two foes of 吹雪の山頂: what they are, their bodies, their blows, how they sound.
//   雪崩起こし     a great ape of the heights: a hump of a back, arms down to its knees, a dark bare face under a heavy brow. Its coat is laid on
//            it lock by lock, white at the ends and blue-grey at the roots, yellowed on the belly, with ice grown into it on the shoulders
//            and the forearms. It packs snow in both hands and throws it, strikes whoever is near, and shoves a bank of snow along the floor
//   氷柱羽の鷹   a falcon as broad as a man is tall, slate above and white below, whose flight feathers, crest and talons have turned to ice. It
//            stoops from above on the place where you stand, and its talons freeze fast there for a moment; or it lets fly a row of its
//            quills, which stand in the floor and burst
// What they do in their walk, their flight and their waiting is worked out by each screen from how the foe moves there, so a guest's copy
// does as the host's does. (Read after foemoves_h.js; the variants, which fieldvars.js makes for the foes read before it, are made here
// by the same sum.)
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, HB = X.HB, FF = G.FieldFoes, MV = G.FoeMoves;
  if (!HB || !FF || !MV) return;
  const { gk, sculpt, paint, xf, cmerge, flipX, put, joint, coat, mkMat, clock, fbm, vn, skeleton, handFn, reach, step, gait, toSpine, hangAt } = HB;
  const H = MV.H, SS = () => G.GFX.S, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, R = U.rand, UP = V(0, 1, 0), WARN = 0xff6040;
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1), sm = (k) => k * k * (3 - 2 * k), lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a))), lin = (v) => Math.pow(c01(v), 2.2);
  const hsh = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const damp = (v, to, k, dt) => (dt ? U.damp(v, to, k, dt) : to);

  // ---------------------------------------------------------------- what they are
  const base = { variant: 'field', vicon: '', flyer: false, hover: false, big: false, elem: null, el: null, elRes: null, shield: 0, revive: false, dodge: false, aura: false, undead: false, frontArmor: 0, split: false, web: false, cloak: false, blink: false, color: null, eye: null, orn: null, special: false, fieldFoe: true, fields: ['snowpeak'] };
  const mine = [], add = (o) => { const d = Object.assign({}, base, o); d.minArea = d.unlockK * 5 + 1; d.desc += '\n【吹雪の山頂限定】'; G.ENEMIES.push(d); mine.push(d); return d; };
  add({ id: 'ff_yeti', plan: 'villager', look: 'yeti', ns: 'yeti', name: '雪崩起こし', icon: '👣', hp: 190, dmg: 17, speed: 4.2, size: 1, attack: 'snowball', range: 15, cd: 2.9, ai: 'melee', h: 2.2, el: 'ice', elRes: { ice: 0.5 }, sound: 'yeti', pitch: 1, unlockK: 1, rarity: 'uncommon', eye: '#c8741c',
    desc: '雪山に棲む白い毛の大猿。固めた雪玉を投げつけ、近い相手は長い腕で薙ぎ払う。両腕で雪の壁を押し出すこともある。' });
  add({ id: 'ff_icehawk', plan: 'bat', look: 'icehawk', ns: 'hawk', name: '氷柱羽の鷹', icon: '🦅', hp: 75, dmg: 13, speed: 9.6, size: 1.2, attack: 'stoop', range: 18, cd: 3.0, ai: 'flyer', flyer: true, h: 0.9, el: 'ice', elRes: { ice: 0.6 }, sound: 'icehawk', pitch: 1, unlockK: 0, rarity: 'common', eye: '#ffb030',
    desc: '羽根と爪が氷に変わった鷹。高みから急降下し、外すと爪が床に凍りついてしばらく動けない。飛ばした羽根は床に刺さって弾ける。' });
  // the variants: as fieldvars.js makes them
  const FV = G.FOE_VARY, VR = G.FieldVars;
  if (FV && VR) {
    const tier = (r) => (G.RARITY && G.RARITY[r] ? G.RARITY[r].tier : 0);
    for (const d of mine) for (const v of G.ENEMY_VARIANTS) {
      if (v.key === 'normal') continue; if (!VR.fits(d, v.key)) { VR.left.push([d.id, v.key]); continue; }
      const s = FV.vary(d, v), unlockK = FV.unlockK[v.key], [text, home] = d.desc.split('\n');
      G.ENEMIES.push(Object.assign({}, d, s, { id: d.id + '_' + v.key, base: d.id, variant: v.key, unlockK, minArea: unlockK * 5 + 1, rarity: tier(d.rarity) > tier(s.rarity) ? d.rarity : s.rarity, desc: text + FV.varyDesc(v) + FV.elDesc(v.el) + (home ? '\n' + home : '') }));
    }
  }
  G.ENEMY_BY_ID = Object.fromEntries(G.ENEMIES.map((e) => [e.id, e]));

  // ---------------------------------------------------------------- what each frame a foe of these tells its own body
  const feeder = (stride) => ({ on: false, v: 0, m: 0, ph: 0, seed: Math.random() * 97, rise: 1, rT: 0, px: 0, py: 0, pz: 0, yaw: 0, s: 1, vx: 0, vz: 0, vy: 0, stride });
  const feed = (e, b, dt) => {
    const p = e.pos, s = e.model.scale || 1;
    if (b.on && dt > 1e-5) {
      const d = Math.min(Math.hypot(p.x - b.px, p.z - b.pz), 24 * dt), v = d / dt, top = e.speed > 0 ? e.speed : e.def.speed, f = d > 1e-4 ? cl(((p.x - b.px) * sin(e.yaw) + (p.z - b.pz) * cos(e.yaw)) / d, -1, 1) : 1;
      b.v = U.damp(b.v, v, 10, dt); b.m = U.damp(b.m, c01(b.v / (top * 0.42)), 12, dt); b.fw = U.damp(b.fw === undefined ? 1 : b.fw, f, 9, dt); b.ph += d / s * TAU / b.stride;
      b.vx = U.damp(b.vx, cl((p.x - b.px) / dt, -24, 24), 9, dt); b.vz = U.damp(b.vz, cl((p.z - b.pz) / dt, -24, 24), 9, dt); b.vy = U.damp(b.vy, cl((p.y - b.py) / dt, -24, 24), 9, dt);
      b.tw = U.damp(b.tw || 0, cl(U.wrapAngle(e.yaw - b.yaw) / dt, -6, 6), 7, dt);
    }
    b.px = p.x; b.py = p.y; b.pz = p.z; b.yaw = e.yaw; b.s = s; b.on = true; b.hurt = e.maxHp > 0 ? c01(1 - e.hp / e.maxHp) : 0;
    if (e.state === 'spawn') { b.rT += dt; b.rise = c01(b.rT / 0.9); } else b.rise = 1;
    const S = e.st, ice = S && S.frozen > 0; b.sk = U.damp(b.sk || 0, S && S.stun > 0 && !ice ? 1 : 0, 6, dt); b.fk = U.damp(b.fk || 0, S && S.fear > 0 && !ice ? 1 : 0, 6, dt);
  };
  const winding = (b, a, dt) => (b.wd = Math.max(a.wind || 0, (b.wd || 0) - dt * 6));
  // the poses of a blow, handed over as what they add to the pose it had (fieldfoes_c.js layOver)
  const layOver = (list, q, fn) => {
    const S0 = list.map((o) => [o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z]); fn(); const wr = (v) => v - TAU * Math.round(v / TAU);
    for (let i = 0; i < list.length; i++) { const o = list[i], s = S0[i], p = [o.position.x, o.position.y, o.position.z], r = [o.rotation.x, o.rotation.y, o.rotation.z]; o.position.set(s[0], s[1], s[2]); o.rotation.set(s[3], s[4], s[5]); for (let k = 0; k < 3; k++) { const ax = 'xyz'[k]; if (p[k] !== s[k]) q.add(o.position, ax, p[k] - s[k]); if (r[k] !== s[k + 3]) q.add(o.rotation, ax, wr(r[k] - s[k + 3])); } }
  };
  const named = (Gm) => { for (const k in Gm) if (Gm[k] && Gm[k].isBufferGeometry) Gm[k].name = 'ns_' + k; return Gm; };
  const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _n = V(), _w = V();

  // ---------------------------------------------------------------- the coat: locks of hair laid over a shape
  // four locks side by side, root at the top (v = 1): each a bundle of hairs that end one here, one there
  const lockTex = () => gk('ns_lock', () => G.Tex.pixTex(256, (u, v, o) => {
    const c = Math.floor(u * 4), x = (u * 4 - c) * 2 - 1, t = v, N = 15; let a = 0, k = 0.5;   // (t: 0 at the root, 1 at the tip)
    for (let i = 0; i < N; i++) {
      const h = (j) => hsh(c * 41 + i * 7.3 + j), x0 = (i + 0.5) / N * 1.7 - 0.85, xe = x0 * (1 - 0.62 * t) + (h(1) - 0.5) * 0.34 * t * t + 0.03 * sin(t * 9 + i), L = 0.6 + 0.4 * h(2) - 0.14 * Math.abs(x0), w = 0.105 * (1 - 0.72 * Math.pow(t / L, 1.6)), d = Math.abs(x - xe);
      if (t < L && d < w) { const q = 0.62 + 0.38 * h(3) - 0.3 * Math.pow(d / w, 2); if (!a || q > k) k = q; a = 1; }
    }
    o[0] = o[1] = o[2] = a ? 0.55 + 0.45 * k : 0.75; o[3] = a;
  }));
  // (the shape g is given corner by corner) n locks over it: dir(x, y, z, N, out) the way the hair lies there, len and den (how thick it
  // stands there, 0..1) and col(x, y, z, t, r, o) by place; lift: how far the ends stand off
  function locks(g0, n, seed, o) {
    const g = g0.index ? g0.toNonIndexed() : g0, P = g.attributes.position, Nn = g.attributes.normal, T = P.count / 3, cum = new Float32Array(T); let sum = 0;
    for (let i = 0; i < T; i++) { _a.fromBufferAttribute(P, i * 3); _b.fromBufferAttribute(P, i * 3 + 1); _c.fromBufferAttribute(P, i * 3 + 2); _d.copy(_a).add(_b).add(_c).divideScalar(3); _n.fromBufferAttribute(Nn, i * 3); _b.sub(_a); _c.sub(_a); sum += _b.cross(_c).length() * (o.den ? o.den(_d.x, _d.y, _d.z, _n) : 1); cum[i] = sum; }
    const pos = [], nor = [], uv = [], col = [], RT = [0, 0.36, 0.7, 1], RW = [0.78, 1, 0.9, 0.62], c3 = [0, 0, 0], rows = [], sd = V(), dr = V(), p0 = V(), nn = V();
    for (let q = 0; q < n; q++) {
      const want = (q + hsh(seed + q * 1.37)) / n * sum; let lo = 0, hi = T - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < want) lo = m + 1; else hi = m; }
      let r1 = hsh(seed + q * 2.71 + 5), r2 = hsh(seed + q * 3.19 + 9); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
      _a.fromBufferAttribute(P, lo * 3); _b.fromBufferAttribute(P, lo * 3 + 1); _c.fromBufferAttribute(P, lo * 3 + 2); p0.copy(_a).addScaledVector(_b.sub(_a), r1).addScaledVector(_c.sub(_a), r2); nn.fromBufferAttribute(Nn, lo * 3).normalize();
      o.dir(p0.x, p0.y, p0.z, nn, dr); dr.x += (hsh(seed + q * 5.1) - 0.5) * 0.5; dr.z += (hsh(seed + q * 6.3) - 0.5) * 0.5; dr.addScaledVector(nn, -dr.dot(nn)); if (dr.lengthSq() < 1e-4) dr.set(nn.z, 0, -nn.x); dr.normalize(); sd.crossVectors(dr, nn).normalize();
      const r = hsh(seed + q * 7.7), L = o.len(p0.x, p0.y, p0.z, nn) * (0.72 + 0.56 * r), W = (o.w || 0.055) * (0.75 + 0.5 * hsh(seed + q * 8.9)), lf = (o.lift === undefined ? 0.3 : o.lift) * L, cu = (hsh(seed + q * 9.7) - 0.5) * 0.3 * L, cell = Math.floor(hsh(seed + q * 11.3) * 4) / 4;
      rows.length = 0;
      for (let j = 0; j < 4; j++) { const t = RT[j], w = W * RW[j] * 0.5; _d.copy(p0).addScaledVector(nn, -0.012 + lf * sin(Math.min(1, t * 0.8) * PI * 0.62)).addScaledVector(dr, L * t).addScaledVector(sd, cu * t * t); _d.y -= (o.sag || 0) * L * t * t; rows.push([_d.x - sd.x * w, _d.y - sd.y * w, _d.z - sd.z * w, _d.x + sd.x * w, _d.y + sd.y * w, _d.z + sd.z * w]); }
      for (let j = 0; j < 3; j++) {
        const A = rows[j], D = rows[j + 1], vt = (S, t, e) => { const i = e ? 3 : 0; pos.push(S[i], S[i + 1], S[i + 2]); _e.copy(nn).addScaledVector(sd, (e ? 1 : -1) * 0.5).addScaledVector(dr, 0.25 * t).normalize(); nor.push(_e.x, _e.y, _e.z); uv.push(cell + (e ? 0.245 : 0.005), 1 - t); o.col(p0.x, p0.y, p0.z, t, r, c3); col.push(lin(c3[0]), lin(c3[1]), lin(c3[2])); };
        const a = RT[j], b = RT[j + 1]; vt(A, a, 0); vt(D, b, 0); vt(A, a, 1); vt(A, a, 1); vt(D, b, 0); vt(D, b, 1);
      }
    }
    const G0 = new THREE.BufferGeometry(); G0.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G0.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G0.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G0.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); G0.computeBoundingSphere(); return G0;
  }
  // the black of an eye, set into its ball
  const pupils = (x, y, z, r, d) => paint(cmerge([-1, 1].map((s) => xf(new THREE.SphereGeometry(r, 7, 5), [s * (x + d[0]), y + d[1], z + d[2]]))), (a, b, c, nx, ny, nz, o) => { o[0] = o[1] = o[2] = 0.02; }, 9);
  const furMat = (M) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.96, map: lockTex(), vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.35, envMapIntensity: 0.6 });
    // (a lock is lit as the coat it lies in, whichever of its two sides is seen)
    m.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize( vNormal );'); }; m.customProgramCacheKey = () => 'nsFur';
    if (M) M.all.push(m); return m; };
  const iceMat = (M) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.13, metalness: 0.05, vertexColors: true, emissive: 0x17506e, emissiveIntensity: 0.35, envMapIntensity: 1.3 }); if (M) { M.all.push(m); m.userData.base = m.emissive.clone(); } return m; };
  const icy = (x, y, z, nx, ny, nz, o) => { const k = 0.72 + 0.5 * fbm(x * 30, y * 30, z * 30), e = 0.5 + 0.5 * ny; o[0] = c01((0.52 + 0.2 * e) * k); o[1] = c01((0.76 + 0.12 * e) * k); o[2] = c01((0.9 + 0.1 * e) * k); };
  // a shard of ice: six-sided, cut slantwise at its end; its foot at the origin, along +y
  const shard = (r, L, sd) => { const g = new THREE.CylinderGeometry(r * 0.72, r, L, 6, 1).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + L / 2, t = y / L, a = Math.atan2(p.getX(i), p.getZ(i)); if (t > 0.5) { const c = Math.hypot(p.getX(i), p.getZ(i)) < 1e-5; p.setX(i, p.getX(i) * 0.5); p.setZ(i, p.getZ(i) * 0.5); p.setY(i, c ? L * 1.12 : L * (0.86 + 0.09 * sin(a * 3 + sd * 9))); } else p.setY(i, y - r * 0.5); } g.computeVertexNormals(); return g; };

  // ---------------------------------------------------------------- 雪崩起こし
  X.PLANCOL.yeti = { skin: '#5a6472', sec: '#d8dfe8', rough: 0.8, blood: 0x5a1612, tex: 'skin' };
  const PY = { hipY: 1.02, hipX: 0.15, L1: 0.48, L2: 0.44, ank: 0.1, spY: 0.1, T: 0.66, shX: 0.35, A1: 0.46, A2: 0.43, g: 1.35, gn: 1.3, hs: 1.85, fing: 0.95, hd: 1.3, gripY: 0.15, nz: 0.13 };
  const HIDE = [0.215, 0.245, 0.3], SNOW = [0.95, 0.97, 1.0], ROOT = [0.43, 0.5, 0.61], STAIN = [0.8, 0.72, 0.56];
  const yetiGeo = () => gk('ns_yeti', () => {
    const P = PY, S = SS(), Gm = {}, T = P.T, parts = {};
    const under = (x, y, z, nx, ny, nz, o) => { const k = 0.8 + 0.4 * fbm(x * 22, y * 22, z * 22); for (let i = 0; i < 3; i++) o[i] = ROOT[i] * 1.12 * k; };
    const hide = (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 26, y * 26, z * 26), w = vn(x * 130, y * 130, z * 130), k = 0.66 + 0.5 * n + 0.18 * w; for (let i = 0; i < 3; i++) o[i] = HIDE[i] * k; };
    const furC = (stain, dark) => (x, y, z, t, r, o) => { const s = stain ? c01(stain(x, y, z)) * (0.6 + 0.4 * r) : 0, k = (0.84 + 0.18 * r) * (dark || 1), e = Math.pow(t, 0.75); for (let i = 0; i < 3; i++) o[i] = k * lerp(ROOT[i], lerp(SNOW[i], STAIN[i], s), e); };
    const down = (out, a) => (x, y, z, n, d) => d.set(x * out, -1, z * out + (a || 0));
    // the trunk: a barrel of a chest under a hump, the belly hanging over the hips
    const trunk = (x, y, z) => { const ax = Math.abs(x); let d = S.ell(x, y, z, 0, 0.4, 0.02, 0.325, 0.27, 0.225); d = S.smin(d, S.ell(x, y, z, 0, 0.1, 0.055, 0.27, 0.25, 0.215), 0.09); d = S.smin(d, S.ell(x, y, z, 0, 0.56, -0.105, 0.25, 0.17, 0.155), 0.1); d = S.smin(d, S.ell(ax, y, z, 0.15, 0.44, 0.15, 0.15, 0.11, 0.09), 0.05); return S.smin(d, S.sph(ax, y, z, 0.335, 0.58, -0.02, 0.125), 0.1); };
    Gm.trunk = sculpt(trunk, [-0.52, -0.2, -0.34], [0.52, 0.8, 0.34], 0.04, under, 5);
    const belly = (x, y, z) => c01((z - 0.1) * 7) * c01((0.3 - y) * 4) * 0.85;
    Gm.trunkF = locks(Gm.trunk, 960, 11, { dir: down(0.55), len: (x, y, z) => lerp(0.15, 0.2, c01((0.4 - y) * 3)) + 0.07 * c01((-z - 0.05) * 6), w: 0.085, lift: 0.3, sag: 0.1, den: (x, y, z, n) => (n.y > 0.35 ? 1.6 : 1), col: furC(belly) });
    // the mane: long hair over the hump and the shoulders, apart (it swings)
    Gm.mane = locks(Gm.trunk, 320, 53, { dir: (x, y, z, n, d) => d.set(x * 1.1, -1, -0.5), len: () => 0.3, w: 0.1, lift: 0.34, sag: 0.25, den: (x, y, z) => (y > 0.42 && (z < 0.06 || Math.abs(x) > 0.2) ? (y > 0.56 ? 1.5 : 0.8) : 0), col: furC(null) });
    const pelvis = (x, y, z) => { const ax = Math.abs(x); let d = S.ell(x, y, z, 0, 0.05, 0.0, 0.245, 0.17, 0.195); d = S.smin(d, S.ell(ax, y, z, 0.1, -0.03, -0.07, 0.125, 0.14, 0.12), 0.06); return S.smin(d, S.cap(ax, y, z, P.hipX, 0, 0, P.hipX, -0.14, 0.005, 0.125), 0.05); };
    Gm.pelvis = sculpt(pelvis, [-0.34, -0.32, -0.28], [0.34, 0.26, 0.26], 0.04, under, 5);
    Gm.pelvisF = locks(Gm.pelvis, 360, 23, { dir: down(0.3), len: () => 0.2, w: 0.085, lift: 0.26, sag: 0.15, den: (x, y) => (y > 0.16 ? 0.3 : 1), col: furC(belly) });
    // the limbs; the hair of the forearm and the shin long, hanging over the wrist and the foot
    const thigh = (x, y, z) => S.smin(S.cone(x, y, z, 0, 0.02, 0, 0, -P.L1, 0.01, 0.135, 0.088), S.ell(x, y, z, 0, -0.17, 0.03, 0.115, 0.17, 0.11), 0.05);
    const shin = (x, y, z) => S.smin(S.cone(x, y, z, 0, 0.0, 0.01, 0, -P.L2 + 0.02, 0, 0.092, 0.06), S.ell(x, y, z, 0, -0.14, -0.035, 0.08, 0.13, 0.08), 0.04);
    const upper = (x, y, z) => S.smin(S.cone(x, y, z, 0, 0.02, 0, 0, -P.A1, 0, 0.118, 0.082), S.ell(x, y, z, 0, -0.18, 0.02, 0.1, 0.15, 0.105), 0.04);
    const fore = (x, y, z) => S.smin(S.cone(x, y, z, 0, 0, 0, 0, -P.A2 + 0.02, 0, 0.086, 0.058), S.ell(x, y, z, 0, -0.13, 0, 0.098, 0.14, 0.088), 0.04);
    const limb = (k, fn, L, r, n, len, sd, w) => { Gm[k] = sculpt(fn, [-r, -L - 0.11, -r], [r, 0.17, r], 0.034, under, 5); Gm[k + 'F'] = locks(Gm[k], n, sd, { dir: (x, y, z, q, d) => (y > 0.05 ? d.set(x * 4 + 0.02, -0.6, z * 4) : d.set(x * 0.15, -1, z * 0.15)), len: (x, y) => len * (y < -L * 0.55 ? 1.15 : 1), w: w || 0.07, lift: 0.26, sag: 0.1, den: (x, y) => (y > 0.09 ? (k === 'upper' ? 1.5 : 0.3) : y < -L ? 0.2 : 1), col: furC((x, y) => c01((-L * 0.75 - y) * 4) * 0.4) }); };
    limb('thigh', thigh, P.L1, 0.2, 200, 0.165, 31); limb('shin', shin, P.L2, 0.16, 180, 0.17, 37); limb('upper', upper, P.A1, 0.18, 230, 0.165, 41); limb('fore', fore, P.A2, 0.16, 250, 0.185, 43);
    // the hands and the feet: bare, dark, broad, a worn claw to each finger
    const claw = (x, y, z, r, L, rx, rz) => xf(new THREE.ConeGeometry(r, L, 5), [x, y, z], [rx, 0, rz || 0]), horn = (x, y, z, nx, ny, nz, o) => { const k = 0.75 + 0.4 * fbm(x * 60, y * 60, z * 60); o[0] = 0.16 * k; o[1] = 0.155 * k; o[2] = 0.16 * k; };
    const hnd = (k, curl, thumb) => { const fn = handFn(P, curl, thumb), g = sculpt(fn, [-0.09, -0.36, -0.14], [0.19, 0.06, 0.16], 0.0165, hide, 9), Q = []; for (let i = 0; i < 4; i++) { const z0 = (0.03 - i * 0.02) * P.hs, L = [0.044, 0.027, 0.021].map((v) => v * P.hs * P.fing * (i === 1 ? 1.06 : i === 3 ? 0.8 : 1)); let a = 0, x = 0.002 * P.hs, y = -0.082 * P.hs + Math.abs(i - 1.3) * 0.004 * P.hs; for (let j = 0; j < 3; j++) { a += curl[i][j]; x += sin(a) * L[j]; y -= cos(a) * L[j]; } Q.push(paint(claw(x + sin(a) * 0.022, y - cos(a) * 0.022, z0, 0.0135, 0.062, 0, PI + a), horn, 9)); } Gm[k] = cmerge([g, ...Q]); };
    hnd('handO', [[0.35, 0.45, 0.35], [0.4, 0.5, 0.35], [0.42, 0.52, 0.35], [0.5, 0.55, 0.4]], [0.55, 0.45]);
    Gm.handL = flipX(Gm.handO);
    Gm.foot = cmerge([sculpt((x, y, z) => { let d = S.ell(x, y, z, 0, -P.ank + 0.05, -0.03, 0.068, 0.06, 0.085); d = S.smin(d, S.ell(x, y, z, 0, -P.ank + 0.045, 0.1, 0.088, 0.046, 0.13), 0.05); d = S.smin(d, S.sph(x, y, z, 0, 0, 0, 0.062), 0.05); for (let i = 0; i < 5; i++) { const tx = (i - 2) * 0.036; d = S.smin(d, S.ell(x, y, z, tx, -P.ank + 0.03, 0.225 - 0.011 * Math.abs(i - 1.5) * Math.abs(i - 1.5), i ? 0.02 : 0.026, 0.026, 0.045), 0.02); } return S.smax(d, -(y + P.ank), 0.01); }, [-0.13, -P.ank - 0.03, -0.15], [0.13, 0.09, 0.31], 0.0185, hide, 9),
      ...[0, 1, 2, 3, 4].map((i) => paint(claw((i - 2) * 0.037, -P.ank + 0.026, 0.285 - 0.011 * Math.abs(i - 1.5) * Math.abs(i - 1.5), 0.0125, 0.06, PI / 2 + 0.25), horn, 9))]);
    Gm.footF = locks(Gm.foot, 60, 71, { dir: (x, y, z, n, d) => d.set(x * 2, -0.5, 1), len: () => 0.12, w: 0.06, lift: 0.3, den: (x, y, z) => (y > -0.03 && z < 0.1 ? 1 : 0), col: furC(null, 0.95) });
    // the head, thrust forward out of the hump: a crest over a low brow, the face bare and dark, a broad flat nose, the muzzle deep
    const skull = (x, y, z) => { const ax = Math.abs(x); let d = S.ell(x, y, z, 0, 0.155, 0.0, 0.125, 0.14, 0.15); d = S.smin(d, S.ell(x, y, z, 0, 0.27, -0.03, 0.06, 0.075, 0.1), 0.06); d = S.smin(d, S.cap(x, y, z, 0, -0.06, -0.06, 0, 0.1, -0.02, 0.115), 0.06);
      d = S.smin(d, S.cap(ax, y, z, 0.0, 0.18, 0.157, 0.085, 0.194, 0.122, 0.03), 0.025); d = S.smin(d, S.ell(x, y, z, 0, 0.085, 0.135, 0.082, 0.055, 0.075), 0.035); d = S.smin(d, S.ell(ax, y, z, 0.072, 0.125, 0.115, 0.035, 0.03, 0.035), 0.025);
      d = S.smin(d, S.ell(x, y, z, 0, 0.13, 0.172, 0.036, 0.024, 0.024), 0.014); d = S.smin(d, S.ell(ax, y, z, 0.027, 0.118, 0.178, 0.018, 0.014, 0.016), 0.01); d = S.smax(d, -S.sph(ax, y, z, 0.019, 0.109, 0.197, 0.0085), 0.006);
      d = S.smax(d, -S.ell(ax, y, z, 0.046, 0.158, 0.163, 0.026, 0.016, 0.026), 0.012); return S.smax(d, -S.ell(x, y, z, 0, 0.032, 0.135, 0.062, 0.022, 0.1), 0.01); };
    const faceC = (x, y, z, nx, ny, nz, o) => { hide(x, y, z, nx, ny, nz, o); const ax = Math.abs(x), wr = 0.8 + 0.2 * sin(y * 210 + ax * 60), m = y < 0.056 && z > 0.05 ? c01((0.06 - y) * 60) : 0, pale = c01((z - 0.16) * 14) * 0.5; for (let i = 0; i < 3; i++) o[i] = o[i] * wr * (1 + pale); if (m > 0) { o[0] = lerp(o[0], 0.25, m * 0.8); o[1] = lerp(o[1], 0.1, m * 0.8); o[2] = lerp(o[2], 0.11, m * 0.8); } if (z < 0.07 || y > 0.215) under(x, y, z, nx, ny, nz, o); };
    Gm.head = cmerge([sculpt(skull, [-0.18, -0.2, -0.2], [0.18, 0.38, 0.23], 0.0135, faceC, 9), pupils(0.046, 0.157, 0.1445, 0.0052, [0.0004, -0.0008, 0.0054])]);
    const headDir = (x, y, z, n, d) => { if (y > 0.19) d.set(x * 2.2, 0.15 - c01((-z) * 6), -1); else d.set(x * 2.5, -1, -0.35); };
    Gm.headF = locks(Gm.head, 330, 61, { dir: headDir, len: (x, y, z) => 0.1 + 0.07 * c01((0.16 - y) * 5) + 0.05 * c01((y - 0.24) * 9), w: 0.06, lift: 0.34, sag: 0.1, den: (x, y, z) => { const ax = Math.abs(x); if (z > 0.1 && y < 0.2) return 0; if (z > 0.045 && y < 0.2 && ax < 0.095) return 0; return y < -0.1 ? 0.3 : y > 0.2 && z > 0.02 ? 2.6 : 1; }, col: furC(null) });
    const jawFn = (x, y, z) => { let d = S.ell(x, y, z, 0, -0.02, 0.085, 0.078, 0.034, 0.085); d = S.smin(d, S.ell(x, y, z, 0, -0.03, 0.14, 0.045, 0.03, 0.035), 0.02); return S.smax(d, -S.ell(x, y, z, 0, 0.018, 0.08, 0.052, 0.022, 0.07), 0.01); };
    Gm.jaw = sculpt(jawFn, [-0.11, -0.09, -0.04], [0.11, 0.05, 0.2], 0.0125, (x, y, z, nx, ny, nz, o) => { hide(x, y, z, nx, ny, nz, o); if (y > -0.006 && Math.abs(x) < 0.055 && z < 0.145) { o[0] = 0.26; o[1] = 0.1; o[2] = 0.11; } }, 9);
    Gm.jawF = locks(Gm.jaw, 110, 67, { dir: (x, y, z, n, d) => d.set(x * 3, -1, 0.15), len: () => 0.15, w: 0.055, lift: 0.16, sag: 0.1, den: (x, y, z) => (y < -0.02 ? 1 : 0), col: (x, y, z, t, r, o) => { const k = 0.8 + 0.2 * r; for (let i = 0; i < 3; i++) o[i] = k * lerp(STAIN[i], SNOW[i], 0.35 + 0.6 * t); } });
    // (it hangs under the jaw: lit as what is before the breast, not as an underside)
    { const q = Gm.jawF.attributes.normal; for (let i = 0; i < q.count; i++) { _n.fromBufferAttribute(q, i); _n.y = Math.abs(_n.y) * 0.4; _n.z += 0.7; _n.normalize(); q.setXYZ(i, _n.x, _n.y, _n.z); } }
    const tooth = (x, y, z, r, L, up) => xf(new THREE.ConeGeometry(r, L, 5), [x, y, z], [up ? 0.1 : PI - 0.1, 0, 0]), ivory = (x, y, z, nx, ny, nz, o) => { const k = 0.8 + 0.3 * fbm(x * 90, y * 90, z * 90); o[0] = 0.86 * k; o[1] = 0.8 * k; o[2] = 0.64 * k; };
    Gm.teethU = paint(cmerge([-1, 1].flatMap((s) => [tooth(s * 0.04, 0.034, 0.182, 0.0115, 0.05), tooth(s * 0.021, 0.05, 0.196, 0.0065, 0.014), tooth(s * 0.007, 0.051, 0.2, 0.0065, 0.012)])), ivory, 9);
    Gm.teethL = paint(cmerge([-1, 1].flatMap((s) => [tooth(s * 0.049, 0.022, 0.135, 0.012, 0.066, 1), tooth(s * 0.028, 0.006, 0.156, 0.007, 0.024, 1), tooth(s * 0.01, 0.006, 0.162, 0.007, 0.022, 1)])), ivory, 9);
    // the ice in its coat: a crust of shards on the shoulders, beads of it hung in the hair of the forearms and the chin
    const ice = (L) => paint(cmerge(L), icy, 6), sh = (x, y, z, r, l, rx, rz, i) => xf(shard(r, l, i), [x, y, z], [rx, i, rz]);
    Gm.iceB = ice([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => { const q = i % 7, sd = i < 7 ? 1 : -1, h = hsh(i * 3.7 + 2), x = sd * (0.13 + 0.035 * q + 0.03 * h), z = -0.06 - 0.13 * hsh(i * 5.1); return sh(x, 0.735 - 1.1 * Math.pow(Math.abs(x) - 0.1, 2) + z * 0.18, z, 0.026 + 0.016 * h, 0.075 + 0.085 * hsh(i * 2.3), -0.7 - 0.5 * h, -sd * (0.15 + 1.6 * Math.abs(x)), i); }));
    Gm.iceA = ice([[0, 0.06, 0.1], [0.05, 0.02, 0.075], [-0.05, 0.03, 0.085], [0.085, 0.07, 0.0], [-0.02, 0.0, 0.11]].map(([x, y, z], i) => sh(x, -0.3 - y, z, 0.016, 0.11 + 0.03 * (i % 3), PI, 0, i)));
    return named(Gm);
  });
  // what it holds packed in its hands, and what flies
  const HV = 2.5;   // (how much larger than the ball it packs the one is that it throws up at who is in the air)
  const ballGeo = () => gk('ns_ball', () => paint((() => { const g = new THREE.IcosahedronGeometry(0.17, 3), p = g.attributes.position, nr = g.attributes.normal; for (let i = 0; i < p.count; i++) { _a.fromBufferAttribute(p, i); const k = 0.86 + 0.34 * fbm(_a.x * 11 + 3, _a.y * 11, _a.z * 11); p.setXYZ(i, _a.x * k, _a.y * k, _a.z * k); } g.computeVertexNormals(); for (let i = 0; i < p.count; i++) { _a.fromBufferAttribute(p, i).normalize(); _b.fromBufferAttribute(nr, i).multiplyScalar(0.35).add(_a).normalize(); nr.setXYZ(i, _b.x, _b.y, _b.z); } return g; })(), (x, y, z, nx, ny, nz, o) => { const k = 0.82 + 0.3 * fbm(x * 30, y * 30, z * 30); const q = c01(0.5 - y * 3.2); o[0] = lerp(0.9, 0.6, q) * k; o[1] = lerp(0.94, 0.72, q) * k; o[2] = lerp(1.0, 0.9, q) * k; }, 4));
  const chipMat = () => gk('ns_chipm', () => new THREE.MeshStandardMaterial({ color: 0xdfe8f4, roughness: 0.95 }));
  const snowMat = () => gk('ns_snowm', () => { const m = coat(new THREE.MeshStandardMaterial({ roughness: 0.95 }), 'plaster', { roughness: 0.95 }); m.map = null; return m; });
  B.yeti = function (root, M) {
    const P = PY, T = P.T, Gm = yetiGeo(), J = skeleton(root, P), { hips, spine, head, arms, L } = J, hy0 = P.hipY, [Ra, La] = arms;
    const und = coat(M.sec, 'fur', { roughness: 1 }), skin = coat(M.skin, 'skin', { roughness: 0.62 }), fur = furMat(M), ice = iceMat(M), bone = mkMat(M, { roughness: 0.45 }); und.map = null; M.eye.emissiveIntensity = 0.55;
    const b = feeder(1.75), fm = (par, g, m) => { const o = put(par, g, m); return o; };
    fm(spine, Gm.trunk, und); fm(spine, Gm.trunkF, fur); const mane = joint(spine, 0, 0.56, -0.05), mi = put(mane, Gm.mane, fur); mi.position.set(0, -0.56, 0.05); fm(spine, Gm.iceB, ice);
    fm(hips, Gm.pelvis, und); fm(hips, Gm.pelvisF, fur);
    for (const A of arms) { fm(A.sh, Gm.upper, und); fm(A.sh, Gm.upperF, fur); fm(A.el, Gm.fore, und); fm(A.el, Gm.foreF, fur); fm(A.el, Gm.iceA, ice); fm(A.hand, A.s < 0 ? Gm.handO : Gm.handL, skin); }
    for (const l of L) { fm(l.hip, Gm.thigh, und); fm(l.hip, Gm.thighF, fur); fm(l.kn, Gm.shin, und); fm(l.kn, Gm.shinF, fur); fm(l.an, Gm.foot, skin); fm(l.an, Gm.footF, fur); }
    head.position.y = T - 0.02; fm(head, Gm.head, skin); fm(head, Gm.headF, fur); fm(head, Gm.teethU, bone);
    const jaw = joint(head, 0, 0.035, 0.015); fm(jaw, Gm.jaw, skin); fm(jaw, Gm.jawF, fur); fm(jaw, Gm.teethL, bone); J.jaw = jaw;
    for (const s of [-1, 1]) put(head, new THREE.SphereGeometry(0.0095, 8, 6), M.eye, s * 0.046, 0.157, 0.1445);
    const ball = put(spine, ballGeo(), snowMat()); ball.visible = false; ball.name = 'ball';
    const st = {}, all = [root, hips, spine, head, jaw, mane, ...arms.flatMap((A) => [A.sh, A.el, A.hand]), ...L.flatMap((l) => [l.hip, l.kn, l.an])], tr = V(), tl = V(), v1 = V(), pole = V(), pl = V(), inv = new THREE.Matrix4();
    let last = { t: 0 }; const lag = { x: 0, v: 0 };
    const inSpine = (x, y, z, o) => { root.updateMatrix(); inv.copy(root.matrix).invert(); return toSpine(J, o.set(x, y, z).applyMatrix4(inv)); };
    // act: { k, w: its wind-up 0..1, s: seconds since it struck (-1 before) }
    function pose(a, dt, act) {
      const t = a.t || 0, m = b.on ? b.m : c01(a.mv || 0), w = b.on ? b.ph : a.walk || 0, fl = a.flinch || 0, br = sin(t * 1.35 + b.seed), s1 = sin(w), k = act && act.k, aw = act ? act.w : 0, s = act ? act.s : -1, sn = b.sk || 0, fr = b.fk || 0;
      // the snow: down for it (..0.3), packed before the breast (..0.58), back over the shoulder (..0.9); thrown (0..0.1)
      // (heave, at one up in the air: an armful of it, up over the head in both hands (..0.6), and thrown up with the whole back (0..0.1))
      const hv = k === 'heave', over = hv ? (s < 0 ? seg(aw, 0.28, 0.6) : 1 - seg(s, 0, 0.09)) : 0, lob = hv && s >= 0 ? seg(s, 0, 0.1) * (1 - seg(s, 0.34, 0.75)) : 0;
      const th = k === 'snowball', dig = hv ? (s < 0 ? seg(aw, 0, 0.17) * (1 - seg(aw, 0.26, 0.42)) : 0) : th && s < 0 ? seg(aw, 0.0, 0.2) * (1 - seg(aw, 0.3, 0.46)) : 0, pack = th && s < 0 ? seg(aw, 0.3, 0.44) * (1 - seg(aw, 0.58, 0.72)) : 0, cock = th ? (s < 0 ? seg(aw, 0.58, 0.86) : 1 - seg(s, 0, 0.08)) : 0, flg = th && s >= 0 ? seg(s, 0.01, 0.11) * (1 - seg(s, 0.38, 0.8)) : 0;
      // the arm: wound out to its right, then right across before it (0..0.18)
      const sw = k === 'swipe', coil = sw ? (s < 0 ? seg(aw, 0.05, 0.7) : 1) : 0, rel = sw && s >= 0 ? 1 - seg(s, 0.42, 0.85) : 1, cut = sw && s >= 0 ? seg(s, 0, 0.18) : 0, cs = coil * rel, tw = sw ? lerp(-0.85, 0.95, cut) * cs : 0;
      // the bank: both fists up (..0.35), down into the snow (..0.6), leant on; shoved out (0..0.14)
      const sv = k === 'shove', hoist = hv ? over : sv && s < 0 ? seg(aw, 0.02, 0.3) * (1 - seg(aw, 0.36, 0.5)) : 0, dn = sv ? (s < 0 ? seg(aw, 0.36, 0.52) : 1 - seg(s, 0, 0.1)) : 0, out = sv && s >= 0 ? seg(s, 0, 0.13) * (1 - seg(s, 0.55, 1)) : 0, grind = dn * (s < 0 ? c01((aw - 0.55) * 4) : 0) * sin(t * 52) * 0.007;
      const busy = Math.max(dig, pack, cock, flg, cs, hoist, lob, dn, out), still = (1 - m) * (1 - busy), roar = b.roar || 0;
      const g = gait(w, 0.92 * m * (b.on && b.fw < 0 ? -1 : 1) * (1 - 0.8 * busy), 0.13, 0.1);
      const hy = hy0 - 0.075 - 0.035 * Math.abs(cos(w)) * m + 0.006 * br - 0.05 * fl - 0.3 * dig - 0.05 * pack - 0.05 * cock - 0.1 * flg - 0.1 * cs - 0.34 * dn - 0.24 * out + 0.03 * hoist + 0.05 * lob - 0.14 * sn - 0.08 * fr, lz = -0.08 * cock - 0.1 * over + 0.16 * lob + 0.2 * flg + 0.16 * cut * cs - 0.1 * dn + 0.2 * out;
      root.position.set(0, 0, 0); root.rotation.set(0, 0, 0.05 * s1 * m + 0.07 * sn * sin(t * 2.1) + 0.02 * fr * sin(t * 47));
      hips.position.set(0.035 * s1 * m, hy, lz - 0.05); hips.rotation.set(0.1 + 0.05 * m + 0.25 * dig + 0.22 * dn + 0.16 * out, 0.16 * s1 * m + 0.42 * tw - 0.35 * cock + 0.35 * flg, 0.05 * s1 * m);
      spine.rotation.set(0.3 + 0.08 * m + 0.025 * br + 0.5 * dig - 0.06 * pack - 0.36 * cock + 0.36 * flg + 0.1 * cs - 0.4 * hoist - 0.14 * lob + 0.52 * dn + 0.24 * out - 0.34 * fl + 0.28 * sn + 0.18 * fr - 0.36 * roar, -0.2 * s1 * m + 0.62 * tw - 0.5 * cock + 0.5 * flg, 0.1 * s1 * m + 0.14 * fl * (b.seed % 2 < 1 ? 1 : -1) + 0.02 * sin(t * 0.8) * still);
      const lk = Math.floor(t * 0.5 + b.seed), ly = (hsh(lk) - 0.5) * 1.0 * still; b.ly = damp(b.ly === undefined ? 0 : b.ly, ly, 5, dt); const pit = hips.rotation.x + spine.rotation.x;
      head.rotation.set(0.06 - pit * 0.82 + 0.25 * dig + 0.1 * pack + 0.02 * br - 0.3 * fl + 0.5 * sn - 0.2 * roar + 0.22 * dn * (s < 0 ? 0.4 : 1), b.ly - (hips.rotation.y + spine.rotation.y) * 0.85, 0.08 * sin(t * 0.6 + b.seed) * still + 0.2 * sn * sin(t * 2));
      jaw.rotation.x = 0.07 + 0.02 * br + 0.3 * cock + 0.42 * flg + 0.4 * cs * (s < 0 ? 0.5 : 1) + 0.55 * hoist + 0.5 * lob + 0.2 * dn + 0.5 * out + 0.55 * roar + 0.3 * fl + 0.12 * m * Math.abs(s1) + 0.15 * sn;
      const sd = 0.1 + 0.06 * Math.max(dig, cs, dn, out);
      step(L[0], P, hy, g[0] - lz + 0.04 - 0.14 * cock - 0.2 * Math.max(over, lob) - 0.12 * flg - 0.1 * cs - 0.24 * dn - 0.22 * out, g[1], g[2] + 0.35 * out + 0.3 * flg, -sd); step(L[1], P, hy, g[3] - lz + 0.04 + 0.16 * cock + 0.16 * Math.max(over, lob) + 0.26 * flg + 0.22 * cs + 0.14 * dn + 0.26 * out, g[4], g[5], sd); L[0].an.rotation.y = -0.28; L[1].an.rotation.y = 0.28;
      // ---- its arms: hung before it, the knuckles by its knees, swung wide as it walks
      hangAt(J, Ra, 0.93, tr); tr.x -= 0.14 + 0.02 * br; tr.z += 0.17 - 0.24 * s1 * m; tr.y += 0.07 * Math.max(0, -s1) * m; hangAt(J, La, 0.93, tl); tl.x += 0.14 + 0.02 * br; tl.z += 0.17 + 0.24 * s1 * m; tl.y += 0.07 * Math.max(0, s1) * m; pole.set(-0.9, -0.1, -0.7); pl.set(0.9, -0.1, -0.7);
      const go = (o, x, y, z, kk, sp) => { if (kk > 0) { if (sp) inSpine(x, y, z, v1); else v1.set(x, y, z); o.lerp(v1, kk); } };
      if (dig > 0) { const q = 0.1 * sin(c01(aw / 0.34) * PI); go(tr, -0.2 + q, 0.13, 0.62 - q, dig, 1); go(tl, 0.2 - q, 0.13, 0.62 - q, dig, 1); }
      if (pack > 0) { const q = 0.02 * sin(t * 30); go(tr, -0.135 + q, T * 0.5 + q, 0.44, pack); go(tl, 0.135 - q, T * 0.5 - q, 0.44, pack); }
      if (cock > 0) { go(tr, -0.44, T + 0.34, -0.26, cock); pole.lerp(v1.set(-1, -0.1, 0.2), cock); go(tl, 0.26, T * 0.72, 0.62, cock); }
      if (flg > 0) { go(tr, 0.02, hy0 + 0.1, 0.95 + lz, flg, 1); go(tl, 0.46, T * 0.3, -0.25, flg); }
      if (cs > 0) { const u = cut, an = lerp(-1.75, 1.1, u); go(tr, sin(an) * 0.95, lerp(hy0 + 0.35, hy0 - 0.02, sin(u * PI * 0.8)), cos(an) * 0.95 + lz, cs, 1); pole.lerp(v1.set(-0.8, 0.3, -0.5), cs); go(tl, 0.5, T * 0.35, lerp(0.35, -0.3, u), cs * 0.9); }
      if (hoist > 0) { go(tr, -0.3, T + 0.5, 0.1, hoist); go(tl, 0.3, T + 0.5, 0.1, hoist); pole.lerp(v1.set(-1, 0, 0.5), hoist); pl.lerp(v1.set(1, 0, 0.5), hoist); }
      if (lob > 0) { go(tr, -0.24, T + 0.62, 0.5, lob); go(tl, 0.24, T + 0.62, 0.5, lob); pole.lerp(v1.set(-1, -0.2, -0.2), lob); pl.lerp(v1.set(1, -0.2, -0.2), lob); }
      if (dn > 0) { go(tr, -0.3 + grind, 0.1, 0.55 + grind, dn, 1); go(tl, 0.3 + grind, 0.1, 0.55 - grind, dn, 1); } if (out > 0) { go(tr, -0.26, 0.42, 1.15, out, 1); go(tl, 0.26, 0.42, 1.15, out, 1); }
      if (roar > 0) { go(tr, -0.75, T * 0.45, 0.05, roar); go(tl, 0.75, T * 0.45, 0.05, roar); } if (fl > 0) { tr.x -= 0.14 * fl; tl.x += 0.14 * fl; tr.y += 0.1 * fl; tl.y += 0.1 * fl; } tr.y -= 0.08 * sn; tl.y -= 0.08 * sn;
      reach(Ra, P, tr.x, tr.y, tr.z, pole, null, 0.55 * (1 - cs) - 0.3 * pack); reach(La, P, tl.x, tl.y, tl.z, pl, null, -0.55 + 0.3 * pack);
      // what swings on it
      lag.v += (-60 * (lag.x - (0.16 * m * (b.fw < 0 ? -1 : 1) + 0.3 * flg - 0.25 * cock + 0.35 * out - 0.25 * fl)) - 7 * lag.v) * dt; lag.x = cl(lag.x + lag.v * dt, -0.5, 0.5); mane.rotation.set(-lag.x * 0.5 + 0.02 * sin(t * 2.3), 0, 0.05 * s1 * m + 0.04 * sin(t * 1.7) - 0.05 * tw);
      b.big = hv ? 1 : 0; b.ball = hv ? (s < 0 ? seg(aw, 0.12, 0.42) : 0) : th && s < 0.045 && (s >= 0 || aw > 0.24) ? (s >= 0 ? 1 : seg(aw, 0.24, 0.5)) : 0; b.ballK = hv ? 0 : Math.max(cock, s >= 0 ? 1 : 0);
    }
    // (the ball between its two hands as it packs it, in the right one once that goes back: laid after the arms have been)
    const setBall = () => { const k = b.ball || 0; ball.visible = k > 0.02; if (!ball.visible) return; for (const o of [root, hips, spine]) o.updateMatrix(); for (const A of arms) for (const o of [A.sh, A.el, A.hand]) o.updateMatrix(); const at = (A, o) => o.set(A.s * -0.07, -0.16, 0).applyMatrix4(A.hand.matrix).applyMatrix4(A.el.matrix).applyMatrix4(A.sh.matrix); at(Ra, _a); at(La, _b); _a.lerp(_b, 0.5 * (1 - (b.ballK || 0))); ball.position.copy(_a); ball.position.y += 0.16 * k * (b.big || 0); ball.scale.setScalar((0.25 + 0.75 * k) * (b.big ? HV : 1)); ball.rotation.set(k * 3, k * 2, 0); };
    // its last: on its knees, a hand to the floor; then over on its face, the hair settling. k 0..1
    function die(k) {
      const k1 = seg(k, 0, 0.36), k2 = Math.pow(c01((k - 0.42) / 0.32), 2), bn = k > 0.74 ? 0.04 * Math.exp(-(k - 0.74) * 15) * Math.abs(sin((k - 0.74) * 28)) : 0, hy = lerp(hy0 - 0.08, 0.53, k1);
      root.rotation.set(1.3 * k2 - bn, 0.12 * k2, -0.14 * k2); root.position.set(0, 0.2 * k2, 0.05 * k2); hips.position.set(0, hy, 0.03 * k1); hips.rotation.set(0.12 * (1 - k2), 0.1 * k1, 0.06 * k1);
      spine.rotation.set(lerp(0.3, 0.55, k1) - 0.35 * k2, 0.2 * k1, 0.16 * k1 * (1 - k2)); head.rotation.set(lerp(-0.2, 0.35, k1) - 0.5 * k2, -0.75 * k2, 0.2 * k1); jaw.rotation.x = 0.45 * k1 - 0.15 * k2; mane.rotation.set(-0.3 * k2, 0, 0);
      for (const l of L) { l.hip.rotation.set(-0.2 * k1 + 0.1 * k2, 0, l.s * (0.1 + 0.14 * k2)); l.kn.rotation.set(Math.max(0.15, 1.55 * k1 - (l.s < 0 ? 1.25 : 1.05) * k2), 0, 0); l.an.rotation.set(0.95 * k1, l.s * 0.3, 0); }
      for (const A of arms) { const o = A.s < 0 ? tr : tl; hangAt(J, A, 0.9, o); o.x += A.s * 0.12; o.z += 0.2; v1.set(A.s * (A.s < 0 ? 0.3 : 0.72), A.s < 0 ? T + 0.5 : T * 0.45, 0.16); o.lerp(v1, sm(c01(k2 * 1.3))); reach(A, P, o.x, o.y, o.z, pole.set(A.s, 0.1, -0.5), null, 0.5 * -A.s); } b.ball = 0; ball.visible = false;
    }
    const model = {
      J, h: 2.2, r: 0.55, fa: { vy: 0, blood: 0x5a1612 }, ns: b, sag: true, ball, core: { r: 0.25, o: V(0, hy0 + 0.35, 0) },
      hits: [{ n: head, r: 0.165, part: 'head', o: V(0, 0.15, 0.04) }, { n: spine, r: 0.33, part: 'body', o: V(0, 0.36, 0), mid: true }, { n: hips, r: 0.27, part: 'body', o: V(0, 0.0, 0) }].concat(arms.map((A) => ({ n: A.el, r: 0.13, part: 'body', o: V(0, -0.14, 0) })), L.map((l) => ({ n: l.kn, r: 0.13, part: 'body', o: V(0, -0.1, 0) }))),
      orn: { head, back: spine, backZ: [-0.26, -0.26], backY: T * 0.6 }, mats: [fur, ice, bone],
      animate(a) {
        const dt = clock(st, a.t || 0); last = a; if (b.roarT > 0) b.roarT -= dt; b.roar = damp(b.roar || 0, b.roarT > 0 ? 1 : 0, 7, dt);
        pose(a, dt, winding(b, a, dt) > 0 ? { k: 'swipe', w: b.wd, s: -1 } : null); setBall();
        // up out of the drift it lay in: bowed, then drawn up to its height
        if (b.rise < 1) { const k = 1 - sm(b.rise); hips.position.y -= 0.35 * k; spine.rotation.x += 0.75 * k; head.rotation.x += 0.3 * k; }
      },
      strike(k, q) { layOver(all, q, () => pose(last, 0, { k, w: q.w, s: q.k })); setBall(); },
      die(e) { die(c01(e.deathT / 1.15)); }, down(k) { if (k > 0.002) die(k); },
    };
    return model;
  };

  // ---------------------------------------------------------------- 氷柱羽の鷹
  X.PLANCOL.icehawk = { skin: '#7c8aa0', sec: '#2a2c32', rough: 0.75, blood: 0x5a1612, tex: 'skin' };
  const SLATE = [0.235, 0.285, 0.375], PALE = [0.93, 0.95, 0.98], BAR = [0.34, 0.4, 0.5], HY = 0.45, BY = 0.02;
  // a feather along +x from its root, the leading vane to +z: its upper face in top, its lower in bot (each fn(u, o)), drooping to its end
  function plume(L, W, top, bot, o) {
    o = o || {}; const n = o.n || 8, pos = [], col = [], uv = [], c = [0, 0, 0], wd = (u) => W * (u < 0.1 ? 0.5 + u * 5 : 1) * (u > (o.pt || 0.72) ? Math.pow(Math.max(0, 1 - (u - (o.pt || 0.72)) / (1 - (o.pt || 0.72))), 0.55) : 1), y = (u) => (o.dr === undefined ? -0.05 : o.dr) * L * u * u;
    const vt = (u, s, up) => { const w = s > 0 ? wd(u) * 0.4 : s < 0 ? -wd(u) * 0.6 : 0; pos.push(u * L, y(u) + (up ? 0.0016 : -0.0016) - Math.abs(w) * 0.16, w); (up ? top : bot)(u, c); const k = s ? 1 : 0.72; col.push(lin(c[0] * k), lin(c[1] * k), lin(c[2] * k)); uv.push(u * 3, w * 9); };
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; for (const s of [1, -1]) for (const up of [true, false]) { const Q = [[a, 0], [b, 0], [b, s], [a, 0], [b, s], [a, s]]; if ((s > 0) === up) Q.reverse(); for (const [u, q] of Q) vt(u, q, up); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
  }
  // a blade of ice in a feather's place: long and thin, an edge to either side, a ridge along it
  function blade(L, W, sd) {
    const n = 5, pos = [], ring = []; for (let i = 0; i <= n; i++) { const u = i / n, w = W * (i === n ? 0.02 : (0.55 + 0.9 * u - 1.25 * u * u) * (0.85 + 0.3 * hsh(sd + i))), h = w * 0.3, y = -0.04 * L * u * u; ring.push([[u * L, y, w * 0.5], [u * L, y + h, 0.08 * w], [u * L, y, -w * 0.6], [u * L, y - h, 0.08 * w]]); }
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const a = ring[i][j], b = ring[i][(j + 1) % 4], c = ring[i + 1][j], d = ring[i + 1][(j + 1) % 4]; pos.push(...a, ...b, ...c, ...b, ...d, ...c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return paint(g, (x, y, z, nx, ny, nz, o) => { icy(x, y, z, nx, ny, nz, o); const f = 1 - c01(x / L * 2.6); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], 0.96, f * 0.85); }, 6);
  }
  const lay = (f, r, a, tilt) => xf(f, r, [tilt || 0, -a, 0]);
  const hawkGeo = () => gk('ns_hawk', () => {
    const S = SS(), Gm = {}, bars = (c, k, n, tip) => (u, o) => { const b = Math.pow(0.5 + 0.5 * sin(u * n * TAU + 1), 3) * k, t = tip ? c01((u - 0.86) * 9) : 0; for (let i = 0; i < 3; i++) o[i] = lerp(lerp(c[i], BAR[i] * 0.8, b), PALE[i], t); };
    const upC = (d) => bars(SLATE.map((v) => v * d), 0.55, 4, true), dnC = bars(PALE, 0.8, 4, false);
    // (the coat in rows, each a step over the next)
    const tier = (x, y, z, f) => 0.005 * ((z * f + 0.4 * sin(Math.atan2(x, y) * 9)) - Math.floor(z * f + 0.4 * sin(Math.atan2(x, y) * 9)));
    const coatC = (x, y, z, nx, ny, nz, o) => { const k = 0.85 + 0.3 * fbm(x * 30, y * 30, z * 30), up = c01(ny * 1.6 + 0.35 + y * 2), fl = Math.pow(0.5 + 0.5 * sin(z * 95 + 3 * sin(x * 50)), 4) * (0.5 + 0.5 * sin(x * 130)) * 0.85; for (let i = 0; i < 3; i++) o[i] = lerp(lerp(PALE[i], BAR[i] * 0.55, c01(fl)), SLATE[i] * (0.9 + 0.25 * sin(z * 60)), up) * k; };
    Gm.body = sculpt((x, y, z) => { let d = S.ell(x, y, z, 0, 0, 0.02, 0.1, 0.1, 0.2); d = S.smin(d, S.ell(x, y, z, 0, -0.02, 0.09, 0.105, 0.105, 0.12), 0.05); d = S.smin(d, S.ell(x, y, z, 0, 0.01, -0.19, 0.055, 0.04, 0.13), 0.05); d = S.smin(d, S.ell(Math.abs(x), y, z, 0.06, 0.045, 0.085, 0.055, 0.045, 0.09), 0.03); return d + tier(x, y, z, 15); }, [-0.16, -0.16, -0.35], [0.16, 0.14, 0.25], 0.0115, coatC, 6);
    // (its breast and back in small feathers, each dark before its pale edge, lying from the head to the tail)
    const coatF = (g0, n, sd, L, den) => { const g = g0.index ? g0.toNonIndexed() : g0, P = g.attributes.position, N = g.attributes.normal, T = P.count / 3, Q = [], m = new THREE.Matrix4(), x = V(), y = V(), z = V(), c = [0, 0, 0]; let got = 0; for (let q = 0; got < n && q < n * 12; q++) { const i = Math.floor(hsh(sd + q * 1.71) * T) * 3; x.fromBufferAttribute(P, i); y.fromBufferAttribute(N, i).normalize(); if (!den(x.x, x.y, x.z)) continue; got++; const at = x.clone(); coatC(at.x, at.y, at.z, y.x, y.y, y.z, c); const up = y.y > 0.25, kk = 0.85 + 0.3 * hsh(sd + q * 3.3), body = up ? SLATE.map((v) => v * kk) : PALE.map((v) => v * (0.9 + 0.1 * kk)), f = (u, o) => { const b = u > 0.5 && u < 0.84 ? 1 : 0; for (let j = 0; j < 3; j++) o[j] = up ? (u > 0.86 ? BAR[j] * 1.5 : body[j]) : b ? BAR[j] * 0.75 : body[j]; }; x.set(-at.x * 0.3, 0, -1).addScaledVector(y, -y.dot(x.set(-at.x * 0.3, 0, -1))).normalize(); z.crossVectors(x, y); m.makeBasis(x, y, z).setPosition(at.addScaledVector(y, 0.0025)); Q.push(plume(L * (0.85 + 0.3 * hsh(sd + q * 4.1)), L * 0.62, f, f, { n: 4, pt: 0.55, dr: -0.02 }).applyMatrix4(m)); } return cmerge(Q); };
    Gm.bodyF = coatF(Gm.body, 190, 3, 0.058, (x, y, z) => z < 0.2 && z > -0.27);
    Gm.neck = sculpt((x, y, z) => S.cone(x, y, z, 0, -0.01, -0.05, 0, 0.02, 0.07, 0.078, 0.056) + tier(x, y, z, 24), [-0.11, -0.11, -0.15], [0.11, 0.11, 0.15], 0.0105, coatC, 7);
    Gm.head = sculpt((x, y, z) => { let d = S.ell(x, y, z, 0, 0.012, 0.0, 0.052, 0.049, 0.064); d = S.smin(d, S.ell(x, y, z, 0, 0.008, 0.045, 0.034, 0.034, 0.035), 0.02); d = S.smin(d, S.cap(Math.abs(x), y, z, 0.03, 0.034, 0.048, 0.044, 0.036, 0.0, 0.0125), 0.01); return S.smax(d, -S.ell(Math.abs(x), y, z, 0.048, 0.016, 0.03, 0.014, 0.011, 0.015), 0.006); }, [-0.08, -0.07, -0.1], [0.08, 0.09, 0.11], 0.0062, (x, y, z, nx, ny, nz, o) => { const ax = Math.abs(x), k = 0.85 + 0.3 * vn(x * 90, y * 90, z * 90), mo = c01((0.019 - Math.abs(z - 0.022 + y * 0.2)) * 130) * c01((0.012 - y) * 90), dk = Math.max(c01((y - 0.018) * 60), mo); for (let i = 0; i < 3; i++) o[i] = lerp(PALE[i], SLATE[i] * 0.62, dk) * k * (ax > 2 ? 0 : 1); }, 9);
    const horn = (x, y, z, nx, ny, nz, o) => { if (z < 0.072) { o[0] = 0.86; o[1] = 0.66; o[2] = 0.2; } else { const k = c01((z - 0.07) * 26); o[0] = lerp(0.5, 0.12, k); o[1] = lerp(0.53, 0.13, k); o[2] = lerp(0.58, 0.16, k); } };
    Gm.bill = sculpt((x, y, z) => { const q = x / 0.72; return S.smax(S.smin(S.chain(q, y, z, [[0, 0.004, 0.055], [0, 0.007, 0.08], [0, -0.006, 0.105], [0, -0.03, 0.108]], 0.0235, 0.004, 0.004, 1), S.ell(q, y, z, 0, 0.0, 0.066, 0.022, 0.02, 0.018), 0.008), -(y + 0.012) - 4 * Math.max(0, z - 0.098), 0.002); }, [-0.03, -0.045, 0.03], [0.03, 0.035, 0.125], 0.0036, horn, 12);
    Gm.bill = cmerge([Gm.bill, pupils(0.0415, 0.0165, 0.032, 0.0055, [0.0048, 0.0003, 0.0024])]);
    Gm.jaw = sculpt((x, y, z) => S.smax(S.cone(x / 0.7, y, z, 0, -0.002, 0, 0, 0, 0.052, 0.015, 0.005), y, 0.002), [-0.025, -0.025, -0.02], [0.025, 0.015, 0.065], 0.0036, (x, y, z, nx, ny, nz, o) => { o[0] = 0.3; o[1] = 0.31; o[2] = 0.35; }, 12);
    // the crest: shards swept back from the brow
    Gm.crest = cmerge([[0, 0.05, 0.02, 0.17, 0.2], [0, 0.05, -0.015, 0.21, 0.05], [0, 0.04, -0.045, 0.17, -0.12], [0.022, 0.045, 0.0, 0.14, 0.1], [-0.022, 0.045, 0.0, 0.15, 0.12], [0.03, 0.03, -0.035, 0.12, -0.06], [-0.03, 0.03, -0.035, 0.115, -0.08]].map(([x, y, z, l, a], i) => xf(blade(l, 0.032, i * 3), [x, y, z], [0, PI / 2 + x * -7, 0]).applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationX(a + 0.25)).multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z)))));
    // a wing, built for +x: the arm with its secondaries and two rows of coverts; the hand, its inner quills feathers, its six outer ones ice
    const wing = (sd) => {
      const A = [sculpt((x, y, z) => S.smin(S.cap(x, y / 0.6, z, 0, 0, 0, 0.17, 0, 0.04, 0.04), S.cap(x, y / 0.6, z, 0.17, 0, 0.04, 0.34, 0, 0.0, 0.027), 0.03) + tier(y, x, z, 30) * 0.5, [-0.05, -0.04, -0.06], [0.38, 0.04, 0.09], 0.0105, coatC, 6)], I = [], Hn = [sculpt((x, y, z) => S.cap(x, y / 0.6, z, 0, 0, 0, 0.13, 0, -0.012, 0.023), [-0.04, -0.03, -0.05], [0.17, 0.03, 0.04], 0.0095, coatC, 6)];
      for (let i = 0; i < 10; i++) A.push(lay(plume(0.25 - 0.004 * i, 0.062, upC(0.82 + 0.2 * hsh(i + sd)), dnC), [0.015 + i * 0.035, -0.006 - i * 0.0006, 0.01], -PI / 2 + 0.025 * i + (hsh(i + sd + 4) - 0.5) * 0.05, -0.04));
      for (let i = 0; i < 9; i++) A.push(lay(plume(0.15, 0.055, upC(1.05 + 0.2 * hsh(i + 30)), dnC, { n: 6 }), [0.02 + i * 0.039, 0.008, 0.024], -PI / 2 + 0.03 * i, -0.08));
      for (let i = 0; i < 9; i++) A.push(lay(plume(0.085, 0.05, upC(1.3 + 0.2 * hsh(i + 50)), dnC, { n: 4 }), [0.015 + i * 0.039, 0.018, 0.04], -PI / 2 + 0.05, -0.12));
      for (let i = 0; i < 9; i++) A.push(lay(plume(0.12, 0.055, dnC, dnC, { n: 5 }), [0.02 + i * 0.039, -0.018, 0.026], -PI / 2 + 0.03 * i, 0.06));
      for (let i = 0; i < 10; i++) { const k = i / 9, a = -PI / 2 + 0.24 + k * 1.14, L = 0.27 + 0.19 * sin(Math.min(1, k * 1.05) * PI * 0.56), at = [0.008 + k * 0.115, -0.004 - k * 0.003, 0.002]; if (i < 4) Hn.push(lay(plume(L, 0.062, upC(0.85 + 0.15 * hsh(i + sd + 70)), dnC), at, a, 0.02)); else I.push(lay(blade(L * (0.94 + 0.12 * hsh(i + sd)), 0.058, i + sd), at, a, 0.05 * k)); }
      for (let i = 0; i < 8; i++) { const k = i / 7; Hn.push(lay(plume(0.13, 0.05, upC(1.1), dnC, { n: 5 }), [0.004 + k * 0.11, 0.009, 0.012], -PI / 2 + 0.3 + k * 1.1, -0.06)); }
      const g = [cmerge(A), cmerge(Hn), cmerge(I)]; return sd ? g.map(flipX) : g;
    };
    [Gm.wRa, Gm.wRh, Gm.wRi] = wing(0); [Gm.wLa, Gm.wLh, Gm.wLi] = wing(5);
    const tail = (sd) => { const F = [], I = []; for (let i = 0; i < 5; i++) { const L = 0.3 - i * 0.012, a = -PI / 2 + 0.05 * i; F.push(lay(plume(L, 0.058, upC(0.95), dnC), [0.009 * i, -0.002 * i, 0], a, 0)); I.push(lay(blade(0.13, 0.036, i + sd + 20), [0.009 * i + cos(a) * L * 0.84, -0.002 * i - 0.034 * L, sin(a) * L * 0.84], a, 0)); } const g = [cmerge(F), cmerge(I)]; return sd ? g.map(flipX) : g; };
    [Gm.tRf, Gm.tRi] = tail(0); [Gm.tLf, Gm.tLi] = tail(5);
    Gm.thigh = sculpt((x, y, z) => S.cone(x, y, z, 0, 0, 0, 0, -0.1, 0.0, 0.05, 0.026) + tier(x, z, y, 32), [-0.07, -0.15, -0.07], [0.07, 0.07, 0.07], 0.0105, coatC, 8);
    Gm.shank = cmerge([sculpt((x, y, z) => S.cap(x, y, z, 0, -0.1, 0, 0, -0.17, 0.008, 0.0125) + 0.0014 * sin(y * 260), [-0.025, -0.2, -0.025], [0.025, -0.08, 0.035], 0.0062, (x, y, z, nx, ny, nz, o) => { o[0] = 0.8; o[1] = 0.64; o[2] = 0.26; }, 12)]);
    // the foot: four yellow toes, each ending in a hook of ice longer than itself
    const toe = (a, L) => { const d = [sin(a), cos(a)], P = [[0, 0, 0], [d[0] * L * 0.5, 0.008, d[1] * L * 0.5], [d[0] * L, -0.006, d[1] * L]], f = new THREE.ConeGeometry(0.0125, 0.075, 5); f.translate(0, 0.03, 0); return [P, xf(f, [d[0] * L, -0.008, d[1] * L], [PI - 0.55 * d[1], 0, 0.55 * d[0]])]; }, toes = [toe(-0.6, 0.062), toe(0, 0.072), toe(0.6, 0.062), toe(PI, 0.05)];
    Gm.foot = sculpt((x, y, z) => { let d = S.sph(x, y, z, 0, 0, 0, 0.016); for (const [P] of toes) d = S.smin(d, S.chain(x, y, z, P, 0.0115, 0.009, 0.004, 1), 0.006); return d; }, [-0.07, -0.03, -0.08], [0.07, 0.03, 0.1], 0.0072, (x, y, z, nx, ny, nz, o) => { const k = 0.85 + 0.25 * sin(Math.hypot(x, z) * 300); o[0] = 0.8 * k; o[1] = 0.64 * k; o[2] = 0.26 * k; }, 12);
    Gm.claws = paint(cmerge(toes.map((q) => q[1])), icy, 6);
    return named(Gm);
  });
  B.icehawk = function (root, M) {
    const Gm = hawkGeo(), fm = coat(M.skin, null, { roughness: 0.8 }), bm = coat(M.sec, null, { roughness: 0.42 }), ice = iceMat(M), b = feeder(2), ft = G.GFX.tex ? G.GFX.tex('fur') : null; if (ft) { fm.normalMap = ft.normalMap; fm.normalScale = new THREE.Vector2(0.35, 0.35); } M.eye.emissiveIntensity = 0.7;
    const body = joint(root, 0, HY, 0); put(body, Gm.body, fm); put(body, Gm.bodyF, fm); const neck = joint(body, 0, 0.045, 0.175); put(neck, Gm.neck, fm); const head = joint(neck, 0, 0.035, 0.085); put(head, Gm.head, fm); put(head, Gm.bill, bm); put(head, Gm.crest, ice); const jaw = joint(head, 0, -0.012, 0.05); put(jaw, Gm.jaw, bm);
    for (const s of [-1, 1]) put(head, new THREE.SphereGeometry(0.0095, 8, 6), M.eye, s * 0.0415, 0.0165, 0.032);
    const wings = [-1, 1].map((s) => { const sh = joint(body, s * 0.085, 0.05, 0.085), tip = joint(sh, s * 0.34, 0, 0); put(sh, s > 0 ? Gm.wRa : Gm.wLa, fm); put(tip, s > 0 ? Gm.wRh : Gm.wLh, fm); put(tip, s > 0 ? Gm.wRi : Gm.wLi, ice); return { s, sh, tip }; });
    const tail = joint(body, 0, 0.012, -0.27), tails = [-1, 1].map((s) => { const tj = joint(tail, s * 0.006, 0, 0); put(tj, s > 0 ? Gm.tRf : Gm.tLf, fm); put(tj, s > 0 ? Gm.tRi : Gm.tLi, ice); return { s, tj }; });
    const legs = [-1, 1].map((s) => { const hip = joint(body, s * 0.05, -0.075, -0.02); put(hip, Gm.thigh, fm); put(hip, Gm.shank, bm); const foot = joint(hip, 0, -0.175, 0.008); put(foot, Gm.foot, bm); put(foot, Gm.claws, ice); return { s, hip, foot }; });
    const J = { body, neck, head, jaw, wings, tail, legs }, all = [body, neck, head, jaw, tail, ...wings.flatMap((w) => [w.sh, w.tip]), ...tails.map((t) => t.tj), ...legs.flatMap((l) => [l.hip, l.foot])], st = { ph: 0, gl: 0 };
    let last = { t: 0 };
    function pose(a, dt, act) {
      const t = a.t || 0, m = b.on ? b.m : c01(a.mv || 0), fl = a.flinch || 0, k = act && act.k, aw = act ? act.w : 0, s = act ? act.s : -1, sn = b.sk || 0, fr = b.fk || 0;
      // stoop: up on deep beats (..0.75), the wings shut (..1); the dive; down (at b.down, told by stoopAt): held by its talons, beating to get loose
      const so = k === 'stoop', climb = so && s < 0 ? seg(aw, 0, 0.25) * (1 - seg(aw, 0.72, 0.95)) : 0, hit = so && s >= 0 && b.landT !== undefined ? t - b.landT : -1, dive = k === 'dive' ? aw : so ? (s < 0 ? seg(aw, 0.72, 1) : hit < 0 ? 1 : 1 - seg(hit, 0, 0.1)) : 0, held = hit >= 0 ? seg(hit, 0, 0.09) * (1 - seg(hit, 1.25, 1.55)) : 0;
      // quills: hung upright on the air, the wings drawn up and back, shaking; thrown forward (0..0.1); then hovering
      const qu = k === 'quills', rear = qu ? (s < 0 ? seg(aw, 0, 0.5) : 1 - seg(s, 0, 0.08)) : 0, shk = qu && s < 0 ? c01((aw - 0.45) * 3) * sin(t * 61) : 0, flg = qu && s >= 0 ? seg(s, 0, 0.1) * (1 - seg(s, 0.2, 0.5)) : 0, hov = qu && s >= 0 ? seg(s, 0.25, 0.55) : 0;
      const busy = Math.max(climb, dive, held, rear, flg, hov, sn), gw = (1 - busy) * c01(0.45 + 1.7 * sin(t * 0.5 + b.seed)) * (0.35 + 0.65 * m); st.gl = damp(st.gl, gw, 4, dt); const gl = st.gl;
      if (dt) st.ph += dt * (7.5 + 5 * climb + 9 * held + 4.5 * hov + 3 * (1 - m) * (1 - busy) + 3 * sn); const f = sin(st.ph), up = cos(st.ph), amp = lerp(0.72, 0.05, gl) * (1 - dive) * (1 - rear) * (1 - flg) * (1 + 0.35 * climb) * (1 - 0.3 * held);
      const bank = cl(-(b.tw || 0) * 0.22, -0.7, 0.7) * (1 - busy);
      for (const { s: q, sh, tip } of wings) {
        sh.rotation.z = q * (0.1 + 0.08 * gl + amp * f - 0.12 * dive + 0.62 * held + 0.95 * rear + 0.05 * shk - 0.35 * flg + 0.35 * fl - 0.2 * sn);
        sh.rotation.y = q * (0.05 - 0.14 * up * amp + 1.02 * dive + 0.3 * held + 0.42 * rear - 0.75 * flg + 0.06 * gl); sh.rotation.x = 0.14 * up * amp + 0.25 * held - 0.3 * rear + 0.35 * flg;
        tip.rotation.y = q * (0.12 + Math.max(0, up) * 0.75 * amp + 1.15 * dive + 0.3 * held + 0.2 * rear - 0.3 * flg + 0.1 * gl); tip.rotation.z = q * (0.42 * amp * sin(st.ph - 0.7) + 0.1 * gl + 0.06 * shk - 0.1 * dive);
      }
      body.position.set(0, lerp(HY - 0.045 * f * amp, BY + 0.018 * f, held) + 0.1 * rear - 0.08 * flg - 0.05 * sn, -0.12 * rear + 0.14 * flg);
      body.rotation.set(0.06 + 0.16 * m * (1 - busy) * (b.fw < 0 ? -1 : 1) - 0.55 * climb + 0.98 * dive - 0.62 * held - 0.85 * rear + 0.15 * flg - 0.5 * hov - 0.4 * fl + 0.5 * sn, 0.1 * held * sin(t * 13), bank + 0.05 * sin(t * 0.9) * gl + 0.28 * fl * (b.seed % 2 < 1 ? 1 : -1) + 0.14 * held * sin(t * 17) + 0.3 * sn * sin(t * 3) + 0.03 * fr * sin(t * 50));
      tail.rotation.x = 0.04 + 0.06 * sin(t * 1.2) + 0.5 * Math.max(held, rear, hov, climb * 0.6) - 0.12 * up * amp - 0.1 * dive; for (const { s: q, tj } of tails) tj.rotation.y = -q * (0.07 + 0.06 * gl + 0.34 * Math.max(held, rear, hov, climb) - 0.05 * dive + 0.1 * Math.abs(bank));
      const lk = Math.floor(t * 1.1 + b.seed), ly = (hsh(lk) - 0.5) * 1.1 * (1 - busy); b.ly = damp(b.ly || 0, ly, 13, dt); const pit = body.rotation.x;
      neck.rotation.set(-0.35 * pit * (1 - dive) + 0.25 * gl + 0.35 * climb - 0.3 * dive + 0.35 * held + 0.3 * held * Math.max(0, sin(t * 11)) - 0.3 * fl + 0.5 * sn, b.ly * 0.5 + 0.2 * held * sin(t * 7), 0); head.rotation.set(-0.45 * pit * (1 - dive) + 0.22 * gl + 0.2 * climb - 0.35 * dive, b.ly * 0.6, 0.06 * sin(t * 0.7) - bank * 0.5);
      jaw.rotation.x = 0.03 + 0.4 * Math.max(climb, rear, flg) + 0.45 * held * (sin(t * 9) > 0 ? 1 : 0.2) + 0.3 * fl + 0.25 * sn;
      const tal = Math.max(dive * (s >= 0 ? seg(s, 0.05, 0.2) : 0), held, 0.6 * rear, 0.5 * hov);
      for (const l of legs) { l.hip.rotation.set(lerp(1.3, -0.55, tal) + 0.62 * held - 0.5 * dive * tal, 0, -l.s * (0.03 + 0.16 * tal) * -1); l.foot.rotation.set(lerp(0.9, -0.2, tal) + 0.2 * held, 0, 0); }
      b.held = held;
    }
    function die(T) {
      const k = seg(T, 0, 0.35), g = seg(T, 0.3, 0.62), w = (1 - g) * sin(T * 21) * 0.4;
      body.position.set(0, lerp(HY, -0.155, g), 0); body.rotation.set(0.5 * k * (1 - g) + 0.12 * g, 1.6 * k, lerp(0.8 * k, 2.55, g));
      const [l, r] = wings; l.sh.rotation.set(0.1 * k, -l.s * -0.35 * k, l.s * (0.5 * k * (1 - g) - 0.28 * g + w)); l.tip.rotation.set(0, l.s * (0.5 * k), l.s * (-0.35 * g)); r.sh.rotation.set(0, r.s * 0.75 * k, r.s * (0.9 * k * (1 - g) + 0.35 * g - w)); r.tip.rotation.set(0, r.s * 1.25 * k, r.s * -0.2 * g);
      neck.rotation.set(0.75 * k, 0.5 * k, 0); head.rotation.set(0.5 * k, 0.5 * k, 0.4 * k); jaw.rotation.x = 0.4 * k; tail.rotation.x = 0.2 * k; for (const { s: q, tj } of tails) tj.rotation.y = -q * 0.14; for (const q of legs) { q.hip.rotation.set(0.25 + q.s * 0.25, 0, q.s * 0.15); q.foot.rotation.set(1.1, 0, 0); }
    }
    const model = {
      J, h: 0.9, r: 0.5, fly: true, fa: { vy: 0, blood: 0x5a1612 }, ns: b, ice,
      hits: [{ n: head, r: 0.11, part: 'head', o: V(0, 0.01, 0.03) }, { n: body, r: 0.19, part: 'body', o: V(0, 0, 0.03), mid: true }, { n: body, r: 0.13, part: 'body', o: V(0, 0, -0.2) }].concat(wings.flatMap((w) => [{ n: w.sh, r: 0.15, part: 'body', o: V(w.s * 0.2, 0, -0.08) }, { n: w.tip, r: 0.14, part: 'body', o: V(w.s * 0.14, 0, -0.12) }])),
      orn: { head, back: body, backZ: [0, 0], backY: 0.1 }, mats: [ice],
      animate(a) { const dt = clock(st, a.t || 0); last = a; b.dv = damp(b.dv || 0, b.sw || b.vy < -5 ? 1 : 0, 16, dt); pose(a, dt, winding(b, a, dt) > 0 ? { k: 'quills', w: b.wd, s: -1 } : b.dv > 0.03 ? { k: 'dive', w: b.dv, s: 0.1 } : null); /* (shut wings for its dive at a body in the air: skyhunt.js) */ if (b.rise < 1) { const k = 1 - sm(b.rise); for (const w of wings) { w.sh.rotation.y += w.s * 0.9 * k; w.tip.rotation.y += w.s * 1.1 * k; } } },
      strike(k, q) { layOver(all, q, () => pose(last, 0, { k, w: q.w, s: q.k })); },
      die(e) { root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); die(e.deathT); }, down(k) { if (k > 0.002) die(k * 0.9); },
    };
    return model;
  };

  // ---------------------------------------------------------------- the sounds (made of audio.js's pieces)
  const mk = (pos, dur, vol, fn) => { if (G.sfx && G.sfx.make) G.sfx.make(pos, dur, vol, fn); };
  const camD = (p) => p.distanceTo(G.camera.position), S = MV.S;
  // crunch: snow trodden or packed; clink: a splinter of ice; whoomp: a mass of snow let go
  const crunch = (k, t, d, g) => { const n = Math.max(3, Math.round(d * 70)); k.nz({ t, buf: 'brown', f: [['lowpass', 340]], g: g * 0.8, a: 0.004, d: d * 0.7 }); for (let i = 0; i < n; i++) k.nz({ t: t + d * Math.pow(i / n, 0.8), f: [['bandpass', k.vr(2300, 0.4), 2.2]], g: g * (0.25 + 0.4 * Math.random()), a: 0.001, d: 0.014 }); };
  const clink = (k, t, f, g) => { for (const [m, q] of [[1, 1], [2.76, 0.5], [5.4, 0.25]]) k.tn({ t, type: 'sine', f0: f * m, f1: f * m * 0.995, g: g * 0.3 * q, a: 0.0006, d: 0.16 / m + 0.03 }); k.nz({ t, f: [['highpass', 5200]], g: g * 0.4, a: 0.0005, d: 0.012 }); };
  const whoomp = (k, t, g) => { k.nz({ t, buf: 'brown', f: [['lowpass', 520, 0.7, 160, 0.3]], g, a: 0.002, d: 0.28 }); k.nz({ t, buf: 'pink', f: [['bandpass', 1500, 0.7, 600, 0.25]], g: g * 0.5, a: 0.004, d: 0.22 }); k.tn({ t, f0: 84, f1: 38, g: g * 0.7, a: 0.001, d: 0.16 }); };
  S.nsStep = (pos, v) => mk(pos, 0.25, 0.42 * v, (k) => { k.tn({ t: k.t, f0: 62, f1: 36, g: 0.7, a: 0.002, d: 0.08 }); crunch(k, k.t, 0.11, 0.8); });
  S.nsScoop = (pos) => mk(pos, 1, 0.65, (k) => { crunch(k, k.t + 0.08, 0.24, 1); for (let i = 0; i < 3; i++) crunch(k, k.t + 0.42 + i * 0.1, 0.07, 0.75); });
  S.nsThrow = (pos) => mk(pos, 0.45, 0.9, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 360, 0.9, 1500, 0.13]], g: 1, a: 0.05, d: 0.16 }); });
  S.nsSplat = (pos) => mk(pos, 0.7, 1, (k) => { whoomp(k, k.t, 1); crunch(k, k.t + 0.03, 0.22, 0.6); });
  S.nsSwipe = (pos) => mk(pos, 0.5, 1, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 260, 0.8, 1100, 0.16]], g: 1, a: 0.06, d: 0.2 }); crunch(k, k.t + 0.07, 0.16, 0.45); });
  S.nsDig = (pos) => mk(pos, 1.1, 0.8, (k) => { whoomp(k, k.t + 0.48, 0.7); crunch(k, k.t + 0.5, 0.5, 0.8); });
  S.nsShove = (pos) => mk(pos, 1.5, 1, (k) => { whoomp(k, k.t, 1); k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 700, 0.8, 260, 1]], g: 0.9, a: 0.1, d: 1 }); crunch(k, k.t, 0.95, 0.55); });
  const growl = (pos, v, p, d) => { if (G.sfx && G.sfx.make) mk(pos, d + 0.2, 0.7 * v, (k) => { const f = k.vr(58, 0.1) * p; for (const [m, g, q] of [[1, 0.5, 620], [1.505, 0.3, 480], [2.02, 0.2, 1100]]) k.tn({ t: k.t, type: 'sawtooth', lp: q, f0: f * m * 0.86, f1: f * m * 1.12, fd: d * 0.45, g, a: d * 0.18, d: d * 0.8 }); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 430 * p, 2.2, 640 * p, d * 0.4]], g: 0.55, a: d * 0.2, d: d * 0.7 }); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 1250 * p, 3, 900 * p, d]], g: 0.2, a: d * 0.2, d: d * 0.6 }); }); };
  const scream = (pos, v, p) => mk(pos, 0.75, 0.5 * v, (k) => { const f = k.vr(2350, 0.06) * p; for (const [m, g] of [[1, 0.24], [1.012, 0.16], [2.01, 0.07]]) k.tn({ t: k.t, type: 'sawtooth', lp: 6200, f0: f * m * 0.9, f1: f * m * 0.66, fd: 0.5, g, a: 0.03, d: 0.5 }); k.nz({ t: k.t, f: [['bandpass', f * 1.3, 7, f * 0.9, 0.5]], g: 0.5, a: 0.03, d: 0.45 }); });
  S.nsBeat = (pos, v) => mk(pos, 0.3, 0.3 * v, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', k.vr(300, 0.2), 0.8, 620, 0.1]], g: 1, a: 0.04, d: 0.12 }); if (Math.random() < 0.4) clink(k, k.t + 0.05, k.vr(3600, 0.3), 0.25); });
  S.nsStoop = (pos) => mk(pos, 0.6, 0.95, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 900, 1.1, 2900, 0.3]], g: 1, a: 0.1, d: 0.3 }); });
  S.nsFreeze = (pos) => mk(pos, 0.9, 1, (k) => { whoomp(k, k.t, 0.8); for (let i = 0; i < 9; i++) clink(k, k.t + 0.16 * Math.random(), k.vr(2400, 0.5), 0.8); });
  S.nsRaise = (pos) => mk(pos, 0.95, 0.6, (k) => { for (let i = 0; i < 12; i++) clink(k, k.t + 0.8 * Math.sqrt(i / 12), 1800 + i * 190, 0.25 + 0.03 * i); });
  S.nsQuills = (pos) => mk(pos, 0.6, 0.95, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 500, 0.9, 2300, 0.14]], g: 1, a: 0.04, d: 0.16 }); for (let i = 0; i < 5; i++) { k.nz({ t: k.t + i * 0.02, f: [['bandpass', k.vr(4300, 0.2), 4, 2500, 0.2]], g: 0.35, a: 0.01, d: 0.16 }); } });
  S.nsStick = (pos) => mk(pos, 0.5, 0.75, (k) => { for (let i = 0; i < 5; i++) { clink(k, k.t + i * 0.025, k.vr(2100, 0.25), 0.8); crunch(k, k.t + i * 0.025, 0.03, 0.5); } });
  S.nsBurst = (pos) => mk(pos, 0.9, 1, (k) => { whoomp(k, k.t, 0.7); for (let i = 0; i < 22; i++) clink(k, k.t + 0.3 * Math.pow(Math.random(), 1.6), k.vr(2700, 0.5), 0.75); k.nz({ t: k.t, f: [['bandpass', 3800, 1, 1900, 0.2]], g: 0.8, a: 0.001, d: 0.16 }); });
  if (G.sfx && G.sfx.monster) {
    const mon0 = G.sfx.monster, die0 = G.sfx.monsterDie;
    G.sfx.monster = function (pos, kind, pitch, vol) { if (kind === 'yeti') return growl(pos, vol || 1, pitch || 1, 0.8); if (kind === 'icehawk') return scream(pos, vol || 1, pitch || 1); return mon0.apply(this, arguments); };
    G.sfx.monsterDie = function (pos, kind, pitch) { if (kind === 'yeti') return growl(pos, 1.1, 0.72, 1.3); if (kind === 'icehawk') return scream(pos, 1, 0.8); return die0.apply(this, arguments); };
  }

  // ---------------------------------------------------------------- what comes off them, on every screen
  const FX = () => G.fx;
  // flakes of snow, a cloud of it, splinters of ice
  const flakes = (p, d, n, v, r) => { const q = r || 0.15; for (let i = 0; i < n; i++) FX().norm.spawn(p.x + R(-q, q), p.y + R(-q, q), p.z + R(-q, q), (d ? d.x : 0) + R(-v, v), (d ? d.y : 0) + R(0, v), (d ? d.z : 0) + R(-v, v), R(0.45, 1), R(0.03, 0.08), 0.03, 1.25, 1.3, 1.38, 0.95, 4.5, 1.6); };
  const cloud = (p, d, n, v, r, a) => { const q = r || 0.2; for (let i = 0; i < n; i++) { const g = R(0.62, 1); FX().norm.spawn(p.x + R(-q, q), p.y + R(-q * 0.4, q * 0.6), p.z + R(-q, q), (d ? d.x : 0) + R(-v, v), (d ? d.y : 0) + R(0, v * 0.6), (d ? d.z : 0) + R(-v, v), R(0.5, 1.1), R(0.16, 0.3), R(0.6, 1), 1.2 * g, 1.28 * g, 1.42 * (0.3 + 0.7 * g), a || 0.4, 0.5, 2.4); } };
  const splinters = (p, n, v) => { for (let i = 0; i < n; i++) FX().drops.spawn(p.x + R(-0.1, 0.1), p.y + R(-0.05, 0.1), p.z + R(-0.1, 0.1), R(-v, v), R(0.2, 1) * v, R(-v, v), R(0.3, 0.7), R(0.012, 0.03), 0.62, 0.86, 1, 9.8, 0.4, 0.05); };
  const SHOWN = [];
  const pool = (n, make) => { const L = []; let i = 0; return () => { let s = L.find((o) => !o.on); if (!s && L.length < n) { s = make(); L.push(s); SHOWN.push(s); } if (!s) s = L[i++ % n]; s.id = (s.id || 0) + 1; s.on = true; s.g.visible = true; if (s.g.parent !== G.scene) G.scene.add(s.g); return s; }; };
  const run = (s, T, fn) => { const id = s.id; let t = 0; const off = () => { if (s.id === id) { s.on = false; s.g.visible = false; } }; fn(0, 0); MV.goOn(T, (dt) => { if (s.id !== id) return; t += dt; if (t >= T - 0.034) return off(); fn(t, dt); }); };
  const clear0 = E.clear; E.clear = function () { const r = clear0.apply(this, arguments); for (const s of SHOWN) { s.id = (s.id || 0) + 1; s.on = false; s.g.visible = false; if (s.g.parent) s.g.parent.remove(s.g); } return r; };

  // ================================================================ the blows
  const lvl = (toT, h) => Math.abs(toT.y) < h, dirTo = (v) => H.flat(v.x, v.z), along = (t, p, f) => (t.x - p.x) * f.x + (t.z - p.z) * f.z, off = (t, p, f) => Math.abs((t.x - p.x) * f.z - (t.z - p.z) * f.x);
  const lane = (A, p, f, L, w, dur) => { let y = p.y; for (let s = 1; s <= L; s += 1) { const h = H.floor(p.x + f.x * s, p.y + 0.5, p.z + f.z * s); if (h != null && h > y) y = Math.min(h, p.y + 0.4); } const a = V(p.x, y, p.z); return H.lane(A, a, a.clone().addScaledVector(f, L), w, dur, WARN); };
  const act = (id) => (e, J, q) => { const f = e.model.strike; if (f) f(id, q); };

  // ------------------------------------------------ the yeti
  // snowball: a double handful of snow, packed, flung in a bow on the place where you stand as its arm goes back. It bursts there and slows
  const SB = { wind: 1.1, T: 0.68, r: 1.6, max: 15.5 };
  const bow = (a, c, k, out) => { const h = 0.7 + 0.085 * Math.hypot(c.x - a.x, c.z - a.z); return out.set(lerp(a.x, c.x, k), lerp(a.y, c.y, k) + 4 * h * k * (1 - k), lerp(a.z, c.z, k)); };
  const ballP = pool(5, () => { const m = new THREE.Mesh(ballGeo(), snowMat()); m.castShadow = true; m.frustumCulled = false; return { g: m }; });
  MV.V.nsBall = (a, c, T) => { const s = ballP(), p = V(); run(s, T + 0.04, (t) => { bow(a, c, Math.min(1, t / T), p); s.g.position.copy(p); s.g.rotation.set(t * 9, t * 5, 0); flakes(p, null, 2, 0.5, 0.12); if (Math.random() < 0.5) cloud(p, null, 1, 0.2, 0.05, 0.3); }); };
  MV.V.nsSplat = (c, r) => { const p = V(c.x, c.y + 0.15, c.z); flakes(p, V(0, 2.4, 0), 46, 4.2, 0.3); cloud(p, V(0, 0.6, 0), 12, 2.2, 0.4, 0.5); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; cloud(V(c.x + sin(a) * r * 0.6, c.y + 0.08, c.z + cos(a) * r * 0.6), V(sin(a) * 1.6, 0.1, cos(a) * 1.6), 1, 0.2, 0.05, 0.5); } FX().ring(c, r, 0xd8e8f8, 0.3); FX().debris(V(c.x, c.y + 0.15, c.z), chipMat(), 9, 0.1, 4); };
  const bowClear = (a, c) => { const w = G.world, p = a.clone(), q = V(); for (let i = 1; i <= 5; i++) { bow(a, V(c.x, c.y + 0.25, c.z), i / 5, q); if (!w.los(p, q)) return false; p.copy(q); } return true; };
  const snowball = {
    id: 'snowball', k: 'n', away: (A) => !!A.gone,
    can(e, t, toT, d) { if (d < 4 || d > SB.max || Math.abs(toT.y) > 6) return null; const y = H.floor(t.pos.x, t.pos.y, t.pos.z); if (y == null || t.pos.y - y > 2.2) return null; return bowClear(V(e.pos.x, e.pos.y + 2, e.pos.z), V(t.pos.x, y, t.pos.z)) ? SB.wind : null; },
    begin(e) { MV.sound('nsScoop', e.pos.clone()); },
    update(e, A, dt, tgt) {
      if (!A.c && A.t > A.wind - 0.42) { A.c = H.onFloor(tgt.pos); H.ring(A, A.c, SB.r, A.wind - A.t + SB.T + 0.04, WARN); }
      if (A.c && !A.gone) { const f = H.flat(A.c.x - e.pos.x, A.c.z - e.pos.z); e.yaw += U.wrapAngle(Math.atan2(f.x, f.z) - e.yaw) * Math.min(1, dt * 10); } if (!A.on) return MV.STAND;
      if (!A.gone && A.s > 0.045) {
        A.gone = true; A.t1 = A.s; A.a = H.at(e.model.J.arms[0].hand, 0.07, -0.2, 0); const b0 = V(e.pos.x, Math.max(A.a.y, e.pos.y + 1.4), e.pos.z); if (!G.world.los(b0, A.a)) A.a = b0; MV.sound('nsThrow', A.a.clone());
        // (something come into its way since: it bursts there, and hurts nobody. A step at its very end is no hindrance)
        const p = A.a.clone(), q = V(); A.k = 1; for (let i = 1; i <= 10; i++) { if (i < 10) bow(A.a, A.c, i / 10, q); else q.set(A.c.x, A.c.y + 0.6, A.c.z); if (!G.world.los(p, q)) { A.k = (i - 1) / 10; A.stop = p.clone(); break; } p.copy(q); }
        A.T = SB.T * Math.max(0.15, A.k); MV.show('nsBall', A.a.clone(), (A.stop || A.c).clone(), A.T); if (A.stop) MV.wipe(A.marks, true);
      }
      if (A.gone && !A.over && A.s - A.t1 >= A.T) {
        A.over = true; const c = A.stop || A.c; MV.show('nsSplat', c.clone(), A.stop ? 0.7 : SB.r); MV.sound('nsSplat', c.clone());
        if (!A.stop) MV.each(tgt, (t) => { if (H.inRing(t, A.c, SB.r - 0.15, 1.5) && E.openAt(A.c, t) && MV.once(A, t)) H.hit(e, t, 1.0, { src: 'aoe', from: A.c, slow: 2, knock: 3, shake: 0.35 }); });
      }
      if (A.over && A.s > 0.9) MV.end(e);
      return MV.STAND;
    },
    pose: act('snowball'),
    fx(e, q) { if (!q.ph && q.w > 0.1 && q.w < 0.62 && Math.random() < q.dt * 26) { const p = H.at(e.model.J.arms[Math.random() < 0.5 ? 0 : 1].hand, 0, -0.2, 0); flakes(p, null, 2, 0.8, 0.1); if (q.w < 0.34) cloud(p, null, 1, 0.5, 0.1, 0.35); } },
  };
  // swipe: the long arm wound out behind it and brought right round, the snow off the floor with it
  const SW = { r: 2.9, half: 1.05, wind: 0.74 };
  MV.V.nsSwipe = (p, yaw) => { for (let i = 0; i < 11; i++) { const a = yaw + lerp(SW.half, -SW.half, i / 10) * -1, d = V(sin(a), 0, cos(a)); G.vfx.after(() => { const q = V(p.x + d.x * 1.5, p.y + 0.7, p.z + d.z * 1.5); flakes(q, V(d.x * 4.2, 1, d.z * 4.2), 5, 1, 0.25); cloud(q, V(d.x * 3.2, 0.2, d.z * 3.2), 1, 0.4, 0.2, 0.42); }, i * 15, true); } };
  const swipe = {
    id: 'swipe', k: 'n', melee: true, lockYaw: true, w: 9,
    can: (e, t, toT, d) => (d < SW.r - 0.1 && lvl(toT, 1.5) ? SW.wind : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); H.fan(A, A.p, A.yaw, SW.r, SW.half, A.wind + 0.03, WARN); G.sfx.monster(e.pos, 'yeti', e.def.pitch * 1.1, 0.8); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.show('nsSwipe', A.p.clone(), A.yaw); MV.sound('nsSwipe', e.centerPos()); }
      // (its arm comes from its right, which is the side of the smaller angles)
      if (A.s > 0.03 && A.s < 0.24) { const to = lerp(-SW.half, SW.half, c01((A.s - 0.02) / 0.16)); MV.each(tgt, (t) => { if (!H.inFan(t, A.p, A.yaw, SW.r - 0.15, SW.half + 0.1, 1.7)) return; const x = t.pos.x - A.p.x, z = t.pos.z - A.p.z, a = U.wrapAngle(Math.atan2(x, z) - A.yaw); if ((a <= to + 0.25 || Math.hypot(x, z) < 0.7) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1.15, { src: 'melee', from: A.p, knock: 9, up: 2.5, shake: 0.5 }); }); }
      if (A.s > 0.95) MV.end(e);
      return MV.STAND;
    },
    pose: act('swipe'),
  };
  // shove: both arms into the snow before it, and the lot of it driven off along the floor: a bank knee-high, jumped or stepped out of
  const SV = { wind: 1.1, v: 10.5, L: 11, hw: 1.15, x0: 1.1, h: 0.62 }, NB = 30;
  // (the bank: a drift on the move, across its way along x, going the way of +z: its face steep and breaking, its back long, torn by noise)
  const bankGeo = () => gk('ns_bank', () => {
    const nx = 36, nz = 26, pos = [], idx = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx * 2 - 1, v = j / nz, arch = Math.pow(Math.max(0, 1 - u * u * u * u), 0.6), x = u * (SV.hw + 0.06), bow0 = -0.3 * u * u, pr = v < 0.7 ? Math.pow(v / 0.7, 1.7) : Math.pow(Math.max(0, 1 - (v - 0.7) / 0.3), 0.55), n = fbm(x * 3.1 + 4, v * 5, 2) - 0.5, n2 = fbm(x * 9 + 1, v * 13, 7) - 0.5;
      pos.push(x + n2 * 0.08, 0.62 * pr * arch * (1 + 0.9 * n) + (0.3 * n2 + 0.16 * (fbm(x * 21, v * 27, 3) - 0.5)) * Math.min(1, pr * arch * 3) - 0.1 * (1 - Math.min(1, pr * arch * 5)), bow0 - 1.25 + 1.45 * v + (pr > 0.6 ? 0.16 * pr : 0) + n * 0.16); if (i < nx && j < nz) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const P = g.attributes.position, c = []; for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = 0.72 + 0.28 * c01(y / 0.45) + 0.16 * (fbm(P.getX(i) * 14, y * 14, P.getZ(i) * 14) - 0.5); const q = 1 - sm(c01((y - 0.16) / 0.38)); c.push(lin(lerp(0.93, 0.7, q) * k), lin(lerp(0.96, 0.78, q) * k), lin(lerp(1, 0.92, q) * k)); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.count * 2), 2)); return g;
  });
  const bankP = pool(3, () => { const g = new THREE.Group(), a = new THREE.Mesh(bankGeo(), snowMat()), b = new THREE.InstancedMesh(ballGeo(), snowMat(), NB); for (const m of [a, b]) { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; g.add(m); } return { g, a, b }; });
  MV.V.nsBank = (p, f, L) => {
    const s = bankP(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), o = V(), sc = V(), r = V(f.z, 0, -f.x), T = L / SV.v, ys = [], yaw = Math.atan2(f.x, f.z); for (let i = 0; i <= Math.ceil(L) + 1; i++) { const u = Math.min(L, i), y = H.floor(p.x + f.x * u, p.y + 0.3, p.z + f.z * u); ys.push(y == null || Math.abs(y - p.y) > 1 ? p.y : y); }
    const yAt = (u) => { const i = Math.min(ys.length - 1, Math.max(0, Math.floor(u))), j = Math.min(ys.length - 1, i + 1); return lerp(ys[i], ys[j], c01(u - i)); };
    run(s, T + 1.1, (t, dt) => {
      const u0 = Math.min(L, SV.v * t), late = Math.max(0, t - T), up = seg(t, -0.03, 0.12), gone = 1 - seg(late, 0.25, 1.05), y0 = yAt(u0);
      s.a.position.set(p.x + f.x * (u0 + 0.05), y0 - 0.3 * (1 - gone), p.z + f.z * (u0 + 0.05)); s.a.rotation.set(Math.atan2(y0 - yAt(Math.max(0, u0 - 1)), 1) * -1, yaw, 0, 'YXZ'); s.a.scale.set(1 + 0.02 * sin(t * 31), Math.max(1e-3, up * (1 + 0.1 * sin(t * 23)) * (1 - 0.3 * seg(late, 0, 0.3)) * (0.3 + 0.7 * gone)), 1 + 0.06 * sin(t * 19));
      // (clods riding its crest, over and down its face, and again)
      for (let i = 0; i < NB; i++) {
        const a = hsh(i + 1), b = hsh(i + 2.5), c = hsh(i + 4.5), lat = (((i * 0.618) % 1) * 2 - 1) * (SV.hw - 0.12), k = late ? c : (c + t * (1.6 + b)) % 1, arch = Math.sqrt(Math.max(0, 1 - Math.pow(lat / (SV.hw + 0.1), 2))), fw = lerp(-0.3, 0.28, k) - 0.3 * Math.pow(lat / SV.hw, 2), h = (0.52 * (1 - Math.pow(Math.max(0, k - 0.25) / 0.75, 2)) + 0.05) * (0.45 + 0.55 * arch), u = Math.max(0, u0 + fw), rl = late ? 0 : t * 11;
        o.set(p.x + f.x * u + r.x * lat, yAt(u0) + h * up * (1 - 0.5 * seg(late, 0, 0.35)), p.z + f.z * u + r.z * lat); eu.set((rl + i) * f.z, i * 1.7, -(rl + i) * f.x); const z = (0.22 + 0.5 * a * a) * up * gone; m4.compose(o, q.setFromEuler(eu), sc.set(Math.max(1e-4, z * (0.8 + 0.5 * b)), Math.max(1e-4, z * 0.8), Math.max(1e-4, z))); s.b.setMatrixAt(i, m4);
      }
      s.b.instanceMatrix.needsUpdate = true;
      if (!late && dt > 0) for (let i = 0; i < 4; i++) { const l = R(-SV.hw, SV.hw); o.set(p.x + f.x * (u0 + 0.1) + r.x * l, y0 + 0.5, p.z + f.z * (u0 + 0.1) + r.z * l); flakes(o, V(f.x * 4, 1.6, f.z * 4), 1, 1.2, 0.1); cloud(o.addScaledVector(f, -0.3 - 0.5 * Math.random()), V(f.x * 4, 0.7, f.z * 4), 1, 0.6, 0.15, 0.5); }
      else if (late && late < 0.06) { const e0 = V(p.x + f.x * L, y0 + 0.4, p.z + f.z * L); flakes(e0, V(f.x, 2, f.z), 10, 2.4, 0.7); cloud(e0, null, 4, 1.4, 0.7, 0.45); }
    });
  };
  const shove = {
    id: 'shove', k: 'b', lockYaw: true, away: (A) => !!A.gone,
    can(e, t, toT, d) { if (d < 2.2 || d > 9.5 || !lvl(toT, 1.1)) return null; return H.run(H.onFloor(e.pos), dirTo(toT), d) > d - 0.8 ? SV.wind : null; },
    begin(e, A, t, toT) { const p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); A.L = Math.max(0.6, H.run(p, A.f, SV.L + SV.x0) - SV.x0); A.p = H.onFloor(V(p.x + A.f.x * SV.x0, p.y, p.z + A.f.z * SV.x0)); lane(A, A.p, A.f, A.L + 0.3, SV.hw * 2, A.wind + 0.2); MV.sound('nsDig', e.pos.clone()); G.sfx.monster(e.pos, 'yeti', e.def.pitch * 0.85, 1); },
    update(e, A, dt, tgt) {
      if (!A.gone) e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone && A.s > 0.05) { A.gone = true; A.t1 = A.s; A.u = -SV.x0 + 0.3; const q = H.onFloor(e.pos); A.L = Math.max(0.3, Math.min(A.L, H.run(q, A.f, A.L + SV.x0) - SV.x0)); MV.show('nsBank', A.p.clone(), A.f.clone(), A.L); MV.sound('nsShove', A.p.clone()); }
      if (A.gone && !A.over) {
        const u1 = Math.min(A.L, SV.v * (A.s - A.t1)), u0 = A.u; A.u = u1; const c = V(A.p.x + A.f.x * u1, A.p.y + 0.3, A.p.z + A.f.z * u1);
        MV.each(tgt, (t) => { const u = along(t.pos, A.p, A.f); if (u < u0 - 0.75 || u > u1 + 0.3 || off(t.pos, A.p, A.f) > SV.hw + 0.2) return; const y = H.floor(c.x, c.y, c.z), fy = y == null ? A.p.y : y; if (t.pos.y - fy > SV.h || t.pos.y - fy < -1.2 || !E.openAt(V(c.x, fy, c.z), t) || !MV.once(A, t)) return; H.hit(e, t, 1.25, { src: 'aoe', dir: A.f, knock: 9, up: 3, slow: 2, shake: 0.5 }); });
        if (u1 >= A.L) A.over = true;
      }
      if (A.over && A.s > 1.05) MV.end(e);
      return MV.STAND;
    },
    pose: act('shove'),
    fx(e, q) { if (q.ph || q.w < 0.5) return; if (Math.random() < q.dt * 40) { const p = H.at(e.model.J.arms[Math.random() < 0.5 ? 0 : 1].hand, 0, -0.25, 0); cloud(p, V(0, 0.8, 0), 1, 0.7, 0.2, 0.45); flakes(p, V(0, 1.4, 0), 2, 1, 0.2); } },
  };
  MV.set('ff_yeti', [snowball, swipe, shove]); MV.snowKit = { geo: ballGeo, mat: snowMat, flakes, cloud, chip: chipMat, k: HV };   // (and one more for who is in the air: foemoves_air.js)
  MV.CLOSE.ff_yeti = [(e) => e.radius + 1.15, 7.5];   // (within that it comes on to where its arm reaches; farther off it stands and throws)

  // ------------------------------------------------ the hawk
  // (brought down to the height y for the frame: see nffoes_library.js. Its own height is given back once no blow holds it: EP.animate)
  const sink = (e, A, y) => { A.low = y; e.alt = y - G.player.pos.y; e.climb = 0; e._nsunk = true; };
  const STILL = { x: 0, z: 0, speed: 0, fly: true };
  // how far the way d from p is clear for its body (five lines of it), up to L
  const clearBody = (p, d, L, r) => { let l = L; const s = V(d.z, 0, -d.x); if (s.lengthSq() < 1e-4) s.set(1, 0, 0); s.normalize(); const u = V().crossVectors(s, d).normalize(); for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -0.6]]) l = Math.min(l, E.clearTo(p.clone().addScaledVector(s, a * r).addScaledVector(u, b * r), d, L, 1e-6)); return l; };
  // stoop: up over the floor on hard beats, its eye on the place where you stand; then shut wings and straight down on it. What it strikes
  // with freezes to the floor: it stands there, beating, for a good second
  const ST = { wind: 1.0, v: 25, r: 1.55, up: 4.6, held: 1.3, foot: 0.42 };
  MV.V.nsStrike = (c, r) => { const p = V(c.x, c.y + 0.1, c.z); splinters(p, 30, 5.5); flakes(p, V(0, 1.6, 0), 26, 3.4, 0.3); cloud(p, V(0, 0.4, 0), 8, 2, 0.35, 0.45); FX().ring(c, r, 0xb8e4ff, 0.3); if (G.player.pos.distanceTo(c) < 9) MV.shake(0.16); const s = frostP(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), o = V(), sc = V(), n = V(); run(s, ST.held + 0.75, (t) => { const k = seg(t, 0, 0.09) * (1 - seg(t, ST.held, ST.held + 0.7)); for (let i = 0; i < NF; i++) { const a = i * 2.4, d = r * (0.14 + 0.74 * Math.sqrt((i + 0.5) / NF)), h = (1.15 - 0.72 * d / r) * (0.7 + 0.6 * hsh(i + 7)); o.set(c.x + sin(a) * d, c.y - 0.02, c.z + cos(a) * d); n.set(sin(a) * 0.75 * d / r, 1, cos(a) * 0.75 * d / r).normalize(); m4.compose(o, q.setFromUnitVectors(UP, n), sc.set(1.2, Math.max(1e-3, h * k), 1.2)); s.g.setMatrixAt(i, m4); } s.g.instanceMatrix.needsUpdate = true; }); };
  const NF = 20, spikeGeo = () => gk('ns_spike', () => paint(shard(0.045, 0.34, 1), icy, 6)), iceOne = () => gk('ns_icem', () => iceMat(null)), frostP = pool(5, () => { const m = new THREE.InstancedMesh(spikeGeo(), iceOne(), NF); m.frustumCulled = false; m.castShadow = true; return { g: m }; });
  const stoop = {
    id: 'stoop', k: 'n',
    can(e, t, toT, d) {
      if (d < 1.5 || d > 15) return null; const y = H.floor(t.pos.x, t.pos.y, t.pos.z); if (y == null || t.pos.y - y > 1.8 || !H.walk(t.pos.x, t.pos.z, y) || !E.airOk(t.pos.x, t.pos.z)) return null;
      const c = V(t.pos.x, y + ST.foot + 0.3, t.pos.z), p = V(e.pos.x, Math.max(e.pos.y, y + 2.2) + 0.45, e.pos.z), v = c.clone().sub(p), l = v.length(); return clearBody(p, v.divideScalar(l), l, 0.35) > l - 0.3 ? ST.wind : null;
    },
    begin(e, A, t) { A.c = H.onFloor(t.pos); H.ring(A, A.c, ST.r, A.wind + 0.28, WARN); G.sfx.monster(e.pos, 'icehawk', e.def.pitch, 1); },
    update(e, A, dt, tgt) {
      const f = H.flat(A.c.x - e.pos.x, A.c.z - e.pos.z); if (!A.hit && Math.hypot(A.c.x - e.pos.x, A.c.z - e.pos.z) > 0.5) e.yaw += U.wrapAngle(Math.atan2(f.x, f.z) - e.yaw) * Math.min(1, dt * 12);
      if (!A.on) { sink(e, A, A.c.y + ST.up); return STILL; }
      if (!A.gone) {
        // (down within the ring, on its own side of you. The way from where it has got to: a wall or a beam in it, and it comes down before that)
        A.gone = true; A.p = e.pos.clone(); const to = V(A.c.x - f.x * 0.8, A.c.y + ST.foot, A.c.z - f.z * 0.8), v = to.clone().sub(A.p); A.l = Math.max(0.01, v.length()); A.d = v.divideScalar(A.l); A.free = clearBody(V(A.p.x, A.p.y + 0.4, A.p.z), A.d, A.l, 0.3); A.L = A.free > A.l - 0.35 ? A.l : Math.max(0, A.free - 0.6); A.short = A.L < A.l; A.u = 0; if (A.short) MV.wipe(A.marks, true); MV.sound('nsStoop', e.pos.clone());
      }
      if (!A.hit) {
        const u = Math.min(A.L, ST.v * A.s), n = Math.max(0, u - A.u), at = e.pos.clone(); A.u = u; e.pos.x += A.d.x * n; e.pos.z += A.d.z * n; e.pos.y = A.p.y + A.d.y * u; sink(e, A, e.pos.y);
        // (whoever is in its way down: struck by the body)
        const mid = (y) => y + 0.5; MV.each(tgt, (t) => { const q = H.side(t.pos, at, e.pos); if (q < 0.75 && mid(e.pos.y) < t.pos.y + 2 && mid(at.y) > t.pos.y && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1.3, { src: 'melee', dir: V(A.d.x, 0, A.d.z), knock: 4, slow: 1.5, shake: 0.5 }); });
        if (u >= A.L || A.s > A.L / ST.v + 0.25) {
          A.hit = A.s + 1e-4; const y = H.floor(e.pos.x, e.pos.y, e.pos.z); A.g = V(e.pos.x, y == null ? A.c.y : y, e.pos.z); A.land = e.pos.y - A.g.y < 0.9;
          if (A.land) { const c = A.short ? A.g : A.c; MV.show('nsStrike', c.clone(), A.short ? 0.8 : ST.r); MV.sound('nsFreeze', A.g.clone()); if (!A.short) MV.each(tgt, (t) => { if (H.inRing(t, A.c, ST.r - 0.15, 1.4) && E.openAt(A.c, t) && MV.once(A, t)) H.hit(e, t, 1.3, { src: 'aoe', from: A.c, knock: 4, slow: 1.5, shake: 0.5 }); }); }
        }
        return STILL;
      }
      if (A.land && A.s - A.hit < ST.held) { sink(e, A, A.g.y + 0.1); e.pos.x = A.g.x; e.pos.z = A.g.z; e.vel.x = e.vel.z = 0; A.lockYaw = true; return STILL; }
      A.low = undefined; MV.end(e);
      return STILL;
    },
    pose: act('stoop'),
    fx(e, q) { const p = e.centerPos(); if (!q.ph) { if (q.w > 0.3 && Math.random() < q.dt * 16) splinters(p, 1, 0.8); return; } if (e.model.ns && e.model.ns.held > 0.5) { if (Math.random() < q.dt * 16) { flakes(p, V(0, 0.3, 0), 2, 1.6, 0.4); if (Math.random() < 0.5) splinters(V(p.x, p.y - 0.3, p.z), 2, 1.6); } } else if (q.k < 0.5) { cloud(p, null, 1, 0.15, 0.1, 0.4); flakes(p, null, 2, 0.4, 0.15); } },
  };
  // quills: five of its feathers let fly at a row across the place where you stand; they stand there, and burst
  const QU = { wind: 0.85, n: 5, gap: 1.75, r: 1.0, fly: 0.34, fuse: 0.95, max: 15 }, NS = 8;
  const quillGeo = () => gk('ns_quill', () => { const g = blade(0.62, 0.1, 3); g.rotateZ(-PI / 2); g.translate(0, 0.56, 0); return g; });
  const quillP = pool(4, () => { const g = new THREE.Group(), a = new THREE.InstancedMesh(quillGeo(), gk('ns_quillm', () => iceMat(null)), QU.n), b = new THREE.InstancedMesh(spikeGeo(), iceOne(), QU.n * NS); for (const m of [a, b]) { m.frustumCulled = false; m.castShadow = true; g.add(m); } return { g, a, b }; });
  MV.V.nsQuills = (o0, C) => {
    const s = quillP(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), o = V(), n = V(), sc = V(), T1 = QU.fly, T2 = QU.fly + QU.fuse, D = C.map((c) => c && V(c.x - o0.x, c.y - o0.y, c.z - o0.z).normalize()); let blew = false;
    run(s, T2 + 0.75, (t) => {
      for (let i = 0; i < QU.n; i++) {
        const c = C[i]; if (!c) { m4.makeScale(1e-4, 1e-4, 1e-4); s.a.setMatrixAt(i, m4); for (let j = 0; j < NS; j++) s.b.setMatrixAt(i * NS + j, m4); continue; }
        const k = Math.min(1, t / T1), st = t > T1 ? 0.14 * Math.exp(-(t - T1) * 9) * sin((t - T1) * 55) : 0, near = c01((t - T1) / QU.fuse), sh = t > T1 ? 0.03 * near * near * sin(t * 90 + i) : 0; o.set(lerp(o0.x, c.x, k), lerp(o0.y, c.y, k), lerp(o0.z, c.z, k)); n.copy(D[i]).negate(); n.x += st + sh; n.normalize(); m4.compose(o, q.setFromUnitVectors(UP, n), sc.setScalar(t > T2 ? 1e-4 : 1 + 0.25 * near)); s.a.setMatrixAt(i, m4);
        const b = t > T2 ? seg(t - T2, 0, 0.07) * (1 - seg(t - T2, 0.38, 0.7)) : 0; for (let j = 0; j < NS; j++) { const a = j * 2.4 + i, d = QU.r * (j ? 0.22 + 0.62 * (j / NS) : 0), h = (j ? 1.9 - 1.1 * d / QU.r : 2.6) * (0.8 + 0.4 * hsh(i * 9 + j)); o.set(c.x + sin(a) * d, c.y - 0.02, c.z + cos(a) * d); n.set(sin(a) * 0.7 * d, 1, cos(a) * 0.7 * d).normalize(); m4.compose(o, q2.setFromUnitVectors(UP, n), sc.set(1.5, Math.max(1e-3, h * b), 1.5)); s.b.setMatrixAt(i * NS + j, m4); }
      }
      s.a.instanceMatrix.needsUpdate = s.b.instanceMatrix.needsUpdate = true; s.a.material.emissiveIntensity = 0.35 + 1.6 * c01((t - T1) / QU.fuse) * (t < T2 ? 1 : 0);
      if (t > T2 && !blew) { blew = true; for (const c of C) if (c) { const p = V(c.x, c.y + 0.2, c.z); splinters(p, 12, 4.5); flakes(p, V(0, 1.5, 0), 8, 2.4, 0.3); cloud(p, V(0, 0.5, 0), 2, 1.2, 0.3, 0.4); } }
    });
  };
  const quills = {
    id: 'quills', k: 'n', w: 5, away: (A) => !!A.gone,
    can: (e, t, toT, d) => (d > 2.5 && d < QU.max && Math.abs(toT.y) < 9 && H.floor(t.pos.x, t.pos.y, t.pos.z) != null && t.pos.y - H.onFloor(t.pos).y < 2 ? QU.wind : null),
    begin(e) { MV.sound('nsRaise', e.centerPos()); G.sfx.monster(e.pos, 'icehawk', e.def.pitch * 1.15, 0.7); },
    update(e, A, dt, tgt) {
      if (!A.on) return STILL;
      if (!A.gone && A.s > 0.04) {
        A.gone = true; const c0 = H.onFloor(tgt.pos), o = e.centerPos(), f = H.flat(c0.x - o.x, c0.z - o.z), r = V(f.z, 0, -f.x); A.C = [];
        // (none where the floor ends or a wall stands between it and the row's middle, or between it and the hawk: what comes to the knee alone keeps none off)
        for (let i = 0; i < QU.n; i++) { const l = (i - (QU.n - 1) / 2) * QU.gap, x = c0.x + r.x * l, z = c0.z + r.z * l, y = H.floor(x, c0.y + 0.3, z); let c = null; if (y != null && Math.abs(y - c0.y) < 0.9) { c = V(x, y, z); const h = V(x, y + 0.8, z); if (!G.world.los(o, h) || !G.world.los(V(c0.x, c0.y + 0.9, c0.z), V(x, y + 0.9, z))) c = null; } A.C.push(c); if (c) H.ring(A, c, QU.r, QU.fly + QU.fuse + 0.02, WARN); }
        MV.show('nsQuills', o, A.C.map((c) => c && c.clone())); MV.sound('nsQuills', o.clone()); A.t1 = A.s;
      }
      if (A.gone && !A.stuck && A.s - A.t1 > QU.fly) { A.stuck = true; const c = A.C.find(Boolean); if (c) MV.sound('nsStick', c.clone()); }
      if (A.gone && !A.over && A.s - A.t1 > QU.fly + QU.fuse) { A.over = true; const m = A.C[2] || A.C.find(Boolean); if (m) MV.sound('nsBurst', m.clone()); for (const c of A.C) if (c) MV.each(tgt, (t) => { if (H.inRing(t, c, QU.r - 0.15, 1.3) && E.openAt(c, t) && MV.once(A, t)) H.hit(e, t, 1.05, { src: 'aoe', from: c, slow: 1.5, up: 2.5, shake: 0.35 }); }); }
      if (A.over && A.s > A.t1 + QU.fly + QU.fuse + 0.15) MV.end(e);
      return STILL;
    },
    pose: act('quills'),
    fx(e, q) { if (!q.ph && q.w > 0.3) { const w = e.model.J.wings[Math.random() < 0.5 ? 0 : 1]; if (Math.random() < q.dt * 30) { w.tip.localToWorld(_w.set(w.s * R(0.05, 0.3), 0, -0.2)); splinters(_w, 1, 0.7); } } },
  };
  // and for who floats over the floor, where neither comes: the same five let fly flat, a fan of them, straight at the body. Where they go is
  // settled half way through
  const FL = { lat: [-0.95, -0.44, 0, 0.44, 0.95], v: 24, max: 22 };
  MV.shotShape('nsquill', () => { const g = blade(0.62, 0.1, 3); g.rotateY(-PI / 2); g.translate(0, 0, -0.3); return [{ g, m: 'ice' }]; });
  const darts = {
    id: 'darts', k: 'n', w: 5,
    can: (e, t, toT, d) => { const y = H.floor(t.pos.x, t.pos.y, t.pos.z); if (Math.hypot(d, toT.y) > FL.max || (y != null && t.pos.y - y < 2)) return null; return G.world.los(e.centerPos(), t.eye) ? QU.wind : null; },
    begin(e, A, t) { A.aim = t.eye.clone(); MV.sound('nsRaise', e.centerPos()); G.sfx.monster(e.pos, 'icehawk', e.def.pitch * 1.15, 0.7); },
    update(e, A, dt, tgt) {
      if (!A.on) { if (A.t < A.wind * 0.5) A.aim.copy(tgt.eye); else A.lockYaw = true; return STILL; }
      if (!A.gone && A.s > 0.04) {
        A.gone = true; const o = e.centerPos(), f = H.flat(A.aim.x - o.x, A.aim.z - o.z), r = V(f.z, 0, -f.x);
        for (const l of FL.lat) { const p = o.clone().addScaledVector(r, l * 0.6), q = A.aim.clone().addScaledVector(r, l); H.shoot(e, 'arrow', p, q.sub(p).normalize(), FL.v, { look: 'nsquill', dmg: e.dmg * 0.35, radius: 0.13, life: 1.6 }); }
        splinters(o, 8, 2.5); MV.sound('nsQuills', o.clone());
      }
      if (A.s > 0.75) MV.end(e);
      return STILL;
    },
    pose: act('quills'),
    fx: quills.fx,
  };
  MV.set('ff_icehawk', [stoop, quills, darts]);

  // ---------------------------------------------------------------- each frame, on every screen
  const AMB = {
    yeti(e, b, dt, near) {
      const s = Math.floor(b.ph / PI + 0.35); if (s !== b.st0) { if (b.st0 !== undefined && near && b.v > 0.6) { S.nsStep(e.pos.clone(), 0.9); flakes(V(e.pos.x, e.pos.y + 0.08, e.pos.z), null, 5, 1, 0.25); } b.st0 = s; }
      // (the breath of it in the cold; and when it first has you before it, it roars)
      if (near && (b.bT = (b.bT === undefined ? R(0, 2) : b.bT) - dt) <= 0) { b.bT = R(2.2, 3.4); e.model.J.head.localToWorld(_w.set(0, 0.06, 0.24)); for (let i = 0; i < 4; i++) FX().norm.spawn(_w.x, _w.y, _w.z, sin(e.yaw) * 1.1 + R(-0.15, 0.15), R(-0.15, 0.1), cos(e.yaw) * 1.1 + R(-0.15, 0.15), R(0.7, 1.2), 0.05, R(0.25, 0.4), 1.15, 1.2, 1.3, 0.13, -0.1, 1.6); }
      if (near && b.m < 0.3 && (b.gT = (b.gT === undefined ? R(1, 5) : b.gT) - dt) <= 0) { b.gT = R(5, 9); growl(e.centerPos(), 0.35, 1.05, 0.7); }
      const hp = e.hp + (e.shield || 0); if (b.hp0 !== undefined && hp < b.hp0 - 0.5 && G.game.time - (b.scT || 0) > 0.06) { b.scT = G.game.time; flakes(e.centerPos(), null, 5, 1.8, 0.25); } b.hp0 = hp;
    },
    hawk(e, b, dt, near) {
      const s = e._mv, M = MV.T.ff_icehawk, on = s && s.i && M[s.i - 1].id === 'stoop' && s.ph === 1;
      if (!on) b.landT = undefined; else if (b.landT === undefined && s.pt > 0.05) { const y = G.world.floorBelow(e.pos.x, e.pos.y + 0.3, e.pos.z); if (e.pos.y - y < 0.62 || s.pt > 1) b.landT = e.animT || 0; }
      const beat = Math.floor((e.animT || 0) * 1.35); if (near && beat !== b.bt && !(on && b.landT === undefined)) { b.bt = beat; S.nsBeat(e.centerPos(), b.held > 0.5 ? 1.6 : 0.8); }
      if (Math.random() < dt * 5) { const w = e.model.J.wings[Math.random() < 0.5 ? 0 : 1]; w.tip.localToWorld(_w.set(w.s * 0.25, 0, -0.25)); flakes(_w, null, 1, 0.2, 0.04); }
      const hp = e.hp + (e.shield || 0); if (b.hp0 !== undefined && hp < b.hp0 - 0.5 && G.game.time - (b.scT || 0) > 0.06) { b.scT = G.game.time; splinters(e.centerPos(), 4, 2.5); } b.hp0 = hp;
    },
  };
  const DFX = {
    yeti(e, T0, T) { const hit = (t) => T0 < t && T >= t; if (hit(0.42)) { S.nsStep(e.pos.clone(), 1.7); cloud(V(e.pos.x, e.pos.y + 0.1, e.pos.z), null, 4, 1, 0.3, 0.4); } if (hit(0.85)) { const p = V(e.pos.x + sin(e.yaw) * 0.9, e.pos.y + 0.12, e.pos.z + cos(e.yaw) * 0.9); mk(p, 0.7, 1, (k) => { whoomp(k, k.t, 1); crunch(k, k.t, 0.25, 0.7); }); cloud(p, V(0, 0.3, 0), 12, 1.8, 0.7, 0.5); flakes(p, V(0, 1, 0), 26, 2.4, 0.7); } },
    hawk(e, T0, T) { if (T0 < 0.03 && T >= 0) { const c = e.centerPos(); splinters(c, 22, 4.5); flakes(c, null, 12, 2, 0.3); } if (!e._nsDown && T > 0.3 && !(e._bodyFl > -50 && e.pos.y > e._bodyFl + 0.05)) { e._nsDown = true; const p = V(e.pos.x, e.pos.y - 0.2, e.pos.z); mk(p, 0.6, 0.8, (k) => { whoomp(k, k.t, 0.5); for (let i = 0; i < 8; i++) clink(k, k.t + 0.2 * Math.random(), k.vr(2500, 0.5), 0.7); }); splinters(p, 16, 3.5); cloud(p, null, 4, 1, 0.3, 0.4); } },
  };
  const EP = E.Enemy.prototype, an0 = EP.animate, ud0 = EP.updateDeath;
  EP.animate = function (dt) {
    const m = this.model, b = m && m.ns; if (!b) return an0.call(this, dt);
    if (this._nsunk && !(this.attackState && typeof this.attackState.low === 'number')) { this._nsunk = false; this.alt = R(2.8, 4.2); }
    const k0 = b.rT, as = this.attackState; feed(this, b, dt); b.sw = !!(as && as.kind === 'swoop' && as.t >= as.wind); const near = camD(this.pos) < 26;
    if (this.state === 'spawn' && !(k0 > 0) && b.rT > 0 && near) { if (this.def.ns === 'hawk') scream(this.centerPos(), 0.7, 1); else { mk(this.pos.clone(), 0.9, 0.8, (k) => { whoomp(k, k.t, 0.8); crunch(k, k.t, 0.5, 0.7); }); b.roarT = 1.5; } }
    if (this.state === 'spawn' && this.def.ns === 'yeti' && dt > 0 && near && Math.random() < dt * 40) { const a = R(0, TAU), p = V(this.pos.x + sin(a) * 0.55, this.pos.y + 0.1, this.pos.z + cos(a) * 0.55); cloud(p, V(0, 0.9, 0), 1, 0.6, 0.15, 0.45); flakes(p, V(0, 1.8, 0), 3, 1.1, 0.2); }
    if (dt > 0 && this.alive && !this.dying && this.state !== 'spawn' && camD(this.pos) < 60) AMB[this.def.ns](this, b, dt, near);
    return an0.call(this, dt);
  };
  EP.updateDeath = function (dt) { const T0 = this.deathT, r = ud0.call(this, dt), f = this.model && this.model.ns && DFX[this.def.ns]; if (f && !this.removed && camD(this.pos) < 40) f(this, T0, this.deathT); return r; };

  // (what the blows show, one of each, for the warm-up before an area)
  MV.WARM.push(() => { const g = new THREE.Group(), I = new THREE.Matrix4(), im = (a, m) => { const q = new THREE.InstancedMesh(a, m, 1); q.setMatrixAt(0, I); return q; }; g.add(new THREE.Mesh(ballGeo(), snowMat()), new THREE.Mesh(shard(0.1, 0.1, 1), chipMat()), im(ballGeo(), snowMat()), im(spikeGeo(), iceOne()), im(quillGeo(), gk('ns_quillm', () => iceMat(null)))); return g; });
  // the names of what they do, and the skills one of them may be given: put in once the tables are read (blame.js, foeskill.js)
  const names = () => { if (G.Blame && G.Blame.FOE) { G.Blame.FOE.ff_yeti = Object.assign(G.Blame.FOE.ff_yeti || {}, { snowball: '雪玉', swipe: '薙ぎ払い', shove: '雪の壁' }); G.Blame.FOE.ff_icehawk = { stoop: '急降下', quills: '氷の羽根', darts: '氷羽の連射' }; } if (G.FoeSkill && G.FoeSkill.TABLE) { G.FoeSkill.TABLE.ff_yeti = ['groundpound', 'frostnova']; G.FoeSkill.TABLE.ff_icehawk = ['icespear']; } };
  if (document.readyState === 'loading' && document.addEventListener) document.addEventListener('DOMContentLoaded', names); else names();
})();
