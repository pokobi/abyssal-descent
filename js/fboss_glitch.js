'use strict';
// The guardian of the broken world (glitch), 代役 (THE UNDERSTUDY): a giant nobody finished. One side of it is carved and smooth, the other still
// the rough blocks and the bare wire it was to be carved over; one leg is a statue's, one a prop of steel. Its arms and its heads are borrowed, and
// it changes them as it fights: on its back is a rack, and what it does not wear hangs there.
//  - An arm of stone (slams), an arm of bone (thrusts), a blade of iron (sweeps), a mould that throws blocks; a face of plaster (raises the floor
//    in squares), a beast's skull (flies off and bites along a line), a great lamp (a beam at the height of a head). Before a move it puts on what
//    the move wants: what it wears is what comes next. Nothing it wears can be broken off.
//  - While it changes, the heart in its chest lies open: enough harm to it then, and what it was fitting falls and it goes down on a knee. At two
//    thirds of its health the plates before the heart are gone, at one third the whole blocked-out half of its chest.
//  - Every piece is a node right under the root, set each frame (poseBody), so only places and turns go to the guests. How its heart and its lamp
//    burn, and the squares of the floor that rise, ride on the places of three hidden joints (sig, sig2, sig3), read back on both sides (readLooks).
(function () {
  const ID = 'fb_glitch', FIELD = 'glitch';
  const DEF = {
    id: ID, name: '代役', title: 'THE UNDERSTUDY', icon: '🗿', field: true,
    desc: '作りかけのまま立たされた巨像。ほかの守護者の腕と頭を借り、付け替えながら役目を演じる。本物が来る日は決まっていない。',
    mech: ['腕と頭は次に出す技に合わせて付け替わる', '付け替え中は胸の核が開く（+100%）', '付け替え中に核へ大ダメージで膝をつく', '鉄の刃と衝撃はジャンプで回避', '灯の光線はしゃがんで回避', '升目の突き上げは光っていない升へ', 'HP2/3で胸の板、HP1/3で胸の半分が外れる'],
  };
  if (G.BOSSES && !G.BOSSES.some((b) => b.id === ID)) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
  if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['chaos', 'earth'];
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {})[FIELD] = ID; } // (its field's guardian, every time: runplan.js R.fixedBoss)
  // ---- the numbers, in one place (base health and blows at the deep tier's measure: R.TIER_POW.ruin = 6500 / 30)
  const NUM = {
    hp: 6500,
    swap: [1.5, 1.35, 1.2],        // how long it takes to put on another arm or head, by form
    jolt: 0.05, joltGap: 16,       // this share of its health lost while the heart lies open so, and it goes down; not again for so long
    stun: 2.8,
    dmg: { slam: 44, ring: 18, swipe: 37, thrust: 34, cast: 30, gaze: 36, bite: 34, grid: 30, stomp: 40, all: 28, last: 42 },
    mul: { core: 2.0, bare: 1.5, arm: 0.75, leg: 0.8, stun: 1.2 },
    speed: 3.4, turn: 1.8, range: 9, radius: 2.5,
    cd: [1.45, 1.2, 1.0],
    p2: 2 / 3, p3: 1 / 3,
  };
  // ---- the three looks (a group of two or three in the extra wears them: setVariant): the blocks / the carved stone / the iron / the heart / the lamp
  const VARS = [
    { grid: [0.66, 0.68, 0.72], fine: [0.86, 0.82, 0.74], iron: [0.36, 0.36, 0.38], hot: 0x58e0d0, lamp: 0xffd890 },   // grey blocks, pale plaster, a blue-green heart
    { grid: [0.26, 0.36, 0.56], fine: [0.5, 0.57, 0.44], iron: [0.34, 0.3, 0.22], hot: 0xffa63c, lamp: 0xffc070 },   // drawing-blue blocks, stone gone green, an amber heart
    { grid: [0.3, 0.27, 0.28], fine: [0.36, 0.38, 0.4], iron: [0.32, 0.19, 0.13], hot: 0xff3c64, lamp: 0xff9a80 },    // charcoal blocks, dark slate, a red heart
  ];
  const COL = { phys: 0xff5030, duck: 0xffb020 };
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] }; // (where a group stands, multiboss.js)

  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const PI = Math.PI, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, k) => a + (b - a) * k;
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const HB = () => G.enemies._.HB;
  let SEEDN = 7; const rnd = (a, b) => { SEEDN = (SEEDN * 16807) % 2147483647; return a + (b - a) * SEEDN / 2147483647; };
  const h3 = (x, y, z) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1440662683)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  // ================================================================ surfaces it paints for itself, once: the squares it is laid out in, the plaster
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
    // (four squares by four to a repeat: every other one a shade darker, a fine line between them, a heavier one round the four, a small cross where
    // those meet; each scratched and smudged in its own way, as what has been handled for years)
    surface('grid', 256, 2.6, (u, v, o) => {
      const x = u * 4, y = v * 4, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, e = Math.min(a, 1 - a, b, 1 - b), id = h3(i, j, 5), g = vn2(u * 48, v * 48, 3, 48), s = vn2(u * 6, v * 6, 9, 6), f = vn2(u * 130, v * 130, 11, 130);
      const E = Math.min(u, 1 - u, v, 1 - v) * 4, big = E < 0.045 ? 1 : 0, line = e < 0.026 ? 1 : 0, cross = (Math.abs(a - 0.5) < 0.017 && Math.abs(b - 0.5) < 0.085) || (Math.abs(b - 0.5) < 0.017 && Math.abs(a - 0.5) < 0.085) ? 1 : 0;
      let k = ((i + j) % 2 ? 0.7 : 0.9) + (id - 0.5) * 0.09 + (g - 0.5) * 0.1 + (f - 0.5) * 0.06 - 0.2 * clamp(s * 1.8 - 0.9, 0, 1); const sc = Math.abs(vn2(u * 5 + id, v * 21, 17, 64) - 0.5) < 0.012 ? 0.16 : 0; k -= sc;
      const L = Math.max(big, line * 0.8, cross * 0.6); k = lerp(k, big ? 0.3 : 0.46, L); o[0] = k; o[1] = k; o[2] = k * 1.015; o[3] = (1 - L) * 0.8 + (g - 0.5) * 0.22 - sc + clamp(e * 9, 0, 1) * 0.5;
    });
    // (carved plaster: the tool's short strokes, laid in beds that turn; pits; a stain running down)
    surface('fine', 256, 2.2, (u, v, o) => {
      const s = vn2(u * 5, v * 5, 21, 5), t = (vn2(u * 3, v * 3, 23, 3) - 0.5) * 3, st = vn2(u * 9 + t * 0.3, v * 54 + t * 5, 25, 54), f = vn2(u * 110, v * 110, 27, 110), pit = vn2(u * 36, v * 36, 29, 36) > 0.83 ? 1 : 0, run = clamp(vn2(u * 16, v * 2, 31, 16) * 1.7 - 0.95, 0, 1), cr = Math.abs(vn2(u * 4 + s * 0.5, v * 4, 33, 4) - 0.5) < 0.006 ? 1 : 0;
      const k = 0.86 + (s - 0.5) * 0.14 + (st - 0.5) * 0.12 + (f - 0.5) * 0.07 - pit * 0.14 - run * 0.2 - cr * 0.3; o[0] = k; o[1] = k * (1 - run * 0.03); o[2] = k * (1 - run * 0.08); o[3] = st * 0.75 + f * 0.2 - pit * 0.6 - cr * 0.9;
    });
    TX.ok = true; return TX;
  }

  // ================================================================ the shapes (made once, kept): each piece { surface: geometry }, metres
  // An arm's pieces hang from their joint down -y, the outside of the bend +z. A head stands on its neck's collar, its face +z
  const L1 = 2.5, L2 = 2.3, HAND = { st: 1.35, bn: 2.3, ir: 3.5, mo: 1.6 }, TH = 1.85, SH = 1.8, ANK = 0.46, HIPY = 4.0, C = 0.42, CELL = 2.6;
  const ARMS = ['st', 'bn', 'ir', 'mo'], HEADS = ['ms', 'bs', 'ln'], SIDE = { st: 1, bn: 1, ir: -1, mo: -1 }; // (+x is its left)
  const PNT = [1, 1, 1], STEEL = [0.5, 0.5, 0.5], DARK = [0.22, 0.22, 0.225], RUST = [0.46, 0.3, 0.2], BRIGHT = [0.8, 0.81, 0.83], BLACK = [0.07, 0.07, 0.075], STONE = [0.5, 0.5, 0.47], BONE = [0.86, 0.8, 0.66], WOOD = [0.62, 0.48, 0.34];
  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const { paint, xf, cmerge, fbm, vn } = HB(), Gm = {}, X = G.GFX, S = X.S; SEEDN = 7;
    const kit = () => { const L = {}; return { add(k, g) { (L[k] || (L[k] = [])).push(g); return g; }, end() { const o = {}; for (const k in L) o[k] = cmerge(L[k]); return o; } }; };
    // a colour that is never even; dark where it looks down or lies deep (sh: how deep at a point, 0-1)
    const tone = (c, j, f, sh) => { const J = j ?? 0.3, F = f ?? 2, s = rnd(0, 50), k0 = 1 + rnd(-J, J) * 0.3; return (x, y, z, nx, ny, nz, o) => { let k = k0 * (1 - J * 0.5 + J * vn(x * F + s, y * F, z * F)) * (0.87 + 0.13 * ny); if (sh) k *= 1 - 0.75 * clamp(sh(x, y, z), 0, 1); o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; }; };
    const rb = (w, h, d, r) => X.makeCbox(w, h, d, r ?? Math.min(0.045, Math.min(w, h, d) * 0.3)), cyl = (a, b, h, n, open) => new THREE.CylinderGeometry(a, b, h, n || 12, 1, !!open), rod = (a, b, r, n, r2) => X.Geo.rod(a, b, r, n || 6, r2);
    const tube = (pts, r, n, m) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => V(...q))), n || 10, r, m || 6), RO = { x: [0, 0, PI / 2], y: [0, 0, 0], z: [PI / 2, 0, 0] };
    const P = (K, k, w, h, d, x, y, z, rot, c, r, uv) => K.add(k, paint(xf(rb(w, h, d, r), [x, y, z], rot), tone(c || PNT, 0.2), uv || (k === 'grd' ? 0.6 : 0.8)));
    const Cy = (K, k, r0, r1, h, x, y, z, ax, c, n) => K.add(k, paint(xf(cyl(r0, r1, h, n || 14), [x, y, z], RO[ax || 'y']), tone(c || STEEL), 1));
    const B = (K, x, y, z, ax, s) => K.add('stl', paint(xf(cyl(s || 0.05, s || 0.05, 0.06, 6), [x, y, z], RO[ax || 'z']), tone(STEEL, 0.5), 1));
    const bar = (K, a, b, r, c, k, n) => K.add(k || 'stl', paint(rod(a, b, r, n || 5), tone(c || DARK), 1));
    const plate = (pts, w, x0, bev) => { const sh = new THREE.Shape(pts.map((q) => new THREE.Vector2(-q[0], q[1]))), g = new THREE.ExtrudeGeometry(sh, bev ? { depth: w - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1, steps: 1 } : { depth: w, bevelEnabled: false }); g.translate(0, 0, bev || 0); g.rotateY(PI / 2); g.translate((x0 || 0) - w / 2, 0, 0); return g; };
    // a form carved from a field (cell: how fine)
    const carve = (K, k, fn, b0, b1, cell, col, uv) => { const q = S.meshG(fn, b0, b1, cell, true); let r; do r = q.next(); while (!r.done); const g = r.value; K.add(k, paint(g, col, uv || 0.5)); };
    // the same form roughed out in cubes of side c: the faces that show. One in nine stands out of the rest a little, one in nine is not there yet.
    // keep(i, j, k, x, y, z): whether that one belongs
    const vox = (K, fn, b0, b1, c, keep, o) => {
      o = o || {}; const n = [0, 1, 2].map((i) => Math.ceil((b1[i] - b0[i]) / c)), on = new Map(), at = (i, j, k) => i + j * 97 + k * 9409, Pp = [], Nn = [], Uu = [];
      for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) { const x = b0[0] + (i + 0.5) * c, y = b0[1] + (j + 0.5) * c, z = b0[2] + (k + 0.5) * c; if (fn(x, y, z) < (o.fat ?? 0.06) && (!keep || keep(i, j, k, x, y, z))) { const q = h3(i + 3, j + 5, k + 7); on.set(at(i, j, k), q < (o.gone ?? 0.06) ? 0 : q > 1 - (o.out ?? 0.12) ? 2 : 1); } }
      const D = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
        const s = on.get(at(i, j, k)); if (!s) continue; const x = b0[0] + (i + 0.5) * c, y = b0[1] + (j + 0.5) * c, z = b0[2] + (k + 0.5) * c, e = s === 2 ? c * 0.5 + c * (0.07 + 0.16 * h3(i, k, j)) : c * 0.5;
        for (const d of D) {
          const t = on.get(at(i + d[0], j + d[1], k + d[2])), cov = t && i + d[0] >= 0 && j + d[1] >= 0 && k + d[2] >= 0; if (cov && (s === 1 || t === 2)) continue;
          const u = d[0] ? [0, 0, 1] : [1, 0, 0], v = d[1] ? [0, 0, 1] : [0, 1, 0], h = s === 2 ? c * 0.49 : c * 0.5, p = (a, b) => [x + d[0] * e + u[0] * a * h + v[0] * b * h, y + d[1] * e + u[1] * a * h + v[1] * b * h, z + d[2] * e + u[2] * a * h + v[2] * b * h], A = p(-1, -1), Q = p(1, -1), R = p(1, 1), T = p(-1, 1);
          const cr = (u[1] * v[2] - u[2] * v[1]) * d[0] + (u[2] * v[0] - u[0] * v[2]) * d[1] + (u[0] * v[1] - u[1] * v[0]) * d[2], W = cr > 0 ? [A, Q, R, A, R, T] : [A, R, Q, A, T, R], k4 = 1 / (4 * c);
          for (const q of W) { Pp.push(...q); Nn.push(...d); Uu.push((d[0] ? q[2] - b0[2] : q[0] - b0[0]) * k4, (d[1] ? q[2] - b0[2] : q[1] - b0[1]) * k4); }
        }
      }
      if (!Pp.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Pp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Uu, 2));
      const sh = o.sh, s0 = rnd(0, 50); K.add('grd', paint(g, (x, y, z, nx, ny, nz, q) => { const a = h3(Math.floor((x - nx * 0.1 - b0[0]) / c), Math.floor((y - ny * 0.1 - b0[1]) / c), Math.floor((z - nz * 0.1 - b0[2]) / c)); let m = (0.86 + 0.2 * a) * (0.84 + 0.16 * ny) * (0.86 + 0.28 * vn(x * 1.4 + s0, y * 1.4, z * 1.4)); if (sh) m *= 1 - 0.7 * clamp(sh(x, y, z), 0, 1); q[0] = q[1] = q[2] = m; }));
    };
    // and drawn in wire only: the edges of the cubes that lie at its surface
    const wire = (K, fn, b0, b1, c, keep, r) => {
      const n = [0, 1, 2].map((i) => Math.ceil((b1[i] - b0[i]) / c)), on = (i, j, k) => { const x = b0[0] + (i + 0.5) * c, y = b0[1] + (j + 0.5) * c, z = b0[2] + (k + 0.5) * c; return fn(x, y, z) < 0.06 && (!keep || keep(i, j, k, x, y, z)); }, L = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      for (let k = 0; k <= n[2]; k++) for (let j = 0; j <= n[1]; j++) for (let i = 0; i <= n[0]; i++) for (let a = 0; a < 3; a++) {
        const d = L[a], u = L[(a + 1) % 3], v = L[(a + 2) % 3]; let m = 0; for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (on(i - u[0] * p - v[0] * q, j - u[1] * p - v[1] * q, k - u[2] * p - v[2] * q)) m++; if (m === 0 || m === 4) continue; if (m === 2 && h3(i, j + a * 9, k) < 0.5) continue;
        const A = [b0[0] + i * c, b0[1] + j * c, b0[2] + k * c], g = new THREE.BoxGeometry(d[0] ? c : r, d[1] ? c : r, d[2] ? c : r); g.translate(A[0] + d[0] * c / 2, A[1] + d[1] * c / 2, A[2] + d[2] * c / 2); K.add('wir', paint(g, tone([0.75, 0.78, 0.8], 0.3), 1));
      }
    };
    const step = (y, z, c, a) => Math.round((h3(Math.floor(y / c) + 40, Math.floor((z + 5) / c), 3) - 0.5) * 2 * a / c) * c; // (where the finished side ends: in steps)
    // a collar a borrowed piece is held by: a ring of steel, its clamps, the light between it and the body
    const collar = (K, r, y, ax) => { Cy(K, 'irn', r, r * 1.04, 0.26, 0, y, 0, ax || 'y', PNT, 20); K.add('hot', paint(xf(cyl(r * 0.93, r * 0.93, 0.34, 20), [0, y, 0], RO[ax || 'y']), (x, yy, z, a, b, c, o) => { o[0] = o[1] = o[2] = 0.8; }, 1)); for (let i = 0; i < 6; i++) { const a = i * PI / 3, x = Math.cos(a) * r * 1.03, z = Math.sin(a) * r * 1.03; P(K, 'stl', 0.15, 0.36, 0.13, x, y, z, [0, -a, 0], STEEL); B(K, x * 1.09, y + 0.08, z * 1.09, 'x', 0.04); } };

    // (and for an arm: a ball in the socket, the collar under it)
    const ball = (K, r) => { K.add('irn', paint(xf(new THREE.SphereGeometry(r, 20, 14), [0, 0, 0]), tone(PNT, 0.3), 1)); collar(K, r, -0.44); };

    // ---------------------------------------------------------------- the trunk (its origin the waist; 3.5 up to the neck)
    const trunk = (x, y, z) => { const ax = Math.abs(x); let d = S.ell(x, y, z, 0, 2.3, 0, 1.72, 1.22, 0.98); d = S.smin(d, S.ell(x, y, z, 0, 0.75, 0, 1.0, 1.25, 0.78), 0.5); d = S.smin(d, S.ell(ax, y, z, 0.78, 2.45, 0.62, 0.86, 0.62, 0.46), 0.18); d = S.smin(d, S.sph(ax, y, z, 1.72, 2.72, -0.02, 0.72), 0.3); d = S.smin(d, S.cone(x, y, z, 0, 3.0, 0.05, 0, 3.5, 0.2, 0.72, 0.5), 0.3); return d; };
    const hole = (x, y, z) => S.ell(x, y, z, 0, 1.75, 1.0, 0.74, 0.78, 0.95);
    const deep = (x, y, z) => clamp(-hole(x, y, z) * 3 + 0.35, 0, 1) * clamp((1.05 - z) * 2, 0, 1);
    { const K = kit(), top = (y) => 0.1 * Math.max(0, Math.sin((y - 0.05) * 7.2)); // (carved: the bands of its belly, a line down its middle, folds of cloth over the shoulder)
      const fine = (x, y, z) => { let d = trunk(x, y, z); if (y < 1.35) d += top(y) * 0.45 * clamp(z * 2, 0, 1); d += 0.05 * Math.exp(-(x * x) / 0.004) * clamp(z * 3, 0, 1); { const q = (x * 0.55 + y * 0.84 - 1.25) * 9; if (x < -0.1 && y > 1.5) d -= 0.045 * clamp(Math.sin(q), -0.3, 1); } d = S.smax(d, -hole(x, y, z), 0.05); return Math.max(d, x - 0.12 - step(y, z, C, 0.5), y - 3.5, -y - 0.35); };
      carve(K, 'pla', fine, [-2.6, -0.5, -1.25], [0.9, 3.7, 1.35], 0.094, tone(PNT, 0.28, 1.3, deep), 0.5);
      // inside, where nothing was made yet: dark, and three ribs of bent steel; the heart's own ring
      K.add('blk', paint(xf(new THREE.SphereGeometry(0.72, 14, 10), [0, 1.75, 0.28], null, [1.05, 1.1, 0.7]), tone(BLACK, 0.2), 1)); for (const y of [0.5, 2.55, 3.0]) K.add('stl', paint(xf(new THREE.TorusGeometry(y > 1 ? 1.15 : 0.72, 0.05, 6, 26), [0.1, y, 0], [PI / 2, 0, 0], [1, 0.62, 1]), tone(RUST), 1)); bar(K, [0, -0.4, -0.25], [0, 3.6, -0.15], 0.15, DARK, 'irn', 8);
      K.add('irn', paint(xf(new THREE.TorusGeometry(0.76, 0.085, 7, 26), [0, 1.75, 0.98]), tone(PNT, 0.3), 1)); for (let i = 0; i < 10; i++) { const a = i * 0.628; B(K, Math.cos(a) * 0.76, 1.75 + Math.sin(a) * 0.76, 1.07, 'z', 0.05); }
      // the wire of the other half (it shows where the blocks have not come, and all of it once they are gone)
      wire(K, trunk, [-0.21, -0.42, -1.26], [2.73, 3.78, 1.26], C, (i, j, k, x, y, z) => x > 0.2 && hole(x, y, z) > -0.1, 0.045);
      // the sockets of both arms and of the neck: what everything borrowed is fitted into
      for (const s of [-1, 1]) { K.add('irn', paint(xf(cyl(0.62, 0.7, 0.4, 20), [s * 1.98, 2.75, 0], RO.x), tone(PNT, 0.3), 1)); K.add('hot', paint(xf(cyl(0.5, 0.5, 0.44, 18), [s * 2.0, 2.75, 0], RO.x), (x, y, z, a, b, c, o) => { o[0] = o[1] = o[2] = 0.7; }, 1)); for (let i = 0; i < 8; i++) { const a = i * 0.785; B(K, s * 2.16, 2.75 + Math.cos(a) * 0.56, Math.sin(a) * 0.56, 'x', 0.06); } bar(K, [s * 1.9, 2.3, -0.2], [s * 0.3, 1.2, -0.4], 0.07, RUST); }
      Cy(K, 'irn', 0.56, 0.68, 0.34, 0, 3.5, 0.2, 'y', PNT, 20); K.add('hot', paint(xf(cyl(0.44, 0.44, 0.42, 18), [0, 3.52, 0.2]), (x, y, z, a, b, c, o) => { o[0] = o[1] = o[2] = 0.7; }, 1)); for (let i = 0; i < 8; i++) { const a = i * 0.785; B(K, Math.cos(a) * 0.6, 3.66, 0.2 + Math.sin(a) * 0.6, 'y', 0.05); }
      // the wrong thing laid on it here and there: a square of boards, one of cloth, one of tread plate, each at its own slant to the rest
      P(K, 'wod', 0.84, 0.84, 0.07, -0.86, 0.72, -0.84, [0.1, 0.42, 0], WOOD); P(K, 'wod', 0.84, 0.63, 0.07, -1.2, 2.5, -0.86, [-0.1, 0.55, 0], WOOD); P(K, 'plt', 0.63, 0.84, 0.06, -1.5, 1.72, 0.52, [0, -0.95, 0], STEEL);
      Gm.tor = K.end(); }
    // the blocked-out half of the chest (gone in its last form)
    { const K = kit(); vox(K, (x, y, z) => S.smax(trunk(x, y, z), -hole(x, y, z), 0.01), [-0.63, -0.42, -1.26], [2.73, 3.78, 1.26], C, (i, j, k, x, y, z) => x > 0.1 + step(y, z, C, 0.5) && !(y < 1.25 && x > 0.2) && !(z < -0.5 && y < 2.0), { gone: 0.05, sh: deep });
      P(K, 'wod', 0.82, 0.82, 0.06, 1.05, 2.73, 1.12, null, WOOD); P(K, 'plt', 0.4, 0.82, 0.06, 0.84, 1.45, 1.0, null, STEEL); Gm.blk = K.end(); }
    // the plates before the heart: four squares, the light in the joints between them (gone from its second form on)
    { const K = kit(); for (const [x, y, z, r] of [[-0.43, 2.18, 0, 0], [0.43, 2.18, 0.05, 0.03], [-0.43, 1.32, 0.04, -0.03], [0.43, 1.32, 0, 0]]) { P(K, 'grd', 0.82, 0.82, 0.1, x, y - 1.75, z, [0, 0, r], null, 0.03, 0.305 * 2); for (const [a, b] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) B(K, x + a, y - 1.75 + b, z + 0.06, 'z', 0.045); } P(K, 'stl', 1.9, 0.12, 0.09, 0, 0, -0.06, null, DARK); P(K, 'stl', 0.12, 1.9, 0.09, 0, 0, -0.06, null, DARK); Gm.lid = K.end(); }
    // the heart: cubes in one another, the small ones round it still looking for their place (its middle the origin)
    { const K = kit(), lit = (a) => (x, y, z, nx, ny, nz, o) => { o[0] = o[1] = o[2] = a * (0.6 + 0.7 * vn(x * 5, y * 5, z * 5)); }; K.add('hot', paint(xf(rb(0.56, 0.56, 0.56, 0.05), [0, 0, 0], [0.6, 0.78, 0]), lit(1.25), 1)); for (let i = 0; i < 12; i++) { const a = i * 2.4, h = -0.5 + i / 11, r = 0.55 * Math.sqrt(1 - h * h * 1.2), s = 0.1 + 0.1 * h3(i, 2, 3); K.add('hot', paint(xf(rb(s, s, s, 0.01), [Math.cos(a) * r, h * 0.95, Math.sin(a) * r], [a, h * 2, 0]), lit(0.9), 1)); }
      for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const t of [-1, 1]) { const q = 0.4, g = new THREE.BoxGeometry(a === 0 ? q * 2 : 0.04, a === 1 ? q * 2 : 0.04, a === 2 ? q * 2 : 0.04); g.translate(a === 0 ? 0 : s * q, a === 1 ? 0 : a === 0 ? s * q : t * q, a === 2 ? 0 : t * q); K.add('wir', paint(g, tone(DARK), 1)); } Gm.core = K.end(); }
    // ---------------------------------------------------------------- the hips (the origin between the hips' joints)
    { const K = kit(), f = (x, y, z) => S.box(x, y, z, 0, 0.08, 0, 1.22, 0.5, 0.66, 0.3); vox(K, f, [-1.26, -0.42, -0.84], [1.26, 0.84, 0.84], C, null, { gone: 0.07, out: 0.2 }); for (const s of [-1, 1]) { K.add('irn', paint(xf(new THREE.SphereGeometry(0.46, 16, 12), [s * 0.98, -0.12, 0]), tone(PNT, 0.3), 1)); Cy(K, 'stl', 0.2, 0.2, 0.3, s * 1.4, -0.12, 0, 'x', STEEL); } P(K, 'irn', 2.5, 0.2, 0.34, 0, 0.55, -0.1); Cy(K, 'irn', 0.5, 0.58, 0.3, 0, 0.66, 0, 'y', PNT, 20); K.add('hot', paint(xf(cyl(0.42, 0.42, 0.36, 18), [0, 0.68, 0]), (x, y, z, a, b, c, o) => { o[0] = o[1] = o[2] = 0.5; }, 1));
      // (a skirt's worth of carved cloth on the finished side)
      carve(K, 'pla', (x, y, z) => { const a = Math.atan2(z, x + 0.72), f = 0.06 * Math.sin(a * 9 + y * 0.8) * clamp(0.5 - y, 0, 1), w = 0.12 * clamp(0.3 - y, 0, 1.3), q = S.box(x, y, z, -0.72, -0.35, 0.02, 0.74 + w * 0.5, 0.95, 0.74 + w, 0.3) + f; return Math.max(q, x + 0.1, -S.box(x, y, z, -0.72, -0.75, 0.02, 0.58 + w * 0.5, 1.1, 0.58 + w, 0.25) - f, -y - 1.12 - 0.1 * Math.sin(a * 4)); }, [-1.75, -1.35, -1.1], [0.05, 0.75, 1.15], 0.105, tone(PNT, 0.25, 1.5, (x, y) => (0.1 - y) * 0.25), 0.5); Gm.pel = K.end(); }
    // ---------------------------------------------------------------- the legs: R (-x) the statue's, L (+x) the prop of steel
    { const K = kit(); const f = (x, y, z) => { let d = S.cone(x, y, z, 0, 0.05, 0, 0, -TH + 0.1, 0.05, 0.62, 0.42); d = S.smin(d, S.ell(x, y, z, 0, -0.75, 0.2, 0.44, 0.8, 0.42), 0.25); d = S.smin(d, S.sph(x, y, z, 0, -TH, 0.12, 0.42), 0.15); return d + 0.03 * Math.sin(Math.atan2(z, x) * 5 + y * 2) * clamp(1 + y, 0, 1); };
      carve(K, 'pla', (x, y, z) => Math.max(f(x, y, z), Math.min(x - 0.06, -1.0 - y)), [-0.85, -2.4, -0.75], [0.85, 0.75, 0.85], 0.08, tone(PNT, 0.25, 1.5), 0.5); vox(K, f, [-0.63, -2.31, -0.63], [0.63, 0.63, 0.84], C / 2, (i, j, k, x, y, z) => x > 0 && y < -1.0, { gone: 0.05, out: 0.16 }); Gm.thR = K.end(); }
    { const K = kit(); const f = (x, y, z) => { let d = S.cone(x, y, z, 0, 0, 0.06, 0, -SH, 0, 0.4, 0.27); d = S.smin(d, S.ell(x, y, z, 0, -0.62, -0.16, 0.34, 0.66, 0.34), 0.2); return S.smin(d, S.ell(x, y, z, 0, -0.1, 0.3, 0.26, 0.36, 0.22), 0.12); }; carve(K, 'pla', (x, y, z) => Math.max(f(x, y, z), -y - 1.5), [-0.6, -1.7, -0.7], [0.6, 0.5, 0.7], 0.07, tone(PNT, 0.25, 1.5), 0.5); vox(K, f, [-0.42, -2.1, -0.42], [0.42, -1.47, 0.42], C / 2, null, { gone: 0 }); Cy(K, 'irn', 0.36, 0.36, 0.14, 0, -1.48, 0, 'y', PNT, 18); Gm.shR = K.end(); }
    { const K = kit(); carve(K, 'pla', (x, y, z) => { let d = S.smin(S.box(x, y, z, 0, -0.26, 0.3, 0.42, 0.2, 0.78, 0.16), S.ell(x, y, z, 0, 0.0, -0.05, 0.36, 0.4, 0.45), 0.25); for (let i = 0; i < 4; i++) d = S.smin(d, S.ell(x, y, z, -0.31 + i * 0.205, -0.3, 1.08 - i * 0.05, 0.115, 0.13, 0.26), 0.035); return Math.max(d, -y - ANK + 0.005); }, [-0.6, -0.55, -0.7], [0.6, 0.5, 1.5], 0.06, tone(PNT, 0.25, 1.6, (x, y) => (-0.2 - y) * 1.2), 0.5); Gm.ftR = K.end(); }
    // (the prop: four angles braced together, boards bound to the front of it, a jack for a shin, a plate for a foot)
    const truss = (K, l, w0, w1, n) => { const q = (s, t, y) => { const w = lerp(w0, w1, -y / l); return [s * w, y, t * w]; }; for (const s of [-1, 1]) for (const t of [-1, 1]) bar(K, q(s, t, 0), q(s, t, -l), 0.065, RUST, 'irn', 4); for (let i = 0; i <= n; i++) { const y = -l * i / n, y1 = -l * (i + 1) / n; for (const [a, b, c, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) { bar(K, q(a, b, y), q(c, d, y), 0.04, STEEL); if (i < n) bar(K, i % 2 ? q(a, b, y) : q(c, d, y), i % 2 ? q(c, d, y1) : q(a, b, y1), 0.032, DARK); } } };
    { const K = kit(); truss(K, TH - 0.15, 0.4, 0.28, 3); for (let i = 0; i < 3; i++) P(K, 'wod', 0.2, 1.3 - i * 0.1, 0.06, -0.22 + i * 0.22, -0.85 + i * 0.04, 0.42 - i * 0.01, [-0.06, 0, rnd(-0.03, 0.03)], WOOD); for (const y of [-0.45, -1.25]) P(K, 'stl', 0.82, 0.09, 0.05, 0, y, 0.45, null, DARK); Cy(K, 'irn', 0.3, 0.3, 0.78, 0, -TH, 0.0, 'x', PNT, 18); Cy(K, 'stl', 0.13, 0.13, 0.92, 0, -TH, 0, 'x', BRIGHT); P(K, 'irn', 0.9, 0.16, 0.9, 0, -0.06, 0); Gm.thL = K.end(); }
    { const K = kit(); Cy(K, 'irn', 0.27, 0.3, 1.0, 0, -0.62, 0, 'y', PNT, 16); K.add('stl', paint(xf(cyl(0.17, 0.17, 1.0, 14), [0, -1.4, 0]), tone(BRIGHT, 0.15), 1)); Cy(K, 'stl', 0.33, 0.33, 0.12, 0, -1.12, 0, 'y', DARK, 18); for (const s of [-1, 1]) { bar(K, [s * 0.36, -0.1, -0.1], [s * 0.36, -1.7, 0.02], 0.05, RUST, 'irn', 4); P(K, 'irn', 0.1, 0.5, 0.4, s * 0.33, -0.12, 0); } vox(K, (x, y, z) => S.box(x, y, z, 0, -0.62, 0.25, 0.34, 0.5, 0.22, 0.05), [-0.42, -1.26, 0.0], [0.42, 0, 0.63], C / 2, null, { gone: 0.15, out: 0.2 }); Gm.shL = K.end(); }
    { const K = kit(); Cy(K, 'irn', 0.3, 0.44, 0.24, 0, -0.14, 0, 'y', PNT, 16); K.add('irn', paint(xf(rb(1.1, 0.14, 1.5, 0.03), [0, -ANK + 0.075, 0.18]), tone(PNT, 0.3), 1)); K.add('plt', paint(xf(rb(0.96, 0.03, 1.36), [0, -ANK + 0.155, 0.18]), tone(STEEL), 1)); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) B(K, s * 0.44, -ANK + 0.18, -0.42 + i * 0.4, 'y', 0.06); for (const s of [-1, 1]) K.add('irn', paint(plate([[-0.3, -0.3], [0.7, -0.3], [0.1, 0.02], [-0.15, 0.02]], 0.07, s * 0.26), tone(PNT, 0.3), 1)); Gm.ftL = K.end(); }

    // ---------------------------------------------------------------- the rack on its back (the trunk's frame): two poles, two rails, hooks, a chain
    { const K = kit(); for (const s of [-1, 1]) { bar(K, [s * 0.85, 0.2, -1.15], [s * 0.85, 5.25, -1.62], 0.085, PNT, 'irn', 8); bar(K, [s * 0.85, 2.6, -1.35], [s * 0.6, 2.4, -0.6], 0.07, RUST, 'irn', 6); bar(K, [s * 0.85, 0.9, -1.2], [s * 0.5, 0.9, -0.5], 0.07, RUST, 'irn', 6); bar(K, [s * 0.85, 3.0, -1.4], [s * 2.35, 4.05, -1.62], 0.05, DARK); for (const y of [4.1, 5.05]) { Cy(K, 'stl', 0.14, 0.14, 0.24, s * 0.85, y, -1.56 - (y - 4.1) * 0.06, 'x', DARK); } }
      bar(K, [-2.75, 4.15, -1.58], [2.75, 4.15, -1.58], 0.085, PNT, 'irn', 8); bar(K, [-1.6, 5.1, -1.66], [1.6, 5.1, -1.66], 0.075, PNT, 'irn', 8); P(K, 'wod', 1.5, 0.3, 0.07, 0, 3.3, -1.5, [0.1, 0, 0.02], WOOD); P(K, 'wod', 1.5, 0.3, 0.07, 0, 1.6, -1.34, [0.1, 0, -0.03], WOOD);
      for (const s of [-1, 1]) { K.add('stl', paint(xf(new THREE.TorusGeometry(0.2, 0.05, 6, 14, 4.4), [s * 2.55, 3.96, -1.6], [0, PI / 2, 0]), tone(STEEL), 1)); for (const x of [1.2, 1.5]) K.add('stl', paint(tube([[s * x, 5.1, -1.66], [s * x, 5.0, -1.45], [s * x, 4.78, -1.4], [s * x, 4.72, -1.55]], 0.045, 8, 5), tone(STEEL), 1)); for (let i = 0; i < 9; i++) { const u = i / 8, g = new THREE.TorusGeometry(0.075, 0.022, 5, 8); g.scale(0.7, 1, 1); K.add('stl', paint(xf(g, [s * (0.9 + u * 1.5), 4.05 - Math.sin(u * PI) * 0.45, -1.6], [0, i % 2 ? PI / 2 : 0, s * (u - 0.5) * 2]), tone(RUST), 1)); } } Gm.rack = K.end(); }

    // ---------------------------------------------------------------- the arm of stone
    const rocky = (x, y, z, s) => 0.07 * (fbm(x * 2.2 + s, y * 2.2, z * 2.2) - 0.5) * 2, facets = (s, r, k) => { const L = []; for (let i = 0; i < 9; i++) { const a = i * 2.4 + s, e = (h3(i, s, 1) - 0.5) * 1.1, c = Math.cos(e); L.push(Math.cos(a) * c, Math.sin(e), Math.sin(a) * c, r * (0.86 + 0.22 * h3(i, s, 2))); } return (x, y, z) => { let d = -9; for (let i = 0; i < 36; i += 4) { const q = x * L[i] + (y + k) * L[i + 1] + z * L[i + 2] - L[i + 3]; if (q > d) d = q; } return d; }; }, fc1 = facets(3, 0.5, 1.2), fc2 = facets(7, 0.62, 1.1);
    const crack = (x, y, z, s) => 0.05 * clamp(1 - Math.abs(vn(x * 1.6 + s, y * 1.6, z * 1.6) - 0.5) * 26, 0, 1), dirt = (x, y, z) => clamp((fbm(x * 1.7, y * 1.7 + 4, z * 1.7) - 0.5) * 2, 0, 0.5);
    { const K = kit(); carve(K, 'stn', (x, y, z) => Math.max(fc1(x, y, z), S.cone(x, y, z, 0, -0.35, 0, 0, -2.0, 0, 0.66, 0.5)) + rocky(x, y, z, 2) + crack(x, y, z, 1), [-0.8, -2.65, -0.8], [0.8, 0.45, 0.8], 0.085, tone(STONE, 0.35, 1.4, dirt), 0.55); ball(K, 0.52); P(K, 'irn', 1.12, 0.14, 1.12, 0, -1.95, 0, [0, 0.3, 0]); Gm.stU = K.end(); }
    { const K = kit(), f = (x, y, z) => Math.max(fc2(x, y, z), S.cone(x, y, z, 0, -0.1, 0, 0, -2.1, 0, 0.55, 0.78)) + rocky(x, y, z, 5); carve(K, 'stn', (x, y, z) => Math.max(f(x, y, z) + crack(x, y, z, 7), Math.min(x - 0.1, y + 1.2)), [-0.95, -2.4, -0.95], [0.95, 0.45, 0.95], 0.09, tone(STONE, 0.35, 1.4, dirt), 0.55); vox(K, f, [-0.84, -1.26, -0.84], [0.84, 0.42, 0.84], C / 2, (i, j, k, x) => x > 0.0, { gone: 0.06, out: 0.16 }); Cy(K, 'irn', 0.66, 0.7, 0.18, 0, -2.12, 0, 'y', PNT, 20); for (let i = 0; i < 8; i++) B(K, Math.cos(i * 0.785) * 0.7, -2.12, Math.sin(i * 0.785) * 0.7, 'x', 0.06); Gm.stF = K.end(); }
    { const K = kit(), F = [-0.52, -0.18, 0.16, 0.48]; carve(K, 'stn', (x, y, z) => { let d = S.box(x, y, z, 0, -0.5, 0.04, 0.72, 0.5, 0.5, 0.16); F.forEach((q, i) => { const r = 0.2 - (i === 3 ? 0.03 : 0), l = i === 1 || i === 2 ? 0.05 : 0; d = S.smin(d, S.box(x, y, z, q, -1.06 - l, 0.18, r * 0.92, 0.32, 0.26, 0.11), 0.05); d = S.smin(d, S.box(x, y, z, q, -1.14 - l, -0.24, r * 0.9, 0.2, 0.3, 0.11), 0.04); d = S.smin(d, S.box(x, y, z, q, -0.86, -0.5, r * 0.88, 0.22, 0.12, 0.08), 0.05); }); d = S.smin(d, S.cone(x, y, z, -0.74, -0.35, -0.1, -0.56, -0.95, -0.56, 0.24, 0.2), 0.08); d = S.smin(d, S.cone(x, y, z, -0.56, -0.95, -0.56, -0.05, -1.08, -0.66, 0.2, 0.17), 0.05); return d + rocky(x, y, z, 9) * 0.5 + crack(x, y, z, 4); }, [-1.15, -1.6, -1.0], [0.95, 0.2, 0.75], 0.066, tone(STONE, 0.35, 1.8, (x, y, z) => dirt(x, y, z) * 0.7 + (z < -0.3 ? 0.2 : 0)), 0.7); for (let i = 0; i < 4; i++) P(K, 'irn', 0.3, 0.2, 0.16, F[i], -1.2, 0.47, [0.15, 0, 0]); Gm.stH = K.end(); }
    // ---------------------------------------------------------------- the arm of bone: long, bound with wire, three claws held together to a point
    const bcol = (sh) => { const s = rnd(0, 40); return (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 2.5 + s, y * 2.5, z * 2.5), d = clamp(n * 2 - 1, 0, 0.5) + clamp(-ny, 0, 1) * 0.16 + (sh ? sh(x, y, z) : 0); o[0] = BONE[0] * (1 - d) * (0.9 + 0.2 * n); o[1] = BONE[1] * (1 - d * 1.06) * (0.9 + 0.2 * n); o[2] = BONE[2] * (1 - d * 1.15) * (0.9 + 0.2 * n); }; };
    const wraps = (K, y, r, n) => { for (let i = 0; i < n; i++) K.add('blk', paint(xf(new THREE.TorusGeometry(r, 0.032, 5, 14), [0, y - i * 0.065, 0], [PI / 2 + rnd(-0.16, 0.16), rnd(-0.12, 0.12), 0]), tone([0.24, 0.18, 0.13], 0.4), 1)); };
    { const K = kit(); carve(K, 'bon', (x, y, z) => { let d = S.cone(x, y, z, 0, -0.3, 0, 0.03, -L1 + 0.3, 0.04, 0.23, 0.2); d = S.smin(d, S.ell(x, y, z, 0.06, -0.22, 0, 0.44, 0.34, 0.4), 0.25); for (const s of [-1, 1]) d = S.smin(d, S.ell(x, y, z, s * 0.2, -L1 + 0.12, 0, 0.24, 0.26, 0.3), 0.16); return d - 0.03 * Math.sin(y * 3 + Math.atan2(z, x)) + 0.03 * vn(x * 5, y * 5, z * 5); }, [-0.65, -2.8, -0.6], [0.65, 0.3, 0.6], 0.07, bcol(), 0.9); ball(K, 0.46); wraps(K, -0.72, 0.28, 5); wraps(K, -1.85, 0.26, 4); Gm.bnU = K.end(); }
    { const K = kit(); carve(K, 'bon', (x, y, z) => { let d = 9; for (const [s, r] of [[-1, 0.13], [1, 0.16]]) { const bow = 0.14 * Math.sin(clamp(-y / 2.1, 0, 1) * PI) * s; d = Math.min(d, S.cone(x - bow, y, z, s * 0.15, -0.1, 0, s * 0.13, -L2 + 0.1, 0, r, r * 0.95)); d = S.smin(d, S.ell(x, y, z, s * 0.15, -0.02, 0, 0.24, 0.26, 0.28), 0.12); d = S.smin(d, S.ell(x, y, z, s * 0.14, -L2 + 0.05, 0, 0.2, 0.2, 0.24), 0.12); } d = S.smin(d, S.cone(x, y, z, 0, 0.1, 0.1, 0, 0.5, 0.34, 0.2, 0.07), 0.14); return d + 0.025 * vn(x * 6, y * 6, z * 6); }, [-0.6, -2.6, -0.42], [0.6, 0.65, 0.55], 0.065, bcol(), 0.9); wraps(K, -0.5, 0.36, 4); wraps(K, -1.75, 0.34, 5); P(K, 'wod', 0.14, 1.5, 0.1, 0.0, -1.15, 0.22, [0, 0, 0.05], WOOD); Gm.bnF = K.end(); }
    { const K = kit(), claw = (x0, z0, l, b, A = [[x0 * 0.7, -0.2, z0 * 0.7], [x0, -0.85, z0 * 1.2 + b], [x0 * 0.72, -1.5, z0 + b * 0.8], [x0 * 0.2, -l, z0 * 0.2]]) => (x, y, z) => { let d = 9; for (let i = 0; i < 3; i++) d = S.smin(d, S.cone(x, y, z, ...A[i], ...A[i + 1], [0.15, 0.13, 0.11][i], [0.12, 0.1, 0.015][i]), 0.03); for (let i = 1; i < 3; i++) d = S.smin(d, S.sph(x, y, z, ...A[i], 0.17 - i * 0.015), 0.05); return d; }, c1 = claw(-0.24, 0.1, 2.3, 0.1), c2 = claw(0.0, -0.22, 2.2, -0.08); carve(K, 'bon', (x, y, z) => { let d = Math.min(c1(x, y, z), c2(x, y, z)); d = S.smin(d, S.ell(x, y, z, 0, -0.12, 0, 0.36, 0.26, 0.28), 0.12); return d + 0.02 * vn(x * 7, y * 7, z * 7); }, [-0.6, -2.4, -0.6], [0.45, 0.25, 0.55], 0.055, bcol((x, y) => clamp(-y - 1.5, 0, 0.8) * 0.5), 0.9); vox(K, claw(0.25, 0.1, 2.2, 0.1), [0.0, -2.31, -0.21], [0.63, -0.21, 0.63], C / 4, null, { gone: 0, out: 0.1, fat: 0.03 }); wraps(K, -0.28, 0.33, 3); Gm.bnH = K.end(); }
    // ---------------------------------------------------------------- the arm of iron and its blade
    { const K = kit(); P(K, 'irn', 0.62, 2.1, 0.66, 0, -1.3, 0, null, null, 0.06); for (const s of [-1, 1]) { P(K, 'irn', 0.08, 1.7, 0.4, s * 0.34, -1.3, 0, null, [0.75, 0.75, 0.75]); for (let i = 0; i < 5; i++) for (const q of [-0.24, 0.24]) B(K, s * 0.33, -0.45 - i * 0.42, q, 'x', 0.05); Cy(K, 'stl', 0.3, 0.3, 0.14, s * 0.36, -L1, 0, 'x', DARK, 18); } for (const y of [-0.5, -2.05]) P(K, 'stl', 0.74, 0.16, 0.78, 0, y, 0, null, DARK); ball(K, 0.5); K.add('irn', paint(plate([[0.3, 0.1], [0.3, -1.2], [0.62, -0.9], [0.7, 0.05]], 0.5, 0, 0.03), tone(PNT, 0.3), 1)); K.add('stl', paint(xf(cyl(0.12, 0.12, 1.1, 12), [0, -1.9, 0.45], [0.12, 0, 0]), tone(BRIGHT, 0.2), 1)); Gm.irU = K.end(); }
    { const K = kit(); Cy(K, 'irn', 0.4, 0.46, 1.9, 0, -1.1, 0, 'y', PNT, 8); Cy(K, 'stl', 0.26, 0.26, 0.6, 0, 0, 0, 'x', DARK, 18); for (const y of [-0.45, -1.15, -1.9]) { Cy(K, 'stl', 0.51, 0.51, 0.15, 0, y, 0, 'y', DARK, 16); for (let i = 0; i < 8; i++) B(K, Math.cos(i * 0.785) * 0.51, y, Math.sin(i * 0.785) * 0.51, 'x', 0.045); } K.add('irn', paint(plate([[0.35, -0.2], [0.35, -1.9], [0.72, -1.5], [0.72, -0.5]], 0.16, 0, 0.02), tone(PNT, 0.3), 1)); for (const s of [-1, 1]) bar(K, [s * 0.5, -0.2, 0.1], [s * 0.5, -2.1, 0.1], 0.05, BRIGHT); Gm.irF = K.end(); }
    { const K = kit(), E = HAND.ir; // (its edge looks -z: the way it is drawn through the air)
      K.add('irn', paint(plate([[0.34, -0.1], [-0.3, -0.1], [-0.52, -0.6], [-0.42, -E + 0.75], [0.16, -E + 0.02], [0.4, -E + 0.55], [0.36, -1.2]], 0.15, 0, 0.02), tone([0.8, 0.8, 0.82], 0.35, 1.5), 0.7)); K.add('stl', paint(plate([[-0.46, -0.62], [-0.76, -0.72], [-0.68, -E + 0.72], [0.13, -E - 0.02], [-0.38, -E + 0.74]], 0.06, 0), tone(BRIGHT, 0.3, 4), 1)); for (let i = 0; i < 9; i++) P(K, 'irn', 0.13, 0.17, 0.2, 0, -0.65 - i * 0.27, 0.42, [0.78, 0, 0]); for (const s of [-1, 1]) { P(K, 'stl', 0.07, 0.9, 0.5, s * 0.1, -0.45, 0.02, null, DARK); for (let i = 0; i < 3; i++) B(K, s * 0.15, -0.2 - i * 0.26, 0.02, 'x', 0.07); P(K, 'grd', 0.04, 0.63, 0.63, s * 0.085, -1.75, 0.0, null, null, 0.01, 1.19); } for (const y of [-1.3, -2.3, -2.75]) for (const s of [-1, 1]) B(K, s * 0.08, y, 0.2, 'x', 0.045); Cy(K, 'irn', 0.34, 0.42, 0.28, 0, -0.06, 0, 'y', PNT, 16); Gm.irH = K.end(); }
    // ---------------------------------------------------------------- the mould: a box of boards hooped with iron, what it throws showing in its mouth
    const beams = (K, l, w) => { for (const s of [-1, 1]) for (const t of [-1, 1]) P(K, 'wod', w, l, w, s * w * 0.56, -l / 2 - 0.1, t * w * 0.56, [rnd(-0.01, 0.01), 0, rnd(-0.01, 0.01)], WOOD); for (let i = 0; i < 3; i++) { const y = -0.45 - i * (l - 0.6) / 2; P(K, 'stl', w * 2.35, 0.13, w * 2.35, 0, y, 0, null, DARK); for (const s of [-1, 1]) for (const t of [-1, 1]) B(K, s * w * 1.18, y, t * w * 0.6, 'x', 0.05); } };
    { const K = kit(); beams(K, 2.2, 0.3); ball(K, 0.5); for (const s of [-1, 1]) Cy(K, 'irn', 0.28, 0.28, 0.14, s * 0.36, -L1, 0, 'x', PNT, 16); P(K, 'irn', 0.66, 0.4, 0.5, 0, -2.35, 0); Gm.moU = K.end(); }
    { const K = kit(); beams(K, 2.05, 0.26); Cy(K, 'irn', 0.24, 0.24, 0.58, 0, 0, 0, 'x', PNT, 16); bar(K, [0.38, -0.2, 0.2], [0.44, -2.2, 0.35], 0.06, BRIGHT); bar(K, [-0.38, -0.2, 0.2], [-0.44, -2.2, 0.35], 0.06, BRIGHT); Gm.moF = K.end(); }
    { const K = kit(), w = 0.66; for (let a = 0; a < 4; a++) for (let i = 0; i < 4; i++) { const q = -w + 0.17 + i * 0.33, g = rb(0.31, 1.62, 0.1); K.add('wod', paint(xf(xf(g, [q, -0.85, w]), [0, 0, 0], [0, a * PI / 2, 0]), tone(WOOD, 0.35), 0.8)); } for (const y of [-0.25, -0.9, -1.56]) for (let a = 0; a < 4; a++) { K.add('irn', paint(xf(xf(rb(w * 2 + 0.26, 0.15, 0.07), [0, y, w + 0.08]), [0, 0, 0], [0, a * PI / 2, 0]), tone(PNT, 0.3), 1)); for (const s of [-0.5, 0, 0.5]) K.add('stl', paint(xf(xf(cyl(0.05, 0.05, 0.06, 6), [s, y, w + 0.13], RO.z), [0, 0, 0], [0, a * PI / 2, 0]), tone(STEEL), 1)); } P(K, 'irn', w * 2, 0.16, w * 2, 0, -0.06, 0); K.add('blk', paint(xf(new THREE.BoxGeometry(w * 1.86, 0.04, w * 1.86), [0, -0.9, 0]), tone(BLACK), 1)); vox(K, (x, y, z) => S.box(x, y, z, 0, -1.1, 0, 0.5, 0.3, 0.5, 0.05), [-0.63, -1.47, -0.63], [0.63, -0.63, 0.63], C, null, { gone: 0.2, out: 0.3 }); Cy(K, 'stl', 0.2, 0.2, 0.34, 0.0, 0.1, 0, 'y', STEEL); Gm.moH = K.end(); }
    // (what draws out between an arm's pieces when they come apart to reach: a square core, its light; 1 long)
    { const K = kit(); K.add('irn', paint(xf(new THREE.BoxGeometry(0.2, 1, 0.2), [0, -0.5, 0]), tone(PNT, 0.3), 1)); for (const s of [-1, 1]) for (const t of [-1, 1]) K.add('hot', paint(xf(new THREE.BoxGeometry(0.045, 1, 0.045), [s * 0.12, -0.5, t * 0.12]), (x, y, z, a, b, c, o) => { o[0] = o[1] = o[2] = 0.9; }, 1)); Gm.rod = K.end(); }

    // ---------------------------------------------------------------- the face of plaster, one quarter of it still in blocks
    { const K = kit(), f = (x, y, z) => {
        const ax = Math.abs(x); let d = S.ell(x, y, z, 0, 1.12, -0.1, 0.74, 0.92, 0.8); d = S.smin(d, S.ell(x, y, z, 0, 0.7, 0.2, 0.52, 0.66, 0.56), 0.2); d = S.smin(d, S.cone(x, y, z, 0, 0.0, -0.08, 0, 0.5, -0.05, 0.4, 0.42), 0.15);
        d = S.smin(d, S.cone(ax, y, z, 0.1, 1.24, 0.66, 0.44, 1.2, 0.5, 0.1, 0.08), 0.1); d = S.cut(d, S.ell(ax, y, z, 0.29, 1.03, 0.72, 0.185, 0.095, 0.24), 0.05); d = S.smin(d, S.cone(x, y, z, 0, 1.16, 0.66, 0, 0.78, 0.86, 0.06, 0.1), 0.06); d = S.smin(d, S.ell(ax, y, z, 0.08, 0.77, 0.79, 0.07, 0.05, 0.07), 0.03);
        d = S.smin(d, S.ell(ax, y, z, 0.4, 0.82, 0.42, 0.2, 0.16, 0.18), 0.12); d = S.smin(d, S.ell(x, y, z, 0, 0.56, 0.72, 0.2, 0.05, 0.1), 0.03); d = S.smin(d, S.ell(x, y, z, 0, 0.47, 0.71, 0.16, 0.05, 0.1), 0.02); d = S.cut(d, S.ell(x, y, z, 0, 0.515, 0.84, 0.19, 0.014, 0.1), 0.012); d = S.smin(d, S.ell(x, y, z, 0, 0.27, 0.58, 0.2, 0.13, 0.17), 0.1);
        d = S.smin(d, S.ell(ax, y, z, 0.74, 0.98, -0.06, 0.07, 0.2, 0.13), 0.04); return d; }, q = (x, y, z) => x > 0.06 + step(y, z, C / 2, 0.16) && y > 1.02 + step(x, z, C / 2, 0.12);
      carve(K, 'pla', (x, y, z) => { let d = f(x, y, z); if (y > 1.45) d -= 0.03 * Math.sin(Math.atan2(x, z + 0.1) * 16 + y * 3); return q(x, y, z) ? Math.max(d, 0.05) : d; }, [-0.95, -0.2, -1.0], [0.95, 2.15, 1.05], 0.056, tone(PNT, 0.22, 2, (x, y, z) => { const a = Math.abs(x); return clamp(1.15 - Math.hypot((a - 0.29) / 0.2, (y - 1.03) / 0.11), 0, 1) * (z > 0.4 ? 1.2 : 0); }), 0.7);
      vox(K, f, [-0.21, 0.84, -1.05], [0.84, 2.1, 1.05], C / 2, (i, j, k, x, y, z) => q(x, y, z), { gone: 0.06, out: 0.16, fat: 0.04 }); collar(K, 0.46, 0.02); for (const s of [-1, 1]) K.add('hot', paint(xf(new THREE.SphereGeometry(0.06, 8, 6), [s * 0.29, 1.02, 0.5]), (x, y, z, a, b, c, o) => { o[0] = o[1] = o[2] = 1.2; }, 1)); K.add('stl', paint(xf(new THREE.TorusGeometry(0.16, 0.035, 5, 12), [0, 2.1, -0.1], [0, PI / 2, 0]), tone(RUST), 1)); Gm.msK = K.end(); }
    // ---------------------------------------------------------------- the skull of a beast, one of its horns only in wire; its jaw apart (the origin its hinge)
    { const K = kit(); carve(K, 'bon', (x, y, z) => {
        const ax = Math.abs(x); let d = S.ell(x, y, z, 0, 0.95, -0.28, 0.58, 0.52, 0.66); d = S.smin(d, S.cone(x, y, z, 0, 0.84, 0.15, 0, 0.6, 1.5, 0.44, 0.24), 0.2); d = S.smin(d, S.cone(ax, y, z, 0.3, 1.16, 0.3, 0.52, 1.14, -0.12, 0.1, 0.12), 0.12); d = S.cut(d, S.ell(ax, y, z, 0.44, 0.94, 0.3, 0.2, 0.19, 0.26), 0.05); d = S.smin(d, S.cone(ax, y, z, 0.42, 0.68, 0.42, 0.62, 0.66, -0.25, 0.09, 0.11), 0.06);
        d = S.cut(d, S.ell(ax, y, z, 0.11, 0.72, 1.64, 0.085, 0.13, 0.28), 0.04); d = S.cut(d, S.ell(x, y, z, 0, 0.36, 0.7, 0.24, 0.16, 0.9), 0.05); d = S.smin(d, S.cone(x, y, z, 0, 1.36, 0.1, 0, 1.3, -0.72, 0.07, 0.13), 0.1); d = S.smin(d, S.cone(x, y, z, 0, 0.1, -0.1, 0, 0.7, -0.3, 0.34, 0.4), 0.15);
        for (let i = 0; i < 6; i++) { const zz = 0.45 + i * 0.2, w = 0.33 - i * 0.022, l = i === 4 ? 0.4 : 0.2 + 0.03 * (i % 2); d = S.smin(d, S.cone(ax, y, z, w, 0.5 - i * 0.012, zz, w - 0.02, 0.5 - l, zz + 0.05, 0.06, 0.012), 0.025); } return d + 0.03 * (vn(x * 5, y * 5, z * 5) - 0.5); }, [-0.85, -0.1, -1.05], [0.85, 1.6, 1.95], 0.061, bcol((x, y, z) => clamp(1.2 - Math.hypot((Math.abs(x) - 0.44) / 0.2, (y - 0.94) / 0.2, (z - 0.3) / 0.25), 0, 0.6)), 0.9);
      const horn = (s, A = [[s * 0.42, 1.28, -0.3], [s * 0.98, 1.55, -0.52], [s * 1.28, 1.98, -0.3], [s * 1.2, 2.42, 0.1]]) => (x, y, z) => { let d = 9; for (let i = 0; i < 3; i++) d = S.smin(d, S.cone(x, y, z, ...A[i], ...A[i + 1], [0.2, 0.15, 0.1][i], [0.15, 0.1, 0.015][i]), 0.06); return d; }; const hn = horn(-1);
      carve(K, 'bon', (x, y, z) => hn(x, y, z) + 0.02 * Math.sin((x * 1.2 - y) * 26), [-1.5, 1.0, -0.85], [-0.2, 2.55, 0.3], 0.055, (() => { const c = bcol(); return (x, y, z, a, b, e, o) => { c(x, y, z, a, b, e, o); const k = lerp(0.62, 0.3, clamp(y - 1.4, 0, 1)); o[0] *= k; o[1] *= k * 0.95; o[2] *= k * 0.9; }; })(), 0.9); wire(K, horn(1), [0.21, 1.05, -0.84], [1.47, 2.52, 0.42], C / 2, null, 0.026); vox(K, horn(1), [0.21, 1.05, -0.84], [1.47, 2.52, 0.42], C / 2, (i, j, k, x) => x < 0.85, { gone: 0, out: 0.1 }); for (const s of [-1, 1]) K.add('hot', paint(xf(new THREE.SphereGeometry(0.085, 10, 8), [s * 0.4, 0.94, 0.26]), (x, y, z, a, b, c, o) => { o[0] = o[1] = o[2] = 1.3; }, 1)); collar(K, 0.46, 0.02); wraps(K, 0.34, 0.42, 3); Gm.bsK = K.end(); }
    { const K = kit(); carve(K, 'bon', (x, y, z) => { const ax = Math.abs(x); let d = S.cone(ax, y, z, 0.42, 0, 0, 0.24, -0.2, 0.9, 0.11, 0.1); d = S.smin(d, S.cone(ax, y, z, 0.24, -0.2, 0.9, 0.03, -0.16, 1.5, 0.11, 0.13), 0.08); d = S.smin(d, S.cone(ax, y, z, 0.42, 0, 0, 0.44, 0.2, -0.06, 0.11, 0.07), 0.06); for (let i = 0; i < 6; i++) { const zz = 0.4 + i * 0.2, w = lerp(0.35, 0.12, i / 5), l = i === 5 ? 0.36 : 0.18; d = S.smin(d, S.cone(ax, y, z, w, -0.08, zz, w, -0.08 + l, zz + 0.05, 0.055, 0.012), 0.025); } return d; }, [-0.65, -0.45, -0.3], [0.65, 0.4, 1.75], 0.056, bcol(), 0.9); Gm.bsJ = K.end(); }
    // ---------------------------------------------------------------- the lamp: a great lantern of iron, its glass ribbed, half its housing only laid out; the blades of its stop apart
    { const K = kit(); K.add('irn', paint(xf(cyl(0.78, 0.66, 1.2, 26, true), [0, 0.95, 0.1], RO.z), tone(PNT, 0.3), 0.8)); K.add('irn', paint(xf(cyl(0.66, 0.42, 0.34, 26), [0, 0.95, -0.66], RO.z), tone(PNT, 0.3), 0.8)); K.add('irn', paint(xf(new THREE.TorusGeometry(0.8, 0.09, 8, 30), [0, 0.95, 0.7]), tone(PNT, 0.3), 1)); K.add('blk', paint(xf(cyl(0.74, 0.62, 1.1, 24, true).scale(-1, 1, 1), [0, 0.95, 0.12], RO.z), tone(BLACK), 1)); for (let i = 0; i < 12; i++) { const a = i * PI / 6; B(K, Math.cos(a) * 0.8, 0.95 + Math.sin(a) * 0.8, 0.79, 'z', 0.05); } for (const z of [-0.42, -0.28, -0.14]) Cy(K, 'stl', 0.8, 0.8, 0.05, 0, 0.95, z, 'z', DARK, 26);
      { const g = new THREE.SphereGeometry(1.0, 24, 10, 0, PI * 2, 0, 0.8); g.rotateX(PI / 2); g.scale(1, 1, 0.55); K.add('lmp', paint(xf(g, [0, 0.95, 0.16]), (x, y, z, a, b, c, o) => { const r = Math.hypot(x, y - 0.95), k = 0.5 + 0.35 * Math.sin(r * 44) + 0.6 * Math.exp(-r * r * 12); o[0] = o[1] = o[2] = k; }, 1)); }
      for (const s of [-1, 1]) { K.add('irn', paint(plate([[-0.16, 0.05], [0.16, 0.05], [0.14, 0.95], [-0.14, 0.95]], 0.1, s * 0.9, 0.02), tone(PNT, 0.3), 1)); Cy(K, 'stl', 0.17, 0.17, 0.2, s * 0.92, 0.95, 0, 'x', STEEL); } P(K, 'irn', 1.9, 0.16, 0.34, 0, 0.16, 0); K.add('stl', paint(tube([[-0.4, 1.68, 0.1], [-0.36, 2.0, 0.1], [0.36, 2.0, 0.1], [0.4, 1.68, 0.1]], 0.05, 12, 6), tone(DARK), 1)); P(K, 'stl', 0.4, 0.34, 0.4, 0, 0.95, -0.9, null, DARK); for (let i = 0; i < 3; i++) K.add('blk', paint(tube([[0.1 * i - 0.1, 0.9, -1.05], [0.2 * i - 0.2, 0.6, -1.15], [0.2 * i - 0.2, 0.2, -0.7], [0.1 * i - 0.1, 0.05, -0.4]], 0.045, 10, 5), tone(BLACK), 1));
      vox(K, (x, y, z) => Math.max(Math.hypot(x, y - 0.95) - 0.96, 0.7 - Math.hypot(x, y - 0.95), Math.abs(z - 0.1) - 0.5), [-1.05, -0.1, -0.42], [1.05, 2.0, 0.63], C / 2, (i, j, k, x, y) => x > 0.1 && y > 1.1, { gone: 0.12, out: 0.2 }); collar(K, 0.46, 0.02); Gm.lnK = K.end(); }
    { const K = kit(); for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2, b = (i + 1.5) / 7 * PI * 2, sh = new THREE.Shape([[Math.cos(a) * 0.72, Math.sin(a) * 0.72], [Math.cos((a + b) / 2) * 0.74, Math.sin((a + b) / 2) * 0.74], [Math.cos(b) * 0.72, Math.sin(b) * 0.72], [Math.cos(b + 0.4) * 0.26, Math.sin(b + 0.4) * 0.26]].map((q) => new THREE.Vector2(...q))), g = new THREE.ExtrudeGeometry(sh, { depth: 0.02, bevelEnabled: false }); g.translate(0, 0, i * 0.006); K.add('stl', paint(g, tone(DARK, 0.4), 1)); } Gm.lnI = K.end(); }

    // ---- what the mould throws: three lumps of blocks; what rises out of the floor: one column of them (1 x 1 in plan, its top at 0)
    Gm.junk = [(x, y, z) => S.box(x, y, z, 0, 0, 0, 0.7, 0.6, 0.6, 0.1), (x, y, z) => Math.min(S.box(x, y, z, -0.2, 0, 0, 0.36, 0.72, 0.5, 0.05), S.box(x, y, z, 0.2, -0.4, 0, 0.7, 0.3, 0.5, 0.05)), (x, y, z) => S.sph(x, y, z, 0, 0, 0, 0.74)].map((f) => { const K = kit(); vox(K, f, [-0.945, -0.945, -0.945], [0.945, 0.945, 0.945], 0.315, null, { gone: 0.08, out: 0.25 }); return K.end(); });
    { const L = [], H = 2.5, c = tone(PNT, 0.25); const t = rb(CELL - 0.12, 0.34, CELL - 0.12, 0.04); t.translate(0, -0.17, 0); L.push(paint(t, c, 0.6)); const b = rb(CELL - 0.34, H, CELL - 0.34, 0.03); b.translate(0, -0.3 - H / 2, 0); L.push(paint(b, tone([0.72, 0.72, 0.74], 0.3), 0.6)); for (const s of [-1, 1]) for (const q of [-1, 1]) { const g = new THREE.BoxGeometry(0.16, H, 0.16); g.translate(s * (CELL / 2 - 0.2), -0.3 - H / 2, q * (CELL / 2 - 0.2)); L.push(paint(g, tone([0.45, 0.45, 0.47]), 0.6)); } Gm.col = cmerge(L); }
    return (GEO = Gm);
  }

  // ================================================================ the body
  const coated = (tex, o) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.9 }); HB().coat(m, tex, o); m.userData.regrained = true; m.envMapIntensity = 0.6; return m; };
  const own = (name, o) => { const m = coated(null, o), t = surfaces()[name]; m.map = t.map; m.normalMap = t.normalMap; return m; }; // (one of its own surfaces)
  function makeMats() {
    const soft = G.Tex && G.Tex.spr ? G.Tex.spr.soft : null;
    // (what burns or shines does so unevenly: what lies at the corners counts for it)
    const lit = (c) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, vertexColors: true, side: THREE.DoubleSide, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0 }); m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor;'); }; m.customProgramCacheKey = () => 'fbGlitchLit'; return m; };
    const glow = (o) => new THREE.MeshBasicMaterial(Object.assign({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }, o));
    return { grd: own('grid', { roughness: 0.85 }), pla: own('fine', { roughness: 0.92 }), stn: coated('rock'), bon: coated('bone', { roughness: 0.75 }), irn: coated('castIron', { roughness: 0.75, metalness: 0.45 }), stl: coated('steel', { roughness: 0.7, metalness: 0.5 }), wod: coated('walnut', { roughness: 0.9 }), plt: coated('plPlate', { metalness: 0.3 }), wir: coated('steel', { roughness: 0.6, metalness: 0.3 }), blk: coated('polymer'),
      hot: lit(0x0c1012), lmp: lit(0x2a2622), halo: glow({ opacity: 0, map: soft }), ray: glow({ opacity: 0.85 }), rayO: glow({ opacity: 0.3 }) };
  }
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
  const one = (parent, geo, mat, cast) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast !== false; m.receiveShadow = cast !== false; parent.add(m); return m; };
  const BODY = ['tor', 'blk', 'lid', 'core', 'pel', 'rack', 'thL', 'shL', 'ftL', 'thR', 'shR', 'ftR'], GONE = -40;
  const NAMES = [...BODY, ...ARMS.flatMap((k) => [k + 'U', k + 'F', k + 'H', k + '1', k + '2']), 'msK', 'bsK', 'bsJ', 'lnK', 'lnI', 'nk'];
  const GEOM = { nk: 'rod' }; for (const k of ARMS) GEOM[k + '1'] = GEOM[k + '2'] = 'rod';
  const OF = (k) => (HEADS.includes(k) ? (k === 'bs' ? ['bsK', 'bsJ'] : k === 'ln' ? ['lnK', 'lnI'] : ['msK']) : [k + 'U', k + 'F', k + 'H', k + '1', k + '2']); // (the pieces of an arm or a head)
  const CN = 5; // (the squares of the floor that may rise: five by five)
  function buildBody(root) {
    const Gm = geo(), M = makeMats(), J = { M, root, p: {} }, set = (j, o) => { for (const k in o) one(j, o[k], M[k], k !== 'hot' && k !== 'lmp'); return j; };
    for (const n of NAMES) J.p[n] = set(joint(root), Gm[GEOM[n] || n]);
    J.junk = [0, 1, 2, 0, 1, 2].map((i) => { const j = set(joint(root, 0, GONE, 0), Gm.junk[i]); j.visible = false; return j; });
    const flat = new THREE.PlaneGeometry(1, 1); J.haze = one(J.p.core, flat, M.halo, false); J.haze.renderOrder = 7; J.haze.scale.setScalar(3.6);
    // the lamp's beam, one metre of it along +z from its node; the columns of the floor
    const rayG = new THREE.CylinderGeometry(0.16, 0.16, 1, 12, 1, true), rayH = new THREE.CylinderGeometry(0.3, 0.3, 1, 14, 1, true); for (const g of [rayG, rayH]) { g.rotateX(PI / 2); g.translate(0, 0, 0.5); }
    J.ray = joint(root); one(J.ray, rayG, M.ray, false).renderOrder = 7; one(J.ray, rayH, M.rayO, false).renderOrder = 7; J.ray.visible = false;
    J.cols = new THREE.InstancedMesh(Gm.col, M.grd, CN * CN); J.cols.castShadow = J.cols.receiveShadow = true; J.cols.frustumCulled = false; J.cols.count = 0; J.cols.visible = false; root.add(J.cols);
    // ---- what it tells the guests' pages by where these stand: how its heart burns, how its lamp does, how open the heart lies; the middle of the
    // squares that rise, and how high they stand, which of them
    J.sig = joint(root); J.sig2 = joint(root); J.sig3 = joint(root); J.own = [flat, rayG, rayH];
    return J;
  }
  function applyVariant(J, k) {
    const v = VARS[k] || VARS[0], M = J.M; J.v = v; M.grd.color.setRGB(...v.grid); M.pla.color.setRGB(...v.fine); M.irn.color.setRGB(...v.iron); M.hot.emissive.setHex(v.hot); M.halo.color.setHex(v.hot); M.wir.emissive.setHex(v.hot); M.wir.emissiveIntensity = 0.1; M.lmp.emissive.setHex(v.lamp); M.ray.color.setHex(v.lamp); M.rayO.color.setHex(v.lamp);
  }
  // which of the squares (i, j) belong to a wave, and whether there is a floor under that one
  const cellOn = (i, j, w) => ((i + j) % 2 === 0) === (w % 2 === 0);
  const cellAt = (o, c, i, j) => o.set(c.x + (i - (CN - 1) / 2) * CELL, 0, c.z + (j - (CN - 1) / 2) * CELL);
  const floored = (w, x, z) => !w || ((!w.tiles || !w.floorBelow || w.floorBelow(x, 3, z) > -1) && (!w.W || (x > 0.6 && z > 0.6 && x < w.W - 0.6 && z < (w.arenaD || w.D) - 0.6)));
  const SM = new THREE.Matrix4(), SQ = new THREE.Quaternion(), SP = V(), S1V = V(1, 1, 1), CP = V();
  function layCols(J, world) {
    const h = J.sig3.position.x, m = J.cols, r = J.root; if (!(h > 0.004)) { m.visible = false; m.count = 0; return; }
    m.visible = true; const y = r.rotation.y; SP.set(-r.position.x, -r.position.y, -r.position.z); m.rotation.set(0, -y, 0); m.position.copy(SP).applyQuaternion(m.quaternion); let n = 0; const w = Math.round(J.sig3.position.y), c = J.sig2.position;
    for (let i = 0; i < CN; i++) for (let j = 0; j < CN; j++) { if (!cellOn(i, j, w)) continue; cellAt(CP, c, i, j); if (!floored(world, CP.x, CP.z)) continue; CP.y = h * 2.4 * (0.9 + 0.1 * h3(i, j, w)); m.setMatrixAt(n++, SM.compose(CP, SQ.identity(), S1V)); }
    m.count = n; m.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- where every piece is (all in the root's own frame: +z ahead, +x its left)
  //  drop: how far it lets its hips down; sx, sz: them to a side, ahead; pt: turned; pitch (+ bent forward), tw, roll: the trunk on them; hp, hy,
  //  hr: the head (nodding, turned, tilted); jaw; iris: the lamp's stop, how open; lid: its chest, how open
  const POSE = { drop: 0, sx: 0, sz: 0, pt: 0, pitch: 0.05, tw: 0, roll: 0, hp: 0.05, hy: 0, hr: 0, jaw: 0.1, iris: 0.3, lid: 0 };
  const SLOT = { 1: V(2.15, 2.75, 0), '-1': V(-2.15, 2.75, 0), 0: V(0, 3.66, 0.2) };
  // on the rack (the trunk's frame): where an arm hangs from, its wrist from there, which way its hand looks; where a head sits
  const RACK = { st: { loc: V(2.55, 3.8, -1.7), wr: V(0.25, -4.3, -0.35), dir: V(0.05, -1, 0.1), hn: V(1, 0, 0) }, bn: { loc: V(2.55, 3.8, -1.7), wr: V(0.8, -3.7, -0.9), dir: V(0.06, -1, 0.34), hn: V(1, 0, 0) }, ir: { loc: V(-2.55, 3.8, -1.7), wr: V(-0.55, -2.9, -0.6), dir: V(-0.3, 1, -0.16), hn: V(1, 0, 0.3) }, mo: { loc: V(-2.55, 3.8, -1.7), wr: V(-0.25, -4.0, -0.35), dir: V(-0.05, -1, 0.1), hn: V(1, 0, 0) } };
  const HRACK = { 1: V(1.35, 4.62, -1.5), '-1': V(-1.35, 4.62, -1.5) };
  const REST = { st: { tip: V(3.1, 1.5, 2.3), dir: V(0.05, -0.95, 0.3), hn: V(1, 0, 0) }, bn: { tip: V(2.5, 2.5, 4.7), dir: V(-0.1, -0.3, 0.95), hn: V(1, 0, 0) }, ir: { tip: V(-3.9, 0.9, 3.7), dir: V(-0.22, -0.55, 0.8), hn: V(1, 0.1, 0.3) }, mo: { tip: V(-2.7, 2.6, 3.7), dir: V(0.05, -0.12, 1), hn: V(1, 0, 0) } };
  const X0 = V(), X1 = V(), X2 = V(), QP = new THREE.Quaternion(), QT = new THREE.Quaternion(), QN = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E0 = new THREE.Euler(), M0 = new THREE.Matrix4(), UP = V(0, 1, 0), AX = V(1, 0, 0), PV = V(), TV = V();
  const S0 = V(), T0 = V(), D0 = V(), N0 = V(), E1 = V(), PO = V(), NN = V(), W0 = V(), W1 = V();
  // how a length that hangs from a down dir is turned, its x kept to n
  function lay(q, dir, n) { X1.copy(dir).negate().normalize(); X0.copy(n).addScaledVector(X1, -n.dot(X1)); if (X0.lengthSq() < 1e-5) X0.set(1, 0, 0).addScaledVector(X1, -X1.x); if (X0.lengthSq() < 1e-5) X0.set(0, 0, 1); X0.normalize(); X2.crossVectors(X0, X1); return q.setFromRotationMatrix(M0.makeBasis(X0, X1, X2)); }
  const tor = (o, v) => o.copy(v).applyQuaternion(QT).add(TV), at = (o, j, x, y, z) => o.set(x, y, z).applyQuaternion(j.quaternion).add(j.position);
  const newState = () => { const st = {}; for (const n of NAMES) st[n] = { n, off: 0, cp: V(), cq: new THREE.Quaternion(), v: V(), w: V() }; return st; };
  // two lengths from S to T, their joint out toward the pole. Too far for them, they part: half of what is wanting at the joint, half at the far end
  // (gap). a, b: their nodes; n: the turn of both, for what hangs on them
  function limb(a, b, S, T, l1, l2, pole, n) {
    X0.subVectors(T, S); let d = X0.length() || 1e-3; const dx = X0.x / d, dy = X0.y / d, dz = X0.z / d, gap = Math.max(0, d - (l1 + l2 - 0.02)); if (d < Math.abs(l1 - l2) + 0.3) d = Math.abs(l1 - l2) + 0.3;
    const a1 = l1 + gap / 2, b1 = l2 + gap / 2, u = (a1 * a1 + d * d - b1 * b1) / (2 * d), v = Math.sqrt(Math.max(0, a1 * a1 - u * u)), k = pole.x * dx + pole.y * dy + pole.z * dz; PO.set(pole.x - dx * k, pole.y - dy * k, pole.z - dz * k); if (PO.lengthSq() < 1e-5) PO.set(0, 0.1, 1); PO.normalize();
    E1.set(S.x + dx * u + PO.x * v, S.y + dy * u + PO.y * v, S.z + dz * u + PO.z * v); D0.subVectors(E1, S).normalize(); n.copy(D0).negate().cross(PO).normalize(); a.position.copy(S); lay(a.quaternion, D0, n); b.position.copy(E1); lay(b.quaternion, D0.subVectors(T, E1).normalize(), n); return gap;
  }
  const draw = (r, from, l, gap) => { at(r.position, from, 0, -l + 0.12, 0); r.quaternion.copy(from.quaternion); r.scale.set(1, Math.max(0.05, gap + 0.24), 1); };
  // s: { pos, yaw, A, F: both feet [L, R] in the world { x, y, z, yaw, p }, arm: { k: { loc, rk, tip, dir, hn } }, head: { k: { loc, rk, ab, p, q } },
  // on: which head it wears (none: null), neck: the rod out to it, spin }
  function poseBody(J, s) {
    const A = s.A, st = s.st, p = J.p, root = J.root; root.position.set(s.pos.x, 0, s.pos.z); root.rotation.set(0, s.yaw, 0); const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), loc = (o, x, y, z) => { const a = x - s.pos.x, b = z - s.pos.z; return o.set(a * cs - b * sn, y, a * sn + b * cs); };
    // ---- the hips: as low as it lets them down, and no higher than its legs reach
    QP.setFromEuler(E0.set(A.pitch * 0.25, A.pt, A.roll * 0.4, 'YXZ')); PV.set(A.sx, HIPY - A.drop, A.sz); const AN = [W0, W1]; for (let i = 0; i < 2; i++) { const f = s.F[i], a = loc(AN[i], f.x, f.y + ANK, f.z); S0.set(i ? -0.98 : 0.98, -0.12, 0).applyQuaternion(QP); const h = Math.hypot(PV.x + S0.x - a.x, PV.z + S0.z - a.z), m = a.y + Math.sqrt(Math.max(0.3, 3.6 * 3.6 - h * h)) - S0.y; if (PV.y > m) PV.y = m; }
    p.pel.position.copy(PV); p.pel.quaternion.copy(QP); TV.set(0, 0.75, 0).applyQuaternion(QP).add(PV); QT.copy(QP).multiply(Q1.setFromEuler(E0.set(A.pitch * 0.75, A.tw, A.roll * 0.6, 'YXZ'))); E0.order = 'XYZ';
    for (const n of ['tor', 'blk', 'rack']) { p[n].position.copy(TV); p[n].quaternion.copy(QT); } tor(p.lid.position, S0.set(0, 1.75 + 1.25 * A.lid, 1.06 + 0.2 * Math.sin(A.lid * PI) - 0.12 * A.lid)); p.lid.quaternion.copy(QT).multiply(Q1.setFromEuler(E0.set(-0.42 * A.lid, 0, 0)));  tor(p.core.position, S0.set(0, 1.75, 0.34 + 0.84 * (st.lid.off ? Math.max(0.4, A.lid) : A.lid))); p.core.quaternion.copy(QT).multiply(Q1.setFromEuler(E0.set(s.spin * 0.7, s.spin, 0)));
    for (let i = 0; i < 2; i++) { const f = s.F[i], n = i ? 'R' : 'L', fy = f.yaw - s.yaw, ft = p['ft' + n]; S0.set(i ? -0.98 : 0.98, -0.12, 0).applyQuaternion(QP).add(PV); N0.set(Math.sin(fy) + (i ? -0.22 : 0.22), 0.1, Math.cos(fy)); limb(p['th' + n], p['sh' + n], S0, AN[i], TH, SH, N0, NN); ft.position.copy(AN[i]); ft.quaternion.setFromEuler(E0.set(f.p || 0, fy, 0, 'YXZ')); E0.order = 'XYZ'; }
    // ---- the arms: worn, on their rack, or on the way between
    for (const k of ARMS) {
      const a = s.arm[k], sd = SIDE[k], R = RACK[k], S3 = HAND[k]; tor(S0, a.loc); T0.copy(a.tip); D0.copy(a.dir); N0.copy(a.hn); if (a.rk > 0) { X0.copy(R.dir).normalize().applyQuaternion(QT); tor(X1, X2.copy(a.loc).add(R.wr)).addScaledVector(X0, S3); T0.lerp(X1, a.rk); D0.lerp(X0, a.rk); if (D0.lengthSq() < 0.02) D0.set(sd, 0, 0.2); X1.copy(R.hn).applyQuaternion(QT); N0.lerp(X1, a.rk); } D0.normalize();
      const H = p[k + 'H'], dir = X2.copy(D0), hx = dir.x, hy = dir.y, hz = dir.z; T0.addScaledVector(dir, -S3); PO.set(sd * 0.85, 0.12, -0.5); if (a.rk > 0.5) PO.set(sd * 0.6, 0, -0.8); const nx = N0.x, ny = N0.y, nz = N0.z, gap = limb(p[k + 'U'], p[k + 'F'], S0, T0, L1, L2, N0.copy(PO), NN); H.position.copy(T0); lay(H.quaternion, D0.set(hx, hy, hz), N0.set(nx, ny, nz)); draw(p[k + '1'], p[k + 'U'], L1, gap / 2); draw(p[k + '2'], p[k + 'F'], L2, gap / 2);
    }
    // ---- the heads
    for (const k of HEADS) {
      const h = s.head[k], j = p[k + 'K']; tor(j.position, h.loc); Q1.setFromEuler(E0.set(A.hp, A.hy, A.hr, 'YXZ')); if (h.rk > 0) { const q = h.loc.x > 0 ? 1 : -1; Q1.slerp(Q2.setFromEuler(E0.set(0.12, q * 0.42, -q * 0.1, 'YXZ')), h.rk); } E0.order = 'XYZ'; j.quaternion.copy(QT).multiply(Q1); if (h.ab > 0) { j.position.lerp(h.p, h.ab); j.quaternion.slerp(h.q, h.ab); }
    }
    at(p.bsJ.position, p.bsK, 0, 0.5, -0.22); p.bsJ.quaternion.copy(p.bsK.quaternion).multiply(Q1.setFromAxisAngle(AX, 0.05 + A.jaw)); at(p.lnI.position, p.lnK, 0, 0.95, 0.73); p.lnI.quaternion.copy(p.lnK.quaternion).multiply(Q1.setFromEuler(E0.set(0, 0, A.iris * 2))); { const q = lerp(0.9, 1.3, A.iris); p.lnI.scale.set(q, q, 1); }
    { const n = p.nk; tor(n.position, S0.set(0, 3.5, 0.2)); const w = s.neck && p[s.neck + 'K']; if (w) { D0.subVectors(w.position, n.position); const d = D0.length(); if (d > 0.3) { lay(n.quaternion, D0, X2.set(1, 0, 0)); n.scale.set(2, d, 2); } else n.scale.set(0.5, 0.05, 0.5); } else n.scale.set(0.5, 0.05, 0.5); }
    // ---- what is thrown off it flies by itself, and what is gone is out of sight
    QN.setFromAxisAngle(UP, -s.yaw); for (const n of NAMES) { const q = st[n], j = p[n]; if (q.off === 2) { j.visible = false; continue; } j.visible = true; if (q.off) { loc(j.position, q.cp.x, q.cp.y, q.cp.z); j.quaternion.copy(QN).multiply(q.cq); } }
  }
  const newArm = (k, worn) => ({ loc: (worn ? SLOT[SIDE[k]] : RACK[k].loc).clone(), rk: worn ? 0 : 1, tip: REST[k].tip.clone(), dir: REST[k].dir.clone().normalize(), hn: REST[k].hn.clone() });
  const newHead = (k, where) => ({ loc: (where === 0 ? SLOT[0] : HRACK[where]).clone(), rk: where === 0 ? 0 : 1, ab: 0, p: V(), q: new THREE.Quaternion() });
  // a body posed by itself, for the hall before it wakes and for pictures. asleep: on a knee, nothing worn, its arms and heads lying round it. worn: [an arm of
  // each side, a head]
  function still(J, o) {
    o = o || {}; const W = o.worn || ['st', 'ir', 'ms'], rest = HEADS.filter((k) => k !== W[2]), yaw = o.yaw || 0, pos = o.pos || V(), c = Math.cos(yaw), n = Math.sin(yaw), fo = (x, z, y, yw) => ({ x: pos.x + x * c + z * n, y: 0, z: pos.z - x * n + z * c, yaw: yaw + yw, p: 0 });
    const s = Object.assign({ pos, yaw, A: Object.assign({}, POSE, o.A), F: [fo(1.25, 0.45, 0, 0.18), fo(-1.25, -0.15, 0, -0.2)], arm: {}, head: {}, st: newState(), spin: 0.6, neck: W[2] }); for (const k of ARMS) s.arm[k] = newArm(k, k === W[0] || k === W[1]); HEADS.forEach((k) => { s.head[k] = newHead(k, k === W[2] ? 0 : rest.indexOf(k) ? -1 : 1); });
    for (const k in o.arm || {}) { const q = o.arm[k]; if (q.tip) s.arm[k].tip.set(...q.tip); if (q.dir) s.arm[k].dir.set(...q.dir).normalize(); if (q.hn) s.arm[k].hn.set(...q.hn); } for (const g of o.gone || []) s.st[g].off = 2; if (o.asleep) sleepPose(s); poseBody(J, s); return s;
  }
  // (its arms laid on the floor to both sides, palms down, its heads stood before it in a row)
  const SLEEP = { arm: { st: [[3.6, 0.95, 1.2], [5.2, 0.62, 5.6], [0.35, -0.12, 1]], bn: [[5.2, 0.55, -1.6], [7.6, 0.35, 3.8], [0.3, -0.04, 1]], ir: [[-3.7, 0.9, 1.2], [-5.4, 0.3, 7.4], [-0.25, -0.1, 1]], mo: [[-5.2, 0.75, -1.8], [-7.2, 0.8, 3.0], [-0.3, 0, 1]] }, head: { ms: [0, 0, 4.4, 0.15], bs: [1.7, -0.06, 5.6, -0.3], ln: [-2.3, 0.02, 4.1, 0.5] } };
  const SLA = { drop: 1.75, pitch: 0.42, sz: -0.2, roll: 0.04 };
  function sleepPose(s) { Object.assign(s.A, SLA); s.neck = null; s.lie = 1; for (const k of ARMS) { const a = s.arm[k], q = SLEEP.arm[k]; a.rk = 0; a.fl = 1; a.tip.set(...q[1]); a.dir.set(...q[2]).normalize(); a.hn.set(0, 1, 0).multiplyScalar(k === 'ir' ? 1 : 1); if (k !== 'ir') a.hn.set(1, 0, -q[2][0]); a.at = V(...q[0]); } layArms(s); for (const k of HEADS) { const h = s.head[k], q = SLEEP.head[k]; h.ab = 1; h.p.set(q[0], q[1] + 0.12, q[2]); h.q.setFromEuler(new THREE.Euler(0.06, q[3], 0.03)); } }
  // (an arm that lies off it: its root given in the root's frame, turned into the trunk's as poseBody wants it)
  function layArms(s) { const A = s.A; QP.setFromEuler(E0.set(A.pitch * 0.25, A.pt, A.roll * 0.4, 'YXZ')); PV.set(A.sx, HIPY - A.drop, A.sz); TV.set(0, 0.75, 0).applyQuaternion(QP).add(PV); QT.copy(QP).multiply(Q1.setFromEuler(E0.set(A.pitch * 0.75, A.tw, A.roll * 0.6, 'YXZ'))).invert(); E0.order = 'XYZ'; for (const k of ARMS) { const a = s.arm[k]; if (a.at) a.loc.copy(a.at).sub(TV).applyQuaternion(QT); } }
  function setup() {
    const BS = G.bosses, U = G.U; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    const Pl = () => G.player, FX = () => G.fx, VX = () => G.vfx;
    const sfx = (fn, ...a) => { try { if (G.sfx[fn]) G.sfx[fn](...a); } catch (e) { /* no sound */ } };
    const T1 = V(), T2 = V(), T3 = V(), T4 = V(), QA = new THREE.Quaternion(), EA = new THREE.Euler();
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const bez = (o, a, c, b, u) => { const v = 1 - u; return o.set(a.x * v * v + c.x * 2 * u * v + b.x * u * u, a.y * v * v + c.y * 2 * u * v + b.y * u * u, a.z * v * v + c.z * 2 * u * v + b.z * u * u); };
    const DUST = 0xa8a69e, SOOT = 0x2c2c30, SPARK = 0xffe0b0, KEYS = Object.keys(POSE), SEAT = 0.72;
    // the way a borrowed piece goes round to its place, and the other out of it (the trunk's frame)
    const HI = { 1: V(4.5, 5.2, -0.3), '-1': V(-4.5, 5.2, -0.3) }, LO = { 1: V(4.0, 0.9, -1.2), '-1': V(-4.0, 0.9, -1.2) };
    const NEED = { slam: 'st', swipe: 'ir', thrust: 'bn', cast: 'mo', gaze: 'ln', bite: 'bs', grid: 'ms' }, SLOTOF = (k) => (HEADS.includes(k) ? 'H' : SIDE[k] > 0 ? 'L' : 'R');

    class Understudy extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = [NUM.p2, NUM.p3]; this.bloodColor = 0xc8c4bc;
        this.S = { radius: NUM.radius, speed: NUM.speed, stride: 3, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root)); J.height = 9; J.anim = (b, dt) => b.animate(dt); applyVariant(J, 0); this.variant = 0; const w = world, p = J.p;
        this.pos.set(w.arenaCenter.x, 0, w.arenaCenter.z - 8); this.yaw = 0;
        if (w.fbGlitchProps) { for (const q of w.fbGlitchProps) if (q.parent) q.parent.remove(q); w.fbGlitchProps = null; }
        const b = (n, r, x, y, z, part, f) => ({ n: p[n], r, part: part || 'body', o: V(x, y, z), pn: n, f });
        // (the heart counts only while there is a way to it: behind its plates those are what is struck. f: which of these holds when, updateHits)
        const H = [b('core', 0.72, 0, 0, 0.1, 'core', 'open'), b('lid', 0.5, -0.43, 0.43, 0), b('lid', 0.5, 0.43, 0.43, 0), b('lid', 0.5, -0.43, -0.43, 0), b('lid', 0.5, 0.43, -0.43, 0), b('tor', 0.85, -1.15, 2.6, 0.1), b('tor', 0.85, 1.15, 2.6, 0.1), b('tor', 0.8, 0, 2.9, -0.1), b('tor', 0.85, 0, 1.8, -0.35), b('tor', 0.8, 0, 0.7, 0), b('pel', 0.75, -0.6, 0.1, 0), b('pel', 0.75, 0.6, 0.1, 0)];
        for (const s of ['L', 'R']) H.push(b('th' + s, 0.5, 0, -0.55, 0.05, 'leg'), b('th' + s, 0.45, 0, -1.4, 0.05, 'leg'), b('sh' + s, 0.42, 0, -0.5, 0, 'leg'), b('sh' + s, 0.38, 0, -1.3, 0, 'leg'), b('ft' + s, 0.5, 0, -0.15, 0.3, 'leg'));
        for (const k of ARMS) { const r = k === 'bn' ? 0.36 : 0.52; H.push(b(k + 'U', r, 0, -0.7, 0, 'arm'), b(k + 'U', r, 0, -1.8, 0, 'arm'), b(k + 'F', r, 0, -0.6, 0, 'arm'), b(k + 'F', r, 0, -1.7, 0, 'arm')); }
        H.push(b('stH', 0.76, 0, -0.7, 0, 'arm'), b('bnH', 0.36, 0, -0.7, 0, 'arm'), b('bnH', 0.28, 0, -1.6, 0, 'arm'), b('irH', 0.48, 0, -0.8, 0, 'arm'), b('irH', 0.45, 0, -1.8, 0, 'arm'), b('irH', 0.35, 0, -2.7, 0, 'arm'), b('moH', 0.9, 0, -0.85, 0, 'arm'), b('msK', 0.88, 0, 1.05, 0), b('bsK', 0.7, 0, 0.9, -0.15), b('bsK', 0.42, 0, 0.6, 1.0), b('lnK', 0.92, 0, 0.95, 0.1));
        this.main = this.part({ name: def.name, hitW: H, blood: this.bloodColor, radius: NUM.radius, height: 7 }); this.main.dmgMul = (info) => this.dmgMulOf(info);
        this.state = 'intro'; this.introT = 0; this.cd = 2.0; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1; this.lastK = null; this.lastAt = {}; this.ventT = 0; this.same = 0; this.joltAt = -99;
        this.T = Object.assign({}, POSE); this.A = Object.assign({}, POSE); this.kP = 5; this.look = { hot: 0.15, lamp: 0.05 }; this.openN = 0; this.on = { L: 'st', R: 'ir', H: 'ms' }; this.swap = null; this.gr = { x: 0, z: 0, h: 0, w: 0 }; this.ray = { on: 0, x: 0, y: 0, z: 0, a: 0, l: 1 }; this.fly = null;
        this.F = [0, 1].map((i) => ({ x: 0, y: 0, z: 0, yaw: 0, p: 0, sw: 0, fx: 0, fz: 0, fa: 0, tx: 0, tz: 0, ta: 0, i })); this.vel = V(); this.was = V().copy(this.pos); this.plant();
        const S = (this.ps = { pos: this.pos, yaw: 0, A: this.A, F: this.F, arm: {}, head: {}, st: newState(), spin: 0, neck: null }); this.aT = {}; for (const k of ARMS) { S.arm[k] = newArm(k, k === 'st' || k === 'ir'); this.aT[k] = { tip: REST[k].tip.clone(), dir: REST[k].dir.clone(), hn: REST[k].hn.clone(), k: 4 }; } HEADS.forEach((k, i) => { S.head[k] = newHead(k, i === 0 ? 0 : i === 1 ? 1 : -1); S.head[k].side = i === 0 ? 0 : i === 1 ? 1 : -1; });
        this.junk = J.junk.map((n, i) => ({ n, i, mode: 'off', p: V(), q: V() }));
        this.light = { pos: V(), color: new THREE.Color(VARS[0].hot), intensity: 0, range: 13, flame: 0, emit: false, ph: 0, prio: 5, steady: true }; if (world.lightSources) world.lightSources.push(this.light);
        this.asleep(); if (typeof world.query !== 'function') this.showPose(); // (a model only - the codex, an echo)
        this.animate(0); this.updateHits();
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant % VARS.length); }
      // both feet at their places under it
      home(i, o, lead) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), x = i ? -1.25 : 1.25, z = i ? -0.15 : 0.45; o.x = this.pos.x + x * c + z * s + this.vel.x * (lead || 0); o.z = this.pos.z - x * s + z * c + this.vel.z * (lead || 0); return o; }
      plant() { for (const f of this.F) { this.home(f.i, f); f.y = f.sw = f.p = 0; f.yaw = this.yaw + (f.i ? -0.2 : 0.18); } }
      asleep() { this.plant(); sleepPose(this.ps); Object.assign(this.T, this.A); this.st0 = {}; for (const k of ARMS) { const a = this.ps.arm[k]; this.st0[k] = { at: a.at.clone(), tip: a.tip.clone(), dir: a.dir.clone(), hn: a.hn.clone() }; a.lie = 1; } }
      // put together at once, as it stands when it fights
      awake() { const S = this.ps; for (const k of ARMS) { const a = S.arm[k], on = this.on[SLOTOF(k)] === k; a.at = null; a.lie = 0; a.loc.copy(on ? SLOT[SIDE[k]] : RACK[k].loc); a.rk = on ? 0 : 1; if (on) { a.tip.copy(REST[k].tip); a.dir.copy(REST[k].dir).normalize(); a.hn.copy(REST[k].hn); } } for (const k of HEADS) { const h = S.head[k]; h.ab = 0; h.loc.copy(h.side ? HRACK[h.side] : SLOT[0]); h.rk = h.side ? 1 : 0; } S.neck = this.on.H; }
      whole() { this.awake(); this.state = this.state === 'intro' ? 'fight' : this.state; }
      showPose() { this.state = 'fight'; this.look.hot = 0.9; this.look.lamp = 1; Object.assign(this.T, POSE); Object.assign(this.A, POSE); this.plant(); this.awake(); }
      phaseText() {
        if (this.state === 'stun') return '💫 膝をついた — 開いた核を撃て';
        if (this.swap && this.act) return '付け替え中 — 開いた核を撃て';
        const HINT = { slam: '⚠ 石の拳 — 円から出て衝撃は跳べ', swipe: '⚠ 鉄の刃の薙ぎ払い — 跳べ', thrust: '⚠ 骨の爪 — 線から横へ', cast: '⚠ 塊撃ち — 円から出ろ', gaze: '⚠ 灯の光線 — しゃがめ', bite: '⚠ 飛び頭骨 — 線から横へ', grid: '⚠ 升目の突き上げ — 光っていない升へ', stomp: '⚠ 踏みつけ — 円の外まで離れろ', all: '⚠ 総掛かり — 円から出続けろ' };
        const k = this.act && this.act.k; if (HINT[k]) return HINT[k]; return this.ventT > 0 ? '息切れ — 開いた核を撃て' : this.phase > 1 ? '胸の核が弱点' : '付け替えの間に核が開く';
      }
      dmgMulOf(info) { const p = info && info.part, N = NUM.mul; return (p === 'core' ? (this.openN > 1.5 ? N.core : this.openN > 0.5 ? N.bare : 1) : p === 'leg' ? N.leg : p === 'arm' ? N.arm : 1) * (this.state === 'stun' ? N.stun : 1); }
      dispose() { super.dispose(); const J = this.J; for (const k in J.M) { const m = J.M[k]; if (m && m.dispose) m.dispose(); } for (const g of J.own) g.dispose(); if (J.cols.dispose) J.cols.dispose(); } // (the pieces' shapes and its own pictures are kept: geo, surfaces)

      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt; const P = Pl(), frac = this.hp / this.maxHp, lk = this.look;
        if (!this._placed) { this._placed = 1; if (this.state === 'intro') this.asleep(); } // (a group's guardian is moved aside after it is made: multiboss.js)
        if (this.state !== 'intro' && this.state !== 'shift') { if (this.phase === 1 && frac <= NUM.p2) this.beginShift(2); else if (this.phase === 2 && frac <= NUM.p3) this.beginShift(3); }
        if (this.graceT > 0) this.graceT -= dt; if (this.ventT > 0) this.ventT -= dt;
        this.kP = 5; Object.assign(this.T, POSE); lk.hot = damp(lk.hot, 0.55 + 0.12 * this.phase, 3, dt); lk.lamp = damp(lk.lamp, this.on.H === 'ln' ? 0.9 : 0.3, 3, dt); this.rest(4); this.fly = null; this.ray.on = 0; if (this.gr.h > 0 && !(this.act && this.act.k === 'grid')) this.gr.h = Math.max(0, this.gr.h - dt * 3);
        // (an attack set from outside - tests/bosstest.js - is run at once, whatever it was doing)
        if (this.act && this.state !== 'fight') { if (this.state === 'intro') this.awake(); this.state = 'fight'; }
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'stun') this.updStun(dt);
        else if (this.act) this.runAct(dt);
        else if (this.ventT > 0) { lk.hot = 1.5; this.T.lid = 1; this.T.pitch = 0.3 + 0.03 * Math.sin(this.t * 5); this.T.drop = 0.7; this.T.hp = 0.35; this.limp(0.6); }
        else {
          const dh = this.playerDistH(); this.face(P.pos, dt, NUM.turn * this.speedK); const w = U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw); this.T.tw = clamp(w, -0.5, 0.5); this.T.hy = clamp(w - this.T.tw, -0.6, 0.6); const f = this.dirTo(P.pos);
          if (dh > NUM.range) this.stepMove(f.x, f.z, NUM.speed * this.speedK, dt); else if (dh < 4.2) this.stepMove(-f.x, -f.z, NUM.speed * 0.6, dt); else if (Math.sin(this.t * 0.6) > 0.1) { const s = Math.sin(this.t * 0.3) > 0 ? 1 : -1; this.stepMove(f.z * s, -f.x * s, NUM.speed * 0.45, dt); }
          this.cd -= dt * this.speedK * this.tempo; if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
        }
        this.updSwap(dt); this.apart(dt); this.flyOff(dt); this.feet(dt); this.animate(dt); this.updJunk(dt); this.updateHits(); this.bar();
      }
      dirTo(p) { const o = this._dir || (this._dir = V()); o.set(p.x - this.pos.x, 0, p.z - this.pos.z); if (o.lengthSq() < 0.01) this.fwd(o); return o.normalize(); }
      stepMove(dx, dz, sp, dt) {
        const ox = this.pos.x, oz = this.pos.z, hit = this.groundMove(dx, dz, sp, dt, NUM.radius);
        if (this.world.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.4)) { this.pos.x = ox; this.pos.z = oz; return true; } return hit; // (extra's last hall: not out over a hole)
      }
      apart(dt) { if (!(BS.list && BS.list.length > 1)) return; const ox = this.pos.x, oz = this.pos.z; for (const o of BS.list) if (o && o !== this && !o.dead && o.pos && !o.air) { const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d = Math.hypot(dx, dz) || 0.01, m = 3.6 + ((o.S && o.S.radius) || 2); if (d < m) { const q = Math.min(m - d, dt * 4.5); this.pos.x += dx / d * q; this.pos.z += dz / d * q; } } if (this.world.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.4)) { this.pos.x = ox; this.pos.z = oz; } }
      // ---- its feet: each stays where it was set down until the body has gone on from over it; then it steps, one at a time
      feet(dt) {
        if (!(dt > 0)) return; this.vel.set((this.pos.x - this.was.x) / dt, 0, (this.pos.z - this.was.z) / dt).clampLength(0, 9); this.was.copy(this.pos); const F = this.F, D = 0.4 / this.speedK, up = this.up;
        for (const f of F) {
          if (up && up.i === f.i) { f.sw = 0; this.home(f.i, T2); const k = 1 - Math.exp(-14 * dt), s = Math.sin(this.yaw), c = Math.cos(this.yaw); f.x += (T2.x + s * up.z - f.x) * k; f.z += (T2.z + c * up.z - f.z) * k; f.y = up.y; f.p = up.p; f.yaw = this.yaw - 0.1; continue; }
          if (f.sw) { f.sw += dt / D; const u = Math.min(1, f.sw - 0.001), e = ease(u); this.home(f.i, T2, 0.16); f.x = lerp(f.fx, T2.x, e); f.z = lerp(f.fz, T2.z, e); f.yaw = f.fa + U.wrapAngle(this.yaw + (f.i ? -0.2 : 0.18) - f.fa) * e; f.y = Math.sin(u * PI) * 0.55; f.p = Math.sin(u * PI * 2) * 0.22; if (u >= 0.998) { f.sw = f.y = f.p = 0; const q = V(f.x, 0.05, f.z); if (this.state !== 'intro') { sfx('impact', q, f.i ? 'stone' : 'metal'); FX().dust(q, UP, DUST, 5); const d = hd(Pl().pos, q); if (d < 14) Pl().addShake(0.1 * (1 - d / 14)); } } continue; }
          f.y = damp(f.y, 0, 18, dt); f.p = damp(f.p, 0, 18, dt);
        }
        if (F[0].sw || F[1].sw || up) return; let best = null, bd = 0; for (const f of F) { this.home(f.i, T2); const d = Math.hypot(f.x - T2.x, f.z - T2.z) + Math.abs(U.wrapAngle(f.yaw - this.yaw - (f.i ? -0.2 : 0.18))) * 1.1; if (d > bd) { bd = d; best = f; } }
        if (best && bd > (this.vel.lengthSq() > 0.3 ? 0.55 : 0.35)) { best.sw = 0.001; best.fx = best.x; best.fz = best.z; best.fa = best.yaw; }
      }
      // ---- where its hands go (the root's frame: ahead +z, its left +x): the tip, and which way it points; n: how the hand is turned
      aim(k, x, y, z, dx, dy, dz, sp, nx, ny, nz) { const t = this.aT[k]; t.tip.set(x, y, z); t.dir.set(dx, dy, dz).normalize(); if (nx !== undefined) t.hn.set(nx, ny, nz); else t.hn.copy(REST[k].hn); t.k = sp; }
      rest(sp) { const s = Math.sin(this.t * 1.1) * 0.16, w = clamp(this.vel.length() / 4, 0, 1) * Math.sin(this.t * 5.5) * 0.5; for (const k of ARMS) { const r = REST[k], q = SIDE[k]; this.aim(k, r.tip.x, r.tip.y + s * q, r.tip.z + w * q, r.dir.x, r.dir.y, r.dir.z, sp); } this.T.roll = 0.015 * Math.sin(this.t * 0.9); this.T.iris = 0.35 + 0.1 * Math.sin(this.t * 1.7); this.T.jaw = 0.12 + 0.08 * Math.sin(this.t * 2.1); this.T.hp = 0.12; }
      limp(k) { const a = this.on.L, b = this.on.R; this.aim(a, 2.6, lerp(REST[a].tip.y, a === 'st' ? 0.75 : 0.3, k), 2.4, 0.05, -0.95, 0.3, 4); this.aim(b, -2.7, lerp(REST[b].tip.y, b === 'mo' ? 0.9 : 0.3, k), b === 'ir' ? 3.6 : 2.4, -0.1, b === 'ir' ? -0.7 : -0.95, b === 'ir' ? 0.7 : 0.3, 4); }
      rt(o, x, y, z) { const a = x - this.pos.x, b = z - this.pos.z, s = Math.sin(this.yaw), c = Math.cos(this.yaw); return o.set(a * c - b * s, y, a * s + b * c); }
      wd(o, x, y, z) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return o.set(this.pos.x + x * c + z * s, y, this.pos.z - x * s + z * c); }
      tipW(k, o) { const t = this.ps.arm[k].tip; return this.wd(o, t.x, t.y, t.z); }

      // (a lump it holds, c.k the arm: before the end of it)
      inHand(c) { const a = this.ps.arm[c.k], d = a.dir, q = c.k === 'st' ? 0.62 : 0.3; this.wd(c.p, a.tip.x + d.x * q, a.tip.y + d.y * q, a.tip.z + d.z * q); c.q.y = this.yaw + 0.4; c.q.x = this.T.pitch * 2; return c.p; }

      // ---------------------------------------------------------------- changing what it wears
      // the move wants k: true once it is on. Till then it takes off what is there and puts that on, its heart open the while
      wear(k) { const s = SLOTOF(k); if (this.on[s] === k && !this.swap) return true; if (!this.swap) this.beginSwap(s, k); this.swap.go = 1; return false; }
      beginSwap(s, k) { const S = this.ps, h = S.head[k]; this.swap = { s, nu: k, old: this.on[s], u: 0, T: NUM.swap[this.phase - 1], q: h ? h.side || 1 : SIDE[k], hp: this.hp, go: 1 }; this.same = 0; const p = this.wd(V(), s === 'H' ? 0 : SIDE[k] * 2.2, 7.5, 0); sfx('stoneGrind', p, 1.1); sfx('chain', 1.1, 0.9); sfx('hiss', p, 0.7); }
      updSwap(dt) {
        const w = this.swap; if (!w) return; const S = this.ps, T = this.T, back = !w.go && !w.seat; if (w.go) w.u += dt * this.atkRate() / w.T; else w.u += (back ? -2.2 : 1.6) * dt; w.go = 0; const u = clamp(w.u, 0, 1), e1 = ease((u - 0.12) / 0.44), e2 = ease((u - 0.28) / (SEAT - 0.28)), q = w.q, side = w.s === 'H' ? 0 : q;
        if (this.state === 'fight') { const on = ease(u / 0.14) * (1 - ease((u - 0.86) / 0.14)), j = u > SEAT ? Math.exp(-(u - SEAT) * 22) : 0; T.lid = Math.max(T.lid, on); this.look.hot = 0.9 + 1.0 * on; T.drop = 0.35 * on + 0.3 * j; T.pitch = 0.05 + 0.12 * on * (1 - j); T.tw = side * (-0.28 * on + 0.4 * j); T.roll = side * (0.1 * on - 0.14 * j); if (!side) { T.pitch = 0.05 + 0.2 * ease(u / 0.3) * (1 - ease((u - 0.5) / 0.2)) - 0.16 * j; } this.kP = u > SEAT ? 12 : 7; const o = side > 0 ? this.on.R : this.on.L; if (side) this.aim(o, -side * 3.0, 3.4, 2.6, -side * 0.3, -0.3, 0.85, 5); else { this.aim(this.on.L, 3.2, 3.0, 2.2, 0.2, -0.8, 0.5, 5); this.aim(this.on.R, -3.3, 2.8, 2.6, -0.2, -0.7, 0.6, 5); } }
        if (side) {
          const a = S.arm[w.nu], b = S.arm[w.old]; bez(b.loc, SLOT[q], LO[q], RACK[w.old].loc, e1); b.rk = e1; bez(a.loc, RACK[w.nu].loc, HI[q], SLOT[q], e2); a.rk = 1 - e2;
          const r = ease((u - SEAT) / 0.1) * (1 - ease((u - 0.9) / 0.1)); this.aim(w.nu, q * lerp(3.6, 4.2, r), lerp(3.5, 7.2, r), lerp(2.6, 3.0, r), q * 0.2, lerp(-0.4, 0.75, r), 0.6, 11); if (u < 0.3) { const t = a; t.tip.copy(this.aT[w.nu].tip); t.dir.copy(this.aT[w.nu].dir); t.hn.copy(this.aT[w.nu].hn); }
        } else { const a = S.head[w.nu], b = S.head[w.old], r = HRACK[q]; bez(b.loc, SLOT[0], T1.set(q * 2.6, 4.6, 1.3), r, e1); b.rk = e1; bez(a.loc, r, T1.set(q * 0.6, 7.6, -0.6), SLOT[0], e2); a.rk = 1 - e2; if (u > SEAT) { T.hy = 0.5 * Math.sin((u - SEAT) / (1 - SEAT) * PI * 2); T.jaw = w.nu === 'bs' ? 0.7 : 0.1; T.iris = w.nu === 'ln' ? 1 - (u - SEAT) * 2 : 0.3; } }
        if (Math.random() < dt * 26 && u > 0.1 && u < 0.9) { const s = side ? SLOT[side] : SLOT[0]; FX().sparks(this.trunkW(s, V()), null, 2, this.J.v.hot, 4); }
        if (!back && u >= SEAT && !w.seat) { w.seat = 1; this.on[w.s] = w.nu; if (!side) { S.head[w.nu].side = 0; S.head[w.old].side = q; } S.neck = this.on.H; const p = this.trunkW(side ? SLOT[side] : SLOT[0], V()), d = this.playerDistH(); FX().sparks(p, null, 26, SPARK, 9); FX().debris(p, this.J.M.grd, 6, 0.2, 5); FX().smoke(p.clone(), 3, 1.0, DUST, 0.8, 1); sfx('impact', p, 'metal'); sfx('explosion', p, 0.45); if (w.nu === 'bs') sfx('monster', p, 'roar', 0.5, 0.8); Pl().addShake(Math.max(0.04, 0.3 - d * 0.014)); } else if (!w.seat && u > 0.12 && !w.rel) { w.rel = 1; const p = this.trunkW(side ? SLOT[side] : SLOT[0], V()); FX().sparks(p, null, 12, this.J.v.hot, 6); sfx('impact', p, 'metal'); }
        // (enough harm to it while its heart lies open so, and it goes down on a knee with the change undone)
        if (!w.seat && this.act && this.state === 'fight' && this.t - this.joltAt > NUM.joltGap && w.hp - this.hp > this.maxHp * NUM.jolt) { this.joltAt = this.t; G.ui.toast(`🗿 付け替えを崩されて${this.def.name}が膝をついた！`, 'good'); this.stunned(NUM.stun); return; }
        if (w.u >= 1 || (back && w.u <= 0)) { const on = w.seat ? w.nu : w.old, off = w.seat ? w.old : w.nu; if (side) { S.arm[on].loc.copy(SLOT[side]); S.arm[on].rk = 0; S.arm[off].loc.copy(RACK[off].loc); S.arm[off].rk = 1; } else { S.head[on].loc.copy(SLOT[0]); S.head[on].rk = 0; S.head[off].loc.copy(HRACK[q]); S.head[off].rk = 1; } this.swap = null; }
      }
      trunkW(v, o) { const j = this.J.p.tor; j.updateWorldMatrix(true, false); return o.copy(v).applyMatrix4(j.matrixWorld); }
      coreW(o) { const j = this.J.p.core; j.updateWorldMatrix(true, false); return j.getWorldPosition(o); }

      // pieces of it torn off for good. rest: how high it comes to lie (none: on down through the floor); wait: how long it holds yet
      throwOff(L, v, up, rest, wait) { for (const n of L) { const q = this.ps.st[n], j = this.J.p[n]; if (q.off) continue; j.updateWorldMatrix(true, false); j.getWorldPosition(q.cp); j.getWorldQuaternion(q.cq); q.off = 1; T1.subVectors(q.cp, this.pos).setY(0); if (T1.lengthSq() < 0.05) this.fwd(T1); T1.normalize(); q.v.copy(T1).multiplyScalar(v).setY(up === undefined ? U.rand(6, 9) : up); q.w.set(U.rand(-2, 2), U.rand(-1.5, 1.5), U.rand(-2, 2)); q.rest = rest; q.wait = wait || 0; } }
      flyOff(dt) {
        for (const n of NAMES) {
          const q = this.ps.st[n]; if (q.off !== 1) continue; if (q.wait > 0) { q.wait -= dt; continue; } q.v.y -= 20 * dt; q.cp.addScaledVector(q.v, dt); q.cq.premultiply(QA.setFromEuler(EA.set(q.w.x * dt, q.w.y * dt, q.w.z * dt))); const on = this.floorUnder(q.cp.x, q.cp.z, 0), f = on ? q.rest ?? 0.3 : -99;
          if (q.cp.y < f && !(q.hit && q.rest === undefined)) { if (!q.hit) { const c = q.cp.clone().setY(0.1); FX().dust(c, UP, DUST, 12); FX().debris(c.clone().setY(0.3), this.J.M.grd, 6, 0.26, 6); sfx('impact', c, n[0] === 'i' || n === 'rack' ? 'metal' : 'stone'); Pl().addShake(0.12); } q.hit = 1; if (q.rest !== undefined) { q.cp.y = f; if (q.v.y < -3) { q.v.y *= -0.2; q.v.x *= 0.5; q.v.z *= 0.5; q.w.multiplyScalar(0.35); } else { q.v.set(0, 0, 0); q.w.set(0, 0, 0); } } }
          if (q.cp.y < -7) q.off = 2;
        }
      }

      // ---------------------------------------------------------------- the states
      // it kneels in the middle of what it is to wear; its heart wakes, and its arms and its head come up off the floor to it, one after another
      updIntro(dt) {
        const k = (this.introT += dt), T = this.T, lk = this.look, P = Pl(), S = this.ps, e = ease((k - 1.7) / 1.6); this.kP = 6; lk.hot = k < 0.5 ? 0.15 : 0.4 + 0.5 * ease((k - 0.5) / 0.6) + 0.3 * Math.sin(k * 5); lk.lamp = 0.3 * ease((k - 2.6) / 0.5);
        for (const n in SLA) T[n] = lerp(SLA[n], POSE[n], e); T.lid = ease((k - 0.5) / 0.5) * (1 - ease((k - 3.4) / 0.4)); this.ik = k;
        if (k > 0.5 && !this._s0) { this._s0 = 1; sfx('hiss', this.coreW(V()), 1); sfx('rumble', 2.5, 0.9); P.addShake(0.2); }
        ORDER.forEach(([n, t0], i) => { if (k > t0 + LAND && !(this._on >= i + 1)) { this._on = i + 1; const worn = this.on[SLOTOF(n)] === n, p = V(); (HEADS.includes(n) ? this.J.p[n + 'K'] : this.J.p[n + 'U']).getWorldPosition(p); FX().sparks(p, null, worn ? 24 : 10, worn ? SPARK : this.J.v.hot, 8); sfx('impact', p, 'metal'); if (worn) { sfx('explosion', p, 0.5); P.addShake(0.28); } } else if (k > t0 && !(this._up >= i + 1)) { this._up = i + 1; const p = V(); (HEADS.includes(n) ? this.J.p[n + 'K'] : this.J.p[n + 'F']).getWorldPosition(p); FX().dust(p.setY(0.1), UP, DUST, 14); sfx('stoneGrind', p, 0.8); } });
        if (k > ORDER[6][1] + LAND) S.neck = 'ms';
        const r = ease((k - 3.95) / 0.35) * (1 - ease((k - 5.0) / 0.45)); if (r > 0) this.roarPose(r, k);
        if (!this._s4 && k > 4.1) { this._s4 = 1; this.bellow(1.4); P.addShake(0.6); VX().nova(this.pos.clone().setY(0), 11, 0.5, { style: 'shock', dome: false, ground: 0xc8c8c4 }); G.ui.banner && G.ui.banner(this.def.name, '— 稽古なしの本番 —', true); }
        if (k > 5.4) { this.awake(); this.state = 'fight'; this.cd = 0.8; }
      }
      // (where each of them is while it comes: called once the trunk's turn is known)
      introStep() {
        const k = this.ik || 0, S = this.ps; layArms(S); ORDER.forEach(([n, t0]) => {
          const u = ease((k - t0) / LAND), h = S.head[n]; if (h) { const q = SLEEP.head[n]; h.ab = 1 - u; h.p.set(q[0], q[1] + 0.12 + 5 * Math.sin(Math.min(1, u) * PI) * (1 - u * 0.5), q[2]); return; }
          const a = S.arm[n], o = this.st0[n], on = this.on[SLOTOF(n)] === n, q = SIDE[n]; if (u > 0) { T1.copy(a.loc); bez(a.loc, T1, T2.set(q * 6, 3.4, 0), on ? SLOT[q] : RACK[n].loc, u); } if (on) { const r = this.aT[n]; a.tip.copy(o.tip).lerp(r.tip, u); a.dir.copy(o.dir).lerp(r.dir, u).normalize(); a.hn.copy(o.hn).lerp(r.hn, u); a.tip.y += Math.sin(u * PI) * 2.5; } else { a.rk = u; a.tip.copy(o.tip); a.tip.y += Math.sin(u * PI) * 2; }
        });
      }
      // both arms flung wide, its chest thrown open on its heart
      roarPose(r, k) { const T = this.T, L = this.on.L, R = this.on.R; T.pitch = lerp(T.pitch, -0.22, r); T.hp = lerp(T.hp, -0.45, r); T.lid = Math.max(T.lid, r); T.jaw = 0.8 * r; T.iris = 1; T.roll = 0.02 * Math.sin(k * 23) * r; this.look.hot = Math.max(this.look.hot, 1 + 0.9 * r); this.look.lamp = 1; this.aim(L, 5.4, 9.6, 2.0, 0.55, 0.8, 0.25, 8); this.aim(R, -5.6, 9.6, 2.0, -0.55, 0.8, 0.25, 8, 0.4, 0, 0.9); }
      bellow(v) { const p = this.pos.clone().setY(7); sfx('monster', p, 'roar', 0.36, v); sfx('stoneGrind', p, 1); sfx('rumble', 1.4, v * 0.8); }
      beginShift(n) { this.phase = n; this.endAct(true); this.state = 'shift'; this.shiftT = 0; this.ventT = 0; this._sh = 0; this.speedK = n >= 3 ? 1.2 : 1.1; G.ui.toast(n === 2 ? `🗿 ${this.def.name}の胸の板が外れた` : `🗿 ${this.def.name}の胸の半分が崩れ落ちた`, 'warn'); }
      updShift(dt) {
        const k = (this.shiftT += dt), T = this.T, P = Pl(), s = ease(k / 0.5) * (1 - ease((k - 1.0) / 0.2)), r = ease((k - 1.05) / 0.3) * (1 - ease((k - 2.3) / 0.5)); this.kP = k > 1 ? 13 : 7;
        // it folds over its own chest, its arms drawn in on it; then what was before the heart goes
        T.pitch = 0.05 + 0.45 * s; T.drop = 0.8 * s; T.hp = 0.3 * s; T.roll = 0.03 * Math.sin(k * 50) * s; this.look.hot = 0.9 + 1.5 * s + 0.6 * r; if (s > 0) { this.aim(this.on.L, 0.9, 5.0, 3.4, -0.6, -0.5, 0.4, 7); this.aim(this.on.R, -1.2, 3.6, 4.2, 0.3, -0.8, 0.5, 7); if (Math.random() < dt * 18) FX().sparks(this.coreW(V()), null, 4, this.J.v.hot, 6); } if (r > 0) this.roarPose(r, k);
        if (!this._sh && k > 1.05) { this._sh = 1; const c = this.coreW(V()); this.throwOff(this.phase === 2 ? ['lid'] : ['lid', 'blk'], 8, 6); if (this.phase === 3) { const q = this.trunkW(V(1.2, 2.2, 0.2), V()); FX().debris(q, this.J.M.grd, 34, 0.42, 10); FX().debris(q, this.J.M.pla, 14, 0.3, 9); FX().smoke(q.clone(), 8, 2, DUST, 1.5, 1.8); } FX().explosion(c, 3.2, this.J.v.hot, { decal: false }); FX().sparks(c, null, 34, SPARK, 11); FX().debris(c, this.J.M.grd, 14, 0.34, 10); VX().nova(this.pos.clone().setY(0), 13, 0.5, { style: 'shock', dome: false, ground: 0xc8c8c4 }); P.addShake(0.7); sfx('explosion', c, 1.2); sfx('breakObj', c, 'stone'); this.bellow(1.5); }
        if (k > 2.9) { this.state = 'fight'; this.recover(0.5); this.cd = 0.5; }
      }
      stunned(t) { this.endAct(true); this.ventT = 0; this.state = 'stun'; this.stunT = this.stunN = t; this.cd = NUM.cd[this.phase - 1]; sfx('monster', this.pos.clone().setY(6), 'groan', 0.5, 1); sfx('stoneGrind', this.pos.clone().setY(3), 1); this._kn = 0; }
      updStun(dt) {
        const T = this.T, k = (this.stunT -= dt), t = this.stunN - k, d = ease(t / 0.4) * ease(k / 0.5); this.kP = 8; T.drop = 1.85 * d; T.sz = -0.2 * d; T.pitch = lerp(0.05, 0.42, d) + 0.02 * Math.sin(t * 3); T.hp = 0.5 * d; T.roll = 0.05 * d; T.lid = d > 0.3 ? 1 : 0; this.look.hot = 1.4 + 0.5 * Math.sin(t * 9); this.limp(d); this.T.jaw = 0.5 * d;
        if (t > 0.35 && !this._kn) { this._kn = 1; for (const s of [-1, 1]) { const q = this.wd(V(), s, 0.1, 1.4); FX().dust(q, UP, DUST, 14); } sfx('impact', this.pos.clone(), 'stone'); Pl().addShake(0.35); } if (Math.random() < dt * 12) FX().sparks(this.coreW(V()).add(T1.set(U.rand(-0.8, 0.8), U.rand(-0.6, 0.6), 0.3)), null, 3, this.J.v.hot, 4);
        if (k <= 0) { this.state = 'fight'; this.recover(0.6); }
      }

      // ---------------------------------------------------------------- choosing
      fits(a) { const n = NEED[a.k]; return !n || this.on[SLOTOF(n)] === n; }
      choose(dh) {
        const free = !BS.bigFree || BS.bigFree(this), since = (k) => this.t - (this.lastAt[k] ?? -99);
        const list = BS.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || !a.heavy) && !(a.gap && since(a.k) < a.gap)), dh); if (!list.length) { this.cd = 0.4; return; }
        // (what it wears already, twice or so; then it is time for something else)
        const tired = this.same >= (this.phase > 2 ? 1 : 2), wt = (a) => (a.w || 1) * (a.k === this.lastK ? 0.3 : 1) * (NEED[a.k] ? (this.fits(a) ? (tired ? 0.35 : 1.8) : tired ? 2.2 : 0.7) : 1) * (a.heavy && BS.heavyMul ? BS.heavyMul() : 1); let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0]; for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } } this.startAct(pick);
      }
      startAct(spec) { this.act = Object.assign({ t: 0, step: 0 }, spec); this.lastK = spec.k; this.lastAt[spec.k] = this.t; this.ventT = 0; this.same++; }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      endAct(quiet) { const a = this.act; this.act = null; this.up = null; this.fly = null; for (const c of this.junk) if (c.mode === 'hand') c.mode = 'off'; if (a && quiet) BS.callOff(this); if (!quiet) { this.cd = NUM.cd[Math.min(2, this.phase - 1)]; if (a && a.vent) this.ventT = a.vent; } }
      end(cd) { this.endAct(true); this.cd = cd ?? NUM.cd[Math.min(2, this.phase - 1)]; } // (multiboss.js calls it on one of a group that must wait)
      runAct(dt) {
        const a = this.act, rate = this.atkRate(), need = NEED[a.k]; if (need && !a.worn) { this.face(Pl().pos, dt, 1.5); if (!this.wear(need)) return; a.worn = 1; }
        G.fx.teleK = rate; let done = false; try { a.t += dt * rate; done = this['a_' + a.k] ? this['a_' + a.k](a, dt * rate, dt) : true; } finally { G.fx.teleK = 1; }
        if (done && this.act === a) this.endAct(false);
      }
      hit(dmg, src, pos) { this.hurtPlayer(dmg, src || 'melee', pos, null); }
      fwd(o) { return (o || T1).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      push(from, h, up) { const P = Pl(), d = T4.copy(P.pos).sub(from).setY(0); if (d.lengthSq() < 0.01) this.fwd(d); d.normalize(); P.vel.addScaledVector(d, h); P.vel.y = Math.max(P.vel.y, up); }
      aside(f, si, a, b, up) { const P = Pl(); P.vel.addScaledVector(f, a).addScaledVector(T4.set(f.z, 0, -f.x), b * (si >= 0 ? 1 : -1)); P.vel.y = Math.max(P.vel.y, up); sfx('impact', P.pos.clone(), 'flesh'); }
      arenaClamp(p, m) { const w = this.world; m = m || 3; p.x = clamp(p.x, m, w.W - m); p.z = clamp(p.z, m, (w.arenaD || w.D) - m); return p; }
      floorUnder(x, z, r) { const w = this.world; if (!w.tiles || !w.floorBelow) return true; for (const [dx, dz] of r ? [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] : [[0, 0]]) if (!(w.floorBelow(x + dx, 3, z + dz) > -1)) return false; return true; }
      openLen(o, f, L, y) { const w = this.world; if (!w.raycast) return L; const h = w.raycast(T2.set(o.x, y || 1.2, o.z), f, L); return h ? Math.min(L, h.t) : L; }
      // a wall between c and the one looked at
      shut(c, y) { const w = this.world, P = Pl(); if (!w.raycast) return false; T2.set(c.x, (c.y || 0) + (y ?? 1.1) + this.floorOf(), c.z); T3.set(P.pos.x, P.pos.y + 1, P.pos.z).sub(T2); const d = T3.length(); if (d < 0.6) return false; const h = w.raycast(T2, T3.divideScalar(d), d); return !!(h && h.t < d - 0.4); }
      // a shock running out from c over the floor: o keeps where it is; called each step, true while it runs
      ringOut(o, c, R, T, r0, dmg) { const P = Pl(), rf = R * Math.min(1, o.t / T); if (o.t > T * 1.03) return false; this.area(() => { const d = hd(P.pos, c); if (!o.hitP && d > r0 && d < R && Math.abs(d - rf) < 0.85 && this.over() < 0.6 && !this.shut(c, 0.5)) { o.hitP = true; this.hit(dmg, 'aoe', c.clone()); P.vel.y = Math.max(P.vel.y, 3); } }, o, 0, { hitP: false }, 0.6); return true; }
      ringShow(c, R, T) { VX().nova(c.clone(), R, T / this.atkRate(), { style: 'shock', dome: false, ground: 0xe8d8b8, lin: true, hw: 0.8 }); }
      // a blow landing at c: what is seen and heard of it
      thud(c, r, k) { const P = Pl(), y = V(c.x, c.y + 0.4, c.z); FX().dust(c, UP, DUST, 14 + 10 * k); FX().debris(y, this.J.M.grd, 8 + 14 * k, 0.32, 9); FX().sparks(y.clone(), null, 8 + 8 * k, SPARK, 8); for (let i = 0; i < 3 + 3 * k; i++) FX().smoke(V(c.x + Math.sin(i) * r * 0.45, c.y + 0.4, c.z + Math.cos(i) * r * 0.45), 3, 1.6, DUST, 1.1, 1.3); sfx('impact', c.clone(), 'stone'); sfx('explosion', c.clone(), 0.5 + 0.7 * k); P.addShake(Math.max(0.1, 0.3 + 0.6 * k - hd(P.pos, c) * 0.03)); }
      spot(near, far, m) { const P = Pl(), dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1, R = clamp(d, near, far), c = this.arenaClamp(V(this.pos.x + dx / d * R, 0, this.pos.z + dz / d * R), m || 1.5); c.y = this.landY(c); return c; }

      // ---------------------------------------------------------------- the attacks
      // slam: the stone fist lifted over it, and down on the circle; the shock of it runs out over the floor (out of the circle, then jump)
      a_slam(a, dt, rdt) {
        const T = this.T, P = Pl(), W = a.n > 1 ? 1.05 : a.wind, HT = 0.18, o = this.on.R; if (!a.c) { a.c = this.spot(4.0, 7.6); a.tc = this.mark(a.c.clone(), a.r, W + HT, COL.phys, 2.8); sfx('stoneGrind', this.pos.clone().setY(6), 1); } const c = this.rt(T3, a.c.x, a.c.y, a.c.z), cx = c.x, cy = c.y, cz = c.z; this.aim(o, -3.6, 3.4, 1.0, -0.4, -0.6, 0.5, 5);
        if (a.t < W) { this.face(a.c, rdt, 3); const e = ease(a.t / W * 1.25); T.tw = 0.34 * e; T.pitch = lerp(0.05, -0.2, e); T.drop = 0.5 * e; T.sz = -0.35 * e; T.hp = 0.2; this.aim('st', 2.7, lerp(4, 11.4, e), lerp(2, -0.4, e), 0.05, 1, lerp(0.4, -0.25, e), 8); this.look.hot = 0.9 + 0.3 * e; return false; }
        const u = a.t - W, q = Math.min(1, u / HT); this.kP = 24; T.tw = -0.3; T.pitch = 0.42; T.drop = 0.9; T.sz = 0.7; T.hp = -0.2; this.aim('st', lerp(2.7, cx, q), lerp(11.4, cy + 0.06, q * q), lerp(-0.4, cz, Math.sqrt(q)), 0, -1, lerp(0.9, 0.22, q), 60); if (!a.sw) { a.sw = 1; sfx('whoosh', 0.4, 1.5); } if (u < HT) return false;
        const down = u - HT; if (!a.land) { a.land = 1; a.ro = { t: 0, hitP: false }; this.ringShow(a.c, a.ring, 0.75); VX().quake && VX().quake(a.c.clone(), a.r, this.fwd(T1).clone()); this.thud(a.c, a.r, 1); this.area(() => { if (hd(P.pos, a.c) < a.r && this.felt(a.c, a.r, 3)) { this.hit(a.dmg, 'aoe', a.c.clone()); this.push(a.c, 9, 5); a.ro.hitP = true; } }, a.ro, 0, { hitP: false }); }
        a.ro.t = down; if (!a.ro.out) a.ro.out = !this.ringOut(a.ro, a.c, a.ring, 0.75, a.r, NUM.dmg.ring);
        if (a.ro.out && down > 0.8 && (a.n || 1) < (this.phase >= 3 ? 2 : 1)) { a.n = 2; a.t = 0; a.c = null; a.land = a.sw = 0; return false; } if (down > 0.65) { this.kP = 4; const e = ease((down - 0.65) / 0.5); T.pitch = lerp(0.42, 0.05, e); T.drop = lerp(0.9, 0, e); T.sz = lerp(0.7, 0, e); T.tw = -0.3 * (1 - e); this.aim('st', lerp(cx, 3.1, e), lerp(cy + 0.3, 1.5, e), lerp(cz, 2.3, e), 0.05, -0.95, 0.3, 7); } return down > a.rec && a.ro.out;
      }
      // swipe: the iron blade drawn back to its right and round across all before it, low (jump it). In its last form it comes back
      a_swipe(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? 0.9 : a.wind, SW = 0.52, fy = this.swingY(a, W), d = a.dir || (a.dir = 1), R = a.r - 0.35; this.aim(this.on.L, 3.4, 4.2, 1.0, 0.5, -0.5, 0.5, 5);
        const set = (th, e, sp) => { const s = Math.sin(th), c = Math.cos(th); T.tw = clamp(th * 0.55, -0.9, 0.8) * e; T.pitch = 0.05 + 0.24 * e; T.drop = 1.1 * e; T.roll = -th * 0.04 * e; T.sz = 0.3 * e; T.hy = -T.tw * 0.5; this.aim('ir', s * R, fy + lerp(3.0, 0.42, e), c * R, s, -0.12, c, sp, 0, d, 0); };
        if (a.t < W) { this.face(P.pos, rdt, a.t < W - 0.35 ? 2.6 : 0.4); set(-d * 1.75, ease(a.t / W * 1.3), a.n > 1 ? 13 : 7); if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(fy), a.r, W - a.t, COL.phys, [this.yaw, 1.3]); sfx('chain', 0.9, 0.8); sfx('stoneGrind', this.pos.clone().setY(3), 0.6); } else G.fx.teleMove(a.tc, this.pos.clone().setY(fy), this.yaw); this.blade(); return false; }
        const s = (a.t - W) / SW;
        if (s <= 1.1) {
          this.kP = 20; set(d * lerp(-1.75, 1.55, ease(s)), 1, 70); if (!a.sw) { a.sw = 1; sfx('whoosh', 0.5, 1.6); } this.blade(); const q = this.bl;
          this.each(a, a.n || 1, { hitP: false }, () => { if (a.hitP || !this.swept(a, 0.72) || hd(P.pos, this.pos) > a.r || this.shut(this.pos, 1.2)) return; for (let i = 0; i < 5; i++) { const g = i / 4; for (let j = 0; j <= 10; j++) { const h = j / 10, x = lerp(lerp(q[2].x, q[0].x, g), lerp(q[3].x, q[1].x, g), h), z = lerp(lerp(q[2].z, q[0].z, g), lerp(q[3].z, q[1].z, g), h); if (Math.hypot(P.pos.x - x, P.pos.z - z) < 0.75) { a.hitP = true; this.hit(a.dmg, 'melee', q[1].clone().setY(1)); const r = this.dirTo(P.pos); P.vel.addScaledVector(r, 6); P.vel.x += r.z * 9 * d; P.vel.z -= r.x * 9 * d; P.vel.y = Math.max(P.vel.y, 4.5); sfx('impact', P.pos.clone(), 'flesh'); return; } } } });
          const c = q[1].clone().setY(fy + 0.1); FX().dust(c, UP, DUST, 3); if (Math.random() < 0.7) FX().sparks(c, null, 3, SPARK, 5); return false;
        }
        if ((a.n || 1) < (this.phase >= 3 ? 2 : 1)) { a.n = (a.n || 1) + 1; a.t = 0; a.dir = -d; a.tc = null; a.hitP = false; a.sw = 0; a.fy = undefined; return false; } const e = ease((s - 1.1) / 1.2); if (e < 0.5) { set(d * 1.55, 1 - e, 6); } return a.t > W + SW + a.rec;
      }
      // (the blade's two ends on the floor's plan, and where they were the step before)
      blade() { const q = this.bl || (this.bl = [V(), V(), V(), V()]), t = this.ps.arm.ir; q[2].copy(q[0]); q[3].copy(q[1]); this.wd(q[1], t.tip.x, t.tip.y, t.tip.z); this.wd(q[0], t.tip.x - t.dir.x * 4.3, t.tip.y - t.dir.y * 4.3, t.tip.z - t.dir.z * 4.3); }
      line(a, l0, l1, hw, y) { const P = Pl(), x = P.pos.x - a.o.x, z = P.pos.z - a.o.z, al = x * a.f.x + z * a.f.z, si = x * a.f.z - z * a.f.x; return al > l0 && al < l1 && Math.abs(si) < hw && P.pos.y < y ? (si || 1e-3) : 0; }
      // thrust: the bone arm drawn back to its shoulder and shot out along the line, coming apart to reach (off it to the side); as often as its form is high
      a_thrust(a, dt, rdt) {
        const P = Pl(), T = this.T, n = a.n || 1, N = this.phase, W = n > 1 ? 0.88 : a.wind, LK = 0.5, SN = 0.13; this.aim(this.on.R, -3.6, 3.2, 1.6, -0.3, -0.6, 0.6, 5);
        if (a.t < W) { const e = ease(a.t / (W * 0.75)); if (a.t < W - LK) this.face(P.pos, rdt, 5); else if (!a.f) { a.f = this.fwd(V()); a.o = this.pos.clone().setY(0); a.y = this.floorOf(); a.L = Math.min(a.len, this.openLen(a.o, a.f, a.len, a.y + 1.2) + 0.3); G.fx.teleLine(a.o.clone().addScaledVector(a.f, 2.6), a.o.clone().addScaledVector(a.f, a.L), a.wid, W - a.t, COL.phys); sfx('chain', 0.6, 1.3); } T.tw = -0.5 * e; T.pitch = 0.1; T.sz = -0.4 * e; T.drop = 0.5 * e; T.hy = 0.45 * e; this.aim('bn', lerp(2.7, 3.3, e), lerp(3, 7.0, e), lerp(4.6, 2.9, e), -0.08, -0.2, 1, 10); return false; }
        const s = a.t - W, g = ease(s / SN), b = ease((s - 0.32) / 0.35), D = a.L - 0.1; this.kP = 24; T.tw = lerp(-0.5, 0.5, g) * (1 - b * 0.6); T.pitch = 0.1 + 0.34 * g * (1 - b); T.sz = lerp(-0.4, 0.9, g) * (1 - b); T.drop = 0.5 + 0.5 * g * (1 - b); T.hy = -0.35 * g * (1 - b); this.aim('bn', lerp(3.3, 0, g) + 2.5 * b, lerp(7.0, 1.0 + a.y, g) + 2.2 * b, lerp(2.9, D, g) - (D - 4) * b, 0, -0.14, 1, b > 0 ? 9 : 60);
        if (!a.go) { a.go = 1; sfx('whoosh', 0.3, 1.6); } if (s > SN && !a.cl) { a.cl = 1; const c = this.tipW('bn', V()); sfx('impact', c, 'stone'); FX().sparks(c, null, 14, SPARK, 7); FX().dust(c.clone().setY(0.2), UP, DUST, 8); P.addShake(Math.max(0.05, 0.3 - hd(P.pos, c) * 0.03)); }
        if (s < SN + 0.1) this.each(a, n, { hitP: false }, () => { if (a.hitP || this.shut(a.o, 1.2)) return; const si = this.line(a, 2.6, Math.min(a.L, 3.5 + (a.L - 3.5) * g + 0.5), a.wid / 2, a.y + 2.6); if (si) { a.hitP = true; this.hit(a.dmg, 'melee', this.tipW('bn', V())); this.aside(a.f, si, 6, 6, 4); } });
        if (s > 0.5 && n < N) { a.n = n + 1; a.t = 0; a.f = null; a.go = a.cl = 0; a.hitP = false; return false; } return s > 0.5 + a.rec;
      }
      // cast: lumps of blocks pressed in the mould and shot up out of it in an arc (out of the circles)
      a_cast(a, dt, rdt) {
        const P = Pl(), T = this.T, N = this.phase + 1, CY = 1.0, W = a.wind, i = Math.floor((a.t - W) / CY), k = a.t - W - i * CY; this.face(P.pos, rdt, 2.4); this.aim(this.on.L, 1.0, 4.9, 4.4, -0.75, -0.2, 0.5, 5); T.drop = 0.5; if (!a.s) { a.s = 1; sfx('stoneGrind', this.pos.clone().setY(5), 0.9); sfx('chain', 0.8, 0.8); }
        const fire = a.t > W && i < N ? Math.exp(-k * 7) : 0, e = ease(a.t / W), m = a.t > W && i < N - 1 ? ease((k - 0.45) / 0.5) * 0.25 : 0; T.pitch = -0.1 * e - 0.12 * fire; T.tw = 0.3 * e - 0.25 * fire; T.sz = -0.45 * fire; this.kP = fire > 0.3 ? 20 : 7; this.aim('mo', -2.5, lerp(3, 7.0, e) - 0.5 * fire + m, lerp(3.6, 5.2, e) - 1.5 * fire - m, 0.08, lerp(0, 0.6, e) + 0.3 * fire, 0.8, fire > 0.3 ? 26 : 9);
        if (a.t > W && i < N && a.g !== i) { a.g = i; const c = this.junk.find((q) => q.mode === 'off'); if (c) { const to = P.pos.clone().setY(0).addScaledVector(T4.copy(P.vel).setY(0), i % 2 ? 0.3 : 0.08); this.arenaClamp(to, 1.5); to.y = this.landY(to); const fr = this.tipW('mo', V()); c.mode = 'fly'; c.fr = fr; c.p.copy(fr); c.q.set(0, this.yaw, 0); c.to = to; c.t = 0; c.T = a.air; c.arc = this.world.arcRoom ? this.world.arcRoom(fr, to, 3.5, 0.6, 0.4) : 3.5; c.dmg = a.dmg; c.r = a.r; c.tc = this.mark(to.clone(), a.r, a.air, COL.phys, 3); if (BS.loose) BS.loose(c.tc); FX().smoke(fr.clone(), 5, 1.2, DUST, 1.2, 1.0); FX().debris(fr.clone(), this.J.M.grd, 6, 0.2, 7); FX().sparks(fr.clone(), null, 8, SPARK, 8); sfx('explosion', fr, 0.7); sfx('whoosh', 0.5, 1.2); P.addShake(Math.max(0.03, 0.2 - this.playerDistH() * 0.008)); } }
        return a.t > W + N * CY + a.rec;
      }
      updJunk(dt) {
        const P = Pl(), rate = this.atkRate();
        for (const c of this.junk) {
          if (c.mode === 'off') { c.p.y = GONE; continue; } if (c.mode === 'hand') continue; const was = T1.copy(c.p); c.t += dt * rate; const u = Math.min(1, c.t / c.T); c.p.lerpVectors(c.fr, c.to, u); c.p.y += 4 * u * (1 - u) * c.arc; c.q.x += dt * 4; c.q.z += dt * 2.4; const d = T2.subVectors(c.p, was), l = d.length(); let stop = u >= 1;
          if (!stop && c.t > 0.15 && l > 1e-3 && this.world.raycast) { const h = this.world.raycast(was, d.multiplyScalar(1 / l), l + 0.15); if (h) { stop = true; c.p.copy(h.point); } } if (Math.random() < 0.3) FX().smoke(c.p.clone(), 1, 0.5, DUST, 0.2, 0.6);
          if (stop) { const q = c.p.clone(), r = c.r; if (hd(q, c.to) > 0.8) G.fx.endTelegraph(c.tc); this.thud(q, r, 0.35); FX().debris(q.clone().setY(q.y + 0.5), this.J.M.grd, 14, 0.38, 8); VX().nova(q.clone(), r, 0.18, { style: 'shock', dome: false, ground: 0xe8d8b8, clip: q.y > 0.2 && BS.topBox ? BS.topBox(q.x, q.y, q.z) : null }); this.area(() => { if (hd(P.pos, q) < r && this.felt(q, r, 3) && !this.shut(q, 0.7)) { this.hit(c.dmg, 'aoe', q.clone()); this.push(q, 7, 3.5); } }); c.mode = 'off'; c.p.y = GONE; }
        }
      }
      // gaze: the lamp let down on its neck to the height of a head, and its beam drawn across the hall (crouch under it). In its last form back again
      a_gaze(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? 0.85 : a.wind, SW = 1.15, HF = 1.2, d = a.dir || (a.dir = Math.random() < 0.5 ? -1 : 1), h = this.ps.head.ln, LZ = 4.6, fy = this.swingY(a, W), y = fy + 1.62, dn = ease(a.n > 1 ? 1 : a.t / (W * 0.6)), out = a.t > W + SW && (a.n || 1) >= (this.phase >= 3 ? 2 : 1), up = out ? ease((a.t - W - SW) / 0.6) : 0, s = clamp((a.t - W) / SW, 0, 1), th = d * lerp(-HF, HF, s);
        const l = dn * (1 - up); T.drop = 1.5 * l; T.pitch = 0.05 + 0.5 * l; T.sz = -0.5 * l; T.tw = th * 0.2 * l; this.kP = 7; this.aim(this.on.L, 3.6, 0.9, 3.4, 0.3, -0.9, 0.3, 6); this.aim(this.on.R, -3.6, this.on.R === 'mo' ? 1.1 : 0.5, 3.4, -0.3, -0.8, 0.4, 6); T.iris = a.t < W ? lerp(0.5, 0, ease(a.t / W)) : 1; this.look.lamp = a.t < W ? 0.5 + 0.9 * ease(a.t / W) : out ? 0.8 : 1.9;
        h.ab = l; h.p.set(0, y - 0.95 + (1 - dn) * 2, LZ); h.q.setFromEuler(EA.set(0, a.t < W ? th * ease(a.t / W) : th, 0)); this.fly = 'ln';
        const o = this.wd(a.o || (a.o = V()), 0, 0, LZ + 0); if (a.t < W) { this.face(P.pos, rdt, a.t < W - 0.5 ? 2 : 0); if (!a.tc) { a.tc = G.fx.telegraph(o.clone().setY(fy), a.r, W - a.t, COL.duck, [this.yaw, HF]); sfx('lanceCharge', W / this.atkRate()); sfx('chain', 0.7, 1.1); } else G.fx.teleMove(a.tc, o.clone().setY(fy), this.yaw); a.th = th; return false; }
        if (a.t <= W + SW) {
          const an = this.yaw + th, f = T1.set(Math.sin(an), 0, Math.cos(an)), L = this.openLen(o, f, a.r, y); Object.assign(this.ray, { on: 1, y, a: th, l: L, x: 0, z: LZ }); if (!a.sw) { a.sw = 1; sfx('lanceHit', o.clone().setY(y)); sfx('whoosh', 0.8, 1.3); sfx('hiss', o.clone().setY(1.5), 1.2); } const e = V(o.x + f.x * (L - 0.1), y, o.z + f.z * (L - 0.1)); if (L < a.r - 0.2) { FX().sparks(e, null, 3, this.J.v.lamp, 6); if (Math.random() < 0.5) FX().smoke(e, 1, 0.8, SOOT, 0.5, 0.8); }
          const t0 = Math.min(a.th, th), t1 = Math.max(a.th, th); a.th = th; this.each(a, a.n || 1, { hitP: false }, () => { if (a.hitP) return; const dx = P.pos.x - o.x, dz = P.pos.z - o.z, D = Math.hypot(dx, dz), b = U.wrapAngle(Math.atan2(dx, dz) - this.yaw), m = Math.asin(Math.min(1, 0.5 / Math.max(D, 0.6))), top = P.pos.y + (P.crouching ? 1.12 : 1.7); if (D < 0.7 || D > a.r || b < t0 - m || b > t1 + m || top < y - 0.28 || P.pos.y > y + 0.28 || this.shut(o, y)) return; a.hitP = true; this.hit(a.dmg, 'beam', o.clone().setY(y)); this.push(o, 7, 3); }); return false;
        }
        if (!out) { a.n = 2; a.t = 0; a.dir = -d; a.tc = null; a.hitP = false; a.sw = 0; a.fy = undefined; return false; } return a.t > W + SW + a.rec;
      }
      // bite: the skull leaves its neck and goes along the line with its jaws wide, snaps, and comes back over the heads (off it to the side)
      a_bite(a, dt, rdt) {
        const P = Pl(), T = this.T, n = a.n || 1, N = this.phase, W = n > 1 ? 0.95 : a.wind, LK = 0.55, OUT = 0.42, BK = 0.55, h = this.ps.head.bs; this.aim(this.on.L, 4.2, 3.4, 1.4, 0.5, -0.6, 0.3, 5); this.aim(this.on.R, -4.2, 3.4, 1.4, -0.5, -0.6, 0.3, 5);
        if (a.t < W) { const e = ease(a.t / W * 1.2); if (a.t < W - LK) this.face(P.pos, rdt, 4.5); else if (!a.f) { a.f = this.fwd(V()); a.o = this.pos.clone().setY(0); a.y = this.floorOf(); a.L = Math.min(a.len, this.openLen(a.o, a.f, a.len, a.y + 1.2) - 0.4); G.fx.teleLine(a.o.clone().addScaledVector(a.f, 2.4), a.o.clone().addScaledVector(a.f, a.L), a.wid, W - a.t, COL.phys); sfx('monster', this.pos.clone().setY(8), 'roar', 0.7, 0.9); } T.pitch = 0.05 - 0.25 * e; T.drop = 0.5 * e; T.hp = -0.3 * e; T.jaw = 0.75 * e; T.sz = -0.3 * e; T.hr = 0.03 * Math.sin(a.t * 40) * e; return false; }
        const s = a.t - W, D = a.L - 1.5; this.kP = 16; T.pitch = s < OUT ? 0.4 : lerp(0.4, 0.05, ease((s - OUT) / BK)); T.sz = s < OUT ? 0.5 : 0; this.ps.neck = null; this.fly = 'bs'; h.ab = 1; const y0 = 8.0; h.q.setFromEuler(EA.set(0, 0, 0)); if (!a.go) { a.go = 1; a.h0 = h.ab0 = 0; sfx('whoosh', 0.45, 1.6); FX().sparks(this.trunkW(SLOT[0], V()), null, 16, this.J.v.hot, 7); }
        if (s < OUT) {
          const u = s / OUT, g = Math.min(1, u * 1.02), z = lerp(0.9, D, g), y = lerp(y0, a.y + 0.12, ease(u / 0.3)); h.p.set(0, y, z); T.jaw = u > 0.85 ? 0.02 : 0.95; h.q.setFromEuler(EA.set(u < 0.3 ? 0.9 * Math.sin(u / 0.3 * PI) : 0, 0, 0.1 * Math.sin(s * 30))); const c = this.wd(V(), 0, a.y + 0.15, z); if (u > 0.25) { FX().dust(c, UP, DUST, 3); FX().debris(c.clone(), this.J.M.grd, 1, 0.16, 5); }
          if (u > 0.2) this.each(a, n, { hitP: false }, () => { if (a.hitP || this.shut(a.o, 1.2)) return; const si = this.line(a, Math.max(2.4, z - 2.6), Math.min(a.L, z + 1.8), a.wid / 2 - 0.05, a.y + 2.1); if (si) { a.hitP = true; this.hit(a.dmg, 'melee', c.setY(a.y + 1)); this.aside(a.f, si, 8, 7, 5); } }); return false;
        }
        if (!a.cl) { a.cl = 1; const c = this.wd(V(), 0, 0.8, D + 1.2); sfx('impact', c, 'stone'); FX().sparks(c, null, 12, SPARK, 6); P.addShake(Math.max(0.05, 0.4 - hd(P.pos, c) * 0.03)); }
        const b = ease((s - OUT - 0.12) / BK), m = Math.sin(b * PI) * 3.2; T.jaw = 0.05; h.p.set(0, lerp(a.y + 0.12, y0, b) + m * (1 - b * 0.4), lerp(D, 0.5, b)); h.q.setFromEuler(EA.set(-0.5 * Math.sin(b * PI), b < 1 ? PI * 2 * b : 0, 0)); if (b < 1) return false; h.ab = 0; this.ps.neck = 'bs'; if (!a.bk) { a.bk = 1; const p = this.trunkW(SLOT[0], V()); sfx('impact', p, 'metal'); FX().sparks(p, null, 12, SPARK, 6); }
        if (n < N) { a.n = n + 1; a.t = 0; a.f = null; a.go = a.cl = a.bk = 0; a.hitP = false; return false; } return s > OUT + BK + 0.12 + a.rec;
      }
      // grid: the face of plaster lays the floor out in squares, and every other one of them is pushed up out of it; then the rest (stand on one that
      // is dark, and change over). Where there is no floor there is no square
      a_grid(a, dt, rdt) {
        const P = Pl(), T = this.T, N = this.phase, W = a.wv ? 1.2 : a.wind, UPT = 0.12, HOLD = 0.3, DN = 0.3, g = this.gr, w = a.wv || 0; if (!a.c) { a.c = this.arenaClamp(V(P.pos.x, 0, P.pos.z), 4); g.x = a.c.x; g.z = a.c.z; a.o0 = Math.random() < 0.5 ? 0 : 1; } this.face(P.pos, rdt, 1.5);
        if (!a.tc) { a.tc = []; g.w = a.o0 + w; for (let i = 0; i < CN; i++) for (let j = 0; j < CN; j++) { if (!cellOn(i, j, g.w)) continue; const c = cellAt(V(), a.c, i, j); if (!floored(this.world, c.x, c.z)) continue; const q = CELL / 2 - 0.06; a.tc.push(G.fx.teleLine(V(c.x, 0, c.z - q), V(c.x, 0, c.z + q), q * 2, W - a.t, COL.phys)); } sfx('stoneGrind', a.c.clone(), 0.9); sfx('rumble', W, 0.5); }
        const s = a.t - W, e = ease(a.t / W * 1.2), L = this.on.L, R = this.on.R; if (s < 0) { T.pitch = 0.05 - 0.14 * e; T.hp = 0.3; T.hr = 0.14 * Math.sin(a.t * 3); this.aim(L, 3.9, lerp(3, 5.2, e), 4.4, 0.25, -0.2, 0.9, 6); this.aim(R, -3.9, lerp(3, 5.2, e), 4.4, -0.25, -0.2, 0.9, 6); this.look.hot = 0.9 + 0.7 * e; g.h = 0.02 * e * (0.6 + 0.4 * Math.sin(a.t * 30)); return false; }
        this.kP = 18; T.pitch = -0.16; T.hp = -0.15; this.aim(L, 4.4, 10.2, 3.4, 0.3, 0.9, 0.3, 24); this.aim(R, -4.4, 10.2, 3.4, -0.3, 0.9, 0.3, 24); g.h = s < UPT ? Math.sqrt(s / UPT) : s < UPT + HOLD ? 1 : 1 - ease((s - UPT - HOLD) / DN);
        if (!a.up) { a.up = 1; for (let i = 0; i < CN; i++) for (let j = 0; j < CN; j++) if (cellOn(i, j, g.w)) { const c = cellAt(V(), a.c, i, j); if (!floored(this.world, c.x, c.z)) continue; FX().dust(c.setY(0.1), UP, DUST, 4); if ((i + j * 3) % 4 === 0) FX().debris(c.clone().setY(0.4), this.J.M.grd, 4, 0.24, 8); } sfx('explosion', a.c.clone(), 1.1); sfx('impact', a.c.clone(), 'stone'); P.addShake(Math.max(0.15, 0.7 - hd(P.pos, a.c) * 0.03)); }
        if (s < UPT + 0.06) this.each(a, w + 1, { hitP: false }, () => { if (a.hitP || P.pos.y > 2.2) return; const i = Math.round((P.pos.x - a.c.x) / CELL + (CN - 1) / 2), j = Math.round((P.pos.z - a.c.z) / CELL + (CN - 1) / 2); if (i < 0 || j < 0 || i >= CN || j >= CN || !cellOn(i, j, g.w)) return; const c = cellAt(T2, a.c, i, j), m = CELL / 2 - 0.1; if (Math.abs(P.pos.x - c.x) > m || Math.abs(P.pos.z - c.z) > m || !floored(this.world, c.x, c.z)) return; a.hitP = true; this.hit(a.dmg, 'aoe', c.clone()); P.vel.y = Math.max(P.vel.y, 9); });
        if (s < UPT + HOLD + DN) return false; g.h = 0; if (w + 1 < N) { a.wv = w + 1; a.t = 0; a.tc = null; a.up = 0; a.hitP = false; return false; } this.kP = 5; this.rest(4); T.pitch = 0.05; return s > UPT + HOLD + DN + a.rec;
      }
      // stomp: the statue's leg lifted, and down with all its weight (get away from it). In its last form twice
      a_stomp(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? 1.2 : a.wind, HT = 0.13; if (!a.tc) { a.c = this.pos.clone().setY(0); a.tc = this.mark(a.c.clone(), a.r, W + HT, COL.phys, 3.2); sfx('stoneGrind', this.pos.clone().setY(3), 0.9); } this.aim(this.on.L, 4.8, 5.4, 1.6, 0.7, -0.1, 0.5, 6); this.aim(this.on.R, -4.8, 5.8, 0.6, -0.8, 0, 0.4, 6);
        if (a.t < W) { const e = ease(a.t / W * 1.15); this.up = { i: 1, y: 2.5 * e, z: 1.3 * e, p: -0.3 * e }; T.sx = 0.75 * e; T.roll = -0.14 * e; T.pitch = -0.12 * e; T.hp = 0.4; return false; }
        const s = a.t - W; this.kP = 24; if (s < HT) { const q = 1 - (s / HT) ** 2; this.up = { i: 1, y: 2.5 * q, z: 0.8, p: 0 }; T.sx = -0.3; T.drop = 0.5; T.pitch = 0.2; return false; }
        if (!a.land) { a.land = 1; this.up = { i: 1, y: 0, z: 0.8, p: 0 }; const c = a.c.clone(); VX().quake && VX().quake(c.clone(), a.r, this.fwd(T1).clone()); VX().nova(c.clone(), a.r, 0.2, { style: 'shock', dome: false, ground: 0xe8d8b8 }); this.thud(c, a.r, 0.9); this.area(() => { if (hd(P.pos, a.c) < a.r && P.pos.y < 3 && !this.shut(a.c, 1.2)) { this.hit(a.dmg, 'aoe', a.c.clone()); this.push(a.c, 11, 5); } }); }
        T.drop = 0.9 * Math.exp(-(s - HT) * 4); T.pitch = 0.05 + 0.2 * Math.exp(-(s - HT) * 4); if (s > HT + 0.45) this.up = null; if (s > HT + 0.5 && this.phase >= 3 && (a.n || 1) < 2) { a.n = 2; a.t = 0; a.tc = null; a.land = 0; return false; } return s > HT + a.rec;
      }
      // all: everything it has at once - what it wears and what hangs on its back strike one after another where the one it fights stands (keep out of the
      // circles), and then all of it together (out of the great one, and jump). It is spent after, its heart open
      a_all(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, GP = 0.62, LD = 1.0, NB = 6, S = this.ps, L = this.on.L, R = this.on.R, xL = L === 'st' ? 'bn' : 'st', xR = R === 'ir' ? 'mo' : 'ir', who = [L, R, xL, xR, L, R], tb = W + LD + (NB - 1) * GP, HT = 0.18, BIG = tb + 1.6; a.B = a.B || []; if (!a.s) { a.s = 1; this.bellow(1.2); sfx('chain', 1.6, 1); }
        this.face(a.big || P.pos, rdt, 2.2); this.look.hot = 1.5; this.look.lamp = 1.2; T.pitch = 0.12; T.drop = 0.7; T.hp = 0.1; this.kP = 8; const ready = (k, q) => { const n = SIDE[k] * (q ? 5.2 : 3.4); this.aim(k, n, q ? 11.5 : 10.4, q ? 0.5 : 2.2, SIDE[k] * 0.25, 0.9, 0.35, 9, 1, 0, 0); };
        for (const k of ARMS) { const q = k === xL || k === xR; ready(k, q); if (q) S.arm[k].rk = a.t > BIG + 0.5 ? ease((a.t - BIG - 0.5) / 0.7) : 1 - ease(a.t / W); }
        for (let i = a.B.length; i < NB && a.t >= W + i * GP; i++) { const c = this.spot(3.6, 10.2); a.B.push({ c, at: W + i * GP + LD, k: who[i] }); this.mark(c.clone(), a.r, LD, COL.phys, 2.8); }
        for (const b of a.B) { const q = a.t - b.at; if (q > -HT && q < 0.3) { const c = this.rt(T3, b.c.x, b.c.y, b.c.z), u = clamp((q + HT) / HT, 0, 1), s = SIDE[b.k]; this.aim(b.k, lerp(s * 4, c.x, u), lerp(10, c.y + 0.1, u * u), lerp(2, c.z, u), 0, -1, lerp(0.8, 0.25, u), 45, 1, 0, 0); T.tw = -s * 0.35; T.pitch = 0.34; if (!b.w) { b.w = 1; sfx('whoosh', 0.3, 1.5); } } if (q >= 0 && !b.hit) { b.hit = 1; this.thud(b.c, a.r, 0.5); VX().nova(b.c.clone(), a.r, 0.18, { style: 'shock', dome: false, ground: 0xe8d8b8 }); this.area(() => { if (hd(P.pos, b.c) < a.r && this.felt(b.c, a.r, 3)) { this.hit(a.dmg, 'aoe', b.c.clone()); this.push(b.c, 7, 4); } }); } }
        if (a.t > tb + 0.15 && !a.big) { a.big = this.spot(5, 8.2); this.mark(a.big.clone(), a.rb, BIG - a.t, COL.phys, 3.4); sfx('stoneGrind', this.pos.clone().setY(6), 1.2); } if (a.t < BIG - HT) { if (a.big) { T.pitch = -0.2; T.sz = -0.4; } return false; }
        const c = this.rt(T3, a.big.x, a.big.y, a.big.z), q = a.t - BIG, u = clamp((q + HT) / HT, 0, 1), bk = ease((q - 0.5) / 0.6), cx = c.x, cy = c.y, cz = c.z; this.kP = 22; T.pitch = lerp(0.45, 0.25, bk); T.drop = 1.2; T.sz = 0.6 * (1 - bk); if (q < 0.55) for (const k of ARMS) { const s = SIDE[k], x = k === xL || k === xR ? 2.6 : 1.3; this.aim(k, lerp(s * 4, cx + s * x, u), lerp(11, cy + 0.1, u * u), lerp(1, cz + (x > 2 ? -0.6 : 0.8), u), 0, -1, 0.25, 55, 1, 0, 0); } else this.limp(bk); if (q < 0) return false;
        if (!a.land) { a.land = 1; a.ro = { t: 0, hitP: false }; this.ringShow(a.big, a.ring, 0.95); VX().quake && VX().quake(a.big.clone(), a.rb, this.fwd(T1).clone()); this.thud(a.big, a.rb, 1.3); this.area(() => { if (hd(P.pos, a.big) < a.rb && this.felt(a.big, a.rb, 3)) { this.hit(NUM.dmg.last, 'aoe', a.big.clone()); this.push(a.big, 11, 6); a.ro.hitP = true; } }, a.ro, 0, { hitP: false }); } a.ro.t = q; if (!a.ro.out) a.ro.out = !this.ringOut(a.ro, a.big, a.ring, 0.95, a.rb, NUM.dmg.ring); return q > a.rec && a.ro.out;
      }

      // ---------------------------------------------------------------- the body in motion
      animate(dt) {
        const T = this.T, A = this.A, J = this.J, S = this.ps, k = this.kP, lk = this.look; for (const n of KEYS) A[n] = dt > 0 ? damp(A[n], T[n], n === 'jaw' || n === 'lid' ? Math.max(k, 10) : k, dt) : A[n];
        if (this.state === 'intro') this.introStep(); else for (const n of ARMS) { const a = S.arm[n], t = this.aT[n], f = dt > 0 ? 1 - Math.exp(-t.k * dt) : 0; a.tip.lerp(t.tip, f); a.dir.lerp(t.dir, f); if (a.dir.lengthSq() < 0.03) a.dir.z += 0.3; a.dir.normalize(); a.hn.lerp(t.hn, f); if (a.hn.lengthSq() < 0.03) a.hn.x += 0.3; if (a.rk > 0 && !this.swap && !(this.act && this.act.k === 'all')) { a.rk = Math.min(1, a.rk + dt * 2); if (a.rk >= 1) a.tip.copy(t.tip); } }
        if (this.state !== 'intro' && !this.dead) for (const n of HEADS) { const h = S.head[n]; if (h.ab > 0 && this.fly !== n) { h.ab = Math.max(0, h.ab - dt * 3); } } if (this.state !== 'intro' && !this.dead && this.fly !== 'bs' && !this.swap) S.neck = this.on.H;
        S.yaw = this.yaw; S.spin = (S.spin + dt * (0.5 + lk.hot * 1.4)) % (PI * 20); poseBody(J, S);
        const root = this.root, c = Math.cos(this.yaw), s = Math.sin(this.yaw); for (const o of this.junk) { if (o.mode === 'hand') this.inHand(o); o.n.visible = o.mode !== 'off'; const x = o.p.x - root.position.x, z = o.p.z - root.position.z; o.n.position.set(x * c - z * s, o.p.y, x * s + z * c); o.n.rotation.set(o.q.x, o.q.y - this.yaw, o.q.z); }
        const r = this.ray; J.ray.visible = !!r.on; if (r.on) { J.ray.position.set(r.x + Math.sin(r.a) * 0.75, r.y, r.z + Math.cos(r.a) * 0.75); J.ray.rotation.set(0, r.a, 0); J.ray.scale.set(1, 1, Math.max(0.1, r.l - 0.75)); }
        const g = this.gr, gone = S.st.lid.off ? 1 : 0; J.sig.position.set(lk.hot, lk.lamp, 0); J.sig2.position.set(g.x, A.lid > 0.45 ? 2 : gone, g.z); J.sig3.position.set(g.h, g.w, 0);
      }
      updateHits() { this.readLooks(); super.updateHits(); for (const p of this.parts) for (const h of p.hitW) if (h.pn && (!this.J.p[h.pn].visible || (h.f === 'open' && this.openN < 0.5))) h.w.y = -60; }
      readLooks() {
        // one of a group wears the look of its place in it, here and on a guest's page alike, unless told otherwise
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && G.bosses.list && G.bosses.list.filter(Boolean).length > 1) { this._vI = this.mbI; this.variant = this.mbI % VARS.length; applyVariant(this.J, this.variant); }
        const J = this.J, M = J.M, now = performance.now() / 1000, { x: hot, y: lamp } = J.sig.position, pu = 0.92 + 0.08 * Math.sin(now * (this.phase >= 3 ? 7 : 4)); this.openN = J.sig2.position.y;
        M.hot.emissiveIntensity = hot * 1.7 * pu; M.lmp.emissiveIntensity = lamp * 2.2; M.halo.opacity = clamp(hot - 0.3, 0, 2) * (this.openN > 1.5 ? 0.4 : this.openN > 0.5 ? 0.2 : 0.08) * pu; M.ray.opacity = 0.8 * pu; M.rayO.opacity = 0.26 * pu;
        const cam = G.camera; if (cam) { J.haze.parent.getWorldQuaternion(QA); J.haze.quaternion.copy(QA.invert()).multiply(cam.quaternion); } layCols(J, this.world);
        if (!this._off) { const L = this.light; J.p.core.getWorldPosition(L.pos); const a = this.root.rotation.y; L.pos.x += Math.sin(a) * 1.4; L.pos.z += Math.cos(a) * 1.4; L.intensity = hot * (this.openN > 0.5 ? 2.8 : 1.2) * pu / (G.LIGHT_K || 1); L.color.copy(M.hot.emissive); }
      }
      extraDispose() { const L = this.world && this.world.lightSources, i = L ? L.indexOf(this.light) : -1; this.light.intensity = 0; if (i >= 0) L.splice(i, 1); }
      // ---------------------------------------------------------------- the fall
      // (a guest's copy is posed by the host's snapshots and falls on its own from here: each thing taken from where its joint stands)
      adoptPose() {
        const J = this.J, p = J.p, s = this.ps; this.root.updateMatrixWorld(true); this.pos.set(this.root.position.x, 0, this.root.position.z); this.yaw = this.root.rotation.y; this._placed = 1; Object.assign(this.A, POSE, { drop: clamp(HIPY - p.pel.position.y, 0, 2), sx: p.pel.position.x, sz: p.pel.position.z }); this.look = { hot: J.sig.position.x, lamp: J.sig.position.y };
        for (const n of NAMES) if (!p[n].visible) s.st[n].off = 2; this.F.forEach((f, i) => { const j = p[i ? 'ftR' : 'ftL']; j.getWorldPosition(T1); f.x = T1.x; f.y = Math.max(0, T1.y - ANK); f.z = T1.z; f.yaw = this.yaw + 2 * Math.atan2(j.quaternion.y, j.quaternion.w); f.sw = f.p = 0; }); for (const c of this.junk) c.mode = 'off';
      }
      kill() {
        const own = !this._kPose; super.kill(); if (!own) this.adoptPose(); else this.endAct(true); this.state = 'dead'; this._fallT = -2.6; this.ventT = 0; this.swap = null; this.up = null; this.ray.on = 0; for (const c of this.junk) c.mode = 'off'; Object.assign(this.T, POSE); this.T.lid = 1; this.bellow(1.1);
        // (what it has borrowed lets go of it, piece after piece: each holds where it is till then)
        let i = 0; for (const k of [...ARMS, ...HEADS]) { const t = 0.35 + 0.2 * i++; OF(k).forEach((n, j) => { const q = n.slice(-1); if (q === '1' || q === '2') { this.ps.st[n].off = 2; return; } this.throwOff([n], 1.6 + j * 0.5, 0.5, n.endsWith('U') ? 0.55 : q === 'K' ? 0.1 : 0.45, t + j * 0.09); }); } this.ps.st.nk.off = 2;
      }
      // everything it wore drops from it; it goes down on its knees, the rack over its back; what is left of it cracks open - and only then it goes up
      updateDeath(dt) {
        const k = (this.deathT += dt), lk = this.look, P = Pl(), T = this.T; this.t += dt; this.kP = 6; const f = ease((k - 0.9) / 0.8), g = ease((k - 2.5) / 1.4); lk.lamp = k < 1.4 && Math.sin(k * 9) > 0 ? 0.5 : 0; lk.hot = 1 + 0.4 * Math.sin(k * 8) * (1 - g) + 2.2 * g; T.lid = 1; T.drop = 2.15 * f; T.sz = -0.3 * f; T.pitch = 0.05 + 0.5 * f + 0.14 * g; T.roll = 0.03 * Math.sin(k * 40) * (1 - f) + 0.1 * f + 0.02 * Math.sin(k * 46) * g; T.tw = 0.25 * f;
        if (k > 1.6 && !this._d1) { this._d1 = 1; for (const s of [-1, 1]) FX().dust(this.wd(V(), s * 1.1, 0.1, 1.3), UP, DUST, 18); sfx('impact', this.pos.clone(), 'stone'); sfx('explosion', this.pos.clone(), 0.7); P.addShake(0.5); } if (k > 2.0 && !this._d2) { this._d2 = 1; this.throwOff(['rack'], -2.5, 2, 0.4); sfx('chain', 1, 1); } if (k > 2.6 && !this._d3) { this._d3 = 1; const q = this.trunkW(V(1.1, 2.2, 0.2), V()); this.throwOff(['lid', 'blk'], 3, 3, 0.1); FX().debris(q, this.J.M.grd, 20, 0.4, 7); FX().smoke(q.clone(), 6, 1.8, DUST, 1.2, 1.6); sfx('breakObj', q, 'stone'); sfx('stoneGrind', q, 1.1); P.addShake(0.4); }
        this.flyOff(dt); this.feet(dt); this.animate(dt); this.updateHitsDead(); if (Math.random() < dt * (6 + 30 * g)) FX().sparks(this.coreW(V()), null, 4, this.J.v.hot, 5 + 4 * g); if (Math.random() < dt * 10 * g) FX().debris(this.trunkW(V(U.rand(-1.4, 1.4), U.rand(0, 3), 0.6), V()), this.J.M.pla, 2, 0.26, 4); P.addShake(dt * 0.9 * g);
        if (k > 4.0) { const c = this.coreW(V()); FX().explosion(c.clone(), 8, this.J.v.hot); FX().sparks(c.clone(), null, 50, SPARK, 13); VX().nova(this.pos.clone().setY(0), 15, 0.6, { style: 'shock', dome: false, ground: 0xe8e8e0 }); for (const n of NAMES) { const j = this.J.p[n]; if (!j.visible) continue; const p = j.getWorldPosition(V()); p.y = Math.max(0.5, p.y); FX().debris(p, this.J.M[n.startsWith('bn') || n.startsWith('bs') ? 'bon' : n.startsWith('ir') || n.startsWith('ln') || n === 'rack' ? 'irn' : n.startsWith('st') ? 'stn' : n.startsWith('mo') ? 'wod' : n === 'tor' || n.endsWith('R') ? 'pla' : 'grd'], 5, 0.38, 10); if (Math.random() < 0.6) FX().smoke(p, 3, 1.9, DUST, 1.4, 1.7); } sfx('explosion', c.clone(), 2.2); sfx('breakObj', c.clone(), 'stone'); sfx('bell'); P.addShake(Math.max(0.3, 1 - this.playerDistH() * 0.02)); this._off = 1; this.dispose(); BS.active = null; BS.defeated(this); return true; }
        return false;
      }
      updateHitsDead() { this.readLooks(); this.root.updateMatrixWorld(true); }
    }
    // (how its pieces come to it at first: which, when; how long each is on its way)
    const LAND = 0.85, ORDER = [['bn', 0.9], ['mo', 1.05], ['st', 1.45], ['bs', 1.75], ['ln', 1.9], ['ir', 2.2], ['ms', 2.9]];
    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn; onto: how high
    // a floor it gets to, ontoLow: its shock there: bosses.js; vent: how long its heart lies open after)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'slam', wind: 1.35, r: 3.2, ring: 11, dmg: D.slam, max: 11, w: 2.2, rec: 1.0, onto: 2.4, ontoLow: 1.6 },
      { k: 'swipe', wind: 1.3, r: 10.6, dmg: D.swipe, max: 10.6, w: 2.2, rec: 0.9, onto: 2.4 },
      { k: 'thrust', wind: 1.15, wid: 2.3, len: 11.2, dmg: D.thrust, min: 3.5, max: 11, w: 2.0, rec: 0.6, onto: 2.4 },
      { k: 'cast', wind: 0.8, r: 2.6, air: 1.35, dmg: D.cast, min: 8, max: 34, w: 2.2, rec: 0.3, gap: 5, onto: 99 },
      { k: 'bite', wind: 1.3, wid: 2.6, len: 16, dmg: D.bite, min: 4, max: 17, w: 2.0, rec: 0.5, onto: 1.9 },
      { k: 'gaze', wind: 1.45, r: 24, dmg: D.gaze, min: 6.5, max: 23, w: 2.0, rec: 0.8, gap: 7, phase: 2, onto: 2.4 },
      { k: 'grid', wind: 1.4, dmg: D.grid, max: 30, w: 2.0, rec: 0.7, gap: 12, phase: 2, heavy: 1, onto: 2.0 },
      { k: 'stomp', wind: 1.75, r: 4.7, dmg: D.stomp, max: 5.4, w: 3.0, rec: 0.7, gap: 3, onto: 2.8 },
      { k: 'all', wind: 1.1, r: 2.5, rb: 4.6, ring: 14, dmg: D.all, max: 13, w: 2.4, rec: 1.0, gap: 24, phase: 3, heavy: 1, onto: 2.4, ontoLow: 1.6, vent: 2.6 },
    ];
    BS.CLS[ID] = Understudy;
    if (G.Blame && G.Blame.BOSS) G.Blame.BOSS[ID] = { ...G.Blame.BOSS[ID], slam: '石の拳', swipe: '鉄の刃', thrust: '骨の爪', cast: '塊撃ち', gaze: '灯の光線', bite: '飛び頭骨', grid: '升目の突き上げ', stomp: '踏みつけ', all: '総掛かり' };

    // ---------------------------------------------------------------- at one who stays up in the air (fboss_air.js runs it)
    // Seven in ten are thrown: K, a lump of blocks pulled out of what hangs behind its shoulder and hurled overarm with whatever hand it wears; M, while it
    // wears the mould, one pressed and shot out of that, straighter and quicker. Else, for one who is near enough, the arm itself (B), coming apart to reach.
    const AB = G.AirBoss, MVS = G.FoeMoves;
    if (AB && G.Air) {
      const AIR = G.Air, lumpM = []; const stuff = (v) => lumpM[v] || (lumpM[v] = (() => { const m = own('grid', { roughness: 0.85 }); m.color.setRGB(...VARS[v].grid); return m; })());
      if (MVS && MVS.shotShape) for (let i = 0; i < 3; i++) for (let v = 0; v < VARS.length; v++) MVS.shotShape('glump' + i + v, () => { const L = [{ g: geo().junk[i].grd, m: stuff(v) }]; L.roll = 7; return L; });
      const cnt = (b) => (b.airN = b.airN || { K: 0, o: 0, last: '' }), up = (a, b) => Math.atan2(b.y - a.y, Math.max(0.5, hd(a, b))), vOf = (b) => (b.variant || 0) % VARS.length;
      // it goes on till it meets something, and is broken on it
      const loose = (b, a, i, g, r) => { const v = a.at.clone().sub(a.from).multiplyScalar(1 / a.H), m = stuff(vOf(b)); v.y += g * a.H / 2; AIR.shoot(b.main, a.from, a.at, a.H, { kind: 'glump' + i + vOf(b), radius: r, vel: v, grav: g, dmg: AIR.most(a.sp.dmg, b.dmgScale) * b.dmgScale, life: 5, onHitWorld: (h) => { const p = h.point.clone(); FX().debris(p, m, 12, 0.34, 7); FX().dust(p, UP, DUST, 10); sfx('breakObj', p, 'stone'); } }); };
      const letGo = (a) => { if (a.lump && a.lump.mode === 'hand') a.lump.mode = 'off'; a.lump = null; };
      const stand = (b, a, dt) => { b.face(a.at, dt, 3.2); const d = b.playerDistH(), f = b.dirTo(a.at); if (d > 16) b.stepMove(f.x, f.z, 3, dt); else if (d < (a.sp.shot ? 8.5 : 6)) b.stepMove(-f.x, -f.z, 3, dt); };
      AB[ID] = {
        hint: '伸びる腕 — 切り返せ', dmg: 30, r: 1.4, wind: 1.1, again: 0.9, rest: 0.9, reach: 30, tip: true, row: 1,
        which(b) { const n = cnt(b), c = AIR.chest(); if (n.K > 2.2 * n.o && Math.hypot(c.x - b.pos.x, c.y - 7.5, c.z - b.pos.z) < 15) return 'B'; return b.on.R === 'mo' && n.last !== 'M' ? 'M' : 'K'; },
        eye: (b) => V(b.pos.x, 7.5, b.pos.z), mouth: (b) => V(b.pos.x, 7.5, b.pos.z), from: (b) => b.tipW(b.on.L, V()), ok: (b) => !b.swap,
        pose(b, a, k, dt) { const e = ease(k / 0.7), T = b.T, L = b.on.L; stand(b, a, dt); T.pitch = lerp(0.05, -0.2, e); T.tw = 0.45 * e; T.drop = 0.7 * e; T.hp = -0.4 * e; b.kP = 8; b.aim(L, 3.4, lerp(3, 7.4, e), lerp(3, -0.6, e), 0.1, lerp(0.2, 0.75, e), 0.7, 9); b.aim(b.on.R, -3.4, 3.4, 2.4, -0.3, -0.4, 0.7, 5); if (a.cr !== a.i && k > 0.3) { a.cr = a.i; sfx('chain', 0.7, 1.2); } },
        loosed(b) { cnt(b).o++; cnt(b).last = 'B'; sfx('whoosh', 0.35, 1.6); },
        strike(b, a, k) { const e = k * k * (3 - 2 * k), q = b.wd(V(), 3.2, 7.4, 1.0).lerp(a.at, e), t = b.rt(T1, q.x, q.y, q.z), x = t.x, y = t.y, z = t.z, o = b.rt(T1, a.at.x, a.at.y, a.at.z); b.kP = 22; b.T.tw = lerp(0.45, -0.4, e); b.T.pitch = -0.22; b.T.hp = -0.4; b.aim(b.on.L, x, y, z, o.x - 2.1, o.y - 7.5, o.z, 90); return b.tipW(b.on.L, V()); },
        struck(b) { const c = AIR.chest(); sfx('impact', c, 'stone'); FX().sparks(c, null, 10, SPARK, 6); Pl().addShake(0.35); },
        land(b) { const c = b.tipW(b.on.L, V()); sfx('chain', 0.8, 0.9); FX().dust(c, UP, DUST, 6); },
        back(b, a, k) { b.kP = 6; b.rest(k < 0.25 ? 3 : 6); b.T.pitch = lerp(-0.2, 0.05, k); },
        ways: {
          K: {
            way: 'K', hint: '塊投げ — 切り返せ', plain: true, shot: true, dmg: 30, r: 0.9, wind: 1.1, again: 1.1, rest: 0.9, hs: 0.42, min: 3.4, reach: 30, row: 3, eye: (b) => V(b.pos.x, 7.5, b.pos.z), ok: (b) => !b.swap,
            mouth: (b) => b.tipW(b.on.L, V()), from: (b, a) => (a.lump ? a.lump.p.clone() : b.tipW(b.on.L, V())),
            // over its shoulder for one; drawn far back, the whole trunk after it, the other arm out at you; and over
            pose(b, a, k, dt) {
              const T = b.T, L = b.on.L, t = k * a.W, take = Math.min(0.4, a.W * 0.4), th0 = a.W - 0.13, e = ease(t / take), q = ease((t - take) / (th0 - take)), th = ease((t - th0) / 0.13), el = up(V(b.pos.x, 8, b.pos.z), a.at); if (th === 0) stand(b, a, dt);
              if (t > take * 0.85 && !a.lump) { const c = b.junk.find((x) => x.mode === 'off' && x.i % 3 < 2); if (c) { a.lump = c; c.mode = 'hand'; c.k = L; b.inHand(c); sfx('breakObj', c.p, 'stone'); sfx('stoneGrind', c.p, 0.9); FX().debris(c.p.clone(), b.J.M.grd, 8, 0.24, 5); FX().dust(c.p.clone(), UP, DUST, 8); } }
              if (t > th0 && a.sw !== a.i) { a.sw = a.i; sfx('whoosh', 0.45, 1.5); sfx('monster', b.pos.clone().setY(7), 'grunt', 0.45, 0.9); }
              T.tw = lerp(0.3 * e + 0.3 * q, -0.45, th); T.pitch = lerp(0.05 - 0.14 * e - 0.14 * q, 0.22, th); T.drop = 0.35 * e + 0.35 * q - 0.5 * th; T.sz = -0.45 * q + 0.9 * th; T.hp = -0.3 * el * (1 - th); T.hy = -T.tw * 0.6; b.kP = th > 0 ? 26 : 8;
              const x = lerp(lerp(3.0, 3.6, e), lerp(4.4, 1.5, th), q), y = lerp(lerp(2, 8.9, e), lerp(10.3, 11.0, th), q), z = lerp(lerp(3, -1.9, e), lerp(-2.7, clamp(hd(a.at, b.pos) - 4, 1, 3.9), th), q);
              b.aim(L, x, y, z, 0.1, lerp(0.15, lerp(0.75, 0.35 + el * 0.4, th), q), lerp(-0.9, lerp(-0.6, 1, th), q), th > 0 ? 60 : 10); b.aim(b.on.R, lerp(-3.2, -2.6, q), lerp(3, 7.4, q) - 3 * th, lerp(3, 4.8, q) - 3 * th, -0.1, lerp(-0.3, 0.3, q), 0.9, 8);
            },
            loosed(b, a) { const n = cnt(b), c = a.lump, i = c ? c.i % 3 : 0; n.K++; n.last = 'K'; letGo(a); loose(b, a, i, 13, 0.62); FX().dust(a.from.clone(), UP, DUST, 5); },
            after(b, k) { const T = b.T, L = b.on.L; b.kP = 14; T.tw = -0.5; T.pitch = lerp(0.22, 0.4, k); T.sz = 0.5; T.drop = 0.5 * k; b.aim(L, lerp(1.5, -0.8, k), lerp(11.0, 3.6, k), lerp(3.9, 4.6, k), -0.3, lerp(0.3, -0.9, k), 0.7, 18); b.aim(b.on.R, -3.8, 3.6, 0.6, -0.5, -0.5, 0.2, 7); },
            strike(b, a, k) { this.after(b, ease(k * 1.3)); return null; }, back(b, a, k) { if (k < 0.3) this.after(b, 1); else { b.kP = 5; b.rest(5); } },
            off(b, a) { letGo(a); },
          },
          M: {
            way: 'M', hint: '塊撃ち — 切り返せ', plain: true, shot: true, dmg: 30, r: 0.9, wind: 1.05, again: 1.0, rest: 0.7, hs: 0.38, min: 3.4, reach: 30, row: 2, eye: (b) => V(b.pos.x, 7.5, b.pos.z), ok: (b) => !b.swap && b.on.R === 'mo',
            mouth: (b) => b.tipW('mo', V()), from(b) { const d = b.ps.arm.mo.dir, t = b.ps.arm.mo.tip; return b.wd(V(), t.x + d.x * 0.7, t.y + d.y * 0.7, t.z + d.z * 0.7); },
            // the mould brought up and laid on you, its jaws pressed shut on what is in it; it kicks as it goes
            lay(b, a, e, kick) { const T = b.T, o = b.rt(T1, a.at.x, a.at.y, a.at.z), x = o.x + 2.5, y = o.y - 7, z = o.z - 1, l = Math.hypot(x, y, z) || 1, r = 3.7 - 1.5 * kick; T.pitch = -0.14 * e - 0.1 * kick; T.tw = -0.25 * e; T.drop = 0.5 * e; T.sz = -0.5 * kick; T.hp = -0.3 * e; b.aim('mo', lerp(-2.7, -2.4 + x / l * r, e), lerp(2.6, 6.6 + y / l * r, e), lerp(3.7, 1.4 + z / l * r, e), lerp(0.05, x / l, e), lerp(-0.1, y / l, e), lerp(1, z / l, e), kick > 0.3 ? 30 : 9); b.aim(b.on.L, 2.2, 5.2, 4.2, -0.7, 0.1, 0.5, 6); },
            pose(b, a, k, dt) { stand(b, a, dt); const s = Math.sin(k * a.W * 46) * 0.05 * ease((k - 0.35) / 0.3); this.lay(b, a, ease(k / 0.5), 0); b.T.roll += s * 0.3; b.look.hot = 0.9 + 0.8 * k; if (a.cr !== a.i && k > 0.25) { a.cr = a.i; sfx('stoneGrind', b.tipW('mo', V()), 1); } },
            loosed(b, a) { const n = cnt(b), p = a.from.clone(); n.K++; n.last = 'M'; loose(b, a, 2, 7, 0.6); FX().smoke(p.clone(), 5, 1.2, DUST, 1.2, 1); FX().debris(p.clone(), b.J.M.grd, 5, 0.18, 6); FX().sparks(p, null, 8, SPARK, 7); sfx('explosion', p, 0.6); sfx('impact', p, 'stone'); },
            strike(b, a, k) { b.kP = 20; this.lay(b, a, 1, Math.exp(-k * 2.2)); return null; }, back(b, a, k) { if (k < 0.4) this.lay(b, a, 1, 0.1); else { b.kP = 5; b.rest(5); } },
          },
        },
      };
    }

    // ---------------------------------------------------------------- the hall: it kneels there already, dark, what it is to wear lying round it
    const LG = G.LevelGen, lb = LG && LG.boss;
    if (lb && !lb._fbGlitch) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try {
          const ids = Array.isArray(bossId) ? bossId : [bossId];
          if (w && w.group && ids.includes(ID) && w.arenaCenter && !w.final && !w.abyssIds) { // (not in extra's last hall of falling tiles: bossabyss.js)
            const n = ids.length, sp = SPREAD[n] || [0]; w.fbGlitchProps = [];
            ids.forEach((id, i) => { if (id !== ID) return; const g = new THREE.Group(), J = buildBody(g); applyVariant(J, n > 1 ? i % VARS.length : 0); J.M.hot.emissiveIntensity = 0.25; J.M.lmp.emissiveIntensity = 0.1; still(J, { asleep: 1, pos: V(w.arenaCenter.x + (sp[i] || 0), 0, w.arenaCenter.z - 8) }); w.group.add(g); w.fbGlitchProps.push(g); });
          }
        } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbGlitch = true;
    }
  }
  G.FBossGlitch = { NUM, VARS, POSE, geo, buildBody, applyVariant, poseBody, still, NAMES, ARMS, HEADS, REST, HAND, CELL, CN, cellOn, cellAt };
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
