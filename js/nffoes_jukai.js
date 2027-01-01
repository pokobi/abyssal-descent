'use strict';
// The two foes of 霧の樹海, all of them: what they are (G.ENEMIES), their bodies, how they get about, their blows, what comes off them, how
// they sound, and their variants.
//   枯れ木の人   a dead tree that stands among the others with its boughs up and its feet in the ground. Somebody near, a shot, a while gone by
//               or its fellows fallen: it cracks out of its bark, brings its boughs down and comes. It strikes with a bough to the side,
//               with both at once straight before it, and throws what it breaks off itself
//   大蜘蛛       a long-legged weaver, black and ochre, who comes down on her thread (and goes up it again in the middle of a fight), spits
//               venom, bites, and drops on you. Hurt enough up there, the thread gives and she lies on her back a while
// The bodies are put together with fieldbody_c.js's tools (X.HB). Whether a tree still stands as a tree, and whether the spider hangs, is
// worked out by each screen from what it sees of the foe (feed), so nothing of it is sent.
// (Read after fieldvars.js: the variants are made here, by the same sum.)
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, HB = X.HB, FF = G.FieldFoes, MV = G.FoeMoves;
  if (!HB || !FF || !MV) return;
  const { gk, sculpt, paint, xf, cmerge, flipX, put, joint, coat, mkMat, clock, fbm, vn, skeleton, reach, step, gait } = HB;
  const SS = () => G.GFX.S, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, FX = () => G.fx, RN = U.rand, EP = E.Enemy.prototype, UP = V(0, 1, 0);
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1), sm = (k) => k * k * (3 - 2 * k), lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const hsh = (i) => { const v = sin(i * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };

  // ---------------------------------------------------------------- what they are
  const base = { variant: 'field', vicon: '', flyer: false, hover: false, big: false, elem: null, el: null, elRes: null, shield: 0, revive: false, dodge: false, aura: false, undead: false, frontArmor: 0, split: false, web: false, cloak: false, blink: false, color: null, eye: null, orn: null, special: false, fieldFoe: true, fields: ['jukai'] };
  const PLAIN = [];
  const add = (o) => { const d = Object.assign({}, base, o); d.minArea = d.unlockK * 5 + 1; d.desc += '\n【霧の樹海限定】'; G.ENEMIES.push(d); PLAIN.push(d); return d; };
  add({ id: 'ff_treant', plan: 'villager', look: 'jktree', jk: 'tree', name: '枯れ木の人', icon: '🪵', hp: 175, dmg: 18, speed: 3.9, size: 1, attack: 'limb', range: 17, cd: 2.8, ai: 'melee', h: 2.5, sound: 'jktree', pitch: 1, unlockK: 0, rarity: 'common', eye: '#c8600c',
    desc: '枯れ木に紛れて立つ、人の形をした古木。近づくと樹皮を割って動き出し、長い枝で薙ぎ払う。離れた相手には自分の枝を折って投げる。' });
  add({ id: 'ff_orbspider', plan: 'leech', look: 'jkspider', jk: 'spider', name: '大蜘蛛', icon: '🕸️', hp: 110, dmg: 11, speed: 6.0, size: 1, attack: 'fang', range: 16, cd: 2.5, ai: 'melee', h: 1.25, sound: 'jkspider', pitch: 1, unlockK: 0, rarity: 'uncommon', elem: 'poison', eye: '#241206',
    desc: '梢から糸で降りてくる脚の長い蜘蛛。毒液を吐き、糸を登って真上から襲う。宙にいる間に深手を負わせると糸が切れて落ちる。' });

  // ---------------------------------------------------------------- shapes shared
  // the bark of what has stood dead for a hundred years: deep furrows along the grain
  if (G.GFX && G.GFX.EXSRC) G.GFX.EXSRC.jk_bark = [512, 1.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float w = (fbm(uv, 3., 4.) - .5) * .09, a = ridge(vec2(uv.x + w, uv.y * .25), 8., 2.), b = vnA(vec2((uv.x + w * .6) * 34., uv.y * 5.), vec2(34., 5.), 6.), f = vnA(vec2(uv.x * 120., uv.y * 16.), vec2(120., 16.), 9.);
  float pl = smoothstep(.3, .52, b), ck = smoothstep(.8, .95, vnA(vec2(uv.x * 6., uv.y * 22.), vec2(6., 22.), 12.));
  h = .2 + pl * .5 + (f - .5) * .16 + a * .12 - ck * .18;
  col = S(vec3(.42 + pl * .44 + (f - .5) * .16 + (a - .4) * .1 - ck * .16));
  rough = .96 - pl * .06; metal = 0.;
}`];
  const flatC = (c, j) => (x, y, z, nx, ny, nz, o) => { const k = 1 + (j || 0) * (fbm(x * 40, y * 40, z * 40) - 0.5) * 2; o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; };
  const named = (Gm) => { for (const k in Gm) if (Gm[k] && Gm[k].isBufferGeometry) Gm[k].name = k; return Gm; };
  // a limb drawn out along a bent line, its thickness by rad(t), knotted a little
  function limb(pts, rad, n, m, knot) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2]))), g = new THREE.TubeGeometry(c, n, 1, m, false), ps = g.attributes.position, nr = g.attributes.normal; let o = 0;
    for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), r = rad(i / n); for (let j = 0; j <= m; j++, o++) { const k = r * (1 + (knot || 0) * (vn(i * 0.9 + pts[0][0] * 40, j % m * 1.3, pts[0][2] * 30) - 0.5) * 2); ps.setXYZ(o, p.x + nr.getX(o) * k, p.y + nr.getY(o) * k, p.z + nr.getZ(o) * k); } }
    return g;
  }
  // a bare bough with its twigs, from p along d (both arrays), by the dice of sd alone
  function bough(out, sd, p, d, L, r, depth, lift) {
    const q = [p]; let x = p[0], y = p[1], z = p[2], a = d.slice(); const N = depth ? 4 : 3;
    for (let i = 0; i < N; i++) { const s = L / N; for (let k = 0; k < 3; k++) a[k] += (hsh(sd + i * 7 + k * 3) - 0.5) * 0.75; a[1] += lift || 0; const l = Math.hypot(...a); a = a.map((v) => v / l); x += a[0] * s; y += a[1] * s; z += a[2] * s; q.push([x, y, z]); }
    out.push(limb(q, (t) => r * (1 - 0.8 * t) + 0.0016, depth > 1 ? 9 : depth ? 6 : 4, depth > 1 ? 7 : depth ? 5 : 4, 0.18));
    if (!depth) return; const n = depth > 1 ? 4 : 3;
    for (let i = 0; i < n; i++) { const j = 1 + Math.floor(hsh(sd + 40 + i) * (N - 0.01)), b = q[Math.min(N, j)], e = a.map((v, k) => v * 0.7 + (hsh(sd + 60 + i * 5 + k) - 0.5) * 1.7); const l = Math.hypot(...e); bough(out, sd * 1.7 + i * 11 + 3, b, e.map((v) => v / l), L * (0.42 + 0.25 * hsh(sd + i + 80)), r * (1 - 0.8 * j / N) * 0.72, depth - 1, lift); }
  }

  // what each screen works out of a foe of these from where it is: how fast it goes and which way (in its own frame)
  const feed = (e, b, dt) => {
    const p = e.pos, s = e._mv;
    if (b.on && dt > 1e-5) {
      let vx = (p.x - b.px) / dt, vy = (p.y - b.py) / dt, vz = (p.z - b.pz) / dt; const l = Math.hypot(vx, vy, vz); if (l > 18) { const k = 18 / l; vx *= k; vy *= k; vz *= k; }
      b.vx = U.damp(b.vx, vx, 8, dt); b.vy = U.damp(b.vy, vy, 9, dt); b.vz = U.damp(b.vz, vz, 8, dt);
    }
    b.fw = b.vx * sin(e.yaw) + b.vz * cos(e.yaw); b.sd = b.vx * cos(e.yaw) - b.vz * sin(e.yaw); b.v = Math.hypot(b.vx, b.vz);
    b.dy = b.on && dt > 1e-5 ? cl(U.wrapAngle(e.yaw - b.yaw) / dt, -6, 6) : 0; b.px = p.x; b.py = p.y; b.pz = p.z; b.yaw = e.yaw; b.s = e.model.scale || 1; b.on = true;
    b.mv = s && s.i && s.ph < 2 ? (MV.of(e)[s.i - 1] || {}).id || '' : ''; b.mvOn = !!b.mv; b.hurt = e.maxHp > 0 ? c01(1 - e.hp / e.maxHp) : 0;
    const S = e.st, ice = S && S.frozen > 0; b.sk = U.damp(b.sk, S && S.stun > 0 && !ice ? 1 : 0, 5, dt); b.fk = U.damp(b.fk, S && S.fear > 0 && !ice ? 1 : 0, 6, dt);
  };
  const feeder = () => ({ on: false, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, fw: 0, sd: 0, v: 0, dy: 0, yaw: 0, s: 1, sk: 0, fk: 0, hurt: 0, seed: Math.random() * 97, mv: '' });

  // ================================================================ 枯れ木の人
  X.PLANCOL.jktree = { skin: '#6a5c4a', sec: '#3a3228', rough: 0.95, blood: 0x6a5230, tex: 'skin' };
  const PT = { hipY: 1.06, hipX: 0.14, L1: 0.5, L2: 0.47, ank: 0.08, spY: 0.08, T: 0.84, shX: 0.27, A1: 0.6, A2: 0.58, g: 1.2, gn: 1, hs: 1.4, fing: 1, gripY: 0.14, nz: 0.05 };
  const BARK = [0.5, 0.435, 0.36], FURR = [0.17, 0.14, 0.115], HEART = [0.74, 0.59, 0.38], MOSS = [0.27, 0.33, 0.13], LICH = [0.6, 0.63, 0.53], ROT = [0.06, 0.045, 0.035];
  // mo: how far moss has it
  const bark = (sd, mo) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 7 + sd, y * 4, z * 7), f = vn(x * 36 + sd, y * 7, z * 36), k = 0.72 + 0.55 * n, q = c01((0.46 - f) * 3.4);
    const m = c01((fbm(x * 6 + sd * 2, y * 6 + 3, z * 6) - 0.5 + (mo || 0) + ny * 0.16 - nz * 0.08) * 6), l = c01((vn(x * 15 + sd, y * 15, z * 15 + 7) - 0.74) * 9) * (1 - m), mk = 0.65 + 0.7 * vn(x * 90, y * 90, z * 90);
    for (let i = 0; i < 3; i++) o[i] = lerp(lerp(lerp(BARK[i] * k, FURR[i], q * 0.85), LICH[i] * (0.8 + 0.3 * n), l * 0.8), MOSS[i] * mk, m * 0.85);
  };
  // the heartwood where it is torn
  const heart = (x, y, z, o, k) => { const f = vn(x * 70, y * 9, z * 70), q = 0.72 + 0.5 * f; for (let i = 0; i < 3; i++) o[i] = lerp(o[i], HEART[i] * q, k); };
  const treeGeo = () => gk('jk_tree', () => {
    const P = PT, T = P.T, S = SS(), Gm = {}, ab = Math.abs;
    // stems grown together and wound about each other: n of them round (x, z), R(y) out from the middle, r(y) thick
    const rope = (x, y, z, n, tw, a0, R, r, kx) => { let d = 9; for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + tw * y + 0.25 * sin(y * 5 + i * 2), q = Math.hypot(x - cos(a) * R * kx, z - sin(a) * R) - r * (0.8 + 0.4 * hsh(i + a0 * 9)); d = S.smin(d, q, 0.03); } return d; };
    const fur = (x, y, z) => 0.007 * (vn(x * 30, y * 6, z * 30) - 0.5) * 2;
    const hol = (x, y, z) => S.ell(x, y, z, 0.035, T * 0.52, 0.2, 0.055 + 0.02 * sin(y * 40), 0.16, 0.13);
    const trunk = (x, y, z) => {
      const ax = ab(x), v = c01(y / T), R = 0.085 + 0.085 * seg(v, 0.1, 0.75); let d = rope(x, y, z, 7, 1.5, 0.3, R, 0.064 + 0.018 * v, 1.3); d = S.smax(d, y - T * 0.93, 0.06); d = S.smax(d, -y - 0.1, 0.05);
      d = S.smin(d, S.ell(x, y, z, 0, T * 0.55, 0, 0.14 + 0.05 * v, T * 0.46, 0.115), 0.04);
      d = S.smin(d, S.cone(ax, y, z, 0.05, T * 0.8, -0.03, P.shX + 0.01, T - 0.05, -0.012, 0.1, 0.082), 0.06); d = S.smin(d, S.cone(x, y, z, 0, T * 0.8, 0, 0, T + 0.05, 0.05, 0.1, 0.075), 0.06);
      d = S.smin(d, S.cone(x, y, z, -0.11, T * 0.5, -0.1, -0.2, T * 0.72, -0.25, 0.05, 0.036), 0.03); d = S.smin(d, S.cone(x, y, z, 0.1, T * 0.68, -0.1, 0.17, T * 0.98, -0.23, 0.055, 0.042), 0.03);
      return S.smax(d - fur(x, y, z), -hol(x, y, z), 0.014);
    };
    const bk = bark(1, 0.03);
    Gm.trunk = sculpt(trunk, [-0.42, -0.14, -0.33], [0.42, T + 0.13, 0.27], 0.0164, (x, y, z, nx, ny, nz, o) => { bk(x, y, z, nx, ny, nz, o); const h = hol(x, y, z); if (z > 0 && h < 0.03) { heart(x, y, z, o, c01(1 - h / 0.03) * 0.8); const k = c01(1 - (h + 0.002) / 0.007); for (let i = 0; i < 3; i++) o[i] = lerp(o[i], ROT[i], k); } }, 2.2);
    // the head: a stump snapped off short, its splinters up; a face only where the wood has rotted in
    const top = (a) => 0.335 + 0.15 * Math.pow(hsh(Math.floor((a + PI) / TAU * 13) + 3), 1.4) * (1 - 2 * ab(((a + PI) / TAU * 13) % 1 - 0.5)) + 0.03 * sin(a * 2);
    const soc = (x, y, z) => Math.min(S.ell(x, y, z, 0.052, 0.215, 0.118, 0.03, 0.021, 0.055), S.ell(x, y, z, -0.055, 0.204, 0.118, 0.026, 0.027, 0.055)), gash = (x, y, z) => S.box(x + 0.012 * sin(y * 90), y - 0.012 * sin(x * 60), z, 0.004, 0.098, 0.13, 0.05, 0.017 + 0.014 * vn(x * 60, 2, 1), 0.05, 0.008);
    const skull = (x, y, z) => {
      const a = Math.atan2(x, z); let d = S.cone(x, y, z, 0, -0.06, -0.01, 0, 0.5, -0.015, 0.088, 0.118); d = S.smin(d, rope(x, y, z + 0.005, 6, 1.2, 0.9, 0.078, 0.046, 1.05), 0.03);
      d = S.smin(d, S.cap(x, y, z, -0.095, 0.243, 0.095, 0.095, 0.262, 0.1, 0.024), 0.03); d = S.smin(d, S.cone(x, y, z, 0.0, 0.18, 0.11, 0.012, 0.145, 0.175, 0.024, 0.012), 0.02); d = S.smin(d, S.ell(x, y, z, 0.0, 0.05, 0.075, 0.07, 0.03, 0.05), 0.03);
      d = S.smax(d - fur(x, y, z), y - top(a), 0.006); d = S.smax(d, -S.ell(x, y, z, 0, 0.46, -0.015, 0.06, 0.13, 0.06), 0.01); d = S.smax(d, -soc(x, y, z), 0.008); return S.smax(d, -gash(x, y, z), 0.006);
    };
    const hk = bark(5, -0.06);
    Gm.head = sculpt(skull, [-0.18, -0.12, -0.18], [0.18, 0.5, 0.21], 0.0097, (x, y, z, nx, ny, nz, o) => { hk(x, y, z, nx, ny, nz, o); const t = top(Math.atan2(x, z)) - y, r = Math.hypot(x, z + 0.015); heart(x, y, z, o, c01(1 - t / 0.07) * 0.9 + (r < 0.07 && y > 0.3 ? 0.6 : 0)); const k = Math.max(c01(1 - soc(x, y, z) / 0.008), c01(1 - gash(x, y, z) / 0.006)); if (z > 0) for (let i = 0; i < 3; i++) o[i] = lerp(o[i], ROT[i] * 0.6, k); }, 3);
    Gm.eyes = cmerge([[0.052, 0.212, 0.097, 0.0115], [-0.055, 0.203, 0.095, 0.0135]].map(([x, y, z, r]) => xf(new THREE.SphereGeometry(r, 9, 7), [x, y, z])));
    // what still grows of a crown, out of its shoulders and the back of its head
    const cr = []; bough(cr, 3, [0.17, T * 0.95, -0.22], [0.35, 0.9, -0.3], 0.85, 0.036, 2, 0.1); bough(cr, 8, [-0.19, T * 0.7, -0.24], [-0.55, 0.75, -0.35], 0.66, 0.031, 2, 0.1); bough(cr, 21, [-0.15, T * 0.95, -0.05], [-0.3, 0.95, -0.1], 0.42, 0.022, 1, 0.08); Gm.crown = paint(cmerge(cr), bark(9, -0.1), 3);
    // shelves of fungus up its back and its left shoulder
    const sh = (x, y, z, r, ry) => { const g = new THREE.SphereGeometry(r, 14, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const Y = p.getY(i); p.setY(i, Y > 0 ? Y * 0.34 : Y * 0.14); } g.computeVertexNormals(); return paint(xf(g, [x, y, z], [0, ry, 0], [1, 1, 0.8]), (px, py, pz, nx, ny, nz, o) => { const q = Math.hypot(px - x, pz - z) / r, c = ny < -0.2 ? [0.78, 0.7, 0.54] : q > 0.82 ? [0.84, 0.72, 0.5] : [0.5, 0.3, 0.16], k = 0.8 + 0.3 * vn(q * 14, px * 20, pz * 20); for (let i = 0; i < 3; i++) o[i] = c[i] * k; }, 4); };
    Gm.fungus = cmerge([sh(-0.2, T * 0.58, 0.1, 0.085, 0.9), sh(-0.215, T * 0.44, 0.07, 0.06, 1.1), sh(-0.17, T * 0.34, 0.11, 0.05, 0.7), sh(0.12, T * 0.42, -0.17, 0.09, 2.6), sh(0.06, T * 0.27, -0.16, 0.065, 2.9)]);
    // arms: two stems wound together, a knot for an elbow, twigs off both; the hand all twigs
    const arm = (L, r0, r1, a0, sd, kn) => (x, y, z) => { const v = c01(-y / L), R = 0.024; let d = rope(x, y, z, 3, 3.2, a0, R, lerp(r0, r1, v), 1); d = S.smax(d, y - 0.05, 0.05); d = S.smax(d, -y - L - 0.03, 0.04); d = S.smin(d, S.sph(x, y, z, 0, 0, 0, r0 * 1.35), 0.04); d = S.smin(d, S.sph(x, y, z, 0.008, -L, 0, r1 * kn), 0.04); return d - 0.006 * (vn(x * 30 + sd, y * 8, z * 30) - 0.5) * 2; };
    Gm.up = cmerge([sculpt(arm(P.A1, 0.056, 0.044, 0.4, 2, 1.5), [-0.13, -P.A1 - 0.1, -0.13], [0.13, 0.12, 0.13], 0.0162, bark(12, 0.02), 2.4), (() => { const q = []; bough(q, 31, [-0.05, -0.24, -0.02], [-0.8, -0.1, -0.35], 0.36, 0.016, 1, 0); return paint(cmerge(q), bark(13, -0.1), 3); })()]);
    Gm.fore = cmerge([sculpt(arm(P.A2, 0.05, 0.04, 1.4, 4, 1.25), [-0.12, -P.A2 - 0.09, -0.12], [0.12, 0.11, 0.12], 0.0157, (x, y, z, nx, ny, nz, o) => { bark(15, -0.02)(x, y, z, nx, ny, nz, o); heart(x, y, z, o, c01((vn(x * 12 + 3, y * 3, z * 12) - 0.66) * 9) * 0.75); }, 2.4), (() => { const q = []; bough(q, 44, [-0.04, -0.14, -0.03], [-0.7, 0.35, -0.5], 0.44, 0.018, 1, 0); bough(q, 52, [0.0, -0.34, -0.045], [-0.2, -0.2, -0.95], 0.32, 0.014, 1, 0); return paint(cmerge(q), bark(16, -0.1), 3); })()]);
    const fg = []; for (let i = 0; i < 4; i++) { const z0 = 0.05 - i * 0.034, a = (i - 1.5) * -0.24, L = 0.47 * (1 - 0.12 * ab(i - 1.2)), w = (k) => 0.03 * (hsh(i * 9 + k) - 0.5); fg.push(limb([[0, -0.02, z0 * 0.6], [-0.012 + w(1), -L * 0.28, z0 - a * L * 0.25], [0.02 + w(2), -L * 0.6, z0 - a * L * 0.62], [0.075, -L * 0.98, z0 - a * L]], (t) => 0.0225 * Math.pow(1 - t, 0.8) + 0.003 + 0.006 * Math.exp(-Math.pow((t - 0.33) * 9, 2)) + 0.005 * Math.exp(-Math.pow((t - 0.64) * 10, 2)), 10, 6, 0.2)); }
    Gm.claw = paint(cmerge(fg), bark(18, -0.12), 3);
    Gm.palm = cmerge([sculpt((x, y, z) => S.smin(S.ell(x, y, z, 0, -0.045, 0, 0.042, 0.075, 0.064), S.sph(x, y, z, 0, 0.0, 0, 0.05), 0.04) - 0.006 * (vn(x * 40, y * 12, z * 40) - 0.5) * 2, [-0.08, -0.15, -0.1], [0.08, 0.08, 0.1], 0.0136, bark(19, 0), 3), paint(limb([[0.01, -0.03, 0.045], [0.05, -0.1, 0.11], [0.085, -0.2, 0.12], [0.11, -0.28, 0.095]], (t) => 0.02 * (1 - t) + 0.0035, 8, 6, 0.2), bark(20, -0.1), 3)]);
    // legs; the feet are roots torn up with the earth on them
    const leg = (L, r0, r1, a0, sd) => (x, y, z) => { const v = c01(-y / L); let d = rope(x, y, z, 4, 2.2, a0, 0.038, lerp(r0, r1, v), 1); d = S.smax(d, y - 0.08, 0.06); d = S.smax(d, -y - L - 0.03, 0.04); d = S.smin(d, S.sph(x, y, z, 0, 0, 0.005, r0 * 1.45), 0.05); d = S.smin(d, S.sph(x, y, z, 0, -L, 0.01, r1 * 1.35), 0.04); return d - 0.007 * (vn(x * 28 + sd, y * 7, z * 28) - 0.5) * 2; };
    Gm.thigh = sculpt(leg(P.L1, 0.064, 0.05, 0.2, 1), [-0.16, -P.L1 - 0.12, -0.16], [0.16, 0.16, 0.16], 0.0168, bark(22, 0.04), 2.2); Gm.shin = sculpt(leg(P.L2, 0.052, 0.05, 1.1, 5), [-0.14, -P.L2 - 0.11, -0.14], [0.14, 0.13, 0.14], 0.0160, bark(24, 0.08), 2.2);
    Gm.seat = sculpt((x, y, z) => { let d = S.ell(x, y, z, 0, 0.03, 0, 0.19, 0.13, 0.135); d = S.smin(d, rope(x, y, z, 6, 1.5, 0.3, 0.11, 0.06, 1.25), 0.04); d = S.smax(d, ab(y - 0.02) - 0.16, 0.05); return d - fur(x, y, z); }, [-0.27, -0.2, -0.22], [0.27, 0.22, 0.22], 0.0171, bark(26, 0.02), 2.2);
    const rt = [], a0 = P.ank; for (let i = 0; i < 7; i++) { const a = -1.15 + i * 0.72 + 0.25 * (hsh(i + 70) - 0.5), L = (ab(i - 1.6) < 1.2 ? 0.33 : 0.22) * (0.85 + 0.4 * hsh(i + 90)), x = sin(a), z = cos(a), w = (hsh(i + 50) - 0.5) * 0.12; rt.push(limb([[x * 0.02, 0.02, z * 0.02], [x * L * 0.4, -a0 * 0.45, z * L * 0.4], [x * L * 0.75 + z * w, -a0 + 0.016, z * L * 0.75 - x * w], [x * L * 1.05 + z * w * 1.8, -a0 + 0.008, z * L * 1.05 - x * w * 1.8]], (t) => 0.036 * Math.pow(1 - t, 0.9) + 0.005, 8, 6, 0.25)); }
    const earth = (x, y, z, nx, ny, nz, o) => { bark(28, 0)(x, y, z, nx, ny, nz, o); const k = c01((0.0 - y) / a0 + (fbm(x * 30, y * 30, z * 30) - 0.5) * 1.6); o[0] = lerp(o[0], 0.15, k); o[1] = lerp(o[1], 0.105, k); o[2] = lerp(o[2], 0.07, k); };
    Gm.foot = cmerge([paint(cmerge(rt), earth, 3), sculpt((x, y, z) => S.ell(x, y, z, 0, -0.02, 0.0, 0.075, 0.06, 0.085) - 0.012 * (vn(x * 30, y * 30, z * 30) - 0.5) * 2, [-0.11, -0.1, -0.12], [0.11, 0.07, 0.12], 0.0165, earth, 3)]);
    // while it is a tree: the butt of a trunk about its legs, its roots gone into the ground
    const flare = (x, y, z) => { const a = Math.atan2(z, x), r = Math.hypot(x, z), v = c01(y / 1.2), R = 0.222 + 0.14 * Math.pow(1 - v, 2.6) * (0.75 + 0.45 * sin(a * 5 + 1 + y * 1.2)) + 0.022 * sin(a * 11 + y * 4) - 0.055 * seg(y, 0.86, 1.2); return (r - R) * 0.75 - fur(x, y, z) * 1.3; };
    const roots = []; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3 * hsh(i), x = cos(a), z = sin(a), L = 0.62 + 0.3 * hsh(i + 5), w = (hsh(i + 15) - 0.5) * 0.4; roots.push(limb([[x * 0.2, 0.26, z * 0.2], [x * 0.4, 0.075, z * 0.4], [x * 0.62 - z * w * 0.5, 0.02, z * 0.62 + x * w * 0.5], [x * L * 1.1 - z * w, -0.05, z * L * 1.1 + x * w]], (t) => 0.075 * (1 - t) + 0.016, 10, 7, 0.22)); }
    Gm.butt = cmerge([sculpt((x, y, z) => Math.max(flare(x, y, z), y - 1.06 - 0.26 * vn(x * 16 + 3, 1, z * 16), -y - 0.03), [-0.48, -0.05, -0.48], [0.48, 1.34, 0.48], 0.0319, bark(30, 0.1), 1.8), paint(cmerge(roots), bark(31, 0.12), 2)]);
    return named(Gm);
  });
  B.jktree = function (root, M) {
    const P = PT, T = P.T, Gm = treeGeo(), J = skeleton(root, P), { hips, spine, head, arms, L } = J;
    const wood = coat(M.skin, 'jk_bark', { roughness: 0.95 }), soft = coat(M.sec, null, { roughness: 0.8 });
    put(spine, Gm.trunk, wood); put(spine, Gm.crown, wood); put(spine, Gm.fungus, soft); put(head, Gm.head, wood); const eyes = put(head, Gm.eyes, M.eye); put(hips, Gm.seat, wood); eyes.castShadow = false;
    const mir = (k) => gk('jk_L' + k, () => { const g = flipX(Gm[k]); g.name = k + 'L'; return g; });
    for (const A of arms) { const f = (k) => (A.s < 0 ? Gm[k] : mir(k)); put(A.sh, f('up'), wood); put(A.el, f('fore'), wood); put(A.hand, f('palm'), wood); A.claw = joint(A.hand, 0, -0.1, 0); put(A.claw, f('claw'), wood); }
    for (const l of L) { put(l.hip, Gm.thigh, wood); put(l.kn, Gm.shin, wood); put(l.an, l.s < 0 ? Gm.foot : mir('foot'), wood); }
    const butt = put(root, Gm.butt, wood); butt.visible = false;
    const b = feeder(), ck = {}, st = { ph: Math.random(), wk: 1, bw: 0, bs: 0, fw: 0, fs: 0, tw: 0, ts: 0 }, tg = V(), pole = V(), q1 = V(); let last = { t: 0 }; b.wk = 1;
    function pose(a, dt, act) {
      const t = (a.t || 0) + b.seed, k = act ? act.k : '', w = act ? act.w : 0, s = act ? act.s : -1, on = s >= 0, fl = a.flinch || 0;
      const go = (n, v, q) => (st[n] = dt > 0 ? U.damp(st[n], v, q || 18, dt) : act && !dt ? v : st[n]);
      // u: how much of it is a tree still (1) or up and about (0)
      if (k === 'wake') b.wk = on ? 1 : Math.max(b.wk, 0.02 + 0.98 * seg(w, 0.18, 1)); else if (b.still) b.wk = 0; else if (dt > 0) b.wk = Math.min(1, b.wk + dt * 1.6);
      const u = 1 - b.wk, rs = k === 'wake' ? sin(w * PI) : 0, shk = rs * 0.03 * sin(t * 41), crk = rs * (1 - w);
      const bw = go('bw', k === 'bough' && !on ? seg(w, 0, 0.7) : 0), bs = go('bs', k === 'bough' && on ? 1 - seg(s, 0.3, 0.75) : 0, 24), sw = k === 'bough' && on ? seg(s, 0, 0.26) : 0;
      const fw = go('fw', k === 'fell' && !on ? seg(w, 0, 0.75) : 0), fs = go('fs', k === 'fell' && on ? 1 - seg(s, 0.7, 1.15) : 0, 26), tw = go('tw', k === 'limb' && !on ? seg(w, 0, 0.45) : 0), th = go('ts', k === 'limb' && on ? 1 - seg(s, 0.22, 0.6) : 0, 26), snap = k === 'limb' && !on ? seg(w, 0.42, 0.56) : 0;
      const v = b.v, ga = c01(v / 0.9) * b.wk, S = cl(0.34 + v * 0.17, 0.3, 1.05) * ga * (b.fw < -0.3 ? -1 : 1); if (dt > 0) st.ph += dt * (v > 0.12 ? v / Math.max(0.35, Math.abs(S)) * 0.55 : 0);
      const ph = st.ph * TAU, g = gait(ph, S, 0.16 * ga, 0), lean = 0.3 * b.wk + 0.1 * ga, br = sin(t * 1.3) * 0.012, sg = b.sk, fr = b.fk, lg = bs * sin(c01(s / 0.3) * PI);
      const hy = P.hipY - 0.045 * b.wk - 0.03 * ga * (1 - Math.abs(sin(ph))) - 0.05 * bw - 0.24 * fs + 0.0 * fw - 0.03 * fl - 0.06 * sg;
      root.position.set(0, 0, 0); root.rotation.set(0.05 * shk, 0, shk + 0.006 * sin(t * 0.8) * u);
      hips.position.set(0.035 * sin(ph) * ga, hy, 0.24 * bs + 0.26 * fs - 0.1 * fw); hips.rotation.set(0, -0.25 * bw + bs * lerp(-0.25, 0.35, sw), 0);
      spine.rotation.set(lean - 0.1 * bw + 0.18 * bs - 0.52 * fw + 0.92 * fs - 0.2 * tw + 0.42 * th - 0.28 * fl + 0.3 * sg - 0.25 * fr - 0.25 * crk + br, -0.5 * bw + bs * lerp(-0.55, 0.85, sw) - 0.45 * tw + 0.5 * th + 0.1 * sin(ph) * ga + 0.3 * fl * (b.seed % 2 < 1 ? 1 : -1), 0.05 * sin(ph) * ga + 0.02 * sin(t * 0.7) * b.wk + 0.1 * bw);
      // it looks at you from under its brow; asleep, the face is turned down into the bark
      head.rotation.set(lerp(-0.22, 0.42, u) + 0.35 * fw - 0.55 * fs + 0.12 * bw - 0.2 * th + 0.35 * sg - 0.25 * fl, 0.4 * bw - bs * lerp(-0.4, 0.6, sw) * 0.8 + 0.4 * tw - 0.4 * th + 0.1 * sin(t * 0.6) * b.wk, 0.14 * sin(t * 0.47) * b.wk + 0.08 * u);
      const gl = b.still ? (hsh(Math.floor(t / 3.1)) < 0.5 && (t / 3.1) % 1 > 0.55 && (t / 3.1) % 1 < 0.85 ? 0.75 : 0.02) : lerp(0.02, 1, c01(b.wk * 1.5)) * ((t * 0.31) % 1 < 0.03 ? 0.15 : 1) * (1 + 0.35 * Math.max(bw, fw, tw)); eyes.scale.setScalar(1); eyes.visible = gl > 0.1; 
      for (let i = 0; i < 2; i++) { const l = L[i], o = i * 3, wide = -l.s * (0.05 + 0.1 * Math.max(bw, bs, fw, fs)) * b.wk + l.s * 0.07 * u; step(l, P, hy, lerp(g[o], 0, u) + (fs + bs) * (i ? 0.22 : -0.22) * (1 - ga), g[o + 1], g[o + 2] * ga, wide); }
      for (const A of arms) {
        const s1 = A.s, R = s1 < 0, o = R ? 0 : 2.1, c = R ? sin(ph) : -sin(ph);
        // hanging almost to the ground, swung as it walks
        tg.set(s1 * 0.4, T - 1.06 + 0.02 * sin(t * 1.1 + o), 0.34 + 0.24 * c * ga); pole.set(s1 * 0.8, 0.1, -0.7);
        // (asleep: up, as boughs)
        if (u > 0) { tg.lerp(q1.set(s1 * (R ? 0.74 : 0.62), T + (R ? 0.78 : 0.98), R ? 0.05 : -0.16), u); pole.lerp(q1.set(s1, -0.35, R ? 0.25 : -0.1), u); }
        if (R) { // the right one: out behind it and across; up for a throw
          tg.lerp(q1.set(-1.05, T * 1.08, 0.22), bw); if (bs > 0.01) { const aa = lerp(-1.95, 1.15, sw); tg.lerp(q1.set(sin(aa) * 1.25, T * 0.78 - 0.1 * sw, 0.1 + cos(aa) * 1.25), bs); pole.lerp(q1.set(-0.6, 0.6, -0.5), bs); }
          if (tw > 0.01) { tg.lerp(q1.set(lerp(0.12, -0.5, snap), T + lerp(0.25, 0.5, snap), lerp(-0.12, -0.45, snap)), tw); pole.lerp(q1.set(-1, 0.3, 0.1), tw); } tg.lerp(q1.set(0.02, T * 0.55, 1.12), th);
        } else { tg.lerp(q1.set(0.5, T * 0.55, 0.55), bw); tg.lerp(q1.set(0.55, T * 0.3, -0.45), bs); tg.lerp(q1.set(0.35, T * 0.75, 0.75), tw); tg.lerp(q1.set(0.5, T * 0.2, -0.3), th); }
        if (fw > 0.01) { tg.lerp(q1.set(s1 * 0.3, T + 1.1, -0.22 + 0.02 * sin(t * 30)), fw); pole.lerp(q1.set(s1, 0, 0.5), fw); } if (fs > 0.01) { tg.lerp(q1.set(s1 * 0.2, T + 0.68, 1.05), fs); pole.lerp(q1.set(s1, 0.5, 0), fs); }
        tg.x += s1 * 0.2 * fl; tg.y += 0.2 * fl + 0.06 * shk * 10; if (sg > 0.01) tg.lerp(q1.set(s1 * 0.3, T - 1.14, 0.25), sg); if (fr > 0.01) tg.lerp(q1.set(s1 * 0.16, T * 0.95, 0.5), fr);
        reach(A, P, tg.x, tg.y, tg.z, pole, null, s1 * 0.4); A.hand.rotation.x = lerp(-0.12, 0.12, u) - 0.3 * (R ? bw : 0) - 0.3 * fw + 0.25 * fs; A.claw.rotation.set(0.1 * sin(t * 1.7 + o) * b.wk - 0.12 * ga, 0, s1 * (0.15 * u) - s1 * ((R ? 0.55 * tw : 0) + 0.1 * sin(t * 1.2 + o) * b.wk));
      }
      butt.visible = u > 0.55; if (butt.visible) { const e = c01((1 - u) / 0.45); butt.scale.set(1 + 0.08 * e, 1 - 0.1 * e, 1 + 0.08 * e); butt.position.y = -0.5 * e * e; }
      b.snap = snap;
    }
    // felled: it stands a moment, creaks over backwards all of a piece, and its boughs break the fall
    const o0 = {};
    function die(k) {
      const nods = [['h', hips], ['s', spine], ['e', head]]; if (!o0.on) { o0.on = true; for (const [n, o] of nods) o0[n] = [o.rotation.x, o.rotation.y, o.rotation.z]; for (const A of arms) A.q0 = [A.sh.quaternion.clone(), A.el.rotation.x]; for (const l of L) l.q0 = [l.hip.rotation.x, l.kn.rotation.x]; }
      const k1 = seg(k, 0, 0.35), f = c01((k - 0.14) / 0.56), fa = f * f * f, bo = k > 0.7 ? Math.exp(-(k - 0.7) * 14) * sin((k - 0.7) * 34) * 0.07 : 0, lie = seg(k, 0.68, 1);
      butt.visible = false; eyes.visible = k < 0.3 && sin(k * 120) > -0.2; root.rotation.set(-(PI / 2 - 0.04) * fa + bo, 0, 0.05 * fa); root.position.set(0, 0.2 * fa, 0.25 * fa);
      hips.position.set(0, P.hipY - 0.03 * k1, 0); for (const [n, o] of nods) { const q = o0[n], X1 = n === 's' ? -0.04 : n === 'e' ? -0.1 : 0; o.rotation.set(lerp(q[0], X1, k1), lerp(q[1], n === 'e' ? 0.5 : 0, k1), lerp(q[2], n === 'e' ? 0.2 : 0, k1)); }
      for (const A of arms) { const R = A.s < 0, up = sin(c01(f) * PI * 0.5); tg.set(A.s * lerp(0.5, R ? 1.05 : 0.9, up), T * lerp(0.1, R ? 1.15 : 0.35, up), lerp(0.5, 0.25, f) - 0.3 * lie); pole.set(A.s, 0.2, 0.6); const q = A.q0[0].clone(), e0 = A.q0[1]; reach(A, P, tg.x, tg.y, tg.z, pole, null, 0); q.slerp(A.sh.quaternion, k1); A.sh.quaternion.copy(q); A.el.rotation.x = lerp(e0, A.el.rotation.x, k1); A.claw.rotation.set(0.2, 0, 0); }
      for (const l of L) { const q = l.q0; l.hip.rotation.set(lerp(q[0], l.s < 0 ? -0.18 : 0.02, k1), 0, l.s * 0.1 * k1); l.kn.rotation.set(lerp(q[1], l.s < 0 ? 0.35 : 0.08, k1), 0, 0); l.an.rotation.set(0.25 * k1, 0, 0); }
    }
    const whole = () => { o0.on = false; };
    return {
      J, h: 2.5, r: 0.46, fa: { vy: 0, blood: 0x6a5230 }, jk: b, tree: { spine, head }, noCore: true, core: { r: 0.2, o: V(0, 1.5, 0) },
      hits: [{ n: head, r: 0.155, part: 'head', o: V(0, 0.19, 0.01) }, { n: spine, r: 0.2, part: 'body', o: V(0, T * 0.72, 0) }, { n: spine, r: 0.175, part: 'body', o: V(0, T * 0.3, 0) }, { n: hips, r: 0.18, part: 'body', o: V(0, 0.02, 0) }].concat(L.flatMap((l) => [{ n: l.hip, r: 0.1, part: 'body', o: V(0, -0.25, 0) }, { n: l.kn, r: 0.095, part: 'body', o: V(0, -0.22, 0) }]), arms.flatMap((A) => [{ n: A.sh, r: 0.09, part: 'body', o: V(0, -0.3, 0) }, { n: A.el, r: 0.085, part: 'body', o: V(0, -0.28, 0) }])),
      orn: { head, back: spine, backZ: [-0.14, -0.14], backY: T * 0.6 }, mats: [], sag: true,
      animate(a) { const dt = clock(ck, a.t || 0); last = a; whole(); if (!b.mvOn) pose(a, dt, null); else last.dt = dt; },
      strike(k, q) { if (b.mvOn) pose(last, last.dt || 0, { k, w: q.w, s: q.k }); },
      die(e) { die(c01(e.deathT / 1.35)); },
      down(k) { if (k > 0.002) die(k); else whole(); },
    };
  };

  // ================================================================ 大蜘蛛
  X.PLANCOL.jkspider = { skin: '#5a5230', sec: '#1a1a1c', rough: 0.6, blood: 0x6a7a2a, tex: 'chitin' };
  // the legs: for each side, which way each points (0 ahead) and how far out it stands
  const LG = [[0.5, 1.34], [1.12, 1.1], [1.92, 1.08], [2.6, 1.42]], BY = 0.74, KS = 11, LEGW = 1;
  const BLACK = [0.085, 0.085, 0.095], OCHRE = [0.72, 0.53, 0.12], ASH = [0.56, 0.54, 0.47], RUST = [0.5, 0.13, 0.06], TEAL = [0.1, 0.17, 0.17];
  // one leg, straight, t along it: its joints at 0.4 (the knee) and 0.8; banded, bristled
  const legTpl = () => gk('jk_leg', () => {
    const T = { t: [], x: [], y: [], nx: [], ny: [], uv: [], col: [], idx: [] }, n = 30, m = 7;
    const vert = (t, x, y, nx, ny, u, v, c) => { T.t.push(t); T.x.push(x); T.y.push(y); T.nx.push(nx); T.ny.push(ny); T.uv.push(u, v); T.col.push(Math.pow(c[0], 2.2), Math.pow(c[1], 2.2), Math.pow(c[2], 2.2)); return T.t.length - 1; };
    const rad = (t) => lerp(0.041, 0.0105, Math.pow(t, 0.75)) + 0.012 * Math.exp(-Math.pow((t - 0.4) * 26, 2)) + 0.006 * Math.exp(-Math.pow((t - 0.8) * 30, 2)) + 0.008 * Math.exp(-Math.pow((t - 0.2) * 8, 2)) + 0.007 * Math.exp(-Math.pow((t - 0.56) * 9, 2));
    const band = (t) => c01(Math.min(t - 0.13, 0.25 - t) * 90) + c01(Math.min(t - 0.43, 0.55 - t) * 90) + c01(Math.min(t - 0.67, 0.74 - t) * 120) + c01(Math.min(t - 0.84, 0.9 - t) * 140);
    for (let j = 0; j <= n; j++) { const t = j / n, r = rad(t), q = c01(band(t)); for (let i = 0; i <= m; i++) { const a = i / m * TAU, k = 0.75 + 0.6 * vn(t * 60, i % m * 1.7, 3), c = [0, 1, 2].map((z) => lerp(BLACK[z], OCHRE[z], q) * k); vert(t, cos(a) * r, sin(a) * r, cos(a), sin(a), i / m, t * 9, c); } }
    for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i, b = a + m + 1; T.idx.push(a, a + 1, b, a + 1, b + 1, b); }
    // bristles: thin, leaning towards the tip
    for (let i = 0; i < 46; i++) { const t = 0.05 + 0.9 * hsh(i * 3 + 1), a = hsh(i * 5 + 2) * TAU, r = rad(t) * 0.8, L = (0.05 + 0.05 * hsh(i + 7)) * (1 - 0.45 * t), w = 0.0035, cx = cos(a), cy = sin(a), c = [0.16, 0.14, 0.1], i0 = vert(t - 0.006, cx * r - cy * w, cy * r + cx * w, cx, cy, 0, 0, c); vert(t - 0.006, cx * r + cy * w, cy * r - cx * w, cx, cy, 1, 0, c); vert(Math.min(1, t + 0.026), cx * (r + L), cy * (r + L), cx, cy, 0.5, 1, [0.34, 0.3, 0.2]); T.idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 1); }
    return T;
  });
  // eight of them in one shape, laid each frame along lines of eleven points
  function legs8() {
    const T = legTpl(), N = T.t.length, n = 8, pos = new Float32Array(N * n * 3), nor = new Float32Array(N * n * 3), uv = new Float32Array(N * n * 2), col = new Float32Array(N * n * 3), I = new Uint16Array(T.idx.length * n), g = new THREE.BufferGeometry();
    for (let i = 0; i < n; i++) { uv.set(T.uv, i * N * 2); col.set(T.col, i * N * 3); for (let j = 0; j < T.idx.length; j++) I[i * T.idx.length + j] = T.idx[j] + i * N; }
    const ps = new THREE.BufferAttribute(pos, 3), nr = new THREE.BufferAttribute(nor, 3); ps.setUsage(THREE.DynamicDrawUsage); nr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', ps); g.setAttribute('normal', nr); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(V(0, 0.8, 0), 2.6); g.name = 'legs';
    const A = Uint8Array.from(T.t, (t) => Math.min(KS - 2, Math.max(0, (t * (KS - 1)) | 0))), Hh = Float32Array.from(T.t, (t, i) => t * (KS - 1) - A[i]), F = new Float32Array(KS * 9);
    return {
      geo: g,
      // C: eleven points (an array of numbers, three for each), S which way its side lies
      lay(i, C, sx, sy, sz, w) {
        for (let k = 0; k < KS; k++) {
          const a = Math.max(0, k - 1) * 3, b = Math.min(KS - 1, k + 1) * 3, o = k * 9; let tx = C[b] - C[a], ty = C[b + 1] - C[a + 1], tz = C[b + 2] - C[a + 2], l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l;
          const d = sx * tx + sy * ty + sz * tz; let x = sx - d * tx, y = sy - d * ty, z = sz - d * tz; l = Math.sqrt(x * x + y * y + z * z) || 1; x /= l; y /= l; z /= l;
          F[o] = C[k * 3]; F[o + 1] = C[k * 3 + 1]; F[o + 2] = C[k * 3 + 2]; F[o + 3] = x; F[o + 4] = y; F[o + 5] = z; F[o + 6] = ty * z - tz * y; F[o + 7] = tz * x - tx * z; F[o + 8] = tx * y - ty * x;
        }
        for (let v = 0, o = i * N * 3; v < N; v++, o += 3) { const a = A[v] * 9, b = a + 9, h = Hh[v], j = 1 - h, X0 = T.x[v] * w, Y0 = T.y[v] * w, p = T.nx[v], q = T.ny[v]; for (let c = 0; c < 3; c++) { const s = F[a + 3 + c] * j + F[b + 3 + c] * h, f = F[a + 6 + c] * j + F[b + 6 + c] * h; pos[o + c] = F[a + c] * j + F[b + c] * h + s * X0 + f * Y0; nor[o + c] = s * p + f * q; } }
      },
      done() { ps.needsUpdate = nr.needsUpdate = true; },
    };
  }
  const SPIN = [0, 0.05, -0.86];   // (where the thread comes from, in the hind body's space)
  const spiderGeo = () => gk('jk_spider', () => {
    const S = SS(), Gm = {}, ab = Math.abs;
    // the fore body: a shield of pale hair, its middle furrowed, the head raised before it, the hips of the legs round it
    const fore = (x, y, z) => {
      const ax = ab(x), a = Math.atan2(ax, z); let d = S.ell(x, y, z, 0, 0.0, -0.01, 0.185, 0.095, 0.235); d = S.smin(d, S.ell(x, y, z, 0, 0.045, 0.185, 0.115, 0.095, 0.12), 0.06); d += 0.018 * Math.exp(-Math.pow(a - 1.1, 2) * 20) * (y > 0 ? 1 : 0) * c01(1 - ab(Math.hypot(x, z) - 0.13) * 9);
      d = S.smax(d, -S.ell(x, y, z, 0, 0.105, -0.04, 0.016, 0.03, 0.05), 0.02); for (const [g] of LG) d = S.smin(d, S.sph(ax, y, z, sin(g) * 0.185, -0.025, cos(g) * 0.19 - 0.01, 0.052), 0.025);
      return d - 0.004 * (vn(x * 60, y * 60, z * 60) - 0.5) * 2;
    };
    Gm.fore = sculpt(fore, [-0.3, -0.15, -0.3], [0.3, 0.18, 0.34], 0.0108, (x, y, z, nx, ny, nz, o) => { const h = vn(x * 70, y * 70, z * 24), k = 0.6 + 0.65 * h, top = c01(ny * 2.2), m = c01((0.05 - ab(x)) * 22) * c01((z + 0.2) * 9) * c01((0.16 - z) * 12); for (let i = 0; i < 3; i++) o[i] = lerp(BLACK[i] * 1.3, lerp(ASH[i], BLACK[i], m * 0.8), top) * k; }, 4);
    // eight eyes: two great ones ahead, two above them, two to either side
    Gm.eyes = cmerge([[0.031, 0.062, 0.297, 0.0235], [-0.031, 0.062, 0.297, 0.0235], [0.04, 0.108, 0.268, 0.0155], [-0.04, 0.108, 0.268, 0.0155], [0.083, 0.078, 0.255, 0.0135], [-0.083, 0.078, 0.255, 0.0135], [0.088, 0.112, 0.212, 0.0115], [-0.088, 0.112, 0.212, 0.0115]].map(([x, y, z, r]) => xf(new THREE.SphereGeometry(r, 10, 8), [x, y, z])));
    // a jaw (the right one; its pivot at its root) and its fang, a feeler
    const jaw = sculpt((x, y, z) => S.smin(S.ell(x, y, z, 0, -0.075, 0.012, 0.043, 0.095, 0.05), S.sph(x, y, z, 0, 0, -0.01, 0.04), 0.03) - 0.003 * (vn(x * 90, y * 90, z * 90) - 0.5), [-0.07, -0.19, -0.07], [0.07, 0.06, 0.08], 0.0095, (x, y, z, nx, ny, nz, o) => { const k = 0.7 + 0.6 * vn(x * 80, y * 30, z * 80), q = c01((y + 0.055) * 16); for (let i = 0; i < 3; i++) o[i] = lerp(BLACK[i] * 1.2, RUST[i], q * 0.85) * k; }, 5);
    const fang = paint(limb([[0, -0.15, 0.03], [0.008, -0.2, 0.05], [0.006, -0.245, 0.03], [-0.002, -0.275, -0.01]], (t) => 0.0155 * (1 - t) + 0.0012, 9, 7), (x, y, z, nx, ny, nz, o) => { const k = c01((-0.17 - y) * 14); o[0] = lerp(0.1, 0.42, k * k); o[1] = lerp(0.06, 0.14, k * k); o[2] = lerp(0.05, 0.05, k); }, 5);
    Gm.jaw = cmerge([jaw, fang]);
    Gm.palp = paint(limb([[0, 0, 0], [0.05, 0.05, 0.1], [0.06, 0.02, 0.2], [0.04, -0.13, 0.25]], (t) => 0.021 * (1 - 0.35 * t) + 0.01 * Math.exp(-Math.pow((t - 0.93) * 9, 2)), 12, 6, 0.1), (x, y, z, nx, ny, nz, o) => { const b = (z * 11 + y * 4) % 1 > 0.6 ? 1 : 0, k = 0.7 + 0.5 * vn(x * 70, y * 70, z * 70); for (let i = 0; i < 3; i++) o[i] = lerp(BLACK[i] * 1.3, OCHRE[i], b * 0.85) * k; }, 5);
    // the hind body: long, high in the shoulder, in bands of black and ochre, red beneath at its sides; the spinnerets at its end
    const hump = (z) => 0.055 * Math.exp(-Math.pow((z + 0.24) * 6, 2));
    const hind = (x, y, z) => { let d = S.ell(x, y, z, 0, 0.055 + hump(z), -0.43, 0.215 + 0.03 * sin((z + 0.2) * 5), 0.205, 0.405); d = S.smin(d, S.cone(x, y, z, 0, 0.0, 0.0, 0, 0.03, -0.12, 0.034, 0.07), 0.05); for (const s of [-1, 1]) d = S.smin(d, S.cone(x, y, z, s * 0.026, 0.035, -0.78, s * 0.03, 0.045, -0.872, 0.03, 0.014), 0.02); for (let i = 0; i < 4; i++) d += 0.008 * Math.exp(-Math.pow((ab(x) - 0.07) * 50, 2) - Math.pow((z + 0.22 + i * 0.13) * 50, 2)) * (y > 0 ? 1 : 0); return d - 0.004 * sin(z * 46) * c01(ny0(y)) - 0.003 * (vn(x * 50, y * 50, z * 50) - 0.5) * 2; };
    const ny0 = (y) => 1 - ab(y) * 3;
    Gm.hind = sculpt(hind, [-0.29, -0.2, -0.9], [0.29, 0.34, 0.06], 0.0138, (x, y, z, nx, ny, nz, o) => {
      const w = z * 7.4 + 0.55 * Math.pow(ab(x) * 5, 1.5) + 0.35 * (fbm(x * 9, y * 9, z * 9) - 0.5) * 2, f = w - Math.floor(w), q = c01(Math.min(f - 0.34, 0.98 - f) * 16) * c01((y + 0.03 + 0.05 * sin(z * 20)) * 20), k = 0.68 + 0.6 * vn(x * 60, y * 60, z * 60), r = c01((0.06 - ab(y + 0.045 + 0.02 * sin(z * 30))) * 26) * c01((ab(x) - 0.1) * 20) * c01((z + 0.72) * 9) * c01((-0.16 - z) * 12), sp = vn(x * 34 + 3, y * 34, z * 34) > 0.8 ? 0.7 : 0;
      for (let i = 0; i < 3; i++) { let c = lerp(lerp(BLACK[i], TEAL[i], 0.5), OCHRE[i], q * (1 - sp * 0.6)); c = lerp(c, RUST[i], r * 0.9); if (ny < -0.45) c = lerp(c, BLACK[i], 0.6); o[i] = c * k; }
    }, 3.4);
    // its hair: thin spines standing off it, paler at their ends
    const hr = []; const hair = (n, sd, at, l) => { const ps = [], nr = [], cs = []; for (let i = 0; i < n; i++) { const q = at(i + sd); if (!q) continue; const [p, d] = q, L = l * (0.6 + 0.8 * hsh(i * 3 + sd)), s = V().crossVectors(d, UP).normalize().multiplyScalar(0.0042), e = p.clone().addScaledVector(d, L); e.z -= L * 0.45; for (const [a, c] of [[p.clone().add(s), 0.1], [p.clone().sub(s), 0.1], [e, 0.5]]) { ps.push(a.x, a.y, a.z); nr.push(d.x, d.y, d.z); cs.push(c * c, c * c * 0.9, c * c * 0.62); } } const g = new THREE.BufferGeometry(), M3 = ps.length / 3; for (const [k, v] of [['position', ps], ['normal', nr], ['color', cs]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(M3 * 2), 2)); return g; };
    Gm.hair = hair(230, 1, (i) => { const a = hsh(i) * TAU, u = 1.9 * hsh(i + 500) - 0.95, r = Math.sqrt(1 - u * u), d = V(cos(a) * r, sin(a) * r, u); if (d.y < -0.35) return null; return [V(d.x * 0.205, 0.055 + hump(-0.43 + d.z * 0.4) + d.y * 0.2, -0.43 + d.z * 0.39), d.clone().setZ(d.z * 0.5).normalize()]; }, 0.075);
    Gm.hair2 = hair(120, 900, (i) => { const a = hsh(i) * TAU, r = Math.sqrt(hsh(i + 300)); return [V(cos(a) * r * 0.17, 0.085 * Math.sqrt(1 - r * r * 0.8) - 0.005, sin(a) * r * 0.21), V(cos(a) * r, 1, sin(a) * r).normalize()]; }, 0.05);
    return named(Gm);
  });
  const threadGeo = () => gk('jk_thread', () => { const g = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).toNonIndexed(); g.translate(0, 0.5, 0); g.name = 'thread'; return paint(g, flatC([0.86, 0.87, 0.84])); });
  B.jkspider = function (root, M) {
    const Gm = spiderGeo(), J = { root, disc: joint(root, 0, BY, 0) }; J.body = J.spine = J.disc; J.head = joint(J.disc); J.hind = joint(J.disc, 0, 0.01, -0.2);
    const hide = coat(M.skin, 'chitin', { roughness: 0.66 }), limbM = coat(M.sec, 'chitin', { roughness: 0.5 }), hairM = mkMat(M, { roughness: 0.9, side: THREE.DoubleSide }, null), silk = mkMat(M, { roughness: 0.5 }, null); silk.emissive.setHex(0x3a3c3a); hairM.name = 'hair';
    put(J.head, Gm.fore, hide); const ey = put(J.head, Gm.eyes, M.eye); ey.castShadow = false; put(J.hind, Gm.hind, hide); put(J.hind, Gm.hair, hairM).castShadow = false; put(J.head, Gm.hair2, hairM).castShadow = false;
    J.jaws = [-1, 1].map((s) => { const j = joint(J.head, s * 0.043, 0.0, 0.265); j.s = s; put(j, s < 0 ? Gm.jaw : gk('jk_jawL', () => flipX(Gm.jaw)), limbM); return j; });
    J.palps = [-1, 1].map((s) => { const j = joint(J.head, s * 0.085, -0.005, 0.22); j.s = s; put(j, s > 0 ? Gm.palp : gk('jk_palpL', () => flipX(Gm.palp)), limbM); return j; });
    const legs = legs8(), lm = put(root, legs.geo, limbM); lm.frustumCulled = false; const th = put(root, threadGeo(), silk); th.visible = false; th.castShadow = false; th.frustumCulled = false;
    const b = feeder(), ck = {}, st = { ph: Math.random(), hg: 0, fa: 0, fb: 0, sp: 0, ss: 0, dr: 0, ds: 0, fl: 0 }, tips = [...Array(8)].map(() => V()), C = new Float32Array(KS * 3), h0 = V(), kn = V(), an = V(), tp = V(), ht = V(), q1 = V(), sd = V(), q0 = new THREE.Quaternion(); let last = { t: 0 }; b.threadK = 0;
    const SEQ = [0, 0.5, 0.12, 0.62, 0.5, 0, 0.62, 0.12];
    function lay(i, W) { const s = i < 4 ? -1 : 1, g = LG[i % 4][0] * s; sd.set(cos(g), 0, -sin(g)); if (W) sd.transformDirection(J.disc.matrix); legs.lay(i, C, sd.x, sd.y, sd.z, LEGW); }
    // the eleven points: hip, over the knee (the fourth), down to the ankle (the eighth), the tip
    const line = (arch) => { for (let k = 0; k < KS; k++) { let a, c, u; if (k <= 4) { a = h0; c = kn; u = k / 4; } else if (k <= 8) { a = kn; c = an; u = (k - 4) / 4; } else { a = an; c = tp; u = (k - 8) / 2; } const y = k > 0 && k < 4 ? arch * sin(u * PI) : 0; C[k * 3] = lerp(a.x, c.x, u); C[k * 3 + 1] = lerp(a.y, c.y, u) + y; C[k * 3 + 2] = lerp(a.z, c.z, u); } };
    function pose(a, dt, act) {
      const t = (a.t || 0) + b.seed, k = act ? act.k : '', w = act ? act.w : 0, s = act ? act.s : -1, on = s >= 0, fl = a.flinch || 0;
      const go = (n, v, q) => (st[n] = dt > 0 ? U.damp(st[n], v, q || 18, dt) : act && !dt ? v : st[n]);
      const hg = go('hg', b.hang ? 1 : 0, 7), fa = go('fa', k === 'fang' && !on ? seg(w, 0, 0.65) : 0, 20), fb = go('fb', k === 'fang' && on ? 1 - seg(s, 0.16, 0.45) : 0, 34), sp = go('sp', k === 'venom' && !on ? seg(w, 0, 0.7) : 0), ss = go('ss', k === 'venom' && on ? 1 - seg(s, 0.3, 0.6) : 0, 30);
      const dr = go('dr', k === 'drop' && !on ? seg(w, 0, 0.7) : 0), air = k === 'drop' && on && !b.landed, ds = go('ds', air ? 1 : 0, 16), ld = k === 'drop' && on && b.landed ? Math.exp(-(s - b.landed) * 5) : 0, lie = go('fl', b.flop > 0 ? 1 : 0, 11), sg = b.sk, fr = b.fk;
      const gr = (1 - hg) * (1 - ds), v = b.v, g1 = c01(v / 0.8) * gr, A = cl(0.1 + v * 0.045, 0, 0.34); if (dt > 0) st.ph += dt * (v > 0.15 ? v / (4 * A) : 0) * gr;
      const ux = v > 0.05 ? b.sd / v : 0, uz = v > 0.05 ? b.fw / v : 0, br = sin(t * 1.9);
      // the body slung low between the knees; on the thread, head down and turned up to look at you
      J.disc.position.set(0.012 * sin(t * 1.1), BY + 0.012 * br + 0.025 * g1 * sin(st.ph * TAU * 2) + 0.06 * fa - 0.16 * fb - 0.1 * ld * 2 - 0.1 * sg - 0.12 * fr - 0.05 * fl, 0.0 - 0.16 * fa + 0.5 * fb - 0.1 * sp);
      J.disc.rotation.set((-0.08 - 0.5 * fa + 0.3 * fb - 0.22 * sp + 0.1 * ss + 0.2 * sg - 0.3 * fr - 0.2 * fl) * (1 - hg) + hg * (1.12 + 0.1 * sin(t * 0.9) - 0.25 * sp + 0.15 * dr) - 0.35 * ds, 0.05 * sin(st.ph * TAU) * g1 + hg * 0.16 * sin(t * 0.63), -0.06 * ux * g1 + 0.03 * sin(t * 1.3) + hg * 0.1 * sin(t * 1.15));
      if (lie > 0.01) { J.disc.rotation.x = lerp(J.disc.rotation.x, 0.1, lie); J.disc.rotation.z += (PI - 0.25) * lie; J.disc.position.y = lerp(J.disc.position.y, 0.32, lie); }
      J.head.rotation.set(-0.5 * hg - 0.1 * sp, 0.06 * sin(t * 0.8), 0); J.hind.rotation.set(0.16 + 0.03 * br - 0.25 * fa + 0.5 * sp * (1 - hg) - 0.3 * ss + 0.1 * sin(st.ph * TAU) * g1 - 0.25 * hg + 0.25 * ds, 0.06 * sin(t * 0.9 + 1) * (1 + g1), 0); J.hind.scale.setScalar(1 + 0.012 * br + 0.05 * sp);
      for (const j of J.jaws) { const o = Math.max(fa, sp * 0.8, dr, ds), tw = 0.05 * sin(t * 3.1 + j.s); j.rotation.set(-0.95 * o + 0.35 * fb + tw, 0, j.s * (0.34 * o + 0.03)); }
      for (const j of J.palps) j.rotation.set(0.14 * sin(t * 4.3 + j.s * 1.3) - 0.5 * fa - 0.3 * sp, 0, j.s * 0.12 * sin(t * 2.7));
      J.disc.updateMatrix();
      for (let i = 0; i < 8; i++) {
        const s1 = i < 4 ? -1 : 1, n = i % 4, [g0, R0] = LG[n], sway = 0.05 * sin(t * 0.9 + i * 1.7) * (1 - g1), g = (g0 + sway) * s1, sx = sin(g), cz = cos(g), fore = n === 0;
        h0.set(sin(g0 * s1) * 0.2, -0.02, cos(g0) * 0.2 - 0.01).applyMatrix4(J.disc.matrix);
        // where its tip stands, and the step
        const p = (st.ph + SEQ[i]) % 1, stn = p < 0.58, u = stn ? p / 0.58 : (p - 0.58) / 0.42, f = (stn ? 1 - 2 * u : -1 + 2 * sm(u)) * A * g1, up = stn ? 0 : 0.17 * g1 * sin(u * PI), R = R0 * (1 - 0.16 * fr + 0.14 * ld + 0.06 * sg);
        tp.set(sx * R + ux * f, 0.012 + up, cz * R + uz * f - 0.05);
        if (fl > 0.02) { tp.y += 0.1 * fl * (i % 2); tp.x *= 1 - 0.1 * fl; }
        if (fore) { if (fa > 0.01) tp.lerp(q1.set(s1 * 0.5, 1.5 + 0.03 * sin(t * 19 + i), 0.72), fa); if (fb > 0.01) tp.lerp(q1.set(s1 * 0.34, 0.2, 1.5), fb); if (sp > 0.01 && hg < 0.5) tp.lerp(q1.set(s1 * 0.85, 0.5, 1.15), sp * 0.8); }
        kn.lerpVectors(h0, tp, 0.42); kn.y = Math.max(h0.y, tp.y * 0.7) + 0.44 + up * 0.5 - 0.1 * ld - 0.14 * sg; if (fore && fa > 0) kn.y += 0.16 * fa; an.lerpVectors(kn, tp, 0.66); const ow = 0.13; an.x += sx * ow; an.z += cz * ow; an.y += 0.03;
        // hung: all eight held out round her, their ends drawn in; let go, flung wide
        if (hg > 0.01 || ds > 0.01) {
          const e = Math.max(hg, ds), wv = 0.07 * sin(t * 1.3 + i * 2.3), fold = ds > hg ? 0 : 0.22 * dr; const put1 = (o, r, y) => o.lerp(q1.set(sx * r, y, cz * r).applyMatrix4(J.disc.matrix), e);
          if (n === 3 && hg > ds) { put1(kn, 0.5, 0.3); put1(an, 0.62, 0.02 + wv); put1(tp, 0.5, 0.22 + wv); } else { put1(kn, 0.62 - fold, 0.3 + wv); put1(an, 1.12 - fold * 1.6, 0.1 + wv * 1.5); put1(tp, 1.22 - fold * 2, -0.14 + wv * 2 - 0.1 * ds); }
        }
        if (lie > 0.01) { const r = 0.5 + 0.14 * sin(t * 9 + i * 2); kn.lerp(q1.set(sx * 0.55, 0.62, cz * 0.55), lie); an.lerp(q1.set(sx * r, 0.95 + 0.1 * sin(t * 11 + i), cz * r), lie); tp.lerp(q1.set(sx * r * 0.7 + 0.1 * sin(t * 13 + i * 3), 1.12 + 0.12 * cos(t * 12 + i), cz * r * 0.7), lie); }
        line(0.05 * (1 - hg)); lay(i, hg > 0.5); tips[i].copy(tp);
      }
      legs.done();
      // the thread: from where it is spun straight up to what it hangs from
      const tk = b.hang ? 1 : 0; th.visible = tk > 0 && b.topY !== undefined; if (th.visible) { J.hind.updateMatrix(); ht.set(...SPIN).applyMatrix4(J.hind.matrix).applyMatrix4(J.disc.matrix); th.position.copy(ht); const L = Math.max(0.1, (b.topY - b.py) / b.s - ht.y); q1.set(-ht.x, L, -ht.z).normalize(); th.quaternion.setFromUnitVectors(UP, q1); const r = 0.0085 + 0.0016 * c01((b.camD || 0) / 8) * Math.min(4, (b.camD || 0) / 6); th.scale.set(r, L, r); }
    }
    // she drops where she stands, rolls on her back, and her legs draw in over her one after another
    let o1 = null; const D0 = V(), _eu = new THREE.Euler(-0.04, 0.25, PI - 0.3);
    function die(k) {
      if (!o1) { o1 = J.disc.quaternion.clone(); D0.copy(J.disc.position); } th.visible = false; const k1 = sm(c01(k / 0.38)), k2 = seg(k, 0.26, 1), tw = Math.exp(-k * 3) * sin(k * 46);
      root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); q0.setFromEuler(_eu); J.disc.quaternion.copy(o1).slerp(q0, k1); J.disc.position.set(D0.x, lerp(D0.y, 0.315, k1) + 0.16 * sin(k1 * PI), lerp(D0.z, 0, k1)); J.hind.rotation.set(lerp(0.16, 0.1, k2), 0, 0.15 * k2); J.hind.scale.setScalar(1 - 0.08 * k2); J.head.rotation.set(0.1, 0, 0); for (const j of J.jaws) j.rotation.set(-0.3 * (1 - k2) + 0.2, 0, j.s * 0.1); for (const j of J.palps) j.rotation.set(0.5 * k2, 0, 0);
      J.disc.updateMatrix();
      for (let i = 0; i < 8; i++) {
        const s1 = i < 4 ? -1 : 1, n = i % 4, g0 = LG[n][0], g = g0 * s1, x = -sin(g), z = cos(g), e = 0.84 * c01(k2 * 1.35 - 0.05 * ((i * 3) % 8)); h0.set(sin(g) * 0.2, -0.02, cos(g0) * 0.2 - 0.01).applyMatrix4(J.disc.matrix);
        q1.set(lerp(x * 0.62, x * 0.42, e), lerp(0.42, 0.62, e), lerp(z * 0.62, z * 0.42, e)); kn.copy(q1).lerp(ht.copy(h0).setY(h0.y + 0.4), 1 - k1); an.set(lerp(x * 1.1, x * 0.34, e) + 0.06 * tw, lerp(0.34, 0.86, e), lerp(z * 1.1, z * 0.34, e)); tp.set(lerp(x * 1.35, x * 0.1, e) + 0.1 * tw, lerp(0.06, 0.5 + 0.05 * (i % 3), e), lerp(z * 1.35, z * 0.12, e)); if (k1 < 1) { an.lerp(q1.copy(tips[i]).setY(tips[i].y + 0.25), 1 - k1); tp.lerp(tips[i], 1 - k1); }
        line(0.03); lay(i, false);
      } legs.done();
    }
    const whole = () => { o1 = null; };
    return {
      J, h: 1.25, r: 0.55, fa: { vy: 0, blood: 0x6a7a2a }, jk: b, noCore: true, core: { r: 0.2, o: V(0, BY, 0) },
      hits: [{ n: J.head, r: 0.15, part: 'head', o: V(0, 0.03, 0.17) }, { n: J.disc, r: 0.18, part: 'body', o: V(0, 0, -0.03) }, { n: J.hind, r: 0.215, part: 'body', o: V(0, 0.08, -0.28) }, { n: J.hind, r: 0.19, part: 'body', o: V(0, 0.06, -0.58) }],
      orn: { head: J.head, back: J.hind, backZ: [-0.7, -0.2], backY: 0.25 }, mats: [hairM, silk], own: [legs.geo], sag: true,
      animate(a) { const dt = clock(ck, a.t || 0); last = a; whole(); last.dt = dt; if (!b.mvOn) pose(a, dt, null); },
      strike(k, q) { if (b.mvOn) pose(last, last.dt || 0, { k, w: q.w, s: q.k }); },
      die(e) { die(c01(e.deathT / 1.05)); },
      down(k) { if (k > 0.002) die(k); else whole(); },
    };
  };

  // ================================================================ how they get about (where the foe is run)
  const H0 = () => MV.H, w0 = () => G.world, _a = V(), camD = (p) => p.distanceTo(G.camera.position);
  // ---- the tree that is still one. It is a foe like any other all the while (counted, marked, aimed at, hurt); it only keeps still
  const TR = { near: 5.6, t0: 6, t1: 14, late: 15, alone: 3, wake: 1.15, rest: 0.9 };
  const asleep = (e) => e._jt && e._jt.s !== 'up';
  const treeTick = (e, dt) => {
    const j = e._jt || (e._jt = { s: e.ally || e.custom ? 'up' : 'sleep', T: RN(TR.t0, TR.t1), t: 0, hp: e.hp + (e.shield || 0), al: 0, p: 0, x: e.pos.x, z: e.pos.z, yaw: e.yaw }); if (j.s === 'up') return false;
    const S = e.st || {}; j.t += dt; const mid = e.attackState && e.attackState.mid;
    if (e.attackState && mid !== 'wake') { j.s = 'up'; return false; }
    if (j.s === 'sleep') {
      // hurt or held, somebody near who can be seen, a while gone by, the others fallen, or its mark no player but what you defend
      const t = j.tgt; let up = e.hp + (e.shield || 0) < j.hp - 0.01 || S.stun > 0 || S.fear > 0 || S.frozen > 0 || S.root > 0 || e.kbT > 0 || j.t > j.T || (e._mv && e._mv.force && e._mv.force !== 'wake');
      if (!up && t) up = !t.isPlayer && !t.probe || e.hasLOS && !t.invisible && Math.hypot(t.pos.x - e.pos.x, t.pos.z - e.pos.z) < TR.near && Math.abs(t.pos.y - e.pos.y) < 3;
      j.c = (j.c || 0) - dt; if (!up && j.c <= 0) { j.c = 0.3; let n = 0; for (const o of E.list) if (o !== e && o.alive && o.isEnemy && !o.ally && !asleep(o)) n++; if (n <= 1 && j.t > TR.alone) { if (!(j.al > 0)) j.al = RN(0.4, 2.6); } else j.al = 0; }
      if (j.al > 0 && (j.al -= dt) <= 0) up = true;
      if (up) { j.s = 'wake'; j.p = 0; if (e._mv && e._mv.force && e._mv.force !== 'wake') j.s = 'up'; else if (e._mv) e._mv.force = 'wake'; e.atkCd = Math.min(e.atkCd, 0); }
    } else if (mid === 'wake') j.did = true;
    else { j.p += dt; if (j.did || j.p > 1.2) { j.s = 'up'; if (e._mv && e._mv.force === 'wake') e._mv.force = null; e.atkCd = Math.max(e.atkCd, TR.rest); return false; } }
    return true;
  };

  // ---- the spider's thread
  const WB = { max: 6.4, min: 2.3, down: 3.1, up: 3.7, let: 2.7, h0: 3.3, h1: 4.1, stay: 5.5, off: 0.15, lie: 1.25, gap: 9 };
  const web = (e) => e._jw || (e._jw = { s: 'floor', cd: RN(4, 8), t: 0, lie: 0, hp: 0 });
  // how far up it is clear over (x, y, z), for the whole of her, to L at most
  const clearUp = (e, L) => { const p = e.pos, r = Math.max(0.55, e.radius * 1.15), w = w0(); let h = 0; for (let y = 0.5; y <= L + 1e-6; y += 0.5) { if (!w.boxFree(p.x - r, p.y + 0.35, p.z - r, p.x + r, p.y + y + e.height, p.z + r)) break; h = y; } return h; };
  const cut = (e, c) => { c.s = 'fall'; c.t = 0; c.cd = RN(7, 11); if (e.attackState) { e.attackState = null; e.atk = 0; e.wind = 0; if (e.tele) { G.fx.endTelegraph(e.tele); e.tele = null; } } e.atkCd = Math.max(e.atkCd, WB.lie + 0.5); e.vel.set(0, -4.9, 0); e.grounded = false; };
  const HOLD = { x: 0, z: 0 };
  function aloft(e, c, dt) {
    const p = e.pos, st = e.st || {}, w = w0(), A = e.attackState; c.t += dt; e.vel.set(0, 0, 0); e.grounded = false; e.mv = 0; e.hitWallFlag = false; if (st.frozen > 0) return;
    const f = w.floorBelow(p.x, p.y + 0.3, p.z); if (!(f > -50)) { c.s = 'fall'; c.t = 0; return; }
    if (st.stun > 0 || st.fear > 0 || c.hp - e.hp > e.maxHp * WB.off) return cut(e, c); const sm0 = G.combat.speedMul ? G.combat.speedMul(e) : 1, go = Math.max(0.25, sm0) * dt, ease0 = Math.min(1, 0.25 + c.t * 2);
    if (c.s === 'up') { const y = p.y + WB.up * go * ease0, r = e.radius * 0.9; if (p.y >= c.y1 || !w.boxFree(p.x - r, p.y + 0.3, p.z - r, p.x + r, y + e.height, p.z + r)) { c.s = 'hang'; c.t = 0; e.atkCd = Math.min(e.atkCd, 0.5); } else p.y = y; return; }
    if (c.s === 'hang') { if (c.t > WB.stay && !A) { c.s = 'let'; c.t = 0; } return; }
    p.y -= (c.s === 'down' ? WB.down : WB.let) * go * ease0; if (p.y <= f + 0.02) { p.y = f; c.s = 'floor'; c.t = 0; c.cd = RN(6, 10); e.grounded = true; e.atkCd = Math.max(e.atkCd, 0.5); }
  }
  const move0 = EP.decideMove, phys0 = EP.physics, up0 = EP.update, try0 = EP.tryAttack;
  EP.tryAttack = function (tgt, toT, d) { if (this.def.jk === 'tree' && (!this._jt || asleep(this) && !(this._jt.s === 'wake' && this._mv && this._mv.force === 'wake'))) return; return try0.call(this, tgt, toT, d); };
  // she comes down on her thread from as high as there is room, if there is enough
  EP.update = function (dt) {
    if (this.def.jk === 'spider' && !this._jw && !this.dying) {
      const c = web(this); if (this.state === 'spawn' && !this.ally && !this.custom && !this.boss) { const h = clearUp(this, WB.max); if (h >= WB.min) { c.s = 'down'; c.hp = this.hp; this.pos.y += h; this.state = 'chase'; this.stateT = 0; this.model.inner.position.y = 0; this.model.group.scale.setScalar(1); this.atkCd = Math.max(this.atkCd, 0.6); this.updateHits(); } }
    }
    return up0.call(this, dt);
  };
  EP.decideMove = function (tgt, toT, d, dt) {
    const k = this.def.jk; if (!k) return move0.call(this, tgt, toT, d, dt);
    if (k === 'tree') { if (this._jt) this._jt.tgt = tgt; if (this._jt && asleep(this)) return HOLD; return move0.call(this, tgt, toT, d, dt); }
    const c = web(this); c.d = d; if (c.lie > 0) { this.atkCd = Math.max(this.atkCd, 0.35); return HOLD; } if (c.s !== 'floor') return HOLD;
    c.cd -= dt; if (c.cd <= 0 && this.hasLOS && this.grounded && !this._deep && tgt.isPlayer && d > 1 && d < 14) { c.cd = 1.5; const h = clearUp(this, WB.h1); if (h >= 2.9) { c.s = 'up'; c.t = 0; c.hp = this.hp; c.y1 = this.pos.y + Math.min(h, RN(WB.h0, WB.h1)); this.vel.set(0, 0, 0); return HOLD; } }
    return move0.call(this, tgt, toT, d, dt);
  };
  EP.physics = function (dt, mx, mz, speed) {
    const k = this.def.jk; if (!k) return phys0.call(this, dt, mx, mz, speed);
    if (k === 'tree') { if (!treeTick(this, dt)) return phys0.call(this, dt, mx, mz, speed); const j = this._jt; this.yaw = j.yaw; this.vel.x = this.vel.z = 0; const r = phys0.call(this, dt, 0, 0, 0); this.pos.x = j.x; this.pos.z = j.z; this.mv = 0; return r; }
    const c = web(this); if (c.lie > 0) { c.lie -= dt; mx = mz = 0; }
    if (c.s === 'floor') return phys0.call(this, dt, mx, mz, speed);
    if (c.s !== 'fall' && c.s !== 'drop') { aloft(this, c, dt); return; }
    const r = phys0.call(this, dt, mx, mz, speed); c.t += dt; if (this.grounded || c.t > 4) { if (c.s === 'fall') c.lie = WB.lie; c.s = 'floor'; c.t = 0; if (!(c.cd > 3)) c.cd = RN(7, 11); } return r;
  };

  // ---------------------------------------------------------------- what every screen makes of it
  const floorGap = (e) => { const f = w0() && w0().floorBelow ? w0().floorBelow(e.pos.x, e.pos.y + 0.3, e.pos.z) : e.pos.y; return f > -50 ? e.pos.y - f : 0; };
  const SEEN = {
    tree(e, b, dt) {
      const j = e._jt; b.age = (b.age || 0) + dt; if (b.v > 0.3) b.mvd = (b.mvd || 0) + dt; else b.mvd = 0;
      if (j) b.still = j.s !== 'up'; else { if (b.mvOn || b.mvd > 0.15 || b.hurt > 0.002 || e.ally || e.custom || b.age > TR.late + 1.5) b.up = true; b.still = !b.up; }
      if (b.mv === 'wake') b.still = false; if (b.still) { e.barLOS = false; b.hid = true; } else if (b.hid) { b.hid = false; e.barLOS = undefined; }
    },
    spider(e, b, dt) {
      const c = e._jw; b.age = (b.age || 0) + dt; b.gap = e.state === 'spawn' ? 0 : floorGap(e); const was = b.hang, dr = b.mv === 'drop' && e._mv.ph > 0;
      if (c) { b.hang = c.s === 'down' || c.s === 'up' || c.s === 'hang' || c.s === 'let'; b.flop = c.lie; if (c.s === 'fall') b.cutT = 0.3; }
      else {
        b.hT = b.gap > 0.7 && Math.abs(b.vy) < 4.3 && !dr ? (b.hT || 0) + dt : 0; b.hang = !dr && (b.hT > 0.12 || was && b.gap > 0.15 && b.vy > -4.4); if (was && !b.hang && b.gap > 0.5 && !dr) b.cut = true; if (dr) b.cut = false;
        if (b.flop > 0) b.flop -= dt; if (b.cut && b.gap < 0.2) { b.cut = false; b.flop = WB.lie; }
      }
      if (b.hang && !was || b.topY === undefined) { const h = w0() && w0().raycast ? w0().raycast(_a.set(e.pos.x, e.pos.y + e.height * 0.8, e.pos.z), UP, WB.gap) : null; b.topY = h ? e.pos.y + e.height * 0.8 + h.t : e.pos.y + e.height + WB.gap; }
      if (was && !b.hang && (b.cut || c && c.s === 'fall')) { SND.snap(e.centerPos()); silkBits(e); } if (b.flop > 0 && !(b.fl0 > 0)) { SND.thud(e.pos.clone(), 0.9); FX().dust(_a.copy(e.pos).setY(e.pos.y + 0.05), V(0, 0.2, 0), 0x6a6250, 5); } b.fl0 = b.flop;
      if (b.hang && !was && b.age > 0.3) SND.silk(e.centerPos(), 1); if (dr) { if (b.gap > 0.35) b.was = true; if (b.was && b.gap < 0.2 && !b.landed) b.landed = Math.max(0.01, e._mv.pt); } else { b.landed = 0; b.was = false; }
      b.camD = camD(e.pos); const s = (b.hang || !c && b.gap > 0.7) && b.age < 0.5 ? sm(c01(b.age / 0.45)) : 1, R = e.model.J.root; if (b.s0 === undefined) b.s0 = R.scale.x; R.scale.setScalar(b.s0 * Math.max(0.02, s));
    },
  };
  const silkBits = (e) => { const c = e.centerPos(); for (let i = 0; i < 9; i++) FX().norm.spawn(c.x, c.y + 0.3 + i * 0.25, c.z, RN(-0.4, 0.4), RN(-0.2, 0.8), RN(-0.4, 0.4), 0.7, 0.03, 0.05, 0.8, 0.82, 0.78, 0.6, 1.2, 2); };

  // ---------------------------------------------------------------- how they sound (made here of audio.js's pieces)
  const mk = (pos, dur, vol, fn, wet) => { if (G.sfx && G.sfx.make) G.sfx.make(pos, dur, vol, fn, wet); };
  // old wood under strain: a run of small dry slips, slowing, over a groan
  const creak = (k, t, d, g, f) => { const n = Math.round(d * 34); for (let i = 0; i < n; i++) { const u = i / n, q = t + d * Math.pow(u, 0.8 + 0.3 * Math.random()); k.nz({ t: q, f: [['bandpass', k.vr(f * (0.8 + 0.5 * sin(u * 3)), 0.12), 9]], g: g * (0.5 + 0.6 * Math.random()), a: 0.0006, d: 0.016 }); } k.tn({ t, type: 'sawtooth', lp: f * 1.1, f0: f * 0.16, f1: f * 0.21, fd: d, g: g * 0.16, a: d * 0.3, d: d * 0.7 }); };
  const crack = (k, t, g, f) => { k.nz({ t, f: [['bandpass', f || 1700, 1.1]], g, a: 0.0004, d: 0.035 }); k.nz({ t: t + 0.006, buf: 'brown', f: [['lowpass', 900]], g: g * 0.9, a: 0.001, d: 0.07 }); k.nz({ t: t + 0.03, f: [['bandpass', (f || 1700) * 1.6, 3]], g: g * 0.4, a: 0.0005, d: 0.02 }); };
  const thump = (k, t, g, f) => { k.nz({ t, buf: 'brown', f: [['lowpass', f || 320]], g, a: 0.002, d: 0.16 }); k.tn({ t, type: 'sine', f0: 92, f1: 44, fd: 0.12, g: g * 0.5, a: 0.002, d: 0.16 }); };
  const leaves = (k, t, d, g) => { k.nz({ t, buf: 'pink', f: [['highpass', 2600]], g: g * 0.6, a: d * 0.4, d: d * 0.6 }); for (let i = 0; i < 7; i++) k.nz({ t: t + d * Math.random(), f: [['bandpass', k.vr(4200, 0.3), 3]], g: g * 0.5, a: 0.002, d: 0.02 }); };
  const swish = (k, t, d, g, f) => k.nz({ t, buf: 'pink', f: [['bandpass', f * 0.6, 1.1, f * 1.7, d * 0.5]], g, a: d * 0.45, d: d * 0.55 });
  const ticks = (k, t, d, n, g) => { for (let i = 0; i < n; i++) k.nz({ t: t + d * (i + Math.random() * 0.7) / n, f: [['bandpass', k.vr(3600, 0.3), 9]], g: g * (0.5 + 0.5 * Math.random()), a: 0.0004, d: 0.006 }); };
  const chirr = (k, t, d, g) => { for (let i = 0; i < d * 60; i++) k.nz({ t: t + i / 60, f: [['bandpass', k.vr(2300, 0.08), 5]], g: g * sin(PI * i / (d * 60)) * (i % 2 ? 1 : 0.5), a: 0.002, d: 0.009 }); k.nz({ t, buf: 'pink', f: [['bandpass', 900, 2]], g: g * 0.4, a: d * 0.3, d: d * 0.7 }); };
  const SND = {
    groan(pos, v) { mk(pos, 1, 0.5 * v, (k) => { creak(k, k.t, k.vr(0.6, 0.2), 0.8, k.vr(620, 0.15)); }); },
    hush(pos) { mk(pos, 0.9, 0.3, (k) => { creak(k, k.t, k.vr(0.35, 0.3), 0.6, k.vr(760, 0.2)); leaves(k, k.t + 0.1, 0.5, 0.3); }); },
    step(pos, v) { mk(pos, 0.35, 0.42 * v, (k) => { thump(k, k.t, 0.8, 300); creak(k, k.t + 0.04, 0.16, 0.3, 700); }); },
    fellDown(pos) { mk(pos, 1.4, 0.8, (k) => { crack(k, k.t, 1, 1300); creak(k, k.t + 0.06, 0.85, 0.9, 520); }); },
    lies(pos) { mk(pos, 0.9, 0.9, (k) => { thump(k, k.t, 1, 420); for (let i = 0; i < 5; i++) crack(k, k.t + 0.01 + i * 0.05 * (1 + Math.random()), 0.7 - i * 0.1, k.vr(1900, 0.3)); leaves(k, k.t + 0.05, 0.6, 0.7); }); },
    crawl(pos, v) { mk(pos, 0.1, 0.18 * v, (k) => ticks(k, k.t, 0.07, 3, 0.8)); },
    chirr(pos, v) { mk(pos, 0.7, 0.4 * v, (k) => { chirr(k, k.t, k.vr(0.42, 0.2), 0.8); ticks(k, k.t + 0.1, 0.3, 6, 0.4); }); },
    silk(pos, v) { mk(pos, 0.6, 0.3 * v, (k) => { swish(k, k.t, 0.5, 0.5, 2600); ticks(k, k.t, 0.4, 7, 0.35); }); },
    snap(pos) { mk(pos, 0.3, 0.6, (k) => { k.tn({ t: k.t, type: 'triangle', f0: 1500, f1: 300, fd: 0.06, g: 0.4, a: 0.0006, d: 0.09 }); crack(k, k.t, 0.5, 3000); }); },
    thud(pos, v) { mk(pos, 0.45, 0.6 * v, (k) => { thump(k, k.t, 0.9, 480); ticks(k, k.t + 0.03, 0.2, 8, 0.6); }); },
    dies(pos) { mk(pos, 1, 0.7, (k) => { chirr(k, k.t, 0.3, 1); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 1500, 1.2, 500, 0.6]], g: 0.7, a: 0.02, d: 0.6 }); ticks(k, k.t + 0.35, 0.5, 12, 0.5); }); },
  };
  if (G.sfx && G.sfx.monster) {
    const mon0 = G.sfx.monster, die0 = G.sfx.monsterDie;
    G.sfx.monster = function (pos, kind, pitch, vol) { if (kind === 'jktree') return SND.groan(pos, vol || 1); if (kind === 'jkspider') return SND.chirr(pos, vol || 1); return mon0.apply(this, arguments); };
    G.sfx.monsterDie = function (pos, kind) { if (kind === 'jktree') return SND.fellDown(pos); if (kind === 'jkspider') return SND.dies(pos); return die0.apply(this, arguments); };
  }

  // ---------------------------------------------------------------- what comes off them, on every screen
  const chips = (p, n, v, up) => { for (let i = 0; i < n; i++) { const a = RN(0, TAU), q = v * RN(0.3, 1), l = Math.random() < 0.4; FX().drops.spawn(p.x + RN(-0.12, 0.12), p.y + RN(-0.1, 0.1), p.z + RN(-0.12, 0.12), sin(a) * q, RN(0.3, 1) * up, cos(a) * q, RN(0.5, 0.9), RN(0.012, 0.03), l ? 0.55 : 0.2, l ? 0.42 : 0.16, l ? 0.26 : 0.12, 9.8, 0.4, 0.03); } };
  // dead leaves and dust, slow on their way down
  const litter = (p, n, r) => { for (let i = 0; i < n; i++) FX().norm.spawn(p.x + RN(-r, r), p.y + RN(-0.3, 0.3), p.z + RN(-r, r), RN(-0.4, 0.4), RN(-0.7, -0.1), RN(-0.4, 0.4), RN(1, 1.9), 0.045, 0.03, 0.4, 0.27, 0.12, 0.9, 0.5, 1.4); };
  const dust = (p, n) => FX().dust(_a.copy(p).setY(p.y + 0.05), V(0, 0.25, 0), 0x5a4a36, n);
  const AMB = {
    tree(e, dt, near) {
      const b = e.model.jk; if (b.still) { b.cT = (b.cT === undefined ? RN(0.8, 3) : b.cT) - dt; if (b.cT <= 0) { b.cT = RN(2.6, 5); if (camD(e.pos) < 20) SND.hush(e.centerPos()); litter(_a.copy(e.pos).setY(e.pos.y + 2.5), 3, 0.5); } return; }
      b.stp = (b.stp || 0) + b.v * dt; if (b.stp > 0.95) { b.stp = 0; if (camD(e.pos) < 24) SND.step(e.pos, 1); if (near) dust(e.pos, 2); } if (near && b.hurt > 0.4 && Math.random() < dt * 2.5 * b.hurt) chips(e.centerPos(), 1, 0.5, 0.3);
    },
    spider(e, dt, near) { const b = e.model.jk; b.stp = (b.stp || 0) + b.v * dt; if (b.stp > 0.5 && !b.hang) { b.stp = 0; if (camD(e.pos) < 16) SND.crawl(e.pos, 0.8 + 0.2 * Math.random()); } if (b.hang && near) { b.cT = (b.cT || 0) - dt; if (b.cT <= 0) { b.cT = RN(0.9, 1.8); SND.silk(e.centerPos(), 0.6); } } },
  };
  const DFX = {
    tree(e, T0, T) { if (camD(e.pos) > 45) return; if (T0 <= 0) { chips(e.centerPos(), 14, 2.4, 2.4); litter(e.centerPos(), 8, 0.6); } if (T0 < 0.94 && T >= 0.94) { const f = V(-sin(e.yaw), 0, -cos(e.yaw)); SND.lies(e.pos.clone()); for (let i = 0; i < 4; i++) { const p = e.pos.clone().addScaledVector(f, 0.3 + i * 0.6); dust(p, 4); chips(p.setY(p.y + 0.15), 5, 1.8, 1.6); } } },
    spider(e, T0, T) { if (camD(e.pos) > 45) return; if (T0 <= 0) for (let i = 0; i < 12; i++) { const c = e.centerPos(), a = RN(0, TAU), v = RN(0.6, 2.2); FX().drops.spawn(c.x, c.y, c.z, sin(a) * v, RN(0.5, 2), cos(a) * v, 0.7, RN(0.012, 0.024), 0.42, 0.5, 0.14, 9.8, 0.3, 0.03); } if (T0 < 0.4 && T >= 0.4) { SND.thud(e.pos.clone(), 0.7); dust(e.pos, 4); } },
  };
  const an0 = EP.animate, ud0 = EP.updateDeath;
  EP.animate = function (dt) {
    const b = this.model && this.model.jk, k = this.def.jk; if (!b || !k) return an0.call(this, dt);
    feed(this, b, dt); SEEN[k](this, b, dt); const r = an0.call(this, dt);
    if (dt > 0 && this.alive && !this.dying && this.state !== 'spawn') { const d = camD(this.pos); if (d < 45) AMB[k](this, dt, d < 26); }
    return r;
  };
  EP.updateDeath = function (dt) { const T0 = this.deathT, r = ud0.call(this, dt), f = this.model && this.model.jk && DFX[this.def.jk]; if (f && !this.removed) f(this, T0, this.deathT); return r; };

  // ================================================================ their blows (foemoves.js)
  const H = MV.H, WARN = 0xff6040, strike = (id) => (e, J, q) => { const f = e.model.strike; if (f) f(id, { w: q.w, k: q.ph ? q.k : -1 }); };
  const lvl = (toT, h) => Math.abs(toT.y) < h, dirTo = (toT) => H.flat(toT.x, toT.z), SZ = (e) => e.model.scale || 1, yawTo = (e, A) => { e.yaw += U.wrapAngle(A.yaw - e.yaw) * 0.3; };
  // what flies: a bough broken off, turning end over end; a gob of venom with its tail
  if (MV.shotShape) {
    MV.shotShape('jkbranch', () => { const L = []; bough(L, 77, [0, -0.42, 0], [0.15, 1, 0.1], 0.86, 0.036, 1, 0); return [{ g: cmerge(L), m: 'wood' }]; });
    MV.shotShape('jkvenom', () => { const g = new THREE.SphereGeometry(0.095, 12, 9), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), k = z < 0 ? 1 + z * 6 : 1; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, z < 0 ? z * 2.6 : z); } g.computeVertexNormals(); const c = new THREE.SphereGeometry(0.045, 8, 6); return [{ g: c, m: 'acidB' }, { g, m: 'acid' }]; });
  }
  const C0 = G.combat, cu0 = C0.update;
  C0.update = function () { const r = cu0.apply(this, arguments); for (const p of C0.projectiles) if ((p.look || p.kind) === 'jkbranch' && p.mesh && !p.stuck) for (const c of p.mesh.children) c.rotation.x = p.t * 11; return r; };
  const lob = (from, to, v, g) => { const d = to.clone().sub(from), T = Math.max(0.12, d.length() / v); return V(d.x / T, d.y / T + 0.5 * g * T, d.z / T); };
  const send = (e, kind, from, at, v, g, k, life) => { const q = lob(from, at, v, g), s = q.length(); H.shoot(e, kind, from, q.divideScalar(s), s, { grav: g, dmg: e.dmg * k, radius: 0.21, life: life || 3 }); };

  // ------------------------------------------------ the tree
  // wake: no blow: its bark cracks, its boughs come down, its eyes light
  MV.S.treeWake = (pos) => mk(pos, 1.7, 0.95, (k) => { creak(k, k.t, 1, 1, 560); for (let i = 0; i < 5; i++) crack(k, k.t + 0.08 + i * 0.2 + Math.random() * 0.06, 0.55 + 0.1 * i, k.vr(1600, 0.25)); leaves(k, k.t + 0.2, 0.8, 0.8); thump(k, k.t + 1.02, 0.9, 300); });
  const wake = {
    id: 'wake', k: 'n', blind: true, quiet: true, lockYaw: true,
    can: (e) => { const s = e._mv; return s && s.force === 'wake' ? TR.wake : null; },
    begin(e) { MV.sound('treeWake', e.centerPos()); },
    update(e, A) { if (A.on && A.s > 0.25) MV.end(e, TR.rest); return MV.STAND; },
    pose: strike('wake'),
    fx(e, q) { if (q.ph) return; const n = q.dt * 30 * sin(q.w * PI); if (Math.random() < n) { const p = e.pos, a = RN(0, TAU), h = RN(0.1, 2.2); _a.set(p.x + sin(a) * 0.28, p.y + h, p.z + cos(a) * 0.28); chips(_a, 1, 1.4, 1); } if (Math.random() < n * 0.5) litter(_a.copy(e.pos).setY(e.pos.y + 2.5), 1, 0.7); if (q.w > 0.15 && Math.random() < q.dt * 9) dust(e.pos, 1); },
  };
  // bough: one arm far back, then across, low, through all that is before it
  const BG = { r: 2, half: 1.05, wind: 0.8 };
  MV.S.treeWind = (pos) => mk(pos, 0.9, 0.7, (k) => { creak(k, k.t, 0.6, 1, 640); leaves(k, k.t + 0.1, 0.4, 0.3); });
  MV.S.treeBough = (pos) => mk(pos, 0.6, 0.95, (k) => { swish(k, k.t, 0.3, 1, 700); swish(k, k.t + 0.04, 0.24, 0.5, 2400); creak(k, k.t + 0.16, 0.2, 0.5, 760); });
  const sweep = {
    id: 'bough', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < BG.r - 0.25 && lvl(toT, 1.8) ? BG.wind : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); H.fan(A, A.p, A.yaw, BG.r, BG.half, A.wind, WARN); MV.sound('treeWind', e.centerPos()); },
    update(e, A, dt, tgt) {
      yawTo(e, A); if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.sound('treeBough', e.centerPos()); }
      if (A.s > 0.06 && A.s < 0.24) MV.each(tgt, (t) => { if (H.inFan(t, A.p, A.yaw, BG.r, BG.half, 1.9) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1, { src: 'melee', dir: H.turn(A.f, -0.7), knock: 5, up: 1.5, shake: 0.35 }); });
      if (A.s > 0.95) MV.end(e); return MV.STAND;
    },
    pose: strike('bough'),
    fx(e, q) { if (q.ph && q.k < 0.26) { const a = e.yaw - lerp(-1.1, 1.1, q.k / 0.26), r = RN(1.3, 2.2); litter(_a.set(e.pos.x + sin(a) * r, e.pos.y + 1, e.pos.z + cos(a) * r), 1, 0.15); } },
  };
  // fell: both arms up over its head, and down like a trunk, straight before it
  const FL = { L: 2.3, w: 1.15, wind: 1.05, at: 0.07 };
  MV.S.treeFell = (pos) => mk(pos, 0.9, 1, (k) => { swish(k, k.t, 0.12, 0.7, 900); thump(k, k.t + 0.06, 1, 460); crack(k, k.t + 0.065, 0.9, 1400); crack(k, k.t + 0.12, 0.5, 2100); leaves(k, k.t + 0.1, 0.4, 0.5); });
  MV.V.treeFell = (p, yaw) => { const f = V(sin(yaw), 0, cos(yaw)); for (let i = 0; i < 4; i++) { const q = p.clone().addScaledVector(f, 1 + i * 0.5); dust(q, 4); chips(q.setY(q.y + 0.1), 5, 2, 2.2); } };
  const fell = {
    id: 'fell', k: 'b', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < FL.L - 0.35 && lvl(toT, 1.6) ? FL.wind : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); A.q = A.p.clone().addScaledVector(A.f, FL.L); H.lane(A, A.p, A.q, FL.w, A.wind, WARN); MV.sound('treeWind', e.centerPos()); },
    update(e, A, dt, tgt) {
      yawTo(e, A); if (!A.on) return MV.STAND; if (!A.gone && A.s >= FL.at) { A.gone = true; MV.show('treeFell', A.p.clone(), A.yaw); MV.sound('treeFell', A.p.clone().addScaledVector(A.f, 1.6)); }
      if (A.s >= FL.at && A.s < FL.at + 0.12) MV.each(tgt, (t) => { if (H.inLane(t, A.p, A.q, FL.w / 2, 1.5) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1.35, { src: 'melee', dir: A.f, knock: 4, shake: 0.5 }); });
      if (A.s > 1.3) MV.end(e); return MV.STAND;
    },
    pose: strike('fell'),
  };
  // limb: it breaks a bough off its own back and throws it
  const LB = { v: 15.5, g: 7, wind: 0.95 };
  MV.S.treeSnap = (pos) => mk(pos, 1, 0.8, (k) => { creak(k, k.t, 0.38, 0.8, 700); crack(k, k.t + 0.46, 1, 1500); crack(k, k.t + 0.5, 0.5, 2500); });
  MV.S.treeThrow = (pos) => mk(pos, 0.7, 0.85, (k) => { swish(k, k.t, 0.2, 1, 620); for (let i = 0; i < 4; i++) swish(k, k.t + 0.14 + i * 0.11, 0.07, 0.42 - i * 0.08, 1100); });
  const limbT = {
    id: 'limb', k: 'n',
    can: (e, t, toT, d) => (d > 4.5 && d < 16.5 && H.sees(H.at(e.model.tree.spine, 0, 0.9, 0.1), t.eye) ? LB.wind : null),
    begin(e, A, t) { A.aim = t.eye.clone(); MV.sound('treeSnap', e.centerPos()); },
    update(e, A, dt, tgt) {
      if (!A.on) { if (A.t < A.wind - 0.14) { A.aim.copy(tgt.eye); A.aim.y -= 0.15; } else A.lockYaw = true; return MV.STAND; } A.lockYaw = true;
      if (!A.gone && A.s > 0.07) { A.gone = true; const f = H.ahead(e), z = SZ(e), from = V(e.pos.x + f.x * 0.6 - f.z * 0.15, e.pos.y + 1.9 * z, e.pos.z + f.z * 0.6 + f.x * 0.15); if (H.sees(e.centerPos(), from)) { send(e, 'jkbranch', from, A.aim, LB.v, LB.g, 0.85); MV.sound('treeThrow', from); } }
      if (A.s > 0.85) MV.end(e); return MV.STAND;
    },
    pose: strike('limb'),
    fx(e, q) { if (q.ph ? q.k > 0.07 : q.w < 0.5) { if (!q.ph && q.w > 0.44) chips(H.at(e.model.tree.spine, -0.15, 1.1, -0.35), 2, 1.4, 1.2); return; } const a = e.model.J.arms.find((o) => o.s < 0); MV.on(e, 'limb', a.hand, (g) => { const m0 = C0.shotModel && C0.shotModel('jkbranch'); if (m0) { m0.rotation.set(1.4, 0, 0.2); m0.position.set(0.02, -0.16, 0.05); g.add(m0); } }); },
  };
  MV.set('ff_treant', [wake, sweep, fell, limbT]);
  MV.CLOSE.ff_treant = [(e) => e.radius + 0.95, 99];

  // ------------------------------------------------ the spider
  const grd = (e) => { const c = e._jw; return !c || c.s === 'floor' && !(c.lie > 0); };
  // fang: she rears, her two front legs up, and comes down on it
  const FG = { r: 1.6, half: 0.5, wind: 0.55 };
  MV.S.spRear = (pos) => mk(pos, 0.6, 0.6, (k) => { chirr(k, k.t, 0.42, 0.9); ticks(k, k.t, 0.3, 8, 0.5); });
  MV.S.spBite = (pos) => mk(pos, 0.35, 0.85, (k) => { swish(k, k.t, 0.08, 0.7, 1500); crack(k, k.t + 0.05, 0.6, 2700); k.nz({ t: k.t + 0.055, buf: 'pink', f: [['bandpass', 760, 3]], g: 0.7, a: 0.004, d: 0.07 }); });
  const fang = {
    id: 'fang', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < FG.r - 0.1 && lvl(toT, 1.2) && grd(e) ? FG.wind : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); H.fan(A, A.p, A.yaw, FG.r, FG.half, A.wind, WARN); MV.sound('spRear', e.centerPos()); },
    update(e, A, dt, tgt) {
      yawTo(e, A); if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.sound('spBite', e.centerPos()); }
      if (A.s > 0.03 && A.s < 0.16) MV.each(tgt, (t) => { if (H.inFan(t, A.p, A.yaw, FG.r, FG.half, 1.3) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1, { src: 'melee', dir: A.f, knock: 2.5, shake: 0.25 }); });
      if (A.s > 0.65) MV.end(e); return MV.STAND;
    },
    pose: strike('fang'),
  };
  // venom: three gobs, one after another, spread a little; from the floor or from her thread
  const VN = { at: [0.04, 0.17, 0.3], a: [0, -0.16, 0.16], v: 15, g: 6, wind: 0.75 };
  const mouth = (e) => H.at(e.model.J.head, 0, -0.06, 0.34);
  MV.S.spGather = (pos) => mk(pos, 0.9, 0.55, (k) => { for (let i = 0; i < 5; i++) k.nz({ t: k.t + i * 0.12, buf: 'pink', f: [['bandpass', 480 + i * 130, 5, 800 + i * 130, 0.1]], g: 0.7, a: 0.03, d: 0.07 }); chirr(k, k.t + 0.1, 0.5, 0.4); });
  MV.S.spSpit = (pos) => mk(pos, 0.3, 0.75, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', k.vr(1500, 0.15), 2, 500, 0.12]], g: 1, a: 0.004, d: 0.12 }); k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 700]], g: 0.6, a: 0.002, d: 0.05 }); });
  const venom = {
    id: 'venom', k: 'n',
    can: (e, t, toT, d) => { const c = e._jw; if (c && (c.lie > 0 || c.s === 'down' || c.s === 'up' || c.s === 'let' || c.s === 'fall' || c.s === 'drop' || c.s === 'hang' && c.t < 0.4)) return null; return d > (c && c.s === 'hang' ? 1.2 : 3.2) && d < 15 && H.sees(e.centerPos(), t.eye) ? VN.wind : null; },
    begin(e, A, t) { A.aim = t.eye.clone(); A.i = 0; MV.sound('spGather', e.centerPos()); },
    update(e, A, dt, tgt) {
      if (!A.on) { if (A.t < A.wind - 0.1) { A.aim.copy(tgt.eye); A.aim.y -= 0.15; } return MV.STAND; }
      if (A.i < 3 && A.s >= VN.at[A.i]) { const m = mouth(e), d = A.aim.clone().sub(m), q = H.turn(d, VN.a[A.i]); q.y = d.y; if (H.sees(e.centerPos(), m)) { send(e, 'jkvenom', m, m.clone().add(q), VN.v, VN.g, 0.5, 2.4); MV.sound('spSpit', m); } A.i++; }
      if (A.s > 0.85) MV.end(e); return MV.STAND;
    },
    pose: strike('venom'),
    fx(e, q) { if (q.ph || q.w < 0.3 || Math.random() > q.dt * 20) return; const m = mouth(e); FX().drops.spawn(m.x, m.y, m.z, RN(-0.15, 0.15), -0.2, RN(-0.15, 0.15), 0.6, RN(0.01, 0.018), 0.55, 0.62, 0.16, 9.8, 0.3, 0.03); },
  };
  // drop: she lets the thread go and comes down on the place she was over you to see
  const DP = { r: 1.55, wind: 0.85, rest: 0.95 };
  MV.S.spDrop = (pos) => mk(pos, 0.5, 0.7, (k) => { swish(k, k.t, 0.35, 0.9, 900); ticks(k, k.t, 0.2, 6, 0.5); });
  MV.S.spLand = (pos) => SND.thud(pos, 1.5);
  MV.V.spLand = (p) => { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; FX().dust(V(p.x + sin(a) * 0.9, p.y + 0.05, p.z + cos(a) * 0.9), V(sin(a) * 0.5, 0.25, cos(a) * 0.5), 0x6a6250, 2); } litter(V(p.x, p.y + 0.5, p.z), 7, 1); };
  const drop = {
    id: 'drop', k: 'n', w: 3, away: (A) => !!A.off,
    can(e, t, toT, d) { const c = e._jw; if (!c || c.s !== 'hang' || c.t < 0.5 || d > 6) return null; const f = H.floor(t.pos.x, t.pos.y, t.pos.z); if (f == null || t.pos.y - f > 2.5 || !H.walk(t.pos.x, t.pos.z, f) || e.pos.y - f < 1.6) return null; return H.sees(e.centerPos(), V(t.pos.x, f + 0.6, t.pos.z)) ? DP.wind : null; },
    begin(e, A, t, toT, d) { const y = H.floor(t.pos.x, t.pos.y, t.pos.z); A.c = V(t.pos.x, y == null ? t.pos.y : y, t.pos.z); A.T = cl(0.42 + d * 0.05, 0.45, 0.75); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); H.ring(A, A.c, DP.r, A.wind + A.T, WARN); MV.sound('spRear', e.centerPos()); },
    update(e, A, dt, tgt) {
      A.lockYaw = true; yawTo(e, A); if (!A.on) return MV.STAND; const c = e._jw;
      if (!A.off) { A.off = true; c.s = 'drop'; c.t = 0; c.cd = RN(7, 11); const dx = A.c.x - e.pos.x, dz = A.c.z - e.pos.z, l = Math.hypot(dx, dz) || 1e-3; A.d = V(dx / l, 0, dz / l); A.v = l / A.T; e.vel.set(0, 0, 0); e.leapUp((A.c.y - e.pos.y + 11 * A.T * A.T) / A.T, A.c, A.T); MV.sound('spDrop', e.centerPos()); }
      if (A.land === undefined && (A.s > 0.1 && e.grounded || A.s > A.T + 0.6)) { A.land = A.s; const p = H.onFloor(e.pos); MV.show('spLand', p); MV.sound('spLand', p); }
      if (A.land === undefined && A.s > 0.1) E.downOn(e, tgt, A, V(e.pos.x, A.c.y, e.pos.z), 0.9, e.pos.y, { up: 1.3, arc: true, each: MV.each }, (t) => H.hit(e, t, 1.25, { src: 'melee', from: e.pos, knock: 4, up: 1.5, shake: 0.4 })); // (and whoever she comes down through)
      if (A.land !== undefined && A.s - A.land < 0.1) MV.each(tgt, (t) => { if (H.inRing(t, e.pos, DP.r, 1.3) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1.25, { src: 'melee', from: e.pos, knock: 4, up: 1.5, shake: 0.4 }); });
      if (A.land !== undefined && A.s > A.land + DP.rest) MV.end(e);
      return A.land === undefined && A.s < A.T ? { x: A.d.x, z: A.d.z, speed: A.v } : MV.STAND;
    },
    pose: strike('drop'),
  };
  MV.set('ff_orbspider', [fang, venom, drop]);
  MV.CLOSE.ff_orbspider = [(e) => e.radius + 0.8, 99];
  MV.WARM.push(() => { const g = new THREE.Group(); for (const n of ['jkbranch', 'jkvenom']) { const m = C0.shotModel && C0.shotModel(n); if (m) g.add(m); } return g; });

  // ---------------------------------------------------------------- the variants (as fieldvars.js makes them, for the two that come after it)
  const FV = G.FOE_VARY, VR = G.FieldVars;
  if (FV && VR) {
    Object.assign(VR.BODY, { ff_orbspider: ['shell'] });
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
