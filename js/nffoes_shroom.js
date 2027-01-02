'use strict';
// The two foes of 光るキノコの森, all of them: what they are (G.ENEMIES), their bodies, how they get about, their blows, what comes off them,
// how they sound, and their variants.
//   胞子に呑まれた者     what the threads under the wood have made in the shape of a man: dark, long in the arm, no face, a bell of a cap hung low
//               over where one would be with a net let down from it about the shoulders. What lights it is in its breast, seen through the
//               slits of it, and under the cap. It rakes, throws a puffball off its own back, and lets its threads run along the ground.
//               Felled, it goes out, and what was in it hangs there as a cloud
//   灯り喉の大ガエル     a toad as long as a man, black and wet, with lights down its back. It goes by leaps, up on to whatever stands over the
//               ground and on to the next; its throat fills and glows, and then the tongue is there, and you are where it is
// Dark bodies and what shines on them: the shining parts are one stuff (glow below), its strength painted at the corners, its whole
// lifted and let down by the pose - so a blow is told by the light as it gathers.
// How it hops, whether it is up on something and where the tongue has got to is worked out by each screen from what it sees.
// (Read after fieldvars.js: the variants are made here, by the same sum.)
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, HB = X.HB, FF = G.FieldFoes, MV = G.FoeMoves;
  if (!HB || !FF || !MV) return;
  const { gk, sculpt, paint, xf, cmerge, flipX, put, joint, coat, mkMat, clock, fbm, vn, skeleton, pelvisFn, thighFn, shinFn, footFn, upperArmFn, forearmFn, handFn, HAND, reach, step, gait, toSpine } = HB;
  const SS = () => G.GFX.S, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, ab = Math.abs, FX = () => G.fx, RN = U.rand, EP = E.Enemy.prototype, UP = V(0, 1, 0);
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1), sm = (k) => k * k * (3 - 2 * k), lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const hsh = (i) => { const v = sin(i * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };

  // ---------------------------------------------------------------- what they are
  const base = { variant: 'field', vicon: '', flyer: false, hover: false, big: false, elem: null, el: null, elRes: null, shield: 0, revive: false, dodge: false, aura: false, undead: false, frontArmor: 0, split: false, web: false, cloak: false, blink: false, color: null, eye: null, orn: null, special: false, fieldFoe: true, fields: ['shroom'] };
  const PLAIN = [];
  const add = (o) => { const d = Object.assign({}, base, o); d.minArea = d.unlockK * 5 + 1; d.desc += '\n【光るキノコの森限定】'; G.ENEMIES.push(d); PLAIN.push(d); return d; };
  add({ id: 'ff_sporeman', plan: 'villager', look: 'shman', shr: 'man', name: '胞子に呑まれた者', icon: '🧫', hp: 145, dmg: 17, speed: 4.0, size: 1, attack: 'puff', range: 15, cd: 2.8, ai: 'melee', h: 2.05, sound: 'shman', pitch: 1, unlockK: 0, rarity: 'common', elem: 'poison', eye: '#a8e848',
    desc: '菌糸が人の形に育ったもの。顔はなく、垂れた傘の下と胸の奥が光る。倒れると体に溜めた毒の胞子を放つ。' });
  add({ id: 'ff_toad', plan: 'leech', look: 'shtoad', shr: 'toad', name: '灯り喉の大ガエル', icon: '🐸', hp: 165, dmg: 19, speed: 5.0, size: 1, attack: 'tongue', range: 12, cd: 2.8, ai: 'melee', h: 1.15, sound: 'shtoad', pitch: 1, unlockK: 0, rarity: 'uncommon', eye: '#ffa028',
    desc: '背に光る斑が並ぶ黒いカエル。キノコの傘から傘へ跳び移り、喉を光らせてから長い舌で獲物を引き寄せる。' });

  // ---------------------------------------------------------------- shapes shared
  const flatC = (c, j) => (x, y, z, nx, ny, nz, o) => { const k = 1 + (j || 0) * (fbm(x * 40, y * 40, z * 40) - 0.5) * 2; o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; };
  const grey = (k, o) => { o[0] = o[1] = o[2] = Math.pow(c01(k), 1 / 2.2); };   // (how strongly it shines there: paint() takes it down again as it does a colour)
  const named = (Gm) => { for (const k in Gm) if (Gm[k] && Gm[k].isBufferGeometry) Gm[k].name = k; return Gm; };
  // what shines: its light times what is painted at the corner
  const litFrag = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor;'); };
  const shining = (m, hex, k) => { m.emissive.setHex(hex); m.emissiveIntensity = k; m.name = 'glow'; m.onBeforeCompile = litFrag; m.customProgramCacheKey = () => 'shglow'; return m; };
  const glow = (M, hex, k, o) => { const m = mkMat(M, Object.assign({ roughness: 0.6, side: THREE.DoubleSide }, o), null); m.color.setScalar(0.22); return shining(m, hex, k); };
  // the air about a light: a soft ball of it, thin
  const halo = (M, parent, hex, s, x, y, z) => { const m = new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: hex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.2 }); M.all.push(m); const q = new THREE.Sprite(m); q.scale.setScalar(s); q.position.set(x, y, z); parent.add(q); q.raycast = () => {}; return q; };
  // a sheet: at(u, v, out) its point
  function surf(at, nu, nv, col, turn, wrap) {
    const P = [], I = [], o = [0, 0, 0], W = nu + 1; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { at(wrap && i === nu ? 0 : i / nu, j / nv, o); P.push(o[0], o[1], o[2]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if (turn) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    if (wrap) { const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * W, b = a + nu, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); } }
    return paint(g, col, 3);
  }
  // a limb drawn out along a bent line, its thickness by rad(t)
  function limb(pts, rad, n, m) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2]))), g = new THREE.TubeGeometry(c, n, 1, m, false), ps = g.attributes.position, nr = g.attributes.normal; let o = 0;
    for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), r = rad(i / n); for (let j = 0; j <= m; j++, o++) ps.setXYZ(o, p.x + nr.getX(o) * r, p.y + nr.getY(o) * r, p.z + nr.getZ(o) * r); }
    return g;
  }
  // one small mushroom, all of it shining: faint at the foot, strong under the cap, the cap's own skin between. s: its height
  const QY = new THREE.Quaternion();
  function mini(p, d, s, sd, k) {
    const bend = (hsh(sd) - 0.5) * 0.5, n = 7, K = k || 1, L = [limb([[0, -0.1, 0], [bend * 0.3, 0.45, 0], [bend * 0.5, 0.9, 0]], (t) => 0.085 - 0.035 * t, 3, 5)], R = 0.34 + 0.16 * hsh(sd + 3), H = 0.3 + 0.16 * hsh(sd + 5), x0 = bend * 0.5;
    const g0 = paint(L[0], (x, y, z, nx, ny, nz, o) => grey((0.06 + 0.3 * y * y) * K, o));
    const top = surf((u, v, o) => { const a = u * TAU, r = R * Math.pow(v, 0.8); o[0] = x0 + sin(a) * r; o[1] = 0.9 + H * (1 - Math.pow(v, 2.1)) - 0.05; o[2] = cos(a) * r; }, n, 3, (x, y, z, nx, ny, nz, o) => grey((0.17 + 0.3 * c01(1 - (y - 0.85) / H) * (0.6 + 0.8 * hsh(Math.round(x * 90 + z * 70)))) * K, o), false, true);
    const low = surf((u, v, o) => { const a = u * TAU, r = R * (1 - 0.8 * v); o[0] = x0 + sin(a) * r; o[1] = 0.85 + 0.1 * v; o[2] = cos(a) * r; }, n, 1, (x, y, z, nx, ny, nz, o) => grey(lerp(0.55, 1, (y - 0.85) / 0.1) * K, o), false, true);
    const g = cmerge([g0, top, low]); g.scale(s, s, s); g.applyQuaternion(QY.setFromUnitVectors(UP, V(d[0], d[1], d[2]).normalize())); g.translate(p[0], p[1], p[2]); return g;
  }
  // where a line from o out along d leaves the shape fn, and which way its skin looks there
  function onSkin(fn, o, d) {
    const l = Math.hypot(...d), q = d.map((v) => v / l); let a = 0, b = 1.2; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (fn(o[0] + q[0] * m, o[1] + q[1] * m, o[2] + q[2] * m) < 0) a = m; else b = m; }
    const p = [o[0] + q[0] * a, o[1] + q[1] * a, o[2] + q[2] * a], h = 0.012, n = [0, 1, 2].map((k) => { const s = p.slice(), t = p.slice(); s[k] += h; t[k] -= h; return fn(...s) - fn(...t); }), m = Math.hypot(...n) || 1; return [p, n.map((v) => v / m)];
  }
  // a spot of light in the skin: a low dome, bright in the middle
  const spot = (p, n, r, k) => { const g = surf((u, v, o) => { const a = u * TAU; o[0] = sin(a) * r * v; o[1] = r * 0.3 * (1 - v * v) - 0.004; o[2] = cos(a) * r * v; }, 9, 2, (x, y, z, nx, ny, nz, o) => grey(k * lerp(1, 0.1, Math.hypot(x, z) / r), o), false, true); g.applyQuaternion(QY.setFromUnitVectors(UP, V(...n))); g.translate(...p); return g; };

  // what each screen works out of a foe of these from where it is: how fast it goes and which way (in its own frame)
  const feed = (e, b, dt) => {
    const p = e.pos, s = e._mv;
    if (b.on && dt > 1e-5) {
      let vx = (p.x - b.px) / dt, vy = (p.y - b.py) / dt, vz = (p.z - b.pz) / dt; const l = Math.hypot(vx, vy, vz); if (l > 18) { const k = 18 / l; vx *= k; vy *= k; vz *= k; }
      b.rv = Math.hypot(vx, vz); b.vx = U.damp(b.vx, vx, 8, dt); b.vy = U.damp(b.vy, vy, 9, dt); b.vz = U.damp(b.vz, vz, 8, dt);
    }
    b.fw = b.vx * sin(e.yaw) + b.vz * cos(e.yaw); b.sd = b.vx * cos(e.yaw) - b.vz * sin(e.yaw); b.v = Math.hypot(b.vx, b.vz);
    b.dy = b.on && dt > 1e-5 ? cl(U.wrapAngle(e.yaw - b.yaw) / dt, -6, 6) : 0; b.px = p.x; b.py = p.y; b.pz = p.z; b.yaw = e.yaw; b.s = e.model.scale || 1; b.on = true;
    b.mv = s && s.i && s.ph < 2 ? (MV.of(e)[s.i - 1] || {}).id || '' : ''; b.mvOn = !!b.mv; b.hurt = e.maxHp > 0 ? c01(1 - e.hp / e.maxHp) : 0; if (b.tipT > 0) b.tipT -= dt;
    const S = e.st, ice = S && S.frozen > 0; b.sk = U.damp(b.sk, S && S.stun > 0 && !ice ? 1 : 0, 5, dt); b.fk = U.damp(b.fk, S && S.fear > 0 && !ice ? 1 : 0, 6, dt);
  };
  const feeder = () => ({ on: false, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, rv: 0, fw: 0, sd: 0, v: 0, dy: 0, yaw: 0, s: 1, sk: 0, fk: 0, hurt: 0, seed: Math.random() * 97, mv: '', tip: V(), tipT: 0 });

  // ================================================================ 胞子に呑まれた者
  const LIME = 0xa6f04a, TEAL = 0x3fe0d0, AMBER = 0xff8a24;
  X.PLANCOL.shman = { skin: '#3a3444', sec: '#4a1c30', rough: 0.8, blood: 0x7a9a30, tex: 'skin' };
  const PS = { hipY: 0.99, hipX: 0.092, L1: 0.48, L2: 0.44, ank: 0.07, spY: 0.09, T: 0.56, shX: 0.185, A1: 0.38, A2: 0.41, g: 0.84, gn: 0.8, hs: 1.3, fing: 1.65, gripY: 0.13, hd: 1, nz: 0.035, foot: 1.1 };
  const FLESH = [0.29, 0.26, 0.36], PALE = [0.5, 0.46, 0.57], DEEP = [0.11, 0.095, 0.15];
  // its flesh: threads laid side by side, pale on their backs, dark between
  const flesh = (sd, lift) => (x, y, z, nx, ny, nz, o) => { const f = vn(x * 62 + sd, y * 6, z * 62), n = fbm(x * 9 + sd, y * 7, z * 9), q = c01((f - 0.45) * 2.6) * (0.35 + 0.8 * n), d = c01((0.42 - f) * 3), k = 0.8 + 0.4 * n; for (let i = 0; i < 3; i++) o[i] = lerp(lerp(FLESH[i], PALE[i], c01(q + (lift || 0))), DEEP[i], d * 0.7) * k; };
  // the cap: a bell let down all round, lower before and uneven at the rim
  const CR = 0.315, CH = 0.37, rimR = (a) => CR * (1 + 0.05 * sin(a * 3 + 1) + 0.03 * sin(a * 7)), capY = (a, q) => CH * (1 - Math.pow(q, 2.3)) - (0.05 + 0.035 * cos(a) + 0.02 * sin(a * 5 + 2)) * Math.pow(q, 7) + 0.055 * Math.exp(-Math.pow(q * 5.5, 2));
  const manGeo = () => gk('sh_man', () => {
    const P = PS, T = P.T, S = SS(), Gm = {};
    // the trunk: a stalk that has taken the shape of a chest, split down before; what is in it hollow
    const slit = (x, y, z) => { let d = 9; for (const [cx, w, y0, h] of [[0.0, 0.014, 0.64, 0.24], [0.05, 0.0135, 0.66, 0.2], [0.096, 0.012, 0.67, 0.13]]) { const sx = cx ? ab(x) : x; d = Math.min(d, S.box(sx + 0.012 * sin(y * 22 + cx * 60), y, z, cx, T * y0, 0.11, w * (0.6 + 0.4 * sin(c01((y / T - y0 + h) / (2 * h)) * PI)), T * h, 0.12, 0.006)); } return d; };
    const hollow = (x, y, z) => S.ell(x, y, z, 0, T * 0.65, 0.012, 0.112, T * 0.29, 0.068);
    const trunk = (x, y, z) => {
      const ax = ab(x), a = Math.atan2(x, z); let d = S.ell(x, y, z, 0, T * 0.66, 0, 0.158, T * 0.37, 0.1); d = S.smin(d, S.cone(x, y, z, 0, -0.06, 0, 0, T * 0.45, 0, 0.088, 0.095), 0.07); d = S.smin(d, S.ell(x, y, z, 0, 0.0, -0.005, 0.14, 0.13, 0.1), 0.06);
      d = S.smin(d, S.cone(ax, y, z, 0.05, T * 0.88, -0.01, P.shX, T - 0.05, -0.012, 0.055, 0.046), 0.05); d = S.smin(d, S.cone(x, y, z, 0, T * 0.85, 0, 0, T + 0.1, 0.035, 0.07, 0.046), 0.05);
      if (d > 0.07) return d; d -= 0.0055 * sin(a * 17 + 5 * vn(x * 6, y * 3, z * 6)) + 0.006 * (fbm(x * 20, y * 8, z * 20) - 0.5); d = S.smax(d, -hollow(x, y, z), 0.012); return S.smax(d, -slit(x, y, z), 0.01);
    };
    const fl = flesh(2); Gm.trunk = sculpt(trunk, [-0.26, -0.15, -0.16], [0.26, T + 0.14, 0.17], 0.011, (x, y, z, nx, ny, nz, o) => { fl(x, y, z, nx, ny, nz, o); if (hollow(x, y, z) < 0.006) for (let i = 0; i < 3; i++) o[i] = [0.3, 0.42, 0.14][i]; }, 2.4);
    // what burns in it: gills standing round a core
    Gm.heart = cmerge([surf((u, v, o) => { const a = u * TAU, t = v * PI, r = sin(t) * (0.85 + 0.15 * cos(a * 11)); o[0] = sin(a) * r * 0.1; o[1] = T * 0.65 + cos(t) * T * 0.27; o[2] = 0.006 + cos(a) * r * 0.06; }, 44, 9, (x, y, z, nx, ny, nz, o) => grey(0.3 + 0.7 * Math.pow(c01(1 - ab(y / T - 0.66) * 3), 1.2) * (0.55 + 0.6 * vn(x * 60, y * 9, 3)), o), false, true)]);
    // lines of it under the skin: up the back of it and about the neck, down each limb
    const vein = (L, n, k0, k1) => cmerge(L.map((q) => paint(limb(q.p, (t) => q.r * (1 - 0.55 * t), n || 12, 4), (x, y, z, nx, ny, nz, o) => { const t = c01((y - q.y0) / (q.y1 - q.y0 || 1)); grey(lerp(k0, k1, t) * (0.5 + 0.7 * vn(x * 30, y * 24, z * 30)), o); })));
    const V1 = (p, r) => ({ p, r, y0: p[0][1], y1: p[p.length - 1][1] });
    Gm.veins = vein([V1([[0.03, 0.02, -0.088], [0.045, T * 0.3, -0.093], [0.02, T * 0.6, -0.1], [0.04, T * 0.85, -0.085]], 0.0055), V1([[-0.04, 0.0, -0.085], [-0.03, T * 0.35, -0.092], [-0.06, T * 0.62, -0.092], [-0.05, T * 0.88, -0.075]], 0.0055), V1([[0.0, -0.02, -0.088], [0.004, T * 0.45, -0.094], [-0.01, T * 0.95, -0.065]], 0.0045)], 16, 0.12, 0.6);
    // the cap and its light
    const top = (x, y, z, nx, ny, nz, o) => { const q = Math.hypot(x, z) / CR, n = fbm(x * 9 + 4, y * 9, z * 9), st = vn(Math.atan2(x, z) * 16, q * 2, 2), k = (0.62 + 0.75 * n) * (1 - 0.28 * st * q), e = seg(q, 0.72, 1.02), wt = c01((vn(x * 26, y * 26, z * 26 + 5) - 0.72) * 8) * (1 - e); o[0] = lerp(lerp(0.42, 0.21, q * 0.7), 0.11, e) * k + wt * 0.3; o[1] = lerp(lerp(0.13, 0.075, q), 0.065, e) * k + wt * 0.25; o[2] = lerp(lerp(0.26, 0.21, q), 0.13, e) * k + wt * 0.24; };
    Gm.cap = cmerge([surf((u, v, o) => { const a = u * TAU, q = Math.max(0.002, v), r = rimR(a) * Math.pow(q, 0.9); o[0] = sin(a) * r; o[1] = capY(a, q); o[2] = cos(a) * r; }, 46, 13, top, false, true), surf((u, v, o) => { const a = u * TAU, r = rimR(a) * lerp(1, 0.955, v); o[0] = sin(a) * r; o[1] = capY(a, 1) - 0.012 * sin(v * PI) + 0.004 * v; o[2] = cos(a) * r; }, 46, 2, top, false, true)]);
    const lowY = (a, q) => capY(a, q) - lerp(0.05, 0.004, q), gl = (q) => 0.2 + 0.8 * Math.pow(c01(1 - q), 0.8), gill = [surf((u, v, o) => { const a = u * TAU, q = lerp(0.96, 0.14, v), r = rimR(a) * Math.pow(q, 0.9); o[0] = sin(a) * r; o[1] = lowY(a, q); o[2] = cos(a) * r; }, 46, 5, (x, y, z, nx, ny, nz, o) => grey(0.5 * gl(Math.hypot(x, z) / CR), o), false, true)];
    for (let i = 0; i < 46; i++) { const a = (i + 0.3 * hsh(i)) / 46 * TAU, q1 = i % 2 ? 0.2 : 0.5; gill.push(surf((u, v, o) => { const q = lerp(0.95, q1, u), r = rimR(a) * Math.pow(q, 0.9); o[0] = sin(a) * r; o[1] = lowY(a, q) + 0.004 - v * 0.045 * sin(PI * c01(u * 0.9 + 0.1)); o[2] = cos(a) * r; }, 4, 1, (x, y, z, nx, ny, nz, o) => { const q = Math.hypot(x, z) / CR; grey(gl(q) * (y < lowY(a, q) - 0.008 ? 1 : 0.35), o); })); }
    for (let i = 0; i < 17; i++) { const a = i * 2.4 + 0.4, q = 0.28 + 0.62 * hsh(i + 30), e = 0.01, at = (A, Q) => { const r = rimR(A) * Math.pow(Q, 0.9); return V(sin(A) * r, capY(A, Q), cos(A) * r); }, p = at(a, q), n = at(a + e, q).sub(p).cross(at(a, q + e).sub(p)).normalize(); if (n.y < 0) n.negate(); gill.push(spot([p.x, p.y, p.z], [n.x, n.y, n.z], 0.008 + 0.013 * hsh(i + 60), 0.55)); }
    Gm.gills = cmerge(gill);
    // the net: knots in rows let down from under the rim, torn at its foot
    { const n = 24, m = 9, P3 = [], C = [], N = [], at = (i, j) => { const a = (i + (j % 2) * 0.5) / n * TAU, v = j / m, r = lerp(0.19, 0.335, Math.pow(v, 0.75)) * (1 + 0.06 * sin(a * 4 + 1 + v * 2)); return [sin(a) * r, 0.02 - v * 0.52 - 0.03 * sin(a * 3) * v, cos(a) * r * 0.92]; };
      const rib = (a, b, k0, k1, w) => { const mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2, l = Math.hypot(mx, mz) || 1, nx = mx / l, nz = mz / l, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; let sx = dy * nz - dz * 0, sy = dz * nx - dx * nz, sz = -dy * nx; const q = w / (Math.hypot(sx, sy, sz) || 1); sx *= q; sy *= q; sz *= q; const A = [a[0] + sx, a[1] + sy, a[2] + sz], A2 = [a[0] - sx, a[1] - sy, a[2] - sz], D = [b[0] + sx, b[1] + sy, b[2] + sz], D2 = [b[0] - sx, b[1] - sy, b[2] - sz]; for (const [p, k] of [[A, k0], [A2, k0], [D, k1], [D, k1], [A2, k0], [D2, k1]]) { P3.push(...p); C.push(k, k, k); N.push(nx, 0, nz); } };
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const cut = m - 2.6 * hsh(Math.floor(i / 2) + 11); if (j >= cut) continue; const a = at(i, j), k = (q) => lerp(0.75, 0.16, q / m), w = lerp(0.0045, 0.0028, j / m); rib(a, at(i, j + 1), k(j), k(j + 1), w); rib(a, at(j % 2 ? i + 1 : i - 1, j + 1), k(j), k(j + 1), w); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P3.length / 3 * 2), 2)); Gm.net = g; }
    // where the stalk runs up into the cap
    Gm.neck = paint(limb([[0, -0.03, -0.01], [0, 0.1, 0], [0, 0.36, 0.0]], (t) => 0.045 - 0.012 * t, 6, 9), (x, y, z, nx, ny, nz, o) => { flesh(4, 0.2)(x, y, z, nx, ny, nz, o); });
    // what grows on it: about the left shoulder and down its back, on the arms, at the hip
    const mn = (L, sd) => cmerge(L.map(([p, d, s], i) => mini(p, d, s, sd + i * 7, 0.9)));
    Gm.grow = mn([[[-0.12, T * 0.93, -0.075], [-0.5, 0.9, -0.5], 0.13], [[-0.165, T * 0.9, -0.05], [-0.9, 0.7, -0.2], 0.09], [[-0.08, T * 0.86, -0.095], [-0.2, 0.6, -1], 0.1], [[-0.13, T * 0.78, -0.09], [-0.6, 0.4, -1], 0.075], [[0.1, T * 0.66, -0.095], [0.5, 0.7, -1], 0.085], [[0.07, T * 0.6, -0.1], [0.1, 0.5, -1], 0.06], [[-0.02, T * 0.42, -0.092], [-0.2, 0.6, -1], 0.07], [[0.085, T * 0.25, -0.06], [0.9, 0.5, -0.8], 0.065]], 1);
    // (the puffball it bears at the nape, grown thick there: what it throws)
    Gm.puff = puffGeo();
    const tube = (fn, sd) => (x, y, z) => { const d = fn(x, y, z); return ab(d) > 0.05 ? d : d - 0.003 * sin(Math.atan2(x, z) * 9 + y * 14 + sd) - 0.005 * (fbm(x * 24 + sd, y * 9, z * 24) - 0.5); };
    Gm.up = sculpt(tube(upperArmFn(P), 1), [-0.075, -P.A1 - 0.06, -0.075], [0.075, 0.07, 0.075], 0.0105, flesh(7), 2.6);
    Gm.fore = sculpt(tube(forearmFn(P), 3), [-0.065, -P.A2 - 0.04, -0.065], [0.065, 0.055, 0.065], 0.0101, flesh(9), 2.6);
    Gm.hand = sculpt(handFn(P, HAND.claw, [0.5, 0.6]), [-0.08, -0.34, -0.1], [0.15, 0.04, 0.12], 0.008, (x, y, z, nx, ny, nz, o) => { flesh(12)(x, y, z, nx, ny, nz, o); const k = c01((-y - 0.12) * 7); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], DEEP[i], k * 0.7); }, 3);
    Gm.armV = vein([V1([[0.012, 0.0, 0.036], [0.02, -0.16, 0.034], [-0.006, -P.A1, 0.03]], 0.0048), V1([[-0.03, -0.02, -0.018], [-0.03, -0.2, 0.01], [-0.022, -P.A1 + 0.02, 0.018]], 0.004)], 10, 0.5, 0.3);
    Gm.foreV = cmerge([vein([V1([[0.0, 0.0, 0.03], [0.018, -0.16, 0.027], [0.0, -P.A2 + 0.01, 0.017], [0.0, -P.A2 - 0.06, 0.02]], 0.0045), V1([[-0.03, -0.03, 0.0], [-0.026, -0.2, 0.012], [-0.01, -P.A2, 0.012]], 0.0036)], 11, 0.3, 0.85), mn([[[-0.032, -0.12, 0.0], [-1, 0.25, 0.1], 0.075], [[-0.03, -0.17, -0.014], [-1, 0.4, -0.5], 0.055], [[-0.024, -0.23, 0.008], [-1, 0.5, 0.4], 0.045]], 60)]);
    Gm.seat = sculpt(tube(pelvisFn(P), 2), [-0.25, -0.22, -0.23], [0.25, 0.22, 0.2], 0.0134, flesh(14), 2.4);
    Gm.thigh = sculpt(tube(thighFn(P), 4), [-0.11, -P.L1 - 0.07, -0.11], [0.11, 0.1, 0.11], 0.0129, flesh(16), 2.4);
    Gm.shin = sculpt(tube(shinFn(P), 6), [-0.08, -P.L2 - 0.04, -0.1], [0.08, 0.06, 0.08], 0.0114, flesh(18), 2.4);
    const th = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.5 * hsh(i), x = sin(a), z = cos(a), L = 0.1 + 0.12 * hsh(i + 9); th.push(limb([[x * 0.022, 0.03, z * 0.022], [x * 0.05, -P.ank * 0.5, z * 0.05 + 0.01], [x * L, -P.ank + 0.006, z * L * 1.2 + 0.03]], (t) => 0.008 * (1 - t) + 0.002, 5, 4)); }
    Gm.foot = cmerge([sculpt(footFn(P, true), [-0.07, -P.ank - 0.02, -0.1], [0.07, 0.05, 0.2], 0.0112, flesh(21), 3), paint(cmerge(th), flesh(23, 0.15), 3)]);
    Gm.legV = vein([V1([[0.0, -0.06, 0.056], [0.018, -0.24, 0.062], [0.0, -P.L1 + 0.03, 0.046]], 0.005)], 9, 0.22, 0.12); Gm.shinV = vein([V1([[0.004, -0.03, 0.05], [0.014, -0.2, 0.034], [0.0, -P.L2 + 0.02, 0.03]], 0.0045)], 9, 0.14, 0.4);
    return named(Gm);
  });
  // a puffball: round, its skin in warts, what is in it seen through them
  const puffGeo = () => gk('sh_puff', () => surf((u, v, o) => { const a = u * TAU, t = v * PI, r = 0.088 * (1 + 0.07 * sin(a * 7) * sin(t * 8)); o[0] = sin(a) * sin(t) * r; o[1] = cos(t) * r * 0.94; o[2] = cos(a) * sin(t) * r; }, 20, 11, (x, y, z, nx, ny, nz, o) => grey(0.14 + 0.66 * Math.pow(vn(x * 60, y * 60, z * 60), 1.6), o), false, true));
  B.shman = function (root, M) {
    const P = PS, T = P.T, Gm = manGeo(), J = skeleton(root, P), { hips, spine, head, arms, L } = J;
    const hide = coat(M.skin, 'skin', { roughness: 0.78 }), capM = coat(M.sec, null, { roughness: 0.42, side: THREE.DoubleSide }), gH = glow(M, LIME, 1.5), gG = glow(M, LIME, 1.2), gV = glow(M, LIME, 0.9);
    put(spine, Gm.trunk, hide); put(spine, Gm.heart, gH); put(spine, Gm.veins, gV); put(spine, Gm.grow, gV); put(hips, Gm.seat, hide); put(head, Gm.neck, hide);
    J.cap = joint(head, 0, 0.13, 0.015); put(J.cap, Gm.cap, capM); put(J.cap, Gm.gills, gG); J.net = joint(head, 0, 0.13, 0.01); put(J.net, Gm.net, gV); const ball = put(spine, Gm.puff, gV, 0.07, T * 0.9, -0.115);
    const mir = (k) => gk('sh_L' + k, () => { const g = flipX(Gm[k]); g.name = k + 'L'; return g; });
    for (const A of arms) { const f = (k) => (A.s < 0 ? Gm[k] : mir(k)); put(A.sh, f('up'), hide); put(A.sh, f('armV'), gV); put(A.el, f('fore'), hide); put(A.el, f('foreV'), gV); put(A.hand, f('hand'), hide); }
    for (const l of L) { put(l.hip, Gm.thigh, hide); put(l.hip, Gm.legV, gV); put(l.kn, Gm.shin, hide); put(l.kn, Gm.shinV, gV); put(l.an, l.s < 0 ? Gm.foot : mir('foot'), hide); }
    const held = put(arms[0].hand, Gm.puff, gV, 0.05, -0.15, 0.02); held.visible = false;
    const h1 = halo(M, J.cap, LIME, 0.95, 0, 0.02, 0.05), h2 = halo(M, spine, LIME, 0.62, 0, T * 0.65, 0.14);
    const b = feeder(), ck = {}, st = { ph: Math.random(), rw: 0, rs: 0, pw: 0, ps: 0, nw: 0, ns: 0, gl: 1 }, tg = V(), pole = V(), q1 = V(); let last = { t: 0 };
    const shine = (k, hk) => { gH.emissiveIntensity = 1.5 * k * (hk || 1); gG.emissiveIntensity = 1.2 * k; gV.emissiveIntensity = 0.9 * k; h1.material.opacity = 0.17 * k; h2.material.opacity = 0.2 * k * (hk || 1); };
    function pose(a, dt, act) {
      const t = (a.t || 0) + b.seed, k = act ? act.k : '', w = act ? act.w : 0, s = act ? act.s : -1, on = s >= 0, fl = a.flinch || 0;
      const go = (n, v, q) => (st[n] = dt > 0 ? U.damp(st[n], v, q || 18, dt) : act && !dt ? v : st[n]);
      const rw = go('rw', k === 'rake' && !on ? seg(w, 0, 0.7) : 0), rs = go('rs', k === 'rake' && on ? 1 - seg(s, 0.3, 0.7) : 0, 26), sw = k === 'rake' && on ? seg(s, 0, 0.22) : 0;
      const pw = go('pw', k === 'puff' && !on ? seg(w, 0, 0.4) : 0), pick = k === 'puff' && !on ? seg(w, 0.42, 0.75) : 0, ps = go('ps', k === 'puff' && on ? 1 - seg(s, 0.24, 0.6) : 0, 26);
      const nw = go('nw', k === 'run' && !on ? seg(w, 0, 0.6) : 0, 14), ns = go('ns', k === 'run' && on ? 1 - seg(s, 0.55, 0.95) : 0, 20), kn = Math.max(nw, ns);
      const v = b.v, ga = c01(v / 0.8), S0 = cl(0.3 + v * 0.16, 0.28, 0.95) * ga * (b.fw < -0.3 ? -1 : 1); if (dt > 0) st.ph += dt * (v > 0.12 ? v / Math.max(0.33, ab(S0)) * 0.55 : 0);
      const ph = st.ph * TAU, g = gait(ph, S0, 0.1 * ga, 0.2), br = sin(t * 1.15), sg = b.sk, fr = b.fk;
      const hy = P.hipY - 0.03 - 0.025 * ga * (1 - ab(sin(ph))) - 0.05 * rw - 0.06 * rs - 0.4 * kn - 0.05 * sg - 0.03 * fl; root.rotation.set(0, 0, 0); root.position.set(0, 0, 0);
      hips.position.set(0.03 * sin(ph) * ga + 0.012 * sin(t * 0.7), hy, 0.14 * rs - 0.06 * kn); hips.rotation.set(0, -0.2 * rw + rs * lerp(-0.2, 0.3, sw), 0);
      spine.rotation.set(0.16 + 0.1 * ga + 0.015 * br - 0.12 * rw + 0.25 * rs - 0.18 * pw + 0.38 * ps + 0.62 * nw + 0.72 * ns - 0.3 * fl + 0.3 * sg - 0.2 * fr, -0.5 * rw + rs * lerp(-0.55, 0.8, sw) - 0.35 * pw + 0.45 * ps + 0.1 * sin(ph) * ga + 0.25 * fl * (b.seed % 2 < 1 ? 1 : -1), 0.05 * sin(t * 0.7) + 0.05 * sin(ph) * ga + 0.08 * rw);
      // it has no eyes to look with: the cap turns to you, a little late, and nods with its own weight
      head.rotation.set(-0.02 - 0.45 * kn + 0.12 * rw - 0.22 * ps + 0.3 * sg - 0.25 * fl + 0.03 * sin(t * 0.9), 0.35 * rw - 0.5 * rs * lerp(-0.5, 0.8, sw) + 0.3 * pw - 0.35 * ps + 0.08 * sin(t * 0.43), 0.1 * sin(t * 0.55) + 0.06 * sin(ph) * ga); J.cap.rotation.set(0.05 + 0.05 * sin(t * 1.9 + ph) * (0.4 + ga) - 0.3 * fl, 0, 0.05 * sin(t * 1.5)); { const q = 1 + 0.02 * br + 0.05 * Math.max(pw, nw); J.cap.scale.set(q, 1 - 0.03 * br, q); }
      J.net.rotation.set(-0.5 * (spine.rotation.x + head.rotation.x) - 0.05 * b.fw * 0.3 + 0.03 * sin(t * 1.3), -0.5 * head.rotation.y, -0.6 * head.rotation.z + 0.03 * sin(t * 1.7));
      for (let i = 0; i < 2; i++) { const l = L[i], o = i * 3; step(l, P, hy, g[o] + (rs * 0.2 + kn * 0.3) * (i ? 1 : -0.7) * (1 - ga), g[o + 1] + (i ? 0 : 0.05 * kn), g[o + 2] * ga + (i ? 0 : 0.7 * kn), -l.s * (0.02 + 0.07 * Math.max(rw, rs, kn))); }
      for (const A of arms) {
        const s1 = A.s, R = s1 < 0, c = R ? sin(ph) : -sin(ph), o = R ? 0 : 1.7;
        tg.set(s1 * 0.27, T - 0.79 + 0.015 * sin(t * 1.3 + o), 0.17 + 0.16 * c * ga); pole.set(s1 * 0.6, 0.1, -0.8);
        if (R) {
          if (rw > 0.01) { tg.lerp(q1.set(-0.86, T * 1.22, 0.24), rw); pole.lerp(q1.set(-1, 0, -0.2), rw); } if (rs > 0.01) { const aa = lerp(-1.5, 1.2, sw); tg.lerp(q1.set(sin(aa) * 0.84, lerp(T * 1.25, T * 0.28, sw), 0.06 + cos(aa) * 0.84), rs); pole.lerp(q1.set(-0.7, 0.5, -0.3), rs); }
          // (to its own nape for the ball, and over the shoulder with it)
          if (pw > 0.01) { tg.lerp(q1.set(lerp(-0.05, -0.42, pick), T * lerp(1.06, 1.3, pick), lerp(-0.2, -0.34, pick)), pw); pole.lerp(q1.set(-1, 0.6, 0.1), pw); } if (ps > 0.01) tg.lerp(q1.set(0.06, T * 0.72, 0.84), ps);
        } else { tg.lerp(q1.set(0.6, T * 0.3, 0.05), rw); tg.lerp(q1.set(0.42, T * 0.4, -0.36), rs); tg.lerp(q1.set(0.3, T * 0.78, 0.55), pw); tg.lerp(q1.set(0.4, T * 0.3, -0.25), ps); }
        // both hands into the ground
        if (kn > 0.01) { toSpine(J, q1.set(s1 * 0.2, 0.05 + 0.5 * (nw > ns ? 1 - seg(w, 0.25, 0.6) : 0), 0.62)); tg.lerp(q1, kn); pole.lerp(q1.set(s1, 0.3, -0.5), kn); }
        tg.x += s1 * 0.18 * fl; tg.y += 0.16 * fl; if (sg > 0.01) tg.lerp(q1.set(s1 * 0.2, T - 0.8, 0.2), sg); if (fr > 0.01) tg.lerp(q1.set(s1 * 0.1, T * 1.05, 0.34), fr);
        reach(A, P, tg.x, tg.y, tg.z, pole, null, s1 * 0.35); A.hand.rotation.x = -0.12 + 0.12 * sin(t * 1.9 + o) - 0.5 * (R ? rw : 0) + 0.25 * (R ? rs : 0) + 0.5 * kn;
      }
      const has = k === 'puff' && (!on ? w > 0.42 : s < 0.07 && !act.now); held.visible = has; ball.visible = !(k === 'puff' && (on || w > 0.42)); if (!ball.visible) b.bare = 0; else if (b.bare < 1) b.bare = Math.min(1, b.bare + (dt || 0) * 0.7); { const q = b.bare === undefined ? (b.bare = 1) : b.bare; ball.scale.setScalar(Math.max(0.05, sm(q)) * (1 + 0.25 * pw)); } held.scale.setScalar(1 + 0.25 * seg(w, 0.5, 1) * (on ? 0 : 1));
      const wk = Math.max(rw, pw, nw), dim = lerp(1, 0.45 + 0.5 * vn(t * 9, 1, 1), b.hurt * 0.75); go('gl', (0.82 + 0.16 * sin(t * 1.4) + 0.95 * wk + 1.1 * Math.max(rs, ns) * (1 - sw * 0.3)) * (sg > 0.4 ? 0.5 : 1), 14); shine(Math.max(0.25, st.gl * dim), 1 + 0.5 * wk);
    }
    // felled: to its knees, and down on its face; the light runs out of it into what it lets go
    const o0 = {};
    function die(k) {
      if (!o0.on) { o0.on = true; for (const [n, o] of [['h', hips], ['s', spine], ['e', head]]) o0[n] = [o.rotation.x, o.rotation.y, o.rotation.z, o.position.y]; for (const A of arms) A.q0 = [A.sh.quaternion.clone(), A.el.rotation.x]; for (const l of L) l.q0 = [l.hip.rotation.x, l.kn.rotation.x, l.an.rotation.x]; }
      const k1 = seg(k, 0, 0.36), f = c01((k - 0.34) / 0.36), fa = f * f, bo = k > 0.7 ? Math.exp(-(k - 0.7) * 16) * sin((k - 0.7) * 30) * 0.05 : 0; held.visible = false;
      root.rotation.set((PI / 2 - 0.1) * fa - bo, 0, 0.1 * fa); root.position.set(0, lerp(0, 0.13, fa), -0.3 * fa); hips.position.set(0, lerp(o0.h[3], lerp(P.L1 + 0.1, P.hipY - 0.1, fa), k1), 0);
      const to = (o, q, x, y, z) => o.rotation.set(lerp(q[0], x, k1), lerp(q[1], y, k1), lerp(q[2], z, k1)); to(hips, o0.h, -0.05 * (1 - fa), 0, 0); to(spine, o0.s, lerp(0.45, 0.05, fa), 0.1, 0.05); to(head, o0.e, lerp(0.55, -0.35, fa), 0.3, 0.25); J.cap.scale.set(1 + 0.12 * fa, 1 - 0.42 * seg(k, 0.1, 0.8), 1 + 0.12 * fa); J.cap.rotation.x = lerp(0.05, -0.5, fa); J.net.rotation.set(-0.3, 0, 0);
      for (const A of arms) { const R = A.s < 0; tg.set(A.s * lerp(0.24, 0.4, fa), T * lerp(0.0, R ? 1.5 : 0.25, fa), lerp(0.24, 0.1, fa)); pole.set(A.s, 0.1, -0.4); const q = A.q0[0].clone(), e0 = A.q0[1]; reach(A, P, tg.x, tg.y, tg.z, pole, null, 0); q.slerp(A.sh.quaternion, k1); A.sh.quaternion.copy(q); A.el.rotation.x = lerp(e0, A.el.rotation.x, k1); }
      for (const l of L) { const q = l.q0; l.hip.rotation.set(lerp(q[0], lerp(-0.1, l.s < 0 ? -0.25 : 0.05, fa), k1), 0, l.s * 0.08 * k1); l.kn.rotation.set(lerp(q[1], lerp(1.62, l.s < 0 ? 0.5 : 0.12, fa), k1), 0, 0); l.an.rotation.set(lerp(q[2], 0.7, k1), 0, 0); }
      const q = k < 0.12 ? 1 + k * 12 : Math.max(0, 1 - (k - 0.12) * 1.5); shine(Math.max(0.05, q * (0.75 + 0.35 * sin(k * 60))), 1);
    }
    const whole = () => { if (o0.on) { o0.on = false; J.cap.scale.setScalar(1); } };
    return {
      J, h: 2.05, r: 0.4, fa: { vy: 0, blood: 0x7a9a30 }, shr: b, man: { spine, head, arms, hips }, noCore: true, core: { r: 0.13, o: V(0, 1.43, 0.05) },
      hits: [{ n: J.cap, r: 0.195, part: 'head', o: V(0, 0.1, 0) }, { n: J.cap, r: 0.14, part: 'head', o: V(0, 0.27, 0) }, { n: spine, r: 0.155, part: 'body', o: V(0, T * 0.68, 0) }, { n: spine, r: 0.12, part: 'body', o: V(0, T * 0.2, 0) }, { n: hips, r: 0.14, part: 'body', o: V(0, 0.02, 0) }].concat(L.flatMap((l) => [{ n: l.hip, r: 0.085, part: 'body', o: V(0, -0.25, 0) }, { n: l.kn, r: 0.07, part: 'body', o: V(0, -0.2, 0) }]), arms.flatMap((A) => [{ n: A.sh, r: 0.065, part: 'body', o: V(0, -0.2, 0) }, { n: A.el, r: 0.06, part: 'body', o: V(0, -0.22, 0) }])),
      orn: { head, back: spine, backZ: [-0.1, -0.1], backY: T * 0.6 }, mats: [], sag: true,
      animate(a) { const dt = clock(ck, a.t || 0); last = a; whole(); if (!b.mvOn) pose(a, dt, null); else last.dt = dt; },
      strike(k, q) { if (b.mvOn) pose(last, last.dt || 0, { k, w: q.w, s: q.k, now: q.now }); },
      die(e) { die(c01(e.deathT / 1.35)); },
      down(k) { if (k > 0.002) die(k); else whole(); },
    };
  };

  // ================================================================ 灯り喉の大ガエル
  X.PLANCOL.shtoad = { skin: '#2c2338', sec: '#6a3a48', rough: 0.34, blood: 0x3a8a80, tex: 'skin' };
  const SC = 1.22, TL = { th: 0.37, sh: 0.37, ta: 0.17, up: 0.24, fo: 0.25 }, GATE = V(0, 0.05, 0.62);
  const toadGeo = () => gk('sh_toad', () => {
    const S = SS(), Gm = {}, L = TL;
    const WARTS = []; for (let i = 0; i < 90; i++) { const a = (hsh(i * 3 + 1) - 0.5) * 2.5, z = lerp(-0.48, 0.42, hsh(i * 3 + 2)); WARTS.push([sin(a) * 0.36, 0.06 + cos(a) * 0.3, z, 0.012 + 0.024 * Math.pow(hsh(i * 3 + 3), 2)]); }
    const core = (x, y, z) => {
      const ax = ab(x); let d = S.ell(x, y, z, 0, 0, -0.1, 0.35, 0.28, 0.43); d = S.smin(d, S.ell(x, y, z, 0, 0.03, 0.2, 0.32, 0.24, 0.32), 0.12); d = S.smin(d, S.ell(x, y, z, 0, 0.09, 0.45, 0.3, 0.15, 0.25), 0.12);
      d = S.smin(d, S.ell(ax, y, z, 0.175, 0.2, 0.44, 0.095, 0.085, 0.115), 0.07); d = S.smin(d, S.ell(ax, y, z, 0.255, 0.165, 0.19, 0.075, 0.07, 0.15), 0.05); d = S.smin(d, S.ell(ax, y, z, 0.07, 0.235, -0.16, 0.05, 0.05, 0.2), 0.09);
      return ab(d) < 0.05 ? d - 0.009 * (fbm(x * 13, y * 13, z * 13) - 0.5) : d;
    };
    const full = (x, y, z) => { let d = core(x, y, z); if (ab(d) < 0.06 && y > -0.12) { let w = 9; for (const q of WARTS) { if (ab(x - q[0]) < 0.06 && ab(z - q[2]) < 0.06) w = Math.min(w, Math.max(Math.hypot(x - q[0], z - q[2]) - q[3], 0)); } if (w < 0.03) d -= 0.02 * Math.pow(1 - w / 0.03, 2); } return d; };
    const mouth = (x, y, z) => Math.max(S.ell(x, y, z, 0, 0.0, 0.46, 0.265, 0.1, 0.225), -(z - 0.24)), lip = (x, y, z) => Math.max(y - 0.045 - 0.02 * sin(c01(ab(x) / 0.3) * PI), -(z - 0.26 - 0.1 * (ab(x) / 0.3)));
    const hide = (sd) => (x, y, z, nx, ny, nz, o) => {
      const n = fbm(x * 8 + sd, y * 8, z * 8), q = vn(x * 34 + sd, y * 34, z * 34), be = c01(-ny * 1.2 - 0.1) * 0.8, bl = c01((fbm(x * 4.5 + 9 + sd, y * 4.5, z * 4.5) - 0.53) * 9), k = 0.7 + 0.5 * n + 0.35 * c01((q - 0.66) * 5);
      const A = [0.27, 0.21, 0.35], D = [0.095, 0.085, 0.145], C = [0.48, 0.4, 0.46]; for (let i = 0; i < 3; i++) o[i] = lerp(lerp(A[i], D[i], bl), C[i], be) * k;
    };
    const wet = [0.34, 0.07, 0.1];
    Gm.body = sculpt((x, y, z) => S.smax(S.smax(full(x, y, z), -lip2(x, y, z), 0.014), -mouth(x, y, z), 0.01), [-0.42, -0.34, -0.58], [0.42, 0.36, 0.76], 0.0191, (x, y, z, nx, ny, nz, o) => { hide(1)(x, y, z, nx, ny, nz, o); if (z > 0.24 && mouth(x, y, z) < 0.016) for (let i = 0; i < 3; i++) o[i] = wet[i]; }, 2.2);
    function lip2(x, y, z) { return Math.max(lip(x, y, z), core(x, y, z) - 0.05); }
    // the lower jaw, hung at z 0.25
    Gm.jaw = (() => { const g = sculpt((x, y, z) => { let d = S.smax(S.ell(x, y, z, 0, 0.065, 0.45, 0.293, 0.135, 0.243), y - 0.04 - 0.02 * sin(c01(ab(x) / 0.3) * PI), 0.014); d = S.smax(d, -S.ell(x, y, z, 0, 0.055, 0.45, 0.25, 0.06, 0.205), 0.012); return S.smax(d, -(z - 0.24), 0.02); }, [-0.33, -0.1, 0.2], [0.33, 0.09, 0.73], 0.0132, (x, y, z, nx, ny, nz, o) => { hide(5)(x, y, z, nx, ny, nz, o); if (ny > 0.3 && Math.hypot(x / 0.27, (z - 0.45) / 0.22) < 1) for (let i = 0; i < 3; i++) o[i] = wet[i]; }, 2.2); g.translate(0, -0.03, -0.25); return g; })();
    // the sac of its throat: folds when it is slack
    Gm.sac = surf((u, v, o) => { const a = u * TAU, t = v * PI, f = 1 + 0.025 * sin(a * 9) * sin(t); o[0] = sin(a) * sin(t) * f; o[1] = cos(t) * f; o[2] = cos(a) * sin(t) * f; }, 28, 14, (x, y, z, nx, ny, nz, o) => grey((0.25 + 0.75 * Math.pow(c01(0.55 - 0.6 * y), 1.1)) * (0.62 + 0.5 * vn(x * 5, y * 5, z * 5)) * (1 - 0.55 * c01((vn(Math.atan2(x, z) * 5, y * 3, 7) - 0.6) * 6)), o), false, true);
    // its lights: two rows of great spots down the back, small ones between and down the flanks
    const sp = []; const at = (o, d, r, k) => { const [p, n] = onSkin(full, o, d); sp.push(spot(p.map((v, i) => v + n[i] * 0.007), n, r, k)); };
    for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) at([0, 0, -0.4 + i * 0.13], [s * (0.5 + 0.12 * sin(i * 1.9)), 1, 0], 0.036 + 0.013 * sin(i * 2.3 + s), 1); for (let i = 0; i < 15; i++) at([0, 0.02, lerp(-0.42, 0.34, hsh(i + 40 * s + 80))], [s * lerp(0.7, 2.4, hsh(i + 90 + s)), 1, 0], 0.009 + 0.012 * hsh(i + 7), 0.6); for (let i = 0; i < 4; i++) at([0, 0.08, 0.34 + i * 0.075], [s, -0.06 + 0.05 * i, 0.1 + 0.24 * i], 0.0095, 0.5); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) at([0, 0.02, 0.06 + i * 0.075], [s, 0.75 - 0.3 * (i % 2), 0], 0.019 + 0.007 * sin(i * 2), 0.9);
    for (let i = 0; i < 8; i++) at([0, 0, -0.44 + i * 0.1], [0.15 * sin(i * 3), 1, 0], 0.009 + 0.006 * hsh(i), 0.55);
    Gm.spots = cmerge(sp);
    Gm.eye = surf((u, v, o) => { const a = u * TAU, t = v * PI; o[0] = sin(a) * sin(t) * 0.066; o[1] = cos(t) * 0.066; o[2] = cos(a) * sin(t) * 0.066; }, 18, 20, (x, y, z, nx, ny, nz, o) => { const l = ab(y) / 0.02, w = Math.hypot(x, z - 0.05) / 0.045, slit = l < 1 - 0.55 * w * w; grey(slit ? 0.0 : lerp(1, 0.3, c01(w)) * (0.7 + 0.5 * vn(Math.atan2(y, x) * 9, 1, 1)), o); }, false, true);
    Gm.lid = surf((u, v, o) => { const a = u * TAU, t = v * PI * 0.5; o[0] = sin(a) * sin(t) * 0.072; o[1] = cos(t) * 0.072; o[2] = cos(a) * sin(t) * 0.072; }, 18, 6, hide(8), false, true);
    // the limbs, each along -y from its joint
    const ln = (l, r0, r1, belly, sd, k) => sculpt((x, y, z) => { let d = S.cone(x, y, z, 0, 0, 0, 0, -l, 0, r0, r1); if (belly) d = S.smin(d, S.ell(x, y, z, 0, -l * belly[1], belly[3] || 0, belly[0], l * belly[2], belly[0] * 0.9), 0.05); return ab(d) < 0.05 ? d - 0.007 * (fbm(x * 22 + sd, y * 22, z * 22) - 0.5) : d; }, [-0.16, -l - 0.08, -0.16], [0.16, 0.13, 0.16], k || 0.0147, hide(sd), 2.6);
    Gm.thigh = ln(L.th, 0.088, 0.052, [0.105, 0.4, 0.5], 11); Gm.shin = ln(L.sh, 0.056, 0.036, [0.064, 0.4, 0.42, -0.014], 13, 0.0105); Gm.tars = ln(L.ta, 0.04, 0.036, null, 14, 0.0105); Gm.up = ln(L.up, 0.07, 0.048, [0.072, 0.45, 0.5], 15); Gm.fore = ln(L.fo, 0.05, 0.036, [0.058, 0.35, 0.45], 17, 0.0105);
    // feet: toes spread flat over the ground (y 0), a round pad at each end that shines a little; the hind ones webbed
    const foot = (n, len, sp0, web, sd) => { const T = [], W = [], K = []; const tip = (i) => { const a = (i / (n - 1) - 0.5) * sp0, l = len * (0.72 + 0.28 * sin((i + 0.7) / n * PI)); return [sin(a) * l, 0.016, cos(a) * l]; };
      for (let i = 0; i < n; i++) { const t = tip(i); T.push(paint(limb([[t[0] * 0.08, 0.03, t[2] * 0.08], [t[0] * 0.5, 0.034, t[2] * 0.5], t], (k) => 0.022 - 0.009 * k, 6, 6), hide(sd + i), 3)); const g = spot([t[0], 0.014, t[2]], [0, 1, 0], 0.026, 0.45); K.push(g); }
      if (web) for (let i = 0; i < n - 1; i++) { const a = tip(i), b = tip(i + 1); W.push(surf((u, v, o) => { const q = v * (0.86 - 0.2 * sin(u * PI)); o[0] = lerp(a[0], b[0], u) * q; o[1] = 0.02; o[2] = lerp(a[2], b[2], u) * q; }, 4, 4, (x, y, z, nx, ny, nz, o) => { o[0] = 0.16; o[1] = 0.1; o[2] = 0.17; }, false)); }
      return [cmerge(T.concat(W)), cmerge(K)]; };
    [Gm.hindF, Gm.hindP] = foot(5, 0.27, 1.5, true, 30); [Gm.foreF, Gm.foreP] = foot(4, 0.16, 2.1, false, 40);
    // the tongue: one long from its root at z 0, thick at its end; drawn out along z
    Gm.tongue = (() => { const g = new THREE.CylinderGeometry(1, 1, 1, 9, 10, true); g.rotateX(PI / 2); g.translate(0, 0, 0.5); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), r = lerp(0.045, 0.026, seg(z, 0, 0.5)); p.setX(i, p.getX(i) * r); p.setY(i, p.getY(i) * r * 0.75); } g.computeVertexNormals(); return paint(g, (x, y, z, nx, ny, nz, o) => grey(0.28 + 0.42 * z, o), 1); })();
    Gm.tip = surf((u, v, o) => { const a = u * TAU, t = v * PI; o[0] = sin(a) * sin(t) * 0.085; o[1] = cos(t) * 0.06; o[2] = cos(a) * sin(t) * 0.1; }, 14, 8, (x, y, z, nx, ny, nz, o) => grey(0.5 + 0.5 * vn(x * 50, y * 50, z * 50), o), false, true);
    return named(Gm);
  });
  // two bones of l1 and l2 from a to (about) c, the joint between thrown towards pole: where it is goes into k, and c is brought within reach
  const _d = V(), _p = V();
  const knee = (a, c, l1, l2, pole, k) => { _d.subVectors(c, a); let l = _d.length(); const mx = (l1 + l2) * 0.992, mn = ab(l1 - l2) + 0.02; if (l < 1e-4) { _d.set(0, -1, 0); l = mn; } else _d.multiplyScalar(1 / l); const q = cl(l, mn, mx); if (q !== l) c.copy(a).addScaledVector(_d, q); _p.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_p.lengthSq() < 1e-6) _p.set(0, 1, 0).addScaledVector(_d, -_d.y); _p.normalize(); const m = (l1 * l1 - l2 * l2 + q * q) / (2 * q); return k.copy(a).addScaledVector(_d, m).addScaledVector(_p, Math.sqrt(Math.max(0, l1 * l1 - m * m))); };
  const bx = V(), by = V(), bz = V(), bm = new THREE.Matrix4();
  // a bone laid from a to b (its length is -y), its front (z) towards f
  const lay = (o, a, b, f) => { o.position.copy(a); by.subVectors(a, b).normalize(); bx.crossVectors(by, f); if (bx.lengthSq() < 1e-6) bx.set(1, 0, 0); bx.normalize(); bz.crossVectors(bx, by); o.quaternion.setFromRotationMatrix(bm.makeBasis(bx, by, bz)); };
  B.shtoad = function (root, M) {
    const Gm = toadGeo(), L = TL, hide = coat(M.skin, null, { roughness: 0.34, side: THREE.DoubleSide }), gS = glow(M, TEAL, 1.5), gT = glow(M, AMBER, 0.3, { roughness: 0.35 }), gE = glow(M, AMBER, 1.1, { roughness: 0.15 }), gL = glow(M, 0xff6a3a, 1.2, { roughness: 0.3 });
    gT.color.setRGB(0.24, 0.12, 0.09); gE.color.setRGB(0.3, 0.14, 0.05); const box = new THREE.Group(); box.scale.setScalar(SC); root.add(box); const body = joint(box, 0, 0.4, 0), jaw = joint(body, 0, 0.03, 0.25), sac = joint(jaw, 0, -0.08, 0.15);
    put(body, Gm.body, hide); put(body, Gm.spots, gS); put(jaw, Gm.jaw, hide); put(sac, Gm.sac, gT);
    const eyes = [-1, 1].map((s) => { const j = joint(body, s * 0.19, 0.278, 0.475); j.rotation.y = s * 0.62; put(j, Gm.eye, gE); const lid = joint(j, 0, 0, 0); put(lid, Gm.lid, hide); lid.rotation.x = -1.15; return { j, lid }; });
    const mir = (k) => gk('sh_T' + k, () => { const g = flipX(Gm[k]); g.name = k + 'L'; return g; });
    const mk = (s, hind) => { const A = { s, hind, a: joint(box, 0, 0, 0), b: joint(box, 0, 0, 0), c: hind ? joint(box, 0, 0, 0) : null, f: joint(box, 0, 0, 0), hp: V(), kn: V(), an: V(), to: V() }; put(A.a, hind ? Gm.thigh : Gm.up, hide); put(A.b, hind ? Gm.shin : Gm.fore, hide); if (hind) put(A.c, Gm.tars, hide); const F = hind ? 'hindF' : 'foreF', Q = hind ? 'hindP' : 'foreP'; put(A.f, s < 0 ? Gm[F] : mir(F), hide); put(A.f, s < 0 ? Gm[Q] : mir(Q), gS); return A; };
    const legs = [mk(-1, true), mk(1, true), mk(-1, false), mk(1, false)];
    const tong = joint(root, 0, 0, 0), tm = put(tong, Gm.tongue, gL), tb = put(tong, Gm.tip, gL); tong.visible = false; tm.frustumCulled = tb.frustumCulled = false;
    const h1 = halo(M, body, TEAL, 1.5, 0, 0.3, -0.12), h2 = halo(M, sac, AMBER, 1.0, 0, -0.02, 0.1);
    const b = feeder(), ck = {}, st = { cr: 0, th: 0, jw: 0, ex: 0, fw: 0, rr: 0, gl: 1, up: 0, dn: 0, ln: 0 }, q1 = V(), q2 = V(), pole = V(), fr = V(); let last = { t: 0 }, hk = -1; b.tt = 9; b.tr = 0.5;
    const setLights = (k, th) => { gS.emissiveIntensity = 1.5 * k; h1.material.opacity = 0.15 * k; gT.emissiveIntensity = 0.16 + 2.1 * th; h2.material.opacity = 0.03 + 0.34 * th; gE.emissiveIntensity = 1.1 * Math.max(0.3, Math.min(1.2, k)); };
    // where each limb goes, from what the body does. ex: thrust out behind; dn: reaching down for the ground; th: how the feet stand
    function limbs(ex, dn, spread, lift) {
      body.updateMatrix();
      for (const A of legs) {
        const s = A.s;
        if (A.hind) {
          A.hp.set(s * 0.2, -0.07, -0.33).applyMatrix4(body.matrix); q1.set(s * (0.39 + spread), 0.07 - lift, -0.27); q2.set(s * 0.2, -0.3, -1.0).applyMatrix4(body.matrix); A.an.copy(q1).lerp(q2, ex); q2.set(s * 0.36, body.position.y - 0.36, 0.02); A.an.lerp(q2, dn);
          pole.set(s * 0.75, 0.55, 1).lerp(q2.set(s * 0.8, 0.5, 0.2), ex); knee(A.hp, A.an, L.th, L.sh, pole, A.kn); lay(A.a, A.hp, A.kn, fr.set(0, 0, 1)); lay(A.b, A.kn, A.an, fr.set(0, 0, 1));
          // heel to the ball of the foot, and the toes flat on from there
          fr.set(s * 0.42, -0.24, 0.9).lerp(q2.set(s * 0.1, -0.35, -1), ex).normalize(); A.to.copy(A.an).addScaledVector(fr, L.ta); if (ex < 0.02 && dn < 0.02) A.to.y = Math.max(0.0, A.to.y - 0.02); lay(A.c, A.an, A.to, UP); A.f.position.copy(A.to); A.f.position.y -= 0.012; A.f.rotation.set(Math.PI * 0.72 * ex + 0.45 * dn, s * 0.42 * (1 - ex), 0);
        } else {
          A.hp.set(s * 0.245, -0.06, 0.24).applyMatrix4(body.matrix); q1.set(s * (0.37 + spread * 0.6), 0.04 - lift, 0.38); q2.set(s * 0.33, -0.2, -0.02).applyMatrix4(body.matrix); A.an.copy(q1).lerp(q2, ex); q2.set(s * 0.26, body.position.y - 0.33, 0.56); A.an.lerp(q2, dn);
          pole.set(s, 0.1, -0.75); knee(A.hp, A.an, L.up, L.fo, pole, A.kn); lay(A.a, A.hp, A.kn, fr.set(0, 0, 1)); lay(A.b, A.kn, A.an, fr.set(0, 0, 1)); A.f.position.copy(A.an); A.f.position.y -= 0.035; A.f.rotation.set(1.2 * ex + 0.3 * dn, s * -0.35, 0);
        }
      }
    }
    function tongue(dt) {
      b.tt += dt; const out = 0.1, on = b.tt < out + b.tr; tong.visible = on; if (!on) return 0;
      const k = b.tt < out ? b.tt / out : 1 - Math.pow((b.tt - out) / b.tr, 1.6); root.updateWorldMatrix(true, false); body.updateWorldMatrix(true, false); q1.copy(GATE).applyMatrix4(body.matrixWorld); root.worldToLocal(q1); q2.copy(b.tip); root.worldToLocal(q2); q2.sub(q1); const l = Math.max(0.12, q2.length() * k); q2.normalize(); tong.position.copy(q1); tong.quaternion.setFromUnitVectors(_d.set(0, 0, 1), q2); tm.scale.set(1.15, 1.15, l); tb.position.set(0, 0, l); tb.scale.setScalar(1 + 0.3 * (1 - k)); return c01(1.2 - b.tt / (out + b.tr) * 0.5);
    }
    function pose(a, dt, act) {
      const t = (a.t || 0) + b.seed, k = act ? act.k : '', w = act ? act.w : 0, s = act ? act.s : -1, on = s >= 0, fl = a.flinch || 0, tl = tongue(dt || 0);
      const go = (n, v, q) => (st[n] = dt > 0 ? U.damp(st[n], v, q || 18, dt) : act && !dt ? v : st[n]);
      // a leap is seen by how fast it rises or falls; a hop along the ground begins as it starts off, and is over when it has come down
      const up = go('up', b.vy > 2.2 ? 1 : 0, 16), dn = go('dn', b.vy < -2.6 ? 1 : 0, 12); if (b.vy < -4) b.fell = 1; else if (b.fell && ab(b.vy) < 1.5) { b.fell = 0; st.ln = 1; } if (dt > 0) st.ln = Math.max(0, st.ln - dt * 4);
      if (hk < 0 && b.rv > 1.3 && !act && up < 0.3) hk = 0; if (hk >= 0) { hk += (dt || 0) / 0.4; if (hk >= 1) { hk = b.rv > 1.3 && !act ? 0 : -1; if (hk < 0) st.ln = Math.max(st.ln, 0.4); } }
      const h = hk >= 0 ? hk : 0, hz = hk >= 0 ? cl(b.v / 5, 0.35, 1.1) : 0, lift = hk >= 0 ? sin(h * PI) * 0.26 * hz : 0, hex = hk >= 0 ? (1 - seg(h, 0.3, 0.72)) * seg(h, 0, 0.16) * 0.85 * hz : 0, hdn = hk >= 0 ? seg(h, 0.45, 0.85) * 0.6 * hz * (1 - seg(h, 0.9, 1)) : 0;
      const tw = k === 'tongue' && !on ? seg(w, 0, 0.75) : 0, ts = k === 'tongue' && on ? 1 - seg(s, 0.3, 0.6) : 0, pw = k === 'pounce' && !on ? seg(w, 0, 0.6) : 0, bw = k === 'bite' && !on ? seg(w, 0, 0.7) : 0, bs = k === 'bite' && on ? seg(s, 0, 0.09) * (1 - seg(s, 0.18, 0.5)) : 0;
      const th = go('th', Math.max(tw, 0.45 * pw, 0.6 * bw, 0.5 * ts) + 0.07 * (1 + sin(t * 3.1)), 12), cr = go('cr', Math.max(0.55 * tw, pw, 0.5 * bw) + 0.6 * b.sk, 14), jw = go('jw', Math.max(ts ? 1 : 0, tl ? 0.85 : 0, 0.18 * seg(w, 0.7, 1) * (tw > 0 ? 1 : 0), 0.75 * bw, bs > 0 ? 1 - seg(s, 0.06, 0.13) : 0, 0.25 * fl), 30), rr = go('rr', bw + 0.35 * tw + 0.4 * b.fk, 16);
      const ex = c01(Math.max(hex, up)), dd = c01(Math.max(hdn, dn) * (1 - ex)), idle = (1 - c01(b.v)) * (act ? 0.3 : 1);
      box.position.set(0, lift, (0.24 * bs + 0.1 * ts - 0.08 * tw) * 1); box.rotation.set(0, 0, 0);
      body.position.set(0.008 * sin(t * 0.9), 0.4 - 0.13 * cr - 0.15 * st.ln + 0.012 * sin(t * 2.1) * idle + 0.05 * ex, -0.09 * cr); body.rotation.set(-0.36 - 0.18 * rr - 0.1 * ex + 0.34 * bs + 0.16 * ts + 0.5 * dn + 0.25 * hdn + 0.12 * cr + 0.2 * st.ln - 0.25 * fl, 0.06 * sin(t * 0.5) * idle + 0.2 * fl * (b.seed % 2 < 1 ? 1 : -1), 0.14 * b.sk * sin(t * 2));
      jaw.rotation.x = 0.03 + 0.85 * jw; { const q = 0.11 + 0.175 * th, f = 1 + 0.03 * sin(t * 22) * th; sac.position.set(0, -0.068 - q * 0.68, 0.17 + 0.02 * th); sac.scale.set(q * 1.3 * f, q * 0.82 * f, q * 1.12 * f); }
      limbs(ex, dd, 0.05 * cr, (act || ex + dd > 0.02) ? 0 : 0);
      const bl = (t * 0.37 + b.seed) % 1 < 0.035 || b.sk > 0.5 || fl > 0.5; for (const e of eyes) { e.lid.rotation.x = U.damp(e.lid.rotation.x, bl ? 0.9 : act ? -1.35 : -1.15, 26, dt || 0.016); }
      go('gl', (0.72 + 0.16 * sin(t * 1.1) + 0.75 * Math.max(pw, 0.35 * tw, 0.5 * bw) + 0.5 * Math.max(up, dn)) * (b.sk > 0.4 ? 0.5 : 1), 12); const dim = lerp(1, 0.4 + 0.55 * vn(t * 9, 1, 1), b.hurt * 0.7); setLights(st.gl * dim, th); gL.emissiveIntensity = 1.25;
    }
    // felled: thrown over on to its back, the legs kicking once and falling open
    const o0 = {};
    function die(k) {
      if (!o0.on) { o0.on = true; o0.p = body.position.clone(); o0.r = [body.rotation.x, body.rotation.y, body.rotation.z]; o0.th = st.th; } tong.visible = false; hk = -1;
      const r = seg(k, 0.04, 0.46), hop = sin(c01(k / 0.48) * PI) * 0.34, bo = k > 0.48 ? Math.exp(-(k - 0.48) * 12) * ab(sin((k - 0.48) * 22)) * 0.05 : 0, kick = k > 0.5 ? Math.exp(-(k - 0.5) * 7) * sin((k - 0.5) * 50) * 0.16 : 0, slack = seg(k, 0.5, 1);
      box.position.set(0, hop + bo, 0); box.rotation.set(0, 0, 0); body.position.set(0, lerp(o0.p.y, 0.27, r), lerp(o0.p.z, 0, r)); body.rotation.set(lerp(o0.r[0], 0.06, r), o0.r[1] * (1 - r), PI * 0.965 * r); jaw.rotation.x = lerp(0.1, 0.4, slack);
      body.updateMatrix(); for (const A of legs) { const s = A.s, hd = A.hind; A.hp.set(s * (hd ? 0.2 : 0.245), -0.07, hd ? -0.33 : 0.24).applyMatrix4(body.matrix); const sw = s * lerp(1, -1, r); q1.set(s * (hd ? 0.39 : 0.37), 0.06, hd ? -0.27 : 0.38); q2.set(-s * lerp(0.3, hd ? 0.62 : 0.5, slack), lerp(0.62, hd ? 0.34 : 0.28, slack) + kick * s, (hd ? -0.62 : 0.42) + kick); A.an.copy(q1).lerp(q2, r); pole.set(-s * r + s * (1 - r), 0.5, hd ? 0.8 : -0.5); knee(A.hp, A.an, hd ? L.th : L.up, hd ? L.sh : L.fo, pole, A.kn); lay(A.a, A.hp, A.kn, fr.set(0, 0, 1)); lay(A.b, A.kn, A.an, fr.set(0, 0, 1)); if (hd) { fr.set(s * 0.4, -0.2, 0.9).lerp(q2.set(-s * 0.35, 0.1, -0.5), r).normalize(); A.to.copy(A.an).addScaledVector(fr, L.ta); lay(A.c, A.an, A.to, UP); A.f.position.copy(A.to); A.f.rotation.set(2.2 * r, sw * 0.4, 0); } else { A.f.position.copy(A.an); A.f.rotation.set(-1.3 * r, sw * -0.3, 0); } }
      const q = 0.11 + 0.175 * o0.th * (1 - r); sac.position.set(0, -0.068 - q * 0.68, 0.17); sac.scale.set(q * 1.2, q * lerp(0.95, 0.6, slack), q * 1.1); for (const e of eyes) e.lid.rotation.x = lerp(-0.7, 0.7, slack); setLights(Math.max(0.05, (1 - seg(k, 0.35, 1)) * (0.7 + 0.5 * sin(k * 40))), 0.3 * (1 - r));
    }
    const whole = () => { o0.on = false; };
    const J = { root, spine: body, head: body };
    return {
      J, h: 1.15, r: 0.55, fa: { vy: 0, blood: 0x3a8a80 }, shr: b, toad: { body, jaw, sac, box }, noCore: true, core: { r: 0.13, o: V(0, 0.75, 0.25) },
      hits: [{ n: body, r: 0.24, part: 'head', o: V(0, 0.1, 0.45) }, { n: body, r: 0.1, part: 'head', o: V(-0.18, 0.23, 0.45) }, { n: body, r: 0.1, part: 'head', o: V(0.18, 0.23, 0.45) }, { n: body, r: 0.31, part: 'body', o: V(0, 0.01, 0.12) }, { n: body, r: 0.32, part: 'body', o: V(0, 0, -0.2) }].concat(legs.flatMap((A) => [{ n: A.a, r: A.hind ? 0.1 : 0.07, part: 'body', o: V(0, A.hind ? -0.18 : -0.12, 0) }, { n: A.b, r: 0.07, part: 'body', o: V(0, -0.16, 0) }])),
      orn: { head: body, back: body, backZ: [-0.2, -0.2], backY: 0.26 }, mats: [], sag: false,
      animate(a) { const dt = clock(ck, a.t || 0); last = a; whole(); if (!b.mvOn) pose(a, dt, null); else last.dt = dt; },
      strike(k, q) { if (b.mvOn) pose(last, last.dt || 0, { k, w: q.w, s: q.k, now: q.now }); },
      die(e) { die(c01(e.deathT / 1.25)); },
      down(k) { if (k > 0.002) die(k); else whole(); },
    };
  };

  // ================================================================ how they get about (where the foe is run)
  const H0 = () => MV.H, w0 = () => G.world, _a = V(), _b = V(), camD = (p) => p.distanceTo(G.camera.position);
  // ---- a toad goes by leaps: T long, still for a moment between. avg: what the whole comes to, so that it goes as fast as it says it does
  const HP = { go: 0.4, rest: 0.26 };
  // ---- and up on to what stands over the ground (the caps of the great mushrooms, a ledge, a rock), from one on to the next, and down again
  const PC = { r0: 3, r1: 8.5, up0: 0.9, up1: 7.4, cd0: 5, cd1: 9, first: 2.5, stay: 4.6, hops: 2, T0: 0.62, T1: 1.3, far: 15 };
  const toadOf = (e) => e._tp || (e._tp = { s: 'floor', cd: RN(PC.first, PC.first + 4), t: 0, hp: 0, hT: Math.random(), n: 0 });
  // floor for the whole of it at (x, z), no higher than y: how high, or null
  const stand = (e, x, z, y) => {
    const w = w0(), f = w.floorBelow(x, y, z); if (!(f > -50)) return null; const r = Math.min(0.5, e.radius * 0.8);
    for (let i = 0; i < 4; i++) { const g = w.floorBelow(x + (i & 1 ? r : -r), f + 0.45, z + (i & 2 ? r : -r)); if (!(Math.abs(g - f) < 0.45)) return null; }
    return w.boxFree(x - r, f + 0.5, z - r, x + r, f + e.height + 0.35, z + r) ? f : null;
  };
  // a place on the ground plan that is open and can be walked to (E.walkOk also lets by a cell that is shut: a gap behind a stem)
  const open = (x, z, y) => { const w = w0(), m = w.reachMask; if (!m || !w.nf || m.length !== w.nf.length) return true; const i = w.navIdx(x, z, y); return i >= 0 && !!m[i] && !w.nb[i] && Math.abs(w.nf[i] - y) < 0.6; };
  // the way through the air from where it is to (x, y, z) in T, clear for it (11: half of what it falls by)
  const arcFree = (e, x, y, z, T) => { const w = w0(), p = e.pos, r = e.radius * 0.7, vy = (y - p.y + 11 * T * T) / T, n = Math.max(8, Math.ceil(T * 18)); for (let i = 1; i <= n; i++) { const t = T * i / n, a = p.x + (x - p.x) * t / T, c = p.z + (z - p.z) * t / T, b = p.y + vy * t - 11 * t * t; if (i < n && !w.boxFree(a - r, b + 0.25, c - r, a + r, b + e.height, c + r)) return false; } return true; };
  const timeTo = (dx, dy, dz) => cl(0.5 + Math.hypot(dx, dz) * 0.045 + Math.max(0, dy) * 0.085, PC.T0, PC.T1);
  const tops = () => { const w = w0(); return w && w.srCaps && w.srCaps.length ? w.srCaps : null; };
  // somewhere up to go: the caps the field tells of first, else whatever is found about it
  function findUp(e, c, tgt) {
    const p = e.pos, L = tops(), C = []; if (L) for (const q of L) if (q.kind !== 'small' && Math.abs(q.x - p.x) < PC.r1 + 1 && Math.abs(q.z - p.z) < PC.r1 + 1) C.push([q.x, q.top + 0.1, q.z]); for (let i = 0; i < 10; i++) { const a = RN(0, TAU), d = RN(PC.r0, PC.r1), x = p.x + sin(a) * d, z = p.z + cos(a) * d; C.push([x, p.y + RN(1.2, PC.up1), z]); }
    let best = null, bv = 1e9, tries = 0; for (const q of C) {
      const dx = q[0] - p.x, dz = q[2] - p.z, d = Math.hypot(dx, dz); if (d < 2 || d > PC.r1 || q[1] - p.y > PC.up1 + 0.3) continue; const f = stand(e, q[0], q[2], q[1] + 0.3); if (f === null || f - p.y > PC.up1 || f - p.y < (c.s === 'up' ? -2.5 : PC.up0) || c.s === 'up' && f - c.y0 < PC.up0) continue;
      const td = Math.hypot(tgt.pos.x - q[0], tgt.pos.z - q[2]); if (td > PC.far || td < 1.5) continue; const v = Math.abs(td - 8.5) + Math.random() * 3; if (v >= bv || ++tries > 6) continue; if (!H0().sees(V(q[0], f + 0.8, q[2]), tgt.eye)) continue; const T = timeTo(dx, f - p.y, dz); if (!arcFree(e, q[0], f, q[2], T)) continue; best = { x: q[0], y: f, z: q[2], T }; bv = v;
    }
    return best;
  }
  // and back down, where the floor can be walked: near him it is after first, then wider and wider about it
  function findDown(e, c, tgt) {
    const p = e.pos; c.look = (c.look || 0) + 1; const R = Math.min(14, 3 + c.look * 1.2); for (let i = 0; i < 12; i++) {
      const a = (i < 6 && tgt ? Math.atan2(tgt.pos.x - p.x, tgt.pos.z - p.z) + RN(-0.9, 0.9) : RN(0, TAU)), d = RN(1.6, R), x = p.x + sin(a) * d, z = p.z + cos(a) * d, f = stand(e, x, z, p.y + 0.5); if (f === null || p.y - f < 0.5 && Math.abs(f - c.y0) > 0.6 || !open(x, z, f)) continue;
      const T = timeTo(x - p.x, f - p.y, z - p.z) + 0.15 + 0.2 * (i % 3); if (arcFree(e, x, f, z, T) || c.look > 14) return { x, y: f, z, T };
    }
    return null;
  }
  const jump = (e, c, q, to) => { const dx = q.x - e.pos.x, dz = q.z - e.pos.z, l = Math.hypot(dx, dz) || 1e-3; c.j = { x: dx / l, z: dz / l, v: l / q.T, T: q.T, t: 0, q, to }; c.hp = e.hp; e.yaw = Math.atan2(dx, dz); e.vel.set(0, 0, 0); e.leapUp((q.y - e.pos.y + 11 * q.T * q.T) / q.T, V(q.x, q.y, q.z), q.T); e.atkCd = Math.max(e.atkCd, q.T + 0.35); MV.sound('toadJump', e.centerPos()); };
  const move0 = EP.decideMove, phys0 = EP.physics, HOLD = { x: 0, z: 0 };
  EP.decideMove = function (tgt, toT, d, dt) {
    if (this.def.shr !== 'toad' || this.boss) return move0.call(this, tgt, toT, d, dt); const c = toadOf(this), st = this.st || {}; c.tgt = tgt;
    if (c.j) return HOLD; if (this._deep || st.root > 0 || st.fear > 0 || st.stun > 0) return c.s === 'up' ? HOLD : move0.call(this, tgt, toT, d, dt);
    if (c.s === 'floor') { c.cd -= dt; if (c.cd <= 0 && this.grounded && this.hasLOS && d > 2.5 && d < 14) { c.cd = 1.2; const q = findUp(this, c, tgt); if (q) { c.y0 = this.pos.y; c.n = 0; jump(this, c, q, 'up'); return HOLD; } } return move0.call(this, tgt, toT, d, dt); }
    // up there it sits, turned to him; a while, or hurt, or he gone from sight: on to the next, or down
    c.t += dt; this.yaw += U.wrapAngle(Math.atan2(toT.x, toT.z) - this.yaw) * Math.min(1, dt * 5);
    if (!this.grounded) { c.air = (c.air || 0) + dt; if (c.air > 0.6) { c.s = 'floor'; c.air = 0; c.cd = RN(PC.cd0, PC.cd1); } return HOLD; } c.air = 0;
    if (c.t > PC.stay || !this.hasLOS && c.t > 2.2 || c.hp - this.hp > this.maxHp * 0.22 || d < 1.6) { c.wait = (c.wait || 0) - dt; if (c.wait <= 0) { c.wait = 0.3; const q = c.n < PC.hops && this.hasLOS && Math.random() < 0.6 && findUp(this, c, tgt); if (q) { c.n++; jump(this, c, q, 'up'); return HOLD; } const g = findDown(this, c, tgt); if (g) { c.look = 0; jump(this, c, g, 'floor'); } } }
    return HOLD;
  };
  EP.physics = function (dt, mx, mz, speed) {
    if (this.def.shr !== 'toad' || this.boss) return phys0.call(this, dt, mx, mz, speed); const c = toadOf(this), j = c.j;
    if (j) {
      // in the air it is carried over by no more than what the leap asked for; held or thrown, it comes down where it may
      j.t += dt; const S = this.st || {}; if (this.kbT > 0 || S.frozen > 0) j.off = true; const r = phys0.call(this, dt, j.off ? 0 : j.x, j.off ? 0 : j.z, j.t < j.T ? j.v : 0);
      if (j.t > 0.12 && this.grounded || j.t > j.T + 1.5) { c.j = null; c.t = 0; c.hp = this.hp; c.look = 0; const up = this.pos.y - c.y0 > PC.up0 * 0.7; c.s = up ? 'up' : 'floor'; if (!up) c.cd = RN(PC.cd0, PC.cd1); this.atkCd = Math.min(this.atkCd, up ? 0.25 : 0.7); }
      return r;
    }
    if (c.s === 'up') return phys0.call(this, dt, 0, 0, 0);
    if (!this.attackState && this.grounded && !this._deep && speed > 0 && (mx || mz)) { c.hT += dt; if (c.hT > HP.go + HP.rest) c.hT = 0; const k = (HP.go + HP.rest) / HP.go; speed *= c.hT < HP.go ? k * 1.15 * (0.7 + 0.45 * sin(PI * c.hT / HP.go)) / 0.986 * 0.9 : 0; } else if (!this.attackState) c.hT = HP.go * 0.99;
    return phys0.call(this, dt, mx, mz, speed);
  };

  // ---------------------------------------------------------------- how they sound (made here of audio.js's pieces)
  const mk = (pos, dur, vol, fn, wet) => { if (G.sfx && G.sfx.make) G.sfx.make(pos, dur, vol, fn, wet); };
  const thump = (k, t, g, f) => { k.nz({ t, buf: 'brown', f: [['lowpass', f || 320]], g, a: 0.002, d: 0.14 }); k.tn({ t, type: 'sine', f0: 96, f1: 46, fd: 0.1, g: g * 0.5, a: 0.002, d: 0.14 }); };
  const swish = (k, t, d, g, f) => k.nz({ t, buf: 'pink', f: [['bandpass', f * 0.6, 1.1, f * 1.7, d * 0.5]], g, a: d * 0.45, d: d * 0.55 });
  const wet = (k, t, g, f) => { k.nz({ t, buf: 'pink', f: [['bandpass', k.vr(f, 0.2), 4, f * 0.5, 0.06]], g, a: 0.003, d: 0.06 }); k.tn({ t, type: 'sine', f0: k.vr(f * 0.5, 0.15), f1: f * 0.2, fd: 0.06, g: g * 0.4, a: 0.003, d: 0.07 }); };
  // breath through many small holes; what is soft giving way; a toad's voice: pulses under a low tone
  const breath = (k, t, d, g, f) => { k.nz({ t, buf: 'pink', f: [['bandpass', f, 1.4, f * 1.5, d * 0.5], ['lowpass', 5200]], g, a: d * 0.35, d: d * 0.65 }); k.nz({ t, f: [['bandpass', f * 3.1, 6]], g: g * 0.25, a: d * 0.4, d: d * 0.6 }); };
  const croak = (k, t, d, g, f) => { const n = Math.round(d * 34); for (let i = 0; i < n; i++) { const u = i / n, q = t + d * u; k.tn({ t: q, type: 'sawtooth', lp: f * 7, f0: f * (1 + 0.15 * u), f1: f * 0.8, fd: 0.02, g: g * 0.5 * sin(PI * (0.1 + 0.85 * u)), a: 0.002, d: 0.022 }); k.nz({ t: q, buf: 'brown', f: [['bandpass', f * 5, 4]], g: g * 0.5 * sin(PI * (0.1 + 0.85 * u)), a: 0.002, d: 0.02 }); } };
  const puffS = (k, t, g) => { k.nz({ t, buf: 'pink', f: [['lowpass', 1900, 1, 500, 0.3]], g, a: 0.004, d: 0.34 }); k.tn({ t, type: 'sine', f0: 150, f1: 60, fd: 0.09, g: g * 0.5, a: 0.002, d: 0.1 }); };
  const SND = {
    man(pos, v) { mk(pos, 1, 0.42 * v, (k) => { breath(k, k.t, k.vr(0.7, 0.2), 0.7, k.vr(620, 0.15)); wet(k, k.t + 0.2, 0.25, 700); }); },
    step(pos, v) { mk(pos, 0.25, 0.26 * v, (k) => { thump(k, k.t, 0.6, 260); wet(k, k.t + 0.02, 0.3, k.vr(900, 0.2)); }); },
    manDies(pos) { mk(pos, 1.3, 0.75, (k) => { breath(k, k.t, 0.9, 1, 420); for (let i = 0; i < 5; i++) wet(k, k.t + i * 0.06, 0.5, k.vr(800, 0.3)); }); },
    lies(pos) { mk(pos, 0.7, 0.7, (k) => { thump(k, k.t, 0.9, 380); puffS(k, k.t + 0.03, 0.7); }); },
    toad(pos, v) { mk(pos, 0.8, 0.5 * v, (k) => croak(k, k.t, k.vr(0.42, 0.2), 0.9, k.vr(92, 0.08))); },
    land(pos, v) { mk(pos, 0.4, 0.5 * v, (k) => { thump(k, k.t, 0.9, 420); wet(k, k.t + 0.01, 0.55, k.vr(620, 0.2)); }); },
    toadDies(pos) { mk(pos, 1.2, 0.8, (k) => { croak(k, k.t, 0.26, 1, 120); croak(k, k.t + 0.3, 0.5, 0.6, 68); wet(k, k.t + 0.05, 0.7, 500); }); },
  };
  if (G.sfx && G.sfx.monster) {
    const mon0 = G.sfx.monster, die0 = G.sfx.monsterDie;
    G.sfx.monster = function (pos, kind, pitch, vol) { if (kind === 'shman') return SND.man(pos, vol || 1); if (kind === 'shtoad') return SND.toad(pos, vol || 1); return mon0.apply(this, arguments); };
    G.sfx.monsterDie = function (pos, kind) { if (kind === 'shman') return SND.manDies(pos); if (kind === 'shtoad') return SND.toadDies(pos); return die0.apply(this, arguments); };
  }

  // ---------------------------------------------------------------- what comes off them, on every screen
  // a spore: a grain of light going its slow way
  const mote = (x, y, z, vx, vy, vz, T, r, k, c) => FX().add.spawn(x, y, z, vx, vy, vz, T, r, r * 0.3, (c ? c[0] : 0.5) * k, (c ? c[1] : 0.95) * k, (c ? c[2] : 0.22) * k, 1, -0.05, 1.1);
  const CY = [0.15, 0.85, 0.8], AM = [1, 0.5, 0.12];
  const burst = (p, n, v, r, k, c) => { for (let i = 0; i < n; i++) { const a = RN(0, TAU), h = RN(-0.2, 1), q = v * RN(0.3, 1), f = Math.sqrt(Math.max(0, 1 - h * h)); mote(p.x, p.y, p.z, sin(a) * f * q, h * q, cos(a) * f * q, RN(0.5, 1.3), RN(0.03, r), k, c); } };
  const mist = (p, n, r, a) => { for (let i = 0; i < n; i++) { const A = RN(0, TAU), q = Math.sqrt(Math.random()) * r; FX().norm.spawn(p.x + sin(A) * q, p.y + RN(0.05, 0.5), p.z + cos(A) * q, sin(A) * 0.25, RN(0.05, 0.25), cos(A) * 0.25, RN(0.9, 1.6), 0.5, 1.1, 0.16, 0.26, 0.07, a, 0, 1.2); } };
  const AMB = {
    man(e, dt, near) { const b = e.model.shr; b.stp = (b.stp || 0) + b.v * dt; if (b.stp > 0.85) { b.stp = 0; if (camD(e.pos) < 20) SND.step(e.pos, 1); } if (near && Math.random() < dt * (3 + 9 * b.hurt)) { const c = e.centerPos(); mote(c.x + RN(-0.35, 0.35), c.y + RN(0, 0.9), c.z + RN(-0.35, 0.35), RN(-0.12, 0.12), RN(-0.15, 0.1), RN(-0.12, 0.12), RN(1, 2), RN(0.018, 0.035), 0.8); } },
    toad(e, dt, near) { const b = e.model.shr, air = Math.abs(b.vy) > 2; if (b.air && !air && camD(e.pos) < 28) { SND.land(e.pos, b.fast ? 1 : 0.6); if (near) { FX().dust(_a.copy(e.pos).setY(e.pos.y + 0.05), V(0, 0.2, 0), 0x3a4440, 4); burst(_a, 5, 1.1, 0.045, 0.6, CY); } } b.air = air; b.fast = b.vy < -5; b.hp0 = (b.hp0 || 0) + (b.rv > 1.5 ? dt : 0); if (b.hp0 > HP.go) { b.hp0 = 0; if (camD(e.pos) < 18) SND.land(e.pos, 0.4); } },
  };
  const DFX = {
    man(e, T0, T) { if (camD(e.pos) > 45) return; if (T0 <= 0) burst(e.centerPos(), 16, 1.6, 0.07, 1); if (T0 < 0.92 && T >= 0.92) { const f = V(sin(e.yaw), 0, cos(e.yaw)); SND.lies(e.pos.clone()); for (let i = 0; i < 3; i++) { const p = e.pos.clone().addScaledVector(f, i * 0.6); p.y += 0.12; burst(p, 6, 1.2, 0.06, 0.9); mist(p, 2, 0.3, 0.25); } } },
    toad(e, T0, T) { if (camD(e.pos) > 45) return; if (T0 <= 0) burst(e.centerPos(), 12, 1.8, 0.06, 0.9, CY); if (T0 < 0.58 && T >= 0.58) { SND.land(e.pos.clone(), 1.1); FX().dust(_a.copy(e.pos).setY(e.pos.y + 0.05), V(0, 0.2, 0), 0x3a4440, 5); } },
  };
  const an0 = EP.animate, ud0 = EP.updateDeath;
  EP.animate = function (dt) {
    const b = this.model && this.model.shr, k = this.def.shr; if (!b || !k) return an0.call(this, dt);
    feed(this, b, dt); const r = an0.call(this, dt); if (dt > 0 && this.alive && !this.dying && this.state !== 'spawn') { const d = camD(this.pos); if (d < 45) AMB[k](this, dt, d < 26); } return r;
  };
  EP.updateDeath = function (dt) { const T0 = this.deathT, r = ud0.call(this, dt), f = this.model && this.model.shr && DFX[this.def.shr]; if (f && !this.removed) f(this, T0, this.deathT); return r; };

  // ---------------------------------------------------------------- what it lets go as it falls: a cloud of spores. For a second it only spreads, and hurts none; then it is as far as its rim shows
  const CD = { r: 3, T: 5, wait: 1, dps: 0.45 };
  const C0 = G.combat, die0 = EP.die;
  EP.die = function (info) {
    const was = this.alive, r = die0.apply(this, arguments); if (was && !this.alive && this.def.shr === 'man' && !this.ally && !(info && info.src === 'clear')) { const p = this.pos.clone(), f = w0() && w0().floorBelow ? w0().floorBelow(p.x, p.y + 0.5, p.z) : p.y; if (f > -50 && p.y - f < 6) { p.y = f; const z = C0.zone(p, CD.r, CD.T + CD.wait, 'sporecloud', this.dmg * CD.dps, { enemy: true, tick: CD.wait, blW: this.def.id, blA: '胞子の雲' }); if (z) z.elem = 'poison'; } }
    return r;
  };
  if (G.vfx && G.vfx.zoneTick) {
    const zt0 = G.vfx.zoneTick;
    G.vfx.zoneTick = function (z, dt) {
      if (z.kind !== 'sporecloud') return zt0.apply(this, arguments);
      const t = z.t || 0, R = z.r * sm(c01(t / CD.wait)) || 0.1, out = c01((z.dur - t) / 0.7), p = z.pos, near = camD(p) < 45; if (!near || !(dt > 0)) return; const live = t >= CD.wait;
      // the rim of it, low on the ground: grains of light set round it; within, haze and grains going up
      z.rq = (z.rq || 0) + dt * (live ? 46 : 30) * out; while (z.rq > 1) { z.rq--; const a = RN(0, TAU), q = R * RN(0.96, 1); mote(p.x + sin(a) * q, p.y + RN(0.04, 0.22), p.z + cos(a) * q, cos(a) * 0.25, RN(0, 0.12), -sin(a) * 0.25, RN(0.5, 0.9), RN(0.05, 0.085), live ? 1.15 : 0.6); }
      z.mq = (z.mq || 0) + dt * 15 * out; while (z.mq > 1) { z.mq--; const a = RN(0, TAU), q = R * 0.86 * Math.sqrt(Math.random()); FX().norm.spawn(p.x + sin(a) * q, p.y + RN(0.1, 1.1), p.z + cos(a) * q, RN(-0.15, 0.15), RN(0.02, 0.2), RN(-0.15, 0.15), RN(1, 1.6), 0.55, 1, 0.2, 0.32, 0.08, live ? 0.2 : 0.11, 0, 0.6); if (live) mote(p.x + cos(a) * q, p.y + RN(0.1, 1.5), p.z + sin(a) * q, RN(-0.1, 0.1), RN(0.05, 0.3), RN(-0.1, 0.1), RN(0.8, 1.5), RN(0.025, 0.05), 0.9); }
      if (live && !z.snd) { z.snd = true; mk(p.clone(), 0.8, 0.45, (k) => breath(k, k.t, 0.6, 0.9, 520)); }
    };
  }

  // ================================================================ their blows (foemoves.js)
  const H = MV.H, WARN = 0xff6040, strike = (id) => (e, J, q) => { const f = e.model.strike; if (f) f(id, { w: q.w, k: q.ph ? q.k : -1 }); };
  const lvl = (toT, h) => Math.abs(toT.y) < h, dirTo = (toT) => H.flat(toT.x, toT.z), SZ = (e) => e.model.scale || 1, yawTo = (e, A) => { e.yaw += U.wrapAngle(A.yaw - e.yaw) * 0.3; };
  // is t (from its feet to its head) within r of the line a-b? how far along (0..1), or -1
  const caught = (t, a, b, r) => { const P0 = t.pos, hh = t.height || Math.max(0.5, (t.eye ? t.eye.y - P0.y : 1.6) + 0.12), dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L2 = dx * dx + dz * dz; let k = L2 > 1e-6 ? c01(((P0.x - a.x) * dx + (P0.z - a.z) * dz) / L2) : 0; const R = r + (t.radius || 0.35), y = a.y + dy * k, px = a.x + dx * k - P0.x, pz = a.z + dz * k - P0.z, ey = y < P0.y ? P0.y - y : y > P0.y + hh ? y - P0.y - hh : 0; if (px * px + pz * pz + ey * ey < R * R) return k; for (k = 0; k <= 1.001; k += 0.1) { const qx = a.x + dx * k - P0.x, qy = a.y + dy * k, qz = a.z + dz * k - P0.z, e = qy < P0.y ? P0.y - qy : qy > P0.y + hh ? qy - P0.y - hh : 0; if (qx * qx + qz * qz + e * e < R * R) return k; } return -1; };

  // ------------------------------------------------ 胞子に呑まれた者
  // rake: one long arm far back, then across
  const RK = { r: 2, half: 1, wind: 0.7 };
  MV.S.shWind = (pos) => mk(pos, 0.8, 0.55, (k) => { breath(k, k.t, 0.6, 0.9, 520); wet(k, k.t + 0.15, 0.3, 700); });
  MV.S.shRake = (pos) => mk(pos, 0.45, 0.8, (k) => { swish(k, k.t, 0.22, 1, 900); swish(k, k.t + 0.03, 0.18, 0.5, 2600); });
  const rake = {
    id: 'rake', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < RK.r - 0.2 && lvl(toT, 1.7) ? RK.wind : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); H.fan(A, A.p, A.yaw, RK.r, RK.half, A.wind, WARN); MV.sound('shWind', e.centerPos()); },
    update(e, A, dt, tgt) {
      yawTo(e, A); if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.sound('shRake', e.centerPos()); }
      if (A.s > 0.04 && A.s < 0.2) MV.each(tgt, (t) => { if (H.inFan(t, A.p, A.yaw, RK.r, RK.half, 1.8) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1, { src: 'melee', dir: H.turn(A.f, -0.7), knock: 4, up: 1, shake: 0.3 }); });
      if (A.s > 0.8) MV.end(e); return MV.STAND;
    },
    pose: strike('rake'),
    fx(e, q) { if (q.ph && q.k < 0.22) { const a = e.yaw - lerp(-1.3, 1.1, q.k / 0.22), r = RN(1.1, 1.9); for (let i = 0; i < 2; i++) mote(e.pos.x + sin(a) * r, e.pos.y + lerp(1.7, 0.7, q.k / 0.22), e.pos.z + cos(a) * r, cos(a) * 0.6, -0.2, -sin(a) * 0.6, 0.5, 0.05, 1); } },
  };
  // puff: the ball off its own nape, lobbed on to a ring on the ground; at one in the air, straight at him, and it bursts there
  const PF = { r: 1.9, air: 1.7, wind: 0.9, out: 0.07, k: 0.8 };
  if (MV.shotShape) MV.shotShape('shpuff', () => [{ g: new THREE.IcosahedronGeometry(0.088, 2), m: 'acid' }, { g: new THREE.IcosahedronGeometry(0.06, 1), m: 'acidB' }]);
  const hand = (e) => { const f = H.ahead(e), z = SZ(e); return V(e.pos.x + f.x * 0.35 - f.z * 0.2, e.pos.y + 1.85 * z, e.pos.z + f.z * 0.35 + f.x * 0.2); };
  const balls = []; const ball = () => { let o = balls.find((q) => !q.userData.on); if (!o && C0.shotModel && balls.length < 16) { o = C0.shotModel('shpuff'); if (o) balls.push(o); } return o; };
  MV.V.shFly = (a, v, T) => { const o = ball(); if (!o) return; const n = (o.userData.n = (o.userData.n || 0) + 1); o.userData.on = true; o.visible = true; o.position.copy(a); G.scene.add(o); let t = 0, pd = 0; MV.goOn(T + 0.1, (dt) => { if (o.userData.n !== n || !o.userData.on) return; t += dt; if (t >= T) { o.userData.on = false; o.visible = false; if (o.parent) o.parent.remove(o); return; } o.position.set(a.x + v.x * t, a.y + v.y * t - 0.5 * PG * t * t, a.z + v.z * t); o.rotation.x = t * 6; o.rotation.z = t * 3; pd += dt * 40; while (pd > 1) { pd--; const q = o.position; mote(q.x + RN(-0.06, 0.06), q.y + RN(-0.06, 0.06), q.z + RN(-0.06, 0.06), RN(-0.2, 0.2), RN(-0.2, 0.2), RN(-0.2, 0.2), RN(0.3, 0.7), 0.06, 1); } }); };
  MV.S.shPick = (pos) => mk(pos, 0.9, 0.6, (k) => { breath(k, k.t, 0.5, 0.6, 480); for (let i = 0; i < 4; i++) wet(k, k.t + 0.36 + i * 0.05, 0.6, k.vr(900, 0.25)); });
  MV.S.shThrow = (pos) => mk(pos, 0.4, 0.65, (k) => swish(k, k.t, 0.24, 1, 720));
  MV.S.shBurst = (pos) => mk(pos, 0.8, 0.9, (k) => { puffS(k, k.t, 1.1); for (let i = 0; i < 4; i++) wet(k, k.t + 0.02 * i, 0.3, k.vr(1100, 0.3)); });
  MV.V.shBurst = (c, r, air) => { burst(c, 30, r * 2.1, 0.09, 1.2); mist(air ? c : _a.copy(c), 6, r * 0.6, 0.3); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; if (air) mote(c.x + sin(a) * r * 0.9, c.y, c.z + cos(a) * r * 0.9, sin(a) * 0.4, 0, cos(a) * 0.4, 0.45, 0.07, 1); else mote(c.x + sin(a) * r * 0.9, c.y + 0.1, c.z + cos(a) * r * 0.9, sin(a) * 0.4, 0.3, cos(a) * 0.4, 0.5, 0.07, 1); } };
  // the mark of one thrown at him in the air: grains on a ball about where it will burst
  MV.V.shAirMark = (c, r, T) => { let t = 0; MV.goOn(T, (dt) => { t += dt; const n = dt * 90; for (let i = 0; i < n || Math.random() < n - i; i++) { const a = RN(0, TAU), h = RN(-1, 1), f = Math.sqrt(1 - h * h), q = r * lerp(1, 0.94, t / T); mote(c.x + sin(a) * f * q, c.y + h * q, c.z + cos(a) * f * q, 0, 0, 0, 0.28, 0.065, 1, [1, 0.35, 0.16]); if (i > 8) break; } }); };
  const flight = (from, to) => { const d = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z); return cl(0.3 + d * 0.05, 0.45, 1.05); };
  // along the way it is to fly: the first thing it meets ends it there
  const PG = 11, along = (from, to, T) => { const w = w0(), v = V((to.x - from.x) / T, (to.y - from.y) / T + 0.5 * PG * T, (to.z - from.z) / T), n = 12, a = from.clone(), b = V(), d = V(); for (let i = 1; i <= n; i++) { const t = T * i / n; b.set(from.x + v.x * t, from.y + v.y * t - 0.5 * PG * t * t, from.z + v.z * t); d.subVectors(b, a); const l = d.length(); if (l > 1e-4 && i < n + 1) { const h = w.raycast(a, d.multiplyScalar(1 / l), l - (i === n ? 0.12 : 0)); if (h) { const q = a.clone().addScaledVector(d, Math.max(0, h.t - 0.12)); return { v, T: T * (i - 1 + h.t / l) / n, at: q, hit: true }; } } a.copy(b); } return { v, T, at: to.clone(), hit: false }; };
  const puff = {
    id: 'puff', k: 'n', away: (A) => !!A.gone,
    can: (e, t, toT, d) => (d > 3.4 && d < 15 && H.sees(hand(e), t.eye) ? PF.wind : null),
    begin(e, A, t) { A.aim = t.pos.clone(); MV.sound('shPick', e.centerPos()); },
    update(e, A, dt, tgt) {
      const w = w0();
      // where it is to burst is settled, and shown, a while before it leaves the hand
      if (!A.at && A.t > A.wind - 0.34) {
        const t = tgt, vx = t.isPlayer && G.player.vel ? G.player.vel.x : 0, vz = t.isPlayer && G.player.vel ? G.player.vel.z : 0, from = hand(e), f = w.floorBelow(t.pos.x, t.pos.y + 0.3, t.pos.z); A.air = !(f > -50) || t.pos.y - f > 2.3; const to = A.air ? V(t.pos.x, t.pos.y + 0.9, t.pos.z) : V(t.pos.x, f + 0.06, t.pos.z), T0 = flight(from, to); const lx = cl(vx * 0.3, -1.6, 1.6), lz = cl(vz * 0.3, -1.6, 1.6);
        if (A.air) { to.x += lx; to.z += lz; } else { const g = w.floorBelow(to.x + lx, to.y + 0.6, to.z + lz); if (Math.abs(g - to.y) < 0.7) { to.x += lx; to.z += lz; to.y = g + 0.06; } }
        const q = along(from, to, T0); A.from = from; A.go = q; A.at = q.at; A.b0 = A.wind + PF.out + q.T; if (q.hit && !A.air) { const g = w.floorBelow(A.at.x, A.at.y + 0.2, A.at.z); A.low = g > -50 && A.at.y - g < 1.2; if (A.low) A.at.y = g + 0.06; else A.air = true; }
        if (A.air) MV.show('shAirMark', A.at.clone(), PF.air, A.b0 - A.t); else H.ring(A, A.at, PF.r, A.b0 - A.t, WARN); A.yaw = Math.atan2(A.at.x - e.pos.x, A.at.z - e.pos.z);
      }
      if (A.at) { A.lockYaw = true; yawTo(e, A); } if (!A.on) return MV.STAND;
      if (!A.gone && A.s >= PF.out && A.at) { A.gone = true; MV.show('shFly', A.from.clone(), A.go.v.clone(), A.go.T); MV.sound('shThrow', A.from); }
      // (one thrown at the ground: whoever it comes down by on its way)
      if (A.at && !A.air && A.gone && !A.pop) { const u = A.s - PF.out, v = A.go.v, y = A.from.y + v.y * u - 0.5 * PG * u * u; if (u < A.go.T && v.y < PG * u) E.downOn(e, tgt, A, V(A.from.x + v.x * u, A.at.y, A.from.z + v.z * u), 0.55, y, { up: 1.6, arc: true, each: MV.each }, (t) => H.hit(e, t, PF.k, { src: 'ranged', from: V(t.pos.x, y, t.pos.z), knock: 2, shake: 0.25 })); }
      if (A.at && !A.pop && A.s >= PF.out + A.go.T) { A.pop = A.s; const R = A.air ? PF.air : PF.r; MV.show('shBurst', A.at.clone(), R, !!A.air); MV.sound('shBurst', A.at.clone()); const c = A.at; MV.each(tgt, (t) => { const hh = (t.height || 1.7) * 0.5, m = _b.set(t.pos.x, t.pos.y + hh, t.pos.z); const inn = A.air ? Math.hypot(t.pos.x - c.x, Math.max(0, Math.abs(m.y - c.y) - hh), t.pos.z - c.z) < R + (t.radius || 0.35) : H.inRing(t, c, R, 1.6); if (inn && H.sees(V(c.x, c.y + (A.air ? 0 : 0.5), c.z), m) && MV.once(A, t)) H.hit(e, t, PF.k, { src: 'ranged', from: c, knock: 2, shake: 0.25 }); }); }
      if (A.pop ? A.s > A.pop + 0.15 : A.s > 2.5) MV.end(e); return MV.STAND;
    },
    pose: strike('puff'),
  };
  // run: both hands into the ground, and its threads run out along it, lit, with small mushrooms where they have been
  const RU = { w: 1.1, L: 9.5, v: 15, wind: 1, k: 0.95 };
  MV.S.shPlunge = (pos) => mk(pos, 0.6, 0.8, (k) => { thump(k, k.t, 1, 360); for (let i = 0; i < 6; i++) wet(k, k.t + 0.03 * i, 0.5, k.vr(760, 0.3)); });
  MV.S.shRun = (pos) => mk(pos, 0.9, 0.8, (k) => { for (let i = 0; i < 16; i++) { const q = k.t + i * 0.038; k.nz({ t: q, f: [['bandpass', k.vr(1700, 0.35), 5]], g: 0.7 * (1 - i / 22), a: 0.001, d: 0.02 }); wet(k, q, 0.35 * (1 - i / 22), k.vr(620, 0.3)); } });
  const pool = []; let Gr = null;
  // (what grows along the line: one shape for a tuft, its light in one stuff of its own each)
  // (one of them: a dark domed cap with pale spots and a lit rim, its light in the gills under it, a streaked stem)
  const sprout = (x0, z0, h, lx, lz, sd) => {
    const R = h * 0.42, H = h * 0.74, D = h * 0.34, rim = (a) => R * (1 + 0.06 * sin(a * 3 + sd) + 0.03 * sin(a * 7 + sd * 2)), at = (o, x, y, z) => { const k = y / h; o[0] = x0 + x + lx * h * k * k; o[1] = y; o[2] = z0 + z + lz * h * k * k; };
    const q = (x, y, z) => { const k = y / h; return Math.hypot(x - x0 - lx * h * k * k, z - z0 - lz * h * k * k) / R; };
    const cap = surf((u, v, o) => { const a = u * TAU, t = Math.max(0.001, v) * PI * 0.53; at(o, sin(a) * sin(t) * rim(a), H + D * cos(t), cos(a) * sin(t) * rim(a)); }, 22, 9, (x, y, z, nx, ny, nz, o) => { const e = q(x, y, z), sp = c01((vn(x / h * 11 + sd, y / h * 11, z / h * 11) - 0.6) * 9); grey(0.07 + 0.16 * e * e + 0.1 * vn(x / h * 24, y / h * 24, z / h * 24 + sd) + 0.42 * sp * (1 - 0.5 * e) + 0.6 * c01((e - 0.9) * 9), o); }, false, true);
    const gill = surf((u, v, o) => { const a = u * TAU, r = rim(a) * lerp(1, 0.14, v); at(o, sin(a) * r, H - D * 0.09 + D * 0.3 * sin(v * PI * 0.5), cos(a) * r); }, 44, 3, (x, y, z, nx, ny, nz, o) => { const k = y / h, a = Math.atan2(x - x0 - lx * h * k * k, z - z0 - lz * h * k * k); grey((0.45 + 0.55 * c01(0.5 + 0.9 * sin(a * 22))) * lerp(1, 0.72, c01(q(x, y, z))), o); }, false, true);
    const stem = surf((u, v, o) => { const a = u * TAU, r = h * (0.062 - 0.022 * v + 0.02 * Math.pow(1 - v, 6)); at(o, sin(a) * r, H * 1.05 * v, cos(a) * r); }, 9, 6, (x, y, z, nx, ny, nz, o) => grey((0.1 + 0.5 * Math.pow(c01(y / H), 2)) * (0.6 + 0.6 * vn(x / h * 40, y / h * 5, z / h * 40 + sd)), o), false, true);
    return [cap, gill, stem];
  };
  const tuft = () => { if (!Gr) { const L = []; for (let i = 0; i < 4; i++) { const a = i * 1.9, r = i ? 0.17 : 0; L.push(...sprout(sin(a) * r, cos(a) * r, i ? 0.17 + 0.1 * hsh(i + 3) : 0.38, sin(a) * 0.3, cos(a) * 0.3, i * 5 + 2)); } Gr = cmerge(L); } let o = pool.find((q) => !q.on); if (!o) { if (pool.length > 90) return null; const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true }); m.color.setHex(LIME); o = { m, g: new THREE.Mesh(Gr, m), on: false }; o.g.visible = false; pool.push(o); } return o; };
  MV.V.shRun = (a, yaw, L) => {
    const f = V(sin(yaw), 0, cos(yaw)), n = Math.ceil(L / 0.42), S = []; for (let i = 0; i < n; i++) { const o = tuft(); if (!o) break; o.on = true; const s = Math.min(L, 0.25 + i * 0.42), x = RN(-0.3, 0.3), p = V(a.x + f.x * s + f.z * x, a.y, a.z + f.z * s - f.x * x), y = w0().floorBelow(p.x, p.y + 0.7, p.z); if (Math.abs(y - a.y) < 0.75) p.y = y; o.g.position.copy(p); o.g.rotation.y = RN(0, TAU); o.at = s / RU.v; o.s = RN(0.8, 1.25); G.scene.add(o.g); S.push(o); }
    let t = 0, pd = 0; const T = L / RU.v + 1.3, off = () => { for (const o of S) { o.on = false; o.g.visible = false; if (o.g.parent) o.g.parent.remove(o.g); } };
    MV.goOn(T, (dt) => { t += dt; if (t >= T - 0.04) return off(); for (const o of S) { const q = t - o.at; o.g.visible = q > 0; if (q > 0) { const k = q < 0.1 ? q / 0.1 * 1.15 : q < 0.2 ? 1.15 - (q - 0.1) * 1.5 : 1, e = c01((T - 0.1 - t) / 0.5); o.g.scale.set(o.s * (0.5 + 0.5 * k), o.s * k * (0.3 + 0.7 * e), o.s * (0.5 + 0.5 * k)); o.m.color.setHex(LIME).multiplyScalar(q < 0.15 ? 2 : 0.35 + 0.75 * e * Math.exp(-q * 1.2)); o.m.opacity = e; } } const s = t * RU.v; if (s < L) { pd += dt * 130; while (pd > 1) { pd--; const q = s - RN(0, 0.8), x = RN(-0.5, 0.5); mote(a.x + f.x * q + f.z * x, a.y + RN(0.02, 0.3), a.z + f.z * q - f.x * x, 0, RN(0.3, 1.2), 0, RN(0.3, 0.6), 0.06, 1.1); } } });
  };
  // how far it can run: over floor no step higher or lower than a stair, up to a wall, never over an edge
  const runLen = (p, f) => { const w = w0(); let y = p.y, L = 0; for (let s = 0.4; s <= RU.L + 1e-6; s += 0.4) { const x = p.x + f.x * s, z = p.z + f.z * s, g = w.floorBelow(x, y + 0.55, z); if (!(Math.abs(g - y) < 0.5) || !w.boxFree(x - 0.14, Math.max(g, y) + 0.5, z - 0.14, x + 0.14, Math.max(g, y) + 1, z + 0.14)) break; y = g; L = s; } return L; };
  const run = {
    id: 'run', k: 'b', away: (A) => !!A.gone, lockYaw: true,
    can(e, t, toT, d) { if (!(d > 2 && d < RU.L - 0.8 && lvl(toT, 1.2)) || !e.grounded) return null; const p = H.onFloor(e.pos), f = dirTo(toT); return runLen(p, f) >= d - 0.5 ? RU.wind : null; },
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); A.L = Math.max(0.8, runLen(A.p, A.f)); A.q = A.p.clone().addScaledVector(A.f, A.L); const g = w0().floorBelow(A.q.x, A.q.y + 1.5, A.q.z); if (Math.abs(g - A.q.y) < 1.6) A.q.y = g; H.lane(A, A.p, A.q, RU.w, A.wind, WARN); MV.sound('shWind', e.centerPos()); },
    update(e, A, dt, tgt) {
      yawTo(e, A); if (!A.on) { if (!A.dug && A.t > A.wind * 0.6) { A.dug = true; MV.sound('shPlunge', A.p.clone()); } return MV.STAND; } if (!A.gone) { A.gone = true; A.s0 = 0; const L = Math.max(0.8, Math.min(A.L, runLen(A.p, A.f))); if (L < A.L) { A.q = A.p.clone().lerp(A.q, L / A.L); A.L = L; } MV.show('shRun', A.p.clone(), A.yaw, A.L); MV.sound('shRun', A.p.clone().addScaledVector(A.f, 2)); }
      const s1 = Math.min(A.L, A.s * RU.v), s0 = A.s0; A.s0 = s1;
      if (s0 < A.L) { const k0 = Math.max(0, s0 - 0.35) / A.L, a = A.p.clone().lerp(A.q, k0), b = A.p.clone().lerp(A.q, s1 / A.L); MV.each(tgt, (t) => { const y = a.y + (b.y - a.y) * 0.5; if (t.pos.y - y > 0.55 || y - t.pos.y > 0.9) return; if (H.inLane(t, a, b, RU.w / 2, 1) && H.sees(V(A.p.x, A.p.y + 0.75, A.p.z), V(t.pos.x, t.pos.y + 0.75, t.pos.z)) && MV.once(A, t)) H.hit(e, t, RU.k, { src: 'ranged', dir: A.f, knock: 2, up: 2, shake: 0.3 }); }); }
      if (A.s > Math.max(0.95, A.L / RU.v + 0.1)) MV.end(e); return MV.STAND;
    },
    pose: strike('run'),
    fx(e, q) { if (!q.ph && q.w > 0.6 && Math.random() < q.dt * 50) { const f = H.ahead(e), a = RN(0, TAU); mote(e.pos.x + f.x * 0.6 + sin(a) * 0.35, e.pos.y + 0.05, e.pos.z + f.z * 0.6 + cos(a) * 0.35, 0, RN(0.3, 0.9), 0, 0.5, 0.05, 1); } },
  };
  MV.set('ff_sporeman', [rake, puff, run]);
  MV.CLOSE.ff_sporeman = [(e) => e.radius + 0.9, 99];

  // ------------------------------------------------ 灯り喉の大ガエル
  const calm = (e) => { const c = e._tp; return !c || !c.j; }, gate = (e) => { const f = H.ahead(e), z = SZ(e); return V(e.pos.x + f.x * 0.72 * z, e.pos.y + 0.78 * z, e.pos.z + f.z * 0.72 * z); };
  // tongue: the throat fills and glows; where it is to go is settled and shown, then it is there
  const TG = { L: 11.5, r: 0.2, wind: 0.95, lock: 0.42, fly: 0.1, k: 0.6, T: 0.42, keep: 2.6 };
  MV.S.toadFill = (pos) => mk(pos, 1.1, 0.7, (k) => { croak(k, k.t, 0.85, 0.7, 64); breath(k, k.t + 0.1, 0.7, 0.3, 360); });
  MV.S.toadLick = (pos) => mk(pos, 0.5, 0.9, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 2400, 1.2, 700, 0.12]], g: 1, a: 0.002, d: 0.13 }); wet(k, k.t + 0.02, 0.9, 560); wet(k, k.t + 0.3, 0.6, 420); });
  MV.S.toadStick = (pos) => mk(pos, 0.3, 0.8, (k) => { wet(k, k.t, 1, 420); thump(k, k.t, 0.5, 500); });
  MV.S.toadJump = (pos) => mk(pos, 0.4, 0.55, (k) => { swish(k, k.t, 0.26, 0.9, 520); wet(k, k.t, 0.4, 500); });
  // the line it will take, in the air as it is: grains of light from its mouth to the end
  MV.V.toadLine = (a, b, T) => { let t = 0, n = 0; const L = a.distanceTo(b); MV.goOn(T, (dt) => { t += dt; n += dt * 16 * L; while (n > 1) { n--; const k = Math.random(); mote(lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k), RN(-0.04, 0.04), RN(-0.04, 0.04), RN(-0.04, 0.04), 0.22, 0.06, 1, [1, 0.35, 0.14]); } }); };
  const tongue = {
    id: 'tongue', k: 'b', w: 2, away: (A) => !!A.out,
    can: (e, t, toT, d) => { const l = Math.hypot(d, toT.y); return calm(e) && l > 2.6 && l < TG.L - 0.6 && e.grounded && H.sees(gate(e), t.eye) ? TG.wind : null; },
    begin(e, A) { MV.sound('toadFill', e.centerPos()); },
    update(e, A, dt, tgt) {
      if (!A.b && A.t > A.wind - TG.lock) { const t = tgt, y = t.pos.y + Math.min(1.1, (t.height || 1.7) * 0.6), a = gate(e), d = V(t.pos.x - a.x, y - a.y, t.pos.z - a.z).normalize(), h = w0().raycast(a, d, TG.L); A.a = a; A.b = a.clone().addScaledVector(d, h ? Math.max(0.4, h.t - 0.05) : TG.L); A.yaw = Math.atan2(d.x, d.z); MV.show('toadLine', A.a.clone(), A.b.clone(), TG.lock + 0.02); const p = H.onFloor(A.a), q = H.onFloor(A.b); if (p && q && Math.abs(p.y - q.y) < 1.2) H.lane(A, p, q, 0.75, TG.lock, WARN); }
      if (A.b) { A.lockYaw = true; yawTo(e, A); } if (!A.on) return MV.STAND; if (!A.b) { MV.end(e); return MV.STAND; }
      if (!A.out) { A.out = true; A.k0 = 0; A.tip = A.b.clone(); MV.sound('toadLick', A.a.clone()); const tell = (p) => MV.show('toadTongue', [e.pos.x, e.pos.y, e.pos.z], p.clone()); A.tell = tell; tell(A.b); }
      if (A.s < TG.fly + 0.05 && !A.got) { const k1 = c01(A.s / TG.fly), a = A.a.clone().lerp(A.b, Math.max(0, A.k0 - 0.05)), b = A.a.clone().lerp(A.b, Math.max(0.05, k1)); A.k0 = k1; let best = null, bk = 9; MV.each(tgt, (t) => { const k = caught(t, a, b, TG.r); if (k >= 0 && k < bk && H.sees(A.a, V(t.pos.x, t.pos.y + Math.min(1.1, (t.height || 1.7) * 0.6), t.pos.z))) { best = t; bk = k; } });
        // (the first it meets, and no more)
        if (best && MV.once(A, best)) { A.got = best; const c = V(best.pos.x, best.pos.y + 0.9, best.pos.z); A.tell(c); MV.sound('toadStick', c); const dealt = H.hit(e, best, TG.k, { src: 'ranged', dir: A.b.clone().sub(A.a).normalize(), knock: 0, shake: 0.35 }); if (best.isPlayer && dealt > 0) haul(e, best); } }
      if (A.s > 1.05) MV.end(e, A.got ? 0.35 : undefined); return MV.STAND;
    },
    pose: strike('tongue'),
    fx(e, q) { if (q.ph || q.w < 0.2 || Math.random() > q.dt * 30 * q.w) return; const m = gate(e); mote(m.x + RN(-0.25, 0.25), m.y - 0.35 + RN(-0.15, 0.15), m.z + RN(-0.25, 0.25), 0, RN(0.1, 0.4), 0, 0.5, 0.05, 0.9, AM); },
  };
  // drawn in to a little before it: the one who plays here is moved here; another's screen moves its own (dragT goes over to it)
  function haul(e, t) {
    const dx = e.pos.x - t.pos.x, dz = e.pos.z - t.pos.z, l = Math.hypot(dx, dz); if (l < TG.keep + 0.2) return; const v = (l - TG.keep) / TG.T, T = TG.T;
    const P = G.player;
    P.vel.x = dx / l * v; P.vel.z = dz / l * v; P.vel.y = Math.max(cl((e.pos.y - t.pos.y) / T + 3, -2, 9), 2.4); P.dragT = Math.max(P.dragT || 0, T); P.grounded = false;
  }
  MV.V.toadTongue = (at, p) => { let best = null, bd = 9; for (const e of E.list) if (e.def && e.def.shr === 'toad' && e.model && e.model.shr) { const d = Math.hypot(e.pos.x - at[0], e.pos.y - at[1], e.pos.z - at[2]); if (d < bd) { bd = d; best = e; } } if (!best) return; const b = best.model.shr; b.tip.copy(p); if (b.tt > 0.3) b.tt = 0; b.tr = 0.42; };
  // pounce: down low, and on to the ring (its own body is the blow: held or felled on the way, nothing comes of it, and its ring goes)
  const PN = { r: 1.75, wind: 0.75, rest: 0.8, k: 1.15 };
  MV.S.toadLand = (pos) => mk(pos, 0.6, 0.95, (k) => { thump(k, k.t, 1.2, 420); wet(k, k.t, 1, 480); wet(k, k.t + 0.05, 0.6, 760); });
  MV.V.toadLand = (p) => { for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; mote(p.x + sin(a) * 0.9, p.y + 0.08, p.z + cos(a) * 0.9, sin(a) * 2, RN(0.3, 1.2), cos(a) * 2, 0.5, 0.07, 1, CY); if (i % 3 === 0) FX().dust(V(p.x + sin(a), p.y + 0.05, p.z + cos(a)), V(sin(a) * 0.6, 0.25, cos(a) * 0.6), 0x3a4440, 2); } };
  const pounce = {
    id: 'pounce', k: 'n',
    can(e, t, toT, d) { if (!calm(e) || d < 2.4 || d > 8.5 || !e.grounded) return null; const f = H.floor(t.pos.x, t.pos.y, t.pos.z); if (f == null || t.pos.y - f > 2 || f - e.pos.y > 2.5 || e.pos.y - f > 6 || !H.walk(t.pos.x, t.pos.z, f) || stand(e, t.pos.x, t.pos.z, f + 0.3) === null) return null; const T = PNT(d, f - e.pos.y); return H.sees(e.centerPos(), t.eye) && arcFree(e, t.pos.x, f, t.pos.z, T) ? PN.wind : null; },
    begin(e, A, t, toT, d) { const y = H.floor(t.pos.x, t.pos.y, t.pos.z); A.c = V(t.pos.x, y == null ? t.pos.y : y, t.pos.z); A.T = PNT(d, A.c.y - e.pos.y); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); H.ring(A, A.c, PN.r, A.wind + A.T, WARN); MV.sound('toadFill', e.centerPos()); },
    update(e, A, dt, tgt) {
      A.lockYaw = true; yawTo(e, A); if (!A.on) return MV.STAND;
      if (!A.off) { A.off = true; const dx = A.c.x - e.pos.x, dz = A.c.z - e.pos.z, l = Math.hypot(dx, dz) || 1e-3; A.d = V(dx / l, 0, dz / l); A.v = l / A.T; e.vel.set(0, 0, 0); e.leapUp((A.c.y - e.pos.y + 11 * A.T * A.T) / A.T, A.c, A.T); MV.sound('toadJump', e.centerPos()); const c = toadOf(e); c.s = 'floor'; c.t = 0; c.cd = Math.max(c.cd, 3); }
      if (A.land === undefined && A.s > A.T * 0.5) E.downOn(e, tgt, A, V(e.pos.x, A.c.y, e.pos.z), 0.9, e.pos.y, { up: 1.3, arc: true, each: MV.each }, (t) => H.hit(e, t, PN.k, { src: 'melee', from: e.pos, knock: 4, up: 1.5, shake: 0.4 })); // (and whoever it comes down through)
      if (A.land === undefined && (A.s > 0.1 && e.grounded || A.s > A.T + 0.6)) { A.land = A.s; const p = H.onFloor(e.pos); MV.show('toadLand', p); MV.sound('toadLand', p); }
      if (A.land !== undefined && A.s - A.land < 0.09) MV.each(tgt, (t) => { if (H.inRing(t, e.pos, PN.r, 1.3) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, PN.k, { src: 'melee', from: e.pos, knock: 4, up: 1.5, shake: 0.4 }); });
      if (A.land !== undefined && A.s > A.land + PN.rest) MV.end(e); return A.land === undefined && A.s < A.T ? { x: A.d.x, z: A.d.z, speed: A.v } : MV.STAND;
    },
    pose: strike('pounce'),
  };
  const PNT = (d, dy) => cl(0.5 + d * 0.045 + Math.max(0, dy) * 0.07, 0.6, 0.95);
  // bite: it rears, and snaps
  const BT = { r: 1.95, half: 0.55, wind: 0.6 };
  MV.S.toadRear = (pos) => mk(pos, 0.6, 0.6, (k) => croak(k, k.t, 0.4, 0.9, 82));
  MV.S.toadBite = (pos) => mk(pos, 0.35, 0.9, (k) => { swish(k, k.t, 0.08, 0.7, 900); wet(k, k.t + 0.06, 1, 520); thump(k, k.t + 0.06, 0.8, 620); });
  const bite = {
    id: 'bite', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (calm(e) && d < BT.r - 0.1 && lvl(toT, 1.3) ? BT.wind : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); H.fan(A, A.p, A.yaw, BT.r, BT.half, A.wind, WARN); MV.sound('toadRear', e.centerPos()); },
    update(e, A, dt, tgt) {
      yawTo(e, A); if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.sound('toadBite', e.centerPos()); }
      if (A.s > 0.03 && A.s < 0.15) MV.each(tgt, (t) => { if (H.inFan(t, A.p, A.yaw, BT.r, BT.half, 1.4) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1, { src: 'melee', dir: A.f, knock: 3, shake: 0.3 }); });
      if (A.s > 0.7) MV.end(e); return MV.STAND;
    },
    pose: strike('bite'),
  };
  MV.set('ff_toad', [bite, tongue, pounce]); MV.glowKit = { hand, gate, calm, mote, burst, mist, AM };   // (and for both of them one more for who is in the air: foemoves_air.js)
  MV.CLOSE.ff_toad = [(e) => e.radius + 0.75, 99];
  MV.WARM.push(() => { const g = new THREE.Group(), m = C0.shotModel && C0.shotModel('shpuff'); if (m) g.add(m); const o = tuft(); if (o) { const q = new THREE.Mesh(Gr, o.m); g.add(q); } return g; });

  // ---------------------------------------------------------------- the variants (as fieldvars.js makes them, for the two that come after it)
  const FV = G.FOE_VARY, VR = G.FieldVars;
  if (FV && VR) {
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
