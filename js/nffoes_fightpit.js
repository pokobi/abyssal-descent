'use strict';
// The two foes of 地下闘技場, all of them here: what they are (their numbers, G.ENEMIES, and their variants), their bodies, how they get about,
// their blows (foemoves.js), what comes off them and how they sound.
//   網の剣闘士   a dead man of the ring, still under his master's orders: a bronze mask, a tall bronze guard on the left shoulder, a quilted sleeve, a
//               broad belt; a weighted net in the right hand and a three-pronged spear in the left. The net slows whoever it falls on; the spear does
//               the rest
//   獅子        the ring's old lion: whipped, half an ear gone, a girth of leather and a length of chain still on it. It goes round you at a walk,
//               sinks down with its tail lashing, and is on you
// What they do in their walk and their waiting is worked out by each screen from how the foe moves there. Both are one hide over all their bones
// (foebody_a.js X.FLESH), worked out from the joints just before they are drawn.
// (Read after fieldvars.js and foemoves_*.js: the variants are made here, by the same sum.)
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, H = X.HB, FL = X.FLESH, FF = G.FieldFoes, MV = G.FoeMoves, FV = G.FOE_VARY;
  if (!H || !FL || !FF || !MV) return;
  const { joint, clock, fbm, vn, skeleton, trunkFn, pelvisFn, thighFn, shinFn, footFn, upperArmFn, forearmFn, handFn, headFn, HAND, reach, step, gait } = H;
  const { Flesh, carve, plain, skinAt, ao, lay, kit, side, way, Rig, where, two, goat, goatAt, twoAt, hangOn, rag, mix3, hang, hitBy, dress, hung } = FL;
  const SS = () => G.GFX.S, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, hyp = Math.hypot;
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1), sm = (k) => k * k * (3 - 2 * k), lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a))), fract = (x) => x - Math.floor(x);
  const hsh = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const MM = (p, r, s) => new THREE.Matrix4().compose(V(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(r ? r[0] : 0, r ? r[1] : 0, r ? r[2] : 0, (r && r[3]) || 'XYZ')), s ? (Array.isArray(s) ? V(s[0], s[1], s[2]) : V(s, s, s)) : V(1, 1, 1));

  // ---------------------------------------------------------------- what they are
  const base = { variant: 'field', vicon: '', flyer: false, hover: false, big: false, elem: null, el: null, elRes: null, shield: 0, revive: false, dodge: false, aura: false, undead: false, frontArmor: 0, split: false, web: false, cloak: false, blink: false, color: null, eye: null, orn: null, special: false, fieldFoe: true, fields: ['fightpit'] };
  const add = (o) => {
    const d = Object.assign({}, base, o); d.minArea = d.unlockK * 5 + 1; d.desc += '\n【地下闘技場限定】'; G.ENEMIES.push(d);
    // (its variants, as fieldvars.js makes those of the foes before it)
    const F = G.FieldVars, tier = (r) => (G.RARITY && G.RARITY[r] ? G.RARITY[r].tier : 0); if (!F || !FV) return d;
    for (const v of G.ENEMY_VARIANTS) {
      if (v.key === 'normal') continue; if (!F.fits(d, v.key)) { F.left.push([d.id, v.key]); continue; }
      const s = FV.vary(d, v), unlockK = FV.unlockK[v.key], [text, home] = d.desc.split('\n');
      G.ENEMIES.push(Object.assign({}, d, s, { id: d.id + '_' + v.key, base: d.id, variant: v.key, unlockK, minArea: unlockK * 5 + 1, rarity: tier(d.rarity) > tier(s.rarity) ? d.rarity : s.rarity, desc: text + FV.varyDesc(v) + FV.elDesc(v.el) + (home ? '\n' + home : '') }));
    }
    return d;
  };
  add({ id: 'ff_netman', plan: 'villager', look: 'fpnet', fp: 'net', name: '網の剣闘士', icon: '🥅', hp: 150, dmg: 17, speed: 4.7, size: 1, attack: 'thrust', range: 11, cd: 2.6, ai: 'melee', h: 1.9, undead: true, sound: 'groan', pitch: 0.72, unlockK: 0, rarity: 'common', eye: '#ffb050',
    desc: '死んでも闘技場に立ち続ける剣闘士。頭上で回した網を投げ、絡んだ相手の足を鈍らせる。間合いに入ると三叉の槍で突き、薙ぎ払う。' });
  add({ id: 'ff_lion', plan: 'hound', look: 'fplion', fp: 'lion', name: '人喰い獅子', icon: '🦁', hp: 165, dmg: 18, speed: 7.4, size: 1, attack: 'pounce', range: 10, cd: 2.4, ai: 'flank', h: 1.3, sound: 'fplion', pitch: 1, unlockK: 1, rarity: 'uncommon', eye: '#e8902c',
    desc: '闘技場で飼われていた獅子。獲物の周りをゆっくり歩き、低く伏せてから一気に跳びかかる。近くでは左右の前足で続けて引き裂く。' });
  G.ENEMY_BY_ID = Object.fromEntries(G.ENEMIES.map((e) => [e.id, e]));

  // what each frame a foe of these tells its own body: how fast it really goes, how far along its stride it is, how far it has risen
  const feeder = (stride) => ({ on: false, v: 0, m: 0, g: 0, ph: 0, seed: Math.random() * 97, rise: 1, rT: 0, px: 0, pz: 0, stride, turn: 0 });
  const feed = (e, b, dt) => {
    const p = e.pos, s = e.model.scale || 1;
    if (b.on && dt > 1e-5) {
      const d = Math.min(Math.hypot(p.x - b.px, p.z - b.pz), 14 * dt), v = d / dt, top = e.speed > 0 ? e.speed : e.def.speed;
      b.v = U.damp(b.v, v, 10, dt); b.m = U.damp(b.m, c01(b.v / Math.min(1.6, top * 0.42)), 12, dt); b.g = U.damp(b.g, seg(b.v, 2.6, 5.2), 7, dt); b.ph += d / s * TAU / (typeof b.stride === 'number' ? b.stride : b.stride(b.g));
      b.fw = U.damp(b.fw === undefined ? 1 : b.fw, d > 1e-4 ? cl(((p.x - b.px) * sin(e.yaw) + (p.z - b.pz) * cos(e.yaw)) / d, -1, 1) : 1, 9, dt);
      b.turn = U.damp(b.turn, cl(U.wrapAngle(e.yaw - (b.yaw0 === undefined ? e.yaw : b.yaw0)) / dt, -5, 5), 8, dt);
    }
    b.px = p.x; b.py = p.y; b.pz = p.z; b.yaw0 = e.yaw; b.s = s; b.on = true;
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
  // (a body of one hide is never melted together; 2: asked only for its materials, before it has been cut: foebody_a.js)
  const bm0 = E.buildModel;
  E.buildModel = function (def, opts) { if (!def || !def.fp) return bm0.call(this, def, opts); return bm0.call(this, def, Object.assign({}, opts, { raw: opts && opts.raw && !FL.MADE[def.look] ? 2 : true })); };
  // a ring of flat stuff (a strap, a belt) on a body: P: [place, normal] all round; w how broad, t how far off the skin it stands
  const strap = (F, P, w, t, col, o) => {
    const n = P.length, p = [], N = [], ix = [], q = [V(), V(), V()], open = o && o.open;
    P.forEach(([a, m], i) => {
      const A = P[open ? Math.max(0, i - 1) : (i + n - 1) % n][0], C = P[open ? Math.min(n - 1, i + 1) : (i + 1) % n][0]; q[0].set(C[0] - A[0], C[1] - A[1], C[2] - A[2]).normalize(); q[1].set(m[0], m[1], m[2]); q[2].crossVectors(q[0], q[1]).normalize(); q[1].crossVectors(q[2], q[0]).normalize();
      for (const [u, h, su, sh] of [[-1, -0.2, -1, 0], [-1, 0.8, -0.75, 0.6], [-0.82, 1, -0.2, 1], [0.82, 1, 0.2, 1], [1, 0.8, 0.75, 0.6], [1, -0.2, 1, 0]]) { const l = hyp(su, sh); for (let k = 0; k < 3; k++) { const c = 'xyz'[k]; p.push(a[k] + q[2][c] * u * w / 2 + q[1][c] * h * t); N.push((q[2][c] * su + q[1][c] * sh) / l); } }
    });
    for (let i = 0; i < (open ? n - 1 : n); i++) for (let k = 0; k < 5; k++) { const a = i * 6 + k, b = ((i + 1) % n) * 6 + k; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    { const a = ix[0] * 3, b = ix[1] * 3, c = ix[2] * 3, e1 = V(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]), e2 = V(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]); if (e1.cross(e2).dot(V(N[a], N[a + 1], N[a + 2])) < 0) for (let i = 0; i < ix.length; i += 3) { const z = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = z; } }
    F.add({ p, n: N, ix }, Object.assign({ uv: 5, col }, o || {}));
  };
  // links of a chain hung down from p, n of them, each a quarter turn from the last
  const links = (F, p, n, r, col, bone) => { const g = plain(new THREE.TorusGeometry(r, r * 0.27, 5, 9)); for (let i = 0; i < n; i++) F.add(g, { at: MM([p[0], p[1] - r * 1.15 - i * r * 2.25, p[2]], [0, i % 2 ? PI / 2 + 0.2 : 0.25, 0], [0.8, 1.35, 0.8]), bone, uv: 6, col }); };
  const IRON = (x, y, z, nx, ny, nz, o) => { const q = fbm(x * 38, y * 38, z * 38), r = c01((q - 0.52) * 5), v = 0.34 + 0.5 * q; o[0] = lerp(v, 0.44, r * 0.8); o[1] = lerp(v * 0.97, 0.26, r * 0.8); o[2] = lerp(v * 0.94, 0.15, r * 0.8); };
  const LEATHER = (k, seed) => (x, y, z, nx, ny, nz, o) => { const q = fbm(x * 14 + seed, y * 14, z * 14), f = vn(x * 90, y * 90, z * 90), v = k * (0.62 + 0.6 * q) * (0.9 + 0.2 * f); o[0] = v; o[1] = v * 0.66; o[2] = v * 0.43; };

  // ================================================================ 獅子
  // The places of its bones, in the frame it stands in (x to its left, y up, z ahead)
  const LC = { fa: 0.3, fb: 0.4, ra: 0.345, rb: 0.375, rc: 0.255, FH: [0.15, 0.805, 0.45], RH: [0.13, 0.875, -0.5], FF: [0.158, 0.155, 0.43], RF: [0.15, 0.08, -0.555] }, HO = [0, 1.15, 0.84];
  const lLeg = { el: twoAt(LC.FH, LC.FF, LC.fa, LC.fb, [0, 0, -1]) }; [lLeg.st, lLeg.hk] = goatAt(LC.RH, LC.RF, LC, [0, 0, 1]);
  const TP = [[0, 0.935, -0.73], [0, 0.82, -0.9], [0, 0.62, -1.02], [0, 0.43, -1.13], [0, 0.34, -1.27]];
  const LB = kit((b) => {
    b('body', [0, 0.86, 0.2], [0, 0.84, 0.42], [0, 0.86, 0.06], 0.23, ['loin', 'neck', 'fu0', 'fu1'], 0.3);
    b('loin', [0, 0.9, -0.05], [0, 0.88, -0.03], [0, 0.89, -0.2], 0.17, ['body', 'rear'], 0.4);
    b('rear', [0, 0.9, -0.3], [0, 0.89, -0.36], [0, 0.9, -0.64], 0.165, ['loin', 'ru0', 'ru1', 't0'], 0.35);
    b('neck', [0, 0.98, 0.5], [0, 1.0, 0.56], [0, 1.1, 0.74], 0.16, ['body', 'head'], 0.35);
    b('head', [0, 1.13, 0.79], [0, 1.15, 0.86], [0, 1.11, 1.06], 0.1, ['neck'], 0.25); b('jaw', [0, 1.1, 0.855], null, null, 0, []);
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, f = (p) => side(p, s), h = f(LC.FH), e = f(lLeg.el), w = f(LC.FF), rh = f(LC.RH), st = f(lLeg.st), hk = f(lLeg.hk), r = f(LC.RF);
      b('fu' + i, h, h, e, 0.085, ['body', 'fl' + i], 0.4); b('fl' + i, e, e, w, 0.055, ['fu' + i, 'fp' + i], 0.35); b('fp' + i, w, w, [w[0], 0.04, w[2] + 0.09], 0.06, ['fl' + i], 0.25);
      b('ru' + i, rh, rh, st, 0.11, ['rear', 'rl' + i], 0.4); b('rl' + i, st, st, hk, 0.055, ['ru' + i, 'rm' + i], 0.35); b('rm' + i, hk, hk, r, 0.042, ['rl' + i, 'rp' + i], 0.3); b('rp' + i, r, [r[0], 0.05, r[2]], [r[0], 0.03, r[2] + 0.08], 0.055, ['rm' + i], 0.25);
    }
    for (let i = 0; i < 4; i++) b('t' + i, TP[i], TP[i], TP[i + 1], 0.04 - i * 0.005, i ? (i < 3 ? ['t' + (i - 1), 't' + (i + 1)] : ['t2']) : ['rear', 't1'], 0.4);
    b('e0', [-0.085, 1.235, 0.79], null, null, 0, []); b('e1', [0.085, 1.235, 0.79], null, null, 0, []);
    // (what swings after the rest: the mane's two sides, its fringe under the throat, the two lengths of chain)
    b('m0', [-0.1, 1.1, 0.64], null, null, 0, []); b('m1', [0.1, 1.1, 0.64], null, null, 0, []); b('m2', [0, 0.86, 0.66], null, null, 0, []); b('c0', [0.2, 0.84, 0.04], null, null, 0, []); b('c1', [-0.205, 0.215, 0.43], null, null, 0, []);
  });
  // the trunk by its cross-sections from the root of the tail to the back of the skull: z, the middle's height, half its breadth, half its depth
  const LT = [[-0.8, 0.935, 0.03, 0.035], [-0.72, 0.925, 0.085, 0.09], [-0.6, 0.9, 0.135, 0.15], [-0.45, 0.885, 0.15, 0.175], [-0.28, 0.885, 0.135, 0.16], [-0.1, 0.87, 0.145, 0.185], [0.08, 0.845, 0.165, 0.22], [0.26, 0.83, 0.178, 0.25], [0.42, 0.85, 0.172, 0.25], [0.55, 0.915, 0.145, 0.215], [0.68, 1.0, 0.12, 0.17], [0.8, 1.08, 0.1, 0.13], [0.9, 1.12, 0.08, 0.1]];
  const LTL = (() => {
    const n = 150, z0 = LT[0][0], z1 = LT[LT.length - 1][0], T = new Float32Array(n * 3), pt = (i) => LT[cl(i, 0, LT.length - 1)];
    for (let i = 0; i < n; i++) { const z = z0 + (z1 - z0) * i / (n - 1); let k = 0; while (k < LT.length - 2 && z > LT[k + 1][0]) k++; const a = pt(k - 1), b = pt(k), c = pt(k + 1), d = pt(k + 2), t = (z - b[0]) / (c[0] - b[0]), h = c[0] - b[0], t2 = t * t, t3 = t2 * t; for (let j = 0; j < 3; j++) { const p = b[j + 1], q = c[j + 1], m0 = (q - a[j + 1]) / (c[0] - a[0] || 1) * h, m1 = (d[j + 1] - p) / (d[0] - b[0] || 1) * h; T[i * 3 + j] = (2 * t3 - 3 * t2 + 1) * p + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * q + (t3 - t2) * m1; } }
    return { T, n, z0, s: (n - 1) / (z1 - z0) };
  })();
  const lionGeo = () => {
    const S = SS(), smin = S.smin, { T, n: TN, z0: TZ, s: TS } = LTL, F = LC, el = lLeg.el, st = lLeg.st, hk = lLeg.hk, id = LB.id;
    const trunk = (x, y, z) => {
      const ax = Math.abs(x), u = (z - TZ) * TS, i = u < 0 ? 0 : u > TN - 1.001 ? TN - 2 : Math.floor(u), t = u < 0 ? 0 : u > TN - 1 ? 1 : u - i, a = i * 3;
      const cy = T[a] + (T[a + 3] - T[a]) * t, rx0 = T[a + 1] + (T[a + 4] - T[a + 1]) * t, ry = T[a + 2] + (T[a + 5] - T[a + 2]) * t, v = (y - cy) / ry, vv = cl(v, -1, 1);
      const rx = rx0 * (1 - 0.1 * vv - 0.12 * vv * vv), p = ax / rx, k0 = Math.sqrt(p * p + v * v), k1 = Math.sqrt(p * p / (rx * rx) + v * v / (ry * ry)); let d = k1 < 1e-6 ? -rx : k0 * (k0 - 1) / k1;
      if (u < 0) d = Math.max(d, 0) + (TZ - z); else if (u > TN - 1) d = Math.max(d, 0) + (z - TZ - (TN - 1) / TS);
      if (d > 0.24) return d - 0.1;
      if (z > -0.05) {
        // the shoulders' two blades standing over the back, the muscle over them, the breast
        d = smin(d, S.ell(ax, y, z, 0.05, 1.05, 0.33, 0.055, 0.07, 0.15), 0.06); d = smin(d, S.ell(ax, y - (z - 0.38) * 0.45, z, 0.128, 0.88, 0.39, 0.05, 0.19, 0.1), 0.045); d = smin(d, S.ell(ax, y, z, 0.065, 0.71, 0.57, 0.07, 0.11, 0.08), 0.06);
        // (ribs, under the skin)
        if (z < 0.24 && y > 0.68 && y < 1) d += 0.0035 * c01((z + 0.05) / 0.06) * c01((0.24 - z) / 0.06) * c01((ax - 0.06) / 0.05) * cos((z + (y - 0.8) * 0.4) * TAU / 0.07);
      } else {
        // the points of the hips, the great muscle of the haunch, the hollow of the flank
        d = smin(d, S.ell(ax, y, z, 0.085, 0.99, -0.37, 0.034, 0.034, 0.07), 0.05); d = smin(d, S.ell(ax, y, z, 0.1, 0.87, -0.56, 0.07, 0.14, 0.13), 0.05); d = S.smax(d, -S.ell(ax, y, z, 0.215, 0.84, -0.2, 0.06, 0.08, 0.09), 0.08);
      }
      // (the loose skin of the belly)
      if (z > -0.4 && z < 0.2) d = smin(d, S.cap(0, y, z, 0, 0.7, -0.3, 0, 0.655, 0.1, 0.02) + ax * 0.5, 0.05);
      return d;
    };
    const legs = (x, y, z) => {
      const ax = Math.abs(x); let d = 1e9;
      if (z > -0.05) {
        if (y < 1) {
          d = S.cone(ax, y, z, F.FH[0], F.FH[1], F.FH[2], el[0], el[1], el[2], 0.09, 0.058); d = smin(d, S.ell(ax, y, z, 0.162, 0.665, 0.34, 0.052, 0.13, 0.085), 0.05); d = smin(d, S.ell(ax, y, z, 0.166, 0.765, 0.49, 0.055, 0.1, 0.062), 0.05);
          d = smin(d, S.sph(ax, y, z, el[0], el[1] + 0.012, el[2] - 0.032, 0.03), 0.03); d = smin(d, S.cone(ax, y, z, el[0], el[1], el[2], F.FF[0], F.FF[1], F.FF[2], 0.058, 0.041), 0.035);
          d = smin(d, S.ell(ax, y, z, 0.163, 0.42, 0.352, 0.05, 0.115, 0.053), 0.035); d = smin(d, S.sph(ax, y, z, F.FF[0], F.FF[1] + 0.012, F.FF[2], 0.047), 0.022); d = smin(d, S.sph(ax, y, z, F.FF[0] + 0.01, F.FF[1] + 0.02, F.FF[2] - 0.045, 0.017), 0.016);
          d = smin(d, S.cone(ax, y, z, F.FF[0], F.FF[1], F.FF[2], 0.161, 0.066, 0.485, 0.042, 0.046), 0.025);
        }
      } else {
        d = S.cone(ax, y, z, F.RH[0], F.RH[1] - 0.02, F.RH[2], st[0], st[1], st[2], 0.125, 0.058); d = smin(d, S.ell(ax, y, z, 0.15, 0.73, -0.55, 0.062, 0.18, 0.1), 0.05); d = smin(d, S.ell(ax, y, z, 0.148, 0.74, -0.44, 0.055, 0.15, 0.09), 0.07);
        d = smin(d, S.sph(ax, y, z, st[0], st[1] + 0.002, st[2], 0.045), 0.035); d = smin(d, S.cone(ax, y, z, st[0], st[1], st[2], hk[0], hk[1], hk[2], 0.06, 0.031), 0.035); d = smin(d, S.ell(ax, y, z, 0.15, 0.475, -0.475, 0.043, 0.1, 0.06), 0.03);
        d = smin(d, S.cap(ax, y, z, 0.148, 0.43, -0.585, hk[0], hk[1] + 0.03, hk[2] - 0.03, 0.013), 0.018); d = smin(d, S.sph(ax, y, z, hk[0], hk[1] + 0.014, hk[2] - 0.02, 0.031), 0.02); d = smin(d, S.cone(ax, y, z, hk[0], hk[1], hk[2], F.RF[0], F.RF[1], F.RF[2], 0.034, 0.036), 0.022);
      }
      return d;
    };
    const paw = (ax, y, z, px, pz, k) => {
      const u = (ax - px) / k, w = (z - pz) / k, h = y / k; if (y > 0.2 || Math.abs(u) > 0.16 || Math.abs(w) > 0.2) return 1e9; let d = S.ell(u, h, w, 0, 0.05, -0.005, 0.062, 0.042, 0.07);
      for (let i = 0; i < 4; i++) { const t2 = (i - 1.5) / 1.5, e = 0.1 - Math.abs(t2) * 0.026; d = smin(d, S.chain(u, h, w, [[t2 * 0.032, 0.062, 0.03], [t2 * 0.05, 0.06, e - 0.01], [t2 * 0.056, 0.028, e + 0.022]], 0.025, 0.021, 0.01), 0.012); }
      return S.smax(d, -h, 0.006) * k;
    };
    const tail = (x, y, z) => { if (z > -0.6 || y > 1.05) return 1e9; let d = 1e9; for (let i = 0; i < 4; i++) { const a = TP[i], b = TP[i + 1]; d = smin(d, S.cone(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], [0.05, 0.034, 0.026, 0.021][i], [0.034, 0.026, 0.021, 0.016][i]), 0.02); } return d; };
    // ---- the head, about HO: broad, the muzzle long and square, a great nose, the chin standing forward
    const lipY = (z) => -0.056 + 0.03 * seg(z, 0.13, 0.03) - 0.006 * seg(z, 0.15, 0.24);
    const skull = (x, y0, z0) => {
      const y = y0 - HO[1], z = z0 - HO[2], ax = Math.abs(x); let d = S.ell(ax, y, z, 0, 0.022, -0.02, 0.1, 0.088, 0.12);
      d = smin(d, S.cap(ax, y, z, 0.022, 0.068, 0.095, 0.082, 0.056, 0.055, 0.02), 0.022); d = smin(d, S.ell(ax, y, z, 0.087, -0.008, 0.038, 0.032, 0.036, 0.07), 0.03); d = smin(d, S.ell(ax, y, z, 0.078, -0.05, -0.02, 0.034, 0.058, 0.06), 0.03);
      // the muzzle: its flat bridge, its square sides, the two full lips with their whiskers' pads
      d = smin(d, S.box(ax, y, z, 0, 0.004, 0.14, 0.046, 0.04, 0.1, 0.026), 0.034); d = smin(d, S.cone(ax, y, z, 0.006, 0.058, 0.07, 0.01, 0.034, 0.235, 0.026, 0.0235), 0.02); d = smin(d, S.ell(ax, y, z, 0.033, -0.027, 0.208, 0.036, 0.033, 0.05), 0.014);
      d = smin(d, S.ell(ax, y, z, 0.046, -0.03, 0.13, 0.026, 0.028, 0.06), 0.02);
      d = S.smax(d, -S.ell(ax, y, z, 0.078, 0.012, 0.115, 0.024, 0.016, 0.045), 0.022); d = S.smax(d, -S.ell(ax, y, z, 0.06, 0.037, 0.1, 0.021, 0.0145, 0.024), 0.009);
      // the lids: the upper heavy and slanting in to the nose, the lower a thin fold
      d = smin(d, S.cap(ax, y, z, 0.04, 0.0415, 0.109, 0.073, 0.0485, 0.088, 0.0084), 0.006); d = smin(d, S.cap(ax, y, z, 0.045, 0.0256, 0.108, 0.07, 0.029, 0.09, 0.006), 0.006);
      // (the furrow of the brow, the skin of the nose drawn up)
      d += 0.005 * Math.exp(-Math.pow(ax / 0.007, 2)) * seg(y, 0.03, 0.07) * c01(1 - Math.abs(z - 0.07) / 0.07); if (z > 0.1 && z < 0.22 && y > -0.01) d += 0.0028 * c01((ax - 0.008) / 0.014) * c01((0.05 - y) / 0.02) * sin((z + ax * 0.5) * TAU / 0.03) * c01((z - 0.1) / 0.03) * c01((0.22 - z) / 0.03);
      return S.smax(d, -(y - lipY(z)), 0.009);
    };
    // the bulk of the mane under its locks: round the neck, over the shoulders, down the breast
    const maneM = (x, y, z) => { if (z < 0.1 || y < 0.4) return 1; const ax = Math.abs(x); let d = S.ell(ax, y, z, 0, 1.06, 0.69, 0.2, 0.25, 0.17); d = smin(d, S.ell(ax, y, z, 0, 0.95, 0.52, 0.215, 0.27, 0.19), 0.1); d = smin(d, S.ell(ax, y, z, 0, 0.74, 0.63, 0.12, 0.2, 0.11), 0.1); if (d > 0.08) return d; const a = Math.atan2(x, y - 0.9 - (z - 0.5) * 0.4); return d + 0.03 * (vn(a * 5 + 9, z * 7, y * 3) - 0.5) + 0.012 * sin(a * 26 + z * 9 + 3 * vn(x * 6, y * 6, z * 6)); };
    const all = (x, y, z) => {
      let d = trunk(x, y, z); if (y < 1.02) d = smin(d, legs(x, y, z), 0.085); if (z < -0.6) d = smin(d, tail(x, y, z), 0.035); if (y < 0.21) { const ax = Math.abs(x); d = smin(d, paw(ax, y, z, 0.163, 0.49, 1), 0.02); d = smin(d, paw(ax, y, z, F.RF[0], F.RF[2] + 0.03, 0.92), 0.02); }
      d = smin(d, maneM(x, y, z), 0.05); if (z > 0.66 && y > 0.88) d = smin(d, skull(x, y, z), 0.03);
      return d < 0.06 ? d + (vn(x * 10 + 3, y * 10, z * 10) - 0.5) * 0.006 : d;
    };
    // ---- its coat: sand, paler under the belly and inside the legs, darker along the back; the lash marks, old bites; the mane from gold at the face to black below
    const LASH = [[[0.15, 1.01, 0.12], [0.16, 0.76, -0.16]], [[0.13, 1.03, 0.0], [0.15, 0.8, -0.3]], [[0.12, 1.04, -0.12], [0.16, 0.86, -0.46]], [[-0.13, 1.02, 0.14], [-0.16, 0.78, -0.02]], [[-0.1, 1.04, -0.3], [-0.17, 0.74, -0.5]], [[-0.16, 0.9, 0.16], [-0.15, 0.84, -0.14]]];
    const maneAt = (x, y, z) => (z > 0.1 ? c01((0.02 - (maneM(x, y, z) - all(x, y, z))) / 0.02) * seg(z, 0.24, 0.4) * (z > HO[2] - 0.02 ? c01((skull(x, y, z) - 0.012) / 0.02) : 1) : 0);
    const coat = (x, y, z, nx, ny, nz, o) => {
      const ax = Math.abs(x), p = fbm(x * 5 + 11, y * 5, z * 5), q = vn(x * 34, y * 34 + 5, z * 34), back = seg(y + (p - 0.5) * 0.16, 0.76, 0.98) * (z < 0.5 ? 1 : 0.4), low = c01(-ny * 1.3 - 0.15) * seg(y, 0.3, 0.6) + seg(0.72 - y, 0, 0.1) * seg(y, 0.5, 0.6) * 0.5, inn = y < 0.75 && y > 0.1 ? c01(-nx * (x < 0 ? -1 : 1) * 1.2 - 0.1) * 0.6 : 0;
      const v = (0.8 + 0.34 * p) * (0.95 + 0.1 * q), fl = seg(y, 0.56, 0.72) * (1 - back); o[0] = v; o[1] = v * 0.93; o[2] = v * 0.84; mix3(o, 0.98 * v, 0.80 * v, 0.62 * v, fl * 0.55); mix3(o, 0.50 * v, 0.37 * v, 0.28 * v, back * 0.72); mix3(o, 0.30 * v, 0.20 * v, 0.15 * v, back * c01((0.06 - ax) / 0.04) * 0.8); mix3(o, 1.12, 1.14, 1.16, c01(low + inn) * 0.72); { const sp = fbm(x * 17 + 60, y * 17, z * 17) - 0.54; if (sp > 0 && y > 0.25 && z < 0.1) mix3(o, 0.50 * v, 0.35 * v, 0.25 * v, c01(sp * 12) * 0.5); }
      const b0 = fbm(x * 8 + 40, y * 8 + 3, z * 8 + 9) - 0.655; if (b0 > 0 && ax > 0.04 && y > 0.3) mix3(o, 0.74, 0.5, 0.46, c01(b0 * 16) * 0.6);
      const dust = c01((0.3 - y) / 0.3) * (0.4 + 0.6 * q); mix3(o, 0.78, 0.7, 0.6, dust * 0.5); if (y < 0.012) mix3(o, 0.2, 0.16, 0.14, 0.8);
      const mn = maneAt(x, y, z); if (mn > 0) { const k = 0.6 + 0.8 * vn(Math.atan2(x, y - 1) * 16, z * 9, y * 9); mix3(o, 0.24 * k, 0.15 * k, 0.1 * k, mn); }
      const a = ao(all, x, y, z, nx, ny, nz, 0.03); o[0] *= a; o[1] *= a; o[2] *= a;
    };
    const SCAR = [[0.095, 0.085, 0.045], [0.02, -0.012, 0.215]];
    const face = (x, y0, z0, nx, ny, nz, o) => {
      coat(x, y0, z0, nx, ny, nz, o); const y = y0 - HO[1], z = z0 - HO[2], ax = Math.abs(x), q = vn(x * 70, y0 * 70, z0 * 70); if (z < -0.02) return;
      const mz = seg(z, 0.1, 0.19); mix3(o, 1.02, 1.03, 1.04, seg(z, 0.15, 0.2) * c01((0.006 - y) / 0.02) * 0.75); mix3(o, 0.72, 0.56, 0.44, mz * c01((y - 0.02) / 0.02) * 0.55);
      // pale under the eye, black at its rim and running down to the nose; the rows of the whiskers; the lip's black edge
      mix3(o, 1.1, 1.08, 1.02, c01(1.2 - hyp((ax - 0.064) / 0.03, (y - 0.012) / 0.014)) * seg(z, 0.05, 0.09) * 0.6); const e = hyp(ax - 0.06, (y - 0.037) * 1.15, z - 0.105); mix3(o, 0.09, 0.06, 0.05, c01((0.029 - e) / 0.011) * 0.92);
      const tr = Math.abs(hyp(0, ax - lerp(0.047, 0.026, c01((z - 0.11) / 0.1)))) < 0.006 && z > 0.105 && z < 0.2 && y > -0.005 ? 0.6 : 0; mix3(o, 0.24, 0.16, 0.12, tr);
      if (z > 0.17 && y < 0 && y > -0.045) { const u = (z - 0.17) / 0.014, r = (y + 0.008) / 0.0105, k = c01(1.6 - 4.4 * hyp(fract(u) - 0.5, fract(-r) - 0.5)); mix3(o, 0.3, 0.2, 0.15, k * 0.7); }
      const lp = y - lipY(z); if (z > 0.02) mix3(o, 0.14, 0.085, 0.075, c01((0.014 - lp) / 0.008) * 0.94); if (ny < -0.6 && lp < 0.014 && z > 0.02) mix3(o, 0.26, 0.09, 0.085, 0.9);
      { const [a, b] = SCAR, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = c01(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)), r = hyp(x - a[0] - dx * t, y - a[1] - dy * t); mix3(o, 0.8, 0.5, 0.46, c01(1.7 - r / 0.006) * (q > 0.2 ? 0.85 : 0.5)); }
    };
    const Fl = new Flesh(LB), limb = (x, y, z) => y < 0.6 || z < -0.62 || (z < -0.25 && y < 0.78), LY = 0.6, HZ = 0.86, fur = { col: coat, uv: 3.2, up: limb };
    Fl.add(carve(all, [-0.36, LY - 0.02, -0.84], [0.36, 1.36, HZ + 0.02], 0.0285, 0.9), fur);
    for (const s of [-1, 1]) {
      Fl.add(carve(all, [s < 0 ? -0.28 : 0.035, -0.02, 0.12], [s < 0 ? -0.035 : 0.28, LY + 0.014, 0.69], 0.0208, 0.9), fur); Fl.add(carve(all, [s < 0 ? -0.28 : 0.02, -0.02, -0.8], [s < 0 ? -0.02 : 0.28, LY + 0.014, -0.2], 0.0208, 0.9), fur);
    }
    Fl.add(carve(all, [-0.036, 0.5, 0.3], [0.036, LY, 0.78], 0.0285, 0.94), fur); Fl.add(carve(all, [-0.1, 0.24, -1.4], [0.1, LY - 0.005, -0.83], 0.0225, 0.9), fur); Fl.add(carve(all, [-0.1, LY - 0.02, -1.12], [0.1, 1.0, -0.825], 0.0225, 0.9), fur);
    Fl.add(carve(all, [-0.15, 1.05, HZ], [0.15, 1.3, 1.14], 0.0125, 0.925), { col: face, uv: 4.5 });
    // (what of the mane stands round the face, before the cut)
    Fl.add(carve((x, y, z) => S.smax(maneM(x, y, z), -(S.ell(x, y, z, 0, 1.13, 0.86, 0.13, 0.13, 0.2)), 0.02), [-0.3, 0.5, HZ], [0.3, 1.36, 0.96], 0.0285, 0.9), { col: (x, y, z, nx, ny, nz, o) => { const k = 0.6 + 0.8 * vn(Math.atan2(x, y - 1) * 16, z * 9, y * 9); o[0] = 0.3 * k; o[1] = 0.19 * k; o[2] = 0.12 * k; }, uv: 3.2 });
    const jawF = (x, y0, z0) => { const y = y0 - HO[1], z = z0 - HO[2], ax = Math.abs(x); let d = S.chain(ax, y, z, [[0.07, -0.045, 0.0], [0.054, -0.083, 0.07], [0.03, -0.092, 0.19]], 0.025, 0.021, 0.014); d = smin(d, S.ell(ax, y, z, 0, -0.09, 0.205, 0.034, 0.026, 0.03), 0.02); d = smin(d, S.ell(ax, y, z, 0, -0.096, 0.1, 0.046, 0.018, 0.1), 0.025); return S.smax(d, y + 0.073 - 0.03 * seg(z, 0.09, -0.01), 0.007); };
    Fl.add(carve(jawF, [-0.11, HO[1] - 0.14, HO[2] - 0.05], [0.11, HO[1] + 0.0, HO[2] + 0.26], 0.0165, 0.9), { uv: 4.5, bone: id.jaw, col: (x, y, z, nx, ny, nz, o) => { const v = 0.8 + 0.3 * vn(x * 34, y * 34, z * 34); o[0] = v; o[1] = v; o[2] = v * 0.98; mix3(o, 1.08, 1.1, 1.12, seg(z, HO[2] + 0.13, HO[2] + 0.18) * 0.7); const a = ao(jawF, x, y, z, nx, ny, nz, 0.02); o[0] *= a; o[1] *= a; o[2] *= a; if (ny > 0.35) mix3(o, 0.2, 0.08, 0.075, 0.9); } });
    // the ears: round, a black patch behind; the left one half gone
    for (const s of [-1, 1]) {
      const fn = (x, y, z) => { let d = S.smax(S.ell(x, y, z, 0, 0.028, 0, 0.045, 0.05, 0.022), -S.ell(x, y, z, 0, 0.034, 0.022, 0.033, 0.039, 0.022), 0.005); if (s > 0) d = S.smax(d, -S.sph(x, y, z, 0.03, 0.072, 0, 0.034), 0.004); return d; };
      Fl.add(carve(fn, [-0.06, -0.03, -0.035], [0.06, 0.09, 0.035], 0.0125, 0.9), { at: MM([s * 0.086, 1.232, 0.79], [-0.15, s * 0.45, -s * 0.5, 'YXZ']), bone: id['e' + (s > 0 ? 1 : 0)], uv: 6, col: (x, y, z, nx, ny, nz, o) => { const q = vn(x * 60, y * 60, z * 60), v = 0.72 + 0.3 * q; o[0] = v; o[1] = v * 0.9; o[2] = v * 0.8; if (nz < -0.2) mix3(o, 0.14, 0.1, 0.09, 0.8 * c01(1.2 - y * 9)); else if (nz > 0.2) mix3(o, 0.5, 0.36, 0.3, 0.7); } });
    }
    // ---- the mane in locks: a ruff standing out round the face; behind it row on row falling back over the neck and the shoulders and down the breast
    const rn = (i, k) => hsh(i * 3.17 + k * 41.3), DK = [0.15, 0.095, 0.07], RU = [0.5, 0.31, 0.17], GO = [0.98, 0.78, 0.5], BK = [0.085, 0.06, 0.05], mx = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
    let k = 0, hangW = null; const weigh0 = Fl.weigh; Fl.weigh = function (x, y, z, own) { const L = weigh0.call(this, x, y, z, own); if (!hangW) return L; const [bn, w] = hangW, r = L.slice(0, 3); let s = 0; for (const q of r) s += q[1]; return r.map((q) => [q[0], q[1] / s * (1 - w)]).concat([[bn, w]]); };
    const maneC = (z) => [0, z > 0.6 ? lerp(0.98, 1.1, c01((z - 0.6) / 0.26)) : lerp(0.86, 0.98, c01((z - 0.3) / 0.3)), z], under = (x, y, z) => Math.min(maneM(x, y, z), trunk(x, y, z));
    const lock = (from, d, grow, L, w, dr, c0, c1, tw, o) => { const [p, n] = skinAt((o && o.fn) || all, from, d, 0.6); Fl.lock(p, n, grow(n), L, w, dr, c0, c1, Object.assign({ twist: tw }, o)); };
    for (let r = 0; r < 13; r++) {
      const z = 0.9 - r * 0.047, n = Math.round(lerp(74, 58, r / 12));
      for (let i = 0; i < n; i++) {
        k++; const a = (i + 0.5 * (r % 2) + (rn(k, 1) - 0.5) * 0.7) / n * TAU - PI, u = Math.abs(a) / PI, front = c01(1 - r / 2.2), zz = z + (rn(k, 2) - 0.5) * 0.035; if (r > 9 && u > 0.5 && u < 0.62) continue;
        const L = (u < 0.7 ? lerp(0.15, 0.25, sm(u / 0.7)) : lerp(0.25, 0.17, (u - 0.7) / 0.3)) * (0.7 + 0.6 * rn(k, 3)) * (r > 8 ? 0.85 : 1) * (1 - 0.42 * front * (c01(1 - u / 0.3) + seg(u, 0.72, 0.9))), s = a < 0 ? -1 : 1, light = c01(front * 0.9 + (1 - u) * 0.3 + (rn(k, 4) - 0.5) * 0.5 - r * 0.035), tip = mx(mx(RU, BK, c01(u * 1.35 - 0.25 + r * 0.03)), GO, light), root = mx(DK, mx(DK, RU, 0.6), light);
        hangW = u > 0.72 ? [id.m2, 0.6] : u > 0.22 ? [s < 0 ? id.m0 : id.m1, 0.5] : null;
        lock(maneC(zz), [sin(a), cos(a), front * 0.2], (nn) => { const t = lay(nn, [s * 0.25 * sin(u * PI), -0.25 - 0.9 * u, -0.85 + 0.3 * u], 0.55); return [lerp(t[0], nn[0] + (rn(k, 6) - 0.5) * 0.4, front * 0.75), lerp(t[1], nn[1] - 0.15, front * (u < 0.3 ? 0.35 : 0.75)), lerp(t[2], 0.12, front * (u < 0.3 ? 0.3 : 0.75))]; }, L, 0.0115 + 0.008 * rn(k, 5), 0.2 + 0.16 * u, root, tip, (rn(k, 7) - 0.5) * 1.1, { fn: under, flat: k % 3 > 0 });
      }
    }
    // (the fringe under the breast, back between the fore legs)
    for (let i = 0; i < 84; i++) { k++; hangW = [id.m2, 0.45]; const z = lerp(0.72, 0.26, rn(k, 1)), a = PI + (rn(k, 2) - 0.5) * 1.1, q0 = skinAt(all, [0, 0.8, z], [sin(a), cos(a), z > 0.6 ? 0.5 : 0], 0.6)[0]; if (q0[1] < 0.54 || Math.abs(q0[0]) > 0.1) continue; lock([0, 0.8, z], [sin(a), cos(a), z > 0.6 ? 0.5 : 0], (nn) => [nn[0] * 0.3, -1, -0.15], 0.07 + 0.09 * rn(k, 3), 0.011 + 0.006 * rn(k, 4), 0.05, DK, rn(k, 5) > 0.6 ? RU : BK, rn(k, 6) * 3, { flat: true }); } hangW = null;
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { k++; const t = i / 8, q0 = skinAt(all, [s * 0.16, 0.66 - t * 0.22, 0.32 + t * 0.03], [s * (rn(k, 3) - 0.4) * 0.6, 0, -1], 0.6)[0]; if (q0[2] < 0.15) continue; lock([s * 0.16, 0.66 - t * 0.22, 0.32 + t * 0.03], [s * (rn(k, 3) - 0.4) * 0.6, 0, -1], (n) => lay(n, [0, -1, -0.25], 0.5), 0.05 + 0.03 * rn(k, 1), 0.0075, 0.1, RU, rn(k, 4) > 0.5 ? BK : RU, rn(k, 2) - 0.5); }
    for (let i = 0; i < 44; i++) { k++; const t = Math.pow(i / 43, 0.8), a = TP[3], b = TP[4], c = [0, lerp(a[1] + 0.03, b[1], t), lerp(a[2] + 0.02, b[2], t)], f = rn(k, 1) * TAU, D = [0, b[1] - a[1], b[2] - a[2]]; Fl.lock([c[0] + cos(f) * 0.014, c[1] + sin(f) * 0.014, c[2]], [cos(f), sin(f), 0], [cos(f) * 0.35, D[1] * 4 + sin(f) * 0.35, D[2] * 5], 0.1 + 0.08 * rn(k, 2), 0.013, 0.04, DK, rn(k, 3) > 0.7 ? RU : BK, { bone: id.t3 }); }
    for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { k++; const t = i / 11; lock([s * 0.03, HO[1] - 0.05 - t * 0.02, HO[2] - 0.01 + 0.03 * rn(k, 3)], [s, 0.5 - t * 1.5, 0], (n) => lay(n, [0, -0.5, -1], 0.5), 0.045 + 0.03 * rn(k, 1), 0.01, 0.1, RU, GO, rn(k, 2) - 0.5); }
    for (const [a, b] of LASH) {
      const N = 9, P = []; for (let i = 0; i < N; i++) { const t = i / (N - 1); P.push(skinAt(all, [0, lerp(a[1], b[1], t) + 0.01 * sin(t * 5 + a[2] * 9), lerp(a[2], b[2], t)], [Math.sign(a[0]), 0.15, 0], 0.5)); }
      const p = [], n = [], ix = [], T = V(), W = V(), Nn = V(); P.forEach(([q, m], i) => { const A = P[Math.max(0, i - 1)][0], C = P[Math.min(N - 1, i + 1)][0]; T.set(C[0] - A[0], C[1] - A[1], C[2] - A[2]); Nn.set(m[0], m[1], m[2]); W.crossVectors(Nn, T).normalize(); const w = 0.0105 * Math.pow(sin(PI * (0.04 + 0.92 * i / (N - 1))), 0.7) * (0.8 + 0.4 * hsh(i + a[2] * 50)); for (const [u, h] of [[-1, 0.0005], [0, 0.0055], [1, 0.0005]]) { p.push(q[0] + W.x * w * u + Nn.x * h, q[1] + W.y * w * u + Nn.y * h, q[2] + W.z * w * u + Nn.z * h); const l = hyp(1, 0.6 * u); n.push((Nn.x + W.x * 0.6 * u) / l, (Nn.y + W.y * 0.6 * u) / l, (Nn.z + W.z * 0.6 * u) / l); } });
      for (let i = 0; i < N - 1; i++) for (let j = 0; j < 2; j++) { const q = i * 3 + j; ix.push(q, q + 1, q + 3, q + 3, q + 1, q + 4); }
      { const e1 = V(p[3] - p[0], p[4] - p[1], p[5] - p[2]), e2 = V(p[9] - p[0], p[10] - p[1], p[11] - p[2]); if (e1.cross(e2).dot(V(n[0], n[1], n[2])) < 0) for (let i = 0; i < ix.length; i += 3) { const z = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = z; } }
      let vi = 0; Fl.add({ p, n, ix }, { uv: 6, col: (x, y, z, nx, ny, nz, o) => { const c = vi++ % 3 === 1, q = 0.85 + 0.3 * vn(x * 50, y * 50, z * 50); o[0] = (c ? 0.72 : 0.5) * q; o[1] = (c ? 0.38 : 0.24) * q; o[2] = (c ? 0.34 : 0.19) * q; } });
    }
    const out = { hide: (Fl.gain = 0.95, Fl).done() };

    // ---- what is wet or hard
    const W = new Flesh(LB), IVORY = (x, y, z, nx, ny, nz, o) => { const q = vn(x * 120, y * 120, z * 120); o[0] = 0.86 - 0.12 * q; o[1] = 0.76 - 0.16 * q; o[2] = 0.54 - 0.2 * q; };
    const tooth = (p, l, r, dn, hook, lean, bone) => { const g = new THREE.ConeGeometry(r, l, 6, l > 0.03 ? 3 : 1, true), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const v = (P.getY(i) + l / 2) / l; P.setZ(i, P.getZ(i) * 1.2 - hook * v * v); P.setX(i, P.getX(i) + lean * v); } g.computeVertexNormals(); W.add(plain(g), { at: MM([p[0] + HO[0], p[1] + HO[1] - dn * (l / 2 - 0.006), p[2] + HO[2]], [dn > 0 ? PI : 0, 0, 0], [1, 1, dn > 0 ? -1 : 1]), bone, uv: 12, col: (a, b, c, nx, ny, nz, o) => { IVORY(a, b, c, nx, ny, nz, o); mix3(o, 0.4, 0.22, 0.13, c01((0.36 - b / l - 0.5) / 0.36) * 0.75); } }); };
    for (const s of [-1, 1]) {
      tooth([s * 0.029, -0.046, 0.222], 0.062, 0.0105, 1, 0.012, s * 0.004, id.head); tooth([s * 0.024, -0.073, 0.208], 0.05, 0.0092, -1, 0.01, s * 0.004, id.jaw); for (let i = 0; i < 3; i++) { tooth([s * (0.005 + i * 0.008), -0.048, 0.24 - i * 0.003], 0.014 + i * 0.002, 0.004, 1, 0, 0, id.head); tooth([s * (0.004 + i * 0.006), -0.072, 0.222 - i * 0.002], 0.012, 0.0035, -1, 0, 0, id.jaw); }
      for (let i = 0; i < 3; i++) { tooth([s * (0.036 + i * 0.006), -0.044 + i * 0.004, 0.165 - i * 0.036], 0.022 + 0.004 * (i % 2), 0.009, 1, 0.003, 0, id.head); tooth([s * (0.033 + i * 0.006), -0.068 + i * 0.004, 0.15 - i * 0.036], 0.02, 0.0085, -1, 0.003, 0, id.jaw); }
    }
    W.add(carve((x, y, z) => S.ell(x, y, z, 0, -0.07 + 0.5 * (z - 0.12) * (z - 0.12), 0.11, 0.028, 0.0095, 0.1) + Math.max(0, 0.004 - Math.abs(x)) * 0.8, [-0.05, -0.1, -0.01], [0.05, -0.04, 0.23], 0.0155), { to: HO, bone: id.jaw, uv: 10, col: (x, y, z, nx, ny, nz, o) => { const q = vn(x * 160, y * 160, z * 160); o[0] = 0.62 - 0.1 * q; o[1] = 0.25 - 0.06 * q; o[2] = 0.24 - 0.06 * q; } });
    // (the roof and the back of the mouth)
    W.add(plain(new THREE.SphereGeometry(1, 10, 6)), { at: MM([0, HO[1] - 0.045, HO[2] + 0.1], null, [0.04, 0.016, 0.115]), bone: id.head, uv: 8, col: (x, y, z, nx, ny, nz, o) => { o[0] = 0.24; o[1] = 0.07; o[2] = 0.07; } });
    W.add(carve((x, y, z) => { const ax = Math.abs(x); let d = S.ell(ax, y, z, 0, 0.024, 0.246, 0.033, 0.018, 0.018); d = smin(d, S.ell(ax, y, z, 0.0, 0.006, 0.25, 0.016, 0.02, 0.014), 0.014); d = S.smax(d, -S.ell(ax, y, z, 0.0185, 0.017, 0.264, 0.0085, 0.0065, 0.013), 0.005); return S.smax(d, -(S.cap(0, y, z, 0, 0.004, 0.268, 0, -0.03, 0.262, 0.002) + ax), 0.004); }, [-0.045, -0.03, 0.21], [0.045, 0.055, 0.28], 0.0088), { to: HO, bone: id.head, uv: 16, col: (x, y, z, nx, ny, nz, o) => { const q = 0.8 + 0.4 * vn(x * 200, y * 200, z * 200), b = c01((vn(x * 60, y * 60, 3) - 0.55) * 5); o[0] = lerp(0.36, 0.13, b) * q; o[1] = lerp(0.2, 0.09, b) * q; o[2] = lerp(0.18, 0.09, b) * q; } });
    for (const s of [-1, 1]) for (const [px, pz, bn, k2] of [[0.163, 0.49, 'fp', 1], [F.RF[0], F.RF[2] + 0.03, 'rp', 0.92]]) for (let i = 0; i < 4; i++) {
      const t = (i - 1.5) / 1.5, e = (0.1 - Math.abs(t) * 0.026) * k2, L = bn === 'fp' ? 0.05 : 0.032, g = new THREE.ConeGeometry(0.0095, L, 5, 3, true), P = g.attributes.position; for (let q = 0; q < P.count; q++) { const v = P.getY(q) / L + 0.5; P.setZ(q, P.getZ(q) * 1.4 - 0.016 * v * v); } g.computeVertexNormals();
      W.add(plain(g), { at: MM([s * (px + t * 0.058 * k2), 0.03, pz + e + 0.038], [1.85, s * t * 0.2, 0, 'YXZ']), bone: id[bn + (s > 0 ? 1 : 0)], uv: 12, col: (x, y, z, nx, ny, nz, o) => { const v = y / L + 0.5; o[0] = lerp(0.22, 0.66, v); o[1] = lerp(0.17, 0.56, v); o[2] = lerp(0.13, 0.4, v); } });
    }
    // whiskers
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const r = Math.floor(i / 3), q = i % 3; W.spike([s * (0.048 + q * 0.004), HO[1] - 0.014 - r * 0.011, HO[2] + 0.225 - q * 0.016], [s, 0.12 - r * 0.22, 0.25 - q * 0.3], 0.1 + 0.03 * hsh(i), 0.0013, { n: 3, s: 3, curl: [0, -0.1, -0.06], bone: id.head, sink: 2, pow: 0.5, col: () => [0.9, 0.86, 0.76] }); }
    for (const s of [-1, 1]) W.add(plain(new THREE.SphereGeometry(1, 8, 6)), { at: MM([s * (0.0565 + 0.0145 * 0.3), HO[1] + 0.0362, HO[2] + 0.0885 + 0.0145 * 0.93], [0, s * 0.3, 0], [0.0055, 0.0057, 0.002]), bone: id.head, uv: 1, col: (x, y, z, nx, ny, nz, o) => { o[0] = o[1] = o[2] = 0.01; } });
    out.wet = W.done();
    const Y = new Flesh(LB); for (const s of [-1, 1]) Y.add(plain(new THREE.SphereGeometry(0.0145, 18, 14)), { to: [s * 0.0565, HO[1] + 0.0365, HO[2] + 0.0885], bone: id.head, uv: 1, col: (x, y, z, nx, ny, nz, o) => { const r = hyp(nx - s * 0.28, ny - 0.02); o[0] = o[1] = o[2] = r < 0.27 ? 0.02 : nz > 0 ? 0.85 - 0.8 * c01((r - 0.42) * 5) : 0.05; } }); out.eye = Y.done();
    // ---- what the ring put on it: a girth of leather studded with iron behind the shoulders, a strap along the back to a second one, broken chain from
    // its ring; an iron on the right fore leg with what is left of another
    const Gr = new Flesh(LB), ring = (z, c, n, tl) => [...Array(n)].map((_, i) => { const a = i / n * TAU; return skinAt(trunk, [0, c, z + (tl || 0) * cos(a)], [sin(a), cos(a), 0], 0.5); });
    const R1 = ring(0.07, 0.84, 34, -0.04), R2 = ring(-0.2, 0.87, 30, -0.02); strap(Gr, R1, 0.075, 0.014, LEATHER(0.62, 3)); strap(Gr, R2, 0.042, 0.011, LEATHER(0.5, 7)); strap(Gr, [...Array(8)].map((_, i) => skinAt(trunk, [0, 0.86, lerp(0.06, -0.2, i / 7)], [0, 1, 0], 0.5)), 0.045, 0.012, LEATHER(0.55, 5), { open: true });
    const dome = plain(new THREE.SphereGeometry(0.0125, 7, 4, 0, TAU, 0, PI / 2)), on = (q, d) => { const n = V(q[1][0], q[1][1], q[1][2]); return new THREE.Matrix4().compose(V(q[0][0], q[0][1], q[0][2]).addScaledVector(n, d), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n), V(1, 0.8, 1)); };
    R1.forEach((q, i) => { if (i % 2 === 0) for (const dz of [-0.02, 0.02]) Gr.add(dome, { at: on([[q[0][0], q[0][1], q[0][2] + dz], q[1]], 0.0125), uv: 8, col: IRON }); }); R2.forEach((q, i) => { if (i % 3 === 0) Gr.add(dome, { at: on(q, 0.009), uv: 8, col: IRON }); });
    { const q = skinAt(trunk, [0, 0.84, 0.06], [1, 0.05, 0], 0.5), p = [q[0][0] + 0.022, q[0][1] - 0.01, q[0][2]]; Gr.add(plain(new THREE.TorusGeometry(0.034, 0.0075, 6, 16)), { at: MM(p, [0, PI / 2, 0]), bone: id.body, uv: 6, col: IRON }); links(Gr, [p[0] + 0.006, p[1] - 0.034, p[2]], 7, 0.0185, IRON, id.c0); }
    Gr.add(plain(new THREE.CylinderGeometry(0.056, 0.053, 0.05, 16, 1, true)), { at: MM([-0.16, 0.235, 0.414], [0.12, 0, 0]), bone: id.fl0, uv: 6, col: IRON }); for (const y of [0.21, 0.26]) Gr.add(plain(new THREE.TorusGeometry(0.055, 0.0065, 5, 16)), { at: MM([-0.16, y, 0.414 - (y - 0.235) * 0.12], [PI / 2 + 0.12, 0, 0]), bone: id.fl0, uv: 6, col: IRON }); links(Gr, [-0.222, 0.245, 0.414], 4, 0.0165, IRON, id.c1);
    out.gear = Gr.done();
    const hc = (t) => [0, 0.9, lerp(0.34, -0.66, t)];
    out.K = { bones: LB, big: 1.3, at: (t, a) => skinAt(all, hc(t), [sin(a), cos(a), 0], 0.6), horns: [-1, 1].map((s) => [[s * 0.062, HO[1] + 0.085, HO[2] - 0.0], [s * 0.5, 0.75, -0.35], id.head]), hornL: 0.8,
      mask: (M, col) => M.add(carve((x, y, z) => S.smax(S.smax(skull(x, y, z) - 0.006, HO[1] + 0.012 + (vn(x * 70, 3, z * 70) - 0.5) * 0.014 - y, 0.004), -hyp(Math.abs(x) - 0.06, y - HO[1] - 0.037, (z - HO[2] - 0.1) * 0.8) + 0.025, 0.004), [-0.14, HO[1] - 0.02, HO[2] - 0.0], [0.14, HO[1] + 0.13, HO[2] + 0.26], 0.0155, 0.91), { bone: id.head, uv: 6, col: (x, y, z, nx, ny, nz, o) => { const c = col(0.4 + 0.5 * vn(x * 40, y * 40, z * 40)), cr = Math.abs(vn(x * 34 + 9, y * 34, z * 20) - 0.5) < 0.018 ? 0.45 : 1; o[0] = c[0] * cr; o[1] = c[1] * cr; o[2] = c[2] * cr; } }) };
    return out;
  };
  FL.CUT.fplion = lionGeo; FL.EYES.fplion = 0.009; X.PLANCOL.fplion = { skin: '#e0b074', sec: '#ffffff', rough: 1, blood: 0x6a0c0c, tex: 'skin' };

  // the hide's bones from the joints: called just before it is drawn
  const lionSolve = (J, inner, st) => {
    const id = LB.id, F = V(), K = V(), pole = V(), qf = new THREE.Quaternion(), ql = new THREE.Quaternion(), DN = new THREE.Quaternion(), qs = new THREE.Quaternion(), eu = new THREE.Euler();
    const D = [-1, 1].map((s) => { const m = (p) => side(p, s); return { f: [way(m(LC.FH), m(lLeg.el)), way(m(lLeg.el), m(LC.FF))], r: [way(m(LC.RH), m(lLeg.st)), way(m(lLeg.st), m(lLeg.hk)), way(m(lLeg.hk), m(LC.RF))] }; });
    return (R) => {
      const P = R.pos, Q = R.rot; for (const [k, o] of [['body', J.body], ['loin', J.loin], ['rear', J.rear], ['neck', J.neck], ['head', J.head], ['jaw', J.jaw]]) where(o, inner, P[id[k]], Q[id[k]]); J.tail.forEach((o, i) => where(o, inner, P[id['t' + i]], Q[id['t' + i]]));
      for (const i of [0, 1]) { const s = i ? 1 : -1; hangOn(R, id['e' + i], id.head, -0.5 * st.ear, 0, s * -0.45 * st.ear); hangOn(R, id['m' + i], id.neck, st.mx, 0, st.mz * 0.8); } hangOn(R, id.m2, id.neck, st.mx * 1.6, 0, st.mz);
      for (let i = 0; i < 4; i++) {
        const rear = i > 1, j = i % 2, s = j ? 1 : -1, d = D[j], tr = rear ? id.rear : id.body, h = rear ? LC.RH : LC.FH, at = R.kit[tr].at; where(J.feet[i], inner, F, qf); ql.copy(Q[tr]);
        // (the shoulder goes some way with the leg: the blade slides on the ribs)
        K.set(s * h[0] - at[0], h[1] - at[1], h[2] - at[2]); if (!rear) { const q = J.feet[i].position; K.z += cl((q.z - J.body.position.z - 0.23) * 0.22, -0.09, 0.11); K.y += cl((q.y - 0.155) * 0.12, 0, 0.06); } K.applyQuaternion(ql).add(P[tr]); pole.set(s * (rear ? 0.12 : 0.05), rear ? 0.1 : 0, rear ? 1 : -1).applyQuaternion(ql);
        if (!rear) { two(R, id['fu' + j], id['fl' + j], id['fp' + j], K, F, ql, d.f, LC.fa, LC.fb, pole); Q[id['fp' + j]].copy(qf); }
        else { goat(R, id['ru' + j], id['rl' + j], id['rm' + j], id['rp' + j], K, F, ql, d.r, LC, pole, 1, 0); Q[id['rp' + j]].copy(qf); }
      }
      // (the chains hang, whatever it does)
      for (const [k, p] of [['c0', 'body'], ['c1', 'fl0']]) { hangOn(R, id[k], id[p]); DN.setFromEuler(eu.set(st.cx * (k === 'c1' ? 1.3 : 1), 0, k === 'c0' ? Math.max(st.cz, -0.05) : st.cz)); inner.getWorldQuaternion(qs); Q[id[k]].slerp(DN, 0.88); }
    };
  };
  const RESTF = [[-LC.FF[0], LC.FF[1], LC.FF[2]], [LC.FF[0], LC.FF[1], LC.FF[2]], [-LC.RF[0], LC.RF[1], LC.RF[2]], [LC.RF[0], LC.RF[1], LC.RF[2]]];
  // when in its stride each foot comes down (right fore, left fore, right hind, left hind): at a walk one after another, at a run the hind pair and then the fore
  const WALK = [0.75, 0.25, 0.5, 0.0], RUN = [0.6, 0.48, 0.1, 0.0], lionStride = (g) => lerp(1.02, 2.7, g);
  // a short close coat: fine hairs all lying one way, in soft waves where it turns, hardly any relief (0.3 m a tile)
  const PELT = [512, 0.42, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float w = fbm(uv, 3., 4.), cl = fbm(uv, 7., 7.); vec2 q = uv + vec2((w - .5) * .07, 0.);
  float a = vnA(vec2(q.x * 96., q.y * 9.), vec2(96., 9.), 1.), b = vnA(vec2(q.x * 210., q.y * 17.), vec2(210., 17.), 2.), c = vnA(vec2(q.x * 440., q.y * 34.), vec2(440., 34.), 3.);
  float hr = a * .36 + b * .38 + c * .26; h = .5 + (hr - .5) * .5 + (cl - .5) * .22;
  vec3 k = mix(vec3(.50, .40, .30), vec3(.96, .90, .80), smoothstep(.26, .74, hr)); k *= .86 + .28 * cl; k = mix(k, k * vec3(.84, .70, .56), smoothstep(.5, .78, w) * .6);
  col = S(k); rough = .82 + (b - .5) * .14; metal = 0.;
}`];
  const pelt = () => { const X0 = G.GFX; if (X0 && X0.EXSRC && !X0.EXSRC.fpPelt) X0.EXSRC.fpPelt = PELT; return X0 && X0.EXSRC ? 'fpPelt' : 'fa_pelt'; }; pelt();
  B.fplion = function (root, M, opts, def) {
    const rt = joint(root, 0, 0, 0), body = joint(rt, 0, 0.86, 0.2), loin = joint(body, 0, 0.04, -0.25), rear = joint(loin, 0, 0, -0.25), neck = joint(body, 0, 0.12, 0.3), head = joint(neck, 0, 0.15, 0.29), jaw = joint(head, 0, -0.03, 0.065), tail = []; let pr = rear, at = [0, 0.9, -0.3];
    for (let i = 0; i < 4; i++) { const o = joint(pr, TP[i][0] - at[0], TP[i][1] - at[1], TP[i][2] - at[2]); tail.push(o); pr = o; at = TP[i]; } const feet = RESTF.map((p) => joint(rt, p[0], p[1], p[2]));
    const J = { body, neck, head, jaw, tail, feet, loin, rear }, st = { ear: 0, mx: 0, mz: 0, cx: 0, cz: 0, vmx: 0, vmz: 0, py: 0 }, rig = new Rig(LB, lionSolve(J, root, st));
    dress(M.skin, pelt(), { roughness: 0.96 }); dress(M.tooth, null, { roughness: 0.36 }); M.tooth.color.set(0xffffff); dress(M.sec, null, { roughness: 0.55, metalness: 0.35 }); M.eye.emissiveIntensity = 0.28; M.eye.roughness = 0.15;
    hang('fplion', root, M, opts, def, rig, new THREE.Sphere(V(0, 0.75, 0.05), 1.75));
    const b = feeder(lionStride), ck = {}, all = [rt, body, loin, rear, neck, head, jaw, ...tail, ...feet], at0 = all.map((o) => o.position.clone()); let last = { t: 0 };
    // act: { k: 'pounce' | 'claw', w, s, T }
    function pose(a, act) {
      for (let i = 0; i < all.length; i++) { all[i].position.copy(at0[i]); all[i].rotation.set(0, 0, 0); }
      const m = b.on ? b.m : c01(a.mv || 0), g = b.on ? b.g : 0, t = (a.t || 0) + b.seed, c0 = (b.on ? b.ph : a.walk || 0) / TAU, still = 1 - m, fl = a.flinch || 0, fw = b.on && b.fw < -0.3 ? -1 : 1, W = m * (1 - g), R = m * g, br = sin(t * 1.9);
      const pn = act && act.k === 'pounce', cw = act && act.k === 'claw', w = act ? act.w : 0, s = act ? act.s : -1, TT = (act && act.T) || 0.6;
      // ---- how it goes
      const DUTY = lerp(0.66, 0.3, g), L = lionStride(g), ST = L * DUTY * 0.92, cy = c0 * TAU;
      let by = 0.86 - 0.025 * m - 0.02 * R + 0.012 * W * cos(cy * 2) + R * 0.06 * sin(cy + 2.6) + 0.004 * br * still, bx = 0, bz = 0.2, px = 0.02 * W * sin(cy * 2) + R * 0.13 * sin(cy + 1.1), py = 0.05 * W * sin(cy) + cl(b.turn * 0.04, -0.14, 0.14), pz = 0.035 * W * sin(cy + 0.6) - 0.03 * b.turn * g * 0.5;
      let lx = R * 0.3 * sin(cy + 3.5) - 0.02 * R, ly = -0.11 * W * sin(cy) - cl(b.turn * 0.06, -0.2, 0.2), nx = -0.02 + 0.16 * W + 0.02 * still * br - 0.05 * R - R * 0.1 * sin(cy + 1.1), ny = cl(b.turn * 0.07, -0.25, 0.25), hx = 0.1 - 0.06 * W - 0.02 * R - 0.05 * sin(cy + 1.1) * R + 0.03 * W * cos(cy * 2), hy = 0, hz = 0, jw = 0.09 + 0.02 * br + 0.1 * R, ear = 0.25 * R;
      const lk = sin(t * 0.43), look = still * 0.34 * Math.sign(lk) * Math.pow(Math.abs(lk), 0.5); hy += look; ny += look * 0.35;
      for (let i = 0; i < 4; i++) {
        const f = feet[i], c = fract(c0 * fw + lerp(WALK[i], RUN[i], g) + (fw < 0 ? 0.5 : 0)), fr = i < 2, r = RESTF[i]; let z, y = 0, p = 0;
        if (c < DUTY) { const u = c / DUTY; z = ST * (0.5 - u); p = u > 0.72 ? (u - 0.72) * (fr ? 2.0 : 1.8) : -0.12 * (1 - Math.min(1, u * 6)) * g; }
        else { const u = (c - DUTY) / (1 - DUTY); z = ST * (-0.5 + sm(u)) + R * 0.16 * sin(PI * u) * (fr ? 1 : 1.1); y = sin(PI * Math.pow(u, 0.85)) * (fr ? lerp(0.1, 0.26, g) : lerp(0.08, 0.2, g)); p = (u < 0.55 ? lerp(0.55, fr ? 1.35 : 0.9, sin(PI * u / 1.1)) : (fr ? 1.35 : 0.9) * (1 - seg(u, 0.55, 0.92)) - 0.15 * seg(u, 0.75, 1)); }
        const lift = Math.max(0, p) * (fr ? 0.045 : 0.02); f.position.set(r[0] * (1 - 0.22 * R) * (1 - 0.1 * W), r[1] + (y + lift) * m, r[2] + z * m + (fr ? 0.02 : 0)); f.rotation.x = p * m;
      }
      // (standing, its weight on three legs: one hind foot drawn up under it)
      feet[2].position.z += 0.07 * still; feet[0].position.z += 0.05 * still; feet[1].position.z -= 0.03 * still; pz += 0.012 * still;
      // ---- the blows
      let tx = 0, ty = 0;
      if (pn) {
        const cr = s < 0 ? seg(w, 0, 0.55) : 1 - seg(s, 0, 0.07), ld = s - TT, air = s >= 0 && ld < 0 ? seg(s, 0, 0.09) : s >= 0 ? 1 - seg(ld, 0, 0.05) : 0, u = c01(s / TT), dn = ld >= 0 ? seg(ld, 0, 0.09) * (1 - seg(ld, 0.2, 0.62)) : 0, wig = s < 0 ? cr * seg(w, 0.45, 0.6) * sin(t * 21) : 0, go = s < 0 ? seg(w, 0.86, 1) : 0;
        by = lerp(by, 0.55 - 0.03 * go, cr); by -= 0.25 * dn; bz -= 0.1 * cr + 0.07 * go; px = lerp(px, 0.13, cr); lx = lerp(lx, 0.02, cr) + 0.03 * Math.abs(wig); ly += 0.07 * wig; pz += 0.045 * wig; nx = lerp(nx, 0.32, cr); hx = lerp(hx, -0.36, cr); hy *= 1 - cr; ear = Math.max(ear, cr, air); jw = lerp(jw, 0.2, cr);
        for (let i = 0; i < 4; i++) { const f = feet[i], r = RESTF[i], fr = i < 2; f.position.x = lerp(f.position.x, r[0] * (fr ? 1.25 : 1.3), cr); f.position.y = lerp(f.position.y, r[1] - (fr ? 0.03 : 0), cr); f.position.z = lerp(f.position.z, r[2] + (fr ? 0.13 - 0.02 * (i ? 1 : -1) : 0.16 + 0.02 * wig * (i === 2 ? 1 : -1)), cr); f.rotation.x *= 1 - cr; }
        if (air > 0) {
          const pit = lerp(-0.46, 0.34, sm(u)), ex = 1 - seg(u, 0.55, 0.95); by = lerp(by, 0.88, air); px = lerp(px, pit, air); lx = lerp(lx, lerp(0.34, -0.2, ex), air); nx = lerp(nx, 0.1 - 0.5 * pit, air); hx = lerp(hx, -0.18 - 0.3 * pit, air); jw = lerp(jw, 0.62, air);
          for (let i = 0; i < 4; i++) { const f = feet[i], r = RESTF[i], fr = i < 2, sd = i % 2 ? 1 : -1; f.position.lerp(tv.set(r[0] * (fr ? 1.2 : 0.95), fr ? lerp(1.02, 0.5, u) + 0.05 * sd : lerp(0.2, 0.34, sin(PI * u)), fr ? 0.95 + 0.06 * sd : lerp(-0.86, -0.4, 1 - ex)), air); f.rotation.x = lerp(f.rotation.x, fr ? lerp(-0.9, -0.3, u) : lerp(0.9, 0.5, 1 - ex), air); f.rotation.z = fr ? -sd * 0.25 * air : 0; }
        }
        if (dn > 0) { px += 0.2 * dn; nx -= 0.1 * dn; hx -= 0.25 * dn; jw += 0.2 * dn; feet[0].position.z += 0.12 * dn; feet[1].position.z += 0.18 * dn; }
        tx = -0.5 * air + 0.2 * cr; ty = cr * 0.55 * sin(t * 11);
      }
      if (cw) {
        // one paw and then the other: up and out to its side, and across
        const E2 = 0.42; for (const n of [0, 1]) {
          const sd = n ? 1 : -1, f = feet[n], s1 = s < 0 ? -1 : s - n * E2, up = n ? (s < 0 ? 0 : seg(s, 0.13, 0.36)) : s < 0 ? seg(w, 0.05, 0.75) : 1, sw = s1 > 0 ? seg(s1, 0, 0.14) : 0, off = s1 > 0 ? 1 - seg(s1, 0.15, n ? 0.45 : 0.32) : 1, k = up * off; if (k <= 0) continue;
          const q = lerp(1, -0.55, sw); tv.set(sd * (0.5 * q + 0.02), lerp(1.06, 0.52, sw) + 0.1 * sin(PI * sw), lerp(0.66, 0.98, sin(PI * Math.min(1, sw * 0.62)))); f.position.lerp(tv, k); f.rotation.set(lerp(f.rotation.x, lerp(-0.5, 0.15, sw), k), sd * lerp(0.2, -0.9, sw) * k, sd * lerp(0.7, -0.7, sw) * k);
          by += 0.05 * k * (1 - sw) - 0.05 * sw * k; bz -= 0.07 * k * (1 - sw); bz += 0.1 * sw * k; bx -= sd * 0.05 * k; px += lerp(-0.26, 0.1, sw) * k; py += sd * lerp(0.2, -0.3, sw) * k; pz += sd * lerp(-0.12, 0.1, sw) * k; hy += -sd * lerp(0.12, -0.16, sw) * k; hz += sd * 0.16 * (1 - 2 * sw) * k; hx += lerp(0.1, -0.12, sw) * k; ear = Math.max(ear, k); jw = Math.max(jw, lerp(0.32, 0.55, sw) * k); lx += 0.16 * k * (1 - sw);
        }
        ty = 0.3 * sin(t * 9);
      }
      // struck: back on its haunches, its head thrown aside
      if (fl > 0) { const sd = b.seed % 2 < 1 ? 1 : -1; by -= 0.07 * fl; bz -= 0.07 * fl; px -= 0.12 * fl; hy += 0.5 * sd * fl; hz += 0.3 * sd * fl; nx -= 0.12 * fl; jw += 0.35 * fl; ear = Math.max(ear, fl); }
      body.position.set(bx, by, bz); body.rotation.set(px, py, pz); loin.rotation.set(lx * 0.5, ly * 0.5, -pz * 0.5); rear.rotation.set(lx * 0.5 - px * 0.25, ly * 0.5, -pz * 0.4); neck.rotation.set(nx - px * 0.45, ny - py * 0.5, -pz * 0.5); head.rotation.set(hx - px * 0.4, hy - py * 0.4, hz); jaw.rotation.set(jw, 0, 0);
      const sw = sin(t * 1.3), sw2 = sin(t * 1.3 - 0.9); tail[0].rotation.set(-0.1 + 0.45 * R + tx - rear.rotation.x - loin.rotation.x - px * 0.6, 0.18 * sw * still + 0.12 * W * sin(cy) + ty * 0.5, 0); tail[1].rotation.set(0.05 + 0.2 * R + tx * 0.5, 0.22 * sw2 * still + 0.16 * W * sin(cy - 0.8) + ty * 0.6, 0); tail[2].rotation.set(0.16 - 0.2 * R, 0.25 * sin(t * 1.3 - 1.7) * still + 0.2 * sin(cy - 1.6) * W + ty * 0.8, 0); tail[3].rotation.set(0.25 + 0.1 * sw - 0.3 * R, 0.3 * sin(t * 1.3 - 2.4) * still + ty, 0);
      st.ear = ear + (still > 0.5 && fract(t * 0.19) < 0.03 ? 0.5 : 0);
    }
    const tv = V();
    // laid on its side: u how far over, k how far the legs have given
    const felled = (u, k, sd) => {
      const th = u * 1.5; rt.rotation.z = -sd * th; rt.position.set(-sd * sin(th) * 0.5, 0.2 * sin(th), 0); body.position.y = lerp(0.86, 0.6, k) + 0.2 * u * k; body.rotation.set(0.12 * k * (1 - u), 0, 0); loin.rotation.set(0.1 * u, 0, 0); rear.rotation.set(0.12 * u, 0, 0); neck.rotation.set(0.25 * k + 0.1 * u, 0, sd * 0.25 * u); head.rotation.set(0.1 * k + 0.12 * u, sd * 0.2 * u, sd * 0.22 * u); jaw.rotation.set(0.1 + 0.25 * u, 0, 0);
      for (let i = 0; i < 4; i++) { const f = feet[i], r = RESTF[i], fr = i < 2, q = (i % 2 ? 1 : -1) * sd; f.position.set(lerp(r[0], r[0] * 0.8 + sd * (q < 0 ? 0.1 : 0.02), u), r[1] + (fr ? 0.06 : 0.1) * u + 0.1 * k * u, r[2] + (fr ? 0.14 + 0.14 * q : 0.02 - 0.16 * q) * u); f.rotation.set((fr ? 0.7 : 0.75) * u, 0, 0); }
      tail.forEach((o, i) => o.rotation.set(i ? 0.02 : 0.5 * u, 0, [0.25, 0.2, 0.25, 0.3][i] * u * sd)); st.ear = 0.3 * u;
    };
    function die(T1) { for (let i = 0; i < all.length; i++) { all[i].position.copy(at0[i]); all[i].rotation.set(0, 0, 0); } const sd = b.seed % 2 < 1 ? 1 : -1, k = seg(T1, 0, 0.34), u = Math.pow(c01((T1 - 0.2) / 0.55), 1.9), bn = T1 > 0.75 ? 0.05 * Math.exp(-(T1 - 0.75) * 9) * Math.abs(sin((T1 - 0.75) * 14)) : 0; felled(u - bn, k, sd); if (T1 > 0.9 && T1 < 1.8) feet[0].rotation.x += 0.08 * sin(T1 * 30) * (1.8 - T1); }
    const model = {
      J, h: 1.38, r: 0.5, rig, fa: { vy: 0, blood: 0x6a0c0c }, fpb: b, joints: all, noCore: true,
      hits: hitBy(root, rig, { n: head, r: 0.19, part: 'head', o: V(0, 0.01, 0.09) }, [['body', 0.3, 0, 0.84, 0.3], ['rear', 0.26, 0, 0.87, -0.5], ['loin', 0.235, 0, 0.86, -0.1], ['neck', 0.25, 0, 1.02, 0.58], ['fl0', 0.11, -0.16, 0.38, 0.37, 2], ['rl0', 0.13, -0.15, 0.5, -0.47, 2], ['fp0', 0.11, -0.163, 0.08, 0.5, 2], ['rp0', 0.1, -0.15, 0.07, -0.52, 2]]),
      orn: { head, back: body, backZ: [-0.3, 0.4], backY: 0.22 },
      animate(a) {
        const dt = clock(ck, a.t || 0); last = a; root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); const w = winding(b, a, dt); pose(a, w > 0 ? { k: 'pounce', w: w * 0.8, s: -1 } : null);
        // it lay with its legs under it: up on the fore legs, then behind
        if (b.rise < 1) { const k = b.rise, f = 1 - seg(k, 0.35, 0.85), h = 1 - seg(k, 0.5, 1); body.position.y -= 0.42 * f; rear.rotation.x += 0.28 * (h - f); body.rotation.x += 0.1 * (f - h); neck.rotation.x += 0.3 * f; }
        // what hangs on it comes after: two springs, thrown by how it rises, falls and turns
        if (dt > 0) { const y = body.position.y + (model.fa.vy || 0) * 0.03, ay = (y - st.py) / dt; st.py = y; for (const [q, v, to, K] of [['mx', 'vmx', cl(-0.05 * b.g - 0.03 * ay, -0.3, 0.3), 90], ['mz', 'vmz', cl(0.05 * b.turn, -0.22, 0.22), 80]]) { st[v] += (K * (to - st[q]) - 9 * st[v]) * dt; st[q] = cl(st[q] + st[v] * dt, -0.4, 0.4); } st.cx = st.mx * 1.6 + 0.3 * b.g + 0.06 * sin((a.t || 0) * 3 + b.seed); st.cz = st.mz + 0.08 + 0.05 * sin((a.t || 0) * 2.3); }
      },
      strike(k, q, o) { layOver(all, q, () => pose(last, Object.assign({ k, w: q.w, s: q.k }, o))); },
      die(e) { root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); die(e.deathT); }, down(k) { root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); if (k > 0.002) die(k * 1.2); },
    };
    return model;
  };

  // ================================================================ 網の剣闘士
  const PG = { hipY: 0.95, hipX: 0.108, L1: 0.43, L2: 0.41, ank: 0.08, spY: 0.11, T: 0.47, shX: 0.205, A1: 0.3, A2: 0.265, g: 1.14, gn: 1.3, hs: 1.06, hd: 1.0, gripY: 0.08, nz: 0.012, foot: 1.05 };
  // the pose he is cut in: his arms and his legs held off by so much; where things are then
  const TH = 0.62, LS = 0.07, SY = PG.hipY + PG.spY, SHY = SY + PG.T - 0.05, SHZ = -0.022, HIY = PG.hipY - 0.03, NY = SY + PG.T, GRX = 0.031, sT = sin(TH), cT = cos(TH), sL = sin(LS), cL = cos(LS);
  const armAt = (s, l, x, z) => [s * (PG.shX + sT * l + cT * (x || 0)), SHY - cT * l + sT * (x || 0), SHZ + (z || 0)], legAt = (s, l) => [s * (PG.hipX + sL * l), HIY - cL * l, 0];
  const armM = (s, mir) => new THREE.Matrix4().compose(V(s * PG.shX, SHY, SHZ), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, s * TH)), V(mir ? -1 : 1, 1, 1)), legM = (s) => new THREE.Matrix4().compose(V(s * PG.hipX, HIY, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, s * LS)), V(1, 1, 1));
  const NB = kit((b) => {
    b('hips', [0, PG.hipY, 0], [0, 0.86, 0], [0, 1.0, 0], 0.135, ['spine', 't0', 't1'], 0.4); b('spine', [0, SY, -0.01], [0, SY + 0.05, 0], [0, 1.43, 0], 0.15, ['hips', 'head', 'u0', 'u1'], 0.35); b('head', [0, NY, 0], [0, NY + 0.05, 0], [0, 1.8, 0], 0.07, ['spine'], 0.3);
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, sh = armAt(s, 0), el = armAt(s, PG.A1), ha = armAt(s, PG.A1 + PG.A2), hi = legAt(s, 0), kn = legAt(s, PG.L1), an = legAt(s, PG.L1 + PG.L2);
      b('u' + i, sh, armAt(s, 0.05), el, 0.058, ['spine', 'l' + i], 0.4); b('l' + i, el, el, ha, 0.042, ['u' + i, 'h' + i], 0.3); b('h' + i, ha, ha, armAt(s, PG.A1 + PG.A2 + 0.08), 0.036, ['l' + i], 0.25);
      b('t' + i, hi, legAt(s, 0.04), kn, 0.085, ['hips', 's' + i], 0.35); b('s' + i, kn, kn, an, 0.05, ['t' + i, 'f' + i], 0.3); b('f' + i, an, an, [an[0], 0.03, 0.1], 0.045, ['s' + i], 0.25);
    }
    b('gl', armAt(1, 0), null, null, 0, []);
  });
  const BRONZE = (x, y, z, nx, ny, nz, o) => { const q = fbm(x * 22, y * 22, z * 22), r = vn(x * 90, y * 90, z * 90), v = 0.62 + 0.5 * q; o[0] = 0.66 * v; o[1] = 0.475 * v; o[2] = 0.265 * v; const g = c01((fbm(x * 34 + 7, y * 34, z * 34 + 3) - 0.55) * 6); mix3(o, 0.25, 0.34, 0.28, g * 0.6); mix3(o, 0.2, 0.15, 0.1, c01((fbm(x * 12 + 40, y * 12, z * 12) - 0.54) * 5) * 0.55); if (r > 0.78) mix3(o, 0.9, 0.68, 0.38, 0.35); };
  const netGeo = (n, rows, L, rad, hang, seed, wt) => {
    // cords tied into a net: n of them from the middle out, tied to each other at each row; lead on its edge
    const p = [], N = [], C = [], ix = [], at = (i, j) => { const a = (i + (j % 2 ? 0.5 : 0)) / n * TAU, v = j / rows; return hang(a, v, hsh(i * 7.1 + j * 3.3 + seed)); }, A = V(), B0 = V(), D = V(), U1 = V(), U2 = V();
    const cord = (a, b, r, k) => { A.fromArray(a); B0.fromArray(b); D.subVectors(B0, A).normalize(); U1.set(D.y, D.z, D.x).addScaledVector(D, -(D.y * D.x + D.z * D.y + D.x * D.z)).normalize(); U2.crossVectors(D, U1); const i0 = p.length / 3; for (const E0 of [A, B0]) for (let q = 0; q < 3; q++) { const f = q / 3 * TAU, x = cos(f), y = sin(f), nx = U1.x * x + U2.x * y, ny = U1.y * x + U2.y * y, nz = U1.z * x + U2.z * y; p.push(E0.x + nx * r, E0.y + ny * r, E0.z + nz * r); N.push(nx, ny, nz); const v = k * (0.8 + 0.4 * hsh(p.length)) * (wt ? 0.42 : 1); C.push(0.17 * v, 0.125 * v, 0.075 * v); } for (let q = 0; q < 3; q++) { const e = (q + 1) % 3; ix.push(i0 + q, i0 + e, i0 + q + 3, i0 + e, i0 + e + 3, i0 + q + 3); } };
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = at(i, j), d = j % 2 ? 1 : -1; cord(a, at(i, j + 1), rad, 1); cord(a, at((i + d + n) % n, j + 1), rad, 0.9); }
    for (let i = 0; i < n; i++) { cord(at(i, rows), at((i + 1) % n, rows), rad * 1.7, 0.8); const q = at(i, rows), g = new THREE.OctahedronGeometry(wt || rad * 4.2, 0), P = g.attributes.position, i0 = p.length / 3; for (let k = 0; k < P.count; k++) { p.push(q[0] + P.getX(k), q[1] + P.getY(k) * 1.5, q[2] + P.getZ(k)); const l = hyp(P.getX(k), P.getY(k), P.getZ(k)); N.push(P.getX(k) / l, P.getY(k) / l, P.getZ(k) / l); C.push(wt ? 0.30 : 0.13, wt ? 0.31 : 0.13, wt ? 0.34 : 0.14); ix.push(i0 + k); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(ix); g.computeBoundingSphere(); return g;
  };
  const NETL = 0.66, heldNet = () => H.gk('fpNetHeld', () => netGeo(13, 7, NETL, 0.0048, (a, v, r) => { const q = 0.014 + 0.115 * Math.pow(v, 0.75) * (1 + 0.45 * sin(a * 4 + 2.2 * v) * v) + 0.012 * r * v; return [cos(a + v * 0.8) * q, -v * NETL * (0.9 + 0.12 * r) - 0.01, sin(a + v * 0.8) * q]; }, 3));
  const NETR = 0.95, openNet = () => H.gk('fpNetOpen', () => netGeo(16, 6, 1, 0.0135, (a, v, r) => { const q = NETR * (0.04 + 0.96 * v) * (1 + 0.05 * (r - 0.5)); return [cos(a) * q, 0.3 * (1 - v * v) + 0.05 * sin(a * 5) * v, sin(a) * q]; }, 9, 0.052));

  const netmanGeo = () => {
    const S = SS(), smin = S.smin, id = NB.id, P = PG, trF = trunkFn(P), peF = pelvisFn(P), thF = thighFn(P), shF = shinFn(P), foF = footFn(P, true), uaF = upperArmFn(P), faF = forearmFn(P), haF = handFn(P, HAND.grip, [0.9, 0.7]), gs = (v, w) => Math.exp(-(v / w) * (v / w));
    const armL = (ax, y, z) => { const dx = ax - P.shX, dy = y - SHY; return [dx * cT + dy * sT, -dx * sT + dy * cT, z - SHZ]; };
    const armF = (lx, ly, lz) => smin(uaF(lx, ly, lz), faF(lx, ly + P.A1, lz), 0.022), legF = (lx, ly, lz) => smin(thF(lx, ly, lz), shF(lx, ly + P.L1, lz), 0.03);
    const trunk = (x, y, z) => {
      const ty = y - SY, zz = z + 0.01, ax = Math.abs(x); let d = trF(x, ty, zz); if (d > 0.09) return d;
      if (zz > 0) {
        // the breast's two plates and the edge under them, the six of the belly, the ribs at its sides
        const pe = 0.3 + 0.03 * sm(c01(ax / 0.15)); d += 0.0065 * gs(ty - pe, 0.014) * c01((0.17 - ax) / 0.03) * c01(ax / 0.015) + 0.006 * gs(ax, 0.011) * seg(ty, 0.0, 0.05) * (1 - seg(ty, 0.4, 0.43)); d -= 0.005 * gs(ty - 0.345, 0.05) * gs(ax - 0.085, 0.055);
        for (const c of [0.055, 0.125, 0.195]) d += 0.0045 * gs(ty - c, 0.0095) * c01((0.078 - ax) / 0.018); d += 0.0055 * gs(ax - 0.086, 0.013) * seg(ty, 0, 0.05) * (1 - seg(ty, 0.22, 0.27)); if (ax > 0.1) d += 0.0045 * sin((ty + ax * 0.9) * TAU / 0.058) * seg(ty, 0.1, 0.15) * (1 - seg(ty, 0.27, 0.32)) * c01((ax - 0.1) / 0.03);
        d -= 0.006 * gs(ty - 0.432 + ax * 0.12, 0.012) * c01((ax - 0.02) / 0.03);
      } else { d += 0.009 * gs(ax, 0.014) * seg(ty, 0, 0.06); d += 0.0055 * gs(ty - 0.24 - ax * 0.35, 0.013) * c01((ax - 0.03) / 0.03); d -= 0.006 * gs(ax - 0.045, 0.02) * (1 - seg(ty, 0.15, 0.24)); d += 0.004 * gs(ax - 0.075 - (ty - 0.3) * 0.2, 0.011) * seg(ty, 0.27, 0.32); }
      return d;
    };
    const all = (x, y, z) => {
      const ax = Math.abs(x); let d = trunk(x, y, z); if (y < 1.16) d = smin(d, peF(x, y - P.hipY, z), 0.05);
      if (y > 0.96) { const [lx, ly, lz] = armL(ax, y, z); d = smin(d, armF(lx, ly, lz), 0.032); }
      if (y < 1.0) { const dx = ax - P.hipX, dy = y - HIY, lx = dx * cL + dy * sL, ly = -dx * sL + dy * cL; d = smin(d, legF(lx, ly, z), 0.03); if (y < 0.2) d = smin(d, foF(x < 0 ? -lx : -lx, ly + P.L1 + P.L2, z), 0.02); }
      return d < 0.05 ? d + (vn(x * 14 + 5, y * 14, z * 14) - 0.5) * 0.004 : d;
    };
    // dead a long while: the colour gone out of it, dark where the blood has sunk, the veins standing; sand to the knee
    const skin = (x, y, z, nx, ny, nz, o) => {
      const p = fbm(x * 7 + 21, y * 7, z * 7), q = vn(x * 40, y * 40, z * 40), v = (0.72 + 0.44 * p) * (0.9 + 0.2 * q); o[0] = 0.98 * v; o[1] = 0.94 * v; o[2] = 0.88 * v;
      mix3(o, 0.56, 0.42, 0.42, c01((fbm(x * 5 + 3, y * 5 + 8, z * 5) - 0.52) * 5) * 0.6); const ve = Math.abs(vn(x * 15 + 30, y * 9, z * 15) - 0.5); mix3(o, 0.42, 0.44, 0.45, c01(1 - ve / 0.022) * 0.3); const far = armL(Math.abs(x), y, z)[1]; if (y > 0.96) mix3(o, 0.5, 0.38, 0.34, seg(-far, 0.4, 0.68) * 0.5);
      const dust = c01((0.5 - y) / 0.5) * (0.45 + 0.6 * q); mix3(o, 0.86, 0.74, 0.58, dust * 0.6); const a = ao(all, x, y, z, nx, ny, nz, 0.028); o[0] *= a; o[1] *= a; o[2] *= a;
    };
    const Fl = new Flesh(NB), sk = { col: skin, uv: 3.4 }; Fl.apart = (x, y, z) => { const [lx, ly] = armL(Math.abs(x), y, z); return y > 0.96 && ly < -0.07 && Math.abs(lx) < 0.08 ? [1.5, 0] : Math.abs(x) < 0.16 ? [0, 0.5] : null; };
    Fl.add(carve(all, [-0.6, 0.985, -0.2], [0.6, 1.64, 0.2], 0.0215, 0.91), sk); Fl.add(carve(all, [-0.28, 0.1, -0.22], [0.28, 1.01, 0.2], 0.0235, 0.91), sk);
    for (const i of [0, 1]) { const s = i ? 1 : -1, M = armM(s, s > 0).multiply(new THREE.Matrix4().makeTranslation(0, -P.A1 - P.A2, 0)); Fl.add(carve(haF, [-0.05, -0.13, -0.075], [0.085, 0.03, 0.085], 0.0108, 0.9), { at: M, uv: 6, bone: id['h' + i], col: (x, y, z, nx, ny, nz, o) => { const v = 0.6 + 0.3 * vn(x * 70, y * 70, z * 70), a = ao(haF, x, y, z, nx, ny, nz, 0.012); o[0] = 0.84 * v * a; o[1] = 0.74 * v * a; o[2] = 0.66 * v * a; } }); Fl.add(carve(all, [s < 0 ? -0.28 : 0.06, -0.02, -0.12], [s < 0 ? -0.06 : 0.28, 0.125, 0.25], 0.0145, 0.9), sk); }
    // a wound over the breast, long since sewn up
    const cut = (F, pts, w, st) => { const P2 = pts.map(([f, d]) => skinAt(all, f, d, 0.4)); strap(F, P2, w, 0.0045, (x, y, z, nx, ny, nz, o) => { const q = vn(x * 80, y * 80, z * 80); o[0] = 0.34 + 0.14 * q; o[1] = 0.14 + 0.07 * q; o[2] = 0.12; }, { open: true }); for (let i = 1; i < P2.length - 1; i++) { const [p, n] = P2[i], a = P2[i - 1][0], b = P2[i + 1][0], D = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), X0 = V(n[0], n[1], n[2]).cross(D).normalize(); F.add(plain(new THREE.CylinderGeometry(0.0022, 0.0022, st, 4, 1)), { at: new THREE.Matrix4().compose(V(p[0] + n[0] * 0.005, p[1] + n[1] * 0.005, p[2] + n[2] * 0.005), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), X0), V(1, 1, 1)), uv: 5, col: (x, y, z, nx, ny, nz, o) => { o[0] = 0.12; o[1] = 0.1; o[2] = 0.08; } }); } };
    cut(Fl, [...Array(9)].map((_, i) => [[lerp(-0.13, 0.05, i / 8), lerp(1.43, 1.2, i / 8) + 0.01 * sin(i), 0], [0, 0, 1]]), 0.011, 0.034); cut(Fl, [...Array(6)].map((_, i) => [[0, lerp(1.2, 1.1, i / 5), lerp(-0.03, 0.05, i / 5)], [-1, 0, 0]]), 0.01, 0.03);
    const out = { hide: Fl.done() };

    // ---- bronze and iron
    const W = new Flesh(NB), HE = NY, hm = (x, y0, z) => {
      const y = y0 - HE, ax = Math.abs(x); let d = S.ell(x, y, z, 0, 0.205, -0.012, 0.096, 0.112, 0.121); d = smin(d, S.ell(x, y, z, 0, 0.135, 0.032, 0.079, 0.1, 0.086), 0.03); d = smin(d, S.ell(x, y, z, 0, 0.065, 0.066, 0.04, 0.03, 0.04), 0.03);
      const cr = hyp(y - 0.205, z + 0.02); d = smin(d, S.smax(S.smax(ax - 0.0085 - 0.005 * gs(cr - 0.172, 0.008), cr - 0.174 - 0.004 * c01((z + 0.02) / 0.12), 0.005), 0.222 - y, 0.01), 0.012); d = smin(d, S.ell(x, y, z, 0, 0.226, -0.008, 0.103, 0.011, 0.127), 0.01);
      d = smin(d, S.cone(x, y, z, 0, 0.205, 0.106, 0, 0.14, 0.124, 0.009, 0.014), 0.012); const ey = y - 0.174 - (ax - 0.036) * 0.3, re = hyp(ax - 0.037, ey * 1.9); d -= 0.005 * gs(re - 0.031, 0.006) * c01((z - 0.04) / 0.03); d -= 0.005 * gs(ax - 0.062 + (0.15 - y) * 0.35, 0.008) * c01((z - 0.02) / 0.03) * c01((0.155 - y) / 0.02); d = S.smax(d, -S.ell(ax, ey, z, 0.037, 0, 0.115, 0.0225, 0.0115, 0.045), 0.004);
      return S.smax(d, -S.ell(x, y, z, 0, 0.02, -0.012, 0.064, 0.085, 0.072), 0.008);
    };
    W.add(carve(hm, [-0.15, HE - 0.005, -0.18], [0.15, HE + 0.42, 0.215], 0.0122, 0.92), { bone: id.head, uv: 5, col: (x, y, z, nx, ny, nz, o) => { BRONZE(x, y, z, nx, ny, nz, o); const a = ao(hm, x, y, z, nx, ny, nz, 0.018); mix3(o, 0.15, 0.2, 0.16, c01(1 - a) * 0.8); o[0] *= a; o[1] *= a; o[2] *= a; const re = hyp((Math.abs(x) - 0.037) / 0.0215, (y - HE - 0.174 - (Math.abs(x) - 0.036) * 0.3) / 0.0112); if (z > 0.05 && re < 1) mix3(o, 0.02, 0.016, 0.012, 1); } });
    const DARK = (x, y, z, nx, ny, nz, o) => { o[0] = 0.02; o[1] = 0.017; o[2] = 0.014; }, disc = plain(new THREE.SphereGeometry(1, 8, 4)), face = (x, y) => { const [p, n] = skinAt(hm, [x, HE + y, 0.02], [x * 1.5, 0, 1], 0.3); return new THREE.Matrix4().compose(V(p[0], p[1], p[2]), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(n[0], n[1], n[2])), V(1, 1, 1)); };
    for (const s of [-1, 1]) for (let r = 0; r < 4; r++) for (let c = 0; c < 3 - (r === 3 ? 1 : 0); c++) W.add(disc, { at: face(s * (0.014 + c * 0.0165), 0.125 - r * 0.017 - c * 0.002).multiply(new THREE.Matrix4().makeScale(0.0045, 0.0045, 0.0016)), bone: id.head, uv: 5, col: DARK });
    for (const s of [-1, 1]) W.add(plain(new THREE.SphereGeometry(0.02, 8, 6)), { at: MM([s * 0.036, HE + 0.172, 0.078], null, [1.1, 1.1, 0.6]), bone: id.head, uv: 5, col: DARK });
    for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * TAU, rz = cos(a) * 0.152; W.add(plain(new THREE.SphereGeometry(0.0055, 6, 4)), { to: [sin(a) * 0.113, HE + 0.235 - 0.42 * Math.max(0, Math.abs(rz + 0.007) - 0.075), 0.012 + rz], bone: id.head, uv: 5, col: BRONZE }); }
    // (its brim, dipping before and behind; the guard of his neck)
    const plate = (g) => W.add(plain(g), { bone: id.head, uv: 5, col: (x, y, z, nx, ny, nz, o) => { BRONZE(x, y, z, nx, ny, nz, o); if (ny < -0.2) { o[0] *= 0.55; o[1] *= 0.55; o[2] *= 0.55; } } }), dip = (z) => 0.42 * Math.max(0, Math.abs(z + 0.007) - 0.075);
    plate(H.sheet((u, v, o) => { const a = -u * TAU, rx = lerp(0.088, 0.134, v), rz = lerp(0.108, 0.18, v); o[0] = sin(a) * rx; o[2] = lerp(-0.008, 0.01, v) + cos(a) * rz; o[1] = HE + 0.229 - dip(o[2]) + 0.004 * gs(v - 0.93, 0.07); }, 40, 5, 0.005, true));
    plate(H.sheet((u, v, o) => { const a = PI + (u - 0.5) * 2.7, f = Math.pow(v, 1.7), c = 1 - Math.pow(Math.abs(2 * u - 1), 5) * 0.35; o[0] = sin(a) * lerp(0.082, 0.132, f); o[2] = -0.016 + cos(a) * lerp(0.094, 0.15, f); o[1] = HE + lerp(0.125, 0.008, v * c); }, 22, 7, 0.005));
    // the guard on his left shoulder: a plate rolled round it, standing up beside his cheek, its rim turned out, a boss and two ridges beaten into it
    const C = armAt(1, 0), gA = (u, v, o) => { const a = (u - 0.5) * 2.7, e = 2 * u - 1, top = 1.755 - 0.1 * e * e * e * e - 0.03 * e * e, lo = 1.315 + 0.05 * e * e, y = lerp(top, lo, v), f = Math.pow(1 - v, 3); let r = 0.104 + 0.055 * f + 0.012 * v; const bo = hyp(a * 0.11, y - 1.5); r += 0.012 * sm(c01(1 - bo / 0.05)) + 0.0045 * gs(bo - 0.075, 0.009) + 0.006 * gs(v - 0.93, 0.03) + 0.005 * gs(v - 0.1, 0.025); o[0] = C[0] + 0.012 + cos(a) * r; o[1] = y; o[2] = C[2] + sin(a) * (r + 0.012); };
    W.add(plain(H.sheet(gA, 26, 20, 0.006)), { bone: id.gl, uv: 5, col: (x, y, z, nx, ny, nz, o) => { BRONZE(x, y, z, nx, ny, nz, o); const bo = hyp((z - C[2]), y - 1.5); mix3(o, 0.13, 0.19, 0.16, (gs(bo - 0.058, 0.01) + gs(bo - 0.09, 0.008)) * 0.55); } });
    // the spear's head: three long barbed prongs on a bar, a socket under them; a spike at its foot
    const SP = armAt(1, P.A1 + P.A2 + P.gripY, -GRX), iron = (g, at, k) => W.add(plain(g), { at: new THREE.Matrix4().makeTranslation(SP[0], SP[1], SP[2]).multiply(at), bone: id.h1, uv: 6, col: (x, y, z, nx, ny, nz, o) => { IRON(x, y, z, nx, ny, nz, o); if (k) mix3(o, 0.78, 0.77, 0.74, k); } }), RX = PI / 2;
    iron(new THREE.CylinderGeometry(0.016, 0.0195, 0.13, 10), MM([0, 0, 0.93], [RX, 0, 0])); iron(new THREE.TorusGeometry(0.02, 0.005, 5, 10), MM([0, 0, 0.875])); iron(new THREE.CylinderGeometry(0.0115, 0.0115, 0.15, 7), MM([0, 0, 0.99], [0, 0, RX]));
    for (const s of [-1, 0, 1]) { iron(new THREE.CylinderGeometry(0.0075, 0.0115, 0.22 + (s ? 0 : 0.045), 7), MM([s * 0.079, 0, 1.095 + (s ? 0 : 0.0225)], [RX, 0, 0])); iron(new THREE.ConeGeometry(0.019, 0.085, 4), MM([s * 0.079, 0, 1.235 + (s ? 0 : 0.045)], [RX, 0, 0], [1, 1, 0.5]), 0.5); for (const q of [-1, 1]) iron(new THREE.ConeGeometry(0.0075, 0.05, 4), MM([s * 0.079 + q * 0.0165, 0, 1.18 + (s ? 0 : 0.045)], [-RX, q * 0.45, 0, 'YXZ'], [1, 1, 0.6]), 0.3); if (s) iron(new THREE.SphereGeometry(0.0145, 7, 5), MM([s * 0.079, 0, 0.99])); }
    iron(new THREE.ConeGeometry(0.0155, 0.1, 6), MM([0, 0, -0.66], [-RX, 0, 0]));
    // ---- the belt's plates and its studs, over the leather below
    const waist = (x, y, z) => smin(trunk(x, y, z), peF(x, y - P.hipY, z), 0.05), loop = (y, n, k) => [...Array(n)].map((_, i) => { const a = i / n * TAU, q = skinAt(waist, [0, y, 0], [sin(a), 0, cos(a)], 0.4); return [[q[0][0] + sin(a) * k, y, q[0][2] + cos(a) * k], [sin(a), 0, cos(a)]]; }), BL = loop(1.035, 40, 0.008), stud = plain(new THREE.SphereGeometry(0.0085, 6, 4)), onQ = (q, dy, k) => new THREE.Matrix4().compose(V(q[0][0] + q[1][0] * k, q[0][1] + dy, q[0][2] + q[1][2] * k), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(q[1][0], q[1][1], q[1][2])), V(1, 1, 0.6));
    BL.forEach((q, i) => { if (i % 2) for (const dy of [-0.038, 0.038]) W.add(stud, { at: onQ(q, dy, 0.013), uv: 5, col: BRONZE, bone: id.spine }); if (i % 8 === 0) { W.add(plain(new THREE.CylinderGeometry(0.031, 0.034, 0.008, 14)), { at: onQ(q, 0, 0.014).multiply(MM([0, 0, 0], [RX, 0, 0])), uv: 5, col: BRONZE, bone: id.spine }); W.add(plain(new THREE.SphereGeometry(0.014, 8, 5)), { at: onQ(q, 0, 0.019), uv: 5, col: BRONZE, bone: id.spine }); } });
    out.wet = W.done();

    // ---- leather and cloth: the belt, the strap of the shoulder guard, the quilted sleeve, the bands on wrist and shins, the loincloth, the spear's shaft
    const Gr = new Flesh(NB); Gr.apart = Fl.apart; strap(Gr, BL, 0.108, 0.012, LEATHER(0.5, 4), { bone: id.spine });
    strap(Gr, [...Array(36)].map((_, i) => { const a = i / 36 * TAU, q = skinAt(trunk, [0, 1.335, 0], [0.62 * cos(a), 0.78 * cos(a), sin(a)], 0.5); return [[q[0][0] + q[1][0] * 0.003, q[0][1] + q[1][1] * 0.003, q[0][2] + q[1][2] * 0.003], q[1]]; }), 0.036, 0.008, LEATHER(0.6, 9), { bone: id.spine });
    const cloth = (r, g, b, k) => (x, y, z, nx, ny, nz, o) => { const q = fbm(x * 11 + k, y * 11, z * 11), f = vn(x * 120, y * 120, z * 120), v = (0.6 + 0.65 * q) * (0.86 + 0.28 * f); o[0] = r * v; o[1] = g * v; o[2] = b * v; mix3(o, 0.24, 0.1, 0.07, c01((fbm(x * 8 + k * 3, y * 8 + 5, z * 8) - 0.6) * 8) * 0.7); };
    const qW = 0.05, slv = (lx, ly, lz) => S.smax(armF(lx, ly, lz) - 0.015 - 0.0075 * Math.sqrt(Math.abs(sin(ly * PI / qW))), Math.max(ly - 0.035, -ly - P.A1 - P.A2 - 0.004), 0.008), lin = cloth(0.74, 0.64, 0.46, 2), TAP = (F, fn, m, b0, b1, cell, tall, col, o) => F.add(carve(fn, b0, b1, cell, 0.93, tall), Object.assign({ at: m, uv: 6, col }, o));
    TAP(Gr, slv, armM(1), [-0.11, -P.A1 - P.A2 - 0.02, -0.11], [0.11, 0.05, 0.11], 0.0195, 0.66, (x, y, z, nx, ny, nz, o) => { lin(x, y, z, nx, ny, nz, o); const k = Math.abs(sin(y * PI / qW)); mix3(o, 0.17, 0.12, 0.08, c01(1 - k / 0.42) * 0.8); });
    for (const y of [-0.13, -0.4]) { const F0 = (lx, ly, lz) => armF(lx, ly, lz) - 0.021, lp = [...Array(18)].map((_, i) => { const a = i / 18 * TAU, q = skinAt(F0, [0, y, 0], [sin(a), 0, cos(a)], 0.14), m = armM(1), p = V(q[0][0], q[0][1], q[0][2]).applyMatrix4(m), n = V(sin(a), 0, cos(a)).transformDirection(m); return [p.toArray(), n.toArray()]; }); strap(Gr, lp, 0.026, 0.007, LEATHER(0.5, y * 9)); }
    const wrapF = (fn, top, lo, t, w) => (lx, ly, lz) => { const s = fract((ly + lx * 0.25 + lz * 0.18) / w); return S.smax(fn(lx, ly, lz) - t - 0.006 * (1 - s), Math.max(ly - top, lo - ly), 0.006); }, edge = (w, c) => (x, y, z, nx, ny, nz, o) => { c(x, y, z, nx, ny, nz, o); const s = fract((y + x * 0.25 + z * 0.18) / w); if (s > 0.8 || s < 0.06) { o[0] *= 0.42; o[1] *= 0.4; o[2] *= 0.38; } };
    TAP(Gr, wrapF(armF, -P.A1 - 0.08, -P.A1 - P.A2 - 0.008, 0.005, 0.042), armM(-1), [-0.08, -P.A1 - P.A2 - 0.02, -0.08], [0.08, -P.A1 - 0.06, 0.08], 0.0165, 0.62, edge(0.042, LEATHER(0.66, 12))); TAP(Gr, wrapF(armF, -0.13, -0.19, 0.005, 0.07), armM(-1), [-0.09, -0.2, -0.09], [0.09, -0.12, 0.09], 0.0175, 0.7, LEATHER(0.5, 15));
    for (const s of [-1, 1]) TAP(Gr, wrapF(legF, -P.L1 - (s < 0 ? 0.07 : 0.03), -P.L1 - P.L2 + 0.02, 0.008, 0.052), legM(s), [-0.11, -P.L1 - P.L2 - 0.02, -0.12], [0.11, -P.L1 + 0.0, 0.1], 0.0205, 0.64, edge(0.052, s < 0 ? cloth(0.62, 0.54, 0.4, 6) : cloth(0.56, 0.47, 0.34, 8)));
    const skirt = (u, v, o) => { const a = u * TAU, sa = sin(a), ca = cos(a), fr = Math.exp(-Math.pow((1 - ca) * 2.1, 2)), bk = Math.exp(-Math.pow((1 + ca) * 1.9, 2)), rag0 = vn(sa * 9 + 3, ca * 9, 1) * 0.05 + vn(sa * 26, ca * 26, 4) * 0.022, L = 0.25 + 0.17 * fr + 0.1 * bk - rag0, fo = (0.011 + 0.024 * v) * (sin(a * 11 + 1.5 * sin(a * 3)) * 0.6 + 0.5 * sin(a * 19 + 2)); const rx = lerp(0.172, 0.232, Math.pow(v, 0.7)) + fo, rz = lerp(0.135, 0.178 - 0.02 * fr, Math.pow(v, 0.7)) + fo; o[0] = sa * rx; o[1] = 1.0 - v * L; o[2] = ca * rz - 0.004; };
    const skG = plain(H.sheet(skirt, 54, 9, 0.006, true)), rd = cloth(0.56, 0.2, 0.13, 5); Gr.add(skG, { uv: 6, col: (x, y, z, nx, ny, nz, o) => { rd(x, y, z, nx, ny, nz, o); const a = Math.atan2(x, z), f = sin(a * 11 + 1.5 * sin(a * 3)) * 0.6 + 0.5 * sin(a * 19 + 2); const k = 0.72 + 0.35 * c01(f * 0.5 + 0.5); o[0] *= k; o[1] *= k; o[2] *= k; mix3(o, 0.5, 0.4, 0.28, c01((0.78 - y) * 4) * 0.5); } });
    Gr.add(plain(new THREE.CylinderGeometry(0.0135, 0.0145, 1.5, 9, 10)), { at: MM([SP[0], SP[1], SP[2] + 0.135], [RX, 0, 0]), bone: id.h1, uv: 5, col: (x, y, z, nx, ny, nz, o) => { const q = vn(x * 200, y * 9, z * 200), v = 0.5 + 0.35 * q; o[0] = 0.58 * v; o[1] = 0.41 * v; o[2] = 0.25 * v; if (Math.abs(y + 0.13) < 0.1) { const t = fract(y / 0.02 + nx * 0.2); o[0] = 0.2 * (0.6 + 0.6 * t); o[1] = 0.13 * (0.6 + 0.6 * t); o[2] = 0.085 * (0.6 + 0.6 * t); } } });
    out.gear = Gr.done();
    const Y = new Flesh(NB); for (const s of [-1, 1]) Y.add(plain(new THREE.SphereGeometry(0.0088, 10, 8)), { to: [s * 0.036, HE + 0.174, 0.0875], bone: id.head, uv: 1, col: (x, y, z, nx, ny, nz, o) => { o[0] = o[1] = o[2] = 1; } }); out.eye = Y.done();
    out.K = { bones: NB, big: 1, up: true, back: [0, -0.35, -0.93], at: (t, a) => skinAt(all, [0, lerp(1.46, 1.0, t), 0], [sin(a), 0.45 * (1 - t) * (1 - t), -cos(a)], 0.5), horns: [-1, 1].map((s) => [[s * 0.07, HE + 0.28, 0.02], [s * 0.8, 0.7, -0.1], id.head]), hornL: 0.7, mask: (M, col) => M.add(carve((x, y, z) => S.smax(hm(x, y, z) - 0.006, HE + 0.25 + (vn(x * 50, 3, z * 50) - 0.5) * 0.02 - y, 0.004), [-0.16, HE + 0.2, -0.18], [0.16, HE + 0.43, 0.2], 0.0165, 0.91), { bone: id.head, uv: 5, col: (x, y, z, nx, ny, nz, o) => { const c = col(0.4 + 0.5 * vn(x * 40, y * 40, z * 40)); o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; } }) };
    return out;
  };
  FL.CUT.fpnet = netmanGeo; FL.EYES.fpnet = 0.0095; X.PLANCOL.fpnet = { skin: '#a8967c', sec: '#ffffff', rough: 1, blood: 0x3a1410, tex: 'skin' };
  B.fpnet = function (root, M, opts, def) {
    const P = PG, T = P.T, J = skeleton(root, P), { hips, spine, head, arms, L } = J, bindA = [-1, 1].map((s) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -s * TH))), bindL = [-1, 1].map((s) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -s * LS)));
    const rig = new Rig(NB, (R) => { const id = NB.id, p = R.pos, q = R.rot, w = (o, k, b) => { where(o, root, p[id[k]], q[id[k]]); if (b) q[id[k]].multiply(b); }; w(hips, 'hips'); w(spine, 'spine'); w(head, 'head'); for (const i of [0, 1]) { const A = arms[i], l = L[i]; w(A.sh, 'u' + i, bindA[i]); w(A.el, 'l' + i, bindA[i]); w(A.hand, 'h' + i, bindA[i]); w(l.hip, 't' + i, bindL[i]); w(l.kn, 's' + i, bindL[i]); w(l.an, 'f' + i, bindL[i]); } hangOn(R, id.gl, id.spine); q[id.gl].slerp(q[id.u1], 0.3); });
    dress(M.skin, 'fa_hide', { roughness: 0.95 }); dress(M.tooth, null, { roughness: 0.42, metalness: 0.72 }); M.tooth.color.set(0xffffff); dress(M.sec, 'fa_sack', { roughness: 1 }); M.eye.emissiveIntensity = 1.5;
    hang('fpnet', root, M, opts, def, rig, new THREE.Sphere(V(0, 1.0, 0.1), 1.9));
    const cordM = H.mkMat(M, { roughness: 1 }, null), net = joint(arms[0].hand, GRX, -P.gripY, 0), netMesh = H.put(net, heldNet(), cordM); netMesh.frustumCulled = false;
    const b = feeder(1.5), ck = {}, all = [root, hips, spine, head, net, ...arms.flatMap((A) => [A.sh, A.el, A.hand]), ...L.flatMap((l) => [l.hip, l.kn, l.an])], at0 = all.map((o) => o.position.clone()), h0 = V(), h1 = V(), to = V(), pole = V(), dir = V(), d2 = V(), iq = new THREE.Quaternion(), nq = new THREE.Quaternion(), nd = V(), pq = new THREE.Quaternion(), pp = V(), DN = V(0, -1, 0); let last = { t: 0 }; b.net = 1;
    // (points and ways given as the whole of him stands, taken into the trunk's own frame)
    const into = (v) => v.sub(hips.position).applyQuaternion(iq.copy(hips.quaternion).invert()).sub(spine.position).applyQuaternion(iq.copy(spine.quaternion).invert()), turnIn = (v) => v.applyQuaternion(iq.copy(hips.quaternion).multiply(spine.quaternion).invert()).normalize();
    const hangNet = (d, spin, sx, sy) => { where(arms[0].hand, root, pp, pq); nq.setFromUnitVectors(DN, nd.copy(d).normalize()); net.quaternion.copy(pq.invert()).multiply(nq); net.rotateY(spin); net.scale.set(sx, sy, sx); };
    // (the spear runs the way it is told to whatever the forearm does: the wrist gives)
    const aq = new THREE.Quaternion(), ax0 = V(), ay0 = V(), am = new THREE.Matrix4(), level = (A, d) => { aq.copy(A.sh.quaternion).multiply(A.el.quaternion); ay0.set(0, 1, 0).applyQuaternion(aq); ay0.addScaledVector(d, -ay0.dot(d)); if (ay0.lengthSq() < 1e-4) return; ay0.normalize(); ax0.crossVectors(ay0, d); am.makeBasis(ax0, ay0, d); A.hand.quaternion.setFromRotationMatrix(am).premultiply(aq.invert()); };
    // act: { k: 'net' | 'thrust' | 'sweep', w, s }
    function pose(a, act) {
      for (let i = 0; i < all.length; i++) all[i].position.copy(at0[i]); root.rotation.set(0, 0, 0);
      const m = b.on ? b.m : c01(a.mv || 0), cy = b.on ? b.ph : a.walk || 0, t = (a.t || 0) + b.seed, still = 1 - m, fl = a.flinch || 0, s1 = sin(cy), fw = b.on && b.fw < 0 ? -1 : 1, br = sin(t * 1.7), run = b.on ? c01((b.v - 3) / 3) : 0;
      const k = act ? act.k : '', w = act ? act.w : 0, s = act ? act.s : -1, N = k === 'net', F = k === 'thrust', S2 = k === 'sweep';
      const nu = !N ? 0 : s < 0 ? seg(w, 0, 0.3) : 1 - seg(s, 0.4, 0.85), nc = N ? (s < 0 ? seg(w, 0.86, 1) : 1) : 0, nt = N && s >= 0 ? seg(s, 0, 0.13) : 0, nf = nt * nu;
      const fu = !F ? 0 : s < 0 ? seg(w, 0, 0.6) : 1 - seg(s, 0.42, 0.85), ft = F && s >= 0 ? seg(s, 0, 0.1) : 0, fb = fu * (1 - ft), ff = fu * ft, su = !S2 ? 0 : s < 0 ? seg(w, 0, 0.7) : 1 - seg(s, 0.45, 0.9), sw = S2 && s >= 0 ? seg(s, 0, 0.2) : 0, q = lerp(1.5, -1.05, sw);
      // (on his guard: the left foot and the left shoulder before, low in the knees)
      const g = gait(cy, lerp(0.7, 1.05, run) * m * fw, lerp(0.08, 0.16, run), 0), G0 = still * 0.9 + 0.1, hy = P.hipY - 0.045 - 0.03 * m * Math.abs(cos(cy)) - 0.03 * G0 - 0.09 * ff - 0.05 * fb - 0.05 * su - 0.04 * nu - 0.06 * fl + 0.004 * br, hyw = -0.3 * still - 0.12 * m + 0.1 * s1 * m * -1;
      hips.position.set(0.012 * s1 * m, hy, 0.02 + 0.1 * ff - 0.06 * fb - 0.03 * nu * (1 - nt) + 0.07 * nf); hips.rotation.set(0.03 + 0.05 * run, lerp(hyw, hyw * 0.4 + 0.2, nu) - 0.55 * nf - 0.1 * fb - 0.15 * ff + 0.35 * su * (1 - sw * 1.9), 0.025 * s1 * m);
      const hw = hips.rotation.y; spine.rotation.set(0.12 + 0.06 * m + 0.1 * run - 0.16 * nu * (1 - nt) + 0.3 * nf - 0.05 * fb + 0.24 * ff + 0.08 * su - 0.34 * fl + 0.01 * br, -0.16 - 0.1 * s1 * m * -1 + 0.3 * nu * (1 - nt) - 0.35 * nf + 0.18 * fb - 0.45 * ff + su * lerp(0.6, -0.5, sw), 0.02 * s1 * m + 0.05 * nu * (1 - nt) - 0.05 * ff);
      const ry = hw + spine.rotation.y; head.rotation.set(-0.06 - spine.rotation.x * 0.55 - 0.2 * fl, cl(-ry * 0.92 + still * 0.12 * sin(t * 0.6) * (act ? 0 : 1), -0.95, 0.95), 0.05 * sin(t * 0.9) * still);
      step(L[0], P, hy, g[0] * 1 - 0.2 * still - 0.05 * nu - 0.26 * ff - 0.08 * fb - 0.1 * su + 0.1 * nf, g[1] + 0.02 * ff, g[2] + 0.1 * still + 0.45 * ff + 0.15 * su, -0.05 * still - 0.05 - 0.06 * (fu + su)); step(L[1], P, hy, g[3] + 0.19 * still + 0.07 * nu + 0.26 * ff + 0.1 * su, g[4], g[5], 0.05 * still + 0.05 + 0.06 * (fu + su));
      // his left hand, the spear: levelled before him; drawn back and driven out; swung from far out on the left right across
      h1.set(0.33 - 0.02 * m, 1.14 + 0.012 * br + 0.03 * sin(cy * 2) * m, 0.27 - 0.07 * s1 * m); dir.set(-0.1, 0.13 - 0.05 * m, 1);
      if (nu) { h1.lerp(to.set(0.36, 1.2, 0.34), nu); dir.lerp(d2.set(-0.05, 0.12, 1), nu); }
      if (fu) { h1.lerp(to.set(0.34, 1.19, -0.3), fb); dir.lerp(d2.set(-0.16, 0.02, 1), fb); h1.lerp(to.set(0.05, 1.27, 0.85), ff); dir.lerp(d2.set(0, -0.04, 1), ff); }
      if (su) { h1.lerp(to.set(0.56 * sin(q) + 0.1, lerp(1.28, 1.06, sw), 0.56 * cos(q) + 0.06), su); dir.lerp(d2.set(sin(q * 1.08), 0.06 - 0.12 * sw, cos(q * 1.08)), su); if (dir.lengthSq() < 0.05) dir.set(0.3, 0, 1); }
      if (fl) { h1.x += 0.1 * fl; h1.y += 0.1 * fl; dir.y += 0.5 * fl; }
      turnIn(dir); into(h1); reach(arms[1], P, h1.x, h1.y, h1.z, pole.set(0.75, -0.55, -0.45), dir, 0); level(arms[1], dir);
      // his right, the net: hanging at his side; swung round over his head, faster and faster, and let go with the whole arm
      const ph = -13 * t, ramp = nu * (1 - nc); h0.set(-0.36, 0.93 + 0.01 * br, 0.1 + 0.13 * s1 * m); if (fb) h0.lerp(to.set(-0.4, 1.2, 0.25), fb); if (ff) h0.lerp(to.set(-0.52, 1.25, -0.3), ff); if (su) h0.lerp(to.set(-0.45, 1.15, lerp(0.2, -0.3, sw)), su);
      if (nu) { h0.lerp(to.set(-0.26 + 0.09 * cos(ph), 1.96, 0.02 + 0.09 * sin(ph)), nu); h0.lerp(to.set(-0.42, 1.86, -0.34), nu * nc * (1 - nt)); if (nt) h0.lerp(to.set(lerp(-0.14, 0.12, seg(s, 0.13, 0.35)), lerp(1.58, 1.12, seg(s, 0.13, 0.35)), 0.66), nf); }
      if (fl) { h0.x -= 0.14 * fl; h0.y += 0.2 * fl; } into(h0); reach(arms[0], P, h0.x, h0.y, h0.z, pole.set(-0.8, -0.5 + 0.5 * nu, -0.5), null, 0.15);
      // (how it hangs: down; flung out by the swing, trailing behind the throw)
      d2.set(-0.06 * sin(cy) * m, -1, -0.16 * m - 0.14 * b.v * 0.25 * fw + 0.1 * s1 * m); if (nu) { d2.lerp(to.set(cos(ph - 0.5), -0.22, sin(ph - 0.5)), nu * (1 - nc)); d2.lerp(to.set(-0.25, -0.2, -1), nu * nc * (1 - nt)); } if (su) d2.lerp(to.set(-0.7, -0.7, 0.2), su * sw); if (ff) d2.lerp(to.set(-0.2, -0.6, -0.7), ff);
      const gone = N && s > 0.06 ? 0 : b.net; net.visible = gone > 0.02; hangNet(d2, nu * ph * 0.4, (1 + 0.75 * nu * (1 - nc)) * Math.max(0.05, gone), (1 - 0.08 * nu) * Math.max(0.05, gone));
    }
    // down on his knees (k), then on his face (u); what he held lies by him
    const felled = (k, u) => {
      for (let i = 0; i < all.length; i++) all[i].position.copy(at0[i]); root.rotation.set(0, 0, 0); const th = u * 1.5, ky = P.L1 + 0.085;
      hips.position.set(0, lerp(lerp(P.hipY - 0.06, ky, k), 0.135, sm(u)), lerp(0.02, 0.0, k) + P.L1 * sin(th) * 0.95); hips.rotation.set(th, 0, 0.05 * u); spine.rotation.set(0.22 * k * (1 - u), 0.06 * u, 0.04 * k); head.rotation.set(0.35 * k * (1 - u) - 0.1 * u, 0.85 * u, 0);
      for (const l of L) { l.hip.rotation.set(-0.12 * (1 - k) + 0.02 * u, 0, l.s * (0.08 + 0.07 * u)); l.kn.rotation.set(lerp(lerp(0.25, 1.62, k), l.s > 0 ? 0.25 : 0.08, u), 0, 0); l.an.rotation.set(lerp(lerp(-0.13, 0.75, k), 1.1, u), 0, 0); }
      const A0 = arms[0], A1 = arms[1]; h1.set(lerp(0.33, 0.46, u), lerp(lerp(1.14, 0.78, k), 0, 0), lerp(0.27, 0.3, k)); dir.set(-0.1, lerp(0.13, 0.9, k), 1); turnIn(dir); into(h1); to.set(0.42, T * 0.95, 0.07); h1.lerp(to, u); dir.lerp(d2.set(-0.22, 1, 0.03), u).normalize(); reach(A1, P, h1.x, h1.y, h1.z, pole.set(1, -0.2, -0.3 * (1 - u)), dir, 0); level(A1, dir);
      h0.set(-0.36, lerp(0.93, 0.6, k), 0.12); into(h0); h0.lerp(to.set(-0.47, T * 0.55, 0.06), u); reach(A0, P, h0.x, h0.y, h0.z, pole.set(-1, 0.1, -0.3 * (1 - u)), null, 0.1 + 1.2 * u);
      net.visible = b.net > 0.02; hangNet(d2.set(-0.6 * u - 0.01, lerp(-1, -0.25, u), 0.5 * u), 0, (1 + 0.5 * u) * b.net, lerp(1, 0.85, u) * b.net); net.scale.z *= 1 - 0.55 * u;
    };
    function die(T1) { const k = Math.pow(c01(T1 / 0.36), 1.6), u = Math.pow(c01((T1 - 0.5) / 0.45), 2.1), bn = T1 > 0.95 ? 0.035 * Math.exp(-(T1 - 0.95) * 11) * Math.abs(sin((T1 - 0.95) * 16)) : 0; felled(k, u - bn); spine.rotation.x -= 0.3 * seg(T1, 0, 0.1) * (1 - seg(T1, 0.1, 0.36)); }
    return {
      J, h: 1.9, r: 0.42, rig, fa: { vy: 0, blood: 0x3a1410 }, fpb: b, joints: all, noCore: true, net,
      hits: hitBy(root, rig, { n: head, r: 0.14, part: 'head', o: V(0, 0.18, 0.01) }, [['spine', 0.235, 0, 1.31, 0], ['hips', 0.2, 0, 0.98, 0], ['u0', 0.1, -0.29, 1.37, -0.02, 2], ['t0', 0.13, -0.12, 0.74, 0.01, 2], ['s0', 0.1, -0.145, 0.33, -0.01, 2]]),
      orn: { head, back: spine, backZ: [-0.14, -0.14], backY: T * 0.6 }, mats: [cordM],
      animate(a) { const dt = clock(ck, a.t || 0); last = a; if (b.away > 0) { b.away -= dt; b.net = 0; } else b.net = Math.min(1, b.net + dt * 2.2); const w = winding(b, a, dt); pose(a, w > 0 ? { k: 'net', w: w * 0.82, s: -1 } : null); root.position.set(0, 0, 0); if (b.rise < 1) felled(1 - seg(b.rise, 0.55, 1) * 0.999, 1 - seg(b.rise, 0.05, 0.6)); },
      strike(k, q) { if (k === 'net' && q.k > 0.06) b.away = 3.2; layOver(all, q, () => pose(last, { k, w: q.w, s: q.k })); },
      die(e) { root.position.set(0, 0, 0); die(e.deathT); }, down(k) { root.position.set(0, 0, 0); if (k > 0.002) die(k * 1.2); else root.rotation.set(0, 0, 0); },
    };
  };

  // ---------------------------------------------------------------- how they sound (made here of audio.js's pieces)
  const mk = (pos, dur, vol, fn, wet) => { if (G.sfx && G.sfx.make) G.sfx.make(pos, dur, vol, fn, wet); }, SAND = 0xc2a878;
  // ting: a small piece of iron or bronze struck; links: a short chain shaken; throat: a great beast's voice, f its pitch, rough
  const ting = (k, t, f, g, d) => { k.tn({ t, type: 'sine', f0: f, f1: f * 0.995, g: g * 0.35, a: 0.0006, d: d || 0.12 }); k.tn({ t, type: 'sine', f0: f * 2.71, f1: f * 2.7, g: g * 0.2, a: 0.0005, d: (d || 0.12) * 0.6 }); k.nz({ t, f: [['bandpass', f * 3.1, 5]], g: g * 0.5, a: 0.0005, d: 0.014 }); };
  const shake = (k, t, d, n, g) => { for (let i = 0; i < n; i++) ting(k, t + Math.random() * d, k.vr(2300, 0.3), g * (0.3 + 0.7 * Math.random()), 0.05); };
  const throat = (k, t, d, f0, f1, g, open) => {
    k.tn({ t, type: 'sawtooth', lp: open ? 900 : 420, f0, f1, fd: d, g: g * 0.55, a: d * 0.18, d: d * 0.8 }); k.tn({ t, type: 'square', lp: open ? 620 : 300, f0: f0 * 0.5, f1: f1 * 0.5, fd: d, g: g * 0.4, a: d * 0.2, d: d * 0.8 });
    k.nz({ t, buf: 'brown', f: [['bandpass', open ? 420 : 210, 1.1, open ? 230 : 150, d]], g: g * 1.0, a: d * 0.15, d: d * 0.8 }); const n = Math.round(d * 27); for (let i = 0; i < n; i++) { const u = i / n; k.nz({ t: t + d * u + k.vr(0.004, 0.6), buf: 'pink', f: [['bandpass', k.vr(open ? 520 : 260, 0.15), 1.5]], g: g * 0.7 * sin(PI * Math.min(1, 0.12 + u)), a: 0.003, d: 0.024 }); }
  };
  const SND = {
    growl(pos, v) { mk(pos, 1.3, 0.6 * (v || 1), (k) => throat(k, k.t, k.vr(0.95, 0.15), k.vr(74, 0.08), 58, 0.8, false)); },
    roar(pos, v) { mk(pos, 1.9, 1 * (v || 1), (k) => { throat(k, k.t, 1.15, 128, 66, 1, true); throat(k, k.t + 0.9, 0.5, 78, 56, 0.5, false); }, 0.3); },
    yelp(pos, v) { mk(pos, 0.7, 0.8 * (v || 1), (k) => throat(k, k.t, 0.42, 150, 92, 0.9, true)); },
    paw(pos, v) { mk(pos, 0.16, 0.34 * v, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 260]], g: 1, a: 0.003, d: 0.06 }); k.nz({ t: k.t + 0.004, buf: 'pink', f: [['bandpass', k.vr(1500, 0.2), 0.9]], g: 0.2, a: 0.006, d: 0.05 }); }); },
    foot(pos, v) { mk(pos, 0.18, 0.34 * v, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 380]], g: 0.9, a: 0.002, d: 0.055 }); k.nz({ t: k.t + 0.006, buf: 'pink', f: [['bandpass', k.vr(2100, 0.2), 0.8]], g: 0.24, a: 0.008, d: 0.07 }); if (Math.random() < 0.5) shake(k, k.t + 0.02, 0.06, 2, 0.22); }); },
    chain(pos, v) { mk(pos, 0.3, 0.3 * v, (k) => shake(k, k.t, 0.16, 5, 0.6)); },
    fall(pos, big) { mk(pos, 0.7, 0.95, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', big ? 240 : 320]], g: 1, a: 0.002, d: big ? 0.26 : 0.17 }); k.tn({ t: k.t, type: 'sine', f0: big ? 78 : 96, f1: 40, g: 0.6, a: 0.002, d: 0.17 }); k.nz({ t: k.t + 0.03, buf: 'pink', f: [['bandpass', 1300, 0.7]], g: 0.25, a: 0.02, d: 0.24 }); shake(k, k.t + 0.03, 0.2, 5, 0.5); }); },
    clang(pos) { mk(pos, 0.8, 0.7, (k) => { let t = 0; for (let i = 0; i < 5; i++) { ting(k, k.t + t, k.vr(i % 2 ? 1250 : 820, 0.1), 0.9 * Math.pow(0.62, i), 0.2); k.nz({ t: k.t + t, buf: 'pink', f: [['bandpass', 620, 2]], g: 0.6 * Math.pow(0.6, i), a: 0.0008, d: 0.03 }); t += 0.13 * Math.pow(0.72, i); } }); },
    rise(pos) { mk(pos, 0.9, 0.7, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 900, 0.7, 1700, 0.6]], g: 0.5, a: 0.2, d: 0.5 }); shake(k, k.t + 0.2, 0.5, 7, 0.5); }); },
  };
  if (G.sfx && G.sfx.monster) {
    const mon0 = G.sfx.monster, mdie0 = G.sfx.monsterDie;
    G.sfx.monster = function (pos, kind, pitch, vol) { if (kind === 'fplion') return Math.random() < 0.3 ? SND.roar(pos, (vol || 1) * 0.8) : SND.growl(pos, (vol || 1) * 1.1); return mon0.apply(this, arguments); };
    G.sfx.monsterDie = function (pos, kind) { if (kind === 'fplion') return SND.yelp(pos, 1.1); return mdie0.apply(this, arguments); };
  }

  // ---------------------------------------------------------------- each frame, on every screen
  const EP = E.Enemy.prototype, an0 = EP.animate, ud0 = EP.updateDeath, move0 = EP.decideMove, _w = V(), camD = (p) => p.distanceTo(G.camera.position);
  const AMB = {
    lion(e, b, d) { const n = Math.floor(b.ph / TAU * (b.g > 0.5 ? 2 : 4)); if (n !== b.st0) { if (b.st0 !== undefined && b.v > 0.5 && d < 26 && e.grounded !== false) { SND.paw(e.pos, 0.7 + 0.9 * b.g); if (b.g > 0.5) { SND.chain(e.pos, 0.8); G.fx.dust(_w.set(e.pos.x, e.pos.y + 0.05, e.pos.z), V(0, 0.25, 0), SAND, 2); } else if (Math.random() < 0.25) SND.chain(e.pos, 0.5); } b.st0 = n; } },
    net(e, b, d) { const n = Math.floor(b.ph / PI + 0.35); if (n !== b.st0) { if (b.st0 !== undefined && b.v > 0.6 && d < 24) SND.foot(e.pos, n & 1 ? 1 : 0.85); b.st0 = n; } },
  };
  const at = (e, l, y) => { const s = e.model.scale || 1; return _w.set(e.pos.x + sin(e.yaw) * l * s, e.pos.y + (y || 0.06), e.pos.z + cos(e.yaw) * l * s); };
  const DFX = {
    lion(e, T0, T) { if (T0 < 0.74 && T >= 0.74 && camD(e.pos) < 45) { SND.fall(e.pos.clone(), true); for (const l of [-0.5, 0.1, 0.7]) G.fx.dust(at(e, l), V(0, 0.35, 0), SAND, 5); } },
    net(e, T0, T) { if (camD(e.pos) > 45) return; if (T0 < 0.35 && T >= 0.35) { SND.fall(e.pos.clone()); G.fx.dust(at(e, 0), V(0, 0.25, 0), SAND, 4); } if (T0 < 0.95 && T >= 0.95) { SND.fall(at(e, 0.9).clone()); SND.clang(at(e, 1.4).clone()); for (const l of [0.5, 1.2]) G.fx.dust(at(e, l), V(0, 0.3, 0), SAND, 5); } },
  };
  EP.animate = function (dt) {
    const m = this.model, b = m && m.fpb; if (!b) return an0.call(this, dt);
    const k0 = this.state === 'spawn' && !(b.rT > 0) ? 0 : b.rise, alive = this.alive && !this.dying; feed(this, b, dt); const d = camD(this.pos);
    if (this.state === 'spawn' && k0 <= 0.02 && b.rise > 0.02 && d < 40) SND.rise(this.pos.clone());
    const r = an0.call(this, dt); if (dt > 0 && alive && this.state !== 'spawn' && d < 40) AMB[this.def.fp](this, b, d, dt); return r;
  };
  EP.updateDeath = function (dt) { const T0 = this.deathT, r = ud0.call(this, dt), f = this.model && this.model.fpb && DFX[this.def.fp]; if (f && !this.removed) f(this, T0, this.deathT, dt); return r; };
  // 獅子 between its blows: round you at a walk, some way off, never the same way for long
  EP.decideMove = function (tgt, toT, d, dt) {
    const pw = this.def.fp === 'lion' && (this._prowl || (this._prowl = { s: Math.random() < 0.5 ? -1 : 1, t: U.rand(1.5, 3.5), cd: 0, out: false }));
    // (a blow done, more often than not it draws off again, for another leap)
    if (pw) { if (this.atkCd > pw.cd + 0.5) pw.out = Math.random() < 0.65; pw.cd = this.atkCd; }
    if (pw && this.atkCd > 0.3 && d > (pw.out ? 0.4 : 3.6) && d < 10.5 && this.hasLOS && Math.abs(toT.y) < 1.5 && !this.barredFrom(tgt)) {
      const c = pw; c.t -= dt; const l = d || 1, x = toT.x / l, z = toT.z / l, r = cl((d - 6.2) * 0.35, d < 3.6 ? -2 : -0.7, 0.8); let px = -z * c.s + x * r, pz = x * c.s + z * r; const n = Math.hypot(px, pz) || 1; px /= n; pz /= n;
      if (c.t <= 0 || Hm.run(Hm.onFloor(this.pos), V(px, 0, pz), 1.2) < 1.0) { c.s = -c.s; c.t = U.rand(1.5, 3.5); } return { x: px, z: pz, speed: this.speed * (d < 4 ? 0.5 : 0.34) };
    }
    return move0.call(this, tgt, toT, d, dt);
  };

  // ---------------------------------------------------------------- their blows
  const Hm = MV.H, WARN = 0xff6040;
  const lvl = (toT, h) => Math.abs(toT.y) < h, dirTo = (toT) => Hm.flat(toT.x, toT.z), along = (t, p, f) => (t.x - p.x) * f.x + (t.z - p.z) * f.z, off = (t, p, f) => Math.abs((t.x - p.x) * f.z - (t.z - p.z) * f.x);
  // (a mark lies at the height of the highest floor under it, no more than a step up: the marks are flat)
  const lane = (A, p, f, L, w, dur) => { let y = p.y; for (let s = 1; s <= L; s += 1) { const h = Hm.floor(p.x + f.x * s, p.y + 0.5, p.z + f.z * s); if (h != null && h > y) y = Math.min(h, p.y + 0.4); } const a = V(p.x, y, p.z); return Hm.lane(A, a, a.clone().addScaledVector(f, L), w, dur, WARN); };
  const stance = (id, o) => (e, J, q) => { const f = e.model.strike; if (f) f(id, q, o && o(e, q)); };
  const aim = (e, A, toT) => { A.p = Hm.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); };
  const whoosh = (k, t, g, f) => { k.nz({ t, buf: 'pink', f: [['bandpass', f || 700, 1.2, (f || 700) * 3.2, 0.14]], g, a: 0.05, d: 0.14 }); };

  // net: swung round over his head, and let fly. It opens as it goes, catches the first it meets and falls there; so it does at a wall, and at the
  // end of its way. Whoever is under it is slowed
  const NT = { v: 15, L: 11, wind: 0.85, h: 1.15 }, NL = []; let netM = null;
  const netSet = () => { if (!netM) netM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }); const g = new THREE.Group(), m = new THREE.Mesh(openNet(), netM); m.castShadow = true; g.add(m); return { g, m, on: false, n: 0 }; };
  MV.WARM.push(() => netSet().g);
  const halfAt = (s) => lerp(0.3, NETR, sm(c01(s / 3.2)));
  MV.V.fpNet = (p, f, L) => {
    let o = NL.find((x) => !x.on); if (!o) { if (NL.length < 8) NL.push((o = netSet())); else o = NL.reduce((a, x) => (x.n < a.n ? x : a)); } if (o.g.parent !== G.scene) G.scene.add(o.g); const n = (o.n = performance.now()); o.on = true; o.p = p.clone(); o.f = f.clone().normalize(); o.L = L; o.g.visible = true; let t = 0, tl = -1; const yaw = Math.atan2(f.x, f.z), sp = Math.random() * TAU, h = Hm.floor(p.x + o.f.x * L, p.y, p.z + o.f.z * L), fy = h == null ? p.y - 1.5 : h;
    MV.goOn(3.1, (dt) => {
      if (o.n !== n || !o.on) return; t += dt; const s = Math.min(o.L, NT.v * t), k = halfAt(s) / NETR; if (tl < 0 && s >= o.L) { tl = t; const g = o.g.position; G.fx.dust(V(g.x, fy + 0.06, g.z), V(0, 0.2, 0), SAND, 5); }
      const u = tl < 0 ? 0 : sm(c01((t - tl) / 0.28)), fade = tl < 0 ? 0 : c01((t - tl - 1.9) / 0.35), u0 = c01(s / NT.L), y = lerp(p.y - 0.25 - 0.35 * u0, fy + 0.03, u); o.g.position.set(p.x + o.f.x * s, y, p.z + o.f.z * s); o.g.rotation.set(0, yaw, 0); o.m.rotation.set(lerp(1.05 * (1 - 0.35 * k), 0, u), 0, 0); o.m.rotateY(sp + 5 * (tl < 0 ? t : tl)); const c = k * (1 - fade * 0.98); o.m.scale.set(c, lerp(1.5 - 0.5 * k, 0.24, u) * (1 - fade * 0.9), c); if (t > 3 || fade >= 1) { o.on = false; o.g.visible = false; }
    });
  };
  MV.V.fpNetHit = (p, s) => { for (const o of NL) if (o.on && o.p.distanceToSquared(p) < 0.05) o.L = Math.min(o.L, s); };
  const cl0 = E.clear; E.clear = function () { const r = cl0.apply(this, arguments); for (const o of NL) { o.on = false; o.g.visible = false; } return r; };
  MV.S.fpSwing = (pos) => mk(pos, 1.0, 0.8, (k) => { let t = 0.02; for (let i = 0; i < 5; i++) { whoosh(k, k.t + t, 0.35 + 0.12 * i, 420 + 60 * i); shake(k, k.t + t + 0.05, 0.05, 2, 0.3); t += 0.2 - 0.016 * i; } });
  MV.S.fpNetGo = (pos) => mk(pos, 0.6, 0.95, (k) => { whoosh(k, k.t, 1, 520); k.nz({ t: k.t + 0.05, buf: 'pink', f: [['bandpass', 1800, 0.8, 900, 0.3]], g: 0.4, a: 0.05, d: 0.3 }); shake(k, k.t + 0.04, 0.3, 7, 0.4); });
  MV.S.fpNetOn = (pos) => mk(pos, 0.5, 0.9, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 700, 0.9]], g: 0.9, a: 0.003, d: 0.09 }); shake(k, k.t, 0.16, 8, 0.6); });
  const net = {
    id: 'net', k: 'n', lockYaw: true, away: (A) => !!A.gone,
    can(e, t, toT, d) { if (d < 3.4 || d > NT.L - 0.8 || !lvl(toT, 1.6) || (e._netT || 0) > G.game.time) return null; const a = V(e.pos.x, e.pos.y + NT.h, e.pos.z); return Hm.reach(a, dirTo(toT), d, 0.25) > d - 0.6 && G.world.los(a, t.eye) ? NT.wind : null; },
    begin(e, A, t, toT) { e._netT = G.game.time + U.rand(6, 8); aim(e, A, toT); A.a = V(A.p.x, A.p.y + NT.h, A.p.z); A.L = Math.max(0.8, Hm.reach(A.a, A.f, NT.L, 0.2)); lane(A, A.p, A.f, A.L, NETR * 2, A.wind); MV.sound('fpSwing', e.centerPos()); },
    update(e, A, dt, tgt) {
      if (!A.gone || e.attackState === A) e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; A.t1 = A.s; A.s1 = 0; A.q = A.p.clone().addScaledVector(A.f, 0.5); A.q.y = A.p.y + 1.6; MV.show('fpNet', A.q, A.f, Math.max(0.3, A.L - 0.5)); MV.sound('fpNetGo', e.centerPos()); }
      if (!A.over) {
        const s1 = Math.min(A.L, 0.5 + NT.v * (A.s - A.t1)), a0 = Math.max(0, A.s1 - 0.4); A.s1 = s1;
        MV.each(tgt, (t) => { if (A.over) return; const u = along(t.pos, A.p, A.f), y = t.pos.y - A.p.y; if (u > a0 && u <= s1 + 0.4 && off(t.pos, A.p, A.f) < halfAt(s1) + 0.15 && y > -1.6 && y < 1.7 && E.reaches(e, t) && MV.once(A, t)) { A.over = true; Hm.hit(e, t, 0.5, { src: 'aoe', dir: A.f, slow: 2, shake: 0.3 }); MV.show('fpNetHit', A.q, Math.max(0.2, u - 0.5)); MV.sound('fpNetOn', t.pos.clone()); } });
        if (s1 >= A.L - 0.01 && !A.over) { A.over = true; MV.sound('fpNetOn', A.p.clone().addScaledVector(A.f, A.L)); }
      }
      if (A.s > 0.9) MV.end(e, 0.9); return MV.STAND;
    },
    pose: stance('net'),
  };
  // thrust: drawn back to the hip, and out to its full length behind a long step
  const TR = { L: 3.0, hw: 0.35, wind: 0.58, st: 0.13, go: 0.75 };
  MV.S.fpDraw = (pos) => mk(pos, 0.5, 0.6, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 900, 1, 500, 0.3]], g: 0.5, a: 0.1, d: 0.2 }); shake(k, k.t + 0.1, 0.2, 3, 0.35); });
  MV.S.fpThrust = (pos) => mk(pos, 0.45, 0.95, (k) => { whoosh(k, k.t, 1, 1100); k.nz({ t: k.t + 0.04, buf: 'brown', f: [['lowpass', 300]], g: 0.8, a: 0.002, d: 0.08 }); ting(k, k.t + 0.06, 1500, 0.3, 0.15); });
  const thrust = {
    id: 'thrust', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < TR.L - 0.1 && lvl(toT, 1.5) ? TR.wind : null),
    begin(e, A, t, toT) { aim(e, A, toT); A.L = Math.max(0.8, Math.min(TR.L, Hm.reach(V(A.p.x, A.p.y + 1.2, A.p.z), A.f, TR.L, 0.05))); A.D = Math.min(TR.go, Math.max(0, Hm.run(A.p, A.f, 1.4) - 0.5)); lane(A, A.p, A.f, A.L, TR.hw * 2, A.wind); MV.sound('fpDraw', e.centerPos()); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 1.1, 0.7); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.sound('fpThrust', e.centerPos()); }
      if (A.s > 0.02 && A.s < 0.2) { const tip = lerp(1.2, A.L, c01(A.s / 0.1)); MV.each(tgt, (t) => { const u = along(t.pos, A.p, A.f), y = t.pos.y - A.p.y; if (u > -0.1 && u < tip + 0.2 && off(t.pos, A.p, A.f) < TR.hw + 0.22 && y > -1.5 && y < 1.5 && E.reaches(e, t) && MV.once(A, t)) { Hm.hit(e, t, 1.1, { src: 'melee', dir: A.f, knock: 3, shake: 0.45 }); if (t.isPlayer || t.ally) A.D = Math.min(A.D, along(e.pos, A.p, A.f)); } }); }
      if (A.s > 0.95) MV.end(e); if (A.s < TR.st) { const left = A.D - along(e.pos, A.p, A.f); if (left > 0.02) return { x: A.f.x, z: A.f.z, speed: Math.min(left / Math.max(dt, 1e-3), TR.go / TR.st * 1.1) }; } return MV.STAND;
    },
    pose: stance('thrust'),
  };
  // sweep: the spear held out flat on his left, and right across
  const SW = { r: 2.4, half: 1.2, wind: 0.65 };
  MV.S.fpSweep = (pos) => mk(pos, 0.5, 0.95, (k) => { whoosh(k, k.t, 1, 560); k.nz({ t: k.t + 0.03, f: [['bandpass', 2600, 3, 1100, 0.2]], g: 0.25, a: 0.06, d: 0.15 }); });
  const sweep = {
    id: 'sweep', k: 'n', melee: true, lockYaw: true, w: 7,
    can: (e, t, toT, d) => (d < SW.r - 0.1 && lvl(toT, 1.5) ? SW.wind : null),
    begin(e, A, t, toT) { aim(e, A, toT); Hm.fan(A, A.p, A.yaw, SW.r, SW.half, A.wind, WARN); MV.sound('fpDraw', e.centerPos()); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND; if (!A.gone) { A.gone = true; MV.sound('fpSweep', e.centerPos()); }
      if (A.s > 0.03 && A.s < 0.2) MV.each(tgt, (t) => { if (Hm.inFan(t, A.p, A.yaw, SW.r, SW.half, 1.7) && E.reaches(e, t) && MV.once(A, t)) Hm.hit(e, t, 0.9, { src: 'melee', knock: 4, shake: 0.35 }); });
      if (A.s > 0.95) MV.end(e); return MV.STAND;
    },
    pose: stance('sweep'),
  };
  MV.set('ff_netman', [net, thrust, sweep]); MV.CLOSE.ff_netman = [() => 2.0, 99];

  // pounce: down on its belly, its tail lashing, its haunches shifting; then the whole of it through the air. Where it comes down is marked. It is
  // slow to gather itself after
  const PN = { r: 1.15, wind: 0.85, rest: 0.85, min: 3.4, max: 9.5 }, flight = (d, dy) => cl(0.34 + d / 17 + Math.max(0, dy) * 0.05, 0.46, 0.95);
  MV.S.fpCrouch = (pos) => SND.growl(pos, 1.5);
  MV.S.fpLeap = (pos) => mk(pos, 1.3, 1, (k) => { throat(k, k.t, 0.8, 140, 80, 1, true); whoosh(k, k.t, 0.7, 420); shake(k, k.t, 0.2, 5, 0.4); });
  MV.S.fpLand = (pos) => mk(pos, 0.5, 1, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 260]], g: 1, a: 0.002, d: 0.2 }); k.tn({ t: k.t, type: 'sine', f0: 84, f1: 40, g: 0.6, a: 0.002, d: 0.16 }); k.nz({ t: k.t + 0.01, buf: 'pink', f: [['bandpass', 1400, 0.7]], g: 0.35, a: 0.01, d: 0.22 }); shake(k, k.t + 0.02, 0.15, 6, 0.5); });
  MV.V.fpLand = (p) => { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; G.fx.dust(V(p.x + sin(a) * 0.7, p.y + 0.06, p.z + cos(a) * 0.7), V(sin(a) * 1.3, 0.35, cos(a) * 1.3), SAND, 3); } };
  const pounce = {
    id: 'pounce', k: 'n', melee: true,
    can(e, t, toT, d) {
      if (d < PN.min || d > PN.max || toT.y > 1.3 || toT.y < -3.5 || !e.grounded) return null; const f = Hm.floor(t.pos.x, t.pos.y, t.pos.z); if (f == null || t.pos.y - f > 2.5 || !Hm.walk(t.pos.x, t.pos.z, f)) return null;
      if (!Hm.sees(e.centerPos(), V(t.pos.x, f + 0.6, t.pos.z)) || Hm.run(Hm.onFloor(e.pos), dirTo(toT), d) < d - 0.7) return null; return PN.wind;
    },
    begin(e, A, t, toT, d) { const f = dirTo(toT), y = Hm.floor(t.pos.x, t.pos.y, t.pos.z); A.f = f; A.c = V(t.pos.x - f.x * 0.35, y == null ? t.pos.y : y, t.pos.z - f.z * 0.35); A.T = flight(d, toT.y); A.yaw = Math.atan2(f.x, f.z); Hm.ring(A, A.c, PN.r, A.wind + A.T, WARN); MV.sound('fpCrouch', e.centerPos()); },
    update(e, A, dt, tgt) {
      A.lockYaw = true; e.yaw += U.wrapAngle(A.yaw - e.yaw) * Math.min(1, dt * 12); if (!A.on) return MV.STAND;
      if (!A.off) { A.off = true; const dx = A.c.x - e.pos.x, dz = A.c.z - e.pos.z, l = Math.hypot(dx, dz) || 1e-3; A.f = V(dx / l, 0, dz / l); A.v = l / A.T; e.vel.set(0, 0, 0); e.leapUp((A.c.y - e.pos.y + 11 * A.T * A.T) / A.T, A.c, A.T); MV.sound('fpLeap', e.centerPos()); }
      const land = A.s >= A.T || A.s > 0.12 && e.grounded; if (A.land === undefined && land) { A.land = A.s; const p = Hm.onFloor(e.pos); MV.show('fpLand', p); MV.sound('fpLand', p); }
      if (A.land === undefined ? A.s > A.T * 0.65 : A.s - A.land < 0.1) MV.each(tgt, (t) => { const near = A.land !== undefined ? Hm.inRing(t, e.pos, PN.r, 1.3) : Math.hypot(t.pos.x - e.pos.x - A.f.x * 0.5, t.pos.z - e.pos.z - A.f.z * 0.5) < 0.85 && e.pos.y - t.pos.y < 1.5 && e.pos.y - t.pos.y > -0.8; if (near && E.reaches(e, t) && MV.once(A, t)) Hm.hit(e, t, 1.2, { src: 'melee', dir: A.f, knock: 5, shake: 0.55 }); });
      if (A.land !== undefined && A.s > A.land + PN.rest || A.s > 3) MV.end(e); return A.land === undefined && A.s < A.T ? { x: A.f.x, z: A.f.z, speed: A.v } : MV.STAND;
    },
    // (when it comes down is seen on each screen for itself)
    pose: stance('pounce', (e, q) => { const b = e.model.fpb; if (!q.ph) { b.fT = 0; return { T: 0.6 }; } if (!(b.fT > 0) && q.k > 0.16 && e.grounded !== false && e.pos.y - (Hm.floor(e.pos.x, e.pos.y, e.pos.z) || 0) < 0.08) b.fT = q.k; return { T: b.fT > 0 ? b.fT : Math.max(0.5, q.k + 0.2) }; }),
  };
  // claw: up with the right paw and across, and the left after it, turned to where you have got to
  const CW = { r: 2.15, half: 0.85, wind: 0.52, gap: 0.42 };
  MV.S.fpClaw = (pos) => mk(pos, 0.5, 0.9, (k) => { whoosh(k, k.t, 1, 640); throat(k, k.t, 0.3, 120, 84, 0.6, true); });
  const claw = {
    id: 'claw', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < CW.r - 0.1 && lvl(toT, 1.4) ? CW.wind : null),
    begin(e, A, t, toT) { aim(e, A, toT); Hm.fan(A, A.p, A.yaw, CW.r, CW.half, A.wind, WARN); SND.growl(e.centerPos(), 1.2); },
    update(e, A, dt, tgt, toT) {
      e.yaw += U.wrapAngle(A.yaw - e.yaw) * Math.min(1, dt * 14); if (!A.on) return MV.STAND; const n = A.s < CW.gap ? 0 : 1;
      if (!A.gone) { A.gone = true; MV.sound('fpClaw', e.centerPos()); A.yaw1 = A.yaw + cl(U.wrapAngle(Math.atan2(toT.x, toT.z) - A.yaw), -0.7, 0.7); A.p1 = Hm.onFloor(e.pos); Hm.fan(A, A.p1, A.yaw1, CW.r, CW.half, CW.gap, WARN); } if (A.s > 0.16) A.yaw = A.yaw1; if (n && !A.two) { A.two = true; A.L0 = []; MV.sound('fpClaw', e.centerPos()); }
      const s = A.s - n * CW.gap; if (s > 0.02 && s < 0.15) MV.each(tgt, (t) => { if (Hm.inFan(t, n ? A.p1 : A.p, n ? A.yaw1 : A.yaw, CW.r, CW.half, 1.5) && E.reaches(e, t) && MV.once(A, t)) Hm.hit(e, t, 0.7, { src: 'melee', knock: 2, shake: 0.35 }); });
      if (A.s > 1.25) MV.end(e); return MV.STAND;
    },
    pose: stance('claw'),
  };
  MV.set('ff_lion', [pounce, claw]); MV.CLOSE.ff_lion = [() => 1.6, 99];
})();
