'use strict';
// The guardian of the backroom, 間借り人 (THE LODGER): a room that has stood up. A frame of studs and ceiling bars stuffed with the wool that
// was inside the walls, clothed in drop upon drop of torn wallpaper and a train of the hall's carpet, a piece of the ceiling still over its
// head. Its face is a blank sheet of paper: a paler square where a picture used to hang, two damp stains, a torn hole. In its chest burns a
// ceiling light: shot out, it is on its knees until it flickers back.
//  - the frame can be seen through, so it is built heavy: boards, wool and paper, never thin limbs;
//  - every drop of paper that peels, sways or falls off is a joint or a shader's sway: nothing is sent for it but the joints (coop: host.js);
//  - what a guest must see of its state rides on the signal joints (sig, sig2, sig3) and is read back by readLooks on every page.
(function () {
  const ID = 'fb_backroom', FIELD = 'backroom';
  // ---- the entry (the codex, the boss bar)
  const DEF = {
    id: ID, name: '間借り人', title: 'THE LODGER', icon: '🚪', field: true,
    desc: '壁紙と天井の枠が人の形に組み上がった巨体。剥がれた壁紙の奥で胸の蛍光灯だけが白く光る。',
    mech: ['胸の蛍光灯が弱点（+50%）', '蛍光灯を割ると怯み', '照射は柱の陰か背後へ', '薙ぎ払いと床の波は跳ぶ', '壁紙の裏を動く膨らみにも当たる', '第3形態は骨組みがむき出し（+15%）'],
  };
  if (G.BOSSES && !G.BOSSES.some((b) => b.id === ID)) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
  if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['volt', 'fire'];
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {})[FIELD] = ID; } // (its field's guardian, every time: runplan.js R.fixedBoss)

  // ---- the numbers, in one place (base health and blows at the surface tier's measure: R.TIER_POW.grave = 4000 / 22)
  const NUM = {
    hp: 4000,
    lampHp: 0.05,          // the chest light's own health, a share of the guardian's
    lampLeak: 1,           // what a shot on it also takes from the guardian (times mul.lamp)
    stun: 2.6,             // the light shot out: on its knees for this long
    relit: 14,             // and dark for this long
    dmg: { sweep: 26, slam: 32, slamRing: 16, whip: 27, glare: 11, wave: 19, tile: 23, wall: 32, wallRing: 16, tube: 15, shock: 6, rush: 30, rushPass: 22 },
    mul: { lamp: 1.5, lampOpen: 2.0, head: 1.25, limb: 0.8, bulge: 0.75, bare: 1.15, stun: 1.3 },
    speed: 3.3, turn: 1.7, range: 7, radius: 2.6,
    cd: [1.5, 1.2, 1.0],
    p2: 0.62, p3: 0.32,
  };
  // ---- the three looks (a group of two or three in the extra wears them: setVariant). paper / older paper beneath / carpet / the light
  const VARS = [
    { paper: [0.95, 0.88, 0.62], under: '#b9ac86', carpet: '#ffffff', tile: '#ffffff', bar: '#8a6f45', wool: '#c08a76', light: '#fff3cf', glow: 0xffe9a8, back: 'wall' },   // the yellow room
    { paper: [0.37, 0.65, 1.72], under: '#c7c9b0', carpet: [0.24, 0.56, 1.9], tile: '#dfe9e4', bar: '#5f6a66', wool: '#c9b36a', light: '#dff4ff', glow: 0xcfeaff, back: 'door' },   // a faded green one, its light cold
    { paper: [0.35, 0.19, 0.40], under: '#8f7a5a', carpet: [0.36, 0.22, 0.6], tile: '#a89482', bar: '#4a3830', wool: '#a7a09a', light: '#ffc27a', glow: 0xffa050, back: 'blind' },   // a scorched red one, its light failing
  ];
  const COL = { phys: 0xff5030, light: 0xfff0b0, elec: 0x9ac8ff, tube: 0x6c9cdc };
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] }; // (where a group stands, multiboss.js: the shapes in the wall are set over there too)

  // ================================================================ surfaces and shapes
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const PI = Math.PI, TAU = PI * 2;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, k) => a + (b - a) * k, sst = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const X = () => G.GFX || {};
  const texOf = (n) => { let t = null; try { t = X().tex ? X().tex(n) : null; } catch (e) { t = null; } return t; };
  // noise of its own (its shapes are the same on every page: nothing here draws on the game's dice)
  const h2 = (x, y, s) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function vn2(x, y, s, p) {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); let i0 = i, i1 = i + 1, j0 = j, j1 = j + 1;
    if (p) { i0 = ((i0 % p) + p) % p; i1 = (i0 + 1) % p; j0 = ((j0 % p) + p) % p; j1 = (j0 + 1) % p; }
    const k = h2(i0, j0, s), l = h2(i1, j0, s), m = h2(i0, j1, s), n = h2(i1, j1, s); return k + (l - k) * u + (m - k) * v + (k - l - m + n) * u * v;
  }
  const vn3 = (x, y, z, s) => { const k = Math.floor(z), w = z - k; return lerp(vn2(x, y, s + k * 57), vn2(x, y, s + (k + 1) * 57), w * w * (3 - 2 * w)); };
  const jag = (x, s) => 0.5 * vn2(x * 1.3, 0.5, s) + 0.3 * Math.abs(((x * 3.1 + s * 0.37) % 1 + 1) % 1 * 2 - 1) + 0.2 * vn2(x * 9, 2.5, s); // (a torn edge: long bites, teeth, fibres)
  let SEEDN = 1; const rnd = (a, b) => { SEEDN = (SEEDN * 16807) % 2147483647; return a + (b - a) * SEEDN / 2147483647; };

  // ---- the surfaces, painted once: colour (alpha: how fibrous, for the torn edges) and relief
  const TX = {};
  function paint(name, size, str, fn) {
    if (TX[name]) return TX[name];
    const col = new Uint8Array(size * size * 4), hg = new Float32Array(size * size), o = [0, 0, 0, 0, 0.5];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { fn(x / size, y / size, o); const i = y * size + x; for (let c = 0; c < 3; c++) col[i * 4 + c] = clamp(o[c] * 255, 0, 255); col[i * 4 + 3] = clamp(o[4] * 255, 0, 255); hg[i] = o[3]; }
    const nor = new Uint8Array(size * size * 4), H = (x, y) => hg[((y + size) % size) * size + (x + size) % size];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const nx = (H(x - 1, y) - H(x + 1, y)) * str, ny = (H(x, y - 1) - H(x, y + 1)) * str, l = Math.hypot(nx, ny, 1), i = (y * size + x) * 4; nor[i] = (nx / l * 0.5 + 0.5) * 255; nor[i + 1] = (ny / l * 0.5 + 0.5) * 255; nor[i + 2] = (1 / l * 0.5 + 0.5) * 255; nor[i + 3] = 255; }
    const mk = (d, srgb) => { const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    return (TX[name] = { map: mk(col, true), normalMap: mk(nor, false) });
  }
  // its paper is the very surface of the backrooms' walls (field_backroom.js brPaper, as baked by gfx.js X.tex), wherever it is met: the
  // pattern's size, its strength and its colour are set over there and nowhere else. PAPER_M: the metres of wall one tile of it covers
  const PAPER_M = (G.Backroom && G.Backroom.PAPER) || 1.06;
  const hallPaper = () => { try { const X = G.GFX, t = X && X.EXSRC && X.EXSRC.brPaper && X.tex ? X.tex('brPaper') : null; return t && t.map ? t : null; } catch (e) { return null; } };
  // how much there is to see on what it paints for itself - the boards, and the paper where the one above cannot be had
  const BRM = G.Backroom || {}, LK = Object.assign({ pat: 0.22, stain: 0.15, grain: 0.5, line: 0.35 }, BRM.LOOK || {});
  const SEE = { stain: clamp(0.2 + LK.stain, 0.2, 1), grime: clamp(0.35 + LK.stain, 0.35, 1), grain: clamp(LK.grain * 1.2, 0.3, 1), line: clamp(0.2 + LK.line, 0.2, 1) };
  function surfaces() {
    if (TX.ok) return TX;
    TX.paper = hallPaper();
    if (!TX.paper) paint('paper', 512, 1.6, (u, v, o) => {
      const s = u * 12, a = Math.abs(s % 1 - 0.5) * 0.1767, t = ((v * 4 + (Math.floor(s) % 2) * 0.5) % 1) * 0.53 + a * 0.95, n = vn2(u * 9, v * 9, 3, 9) * 0.6 + vn2(u * 34, v * 34, 5, 34) * 0.4, f = vn2(u * 200, v * 90, 7, 0), sm = Math.min((u * 2) % 1, 1 - (u * 2) % 1) < 0.004 ? 1 : 0;
      const one = sst(0.422, 0.43, t) * sst(0.48, 0.472, t) * sst(0.08, 0.072, a), two = sst(0.374, 0.381, t) * sst(0.404, 0.397, t) * sst(0.072, 0.064, a), side = sst(0.0525, 0.0585, a), ink = Math.min(1, one * 0.95 + two * 0.62) * LK.pat, band = clamp(side * 0.8 + sst(0.36, 0.366, t) * sst(0.482, 0.477, t) * (1 - side), 0, 1) * LK.pat * 1.2;
      const k = (1 + ((n - 0.5) * 0.1 + (f - 0.5) * 0.06) * LK.grain) * (1 - sm * (0.12 + 0.3 * LK.pat));
      o[0] = lerp(lerp(0.80, 0.725, band), 0.625, ink) * k; o[1] = lerp(lerp(0.76, 0.67, band), 0.56, ink) * k; o[2] = lerp(lerp(0.495, 0.375, band), 0.27, ink) * k;
      o[3] = ink * 0.05 + (n * 0.1 + f * 0.05) * LK.grain - sm * 0.1; o[4] = 0.35 * f + 0.65 * vn2(u * 60, v * 60, 11, 60);
    });
    paint('carpet', 256, 2.2, (u, v, o) => {
      const a = vn2(u * 90, v * 90, 21, 90), b = vn2(u * 40, v * 40, 23, 40), c = vn2(u * 7, v * 7, 25, 7), p = h2(Math.floor(u * 128), Math.floor(v * 128), 27), k = 0.66 + a * 0.26 + b * 0.14 + c * 0.12 + (p > 0.93 ? 0.12 : p < 0.08 ? -0.16 : 0);
      o[0] = 0.62 * k; o[1] = 0.505 * k; o[2] = 0.245 * k; o[3] = a * 0.6 + b * 0.4 + p * 0.2; o[4] = a;
    });
    paint('tile', 256, 2.6, (u, v, o) => {
      const e = Math.min(u, v, 1 - u, 1 - v), pit = vn2(u * 84, v * 84, 31, 84), wm = Math.abs(vn2(u * 16, v * 34, 33, 0) - 0.5), hole = pit > 0.86 ? 1 : wm < 0.012 && pit > 0.5 ? 0.7 : 0, rim = e < 0.02 ? 1 : 0;
      const k = (0.92 + vn2(u * 80, v * 80, 39, 80) * 0.1) * (1 - hole * 0.3 * SEE.grain) * (1 - rim * 0.25 * SEE.line);
      o[0] = 0.80 * k; o[1] = 0.735 * k; o[2] = 0.58 * k; o[3] = 0.5 - hole * 0.5 * SEE.grain - rim * 0.3 * SEE.line + pit * 0.05; o[4] = pit;
    });
    paint('pine', 256, 1.6, (u, v, o) => {
      const w = vn2(u * 3, v * 2, 41, 0) * 0.5, g = 0.5 + 0.5 * Math.sin((u * 7 + w + Math.sin(v * TAU) * 0.05) * TAU), f = vn2(u * 120, v * 6, 43, 0), kn = Math.hypot((u - 0.3) * 6, (v - 0.62) * 3), k = 0.8 + g * 0.16 + f * 0.12 - sst(0.5, 0.2, kn) * 0.42;
      o[0] = 0.72 * k; o[1] = 0.56 * k; o[2] = 0.36 * k; o[3] = g * 0.15 + f * 0.3 - sst(0.5, 0.2, kn) * 0.2; o[4] = f;
    });
    paint('wool', 256, 3.4, (u, v, o) => {
      const a = vn2(u * 12 + vn2(u * 5, v * 5, 51, 5) * 1.5, v * 30, 53, 0), b = vn2(u * 70, v * 24, 55, 0), c = vn2(u * 5, v * 5, 57, 5), k = 0.6 + a * 0.3 + b * 0.22 + c * 0.1;
      o[0] = k; o[1] = k * 0.98; o[2] = k * 0.96; o[3] = a * 0.9 + b * 0.35 + c * 0.5; o[4] = b;
    });
    TX.ok = true; return TX;
  }
  // ---- a paper that shows its bare back where it is torn (aX.y) and behind, and stirs where it hangs loose (aX.x)
  function papery(m, back, sway) {
    const u = { uT: { value: 0 }, uSw: { value: sway === undefined ? 1 : sway }, uBack: { value: new THREE.Color(back) } };
    m.userData.u = u; m.userData.back = u.uBack.value; m.side = THREE.DoubleSide;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aX; varying float vBare; uniform float uT, uSw;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  { float ph = dot(position, vec3(1.7, 2.3, 1.1)); vBare = aX.y; transformed += objectNormal * (aX.x * uSw * (0.6 * sin(uT * 1.7 + ph) + 0.4 * sin(uT * 3.3 + ph * 2.3))); }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBare; uniform vec3 uBack;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n  float brF = 0.5;\n  #ifdef USE_MAP\n    brF = sampledDiffuseColor.a;\n  #endif\n  float brB = gl_FrontFacing ? smoothstep(0.3, 0.75, vBare + (brF - 0.5) * 0.7) : 1.0;\n  diffuseColor.rgb = mix(diffuseColor.rgb, uBack * (0.72 + 0.4 * brF), brB);');
    };
    m.customProgramCacheKey = () => 'brPaper';
    return m;
  }
  // ---- the hall's own paper and carpet with it moving underneath: the pattern stays where it hangs (uOff), only the swelling goes by
  // (the carpet's is laid by where each point of it is in the hall, as the floor's own is)
  const CARPET_M = BRM.CARPET || 1.6, LAID = '#include <begin_vertex>\n  LIFT\n  { vec4 wq = modelMatrix * vec4(transformed, 1.0); vec2 cq = vec2(wq.x, -wq.z) / ' + CARPET_M.toFixed(4) + ';\n  #ifdef USE_MAP\n    vMapUv = cq;\n  #endif\n  #ifdef USE_NORMALMAP\n    vNormalMapUv = cq;\n  #endif\n  }';
  function still(m, laid) {
    const u = { uOff: { value: new THREE.Vector2() }, uS: { value: 1 } }; m.userData.u = u; m.side = THREE.DoubleSide;
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uOff; uniform float uS;').replace('#include <uv_vertex>', '#include <uv_vertex>\n  #ifdef USE_MAP\n    vMapUv = vMapUv * uS + uOff;\n  #endif\n  #ifdef USE_NORMALMAP\n    vNormalMapUv = vNormalMapUv * uS + uOff;\n  #endif'); };
    if (laid) m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', LAID.replace('LIFT', '')); };
    m.customProgramCacheKey = () => (laid ? 'brLaid' : 'brStill'); return m;
  }
  // (in its own field these two are the very surfaces of the walls and the floor: field_backroom.js brWall, brFloor)
  function wearHall(J, w) {
    const M = J.M, W = (w && w.mats) || {}, a = W.brWall, b = W.brFloor; J.wallP = PAPER_M; J.worn = [0, 0];
    if (a && a.map && a.map.isTexture) { M.press.map = a.map; M.press.normalMap = a.normalMap; J.wallP = PAPER_M; M.press.userData.u.uS.value = PAPER_M / J.wallP; J.worn[0] = 1; }
    if (b && b.map && b.map.isTexture) { M.heap.map = b.map; M.heap.normalMap = b.normalMap; J.worn[1] = 1; }
  }
  const lit = (t, o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.92, metalness: 0, vertexColors: true }, t ? { map: t.map, normalMap: t.normalMap } : {}, o || {})); m.envMapIntensity = 0.45; m.userData.regrained = true; return m; };
  let softT = null;
  const soft = () => { if (softT) return softT; const n = 64, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.hypot((i % n + 0.5) / n * 2 - 1, (Math.floor(i / n) + 0.5) / n * 2 - 1), v = Math.pow(clamp(1 - r, 0, 1), 1.8) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } softT = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); softT.magFilter = softT.minFilter = THREE.LinearFilter; softT.needsUpdate = true; return softT; };
  function makeMats() {
    const T = surfaces(), st = texOf('steel');
    const M = {
      paper: papery(lit(T.paper), '#a2946c'),
      under: papery(lit(T.paper), '#7d7152'),
      carpet: papery(lit(T.carpet, { roughness: 1 }), '#4f3f28', 0.6),
      press: still(lit(T.paper)), heap: still(lit(T.carpet, { roughness: 1 }), true),
      tile: lit(T.tile), wood: lit(T.pine), wool: lit(T.wool, { roughness: 1 }),
      bar: lit(null, Object.assign({ roughness: 0.55, metalness: 0.35 }, st ? { normalMap: st.normalMap } : {})),
      white: lit(null, { roughness: 0.6, color: 0xd9d0b4 }),          // the light's casing, the skirting, the socket plates
      dark: new THREE.MeshBasicMaterial({ color: 0x080603 }),         // the inside of the mouth, the sockets' slots
      wire: lit(null, { roughness: 0.5, color: 0x16130f }),
      lamp: new THREE.MeshBasicMaterial({ color: 0xffffff }),         // the chest light (how bright: readLooks)
      tube: new THREE.MeshBasicMaterial({ color: 0xffffff }),         // its bare tubes, and the ones it throws
      lamp2: new THREE.MeshBasicMaterial({ color: 0xffffff }),        // the two lights of the piece of ceiling it carries
      eye: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, map: soft() }),
      halo: new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, map: soft() }),
      beam: new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, vertexColors: true }),
    };
    M.lampC = new THREE.Color('#fff3cf');
    const bit = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, metalness: 0 }); M.dWood = bit(0x9a7a4a); M.dTile = bit(0xcfc4a4); M.dGlass = bit(0xf0ecdc); // (what flies off it: no colours of their own on those bits)
    return M;
  }

  // ---- shapes gathered by surface: place, normal, uv, colour, and aX (how much it stirs, how bare it is)
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(), n3 = new THREE.Matrix3(), v3 = new THREE.Vector3(), YV = new THREE.Vector3(0, 1, 0);
  const at = (x, y, z, rx, ry, rz, sx, sy, sz) => new THREE.Matrix4().compose(p4.set(x || 0, y || 0, z || 0), q4.setFromEuler(e4.set(rx || 0, ry || 0, rz || 0)), s4.set(sx ?? 1, sy ?? sx ?? 1, sz ?? sx ?? 1));
  class Kit {
    constructor() { this.b = {}; }
    of(k) { return this.b[k] || (this.b[k] = { p: [], n: [], u: [], c: [], x: [], i: [] }); }
    // a shape made elsewhere: o { m: where, c: colour, uv: metres to a turn of its surface (mapped by the way each face looks) }
    geo(k, g, o) {
      o = o || {}; const B = this.of(k), base = B.p.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, m = o.m || m4.identity(), c = o.c || [1, 1, 1]; n3.getNormalMatrix(m);
      for (let i = 0; i < P.count; i++) {
        v3.fromBufferAttribute(P, i); const lx = v3.x, ly = v3.y, lz = v3.z; v3.applyMatrix4(m); B.p.push(v3.x, v3.y, v3.z); v3.fromBufferAttribute(N, i); const ax = Math.abs(v3.x), ay = Math.abs(v3.y), az = Math.abs(v3.z);
        if (o.uv) { const s = 1 / o.uv, j = o.off || 0; if (ax > ay && ax > az) B.u.push(lz * s + j, ly * s + j * 0.7); else if (ay > az) B.u.push(lx * s + j, lz * s + j * 0.7); else B.u.push(lx * s + j, ly * s + j * 0.7); } else B.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
        v3.applyMatrix3(n3).normalize(); B.n.push(v3.x, v3.y, v3.z); const f = typeof c === 'function' ? c(lx, ly, lz) : c; B.c.push(f[0], f[1], f[2]); B.x.push(0, 0);
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) B.i.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) B.i.push(base + i);
      return this;
    }
    // a sheet: a grid of nu x nv steps, o.f(u, v) its places. tear: how far (0..1 of it) each edge is eaten, [v=0, v=1, u=0, u=1]
    sheet(k, o) {
      const B = this.of(k), base = B.p.length / 3, nu = o.nu, nv = o.nv, T = o.tear || [0, 0, 0, 0], sd = o.seed || 1, w = o.w || 1, h = o.h || 1, col = o.col, sw = o.sway;
      const st = (i, n, k) => (i === 0 ? 0 : i === 1 ? k : i === n ? 1 : i === n - 1 ? 1 - k : lerp(k, 1 - k, (i - 1) / (n - 2))), ku = Math.min(0.5 / nu, 0.07 / w), kv = Math.min(0.5 / nv, 0.08 / h), P = [], cu = o.uv || PAPER_M, ou = o.ou || 0, ov = o.ov || 0;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        let u = st(i, nu, ku), v = st(j, nv, kv);
        const eb = T[0] ? T[0] * jag(u * w * 1.6, sd) : 0, et = T[1] ? T[1] * jag(u * w * 1.6, sd + 3) : 0, el = T[2] ? T[2] * jag(v * h * 1.6, sd + 5) : 0, er = T[3] ? T[3] * jag(v * h * 1.6, sd + 9) : 0;
        const v1 = eb + v * (1 - eb - et), u1 = el + u * (1 - el - er), p = o.f(u1, v1); P.push(p[0], p[1], p[2]);
        const bare = Math.max(T[0] && !j ? 1 : 0, T[1] && j === nv ? 1 : 0, T[2] && !i ? 1 : 0, T[3] && i === nu ? 1 : 0) * (o.bare ?? 1);
        const g = col ? col(u1, v1, p) : [1, 1, 1]; B.u.push((u1 * w + ou) / cu, (v1 * h + ov) / cu); B.c.push(g[0], g[1], g[2]); B.x.push(sw ? sw(u1, v1) : 0, bare);
      }
      const N = new Float32Array(P.length), I = [], W = nu + 1;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; if (o.hole && o.hole((i + 0.5) / nu, (j + 0.5) / nv)) continue; if (o.flip) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }
      for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, x1 = P[b] - P[a], y1 = P[b + 1] - P[a + 1], z1 = P[b + 2] - P[a + 2], x2 = P[c] - P[a], y2 = P[c + 1] - P[a + 1], z2 = P[c + 2] - P[a + 2], nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; for (const q of [a, b, c]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; } }
      if (o.wrap) for (let j = 0; j <= nv; j++) { const a = j * W * 3, b = (j * W + nu) * 3; for (let c = 0; c < 3; c++) N[a + c] = N[b + c] = N[a + c] + N[b + c]; }
      for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; B.n.push(N[i] / l, N[i + 1] / l, N[i + 2] / l); }
      for (const q of P) B.p.push(q); for (const q of I) B.i.push(base + q);
      return this;
    }
    // the meshes, one for each surface, on a joint
    onto(j, M, o) {
      const out = {};
      for (const k in this.b) {
        const B = this.b[k], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.u, 2));
        if (M[k].isMeshStandardMaterial || M[k].vertexColors) g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3)); if (M[k].userData.u) g.setAttribute('aX', new THREE.Float32BufferAttribute(B.x, 2)); g.setIndex(B.i);
        const m = new THREE.Mesh(g, M[k]); m.castShadow = !M[k].isMeshBasicMaterial; m.receiveShadow = !M[k].isMeshBasicMaterial; if (o && o.name) m.name = o.name + '-' + k; j.add(m); out[k] = m;
      }
      this.b = {}; return out;
    }
  }
  const joint = (par, x, y, z, order) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); if (order) g.rotation.order = order; par.add(g); return g; };
  // a board with its edges eased (44 triangles), its ends broken off where asked (a, b: how ragged the lower and the upper end is)
  function board(w, h, d, a, b, seed) {
    const r = Math.min(0.03, w * 0.14, d * 0.14), hw = w / 2, hd = d / 2, ring = [[-hw + r, -hd], [hw - r, -hd], [hw, -hd + r], [hw, hd - r], [hw - r, hd], [-hw + r, hd], [-hw, hd - r], [-hw, -hd + r]];
    const p = [], ix = [], rows = [[-h / 2, a || 0, 0], [h / 2, b || 0, 1]], cut = (k, s) => jag(k * 1.37 + 0.3, (seed || 1) + s * 7) - 0.2;
    const quad = (A, B, C, D) => { const n = p.length / 3; p.push(...A, ...B, ...C, ...A, ...C, ...D); for (let i = 0; i < 6; i++) ix.push(n + i); };
    const pt = (k, s) => { const c = ring[k % 8], e = rows[s]; return [c[0], e[0] + (s ? -1 : 1) * e[1] * cut(k % 8, s), c[1]]; };
    for (let k = 0; k < 8; k++) quad(pt(k + 1, 0), pt(k, 0), pt(k, 1), pt(k + 1, 1));
    for (let s = 0; s < 2; s++) { const c = [0, rows[s][0] + (s ? -1 : 1) * rows[s][1] * 0.45, 0]; for (let k = 0; k < 8; k++) { const n = p.length / 3, A = pt(k, s), B = pt(k + 1, s); if (s) p.push(...c, ...B, ...A); else p.push(...c, ...A, ...B); ix.push(n, n + 1, n + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }
  // from a to b: the matrix that stands a shape made along y between them (roll: turned about its own length)
  function along(a, b, roll) { const A = v3.set(...a).clone(), D = new THREE.Vector3(...b).sub(A), L = D.length(), q = new THREE.Quaternion().setFromUnitVectors(YV, D.clone().normalize()); if (roll) q.multiply(q4.setFromAxisAngle(YV, roll)); return { m: new THREE.Matrix4().compose(A.addScaledVector(D, 0.5), q, new THREE.Vector3(1, 1, 1)), L }; }
  const stud = (K, a, b, o) => { o = o || {}; const q = along(a, b, o.roll), s = (o.seed = (o.seed || 0) + (SEEDN++ % 97)); const t = o.t ?? rnd(0.72, 1.05); K.geo(o.k || 'wood', board(o.w || 0.24, q.L, o.d || 0.12, o.a || 0, o.b || 0, s), { m: q.m, uv: 1.1, off: rnd(0, 1), c: o.c || ((x, y) => { const e = 1 - 0.35 * sst(q.L * 0.5 - 0.35, q.L * 0.5, Math.abs(y)) * ((y < 0 ? o.a : o.b) ? -0.6 : 0.8), g = t * e; return [g, g * 0.97, g * 0.92]; }) }); };
  // a ceiling bar: an upside-down T, painted, its flange toward `up`'s other side
  const tbar = (K, a, b, o) => { o = o || {}; const q = along(a, b, o.roll), w = o.w || 0.13, h = o.h || 0.15, c = o.c || [1, 1, 1]; K.geo('bar', board(w, q.L, 0.035), { m: q.m, uv: 1, c }); K.geo('bar', board(0.035, q.L, h), { m: q.m.clone().multiply(at(0, 0, -h / 2)), uv: 1, c: [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8] }); };
  const cable = (K, pts, r, k, seg) => { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))); K.geo(k || 'wire', new THREE.TubeGeometry(c, seg || pts.length * 4, r || 0.03, 5, false), { c: [1, 1, 1] }); };
  // a flat piece cut to an outline (counter-clockwise seen from +z), th thick
  function slab(pts, th) {
    const p = [], n = [], u = [], ix = [], tri = (A, B, C, N) => { const b = p.length / 3; for (const q of [A, B, C]) { p.push(...q); n.push(...N); u.push(q[0], q[1]); } ix.push(b, b + 1, b + 2); };
    let cx = 0, cy = 0; for (const q of pts) { cx += q[0] / pts.length; cy += q[1] / pts.length; } const h = th / 2, L = pts.length;
    for (let i = 0; i < L; i++) { const a = pts[i], b = pts[(i + 1) % L], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, N = [dy / l, -dx / l, 0]; tri([cx, cy, h], [a[0], a[1], h], [b[0], b[1], h], [0, 0, 1]); tri([cx, cy, -h], [b[0], b[1], -h], [a[0], a[1], -h], [0, 0, -1]); tri([a[0], a[1], -h], [b[0], b[1], -h], [b[0], b[1], h], N); tri([a[0], a[1], -h], [b[0], b[1], h], [a[0], a[1], h], N); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
  }
  const rect = (w, h) => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  // a rectangle with some of its sides bitten away: bite [bottom, right, top, left], how deep (0: a straight cut)
  function ragged(w, h, bite, seed, n) {
    const C = rect(w, h), out = []; n = n || 9;
    for (let s = 0; s < 4; s++) { const a = C[s], b = C[(s + 1) % 4], d = bite[s] || 0, m = d ? n : 1, l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; for (let i = 0; i < m; i++) { const k = i / m, e = d ? d * jag(k * l * 2.1, seed + s * 5) * sst(0, 0.12, Math.min(k, 1 - k) + (bite[(s + 3) % 4] && k < 0.5 ? 0.12 : 0) + (bite[(s + 1) % 4] && k > 0.5 ? 0.12 : 0)) : 0; out.push([lerp(a[0], b[0], k) + nx * e, lerp(a[1], b[1], k) + ny * e]); } }
    return out;
  }
  const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  // age on the paper: grime in clouds, water stains with their dark rims; ao: how much of the room's light gets there
  function dirt(x, y, z, ao, s) {
    const a = vn3(x * 0.9, y * 0.9, z * 0.9, 61 + (s || 0)), b = vn3(x * 2.7, y * 2.7, z * 2.7, 67), w = vn3(x * 0.55 + 9, y * 0.4, z * 0.55, 71 + (s || 0)), g = (0.95 + ((a - 0.5) * 0.3 + (b - 0.5) * 0.12) * SEE.grime) * (ao ?? 1), d = sst(0.6, 0.7, w) * SEE.stain, rim = sst(0.045, 0, Math.abs(w - 0.625)) * SEE.stain;
    return [g * (1 - d * 0.4 - rim * 0.18), g * (1 - d * 0.48 - rim * 0.22), g * (1 - d * 0.5 - rim * 0.25)];
  }
  const HIP_Y = 3.0, L1 = 1.55, L2 = 1.55, ANK = 0.16;     // the legs, under the carpet until the third form
  const RU = 2.85, RF = 3.15, LU = 2.5, LF = 2.7;           // the arms: boards on the right, rolled paper on the left
  const SH_R = [-1.8, 3.0, 0.05], SH_L = [1.74, 2.95, 0.05];   // (the right hand is at -x: it looks along +z)
  const RIB_N = 16, WAVES = 3, TILES = 4, TUBES = 6, TRAIN = 6;
  // the trunk: half its breadth, half its depth and its middle by height
  const TRUNK = [[-0.7, 1.05, 0.9, 0], [0, 0.98, 0.84, 0], [0.8, 1.06, 0.86, -0.06], [1.6, 1.34, 1.02, -0.22], [2.4, 1.72, 1.24, -0.34], [3.0, 1.82, 1.24, -0.2], [3.5, 1.42, 1.02, 0.12], [3.95, 0.6, 0.56, 0.5]];
  const trunkAt = (y) => { let i = 0; while (i < TRUNK.length - 2 && y > TRUNK[i + 1][0]) i++; const a = TRUNK[i], b = TRUNK[i + 1], k = sst(a[0], b[0], y) * 0.5 + clamp((y - a[0]) / (b[0] - a[0]), 0, 1) * 0.5; return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)]; };
  const trunk = (a, y, e) => { const q = trunkAt(y), s = Math.sin(a), c = Math.cos(a), sq = Math.pow(Math.pow(Math.abs(s), 2.6) + Math.pow(Math.abs(c), 2.6), -1 / 2.6); return [s * sq * (q[0] + e), y, c * sq * (q[1] + e) + q[2]]; }; // (rather square: it is made of walls)
  // a drop of paper on the trunk: about azimuth a0, w wide (radians), from y0 down to y1, e off it; from peel (0..1 up it) down it curls away
  function drop(K, k, o) {
    const H = o.y0 - o.y1, pv = o.peel || 0, R = o.R || 0.5, O = o.org || [0, 0, 0], sd = o.seed || 1, surf = o.surf || trunk;
    K.sheet(k, { nu: o.nu || 8, nv: o.nv || Math.max(6, Math.round(H / 0.24)), w: o.w * 1.5, h: H, seed: sd, tear: o.tear || [0.16, 0, 0.03, 0.03], ou: sd * 0.37, ov: sd * 0.21,
      f: (u, v) => {
        const a = o.a0 + (u - 0.5) * o.w, y = o.y1 + H * v, yb = Math.max(y, o.y1 + H * pv), b = surf(a, yb, o.e || 0.06), n = [Math.sin(a), 0, Math.cos(a)];
        const wr = (vn3(b[0] * 1.5 + sd, y * 1.1, b[2] * 1.5, 81) - 0.5) * 0.2 + Math.sin(y * 5.5 + a * 3 + sd) * 0.018 * (0.4 + vn2(a * 2, y, sd)); let ox = wr, oy = 0;
        if (y < yb) { const s = (yb - y), th = Math.min(s / R, 4.4), r = R * (1 - 0.09 * th); ox += r * (1 - Math.cos(th)); oy = -r * Math.sin(th); }
        return [b[0] + n[0] * ox - O[0], yb + oy - O[1], b[2] + n[2] * ox - O[2]];
      },
      col: (u, v, p) => { const edge = 0.72 + 0.28 * sst(0, 0.12, Math.min(u, 1 - u)); return dirt(p[0] + O[0], p[1] + O[1], p[2] + O[2], (o.ao ?? 1) * edge * (0.72 + 0.28 * sst(0, 0.5, v)), sd % 7); },
      sway: (u, v) => (pv ? sst(pv, 0, v) * 0.07 : 0.0) + (o.sway || 0) * (1 - v) });
  }
  // paper wound round a limb hanging along -y: one long strip, each turn lapping over the next one down
  function wound(K, k, o) {
    const T = o.turns, len = o.len, sd = o.seed || 1, n = Math.round(T * (o.seg || 15)), W = len / T * (o.lap || 1.6), lift = o.lift ?? 0.1;
    K.sheet(k, { nu: 4, nv: n, w: W, h: len * 2.2, seed: sd, tear: [0, 0, 0, 0.13], ou: sd * 0.31, ov: sd * 0.17,
      f: (u, v) => { const a = v * T * TAU + sd, y = clamp(v * len + (u - 0.5) * W, 0, len), r = o.R(y / len) * (1 + 0.1 * (vn3(Math.cos(a) * 1.5 + sd, v * T * 0.8, Math.sin(a) * 1.5, 83) - 0.5)) + lift * (u * u - 0.35) * (0.6 + 0.9 * vn2(a * 0.7, sd, 84)); return [Math.sin(a) * r * (o.sx || 1), -y, Math.cos(a) * r]; },
      col: (u, v, p) => dirt(p[0] + sd * 3, p[1], p[2], 0.42 + 0.6 * sst(0.05, 0.6, u), sd % 7) });
  }
  // a batt of the wool from inside the walls: a lumpy roll along -y
  const batt = (K, o) => K.sheet('wool', { nu: o.nu || 16, nv: o.nv || 14, w: 2, h: o.len, uv: 1.2, seed: o.seed, wrap: true, flip: true, ov: (o.seed || 1) * 0.3,
    f: (u, v) => { const a = u * TAU, r = o.r * (0.55 + 0.45 * Math.sin(clamp(v, 0.02, 0.98) * PI)) * (0.82 + 0.4 * vn3(Math.cos(a) * 1.8 + o.seed, v * o.len * 2.2, Math.sin(a) * 1.8, 85)); return [(o.x || 0) + Math.sin(a) * r * (o.sx || 1), (o.y || 0) - v * o.len, (o.z || 0) + Math.cos(a) * r * (o.sz || 1)]; },
    col: (u, v) => { const g = 0.62 + 0.5 * vn2(u * 9, v * 12, 87 + o.seed, 0); return [g, g * 0.96, g * 0.92]; } });
  // a carpet hung from a waist and running out over the floor: about azimuth a0, w wide, from radius r0 at the top (y0) to r1 at the floor, then out by run
  function hem(K, o) {
    const drop1 = Math.hypot(o.r1 - o.r0, o.y0 - o.y1), H = drop1 + o.run, O = o.org || [0, 0, 0], sd = o.seed || 1, bend = 0.45;
    K.sheet('carpet', { nu: o.nu || 9, nv: o.nv || 16, w: o.w1, h: H, uv: 1.3, seed: sd, tear: [0.1, 0.02, 0.05, 0.05], ou: sd * 0.4,
      f: (u, v) => {
        const s = (1 - v) * H, t = clamp(s / drop1, 0, 1), x = (u - 0.5), a = o.a0 + x * lerp(o.w0 / o.r0, o.w1 / o.r1, t) * (1 - 0.18 * clamp((s - drop1) / 2, 0, 1));
        let r = lerp(o.r0, o.r1, t + 0.1 * Math.sin(t * PI)), y = lerp(o.y0, o.y1, t); if (s > drop1 - bend) { const q = s - drop1 + bend; r += q > bend * 2 ? q - bend : q * q / (4 * bend); y = Math.max(y, o.y1 + 0.02) + 0.05 * sst(0, 0.5, q); }
        const f = Math.sin(x * o.w1 * 3.4 + sd) * 0.5 + Math.sin(x * o.w1 * 7.1 + sd * 2.3) * 0.25, fr = f * 0.17 * sst(0.05, 0.6, t) * (s > drop1 ? 0.4 : 1), wv = s > drop1 ? 0.07 * (vn2(x * o.w1 * 2 + sd, s * 2.2, 91) + 0.2) : 0;
        r += fr + (vn2(x * 3 + sd, s * 1.3, 93) - 0.5) * 0.14; return [Math.sin(a) * r - O[0], y + wv - O[1], Math.cos(a) * r - O[2]];
      },
      col: (u, v, p) => { const s = (1 - v), f = Math.sin((u - 0.5) * o.w1 * 3.4 + sd) * 0.5 + 0.5, k = (0.5 + 0.5 * f) * (0.72 + 0.28 * s); return dirt(p[0] + O[0] + 5, (p[1] + O[1]) * 0.5, p[2] + O[2], 0.6 + 0.5 * k, 3); },
      sway: (u, v) => 0.03 * (1 - v) * sst(0, 0.35, v) });
  }

  // ================================================================ the body: joints, and what is on each
  function buildBody(root) {
    SEEDN = 7331;
    const M = makeMats(), J = { M }, F = -HIP_Y;
    let K = new Kit();
    J.sig = joint(root); J.sig2 = joint(root); J.sig3 = joint(root);
    J.body = joint(root, 0, HIP_Y, 0);
    // ---- the hips: a crossing of studs, wool packed between
    stud(K, [-1.05, 0, 0.1], [1.05, 0.05, 0.1], { w: 0.3, d: 0.16, a: 0.2, b: 0.2 }); stud(K, [-0.95, 0.3, -0.25], [0.95, 0.2, -0.25], { w: 0.28, d: 0.14 }); stud(K, [-0.8, -0.25, 0.3], [0.75, -0.2, 0.25], { w: 0.22 });
    K.sheet('wool', { nu: 24, nv: 9, w: 2, h: 1, uv: 1.2, seed: 4, wrap: true, f: (u, v) => { const a = u * TAU, r = Math.sin(clamp(v, 0.03, 0.97) * PI) * (0.9 + 0.3 * vn3(Math.cos(a) * 2, v * 3, Math.sin(a) * 2, 95)); return [Math.sin(a) * r * 0.95, -0.45 + v * 0.95, Math.cos(a) * r * 0.62]; }, col: (u, v) => { const g = 0.55 + 0.4 * vn2(u * 8, v * 5, 96); return [g, g, g]; } });
    K.onto(J.body, M, { name: 'hips' });
    // ---- the legs
    J.legs = [-1, 1].map((s) => {
      const hip = joint(J.body, s * 0.72, -0.05, 0, 'ZXY'), kn = joint(hip, 0, -L1, 0), ank = joint(kn, 0, -L2, 0);
      stud(K, [-0.17, 0.15, 0], [-0.13, -L1 - 0.2, 0], { a: 0.12, b: 0.1 }); stud(K, [0.17, 0.05, 0.02], [0.13, -L1 - 0.05, 0.02], { a: 0.2 }); stud(K, [-0.24, -0.55, 0.09], [0.24, -0.75, 0.09], { w: 0.16, d: 0.08 }); batt(K, { r: 0.3, len: 1.35, y: -0.1, z: -0.06, seed: 11 + s, sz: 0.85 });
      K.onto(hip, M, { name: 'thigh' });
      stud(K, [-0.15, 0.3, 0.05], [-0.1, -L2, 0], { b: 0.35 }); stud(K, [0.15, 0.1, 0.05], [0.1, -L2, 0], { b: 0.25 }); stud(K, [-0.22, -0.35, 0.12], [0.22, -0.3, 0.12], { w: 0.15, d: 0.07 }); batt(K, { r: 0.23, len: 1.1, y: -0.2, z: -0.05, seed: 21 + s });
      K.onto(kn, M, { name: 'shin' });
      for (let i = 0; i < 4; i++) stud(K, [(i - 1.5) * 0.19, -ANK + 0.09, -0.35 - rnd(0, 0.15)], [(i - 1.5) * 0.25, -ANK + 0.06, 0.65 + rnd(0, 0.35)], { w: 0.17, d: 0.12, a: 0.15, b: 0.3, roll: PI / 2 });
      stud(K, [-0.4, -ANK + 0.2, 0.1], [0.4, -ANK + 0.2, 0.05], { w: 0.12, d: 0.2 });
      K.onto(ank, M, { name: 'foot' });
      return { s, hip, knee: kn, ank };
    });
    // ---- the carpet it wears: a closed cloth, and panels over it, each on its own hinge; the skirting boards torn off with it
    J.skirt = joint(J.body);
    K.sheet('carpet', { nu: 60, nv: 11, w: 9, h: 3.2, uv: 1.3, seed: 9, wrap: true, tear: [0.02, 0.05, 0, 0],
      f: (u, v) => { const a = u * TAU, t = 1 - v, r = lerp(0.95, 1.62, Math.pow(t, 1.3)) * (1 + (0.09 * Math.sin(a * 7 + 1 + t) + 0.055 * Math.sin(a * 13 - t * 2)) * (0.3 + t)) + 0.12 * (vn2(a * 1.6, t * 2.4, 90) - 0.5); return [Math.sin(a) * r * 1.08, lerp(0.42, F + 0.02, t), Math.cos(a) * r - 0.1 * t]; },
      hole: (u, v) => { const a = u * TAU, w = 0.2 + 0.36 * (1 - v) + 0.12 * vn2(v * 7, 1, 92); return v < 0.86 && Math.abs(a - 0.62) < w; },
      col: (u, v, p) => { const a = u * TAU, f = 0.5 + 0.5 * Math.sin(a * 7 + 1 + 1 - v), k = 0.3 + 0.5 * f; return dirt(p[0] + 5, p[1], p[2], k * (0.75 + 0.25 * v), 3); } });
    K.onto(J.skirt, M, { name: 'cloth' });
    const PAN = [[1.35, 1.5, 0.9, 1.2, 0.1], [2.05, 1.6, 0.8, 1.35, 0], [2.8, 1.4, 1.7, 1.5, 0.05], [-2.7, 1.6, 1.2, 1.45, 0], [-1.95, 1.3, 0.7, 1.2, 0.3], [-1.2, 1.7, 1.1, 1.3, 0], [-0.42, 1.3, 0.55, 0.9, 0.5]];
    J.pans = PAN.map(([a, w1, run, w0, lift], i) => { const r0 = 1.12, org = [Math.sin(a) * r0, 0.4, Math.cos(a) * r0], j = joint(J.skirt, ...org); hem(K, { a0: a, r0, r1: 1.72 + (i * 5 % 3) * 0.14, y0: 0.42 + (i % 2) * 0.08, y1: F + lift, w0, w1: w1 * 1.2, run: lift ? run * 0.5 : run, org, seed: 31 + i * 3 }); j.userData.a = a; K.onto(j, M, { name: 'pan' }); return j; });
    // (lengths of skirting still nailed to it, hanging by one end)
    for (const [a, y, l, tl] of [[1.62, -0.55, 2.0, 1.32], [-0.98, -0.35, 1.7, -1.2], [2.5, -0.1, 1.7, 0.35], [-2.35, 0.1, 1.9, -0.18]]) { const r = 1.42 + (y < -0.2 ? 0.1 : 0), m = at(Math.sin(a) * r, y, Math.cos(a) * r, y < -0.2 ? -0.16 : 0, a, tl); K.geo('white', board(l, 0.32, 0.05, 0, 0, 3), { m, c: (x, yy) => { const g = 0.6 + 0.2 * sst(-0.17, 0.1, yy) - 0.14 * vn2(x * 3 + a, yy * 4, 94); return [g, g * 0.95, g * 0.84]; } }); K.geo('white', board(l, 0.045, 0.08, 0, 0, 3), { m: m.clone().multiply(at(0, 0.14, 0.01)), c: [0.66, 0.62, 0.52] }); }
    K.onto(J.skirt, M, { name: 'belt' });

    // ---- the trunk: ceiling bars bent into ribs, wool in them, the light in the hollow of the chest
    J.spine = joint(J.body, 0, 0.15, 0, 'YXZ');
    const HOOP = [0.45, 1.05, 1.65, 2.25, 2.85, 3.4], front = (y) => (y > 0.7 && y < 2.75 ? 0.68 : 0.12);
    HOOP.forEach((y, hi) => { const f = front(y), n = 11, P = []; for (let i = 0; i <= n; i++) { const a = f + (TAU - 2 * f) * i / n; P.push(trunk(a, y + (vn2(i * 0.7, hi, 97) - 0.5) * 0.16, -0.07)); } for (let i = 0; i < n; i++) { if (hi === 3 && i === 2) continue; const e = 0.1, a = P[i], b = P[i + 1]; tbar(K, mix3(a, b, -e), mix3(a, b, 1 + e), { roll: 0, w: 0.12, h: 0.13, c: [0.95, 0.95, 0.95] }); } });
    for (const a of [0.72, 1.35, 1.95, 2.55, 3.14, 3.73, 4.33, 4.93, 5.56]) for (let i = 0; i < 4; i++) { const y0 = 0.2 + i * 0.82, y1 = y0 + 0.9; tbar(K, trunk(a, y0, -0.12), trunk(a + 0.02, Math.min(y1, 3.6), -0.12), { w: 0.1, h: 0.1, c: [0.85, 0.85, 0.85] }); }
    stud(K, [-0.2, -0.3, -0.62], [-0.22, 3.5, -0.75], { w: 0.28, d: 0.16, b: 0.4 }); stud(K, [0.2, -0.3, -0.62], [0.22, 3.75, -0.72], { w: 0.28, d: 0.16, b: 0.5 });
    stud(K, [-1.85, 3.05, 0.05], [1.8, 3.1, 0.05], { w: 0.34, d: 0.18, a: 0.3, b: 0.3 }); stud(K, [-1.5, 2.75, -0.45], [1.6, 2.85, -0.45], { w: 0.26, d: 0.14, a: 0.2, b: 0.4 });
    K.sheet('wool', { nu: 52, nv: 22, w: 7, h: 4, uv: 1.2, seed: 6, wrap: true,
      f: (u, v) => {
        const a = u * TAU, y = -0.1 + v * 3.75, c = Math.min(a, TAU - a), hol = sst(0.95, 0.62, c) * sst(0.55, 0.85, y) * sst(2.95, 2.6, y), q = trunk(a, y, -0.24 - 0.1 * vn3(Math.cos(a) * 2, y * 1.4, Math.sin(a) * 2, 99) + 0.1 * Math.abs(Math.sin(a * 5)) * Math.abs(Math.sin(y * 5.2))), k = sst(0, 0.05, v) * sst(1, 0.93, v);
        return [q[0] * (0.35 + 0.65 * k) * (1 - hol * 0.12), q[1], lerp(q[2], q[2] < 0 ? q[2] : 0.12, hol) * (0.4 + 0.6 * k)];
      },
      col: (u, v) => { const a = u * TAU, y = v * 3.75, q = Math.abs(Math.sin(a * 5)) * Math.abs(Math.sin(y * 5.2)), g = (0.42 + 0.5 * q) * (0.8 + 0.4 * vn2(u * 22, v * 14, 101)); return [g, g * 0.95, g * 0.9]; } });
    cable(K, [[-0.5, 2.7, 0.3], [-0.3, 2.95, 0.7], [-0.25, 2.6, 0.95]], 0.035); cable(K, [[0.55, 2.8, 0.2], [0.45, 3.05, 0.6], [0.3, 2.62, 0.95]], 0.035); cable(K, [[0.2, 0.7, 0.5], [0.35, 0.3, 0.95], [0.75, 0.15, 0.95], [0.95, -0.4, 1.0]], 0.03, 'wire', 14);
    K.onto(J.spine, M, { name: 'ribs' });
    // the light: a steel tray, two tubes, the frosted panel over them with a corner broken away
    J.lampJ = joint(J.spine, 0, 1.5, 0.86); J.lampJ.rotation.x = -0.1;
    for (const [x, y, w, h] of [[0, 1.02, 1.36, 0.12], [0, -1.02, 1.36, 0.12], [-0.64, 0, 0.12, 2.0], [0.64, 0, 0.12, 2.0]]) K.geo('white', board(w, h, 0.34, 0, 0, 1), { m: at(x, y, -0.02), c: [0.9, 0.88, 0.8] });
    K.geo('white', slab(rect(1.24, 2.0), 0.03), { m: at(0, 0, -0.17), c: [1.1, 1.08, 1.0] });
    // (shot out: the tubes' sooted ends are what is left in it, one of them longer than the rest)
    const cyl = (r, h, s) => new THREE.CylinderGeometry(r, r, h, s || 10, 1);
    for (const [x, y, h] of [[-0.29, 0.8, 0.24], [0.29, 0.62, 0.6], [-0.29, -0.74, 0.36], [0.29, -0.82, 0.2]]) { K.geo('white', cyl(0.07, h, 8), { m: at(x, y, -0.03), c: [0.5, 0.49, 0.45] }); K.geo('white', cyl(0.071, 0.05, 8), { m: at(x, y - Math.sign(y) * h * 0.5, -0.03), c: [0.05, 0.045, 0.04] }); }
    K.onto(J.lampJ, M, { name: 'tray' });
    K.geo('tube', cyl(0.075, 1.84), { m: at(-0.29, 0, -0.03) }); K.geo('tube', cyl(0.075, 1.84), { m: at(0.29, 0, -0.03) });
    J.tubesIn = K.onto(joint(J.lampJ), M, { name: 'tubes' }).tube;
    J.pane = joint(J.lampJ, 0, 0, 0.12);
    K.geo('lamp', slab([[-0.58, -0.96], [0.02, -0.96], [0.1, -0.7], [0.3, -0.52], [0.36, -0.3], [0.58, -0.22], [0.58, 0.96], [-0.58, 0.96]], 0.03));
    K.onto(J.pane, M, { name: 'pane' });
    const q0 = new THREE.PlaneGeometry(1, 1);
    J.halo = new THREE.Mesh(q0, M.halo); J.halo.position.set(0, 0, 0.45); J.halo.scale.set(4.2, 5.2, 1); J.halo.renderOrder = 5; J.lampJ.add(J.halo);

    // ---- the skin of the trunk: older paper beneath (skin), drops of the hall's own over it, each of the loose ones on a hinge (flaps)
    J.skin = joint(J.spine);
    for (let i = 0; i < 7; i++) drop(K, 'under', { a0: 1.02 + i * 0.7, w: 0.86, y0: 3.7, y1: -0.5 - (i % 3) * 0.12, e: 0.03, seed: 41 + i, tear: [0.12, 0.03, 0.05, 0.05], ao: 0.8, nu: 7 });
    K.onto(J.skin, M, { name: 'under' });
    J.skin2 = joint(J.spine);
    for (const [a0, w, y0, y1, peel, R] of [[1.42, 0.72, 3.72, 0.2, 0.2, 0.42], [2.12, 0.78, 3.78, -0.75, 0, 0], [2.8, 0.74, 3.8, 0.75, 0.3, 0.5], [3.5, 0.78, 3.8, -0.8, 0.12, 0.36], [4.2, 0.74, 3.76, -0.1, 0.22, 0.45], [4.86, 0.7, 3.72, 0.95, 0.35, 0.4]]) drop(K, 'paper', { a0, w, y0, y1, peel, R: R || 0.5, e: 0.13, seed: Math.round(a0 * 31), nu: 8 });
    // over the shoulders and across the belly under the light, more of it
    drop(K, 'paper', { a0: 0.02, w: 1.45, y0: 0.72, y1: -0.85, e: 0.08, seed: 77, nu: 13, tear: [0.2, 0.16, 0.06, 0.06] });
    K.onto(J.skin2, M, { name: 'drops' });
    J.flaps = [[0.86, 0.62, 3.62, 0.35, 0.42, 0.55, 0.2], [-0.88, 0.6, 3.6, 0.9, 0.5, 0.42, 0.2], [1.75, 0.6, 3.3, -0.9, 0.2, 0.5, 0.3], [-1.7, 0.62, 3.35, -0.6, 0.25, 0.5, 0.3], [2.5, 0.66, 3.55, -1.3, 0.15, 0.6, 0.3], [-2.45, 0.64, 3.5, -1.15, 0.2, 0.55, 0.3], [0.5, 0.42, 0.9, -1.5, 0.1, 0.4, 0.22], [-0.42, 0.4, 0.86, -1.25, 0.12, 0.35, 0.22]].map(([a0, w, y0, y1, peel, R, e], i) => {
      const org = trunk(a0, y0, e), j = joint(J.spine, ...org); drop(K, 'paper', { a0, w, y0, y1, peel, R, e, seed: 87 + i * 5, org, sway: 0.05 }); j.userData.a = a0; K.onto(j, M, { name: 'flap' }); return j;
    });

    // ---- the head: paper hung over nothing, a skull's shape pressed into it; the lower half of the sheet hangs on its own (the mouth is the tear)
    J.neck = joint(J.spine, 0, 3.05, 0.72);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; cable(K, [[Math.cos(a) * 0.42, -0.25, Math.sin(a) * 0.26 - 0.3], [Math.cos(a + 0.4) * 0.28, 0.2, Math.sin(a + 0.4) * 0.2], [Math.cos(a + 0.8) * 0.2, 0.5, Math.sin(a + 0.8) * 0.16 + 0.42]], 0.045 + (i % 3) * 0.018, i % 3 === 0 ? 'white' : 'wire', 9); }
    stud(K, [0, -0.4, -0.35], [0.05, 0.65, 0.42], { w: 0.22, d: 0.16, b: 0.2 }); batt(K, { r: 0.42, len: 1.1, y: 0.62, z: 0.1, seed: 33 });
    K.onto(J.neck, M, { name: 'neck' });
    J.head = joint(J.neck, 0, 0.62, 0.72, 'YXZ');
    const g2 = (x, y, x0, y0, sx, sy) => Math.exp(-((x - x0) * (x - x0)) / (sx * sx) - ((y - y0) * (y - y0)) / (sy * sy));
    // (what the paper lies over, by the arc x round it from the middle of the face and the height y; the relief is only on the front of it)
    const HX = 0.8, HZ = 0.8, prof = (y) => (y > 0.3 ? Math.pow(Math.max(0, 1 - Math.pow((y - 0.3) / 1.22, 2.3)), 0.5) : 1 - 0.12 * sst(-0.1, -0.75, y) + 0.2 * sst(-1.1, -2.3, y));
    const relief = (x, y) => { const ax = Math.abs(x); return 0.11 * g2(x, y, 0, 0.0, 0.1, 0.2) + 0.06 * g2(ax, y, 0.2, 0.5, 0.36, 0.12) - 0.31 * g2(ax, y, 0.33, 0.17, 0.19, 0.2) + 0.08 * g2(ax, y, 0.52, -0.14, 0.15, 0.13) - 0.2 * g2(ax, y, 0.52, -0.6, 0.18, 0.34) - 0.1 * g2(x, y, 0, -0.75, 0.3, 0.3) + 0.022 * Math.sin(ax * 15 + y * 10) * sst(0.25, 0.6, Math.hypot(x, y + 0.55)) * sst(1.2, 0.6, Math.hypot(x, y + 0.55)) + (vn2(x * 2.4 + 7, y * 1.6, 103) - 0.5) * 0.09; };
    const headP = (x, y, e) => { const a = x / 0.8, q = prof(y), d = (e || 0) + relief(x, y) * sst(1.05, 0.6, Math.abs(x)) * Math.min(1, q * 1.6), fold = sst(-0.75, -1.6, y); return [Math.sin(a) * (HX * q + d + fold * 0.07 * Math.sin(a * 8 + 1)), y, Math.cos(a) * (HZ * q + d + fold * 0.07 * Math.sin(a * 8 + 1)) - 0.1 * sst(0.5, 1.5, y) - 0.12 * fold]; };
    const stain = (x, y) => { const ax = Math.abs(x), q = x < 0 ? 0 : 1, e = g2(ax, y, 0.33, 0.16, 0.19 + q * 0.03, 0.2), run = (x0, w, y0) => sst(w, 0, Math.abs(ax - x0 - 0.02 * Math.sin(y * 7 + q * 2))) * sst(y0, y0 + 0.9, y); return Math.min(1, sst(0.22, 0.62, e) * 1.15 + (y < 0.2 ? Math.max(run(0.3 + q * 0.05, 0.13, -2.0 + q * 0.6), run(0.45, 0.1, -1.1 - q * 0.9), run(0.19 - q * 0.03, 0.08, -0.8 - q * 0.5)) * 0.85 : 0)); };
    const wet = (c, k) => [c[0] * (1 - 0.93 * k), c[1] * (1 - 0.95 * k), c[2] * (1 - 0.96 * k)];
    const lipU = (x) => { const k = 1 - Math.pow(x / 0.44, 2); return k > 0 ? -0.66 + 0.2 * Math.pow(k, 0.7) - 0.07 * jag(x * 3 + 4, 5) : -0.66 - 0.75 * sst(0.44, 0.6, Math.abs(x)) - 0.08 * jag(x * 3, 9); }, lipL = (x) => -0.62 - 0.36 * Math.pow(Math.max(0, 1 - Math.pow(x / 0.46, 2)), 0.6) + 0.06 * jag(x * 3 + 9, 7);
    const damp = (x, y) => sst(0.34, 0.02, Math.abs(Math.hypot(x / 0.46, (y + 0.72) / 0.3) - 1) * 0.55) * 0.85;
    K.sheet('paper', { nu: 56, nv: 30, w: 2.7, h: 2.0, seed: 111, tear: [0.015, 0, 0, 0], ou: 0.32,
      f: (u, v) => { const x = (u - 0.5) * 2.7; return headP(x, lerp(lipU(x), 1.515, v), 0.03); },
      col: (u, v, p) => { const x = (u - 0.5) * 2.7, c = dirt(x + 40, p[1], 0, 1.05 - 0.3 * sst(0.7, 1.3, Math.abs(x)), 2); return wet(c, Math.max(stain(x, p[1]) * 0.92, damp(x, p[1]))); } });
    // the paler square where a picture hung, over the eyes; its nail
    K.sheet('paper', { nu: 36, nv: 28, w: 1.24, h: 1.02, seed: 113, bare: 0, ou: 0.18, ov: 0.4,
      f: (u, v) => { const x = (u - 0.5) * 1.24 + 0.03, y = -0.16 + v * 1.02 + x * 0.06; return headP(x, y, 0.048); },
      col: (u, v, p) => { const x = (u - 0.5) * 1.24 + 0.03, e = 0.6 + 0.4 * sst(0, 0.04, Math.min(u, 1 - u, v, 1 - v)), c = [1.32 * e, 1.42 * e, 2.1 * e]; return wet(c, stain(x, p[1])); } });
    { const q = headP(0.04, 1.04, 0.1); K.geo('white', new THREE.CylinderGeometry(0.032, 0.022, 0.18, 7), { m: at(q[0], q[1], q[2], PI / 2 - 0.5), c: [0.3, 0.27, 0.23] }); }
    // the back of it, falling on the shoulders
    K.sheet('paper', { nu: 34, nv: 20, w: 4, h: 3.0, seed: 115, tear: [0.2, 0, 0, 0], ou: 0.9,
      f: (u, v) => { const x = 1.2 + u * (0.8 * TAU - 2.4), y = lerp(-1.6, 1.515, v), a = x / 0.8, fl = sst(-0.2, -1.6, y), q = prof(y) * (1 + 0.42 * fl) * (1 + (0.03 + 0.1 * fl) * Math.sin(a * 6 + 1) + 0.04 * fl * Math.sin(a * 11)); return [Math.sin(a) * q * HX, y, Math.cos(a) * q * HZ - 0.1 * sst(0.5, 1.5, y) - 0.2 * fl]; },
      col: (u, v, p) => { const a = 1.5 + u * (TAU - 3), fl = sst(-0.2, -1.6, p[1]); return dirt(p[0] + 41, p[1], p[2], (0.8 + 0.2 * Math.sin(a * 6 + 1) * fl) * (0.7 + 0.3 * sst(-1.5, 0, p[1])), 2); }, sway: (u, v) => 0.05 * sst(0.4, 0, v) });
    // the dark inside
    K.geo('dark', new THREE.SphereGeometry(1, 18, 14), { m: at(0, -0.45, -0.08, 0, 0, 0, 0.7, 1.35, 0.62) });
    K.onto(J.head, M, { name: 'head' });
    J.eyes = [-1, 1].map((s) => { const p = headP(s * 0.33, 0.19, 0.1), m = new THREE.Mesh(q0, M.eye); m.position.set(...p); m.rotation.y = s * 0.35; m.scale.set(0.36, 0.3, 1); m.renderOrder = 6; J.head.add(m); return m; });
    J.jaw = joint(J.head, 0, -0.55, 0);
    K.sheet('paper', { nu: 44, nv: 18, w: 2.5, h: 1.05, seed: 123, tear: [0.3, 0.0, 0, 0], ou: 0.4,
      f: (u, v) => { const x = (u - 0.5) * 2.5, y = lerp(-1.55 - 0.25 * Math.abs(x) + 0.12 * Math.sin(x * 5 + 1), lipL(x), v), p = headP(x, y, -0.03 - 0.05 * sst(0.9, 1.0, v) - 0.16 * sst(-1.0, -1.6, y)); return [p[0], y + 0.55, p[2]]; },
      col: (u, v, p) => { const x = (u - 0.5) * 2.5, y = p[1] - 0.55, c = dirt(x + 40, y, 0, (0.98 - 0.3 * sst(0.7, 1.25, Math.abs(x))) * (0.8 + 0.2 * Math.sin(x * 10 + 1)), 2); return wet(c, Math.max(stain(x, y) * 0.8, damp(x, y))); }, sway: (u, v) => 0.05 * sst(0.55, 0, v) });
    K.onto(J.jaw, M, { name: 'jaw' });

    // ---- the piece of ceiling it still stands under: a bent grid of bars, some of its boards left, two dead lights in it
    J.mantle = joint(J.spine, 0, 2.75, -0.85);
    const CW = 0.98, curve = new THREE.CatmullRomCurve3([[0, -1.3, -0.3], [0, -0.1, -0.78], [0, 1.2, -0.72], [0, 2.25, 0.1], [0, 2.75, 1.35], [0, 2.6, 2.75]].map((q) => new THREE.Vector3(...q))), NR = 6, NC = 5;
    const node = (c, r) => { const q = curve.getPoint(clamp(r / NR, 0, 1)), x = (c - NC / 2) * CW, ed = Math.abs(x) / (NC / 2 * CW), s = vn2(c * 1.7, r * 1.3, 131) - 0.5; return new THREE.Vector3(x * (1 - 0.06 * r / NR) + s * 0.1, q.y - 0.42 * ed * ed + s * 0.22, q.z + 0.5 * ed * ed * (r < 3 ? 1 : 0.2) + s * 0.1); };
    const CELL = ['.TTb.', 'TTTT.', 'TLTTb', 'TTTTT', 'bTTLT', '.TbT.'];   // (from its foot at the back up and over to the front edge)
    const GN = []; for (let r = 0; r <= NR; r++) { GN.push([]); for (let c = 0; c <= NC; c++) GN[r].push(node(c, r)); }
    const has = (c, r) => r >= 0 && r < NR && c >= 0 && c < NC && CELL[r][c] !== '.';
    const A3 = (v) => [v.x, v.y, v.z];
    for (let r = 0; r <= NR; r++) for (let c = 0; c <= NC; c++) {
      if (c < NC && (has(c, r) || has(c, r - 1))) tbar(K, A3(GN[r][c]), A3(GN[r][c + 1]), { w: 0.11, h: 0.12, c: [0.95, 0.95, 0.95] });
      if (r < NR && (has(c, r) || has(c - 1, r))) tbar(K, A3(GN[r][c]), A3(GN[r + 1][c]), { w: 0.13, h: 0.15, roll: PI / 2 });
    }
    // (bars torn off past its edge, bent; the wires it hung by)
    for (const [r, c, d] of [[6, 2, [0.1, -0.35, 0.7]], [6, 4, [0.3, 0.12, 0.55]], [4, 5, [0.75, -0.3, 0.1]], [3, 0, [-0.7, -0.45, 0.1]], [1, 0, [-0.55, -0.5, -0.2]], [2, 5, [0.6, 0.35, -0.2]]]) { const a = A3(GN[r][c]); tbar(K, a, [a[0] + d[0], a[1] + d[1], a[2] + d[2]], { w: 0.11, h: 0.12 }); }
    for (const [r, c, x, z] of [[4, 1, -0.2, -0.3], [3, 3, 0.25, -0.4], [2, 4, 0.5, -0.5], [5, 3, 0.1, 0.35]]) { const a = A3(GN[r][c]); cable(K, [a, [a[0] + x * 0.4, a[1] + 0.55, a[2] + z * 0.3], [a[0] + x, a[1] + 0.95 + rnd(0, 0.5), a[2] + z], [a[0] + x * 1.8, a[1] + 0.75, a[2] + z * 1.5]], 0.018, 'wire', 9); }
    const cellM = (c, r) => { const a = GN[r][c], b = GN[r][c + 1], d = GN[r + 1][c], e = GN[r + 1][c + 1], o = a.clone().add(b).add(d).add(e).multiplyScalar(0.25), x = b.clone().sub(a).add(e).sub(d).normalize(), y = d.clone().sub(a).add(e).sub(b), h = y.length() / 2; y.normalize(); const z = x.clone().cross(y).normalize(); y.copy(z).cross(x); return { m: new THREE.Matrix4().makeBasis(x, y, z).setPosition(o), h, w: (a.distanceTo(b) + d.distanceTo(e)) / 2, z }; };
    J.lights2 = [];
    for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) {
      const t = CELL[r][c]; if (t === '.') continue; const q = cellM(c, r), s = r * 7 + c * 3 + 5, tilt = at((h2(r, c, 5) - 0.5) * 0.12, (h2(r, c, 6) - 0.5) * 0.12, 0), g = 0.86 + h2(r, c, 9) * 0.22;
      if (t === 'L') {
        const j = joint(J.mantle); j.matrixAutoUpdate = true; q.m.decompose(j.position, j.quaternion, j.scale);
        K.geo('white', board(q.w * 0.98, q.h * 0.98, 0.16, 0, 0, 1), { m: at(0, 0, -0.06), c: [0.62, 0.6, 0.54] }); K.onto(j, M, { name: 'tray2' });
        K.geo('lamp2', slab(rect(q.w * 0.8, q.h * 0.82), 0.02), { m: at(0, 0, 0.035) }); K.onto(j, M, { name: 'pane2' }); J.lights2.push(j); continue;
      }
      const w = q.w * 0.95, h = q.h * 0.95, pts = t === 'b' ? ragged(w, h, [0, c % 2 ? 0.55 : 0, 0.5, c % 2 ? 0 : 0.6], s, 8) : rect(w, h), sl = slab(pts, 0.055), U = sl.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) / w + 0.5, U.getY(i) / h + 0.5);
      K.geo('tile', sl, { m: q.m.clone().multiply(tilt), c: (x, y, z) => { const e = 0.8 + 0.2 * sst(0, 0.12, Math.min(w / 2 - Math.abs(x), h / 2 - Math.abs(y))), k = g * e * (z < 0 ? 0.62 : 1), d = vn2(x * 1.6 + s, y * 1.6 + s, 135) * 0.75 + (h2(r, c, 12) - 0.5) * 0.5, w1 = sst(0.52, 0.62, d), rm = sst(0.05, 0, Math.abs(d - 0.54)); return [k * (1 - w1 * 0.3 - rm * 0.2), k * (0.98 - w1 * 0.4 - rm * 0.3), k * (0.94 - w1 * 0.55 - rm * 0.4)]; } });
    }
    K.onto(J.mantle, M, { name: 'grid' });
    J.dang = [[5, 1, 0.95], [4, 5, 1.25], [2, 0, 0.8]].map(([r, c, l], i) => { const a = GN[r][c], j = joint(J.mantle, a.x, a.y, a.z); cable(K, [[0, 0, 0], [0.05, -l * 0.5, 0.03], [0, -l, 0]], 0.018, 'wire', 6); K.geo('tile', slab(ragged(0.62, 0.5, [0.25, 0, 0.12, 0.2], 141 + i, 6), 0.055), { m: at(0.02, -l - 0.2, 0, 0.2, 0.4 + i, 0.3), uv: 0.9 }); K.onto(j, M, { name: 'dang' }); return j; });

    // ---- the right arm: boards, wool and bars; on its shoulder a piece of the wall they stood in
    const arm = (p) => { const sh = joint(J.spine, p[0], p[1], p[2]); return { sh }; };
    const R = (J.armR = arm(SH_R)); R.el = joint(R.sh, 0, -RU, 0); R.hand = joint(R.el, 0, -RF, 0);
    stud(K, [-0.2, 0.4, 0.06], [-0.12, -RU - 0.25, 0.02], { b: 0.4, a: 0.2, w: 0.28 }); stud(K, [0.2, 0.25, -0.02], [0.13, -RU + 0.05, 0.02], { b: 0.2, w: 0.26 }); stud(K, [0.02, 0.1, -0.24], [0, -RU + 0.3, -0.2], { a: 0.2, b: 0.35, w: 0.22, roll: PI / 2 }); batt(K, { r: 0.36, len: 2.3, y: 0.05, z: -0.05, seed: 43 });
    stud(K, [-0.34, -0.7, 0.13], [0.3, -0.95, 0.13], { w: 0.18, d: 0.08 }); stud(K, [-0.3, -1.85, 0.12], [0.33, -1.7, 0.12], { w: 0.18, d: 0.08 }); cable(K, [[0.15, 0, 0.2], [0.33, -0.8, 0.22], [0.2, -1.6, 0.25], [0.3, -2.5, 0.2], [0.1, -3.1, 0.15]], 0.03, 'wire', 14);
    const cuff = (y, l, r, s) => K.sheet('paper', { nu: 18, nv: 7, w: r * 5, h: l, seed: s, tear: [0.28, 0.24, 0, 0], ov: s, f: (u, v) => { const a = u * 5.4 + s, q = r * (1 + 0.12 * Math.sin(a * 3 + s) + 0.12 * (0.5 - v)); return [Math.sin(a) * q, y - l + v * l, Math.cos(a) * q * 0.92]; }, col: (u, v, p) => dirt(p[0] + s, p[1], p[2], 0.82 + 0.14 * Math.sin(u * 16), 1) });
    cuff(-0.35, 0.9, 0.42, 151); cuff(-1.7, 0.75, 0.4, 152);
    K.onto(R.sh, M, { name: 'armRu' });
    stud(K, [-0.16, 0.75, 0.05], [-0.13, -RF, 0.04], { b: 0.5, w: 0.27 }); stud(K, [0.17, 0.45, 0.02], [0.14, -RF + 0.1, 0.04], { b: 0.35, w: 0.25 }); tbar(K, [0, 0.35, -0.2], [0, -RF + 0.25, -0.16], { w: 0.16, h: 0.16 }); batt(K, { r: 0.28, len: 2.2, y: -0.15, z: -0.03, seed: 47 });
    stud(K, [-0.3, 0.05, 0.13], [0.32, -0.12, 0.13], { w: 0.2, d: 0.09 }); stud(K, [-0.27, -1.3, 0.12], [0.29, -1.45, 0.12], { w: 0.17, d: 0.08 }); stud(K, [-0.27, -2.35, 0.12], [0.27, -2.3, 0.12], { w: 0.17, d: 0.08 }); cable(K, [[0.1, 0.3, 0.15], [0.3, -0.5, 0.2], [-0.25, -1.1, 0.22], [0.25, -1.9, 0.2], [0.1, -2.7, 0.16]], 0.03, 'wire', 14);
    cuff(-0.7, 0.7, 0.36, 153);
    K.onto(R.el, M, { name: 'armRf' });
    // the hand: the ends of the boards for fingers
    for (let i = 0; i < 3; i++) stud(K, [-0.3 + i * 0.06, -0.1 - i * 0.2, 0.05], [0.33 - i * 0.04, -0.04 - i * 0.22, 0.05], { w: 0.2, d: 0.14 });
    K.onto(R.hand, M, { name: 'palm' });
    R.fing = [0, 1, 2, 3].map((i) => { const j = joint(R.hand, -0.3 + i * 0.2, -0.45, 0.04), l1 = [0.72, 0.85, 0.82, 0.66][i], sp = (i - 1.5) * 0.1; stud(K, [0, 0.12, 0], [sp, -l1, 0.05], { w: 0.17, d: 0.12 }); K.onto(j, M, { name: 'finger' }); const k = joint(j, sp, -l1, 0.05); stud(K, [0, 0.08, 0.02], [sp * 0.8, -l1 * 0.95, -0.04], { w: 0.15, d: 0.1, b: 0.4 }); K.onto(k, M, { name: 'tip' }); j.userData.k = k; return j; });
    { const j = (R.thumb = joint(R.hand, 0.32, -0.12, 0.1)); stud(K, [0, 0.1, 0], [0.16, -0.62, 0.14], { w: 0.17, d: 0.12 }); K.onto(j, M, { name: 'thumb' }); const k = joint(j, 0.16, -0.62, 0.14); stud(K, [0, 0.06, 0], [0, -0.55, 0.02], { w: 0.14, d: 0.1, b: 0.35 }); K.onto(k, M, { name: 'thumb2' }); j.userData.k = k; }
    J.pad = joint(J.spine, SH_R[0] - 0.3, SH_R[1] + 0.15, 0.42, 'YXZ'); J.pad.rotation.set(0.1, -0.85, 0.34);
    J.backs = {};
    { // (a piece of the wall: board with its paper on, two studs behind, the skirting and a socket)
      const j = (J.backs.wall = joint(J.pad)), pts = ragged(2.2, 2.0, [0, 0.45, 0.5, 0.4], 161, 11), sl = slab(pts, 0.1);
      K.geo('white', sl, { c: (x, y, z) => (z < 0 ? [0.7, 0.68, 0.62] : [1.15, 1.13, 1.06]) }); const g = slab(pts.map((q) => [q[0] * 0.965, q[1] * 0.965 - 0.01]), 0.012); K.geo('paper', g, { m: at(0, 0, 0.056), uv: PAPER_M, c: (x, y) => dirt(x + 60, y, 0, 1, 2) });
      stud(K, [-0.6, -1.15, -0.14], [-0.55, 1.35, -0.14], { a: 0.25, b: 0.5, roll: PI / 2 }); stud(K, [0.45, -1.3, -0.14], [0.5, 1.1, -0.14], { a: 0.3, b: 0.4, roll: PI / 2 });
      K.geo('white', board(2.05, 0.3, 0.05, 0, 0, 5), { m: at(0, -0.83, 0.09), c: [0.92, 0.9, 0.82] }); K.geo('white', board(2.05, 0.04, 0.075, 0, 0, 5), { m: at(0, -0.69, 0.09), c: [0.82, 0.8, 0.72] });
      K.geo('white', board(0.2, 0.32, 0.03, 0, 0, 2), { m: at(0.12, -0.32, 0.075), c: [1.05, 1.02, 0.92] }); for (const y of [-0.25, -0.39]) for (const x of [-0.035, 0.035]) K.geo('dark', new THREE.BoxGeometry(0.018, 0.06, 0.01), { m: at(0.12 + x, y, 0.092) });
      K.onto(j, M, { name: 'wall' });
    }
    { // (a door, its knob, half its frame)
      const j = (J.backs.door = joint(J.pad)); K.geo('white', board(1.35, 2.75, 0.12, 0, 0.3, 7), { m: at(0, 0.1, 0), c: [0.62, 0.58, 0.5] });
      for (const [y, h] of [[0.85, 0.75], [-0.05, 0.75], [-0.8, 0.5]]) for (const x of [-0.3, 0.3]) { K.geo('white', board(0.46, h, 0.03, 0, 0, 1), { m: at(x, y, 0.066), c: [0.5, 0.47, 0.4] }); K.geo('white', board(0.36, h - 0.1, 0.03, 0, 0, 1), { m: at(x, y, 0.08), c: [0.68, 0.64, 0.55] }); }
      stud(K, [-0.8, -1.35, 0], [-0.8, 1.6, 0], { k: 'white', w: 0.2, d: 0.22, a: 0.3, b: 0.3, c: [0.72, 0.68, 0.58] }); stud(K, [-0.95, 1.5, 0], [0.55, 1.6, 0], { k: 'white', w: 0.2, d: 0.22, b: 0.5, c: [0.72, 0.68, 0.58] });
      K.geo('bar', new THREE.SphereGeometry(0.075, 10, 8), { m: at(0.52, -0.25, 0.15), c: [1.6, 1.3, 0.7] }); K.geo('bar', new THREE.CylinderGeometry(0.09, 0.09, 0.02, 12), { m: at(0.52, -0.25, 0.07, PI / 2), c: [1.3, 1.1, 0.6] }); K.onto(j, M, { name: 'door' });
    }
    { // (an office blind, its slats hanging askew)
      const j = (J.backs.blind = joint(J.pad)); K.geo('white', board(2.1, 0.16, 0.14, 0, 0, 2), { m: at(0, 1.05, 0), c: [0.6, 0.56, 0.5] });
      for (let i = 0; i < 13; i++) { const s = h2(i, 3, 171) - 0.5; K.geo('white', board(2.0 - Math.abs(s) * 0.5, 0.13, 0.018, 0, 0, 1), { m: at(s * 0.1, 0.9 - i * 0.165, 0.02 + 0.04 * s, -0.5 + s * 0.5, 0, s * (i > 8 ? 0.5 : 0.1)), c: [0.72 + s * 0.12, 0.66 + s * 0.12, 0.56] }); }
      for (const x of [-0.7, 0, 0.7]) cable(K, [[x, 1.0, 0.05], [x, 0, 0.07], [x + 0.03, -1.15, 0.05]], 0.012, 'wire', 6); stud(K, [-0.75, -1.1, -0.12], [-0.7, 1.4, -0.12], { a: 0.25, b: 0.5, roll: PI / 2 }); stud(K, [0.6, -1.0, -0.12], [0.62, 1.2, -0.12], { a: 0.3, b: 0.4, roll: PI / 2 }); K.onto(j, M, { name: 'blind' });
    }

    // ---- the left arm: paper wound on paper, thick as a trunk; its fingers are rolls of it; what it unrolls is the lash
    const L = (J.armL = arm(SH_L)); L.el = joint(L.sh, 0, -LU, 0); L.hand = joint(L.el, 0, -LF, 0);
    wound(K, 'paper', { len: LU + 0.15, turns: 5.4, R: (v) => 0.62 * (1 - 0.26 * v) * (0.8 + 0.2 * sst(0, 0.12, v)), seed: 5, seg: 18, lift: 0.17 }); K.sheet('under', { nu: 18, nv: 7, w: 3, h: 1, seed: 7, wrap: true, f: (u, v) => { const a = u * TAU, r = 0.74 * Math.sin(lerp(0.35, 1.45, 1 - v)); return [Math.sin(a) * r, 0.52 * Math.cos(lerp(0.0, 1.5, 1 - v)) - 0.1, Math.cos(a) * r]; }, col: () => [0.8, 0.8, 0.8] });
    K.onto(L.sh, M, { name: 'armLu' });
    wound(K, 'paper', { len: LF, turns: 6.2, R: (v) => 0.46 * (1 + 0.42 * Math.sin(clamp(v * 1.25, 0, 1) * PI) - 0.1 * v), seed: 6, seg: 18, lift: 0.15 }); K.geo('under', new THREE.SphereGeometry(0.5, 14, 10), { uv: 1.2, c: [0.5, 0.5, 0.5] });
    K.onto(L.el, M, { name: 'armLf' });
    wound(K, 'paper', { len: 0.8, turns: 2.4, R: (v) => 0.4 * (0.9 + 0.35 * Math.sin(v * PI)), seed: 8, seg: 16, sx: 1.25, lift: 0.1 }); K.geo('under', new THREE.SphereGeometry(0.36, 12, 8), { m: at(0, -0.42, 0, 0, 0, 0, 1.25, 1, 1), c: [0.45, 0.45, 0.45] }); K.onto(L.hand, M, { name: 'fist' });
    L.fing = [0, 1, 2, 3].map((i) => { const j = joint(L.hand, -0.36 + i * 0.24, -0.62, 0.06), l = [0.62, 0.74, 0.7, 0.58][i]; wound(K, 'paper', { len: l, turns: 3, R: (v) => 0.15 * (1 - 0.22 * v), seed: 11 + i, seg: 9, lift: 0.045 }); K.onto(j, M, { name: 'roll' }); const k = joint(j, 0, -l + 0.05, 0); wound(K, 'paper', { len: l * 0.95, turns: 3.4, R: (v) => 0.125 * (1 - 0.75 * v), seed: 15 + i, seg: 8, lift: 0.04 }); K.onto(k, M, { name: 'roll2' }); j.userData.k = k; return j; });
    J.rags = [[L.sh, 0.4, -1.1, 0.3, 1.1, 0.5], [L.el, -0.3, -0.7, -0.3, 1.3, 0.55], [L.el, 0.2, -2.1, 0.3, 0.9, 0.45], [R.el, -0.2, -0.9, 0.2, 1.0, 0.4]].map(([p, x, y, z, l, w], i) => { const j = joint(p, x, y, z); K.sheet('paper', { nu: 5, nv: 9, w, h: l, seed: 181 + i, tear: [0.25, 0, 0.1, 0.1], ou: i, f: (u, v) => { const s = (1 - v) * l; return [(u - 0.5) * w * (1 - 0.2 * (1 - v)), -s + 0.05, 0.16 * Math.sin(s * 3 + i) * s + 0.06 * Math.sin(u * 5 + i)]; }, col: (u, v, p2) => dirt(p2[0] + i * 7, p2[1], p2[2], 0.95, 1), sway: (u, v) => 0.06 * (1 - v) }); K.onto(j, M, { name: 'rag' }); return j; });

    // ---- what leaves it, as joints of the root (placed every frame): the lash, the train of carpet, boards and tubes thrown
    J.rib = []; for (let i = 0; i < RIB_N; i++) { const j = joint(root); j.visible = false; const last = i === RIB_N - 1; K.sheet('paper', { nu: 5, nv: 5, w: 1.0, h: 1.65, seed: 191 + (last ? 1 : 0), tear: last ? [0, 0.45, 0.06, 0.06] : [0, 0, 0.05, 0.05], ov: i * 1.65, ou: 0.2, flip: true, f: (u, v) => { const x = (u - 0.5) * 0.98; return [x, 0.05 * Math.sin(v * TAU + u * 2) - 0.12 * x * x, v * 1.06 - 0.03]; }, col: (u, v, p) => dirt(p[0] + i * 0.4, p[1], i * 1.1 + v, 1, 1) }); K.onto(j, M, { name: 'lash' }); J.rib.push(j); }
    J.train = []; for (let i = 0; i < TRAIN; i++) { const j = joint(root, 0, 0, -1.8 - i * 1.05), w = 2.7 - i * 0.18, last = i === TRAIN - 1; K.sheet('carpet', { nu: 12, nv: 6, w, h: 1.35, uv: 1.3, seed: 201 + (last ? i : 0), tear: last ? [0.5, 0, 0.09, 0.09] : [0, 0, 0.045, 0.045], ov: -i * 1.05, bare: last ? 1 : 0.8, f: (u, v) => { const x = (u - 0.5), z = lerp(-1.25, 0.12, v), wz = z - i * 1.05; return [x * w, 0.05 + 0.012 * (TRAIN - i) + 0.11 * Math.max(0, Math.sin(x * w * 2.6 + 0.6 * Math.sin(wz * 1.1))) * (0.5 + 0.5 * vn2(x * 3, wz, 203)) + 0.05 * vn2(x * w * 1.5, wz * 1.5, 205), z]; }, flip: false, col: (u, v, p) => { const k = 0.62 + 0.5 * clamp(p[1] * 6 - 0.3, 0, 1); return dirt(p[0] + 5, 0, p[2] - i * 1.05, k, 3); } }); K.onto(j, M, { name: 'train' }); J.train.push(j); }
    J.tile = []; for (let i = 0; i < TILES; i++) { const j = joint(root); j.visible = false; const sl = slab(i % 2 ? ragged(1.7, 1.7, [0, 0.4, 0, 0], 211 + i, 8) : rect(1.7, 1.7), 0.12), U = sl.attributes.uv; for (let k = 0; k < U.count; k++) U.setXY(k, U.getX(k) / 1.7 + 0.5, U.getY(k) / 1.7 + 0.5); K.geo('tile', sl, { c: (x, y, z) => (z < 0 ? [0.7, 0.68, 0.64] : [1, 1, 1]) }); tbar(K, [-0.95, -0.88, 0.05], [1.05, -0.86, 0.05], {}); tbar(K, [-0.88, -0.95, 0.05], [-0.86, 0.7, 0.05], {}); K.onto(j, M, { name: 'board' }); J.tile.push(j); }
    J.fly = []; for (let i = 0; i < TUBES; i++) { const j = joint(root); j.visible = false; K.geo('tube', cyl(0.085, 1.9, 8)); for (const s of [-1, 1]) { K.geo('white', cyl(0.095, 0.12, 8), { m: at(0, s * 0.97, 0), c: [0.7, 0.68, 0.62] }); } K.onto(j, M, { name: 'tube' }); const h = new THREE.Mesh(q0, M.halo); h.scale.set(1.5, 3.2, 1); h.renderOrder = 5; j.add(h); J.fly.push(j); }
    // ---- itself behind the paper of a wall (hands, a face pressed into it), and under the carpet
    J.bulge = joint(root); J.bulge.visible = false;
    // (round, its rim where the swelling dies away into the wall: a body, a face with its mouth open, two hands held up against the paper)
    const press = (x, y) => {
      let z = 0.8 * Math.exp(-Math.pow(Math.abs(x) / 1.2, 2.4) - Math.pow(Math.abs(y + 0.5) / 1.75, 2.6)) + 0.35 * g2(Math.abs(x), y, 0.95, 0.15, 0.55, 0.45); const ax = Math.abs(x);
      z += 0.75 * Math.exp(-Math.pow(ax / 0.74, 2.6) - Math.pow(Math.abs(y - 1.12) / 1.02, 2.6)) + 0.2 * g2(x, y, 0, 1.14, 0.12, 0.3) + 0.14 * g2(ax, y, 0.3, 1.66, 0.26, 0.11) - 0.4 * g2(ax, y, 0.31, 1.38, 0.18, 0.16) - 0.55 * g2(x, y, 0, 0.55, 0.25, 0.34);
      for (const s of [-1, 1]) { const hx = s * 1.72, hy = 0.95 + s * 0.3; z += 0.4 * g2(x, y, hx, hy, 0.27, 0.28) + 0.22 * g2(x, y, s * 1.35, hy - 0.6, 0.3, 0.5); for (let i = 0; i < 5; i++) { const a = PI / 2 + (i - 2) * 0.3 - s * 0.12; for (let k = 1; k <= 4; k++) z += (i === (s > 0 ? 4 : 0) && k > 2 ? 0 : 0.3) * g2(x, y, hx + Math.cos(a) * (0.2 + k * 0.13), hy + Math.sin(a) * (0.2 + k * 0.13), 0.07, 0.09); } }
      return z;
    };
    { const NA = 88, NR2 = 30, rim = []; for (let i = 0; i < NA; i++) { const a = i / NA * TAU; let r = 3.2; while (r > 0.9 && press(Math.cos(a) * r, Math.sin(a) * r) < 0.035) r -= 0.05; rim.push(Math.min(r + 0.28, a > PI ? 2.72 / Math.max(0.3, -Math.sin(a)) : 9)); }
      for (let q = 0; q < 3; q++) { const o = rim.slice(); for (let i = 0; i < NA; i++) rim[i] = (o[(i + NA - 1) % NA] + o[i] * 2 + o[(i + 1) % NA]) / 4; }
      const B = K.of('press'), b0 = B.u.length / 2, RIM = (u) => { const f = ((u % 1) + 1) % 1 * NA, i = Math.floor(f); return lerp(rim[i % NA], rim[(i + 1) % NA], f - i); }, PT = (u, v) => { const a = u * TAU, r = RIM(u) * Math.pow(Math.max(0, v), 0.9); return [Math.cos(a) * r, Math.sin(a) * r]; };
      K.sheet('press', { nu: NA, nv: NR2, w: 4.8, h: 5.4, seed: 221, wrap: true, bare: 0, f: (u, v) => { const [x, y] = PT(u, 1 - v); return [x, y, press(x, y) * sst(0, 0.16, v) - 0.02 + 0.05 * sst(0, 0.1, v) * Math.sin(Math.atan2(y, x) * 13 + x) * sst(0.6, 0.1, v)]; }, col: (u, v, p) => { const ax = Math.abs(p[0]), m = g2(p[0], p[1], 0, 0.55, 0.24, 0.33) + g2(ax, p[1], 0.31, 1.38, 0.17, 0.15) * 0.9, e = 0.8 + 0.2 * sst(0.55, 0.05, v); return wet(dirt(p[0] + 60, p[1], 0, 0.95 * e, 2), clamp(m, 0, 0.9)); } });
      for (let i = b0; i < B.u.length / 2; i++) { B.u[i * 2] = B.p[i * 3] / PAPER_M; B.u[i * 2 + 1] = B.p[i * 3 + 1] / PAPER_M; } for (let i = B.n.length - (NA + 1) * 3; i < B.n.length; i += 3) { B.n[i] = B.n[i + 1] = 0; B.n[i + 2] = 1; } }
    K.onto(J.bulge, M, { name: 'press' });
    J.rug = joint(root); J.rug.visible = false;
    K.sheet('heap', { nu: 48, nv: 14, w: 14, h: 3.4, uv: 1.3, seed: 231, wrap: true, tear: [0.1, 0, 0, 0], f: (u, v) => { const a = u * TAU, r = lerp(3.5, 0.02, v), x = Math.sin(a) * r, z = Math.cos(a) * r, y = lerp(-0.05, 0.06, sst(3.45, 2.7, r)) + 1.5 * Math.exp(-Math.pow(r / 1.7, 2.6)) * (0.85 + 0.3 * vn2(x * 1.2 + 9, z * 1.2, 233)) + 0.55 * g2(Math.abs(x), z, 1.35, 1.0, 0.42, 0.55) + 0.1 * Math.max(0, Math.sin(a * 9)) * sst(3.5, 2.2, r) * sst(0.6, 1.6, r); return [x, y, z]; }, col: (u, v, p) => { const r = Math.hypot(p[0], p[2]); return dirt(p[0] + 5, p[1], p[2], lerp(1, 0.74 + 0.26 * clamp(p[1] * 1.3, 0, 1), sst(3.4, 2.3, r)), 3); } });
    { const B = K.of('heap'); for (let i = 0; i < B.u.length / 2; i++) { B.u[i * 2] = B.p[i * 3] / CARPET_M; B.u[i * 2 + 1] = -B.p[i * 3 + 2] / CARPET_M; } }
    K.onto(J.rug, M, { name: 'rug' });
    // ---- the glare: sheets of light from the chest out over the floor (its reach and breadth: GLARE)
    J.beam = joint(root); J.beam.visible = false;
    { const p = [], c = [], ix = [], G0 = GLARE.r, push = (P, k) => { p.push(...P); c.push(k, k, k); return p.length / 3 - 1; };
      const strip = (A, B, n, k0) => { let pa = -1, pb = -1; for (let i = 0; i <= n; i++) { const t = i / n, f = k0 * Math.pow(1 - t, 1.3) * sst(0, 0.04, t) + 0.0, a = push(A(t), f), b = push(B(t), f); if (i) ix.push(pa, pb, a, a, pb, b); pa = a; pb = b; } };
      for (let i = 0; i <= 8; i++) { const a = (i / 4 - 1) * GLARE.half, sx = Math.sin(a), cz = Math.cos(a), e = i === 0 || i === 8 ? 1.3 : 0.7; strip((t) => [sx * (1.2 + G0 * t) * (t + 0.35) / 1.35, lerp(5.6, 3.2, t), 1.2 + cz * G0 * t], (t) => [sx * (1.2 + G0 * t) * (t + 0.35) / 1.35, lerp(3.8, 0.05, Math.min(1, t * 1.8)), 1.2 + cz * G0 * t], 14, e); }
      for (let i = 0; i < 10; i++) { const a = (i / 5 - 1) * GLARE.half, b = ((i + 1) / 5 - 1) * GLARE.half; strip((t) => [Math.sin(b) * G0 * t, 0.07, Math.cos(b) * G0 * t], (t) => [Math.sin(a) * G0 * t, 0.07, Math.cos(a) * G0 * t], 10, 1.6); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, M.beam); m.renderOrder = 7; m.frustumCulled = false; J.beam.add(m); }
    J.waves = []; for (let i = 0; i < WAVES; i++) { const j = joint(root); j.scale.setScalar(0.01); j.visible = false; J.waves.push(j); }
    applyVariant(J, 0);
    return J;
  }
  const GLARE = { half: 0.36, r: 17 };
  // the look: 0 the yellow room, 1 a green one, 2 a burnt one; each carries something else of its room on its shoulder
  function applyVariant(J, k) {
    const v = VARS[(k | 0) % VARS.length], M = J.M; J.v = v;
    const put = (c, q) => (Array.isArray(q) ? c.setRGB(...q) : c.set(q)); put(M.paper.color, v.paper); put(M.under.color, v.under); put(M.carpet.color, v.carpet); const own = J.worn || [0, 0]; put(M.press.color, own[0] ? '#ffffff' : v.paper); put(M.heap.color, own[1] ? '#ffffff' : v.carpet); M.tile.color.set(v.tile); M.bar.color.set(v.bar); M.wool.color.set(v.wool); M.lampC.set(v.light); M.halo.color.set(v.glow); M.beam.color.set(v.glow);
    for (const n in J.backs) J.backs[n].visible = n === v.back;
  }

  // ---- a ridge running through the carpet: a ring of it uR wide (metres), uK high; drawn on every page about its joint
  let RIDGE = null;
  function ridgeGeo() {
    if (RIDGE) return RIDGE; const p = [], n = [], u = [], o = [], ix = [], N = 120, P = [[-1.15, 0.0], [-0.75, 0.1], [-0.4, 0.34], [-0.12, 0.55], [0.08, 0.6], [0.26, 0.5], [0.45, 0.26], [0.72, 0.07], [1.0, 0.0]];
    for (let i = 0; i <= N; i++) { const a = i / N * TAU, s = Math.sin(a), c = Math.cos(a); for (let k = 0; k < P.length; k++) { const A = P[Math.max(0, k - 1)], B = P[Math.min(P.length - 1, k + 1)], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, nr = -dy / l, ny = dx / l; p.push(s, P[k][1], c); n.push(s * nr, ny, c * nr); u.push(i / N * 24, k * 0.16); o.push(P[k][0]); } }
    for (let i = 0; i < N; i++) for (let k = 0; k < P.length - 1; k++) { const a = i * P.length + k, b = a + 1, c = a + P.length, d = c + 1; ix.push(a, b, c, b, d, c); }
    const g = (RIDGE = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aOff', new THREE.Float32BufferAttribute(o, 1)); g.setIndex(ix); return g;
  }
  function ridgeMat(M) {
    const m = new THREE.MeshStandardMaterial({ map: M.heap.map, normalMap: M.heap.normalMap, roughness: 1, metalness: 0, side: THREE.DoubleSide }), u = { uR: { value: 1 }, uK: { value: 0 } };
    m.envMapIntensity = 0.45; m.color = M.heap.color; m.userData.u = u; m.userData.regrained = true;
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aOff; uniform float uR, uK;').replace('#include <begin_vertex>', LAID.replace('LIFT', '{ float a = atan(position.x, position.z); float h = 0.86 + 0.1 * sin(a * 11.0 + uR * 0.7) + 0.08 * sin(a * 27.0 - uR * 1.3); transformed.xz = position.xz * max(0.02, uR + aOff + 0.12 * sin(a * 9.0 + uR * 0.5)); transformed.y = 0.03 + position.y * uK * h; }')); };
    m.customProgramCacheKey = () => 'brRidge'; return m;
  }
  // ---- a drop of paper that has come off: it swings down to the floor and lies there a while
  let FALL = null;
  function fallGeo() { if (FALL) return FALL; const K = new Kit(), j = new THREE.Group(), M = { paper: { userData: { u: 1 }, isMeshStandardMaterial: true } }; K.sheet('paper', { nu: 7, nv: 9, w: 1.3, h: 2.0, seed: 301, tear: [0.16, 0.1, 0.05, 0.05], f: (u, v) => { const x = (u - 0.5) * 1.3, y = (v - 0.5) * 2; return [x, y, 0.16 * Math.sin(y * 2.2 + x) + 0.12 * x * x]; }, col: (u, v, p) => dirt(p[0] + 80, p[1], p[2], 0.95, 1), sway: () => 0.05 }); K.onto(j, M); return (FALL = j.children[0].geometry); }

  // ---- its sounds (sent to the others with the foes' own: foemoves.js MV.S)
  function sounds() {
    const S = G.FoeMoves && G.FoeMoves.S; if (!S || S.brTear) return;
    const rip = (k, t0, d, g, f) => { const n = Math.round(d * 55); for (let i = 0; i < n; i++) { const q = i / n; k.nz({ t: k.t + t0 + q * d + Math.random() * 0.012, f: [['bandpass', k.vr(f * (0.8 + q * 0.7), 0.25), 1.3]], g: g * (0.35 + 0.65 * Math.random()) * Math.sin(Math.PI * Math.min(1, q * 1.3 + 0.1)), d: 0.016 }); } k.nz({ t: k.t + t0, buf: 'pink', f: [['bandpass', f * 0.55, 0.8]], g: g * 0.4, a: d * 0.3, d: d * 0.8 }); };
    S.brTear = (pos, d) => G.sfx.make(pos, d || 0.6, 0.9, (k) => { rip(k, 0, d || 0.55, 0.55, 2600); k.nz({ t: k.t + (d || 0.55) * 0.8, f: [['highpass', 1800]], g: 0.18, a: 0.05, d: 0.35 }); });
    S.brRustle = (pos) => G.sfx.make(pos, 0.5, 0.55, (k) => { for (let i = 0; i < 9; i++) k.nz({ t: k.t + Math.random() * 0.4, f: [['bandpass', k.vr(3200, 0.5), 1.1]], g: 0.16 + Math.random() * 0.2, a: 0.01, d: k.vr(0.05, 0.6) }); });
    S.brDrag = (pos) => G.sfx.make(pos, 0.7, 0.7, (k) => { k.nz({ buf: 'brown', f: [['lowpass', 620]], g: 0.75, a: 0.2, d: 0.45 }); k.nz({ buf: 'pink', f: [['bandpass', 1500, 0.7, 700, 0.6]], g: 0.2, a: 0.15, d: 0.45 }); });
    S.brCreak = (pos) => G.sfx.make(pos, 0.8, 0.7, (k) => { let t = k.t; const f = k.vr(210, 0.2); for (let i = 0; i < 16; i++) { t += k.vr(0.03 + 0.03 * Math.abs(Math.sin(i * 0.4)), 0.4); k.nz({ t, f: [['bandpass', f * (3 + i * 0.12), 9]], g: 0.45, d: 0.022 }); k.tn({ t, f0: f * (1 + i * 0.03), f1: f * 0.9, g: 0.1, d: 0.02 }); } });
    S.brStart = (pos) => G.sfx.make(pos, 1.0, 0.8, (k) => { for (const [t, g] of [[0, 1], [0.16, 0.6], [0.42, 0.8]]) { k.tn({ t: k.t + t, f0: k.vr(3300, 0.05), f1: 3100, g: 0.1 * g, d: 0.05 }); k.nz({ t: k.t + t, f: [['bandpass', 4800, 5]], g: 0.35 * g, d: 0.02 }); k.tn({ t: k.t + t + 0.01, f0: 100, f1: 100, g: 0.25 * g, d: 0.09, type: 'sawtooth' }); } k.tn({ t: k.t + 0.5, f0: 100, f1: 100, g: 0.22, a: 0.1, d: 0.5, type: 'sawtooth' }); });
    S.brGlass = (pos) => G.sfx.make(pos, 0.7, 0.9, (k) => { k.nz({ f: [['highpass', 2600]], g: 0.9, d: 0.05 }); k.tn({ f0: 190, f1: 70, g: 0.4, d: 0.09 }); for (let i = 0; i < 14; i++) { const t = k.t + 0.02 + Math.pow(Math.random(), 1.5) * 0.5, f = k.vr(5200, 0.35); k.tn({ t, f0: f, f1: f * 0.98, g: 0.06 + Math.random() * 0.08, d: k.vr(0.05, 0.5) }); } });
    S.brCrack = (pos) => G.sfx.make(pos, 0.4, 1.0, (k) => { k.nz({ f: [['highpass', 1200]], g: 1.0, d: 0.022 }); k.nz({ t: k.t + 0.004, buf: 'pink', f: [['bandpass', 900, 0.8]], g: 0.8, d: 0.09 }); k.tn({ f0: 150, f1: 50, g: 0.5, d: 0.12 }); });
  }

  // ================================================================ the guardian
  function setup() {
    const BS = G.bosses, U = G.U; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    sounds();
    const Pl = () => G.player, C = () => G.combat, FX = () => G.fx, VX = () => G.vfx;
    const sfx = (fn, ...a) => { try { if (G.sfx[fn]) G.sfx[fn](...a); } catch (e) { /* no sound */ } };
    const snd = (name, pos, ...a) => sfx('foeMove', name, pos, ...a);
    // (its shapes are made anew for every body: let go of with it. Its surfaces are kept - given back, the next one's would be worked out over again)
    const shapesOff = (g) => g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    const T0 = V(), T1 = V(), T2 = V(), T3 = V(), T4 = V(), T5 = V(), T6 = V(), T7 = V(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), MB = new THREE.Matrix4(), UP = V(0, 1, 0);
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
    const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, easeIn = (x) => { x = clamp(x, 0, 1); return x * x; };
    const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const segDist = (px, pz, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-6, t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / l2, 0, 1); return Math.hypot(px - (a.x + dx * t), pz - (a.z + dz * t)); };
    function ik2(z, y, la, lb) { let d = Math.hypot(z, y); d = clamp(d, Math.abs(la - lb) + 0.05, la + lb - 0.02); const th = Math.atan2(z, -y), a = Math.acos(clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1)), b = Math.acos(clamp((lb * lb + d * d - la * la) / (2 * lb * d), -1, 1)); return [th + a, th - b]; }
    // the pose: how far the hips are down, the trunk's lean, twist and roll, the head, the mouth, the ceiling on its back; each hand's place
    // (from its feet, +z ahead), its wrist, its fingers (0 open, 1 shut); cr: on all fours
    const REST = { drop: 0.15, lean: 0.2, twist: 0, roll: 0, hP: 0.1, hY: 0, hR: 0, jaw: 0.12, mant: 0, mantY: 0, rx: -2.7, ry: 1.75, rz: 1.7, lx: 2.6, ly: 1.9, lz: 1.5, rw: 0.2, lw: 0.15, rc: 0.3, lc: 0.45, cr: 0 };
    const CRAWL = { drop: 1.3, lean: 1.02, hP: -0.35, mant: 0.12, rx: -3.0, ry: 1.3, rz: 4.5, lx: 2.9, ly: 1.15, lz: 4.4, rw: 0.75, lw: 0.6, rc: 0.1, lc: 0.2, cr: 1 };
    const KEYS = Object.keys(REST), HAND = ['rx', 'ry', 'rz', 'lx', 'ly', 'lz'];

    class Lodger extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp;
        this.bloodColor = 0x8a7a48;
        this.S = { radius: NUM.radius, speed: NUM.speed, stride: 3, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root)); J.height = 9.2; wearHall(J, world); J.anim = (b, dt) => { b.t += dt; b._dt = dt; b.idlePose(); b.animate(dt); b.updateHits(); };
        this.real = typeof world.query === 'function';
        this.variant = 0; this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z - 8); this.yaw = 0;
        // what a shot hits: the trunk, the head, the hips, the carpet, the arms, the ceiling on its back; and the light, a part of its own
        const H = [
          { n: J.spine, r: 1.65, part: 'body', o: V(0, 2.45, -0.45) }, { n: J.spine, r: 1.4, part: 'body', o: V(0, 0.95, -0.4) }, { n: J.head, r: 0.92, part: 'head', o: V(0, -0.1, 0) },
          { n: J.body, r: 1.2, part: 'body', o: V(0, -0.1, 0) }, { n: J.body, r: 1.35, part: 'leg', o: V(0, -1.7, 0) },
          { n: J.armR.sh, r: 0.62, part: 'leg', o: V(0, -1.0, 0) }, { n: J.armR.el, r: 0.55, part: 'leg', o: V(0, -0.4, 0) }, { n: J.armR.el, r: 0.5, part: 'leg', o: V(0, -2.1, 0) },
          { n: J.armL.sh, r: 0.72, part: 'leg', o: V(0, -0.9, 0) }, { n: J.armL.el, r: 0.72, part: 'leg', o: V(0, -0.5, 0) }, { n: J.armL.el, r: 0.66, part: 'leg', o: V(0, -2.1, 0) },
          { n: J.mantle, r: 1.35, part: 'leg', o: V(0, 1.9, -0.2) }, { n: J.mantle, r: 1.1, part: 'leg', o: V(0, 2.6, 1.4) },
        ];
        this.main = this.part({ name: def.name, hitW: H, blood: this.bloodColor, radius: NUM.radius, height: 9 });
        this.main.dmgMul = (info) => this.dmgMulOf(info);
        const lh = Math.round(this.maxHp * NUM.lampHp);
        this.lamp = this.part({ name: '胸の蛍光灯', shared: false, hp: lh, maxHp: lh, hitW: [{ n: J.lampJ, r: 0.66, part: 'core', o: V(0, 0.46, 0.05) }, { n: J.lampJ, r: 0.66, part: 'core', o: V(0, -0.46, 0.05) }], radius: 0.7, height: 2, blood: 0xfff0c0 });
        this.lamp.die = () => false; this.lamp.dmgMul = () => this.lampMul(); this.lampSeen = lh; this.lampMx = lh; this.lampOut = 0;
        // state
        this.state = this.real ? 'intro' : 'fight'; this.introT = 0; this.cd = 2; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1;
        this.minions = []; this.owned = []; this.lastK = null; this.lastAt = {}; this.graceT = 0;
        this.mv = 0; this.jumpY = 0; this.shed = 0; this.hid = 0; this.kk = 0;
        this.T = Object.assign({}, REST); this.A = Object.assign({}, REST);
        this.look = { lamp: 0, eyes: 0, l2: 0, beam: 0, fl: 0, stir: 1 };
        this.feet = J.legs.map((L) => ({ L, s: L.s, p: V(), from: V(), to: V(), t: 1, sw: false, lift: 0 }));
        this.hands = [-1, 1].map((s) => ({ s, p: V(), from: V(), to: V(), t: 1, sw: false }));
        this.tr = J.train.map(() => V()); this.lash = null; this.shots = J.fly.map((n) => ({ n, on: 0, p: V(), v: V(), a: 0 })); this.boards = J.tile.map((n) => ({ n, on: 0, a: V(), c: V(), t: 0, T: 1, q: V() }));
        this.waves = [];
        // what each page draws by itself: the ridges in the carpet, the paper that comes off, one of the hall's own lights in its chest
        this.light = { pos: V(), color: new THREE.Color(VARS[0].glow), intensity: 0, range: 18, flame: 0, emit: false, ph: 0, prio: 5, steady: true };
        if (world.lightSources) world.lightSources.push(this.light);
        this.ridge = []; this.falls = [];
        if (this.real) {
          for (let i = 0; i < WAVES; i++) { const m = new THREE.Mesh(ridgeGeo(), ridgeMat(J.M)); m.visible = false; m.frustumCulled = false; m.receiveShadow = true; this.own(m); this.ridge.push(m); }
          for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(fallGeo(), J.M.paper); m.visible = false; m.castShadow = true; this.own(m); this.falls.push({ m, t: 0, v: V(), a: V(), y: 0 }); }
        }
        if (world.fbBackProps) { for (const g of world.fbBackProps) { if (g.parent) g.parent.remove(g); shapesOff(g); } world.fbBackProps = null; }
        this.placeAll();
        if (this.real) { J.body.visible = false; for (const n of J.train) n.visible = false; J.rug.visible = true; J.rug.scale.set(0.9, 0.45, 0.9); }
        else { this.idlePose(); Object.assign(this.A, this.T); Object.assign(this.look, { lamp: 1, eyes: 0.5 }); for (let i = 0; i < 30; i++) this.updTrain(0.05); }
        this.animate(0); this.updateHits();
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant); }
      own(o) { G.scene.add(o); this.owned.push(o); return o; }
      phaseText() {
        const a = this.act, k = a && a.k;
        if (this.state === 'stun') return '💫 蛍光灯が割れた — 総攻撃！';
        if (k === 'glare') return this.lampOut > 0 ? '⚠ 照射' : `💡 照射 — ${this.world.abyssIds ? '' : '柱の陰か'}背後へ　|　胸の蛍光灯に被ダメ+100%`;
        if (k === 'wall') return a.c ? '⚠ 飛び出し — 円から出て衝撃は跳べ' : a.rug ? '⚠ カーペットの下を移動中 — 膨らみを撃て' : '⚠ 壁紙の裏を移動中 — 膨らみを撃て';
        const HINT = { swipe: '⚠ 薙ぎ払い — 跳べ', slam: '⚠ 叩きつけ — 円から出て衝撃は跳べ', whip: '⚠ 壁紙の鞭 — 線から横へ', wave: '⚠ 床の波 — 跳べ', tiles: '⚠ 天井板 — 円から出ろ', volley: '⚠ 蛍光管 — 隙間を抜けろ', rush: '⚠ 突進 — 線から横へ' };
        if (k && HINT[k]) return HINT[k];
        if (this.lampOut > 0) return this.phase >= 3 ? '骨組みがむき出し（被ダメ+15%）' : '蛍光灯が消えている';
        return this.phase >= 3 ? '骨組みがむき出し（被ダメ+15%）　|　胸の蛍光灯が弱点' : '胸の蛍光灯が弱点　|　割ると怯む';
      }
      // under way with its ambush: from the leap into the wall on, up to its step n (4: it has come down)
      ambush(n) { const a = this.act; return !!a && a.k === 'wall' && a.st > 0 && a.st < n; }
      common() { let m = this.phase >= 3 ? NUM.mul.bare : 1; if (this.state === 'stun') m *= NUM.mul.stun; if (this.hid) m *= NUM.mul.bulge; return m; }
      dmgMulOf(info) { return (info && info.part === 'leg' ? NUM.mul.limb : 1) * this.common(); }
      lampMul() { return (this.act && this.act.k === 'glare' ? NUM.mul.lampOpen : NUM.mul.lamp) * this.common(); }
      dispose() { this._off = 1; super.dispose(); }
      extraDispose() {
        if (this.dead && !this._off) { this.waves = []; return; } // (called at the killing blow too, bosses.js purgeHazards: its paper and its light are still wanted while it falls)
        for (const o of this.owned) if (o.parent) o.parent.remove(o);
        for (const m of this.ridge) m.material.dispose();
        shapesOff(this.root);
        this.owned = []; this.ridge = []; this.falls = [];
        const L = this.world && this.world.lightSources, i = L ? L.indexOf(this.light) : -1; this.light.intensity = 0; if (i >= 0) L.splice(i, 1);
        for (const q of this._ringL || []) if (q.o) { q.o.dispose(); q.o = null; }
        sfx('elecHumStop', 'fbbr' + (this.mbI | 0), 0.3);
      }
      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt; this._dt = dt;
        if (!this._placed) { this._placed = 1; this.placeAll(); } // (a group's guardian is moved aside after it is made: multiboss.js)
        const P = Pl(), frac = this.hp / this.maxHp;
        this.updLamp(dt);
        // (nor in the leaps of its ambush: cut off in the air, it stood on the floor at once and its circle filled with nothing in it)
        if (this.state !== 'intro' && this.state !== 'shift' && !this.hid && !this.ambush(9)) {
          if (this.phase === 1 && frac <= NUM.p2) this.beginShift(2);
          else if (this.phase === 2 && frac <= NUM.p3) this.beginShift(3);
        }
        if (this.graceT > 0) this.graceT -= dt;
        this.mv = 0; this.kk = 0;
        // (an attack set from outside - tests/bosstest.js - is run at once, whatever it was doing)
        if (this.act && this.state !== 'fight') { this.wakeAll(); this.state = 'fight'; }
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'stun') this.updStun(dt);
        else if (this.act) this.runAct(dt);
        else {
          this.idlePose();
          const dh = this.playerDistH();
          this.face(P.pos, dt, NUM.turn * this.speedK);
          if (dh > NUM.range) this.stepMove((P.pos.x - this.pos.x) / dh, (P.pos.z - this.pos.z) / dh, NUM.speed * this.speedK, dt);
          else if (dh < 4) this.stepMove(-(P.pos.x - this.pos.x) / (dh || 1), -(P.pos.z - this.pos.z) / (dh || 1), NUM.speed * 0.6, dt);
          this.cd -= dt * this.speedK * this.tempo;
          if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
        }
        // a heavy hit rocks it back (a burst of damage over a short time: shotgun, explosive)
        const lost = (this._hp0 ?? this.hp) - this.hp; this._hp0 = this.hp;
        this._jolt = Math.max(0, (this._jolt || 0) - dt * 3) + Math.max(0, lost / this.maxHp - 0.002) * 12;
        if (this._jolt > 0.02 && !this._jk) { this._jk = 1; this.A.lean -= Math.min(0.09, this._jolt * 0.5); this.A.twist += (Math.random() - 0.5) * Math.min(0.12, this._jolt); this.look.stir = 3; }
        if (this._jolt <= 0.01) this._jk = 0;
        this.updLash(dt); this.updWaves(dt); this.updBoards(dt); this.updShots(dt);
        this.animate(dt); this.updateHits(); this.bar();
      }
      stepMove(dx, dz, sp, dt) { const ox = this.pos.x, oz = this.pos.z; this.groundMove(dx, dz, sp, dt, NUM.radius); if (this.world.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.2) && this.floorUnder(ox, oz, 0.3)) { this.pos.x = ox; this.pos.z = oz; } this.mv = Math.hypot(this.pos.x - ox, this.pos.z - oz) / Math.max(dt, 1e-4) / NUM.speed; }
      idlePose() {
        const T = this.T, b = Math.sin(this.t * 1.05), c = Math.sin(this.t * 0.63 + 1); Object.assign(T, REST); if (this.phase >= 3) Object.assign(T, CRAWL);
        T.drop += b * 0.05; T.lean += this.mv * 0.07 + c * 0.015; T.twist = Math.sin(this.t * 0.4) * 0.05; T.roll = Math.sin(this.t * 0.7) * 0.02; T.hR = 0.1 * c + (this.twitch > 0 ? 0.35 * this.tw : 0); T.jaw = 0.12 + 0.06 * b;
        if (this.phase < 3) { T.rz += Math.sin(this.t * 0.9) * 0.15; T.ry += c * 0.1; T.ly += b * 0.08; }
        // (now and then the head jerks to one side, as a lamp stutters)
        this.twitch = (this.twitch || 0) - (this._dt || 0); if (this.twitch < -4) { this.twitch = 0.35; this.tw = Math.random() < 0.5 ? -1 : 1; this.look.fl = 0.6; }
        const lk = this.look; lk.lamp = this.lampOut > 0 ? 0 : 1; lk.eyes = this.phase >= 3 ? 0.8 : 0.35; lk.l2 = this.phase >= 2 ? 0.8 : 0; lk.beam = 0;
      }
      wakeAll() { const J = this.J; J.body.visible = true; J.rug.visible = false; J.mantle.position.set(0, 2.75, -0.85); if (this.shed < 2) for (const n of J.train) n.visible = true; this.jumpY = 0; Object.assign(this.look, { lamp: 1, eyes: 0.4 }); }
      // ---------------------------------------------------------------- the light in its chest
      updLamp(dt) {
        const l = this.lamp, lk = this.look;
        if (this.lampMx !== l.maxHp) { this.lampMx = l.maxHp; this.lampSeen = l.hp; } // (its health set anew from outside: made harder for more players after it was built)
        if (l.hp < this.lampSeen) { const d = this.lampSeen - Math.max(0, l.hp); this.lampSeen = Math.max(0, l.hp); if (this.hp > 1) this.hp = Math.max(1, this.hp - d * NUM.lampLeak); lk.fl = Math.max(lk.fl, 0.5); }
        if (l.hp <= 0 && !(this.lampOut > 0)) this.lampBroken();
        if (this.lampOut > 0) { this.lampOut -= dt; if (this.lampOut <= 0) { l.hp = l.maxHp; this.lampSeen = l.hp; this.J.pane.visible = true; lk.lamp = 1; lk.fl = 1; snd('brStart', this.partW(this.J.lampJ, 0, 0, 0)); } }
        l.untargetable = this.lampOut > 0; l.invuln = this.lampOut > 0;
        lk.fl = Math.max(0, lk.fl - dt * 1.2); lk.stir = damp(lk.stir, 1, 1.5, dt);
      }
      lampBroken() {
        const p = this.partW(this.J.lampJ, 0, 0, 0.3); this.lampOut = NUM.relit; this.J.pane.visible = false; this.look.lamp = 0; this.look.beam = 0;
        FX().flash(p, this.J.v.glow, 90, 0.25, 22); FX().sparks(p, this.fwd(T1), 26, 0xfff0c8, 9); FX().debris(p, this.J.M.dGlass, 10, 0.16, 7); snd('brGlass', p); sfx('elecSnap', p, 'arc'); Pl().addShake(0.3);
        if (this.state === 'intro' || this.state === 'shift' || this.hid || this.jumpY > 0.5 || this.ambush(4)) return;
        this.endAct(true); this.state = 'stun'; this.stunT = NUM.stun; this.look.stir = 3;
        G.ui.toast('💫 胸の蛍光灯が割れた！ 好機だ', 'good');
      }
      // ---------------------------------------------------------------- the states
      // the carpet heaves, it gets up out of it, the piece of ceiling comes down on its back, the light flickers on
      updIntro(dt) {
        const k = (this.introT += dt), T = this.T, J = this.J, lk = this.look, P = Pl(), c = this.pos;
        const up = ease((k - 1.3) / 1.5); Object.assign(T, REST);
        if (k < 1.5) { const s = 0.45 + 0.75 * ease(k / 1.4) + 0.06 * Math.sin(k * 31) * Math.min(1, k); J.rug.scale.set(0.9 + 0.15 * ease(k), s, 0.9 + 0.15 * ease(k)); if (Math.random() < dt * 14) FX().dust(V(c.x + U.rand(-3, 3), 0.2, c.z + U.rand(-3, 3)), UP, 0x9a8648, 3); }
        if (!this._i0) { this._i0 = 1; snd('brDrag', c.clone()); sfx('rumble', 1.3, 0.8); }
        if (!this._i1 && k > 0.75) { this._i1 = 1; snd('brDrag', c.clone()); snd('brCreak', c.clone()); P.addShake(0.2); }
        if (k > 1.3) {
          if (!this._i2) { this._i2 = 1; J.body.visible = true; snd('brTear', c.clone().setY(2), 0.9); P.addShake(0.35); FX().dust(c.clone().setY(0.4), UP, 0x9a8648, 26); }
          this.jumpY = -6.6 * (1 - up); J.rug.scale.y = lerp(1.2, 0.05, ease((k - 1.5) / 1.1)); if (k > 2.6 && J.rug.visible) { J.rug.visible = false; for (const n of J.train) n.visible = true; }
          T.drop = 0.9 * (1 - up) + 0.15; T.lean = 0.75 - 0.55 * up; T.hP = 0.7 * (1 - up) + 0.1; T.ry = 2.6 - 0.9 * up; T.ly = 2.6 - 0.8 * up; T.rz = 2.4 - 0.7 * up; T.lz = 2.4 - 0.7 * up;
        }
        const f = clamp((k - 2.05) / 0.42, 0, 1); J.mantle.position.y = 2.75 + (1 - f * f) * 7.5; J.mantle.visible = k > 1.9;
        if (!this._i3 && f >= 1) { this._i3 = 1; this.A.drop += 0.55; this.A.lean += 0.12; sfx('impact', c.clone().setY(7), 'metal'); snd('brCreak', c.clone().setY(6)); sfx('stoneGrind', c.clone().setY(6), 0.5); P.addShake(0.5); FX().dust(c.clone().setY(7.5), UP, 0xb8ac8a, 22); FX().debris(c.clone().setY(8), J.M.dTile, 12, 0.3, 5); this.shedSheets(4); }
        if (!this._i4 && k > 2.9) { this._i4 = 1; snd('brStart', this.partW(J.lampJ, 0, 0, 0)); lk.fl = 1.4; }
        lk.lamp = k > 2.9 ? 1 : 0; lk.eyes = k > 3.3 ? 0.6 : 0;
        if (k > 3.3) { const q = Math.sin(clamp((k - 3.3) / 1.2, 0, 1) * PI); T.jaw = 0.12 + 1.0 * q; T.hP = 0.1 - 0.4 * q; T.lean = 0.2 - 0.16 * q; T.rx = -2.7 - 1.0 * q; T.ry = 1.75 + 1.0 * q; T.lx = 2.6 + 1.0 * q; T.ly = 1.9 + 0.9 * q; lk.stir = 1 + 2.5 * q; }
        if (!this._i5 && k > 3.4) { this._i5 = 1; sfx('monster', c.clone().setY(7), 'groan', 0.36, 1.5); snd('brRustle', c.clone().setY(5)); P.addShake(0.5); G.ui.banner && G.ui.banner(this.def.name, '— 剥がれた壁紙の奥に明かりが灯った —', true); }
        if (k > 4.6) { this.state = 'fight'; this.cd = 1.0; this.jumpY = 0; }
      }
      beginShift(n) {
        this.phase = n; this.state = 'shift'; this.shiftT = 0; this.endAct(true); this.speedK = n >= 3 ? 1.2 : 1.08;
        sfx('monster', this.pos.clone().setY(7), 'groan', 0.42, 1.4); snd('brCreak', this.pos.clone().setY(5)); Pl().addShake(0.45);
        G.ui.toast(n === 2 ? '⚠ 背の照明が灯った — 蛍光管を投げてくる' : '⚠ 壁紙が剥がれ落ちた — 四つん這いで突っ込んでくる', 'warn');
      }
      updShift(dt) {
        const k = (this.shiftT += dt), T = this.T, J = this.J, lk = this.look; Object.assign(T, REST);
        if (this.phase === 2) {
          // both hands up into the ceiling on its back; the dead lights in it catch, the front drops of paper come away
          const q = ease(k / 0.7) * (1 - ease((k - 1.9) / 0.6)); T.lean = 0.2 - 0.3 * q; T.hP = 0.1 - 0.55 * q; T.jaw = 0.12 + 0.9 * q; T.rx = -2.7 + 1.3 * q; T.ry = 1.75 + 6.4 * q; T.rz = 1.7 + 0.2 * q; T.lx = 2.6 - 1.2 * q; T.ly = 1.9 + 6.1 * q; T.lz = 1.5 + 0.3 * q; T.rc = 0.8; T.lc = 0.8; this.kk = 9;
          lk.stir = 2.5; if (!this._p2 && k > 0.95) { this._p2 = 1; this.shed = 1; for (let i = 0; i < 4; i++) J.flaps[i].visible = false; snd('brTear', this.pos.clone().setY(5), 0.7); snd('brStart', this.partW(J.mantle, 0, 2.5, 0.8)); lk.fl = 1.4; Pl().addShake(0.4); FX().sparks(this.partW(J.mantle, 0, 2.6, 0.8), null, 16, 0xfff0c8, 6); }
          lk.l2 = k > 0.95 ? 0.9 : 0;
        } else {
          // it claws at itself, the paper bursts off the frame, the carpet falls from its hips and it goes down on its hands
          const q = ease(k / 0.6), g = ease((k - 1.3) / 0.8); T.lean = lerp(0.2 + 0.3 * q, CRAWL.lean, g); T.drop = lerp(0.15 + 0.5 * q, CRAWL.drop, g); T.twist = Math.sin(k * 13) * 0.16 * q * (1 - g); T.hP = lerp(0.5 * q, CRAWL.hP, g); T.hR = Math.sin(k * 17) * 0.2 * (1 - g); T.jaw = 0.3 + 0.8 * q;
          T.rx = lerp(-0.9, CRAWL.rx, g); T.ry = lerp(4.2, CRAWL.ry, g); T.rz = lerp(2.0, CRAWL.rz, g); T.lx = lerp(1.0, CRAWL.lx, g); T.ly = lerp(3.9, CRAWL.ly, g); T.lz = lerp(2.0, CRAWL.lz, g); T.rw = lerp(-0.4, CRAWL.rw, g); T.lw = lerp(-0.4, CRAWL.lw, g); T.rc = T.lc = lerp(0.9, 0.1, g); T.cr = g; this.kk = 10; lk.stir = 3.5;
          if (!this._p3 && k > 1.2) { this._p3 = 1; this.shedAll(); const c = this.pos.clone(); snd('brTear', c.clone().setY(4), 1.0); sfx('impact', c.clone().setY(3), 'wood'); snd('brDrag', c.clone()); Pl().addShake(0.8); FX().dust(c.clone().setY(3), UP, 0xb8a464, 34); FX().debris(c.clone().setY(4), J.M.dWood, 14, 0.25, 9); }
        }
        if (k > 2.5) { this.state = 'fight'; this.cd = 0.5; this.recover(0.5); }
      }
      shedAll() { const J = this.J; this.shed = 2; J.skin.visible = J.skin2.visible = J.skirt.visible = J.pad.visible = false; for (const n of J.flaps) n.visible = false; for (const n of J.train) n.visible = false; J.rags[0].visible = J.rags[3].visible = false; }
      updStun(dt) {
        const T = this.T, lk = this.look, s = (this.stunT -= dt), c4 = this.phase >= 3; Object.assign(T, REST);
        T.drop = 1.5; T.lean = c4 ? 0.95 : 0.6; T.twist = 0.1; T.roll = 0.08; T.hP = 0.55; T.hR = 0.25; T.jaw = 0.7; T.rx = -2.0; T.ry = 1.2; T.rz = 2.9; T.lx = 1.9; T.ly = 1.05; T.lz = 2.8; T.rw = 0.7; T.lw = 0.6; T.cr = c4 ? 1 : 0.4; T.mant = 0.12;
        lk.eyes = 0.1; lk.l2 = this.phase >= 2 ? (Math.random() < 0.3 ? 0.9 : 0.1) : 0; lk.lamp = 0;
        if (Math.random() < dt * 7) FX().sparks(this.partW(this.J.lampJ, U.rand(-0.4, 0.4), U.rand(-0.8, 0.8), 0.2), null, 4, 0xfff0c8, 5);
        if (Math.random() < dt * 1.5) sfx('elecSnap', this.partW(this.J.lampJ, 0, 0, 0.2), 'zone');
        if (s <= 0) { this.state = 'fight'; this.recover(1.1); }
      }
      // ---------------------------------------------------------------- choosing
      choose(dh) {
        const free = !BS.bigFree || BS.bigFree(this);
        const list = BS.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || a.k === 'swipe' || a.k === 'volley') && !(a.k === 'glare' && this.lampOut > 0) && !(a.gap && this.t - (this.lastAt[a.k] ?? -99) < a.gap)), dh);
        if (!list.length) { this.cd = 0.35; return; }
        const wt = (a) => (a.w || 1) * (a.k === this.lastK ? 0.25 : 1) * (a.heavy && BS.heavyMul ? BS.heavyMul() : 1);
        let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0]; for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.startAct(pick); if (pick.k === 'swipe' && this.phase >= 3) this.act.combo = 2;
      }
      startAct(spec) { this.act = Object.assign({ t: 0, step: 0 }, spec); this.lastK = spec.k; this.lastAt[spec.k] = this.t; }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      endAct(quiet) {
        const a = this.act; this.act = null;
        if (a && quiet) BS.callOff(this);
        if (this.hid) this.unhide(); else if (a && a.rug) this.J.rug.visible = false;
        if (this.lash) this.lash.back = 1;
        for (const b of this.boards) if (b.on === 1) { b.on = 0; b.n.visible = false; }
        this.look.beam = 0; if (this.jumpY > 0 || (this.jumpY < 0 && this.state !== 'intro')) this.jumpY = 0; for (const f of this.feet) if (f.lift) { f.lift = 0; this.placeFeet(); }
        if (!quiet) this.cd = NUM.cd[Math.min(2, this.phase - 1)];
      }
      // `end` as the other guardians have it (multiboss.js calls it on a group's guardian that must wait)
      end(cd) { this.endAct(true); this.cd = cd ?? NUM.cd[Math.min(2, this.phase - 1)]; }
      runAct(dt) {
        const a = this.act, rate = (this.rt = this.atkRate()); G.fx.teleK = rate; let done = false; Object.assign(this.T, REST); if (this.phase >= 3) Object.assign(this.T, { drop: 0.55, lean: 0.45, cr: 0.35 });
        const lk = this.look; lk.lamp = this.lampOut > 0 ? 0 : 1; lk.l2 = this.phase >= 2 ? 0.8 : 0; lk.eyes = 0.9; lk.beam = 0;
        try { a.t += dt * rate; done = this['a_' + a.k] ? this['a_' + a.k](a, dt * rate, dt) : true; } finally { G.fx.teleK = 1; }
        if (done && this.act === a) this.endAct(false);
      }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src || 'melee', pos, elem); }
      shove(from, h, v) { const P = Pl(), d = T7.copy(P.pos).sub(from).setY(0); if (d.lengthSq() < 1e-4) d.set(0, 0, 1); P.vel.addScaledVector(d.normalize(), h); P.vel.y = Math.max(P.vel.y, v); }
      fwd(o) { return (o || T0).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      partW(j, x, y, z) { j.updateWorldMatrix(true, false); return V(x, y, z).applyMatrix4(j.matrixWorld); }
      toRoot(p, o) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dx = p.x - this.pos.x, dz = p.z - this.pos.z; return (o || V()).set(dx * c - dz * s, p.y - this.jumpY, dx * s + dz * c); }
      arenaClamp(p) { const w = this.world, m = 4; p.x = clamp(p.x, m, w.W - m); p.z = clamp(p.z, m, (w.arenaD || w.D) - m); return p; }
      // whole floor under a circle (extra's last hall has holes: bossabyss.js; elsewhere the floor is everywhere), and the nearest spot of it
      floorUnder(x, z, r) { const w = this.world; if (!w.tiles || !w.floorBelow) return true; for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!(w.floorBelow(x + dx, 3, z + dz) > -1)) return false; return true; }
      solid(p, r) { if (this.floorUnder(p.x, p.z, r)) return p; for (let d = 2; d <= 30; d += 2) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (this.floorUnder(x, z, r)) { p.x = x; p.z = z; return p; } } p.x = this.pos.x; p.z = this.pos.z; return p; }

      // ---------------------------------------------------------------- the attacks (a.t runs on the attack's own clock, this.rt times real time)
      // sweep: the hand of boards run low across the front, fingertips on the floor (jump it); in the third form the paper arm comes back the other way
      a_swipe(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, fy = this.swingY(a, W), sd = a.n === 2 ? 1 : -1, J = this.J, R = 5.3, X0 = 1.75, X1 = -1.55;
        const put1 = (az, r, y, w) => { if (sd < 0) { T.rx = -Math.sin(az) * r; T.ry = y; T.rz = Math.cos(az) * r + 0.3; T.rw = w; T.rc = 0; } else { T.lx = Math.sin(az) * r; T.ly = y; T.lz = Math.cos(az) * r + 0.3; T.lw = w; T.lc = 0; } };
        T.drop = 1.1; T.lean = 0.52; T.hP = -0.2;
        if (sd < 0) { T.lx = 2.4; T.ly = 1.4; T.lz = 2.6; } else { T.rx = -2.4; T.ry = 1.4; T.rz = 2.6; }
        if (a.t < W) {
          this.face(P.pos, rdt, 2.6); const e = ease(a.t / (W * 0.75));
          T.twist = -sd * 0.6 * e; T.roll = sd * 0.06 * e; T.jaw = 0.3 + 0.3 * e; put1(X0 + 0.45 * e, 5.0, lerp(1.9, 3.3, e) + fy - 1.6 * sst(W - 0.16, W, a.t), 0.3); T.drop = 1.1 + 0.25 * e; T.twist = -sd * 0.8 * e; this.kk = 9;
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, W - a.t, COL.phys, [this.yaw, 2.2]); snd('brCreak', this.partW(J.armR.el, 0, 0, 0)); sfx('attackWind', this.pos.clone().setY(4), true); } else G.fx.teleMove(a.tc, this.pos.clone().setY(0), this.yaw);
          return false;
        }
        const s = (a.t - W) / 0.5;
        if (s <= 1.12) {
          const e = ease(s); this.kk = 50; put1(lerp(X0 + 0.25, X1, e), R, 0.95 + fy, 0.55); T.twist = lerp(-sd * 0.8, sd * 0.85, e); T.roll = -sd * 0.05;
          if (!a.sw) { a.sw = 1; a._sw = null; sfx('whoosh', 0.8, 1.1); snd(sd < 0 ? 'brDrag' : 'brRustle', this.pos.clone().setY(1)); }
          const A = sd < 0 ? J.armR : J.armL, g = A.hand.getWorldPosition(T1), f = A.fing[1].userData.k, t = T2.set(0, -0.6, 0).applyMatrix4(f.matrixWorld); g.lerp(A.el.getWorldPosition(T3), 0.8); t.y = Math.min(t.y, fy + 0.6); // (the forearm and the hand; its fingers bend on the floor)
          if (!a.hitP && s > 0.08 && this.swung(a, g, t, 1.1) && this.swept(a, 0.7)) { a.hitP = true; this.hit(a.dmg, 'melee', t.clone(), null); const q = T4.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize(); P.vel.addScaledVector(T5.set(q.z * sd, 0, -q.x * sd), -9).addScaledVector(q, 5); P.vel.y = Math.max(P.vel.y, 4); sfx('impact', t.clone(), 'wood'); }
          if (Math.random() < 0.6) FX().dust(V(t.x, fy + 0.1, t.z), UP, 0x9a8648, 2);
          return false;
        }
        put1(X1, R - 0.8, 1.3 + fy, 0.4); T.twist = sd * 0.4; this.kk = 6;
        if (a.combo > 1 && (a.n || 1) < a.combo) { a.n = (a.n || 1) + 1; a.t = W * 0.4; a.tc = null; a.hitP = false; a.sw = 0; a._sw = null; return false; }
        return a.t > W + 0.56 + a.rec;
      }
      // slam: both hands up and brought down on the circle; a shock runs out over the floor from it (jump it)
      a_slam(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind;
        if (!a.c) { const d = this.playerDistH() || 1, r = clamp(d, 4.2, 6.6); a.c = V(this.pos.x + (P.pos.x - this.pos.x) / d * r, 0, this.pos.z + (P.pos.z - this.pos.z) / d * r); this.arenaClamp(a.c); a.c.y = this.landY(a.c); a.tc = this.mark(a.c.clone(), a.r, W, COL.phys, 2.6); snd('brCreak', this.pos.clone().setY(6)); sfx('attackWind', this.pos.clone().setY(5), true); }
        const L = this.toRoot(a.c, T6);
        if (a.t < W - 0.16) {
          this.face(a.c, rdt, 3.4); const e = ease(a.t / (W * 0.6)); T.lean = 0.2 - 0.42 * e; T.drop = 0.15 - 0.1 * e; T.hP = -0.35 * e; T.jaw = 0.2 + 0.7 * e; T.rx = lerp(-2.7, -1.1, e); T.ry = lerp(1.75, 8.3, e); T.rz = lerp(1.7, 0.9, e); T.lx = lerp(2.6, 1.1, e); T.ly = lerp(1.9, 8.1, e); T.lz = lerp(1.5, 0.9, e); T.rc = 0.7; T.lc = 0.9; T.rw = -0.3; T.lw = -0.3; this.kk = 9; return false;
        }
        this.kk = 30; T.lean = 0.82; T.drop = 1.15; T.hP = -0.5; T.rx = L.x - 0.65; T.lx = L.x + 0.65; T.ry = T.ly = L.y + 0.75; T.rz = T.lz = L.z - 0.7; T.rw = T.lw = 0.7; T.rc = 0.3; T.lc = 0.5;
        if (a.t < W) return false;
        if (!a.land) {
          a.land = 1; const c = a.c; FX().dust(V(c.x, c.y + 0.2, c.z), UP, 0x9a8648, 26); FX().debris(V(c.x, c.y + 0.4, c.z), this.J.M.dWood, 8, 0.2, 8); VX().nova(c.clone(), 8.5, 0.55 / this.rt, { style: 'shock', dome: false, ground: 0xffd080, lin: true, hw: 0.8 }); if (VX().quake && c.y < 0.2) VX().quake(c.clone(), 3.4, this.fwd(T1).clone());
          sfx('impact', c.clone(), 'wood'); snd('brCrack', c.clone()); sfx('rumble', 0.7, 1.0); Pl().addShake(Math.max(0.15, 0.75 - hd(P.pos, c) * 0.03));
          if (hd(P.pos, c) < a.r && this.felt(c, a.r, 2.6)) { this.hit(a.dmg, 'aoe', c.clone(), null); this.shove(c, 10, 5); a.hitP = true; }
        }
        const s = a.t - W, rf = 8.5 * Math.min(1, s / 0.55), d = hd(P.pos, a.c);
        if (!a.hitP && !a.ring && s < 0.6 && d > a.r && Math.abs(d - rf) < 0.8 && this.over() < 0.6) { a.ring = 1; this.hit(NUM.dmg.slamRing, 'aoe', a.c.clone(), null); P.vel.y = Math.max(P.vel.y, 3); }
        if (s > 0.45) { this.kk = 5; T.lean = 0.5; T.drop = 0.7; }
        return s > a.rec;
      }
      // whip: the paper unrolls from its arm along the line and cracks down on the floor (step out of the line); two or three of them later on
      a_whip(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 0.62 * this.rt, n = this.phase;
        T.lean = 0.12; T.hP = -0.1; T.jaw = 0.4;
        if (a.t < W) {
          const e = ease((a.t - (a.n ? W - LK - 0.3 * this.rt : 0)) / (0.35 * this.rt)); if (!a.tl) this.face(P.pos, rdt, 4.5);
          T.twist = 0.55 * e; T.lx = 2.6 + 0.9 * e; T.ly = 1.9 + 5.4 * e; T.lz = 1.5 - 2.6 * e; T.lw = -0.5; T.lc = 0.9; T.rx = -2.9; T.ry = 2.6; T.rz = 2.8; this.kk = 11;
          if (!a.tl && a.t >= W - LK) {
            const f = T1.copy(P.pos).sub(this.pos).setY(0); if (f.lengthSq() < 0.01) this.fwd(f); f.normalize(); a.dir = f.clone(); a.o = this.pos.clone().setY(0.05); a.e = a.o.clone().addScaledVector(f, a.len); a.fl = this.floorOf(3); a.tl = G.fx.teleLine(a.o, a.e, a.wid, W - a.t, COL.phys); snd('brRustle', this.pos.clone().setY(5)); if (!a.n) sfx('attackWind', this.pos.clone().setY(5), false);
          }
          if (!this.lash || !this.lash.up || this.lash.back) this.lash = { k: 0, back: 0, up: 1, dir: V(0, 0, 1), len: a.len, fl: 0, t: 0 }; return false;
        }
        const s = (a.t - W) / this.rt; this.kk = 28; T.twist = -0.5; T.lx = 0.9; T.ly = 2.5; T.lz = 4.7; T.lw = 0.1; T.lean = 0.45; T.drop = 0.6;
        if (!a.go) { a.go = 1; Object.assign(this.lash, { up: 0, k: 0.02, dir: a.dir.clone(), len: a.len, fl: a.fl, t: 0, o: a.o.clone() }); sfx('whoosh', 0.35, 1.2); }
        if (!a.cr && s > 0.1) {
          a.cr = 1; for (let i = 1; i < 8; i++) FX().dust(a.o.clone().addScaledVector(a.dir, i * 3.2).setY(a.fl + 0.15), UP, 0xb8a464, 4); snd('brCrack', a.o.clone().addScaledVector(a.dir, Math.min(this.playerDistH(), a.len))); Pl().addShake(0.25);
        }
        if (!a.hitP && s > 0.04 && s < 0.2) { const y = P.pos.y - a.fl; if (segDist(P.pos.x, P.pos.z, a.o, a.e) < a.wid / 2 + 0.1 && y < 1.1 && y > -0.9) { a.hitP = true; this.hit(a.dmg, 'melee', P.pos.clone(), null); const side = T5.set(a.dir.z, 0, -a.dir.x), k = (P.pos.x - a.o.x) * side.x + (P.pos.z - a.o.z) * side.z >= 0 ? 1 : -1; P.vel.addScaledVector(side, 7 * k); P.vel.y = Math.max(P.vel.y, 5); } }
        if (s > 0.35 && (a.n || 1) < n) { a.n = (a.n || 1) + 1; a.t = W - LK - 0.3 * this.rt; a.tl = null; a.go = a.cr = 0; a.hitP = false; return false; }
        if (s > 0.35 && this.lash) this.lash.back = 1;
        return a.t > W + 0.35 * this.rt + a.rec;
      }
      // glare: the ribs held open, the light in the chest run up until it burns (a pillar, its flanks, its back are safe; shot out, it stops)
      a_glare(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 1.35 * this.rt, ON = 1.1 * this.rt, lk = this.look, lp = this.partW(this.J.lampJ, 0, 0, 0.3);
        T.lean = -0.12; T.drop = 0.3; T.hP = -0.55; T.jaw = 0.8; T.rx = -1.75; T.ry = 4.7; T.rz = 1.7; T.lx = 1.75; T.ly = 4.6; T.lz = 1.7; T.rc = 0.75; T.lc = 0.8; T.rw = 0.5; T.lw = 0.5; this.kk = 7; lk.eyes = 1.2;
        if (a.t < W) { this.face(P.pos, rdt, 3); lk.lamp = 1 + 0.5 * a.t / W; if (!a.s0) { a.s0 = 1; snd('brCreak', lp); snd('brStart', lp); } return false; }
        if (!a.tc) { a.yw = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z); a.tc = G.fx.telegraph(this.pos.clone().setY(0), GLARE.r, LK, COL.light, [a.yw, GLARE.half]); sfx('plantFoeNet', lp, 'mRingW'); sfx('attackWind', lp, true); }
        this.yaw += U.wrapAngle(a.yw - this.yaw) * Math.min(1, rdt * 9);
        const s = a.t - W - LK;
        if (s < 0) { const q = 1 + s / LK; lk.lamp = 1.5 + 1.8 * q; lk.fl = Math.max(lk.fl, 0.25 + 0.3 * q); lk.stir = 1 + 2 * q; if (Math.random() < rdt * 14 * q) FX().sparks(lp, this.fwd(T1), 2, 0xfff0c8, 4); return false; }
        if (s < ON) {
          if (!a.on) { a.on = 1; a.tk = 0; sfx('zap', lp); sfx('whoosh', 1.0, 1.0); Pl().addShake(0.3); FX().flash(lp, this.J.v.glow, 60, 0.4, 26); a.warn2 = 0; }
          lk.lamp = 3.4; lk.beam = Math.min(1, s / 0.08) * Math.min(1, (ON - s) / 0.15); lk.stir = 3;
          if (this.phase >= 3) { const w = U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - a.yw); a.yw += clamp(w, -0.25 * rdt, 0.25 * rdt); }
          a.tk -= rdt; const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, d = Math.hypot(dx, dz);
          if (a.tk <= 0 && d < GLARE.r && P.pos.y < 6 && Math.abs(U.wrapAngle(Math.atan2(dx, dz) - this.yaw)) < GLARE.half + 0.2 / Math.max(1, d) && G.world.los(lp, P.chestPos())) { a.tk = 0.36; this.hit(a.dmg, 'aoe', lp.clone(), 'fire'); }
          return false;
        }
        lk.lamp = 0.5; T.lean = 0.35; T.hP = 0.3; T.jaw = 0.3; this.kk = 4;
        return s > ON + a.rec;
      }
      // wave: the carpet taken in both hands and shaken: ridges run out through it (jump each)
      a_wave(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, n = this.phase, gap = 0.8 * this.rt;
        T.lean = 0.85; T.drop = 1.2; T.hP = -0.55; T.rx = -1.7; T.lx = 1.7; T.rz = 4.0; T.lz = 4.0; T.rw = T.lw = 0.6; T.rc = T.lc = 0.9;
        if (a.t < W) {
          this.face(P.pos, rdt, 2); const e = ease(a.t / (W * 0.45)), q = ease((a.t - W * 0.62) / (W * 0.34)); T.ry = T.ly = lerp(2.6, 0.75, e) + 0.25 * q; T.rz = T.lz = 4.0 - 1.1 * q; T.lean = 0.85 - 0.2 * q; T.drop = 1.2 + 0.2 * q; T.jaw = 0.2 + 0.6 * q; this.kk = 9;
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), 4, W, COL.phys); snd('brDrag', this.pos.clone()); sfx('attackWind', this.pos.clone().setY(3), true); }
          if (!a.g && a.t > W * 0.6) { a.g = 1; snd('brDrag', this.pos.clone()); } return false;
        }
        const s = a.t - W, i = Math.floor(s / gap), f = (s % gap) / gap; a.wn = a.wn || 0;
        if (a.wn < n && s >= a.wn * gap) { a.wn++; this.launchWave(); }
        this.kk = 22; const up = i < n ? Math.sin(clamp(f / 0.45, 0, 1) * PI) : 0; T.ry = T.ly = 0.85 + 3.2 * up; T.rz = T.lz = 3.3 + 0.9 * up; T.lean = 0.85 - 0.4 * up; T.drop = 1.25 - 0.6 * up; T.jaw = 0.9;
        return s > (n - 1) * gap + 0.45 + a.rec;
      }
      launchWave() {
        const c = this.pos.clone().setY(0); const i = this.waves.findIndex((w) => w && w.r >= 24) >= 0 ? this.waves.findIndex((w) => w && w.r >= 24) : this.waves.length < WAVES ? this.waves.length : 0;
        this.waves[i] = { c, r: 2.2, hit: false, i }; snd('brDrag', c.clone().setY(1)); sfx('whoosh', 0.5, 1.0); sfx('impact', c.clone(), 'stone'); Pl().addShake(0.3); FX().dust(c.clone().setY(0.3), UP, 0x9a8648, 14);
      }
      updWaves(dt) {
        const P = Pl(), SP = 11, RM = 24;
        for (let i = 0; i < WAVES; i++) {
          const w = this.waves[i], n = this.J.waves[i]; if (!w || w.r >= RM) { n.visible = false; n.scale.setScalar(0.01); continue; }
          w.r += SP * dt; n.visible = w.r < RM; n.scale.setScalar(Math.max(0.01, w.r)); this.setRootNode(n, w.c);
          if (this.runs) this.runs(w, w.c, w.r, SP, RM, COL.phys, 1.2, 0.8);
          if (!w.hit && Math.abs(hd(P.pos, w.c) - w.r) < 0.8 && this.over(1.2) < 0.6) { w.hit = true; this.hit(NUM.dmg.wave, 'aoe', w.c.clone(), null); this.shove(w.c, 6, 5); snd('brRustle', P.pos.clone()); }
          if (Math.random() < dt * 20) { const a = Math.random() * TAU; FX().dust(V(w.c.x + Math.sin(a) * w.r, 0.3, w.c.z + Math.cos(a) * w.r), UP, 0x9a8648, 2); }
        }
      }
      // boards: ceiling boards pulled off its back and thrown one after another (out of each circle)
      a_tiles(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, n = this.phase >= 2 ? 4 : 3, gap = 0.5 * this.rt, WN = 0.95 * this.rt; a.m = a.m || 0;
        this.face(P.pos, rdt, 2.5); const s = a.t - W, i = Math.floor(s / gap), f = s < 0 ? 0 : (s % gap) / gap, thr = s >= 0 && i < n ? Math.sin(clamp(f / 0.5, 0, 1) * PI) : 0;
        T.lean = 0.02 + 0.3 * thr; T.hP = -0.2; T.jaw = 0.5; T.twist = 0.35 - 0.6 * thr; T.rx = -1.5; T.ry = lerp(8.0, 6.2, thr); T.rz = lerp(0.6, 4.4, thr); T.rc = 0.5; T.rw = lerp(-0.6, 0.3, thr); T.lx = 2.8; T.ly = 2.6; T.lz = 2.4; this.kk = s < 0 ? 8 : 18;
        if (!a.s0) { a.s0 = 1; snd('brCreak', this.pos.clone().setY(8)); sfx('attackWind', this.pos.clone().setY(6), false); }
        while (a.m < n && s >= a.m * gap) {
          const k = a.m++, c = P.pos.clone(); if (k === 1) c.addScaledVector(T1.copy(P.vel).setY(0).clampLength(0, 8), 0.75); else if (k === 3) c.add(V(U.rand(-4, 4), 0, U.rand(-4, 4))); this.arenaClamp(c); c.y = 0; c.y = this.landY(c);
          const b = this.boards.find((q) => !q.on) || this.boards[0], o = this.partW(this.J.armR.hand, 0, -0.8, 0.2); b.on = 2; b.a.copy(o); b.c.copy(c); b.t = 0; b.T = WN / this.rt; b.r = a.r; b.dmg = a.dmg; b.sp = U.rand(-1, 1); b.n.visible = true; BS.loose(this.mark(c.clone(), a.r, WN, COL.phys, 2.4)); snd('brCrack', o); sfx('whoosh', 0.5, 0.7);
        }
        return s > (n - 1) * gap + 0.4 + a.rec;
      }
      updBoards(dt) {
        const P = Pl();
        for (const b of this.boards) {
          if (b.on !== 2) { if (b.n.visible) b.n.visible = false; continue; }
          b.t += dt; const f = Math.min(1, b.t / b.T), h = Math.min(3.2, Math.max(0.5, 13 - Math.max(b.a.y, b.c.y)) * 0.8); // (thrown up under the ceiling and down)
          T1.lerpVectors(b.a, b.c, f); T1.y = lerp(b.a.y, b.c.y + 0.12, f * f) + Math.sin(f * PI) * h * (1 - f * 0.4);
          Q0.setFromEuler(new THREE.Euler(lerp(2.4 + b.sp, PI / 2 * 5, f), b.sp * 5 * (1 - f), b.sp * 3 * (1 - f))); this.setRootNode(b.n, T1, Q0); b.n.visible = true;
          if (f >= 1) { b.on = 0; b.n.visible = false; const c = b.c; FX().debris(V(c.x, c.y + 0.4, c.z), this.J.M.dTile, 14, 0.34, 8); FX().dust(V(c.x, c.y + 0.2, c.z), UP, 0xc8bc9a, 18); snd('brCrack', c.clone()); sfx('impact', c.clone(), 'stone'); Pl().addShake(Math.max(0.05, 0.3 - hd(P.pos, c) * 0.015)); if (hd(P.pos, c) < b.r && this.felt(c, b.r, 2.4)) { this.hit(b.dmg, 'aoe', c.clone(), null); this.shove(c, 7, 4); } }
        }
      }
      // through the wall: it goes in behind the paper, a shape runs along under it, and it comes out of it onto the circle (then a shock: jump it).
      // Where there is no wall (extra's last hall, an odd room) it goes under its own carpet and comes at you beneath that
      a_wall(a, dt, rdt) {
        const P = Pl(), T = this.T, w = this.world, J = this.J, W = a.wind; a.r2 = (a.r2 || 0) + rdt;
        if (!a.k1) {
          a.k1 = 1; const q = this.wallNear(); a.rug = !q; Object.assign(a, q || {}); a.st = 0; a.r2 = 0; snd('brCreak', this.pos.clone().setY(3)); sfx('attackWind', this.pos.clone().setY(4), true);
        }
        const go = (n) => { a.st = n; a.r2 = 0; };
        if (a.st === 0) {   // gathers itself
          const e = ease(a.r2 / 0.5); T.drop = 0.2 + 1.5 * e; T.lean = 0.3 + 0.25 * e; T.rx = -2.4; T.ry = 1.4; T.rz = 2.2; T.lx = 2.3; T.ly = 1.4; T.lz = 2.0; if (a.rug) T.lean = 0.7 * e; else this.face(a.in, rdt, 6);
          if (a.r2 > 0.55) { a.from = this.pos.clone(); if (a.rug) { J.rug.visible = true; J.rug.scale.set(1, 0.1, 1); snd('brDrag', this.pos.clone()); } else { a.air = clamp(hd(this.pos, a.in) / 26, 0.5, 1.5); a.h = Math.min(4, a.in.arc || 4); sfx('whoosh', 0.8, 1.1); FX().dust(this.pos.clone(), UP, 0x9a8648, 14); } go(1); }
          return false;
        }
        if (a.st === 1) {   // into it
          if (a.rug) { const e = ease(a.r2 / 0.55); this.jumpY = -6.8 * e; T.drop = 1.2; T.lean = 0.7; J.rug.scale.set(1, 0.15 + 0.85 * e, 1); if (Math.random() < 0.6) FX().dust(this.pos.clone().add(V(U.rand(-2, 2), 0.2, U.rand(-2, 2))), UP, 0x9a8648, 3); if (a.r2 > 0.6) { this.hide(true); go(2); } return false; }
          const f = Math.min(1, a.r2 / a.air); this.pos.lerpVectors(a.from, a.in, ease(f)).setY(0); this.jumpY = Math.sin(f * PI) * a.h; T.lean = 0.1; T.drop = 0.3; T.rx = -1.6; T.ry = 7.0; T.rz = 3.4; T.lx = 1.6; T.ly = 7.0; T.lz = 3.4; for (const ft of this.feet) ft.lift = 1; this.kk = 12;
          if (f >= 1) { this.jumpY = 0; this.hide(false, a); const p = a.at.clone().setY(3.2); snd('brTear', p, 0.5); sfx('impact', p, 'wood'); FX().dust(p, a.n, 0xc8bc8a, 24); Pl().addShake(0.35); this.shedSheets(3, p); go(2); }
          return false;
        }
        if (a.st === 2) {   // the shape on its way
          const SP = a.rug ? 10.5 : 13; T.rx = -1.45; T.ry = 4.4; T.rz = 0.6; T.lx = 1.45; T.ly = 4.8; T.lz = 0.6; T.lean = 0; T.drop = 0.1;
          if (a.rug) {
            const to = T1.copy(P.pos).sub(this.pos).setY(0), d = to.length() || 1; if (d > 7.5) { this.pos.addScaledVector(to, Math.min(1, SP * rdt / d)); this.yaw = Math.atan2(to.x, to.z); } this.arenaClamp(this.pos); J.rug.scale.set(1 + 0.04 * Math.sin(this.t * 13), 1 + 0.12 * Math.sin(this.t * 17), 1 + 0.05 * Math.cos(this.t * 11));
            if (Math.random() < rdt * 20) FX().dust(this.pos.clone().add(V(U.rand(-2, 2), 0.3, U.rand(-2, 2))), UP, 0x9a8648, 2); if ((a.dg = (a.dg || 0) - rdt) <= 0) { a.dg = 0.6; snd('brDrag', this.pos.clone()); }
            if ((d <= 8 && a.r2 > 0.9) || a.r2 > 2.6) { a.tgt = true; }
          } else {
            const want = clamp(a.ax ? P.pos.z : P.pos.x, 5, a.len - 5), cur = a.ax ? this.pos.z : this.pos.x; if (a.run === undefined) { let g = want; if (Math.abs(g - cur) < 9) g = clamp(cur + (cur > a.len / 2 ? -11 : 11), 5, a.len - 5); a.run = this.alongWall(a, cur, g); if (Math.abs(a.run - cur) < 5) a.run = this.alongWall(a, cur, clamp(cur - Math.sign(g - cur) * 12, 5, a.len - 5)); }
            const m = clamp(a.run - cur, -SP * rdt, SP * rdt); if (a.ax) this.pos.z += m; else this.pos.x += m; a.hump = (a.hump || 0) + Math.abs(m); this.setBulge(a, 1 + 0.12 * Math.sin(this.t * 19), 2.75 + 0.35 * Math.sin(a.hump * 0.9));
            if (Math.random() < rdt * 10) FX().dust(J.bulge.getWorldPosition(V()).add(V(U.rand(-1.5, 1.5) * (a.ax ? 0 : 1), U.rand(-2, 2), U.rand(-1.5, 1.5) * (a.ax ? 1 : 0))), a.n, 0xc8bc8a, 2); if ((a.dg = (a.dg || 0) - rdt) <= 0) { a.dg = 0.45; snd('brRustle', J.bulge.getWorldPosition(V())); }
            if ((Math.abs(a.run - (a.ax ? this.pos.z : this.pos.x)) < 0.05 && a.r2 > 0.8) || a.r2 > 4) a.tgt = true;
          }
          if (a.tgt) { a.c = this.solid(this.arenaClamp(P.pos.clone().setY(0)), NUM.radius); { const q = BS.leapTo(this, a.c, 3.8); a.c = V(q.x, 0, q.z); a.h = q.arc; } a.WN = 1.12; BS.loose(a.tc = G.fx.telegraph(a.c.clone(), a.r, a.WN * this.rt, COL.phys)); snd('brTear', this.pos.clone().setY(3), 0.6); go(3); }
          return false;
        }
        if (a.st === 3) {   // it swells, bursts out and comes down
          const s = a.r2, q = 0.46; a.from2 = a.from2 || this.pos.clone();
          if (s < q) { const e = easeIn(s / q); if (a.rug) J.rug.scale.set(1 - 0.15 * e, 1 + 1.1 * e, 1 - 0.15 * e); else this.setBulge(a, 1 + 1.5 * e, 2.9 + 0.4 * e); return false; }
          if (!a.out) { a.out = 1; const p = this.pos.clone().setY(3); this.unhide(); J.rug.visible = a.rug; this.yaw = Math.atan2(a.c.x - this.pos.x, a.c.z - this.pos.z) || this.yaw; sfx('monster', p, 'roar', 0.55, 1.1); snd('brTear', p, 0.5); sfx('whoosh', 0.7, 1.2); FX().dust(p, UP, 0xc8bc8a, 24); this.shedSheets(4, p); a.h = Math.min(3.8, a.h || 3.8); Object.assign(this.A, { rx: -1.4, ry: 6.4, rz: 3.2, lx: 1.4, ly: 6.4, lz: 3.2 }); }
          const f = clamp((s - q) / (a.WN - q), 0, 1); this.pos.lerpVectors(a.from2, a.c, f).setY(0); this.jumpY = Math.sin(f * PI) * a.h + (a.rug ? -5 * (1 - f) * (1 - f) : 0); if (a.rug) J.rug.scale.set(1, Math.max(0.05, 1 - f * 2), 1); for (const ft of this.feet) ft.lift = 1; this.kk = 14; T.lean = -0.1 + 0.5 * f; T.drop = 0.2; T.jaw = 1; T.rx = -1.8; T.ry = 7.4 - 2 * f; T.rz = 3.0; T.lx = 1.8; T.ly = 7.4 - 2 * f; T.lz = 3.0;
          if (f < 1) return false;
          this.jumpY = 0; J.rug.visible = false; for (const ft of this.feet) ft.lift = 0; this.groundMove(0, 0, 0, 0, NUM.radius); this.placeFeet(); go(4);
          const c = a.c; VX().nova(c.clone(), 9.5, 0.62 / this.rt, { style: 'shock', dome: false, ground: 0xffd080, lin: true, hw: 0.8 }); if (VX().quake) VX().quake(c.clone(), a.r, this.fwd(T1).clone()); FX().dust(c.clone().setY(0.2), UP, 0x9a8648, 34); FX().debris(c.clone().setY(0.5), J.M.dWood, 12, 0.25, 9); sfx('impact', c.clone(), 'wood'); sfx('rumble', 0.9, 1.1); snd('brCrack', c.clone()); Pl().addShake(0.8); this.look.stir = 3.5;
          if (hd(P.pos, c) < a.r && P.pos.y < 2.4) { a.hitP = true; this.hit(a.dmg, 'aoe', c.clone(), null); this.shove(c, 12, 6); }
        }
        // (landed: the shock of it goes out over the floor)
        T.drop = 1.45; T.lean = 0.7; T.rx = -1.9; T.ry = 1.0; T.rz = 3.2; T.lx = 1.9; T.ly = 0.95; T.lz = 3.2; T.rw = T.lw = 0.7; T.hP = -0.2; this.kk = a.r2 < 0.2 ? 30 : 6;
        { const s = a.r2 * this.rt, rf = 9.5 * Math.min(1, s / 0.62), d = hd(P.pos, a.c); if (!a.hitP && !a.ring && s < 0.66 && d > a.r && Math.abs(d - rf) < 0.8 && this.over(1.6) < 0.6) { a.ring = 1; this.hit(NUM.dmg.wallRing, 'aoe', a.c.clone(), null); P.vel.y = Math.max(P.vel.y, 3); } }
        void w; void W; return a.r2 > a.rec;
      }
      // the wall to go into: of the three without the gate the nearest that is really there { in: where it stands, at: on its face, n: out of it, ax: 1 where it runs along z, len }
      wallNear() {
        const w = this.world, D = w.arenaD || w.D; if (w.final || w.abyssIds || w.tiles || this.hu || !w.raycast) return null; let best = null; const p = this.pos;
        for (const [ax, at0, nx, nz] of [[0, 0, 0, 1], [1, 0, 1, 0], [1, w.W, -1, 0]]) {
          const len = ax ? D : w.W, q = V(ax ? (at0 ? w.W - 9 : 9) : clamp(p.x, 6, len - 6), 3, ax ? clamp(p.z, 6, len - 6) : 9), h = w.raycast(q, V(-nx, 0, -nz), 14); if (!h || h.t < 2 || Math.abs(h.normal.x * nx + h.normal.z * nz) < 0.9) continue;
          const hit = q.clone().addScaledVector(V(-nx, 0, -nz), h.t), ins = V(hit.x + nx * 1.5, 0, hit.z + nz * 1.5), d = hd(p, ins); if (d > 46 || (best && d > best.d)) continue;
          const o = { d, in: ins, at: hit, n: V(nx, 0, nz), ax, len }, c0 = ax ? ins.z : ins.x; if (Math.abs(this.alongWall(o, c0, c0 + 5) - c0) + Math.abs(this.alongWall(o, c0, c0 - 5) - c0) < 7) continue;
          const to = BS.leapTo(this, ins.clone(), 4); if (hd(to, ins) > 0.6) continue; o.in = to; best = o; // (nothing standing in the way of the leap there)
        }
        return best;
      }
      // how far along that wall it can go from c0 toward c1 before its face ends (a corner, a pillar, a door in it)
      alongWall(a, c0, c1) {
        const w = this.world, s = Math.sign(c1 - c0) || 1, n = T6.copy(a.n).negate(), q = T7; let c = c0;
        while ((c1 - c) * s > 0.01) { const x = Math.min(1, Math.abs(c1 - c)) * s, e = c + x + s * 2.3; q.copy(a.at).addScaledVector(a.n, 2.2); if (a.ax) q.z = e; else q.x = e; for (const y of [1.2, 4.6]) { q.y = y; const h = w.raycast(q, n, 3); if (!h || Math.abs(h.t - 2.2) > 0.25) return c; } c += x; }
        return c1;
      }
      setBulge(a, k, y) { const p = T1.copy(a.n).multiplyScalar(-1.42).add(this.pos); p.y = y; Q0.setFromUnitVectors(T2.set(0, 0, 1), a.n); this.J.bulge.visible = true; this.J.bulge.scale.set(1 + (k - 1) * 0.12, 1 + (k - 1) * 0.1, k); this.setRootNode(this.J.bulge, p, Q0); }
      hide(rug, a) { const J = this.J; this.hid = 1; J.body.visible = false; for (const n of J.train) n.visible = false; this.look.lamp = 0; if (rug) { this.jumpY = -2.6; J.rug.visible = true; } else { this.jumpY = -2.2; this.yaw = Math.atan2(a.n.x, a.n.z); this.setBulge(a, 1, 2.8); } }
      unhide() { const J = this.J; this.hid = 0; J.body.visible = true; J.bulge.visible = false; J.rug.visible = false; this.jumpY = 0; if (this.shed < 2) { for (const n of J.train) n.visible = true; } this.placeTrain(); }
      // tubes: a fan of the lit tubes from the ceiling on its back; what they stick in is live for a while (stand between the lines)
      a_volley(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 0.6 * this.rt, last = this.phase >= 3 ? 1 : 0, n = last ? 3 : 5;
        const e = ease(a.t / (W * 0.6)); T.lean = -0.1; T.hP = -0.3; T.jaw = 0.6; T.rx = -1.9; T.ry = lerp(3, 8.0, e); T.rz = 0.8; T.lx = 1.9; T.ly = lerp(3, 7.8, e); T.lz = 0.8; T.rc = T.lc = 0.8; this.kk = 9; this.look.l2 = 1.4;
        if (a.t < W) {
          if (!a.tl) this.face(P.pos, rdt, 4);
          if (!a.tl && a.t >= W - LK) {
            const y0 = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z); a.fl = this.floorOf(3); a.tl = []; a.az = [];
            for (let i = 0; i < n; i++) { const az = y0 + (i - (n - 1) / 2) * 0.28, o = this.pos.clone().setY(0.05), d = V(Math.sin(az), 0, Math.cos(az)); a.az.push(az); const l = G.fx.teleLine(o.clone().addScaledVector(d, 2.4), o.addScaledVector(d, 24), 1.3, W - a.t, COL.tube); if (l && l.v && l.v.visible) { l.v.material.uniforms.uH.value = 2; l.v.scale.y = 2; } a.tl.push(l); }
            snd('brStart', this.pos.clone().setY(8)); sfx('attackWind', this.pos.clone().setY(6), false);
          }
          return false;
        }
        T.lean = 0.5; T.ry = 3.4; T.rz = 4.6; T.ly = 3.4; T.lz = 4.6; this.kk = 24;
        if (!a.go) { a.go = 1; a.az.forEach((az, i) => { const s = this.shots[(this.shotI = ((this.shotI || 0) + 1)) % TUBES], o = this.partW(i < n / 2 ? this.J.armR.hand : this.J.armL.hand, 0, -0.6, 0); s.on = 1; s.o = this.pos.clone().setY(0).addScaledVector(V(Math.sin(az), 0, Math.cos(az)), 2.4); s.p.copy(o); s.az = az; s.d = 0; s.fl = a.fl; s.h0 = o.y; s.hit = false; s.n.visible = true; s.a = i; }); sfx('whoosh', 0.5, 1.1); snd('brRustle', this.pos.clone().setY(4)); }
        if (a.t > W + 0.45 * this.rt && (a.step || 0) < last) { a.step = 1; a.t = W - LK - 0.25 * this.rt; a.tl = null; a.go = 0; return false; }
        return a.t > W + 0.4 + a.rec;
      }
      updShots(dt) {
        const P = Pl(), w = this.world;
        for (const s of this.shots) {
          if (!s.on) { if (s.n.visible) s.n.visible = false; continue; }
          if (s.on === 1) {
            const dx = Math.sin(s.az), dz = Math.cos(s.az), st = 19 * dt; s.d += st; s.a += dt * 16; const k = Math.min(1, s.d / 3.5), y = lerp(s.h0, s.fl + 0.95, ease(k)); T1.set(s.o.x + dx * s.d, y, s.o.z + dz * s.d); s.p.lerp(T1, k < 1 ? Math.min(1, dt * 24) : 1); s.p.y = y;
            const wall = this.real && w.raycast && w.raycast(T2.set(T1.x, s.fl + 0.95, T1.z), T3.set(dx, 0, dz), st + 0.4), out = s.d > 21.5 || T1.x < 1 || T1.z < 1 || T1.x > w.W - 1 || T1.z > (w.arenaD || w.D) - 1;
            if (!s.hit && s.d > 0.8 && Math.hypot(P.pos.x - T1.x, P.pos.z - T1.z) < 0.85 && Math.abs(P.pos.y + 0.9 - (s.fl + 0.95)) < 1.3) { s.hit = true; this.hit(NUM.dmg.tube, 'melee', T1.clone(), 'volt'); }
            Q0.setFromAxisAngle(T4.set(0, 1, 0), s.az); Q1.setFromAxisAngle(T4.set(1, 0, 0), s.a); Q0.multiply(Q1); this.setRootNode(s.n, s.p, Q0);
            if (wall || out || s.hit) {
              s.on = 2; s.t = s.hit ? 0.05 : 2.2; const f = w.floorBelow ? w.floorBelow(T1.x, s.fl + 1.2, T1.z) : 0; if (!(f > -1)) { s.on = 0; s.n.visible = false; continue; }
              s.p.set(T1.x - dx * 0.5, f + 0.75, T1.z - dz * 0.5); FX().sparks(s.p.clone(), null, 8, 0xe8f4ff, 6); snd('brGlass', s.p.clone()); Q0.setFromEuler(new THREE.Euler(0.35 + Math.random() * 0.4, s.az, Math.random() - 0.5)); this.setRootNode(s.n, s.p, Q0); s.q = Q0.clone();
              if (!s.hit) { const [q, r] = BS.poolAt(V(s.p.x, f, s.p.z), 1.6); C().zone(q, r, 2.2, 'shock', NUM.dmg.shock * this.dmgScale, { enemy: true, elem: 'volt', interval: 0.4, flat: true }); }
            }
          } else { s.t -= dt; this.setRootNode(s.n, s.p, s.q); if (Math.random() < dt * 8) FX().sparks(s.p, null, 2, 0xe8f4ff, 4); if (s.t <= 0) { s.on = 0; s.n.visible = false; if (!s.hit) snd('brGlass', s.p.clone()); FX().sparks(s.p.clone(), null, 6, 0xfff0c8, 5); } }
        }
      }
      // rush: on all fours along the line until something stops it (step out of the line); against a wall it is a while getting up
      a_rush(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 0.95 * this.rt; Object.assign(T, CRAWL); T.hP = -0.6; T.jaw = 0.9;
        if (a.t < W) {
          const e = ease(a.t / W); T.drop = 1.15 + 0.35 * e; T.rz = 3.7 - 0.6 * e; T.lz = 3.7 - 0.6 * e; if (!a.tl) this.face(P.pos, rdt, 5); this.look.stir = 2;
          if (!a.tl && a.t >= W - LK) {
            a.yw = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z); a.L = this.runLen(a.yw, 32); const o = (a.from = this.pos.clone().setY(0.05)), d = V(Math.sin(a.yw), 0, Math.cos(a.yw)); a.tl = G.fx.teleLine(o, o.clone().addScaledVector(d, a.L + NUM.radius), a.wid, W - a.t, COL.phys); sfx('monster', this.pos.clone().setY(4), 'snarl', 0.45, 1.3); sfx('attackWind', this.pos.clone().setY(3), true);
          }
          if (a.tl) this.yaw += U.wrapAngle(a.yw - this.yaw) * Math.min(1, rdt * 10); return false;
        }
        if (!a.end) {
          const dx = Math.sin(a.yw), dz = Math.cos(a.yw), st = Math.min(25 * rdt, a.L - (a.d || 0)); this.yaw = a.yw; const x0 = this.pos.x, z0 = this.pos.z, hit = this.groundMove(dx, dz, 1, st, NUM.radius * 0.85); a.d = (a.d || 0) + st; this.mv = 2.2; a.g = (a.g || 0) + rdt * 15;
          const s1 = Math.sin(a.g), s2 = Math.sin(a.g + 1.9); T.rz = 3.9 + 1.6 * s1; T.ry = 1.35 + 1.2 * Math.max(0, Math.cos(a.g)); T.lz = 3.9 + 1.6 * s2; T.ly = 1.3 + 1.2 * Math.max(0, Math.cos(a.g + 1.9)); T.twist = 0.18 * s1; T.drop = 1.0 + 0.2 * s2; this.kk = 24;
          if ((a.fs = (a.fs || 0) - rdt) <= 0) { a.fs = 0.17; sfx('impact', this.pos.clone(), 'wood'); FX().dust(this.pos.clone().setY(0.2), UP, 0x9a8648, 8); Pl().addShake(0.15); }
          if (!a.hitP && hd(P.pos, this.pos) < NUM.radius + 0.35 && (P.pos.x - this.pos.x) * dx + (P.pos.z - this.pos.z) * dz > -1 && P.pos.y < 3.4 && P.pos.y > -0.9) { a.hitP = true; this.hit(a.dmg, 'melee', this.pos.clone().setY(1.5), null); const side = T5.set(dz, 0, -dx), k = (P.pos.x - this.pos.x) * side.x + (P.pos.z - this.pos.z) * side.z >= 0 ? 1 : -1; P.vel.addScaledVector(side, 13 * k); P.vel.y = Math.max(P.vel.y, 6); }
          // (stopped, or turned aside by something put in its way since: it does not slide past it out of its lane)
          const stuck = hit && (Math.hypot(this.pos.x - x0, this.pos.z - z0) < st * 0.35 || Math.abs((this.pos.x - a.from.x) * dz - (this.pos.z - a.from.z) * dx) > 0.4);
          if (stuck || a.d >= a.L - 0.01) { a.end = 1; a.et = 0; a.crash = stuck || a.wallEnd || this.atWall(a.yw); if (a.crash) { const c = this.pos.clone().addScaledVector(V(dx, 0, dz), 2.4).setY(1.6); FX().dust(c, UP, 0xc8bc8a, 30); FX().debris(c, this.J.M.dWood, 14, 0.25, 9); sfx('impact', c, 'wood'); snd('brCrack', c); sfx('rumble', 0.8, 1.1); Pl().addShake(0.7); this.shedSheets(3, c); } }
          return false;
        }
        a.et += rdt; if (a.crash) { const e = ease((a.et - 0.12) / 0.3); T.drop = 1.55; T.lean = lerp(1.05, 0.08, e); T.roll = 0.16; T.hP = lerp(0.5, -0.2, e); T.hR = 0.4; T.jaw = 0.7; T.cr = 1 - 0.7 * e; T.rx = -2.9; T.lx = 2.7; T.ry = 1.1; T.ly = 1.0; T.rz = lerp(4.3, 1.2, e); T.lz = lerp(4.3, 1.4, e); this.look.fl = Math.max(this.look.fl, 0.3); this.kk = a.et < 0.2 ? 24 : 6; } else { T.drop = 1.2; this.kk = 7; }
        return a.et > (a.crash ? 1.5 : 0.55);
      }
      // how far it can run that way: to a wall or a pillar (act.wallEnd: it runs into that one), or to where the floor ends
      runLen(yw, max) {
        const w = this.world, dx = Math.sin(yw), dz = Math.cos(yw), D = w.arenaD || w.D, r = NUM.radius; let L = max;
        for (let d = 1; d <= max; d += 1) { const x = this.pos.x + dx * d, z = this.pos.z + dz * d; if (x < r || z < r || x > w.W - r || z > D - r || !this.floorUnder(x, z, 1.8)) { L = Math.max(0.5, d - 1); break; } }
        // (what the body of it would touch, as groundMove has it; one it already leans on as it sets off holds it once it has been clear of it)
        const q = r * 0.85, touch = (d) => { const x = this.pos.x + dx * d, z = this.pos.z + dz * d; return w.query(x - q, 0.8, z - q, x + q, 6, z + q).some((c) => Math.hypot(x - clamp(x, c.x0, c.x1), z - clamp(z, c.z0, c.z1)) < q - 0.05); };
        let clear = !touch(0); for (let d = 0.25; d <= L; d += 0.25) { if (!touch(d)) clear = true; else if (clear) { L = Math.max(0.5, d - 0.25); if (this.act) this.act.wallEnd = 1; break; } }
        return L;
      }
      atWall(yw) { const w = this.world, D = w.arenaD || w.D, x = this.pos.x + Math.sin(yw) * 2, z = this.pos.z + Math.cos(yw) * 2, r = NUM.radius; return !w.tiles && (x < r || z < r || x > w.W - r || z > D - r); }

      // ---------------------------------------------------------------- the body
      setRootNode(n, p, q) { n.position.copy(this.toRoot(p, T0)); n.position.y = p.y; if (q) { Q1.setFromAxisAngle(UP, -this.yaw); n.quaternion.copy(Q1.multiply(q)); } }
      placeAll() { this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true); this.placeFeet(); this.placeTrain(); for (const h of this.hands) { h.t = 1; h.sw = false; h.p.set(this.T[h.s < 0 ? 'rx' : 'lx'], 1.3, 3.7).applyMatrix4(this.root.matrixWorld); } }
      placeFeet() { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); for (const f of this.feet) { const x = f.s * 0.95, z = 0.15; f.p.set(this.pos.x + x * c + z * s, 0, this.pos.z - x * s + z * c); f.sw = false; f.t = 1; } }
      placeTrain() { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); this.tr.forEach((p, i) => p.set(this.pos.x - s * (1.7 + i * 1.05), 0, this.pos.z - c * (1.7 + i * 1.05))); }
      stepFeet(dt) {
        const sp = 1.9 * Math.max(1, this.speedK) * (this.mv > 1.5 ? 2.1 : 1), sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), wide = this.A.cr > 0.6 ? 1.25 : 0.95, zz = this.A.cr > 0.6 ? -0.25 : 0.15 + this.A.lean * 0.3;
        for (let i = 0; i < 2; i++) {
          const f = this.feet[i], o = this.feet[1 - i], x = f.s * wide, want = T0.set(this.pos.x + x * cs + zz * sn, 0, this.pos.z - x * sn + zz * cs);
          if (f.lift) { f.p.copy(want).addScaledVector(this.fwd(T1), -0.5); f.p.y = Math.max(0, this.jumpY) + 0.35; f.sw = false; f.t = 1; continue; }
          if (f.sw) {
            f.t += dt * sp; f.p.lerpVectors(f.from, f.to, ease(f.t)); f.p.y = Math.sin(Math.min(1, f.t) * PI) * 0.6;
            if (f.t >= 1) { f.sw = false; f.p.copy(f.to); f.p.y = 0; this.footfall(f.p); }
          } else if (!o.sw) {
            const d = hd(f.p, want); if (d > 7) { f.p.copy(want); continue; }
            if (d > (this.mv > 0.05 ? 0.95 : 0.4)) { f.sw = true; f.t = 0; f.from.copy(f.p); f.to.copy(want); if (this.mv > 0.05) { T1.copy(want).sub(f.p).setY(0); if (T1.lengthSq() > 1e-4) f.to.addScaledVector(T1.normalize(), 0.65); } }
          }
        }
      }
      footfall(p) { const P = Pl(), d = hd(P.pos, p); FX().dust(p.clone(), UP, 0x9a8648, 4); if (d < 32) { sfx('impact', p.clone(), 'wood'); if (Math.random() < 0.6) snd(Math.random() < 0.5 ? 'brDrag' : 'brRustle', p.clone()); P.addShake(Math.max(0, 0.16 - d * 0.007)); } }
      // on all fours its hands stand on the floor by turns, as the feet do
      stepHands(dt) {
        const A = this.A, w = (this.hw = damp(this.hw || 0, A.cr > 0.75 && !this.act && !this.dead ? 1 : 0, 7, dt)), sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
        for (let i = 0; i < 2; i++) {
          const h = this.hands[i], o = this.hands[1 - i], n = h.s < 0 ? 'r' : 'l', x = A[n + 'x'], z = A[n + 'z'], want = T0.set(this.pos.x + x * cs + z * sn, A[n + 'y'], this.pos.z - x * sn + z * cs);
          if (w < 0.05) { h.p.copy(want); h.sw = false; continue; }
          if (h.sw) { h.t += dt * 2.6; h.p.lerpVectors(h.from, h.to, ease(h.t)); h.p.y = want.y + Math.sin(Math.min(1, h.t) * PI) * 0.9; if (h.t >= 1) { h.sw = false; this.footfall(T1.copy(h.p).setY(0)); } }
          else { h.p.y = want.y; if (!o.sw && !this.feet[i].sw && hd(h.p, want) > 1.0) { h.sw = true; h.t = 0; h.from.copy(h.p); h.to.copy(want); T1.copy(want).sub(h.p).setY(0); if (T1.lengthSq() > 1e-4 && this.mv > 0.05) h.to.addScaledVector(T1.normalize(), 0.7); } if (hd(h.p, want) > 5) h.p.copy(want); }
        }
        return w;
      }
      legIK() {
        const J = this.J; J.body.updateWorldMatrix(true, false);
        for (let i = 0; i < 2; i++) {
          const L = J.legs[i], f = this.feet[i], v = J.body.worldToLocal(T1.copy(f.p).setY(f.p.y + 0.16)).sub(L.hip.position), roll = Math.atan2(v.x, -v.y), [p1, p2] = ik2(v.z, -Math.hypot(v.x, v.y), 1.55, 1.55);
          L.hip.rotation.set(-p1, 0, roll); L.knee.rotation.x = p1 - p2; L.ank.rotation.set(p2 - J.body.rotation.x - (f.sw ? 0.3 * Math.sin(f.t * PI) : 0) + (f.lift ? 0.5 : 0), 0, -roll - J.body.rotation.z);
        }
      }
      // one arm's hand to a place in the world; the elbow goes the way of pole (in the trunk's frame)
      armIK(R, s, target, wrist, curl, cr) {
        const J = this.J, a = s < 0 ? 2.85 : 2.5, b = s < 0 ? 3.15 : 2.7, D = J.spine.worldToLocal(T1.copy(target)).sub(R.sh.position); let d = D.length(); if (d < 1e-3) { D.set(0, -1, 0); d = 1; } D.divideScalar(d); d = clamp(d, Math.abs(a - b) + 0.5, a + b - 0.04);
        const e = T2.set(s * lerp(0.75, 0.85, cr), lerp(-0.15, 0.75, cr), lerp(-0.85, -0.25, cr)); e.addScaledVector(D, -e.dot(D)); if (e.lengthSq() < 1e-4) e.set(s, 0, 0).addScaledVector(D, -s * D.x); e.normalize();
        const ca = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sa = Math.sqrt(1 - ca * ca), Up = T3.copy(D).multiplyScalar(ca).addScaledVector(e, sa), F = T4.copy(D).multiplyScalar(d).addScaledVector(Up, -a).divideScalar(b), x = T5.crossVectors(D, e).normalize(), y = Up.negate(), z = T6.crossVectors(x, y);
        MB.makeBasis(x, y, z); R.sh.quaternion.setFromRotationMatrix(MB); R.el.rotation.set(Math.atan2(-F.dot(z), -F.dot(y)), 0, 0); R.hand.rotation.set(-wrist, 0, 0);
        for (const f of R.fing) { f.rotation.x = 0.1 + 0.95 * curl; f.userData.k.rotation.x = 0.12 + 1.15 * curl; } if (R.thumb) { R.thumb.rotation.x = 0.7 * curl; R.thumb.userData.k.rotation.x = 0.8 * curl; }
      }
      animate(dt) {
        const T = this.T, A = this.A, J = this.J, P = Pl(), kk = this.kk || 5.5, bk = kk > 15 ? 13 : kk > 7 ? 7 : 5;
        if (this.state !== 'intro' && !this.dead && P) { const want = U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw - A.twist); T.hY = clamp(want, -0.75, 0.75); }
        for (const n of KEYS) A[n] = damp(A[n], T[n], HAND.includes(n) ? kk : n === 'twist' ? Math.max(6, bk) : n === 'jaw' ? 9 : n === 'rw' || n === 'lw' || n === 'rc' || n === 'lc' ? Math.max(8, bk) : bk, dt);
        this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.yaw;
        const sw0 = this.feet[0].sw, sw1 = this.feet[1].sw; this.bob = damp(this.bob || 0, sw0 || sw1 ? 0.14 : 0, 7, dt); this.sway = damp(this.sway || 0, sw0 ? 1 : sw1 ? -1 : 0, 5, dt);
        const by = Math.max(0.55, HIP_Y - A.drop - this.bob); J.body.position.set(this.sway * 0.12, by + this.jumpY, 0); J.body.rotation.set(A.lean * 0.12, 0, A.roll * 0.5 + this.sway * 0.045);
        J.spine.rotation.set(A.lean * 0.88, A.twist, A.roll * 0.5 - this.sway * 0.03);
        J.neck.rotation.x = -0.5 * clamp(A.lean - 0.15, 0, 1.2); J.head.rotation.set(A.hP, A.hY, A.hR); J.jaw.position.y = -0.55 - 0.3 * A.jaw; J.jaw.rotation.x = 0.4 * A.jaw;
        // the ceiling on its back rides on a slack joint, a beat behind the rest
        const v = (A.lean - (this._l0 ?? A.lean)) / Math.max(dt, 1e-3); this._l0 = A.lean; this.mS = (this.mS || 0) + ((A.mant - 0.75 * clamp(A.lean - 0.35, 0, 1) - v * 0.12 - (this.mP || 0)) * 60 - (this.mS || 0) * 7) * Math.min(dt, 0.04); this.mP = clamp((this.mP || 0) + this.mS * Math.min(dt, 0.04), -0.8, 0.35); J.mantle.rotation.set(this.mP, A.mantY, -A.roll * 0.3);
        this.root.updateMatrixWorld(true);
        if (!this.dead && this.state !== 'intro') this.stepFeet(dt); else if (this.state === 'intro') this.placeFeet();
        if (this.state === 'intro' && this.jumpY < 0) for (const f of this.feet) f.p.y = Math.min(0, this.jumpY * 0.9);
        this.legIK();
        const pw = this.stepHands(dt);
        for (const h of this.hands) { const r = h.s < 0, n = r ? 'r' : 'l'; T7.set(A[n + 'x'], A[n + 'y'] + this.jumpY, A[n + 'z']).applyMatrix4(this.root.matrixWorld); if (pw > 0.05) T7.lerp(h.p, pw); this.armIK(r ? J.armR : J.armL, h.s, T7, A[n + 'w'], clamp(A[n + 'c'], 0, 1.2), A.cr); }
        // cloth: the skirt taken up as it sinks, the panels and the drops of paper hanging and swinging behind the way it goes
        const t = this.t, st = Math.min(3, this.look.stir), mv = Math.min(1.5, this.mv);
        J.skirt.scale.set(1 + 0.12 * (1 - by / HIP_Y), clamp(by / HIP_Y, 0.2, 1.05), 1 + 0.12 * (1 - by / HIP_Y));
        J.pans.forEach((p, i) => { const a = p.userData.a, s = 0.03 + 0.05 * st * Math.sin(t * 1.3 + i * 1.9) * 0.5 + 0.1 * mv * (0.5 + 0.5 * Math.sin(t * 5 + i * 2.2)) + (this.jumpY > 0.2 ? 0.25 : 0); p.rotation.set(-Math.cos(a) * s, 0, Math.sin(a) * s); });
        J.flaps.forEach((p, i) => { const a = p.userData.a, s = clamp(Math.cos(a) * A.lean * 0.8, 0, 0.9) + 0.04 + 0.045 * st * (1 + Math.sin(t * 1.7 + i * 2.3)) * 0.6 + 0.08 * mv * Math.max(0, Math.sin(t * 5.3 + i)); p.rotation.set(-Math.cos(a) * s, 0, Math.sin(a) * s); });
        this.root.updateMatrixWorld(true);
        J.rags.forEach((g, i) => { g.parent.getWorldQuaternion(Q1).invert(); Q0.setFromEuler(E0.set(0.14 * st * Math.sin(t * 2.1 + i * 1.7) * 0.6, this.yaw + i * 0.6 * (i % 2 ? 1 : -1), 0.1 * Math.sin(t * 2.7 + i))); g.quaternion.copy(Q1.multiply(Q0)); });
        J.dang.forEach((g, i) => { g.parent.getWorldQuaternion(Q1).invert(); Q0.setFromEuler(E0.set(0.12 * st * Math.sin(t * 2.4 + i * 2) * 0.7 + 0.12 * mv * Math.sin(t * 5 + i), this.yaw, 0.14 * Math.sin(t * 1.9 + i * 1.3))); g.quaternion.copy(Q1.multiply(Q0)); });
        this.updTrain(dt); this.drawLash();
        const b = this.look; J.beam.visible = b.beam > 0.01; J.beam.position.set(0, 0, 0);
        J.sig.position.set(b.lamp, b.eyes, b.l2); J.sig2.position.set(b.beam, this.shed, this.lampOut > 0 ? 1 : 0); J.sig3.position.set(b.stir, b.fl, this.fallN || 0);
      }
      updTrain() {
        const J = this.J, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); let px = this.pos.x - sn * 0.7, pz = this.pos.z - cs * 0.7;
        for (let i = 0; i < this.tr.length; i++) {
          const p = this.tr[i], dx = p.x - px, dz = p.z - pz, d = Math.hypot(dx, dz) || 1, L = i ? 1.05 : 1.0; if (d > L || d < L * 0.7) { p.x = px + dx / d * L; p.z = pz + dz / d * L; }
          const n = J.train[i], y = Math.atan2(px - p.x, pz - p.z); p.y = 0; Q0.setFromAxisAngle(UP, y); this.setRootNode(n, p, Q0); px = p.x; pz = p.z;
        }
      }
      // the lash: a chain of lengths of paper from the hand: gathered up behind it, run out along its line, drawn in again
      updLash(dt) { const l = this.lash; if (!l) return; if (l.back) { l.k -= dt * 3.4; if (l.k <= 0) this.lash = null; } else if (l.up) l.k = Math.min(1, l.k + dt * 2.6); else { l.t += dt; l.k = Math.min(1, l.t / 0.1); } }
      drawLash() {
        const l = this.lash, R = this.J.rib, N = R.length; if (!l) { if (R[0].visible) for (const n of R) n.visible = false; return; }
        const h = this.partW(this.J.armL.hand, 0, -0.9, 0), at = (q, o) => {
          if (l.up) { const len = 7.5 * l.k, b = q * len, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), w = Math.sin(b * 1.5 - this.t * 7) * 0.45 * q; return o.set(h.x - sn * b * 0.75 + cs * w, Math.max(0.3, h.y + Math.sin(q * 2.6) * 1.5 - b * b * 0.09), h.z - cs * b * 0.75 - sn * w); }
          const reach = l.len * l.k, tx = l.o.x + l.dir.x * reach, tz = l.o.z + l.dir.z * reach, s = clamp((this.t2(l) - q * 0.05) / 0.1, 0, 1), drop = l.back ? 1 : s, hx = lerp(h.x, tx, q), hz = lerp(h.z, tz, q), y0 = lerp(h.y, l.fl + 0.12, sst(0, 0.32, q)), arc = (1 - drop) * Math.sin(q * PI) * 3.2; return o.set(hx, y0 + arc + 0.1 * Math.abs(Math.sin(q * 19 + this.t * 9)) * (l.back ? 1 : 0.6), hz);
        };
        const a = T1, b = T2; at(0, a);
        for (let i = 0; i < N; i++) {
          at((i + 1) / N, b); const n = R[i], z = T3.copy(b).sub(a), len = Math.max(0.02, z.length()); z.divideScalar(len); const x = T4.crossVectors(UP, z); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize(); const y = T5.crossVectors(z, x); MB.makeBasis(x, y, z); Q0.setFromRotationMatrix(MB); this.setRootNode(n, a, Q0); n.scale.set(1, 1, len / 1.0); n.visible = true; a.copy(b);
        }
      }
      t2(l) { return l.t; }
      shedSheets(n) { this.fallN = (this.fallN || 0) + n; }
      // ---------------------------------------------------------------- what every page works out for itself (a guest's copy too: it has the joints)
      updateHits() {
        this.readLooks(); super.updateHits();
        // under the paper of a wall or the carpet: what a shot hits is the shape itself
        const J = this.J, bu = J.bulge.visible, ru = J.rug.visible && !J.body.visible;
        if (this.main && (bu || ru)) {
          const n = bu ? J.bulge : J.rug, L = this.main.hitW; L.forEach((h, i) => { const a = i * 2.4, r = i ? (i < 6 ? 0.8 : 1.35) : 0; h.w.set(Math.cos(a) * r, bu ? Math.sin(a) * r * 1.25 : 0.35, bu ? 0.15 : Math.sin(a) * r).applyMatrix4(n.matrixWorld); if (h.r0 === undefined) h.r0 = h.r; h.r = 0.9; });
          this.main.centerRef.copy(L[0].w); this.main.pos.copy(L[0].w); this.main.pos.y -= this.main.height * 0.5; this._hidH = 1; for (const h of this.lamp.hitW) h.w.y = -20;
        } else if (this._hidH) { this._hidH = 0; for (const h of this.main.hitW) if (h.r0 !== undefined) h.r = h.r0; }
      }
      // the light of its own hall lies in the colours of what is drawn there (field_backroom.js): what it lifts of the wall or the floor takes
      // the colour of that place on. what 0: paper at (x, y, z) turned to (nx, nz); 1: carpet at (x, z), y metres round it
      hallLit(c, what, x, y, z, nx, nz) { Lodger.lit(G.world, this.J, c, what, x, y, z, nx, nz); }
      static lit(w, J, c, what, x, y, z, nx, nz) {
        const T = G.Backroom && G.Backroom.T; if (!T || !w || !w._brL || !(J.worn && J.worn[what])) return;
        if (!what) { const l = Math.hypot(nx, nz) || 1; c.setRGB(...T.lightOn(w, x + nx / l * 0.5, y, z + nz / l * 0.5, nx / l, nz / l)); return; }
        const n = y > 1 ? 8 : 1, o = [0, 0, 0]; for (let i = 0; i < n; i++) { const a = i * 0.7854, q = T.lightAt(w, x + (n > 1 ? Math.cos(a) * y : 0), z + (n > 1 ? Math.sin(a) * y : 0)); for (let k = 0; k < 3; k++) o[k] += q[k] / n; }
        c.setRGB(o[0], o[1], o[2]);
      }

      readLooks() {
        // one of a group wears the look of its place in it (here and on a guest's page alike: BS.place gives both the place), unless told otherwise
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && BS.list && BS.list.filter(Boolean).length > 1) { this._vI = this.mbI; this.variant = this.mbI % VARS.length; applyVariant(this.J, this.variant); }
        const J = this.J, M = J.M, now = performance.now() / 1000, dt = Math.min(0.1, now - (this._lt || now)); this._lt = now;
        const lamp = J.sig.position.x, eyes = J.sig.position.y, l2 = J.sig.position.z, beam = J.sig2.position.x, out = J.sig2.position.z > 0.5, stir = J.sig3.position.x, fl = J.sig3.position.y, falls = Math.round(J.sig3.position.z), seen = J.body.visible;
        // a tube that is failing: it drops out for a moment at a time
        const bz = Math.sin(now * 37) * Math.sin(now * 23.3 + 1) * Math.sin(now * 6.1), f = (fl > 0.03 && 0.5 + 0.5 * bz < fl * 0.62 ? 0.12 : 1) * (0.97 + 0.03 * Math.sin(now * 90)), on = out ? 0 : lamp * f;
        // (the glare head on: its sheets lie one behind another before an eye that stands in them, and all there would be is white)
        let inB = 0; if (beam > 0.01) { const e = G.camera.position, m = this.root.matrixWorld.elements; inB = sst(GLARE.half + 0.3, GLARE.half - 0.04, Math.abs(U.wrapAngle(Math.atan2(e.x - m[12], e.z - m[14]) - this.root.rotation.y))); }
        const c = M.lampC; M.lamp.color.copy(c).multiplyScalar(0.07 + Math.min(on, 3.4 - 1.7 * inB) * 1.75); M.tube.color.copy(c).multiplyScalar(2.1); M.lamp2.color.copy(c).multiplyScalar(0.07 + l2 * 1.3 * (Math.sin(now * 31) * Math.sin(now * 4.3) > 0.72 ? 0.2 : 1));
        J.tubesIn.visible = on > 0.4 && J.pane.visible; J.halo.visible = on > 0.03; M.halo.opacity = 0.2 + 0.16 * Math.min(3.4, on) + (on > 0 ? 0 : 0.2);
        M.eye.color.copy(c).multiplyScalar(eyes * 0.9); M.eye.opacity = Math.min(1, eyes); for (const e of J.eyes) e.visible = eyes > 0.02;
        M.beam.opacity = beam * lerp(0.42, 0.12, inB) * (0.9 + 0.1 * Math.sin(now * 70)); if (inB > 0) M.halo.opacity *= 1 - 0.6 * inB;
        this.uT = (this.uT || 0) + dt * (0.5 + 0.6 * stir); for (const n of ['paper', 'under', 'carpet']) { const u = M[n].userData.u; if (u) { u.uT.value = this.uT; u.uSw.value = (n === 'carpet' ? 0.4 : 0.8) * (0.5 + 0.7 * stir); } }
        if (J.bulge.visible) { const e = J.bulge.matrixWorld.elements, l = Math.hypot(e[0], e[2]) || 1; M.press.userData.u.uOff.value.set((e[12] * e[0] + e[14] * e[2]) / l / J.wallP, e[13] / J.wallP); this.hallLit(M.press.color, 0, e[12], e[13], e[14], e[8], e[10]); }
        if (J.rug.visible) { const e = J.rug.matrixWorld.elements; this.hallLit(M.heap.color, 1, e[12], 0, e[14]); }
        if (!this.real) return;
        const L = this.light; J.lampJ.getWorldPosition(L.pos); L.pos.addScaledVector(T0.set(Math.sin(this.root.rotation.y), 0, Math.cos(this.root.rotation.y)), 1.0); L.color.setHex(J.v.glow); L.intensity = seen && !this._off ? (on * 11 + beam * 26 + l2 * 1.5) / (G.LIGHT_K || 1) : 0; L.range = 16 + 6 * beam;
        if (on > 0.25 && seen && !this.dead) { sfx('elecHum', 'fbbr' + (this.mbI | 0), 'zone', L.pos, 0.25 + 0.4 * Math.min(2, on)); this._hm = 1; } else if (this._hm) { this._hm = 0; sfx('elecHumStop', 'fbbr' + (this.mbI | 0), 0.15); }
        // the ridges in the carpet, and the ring that tells where to jump
        for (let i = 0; i < this.ridge.length; i++) {
          const n = J.waves[i], m = this.ridge[i], r0 = n.visible ? n.scale.x : 0, r = this.ringAt(i, n, r0 > 0.5 ? r0 : 0, COL.phys, 0.8, 24); m.visible = r > 0.5; if (!m.visible) continue;
          const u = m.material.userData.u; n.getWorldPosition(T0); m.position.set(T0.x, 0, T0.z); u.uR.value = r; u.uK.value = Math.min(1, (r - 1.6) * 0.9) * (1 - sst(20, 24, r)); if (!J.rug.visible) this.hallLit(M.heap.color, 1, T0.x, r, T0.z);
        }
        this.updFalls(dt, falls);
      }
      // paper that has come away: as many sheets as the count has gone up by, and one for each drop that has gone from its body
      updFalls(dt, n) {
        const J = this.J, w = this.world; let add = this._fn === undefined ? 0 : clamp(n - this._fn, 0, 8); this._fn = n;
        const src = J.bulge.visible ? J.bulge : J.body, drop = (node, i) => { const was = this['_v' + i]; this['_v' + i] = node.visible; if (was && !node.visible) this.fallFrom(node); };
        J.flaps.forEach((q, i) => drop(q, i)); drop(J.skin, 20); drop(J.skin2, 21); drop(J.pad, 22);
        while (add-- > 0) this.fallFrom(src);
        for (const f of this.falls) {
          if (!(f.t > 0)) continue; f.t -= dt; const m = f.m;
          if (m.position.y > f.y + 0.05) {
            f.ph += dt * 3.1; const s = Math.sin(f.ph); f.v.multiplyScalar(1 - Math.min(1, dt * 1.6)); f.v.y = Math.max(-2.3, f.v.y - dt * 6); m.position.x += (f.v.x + Math.cos(f.a.y) * s * 1.5) * dt; m.position.z += (f.v.z + Math.sin(f.a.y) * s * 1.5) * dt; m.position.y += f.v.y * (0.55 + 0.45 * Math.abs(s)) * dt; m.rotation.set(-PI / 2 + s * 0.75 + f.a.x * Math.max(0, f.t - 6), f.a.y + s * 0.2, f.a.z);
            if (m.position.y <= f.y + 0.05) { m.position.y = f.y + 0.05; m.rotation.set(-PI / 2, 0, f.a.z); if (w.floorBelow && !(w.floorBelow(m.position.x, 1, m.position.z) > -1)) f.t = 0.01; }
          }
          const k = Math.min(1, f.t / 0.8); m.scale.setScalar(f.k * Math.max(0.01, k)); if (f.t <= 0) m.visible = false;
        }
      }
      fallFrom(node) { let f = this.falls.find((q) => !(q.t > 0)); if (!f) f = this.falls.reduce((a, b) => (a && a.t < b.t ? a : b), null); if (!f) return; const p = node.getWorldPosition(T0), a = Math.random() * TAU; f.t = 7 + Math.random() * 2; f.k = 0.6 + Math.random() * 0.6; f.y = 0; f.ph = Math.random() * TAU; f.a.set((Math.random() - 0.5) * 1.5, a, Math.random() * TAU); f.v.set(Math.cos(a) * 4, 2.5 + Math.random() * 2, Math.sin(a) * 4); f.m.position.set(p.x + Math.cos(a) * 1.4, Math.max(1.2, p.y + (Math.random() - 0.3) * 2), p.z + Math.sin(a) * 1.4); f.m.visible = true; }
      // ---------------------------------------------------------------- the fall
      // the pose taken back from the joints as they stand (a guest's copy is posed by the host's snapshots and falls on its own from here)
      adoptPose() {
        const J = this.J, A = this.A; this.root.updateMatrixWorld(true); this.pos.set(this.root.position.x, 0, this.root.position.z); this.yaw = this.root.rotation.y;
        this.jumpY = clamp(J.body.position.y - HIP_Y, 0, 6); A.drop = clamp(HIP_Y - J.body.position.y, 0, 1.6); A.lean = J.spine.rotation.x / 0.88; A.twist = J.spine.rotation.y; A.roll = J.spine.rotation.z / 0.5; A.hP = J.head.rotation.x; A.hY = J.head.rotation.y; A.hR = J.head.rotation.z; A.jaw = clamp(J.jaw.rotation.x / 0.4, 0, 1.2);
        for (const [n, R] of [['r', J.armR], ['l', J.armL]]) { R.hand.getWorldPosition(T5); this.toRoot(T5, T6); A[n + 'x'] = T6.x; A[n + 'y'] = Math.max(0.6, T6.y); A[n + 'z'] = T6.z; A[n + 'w'] = -R.hand.rotation.x; A[n + 'c'] = clamp((R.fing[0].rotation.x - 0.1) / 0.95, 0, 1.2); }
        this.shed = Math.round(J.sig2.position.y); this.fallN = Math.round(J.sig3.position.z); A.cr = this.shed >= 2 ? 1 : 0; Object.assign(this.T, A);
        for (const f of this.feet) { f.L.ank.getWorldPosition(f.p); f.p.y = 0; f.sw = false; f.lift = 0; } this.hw = 0; this.tr.forEach((p, i) => { J.train[i].getWorldPosition(p); });
        J.body.visible = true; J.bulge.visible = J.rug.visible = false; J.mantle.position.set(0, 2.75, -0.85); if (this.shed < 2) for (const n of J.train) n.visible = true; this._placed = 1;
      }
      kill() {
        super.kill(); this.adoptPose(); const jy = this.jumpY; this.endAct(true); this.jumpY = jy; this.hid = 0; this.state = 'dead'; this.lash = null; this.waves = []; for (const n of [...this.J.waves, ...this.J.tile, ...this.J.fly]) n.visible = false; for (const s of this.shots) s.on = 0; for (const b of this.boards) b.on = 0;
        this._dj = this.jumpY; Object.assign(this.look, { lamp: 1, beam: 0, fl: 1.2, eyes: 0.8, stir: 3 }); this.lampOut = 0; this.J.pane.visible = true; snd('brTear', this.pos.clone().setY(5), 0.9); snd('brCreak', this.pos.clone().setY(4));
      }
      // the paper comes off it drop by drop, the frame stands bare a moment and folds, the light goes last
      updateDeath(dt) {
        if (this.hu) return this.quietDeath(dt);
        const k = (this.deathT += dt), J = this.J, T = this.T, lk = this.look, P = Pl(), q = ease(k / 0.5); this.t += dt; this._dt = dt; this.mv = 0; this.kk = 6; Object.assign(T, REST); this.jumpY = Math.max(0, this._dj - k * k * 14);
        lk.stir = 3; lk.beam = 0; lk.l2 = k < 2.2 && Math.random() < 0.6 ? 0.6 : 0; lk.eyes = Math.max(0, 0.8 - k * 0.35); lk.fl = k < 3.9 ? 0.5 + 0.3 * Math.sin(k * 3) : 1.6; lk.lamp = k < 4.5 ? 1 - 0.1 * k : 0;
        if (k < 2.7) {
          T.drop = 0.35; T.lean = -0.08 * q; T.hP = -0.5 * q; T.jaw = 1.1 * q; T.rx = -3.2; T.ry = 3.6; T.rz = 1.2; T.lx = 3.1; T.ly = 3.4; T.lz = 1.2; T.twist = 0.1 * Math.sin(k * 9); T.hR = 0.14 * Math.sin(k * 11); this.kk = 5;
          const n = Math.floor(k / 0.19), G0 = [...J.flaps, J.skin2, J.pad, J.skin, J.skirt]; while ((this._dn || 0) <= n && (this._dn || 0) < G0.length) { const g = G0[this._dn || 0]; this._dn = (this._dn || 0) + 1; if (g.visible) { g.visible = false; this.shedSheets(1); if (this._dn % 2) snd('brTear', this.pos.clone().setY(5), 0.4); else snd('brRustle', this.pos.clone().setY(4)); } }
        } else {
          const e = easeIn((k - 2.7) / 1.0); T.drop = 0.35 + 1.95 * e; T.lean = -0.08 + 1.35 * e; T.roll = 0.25 * e; T.hP = 0.8 * e; T.hR = 0.5 * e; T.jaw = 1.0; T.rx = -2.6; T.ry = 1.0; T.rz = 2.8; T.lx = 2.4; T.ly = 0.9; T.lz = 2.9; T.cr = 0.7; T.mant = 0.35 * e; T.rc = T.lc = 0.7; this.kk = 5 + 8 * e;
          if (!this._d1) { this._d1 = 1; snd('brCreak', this.pos.clone().setY(3)); for (const n of J.train) n.visible = false; for (const g of J.pans) g.visible = false; snd('brDrag', this.pos.clone()); }
          if (!this._d2 && k > 3.65) { this._d2 = 1; const c = this.pos.clone().setY(0.4); FX().dust(c, UP, 0xb8a464, 40); FX().debris(c.clone().setY(1.5), J.M.dWood, 16, 0.3, 8); FX().debris(c.clone().setY(2), J.M.dTile, 12, 0.3, 7); FX().smoke(c.clone().setY(1), 16, 3, 0xa89a78, 1.0, 2.4); sfx('impact', c.clone(), 'wood'); sfx('impact', c.clone(), 'metal'); snd('brCrack', c.clone()); sfx('rumble', 1.4, 1.1); P.addShake(Math.max(0.2, 0.8 - this.playerDistH() * 0.02)); this.shedSheets(4); }
          if (!this._d3 && k > 4.45) { this._d3 = 1; const p = this.partW(J.lampJ, 0, 0, 0.3); FX().sparks(p, null, 18, 0xfff0c8, 7); snd('brGlass', p); sfx('elecSnap', p, 'arc'); }
        }
        this.animate(dt); this.readLooks();
        if (k > 5.3) {
          this._off = 1; const c = this.pos.clone().setY(1); FX().dust(c, UP, 0xb8a464, 44); FX().smoke(c, 22, 3.4, 0xa89a78, 1.2, 2.2); FX().debris(c, J.M.dWood, 14, 0.3, 6); FX().debris(c, J.M.dTile, 10, 0.3, 6); snd('brCrack', c.clone()); sfx('rumble', 0.9, 0.9); P.addShake(0.4);
          this.dispose(); BS.active = null; BS.defeated(this); return true;
        }
        return false;
      }
      // the codex: it stands there, breathing
      showPose() { this.state = 'fight'; this.idlePose(); Object.assign(this.A, this.T); }
    }
    const E0 = new THREE.Euler();
    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn; onto: how high
    // a floor it gets to, ontoLow: its shock or its line there: bosses.js)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'swipe', wind: 1.05, r: 8, dmg: D.sweep, max: 7.6, w: 2.4, rec: 0.5, combo: 1, onto: 2.2 },
      { k: 'slam', wind: 1.35, r: 3.3, dmg: D.slam, max: 10.5, w: 2.1, rec: 0.95, onto: 2.4, ontoLow: 1.6 },
      { k: 'whip', wind: 1.35, dmg: D.whip, len: 22, wid: 2.6, min: 4.5, max: 20, w: 2.0, rec: 0.6, onto: 3 },
      { k: 'glare', wind: 1.1, dmg: D.glare, min: 3, max: 16, w: 1.6, rec: 0.8, gap: 12, heavy: 1, onto: 5.5 },
      { k: 'wave', wind: 1.2, dmg: D.wave, max: 24, w: 1.5, rec: 0.7, gap: 8, onto: 1.2 },
      { k: 'tiles', wind: 0.9, r: 2.6, dmg: D.tile, min: 5, w: 1.8, rec: 0.7, onto: 99 },
      { k: 'wall', wind: 1.0, r: 4.2, dmg: D.wall, min: 5, w: 1.3, rec: 1.2, gap: 16, heavy: 1, onto: 2.2, ontoLow: 1.6 },
      { k: 'volley', wind: 1.15, dmg: D.tube, min: 6.5, max: 26, w: 1.7, rec: 0.6, phase: 2, onto: 3 },
      { k: 'rush', wind: 1.35, dmg: D.rush, wid: 5, min: 5, w: 1.9, phase: 3, onto: 3 },
    ];
    BS.CLS[ID] = Lodger;
    // in a group: its two plain moves are the sweep and the tubes (multiboss.js), it may stand two or three together, and its shapes are warmed with the hall's
    { const mo = BS.multiOk; if (mo) BS.multiOk = (id) => id === ID || mo(id); }
    // (a model on its own - the codex, by whose box it is framed and measured - goes without what is not shown of it, unless whole)
    let whole = false;
    { const W = G.Warm, lk = W && W.lateKit; if (lk) W.lateKit = function () {
      const kit = lk.apply(this, arguments);
      try {
        const GM = G.game, ids = (GM && GM.bossIds) || [];
        if (kit && GM.stage === 'boss' && ids.includes(ID)) { whole = true; const m = BS.buildModelOnly(ID, 5); if (m && m.root) { m.root.traverse((o) => { o.visible = true; o.frustumCulled = false; }); const r = new THREE.Mesh(ridgeGeo(), ridgeMat(m.boss && m.boss.J ? m.boss.J.M : makeMats())); r.frustumCulled = false; m.root.add(r); kit.add(m.root); } }
      } catch (e) { if (W.log) console.warn('warm kit fb_backroom', e); }
      whole = false;
      return kit;
    }; }
    if (BS.buildModelOnly) { const bm = BS.buildModelOnly; BS.buildModelOnly = function () { const m = bm.apply(this, arguments); if (m && m.boss instanceof Lodger) { try { m.boss.showPose(); if (!whole) { const off = []; m.root.traverse((o) => { if (!o.visible) off.push(o); }); for (const o of off) o.removeFromParent(); } } catch (e) { console.error(e); } } return m; }; }

    // ---------------------------------------------------------------- the hall: the carpet heaped up where it will get up from
    const LG = G.LevelGen, lb = LG && LG.boss;
    if (lb && !lb._fbBack) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try {
          const ids = Array.isArray(bossId) ? bossId : [bossId];
          if (w && w.group && ids.includes(ID) && w.arenaCenter && !w.final && !w.abyssIds) { // (not in extra's last hall of falling tiles: bossabyss.js)
            const n = ids.length, sp = SPREAD[n] || [0]; w.fbBackProps = [];
            ids.forEach((id, i) => {
              if (id !== ID) return; const g = new THREE.Group(), J = buildBody(g); wearHall(J, w); applyVariant(J, n > 1 ? i % VARS.length : 0); J.body.visible = false; for (const q of J.train) q.visible = false; J.rug.visible = true; J.rug.scale.set(0.9, 0.45, 0.9);
              g.position.set(w.arenaCenter.x + (sp[i] || 0), 0, w.arenaCenter.z - 8); w.group.add(g); w.fbBackProps.push(g); Lodger.lit(w, J, J.M.heap.color, 1, g.position.x, 0, g.position.z);
            });
          }
        } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbBack = true;
    }
  }
  G.FBossBackroom = { NUM, VARS, buildBody, applyVariant, GLARE };
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
