'use strict';
// The two foes of 壊れた世界, all of them: what they are (G.ENEMIES), their bodies, how they get about, their blows, what comes off them, how
// they sound, and their variants.
//   崩れた人影   a man nobody finished. Half of him has his coat, his skin and his boots; the rest is still the bare faces he was to be made
//               over, the lines along their edges showing. He is cut through at the waist and across the eyes, and what is over each cut
//               stands a little to one side; one shoulder hangs clear of him; one shin has a wall's bricks on it. His forearms are cut in
//               slices, and where they are pulled apart (however far) there are only the lines between. He walks; it is the arm that arrives
//   にじり寄る塊 a block a metre across of whatever there was: a face of brickwork, one of boards, one of paving, one of turf, one of papered
//               wall, one left bare, all of it scorched dark. It does not hold together: what burns inside shows in every seam and where
//               one corner never came, it trembles, and a half of it slips aside and back. (Nothing else of the place burns or trembles:
//               that is how it is told from the blocks that lie about.) It goes by falling over its own edge, and broken, it is two
//               lesser ones (split: the slime's own way, enemies.js)
// Where the block's edge lies and how far it has gone over is worked out by each screen from the way it has come (the block's roller below), so
// it never slides and nothing of it is sent.
// (Read after fieldvars.js: the variants are made here, by the same sum.)
(function () {
  const E = G.enemies, X = E._, B = X.B, U = G.U, V = U.V, HB = X.HB, FF = G.FieldFoes, MV = G.FoeMoves;
  if (!HB || !FF || !MV) return;
  const { gk, sculpt, paint, xf, cmerge, flipX, put, joint, coat, mkMat, clock, fbm, vn, skeleton, handFn, pelvisFn, thighFn, shinFn, footFn, upperArmFn, headFn, reach, step, gait, hangAt } = HB;
  const SS = () => G.GFX.S, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, FX = () => G.fx, RN = U.rand;
  const cl = (v, a, b) => (v < a ? a : v > b ? b : v), c01 = (v) => cl(v, 0, 1), sm = (k) => k * k * (3 - 2 * k), lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => sm(c01((t - a) / (b - a)));
  const hsh = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const UP = V(0, 1, 0), EP = E.Enemy.prototype;

  // ---------------------------------------------------------------- what they are
  const base = { variant: 'field', vicon: '', flyer: false, hover: false, big: false, elem: null, el: null, elRes: null, shield: 0, revive: false, dodge: false, aura: false, undead: false, frontArmor: 0, split: false, web: false, cloak: false, blink: false, color: null, eye: null, orn: null, special: false, fieldFoe: true, fields: ['glitch'] };
  const PLAIN = [];
  const add = (o) => { const d = Object.assign({}, base, o); d.minArea = d.unlockK * 5 + 1; d.desc += '\n【壊れた世界限定】'; G.ENEMIES.push(d); PLAIN.push(d); return d; };
  add({ id: 'ff_halfman', plan: 'villager', look: 'glman', glk: 'man', name: '崩れた人影', icon: '🫥', hp: 165, dmg: 20, speed: 4.3, size: 1, attack: 'reach', range: 3.2, cd: 2.8, ai: 'melee', h: 1.95, sound: 'glman', pitch: 1, unlockK: 4, rarity: 'uncommon', eye: '#dfeaf2',
    desc: '作りかけのまま歩き出した人の形。片腕を引いて止まった次の瞬間、腕だけが遠くまで伸びてくる。伸びた腕は壁を越えられない。' });
  add({ id: 'ff_block', plan: 'leech', look: 'glcube', glk: 'cube', name: 'にじり寄る塊', icon: '🔳', hp: 105, dmg: 17, speed: 5.0, size: 1, attack: 'roll', range: 5.5, cd: 2.6, ai: 'melee', h: 1.1, split: true, sound: 'glcube', pitch: 1, unlockK: 4, rarity: 'common', eye: '#ff5a14',
    desc: '床や壁の切れ端が固まり、継ぎ目から火の色が漏れる塊。転がって押し潰しに来る。壊すと小さな塊2つに分かれる。' });

  // ---------------------------------------------------------------- shapes: laid down face by face
  const BARE = [0.47, 0.48, 0.49], LINE = [0.8, 0.84, 0.86], VOID = [0.035, 0.035, 0.042];
  const lin = (v) => Math.pow(Math.max(0, v), 2.2), sh = (c, k) => [c[0] * k, c[1] * k, c[2] * k], mixc = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  class Mk {
    constructor() { this.p = []; this.n = []; this.c = []; }
    // a triangle seen from the side out lies on
    tri(a, b, c, col, out) { let n = nrm(crs(sub(b, a), sub(c, a))); if (out && dot(n, out) < 0) { const t = b; b = c; c = t; n = [-n[0], -n[1], -n[2]]; } this.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { this.n.push(...n); this.c.push(lin(col[0]), lin(col[1]), lin(col[2])); } }
    quad(a, b, c, d, col, out) { this.tri(a, b, c, col, out); this.tri(a, c, d, col, out); }
    // a thin rod from a to b
    rod(a, b, w, col) {
      const d = nrm(sub(b, a)), s = nrm(crs(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), u = crs(d, s), at = (q, i) => { const t = i / 3 * TAU, x = cos(t) * w, y = sin(t) * w; return [q[0] + s[0] * x + u[0] * y, q[1] + s[1] * x + u[1] * y, q[2] + s[2] * x + u[2] * y]; };
      for (let i = 0; i < 3; i++) { const t = (i + 0.5) / 3 * TAU, o = [s[0] * cos(t) + u[0] * sin(t), s[1] * cos(t) + u[1] * sin(t), s[2] * cos(t) + u[2] * sin(t)]; this.quad(at(a, i), at(a, i + 1), at(b, i + 1), at(b, i), col, o); }
    }
    // a block set on a face: x0..x1, y0..y1 in it, from z0 up to z1, its upper edges worn off by b; each corner a little out of true (j)
    slab(x0, y0, x1, y1, z0, z1, b, col, j, sd) {
      const q = (i) => (j ? (hsh(sd + i) - 0.5) * 2 * j : 0), C = [[x0 + q(0), y0 + q(1)], [x1 + q(2), y0 + q(3)], [x1 + q(4), y1 + q(5)], [x0 + q(6), y1 + q(7)]], m = [(x0 + x1) / 2, (y0 + y1) / 2];
      const In = C.map(([x, y]) => [x + Math.sign(m[0] - x) * b, y + Math.sign(m[1] - y) * b]), tp = In.map(([x, y], i) => [x, y, z1 + q(8 + i) * 0.4]), md = C.map(([x, y]) => [x, y, z1 - b]), lo = C.map(([x, y]) => [x, y, z0]);
      this.quad(tp[0], tp[1], tp[2], tp[3], col, [0, 0, 1]);
      for (let i = 0; i < 4; i++) { const k = (i + 1) % 4, o = [(C[i][0] + C[k][0]) / 2 - m[0], (C[i][1] + C[k][1]) / 2 - m[1], 0]; this.quad(md[i], md[k], tp[k], tp[i], sh(col, 0.9), [o[0], o[1], 0.5]); this.quad(lo[i], lo[k], md[k], md[i], sh(col, 0.68), o); }
    }
    done(k) {
      const g = new THREE.BufferGeometry(), N = this.p.length / 3, uv = new Float32Array(N * 2), P = this.p, n = this.n; k = k || 3;
      for (let i = 0; i < N; i++) { const o = i * 3, ax = Math.abs(n[o]), ay = Math.abs(n[o + 1]), az = Math.abs(n[o + 2]), x = P[o] * k, y = P[o + 1] * k, z = P[o + 2] * k; if (ax >= ay && ax >= az) { uv[i * 2] = z; uv[i * 2 + 1] = y; } else if (ay >= az) { uv[i * 2] = x; uv[i * 2 + 1] = z; } else { uv[i * 2] = x; uv[i * 2 + 1] = y; } }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeBoundingSphere(); return g;
    }
  }
  // a limb or a trunk as it is before anything is laid over it: rings [y, rx, rz, cx, cz] of n corners, flat between, a line along every edge.
  // o: seed, miss (the share of faces not there: the dark within is seen), a0, w (the lines' thickness), c0 / c1: its ends closed
  function rough(R, n, o) {
    o = o || {}; const M = new Mk(), sd = o.seed || 1, w = o.w || 0.0028, a0 = o.a0 === undefined ? 0.3 : o.a0;
    const at = (j, i, k) => { const r = R[j], a = a0 + (i % n) / n * TAU; return [(r[3] || 0) + cos(a) * r[1] * (k || 1), r[0], (r[4] || 0) + sin(a) * r[2] * (k || 1)]; };
    for (let j = 0; j + 1 < R.length; j++) for (let i = 0; i < n; i++) {
      const a = at(j, i), b = at(j, i + 1), c = at(j + 1, i + 1), d = at(j + 1, i), am = a0 + (i + 0.5) / n * TAU, out = [cos(am), 0.001, sin(am)], h = hsh(sd + j * 17 + i * 3);
      if (h >= (o.miss || 0)) { const k = 0.82 + 0.34 * hsh(sd + j * 5 + i * 11), q = hsh(sd + i * 7 + j) < 0.5; if (q) { M.tri(a, b, c, sh(BARE, k), out); M.tri(a, c, d, sh(BARE, k * 0.94), out); } else { M.tri(a, b, d, sh(BARE, k), out); M.tri(b, c, d, sh(BARE, k * 0.94), out); } M.rod(at(j, i + (q ? 0 : 1), 1.012), at(j + 1, i + (q ? 1 : 0), 1.012), w * 0.62, sh(LINE, 0.78)); }
      M.quad(at(j, i, 0.84), at(j, i + 1, 0.84), at(j + 1, i + 1, 0.84), at(j + 1, i, 0.84), VOID, out);
      M.rod(at(j, i, 1.015), at(j, i + 1, 1.015), w, LINE); M.rod(at(j, i, 1.015), at(j + 1, i, 1.015), w, LINE); if (j + 2 === R.length) M.rod(at(j + 1, i, 1.015), at(j + 1, i + 1, 1.015), w, LINE);
    }
    for (const [j, y, on] of [[0, R[1][0] > R[0][0] ? -1 : 1, o.c0], [R.length - 1, R[R.length - 1][0] > R[R.length - 2][0] ? 1 : -1, o.c1]]) if (on) for (let i = 0; i < n; i++) { const c = [R[j][3] || 0, R[j][0], R[j][4] || 0]; M.tri(c, at(j, i), at(j, i + 1), sh(BARE, 0.62 + 0.2 * hsh(i + sd)), [0, y, 0]); M.rod([c[0], c[1] + y * 0.002, c[2]], [at(j, i)[0], c[1] + y * 0.002, at(j, i)[2]], w * 0.7, LINE); }
    return M.done();
  }
  // where a finished thing is cut through: a flat lid in the shape of an ellipse, ruled in squares
  function cutLid(y, rx, rz, cx, cz, dir, step0) {
    const M = new Mk(), n = 22, e = y + dir * 0.0025, s = step0 || 0.05; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; M.tri([cx, y, cz], [cx + cos(a) * rx, y, cz + sin(a) * rz], [cx + cos(b) * rx, y, cz + sin(b) * rz], sh(BARE, 0.72), [0, dir, 0]); M.rod([cx + cos(a) * rx, e, cz + sin(a) * rz], [cx + cos(b) * rx, e, cz + sin(b) * rz], 0.0026, LINE); }
    for (let x = -Math.floor(rx / s) * s; x < rx; x += s) { const q = rz * Math.sqrt(Math.max(0, 1 - x * x / rx / rx)); if (q > 0.02) M.rod([cx + x, e, cz - q], [cx + x, e, cz + q], 0.0017, sh(LINE, 0.85)); }
    for (let z = -Math.floor(rz / s) * s; z < rz; z += s) { const q = rx * Math.sqrt(Math.max(0, 1 - z * z / rz / rz)); if (q > 0.02) M.rod([cx - q, e, cz + z], [cx + q, e, cz + z], 0.0017, sh(LINE, 0.85)); }
    return M.done();
  }
  const named = (Gm) => { for (const k in Gm) if (Gm[k] && Gm[k].isBufferGeometry) Gm[k].name = k; return Gm; };

  // ---------------------------------------------------------------- what the squares of the world are made of: each laid on a square S across, its
  // lower left at (0, 0), nothing of it over z = 0 and its bed D below. (The block's faces, and the bricks on the man's shin)
  const STONE = [0.44, 0.43, 0.41], BRICK = [0.43, 0.235, 0.175], MORTAR = [0.37, 0.35, 0.33], WOOD = [0.4, 0.285, 0.185], EARTH = [0.215, 0.165, 0.12], TURF = [0.26, 0.335, 0.15], PAPER = [0.47, 0.475, 0.37];
  const bed = (M, W, H, z, col, sd, n) => { n = n || 4; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x0 = W * i / n, x1 = W * (i + 1) / n, y0 = H * j / n, y1 = H * (j + 1) / n; M.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], sh(col, 0.86 + 0.28 * hsh(sd + i * 3 + j * 13)), [0, 0, 1]); } };
  const TILE = {
    brick(M, W, H, sd, D) {
      bed(M, W, H, -0.022, MORTAR, sd); const rh = 0.0786, bw = 0.184; let r = 0;
      for (let y = 0; y < H - 0.02; y += rh, r++) for (let x = r % 2 ? -bw / 2 : 0; x < W - 0.01; x += bw) { const a = Math.max(0, x) + 0.005, b = Math.min(W, x + bw) - 0.005, t = Math.min(H, y + rh) - 0.005, h = hsh(sd + r * 7 + x * 31); if (b - a < 0.02 || h < 0.05) continue; M.slab(a, y + 0.005, b, t, -0.03, -0.002 - 0.01 * hsh(sd + x * 9 + r), 0.006, sh(h > 0.86 ? [0.3, 0.19, 0.16] : BRICK, 0.8 + 0.45 * hsh(sd + r * 3 + x * 17)), 0.003, sd + r * 40 + x * 77); }
    },
    board(M, W, H, sd) {
      bed(M, W, H, -0.034, [0.09, 0.07, 0.055], sd, 2); const n = Math.max(2, Math.round(W / 0.137)), w = W / n;
      for (let i = 0; i < n; i++) { const x = i * w, c = sh(WOOD, 0.74 + 0.5 * hsh(sd + i)), cut = H * (0.3 + 0.4 * hsh(sd + i * 9)), gap = hsh(sd + i * 4) < 0.55; const L = gap ? [[0.003, cut - 0.003], [cut + 0.003, H - 0.003]] : [[0.003, H - 0.003]];
        L.forEach(([a, b], q) => { const z = -0.003 - 0.008 * hsh(sd + i * 5 + q); M.slab(x + 0.004, a, x + w - 0.004, b, -0.04, z, 0.004, sh(c, q ? 0.88 : 1), 0.0015, sd + i * 20 + q);
          for (let g = 0; g < 3; g++) { const gx = x + w * (0.2 + 0.28 * g + 0.08 * hsh(sd + g + i)), y0 = a + (b - a) * 0.12 * hsh(sd + g * 3 + i), y1 = b - (b - a) * 0.25 * hsh(sd + g * 5 + i); M.quad([gx, y0, z + 0.0006], [gx + 0.004, y0, z + 0.0006], [gx + 0.006, y1, z + 0.0006], [gx + 0.002, y1, z + 0.0006], sh(c, 0.55), [0, 0, 1]); }
          for (const ny of [a + 0.025, b - 0.025]) for (const nx of [0.25, 0.75]) M.slab(x + w * nx - 0.005, ny - 0.005, x + w * nx + 0.005, ny + 0.005, z - 0.004, z + 0.0025, 0.0015, [0.19, 0.17, 0.16], 0, 1); }); }
    },
    paving(M, W, H, sd) {
      bed(M, W, H, -0.034, EARTH, sd); const n = Math.max(2, Math.round(W / 0.18)), m = Math.max(2, Math.round(H / 0.15));
      for (let j = 0; j < m; j++) { const ox = []; for (let i = 0; i <= n; i++) ox.push(i === 0 ? 0 : i === n ? W : W * (i + (hsh(sd + j * 11 + i * 3) - 0.5) * 0.46) / n); for (let i = 0; i < n; i++) { const k = 0.72 + 0.5 * hsh(sd + j * 5 + i * 19), z = -0.002 - 0.014 * hsh(sd + j * 3 + i * 8); M.slab(ox[i] + 0.006, H * j / m + 0.006, ox[i + 1] - 0.006, H * (j + 1) / m - 0.006, -0.045, z, 0.013, mixc(sh(STONE, k), [0.28, 0.32, 0.2], hsh(sd + i * 2 + j * 23) < 0.25 ? 0.35 : 0), 0.006, sd + j * 30 + i * 7); } }
    },
    turf(M, W, H, sd) {
      const n = 7, z = (i, j) => -0.045 + 0.022 * hsh(sd + i * 13 + j * 29), P = (i, j) => [W * i / n, H * j / n, i % n && j % n ? z(i, j) : -0.05];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = mixc(EARTH, TURF, hsh(sd + i * 3 + j * 7) * 0.75), k = 0.8 + 0.4 * hsh(sd + i + j * 9); M.tri(P(i, j), P(i + 1, j), P(i + 1, j + 1), sh(c, k), [0, 0, 1]); M.tri(P(i, j), P(i + 1, j + 1), P(i, j + 1), sh(c, k * 0.9), [0, 0, 1]); }
      const N = Math.round(W * H * 420); for (let i = 0; i < N; i++) { const x = W * (0.05 + 0.9 * hsh(sd + i * 1.7)), y = H * (0.05 + 0.9 * hsh(sd + i * 2.9 + 4)), a = hsh(sd + i * 3.3) * TAU, l = 0.03 + 0.035 * hsh(sd + i * 5.1), w = 0.0045, c = sh(hsh(sd + i * 9) < 0.2 ? [0.42, 0.37, 0.19] : TURF, 0.75 + 0.7 * hsh(sd + i * 6.1)), dx = cos(a), dy = sin(a), tip = [cl(x + dx * l, 0.004, W - 0.004), cl(y + dy * l, 0.004, H - 0.004), -0.003 - 0.012 * hsh(sd + i)], p = [x - dy * w, y + dx * w, -0.036], q = [x + dy * w, y - dx * w, -0.036]; M.tri(p, q, tip, c, [0, 0, 1]); M.tri(p, q, tip, sh(c, 0.6), [0, 0, -1]); }
      for (let i = 0; i < 5; i++) { const x = W * (0.12 + 0.7 * hsh(sd + i * 71)), y = H * (0.12 + 0.7 * hsh(sd + i * 37)), r = 0.018 + 0.02 * hsh(sd + i * 3); M.slab(x, y, x + r * 1.5, y + r * 1.2, -0.05, -0.012, 0.007, sh(STONE, 0.7 + 0.4 * hsh(i + sd)), 0.005, sd + i); }
    },
    // papered wall: a small flower set in rows; torn along one edge to the plaster, a skirting along its foot
    paper(M, W, H, sd) {
      const n = 8, tear = (i, j) => hsh(sd + 3) * 2 + (i + 0.5) / n * 5.5 + (j + 0.5) / n * 4.5 + (hsh(sd + i * 9 + j * 5) - 0.5) * 1.5 > 8.6;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const t = tear(i, j), z = t ? -0.018 : -0.009, x0 = W * i / n, x1 = W * (i + 1) / n, y0 = H * j / n, y1 = H * (j + 1) / n, c = t ? sh([0.55, 0.53, 0.49], 0.85 + 0.25 * hsh(sd + i + j * 7)) : sh(PAPER, 0.9 + 0.16 * hsh(sd + i * 7 + j)); M.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], c, [0, 0, 1]);
        if (t) { if (i && !tear(i - 1, j)) M.quad([x0, y0, -0.018], [x0, y1, -0.018], [x0, y1, -0.006], [x0, y0, -0.006], [0.7, 0.68, 0.6], [1, 0, 0]); if (j && !tear(i, j - 1)) M.quad([x0, y0, -0.018], [x1, y0, -0.018], [x1, y0, -0.006], [x0, y0, -0.006], [0.7, 0.68, 0.6], [0, 1, 0]); }
        else if ((i + j) % 2 === 0 && j > 0) { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, r = W / n * 0.27; for (let q = 0; q < 5; q++) { const a = q / 5 * TAU + 0.3, px = cx + cos(a) * r * 0.62, py = cy + sin(a) * r * 0.62; M.quad([px - r * 0.36, py, z + 0.0008], [px, py - r * 0.36, z + 0.0008], [px + r * 0.36, py, z + 0.0008], [px, py + r * 0.36, z + 0.0008], [0.45, 0.25, 0.22], [0, 0, 1]); } M.quad([cx - r * 0.25, cy - r * 0.25, z + 0.0012], [cx + r * 0.25, cy - r * 0.25, z + 0.0012], [cx + r * 0.25, cy + r * 0.25, z + 0.0012], [cx - r * 0.25, cy + r * 0.25, z + 0.0012], [0.62, 0.55, 0.34], [0, 0, 1]); } }
      M.slab(0.002, 0.002, W - 0.002, 0.07, -0.02, -0.001, 0.006, [0.33, 0.27, 0.2], 0, 1);
    },
    // never laid at all: flat, ruled in squares
    bare(M, W, H, sd) { const n = Math.max(2, Math.round(W / 0.0786)), m = Math.max(2, Math.round(H / 0.0786)); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const x0 = W * i / n, x1 = W * (i + 1) / n, y0 = H * j / m, y1 = H * (j + 1) / m, h = hsh(sd + i * 7 + j * 31), z = h < 0.08 ? -0.035 : -0.006; M.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], sh(BARE, h < 0.08 ? 0.3 : (i + j) % 2 ? 0.74 : 1.02), [0, 0, 1]); } for (let i = 0; i <= n; i++) M.rod([W * i / n, 0.002, -0.0035], [W * i / n, H - 0.002, -0.0035], 0.0026, LINE); for (let j = 0; j <= m; j++) M.rod([0.002, H * j / m, -0.0035], [W - 0.002, H * j / m, -0.0035], 0.0026, LINE); },
  };
  const tile = (k, W, H, sd) => { const M = new Mk(); TILE[k](M, W, H, sd); return M.done(); };

  // what each screen works out of a foe of these from where it is
  const feed = (e, b, dt) => {
    const p = e.pos, s = e._mv; b.mx = b.mz = b.my = 0;
    if (b.on && dt > 1e-5) {
      b.mx = p.x - b.px; b.my = p.y - b.py; b.mz = p.z - b.pz; if (Math.hypot(b.mx, b.mz) > Math.max(0.6, 24 * dt)) b.mx = b.mz = 0;
      const vx = b.mx / dt, vz = b.mz / dt; b.vx = U.damp(b.vx, vx, 9, dt); b.vz = U.damp(b.vz, vz, 9, dt); b.vy = b.my / dt;
    }
    b.fw = b.vx * sin(e.yaw) + b.vz * cos(e.yaw); b.sd = b.vx * cos(e.yaw) - b.vz * sin(e.yaw); b.v = Math.hypot(b.vx, b.vz);
    b.dy = b.on && dt > 1e-5 ? cl(U.wrapAngle(e.yaw - b.yaw) / dt, -6, 6) : 0; b.px = p.x; b.py = p.y; b.pz = p.z; b.yaw = e.yaw; b.s = e.model.scale || 1; b.on = true;
    if (e.state === 'spawn') { b.rT = (b.rT || 0) + dt; b.rise = c01(b.rT / 0.9); } else b.rise = 1;
    b.mvOn = !!(s && s.i && s.ph < 2); b.hurt = e.maxHp > 0 ? c01(1 - e.hp / e.maxHp) : 0;
    const S = e.st, ice = S && S.frozen > 0; b.ice = ice; b.sk = U.damp(b.sk, S && S.stun > 0 && !ice ? 1 : 0, 6, dt); b.fk = U.damp(b.fk, S && S.fear > 0 && !ice ? 1 : 0, 6, dt);
    if (b.tipT > 0) b.tipT -= dt;
  };
  const feeder = () => ({ on: false, px: 0, py: 0, pz: 0, mx: 0, my: 0, mz: 0, vx: 0, vy: 0, vz: 0, fw: 0, sd: 0, v: 0, dy: 0, yaw: 0, s: 1, rise: 1, sk: 0, fk: 0, hurt: 0, tip: V(), tipT: 0, seed: Math.random() * 97 });

  // ================================================================ 崩れた人影
  X.PLANCOL.glman = { skin: '#8a7a6c', sec: '#3a3c3e', rough: 0.92, blood: 0x8a8d90, tex: 'smooth' };
  const PM = { hipY: 0.94, hipX: 0.1, L1: 0.45, L2: 0.42, ank: 0.08, spY: 0.1, T: 0.5, shX: 0.19, A1: 0.35, A2: 0.36, g: 0.98, gn: 0.9, hs: 1.42, hd: 1.08, fing: 1.22, gripY: 0.1, foot: 1.08 };
  const COAT = [0.335, 0.175, 0.13], SHIRT = [0.5, 0.47, 0.4], TROUS = [0.2, 0.205, 0.215], SKIN = [0.53, 0.415, 0.345], BOOT = [0.135, 0.105, 0.085], HAIR = [0.1, 0.08, 0.065];
  const dye = (c, seed, j, f) => (x, y, z, nx, ny, nz, o) => { const n = fbm(x * (f || 14) + seed, y * (f || 14), z * (f || 14)), m = fbm(x * 70, y * 70 + seed, z * 70), k = 1 + (n - 0.5) * (j || 0.5) + (m - 0.5) * 0.22; for (let i = 0; i < 3; i++) o[i] = c[i] * k; };
  const cutC = (f, at) => (x, y, z, nx, ny, nz, o) => { if (at(x, y, z, nx, ny, nz)) { const k = 0.66 + 0.3 * vn(x * 50, y * 50, z * 50); o[0] = BARE[0] * k; o[1] = BARE[1] * k; o[2] = BARE[2] * k; } else f(x, y, z, nx, ny, nz, o); };
  const WST = 0.035, EY0 = 0.158, EY1 = 0.218;   // (where he is cut: over the small of his back; under and over his eyes)
  const manGeo = () => gk('gl_man', () => {
    const P = PM, T = P.T, S = SS(), Gm = {}, ab = Math.abs, tf = HB.trunkFn ? HB.trunkFn(P) : null;
    // the coat, from the cut up: its front closed on three buttons, the collar up; three squares never laid on the left of it, and the bare shape seen in them
    const gone = (x, y, z) => Math.min(S.box(x, y, z, 0.17, T * 0.42, 0.13, 0.1, 0.085, 0.16, 0.001), S.box(x, y, z, 0.13, T * 0.2, 0.14, 0.085, 0.07, 0.16, 0.001), S.box(x, y, z, 0.21, T * 0.66, 0.06, 0.05, 0.045, 0.13, 0.001), S.box(x, y, z, -0.1, T * 0.62, -0.17, 0.085, 0.08, 0.1, 0.001));
    const coatF = (x, y, z) => {
      let d = tf(x, y, z) - 0.022; d = S.smin(d, S.ell(x, y, z, 0, 0.04, 0, 0.168, 0.11, 0.128), 0.05); const a = Math.atan2(x, z);
      d -= 0.004 * sin(y * 34 + 2.2 * sin(a * 2)) * seg(y, 0.34, 0.1) + 0.003 * sin(a * 8 + y * 12) * seg(y, 0.3, 0.08);
      d = S.smin(d, S.box(x, y, z, 0.012, T * 0.4, 0.138 - 0.045 * ab(y - T * 0.45), 0.021, T * 0.42, 0.012, 0.006), 0.008);
      const cr = Math.hypot(x, (z + 0.006) * 1.05); d = S.smin(d, Math.max(ab(cr - 0.085 - (y - T) * 0.25) - 0.008, ab(y - T - 0.012) - 0.045), 0.012); d = S.smax(d, -S.ell(x, y, z, 0, T + 0.05, 0.1, 0.045, 0.075, 0.07), 0.01);
      d = S.smax(d, -gone(x, y, z), 0.002); return S.smax(d, WST - y, 0.002);
    };
    const coatC = dye(COAT, 1, 0.55);
    Gm.coat = sculpt(coatF, [-0.28, 0.0, -0.2], [0.28, 0.6, 0.21], 0.0098, cutC((x, y, z, nx, ny, nz, o) => { coatC(x, y, z, nx, ny, nz, o); const q = c01(1 - (y - 0.03) / 0.12) * 0.3 + (ab(x - 0.012) < 0.024 && z > 0.05 ? 0.14 : 0); for (let i = 0; i < 3; i++) o[i] *= 1 - q; }, (x, y, z, nx, ny, nz) => gone(x, y, z) < 0.006 && z * 0 + ab(ny) + ab(nx) + ab(nz) > 0), 6);
    const but = []; for (const [y, z] of [[0.13, 0.146], [0.235, 0.158], [0.335, 0.152]]) but.push(paint(xf(new THREE.CylinderGeometry(0.0115, 0.0115, 0.007, 10), [0.012, y, z], [PI / 2 - 0.05, 0, 0]), dye([0.13, 0.12, 0.11], 3)));
    Gm.under = cmerge([rough([[WST + 0.004, 0.158, 0.112], [0.12, 0.166, 0.118], [0.2, 0.172, 0.123], [0.28, 0.176, 0.126], [0.35, 0.18, 0.122], [0.41, 0.172, 0.1]], 11, { seed: 5, miss: 0.1 }), cutLid(WST + 0.0005, 0.163, 0.122, 0, 0.0, -1)].concat(but));
    // what is in the cut: a post, and the lines that should have been a waist
    { const M = new Mk(); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.2; if (i === 3) continue; M.rod([cos(a) * 0.13, 0.0, sin(a) * 0.095], [cos(a) * 0.145, 0.115, sin(a) * 0.105], 0.0032, LINE); } M.slab(-0.03, -0.026, 0.03, 0.026, 0, 0.12, 0.004, sh(BARE, 0.5), 0, 1); const g = M.done(); Gm.waist = g; for (let i = 0, p = g.attributes.position, n = g.attributes.normal; i < p.count; i++) { if (i >= p.count - 54) { const y = p.getY(i), z = p.getZ(i), b = n.getY(i), c = n.getZ(i); p.setY(i, z); p.setZ(i, -y); n.setY(i, c); n.setZ(i, -b); } } }
    // the trousers below it
    const pv = pelvisFn(P), th = thighFn(P), shn = shinFn(P), ft = footFn(P, false), trc = dye(TROUS, 7, 0.5);
    Gm.seat = cmerge([sculpt((x, y, z) => S.smax(S.smin(pv(x, y, z) - 0.014, S.ell(x, y, z, 0, 0.08, 0, 0.162, 0.07, 0.122), 0.03), y - 0.088, 0.002), [-0.26, -0.18, -0.2], [0.26, 0.11, 0.2], 0.0125, trc, 6), cutLid(0.0885, 0.157, 0.115, 0, 0.0, 1), paint(xf(new THREE.TorusGeometry(0.158, 0.014, 5, 26), [0, 0.055, 0.002], [PI / 2, 0, 0], [1, 0.76, 1.4]), dye([0.13, 0.095, 0.07], 8)), paint(xf(new THREE.BoxGeometry(0.05, 0.04, 0.012), [0.01, 0.055, 0.128]), dye([0.42, 0.38, 0.3], 9))]);
    const fold = (y, a, y0, w, f) => 0.006 * sin((y - y0) * f) * Math.exp(-Math.pow((y - y0) / w, 2)) * (0.7 + 0.3 * cos(a));
    Gm.thighR = sculpt((x, y, z) => th(x, y, z) - 0.017 - fold(y, Math.atan2(x, z), -P.L1, 0.09, 88) - fold(y, Math.atan2(x, z), -0.03, 0.06, 80), [-0.14, -P.L1 - 0.09, -0.14], [0.14, 0.12, 0.14], 0.0125, trc, 6);
    Gm.shinR = sculpt((x, y, z) => S.smin(shn(x, y, z) - 0.016, S.cone(x, y, z, 0, -0.05, 0, 0, -P.L2 + 0.05, 0, 0.056, 0.058), 0.03) - fold(y, Math.atan2(x, z), -P.L2 + 0.05, 0.1, 74), [-0.11, -P.L2 - 0.02, -0.12], [0.11, 0.09, 0.11], 0.0115, trc, 6);
    const btc = dye(BOOT, 11, 0.8);
    Gm.boot = sculpt((x, y, z) => S.smin(ft(x, y, z) - 0.011, S.cap(x, y, z, 0, 0.0, -0.006, 0, 0.055, -0.006, 0.05), 0.03), [-0.09, -P.ank - 0.025, -0.11], [0.09, 0.12, 0.25], 0.0108, (x, y, z, nx, ny, nz, o) => { btc(x, y, z, nx, ny, nz, o); if (y < -P.ank + 0.014) { o[0] *= 0.55; o[1] *= 0.55; o[2] *= 0.55; } }, 7);
    Gm.thighL = rough([[0.03, 0.09, 0.09], [-0.06, 0.1, 0.1], [-0.17, 0.092, 0.095, 0, 0.006], [-0.29, 0.074, 0.078, 0, 0.006], [-0.39, 0.06, 0.064], [-P.L1 - 0.01, 0.058, 0.062]], 7, { seed: 21, miss: 0.08, c0: true, c1: true });
    // the other shin: four faces of a brick wall, where a trouser leg was meant
    const bw = 0.128, bh = P.L2 - 0.03, side = []; for (let i = 0; i < 4; i++) { const a = i * PI / 2; side.push(xf(xf(tile('brick', bw, bh, 40 + i * 9), [-bw / 2, -P.L2 + 0.0, bw / 2]), [0, 0, 0], [0, a, 0])); }
    { const M = new Mk(); for (const [y, d] of [[-0.03, 1], [-P.L2 + 0.0, -1]]) M.quad([-bw / 2, y - d * 0.004, -bw / 2], [bw / 2, y - d * 0.004, -bw / 2], [bw / 2, y - d * 0.004, bw / 2], [-bw / 2, y - d * 0.004, bw / 2], MORTAR, [0, d, 0]); M.slab(-0.022, -0.022, 0.022, 0.022, -0.02, 0.05, 0.003, sh(BARE, 0.6), 0, 1); side.push(xf(M.done(), [0, 0, 0])); } Gm.shinL = cmerge(side);
    // the arms above the elbow: the right in its sleeve, the left bare and hung a hand's breadth clear of the shoulder
    const ua = upperArmFn(P); Gm.upR = sculpt((x, y, z) => S.smin(ua(x, y, z) - 0.018, S.sph(x, y, z, 0, 0, 0, 0.075), 0.03) - fold(y, Math.atan2(x, z), -P.A1, 0.07, 96), [-0.11, -P.A1 - 0.08, -0.11], [0.11, 0.11, 0.11], 0.0105, coatC, 7);
    Gm.upL = rough([[0.055, 0.03, 0.032], [0.035, 0.062, 0.064], [-0.03, 0.07, 0.072], [-0.12, 0.056, 0.06], [-0.24, 0.046, 0.05], [-P.A1, 0.048, 0.05], [-P.A1 - 0.035, 0.03, 0.03]], 7, { seed: 31, miss: 0.07, c0: true, c1: true });
    { const M = new Mk(); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; M.rod([-0.115, cos(a) * 0.03, sin(a) * 0.03], [-0.02, cos(a) * 0.038, sin(a) * 0.038], 0.003, LINE); } Gm.gapL = M.done(); }
    // the hands: big, the fingers long; the left never got its skin
    const nail = (c) => (x, y, z, nx, ny, nz, o) => { dye(c, 13, 0.4, 30)(x, y, z, nx, ny, nz, o); const e = c01((-y - 0.17) * 14); for (let i = 0; i < 3; i++) o[i] *= 1 - 0.45 * e; };
    const OPEN = [[0.2, 0.3, 0.25], [0.16, 0.26, 0.2], [0.22, 0.3, 0.25], [0.3, 0.38, 0.3]];
    Gm.handR = sculpt(handFn(P, OPEN, [0.35, 0.3]), [-0.07, -0.3, -0.11], [0.15, 0.05, 0.13], 0.0076, nail(SKIN), 12);
    Gm.handL = flipX(sculpt(handFn(P, HB.HAND.claw, [0.5, 0.4]), [-0.07, -0.3, -0.11], [0.17, 0.05, 0.13], 0.0085, nail([0.5, 0.51, 0.52]), 12));
    // the head: three slices of a face, the left of it never made
    const hf = headFn(P, { gaunt: 0.5, gape: 0.1 }), k = P.hd, LX = 0.026;
    const face = (x, y, z, nx, ny, nz, o) => {
      dye(SKIN, 17, 0.3, 26)(x, y, z, nx, ny, nz, o); const hl = y > 0.232 * k - 0.35 * Math.max(0, z - 0.03) + 0.25 * Math.min(0, z) + 0.008 * sin(x * 190) && !(z > 0.085) || z < -0.035 && y > 0.1; if (hl) { const q = 0.7 + 0.7 * vn(x * 130, y * 22, z * 60); for (let i = 0; i < 3; i++) o[i] = HAIR[i] * q; return; }
      const br = Math.exp(-Math.pow((y - 0.203 * k) / 0.006, 2)) * (ab(ab(x) - 0.034) < 0.02 && z > 0.05 ? 0.75 : 0), ey = Math.exp(-(Math.pow((ab(x) - 0.032) / 0.02, 2) + Math.pow((y - 0.172 * k) / 0.014, 2))) * (z > 0.04 ? 0.7 : 0), mo = Math.exp(-(Math.pow(x / 0.024, 2) + Math.pow((y - 0.119 * k) / 0.007, 2))) * (z > 0.06 ? 0.7 : 0), bd = c01((0.135 * k - y) * 20) * (z > 0.0 ? 0.25 : 0);
      for (let i = 0; i < 3; i++) o[i] = o[i] * (1 - br) * (1 - ey * 0.8) * (1 - bd) * (1 - mo * [0.35, 0.65, 0.65][i]);
    };
    const part = (y0, y1, lo, hi, cell) => sculpt((x, y, z) => { let d = S.smax(hf(x, y, z), x - LX, 0.0015); if (y1 < 1) d = S.smax(d, y - y1, 0.0015); return y0 > -1 ? S.smax(d, y0 - y, 0.0015) : d; }, lo, hi, cell, cutC(face, (x, y, z, nx) => nx > 0.9 && x > LX - 0.006), 9);
    Gm.jaw = cmerge([part(-2, EY0, [-0.12, -0.08, -0.14], [0.05, 0.19, 0.15], 0.0078), cutLid(EY0, 0.05, 0.085, -0.024, 0.0, 1, 0.022)]);
    Gm.eyes = cmerge([part(EY0, EY1, [-0.12, 0.13, -0.14], [0.05, 0.25, 0.15], 0.0068), cutLid(EY0, 0.05, 0.088, -0.024, 0.0, -1, 0.022), cutLid(EY1, 0.05, 0.088, -0.024, -0.006, 1, 0.022)]);
    Gm.brow = cmerge([part(EY1, 2, [-0.12, 0.19, -0.14], [0.05, 0.34, 0.14], 0.0084), cutLid(EY1, 0.05, 0.088, -0.024, -0.006, -1, 0.022)]);
    Gm.skull = rough([[0.0, 0.05, 0.052, 0.0, -0.01], [0.075, 0.05, 0.06, 0, 0.0], [0.11, 0.062, 0.088, 0, 0.008], [0.16, 0.072, 0.092, 0, 0], [0.215, 0.077, 0.096, 0, -0.008], [0.262, 0.066, 0.08, 0, -0.014], [0.292, 0.034, 0.042, 0, -0.016]], 9, { seed: 47, miss: 0.1, c1: true, w: 0.0022, a0: 0.1 });
    Gm.eye = xf(new THREE.SphereGeometry(0.0125, 10, 8), [-0.0335, 0.1785 * 1.04, 0.09]);
    return named(Gm);
  });
  // ---- the forearm: NS slices of it. Together they are an arm; drawn out to L they stand apart, each drawn out somewhat itself, and between
  // them go four lines and a core
  const NS = 11;
  const sleeveTpl = (k) => gk('gl_sl' + k, () => {
    const R = [], n = 14, rx = (t) => 0.049 + 0.013 * sin(c01(t * 1.5 + 0.12) * PI) - 0.019 * t, rz = (t) => rx(t) * 0.92, col = (i, a, e) => {
      const q = 0.93 + 0.12 * hsh(i * 7 + Math.floor(a * 3) + k * 50); if (e) return sh(BARE, 0.55); const bare = k ? i < 5 : i === 7; if (bare) return sh(BARE, q); return sh(!k && i < 4 ? COAT : SKIN, q); };
    const P = (i, u, a, ins) => { const t = (i + u) / NS, sl = !k && i < 4 ? 0.014 : 0; return [cos(a) * (rx(t) + sl) * (ins || 1), sin(a) * (rz(t) + sl) * (ins || 1)]; };
    const v = (gap, i, u, x, z, nx, ny, nz, c) => R.push([gap, i, u, x, z, nx, ny, nz, lin(c[0]), lin(c[1]), lin(c[2])]);
    for (let i = 0; i < NS; i++) {
      for (let j = 0; j < n; j++) { const a = j / n * TAU, b = (j + 1) / n * TAU, c = col(i, a), A0 = P(i, 0, a), A1 = P(i, 0, b), B0 = P(i, 1, a), B1 = P(i, 1, b), t = (q) => [cos(q), 0, sin(q)], e = t(a), f = t(b);
        for (const [u, p, m] of [[0, A0, e], [0, A1, f], [1, B1, f], [0, A0, e], [1, B1, f], [1, B0, e]]) v(0, i, u, p[0], p[1], m[0], 0, m[2], sh(c, u ? 0.86 : 1.04));
        for (const [u, d] of [[0, 1], [1, -1]]) { const p = P(i, u, a), q = P(i, u, b), L = d > 0 ? [[0, 0], q, p] : [[0, 0], p, q]; L.forEach((w, h) => v(0, i, u, w[0], w[1], 0, d, 0, h ? sh(BARE, 0.95) : sh(BARE, 0.3))); } }
      if (i === NS - 1) continue;
      const bar = (x, z, w, c) => { for (let j = 0; j < 4; j++) { const a = j * PI / 2 + PI / 4, b = a + PI / 2, m = a + PI / 4, p = [x + cos(a) * w, z + sin(a) * w], q = [x + cos(b) * w, z + sin(b) * w]; for (const [u, w2] of [[0, p], [0, q], [1, q], [0, p], [1, q], [1, p]]) v(1, i, u, w2[0], w2[1], cos(m), 0, sin(m), c); } };
      bar(0, 0, 0.014, sh(BARE, 0.62)); for (let j = 0; j < 4; j++) { const p = P(i, 1, j * PI / 2 + 0.5, 0.93); bar(p[0], p[1], 0.004, LINE); }
    }
    return R;
  });
  const OFF = [...Array(NS)].map((_, i) => [(hsh(i * 3.7 + 2) - 0.5) * 0.06, (hsh(i * 5.3 + 9) - 0.5) * 0.06]);
  function drawn(k) {
    const R = sleeveTpl(k), N = R.length, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uv = new Float32Array(N * 2), col = new Float32Array(N * 3);
    R.forEach((r, i) => { nor.set([r[5], r[6], r[7]], i * 3); col.set([r[8], r[9], r[10]], i * 3); uv[i * 2] = Math.atan2(r[4], r[3]) * 0.16; uv[i * 2 + 1] = (r[1] + r[2]) / NS; });
    const ps = new THREE.BufferAttribute(pos, 3); ps.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', ps); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.boundingSphere = new THREE.Sphere(V(), 12); g.name = 'sleeve'; let was = -1;
    return { geo: g, lay(L) {
      if (Math.abs(L - was) < 1e-4) return; was = L; const A = PM.A2, e = c01((L / A - 1) / 4), gk0 = L > A ? 0.52 * (1 - A / L) : 0, p = L / (NS - gk0), ps0 = p * (1 - gk0), gp = p * gk0, th = 1 - 0.12 * e;
      for (let i = 0; i < N; i++) { const r = R[i], s = r[1], o = OFF[s], o3 = i * 3; if (r[0]) { const q = OFF[s + 1], u = r[2]; pos[o3] = r[3] * th + lerp(o[0], q[0], u) * e; pos[o3 + 1] = -(s * p + ps0 + u * gp); pos[o3 + 2] = r[4] * th + lerp(o[1], q[1], u) * e; } else { pos[o3] = r[3] * th + o[0] * e; pos[o3 + 1] = -(s * p + r[2] * ps0); pos[o3 + 2] = r[4] * th + o[1] * e; } }
      ps.needsUpdate = true;
    } };
  }
  // how far out his arm is, s seconds after he let it go: out in 0.11 s, held there, and back
  const OUT = { t: 0.11, hold: 0.42, back: 0.9 }, ext = (s) => (s < 0 ? 0 : s < OUT.t ? 1 - Math.pow(1 - s / OUT.t, 2) : s < OUT.hold ? 1 : 1 - seg(s, OUT.hold, OUT.back));
  const SWP = { a: 1.25, R: 3.1, T: 0.3, y: 0.92 }, swAt = (s) => lerp(-SWP.a, SWP.a, sm(c01(s / SWP.T)));      // (his right to his left)
  const SLM = { L: 5.2, T: 0.16, up: 3.1 };
  const shoulder = (p, yaw, z, side, out) => out.set(p.x + sin(yaw) * 0.16 * z - side * cos(yaw) * 0.2 * z, p.y + 1.4 * z, p.z + cos(yaw) * 0.16 * z + side * sin(yaw) * 0.2 * z);
  // how far the swept arm gets at that turn of it before a wall (each screen asks its own walls)
  const _o = V(), _dd = V();
  const sweepTo = (p, yaw, z, a, out) => { const w = G.world, h = yaw - a, R = SWP.R * z; _o.set(p.x, p.y + SWP.y * z, p.z); _dd.set(sin(h), 0, cos(h)); const r = w && w.raycast ? w.raycast(_o, _dd, R) : null, l = r ? Math.max(0.3, r.t - 0.06) : R; out.copy(_o).addScaledVector(_dd, l); return l; };
  B.glman = function (root, M) {
    const P = PM, T = P.T, Gm = manGeo(), J = skeleton(root, P), { hips, spine, head, arms, L } = J;
    const cloth = coat(M.skin, 'wool', { roughness: 0.95 }), flesh = mkMat(M, { roughness: 0.72 }, 'skin'), bare = coat(M.sec, null, { roughness: 0.62 });
    const wst = joint(hips, 0, 0.088, 0), trunk = joint(spine, 0, 0, 0), jaw = joint(head), mid = joint(head), brow = joint(head);
    put(wst, Gm.waist, bare); put(trunk, Gm.coat, cloth); put(trunk, Gm.under, bare); put(hips, Gm.seat, cloth);
    put(jaw, Gm.jaw, flesh); put(jaw, Gm.skull, bare); put(mid, Gm.eyes, flesh); const eye = put(mid, Gm.eye, M.eye); put(brow, Gm.brow, flesh);
    const RA = arms[0], LA = arms[1], dr = arms.map((A, i) => { const d = drawn(i); d.lay(P.A2); const m = put(A.el, d.geo, flesh); m.frustumCulled = false; A.d = d; A.P = Object.assign({}, P); return d; });
    put(RA.sh, Gm.upR, cloth); put(RA.hand, Gm.handR, flesh); const la = joint(LA.sh, 0.055, 0.03, 0); put(la, Gm.upL, bare); put(la, Gm.gapL, bare); put(LA.hand, Gm.handL, bare);
    put(L[0].hip, Gm.thighR, cloth); put(L[0].kn, Gm.shinR, cloth); put(L[0].an, Gm.boot, cloth); put(L[1].hip, Gm.thighL, bare); put(L[1].kn, Gm.shinL, bare); put(L[1].an, Gm.boot, cloth);
    const b = feeder(), ck = {}, st = { g: 0, wd: 0, go: 0, sw: 0, up: 0, sl: 0, lean: 0 }, tg = V(), pole = V(), q1 = V(), q2 = V(), sv = V(); let last = { t: 0 };
    LA.sh.position.x += 0.035; b.L0 = P.A2;
    // a hand to a place in the spine's space, the forearm as long as that takes (sq: drawn in to that share of its length meanwhile)
    const arm = (A, v, pl, tw, sq) => { const q = A.P, full = P.A1 + P.A2 + P.gripY, D = v.distanceTo(A.sh.position); const Lf = D > full - 0.004 ? D - P.A1 - P.gripY : P.A2 * (sq || 1); q.A2 = Lf; reach(A, q, v.x, v.y, v.z, pl, null, tw); A.hand.position.y = -Lf; A.d.lay(Lf); A.len = Lf; };
    const toSp = (w, out) => out.copy(w).applyMatrix4(mInv), mInv = new THREE.Matrix4();
    // act: { k, w: the wind-up 0..1, s: the time since it struck (-1 before), W: the wind-up in seconds }
    function pose(a, dt, act) {
      const t = (a.t || 0) + b.seed, tq = Math.floor(t * 8) / 8, k = act ? act.k : '', w = act ? act.w : 0, s = act ? act.s : -1, on = s >= 0, fl = a.flinch || 0, ris = b.rise, sg = b.sk, fr = b.fk;
      const go = (n, v, q) => { st[n] = dt > 0 ? U.damp(st[n], v, q || 18, dt) : act ? v : st[n]; return st[n]; };
      const wd = go('wd', k === 'reach' && !on ? seg(w, 0, 0.45) : 0), out = k === 'reach' && on ? 1 : 0, gt = go('go', k === 'reach' && on ? 1 - seg(s, OUT.hold, OUT.back + 0.1) : 0, 30);
      const sw = go('sw', k === 'sweep' ? (on ? 1 - seg(s, SWP.T + 0.1, 0.75) : seg(w, 0, 0.5)) : 0), up = go('up', k === 'slam' ? (on ? 0 : seg(w, 0, 0.55)) : 0, on ? 30 : 12), sl = go('sl', k === 'slam' && on ? 1 - seg(s, 0.6, 1.05) : 0, 30), busy = Math.max(wd, gt, sw, up, sl);
      // the legs: the stride as long as the pace asks, the feet where they are set
      const v = Math.min(6, Math.abs(b.fw)), mvk = c01(v / 0.7), S = lerp(0.36, 0.98, c01(v / 4.2)); if (dt > 0) st.g += TAU * b.fw * dt / b.s * 0.55 / S; const F = gait(st.g, S * mvk, 0.05 + 0.055 * c01(v / 4)), hop = mvk * 0.022 * cos(st.g * 2);
      const run = c01(v / 4.3) * (1 - busy), crouch = 0.05 + 0.03 * run + 0.06 * wd + 0.1 * sl + 0.05 * sw + 0.1 * sg + 0.05 * fr, hy = P.hipY - crouch + hop;
      const stag = k === 'reach' || k === 'slam' ? 0.2 * Math.max(wd, gt, up, sl) : 0.12 * sw;
      root.rotation.set(0, 0, 0); root.position.set(0, 0, 0);
      hips.position.set(0.018 * sin(st.g) * mvk, hy, -0.05 * wd + 0.1 * gt - 0.06 * up + 0.14 * sl - 0.05 * fl); hips.rotation.set(0.05 + 0.08 * run - 0.05 * up + 0.16 * sl, 0.07 * sin(st.g) * mvk - 0.28 * wd + 0.28 * gt + (sw ? (on ? 0.35 * swAt(s) / SWP.a : -0.3) * sw : 0), 0.035 * sin(st.g) * mvk);
      L.forEach((l, i) => { const o = i * 3, idle = 1 - mvk; step(l, P, hy, F[o] + (i ? 1 : -1) * stag - hips.position.z * 0.6 + (i ? 0.05 : -0.05) * idle, F[o + 1], F[o + 2], l.s * (0.05 + 0.05 * busy)); });
      // over the cut the rest of him, a little to one side and now and then to the other
      const jt = Math.floor(t * 1.4), jm = hsh(jt) < 0.3 + 0.5 * b.hurt ? (hsh(jt + 5) - 0.5) * 0.09 : 0.045, snap = jm + 0.06 * fl * (hsh(Math.floor(b.seed)) < 0.5 ? 1 : -1);
      spine.position.set(snap, P.spY + 0.022 + 0.012 * sin(tq * 1.3), -0.01 - 0.02 * sg); wst.rotation.z = -snap * 2.2; wst.position.y = 0.088;
      spine.rotation.set(0.3 + 0.1 * run + 0.03 * sin(tq * 1.1) - 0.2 * wd + 0.12 * gt - 0.42 * up + 0.5 * sl + 0.1 * sw - 0.3 * fl + 0.28 * sg - 0.2 * fr, 0.05 * sin(tq * 0.7) - hips.rotation.y * 0.5 - 0.42 * wd + 0.5 * gt + (sw ? (on ? 0.5 * swAt(s) / SWP.a : -0.55) * sw : 0), 0.06 + 0.04 * sin(tq * 0.9) + 0.08 * wd);
      const lk = (hsh(Math.floor(t * 0.8) + 3) - 0.5) * 0.5 * (1 - busy) * (1 - run); head.rotation.set(-0.22 - 0.06 * run + 0.15 * wd - 0.1 * gt + 0.35 * up - 0.3 * sl - 0.25 * fl + 0.5 * sg, lk - spine.rotation.y * 0.75 - hips.rotation.y * 0.5, 0.13 * sin(tq * 0.6) + 0.1 - 0.35 * sg);
      const j2 = Math.floor(t * 2.3), e2 = hsh(j2 + 11) < 0.4 + 0.4 * b.hurt ? (hsh(j2) - 0.5) * 0.075 : 0.03, e3 = hsh(j2 * 1.7 + 2) < 0.25 ? 0.02 : -0.008; mid.position.set(-e2 * (1 + fl), 0.004, 0.004 * sin(tq * 5)); brow.position.set(e3, 0.009, -0.004); eye.visible = !(hsh(Math.floor(t * 9)) < 0.05 + 0.25 * sg);
      spine.updateWorldMatrix(true, false); mInv.copy(spine.matrixWorld).invert();
      for (const A of arms) {
        const R = A.s < 0, sw2 = mvk * (R ? sin(st.g) : -sin(st.g)); hangAt(J, A, P.A1 + P.A2 + P.gripY - 0.06, tg); tg.z += 0.05 + 0.17 * sw2 * (0.5 + run) + 0.02 * sin(tq * 1.7 + A.s); tg.x += A.s * (0.07 + 0.03 * run) + 0.01 * sin(tq * 2.3); tg.y += 0.04 * Math.abs(sw2) + 0.05 * run; pole.set(A.s * 0.6, -0.1, -1); let sq = 1;
        if (R) {
          if (wd > 0) { tg.lerp(q1.set(-0.36, T * 0.92, -0.3), wd); pole.lerp(q2.set(-1, 0.3, -0.6), wd); sq = 1 - 0.42 * wd * seg(w, 0.2, 0.75); tg.x += 0.006 * sin(t * 70) * seg(w, 0.5, 1) * wd; }
          if (gt > 0) { const e = ext(s); shoulder(rt(root), b.yaw, b.s, -1, sv); q2.copy(b.tipT > 0 ? b.tip : q1.set(sv.x + sin(b.yaw) * 5, sv.y - 0.4, sv.z + cos(b.yaw) * 5)); q1.copy(sv).lerp(q2, Math.max(0.1, e)); toSp(q1, q2); tg.lerp(q2, out ? (s < OUT.hold ? 1 : gt) : gt); pole.set(-0.6, -0.6, -0.5); }
        } else if (wd > 0 || gt > 0) { tg.lerp(q1.set(0.2, T * 0.72, 0.58), wd); tg.lerp(q1.set(0.36, T * 0.5, -0.15), gt); pole.set(1, -0.5, -0.2); }
        if (sw > 0) { if (R) { if (on) { sweepTo(rt(root), b.yaw, b.s, swAt(s), q1); const kb = seg(s, SWP.T + 0.04, 0.6); toSp(q1, q2); tg.lerp(q2, kb < 1 ? (1 - kb) : 0); } else { tg.lerp(q1.set(-0.62, T * 0.3, -0.28), sw); sq = 1 - 0.35 * sw; } pole.set(-0.5, 0.2, -1); } else tg.lerp(q1.set(0.3, T * 0.45, 0.28), sw); }
        if (up > 0.01 || sl > 0.01) {
          const z = b.s, px = A.s * 0.24 * z, fx = sin(b.yaw), fz = cos(b.yaw), p0 = rt(root), rise = Math.min(b.upTo || SLM.up, SLM.up * 1.3) * z, L1 = b.tipT > 0 ? Math.hypot(b.tip.x - p0.x, b.tip.z - p0.z) : SLM.L * z;
          const f = on ? sm(c01(s / SLM.T)) : 0, an = lerp(PI / 2 + 0.12, 0, f), rr = lerp(rise, L1, f), bk = on ? seg(s, 0.6, 1.0) : 0;
          q1.set(p0.x + fx * (0.2 * z + cos(an) * (rr - 0.2 * z)) + fz * px, p0.y + lerp(1.4 * z + sin(an) * rise, 0.1 * z, on ? f * f : 0), p0.z + fz * (0.2 * z + cos(an) * (rr - 0.2 * z)) - fx * px); toSp(q1, q2); tg.lerp(q2, Math.max(up, on ? (1 - bk) * Math.max(sl, 0.999 * (s < 0.6 ? 1 : 0)) : 0)); pole.set(A.s, 0.2, -0.6);
        }
        tg.x += A.s * 0.16 * fl; tg.y += 0.14 * fl; if (fr) tg.lerp(q1.set(A.s * 0.12, T * 1.02, 0.24), fr * 0.9);
        arm(A, tg, pole, R ? 0.25 : -0.35, sq); if (wd > 0 && R) A.hand.rotation.x = -0.9 * wd;
      }
      // it comes together out of the air, its parts from over and beside where they belong
      const c = (k0) => seg(ris, k0, k0 + 0.42); L[0].hip.scale.setScalar(Math.max(0.01, c(0))); L[1].hip.scale.setScalar(Math.max(0.01, c(0.08))); if (ris < 1) { hips.position.y += 0.5 * (1 - c(0.16)) * 0; spine.position.y += 0.55 * (1 - c(0.28)); spine.position.x += 0.3 * (1 - c(0.28)); head.position.y = T + 0.5 * (1 - c(0.5)); head.position.x = -0.3 * (1 - c(0.5)); } else { head.position.set(0, T, P.nz || 0); }
      spine.scale.setScalar(Math.max(0.01, c(0.22))); head.scale.setScalar(Math.max(0.01, c(0.46))); hips.scale.setScalar(1);
    }
    const rt = (r) => (r.parent && r.parent.position ? r.parent.position : _z0), _z0 = V();
    // it stops being held together: the knees go, the trunk slides off the cut and down on its face, the slices of the head run on, the arms lie
    // out as long as they please
    const o0 = {};
    function die(k) {
      const k1 = seg(k, 0, 0.5), k2 = Math.pow(c01(k / 0.62), 1.8), k3 = seg(k, 0.4, 1);
      if (!o0.on) { o0.on = true; for (const [n, o] of [['h', hips], ['s', spine], ['e', head]]) o0[n] = [o.rotation.x, o.rotation.y, o.rotation.z, o.position.x, o.position.y, o.position.z]; o0.L = L.map((l) => [l.hip.rotation.x, l.hip.rotation.z, l.kn.rotation.x, l.an.rotation.x]); }
      const mix = (o, a, q, x, y, z) => o.rotation.set(lerp(a[0], x, q), lerp(a[1], y, q), lerp(a[2], z, q));
      root.rotation.set(0, 0, 0); root.position.set(0, 0, -0.35 * k2); root.scale.setScalar(b.s);
      hips.position.set(lerp(o0.h[3], 0, k1), lerp(o0.h[4], 0.155, k2), lerp(o0.h[5], 0.02, k1)); mix(hips, o0.h, k2, 1.42, 0.12, 0.05); mix(spine, o0.s, k2, 0.1, -0.16, 0.12); spine.position.set(lerp(o0.s[3], 0.13, k2), lerp(o0.s[4], P.spY + 0.13, k2), lerp(o0.s[5], 0.03, k2));
      mix(head, o0.e, k2, -0.15, 0.5, 0.5); head.position.set(0.06 * k2, T + 0.05 * k2, 0.02 * k2); mid.position.set(-0.03 - 0.085 * k3, 0.01 * k3, 0.03 * k3); brow.position.set(0.05 * k3, 0.07 * k3, 0.02 * k3); eye.visible = k < 0.35 && hsh(Math.floor(k * 40)) < 0.6;
      L.forEach((l, i) => { const a = o0.L[i], bend = sin(k1 * PI) * 0.9; l.hip.rotation.set(lerp(a[0], i ? 0.1 : -0.12, k2) - bend, 0, lerp(a[1], l.s * 0.22, k2)); l.kn.rotation.x = lerp(a[2], i ? 0.05 : 0.3, k2) + bend * 1.3; l.an.rotation.x = lerp(a[3], 0.9, k2); });
      for (const A of arms) { const R = A.s < 0; hangAt(J, A, 0.7, tg); tg.lerp(q1.set(A.s * (R ? 0.2 : 0.62), T + (R ? 1.35 : 0.5), 0.09), k2); arm(A, tg, pole.set(A.s, 0.1, -0.5), A.s * 0.5); }
      wst.rotation.z = -0.25 * k2;
    }
    const whole = () => { o0.on = false; hips.scale.setScalar(1); };
    return {
      J, h: 1.95, r: 0.42, fa: { vy: 0, blood: 0x8a8d90 }, glk: b, man: { arms, mid, spine, head }, core: { r: 0.19, o: V(0, 1.15, 0.04) },
      hits: [{ n: head, r: 0.125, part: 'head', o: V(0, 0.17, 0.0) }, { n: spine, r: 0.185, part: 'body', o: V(0, T * 0.7, 0) }, { n: spine, r: 0.165, part: 'body', o: V(0, T * 0.3, 0) }, { n: hips, r: 0.16, part: 'body', o: V(0, 0, 0) }].concat(L.flatMap((l) => [{ n: l.hip, r: 0.085, part: 'body', o: V(0, -0.22, 0) }, { n: l.kn, r: 0.08, part: 'body', o: V(0, -0.2, 0) }]), arms.map((A) => ({ n: A.sh, r: 0.075, part: 'body', o: V(0, -0.18, 0) }))),
      orn: { head, back: trunk, backZ: [-0.13, -0.13], backY: T * 0.6 }, mats: [flesh], own: dr.map((d) => d.geo), sag: true,
      animate(a) { const dt = clock(ck, a.t || 0); last = a; whole(); if (!b.mvOn) pose(a, dt, null); else last.dt = dt; },
      strike(k, q) { if (b.mvOn) pose(last, last.dt || 0, { k, w: q.w, s: q.k }); },
      die(e) { die(c01(e.deathT / 1.0)); }, down(k) { if (k > 0.002) die(k); else whole(); },
    };
  };

  // ================================================================ にじり寄る塊
  X.PLANCOL.glcube = { skin: '#8a7c6c', sec: '#3a3c3e', rough: 0.92, blood: 0x6e6a64, tex: 'smooth' };
  const SD = 1.1, HF = SD / 2, DG = SD / Math.SQRT2, Q4 = PI / 2, XA = V(1, 0, 0), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
  // ---- how it goes: u, how far over the edge it stands on it has come (0..1 of its side); Q, which of its faces are where; psi, the way it
  // faces. Its middle goes along with the foe itself, so the turn of it follows from the way made: nothing under it slides
  const overAt = (u) => PI / 4 + Math.asin(cl((u - 0.5) * Math.SQRT2, -Math.SQRT1_2, Math.SQRT1_2)), rise = (th) => DG * cos(((th % Q4) + Q4) % Q4 - PI / 4);
  const PROF = (u) => 0.4 + 0.9 * sin(PI * cl(u, 0, 1)), PK = (() => { let s = 0; for (let i = 0; i < 200; i++) s += 1 / PROF((i + 0.5) / 200) / 200; return s; })(), pace = (u) => PK * PROF(u);   // (slow off a face, quick over the edge; as fast as it should be over the whole)
  const tidy = (q) => { const m = new THREE.Matrix4().makeRotationFromQuaternion(q), e = m.elements; for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) e[i] = Math.round(e[i]); q.setFromRotationMatrix(m); };
  const over = (b, n) => { b.Q.premultiply(_q.setFromAxisAngle(XA, n * Q4)); tidy(b.Q); b.land++; };
  const advance = (b, d) => { b.u += d / SD; while (b.u >= 1) { b.u -= 1; over(b, 1); } while (b.u < 0) { b.u += 1; over(b, -1); } };
  const flatOn = (b, near) => b.u < near || b.u > 1 - near;
  // down on the face it is all but on: what is left of the turn is taken up over the next moments (rem), its place is not moved
  const settle = (b) => { if (b.u > 0.5) { b.rem += overAt(b.u) - Q4; b.u = 0; over(b, 1); b.land--; } else if (b.u > 0) { b.rem += overAt(b.u); b.u = 0; } };
  // turned towards a way: on a face by a quarter at once (which side goes over next, no more: nothing is seen to turn), the rest of it on the floor
  const steer = (b, want, dt, rate, near) => {
    let d = U.wrapAngle(want - b.psi);
    if (Math.abs(d) > PI / 4 + 0.04 && flatOn(b, near)) { settle(b); const n = Math.round(d / Q4); b.psi = U.wrapAngle(b.psi + n * Q4); b.Q.premultiply(_q.setFromAxisAngle(UP, -n * Q4)); tidy(b.Q); d -= n * Q4; }
    b.psi = U.wrapAngle(b.psi + cl(d, -rate * dt, rate * dt)); return U.wrapAngle(want - b.psi);
  };
  const OCT = []; for (const y of [-1, 1]) for (const z of [-1, 1]) for (const x of [-1, 1]) if (!(x > 0 && y > 0 && z > 0)) OCT.push([x, y, z]);
  const FACES = { xp: [[0, 0, -1], [0, 1, 0], [1, 0, 0], 'brick'], xn: [[0, 0, 1], [0, 1, 0], [-1, 0, 0], 'board'], yp: [[1, 0, 0], [0, 0, -1], [0, 1, 0], 'turf'], yn: [[1, 0, 0], [0, 0, 1], [0, -1, 0], 'paving'], zp: [[1, 0, 0], [0, 1, 0], [0, 0, 1], 'paper'], zn: [[-1, 0, 0], [0, 1, 0], [0, 0, -1], 'bare'] };
  // (where the wrong piece was laid)
  const WRONG = { '-1,1,1:zp': 'paving', '1,-1,-1:zn': 'brick', '-1,-1,1:xn': 'paper', '1,1,-1:yp': 'board', '-1,1,-1:zn': 'turf' };
  const laid = (g, o, eu, ev, en) => { for (const k of ['position', 'normal']) { const a = g.attributes[k], w = k === 'position' ? 1 : 0; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); a.setXYZ(i, o[0] * w + eu[0] * x + ev[0] * y + en[0] * z, o[1] * w + eu[1] * x + ev[1] * y + en[1] * z, o[2] * w + eu[2] * x + ev[2] * y + en[2] * z); } } return g; };
  const lessBare = (W) => { const M = new Mk(); bed(M, W, W, 0, sh(BARE, 0.5), 9, 5); for (let i = 0; i <= 5; i++) { M.rod([W * i / 5, 0, 0.001], [W * i / 5, W, 0.001], 0.0024, sh(LINE, 0.7)); M.rod([0, W * i / 5, 0.001], [W, W * i / 5, 0.001], 0.0024, sh(LINE, 0.7)); } return M.done(); };
  const cubeGeo = () => gk('gl_cube', () => {
    const Gm = { oct: [] }, h = HF / 2;
    OCT.forEach(([x, y, z], i) => {
      const L = [];
      for (const [k, sg] of [['x', x], ['y', y], ['z', z]]) {
        const out = FACES[k + (sg > 0 ? 'p' : 'n')], inn = FACES[k + (sg > 0 ? 'n' : 'p')], name = WRONG[[x, y, z].join() + ':' + k + (sg > 0 ? 'p' : 'n')] || out[3];
        for (const [f, d, g] of [[out, h, tile(name, HF, HF, 100 + i * 31 + k.charCodeAt(0) * 7)], [inn, h - 0.004, lessBare(HF)]]) L.push(laid(g, [0, 1, 2].map((q) => f[2][q] * d - f[0][q] * h - f[1][q] * h), f[0], f[1], f[2]));
      }
      // (what is between the bed of each face and the next: closed, so that nothing is seen through)
      const M = new Mk(); M.slab(-h + 0.052, -h + 0.052, h - 0.052, h - 0.052, -h + 0.052, h - 0.052, 0.002, EARTH, 0, 1); L.push(M.done());
      const g = cmerge(L), c = g.attributes.color, q = g.attributes.position; g.name = 'oct' + i;
      // (scorched, and blacker towards its seams)
      for (let n = 0; n < c.count; n++) { const e = Math.max(Math.abs(q.getX(n)), Math.abs(q.getY(n)), Math.abs(q.getZ(n))) / h, a = [q.getX(n), q.getY(n), q.getZ(n)].map((v) => Math.abs(v) / h).sort((u, v) => v - u)[1], f = (e > 0.9 ? 0.5 : 0.3) * (1 - 0.72 * sm(c01((a - 0.72) / 0.26))); c.setXYZ(n, c.getX(n) * f, c.getY(n) * f, c.getZ(n) * f); }
      Gm.oct.push(g);
    });
    // in the corner that never came: what lights it, the lines of the corner it was to have been, and a few crumbs of it that did come
    { const M = new Mk(), e = HF - 0.012; for (const [a, b] of [[[e, 0, e], [e, e, e]], [[0, e, e], [e, e, e]], [[e, e, 0], [e, e, e]], [[e, 0, 0], [e, e, 0]], [[e, 0, 0], [e, 0, e]], [[0, e, 0], [e, e, 0]], [[0, e, 0], [0, e, e]], [[0, 0, e], [0, e, e]], [[0, 0, e], [e, 0, e]]]) M.rod(a, b, 0.0045, LINE); Gm.lines = M.done(); }
    { const L = []; [[0.14, 0.12, -0.02, 0.085, BRICK], [-0.08, 0.13, 0.1, 0.065, STONE], [0.1, -0.1, 0.14, 0.055, WOOD], [-0.1, -0.03, 0.15, 0.04, TURF], [0.15, 0.02, 0.15, 0.03, PAPER]].forEach(([x, y, z, s, c], i) => { const M = new Mk(); M.slab(-s / 2, -s / 2, s / 2, s / 2, -s / 2, s / 2, 0.007, c, 0.005, i * 9); M.quad([-s / 2, -s / 2, -s / 2], [s / 2, -s / 2, -s / 2], [s / 2, s / 2, -s / 2], [-s / 2, s / 2, -s / 2], sh(c, 0.5), [0, 0, -1]); L.push(xf(M.done(), [x, y, z], [i, i * 2, i * 0.7])); }); Gm.crumbs = cmerge(L); }
    { const M = new Mk(), s = 0.07; for (const sz of [-1, 1]) { for (const sx of [-1, 1]) M.rod([sx * s, -s, sz * s], [sx * s, s, sz * s], 0.008, VOID); for (const sy of [-1, 1]) { M.rod([-s, sy * s, sz * s], [s, sy * s, sz * s], 0.008, VOID); M.rod([sz * s, sy * s, -s], [sz * s, sy * s, s], 0.008, VOID); } } Gm.cage = M.done(); }
    Gm.core = new THREE.BoxGeometry(0.17, 0.17, 0.17);
    // what burns in the seams: a sheet between every two of its pieces, a little short of its faces; none by the corner that never came
    { const L = [], a = HF - 0.02, t = 0.011; for (let k = 0; k < 3; k++) for (const u of [-1, 1]) for (const v of [-1, 1]) { if (u > 0 && v > 0) continue; const s = [0, 0, 0], p = [0, 0, 0]; s[k] = t * 2; s[(k + 1) % 3] = s[(k + 2) % 3] = a; p[(k + 1) % 3] = u * a / 2; p[(k + 2) % 3] = v * a / 2; const g = new THREE.BoxGeometry(s[0], s[1], s[2]); g.translate(p[0], p[1], p[2]); L.push(g); } Gm.seam = HB.merge ? HB.merge(L) : cmerge(L); }
    return named(Gm);
  });
  B.glcube = function (root, M) {
    const Gm = cubeGeo(), stuff = coat(M.skin, 'rock', { roughness: 0.96 }), bare = coat(M.sec, null, { roughness: 0.6 });
    const turn = joint(root), body = joint(turn, 0, HF, 0), oct = Gm.oct.map((g, i) => { const j = joint(body); put(j, g, stuff); j.b = V(OCT[i][0] * HF / 2, OCT[i][1] * HF / 2, OCT[i][2] * HF / 2); return j; });
    const nook = joint(body), core = joint(nook, 0.135, 0.135, 0.135), crumbs = joint(nook, 0.27, 0.27, 0.27); put(nook, Gm.lines, bare); put(core, Gm.core, M.eye); put(nook, Gm.seam, M.eye); put(core, Gm.cage, bare); put(crumbs, Gm.crumbs, stuff);
    const face = joint(body, 0.3, 0.3, 0.3), b = Object.assign(feeder(), { cube: true, u: 0, psi: null, Q: new THREE.Quaternion(), rem: 0, land: 0, seen: 0, jolt: 0, open: 0, lean: 0, air: 0, still: 0, T: 0.7 }), ck = {}; let last = { t: 0 };
    b.Q.setFromAxisAngle(UP, Math.floor(hsh(b.seed) * 4) * Q4); if (hsh(b.seed + 3) < 0.5) b.Q.premultiply(_q.setFromAxisAngle(XA, Q4)); tidy(b.Q);
    // act: { k, w, s } as the man's
    function pose(a, dt, act) {
      const t = (a.t || 0) + b.seed, k = act ? act.k : '', w = act ? act.w : 0, s = act ? act.s : -1, on = s >= 0, fl = a.flinch || 0; if (b.psi === null) b.psi = b.yaw;
      if (b.land !== b.seen) { b.seen = b.land; b.jolt = 1; } b.jolt = Math.max(0, b.jolt - dt * 5); b.rem = dt > 0 ? U.damp(b.rem, 0, 18, dt) : b.rem;
      if (k && !on && b.u) settle(b);
      const dp = (n, v, q) => { b[n] = dt > 0 ? U.damp(b[n], v, q, dt) : act ? v : b[n]; return b[n]; };
      let th = overAt(b.u) + b.rem, op = 0.085 + 0.02 * sin(t * 1.7) + 0.07 * b.jolt * b.jolt + 0.16 * fl + 0.1 * b.sk, shk = 0.02 * b.fk + 0.006 * (0.5 + 0.5 * sin(t * 2.3));
      if (k === 'roll' && !on) { steer(b, b.yaw, dt, 9, 0.05); op += 0.05 * seg(w, 0, 0.4) * (1 - seg(w, 0.7, 1)); shk += 0.012 * seg(w, 0.3, 0.8); } const lw = k === 'roll' && !on ? 0.38 * seg(w, 0.08, 0.6) * (1 - Math.pow(c01((w - 0.84) / 0.16), 2)) : k === 'drop' && !on ? -0.14 * seg(w, 0.1, 0.5) * (1 - seg(w, 0.75, 1)) : 0; if (k) b.lean = on ? 0 : lw; else dp('lean', 0, 22); const ln = b.lean; // (rocked back, and down on its face again as it goes)
      if (k === 'drop') { if (!on) { steer(b, b.yaw, dt, 9, 0.05); op = lerp(op, -0.035, seg(w, 0.1, 0.5)); shk += 0.014 * seg(w, 0.2, 0.9); } else { const f = c01(s / b.T); th += TAU * sm(f); if (f >= 1 && !b.fell) { b.fell = true; b.jolt = 1.5; } op += f < 1 ? 0.05 : 0; } } if (k !== 'drop' || !on) b.fell = false;
      if (k === 'blocks') op += on ? 0.24 * (1 - seg(s, 0.3, 0.75)) * (0.7 + 0.3 * cos(s * 42)) : 0.24 * seg(w, 0.05, 0.55) + 0.02 * sin(t * 31) * w;
      const rs = b.rise; if (rs < 1) op += 2.6 * Math.pow(1 - rs, 2); b.op = op;
      root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); turn.rotation.y = b.psi - b.yaw; turn.position.set(shk * sin(t * 61), 0, shk * cos(t * 53));
      // (rocked back on its hind edge, or forward on its fore one: its middle goes round that edge)
      const al = Math.abs(ln), sg = ln < 0 ? 1 : -1, hy = al > 0.002 ? DG * sin(PI / 4 + al) : rise(th), hz = al > 0.002 ? sg * (HF - DG * cos(PI / 4 + al)) : 0;
      body.position.set(0, hy + Math.max(0, op) * HF * 0.55, hz); body.quaternion.setFromAxisAngle(XA, th + sg * al).multiply(b.Q);
      // (a half of it slips along a seam, stays there a moment, and jumps back: another half the next time)
      const sn = Math.floor(t / 1.15), sf = t / 1.15 - sn, sa = Math.floor(hsh(sn + b.seed) * 3), sd = hsh(sn * 3 + 1) < 0.5 ? -1 : 1, sw = (hsh(sn * 5 + 2) < 0.5 ? -1 : 1) * 0.075 * (sf < 0.07 ? sf / 0.07 : sf < 0.55 ? 1 : sf < 0.6 ? (0.6 - sf) / 0.05 : 0) * (k ? 0 : 1);
      oct.forEach((j, i) => { const q = op * (0.72 + 0.56 * hsh(i * 3.1)), wv = op > 0.05 ? 0.35 * (op - 0.05) : 0; j.position.copy(j.b).multiplyScalar(1 + q); if (OCT[i][sa] === sd) j.position.setComponent((sa + 1) % 3, j.position.getComponent((sa + 1) % 3) + sw); j.rotation.set(wv * sin(t * 2.1 + i), wv * cos(t * 1.7 + i * 2), 0); j.scale.setScalar(rs < 1 ? Math.max(0.01, seg(rs, 0.06 * i, 0.06 * i + 0.5)) : 1); });
      const fk = hsh(Math.floor(t * 12)) < 0.06 + 0.3 * b.hurt + 0.4 * b.sk ? 0.55 : 1, big = k && !on ? 1 + 0.5 * seg(w, 0, 0.8) : 1; core.scale.setScalar((0.94 + 0.06 * sin(t * 3)) * fk * big * Math.max(0.01, rs)); core.rotation.set(t * 0.5, t * 0.8, 0); crumbs.rotation.set(0.5 * sin(t * 0.7), t * 0.45, 0.4 * cos(t * 0.6)); nook.scale.setScalar(Math.max(0.01, seg(rs, 0.5, 1)));
    }
    // it comes apart along its cuts: each piece of it thrown a little way, down on whichever face is nearest. (A whole one: three of them go with
    // the two lesser ones it leaves)
    const fell = {}, FLR = HF / 2 - 0.004;
    function die(T) {
      if (!fell.on) { fell.on = true; body.updateMatrix(); turn.updateMatrix(); const m = new THREE.Matrix4().multiplyMatrices(turn.matrix, body.matrix), q0 = new THREE.Quaternion().setFromRotationMatrix(m); fell.P = oct.map((j, i) => { const p = j.position.clone().applyMatrix4(m), q = q0.clone(), to = q0.clone(); tidy(to); to.premultiply(_q.setFromAxisAngle(UP, (hsh(i * 7 + b.seed) - 0.5) * 1.4)); const a = Math.atan2(p.x, p.z) + (hsh(i + b.seed * 2) - 0.5) * 0.8, r = 0.16 + 0.3 * hsh(i * 5 + b.seed); return { p, q, to, vx: sin(a) * r, vz: cos(a) * r, vy: 1.1 + 1.6 * hsh(i * 11), gone: b.s > 0.75 && (i === 2 || i === 4 || i === 6) }; }); turn.rotation.y = 0; turn.position.set(0, 0, 0); body.position.set(0, 0, 0); body.quaternion.set(0, 0, 0, 1); }
      root.rotation.set(0, 0, 0); root.position.set(0, 0, 0); nook.scale.setScalar(Math.max(0.01, 1 - T * 5)); nook.position.set(0, HF * (1 - c01(T * 3)), 0);
      oct.forEach((j, i) => { const f = fell.P[i], g = 1 - Math.exp(-4 * T), tl = (f.vy + Math.sqrt(f.vy * f.vy + 26 * Math.max(0, f.p.y - FLR))) / 13, y = T < tl ? f.p.y + f.vy * T - 6.5 * T * T : FLR; j.position.set(f.p.x + f.vx * g, y, f.p.z + f.vz * g); j.quaternion.copy(f.q).slerp(f.to, sm(c01(T / Math.max(0.15, tl)))); j.scale.setScalar(f.gone ? Math.max(0.01, 1 - T * 6) : 1); });
    }
    const whole = () => { if (fell.on) { fell.on = false; nook.position.set(0, 0, 0); nook.scale.setScalar(1); oct.forEach((j) => { j.scale.setScalar(1); j.quaternion.set(0, 0, 0, 1); }); } };
    return {
      J: { body, turn, head: face }, h: 1.1, r: 0.6, noCore: true, fa: { vy: 0, blood: 0x6e6a64 }, glk: b, cube: { body, oct, core, turn }, core: { r: 0.3, o: V(0, 0.55, 0) },
      hits: [{ n: body, r: 0.19, part: 'head', o: V(0.27, 0.27, 0.27) }, { n: body, r: 0.48, part: 'body', o: V(0, 0, 0), mid: true }].concat(OCT.map(([x, y, z]) => ({ n: body, r: 0.265, part: 'body', o: V(x * 0.285, y * 0.285, z * 0.285) }))),
      orn: { head: face, back: body, backZ: [0, 0], backY: 0.5 }, mats: [], own: [], sag: true,
      animate(a) { const dt = clock(ck, a.t || 0); last = a; whole(); if (!b.mvOn) pose(a, dt, null); else last.dt = dt; },
      strike(k, q) { if (b.mvOn) pose(last, last.dt || 0, { k, w: q.w, s: q.k }); },
      die(e) { die(e.deathT); }, down(k) { if (k > 0.002) die(k * 1.2); else whole(); },
    };
  };
  // ---- what each screen makes of the way it has come, before its body is set
  function rolling(e, b, dt) {
    if (b.psi === null) b.psi = e.yaw; const s = e._mv, A = s && s.i && s.ph < 2 ? (MV.of(e)[s.i - 1] || {}).id : '', going = A === 'roll' && s.ph === 1; if (!(dt > 0) || b.ice || (A && !going)) return;
    const d = Math.hypot(b.mx, b.mz), v = d / dt, far = Math.abs(b.vy) > 2; b.air = far ? b.air + dt : 0;
    if (b.air > 0.12) { advance(b, 4.2 * dt); b.still = 0; b.land = b.seen; return; }
    if (v > 0.12 && d < 1) { if (e._rep && !going) { const w = Math.atan2(b.mx, b.mz), bk = Math.abs(U.wrapAngle(w - b.psi)) > 2.4 && v < 2; if (v > 0.6 && !bk) steer(b, w, dt, flatOn(b, 0.06) ? 9 : 3.5, 0.06); } advance(b, (b.mx * sin(b.psi) + b.mz * cos(b.psi)) / b.s); b.still = 0; }
    // (left standing on its edge by something else than itself: over on to the nearer face)
    else { b.still += dt; if (b.still > 0.14 && b.u > 1e-4) { const q = b.u < 0.5 ? -1 : 1, r = (q < 0 ? b.u : 1 - b.u) * SD; advance(b, q * Math.min(r + (q > 0 ? 1e-6 : 0), (0.6 + 4 * b.still) * dt)); if (b.u < 1e-4) b.u = 0; } }
  }
  // ---- and how the one that works it out moves it: always the way it faces, never stopping half over. (What it is asked for is a way and a pace)
  const phys0 = EP.physics;
  EP.physics = function (dt, mx, mz, speed) {
    const b = this.model && this.model.glk; if (!b || !b.cube || this.dying || !(dt > 0) || b.psi === null) return phys0.call(this, dt, mx, mz, speed);
    const A = this.attackState, S = this.st; if (!this.grounded || S.frozen > 0 || S.root > 0 || this.vel.x * this.vel.x + this.vel.z * this.vel.z > 5 || this.state === 'spawn' || (A && (mx || mz))) return phys0.call(this, dt, mx, mz, speed);
    const side = SD * b.s, asked = (mx || mz) && speed > 0.05 && !A, left = (1 - b.u) * side; let v = 0, dir = 1;
    if (b.asideT > 0) b.asideT -= dt;
    if (asked) { const d = steer(b, Math.atan2(mx, mz) + (b.asideT > 0 ? b.asideS * 1.4 : 0), dt, flatOn(b, 0.02) ? 9 : 3.5, 0.02); if (Math.abs(d) > 0.5) v = b.u < 0.004 ? 0 : Math.min(speed * pace(b.u), left / dt + 1e-6); else v = speed * pace(b.u); if (b.back) { dir = -1; v = Math.min(v, b.u * side / dt); } }
    else if (b.u > 0.003 && b.u < 0.9995) { dir = b.back || b.u < 0.3 ? -1 : 1; v = Math.min((2.2 + 2.6 * PROF(b.u)) * Math.sqrt(b.s), (dir > 0 ? left : b.u * side) / dt + 1e-6); }
    const x = this.pos.x, z = this.pos.z, r = phys0.call(this, dt, sin(b.psi) * dir, cos(b.psi) * dir, v), got = ((this.pos.x - x) * sin(b.psi) + (this.pos.z - z) * cos(b.psi)) * dir;
    // (up against something half over: back on to the face it came from, and from there as it likes)
    if (b.back && b.u < 0.01) b.back = false; if (v * dt > 1e-4) b.jam = got < v * dt * 0.15 ? (b.jam || 0) + dt : Math.max(0, (b.jam || 0) - dt * 0.5); if (b.jam > 0.9) { b.jam = 0; b.asideS = b.asideS > 0 ? -1 : 1; b.asideT = 0.9; }   // (a post right in its way: round it, this side and then that)
    if (v * dt > 1e-4 && got < v * dt * 0.15) { b.stuck = (b.stuck || 0) + dt; if (b.stuck > 0.22) { b.stuck = 0; b.back = !b.back && b.u > 0.01; } } else b.stuck = 0;
    return r;
  };
  // the two it leaves come down where it stood if a wall, or no floor, is where they were to be
  const split0 = EP.die;
  EP.die = function (info) {
    const n = this.def.glk === 'cube' && this.split ? E.list.length : -1, r = split0.call(this, info);
    if (n >= 0) for (let i = n; i < E.list.length; i++) { const o = E.list[i], w = G.world; if (o.def !== this.def || !w || !w.raycast) continue; const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z, l = Math.hypot(dx, dz) || 1e-3, hit = w.raycast(V(this.pos.x, this.pos.y + 0.5, this.pos.z), V(dx / l, 0, dz / l), l + o.radius), ok = E.walkOk(o.pos.x, o.pos.z, this.pos.y); if (hit || !ok) { const s = hit ? Math.max(0, hit.t - o.radius - 0.05) / l : 0; o.pos.x = this.pos.x + dx * (ok ? s : 0); o.pos.z = this.pos.z + dz * (ok ? s : 0); o.vel.x = o.vel.z = 0; } o.yaw = Math.atan2(dx, dz); }
    return r;
  };

  // ---------------------------------------------------------------- how they sound (made here of audio.js's pieces)
  const mk = (pos, dur, vol, fn, wet) => { if (G.sfx && G.sfx.make) G.sfx.make(pos, dur, vol, fn, wet); };
  const knock = (k, t, f, g, d) => { k.nz({ t, buf: 'brown', f: [['lowpass', f]], g, a: 0.002, d: d || 0.12 }); k.nz({ t: t + 0.004, buf: 'pink', f: [['bandpass', f * 2.6, 1.2]], g: g * 0.35, a: 0.001, d: (d || 0.12) * 0.5 }); };
  const grit = (k, t, d, g, f) => { const n = Math.max(3, Math.round(d * 46)); for (let i = 0; i < n; i++) k.nz({ t: t + d * (i + Math.random() * 0.8) / n, buf: 'pink', f: [['bandpass', k.vr(f || 1500, 0.4), 3]], g: g * (0.35 + 0.65 * Math.random()), a: 0.0008, d: 0.016 }); };
  // a voice that will not run on: the same scrap of it over and over, cut off short each time
  const stut = (k, t, n, step, f, g) => { for (let i = 0; i < n; i++) { const u = t + i * step; k.tn({ t: u, type: 'sawtooth', lp: 760, f0: f, f1: f * 0.9, g: g * 0.3, a: 0.004, d: step * 0.62 }); k.tn({ t: u, type: 'sawtooth', lp: 1500, f0: f * 1.5, f1: f * 1.36, g: g * 0.1, a: 0.004, d: step * 0.55 }); k.nz({ t: u, buf: 'pink', f: [['bandpass', 980, 2.2]], g: g * 0.5, a: 0.006, d: step * 0.5 }); k.nz({ t: u + step * 0.66, f: [['highpass', 2400]], g: g * 0.16, a: 0.0005, d: 0.004 }); } };
  const SND = {
    man(pos, v, p) { mk(pos, 0.9, 0.5 * v, (k) => { const f = k.vr(104, 0.14) * (p || 1); stut(k, k.t, 3 + ((Math.random() * 3) | 0), k.vr(0.085, 0.2), f, 1); stut(k, k.t + 0.46, 2, 0.15, f * 0.8, 0.8); }); },
    manDies(pos) { mk(pos, 1.7, 0.8, (k) => { stut(k, k.t, 7, 0.06, 120, 1); stut(k, k.t + 0.44, 4, 0.13, 88, 0.8); knock(k, k.t + 0.34, 360, 0.7, 0.14); knock(k, k.t + 0.62, 300, 1, 0.18); grit(k, k.t + 0.6, 0.5, 0.35, 1300); }); },
    step(pos, v) { mk(pos, 0.2, 0.17 * v, (k) => { knock(k, k.t, k.vr(330, 0.2), 0.9, 0.06); grit(k, k.t + 0.02, 0.06, 0.25, 1700); }); },
    block(pos, v, p) { mk(pos, 0.7, 0.55 * v, (k) => { const f = p || 1; for (let i = 0; i < 4; i++) knock(k, k.t + i * k.vr(0.07, 0.3), 420 * f * (1 + 0.2 * (i % 2)), 0.75 - 0.12 * i, 0.07); grit(k, k.t, 0.34, 0.4, 1200 * f); }); },
    tumble(pos, v, p) { mk(pos, 0.4, 0.5 * v, (k) => { knock(k, k.t, k.vr(250, 0.15) * p, 1, 0.15 / Math.sqrt(p)); knock(k, k.t + 0.03, 520 * p, 0.35, 0.05); grit(k, k.t + 0.01, 0.13, 0.3, 1500 * p); }); },
    breaks(pos, p) { mk(pos, 1.3, 0.9, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['lowpass', 1900 * p]], g: 1, a: 0.001, d: 0.07 }); for (let i = 0; i < 7; i++) knock(k, k.t + 0.03 + i * k.vr(0.085, 0.4), k.vr(390, 0.35) * p, 0.95 - i * 0.1, 0.1); grit(k, k.t, 0.9, 0.5, 1300 * p); }); },
  };
  if (G.sfx && G.sfx.monster) {
    const mon0 = G.sfx.monster, md0 = G.sfx.monsterDie;
    G.sfx.monster = function (pos, kind, pitch, vol) { if (kind === 'glman') return SND.man(pos, vol || 1, pitch); if (kind === 'glcube') return SND.block(pos, vol || 1, pitch); return mon0.apply(this, arguments); };
    G.sfx.monsterDie = function (pos, kind, pitch) { if (kind === 'glman') return SND.manDies(pos); if (kind === 'glcube') return SND.breaks(pos, pitch || 1); return md0.apply(this, arguments); };
  }

  // ---------------------------------------------------------------- what comes off them, on every screen
  const camD = (p) => p.distanceTo(G.camera.position), DUST = 0x8c877e;
  // chips of what they are made of, square, thrown from p
  const chips = (p, n, v, s) => { for (let i = 0; i < n; i++) { const a = RN(0, TAU), q = v * RN(0.4, 1), c = [[0.5, 0.49, 0.47], [0.4, 0.22, 0.16], [0.62, 0.65, 0.67]][(Math.random() * 3) | 0]; FX().norm.spawn(p.x, p.y, p.z, sin(a) * q, RN(0.3, 1) * v, cos(a) * q, RN(0.4, 0.8), s * RN(0.5, 1.2), s * 0.4, c[0], c[1], c[2], 0.95, 9, 0.6); } };
  const AMB = {
    man(e, dt, near) { const b = e.model.glk, g = e.model.man; if (near && b.v > 0.5) { b.stp = (b.stp || 0) + b.v * dt; if (b.stp > 0.8) { b.stp = 0; if (camD(e.pos) < 17) SND.step(e.pos, c01(b.v / 3)); } } if (near && b.hurt > 0.3 && Math.random() < dt * 5 * b.hurt) { g.spine.localToWorld(_o.set(RN(-0.14, 0.14), 0.02, 0.06)); chips(_o, 1, 0.8, 0.035); } },
    cube(e, dt, near) { const b = e.model.glk; if (b.land !== b.heard) { const first = b.heard === undefined; b.heard = b.land; if (!first && near) { const v = c01(0.35 + b.v / 9) * (b.s > 0.75 ? 1 : 0.6); SND.tumble(e.pos, v, b.s > 0.75 ? 1 : 1.5); if (b.v > 1) FX().dust(V(e.pos.x + sin(b.psi) * HF * b.s, e.pos.y + 0.04, e.pos.z + cos(b.psi) * HF * b.s), V(0, 0.25, 0), DUST, b.v > 6 ? 4 : 2); } } if (near && b.hurt > 0.4 && Math.random() < dt * 4 * b.hurt) chips(e.centerPos(), 1, 1, 0.04 * b.s); },
  };
  const DFX = {
    man(e, T0, T) { if (camD(e.pos) > 40) return; if (T0 <= 0) { e.model.man.spine.localToWorld(_o.set(0, 0.03, 0)); chips(_o, 10, 2.2, 0.05); } if (T0 < 0.58 && T >= 0.58) FX().dust(V(e.pos.x + sin(e.yaw) * 0.3, e.pos.y + 0.05, e.pos.z + cos(e.yaw) * 0.3), V(0, 0.25, 0), DUST, 5); },
    cube(e, T0, T) { if (camD(e.pos) > 40) return; const s = e.model.scale || 1; if (T0 <= 0) { chips(e.centerPos(), s > 0.75 ? 22 : 10, 3 * Math.sqrt(s), 0.07 * s); FX().dust(V(e.pos.x, e.pos.y + 0.3 * s, e.pos.z), V(0, 0.4, 0), DUST, s > 0.75 ? 7 : 3); } },
  };
  const an0 = EP.animate, ud0 = EP.updateDeath;
  EP.animate = function (dt) {
    const m = this.model, b = m && m.glk, kd = this.def.glk;
    if (b) { const r0 = b.rise; feed(this, b, dt); if (kd === 'cube') rolling(this, b, dt); if (this.state === 'spawn' && r0 === 1 && b.rise < 1 && camD(this.pos) < 40) { if (kd === 'man') SND.man(this.pos, 0.7, 1); else SND.block(this.pos, 0.7, b.s > 0.75 ? 1 : 1.4); } }
    const r = an0.call(this, dt);
    if (b && dt > 0 && this.alive && !this.dying && this.state !== 'spawn') AMB[kd](this, dt, camD(this.pos) < 26);
    return r;
  };
  EP.updateDeath = function (dt) { const T0 = this.deathT, r = ud0.call(this, dt), f = this.model && this.model.glk && DFX[this.def.glk]; if (f && !this.removed) f(this, T0, this.deathT); return r; };

  // ================================================================ their blows (foemoves.js)
  const H = MV.H, WARN = 0xff6040, strike = (id) => (e, J, q) => { const f = e.model.strike; if (f) f(id, { w: q.w, k: q.ph ? q.k : -1 }); };
  const lvl = (toT, h) => Math.abs(toT.y) < h, dirTo = (toT) => H.flat(toT.x, toT.z), size = (e) => e.model.scale || 1;
  // the one of them that stands at p, on this screen
  const whose = (k, p) => { let o = null, bd = 2.5; for (const e of E.list) { if (e.def.glk !== k || !e.model || !e.model.glk) continue; const d = e.pos.distanceTo(p); if (d < bd) { bd = d; o = e; } } return o && o.model.glk; };
  // whether the body of t is within r of the line a - b (the body stood up from its feet to the top of its head: looked at in the air, not along the floor)
  const caught = (t, a, b, r) => { const top = (t.eye ? Math.max(0.5, t.eye.y - t.pos.y) : 1.1) + 0.25, n = Math.max(2, Math.ceil(a.distanceTo(b) / 0.2)); for (let i = 0; i <= n; i++) { const k = i / n, y = lerp(a.y, b.y, k), dy = y - cl(y, t.pos.y, t.pos.y + top); if (Math.hypot(lerp(a.x, b.x, k) - t.pos.x, dy, lerp(a.z, b.z, k) - t.pos.z) < r + 0.3) return true; } return false; };

  // ------------------------------------------------ the man
  // where the arm will have got to, told to every screen as he settles on it (T: for how long it holds)
  MV.V.glArm = (p, at, T) => { const b = whose('man', p); if (b) { b.tip.copy(at); b.tipT = T; } };
  MV.V.glWall = (at) => { chips(at, 8, 2, 0.05); FX().dust(at.clone(), V(0, 0.2, 0), DUST, 3); };
  MV.S.glPull = (pos) => mk(pos, 0.9, 0.7, (k) => { for (let i = 0; i < 9; i++) knock(k, k.t + 0.04 + i * 0.052, 620 + i * 60, 0.5, 0.03); k.tn({ t: k.t, type: 'sawtooth', lp: 900, f0: 62, f1: 150, fd: 0.7, g: 0.16, a: 0.5, d: 0.14 }); });
  MV.S.glOut = (pos) => mk(pos, 0.6, 1, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 500, 1.1, 2300, 0.1]], g: 1, a: 0.02, d: 0.12 }); for (let i = 0; i < 8; i++) knock(k, k.t + i * 0.012, 900 - i * 40, 0.5, 0.025); knock(k, k.t + 0.11, 420, 0.9, 0.1); });
  MV.S.glBack = (pos) => mk(pos, 0.6, 0.45, (k) => { for (let i = 0; i < 9; i++) knock(k, k.t + 0.04 * i * (1 + i * 0.04), 560 + 50 * i, 0.5, 0.03); });
  MV.S.glSlam = (pos) => mk(pos, 0.8, 1, (k) => { k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 420, 1.1, 1500, 0.12]], g: 0.8, a: 0.05, d: 0.08 }); knock(k, k.t + 0.13, 240, 1.1, 0.2); knock(k, k.t + 0.15, 620, 0.6, 0.08); grit(k, k.t + 0.14, 0.35, 0.5, 1400); });
  // reach: his right arm is drawn back into itself behind his shoulder; he is still, and it is there. It goes as far as it is long or as the wall
  // is, out of his shoulder straight for your breast, and where it will go is settled LOCK before it does
  const RC = { max: 7.6, wind: 1.0, lock: 0.46, r: 0.13 }, _s = V(), _e = V();
  const clearLine = (o, d, L) => { const w = G.world; let l = L; for (const s of [0, -0.13, 0.13]) { const r = w.raycast(V(o.x - d.z * s, o.y, o.z + d.x * s), d, L); if (r) l = Math.min(l, r.t); } return l; };
  const reachM = {
    id: 'reach', k: 'n', w: 5,
    can(e, t, toT, d) { const z = size(e); if (d < 1.9 || d > RC.max * z - 0.9 || toT.y > 3.2 || toT.y < -4) return null; shoulder(e.pos, Math.atan2(toT.x, toT.z), z, -1, _s); return H.sees(_s, t.eye) ? RC.wind : null; },
    begin(e, A) { MV.sound('glPull', e.centerPos()); A.hit = 0; },
    update(e, A, dt, tgt, toT) {
      const z = size(e);
      if (!A.on) {
        if (A.t < A.wind - RC.lock) return MV.STAND; A.lockYaw = true; if (A.to) { e.yaw += U.wrapAngle(A.yaw - e.yaw) * Math.min(1, dt * 16); return MV.STAND; }
        const f = dirTo(toT); A.yaw = Math.atan2(f.x, f.z); A.o = shoulder(e.pos, A.yaw, z, -1, V()); const at = V(tgt.pos.x, tgt.eye.y - 0.2, tgt.pos.z), v = at.clone().sub(A.o), D = v.length() || 1; v.divideScalar(D); const L = Math.min(RC.max * z, D + 1.1), l = clearLine(A.o, v, L); A.wall = l < L - 0.01; A.v = v; A.L = Math.max(0.4, l - (A.wall ? 0.08 : 0)); A.to = A.o.clone().addScaledVector(v, A.L);
        const g = H.onFloor(e.pos), n = H.flat(v.x, v.z), q = Math.hypot(v.x, v.z) * A.L; g.x = A.o.x; g.z = A.o.z; H.lane(A, g, g.clone().addScaledVector(n, q + 0.1), 0.5, A.wind - A.t, WARN); MV.show('glArm', e.pos, A.to, A.wind - A.t + OUT.back + 0.15); return MV.STAND;
      }
      if (!A.to) { MV.end(e); return MV.STAND; }
      e.yaw = A.yaw; if (!A.gone) { A.gone = true; MV.sound('glOut', A.o); if (A.wall) MV.show('glWall', A.to); }
      if (A.s < OUT.hold) { _e.copy(A.o).addScaledVector(A.v, A.L * ext(A.s)); MV.each(tgt, (t) => { if (caught(t, A.o, _e, RC.r * z) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1, { src: 'melee', dir: H.flat(A.v.x, A.v.z), knock: 5, shake: 0.35 }); }); }
      else if (!A.home) { A.home = true; MV.sound('glBack', e.centerPos()); }
      if (A.s > OUT.back + 0.15) MV.end(e); return MV.STAND;
    },
    pose: strike('reach'),
    // (settled: dust along the line it will take, so it is seen from a height too)
    fx(e, q) { const b = e.model.glk; if (q.ph || !(b.tipT > 0) || q.w < 0.5) return; shoulder(e.pos, e.yaw, size(e), -1, _s); const n = Math.ceil(q.dt * 90); for (let i = 0; i < n; i++) { const k = Math.random(); FX().norm.spawn(lerp(_s.x, b.tip.x, k), lerp(_s.y, b.tip.y, k), lerp(_s.z, b.tip.z, k), RN(-0.1, 0.1), RN(-0.1, 0.1), RN(-0.1, 0.1), 0.26, 0.035, 0.02, 0.86, 0.9, 0.93, 0.75, 0, 0); } },
  };
  // sweep: the same arm, three metres of it, round from his right to his left at the height of a belt
  const sweep = {
    id: 'sweep', k: 'n', melee: true, lockYaw: true, w: 4,
    can: (e, t, toT, d) => (d < SWP.R * size(e) - 0.35 && lvl(toT, 1.2) ? 0.7 : null),
    begin(e, A, t, toT) { const f = dirTo(toT); A.p = H.onFloor(e.pos); A.yaw = Math.atan2(f.x, f.z); H.fan(A, A.p, A.yaw, SWP.R * size(e), SWP.a + 0.06, A.wind, WARN); MV.sound('glPull', e.centerPos()); },
    update(e, A, dt, tgt) {
      const z = size(e); e.yaw += U.wrapAngle(A.yaw - e.yaw) * Math.min(1, dt * 14); if (!A.on) return MV.STAND; e.yaw = A.yaw;
      if (!A.gone) { A.gone = true; MV.sound('glOut', e.centerPos()); A.a = swAt(0); }
      if (A.s < SWP.T + 0.05) { const a1 = swAt(A.s), n = Math.max(1, Math.ceil((a1 - A.a) / 0.12)); for (let i = 1; i <= n; i++) { sweepTo(e.pos, A.yaw, z, lerp(A.a, a1, i / n), _e); _s.set(e.pos.x, _e.y, e.pos.z); MV.each(tgt, (t) => { if (caught(t, _s, _e, 0.12 * z) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 0.9, { src: 'melee', knock: 4, shake: 0.3 }); }); } A.a = a1; }
      if (A.s > 0.95) MV.end(e); return MV.STAND;
    },
    pose: strike('sweep'),
  };
  // slam: both arms go up, and up, and come down before him their whole length
  const slam = {
    id: 'slam', k: 'b', lockYaw: true, w: 3,
    can(e, t, toT, d) { const z = size(e); if (d < 1.2 || d > SLM.L * z - 0.4 || !lvl(toT, 0.9) || !e.grounded) return null; const f = dirTo(toT), p = H.onFloor(e.pos); return H.run(p, f, SLM.L * z) > d - 0.1 ? 1.15 : null; },
    begin(e, A, t, toT) { const z = size(e), f = dirTo(toT), p = A.p = H.onFloor(e.pos); A.f = f; A.yaw = Math.atan2(f.x, f.z); A.L = Math.max(1.2, H.run(p, f, SLM.L * z)); A.b = p.clone().addScaledVector(f, A.L); H.lane(A, p.clone().addScaledVector(f, 0.3), A.b, 1.15 * z, A.wind + SLM.T, WARN); MV.show('glArm', e.pos, A.b, A.wind + 1.4); MV.sound('glPull', e.centerPos()); },
    update(e, A, dt, tgt) {
      const z = size(e); e.yaw += U.wrapAngle(A.yaw - e.yaw) * Math.min(1, dt * 14); if (!A.on) return MV.STAND; e.yaw = A.yaw;
      if (!A.gone) { A.gone = true; MV.sound('glSlam', A.p.clone().addScaledVector(A.f, A.L * 0.5)); }
      if (A.s >= SLM.T - 0.02 && !A.down) { A.down = true; MV.show('glSlam', A.p, A.b); }
      if (A.down && A.s < SLM.T + 0.12) MV.each(tgt, (t) => { if (H.inLane(t, A.p, A.b, 0.42 * z, 0.55) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1.3, { src: 'aoe', dir: A.f, knock: 3, up: 3, shake: 0.5 }); });
      if (A.s > 1.2) MV.end(e); return MV.STAND;
    },
    pose: strike('slam'),
  };
  MV.V.glSlam = (a, b) => { const n = 6; for (let i = 1; i <= n; i++) { const p = V(lerp(a.x, b.x, i / n), a.y + 0.06, lerp(a.z, b.z, i / n)); FX().dust(p, V(0, 0.45, 0), DUST, 2); if (i % 2) chips(p, 4, 2, 0.045); } };
  MV.set('ff_halfman', [reachM, sweep, slam]);
  // (how much room there is over him for the arms to go up into: each screen's own ceiling)
  { const p0 = slam.pose; slam.pose = (e, J, q) => { const b = e.model.glk; if (!q.ph && q.w < 0.12 || b.upTo === undefined) { const r = G.world && G.world.raycast ? G.world.raycast(V(e.pos.x, e.pos.y + 1.5, e.pos.z), UP, 5) : null; b.upTo = cl(((r ? r.t : 5) - 0.25) / size(e), 0.5, SLM.up); } p0(e, J, q); }; }

  // ------------------------------------------------ the block
  const onFace = (e) => { const b = e.model.glk; return !b || !b.cube || flatOn(b, 0.09); }, whole1 = (e) => size(e) > 0.75;
  MV.S.glLean = (pos) => mk(pos, 0.9, 0.7, (k) => { grit(k, k.t, 0.62, 0.7, 900); k.nz({ t: k.t, buf: 'brown', f: [['bandpass', 170, 1.6, 330, 0.6]], g: 1, a: 0.3, d: 0.34 }); });
  MV.S.glThump = (pos) => mk(pos, 0.9, 1.05, (k) => { knock(k, k.t, 190, 1.3, 0.24); knock(k, k.t + 0.02, 520, 0.6, 0.09); grit(k, k.t + 0.02, 0.4, 0.5, 1300); });
  MV.S.glSpit = (pos) => mk(pos, 0.3, 0.75, (k) => { knock(k, k.t, 560, 1, 0.06); k.nz({ t: k.t, buf: 'pink', f: [['bandpass', 700, 1.2, 1900, 0.1]], g: 0.6, a: 0.02, d: 0.1 }); });
  // roll: it rocks back on its hind edge, and comes: so many times over, and no further
  const RL = { v: 10, max: 7.7, wind: 0.85 };
  const roll = {
    id: 'roll', k: 'n', melee: true, lockYaw: true,
    can(e, t, toT, d) { const z = size(e), far = whole1(e) ? RL.max : 4.9; if (d > far - 1 || !lvl(toT, 1.1) || !e.grounded || !onFace(e)) return null; const a = SD * z; return H.run(H.onFloor(e.pos), dirTo(toT), Math.min(d, 2 * a)) >= Math.min(d - 0.6, 2 * a - 0.5) ? RL.wind : null; },
    begin(e, A, t, toT, d) { const z = size(e), a = SD * z, far = whole1(e) ? RL.max : 4.9, f = dirTo(toT), p = A.p = H.onFloor(e.pos); let n = cl(Math.ceil((d + 1.3 * z) / a), 2, Math.floor(far / a)); const L = H.run(p, f, n * a + HF * z + 0.5); n = Math.max(1, Math.min(n, Math.floor((L - HF * z + 0.1) / a))); A.f = f; A.yaw = Math.atan2(f.x, f.z); A.n = n; A.L = n * a; A.T = A.L / (RL.v * (z < 0.75 ? 0.82 : 1)); A.v = A.L / A.T; H.lane(A, p.clone().addScaledVector(f, -HF * z * 0.5), p.clone().addScaledVector(f, A.L + HF * z), SD * z * 1.08, A.wind + A.T * 0.8, WARN); MV.sound('glLean', e.centerPos()); },
    update(e, A, dt, tgt) {
      const z = size(e); e.yaw += U.wrapAngle(A.yaw - e.yaw) * Math.min(1, dt * 14); if (!A.on) return MV.STAND; e.yaw = A.yaw; if (A.p0 === undefined) { A.p0 = e.pos.clone(); A.went = 0; }
      A.went = (e.pos.x - A.p0.x) * A.f.x + (e.pos.z - A.p0.z) * A.f.z; const left = A.L - A.went, over = left < 0.01 || A.s > A.T + 0.3;
      if (!over) MV.each(tgt, (t) => { const x = t.pos.x - e.pos.x, y = t.pos.y - e.pos.y, w = t.pos.z - e.pos.z, al = x * A.f.x + w * A.f.z, ac = Math.abs(x * A.f.z - w * A.f.x); if (Math.abs(al) < HF * z + 0.38 && ac < HF * z + 0.28 && y < 1.25 * z && y > -1.5 && E.reaches(e, t) && MV.once(A, t)) { const sd = Math.sign(x * A.f.z - w * A.f.x) || 1; H.hit(e, t, 1, { src: 'melee', dir: H.flat(A.f.x * 0.7 + A.f.z * sd * 0.7, A.f.z * 0.7 - A.f.x * sd * 0.7), knock: 7, up: 2, shake: 0.45 }); } });
      if (over) { if (A.rest === undefined) A.rest = A.s; if (A.s > A.rest + 0.7) MV.end(e); return MV.STAND; }
      return { x: A.f.x, z: A.f.z, speed: dt > 0 ? Math.min(A.v, left / dt) : A.v };
    },
    pose: strike('roll'),
  };
  // drop: it shuts tight, and is up; once right over in the air, and down on its face where the ring is
  const DP = { r: 1.35, wind: 0.75, max: 8 };
  MV.V.glDrop = (p, T) => { const b = whose('cube', p); if (b) b.T = T; };
  MV.V.glDown = (p, z) => { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; FX().dust(V(p.x + sin(a) * HF * z, p.y + 0.05, p.z + cos(a) * HF * z), V(sin(a) * 1.2, 0.3, cos(a) * 1.2), DUST, 1); } chips(V(p.x, p.y + 0.1, p.z), 8, 2.4, 0.05 * z); };
  const drop = {
    id: 'drop', k: 'n', melee: true, lockYaw: true, w: 4,
    can(e, t, toT, d) { const z = size(e), far = whole1(e) ? DP.max : 5; if (d < 2 || d > far || toT.y > 1.3 || toT.y < -5 || !e.grounded || !onFace(e)) return null; const f = H.floor(t.pos.x, t.pos.y, t.pos.z); if (f == null || t.pos.y - f > 2.2 || !H.walk(t.pos.x, t.pos.z, f)) return null; if (!H.sees(V(e.pos.x, e.pos.y + 1.1 * z, e.pos.z), V(t.pos.x, f + 0.8, t.pos.z))) return null; return f - e.pos.y > -0.6 && H.run(H.onFloor(e.pos), dirTo(toT), d) < d - 0.7 ? null : DP.wind; },
    begin(e, A, t, toT, d) { const f = dirTo(toT), z = size(e), y = H.floor(t.pos.x, t.pos.y, t.pos.z); A.c = V(t.pos.x - f.x * 0.2, y == null ? t.pos.y : y, t.pos.z - f.z * 0.2); A.T = cl(0.5 + d / 20, 0.58, 0.9); A.yaw = Math.atan2(f.x, f.z); H.ring(A, A.c, DP.r * z, A.wind + A.T, WARN); MV.show('glDrop', e.pos, A.T); MV.sound('glLean', e.centerPos()); },
    update(e, A, dt, tgt) {
      const z = size(e); e.yaw += U.wrapAngle(A.yaw - e.yaw) * Math.min(1, dt * 14); if (!A.on) return MV.STAND;
      if (!A.off) { A.off = true; const dx = A.c.x - e.pos.x, dz = A.c.z - e.pos.z, l = Math.hypot(dx, dz) || 1e-3; A.f = V(dx / l, 0, dz / l); A.v = l / A.T; e.vel.set(0, 0, 0); e.leapUp((A.c.y - e.pos.y + 11 * A.T * A.T) / A.T, A.c, A.T); MV.sound('glSpit', e.centerPos()); }
      const land = A.s >= A.T || A.s > 0.15 && e.grounded; if (!A.land && land) { A.land = A.s; A.at = H.onFloor(e.pos); MV.show('glDown', A.at, z); MV.sound('glThump', A.at); }
      if (A.land !== undefined && A.s - A.land < 0.1) MV.each(tgt, (t) => { if (H.inRing(t, A.at, DP.r * z, 0.9 * z) && E.reaches(e, t) && MV.once(A, t)) H.hit(e, t, 1.1, { src: 'aoe', from: A.at, knock: 5, up: 2, shake: 0.5 }); });
      if (A.land !== undefined && A.s > A.land + 0.8 || A.s > 3) MV.end(e);
      return A.land === undefined ? { x: A.f.x, z: A.f.z, speed: A.v } : MV.STAND;
    },
    pose: strike('drop'),
  };
  // blocks: it opens along its cuts, the crumbs of its corner hang over it, and go one after another across where you are. (Only a whole one)
  const BL = { a: [-0.42, -0.21, 0, 0.21, 0.42], v: 15, g: 6, wind: 1.05, lock: 0.3, step: 0.075 };
  if (MV.shotShape) MV.shotShape('glblock', () => { const M = new Mk(), s = 0.16; M.slab(-s / 2, -s / 2, s / 2, s / 2, -s / 2, s / 2, 0.016, BRICK, 0.012, 3); M.quad([-s / 2, -s / 2, -s / 2], [s / 2, -s / 2, -s / 2], [s / 2, s / 2, -s / 2], [-s / 2, s / 2, -s / 2], sh(BRICK, 0.6), [0, 0, -1]); return [{ g: M.done(), m: 'ceramic' }]; });
  const perch = (e, i, t, out) => { const z = size(e), x = (i - 2) * 0.34 * z, y = e.pos.y + (1.62 + 0.07 * sin(t * 3 + i * 1.3) + 0.14 * (1 - Math.abs(i - 2) / 2)) * z; return out.set(e.pos.x + cos(e.yaw) * x, y, e.pos.z - sin(e.yaw) * x); };
  const blocks = {
    id: 'blocks', k: 'b', w: 4,
    can: (e, t, toT, d) => (whole1(e) && d > 2.8 && d < 17 && onFace(e) && H.sees(V(e.pos.x, e.pos.y + 1.6 * size(e), e.pos.z), t.eye) ? BL.wind : null),
    begin(e, A, t) { A.i = 0; A.aim = t.eye.clone(); MV.sound('glLean', e.centerPos()); },
    update(e, A, dt, tgt) {
      if (A.t < A.wind - BL.lock) { A.aim.copy(tgt.eye); return MV.STAND; } A.lockYaw = true; if (!A.on) return MV.STAND;
      while (A.i < 5 && A.s >= A.i * BL.step) { const i = A.i++, p = perch(e, i, G.game.time, V()); if (!H.sees(e.centerPos(), p)) continue; const x = A.aim.x - e.pos.x, z = A.aim.z - e.pos.z, c = cos(BL.a[i]), s = sin(BL.a[i]), at = V(e.pos.x + x * c + z * s, A.aim.y - 0.2, e.pos.z + z * c - x * s), d = at.sub(p), T = Math.max(0.15, d.length() / BL.v), v = V(d.x / T, d.y / T + 0.5 * BL.g * T, d.z / T), sp = v.length(); H.shoot(e, 'glblock', p, v.divideScalar(sp), sp, { grav: BL.g, dmg: e.dmg * 0.5, radius: 0.21, life: 3 }); MV.sound('glSpit', p); }
      if (A.s > 1.1) MV.end(e); return MV.STAND;
    },
    pose: strike('blocks'),
    fx(e, q) { const g = MV.on(e, 'blk', e.model.group, (g0) => { const M = new Mk(), s = 0.16; M.slab(-s / 2, -s / 2, s / 2, s / 2, -s / 2, s / 2, 0.016, BRICK, 0.012, 3); M.quad([-s / 2, -s / 2, -s / 2], [s / 2, -s / 2, -s / 2], [s / 2, s / 2, -s / 2], [-s / 2, s / 2, -s / 2], sh(BRICK, 0.6), [0, 0, -1]); const gg = gk('gl_shot', () => M.done()); for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(gg, e.model.M.skin); m.castShadow = true; g0.add(m); } }), z = size(e);
      g.children.forEach((m, i) => { const k = seg(q.w, 0.08 * i, 0.35 + 0.1 * i); m.visible = q.ph ? q.k < i * BL.step : k > 0.02; perch(e, i, G.game.time, _o); g.worldToLocal(_o); m.position.set(lerp(0, _o.x, k), lerp(0.7 * z, _o.y, k), lerp(0, _o.z, k)); m.rotation.set(G.game.time * 1.3 + i, G.game.time * 0.9 + i * 2, 0); m.scale.setScalar(z * k); }); },
  };
  MV.set('ff_block', [roll, drop, blocks]);
  MV.WARM.push(() => { const C0 = G.combat, g = new THREE.Group(), m = C0.shotModel && C0.shotModel('glblock'); if (m) g.add(m); return g; });

  // ---------------------------------------------------------------- the variants (as fieldvars.js makes them, for the two that come after it)
  const FV = G.FOE_VARY, VR = G.FieldVars;
  if (FV && VR) {
    Object.assign(VR.BODY, { ff_block: ['stone'] });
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
