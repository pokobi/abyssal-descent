'use strict';
// The guardian of the glowing mushroom wood (shroom), 胞子の母 (THE SPORE MOTHER): a mushroom taller than a house that has pulled its roots out of
// the ground and walks on them.
//  - Its cap is eight lobes hung round a crown. Shut, they hang down round the stalk like a closed umbrella: it is dark but for the thin lines between
//    them, and every blow does half. Open, they stand out like a roof and everything beneath them burns: the heart hangs there.
//  - Shut it fights with its body (the cap brought down like a hammer, a blade of bracket fungus, roots driven up, the ground itself); open it gives
//    off spores. After no more than two of the first comes one of the second.
//  - Enough harm to the heart while it is open, and it goes limp. At two thirds of its health its veil falls, at one third two of its lobes.
//  - Every piece is a node right under the root, set each frame (poseBody), so only places and turns go to the guests. How it glows, how open it is and
//    the field of roots ride on the places of three hidden joints (sig, sig2, sig3), read back on both sides (readLooks).
(function () {
  const ID = 'fb_shroom', FIELD = 'shroom';
  const DEF = {
    id: ID, name: '胞子の母', title: 'THE SPORE MOTHER', icon: '🍄', field: true,
    desc: '森でいちばん古いキノコ。根を抜いて歩き、傘の裏の光で胞子を育てる。調査隊の最後の記録には、光が歩いて来るとだけある。',
    mech: ['傘を閉じている間は被ダメージ-50%', '傘が開くと傘の裏の核が弱点（+100%）', '開いた核へ大ダメージで傘が垂れて倒れ込む', '棚茸の薙ぎ払いと衝撃はジャンプで回避', '傘回しはしゃがんで回避', '胞子の雨は傘の下に降らない', 'HP1/3で傘が欠け、閉じても被ダメージ-25%'],
  };
  if (G.BOSSES && !G.BOSSES.some((b) => b.id === ID)) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
  if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['poison', 'fire'];
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {})[FIELD] = ID; } // (its field's guardian, every time: runplan.js R.fixedBoss)
  // ---- the numbers, in one place (base health and blows at the deep tier's measure: R.TIER_POW.ruin = 6500 / 30)
  const NUM = {
    hp: 6500,
    guard: 0.5, torn: 0.75,        // what a blow does while the cap is shut; and once two of its lobes are gone
    jolt: 0.06, joltGap: 16,       // this share of its health lost while it is open so, and it goes limp; not again for so long
    stun: 2.8,
    dmg: { slam: 44, ring: 18, swipe: 37, roots: 30, breath: 34, puffs: 28, whirl: 36, dig: 42, net: 30, rain: 28 },
    cloud: { dps: 10, r: 2.3, t: 5, max: 4 }, // (the spores that stay where a puff burst: never more than so many at once)
    mul: { core: 2.0, arm: 0.8, leg: 0.8, stun: 1.2 },
    speed: 3.5, turn: 1.9, range: 9, radius: 2.4,
    cd: [1.45, 1.2, 1.0],
    p2: 2 / 3, p3: 1 / 3,
  };
  // ---- the three looks (a group of two or three in the extra wears them: setVariant): the cap / its warts / the stalk / the roots / the glow / the sacs
  const VARS = [
    { cap: [0.34, 0.075, 0.13], wart: [0.72, 0.6, 0.52], stalk: [0.62, 0.55, 0.5], root: [0.3, 0.23, 0.2], hot: 0x5cffb0, sac: 0xd8ffc0 },   // wine-red, foxfire beneath
    { cap: [0.66, 0.62, 0.56], wart: [0.34, 0.28, 0.36], stalk: [0.5, 0.48, 0.54], root: [0.26, 0.24, 0.3], hot: 0xa878ff, sac: 0xf0d8ff },  // bone-pale, violet beneath
    { cap: [0.06, 0.06, 0.075], wart: [0.42, 0.2, 0.2], stalk: [0.3, 0.27, 0.27], root: [0.15, 0.13, 0.13], hot: 0xff6eb4, sac: 0xffe0d0 },  // ink-black, rose beneath
  ];
  const COL = { phys: 0xff5030, duck: 0xffb020 };
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] }; // (where a group stands, multiboss.js)

  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const PI = Math.PI, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, k) => a + (b - a) * k;
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const HB = () => G.enemies._.HB;
  let SEEDN = 7; const rnd = (a, b) => { SEEDN = (SEEDN * 16807) % 2147483647; return a + (b - a) * SEEDN / 2147483647; };
  const h3 = (x, y, z) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1440662683)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  // ================================================================ surfaces it paints for itself, once: the skin of the cap, the fibre of the stalk
  const TX = {};
  const vn2 = (x, y, s, p) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), m = (q) => ((q % p) + p) % p, i0 = m(i), i1 = m(i + 1), j0 = m(j), j1 = m(j + 1), k = h3(i0, j0, s), l = h3(i1, j0, s), c = h3(i0, j1, s), d = h3(i1, j1, s); return k + (l - k) * u + (c - k) * v + (k - l - c + d) * u * v; };
  function surface(name, size, str, fn) {
    if (TX[name]) return TX[name];
    const col = new Uint8Array(size * size * 4), hg = new Float32Array(size * size), o = [0, 0, 0, 0];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { fn(x / size, y / size, o); const i = y * size + x; for (let c = 0; c < 3; c++) col[i * 4 + c] = clamp(o[c] * 255, 0, 255); col[i * 4 + 3] = 255; hg[i] = o[3]; }
    const nor = new Uint8Array(size * size * 4), H = (x, y) => hg[((y + size) % size) * size + (x + size) % size];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const nx = (H(x - 1, y) - H(x + 1, y)) * str, ny = (H(x, y - 1) - H(x, y + 1)) * str, l = Math.hypot(nx, ny, 1), i = (y * size + x) * 4; nor[i] = (nx / l * 0.5 + 0.5) * 255; nor[i + 1] = (ny / l * 0.5 + 0.5) * 255; nor[i + 2] = (1 / l * 0.5 + 0.5) * 255; nor[i + 3] = 255; }
    const mk = (d, srgb) => { const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    return (TX[name] = { map: mk(col, true), normalMap: mk(nor, false) });
  }
  function surfaces() {
    if (TX.ok) return TX;
    // (the cap: fine fibres run out to its rim, the skin cracked between them into scales, slug-bitten here and there)
    surface('cap', 256, 2.4, (u, v, o) => {
      const t = (vn2(u * 4, v * 4, 3, 4) - 0.5) * 2, f = vn2(u * 72 + t, v * 9, 5, 72), g = vn2(u * 120, v * 120, 7, 120), s = vn2(u * 5, v * 5, 9, 5), c1 = Math.abs(vn2(u * 11 + t * 0.4, v * 7, 11, 77) - 0.5), cr = clamp(1 - c1 * 22, 0, 1) * clamp(s * 2.2 - 0.6, 0, 1), bite = clamp((vn2(u * 17, v * 17, 13, 17) - 0.84) * 14, 0, 1);
      const k = 0.78 + (s - 0.5) * 0.32 + (f - 0.5) * 0.2 + (g - 0.5) * 0.1 - cr * 0.3; o[0] = lerp(k, 0.95, bite * 0.5); o[1] = lerp(k, 0.9, bite * 0.6); o[2] = lerp(k * 1.02, 0.8, bite * 0.5); o[3] = f * 0.45 + g * 0.2 - cr * 1.1 - bite * 0.7;
    });
    // (the stalk and the roots: long fibres, split and peeling, soil in the splits)
    surface('fib', 256, 2.8, (u, v, o) => {
      const t = (vn2(u * 3, v * 3, 21, 3) - 0.5) * 3, f = vn2(u * 40 + t, v * 5, 23, 40), g = vn2(u * 96 + t * 2, v * 12, 25, 96), s = vn2(u * 4, v * 4, 27, 4), d = clamp(1 - Math.abs(f - 0.42) * 9, 0, 1) * clamp(s * 2 - 0.5, 0, 1), p = clamp((vn2(u * 22, v * 22, 29, 22) - 0.8) * 8, 0, 1);
      const k = 0.8 + (s - 0.5) * 0.24 + (f - 0.5) * 0.3 + (g - 0.5) * 0.14 - d * 0.4 - p * 0.14; o[0] = k; o[1] = k * (1 - d * 0.05); o[2] = k * (1 - d * 0.14); o[3] = f * 0.8 + g * 0.35 - d * 0.9 - p * 0.4;
    });
    TX.ok = true; return TX;
  }

  // ================================================================ the shapes (made once, kept): each piece { surface: geometry }, metres
  // limbs hang from their joint down -y. A lobe lies out along +z from its hinge, its skin up, its gills beneath
  const HIPY = 2.25, WAIST = 0.5, STK = 2.7, NCK = 1.75, HINGE = 1.32, LOBE = 3.3, TH = 1.75, SH = 2.5, ANK = 0.3, L1 = 2.6, L2 = 2.5, HAND = { L: 1.5, R: 2.9 }, NL = 8, NLEG = 6;
  const LANG = (i) => (i + 0.5) * PI * 2 / NL, FANG = [0.5, 1.5, 2.55, -2.55, -1.5, -0.5]; // (which way each lobe, each root leg stands from its middle; +x is its left)
  const PNT = [1, 1, 1];
  let GEO = null;
  // where a sheet is drawn together to a point (the top of a cap, the root of the board) it has no slope of its own: it takes its triangle's
  function mend(g) {
    const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, ix = g.index, N = ix ? ix.count : p.count, A = V(), B = V(), C = V(), ok = (i) => Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > 0.5; // (not a number: false too)
    for (let t = 0; t + 2 < N; t += 3) {
      const I = [0, 1, 2].map((k) => (ix ? ix.getX(t + k) : t + k)), bad = I.filter((i) => !ok(i)); if (!bad.length) continue; const good = I.find(ok);
      if (good !== undefined) A.set(n.getX(good), n.getY(good), n.getZ(good)); else { A.fromBufferAttribute(p, I[0]); B.fromBufferAttribute(p, I[1]).sub(A); C.fromBufferAttribute(p, I[2]).sub(A); A.crossVectors(B, C); if (A.lengthSq() < 1e-14) A.set(0, 1, 0); A.normalize(); }
      for (const i of bad) { n.setXYZ(i, A.x, A.y, A.z); if (c && !(c.getX(i) >= 0)) { if (good !== undefined) c.setXYZ(i, c.getX(good), c.getY(good), c.getZ(good)); else c.setXYZ(i, 0.5, 0.5, 0.5); } }
    }
  }
  function geo() {
    if (GEO) return GEO;
    const { paint, xf, cmerge, vn } = HB(), Gm = {}; SEEDN = 7;
    const kit = () => { const L = {}; return { add(k, g) { (L[k] || (L[k] = [])).push(g); return g; }, end() { const o = {}; for (const k in L) o[k] = cmerge(L[k]); return o; } }; };
    const tone = (c, j, f, sh) => { const J = j ?? 0.3, F = f ?? 2, s = rnd(0, 50), k0 = 1 + rnd(-J, J) * 0.3; return (x, y, z, nx, ny, nz, o) => { let k = k0 * (1 - J * 0.5 + J * vn(x * F + s, y * F, z * F)) * (0.86 + 0.14 * ny); if (sh) k *= sh(x, y, z); o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; }; };
    const even = (k) => (x, y, z, a, b, c, o) => { o[0] = o[1] = o[2] = typeof k === 'function' ? k(x, y, z) : k; };
    // a sheet given by a function of two numbers 0-1: its points, its normals (flip: to the other side)
    const sheet = (nu, nv, fn, flip) => {
      const P = [], N = [], I = [], a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], d = [0, 0, 0], e = 1e-3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, q = fn(u, v); P.push(q[0], q[1], q[2]); const A = fn(u + e, v), B = fn(u - e, v), C = fn(u, Math.min(1, v + e)), D = fn(u, Math.max(0, v - e)); for (let k = 0; k < 3; k++) { a[k] = A[k] - B[k]; b[k] = C[k] - D[k]; } void c; void d; let x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; const l = (Math.hypot(x, y, z) || 1) * (flip ? -1 : 1); N.push(x / l, y / l, z / l); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = j * (nu + 1) + i, q = p + 1, r = p + nu + 1, s = r + 1; if (flip) I.push(p, r, q, q, r, s); else I.push(p, q, r, q, s, r); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
    };
    // a length of varying girth along points, its end closed to a tip
    const root = (pts, r, n, m, twist) => {
      const C = new THREE.CatmullRomCurve3(pts.map((q) => V(...q))), F = C.computeFrenetFrames(n, false), Q = []; for (let i = 0; i <= n; i++) Q.push(C.getPoint(i / n));
      const P = [], N = [], I = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = j / m * PI * 2, R = typeof r === 'function' ? r(i / n, a + (twist || 0) * i / n) : r, c = Math.cos(a), s = Math.sin(a), nx = F.normals[i], b = F.binormals[i], x = nx.x * c + b.x * s, y = nx.y * c + b.y * s, z = nx.z * c + b.z * s; P.push(Q[i].x + x * R, Q[i].y + y * R, Q[i].z + z * R); N.push(x, y, z); }
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = i * (m + 1) + j, q = p + 1, u = p + m + 1, v = u + 1; I.push(p, q, u, q, v, u); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
    };
    const taper = (a, b) => (t) => lerp(a, b, t) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 10)));
    // strands wound about one another down -y from y0 to y1: what its arms and its root legs are made of
    const rope = (K, y0, y1, r0, r1, n, o) => {
      o = o || {}; const tw = o.tw ?? 1.6, s0 = rnd(0, 6.28); for (let i = 0; i < n; i++) { const a0 = s0 + i / n * PI * 2, q = []; for (let k = 0; k <= 6; k++) { const t = k / 6, a = a0 + tw * t, R = lerp(r0, r1, t) * 0.62 * (o.tip && k === 6 ? 0.2 : 1); q.push([Math.cos(a) * R + (o.bow ? Math.sin(t * PI) * o.bow : 0), lerp(y0, y1, t), Math.sin(a) * R]); } const w = rnd(0.85, 1.15); K.add('rot', paint(root(q, (t) => lerp(r0, r1, t) * 0.66 * w * (o.tip ? Math.sqrt(Math.max(0.01, 1 - t * t * t)) : 1), 12, 8), tone(PNT, 0.45, 2.4), 0.55)); }
      for (let i = 0; i < (o.hair ?? 5); i++) { const t = rnd(0.1, 0.9), a = rnd(0, 6.28), R = lerp(r0, r1, t), c = Math.cos(a), s = Math.sin(a), y = lerp(y0, y1, t), l = rnd(0.3, 0.75); K.add('rot', paint(root([[c * R, y, s * R], [c * (R + l * 0.5), y - l * 0.15, s * (R + l * 0.5)], [c * (R + l * 0.7), y - l * 0.75, s * (R + l * 0.7)]], taper(0.05, 0.012), 5, 5), tone([0.9, 0.85, 0.8], 0.4), 0.8)); }
      // (what glows runs down between the strands)
      for (let i = 0; i < (o.vein ?? 2); i++) { const a0 = s0 + (i + 0.5) / n * PI * 2 * (n > 3 ? 2 : 1), q = []; for (let k = 0; k <= 6; k++) { const t = 0.04 + 0.92 * k / 6, a = a0 + tw * t, R = lerp(r0, r1, t) * (o.tip ? 1 - t * 0.35 : 1) * 1.02; q.push([Math.cos(a) * R + (o.bow ? Math.sin(t * PI) * o.bow : 0), lerp(y0, y1, t), Math.sin(a) * R]); } K.add('vein', paint(root(q, 0.045, 12, 5), even(0.8), 1)); }
    };
    // a small mushroom: [x, y, z] its foot, h high, r wide, leaning (ax, az)
    const button = (K, x, y, z, h, r, ax, az) => { const top = [x + az * h, y + h, z + ax * h]; K.add('stk', paint(root([[x, y - 0.1, z], [x + az * h * 0.3, y + h * 0.5, z + ax * h * 0.3], top], (t) => r * lerp(0.34, 0.24, t), 5, 7), tone(PNT, 0.3), 0.9)); const cap = (dy, k) => (u, v) => { const a = u * PI * 2, R = Math.sin(v * PI * 0.5) * r * k; return [top[0] + Math.cos(a) * R, top[1] + dy + Math.cos(v * PI * 0.5) * r * 0.75 * k - r * 0.25, top[2] + Math.sin(a) * R]; }; K.add('cap', paint(sheet(12, 5, cap(0, 1), true), tone([1.15, 1.1, 1.05], 0.35), 0.9)); K.add('hot', paint(xf(new THREE.ConeGeometry(r * 0.94, r * 0.3, 12, 1, true), [top[0], top[1] - r * 0.3, top[2]], [PI, 0, 0]), even((px, py, pz) => 0.25 + 0.55 * (1 - Math.hypot(px - top[0], pz - top[2]) / r)), 1)); };

    // ---------------------------------------------------------------- its foot: the torn sac it grew out of, its roots, its young (the origin: its middle)
    { const K = kit(), rag = (a) => 0.2 * Math.sin(a * 3 + 1) + 0.13 * Math.sin(a * 7 + 2) + 0.08 * Math.sin(a * 13);
      const sac = (k) => (u, v) => { const a = u * PI * 2, t = v, R = (lerp(0.5, 1.22, Math.pow(t, 0.6)) + 0.16 * t * t + 0.05 * Math.sin(a * 9) * t) * k, y = lerp(-0.95, 0.62 + rag(a), t); return [Math.cos(a) * R, y, Math.sin(a) * R]; };
      K.add('stk', paint(sheet(40, 9, sac(1), true), tone([0.82, 0.76, 0.7], 0.5, 1.6, (x, y) => 0.45 + 0.55 * clamp(y + 1, 0, 1)), 0.5)); K.add('stk', paint(sheet(40, 7, sac(0.93)), tone([0.4, 0.36, 0.34], 0.4), 0.5)); K.add('rot', paint(xf(new THREE.SphereGeometry(0.86, 20, 12), [0, -0.5, 0]), tone(PNT, 0.5), 0.5));
      for (let i = 0; i < 16; i++) { const a = rnd(0, 6.28), r = rnd(0.2, 0.75), l = rnd(0.6, 1.3), c = Math.cos(a), s = Math.sin(a); K.add('rot', paint(root([[c * r, -0.9, s * r], [c * r * 1.2, -0.9 - l * 0.5, s * r * 1.2], [c * (r + rnd(-0.2, 0.3)), -0.9 - l, s * (r + rnd(-0.2, 0.3))]], taper(0.07, 0.015), 6, 5), tone(PNT, 0.4), 0.8)); }
      for (const [a, h, r] of [[0.3, 0.75, 0.3], [0.62, 0.5, 0.2], [0.05, 0.42, 0.17], [2.0, 0.9, 0.34], [2.3, 0.55, 0.22], [1.72, 0.45, 0.18], [3.9, 0.62, 0.26], [4.15, 0.4, 0.16], [5.3, 0.5, 0.2]]) { const s = Math.sin(a), c = Math.cos(a); button(K, s * 1.22, 0.1, c * 1.22, h, r, c * 0.6, s * 0.6); }
      Gm.hip = K.end(); }

    // ---------------------------------------------------------------- the stalk (its origin the waist, 2.7 up to the neck): ribs of fibre, the light going up
    // between them, shelves of bracket fungus on its back
    const ribs = (a, y) => 0.055 * Math.sin(a * 11 + y * 0.7) + 0.03 * Math.sin(a * 23 - y * 1.1) + 0.05 * Math.sin(a * 3 + y * 1.3), sr = (y) => lerp(0.98, 0.62, ease(y / 2.0)) + 0.1 * ease((y - 2.0) / 0.7);
    { const K = kit(); K.add('stk', paint(sheet(56, 20, (u, v) => { const a = u * PI * 2, y = -0.35 + v * 3.15, R = sr(y) + ribs(a, y); return [Math.cos(a) * R, y, Math.sin(a) * R]; }, true), tone(PNT, 0.4, 1.5, (x, y, z) => { const a = Math.atan2(z, x); return (0.62 + 0.38 * clamp(0.6 + 9 * ribs(a, y), 0, 1)) * (0.6 + 0.4 * clamp(y + 0.3, 0, 1)); }), 0.5));
      for (let i = 0; i < 11; i++) { const a0 = i / 11 * PI * 2 + 0.38, q = [], y1 = rnd(1.7, 2.7); for (let k = 0; k <= 7; k++) { const y = lerp(-0.2, y1, k / 7), a = a0 - y * 0.064 + 0.03 * Math.sin(k * 2 + i); q.push([Math.cos(a) * (sr(y) + 0.0), y, Math.sin(a) * (sr(y) + 0.0)]); } K.add('vein', paint(root(q, (t) => 0.05 * (1 - t * 0.5), 14, 5), even(0.9), 1)); }
      const shelf = (a, y, r, t) => { const c = Math.cos(a), s = Math.sin(a), R = sr(y) - 0.1, f = (k, sg) => (u, v) => { const b = (u - 0.5) * PI, d = v * r * (1 + 0.05 * Math.sin(u * 20)), px = Math.sin(b) * d * 1.1, pz = Math.cos(b) * d, x = R + pz; return [c * x - s * px, y + sg * t * (1 - v * v * 0.95) + 0.1 * v * v * r + k, s * x + c * px]; }; K.add('cap', paint(sheet(12, 5, f(0, 1)), tone([0.95, 0.85, 0.8], 0.5, 3, (x, yy, z) => 0.6 + 0.4 * Math.sin(Math.hypot(x, z) * 26)), 0.9)); K.add('hot', paint(sheet(12, 4, f(0, -0.55), true), even((x, yy, z) => 0.35 - 0.25 * clamp((Math.hypot(x, z) - R) / r, 0, 1)), 1)); };
      shelf(-1.9, 0.7, 0.62, 0.16); shelf(-1.5, 1.15, 0.5, 0.13); shelf(-2.3, 1.45, 0.42, 0.11); shelf(-1.75, 1.85, 0.34, 0.1); shelf(3.0, 0.5, 0.36, 0.1);
      // (the balls its arms turn in)
      for (const s of [1, -1]) { K.add('rot', paint(xf(new THREE.SphereGeometry(0.42, 14, 10), [s * 0.72, 1.15, 0.1]), tone(PNT, 0.4), 0.6)); for (let i = 0; i < 5; i++) { const a = i * 1.25; K.add('rot', paint(root([[s * 0.45, 1.15 + Math.cos(a) * 0.6, 0.1 + Math.sin(a) * 0.55], [s * 0.8, 1.15 + Math.cos(a) * 0.4, 0.1 + Math.sin(a) * 0.38], [s * 1.1, 1.1 + Math.cos(a) * 0.1, 0.1 + Math.sin(a) * 0.1]], 0.09, 6, 6), tone(PNT, 0.4), 0.7)); } }
      Gm.stk = K.end(); }

    // ---------------------------------------------------------------- the veil: a skirt of torn skin that hangs from under the neck
    { const K = kit(), w = (k) => (u, v) => { const a = u * PI * 2, t = v, f = 0.16 * Math.sin(a * 9 + 0.6) * t + 0.07 * Math.sin(a * 17) * t * t, R = (0.74 + 0.98 * Math.pow(t, 1.4) + f) * k, e = 1 + 0.16 * Math.sin(a * 4 + 1) + 0.1 * Math.sin(a * 11 + 2) + 0.06 * Math.sin(a * 23); return [Math.cos(a) * R, 2.4 - 1.15 * t * lerp(1, e, t), Math.sin(a) * R]; }, hole = tone([0.95, 0.9, 0.84], 0.4, 2, (x, y, z) => 0.5 + 0.5 * clamp(0.5 + 0.9 * Math.sin(Math.atan2(z, x) * 9 + 0.6), 0, 1));
      K.add('vei', paint(sheet(72, 10, w(1), true), hole, 0.6)); for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2 + 0.1, q = [0, 0.4, 0.75, 1].map((t) => { const p = w(1.01)(a / (PI * 2), t); return p; }); K.add('vein', paint(root(q, 0.018, 7, 4), even(0.45), 1)); }
      Gm.veil = K.end(); }

    // ---------------------------------------------------------------- the neck (its origin the top of the stalk): it spreads into what carries the cap
    { const K = kit(), nr = (y) => lerp(0.66, 0.42, ease(y / 0.5)) + 0.75 * Math.pow(clamp((y - 0.75) / 1.0, 0, 1), 1.8); K.add('stk', paint(sheet(40, 12, (u, v) => { const a = u * PI * 2, y = -0.2 + v * 1.95, R = nr(y) + ribs(a, y + 2.7) * 0.8; return [Math.cos(a) * R, y, Math.sin(a) * R]; }, true), tone(PNT, 0.4, 2, (x, y) => 0.75 - 0.3 * clamp(y, 0, 1)), 0.5)); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2, q = []; for (let k = 0; k <= 5; k++) { const y = lerp(0, 1.7, k / 5); q.push([Math.cos(a) * nr(y), y, Math.sin(a) * nr(y)]); } K.add('vein', paint(root(q, 0.05, 9, 5), even(1), 1)); } Gm.nck = K.end(); }

    // ---------------------------------------------------------------- the heart: a lantern of ribs round the neck, sacs of spores burning in it
    { const K = kit(); K.add('hot', paint(xf(new THREE.SphereGeometry(0.68, 20, 14), [0, 0, 0], [0, 0, 0], [1, 1.1, 1]), even(0.85), 1)); for (let i = 0; i < 13; i++) { const a = i / 13 * PI * 2, c = Math.cos(a), s = Math.sin(a), q = [[c * 0.3, 0.92, s * 0.3], [c * 0.72, 0.55, s * 0.72], [c * 0.88, 0, s * 0.88], [c * 0.7, -0.55, s * 0.7], [c * 0.34, -0.9, s * 0.34]]; K.add('stk', paint(root(q, (t) => 0.05 + 0.05 * Math.sin(t * PI), 10, 6), tone([0.5, 0.42, 0.4], 0.4), 0.9)); }
      for (let i = 0; i < 26; i++) { const a = i * 2.4, y = -0.62 + 1.24 * i / 25, r = 0.74 * Math.sqrt(Math.max(0.1, 1 - y * y * 0.9)), k = rnd(0.11, 0.2); K.add('sac', paint(xf(new THREE.IcosahedronGeometry(k, 1), [Math.cos(a) * r, y, Math.sin(a) * r]), even(rnd(0.7, 1)), 1)); } Gm.hrt = K.end(); }

    // ---------------------------------------------------------------- the crown, and the lobes hung round it
    const warts = (K, n, at) => { for (let i = 0; i < n; i++) { const [p, nn] = at(i), k = 0.06 + 0.17 * Math.pow(rnd(0, 1), 1.8), g = new THREE.DodecahedronGeometry(1, 0); g.scale(k * rnd(0.9, 1.5), k * 0.62, k * rnd(0.9, 1.5)); K.add('wrt', paint(xf(g, p, [nn[2] * 0.9, rnd(0, 3), -nn[0] * 0.9]), tone(PNT, 0.4, 5), 0.9)); } };
    { const K = kit(), dome = (k) => (u, v) => { const a = u * PI * 2, R = 0.004 + v * 1.5, y = (1.02 * Math.sqrt(Math.max(0, 1 - Math.pow(v * 0.985, 2.3))) - 0.3 + 0.26 * Math.exp(-v * v * 9)) * k + 0.03 * Math.sin(a * 8) * v; return [Math.cos(a) * R, y, Math.sin(a) * R]; }; K.add('cap', paint(sheet(40, 11, dome(1)), tone([1, 1, 1], 0.4, 1.4, (x, y, z) => 1.15 - 0.3 * clamp(Math.hypot(x, z) / 1.6, 0, 1)), 0.45)); warts(K, 24, (i) => { const a = h3(i, 1, 7) * 6.28, v = 0.12 + 0.8 * Math.sqrt(h3(i, 2, 7)), p = dome(1)(a / (PI * 2), v); return [p, [Math.cos(a) * v, 1, Math.sin(a) * v]]; });
      K.add('und', paint(sheet(32, 4, (u, v) => { const a = u * PI * 2, R = 0.4 + v * 1.2; return [Math.cos(a) * R, -0.16 - 0.1 * (1 - v), Math.sin(a) * R]; }, true), even((x, y, z) => 1 - 0.25 * Math.hypot(x, z)), 1)); for (let i = 0; i < 48; i++) { const a = i / 48 * PI * 2, c = Math.cos(a), s = Math.sin(a); K.add('gil', paint(sheet(3, 1, (u, v) => { const R = lerp(0.45, 1.6, u), y = -0.15 - v * 0.24 * (0.6 + 0.4 * u); return [c * R, y, s * R]; }), even((x, y, z) => 0.9 - 0.3 * Math.hypot(x, z)), 1)); } Gm.crown = K.end(); }
    Gm.lobe = [0, 1].map((vk) => {
      const K = kit(), tan = Math.tan(PI / NL) * 0.985, half = (u) => (HINGE + LOBE * u) * tan * Math.sqrt(Math.max(0.0, 1 - Math.pow(clamp((u - 0.74) / 0.262, 0, 1), 2.2) * 0.93)) * (1 - 0.03 * Math.sin(u * 17 + vk * 2)), top = (x, u) => 0.06 - 0.62 * u * u + 0.1 * Math.cos(clamp(x / Math.max(0.2, half(u)), -1, 1) * PI / 2) * (0.4 + u) - 0.34 * Math.pow(clamp((u - 0.84) / 0.16, 0, 1), 2), thick = (u) => lerp(0.34, 0.13, u) * (1 - 0.6 * Math.pow(clamp((u - 0.9) / 0.1, 0, 1), 2));
      const edge = (s, u) => 0.05 * Math.sin(u * 23 + s * 3 + vk), sk = (s, u) => { const x = s * half(u) + edge(s, u) * Math.abs(s); return [x, top(x, u), LOBE * u + 0.12 * (1 - s * s) * u]; }, un = (s, u) => { const x = s * half(u) * 0.97 + edge(s, u) * Math.abs(s), t = top(x, u); return [x, t - thick(u) * (0.45 + 0.55 * (1 - s * s)), LOBE * u + 0.12 * (1 - s * s) * u - 0.03 * u]; };
      K.add('cap', paint(sheet(14, 20, (a, v) => sk(a * 2 - 1, v), true), tone(PNT, 0.45, 1.3, (x, y, z) => (0.7 + 0.45 * (1 - z / LOBE)) * (1 - 0.35 * clamp((z / LOBE - 0.9) * 10, 0, 1)) * (0.75 + 0.25 * clamp(3 - 3 * Math.abs(x) / Math.max(0.3, half(z / LOBE)), 0, 1))), 0.45));
      // (the rim and the two edges, the skin to the flesh)
      for (const s of [-1, 1]) K.add('stk', paint(sheet(1, 20, (a, v) => { const p = sk(s, v), q = un(s, v); return [lerp(p[0], q[0], a), lerp(p[1], q[1], a), lerp(p[2], q[2], a)]; }, s < 0), tone([0.9, 0.75, 0.7], 0.3), 0.8)); K.add('stk', paint(sheet(14, 1, (a, v) => { const p = sk(a * 2 - 1, 1), q = un(a * 2 - 1, 1); return [lerp(p[0], q[0], v), lerp(p[1], q[1], v), lerp(p[2], q[2], v)]; }, true), tone([0.9, 0.75, 0.7], 0.3), 0.8));
      K.add('und', paint(sheet(10, 14, (a, v) => un(a * 2 - 1, v)), even((x, y, z) => lerp(1, 0.16, Math.pow(clamp(z / LOBE, 0, 1), 0.7))), 1));
      for (let i = 0; i < 17; i++) { const s = (i - 8) / 8.6, u0 = Math.abs(i - 8) % 2 ? 0.3 : 0.01; K.add('gil', paint(sheet(8, 1, (a, v) => { const u = lerp(u0, 0.965, a), p = un(s, u); return [p[0], p[1] + 0.02 - v * (0.4 * Math.pow(Math.sin(clamp((u + 0.25) * 0.82, 0, 1) * PI), 0.7) + 0.03), p[2]]; }), even((x, y, z) => lerp(0.9, 0.2, Math.pow(clamp(z / LOBE, 0, 1), 0.7))), 1)); }
      warts(K, 17, (i) => { const u = 0.1 + 0.76 * Math.sqrt((i + h3(i, vk, 21)) / 17), s = (h3(i, vk, 22) * 2 - 1) * 0.82, p = sk(s, u); return [p, [s * 0.3, 1, u * 0.6]]; });
      // (threads that hang from the rim, a bead at the end of each)
      for (let i = 0; i < 5; i++) { const s = -0.7 + i * 0.35, l = 0.35 + 0.5 * h3(i, vk, 3), p = un(s, 0.97); K.add('vein', paint(root([p, [p[0], p[1] - l * 0.5, p[2] + 0.03], [p[0] + 0.02, p[1] - l, p[2]]], 0.013, 4, 4), even(0.6), 1)); K.add('sac', paint(xf(new THREE.IcosahedronGeometry(0.05, 0), [p[0] + 0.02, p[1] - l, p[2]]), even(0.9), 1)); }
      return K.end();
    });

    // ---------------------------------------------------------------- its root legs and its arms
    { const K = kit(); rope(K, 0.2, -TH - 0.1, 0.36, 0.25, 4, { hair: 5, vein: 2, bow: 0.06 }); Gm.th = K.end(); }
    { const K = kit(); K.add('rot', paint(xf(new THREE.IcosahedronGeometry(0.33, 2), [0, 0, 0]), tone(PNT, 0.5, 3), 0.7)); rope(K, 0.1, -SH, 0.27, 0.15, 4, { hair: 7, vein: 2 }); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.2, c = Math.cos(a), s = Math.sin(a), l = 0.45 + 0.25 * h3(i, 2, 9); K.add('rot', paint(root([[c * 0.05, -SH + 0.55, s * 0.05], [c * 0.26, -SH + 0.06, s * 0.26], [c * (0.3 + l), -SH - 0.24, s * (0.3 + l)]], taper(0.12, 0.03), 7, 6), tone(PNT, 0.45), 0.7)); } Gm.sh = K.end(); }
    { const K = kit(); rope(K, 0.25, -L1 - 0.1, 0.34, 0.24, 4, { hair: 6, vein: 2, tw: 2.2 }); Gm.up = K.end(); }
    { const K = kit(); K.add('rot', paint(xf(new THREE.IcosahedronGeometry(0.31, 2), [0, 0, 0]), tone(PNT, 0.5, 3), 0.7)); rope(K, 0.1, -L2 - 0.1, 0.27, 0.2, 4, { hair: 6, vein: 2, tw: -2.2 }); button(K, 0.2, -1.1, 0.12, 0.34, 0.15, 0.3, 0.8); button(K, -0.16, -1.5, 0.16, 0.26, 0.11, 0.7, -0.5); Gm.fo = K.end(); }
    // (the left: five roots for fingers; the right: a shelf of bracket fungus grown hard as a board, its edge thin)
    { const K = kit(); K.add('rot', paint(xf(new THREE.IcosahedronGeometry(0.34, 2), [0, -0.1, 0], [0, 0, 0], [1, 1, 0.8]), tone(PNT, 0.5, 3), 0.7)); for (let i = 0; i < 5; i++) { const a = -1 + i * 0.5, x = Math.sin(a), l = i === 0 ? 0.95 : 1.15 + 0.25 * Math.cos(a), z = i === 0 ? 0.3 : 0; K.add('rot', paint(root([[x * 0.2, -0.1, z * 0.5], [x * 0.5, -0.45, 0.22 + z], [x * 0.55, -0.45 - l * 0.45, 0.24 + z], [x * 0.34, -0.3 - l, -0.04 + z * 0.6]], taper(0.14, 0.03), 10, 7), tone(PNT, 0.45), 0.7)); K.add('vein', paint(root([[x * 0.3, -0.3, 0.2 + z], [x * 0.56, -0.5, 0.35 + z], [x * 0.6, -0.5 - l * 0.35, 0.36 + z]], 0.03, 6, 4), even(0.7), 1)); } Gm.hL = K.end(); }
    { const K = kit(); rope(K, 0.1, -0.9, 0.22, 0.2, 3, { hair: 2, vein: 0 }); const len = HAND.R, wid = (t) => 0.95 * Math.pow(Math.sin(clamp(t * 0.93 + 0.05, 0, 1) * PI), 0.62) * (1 + 0.035 * Math.sin(t * 31)), bl = (sg) => (u, v) => { const t = v, d = u, w = wid(t), x = -0.22 + d * (w + 0.22); return [x, -0.25 - t * (len - 0.25) + 0.12 * d * d, sg * (0.2 * (1 - Math.pow(d, 1.6)) + 0.012) + 0.05 * Math.sin(t * 7)]; };
      for (const sg of [1, -1]) K.add(sg > 0 ? 'cap' : 'stk', paint(sheet(9, 18, bl(sg), sg > 0), tone(sg > 0 ? [0.95, 0.9, 0.85] : [0.8, 0.7, 0.62], 0.4, 2, (x, y, z) => 0.62 + 0.38 * Math.sin(x * 21 + 0.5 * Math.sin(y * 4))), 0.7)); { const q = []; for (let k = 0; k <= 10; k++) q.push(bl(0)(0.99, 0.03 + 0.94 * k / 10)); K.add('hot', paint(root(q, 0.035, 20, 5), even(0.75), 1)); } for (const [t, r] of [[0.3, 0.5], [0.55, 0.42], [0.75, 0.3]]) { const g = new THREE.CylinderGeometry(r, r * 0.8, 0.1, 14, 1, false, 0, PI); K.add('cap', paint(xf(g, [-0.1, -t * len, 0.2], [PI / 2, 0, 0]), tone([1.1, 1, 0.95], 0.4, 4), 0.9)); } Gm.hR = K.end(); }

    // ---------------------------------------------------------------- what it throws and what it drives up
    { const K = kit(); K.add('stk', paint(new THREE.IcosahedronGeometry(0.5, 2), tone([1, 0.96, 0.9], 0.5, 4), 0.8)); for (let i = 0; i < 22; i++) { const y = 1 - 2 * (i + 0.5) / 22, a = i * 2.4, r = Math.sqrt(1 - y * y), g = new THREE.ConeGeometry(0.06, 0.2, 5); K.add(i % 3 ? 'stk' : 'sac', paint(xf(g, [Math.cos(a) * r * 0.53, y * 0.53, Math.sin(a) * r * 0.53], [Math.acos(clamp(y, -1, 1)) * Math.sin(a), 0, -Math.acos(clamp(y, -1, 1)) * Math.cos(a)]), i % 3 ? tone(PNT, 0.3) : even(0.9), 1)); } Gm.junk = K.end(); }
    const spike = (K, x, z, h, lean, r, lit, n, m) => { const a = rnd(0, 6.28), c = Math.cos(a) * lean, s = Math.sin(a) * lean, q = [[x, -0.5, z], [x + c * 0.15, h * 0.4, z + s * 0.15], [x + c * 0.7, h * 0.78, z + s * 0.7], [x + c, h, z + s]]; K.add('rot', paint(root(q, (t) => r * Math.pow(1 - t, 0.75) + 0.01, n || 8, m || 7, 2), tone(PNT, 0.5, 3, (px, py) => 0.55 + 0.45 * clamp(py / h, 0, 1)), 0.7)); if (lit) K.add('vein', paint(root(q.map(([px, py, pz], k) => [px + r * (1 - k / 3.2) * 0.9, py, pz]), 0.035, n ? 4 : 7, n ? 3 : 4), even(1), 1)); };
    { const K = kit(); spike(K, 0, 0, 3.0, 0.3, 0.42, 1); for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; spike(K, Math.cos(a) * 0.95, Math.sin(a) * 0.95, 1.5 + 0.9 * h3(i, 5, 1), 0.5, 0.25, i % 2); } Gm.burst = K.end(); }
    { const K = kit(); spike(K, 0, 0, 1, 0.14, 0.2, 1, 4, 5); spike(K, 0.42, 0.25, 0.62, 0.16, 0.13, 0, 4, 5); spike(K, -0.36, 0.3, 0.5, 0.14, 0.12, 0, 4, 5); const q = K.end(); Gm.spk = q.rot; Gm.spkv = q.vein; }
    { const K = kit(); K.add('rot', paint(sheet(22, 7, (u, v) => { const a = u * PI * 2, r = 0.004 + v * 2.1 * (1 + 0.1 * Math.sin(a * 5)), y = 0.85 * Math.pow(Math.cos(v * PI / 2), 1.3) + 0.14 * Math.sin(a * 7 + v * 8) * (1 - v) - 0.06; return [Math.cos(a) * r, y, Math.sin(a) * r]; }), tone([0.75, 0.68, 0.6], 0.6, 2), 0.5)); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2, q = [0.1, 0.35, 0.65, 0.95].map((v) => [Math.cos(a + v * 0.5) * v * 2.1, 0.88 * Math.pow(Math.cos(v * PI / 2), 1.3), Math.sin(a + v * 0.5) * v * 2.1]); K.add('vein', paint(root(q, 0.05, 8, 4), even(1), 1)); } for (let i = 0; i < 12; i++) { const a = rnd(0, 6.28), r = rnd(0.9, 2), g = new THREE.DodecahedronGeometry(rnd(0.12, 0.3), 0); K.add('rot', paint(xf(g, [Math.cos(a) * r, 0.12, Math.sin(a) * r], [a, r, 0]), tone([0.8, 0.75, 0.7], 0.5), 0.8)); } Gm.mnd = K.end(); }
    for (const k in Gm) for (const L of Array.isArray(Gm[k]) ? Gm[k] : [Gm[k]]) for (const g of L.attributes ? [L] : Object.values(L)) mend(g);
    return (GEO = Gm);
  }

  // ================================================================ the body
  const own = (name, o) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.9 }), t = surfaces()[name]; HB().coat(m, null, o); m.userData.regrained = true; m.envMapIntensity = 0.45; m.map = t.map; m.normalMap = t.normalMap; return m; };
  function makeMats() {
    const soft = G.Tex && G.Tex.spr ? G.Tex.spr.soft : null, flow = { value: 0 };
    // (what glows does so unevenly: what lies at the corners counts for it. run: and it goes along it in slow beats, upward)
    const lit = (c, run) => {
      const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, vertexColors: true, side: THREE.DoubleSide, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0 }); m.envMapIntensity = 0.3;
      m.onBeforeCompile = (sh) => {
        if (run) { sh.uniforms.uFlow = flow; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRun;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRun = position.y + 0.4 * length(position.xz);'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRun; uniform float uFlow;'); }
        sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor' + (run ? ' * (0.45 + 0.9 * pow(0.5 + 0.5 * sin(vRun * 2.6 - uFlow), 3.0))' : '') + ';');
      }; m.customProgramCacheKey = () => (run ? 'fbShroomRun' : 'fbShroomLit'); return m;
    };
    const glow = (o) => new THREE.MeshBasicMaterial(Object.assign({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }, o)), motes = (o) => new THREE.PointsMaterial(Object.assign({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: true, opacity: 0 }, o));
    return { flow, cap: own('cap', { roughness: 0.62 }), wrt: own('fib', { roughness: 0.85 }), stk: own('fib', { roughness: 0.85 }), rot: own('fib', { roughness: 0.95 }), vei: own('fib', { roughness: 0.8, side: THREE.DoubleSide }),
      hot: lit(0x0a100c), und: lit(0x141a16), gil: lit(0x0c100e), sac: lit(0x20241e), vein: lit(0x0a0e0c, true), halo: glow({ opacity: 0, map: soft }), shaft: glow({ opacity: 0, vertexColors: true }), pool: glow({ opacity: 0, map: soft }), mote: motes({ size: 0.2 }), rain: motes({ size: 0.3 }) };
  }
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
  const one = (parent, geo, mat, cast) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast !== false; m.receiveShadow = cast !== false; parent.add(m); return m; };
  const LIT = new Set(['hot', 'und', 'gil', 'sac', 'vein']), GONE = -40, IDX = (n) => Array.from({ length: n }, (_, i) => i);
  const LOBES = IDX(NL).map((i) => 'lo' + i), LEGS = IDX(NLEG), TORN = ['lo7', 'lo3']; // (the two that go at a third: one before it, one behind)
  const NAMES = ['hip', 'stk', 'veil', 'nck', 'hrt', 'crown', ...LOBES, ...LEGS.map((i) => 'th' + i), ...LEGS.map((i) => 'sh' + i), 'upL', 'foL', 'hL', 'upR', 'foR', 'hR'];
  const shapeOf = (Gm, n) => (n.startsWith('lo') ? Gm.lobe[+n[2] % 2] : Gm[n.startsWith('th') ? 'th' : n.startsWith('sh') ? 'sh' : n.startsWith('up') ? 'up' : n.startsWith('fo') ? 'fo' : n]);
  const TOP = { hip: 0.8, stk: 2.9, veil: 2.5, nck: 1.8, hrt: 1, crown: 1, upL: 0.4, upR: 0.4, foL: 0.4, foR: 0.4, hL: 0.4, hR: 0.4 }; // (how far up from its joint a piece goes: sunk below that, it is not drawn)
  const NMOTE = 110, NRAIN = 420, RAINH = 22, NETN = 200, NETR = 18.5, NETHALF = PI / 12;
  function buildBody(root) {
    const Gm = geo(), M = makeMats(), J = { M, root, p: {} }, set = (j, o) => { for (const k in o) one(j, o[k], M[k], !LIT.has(k)); return j; };
    for (const n of NAMES) J.p[n] = set(joint(root), shapeOf(Gm, n));
    J.junk = IDX(6).map(() => { const j = set(joint(root, 0, GONE, 0), Gm.junk); j.visible = false; return j; }); J.burst = IDX(7).map((i) => { const j = set(joint(root, 0, GONE, 0), Gm.burst); j.visible = false; return j; }); J.mnd = set(joint(root, 0, GONE, 0), Gm.mnd); J.mnd.visible = false;
    const flat = new THREE.PlaneGeometry(1, 1), fl2 = new THREE.PlaneGeometry(1, 1); fl2.rotateX(-PI / 2); J.haze = one(J.p.hrt, flat, M.halo, false); J.haze.renderOrder = 7;
    // the light that falls from under the open cap: a cone of it, and where it lies on the floor
    const cone = new THREE.CylinderGeometry(1.1, 4.9, 1, 28, 4, true); { const p = cone.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = Math.pow(p.getY(i) + 0.5, 1.6); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; } cone.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    J.shaft = one(root, cone, M.shaft, false); J.shaft.renderOrder = 6; J.pool = one(root, fl2, M.pool, false); J.pool.renderOrder = 1;
    const cloud = (n, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const o = new THREE.Points(g, mat); o.frustumCulled = false; o.renderOrder = 7; root.add(o); return o; }; J.mote = cloud(NMOTE, M.mote); J.rain = cloud(NRAIN, M.rain);
    J.net = new THREE.InstancedMesh(Gm.spk, M.rot, NETN); J.net.castShadow = J.net.receiveShadow = true; J.net.frustumCulled = false; J.net.count = 0; J.net.visible = false; root.add(J.net);
    J.netV = new THREE.InstancedMesh(Gm.spkv, M.vein, NETN); J.netV.instanceMatrix = J.net.instanceMatrix; J.netV.frustumCulled = false; J.netV.count = 0; J.net.add(J.netV); // (the light that runs in them)
    // ---- what it tells the guests' pages by where these stand: how it glows, how its veins do, how open it is; where the field of roots is and how
    // high; which way it lies, which half of it, and how hard the spores rain
    J.sig = joint(root); J.sig2 = joint(root); J.sig3 = joint(root); J.own = [flat, fl2, cone, J.mote.geometry, J.rain.geometry];
    return J;
  }
  function applyVariant(J, k) {
    const v = VARS[k] || VARS[0], M = J.M; J.v = v; M.cap.color.setRGB(...v.cap); M.wrt.color.setRGB(...v.wart); M.stk.color.setRGB(...v.stalk); M.vei.color.setRGB(...v.stalk).multiplyScalar(0.9); M.rot.color.setRGB(...v.root);
    for (const n of ['hot', 'und', 'gil', 'vein']) M[n].emissive.setHex(v.hot); M.sac.emissive.setHex(v.sac); for (const n of ['halo', 'shaft', 'pool', 'mote']) M[n].color.setHex(v.hot); M.rain.color.setHex(v.sac);
  }
  const floored = (w, x, z) => !w || ((!w.tiles || !w.floorBelow || w.floorBelow(x, 3, z) > -1) && (!w.W || (x > 0.6 && z > 0.6 && x < w.W - 0.6 && z < (w.arenaD || w.D) - 0.6)));
  // the field of roots: six sectors about c, every other one of twelve (w: which half); where each of them stands
  const inNet = (a, w) => { const k = (((a / (NETHALF * 2)) % 12) + 12.5) % 12; return Math.floor(k) % 2 === w; };
  const NETP = []; { let s = 11; const q = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < NETN; i++) NETP.push([Math.sqrt(lerp(2.2 * 2.2, NETR * NETR, (i + 0.5) / NETN)), (i * 0.618) % 1 * 6, (q() - 0.5) * 0.86, 0.75 + 0.8 * q(), q() * 6.28]); }
  const SM = new THREE.Matrix4(), SQ = new THREE.Quaternion(), SP = V(), S1V = V(1, 1, 1), CP = V();
  function layNet(J, world) {
    const q = J.sig2.position, h = q.y, m = J.net, r = J.root; if (!(h > 0.004)) { m.visible = false; m.count = 0; return; }
    m.visible = true; const y = r.rotation.y, yw = J.sig3.position.x, w = Math.round(J.sig3.position.y); SP.set(-r.position.x, -r.position.y, -r.position.z); m.rotation.set(0, -y, 0); m.position.copy(SP).applyQuaternion(m.quaternion); let n = 0;
    for (const [R, sec, off, k, tu] of NETP) { const a = yw + (Math.floor(sec) * 2 + w + off * 0.94) * NETHALF * 2; CP.set(q.x + Math.sin(a) * R, 0, q.z + Math.cos(a) * R); if (!floored(world, CP.x, CP.z)) continue; const u = k * (1 + R * 0.05); CP.y = (h - 1) * 1.7 * u; S1V.set(1.1 + R * 0.03, 1.7 * u, 1.1 + R * 0.03); m.setMatrixAt(n++, SM.compose(CP, SQ.setFromAxisAngle(UP, tu), S1V)); }
    m.count = J.netV.count = n; m.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- where every piece is (all in the root's own frame: +z ahead, +x its left)
  //  drop: how far it lets its foot down; sx, sz: that to a side, ahead; pitch (+ bent forward), tw, roll: the stalk; bend: more of it at the neck;
  //  cap: shut 0, open 1, flung up past it 1.25; tilt: the cap on its neck (+ its far rim down), ty: and sideways; sink: into the floor, metres;
  //  fold: its legs drawn in under it; flap: how its lobes shiver; swell: the heart
  const POSE = { drop: 0, sx: 0, sz: 0, pitch: 0.06, tw: 0, roll: 0, bend: 0.03, cap: 0, tilt: 0.04, ty: 0, sink: 0, fold: 0, flap: 0.3, swell: 0 };
  const REST = { L: { tip: V(3.1, 0.75, 2.3), dir: V(0.1, -0.8, 0.5), hn: V(1, 0, 0) }, R: { tip: V(-3.4, 0.7, 2.7), dir: V(-0.18, -0.75, 0.55), hn: V(-0.9, 0, -0.5) } }, FOOT = 3.3, FR = [1.05, 1.1, 0.98, 1.06, 0.95, 0.98]; // (how far out each of its feet stands)
  const X0 = V(), X1 = V(), X2 = V(), QH = new THREE.Quaternion(), QT = new THREE.Quaternion(), QK = new THREE.Quaternion(), QC = new THREE.Quaternion(), QN = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E0 = new THREE.Euler(), M0 = new THREE.Matrix4(), UP = V(0, 1, 0), AX = V(1, 0, 0);
  const PH = V(), PT = V(), PK = V(), PC = V(), S0 = V(), T0 = V(), D0 = V(), N0 = V(), E1 = V(), PO = V(), NN = V();
  // how a length that hangs from a down dir is turned, its x kept to n
  function lay(q, dir, n) { X1.copy(dir).negate().normalize(); X0.copy(n).addScaledVector(X1, -n.dot(X1)); if (X0.lengthSq() < 1e-5) X0.set(1, 0, 0).addScaledVector(X1, -X1.x); if (X0.lengthSq() < 1e-5) X0.set(0, 0, 1); X0.normalize(); X2.crossVectors(X0, X1); return q.setFromRotationMatrix(M0.makeBasis(X0, X1, X2)); }
  const newState = () => { const st = {}; for (const n of NAMES) st[n] = { n, off: 0, cp: V(), cq: new THREE.Quaternion(), v: V(), w: V() }; return st; };
  // two lengths from S to T, their joint out toward the pole. Too far for them, they grow that much longer, as roots do
  function limb(a, b, S, T, l1, l2, pole, n) {
    X0.subVectors(T, S); let d = X0.length() || 1e-3; const dx = X0.x / d, dy = X0.y / d, dz = X0.z / d, k0 = Math.max(1, d / (l1 + l2 - 0.02)), a1 = l1 * k0, b1 = l2 * k0; if (d < Math.abs(l1 - l2) + 0.3) d = Math.abs(l1 - l2) + 0.3;
    const u = (a1 * a1 + d * d - b1 * b1) / (2 * d), v = Math.sqrt(Math.max(0, a1 * a1 - u * u)), k = pole.x * dx + pole.y * dy + pole.z * dz; PO.set(pole.x - dx * k, pole.y - dy * k, pole.z - dz * k); if (PO.lengthSq() < 1e-5) PO.set(0, 0.1, 1); PO.normalize();
    E1.set(S.x + dx * u + PO.x * v, S.y + dy * u + PO.y * v, S.z + dz * u + PO.z * v); D0.subVectors(E1, S).normalize(); n.copy(D0).negate().cross(PO).normalize(); a.position.copy(S); lay(a.quaternion, D0, n); b.position.copy(E1); lay(b.quaternion, D0.subVectors(T, E1).normalize(), n); a.scale.set(1, k0, 1); b.scale.set(1, k0, 1);
  }
  const SHX = 1.0, SHY = 1.15;
  // s: { pos, yaw, A, F: its six feet in the world { x, y, z }, arm: { L, R: { tip, dir, hn } }, spin: the cap's turn on its neck, st, t }
  function poseBody(J, s) {
    const A = s.A, st = s.st, p = J.p, root = J.root, t = s.t || 0; root.position.set(s.pos.x, 0, s.pos.z); root.rotation.set(0, s.yaw, 0); const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), loc = (o, x, y, z) => { const a = x - s.pos.x, b = z - s.pos.z; return o.set(a * cs - b * sn, y, a * sn + b * cs); };
    const br = Math.sin(t * 1.3) * 0.012;
    QH.setFromEuler(E0.set(A.pitch * 0.3, A.tw * 0.3, A.roll * 0.4, 'YXZ')); PH.set(A.sx, HIPY - A.drop - A.sink, A.sz); p.hip.position.copy(PH); p.hip.quaternion.copy(QH);
    QT.copy(QH).multiply(Q1.setFromEuler(E0.set(A.pitch * 0.7, A.tw * 0.7, A.roll * 0.6, 'YXZ'))); PT.set(0, WAIST, 0).applyQuaternion(QH).add(PH); p.stk.position.copy(PT); p.stk.quaternion.copy(QT); p.stk.scale.set(1 - br, 1 + br, 1 - br); p.veil.position.copy(PT); p.veil.quaternion.copy(QT); { const k = lerp(0.84, 1.08, clamp(A.cap, 0, 1)); p.veil.scale.set(k, 1, k); }
    QK.copy(QT).multiply(Q1.setFromEuler(E0.set(A.bend, 0, A.roll * 0.3, 'YXZ'))); PK.set(0, STK * (1 + br), 0).applyQuaternion(QT).add(PT); p.nck.position.copy(PK); p.nck.quaternion.copy(QK);
    p.hrt.position.set(0, 0.72, 0).applyQuaternion(QK).add(PK); p.hrt.quaternion.copy(QK).multiply(Q1.setFromAxisAngle(UP, s.spin * 0.6)); { const k = 0.86 + 0.12 * clamp(A.cap, 0, 1) + 0.28 * A.swell + 0.025 * Math.sin(t * 2.6); p.hrt.scale.set(k, k, k); }
    QC.copy(QK).multiply(Q1.setFromEuler(E0.set(A.tilt, 0, A.ty, 'YXZ'))).multiply(Q2.setFromAxisAngle(UP, s.spin)); E0.order = 'XYZ'; PC.set(0, NCK, 0).applyQuaternion(QK).add(PK); p.crown.position.copy(PC); p.crown.quaternion.copy(QC);
    const c = A.cap, e = ease(c), wide = lerp(0.66, 1, e);
    for (let i = 0; i < NL; i++) {
      const j = p['lo' + i], q = s.lob ? s.lob[i] : 0, a = LANG(i), th = lerp(i % 2 ? 1.27 : 1.2, 0.03, clamp(c, 0, 1)) - Math.max(0, c - 1) * 1.25 + q + 0.045 * A.flap * Math.sin(t * (2.1 + (i % 3) * 0.4) + i * 1.9); Q1.setFromAxisAngle(UP, a); X0.set(0, -0.02, HINGE - (i % 2) * 0.05 * (1 - e)).applyQuaternion(Q1); j.position.copy(X0).applyQuaternion(QC).add(PC); j.quaternion.copy(QC).multiply(Q1).multiply(Q2.setFromAxisAngle(AX, th)); j.scale.set(wide, 1, 1);
    }
    for (const i of LEGS) { const f = s.F[i], a = FANG[i], x = Math.sin(a), z = Math.cos(a); S0.set(x * 0.8, -0.1, z * 0.8).applyQuaternion(QH).add(PH); loc(T0, f.x, f.y + ANK - 0.1, f.z); if (A.fold > 0) { X0.set(PH.x + x * 1.15, PH.y - 3.0, PH.z + z * 1.15); T0.lerp(X0, A.fold); } N0.set(x * 0.45 + 0.2 * Math.cos(a), 1.3, z * 0.45 - 0.2 * Math.sin(a)); limb(p['th' + i], p['sh' + i], S0, T0, TH, SH, N0, NN); }
    for (const k of ['L', 'R']) { const q = s.arm[k], sd = k === 'L' ? 1 : -1, H = p['h' + k]; S0.set(sd * SHX, SHY, 0.1).applyQuaternion(QT).add(PT); const hx = q.dir.x, hy = q.dir.y, hz = q.dir.z; T0.copy(q.tip).addScaledVector(q.dir, -HAND[k]); N0.set(sd * 0.9, 0.55, -0.35); H.position.copy(T0); limb(p['up' + k], p['fo' + k], S0, T0, L1, L2, N0, NN); lay(H.quaternion, D0.set(hx, hy, hz), X2.copy(q.hn)); }
    // ---- what is thrown off it flies by itself, and what is gone, or under the floor, is out of sight
    QN.setFromAxisAngle(UP, -s.yaw); for (const n of NAMES) { const q = st[n], j = p[n]; if (q.off === 2) { j.visible = false; continue; } j.visible = A.sink < 0.3 || j.position.y > -(TOP[n] ?? 0.5) * (n.startsWith('lo') ? 1.5 : 1); if (q.off) { j.visible = true; loc(j.position, q.cp.x, q.cp.y, q.cp.z); j.quaternion.copy(QN).multiply(q.cq); } }
  }
  const newArm = (k) => ({ tip: REST[k].tip.clone(), dir: REST[k].dir.clone().normalize(), hn: REST[k].hn.clone() });
  // asleep: sunk to its cap, shut, its lights all but out. As it waits in the hall
  const SLEEP = { sink: 5.15, fold: 1, cap: 0.06, pitch: 0.05, bend: 0.03, tilt: 0.05, roll: 0.07, flap: 0 };
  function still(J, o) {
    o = o || {}; const yaw = o.yaw || 0, pos = o.pos || V(), c = Math.cos(yaw), n = Math.sin(yaw), s = { pos, yaw, A: Object.assign({}, POSE, o.asleep ? SLEEP : null, o.A), F: LEGS.map((i) => { const x = Math.sin(FANG[i]) * FOOT * FR[i], z = Math.cos(FANG[i]) * FOOT * FR[i]; return { x: pos.x + x * c + z * n, y: 0, z: pos.z - x * n + z * c }; }), arm: { L: newArm('L'), R: newArm('R') }, spin: o.spin || 0, st: newState(), t: o.t || 0 };
    for (const k in o.arm || {}) { const q = o.arm[k]; if (q.tip) s.arm[k].tip.set(...q.tip); if (q.dir) s.arm[k].dir.set(...q.dir).normalize(); if (q.hn) s.arm[k].hn.set(...q.hn); } if (s.A.sink > 1) for (const k of ['L', 'R']) { s.arm[k].tip.y -= s.A.sink; s.arm[k].tip.x *= 0.5; s.arm[k].tip.z *= 0.4; } for (const g of o.gone || []) s.st[g].off = 2; poseBody(J, s); return s;
  }
  // how bright each part of it is (hot: its glow, 0-2; vein: what runs in it; op: how open it is, 0-1)
  function shine(J, hot, vein, op, pu, now) {
    const M = J.M; M.flow.value = now * 2.4; M.hot.emissiveIntensity = (0.25 + hot * 1.5) * pu; M.und.emissiveIntensity = hot * (0.35 + 0.65 * op) * pu; M.gil.emissiveIntensity = hot * (0.06 + 0.16 * op) * pu; M.sac.emissiveIntensity = (0.3 + hot * 1.3) * pu; M.vein.emissiveIntensity = vein * 1.5;
    M.halo.opacity = clamp(hot * 0.34 - 0.1, 0, 0.6) * op * pu; M.shaft.opacity = clamp(hot - 0.5, 0, 2) * 0.1 * op * pu; M.pool.opacity = clamp(hot - 0.4, 0, 2) * 0.16 * op * pu; M.mote.opacity = clamp(0.12 + hot * 0.7 * op, 0, 1);
  }
  // the spores that drift under the cap, and those that rain (k: how hard; none within `dry` of it)
  const MP = IDX(Math.max(NMOTE, NRAIN)).map((i) => [(i * 0.618034) % 1, h3(i, 1, 1), h3(i, 2, 1), h3(i, 3, 1)]);
  function drift(J, now, top, k, dry) {
    let P = J.mote.geometry.attributes.position, a = P.array; for (let i = 0; i < NMOTE; i++) { const [u, v, w, x] = MP[i], f = (v + now * (0.035 + 0.04 * w)) % 1, r = 0.8 + 4.2 * Math.sqrt(x) * (0.5 + 0.5 * f), b = u * 6.283 + now * 0.12 * (w - 0.3); a[i * 3] = Math.sin(b) * r; a[i * 3 + 1] = Math.max(0.1, top * (1 - f)) + 0.15 * Math.sin(now * 1.3 + i); a[i * 3 + 2] = Math.cos(b) * r; } P.needsUpdate = true;
    J.rain.visible = k > 0.02; J.M.rain.opacity = clamp(k, 0, 1) * 0.8; if (!(k > 0.02)) return; P = J.rain.geometry.attributes.position; a = P.array; for (let i = 0; i < NRAIN; i++) { const [u, v, w, x] = MP[i], f = (v + now * (0.5 + 0.25 * w)) % 1, r = Math.sqrt(lerp(dry * dry, 17 * 17, x)), b = u * 6.283 + now * 0.05; a[i * 3] = Math.sin(b) * r; a[i * 3 + 1] = RAINH * (1 - f); a[i * 3 + 2] = Math.cos(b) * r; } P.needsUpdate = true;
  }

  function setup() {
    const BS = G.bosses, U = G.U; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    const Pl = () => G.player, FX = () => G.fx, VX = () => G.vfx;
    const sfx = (fn, ...a) => { try { if (G.sfx[fn]) G.sfx[fn](...a); } catch (e) { /* no sound */ } };
    const T1 = V(), T2 = V(), T3 = V(), T4 = V(), QA = new THREE.Quaternion(), EA = new THREE.Euler();
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const SOIL = 0x4a4038, SPORE = 0x8fae86, KEYS = Object.keys(POSE), SHUT = new Set(['slam', 'swipe', 'roots', 'dig', 'net']);
    const DOWN = 7.9, LOW = 4.8, RIM = 1.5; // (how deep it sinks to go under the floor; and to turn its cap over the floor, its rim then this high)

    class SporeMother extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = [NUM.p2, NUM.p3]; this.bloodColor = 0x9fb89a;
        this.S = { radius: NUM.radius, speed: NUM.speed, stride: 3, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root)); J.height = 8; J.anim = (b, dt) => b.animate(dt); applyVariant(J, 0); this.variant = 0; const w = world, p = J.p;
        this.pos.set(w.arenaCenter.x, 0, w.arenaCenter.z - 8); this.yaw = 0;
        if (w.fbShroomProps) { for (const q of w.fbShroomProps) if (q.parent) q.parent.remove(q); w.fbShroomProps = null; }
        const b = (n, r, x, y, z, part, f) => ({ n: p[n], r, part: part || 'body', o: V(x, y, z), pn: n, f });
        // (the heart counts only while there is a way to it: behind the shut cap the lobes are what is struck. f: updateHits)
        const H = [b('hrt', 0.98, 0, 0, 0, 'core', 'open'), b('crown', 1.25, 0, 0.05, 0, 'cap'), b('nck', 0.6, 0, 0.1, 0), b('stk', 0.72, 0, 2.2, 0), b('stk', 0.82, 0, 1.2, 0), b('stk', 1.0, 0, 0.3, 0), b('hip', 1.15, 0, -0.1, 0)];
        for (const n of LOBES) H.push(b(n, 0.62, 0, -0.2, 0.9, 'cap'), b(n, 0.66, 0, -0.5, 2.1, 'cap'), b(n, 0.5, 0, -0.8, 2.95, 'cap'));
        for (const i of LEGS) H.push(b('th' + i, 0.42, 0, -0.9, 0, 'leg'), b('sh' + i, 0.38, 0, -0.5, 0, 'leg'), b('sh' + i, 0.34, 0, -1.7, 0, 'leg'));
        for (const k of ['L', 'R']) H.push(b('up' + k, 0.42, 0, -0.8, 0, 'arm'), b('up' + k, 0.4, 0, -2.0, 0, 'arm'), b('fo' + k, 0.38, 0, -0.9, 0, 'arm'), b('fo' + k, 0.36, 0, -2.0, 0, 'arm'));
        H.push(b('hL', 0.55, 0, -0.7, 0.1, 'arm'), b('hR', 0.5, 0.2, -0.9, 0, 'arm'), b('hR', 0.55, 0.3, -1.8, 0, 'arm'), b('hR', 0.35, 0.15, -2.6, 0, 'arm'));
        this.main = this.part({ name: def.name, hitW: H, blood: this.bloodColor, radius: NUM.radius, height: 7 }); this.main.dmgMul = (info) => this.dmgMulOf(info); this.main.struck = (info) => this.struckShut(info);
        this.state = 'intro'; this.introT = 0; this.cd = 2.0; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1; this.lastK = null; this.lastAt = {}; this.ventT = 0; this.same = 0; this.joltAt = -99; this.openHp = 0; this.wasOpen = false; this.spin = 0; this.spinV = 0; this.openN = 0;
        this.T = Object.assign({}, POSE); this.A = Object.assign({}, POSE); this.kP = 5; this.look = { hot: 0.15, vein: 0.2 }; this.netN = { x: 0, z: 0, h: 0, yaw: 0, w: 0 }; this.rainK = 0; this.shown = 0; this.clouds = [];
        this.F = LEGS.map((i) => ({ x: 0, y: 0, z: 0, sw: 0, fx: 0, fz: 0, i })); this.vel = V(); this.was = V().copy(this.pos); this.plant(); this.swN = 0;
        this.ps = { pos: this.pos, yaw: 0, A: this.A, F: this.F, arm: { L: newArm('L'), R: newArm('R') }, spin: 0, lob: new Array(NL).fill(0), st: newState(), t: 0 }; this.am = { L: newArm('L'), R: newArm('R') }; this.aT = { L: Object.assign(newArm('L'), { k: 4 }), R: Object.assign(newArm('R'), { k: 4 }) };
        this.junk = J.junk.map((n, i) => ({ n, i, mode: 'off', p: V(), q: V() })); this.bursts = J.burst.map((n, i) => ({ n, i, mode: 'off', p: V(), h: 0, ry: i * 1.7 })); this.mound = { on: 0, h: 0, x: 0, z: 0 };
        this.light = { pos: V(), color: new THREE.Color(VARS[0].hot), intensity: 0, range: 17, flame: 0, emit: false, ph: 0, prio: 5, steady: true }; if (world.lightSources) world.lightSources.push(this.light);
        this.asleep(); if (typeof world.query !== 'function') this.showPose(); // (a model only - the codex, an echo)
        this.animate(0); this.updateHits();
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant % VARS.length); this.light.color.setHex(this.J.v.hot); }
      home(i, o, lead) { const a = FANG[i] + this.yaw; const r = FOOT * FR[i]; o.x = this.pos.x + Math.sin(a) * r + this.vel.x * (lead || 0); o.z = this.pos.z + Math.cos(a) * r + this.vel.z * (lead || 0); return o; }
      plant() { for (const f of this.F) { this.home(f.i, f); f.y = f.sw = 0; } }
      asleep() { this.plant(); Object.assign(this.A, SLEEP); Object.assign(this.T, this.A); }
      whole() { Object.assign(this.T, POSE); Object.assign(this.A, POSE); this.spinV = 0; for (const k of ['L', 'R']) { const r = REST[k], a = this.am[k]; a.tip.copy(r.tip); a.dir.copy(r.dir).normalize(); a.hn.copy(r.hn); } this.plant(); if (this.state === 'intro') this.state = 'fight'; }
      showPose() { this.whole(); this.state = 'fight'; this.A.cap = this.T.cap = 1; this.look.hot = 1.2; this.look.vein = 0.8; this.shown = 1; }
      get ragged() { return this.phase >= 3; }
      phaseText() {
        if (this.state === 'stun') return '💫 傘が垂れた — 核を撃て';
        const HINT = { slam: '⚠ 傘打ち — 円から出て衝撃は跳べ', swipe: '⚠ 棚茸の薙ぎ払い — 跳べ', roots: '⚠ 根の突き上げ — 円から出続けろ', breath: '⚠ 胞子吹き — 正面から横へ', puffs: '⚠ 胞子玉 — 円から出ろ', whirl: '⚠ 傘回し — しゃがめ', dig: '⚠ 潜行 — 円から出ろ', net: '⚠ 菌糸の網 — 光っていない床へ', rain: '⚠ 胞子の雨 — 傘の下には降らない' };
        const k = this.act && this.act.k; if (HINT[k]) return HINT[k]; if (this.ventT > 0 || this.openN > 0.5) return '傘が開いている — 核を撃て'; return this.ragged ? '欠けた傘を閉じている — 被ダメージ-25%' : '傘を閉じている — 被ダメージ-50%';
      }
      guardK() { return this.openN > 0.5 ? 1 : this.ragged ? NUM.torn : NUM.guard; }
      dmgMulOf(info) { const p = info && info.part, N = NUM.mul; return (p === 'core' ? N.core : p === 'leg' ? N.leg : p === 'arm' ? N.arm : 1) * this.guardK() * (this.state === 'stun' ? N.stun : 1); }
      // (a blow on the shut cap: dust off its skin and no more - the light under it does not so much as stir)
      struckShut(info) { if (this.openN > 0.5 || !info || !info.point || this.t - (this._sd || 0) < 0.1) return; this._sd = this.t; FX().smoke(info.point.clone(), 1, 0.5, 0x6a5a58, 0.3, 0.5); if (this.t - (this._ss || 0) > 0.35) { this._ss = this.t; sfx('impact', info.point.clone(), 'wood'); } }
      dispose() { super.dispose(); const J = this.J; for (const k in J.M) { const m = J.M[k]; if (m && m.dispose) m.dispose(); } for (const g of J.own) g.dispose(); if (J.net.dispose) { J.net.dispose(); J.netV.dispose(); } } // (the pieces' shapes and its own pictures are kept: geo, surfaces)

      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt; const P = Pl(), frac = this.hp / this.maxHp, lk = this.look, T = this.T;
        if (!this._placed) { this._placed = 1; if (this.state === 'intro') this.asleep(); } // (a group's guardian is moved aside after it is made: multiboss.js)
        if (this.state !== 'intro' && this.state !== 'shift') { if (this.phase === 1 && frac <= NUM.p2) this.beginShift(2); else if (this.phase === 2 && frac <= NUM.p3) this.beginShift(3); }
        if (this.graceT > 0) this.graceT -= dt; if (this.ventT > 0) this.ventT -= dt;
        // (enough harm while it is open, and it goes limp)
        const op = this.openN > 0.5; if (op && !this.wasOpen) this.openHp = this.hp; this.wasOpen = op;
        if (op && this.state === 'fight' && this.t - this.joltAt > NUM.joltGap && this.openHp - this.hp > this.maxHp * NUM.jolt && !(this.A.sink > 0.5)) { this.joltAt = this.t; G.ui.toast(`🍄 ${this.def.name}の傘が垂れた！`, 'good'); this.stunned(NUM.stun); }
        this.kP = 5; Object.assign(T, POSE); this.rest(4); let sv = 0; this.rainW = 0; this.rainK = damp(this.rainK, 0, 4, dt); this.moundW = 0; const g = this.netN; if (g.h > 0 && !(this.act && this.act.k === 'net')) g.h = Math.max(0, g.h - dt * 3);
        let hot = 0.32 + 0.05 * this.phase + 0.06 * Math.sin(this.t * 1.1), vein = 0.3 + 0.12 * this.phase; this.hotW = null; this.veinW = null; this.spinW = 0;
        // (an attack set from outside - tests/bosstest.js - is run at once, whatever it was doing)
        if (this.act && this.state !== 'fight') { if (this.state === 'intro') this.whole(); this.state = 'fight'; }
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'stun') this.updStun(dt);
        else if (this.act) this.runAct(dt);
        else if (this.ventT > 0) { this.hotW = 1.55; this.veinW = 1; T.cap = 1; T.pitch = 0.2 + 0.03 * Math.sin(this.t * 4); T.drop = 0.35; T.tilt = -0.12; T.flap = 1.4; T.swell = 0.3 + 0.2 * Math.sin(this.t * 5); this.limp(0.6); }
        else {
          const dh = this.playerDistH(); this.face(P.pos, dt, NUM.turn * this.speedK); const w = U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw); T.tw = clamp(w, -0.5, 0.5); const f = this.dirTo(P.pos);
          if (dh > NUM.range) this.stepMove(f.x, f.z, NUM.speed * this.speedK, dt); else if (dh < 4.2) this.stepMove(-f.x, -f.z, NUM.speed * 0.6, dt); else if (Math.sin(this.t * 0.6) > 0.1) { const s = Math.sin(this.t * 0.3) > 0 ? 1 : -1; this.stepMove(f.z * s, -f.x * s, NUM.speed * 0.45, dt); }
          this.cd -= dt * this.speedK * this.tempo; if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
        }
        sv = this.spinW; lk.hot = damp(lk.hot, this.hotW ?? hot, 7, dt); lk.vein = damp(lk.vein, this.veinW ?? vein, 5, dt); this.spinV = damp(this.spinV, sv, 5, dt); this.spin += this.spinV * dt; if (!sv && Math.abs(this.spinV) < 0.4) { const u = PI * 2, r = Math.round(this.spin / u) * u; this.spin = damp(this.spin, r, 2, dt); }
        this.apart(dt); this.flyOff(dt); this.feet(dt); this.updMound(dt); if (G.Air && G.Air.lobs) G.Air.lobs(this, dt); this.animate(dt); this.updJunk(dt); this.updBursts(dt); this.updateHits(); this.bar();
      }
      dirTo(p) { const o = this._dir || (this._dir = V()); o.set(p.x - this.pos.x, 0, p.z - this.pos.z); if (o.lengthSq() < 0.01) this.fwd(o); return o.normalize(); }
      stepMove(dx, dz, sp, dt) {
        const ox = this.pos.x, oz = this.pos.z, hit = this.groundMove(dx, dz, sp, dt, NUM.radius);
        if (this.world.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.4)) { this.pos.x = ox; this.pos.z = oz; return true; } return hit; // (extra's last hall: not out over a hole)
      }
      apart(dt) { if (!(BS.list && BS.list.length > 1)) return; const ox = this.pos.x, oz = this.pos.z; for (const o of BS.list) if (o && o !== this && !o.dead && o.pos && !o.air) { const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d = Math.hypot(dx, dz) || 0.01, m = 3.6 + ((o.S && o.S.radius) || 2); if (d < m) { const q = Math.min(m - d, dt * 4.5); this.pos.x += dx / d * q; this.pos.z += dz / d * q; } } if (this.world.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.4)) { this.pos.x = ox; this.pos.z = oz; } }
      // ---- its six feet: each stays where it was set down till the body has gone on from over it; no two beside one another are off the floor at once
      feet(dt) {
        if (!(dt > 0)) return; this.vel.set((this.pos.x - this.was.x) / dt, 0, (this.pos.z - this.was.z) / dt).clampLength(0, 9); this.was.copy(this.pos); const F = this.F, D = 0.34 / this.speedK; if (this.A.fold > 0.5) { this.plant(); return; }
        for (const f of F) if (f.sw) { f.sw += dt / D; const u = Math.min(1, f.sw - 0.001), e = ease(u); this.home(f.i, T2, 0.16); f.x = lerp(f.fx, T2.x, e); f.z = lerp(f.fz, T2.z, e); f.y = Math.sin(u * PI) * 0.7; if (u >= 0.998) { f.sw = f.y = 0; if (this.state !== 'intro') { const q = V(f.x, 0.05, f.z), d = hd(Pl().pos, q); FX().dust(q, UP, SOIL, 3); if (++this.swN % 2) sfx('impact', q, 'dirt'); if (d < 12) Pl().addShake(0.05 * (1 - d / 12)); } } }
        // (three and three: the one set goes when the other is all down, the one with a foot the farthest off first)
        if (F.some((f) => f.sw)) return; const go = this.vel.lengthSq() > 0.3 ? 0.5 : 0.4, far = [0, 0]; for (const f of F) { this.home(f.i, T2); f.d = Math.hypot(f.x - T2.x, f.z - T2.z); far[f.i % 2] = Math.max(far[f.i % 2], f.d); } const g = far[0] >= far[1] ? 0 : 1; if (far[g] < go) return; for (const f of F) if (f.i % 2 === g && f.d > 0.2) { f.sw = 0.001; f.fx = f.x; f.fz = f.z; }
      }
      // ---- where its hands go (the root's frame: ahead +z, its left +x): the tip, and which way it points; n: how the hand is turned
      aim(k, x, y, z, dx, dy, dz, sp, nx, ny, nz) { const t = this.aT[k]; t.tip.set(x, y, z); t.dir.set(dx, dy, dz).normalize(); if (nx !== undefined) t.hn.set(nx, ny, nz); else t.hn.copy(REST[k].hn); t.k = sp; }
      rest(sp) { const s = Math.sin(this.t * 1.1) * 0.14, w = clamp(this.vel.length() / 4, 0, 1) * Math.sin(this.t * 5) * 0.4; for (const k of ['L', 'R']) { const r = REST[k], q = k === 'L' ? 1 : -1; this.aim(k, r.tip.x + 0.1 * Math.sin(this.t * 0.8 + q), r.tip.y + 0.15 + s * q, r.tip.z + w * q, r.dir.x, r.dir.y, r.dir.z, sp); } this.T.roll = 0.025 * Math.sin(this.t * 0.9); this.T.bend = 0.03 + 0.02 * Math.sin(this.t * 1.3); }
      limp(k) { this.aim('L', 2.6, lerp(0.9, 0.15, k), 2.6, 0.05, -0.9, 0.3, 4); this.aim('R', -2.8, lerp(0.9, 0.15, k), 2.8, -0.1, -0.75, 0.6, 4); }
      rt(o, x, y, z) { const a = x - this.pos.x, b = z - this.pos.z, s = Math.sin(this.yaw), c = Math.cos(this.yaw); return o.set(a * c - b * s, y, a * s + b * c); }
      wd(o, x, y, z) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return o.set(this.pos.x + x * c + z * s, y, this.pos.z - x * s + z * c); }
      tipW(k, o) { const t = this.ps.arm[k].tip; return this.wd(o, t.x, t.y, t.z); }
      nodeW(n, o) { const j = this.J.p[n]; j.updateWorldMatrix(true, false); return j.getWorldPosition(o); }

      // pieces of it torn off for good. rest: how high it comes to lie (none: on down through the floor); wait: how long it holds yet
      throwOff(L, v, up, rest, wait) { for (const n of L) { const q = this.ps.st[n], j = this.J.p[n]; if (q.off) continue; j.updateWorldMatrix(true, false); j.getWorldPosition(q.cp); j.getWorldQuaternion(q.cq); q.off = 1; T1.set(0, 0, 1).applyQuaternion(q.cq).setY(0); if (T1.lengthSq() < 0.02) T1.subVectors(q.cp, this.pos).setY(0); if (T1.lengthSq() < 0.02) this.fwd(T1); T1.normalize(); q.v.copy(T1).multiplyScalar(v).setY(up === undefined ? U.rand(5, 8) : up); q.w.set(U.rand(-1.6, 1.6), U.rand(-1.2, 1.2), U.rand(-1.6, 1.6)); q.rest = rest; q.wait = wait || 0; } }
      flyOff(dt) {
        for (const n of NAMES) {
          const q = this.ps.st[n]; if (q.off !== 1) continue; if (q.wait > 0) { q.wait -= dt; continue; } q.v.y -= (n === 'veil' ? 7 : 16) * dt; q.cp.addScaledVector(q.v, dt); q.cq.premultiply(QA.setFromEuler(EA.set(q.w.x * dt, q.w.y * dt, q.w.z * dt))); const on = this.floorUnder(q.cp.x, q.cp.z, 0), f = on ? q.rest ?? 0.3 : -99;
          if (q.cp.y < f && !(q.hit && q.rest === undefined)) { if (!q.hit) { const c = q.cp.clone().setY(0.1); FX().dust(c, UP, SPORE, 12); FX().smoke(c.clone().setY(0.5), 4, 1.6, SPORE, 0.8, 1.5); sfx('impact', c, 'flesh'); Pl().addShake(0.1); } q.hit = 1; if (q.rest !== undefined) { q.cp.y = f; if (q.v.y < -3) { q.v.y *= -0.15; q.v.x *= 0.5; q.v.z *= 0.5; q.w.multiplyScalar(0.3); } else { q.v.set(0, 0, 0); q.w.set(0, 0, 0); } } }
          if (q.cp.y < -7) q.off = 2;
        }
      }

      // ---------------------------------------------------------------- the states
      // a dark cap as big as a hut stands in the floor of the hall; light beats in the seams of it, it rises out of the ground on its roots, and opens
      updIntro(dt) {
        const k = (this.introT += dt), T = this.T, P = Pl(), e = ease((k - 1.1) / 1.7), o = ease((k - 3.0) / 0.4) * (1 - ease((k - 4.5) / 0.5)); this.kP = 9;
        for (const n in SLEEP) T[n] = lerp(SLEEP[n], POSE[n], n === 'fold' ? ease((k - 1.5) / 1.1) : e); this.hotW = 0.12 + 0.6 * Math.pow(Math.max(0, Math.sin(k * 3.4)), 3) * ease(k / 0.6) + 1.3 * o; this.veinW = 0.2 + 1.2 * ease((k - 1) / 1); T.roll += 0.02 * Math.sin(k * 31) * e * (1 - ease((k - 2.6) / 0.3));
        if (k > 0.4 && !this._s0) { this._s0 = 1; sfx('monster', this.pos.clone().setY(1), 'groan', 0.4, 0.8); }
        if (k > 1.1 && !this._s1) { this._s1 = 1; sfx('rumble', 2, 1); sfx('stoneGrind', this.pos.clone(), 1.6); P.addShake(0.5); for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; FX().debris(V(this.pos.x + Math.sin(a) * 2, 0.3, this.pos.z + Math.cos(a) * 2), this.J.M.rot, 4, 0.34, 7); FX().smoke(V(this.pos.x + Math.sin(a) * 2.2, 0.4, this.pos.z + Math.cos(a) * 2.2), 3, 1.8, SOIL, 1, 1.6); } }
        if (k > 1.1 && k < 2.6) { P.addShake(dt * 0.6); if (Math.random() < dt * 20) FX().dust(V(this.pos.x + U.rand(-2.4, 2.4), 0.1, this.pos.z + U.rand(-2.4, 2.4)), UP, SOIL, 6); }
        if (o > 0) this.roarPose(o, k);
        if (!this._s3 && k > 3.15) { this._s3 = 1; this.bellow(1.4); P.addShake(0.6); this.puff(1.4); G.ui.banner && G.ui.banner(this.def.name, '— 菌糸は森のすべてにつながる —', true); }
        if (k > 5.2) { this.state = 'fight'; this.cd = 0.8; }
      }
      // the cap flung open over it, both arms out, the light of it let go all at once: what it is seen for
      roarPose(r, k) { const T = this.T; T.cap = lerp(T.cap, 1.16, r); T.pitch = lerp(T.pitch, -0.12, r); T.bend = lerp(T.bend, -0.1, r); T.tilt = lerp(T.tilt, -0.1, r); T.drop = lerp(T.drop, -0.35, r); T.flap = 1 + 2 * r; T.swell = 0.7 * r; T.roll = 0.02 * Math.sin(k * 21) * r; this.hotW = Math.max(this.hotW || 0, 2 * r); this.veinW = 1.6; this.aim('L', 4.9, 5.6, 2.2, 0.6, 0.7, 0.3, 8); this.aim('R', -5.2, 6.0, 1.6, -0.6, 0.75, 0.2, 8); }
      bellow(v) { const p = this.pos.clone().setY(6); sfx('monster', p, 'roar', 0.42, v); sfx('hiss', p, 1.1); sfx('rumble', 1.3, v * 0.8); }
      // spores shaken off it, drifting out from under the cap
      puff(k) { const c = this.nodeW('hrt', V()); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; FX().smoke(V(c.x + Math.sin(a) * 2.6 * k, c.y - 0.6, c.z + Math.cos(a) * 2.6 * k), 2, 1.9 * k, SPORE, 0.3, 1.8); } FX().sparks(c, null, 24, this.J.v.hot, 7 * k); VX().nova(this.pos.clone().setY(0), 9 * k, 0.6, { style: 'shock', dome: false, ground: 0x9fc0a8 }); }
      beginShift(n) { this.phase = n; this.endAct(true); this.state = 'shift'; this.shiftT = 0; this.ventT = 0; this._sh = 0; this.speedK = n >= 3 ? 1.2 : 1.1; G.ui.toast(n === 2 ? `🍄 ${this.def.name}の膜が剥がれ落ちた` : `🍄 ${this.def.name}の傘が欠けた — 閉じても被ダメージ-25%`, 'warn'); }
      updShift(dt) {
        const k = (this.shiftT += dt), T = this.T, P = Pl(), s = ease(k / 0.5) * (1 - ease((k - 1.0) / 0.2)), r = ease((k - 1.05) / 0.25) * (1 - ease((k - 2.3) / 0.5)); this.kP = k > 1 ? 13 : 7;
        // it draws itself in, shut tight, the light beating in its seams; then it bursts open and what was loose goes
        T.pitch = 0.06 + 0.4 * s; T.drop = 0.9 * s; T.roll = 0.03 * Math.sin(k * 46) * s; T.cap = -0.05 * s; this.hotW = 0.4 + 1.0 * s * (0.5 + 0.5 * Math.sin(k * 18)); this.veinW = 0.6 + 1.2 * s; if (s > 0) { this.aim('L', 1.4, 2.4, 2.4, -0.5, 0.6, 0.4, 7); this.aim('R', -1.5, 2.2, 2.6, 0.5, 0.6, 0.4, 7); } if (r > 0) this.roarPose(r, k);
        if (!this._sh && k > 1.05) { this._sh = 1; const c = this.nodeW('hrt', V()); if (this.phase === 2) this.throwOff(['veil'], 1.2, 3.5); else { this.throwOff(TORN, 7, 6.5); FX().debris(c, this.J.M.cap, 16, 0.4, 10); } FX().explosion(c, 2.8, this.J.v.hot, { decal: false }); this.puff(1.5); P.addShake(0.6); sfx('explosion', c, 1.0); sfx('breakObj', c, 'wood'); this.bellow(1.5); }
        if (k > 2.9) { this.state = 'fight'; this.recover(0.5); this.cd = 0.5; }
      }
      stunned(t) { this.endAct(true); this.ventT = 0; this.state = 'stun'; this.stunT = this.stunN = t; this.cd = NUM.cd[this.phase - 1]; this.same = 0; sfx('monster', this.pos.clone().setY(5), 'groan', 0.5, 1); sfx('hiss', this.pos.clone().setY(3), 1); this._kn = 0; }
      // its legs give, and it hangs over forward with its cap slack and the heart down where a blade gets to it
      updStun(dt) {
        const T = this.T, k = (this.stunT -= dt), t = this.stunN - k, d = ease(t / 0.45) * ease(k / 0.5); this.kP = 8; T.drop = 1.3 * d; T.sz = -0.7 * d; T.pitch = lerp(0.06, 0.98, d) + 0.02 * Math.sin(t * 3); T.bend = 0.34 * d; T.tilt = -1.72 * d; T.cap = 0.94; T.ty = 0.12 * d; T.flap = 2.2; T.swell = 0.4 + 0.3 * Math.sin(t * 9); this.hotW = 1.6 + 0.4 * Math.sin(t * 9); this.veinW = 0.25; this.limp(d);
        if (t > 0.4 && !this._kn) { this._kn = 1; const q = this.wd(V(), 0, 0.1, 3.4); FX().dust(q, UP, SOIL, 18); FX().smoke(q.clone().setY(1), 6, 1.8, SPORE, 0.8, 1.5); sfx('impact', this.pos.clone(), 'flesh'); Pl().addShake(0.35); }
        if (k <= 0) { this.state = 'fight'; this.recover(0.6); }
      }

      // ---------------------------------------------------------------- choosing
      choose(dh) {
        const free = !BS.bigFree || BS.bigFree(this), since = (k) => this.t - (this.lastAt[k] ?? -99);
        let list = BS.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || !a.heavy) && !(a.gap && since(a.k) < a.gap) && !(a.solid && this.world.tiles && dh > 12)), dh); if (!list.length) { this.cd = 0.4; return; }
        // (after two with the cap shut it must open)
        if (this.same >= 2) { const o = list.filter((a) => !SHUT.has(a.k)); if (o.length) list = o; }
        const wt = (a) => (a.w || 1) * (a.k === this.lastK ? 0.25 : 1) * (SHUT.has(a.k) ? 1 : this.same === 0 ? 0.5 : 1.3) * (a.heavy && BS.heavyMul ? BS.heavyMul() : 1); let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0]; for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } } this.startAct(pick);
      }
      startAct(spec) { this.act = Object.assign({ t: 0, step: 0 }, spec); this.lastK = spec.k; this.lastAt[spec.k] = this.t; this.ventT = 0; if (SHUT.has(spec.k)) this.same++; else this.same = 0; }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      endAct(quiet) { const a = this.act; this.act = null; if (a && quiet) { BS.callOff(this); for (const b of this.bursts) if (b.mode === 'wait') b.mode = 'off'; } if (!quiet) { this.cd = NUM.cd[Math.min(2, this.phase - 1)]; if (a && a.vent) this.ventT = a.vent; } }
      end(cd) { this.endAct(true); this.cd = cd ?? NUM.cd[Math.min(2, this.phase - 1)]; } // (multiboss.js calls it on one of a group that must wait)
      runAct(dt) {
        const a = this.act, rate = this.atkRate(); G.fx.teleK = rate; let done = false; try { a.t += dt * rate; done = this['a_' + a.k] ? this['a_' + a.k](a, dt * rate, dt) : true; } finally { G.fx.teleK = 1; }
        if (done && this.act === a) this.endAct(false);
      }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src || 'melee', pos, elem || null); }
      fwd(o) { return (o || T1).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      push(from, h, up) { const P = Pl(), d = T4.copy(P.pos).sub(from).setY(0); if (d.lengthSq() < 0.01) this.fwd(d); d.normalize(); P.vel.addScaledVector(d, h); P.vel.y = Math.max(P.vel.y, up); }
      arenaClamp(p, m) { const w = this.world; m = m || 3; p.x = clamp(p.x, m, w.W - m); p.z = clamp(p.z, m, (w.arenaD || w.D) - m); return p; }
      floorUnder(x, z, r) { const w = this.world; if (!w.tiles || !w.floorBelow) return true; for (const [dx, dz] of r ? [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] : [[0, 0]]) if (!(w.floorBelow(x + dx, 3, z + dz) > -1)) return false; return true; }
      openLen(o, f, L, y) { const w = this.world; if (!w.raycast) return L; const h = w.raycast(T2.set(o.x, y || 1.2, o.z), f, L); return h ? Math.min(L, h.t) : L; }
      // how far the whole of it can go from where it is along f: to a wall, a pillar or the end of the floor
      runLen(f, L, r) { const w = this.world, o = this.pos; let d = 0; for (let s = 0.5; s <= L; s += 0.5) { const x = o.x + f.x * s, z = o.z + f.z * s; if (x < r || z < r || x > w.W - r || z > (w.arenaD || w.D) - r || !this.floorUnder(x, z, 1.4)) break; if (w.query && w.query(x - NUM.radius, 0.8, z - NUM.radius, x + NUM.radius, 3, z + NUM.radius).length) break; d = s; } return d; }
      // a wall between c and the one looked at
      shut(c, y) { const w = this.world, P = Pl(); if (!w.raycast) return false; T2.set(c.x, (c.y || 0) + (y ?? 1.1), c.z); T3.set(P.pos.x, P.pos.y + 1, P.pos.z).sub(T2); const d = T3.length(); if (d < 0.6) return false; const h = w.raycast(T2, T3.divideScalar(d), d); return !!(h && h.t < d - 0.4); }
      // a shock running out from c over the floor: o keeps where it is; called each step, true while it runs
      ringOut(o, c, R, T, r0, dmg) { const P = Pl(), rf = R * Math.min(1, o.t / T); if (o.t > T * 1.03) return false; this.area(() => { const d = hd(P.pos, c); if (!o.hitP && d > r0 && d < R && Math.abs(d - rf) < 0.85 && this.over() < 0.6 && !this.shut(c, 0.5)) { o.hitP = true; this.hit(dmg, 'aoe', c.clone()); P.vel.y = Math.max(P.vel.y, 3); } }, o, 0, { hitP: false }, 0.6); return true; }
      ringShow(c, R, T) { VX().nova(c.clone(), R, T / this.atkRate(), { style: 'shock', dome: false, ground: 0xe8d8b8, lin: true, hw: 0.8 }); }
      // a blow landing at c: what is seen and heard of it
      thud(c, r, k) { const P = Pl(), y = V(c.x, c.y + 0.4, c.z); FX().dust(c, UP, SOIL, 14 + 10 * k); FX().debris(y, this.J.M.rot, 8 + 12 * k, 0.3, 8); for (let i = 0; i < 3 + 3 * k; i++) FX().smoke(V(c.x + Math.sin(i) * r * 0.45, c.y + 0.4, c.z + Math.cos(i) * r * 0.45), 3, 1.5, i % 2 ? SPORE : SOIL, 0.9, 1.3); sfx('impact', c.clone(), 'dirt'); sfx('explosion', c.clone(), 0.4 + 0.6 * k); P.addShake(Math.max(0.08, 0.25 + 0.55 * k - hd(P.pos, c) * 0.03)); }
      spot(near, far, m) { const P = Pl(), dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1, R = clamp(d, near, far), c = this.arenaClamp(V(this.pos.x + dx / d * R, 0, this.pos.z + dz / d * R), m || 1.5); c.y = this.landY(c); return c; }
      // spores that stay a while where they came down. Never more than NUM.cloud.max of them: one too many, and it is not laid
      cloud(c, k) { const N = NUM.cloud; this.clouds = this.clouds.filter((z) => z.t < z.dur); if (this.clouds.length >= N.max || !floored(this.world, c.x, c.z)) return; const q = BS.poolAt ? BS.poolAt(V(c.x, c.y || 0, c.z), N.r * (k || 1)) : [c, N.r]; this.clouds.push(G.combat.zone(q[0], q[1], N.t, 'acid', N.dps * this.dmgScale, { enemy: true, blA: '胞子の雲' })); }

      // ---------------------------------------------------------------- the attacks: with the cap shut
      // slam: the whole of it reared back, and the shut cap brought down on the circle like a hammer; the shock of it runs out (out of the circle, then jump)
      a_slam(a, dt, rdt) {
        const T = this.T, P = Pl(), W = a.n > 1 ? 1.05 : a.wind, HT = 0.2; if (!a.c) { a.c = this.spot(4.1, 6.1); a.tc = this.mark(a.c.clone(), a.r, W + HT, COL.phys, 2.8); sfx('monster', this.pos.clone().setY(5), 'groan', 0.6, 0.8); } this.aim('L', 3.6, 1.0, 0.6, 0.3, -0.8, 0.3, 6); this.aim('R', -3.8, 1.0, 0.4, -0.3, -0.8, 0.3, 6);
        if (a.t < W) { this.face(a.c, rdt, 3.2); const e = ease(a.t / W * 1.2); T.pitch = lerp(0.06, -0.5, e); T.bend = -0.32 * e; T.drop = -0.45 * e; T.sz = -0.7 * e; this.veinW = 0.6 + 0.9 * e; return false; }
        const u = a.t - W, R = hd(a.c, this.pos), dn = Math.exp(-Math.max(0, u - HT) * 5); this.kP = 26; T.pitch = 1.46; T.bend = 0.36; T.tilt = 0; T.drop = 0.95 - 0.12 * dn * Math.sin(u * 30); T.sz = clamp(R - 4.75, -0.9, 1.4); T.flap = 2 * dn; if (!a.sw) { a.sw = 1; sfx('whoosh', 0.4, 1.5); } if (u < HT) return false;
        const down = u - HT; if (!a.land) { a.land = 1; a.ro = { t: 0, hitP: false }; this.ringShow(a.c, a.ring, 0.75); VX().quake && VX().quake(a.c.clone(), a.r, this.fwd(T1).clone()); this.thud(a.c, a.r, 1); this.area(() => { if (hd(P.pos, a.c) < a.r && this.felt(a.c, a.r, 3)) { this.hit(a.dmg, 'aoe', a.c.clone()); this.push(a.c, 9, 5); a.ro.hitP = true; } }, a.ro, 0, { hitP: false }); }
        a.ro.t = down; if (!a.ro.out) a.ro.out = !this.ringOut(a.ro, a.c, a.ring, 0.75, a.r, NUM.dmg.ring);
        if (a.ro.out && down > 0.8 && (a.n || 1) < (this.phase >= 3 ? 2 : 1)) { a.n = 2; a.t = 0; a.c = null; a.land = a.sw = 0; return false; } if (down > 0.6) { this.kP = 4; const e = ease((down - 0.6) / 0.55); T.pitch = lerp(1.46, 0.06, e); T.bend = lerp(0.36, 0.03, e); T.drop = lerp(0.95, 0, e); T.sz *= 1 - e; } return down > a.rec && a.ro.out;
      }
      // swipe: the board of bracket fungus drawn back to its right and round across all before it, low (jump it). In its last form it comes back
      a_swipe(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? 0.9 : a.wind, SW = 0.5, fy = this.swingY(a, W), d = a.dir || (a.dir = 1), R = a.r - 0.35; this.aim('L', 3.4, 2.0, 1.0, 0.5, -0.6, 0.5, 5);
        const set = (th, e, sp) => { const s = Math.sin(th), c = Math.cos(th); T.tw = clamp(th * 0.5, -0.85, 0.75) * e; T.pitch = 0.06 + 0.3 * e; T.drop = 0.85 * e; T.roll = -th * 0.06 * e; T.sz = 0.8 * e; T.sx = 0.7 * s * e; this.aim('R', s * R, fy + lerp(2.6, 0.42, e), c * R, s, -0.06, c, sp, c * d, 0, -s * d); };
        if (a.t < W) { this.face(P.pos, rdt, a.t < W - 0.35 ? 2.6 : 0.4); set(-d * 1.75, ease(a.t / W * 1.3), a.n > 1 ? 13 : 7); if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(fy), a.r, W - a.t, COL.phys, [this.yaw, 1.3]); sfx('monster', this.pos.clone().setY(3), 'hiss', 0.6, 0.7); } else G.fx.teleMove(a.tc, this.pos.clone().setY(fy), this.yaw); this.blade(); return false; }
        const s = (a.t - W) / SW;
        if (s <= 1.1) {
          this.kP = 20; set(d * lerp(-1.75, 1.55, ease(s)), 1, 70); if (!a.sw) { a.sw = 1; sfx('whoosh', 0.5, 1.6); } this.blade(); const q = this.bl;
          this.each(a, a.n || 1, { hitP: false }, () => { if (a.hitP || !this.swept(a, 0.72) || hd(P.pos, this.pos) > a.r || this.shut(this.pos, 1.2)) return; for (let i = 0; i < 5; i++) { const g = i / 4; for (let j = 0; j <= 10; j++) { const h = j / 10, x = lerp(lerp(q[2].x, q[0].x, g), lerp(q[3].x, q[1].x, g), h), z = lerp(lerp(q[2].z, q[0].z, g), lerp(q[3].z, q[1].z, g), h); if (Math.hypot(P.pos.x - x, P.pos.z - z) < 0.75) { a.hitP = true; this.hit(a.dmg, 'melee', q[1].clone().setY(1)); const r = this.dirTo(P.pos); P.vel.addScaledVector(r, 6); P.vel.x += r.z * 9 * d; P.vel.z -= r.x * 9 * d; P.vel.y = Math.max(P.vel.y, 4.5); sfx('impact', P.pos.clone(), 'flesh'); return; } } } });
          const c = q[1].clone().setY(fy + 0.1); FX().dust(c, UP, SOIL, 3); if (Math.random() < 0.5) FX().sparks(c, null, 2, this.J.v.hot, 4); return false;
        }
        if ((a.n || 1) < (this.phase >= 3 ? 2 : 1)) { a.n = (a.n || 1) + 1; a.t = 0; a.dir = -d; a.tc = null; a.hitP = false; a.sw = 0; a.fy = undefined; return false; } const e = ease((s - 1.1) / 1.2); if (e < 0.5) set(d * 1.55, 1 - e, 6); return a.t > W + SW + a.rec;
      }
      // (the board's two ends on the floor's plan, and where they were the step before)
      blade() { const q = this.bl || (this.bl = [V(), V(), V(), V()]), t = this.ps.arm.R; q[2].copy(q[0]); q[3].copy(q[1]); this.wd(q[1], t.tip.x, t.tip.y, t.tip.z); this.wd(q[0], t.tip.x - t.dir.x * 4.3, t.tip.y - t.dir.y * 4.3, t.tip.z - t.dir.z * 4.3); }
      // roots: its left hand driven into the floor, and roots up out of it wherever the one it fights stands, one after another (keep out of the circles)
      a_roots(a, dt, rdt) {
        const P = Pl(), T = this.T, N = 3 + this.phase, GP = 0.5, LD = 1.0, W = a.wind; this.face(P.pos, rdt, 1.6); const e = ease(a.t / W * 1.6), dn = ease((a.t - W * 0.7) / (W * 0.3)), all = W + (N - 1) * GP + LD, out = ease((a.t - all - 0.2) / 0.5); this.aim('R', -3.9, 1.6, 1.4, -0.5, -0.5, 0.5, 5); this.aim('L', lerp(2.6, 1.9, dn), lerp(lerp(1, 5.2, e), -1.0, dn) + 1.6 * out, lerp(2.0, 3.6, dn), 0.05, lerp(0.3, -1, dn), lerp(0.7, 0.25, dn), dn > 0 ? 22 : 8);
        T.pitch = lerp(0.06 - 0.16 * e, 0.42, dn) * (1 - out); T.tw = -0.3 * e + 0.5 * dn; T.drop = 0.6 * dn * (1 - out); this.veinW = 0.6 + 1.1 * dn * (1 - out); this.kP = dn > 0 ? 12 : 6; if (dn > 0.9 && !a.dg) { a.dg = 1; const c = this.wd(V(), 1.9, 0, 3.6); this.thud(c, 1.4, 0.3); }
        a.m = a.m || 0; while (a.m < N && a.t >= W + a.m * GP) { const i = a.m++, to = P.pos.clone().setY(0).addScaledVector(T4.copy(P.vel).setY(0), i % 2 ? 0.45 : 0.1); this.arenaClamp(to, 1.3); to.y = this.landY(to); const b = this.bursts.find((q) => q.mode === 'off'); if (!b) continue; if (!floored(this.world, to.x, to.z)) continue; Object.assign(b, { mode: 'wait', t: 0, T: LD, dmg: a.dmg, r: a.r }); b.p.copy(to); b.tc = this.mark(to.clone(), a.r, LD, COL.phys, 2.8); FX().dust(to.clone().setY(to.y + 0.1), UP, SOIL, 6); sfx('stoneGrind', to, 0.5); }
        return a.t > all + a.rec;
      }
      updBursts(dt) {
        const P = Pl(), rate = this.atkRate();
        for (const b of this.bursts) {
          if (b.mode === 'off') { b.h = 0; continue; } b.t += dt * rate;
          if (b.mode === 'wait') { if (Math.random() < dt * 14) FX().dust(V(b.p.x + U.rand(-1, 1), b.p.y + 0.1, b.p.z + U.rand(-1, 1)), UP, SOIL, 2); b.h = 0.06 * ease(b.t / b.T); if (b.t < b.T) continue; b.mode = 'up'; b.t = 0; const c = b.p.clone(); this.thud(c, b.r, 0.3); VX().nova(c.clone(), b.r, 0.18, { style: 'shock', dome: false, ground: 0xe8d8b8, clip: c.y > 0.2 && BS.topBox ? BS.topBox(c.x, c.y, c.z) : null }); this.area(() => { if (hd(P.pos, c) < b.r && this.felt(c, b.r, 2.8)) { this.hit(b.dmg, 'aoe', c.clone()); this.push(c, 4, 8); } }); }
          b.h = b.t < 0.09 ? b.t / 0.09 : b.t < 0.6 ? 1 : 1 - ease((b.t - 0.6) / 0.45); if (b.t > 1.05) { b.mode = 'off'; b.h = 0; }
        }
      }
      // dig: it goes down through the floor, runs on under it - a mound that shines in its cracks - to the one it fights, and comes up cap first (out of the circle)
      a_dig(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LD = 1.15, run = 1.5; T.fold = 1; T.cap = -0.03; this.veinW = 1.3; this.aim('L', 1.6, 2, 1.4, 0, -0.9, 0.3, 6); this.aim('R', -1.6, 2, 1.4, 0, -0.9, 0.3, 6);
        if (a.t < W) { const e = a.t / W; T.fold = ease(e * 2); T.sink = -0.5 * Math.sin(Math.min(1, e * 2.5) * PI) + DOWN * ease((e - 0.3) / 0.7); this.kP = 12; this.spinW = 7 * ease((e - 0.2) / 0.3); if (!a.s) { a.s = 1; sfx('stoneGrind', this.pos.clone(), 1); sfx('rumble', W + run, 0.7); } if (e > 0.35 && Math.random() < dt * 40) { const b = Math.random() * 6.28; FX().debris(V(this.pos.x + Math.sin(b) * 1.8, 0.3, this.pos.z + Math.cos(b) * 1.8), this.J.M.rot, 2, 0.28, 6); FX().dust(V(this.pos.x + Math.sin(b) * 1.8, 0.1, this.pos.z + Math.cos(b) * 1.8), UP, SOIL, 5); } if (Math.random() < dt) P.addShake(0.05); return false; }
        if (!a.c) { T.sink = DOWN; this.moundW = 1; this.kP = 14; const d = this.playerDistH(), f = this.dirTo(P.pos); this.yaw += U.wrapAngle(Math.atan2(f.x, f.z) - this.yaw) * Math.min(1, rdt * 8); const held = d > 0.8 ? this.stepMove(f.x, f.z, Math.min(11, 3 + (a.t - W) * 14), dt) : false; if (Math.random() < dt * 24) { FX().dust(V(this.pos.x + U.rand(-1.4, 1.4), 0.2, this.pos.z + U.rand(-1.4, 1.4)), UP, SOIL, 5); } if (d < 1.6 || held || a.t > W + run) { a.c = this.pos.clone().setY(0); a.t1 = a.t; a.tc = this.mark(a.c.clone(), a.r, LD, COL.phys, 4.5); sfx('monster', a.c.clone(), 'groan', 0.5, 1); } return false; }
        const u = a.t - a.t1; if (u < LD) { T.sink = DOWN; this.moundW = 1 + 0.35 * ease(u / LD); this.kP = 14; if (Math.random() < dt * 30) FX().dust(V(a.c.x + U.rand(-2.4, 2.4), 0.1, a.c.z + U.rand(-2.4, 2.4)), UP, SOIL, 4); P.addShake(dt * 0.3); return false; }
        const s = u - LD; this.kP = s < 0.3 ? 20 : 6; T.sink = -0.9 * Math.exp(-s * 3); T.fold = 1 - ease((s - 0.15) / 0.35); this.spinW = 9 * Math.exp(-s * 3); this.aim('L', 3.6, 4.6, 1.0, 0.5, 0.7, 0.2, 9); this.aim('R', -3.8, 4.9, 1.0, -0.5, 0.7, 0.2, 9);
        if (!a.land) { a.land = 1; const c = a.c.clone(); VX().quake && VX().quake(c.clone(), a.r, this.fwd(T1).clone()); VX().nova(c.clone(), a.r, 0.2, { style: 'shock', dome: false, ground: 0xe8d8b8 }); this.thud(c, a.r, 1.2); for (let i = 0; i < 9; i++) { const b = i / 9 * PI * 2; FX().debris(V(c.x + Math.sin(b) * 1.7, 0.4, c.z + Math.cos(b) * 1.7), this.J.M.rot, 4, 0.42, 11); } sfx('monster', c.setY(4), 'roar', 0.6, 1); this.area(() => { if (hd(P.pos, a.c) < a.r && P.pos.y < 4.5) { this.hit(a.dmg, 'aoe', a.c.clone()); this.push(a.c, 9, 9); } }); }
        return s > a.rec;
      }
      updMound(dt) { const m = this.mound; m.h = damp(m.h, this.moundW, 9, dt); m.on = m.h > 0.03 ? 1 : 0; m.x = this.pos.x; m.z = this.pos.z; }
      // net: both hands in the floor; what runs through it lights up in sectors, every other one, and roots stand up out of them; then out of the
      // rest (stand where it is dark, and change over)
      a_net(a, dt, rdt) {
        const P = Pl(), T = this.T, N = this.phase, W = a.wv ? 1.3 : a.wind, UPT = 0.12, HOLD = 0.35, DN = 0.3, g = this.netN, w = a.wv || 0; if (!a.c) { a.c = this.pos.clone().setY(0); g.x = a.c.x; g.z = a.c.z; g.yaw = this.yaw; a.o0 = Math.random() < 0.5 ? 0 : 1; }
        if (!a.tc) { a.tc = []; g.w = (a.o0 + w) % 2; for (let i = 0; i < 6; i++) a.tc.push(G.fx.telegraph(a.c.clone(), NETR, W - a.t, COL.phys, [g.yaw + (i * 2 + g.w) * NETHALF * 2, NETHALF])); sfx('rumble', W, 0.6); sfx('hiss', this.pos.clone(), 0.8); }
        const s = a.t - W, e = w ? 1 : ease(a.t / W * 1.5), fl = ease(a.t / W); T.pitch = 0.5 * e; T.drop = 0.8 * e; T.flap = 1; this.kP = 9; this.aim('L', 2.3, lerp(3, -0.9, e), 3.2, 0.2, -1, 0.2, 9); this.aim('R', -2.5, lerp(3.4, -0.9, e), 3.2, -0.2, -1, 0.2, 9); this.veinW = 0.7 + 1.6 * fl;
        if (s < 0) { g.h = 0.03 * fl * (0.6 + 0.4 * Math.sin(a.t * 30)); return false; } g.h = s < UPT ? Math.sqrt(s / UPT) : s < UPT + HOLD ? 1 : 1 - ease((s - UPT - HOLD) / DN); this.kP = 16; T.drop = 1.1 - 0.5 * ease(s / 0.5);
        if (!a.up) { a.up = 1; for (let i = 0; i < 6; i++) { const b = g.yaw + (i * 2 + g.w) * NETHALF * 2; for (const R of [4, 9, 14]) { const q = V(a.c.x + Math.sin(b) * R, 0.2, a.c.z + Math.cos(b) * R); if (floored(this.world, q.x, q.z)) { FX().dust(q, UP, SOIL, 6); FX().debris(q.clone().setY(0.4), this.J.M.rot, 2, 0.26, 7); } } } sfx('explosion', a.c.clone(), 1); sfx('impact', a.c.clone(), 'wood'); P.addShake(Math.max(0.15, 0.6 - hd(P.pos, a.c) * 0.02)); }
        if (s < UPT + 0.06) this.area(() => { if (a.hitP || P.pos.y > 2) return; const dx = P.pos.x - a.c.x, dz = P.pos.z - a.c.z, d = Math.hypot(dx, dz); if (d < 1.9 || d > NETR || !floored(this.world, P.pos.x, P.pos.z)) return; const b = U.wrapAngle(Math.atan2(dx, dz) - g.yaw - g.w * NETHALF * 2), k = b / (NETHALF * 4), off = Math.abs(k - Math.round(k)) * NETHALF * 4; if (off > NETHALF - 0.15 / d) return; a.hitP = true; this.hit(a.dmg, 'aoe', P.pos.clone()); P.vel.y = Math.max(P.vel.y, 8.5); }, a, w + 1, { hitP: false }, 2);
        if (s < UPT + HOLD + DN) return false; g.h = 0; if (w + 1 < N) { a.wv = w + 1; a.t = 0; a.tc = null; a.up = 0; a.hitP = false; return false; } this.kP = 5; return s > UPT + HOLD + DN + a.rec;
      }

      // ---------------------------------------------------------------- and with it open
      // (the cap let open over u 0-1: how far, and the light with it)
      bloom(u, k) { const T = this.T, e = ease(u); T.cap = lerp(0, 1 + 0.12 * (k || 0), e); T.flap = 1; this.hotW = lerp(0.35, 1.5 + 0.4 * (k || 0), e); this.veinW = 1.1; if (e > 0.02 && !this.act.bl) { this.act.bl = 1; sfx('whoosh', 0.6, 1); sfx('hiss', this.pos.clone().setY(5), 0.7); } }
      // breath: the cap opened and tipped back till all its gills look at the one it fights, and what is in them blown out before it (aside from its front)
      a_breath(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 1.35; this.bloom(a.t / 0.7, 0.5); const s = a.t - W, e = ease(a.t / (W * 0.7)), bl = s > 0 ? Math.exp(-s * 2.6) : 0, back = ease((s - 0.9) / 0.5); this.aim('L', 4.2, 2.4, 0.6, 0.6, -0.3, 0.3, 6); this.aim('R', -4.4, 2.4, 0.6, -0.6, -0.3, 0.3, 6);
        T.pitch = lerp(0.06, -0.3, e) * (1 - back) + 0.34 * bl; T.bend = -0.3 * e * (1 - back) + 0.1 * bl; T.tilt = -0.62 * e * (1 - back); T.drop = 0.5 * e * (1 - back); T.sz = -0.5 * e + 0.9 * bl; T.swell = s < 0 ? e * 1.1 : -0.3 * bl; this.kP = s > 0 && s < 0.4 ? 16 : 6;
        if (s < 0) { if (a.t < W - LK) this.face(P.pos, rdt, 5); else if (!a.tc) { a.L = a.len; a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.L, W - a.t, COL.phys, [this.yaw, a.half]); a.o = this.pos.clone().setY(0); a.yaw = this.yaw; sfx('monster', this.pos.clone().setY(6), 'hiss', 0.4, 1.2); } return false; }
        if (!a.go) { a.go = 1; const c = this.nodeW('hrt', V()); sfx('explosion', c, 0.7); sfx('whoosh', 0.9, 1.6); P.addShake(Math.max(0.1, 0.4 - this.playerDistH() * 0.02)); for (let i = 0; i < 26; i++) { const b = a.yaw + U.rand(-a.half, a.half) * 0.9, R = Math.sqrt(Math.random()) * a.L, q = V(a.o.x + Math.sin(b) * R, U.rand(0.4, 2.2), a.o.z + Math.cos(b) * R); FX().smoke(q, 2, 1.7, SPORE, 0.4, 1.3); if (i % 3 === 0) FX().sparks(q, null, 3, this.J.v.hot, 5); } for (const R of this.phase > 1 ? [5.5, 10] : [7.5]) this.cloud(V(a.o.x + Math.sin(a.yaw) * R, 0, a.o.z + Math.cos(a.yaw) * R)); }
        if (s < 0.22) this.area(() => { if (a.hitP || P.pos.y > 4) return; const dx = P.pos.x - a.o.x, dz = P.pos.z - a.o.z, d = Math.hypot(dx, dz); if (d > a.L || d < 0.5 || Math.abs(U.wrapAngle(Math.atan2(dx, dz) - a.yaw)) > a.half || this.shut(a.o, 1.5)) return; a.hitP = true; this.hit(a.dmg, 'aoe', a.o.clone().setY(1.5), 'poison'); this.push(a.o, 9, 3.5); }, a, 1, { hitP: false });
        return s > a.rec;
      }
      // puffs: balls of spores shaken loose from the gills and thrown up over in an arc; where one bursts its spores stay (out of the circles)
      a_puffs(a, dt, rdt) {
        const P = Pl(), T = this.T, N = this.phase + 2, GP = 0.5, W = a.wind; this.bloom(a.t / 0.7, 0.3); this.face(P.pos, rdt, 2.2); const i = Math.floor((a.t - W) / GP), k = a.t - W - i * GP, fire = a.t > W && i < N ? Math.exp(-k * 8) : 0, e = ease(a.t / W); T.drop = 0.45 * e - 0.75 * fire; T.pitch = 0.16 * e - 0.2 * fire; T.tilt = -0.1 * e; T.swell = a.t < W ? e * 0.7 : 0.7 - fire; T.cap += 0.1 * fire; this.kP = fire > 0.3 ? 16 : 7; this.aim('L', 3.4, 1.4, 2.0, 0.3, -0.8, 0.4, 5); this.aim('R', -3.6, 1.4, 2.0, -0.3, -0.8, 0.4, 5);
        if (a.t > W && i < N && a.g !== i) { a.g = i; const c = this.junk.find((q) => q.mode === 'off'); if (c) { const to = P.pos.clone().setY(0).addScaledVector(T4.copy(P.vel).setY(0), i % 2 ? 0.35 : 0.05); if (i > 1) { const b = i * 2.4 + this.t; to.x += Math.sin(b) * 3.4; to.z += Math.cos(b) * 3.4; } this.arenaClamp(to, 1.5); to.y = this.landY(to); const b = i / N * 6.28 + 0.5, fr = this.nodeW('hrt', V()); fr.x += Math.sin(b) * 2.2; fr.z += Math.cos(b) * 2.2; fr.y -= 0.9; c.mode = 'fly'; c.fy = undefined; c.air = false; c.fr = fr; c.p.copy(fr); c.q.set(0, b, 0); c.to = to; c.t = 0; c.T = a.air; c.arc = this.world.arcRoom ? this.world.arcRoom(fr, to, 3.2, 0.6, 0.4) : 3.2; c.dmg = a.dmg; c.r = a.r; c.tc = this.mark(to.clone(), a.r, a.air, COL.phys, 3); if (BS.loose) BS.loose(c.tc); FX().smoke(fr.clone(), 4, 1.1, SPORE, 0.4, 1.0); FX().sparks(fr.clone(), null, 8, this.J.v.hot, 5); sfx('whoosh', 0.4, 1.2); sfx('impact', fr, 'flesh'); } }
        return a.t > W + N * GP + a.rec;
      }
      updJunk(dt) {
        const P = Pl(), rate = this.atkRate();
        for (const c of this.junk) {
          if (c.mode === 'off') { c.p.y = GONE; continue; } if (c.mode === 'held' || c.mode === 'air') continue; /* (in its hand, or thrown at one up in the air: fboss_air.js) */ const was = T1.copy(c.p); c.t += dt * rate; const u = Math.min(1, c.t / c.T); c.p.lerpVectors(c.fr, c.to, u); c.p.y += 4 * u * (1 - u) * c.arc; c.q.x += dt * 4; c.q.z += dt * 2.4; const d = T2.subVectors(c.p, was), l = d.length(); let stop = u >= 1;
          if (!stop && c.t > 0.15 && l > 1e-3 && this.world.raycast) { const h = this.world.raycast(was, d.multiplyScalar(1 / l), l + 0.15); if (h) { stop = true; c.p.copy(h.point); } } if (Math.random() < 0.35) FX().smoke(c.p.clone(), 1, 0.5, SPORE, 0.1, 0.7);
          if (!stop && c.p.y < was.y) this.downOn(c, V(c.p.x, c.to.y, c.p.z), 1, c.p.y - 0.4, { up: 2.6, arc: true }, () => { this.hit(c.dmg, 'aoe', c.p.clone(), 'poison'); this.push(c.p, 6, 3.5); }); // (and whoever it comes down by)
          if (stop) { const q = c.p.clone(), r = c.r; if (hd(q, c.to) > 0.8) G.fx.endTelegraph(c.tc); for (let i = 0; i < 7; i++) { const b = i / 7 * 6.28; FX().smoke(V(q.x + Math.sin(b) * r * 0.55, q.y + 0.6, q.z + Math.cos(b) * r * 0.55), 2, 1.5, SPORE, 0.5, 1.2); } FX().sparks(q.clone().setY(q.y + 0.5), null, 16, this.J.v.hot, 8); FX().debris(q.clone().setY(q.y + 0.4), this.J.M.stk, 6, 0.2, 6); sfx('explosion', q.clone(), 0.5); sfx('impact', q.clone(), 'flesh'); VX().nova(q.clone(), r, 0.18, { style: 'shock', dome: false, ground: 0xe8d8b8, clip: q.y > 0.2 && BS.topBox ? BS.topBox(q.x, q.y, q.z) : null }); this.area(() => { if (!c.air && hd(P.pos, q) < r && this.felt(q, r, 3) && !this.shut(q, 0.7)) { this.hit(c.dmg, 'aoe', q.clone(), 'poison'); this.push(q, 6, 3.5); } }, c, 0, { air: false }); if (c.to.y === 0 && q.y < 0.5) this.cloud(V(q.x, 0, q.z)); c.mode = 'off'; c.p.y = GONE; }
        }
      }
      // whirl: it goes down into the floor to its neck, and its open cap, turning, is drawn along over it, the rim at the height of a head (crouch under
      // it; the heart goes by at arm's length). In its last form back again
      a_whirl(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? 1.15 : a.wind, LK = 0.75, SP = 7.5; this.bloom(a.t / 0.8 + (a.n > 1 ? 1 : 0), 0); this.act.bl = 1; T.fold = 1; T.sink = LOW; T.pitch = 0; T.bend = 0; T.tilt = 0; T.flap = 0.1; T.roll = 0; this.kP = a.n > 1 ? 9 : 5.5; this.spinW = 3 + 7 * ease(a.t / W); this.aim('L', 1.6, 2, 1.4, 0, -0.9, 0.3, 6); this.aim('R', -1.6, 2, 1.4, 0, -0.9, 0.3, 6);
        if (a.t < W) { if (Math.random() < dt * 26) { const b = Math.random() * 6.28; FX().dust(V(this.pos.x + Math.sin(b) * 1.6, 0.1, this.pos.z + Math.cos(b) * 1.6), UP, SOIL, 4); } if (!a.s) { a.s = 1; sfx('stoneGrind', this.pos.clone(), 0.9); } if (a.t < W - LK) this.face(P.pos, rdt, 7); else if (!a.f) { a.f = this.fwd(V()).clone(); a.o = this.pos.clone().setY(0); a.L = this.runLen(a.f, clamp(this.playerDistH() + 3.5, 6, 15), 3.2); G.fx.teleLine(a.o.clone().addScaledVector(a.f, -a.r), a.o.clone().addScaledVector(a.f, a.L + a.r), a.r * 2, W - a.t, COL.duck); sfx('lanceCharge', LK / this.atkRate()); } return false; }
        const s = a.t - W, D = Math.max(0.5, a.L / SP);
        if (s < D) {
          const e = s / D, x = a.o.x + a.f.x * a.L * e, z = a.o.z + a.f.z * a.L * e; if (this.world.tiles && !this.floorUnder(x, z, 1.4)) { a.L *= e; return false; } /* (the floor before it has gone: it stops short) */ a.at = a.at || a.o.clone(); this.pos.x += x - a.at.x; this.pos.z += z - a.at.z; a.at.set(x, 0, z); if (!a.sw || s > a.sw) { a.sw = s + 0.28; sfx('whoosh', 0.35, 1.2); } const b = Math.random() * 6.28; FX().dust(V(this.pos.x + Math.sin(b) * 1.5, 0.1, this.pos.z + Math.cos(b) * 1.5), UP, SOIL, 4); if (Math.random() < 0.6) FX().sparks(V(this.pos.x + Math.sin(b) * 4.5, RIM, this.pos.z + Math.cos(b) * 4.5), null, 2, this.J.v.hot, 4);
          this.each(a, a.n || 1, { hitP: false }, () => { if (a.hitP) return; const d = hd(P.pos, this.pos), top = P.pos.y + (P.crouching ? 1.12 : 1.7); if (d > a.r || (d > 1.3 && d < 3.1) || top < RIM - 0.28 || P.pos.y > RIM + 0.3 || this.shut(this.pos, RIM)) return; a.hitP = true; this.hit(a.dmg, 'melee', this.pos.clone().setY(RIM)); const q = this.dirTo(P.pos); P.vel.addScaledVector(T4.set(q.z, 0, -q.x), 9); P.vel.addScaledVector(q, 5); P.vel.y = Math.max(P.vel.y, 4); sfx('impact', P.pos.clone(), 'flesh'); }); return false;
        }
        if ((a.n || 1) < (this.phase >= 3 ? 2 : 1)) { a.n = 2; a.t = 0; a.f = a.at = null; a.sw = 0; a.hitP = false; return false; }
        const u = s - D; this.spinW = 4 * (1 - ease(u / 0.5)); const e = ease((u - 0.2) / 0.5); T.sink = LOW * (1 - e); T.fold = 1 - ease((u - 0.3) / 0.5); this.kP = 9; return u > a.rec;
      }
      // rain: the cap flung open and its spores let go over the whole of the hall, to come down in rounds - but never under the cap itself (out of the
      // circles, or in to it). It is spent after, and stays open
      a_rain(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, GP = 0.85, LD = 1.2, NW = 5, end = W + (NW - 1) * GP + LD; this.bloom(a.t / 0.6, 1); this.face(P.pos, rdt, 0.8); const e = ease(a.t / W); T.drop = -0.4 * e; T.tilt = 0.05 * Math.sin(a.t * 2.2); T.ty = 0.05 * Math.cos(a.t * 2.2); T.pitch = -0.05; T.swell = 0.6 + 0.3 * Math.sin(a.t * 7); T.flap = 2.5; this.spinW = 0.9; this.hotW = 2; this.veinW = 1.6; this.rainK = clamp(a.t < end ? (a.t - W * 0.5) / 0.8 : 1 - (a.t - end) / 0.6, 0, 1); this.aim('L', 4.6, 4.9, 1.6, 0.6, 0.6, 0.3, 6); this.aim('R', -4.8, 5.1, 1.2, -0.6, 0.65, 0.2, 6); if (!a.s) { a.s = 1; this.bellow(1.2); this.puff(1.3); }
        a.B = a.B || []; a.w = a.w || 0;
        while (a.w < NW && a.t >= W + a.w * GP) { const wv = a.w++, b0 = Math.random() * 6.28; for (let i = 0; i < 7; i++) { const b = b0 + i * 1.047, R = i === 0 ? 0 : 5.6 + 1.6 * h3(i, wv, 4), c = V(P.pos.x + Math.sin(b) * R, 0, P.pos.z + Math.cos(b) * R); if (i === 0) c.addScaledVector(T4.copy(P.vel).setY(0), wv % 2 ? 0.3 : 0); if (c.x < 1.5 || c.z < 1.5 || c.x > this.world.W - 1.5 || c.z > (this.world.arenaD || this.world.D) - 1.5 || hd(c, this.pos) < DRY + a.r || !floored(this.world, c.x, c.z)) continue; c.y = this.landY(c); this.mark(c.clone(), a.r, LD, COL.phys, 3); a.B.push({ c, at: a.t + LD }); } sfx('hiss', P.pos.clone().setY(5), 0.5); }
        // (each round falls for its last stretch, from as high as the rain is seen, by whoever is up there)
        for (const b of a.B) if (!b.hit && a.t < b.at) { const f = 1 - (b.at - a.t) / this.atkRate() / 0.8; if (!(f > 0)) continue; const y = b.c.y + RAINH * (1 - f * f); if (Math.random() < rdt * 40) { const q = Math.random() * 6.28, r = a.r * 0.8 * Math.sqrt(Math.random()); FX().smoke(V(b.c.x + Math.sin(q) * r, y, b.c.z + Math.cos(q) * r), 1, 0.6, SPORE, 0.1, 0.6); } this.downOn(b, b.c, a.r, y, { up: 3, top: RAINH + 2 }, () => { this.hit(a.dmg, 'aoe', b.c.clone(), 'poison'); this.push(b.c, 4, 4); }); }
        let n = 0; for (const b of a.B) if (!b.hit && a.t >= b.at) { b.hit = 1; n++; const c = b.c; for (let i = 0; i < 4; i++) { const q = i * 1.57; FX().smoke(V(c.x + Math.sin(q) * a.r * 0.5, c.y + 0.5, c.z + Math.cos(q) * a.r * 0.5), 2, 1.4, SPORE, 0.6, 1.0); } FX().sparks(c.clone().setY(c.y + 0.4), null, 10, this.J.v.hot, 7); VX().nova(c.clone(), a.r, 0.18, { style: 'shock', dome: false, ground: 0xe8d8b8, clip: c.y > 0.2 && BS.topBox ? BS.topBox(c.x, c.y, c.z) : null }); this.area(() => { if (!b.air && hd(P.pos, c) < a.r && this.felt(c, a.r, 3)) { this.hit(a.dmg, 'aoe', c.clone(), 'poison'); this.push(c, 4, 4); } }, b, 0, { air: false }); } if (n) { sfx('explosion', P.pos.clone(), 0.5); P.addShake(0.12); }
        return a.t > end + a.rec;
      }

      // on a guest's page: what every guardian's joints are eased by there (client.js puppet) leaves the cap of it, brought down in a fifth of a second,
      // six metres behind. Its pieces are taken on along the way the last two beats show instead, never further than one beat ahead; when no more
      // comes they stand where they were last told to
      puppetTick(dt) {
        const N = this._kNodes, Q = this._kPose, J = this.J; if (!N || !Q || this.dead) return;
        const L = this._ahead || (this._ahead = NAMES.map((n) => ({ n: J.p[n], i: N.indexOf(J.p[n]), a: null, p0: V(), p: V(), c: V(), q0: new THREE.Quaternion(), q: new THREE.Quaternion(), cq: new THREE.Quaternion(), age: 0, span: 0 })).filter((r) => r.i >= 0)), f = 1 - Math.exp(-40 * dt), q1 = this._aq || (this._aq = new THREE.Quaternion());
        for (const r of L) {
          const a = Q[r.i]; r.age += dt; if (!a) continue; if (!a[8]) { r.a = null; continue; }
          if (a !== r.a) { const first = !r.a; r.p0.copy(r.p); r.q0.copy(r.q); r.p.set(a[1], a[2], a[3]); r.q.set(a[4] / 1000, a[5] / 1000, a[6] / 1000, a[7] / 1000).normalize(); r.span = first || r.age > 0.15 ? 0 : clamp(r.age, 0.03, 0.15); r.a = a; r.age = 0; if (first) { r.c.copy(r.p); r.cq.copy(r.q); } }
          const u = r.span ? Math.min(r.age, r.span) / r.span * clamp(3 - r.age / r.span, 0, 1) : 0;
          T1.copy(r.p).sub(r.p0).multiplyScalar(u).add(r.p); T1.y = Math.max(T1.y, Math.min(r.p.y, 0.3)); r.c.lerp(T1, f); if (u > 0) { QA.copy(r.q0).invert().premultiply(r.q); if (QA.w < 0) QA.set(-QA.x, -QA.y, -QA.z, -QA.w); q1.identity().slerp(QA, u).multiply(r.q); } else q1.copy(r.q); r.cq.slerp(q1, f);
          r.n.position.copy(r.c); r.n.quaternion.copy(r.cq);
        }
      }

      // ---------------------------------------------------------------- the body in motion
      animate(dt) {
        const T = this.T, A = this.A, J = this.J, S = this.ps, k = this.kP, lk = this.look; for (const n of KEYS) A[n] = dt > 0 ? damp(A[n], T[n], n === 'cap' ? Math.max(k, 8) : n === 'flap' ? 3 : k, dt) : A[n];
        for (const n of ['L', 'R']) { const a = this.am[n], t = this.aT[n], f = dt > 0 ? 1 - Math.exp(-t.k * dt) : 0, e = S.arm[n]; a.tip.lerp(t.tip, f); a.dir.lerp(t.dir, f); if (a.dir.lengthSq() < 0.03) a.dir.z += 0.3; a.dir.normalize(); a.hn.lerp(t.hn, f); if (a.hn.lengthSq() < 0.03) a.hn.x += 0.3; e.tip.copy(a.tip); e.dir.copy(a.dir); e.hn.copy(a.hn); if (A.sink > 0) { const q = clamp(A.sink / 3, 0, 1); e.tip.y -= A.sink * 1.05; e.tip.x *= 1 - 0.5 * q; e.tip.z *= 1 - 0.6 * q; } }
        S.yaw = this.yaw; S.spin = this.spin; S.t = this.t; poseBody(J, S);
        const root = this.root, c = Math.cos(this.yaw), s = Math.sin(this.yaw), at = (n, p, y) => { const x = p.x - root.position.x, z = p.z - root.position.z; n.position.set(x * c - z * s, y, x * s + z * c); };
        for (const o of this.junk) { if (o.mode === 'held') { const h = this.ps.arm.L; this.wd(o.p, h.tip.x - h.dir.x * 0.3, h.tip.y - h.dir.y * 0.3, h.tip.z - h.dir.z * 0.3); } o.n.visible = o.mode !== 'off'; at(o.n, o.p, o.p.y); o.n.rotation.set(o.q.x, o.q.y - this.yaw, o.q.z); } for (const b of this.bursts) { b.n.visible = b.h > 0.005; at(b.n, b.p, b.h > 0.005 ? b.p.y - 3.1 * (1 - b.h) : GONE); b.n.rotation.y = b.ry - this.yaw; }
        const m = this.mound; J.mnd.visible = !!m.on; at(J.mnd, m, m.on ? -0.9 * (1 - Math.min(1, m.h)) : GONE); J.mnd.scale.set(0.8 + 0.3 * m.h, Math.max(0.2, m.h), 0.8 + 0.3 * m.h); J.mnd.rotation.y = -this.yaw;
        const g = this.netN; J.sig.position.set(lk.hot, lk.vein, clamp(A.cap, 0, 1)); J.sig2.position.set(g.x, g.h, g.z); J.sig3.position.set(g.yaw, g.w, this.rainK);
      }
      updateHits() { this.readLooks(); super.updateHits(); const torn = !this.J.p[TORN[0]].visible || this.phase >= 3; for (const p of this.parts) for (const h of p.hitW) if (h.pn && (!this.J.p[h.pn].visible || (h.f === 'open' && this.openN < 0.5 && !torn) || h.w.y < -h.r)) h.w.y = -60; }
      readLooks() {
        // one of a group wears the look of its place in it, here and on a guest's page alike, unless told otherwise
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && G.bosses.list && G.bosses.list.filter(Boolean).length > 1) { this._vI = this.mbI; this.variant = this.mbI % VARS.length; applyVariant(this.J, this.variant); this.light.color.setHex(this.J.v.hot); }
        const J = this.J, now = performance.now() / 1000, { x: hot, y: vein, z: cap } = J.sig.position, pu = 0.94 + 0.06 * Math.sin(now * (this.phase >= 3 ? 6 : 3)); this.openN = cap; const op = ease((cap - 0.25) / 0.6), top = J.p.crown.position.y, up = top > 2.4 ? 1 : 0; shine(J, hot, vein, op, pu, now);
        const q = J.p.hrt.position; J.shaft.visible = op * up > 0.02; J.shaft.position.set(lerp(q.x, J.p.hip.position.x, 0.5), (top - 0.5) / 2, lerp(q.z, J.p.hip.position.z, 0.5)); J.shaft.scale.set(1, Math.max(0.5, top - 0.5), 1); J.pool.visible = op > 0.02 && !(this.world && this.world.tiles); J.pool.position.set(q.x, 0.05, q.z); J.pool.scale.set(16, 1, 16); J.mote.visible = J.p.crown.visible && top > 1; J.mote.position.set(q.x, 0, q.z); J.haze.visible = op > 0.02; J.haze.scale.setScalar(4.6); drift(J, now, Math.max(1, top - 0.6), J.sig3.position.z, DRY + 0.3);
        const cam = G.camera; if (cam) { J.haze.parent.getWorldQuaternion(QA); J.haze.quaternion.copy(QA.invert()).multiply(cam.quaternion); } layNet(J, this.world);
        if (!this._off) { const L = this.light; J.p.hrt.getWorldPosition(L.pos); L.pos.y = Math.max(0.8, L.pos.y - 1.2); const a = this.root.rotation.y; L.pos.x += Math.sin(a) * 1.3; L.pos.z += Math.cos(a) * 1.3; L.intensity = hot * (0.25 + 4.2 * op) * pu / (G.LIGHT_K || 1); }
      }
      extraDispose() { const L = this.world && this.world.lightSources, i = L ? L.indexOf(this.light) : -1; this.light.intensity = 0; if (i >= 0) L.splice(i, 1); }
      // ---------------------------------------------------------------- the fall
      // (a guest's copy is posed by the host's snapshots and falls on its own from here: each thing taken from where its joint stands)
      adoptPose() {
        const J = this.J, p = J.p, s = this.ps; this.root.updateMatrixWorld(true); this.pos.set(this.root.position.x, 0, this.root.position.z); this.was.copy(this.pos); this.yaw = this.root.rotation.y; this._placed = 1; Object.assign(this.A, POSE, { drop: clamp(HIPY - p.hip.position.y, -0.5, 2), sx: p.hip.position.x, sz: p.hip.position.z, cap: J.sig.position.z }); this.look = { hot: J.sig.position.x, vein: J.sig.position.y };
        for (const n of NAMES) if (!p[n].visible) s.st[n].off = 2; this.plant(); for (const c of this.junk) c.mode = 'off'; for (const b of this.bursts) b.mode = 'off';
      }
      kill() {
        const own = !this._kPose; super.kill(); if (!own) this.adoptPose(); else this.endAct(true); this.state = 'dead'; this.ventT = 0; for (const c of this.junk) c.mode = 'off'; for (const b of this.bursts) b.mode = 'off'; Object.assign(this.T, POSE); this.moundW = 0; this.rainK = 0; this.netN.h = 0; this.ps.lob.fill(0); this.bellow(1.1); this.puff(1.2);
      }
      // it opens as wide as it ever did, all its light in it; then that goes out of it from the roots up, its lobes come away one after another, the
      // stalk folds down over its legs - and the heart, the last that burns, bursts
      updateDeath(dt) {
        const k = (this.deathT += dt), P = Pl(), T = this.T, lk = this.look; this.t += dt; this.kP = 6; const w = 1 - ease((k - 0.9) / 0.5), f = ease((k - 1.1) / 1.5), g = ease((k - 2.9) / 1.0); T.sink = 0; T.fold = 0; T.cap = lerp(0.35, 1.2, w); T.flap = 3 * w + 0.4; T.swell = 0.6 * w - 0.3 * f + 1.5 * g; T.drop = -0.3 * w + 1.55 * f; T.pitch = -0.1 * w + 1.0 * f; T.bend = 0.45 * f; T.roll = 0.22 * f + 0.02 * Math.sin(k * 40) * g; T.sz = -0.5 * f; T.tilt = 0.15 * f; this.spin = damp(this.spin, Math.round(this.spin / (PI * 2)) * PI * 2, 3, dt); lk.hot = damp(lk.hot, k < 1 ? 2.1 : 0.45 + 0.25 * Math.sin(k * 13) * (1 - g) + 2.2 * g, 7, dt); lk.vein = damp(lk.vein, k < 1 ? 1.4 : 0, 4, dt); this.limp(1);
        const n = Math.floor((k - 1.3) / 0.17); if (k > 1.3 && n !== this._dl && n < NL) { this._dl = n; const i = (n * 3) % NL; if (!this.ps.st['lo' + i].off) { this.throwOff(['lo' + i], 2.2, 1.2, 0.35); const q = this.nodeW('crown', V()); FX().smoke(q, 3, 1.6, SPORE, 0.3, 1.5); sfx('breakObj', q, 'wood'); } }
        if (k > 2.3 && !this._d1) { this._d1 = 1; const q = this.wd(V(), 0, 0.1, 2.6); this.thud(q, 2.5, 0.7); } this.flyOff(dt); this.feet(dt); this.updMound(dt); this.animate(dt); this.updateHitsDead(); if (Math.random() < dt * (5 + 26 * g)) FX().sparks(this.nodeW('hrt', V()), null, 3, this.J.v.hot, 3 + 5 * g); P.addShake(dt * 0.8 * g);
        if (k > 4.1) { const c = this.nodeW('hrt', V()); c.y = Math.max(0.8, c.y); FX().explosion(c.clone(), 7, this.J.v.hot, { decal: false }); FX().sparks(c.clone(), null, 60, this.J.v.hot, 12); FX().sparks(c.clone(), null, 30, this.J.v.sac, 6); VX().nova(this.pos.clone().setY(0), 15, 0.7, { style: 'shock', dome: false, ground: 0xb0d0b8 }); for (const nn of NAMES) { const j = this.J.p[nn]; if (!j.visible) continue; const p = j.getWorldPosition(V()); p.y = Math.max(0.5, p.y); FX().debris(p, this.J.M[nn.startsWith('lo') || nn === 'crown' ? 'cap' : nn === 'hip' || nn === 'stk' || nn === 'nck' ? 'stk' : 'rot'], 4, 0.34, 8); if (Math.random() < 0.7) FX().smoke(p, 3, 1.9, SPORE, 0.9, 2.2); } sfx('explosion', c.clone(), 1.8); sfx('breakObj', c.clone(), 'wood'); sfx('bell'); P.addShake(Math.max(0.3, 1 - this.playerDistH() * 0.02)); this._off = 1; this.dispose(); BS.active = null; BS.defeated(this); return true; }
        return false;
      }
      updateHitsDead() { this.readLooks(); this.root.updateMatrixWorld(true); }
    }
    const DRY = 4.4; // (how far out from it the rain keeps off: the cap's own reach)
    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn; onto: how high
    // a floor it gets to, ontoLow: its shock there: bosses.js; vent: how long it stays open after)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'slam', wind: 1.35, r: 3.2, ring: 11, dmg: D.slam, max: 9.5, w: 2.2, rec: 1.0, onto: 2.4, ontoLow: 1.6 },
      { k: 'swipe', wind: 1.3, r: 9.6, dmg: D.swipe, max: 9.6, w: 2.0, rec: 0.9, onto: 2.4 },
      { k: 'roots', wind: 0.9, r: 1.9, dmg: D.roots, min: 5, max: 34, w: 2.2, rec: 0.5, onto: 99 },
      { k: 'dig', wind: 0.9, r: 3.5, dmg: D.dig, min: 7, max: 30, w: 1.8, rec: 0.9, gap: 13, onto: 2.4 },
      { k: 'net', wind: 1.5, dmg: D.net, max: 18, w: 1.8, rec: 0.5, gap: 13, phase: 2, heavy: 1, onto: 2.0 },
      { k: 'breath', wind: 1.95, len: 13, half: 0.4, dmg: D.breath, max: 13, w: 2.2, rec: 1.5, gap: 6, onto: 3, vent: 1.5 },
      { k: 'puffs', wind: 0.95, r: 2.4, air: 1.35, dmg: D.puffs, min: 4, max: 34, w: 2.2, rec: 0.6, gap: 5, onto: 99, vent: 1.5 },
      { k: 'whirl', wind: 1.6, r: 4.75, dmg: D.whirl, min: 3, max: 14, w: 2.0, rec: 0.9, gap: 9, phase: 2, onto: 1.0, vent: 1.2 },
      { k: 'rain', wind: 1.2, r: 2.5, dmg: D.rain, max: 30, w: 2.4, rec: 0.3, gap: 24, phase: 3, heavy: 1, onto: 99, vent: 2.8 },
    ];
    BS.CLS[ID] = SporeMother;
    if (G.Blame && G.Blame.BOSS) G.Blame.BOSS[ID] = { slam: '傘打ち', swipe: '棚茸の薙ぎ払い', roots: '根の突き上げ', dig: '潜行', net: '菌糸の網', breath: '胞子吹き', puffs: '胞子玉', whirl: '傘回し', rain: '胞子の雨' };

    // ---------------------------------------------------------------- the hall: its cap stands in the floor there already, shut and dark
    const LG = G.LevelGen, lb = LG && LG.boss;
    if (lb && !lb._fbShroom) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try {
          const ids = Array.isArray(bossId) ? bossId : [bossId];
          if (w && w.group && ids.includes(ID) && w.arenaCenter && !w.final && !w.abyssIds) { // (not in extra's last hall of falling tiles: bossabyss.js)
            const n = ids.length, sp = SPREAD[n] || [0]; w.fbShroomProps = [];
            ids.forEach((id, i) => { if (id !== ID) return; const g = new THREE.Group(), J = buildBody(g); applyVariant(J, n > 1 ? i % VARS.length : 0); still(J, { asleep: 1, pos: V(w.arenaCenter.x + (sp[i] || 0), 0, w.arenaCenter.z - 8) }); shine(J, 0.14, 0.2, 0, 1, 1); J.shaft.visible = J.pool.visible = J.haze.visible = J.rain.visible = J.mote.visible = false; w.group.add(g); w.fbShroomProps.push(g); });
          }
        } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbShroom = true;
    }
  }
  G.FBossShroom = { NUM, VARS, POSE, geo, buildBody, applyVariant, poseBody, still, shine, drift, NAMES, LOBES, TORN, REST, HAND, FANG, FOOT, inNet, NETHALF, NETR };
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
