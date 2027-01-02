'use strict';
// The two foes of ネオン街: what they are (their numbers, G.ENEMIES), their bodies, their blows, how they get about and how they sound.
//   警備ドローン  a guard machine that nobody has called in: a pale, chipped hull hung between four ducted fans, a red camera in its nose, a
//               red and a blue lamp on its back, a twin gun in a ball under it. It keeps its distance in the air. Its sight is a red line:
//               where the line stops, five rounds follow; or it rakes a strip of the road from near to far
//   用心棒       a doorman with an arm of iron. Shirt sleeves and a waistcoat, a shaved head, dark glasses; the right arm is a labourer's
//               engine from the shoulder down. It carries that forearm before its face, and what you shoot at it from the front goes into
//               the iron: the arm is down while it hits, and for a moment after
// Put together with fieldbody_c.js's tools (X.HB), on every screen from how the foe is seen to move there, so that a guest's copy does as
// the host's does. (Read after foemoves_h.js; their variants are made here too, by fieldvars.js's own sum.)
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, HB = X.HB, FF = G.FieldFoes, MV = G.FoeMoves;
  if (!HB || !FF || !MV) return;
  const H = MV.H, R = U.rand, FX = () => G.fx;
  const { gk, sculpt, paint, xf, cmerge, flipX, sheet, put, joint, coat, mkMat, clock, fbm, vn, skeleton, trunkFn, pelvisFn, thighFn, shinFn, footFn, upperArmFn, forearmFn, handFn, headFn, reach, step, gait, toSpine, hangAt } = HB;
  const SS = () => G.GFX.S, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, UP = V(0, 1, 0);
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1), sm = (k) => k * k * (3 - 2 * k), lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a))), damp = (v, to, k, dt) => (dt ? U.damp(v, to, k, dt) : to);

  // ---------------------------------------------------------------- what they are
  const base = { variant: 'field', vicon: '', flyer: false, hover: false, big: false, elem: null, el: null, elRes: null, shield: 0, revive: false, dodge: false, aura: false, undead: false, frontArmor: 0, split: false, web: false, cloak: false, blink: false, color: null, eye: null, orn: null, special: false, fieldFoe: true, fields: ['neon'] };
  const MINE = [];
  const add = (o) => { const d = Object.assign({}, base, o); d.minArea = d.unlockK * 5 + 1; d.desc += '\n【ネオン街限定】'; G.ENEMIES.push(d); MINE.push(d); return d; };
  add({ id: 'ff_drone', plan: 'rover', look: 'drone', nn: 'drone', name: '警備ドローン', icon: '📡', hp: 80, dmg: 9, speed: 6.4, size: 1, attack: 'burst', range: 22, cd: 3.0, ai: 'ranged', flyer: true, h: 0.6, sound: 'drone', pitch: 1, unlockK: 0, rarity: 'common', eye: '#ff3a24',
    desc: '無人の街を巡回し続ける警備機。赤い照準が止まった先へ連射する。路面に帯が走ったら機銃掃射の前触れ。' });
  add({ id: 'ff_bouncer', plan: 'villager', look: 'bouncer', nn: 'bouncer', name: '用心棒', icon: '🦾', hp: 175, dmg: 16, speed: 4.4, size: 1, attack: 'hammer', range: 11, cd: 2.9, ai: 'melee', h: 1.95, frontArmor: 0.5, sound: 'bouncer', pitch: 1, unlockK: 1, rarity: 'uncommon', eye: '#ff5a3a',
    desc: '客のいない店を守り続ける大男。右腕の義手で弾を受け止め、構えたまま突進してくる。殴った直後は腕が下がる。' });
  // the ten variants of each (fieldvars.js has gone by already)
  { const FV = G.FOE_VARY, VF = G.FieldVars; VF.BODY.ff_drone = ['machine'];
    const tier = (r) => (G.RARITY && G.RARITY[r] ? G.RARITY[r].tier : 0), all = [];
    for (const d of G.ENEMIES) {
      all.push(d); if (!MINE.includes(d)) continue;
      for (const v of G.ENEMY_VARIANTS) {
        if (v.key === 'normal') continue; if (!VF.fits(d, v.key)) { VF.left.push([d.id, v.key]); continue; }
        const s = FV.vary(d, v), unlockK = FV.unlockK[v.key], [text, home] = d.desc.split('\n');
        all.push(Object.assign({}, d, s, { id: d.id + '_' + v.key, base: d.id, variant: v.key, unlockK, minArea: unlockK * 5 + 1, rarity: tier(d.rarity) > tier(s.rarity) ? d.rarity : s.rarity, desc: text + FV.varyDesc(v) + FV.elDesc(v.el) + (home ? '\n' + home : '') }));
      }
    }
    G.ENEMIES.length = 0; for (const d of all) G.ENEMIES.push(d); G.ENEMY_BY_ID = Object.fromEntries(G.ENEMIES.map((e) => [e.id, e])); }

  // ---------------------------------------------------------------- shapes
  const flat = (c, j) => (x, y, z, nx, ny, nz, o) => { const k = 1 + (j || 0) * (fbm(x * 40, y * 40, z * 40) - 0.5) * 2; o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; };
  const cyl = (r, h, p, ro, n, r2) => xf(new THREE.CylinderGeometry(r2 === undefined ? r : r2, r, h, n || 12), p, ro), bx = (w, h, d, p, ro) => xf(new THREE.BoxGeometry(w, h, d), p, ro), ZX = [PI / 2, 0, 0], XX = [0, 0, PI / 2];
  const tube = (P, r, n, m) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map((p) => V(...p))), n || 12, r, m || 6, false);
  const named = (Gm) => { for (const k in Gm) if (Gm[k] && Gm[k].isBufferGeometry) Gm[k].name = k; return Gm; };
  // paint over iron: the colour c, gone at the edges and in chips down to the metal, streaked with soot below
  const STEEL = [0.44, 0.45, 0.47], enamel = (c, seed, wear, line) => (x, y, z, nx, ny, nz, o) => {
    const n = fbm(x * 14 + seed, y * 14, z * 14), f = vn(x * 55 + seed, y * 55, z * 55), chip = c01((n * 0.55 + f * 0.3 + 0.32 * vn(x * 130, y * 130 + seed, z * 130) - (0.9 - (wear || 0))) * 16), soot = c01((fbm(x * 9, y * 3 + seed, z * 9) - 0.5) * 2.2) * 0.4 + c01(-ny) * 0.25, k = (0.93 + 0.14 * f) * (1 - soot * 0.6) * (line ? 1 - 0.62 * line(x, y, z) : 1);
    for (let i = 0; i < 3; i++) o[i] = lerp(c[i] * k, STEEL[i] * (0.45 + 0.5 * f), chip);
  };
  const metalC = (b, seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 20 + seed, y * 20, z * 20), k = b * (0.72 + 0.56 * n); o[0] = k * 1.0; o[1] = k * 0.98; o[2] = k * 0.96; };

  // what each frame a foe of these tells its own body: how it really goes (ahead vf, aside vs), how far along its stride it is
  const feeder = (stride) => ({ on: false, v: 0, m: 0, run: 0, ph: 0, vf: 0, vs: 0, seed: Math.random() * 97, px: 0, pz: 0, yaw: 0, turn: 0, stride, g: 0, gp: -0.3, hit: 0 });
  const feed = (e, b, dt) => {
    const p = e.pos, s = e.model.scale || 1;
    if (b.on && dt > 1e-5) {
      const dx = cl((p.x - b.px) / dt, -14, 14), dz = cl((p.z - b.pz) / dt, -14, 14), sy = sin(e.yaw), cy = cos(e.yaw), v = Math.min(14, Math.hypot(dx, dz)), top = e.speed > 0 ? e.speed : e.def.speed;
      b.v = U.damp(b.v, v, 10, dt); b.m = U.damp(b.m, c01(b.v / (top * 0.42)), 12, dt); b.run = U.damp(b.run, seg(b.v / top, 1.1, 1.7), 10, dt);
      b.vf = U.damp(b.vf, dx * sy + dz * cy, 6, dt); b.vs = U.damp(b.vs, dx * cy - dz * sy, 6, dt);
      if (b.stride) b.ph += v * dt / s * TAU / lerp(b.stride[0], b.stride[1], b.run);
      b.turn = U.damp(b.turn, cl(U.wrapAngle(e.yaw - b.yaw) / dt, -5, 5), 7, dt);
    }
    b.px = p.x; b.pz = p.z; b.yaw = e.yaw; b.on = true;
  };
  // the pose of a blow is the body's own, reached for afresh; it is handed over as what it adds to the pose there was (foemoves.js lets go of it
  // little by little)
  const wrapA = (v) => v - TAU * Math.round(v / TAU);
  const layOver = (list, q, fn) => {
    const S0 = list.map((o) => [o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z]); fn();
    for (let i = 0; i < list.length; i++) {
      const o = list[i], s = S0[i], p = [o.position.x, o.position.y, o.position.z], r = [o.rotation.x, o.rotation.y, o.rotation.z];
      o.position.set(s[0], s[1], s[2]); o.rotation.set(s[3], s[4], s[5]);
      for (let k = 0; k < 3; k++) { const ax = 'xyz'[k]; if (p[k] !== s[k]) q.add(o.position, ax, p[k] - s[k]); if (r[k] !== s[k + 3]) q.add(o.rotation, ax, wrapA(r[k] - s[k + 3])); }
    }
  };

  // ================================================================ 警備ドローン
  X.PLANCOL.drone = { skin: '#c8c8c4', sec: '#3a3c40', rough: 0.55, blood: 0x1c1a18, tex: 'steel' };
  const FAN = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f]) => [s * 0.41, 0.045, f * 0.31 - 0.01]), FR = 0.205, BY = 0.33;
  const HULL = [0.74, 0.74, 0.71], NAVY = [0.1, 0.13, 0.19], AMBER = [0.78, 0.4, 0.07];
  const droneGeo = () => gk('nf_drone', () => {
    const S = SS(), Gm = {};
    // the seams of its plates
    const seam = (x, y, z) => { const g = (v, w) => c01(1 - Math.abs(v) / w); return Math.max(g(z - 0.1, 0.004), g(z + 0.13, 0.004), g(Math.abs(x) - 0.075, 0.0035) * c01((y - 0.03) * 60) * c01((0.1 - Math.abs(z + 0.015)) * 60)); };
    const hull = (x, y, z) => {
      const ax = Math.abs(x), az = Math.abs(z + 0.01);
      let d = S.ell(x, y, z, 0, 0.012, -0.01, 0.165, 0.092, 0.315); d = S.smin(d, S.box(x, y, z, 0, -0.012, 0, 0.115, 0.048, 0.235, 0.03), 0.045);
      d = S.smin(d, S.box(x, y, z, 0, -0.022, 0.255, 0.07, 0.044, 0.055, 0.025), 0.05); d = S.smax(d, -(y + 0.078), 0.016);
      d = S.smin(d, S.cone(ax, y, az, 0.1, 0.0, 0.13, 0.27, 0.04, 0.235, 0.044, 0.026), 0.035);
      // the vents on its flanks
      if (Math.abs(z + 0.17) < 0.09) d = S.smax(d, -S.box(ax, y, ((z + 0.225) % 0.026 + 0.026) % 0.026, 0.15, 0.012, 0.013, 0.05, 0.022, 0.006, 0.003), 0.004);
      return d + 0.0035 * seam(x, y, z);
    };
    const col = enamel(HULL, 3, 0.04, seam), dark = enamel(NAVY, 7, 0.05, seam), amb = enamel(AMBER, 5, 0.06);
    const paintJob = (x, y, z, nx, ny, nz, o) => (y < -0.018 + 0.02 * c01(-z * 3) ? dark : z < -0.21 && z > -0.262 ? amb : col)(x, y, z, nx, ny, nz, o);
    const K = [sculpt(hull, [-0.3, -0.1, -0.35], [0.3, 0.13, 0.34], 0.0102, paintJob, 5)];
    // the ducts: a rounded lip above, a skirt below; three stays to the motor
    const ring = [[0.206, -0.042], [0.222, -0.045], [0.236, -0.03], [0.24, 0.008], [0.234, 0.034], [0.22, 0.045], [0.208, 0.036], [0.203, 0.01], [0.206, -0.042]].map(([r, y]) => new THREE.Vector2(r, y));
    const met = [];
    FAN.forEach(([x, y, z], i) => {
      const f = i < 2, g = new THREE.LatheGeometry(ring, 30); g.translate(x, y, z);
      K.push(paint(g, (px, py, pz, nx, ny, nz, o) => (py - y < -0.012 ? dark : f ? col : amb)(px, py, pz, nx, ny, nz, o), 5));
      met.push(cyl(0.036, 0.05, [x, y - 0.012, z], null, 14, 0.031)); met.push(xf(new THREE.SphereGeometry(0.031, 12, 6, 0, TAU, 0, PI / 2), [x, y + 0.013, z], null, [1, 0.7, 1]));
      for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + (x > 0 ? 0.5 : -0.5); met.push(bx(FR - 0.03, 0.012, 0.02, [x + cos(a) * (FR / 2 + 0.013), y - 0.03, z - sin(a) * (FR / 2 + 0.013)], [0, a, 0])); }
    });
    // its mark on both flanks: three letters of the signs' script (oddscript.js: on its grid of 4 by 6), strokes of dark paint a hair off the plate
    const ODD = [[[2, 0, 2, 6], [0, 2, 4, 4]], [[0, 0, 0, 3], [0, 3, 4, 6], [4, 0, 4, 3]], [[2, 0, 0, 2], [0, 2, 0, 6], [0, 6, 3, 6], [2, 4, 4, 4]]], U6 = 0.0072;
    for (const s of [-1, 1]) ODD.forEach((L, n) => { for (const [x0, y0, x1, y1] of L) {
      const z0 = -s * ((n - 1) * 5.7 - 2 + (x0 + x1) / 2) * U6 - 0.012, y = 0.03 + (3 - (y0 + y1) / 2) * U6, dz = -s * (x1 - x0), dy = y0 - y1; let x = 0.22;
      for (let i = 0; i < 40; i++) { const d = hull(x * s, y, z0); if (d < 0.0008) break; x -= Math.max(0.0006, d * 0.8); }
      K.push(paint(xf(bx(0.004, Math.hypot(dz, dy) * U6 + 0.006, 0.0065, [0, 0, 0], [Math.atan2(dz, dy), 0, 0]), [s * (x + 0.0006), y, z0], [0, 0, s * 0.42]), flat([0.07, 0.08, 0.1], 0.3)));
    } });
    Gm.hull = cmerge(K);
    // iron: the skids under it, the lamp's bed, the camera's collar and hood, two aerials, the battery's clips
    for (const s of [-1, 1]) { met.push(tube([[s * 0.09, -0.06, 0.13], [s * 0.15, -0.15, 0.17], [s * 0.165, -0.21, 0.19]], 0.008), tube([[s * 0.09, -0.06, -0.15], [s * 0.15, -0.15, -0.18], [s * 0.165, -0.21, -0.2]], 0.008), tube([[s * 0.165, -0.2, 0.26], [s * 0.166, -0.213, 0.19], [s * 0.166, -0.213, -0.2], [s * 0.165, -0.2, -0.26]], 0.0095, 16)); }
    met.push(bx(0.2, 0.016, 0.056, [0, 0.104, 0.0]), bx(0.012, 0.03, 0.05, [0, 0.118, 0.0]));
    met.push(xf(new THREE.TorusGeometry(0.045, 0.011, 8, 22), [0, -0.018, 0.312]), cyl(0.045, 0.03, [0, -0.018, 0.3], ZX, 20), xf(new THREE.TorusGeometry(0.056, 0.006, 6, 18, PI), [0, -0.018, 0.33]));
    for (const s of [-1, 1]) met.push(cyl(0.012, 0.03, [s * 0.055, 0.018, 0.29], ZX, 10), cyl(0.0032, 0.2, [s * 0.06, 0.17, -0.235], [-0.35, 0, s * -0.12], 6, 0.0018), cyl(0.0085, 0.03, [s * 0.057, 0.08, -0.205], [-0.35, 0, 0], 8), bx(0.03, 0.03, 0.012, [s * 0.05, 0.0, -0.318]));
    met.push(bx(0.13, 0.055, 0.05, [0, -0.02, -0.3]), cyl(0.05, 0.03, [0, -0.085, 0.07], null, 18));
    Gm.iron = paint(cmerge(met), metalC(0.36, 2), 9);
    Gm.lens = cmerge([xf(new THREE.SphereGeometry(0.036, 16, 10, 0, TAU, 0, PI / 2), [0, -0.018, 0.31], ZX, [1, 0.55, 1]), xf(new THREE.SphereGeometry(0.0085, 8, 6), [-0.055, 0.018, 0.306])]);
    const dome = (x) => xf(new THREE.SphereGeometry(1, 14, 10), [x, 0.12, 0.0], null, [0.045, 0.021, 0.024]);
    Gm.red = cmerge([dome(-0.053), xf(new THREE.SphereGeometry(0.009, 8, 6), [FAN[2][0] - 0.12, 0.05, FAN[2][2] - 0.205]), xf(new THREE.SphereGeometry(0.009, 8, 6), [FAN[3][0] + 0.12, 0.05, FAN[3][2] - 0.205])]); Gm.blue = dome(0.053);
    // the fan: five blades, turned to the air
    const bl = []; for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, g = new THREE.BoxGeometry(FR - 0.045, 0.003, 0.034, 5, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = (p.getX(i) + (FR - 0.045) / 2) / (FR - 0.045), tw = lerp(0.75, 0.28, u), y = p.getY(i), z = p.getZ(i) * lerp(0.7, 1.05, u); p.setY(i, y * cos(tw) - z * sin(tw)); p.setZ(i, y * sin(tw) + z * cos(tw)); } g.computeVertexNormals(); g.translate(0.03 + (FR - 0.045) / 2, 0, 0); g.rotateY(a); bl.push(g); }
    Gm.rim = cmerge(FAN.map(([x, y, z]) => xf(new THREE.TorusGeometry(0.2405, 0.0042, 5, 34), [x, y - 0.004, z], [PI / 2, 0, 0])));
    Gm.fan = paint(cmerge(bl), (x, y, z, nx, ny, nz, o) => { const tip = Math.hypot(x, z) > FR - 0.035 ? 1 : 0; o[0] = lerp(0.1, 0.7, tip); o[1] = lerp(0.1, 0.36, tip); o[2] = lerp(0.11, 0.07, tip); });
    Gm.blur = cmerge(FAN.map(([x, y, z]) => xf(new THREE.RingGeometry(0.036, FR - 0.006, 26, 1), [x, y + 0.004, z], [-PI / 2, 0, 0])));
    // the gun: two barrels in one cradle, a drum on the one side, a lamp for the sight between them (its ball turns in the collar)
    const gm = [xf(new THREE.SphereGeometry(0.05, 18, 12), [0, 0, 0]), bx(0.105, 0.05, 0.12, [0, -0.028, 0.05]), bx(0.12, 0.018, 0.05, [0, -0.028, 0.13]), cyl(0.044, 0.05, [-0.083, -0.032, 0.035], XX, 18), xf(new THREE.TorusGeometry(0.044, 0.005, 6, 18), [-0.108, -0.032, 0.035], [0, PI / 2, 0])];
    for (const s of [-1, 1]) { gm.push(cyl(0.0125, 0.24, [s * 0.034, -0.028, 0.23], ZX, 10), cyl(0.019, 0.1, [s * 0.034, -0.028, 0.17], ZX, 12), cyl(0.0185, 0.035, [s * 0.034, -0.028, 0.345], ZX, 10)); for (let i = 0; i < 3; i++) gm.push(xf(new THREE.TorusGeometry(0.02, 0.003, 5, 12), [s * 0.034, -0.028, 0.145 + i * 0.025])); }
    Gm.gun = paint(cmerge(gm), metalC(0.3, 9), 9); Gm.sight = xf(new THREE.SphereGeometry(0.0095, 10, 8), [0, -0.018, 0.158]);
    return named(Gm);
  });
  B.drone = function (root, M) {
    const Gm = droneGeo(), body = joint(root, 0, BY, 0), gun = joint(body, 0, -0.11, 0.07), fans = [], b = feeder(null), st = {};
    const hullM = coat(M.skin, 'steel', { roughness: 0.62, metalness: 0.25 }), iron = mkMat(M, { roughness: 0.6, metalness: 0.75 }, 'steel'), prop = mkMat(M, { roughness: 0.5 }, null);
    const lamp = (c, e) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.2, emissive: e, emissiveIntensity: 0.4 }); M.all.push(m); m.userData.base = m.emissive.clone(); return m; }, red = lamp(0x5a0c08, 0xff2414), blue = lamp(0x0a1650, 0x2a5cff), rim = lamp(0x40342a, 0xffb878);
    const haze = new THREE.MeshBasicMaterial({ color: 0x9a9ea6, transparent: true, opacity: 0.17, depthWrite: false, side: THREE.DoubleSide }); M.all.push(haze);
    put(body, Gm.hull, hullM); put(body, Gm.iron, iron); put(body, Gm.lens, M.eye); put(body, Gm.red, red); put(body, Gm.blue, blue); put(body, Gm.rim, rim); rim.emissiveIntensity = 1.1; const blur = put(body, Gm.blur, haze);
    for (const [x, y, z] of FAN) { const j = joint(body, x, y + 0.004, z); put(j, Gm.fan, prop); fans.push(j); }
    put(gun, Gm.gun, iron); put(gun, Gm.sight, M.eye);
    // (its two lamps are seen from far off against the night: a soft light round each that flashes with it, and a faint one that stays)
    const glow = (c, x, y, z, s) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.spr.soft, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); o.position.set(x, y, z); o.scale.setScalar(s); o.raycast = () => {}; body.add(o); return o; }, gR = glow(0xff3020, -0.07, 0.16, 0, 1.25), gB = glow(0x3a6cff, 0.07, 0.16, 0, 1.25), gW = glow(0xffb070, 0, -0.06, 0, 1.0);
    const J = { root, body, spine: body, head: body, gun, fans }, POW = [1, 1, 1, 1];
    // (rate: how fast its fans go, of what holds it up)
    const spin = (dt, rate) => { fans.forEach((f, i) => { POW[i] = damp(POW[i], rate[i], 5, dt); f.rotation.y += (i === 1 || i === 2 ? 1 : -1) * dt * 47 * POW[i]; }); haze.opacity = 0.17 * c01(POW.reduce((s, v) => s + v, 0) / 4); };
    const lights = (t, k) => { const u = (t * 1.5 + b.seed) % 1, f = (a) => (u > a && u < a + 0.07) || (u > a + 0.13 && u < a + 0.2) ? 1 : 0; red.emissiveIntensity = 0.35 + 4.2 * f(0) * k; blue.emissiveIntensity = 0.35 + 5.5 * f(0.5) * k; gR.material.opacity = (0.12 + 0.85 * f(0)) * k; gB.material.opacity = (0.12 + 0.85 * f(0.5)) * k; gW.material.opacity = 0.2 * k; };
    const ONE = [1, 1, 1, 1];
    const model = {
      J, h: 0.6, r: 0.5, fa: { vy: 0, blood: 0x1c1a18 }, nn: b, sag: true, noCore: true, core: { r: 0.17, o: V(0, BY, 0) }, lamps: { red, blue },
      hits: [{ n: body, r: 0.145, part: 'body', o: V(0, 0.0, -0.05), mid: true }, { n: body, r: 0.075, part: 'head', o: V(0, -0.015, 0.29) }, { n: gun, r: 0.09, part: 'body', o: V(0, -0.02, 0.06) }].concat(FAN.map(([x, y, z]) => ({ n: body, r: 0.19, part: 'body', o: V(x, y - 0.01, z) }))),
      orn: { head: gun, back: body, backZ: [-0.2, 0.16], backY: 0.1 }, mats: [iron],
      animate(a) {
        const dt = clock(st, a.t || 0), t = a.t || 0, s = b.seed, fl = a.flinch || 0, sk = a.stunned ? 1 : 0; b.sk = damp(b.sk || 0, sk, 5, dt);
        const k = b.sk, w = a.wind || 0;
        root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
        body.position.set(0.018 * sin(t * 1.3 + s), BY + 0.03 * sin(t * 2.1 + s) - 0.12 * k + 0.05 * w, 0.012 * sin(t * 1.7 + s));
        body.rotation.set(cl(b.vf * 0.052, -0.34, 0.42) + 0.025 * sin(t * 1.9 + s) - 0.34 * fl + 0.3 * k * sin(t * 5), 0.4 * fl * sin(s * 9) + 0.25 * k * sin(t * 3.1), cl(-b.vs * 0.06 - b.turn * 0.07, -0.42, 0.42) + 0.025 * sin(t * 1.5 + s * 2) + 0.32 * fl * cos(s * 5) + 0.42 * k * cos(t * 4.3));
        gun.rotation.set(lerp(-b.gp - body.rotation.x, 0.9, k), 0, 0);
        if (k > 0.05) spin(dt, [0.35, 1, 1, 0.3].map((v) => lerp(1, v, k))); else spin(dt, ONE);
        lights(t, 1 - 0.8 * k); rim.emissiveIntensity = k > 0.3 && sin(t * 41) > 0 ? 0.2 : 1.1;
      },
      // shot down: a fan seizes, it tips over towards it and turns as it falls; on the ground it lies on its side, the last fans running down
      die(e) {
        const T = e.deathT, f = c01(T / 0.55), g = f * f, sd = b.seed % 2 < 1 ? 1 : -1, bn = T > 0.55 ? 0.07 * Math.exp(-(T - 0.55) * 7) * Math.abs(sin((T - 0.55) * 13)) : 0;
        root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
        body.position.set(0, lerp(BY, -0.045, g) + bn, 0); body.rotation.set(0.75 * sin(f * PI) + 0.1 * f, sd * 3.6 * sm(f), sd * (1.0 * sin(f * PI) + (0.343 - bn) * f));
        gun.rotation.x = lerp(gun.rotation.x, -0.12, f); spin(0.016, [0, 0.5, 0.6, 0.4].map((v) => v * (1 - c01(T / 1.4)))); blur.visible = T < 0.9;
        const on = T < 1.6 && sin(T * 61) * sin(T * 23) > 0.2 ? 1 : 0; rim.emissiveIntensity = 1.1 * on; red.emissiveIntensity = 3 * on; blue.emissiveIntensity = 0; gR.material.opacity = 0.6 * on; gB.material.opacity = gW.material.opacity = 0; if (T > 0.05) M.eye.emissiveIntensity = 2 * on * (1 - c01(T / 1.6));
      },
      down(k) { if (k > 0.002) model.die({ deathT: k * 0.9 }); else blur.visible = true; },
    };
    return model;
  };

  // ================================================================ 用心棒
  X.PLANCOL.bouncer = { skin: '#9a7058', sec: '#1a1a1e', rough: 0.8, blood: 0x5a1410, tex: 'linen' };
  const PB = { hipY: 0.955, hipX: 0.105, L1: 0.44, L2: 0.43, ank: 0.08, spY: 0.105, T: 0.52, shX: 0.232, A1: 0.32, A2: 0.275, g: 1.2, gn: 1.42, hs: 1.14, hd: 1.04, gripY: 0.095, belly: 0.03 };
  const FLESH = [0.6, 0.42, 0.32], SHIRT = [0.62, 0.6, 0.6], VEST = [0.075, 0.075, 0.09], TROU = [0.085, 0.082, 0.09], OXB = [0.36, 0.045, 0.05], GOLD = [0.72, 0.5, 0.16];
  const skinC = (seed) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 28 + seed, y * 28, z * 28), m = vn(x * 160, y * 160 + seed, z * 160), k = 0.84 + 0.26 * n + (m - 0.5) * 0.08; o[0] = FLESH[0] * k; o[1] = FLESH[1] * k * (0.95 + 0.1 * n); o[2] = FLESH[2] * k * (0.95 + 0.08 * n); };
  const cloth = (c, seed, grime, j) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 9 + seed, y * 7, z * 9), f = vn(x * 90 + seed, y * 90, z * 90), k = (1 + (n - 0.5) * (j || 0.3)) * (0.95 + 0.1 * f) * (1 - (grime || 0) * c01((n - 0.5) * 4)); for (let i = 0; i < 3; i++) o[i] = c[i] * k; };
  const boxes = (L) => L.map(([w, h, d, x, y, z, rx, ry, rz]) => { const r = Math.min(w, h, d) * 0.22, g = G.GFX.S.mesh ? null : null; return g || bx(w, h, d, [x, y, z], [rx || 0, ry || 0, rz || 0]); });
  const bouncerGeo = () => gk('nf_bouncer', () => {
    const S = SS(), P = PB, T = P.T, Gm = {}, trunk = trunkFn(P);
    // the shirt: its folds drawn to the buttons and to the arms, open at the neck; the bare breast in the gap, a gold chain on it
    const folds = (x, y, z) => 0.0035 * sin(y * 46 + Math.abs(x) * 30 + 4 * fbm(x * 8, y * 6, z * 8)) + 0.003 * sin(Math.atan2(x, z) * 11 + y * 9);
    const gap = (x, y, z) => (z > 0 ? 0.052 * c01((y - T * 0.66) / (T * 0.3)) + 0.004 - Math.abs(x) : -1);
    const shirt = (x, y, z) => { let d = trunk(x, y, z) - 0.012 - folds(x, y, z); const q = gap(x, y, z); if (y > T * 0.62) d = S.smax(d, Math.min(q, 0.02), 0.006); return S.smax(d, y - T - 0.012, 0.01); };
    Gm.shirt = sculpt(shirt, [-0.34, -0.12, -0.21], [0.34, T + 0.06, 0.23], 0.019, cloth(SHIRT, 1, 0.25), 6);
    Gm.breast = sculpt((x, y, z) => S.smax(trunk(x, y, z), T * 0.6 - y, 0.01), [-0.15, T * 0.58, -0.12], [0.15, T + 0.1, 0.2], 0.0155, skinC(2), 9);
    // the collar, turned down; the waistcoat over it, cut low, its edges piped, two pockets
    Gm.collar = paint(sheet((u, v, o) => { const a = lerp(0.42, TAU - 0.42, u), r = 0.092 + 0.022 * v + 0.012 * cos(a), dp = 0.05 + 0.03 * Math.pow(c01(cos(a)), 2); o[0] = sin(a) * r * 1.08; o[1] = T + 0.045 - v * dp - 0.03 * c01(cos(a)); o[2] = cos(a) * r - 0.006; }, 26, 4, 0.006), cloth(SHIRT, 3, 0.3), 6);
    const vneck = (x, y, z) => (z > -0.02 ? 0.165 * c01((y - T * 0.42) / (T * 0.55)) - Math.abs(x) : y - T * 0.97);
    const vest = (x, y, z) => { let d = trunk(x, y, z) - 0.024 - 0.0015 * sin(y * 30 + x * 12); d = S.smax(d, vneck(x, y, z), 0.006); d = S.smax(d, -S.ell(Math.abs(x), y, z, P.shX * 1.13, T * 0.8, 0, 0.082, 0.15, 0.16), 0.008); d = S.smax(d, -(y + 0.075 - 0.05 * c01(z * 8) * c01(0.5 - Math.abs(x) * 7)), 0.008); if (z > 0) for (const s of [-1, 1]) d = S.smin(d, S.box(x, y, z, s * 0.105, T * 0.2, 0.135, 0.04, 0.008, 0.028, 0.004), 0.004); return d; };
    Gm.vest = sculpt(vest, [-0.31, -0.13, -0.22], [0.31, T + 0.06, 0.25], 0.0175, (x, y, z, nx, ny, nz, o) => { cloth(VEST, 4, 0.1)(x, y, z, nx, ny, nz, o); const e = Math.abs(vneck(x, y, z)) < 0.012 && z > 0 ? 1 : 0; if (e) { o[0] = 0.2; o[1] = 0.035; o[2] = 0.05; } }, 6);
    const front = (fn, x, y) => { let z = 0.3; for (let i = 0; i < 60; i++) { const d = fn(x, y, z); if (d < 0.0006) break; z -= Math.max(0.0008, d * 0.7); } return z; };
    const gold = []; for (let i = 0; i < 5; i++) { const y = T * (0.4 - i * 0.095); gold.push(cyl(0.0085, 0.006, [0.012, y, front(vest, 0.012, y) + 0.002], ZX, 10)); }
    // (the chain: links along where it lies on him, a plate hung from it)
    const nk = [...Array(29)].map((_, i) => { const u = i / 28 * 2 - 1, x = 0.078 * Math.sign(u) * Math.pow(Math.abs(u), 0.8), y = T * 0.99 - 0.13 * Math.pow(cos(u * PI / 2), 1.2); return [x, y, front(trunk, x, y) + 0.005]; });
    for (let i = 0; i < nk.length; i++) { const p = nk[i], q = nk[Math.min(nk.length - 1, i + 1)], o = nk[Math.max(0, i - 1)], a = Math.atan2(q[1] - o[1], q[0] - o[0]); gold.push(xf(new THREE.TorusGeometry(0.0066, 0.0024, 4, 7), p, [i & 1 ? 1.1 : 0.15, 0, a], [1.5, 1, 1])); }
    { const y = T * 0.99 - 0.152; gold.push(bx(0.026, 0.034, 0.005, [0, y, front(trunk, 0, y) + 0.008])); }
    // (a watch chain across the waistcoat)
    for (let i = 0; i < 15; i++) { const u = i / 14, x = lerp(0.012, 0.13, u), y = T * 0.215 - 0.03 * sin(u * PI); gold.push(xf(new THREE.TorusGeometry(0.005, 0.0018, 3, 6), [x, y, front(vest, x, y) + 0.004], [i & 1 ? 1.2 : 0.1, 0, 0], [1.5, 1, 1])); }
    Gm.gold = paint(cmerge(gold), hue2(GOLD, 0.25, 60));
    // hips and legs: pressed trousers, a belt with a plain buckle, heavy shoes
    const seat = (x, y, z) => pelvisFn(P)(x, y, z) - 0.016 - 0.002 * sin(Math.atan2(x, z) * 7);
    Gm.seat = sculpt(seat, [-0.27, -0.2, -0.21], [0.27, 0.21, 0.21], 0.019, cloth(TROU, 6), 6);
    const belt = []; for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; let r = 0.3; for (let k = 0; k < 60; k++) { const d = seat(sin(a) * r, 0.105, cos(a) * r); if (d < 0.001) break; r -= Math.max(0.001, d * 0.8); } belt.push([sin(a) * (r + 0.006), 0, cos(a) * (r + 0.006)]); }
    Gm.belt = cmerge([paint(sheet((u, v, o) => { const p = belt[Math.round(u * 40) % 40]; o[0] = p[0]; o[1] = 0.125 - v * 0.042; o[2] = p[2]; }, 40, 1, 0.01, true), flat([0.09, 0.06, 0.045], 0.3), 6)]);
    Gm.buckle = paint(cmerge([bx(0.056, 0.05, 0.008, [0, 0.104, belt[0][2] + 0.013]), bx(0.034, 0.028, 0.006, [0, 0.104, belt[0][2] + 0.018])]), metalC(0.62, 3), 8);
    const th = thighFn(P), sh = shinFn(P), ft = footFn(P, false), cre = (x, z) => 0.006 * Math.exp(-Math.pow(x * 60, 2)) * (z > 0 ? 1 : 0.6);
    Gm.thigh = sculpt((x, y, z) => th(x, y, z) - 0.02 - cre(x, z) - 0.003 * sin(y * 34 + x * 24), [-0.14, -P.L1 - 0.09, -0.14], [0.14, 0.09, 0.14], 0.0175, cloth(TROU, 8), 6);
    Gm.shin = sculpt((x, y, z) => { let d = S.smin(sh(x, y, z) - 0.018, S.cone(x, y, z, 0, 0, 0, 0, -P.L2 + 0.02, -0.006, 0.07, 0.066), 0.03) - cre(x, z) - 0.0045 * sin(y * 48 + z * 16) * c01((-y - 0.22) * 6); return S.smax(d, -(y + P.L2 + 0.012), 0.008); }, [-0.12, -P.L2 - 0.04, -0.12], [0.12, 0.09, 0.12], 0.0155, cloth(TROU, 9), 6);
    Gm.shoe = sculpt((x, y, z) => { let d = ft(x, y, z) - 0.009; d = S.smin(d, S.box(x, y, z, 0, -P.ank + 0.006, 0.045, 0.052, 0.01, 0.135, 0.02), 0.008); return S.smax(d, -(y + P.ank), 0.004); }, [-0.09, -P.ank - 0.02, -0.12], [0.09, 0.05, 0.24], 0.0105, (x, y, z, nx, ny, nz, o) => { const k = y < -P.ank + 0.016 ? 0.35 : 0.8 + 0.5 * fbm(x * 30, y * 30, z * 30); o[0] = 0.105 * k; o[1] = 0.075 * k; o[2] = 0.06 * k; }, 10);
    // the left arm: the sleeve rolled over the elbow, the forearm bare and inked, a heavy ring
    const ua = upperArmFn(P), fa = forearmFn(P);
    Gm.sleeve = sculpt((x, y, z) => S.smax(S.smin(ua(x, y, z) - 0.018, S.ell(x, y, z, 0.01, 0.0, 0, 0.085, 0.09, 0.088), 0.03) - 0.004 * sin(y * 55 + x * 22 + z * 14), -(y + P.A1 + 0.035), 0.01), [-0.13, -P.A1 - 0.06, -0.13], [0.13, 0.12, 0.13], 0.0142, cloth(SHIRT, 11, 0.25), 7);
    Gm.roll = sculpt((x, y, z) => S.smin(S.smax(fa(x, y, z) - 0.02, Math.abs(y + 0.045) - 0.022, 0.012), S.smax(fa(x, y, z) - 0.015, Math.abs(y + 0.02) - 0.03, 0.01), 0.004), [-0.1, -0.09, -0.1], [0.1, 0.04, 0.1], 0.0085, cloth(SHIRT, 12, 0.3), 7);
    Gm.fore = sculpt(fa, [-0.09, -P.A2 - 0.03, -0.09], [0.09, 0.07, 0.09], 0.0098, (x, y, z, nx, ny, nz, o) => { skinC(5)(x, y, z, nx, ny, nz, o); const a = Math.atan2(x, z), n = vn(a * 3.2 + 4, y * 42, 2) + 0.5 * vn(a * 7, y * 80, 5); if (y < -0.06 && y > -P.A2 + 0.05 && n > 0.82) { const k = c01((n - 0.82) * 14) * 0.72; o[0] = lerp(o[0], 0.09, k); o[1] = lerp(o[1], 0.12, k); o[2] = lerp(o[2], 0.17, k); } }, 9);
    const FIST = [[1.25, 1.6, 1.0], [1.3, 1.62, 1.0], [1.35, 1.62, 1.0], [1.4, 1.6, 1.0]];
    Gm.fist = flipX(sculpt(handFn(P, FIST, [0.95, 0.75]), [-0.07, -0.22, -0.08], [0.1, 0.04, 0.09], 0.0066, (x, y, z, nx, ny, nz, o) => { skinC(6)(x, y, z, nx, ny, nz, o); if (y < -0.075 && y > -0.1 && x < 0.01) { o[0] *= 0.95; o[1] *= 0.72; o[2] *= 0.7; } }, 16));
    // the head: shaved, the scalp a shade darker; a trimmed beard; an ear that has been broken; dark glasses and the wire to his ear
    const hd = headFn(P, {}), k = P.hd;
    Gm.head = sculpt((x, y, z) => { let d = hd(x, y, z); d = S.smin(d, S.ell(x, y, z, 0, 0.1 * k, 0.05 * k, 0.052 * k, 0.03 * k, 0.045 * k), 0.025); d = S.smin(d, S.cap(x, y, z, 0, 0.0, -0.035, 0, 0.085 * k, -0.042, 0.06), 0.035); d = S.smin(d, S.ell(x, y, z, 0, 0.2 * k, -0.022, 0.081 * k, 0.072 * k, 0.1 * k), 0.03); return S.smax(d, y - 0.273 * k, 0.045); }, [-0.13, -0.07, -0.15], [0.13, 0.32, 0.15], 0.0088, (x, y, z, nx, ny, nz, o) => {
      skinC(7)(x, y, z, nx, ny, nz, o); const g = vn(x * 420, y * 420, z * 420), scalp = seg(y + 0.35 * Math.max(0, -z), 0.215, 0.235) * 0.3, beard = z > -0.005 && Math.abs(x) < 0.08 ? seg(y, 0.05, 0.075) * (1 - seg(y + 0.25 * Math.abs(x), 0.128, 0.142)) * (Math.abs(x) < 0.02 && y > 0.112 && y < 0.126 ? 0.3 : 0.86) : 0, q = Math.max(scalp, beard) * (0.75 + 0.4 * g);
      o[0] = lerp(o[0], 0.09, q); o[1] = lerp(o[1], 0.07, q); o[2] = lerp(o[2], 0.06, q); if (Math.abs(y - 0.12 * k) < 0.004 && Math.abs(x) < 0.026 && z > 0.07) { o[0] *= 0.6; o[1] *= 0.45; o[2] *= 0.45; }
    }, 12);
    const gl = [], lens = []; for (const s of [-1, 1]) { lens.push(xf(new THREE.SphereGeometry(1, 14, 10), [s * 0.0345 * k, 0.176 * k, 0.094 * k], [0.08, s * 0.22, 0], [0.031, 0.021, 0.0075])); gl.push(xf(new THREE.TorusGeometry(1, 0.09, 6, 22), [s * 0.0345 * k, 0.176 * k, 0.095 * k], [0.08, s * 0.22, 0], [0.031, 0.021, 0.03]), tube([[s * 0.064, 0.181 * k, 0.088 * k], [s * 0.079, 0.184 * k, 0.04], [s * 0.083, 0.18 * k, -0.02], [s * 0.078, 0.158 * k, -0.034]], 0.0027, 10, 5)); }
    gl.push(cyl(0.003, 0.018, [0, 0.183 * k, 0.103 * k], XX, 6)); Gm.glasses = paint(cmerge(gl), metalC(0.5, 5), 10); Gm.lens = paint(cmerge(lens), flat([0.012, 0.012, 0.016], 0));
    Gm.wire = paint(cmerge([tube([[0.08, 0.158 * k, 0.012], [0.088, 0.13 * k, -0.02], [0.082, 0.07, -0.055], [0.09, 0.01, -0.07], [0.1, -0.03, -0.07]], 0.0028, 16, 5), xf(new THREE.SphereGeometry(0.009, 8, 6), [0.079, 0.16 * k, 0.012])]), flat([0.05, 0.05, 0.055], 0));
    // ---- the iron arm. The shoulder: a socket bolted over the shirt with two straps, a plated cap on it
    const oxb = (seed) => enamel(OXB, seed, 0.1), capF = (x, y, z) => { const r = S.ell(x, y, z, -0.012, 0.012, 0, 0.122, 0.118, 0.122); let d = Math.max(r, -S.ell(x, y, z, -0.0, -0.01, 0, 0.1, 0.1, 0.1)); d = S.smax(d, -(y + 0.045 + 0.25 * x), 0.008); d += 0.004 * (c01(1 - Math.abs(y - 0.055) / 0.005) + c01(1 - Math.abs(y - 0.005) / 0.005)); return S.smax(d, x - 0.075, 0.01); };
    Gm.cap = cmerge([sculpt(capF, [-0.16, -0.09, -0.15], [0.1, 0.15, 0.15], 0.012, oxb(3), 6)]);
    const st = []; for (let i = 0; i < 9; i++) { const a = -PI * 0.95 + i / 8 * PI * 0.9; st.push(xf(new THREE.SphereGeometry(0.0075, 6, 4), [-0.012 + sin(a) * 0.112, 0.036, cos(a) * 0.112])); }
    Gm.capI = paint(cmerge(st.concat([xf(new THREE.TorusGeometry(0.092, 0.014, 8, 26), [0.048, 0.0, 0], [0, PI / 2, 0])])), metalC(0.42, 4), 8);
    Gm.harness = paint(cmerge([[[-0.2, T - 0.0, 0.09], [-0.1, T * 0.72, 0.17], [0.02, T * 0.5, 0.185], [0.14, T * 0.34, 0.165]], [[-0.2, T + 0.0, -0.1], [-0.1, T * 0.78, -0.15], [0.03, T * 0.55, -0.165], [0.15, T * 0.34, -0.14]], [[0.14, T * 0.34, 0.165], [0.225, T * 0.33, 0.06], [0.235, T * 0.33, -0.04], [0.15, T * 0.34, -0.14]]].map((L) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(L.map((p) => { const v = V(...p), c = V(0, p[1], 0), n = v.clone().sub(c).normalize(); let r = 0.36; for (let i = 0; i < 60; i++) { const q = c.clone().addScaledVector(n, r); const d = Math.min(vest(q.x, q.y, q.z), shirt(q.x, q.y, q.z)); if (d < 0.001) break; r -= Math.max(0.001, d * 0.7); } return c.addScaledVector(n, r + 0.004); })), 16, 0.012, 7, false); return g; })), flat([0.1, 0.07, 0.05], 0.3), 6);
    // the upper arm: a core, two rams either side of it, the elbow's hub
    const A1 = P.A1, A2 = P.A2, up = [cyl(0.048, A1 - 0.08, [0, -A1 / 2, 0], null, 16, 0.055), cyl(0.062, 0.03, [0, -0.075, 0], null, 18), cyl(0.058, 0.026, [0, -A1 + 0.075, 0], null, 18), cyl(0.057, 0.125, [0, -A1, 0], XX, 22), cyl(0.032, 0.142, [0, -A1, 0], XX, 14)];
    for (const [x, z] of [[-0.06, 0.03], [-0.06, -0.034], [0.05, 0.036]]) up.push(cyl(0.017, 0.13, [x, -0.135, z], null, 12), cyl(0.0205, 0.018, [x, -0.2, z], null, 12));
    Gm.upI = paint(cmerge(up), metalC(0.34, 5), 9); Gm.rods = paint(cmerge([[-0.06, 0.03], [-0.06, -0.034], [0.05, 0.036]].map(([x, z]) => cyl(0.0092, 0.1, [x, -0.25, z], null, 10))), metalC(0.95, 6), 9);
    Gm.hose = paint(cmerge([tube([[0.03, -0.05, -0.07], [0.02, -0.16, -0.105], [0.0, -0.27, -0.09], [-0.02, -A1 + 0.0, -0.066]], 0.011, 18, 8), tube([[-0.02, -0.05, -0.08], [-0.05, -0.17, -0.1], [-0.06, -0.28, -0.075]], 0.008, 16, 7)]), flat([0.035, 0.035, 0.04], 0.2), 9);
    // the forearm: a wide housing, and along its outer edge the plate he takes fire on (-z: what faces you when the arm is up)
    const fo = [cyl(0.062, 0.09, [0, -0.075, 0.0], null, 20, 0.052), cyl(0.05, 0.06, [0, -A2 + 0.02, 0], null, 20), cyl(0.066, 0.022, [0, -A2 + 0.055, 0], null, 22)];
    for (const s of [-1, 1]) fo.push(cyl(0.013, 0.17, [s * 0.058, -A2 / 2 - 0.01, 0.036], null, 10), bx(0.02, 0.05, 0.03, [s * 0.06, -A2 + 0.05, 0.036]), bx(0.02, 0.04, 0.03, [s * 0.06, -0.055, 0.036]));
    Gm.foI = paint(cmerge(fo), metalC(0.36, 7), 9);
    const hous = (x, y, z) => { let d = S.box(x, y, z, 0, -A2 * 0.52, 0.0, 0.058, A2 * 0.3, 0.05, 0.03); d = S.smax(d, -S.box(Math.abs(x), y, z, 0.062, -A2 * 0.52, 0.0, 0.007, A2 * 0.2, 0.012, 0.005), 0.003); return d; };
    const plate = (x, y, z) => { const w = 0.098 - 0.03 * c01((-y - 0.12) * 5), bow = 0.42 * x * x / 0.09 * 0.09 / 0.098, zz = z + 0.088 - bow * 2.2; let d = S.box(x, y, zz, 0, -A2 * 0.46, 0, w, A2 * 0.62, 0.0105, 0.009); d = S.smin(d, S.box(x, y, zz, 0, -A2 * 0.46, -0.012, 0.014, A2 * 0.56, 0.009, 0.006), 0.012); return d + 0.0035 * c01(1 - Math.abs(y + A2 * 0.3) / 0.0045) + 0.0035 * c01(1 - Math.abs(y + A2 * 0.72) / 0.0045); };
    Gm.foP = cmerge([sculpt(hous, [-0.08, -A2 - 0.02, -0.07], [0.08, 0.02, 0.07], 0.0092, metalC(0.24, 8), 6), sculpt(plate, [-0.12, -A2 * 1.14, -0.14], [0.12, 0.06, -0.02], 0.0104, (x, y, z, nx, ny, nz, o) => { enamel(OXB, 9, 0.16)(x, y, z, nx, ny, nz, o); const a = Math.hypot(x - 0.035, y + 0.09), b = Math.hypot(x + 0.03, y + 0.2), c = Math.hypot(x + 0.045, y + 0.05), h = Math.min(a, b, c); if (h < 0.0145) { const m = h < 0.0075 ? 0.14 : 0.62; o[0] = o[1] = o[2] = m; } }, 6)]);
    Gm.boltsF = paint(cmerge([-1, 1].flatMap((s) => [-0.0, -A2 * 0.45, -A2 * 0.92].map((y) => cyl(0.0085, 0.012, [s * (y < -0.2 ? 0.05 : 0.07), y, -0.094 + (y < -0.2 ? 0.01 : 0.022)], ZX, 8)))), metalC(0.6, 9), 9);
    // what burns in it: a slot down either side of the forearm, a ring at the wrist and one in the shoulder's cap
    Gm.glow = cmerge([-1, 1].map((s) => bx(0.004, A2 * 0.36, 0.015, [s * 0.0525, -A2 * 0.52, 0])).concat([xf(new THREE.TorusGeometry(0.053, 0.0045, 6, 26), [0, -A2 + 0.036, 0], [PI / 2, 0, 0])])); Gm.glowU = cmerge([cyl(0.022, 0.148, [0, -A1, 0], XX, 16), xf(new THREE.TorusGeometry(0.057, 0.004, 6, 24), [0, -0.098, 0], [PI / 2, 0, 0])]);
    // the iron fist: a block of a palm, four fingers of three pieces folded into it, the thumb across them
    const fi = [bx(0.07, 0.085, 0.112, [-0.002, -0.068, 0]), cyl(0.038, 0.04, [0, -0.012, 0], null, 16)];
    for (let i = 0; i < 4; i++) { const z = 0.043 - i * 0.0288; fi.push(cyl(0.0165, 0.0262, [-0.004, -0.117, z], ZX, 12), bx(0.05, 0.031, 0.0255, [0.024, -0.127, z], [0, 0, -0.12]), cyl(0.0145, 0.026, [0.053, -0.128, z], ZX, 10), bx(0.03, 0.046, 0.025, [0.055, -0.102, z], [0, 0, 0.1]), bx(0.026, 0.024, 0.0245, [0.042, -0.076, z])); }
    fi.push(cyl(0.016, 0.03, [0.03, -0.045, 0.062], XX, 12), bx(0.034, 0.03, 0.026, [0.05, -0.07, 0.066], [0, 0, 0.6]), bx(0.026, 0.046, 0.024, [0.075, -0.1, 0.05], [0.35, 0, 0.1]));
    Gm.fistI = paint(cmerge(fi), metalC(0.42, 10), 9); Gm.knuck = cmerge([sculpt((x, y, z) => S.smin(S.box(x, y, z, -0.041, -0.075, 0, 0.008, 0.042, 0.058, 0.007), S.box(x, y, z, -0.012, -0.142, 0, 0.026, 0.0075, 0.058, 0.007), 0.02), [-0.06, -0.16, -0.075], [0.03, -0.02, 0.075], 0.0075, oxb(12), 6)]);
    return named(Gm);
  });
  function hue2(c, j, f) { return (x, y, z, nx, ny, nz, o) => { const m = 1 + (fbm(x * f, y * f, z * f) - 0.5) * 2 * j; o[0] = c[0] * m; o[1] = c[1] * m; o[2] = c[2] * m; }; }
  const DAZE = 1.25;
  B.bouncer = function (root, M) {
    const P = PB, T = P.T, Gm = bouncerGeo(), J = skeleton(root, P), { hips, spine, head, arms, L } = J, hy0 = P.hipY, [Ra, La] = arms;
    const lin = coat(M.skin, 'linen', { roughness: 0.95 }), wool = coat(M.sec, 'weave', { roughness: 0.93 }), skin = mkMat(M, { roughness: 0.55 }, 'skin'), lea = mkMat(M, { roughness: 0.42 }, 'leather'), iron = mkMat(M, { roughness: 0.5, metalness: 0.8 }, 'steel'), paintM = mkMat(M, { roughness: 0.42, metalness: 0.3 }, 'steel'), gold = mkMat(M, { roughness: 0.3, metalness: 0.9 }), dark = mkMat(M, { roughness: 0.14, metalness: 0.2 });
    const glow = new THREE.MeshStandardMaterial({ color: 0x3a1004, roughness: 0.4, emissive: 0xff5a1c, emissiveIntensity: 1.4 }); M.all.push(glow); glow.userData.base = glow.emissive.clone();
    put(spine, Gm.shirt, lin); put(spine, Gm.collar, lin); put(spine, Gm.breast, skin); put(spine, Gm.vest, wool); put(spine, Gm.gold, gold); put(spine, Gm.harness, lea);
    put(hips, Gm.seat, wool); put(hips, Gm.belt, lea); put(hips, Gm.buckle, iron);
    for (const l of L) { put(l.hip, Gm.thigh, wool); put(l.kn, Gm.shin, wool); put(l.an, Gm.shoe, lea); }
    put(La.sh, Gm.sleeve, lin); put(La.el, Gm.roll, lin); put(La.el, Gm.fore, skin); put(La.hand, Gm.fist, skin);
    put(head, Gm.head, skin); put(head, Gm.glasses, gold); put(head, Gm.lens, dark); put(head, Gm.wire, dark);
    for (const s of [-1, 1]) put(head, new THREE.SphereGeometry(0.0062, 8, 6), M.eye, s * 0.034 * P.hd, 0.177 * P.hd, 0.099 * P.hd);
    put(spine, Gm.cap, paintM, -P.shX - 0.012, T - 0.045, -0.012); put(spine, Gm.capI, iron, -P.shX - 0.012, T - 0.045, -0.012);
    put(Ra.sh, Gm.upI, iron); put(Ra.sh, Gm.hose, dark); put(Ra.sh, Gm.glowU, glow); const rods = put(Ra.sh, Gm.rods, iron);
    put(Ra.el, Gm.foI, iron); put(Ra.el, Gm.foP, paintM); put(Ra.el, Gm.boltsF, iron); put(Ra.el, Gm.glow, glow); put(Ra.hand, Gm.fistI, iron); put(Ra.hand, Gm.knuck, paintM);
    const b = feeder([1.5, 2.5]), st = {}, all = [root, hips, spine, head, ...arms.flatMap((A) => [A.sh, A.el, A.hand]), ...L.flatMap((l) => [l.hip, l.kn, l.an])], tr = V(), tl = V(), v1 = V(), pole = V(), inv = new THREE.Matrix4();
    let last = { t: 0 };
    const inSpine = (x, y, z, o) => { root.updateMatrix(); inv.copy(root.matrix).invert(); return toSpine(J, o.set(x, y, z).applyMatrix4(inv)); };
    b.g = 1; b.arm = 0;
    // act: { k, w: its wind-up 0..1, s: seconds since it struck (-1 before) }
    function pose(a, dt, act) {
      const t = a.t || 0, m = b.on ? b.m : c01(a.mv || 0), w = b.on ? b.ph : a.walk || 0, r = b.on ? b.run : 0, fl = a.flinch || 0, br = sin(t * 1.5 + b.seed), s1 = sin(w), k = act && act.k, aw = act ? act.w : 0, s = act ? act.s : -1, dz = b.dz || 0;
      const guard = b.g * (1 - dz), hit = b.hit;
      // the straight blow: the arm drawn back past his hip, he turns away from you; then the whole of him behind it
      const hb = k === 'hammer' ? (s < 0 ? seg(aw, 0.05, 0.7) : 1 - seg(s, 0, 0.1)) : 0, hs = k === 'hammer' && s >= 0 ? seg(s, 0.0, 0.11) * (1 - seg(s, 0.42, 0.85)) : 0, tense = act && s < 0 ? c01((aw - 0.65) * 3) * sin(t * 63) * 0.006 : 0;
      // the floor: up over his head and down
      const hv = k === 'heave', pb = k === 'pound' ? (s < 0 ? seg(aw, 0.05, 0.65) : 1 - seg(s, 0, 0.08)) : hv ? (s < 0 ? seg(aw, 0.46, 0.8) : 1 - seg(s, 0, 0.1)) : 0, ps = k === 'pound' && s >= 0 ? seg(s, 0, 0.09) * (1 - seg(s, 0.55, 1.05)) : hv && s < 0 ? seg(aw, 0.03, 0.24) * (1 - seg(aw, 0.36, 0.6)) : 0;
      // (a slab out of the floor, and up over his head with it; let go at the top of the swing, the arm on after it)
      const tv = hv && s >= 0 ? seg(s, 0, 0.1) * (1 - seg(s, 0.45, 0.9)) : 0;
      // the charge: down behind the arm
      const ru = k === 'rush' ? (s < 0 ? seg(aw, 0.05, 0.5) : 1) * (1 - dz) : 0, scr = k === 'rush' && s < 0 ? sin(c01((aw - 0.35) / 0.55) * PI * 2) * 0.5 + 0.5 : 0, rk = k === 'rush' && s >= 0 ? c01(b.v / 5) : 0;
      const busy = Math.max(hb, hs, pb, ps, tv), still = (1 - m) * (1 - busy);
      const g = gait(w, (0.72 * m * (1 - r) + 1.05 * m * r) * (b.vf < -0.5 ? -1 : 1) * (1 - busy) , 0.1 + 0.1 * r + 0.08 * rk);
      const sag = 0.06 * dz * sin(t * 4.4), hy = hy0 - 0.03 - Math.abs(cos(w)) * 0.022 * m - 0.02 * guard + 0.004 * br - 0.06 * hb - 0.09 * hs + 0.03 * pb - 0.5 * ps - 0.17 * ru - 0.05 * fl - 0.07 * dz;
      const lunge = 0.24 * hs + 0.12 * ps - 0.08 * hb;
      root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
      hips.position.set(0.02 * s1 * m, hy, lunge); hips.rotation.set(0.06 * ru, 0.3 * guard * (1 - busy) * (1 - ru) - 0.62 * hb + 0.62 * hs + 0.55 * ru - 0.25 * pb + 0.2 * ps + 0.09 * s1 * m, 0.035 * s1 * m + sag);
      spine.rotation.set(0.1 + 0.05 * m + 0.12 * r + 0.14 * hb + 0.24 * hs - 0.26 * pb + 0.98 * ps + 0.30 * tv + 0.52 * ru - 0.22 * hit * guard - 0.3 * fl + 0.28 * dz + 0.012 * br, 0.1 * guard * (1 - busy) - 0.4 * hb + 0.42 * hs + 0.12 * ru - 0.08 * s1 * m + 0.1 * hit * guard, -0.03 * s1 * m + 0.05 * hb + sag * 1.5);
      const yw = hips.rotation.y + spine.rotation.y;
      head.rotation.set(0.05 - spine.rotation.x * 0.62 + 0.1 * guard + 0.3 * dz - 0.12 * fl - 0.2 * ps - 0.45 * tv - (hv ? 0.25 * pb : 0), -yw * 0.86 + 0.14 * sin(t * 0.43 + b.seed) * still, 0.05 * guard - sag * 2 + 0.2 * dz * sin(t * 7));
      const wide = Math.max(hb, hs, pb, ps, ru * 0.5, 0.25 * still, dz * 0.6);
      step(L[0], P, hy, g[0] - lunge + 0.12 * still * guard - 0.24 * hb + 0.42 * hs + 0.14 * pb + 0.3 * ps + (k === 'rush' && s < 0 ? -0.34 * ru - 0.16 * scr : 0), g[1] + (k === 'rush' && s < 0 ? 0.04 * Math.max(0, cos(c01((aw - 0.35) / 0.55) * PI * 2 + 1.6)) : 0), g[2] + 0.3 * hb * (s < 0 ? 1 : 0), -0.05 - 0.07 * wide);
      step(L[1], P, hy, g[3] - lunge - 0.1 * still * guard + 0.22 * hb - 0.32 * hs - 0.12 * pb - 0.3 * ps + (k === 'rush' && s < 0 ? 0.22 * ru : 0), g[4], g[5] + 0.55 * hs + 0.65 * ps, 0.05 + 0.07 * wide);
      L[0].an.rotation.y = -0.2 - hips.rotation.y * 0.5; L[1].an.rotation.y = 0.24 - hips.rotation.y * 0.5;
      // ---- the iron arm: hung, or up before his face; what strikes it drives it back at him
      hangAt(J, Ra, 0.665, tr); tr.x -= 0.05; tr.z += 0.05 - 0.1 * s1 * m; tr.y += 0.0;
      v1.set(0.0 + 0.012 * s1 * m, T + 0.16 - 0.03 * hit + 0.008 * br - 0.05 * r, 0.29 - 0.075 * hit); tr.lerp(v1, sm(c01(guard)) * (1 - busy)); pole.set(-0.75, -0.6, -0.8).lerp(v1.set(-0.5, -1, 0.35), sm(c01(guard)));
      if (ru > 0) { v1.set(0.06, T + 0.13 - 0.03 * hit, 0.33 + 0.07 * rk); tr.lerp(v1, ru); pole.lerp(v1.set(-0.7, -0.75, 0.45), ru); }
      if (hb > 0) { v1.set(-0.42 + tense, T * 0.66, -0.2 + tense); tr.lerp(v1, hb); pole.lerp(v1.set(-0.7, 0.35, -1), hb); }
      if (hs > 0) { inSpine(-0.03, hy0 + 0.36, lunge + 0.95, v1); tr.lerp(v1, hs); pole.lerp(v1.set(-1, -0.35, 0), hs); }
      if (pb > 0) { v1.set(-0.16 + tense, T + 0.5, -0.02 + tense); tr.lerp(v1, pb); pole.lerp(v1.set(-0.7, 0.2, 0.7), pb); }
      if (ps > 0) { inSpine(-0.04, 0.06, 0.78, v1); tr.lerp(v1, ps); pole.lerp(v1.set(-1, 0.2, -0.2), ps); } if (tv > 0) { v1.set(-0.06, T + 0.22, 0.64); tr.lerp(v1, tv); pole.lerp(v1.set(-1, -0.3, 0.1), tv); }
      reach(Ra, P, tr.x, tr.y, tr.z, pole, null, 0); rods.position.y = 0.035 * hb + 0.03 * pb - 0.03 * hs;
      // ---- the other
      hangAt(J, La, 0.655, tl); tl.x += 0.06; tl.z += 0.06 + 0.13 * s1 * m; v1.set(0.17, T * 0.62 + 0.01 * br, 0.27 + 0.03 * s1 * m); tl.lerp(v1, 0.8 * c01(guard) * (1 - 0.5 * m * (1 - r)) * (1 - busy)); pole.set(0.7, -0.75, -0.5);
      if (hb > 0) { v1.set(0.12, T * 0.86, 0.5); tl.lerp(v1, hb); } if (hs > 0) { v1.set(0.24, T * 0.42, -0.02); tl.lerp(v1, hs); } if (pb > 0) { v1.set(0.2, T * 0.95, 0.42); tl.lerp(v1, pb); } if (tv > 0) { v1.set(0.34, T * 0.4, -0.12); tl.lerp(v1, tv); } if (ps > 0) { v1.set(0.4, T * 0.5, -0.28); tl.lerp(v1, ps); pole.lerp(v1.set(0.5, 0.6, -0.6), ps); } if (ru > 0) { v1.set(0.3, T * 0.3 + 0.1 * rk * s1, 0.05 + 0.28 * rk * s1); tl.lerp(v1, ru); } if (dz > 0) { v1.set(0.06, T + 0.17, 0.2); tl.lerp(v1, dz * 0.85); }
      if (fl > 0) { tl.x += 0.12 * fl; tl.y += 0.06 * fl; }
      reach(La, P, tl.x, tl.y, tl.z, pole, null, 0.35);
      const hot = Math.max(hb, pb, ru * 0.8), want = act && s < 0 ? 1.4 + 6 * hot * aw : hs > 0 || ps > 0 ? 7 * Math.max(hs, ps) : dz > 0.3 ? (sin(t * 37) > 0.2 ? 0.3 : 2) : 1.2 + 0.4 * br + 3 * hit; b.arm = damp(b.arm, want, 14, dt); glow.emissiveIntensity = b.arm;
    }
    // on to his knees, the iron pulling that shoulder down first; then over on his face
    function die(k) {
      const k1 = seg(k, 0, 0.36), k2 = Math.pow(c01((k - 0.4) / 0.32), 2), bn = k > 0.72 ? 0.045 * Math.exp(-(k - 0.72) * 16) * Math.abs(sin((k - 0.72) * 30)) : 0;
      const phi = 1.5 * k2 - bn, hy = lerp(hy0 - 0.05, 0.53, k1);
      root.rotation.set(phi, 0, -0.1 * k2); root.position.set(0, 0.155 * k2, 0.02);
      hips.position.set(0, hy, 0.02 * k1); hips.rotation.set(0.1 * k1 * (1 - k2), 0.16 * k1, 0.1 * k1 * (1 - k2)); spine.rotation.set(lerp(0.12, 0.46, k1) * (1 - k2), 0.2 * k1 * (1 - k2), 0.3 * k1 * (1 - k2)); head.rotation.set(0.5 * k1 * (1 - k2) - 0.08 * k2, -0.95 * k2, -0.2 * k1 * (1 - k2));
      for (const l of L) { l.hip.rotation.set(-0.12 * k1 * (1 - k2) - (l.s < 0 ? 0 : 0.06) * k2, 0, l.s * (0.09 + (l.s < 0 ? 0 : 0.16) * k2) * k1); l.kn.rotation.set(Math.max(0.1, 1.5 * k1 * (1 - k2) + (l.s < 0 ? 0.05 : 0.14) * k2), 0, 0); l.an.rotation.set(0.95 * k1, l.s * 0.3 * k2, 0); }
      hangAt(J, Ra, 0.66, tr); tr.x -= 0.05; v1.set(-0.42, T + 0.34, 0.06); tr.lerp(v1, sm(c01(k2 * 1.2))); reach(Ra, P, tr.x, tr.y, tr.z, pole.set(-0.8 - k2, -0.1, -1 + k2), null, 0);
      hangAt(J, La, 0.65, tl); tl.x += 0.05; v1.set(0.4, T * 0.12, 0.08); tl.lerp(v1, sm(c01(k2 * 1.2))); reach(La, P, tl.x, tl.y, tl.z, pole.set(0.8 + k2, -0.1, -1 + k2), null, 0.3);
      glow.emissiveIntensity = k < 1 ? 2.5 * (1 - k) * (sin(k * 70) > -0.2 ? 1 : 0.2) : 0;
    }
    const model = {
      J, h: hy0 + P.spY + T + 0.31, r: 0.46, fa: { vy: 0, blood: 0x5a1410 }, nn: b, sag: true, core: { r: 0.22, o: V(0, hy0 + 0.26, 0) },
      hits: [{ n: head, r: 0.125, part: 'head', o: V(0, 0.18, 0.0) }, { n: spine, r: 0.245, part: 'body', o: V(0, T * 0.55, 0.01), mid: true }, { n: hips, r: 0.215, part: 'body', o: V(0, -0.06, 0) }, { n: Ra.el, r: 0.115, part: 'body', o: V(0, -0.14, -0.03) }].concat(L.flatMap((l) => [{ n: l.kn, r: 0.1, part: 'body', o: V(0, -0.12, 0) }])),
      orn: { head, back: spine, backZ: [-0.17, -0.17], backY: T * 0.6 }, mats: [skin, lea, iron, paintM],
      animate(a) { const dt = clock(st, a.t || 0); last = a; b.wd = Math.max(a.wind || 0, (b.wd || 0) - dt * 6); pose(a, dt, b.wd > 0 ? { k: 'pound', w: b.wd, s: -1 } : null); },
      strike(k, q) { layOver(all, q, () => pose(last, 0, { k, w: q.w, s: q.k })); },
      die(e) { die(c01(e.deathT / 1.15)); }, down(k) { if (k > 0.002) die(k); },
    };
    return model;
  };

  // ---------------------------------------------------------------- how they sound (made here of audio.js's pieces)
  const mk = (pos, dur, vol, fn, wet) => { if (G.sfx && G.sfx.make) G.sfx.make(pos, dur, vol, fn, wet); };
  const servo = (k, t, d, f0, f1, g) => { k.tn({ t, type: 'sawtooth', lp: f1 * 3, f0, f1, fd: d, g: g * 0.35, a: d * 0.2, d: d * 0.8 }); k.tn({ t, type: 'triangle', f0: f0 * 2.01, f1: f1 * 2.01, fd: d, g: g * 0.3, a: d * 0.2, d: d * 0.8 }); k.nz({ t, buf: 'pink', f: [['bandpass', f0 * 4, 2, f1 * 4, d]], g: g * 0.4, a: d * 0.2, d: d * 0.7 }); };
  const clank = (k, t, g, f) => { for (const [m, q] of [[1, 1], [2.31, 0.6], [3.87, 0.35], [5.2, 0.2]]) k.tn({ t, type: 'triangle', f0: f * m * k.vr(1, 0.03), f1: f * m * 0.985, g: g * 0.35 * q, a: 0.0008, d: 0.22 / m + 0.05 }); k.nz({ t, f: [['bandpass', f * 6, 1.2]], g: g * 0.7, a: 0.0006, d: 0.03 }); k.nz({ t, buf: 'brown', f: [['lowpass', 420]], g, a: 0.001, d: 0.08 }); };
  const hiss = (k, t, d, g) => k.nz({ t, f: [['bandpass', 5200, 0.8, 2600, d]], g, a: 0.006, d });
  const beep = (k, t, f, d, g) => k.tn({ t, type: 'square', lp: f * 2.4, f0: f, f1: f, g, a: 0.003, d });
  const S = MV.S;
  S.nfRotor = (pos, load) => mk(pos, 0.5, 0.2, (k) => { const f = 118 * (0.92 + 0.16 * (load || 0)) * k.vr(1, 0.02); k.tn({ t: k.t, type: 'sawtooth', lp: 900, f0: f, f1: f * 1.01, g: 0.3, a: 0.13, d: 0.36 }); k.tn({ t: k.t, type: 'sawtooth', lp: 1500, f0: f * 2.03, f1: f * 2.02, g: 0.16, a: 0.13, d: 0.36 }); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 1500, 0.9]], g: 0.5, a: 0.14, d: 0.35 }); });
  S.nfLock = (pos, W) => mk(pos, (W || 1) + 0.1, 0.55, (k) => { const n = 6; for (let i = 0; i < n; i++) beep(k, k.t + W * (0.76 * Math.pow(i / n, 0.75)), 1250, 0.03, 0.22); beep(k, k.t + W * 0.77, 1900, W * 0.2, 0.26); servo(k, k.t, 0.3, 160, 320, 0.4); });
  S.nfShot = (pos) => mk(pos, 0.35, 0.8, (k) => { k.nz({ t: k.t, f: [['highpass', 1200]], g: 0.9, a: 0.0005, d: 0.018 }); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', k.vr(900, 0.12), 0.8, 380, 0.09]], g: 1, a: 0.0008, d: 0.075 }); k.tn({ t: k.t, f0: 190, f1: 70, g: 0.7, a: 0.0008, d: 0.05 }); k.nz({ t: k.t + 0.03, f: [['bandpass', 3100, 5]], g: 0.18, a: 0.001, d: 0.02 }); });
  S.nfAlarm = (pos) => mk(pos, 0.95, 0.6, (k) => { for (let i = 0; i < 3; i++) { beep(k, k.t + i * 0.27, 880, 0.11, 0.24); beep(k, k.t + i * 0.27 + 0.13, 660, 0.11, 0.24); } servo(k, k.t + 0.1, 0.7, 180, 620, 0.5); });
  S.nfDrone = (pos, v) => mk(pos, 0.4, 0.42 * (v || 1), (k) => { const f = k.vr(980, 0.08); beep(k, k.t, f, 0.05, 0.22); beep(k, k.t + 0.08, f * 1.34, 0.08, 0.22); servo(k, k.t, 0.2, 300, 420, 0.25); });
  S.nfFail = (pos) => mk(pos, 0.9, 0.8, (k) => { k.nz({ t: k.t, f: [['highpass', 1500]], g: 0.9, a: 0.0006, d: 0.05 }); servo(k, k.t, 0.55, 640, 90, 1); for (let i = 0; i < 6; i++) k.nz({ t: k.t + 0.03 + i * k.vr(0.06, 0.4), f: [['highpass', 2600]], g: 0.4, a: 0.0006, d: 0.012 }); });
  S.nfCrash = (pos) => mk(pos, 0.8, 0.9, (k) => { clank(k, k.t, 0.9, 310); clank(k, k.t + 0.09, 0.45, 470); for (let i = 0; i < 6; i++) k.nz({ t: k.t + 0.08 + i * 0.06 * Math.random(), f: [['bandpass', k.vr(2700, 0.4), 6]], g: 0.35, a: 0.0008, d: 0.03 }); });
  S.nfArmUp = (pos, W) => mk(pos, (W || 0.7) + 0.1, 0.75, (k) => { servo(k, k.t, W * 0.7, 70, 210, 0.9); hiss(k, k.t + 0.02, 0.16, 0.5); clank(k, k.t + W * 0.7, 0.4, 260); k.tn({ t: k.t + W * 0.2, type: 'sawtooth', lp: 800, f0: 60, f1: 150, fd: W * 0.8, g: 0.22, a: W * 0.5, d: W * 0.3 }); });
  S.nfPunch = (pos) => mk(pos, 0.6, 1, (k) => { hiss(k, k.t, 0.22, 0.8); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 420, 1, 1800, 0.1]], g: 1, a: 0.03, d: 0.13 }); clank(k, k.t + 0.08, 0.8, 150); k.tn({ t: k.t + 0.05, f0: 110, f1: 44, g: 0.8, a: 0.002, d: 0.13 }); });
  S.nfPound = (pos) => mk(pos, 1, 1, (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 300]], g: 1, a: 0.001, d: 0.34 }); k.tn({ t: k.t, f0: 92, f1: 34, g: 1, a: 0.001, d: 0.3 }); clank(k, k.t, 0.9, 120); for (let i = 0; i < 9; i++) k.nz({ t: k.t + 0.05 + 0.4 * Math.pow(Math.random(), 1.5), buf: 'pink', f: [['bandpass', k.vr(1300, 0.4), 2]], g: 0.35, a: 0.001, d: 0.04 }); hiss(k, k.t + 0.2, 0.4, 0.35); });
  S.nfBash = (pos) => mk(pos, 0.7, 1, (k) => { clank(k, k.t, 1, 135); clank(k, k.t + 0.03, 0.6, 205); k.tn({ t: k.t, f0: 100, f1: 40, g: 0.9, a: 0.001, d: 0.2 }); hiss(k, k.t + 0.25, 0.4, 0.4); });
  S.nfStep = (pos, v) => mk(pos, 0.18, 0.4 * (v || 1), (k) => { k.nz({ t: k.t, buf: 'brown', f: [['lowpass', 380]], g: 1, a: 0.002, d: 0.08 }); k.nz({ t: k.t + 0.012, buf: 'pink', f: [['bandpass', k.vr(1700, 0.2), 1.4]], g: 0.2, a: 0.002, d: 0.035 }); });
  S.nfGuard = (pos) => mk(pos, 0.4, 0.4, (k) => { servo(k, k.t, 0.24, 90, 190, 0.7); clank(k, k.t + 0.24, 0.35, 280); });
  if (G.sfx && G.sfx.monster) {
    const mon0 = G.sfx.monster, die0 = G.sfx.monsterDie;
    G.sfx.monster = function (pos, kind, pitch, vol) { if (kind === 'drone') return S.nfDrone(pos, vol || 1); if (kind === 'bouncer') return mon0.call(this, pos, 'groan', (pitch || 1) * 0.78, vol); return mon0.apply(this, arguments); };
    G.sfx.monsterDie = function (pos, kind, ...a) { if (kind === 'drone') return; if (kind === 'bouncer') return die0.call(this, pos, 'groan', ...a); return die0.apply(this, arguments); };   // (the drone is heard going down, DFX below)
  }

  // ---------------------------------------------------------------- their blows
  const WARN = 0xff6040, lvl = (toT, h) => Math.abs(toT.y) < h, dirTo = (toT) => H.flat(toT.x, toT.z), along = (t, p, f) => (t.x - p.x) * f.x + (t.z - p.z) * f.z, off = (t, p, f) => Math.abs((t.x - p.x) * f.z - (t.z - p.z) * f.x);
  const lane = (A, p, f, L, w, dur) => { let y = p.y; for (let s = 1; s <= L; s += 1) { const h = H.floor(p.x + f.x * s, p.y + 0.5, p.z + f.z * s); if (h != null && h > y) y = Math.min(h, p.y + 0.4); } const a = V(p.x, y, p.z); return H.lane(A, a, a.clone().addScaledVector(f, L), w, dur, WARN); };
  // ---- the drone. Where its gun is laid is said to every screen (tell): the line of its sight is drawn from the muzzle there by each
  const muzzle = (e, i) => H.at(e.model.J.gun, (i & 1 ? 1 : -1) * 0.034, -0.028, 0.38), nearest = (p) => { let b = null, n = 3; for (const o of E.list) if (o.alive && o.def.nn === 'drone') { const d = o.pos.distanceTo(p); if (d < n) { n = d; b = o; } } return b; };
  const lay = (e, p) => { const b = e.model.nn; (b.aim || (b.aim = V())).copy(p); b.aimT = G.game.time; };
  MV.V.nfAim = (at, p) => { const e = nearest(at); if (e) lay(e, p); };
  const aimAt = (e, A, p) => { lay(e, p); if (!(A.tell > G.game.time)) { A.tell = G.game.time + 0.1; MV.tell('nfAim', e.pos.clone(), p.clone()); } };
  const BU = { wind: 1.1, lock: 0.27, gap: 0.09, n: 4, v: 34, k: 0.55 }, SW = { wind: 1.0, T: 0.62, L: 9, hw: 0.7, k: 1.6, n: 12 };
  MV.shotShape('nfround', () => { const g = new THREE.CylinderGeometry(0.012, 0.02, 0.5, 6); g.rotateX(PI / 2); g.translate(0, 0, -0.2); return [{ g, m: 'lamp' }]; });
  MV.V.nfShot = (p, f) => { FX().flash(p, 0xffc890, 14, 0.05, 6); FX().add.spawn(p.x + f.x * 0.06, p.y + f.y * 0.06, p.z + f.z * 0.06, f.x * 2, f.y * 2, f.z * 2, 0.05, 0.24, 0.1, 1, 0.72, 0.36, 1, 0, 0); FX().smoke(p, 1, 0.07, 0x7a7a7a, 0.3, 0.4); };
  const burst = {
    id: 'burst', k: 'n',
    can: (e, t, toT, d) => (d > 2.5 && d < 20 ? BU.wind : null),
    begin(e, A, t) { A.aim = t.eye.clone(); A.i = 0; MV.sound('nfLock', e.centerPos(), BU.wind); aimAt(e, A, A.aim); },
    update(e, A, dt, tgt) {
      if (A.t < A.wind - BU.lock) { A.aim.copy(tgt.eye); if (MV.aloft(tgt)) { const n = G.Air.lead(BU.lock + tgt.eye.distanceTo(e.pos) / BU.v, 0.85, tgt); A.aim.x = n.x; A.aim.z = n.z; } } else A.lockYaw = true;
      aimAt(e, A, A.aim); if (!A.on) return MV.STAND;
      while (A.i < BU.n && A.s >= A.i * BU.gap) { const p = muzzle(e, A.i), f = A.aim.clone().sub(p).normalize(); f.x += R(-0.012, 0.012); f.y += R(-0.008, 0.008); f.z += R(-0.012, 0.012); f.normalize(); H.shoot(e, 'nfround', p, f, BU.v, { dmg: e.dmg * BU.k, radius: 0.09, life: 1.1 }); MV.show('nfShot', p, f); MV.sound('nfShot', p); A.i++; }
      if (A.s > BU.n * BU.gap + 0.35) MV.end(e);
      return MV.STAND;
    },
    pose(e, J, q) { const s = q.k, kick = q.ph && s < BU.n * BU.gap ? Math.exp(-(s % BU.gap) * 30) : 0; q.add(J.body.rotation, 'x', -0.1 * kick); q.add(J.body.position, 'z', -0.045 * kick); q.add(J.gun.position, 'z', -0.03 * kick); if (!q.ph) q.add(J.body.position, 'y', 0.05 * MV.ease(q.w)); },
    fx(e, q) { const b = e.model.nn; if (!b.aim || q.ph && q.k > BU.n * BU.gap) return; sight(e, b, q.ph || q.w > 1 - BU.lock / BU.wind ? 1 : 0.35 + 0.3 * q.w); },
  };
  // the red line: from the lamp between its barrels to whatever it falls on
  function sight(e, b, k) { const p = H.at(e.model.J.gun, 0, -0.018, 0.17), f = b.aim.clone().sub(p), n = f.length() || 1; f.divideScalar(n); const r = G.world.raycast(p, f, 26), end = p.clone().addScaledVector(f, Math.min(r ? r.t : 26, n + 0.0 + (r ? 26 : 0))); b.ray = G.vfx.hold(b.ray, 0xff2410, 0xffb0a0); b.ray.set(p, end, 0.006 + 0.009 * k); FX().add.spawn(end.x, end.y, end.z, 0, 0, 0, 0.05, 0.05 + 0.08 * k, 0.05, 1, 0.16, 0.08, 0.9, 0, 0); }
  const front = (A, s) => A.p.clone().addScaledVector(A.f, A.L * c01(s / SW.T));
  MV.V.nfRake = (p, q) => { FX().tracer(p, q, 0xffb060, 0.03, 0.05, true); MV.V.nfShot(p, q.clone().sub(p).normalize()); FX().sparks(q, UP, 5, 0xffc890, 4.5); FX().dust(q, UP, 0x6a6a70, 3); FX().decal(V(q.x, q.y + 0.01, q.z), UP, 'hole', 0.14, true); };
  const strafe = {
    id: 'strafe', k: 'b', lockYaw: true,
    can(e, t, toT, d) { if (d < 4 || d > 15 || toT.y > 0.5) return null; const p = H.onFloor(t.pos); return Math.abs(t.pos.y - p.y) < 1.6 ? SW.wind : null; },
    begin(e, A, t, toT, d) {
      A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); const c = H.onFloor(t.pos), n = H.run(c, A.f.clone().negate(), Math.min(SW.L * 0.55, d - 1)), m = H.run(c, A.f, SW.L - n);
      A.p = c.addScaledVector(A.f, -n); A.L = Math.max(1, n + m); A.i = 0; lane(A, A.p, A.f, A.L, SW.hw * 2, A.wind + 0.1); MV.sound('nfAlarm', e.centerPos()); aimAt(e, A, A.p);
    },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; const q = front(A, A.on ? A.s : 0); aimAt(e, A, q); if (!A.on) return MV.STAND;
      while (A.i < SW.n && A.s >= A.i / SW.n * SW.T) { const c = front(A, A.i / SW.n * SW.T), y = H.floor(c.x, c.y, c.z), p = muzzle(e, A.i), to = V(c.x + R(-0.3, 0.3), (y == null ? c.y : y) + 0.02, c.z + R(-0.3, 0.3)), d = to.clone().sub(p), n = d.length(), r = G.world.raycast(p, d.divideScalar(n), n); if (r && r.t < n - 0.1) to.copy(p).addScaledVector(d, r.t); MV.show('nfRake', p, to); MV.sound('nfShot', p); A.i++; }
      if (A.s < SW.T + 0.06) {
        const u1 = A.L * c01(A.s / SW.T) + 0.25, u0 = (A.u === undefined ? -0.3 : A.u) - 0.45; A.u = u1; const g = muzzle(e, 0);
        MV.each(tgt, (t) => { const u = along(t.pos, A.p, A.f), y = t.pos.y - A.p.y; if (u < u0 || u > u1 || off(t.pos, A.p, A.f) > SW.hw + 0.22 || y > 1.9 || y < -1.3 || !H.sees(g, V(t.pos.x, t.pos.y + 0.9, t.pos.z)) || !MV.once(A, t)) return; H.hit(e, t, SW.k, { src: 'ranged', from: e.pos, shake: 0.35 }); });
      }
      if (A.s > SW.T + 0.4) MV.end(e);
      return MV.STAND;
    },
    pose(e, J, q) { const k = q.ph ? 1 - MV.ease((q.k - SW.T) / 0.35) : MV.ease(q.w * 2), kick = q.ph && q.k < SW.T ? 0.03 * sin(q.gt * 95) : 0; q.add(J.body.rotation, 'x', (0.24 + kick) * k); q.add(J.body.position, 'y', 0.08 * k); q.add(J.gun.rotation, 'x', -0.24 * k); q.add(J.gun.position, 'z', -0.02 * Math.abs(kick) * 30 * k); },
    fx(e, q) { const m = e.model, b = m.nn; if (q.ph && q.k > SW.T) return; m.lamps.red.emissiveIntensity = sin(q.gt * 24) > 0 ? 6 : 0.4; m.lamps.blue.emissiveIntensity = sin(q.gt * 24) > 0 ? 0.4 : 7; if (b.aim && !q.ph) sight(e, b, 0.4); },
  };
  MV.set('ff_drone', [burst, strafe]);

  // ---- the doorman
  const act = (id) => (e, J, q) => { if (e.model.strike) e.model.strike(id, q); };
  const HA = { wind: 0.72, L: 2.5, hw: 0.6, step: 1.3 }, PO = { wind: 0.95, r: 3.0, at: 0.78 }, RU = { wind: 0.8, v: 11, L: 8, hw: 0.7 };
  MV.V.nfPunch = (p, f) => { FX().smoke(p, 3, 0.16, 0xc8c8cc, 0.8, 0.5); FX().sparks(p, f, 7, 0xffb070, 6); };
  const hammer = {
    id: 'hammer', k: 'n', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < HA.L + 0.1 && lvl(toT, 1.5) ? HA.wind : null),
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); lane(A, A.p, A.f, HA.L, HA.hw * 2, A.wind + 0.04); MV.sound('nfArmUp', e.centerPos(), A.wind); G.sfx.monster(e.pos, e.def.sound, e.def.pitch, 0.6); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone) { A.gone = true; const p = V(A.p.x + A.f.x * 1.9, A.p.y + 1.25, A.p.z + A.f.z * 1.9); MV.sound('nfPunch', p); MV.show('nfPunch', p, A.f.clone()); }
      if (A.s > 0.05 && A.s < 0.2) MV.each(tgt, (t) => { const u = along(t.pos, A.p, A.f), y = t.pos.y - A.p.y; if (u > -0.1 && u < HA.L + 0.25 && off(t.pos, A.p, A.f) < HA.hw + 0.22 && y > -1.2 && y < 1.6 && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1.25, { src: 'melee', dir: A.f, knock: 10, up: 2.5, shake: 0.55 }); });
      if (A.s > 0.95) MV.end(e);
      if (A.s < 0.12 && Math.hypot(tgt.pos.x - e.pos.x, tgt.pos.z - e.pos.z) > e.radius + 0.7) return { x: A.f.x, z: A.f.z, speed: HA.step / 0.12 };
      return MV.STAND;
    },
    pose: act('hammer'),
  };
  MV.V.nfPound = (c, r) => { FX().ring(c, r, 0xb8a894, 0.32); FX().decal(V(c.x, c.y + 0.01, c.z), UP, 'crack', 2.4, true); FX().dust(c, UP, 0x7a7a80, 10); FX().sparks(V(c.x, c.y + 0.08, c.z), UP, 14, 0xffb070, 7); FX().debris(V(c.x, c.y + 0.1, c.z), G.world.mats.rock || G.world.mats.iron, 8, 0.1, 5); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, d = r * 0.72; FX().dust(V(c.x + cos(a) * d, c.y + 0.04, c.z + sin(a) * d), UP, 0x7a7a80, 1); } if (G.player.pos.distanceTo(c) < 12) MV.shake(0.22); };
  const pound = {
    id: 'pound', k: 'b', melee: true, lockYaw: true,
    can: (e, t, toT, d) => (d < 3.4 && lvl(toT, 1.4) ? PO.wind : null),
    begin(e, A, t, toT) { A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); const p = H.onFloor(e.pos), n = H.reach(p, A.f, PO.at + 0.2, 0.5) - 0.2; A.c = H.onFloor(p.addScaledVector(A.f, Math.max(0, Math.min(PO.at * (e.model.scale || 1), n)))); H.ring(A, A.c, PO.r, A.wind + 0.08, WARN); MV.sound('nfArmUp', e.centerPos(), A.wind); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 0.9, 0.8); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (!A.gone && A.s >= 0.08) { A.gone = true; MV.show('nfPound', A.c.clone(), PO.r); MV.sound('nfPound', A.c.clone()); MV.each(tgt, (t) => { const y = H.floor(t.pos.x, t.pos.y, t.pos.z); if (H.inRing(t, A.c, PO.r, 1.4) && !H.over(t, y == null ? A.c.y : y) && E.openAt(A.c, t) && MV.once(A, t)) H.hit(e, t, 1.1, { src: 'aoe', from: A.c, knock: 4, up: 5, shake: 0.55 }); }); }
      if (A.s > 1.15) MV.end(e);
      return MV.STAND;
    },
    pose: act('pound'),
  };
  // run into a wall: his head rings, and the arm hangs for as long as it does
  MV.B.nfdaze = { T: DAZE, speed: 0.05, fx(e, dt) { if (Math.random() < dt * 16) { const p = H.at(e.model.J.arms[0].el, R(-0.05, 0.05), R(-0.25, 0), -0.05); FX().sparks(p, UP, 2, 0xffc080, 3); } } };
  MV.V.nfBash = (p, f, wall) => { const n = f.clone().negate(); FX().sparks(p, n, wall ? 20 : 10, 0xffc080, 7); if (wall) { FX().dust(p, n, 0x8a8a90, 9); FX().debris(p, G.world.mats.rock || G.world.mats.iron, 6, 0.09, 4); if (G.player.pos.distanceTo(p) < 12) MV.shake(0.2); } };
  const rush = {
    id: 'rush', k: 'b', melee: true, lockYaw: true,
    can(e, t, toT, d) { if (d < 3.6 || d > 8.8 || !lvl(toT, 1.1)) return null; return H.run(H.onFloor(e.pos), dirTo(toT), d) > d - 0.8 ? RU.wind : null; },
    begin(e, A, t, toT) { A.p = H.onFloor(e.pos); A.f = dirTo(toT); A.yaw = Math.atan2(A.f.x, A.f.z); A.L = Math.max(1, H.run(A.p, A.f, RU.L)); lane(A, A.p, A.f, A.L + 0.6, RU.hw * 2, A.wind + 0.2); MV.sound('nfArmUp', e.centerPos(), A.wind); G.sfx.monster(e.pos, e.def.sound, e.def.pitch * 0.85, 1); },
    update(e, A, dt, tgt) {
      e.yaw = A.yaw; if (!A.on) return MV.STAND;
      if (A.end === undefined) {
        const u0 = along(e.pos, A.p, A.f), slow = dt > 0 && A.u !== undefined && A.s > 0.12 && (u0 - A.u) / dt < RU.v * 0.15; A.u = u0; let hit = false;
        MV.each(tgt, (t) => { const u = along(t.pos, e.pos, A.f), y = t.pos.y - e.pos.y; if (u > -0.35 && u < e.radius + 0.85 && off(t.pos, e.pos, A.f) < RU.hw + 0.2 && y > -1.2 && y < 1.7 && E.reaches(e, t) && MV.once(A, t)) { hit = true; H.hit(e, t, 1.3, { src: 'melee', dir: A.f, knock: 12, up: 3.5, shake: 0.6 }); } });
        if (hit || slow || u0 >= A.L - 0.05) {
          A.end = A.s; const p = V(e.pos.x + A.f.x * 0.75, e.pos.y + 1.2, e.pos.z + A.f.z * 0.75), wall = !hit && H.reach(H.onFloor(e.pos), A.f, 1.5, 1.1) < 1.45;
          if (hit || wall) { MV.show('nfBash', p, A.f.clone(), wall); MV.sound('nfBash', p); }
          if (wall) MV.buff(e, 'nfdaze'); A.rest = wall ? DAZE + 0.1 : 0.5;
        } else return { x: A.f.x, z: A.f.z, speed: Math.min(RU.v, Math.max(0.5, (A.L - u0) / Math.max(dt, 1e-3))) };
      }
      if (A.s > A.end + A.rest) MV.end(e);
      return MV.STAND;
    },
    pose: act('rush'),
    fx(e, q) { if (q.ph && e.model.nn.v > 4 && Math.random() < q.dt * 26) FX().dust(V(e.pos.x + R(-0.2, 0.2), e.pos.y + 0.05, e.pos.z + R(-0.2, 0.2)), UP, 0x7a7a80, 1); },
  };
  MV.set('ff_bouncer', [hammer, pound, rush]);
  // airslab: at one who stays up in the air (foemoves_air.js): the iron hand breaks a slab out of the floor, and it goes up after them
  const SB = { W: 1.05, r: 0.28 };
  (MV.AIRLATE = MV.AIRLATE || []).push((X) => {
    let sg = null; const geo = () => { if (!sg) { sg = new THREE.CylinderGeometry(0.5, 0.56, 0.24, 7, 1); const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.2 * sin(a * 3 + 1) + 0.1 * sin(a * 5), h = p.getY(i) < 0 ? 0.06 * sin(a * 4 + p.getX(i) * 9) : 0; p.setXYZ(i, p.getX(i) * k, p.getY(i) + h, p.getZ(i) * k * 0.86); } sg = sg.toNonIndexed(); sg.computeVertexNormals(); } return sg; };
    const slab = () => X.lump(geo(), G.world.mats.rock, 1), gone = (p, n) => { FX().debris(p, G.world.mats.rock, n, 0.16, 4.4); FX().dust(p, UP, 0x8a8a90, n); };
    X.THROW.slab = { make: slab, fly(o, p, v, dt) { const m = o.g.children[0]; o.g.rotation.y = Math.atan2(v.x, v.z); m.rotation.x += dt * 7; m.rotation.z += dt * 1.3; if (Math.random() < dt * 26) FX().dust(p, UP, 0x8a8a90, 1); }, end(p) { gone(p, 9); if (S.rockBreak) S.rockBreak(p, 0.7); } };
    MV.WARM.push(() => new THREE.Mesh(geo(), G.world.mats.rock));
    X.reg('ff_bouncer', X.thrower({
      id: 'airslab', kind: 'slab', plain: true, W: SB.W, v: 9, r: SB.r, g: 8, all: 2.05, k: 1, from: (e, y) => V(e.pos.x + sin(y) * 0.3, e.pos.y + 2.5 * (e.model.scale || 1), e.pos.z + cos(y) * 0.3),
      begin: (e, A) => MV.sound('nfArmUp', e.centerPos(), A.wind), sent: (e, A, a) => MV.sound('nfPunch', a),
      pose: act('heave'),
      fx(e, q) {
        const J = e.model.J, w = q.w; if (q.ph) return;
        if (w > 0.24) { const g = MV.on(e, 'nfslab', J.arms[0].hand, (o) => o.add(slab())); g.position.set(0, -0.2, 0.02); g.rotation.set(0.15, 0.6, 0); }
        if (w >= 0.24 && w - q.dt / q.W < 0.24) { const c = H.at(J.arms[0].hand, 0, -0.1, 0); c.y = e.pos.y + 0.02; FX().decal(c, UP, 'crack', 1.3, true); gone(c, 7); FX().sparks(c, UP, 8, 0xffb070, 5); if (S.nfPound) S.nfPound(c); }
      },
    }));
  });
  MV.CLOSE.ff_bouncer = [(e) => e.radius + 1.05, 99];

  // ---------------------------------------------------------------- each frame, on every screen
  const _w = V(), camD = (p) => p.distanceTo(G.camera.position), EP = E.Enemy.prototype;
  // whether the arm is up: only then is his front iron (combat.js reads frontArmor). Down while he strikes and for a moment after, while he
  // is stunned, and while his head rings; up in the charge
  const openDef = (d) => d._nfOpen || (Object.defineProperty(d, '_nfOpen', { value: Object.assign({}, d, { frontArmor: 0 }), configurable: true }), Object.defineProperty(d._nfOpen, '_nfShut', { value: d, configurable: true }), d._nfOpen);
  const TICK = {
    drone(e, b, dt, near) {
      const p = b.aim && G.game.time - (b.aimT || -9) < 0.4 ? b.aim : null, g = e.model.J.gun; let want = -0.35;
      if (p) { g.getWorldPosition(_w); want = Math.atan2(p.y - _w.y, Math.max(0.3, Math.hypot(p.x - _w.x, p.z - _w.z))); } else if (e.hasLOS) want = -0.25;
      b.gp = damp(b.gp, cl(want, -1.35, 0.6), 16, dt);
      if (near && !((b.hum || 0) > G.game.time)) { b.hum = G.game.time + 0.36; S.nfRotor(e.pos.clone(), c01(b.v / 7)); }
      const hurt = e.maxHp > 0 ? 1 - e.hp / e.maxHp : 0; if (hurt > 0.5 && Math.random() < dt * 9 * hurt) { e.model.J.body.localToWorld(_w.set(R(-0.1, 0.1), 0.08, R(-0.2, 0.1))); FX().smoke(_w, 1, 0.12, 0x2a2826, 0.7, 0.9); if (Math.random() < 0.25) FX().sparks(_w, UP, 3, 0xffd0a0, 3); }
    },
    bouncer(e, b, dt, near) {
      const s = e._mv, L = MV.T.ff_bouncer, id = s && s.i ? L[s.i - 1].id : null, S0 = e.st, daze = MV.has(e, 'nfdaze'), out = S0.stun > 0 || S0.frozen > 0 || (s && s.ph === 2 && s.i);
      const low = daze || out || id === 'hammer' || id === 'pound' || e.wind > 0 && !id; if (low) b.rest = 0.3; else b.rest = Math.max(0, (b.rest || 0) - dt);
      const g0 = b.g; b.g = damp(b.g, low || b.rest > 0 ? 0 : 1, low ? 16 : 8, dt); b.dz = damp(b.dz || 0, daze || S0.stun > 0 && !(S0.frozen > 0) ? 1 : 0, 9, dt); b.hit = damp(b.hit, 0, 9, dt);
      const up = b.g > 0.6, d = e.def; if (up && d._nfShut) e.def = d._nfShut; else if (!up && !d._nfShut && d.frontArmor) e.def = openDef(d);
      if (near && g0 <= 0.3 && b.g > 0.3) S.nfGuard(e.centerPos());
      const st = Math.floor(b.ph / PI + 0.35); if (st !== b.st0) { if (b.st0 !== undefined && near && b.v > 0.7) S.nfStep(e.pos.clone(), b.v > 6 ? 1.4 : 0.9); b.st0 = st; }
    },
  };
  const DFX = {
    drone(e, T0, T, dt) {
      const J = e.model.J, at = (x, y, z) => J.body.localToWorld(V(x, y, z)), far = camD(e.pos) > 45; if (far) return;
      if (T0 < 0.03 && T >= 0) { const p = at(FAN[0][0], 0.05, FAN[0][2]); FX().flash(p, 0xffc890, 16, 0.1, 7); FX().sparks(p, null, 16, 0xffd0a0, 6); FX().debris(p, G.world.mats.iron, 4, 0.06, 4); S.nfFail(p); }
      if (T < 1.5 && Math.random() < dt * 22 * (1 - T / 1.6)) { const p = at(R(-0.2, 0.2), 0.08, R(-0.25, 0.1)); FX().smoke(p, 1, 0.16, 0x201e1c, 0.9, 1.0); if (Math.random() < 0.4) FX().sparks(p, UP, 3, 0xffd0a0, 4); }
      if (!e._nfDown && T >= 0.5 && !(e._bodyFl > -50 && e.pos.y > e._bodyFl + 0.05)) { e._nfDown = true; const p = V(e.pos.x, e.pos.y - 0.2, e.pos.z); S.nfCrash(p); FX().sparks(p, UP, 12, 0xffd0a0, 5); FX().dust(p, UP, 0x6a6a70, 6); FX().debris(p, G.world.mats.iron, 5, 0.07, 3.5); }
    },
    bouncer(e, T0, T) {
      const hit = (t) => T0 < t && T >= t, p = V(e.pos.x + sin(e.yaw) * 0.9, e.pos.y + 0.06, e.pos.z + cos(e.yaw) * 0.9);
      if (hit(0.4)) { S.nfStep(e.pos.clone(), 1.8); FX().dust(V(e.pos.x, e.pos.y + 0.05, e.pos.z), UP, 0x6a6a70, 3); }
      if (hit(0.83)) { S.nfBash(p); FX().dust(p, UP, 0x6a6a70, 7); FX().sparks(H.at(e.model.J.arms[0].el, 0, -0.15, 0), UP, 10, 0xffb070, 4); }
    },
  };
  const an0 = EP.animate, ud0 = EP.updateDeath, sk0 = EP.struck, die1 = EP.die;
  EP.animate = function (dt) { const m = this.model, b = m && m.nn; if (b) { feed(this, b, dt); if (this.alive && !this.dying) TICK[this.def.nn](this, b, dt, this.state !== 'spawn' && dt > 0 && camD(this.pos) < 24); } return an0.call(this, dt); };
  EP.updateDeath = function (dt) { const T0 = this.deathT, r = ud0.call(this, dt), f = this.model && this.model.nn && DFX[this.def.nn]; if (f && !this.removed) f(this, T0, this.deathT, dt); return r; };
  EP.struck = function (info, dealt) { const b = this.model && this.model.nn; if (b && dealt > 0) b.hit = Math.min(1, b.hit + 0.6); return sk0 ? sk0.apply(this, arguments) : undefined; };
  EP.die = function () { const d = this.def; if (d && d._nfShut) this.def = d._nfShut; return die1.apply(this, arguments); };
})();
