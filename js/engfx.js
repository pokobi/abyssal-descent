'use strict';
// 技師: what its machines look and sound like, and the arms that set them down (js/engineer.js decides everything; this only draws and sounds
// what it is told, on every page alike). Each machine is built of parts melted together by the surface they are of, once, and hung on the few
// joints that move: m.fx. A machine's own numbers are read from it each frame: m.ay / m.ap where its gun looks, m.kick, m.spin, m.step, m.rel,
// m.sT, m.pull, m.up, m.hp.
(function () {
  const EF = (G.EngFx = {});
  const U = G.U, X = G.GFX, Ge = X.Geo, CA = G.CastAnim, CH = G.CastHold, SC = () => G.SkillCast, V3 = THREE.Vector3, TAU = Math.PI * 2;
  const V = (x, y, z) => new V3(x || 0, y || 0, z || 0), rs = (a) => (Math.random() * 2 - 1) * a, c01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), sm = (a, b, x) => { const t = c01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const EN = () => G.Engineer, FX = () => G.fx, now = () => G.game.time;
  const ARC = 0xbcd4ff, WARM = 0xffb468;

  // ================================================================ surfaces
  let M = null;
  function mats() {
    if (M) return M;
    const it = (n) => (X.itemTex ? X.itemTex(n) : null), st = (n) => (X.tex ? X.tex(n) : null), mk = (o, t, orm) => Object.assign(new THREE.MeshStandardMaterial(Object.assign(o, t ? { map: t.map, normalMap: t.normalMap } : {}, t && orm && t.orm ? { roughnessMap: t.orm, metalnessMap: t.orm, roughness: 1, metalness: 1 } : {})), { envMapIntensity: 1.5 });
    const ci = it('castIron'), pw = it('paintWorn'), sl = st('steel'), lt = st('leather');
    M = { iron: mk({ color: 0x77736c, roughness: 0.6, metalness: 0.6 }, ci), paint: mk({ color: 0xa86a26 }, pw, true), foe: mk({ color: 0x8e2a1e }, pw, true), steel: mk({ color: 0xa4a9ac, roughness: 0.38, metalness: 0.9 }, sl), dark: mk({ color: 0x33353a, roughness: 0.55, metalness: 0.7 }, sl),
      brass: mk({ color: 0xb08a44, roughness: 0.4, metalness: 0.92 }, sl), copper: mk({ color: 0x8f5636, roughness: 0.42, metalness: 0.92 }, sl), rubber: mk({ color: 0x1a1a1c, roughness: 0.82, metalness: 0 }, lt), clay: mk({ color: 0xcfc4ae, roughness: 0.32, metalness: 0 }),
      dial: mk({ color: 0xc8c0aa, roughness: 0.4, metalness: 0 }) };
    M.lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.62, 0.14) }); M.red = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 0.1, 0.05) }); M.blue = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.8, 1.7) });
    M.lens = mk({ color: 0x0b1418, roughness: 0.08, metalness: 0.2, emissive: 0x3a1204, emissiveIntensity: 1.2 });
    for (const k in M) M[k].userData.shared = true;
    return M;
  }

  // ================================================================ shapes (a part: { surface: [shapes] })
  const rb = (w, h, d, at, rot, r) => Ge.xf(X.makeRbox(w, h, d, r === undefined ? Math.min(w, h, d) * 0.16 : r, 1), at, rot), rod = Ge.rod;
  const la = (pts, at, rot, n) => Ge.xf(Ge.lathe(pts, n || 20), at, rot), tor = (R, r, at, rot, n) => Ge.xf(new THREE.TorusGeometry(R, r, 7, n || 26), at, rot), FLAT = [Math.PI / 2, 0, 0];
  const cyl = (r, y0, y1, at, n) => la([[0.0004, y0], [r * 0.93, y0], [r, y0 + r * 0.07], [r, y1 - r * 0.07], [r * 0.93, y1], [0.0004, y1]], at, null, n);
  const bolt = (x, y, z, r, rot) => Ge.xf(new THREE.CylinderGeometry(r || 0.014, r || 0.014, 0.014, 6), [x, y, z], rot);
  const round = (n, fn, a0) => { const L = []; for (let i = 0; i < n; i++) { const a = (a0 || 0) + i / n * TAU, q = fn(Math.cos(a), Math.sin(a), a, i); if (Array.isArray(q)) L.push(...q); else L.push(q); } return L; };
  const curve = (pts, r, n, k) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], p[2]))), n || 14, r, k || 6);
  // a winding of wire about y
  const coil = (R, r, y0, y1, turns, at, rot) => { const p = [], n = Math.round(turns * 10); for (let i = 0; i <= n; i++) { const a = i / 10 * TAU, y = y0 + (y1 - y0) * i / n; p.push(V(Math.cos(a) * R, y, Math.sin(a) * R)); } return Ge.xf(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), n * 1, r, 5), at, rot); };
  const PARTS = {
    // ---- 銃座
    gunBase: () => ({
      iron: [la([[0.0004, 0.4], [0.13, 0.4], [0.16, 0.43], [0.16, 0.5], [0.12, 0.54], [0.085, 0.58], [0.08, 0.8], [0.1, 0.84], [0.1, 0.9], [0.0004, 0.9]], null, null, 24), ...round(4, (c, s, a) => rb(0.13, 0.1, 0.1, [c * 0.17, 0.46, s * 0.17], [0, -a, 0]), Math.PI / 4)],
      paint: [rb(0.24, 0.24, 0.13, [0, 0.67, 0.12], null, 0.02), rb(0.2, 0.05, 0.15, [0, 0.81, 0.125], null, 0.015)],
      brass: [tor(0.083, 0.011, [0, 0.6, 0], FLAT), tor(0.083, 0.009, [0, 0.78, 0], FLAT), tor(0.162, 0.01, [0, 0.465, 0], FLAT, 32)],
      dark: [...[0, 1, 2, 3].map((i) => rb(0.16, 0.012, 0.01, [0, 0.61 + i * 0.03, 0.186])), ...round(8, (c, s) => bolt(c * 0.135, 0.502, s * 0.135, 0.012))],
      rubber: [curve([[0.1, 0.62, 0.15], [0.2, 0.6, 0.12], [0.19, 0.78, 0.04], [0.09, 0.88, 0.02]], 0.016), curve([[-0.1, 0.7, 0.16], [-0.19, 0.72, 0.1], [-0.16, 0.84, 0.03], [-0.08, 0.9, 0.0]], 0.013)],
    }),
    legs: () => { const o = { iron: [], steel: [], brass: [], rubber: [] };
      round(4, (c, s, a) => {
        o.iron.push(rod([c * 0.2, 0.47, s * 0.2], [c * 0.4, 0.3, s * 0.4], 0.034, 8, 0.028), rod([c * 0.4, 0.3, s * 0.4], [c * 0.5, 0.05, s * 0.5], 0.028, 8, 0.022), la([[0.0004, 0], [0.085, 0], [0.09, 0.012], [0.06, 0.03], [0.03, 0.05], [0.0004, 0.06]], [c * 0.5, 0, s * 0.5], null, 14));
        o.steel.push(rod([c * 0.17, 0.41, s * 0.17], [c * 0.42, 0.2, s * 0.42], 0.011, 8), Ge.xf(new THREE.SphereGeometry(0.042, 12, 8), [c * 0.4, 0.3, s * 0.4]));
        o.brass.push(rod([c * 0.17, 0.41, s * 0.17], [c * 0.29, 0.31, s * 0.29], 0.02, 10)); o.rubber.push(cyl(0.088, 0, 0.012, [c * 0.5, 0.001, s * 0.5], 14)); return [];
      }, Math.PI / 4); return o; },
    legA: () => ({ iron: [rod([0, 0, 0], [0, 0.3, 0], 0.034, 8, 0.026)], brass: [tor(0.034, 0.008, [0, 0.05, 0], FLAT, 14)], steel: [Ge.xf(new THREE.SphereGeometry(0.042, 12, 8), [0, 0.3, 0])] }),
    legB: () => ({ iron: [rod([0, 0, 0], [0, 0.32, 0], 0.028, 8, 0.02), rb(0.04, 0.12, 0.05, [0, 0.12, 0])], steel: [rod([0.026, 0.02, 0], [0.02, 0.24, 0], 0.009, 7)] }),
    foot: () => ({ iron: [la([[0.0004, 0], [0.08, 0], [0.088, 0.014], [0.055, 0.034], [0.03, 0.055], [0.0004, 0.06]], null, null, 14)], rubber: [cyl(0.083, -0.004, 0.01, null, 14)] }),
    // (the head: its pivot 1.2 up, so -0.22 is where it sits on the column)
    gunHead: () => ({
      iron: [la([[0.0004, -0.3], [0.13, -0.3], [0.15, -0.28], [0.15, -0.24], [0.11, -0.22], [0.0004, -0.22]], null, null, 26), rb(0.42, 0.045, 0.16, [0, -0.2, 0.03], null, 0.012), ...[-1, 1].flatMap((s) => [rb(0.035, 0.24, 0.13, [s * 0.19, -0.09, 0.03], null, 0.012), rb(0.03, 0.12, 0.09, [s * 0.19, 0.03, 0.03], null, 0.02)])],
      brass: [tor(0.15, 0.009, [0, -0.26, 0], FLAT, 32), ...[-1, 1].map((s) => rod([s * 0.205, 0, 0.03], [s * 0.225, 0, 0.03], 0.034, 12))],
      steel: [rod([-0.2, 0, 0.03], [0.2, 0, 0.03], 0.013, 8), ...round(10, (c, s) => bolt(c * 0.128, -0.222, s * 0.128, 0.01))],
      paint: [rb(0.13, 0.17, 0.24, [0.3, -0.13, 0.05], null, 0.014), rb(0.04, 0.05, 0.12, [0.23, -0.19, 0.05])],
      dark: [rod([-0.24, -0.06, 0.03], [-0.33, -0.06, 0.03], 0.055, 14), ...[0, 1, 2].map((i) => tor(0.056, 0.005, [-0.26 - i * 0.025, -0.06, 0.03], [0, Math.PI / 2, 0], 16)), rb(0.134, 0.012, 0.244, [0.3, -0.18, 0.05], null, 0.003)],
    }),
    gunLid: () => ({ paint: [rb(0.136, 0.024, 0.25, [0, 0.012, -0.12], null, 0.008)], brass: [rod([-0.05, 0.004, 0], [0.05, 0.004, 0], 0.009, 8), rb(0.03, 0.03, 0.012, [0, 0, -0.248])] }),
    gunCrank: () => ({ steel: [rod([0, 0, 0], [-0.03, 0, 0], 0.012, 8), rod([-0.03, 0, 0], [-0.03, 0.11, 0], 0.009, 8)], brass: [rod([-0.03, 0.11, 0], [-0.09, 0.11, 0], 0.015, 10)] }),
    gunCradle: () => ({
      steel: [...[-1, 1].map((s) => rod([s * 0.055, -0.1, 0.2], [s * 0.055, -0.1, -0.26], 0.0115, 8))], iron: [rb(0.15, 0.03, 0.05, [0, -0.1, 0.16]), rb(0.15, 0.03, 0.05, [0, -0.1, -0.2]), rb(0.05, 0.06, 0.1, [0, -0.07, 0.03]), rb(0.34, 0.03, 0.05, [0, -0.075, 0.03])],
      dark: [rb(0.075, 0.075, 0.15, [-0.125, 0.045, -0.1], null, 0.012), rod([-0.125, 0.045, -0.17], [-0.125, 0.045, -0.2], 0.033, 16)], brass: [tor(0.033, 0.006, [-0.125, 0.045, -0.2], null, 18), rb(0.05, 0.012, 0.06, [-0.1, 0.0, -0.09])], lens: [Ge.xf(new THREE.SphereGeometry(0.028, 14, 10), [-0.125, 0.045, -0.193], null, [1, 1, 0.45])],
    }),
    // (its rounds, from the box up over the side of the gun)
    gunBelt: () => { const c = new THREE.CatmullRomCurve3([V(0.29, -0.05, 0.03), V(0.27, 0.035, 0.03), V(0.19, 0.055, 0.03), V(0.09, 0.02, 0.03), V(0.03, 0.0, 0.03)]), b = [], k = []; for (let i = 0; i < 15; i++) { const p = c.getPoint(i / 14); b.push(rod([p.x, p.y, p.z + 0.028], [p.x, p.y, p.z - 0.02], 0.0085, 7)); k.push(rod([p.x, p.y, p.z - 0.02], [p.x, p.y, p.z - 0.04], 0.0075, 7, 0.002)); } return { brass: b, copper: k }; },
    gunUp1: () => ({ paint: [-1, 1].map((s) => rb(0.022, 0.2, 0.3, [s * 0.225, -0.02, -0.06], [0, s * 0.16, 0], 0.01)), steel: [-1, 1].flatMap((s) => [[-0.08, -0.16], [0.05, -0.16], [-0.08, 0.05], [0.05, 0.05]].map(([y, z]) => bolt(s * 0.24, y, z - 0.03, 0.01, [0, 0, Math.PI / 2]))) }),
    gunUp2: () => ({ brass: [cyl(0.085, -0.05, 0.06, [-0.31, 0.06, 0.08], 22), tor(0.05, 0.008, [-0.31, 0.066, 0.08], FLAT)], dark: [tor(0.086, 0.006, [-0.31, 0.0, 0.08], FLAT)], steel: [rod([0.12, 0.12, 0.06], [0.12, 0.36, 0.1], 0.005, 5), Ge.xf(new THREE.SphereGeometry(0.013, 8, 6), [0.12, 0.36, 0.1])], rubber: [curve([[-0.28, 0.0, 0.06], [-0.2, -0.05, 0.08], [-0.1, -0.04, 0.06]], 0.018)] }),
    gunVolt: () => ({ copper: [coil(0.062, 0.0085, -0.1, 0.1, 7, [0, 0.03, -0.28], FLAT)], clay: [-1, 1].map((s) => la([[0.0004, 0], [0.02, 0], [0.026, 0.01], [0.016, 0.02], [0.024, 0.03], [0.014, 0.042], [0.018, 0.052], [0.0004, 0.06]], [s * 0.09, 0.02, -0.28], [0, 0, -s * Math.PI / 2], 12)), iron: [rb(0.02, 0.1, 0.03, [0, -0.06, -0.2])] }),
    gunFeed: () => ({ paint: [rb(0.3, 0.22, 0.14, [0, -0.08, 0.3], null, 0.02)], brass: [...[-0.09, 0, 0.09].map((x) => cyl(0.034, 0, 0.09, [x, 0.03, 0.3], 14))], dark: [rb(0.31, 0.02, 0.15, [0, -0.02, 0.3], null, 0.005)], rubber: [curve([[0.1, 0.1, 0.3], [0.13, 0.16, 0.2], [0.08, 0.08, 0.08]], 0.017), curve([[-0.1, 0.1, 0.3], [-0.1, 0.17, 0.2], [-0.05, 0.08, 0.1]], 0.014)] }),
    gunPlate: () => ({ paint: [-1, 1].map((s) => rb(0.62, 0.72, 0.03, [s * 0.47, 0.0, -0.66], [0, -s * 0.24, 0], 0.012)).concat([rb(0.36, 0.42, 0.035, [0, -0.36, -0.76], null, 0.012), rb(0.36, 0.2, 0.035, [0, 0.27, -0.76], [0.12, 0, 0], 0.012)]), iron: [-1, 1].flatMap((s) => [rod([s * 0.16, -0.2, 0.0], [s * 0.4, -0.18, -0.64], 0.017, 8), rb(0.035, 0.76, 0.05, [s * 0.18, 0.0, -0.75], null, 0.01), rb(0.6, 0.035, 0.05, [s * 0.47, -0.35, -0.665], [0, -s * 0.24, 0], 0.01)]), steel: [-1, 1].flatMap((s) => [-0.26, 0.0, 0.26].flatMap((y) => [bolt(s * 0.24, y, -0.735, 0.013, FLAT), bolt(s * 0.7, y, -0.625, 0.013, FLAT)])) }),
    // ---- 電気柵: a post
    post: () => ({
      iron: [la([[0.0004, 0], [0.15, 0], [0.16, 0.02], [0.13, 0.05], [0.06, 0.09], [0.045, 0.14], [0.0004, 0.14]], null, null, 18), rod([0, 0.1, 0], [0, 1.2, 0], 0.032, 10, 0.026), ...round(3, (c, s) => rod([c * 0.13, 0.04, s * 0.13], [c * 0.03, 0.36, s * 0.03], 0.011, 6), 0.5)],
      brass: [tor(0.036, 0.009, [0, 0.16, 0], FLAT, 18), la([[0.0004, 1.36], [0.03, 1.365], [0.044, 1.39], [0.044, 1.41], [0.03, 1.435], [0.0004, 1.445]], null, null, 16)],
      clay: [0.42, 0.78, 1.14].map((y) => la([[0.034, -0.05], [0.058, -0.045], [0.066, -0.03], [0.046, -0.015], [0.066, 0.0], [0.046, 0.015], [0.062, 0.03], [0.034, 0.05]], [0, y, 0], null, 16)), copper: [coil(0.042, 0.009, 1.21, 1.35, 5)], steel: round(3, (c, s) => bolt(c * 0.125, 0.045, s * 0.125, 0.012), 1.5), rubber: [rod([0, 1.2, 0], [0, 1.36, 0], 0.03, 10)],
    }),
    postBox: () => ({ paint: [rb(0.2, 0.26, 0.15, [0, 0.42, 0.13], null, 0.016)], dark: [rb(0.206, 0.02, 0.156, [0, 0.5, 0.13], null, 0.004), ...[0, 1, 2].map((i) => rb(0.12, 0.01, 0.006, [0, 0.34 + i * 0.03, 0.207]))], rubber: [curve([[0.06, 0.55, 0.13], [0.09, 0.8, 0.09], [0.03, 1.0, 0.04], [0.01, 1.2, 0.03]], 0.012)], dial: [Ge.xf(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 16), [-0.045, 0.45, 0.207], FLAT)], brass: [tor(0.031, 0.005, [-0.045, 0.45, 0.21], null, 16)] }),
    postWheel: () => ({ iron: [tor(0.075, 0.013, null, null, 22), ...[0, 1, 2].map((i) => rod([Math.cos(i * 1.047) * 0.07, Math.sin(i * 1.047) * 0.07, 0], [-Math.cos(i * 1.047) * 0.07, -Math.sin(i * 1.047) * 0.07, 0], 0.007, 5))], brass: [Ge.xf(new THREE.CylinderGeometry(0.02, 0.02, 0.035, 12), null, FLAT)] }),
    postUp1: () => ({ copper: [tor(0.085, 0.014, [0, 1.3, 0], FLAT, 24)], steel: round(3, (c, s) => rod([c * 0.03, 1.3, s * 0.03], [c * 0.08, 1.3, s * 0.08], 0.006, 5)) }), postUp2: () => ({ copper: [tor(0.12, 0.014, [0, 1.22, 0], FLAT, 28)], steel: round(3, (c, s) => rod([c * 0.03, 1.22, s * 0.03], [c * 0.115, 1.22, s * 0.115], 0.006, 5), 0.6) }),
    // ---- 補給機
    supBase: () => ({
      iron: [la([[0.0004, 0], [0.44, 0], [0.46, 0.02], [0.46, 0.06], [0.4, 0.09], [0.3, 0.1], [0.0004, 0.1]], null, null, 30), la([[0.0004, 0.92], [0.24, 0.92], [0.25, 0.94], [0.25, 0.98], [0.17, 1.02], [0.0004, 1.03]], null, null, 26)],
      paint: [la([[0.0004, 0.1], [0.235, 0.1], [0.24, 0.12], [0.24, 0.36], [0.215, 0.4], [0.0004, 0.4]], null, null, 26), rb(0.24, 0.24, 0.05, [0, 0.24, -0.235], null, 0.014)],
      steel: [cyl(0.03, 0.4, 0.92, null, 14), ...round(4, (c, s) => rod([c * 0.2, 0.38, s * 0.2], [c * 0.2, 0.94, s * 0.2], 0.015, 8), Math.PI / 4), ...round(8, (c, s) => bolt(c * 0.41, 0.09, s * 0.41, 0.016), 0.2)],
      brass: [tor(0.243, 0.012, [0, 0.38, 0], FLAT, 34), tor(0.252, 0.012, [0, 0.96, 0], FLAT, 34), tor(0.047, 0.008, [0, 0.27, -0.262], null, 20)], dial: [Ge.xf(new THREE.CylinderGeometry(0.045, 0.045, 0.008, 22), [0, 0.27, -0.262], FLAT)],
      rubber: round(3, (c, s) => curve([[c * 0.24, 0.24, s * 0.24], [c * 0.4, 0.3, s * 0.4], [c * 0.37, 0.12, s * 0.37]], 0.022), 0.9), dark: [0, 1, 2].map((i) => rb(0.15, 0.012, 0.008, [0, 0.155 + i * 0.022, -0.262])),
    }),
    supNeedle: () => ({ dark: [rb(0.006, 0.036, 0.004, [0, 0.013, 0])] }),
    // (the flywheel that hums round inside, and the pumps that go up and down)
    supRotor: () => ({ copper: round(6, (c, s, a) => coil(0.036, 0.008, -0.07, 0.07, 6, [c * 0.12, 0, s * 0.12])), iron: [la([[0.03, -0.1], [0.165, -0.1], [0.17, -0.085], [0.03, -0.08]], null, null, 26), la([[0.03, 0.08], [0.17, 0.085], [0.165, 0.1], [0.03, 0.1]], null, null, 26)], brass: round(6, (c, s) => cyl(0.022, -0.085, 0.09, [c * 0.12, 0, s * 0.12], 10)) }),
    supPump: () => ({ steel: [cyl(0.02, -0.02, 0.2, null, 10)], brass: [la([[0.0004, 0.19], [0.045, 0.19], [0.05, 0.2], [0.05, 0.225], [0.036, 0.24], [0.0004, 0.245]], null, null, 16)] }), supCup: () => ({ iron: [cyl(0.045, 0, 0.2, null, 16)], brass: [tor(0.046, 0.007, [0, 0.19, 0], FLAT, 18)] }),
    supTop: () => ({ brass: [la([[0.0004, 0], [0.09, 0], [0.1, 0.02], [0.05, 0.05], [0.025, 0.1], [0.02, 0.2], [0.0004, 0.2]], null, null, 18)], steel: round(3, (c, s) => curve([[c * 0.05, 0.03, s * 0.05], [c * 0.15, 0.09, s * 0.15], [c * 0.15, 0.2, s * 0.15]], 0.008, 10, 5)) }),
    supUp1: () => ({ copper: [tor(0.3, 0.016, [0, 0.52, 0], FLAT, 36)], steel: round(4, (c, s) => rod([c * 0.2, 0.52, s * 0.2], [c * 0.3, 0.52, s * 0.3], 0.009, 6), Math.PI / 4) }), supUp2: () => ({ copper: [tor(0.3, 0.016, [0, 0.8, 0], FLAT, 36)], steel: round(4, (c, s) => rod([c * 0.2, 0.8, s * 0.2], [c * 0.3, 0.8, s * 0.3], 0.009, 6), Math.PI / 4) }),
    // ---- ジャンプ台
    jumpBase: () => ({
      iron: [la([[0.0004, 0], [0.84, 0], [0.86, 0.015], [0.86, 0.05], [0.8, 0.075], [0.62, 0.075], [0.6, 0.05], [0.0004, 0.05]], null, null, 40)], dark: [la([[0.0004, 0.052], [0.6, 0.052], [0.6, 0.056], [0.0004, 0.056]], null, null, 32)], steel: round(12, (c, s) => bolt(c * 0.73, 0.079, s * 0.73, 0.017)),
      brass: [tor(0.862, 0.012, [0, 0.032, 0], FLAT, 48)], paint: round(3, (c, s, a) => rb(0.18, 0.12, 0.22, [c * 0.86, 0.07, s * 0.86], [0, -a, 0], 0.02), 0.5),
    }),
    jumpPlate: () => ({
      paint: [la([[0.0004, 0], [0.56, 0], [0.58, 0.012], [0.58, 0.03], [0.55, 0.042], [0.4, 0.042], [0.39, 0.034], [0.0004, 0.034]], null, null, 40)], steel: [...round(3, (c, s, a) => rb(0.3, 0.012, 0.055, [c * 0.2, 0.04, s * 0.2], [0, -a, 0], 0.004), 0.5), ...round(9, (c, s) => bolt(c * 0.475, 0.047, s * 0.475, 0.013))], rubber: [tor(0.575, 0.016, [0, 0.02, 0], FLAT, 40), la([[0.0004, 0.034], [0.37, 0.034], [0.37, 0.038], [0.0004, 0.038]], null, null, 32)], brass: [cyl(0.07, 0.03, 0.055, null, 18)],
    }),
    jumpSpring: () => ({ steel: [coil(0.075, 0.013, 0, 0.1, 4)] }), jumpUp1: () => ({ copper: [tor(0.5, 0.012, [0, 0.046, 0], FLAT, 40)] }), jumpUp2: () => ({ copper: [tor(0.32, 0.012, [0, 0.044, 0], FLAT, 34)] }), jumpVolt: () => ({ copper: [tor(0.9, 0.018, [0, 0.12, 0], FLAT, 52)], clay: round(6, (c, s) => la([[0.02, 0], [0.036, 0.01], [0.024, 0.025], [0.034, 0.04], [0.018, 0.06]], [c * 0.88, 0.05, s * 0.88], null, 12), 0.2) }),
    // ---- 防壁: one length of it, 1 m wide about its middle (+y up, its front to -z), and the ends
    wallSeg: () => ({
      paint: [rb(0.94, 0.4, 0.045, [0, 0.27, -0.03], [-0.05, 0, 0], 0.014), rb(0.94, 0.38, 0.045, [0, 0.69, -0.045], [0.05, 0, 0], 0.014)], iron: [rb(0.98, 0.05, 0.1, [0, 0.03, 0], null, 0.012), rb(0.98, 0.035, 0.09, [0, 0.48, -0.03], null, 0.01), rb(0.98, 0.05, 0.1, [0, 0.9, -0.02], null, 0.014), rod([0.32, 0.46, 0.02], [0.36, 0.03, 0.36], 0.017, 7), rod([-0.32, 0.46, 0.02], [-0.36, 0.03, 0.36], 0.017, 7), rb(0.86, 0.03, 0.05, [0, 0.015, 0.36], null, 0.008)],
      steel: [-0.41, -0.14, 0.14, 0.41].flatMap((x) => [bolt(x, 0.41, -0.062, 0.014, FLAT), bolt(x, 0.13, -0.052, 0.014, FLAT), bolt(x, 0.83, -0.058, 0.014, FLAT), bolt(x, 0.55, -0.078, 0.014, FLAT)]), brass: [-0.3, 0, 0.3].map((x) => cyl(0.028, 0.92, 0.985, [x, 0, -0.02], 12)), rubber: [curve([[-0.45, 0.6, 0.03], [-0.15, 0.55, 0.05], [0.15, 0.62, 0.05], [0.45, 0.58, 0.03]], 0.014)],
    }),
    wallEnd: () => ({ iron: [rb(0.09, 2.08, 0.12, [0, 1.04, 0], null, 0.016), rb(0.2, 0.06, 0.4, [0, 0.03, 0.08], null, 0.015), rod([0, 0.7, 0.05], [0, 0.05, 0.27], 0.02, 8)], paint: [rb(0.12, 0.5, 0.15, [0, 0.4, 0], null, 0.014)], brass: [cyl(0.05, 2.08, 2.13, null, 16), tor(0.05, 0.008, [0, 1.0, -0.065], null, 16), ...[1.25, 1.55, 1.85].map((y) => rb(0.1, 0.035, 0.13, [0, y, 0], null, 0.008))], copper: [1.1, 1.4, 1.7].map((y) => coil(0.074, 0.008, 0, 0.09, 4, [0, y, 0])) }),
    wallUp1: () => ({ steel: [rb(0.9, 0.2, 0.02, [0, 0.27, -0.075], [-0.05, 0, 0], 0.006)] }), wallUp2: () => ({ steel: [rb(0.9, 0.19, 0.02, [0, 0.69, -0.09], [0.05, 0, 0], 0.006)] }),
    // (on each length of a wall joined with one: a live rail before it, a sprung bumper, a horseshoe with its windings)
    wallRail: () => ({ copper: [0.3, 0.72].map((y) => rod([-0.5, y, -0.15], [0.5, y, -0.15], 0.014, 8)).concat([coil(0.05, 0.009, 1.0, 1.16, 5, [0.25, 0, -0.03]), coil(0.05, 0.009, 1.0, 1.16, 5, [-0.25, 0, -0.03])]), clay: [0.3, 0.72].flatMap((y) => [-0.25, 0.25].map((x) => la([[0.0004, 0], [0.034, 0], [0.042, 0.015], [0.026, 0.03], [0.038, 0.045], [0.022, 0.065], [0.0004, 0.075]], [x, y, -0.06], [-Math.PI / 2, 0, 0], 12))), brass: [-0.25, 0.25].map((x) => Ge.xf(new THREE.SphereGeometry(0.042, 12, 9), [x, 1.2, -0.03])) }),
    wallBump: () => ({ steel: [-0.3, 0.3].flatMap((x) => [0.3, 0.68].map((y) => coil(0.062, 0.012, 0, 0.2, 4, [x, y, -0.07], [-Math.PI / 2, 0, 0]))), paint: [rb(0.9, 0.62, 0.045, [0, 0.49, -0.29], null, 0.016)], rubber: [0.3, 0.49, 0.68].map((y) => rb(0.84, 0.07, 0.03, [0, y, -0.32], null, 0.012)), iron: [-0.4, 0.4].map((x) => rb(0.05, 0.66, 0.03, [x, 0.49, -0.322], null, 0.008)) }),
    wallMag: () => ({ paint: [Ge.xf(new THREE.TorusGeometry(0.2, 0.05, 10, 22, Math.PI), [0, 0.42, -0.16], [0, 0, Math.PI]), ...[-1, 1].map((s) => cyl(0.05, 0.4, 0.62, [s * 0.2, 0, -0.16], 14))], steel: [-1, 1].map((s) => cyl(0.057, 0.62, 0.76, [s * 0.2, 0, -0.16], 14)), copper: [-1, 1].map((s) => coil(0.06, 0.0105, 0.42, 0.58, 6, [s * 0.2, 0, -0.16])), iron: [rb(0.5, 0.06, 0.1, [0, 0.5, -0.1], null, 0.012)] }),
    // (the mast a gun is lifted on, 2 m: two tubes one in the other and a great spring about them)
    gunYoke: () => ({ iron: [-1, 1].flatMap((s) => [rod([s * 0.19, -0.07, 0.1], [s * 0.19, 0.13, 0.1], 0.016, 8), rod([s * 0.19, 0.13, 0.1], [0, 0.19, 0.1], 0.016, 8)]).concat([cyl(0.06, 0.15, 0.22, [0, 0, 0.1], 16)]), brass: [tor(0.062, 0.009, [0, 0.215, 0.1], FLAT, 20)] }),
    gunMast: () => ({ iron: [cyl(0.085, 0.4, 1.5, null, 18), cyl(0.15, 0.4, 0.47, null, 22)], steel: [cyl(0.056, 1.45, 2.46, null, 16), coil(0.13, 0.018, 0.5, 2.36, 11)], brass: [tor(0.088, 0.013, [0, 1.5, 0], FLAT, 24), tor(0.15, 0.014, [0, 2.38, 0], FLAT, 26)], rubber: [curve([[0.1, 0.5, 0.1], [0.2, 1.1, 0.12], [0.16, 1.8, 0.14], [0.08, 2.45, 0.12]], 0.014)] }),
    // (a coil as tall as the machine again, its ring and its ball)
    supCoil: () => ({ copper: [coil(0.1, 0.0115, 0.06, 0.62, 20), tor(0.235, 0.05, [0, 0.72, 0], FLAT, 32)], clay: [cyl(0.085, 0, 0.66, null, 18)], brass: [la([[0.0004, 0], [0.15, 0], [0.16, 0.02], [0.12, 0.05], [0.0004, 0.06]], null, null, 22), Ge.xf(new THREE.SphereGeometry(0.085, 16, 12), [0, 0.86, 0]), cyl(0.03, 0.66, 0.8, null, 12)], steel: round(3, (c, s) => rod([c * 0.06, 0.72, s * 0.06], [c * 0.2, 0.72, s * 0.2], 0.012, 6)) }),
    jumpTank: () => ({ brass: [-1, 1].map((s) => rod([-0.24, 0.16, s * 0.93], [0.24, 0.16, s * 0.93], 0.1, 20)), iron: [-1, 1].flatMap((s) => [-0.15, 0.15].map((x) => tor(0.102, 0.012, [x, 0.16, s * 0.93], [0, Math.PI / 2, 0], 22))).concat([-1, 1].map((s) => rb(0.44, 0.05, 0.2, [0, 0.03, s * 0.92], null, 0.012))), rubber: [-1, 1].map((s) => curve([[0.24, 0.16, s * 0.93], [0.42, 0.2, s * 0.84], [0.4, 0.1, s * 0.62]], 0.02)) }),
    magTank: () => ({ brass: round(3, (c, s) => la([[0.0004, 0.1], [0.085, 0.1], [0.09, 0.12], [0.09, 0.5], [0.07, 0.55], [0.0004, 0.57]], [c * 0.4, 0, s * 0.4], null, 18), 0.3), iron: round(3, (c, s) => tor(0.092, 0.011, [c * 0.4, 0.24, s * 0.4], FLAT, 20), 0.3), rubber: round(3, (c, s) => curve([[c * 0.4, 0.57, s * 0.4], [c * 0.34, 0.74, s * 0.34], [c * 0.16, 0.62, s * 0.16]], 0.017), 0.3) }),
    magPlate: () => ({ paint: [la([[0.56, 0], [0.86, 0], [0.88, 0.015], [0.86, 0.045], [0.58, 0.045], [0.56, 0.03], [0.56, 0]], null, null, 44)], steel: round(10, (c, s) => bolt(c * 0.72, 0.05, s * 0.72, 0.015)), rubber: [tor(0.875, 0.015, [0, 0.022, 0], FLAT, 48)] }),
    wallTank: () => ({ brass: [cyl(0.1, 0.1, 0.62, [0, 0, 0.24], 20)], iron: [tor(0.102, 0.012, [0, 0.2, 0.24], FLAT, 22), tor(0.102, 0.012, [0, 0.52, 0.24], FLAT, 22), rb(0.24, 0.05, 0.24, [0, 0.07, 0.24], null, 0.012)], rubber: [curve([[0, 0.62, 0.24], [0.02, 0.78, 0.2], [0, 0.84, 0.05]], 0.02)] }),
    // ---- 引き寄せ機
    magBase: () => ({
      iron: [la([[0.0004, 0], [0.5, 0], [0.52, 0.02], [0.52, 0.06], [0.42, 0.1], [0.24, 0.14], [0.17, 0.2], [0.14, 0.34], [0.15, 0.56], [0.2, 0.6], [0.2, 0.66], [0.0004, 0.66]], null, null, 30), ...round(4, (c, s, a) => rb(0.26, 0.2, 0.05, [c * 0.3, 0.17, s * 0.3], [0, -a, -0.35], 0.014))],
      paint: round(4, (c, s, a) => rb(0.16, 0.05, 0.2, [c * 0.43, 0.09, s * 0.43], [0, -a, 0], 0.015)), brass: [tor(0.205, 0.013, [0, 0.63, 0], FLAT, 30), tor(0.147, 0.01, [0, 0.4, 0], FLAT, 26)], copper: [coil(0.155, 0.014, 0.43, 0.55, 4)], steel: round(8, (c, s) => bolt(c * 0.46, 0.085, s * 0.46, 0.016), 0.4), rubber: round(2, (c, s) => curve([[c * 0.4, 0.1, s * 0.4], [c * 0.3, 0.34, s * 0.3], [c * 0.15, 0.36, s * 0.15]], 0.021), 0.4),
    }),
    // (two great horseshoes across one another, their windings, and the core between their poles; about its own middle)
    magHead: () => { const o = { paint: [], steel: [], copper: [], iron: [cyl(0.09, -0.5, -0.3, null, 18)] };
      for (const a of [0, Math.PI / 2]) { const T = (g) => { g.rotateY(a); return g; };
        o.paint.push(T(Ge.xf(new THREE.TorusGeometry(0.33, 0.062, 10, 26, Math.PI), [0, -0.02, 0], [0, 0, Math.PI]))); for (const s of [-1, 1]) { o.paint.push(T(cyl(0.062, -0.03, 0.18, [s * 0.33, 0, 0], 16))); o.steel.push(T(cyl(0.07, 0.18, 0.33, [s * 0.33, 0, 0], 16))); o.copper.push(T(coil(0.072, 0.0115, -0.02, 0.15, 7, [s * 0.33, 0, 0]))); } }
      return o; },
    magRing: () => ({ brass: [tor(0.5, 0.017, null, FLAT, 44)], steel: round(6, (c, s, a) => rb(0.05, 0.05, 0.075, [c * 0.5, 0, s * 0.5], [0, -a, 0], 0.01)) }), magRing2: () => ({ copper: [tor(0.43, 0.014, null, FLAT, 40)], steel: round(4, (c, s, a) => rb(0.045, 0.045, 0.06, [c * 0.43, 0, s * 0.43], [0, -a, 0], 0.01)) }), magRing3: () => ({ copper: [tor(0.57, 0.014, null, FLAT, 48)] }),
    stake: () => ({ iron: [rod([0, 0, 0], [0, 0.62, 0], 0.02, 8, 0.015), cyl(0.06, 0, 0.03, null, 14)], clay: [la([[0.02, -0.05], [0.046, -0.04], [0.032, -0.02], [0.05, 0], [0.032, 0.02], [0.044, 0.04], [0.02, 0.05]], [0, 0.5, 0], null, 14)], copper: [Ge.xf(new THREE.SphereGeometry(0.036, 12, 9), [0, 0.65, 0])] }),
    // ---- what the hands carry: any of them folded up
    pack: () => ({ paint: [rb(0.21, 0.17, 0.2, null, null, 0.018)], iron: [-1, 1].flatMap((s) => [rb(0.018, 0.19, 0.03, [s * 0.1, 0, 0.09], null, 0.005), rb(0.018, 0.19, 0.03, [s * 0.1, 0, -0.09], null, 0.005), rb(0.016, 0.02, 0.22, [s * 0.148, 0, 0], null, 0.007), rb(0.05, 0.02, 0.02, [s * 0.125, 0, 0.09]), rb(0.05, 0.02, 0.02, [s * 0.125, 0, -0.09])]), copper: [coil(0.05, 0.007, 0, 0.05, 5, [0.03, 0.085, -0.02])], brass: [cyl(0.03, 0.085, 0.15, [0.03, 0, -0.02], 14), rb(0.06, 0.02, 0.012, [0, -0.02, 0.102])], steel: [rod([-0.065, 0.095, 0.08], [-0.065, 0.095, -0.08], 0.013, 8), ...[[-0.08, 0.07], [0.08, 0.07], [-0.08, -0.07], [0.08, -0.07]].map(([x, y]) => bolt(x, y, 0.102, 0.008, FLAT))], rubber: [curve([[-0.06, 0.09, -0.07], [-0.02, 0.14, -0.05], [0.03, 0.13, -0.02]], 0.007)] }),
    tool: () => ({ steel: [rod([0, -0.06, 0], [0, 0.17, 0], 0.0085, 8), Ge.xf(new THREE.TorusGeometry(0.02, 0.0085, 7, 12), [0, 0.19, 0]), rod([0, 0.19, -0.02], [0, 0.19, 0.035], 0.012, 6)], rubber: [rod([0, -0.07, 0], [0, 0.03, 0], 0.013, 10)], brass: [tor(0.0135, 0.003, [0, 0.032, 0], FLAT, 12)] }),
  };
  const GEO = {};
  function part(name, foe) {
    const g = new THREE.Group(), L = GEO[name] || (GEO[name] = Object.entries(PARTS[name]()).filter(([, a]) => a.length).map(([k, a]) => { const q = Ge.weld(Ge.merge(a)); q.userData.shared = true; return [k, q]; })), S = mats();
    for (const [k, q] of L) { const o = new THREE.Mesh(q, k === 'paint' && foe ? S.foe : S[k]); o.castShadow = true; o.receiveShadow = true; g.add(o); }
    return g;
  }
  const BALL = new THREE.SphereGeometry(1, 12, 9); BALL.userData.shared = true;
  const lamp = (g, x, y, z, r) => { const o = new THREE.Mesh(BALL, mats().lamp); o.position.set(x, y, z); o.scale.setScalar(r || 0.02); g.add(o); return o; };
  const put = (g, o, x, y, z, ry) => { o.position.set(x || 0, y || 0, z || 0); if (ry) o.rotation.y = ry; g.add(o); return o; };

  // ================================================================ light that lies on the floor and stands in the wall
  const TIME = { value: 0 }, FOG = { d: { value: 0.02 }, c: { value: new THREE.Color(0) } };
  if (G.vfx && G.vfx.setFog) { const f0 = G.vfx.setFog; G.vfx.setFog = function (c, d) { FOG.c.value.set(c); FOG.d.value = d; return f0.apply(G.vfx, arguments); }; }
  const ADD = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation };
  const shader = (fs, u, o) => new THREE.ShaderMaterial(Object.assign({ uniforms: Object.assign({ uT: TIME, uFogD: FOG.d }, u), vertexShader: 'varying vec2 vU; varying float vD; void main() { vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uT; uniform float uFogD; varying vec2 vU; varying float vD; float h21(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); } ${fs}` }, ADD, o || {}));
  // how far a machine reaches: a thin line on the floor, a light going round it (uW: a pulse, 1 as it goes off)
  const ringMat = (c) => shader('uniform vec3 uC; uniform float uA; uniform float uW; void main() { float e = 1.0 - abs(vU.y * 2.0 - 1.0), g = pow(max(0.0, 1.0 - fract(vU.x - uT * 0.12) ), 6.0); float a = e * e * uA * (0.16 + 0.5 * g + 1.2 * uW) * exp(-uFogD * uFogD * vD * vD); if (a < 0.004) discard; gl_FragColor = vec4(uC * a, 1.0); }', { uC: { value: new THREE.Color(c) }, uA: { value: 1 }, uW: { value: 0 } }, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // (laid over the floor as it goes up and down)
  function ringGeo(c, r) {
    const N = 96, pos = [], uv = [], idx = [], w = G.world; let y0 = 0.03;
    for (let i = 0; i <= N; i++) { const a = i / N * TAU, x = Math.cos(a), z = Math.sin(a), f = w && w.floorBelow ? w.floorBelow(c.x + x * r, c.y + 1.2, c.z + z * r) : c.y; if (f > c.y - 2.5) y0 = f - c.y + 0.035; for (const k of [-0.05, 0.05]) { pos.push(x * (r + k), y0, z * (r + k)); uv.push(i / N, k > 0 ? 1 : 0); } if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  // the pane that stands over the plates of a wall: thin amber light in cells, bright where something struck it, breaking up as it fails
  const paneMat = (foe) => shader(`uniform vec3 uC; uniform vec4 uH[4]; uniform float uL; uniform float uHp; uniform float uUp;
    float hex(vec2 p) { p.x *= 1.1547; vec2 q = vec2(p.x, p.y + 0.5 * mod(floor(p.x), 2.0)); q = abs(fract(q) - 0.5); return abs(max(q.x * 1.5 + q.y, q.y * 2.0) - 1.0); }
    void main() { vec2 p = vec2(vU.x * uL, vU.y * 1.15); float e = smoothstep(0.1, 0.0, hex(p * 5.5)), edge = smoothstep(0.05, 0.0, min(p.x, uL - p.x)) + smoothstep(0.05, 0.0, min(vU.y, 1.0 - vU.y) * 1.15);
      float n = vn(p * 2.2 + vec2(uT * 0.25, -uT * 0.4)), a = 0.028 + 0.05 * e * (0.5 + n) + 0.2 * edge + 0.03 * n;
      for (int i = 0; i < 4; i++) { float k = uH[i].z; if (k <= 0.0) continue; float d = distance(p, uH[i].xy), w = (1.0 - k) * 0.75; a += k * k * (exp(-d * d * 26.0) * 1.1 + (0.35 + 0.9 * e) * exp(-(d - w) * (d - w) * 90.0)); }
      a *= mix(1.0, step(0.32, vn(p * 6.0 + floor(uT * 9.0))) * 1.25, smoothstep(0.55, 0.05, uHp) * 0.75); a *= step(vU.y, uUp) * exp(-uFogD * uFogD * vD * vD); if (a < 0.004) discard; gl_FragColor = vec4(uC * a, 1.0); }`,
  { uC: { value: new THREE.Color(...(foe ? [1.5, 0.28, 0.16] : [1.5, 0.78, 0.26])) }, uH: { value: [0, 0, 0, 0].map(() => new THREE.Vector4()) }, uL: { value: 4 }, uHp: { value: 1 }, uUp: { value: 1 } });

  // ================================================================ building one
  const fy = (m, x, z) => { const w = G.world, f = w.floorBelow(x, m.pos.y + 0.8, z); return f > -50 && Math.abs(f - m.pos.y) < 1.6 ? f - m.pos.y : 0; };
  // the legs of one that walks: hip, knee and foot of each, set every frame
  function legs4(g) { const L = []; for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, o = { c: Math.cos(a), s: Math.sin(a), a: part('legA'), b: part('legB'), f: part('foot') }; g.add(o.a, o.b, o.f); L.push(o); } return L; }
  const Y = V(0, 1, 0), _a = V(), _b = V(), _c = V(), _d = V(), _q = new THREE.Quaternion();
  function stepLegs(o, m, dt) {
    const run = m.go || m.hop ? 1 : 0; o.run = (o.run || 0) + (run - (o.run || 0)) * Math.min(1, dt * 9);
    const ph = (m.step || 0) * Math.PI / 0.55;
    o.legs.forEach((l, i) => {
      const p = ph + (i % 2 ? Math.PI : 0), fwd = Math.cos(p) * 0.15 * o.run, up = Math.max(0, Math.sin(p)) * 0.13 * o.run + (m.hop ? 0.16 : 0);
      _a.set(l.c * 0.17, 0.47, l.s * 0.17); _b.set(l.c * 0.47, 0.06 + up, l.s * 0.47 - fwd); _c.subVectors(_b, _a); const d = Math.min(0.615, _c.length()), A = 0.3, B = 0.32, k = (A * A - B * B + d * d) / (2 * d), h = Math.sqrt(Math.max(0, A * A - k * k)); _c.normalize();
      _d.set(0, 1, 0).addScaledVector(_c, -_c.y).normalize(); const kn = _d.multiplyScalar(h).addScaledVector(_c, k).add(_a);
      l.a.position.copy(_a); l.a.quaternion.setFromUnitVectors(Y, _c.subVectors(kn, _a).normalize()); l.b.position.copy(kn); l.b.quaternion.setFromUnitVectors(Y, _c.subVectors(_b, kn).normalize()); l.f.position.set(_b.x, _b.y - 0.055, _b.z);
    });
    o.base.position.y = o.run * (Math.abs(Math.sin(ph)) * 0.02 - 0.01) + (m.hop ? -0.03 : 0);
  }
  function mount(m) { // (the gun it copied, laid in its cradle)
    const W = G.weapons, w = m.w && m.w.real; if (!w || !W.displayModel) return null; let g = null; try { g = W.displayModel(w.def, w.atts || {}); } catch (e) { return null; }
    const D = W.modelOf && W.modelOf(g); g.rotation.set(0, 0, 0); g.position.set(0, 0.015, 0.04); g.scale.setScalar(1.18); g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return { g, mz: D && D.muzzle ? V(D.muzzle.x, D.muzzle.y, D.muzzle.z) : V(0, 0.04, -0.4), D };
  }
  const SEG = { fence: 'wallRail', jump: 'wallBump', magnet: 'wallMag' };
  const MAKE = {
    gun(o, m) {
      const foe = m.foe; const up = m.f === 'jump' ? EN().MIX.up : 0; if (up) { o.mast = put(o.in, part('gunMast')); o.rise = put(o.in, new THREE.Group(), 0, up, 0); } o.base = put(o.rise || o.in, new THREE.Group()); o.base.add(part('gunBase', foe)); o.stand = put(o.in, part('legs')); o.lamps = [-0.05, 0, 0.05].map((x) => lamp(o.base, x, 0.835, 0.2, 0.011));
      o.head = put(o.base, new THREE.Group(), 0, 1.2, 0); o.head.add(part('gunHead', foe)); o.lid = put(o.head, part('gunLid', foe), 0.3, -0.043, 0.17); o.crank = put(o.head, part('gunCrank'), -0.335, -0.06, 0.03); o.belt = put(o.head, part('gunBelt'));
      o.cr = put(o.head, new THREE.Group()); o.slide = put(o.cr, new THREE.Group()); o.cr.add(part('gunCradle')); o.eye = lamp(o.cr, -0.125, 0.093, -0.06, 0.012); o.gun = mount(m); if (o.gun) o.slide.add(o.gun.g);
      o.u1 = put(o.head, part('gunUp1', foe)); o.u2 = put(o.head, part('gunUp2')); if (m.f === 'fence') { o.volt = put(o.cr, part('gunVolt')); } if (m.f === 'supply') { o.head.add(part('gunFeed', foe)); o.belt.visible = false; [-0.09, 0, 0.09].forEach((x) => { const q = lamp(o.head, x, 0.125, 0.3, 0.018); q.material = mats().blue; }); } if (m.f === 'wall') o.plate = put(o.head, part('gunPlate', foe));
      if (m.f === 'magnet') { o.head.add(part('gunYoke')); o.mag = put(o.head, part('magHead', foe), 0, 0.46, 0.1); o.mag.scale.setScalar(0.56); o.r1 = put(o.in, part('magRing'), 0, 0.68, 0); o.ringC = [1.5, 0.7, 0.3]; o.rr = 8; }
      // (the flame at its muzzle: two crossed cards and a disc, for one or two frames)
      const T = G.Tex && G.Tex.spr; o.fl = put(o.slide, new THREE.Group()); if (T && T.soft) { const mt = EF._fl || (EF._fl = new THREE.MeshBasicMaterial({ map: T.soft, color: new THREE.Color(3, 1.7, 0.7), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide })), g = EF._flG || (EF._flG = Object.assign(new THREE.PlaneGeometry(1, 1), { userData: { shared: true } })); for (const [r, s] of [[[0, 0, 0], [0.2, 0.2]], [[0, Math.PI / 2, 0], [0.4, 0.13]], [[Math.PI / 2, 0, Math.PI / 2], [0.4, 0.13]]]) { const q = new THREE.Mesh(g, mt); q.rotation.set(...r); q.scale.set(s[0], s[1], 1); if (r[0] || r[1]) q.position.z = -0.12; o.fl.add(q); } }
      o.fl.visible = false; if (o.gun) o.fl.position.copy(o.gun.mz).multiplyScalar(1.18).add(o.gun.g.position);
    },
    fence(o, m) {
      const n = Math.max(1, Math.round(m.len / 2)), c = Math.cos(m.yaw), s = -Math.sin(m.yaw); o.posts = []; o.lamps = [];
      for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * m.len, g = put(o.in, new THREE.Group(), x, fy(m, m.pos.x + c * x, m.pos.z + s * x), 0); g.add(part('post')); const u1 = put(g, part('postUp1')), u2 = put(g, part('postUp2')); o.posts.push({ x, y: g.position.y, g, u1, u2 }); if (i === 0 || i === n) { g.add(part('postBox', m.foe)); const w = put(g, part('postWheel'), 0.0, 0.62, 0.13); (o.wheels = o.wheels || []).push(w); o.lamps.push(lamp(g, 0.055, 0.45, 0.212, 0.012)); } }
      // (three wires from post to post, sagging a little; what runs in them is seen)
      const L = []; for (let i = 0; i < n; i++) for (const y of [0.42, 0.78, 1.14]) { const a = o.posts[i], b = o.posts[i + 1]; L.push(curve([[a.x + 0.05, a.y + y, 0], [(a.x + b.x) / 2, (a.y + b.y) / 2 + y - 0.035, 0], [b.x - 0.05, b.y + y, 0]], 0.0065, 8, 5)); }
      o.wire = new THREE.Mesh(Ge.merge(L), mats().copper); o.wire.castShadow = true; o.own = [o.wire.geometry]; o.in.add(o.wire);
      o.hot = new THREE.Mesh(o.wire.geometry, o.hotM = shader('uniform float uA; void main() { float f = vn(vec2(vU.x * 22.0 - uT * 9.0, uT * 3.0)); float a = (0.12 + 0.9 * pow(f, 5.0) + uA) * exp(-uFogD * uFogD * vD * vD); gl_FragColor = vec4(vec3(0.42, 0.72, 1.5) * a, 1.0); }', { uA: { value: 0 } }, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); o.in.add(o.hot);
    },
    supply(o, m) {
      const foe = m.foe; o.in.add(part('supBase', foe)); o.rot = put(o.in, part('supRotor'), 0, 0.66, 0); o.needle = put(o.in, part('supNeedle'), 0, 0.262, -0.268); o.lamps = [-0.07, 0.07].map((x) => lamp(o.in, x, 0.32, -0.258, 0.013)); o.pumps = [];
      for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.35, x = Math.cos(a) * 0.36, z = Math.sin(a) * 0.36; put(o.in, part('supCup'), x, 0.09, z); o.pumps.push(put(o.in, part('supPump'), x, 0.1, z)); }
      o.top = put(o.in, part('supTop'), 0, 1.03, 0); o.core = lamp(o.top, 0, 0.215, 0, 0.034); o.core.material = mats().blue; o.u1 = put(o.in, part('supUp1')); o.u2 = put(o.in, part('supUp2')); o.ringC = [0.5, 0.95, 1.5];
      if (m.f === 'fence') { o.top.visible = false; o.coil = put(o.in, part('supCoil'), 0, 1.02, 0); o.ringC = [0.62, 0.8, 1.7]; }
    },
    jump(o, m) {
      o.in.add(part('jumpBase', m.foe)); o.plate = put(o.in, part('jumpPlate', m.foe), 0, 0.1, 0); o.spr = round(5, (c, s) => { const g = part('jumpSpring'); put(o.in, g, c * 0.4, 0.05, s * 0.4); return g; }); o.lamps = round(3, (c, s) => lamp(o.in, c * 0.86, 0.137, s * 0.86, 0.016), 0.5); o.u1 = put(o.plate, part('jumpUp1')); o.u2 = put(o.plate, part('jumpUp2')); if (m.f === 'fence') o.volt = put(o.in, part('jumpVolt'));
      if (m.f === 'supply') { o.in.add(part('jumpTank')); for (const s of [-1, 1]) lamp(o.in, 0, 0.275, s * 0.93, 0.024).material = mats().blue; }
    },
    wall(o, m) {
      const n = Math.max(1, Math.round(m.len)), w = m.len / n, c = Math.cos(m.yaw), s = -Math.sin(m.yaw); o.segs = []; o.lamps = [];
      for (let i = 0; i < n; i++) { const x = (i + 0.5) * w - m.len / 2, g = put(o.in, new THREE.Group(), x, fy(m, m.pos.x + c * x, m.pos.z + s * x), 0); g.scale.x = w; g.add(part('wallSeg', m.foe)); const ex = SEG[m.f] && put(g, part(SEG[m.f], m.foe)); const u1 = put(g, part('wallUp1')), u2 = put(g, part('wallUp2')); o.segs.push({ g, u1, u2, ex, y: g.position.y, i }); }
      for (const e of [-1, 1]) { const x = e * m.len / 2, g = put(o.in, part('wallEnd', m.foe), x, fy(m, m.pos.x + c * x, m.pos.z + s * x), 0); (o.ends = o.ends || []).push(g); o.lamps.push(lamp(g, 0, 2.145, 0, 0.026)); if (e > 0 && m.f === 'supply') put(g, part('wallTank'), -0.28, 0, 0); }
      const pg = new THREE.PlaneGeometry(m.len, 1.12); o.own = [pg]; o.pane = new THREE.Mesh(pg, o.pm = paneMat(m.foe)); o.pane.position.set(0, 1.5, -0.01); o.pane.renderOrder = 3; o.in.add(o.pane); o.pm.uniforms.uL.value = m.len; o.hits = 0;
    },
    magnet(o, m) {
      o.in.add(part('magBase', m.foe)); o.head = put(o.in, new THREE.Group(), 0, 1.2, 0); o.head.add(part('magHead', m.foe)); o.core = lamp(o.head, 0, 0.02, 0, 0.1); o.r1 = put(o.in, part('magRing'), 0, 1.2, 0); o.u1 = put(o.in, part('magRing2'), 0, 1.2, 0); o.u2 = put(o.in, part('magRing3'), 0, 1.2, 0); o.lamps = round(4, (c, s) => lamp(o.in, c * 0.43, 0.125, s * 0.43, 0.014)); if (m.f === 'fence') o.stakes = round(3, (c, s) => put(o.in, part('stake'), c * 0.62, 0, s * 0.62), 0.9); o.ringC = [1.5, 0.7, 0.3]; o.rr = 8;
      if (m.f === 'supply') { o.in.add(part('magTank')); round(3, (c, s) => (lamp(o.in, c * 0.4, 0.585, s * 0.4, 0.022).material = mats().blue), 0.3); }
      if (m.f === 'jump') { o.plate = put(o.in, part('magPlate', m.foe), 0, 0.12, 0); o.spr = round(6, (c, s) => { const g = part('jumpSpring'); put(o.in, g, c * 0.7, 0.02, s * 0.7); return g; }); }
    },
  };
  function assemble(m) { const o = { g: new THREE.Group(), in: new THREE.Group(), t: 0, w: 0 }; o.g.add(o.in); o.in.rotation.y = m.yaw; MAKE[m.k](o, m); o.up = -1; stage(o, m); return o; }
  function stage(o, m) { if (o.up === m.up) return; o.up = m.up; for (const q of [o].concat(o.posts || [], o.segs || [])) { if (q.u1) q.u1.visible = m.up > 0; if (q.u2) q.u2.visible = m.up > 1; } }
  function undo(o) {
    if (o.g.parent) o.g.parent.remove(o.g); if (o.ring) { if (o.ring.parent) o.ring.parent.remove(o.ring); o.ring.geometry.dispose(); o.ring.material.dispose(); } for (const g of o.own || []) g.dispose(); if (o.pm) o.pm.dispose(); if (o.hotM) o.hotM.dispose();
  }
  EF.build = function (m) { m.fx = assemble(m); place(m); G.scene.add(m.fx.g); };
  function place(m) { const o = m.fx; o.g.position.copy(m.pos); o.in.rotation.y = m.yaw; if (o.ring) o.ring.position.copy(m.pos); }
  EF.drop = function (m, how) {
    const o = m.fx; if (!o) return; m.fx = null; undo(o); if (how === 'gone' || how === 'fuse' || G.game.state === 'title') return;
    const F = FX(), L = m.len || 0, n = Math.max(1, Math.round(L / 1.4)), c = Math.cos(m.yaw), s = -Math.sin(m.yaw), S = mats();
    for (let i = 0; i < n; i++) {
      const x = n > 1 ? ((i + 0.5) / n - 0.5) * L : 0, p = V(m.pos.x + c * x, m.pos.y + 0.6, m.pos.z + s * x);
      if (how === 'break') { F.debris(p, S.iron, 4, 0.12, 4.5); F.debris(p, m.foe ? S.foe : S.paint, 4, 0.16, 4); F.debris(p, S.brass, 2, 0.06, 5); F.sparks(p, null, 14, 0xffc070, 7); F.smoke(p, 4, 0.7, 0x2a2826, 1.3); if (!i) F.flash(p, 0xffa050, 26, 0.12, 9); }
      else { F.dust(V(p.x, m.pos.y + 0.05, p.z), Y, 0x8a8070, 5); F.sparks(p, null, 6, 0xffd090, 4); }
    }
  };

  // ================================================================ each frame
  const LOW = 0.35, _p = V(), _r = V();
  const wp = (o, x, y, z, out) => out.set(x, y, z).applyMatrix4(o.matrixWorld);
  EF.tick = function (dt, list) {
    TIME.value = (TIME.value + dt) % 4096; const F = FX(), t = now(), cam = G.camera.position;
    for (const m of list) {
      const o = m.fx; if (!o) continue; o.t += dt; stage(o, m); place(m); { const v = !(m.veil !== undefined && t >= m.veil && t - m.veil < 0.08); if (o.g.visible !== v) o.g.visible = v; }
      const near = cam.distanceToSquared(m.pos) < 1600, low = m.hp < m.max * LOW, S = mats(), grow = c01(o.t / 0.32);
      // (it opens out of what the hands set down: fast, a little past its height, and still)
      if (grow < 1 || !o.done) { const k = 1 - Math.pow(1 - grow, 3), b = Math.sin(grow * Math.PI) * 0.07; if (m.k !== 'wall' && m.k !== 'fence') o.in.scale.set(0.55 + 0.45 * k + b * 0.5, 0.2 + 0.8 * k + b, 0.55 + 0.45 * k + b * 0.5); if (grow >= 1) { o.in.scale.set(1, 1, 1); o.done = true; } }
      const lm = low || m.foe ? (low && Math.sin(t * 14) < 0 ? S.dark : S.red) : S.lamp; if (o.lm !== lm) { o.lm = lm; for (const l of o.lamps || []) l.material = lm; if (o.eye) o.eye.material = lm; }
      if (near && low && Math.random() < dt * 5) { _p.set(m.pos.x + rs(0.2 + (m.len || 0) * 0.4) * Math.cos(m.yaw), m.pos.y + 0.7, m.pos.z - rs(0.2 + (m.len || 0) * 0.4) * Math.sin(m.yaw)); F.smoke(_p, 1, 0.45, 0x2c2a28, 1.2); if (Math.random() < 0.4) F.sparks(_p, null, 4, 0xffb060, 3.5); }
      o.w = Math.max(0, o.w - dt * 1.6);
      const R = m.k === 'supply' ? m.n.r : o.rr || 0;
      if (R && !m.foe && (o.R !== R || (o.at && o.at.distanceToSquared(m.pos) > 0.04))) { if (o.ring) { o.ring.geometry.dispose(); o.ring.geometry = ringGeo(m.pos, R); } else { o.ring = new THREE.Mesh(ringGeo(m.pos, R), ringMat(0)); o.ring.material.uniforms.uC.value.setRGB(...o.ringC); o.ring.renderOrder = 2; o.ring.position.copy(m.pos); G.scene.add(o.ring); } o.R = R; o.at = m.pos.clone(); }
      if (o.ring) { o.ring.material.uniforms.uA.value = grow; o.ring.material.uniforms.uW.value = o.w; }
      ANIM[m.k](m, o, dt, t, near, F, grow);
    }
  };
  // a small arc between two points of a machine, now and then (k: how many a second)
  const arc = (F, a, b, w, br) => F.arcBolt(a, b, { col: ARC, w: w || 0.022, life: 0.06 + Math.random() * 0.05, branches: br || 0, minSeg: 0.07, rough: 0.26, restrike: 0 });
  // (how far a sprung plate is thrown up or out, s after it went off: 1 and back, swinging)
  const flung = (m, t) => { const s = m.sT !== undefined && t >= m.sT ? t - m.sT : 9; return s < 0.06 ? s / 0.06 : s < 0.9 ? Math.exp(-(s - 0.06) * 6) * Math.cos((s - 0.06) * 26) * 0.9 : 0; };
  function drawIn(m, o, dt, F) { // (dust and shreds of light drawn in along the floor)
    o.ac = (o.ac || 0) + dt * 90; for (; o.ac > 1; o.ac--) { const a = Math.random() * TAU, r = 2.5 + Math.random() * (o.rr - 2.5), c = Math.cos(a), s = Math.sin(a), v = r / 0.32; F.streak.spawn(m.pos.x + c * r, m.pos.y + 0.15 + Math.random() * 1.5, m.pos.z + s * r, -c * v, 1.0 + rs(0.6), -s * v, 0.26, 0.018, 0.95, 0.62, 0.34, 0, 0); if (Math.random() < 0.3) F.norm.spawn(m.pos.x + c * r, m.pos.y + 0.12, m.pos.z + s * r, -c * v * 0.5, 0.3, -s * v * 0.5, 0.5, 0.25, 0.9, 0.5, 0.46, 0.41, 0.2, 0, 1.5); }
  }
  const ANIM = {
    gun(m, o, dt, t, near, F) {
      const walk = !!(m.n && m.n.walk); if (walk !== !!o.legs) { if (walk) { o.legs = legs4(o.in); o.stand.visible = false; } else { for (const l of o.legs) o.in.remove(l.a, l.b, l.f); o.legs = null; o.stand.visible = true; o.base.position.y = 0; } }
      if (o.legs) stepLegs(o, m, dt);
      if (o.rise) { const h = EN().high(m); o.up2 = o.up2 === undefined ? h : o.up2 + (h - o.up2) * Math.min(1, dt * 6); o.rise.position.y = o.up2; o.mast.scale.y = (o.up2 + 0.42) / 2.42; o.mast.position.y = 0.4 * (1 - o.mast.scale.y) + o.base.position.y; }
      m.kick = Math.max(0, (m.kick || 0) - dt * 11); const rel = m.rel > 0 ? 1 - m.rel / (m.rel0 || 1) : -1; if (!m.own && m.rel > 0) m.rel -= dt;
      const open = rel >= 0 ? sm(0, 0.16, rel) * (1 - sm(0.82, 0.96, rel)) : 0;
      o.head.rotation.y = m.ay - m.yaw; o.cr.rotation.x = m.ap - open * 0.32 + (o.t > 1 && !m.tg && m.own && !m.go ? Math.sin(t * 0.9) * 0.03 : 0); o.slide.position.z = m.kick * 0.035; o.lid.rotation.x = open * 1.9; o.belt.visible = m.f !== 'supply' && open < 0.4;
      if (rel >= 0) o.crank.rotation.x -= dt * 11 * open; else o.crank.rotation.x += (Math.round(o.crank.rotation.x / TAU) * TAU - o.crank.rotation.x) * Math.min(1, dt * 8);
      const D = o.gun && o.gun.D; if (D && D.barrels && m.spin) { o.sp = (o.sp || 0) + dt * m.spin * 40; D.barrels.rotation.z = o.sp; }
      if (o.fl.visible && (o.flT -= dt) <= 0) o.fl.visible = false;
      if (o.volt && near && Math.random() < dt * 5) { o.cr.updateWorldMatrix(true, false); arc(F, wp(o.cr, -0.15, 0.02, -0.28, _p), wp(o.cr, 0.15, 0.02, -0.28, _r), 0.014); }
      if (o.mag) { const on = m.pull > 0; o.ms = (o.ms || 1) + ((on ? 14 : 1.5) - (o.ms || 1)) * Math.min(1, dt * 6); o.mag.rotation.y += dt * o.ms * 0.5; o.r1.rotation.y -= dt * o.ms; if (on && near) { if (Math.random() < dt * 20) { o.mag.updateWorldMatrix(true, false); arc(F, wp(o.mag, 0.33, 0.3, 0, _p), wp(o.mag, -0.33, 0.3, 0, _r), 0.018); } drawIn(m, o, dt, F); } }
    },
    fence(m, o, dt, t, near, F, grow) {
      const n = o.posts.length - 1, k = 1 - Math.pow(1 - grow, 3); o.posts.forEach((p) => { p.g.position.y = p.y - (1 - k) * 1.3; }); const on = o.t > 0.34; o.wire.visible = o.hot.visible = on; for (const w of o.wheels) w.rotation.z += dt * 16;
      o.hotM.uniforms.uA.value = o.w * 1.5; if (!on || !near) return;
      if (Math.random() < dt * (3 + n * 1.5 + m.up * 3)) { const i = Math.floor(Math.random() * n), y = [0.42, 0.78, 1.14][Math.floor(Math.random() * 3)], u = Math.random() * 0.6, a = o.posts[i], b = o.posts[i + 1]; o.in.updateWorldMatrix(true, false); arc(F, wp(o.in, a.x + (b.x - a.x) * u, a.y + y, 0, _p), wp(o.in, a.x + (b.x - a.x) * (u + 0.3 + Math.random() * 0.1), b.y + (Math.random() < 0.25 ? 0.42 + Math.random() * 0.7 : y), 0, _r), 0.02, Math.random() < 0.3 ? 1 : 0); }
      if (Math.random() < dt * 1.2) { const a = o.posts[Math.floor(Math.random() * (n + 1))]; o.in.updateWorldMatrix(true, false); wp(o.in, a.x, a.y + 1.41, 0, _p); arc(F, _p, wp(o.in, a.x + rs(0.25), a.y + 1.5 + Math.random() * 0.2, rs(0.25), _r), 0.012); F.sparks(_p, null, 2, 0xcfe0ff, 2.5); }
    },
    supply(m, o, dt, t, near, F) {
      const P = G.player, on = !m.foe && P && !P.dead && Math.hypot(P.pos.x - m.pos.x, P.pos.z - m.pos.z) <= m.n.r; o.sp = (o.sp || 1.5) + ((on ? 7 : 2) - (o.sp || 1.5)) * Math.min(1, dt * 2); o.rot.rotation.y += dt * o.sp; o.top.rotation.y -= dt * o.sp * 0.4;
      o.pumps.forEach((p, i) => { p.position.y = 0.1 + 0.05 * Math.sin((o.ph = o.ph || 0) + i * TAU / 3); }); o.ph += dt * o.sp * 1.1; o.needle.rotation.z = -(-0.9 + 0.22 * o.sp + Math.sin(t * 17) * 0.03); o.core.scale.setScalar(0.034 + 0.008 * Math.sin(t * (on ? 9 : 3)));
      if (o.coil && near && Math.random() < dt * 7) { const a = Math.random() * TAU, r = 0.35 + Math.random() * 0.35; arc(F, _p.set(m.pos.x + Math.cos(a) * 0.26, m.pos.y + 1.74, m.pos.z + Math.sin(a) * 0.26), _r.set(m.pos.x + Math.cos(a + rs(0.5)) * (0.26 + r), m.pos.y + 1.74 + rs(0.35), m.pos.z + Math.sin(a + rs(0.5)) * (0.26 + r)), 0.016); }
    },
    jump(m, o, dt, t, near, F) {
      const s = m.sT !== undefined && t >= m.sT ? t - m.sT : 9, k = s < 0.06 ? s / 0.06 : s < 0.9 ? Math.exp(-(s - 0.06) * 6) * Math.cos((s - 0.06) * 26) * 0.9 : 0, y = 0.1 + Math.max(-0.035, k * 0.34) + (s > 0.9 ? Math.sin(t * 2.2) * 0.003 : 0); o.plate.position.y = y; for (const q of o.spr) q.scale.y = Math.max(0.1, (y - 0.05) / 0.1);
      if (o.volt && near && Math.random() < dt * 5) { const a = Math.random() * TAU, b = a + 0.5 + Math.random() * 0.5; arc(F, _p.set(m.pos.x + Math.cos(a) * 0.9, m.pos.y + 0.14, m.pos.z + Math.sin(a) * 0.9), _r.set(m.pos.x + Math.cos(b) * 0.9, m.pos.y + 0.16, m.pos.z + Math.sin(b) * 0.9), 0.016); }
    },
    wall(m, o, dt, t, near, F, grow) {
      const u = o.pm.uniforms; for (const s of o.segs) { const k = c01(grow * 1.5 - (s.i % 2) * 0.3); s.g.position.y = s.y - (1 - (1 - Math.pow(1 - k, 3))) * 0.95; } for (const e of o.ends) e.scale.y = 0.35 + 0.65 * (1 - Math.pow(1 - grow, 3));
      u.uUp.value = sm(0.2, 0.62, o.t) * 1.02; u.uHp.value = c01(m.hp / m.max); for (const h of u.uH.value) h.z = Math.max(0, h.z - dt * 2.6);
      if (m.f === 'jump') { const k = flung(m, t); for (const s of o.segs) s.ex.position.z = -Math.max(-0.1, k * 0.32); }
      if (m.f === 'fence' && near && o.t > 0.5 && Math.random() < dt * 8) { const q = o.segs[Math.floor(Math.random() * o.segs.length)], y = Math.random() < 0.5 ? 0.3 : 0.72, x = rs(0.3); q.g.updateWorldMatrix(true, false); arc(F, wp(q.g, x - 0.2, y, -0.16, _p), wp(q.g, x + 0.2, Math.random() < 0.3 ? 1.02 - y : y, -0.17, _r), 0.018); }
    },
    magnet(m, o, dt, t, near, F) {
      const iv = m.n.iv || 5, on = m.pull > 0, w = m.idle ? 0.25 : c01(1 - m.t / iv), sp = on ? 16 : 1.2 + w * w * 9; o.sp = (o.sp || 1) + (sp - (o.sp || 1)) * Math.min(1, dt * (on ? 14 : 3)); o.head.rotation.y += dt * o.sp * 0.5;
      o.r1.rotation.x = Math.sin(t * 0.7) * 0.18; o.r1.rotation.y -= dt * o.sp; o.u1.rotation.set(1.05 + Math.sin(t * 0.9) * 0.1, o.u1.rotation.y + dt * o.sp * 0.8, 0); o.u2.rotation.set(-0.8, o.u2.rotation.y - dt * o.sp * 0.6, 0.3);
      o.core.scale.setScalar(0.055 + 0.05 * w + (on ? 0.05 + rs(0.012) : 0)); o.core.material = m.foe ? mats().red : on ? mats().blue : mats().lamp;
      if (near && (on ? Math.random() < dt * 26 : w > 0.6 && Math.random() < dt * 5)) { const a = Math.random() * TAU; arc(F, _p.set(m.pos.x + Math.cos(a) * 0.33, m.pos.y + 1.5, m.pos.z + Math.sin(a) * 0.33), _r.set(m.pos.x, m.pos.y + 1.22, m.pos.z), 0.02); }
      if (o.plate) { const y = 0.1 + Math.max(-0.05, flung(m, t) * 0.4); o.plate.position.y = y; for (const q of o.spr) q.scale.y = Math.max(0.1, (y - 0.02) / 0.1); }
      if (on && near) { // (dust and shreds of light drawn in along the floor)
        o.ac = (o.ac || 0) + dt * 90; for (; o.ac > 1; o.ac--) { const a = Math.random() * TAU, r = 2.5 + Math.random() * (o.rr - 2.5), c = Math.cos(a), s = Math.sin(a), v = r / 0.32; F.streak.spawn(m.pos.x + c * r, m.pos.y + 0.15 + Math.random() * 1.5, m.pos.z + s * r, -c * v, 1.0 + rs(0.6), -s * v, 0.26, 0.018, 0.95, 0.62, 0.34, 0, 0); if (Math.random() < 0.3) F.norm.spawn(m.pos.x + c * r, m.pos.y + 0.12, m.pos.z + s * r, -c * v * 0.5, 0.3, -s * v * 0.5, 0.5, 0.25, 0.9, 0.5, 0.46, 0.41, 0.2, 0, 1.5); }
      }
    },
  };

  // ================================================================ what happens to them
  EF.muzzle = function (m) { const o = m.fx; if (!o || !o.gun) return V(m.pos.x - Math.sin(m.ay) * 0.7, m.pos.y + 1.22, m.pos.z - Math.cos(m.ay) * 0.7); place(m); o.head.rotation.y = m.ay - m.yaw; o.cr.rotation.x = m.ap; o.gun.g.updateWorldMatrix(true, false); return o.gun.mz.clone().applyMatrix4(o.gun.g.matrixWorld); };
  // (far: told by its owner's page - its tracer and its sound are made here. s: the numbers of the gun)
  EF.shot = function (m, s, mz, dir, far) {
    const o = m.fx, F = FX(); m.kick = 1; if (!o) return; const el = m.f === 'fence' || s.el === 'volt';
    if (s.flame) { flames(F, mz, dir, s); if (!(now() - (m.fT || -9) < 0.24 && now() >= m.fT)) { m.fT = now(); EF.snd('flame', mz); } return; }
    o.fl.visible = true; o.flT = 0.035; o.fl.rotation.z = Math.random() * TAU; const k = (s.proj ? 1.4 : s.pellets > 3 ? 1.5 : 1) * (0.8 + Math.random() * 0.4); o.fl.scale.setScalar(k);
    if (!(now() - (o.li || -9) < 0.07 && now() >= o.li)) { o.li = now(); F.flash(mz, el ? 0xa8c4ff : WARM, 16, 0.05, 7); }
    if (Math.random() < 0.5) F.smoke(mz, 1, 0.18, 0x8a8680, 0.5, 0.6); if (el) arc(F, mz, _p.copy(mz).addScaledVector(dir, 0.5).add(_r.set(rs(0.15), rs(0.15), rs(0.15))), 0.016);
    if (!s.proj && F.casing) { o.head.updateWorldMatrix(true, false); wp(o.head, 0.05, 0.05, 0, _p); _r.set(Math.cos(m.ay) * 1.8 + rs(0.4), 1.6 + Math.random(), -Math.sin(m.ay) * 1.8 + rs(0.4)); F.casing(_p, _r, s.pellets > 3 ? 'shell' : 'small'); }
    if (far && !s.proj) { const h = G.world.raycast(mz, dir, 60), e = G.enemies.raycastAll ? G.enemies.raycastAll(mz, dir, h ? h.t : 25, null, 0)[0] : null; F.tracer(mz, V().copy(mz).addScaledVector(dir, e ? e.t : h ? h.t : 25), el ? 0xb8d0ff : 0xffd8a0, 0.02, 0.05); }
    gunSound(m, s, mz);
  };
  function gunSound(m, s, p) {
    const S = G.sfx, d = m.w ? m.w.def : null; if (!d || !S) return; const k = s.sound || d.sound || d.arch;
    if (s.proj || /^(rocket|gl|crossbow|harpoon|rail)$/.test(k)) S.launcher(s.proj && !/^(rocket|gl|crossbow|harpoon|rail)$/.test(k) ? (d.arch === 'gl' ? 'gl' : d.arch === 'crossbow' ? 'crossbow' : 'rocket') : k, p); else S.gun(k, { pos: p, suppressed: !!s.silent });
  }
  function flames(F, p, d, s) { const v = (s.range || 9) / 0.42; for (let i = 0; i < 3; i++) F.flame.spawn(p.x, p.y, p.z, d.x * v + rs(1.3), d.y * v + rs(0.9) + 0.4, d.z * v + rs(1.3), 0.36 + Math.random() * 0.14, 0.12, 1.1 + Math.random() * 0.6, 1, 0.75, 0.5, 0.85, -1.5, 1.2); }
  EF.reload = function (m) { if (!m.fx) return; };
  EF.hurt = function (m) { const o = m.fx; if (!o) return; if (!(o.hT > now() - 0.12 && o.hT <= now())) { o.hT = now(); EF.snd('hurt', m.pos); } };
  EF.stop = function (m, at, dir, plate) {
    const F = FX(), o = m.fx; if (!o) return; const back = _r.copy(dir).negate();
    if (!plate && o.pm) { const c = Math.cos(m.yaw), s = -Math.sin(m.yaw), x = (at.x - m.pos.x) * c + (at.z - m.pos.z) * s, y = at.y - m.pos.y; if (y > 0.92) { const h = o.pm.uniforms.uH.value[o.hits++ % 4]; h.set(x + m.len / 2, y - 0.94, 1, 0); F.sparks(at, back, 5, 0xffb868, 3); EF.snd('pane', at); return; } }
    F.sparks(at, back, 9, 0xffd090, 5); EF.snd('plate', at);
  };
  EF.mend = function (m, p) { const F = FX(); F.sparks(p, null, 12, 0xffd8a0, 5); F.flash(p, WARM, 10, 0.08, 5); if (m.fx) m.fx.w = 0.5; };
  EF.upgrade = function (m) { const F = FX(), o = m.fx; if (!o) return; stage(o, m); o.w = 1; const n = Math.max(1, Math.round((m.len || 0) / 1.5)), c = Math.cos(m.yaw), s = -Math.sin(m.yaw); for (let i = 0; i < n; i++) { const x = n > 1 ? ((i + 0.5) / n - 0.5) * m.len : 0; F.sparks(_p.set(m.pos.x + c * x, m.pos.y + EN().BY[m.k].h * 0.6, m.pos.z + s * x), null, 12, 0xffc878, 5); } F.flash(_p.set(m.pos.x, m.pos.y + 1, m.pos.z), WARM, 18, 0.15, 7); F.ring(m.pos, m.len ? 1.6 : 1.3, 0xffb060, 0.3); };
  EF.land = function (m) { const F = FX(), n = Math.max(1, Math.round((m.len || 0) / 1.5)), c = Math.cos(m.yaw), s = -Math.sin(m.yaw); for (let i = 0; i < n; i++) { const x = n > 1 ? ((i + 0.5) / n - 0.5) * m.len : 0; F.dust(_p.set(m.pos.x + c * x, m.pos.y + 0.05, m.pos.z + s * x), Y, 0x8a8070, 6); F.sparks(_p.setY(m.pos.y + 0.15), null, 4, 0xffc878, 4); } };
  EF.fuse = function (m) { const F = FX(), o = m.fx; _p.set(m.pos.x, m.pos.y + 0.9, m.pos.z); F.sparks(_p, null, 26, 0xffd090, 7); F.flash(_p, WARM, 34, 0.2, 10); F.ring(m.pos, 1.8, 0xffb060, 0.35); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; arc(F, _p.set(m.pos.x + Math.cos(a) * 0.7, m.pos.y + 0.2, m.pos.z + Math.sin(a) * 0.7), _r.set(m.pos.x, m.pos.y + 1.1, m.pos.z), 0.028); } if (o) o.w = 1; };
  EF.burst = function (p, r, chain) {
    const F = FX(); if (chain) { F.sparks(p, null, 16, 0xffb060, 8); F.flash(p, 0xff9a40, 34, 0.14, 9); F.ring(p, r, 0xffa050, 0.28); F.smoke(p, 4, 0.8, 0x3a3632, 1.2); for (let i = 0; i < 14; i++) F.flame.spawn(p.x, p.y, p.z, rs(6), rs(4) + 2, rs(6), 0.3 + Math.random() * 0.15, 0.4, 1.4, 1, 0.75, 0.5, 0.9, -1, 3); EF.snd('chain', p); return; }
    F.flash(p, 0xb0c8ff, 60, 0.2, 14); F.ring(p, r, 0xbcd4ff, 0.32); F.sparks(p, null, 24, 0xcfe0ff, 9); F.smoke(p, 6, 1, 0x3a3a3e, 1.4); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rs(0.3), k = r * (0.6 + Math.random() * 0.4); arc(F, p, V(p.x + Math.cos(a) * k, p.y + rs(0.6), p.z + Math.sin(a) * k), 0.05, 2); } EF.snd('burst', p);
  };
  let zT = 0, zN = 0;
  EF.zap = function (m, e, first) {
    const F = FX(), o = m.fx; if (!e || !e.centerPos) return; const c = e.centerPos(), t = performance.now(); if (t - zT > 60) { zT = t; zN = 0; } if (++zN > 5) return; if (o) o.w = first ? 1 : Math.max(o.w, 0.4);
    if (o && o.posts) { const s = Math.cos(m.yaw), q = -Math.sin(m.yaw), x = (c.x - m.pos.x) * s + (c.z - m.pos.z) * q; const L = o.posts.slice().sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x)).slice(0, first ? 2 : 1); for (const p of L) arc(F, V(m.pos.x + s * p.x, m.pos.y + p.y + 0.42 + Math.floor(Math.random() * 3) * 0.36, m.pos.z + q * p.x), c, first ? 0.05 : 0.026, first ? 2 : 0); }
    else if (m.k === 'wall') { const s = Math.cos(m.yaw), q = -Math.sin(m.yaw), x = Math.max(-m.len / 2, Math.min(m.len / 2, (c.x - m.pos.x) * s + (c.z - m.pos.z) * q)); arc(F, V(m.pos.x + s * x, m.pos.y + (Math.random() < 0.5 ? 0.3 : 0.72), m.pos.z + q * x), c, first ? 0.05 : 0.026, first ? 2 : 0); }
    else arc(F, V(m.pos.x, m.pos.y + (m.k === 'magnet' ? 1.2 : m.k === 'supply' ? 1.8 : 0.2), m.pos.z), c, 0.045, 1);
    if (F.arcsOn) F.arcsOn(c, 0.4, (e.height || 1.7) * 0.8, first ? 4 : 2, ARC); if (first) { F.sparks(c, null, 8, 0xcfe0ff, 5); F.flash(c, 0xa8c4ff, 20, 0.1, 7); EF.snd('zap', c); } else EF.snd('buzz', c);
  };
  EF.spring = function (m) { const F = FX(); F.dust(_p.set(m.pos.x, m.pos.y + 0.12, m.pos.z), Y, 0x8a8070, 8); F.ring(m.pos, 1.5, 0xffc890, 0.25); if (m.f === 'fence') for (let i = 0; i < 4; i++) { const a = Math.random() * TAU; arc(F, V(m.pos.x + Math.cos(a) * 0.9, m.pos.y + 0.15, m.pos.z + Math.sin(a) * 0.9), V(m.pos.x + rs(0.3), m.pos.y + 1.1, m.pos.z + rs(0.3)), 0.03, 1); } };
  // (a shot caught by the pull of a wall)
  EF.draw = function (m, p) { arc(FX(), _p.copy(p), _r.set(m.pos.x, m.pos.y + 1, m.pos.z), 0.02); EF.snd('draw', p); };
  EF.pull = function (m, r) { const o = m.fx; if (o) { o.w = 1; o.ac = 0; } FX().flash(_p.set(m.pos.x, m.pos.y + 1.3, m.pos.z), 0xffb070, 24, 0.25, r + 3); };
  EF.hop = function (m) { FX().dust(_p.set(m.pos.x, m.pos.y + 0.05, m.pos.z), Y, 0x8a8070, 5); EF.snd('hop', m.pos); };
  EF.stepDown = function (m) { FX().dust(_p.set(m.pos.x, m.pos.y + 0.05, m.pos.z), Y, 0x8a8070, 6); EF.snd('step', m.pos); };
  EF.puff = function (p) { FX().smoke(_p.set(p.x, p.y + 0.5, p.z), 5, 0.7, 0x6a6660, 0.8, 0.9); };

  // ================================================================ how they sound (js/audio.js A.make: pieces of noise and tone at a place)
  const ring = (k, f, g, d, t) => { for (const [a, b, c] of [[1, 1, 1], [2.32, 0.6, 0.8], [3.9, 0.35, 0.55], [5.7, 0.2, 0.35]]) k.tn({ t: k.t + (t || 0), f0: k.vr(f * a, 0.03), g: g * b, a: 0.001, d: d * c }); };
  const SND = {
    land: [0.7, 0.55, (k) => { k.nz({ buf: 'brown', f: [['lowpass', 500, 0.8, 120, 0.12]], g: 0.9, d: 0.14 }); ring(k, 240, 0.22, 0.2); k.nz({ t: k.t + 0.09, f: [['bandpass', 2400, 1.5]], g: 0.25, d: 0.03 }); ring(k, 640, 0.12, 0.12, 0.13); k.nz({ t: k.t + 0.22, f: [['bandpass', 3200, 2]], g: 0.3, d: 0.025 }); ring(k, 900, 0.1, 0.1, 0.23); }],
    take: [0.5, 0.45, (k) => { for (let i = 0; i < 4; i++) { k.nz({ t: k.t + i * 0.055, f: [['bandpass', 2000 + i * 350, 2]], g: 0.28, d: 0.025 }); ring(k, 520 + i * 90, 0.08, 0.08, i * 0.055); } k.nz({ buf: 'brown', t: k.t + 0.22, f: [['lowpass', 420]], g: 0.6, d: 0.1 }); }],
    fuse: [1.1, 0.6, (k) => { ring(k, 210, 0.25, 0.4); k.nz({ f: [['bandpass', 1400, 1, 4200, 0.35]], g: 0.3, a: 0.05, d: 0.35 }); k.tn({ t: k.t + 0.1, type: 'sawtooth', f0: 90, f1: 260, fd: 0.4, g: 0.1, a: 0.05, d: 0.45, lp: 900 }); ring(k, 480, 0.2, 0.5, 0.42); }],
    up: [0.7, 0.5, (k) => { for (let i = 0; i < 5; i++) k.nz({ t: k.t + i * 0.05, f: [['bandpass', 2600 + i * 120, 4]], g: 0.35, d: 0.018 }); ring(k, 560, 0.2, 0.32, 0.27); }],
    mend: [0.4, 0.45, (k) => { ring(k, 720, 0.26, 0.2); k.nz({ f: [['bandpass', 2800, 1.4]], g: 0.4, d: 0.03 }); }],
    break: [1.2, 0.8, (k) => { k.nz({ buf: 'brown', f: [['lowpass', 900, 0.7, 120, 0.3]], g: 1, d: 0.35 }); k.tn({ type: 'triangle', f0: 120, f1: 45, fd: 0.12, g: 0.6, d: 0.2 }); for (let i = 0; i < 6; i++) ring(k, k.vr(520, 0.5), 0.13, 0.2, 0.03 + i * 0.075); k.nz({ t: k.t + 0.05, f: [['highpass', 3000]], g: 0.2, d: 0.3 }); }],
    zap: [0.35, 0.5, (k) => { for (let i = 0; i < 6; i++) k.nz({ t: k.t + i * 0.028 + Math.random() * 0.01, f: [['bandpass', 2600 + Math.random() * 3200, 1.6]], g: 0.45, d: 0.014 }); k.tn({ type: 'sawtooth', f0: 104, g: 0.22, a: 0.002, d: 0.2, lp: 1800 }); k.nz({ f: [['highpass', 2500]], g: 0.25, d: 0.1 }); }],
    buzz: [0.16, 0.22, (k) => { k.tn({ type: 'sawtooth', f0: 100, g: 0.3, a: 0.01, d: 0.12, lp: 1500 }); k.nz({ f: [['bandpass', 3400, 1.2]], g: 0.2, d: 0.05 }); }],
    reload: [0.6, 0.4, (k) => { k.nz({ f: [['bandpass', 1800, 2]], g: 0.35, d: 0.03 }); ring(k, 420, 0.12, 0.1); for (let i = 0; i < 6; i++) k.nz({ t: k.t + 0.16 + i * 0.06, f: [['bandpass', 3000, 5]], g: 0.2, d: 0.012 }); }], loaded: [0.3, 0.45, (k) => { k.nz({ f: [['bandpass', 1500, 1.5]], g: 0.5, d: 0.035 }); ring(k, 380, 0.16, 0.1); k.nz({ t: k.t + 0.07, f: [['bandpass', 2600, 2]], g: 0.4, d: 0.025 }); }],
    charge: [0.6, 0.5, (k) => { k.nz({ buf: 'pink', f: [['bandpass', 900, 1.2, 3600, 0.22]], g: 0.35, a: 0.03, d: 0.24 }); k.tn({ type: 'triangle', f0: 260, f1: 620, fd: 0.2, g: 0.22, a: 0.01, d: 0.26 }); ring(k, 620, 0.16, 0.22, 0.2); }], draw: [0.3, 0.3, (k) => { k.tn({ type: 'sawtooth', f0: 420, f1: 150, fd: 0.14, g: 0.16, a: 0.005, d: 0.16, lp: 1200 }); k.nz({ f: [['bandpass', 1800, 1.4, 700, 0.12]], g: 0.2, d: 0.1 }); }],
    spring: [0.7, 0.6, (k) => { k.nz({ buf: 'pink', f: [['lowpass', 1400, 0.8, 300, 0.12]], g: 0.7, d: 0.12 }); k.tn({ type: 'triangle', f0: 150, f1: 420, fd: 0.12, g: 0.4, d: 0.3 }); for (let i = 0; i < 5; i++) k.tn({ t: k.t + 0.04 + i * 0.045, type: 'triangle', f0: 620 - i * 40, g: 0.13 * (1 - i / 6), a: 0.002, d: 0.045 }); }],
    pull: [1.0, 0.6, (k) => { k.tn({ type: 'sawtooth', f0: 70, f1: 190, fd: 0.5, g: 0.28, a: 0.03, d: 0.55, lp: 700 }); k.tn({ f0: 52, g: 0.5, a: 0.02, d: 0.6 }); k.nz({ buf: 'pink', f: [['bandpass', 420, 1, 1900, 0.5]], g: 0.4, a: 0.12, d: 0.4 }); k.nz({ t: k.t + 0.56, buf: 'brown', f: [['lowpass', 380]], g: 0.7, d: 0.12 }); ring(k, 170, 0.2, 0.3, 0.56); }],
    mirror: [0.35, 0.5, (k) => { ring(k, 980, 0.28, 0.24); k.nz({ f: [['bandpass', 3000, 1, 1200, 0.16]], g: 0.3, d: 0.14 }); }], deny: [0.25, 0.35, (k) => { k.nz({ f: [['bandpass', 900, 2]], g: 0.4, d: 0.03 }); k.nz({ t: k.t + 0.08, f: [['bandpass', 760, 2]], g: 0.4, d: 0.03 }); }],
    plate: [0.3, 0.4, (k) => { ring(k, k.vr(430, 0.15), 0.26, 0.16); k.nz({ f: [['bandpass', 2400, 1]], g: 0.35, d: 0.025 }); }], pane: [0.3, 0.34, (k) => { k.tn({ f0: k.vr(1500, 0.1), f1: 700, fd: 0.1, g: 0.16, d: 0.16 }); k.nz({ f: [['bandpass', 4200, 2, 1800, 0.1]], g: 0.3, d: 0.09 }); }], hurt: [0.2, 0.3, (k) => { ring(k, k.vr(340, 0.2), 0.22, 0.09); k.nz({ buf: 'pink', f: [['lowpass', 1500]], g: 0.4, d: 0.05 }); }],
    burst: [1.2, 0.9, (k) => { k.nz({ buf: 'brown', f: [['lowpass', 700, 0.8, 90, 0.4]], g: 1.2, d: 0.5 }); k.tn({ type: 'triangle', f0: 110, f1: 36, fd: 0.18, g: 0.8, d: 0.3 }); for (let i = 0; i < 9; i++) k.nz({ t: k.t + i * 0.03, f: [['bandpass', 2200 + Math.random() * 3600, 1.4]], g: 0.4 * (1 - i / 11), d: 0.016 }); }],
    chain: [0.7, 0.6, (k) => { k.nz({ buf: 'brown', f: [['lowpass', 900, 0.8, 140, 0.25]], g: 1, d: 0.28 }); k.tn({ type: 'triangle', f0: 130, f1: 50, fd: 0.12, g: 0.5, d: 0.18 }); }], flame: [0.34, 0.3, (k) => { k.nz({ buf: 'pink', f: [['bandpass', 700, 0.6]], g: 0.6, a: 0.05, d: 0.26 }); k.nz({ buf: 'brown', f: [['lowpass', 400]], g: 0.5, a: 0.05, d: 0.26 }); }],
    hop: [0.25, 0.3, (k) => { k.nz({ f: [['bandpass', 1300, 1.5, 2600, 0.1]], g: 0.35, a: 0.02, d: 0.1 }); ring(k, 300, 0.12, 0.08); }], step: [0.25, 0.4, (k) => { k.nz({ buf: 'brown', f: [['lowpass', 480]], g: 0.8, d: 0.08 }); ring(k, 260, 0.18, 0.1); }],
  };
  const last = {};
  EF.snd = function (n, p) { const s = SND[n]; if (!s || !G.sfx || !G.sfx.make) return; const t = performance.now(), g = n === 'buzz' ? 140 : n === 'flame' ? 200 : 45; if (t - (last[n] || 0) < g) return; last[n] = t; G.sfx.make(n === 'deny' ? null : p || null, s[0], s[1], s[2], 0.3); };

  // ================================================================ where one will stand
  const GG = {}, IDENT = { pos: V(), yaw: 0, up: 0, f: null, n: {}, foe: false };
  // (one of each, still, melted into one surface)
  // (f: as it is once joined with that one)
  function still(id, len, f) {
    const key = id + (f ? '+' + f : ''); if (GG[key]) return GG[key]; const m = Object.assign({}, IDENT, { k: id, len, f: f || null, w: null, ay: 0, ap: 0 }), w = G.world, o = { g: new THREE.Group(), in: new THREE.Group() }; o.g.add(o.in);
    if (id === 'fence') o.in.add(part('post')); else if (id === 'wall') { o.in.add(part('wallSeg')); if (SEG[f]) o.in.add(part(SEG[f])); } else { const f0 = w.floorBelow; MAKE[id](o, m); }
    if (id === 'gun') { o.fl.visible = false; o.u1.visible = o.u2.visible = false; o.slide.add(new THREE.Mesh(Ge.merge([rb(0.05, 0.1, 0.34, [0, 0.03, 0]), rod([0, 0.045, -0.15], [0, 0.045, -0.5], 0.016, 8), rb(0.04, 0.12, 0.05, [0, -0.05, -0.06])]), mats().dark)); } if (o.u1) o.u1.visible = o.u2.visible = false;
    o.g.updateMatrixWorld(true); const L = []; o.g.traverse((q) => { if (!q.isMesh) return; for (let p = q; p; p = p.parent) if (!p.visible) return; const g = q.geometry.index ? q.geometry.toNonIndexed() : q.geometry.clone(); g.applyMatrix4(q.matrixWorld); L.push(g); });
    const g = Ge.weld(Ge.merge(L)); g.userData.shared = true; return (GG[key] = g);
  }
  EF.ghost = function (id, f) {
    const g = new THREE.Group(), A = SC().ghostMat(false); if (id === 'fence' || id === 'wall') { for (let i = 0; i < 9; i++) { const q = new THREE.Mesh(still(id, 0, f), A); q.visible = false; g.add(q); } g.userData.bar = new THREE.Mesh(EF._bar || (EF._bar = Object.assign(new THREE.BoxGeometry(1, 1, 1), { userData: { shared: true } })), A); g.add(g.userData.bar); } else g.add(new THREE.Mesh(still(id), A));
    return g;
  };
  // (laid over one it can be joined with: that one is taken out of sight, and what the two would be stands there)
  EF.ghostFit = function (g, id, s) {
    const u = g.userData, q = s.fuse && EN().pairOf(id, s.fuse.k), key = q ? q.join('+') : '';
    if (s.fuse) s.fuse.veil = now();
    if (u.as !== key) {
      u.as = key; if (u.one) { g.remove(u.one); u.one = null; }
      if (q) { const A = SC().ghostMat(!s.ok), o = (u.one = new THREE.Group()); if (q[0] === 'wall') { const b = EF.ghost('wall', SEG[q[1]] && q[1]); o.add(b); if (q[1] === 'supply') o.add((b.userData.end = new THREE.Mesh(melted('wallTank'), A))); o.userData.band = b; } else o.add(new THREE.Mesh(still(q[0], 0, q[1]), A)); o.traverse((x) => { if (x.isMesh) x.material = A; }); g.add(o); }
      for (const c of g.children) if (c !== u.one) c.visible = !q;
    }
    if (q) { const b = u.one.userData.band; if (b) { fit(b, 'wall', s); if (b.userData.end) b.userData.end.position.set(s.len / 2 - 0.28, 0, 0); } return; }
    fit(g, id, s); if (u.bar) u.bar.visible = true;
  };
  const melted = (name) => GG[name] || (() => { const L = []; part(name).traverse((x) => { if (x.isMesh) L.push(x.geometry.index ? x.geometry.toNonIndexed() : x.geometry.clone()); }); const g = Ge.weld(Ge.merge(L)); g.userData.shared = true; return (GG[name] = g); })();
  function fit(g, id, s) {
    const bar = g.userData.bar; if (!bar) return; const n = id === 'fence' ? Math.max(1, Math.round(s.len / 2)) : Math.max(1, Math.round(s.len)), N = id === 'fence' ? n + 1 : n, c = Math.cos(s.yaw), z = -Math.sin(s.yaw), m = { pos: s.at };
    const Q = g.children.filter((q) => q !== bar && q !== g.userData.end && q !== g.userData.one); Q.forEach((q, i) => { q.visible = i < N; if (!q.visible) return; const x = id === 'fence' ? (i / n - 0.5) * s.len : ((i + 0.5) / n - 0.5) * s.len; q.position.set(x, fy(m, s.at.x + c * x, s.at.z + z * x), 0); q.scale.x = id === 'wall' ? s.len / n : 1; });
    if (id === 'fence') { bar.position.set(0, 0.78, 0); bar.scale.set(s.len, 0.7, 0.02); } else { bar.position.set(0, 1.5, 0); bar.scale.set(s.len, 1.12, 0.03); }
  };

  // ================================================================ the arms
  if (CH && CA) {
    const { fist } = CH, once = (fn) => { let o = null; return () => o || (o = fn()); }, REST_Q = [-0.4, 0.1, 0.5];
    const hand = (name, s) => once(() => { const g = new THREE.Group(), p = part(name); if (s) p.scale.setScalar(s); g.add(p); return CH.quiet(g); });
    const pack = once(() => { const g = new THREE.Group(); g.add(part('pack')); lamp(g, -0.05, 0.05, 0.103, 0.008); return CH.quiet(g); });
    // (held by the bar at each side: laid between the two fists, in the view's own space)
    const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), g1 = V(), g2 = V(), ax = V(), ay = V(), az = V(), sc = V();
    const between = (c, rig, tilt, up) => {
      const o = c.prop; if (!o || !rig || !rig.L || !rig.R) return; o.matrixAutoUpdate = false; const root = rig.L.g.parent; root.updateWorldMatrix(true, false);
      for (const [a, v] of [[rig.R, g1], [rig.L, g2]]) { a.hand.updateWorldMatrix(true, false); root.worldToLocal(a.hand.localToWorld(v.set(0.008, -0.052, -0.076))); }
      ax.subVectors(g1, g2); const w = ax.length() || 1; ax.divideScalar(w); az.set(0, Math.sin(tilt || 0), Math.cos(tilt || 0)); ay.crossVectors(az, ax).normalize(); az.crossVectors(ax, ay); _m2.makeBasis(ax, ay, az); _m2.scale(sc.setScalar(w / 0.296)); _m2.setPosition(g1.add(g2).multiplyScalar(0.5).addScaledVector(ay, up || 0));
      _m1.copy(rig.L.hand.matrixWorld).invert().multiply(root.matrixWorld); o.matrix.multiplyMatrices(_m1, _m2); o.matrixWorldNeedsUpdate = true;
    };
    const SL = Object.assign(fist([0.135, -0.265, -0.46], [0.02, 0.12, -1], [0.42, -0.46, -0.2]), { f: 'hold' }), SR = Object.assign(fist([0.155, -0.27, -0.455], [0.0, 0.12, -1], [0.42, -0.47, -0.18]), { f: 'hold' });
    CH.move('en_aim', { take: 0.26, prop: pack, a: SL, start: { p: [0.17, -0.58, -0.3], q: SL.q, f: 'relax' }, from: { p: [0.14, -0.44, -0.4], q: SL.q, f: 'relax' },
      off: { a: SR, start: { p: [0.19, -0.6, -0.3], q: SR.q, f: 'relax', el: SR.el }, from: { p: [0.17, -0.45, -0.38], q: SR.q, f: 'relax', el: SR.el } }, tick: (c, t, rig) => between(c, rig, 0.22), sway: 0.004, shake: [0.0008, 0.0008, 0.0008], body: { a: { d: 0.016, p: -0.01 } } });
    // let go: thrown forward and down where it will stand, both hands open after it
    CA.move('en_set', () => {
      const r = 0.14, k = (a) => [{ t: 0, p: a.p, q: a.q, f: a.f, el: a.el }, { t: 0.05, p: [a.p[0], a.p[1] + 0.035, a.p[2] + 0.03], e: 'o' }, { t: r, p: [a.p[0] + 0.005, a.p[1] - 0.045, a.p[2] - 0.15], q: a.q, f: a.f, el: a.el, e: 'i', on: true }, { t: r + 0.09, p: [a.p[0] + 0.06, a.p[1] - 0.05, a.p[2] - 0.15], f: 'splay', e: 'o' }, { t: 0.4, p: [a.p[0] + 0.08, a.p[1] - 0.12, a.p[2] + 0.02], f: 'relax', e: 's' }, { t: 0.66, p: 'rest', q: REST_Q, f: 'rest', e: 'i' }];
      return { dur: 0.66, rel: r, hit: r, release: true, both: true, prop: pack, relP: [0, -0.3, -0.7], main: k(SL), off: k(SR), tick: (c, t, rig) => { if (c.prop) c.prop.visible = t < r; between(c, rig, 0.22 - 0.5 * sm(0.05, r, t)); }, body: [{ t: 0, d: 0.016, p: -0.01 }, { t: r + 0.02, d: 0.06, p: -0.06, f: 0.05 }, { t: 0.38, d: 0.018, p: -0.014, f: 0.012 }, { t: 0.66 }], jolt: [[r, 0.05]], snd: [[0, 'cl', 1], [0.03, 'sw', 0.18, 0.16]] };
    });
    // made better: a ratchet put to it with the free hand, two hard turns and a last short one
    CA.move('en_fix', () => { const F = CA.KIT.gripFist ? CA.KIT.gripFist() : 'hold', q = (a) => fist([0.13 + a * 0.045, -0.2 - Math.abs(a) * 0.02, -0.54], [-0.75 + a * 0.75, 0.62, -0.5], [0.42, -0.44, -0.12]), at = (t, a, e) => Object.assign({ t, f: F, e }, q(a));
      return { dur: 0.86, hit: 0.16, prop: hand('tool', 1.15), main: [{ t: 0, p: [0.26, -0.52, -0.3], q: q(0).q, f: F, el: [0.42, -0.5, -0.05] }, at(0.13, -0.6, 'o'), at(0.24, 1, 'i'), at(0.34, -0.6, 's'), at(0.45, 1, 'i'), at(0.54, -0.2, 's'), at(0.61, 0.8, 'i'), { t: 0.86, p: [0.27, -0.56, -0.3], q: q(0).q, f: F, el: [0.42, -0.5, -0.05], e: 'i' }],
        tick: (c, t) => { const o = c.prop; if (!o) return; o.visible = t > 0.02 && t < 0.84; o.position.set(0.008, -0.052, -0.076); o.rotation.set(0, 0, -Math.PI / 2); }, body: [{ t: 0 }, { t: 0.14, d: 0.02, p: -0.02, f: 0.02 }, { t: 0.24, r: 0.008, d: 0.02, p: -0.02, f: 0.024 }, { t: 0.34, r: -0.004, d: 0.02, p: -0.02, f: 0.02 }, { t: 0.45, r: 0.009, d: 0.02, p: -0.022, f: 0.024 }, { t: 0.61, r: 0.005, d: 0.016, p: -0.016, f: 0.02 }, { t: 0.86 }], jolt: [[0.24, 0.03], [0.45, 0.035]], snd: [[0, 'cl', 0.8]] };
    });
    CA.table({ en_aim: { m: 'en_aim' }, en_set: { m: 'en_set' }, en_fix: { m: 'en_fix' } });
    const cs = CA.cast; CA.cast = function (id) { if (id === 'sk_build') return; return cs.apply(CA, arguments); }; // (engineer.js plays its own)
  }

  // ================================================================ seen from outside: the arms, of your own figure or another's (avatar.js, coop/body.js)
  // (t, the left arm: up, out, elbow; the right one the same, null: let be; the chest, the head)
  const ACT = {
    set: [[0, -0.9, 0.12, -1.3, -0.9, 0.12, -1.3, 0.1, 0.12], [0.08, -1.15, 0.1, -1.35, -1.15, 0.1, -1.35, 0.02, 0.1], [0.2, -0.75, 0.16, -0.25, -0.75, 0.16, -0.25, 0.5, 0.2], [0.42, -0.6, 0.24, -0.3, -0.6, 0.24, -0.3, 0.42, 0.22], [0.75, -0.5, 0.1, -0.6, -0.5, 0.1, -0.6, 0.05, 0]],
    fix: [[0], [1.02]],
  };
  // made better: down on a bent knee over it, the gun let down out of the way, the ratchet held out to it and put round: two hard turns
  // from the shoulder and a last short one, drawn back between them (the beats are en_fix's, a little slower: a whole body does it)
  // (t, the turn: -1 drawn back .. 1 home)
  const CRANK = [[0, 0], [0.2, -1], [0.32, 1], [0.44, -0.8], [0.57, 1], [0.68, -0.3], [0.77, 0.85], [0.86, 0.6], [1.02, 0]];
  const along = (K, t) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; return K[i][1] + (K[i + 1][1] - K[i][1]) * sm(K[i][0], K[i + 1][0], t); };
  EF.act = (w, id) => { if (w && ACT[id]) w._enP = { id, at: G.game.time, t: 0 }; };
  const going = (w) => { const a = w && w._enP; if (!a) return null; a.t = G.game.time - a.at; const K = ACT[a.id]; if (a.t >= 0 && a.t < K[K.length - 1][0]) return a; w._enP = null; return null; };
  EF.acting = (w) => !!going(w) || !!(w && w._enJ);
  const turn = (o, x, z, k, y) => { o.rotation.x += (x - o.rotation.x) * k; o.rotation.z += (z - o.rotation.z) * k; if (y !== undefined) o.rotation.y += (y - o.rotation.y) * k; };
  // the ratchet in the free hand of this figure
  function ratchet(J) { if (J.enT) return J.enT; const h = J.arms[0].hand; if (!h) return null; const g = new THREE.Group(), p = part('tool'); p.scale.setScalar(1.5); g.add(p); g.visible = false; h.add(g); return (J.enT = g); }
  const planted = (w) => { const v = w.vel; return v ? 1 - Math.min(1, Math.hypot(v.x || 0, v.z || 0) / 2) : 1; };
  function crank(J, a, w, dt) {
    const t = a.t, c = along(CRANK, t), on = sm(0, 0.15, t) * (1 - sm(0.84, 1.02, t)), k = Math.min(1, dt * 34) * on, low = planted(w) * k, L = J.arms[0], R = J.arms[1], T = ratchet(J);
    turn(L.sh, -1.12 - 0.14 * c, 0.12 + 0.34 * c, k, 0.25 * c); turn(L.el, -0.62 + 0.2 * c, 0, k);
    turn(R.sh, -0.25, -0.16, k); turn(R.el, -0.95, 0, k);
    turn(J.chest, 0.42 + 0.05 * Math.abs(c), 0, k, -0.2 + 0.2 * c); turn(J.head, 0.24, 0, k, 0.14 - 0.14 * c);
    if (low > 0.001 && J.legs) { J.body.position.y += (0.7 - J.body.position.y) * low; turn(J.body, 0.1, 0, low); const A = J.legs[0], B = J.legs[1]; turn(A.hip, -1.25, 0.06, low); turn(A.kn, 1.3, 0, low); turn(B.hip, -0.05, -0.08, low); turn(B.kn, 1.35, 0, low); }
    if (T) { T.visible = on > 0.25; T.position.set(0, -0.045, 0.03); T.rotation.set(1.75, 0, -0.55 * c); }
  }
  EF.pose = function (J, w, dt) {
    if (!w || !J || !J.chest) return; const a = going(w);
    if (!a || w.dead || a.id !== 'fix') { if (J.enT) J.enT.visible = false; w._enJ = null; if (w.dead) w._enP = null; if (!a || w.dead) return; }
    dt = Math.max(0, dt); if (a.id === 'fix') { w._enJ = J; crank(J, a, w, dt); return; }
    const K = ACT[a.id], end = K[K.length - 1][0];
    let i = 0; while (i < K.length - 2 && a.t > K[i + 1][0]) i++;
    const A = K[i], B = K[i + 1], u = sm(A[0], B[0], a.t), m = (j) => A[j] + (B[j] - A[j]) * u, k = Math.min(1, dt * 30) * (1 - sm(end - 0.2, end, a.t)), L = J.arms[0], R = J.arms[1];
    turn(L.sh, m(1), m(2), k); turn(L.el, m(3), 0, k); if (A[4] !== null) { turn(R.sh, m(4), -m(5), k); turn(R.el, m(6), 0, k); }
    turn(J.chest, m(7), 0, k); turn(J.head, m(8), 0, k);
  };

  // ================================================================ made ready with the area (warmup.js lateKit: at each area's start, one of each, out of sight)
  EF.kitObj = function () {
    const g = new THREE.Group(), w = G.world, P = G.player; if (!w || !P || (P.cls !== 'engineer' && !(EF.mateIs && EF.mateIs()))) return null;
    const run = (k, o) => { const m = Object.assign({}, IDENT, { k, len: k === 'fence' ? 2 : k === 'wall' ? 1 : 0, pos: V(0, -800, 0), ay: 0, ap: 0 }, o || {}), q = { g: new THREE.Group(), in: new THREE.Group() }; q.g.add(q.in); MAKE[k](q, m); if (q.fl) q.fl.visible = true; g.add(q.g); };
    run('gun', { f: 'fence' }); run('fence'); run('supply'); run('jump', { f: 'fence' }); run('wall'); run('magnet'); g.add(new THREE.Mesh(BALL, mats().red)); const r = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringMat(0xffffff)); g.add(r); g.traverse((o) => { o.frustumCulled = false; }); return g;
  };
  // (what these ask of the shared kit is this page's own: the others are told of the machine, not of each spark. js/coop/engsync.js)
  for (const k of ['drop', 'tick', 'shot', 'hurt', 'stop', 'mend', 'upgrade', 'land', 'fuse', 'burst', 'zap', 'spring', 'pull', 'hop', 'stepDown', 'puff', 'snd']) { const f = EF[k]; EF[k] = function () { return EF.quiet ? EF.quiet(() => f.apply(EF, arguments)) : f.apply(EF, arguments); }; }
})();
