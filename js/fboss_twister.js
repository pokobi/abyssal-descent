'use strict';
// The guardian of the twister (twister), 嵐の巨人 (THE STORM GIANT): a light in the heart of the storm that has gathered what the storm tore up into a
// body. An attic with its round window for a head, two lengths of tiled roof for shoulders, the front of a farmhouse for a breastplate; one arm
// of a bridge's beam and a pylon's leg with a car for its fist, the other of timbers and a torn up tree with a utility pole in its grip. It has
// no legs: under it a funnel of wind stands on the floor. Nothing in it is joined: every piece hangs in the wind a little apart from the next.
//  - The light is the weak spot. The two halves of the house's front cover it (a part of their own: broken, it reels); at two thirds of its
//    health what is left of them is gone, and at one third the bars round the light too. Whenever it throws its body apart, the light is bare.
//  - Every piece is a node right under the root, set each frame from where it ought to be (seat) - in the body, on a ring about the light, on the
//    floor, thrown off - so only places and turns go to the guests. How bright the light burns, how hard it draws in, rides on the places of two
//    hidden joints (sig, sig2), read back on both sides (readLooks).
//  - Its draught moves you by your own page's count (draw), here and on a guest's page alike, before your own step is taken: walls still hold.
(function () {
  const ID = 'fb_twister', FIELD = 'twister';
  const DEF = {
    id: ID, name: '嵐の巨人', title: 'THE STORM GIANT', icon: '🌪️', field: true,
    desc: '竜巻の中心で光り続ける核。巻き上げた家や車や電柱を引き寄せて体にしている。風がやめばただの瓦礫に戻る。',
    mech: ['胸の光る核が弱点（+50%）', '胸の家の壁を壊すと怯み核がむき出しになる', '体をばらして回す間は核の被ダメージ+100%', '電柱の薙ぎ払いと広がる輪はジャンプで回避', '吸い込みは円の外まで離れる', '突進は線から横へ避ける', 'HP1/3で核を囲む鉄骨が外れ家が降ってくる'],
  };
  if (G.BOSSES && !G.BOSSES.some((b) => b.id === ID)) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
  if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['wind', 'volt'];
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {})[FIELD] = ID; } // (its field's guardian, every time: runplan.js R.fixedBoss)
  // ---- the numbers, in one place (base health and blows at the middle tier's measure: R.TIER_POW.halls = 4550 / 23)
  const NUM = {
    hp: 4550,
    wallHp: 0.07, wallLeak: 0.5,   // the house's front: its own health, a share of the guardian's; what a shot on it also takes from the guardian
    stun: 3.0,
    dmg: { swipe: 27, slam: 32, ring: 17, hurl: 25, tiles: 15, pull: 33, rings: 20, charge: 31, scatter: 27, house: 35 },
    mul: { core: 1.5, bare: 2.0, stun: 1.3, arm: 0.8, loose: 1.15 },
    speed: 3.6, turn: 1.9, range: 8.5, radius: 2.5,
    draw: 2.6,                     // how fast its draught moves you, m/s (a walk: 6.9)
    cd: [1.5, 1.2, 1.0],
    p2: 2 / 3, p3: 1 / 3,
  };
  // ---- the three looks (a group of two or three in the extra wears them: setVariant): boards / roof tiles / paint of the car / bricks / the light
  const VARS = [
    { wood: [0.94, 0.9, 0.84], tile: [0.2, 0.27, 0.36], car: [0.3, 0.52, 0.52], brick: [1, 1, 1], core: 0xffd68a, hot: 0xfff4d8, wind: 0xa39a86 },   // weathered boards, slate blue tiles, an amber light
    { wood: [1.5, 1.46, 1.36], tile: [0.74, 0.26, 0.16], car: [0.84, 0.62, 0.16], brick: [1.15, 1.1, 1.05], core: 0x7ce4ff, hot: 0xe8fbff, wind: 0xaab4b6 }, // white boards, red tiles, pale blue light
    { wood: [0.3, 0.27, 0.27], tile: [0.16, 0.15, 0.17], car: [0.44, 0.1, 0.1], brick: [0.5, 0.42, 0.42], core: 0xff5a5a, hot: 0xffd8d0, wind: 0x7c6a62 },   // burnt black, a red light
  ];
  const COL = { phys: 0xff5030, wind: 0xff7a28 };
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] }; // (where a group stands, multiboss.js)
  const SURF = {
    // old boards, the grain along v (1 m a tile)
    nowWood: [512, 0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float g = fbmA(uv, vec2(26., 3.), 1.), g2 = fbmA(uv, vec2(90., 6.), 2.), n = fbm(uv, 3., 3.), cr = smoothstep(.66, .8, fbmA(uv, vec2(40., 2.), 7.));
  vec3 c = vec3(.56, .535, .5) * (.72 + g * .5) * (1. + (g2 - .5) * .35); c = mix(c, vec3(.42, .33, .25), smoothstep(.5, .8, n) * .5); c *= 1. - cr * .6;
  h = .5 + (g2 - .5) * .16 + (g - .5) * .2 - cr * .35; col = S(c); rough = .9; metal = 0.;
}`],
    // bricks, no joints (each is its own block): fired clay, chipped
    nowClay: [256, 0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n = fbm(uv, 5., 1.), n2 = fbm(uv, 22., 2.), p = smoothstep(.7, .85, fbm(uv, 14., 4.)); vec3 c = vec3(.66) * (.75 + n * .35 + (n2 - .5) * .3) * (1. - p * .35);
  h = .5 + (n2 - .5) * .3 - p * .2; col = S(c); rough = .92; metal = 0.;
}`],
  };
  { const X = G.GFX; if (X && X.EXSRC) for (const k in SURF) if (!X.EXSRC[k]) X.EXSRC[k] = SURF[k]; }

  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const PI = Math.PI, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, k) => a + (b - a) * k;
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const HB = () => G.enemies._.HB;
  let SEEDN = 7; const rnd = (a, b) => { SEEDN = (SEEDN * 16807) % 2147483647; return a + (b - a) * SEEDN / 2147483647; };

  // ================================================================ the shapes (made once, kept): each piece { surface: geometry }, metres
  // What is a length (boards, arms) runs along y, so that the grain does; an arm's pieces hang from their joint down -y, their front +z
  const LA = [2.7, 2.9, 2.3], LB = [2.6, 2.7, 5.7]; // (upper arm, forearm, and from the wrist to the fist's or the pole's end)
  const WOOD = [0.62, 0.6, 0.57], DARKW = [0.3, 0.25, 0.21], PLAST = [0.72, 0.69, 0.62], CONC = [0.62, 0.61, 0.58], STEEL = [0.5, 0.5, 0.5], BLACK = [0.1, 0.1, 0.105], CLAY = [0.52, 0.26, 0.19], TILE = [1, 1, 1], BARK = [0.34, 0.29, 0.24], HEART = [0.72, 0.56, 0.38];
  let GEO = null;
  function geo() {
    if (GEO) return GEO;
    const { paint, xf, cmerge, fbm, vn } = HB(), Gm = {}; SEEDN = 7;
    // a colour that is never even: c, j: how much it varies, f: how fine
    const tone = (c, j, f, sd) => { const J = j ?? 0.35, F = f ?? 2.2, s = sd ?? rnd(0, 50), k0 = 1 + rnd(-J, J) * 0.5; return (x, y, z, nx, ny, nz, o) => { const k = k0 * (1 - J * 0.6 + J * 1.2 * vn(x * F + s, y * F, z * F)) * (0.86 + 0.14 * ny); o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k; }; };
    const kit = () => { const L = {}; return { add(k, g) { (L[k] || (L[k] = [])).push(g); return g; }, end() { const o = {}; for (const k in L) o[k] = cmerge(L[k]); return o; } }; };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n, open, t0, t1) => new THREE.CylinderGeometry(a, b, h, n || 12, 1, !!open, t0 || 0, t1 === undefined ? PI * 2 : t1);
    // a board along y from 0 to l, its far end snapped off slantwise (br: how far)
    const board = (w, l, t, br) => { const g = box(w, l, t); g.translate(0, l / 2, 0); const p = g.attributes.position, a = rnd(-1, 1) * (br || 0), b = rnd(-1, 0) * (br || 0); for (let i = 0; i < p.count; i++) if (p.getY(i) > l * 0.9) p.setY(i, p.getY(i) + (p.getX(i) > 0 ? a : b)); return g; };
    const rod = (a, b, r, n, r2) => G.GFX.Geo.rod(a, b, r, n || 6, r2);
    const tube = (pts, r, n, m) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => V(...q))), n || 10, r, m || 5);
    const wob = (g, a, f, sd) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x + a * (vn(x * f + sd, y * f, z * f) - 0.5), y + a * (vn(x * f, y * f + sd, z * f) - 0.5), z + a * (vn(x * f, y * f, z * f + sd) - 0.5)); } g.computeVertexNormals(); return g; };
    // a broken lump of something hard, its faces flat
    const lump = (w, h, d, sd, n) => { const g = new THREE.IcosahedronGeometry(0.62, n ?? 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 0.5 / Math.max(Math.abs(x), Math.abs(y), Math.abs(z)), q = 0.42 + 0.58 * k, r = 0.84 + 0.34 * vn(x * 4 + sd, y * 4, z * 4); p.setXYZ(i, x * q * r * w * 1.15, y * q * r * h * 1.15, z * q * r * d * 1.15); } const f = g.index ? g.toNonIndexed() : g; f.deleteAttribute('normal'); f.computeVertexNormals(); return f; };
    // a bent, rusted bar of a reinforced beam
    const rebar = (x, y, z, dx, dy, dz, l) => tube([[x, y, z], [x + dx * l * 0.5 + rnd(-0.05, 0.05), y + dy * l * 0.5, z + dz * l * 0.5], [x + dx * l + rnd(-0.25, 0.25), y + dy * l * 0.9, z + dz * l + rnd(-0.25, 0.25)]], 0.022, 5, 4);
    // a lattice girder down -y: four legs, lacing, plates
    const girder = (K, k, l, w0, w1, r, bays, c) => {
      const P = (y, w) => [[-w, y, -w], [w, y, -w], [w, y, w], [-w, y, w]], A = P(0, w0), B = P(-l, w1), t = () => tone(c || STEEL, 0.4, 3);
      for (let i = 0; i < 4; i++) K.add(k, paint(rod(A[i], B[i], r, 4), t(), 1.2));
      for (let b = 0; b < bays; b++) { const a = P(-l * b / bays, lerp(w0, w1, b / bays)), e = P(-l * (b + 1) / bays, lerp(w0, w1, (b + 1) / bays)); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; K.add(k, paint(rod(a[i], e[j], r * 0.55, 4), t(), 1.2)); K.add(k, paint(rod(a[j], e[i], r * 0.55, 4), t(), 1.2)); K.add(k, paint(rod(e[i], e[j], r * 0.6, 4), t(), 1.2)); K.add(k, paint(xf(box(r * 4, r * 5, r * 1.2), [(e[i][0] + 0) * 1.03, e[i][1], e[i][2] * 1.03], [0, i * PI / 2 + PI / 4, 0]), t(), 1.2)); } }
    };
    // tiles over a slab in the xz plane (its slope falling to +x): nx rows down the slope, nz across; gone: which are missing
    const tiles = (K, x0, z0, nx, nz, sx, sz, y, gone) => { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { if (gone && gone(i / nx, j / nz)) continue; const g = new THREE.CylinderGeometry(sz * 0.56, sz * 0.52, sx * 1.22, 5, 1, true, -1.05, 2.1); g.rotateZ(-PI / 2); g.rotateX(PI); K.add('tile', paint(xf(g, [x0 + (i + 0.5) * sx, y - sz * 0.28 + rnd(-0.012, 0.012), z0 + (j + 0.5) * sz], [rnd(-0.05, 0.05), rnd(-0.05, 0.05), -0.075 + rnd(-0.03, 0.03)]), tone(TILE, 0.45, 1.6), 1.4)); } };
    // a window in the xy plane: frame, cross, panes with the light behind them (a few out)
    const window4 = (K, x, y, z, w, h, nx, ny) => {
      for (const s of [-1, 1]) { K.add('wood', paint(xf(box(0.1, h + 0.2, 0.12), [x + s * (w / 2 + 0.05), y, z]), tone(PLAST, 0.25, 3), 1)); K.add('wood', paint(xf(box(w + 0.28, 0.1, 0.15), [x, y + s * (h / 2 + 0.05), z + 0.01]), tone(PLAST, 0.25, 3), 1)); }
      for (let i = 1; i < nx; i++) K.add('wood', paint(xf(box(0.045, h, 0.06), [x - w / 2 + w * i / nx, y, z + 0.01]), tone(PLAST, 0.2, 3), 1)); for (let i = 1; i < ny; i++) K.add('wood', paint(xf(box(w, 0.045, 0.06), [x, y - h / 2 + h * i / ny, z + 0.01]), tone(PLAST, 0.2, 3), 1));
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { if (rnd(0, 1) < 0.18) continue; K.add('glass', paint(xf(new THREE.PlaneGeometry(w / nx, h / ny), [x - w / 2 + w * (i + 0.5) / nx, y - h / 2 + h * (j + 0.5) / ny, z - 0.02]), (px, py, pz, a, b, c, o) => { const q = 0.55 + 0.45 * vn(px * 7, py * 7, i + j); o[0] = o[1] = o[2] = q; }, 1)); }
    };

    // ---------------------------------------------------------------- the spine: a length of steel lattice, bent, a bar across for the shoulders
    { const K = kit(); const g = kit(); girder(g, 'rust', 4.3, 0.34, 0.24, 0.055, 6); const o = g.end().rust, p = o.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 2.0; p.setY(i, y); p.setZ(i, p.getZ(i) - 0.28 * Math.cos(y * 0.75) + 0.1); p.setX(i, p.getX(i) + 0.14 * Math.sin(y * 1.1)); } K.add('rust', o);
      for (const s of [-1, 1]) { K.add('rust', paint(rod([0, 1.75, -0.1], [s * 2.35, 1.35, 0.1], 0.11, 6), tone(STEEL), 1.2)); K.add('rust', paint(rod([0, 0.9, -0.1], [s * 1.9, 1.4, 0.05], 0.06, 5), tone(STEEL), 1.2)); K.add('rub', paint(tube([[s * 0.2, 1.7, 0.1], [s * 0.9, 0.7, 0.35], [s * 1.7, 0.9, 0.3], [s * 2.3, 1.5, 0.2]], 0.035, 12), tone(BLACK), 2)); K.add('rub', paint(tube([[s * 0.25, -1.9, 0], [s * 0.8, -0.6, -0.5], [s * 0.4, 0.5, -0.6], [s * 1.3, 1.5, -0.4]], 0.03, 12), tone(BLACK), 2)); }
      Gm.spine = K.end(); }
    // ---- the bars round the light: ribs of bent steel, and a hoop
    { const K = kit(); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const y = 0.95 - i * 0.62, w = 1.12 - Math.abs(i - 1.2) * 0.1; K.add('rust', paint(tube([[s * 0.25, y + 0.25, -0.75], [s * w * 0.9, y + 0.18, -0.35], [s * (w + 0.1), y, 0.35], [s * w * 0.72, y - 0.12, 0.95], [s * (0.28 + 0.1 * vn(i, s, 3)), y - 0.2 + 0.1 * vn(i, 2, s), 1.12]], 0.085, 12, 5), tone(i % 2 ? [0.5, 0.33, 0.24] : STEEL, 0.5, 2.5), 1.2)); }
      for (const q of [[0.3, 1.25], [-0.42, 1.15]]) K.add('rust', paint(tube([[q[0], q[1], 0.8], [q[0] * 1.2, 0.2, 1.16], [q[0] * 0.8, -1.05, 0.95]], 0.05, 10, 5), tone(STEEL, 0.4), 1.2)); Gm.cage = K.end(); }
    // ---- behind: a corner of a brick house, its chimney still standing
    { const K = kit(); K.add('conc', paint(xf(wob(new THREE.BoxGeometry(2.3, 2.7, 0.22, 6, 6, 1), 0.14, 2, 3), [0, 0, 0.02]), tone([0.5, 0.48, 0.44], 0.3, 3), 0.8));
      for (let r = 0; r < 15; r++) for (let c = 0; c < 8; c++) { const x = -1.22 + c * 0.33 + (r % 2 ? 0.165 : 0), y = -1.4 + r * 0.2, e = Math.max(Math.abs(x) / 1.35, Math.abs(y - 0.05) / 1.5) + 0.3 * vn(c * 1.7, r * 1.3, 2); if (e > 1.06) continue; K.add('brick', paint(xf(box(0.31, 0.18, 0.2), [x, y, -0.16 - 0.05 * vn(c, r, 5)], [rnd(-0.03, 0.03), rnd(-0.03, 0.03), 0]), tone(CLAY, 0.55, 2), 1.3)); }
      for (let r = 0; r < 9; r++) for (let c = 0; c < 8; c++) { const s = c >> 1, q = (c % 2 ? 0.17 : -0.17) * (r % 2 ? 1 : 0.85), d = 0.33, p = [[q, -d], [d, q], [-q, d], [-d, -q]][s]; K.add('brick', paint(xf(box(0.32, 0.18, 0.15), [0.62 + p[0], 1.25 + r * 0.2, -0.45 + p[1]], [0, s * PI / 2, 0]), tone(CLAY, 0.55, 2), 1.3)); }
      for (let s = 0; s < 4; s++) K.add('conc', paint(xf(box(0.98, 0.13, 0.24), [0.62 + [0, 0.37, 0, -0.37][s], 3.1, -0.45 + [-0.37, 0, 0.37, 0][s]], [0, s * PI / 2, 0.03]), tone(CONC), 1)); K.add('conc', paint(xf(cyl(0.2, 0.23, 0.5, 12, true), [0.62, 3.35, -0.45], [0.06, 0, -0.05]), tone(CLAY, 0.3), 1)); K.add('conc', paint(xf(cyl(0.16, 0.19, 0.5, 12, true), [0.62, 3.35, -0.45], [0.06, 0, -0.05]), tone(BLACK, 0.3), 1)); Gm.back = K.end(); }
    // ---- its breast: the front of a farmhouse, in two halves (s: 1 its left). Clapboards over studs, a window, the edges torn
    for (const s of [1, -1]) {
      const K = kit(), W = 1.78, H = 2.9, wy = 0.25, ww = 0.82, wh = 1.05, wx = s * 0.08; K.add('conc', paint(xf(wob(new THREE.BoxGeometry(W * 0.92, H * 0.9, 0.06, 4, 5, 1), 0.1, 2, 5), [0, 0, -0.14]), tone([0.58, 0.55, 0.48], 0.35, 3), 0.9));
      for (let i = 0; i < 5; i++) K.add('wood', paint(xf(board(0.11, H + rnd(0, 0.45), 0.13, 0.2), [-W / 2 + 0.1 + i * 0.4, -H / 2 - rnd(0, 0.25), -0.08]), tone(DARKW, 0.4), 1));
      for (let r = 0; r < 13; r++) { const y = -H / 2 + 0.1 + r * 0.22, cut = Math.abs(y - wy) < wh / 2 + 0.02, e = 0.24;
        const lo = -W / 2 - rnd(-0.1, e), hi = W / 2 + rnd(-0.1, e); for (const [x0, x1] of cut ? [[lo, wx - ww / 2 - 0.08], [wx + ww / 2 + 0.08, hi]] : [[lo, hi]]) { const l = x1 - x0; if (l < 0.1 || rnd(0, 1) < 0.05) continue; const g = paint(board(0.245, l, 0.04, 0.13), tone(WOOD, 0.42, 1.8), 1); K.add('wood', xf(g, [x0, y, 0.02], [0, 0, -PI / 2])); } }
      window4(K, wx, wy, 0.07, ww, wh, 2, 3); K.add('wood', paint(xf(box(1.15, 0.07, 0.2), [wx, wy - wh / 2 - 0.13, 0.12]), tone(PLAST, 0.3), 1));
      // a shutter hung by one hinge
      K.add('wood', paint(xf(box(0.36, 1.1, 0.05), [wx + s * 0.68, wy - 0.06, 0.12], [0.06, s * 0.35, -s * 0.16]), tone([0.3, 0.36, 0.33], 0.4), 1)); for (let i = 0; i < 6; i++) K.add('wood', paint(xf(box(0.28, 0.05, 0.05), [wx + s * (0.68 - (i - 2.5) * 0.025), wy - 0.46 + i * 0.16, 0.16], [0.5, s * 0.35, -s * 0.16]), tone([0.26, 0.32, 0.29], 0.3), 1));
      Gm['wall' + s] = K.end();
    }
    // ---- its shoulders: two lengths of a roof, the eaves outward (s: 1 its left), rafters showing under the broken edges
    for (const s of [1, -1]) {
      const K = kit(); K.add('wood', paint(xf(box(2.55, 0.06, 2.6), [0, 0, 0]), tone(DARKW, 0.5, 2), 1)); for (let i = 0; i < 6; i++) { const g = paint(board(0.12, 3.0 + rnd(0, 0.5), 0.17, 0.2), tone(WOOD, 0.45), 1); K.add('wood', xf(g, [-1.45 - rnd(0, 0.3), -0.13, -1.2 + i * 0.48], [0, rnd(-0.04, 0.04), -PI / 2])); }
      for (let i = 0; i < 3; i++) { const g = paint(board(0.1, 2.9, 0.12, 0.1), tone(DARKW, 0.4), 1); K.add('wood', xf(g, [-0.9 + i * 0.9, -0.28, -1.45], [PI / 2, 0, 0])); }
      tiles(K, -1.3, -1.32, 9, 11, 0.3, 0.24, 0.17, (a, b) => { const e = Math.min(b, 1 - b, 1 - a * 0.3), n = vn(a * 7 + s * 3, b * 7, 4); return n < 0.16 || (a < 0.16 && n < 0.6) || (e < 0.1 && n < 0.45); });
      for (let i = 0; i < 9; i++) { const g = cyl(0.14, 0.14, 0.33, 6, true, -PI / 2, PI); g.rotateX(PI / 2); K.add('tile', paint(xf(g, [-1.28, 0.2, -1.2 + i * 0.3], [0, 0, rnd(-0.1, 0.1)]), tone(TILE, 0.3, 2), 1.4)); }
      { const g = cyl(0.1, 0.1, 2.7, 7, true, PI * 0.5, PI); g.rotateX(PI / 2); K.add('rust', paint(xf(g, [1.46, 0.03, 0.05], [0.05, 0, 0]), tone(STEEL, 0.3), 1)); } K.add('rust', paint(tube([[1.45, 0, 1.2], [1.3, -0.5, 1.25], [1.5, -1.1, 1.15], [1.35, -1.7, 1.3]], 0.065, 10, 6), tone(STEEL, 0.35), 1)); K.add('rub', paint(tube([[0.9, -0.2, -1.2], [1.2, -0.9, -1.3], [0.9, -1.6, -1.1]], 0.025, 8), tone(BLACK), 1));
      const o = K.end(); if (s < 0) for (const k in o) { const g = o[k], p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); } for (const a of Object.values(g.attributes)) { const z = a.itemSize, A = a.array; for (let t = 0; t < a.count; t += 3) for (let q = 0; q < z; q++) { const u = A[(t + 1) * z + q]; A[(t + 1) * z + q] = A[(t + 2) * z + q]; A[(t + 2) * z + q] = u; } } }
      Gm['roof' + s] = o;
    }
    // ---- its head: an attic's gable, its round window the eye, a weathercock bent over on top. The origin is the neck; boards hang for teeth
    { const K = kit(), W = 0.95, E = 0.95, T = 1.95; for (let i = 0; i < 9; i++) { const x = -W + 0.105 + i * 0.21, h = E + (T - E) * (1 - Math.abs(x) / W) - 0.05, R = 0.5, cy = 0.95, in0 = Math.abs(x) < R ? Math.sqrt(R * R - x * x) : 0, c = tone(WOOD, 0.4, 1.8); if (in0 > 0.05) { K.add('wood', paint(xf(board(0.2, cy - in0 + 0.05, 0.06, 0), [x, 0, 0.72]), c, 1)); if (h - cy - in0 > 0.05) K.add('wood', paint(xf(board(0.2, h - cy - in0, 0.06, 0), [x, cy + in0, 0.72]), c, 1)); } else K.add('wood', paint(xf(board(0.2, h, 0.06, 0), [x, 0, 0.72]), c, 1)); }
      for (let i = 0; i < 9; i++) { const l = 0.22 + 0.42 * vn(i * 3.1, 2, 7), g = paint(board(0.17, l, 0.05, 0.14), tone(i % 3 ? WOOD : DARKW, 0.4, 1.8), 1); K.add('wood', xf(g, [-W + 0.105 + i * 0.21, 0.04, 0.7], [PI + rnd(-0.15, 0.15), 0, rnd(-0.12, 0.12)])); }
      K.add('wood', paint(xf(new THREE.TorusGeometry(0.5, 0.075, 7, 24), [0, 0.95, 0.77]), tone(PLAST, 0.25), 1)); K.add('wood', paint(xf(box(0.06, 0.98, 0.05), [0, 0.95, 0.77]), tone(PLAST), 1)); K.add('wood', paint(xf(box(0.98, 0.06, 0.05), [0, 0.95, 0.77]), tone(PLAST), 1)); K.add('glass', paint(xf(new THREE.CircleGeometry(0.47, 24), [0, 0.95, 0.73]), (x, y, z, a, b, c, o) => { const k = 1.1 - 0.9 * Math.hypot(x, y - 0.95) + 0.3 * (vn(x * 9, y * 9, 1) - 0.5); o[0] = o[1] = o[2] = clamp(k * 1.7, 0.35, 1.7); }, 1));
      for (const s of [-1, 1]) { for (let r = 0; r < 4; r++) { const g = paint(board(0.25, 1.45 + rnd(0, 0.3), 0.05, 0.25), tone(WOOD, 0.42, 1.8), 1); K.add('wood', xf(g, [s * W, 0.12 + r * 0.24, 0.72], [-PI / 2, PI / 2, 0])); } const sl = Math.atan2(T - E, W), q = kit(); q.add('wood', paint(xf(box(1.6, 0.06, 2.0), [0.66, 0, -0.1]), tone(DARKW, 0.4), 1)); tiles(q, -0.02, -1.12, 5, 9, 0.3, 0.235, 0.14, (a, b) => vn(a * 6 + s, b * 6, 9) < 0.17 || (b < 0.15 && vn(a * 9, s, 2) < 0.6)); q.add('wood', paint(xf(box(1.55, 0.2, 0.07), [0.7, -0.05, 0.96]), tone(PLAST, 0.3), 1)); const e = q.end(); for (const k in e) { xf(e[k], [0, T + 0.02, 0], [0, s < 0 ? PI : 0, 0]); const g = e[k], m = new THREE.Matrix4().makeTranslation(0, T + 0.02, 0).multiply(new THREE.Matrix4().makeRotationZ(-s * sl)).multiply(new THREE.Matrix4().makeTranslation(0, -T - 0.02, 0)); g.applyMatrix4(m); K.add(k, g); } }
      for (let i = 0; i < 8; i++) { const g = cyl(0.13, 0.13, 0.3, 6, true, -PI / 2, PI); g.rotateX(PI / 2); K.add('tile', paint(xf(g, [0, T + 0.14, 0.85 - i * 0.27], [0, 0, rnd(-0.1, 0.1)]), tone(TILE, 0.3, 2), 1.4)); }
      K.add('rust', paint(tube([[0, 2.0, 0.3], [0.03, 2.6, 0.3], [0.22, 3.15, 0.26]], 0.03, 8, 5), tone(BLACK), 1)); for (const a of [0, PI / 2]) K.add('rust', paint(xf(rod([-0.42, 0, 0], [0.42, 0, 0], 0.018, 5), [0.04, 2.66, 0.3], [0, a, -0.1]), tone(BLACK), 1)); K.add('rust', paint(xf(cyl(0, 0.07, 0.17, 4), [0.5, 2.62, 0.3], [0, 0, -PI / 2]), tone(BLACK), 1));
      { const sh = new THREE.Shape([[-0.36, 0.3], [-0.22, 0.12], [-0.1, 0], [0.12, 0], [0.24, 0.16], [0.26, 0.34], [0.36, 0.36], [0.27, 0.44], [0.22, 0.52], [0.15, 0.44], [0.1, 0.22], [-0.06, 0.2], [-0.16, 0.34], [-0.3, 0.46]].map((q) => new THREE.Vector2(...q))), g = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }); K.add('rust', paint(xf(g, [0.22, 3.12, 0.25], [0, 0.3, -0.35]), tone([0.3, 0.27, 0.22], 0.3), 1)); }
      K.add('conc', paint(xf(box(1.8, 0.1, 1.3), [0, 0.02, 0.05]), tone(DARKW), 1)); K.add('rub', paint(xf(box(1.7, 1.2, 0.06), [0, 0.7, -0.35]), tone([0.05, 0.05, 0.05]), 1)); Gm.head = K.end(); }
    // ---- its hips: a water tank in its hoops, a stove, tyres, whatever else
    { const K = kit(); K.add('wood', paint(xf(cyl(0.86, 0.74, 1.15, 14), [0, 0, 0], [0.1, 0, 0.14]), (x, y, z, nx, ny, nz, o) => { const a = Math.floor(Math.atan2(z, x) * 5) * 3.1, k = 0.55 + 0.5 * vn(a, 1, 2) + 0.15 * vn(x * 9, y * 2, z * 9); o[0] = DARKW[0] * k * 1.5; o[1] = DARKW[1] * k * 1.5; o[2] = DARKW[2] * k * 1.5; }, 1)); for (const y of [-0.42, 0, 0.42]) K.add('rust', paint(xf(new THREE.TorusGeometry(0.82 + y * 0.1, 0.035, 5, 22), [0, y, 0], [PI / 2 + 0.1, 0.14, 0]), tone(STEEL), 1));
      const tyre = (x, y, z, rx, ry) => { K.add('rub', paint(xf(new THREE.TorusGeometry(0.34, 0.13, 8, 20), [x, y, z], [rx, ry, 0]), tone([0.12, 0.12, 0.125], 0.3, 6), 2)); K.add('rust', paint(xf(cyl(0.22, 0.22, 0.14, 12), [x, y, z], [rx + PI / 2, 0, -ry]), tone(STEEL, 0.4), 1)); }; tyre(0.75, 0.25, 0.55, 0.3, 0.7); tyre(-0.5, -0.62, 0.5, 1.1, 0.2); K.add('car', paint(xf(box(0.75, 1.15, 0.65), [-0.78, 0.25, 0.3], [0.2, 0.5, 0.35]), tone([1.2, 1.15, 1.05], 0.25), 1)); K.add('rust', paint(xf(box(0.05, 0.5, 0.06), [-0.62, 0.45, 0.68], [0.2, 0.5, 0.35]), tone(STEEL), 1));
      for (let i = 0; i < 9; i++) { const a = i * 2.4, g = paint(board(0.17, rnd(0.9, 1.7), 0.05, 0.25), tone(i % 2 ? WOOD : DARKW, 0.4), 1); K.add('wood', xf(g, [Math.cos(a) * 0.55, -0.3, Math.sin(a) * 0.55], [PI - 0.35 * Math.sin(a), a, 0.35 * Math.cos(a)])); } Gm.pelvis = K.end(); }

    // ---------------------------------------------------------------- the left arm: a bridge's beam, a pylon's leg, a car
    const beamG = (l) => { const K = kit(), g = wob(new THREE.BoxGeometry(0.92, l - 0.5, 0.8, 4, 9, 4), 0.2, 2.6, 11); g.translate(0, -l / 2, 0); K.add('conc', paint(g, (x, y, z, nx, ny, nz, o) => { const k = 0.62 + 0.5 * fbm(x * 2, y * 1.2, z * 2), e = 1 - 0.35 * clamp((Math.abs(y + l / 2) - l * 0.3) * 2, 0, 1); for (let i = 0; i < 3; i++) o[i] = CONC[i] * k * e; if (vn(x * 1.6, y * 6, z * 1.6) > 0.8) { o[0] *= 0.8; o[1] *= 0.62; o[2] *= 0.5; } }, 0.8)); K.add('conc', paint(xf(lump(0.9, 0.5, 0.8, 3), [0, -0.3, 0]), tone(CONC, 0.4), 0.8)); K.add('conc', paint(xf(lump(0.85, 0.5, 0.75, 8), [0, -l + 0.3, 0]), tone(CONC, 0.4), 0.8)); for (const e of [0, 1]) for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; K.add('rust', paint(rebar(Math.cos(a) * 0.3, e ? -l + 0.2 : -0.2, Math.sin(a) * 0.26, Math.cos(a) * 0.3, e ? -1 : 1, Math.sin(a) * 0.3, rnd(0.35, 0.65)), tone([0.5, 0.3, 0.2], 0.3), 1)); } for (const y of [-0.9, -1.8]) K.add('rust', paint(xf(box(1.02, 0.12, 0.9), [0, y, 0]), tone(STEEL, 0.4), 1)); return K.end(); };
    Gm.upA = beamG(LA[0]);
    { const K = kit(); girder(K, 'rust', LA[1], 0.44, 0.34, 0.06, 4); K.add('rust', paint(xf(lump(0.95, 0.4, 0.95, 5, 1), [0, -0.05, 0]), tone([0.45, 0.3, 0.22], 0.4), 1)); K.add('rust', paint(xf(box(0.9, 0.16, 0.9), [0, -LA[1] + 0.1, 0], [0, 0.2, 0.06]), tone(STEEL, 0.4), 1)); for (const s of [-1, 1]) { K.add('rust', paint(rod([0, -0.8, 0], [s * 1.15, -0.95, 0.1], 0.045, 5), tone(STEEL), 1)); for (let i = 0; i < 5; i++) K.add('conc', paint(xf(cyl(0.11, 0.06, 0.07, 9), [s * 1.1, -1.03 - i * 0.085, 0.1]), tone([0.42, 0.27, 0.2], 0.2), 1)); K.add('rub', paint(tube([[s * 1.1, -1.45, 0.1], [s * 0.9, -2.1, 0.5], [s * 1.2, -2.8, 0.2], [s * 0.8, -3.3, 0.4]], 0.022, 12, 4), tone(BLACK), 1)); } Gm.foA = K.end(); }
    // the car, its nose down -y, its roof to +z
    { const K = kit(), L = 3.5, prof = [[-1.75, 0.12], [-1.72, 0.5], [-1.5, 0.66], [-0.72, 0.76], [-0.15, 1.2], [0.75, 1.22], [1.25, 0.82], [1.68, 0.76], [1.76, 0.5], [1.74, 0.14], [1.3, 0.06], [-1.3, 0.06]];
      const sh = new THREE.Shape(prof.map((q) => new THREE.Vector2(...q))), g = new THREE.ExtrudeGeometry(sh, { depth: 1.34, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.07, bevelSegments: 2, steps: 5 }); g.translate(0, 0, -0.67); { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = clamp((y - 0.75) / 0.5, 0, 1); p.setZ(i, z * (1 - 0.16 * up)); const d = 0.16 * (vn(x * 1.7 + 3, y * 2.2, z * 1.9) - 0.5); p.setXYZ(i, x * (1 - 0.06 * clamp(-x - 1.1, 0, 1)) + d, y + d * 0.8 * up + d * 0.5, p.getZ(i) + d * 0.6); } g.computeVertexNormals(); }
      K.add('car', paint(g, (x, y, z, nx, ny, nz, o) => { const n = fbm(x * 2.2, y * 2.2, z * 2.2), r = clamp((n - 0.56) * 7 + clamp(0.3 - y, 0, 1) * 1.6, 0, 1), k = 0.85 + 0.35 * vn(x * 5, y * 5, z * 5); o[0] = lerp(k, 0.62, r); o[1] = lerp(k, 0.3, r); o[2] = lerp(k, 0.17, r); }, 0.8));
      const gl = (pts, off, flip) => { const P = []; for (const t of [[0, 1, 2], [0, 2, 3]]) for (const i of flip ? [t[0], t[2], t[1]] : t) P.push(...pts[i].map((v, j) => v + off[j])); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.computeVertexNormals(); K.add('rub', paint(q, tone([0.05, 0.065, 0.075], 0.4, 4), 1)); };
      for (const s of [-1, 1]) { const f = s < 0; gl([[-0.58, 0.8, s * 0.745], [0.22, 0.8, s * 0.745], [0.22, 1.13, s * 0.67], [-0.12, 1.13, s * 0.67]], [0, 0, s * 0.03], f); gl([[0.32, 0.8, s * 0.745], [1.05, 0.82, s * 0.745], [0.74, 1.13, s * 0.67], [0.32, 1.13, s * 0.67]], [0, 0, s * 0.03], f); K.add('rust', paint(xf(box(0.2, 0.035, 0.03), [0.1, 0.66, s * 0.78]), tone(STEEL), 1)); K.add('rub', paint(xf(box(0.015, 0.55, 0.02), [0.27, 0.5, s * 0.772]), tone(BLACK), 1)); K.add('car', paint(xf(box(0.1, 0.1, 0.2), [-0.62, 0.84, s * 0.86]), tone([0.8, 0.8, 0.8]), 1)); }
      gl([[-0.66, 0.82, -0.62], [-0.66, 0.82, 0.62], [-0.2, 1.17, 0.56], [-0.2, 1.17, -0.56]], [-0.05, 0.06, 0]); gl([[1.18, 0.88, 0.62], [1.18, 0.88, -0.62], [0.8, 1.17, -0.56], [0.8, 1.17, 0.56]], [0.05, 0.05, 0]);
      for (const [x, s] of [[-1.05, 1], [-1.05, -1], [1.08, 1]]) { K.add('rub', paint(xf(new THREE.TorusGeometry(0.23, 0.105, 8, 18), [x, 0.12, s * 0.68]), tone([0.11, 0.11, 0.115], 0.3, 6), 2)); K.add('rust', paint(xf(cyl(0.16, 0.16, 0.12, 12), [x, 0.12, s * 0.72], [PI / 2, 0, 0]), tone([0.6, 0.6, 0.6], 0.3), 1)); } K.add('rust', paint(rod([1.08, 0.12, 0.3], [1.08, 0.12, -0.78], 0.045, 6), tone(STEEL), 1)); K.add('rust', paint(xf(cyl(0.17, 0.17, 0.05, 12), [1.08, 0.12, -0.76], [PI / 2, 0, 0]), tone([0.5, 0.33, 0.24]), 1));
      for (const x of [-1.05, 1.08]) for (const s of [-1, 1]) K.add('rub', paint(xf(cyl(0.37, 0.37, 0.03, 16), [x, 0.16, s * 0.775], [PI / 2, 0, 0]), tone([0.04, 0.04, 0.04]), 1));
      K.add('rust', paint(xf(box(0.1, 0.14, 1.5), [-1.82, 0.3, 0.03], [0, 0.07, 0.12]), tone([0.62, 0.62, 0.62], 0.35), 1)); K.add('rust', paint(xf(box(0.1, 0.14, 1.45), [1.82, 0.32, 0], [0.12, -0.05, 0]), tone([0.62, 0.62, 0.62], 0.35), 1)); for (const s of [-1, 1]) { K.add(s > 0 ? 'glass' : 'rub', paint(xf(cyl(0.12, 0.12, 0.05, 12), [-1.79, 0.52, s * 0.5], [0, 0, PI / 2]), tone(s > 0 ? [1, 1, 1] : [0.07, 0.07, 0.07], 0.1), 1)); K.add('rust', paint(xf(new THREE.TorusGeometry(0.125, 0.025, 5, 14), [-1.8, 0.52, s * 0.5], [0, PI / 2, 0]), tone(STEEL), 1)); } for (let i = 0; i < 6; i++) K.add('rub', paint(xf(box(0.03, 0.035, 0.66), [-1.79, 0.42 + i * 0.045, 0]), tone(i % 2 ? [0.5, 0.5, 0.5] : BLACK), 1));
      K.add('rust', paint(xf(box(2.6, 0.08, 0.5), [0, 0.03, 0]), tone([0.25, 0.2, 0.17]), 1)); K.add('rust', paint(rod([-1, 0, 0.3], [1.7, 0.0, 0.34], 0.05, 6), tone([0.4, 0.28, 0.2]), 1));
      // (the nose along -x there: stood on it, its roof to the front)
      const o = K.end(); for (const k in o) { o[k].applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0))); xf(o[k], [0, -L / 2 + 0.35 - 0.2, -0.6], undefined, 1.12); } Gm.carA = o; }

    // ---------------------------------------------------------------- the right arm: timbers in an iron sheet, a tree, a utility pole
    { const K = kit(), l = LB[0]; for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2, r = i === 6 ? 0 : 0.27, g = paint(board(0.24, l + rnd(-0.2, 0.5), 0.24, 0.3), tone(i % 2 ? WOOD : DARKW, 0.4), 1); K.add('wood', xf(g, [Math.cos(a) * r, rnd(-0.05, 0.25), Math.sin(a) * r], [PI + rnd(-0.07, 0.07), a, rnd(-0.07, 0.07)])); }
      { const n = 30, h = 1.35, P = [], ix = []; for (let j = 0; j < 2; j++) for (let i = 0; i <= n; i++) { const a = i / n * 5.0 - 0.6, r = 0.53 + 0.035 * Math.cos(i * 2.1) + (i > n - 6 ? (i - n + 6) * 0.05 : 0); P.push(Math.cos(a) * r, -0.5 - j * h - 0.1 * vn(i * 0.7, j, 3), Math.sin(a) * r); } for (let i = 0; i < n; i++) ix.push(i, i + 1, i + n + 1, i + 1, i + n + 2, i + n + 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals(); K.add('sheet', paint(g, (x, y, z, a, b, c, o) => { const r = clamp((fbm(x * 2, y * 2, z * 2) - 0.45) * 5, 0, 1); o[0] = lerp(0.52, 0.42, r); o[1] = lerp(0.54, 0.24, r); o[2] = lerp(0.54, 0.14, r); }, 1)); }
      for (const y of [-0.4, -1.95]) { K.add('rub', paint(xf(new THREE.TorusGeometry(0.5, 0.045, 5, 18), [0, y, 0], [PI / 2 + 0.06, 0, 0]), tone([0.32, 0.27, 0.2], 0.3), 2)); K.add('rub', paint(xf(new THREE.TorusGeometry(0.5, 0.045, 5, 18), [0, y - 0.1, 0], [PI / 2 - 0.05, 0.04, 0]), tone([0.32, 0.27, 0.2], 0.3), 2)); } Gm.upB = K.end(); }
    { const K = kit(), l = LB[1], g = new THREE.CylinderGeometry(0.44, 0.27, l, 12, 10); g.translate(0, -l / 2, 0); { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)), r = Math.hypot(p.getX(i), p.getZ(i)) * (1 + 0.2 * (vn(Math.cos(a) * 3, y * 0.9, Math.sin(a) * 3) - 0.5) + 0.3 * Math.max(0, y + 0.5) * (0.5 + 0.5 * Math.cos(a * 4))); p.setX(i, Math.cos(a) * r + 0.1 * Math.sin(y * 1.7)); p.setZ(i, Math.sin(a) * r); } g.computeVertexNormals(); } K.add('wood', paint(g, (x, y, z, nx, ny, nz, o) => { const a = Math.atan2(z, x), k = 0.45 + 0.9 * vn(Math.cos(a) * 7, y * 1.3, Math.sin(a) * 7); for (let i = 0; i < 3; i++) o[i] = BARK[i] * k * 1.5; if (y < -l + 0.05) for (let i = 0; i < 3; i++) o[i] = HEART[i] * (0.7 + 0.4 * vn(x * 14, 1, z * 14)); }, 0.9));
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + 0.3, r = rnd(0.5, 1.0); K.add('wood', paint(tube([[Math.cos(a) * 0.3, -0.15, Math.sin(a) * 0.3], [Math.cos(a) * (0.3 + r * 0.5), 0.16 + rnd(0, 0.25), Math.sin(a) * (0.3 + r * 0.5)], [Math.cos(a + 0.4) * (0.3 + r), 0.05 + rnd(-0.3, 0.4), Math.sin(a + 0.4) * (0.3 + r)]], 0.07, 7, 5), tone(BARK, 0.5, 3), 1)); } for (const [y, a, q] of [[-0.9, 0.6, 1.1], [-1.5, 3.2, 1.4], [-1.9, 1.9, 0.8], [-2.2, 5, 0.9]]) { const e = [Math.cos(a) * (0.3 + q), y - 0.5 * q, Math.sin(a) * (0.3 + q)]; K.add('wood', paint(rod([Math.cos(a) * 0.2, y, Math.sin(a) * 0.2], e, 0.1, 6, 0.045), tone(BARK, 0.5, 3), 1)); for (const t of [-0.5, 0.5]) K.add('wood', paint(rod(e, [e[0] + Math.cos(a + t) * 0.5, e[1] - 0.35, e[2] + Math.sin(a + t) * 0.5], 0.04, 4, 0.012), tone(BARK, 0.5, 3), 1)); } K.add('conc', paint(xf(lump(0.7, 0.4, 0.7, 6, 1), [0, 0.05, 0]), tone([0.3, 0.24, 0.18], 0.4), 1)); Gm.foB = K.end(); }
    // the pole: gripped a fifth of its length from its foot; cross-arms, insulators, a transformer at the far end, its wires trailing
    { const K = kit(), E = LB[2], y0 = 1.7; const g = new THREE.CylinderGeometry(0.21, 0.14, E + y0, 10, 6); g.translate(0, (y0 - E) / 2, 0); K.add('wood', paint(g, (x, y, z, nx, ny, nz, o) => { const k = 0.6 + 0.6 * vn(x * 16, y * 0.8, z * 16); for (let i = 0; i < 3; i++) o[i] = [0.42, 0.35, 0.28][i] * k * 1.3; }, 0.9)); K.add('conc', paint(xf(lump(0.75, 0.9, 0.75, 9), [0, y0, 0]), tone(CONC, 0.4), 0.9)); for (let i = 0; i < 4; i++) K.add('rust', paint(rebar(Math.cos(i * 1.6) * 0.2, y0 + 0.3, Math.sin(i * 1.6) * 0.2, Math.cos(i * 1.6) * 0.4, 1, Math.sin(i * 1.6) * 0.4, 0.4), tone([0.5, 0.3, 0.2]), 1));
      for (const [y, w, rz] of [[-E + 0.35, 1.15, 0.05], [-E + 1.05, 0.95, -0.12]]) { K.add('wood', paint(xf(box(w * 2, 0.15, 0.13), [0, y, 0.16], [0, 0, rz]), tone(DARKW, 0.4), 1)); for (const s of [-1, 1]) K.add('rust', paint(rod([0, y + 0.5, 0.15], [s * w * 0.62, y + 0.04, 0.17], 0.025, 4), tone(STEEL), 1)); for (const q of [-0.92, -0.45, 0.45, 0.92]) for (let i = 0; i < 3; i++) K.add('conc', paint(xf(cyl(0.05 + 0.012 * i, 0.075, 0.07, 8), [q * w, y - 0.11 - i * 0.07 + q * w * rz, 0.16]), tone([0.78, 0.76, 0.7], 0.15), 1)); }
      K.add('rust', paint(xf(cyl(0.3, 0.3, 0.85, 14), [0.42, -E + 1.85, 0.12]), tone([0.48, 0.5, 0.5], 0.35), 1)); for (const y of [-0.3, 0.3]) K.add('rust', paint(xf(new THREE.TorusGeometry(0.305, 0.022, 4, 16), [0.42, -E + 1.85 + y, 0.12], [PI / 2, 0, 0]), tone(STEEL), 1)); for (const s of [-1, 1]) K.add('conc', paint(xf(cyl(0.04, 0.06, 0.2, 7), [0.42 + s * 0.13, -E + 1.33, 0.12]), tone([0.7, 0.68, 0.62], 0.1), 1)); K.add('rust', paint(xf(box(0.4, 0.07, 0.1), [0.2, -E + 1.85, 0.1]), tone(STEEL), 1));
      for (const [x, y, a] of [[-1.05, -E + 0.3, 0.4], [1.05, -E + 0.3, -0.5], [-0.85, -E + 1, 0.9], [0.5, -E + 0.3, 0.1]]) K.add('rub', paint(tube([[x, y, 0.2], [x * 1.25, y + 0.9, 0.45 + a * 0.3], [x * 1.05 + a * 0.4, y + 1.9, 0.3], [x * 1.35, y + 2.9, 0.7 * a]], 0.02, 14, 4), tone(BLACK), 1)); for (let i = 0; i < 7; i++) K.add('rust', paint(xf(cyl(0.018, 0.018, 0.34, 4), [0, -0.6 - i * 0.42, 0.16], [PI / 2, 0, i % 2 ? 0.5 : -0.5]), tone(STEEL), 1)); K.add('sheet', paint(xf(box(0.34, 0.5, 0.02), [0, -1.7, 0.21]), tone([0.5, 0.48, 0.3], 0.4, 4), 1)); Gm.poleB = K.end(); }

    // ---------------------------------------------------------------- what flies about it, what it throws
    const bits = (n, R, h, sd) => { const K = kit(); SEEDN = sd; for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + rnd(-0.2, 0.2), r = R * rnd(0.82, 1.14), y = rnd(-h, h), p = [Math.cos(a) * r, y, Math.sin(a) * r], e = [rnd(0, 6), rnd(0, 6), rnd(0, 6)], q = i % 7; if (q === 0 || q === 3 || q === 5) K.add('wood', xf(paint(board(rnd(0.12, 0.24), rnd(0.6, 1.4), 0.05, 0.2), tone(q ? WOOD : DARKW, 0.45), 1), p, e)); else if (q === 1) K.add('conc', xf(paint(lump(rnd(0.25, 0.5), rnd(0.2, 0.4), rnd(0.25, 0.45), i, 1), tone(CONC, 0.4), 1), p, e)); else if (q === 2) { const g = new THREE.CylinderGeometry(0.17, 0.17, 0.42, 5, 1, true, -1, 2); K.add('tile', xf(paint(g, tone(TILE, 0.3), 1.4), p, e)); } else if (q === 4) K.add('sheet', xf(paint(wob(new THREE.PlaneGeometry(0.9, 0.6, 5, 2), 0.25, 3, i), tone([0.5, 0.46, 0.42], 0.5), 1), p, e)); else K.add('rub', xf(paint(new THREE.TorusGeometry(0.26, 0.1, 6, 14), tone([0.12, 0.12, 0.125], 0.3), 2), p, e)); } return K.end(); };
    Gm.ring = [bits(9, 1.05, 0.25, 11), bits(12, 1.5, 0.35, 23), bits(14, 2.05, 0.4, 37), bits(12, 3.5, 1.5, 51)];
    { const J = []; let K;
      K = kit(); K.add('conc', paint(lump(1.5, 1.05, 1.2, 21), tone(CONC, 0.4), 0.8)); for (let i = 0; i < 7; i++) K.add('rust', paint(rebar(rnd(-0.4, 0.4), 0.3, rnd(-0.4, 0.4), rnd(-0.6, 0.6), 1, rnd(-0.6, 0.6), 0.7), tone([0.5, 0.3, 0.2]), 1)); J.push(K.end());
      K = kit(); K.add('car', paint(box(0.95, 1.8, 0.85), tone([1.25, 1.2, 1.1], 0.3), 0.8)); K.add('rub', paint(xf(box(0.97, 0.025, 0.87), [0, 0.35, 0]), tone(BLACK), 1)); K.add('rust', paint(xf(box(0.05, 0.5, 0.07), [0.36, 0, 0.46]), tone(STEEL), 1)); K.add('rust', paint(xf(box(0.05, 0.24, 0.07), [0.36, 0.55, 0.46]), tone(STEEL), 1)); K.add('rub', paint(xf(box(0.8, 0.3, 0.04), [0, -0.72, -0.44]), tone(BLACK), 1)); J.push(K.end());
      K = kit(); for (const s of [-1, 1]) { K.add('rub', paint(xf(new THREE.TorusGeometry(0.46, 0.18, 9, 20), [s * 0.75, 0, 0], [0, PI / 2, 0]), tone([0.12, 0.12, 0.125], 0.3, 6), 2)); K.add('rust', paint(xf(cyl(0.3, 0.3, 0.2, 12), [s * 0.75, 0, 0], [0, 0, PI / 2]), tone(STEEL, 0.4), 1)); } K.add('rust', paint(rod([-0.75, 0, 0], [0.75, 0, 0], 0.07, 7), tone([0.4, 0.28, 0.2]), 1)); K.add('rust', paint(xf(lump(0.45, 0.45, 0.45, 2, 1), [0, 0, 0]), tone([0.3, 0.24, 0.2]), 1)); J.push(K.end());
      K = kit(); K.add('wood', paint(xf(box(1.5, 0.07, 1.4), [0, 0, 0]), tone(DARKW, 0.4), 1)); for (let i = 0; i < 4; i++) K.add('wood', xf(paint(board(0.12, 1.9, 0.14, 0.2), tone(WOOD, 0.4), 1), [-0.9, -0.1, -0.6 + i * 0.4], [0, 0, -PI / 2])); tiles(K, -0.76, -0.72, 5, 6, 0.3, 0.24, 0.16, (a, b) => vn(a * 8, b * 8, 3) < 0.15); J.push(K.end());
      Gm.junk = J; }
    { const K = kit(); for (let i = 0; i < 5; i++) { const g = new THREE.CylinderGeometry(0.22, 0.21, 0.5, 5, 1, true, -1, 2); g.rotateX(PI / 2); K.add('tile', xf(paint(g, tone(TILE, 0.3), 1.4), [Math.cos(i * 2.5) * 0.25, Math.sin(i * 2.5) * 0.25, -i * 0.3], [0.3, 0, i * 1.3])); } Gm.shard = K.end(); }
    // ---- the house that falls: its floor at 0, 5.6 wide, 4.8 deep, its ridge along x
    { const K = kit(), W = 5.4, D = 4.6, H = 2.7, T = 1.9; for (const s of [-1, 1]) { for (let r = 0; r < 9; r++) { const c = tone(WOOD, 0.35, 1); K.add('wood', xf(paint(board(0.32, W + rnd(0, 0.15), 0.07, 0), c, 0.7), [-W / 2, 0.15 + r * 0.3, s * D / 2], [0, 0, -PI / 2])); } 
        const q = kit(); window4(q, -1.55, 1.5, 0, 0.95, 1.1, 2, 2); window4(q, 1.55, 1.5, 0, 0.95, 1.1, 2, 2); q.add('wood', paint(xf(box(1.05, 2.05, 0.1), [0, 1.03, 0.02]), tone([0.34, 0.2, 0.15], 0.3), 1)); q.add('wood', paint(xf(box(1.3, 0.12, 0.14), [0, 2.12, 0.02]), tone(PLAST), 1)); const e = q.end(); for (const k in e) K.add(k, xf(e[k], [0, 0, s * (D / 2 + 0.05)], [0, s > 0 ? 0 : PI, 0]));
        for (let r = 0; r < 14; r++) { const y = 0.15 + r * 0.32, k = y < H ? 1 : 1 - (y - H) / T, c = tone(WOOD, 0.35, 1); if (k < 0.08) continue; K.add('wood', xf(paint(board(0.34, D * k, 0.07, 0), c, 0.7), [s * W / 2, y, -D * k / 2], [PI / 2, PI / 2, 0])); }
        const sl = Math.atan2(T, D / 2), L = Math.hypot(T, D / 2) + 0.35, z = kit(); z.add('wood', paint(xf(box(L, 0.09, W + 0.7), [L / 2, 0, 0]), tone(DARKW, 0.3), 1)); tiles(z, 0.02, -W / 2 - 0.33, 8, 20, L / 8, 0.305, 0.2, (a, b) => vn(a * 9 + s, b * 9, 2) < 0.1); const f = z.end(); for (const k in f) { f[k].applyMatrix4(new THREE.Matrix4().makeTranslation(0, H + T, 0).multiply(new THREE.Matrix4().makeRotationY(s > 0 ? -PI / 2 : PI / 2)).multiply(new THREE.Matrix4().makeRotationZ(-sl))); K.add(k, f[k]); } }
      K.add('conc', paint(wob(xf(new THREE.BoxGeometry(W + 0.3, 0.35, D + 0.3, 8, 1, 7), [0, 0, 0]), 0.2, 2, 4), tone(CONC, 0.4), 0.7)); K.add('brick', paint(xf(box(0.75, 1.5, 0.75), [1.5, H + T - 0.1, -0.7]), tone(CLAY, 0.4, 3), 0.8)); K.add('conc', paint(xf(box(0.9, 0.12, 0.9), [1.5, H + T + 0.7, -0.7]), tone(CONC), 1)); K.add('rub', paint(xf(box(W - 0.1, H, D - 0.1), [0, H / 2, 0]), tone([0.05, 0.05, 0.05]), 1)); Gm.house = K.end(); }
    return (GEO = Gm);
  }
  // ================================================================ the body
  const coated = (tex, o) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.9 }); HB().coat(m, tex, o); m.userData.regrained = true; m.envMapIntensity = 0.5; return m; };
  function canvasTex(w, h, draw) {
    if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  let STREAK = null;
  // the funnel's skin: long slanting streaks, thick and thin, running right round
  const streak = () => STREAK || (STREAK = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6c6c6c'; g.fillRect(0, 0, w, h); SEEDN = 5; g.lineCap = 'round';
    for (let i = 0; i < 150; i++) { const x = rnd(0, w), y = rnd(0, h), l = rnd(40, 190), k = rnd(40, 255) | 0, q = rnd(1, 7); g.strokeStyle = `rgba(${k},${k},${k},${rnd(0.1, 0.55).toFixed(2)})`; g.lineWidth = q; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + l, y + oy - l * 0.22); g.stroke(); } }
  }));
  const CORE_VS = 'varying vec3 vP; varying vec3 vN; varying vec3 vE; void main() { vP = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vE = -m.xyz; gl_Position = projectionMatrix * m; }';
  const CORE_FS = `uniform float uT, uK; uniform vec3 uC, uH; varying vec3 vP; varying vec3 vN; varying vec3 vE;
    float h3(vec3 p) { return fract(sin(dot(p, vec3(12.7, 78.2, 37.7))) * 43758.5); }
    float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0);
      return mix(mix(mix(h3(i), h3(i + e.yxx), f.x), mix(h3(i + e.xyx), h3(i + e.yyx), f.x), f.y), mix(mix(h3(i + e.xxy), h3(i + e.yxy), f.x), mix(h3(i + e.xyy), h3(i + 1.0), f.x), f.y), f.z); }
    void main() {
      float y = vP.y, a = uT * 2.6 + y * 3.2, c = cos(a), s = sin(a); vec3 q = vec3(vP.x * c - vP.z * s, y * 2.1, vP.x * s + vP.z * c) * 2.6;
      float n = n3(q + uT * 0.4) * 0.65 + n3(q * 2.3 - uT * 0.7) * 0.35, v = smoothstep(0.42, 0.72, n), f = max(0.0, dot(normalize(vN), normalize(vE)));
      vec3 k = mix(uC * 0.55, uH, v * 0.85) * (0.5 + 0.75 * f) + uC * pow(1.0 - f, 2.0) * 0.8;
      gl_FragColor = vec4(k * uK, 1.0);
    }`;
  const BAND_FS = `uniform float uK, uT, uR0, uR1; varying vec2 vQ;
    float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
    float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); }
    void main() {
      float r = length(vQ), d = min(r - uR0, uR1 - r), w = (uR1 - uR0) * 0.5; if (d < 0.0 || uK <= 0.001) discard;
      float k = min(1.0, uK), on = clamp(uK - 1.0, 0.0, 1.0), a = atan(vQ.y, vQ.x), g = n2(vec2(a * 9.0 - uT * 9.0 + r * 1.3, r * 2.2)) * 0.6 + n2(vQ * 3.1) * 0.4;
      float edge = smoothstep(0.16, 0.06, d), fill = smoothstep(k * w + 0.12, k * w - 0.12, d);
      float A = edge * 0.95 + (0.1 + 0.3 * fill) * (0.65 + 0.7 * g) + on * 0.25 * g; vec3 c = mix(vec3(0.86, 0.17, 0.05), vec3(1.0, 0.52, 0.2), edge * 0.7 + on * 0.3);
      gl_FragColor = vec4(c, clamp(A, 0.0, 0.95) * min(1.0, uK * 6.0));
      #include <colorspace_fragment>
    }`;
  const BANDS = [[3.1, 6.3], [6.6, 10.0], [10.3, 13.7]];
  function makeMats() {
    const soft = G.Tex && G.Tex.spr ? G.Tex.spr.soft : null, two = { side: THREE.DoubleSide };
    const glow = (o) => new THREE.MeshBasicMaterial(Object.assign({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, map: soft }, o));
    const glass = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.25, vertexColors: true, side: THREE.DoubleSide, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0 });
    // (the panes let the light through unevenly: what lies at the corners counts for it too)
    glass.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor;'); }; glass.customProgramCacheKey = () => 'fbTwisterGlass';
    const shell = (op) => { const t = streak(), q = t ? t.clone() : null; if (q) { q.needsUpdate = true; q.repeat.set(2, 1); } return new THREE.MeshStandardMaterial({ color: 0x8f958f, vertexColors: true, roughness: 1, alphaMap: q, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, emissive: new THREE.Color(0x8f958f), emissiveIntensity: 0.16 }); };
    const M = { wood: coated('nowWood'), tile: coated('plConc', two), conc: coated('plConc'), rust: coated('steel', { roughness: 0.85, metalness: 0.35 }), car: coated('plPaint', { metalness: 0.15 }), rub: coated('polymer', two), brick: coated('nowClay'), sheet: coated('plCorr', two), glass,
      core: new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 }, uC: { value: new THREE.Color() }, uH: { value: new THREE.Color() } }, vertexShader: CORE_VS, fragmentShader: CORE_FS }), halo: glow({}), ray: glow({}), shellA: shell(0.6), shellB: shell(0.4),
      bands: BANDS.map(([a, b]) => new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 }, uT: { value: 0 }, uR0: { value: a }, uR1: { value: b } }, vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: BAND_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide })) };
    return M;
  }
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
  const one = (parent, geo, mat, cast) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast !== false; m.receiveShadow = cast !== false; parent.add(m); return m; };
  // ---- the pieces. at: where each hangs in the trunk (the light at its middle), turn: how; lag: how quickly it follows; lie: where it lies
  // on the floor before the storm takes it [way round, how far off, how high its middle], and how it is turned there
  const PARTS = {
    spine: { at: [0, -0.1, -0.55], turn: [0, 0, 0], lag: 15, lie: [2.9, 5.2, 0.35], lt: [PI / 2, 0.4, 0.1] },
    back: { at: [0, 0.3, -1.45], turn: [-0.06, 0, 0.04], lag: 11, lie: [3.6, 7.4, 0.35], lt: [-1.45, 0.5, 0] },
    cage: { at: [0, -0.02, 0.02], turn: [0, 0, 0], lag: 15, lie: [0.5, 3.2, 0.5], lt: [0.5, 0.8, 1.2] },
    wallL: { at: [1.0, -0.02, 1.42], turn: [-0.07, 0.3, 0.05], lag: 10, lie: [0.95, 6.2, 0.2], lt: [-1.5, 0.3, 0] },
    wallR: { at: [-1.0, -0.06, 1.42], turn: [-0.07, -0.3, -0.07], lag: 10, lie: [5.3, 6.4, 0.2], lt: [-1.5, -0.5, 0.2] },
    roofL: { at: [2.45, 2.15, 0], turn: [0.04, -0.05, -0.5], lag: 9, lie: [1.7, 7.2, 0.35], lt: [0.12, 0.4, 0.1] },
    roofR: { at: [-2.45, 2.2, 0], turn: [0.04, 0.05, 0.56], lag: 9, lie: [4.4, 7.0, 0.35], lt: [-0.1, 1.4, -0.12] },
    head: { at: [0, 2.35, 0.5], turn: [0, 0, 0], lag: 12, lie: [0.0, 7.6, 0.25], lt: [-0.3, 0.35, 0.22] },
    pelvis: { at: [0, -2.35, -0.2], turn: [0, 0, 0], lag: 9, lie: [2.3, 4.0, 0.8], lt: [0.3, 0.5, 1.3] },
    upA: { arm: 0, lag: 60, lie: [1.25, 9.2, 0.45], lt: [0, 0.3, PI / 2] }, foA: { arm: 0, lag: 60, lie: [2.0, 9.6, 0.45], lt: [PI / 2, 0.9, 0.3] }, carA: { arm: 0, lag: 60, lie: [0.7, 9.4, 0.62], lt: [PI / 2 + 0.03, 0, 0.8] },
    upB: { arm: 1, lag: 60, lie: [5.0, 9.0, 0.45], lt: [PI / 2, -0.4, 0] }, foB: { arm: 1, lag: 60, lie: [4.1, 9.8, 0.5], lt: [PI / 2, 0.6, 0.1] }, poleB: { arm: 1, lag: 60, lie: [5.75, 8.6, 0.28], lt: [PI / 2, 0, 1.9] },
  };
  const NAMES = Object.keys(PARTS), GEOM = { wallL: 'wall1', wallR: 'wall-1', roofL: 'roof1', roofR: 'roof-1' };
  const SHO = [V(2.5, 1.45, 0.1), V(-2.5, 1.45, 0.1)], LN = [LA, LB];
  const H0 = 5.25, CORE = V(0, 0, 0.15), NSH = 10, NJ = 6, GONE = -40;
  function buildBody(root) {
    const Gm = geo(), M = makeMats(), J = { M, root, p: {} }, set = (j, o) => { for (const k in o) one(j, o[k], M[k], k !== 'glass'); return j; };
    for (const n of NAMES) J.p[n] = set(joint(root), Gm[GEOM[n] || n]);
    // the light: a ball of it, a haze round it, two long glints
    J.core = joint(root, 0, H0, 0); const ball = new THREE.IcosahedronGeometry(0.62, 4), flat = new THREE.PlaneGeometry(1, 1); one(J.core, ball, M.core, false); J.haze = [0, 1].map((i) => { const m = one(J.core, flat, i ? M.ray : M.halo, false); m.renderOrder = 7; return m; });
    // the funnel: two skins of wind, and what goes round in it
    const skin = (r0, r1, tw) => { const P = []; for (let i = 0; i <= 14; i++) { const y = i / 14; P.push(new THREE.Vector2(r0 + (r1 - r0) * Math.pow(y, 1.5) + 0.9 * Math.pow(1 - y, 7) + tw * Math.sin(y * 9), y)); } const g = new THREE.LatheGeometry(P, 26), q = g.attributes.position, c = new Float32Array(q.count * 4);
      // (thick with dirt near the floor, and thinned away to nothing at both its ends)
      for (let i = 0; i < q.count; i++) { const y = q.getY(i), k = 0.62 + 0.38 * y; c[i * 4] = k; c[i * 4 + 1] = k * 0.96; c[i * 4 + 2] = k * 0.9; c[i * 4 + 3] = ease(y / 0.14) * (1 - ease((y - 0.68) / 0.32)); } g.setAttribute('color', new THREE.BufferAttribute(c, 4)); return g; };
    J.fun = [[0.75, 3.1, 0.07, 'shellA'], [0.45, 1.9, 0.07, 'shellB']].map(([a, b, c, m]) => { const j = joint(root), q = one(j, skin(a, b, c), M[m], false); q.renderOrder = 4; return j; });
    J.ring = Gm.ring.map((g) => set(joint(root), g));
    J.junk = [0, 1, 2, 3, 0, 2].map((i) => set(joint(root), Gm.junk[i]));
    J.shard = []; for (let i = 0; i < NSH; i++) J.shard.push(set(joint(root, 0, GONE, 0), Gm.shard));
    J.house = set(joint(root, 0, GONE, 0), Gm.house);
    J.band = BANDS.map(([a, b], i) => { const j = joint(root, 0, 0.07 + i * 0.004, 0), m = one(j, new THREE.RingGeometry(a, b, 72, 1), M.bands[i], false); m.rotation.x = -PI / 2; m.renderOrder = 5; j.visible = false; return j; });
    // ---- what it tells the guests' pages by where these stand: how bright the light is, how hard it draws in; the three bands
    J.sig = joint(root, 0, 0, 0); J.sig2 = joint(root, 0, 0, 0); J.sig3 = joint(root, 0, 0, 0); J.own = [ball, flat, ...J.fun.map((j) => j.children[0].geometry), ...J.band.map((j) => j.children[0].geometry)];
    return J;
  }
  function applyVariant(J, k) {
    const v = VARS[k] || VARS[0], M = J.M; J.v = v; M.wood.color.setRGB(...v.wood); M.tile.color.setRGB(...v.tile); M.car.color.setRGB(...v.car); M.brick.color.setRGB(...v.brick);
    M.core.uniforms.uC.value.setHex(v.core); M.core.uniforms.uH.value.setHex(v.hot); M.halo.color.setHex(v.core); M.ray.color.setHex(v.core); M.glass.emissive.setHex(v.core); for (const m of [M.shellA, M.shellB]) { m.color.setHex(v.wind); m.emissive.setHex(v.wind); }
  }

  // ---------------------------------------------------------------- where every piece is
  //  H: how high the light hangs; pitch (+ leant forward), roll, twist: the whole trunk; loose: how much each piece shakes in the wind; spread:
  //  how far they stand off from each other; hy, hp: the head's turn and nod; fun: how much of the funnel stands; glow: the light's size
  const POSE = { H: H0, pitch: 0.05, roll: 0, twist: 0, loose: 1, spread: 0, hy: 0, hp: 0.12, fun: 1, glow: 1 };
  const X0 = V(), X1 = V(), X2 = V(), X3 = V(), XW = V(), XE = V(), XS = V(), XD = V(), XP = V(), XN = V(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), QT = new THREE.Quaternion(), QR = new THREE.Quaternion(), E0 = new THREE.Euler(), M0 = new THREE.Matrix4(), UP = V(0, 1, 0);
  const newState = () => { const st = {}; NAMES.forEach((n, i) => { st[n] = { n, i, e: 0, ap: V(), aq: new THREE.Quaternion(), cp: V(), cq: new THREE.Quaternion(), tp: V(), tq: new THREE.Quaternion(), snap: true, off: 0, v: V(), w: V(), sw: 0 }; }); return st; };
  // how a length that hangs from a down dir is turned, its x kept to n
  function lay(q, dir, n) { X1.copy(dir).negate().normalize(); X0.copy(n).addScaledVector(X1, -n.dot(X1)); if (X0.lengthSq() < 1e-5) X0.set(1, 0, 0).addScaledVector(X1, -X1.x); X0.normalize(); X2.crossVectors(X0, X1); return q.setFromRotationMatrix(M0.makeBasis(X0, X1, X2)); }
  // where an arm's three pieces go for its end to be at tip, that piece lying along dir; the elbow toward pole and over the floor
  function reach(i, tip, dir, pole, st) {
    const [l1, l2, l3] = LN[i], U = st[i ? 'upB' : 'upA'], F = st[i ? 'foB' : 'foA'], W = st[i ? 'poleB' : 'carA'];
    XS.copy(SHO[i]).applyQuaternion(QT).add(X3); XW.copy(tip).addScaledVector(dir, -l3); XD.subVectors(XW, XS); let d = XD.length() || 1e-3; XD.multiplyScalar(1 / d); const gap = 0.35, a1 = l1 + gap, a2 = l2 + gap; d = clamp(d, 1.2, a1 + a2 - 0.03 + 0.5); const over = Math.max(0, d - (a1 + a2 - 0.03)); XW.copy(XS).addScaledVector(XD, d); const dd = d - over, u = (a1 * a1 + dd * dd - a2 * a2) / (2 * dd), h = Math.sqrt(Math.max(0, a1 * a1 - u * u));
    XP.copy(pole); for (let k = 0; k < 7; k++) { XP.addScaledVector(XD, -XP.dot(XD)); if (XP.lengthSq() < 1e-5) XP.set(0.01, 1, 0).addScaledVector(XD, -XD.y); XP.normalize(); XE.copy(XS).addScaledVector(XD, u + over * 0.5).addScaledVector(XP, h); if (XE.y > 0.9) break; XP.y += 0.35; }
    XN.crossVectors(XD, XP).normalize(); X2.subVectors(XE, XS); U.tp.copy(XS).addScaledVector(X2, 0.06); lay(U.tq, X2, XN); X2.subVectors(XW, XE); F.tp.copy(XE).addScaledVector(X2, 0.06); lay(F.tq, X2, XN); W.tp.copy(XW); lay(W.tq, dir, XN); W.wrist = W.wrist || V(); W.wrist.copy(XW);
  }
  // every piece's place worked out and taken. s: { pos, yaw, A, arms: [{ tip, dir, pole }], st, t }; dt 0: at once
  function poseBody(J, s, dt) {
    const A = s.A, st = s.st, t = s.t, root = J.root; root.position.set(s.pos.x, 0, s.pos.z); root.rotation.set(0, s.yaw, 0); QR.setFromAxisAngle(UP, -s.yaw);
    QT.setFromAxisAngle(UP, s.yaw).multiply(Q0.setFromEuler(E0.set(A.pitch, A.twist, A.roll))); const cx = s.pos.x, cz = s.pos.z; X3.set(cx, A.H, cz); const C = s.C || (s.C = V()); C.copy(X3);
    for (const n of NAMES) { const P = PARTS[n]; if (P.at) { const q = st[n], k = 1 + 0.3 * A.spread; q.tp.set(P.at[0] * k, P.at[1] * k, P.at[2] * k).applyQuaternion(QT).add(C); q.tq.copy(QT); if (n === 'head') q.tq.multiply(Q1.setFromEuler(E0.set(A.hp, A.hy, A.hr || 0, 'YXZ'))); E0.order = 'XYZ'; q.tq.multiply(Q1.setFromEuler(E0.set(...P.turn))); } }
    X3.copy(C); reach(0, s.arms[0].tip, s.arms[0].dir, s.arms[0].pole, st); X3.copy(C); reach(1, s.arms[1].tip, s.arms[1].dir, s.arms[1].pole, st);
    for (const n of NAMES) {
      const q = st[n], j = J.p[n], P = PARTS[n]; if (q.off === 2) { if (j.visible) j.visible = false; continue; } j.visible = true;
      if (q.off === 3) { /* (hangs where it is: the wind has just died) */ } else if (q.off === 1) { // (thrown off: it flies, falls, and is gone)
        if (dt > 0) { q.v.y -= 20 * dt; q.cp.addScaledVector(q.v, dt); Q1.setFromEuler(E0.set(q.w.x * dt, q.w.y * dt, q.w.z * dt)); q.cq.premultiply(Q1); const f = q.rest ?? -3; if (q.rest !== undefined && q.cp.y < f) { q.cp.y = f; if (q.v.y < -3) { q.v.y *= -0.22; q.v.x *= 0.5; q.v.z *= 0.5; q.w.multiplyScalar(0.4); if (s.landed) s.landed(q); } else { q.v.set(0, 0, 0); q.w.multiplyScalar(Math.exp(-9 * dt)); } } else if (q.cp.y < f) q.off = 2; }
      } else {
        let p = q.tp; X0.copy(q.tp); Q1.copy(q.tq);
        if (q.e > 0.0001) { // (between its place in the body and elsewhere it goes round the light, not straight through it)
          const e = q.e, a0 = Math.atan2(q.tp.x - cx, q.tp.z - cz), a1 = Math.atan2(q.ap.x - cx, q.ap.z - cz), r0 = Math.hypot(q.tp.x - cx, q.tp.z - cz), r1 = Math.hypot(q.ap.x - cx, q.ap.z - cz); let da = a1 - a0; da -= Math.round(da / (PI * 2)) * PI * 2; const a = a0 + da * e + q.sw * e * (1 - e) * 4, r = lerp(r0, r1, e) + 1.5 * e * (1 - e) * (q.sw ? 1 : 0); X0.set(cx + Math.sin(a) * r, lerp(q.tp.y, q.ap.y, e), cz + Math.cos(a) * r); Q1.slerp(q.aq, e); p = X0;
        }
        const k = q.snap || !(dt > 0) ? 1 : 1 - Math.exp(-(q.k || P.lag) * dt); q.snap = false; q.cp.lerp(p === q.tp ? q.tp : X0, k); q.cq.slerp(Q1, k); void p;
      }
      // (each shakes in the wind by itself)
      const w = A.loose * (q.off ? 0 : 1) * (1 - (q.still || 0)), i = q.i * 1.7; X0.copy(q.cp); if (w > 0) { const g = P.arm === undefined ? 0.07 : 0.045; X0.x += Math.sin(t * 2.3 + i) * g * w; X0.y += Math.sin(t * 1.9 + i * 2.1) * g * 1.3 * w; X0.z += Math.cos(t * 2.7 + i * 1.3) * g * w; }
      j.position.copy(X0).sub(root.position).applyQuaternion(QR); j.quaternion.copy(QR).multiply(q.cq); if (w > 0) j.quaternion.multiply(Q1.setFromEuler(E0.set(Math.sin(t * 2.1 + i) * 0.035 * w, Math.sin(t * 1.6 + i * 1.9) * 0.03 * w, Math.cos(t * 2.4 + i) * 0.035 * w)));
    }
    X0.copy(CORE).applyQuaternion(QT).add(C).sub(root.position).applyQuaternion(QR); J.core.position.copy(X0); J.core.scale.setScalar(Math.max(0.02, A.glow * (1 + 0.04 * Math.sin(t * 5.1)))); J.core.quaternion.copy(QR).multiply(Q1.setFromAxisAngle(UP, 0));
    // the funnel, from the floor up to its hips: it sways, each length a little behind the one under it
    const top = Math.max(0.6, A.H - 1.75), f = Math.max(0.001, A.fun); J.fun.forEach((j, i) => { j.visible = f > 0.02; j.position.set(0, 0, 0); j.rotation.set(0.045 * Math.sin(t * 1.3 + i), t * (i ? -3.1 : -2.2), 0.045 * Math.cos(t * 1.1 + i)); j.scale.set(0.25 + 0.75 * f, top * f, 0.25 + 0.75 * f); });
    J.ring.forEach((j, i) => { const y = [0.16, 0.42, 0.7, 1.35][i]; j.visible = f > 0.05; j.position.set(0.12 * Math.sin(t * 1.3 + i), (i < 3 ? top * y : A.H + 0.4) * f, 0.12 * Math.cos(t * 1.1 + i)); j.rotation.set(0.06 * Math.sin(t + i), -t * [4.6, 3.7, 2.9, 1.5][i] - i, 0.05 * Math.cos(t * 0.8 + i)); j.scale.setScalar(0.3 + 0.7 * f); });
    const hz = J.haze; if (hz) { hz[0].scale.setScalar(4.6); hz[1].scale.set(7.5, 0.5, 1); }
  }
  // it as it lies before the storm takes it: all it will be made of strewn over the floor about (x, z)
  function lieOf(q, x, z, yaw) { const P = PARTS[q.n], a = P.lie[0] + yaw; q.ap.set(x + Math.sin(a) * P.lie[1], P.lie[2], z + Math.cos(a) * P.lie[1]); q.aq.setFromEuler(E0.set(P.lt[0], 0, P.lt[2])).premultiply(Q2.setFromAxisAngle(UP, P.lt[1] + a)); }
  const restArms = () => [{ tip: V(3.9, 1.3, 3.3), dir: V(0.1, -0.95, 0.3).normalize(), pole: V(1, 0.1, -0.6) }, { tip: V(-5.1, 0.9, 5.6), dir: V(-0.12, -0.72, 0.68).normalize(), pole: V(-1, 0.1, -0.5) }];
  // a body posed by itself, for the hall before it wakes and for pictures
  function still(J, o) { const s = Object.assign({ pos: V(), yaw: 0, A: Object.assign({}, POSE), arms: restArms(), st: newState(), t: 1 }, o || {}); if (o && o.lie) for (const n of NAMES) { lieOf(s.st[n], s.pos.x, s.pos.z, s.yaw); s.st[n].e = 1; s.st[n].still = 1; } if (o && o.off) for (const n of o.off) s.st[n].off = 2; poseBody(J, s, 0); J.junk.forEach((j, i) => { const a = i * 1.05 + 0.4, r = o && o.lie ? 10.5 + (i % 2) * 1.5 : 2.9; j.position.set(Math.sin(a) * r, o && o.lie ? 0.6 : 3.1 + (i % 3) * 0.3, Math.cos(a) * r); j.rotation.set(o && o.lie ? 0 : i, i * 2, o && o.lie ? 0.2 : i * 1.3); }); if (o && o.lie) { J.core.scale.setScalar(0.1); J.core.position.y = 0.4; } return s; }
  // ---------------------------------------------------------------- its draught, on every page for whoever plays there: dt, before they step
  const DR = V();
  function draw(P, dt) {
    const BS = G.bosses, L = BS && BS.list && BS.list.length ? BS.list : BS && BS.active ? [BS.active] : null; if (!L || !(dt > 0) || !P || P.dead || P.downed) return;
    for (const b of L) {
      if (!b || b.dead || !b.def || b.def.id !== ID || !b.J || !b.J.sig2) continue; const k = b.J.sig2.position.x; if (!(k > 0.01)) continue;
      DR.set(b.root.position.x - P.pos.x, 0, b.root.position.z - P.pos.z); const d = DR.length(); if (d < 1.2 || d > 24) continue; DR.multiplyScalar(1 / d);
      const w = b.world || G.world; if (w && w.tiles && w.floorBelow && !(w.floorBelow(P.pos.x + DR.x * 0.9, P.pos.y + 1, P.pos.z + DR.z * 0.9) > -1)) continue; // (never over a hole: extra's last hall)
      const v = NUM.draw * k * dt; P.pos.x += DR.x * v; P.pos.z += DR.z * v;
    }
  }

  function setup() {
    const BS = G.bosses, U = G.U; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    const Pl = () => G.player, FX = () => G.fx, VX = () => G.vfx;
    const sfx = (fn, ...a) => { try { if (G.sfx[fn]) G.sfx[fn](...a); } catch (e) { /* no sound */ } };
    const T0 = V(), T1 = V(), T2 = V(), T3 = V(), T4 = V();
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const DUST = 0x9a948a, SPARK = 0xffd9a0, KEYS = Object.keys(POSE), PW = [0, 1, 2, 3];
    { const pp = G.Player && G.Player.prototype; if (pp && pp.update && !pp.update._fbTwister) { const u0 = pp.update; pp.update = function (dt) { draw(this, dt); return u0.apply(this, arguments); }; pp.update._fbTwister = true; } }

    class StormGiant extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = [NUM.p2, NUM.p3]; this.bloodColor = 0x8a7a62;
        this.S = { radius: NUM.radius, speed: NUM.speed, stride: 3, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root)); J.height = 9; J.anim = (b, dt) => b.animate(dt); applyVariant(J, 0); this.variant = 0; const w = world, p = J.p;
        this.pos.set(w.arenaCenter.x, 0, w.arenaCenter.z - 8); this.yaw = 0;
        if (w.fbTwisterProps) { for (const q of w.fbTwisterProps) if (q.parent) q.parent.remove(q); w.fbTwisterProps = null; }
        const b = (n, r, x, y, z, part) => ({ n: p[n], r, part: part || 'body', o: V(x, y, z), pn: n });
        const H = [{ n: J.core, r: 0.72, part: 'core', o: V() }, b('spine', 0.5, 0, 1.3, -0.1), b('spine', 0.45, 0, -1.3, 0), b('back', 1.05, -0.2, 0.2, 0), b('back', 0.55, 0.62, 2.1, -0.45), b('head', 0.95, 0, 0.9, 0.1), b('pelvis', 0.95, 0, 0, 0),
          b('roofL', 0.85, -0.5, 0, 0), b('roofL', 0.85, 0.7, 0, 0), b('roofR', 0.85, 0.5, 0, 0), b('roofR', 0.85, -0.7, 0, 0), b('upA', 0.6, 0, -0.7, 0, 'arm'), b('upA', 0.6, 0, -1.9, 0, 'arm'), b('foA', 0.5, 0, -0.8, 0, 'arm'), b('foA', 0.45, 0, -2.1, 0, 'arm'), b('carA', 0.9, 0, -0.5, 0, 'arm'), b('carA', 0.9, 0, -2.3, 0, 'arm'),
          b('upB', 0.5, 0, -0.7, 0, 'arm'), b('upB', 0.5, 0, -1.9, 0, 'arm'), b('foB', 0.5, 0, -0.5, 0, 'arm'), b('foB', 0.42, 0, -1.9, 0, 'arm'), b('poleB', 0.35, 0, 0.9, 0, 'arm'), b('poleB', 0.35, 0, -1.6, 0, 'arm'), b('poleB', 0.5, 0.15, -3.8, 0.1, 'arm'), { n: J.fun[0], r: 0.6, part: 'body', o: V(0, 0.3, 0) }];
        this.main = this.part({ name: def.name, hitW: H, blood: this.bloodColor, radius: NUM.radius, height: 8 }); this.main.dmgMul = (info) => this.dmgMulOf(info);
        // the house's front: a part of its own. What it loses is read each step (so it is the same whoever struck it, and by what)
        const wh = Math.round(this.maxHp * NUM.wallHp); this.wall = this.part({ name: '家の壁', shared: false, hp: wh, maxHp: wh, hitW: [b('wallL', 0.72, 0, 0.72, 0), b('wallL', 0.72, 0, -0.72, 0), b('wallR', 0.72, 0, 0.72, 0), b('wallR', 0.72, 0, -0.72, 0)], radius: 0.8, height: 2.9 }); this.wall.die = () => false; this.wSeen = this.wMx = wh; this.wOut = false;
        this.state = 'intro'; this.introT = 0; this.cd = 2.0; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1; this.lastK = null; this.lastAt = {};
        this.T = Object.assign({}, POSE); this.A = Object.assign({}, POSE); this.kP = 5; this.look = { core: 0.15, glass: 0, draw: 0, gale: 0 }; this.bk = [0, 0, 0]; this.bare = false;
        const R = restArms(); this.arms = R.map((q) => ({ l: q, t: { tip: q.tip.clone(), dir: q.dir.clone(), pole: q.pole.clone() }, k: 5, tip: V(), dir: V(), pole: V() }));
        this.ps = { pos: this.pos, yaw: 0, A: this.A, arms: this.arms, st: newState(), t: 0, landed: (q) => this.landed(q) };
        for (const n of NAMES) { const q = this.ps.st[n]; lieOf(q, this.pos.x, this.pos.z, this.yaw); q.e = 1; q.still = 1; q.sw = 1.1; }
        this.junk = J.junk.map((n, i) => ({ n, i, mode: 'orbit', p: V(), q: 0, back: 0, in: 0 })); this.shards = J.shard.map((n) => ({ n, on: false, p: V(), f: V() })); this.hs = { on: 0, p: V(), yaw: 0, sq: 1 }; this.wp = [V(), V(), V(), V()];
        this.light = { pos: V(), color: new THREE.Color(0xffd68a), intensity: 0, range: 15, flame: 0, emit: false, ph: 0, prio: 5, steady: true }; if (world.lightSources) world.lightSources.push(this.light);
        if (typeof world.query !== 'function') this.showPose(); // (a model only - the codex, an echo)
        this.animate(0); this.updateHits();
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant % VARS.length); }
      whole() { for (const n of NAMES) { const q = this.ps.st[n]; q.e = 0; q.still = 0; q.sw = 0; } for (const c of this.junk) c.in = 1; }
      showPose() { this.state = 'fight'; Object.assign(this.look, { core: 1, glass: 1 }); Object.assign(this.T, POSE); Object.assign(this.A, POSE); this.whole(); for (const n of NAMES) this.ps.st[n].snap = true; }
      phaseText() {
        if (this.state === 'stun') return '💫 体が崩れて動けない — 核を撃て';
        const HINT = { swipe: '⚠ 電柱の薙ぎ払い — 跳べ', slam: '⚠ 車の叩きつけ — 円から出て衝撃は跳べ', hurl: '⚠ 瓦礫投げ — 円から出ろ', tiles: '⚠ 瓦の刃 — 線の隙間へ', pull: '⚠ 吸い込み — 円の外まで離れろ', rings: '⚠ 風の輪 — 跳べ', charge: '⚠ 突進 — 線から横へ', scatter: '⚠ 瓦礫の渦 — 赤い帯から出ろ、核がむき出し', house: '⚠ 家が降る — 円から出て衝撃は跳べ' };
        const k = this.act && this.act.k; if (HINT[k]) return HINT[k]; return this.wOut ? '胸の核が弱点' : '胸の壁を壊せば核がむき出し';
      }
      dmgMulOf(info) { const p = info && info.part, N = NUM.mul, st = this.state === 'stun' ? N.stun : 1; return (p === 'core' ? (this.bare ? N.bare : N.core) : p === 'arm' ? N.arm : this.phase >= 3 ? N.loose : 1) * st; }
      dispose() { super.dispose(); const J = this.J; for (const k in J.M) { const m = J.M[k]; for (const q of Array.isArray(m) ? m : [m]) { if (q && q.alphaMap && q.alphaMap !== STREAK) q.alphaMap.dispose(); if (q && q.dispose) q.dispose(); } } for (const g of J.own) g.dispose(); } // (the pieces' shapes are kept: geo)

      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt; const P = Pl(), frac = this.hp / this.maxHp, lk = this.look;
        if (!this._placed) { this._placed = 1; if (this.state === 'intro') for (const n of NAMES) { const q = this.ps.st[n]; lieOf(q, this.pos.x, this.pos.z, this.yaw); q.snap = true; } } // (a group's guardian is moved aside after it is made: multiboss.js)
        this.wallStep(); if (this.state !== 'intro' && this.state !== 'shift') { if (this.phase === 1 && frac <= NUM.p2) this.beginShift(2); else if (this.phase === 2 && frac <= NUM.p3) this.beginShift(3); }
        if (this.graceT > 0) this.graceT -= dt;
        this.kP = 5; Object.assign(this.T, POSE); lk.core = damp(lk.core, 1, 3, dt); lk.glass = damp(lk.glass, 1, 3, dt); lk.draw = 0; lk.gale = damp(lk.gale, 0, 3, dt); this.bare = false; this.rest(5);
        // (an attack set from outside - tests/bosstest.js - is run at once, whatever it was doing)
        if (this.act && this.state !== 'fight') { if (this.state === 'intro') this.whole(); this.state = 'fight'; }
        if (!(this.act && this.act.k === 'scatter')) this.gather(dt);
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'stun') this.updStun(dt);
        else if (this.act) this.runAct(dt);
        else {
          const dh = this.playerDistH(); this.face(P.pos, dt, NUM.turn * this.speedK); this.T.hy = clamp(U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw), -0.9, 0.9);
          if (dh > NUM.range) { const f = this.fwd(T1); this.stepMove(f.x, f.z, NUM.speed * this.speedK, dt); this.T.pitch = 0.16; } else if (dh < 4.2) { const f = this.fwd(T1); this.stepMove(-f.x, -f.z, NUM.speed * 0.5, dt); this.T.pitch = -0.04; } else { const f = this.fwd(T1), s = Math.sin(this.t * 0.45) > 0 ? 1 : -1; this.stepMove(f.z * s, -f.x * s, NUM.speed * 0.4, dt); this.T.roll = -0.05 * s; }
          this.cd -= dt * this.speedK * this.tempo; if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
        }
        this.apart(dt); this.updJunk(dt); this.updShards(dt); this.updHouse(dt); this.jolt(dt); this.animate(dt); this.updateHits(); this.bar();
      }
      // a burst of damage over a short time throws its pieces about
      jolt(dt) { const lost = (this._hp0 ?? this.hp) - this.hp; this._hp0 = this.hp; this._jolt = Math.min(1, Math.max(0, (this._jolt || 0) - dt * 2) + Math.max(0, lost / this.maxHp - 0.002) * 12); this.T.loose += this._jolt * 1.6; }
      // ---- the house's front: what it has lost taken from the guardian too, and its breaking
      wallStep() {
        const l = this.wall; if (this.wOut) return; if (this.wMx !== l.maxHp) { this.wMx = l.maxHp; this.wSeen = l.hp; } // (its health set anew from outside: made harder for more players after it was built)
        if (l.hp < this.wSeen) { const d = this.wSeen - Math.max(0, l.hp); this.wSeen = Math.max(0, l.hp); if (this.hp > 1) this.hp = this.toGate(Math.max(1, this.hp - d * NUM.wallLeak)); }
        if (l.hp <= 0) { this.dropWall(); if (this.state === 'fight') { G.ui.toast(`🌪️ 胸の壁が壊れて${this.def.name}の核がむき出しになった！`, 'good'); this.stunned(NUM.stun); } }
      }
      dropWall() { if (this.wOut) return; this.wOut = true; this.wall.alive = false; this.fling(['wallL', 'wallR'], 7); }
      // pieces of it torn off for good: out and up, and down on the floor somewhere
      fling(L, v) { for (const n of L) { const q = this.ps.st[n]; if (q.off) continue; T1.subVectors(q.cp, this.ps.C).setY(0); if (T1.lengthSq() < 0.05) this.fwd(T1); T1.normalize(); q.off = 1; q.rest = undefined; q.v.copy(T1).multiplyScalar(v).setY(U.rand(5, 8)); q.w.set(U.rand(-3, 3), U.rand(-3, 3), U.rand(-3, 3)); const c = q.cp.clone(); FX().debris(c, this.J.M.wood, 14, 0.3, 9); FX().dust(c, UP, DUST, 10); FX().smoke(c.clone(), 4, 1.5, DUST, 0.8, 1.2); sfx('breakObj', c, n[0] === 'r' ? 'ceramic' : n === 'back' ? 'stone' : 'wood'); } }
      landed(q) { const c = q.cp.clone(); FX().dust(c, UP, DUST, 10); FX().debris(c, q.n === 'back' || q.n === 'upA' ? this.J.M.conc : this.J.M.wood, 7, 0.22, 5); sfx('impact', c, q.n === 'carA' || q.n === 'foA' ? 'metal' : q.n === 'back' || q.n === 'upA' ? 'stone' : 'wood'); Pl().addShake(0.06); }
      // pieces that are away from it come back
      gather(dt) { for (const n of NAMES) { const q = this.ps.st[n]; if (this.state !== 'intro' && q.e > 0) { q.e = Math.max(0, q.e - dt * 2.2); q.still = 0; } } for (let i = 0; i < 3; i++) this.bk[i] = this.bk[i] > 0.02 ? Math.max(0, Math.min(this.bk[i], 1) - dt * 5) : 0; }
      stepMove(dx, dz, sp, dt) {
        const ox = this.pos.x, oz = this.pos.z, hit = this.groundMove(dx, dz, sp, dt, NUM.radius);
        if (this.world.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.2)) { this.pos.x = ox; this.pos.z = oz; return true; } return hit; // (extra's last hall: not out over a hole)
      }
      apart(dt) { if (!(BS.list && BS.list.length > 1)) return; const ox = this.pos.x, oz = this.pos.z; for (const o of BS.list) if (o && o !== this && !o.dead && o.pos && !o.air) { const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d = Math.hypot(dx, dz) || 0.01, m = 3.4 + ((o.S && o.S.radius) || 2); if (d < m) { const q = Math.min(m - d, dt * 4.5); this.pos.x += dx / d * q; this.pos.z += dz / d * q; } } if (this.world.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.2)) { this.pos.x = ox; this.pos.z = oz; } }
      // ---- its arms: where the end of one is wanted, how it lies there, which way its elbow goes (its own frame: +z ahead, +x its left)
      arm(i, x, y, z, dx, dy, dz, px, py, pz, k) { const a = this.arms[i]; a.t.tip.set(x, y, z); a.t.dir.set(dx, dy, dz).normalize(); a.t.pole.set(px, py, pz); a.k = k; }
      rest(k) { const s = Math.sin(this.t * 1.1) * 0.25; this.arm(0, 3.9, 1.35 + s, 3.3, 0.1, -0.95, 0.3, 1, 0.1, -0.6, k); this.arm(1, -5.1, 0.95 - s, 5.6, -0.12, -0.72, 0.68, -1, 0.1, -0.5, k); }

      // ---------------------------------------------------------------- the states
      updIntro(dt) {
        const k = (this.introT += dt), T = this.T, lk = this.look, P = Pl(), st = this.ps.st; this.kP = 30;
        // a glimmer on the floor among what lies strewn there; the wind gets up, and one after the other the pieces are taken round and up to it
        const up = ease((k - 0.7) / 2.9); T.H = lerp(0.7, H0, up); T.fun = ease((k - 0.5) / 2.2); T.glow = lerp(0.25, 1, ease((k - 0.2) / 2)); lk.core = 0.2 + 0.9 * ease(k / 1.6) + 0.15 * Math.sin(k * 11) * (1 - up); lk.gale = ease((k - 0.5) / 1); lk.glass = ease((k - 3.9) / 0.4); T.loose = 1 + 2 * (1 - ease((k - 3.4) / 0.9));
        NAMES.forEach((n, i) => { const q = st[n], t0 = 0.9 + i * 0.15, e = ease((k - t0) / 1.25); q.e = 1 - e; q.still = e > 0 ? 0 : 1; if (e > 0 && !q.go) { q.go = 1; const c = q.cp.clone().setY(0.3); FX().dust(c, UP, DUST, 8); FX().debris(c, this.J.M.wood, 4, 0.18, 4); sfx('impact', c, i % 3 ? 'wood' : 'stone'); } if (e >= 1 && !q.in) { q.in = 1; if (i % 2) sfx('impact', q.cp.clone(), 'wood'); } });
        this.junk.forEach((c, i) => { c.in = ease((k - 1.4 - i * 0.2) / 1.1); });
        const r = ease((k - 3.95) / 0.35) * (1 - ease((k - 4.9) / 0.45)); if (r > 0) this.roarPose(r, k);
        if (!this._s1 && k > 0.45) { this._s1 = 1; sfx('wind', 2.2); sfx('rumble', 2.4, 0.9); } if (!this._s2 && k > 2.0) { this._s2 = 1; sfx('wind', 2.6); sfx('whoosh', 0.9, 1.2); } P.addShake(dt * 0.5 * lk.gale);
        if (!this._s4 && k > 4.1) { this._s4 = 1; this.bellow(1.4); P.addShake(0.6); VX().nova(this.pos.clone().setY(0), 11, 0.5, { style: 'shock', dome: false, ground: 0xc8c4b8 }); G.ui.banner && G.ui.banner(this.def.name, '— 嵐が形を取る —', true); }
        if (k > 5.3) { this.whole(); this.state = 'fight'; this.cd = 0.8; }
      }
      // both arms flung wide, the trunk thrown back, everything shaking
      roarPose(r, k) { const T = this.T; T.pitch = lerp(T.pitch, -0.2, r); T.H += 0.5 * r; T.hp = lerp(0.12, -0.2, r); T.hr = 0; T.spread = 0.35 * r; T.loose += 1.6 * r; T.roll = 0.04 * Math.sin(k * 9) * r; this.arm(0, 7.4, 6.4, 1.6, 0.62, 0.45, 0.25, 0.4, -0.5, -0.4, 7); this.arm(1, -9.4, 9.4, 1.4, -0.58, 0.72, 0.1, -0.4, -0.5, -0.4, 7); }
      bellow(v) { const p = this.ps.C.clone().setY(this.A.H + 2); sfx('monster', p, 'roar', 0.36, v); sfx('thunder', p, 0.5 * v); sfx('wind', 2.4); }
      beginShift(n) { this.phase = n; this.endAct(true); this.state = 'shift'; this.shiftT = 0; this._sh = this._sb = 0; this.speedK = n >= 3 ? 1.22 : 1.1; G.ui.toast(n === 2 ? `🌪️ ${this.def.name}の胸と背の壁が吹き飛んだ` : `🌪️ ${this.def.name}の核を囲む鉄骨が外れた`, 'warn'); }
      updShift(dt) {
        const k = (this.shiftT += dt), T = this.T, P = Pl(), s = ease(k / 0.5) * (1 - ease((k - 0.95) / 0.2)), r = ease((k - 1.0) / 0.3) * (1 - ease((k - 2.3) / 0.5)); this.kP = k > 0.95 ? 14 : 7;
        // everything drawn in tight on the light, then burst outward; what does not hold is gone
        T.spread = -0.55 * s; T.H -= 1.1 * s; T.loose += 2.5 * s; T.pitch += 0.25 * s; this.look.core = 1 + 1.2 * s + 0.5 * r; this.look.gale = s + r; if (s > 0) { this.arm(0, 2.6, 2.4, 3.2, -0.5, -0.8, 0.2, 1, 0.3, 0.2, 8); this.arm(1, -2.4, 1.2, 5.4, 0.3, -0.75, 0.6, -1, 0.3, 0.2, 8); } if (r > 0) this.roarPose(r, k);
        if (!this._sh && k > 1.0) { this._sh = 1; if (this.phase === 2) { this.dropWall(); this.fling(['back'], 7); } else this.fling(['cage', 'roofL', 'pelvis'], 8); const c = this.ps.C.clone(); FX().explosion(c, 3.4, 0xffe0b0, { decal: false }); FX().sparks(c, null, 26, SPARK, 9); VX().nova(this.pos.clone().setY(0), 13, 0.5, { style: 'shock', dome: false, ground: 0xc8c4b8 }); P.addShake(0.7); sfx('explosion', c, 1.1); this.bellow(1.5); }
        if (k > 2.9) { this.state = 'fight'; this.recover(0.5); this.cd = 0.5; }
      }
      stunned(t) { this.endAct(true); this.state = 'stun'; this.stunT = this.stunN = t; this.cd = NUM.cd[this.phase - 1]; sfx('monster', this.ps.C.clone(), 'growl', 0.4, 1.3); }
      updStun(dt) {
        const T = this.T, k = (this.stunT -= dt), d = (1 - ease(1 - k / 0.7)) * ease((this.stunN - k) / 0.25); this.kP = 9;
        T.H = lerp(H0, 3.1, d); T.pitch = lerp(0.05, 0.3, d); T.roll = 0.13 * Math.sin(this.t * 2.1) * d; T.hp = lerp(0.12, 0.6, d); T.hy = 0.3 * Math.sin(this.t * 1.6) * d; T.spread = 0.45 * d; T.loose = 1 + 2.2 * d; T.fun = 1 - 0.35 * d; this.look.core = 1.4 + 0.4 * Math.sin(this.t * 13); this.look.glass = 0.3 + 0.4 * Math.max(0, Math.sin(this.t * 17));
        if (d > 0.1) { this.arm(0, 4.6, 0.75, 2.2, 0.75, -0.1, 0.5, 1, 0.2, -0.2, 7); this.arm(1, -6.6, 0.4, 3.9, -0.72, -0.16, 0.6, -1, 0.2, -0.2, 7); } if (Math.random() < dt * 9) FX().sparks(this.ps.C.clone().add(V(U.rand(-1, 1), U.rand(-1, 1), U.rand(-1, 1))), null, 2, SPARK, 3);
        if (k <= 0) { this.state = 'fight'; this.recover(0.7); }
      }

      // ---------------------------------------------------------------- choosing
      choose(dh) {
        const rank = BS.diffRank ? BS.diffRank() : 1, free = !BS.bigFree || BS.bigFree(this), since = (k) => this.t - (this.lastAt[k] ?? -99); void rank;
        const list = BS.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || !a.heavy) && !(a.gap && since(a.k) < a.gap) && !(a.k === 'charge' && this.openLen(this.pos, T0.copy(Pl().pos).sub(this.pos).setY(0).normalize().clone(), 9, 1.4) < 8)), dh);
        if (!list.length) { this.cd = 0.4; return; }
        const wt = (a) => (a.w || 1) * (a.k === this.lastK ? 0.2 : 1) * (a.heavy && BS.heavyMul ? BS.heavyMul() : 1); let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0]; for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } } this.startAct(pick);
      }
      startAct(spec) { this.act = Object.assign({ t: 0, step: 0 }, spec); this.lastK = spec.k; this.lastAt[spec.k] = this.t; }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      endAct(quiet) { const a = this.act; this.act = null; if (a && quiet) { BS.callOff(this); for (const q of this.shards) if (!q.toss) q.on = false; for (const c of this.junk) if (c.mode === 'up') c.mode = 'orbit'; } if (!quiet) this.cd = NUM.cd[Math.min(2, this.phase - 1)]; }
      end(cd) { this.endAct(true); this.cd = cd ?? NUM.cd[Math.min(2, this.phase - 1)]; } // (multiboss.js calls it on one of a group that must wait)
      runAct(dt) {
        const a = this.act, rate = this.atkRate(); G.fx.teleK = rate; let done = false;
        try { a.t += dt * rate; done = this['a_' + a.k] ? this['a_' + a.k](a, dt * rate, dt) : true; } finally { G.fx.teleK = 1; }
        if (done && this.act === a) this.endAct(false);
      }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src || 'melee', pos, elem); }
      fwd(o) { return (o || T0).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      push(from, h, up) { const P = Pl(), d = T4.copy(P.pos).sub(from).setY(0); if (d.lengthSq() < 0.01) this.fwd(d); d.normalize(); P.vel.addScaledVector(d, h); P.vel.y = Math.max(P.vel.y, up); }
      arenaClamp(p, m) { const w = this.world; m = m || 3; p.x = clamp(p.x, m, w.W - m); p.z = clamp(p.z, m, (w.arenaD || w.D) - m); return p; }
      floorUnder(x, z, r) { const w = this.world; if (!w.tiles || !w.floorBelow) return true; for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!(w.floorBelow(x + dx, 3, z + dz) > -1)) return false; return true; }
      openLen(o, f, L, side) { const w = this.world; let l = L; if (w.raycast) for (const q of side ? [-side, 0, side] : [0]) { const h = w.raycast(T2.set(o.x + f.z * q, 1.2, o.z - f.x * q), f, L); if (h) l = Math.min(l, h.t); } if (w.tiles && side) { let k = 1; while (k < l && this.floorUnder(o.x + f.x * k, o.z + f.z * k, 1.4)) k += 0.8; l = Math.min(l, k); } return l; }
      // a wall between c and the one looked at
      shut(c, y) { const w = this.world, P = Pl(); if (!w.raycast) return false; T2.set(c.x, (c.y || 0) + (y ?? 1.1), c.z); T3.set(P.pos.x, P.pos.y + 1, P.pos.z).sub(T2); const d = T3.length(); if (d < 0.6) return false; const h = w.raycast(T2, T3.divideScalar(d), d); return !!(h && h.t < d - 0.4); }
      // a ring of wind running out from c over the floor: o keeps where it is; called each step, true while it runs
      ringOut(o, c, R, T, r0, dmg) { const P = Pl(), rf = R * Math.min(1, o.t / T); if (o.t > T * 1.03) return false; this.area(() => { const d = hd(P.pos, c); if (!o.hitP && d > r0 && d < R && Math.abs(d - rf) < 0.85 && this.over() < 0.6 && !this.shut(c, 0.5)) { o.hitP = true; this.hit(dmg, 'aoe', c.clone(), 'wind'); P.vel.y = Math.max(P.vel.y, 3); } }, o, 0, { hitP: false }, 0.6); return true; }
      ringShow(c, R, T) { VX().nova(c.clone(), R, T / this.atkRate(), { style: 'shock', dome: false, ground: 0xffc080, lin: true, hw: 0.8 }); }

      // ---------------------------------------------------------------- the attacks
      // swipe: the pole swung out to its right and drawn low across all before it (jump it). In its last form it comes back the other way
      poleSet() { const q = this.wp, n = this.J.p.poleB; q[2].copy(q[0]); q[3].copy(q[1]); n.updateWorldMatrix(true, false); q[0].set(0, 1.5, 0).applyMatrix4(n.matrixWorld); q[1].set(0, -LB[2] - 0.1, 0).applyMatrix4(n.matrixWorld); }
      a_swipe(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? 0.75 : a.wind, SW = 0.5, fy = this.swingY(a, W), d = a.dir || (a.dir = 1);
        const set = (th, e, k) => { const s = Math.sin(th), c = Math.cos(th), y = fy + lerp(1.1, 0.5, e), R = 9.05; T.H = lerp(H0, 4.5, e); T.twist = th * 0.42 * e; T.pitch = lerp(0.05, 0.2, e); T.roll = -th * 0.07 * e; this.arm(1, s * R, y, c * R, s, -0.16, c, -0.6, 0.9, -0.5, k); this.arm(0, 4.4 - th * 0.8, 2.6, 1.0 - th, 0.5, -0.6, -0.4, 1, 0.2, -0.5, 6); };
        if (a.t < W) {
          this.face(P.pos, rdt, a.t < W - 0.35 ? 2.6 : 0.5); const e = ease(a.t / W * 1.3); set(-d * 1.75, e, a.n > 1 ? 14 : 8);
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(fy), a.r, W - a.t, COL.phys, [this.yaw, 1.3]); sfx('attackWind', this.ps.C.clone(), true); sfx('wind', 1); } else G.fx.teleMove(a.tc, this.pos.clone().setY(fy), this.yaw); this.poleSet(); return false;
        }
        const s = (a.t - W) / SW;
        if (s <= 1.12) {
          this.kP = 20; set(d * lerp(-1.75, 1.5, ease(s)), 1, 60); if (!a.sw) { a.sw = 1; sfx('whoosh', 0.6, 1.4); } this.poleSet(); const q = this.wp, at = q[1].clone();
          this.each(a, a.n || 1, { hitP: false }, () => { if (a.hitP || !this.swept(a, 0.7) || hd(P.pos, this.pos) > a.r || this.shut(this.pos, 1.2)) return; for (const i of PW) { const g = i / 3; for (let j = 0; j <= 12; j++) { const h = j / 12, x = lerp(lerp(q[2].x, q[0].x, g), lerp(q[3].x, q[1].x, g), h), z = lerp(lerp(q[2].z, q[0].z, g), lerp(q[3].z, q[1].z, g), h); if (Math.hypot(P.pos.x - x, P.pos.z - z) < 0.8 + (h > 0.75 ? 0.35 : 0)) { a.hitP = true; this.hit(a.dmg, 'melee', at.clone().setY(1), null); const r = T2.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize(); P.vel.addScaledVector(r, 6).addScaledVector(T4.set(r.z, 0, -r.x), 8 * d); P.vel.y = Math.max(P.vel.y, 4); sfx('impact', P.pos.clone(), 'flesh'); return; } } } });
          if (Math.random() < 0.8) { const c = at.clone().setY(fy + 0.1); FX().dust(c, UP, DUST, 4); if (Math.random() < 0.5) FX().sparks(c, null, 2, SPARK, 4); } return false;
        }
        if ((a.n || 1) < (this.phase >= 3 ? 2 : 1)) { a.n = (a.n || 1) + 1; a.t = 0; a.dir = -d; a.tc = null; a.hitP = false; a.sw = 0; a.fy = undefined; return false; }
        this.rest(5); return a.t > W + SW + a.rec;
      }
      // slam: the car brought up over its head and down on the circle; the wind it drives out runs over the floor (out of the circle, then jump)
      a_slam(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, HITT = 0.15;
        if (!a.c) { const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1, R = clamp(d, 4.4, 9); a.c = this.arenaClamp(V(this.pos.x + dx / d * R, 0, this.pos.z + dz / d * R)); a.c.y = this.landY(a.c); a.tc = this.mark(a.c.clone(), a.r, W + HITT, COL.phys, 2.8); sfx('attackWind', this.ps.C.clone(), true); }
        if (a.t < W) { const e = ease(a.t / W * 1.3); this.face(a.c, rdt, 4); T.H = H0 + 0.7 * e; T.pitch = lerp(0.05, -0.22, e); T.twist = 0.35 * e; T.hp = 0.3 * e; this.arm(0, 2.9, 12.2, -0.6, 0.05, 0.95, -0.25, 1, 0.1, -0.7, 7); const gap = hd(a.c, this.pos) - 6.4; if (gap > 0.05 && a.t > W * 0.3) { const f = this.fwd(T1); this.stepMove(f.x, f.z, Math.min(7, gap / Math.max(0.05, W - a.t)), rdt); } return false; }
        const c = a.c, R = hd(c, this.pos), down = a.t - W - HITT; this.kP = 26; T.H = 4.3; T.pitch = 0.42; T.twist = -0.3; T.hp = 0.1; this.arm(0, 0, c.y + 0.95, R, 0, -0.72, 0.62, 0.9, 0.7, -0.2, 45); if (a.t < W + HITT) { if (!a.sw) { a.sw = 1; sfx('whoosh', 0.45, 1.4); } return false; }
        if (!a.land) {
          a.land = 1; a.ro = { t: 0, hitP: false }; this.ringShow(c, a.ring, 0.72); VX().quake && VX().quake(c.clone(), a.r, this.fwd(T1).clone()); FX().dust(c, UP, DUST, 26); FX().debris(V(c.x, c.y + 0.4, c.z), this.J.M.car, 12, 0.24, 9); FX().debris(V(c.x, c.y + 0.3, c.z), this.J.M.conc, 12, 0.3, 8); FX().sparks(V(c.x, c.y + 0.5, c.z), null, 22, SPARK, 9); sfx('impact', c.clone(), 'metal'); sfx('explosion', c.clone(), 1.0); P.addShake(Math.max(0.15, 0.85 - hd(P.pos, c) * 0.03));
          this.area(() => { if (hd(P.pos, c) < a.r && this.felt(c, a.r, 3)) { this.hit(a.dmg, 'aoe', c.clone(), null); this.push(c, 9, 5); a.ro.hitP = true; } }, a.ro, 0, { hitP: false });
        }
        a.ro.t = down; if (!a.ro.out) a.ro.out = !this.ringOut(a.ro, c, a.ring, 0.72, a.r, NUM.dmg.ring); if (down > 0.7) { this.kP = 5; Object.assign(T, POSE); this.rest(5); } return down > a.rec && a.ro.out;
      }
      // hurl: some of what goes round it taken up over its head, and flung (out of the circles)
      a_hurl(a, dt, rdt) {
        const P = Pl(), T = this.T, n = this.phase + 1, GAPT = 0.72, UPT = a.wind; this.face(P.pos, rdt, 2.2); a.N = a.N || []; const e = ease(a.t / 0.5), th = a.lt !== undefined ? Math.max(0, 1 - (a.t - a.lt) / 0.4) : 0; T.pitch = -0.14 * e + 0.34 * th; T.twist = 0.14 * Math.sin(a.t * 3); T.H += 0.3 * e; this.look.gale = Math.max(this.look.gale, e);
        this.arm(0, 5.2 - th * 2, 9.2 - th * 4, 1.4 + 4 * th, 0.3, 0.9 - th * 1.2, 0.2 + th, 1, 0, -0.4, 8); this.arm(1, -5.4 + th, 10.6 - th * 4, 2 + 3 * th, -0.25, 0.9 - th, 0.2 + th, -1, 0, -0.4, 8);
        while (a.N.length < n && a.t >= a.N.length * GAPT) { const c = this.junk.find((q) => q.mode === 'orbit' && !(q.back > 0)); if (!c) { a.N.push({ end: a.t }); continue; } c.mode = 'up'; c.ut = 0; c.j = a.N.length; a.N.push({ c, t0: a.t }); sfx('whoosh', 0.5, 0.8); }
        for (const q of a.N) { const c = q.c; if (q.end !== undefined || !c) continue; if (c.mode === 'orbit') { q.end = a.t; continue; } if (c.mode === 'up') { c.ut = (a.t - q.t0) / UPT; if (c.ut >= 1) { a.lt = a.t; const to = P.pos.clone().setY(0).addScaledVector(T0.copy(P.vel).setY(0), c.j % 2 ? 0.3 : 0.08); this.arenaClamp(to, 1.5); to.y = this.landY(to); c.mode = 'fly'; c.fr = c.p.clone(); c.to = to; c.t = 0; c.T = a.air; c.arc = this.world.arcRoom ? this.world.arcRoom(c.fr, to, 3, 0.6, 0.4) : 3; c.dmg = a.dmg; c.r = a.r; c.tc = BS.loose(this.mark(to.clone(), a.r, a.air, COL.phys, 3)); sfx('whoosh', 0.5, 1.1); } } }
        return a.N.length >= n && a.N.every((q) => q.end !== undefined) && a.t > Math.max(...a.N.map((q) => q.end)) + a.rec;
      }
      smash(c, q) { const M = this.J.M; FX().dust(q.clone(), UP, DUST, 18); for (const m of [[M.conc, M.conc], [M.car, M.sheet], [M.rub, M.rust], [M.tile, M.wood]][[0, 1, 2, 3, 0, 2][c.i]]) FX().debris(q.clone().setY(q.y + 0.4), m, 8, 0.3, 9); FX().smoke(q.clone().setY(q.y + 0.5), 6, 1.4, DUST, 1, 1.3); sfx('impact', q.clone(), c.i % 2 ? 'metal' : 'stone'); }
      // ---- thrown by hand at one who stays up in the air (fboss_air.js): the end of an arm, where what is thrown sits; it let go at the speed v; its way on
      // from there, at whoever it comes by, to the first thing that stops it (true: out of the hall without meeting any)
      handEnd(i) { const n = this.J.p[i ? 'poleB' : 'carA']; n.updateWorldMatrix(true, false); return n.localToWorld(i ? V(0, 0.2 - LB[2], 0.75) : V(0, -LA[2] - 0.35, 0.3)); }
      spare() { return this.junk.find((c) => c.mode === 'orbit' && !(c.back > 0) && c.in >= 1); }
      toss(c, from, v, g, dmg, r) { c.p.copy(from); c.v3 = v.clone(); c.g = g; c.t = 0; c.dmg = dmg; c.rt = r; c.hitP = false; c.home = false; c.was = V(); }
      tossed(c, dt) {
        const was = c.was.copy(c.p); c.t += dt; c.v3.y -= c.g * dt; c.p.addScaledVector(c.v3, dt); const d = T2.subVectors(c.p, was), l = d.length(), AIR = G.Air; let end = c.t > 5 || c.p.y < -6;
        if (!end && l > 1e-3 && this.world.raycast) { const h = this.world.raycast(was, d.multiplyScalar(1 / l), l + 0.1); if (h) { c.p.copy(h.point); end = c.p.clone(); } }
        this.each(c, 0, { hitP: false }, () => { if (!c.hitP && AIR.nearLine(was, c.p) < c.rt && AIR.open(c.p, AIR.chest())) { c.hitP = true; this.hit(c.dmg, 'ranged', c.p.clone(), null); sfx('impact', Pl().pos.clone(), 'flesh'); } }); return end;
      }
      updJunk(dt) {
        const P = Pl(), rate = this.atkRate();
        for (const c of this.junk) {
          if (c.back > 0) { c.back -= dt; if (c.back <= 0) c.in = 0; } if (c.back <= 0 && this.state !== 'intro' && c.in < 1) c.in = Math.min(1, c.in + dt * 0.8);
          const an = -this.t * 0.75 + c.i * PI / 3, R = 3.5 + 0.35 * Math.sin(this.t + c.i), y = (1.9 + (c.i % 3) * 0.75 + 0.2 * Math.sin(this.t * 1.7 + c.i)) * Math.min(1, this.A.H / H0); T0.set(this.pos.x + Math.sin(an) * R, y, this.pos.z + Math.cos(an) * R);
          if (c.mode === 'orbit') { c.p.copy(T0); if (c.in < 1) { const o = 1 - c.in; c.p.x += Math.sin(an) * 7 * o; c.p.z += Math.cos(an) * 7 * o; c.p.y = lerp(0.6, y, c.in); } }
          else if (c.mode === 'up') { const u = ease(c.ut), b = -this.t * 2.4 + c.j * 1.5; T1.set(this.pos.x + Math.sin(b) * 2.6, this.A.H + 4.6, this.pos.z + Math.cos(b) * 2.6); c.p.lerpVectors(T0, T1, u); }
          else if (c.mode === 'held') { c.orb = (c.orb || V()).copy(T0); if (c.home) { c.hk = Math.max(0, c.hk - dt * 3); if (!c.hk) c.mode = 'orbit'; } }   // (its place: animate)
          else if (c.mode === 'toss') { const q = this.tossed(c, dt); if (q) { c.mode = 'orbit'; c.back = 4; c.p.y = GONE; if (q !== true) this.smash(c, q); } }
          else if (c.mode === 'fly') {
            const was = T1.copy(c.p); c.t += dt * rate; const u = Math.min(1, c.t / c.T); c.p.lerpVectors(c.fr, c.to, u); c.p.y += 4 * u * (1 - u) * c.arc; const d = T2.subVectors(c.p, was), l = d.length(); let stop = u >= 1;
            if (!stop && c.t > 0.1 && l > 1e-3 && this.world.raycast) { const h = this.world.raycast(was, d.multiplyScalar(1 / l), l + 0.15); if (h) { stop = true; c.p.copy(h.point); } } if (Math.random() < 0.4) FX().smoke(c.p.clone(), 1, 0.5, DUST, 0.2, 0.6);
            if (stop) {
              const q = c.p.clone(), r = c.r; if (hd(q, c.to) > 0.8) G.fx.endTelegraph(c.tc); this.smash(c, q); VX().nova(q.clone(), r, 0.18, { style: 'shock', dome: false, ground: 0xffc890, clip: q.y > 0.2 && BS.topBox ? BS.topBox(q.x, q.y, q.z) : null }); sfx('explosion', q.clone(), 0.7); P.addShake(Math.max(0.05, 0.4 - hd(P.pos, q) * 0.03));
              this.area(() => { if (hd(P.pos, q) < r && this.felt(q, r, 3) && !this.shut(q, 0.7)) { this.hit(c.dmg, 'aoe', q.clone(), null); this.push(q, 7, 3.5); } }); c.mode = 'orbit'; c.back = 4; c.p.y = GONE;
            }
          }
          c.q += dt * (c.mode === 'orbit' ? 0.9 : c.mode === 'held' ? 0.9 * (1 - c.hk) : 6); if (c.back > 0) c.p.y = GONE;
        }
      }
      // tiles: roof tiles lined up before it on the wind, and let go along the lines (stand between them; the next lot comes down the gaps)
      a_tiles(a, dt, rdt) {
        const P = Pl(), T = this.T, N = this.phase, W = a.wind, GAP = 1.0, n = 5, e = ease(a.t / W) * (1 - ease((a.t - W - (N - 1) * GAP - 0.2) / 0.4)), kick = a.lt !== undefined ? Math.max(0, 1 - (a.t - a.lt) / 0.3) : 0; this.face(P.pos, rdt, 2); T.pitch = lerp(0.05, -0.1, e) + 0.3 * kick; T.twist = (0.22 * e - 0.5 * kick) * ((a.i || 0) % 2 ? -1 : 1); this.look.gale = Math.max(this.look.gale, e);
        this.arm(0, 6.6, 5.4 - kick * 2, 2 + 3 * kick, 0.7, 0.1, 0.5, 0.4, -0.6, -0.5, 10); this.arm(1, -8.6, 5.8 - kick * 2, 3 + 3 * kick, -0.75, 0.1, 0.5, -0.4, -0.6, -0.5, 10); a.V = a.V || [];
        while (a.V.length < N && a.t >= a.V.length * GAP) {
          const i = a.V.length, y = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) + (i % 2 ? a.ap / 2 : 0), v = { at: a.t + W, L: [] }; a.V.push(v); sfx('breakObj', this.ps.C.clone(), 'ceramic'); const o = this.pos.clone().setY(0), m = n - (i % 2);
          for (let j = 0; j < m; j++) { const q = y + (j - (m - 1) / 2) * a.ap, f = V(Math.sin(q), 0, Math.cos(q)), s = o.clone().addScaledVector(f, 2.6), l = this.openLen(s, f, 27, 0), h = this.shards.find((z) => !z.on); if (!h || l < 1) continue; h.on = true; h.go = false; h.f.copy(f); h.o = s; h.len = l; h.d = 0; h.at = v.at; h.hitP = false; h.a = a; h.born = a.t; h.p.copy(s).setY(1.1); G.fx.teleLine(s.clone(), s.clone().addScaledVector(f, l), a.wid, W, COL.phys); }
        }
        for (const v of a.V) if (!v.go && a.t >= v.at) { v.go = 1; a.lt = a.t; sfx('whoosh', 0.8, 1.3); } return a.V.length >= N && a.t > a.V[N - 1].at + 0.75 + a.rec;
      }
      updShards(dt) {
        const P = Pl(), rate = this.atkRate();
        for (const h of this.shards) {
          if (!h.on) { h.p.y = GONE; h.held = h.toss = false; continue; } if (h.held) continue;
          if (h.toss) { const q = this.tossed(h, dt); if (q) { if (q !== true) { FX().debris(q.clone(), this.J.M.tile, 6, 0.18, 6); FX().dust(q.clone(), UP, DUST, 3); sfx('breakObj', q.clone(), 'ceramic'); } h.on = h.toss = false; h.p.y = GONE; } continue; }
          const a = h.a; h.ck = (h.ck ?? h.born) + dt * rate; if (h.ck < h.born) h.ck = h.born;
          if (this.act === a) h.ck = a.t; if (h.ck < h.at) { const u = ease((h.ck - h.born) / 0.5); h.p.copy(h.o).setY(lerp(4.5, 1.1, u)); continue; }
          const d0 = h.d; h.d = Math.min(h.len, h.d + 25 * rate * dt); h.p.copy(h.o).addScaledVector(h.f, h.d).setY(1.1);
          this.area(() => { if (h.hitP) return; const x = P.pos.x - h.o.x, z = P.pos.z - h.o.z, al = x * h.f.x + z * h.f.z, si = x * h.f.z - z * h.f.x; if (al < d0 - 0.5 || al > h.d + 0.5 || Math.abs(si) > a.wid / 2 || P.pos.y > 1.7 || P.pos.y < -0.9) return; h.hitP = true; this.hit(a.dmg, 'ranged', h.p.clone(), 'wind'); P.vel.addScaledVector(h.f, 4); }, h, 0, { hitP: false });
          if (h.d >= h.len) { FX().debris(h.p.clone(), this.J.M.tile, 6, 0.18, 6); FX().dust(h.p.clone(), UP, DUST, 3); sfx('breakObj', h.p.clone(), 'ceramic'); h.on = false; h.ck = undefined; h.p.y = GONE; }
        }
      }
      // pull: it draws in all the air of the hall, and lets it go in one burst (be out of the circle by then: walk against the wind)
      a_pull(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, c = this.pos; if (!a.tc) { a.tc = this.mark(c.clone().setY(0), a.r, W, COL.wind, 4); a.vx = VX().vortex ? VX().vortex(c.clone().setY(0), 13, W / this.atkRate(), {}) : null; sfx('wind', 3); sfx('rumble', W / this.atkRate(), 0.8); sfx('monster', this.ps.C.clone(), 'growl', 0.35, 1.2); }
        if (a.t < W) { const e = ease(a.t / 0.5), q = a.t / W; this.look.draw = e; this.look.gale = 1.4 * e; T.spread = -0.5 * q; T.H -= 0.9 * q; T.pitch = 0.05 + 0.15 * q; T.loose = 1 + 2.4 * q; T.twist = 0.1 * Math.sin(a.t * 6); this.look.core = 1 + 1.1 * q; this.arm(0, 5.6 - 2.4 * q, 4.2, 4.6 - 1.6 * q, -0.55, -0.3, 0.5, 1, 0.6, -0.1, 7); this.arm(1, -7 + 3.6 * q, 3.4, 5.4, 0.35, -0.5, 0.7, -1, 0.6, -0.1, 7); return false; }
        this.kP = 20; const s = a.t - W, r = 1 - ease((s - 0.35) / 0.5); T.spread = 0.8 * r; T.H += 0.6 * r; T.pitch = -0.15 * r; T.loose = 1 + 2 * r; if (r > 0) { this.arm(0, 8, 5.2, 1.4, 0.85, 0.1, 0.1, 0.3, 0.4, -0.5, 22); this.arm(1, -11, 5.4, 1.4, -0.9, 0.1, 0.1, -0.3, 0.4, -0.5, 22); }
        if (!a.go) { a.go = 1; const o = c.clone().setY(0); VX().nova(o, a.r, 0.2, { style: 'shock', dome: true, ground: 0xffc080 }); FX().dust(o, UP, DUST, 30); for (let i = 0; i < 10; i++) { const an = i * 0.628; FX().debris(o.clone().add(V(Math.sin(an) * 3, 1, Math.cos(an) * 3)), i % 2 ? this.J.M.wood : this.J.M.tile, 4, 0.24, 11); } sfx('explosion', o.clone(), 1.2); sfx('whoosh', 0.5, 1.5); P.addShake(Math.max(0.15, 0.8 - this.playerDistH() * 0.03)); this.area(() => { if (hd(P.pos, o) < a.r && P.pos.y < 4 && !this.shut(o, 2)) { this.hit(a.dmg, 'aoe', o.clone().setY(1), 'wind'); this.push(o, 12, 5); } }); }
        return s > a.rec;
      }
      // rings: it rises, and drives its foot of wind into the floor; rings of wind run out from it, one after another (jump each)
      a_rings(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, N = this.phase, GAP = 1.4, RT = a.ring / 12.5; this.face(P.pos, rdt, 1.4); a.R = a.R || []; if (!a.tc) { a.c = this.pos.clone().setY(0); a.tc = G.fx.telegraph(a.c.clone(), a.r, W, COL.wind); sfx('attackWind', this.ps.C.clone(), true); }
        const i = a.R.length, next = W + i * GAP, u = i < N ? clamp(1 - (next - a.t) / (i ? GAP * 0.7 : W), 0, 1) : 0, lt = i ? a.t - a.R[i - 1].at : 9, hit = Math.max(0, 1 - lt / 0.35); this.kP = hit > 0 ? 26 : 9; T.H = H0 + 1.5 * ease(u) - 1.9 * hit; T.pitch = -0.1 * u + 0.2 * hit; T.loose = 1 + u + 2 * hit; this.look.core = 1 + 0.6 * u; this.look.gale = Math.max(this.look.gale, u);
        this.arm(0, 5.8, lerp(3, 8.6, ease(u)) - 4 * hit, 1.6, 0.5, lerp(-0.6, 0.6, u), 0.2, 1, -0.2, -0.3, hit ? 24 : 8); this.arm(1, -7, lerp(2.4, 9.6, ease(u)) - 5 * hit, 2.4, -0.5, lerp(-0.5, 0.7, u), 0.3, -1, -0.2, -0.3, hit ? 24 : 8);
        if (i < N && a.t >= next) { a.R.push({ at: a.t, t: 0, hitP: false }); this.ringShow(a.c, a.ring, RT); FX().dust(a.c.clone(), UP, DUST, 18); FX().debris(a.c.clone().setY(0.4), this.J.M.wood, 8, 0.25, 8); sfx('impact', a.c.clone(), 'stone'); sfx('whoosh', 0.5, 1.4); P.addShake(Math.max(0.1, 0.5 - this.playerDistH() * 0.02)); }
        for (const o of a.R) if (!o.out) { o.t = a.t - o.at; o.out = !this.ringOut(o, a.c, a.ring, RT, 1.2, a.dmg); } return a.R.length >= N && a.t > a.R[N - 1].at + a.rec;
      }
      // charge: all of it leant over and driven along the line (be off it). Into a wall: it comes apart for a moment. In its last form twice
      a_charge(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.n > 1 ? a.wind * 0.8 : a.wind, SP = 20, LK = 0.8, TIP = 3.6;
        if (a.t < W) {
          const e = ease(a.t / W * 1.2); if (a.t < W - LK) this.face(P.pos, rdt, 4.5); else if (!a.tl) { const f = this.fwd(V()).clone(), o = this.pos.clone().setY(0), wall = this.openLen(o, f, 42, 1.7); let l = Math.max(2, Math.min(wall - 2, Math.max(14, this.playerDistH() + 9))); if (!this.world.tiles && wall < 42 && wall - TIP - l < 5) l = wall; a.f = f; a.len = l; a.tl = G.fx.teleLine(o.clone().addScaledVector(f, 0.5), o.clone().addScaledVector(f, Math.min(wall, l + TIP)), a.wid, W - a.t, COL.phys); sfx('monster', this.ps.C.clone(), 'roar', 0.45, 1.2); sfx('wind', 2); }
          T.pitch = -0.28 * e; T.H -= 0.4 * e; T.loose = 1 + 1.5 * e; this.look.gale = e; this.arm(0, 3.6, 3.4, -4.2, 0.1, -0.4, -0.9, 1, 0.3, 0.1, 7); this.arm(1, -4.2, 2.6, -6.2, -0.1, -0.35, -0.9, -1, 0.3, 0.1, 7); return false;
        }
        if (!a.end) {
          a.went = a.went || 0; const ox = this.pos.x, oz = this.pos.z, s = a.t - W, bl = this.stepMove(a.f.x, a.f.z, SP * ease(s / 0.25 + 0.22), rdt); a.went += Math.hypot(this.pos.x - ox, this.pos.z - oz); this.kP = 16; T.pitch = 0.55; T.H = 4.4; T.hp = -0.35; T.loose = 2.4; T.roll = 0.06 * Math.sin(s * 12); this.look.gale = 1.6; this.look.core = 1.4; this.arm(0, 2.1, 3.2, 3.2, -0.2, -0.3, 0.9, 1, 0.4, -0.2, 20); this.arm(1, -3.0, 2.4, -6.0, -0.05, -0.2, -0.95, -1, 0.3, 0, 20);
          if (!a.go) { a.go = 1; sfx('whoosh', 0.4, 1.6); sfx('rumble', 1.0, 1.4); }
          this.each(a, a.n || 1, { hitP: false }, () => { const x = P.pos.x - this.pos.x, z = P.pos.z - this.pos.z, al = x * a.f.x + z * a.f.z, si = x * a.f.z - z * a.f.x; if (!a.hitP && al > -2.2 && al < TIP - 0.3 && Math.abs(si) < a.wid / 2 - 0.1 && P.pos.y < 4) { a.hitP = true; this.hit(a.dmg, 'melee', this.pos.clone().setY(1.5), null); P.vel.addScaledVector(a.f, 9).addScaledVector(T4.set(a.f.z, 0, -a.f.x), 10 * (si >= 0 ? 1 : -1)); P.vel.y = Math.max(P.vel.y, 6); sfx('impact', P.pos.clone(), 'flesh'); } });
          for (const q of [-1, 1]) if (Math.random() < rdt * 24) { const p = this.pos.clone().addScaledVector(a.f, U.rand(-1, 2)); p.x += a.f.z * q * 1.9; p.z -= a.f.x * q * 1.9; p.y = U.rand(0.2, 1.2); FX().smoke(p, 2, 1.3, DUST, 1.1, 1.0); FX().debris(p, this.J.M.wood, 1, 0.22, 6); } P.addShake(rdt * Math.max(0, 1.5 - this.playerDistH() * 0.06));
          const h = !this.world.tiles && this.world.raycast ? [-1.5, 0, 1.5].map((q) => this.world.raycast(T2.set(this.pos.x + a.f.z * q, 1.3, this.pos.z - a.f.x * q), a.f, TIP)).find((q) => q && q.t < TIP - 0.6) : null;
          if (h && a.went > 0.5) { const c = this.pos.clone().addScaledVector(a.f, h.t).setY(2); for (const m of ['wood', 'tile', 'rust']) FX().debris(c.clone(), this.J.M[m], 14, 0.35, 10); for (let i = 0; i < 5; i++) FX().smoke(c.clone().add(V(U.rand(-2, 2), U.rand(0, 2), U.rand(-2, 2))), 4, 2, DUST, 1.4, 1.5); FX().sparks(c.clone(), null, 24, SPARK, 9); sfx('impact', c.clone(), 'metal'); sfx('explosion', c.clone(), 1.1); sfx('breakObj', c.clone(), 'wood'); P.addShake(0.8); G.ui.toast(`💫 ${this.def.name}が壁に激突して崩れた！`, 'good'); this.stunned(NUM.stun); return false; }
          if ((bl && a.went > 1) || a.went >= a.len || a.t > W + 4) { a.end = a.t; a.v = bl ? 0 : SP * 0.75; } return false;
        }
        const s = a.t - a.end, e = Math.max(0, 1 - s / 0.5); if (e > 0 && a.v) this.stepMove(a.f.x, a.f.z, a.v * e * e, rdt); T.pitch = lerp(0.05, -0.3, Math.sin(clamp(s / 0.7, 0, 1) * PI)); T.loose = 1 + 2 * e; if (s > 0.35) this.face(P.pos, rdt, 3);
        if (s > 0.8 && this.phase >= 3 && (a.n || 1) < 2) { a.n = 2; a.t = 0; a.end = 0; a.went = 0; a.go = 0; a.tl = null; a.hitP = false; return false; } return s > 0.8 + a.rec;
      }
      // scatter: its body let go and whirled round the light in rings, high up; where the floor is marked they come down to it, first the ring
      // nearest and the farthest, then the one between (step over from one to the other). The light hangs low and bare all the while
      a_scatter(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, HOT = 1.25, SW = 1.0, ST = this.phase >= 3 ? [[0, 2], [1], [0, 2]] : [[0, 2], [1]], st = this.ps.st, k = this.bk; if (!a.c) { a.c = this.pos.clone().setY(0); a.R = BANDS.map(() => 0); sfx('wind', 3); this.bellow(0.8); NAMES.forEach((n, i) => { const q = st[n]; q.b = { upA: 2, foA: 2, carA: 2, foB: 2, poleB: 2, roofL: 1, roofR: 1, upB: 1, back: 1, wallL: 1, wallR: 1 }[n] ?? 0; q.sw = 0; void i; }); for (let b = 0; b < 3; b++) { const L = NAMES.filter((n) => st[n].b === b && !st[n].off); L.forEach((n, i) => { st[n].a0 = i / L.length * PI * 2; }); } }
        const per = HOT + SW, TT = W + ST.length * HOT + (ST.length - 1) * SW, out = ease(a.t / 0.9) * (1 - ease((a.t - TT - 0.1) / 0.8)); this.bare = out > 0.5; T.H = lerp(H0, 2.3, out); T.glow = 1 + 0.35 * out; T.loose = 1; T.fun = 1 - 0.55 * out; this.look.core = 1 + 0.7 * out; this.look.gale = 1.3 * out; T.pitch = 0;
        let live = null; for (let b = 0; b < 3; b++) { let v = 0; for (let i = 0; i < ST.length; i++) { if (!ST[i].includes(b)) continue; const t0 = W + i * per, lead = i ? SW + HOT * 0.55 : W; if (a.t >= t0 && a.t < t0 + HOT) { v = 1 + Math.min(1, (a.t - t0) * 9); live = i; } else if (a.t < t0 && a.t > t0 - lead) v = Math.max(v, (a.t - t0 + lead) / lead); } k[b] = v; a.R[b] = damp(a.R[b], v >= 1 ? 1 : v > 0 ? 0.35 * v : 0, v >= 1 ? 22 : 6, rdt); }
        // (the bands lie on the hall's floor: one who stands up on something in a band that is coming has a mark of their own, up there)
        { const i = Math.max(0, Math.ceil((a.t - W) / per)); if (i < ST.length && a.up !== i && this.world.floorBelow) { const t0 = W + i * per, y = this.world.floorBelow(P.pos.x, P.pos.y + 0.35, P.pos.z), d = hd(P.pos, a.c); if (a.t > t0 - (i ? SW : W) && a.t < t0 - 0.35 && y > 0.3 && y < 2.6 && ST[i].some((b) => d > BANDS[b][0] - 0.5 && d < BANDS[b][1] + 0.5)) { a.up = i; G.fx.telegraph(V(P.pos.x, y, P.pos.z), 1.3, t0 - a.t, COL.phys); } } }
        for (const n of NAMES) { const q = st[n]; if (q.off) continue; const b = q.b, r = (BANDS[b][0] + BANDS[b][1]) / 2, an = q.a0 - this.t * [3.4, 2.7, 2.2][b] * (b % 2 ? -1 : 1), flat = b === 2 || n === 'upB' || n === 'spine'; q.e = out; q.ap.set(a.c.x + Math.sin(an) * r, lerp(5.2 + b * 0.5, 1.15, a.R[b]), a.c.z + Math.cos(an) * r); q.aq.setFromEuler(E0.set(flat ? PI / 2 : 0.3 * Math.sin(this.t * 3 + q.i), an + PI / 2, flat ? 0.1 : 0.3 * Math.cos(this.t * 2.6 + q.i), 'YXZ')); E0.order = 'XYZ'; q.k = 26; }
        if (live !== null) {
          const o = (a.H = a.H || [])[live] || (a.H[live] = { hitP: false }); if (!o.snd) { o.snd = 1; sfx('whoosh', 0.9, 1.5); sfx('rumble', 1.2, 1.0); P.addShake(0.25); }
          this.area(() => { if (o.hitP || P.pos.y > 2.6) return; const d = hd(P.pos, a.c); for (const b of ST[live]) if (d > BANDS[b][0] && d < BANDS[b][1] && !this.shut(a.c, 1.2)) { o.hitP = true; this.hit(a.dmg, 'aoe', P.pos.clone(), 'wind'); const t = T2.set(P.pos.x - a.c.x, 0, P.pos.z - a.c.z).normalize(); P.vel.addScaledVector(T4.set(-t.z, 0, t.x), 8 * (b % 2 ? -1 : 1)); P.vel.y = Math.max(P.vel.y, 4.5); sfx('impact', P.pos.clone(), 'flesh'); return; } }, o, 0, { hitP: false });
          for (const b of ST[live]) if (Math.random() < rdt * 22) { const an = Math.random() * 6.28, r = U.rand(...BANDS[b]); FX().dust(V(a.c.x + Math.sin(an) * r, 0.1, a.c.z + Math.cos(an) * r), UP, DUST, 3); }
        }
        const end = a.t > TT + 0.9; if (end) for (const n of NAMES) { st[n].e = 0; st[n].k = 0; } if (a.t > TT + 0.1) T.H = lerp(2.3, H0, ease((a.t - TT - 0.1) / 0.8)); return a.t > TT + 0.9 + a.rec;
      }
      // house: both arms up, and a whole house comes down out of the storm on the circle (out of it, then over the wind it drives out)
      a_house(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, FALL = 0.42, h = this.hs; this.face(P.pos, rdt, 1.5);
        if (!a.c) { a.c = this.arenaClamp(P.pos.clone().setY(0).addScaledVector(T0.copy(P.vel).setY(0), 0.25), 4); a.c.y = this.landY(a.c); a.tc = this.mark(a.c.clone(), a.r, W, COL.phys, 5); h.on = 1; h.yaw = this.yaw + 0.3; h.sq = 1; h.p.copy(a.c).setY(34); this.bellow(1.0); sfx('wind', 3); }
        const e = ease(a.t / 0.7), dn = ease((a.t - W + 0.5) / 0.45); this.look.gale = 1; if (a.t < W + 0.5) { T.pitch = lerp(-0.22 * e, 0.3, dn); T.H += 0.5 * e - 1.2 * dn; this.kP = dn > 0 ? 18 : 6; const y = lerp(10.6, 3, dn), z = lerp(0.6, 6, dn); this.arm(0, 4, y, z, 0.05, lerp(0.95, -0.5, dn), lerp(0, 0.8, dn), 1, 0, -0.5, dn > 0 ? 16 : 7); this.arm(1, -4.4, y + 2 * (1 - dn), z + 1, -0.05, lerp(0.95, -0.4, dn), lerp(0, 0.85, dn), -1, 0, -0.5, dn > 0 ? 16 : 7); }
        if (a.t < W) { const f = clamp((a.t - W + FALL) / FALL, 0, 1), y = a.t < W - FALL ? lerp(34, 15, ease(a.t / (W - FALL))) : lerp(15, a.c.y, f * f); h.p.copy(a.c).setY(y); h.tilt = 0.2 * (1 - f) * Math.sin(a.t * 2.2); h.yaw += rdt * 1.1 * (1 - f); if (f > 0 && !a.sw) { a.sw = 1; sfx('whoosh', 0.35, 1.6); } return false; }
        if (!a.land) {
          a.land = 1; a.ro = { t: 0, hitP: false }; const c = a.c; h.p.copy(c); h.tilt = 0; h.dn = 0; this.ringShow(c, a.ring, 0.95); VX().quake && VX().quake(c.clone(), a.r, this.fwd(T1).clone()); for (const m of ['wood', 'tile', 'conc']) for (let i = 0; i < 4; i++) FX().debris(c.clone().add(V(U.rand(-2.4, 2.4), U.rand(0.5, 3), U.rand(-2, 2))), this.J.M[m], 8, 0.36, 11); for (let i = 0; i < 9; i++) FX().smoke(c.clone().add(V(Math.sin(i * 0.7) * 3, 0.5, Math.cos(i * 0.7) * 3)), 4, 2.2, DUST, 1.5, 1.8); sfx('explosion', c.clone(), 1.8); sfx('breakObj', c.clone(), 'wood'); sfx('impact', c.clone(), 'stone'); P.addShake(Math.max(0.3, 1 - hd(P.pos, c) * 0.02));
          this.area(() => { if (hd(P.pos, c) < a.r && this.felt(c, a.r, 5)) { this.hit(a.dmg, 'aoe', c.clone(), null); this.push(c, 13, 6); a.ro.hitP = true; } }, a.ro, 0, { hitP: false });
        }
        a.ro.t = a.t - W; if (!a.ro.out) a.ro.out = !this.ringOut(a.ro, a.c, a.ring, 0.95, a.r, NUM.dmg.ring); return a.t > W + a.rec && a.ro.out;
      }
      // (where it stands once down: it goes in on itself, and the wind has it)
      updHouse(dt) { const h = this.hs; if (!h.on) return; if (h.dn === undefined) { if (!this.act || this.act.k !== 'house') h.on = 0; return; } h.dn += dt; h.sq = 1 - 0.93 * ease((h.dn - 0.12) / 0.75); if (h.dn < 0.9 && Math.random() < dt * 20) { const c = h.p.clone().add(V(U.rand(-2.5, 2.5), 3.5 * h.sq, U.rand(-2, 2))); FX().debris(c, Math.random() < 0.5 ? this.J.M.tile : this.J.M.wood, 4, 0.3, 6); FX().smoke(c, 2, 1.8, DUST, 1, 1.3); } if (h.dn > 1.0) { h.on = 0; h.dn = undefined; } }

      // ---------------------------------------------------------------- the body in motion
      animate(dt) {
        const T = this.T, A = this.A, J = this.J, S = this.ps, k = this.kP; if (!T.hr) T.hr = 0; for (const n of KEYS) A[n] = dt > 0 ? damp(A[n], T[n], k, dt) : T[n];
        S.t = this.t; S.yaw = this.yaw; const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
        for (const a of this.arms) { const f = dt > 0 ? 1 - Math.exp(-a.k * dt) : 1, l = a.l; l.tip.lerp(a.t.tip, f); l.dir.lerp(a.t.dir, f); if (l.dir.lengthSq() < 0.05) l.dir.y -= 0.3; l.dir.normalize(); l.pole.lerp(a.t.pole, f); for (const n of ['tip', 'dir', 'pole']) { const q = l[n]; a[n].set(q.x * c + q.z * s, q.y, -q.x * s + q.z * c); } a.tip.x += this.pos.x; a.tip.z += this.pos.z; }
        poseBody(J, S, dt); const root = this.root, put = (j, p) => { j.position.set((p.x - root.position.x) * c - (p.z - root.position.z) * s, p.y, (p.x - root.position.x) * s + (p.z - root.position.z) * c); };
        for (const q of this.junk) if (q.mode === 'held') q.p.lerpVectors(q.orb || q.p, this.handEnd(1), ease(q.hk));
        if (this.shards.some((q) => q.held)) { const e = this.handEnd(0), x = T1.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); for (const q of this.shards) if (q.held) { const k = ease(q.hk), o = (q.fan - 1) * 0.62; q.f.set(s, 0, c); q.p.copy(e).addScaledVector(x, o).setY(e.y + 0.55 - 0.16 * Math.abs(q.fan - 1)); q.p.addScaledVector(x, (1 - k) * (2.4 + o)); q.p.y -= (1 - k) * 3.2; } }
        for (const q of this.junk) { put(q.n, q.p); q.n.rotation.set(q.q, q.q * 0.7 + q.i, q.q * 0.4); q.n.visible = q.p.y > GONE + 1; } for (const q of this.shards) { put(q.n, q.p); q.n.visible = q.on; if (q.on) q.n.rotation.set(0, Math.atan2(q.f.x, q.f.z) - this.yaw, q.held ? (1 - q.hk) * 7 : this.t * 14); }
        const h = this.hs; J.house.visible = !!h.on; if (h.on) { put(J.house, h.p); J.house.rotation.set(h.tilt || 0, h.yaw - this.yaw, (h.tilt || 0) * 0.7); J.house.scale.set(1 + (1 - h.sq) * 0.25, h.sq, 1 + (1 - h.sq) * 0.25); } else J.house.position.set(0, GONE, 0);
        const lk = this.look; J.sig.position.set(lk.core, lk.glass, lk.gale); J.sig2.position.set(lk.draw, this.bare ? 1 : 0, 0); J.sig3.position.set(this.bk[0], this.bk[1], this.bk[2]);
      }
      updateHits() { this.readLooks(); super.updateHits(); for (const p of this.parts) for (const h of p.hitW) if (h.pn && !this.J.p[h.pn].visible) h.w.y = -60; if (!this.J.p.wallL.visible) this.wall.pos.y = -60; }
      readLooks() {
        // one of a group wears the look of its place in it, here and on a guest's page alike, unless told otherwise
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && G.bosses.list && G.bosses.list.filter(Boolean).length > 1) { this._vI = this.mbI; this.variant = this.mbI % VARS.length; applyVariant(this.J, this.variant); }
        const J = this.J, M = J.M, now = performance.now() / 1000, dt = Math.min(0.1, now - (this._lt || now)); this._lt = now; const { x: core, y: glass, z: gale } = J.sig.position, pu = 0.9 + 0.1 * Math.sin(now * (this.phase >= 3 ? 7 : 4));
        M.core.uniforms.uT.value = now % 1000; M.core.uniforms.uK.value = core * 1.5 * pu; M.halo.opacity = clamp(core, 0, 2.4) * 0.3 * pu; M.ray.opacity = clamp(core - 0.5, 0, 2) * 0.16; M.glass.emissiveIntensity = glass * 1.25 * pu; M.shellA.opacity = Math.min(1, 0.88 + 0.12 * gale); M.shellB.opacity = Math.min(1, 0.8 + 0.2 * gale);
        this.bare = J.sig2.position.y > 0.5; const cam = G.camera; if (cam) for (const h of J.haze) { h.parent.getWorldQuaternion(Q2); h.quaternion.copy(Q2.invert()).multiply(cam.quaternion); }
        const B = J.sig3.position; for (let i = 0; i < 3; i++) { const v = i ? (i > 1 ? B.z : B.y) : B.x, m = M.bands[i]; J.band[i].visible = v > 0.001; m.uniforms.uK.value = v; m.uniforms.uT.value = now % 1000; }
        if (!this._off) { const L = this.light; J.core.getWorldPosition(L.pos); T3.set(Math.sin(this.root.rotation.y), 0, Math.cos(this.root.rotation.y)); L.pos.addScaledVector(T3, 2.8); L.pos.y = Math.max(0.9, L.pos.y - 1.3); L.intensity = core * 3.8 * pu / (G.LIGHT_K || 1); L.color.copy(M.core.uniforms.uC.value); }
        if (this.dead || !(dt > 0)) return; if (Math.random() < dt * (5 + gale * 9)) { const a = Math.random() * 6.28, r = 0.8 + Math.random() * 1.8; G.fx.smoke(V(this.root.position.x + Math.cos(a) * r, 0.25, this.root.position.z + Math.sin(a) * r), 1, 1.3, DUST, 0.5, 1.5); }
        if (J.sig2.position.x > 0.1) for (let i = 0; i < 2; i++) { const P = Pl(), a = Math.random() * 6.28, r = 3 + Math.random() * 5, x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r; T3.set(this.root.position.x - x, 0, this.root.position.z - z).normalize(); G.fx.dust(V(x, 0.15, z), T3.clone().setY(0.25), DUST, 1); }
      }
      extraDispose() { const L = this.world && this.world.lightSources, i = L ? L.indexOf(this.light) : -1; this.light.intensity = 0; if (i >= 0) L.splice(i, 1); }
      // on a guest's page: what every guardian's joints are eased by there (client.js puppet) leaves the end of a pole that crosses the hall in half
      // a second nine metres behind. Its two arms are taken on along the way the last two beats show instead, never
      // further than one beat ahead; when no more comes they stand where they were last told to
      puppetTick(dt) {
        const N = this._kNodes, Q = this._kPose, J = this.J; if (!N || !Q || this.dead) return;
        const L = this._ahead || (this._ahead = NAMES.filter((n) => PARTS[n].arm !== undefined).map((n) => ({ n: J.p[n], i: N.indexOf(J.p[n]), a: null, p0: V(), p: V(), c: V(), q0: new THREE.Quaternion(), q: new THREE.Quaternion(), cq: new THREE.Quaternion(), age: 0, span: 0 })));
        for (const r of L) {
          const a = Q[r.i]; r.age += dt; if (!a) continue;
          if (!a[8]) { r.a = null; continue; }
          if (a !== r.a) { const first = !r.a; r.p0.copy(r.p); r.q0.copy(r.q); r.p.set(a[1], a[2], a[3]); r.q.set(a[4] / 1000, a[5] / 1000, a[6] / 1000, a[7] / 1000).normalize(); r.span = first || r.age > 0.15 ? 0 : clamp(r.age, 0.03, 0.15); r.a = a; r.age = 0; if (first) { r.c.copy(r.p); r.cq.copy(r.q); } }
          const u = r.span ? Math.min(r.age, r.span) / r.span * clamp(3 - r.age / r.span, 0, 1) : 0, f = 1 - Math.exp(-40 * dt);
          T1.copy(r.p).sub(r.p0).multiplyScalar(u).add(r.p); T1.y = Math.max(T1.y, Math.min(r.p.y, 2)); /* (not on through the floor) */ r.c.lerp(T1, f); if (u > 0) { Q2.copy(r.q0).invert().premultiply(r.q); if (Q2.w < 0) Q2.set(-Q2.x, -Q2.y, -Q2.z, -Q2.w); Q1.identity().slerp(Q2, u).multiply(r.q); } else Q1.copy(r.q); r.cq.slerp(Q1, f);
          r.n.position.copy(r.c); r.n.quaternion.copy(r.cq);
        }
      }
      // ---------------------------------------------------------------- the fall
      // (a guest's copy is posed by the host's snapshots and falls on its own from here: each piece taken from where its joint stands)
      adoptPose() {
        const J = this.J; this.root.updateMatrixWorld(true); this.pos.set(this.root.position.x, 0, this.root.position.z); this.yaw = this.root.rotation.y; this._placed = 1; Object.assign(this.A, POSE, { H: J.core.position.y }); this.look = { core: J.sig.position.x, glass: J.sig.position.y, draw: 0, gale: 0 }; this.ps.C = V(this.pos.x, J.core.position.y, this.pos.z);
        for (const n of NAMES) { const q = this.ps.st[n], j = J.p[n]; if (!j.visible) { q.off = 2; continue; } j.getWorldPosition(q.cp); j.getWorldQuaternion(q.cq); q.snap = false; } for (const c of this.junk) { c.n.getWorldPosition(c.p); c.mode = 'orbit'; } this.hs.on = 0;
      }
      kill() { const own = !this._kPose; super.kill(); if (!own) this.adoptPose(); else this.endAct(true); this.state = 'dead'; this.bk.fill(0); this.hs.on = 0; for (const q of this.shards) q.on = false; for (const n of NAMES) { const q = this.ps.st[n]; if (!q.off) { q.off = 3; q.hp0 = q.cp.clone(); } } this._h0 = this.A.H; for (const c of this.junk) { c.v = 0; c.fell = 0; if (c.mode !== 'orbit') { if (c.mode === 'fly') G.fx.endTelegraph(c.tc); c.mode = 'orbit'; if (c.p.y < 0) c.back = 9; } } this.bellow(1.3); }
      // the wind dies: everything hangs still a moment, then drops piece by piece; the light sinks among it, gutters, and bursts
      updateDeath(dt) {
        const k0 = this.deathT, k = (this.deathT += dt), lk = this.look, P = Pl(), T = this.T, st = this.ps.st; this.t += dt * 0.3; this.kP = 30; void k0; Object.assign(T, POSE); T.fun = 1 - ease((k - 0.3) / 1.1); T.H = lerp(this._h0, 1.5, ease((k - 1.0) / 1.6)); const g = ease((k - 2.9) / 1.2); T.glow = lerp(1, 0.55, ease((k - 1) / 1.6)) + 0.9 * g; lk.core = k < 2.9 ? 0.9 + 0.5 * Math.sin(k * 23) * (Math.random() < 0.8 ? 1 : 0) : 1 + 1.6 * g; lk.glass = k < 1.2 ? (Math.random() < 0.6 ? 0.8 : 0.1) : 0; lk.gale = 0; lk.draw = 0;
        NAMES.forEach((n, i) => { const q = st[n]; if (q.off === 3 && k > 0.75 + ((i * 7) % 15) * 0.11) { q.off = 1; q.rest = PARTS[n].lie[2] + 0.1; T1.subVectors(q.cp, this.ps.C).setY(0); q.v.copy(T1).multiplyScalar(0.35).setY(0.5); q.w.set(U.rand(-1.4, 1.4), U.rand(-1, 1), U.rand(-1.4, 1.4)); } });
        for (const c of this.junk) { if (k < 0.7 + c.i * 0.15 || c.p.y < -5) continue; c.v -= 20 * dt; c.p.y += c.v * dt; if (c.p.y < 0.5) { c.p.y = 0.5; if (!c.fell) { c.fell = 1; FX().dust(c.p.clone(), UP, DUST, 6); sfx('impact', c.p.clone(), c.i % 2 ? 'metal' : 'stone'); } c.v = 0; } else c.q += dt * 2; }
        this.animate(dt); this.updateHitsDead(); if (k > 2.9 && Math.random() < dt * 30) FX().sparks(this.ps.C.clone(), null, 3, SPARK, 5 + 4 * g); P.addShake(dt * 0.9 * g);
        if (k > 4.3) { const c = this.ps.C.clone(); FX().explosion(c.clone(), 8, 0xffe0b0); FX().sparks(c.clone(), null, 50, SPARK, 13); VX().nova(this.pos.clone().setY(0), 15, 0.6, { style: 'shock', dome: false, ground: 0xe8dcc0 }); for (const n of NAMES) { const q = st[n]; if (q.off === 2) continue; const p = q.cp.clone().setY(Math.max(0.5, q.cp.y)); FX().debris(p, this.J.M[n[0] === 'r' ? 'tile' : n === 'carA' || n === 'foA' || n === 'spine' ? 'rust' : n === 'back' || n === 'upA' ? 'conc' : 'wood'], 8, 0.36, 11); FX().smoke(p, 3, 1.9, DUST, 1.4, 1.7); } sfx('explosion', c.clone(), 2.2); sfx('breakObj', c.clone(), 'wood'); sfx('bell'); P.addShake(Math.max(0.3, 1 - this.playerDistH() * 0.02)); this._off = 1; this.dispose(); BS.active = null; BS.defeated(this); return true; }
        return false;
      }
      updateHitsDead() { this.readLooks(); this.root.updateMatrixWorld(true); }
    }
    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn; onto: how high
    // a floor it gets to, ontoLow: its shock there: bosses.js)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'swipe', wind: 1.15, r: 9.7, dmg: D.swipe, max: 9.8, w: 2.3, rec: 0.7, onto: 2.4 },
      { k: 'slam', wind: 1.35, r: 3.4, ring: 10.5, dmg: D.slam, max: 11, w: 2.1, rec: 1.1, onto: 2.4, ontoLow: 1.6 },
      { k: 'hurl', wind: 0.85, r: 2.7, air: 1.35, dmg: D.hurl, min: 7, max: 34, w: 2.0, rec: 0.4, gap: 7, onto: 99 },
      { k: 'tiles', wind: 1.0, wid: 1.0, ap: 0.36, dmg: D.tiles, min: 6, max: 28, w: 1.8, rec: 0.3, gap: 6, onto: 1.6 },
      { k: 'pull', wind: 3.0, r: 6.5, dmg: D.pull, max: 15, w: 1.8, rec: 0.9, gap: 12, heavy: 1, onto: 2.6 },
      { k: 'rings', wind: 1.35, r: 2.0, ring: 17, dmg: D.rings, max: 17, w: 1.6, rec: 1.1, gap: 8, onto: 1.6 },
      { k: 'charge', wind: 1.4, wid: 5.0, dmg: D.charge, min: 8, max: 34, w: 2.1, rec: 0.5, gap: 6, onto: 2.4 },
      { k: 'scatter', wind: 1.9, r: 13.7, dmg: D.scatter, max: 18, w: 2.2, rec: 0.7, gap: 15, phase: 2, heavy: 1, onto: 2.4 },
      { k: 'house', wind: 2.3, r: 5.0, ring: 13, dmg: D.house, min: 4, max: 34, w: 1.9, rec: 1.3, gap: 13, phase: 3, heavy: 1, onto: 99 },
    ];
    BS.CLS[ID] = StormGiant;
    if (G.Blame && G.Blame.BOSS) G.Blame.BOSS[ID] = { swipe: '電柱の薙ぎ払い', slam: '車の叩きつけ', hurl: '瓦礫投げ', tiles: '瓦の刃', pull: '吸い込み', rings: '風の輪', charge: '突進', scatter: '瓦礫の渦', house: '家落とし' };

    // ---------------------------------------------------------------- the hall: what it will be made of lies strewn there already
    const LG = G.LevelGen, lb = LG && LG.boss;
    if (lb && !lb._fbTwister) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try {
          const ids = Array.isArray(bossId) ? bossId : [bossId];
          if (w && w.group && ids.includes(ID) && w.arenaCenter && !w.final && !w.abyssIds) { // (not in extra's last hall of falling tiles: bossabyss.js)
            const n = ids.length, sp = SPREAD[n] || [0]; w.fbTwisterProps = [];
            ids.forEach((id, i) => { if (id !== ID) return; const g = new THREE.Group(), J = buildBody(g); applyVariant(J, n > 1 ? i % VARS.length : 0); still(J, { lie: 1, pos: V(w.arenaCenter.x + (sp[i] || 0), 0, w.arenaCenter.z - 8), A: Object.assign({}, POSE, { fun: 0, H: 0.7, glow: 0.2 }) }); w.group.add(g); w.fbTwisterProps.push(g); });
          }
        } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbTwister = true;
    }
  }
  G.FBossTwister = { NUM, VARS, POSE, geo, buildBody, applyVariant, poseBody, still, draw, NAMES, BANDS };
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
