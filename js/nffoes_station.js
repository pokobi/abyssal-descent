'use strict';
// The two foes of 宇宙ステーション, all of them: what they are (G.ENEMIES), their bodies, how they get about, their blows, what comes off
// them, how they sound, and their variants.
//   無人宇宙服   a suit for work outside with nobody in it. The visor is broken in and there is only the lining behind it; its limbs hang in
//               front of it as they do where nothing weighs, and what goes for you goes by the breast, the rest of it drawn along after.
//               A spanner in its right hand, a cut line trailing from the hip. It throws its tools, and vents its gas at who comes near
//   寄生体       no head and no back to it: a flat wet body with five long arms, all hooks beneath, blisters of a thick yellow fluid on top.
//               It goes over floor, wall and ceiling alike, and throws itself on you from any of them, open
// The bodies are put together with fieldbody_c.js's tools (X.HB). Which face the parasite clings to is worked out by each screen from where
// it is (surfaceOf), so a guest's copy lies on the wall as the host's does and nothing of it is sent.
// (Read after fieldvars.js: the variants are made here, by the same sum.)
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, HB = X.HB, FF = G.FieldFoes, MV = G.FoeMoves;
  if (!HB || !FF || !MV) return;
  const { gk, sculpt, paint, xf, cmerge, flipX, put, joint, coat, mkMat, clock, fbm, vn, skeleton, thighFn, shinFn, footFn, pelvisFn, upperArmFn, forearmFn, handFn, reach } = HB;
  const SS = () => G.GFX.S, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, FX = () => G.fx, RN = U.rand;
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1), sm = (k) => k * k * (3 - 2 * k), lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const hsh = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const damp = (v, to, k, dt) => (dt ? U.damp(v, to, k, dt) : v);
  const UP = V(0, 1, 0), EP = E.Enemy.prototype;

  // ---------------------------------------------------------------- what they are
  const base = { variant: 'field', vicon: '', flyer: false, hover: false, big: false, elem: null, el: null, elRes: null, shield: 0, revive: false, dodge: false, aura: false, undead: false, frontArmor: 0, split: false, web: false, cloak: false, blink: false, color: null, eye: null, orn: null, special: false, fieldFoe: true, fields: ['station'] };
  const PLAIN = [];
  const add = (o) => { const d = Object.assign({}, base, o); d.minArea = d.unlockK * 5 + 1; d.desc += '\n【宇宙ステーション限定】'; G.ENEMIES.push(d); PLAIN.push(d); return d; };
  add({ id: 'ff_spacesuit', plan: 'villager', look: 'stsuit', stn: 'suit', name: '無人宇宙服', icon: '🪖', hp: 150, dmg: 18, speed: 4.2, size: 1, attack: 'tool', range: 22, cd: 3.0, ai: 'ranged', hover: true, h: 2.0, sound: 'stsuit', pitch: 1, unlockK: 4, rarity: 'uncommon', eye: '#ffd9a0',
    desc: '中身のない船外活動服。割れたバイザーの奥には誰もいない。漂いながら工具を投げ、近づくと胸の弁からガスを噴きつけて押し返す。' });
  add({ id: 'ff_parasite', plan: 'leech', look: 'stpara', stn: 'para', name: '寄生体', icon: '🦠', hp: 105, dmg: 16, speed: 6.0, size: 1, attack: 'leap', range: 9, cd: 2.4, ai: 'melee', h: 0.62, sound: 'stpara', pitch: 1, unlockK: 4, rarity: 'common',
    desc: '検体室から逃げた五本腕の寄生生物。壁や天井を這い回り、腕を広げて跳びつく。張りついている間に撃ち込むと剥がれ落ちる。' });

  // ---------------------------------------------------------------- shapes shared
  const flatC = (c, j) => (x, y, z, nx, ny, nz, o) => { const k = 1 + (j || 0) * (fbm(x * 40, y * 40, z * 40) - 0.5) * 2; o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; };
  const bx = (w, h, d, x, y, z, r) => xf(new THREE.BoxGeometry(w, h, d), [x, y, z], r);
  const cy = (r0, r1, l, x, y, z, r, n) => xf(new THREE.CylinderGeometry(r0, r1, l, n || 12), [x, y, z], r);
  const named = (Gm) => { for (const k in Gm) if (Gm[k] && Gm[k].isBufferGeometry) Gm[k].name = k; return Gm; };
  // Something long and bent, laid anew each frame: made straight (t along it 0..1, x to its side, y up) and carried over a curve. T: { t, x, y,
  // nx, ny, nt, f (1: a spine, which can be raised), uv, col, idx }; n of them in one shape. lay(i, P, S, w): P a curve of four points
  // (cubic), S which way its side lies, w its thickness, br how far its spines are raised
  const KS = 11;
  function bender(T, n, r, name) {
    const N = T.t.length, pos = new Float32Array(N * n * 3), nor = new Float32Array(N * n * 3), g = new THREE.BufferGeometry(), I = new (N * n > 65535 ? Uint32Array : Uint16Array)(T.idx.length * n);
    const uv = new Float32Array(N * n * 2), col = new Float32Array(N * n * 3); for (let i = 0; i < n; i++) { uv.set(T.uv, i * N * 2); col.set(T.col, i * N * 3); for (let j = 0; j < T.idx.length; j++) I[i * T.idx.length + j] = T.idx[j] + i * N; }
    const ps = new THREE.BufferAttribute(pos, 3), nr = new THREE.BufferAttribute(nor, 3); ps.setUsage(THREE.DynamicDrawUsage); nr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', ps); g.setAttribute('normal', nr); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(V(), r); g.name = name;
    const C = new Float32Array(KS * 3), D = new Float32Array(KS * 3), Q = new Float32Array(KS * 3), F = new Float32Array(KS * 3);
    const frames = (S) => {
      for (let k = 0; k < KS; k++) {
        const a = Math.max(0, k - 1) * 3, b = Math.min(KS - 1, k + 1) * 3, i = k * 3; let tx = C[b] - C[a], ty = C[b + 1] - C[a + 1], tz = C[b + 2] - C[a + 2], l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
        let sx = S.x, sy = S.y, sz = S.z; const d = sx * tx + sy * ty + sz * tz; sx -= d * tx; sy -= d * ty; sz -= d * tz; l = Math.hypot(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
        D[i] = tx; D[i + 1] = ty; D[i + 2] = tz; Q[i] = sx; Q[i + 1] = sy; Q[i + 2] = sz; F[i] = ty * sz - tz * sy; F[i + 1] = tz * sx - tx * sz; F[i + 2] = tx * sy - ty * sx;
      }
    };
    // (where on the curve each corner lies never changes)
    const A = Uint16Array.from(T.t, (t) => Math.min(KS - 2, Math.max(0, (t * (KS - 1)) | 0)) * 3), H = Float32Array.from(T.t, (t, v) => t * (KS - 1) - A[v] / 3), X0 = Float32Array.from(T.x), Y0 = Float32Array.from(T.y), NX = Float32Array.from(T.nx), NY = Float32Array.from(T.ny), NT = Float32Array.from(T.nt), FF0 = Float32Array.from(T.f);
    const write = (i, w, br) => {
      for (let v = 0, o = i * N * 3; v < N; v++, o += 3) {
        const a = A[v], b = a + 3, h = H[v], j = 1 - h, q = br * FF0[v], x = X0[v] * w * (1 + q), y = Y0[v] * w * (1 + 1.6 * q), p = NX[v], n2 = NY[v], r2 = NT[v];
        const sx = Q[a] * j + Q[b] * h, sy = Q[a + 1] * j + Q[b + 1] * h, sz = Q[a + 2] * j + Q[b + 2] * h, fx = F[a] * j + F[b] * h, fy = F[a + 1] * j + F[b + 1] * h, fz = F[a + 2] * j + F[b + 2] * h;
        pos[o] = C[a] * j + C[b] * h + sx * x + fx * y; pos[o + 1] = C[a + 1] * j + C[b + 1] * h + sy * x + fy * y; pos[o + 2] = C[a + 2] * j + C[b + 2] * h + sz * x + fz * y;
        nor[o] = sx * p + fx * n2 + D[a] * r2; nor[o + 1] = sy * p + fy * n2 + D[a + 1] * r2; nor[o + 2] = sz * p + fz * n2 + D[a + 2] * r2;
      }
    };
    return {
      geo: g,
      lay(i, P, S, w, br) { for (let k = 0; k < KS; k++) { const t = k / (KS - 1), m = 1 - t, a = m * m * m, b = 3 * m * m * t, c = 3 * m * t * t, d = t * t * t; for (let q = 0; q < 3; q++) C[k * 3 + q] = a * P[0].getComponent(q) + b * P[1].getComponent(q) + c * P[2].getComponent(q) + d * P[3].getComponent(q); } frames(S); write(i, w, br || 0); },
      line(i, L, S, w) { for (let k = 0; k < KS; k++) { const u = k / (KS - 1) * (L.length - 1), j = Math.min(L.length - 2, u | 0), h = u - j; for (let q = 0; q < 3; q++) C[k * 3 + q] = lerp(L[j].getComponent(q), L[j + 1].getComponent(q), h); } frames(S); write(i, w, 0); },
      done() { ps.needsUpdate = nr.needsUpdate = true; },
    };
  }
  const tpl = () => ({ t: [], x: [], y: [], nx: [], ny: [], nt: [], f: [], uv: [], col: [], idx: [] });
  const vert = (T, t, x, y, nx, ny, nt, f, u, v, c) => { T.t.push(t); T.x.push(x); T.y.push(y); T.nx.push(nx); T.ny.push(ny); T.nt.push(nt); T.f.push(f); T.uv.push(u, v); T.col.push(Math.pow(c[0], 2.2), Math.pow(c[1], 2.2), Math.pow(c[2], 2.2)); return T.t.length - 1; };

  // what each screen works out of a foe of these from where it is: how fast it goes and which way (in its own frame), how far it has risen
  const feed = (e, b, dt) => {
    const p = e.pos, s = e._mv;
    if (b.on && dt > 1e-5) {
      let vx = (p.x - b.px) / dt, vy = (p.y - b.py) / dt, vz = (p.z - b.pz) / dt; const l = Math.hypot(vx, vy, vz); if (l > 16) { const k = 16 / l; vx *= k; vy *= k; vz *= k; }
      b.vx = U.damp(b.vx, vx, 7, dt); b.vy = U.damp(b.vy, vy, 7, dt); b.vz = U.damp(b.vz, vz, 7, dt);
    }
    b.fw = b.vx * sin(e.yaw) + b.vz * cos(e.yaw); b.sd = b.vx * cos(e.yaw) - b.vz * sin(e.yaw); b.v = Math.hypot(b.vx, b.vy, b.vz);
    b.dy = b.on && dt > 1e-5 ? cl(U.wrapAngle(e.yaw - b.yaw) / dt, -6, 6) : 0; b.px = p.x; b.py = p.y; b.pz = p.z; b.yaw = e.yaw; b.s = e.model.scale || 1; b.on = true; b.h = e.height; b.up0 = e.state === 'spawn' ? (1 - c01((b.rT || 0) / 0.9)) * e.height / b.s : 0;
    if (e.state === 'spawn') { if (b.top === undefined) { const r = G.world && G.world.raycast ? G.world.raycast(V(p.x, p.y + 0.6, p.z), UP, 7) : null; b.top = r ? r.t : 3.4; } b.rT = (b.rT || 0) + dt; b.rise = c01(b.rT / 0.9); } else b.rise = 1;
    b.mvOn = !!(s && s.i && s.ph < 2); b.hurt = e.maxHp > 0 ? c01(1 - e.hp / e.maxHp) : 0;
    const S = e.st, ice = S && S.frozen > 0; b.sk = U.damp(b.sk, S && S.stun > 0 && !ice ? 1 : 0, 5, dt); b.fk = U.damp(b.fk, S && S.fear > 0 && !ice ? 1 : 0, 6, dt);
  };
  const feeder = () => ({ on: false, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, fw: 0, sd: 0, v: 0, dy: 0, yaw: 0, s: 1, rise: 1, sk: 0, fk: 0, hurt: 0, up0: 0, seed: Math.random() * 97 });

  // ================================================================ 無人宇宙服
  X.PLANCOL.stsuit = { skin: '#b8b4a8', sec: '#3a3c3e', rough: 0.9, blood: 0x6a6a66, tex: 'smooth' };
  const PS = { hipY: 0.86, hipX: 0.108, L1: 0.385, L2: 0.36, ank: 0.085, spY: 0.1, T: 0.46, shX: 0.205, A1: 0.285, A2: 0.255, g: 1.3, gn: 1, hs: 1.3, fing: 0.95, gripY: 0.1, foot: 1.12 };
  const WHITE = [0.74, 0.725, 0.67], GRIME = [0.36, 0.33, 0.28], BAND = [0.31, 0.335, 0.36], STRIPE = [0.62, 0.25, 0.1], METAL = [0.5, 0.505, 0.5], INK = [0.055, 0.055, 0.06];
  // the outer cloth: gone yellow, dirt in the folds and rubbed in low down; band(x, y, z): 0..1 how much of it is the grey of a joint
  const cloth = (seed, band, low) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 9 + seed, y * 9, z * 9 + seed), f = fbm(x * 46, y * 46 + seed, z * 46), d = c01((n - 0.5) * 2.4 + (low ? low(x, y, z) : 0) + (f - 0.5) * 0.7) * 0.75, b = band ? c01(band(x, y, z)) : 0, k = 0.93 + 0.14 * f;
    for (let i = 0; i < 3; i++) o[i] = lerp(lerp(WHITE[i], BAND[i], b), GRIME[i] * (b > 0.5 ? 0.5 : 1), d) * k;
  };
  const worn = (c, seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 26 + seed, y * 26, z * 26), r = c01((vn(x * 34 + seed, y * 34, z * 34) - 0.66) * 4) * 0.7, k = 0.78 + 0.42 * n; for (let i = 0; i < 3; i++) o[i] = lerp(c[i] * k, GRIME[i] * 0.55, r); };
  // the tools: each its iron and its grip, its length along z, the grip's middle at 0
  const ringSh = (R, r, a0, a1) => { const s = new THREE.Shape(); s.absarc(0, 0, R, a0, a1, false); s.absarc(0, 0, r, a1, a0, true); return s; };
  const ext = (sh, d) => new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: 0.0025, bevelThickness: 0.0025, bevelSegments: 1, curveSegments: 10 });
  const flatZ = (g, z, t) => xf(xf(g, [0, 0, -t / 2]), [0, 0, z], [PI / 2, 0, PI / 2]);
  const TOOLS = () => gk('st_tools', () => {
    const jaw = flatZ(ext(ringSh(0.044, 0.019, 0.62, TAU - 0.62), 0.015), 0, 0.015), box = flatZ(ext(ringSh(0.031, 0.018, 0, TAU - 1e-3), 0.013), 0, 0.013);
    const spanner = { iron: cmerge([xf(jaw, [0, 0, 0.215], [0, 0, 0]), xf(box, [0, 0, -0.15]), bx(0.011, 0.026, 0.17, 0, 0, 0.09), bx(0.009, 0.022, 0.05, 0, 0, -0.1)]), grip: cmerge([bx(0.018, 0.032, 0.13, 0, 0, -0.015), bx(0.021, 0.036, 0.008, 0, 0, 0.05), bx(0.021, 0.036, 0.008, 0, 0, -0.08)]) };
    const hammer = { iron: cmerge([cy(0.011, 0.011, 0.16, 0, 0, 0.12, [PI / 2, 0, 0], 8), cy(0.026, 0.026, 0.06, 0, 0.032, 0.215, null, 12), cy(0.03, 0.03, 0.014, 0, 0.067, 0.215, null, 12), xf(new THREE.ConeGeometry(0.022, 0.075, 4), [0, -0.035, 0.215], [PI, PI / 4, 0], [1, 1, 0.6])]), grip: cmerge([cy(0.017, 0.015, 0.15, 0, 0, -0.03, [PI / 2, 0, 0], 10), cy(0.021, 0.021, 0.012, 0, 0, 0.045, [PI / 2, 0, 0], 10)]) };
    const driver = { iron: cmerge([cy(0.0065, 0.0065, 0.2, 0, 0, 0.14, [PI / 2, 0, 0], 8), bx(0.016, 0.004, 0.024, 0, 0, 0.245), cy(0.012, 0.012, 0.02, 0, 0, 0.05, [PI / 2, 0, 0], 8)]), grip: cmerge([cy(0.019, 0.022, 0.1, 0, 0, -0.01, [PI / 2, 0, 0], 8), xf(new THREE.SphereGeometry(0.022, 8, 6), [0, 0, -0.06])]) };
    for (const t of [spanner, hammer, driver]) { t.all = cmerge([paint(t.iron, worn([0.56, 0.56, 0.55], 3), 9), paint(t.grip, worn([0.55, 0.23, 0.09], 5), 9)]); t.all.name = 'tool'; }
    return [spanner, hammer, driver];
  });
  const suitGeo = () => gk('st_suit', () => {
    const P = PS, T = P.T, S = SS(), Gm = {}, ab = Math.abs, sq = Math.sqrt;
    // the trunk: hard in the breast, cloth at the waist, torn open from the left breast down to the belt (nothing in there but the dark)
    const rip = (x, y, z) => S.cone(x, y, z, 0.055, 0.345, 0.16, 0.12, 0.13, 0.135, 0.008, 0.02);
    const trunk = (x, y, z) => {
      const ax = ab(x); let d = S.ell(x, y, z, 0, T * 0.58, 0, 0.21, 0.27, 0.15);
      d = S.smin(d, S.box(x, y, z, 0, T * 0.62, 0.005, 0.165, 0.16, 0.115, 0.06), 0.05); d = S.smin(d, S.ell(ax, y, z, 0.172, T * 0.84, -0.005, 0.085, 0.09, 0.094), 0.05);
      d = S.smin(d, S.ell(x, y, z, 0, -0.01, 0, 0.165, 0.1, 0.13), 0.06); const a = Math.atan2(x, z); d -= 0.0055 * sin(y * 95 + 1.6 * sin(a * 2)) * seg(y, 0.17, 0.1) * seg(y, -0.09, -0.03); d -= 0.004 * sin(a * 7 + y * 16) * seg(y, 0.3, 0.12);
      return S.smax(d, -rip(x, y, z), 0.008);
    };
    const ck = cloth(1, (x, y) => (seg(y, 0.16, 0.13) - seg(y, 0.0, -0.03)) * 1, (x, y) => c01(0.12 - y) * 2);
    Gm.trunk = sculpt(trunk, [-0.29, -0.13, -0.2], [0.29, 0.56, 0.21], 0.0108, (x, y, z, nx, ny, nz, o) => {
      ck(x, y, z, nx, ny, nz, o); const r = rip(x, y, z), q = c01(1 - (r + 0.001) / 0.007); if (r < 0.03 && z > 0) { const e = c01(1 - r / 0.03) * 0.5; for (let i = 0; i < 3; i++) o[i] = lerp(o[i] * (1 - e), INK[i] * 0.5, q); }
    }, 7);
    // what is on the breast: its box of switches, dials and a hose to either side; a name plate, blank; rings where the arms go in
    const box = [paint(xf(new THREE.BoxGeometry(0.2, 0.125, 0.07), [-0.035, T * 0.66, 0.158]), worn([0.42, 0.43, 0.42], 2), 8), paint(bx(0.18, 0.105, 0.006, -0.035, T * 0.66, 0.196), worn([0.2, 0.21, 0.22], 4), 8)];
    const knob = (x, y, r, c) => box.push(paint(cy(r, r * 1.1, 0.018, x, y, 0.206, [PI / 2, 0, 0], 12), worn(c, 6)));
    knob(-0.1, T * 0.72, 0.014, [0.6, 0.58, 0.5]); knob(-0.062, T * 0.72, 0.011, [0.52, 0.22, 0.1]); knob(-0.1, T * 0.6, 0.011, [0.6, 0.58, 0.5]);
    box.push(paint(cy(0.026, 0.026, 0.012, 0.012, T * 0.69, 0.202, [PI / 2, 0, 0], 18), worn(METAL, 7)), paint(cy(0.021, 0.021, 0.003, 0.012, T * 0.69, 0.2085, [PI / 2, 0, 0], 18), flatC([0.62, 0.6, 0.5], 0.1)), paint(bx(0.003, 0.02, 0.002, 0.016, T * 0.7, 0.211, [0, 0, -0.7]), flatC([0.5, 0.08, 0.05])));
    for (let i = 0; i < 4; i++) box.push(paint(bx(0.008, 0.02, 0.012, -0.072 + i * 0.021, T * 0.6, 0.204, [0.5 - (i % 2), 0, 0]), worn(METAL, 8 + i)));
    box.push(paint(bx(0.085, 0.028, 0.006, 0.105, T * 0.86, 0.137, [-0.32, 0.42, 0]), worn([0.2, 0.22, 0.25], 11)), paint(bx(0.05, 0.004, 0.006, 0.105, T * 0.862, 0.1395, [-0.32, 0.42, 0]), flatC([0.6, 0.58, 0.5])));
    const tor = (R, r, p, rot, n) => xf(new THREE.TorusGeometry(R, r, 8, n || 28), p, rot);
    for (const s of [-1, 1]) box.push(paint(tor(0.083, 0.0115, [s * 0.226, T - 0.055, -0.01], [0, PI / 2 - s * 0.16, s * 0.1]), worn(METAL, 12)));
    box.push(paint(tor(0.121, 0.0145, [0, T + 0.005, 0.0], [PI / 2, 0, 0], 32), worn(METAL, 13)), paint(tor(0.121, 0.009, [0, T + 0.024, 0.0], [PI / 2, 0, 0], 32), worn([0.5, 0.21, 0.09], 14)));
    // the pack: a case with its vents, four jets at its corners (HB: where the gas comes from is Gm.jets), its lid's catches, a tank slung under
    const pk = sculpt((x, y, z) => { let d = S.box(x, y, z, 0, T * 0.62, -0.215, 0.165, 0.225, 0.082, 0.035); d = S.smin(d, S.box(x, y, z, 0, T * 0.62, -0.135, 0.12, 0.17, 0.05, 0.02), 0.02); for (const yy of [0.52, 0.62]) d = S.smax(d, -S.box(x, y, z, 0, T * yy, -0.302, 0.1, 0.011, 0.012, 0.004), 0.004); d = S.smax(d, -S.box(ab(x), y, z, 0.128, T * 0.62, -0.3, 0.004, 0.19, 0.008, 0.002), 0.003); return d; }, [-0.21, 0.02, -0.33], [0.21, 0.56, -0.05], 0.0108, cloth(5, null, (x, y, z) => c01(0.2 - y) * 1.2), 7);
    const jets = [[-0.165, 0.47], [0.165, 0.47], [-0.165, 0.1], [0.165, 0.1]].map(([x, y]) => [x, y, -0.225]);
    Gm.pack = cmerge([pk, paint(cmerge(jets.map(([x, y, z]) => xf(new THREE.CylinderGeometry(0.024, 0.014, 0.034, 10, 1), [x + Math.sign(x) * 0.018, y, z], [0, 0, -Math.sign(x) * PI / 2]))), worn(METAL, 15), 8), paint(cmerge([-0.07, 0.07].map((x) => cy(0.052, 0.052, 0.24, x, 0.03, -0.2, [0, 0, PI / 2], 14)).slice(0, 1).map((g) => xf(g, [0.07, 0, 0]))), worn([0.5, 0.21, 0.09], 16), 8), paint(bx(0.24, 0.02, 0.004, 0, T * 0.88, -0.2985), flatC(STRIPE, 0.2)), paint(cmerge([-1, 1].map((s) => bx(0.026, 0.05, 0.012, s * 0.09, T * 0.36, -0.299))), worn(METAL, 17))]);
    Gm.fit = cmerge(box); Gm.jets = jets;
    // the hoses from the pack round under the arms to the box, ribbed
    const tube = (P0, r, n) => { const c = new THREE.CatmullRomCurve3(P0.map((p) => V(...p))), g = new THREE.TubeGeometry(c, n || 34, r, 8, false), ps = g.attributes.position, nr = g.attributes.normal, uv = g.attributes.uv; for (let i = 0; i < ps.count; i++) { const k = 0.12 * r * sin(uv.getX(i) * (n || 34) * 2.2); ps.setXYZ(i, ps.getX(i) + nr.getX(i) * k, ps.getY(i) + nr.getY(i) * k, ps.getZ(i) + nr.getZ(i) * k); } return g; };
    Gm.hose = paint(cmerge([tube([[-0.13, T * 0.62, 0.17], [-0.2, T * 0.44, 0.165], [-0.235, T * 0.36, 0.04], [-0.2, T * 0.42, -0.12], [-0.12, T * 0.5, -0.18]], 0.0165), tube([[0.06, T * 0.62, 0.17], [0.15, T * 0.45, 0.17], [0.225, T * 0.4, 0.05], [0.2, T * 0.42, -0.11], [0.12, T * 0.5, -0.18]], 0.0165)]), worn([0.24, 0.245, 0.25], 19), 9);
    // the helmet: a shell you see into, its lining dark, the visor broken out of its frame; the lamps at its temples
    const C = 0.175, outer = (x, y, z) => S.ell(x, y, z, 0, C, -0.004, 0.16, 0.168, 0.17), hole = (x, y, z) => S.ell(x, y, z, 0, C + 0.004, 0.172, 0.118, 0.106, 0.12);
    Gm.helm = sculpt((x, y, z) => { let d = Math.max(outer(x, y, z), -(outer(x, y, z) + 0.024)); d = S.smin(d, S.box(x, y, z, 0, C + 0.135, -0.03, 0.03, 0.03, 0.1, 0.02), 0.03); d = S.smax(d, -hole(x, y, z), 0.006); d = S.smax(d, -(y - 0.022), 0.004); return S.smax(d, -(outer(x, y, z) + 0.024), 0.003); }, [-0.19, 0.0, -0.2], [0.19, 0.39, 0.2], 0.0085, (x, y, z, nx, ny, nz, o) => {
      const q = outer(x, y, z); if (q < -0.011) { const k = 0.05 + 0.05 * vn(x * 60, y * 60, z * 60); o[0] = k; o[1] = k * 0.98; o[2] = k * 0.95; return; }
      cloth(9, null, () => -0.25)(x, y, z, nx, ny, nz, o); const st = ab(x) < 0.03 && y > C ? 0.8 : 0; for (let i = 0; i < 3; i++) o[i] = lerp(o[i], STRIPE[i], st);
      const sc = c01((vn(x * 22 + 4, y * 90, z * 22) - 0.72) * 6) * 0.6; for (let i = 0; i < 3; i++) o[i] = lerp(o[i], 0.3, sc);
    }, 6);
    const rimAt = (a, k, dz) => [cos(a) * 0.112 * k, C + 0.004 + sin(a) * 0.101 * k, 0.118 - 0.012 * cos(a) * cos(a) + dz];
    const rimC = new THREE.CatmullRomCurve3([...Array(20)].map((_, i) => V(...rimAt(i / 20 * TAU, 1.02, 0))), true);
    const lamps = []; for (const s of [-1, 1]) lamps.push(paint(bx(0.042, 0.052, 0.08, s * 0.168, C + 0.07, 0.03, [0, s * 0.12, 0]), worn([0.4, 0.41, 0.4], 21), 8), paint(cy(0.018, 0.02, 0.012, s * 0.173, C + 0.07, 0.074, [PI / 2, 0, 0], 12), worn([0.14, 0.14, 0.15], 22)));
    Gm.rim = cmerge([paint(new THREE.TubeGeometry(rimC, 40, 0.0105, 7, true), worn([0.45, 0.42, 0.34], 20), 8)].concat(lamps));
    Gm.lamp = xf(new THREE.SphereGeometry(0.0145, 10, 6), [-0.173, C + 0.07, 0.08], null, [1, 1, 0.5]);
    // (what is left of the glass, in teeth round the frame; most of it low on its left)
    const gp = [], tri = (a, b, c) => { gp.push(...a, ...b, ...c, ...a, ...c, ...b); };
    for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, w = TAU / 22 * (0.75 + 0.4 * hsh(i)), low = c01(cos(a + 0.9) * 1.1), l = 0.14 + 0.2 * hsh(i * 3 + 1) + 0.42 * low * (0.6 + 0.4 * hsh(i + 9)); if (hsh(i + 30) < 0.2 && low < 0.3) continue; tri(rimAt(a, 1, 0), rimAt(a + w, 1, 0), rimAt(a + w * (0.2 + 0.6 * hsh(i + 5)), 1 - l, 0.032 * l)); if (low > 0.45) tri(rimAt(a + w, 1, 0), rimAt(a + w * 1.5, 1 - l * 0.55, 0.018), rimAt(a + w * 0.6, 1 - l * 0.8, 0.026)); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.computeVertexNormals(); Gm.glass = paint(gg, flatC([0.42, 0.3, 0.12], 0.3), 4);
    // arms: the sleeve in rolls over the elbow, a ring at the cuff; the gloves
    const roll = (y, a, y0, w) => 0.0075 * sin((y - y0) * 118) * Math.exp(-Math.pow((y - y0) / w, 2)) * (0.75 + 0.25 * cos(a));
    const sm2 = S.smin, uaF = (x, y, z) => { const a = Math.atan2(x, z); return sm2(S.cone(x, y, z, 0, 0.0, 0, 0, -P.A1, 0, 0.078, 0.064), S.sph(x, y, z, 0, -P.A1, 0, 0.066), 0.02) - roll(y, a, -P.A1, 0.07) - roll(y, a, -0.02, 0.035) * 0.7 - 0.003 * sin(a * 5 + y * 18); };
    Gm.up = sculpt(uaF, [-0.11, -P.A1 - 0.09, -0.11], [0.11, 0.1, 0.11], 0.0102, cloth(12, (x, y) => c01((-y - P.A1 + 0.045) * 60)), 9);
    Gm.upBand = paint(xf(new THREE.CylinderGeometry(0.0795, 0.0775, 0.03, 20, 1, true), [0, -0.105, 0]), worn(STRIPE, 23), 9);
    Gm.fore = cmerge([sculpt((x, y, z) => { const a = Math.atan2(x, z); return S.cone(x, y, z, 0, 0.01, 0, 0, -P.A2 + 0.03, 0, 0.064, 0.05) - roll(y, a, 0, 0.06) - 0.0025 * sin(a * 4 + y * 22); }, [-0.09, -P.A2 - 0.03, -0.09], [0.09, 0.09, 0.09], 0.0098, cloth(14, (x, y) => c01((y + 0.045) * 60), (x, y) => c01(-y - 0.12) * 2), 9), paint(cy(0.057, 0.057, 0.024, 0, -P.A2 + 0.022, 0, null, 20), worn(METAL, 24), 9), paint(cy(0.05, 0.047, 0.016, 0, -P.A2 + 0.003, 0, null, 20), worn(BAND, 25), 9), paint(bx(0.05, 0.05, 0.014, 0, -0.13, 0.052, [0.06, 0, 0]), worn([0.2, 0.21, 0.22], 26), 9)]);
    const gl = (x, y, z, nx, ny, nz, o) => { const e = c01((-y - 0.115) * 20); cloth(16, () => 0.3, () => 0.05)(x, y, z, nx, ny, nz, o); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], [0.42, 0.2, 0.1][i], e * 0.55); };
    const P2 = Object.assign({}, P, { g: 1.5 });
    Gm.fist = sculpt(handFn(P2, HB.HAND.grip, [0.6, 0.7]), [-0.07, -0.26, -0.1], [0.14, 0.04, 0.11], 0.0078, gl, 14); Gm.open = flipX(sculpt(handFn(P2, HB.HAND.open, [0.4, 0.4]), [-0.07, -0.29, -0.1], [0.14, 0.04, 0.11], 0.0078, gl, 14));
    // legs, the boots
    const pv = pelvisFn(P); Gm.seat = sculpt((x, y, z) => { const a = Math.atan2(x, z); return S.smin(pv(x, y, z) - 0.012, S.ell(x, y, z, 0, 0.06, 0, 0.165, 0.09, 0.135), 0.04) - 0.003 * sin(a * 9 + y * 24); }, [-0.26, -0.17, -0.22], [0.26, 0.17, 0.22], 0.0135, cloth(18, null, (x, y) => 0.15), 7);
    Gm.thigh = sculpt((x, y, z) => { const a = Math.atan2(x, z); return S.smin(S.cone(x, y, z, 0, 0.02, 0, 0, -P.L1, 0, 0.108, 0.078), S.sph(x, y, z, 0, -P.L1, 0, 0.08), 0.02) - roll(y, a, -P.L1, 0.08) * 1.15 - 0.0035 * sin(a * 5 + y * 13); }, [-0.14, -P.L1 - 0.11, -0.14], [0.14, 0.13, 0.14], 0.0125, cloth(20, (x, y) => c01((-y - P.L1 + 0.05) * 60), (x, y) => c01(-y - 0.2)), 8);
    const ft = footFn(Object.assign({}, P, { g: 1.35 }), false);
    Gm.shin = sculpt((x, y, z) => { const a = Math.atan2(x, z); return S.cone(x, y, z, 0, 0.01, 0, 0, -P.L2 + 0.03, 0, 0.078, 0.062) - roll(y, a, 0, 0.07) * 1.15 - 0.003 * sin(a * 4 + y * 17); }, [-0.11, -P.L2 - 0.01, -0.11], [0.11, 0.11, 0.11], 0.0115, cloth(22, (x, y) => c01((y + 0.05) * 60), (x, y) => c01(-y - 0.1) * 1.5), 8);
    Gm.boot = cmerge([sculpt((x, y, z) => S.smin(ft(x, y, z) - 0.012, S.cap(x, y, z, 0, 0.0, 0, 0, 0.05, 0, 0.064), 0.03), [-0.1, -P.ank - 0.03, -0.12], [0.1, 0.13, 0.26], 0.0105, (x, y, z, nx, ny, nz, o) => { cloth(24, (a, b) => c01((b - 0.02) * 40), () => 0.18)(x, y, z, nx, ny, nz, o); if (y < -P.ank + 0.022) for (let i = 0; i < 3; i++) o[i] = [0.12, 0.12, 0.125][i] * (0.7 + 0.6 * vn(x * 90, y * 20, z * 90)); }, 8), paint(xf(new THREE.TorusGeometry(0.066, 0.009, 7, 22), [0, 0.066, 0], [PI / 2, 0, 0]), worn(METAL, 27), 9), paint(bx(0.09, 0.016, 0.02, 0, 0.0, 0.068, [-0.5, 0, 0]), worn(STRIPE, 28), 9)]);
    // the belt with what is on it, and at the hip the eye the line is cut from
    const belt = [paint(xf(new THREE.TorusGeometry(0.158, 0.014, 6, 36), [0, 0.1, 0], [PI / 2, 0, 0], [1, 0.83, 1.5]), worn([0.2, 0.2, 0.21], 30), 8)], TL = TOOLS();
    for (const [x, z, r] of [[-0.12, 0.1, 0.75], [0.03, 0.137, 0], [0.145, -0.06, -1.9]]) belt.push(paint(bx(0.072, 0.085, 0.045, x * 1.08, 0.055, z * 1.08, [0, -r, 0]), worn([0.3, 0.31, 0.33], 31 + r), 8), paint(bx(0.076, 0.026, 0.049, x * 1.08, 0.092, z * 1.08, [0, -r, 0]), worn([0.22, 0.225, 0.24], 33 + r), 8));
    belt.push(xf(TL[1].all.clone(), [-0.178, 0.0, -0.015], [PI / 2 + 0.06, 0, 0.1]), xf(TL[2].all.clone(), [0.176, 0.02, 0.055], [PI / 2 - 0.05, 0, -0.08]), paint(xf(new THREE.TorusGeometry(0.02, 0.005, 6, 14), [0.15, 0.085, -0.115], [0, 0.9, 0]), worn(METAL, 36)));
    Gm.belt = cmerge(belt);
    return named(Gm);
  });
  // the cut line at its hip: a flat braid, orange, its end frayed and a hook still on it
  const lineTpl = () => gk('st_line', () => {
    const T = tpl(), n = 22, m = 6; for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) { const a = i / m * TAU, t = j / n, r = 0.0085 * (t > 0.96 ? 1.5 : 1), k = 0.7 + 0.3 * sin(j * 2.6 + i); vert(T, t, cos(a) * r * 1.5, sin(a) * r * 0.7, cos(a), sin(a), 0, 0, i / m, t * 12, t > 0.94 ? [0.5, 0.44, 0.36] : [0.56 * k, 0.24 * k, 0.1 * k]); }
    for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i, b = a + m + 1; T.idx.push(a, a + 1, b, a + 1, b + 1, b); } return T;
  });
  B.stsuit = function (root, M) {
    const P = PS, T = P.T, Gm = suitGeo(), TL = TOOLS(), J = skeleton(root, P), { hips, spine, head, arms, L } = J;
    const fab = coat(M.skin, 'linen', { roughness: 0.94 }), hard = coat(M.sec, 'polymer', { roughness: 0.62 }), steel = mkMat(M, { roughness: 0.42, metalness: 0.55 }, 'steel'), glass = mkMat(M, { roughness: 0.1, metalness: 0.5 }, null);
    put(spine, Gm.trunk, fab); put(spine, Gm.pack, fab); put(spine, Gm.fit, hard); put(spine, Gm.hose, hard); put(head, Gm.helm, fab); put(head, Gm.rim, hard); put(head, Gm.glass, glass); const lamp = put(head, Gm.lamp, M.eye); put(hips, Gm.seat, fab); put(hips, Gm.belt, hard);
    for (const A of arms) { put(A.sh, Gm.up, fab); put(A.sh, Gm.upBand, fab); put(A.el, Gm.fore, fab); put(A.hand, A.s < 0 ? Gm.fist : Gm.open, fab); }
    for (const l of L) { put(l.hip, Gm.thigh, fab); put(l.kn, Gm.shin, fab); put(l.an, Gm.boot, fab); }
    const RA = arms[0], LA = arms[1], held = joint(RA.hand, 0.022, -P.gripY, 0.0); put(held, TL[0].all, steel);
    const line = bender(lineTpl(), 1, 3, 'line'), lm = put(root, line.geo, hard); lm.frustumCulled = false; const hook = joint(root); put(hook, gk('st_hook', () => paint(xf(new THREE.TorusGeometry(0.03, 0.0055, 6, 16), [0, -0.03, 0], null, [0.7, 1.25, 1]), worn(METAL, 40))), steel);
    const b = feeder(), ck = {}, st = { lx: 0, lz: 0, vx: 0, vz: 0, tw: 0, wind: 0, thr: 0, ring: 0, gas: 0, jet: 0, fl: 0 }, N = 7, pts = [...Array(N)].map(() => V()), was = [...Array(N)].map(() => V()), loc = [...Array(N)].map(() => V());
    const tg = V(), pole = V(), dir = V(), q1 = V(), inv = new THREE.Matrix4(), side = V(1, 0, 0); let last = { t: 0 }, roped = false;
    // the line: hangs behind it where it has been, as light as all is here
    function rope(dt, slack) {
      hips.updateWorldMatrix(true, false); q1.set(0.15, 0.06, -0.12).applyMatrix4(hips.matrixWorld); const seg0 = 0.21 * b.s, fy = b.py + 0.015;
      if (!roped || q1.distanceTo(pts[0]) > 2) { roped = true; pts.forEach((p, i) => { p.set(q1.x - sin(b.yaw || 0) * 0.1 * i, Math.max(fy, q1.y - seg0 * i * 0.75), q1.z - cos(b.yaw || 0) * 0.1 * i); was[i].copy(p); }); }
      if (dt > 0) for (let i = 1; i < N; i++) { const p = pts[i], w = was[i], k = Math.exp(-2.2 * dt), x = p.x, y = p.y, z = p.z; p.x += (p.x - w.x) * k; p.y += (p.y - w.y) * k - (slack ? 9 : 2.6) * dt * dt + 0.25 * dt * dt * sin(b.px + i + (last.t || 0) * 2); p.z += (p.z - w.z) * k; w.set(x, y, z); }
      pts[0].copy(q1); for (let r = 0; r < 3; r++) for (let i = 1; i < N; i++) { const p = pts[i], o = pts[i - 1]; dir.subVectors(p, o); const l = dir.length() || 1, d = (l - seg0) / l * (i === 1 ? 1 : 0.5); p.addScaledVector(dir, -d); if (i > 1) o.addScaledVector(dir, d); if (p.y < fy) p.y = fy; }
      inv.copy(root.matrixWorld).invert(); for (let i = 0; i < N; i++) loc[i].copy(pts[i]).applyMatrix4(inv);
      line.line(0, loc, side, 1); line.done(); hook.position.copy(loc[N - 1]); dir.subVectors(loc[N - 1], loc[N - 2]).normalize().negate(); hook.quaternion.setFromUnitVectors(UP, dir);
    }
    // act: { k: 'tool' | 'ring' | 'gas', w: the wind-up 0..1, s: the time since it struck (-1 before) }
    function pose(a, dt, act) {
      const t = (a.t || 0) + b.seed, d = b.rise < 1 ? 1 - sm(c01(b.rise)) : 0, k = act ? act.k : '', w = act ? act.w : 0, s = act ? act.s : -1, on = s >= 0;
      const f = cl(b.fw / 5, -1, 1.4), r = cl(b.sd / 5, -1.2, 1.2), fl = a.flinch || 0;
      // the limbs come after the breast: a loose spring in front of which it is drawn
      if (dt > 0) { st.vx += (-26 * (st.lx - f) - 4.4 * st.vx) * dt; st.lx = cl(st.lx + st.vx * dt, -1.8, 1.8); st.vz += (-26 * (st.lz - r) - 4.4 * st.vz) * dt; st.lz = cl(st.lz + st.vz * dt, -1.8, 1.8); st.tw = U.damp(st.tw, -b.dy * 0.12, 5, dt); }
      const go = (n, v, q) => { st[n] = dt > 0 ? U.damp(st[n], v, q || 20, dt) : act && !on && !dt ? v : st[n]; return st[n]; };
      const wd = go('wind', Math.max(k === 'tool' && !on ? seg(w, 0, 0.62) : 0, a.wind > 0 && !act ? a.wind : 0)), th = go('thr', k === 'tool' && on ? 1 - seg(s, 0.22, 0.6) : 0, 32), rg = go('ring', k === 'ring' ? (on ? 1 - seg(s, 0.75, 1.1) : seg(w, 0.05, 0.6)) : 0, 14), gs = go('gas', k === 'gas' && !on ? seg(w, 0, 0.6) : 0), jt = go('jet', k === 'gas' && on ? 1 - seg(s, 0.42, 0.8) : 0, 26);
      const bob = 0.055 * sin(t * 1.15), hy = P.hipY + 0.34 + bob, lx = st.lx, lz = st.lz, pull = 1 - 0.75 * Math.max(wd, th, rg, gs, jt), sg = b.sk, fr = b.fk;
      root.rotation.set(0, 0, 0); root.position.set(0, b.up0, 0);
      hips.position.set(0.03 * sin(t * 0.7), hy - 0.62 * d - 0.05 * fl, -0.07 * lx - 0.12 * jt - 0.05 * wd);
      hips.rotation.set(0.1 + 0.3 * lx * pull + 0.06 * sin(t * 0.63) - 0.25 * gs - 0.42 * jt - 1.25 * d + 0.35 * sg - 0.3 * fr, 0.16 * sin(t * 0.41) * pull + 0.32 * wd - 0.4 * th, -0.24 * lz + 0.09 * pull + 0.07 * sin(t * 0.53 + 1));
      spine.rotation.set(0.14 + 0.16 * lx * pull - 0.26 * wd + 0.5 * th - 0.42 * rg + 0.4 * gs - 0.38 * jt - 0.35 * fl + 0.25 * sg, st.tw - 0.72 * wd + 0.75 * th + 0.35 * fl * (b.seed % 2 < 1 ? 1 : -1), -0.1 * lz + 0.05 * sin(t * 0.47) + 0.12 * wd - 0.1 * th);
      // the helmet lolls: nothing holds it up from within, but it is turned on you as it strikes
      const lp = 1 - 0.8 * Math.max(wd, th, gs, rg * 0.6); head.rotation.set((0.3 + 0.12 * sin(t * 0.8) - 0.32 * lx) * lp + 0.2 * wd - 0.35 * fl + 0.45 * sg + 0.3 * d, (0.2 * sin(t * 0.37 + 2)) * lp + 0.62 * wd - 0.6 * th - st.tw, (0.3 * sin(t * 0.44) + 0.16 * lz) * lp + 0.25 * fl);
      for (const l of L) {
        const o = l.s < 0 ? 0 : 1.9, k2 = Math.max(gs, 0), kick = jt;
        l.hip.rotation.set(-(l.s < 0 ? 0.68 : 0.3) - 0.1 * sin(t * 0.9 + o) + 0.75 * lx * pull - 0.55 * k2 + 0.3 * kick - 0.2 * rg + 0.35 * (l.s < 0 ? wd : th) - 0.5 * d, 0, l.s * (0.09 + 0.05 * sin(t * 0.7 + o) + 0.1 * rg + 0.12 * kick) - 0.14 * lz);
        l.kn.rotation.set(Math.max(0.05, (l.s < 0 ? 1.15 : 0.62) + 0.16 * sin(t * 0.8 + o + 0.6) + 0.18 * lx + 0.5 * k2 - 0.5 * kick + 0.3 * d), 0, 0); l.an.rotation.set(0.5 + 0.1 * sin(t + o), 0, 0);
      }
      for (const A of arms) {
        const s1 = A.s, o = s1 < 0 ? 0 : 2.4, R = s1 < 0;
        tg.set(s1 * (0.3 + 0.03 * sin(t * 0.9 + o)), T * 0.42 + 0.06 * sin(t * 1.05 + o), 0.34 + 0.03 * sin(t * 0.7 + o)); tg.z -= 0.3 * cl(lx, -0.4, 1.4) * pull; tg.y -= 0.1 * lx * pull; tg.x -= 0.14 * lz;
        pole.set(s1 * 1, -0.5, -0.45);
        if (R) { tg.lerp(q1.set(-0.33, T + 0.27, -0.2), wd); pole.lerp(q1.set(-1, 0.1, -0.2), wd); tg.lerp(q1.set(0.1, T * 0.62, 0.5), th); } else { tg.lerp(q1.set(0.14, T * 0.86, 0.5), wd); tg.lerp(q1.set(0.34, T * 0.4, -0.1), th); }
        tg.lerp(q1.set(s1 * (0.46 + 0.03 * sin(t * 9 + o)), T * 0.95 + 0.06 * rg, 0.16), rg * (R ? 1 : 1)); tg.lerp(q1.set(s1 * 0.2, T * 0.45, 0.2), gs); tg.lerp(q1.set(s1 * 0.42, T * 0.95, 0.12), jt);
        tg.x += s1 * 0.18 * fl; tg.y += 0.12 * fl; tg.lerp(q1.set(s1 * 0.35, T * 0.15, 0.12), Math.max(d, sg * 0.7));
        if (R) dir.set(0.3 - 0.3 * wd, 0.55 + 0.2 * wd - 0.7 * th, 0.75 - 0.9 * wd + 0.9 * th).normalize(); reach(A, P, tg.x, tg.y, tg.z, pole, R ? dir : null, R ? 0 : s1 * 0.5); if (!R) A.hand.rotation.x = -0.25 + 0.12 * sin(t + 1) - 0.6 * wd - 0.5 * rg;
      }
      // (a tool thrown: another from the belt, a moment after)
      const g = (a.t || 0) - (b.gone === undefined ? -9 : b.gone), hv = g < 0 || g > 0.75; held.visible = hv; held.scale.setScalar(hv && g > 0 ? cl((g - 0.75) * 6, 0.05, 1) : 1);
      const fk = hsh(Math.floor(t * 11)) < 0.12 + 0.4 * b.hurt ? 0.25 : 1; lamp.scale.setScalar(fk < 1 ? 0.6 : 1);
      rope(dt);
    }
    // it falls in on itself as what was in it goes out: turned about once by its own jets, over on its back, and flat
    const o0 = {};
    function die(k, dt) {
      const k1 = c01(k / 0.5), k2 = Math.pow(c01((k - 0.12) / 0.5), 1.7), k3 = seg(k, 0.5, 1), hy = lerp(P.hipY + 0.34, 0.15, k2);
      if (o0.y === undefined) for (const [n, o] of [['h', hips], ['s', spine], ['e', head]]) o0[n] = [o.rotation.x, o.rotation.y, o.rotation.z], o0.y = 1;
      const mix = (o, n, x, y, z) => { const q = sm(k1), a = o0[n]; o.rotation.set(lerp(a[0], x, q), lerp(a[1], y, q), lerp(a[2], z, q)); };
      root.position.set(0, 0, -0.3 * k2); root.rotation.set(0, 0.9 * sin(k1 * PI * 0.5), 0); root.scale.set(1, 1, 1);
      hips.position.set(0, hy + 0.12 * sin(k1 * PI) * (1 - k2), 0); mix(hips, 'h', -1.5, 0.05, 0.08 + 0.35 * sin(k1 * PI)); mix(spine, 's', -0.06, 0.12, -0.05); mix(head, 'e', 0.35, 0.55, 0.12);
      for (const l of L) { l.hip.rotation.set(lerp(-0.5, l.s < 0 ? -0.12 : -0.28, k2) - 0.5 * sin(k1 * PI), 0, l.s * lerp(0.1, 0.24, k2)); l.kn.rotation.set(lerp(0.9, l.s < 0 ? 0.2 : 0.62, k2), 0, 0); l.an.rotation.set(0.4, 0, l.s * 0.5 * k2); }
      for (const A of arms) { const s1 = A.s; tg.set(s1 * 0.32, T * 0.5 + 0.2 * sin(k1 * PI), 0.3).lerp(q1.set(s1 * (s1 < 0 ? 0.52 : 0.44), T * (s1 < 0 ? 1.0 : 0.2), -0.1), k2); reach(A, P, tg.x, tg.y, tg.z, pole.set(s1, -0.2, 0.3), null, s1 * 0.3); }
      // (flat: the hips and all above and below them, as they lie)
      spine.scale.set(1.04, 1, lerp(1, 0.72, k3)); head.scale.z = 1 / lerp(1, 0.72, k3); hips.scale.set(1, 1, 1); held.visible = k < 0.35 ? held.visible : true; b.py = b.py || 0; rope(dt || 0, true);
    }
    const whole = () => { spine.scale.set(1, 1, 1); head.scale.set(1, 1, 1); o0.y = undefined; };
    return {
      J, h: 2.06, r: 0.42, fa: { vy: 0, blood: 0x6a6a66 }, stn: b, suit: { held, jets: Gm.jets, spine, head }, core: { r: 0.2, o: V(0, 1.42, 0) },
      hits: [{ n: head, r: 0.158, part: 'head', o: V(0, 0.18, 0) }, { n: spine, r: 0.2, part: 'body', o: V(0, T * 0.55, 0) }, { n: spine, r: 0.15, part: 'body', o: V(0, T * 0.55, -0.2) }, { n: hips, r: 0.175, part: 'body', o: V(0, 0.0, 0) }].concat(L.flatMap((l) => [{ n: l.hip, r: 0.09, part: 'body', o: V(0, -0.2, 0) }, { n: l.kn, r: 0.085, part: 'body', o: V(0, -0.2, 0) }])),
      orn: { head, back: spine, backZ: [-0.14, -0.14], backY: T * 0.6 }, mats: [steel, glass], own: [line.geo], sag: true,
      animate(a) { const dt = clock(ck, a.t || 0); last = a; whole(); if (!b.mvOn) pose(a, dt, null); else last.dt = dt; },
      strike(k, q) { if (!b.mvOn) return; if (k === 'tool' && q.k > 0.07 && !(q.k > 0.3) && !(last.t - b.gone < 0.4)) b.gone = last.t || 0; pose(last, last.dt || 0, { k, w: q.w, s: q.k }); },
      die(e) { const dt = e.deathT - (b.dT || 0); b.dT = e.deathT; die(c01(e.deathT / 1.15), dt > 0 && dt < 0.1 ? dt : 0); },
      down(k) { if (k > 0.002) die(k, 0); else whole(); },
    };
  };

  // ================================================================ 寄生体
  X.PLANCOL.stpara = { skin: '#6a6064', sec: '#c8bca0', rough: 0.4, blood: 0x6a5a1c, tex: 'skin' };
  const AN = [0.63, 1.885, PI, -1.885, -0.63], DR = 0.235, ALEN = 0.8;   // (which way each arm points, 0 ahead; the body's half breadth; an arm's length)
  // one arm, straight: thick at the body and drawn out to a tip, flat beneath, a row of spines down either side and knobs along its back
  const armTpl = () => gk('st_arm', () => {
    const T = tpl(), n = 36, m = 11, hw = (t) => 0.086 * Math.pow(1 - t, 0.72) + 0.007 + 0.02 * Math.exp(-t * 9);
    for (let j = 0; j <= n; j++) { const t = j / n, w = hw(t), sg = 1 + 0.07 * sin(t * 88) * (1 - t * 0.6);
      for (let i = 0; i <= m; i++) {
        const a = i / m * TAU, x = cos(a), y = sin(a), top = y > 0, kn = top ? 0.17 * Math.max(0, 1 - Math.abs(x) * 3.2) * Math.pow(Math.abs(sin(t * 44)), 1.5) : 0, X0 = x * w * sg, Y0 = y * w * (top ? 0.66 * sg + kn : 0.3) , l = Math.hypot(x, y * 1.7) || 1;
        const q = fbm(t * 16, x * 1.6 + 5, y * 1.6), bl = c01((vn(t * 26, x * 1.9, y * 1.9 + 7) - 0.52) * 5), k = 0.74 + 0.6 * q, c = y > -0.15 ? [lerp(0.37, 0.15, bl) * k, lerp(0.325, 0.115, bl) * k, lerp(0.35, 0.15, bl) * k] : [0.52 * k, 0.41 * k, 0.375 * k]; if (kn > 0.09) { c[0] = lerp(c[0], 0.5, 0.6); c[1] = lerp(c[1], 0.43, 0.6); c[2] = lerp(c[2], 0.36, 0.6); }
        vert(T, t, X0, Y0, x / l, y * 1.7 / l, 0.09 * (1 - t), 0, i / m * 2, t * 7, c);
      } }
    for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i, b = a + m + 1; T.idx.push(a, a + 1, b, a + 1, b + 1, b); }
    // the spines: out and somewhat forward, longest a third of the way along; the pair at the tip are hooks
    for (let j = 0; j < 17; j++) for (const s of [-1, 1]) {
      const t = 0.07 + j / 17 * 0.9, w = hw(t), L = (0.085 * sin(c01(t * 1.15 + 0.16) * PI) + 0.022) * (0.8 + 0.4 * hsh(j * 2 + s)), r = 0.0075 + 0.05 * L, i0 = T.t.length, b = 3, up = 0.12 + 0.3 * hsh(j * 5 + s);
      for (let q = 0; q <= b; q++) for (let i = 0; i < 4; i++) { const u = q / b, a = i / 4 * TAU, rr = r * (1 - u * 0.96), ox = w * 0.82 + L * u, cv = -0.35 * L * u * u + up * L * u, k = lerp(0.42, 0.78, u) * (u > 0.8 ? 0.4 : 1); vert(T, Math.min(1, t + (rr * cos(a) + L * u * 0.42) / ALEN), s * ox, cv + rr * sin(a) - w * 0.05, s * 0.25, sin(a), cos(a), u, a, u, [k, k * 0.86, k * 0.66]); }
      for (let q = 0; q < b; q++) for (let i = 0; i < 4; i++) { const a = i0 + q * 4 + i, a2 = i0 + q * 4 + (i + 1) % 4, c = a + 4, d = a2 + 4; if (s > 0) T.idx.push(a, a2, c, a2, d, c); else T.idx.push(a, c, a2, a2, c, d); }
    }
    return T;
  });
  const SACS = [[0, 0.075, -0.01, 0.088], [0.1, 0.06, 0.045, 0.06], [-0.095, 0.062, 0.03, 0.066], [0.055, 0.06, -0.105, 0.058], [-0.06, 0.06, -0.1, 0.052], [0.01, 0.062, 0.11, 0.05], [0.13, 0.04, -0.045, 0.036], [-0.14, 0.04, -0.04, 0.038]];
  const paraGeo = () => gk('st_para', () => {
    const S = SS(), Gm = {};
    const body = (x, y, z) => {
      const a = Math.atan2(x, z), R = Math.hypot(x, z); let w = 0; for (const q of AN) w = Math.max(w, cos(cl(U.wrapAngle(a - q) * 2.1, -PI, PI))); const r = DR - 0.042 + 0.07 * Math.max(0, w);
      let d = S.ell(x, y, z, 0, 0, 0, r, 0.085, r) * 0.9; for (const q of AN) d = S.smin(d, S.cone(x, y, z, sin(q) * 0.08, 0.004, cos(q) * 0.08, sin(q) * 0.2, 0.006, cos(q) * 0.2, 0.08, 0.062), 0.035);
      for (const s of SACS) d = S.smin(d, S.sph(x, y, z, s[0], s[1] - 0.022, s[2], s[3] * 1.02), 0.02);
      d -= 0.006 * (fbm(x * 21, y * 21 + 3, z * 21) - 0.5) + 0.0035 * sin(a * 20) * c01(R * 6 - 0.6);
      return S.smax(d, -S.ell(x, y, z, 0, -0.105, 0, 0.1, 0.07, 0.1), 0.02);
    };
    Gm.body = sculpt(body, [-0.42, -0.14, -0.42], [0.42, 0.19, 0.42], 0.0105, (x, y, z, nx, ny, nz, o) => {
      const q = fbm(x * 15, y * 15, z * 15 + 9), bl = c01((vn(x * 17 + 3, y * 17, z * 17) - 0.52) * 5), k = 0.74 + 0.6 * q; let c = [lerp(0.37, 0.15, bl) * k, lerp(0.325, 0.115, bl) * k, lerp(0.35, 0.15, bl) * k];
      const ns = Math.min(...SACS.map((s) => Math.hypot(x - s[0], y - s[1], z - s[2]) - s[3])); if (y > 0) { const e = c01(1 - Math.max(0, ns) / 0.03); c = [lerp(c[0], 0.4, e), lerp(c[1], 0.15, e), lerp(c[2], 0.12, e)]; }
      if (ny < -0.3) c = [0.52 * k, 0.41 * k, 0.375 * k]; if (y < -0.03 && Math.hypot(x, z) < 0.105) { const e = c01((0.105 - Math.hypot(x, z)) / 0.03); c = [lerp(c[0], 0.24, e), lerp(c[1], 0.045, e), lerp(c[2], 0.04, e)]; }
      o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
    }, 6);
    Gm.sacs = cmerge(SACS.map(([x, y, z, r], i) => { const g = new THREE.SphereGeometry(r, 16, 11), c = flatC([0.55, 0.39, 0.15], 0); xf(g, [x, y, z], [0.3 * i, i, 0], [1, 1.02, 1]); return paint(g, (px, py, pz, nx, ny, nz, o) => { c(px, py, pz, nx, ny, nz, o); const v = c01((0.055 - Math.abs(vn(px * 26 + i, py * 26, pz * 26) - 0.5)) * 24), k = (0.68 + 0.5 * c01(ny)) * (0.85 + 0.3 * vn(px * 50, py * 50, pz * 50)); o[0] = lerp(o[0] * k, 0.4, v * 0.8); o[1] = lerp(o[1] * k, 0.08, v * 0.8); o[2] = lerp(o[2] * k, 0.05, v * 0.8); }, 4); }));
    // the mouth, in the middle beneath: two rings of hooks turned inward
    const hk = []; for (let r = 0; r < 2; r++) for (let i = 0; i < 11 - r * 3; i++) { const a = (i + r * 0.5) / (11 - r * 3) * TAU, R = 0.088 - r * 0.034, L = 0.062 - r * 0.014; hk.push(xf(xf(new THREE.ConeGeometry(0.0095, L, 5), [0, -L / 2, 0], [0, 0, 0]), [sin(a) * R, -0.052 + r * 0.012, cos(a) * R], [0.75 * cos(a), 0, -0.75 * sin(a)])); }
    Gm.hooks = paint(cmerge(hk), (x, y, z, nx, ny, nz, o) => { const k = c01((-y - 0.05) * 18); o[0] = lerp(0.44, 0.82, k); o[1] = lerp(0.3, 0.74, k); o[2] = lerp(0.2, 0.56, k); }, 4);
    return named(Gm);
  });
  // ---- which way the face it lies on looks (n), and where that is from its feet (o): floor, wall or ceiling, by where it is alone
  const UR = V(), D8 = [...Array(8)].map((_, i) => V(sin(i / 8 * TAU), 0, cos(i / 8 * TAU)));
  const surfaceOf = (e, b, dt) => {
    const w = G.world, h = e.height, p = e.pos; b.n = b.n || V(0, 1, 0); b.o = b.o || V(); b.face = b.face || 'floor'; b.sT = (b.sT || 0) - dt;
    if (!w || !w.raycast || e.state === 'spawn') { b.face = 'floor'; b.n.copy(UP); b.o.set(0, 0, 0); return; }
    if (b.sT > 0 && b.sp && b.sp.distanceToSquared(p) < 0.0009) return; b.sp = (b.sp || V()).copy(p); b.sT = b.mvOn ? 0.04 : 0.1;
    const f = w.floorBelow(p.x, p.y + 0.35, p.z); b.gap = f > -50 ? p.y - f : 9;
    if (b.gap < 0.2) { b.face = 'floor'; b.n.copy(UP); b.o.set(0, 0, 0); return; }
    UR.set(p.x, p.y + h * 0.5, p.z); const c = w.raycast(UR, UP, h * 0.5 + 0.22);
    if (c) { b.face = 'ceil'; b.n.set(0, -1, 0); b.o.set(0, h * 0.5 + c.t, 0); return; }
    let best = e.radius + 0.42, k = -1; for (let i = 0; i < 8; i++) { const r = w.raycast(UR, D8[i], best); if (r && r.t < best) { best = r.t; k = i; b.wn = r.normal || r.n; } }
    if (k < 0) { b.face = 'air'; return; }
    b.face = 'wall'; if (b.wn && Math.hypot(b.wn.x, b.wn.z) > 0.5) b.n.set(b.wn.x, 0, b.wn.z).normalize(); else b.n.copy(D8[k]).negate(); const dn = -(D8[k].x * b.n.x + D8[k].z * b.n.z); b.o.set(-b.n.x * best * dn, h * 0.5, -b.n.z * best * dn);
  };
  B.stpara = function (root, M) {
    const Gm = paraGeo(), J = { root, disc: joint(root, 0, 0.17, 0) }; J.spine = J.body = J.disc; J.sac = joint(J.disc); J.maw = joint(J.disc); J.head = J.sac;
    const flesh = coat(M.skin, 'skin', { roughness: 0.36 }), hookM = coat(M.sec, null, { roughness: 0.42 }), sacM = mkMat(M, { roughness: 0.16, metalness: 0 }, null); sacM.emissive.setHex(0x2a1804); sacM.emissiveIntensity = 0.55;
    put(J.disc, Gm.body, flesh); put(J.sac, Gm.sacs, sacM); put(J.maw, Gm.hooks, hookM);
    const T = armTpl(), arm = bender(T, 5, 1.6, 'arms'), am = put(root, arm.geo, flesh); am.frustumCulled = false;
    const b = feeder(), ck = {}, st = { ph: Math.random(), cr: 0, sp: 0, sl: 0, br: 0, sw: 0, fl: 0, slow: 0 }, P4 = [V(), V(), V(), V()], S = V(), q0 = new THREE.Quaternion(), qY = new THREE.Quaternion(), qW = new THREE.Quaternion(), qI = new THREE.Quaternion(), mtx = new THREE.Matrix4(), f = V(), r = V(), n = V(), vl = V(), tip = [...Array(5)].map(() => V()), O = V(); let last = { t: 0 }, frame = 0, fresh = true;
    qW.identity(); const OFF = V();
    // it turns to whatever it lies on, and its middle comes away from there or down on to it
    function lie(dt, air) {
      qY.setFromAxisAngle(UP, b.yaw || 0); n.copy(b.n || UP); O.copy(b.o || OFF.set(0, 0, 0));
      f.set(sin(b.yaw || 0), 0, cos(b.yaw || 0)); if (air) { const k = air.k; n.copy(UP).multiplyScalar(0.3 + 0.7 * k).addScaledVector(f, -0.95 * (1 - k)).normalize(); O.set(0, 0.2 * (1 - k), 0); } else if (b.face === 'air') { n.copy(UP); O.set(0, 0.1, 0); }
      else if (b.face === 'wall') { if (b.vy > -0.4) f.set(b.vx * 0.35, 1, b.vz * 0.35); else f.set(0, -1, 0); }
      f.addScaledVector(n, -f.dot(n)); if (f.lengthSq() < 1e-4) f.set(n.y, 0, -n.x).addScaledVector(UP, 0.01); f.normalize(); r.crossVectors(n, f); mtx.makeBasis(r, n, f); q0.setFromRotationMatrix(mtx);
      if (fresh || !dt) { if (fresh) { qW.copy(q0); OFF.copy(O); } fresh = false; } else { qW.slerp(q0, 1 - Math.exp(-11 * dt)); OFF.lerp(O, 1 - Math.exp(-13 * dt)); }
      qI.copy(qY).invert(); root.quaternion.copy(qI).multiply(qW); root.position.copy(OFF).applyQuaternion(qI).divideScalar(b.s); root.position.y += b.up0;
      vl.set(b.vx, b.vy, b.vz).applyQuaternion(q0.copy(qW).invert()).divideScalar(b.s);
    }
    function lay(raise, w) { for (let i = 0; i < 5; i++) { S.set(cos(AN[i]), 0, -sin(AN[i])); arm.lay(i, P4x(i), S, w || 1, raise); } arm.done(); }
    const way = [...Array(5)].map(() => [V(), V(), V(), V()]), P4x = (i) => way[i];
    function pose(a, dt, act) {
      const t = (a.t || 0) + b.seed, k = act ? act.k : '', w = act ? act.w : 0, s = act ? act.s : -1, on = s >= 0, fl = a.flinch || 0, d = b.rise < 1 ? 1 - sm(b.rise) : 0;
      const go = (nm, v, q) => (st[nm] = dt > 0 ? U.damp(st[nm], v, q || 20, dt) : st[nm]);
      const T0 = act && act.T || 0.6, air = k === 'leap' && on && s < T0 ? { k: seg(s, T0 * 0.62, T0) } : null;
      lie(dt, air);
      const cr = go('cr', (k === 'leap' || k === 'spines' || k === 'slam') && !on ? seg(w, 0, 0.7) : a.wind > 0 && !act ? a.wind : 0, 16), sp = go('sp', air ? 1 - 0.6 * air.k : 0, 22), sl = go('sl', k === 'slam' && !on ? seg(w, 0.1, 0.75) : 0, 18), sw = go('sw', k === 'slam' && on ? 1 - seg(s, 0.3, 0.7) : 0, 40), br = go('br', k === 'spines' ? (on ? 1 - seg(s, 0.05, 0.4) : seg(w, 0, 0.8)) : 0.25 * b.hurt + 0.6 * fl, 18), fp = go('fl', b.flop > 0 ? 1 : 0, 12), flat = k === 'leap' && on && s >= T0 ? Math.exp(-(s - T0) * 5) : 0;
      const v = Math.hypot(vl.x, vl.z), A = cl(0.05 + v * 0.032, 0, 0.21), go1 = c01(v / 0.8); if (dt > 0) st.ph += dt * (v > 0.15 ? v / (4 * A) : 0);
      const ux = v > 0.05 ? vl.x / v : 0, uz = v > 0.05 ? vl.z / v : 0, br1 = 1 + 0.03 * sin(t * 2.1);
      J.disc.position.set(0, 0.17 + 0.012 * sin(t * 2.1) + 0.02 * go1 * Math.abs(sin(st.ph * TAU)) - 0.075 * cr * (k === 'slam' ? 0 : 1) + 0.13 * sl - 0.09 * flat + 0.05 * br * (k ? 1 : 0) - 0.05 * fl - 0.1 * d, 0);
      J.disc.rotation.set(0.1 * go1 * uz - 0.45 * sl + 0.5 * sw - 0.3 * fl + 0.12 * cr, 0.07 * sin(st.ph * TAU) * go1, -0.1 * go1 * ux + 0.05 * sin(t * 1.3)); const qk = br1 + 0.22 * cr + 0.1 * br - 0.16 * flat; J.sac.scale.set(qk, qk + 0.05 * sin(t * 3.1) * (1 + 2 * cr), qk); J.maw.scale.set(1 + 0.45 * sp + 0.12 * sin(t * 2.6), 1 + 0.6 * sp, 1 + 0.45 * sp + 0.12 * sin(t * 2.6)); sacM.emissiveIntensity = 0.5 + 0.9 * cr + 0.6 * sp;
      J.disc.updateMatrix();
      for (let i = 0; i < 5; i++) {
        const g = AN[i], c0 = cos(g), s0 = sin(g), W = way[i], fr = i === 0 || i === 4, ph = (st.ph + i * 0.4) % 1, sway = 0.09 * sin(t * 1.4 + i * 2.1) * (1 - go1);
        // where its tip rests, and the step: back along the ground at the pace it goes, and over to the front again
        const RR = (0.86 + 0.05 * sin(i * 2.4)) * (1 - 0.32 * cr * (sl > 0.02 && fr ? 0 : 1)) * (1 + 0.12 * flat) - 0.45 * d, ga = g + sway, stn = ph < 0.5, u = stn ? ph * 2 : (ph - 0.5) * 2, fwd = (stn ? 1 - 2 * u : -1 + 2 * sm(u)) * A * go1, up = stn ? 0 : 0.13 * go1 * sin(u * PI), tp = tip[i];
        tp.set(sin(ga) * RR + ux * fwd, 0.012 + up, cos(ga) * RR + uz * fwd);
        const lift = 0.16 + 0.05 * sin(t * 1.7 + i) + up * 0.7 + 0.13 * cr;
        W[0].set(s0 * 0.14, 0.004, c0 * 0.14).applyMatrix4(J.disc.matrix); W[1].set(s0 * (0.45 - 0.05 * cr), W[0].y + lift, c0 * (0.45 - 0.05 * cr)); W[3].copy(tp); W[2].set(lerp(tp.x, s0 * 0.5, 0.36) - c0 * sway * 0.4, 0.1 + up * 1.3 + 0.12 * cr, lerp(tp.z, c0 * 0.5, 0.36) + s0 * sway * 0.4);
        // thrown wide in the air, the tips curling in to take hold
        if (sp > 0.01) { const x = 0.98; W[1].lerp(n.set(s0 * 0.5, 0.3, c0 * 0.5), sp); W[2].lerp(n.set(s0 * x, 0.12, c0 * x), sp); W[3].lerp(n.set(s0 * 0.86, -0.24, c0 * 0.86), sp); }
        // the two in front reared up over it, and brought down ahead
        if (fr && (sl > 0.01 || sw > 0.01)) { const x = Math.sign(s0); if (sl > 0.01) { W[1].lerp(n.set(x * 0.2, 0.62, 0.28), sl); W[2].lerp(n.set(x * 0.3, 1.02, 0.12), sl); W[3].lerp(n.set(x * 0.36, 0.98 + 0.03 * sin(t * 22), -0.3), sl); } if (sw > 0.01) { W[1].lerp(n.set(x * 0.22, 0.3, 0.6), sw); W[2].lerp(n.set(x * 0.28, 0.14, 1.0), sw); W[3].lerp(n.set(x * 0.2, 0.015, 1.38), sw); } }
        // on its back: all five beating at the air
        if (fp > 0.01) { W[1].lerp(n.set(s0 * 0.42, -0.02, c0 * 0.42), fp); W[2].lerp(n.set(s0 * (0.6 + 0.12 * sin(t * 13 + i * 2)), 0.42, c0 * 0.6), fp); W[3].lerp(n.set(s0 * 0.3 + 0.22 * sin(t * 15 + i * 1.7), 0.66, c0 * 0.3 + 0.2 * cos(t * 14 + i)), fp); }
        if (fl > 0.02) { const q = fl * 0.35; W[2].y += 0.4 * q; W[3].lerp(n.set(s0 * 0.5, 0.25, c0 * 0.5), q); }
      }
      if (fp > 0.01) { J.disc.position.y = lerp(J.disc.position.y, 0.14, fp); J.disc.rotation.x += PI * fp; }
      if (++frame % 2 && b.far) return; lay(br * 0.75);
    }
    // it draws up: over on its back where it falls, and the arms shut over its mouth
    let o1 = null;
    function die(k) {
      const k1 = sm(c01(k / 0.42)), k2 = seg(k, 0.3, 1), tw = Math.exp(-k * 3) * sin(k * 40) * (k < 1 ? 1 : 0); if (!o1) o1 = root.quaternion.clone();
      root.position.set(0, 0, 0); q0.identity(); root.quaternion.copy(o1).slerp(q0, c01(k / 0.25));
      J.disc.position.set(0, 0.17 + 0.32 * sin(k1 * PI) - 0.055 * k2, 0); J.disc.rotation.set(PI * k1, 0.3 * k1, 0.12 * k2); const q = 1 - 0.42 * k2; J.sac.scale.set(q * 1.12, q, q * 1.12); J.maw.scale.setScalar(1); sacM.emissiveIntensity = 0.5 * (1 - k2);
      J.disc.updateMatrix(); for (let i = 0; i < 5; i++) {
        const g = AN[i], c0 = cos(g), s0 = sin(g), W = way[i], b0 = 0.14; W[0].set(s0 * b0, 0, c0 * b0).applyMatrix4(J.disc.matrix); const X0 = W[0].x / b0, Z0 = W[0].z / b0, l = Math.hypot(X0, Z0) || 1, x = X0 / l, z = Z0 / l, e = c01(k2 * 1.25 - 0.05 * i);
        W[1].set(x * lerp(0.5, 0.52, e), lerp(0.2, 0.08, e), z * lerp(0.5, 0.52, e)); W[2].set(x * lerp(0.8, 0.5, e), lerp(0.16, 0.46, e) + 0.06 * tw, z * lerp(0.8, 0.5, e)); W[3].set(x * lerp(0.86, 0.06, e) + 0.08 * tw, lerp(0.03, 0.3 + 0.03 * i, e), z * lerp(0.86, 0.06, e));
      } lay(-0.4 * k2, 1 - 0.14 * k2);
    }
    const whole = () => { o1 = null; };
    return {
      J, h: 0.62, r: 0.42, fa: { vy: 0, blood: 0x6a5a1c }, stn: b, core: { r: 0.17, o: V(0, 0.2, 0) },
      hits: [{ n: J.sac, r: 0.135, part: 'head', o: V(0, 0.07, 0) }, { n: J.disc, r: 0.25, part: 'body', o: V(0, 0, 0) }].concat(AN.map((g) => ({ n: J.disc, r: 0.13, part: 'body', o: V(sin(g) * 0.4, 0.02, cos(g) * 0.4) }))),
      orn: { head: J.disc, back: J.disc, backZ: [-0.12, 0.12], backY: 0.08 }, mats: [sacM], own: [arm.geo], sag: true, tips: tip,
      animate(a) { const dt = clock(ck, a.t || 0); last = a; whole(); last.dt = dt; if (!b.mvOn) pose(a, dt, null); },
      strike(k, q) { if (b.mvOn) pose(last, last.dt || 0, { k, w: q.w, s: q.k, T: q.T }); },
      die(e) { die(c01(e.deathT / 0.95)); },
      down(k) { if (k > 0.002) die(k); else whole(); },
    };
  };

  // ---------------------------------------------------------------- how they get about
  // The suit drifts: it is slow to come up to its pace and to lose it. The parasite goes up a wall when one is near, on over the ceiling
  // where that is low enough, and is on you from there; struck hard enough while it clings, it comes off and lies on its back a while.
  // (Decided where the foe is run; what the others see is where it is: surfaceOf)
  const CL = { up: 3.1, wall: 2.7, ceil: 3.6, top: 6.2, stay: 6, off: 0.16, lie: 1.25 };
  const move0 = EP.decideMove, phys0 = EP.physics;
  const drift = (e, o, dt) => { const s = e._drift || (e._drift = { x: 0, z: 0 }), k = 1 - Math.exp(-1.7 * dt), v = o.speed === undefined ? e.speed : o.speed; s.x += (o.x * v - s.x) * k; s.z += (o.z * v - s.z) * k; const l = Math.hypot(s.x, s.z); return l > 0.05 ? { x: s.x / l, z: s.z / l, speed: l } : { x: 0, z: 0 }; };
  const crawl = (e) => e._crawl || (e._crawl = { s: 'floor', cd: RN(0.5, 2.5), t: 0, look: 0, n: V(), hp: 0, lie: 0 });
  // a wall by it that goes up, whole, from its knees to well over your head
  const wallBy = (e) => {
    const w = G.world, p = e.pos, h = e.height; let best = 7, hit = null;
    for (let i = 0; i < 8; i += 2) { UR.set(p.x, p.y + h * 0.5, p.z); const r = w.raycast(UR, D8[i], best), N = r && (r.normal || r.n); if (!r || !N || Math.abs(N.y) > 0.2 || r.c && (r.c.dest || r.c.navIgnore)) continue; UR.y = p.y + 2.5; const r2 = w.raycast(UR, D8[i], best + 0.4); if (!r2 || Math.abs(r2.t - r.t) > 0.15) continue; if (r.t > 1.2 && H0().run(H0().onFloor(p), D8[i], r.t - 0.7) < r.t - 1.3) continue; if (-(N.x * D8[i].x + N.z * D8[i].z) < 0.95) continue; best = r.t; hit = { d: D8[i], n: V(N.x, 0, N.z).normalize(), t: r.t }; }
    return hit;
  };
  const H0 = () => MV.H;
  const letGo = (e, c, hard) => { c.hop = null; c.s = 'drop'; c.t = 0; c.cd = RN(2, 4); c.hard = hard; if (hard) { if (e.attackState) { e.attackState = null; e.atk = 0; e.wind = 0; } e.atkCd = Math.max(e.atkCd, 1.6); } e.vel.set(c.n.x * 2.2, 0, c.n.z * 2.2); e.grounded = false; };
  EP.decideMove = function (tgt, toT, d, dt) {
    const o = move0.call(this, tgt, toT, d, dt), k = this.def.stn; if (k === 'suit') return drift(this, o, dt); if (k !== 'para') return o;
    const c = crawl(this); c.toX = toT.x / (d || 1); c.toZ = toT.z / (d || 1); c.d = d;
    if (c.lie > 0) { c.lie -= dt; this.atkCd = Math.max(this.atkCd, 0.35); return { x: 0, z: 0 }; }
    if (c.s !== 'floor') return { x: 0, z: 0 };
    c.cd -= dt;
    if (c.go) { c.go.t0 -= dt; c.look -= dt; if (c.go.t0 <= 0) { c.go = null; c.cd = 1.5; return o; } if (c.look <= 0) { c.look = 0.15; const w = G.world.raycast(UR.set(this.pos.x, this.pos.y + this.height * 0.5, this.pos.z), c.go.d, 8); if (!w) { c.go = null; c.cd = 1.5; return o; } if (w.t < this.radius + 0.2) { c.s = 'wall'; c.n.copy(c.go.n); c.in = c.go.d; c.t = 0; c.y0 = this.pos.y; c.hp = this.hp; c.go = null; this.vel.set(0, 0, 0); return { x: 0, z: 0 }; } } return { x: c.go.d.x, z: c.go.d.z, speed: this.speed }; }
    if (c.cd <= 0 && this.hasLOS && this.grounded && !this._deep && d < 18 && Math.abs(toT.y) < 2.5) { c.cd = 0.6; const w = wallBy(this); if (w) c.go = { d: w.d, n: w.n, t0: w.t / this.speed + 0.8 }; }
    return o;
  };
  // room for all of it at (x, y, z), and the floor beneath one you can walk to
  const fits = (e, x, y, z, fy) => { const r = e.radius * 0.8, h = e.height; return G.world.boxFree(x - r, y + 0.04, z - r, x + r, y + h - 0.04, z + r) && E.walkOk(x, z, fy); };
  // (a slope or a ledge in the corner over it: past it at a stretch, to where the ceiling is flat)
  const corner = (e, c, f) => {
    if (c.toX * c.n.x + c.toZ * c.n.z < -0.3) return false; const w = G.world, p = e.pos, h = e.height;
    for (let k = 0.5; k < 1.9; k += 0.2) { const x = p.x + c.n.x * k, z = p.z + c.n.z * k, u = w.raycast(UR.set(x, p.y + h * 0.5, z), UP, 2.4); if (!u) continue; const cy0 = p.y + h * 0.5 + u.t, u2 = w.raycast(UR.set(x + c.n.x * 0.35, p.y + h * 0.5, z + c.n.z * 0.35), UP, 2.6), y = cy0 - h - 0.02; if (!u2 || Math.abs(u2.t - u.t) > 0.04 || cy0 - f > CL.top || !fits(e, x, y, z, f) || !w.los(e.centerPos(), V(x, y + h * 0.5, z))) continue; c.s = 'ceil'; c.cy = cy0; c.t = Math.min(c.t, 1.5); c.hop = { a: p.clone(), b: V(x, y, z), k: 0, T: Math.max(0.2, Math.hypot(k, y - p.y) / 4) }; return true; }
    return false;
  };
  function cling(e, c, dt) {
    const w = G.world, p = e.pos, h = e.height, st = e.st || {}; c.t += dt; e.vel.set(0, 0, 0); e.grounded = false; e.mv = 0; e.hitWallFlag = false;
    if (st.frozen > 0) return; const f = w.floorBelow(p.x, p.y + 0.3, p.z); if (!(f > -50)) return letGo(e, c, false);
    if (st.stun > 0 || st.fear > 0 || e.kbT > 0 || c.hp - e.hp > e.maxHp * CL.off) return letGo(e, c, true);
    const A = e.attackState, busy = !!A || st.root > 0, sm0 = G.combat.speedMul ? G.combat.speedMul(e) : 1; if (c.t > CL.stay && !A) return letGo(e, c, false);
    if (c.s === 'wall') {
      const g = w.raycast(UR.set(p.x, p.y + h * 0.5, p.z), c.in, e.radius + 0.7); if (!g) return letGo(e, c, false);
      const gap = g.t - e.radius * 0.8; p.x += c.in.x * U.clamp(gap, -2 * dt, 2 * dt); p.z += c.in.z * U.clamp(gap, -2 * dt, 2 * dt); if (busy) return;
      const up = w.raycast(UR.set(p.x, p.y + h * 0.5, p.z), UP, h + CL.wall * dt + 0.1), v = CL.wall * sm0 * dt, y1 = p.y + v;
      if (up && up.t < h * 0.5 + v + 0.06) { // (under the ceiling: out over it, if it is one to go by)
        const cy0 = p.y + h * 0.5 + up.t; if (cy0 - f < CL.top && (c.toX * c.n.x + c.toZ * c.n.z > -0.3)) { p.y = cy0 - h - 0.02; c.s = 'ceil'; c.fy = f; c.cy = cy0; c.t = Math.min(c.t, 1.5); } return;
      }
      const stop = c.y0 + (c.goUp === undefined ? (c.goUp = RN(2.2, CL.up)) : c.goUp), top = w.raycast(UR.set(p.x, p.y + h * 0.5, p.z), UP, CL.top), over = top && p.y + h * 0.5 + top.t - f < CL.top;
      if (y1 < stop || over) { const g2 = w.raycast(UR.set(p.x, y1 + h * 0.8, p.z), c.in, e.radius + 0.7); if (g2 && Math.abs(g2.t - g.t) < 0.2) { p.y = y1; return; } if (over && corner(e, c, f)) return; }
      // (as high as it goes: along it, towards you)
      const tx = -c.n.z, tz = c.n.x, s = Math.sign(tx * c.toX + tz * c.toZ), al = Math.abs(tx * c.toX + tz * c.toZ); if (al < 0.25) return; const nx = p.x + tx * s * v, nz = p.z + tz * s * v;
      const g3 = w.raycast(UR.set(nx + tx * s * 0.3, p.y + h * 0.5, nz + tz * s * 0.3), c.in, e.radius + 0.7); if (g3 && Math.abs(g3.t - g.t) < 0.15 && fits(e, nx + c.n.x * 0.05, p.y, nz + c.n.z * 0.05, f)) { p.x = nx; p.z = nz; }
    } else {
      if (c.hop) { const q = c.hop; q.k += dt / q.T; p.lerpVectors(q.a, q.b, sm(c01(q.k))); if (q.k >= 1) c.hop = null; return; }
      if (busy || c.d < 2.2) return; const v = CL.ceil * sm0 * dt, nx = p.x + c.toX * v, nz = p.z + c.toZ * v, up = w.raycast(UR.set(nx + c.toX * 0.3, p.y + h * 0.5, nz + c.toZ * 0.3), UP, h), f2 = w.floorBelow(nx, p.y, nz);
      if (up && Math.abs(p.y + h * 0.5 + up.t - c.cy) < 0.06 && f2 > -50 && Math.abs(f2 - f) < 0.7 && fits(e, nx, p.y, nz, f2)) { p.x = nx; p.z = nz; } else c.t += dt * 2;
    }
  }
  EP.physics = function (dt, mx, mz, speed) {
    const c = this._crawl; if (!c || c.s === 'floor' || this.def.stn !== 'para') return phys0.call(this, dt, mx, mz, speed);
    if (c.s !== 'drop' && !c.off) { cling(this, c, dt); if (c.s !== 'drop') { c.goUp = c.s === 'wall' ? c.goUp : undefined; return; } }
    // (let go of its own will it comes down slowly, on its feet; the others' screens tell the two apart by that: AMB.para)
    if (!c.hard && !c.off && this.vel.y < -1.6) this.vel.y = -1.6;
    const r = phys0.call(this, dt, mx, mz, speed); c.t += dt; c.goUp = undefined;
    if (this.grounded || c.t > 4) { if (c.hard && !c.off) { c.lie = CL.lie; this.attackState = null; } c.s = 'floor'; c.off = false; c.hard = false; if (!(c.cd > 0)) c.cd = RN(1.5, 3.5); }
    return r;
  };

  // ---------------------------------------------------------------- how they sound (made here of audio.js's pieces)
  const mk = (pos, dur, vol, fn, wet) => { if (G.sfx && G.sfx.make) G.sfx.make(pos, dur, vol, fn, wet); };
  const hiss = (k, t, d, g, f0, f1) => { k.nz({ t, f: [['bandpass', f0 || 4200, 0.8, f1 || 2600, d]], g, a: d * 0.08, d: d * 0.92 }); k.nz({ t, buf: 'pink', f: [['bandpass', 900, 1.2]], g: g * 0.35, a: 0.02, d: d * 0.8 }); };
  const clink = (k, t, f, g) => { for (const [m, q] of [[1, 1], [2.76, 0.5], [5.4, 0.25]]) k.tn({ t, type: 'sine', f0: f * m, f1: f * m * 0.995, g: g * q * 0.5, a: 0.0008, d: 0.09 / Math.sqrt(m) }); k.nz({ t, f: [['highpass', 2600]], g: g * 0.5, a: 0.0005, d: 0.01 }); };
  const squish = (k, t, d, g, f) => { k.nz({ t, buf: 'pink', f: [['bandpass', k.vr(f || 700, 0.25), 3.5, (f || 700) * 2.1, d]], g, a: d * 0.35, d: d * 0.65 }); k.nz({ t: t + d * 0.3, buf: 'brown', f: [['lowpass', 420]], g: g * 0.8, a: 0.003, d: d * 0.6 }); };
  const ticks = (k, t, d, n, g) => { for (let i = 0; i < n; i++) k.nz({ t: t + d * (i + Math.random() * 0.7) / n, f: [['bandpass', k.vr(3300, 0.35), 8]], g: g * (0.5 + 0.5 * Math.random()), a: 0.0005, d: 0.008 }); };
  const radio = (k, t, d, g) => { k.nz({ t, f: [['bandpass', 1900, 1.6]], g: g * 0.6, a: 0.004, d }); for (let i = 0; i < 4; i++) { const u = t + d * i / 4; k.tn({ t: u, type: 'sawtooth', lp: 2300, f0: k.vr(260, 0.35), f1: k.vr(210, 0.35), g: g * 0.2, a: 0.01, d: d / 5 }); } k.nz({ t: t + d, f: [['highpass', 1500]], g: g * 0.8, a: 0.0006, d: 0.02 }); };
  const SND = {
    radio(pos, v) { mk(pos, 0.8, 0.32 * v, (k) => { radio(k, k.t, k.vr(0.42, 0.3), 0.8); hiss(k, k.t + 0.1, 0.4, 0.3); }); },
    leak(pos, v) { mk(pos, 0.5, 0.16 * v, (k) => hiss(k, k.t, k.vr(0.34, 0.3), 0.7, 5200, 3600)); },
    out(pos) { mk(pos, 1.6, 0.85, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 700]], g: 0.8, a: 0.002, d: 0.08 }); hiss(k, k.t, 1.3, 1, 5200, 700); k.tn({ t: k.t + 0.05, type: 'sawtooth', lp: 1500, f0: 620, f1: 120, fd: 0.7, g: 0.12, a: 0.05, d: 0.7 }); }); },
    lies(pos) { mk(pos, 0.5, 0.55, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 420]], g: 1, a: 0.002, d: 0.14 }); k.nz({ t: k.t + 0.02, buf: 'pink', f: [['bandpass', 1300, 1]], g: 0.3, a: 0.02, d: 0.18 }); clink(k, k.t + 0.03, 1350, 0.4); clink(k, k.t + 0.13, 1720, 0.22); }); },
    crawl(pos, v) { mk(pos, 0.12, 0.2 * v, (k) => { squish(k, k.t, 0.07, 0.5, 900); ticks(k, k.t, 0.06, 3, 0.6); }); },
    chirr(pos, v) { mk(pos, 0.6, 0.42 * v, (k) => { ticks(k, k.t, 0.34, 16, 0.7); squish(k, k.t + 0.06, 0.3, 0.6, 520); k.tn({ t: k.t, type: 'sawtooth', lp: 900, f0: 74, f1: 112, g: 0.16, a: 0.08, d: 0.3 }); }); },
    plop(pos, v) { mk(pos, 0.45, 0.6 * v, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 520]], g: 1, a: 0.002, d: 0.11 }); squish(k, k.t + 0.01, 0.2, 0.8, 480); ticks(k, k.t + 0.05, 0.2, 5, 0.4); }); },
    burst(pos) { mk(pos, 0.9, 0.8, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['lowpass', 1500]], g: 1, a: 0.001, d: 0.09 }); squish(k, k.t + 0.03, 0.35, 1, 420); squish(k, k.t + 0.3, 0.4, 0.6, 620); ticks(k, k.t + 0.3, 0.45, 12, 0.35); }); },
  };
  if (G.sfx && G.sfx.monster) {
    const mon0 = G.sfx.monster, die0 = G.sfx.monsterDie;
    G.sfx.monster = function (pos, kind, pitch, vol) { if (kind === 'stsuit') return SND.radio(pos, vol || 1); if (kind === 'stpara') return SND.chirr(pos, vol || 1); return mon0.apply(this, arguments); };
    G.sfx.monsterDie = function (pos, kind) { if (kind === 'stsuit') return SND.out(pos); if (kind === 'stpara') return SND.burst(pos); return die0.apply(this, arguments); };
  }

  // ---------------------------------------------------------------- what comes off them, on every screen
  const _w = V(), _d = V(), camD = (p) => p.distanceTo(G.camera.position), GAS = [0.8, 0.83, 0.86];
  const puff = (p, d, v, n, s, life) => { for (let i = 0; i < n; i++) { const q = v * RN(0.5, 1); FX().norm.spawn(p.x, p.y, p.z, d.x * q + RN(-0.25, 0.25), d.y * q + RN(-0.2, 0.3), d.z * q + RN(-0.25, 0.25), life * RN(0.7, 1.2), s * 0.35, s * RN(0.9, 1.5), GAS[0], GAS[1], GAS[2], 0.2, 0, 2.2); } };
  const jetAt = (e, i) => { const S = e.model.suit, j = S.jets[i]; S.spine.localToWorld(_w.set(j[0], j[1], j[2])); S.spine.localToWorld(_d.set(j[0] * 2.2, j[1], j[2])); _d.sub(_w).normalize(); return _w; };
  const drip = (e, n, v) => { const c = e.model.J.disc; for (let i = 0; i < n; i++) { c.localToWorld(_w.set(RN(-0.25, 0.25), 0, RN(-0.25, 0.25))); FX().drops.spawn(_w.x, _w.y, _w.z, RN(-v, v), RN(-0.2, v), RN(-v, v), 0.7, RN(0.01, 0.022), 0.4, 0.3, 0.07, 9.8, 0.3, 0.03); } };
  const AMB = {
    suit(e, dt, near) {
      const b = e.model.stn; if (!near) return; b.jT = (b.jT || RN(0.5, 2)) - dt; const turn = Math.abs(b.sd - (b.sd0 || 0)) + Math.abs(b.fw - (b.fw0 || 0));
      if (b.jT <= 0 || turn > 2.4 && b.jT < 1.2) { b.jT = RN(1.4, 3); b.sd0 = b.sd; b.fw0 = b.fw; for (const i of b.sd > 0.3 ? [0, 2] : b.sd < -0.3 ? [1, 3] : [(Math.random() * 4) | 0]) { jetAt(e, i); puff(_w, _d, 2.4, 3, 0.16, 0.5); } if (camD(e.pos) < 18) SND.leak(e.centerPos(), 0.8); }
      if (b.hurt > 0.35 && Math.random() < dt * 9 * b.hurt) { e.model.suit.spine.localToWorld(_w.set(0.09, 0.22, 0.15)); e.model.suit.spine.localToWorld(_d.set(0.2, 0.3, 0.6)); _d.sub(_w).normalize(); puff(_w, _d, 1.8, 1, 0.12, 0.45); }
    },
    para(e, dt, near) {
      const b = e.model.stn; b.far = !near; b.stp = (b.stp || 0) + b.v * dt; if (b.stp > 0.42) { b.stp = 0; if (camD(e.pos) < 16) SND.crawl(e.pos, 0.8 + 0.2 * Math.random()); }
      // (come down off a wall or the ceiling by no leap of its own, it lands on its back: seen alike on every screen)
      if (b.face !== 'floor') { b.hi = Math.max(b.hi || 0, b.gap || 0); if (b.mvOn) b.hi = 0; } else { if (b.hi > 1.1 && b.fast > 0) { b.flop = CL.lie; SND.plop(e.pos.clone(), 1); drip(e, 9, 1.6); } b.hi = 0; }
      b.fast = b.face !== 'floor' && b.vy < -2.1 && !b.mvOn ? 0.2 : Math.max(0, (b.fast || 0) - dt); if (b.flop > 0) b.flop -= dt;
      if (near && b.face !== 'floor' && Math.random() < dt * 3) drip(e, 1, 0.1);
    },
  };
  const DFX = {
    suit(e, T0, T) { if (camD(e.pos) > 40) return; const S = e.model.suit; if (T < 0.75) { S.spine.localToWorld(_w.set(0.09, 0.22, 0.13)); S.spine.localToWorld(_d.set(0.25, 0.3, 0.7)); _d.sub(_w).normalize(); puff(_w, _d, 5 * (1 - T), 2, 0.26, 0.6); jetAt(e, T < 0.4 ? 1 : 2); puff(_w, _d, 3, 1, 0.2, 0.5); } if (T0 < 0.66 && T >= 0.66) { SND.lies(e.pos.clone()); FX().dust(_w.copy(e.pos).setY(e.pos.y + 0.05), V(0, 0.2, 0), 0x9a9a98, 4); } },
    para(e, T0, T) { if (camD(e.pos) > 40) return; if (T0 <= 0) drip(e, 16, 2.4); if (T0 < 0.4 && T >= 0.4) { SND.plop(e.pos.clone(), 0.9); drip(e, 8, 1.4); FX().decal(_w.copy(e.pos).setY(e.pos.y + 0.01), UP, 'blood', 0.7, true); } },
  };
  const BORN = {
    suit(e, k0, k) { if (k0 <= 0.02 && k > 0.02) { SND.leak(e.centerPos(), 2.2); SND.radio(e.centerPos(), 0.7); } },
    para(e, k0, k) { if (k0 <= 0.02 && k > 0.02) { SND.chirr(e.pos.clone(), 0.7); } },
  };
  const an0 = EP.animate, ud0 = EP.updateDeath;
  EP.animate = function (dt) {
    const m = this.model, b = m && m.stn, kd = this.def.stn;
    if (b) { const k0 = this.state === 'spawn' && !(b.rT > 0) ? 0 : b.rise; feed(this, b, dt); if (kd === 'para') surfaceOf(this, b, dt); if (this.state === 'spawn' && b.rise > k0 && camD(this.pos) < 40) BORN[kd](this, k0, b.rise); }
    const r = an0.call(this, dt);
    if (b && dt > 0 && this.alive && !this.dying && this.state !== 'spawn') { const d = camD(this.pos); if (d < 45) AMB[kd](this, dt, d < 26); }
    return r;
  };
  EP.updateDeath = function (dt) { const T0 = this.deathT, r = ud0.call(this, dt), f = this.model && this.model.stn && DFX[this.def.stn]; if (f && !this.removed) f(this, T0, this.deathT, dt); return r; };

  // ================================================================ their blows (foemoves.js)
  const H = MV.H, WARN = 0xff6040, strike = (id, o) => (e, J, q) => { const f = e.model.strike; if (f) f(id, Object.assign({ w: q.w, k: q.ph ? q.k : -1 }, o ? o(e, q) : null)); };
  const lvl = (toT, h) => Math.abs(toT.y) < h, dirTo = (toT) => H.flat(toT.x, toT.z);

  // ------------------------------------------------ the suit
  // what flies: the tool itself, turning end over end
  const KIND = ['sttool', 'sthammer', 'stdriver'];
  if (MV.shotShape) {
    KIND.forEach((n, i) => MV.shotShape(n, () => { const t = TOOLS()[i]; return [{ g: t.iron, m: 'edge' }, { g: t.grip, m: 'ceramic' }]; }));
    MV.shotShape('stspine', () => { const g = new THREE.ConeGeometry(0.017, 0.3, 6); g.rotateX(PI / 2); g.translate(0, 0, 0.05); const k = new THREE.ConeGeometry(0.026, 0.06, 6); k.rotateX(-PI / 2); k.translate(0, 0, -0.12); return [{ g: cmerge([g, k]), m: 'bone' }]; });
  }
  const C0 = G.combat, cu0 = C0.update;
  C0.update = function (dt) { const r = cu0.apply(this, arguments); for (const p of C0.projectiles) if (KIND.includes(p.look || p.kind) && p.mesh && !p.stuck) { const a = p.t * 15; for (const c of p.mesh.children) c.rotation.x = a; } return r; };
  // tool: the arm goes back over its shoulder and the spanner comes, in the low arc all things thrown have here. (Aimed at where you stood
  // as the arm came over: one who keeps moving across it is missed)
  const TG = 5, TV = 17;
  const lob = (from, to, v) => { const d = to.clone().sub(from), T = Math.max(0.12, d.length() / v); return V(d.x / T, d.y / T + 0.5 * TG * T, d.z / T); };
  MV.S.suitWind = (pos) => mk(pos, 0.7, 0.6, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 620, 1.4, 1500, 0.5]], g: 0.6, a: 0.36, d: 0.2 }); radio(k, k.t + 0.05, 0.26, 0.35); clink(k, k.t + 0.4, 1500, 0.4); });
  MV.S.suitThrow = (pos) => mk(pos, 0.5, 0.85, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 520, 1.1, 1900, 0.12]], g: 1, a: 0.03, d: 0.13 }); for (let i = 0; i < 4; i++) k.nz({ t: k.t + 0.08 + i * 0.075, buf: 'pink', f: [['bandpass', 1300, 2]], g: 0.4 - i * 0.08, a: 0.015, d: 0.03 }); });
  // (0.21: over 0.2 a shot asks whether a wall stands between it and you before it touches you: combat.js hitPlayer)
  const send = (e, kind, from, at, v, k) => { const vel = lob(from, at, v), sp = vel.length(); H.shoot(e, kind, from, vel.divideScalar(sp), sp, { grav: TG, dmg: e.dmg * k, radius: 0.21, life: 3 }); MV.sound('suitThrow', from); };
  const tool = {
    id: 'tool', k: 'n',
    can: (e, t, toT, d) => (d > 3 && d < 21 && H.sees(H.at(e.model.J.spine, 0, 0.42, 0.1), t.eye) ? 0.72 : null),
    begin(e, A, t) { A.aim = t.eye.clone(); MV.sound('suitWind', e.centerPos()); },
    update(e, A, dt, tgt) {
      if (!A.on) { if (A.t < A.wind - 0.12) { A.aim.copy(tgt.eye); A.aim.y -= 0.15; } else A.lockYaw = true; return MV.STAND; }
      if (!A.gone && A.s > 0.06) { A.gone = true; const f = H.ahead(e), z = e.model.scale || 1, from = V(e.pos.x + f.x * 0.45 - f.z * 0.12, e.pos.y + 1.55 * z, e.pos.z + f.z * 0.45 + f.x * 0.12); if (H.sees(e.centerPos(), from)) send(e, 'sttool', from, A.aim, TV, 1); }
      if (A.s > 0.75) MV.end(e); return MV.STAND;
    },
    pose: strike('tool'),
  };
  // ring: its belt empties itself; three tools hang about it, and go one after another
  const RG = { at: [0.05, 0.4, 0.75], wind: 1.1 }, orbit = (e, i, t) => { const a = t * 2.1 + i * TAU / 3, z = e.model.scale || 1; return V(e.pos.x + sin(a) * 0.85 * z, e.pos.y + (1.72 + 0.1 * sin(t * 3 + i * 2)) * z, e.pos.z + cos(a) * 0.85 * z); };
  MV.S.suitRing = (pos) => mk(pos, 1.2, 0.7, (k) => { for (let i = 0; i < 3; i++) { clink(k, k.t + 0.06 + i * 0.16, 1250 + 260 * i, 0.7); k.nz({ t: k.t + i * 0.16, buf: 'pink', f: [['bandpass', 1500, 1]], g: 0.3, a: 0.02, d: 0.06 }); } hiss(k, k.t + 0.5, 0.5, 0.4, 3000, 4800); });
  const ring = {
    id: 'ring', k: 'b',
    can: (e, t, toT, d) => (d > 5 && d < 20 && H.sees(e.centerPos(), t.eye) ? RG.wind : null),
    begin(e, A) { A.i = 0; MV.sound('suitRing', e.centerPos()); },
    update(e, A, dt, tgt) {
      if (A.on && A.i < 3 && A.s >= RG.at[A.i]) { const from = orbit(e, A.i, G.game.time), L = tgt.vel || { x: 0, z: 0 }, d = from.distanceTo(tgt.eye), T = d / TV * (A.i === 1 ? 0.75 : 0); if (H.sees(e.centerPos(), from)) send(e, KIND[A.i], from, V(tgt.eye.x + L.x * T, tgt.eye.y - 0.15, tgt.eye.z + L.z * T), TV, 0.6); A.i++; }
      if (A.s > 1.35) MV.end(e); return MV.STAND;
    },
    pose: strike('ring'),
    // (the three as they hang there: each till it goes)
    fx(e, q) {
      const g = MV.on(e, 'ring', e.model.group, (g0) => { TOOLS().forEach((t) => { const m = new THREE.Mesh(t.all, e.model.mats2 ? e.model.mats2 : e.model.suit.held.children[0].material); m.castShadow = true; g0.add(m); }); }); const z = e.model.scale || 1;
      g.children.forEach((m, i) => { const s = q.ph ? q.k : -1, k = seg(q.w, 0.08 * i, 0.3 + 0.14 * i), p = orbit(e, i, G.game.time); m.visible = s < RG.at[i] && (q.ph || k > 0.02); g.worldToLocal(p); m.position.set(lerp(0.2 * (i - 1), p.x, k), lerp(0.95 * z, p.y, k), lerp(0, p.z, k)); m.rotation.set(G.game.time * (2 + i), G.game.time * 1.3 + i, 0); m.scale.setScalar(z); });
    },
  };
  // gas: both hands to its breast, the jets turned forward: a white blast that puts you off it, and itself back
  const GS = { r: 3.5, half: 0.6, wind: 0.62, back: 1.9 };
  MV.S.suitGasUp = (pos) => mk(pos, 0.8, 0.6, (k) => { hiss(k, k.t, 0.6, 0.45, 2400, 6200); clink(k, k.t + 0.05, 900, 0.5); clink(k, k.t + 0.2, 1100, 0.4); });
  MV.S.suitGas = (pos) => mk(pos, 0.9, 1, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 600]], g: 1, a: 0.002, d: 0.12 }); hiss(k, k.t, 0.65, 1.1, 5600, 1500); });
  MV.V.suitGas = (p, yaw) => { for (let i = 0; i < 64; i++) { const a = yaw + RN(-1, 1) * GS.half * 0.9, v = RN(4, 10); FX().norm.spawn(p.x, p.y + RN(-0.25, 0.25), p.z, sin(a) * v, RN(-0.8, 0.9), cos(a) * v, RN(0.4, 0.8), 0.24, RN(0.8, 1.4), 0.93, 0.95, 0.97, 0.66, 0, 3.1); } };
  const gas = {
    id: 'gas', k: 'n', melee: true, lockYaw: true, w: 2,
    can: (e, t, toT, d) => (d < GS.r - 0.3 && lvl(toT, 1.8) ? GS.wind : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); H.fan(A, A.p, A.yaw, GS.r, GS.half, A.wind, WARN); A.back = H.run(A.p, A.f.clone().negate(), GS.back); MV.sound('suitGasUp', e.centerPos()); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; const p = V(A.p.x + A.f.x * 0.45, A.p.y + 1.25 * (e.model.scale || 1), A.p.z + A.f.z * 0.45); MV.show('suitGas', p, A.yaw); MV.sound('suitGas', p); }
      if (A.s < 0.2) MV.each(tgt, (t) => { if (H.inFan(t, A.p, A.yaw, GS.r, GS.half, 2.2) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 0.7, { src: 'aoe', dir: A.f, knock: 9, up: 2, shake: 0.3 }); });
      if (A.s > 0.85) MV.end(e); if (A.s < 0.4 && A.back > 0.3) return { x: -A.f.x, z: -A.f.z, speed: A.back / 0.4 }; return MV.STAND;
    },
    pose: strike('gas'),
    // (it goes on pouring out of its breast for as long as it catches you)
    fx(e, q) { if (!q.ph || q.k > 0.32) return; const p = H.at(e.model.J.spine, 0, 0.3, 0.24), n = Math.min(9, Math.ceil(q.dt * 260)); for (let i = 0; i < n; i++) { const a = e.yaw + RN(-1, 1) * GS.half * 0.9, v = RN(3.5, 10); FX().norm.spawn(p.x, p.y, p.z, sin(a) * v, RN(-1.1, 0.5), cos(a) * v, RN(0.35, 0.7), 0.26, RN(0.8, 1.35), 0.93, 0.95, 0.97, 0.72, 0, 3.1); } },
  };
  MV.set('ff_spacesuit', [tool, ring, gas]);

  // ------------------------------------------------ the parasite
  // leap: it draws in on itself, its blisters filling, and comes off whatever it is on with its mouth open. Where it comes down is marked;
  // it lies there spread for a moment after
  const LP = { r: 1.05, wind: 0.65, rest: 0.75, max: 9 }, flight = (d, dy) => cl(0.36 + d / 15 + Math.max(0, dy) * 0.05, 0.42, 1);
  MV.S.paraWind = (pos) => mk(pos, 0.8, 0.8, (k) => { ticks(k, k.t, 0.6, 26, 0.7); squish(k, k.t, 0.6, 0.7, 380); k.tn({ t: k.t, type: 'sawtooth', lp: 1100, f0: 70, f1: 190, fd: 0.6, g: 0.2, a: 0.5, d: 0.1 }); });
  MV.S.paraLeap = (pos) => mk(pos, 0.5, 0.9, (k) => { squish(k, k.t, 0.16, 1, 900); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 600, 1.2, 1700, 0.2]], g: 0.7, a: 0.05, d: 0.2 }); });
  MV.S.paraLand = (pos) => SND.plop(pos, 1.5);
  MV.V.paraLand = (p) => { FX().dust(V(p.x, p.y + 0.05, p.z), V(0, 0.3, 0), 0x8a8a86, 5); for (let i = 0; i < 12; i++) { const a = RN(0, TAU), v = RN(1, 3); FX().drops.spawn(p.x, p.y + 0.12, p.z, sin(a) * v, RN(0.8, 2.4), cos(a) * v, 0.7, RN(0.012, 0.026), 0.4, 0.3, 0.07, 9.8, 0.3, 0.03); } };
  const leap = {
    id: 'leap', k: 'n',
    can(e, t, toT, d) {
      const c = e._crawl, up = c && (c.s === 'wall' || c.s === 'ceil'); if (c && (c.lie > 0 || c.s === 'drop')) return null; if (d < (up ? 1.2 : 2.8) || d > LP.max || toT.y > 1.2 || toT.y < -7) return null; if (!up && !e.grounded) return null; if (up && (c.t < 0.7 || c.hop)) return null;
      const f = H.floor(t.pos.x, t.pos.y, t.pos.z); if (f == null || t.pos.y - f > 2.5 || !H.walk(t.pos.x, t.pos.z, f)) return null; const c0 = e.centerPos(); if (!H.sees(c0, V(t.pos.x, f + 0.5, t.pos.z))) return null; if (!up && H.run(H.onFloor(e.pos), dirTo(toT), d) < d - 0.7) return null; return LP.wind;
    },
    begin(e, A, t, toT, d) { const f = dirTo(toT), y = H.floor(t.pos.x, t.pos.y, t.pos.z); A.c = V(t.pos.x - f.x * 0.25, y == null ? t.pos.y : y, t.pos.z - f.z * 0.25); A.T = flight(d, toT.y); A.yaw = Math.atan2(f.x, f.z); H.ring(A, A.c, LP.r, A.wind + A.T, WARN); MV.sound('paraWind', e.centerPos()); },
    update(e, A, dt, tgt) {
      A.lockYaw = true; e.yaw += U.wrapAngle(A.yaw - e.yaw) * Math.min(1, dt * 12); if (!A.on) return MV.STAND; const c = e._crawl;
      if (!A.off) { A.off = true; if (c && c.s !== 'floor') { c.hop = null; c.s = 'drop'; c.off = true; c.t = 0; c.hard = false; c.cd = RN(1.5, 3.5); } const dx = A.c.x - e.pos.x, dz = A.c.z - e.pos.z, l = Math.hypot(dx, dz) || 1e-3; A.f = V(dx / l, 0, dz / l); A.v = l / A.T; e.vel.set(0, 0, 0); e.leapUp((A.c.y - e.pos.y + 11 * A.T * A.T) / A.T, A.c, A.T); MV.sound('paraLeap', e.centerPos()); }
      // (on you as it comes, if you have not left the ring; all round it as it lands)
      const land = A.s >= A.T || A.s > 0.12 && e.grounded; if (!A.land && land) { A.land = A.s; const p = H.onFloor(e.pos); MV.show('paraLand', p); MV.sound('paraLand', p); }
      if (!A.land && A.s > A.T * 0.6 || A.land && A.s - A.land < 0.1) MV.each(tgt, (t) => { const near = A.land !== undefined ? H.inRing(t, e.pos, LP.r, 1.3) : Math.hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z) < 0.75 && e.pos.y - t.pos.y < 1.6 && e.pos.y - t.pos.y > -0.6; if (near && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1, { src: 'melee', dir: A.f, knock: 3, slow: 1.2, shake: 0.4 }); });
      if (A.land !== undefined && A.s > A.land + LP.rest) MV.end(e); if (A.s > 3) MV.end(e);
      return A.land === undefined && A.s < A.T ? { x: A.f.x, z: A.f.z, speed: A.v } : MV.STAND;
    },
    pose: strike('leap', (e, q) => { const b = e.model.stn; if (!q.ph) { b.fT = 0; return { T: 0.6 }; } if (!(b.fT > 0) && q.k > 0.14 && b.face === 'floor') b.fT = q.k; return { T: b.fT > 0 ? b.fT : Math.max(0.42, q.k + 0.25) }; }),
  };
  // slam: the two arms in front go up over it, and down
  const SL = { r: 1.7, half: 0.55, wind: 0.6 };
  MV.S.paraSlam = (pos) => mk(pos, 0.5, 0.9, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 700, 1.2, 1800, 0.08]], g: 0.7, a: 0.02, d: 0.08 }); k.nz({ t: k.t + 0.06, buf: 'brown', f: [['lowpass', 560]], g: 1, a: 0.002, d: 0.12 }); squish(k, k.t + 0.07, 0.14, 0.9, 620); ticks(k, k.t + 0.06, 0.1, 5, 0.7); });
  const slam = {
    id: 'slam', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < SL.r - 0.1 && lvl(toT, 1.1) && e.grounded && !(e._crawl && (e._crawl.lie > 0 || e._crawl.s !== 'floor')) ? SL.wind : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); H.fan(A, A.p, A.yaw, SL.r, SL.half, A.wind, WARN); MV.sound('paraWind', e.centerPos()); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.sound('paraSlam', e.pos.clone()); }
      if (A.s > 0.04 && A.s < 0.18) MV.each(tgt, (t) => { if (H.inFan(t, A.p, A.yaw, SL.r, SL.half, 1.2) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 0.85, { src: 'melee', dir: A.f, knock: 3, shake: 0.3 }); });
      if (A.s > 0.75) MV.end(e); return MV.STAND;
    },
    pose: strike('slam'),
  };
  // spines: all its spines stand up, and three rows of them fly, each down the line it was shown to
  const SP = { a: [-0.21, 0, 0.21], v: 22, L: 13, wind: 0.85 };
  MV.S.paraSpines = (pos) => mk(pos, 0.5, 0.9, (k) => { for (let i = 0; i < 6; i++) k.nz({ t: k.t + i * 0.012, f: [['bandpass', k.vr(3000, 0.3), 2]], g: 0.7, a: 0.0006, d: 0.03 }); squish(k, k.t, 0.12, 0.7, 1100); });
  const spines = {
    id: 'spines', k: 'b',
    can: (e, t, toT, d) => (d > 3.5 && d < 11.5 && Math.abs(toT.y) < 6.5 && !(e._crawl && (e._crawl.lie > 0 || e._crawl.s === 'drop' || e._crawl.hop || e._crawl.s === 'wall' && e._crawl.t < 0.8)) && H.sees(e.centerPos(), t.eye) ? SP.wind : null),
    begin(e, A, t, toT, d) {
      A.p = e.centerPos().clone(); const f = dirTo(toT), y = H.floor(t.pos.x, t.pos.y, t.pos.z), fy = y == null ? t.pos.y : y; A.yaw = Math.atan2(f.x, f.z); A.d = SP.a.map((a) => { const x = sin(A.yaw + a), z = cos(A.yaw + a), at = V(A.p.x + x * d, fy + 0.95, A.p.z + z * d); return at.sub(A.p).normalize(); });
      const g = V(e.pos.x, fy, e.pos.z); SP.a.forEach((a) => { const n = H.flat(sin(A.yaw + a), cos(A.yaw + a)), L = Math.max(1, Math.min(SP.L, H.run(g, n, SP.L))); H.lane(A, g, g.clone().addScaledVector(n, L), 0.5, A.wind, WARN); }); MV.sound('paraWind', e.centerPos());
    },
    update(e, A) { A.lockYaw = true; e.yaw += (A.yaw - e.yaw) * 0; if (A.on && !A.gone) { A.gone = true; MV.sound('paraSpines', A.p); const p = e.centerPos().clone(); for (const d of A.d) H.shoot(e, 'stspine', p.clone().addScaledVector(d, 0.3), d, SP.v, { dmg: e.dmg * 0.6, radius: 0.21, life: 1.2 }); } if (A.s > 0.6) MV.end(e); return MV.STAND; },
    pose: strike('spines'),
  };
  MV.set('ff_parasite', [leap, slam, spines]);
  MV.CLOSE.ff_parasite = [(e) => e.radius + 0.75, 99];
  MV.WARM.push(() => { const g = new THREE.Group(); for (const n of KIND.concat('stspine')) { const m = C0.shotModel && C0.shotModel(n); if (m) g.add(m); } return g; });

  // ---------------------------------------------------------------- the variants (as fieldvars.js makes them, for the two that come after it)
  const FV = G.FOE_VARY, VR = G.FieldVars;
  if (FV && VR) {
    Object.assign(VR.BODY, { ff_spacesuit: ['bone'], ff_parasite: ['shell'] });
    const tier = (r) => (G.RARITY && G.RARITY[r] ? G.RARITY[r].tier : 0);
    for (const d of PLAIN) {
      const at = G.ENEMIES.indexOf(d) + 1, L = [];
      for (const v of G.ENEMY_VARIANTS) {
        if (v.key === 'normal') continue; if (!VR.fits(d, v.key)) { VR.left.push([d.id, v.key]); continue; }
        const s = FV.vary(d, v), unlockK = FV.unlockK[v.key], [text, home] = d.desc.split('\n');
        L.push(Object.assign({}, d, s, { id: d.id + '_' + v.key, base: d.id, variant: v.key, unlockK, minArea: unlockK * 5 + 1, rarity: tier(d.rarity) > tier(s.rarity) ? d.rarity : s.rarity, desc: text + FV.varyDesc(v) + FV.elDesc(v.el) + (home ? '\n' + home : '') }));
      }
      G.ENEMIES.splice(at, 0, ...L);
    }
  }
  G.ENEMY_BY_ID = Object.fromEntries(G.ENEMIES.map((e) => [e.id, e]));
})();
