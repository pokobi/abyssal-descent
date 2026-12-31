'use strict';
// 盾＆メイス: a mace in the right hand and a round shield in the left (data_weapons.js, mcat 'mace'). Here: the shapes and surfaces of the
// five (heads, hafts, shields), and what is theirs alone in a fight - what the shield has stopped goes into the next heavy blow, the third
// light blow is brought down on the ground, the bell of the crozier. The swing itself is in melee.js, the stance seen from outside in avatar.js.
(function () {
  const W = G.weapons, X = G.GFX, U = G.U, V = U.V, TAU = Math.PI * 2;
  const MC = (G.Mace = {}), KINDS = (MC.KINDS = ['mace', 'flange', 'mstar', 'silvermace', 'crozier']);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // ================================================================ shapes
  // (built at first asking from gfx.js's tools: +y up the weapon, its striking side to -z; a shield's face to -z)
  if (X && X.armKit) {
    const { MP, SH } = X.armKit(); let T = null; const kit = () => T || (T = X.armKit());
    // a turned shape with n lobes round it, k deep, w turns of twist over its height
    const lobed = (prof, n, k, seg, w) => {
      const g = X.Geo.lathe(prof, seg || n * 10), p = g.attributes.position, y0 = prof[0][1], y1 = prof[prof.length - 1][1];
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x) + (w || 0) * TAU * (y - y0) / (y1 - y0), s = 1 + k * (Math.abs(Math.cos(a * n / 2)) * 2 - 1.15); p.setXYZ(i, x * s, y, z * s); }
      g.computeVertexNormals(); return g;
    };
    // shades laid on a part by its corners: worn bright where it stands out, dark where dirt and tarnish stay
    const tint = (q, f) => {
      const p = q.g.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const v = f(p.getX(i) + q.at[0], p.getY(i) + q.at[1], p.getZ(i) + q.at[2]); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = v; }
      q.g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return q;
    };
    const ramp = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    // blades set round the head: [radius, height] outline, th thick
    const wings = (n, pts, th, holes) => { const o = []; for (let i = 0; i < n; i++) { const g = kit().ext(pts, th, th * 0.28, holes, 2); g.rotateY((i + 0.5) / n * TAU); o.push(g); } return o; };
    const straps = (y0, y1, x, w) => [0, 1].map((i) => kit().rbx(0.0032, y1 - y0, w, 0.0012, (i ? 1 : -1) * x, (y0 + y1) / 2, 0));
    const studs = (ys, x, r) => ys.flatMap((y) => [-1, 1].map((s) => kit().ball(r, [s * x, y, 0], [0.6, 1, 1])));

    // the iron mace of a village church: an ash haft, a cast head of eight blunt ribs, iron straps down the haft
    MP.mace = () => { const { mpart, hl, ringY, ball, wrapPts } = kit();
      return { tipY: 0.5, parts: [
        mpart('wood', hl([[0.0005, -0.1], [0.0165, -0.1], [0.0155, -0.06], [0.0148, 0.1], [0.0142, 0.25], [0.0155, 0.38], [0.0005, 0.38]], 0.92, 1.08)),
        mpart('wrap', hl(wrapPts(-0.066, 0.062, 0.0182, 9), 0.92, 1.08)),
        mpart('iron', [hl([[0.0005, -0.124], [0.013, -0.122], [0.0205, -0.112], [0.0205, -0.102], [0.017, -0.094], [0.0005, -0.094]], 1, 1, 20), ringY(0.07, 0.0168, 0.0032), ringY(0.33, 0.0168, 0.0036), ringY(0.352, 0.0178, 0.0042)].concat(straps(0.2, 0.35, 0.0158, 0.013))),
        mpart('dark', studs([0.216, 0.262, 0.308], 0.018, 0.0032)),
        tint(mpart('head', [lobed([[0.0005, 0.356], [0.021, 0.358], [0.026, 0.37], [0.04, 0.386], [0.0475, 0.408], [0.049, 0.426], [0.045, 0.448], [0.034, 0.466], [0.02, 0.474], [0.0005, 0.475]], 8, 0.13, 96), hl([[0.0005, 0.47], [0.014, 0.471], [0.0155, 0.479], [0.009, 0.486], [0.0095, 0.492], [0.0005, 0.503]], 1, 1, 16), ringY(0.362, 0.0215, 0.0045)]),
          (x, y, z) => { const r = Math.hypot(x, z), n = Math.abs(Math.cos(Math.atan2(z, x) * 4)); return y > 0.372 && y < 0.468 ? 0.5 + 1.5 * Math.pow(n, 5) : 0.8 + 0.7 * ramp(0.012, 0.022, r); }),
      ] }; };
    // the flanged mace: a haft of steel, six wings drawn to a point, a small acorn on top
    MP.flange = () => { const { mpart, hl, ringY, wrapPts } = kit(), w = [[0.008, 0.336], [0.021, 0.342], [0.031, 0.362], [0.0575, 0.396], [0.0605, 0.41], [0.0535, 0.42], [0.036, 0.446], [0.022, 0.468], [0.008, 0.474]];
      return { tipY: 0.51, parts: [
        mpart('steel', [hl([[0.0005, -0.1], [0.0112, -0.1], [0.0112, 0.35], [0.0005, 0.35]], 1, 1, 12), hl([[0.0005, -0.128], [0.012, -0.126], [0.021, -0.115], [0.0225, -0.107], [0.018, -0.097], [0.012, -0.094], [0.0005, -0.094]], 1, 1, 24), ringY(0.08, 0.0145, 0.004), ringY(0.2, 0.0125, 0.0028), ringY(0.212, 0.0125, 0.0028), ringY(0.33, 0.0145, 0.004)]),
        mpart('wrap', hl(wrapPts(-0.088, 0.074, 0.0165, 12), 0.94, 1.06)),
        mpart('brass', [ringY(-0.09, 0.0155, 0.0024), ringY(0.066, 0.016, 0.0022), ringY(0.322, 0.0135, 0.0022)]),
        tint(mpart('head', wings(6, w, 0.0074).concat([hl([[0.0005, 0.334], [0.0165, 0.336], [0.0185, 0.346], [0.0165, 0.4], [0.0175, 0.466], [0.0125, 0.48], [0.0145, 0.488], [0.0125, 0.498], [0.0005, 0.512]], 1, 1, 24)])),
          (x, y, z) => { const r = Math.hypot(x, z); return r < 0.02 ? 0.62 + 0.4 * ramp(0.47, 0.5, y) : 0.66 + 0.7 * ramp(0.026, 0.058, r); }),
      ] }; };
    // the morning star: a dark haft sleeved in iron, a forged ball set with spikes
    MP.mstar = () => { const { mpart, hl, ringY, wrapPts, spike } = kit(), C = 0.432, R = 0.0405, sp = [], up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), d = new THREE.Vector3(), N = 24;
      for (let i = 0; i < N; i++) { const y = 1 - (i + 0.5) / N * 1.86, a = i * 2.39996, r = Math.sqrt(Math.max(0, 1 - y * y)); d.set(Math.cos(a) * r, y, Math.sin(a) * r); if (i === 0) d.set(0, 1, 0); q.setFromUnitVectors(up, d);
        const L = i === 0 ? 0.046 : 0.034, g = spike(0.0092, L, [0, R + L / 2 - 0.003, 0], null, 6), c = hl([[0.0125, R - 0.004], [0.0118, R + 0.0022], [0.008, R + 0.004]], 1, 1, 12); for (const e of [g, c]) { e.applyQuaternion(q); e.translate(0, C, 0); sp.push(e); } }
      const ball = new THREE.SphereGeometry(R, 28, 20); ball.translate(0, C, 0);
      return { tipY: 0.51, parts: [
        mpart('darkWood', hl([[0.0005, -0.1], [0.0172, -0.1], [0.0155, -0.06], [0.015, 0.1], [0.0145, 0.3], [0.0155, 0.39], [0.0005, 0.39]], 0.94, 1.06)),
        mpart('leather', hl(wrapPts(-0.07, 0.066, 0.0184, 9), 0.94, 1.06)),
        mpart('blackSteel', [hl([[0.0005, -0.126], [0.014, -0.124], [0.0215, -0.113], [0.0215, -0.103], [0.0175, -0.095], [0.0005, -0.095]], 1, 1, 8), hl([[0.0168, 0.25], [0.0182, 0.254], [0.0172, 0.262], [0.0168, 0.37], [0.0225, 0.386], [0.0235, 0.396], [0.0005, 0.4]], 1, 1, 12), ringY(0.074, 0.0172, 0.0034), ringY(0.3, 0.0178, 0.0026), ringY(0.342, 0.0178, 0.0026)]),
        mpart('steel', studs([0.278, 0.32], 0.0178, 0.0034)),
        tint(mpart('head', [ball].concat(sp)), (x, y, z) => { const r = Math.hypot(x, y - C, z); return 0.66 + 0.75 * ramp(R + 0.001, R + 0.026, r); }),
      ] }; };
    // the silver mace: a fluted haft, eight scalloped wings pierced through, dark lines of niello, a bud on top
    MP.silvermace = () => { const { mpart, hl, ringY, wrapPts, ball } = kit(), hole = []; for (let i = 0; i < 14; i++) { const a = -i / 14 * TAU; hole.push([0.0365 + Math.cos(a) * 0.0068, 0.404 + Math.sin(a) * 0.0105]); }
      const w = [[0.008, 0.334], [0.02, 0.336], [0.025, 0.35], [0.034, 0.36], [0.047, 0.376], [0.0555, 0.394], [0.057, 0.408], [0.0505, 0.424], [0.039, 0.434], [0.031, 0.446], [0.027, 0.462], [0.017, 0.472], [0.008, 0.474]], beads = [];
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; beads.push(ball(0.0026, [Math.cos(a) * 0.0186, 0.322, Math.sin(a) * 0.0186])); }
      return { tipY: 0.53, parts: [
        mpart('silver', [lobed([[0.0005, 0.07], [0.0128, 0.07], [0.0125, 0.2], [0.0128, 0.32], [0.0005, 0.32]], 8, 0.075, 64, 0.55), hl([[0.0005, -0.134], [0.006, -0.132], [0.0085, -0.126], [0.014, -0.124], [0.022, -0.113], [0.0225, -0.106], [0.017, -0.096], [0.0005, -0.094]], 1, 1, 24), hl([[0.0125, 0.066], [0.0195, 0.07], [0.0205, 0.077], [0.0155, 0.084], [0.0125, 0.088]], 1, 1, 24), hl([[0.0125, 0.196], [0.0165, 0.2], [0.0165, 0.208], [0.0125, 0.212]], 1, 1, 24), hl([[0.0125, 0.308], [0.0178, 0.314], [0.0188, 0.322], [0.0178, 0.33], [0.0125, 0.338]], 1, 1, 24)].concat(beads)),
        mpart('leather', hl(wrapPts(-0.094, 0.066, 0.0168, 12), 0.94, 1.06)),
        mpart('niello', [ringY(0.077, 0.0207, 0.0011), ringY(0.204, 0.0167, 0.0011), ringY(-0.11, 0.0227, 0.0011)]),
        tint(mpart('head', wings(8, w, 0.0062, [hole]).concat([hl([[0.0005, 0.334], [0.0155, 0.336], [0.0165, 0.35], [0.0148, 0.4], [0.0155, 0.47], [0.0195, 0.476], [0.0195, 0.482], [0.011, 0.488], [0.0085, 0.494], [0.0145, 0.507], [0.012, 0.519], [0.0005, 0.532]], 1, 1, 28)])),
          (x, y, z) => { const r = Math.hypot(x, z); return r < 0.021 ? 0.5 + 0.5 * ramp(0.472, 0.49, y) : 0.6 + 0.58 * ramp(0.024, 0.052, r); }),
      ] }; };
    // the bishop's staff: gilt, sleeved in ivory, a great knop of eight lozenges to strike with, and over it the crook with a cross in its curl
    MP.crozier = () => { const { mpart, hl, ringY, ball, tubeR, wrapPts, rbx } = kit(), loz = [], crk = [], pts = [], CY = 0.545, CZ = -0.028;
      for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU, g = new THREE.OctahedronGeometry(0.0135, 0); g.scale(0.62, 1.25, 1); g.rotateY(-a); g.translate(Math.cos(a) * 0.0475, 0.397, Math.sin(a) * 0.0475); loz.push(g); }
      pts.push([0, 0.44, 0], [0, 0.475, 0.003], [0, 0.505, 0.012]);
      for (let i = 0; i <= 20; i++) { const t = i / 20, a = 0.25 + t * 5.6, r = 0.05 * (1 - 0.52 * t); pts.push([0, CY + Math.sin(a) * r - 0.004 * (1 - t), CZ + Math.cos(a) * r]); }
      for (let i = 1; i < 9; i++) { const a = 0.1 + i * 0.44; crk.push(ball(0.0048, [0, CY + Math.sin(a) * (0.058 - i * 0.0017), CZ + Math.cos(a) * (0.058 - i * 0.0017)], [0.8, 1.15, 1.15])); }
      const sl = (y0, y1) => hl([[0.0005, y0], [0.0128, y0], [0.0138, (y0 + y1) / 2], [0.0128, y1], [0.0005, y1]], 1, 1, 20), band = (y) => hl([[0.0125, y - 0.008], [0.0175, y - 0.005], [0.0188, y], [0.0175, y + 0.005], [0.0125, y + 0.008]], 1, 1, 24);
      return { tipY: 0.6, parts: [
        mpart('ivory', [sl(0.086, 0.196), sl(0.21, 0.318)]),
        mpart('gilt', [hl([[0.0005, -0.136], [0.006, -0.134], [0.0095, -0.128], [0.0155, -0.125], [0.0225, -0.114], [0.0225, -0.106], [0.0165, -0.096], [0.0005, -0.094]], 1, 1, 24), band(0.077), band(0.203), band(0.325)]),
        mpart('leatherW', hl(wrapPts(-0.094, 0.07, 0.0168, 12), 0.94, 1.06)),
        mpart('niello', [ringY(0.077, 0.019, 0.001), ringY(0.203, 0.019, 0.001), ringY(0.325, 0.019, 0.001)].concat([0.372, 0.422].map((y) => ringY(y, 0.0405, 0.0013)))),
        mpart('gilt', [tubeR(pts, (t) => 0.0095 * (1 - 0.5 * t), 10, 72), rbx(0.0055, 0.034, 0.0072, 0.0016, 0, CY, CZ), rbx(0.0055, 0.0072, 0.026, 0.0016, 0, CY + 0.004, CZ)].concat(crk)),
        tint(mpart('head', [lobed([[0.0005, 0.336], [0.016, 0.338], [0.0205, 0.348], [0.034, 0.364], [0.0425, 0.38], [0.0445, 0.397], [0.0425, 0.414], [0.034, 0.43], [0.021, 0.445], [0.0155, 0.456], [0.0005, 0.458]], 8, 0.055, 96)].concat(loz)), (x, y, z) => 0.55 + 0.6 * ramp(0.036, 0.055, Math.hypot(x, z))),
      ] }; };

    // ---- the shields: domed, some 80 cm across in the hand (melee.js W.SHIELD_SIZE); r in the measure of gfx.js's round shield
    const RIM = 0.196, dome = (r) => 0.004 + 0.026 * (1 - (r / RIM) * (r / RIM));
    const flat = (q) => { const p = q.g.attributes.position, uv = q.g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + (p.getX(i) + q.at[0]) / 0.4, 0.5 + (p.getY(i) + q.at[1]) / 0.4); return q; };
    const turned = (g) => { g.rotateX(-Math.PI / 2); return g; };   // (a height of +y comes out ahead, to -z)
    const shell = () => {
      const a = [], b = []; for (let i = 0; i <= 12; i++) { const r = Math.max(0.0005, RIM * (1 - i / 12)); a.push([r, dome(r)]); }
      for (let i = 0; i <= 10; i++) { const r = Math.max(0.0005, 0.192 * i / 10); b.push([r, dome(r) - 0.0095]); }
      return [flat(kit().mpart('face', turned(X.Geo.lathe(a, 72)))), flat(kit().mpart('back', turned(X.Geo.lathe(b, 64))))];
    };
    const rim = (r) => { const g = new THREE.TorusGeometry(0.194, r, 10, 80); g.scale(1, 1, 1.25); g.translate(0, 0, -0.002); return g; };
    // (the metal's grain runs round the rim, not across it: along the ring and over its section; a face over the seam is unwrapped)
    const round = (q) => {
      const p = q.g.attributes.position, uv = q.g.attributes.uv, a = [0, 0, 0];
      for (let i = 0; i + 2 < p.count; i += 3) {
        let far = true; for (let j = 0; j < 3; j++) { const x = p.getX(i + j) + q.at[0], y = p.getY(i + j) + q.at[1]; if (Math.hypot(x, y) < 0.18) far = false; a[j] = Math.atan2(y, x); if (j && a[j] - a[0] > Math.PI) a[j] -= TAU; else if (j && a[0] - a[j] > Math.PI) a[j] += TAU; }
        if (far) for (let j = 0; j < 3; j++) uv.setXY(i + j, a[j] * 9 / TAU, (p.getZ(i + j) + q.at[2] + Math.hypot(p.getX(i + j) + q.at[0], p.getY(i + j) + q.at[1])) * 7);
      }
      return q;
    };
    const boss = (prof, seg) => turned(kit().hl(prof, 1, 1, seg || 40));
    const around = (n, r, f, a0) => { const o = []; for (let i = 0; i < n; i++) { const a = (a0 || 0) + i / n * TAU; o.push(f(Math.cos(a) * r, Math.sin(a) * r, a)); } return o; };
    const rivets = (n, r, s, a0) => around(n, r, (x, y) => kit().ball(s, [x, y, -dome(r) - s * 0.2], [1, 1, 0.7]), a0);
    // (a flat piece laid on the dome: each corner put out as far as the face is there)
    const laid = (g, off) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - dome(Math.hypot(p.getX(i), p.getY(i))) - off); g.computeVertexNormals(); return g; };
    const pad = () => kit().mpart('pad', [kit().rbx(0.086, 0.082, 0.024, 0.007, 0, 0, -0.009)]);
    const padNails = () => kit().mpart('dark', [-1, 1].flatMap((i) => [-1, 0, 1].map((j) => kit().ball(0.0036, [i * 0.036, j * 0.032, 0.0035], [1, 1, 0.6]))));
    SH.mace = () => { const { mpart, rbx, ball } = kit();
      return { parts: shell().concat([
        round(mpart('rim', [rim(0.0085)].concat(around(8, 0.186, (x, y, a) => rbx(0.026, 0.03, 0.006, 0.002, x, y, -dome(0.186) - 0.0015, [0, 0, a]), Math.PI / 8)))),
        mpart('dark', rivets(8, 0.18, 0.0042, Math.PI / 8).concat(rivets(6, 0.06, 0.0045))),
        mpart('boss', boss([[0.0005, 0.022], [0.07, 0.024], [0.07, 0.0285], [0.052, 0.032], [0.046, 0.046], [0.03, 0.061], [0.0005, 0.067]])),
        mpart('batten', [0.098, -0.098].map((y) => rbx(0.3, 0.024, 0.012, 0.003, 0, y, -0.004))), mpart('rim', [0.098, -0.098].flatMap((y) => [-0.12, -0.05, 0.05, 0.12].map((x) => ball(0.0042, [x, y, 0.0025], [1, 1, 0.6])))),
        pad(), padNails()]) }; };
    SH.flange = () => { const { mpart, tubeR, rbx } = kit();
      return { parts: shell().concat([
        round(mpart('rim', [rim(0.0095)].concat(around(6, 1, (cx, cy) => tubeR([0.062, 0.1, 0.14, 0.186].map((r) => [cx * r, cy * r, -dome(r) - 0.001]), (t) => 0.0068 * (1 - 0.35 * t), 8, 10), Math.PI / 6)))),
        mpart('brass', rivets(12, 0.177, 0.0046, Math.PI / 12).concat(rivets(6, 0.068, 0.0042))),
        mpart('boss', [boss([[0.0005, 0.022], [0.076, 0.022], [0.076, 0.0275], [0.06, 0.031], [0.05, 0.044], [0.022, 0.06], [0.0125, 0.073], [0.0005, 0.079]], 6)].map((g) => { const h = g.toNonIndexed(); h.computeVertexNormals(); return h; })),
        mpart('batten', [rbx(0.026, 0.33, 0.007, 0.002, -0.075, 0, -0.004), rbx(0.026, 0.33, 0.007, 0.002, 0.075, 0, -0.004)]), pad(), padNails()]) }; };
    SH.mstar = () => { const { mpart, spike, rbx } = kit(), sp = around(8, 0.125, (x, y) => spike(0.0085, 0.03, [x, y, -dome(0.125) - 0.013], [-Math.PI / 2, 0, 0], 6));
      return { parts: shell().concat([
        round(mpart('rim', [rim(0.01)].concat(around(8, 0.125, (x, y) => { const g = boss([[0.0165, 0], [0.0155, 0.0036], [0.009, 0.0052], [0.0005, 0.0054]], 16); g.translate(x, y, -dome(0.125) + 0.001); return g; })))),
        mpart('steel', sp.concat(rivets(20, 0.176, 0.004))),
        mpart('boss', [boss([[0.0005, 0.022], [0.066, 0.024], [0.066, 0.029], [0.05, 0.033], [0.044, 0.046], [0.024, 0.06], [0.0005, 0.063]], 32), spike(0.014, 0.05, [0, 0, -0.082], [-Math.PI / 2, 0, 0], 8)]),
        mpart('batten', [0.098, -0.098].map((y) => rbx(0.3, 0.024, 0.012, 0.003, 0, y, -0.004))), pad(), padNails()]) }; };
    // (a cross whose arms widen outwards: the silver one's in line, the bishop's in gold)
    const crossArm = (r0, r1, w0, w1, th) => around(4, 0, (x, y, a) => { const g = kit().ext([[r0, -w0], [(r0 + r1) / 2, -(w0 * 0.62 + w1 * 0.38)], [r1, -w1], [r1 + 0.006, 0], [r1, w1], [(r0 + r1) / 2, w0 * 0.62 + w1 * 0.38], [r0, w0]], th, th * 0.3, null, 2); g.rotateZ(a); return laid(g, th * 0.5 + 0.0012); });
    SH.silvermace = () => { const { mpart } = kit(), ring = (r, t) => { const g = new THREE.TorusGeometry(r, t, 8, 72); g.translate(0, 0, -dome(r)); return g; };
      return { parts: shell().concat([
        round(mpart('rim', [rim(0.0095), ring(0.17, 0.0028), ring(0.078, 0.003)].concat(crossArm(0.07, 0.165, 0.0075, 0.021, 0.005)))),
        mpart('niello', [ring(0.1765, 0.0016)].concat(rivets(4, 0.128, 0.0062, Math.PI / 4))),
        mpart('boss', [turned(lobed([[0.0005, 0.022], [0.066, 0.024], [0.066, 0.03], [0.055, 0.034], [0.046, 0.048], [0.028, 0.061], [0.0125, 0.0655], [0.0005, 0.0665]], 12, 0.035, 96)), boss([[0.012, 0.064], [0.0125, 0.068], [0.0075, 0.0745], [0.0005, 0.0765]], 20)]),
        pad(), padNails()]) }; };
    SH.crozier = () => { const { mpart } = kit(), ring = (r, t) => { const g = new THREE.TorusGeometry(r, t, 8, 72); g.translate(0, 0, -dome(r)); return g; };
      const gar = new THREE.SphereGeometry(0.0165, 20, 12); gar.scale(1, 1, 0.6); gar.translate(0, 0, -0.0655);
      return { parts: shell().concat([
        round(mpart('rim', [rim(0.0105), ring(0.168, 0.0034)].concat(crossArm(0.066, 0.158, 0.0085, 0.028, 0.0062), rivets(24, 0.1795, 0.0036), around(4, 0.118, (x, y) => { const g = new THREE.OctahedronGeometry(0.0115, 0); g.scale(1, 1, 0.45); g.translate(x, y, -dome(0.118) - 0.001); return g; }, Math.PI / 4)))),
        mpart('boss', [boss([[0.0005, 0.022], [0.07, 0.023], [0.0705, 0.0285], [0.061, 0.031], [0.057, 0.037], [0.048, 0.041], [0.04, 0.054], [0.026, 0.0625], [0.0185, 0.0635], [0.0185, 0.0675], [0.016, 0.0675]], 48)]),
        mpart('garnet', gar), pad(), padNails()]) }; };
  }

  // ================================================================ surfaces
  // A shield's face and back are drawn once each: a picture of the colour and one of the height, the bumps worked out of the second
  const SURF = new Map(), SZ = 512;
  function surface(name) {
    if (SURF.has(name)) return SURF.get(name);
    const mk = () => { const c = document.createElement('canvas'); c.width = c.height = SZ; return c; }, A = mk(), B = mk(), c = A.getContext('2d'), h = B.getContext('2d', { willReadFrequently: true });
    let s = 11 + name.length * 37 + name.charCodeAt(0); const rr = () => ((s = (s * 16807) % 2147483647) / 2147483647), M = SZ / 2;
    h.fillStyle = 'rgb(128,128,128)'; h.fillRect(0, 0, SZ, SZ);
    const both = (f) => { f(c, 0); f(h, 1); };
    const blot = (n, r0, r1, cols, a) => { for (let i = 0; i < n; i++) { const x = rr() * SZ, y = rr() * SZ, r = r0 + rr() * (r1 - r0), g = c.createRadialGradient(x, y, 0, x, y, r), q = cols[Math.floor(rr() * cols.length)]; g.addColorStop(0, `rgba(${q},${a})`); g.addColorStop(1, `rgba(${q},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); } };
    const cuts = (n, hi, lo, deep) => { for (let i = 0; i < n; i++) { const a = rr() * TAU, x = rr() * SZ, y = rr() * SZ, l = 10 + rr() * rr() * 150, d = rr() < 0.24, ex = Math.cos(a) * l, ey = Math.sin(a) * l, bx = (rr() - 0.5) * 12, by = (rr() - 0.5) * 12; both((g, k) => { g.lineCap = 'round'; g.lineWidth = d ? 2.4 : 1; g.strokeStyle = k ? `rgba(20,20,20,${d ? deep : deep * 0.35})` : `rgba(${d ? hi : lo},${d ? 0.6 : 0.26})`; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + ex / 2 + bx, y + ey / 2 + by, x + ex, y + ey); g.stroke(); }); } };
    const dents = (n) => { for (let i = 0; i < n; i++) { const x = rr() * SZ, y = rr() * SZ, r = 6 + rr() * 20, g = h.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(70,70,70,0.4)'); g.addColorStop(1, 'rgba(128,128,128,0)'); h.fillStyle = g; h.fillRect(x - r, y - r, r * 2, r * 2); } };
    const circ = (r, w, col, ht) => both((g, k) => { g.lineWidth = w; g.strokeStyle = k ? `rgba(${ht},${ht},${ht},0.95)` : col; g.beginPath(); g.arc(M, M, r, 0, TAU); g.stroke(); });
    const planks = (n, cols) => {
      const w = SZ / n; for (let i = 0; i < n; i++) {
        const q = cols[Math.floor(rr() * cols.length)], v = 0.86 + rr() * 0.26, x0 = i * w; c.fillStyle = `rgb(${q.map((t) => Math.round(t * v)).join(',')})`; c.fillRect(x0, 0, w + 1, SZ); const lv = 122 + Math.round(rr() * 16); h.fillStyle = `rgb(${lv},${lv},${lv})`; h.fillRect(x0, 0, w + 1, SZ);
        const kx = x0 + w * (0.3 + rr() * 0.4), ky = rr() * SZ, kn = rr() < 0.55;
        for (let j = 0; j < 34; j++) { const gx = x0 + 2 + rr() * (w - 4), wb = 3 + rr() * 5, dk = rr() < 0.68, near = kn ? clamp(1 - Math.abs(gx - kx) / (w * 0.5), 0, 1) * (gx < kx ? -1 : 1) * 9 : 0; both((g, k) => { g.lineWidth = 0.8 + (j % 5 === 0 ? 1.4 : 0.4); g.strokeStyle = k ? (dk ? 'rgba(70,70,70,0.4)' : 'rgba(170,170,170,0.25)') : dk ? 'rgba(34,22,12,0.34)' : 'rgba(206,172,128,0.2)'; g.beginPath(); g.moveTo(gx, 0); g.bezierCurveTo(gx + wb * 0.4, SZ * 0.2, gx - wb * 0.5 + near, ky - 26, gx + near, ky); g.bezierCurveTo(gx + near, ky + 26, gx + wb * 0.3, SZ * 0.8, gx - wb * 0.3, SZ); g.stroke(); }); }
        if (kn) both((g, k) => { g.fillStyle = k ? 'rgba(96,96,96,0.8)' : 'rgba(40,24,12,0.8)'; g.beginPath(); g.ellipse(kx, ky, 5, 9, 0, 0, TAU); g.fill(); });
        both((g, k) => { g.fillStyle = k ? 'rgb(24,24,24)' : 'rgba(16,10,6,0.92)'; g.fillRect(x0 - 1.6, 0, 3.4, SZ); g.fillStyle = k ? 'rgba(170,170,170,0.5)' : 'rgba(220,186,140,0.16)'; g.fillRect(x0 + 2.4, 0, 2, SZ); });
      }
    };
    const metal = (base, cols, a) => { c.fillStyle = base; c.fillRect(0, 0, SZ, SZ); blot(80, 14, 84, cols, a); for (let i = 0; i < 1500; i++) { const an = rr() * TAU, r = 20 + rr() * 250, sp = 0.03 + rr() * 0.12; c.strokeStyle = rr() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'; c.lineWidth = 1; c.beginPath(); c.arc(M, M, r, an, an + sp); c.stroke(); } };
    const grime = (a) => { const g = c.createRadialGradient(M, M, SZ * 0.2, M, M, SZ * 0.5); g.addColorStop(0, `rgba(14,10,6,${a})`); g.addColorStop(0.2, 'rgba(14,10,6,0)'); g.addColorStop(0.76, 'rgba(14,10,6,0)'); g.addColorStop(1, `rgba(14,10,6,${a})`); c.fillStyle = g; c.fillRect(0, 0, SZ, SZ); };
    const WOOD = [[122, 90, 58], [110, 80, 50], [132, 98, 64], [102, 74, 48]], OLD = [[78, 56, 38], [70, 50, 34], [86, 62, 42]];
    let str = 2.2;
    if (name === 'mace') {
      planks(7, WOOD); { const p = mk(), g = p.getContext('2d');   // (the whitewashed cross, worn off where it has been struck and rubbed)
        g.fillStyle = 'rgba(206,196,170,0.9)'; g.fillRect(M - 27, 0, 54, SZ); g.fillRect(0, M - 27, SZ, 54); g.fillStyle = 'rgba(122,40,30,0.85)'; for (const o of [-34, 27]) { g.fillRect(M + o, 0, 7, SZ); g.fillRect(0, M + o, SZ, 7); } g.fillStyle = 'rgba(206,196,170,0.9)'; g.fillRect(M - 27, M - 27, 54, 54);
        g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${0.25 + rr() * 0.6})`; const x = rr() * SZ, y = rr() * SZ, e = Math.hypot(x - M, y - M) / M; if (rr() > 0.25 + e * 0.8) continue; g.beginPath(); g.ellipse(x, y, 1 + rr() * 4, 3 + rr() * 16, 0, 0, TAU); g.fill(); } c.drawImage(p, 0, 0); }
      cuts(110, '190,160,118', '32,22,14', 0.75); grime(0.6);
    } else if (name === 'flange') { metal('#7f858b', ['34,38,44', '150,156,162', '96,70,46'], 0.2); circ(222, 3, 'rgba(24,26,30,0.7)', 50); circ(212, 2, 'rgba(24,26,30,0.6)', 60); circ(108, 3, 'rgba(24,26,30,0.7)', 50); dents(46); cuts(130, '214,218,222', '180,186,192', 0.6); grime(0.55); }
    else if (name === 'mstar') { c.fillStyle = '#3a2a20'; c.fillRect(0, 0, SZ, SZ); blot(120, 10, 70, ['20,13,9', '92,66,48', '52,34,24'], 0.3); for (let i = 0; i < 5200; i++) { const x = rr() * SZ, y = rr() * SZ, r = 1 + rr() * 2.4; h.fillStyle = rr() < 0.5 ? 'rgba(88,88,88,0.4)' : 'rgba(164,164,164,0.34)'; h.beginPath(); h.arc(x, y, r, 0, TAU); h.fill(); }
      circ(204, 6, 'rgba(16,10,7,0.6)', 78); for (let i = 0; i < 96; i++) { const a = i / 96 * TAU, x = M + Math.cos(a) * 204, y = M + Math.sin(a) * 204; both((g, k) => { g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2 + 0.25); g.fillStyle = k ? 'rgb(200,200,200)' : '#8a7050'; g.fillRect(-4.6, -1.6, 9.2, 3.2); g.restore(); }); } cuts(90, '150,112,80', '18,12,8', 0.8); grime(0.6); str = 1.7; }
    else if (name === 'silvermace' || name === 'crozier') {
      const bp = name === 'crozier'; metal(bp ? '#c2c4c0' : '#aeb2b4', bp ? ['122,116,100', '232,232,226'] : ['58,60,66', '216,220,222', '92,84,70'], bp ? 0.14 : 0.2);
      if (bp) for (let i = 0; i < 48; i++) { const a = i / 48 * TAU + TAU / 96, r1 = i % 2 ? 206 : 188; both((g, k) => { g.lineWidth = i % 2 ? 2.4 : 1.6; g.strokeStyle = k ? 'rgba(52,52,52,0.95)' : 'rgba(46,42,34,0.6)'; g.beginPath(); g.moveTo(M + Math.cos(a) * 92, M + Math.sin(a) * 92); g.lineTo(M + Math.cos(a) * r1, M + Math.sin(a) * r1); g.stroke(); }); }
      else for (let q = 0; q < 4; q++) both((g, k) => { g.save(); g.translate(M, M); g.rotate(q * TAU / 4 + TAU / 8); g.lineWidth = 2.6; g.strokeStyle = k ? 'rgba(46,46,46,0.95)' : 'rgba(24,24,28,0.72)'; for (const m of [-1, 1]) { g.beginPath(); g.moveTo(104, 0); g.bezierCurveTo(120, 34 * m, 168, 46 * m, 190, 14 * m); g.bezierCurveTo(196, 2 * m, 182, -4 * m, 178, 8 * m); g.stroke(); g.beginPath(); g.moveTo(128, 22 * m); g.quadraticCurveTo(150, 60 * m, 128, 86 * m); g.quadraticCurveTo(114, 92 * m, 118, 78 * m); g.stroke(); } g.restore(); });
      dents(bp ? 12 : 24); cuts(bp ? 60 : 90, '238,240,240', '226,228,228', 0.45); grime(bp ? 0.42 : 0.58);
    } else if (name === 'bwood' || name === 'bdark') { planks(7, name === 'bwood' ? WOOD : OLD); cuts(40, '170,140,104', '30,20,12', 0.5); grime(0.55); }
    else if (name === 'bsteel') { metal('#565b61', ['22,24,28', '118,124,130', '84,58,38'], 0.26); dents(60); cuts(60, '150,156,160', '120,124,128', 0.4); grime(0.6); }
    else { const red = name === 'bred'; c.fillStyle = red ? '#54221e' : '#2c3444'; c.fillRect(0, 0, SZ, SZ); for (let y = 0; y < SZ; y += 4) for (let x = 0; x < SZ; x += 4) { const v = rr(), o = (x + y) % 8 ? 1 : 0; c.fillStyle = o ? `rgba(0,0,0,${0.1 + v * 0.14})` : `rgba(255,230,200,${0.03 + v * 0.07})`; c.fillRect(x, y, 4, 4); const g = o ? 104 : 152; h.fillStyle = `rgb(${g},${g},${g})`; h.fillRect(x, y, 3.4, 3.4); } blot(60, 20, 90, ['14,8,8', '140,110,90'], 0.18);
      circ(226, 8, red ? 'rgba(150,118,62,0.85)' : 'rgba(150,152,154,0.8)', 190); grime(0.5); str = 1.2; }
    // (the bumps: how steeply the height falls at each point)
    const im = h.getImageData(0, 0, SZ, SZ), D = im.data, H = new Float32Array(SZ * SZ); for (let i = 0; i < H.length; i++) H[i] = D[i * 4] / 255;
    for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) { const l = H[y * SZ + ((x + SZ - 1) % SZ)], r = H[y * SZ + ((x + 1) % SZ)], u = H[((y + SZ - 1) % SZ) * SZ + x], d = H[((y + 1) % SZ) * SZ + x], nx = (l - r) * str, ny = (d - u) * str, n = 1 / Math.sqrt(nx * nx + ny * ny + 1), i = (y * SZ + x) * 4; D[i] = (nx * n * 0.5 + 0.5) * 255; D[i + 1] = (ny * n * 0.5 + 0.5) * 255; D[i + 2] = (n * 0.5 + 0.5) * 255; D[i + 3] = 255; }
    h.putImageData(im, 0, 0);
    const map = new THREE.CanvasTexture(A), normalMap = new THREE.CanvasTexture(B); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = normalMap.anisotropy = 8;
    const o = { map, normalMap }; SURF.set(name, o); return o;
  }
  // what the five are made of besides the common ones. mk: a new material; sx: a surface of gfx.js as its maps; castM: cast iron in a colour.
  // Those named head and boss take on a glow as the shield stores what it has stopped (MC.glow): each model has its own
  // the heat as it lies in the metal: uneven, brighter in veins (a picture multiplied into the glow, so the shape and grain stay to be seen)
  let HEAT = null;
  function heat() {
    if (HEAT) return HEAT;
    const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); let s = 77; const rr = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, N, N);
    const spot = (x, y, r, q, a) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { const d = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); d.addColorStop(0, `rgba(${q},${q},${q},${a})`); d.addColorStop(1, `rgba(${q},${q},${q},0)`); g.fillStyle = d; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); } };
    for (let i = 0; i < 46; i++) spot(rr() * N, rr() * N, 8 + rr() * 22, rr() < 0.5 ? 20 : 235, 0.45);
    for (let i = 0; i < 9; i++) { let x = rr() * N, y = rr() * N, a = rr() * TAU; for (let j = 0; j < 26; j++) { spot(x, y, 3.4, 255, 0.5); a += (rr() - 0.5) * 1.1; x = (x + Math.cos(a) * 3 + N) % N; y = (y + Math.sin(a) * 3 + N) % N; } }
    HEAT = new THREE.CanvasTexture(c); HEAT.wrapS = HEAT.wrapT = THREE.RepeatWrapping; HEAT.colorSpace = THREE.SRGBColorSpace; return HEAT;
  }
  MC.mats = function (def, mk, sx, castM) {
    const st = (n) => sx('steel', n) || {}, k = def.model, n2 = new THREE.Vector2(1, 1);
    const silver = (v) => Object.assign({ color: 0xb6babc, metalness: 0.96, roughness: 0.4 }, st(0.4), v || {}), gilt = (v) => Object.assign({ color: 0xa8823c, metalness: 0.95, roughness: 0.46 }, st(0.35), v || {});
    const o = { silver: mk(silver()), gilt: mk(gilt()), brass: mk(Object.assign({ color: 0x8c6e3a, metalness: 0.9, roughness: 0.5 }, st(0.4))), niello: mk({ color: 0x1a1a1e, metalness: 0.5, roughness: 0.5 }), ivory: mk({ color: 0xb8a888, metalness: 0, roughness: 0.46 }), garnet: mk({ color: 0x4a0c10, metalness: 0.1, roughness: 0.12 }) };
    const vc = { vertexColors: true };
    // (cast iron as it is on a weapon in use: dark, its pits shallow, a dull shine on it - pale and deeply pitted it was taken for stone)
    const iron = (c) => { const m = castM(c); m.normalScale = new THREE.Vector2(0.32, 0.32); m.map = (sx('steel', 1) || {}).map || m.map; m.metalness = 0.96; m.metalnessMap = null; m.roughnessMap = null; m.roughness = 0.46; m.envMapIntensity = 1.5; return m; };
    o.head = k === 'mace' ? iron(0x6c7076) : k === 'mstar' ? mk(Object.assign({ color: 0x9a9da2, metalness: 0.92, roughness: 0.5 }, st(0.6))) : k === 'flange' ? mk(Object.assign({ color: 0xa2a6aa, metalness: 0.95, roughness: 0.4 }, st(0.5))) : k === 'silvermace' ? mk(silver({ color: 0xd0d4d6 })) : mk(gilt({ color: 0xc49a4c }));
    Object.assign(o.head, vc);
    const F = surface(k), B = surface({ mace: 'bwood', flange: 'bsteel', mstar: 'bdark', silvermace: 'bblue', crozier: 'bred' }[k]), metalF = k !== 'mace' && k !== 'mstar', drawn = (f, v) => mk(Object.assign({ color: 0xffffff, map: f.map, normalMap: f.normalMap, normalScale: n2 }, v));
    o.S = {
      face: drawn(F, metalF ? { metalness: 0.88, roughness: k === 'flange' ? 0.5 : 0.42 } : { metalness: 0, roughness: k === 'mstar' ? 0.66 : 0.8 }),
      back: drawn(B, k === 'flange' ? { metalness: 0.35, roughness: 0.62 } : { metalness: 0, roughness: 0.86 }),   // (the side held to you, seen in its own shadow: laid lighter)
      rim: k === 'mace' ? iron(0x63676c) : k === 'mstar' ? mk(Object.assign({ color: 0x34363a, metalness: 0.92, roughness: 0.5 }, st(0.6))) : k === 'flange' ? mk(Object.assign({ color: 0x8e9298, metalness: 0.95, roughness: 0.42 }, st(0.5))) : k === 'silvermace' ? mk(silver({ color: 0xc4c8ca, roughness: 0.36 })) : mk(gilt()),
      boss: k === 'mace' ? iron(0x73777c) : k === 'mstar' ? mk(Object.assign({ color: 0x5a5d62, metalness: 0.92, roughness: 0.5 }, st(0.6))) : k === 'flange' ? mk(Object.assign({ color: 0x9a9ea2, metalness: 0.95, roughness: 0.4 }, st(0.5))) : k === 'silvermace' ? mk(silver({ color: 0xc8ccce, roughness: 0.34 })) : mk(gilt({ color: 0xb48c42 })),
      batten: k === 'flange' ? castM(0x8a8c8c) : mk(Object.assign({ color: k === 'mstar' ? 0x3a281a : 0x6a4a30, roughness: 1 }, sx('walnut', 0.6) || {})),
      pad: mk(Object.assign({ color: 0x4a3222, roughness: 1 }, sx('leather', 1) || {})), niello: o.niello, brass: o.brass, garnet: o.garnet,
    };
    o.S.back.color.setScalar(1.8); o.charge = [o.head, o.S.boss]; for (const m of o.charge) { m.userData.mcharge = 1; m.emissiveMap = heat(); }
    return o;
  };

  // ================================================================ what the shield has stopped
  // Kept until the next heavy blow, which is up to twice as hard for it; full once half of the gauge's worth has been stopped. Lost when
  // the weapon is changed for another
  const FULL = 0.5, ST = { v: 0, who: null, show: 0, full: false };
  const own = () => { const P = G.player, m = P && P.melee; if (m !== ST.who) { ST.who = m; ST.v = 0; ST.show = 0; ST.full = false; } return !!m && m.def.mcat === 'mace'; };
  MC.clear = () => { ST.v = 0; ST.show = 0; ST.full = false; };
  MC.stored = () => (own() ? ST.v : 0);
  MC.store = (share) => { if (!own()) return; ST.v = Math.min(1, ST.v + share / FULL); if (ST.v >= 1 && !ST.full) { ST.full = true; G.sfx.maceFull && G.sfx.maceFull(); } };
  MC.take = () => { if (!own()) return 1; const k = 1 + ST.v; ST.v = 0; ST.full = false; return k; };
  // the glow of it on a model (its head and the boss of its shield): the metal lit from within, old gold to white-gold, breathing once full
  const LIT = new THREE.Color(0xff7a22);
  MC.glow = function (root, k) {
    if (!root || !root.userData.charge) return;
    const v = k <= 0.002 ? 0 : (0.05 + 0.6 * k * k) * (k >= 0.98 ? 1 + 0.22 * Math.sin(G.game.time * 5) : 1);
    if (root.userData.lit === v) return; root.userData.lit = v;
    // (by the mark, not by the materials it was made with: a worn weapon carries copies of them - wearlook.js)
    root.traverse((o) => { const m = o.material; if (m && m.userData && m.userData.mcharge && m.emissive) {
      m.emissive.copy(LIT); m.emissiveIntensity = v;
      // (the metal's own shine drawn down as it heats: silver and gold, bright already, went pink and flat under the glow)
      if (m.userData.mcol === undefined) m.userData.mcol = m.color.getHex();
      m.color.setHex(m.userData.mcol); if (v) m.color.multiplyScalar(1 - 0.6 * Math.min(1, k)); } });
  };
  MC.tick = function (dt, mm, tip) {
    if (!own()) return;
    ST.show = U.damp(ST.show, ST.v, ST.v > ST.show ? 9 : 14, dt); if (ST.show < 0.004 && !ST.v) ST.show = 0;
    MC.glow(mm.group, ST.show);
    if (ST.show > 0.15 && tip && Math.random() < dt * 16 * ST.show) { const p = tip(); G.fx.add.spawn(p.x + U.rand(-0.04, 0.04), p.y + U.rand(-0.06, 0.02), p.z + U.rand(-0.04, 0.04), U.rand(-0.1, 0.1), U.rand(0.15, 0.5), U.rand(-0.1, 0.1), 0.45, 0.018, 0.004, 1, 0.66, 0.26, 0.8, 0, 0); }
  };
  MC.shown = () => (own() ? ST.show : 0);

  // ================================================================ the blows
  // where a blow brought down before you lands: on the floor a step and a half ahead, no further than the wall there
  function ground(o, f) {
    const P = G.player, d = V(f.x, 0, f.z); if (d.lengthSq() < 1e-6) d.set(0, 0, -1); d.normalize();
    const wh = G.world.raycast(P.pos.clone().setY(P.pos.y + 0.6), d, 1.5), p = P.pos.clone().addScaledVector(d, wh ? Math.max(0, wh.t - 0.2) : 1.4), y = G.world.floorBelow(p.x, P.pos.y + 0.5, p.z);
    p.y = y > P.pos.y - 1.4 ? y : P.pos.y; p.air = !(y > P.pos.y - 1.4); return p;
  }
  // the third light blow: whoever stands within 2 m of where it lands is struck as well (added to the swing's own targets)
  MC.SLAM = 2;
  MC.slam = function (o, f, targets) {
    const p = ground(o, f), eye = p.clone().setY(p.y + 0.9);
    for (const e of G.enemies.inRadius(p, MC.SLAM + 1)) { if (!e.alive || e.ally || targets.has(e)) continue; if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) - e.radius > MC.SLAM || Math.abs(e.pos.y - p.y) > 2 || !G.combat.openTo(eye, e)) continue; targets.set(e, false); }
    if (!p.air) { G.fx.ring(p.clone().setY(p.y + 0.06), MC.SLAM, 0xc8b48c, 0.32); G.fx.dust(p, V(0, 1, 0), 0x8a7a60, 9); G.fx.decal(p.clone().setY(p.y + 0.02), V(0, 1, 0), 'crack', 1.1); if (G.world.mats && G.world.mats.rock) G.fx.debris(p.clone().setY(p.y + 0.05), G.world.mats.rock, 5, 0.06, 3.2); G.sfx.impact(p, 'stone'); }
    G.player.addShake(0.2);
  };
  // the crozier's heavy blow: a wave out to 5 m from you, half as hard as the blow, and the stroke of a bell
  MC.TOLL = 5;
  MC.toll = function (dmg, info) {
    const P = G.player, C = G.combat, p = P.pos.clone(), eye = P.chestPos();
    for (const e of G.enemies.inRadius(p, MC.TOLL + 1)) { if (!e.alive || e.ally || Math.hypot(e.pos.x - p.x, e.pos.z - p.z) - e.radius > MC.TOLL || Math.abs(e.pos.y - p.y) > 4 || !C.openTo(eye, e)) continue; const c = e.centerPos(); C.damageEnemy(e, dmg * 0.5, Object.assign({ src: 'melee', proc: true, pos: c, dir: c.clone().sub(eye).setY(0).normalize(), knock: 7 }, info)); }
    const q = p.clone().setY(p.y + 0.08);
    G.fx.ring(q, MC.TOLL, 0xf0d898, 0.5); G.fx.ring(q, MC.TOLL * 0.62, 0xfff0c8, 0.36); G.fx.dust(p, V(0, 1, 0), 0x9a8a68, 10); G.fx.flash(eye, 0xffe0a0, 22, 0.22, 9);
    if (G.sfx.maceToll) G.sfx.maceToll(p); P.addShake(0.45);
  };
})();
