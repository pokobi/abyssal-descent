'use strict';
// The guardian of the library, 禁書庫の司書 (THE LAST LIBRARIAN): a woman twice as tall as a door, in a robe that hides that she has no feet, with a
// written cloth tied over her eyes, a bookcase strapped to her back and arms so long that her fingers brush the floor. She does not see: she listens.
//  - on her breast hangs the great catalogue, open a hand's breadth, lit from within: that is where it hurts;
//  - body, arms, fingers, hair and what she carries are skinned to one table of bones, worked out on every page from a handful of joints (rigUp). Only
//    the joints are sent to the others; what a guest must see of her state rides on the signal joints (sig, sig2, sig3);
//  - the robe from the hip down is cloth worked out on every page: its hem lies on the floor and is dragged after her.
(function () {
  const ID = 'fb_library', FIELD = 'library';
  // ---- the entry (the codex, the boss bar)
  const DEF = {
    id: ID, name: '禁書庫の司書', title: 'THE LAST LIBRARIAN', icon: '📖', field: true,
    desc: '目隠しをした長身の司書。本棚を背負い、床まで届く腕で書架の間を音もなく滑る。足音も銃声も聞き逃さない。',
    mech: ['胸に吊った大目録が弱点（+40%）', '大目録を壊すと怯み', 'ページを放つ間は大目録が開いて被ダメージ+80%', '静粛の間は走らず撃たない', '薙ぎ払いは跳ぶ', 'ページの刃は列の間へ', '本棚の将棋倒しは線から横へ', '第3形態は目隠しが裂ける（+15%）'],
  };
  if (G.BOSSES && !G.BOSSES.some((b) => b.id === ID)) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
  if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['fire', 'volt'];
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {})[FIELD] = ID; } // (its field's guardian, every time: runplan.js R.fixedBoss)

  // ---- the numbers, in one place (base health and blows at the middle tier's measure: 4550 / 23)
  const NUM = {
    hp: 4550,
    bookHp: 0.05,          // the catalogue's own health, a share of the guardian's
    bookLeak: 1,           // what a shot on it also takes from the guardian (times mul.book)
    stun: 2.6,             // the catalogue torn open: bent double for this long
    shut: 14,              // and shut for this long
    dmg: { sweep: 26, slam: 30, slamRing: 16, page: 15, shelf: 28, hush: 22, whirl: 23, blade: 14, gaze: 10, rush: 29 },
    mul: { book: 1.4, bookOpen: 1.8, limb: 0.8, bare: 1.15, stun: 1.3 },
    speed: 2.7, turn: 1.7, range: 6.5, radius: 2.3,
    cd: [1.0, 0.8, 0.65],
    p2: 2 / 3, p3: 1 / 3,
  };
  // ---- the three looks (a group of two or three in the extra wears them: setVariant): the robe / the paper / the cloth over the eyes / leather / the light / its rim
  const VARS = [
    { robe: '#3a4763', paper: '#d8c79c', linen: '#fff6e0', leather: '#8a6a4c', light: '#7dffb4', glow: 0x6dffa8, rim: [0.34, 0.50, 0.46], ink: '#0b0d12' },   // ink blue, a green reading lamp
    { robe: '#74242a', paper: '#c79f62', linen: '#e6cfa0', leather: '#7a4a2c', light: '#ffc061', glow: 0xffa840, rim: [0.62, 0.40, 0.24], ink: '#160806' },   // oxblood, browned paper, an oil flame
    { robe: '#8f8b7e', paper: '#aeb9c4', linen: '#4a5160', leather: '#4c5866', light: '#a9c4ff', glow: 0x8fb0ff, rim: [0.44, 0.50, 0.66], ink: '#10131c' },   // ash, bluish paper, a cold light
  ];
  const COL = { phys: 0xff5030, page: 0xf0dca0, hush: 0xbfe8d0, gaze: 0xffe08a };
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] }; // (where a group stands, multiboss.js: the shapes in the hall are set over there too)
  const FLY = 20, SHELVES = 8, DROPS = 10;

  // ================================================================ surfaces and shapes
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, k) => a + (b - a) * k, sst = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  // noise of its own (its shapes are the same on every page: nothing here draws on the game's dice)
  const h2 = (x, y, s) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function vn2(x, y, s, p) {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); let i0 = i, i1 = i + 1, j0 = j, j1 = j + 1;
    if (p) { i0 = ((i0 % p) + p) % p; i1 = (i0 + 1) % p; j0 = ((j0 % p) + p) % p; j1 = (j0 + 1) % p; }
    const k = h2(i0, j0, s), l = h2(i1, j0, s), m = h2(i0, j1, s), n = h2(i1, j1, s); return k + (l - k) * u + (m - k) * v + (k - l - m + n) * u * v;
  }
  const vn1 = (x, s) => { const i = Math.floor(x), a = x - i; return lerp(h2(i, 7, s), h2(i + 1, 7, s), a * a * (3 - 2 * a)); };
  const bell = (x, c, s) => Math.exp(-((x - c) * (x - c)) / (s * s)), bell2 = (x, y, a, b, sx, sy) => Math.exp(-((x - a) * (x - a)) / (sx * sx) - ((y - b) * (y - b)) / (sy * sy));

  // ---- the surfaces it paints for itself, once (o: r g b, height)
  const TX = {};
  function paint(name, size, str, fn) {
    if (TX[name]) return TX[name];
    const col = new Uint8Array(size * size * 4), hg = new Float32Array(size * size), o = [0, 0, 0, 0];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { fn(x / size, y / size, o); const i = y * size + x; for (let c = 0; c < 3; c++) col[i * 4 + c] = clamp(o[c] * 255, 0, 255); col[i * 4 + 3] = 255; hg[i] = o[3]; }
    const nor = new Uint8Array(size * size * 4), H = (x, y) => hg[((y + size) % size) * size + (x + size) % size];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const nx = (H(x - 1, y) - H(x + 1, y)) * str, ny = (H(x, y - 1) - H(x, y + 1)) * str, l = Math.hypot(nx, ny, 1), i = (y * size + x) * 4; nor[i] = (nx / l * 0.5 + 0.5) * 255; nor[i + 1] = (ny / l * 0.5 + 0.5) * 255; nor[i + 2] = (1 / l * 0.5 + 0.5) * 255; nor[i + 3] = 255; }
    const mk = (d, srgb) => { const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    return (TX[name] = { map: mk(col, true), normalMap: mk(nor, false) });
  }
  // a line of writing: how dark at (u across the line 0..1, v up the line 0..1), its own words by seed
  const script = (u, v, line, s, dens) => { const x = u * dens, w = Math.floor(x / 5 + h2(line, 1, s) * 3), gap = h2(w, line, s + 3) < 0.16 || (x / 5 + h2(line, 1, s) * 3) % 1 > 0.86; if (gap) return 0; const c = Math.floor(x), f = x - c, k = h2(c, line, s + 5), up = 0.3 + 0.55 * k, st = Math.abs(f - 0.5 - (v - 0.4) * 0.3) < 0.2 && v < up + 0.15 && v > 0.12, bar = Math.abs(v - 0.2 - 0.25 * h2(c, line, s + 7)) < 0.09; return st || bar ? 0.75 + 0.25 * k : 0; };
  // the writing itself is the signs' own (oddscript.js), laid out in lines once (rows: [y, size, x0, x1] of the square, y from its top);
  // where there is no canvas to draw on, strokes of the same weight
  function inked(name, n, rows, w) {
    let d = null; try { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.strokeStyle = g.fillStyle = '#000';
      rows.forEach(([y, sz, x0, x1], l) => { const z = sz * n; let x = x0 * n; for (let i = 0; i < 40; i++) { const wd = name + l + '.' + i, k = G.Odd.len(wd, z, {}); if (x + k > x1 * n) break; G.Odd.text(g, wd, x + k / 2, y * n, z, { w: w || 0.15, col: '#000' }); x += k + z * 0.95; } });
      const q = g.getImageData(0, 0, n, n).data; if (q && q.length === n * n * 4) { d = new Uint8Array(n * n); for (let i = 0; i < n * n; i++) d[i] = q[i * 4 + 3]; } } catch (e) { d = null; }
    return d && ((u, v) => d[clamp(Math.floor((1 - v) * n), 0, n - 1) * n + clamp(Math.floor(u * n), 0, n - 1)] / 255);
  }
  function surfaces() {
    if (TX.ok) return TX;
    const PG = [], LN = [], SM = []; for (let l = 2; l < 17; l++) PG.push([1 - (l + 0.5) / 19, 0.03, 0.1, l === 6 ? 0.55 : 0.9]); for (let l = 0; l < 4; l++) LN.push([(l + 0.5) / 4, 0.15, 0.03, 0.97]); for (let l = 0; l < 8; l++) SM.push([(l + 0.5) / 8, 0.075, 0.06, 0.94]);
    const inkP = inked('page', 512, PG, 0.16), inkL = inked('linen', 256, LN, 0.16), inkS = inked('scrap', 256, SM, 0.18);
    // (heavy cloth: a coarse twill, worn pale on its ridges, stained)
    paint('robe', 256, 2.4, (u, v, o) => { const n = 64, a = 0.5 + 0.5 * sin((u + v) * n * TAU), t = 0.5 + 0.5 * sin(v * n * 2 * TAU), st = vn2(u * 6, v * 6, 21, 6), wr = vn2(u * 28, v * 9, 23, 0), k = 0.66 + 0.2 * a * t + 0.34 * (st - 0.5) + 0.18 * (wr - 0.5); o[0] = k * 0.98; o[1] = k; o[2] = k * 1.02; o[3] = a * 0.34 + t * 0.12 + wr * 0.7; });
    // (a page: a margin, lines of close writing, foxed at the edges)
    paint('page', 512, 1.2, (u, v, o) => { const e = Math.min(u, v, 1 - u, 1 - v), n = 19, y = v * n, l = Math.floor(y), inn = u > 0.1 && u < 0.9 && l > 1 && l < n - 2 && !(l === 6 && u > 0.55), ink = inkP ? inkP(u, v) : inn ? script((u - 0.1) / 0.8, y - l, l, 31, 44) : 0, fox = vn2(u * 7, v * 7, 33, 7) * 0.5 + vn2(u * 21, v * 21, 35, 21) * 0.3, k = 1 - 0.22 * Math.max(0, fox - 0.35) - 0.34 * sst(0.07, 0, e), q = 1 - 0.8 * ink; o[0] = k * q; o[1] = (k - 0.03) * q; o[2] = (k - 0.1) * q; o[3] = vn2(u * 50, v * 50, 37, 50) * 0.3 + fox * 0.6; });
    // (scraps of pages sewn on in rows, one row over the next)
    paint('scale', 256, 3.2, (u, v, o) => {
      const nx = 6, ny = 8, y = v * ny; let best = -1, sh = 0, ink = 0, col = 1;
      for (let d = 1; d >= 0; d--) { const r = Math.floor(y) + d, off = (((r % 2) + 2) % 2) * 0.5, x = u * nx + off, c = Math.floor(x), cw = ((c % nx) + nx) % nx, rw = ((r % ny) + ny) % ny, j = h2(cw, rw, 41), fx = x - c - 0.5, dn = y - r + 1.02, lo = 0.12 + 0.1 * j + 0.2 * fx * (j - 0.5) + 0.09 * vn2(x * 6, r, 43, 0); if (dn > lo && Math.abs(fx) < 0.49) { best = r; sh = clamp((dn - lo) / 0.12, 0, 1); col = 0.8 + 0.3 * j; const li = Math.floor(dn * 6) + rw * 7 + cw * 3; ink = inkS ? inkS(clamp(fx + 0.5, 0, 1), ((li % 8) + (dn * 6) % 1) / 8) : script(clamp(fx + 0.5, 0, 1), (dn * 6) % 1, li, 45, 13); break; } }
      const k = best < 0 ? 0.25 : (0.6 + 0.4 * sh) * col, q = 1 - 0.62 * ink; o[0] = k * q; o[1] = k * q * 0.96; o[2] = k * q * 0.86; o[3] = best < 0 ? 0 : 0.55 - 0.3 * ((y % 1) - 0.5) + sh * 0.25;
    });
    // (linen with a few great strokes of writing over it)
    paint('linen', 256, 2.0, (u, v, o) => { const a = 0.5 + 0.5 * sin(u * 90 * TAU), b = 0.5 + 0.5 * sin(v * 90 * TAU), ln = v * 4, l = Math.floor(ln), ink = inkL ? inkL(u, v) : script(u, ln - l, l, 51, 20), st = vn2(u * 5, v * 5, 53, 5), k = 0.78 + 0.12 * a * b + 0.2 * (st - 0.5); const q = 1 - 0.94 * ink; o[0] = k * q; o[1] = k * 0.98 * q; o[2] = k * 0.93 * q; o[3] = (a + b) * 0.25; });
    paint('wood', 256, 2.2, (u, v, o) => { const g = vn2(u * 3, v * 46, 61, 0), f = vn2(u * 9, v * 120, 63, 0), cr = Math.abs(vn2(u * 2, v * 13, 65, 0) - 0.5) < 0.016 ? 1 : 0, k = 0.5 + 0.34 * g + 0.2 * f - 0.4 * cr; o[0] = k * 0.62; o[1] = k * 0.42; o[2] = k * 0.27; o[3] = g * 0.5 + f * 0.4 - cr * 0.8; });
    paint('leather', 256, 2.4, (u, v, o) => { const g = vn2(u * 44, v * 44, 71, 44), b = vn2(u * 7, v * 7, 73, 7), sc = Math.abs(vn2(u * 9, v * 17, 75, 0) - 0.5) < 0.014 ? 1 : 0, k = 0.62 + 0.16 * g + 0.36 * (b - 0.5) + 0.2 * sc; o[0] = o[1] = o[2] = k; o[3] = g * 0.6 + b * 0.3 - sc * 0.4; });
    // (skin like old parchment: fine creases across, a few veins)
    paint('skin', 256, 2.0, (u, v, o) => { const c = Math.abs(vn2(u * 8, v * 30, 81, 0) - 0.5), f = vn2(u * 60, v * 60, 83, 60), b = vn2(u * 5, v * 5, 85, 5), cr = sst(0.05, 0, c), k = 0.9 + 0.1 * f + 0.24 * (b - 0.5) - 0.18 * cr; o[0] = k; o[1] = k * (0.97 - 0.04 * b); o[2] = k * (0.92 - 0.06 * b); o[3] = f * 0.25 - cr * 0.6 + b * 0.2; });
    TX.ok = true; return TX;
  }
  // ---- what every surface of hers does: its edges take a little of the light of the hall, and at the end it comes to pieces like burnt paper (uGone: how far)
  function finish(m, key, U) {
    m.userData.regrained = true; if (m.envMapIntensity !== undefined) m.envMapIntensity = 0.45;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGo;').replace('#include <project_vertex>', '#include <project_vertex>\n  vGo = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGo; uniform vec3 uRim, uEmb; uniform float uGone;\nfloat gH(vec3 p) { return fract(sin(dot(floor(p), vec3(127.1, 311.7, 74.7))) * 43758.5453); }')
        .replace('#include <opaque_fragment>', 'if (length(vViewPosition) < 0.75 && uGone <= 0.0) discard;\n  { float wF = 1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0); outgoingLight += uRim * (wF * wF * wF) * mix(0.35, 1.0, smoothstep(-0.2, 0.9, normal.y)) * mix(1.0, 0.3, smoothstep(14.0, 40.0, length(vViewPosition)));\n  if (uGone > 0.0) { float gq = gH(vGo * vec3(7.0, 5.0, 7.0) + vGo.yzx * 2.0) * 0.45 + gH(vGo * 21.0) * 0.12 + (1.0 - clamp(vGo.y / 5.5, 0.0, 1.0)) * 0.5; float gd = gq - uGone * 1.12; if (gd < 0.0) discard; outgoingLight += uEmb * smoothstep(0.09, 0.0, gd); } }\n  #include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'lib' + key; return m;
  }
  let softT = null;
  const soft = () => { if (softT) return softT; const n = 64, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.hypot((i % n + 0.5) / n * 2 - 1, (Math.floor(i / n) + 0.5) / n * 2 - 1), v = Math.pow(clamp(1 - r, 0, 1), 1.8) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } softT = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); softT.magFilter = softT.minFilter = THREE.LinearFilter; softT.needsUpdate = true; return softT; };
  function makeMats() {
    const T = surfaces(), M = {}, U = (M.U = { uRim: { value: new THREE.Color(0.1, 0.12, 0.11) }, uEmb: { value: new THREE.Color(0.9, 1.6, 1.2) }, uGone: { value: 0 } }), U2 = (M.U2 = { uRim: U.uRim, uEmb: U.uEmb, uGone: { value: 0 } });
    const std = (t, o, u, key) => finish(new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff, map: t && t.map, normalMap: t && t.normalMap, roughness: 0.9, metalness: 0, vertexColors: true }, o)), key || 's', u || U);
    M.robe = std(T.robe, { side: THREE.DoubleSide, roughness: 0.94 }); M.scale = std(T.scale, { side: THREE.DoubleSide }); M.paper = std(T.page, { side: THREE.DoubleSide, roughness: 0.86 }); M.linen = std(T.linen, { side: THREE.DoubleSide }, U2);
    M.skin = std(T.skin, { roughness: 0.62 }); M.leather = std(T.leather, { roughness: 0.6 }); M.wood = std(T.wood, { roughness: 0.72 }); M.brass = std(T.leather, { color: 0xc99a4a, roughness: 0.36, metalness: 0.85 });
    M.glow = new THREE.MeshBasicMaterial({ color: 0xffffff }); M.eye = new THREE.MeshBasicMaterial({ color: 0xffffff });
    M.shade = std(null, { color: 0x1c6b45, emissive: 0x2fe08a, emissiveIntensity: 0.5, roughness: 0.25, side: THREE.DoubleSide, vertexColors: false }, U, 'n');
    const add = (o) => new THREE.MeshBasicMaterial(Object.assign({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }, o));
    M.halo = add({ map: soft() }); 
    // (a shaft of light: thick where one looks through it, nothing at its edge, motes drifting in it, fading where it comes up to the eye)
    M.beam = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uCol: { value: new THREE.Color(0xffe9a8) }, uOp: { value: 0 }, uT: { value: 0 } },
      vertexShader: 'varying vec3 vN, vP, vW; varying float vL; void main() { vL = position.z; vN = normalMatrix * vec3(normal.xy, 0.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 p = viewMatrix * w; vP = p.xyz; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 uCol; uniform float uOp, uT; varying vec3 vN, vP, vW; varying float vL; float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); } float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }' +
        ' void main() { float e = abs(dot(normalize(vN), normalize(vP))); float d = n3(vW * 1.1 + vec3(0.0, -uT * 0.5, uT * 0.3)) * 0.6 + n3(vW * 3.7 + vec3(uT * 0.4, uT * 0.2, 0.0)) * 0.4; float a = uOp * pow(e, 2.6) * (0.35 + 1.1 * d) * mix(1.5, 0.35, smoothstep(0.0, 0.9, vL)) * (1.0 - smoothstep(0.82, 1.0, vL)) * smoothstep(0.6, 5.0, length(vP)); gl_FragColor = vec4(uCol * a, 1.0); }' });
    M.beam.color = M.beam.uniforms.uCol.value;
     M.spot = add({ map: soft() });
    const bit = (c, r) => new THREE.MeshStandardMaterial({ color: c, roughness: r || 0.9, metalness: 0 }); M.dPaper = bit(0xd8c79c); M.dWood = bit(0x3c2718); M.dBook = bit(0x4a2a20); // (what flies off her: no colours of their own on those bits)
    M.lightC = new THREE.Color('#7dffb4'); return M;
  }

  // ================================================================ a shape in the making. bone: [the one, the other, how far toward the other]
  class Geo {
    constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.si = []; this.sw = []; this.b = [0, 0, 0]; }
    put(x, y, z, nx, ny, nz, u, v, c, b) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); if (typeof c === 'number') this.c.push(c, c, c); else this.c.push(c[0], c[1], c[2]); b = b || this.b; this.si.push(b[0], b[1], 0, 0); this.sw.push(1 - b[2], b[2], 0, 0); return this.p.length / 3 - 1; }
    // a sheet: f(i / nu, j / nv, o) fills o.x y z, o.u o.v, o.c, o.b. shut: it closes on itself round u. out: 1 / -1, which side its face is on
    grid(nu, nv, f, o) {
      o = o || {}; const P = [], N = (nu + 1) * (nv + 1), q = {}, b0 = this.p.length / 3, sg = o.out || 1;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { q.c = 1; q.b = null; q.u = i / nu; q.v = j / nv; f(o.shut && i === nu ? 0 : i / nu, j / nv, q); P.push([q.x, q.y, q.z, o.shut && i === nu && o.wrapU ? o.wrapU : q.u, q.v, q.c, q.b && q.b.slice ? q.b.slice() : q.b]); }
      const at = (i, j) => { if (o.shut) i = ((i % nu) + nu) % nu; else i = clamp(i, 0, nu); return P[clamp(j, 0, nv) * (nu + 1) + i]; };
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx *= sg / l; ny *= sg / l; nz *= sg / l; const e = P[j * (nu + 1) + i]; if (l < 1e-9) ny = 1; this.put(e[0], e[1], e[2], nx, ny, nz, e[3], e[4], e[5], e[6]);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b0 + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (sg > 0) this.i.push(a, b, c, b, d, c); else this.i.push(a, c, b, b, c, d); }
      return this;
    }
    // a run of points with thickness (r: a number or by how far along), flat: its section pressed
    tube(P, r, o) {
      o = o || {}; const n = P.length - 1, s = o.s || 6, F = along(P); let L = 0; const D = [0]; for (let i = 1; i <= n; i++) { L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]); D.push(L); }
      const uk = o.uk || 1, vk = o.vk || 1;
      return this.grid(s, n, (u, v, q) => { const i = Math.round(v * n), a = u * TAU, c = P[i], [N, B] = F[i], R = typeof r === 'function' ? r(v, a) : r, x = cos(a) * R, y = sin(a) * R * (o.flat || 1); q.x = c[0] + N[0] * x + B[0] * y; q.y = c[1] + N[1] * x + B[1] * y; q.z = c[2] + N[2] * x + B[2] * y; q.u = u * uk; q.v = D[i] * vk; q.c = o.c === undefined ? 1 : typeof o.c === 'function' ? o.c(v, a) : o.c; if (o.b) q.b = typeof o.b === 'function' ? o.b(c, v) : o.b; }, { shut: true, out: 1, wrapU: uk });
    }
    // a box, by its frame
    box(m, w, h, d, c, o) {
      o = o || {}; const k = o.k || 1, F = [[0, 1, 2], [0, 1, -2], [1, 2, 0], [1, 2, -0.1], [2, 0, 1], [2, 0, -1]], H = [w / 2, h / 2, d / 2], e = m.elements, tp = o.tp || 1;
      for (let f = 0; f < 6; f++) {
        const sg = f % 2 ? -1 : 1, ax = [2, 0, 1][f >> 1], a = (ax + 1) % 3, b = (ax + 2) % 3, id = [];
        for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const v = [0, 0, 0]; v[ax] = sg * H[ax]; v[a] = s * H[a]; v[b] = t * H[b]; if (tp !== 1 && v[1] > 0) { v[0] *= tp; v[2] *= tp; } const n = [0, 0, 0]; n[ax] = sg; const tu = o.fit ? (s + 1) / 2 : v[a] * k + (o.s || 0), tv = o.fit ? (t + 1) / 2 : v[b] * k + (o.s || 0) * 0.7; id.push(this.put(e[0] * v[0] + e[4] * v[1] + e[8] * v[2] + e[12], e[1] * v[0] + e[5] * v[1] + e[9] * v[2] + e[13], e[2] * v[0] + e[6] * v[1] + e[10] * v[2] + e[14], e[0] * n[0] + e[4] * n[1] + e[8] * n[2], e[1] * n[0] + e[5] * n[1] + e[9] * n[2], e[2] * n[0] + e[6] * n[1] + e[10] * n[2], tu, tv, c === undefined ? 1 : c)); }
        if (sg > 0) this.i.push(id[0], id[1], id[2], id[0], id[2], id[3]); else this.i.push(id[0], id[2], id[1], id[0], id[3], id[2]);
      }
      return this;
    }
    // a loose page, bent: m its frame (x across, y up it), w, h, how far its end curls
    leaf(m, w, h, curl, c, tw) { const e = m.elements; return this.grid(3, 4, (u, v, q) => { const x = (u - 0.5) * w * (1 - 0.12 * v * v), y = v * h * (1 - 0.14 * curl * curl * v), z = curl * h * v * v * 0.5 + (tw || 0) * (u - 0.5) * v * w + 0.08 * w * sin(u * PI); q.x = e[0] * x + e[4] * y + e[8] * z + e[12]; q.y = e[1] * x + e[5] * y + e[9] * z + e[13]; q.z = e[2] * x + e[6] * y + e[10] * z + e[14]; q.c = c * (0.8 + 0.25 * v); }, { out: 1 }); }
    geo(skin) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
      if (skin) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); }
      g.setIndex(this.i); return g;
    }
  }
  const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // a smooth run through the points given, n steps of it
  function curve(C, n) {
    const out = [], m = C.length - 1;
    for (let i = 0; i <= n; i++) { const f = i / n * m, k = Math.min(m - 1, Math.floor(f)), t = f - k, a = C[Math.max(0, k - 1)], b = C[k], c = C[k + 1], d = C[Math.min(m, k + 2)], p = []; for (let q = 0; q < b.length; q++) p[q] = 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t); out.push(p); }
    return out;
  }
  function along(P) {
    const n = P.length - 1, F = []; let N = null;
    for (let i = 0; i <= n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], T = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); if (!N) N = Math.abs(T[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]; const d = N[0] * T[0] + N[1] * T[1] + N[2] * T[2]; N = nrm([N[0] - T[0] * d, N[1] - T[1] * d, N[2] - T[2] * d]); F.push([N, crs(T, N)]); }
    return F;
  }
  const mE = new THREE.Euler(), mQ = new THREE.Quaternion(), mS = V(1, 1, 1);
  const frame = (x, y, z, rx, ry, rz, s) => new THREE.Matrix4().compose(V(x, y, z), mQ.setFromEuler(mE.set(rx || 0, ry || 0, rz || 0, 'YXZ')), s ? V(s, s, s) : mS);
  const sub = (m, x, y, z, rx, ry, rz) => m.clone().multiply(frame(x, y, z, rx, ry, rz));

  // ================================================================ the bones. Upright, her joints stand at PEL, CHE, NEK, HED; an arm is drawn straight up y from its shoulder
  const PEL = [0, 3.75, 0], CHE = [0, 5.35, 0], HED = [0, 6.42, 0.1], ARM = { a: 2.5, b: 2.75 }, SHO = { l: [-0.95, 0.5, 0.02], r: [0.95, 0.42, 0.02] }, AK = ['l', 'r'];
  const LED = [0.03, -0.5, 0.86]; // (where on the breast the catalogue hangs)
  const BI = {}; let NB = 0; const bone = (k, n) => { BI[k] = NB; NB += n || 1; };
  bone('pel'); bone('che'); bone('hed'); for (const k of AK) { bone('u' + k); bone('f' + k); bone('h' + k); bone('g' + k, 15); } bone('va', 6); bone('vb', 6); bone('band'); bone('eye'); bone('lamp'); bone('led'); bone('bl'); bone('br'); bone('orb', 7); bone('hg', 4);
  const IB = new Float32Array(NB * 3); const ib = (k, v) => { IB[BI[k] * 3] = v[0]; IB[BI[k] * 3 + 1] = v[1]; IB[BI[k] * 3 + 2] = v[2]; }; // (what is taken off a point before its bone moves it)
  ib('pel', PEL); ib('che', CHE); ib('hed', HED); ib('band', HED); ib('eye', HED); for (const k of AK) ib('f' + k, [0, ARM.a, 0]);
  const HUNG = [[-0.74, 0.2, 0.95, 0.42], [-0.62, -0.45, 1.5, 0.52], [0.8, -0.12, 1.25, 0.5], [0.55, 0.55, 0.62, 0.36]]; // (the books on chains at her hip: where from, how long the chain, how large)
  const FING = { x: [-0.15, -0.05, 0.06, 0.155], y: [0.6, 0.68, 0.66, 0.56], L: [0.92, 1.08, 1.0, 0.82], seg: [0.52, 0.43, 0.4], th: { x: 0.16, y: 0.14, L: 0.86 } };

  const PALET = [[0.62, 0.20, 0.17], [0.24, 0.36, 0.24], [0.62, 0.46, 0.20], [0.22, 0.27, 0.42], [0.30, 0.25, 0.22], [0.66, 0.54, 0.38], [0.42, 0.18, 0.26], [0.20, 0.34, 0.36]];
  // a shut book by its frame (spine toward -z, w thick, h high, d deep): boards, spine with bands, its block of pages
  function book(S, m, w, h, d, sd, b) {
    const c = PALET[Math.floor(h2(sd, 1, 91) * PALET.length)], k = 0.7 + 0.5 * h2(sd, 2, 91), cc = c.map((x) => x * k), t = Math.min(0.035, w * 0.16); for (const g of [S.leather, S.paper, S.brass]) if (b) g.b = b;
    S.leather.box(sub(m, -w / 2 + t / 2, 0, 0), t, h, d, cc, { k: 1.4, s: sd }); S.leather.box(sub(m, w / 2 - t / 2, 0, 0), t, h, d, cc, { k: 1.4, s: sd }); S.leather.box(sub(m, 0, 0, -d / 2 + t / 2), w + 0.012, h, t * 1.3, cc.map((x) => x * 1.12), { k: 1.4, s: sd });
    S.paper.box(sub(m, 0, 0, 0.012), w - 2 * t, h * 0.94, d * 0.93, 0.72, { k: 0.4, s: 0.02 });
    if (h > 0.3) for (const y of h2(sd, 3, 91) > 0.5 ? [-0.34, 0.34] : [-0.3, 0, 0.3]) S.brass.box(sub(m, 0, y * h, -d / 2 - 0.004), w + 0.018, 0.022, t * 1.5, 0.8, {});
  }
  // a book lying open, its pages up (y), w: one leaf's width
  function openBook(S, m, w, h, sd, gape) {
    const c = PALET[Math.floor(h2(sd, 1, 91) * PALET.length)];
    for (const s of [-1, 1]) { const q = sub(m, 0, 0, 0, 0, 0, s * (gape || 0.2)); S.leather.box(sub(q, s * w * 0.52, -0.03, 0), w * 1.06, 0.03, h * 1.05, c, { k: 1.2, s: sd }); const e = q.elements; S.paper.grid(6, 2, (u, v, o) => { const x = s * u * w, y = 0.02 + 0.13 * w * Math.pow(sin(Math.min(1, u * 1.1 + 0.06) * PI), 0.7), z = (v - 0.5) * h; o.x = e[0] * x + e[4] * y + e[8] * z + e[12]; o.y = e[1] * x + e[5] * y + e[9] * z + e[13]; o.z = e[2] * x + e[6] * y + e[10] * z + e[14]; o.u = s > 0 ? u : 1 - u; o.v = v; o.c = 0.75 + 0.25 * u; }, { out: -s }); }
  }

  // ---- the head, about its middle: az round from straight ahead, el up. skull: without what is cut into it
  const HC = [0, 6.9, 0.27];
  function face(az, el, skull) {
    const ce = cos(el), f = Math.max(0, cos(az)) * ce; let x = sin(az) * ce * 0.37, y = sin(el) * 0.56, z = cos(az) * ce * 0.44; if (z < 0) z *= 1.06;
    const jw = 1 - 0.46 * sst(-0.06, -0.52, y); x *= jw; if (y < 0) z *= f > 0 ? 1 - 0.1 * sst(-0.1, -0.5, y) : 1 - 0.5 * sst(-0.05, -0.45, y);
    const F = sst(0.15, 0.75, f), ax = Math.abs(x); let c = 1;
    if (F > 0) {
      z += F * (0.03 * bell2(ax, y, 0.13, 0.2, 0.1, 0.05) + 0.05 * bell2(x, y, 0, -0.5, 0.09, 0.09) + 0.04 * bell2(ax, y, 0.22, -0.02, 0.07, 0.07)); // brow, chin, cheekbones
      if (!skull) {
        const nz = y < 0.17 && y > -0.17 ? lerp(0.03, 0.15, sst(0.17, -0.1, y)) * sst(-0.165, -0.115, y) : 0, nw = lerp(0.03, 0.055, sst(0.1, -0.1, y)); z += F * nz * bell(x, 0, nw); // the nose, long and thin
        z -= F * 0.15 * bell2(ax, y, 0.135, 0.09, 0.085, 0.07); c -= 0.72 * F * bell2(ax, y, 0.135, 0.085, 0.1, 0.085); // the sockets
        z -= F * 0.075 * bell2(ax, y, 0.2, -0.24, 0.075, 0.13); c -= 0.3 * F * bell2(ax, y, 0.2, -0.24, 0.08, 0.13); // hollow cheeks
        const w = sst(0.13, 0.05, ax); z += F * 0.03 * w * (bell(y, -0.262, 0.022) + bell(y, -0.325, 0.028)); z -= F * 0.045 * w * bell(y, -0.292, 0.012); c -= 0.6 * F * w * bell(y, -0.292, 0.018); c -= 0.2 * F * w * bell(y, -0.29, 0.05); // thin lips, shut
        c -= 0.24 * F * bell2(x, y, 0, -0.18, 0.06, 0.025); z -= F * 0.012 * bell(ax, 0.105 + (y + 0.2) * -0.12, 0.014) * sst(-0.12, -0.18, y) * sst(-0.4, -0.3, y); // under the nose, the lines beside the mouth
      }
    }
    return [x, y, z, c];
  }
  let BODY = null;
  function bodyGeo() {
    if (BODY) return BODY; const S = {}; for (const k of ['robe', 'scale', 'paper', 'linen', 'skin', 'leather', 'wood', 'brass', 'glow', 'shade', 'eye']) S[k] = new Geo(); const B = (k, k2, w) => [BI[k], BI[k2 || k], w || 0];
    // ---- the trunk of the robe: hip, a narrow waist, a high breast, drawn up to the neck
    const R = [[3.1, 0.72, 0.6, 0], [3.5, 0.68, 0.54, 0], [3.85, 0.62, 0.48, 0], [4.3, 0.47, 0.38, 0.02], [4.7, 0.5, 0.41, 0.04], [5.1, 0.62, 0.5, 0.05], [5.5, 0.8, 0.52, 0.03], [5.8, 0.88, 0.44, 0], [6.0, 0.66, 0.36, 0.02], [6.14, 0.36, 0.28, 0.06], [6.34, 0.25, 0.23, 0.1]], RC = curve(R, 30);
    const trunk = (a, v, off) => { const i = v * 30, j = Math.min(29, Math.floor(i)), t = i - j, q = [0, 1, 2, 3].map((k) => lerp(RC[j][k], RC[j + 1][k], t)), w = 0.022 * sin(a * 9 + q[0] * 2.2 + 3 * vn1(q[0] * 2, 5)) * sst(5.9, 4.6, q[0]) + 0.05 * (vn2(a * 2.2 + 20, q[0] * 3, 7, 0) - 0.5); return [sin(a) * (q[1] + w + off), q[0], cos(a) * (q[2] + w + off) + q[3]]; };
    const spine = (y) => (y < 5.35 ? B('pel', 'che', sst(3.9, 5.1, y)) : B('che', 'hed', 0.5 * sst(6.05, 6.4, y)));
    S.robe.grid(44, 30, (u, v, o) => { const p = trunk(u * TAU - PI, v, 0); o.x = p[0]; o.y = p[1]; o.z = p[2]; o.u = u * 3; o.v = p[1] * 0.75; o.c = 0.75 + 0.3 * vn2(u * 9, v * 6, 11, 0); o.b = spine(p[1]); }, { shut: true, wrapU: 3 });
    // (down the front, pages sewn on like scales, between two bands)
    S.scale.grid(10, 24, (u, v, o) => { const y = lerp(0, 0.84, v), a = (u - 0.5) * 2 * lerp(0.62, 0.42, v), p = trunk(a, y, 0.03 + 0.03 * cos((u - 0.5) * PI)); o.x = p[0]; o.y = p[1]; o.z = p[2]; o.u = (u - 0.5) * lerp(0.9, 0.6, v); o.v = p[1] * 0.62; o.b = spine(p[1]); });
    for (const s of [-1, 1]) { const P = []; for (let i = 0; i <= 24; i++) { const v = i / 24 * 0.86, a = s * lerp(0.63, 0.43, i / 24); P.push(trunk(a, v, 0.05)); } S.robe.tube(P, 0.052, { s: 6, c: 1.5, b: (c) => spine(c[1]), vk: 0.8 }); }
    // ---- over the shoulders a short cape, its edge torn
    S.robe.grid(52, 9, (u, v, o) => { const a = u * TAU, e = Math.abs(sin(a)), tear = v > 0.85 ? 0.16 * (vn1(u * 52 * 0.7, 13) - 0.4) + (h2(Math.round(u * 52), 3, 15) < 0.16 ? 0.16 : 0) : 0, r = Math.pow(v, 0.62), fold = 0.05 * v * sin(a * 13 + 2 * sin(a * 3)); o.x = sin(a) * (lerp(0.31, 1.3, r) + fold); o.z = cos(a) * (lerp(0.29, 0.78, r) + fold) + 0.04; o.y = 6.2 - 0.24 * Math.pow(v, 1.4) - (0.34 + 0.32 * (1 - e)) * Math.pow(v, 2.1) + tear; o.u = u * 4; o.v = v * 0.9; o.c = 1.08 - 0.2 * v; o.b = B('che'); }, { shut: true, wrapU: 4, out: -1 });
    // ---- the collar: pages stood up in a fan behind the head
    S.paper.b = B('che'); for (let row = 0; row < 3; row++) for (let i = 0; i < 15 - row; i++) { const t = (i + 0.5 * (row % 2) + 0.5) / 15, a = lerp(-2.15, 2.15, t), j = h2(i, row, 17), up = 0.62 + 0.38 * cos(a * 0.75); S.paper.leaf(frame(0, 6.22, -0.1 - 0.075 * row, -0.2 - 0.12 * row, 0, 0).multiply(frame(0, 0, 0, 0, 0, -a + (h2(i, row, 19) - 0.5) * 0.12)).multiply(frame(0, 0.24, 0, -0.1 * j, (j - 0.5) * 0.5, 0)), 0.4 + 0.12 * j, (0.86 + 0.34 * h2(i, row, 21) + 0.22 * row) * up, 0.35 + 0.3 * j, (0.95 - 0.2 * row) * (0.88 + 0.2 * j), 0.4 * (j - 0.5)); }
    // ---- neck and face
    S.skin.tube([[0, 5.95, 0.03], [0, 6.15, 0.06], [0, 6.35, 0.11], [0, 6.55, 0.17], [0, 6.75, 0.2]], (v, a) => 0.165 - 0.03 * sin(v * PI) + 0.018 * Math.pow(Math.abs(cos(a * 1.5)), 6), { s: 14, uk: 0.8, vk: 1.2, c: (v) => 0.55 + 0.3 * v, b: (c) => B('che', 'hed', sst(6.05, 6.5, c[1])) });
    S.skin.grid(52, 44, (u, v, o) => { const q = face((Math.pow(Math.abs(u * 2 - 1), 1.25) * Math.sign(u * 2 - 1)) * PI, (v - 0.5) * PI * 0.985, false); o.x = q[0] + HC[0]; o.y = q[1] + HC[1]; o.z = q[2] + HC[2]; o.u = q[0] * 1.3 + 0.5; o.v = q[1] * 1.3; const c = q[3]; o.c = [c, c * lerp(0.86, 1, c), c * lerp(0.84, 1, c)]; o.b = B('hed'); }, {});
    for (const s of [-1, 1]) S.skin.grid(8, 6, (u, v, o) => { const a = u * TAU, r = 0.085 * sin(v * PI * 0.98 + 0.02); o.x = s * (0.35 + 0.035 * cos(v * PI)) + HC[0]; o.y = HC[1] + 0.0 + sin(a) * r * 1.5; o.z = HC[2] - 0.04 + cos(a) * r; o.c = 0.7; o.b = B('hed'); }, { shut: true, out: s });
    // ---- hair drawn back tight into a knot, and pens stuck through it
    const line = (az) => { const a = Math.abs(az); return a < 1.1 ? 0.92 - 0.28 * a : lerp(0.61, -0.72, sst(1.1, 2.1, a)); };
    S.leather.grid(60, 12, (u, v, o) => { const az = u * TAU - PI, el = lerp(line(az), PI / 2, v), q = face(az, el, true), k = 1.045 + 0.035 * (0.5 + 0.5 * sin(az * 26 + el * 3)) * sst(1.4, 0.9, el); o.x = q[0] * k; o.y = HC[1] + q[1] * k + 0.01; o.z = HC[2] + q[2] * k; o.u = u * 9; o.v = v * 0.5; o.c = [0.20, 0.17, 0.15].map((c) => c * (0.7 + 0.6 * (0.5 + 0.5 * sin(az * 26)))); o.b = B('hed'); }, { shut: true, wrapU: 9 });
    const KN = [0.02, HC[1] + 0.42, HC[2] - 0.42]; S.leather.grid(20, 12, (u, v, o) => { const a = u * TAU, e = (v - 0.5) * PI, r = 0.27 * (1 + 0.1 * sin(a * 3 + e * 5)); o.x = KN[0] + sin(a) * cos(e) * r * 1.1; o.y = KN[1] + sin(e) * r * 0.9; o.z = KN[2] + cos(a) * cos(e) * r; o.u = u * 3; o.v = v; o.c = [0.2, 0.17, 0.15].map((c) => c * (0.75 + 0.5 * (0.5 + 0.5 * sin(a * 3 + e * 5)))); o.b = B('hed'); }, { shut: true, wrapU: 3 });
    [[-0.95, 0.5, 1.15], [-0.45, 0.2, 0.95], [0.62, 0.35, 1.25], [1.15, -0.1, 0.95], [0.15, -0.35, 1.05]].forEach(([rz, rx, L], i) => { const m = frame(KN[0], KN[1], KN[2], rx - 0.3, 0, -rz); m.multiply(frame(0, 0, 0, 0, h2(i, 1, 23) * 2, 0)); const at = (y, x, z) => V(x || 0, y, z || 0).applyMatrix4(m).toArray(); S.paper.b = B('hed'); S.paper.tube([at(-0.42), at(0), at(L * 0.5), at(L, 0, 0.05)], (v) => 0.018 * (1 - 0.6 * v), { s: 5, c: 0.55, uk: 0.1, vk: 0.1 }); for (const s of [-1, 1]) S.paper.grid(2, 8, (u, v, o) => { const y = L * lerp(0.36, 1.06, v), w = 0.13 * Math.pow(sin(Math.min(1, v * 0.92 + 0.08) * PI), 0.6) * (h2(Math.round(v * 8), i * 2 + (s > 0 ? 1 : 0), 25) < 0.2 ? 0.45 : 1), p = at(y + u * 0.06, s * u * w, 0.05 * v + 0.03 * u); o.x = p[0]; o.y = p[1]; o.z = p[2]; o.u = 0.02 + u * 0.05; o.v = 0.02; o.c = 0.62 + 0.4 * u; }); });
    // ---- the cloth over her eyes, once round and knotted behind
    const band = (az, y, off) => { const el = Math.asin(clamp(y / 0.56, -1, 1)), q = face(az, el, true); const k = off / (Math.hypot(q[0], q[2]) || 1); return [q[0] * (1 + k), HC[1] + q[1], HC[2] + q[2] * (1 + k)]; };
    S.linen.grid(48, 7, (u, v, o) => { const az = u * TAU - PI, ba = sst(1.2, PI, Math.abs(az)), y0 = lerp(-0.035, 0.0, ba) + 0.02 * sin(az * 2 + 1), y1 = lerp(0.2, 0.12, ba) + 0.015 * sin(az * 3), p = band(az, lerp(y0, y1, v), 0.034 + 0.02 * bell(az, 0, 0.35) * bell(v, 0.25, 0.4) + 0.012 * sin(v * 21 + az * 4)); o.x = p[0]; o.y = p[1]; o.z = p[2]; o.u = u * 2.2; o.v = 0.05 + v * 0.42; o.c = 0.95 - 0.22 * Math.abs(v - 0.5); o.b = B('band'); }, { shut: true, wrapU: 2.2 });
    S.linen.b = B('band'); S.linen.tube(curve([[-0.1, HC[1] + 0.02, HC[2] - 0.5], [0, HC[1] + 0.1, HC[2] - 0.58], [0.1, HC[1] + 0.03, HC[2] - 0.52], [0, HC[1] - 0.03, HC[2] - 0.55], [-0.1, HC[1] + 0.06, HC[2] - 0.52]], 14), 0.055, { s: 6, vk: 0.8, c: 0.8 });
    for (const [k, w] of [['va', 0.2], ['vb', 0.17]]) S.linen.grid(3, 20, (u, v, o) => { const y = v * 2.2, i = Math.min(4, Math.floor(y / 0.44)), t = y / 0.44 - i, end = v > 0.94 ? (h2(Math.round(u * 3), 3, 27) - 0.5) * 0.14 : 0; o.x = (u - 0.5) * w * (1 - 0.3 * bell(v, 0, 0.12)); o.y = y + end; o.z = 0.02 * sin(u * PI); o.u = u * 0.24; o.v = v * 2.2; o.c = 0.96; o.b = [BI[k] + i, BI[k] + Math.min(5, i + 1), clamp(t, 0, 1)]; });
    // ---- what is under it: two lights deep in the sockets, and the ink run down from them
    for (const s of [-1, 1]) { S.eye.grid(10, 5, (u, v, o) => { const a = u * TAU, r = v * 0.05; o.x = HC[0] + s * 0.135 + cos(a) * r * 1.25; o.y = HC[1] + 0.085 + sin(a) * r; o.z = HC[2] + 0.335 - v * v * 0.02; o.b = B('eye'); }, { shut: true, out: 1 }); for (let j = 0; j < 3; j++) { const x0 = s * (0.09 + 0.05 * j), L = [0.34, 0.46, 0.26][j], P = []; for (let i = 0; i <= 8; i++) { const t = i / 8, y = 0.03 - L * t, x = x0 + s * 0.02 * sin(t * 3 + j), z0 = (() => { let bz = 0; for (let k = -10; k <= 10; k++) { const q = face(Math.atan2(x / Math.max(0.2, 1 - 0.46 * sst(-0.06, -0.52, y)), 0.36) + k * 0.004, Math.asin(clamp(y / 0.56, -1, 1)), false); if (q[2] > bz) bz = q[2]; } return bz; })(); P.push([HC[0] + x, HC[1] + y, HC[2] + z0 + 0.004]); } S.skin.tube(P, (v) => 0.014 * (1 - 0.5 * v) + (v > 0.9 ? 0.006 : 0), { s: 5, c: 0.03, b: B('eye') }); } }
    // ---- arms: a long sleeve torn off below the elbow, and out of it skin and bone, black to the elbow with ink
    for (const k of AK) {
      const s = k === 'l' ? -1 : 1, bA = (y) => [BI['u' + k], BI['f' + k], sst(ARM.a - 0.34, ARM.a + 0.34, y)], sd = s > 0 ? 40 : 60;
      const SL = k === 'l' ? 3.5 : 3.85;
      S.robe.grid(22, 26, (u, v, o) => { const a = u * TAU, cut = v > 0.96 ? 0.34 * (vn1(u * 22 * 0.8 + 3, sd) - 0.3) + (h2(Math.round((u % 1) * 22), 5, sd) < 0.2 ? 0.3 : 0) : 0, y = -0.12 + v * SL + cut, el = bell(y, ARM.a, 0.3), r = lerp(lerp(0.33, 0.25, sst(0, 1.2, y)), 0.46, sst(1.9, SL, y)) + 0.035 * sin(a * 5 + y * 2.4 + 2 * vn1(y * 3, sd)) * sst(0, 0.6, y) + 0.03 * el * sin(y * 22 + a); o.x = sin(a) * r; o.y = y; o.z = -cos(a) * r - 0.06 * sst(2.2, SL, y); o.u = u * 1.6; o.v = y * 0.75; o.c = 0.96 - 0.3 * sst(2.6, SL, y); o.b = bA(y); }, { shut: true, wrapU: 1.6, out: -1 });
      const ink = (y) => sst(3.0, 4.35, y + 0.25 * vn1(y * 5, sd + 1)), L = ARM.a + ARM.b;
      S.skin.grid(14, 28, (u, v, o) => { const a = u * TAU, y = lerp(1.9, L, v), t = y - ARM.a, r = 0.15 - 0.05 * sst(0.3, 2.3, t) + 0.05 * bell(t, 0, 0.16) + 0.05 * bell(y, L, 0.13) + 0.02 * Math.pow(Math.abs(cos(a + 0.4)), 5) * sst(0.3, 1, t) + 0.03 * bell(t, 0.75, 0.45) * (0.5 + 0.5 * cos(a)); o.x = sin(a) * r * 1.12; o.y = y; o.z = -cos(a) * r; o.u = u * 0.8; o.v = y * 0.7; const q = ink(y), c = 0.9; o.c = [lerp(c, 0.035, q), lerp(c * 0.95, 0.04, q), lerp(c * 0.9, 0.055, q)]; o.b = bA(y); }, { shut: true, wrapU: 0.8, out: -1 });
      // (a ragged wrap round the wrist)
      S.linen.grid(14, 5, (u, v, o) => { const a = u * TAU, y = L - 0.62 + v * 0.36 + 0.03 * sin(a * 2), r = 0.135 + 0.015 * sin(v * 17 + a); o.x = sin(a) * r * 1.1; o.y = y; o.z = -cos(a) * r; o.u = u; o.v = v * 0.3; o.c = 0.6; o.b = bA(y); }, { shut: true, wrapU: 1, out: -1 });
      // the hand: a long narrow palm with its cords, four fingers and a thumb of three joints each, knuckled, ending in points
      const dk = [0.035, 0.04, 0.055]; S.skin.grid(16, 10, (u, v, o) => { const a = u * TAU, y = lerp(-0.12, 0.72, v), w = lerp(0.1, 0.225, sst(-0.05, 0.5, y)) * (v > 0.95 ? 0.82 : 1), d = lerp(0.1, 0.07, v) + 0.014 * Math.pow(Math.abs(cos(sin(a) * 7)), 3) * (cos(a) > 0 ? 1 : 0) * sst(0.1, 0.5, y); o.x = sin(a) * w; o.y = y + 0.05 * cos(sin(a) * 1.4) * sst(0.8, 1, v); o.z = -cos(a) * d; o.u = u * 0.6; o.v = y * 0.6; o.c = dk; o.b = B('h' + k); }, { shut: true, wrapU: 0.6, out: -1 });
      for (let f = 0; f < 5; f++) { const LK = f === 4 ? FING.th.L : FING.L[f], tl = FING.seg.reduce((a, b) => a + b, 0) * LK, q = [0, FING.seg[0] * LK, (FING.seg[0] + FING.seg[1]) * LK, tl], b0 = BI['g' + k] + f * 3; S.skin.grid(8, 19, (u, v, o) => { const a = u * TAU, y = v * tl - (v ? 0 : 0.05), t = v, kn = 0.014 * (bell(y, q[1], 0.05) + bell(y, q[2], 0.045)) + 0.012 * bell(y, 0, 0.08), r = Math.max(0.002, lerp(f === 4 ? 0.058 : 0.052, 0.034, t) * (1 - sst(0.84, 1, t)) + kn); let j = y < q[1] ? 0 : y < q[2] ? 1 : 2; const w = 0.07; let b = [b0 + j, b0 + j, 0]; for (const [e, n] of [[q[1], 0], [q[2], 1]]) if (Math.abs(y - e) < w) b = [b0 + n, b0 + n + 1, sst(e - w, e + w, y)]; o.x = sin(a) * r; o.y = y; o.z = -cos(a) * r * 0.95; o.u = u * 0.3; o.v = y; const n = sst(0.8, 0.86, t); o.c = [lerp(0.035, 0.2, n), lerp(0.04, 0.18, n), lerp(0.055, 0.15, n)]; o.b = b; }, { shut: true, wrapU: 0.3, out: -1 }); }
    }
    // ---- on her back, strapped on and leaning to one side: a bookcase, more in it than it holds
    const C = frame(-0.08, 5.5, -0.98, 0.1, PI + 0.05, -0.075), W = 2.9, H = 3.1, Dp = 0.62; for (const g of Object.values(S)) g.b = B('che');
    for (const s of [-1, 1]) S.wood.box(sub(C, s * (W / 2 - 0.05), 0, 0), 0.1, H, Dp, 1, { k: 0.7, s: s * 0.3 }); S.wood.box(sub(C, 0, 0, Dp / 2 - 0.03), W - 0.12, H - 0.06, 0.05, 0.6, { k: 0.7 });
    const SY = [-1.5, -0.72, 0.06, 0.82, 1.52]; SY.forEach((y, i) => { S.wood.box(sub(C, i === 2 ? 0.12 : 0, y, 0, 0, 0, i === 2 ? -0.05 : 0), W - (i === 2 ? 0.3 : 0.1) + (i === 0 || i === 4 ? 0.2 : 0), 0.08, Dp + (i === 0 || i === 4 ? 0.12 : 0), 1.1, { k: 0.7, s: i * 0.37 }); });
    S.wood.box(sub(C, 0, 1.66, -0.02), W * 0.72, 0.22, Dp * 0.5, 0.9, { k: 0.7, s: 0.4, tp: 0.8 }); for (const s of [-1, 1]) { S.brass.box(sub(C, s * (W / 2 - 0.03), 1.44, -Dp / 2), 0.2, 0.2, 0.05, 1); S.brass.box(sub(C, s * (W / 2 - 0.03), -1.42, -Dp / 2), 0.2, 0.2, 0.05, 1); }
    let sd = 100; for (let r = 0; r < 4; r++) { let x = -W / 2 + 0.14; const hi = SY[r + 1] - SY[r] - 0.1; while (x < W / 2 - 0.26) { sd++; const w = 0.09 + 0.13 * h2(sd, 1, 93), h = hi * (0.68 + 0.27 * h2(sd, 2, 93)), lean = h2(sd, 3, 93) < 0.2 ? 0.2 : (h2(sd, 5, 93) - 0.5) * 0.05; if (h2(sd, 4, 93) < 0.08) { x += 0.16; continue; } if (x + w > W / 2 - 0.12) break; book(S, sub(C, x + w / 2 + lean * h * 0.5, SY[r] + 0.05 + h / 2, -0.03 - 0.1 * h2(sd, 6, 93), 0, 0, -lean), w, h, 0.42, sd); x += w + 0.008 + Math.abs(lean) * h * 0.75; } }
    // (on top of it: a stack lying down, scrolls, and papers tucked in all over)
    { let y = 1.78; for (let i = 0; i < 5; i++) { sd++; const t = 0.13 + 0.09 * h2(sd, 1, 95); book(S, sub(C, -0.5 + 0.12 * (h2(sd, 2, 95) - 0.5), y + t / 2, 0, 0, (h2(sd, 3, 95) - 0.5) * 0.7, PI / 2), t, 0.66 - 0.05 * i, 0.46, sd); y += t; } }
    for (const [x, rz, L] of [[0.45, -0.35, 1.1], [0.62, -0.12, 1.35], [0.8, -0.5, 1.0]]) { const m = sub(C, x, 1.7, 0.02, 0.1, 0, rz), at = (y) => V(0, y, 0).applyMatrix4(m).toArray(); S.paper.tube([at(0), at(0.02), at(L * 0.5), at(L - 0.02), at(L)], (v) => (v === 0 || v === 1 ? 0.02 : 0.085), { s: 9, c: 0.8, uk: 0.6, vk: 0.5 }); S.leather.tube([at(L * 0.45), at(L * 0.52)], 0.095, { s: 9, c: [0.5, 0.14, 0.12] }); }
    for (let i = 0; i < 16; i++) { const j = h2(i, 1, 97), y = lerp(-1.4, 1.5, h2(i, 2, 97)), sx = i % 2 ? 1 : -1; S.paper.leaf(sub(C, sx * (W / 2 - 0.2 * j), y, -Dp / 2 - 0.02 + 0.3 * h2(i, 3, 97), 0.4 * (j - 0.5), sx * (0.8 + 0.6 * j), sx * (-1.4 + 1.2 * j)), 0.26 + 0.1 * j, 0.42 + 0.2 * j, 0.9 * (j - 0.3), 0.95); }
    // (the straps: over the shoulders, under the arms, one across)
    for (const s of [-1, 1]) S.leather.tube(curve([[s * 0.5, 5.5, 0.62], [s * 0.54, 5.25, 0.64], [s * 0.68, 4.8, 0.34], [s * 0.66, 4.6, -0.3], [s * 0.5, 4.6, -0.7]], 26), 0.085, { s: 6, flat: 0.32, c: [0.5, 0.36, 0.26], vk: 0.9 }); S.brass.box(frame(-0.51, 5.6, 0.69, -0.2, 0, 0), 0.24, 0.2, 0.05, 1); S.brass.box(frame(0.51, 5.5, 0.69, -0.2, 0, 0), 0.24, 0.2, 0.05, 1);
    // (a belt low on the waist, with a ring of keys and a stamp on a cord)
    S.leather.grid(30, 2, (u, v, o) => { const p = trunk(u * TAU - PI, (4.1 + v * 0.17 - 3.1) / 3.24, 0.045); o.x = p[0]; o.y = p[1] + 0.05 * sin(u * TAU); o.z = p[2]; o.u = u * 4; o.v = v * 0.3; o.c = [0.42, 0.3, 0.2]; o.b = spine(4.2); }, { shut: true, wrapU: 4 }); S.brass.b = B('pel'); S.brass.tube(curve(Array.from({ length: 13 }, (_, i) => [0.56 + 0.02 * i / 12, 3.92 + 0.17 * cos(i / 12 * TAU), 0.42 + 0.17 * sin(i / 12 * TAU)]), 18), 0.018, { s: 5 }); for (let i = 0; i < 5; i++) { const m = frame(0.6, 3.76, 0.36 + 0.05 * i, 0.3 * (i - 2) * 0.5, 0.4 * i, 0.12 * (i - 2)); S.brass.box(sub(m, 0, -0.17, 0), 0.03, 0.34, 0.03, 0.9); S.brass.box(sub(m, 0.05, -0.3, 0), 0.09, 0.07, 0.025, 0.9); S.brass.box(sub(m, 0, 0.02, 0), 0.1, 0.09, 0.025, 1); }
    S.robe.grid(44, 4, (u, v, o) => { const p = trunk(u * TAU - PI, 0.015 + v * 0.13, 0.075 + 0.025 * sin(v * 9 + sin(u * TAU * 3))); o.x = p[0]; o.y = p[1] - 0.09 * sin(u * TAU - 0.6); o.z = p[2]; o.u = u * 3; o.v = v * 0.4; o.c = 1.35; o.b = B('pel'); }, { shut: true, wrapU: 3 }); S.brass.b = B('pel'); S.brass.box(frame(0.02, 3.33, 0.69, -0.1, 0, 0.1), 0.42, 0.36, 0.06, 1); S.leather.box(frame(0.02, 3.33, 0.72, -0.1, 0, 0.1), 0.26, 0.2, 0.05, [0.2, 0.1, 0.08]);
    // (and, on chains from it, the books that may not leave her)
    HUNG.forEach(([x, z, L, sz], q) => { const b = [BI.hg + q, BI.hg + q, 0], n = Math.round(L / 0.085), az = Math.atan2(x, z); for (let i = 0; i < n; i++) { S.brass.b = b; S.brass.tube(Array.from({ length: 7 }, (_, j) => { const a = j / 6 * TAU, w = 0.026 * sin(a); return [i % 2 ? w : 0, -i * 0.085 + 0.05 * cos(a), i % 2 ? 0 : w]; }), 0.011, { s: 4 }); } const y = -L - sz * 0.62; book(S, frame(0, y, 0, 0, az + PI, 0.1 * (q - 1.5)), 0.17, sz * 1.25, sz * 0.92, 420 + q, b); S.brass.box(frame(0, y + sz * 0.62, 0, 0, az, 0), 0.22, 0.05, sz * 0.7, 1); });
    // ---- the reading lamp: a bent rod up out of the case and forward over the shoulder, and the lamp on its chain
    S.brass.b = B('che'); S.brass.tube(curve([[0.95, 6.4, -1.05], [1.06, 7.3, -1.08], [1.2, 7.95, -0.7], [1.42, 8.1, -0.1], [1.5, 7.92, 0.3]], 22), (v) => 0.045 - 0.015 * v, { s: 7 }); S.brass.tube([[1.5, 7.97, 0.3], [1.5, 7.85, 0.32]], 0.06, { s: 7 });
    const lb = B('lamp'); for (const g of [S.brass, S.shade, S.glow]) g.b = lb; for (let i = 0; i < 5; i++) S.brass.tube(curve(Array.from({ length: 7 }, (_, j) => { const a = j / 6 * TAU, w = 0.026 * sin(a), y = -0.06 - i * 0.095 + 0.062 * cos(a); return i % 2 ? [w, y, 0] : [0, y, w]; }), 8), 0.01, { s: 4 });
    S.brass.tube([[0, -0.5, 0], [0, -0.53, 0], [0, -0.6, 0], [0, -0.64, 0]], (v) => 0.05 + 0.08 * v, { s: 10 }); S.shade.grid(20, 6, (u, v, o) => { const a = u * TAU, r = lerp(0.11, 0.4, Math.pow(v, 0.75)); o.x = sin(a) * r; o.y = -0.62 - 0.36 * Math.pow(v, 1.6); o.z = cos(a) * r; o.b = lb; }, { shut: true, out: -1 }); S.brass.tube(curve(Array.from({ length: 21 }, (_, i) => [0.4 * sin(i / 20 * TAU), -0.98, 0.4 * cos(i / 20 * TAU)]), 24), 0.016, { s: 5 }); S.glow.grid(12, 8, (u, v, o) => { const a = u * TAU, e = (v - 0.5) * PI; o.x = sin(a) * cos(e) * 0.12; o.y = -0.84 + sin(e) * 0.15; o.z = cos(a) * cos(e) * 0.12; o.b = lb; }, { shut: true });
    // ---- the great catalogue on its chains: two boards with their halves of the pages, the light between
    for (const s of [-1, 1]) { S.brass.b = B('che', 'led', 0.5); const P = curve([[s * 0.3, 6.12, 0.32], [s * 0.34, 5.8, 0.62], [s * 0.3, 5.45, 0.82]], 22); for (let i = 0; i < 11; i++) { const a = P[i * 2], b = P[i * 2 + 2], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], t = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), n = nrm(i % 2 ? crs(t, [0, 0, 1]) : crs(t, crs(t, [0, 0, 1]))); S.brass.b = i < 6 ? B('che') : B('che', 'led', 0.0); S.brass.tube(Array.from({ length: 8 }, (_, j) => { const q = j / 7 * TAU; return [0, 1, 2].map((c) => m[c] + t[c] * 0.045 * cos(q) + n[c] * 0.026 * sin(q)); }), 0.011, { s: 4 }); } }
    for (const [k, s] of [['bl', -1], ['br', 1]]) { const b = B(k), cv = [0.34, 0.17, 0.1]; for (const g of [S.leather, S.brass, S.paper]) g.b = b; const w = 0.66, h = 1.16;
      S.leather.box(frame(s * w / 2, 0, -0.03), w, h, 0.05, cv, { k: 1.2, s: s * 0.2 }); for (const [x, y] of [[w - 0.07, h / 2 - 0.07], [w - 0.07, -h / 2 + 0.07], [0.09, h / 2 - 0.07], [0.09, -h / 2 + 0.07]]) S.brass.box(frame(s * x, y, -0.035), 0.16, 0.16, 0.075, 1); S.brass.box(frame(s * w * 0.55, 0, -0.06), 0.2, 0.34, 0.05, 0.9);
      S.paper.grid(8, 3, (u, v, o) => { o.x = s * (0.02 + u * (w - 0.06)); o.y = (v - 0.5) * (h - 0.08); o.z = 0.03 + 0.13 * Math.pow(sin(Math.min(1, u * 0.96 + 0.1) * PI), 0.6); o.u = s > 0 ? u : 1 - u; o.v = v; o.c = 1.1 - 0.4 * Math.pow(1 - u, 3); }, { out: s }); for (let j = 0; j < 4; j++) S.paper.box(frame(s * (w - 0.05 - j * 0.008), 0, 0.02 + j * 0.022, 0, 0, 0), 0.02, h - 0.1, 0.012, 0.7 + 0.1 * (j % 2), { k: 0.1 }); }
    S.leather.b = B('led'); S.leather.tube([[0, -0.6, -0.06], [0, -0.58, -0.06], [0, 0, -0.07], [0, 0.58, -0.06], [0, 0.6, -0.06]], (v) => (v === 0 || v === 1 ? 0.03 : 0.085), { s: 8, c: [0.3, 0.15, 0.09] }); S.glow.b = B('led'); S.glow.grid(2, 6, (u, v, o) => { o.x = (u - 0.5) * 0.05; o.y = (v - 0.5) * 1.02; o.z = 0.05 + 0.02 * sin(u * PI); o.b = B('led'); }); S.linen.b = B('led'); S.linen.grid(2, 8, (u, v, o) => { o.x = 0.05 + (u - 0.5) * 0.09; o.y = -0.5 - v * 0.62; o.z = 0.06 + 0.04 * sin(v * 4); o.u = u * 0.2; o.v = v; o.c = [0.75, 0.16, 0.14]; }, { out: -1 });
    // ---- the books that leave the case later on and go round her
    for (let i = 0; i < 7; i++) { const b = B('orb'); b[0] += i; b[1] += i; for (const g of [S.leather, S.paper, S.brass]) g.b = b; if (i % 3 === 1) openBook(S, frame(0, 0, 0, 0.3, 0, 0), 0.4, 0.58, 300 + i, 0.35); else book(S, frame(0, 0, 0), 0.17 + 0.05 * h2(i, 1, 99), 0.66 + 0.14 * h2(i, 2, 99), 0.5, 300 + i); }
    BODY = {}; for (const k in S) BODY[k] = S[k].geo(true); return BODY;
  }
  // ---- the robe below the hip: made anew on every page as it is drawn (drape). Two sheets: the robe, open down the front, and the pages under it
  const SK = { nu: 72, nv: 18, cols: 24, slit: 0.34 }, FP = { nu: 12, nv: 18 };
  function sheet(nu, nv, uvk, col) { const g = new THREE.BufferGeometry(), n = (nu + 1) * (nv + 1), uv = new Float32Array(n * 2), c = new Float32Array(n * 3), ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = j * (nu + 1) + i, q = col(i / nu, j / nv); uv[k * 2] = i / nu * uvk[0]; uv[k * 2 + 1] = -j / nv * uvk[1]; c[k * 3] = q[0]; c[k * 3 + 1] = q[1]; c[k * 3 + 2] = q[2]; if (i < nu && j < nv) { const d = k + nu + 1; ix.push(k, d, k + 1, k + 1, d, d + 1); } } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(ix); g.attributes.position.setUsage(THREE.DynamicDrawUsage); g.attributes.normal.setUsage(THREE.DynamicDrawUsage); return g; }

  // ================================================================ what she throws and calls up
  let THROW = null;
  function thrown() {
    if (THROW) return THROW; const three = () => { const S = {}; for (const k of ['leather', 'paper', 'brass', 'wood']) S[k] = new Geo(); return S; }, out = (S) => { const o = {}; for (const k in S) if (S[k].p.length) o[k] = S[k].geo(false); return o; };
    // a flight of pages, edge on, one behind another (it goes toward +z)
    const F = three(); for (let i = 0; i < 13; i++) { const j = h2(i, 1, 111), r = 0.3 * Math.sqrt(h2(i, 2, 111)), a = i * 2.4; F.paper.leaf(frame(cos(a) * r, sin(a) * r * 0.8 - 0.1, 0.75 - i * 0.16, PI / 2 - 0.25 + 0.5 * j, (j - 0.5) * 0.7, 0).multiply(frame(0, 0, 0, 0, 1.2 * (h2(i, 3, 111) - 0.5) + (i % 2 ? 1.1 : -0.4), 0)), 0.3 + 0.1 * j, 0.5 + 0.12 * j, 0.5 * (j - 0.5), 1.1, 0.7 * (j - 0.5)); }
    // the great tome: closed, clasped, its spine up in her hands
    const T = three(), tb = [0.36, 0.13, 0.1], tw = 0.72, th = 2.5, td = 1.9; for (const s of [-1, 1]) { T.leather.box(frame(s * tw / 2, 0, 0), 0.09, th, td, tb, { k: 0.8, s: s }); for (const y of [-1, 1]) for (const z of [-1, 1]) T.brass.box(frame(s * tw / 2, y * (th / 2 - 0.17), z * (td / 2 - 0.17)), 0.13, 0.36, 0.36, 1); T.brass.box(frame(s * tw / 2, 0, 0), 0.14, 0.6, 0.6, 0.9, { tp: 0.8 }); T.brass.box(frame(s * tw / 2, 0, 0, PI / 4, 0, 0), 0.12, 0.7, 0.7, 0.75); } T.leather.box(frame(0, 0, -td / 2), tw + 0.09, th, 0.12, tb.map((c) => c * 1.2), { k: 0.8 }); T.paper.box(frame(0, 0, 0.03), tw - 0.06, th - 0.16, td - 0.16, 0.74, { k: 0.3 }); for (const y of [-0.9, -0.45, 0, 0.45, 0.9]) T.brass.box(frame(0, y, -td / 2 - 0.05), tw + 0.12, 0.07, 0.08, 0.9); for (const y of [-0.6, 0.6]) T.brass.box(frame(0, y, td / 2 + 0.02), tw + 0.14, 0.14, 0.06, 1);
    // a bookcase that comes up out of the floor (its foot at the origin, its front toward +z)
    const C = three(), W = 3.3, H = 4.3, D = 0.8; for (const s of [-1, 1]) C.wood.box(frame(s * (W / 2 - 0.07), H / 2, 0), 0.14, H, D, 1, { k: 0.5, s: s * 0.3 }); C.wood.box(frame(0, H / 2, -D / 2 + 0.04), W - 0.2, H - 0.1, 0.06, 0.62, { k: 0.5 }); const Y = [0.1, 0.95, 1.78, 2.6, 3.42, 4.24]; Y.forEach((y, i) => C.wood.box(frame(0, y, 0), W - 0.1 + (i % 5 ? 0 : 0.26), i % 5 ? 0.09 : 0.18, D + (i % 5 ? 0 : 0.16), 1.1, { k: 0.5, s: i * 0.31 })); C.wood.box(frame(0, H + 0.2, 0), W * 0.8, 0.3, D * 0.5, 0.9, { k: 0.5, tp: 0.85 }); let sd = 500;
    for (let r = 0; r < 5; r++) { let x = -W / 2 + 0.2; const hi = Y[r + 1] - Y[r] - 0.14; while (x < W / 2 - 0.3) { sd++; const w = 0.12 + 0.17 * h2(sd, 1, 113), h = hi * (0.68 + 0.27 * h2(sd, 2, 113)); if (h2(sd, 4, 113) < 0.1) { x += 0.25; continue; } if (x + w > W / 2 - 0.16) break; const c = PALET[Math.floor(h2(sd, 5, 113) * PALET.length)], m = frame(x + w / 2, Y[r] + 0.06 + h / 2, 0.02 + 0.07 * h2(sd, 6, 113), 0, 0, (h2(sd, 7, 113) - 0.5) * 0.05); C.leather.box(m, w, h, D * 0.66, c, { k: 0.9, s: sd }); C.brass.box(sub(m, 0, h * 0.3, D * 0.33), w + 0.01, 0.03, 0.02, 0.8); C.brass.box(sub(m, 0, -h * 0.3, D * 0.33), w + 0.01, 0.03, 0.02, 0.8); x += w + 0.01; } }
    // a heavy book let fall open, face down as it comes
    const O = three(); openBook(O, frame(0, 0, 0, PI, 0, 0), 0.82, 1.15, 703, 0.5); for (let i = 0; i < 3; i++) O.paper.leaf(frame(0.2 * (i - 1), 0.1, 0.1 * i, 0.3 * (i - 1), 1.3 * i, 0.5 * (i - 1)), 0.5, 0.8, 0.6, 1);
    // pages going round (r: 1, made as wide as the ring is)
    const R = three(); for (let i = 0; i < 64; i++) { const a = i * 2.39996, j = h2(i, 1, 115), r = 1.5 + 3.5 * Math.sqrt(h2(i, 2, 115)), y = 0.4 + 2.9 * h2(i, 3, 115) * (0.4 + 0.6 * r / 5); R.paper.leaf(frame(sin(a) * r, y, cos(a) * r, 0, a + PI / 2, 0).multiply(frame(0, 0, 0, 1.3 + 0.8 * (j - 0.5), 0.7 * (h2(i, 5, 115) - 0.5), (h2(i, 4, 115) - 0.5) * 1.6)), 0.36 + 0.12 * j, 0.56 + 0.2 * j, 0.8 * (j - 0.5), 1.05, 0.6 * (j - 0.5)); }
    // the look of her: a cone of light, 1 long down +z, thin where it leaves her
    const bg = new Geo(); bg.grid(20, 6, (u, v, o) => { const a = u * TAU, r = lerp(0.05, 1, v); o.x = sin(a) * r; o.y = cos(a) * r; o.z = v; o.c = (1 - v * 0.75) * 0.8; }, { shut: true });
    return (THROW = { fly: out(F), tome: out(T), shelf: out(C), drop: out(O), ring: out(R), beam: bg.geo(false), spot: new THREE.PlaneGeometry(2.6, 2.6).rotateX(-PI / 2), halo: new THREE.PlaneGeometry(2.4, 2.4) });
  }

  // ================================================================ the body: its joints, all of them straight on the root
  const joint = (par, x, y, z, order) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); if (order) g.rotation.order = order; par.add(g); return g; };
  function buildBody(root) {
    const M = makeMats(), J = { M, root }, BG = bodyGeo(), TG = thrown(), hang = (j, g, m, shade) => { const o = new THREE.Mesh(g, m); o.castShadow = shade !== false; o.receiveShadow = shade !== false; j.add(o); return o; };
    J.pel = joint(root, ...PEL, 'YXZ'); J.che = joint(root, ...CHE, 'YXZ'); J.hed = joint(root, ...HED, 'YXZ'); J.arm = {}; for (const k of AK) J.arm[k] = { el: joint(root), hand: joint(root), g: joint(root) };
    const bones = [], inv = []; for (let i = 0; i < NB; i++) { bones.push(new THREE.Bone()); inv.push(new THREE.Matrix4()); }
    const sk = (J.sk = new THREE.Skeleton(bones, inv)); sk.update = function () { if (this.boneTexture && this.fresh) { this.fresh = false; this.boneTexture.needsUpdate = true; } }; J.skins = [];
    for (const k in BG) { const o = new THREE.SkinnedMesh(BG[k], M[k]); o.bindMode = 'detached'; o.bind(sk, new THREE.Matrix4()); o.frustumCulled = false; o.castShadow = k !== 'glow' && k !== 'eye' && k !== 'shade'; o.receiveShadow = k !== 'glow' && k !== 'eye'; root.add(o); J.skins.push(o);
      o.applyBoneTransform = function (i, v) { const a = this.geometry.attributes, Bm = this.skeleton.boneMatrices, x = v.x, y = v.y, z = v.z; v.set(0, 0, 0); for (let n = 0; n < 2; n++) { const w = n ? a.skinWeight.getY(i) : a.skinWeight.getX(i), q = (n ? a.skinIndex.getY(i) : a.skinIndex.getX(i)) * 16; if (w) { v.x += w * (Bm[q] * x + Bm[q + 4] * y + Bm[q + 8] * z + Bm[q + 12]); v.y += w * (Bm[q + 1] * x + Bm[q + 5] * y + Bm[q + 9] * z + Bm[q + 13]); v.z += w * (Bm[q + 2] * x + Bm[q + 6] * y + Bm[q + 10] * z + Bm[q + 14]); } } return v; };
      o.computeBoundingBox = function () { const b = this.boundingBox || (this.boundingBox = new THREE.Box3()); b.set(V(-2.2, 0, -2.2), V(2.2, 8.4, 2.4)); }; o.computeBoundingSphere = function () { const s = this.boundingSphere || (this.boundingSphere = new THREE.Sphere()); s.center.set(0, 4.2, 0); s.radius = 5.4; }; }
    J.skirt = hang(root, sheet(SK.nu, SK.nv, [5, 2.9], (u, v) => { const k = (0.95 - 0.4 * sst(0.55, 1, v)) * (0.85 + 0.3 * vn2(u * 30, v * 5, 121, 0)), e = Math.min(u, 1 - u) < 0.012 ? 1.5 : 1; return [k * e, k * e, k * e]; }), M.robe); J.front = hang(root, sheet(FP.nu, FP.nv, [0.9, 2.4], (u, v) => { const k = 1.0 - 0.45 * sst(0.5, 1, v); return [k, k * 0.98, k * 0.95]; }), M.scale); J.skirt.frustumCulled = J.front.frustumCulled = false; J.skirt.geometry.boundingBox = new THREE.Box3(V(-2, 0, -2), V(2, 3.6, 2)); J.front.geometry.boundingBox = new THREE.Box3(V(-1, 0, 0), V(1, 3.6, 2));
    J.halo = hang(root, TG.halo, M.halo, false); J.halo.renderOrder = 6;
    const many = (n, set, shade) => { const L = []; for (let i = 0; i < n; i++) { const j = joint(root); for (const k in set) hang(j, set[k], M[k], shade); j.visible = false; L.push(j); } return L; };
    J.fly = many(FLY, TG.fly, false); J.shelf = many(SHELVES, TG.shelf); J.drop = many(DROPS, TG.drop); J.tome = many(1, TG.tome)[0]; J.ring = many(1, TG.ring, false)[0];
    J.beam = joint(root); J.beam.visible = false; { const m = hang(J.beam, TG.beam, M.beam, false); m.renderOrder = 7; m.frustumCulled = false; } J.spot = joint(root); J.spot.visible = false; hang(J.spot, TG.spot, M.spot, false).renderOrder = 7;
    J.sig = joint(root); J.sig2 = joint(root); J.sig3 = joint(root); // (signals: no shape. sig [light, how far the catalogue is open, how fast its light runs], sig2 [form - 1, the cloth over her eyes (1 on, 0 off), catalogue shut], sig3 [the books round her, how wild, -])
    J.sig.position.set(1, 0.3, 0); J.sig2.position.set(0, 1, 0); J.m = { pel: new THREE.Matrix4(), che: new THREE.Matrix4(), hed: new THREE.Matrix4(), h: {} }; J.hem = null; J.t = 0;
    applyVariant(J, 0); return J;
  }
  function applyVariant(J, k) {
    const v = VARS[(k | 0) % VARS.length], M = J.M; J.v = v; M.robe.color.set(v.robe); M.scale.color.set(v.paper); M.paper.color.set(v.paper); M.linen.color.set(v.linen); M.leather.color.set(v.leather).multiplyScalar(1.7); M.skin.color.set('#a8947a').lerp(new THREE.Color(v.paper), 0.25); M.lightC.set(v.light); M.halo.color.setHex(v.glow); M.beam.color.setHex(0xffe9a8); M.spot.color.setHex(0xffd872);
    M.shade.color.setHex(v.glow).multiplyScalar(0.25); M.shade.emissive.setHex(v.glow); M.U.uEmb.value.setHex(v.glow).multiplyScalar(1.4); M.dPaper.color.set(v.paper); rimOf(J, 0.4, 0.4, 0.4);
  }
  // her edges take the light of the place she stands in, and never so little that she is lost against a dark wall
  function rimOf(J, r, g, b) { const q = J.v.rim, k = clamp((r + g + b) / 3 * 0.55, 0.14, 0.42); J.M.U.uRim.value.setRGB(q[0] * k, q[1] * k, q[2] * k); }

  // ================================================================ the bones, from the joints
  const t0 = V(), t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), bx = V(), by = V(), bz = V(), mB = new THREE.Matrix4(), mC = new THREE.Matrix4(), rq = new THREE.Quaternion(), rq2 = new THREE.Quaternion(), rE = new THREE.Euler(), RY = V(0, 1, 0), ONE = V(1, 1, 1);
  // bone i goes where m says (less what its points were drawn away from the middle by), its three ways made longer by sx sy sz
  function setB(J, i, m, sx, sy, sz) { const B = J.sk.boneMatrices, o = i * 16, e = m.elements, x = IB[i * 3], y = IB[i * 3 + 1], z = IB[i * 3 + 2]; sx = sx === undefined ? 1 : sx; sy = sy === undefined ? sx : sy; sz = sz === undefined ? sx : sz; for (let r = 0; r < 3; r++) { const a = e[r] * sx, b = e[4 + r] * sy, c = e[8 + r] * sz; B[o + r] = a; B[o + 4 + r] = b; B[o + 8 + r] = c; B[o + 12 + r] = e[12 + r] - a * x - b * y - c * z; } B[o + 3] = B[o + 7] = B[o + 11] = 0; B[o + 15] = 1; }
  // from S along to E: y runs down it, x as near to ref as that leaves
  function limbM(o, S, E, ref) { by.copy(E).sub(S); const l = by.length() || 1e-3; by.multiplyScalar(1 / l); bx.copy(ref).addScaledVector(by, -ref.dot(by)); let k = bx.length(); if (k < 0.3) { bx.addScaledVector(t5.set(0, 0, 1).addScaledVector(by, -by.z), (0.3 - k) * 2); k = bx.length(); if (k < 1e-3) { bx.set(by.y, -by.x, 0); k = bx.length() || 1; } } bx.multiplyScalar(1 / k); bz.crossVectors(bx, by); o.makeBasis(bx, by, bz); o.setPosition(S); return l; }
  const dt0 = (J) => Math.min(0.06, J.dt || 0);
  function rigUp(J) {
    const m = J.m, F = BI; J.pel.updateMatrix(); J.che.updateMatrix(); J.hed.updateMatrix(); m.pel.copy(J.pel.matrix); m.che.copy(J.che.matrix); m.hed.copy(J.hed.matrix);
    const dt = dt0(J), T = J.t, on = J.sig2.position.y, open = J.sig.position.y, orb = J.sig3.position.x, wild = J.sig3.position.y;
    setB(J, F.pel, m.pel); setB(J, F.che, m.che); setB(J, F.hed, m.hed); setB(J, F.band, m.hed, on > 0.5 ? 1 : 0.0001); setB(J, F.eye, m.hed, on > 0.5 ? 0.0001 : 1);
    const ce = m.che.elements, ref = t4.set(ce[0], ce[1], ce[2]).clone();
    for (const k of AK) {
      const A = J.arm[k], s = k === 'l' ? -1 : 1, S = t0.set(...SHO[k]).applyMatrix4(m.che), E = A.el.position, W = A.hand.position; let l = limbM(mB, S, E, ref); setB(J, F['u' + k], mB, 1, l / ARM.a, 1); l = limbM(mB, E, W, ref); setB(J, F['f' + k], mB, 1, l / ARM.b, 1);
      mC.compose(W, A.hand.quaternion, ONE); (m.h[k] = m.h[k] || new THREE.Matrix4()).copy(mC); setB(J, F['h' + k], mC); const c = A.g.position.x, sp = A.g.position.y, pt = A.g.position.z;
      // (c: how far the fingers close, sp: how far they spread, pt: the first of them held out by itself)
      for (let f = 0; f < 5; f++) { const th = f === 4, b0 = F['g' + k] + f * 3, L = th ? FING.th.L : FING.L[f], q = th ? 0 : (f - 1.5) / 1.5, one = f === (s < 0 ? 3 : 0) ? pt : 0, cl = lerp(c, -0.02, one), wob = 0.05 * sin(T * 1.7 + f * 1.3 + s); let m0 = mC.clone();
        if (th) m0.multiply(mB.compose(t1.set(-s * FING.th.x, FING.th.y, 0.03), rq.setFromEuler(rE.set(0.35 + 0.5 * c, 0, s * (0.55 + 0.55 * sp) * (1 - 0.5 * c), 'ZXY')), ONE)); else m0.multiply(mB.compose(t1.set(FING.x[f], FING.y[f], 0), rq.setFromEuler(rE.set(0.06 + 1.25 * cl + wob, 0, -q * (0.05 + 0.42 * sp) * (1 - 0.5 * cl), 'ZXY')), ONE));
        for (let j = 0; j < 3; j++) { if (j) m0.multiply(mB.compose(t1.set(0, FING.seg[j - 1] * L, 0), rq.setFromEuler(rE.set((th ? 0.5 : 1.15) * cl + 0.16 * (1 - one) + wob * 0.6, 0, 0)), ONE)); setB(J, b0 + j, m0); } }
    }
    // the catalogue: swinging a little on its chains, its two halves apart by `open`
    { const sw = 0.05 * sin(T * 1.3) + 0.04 * wild * sin(T * 9), M0 = mB.copy(m.che).multiply(mC.compose(t1.set(LED[0] + 0.04 * sin(T * 0.9), LED[1], LED[2]), rq.setFromEuler(rE.set(-0.16 + sw * 0.6, 0.06, 0.05 + sw)), ONE)).clone(); (J.led = J.led || new THREE.Matrix4()).copy(M0); setB(J, F.led, M0); for (const [b, s] of [[F.bl, -1], [F.br, 1]]) { mB.copy(M0).multiply(mC.makeRotationY(-s * lerp(1.32, 0.12, clamp(open, 0, 1)))); setB(J, b, mB); } }
    // the lamp on its chain: it hangs, whatever she does
    { const h = t1.set(1.5, 7.86, 0.32).sub(t2.set(...CHE)).applyMatrix4(m.che), l = J.lp || (J.lp = { x: 0, z: 0, vx: 0, vz: 0, px: h.x, pz: h.z }); const ax = (h.x - l.px) * 3, az = (h.z - l.pz) * 3; l.px = h.x; l.pz = h.z; l.vx += (-l.x * 12 - l.vx * 1.6) * dt - ax * 1.2; l.vz += (-l.z * 12 - l.vz * 1.6) * dt - az * 1.2; l.x = clamp(l.x + l.vx * dt, -1, 1); l.z = clamp(l.z + l.vz * dt, -1, 1); mB.compose(h, rq.setFromEuler(rE.set(-l.z + 0.05 * sin(T * 1.1), 0, l.x + 0.06 * sin(T * 0.8 + 1))), ONE); setB(J, F.lamp, mB); (J.lampP = J.lampP || V()).set(0, -0.86, 0).applyMatrix4(mB); }
    // (the books at her hip hang straight down too, out along the floor once she is too low for them)
    HUNG.forEach(([x, z, L, sz], i) => { const h = t1.set(x, 3.38 - PEL[1], z).applyMatrix4(m.pel), l = Math.hypot(x, z), rm = L + sz * 1.25, dn = Math.acos(clamp((h.y - 0.15) / rm, 0.05, 1)), a = Math.max(dn, 0.16) + 0.04 * sin(T * 1.2 + i * 2), ox = x / l, oz = z / l; mB.compose(h, rq.setFromAxisAngle(t2.set(-oz, 0, ox), a), ONE); setB(J, F.hg + i, mB); });
    veil(J, dt, on); orbs(J, T, orb, wild); drape(J, dt); J.sk.fresh = true;
  }
  // the two ends of the cloth: they hang from the knot and are drawn after it (in the world, so turning throws them out)
  function veil(J, dt, on) {
    const R = J.root.matrixWorld, inv = mB.copy(R).invert(), base = t1.set(HC[0], HC[1] + 0.03, HC[2] - 0.56).sub(t2.set(...HED)).applyMatrix4(J.m.hed), T = J.t, first = !J.vl; if (first) J.vl = { a: Array.from({ length: 6 }, () => V()), b: Array.from({ length: 6 }, () => V()) };
    const w = t3.copy(base).applyMatrix4(R).clone(), he = J.m.hed.elements;
    for (const [k, b0, s] of [['a', BI.va, -1], ['b', BI.vb, 1]]) { const P = J.vl[k]; P[0].copy(w); for (let i = 1; i < 6; i++) { t0.copy(P[i - 1]); t0.y -= 0.42; const lx = s * 0.1 + 0.05 * sin(T * 1.6 + i * 0.8 + s), lz = -0.13 - 0.06 * sin(T * 1.2 + i * 0.7); t2.set(lx, 0, lz).transformDirection(R).multiplyScalar(Math.hypot(lx, lz)); t0.add(t2); if (first || P[i].distanceToSquared(t0) > 9) P[i].copy(t0); else P[i].lerp(t0, 1 - Math.exp(-(9 - i) * dt)); t0.copy(P[i]).sub(P[i - 1]); const l = t0.length() || 1e-3; P[i].copy(P[i - 1]).addScaledVector(t0, 0.44 / l); if (P[i].y < 0.05) P[i].y = 0.05; }
      const X = bxT.set(he[0], he[1], he[2]); for (let i = 0; i < 6; i++) { const a = t4.copy(P[Math.min(4, i)]).applyMatrix4(inv).clone(), b = t5.copy(P[Math.min(4, i) + 1]).applyMatrix4(inv).clone(); limbM(mC, a, b, X); if (i === 5) mC.setPosition(b); IB[(b0 + i) * 3 + 1] = i * 0.44; setB(J, b0 + i, mC, on > 0.5 ? 1 : 0.0001); } }
  }
  const bxT = V();
  function orbs(J, T, k, wild) { for (let i = 0; i < 7; i++) { const a = T * (0.55 + 0.9 * wild) + i / 7 * TAU, r = 1.95 + 0.35 * sin(i * 2.1 + T * 0.7), s = clamp(k * 1.5 - i * 0.07, 0, 1); const e = sst(0, 1, s), c = J.m.che.elements; t0.set(lerp(0, sin(a) * r, e), lerp(0, -0.35 + 0.9 * sin(i * 1.7) + 0.2 * sin(T * 1.3 + i), e), lerp(-1.1, cos(a) * r * 0.95, e)); t0.x += c[12]; t0.y += c[13]; t0.z += c[14]; mB.compose(t0, rq.setFromEuler(rE.set(0.5 * sin(T * 0.9 + i), a + 1.2 + T * 0.3, 0.6 * sin(T * 0.7 + i * 2))), ONE); setB(J, BI.orb + i, mB, Math.max(0.0001, s)); } }
  // the robe: hung from the hip, its hem on the floor and dragged after her
  const HX = new Float32Array(26), HZ = new Float32Array(26), pt0 = V();
  function drape(J, dt) {
    const R = J.root.matrixWorld, e = R.elements, P = J.m.pel, n = SK.cols, T = J.t, first = !J.hem; if (first) J.hem = new Float32Array(n * 2); const H = J.hem, ry = J.pel.position.y, px = J.pel.position.x, pz = J.pel.position.z, low = clamp(1 - ry / PEL[1], 0, 1), fl = J.lift || 0, det = e[0] * e[10] - e[2] * e[8] || 1;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, r = (1.62 + 0.75 * low + 0.12 * sin(a * 3 + 1)) * (1 + 0.22 * Math.max(0, -cos(a))), lx = px + sin(a) * r, lz = pz + cos(a) * r - 0.14, wx = e[0] * lx + e[8] * lz + e[12], wz = e[2] * lx + e[10] * lz + e[14]; let hx = H[i * 2], hz = H[i * 2 + 1];
      if (first || Math.hypot(hx - wx, hz - wz) > 6) { hx = wx; hz = wz; } else { const k = 1 - Math.exp(-(4.2 + 2.5 * Math.max(0, cos(a))) * dt); hx += (wx - hx) * k; hz += (wz - hz) * k; const dx = hx - wx, dz = hz - wz, d = Math.hypot(dx, dz), mx = 1.15; if (d > mx) { hx = wx + dx / d * mx; hz = wz + dz / d * mx; } }
      H[i * 2] = hx; H[i * 2 + 1] = hz; const qx = hx - e[12], qz = hz - e[14]; HX[i] = (qx * e[10] - qz * e[8]) / det; HZ[i] = (e[0] * qz - e[2] * qx) / det;
    }
    const at = (a, v, o, inner) => { const c = (((a / TAU) % 1) + 1) % 1 * n, i = Math.floor(c) % n, j = (i + 1) % n, f = c - Math.floor(c), g = f * f * (3 - 2 * f), hx = HX[i] + (HX[j] - HX[i]) * g, hz = HZ[i] + (HZ[j] - HZ[i]) * g, q = pt0.set(sin(a) * 0.7, -0.45, cos(a) * 0.57).applyMatrix4(P), sa = sin(a), ca = cos(a);
      const w = v * v * (0.35 + 0.65 * v), fold = v * (0.5 + 0.5 * v) * (0.17 * sin(a * 11 + 1.2 * sin(a * 2 + 1)) + 0.07 * sin(a * 23 + 2)) + 0.035 * v * sin(T * 1.1 + a * 3), bul = sin(Math.min(1, v * 1.05) * PI) * (0.06 + 0.7 * low) + fold - (inner ? 0.05 + 0.1 * v : 0), y1 = 0.035 + fl + 0.03 * sin(a * 11), yv = 1 - Math.pow(1 - v, 1.0 + 0.9 * sst(0.6, 1, v)); o.x = lerp(q.x, hx, w) + sa * bul; o.z = lerp(q.z, hz, w) + ca * bul; o.y = Math.max(y1, lerp(q.y, y1, Math.min(1, yv * 1.06)) + 0.3 * low * sin(v * PI)); };
    fill(J.skirt.geometry, SK.nu, SK.nv, (u, v, o) => { const s = SK.slit * (0.9 + 0.55 * v), k = Math.min(u, 1 - u); at(lerp(s, TAU - s, u), v, o); if (k < 0.03) { const q = (0.03 - k) / 0.03, a = lerp(s, TAU - s, u); o.x += sin(a) * 0.07 * q * v; o.z += cos(a) * 0.1 * q * v; } });
    fill(J.front.geometry, FP.nu, FP.nv, (u, v, o) => { const s = SK.slit * (1.15 + 0.6 * v); at(lerp(-s, s, u), v * 0.985, o, 1); });
  }
  const fo = { x: 0, y: 0, z: 0 };
  function fill(g, nu, nv, f) {
    const p = g.attributes.position.array, n = g.attributes.normal.array, w = nu + 1; let k = 0; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { f(i / nu, j / nv, fo); p[k++] = fo.x; p[k++] = fo.y; p[k++] = fo.z; }
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = (j * w + Math.max(0, i - 1)) * 3, b = (j * w + Math.min(nu, i + 1)) * 3, c = (Math.max(0, j - 1) * w + i) * 3, d = (Math.min(nv, j + 1) * w + i) * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[c], vy = p[d + 1] - p[c + 1], vz = p[d + 2] - p[c + 2], x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux, l = Math.hypot(x, y, z) || 1, o = (j * w + i) * 3; n[o] = x / l; n[o + 1] = y / l; n[o + 2] = z / l; }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }

  // ================================================================ a pose, set on the joints
  // p: the hip (where, pitch p, turn w, roll r), c: the breast, h: the head (their own turns, in the root's space). A hand (l r): x y z, p a the way it
  // points (p: 0 straight down, up to PI; a: round from ahead), k: how much of that is simply on along the forearm, c: closed, s: spread, o: one finger out
  const REST = {
    px: 0, py: 3.75, pz: -0.1, pp: 0.02, pw: 0, pr: 0, cp: 0.17, cw: 0.04, cr: -0.03, hp: 0.16, hw: 0, hr: 0.08, nt: 1, cr2: 0,
    lx: -1.95, ly: 1.5, lz: 0.75, lp: 0.25, la: 0.2, lk: 0.6, lc: 0.24, ls: 0.35, lo: 0,
    rx: 2.0, ry: 4.3, rz: 1.35, rp: 2.7, ra: 0.6, rk: 0.05, rc: 0.3, rs: 0.5, ro: 0.6,
  };
  // on her hands: how she goes about once the cloth is gone
  const CRAWL = { py: 2.35, pz: -0.9, pp: 0.75, cp: 1.05, cw: 0, cr: 0, hp: 0.2, hr: 0, nt: 0, cr2: 1, lx: -2.3, ly: 0.5, lz: 2.9, lp: 1.15, la: -0.15, lk: 0, lc: 0.12, ls: 0.9, rx: 2.2, ry: 0.5, rz: 2.4, rp: 1.15, ra: 0.15, rk: 0, rc: 0.12, rs: 0.9, ro: 0 };
  const HALF = { py: 3.0, pz: -0.5, pp: 0.35, cp: 0.6, hp: 0.1, nt: 0, cr2: 0.5 };
  // in the hall before anyone has come: sunk down over a book
  const READ = { py: 0.95, pz: -0.35, pp: 0.12, cp: 0.62, cw: 0.05, cr: 0.03, hp: 0.95, hw: 0.1, hr: 0.05, nt: 0.4, lx: -0.95, ly: 1.0, lz: 2.0, lp: 1.3, la: 0.35, lk: 0.1, lc: 0.35, ls: 0.4, rx: 0.8, ry: 0.95, rz: 2.15, rp: 1.35, ra: -0.3, rk: 0.1, rc: 0.25, rs: 0.3, ro: 0.8 };
  const KEYS = Object.keys(REST), HANDK = new Set(['lx', 'ly', 'lz', 'rx', 'ry', 'rz']);
  const POLE0 = { l: V(-0.8, -0.1, -0.75), r: V(0.75, -0.5, -0.55) }, POLE = { l: V(-0.85, 0.45, -0.4), r: V(0.85, 0.45, -0.4) }, POLEC = { l: V(-0.75, 0.9, -0.1), r: V(0.75, 0.9, -0.1) }, PALM = { l: V(0.6, -0.35, 0.5), r: V(-0.6, -0.35, 0.5) };
  function elbow(o, S, W, a, b, pole) { const D = t1.copy(W).sub(S), d0 = D.length() || 1e-3; D.multiplyScalar(1 / d0); if (d0 >= a + b - 0.01) return o.copy(S).addScaledVector(D, d0 * a / (a + b)); const d = Math.max(d0, Math.abs(a - b) + 0.02), x = clamp((a * a + d * d - b * b) / (2 * d), -a, a), h = Math.sqrt(Math.max(0, a * a - x * x)); t2.copy(pole).addScaledVector(D, -pole.dot(D)); if (t2.lengthSq() < 1e-4) t2.set(1, 0, 0).addScaledVector(D, -D.x); t2.normalize(); return o.copy(S).addScaledVector(D, x * (d0 < d ? d0 / d : 1)).addScaledVector(t2, h); }
  const frameQ = (q, y, z) => { bx.crossVectors(y, z); if (bx.lengthSq() < 1e-5) bx.set(1, 0, 0).addScaledVector(y, -y.x); bx.normalize(); bz.crossVectors(bx, y); mB.makeBasis(bx, y, bz); return q.setFromRotationMatrix(mB); };
  const hS = V(), hD = V(), hP = V();
  function poseJ(J, A, jy, PQ) {
    J.pel.position.set(A.px, A.py + jy, A.pz); J.pel.rotation.set(A.pp, A.pw, A.pr); J.che.rotation.set(A.cp, A.cw, A.cr); J.hed.rotation.set(A.hp, A.hw, A.hr);
    rq.copy(J.pel.quaternion).slerp(J.che.quaternion, 0.5); J.che.position.set(0, CHE[1] - PEL[1], 0).applyQuaternion(rq).add(J.pel.position); rq2.copy(J.che.quaternion).slerp(J.hed.quaternion, 0.45); J.hed.position.set(0, 0.8, 0.05).applyQuaternion(J.che.quaternion).add(t0.set(0, 0.27, 0.05).applyQuaternion(rq2)).add(J.che.position); J.che.updateMatrix();
    for (const k of AK) {
      const R = J.arm[k], sh = hS.set(...SHO[k]).applyMatrix4(J.che.matrix); R.hand.position.set(A[k + 'x'], A[k + 'y'] + jy, A[k + 'z']); hP.copy(POLE[k]).lerp(POLE0[k], clamp(A.nt, 0, 1)).lerp(POLEC[k], clamp(A.cr2, 0, 1)); elbow(R.el.position, sh, R.hand.position, ARM.a, ARM.b, hP); hD.copy(R.hand.position).sub(R.el.position).normalize();
      const p = A[k + 'p'], a = A[k + 'a'], u = clamp(A[k + 'k'], 0, 1); hD.multiplyScalar(u); hD.x += sin(a) * sin(p) * (1 - u); hD.y -= cos(p) * (1 - u); hD.z += cos(a) * sin(p) * (1 - u); if (hD.lengthSq() < 1e-4) hD.set(0, -1, 0); hD.normalize(); frameQ(R.hand.quaternion, hD, PQ && PQ[k] ? PQ[k] : p > 1.1 && u < 0.3 && A.cr2 > 0.4 ? DOWNP : PALM[k]); R.g.position.set(clamp(A[k + 'c'], 0, 1.2), clamp(A[k + 's'], 0, 1.4), clamp(A[k + 'o'], 0, 1));
    }
  }
  const DOWNP = V(0, -1, 0.25);

  // ================================================================ her sounds: paper, old wood, cloth, and a breath (sent to the others with the foes' own: foemoves.js MV.S)
  function sounds() {
    const S = G.FoeMoves && G.FoeMoves.S; if (!S || S.lbRustle) return;
    // (many leaves turned over at once, for d)
    S.lbRustle = (pos, d, v) => { d = d || 0.6; return G.sfx.make(pos, d, v || 0.7, (k) => { const n = Math.round(d * 30); for (let i = 0; i < n; i++) { const t = k.t + (i + Math.random()) / n * d, e = Math.sin(Math.PI * Math.min(1, (i + 1) / n * 1.1)); k.nz({ t, f: [['bandpass', k.vr(3100, 0.4), 1.6]], g: (0.35 + 0.5 * Math.random()) * e, a: 0.006, d: k.vr(0.035, 0.5) }); } k.nz({ buf: 'pink', f: [['bandpass', 1500, 0.7]], g: 0.22, a: d * 0.3, d: d * 0.7 }); }); };
    // (a sheaf let go like a blade)
    S.lbBlade = (pos) => G.sfx.make(pos, 0.5, 0.9, (k) => { k.nz({ f: [['bandpass', 5200, 1.2, 1700, 0.3]], g: 0.9, a: 0.01, d: 0.3 }); k.nz({ t: k.t + 0.01, buf: 'pink', f: [['bandpass', 900, 0.9]], g: 0.5, d: 0.12 }); for (let i = 0; i < 9; i++) k.nz({ t: k.t + i * 0.022, f: [['bandpass', k.vr(3600, 0.3), 2.5]], g: 0.4 * (1 - i / 12), d: 0.018 }); });
    // (the tome brought down: a great flat clap, and boards under it)
    S.lbTome = (pos) => G.sfx.make(pos, 1.1, 1.0, (k) => { k.tn({ f0: 118, f1: 38, g: 0.95, d: 0.34 }); k.nz({ f: [['lowpass', 2600]], g: 1.0, d: 0.05 }); k.nz({ t: k.t + 0.006, buf: 'brown', f: [['lowpass', 460]], g: 1.0, d: 0.36 }); k.nz({ t: k.t + 0.02, buf: 'pink', f: [['bandpass', 720, 0.8]], g: 0.6, d: 0.16 }); for (let i = 0; i < 12; i++) k.nz({ t: k.t + 0.1 + Math.random() * 0.6, f: [['bandpass', k.vr(3000, 0.4), 2]], g: 0.16, d: 0.03 }); });
    // (wood taking a load)
    S.lbCreak = (pos, d) => { d = d || 0.9; return G.sfx.make(pos, d, 0.8, (k) => { let t = k.t; const f = k.vr(210, 0.15), n = Math.round(d * 26); for (let i = 0; i < n; i++) { t += k.vr(d / n * (0.75 + 0.5 * Math.abs(Math.sin(i * 0.4))), 0.4); k.tn({ t, f0: f * (1 + 0.5 * Math.sin(i * 0.21)), f1: f * 0.9, g: 0.22, d: 0.03, type: 'sawtooth', lp: 1300 }); k.nz({ t, f: [['bandpass', f * 5.2, 9]], g: 0.8, d: 0.02 }); } }); };
    // (a bookcase come down with all that is on it)
    S.lbCrash = (pos) => G.sfx.make(pos, 1.3, 1.0, (k) => { k.tn({ f0: 96, f1: 34, g: 0.9, d: 0.3 }); k.nz({ f: [['lowpass', 3200]], g: 0.9, d: 0.06 }); k.nz({ buf: 'brown', f: [['lowpass', 600]], g: 0.9, d: 0.3 }); for (let i = 0; i < 16; i++) { const t = k.t + 0.03 + Math.pow(Math.random(), 1.4) * 0.8; k.tn({ t, f0: k.vr(190, 0.35), f1: 80, g: 0.24, d: 0.06 }); k.nz({ t, buf: 'pink', f: [['bandpass', k.vr(1100, 0.5), 1.4]], g: 0.45, d: 0.05 }); } });
    S.lbThud = (pos) => G.sfx.make(pos, 0.6, 0.95, (k) => { k.tn({ f0: 150, f1: 48, g: 0.7, d: 0.16 }); k.nz({ f: [['lowpass', 2400]], g: 0.8, d: 0.04 }); k.nz({ t: k.t + 0.01, buf: 'pink', f: [['bandpass', 800, 0.9]], g: 0.6, d: 0.12 }); for (let i = 0; i < 6; i++) k.nz({ t: k.t + 0.06 + Math.random() * 0.3, f: [['bandpass', 3000, 2]], g: 0.18, d: 0.03 }); });
    // (a long breath through the teeth: be quiet)
    S.lbHush = (pos, d) => { d = d || 1.1; return G.sfx.make(pos, d, 1.0, (k) => { k.nz({ f: [['bandpass', 5600, 1.6, 4300, d]], g: 0.95, a: d * 0.22, d: d * 0.75 }); k.nz({ f: [['bandpass', 2900, 2.4]], g: 0.4, a: d * 0.25, d: d * 0.7 }); }); };
    // (whispering from every side)
    S.lbMurmur = (pos, d) => { d = d || 1.4; return G.sfx.make(pos, d, 0.7, (k) => { let t = k.t; while (t < k.t + d) { const l = k.vr(0.09, 0.5); k.nz({ t, f: [['bandpass', k.vr(2100, 0.45), 5]], g: 0.5 + 0.5 * Math.random(), a: l * 0.3, d: l }); if (Math.random() < 0.35) k.nz({ t, f: [['bandpass', 6100, 3]], g: 0.35, a: 0.02, d: 0.07 }); t += k.vr(0.12, 0.5); } }); };
    // (her voice, once she uses it: thin, many notes close together)
    S.lbWail = (pos, d) => { d = d || 1.3; return G.sfx.make(pos, d, 1.0, (k) => { for (const [f, g] of [[392, 0.2], [415, 0.18], [587, 0.15], [784, 0.12], [1175, 0.07]]) { const n = Math.round(d * 9); for (let i = 0; i < n; i++) { const q = i / n, w = f * (1 + 0.1 * q + 0.02 * Math.sin(q * 40)); k.tn({ t: k.t + q * d, f0: w, f1: w * 1.015, g: g * Math.sin(Math.PI * Math.min(1, q * 1.4 + 0.1)), a: 0.03, d: d / n * 1.5, type: 'sawtooth', lp: 2600 }); } } k.nz({ f: [['bandpass', 3400, 1.2]], g: 0.4, a: d * 0.2, d: d * 0.8 }); }); };
    S.lbRip = (pos) => G.sfx.make(pos, 0.7, 0.95, (k) => { for (let i = 0; i < 34; i++) { const q = i / 34; k.nz({ t: k.t + q * 0.42 + Math.random() * 0.008, f: [['bandpass', k.vr(1700 + 2200 * q, 0.2), 1.8]], g: 0.9 * (0.4 + 0.6 * q), d: 0.014 }); } });
    S.lbChain = (pos) => G.sfx.make(pos, 0.6, 0.55, (k) => { for (let i = 0; i < 9; i++) { const t = k.t + Math.random() * 0.4, f = k.vr(2700, 0.3); k.tn({ t, f0: f, f1: f * 0.98, g: 0.1, d: 0.07 }); k.tn({ t, f0: f * 1.53, f1: f * 1.5, g: 0.06, d: 0.05 }); k.nz({ t, f: [['bandpass', 4200, 3]], g: 0.2, d: 0.012 }); } });
    // (a long hand set down on the boards)
    S.lbHand = (pos) => G.sfx.make(pos, 0.3, 0.7, (k) => { k.tn({ f0: 120, f1: 60, g: 0.5, d: 0.09 }); for (let i = 0; i < 4; i++) k.nz({ t: k.t + i * 0.012, f: [['bandpass', k.vr(1500, 0.3), 2.5]], g: 0.45, d: 0.015 }); });
    S.lbGaze = (pos, d) => { d = d || 2; return G.sfx.make(pos, d, 0.6, (k) => { for (const [f, g] of [[233, 0.16], [349, 0.12], [466, 0.1], [935, 0.05]]) k.tn({ f0: f * 0.97, f1: f * 1.03, fd: d, g, a: 0.15, d: d * 0.85, type: 'triangle' }); k.nz({ f: [['bandpass', 7200, 4]], g: 0.16, a: 0.2, d: d * 0.8 }); }); };
  }

  // ================================================================ what flies off her: leaves, thrown up, turning over, coming down slowly; books and split boards, falling as they are heavy. They lie a while
  // (one lot of each for all of her kind in the hall)
  const LV = { m: null, any: 0, P: { leaf: { n: 170 }, book: { n: 44 }, wood: { n: 60 } } };
  function leaves() {
    if (LV.m) return LV.m; const T = surfaces(), g = new Geo(), bx = (c, w, h, d, col) => c.box(frame(0, 0, 0), w, h, d, col); g.leaf(frame(0, -0.25, 0), 0.34, 0.5, 0.35, 1.05, 0.3);
    const bk = new Geo(), wd = new Geo(); bx(bk, 0.21, 0.28, 0.065, 0.9); bx(wd, 0.055, 0.4, 0.02, 0.95);
    const mat = (t, c, o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: t.map, color: c, roughness: 0.9, metalness: 0, vertexColors: true }, o)); m.userData.regrained = true; m.envMapIntensity = 0.5; return m; };
    const Z = { leaf: [g, mat(T.page, 0xe8dcb8, { side: THREE.DoubleSide })], book: [bk, mat(T.leather, 0x7a3c2c)], wood: [wd, mat(T.wood, 0xc8a078)] }; LV.m = new THREE.Group(); mB.makeScale(0, 0, 0);
    for (const k in LV.P) { const q = LV.P[k], o = (q.o = new THREE.InstancedMesh(Z[k][0].geo(false), Z[k][1], q.n)); o.frustumCulled = false; o.castShadow = false; o.receiveShadow = true; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.L = []; q.i = 0; for (let i = 0; i < q.n; i++) { q.L[i] = { p: V(), v: V(), a: V(), w: V(), t: 0, s: 1 }; o.setMatrixAt(i, mB); } LV.m.add(o); }
    return LV.m;
  }
  function throwBits(kind, p, n, v, up) {
    const P = LV.P[kind]; if (!LV.m || !LV.m.parent || !P) return;
    for (let i = 0; i < n; i++) { const q = P.L[(P.i = (P.i + 1) % P.n)], a = Math.random() * TAU, e = Math.random(), r = v * (0.35 + 0.65 * Math.random()); q.p.set(p.x + (Math.random() - 0.5) * 0.7, p.y + (Math.random() - 0.5) * 0.7, p.z + (Math.random() - 0.5) * 0.7); q.v.set(Math.sin(a) * r * (0.5 + 0.5 * e), r * (0.35 + 0.75 * Math.random()) * (up === undefined ? 1 : up), Math.cos(a) * r * (0.5 + 0.5 * e)); q.a.set(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU); q.w.set((Math.random() - 0.5) * 11, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 11); q.t = (kind === 'leaf' ? 2.6 : 2.0) + Math.random() * 1.8; q.s = kind === 'leaf' ? 0.7 + 0.7 * Math.random() : 0.6 + 0.7 * Math.random(); q.fl = undefined; q.ph = Math.random() * TAU; q.b = 0; }
  }
  function tickLeaves(dt) {
    if (!LV.m || !LV.m.parent || !(dt > 0)) return; const w = G.world;
    for (const kind in LV.P) {
      const P = LV.P[kind], o = P.o, leaf = kind === 'leaf', low = leaf ? 0.05 : kind === 'book' ? 0.07 : 0.03; let any = 0;
      for (let i = 0; i < P.n; i++) {
        const q = P.L[i]; if (!(q.t > 0)) continue; any = 1; q.t -= dt;
        if (q.fl === undefined) { const f = w && w.floorBelow ? w.floorBelow(q.p.x, q.p.y + 0.3, q.p.z) : 0; q.fl = f > -1 ? f : -40; }
        if (q.p.y > q.fl + low) {
          if (leaf) { const k = Math.exp(-2.3 * dt); q.v.x = q.v.x * k + Math.sin(q.ph + q.t * 3.1) * 1.4 * dt; q.v.z = q.v.z * k + Math.cos(q.ph + q.t * 2.7) * 1.4 * dt; q.v.y = Math.max(-1.9, q.v.y * k - 6.5 * dt); q.w.multiplyScalar(Math.exp(-0.5 * dt)); } else q.v.y -= 19 * dt;
          q.p.addScaledVector(q.v, dt); q.a.addScaledVector(q.w, dt);
          if (q.p.y < q.fl + low) { q.p.y = q.fl + low; if (!leaf && q.v.y < -3.5 && q.b < 2) { q.b++; q.v.y *= -0.3; q.v.x *= 0.5; q.v.z *= 0.5; q.w.multiplyScalar(0.6); q.p.y += 0.01; } else q.a.set(-PI / 2, 0, q.a.y); }
        }
        const s = q.s * clamp(q.t * 2.5, 0, 1); mB.compose(q.p, rq.setFromEuler(rE.set(q.a.x, q.a.y, q.a.z)), t1.set(s, s, s)); o.setMatrixAt(i, mB);
      }
      if (any || P.any) o.instanceMatrix.needsUpdate = true; P.any = any; o.visible = !!any;
    }
  }

  // ================================================================ the guardian
  function setup() {
    const BS = G.bosses, U = G.U; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    sounds(); { const VV = G.FoeMoves && G.FoeMoves.V; if (VV) VV.lbBits = (k, p, n, v, up) => throwBits(k, p, n, v, up); }
    const Pl = () => G.player, FX = () => G.fx, VX = () => G.vfx;
    const sfx = (fn, ...a) => { try { if (G.sfx[fn]) G.sfx[fn](...a); } catch (e) { /* no sound */ } };
    const snd = (name, pos, ...a) => sfx('foeMove', name, pos, ...a);
    const T0 = V(), T1 = V(), T2 = V(), T3 = V(), T4 = V(), T5 = V(), T7 = V(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E0 = new THREE.Euler(), UP = V(0, 1, 0), FW = V(0, 0, 1), DUST = 0x8c7c62;
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
    const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
    const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const READP = Object.assign({}, REST, READ), ALL4 = Object.assign({}, REST, CRAWL);
    // bent double over the torn catalogue / thrown back crying / a heap on the floor
    const DOWN = { py: 1.9, pz: -0.5, pp: 0.5, cp: 1.15, cr: 0.12, cw: 0.1, hp: 1.15, hr: 0.25, nt: 0.2, cr2: 0.4, lx: -1.5, ly: 0.75, lz: 1.9, lp: 1.2, la: -0.2, lk: 0.1, lc: 0.3, ls: 0.7, rx: 0.5, ry: 2.5, rz: 1.75, rp: 1.2, ra: -1.2, rk: 0.1, rc: 0.6, rs: 0.2, ro: 0 };
    const CRY = { py: 3.95, pz: 0.15, pp: -0.12, cp: -0.32, cw: 0, cr: 0, hp: -0.6, hr: 0.1, nt: 0, cr2: 0, lx: -3.9, ly: 6.0, lz: 0.5, lp: 2.0, la: -1.2, lk: 0.5, lc: 0.05, ls: 1.2, lo: 0, rx: 3.8, ry: 6.3, rz: 0.4, rp: 2.1, ra: 1.2, rk: 0.5, rc: 0.05, rs: 1.2, ro: 0 };
    const HEAP = { py: 0.55, pz: -0.3, pp: 0.5, cp: 1.42, cr: 0.2, cw: 0.15, hp: 1.5, hr: 0.5, nt: 0, cr2: 0.6, lx: -2.9, ly: 0.25, lz: 1.9, lp: 1.5, la: -0.5, lk: 0, lc: 0.2, ls: 0.7, rx: 2.4, ry: 0.25, rz: 2.8, rp: 1.5, ra: 0.3, rk: 0, rc: 0.15, rs: 0.8, ro: 0 };
    const QUIET = { rx: 0.42, ry: 5.5, rz: 1.42, rp: 2.75, ra: -0.35, rk: 0, rc: 0.85, rs: 0.1, ro: 1, cp: 0.12, hp: 0.12 };
    const mix = (T, P, q) => { for (const n in P) T[n] = lerp(T[n], P[n], q); return T; };

    class Librarian extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = [NUM.p2, NUM.p3];
        this.bloodColor = 0x14161c;
        this.S = { radius: NUM.radius, speed: NUM.speed, stride: 3, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root)); J.height = 7.6; J.anim = (b, dt) => { b.t += dt; b._dt = dt; b.idlePose(); b.animate(dt); b.updateHits(); };
        this.real = typeof world.query === 'function';
        this.variant = 0; this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z - 8); this.yaw = 0;
        // what a shot hits: head, trunk, robe, the bookcase; a row along each arm (updateHits); and the catalogue, a part of its own
        const H = [
          { n: J.hed, r: 0.52, part: 'head', o: V(0, 0.46, 0.16) }, { n: J.che, r: 0.78, part: 'body', o: V(0, 0.1, 0) }, { n: J.che, r: 0.62, part: 'body', o: V(0, -0.65, 0) }, { n: J.pel, r: 0.74, part: 'body', o: V(0, 0, 0) },
          { n: J.che, r: 0.82, part: 'body', o: V(-0.72, 0.85, -0.98) }, { n: J.che, r: 0.82, part: 'body', o: V(0.68, 0.85, -0.98) }, { n: J.che, r: 0.82, part: 'body', o: V(-0.72, -0.55, -0.98) }, { n: J.che, r: 0.82, part: 'body', o: V(0.68, -0.55, -0.98) },
          { r: 0.95, part: 'body' }, { r: 1.2, part: 'body' },
        ];
        this.nR = 8; this.nH = H.length; for (let i = 0; i < 16; i++) H.push({ r: i % 8 > 5 ? 0.34 : 0.33, part: 'leg' });
        this.main = this.part({ name: def.name, hitW: H, blood: this.bloodColor, radius: NUM.radius, height: 7.4 });
        this.main.dmgMul = (info) => this.dmgMulOf(info);
        const lh = Math.round(this.maxHp * NUM.bookHp);
        this.book = this.part({ name: '胸の大目録', shared: false, hp: lh, maxHp: lh, hitW: [{ n: J.che, r: 0.66, part: 'core', o: V(LED[0], LED[1], LED[2] + 0.12) }], radius: 0.6, height: 1.2, blood: 0xe8dcb8 });
        this.book.die = () => false; this.book.dmgMul = () => this.bookMul(); this.bookSeen = lh; this.bookMx = lh; this.bookOut = 0;
        // state
        this.state = this.real ? 'intro' : 'fight'; this.introT = 0; this.cd = 2; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1;
        this.minions = []; this.owned = []; this.lastK = null; this.lastAt = {}; this.graceT = 0; this.stunT = 0;
        this.mv = 0; this.jumpY = 0; this.kk = 0; this.murT = 7; this.on = 1;
        this.T = Object.assign({}, READP); this.A = Object.assign({}, READP); this.B = Object.assign({}, READP);
        this.look = { light: 0.4, open: 0.35, wild: 0, orb: 0, gaze: 0 }; this.lk = { light: 0.4, open: 0.35, wild: 0, orb: 0, gaze: 0 };
        this.hands = AK.map((k, i) => ({ k, i, p: V(), from: V(), to: V(), t: 1, sw: false, w: 0 }));
        this.shots = J.fly.map((n) => ({ n, on: 0, o: V(), p: V(), az: 0, d: 0, a: 0 })); this.cases = J.shelf.map((n) => ({ n, on: 0, p: V(), yaw: 0, t: 0 })); this.falls = J.drop.map((n) => ({ n, on: 0, c: V(), t: 0, T: 1 }));
        if (this.real) this.leaf = this.own(leaves());
        // the lamp over her shoulder, one of the hall's own lights
        this.light = { pos: V(), color: new THREE.Color(VARS[0].glow), intensity: 0, range: 14, flame: 0, emit: false, ph: 0, prio: 5, steady: true };
        if (world.lightSources) world.lightSources.push(this.light);
        if (world.fbLibProps) { for (const g of world.fbLibProps) { if (g.parent) g.parent.remove(g); if (g.userData.sk) g.userData.sk.dispose(); } world.fbLibProps = null; }
        if (!this.real) { this.idlePose(); for (const P of [this.A, this.B]) Object.assign(P, this.T); this.look.light = this.lk.light = 1; }
        this.placeAll(); this.animate(0); this.updateHits();
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant); }
      own(o) { G.scene.add(o); this.owned.push(o); return o; }
      phaseText() {
        const a = this.act, k = a && a.k;
        if (this.state === 'stun') return '💫 大目録が破れた — 総攻撃！';
        if (k === 'hush') return '🤫 静粛 — 走らず撃つな';
        if (k === 'gaze') return '⚠ 視線 — 走り続けるか物陰へ';
        const HINT = { swipe: '⚠ 薙ぎ払い — 跳べ', slam: '⚠ 大書の叩きつけ — 円から出て衝撃は跳べ', volley: '⚠ ページの刃 — 列の間へ', shelves: '⚠ 本棚の将棋倒し — 線から横へ', whirl: '⚠ ページの渦 — 離れて隙間へ', rush: '⚠ 突進 — 線から横へ' };
        if (k && HINT[k]) return HINT[k] + (this.bookOut <= 0 && (k === 'volley' || k === 'whirl') ? '　|　大目録に被ダメージ+80%' : '');
        if (this.bookOut > 0) return this.phase >= 3 ? '目隠しが裂けている（被ダメージ+15%）' : '大目録が閉じている';
        return this.phase >= 3 ? '目隠しが裂けている（被ダメージ+15%）　|　胸の大目録が弱点' : '胸の大目録が弱点　|　壊すと怯む';
      }
      common() { let m = this.phase >= 3 ? NUM.mul.bare : 1; if (this.state === 'stun') m *= NUM.mul.stun; return m; }
      dmgMulOf(info) { return (info && info.part === 'leg' ? NUM.mul.limb : 1) * this.common(); }
      bookMul() { const k = this.act && this.act.k; return (k === 'volley' || k === 'whirl' ? NUM.mul.bookOpen : NUM.mul.book) * this.common(); }
      dispose() { this._off = 1; super.dispose(); }
      extraDispose() {
        if (this.dead && !this._off) return; // (called at the killing blow too, bosses.js purgeHazards: her lamp is still wanted while she falls)
        if (this.leaf && BS.list && BS.list.some((b) => b && b !== this && b.leaf && !b._off)) this.owned = this.owned.filter((o) => o !== this.leaf); // (another of them still throws them about)
        for (const o of this.owned) if (o.parent) o.parent.remove(o);
        this.owned = []; this.J.sk.dispose(); for (const o of [this.J.skirt, this.J.front]) o.geometry.dispose();
        const L = this.world && this.world.lightSources, i = L ? L.indexOf(this.light) : -1; this.light.intensity = 0; if (i >= 0) L.splice(i, 1);
      }
      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt; this._dt = dt;
        if (!this._placed) { this._placed = 1; this.placeAll(); } // (a group's guardian is moved aside after it is made: multiboss.js)
        const P = Pl(), frac = this.hp / this.maxHp;
        this.updBook(dt);
        if (this.state !== 'intro' && this.state !== 'shift') { if (this.phase === 1 && frac <= NUM.p2) this.beginShift(2); else if (this.phase === 2 && frac <= NUM.p3) this.beginShift(3); }
        if (this.graceT > 0) this.graceT -= dt;
        this.mv = 0; this.kk = 0;
        // (an attack set from outside - tests/bosstest.js - is run at once, whatever she was doing)
        if (this.act && this.state !== 'fight') this.state = 'fight';
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'stun') this.updStun(dt);
        else if (this.act) this.runAct(dt);
        else {
          this.idlePose();
          const dh = this.playerDistH(), w = U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw), m = NUM.turn * this.speedK * dt; this.yaw += clamp(w, -m, m) * Math.min(1, Math.abs(w) * 2.5 + 0.15);
          if (dh > NUM.range) this.stepMove((P.pos.x - this.pos.x) / dh, (P.pos.z - this.pos.z) / dh, NUM.speed * this.speedK * this.glide(), dt);
          else if (dh < 4) this.stepMove(-(P.pos.x - this.pos.x) / (dh || 1), -(P.pos.z - this.pos.z) / (dh || 1), NUM.speed * 0.6, dt);
          this.cd -= dt * this.speedK * this.tempo;
          if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
        }
        // (the last hall of extra has holes, and the others of a group push: put out over one, she draws back on to the floor she stood on last)
        if (this.world.tiles) { const g = this._foot || (this._foot = this.pos.clone()); if (this.floorUnder(this.pos.x, this.pos.z, 0.6)) g.copy(this.pos); else { const x = g.x - this.pos.x, z = g.z - this.pos.z, l = Math.hypot(x, z), q = l > 1e-4 ? Math.min(1, 9 * dt / l) : 0; this.pos.x += x * q; this.pos.z += z * q; } }
        // a heavy hit rocks her back (a burst of damage over a short time: shotgun, explosive)
        const lost = (this._hp0 ?? this.hp) - this.hp; this._hp0 = this.hp;
        this._jolt = Math.max(0, (this._jolt || 0) - dt * 3) + Math.max(0, lost / this.maxHp - 0.002) * 12;
        if (this._jolt > 0.02 && !this._jk) { this._jk = 1; const q = Math.min(1, this._jolt * 5); this.A.cp -= 0.2 * q; this.A.cw += (Math.random() - 0.5) * 0.35 * q; this.A.hp -= 0.2 * q; this.A.pz -= 0.2 * q; if (Math.random() < 0.5) this.scraps(this.partW(this.J.che, 0, 0.4, -0.6), 3); }
        if (this._jolt <= 0.01) this._jk = 0;
        this.updShots(dt); this.updCases(dt); this.updFalls(dt);
        this.animate(dt); this.updateHits(); this.bar();
      }
      // (she goes smoothly while she stands; on her hands it is a pull and a pause)
      glide() { return this.phase >= 3 ? 0.35 + 1.3 * Math.max(0, sin(this.t * 7.2)) : 1; }
      stepMove(dx, dz, sp, dt) { const ox = this.pos.x, oz = this.pos.z; this.groundMove(dx, dz, sp, dt, NUM.radius); if (this.world.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.2) && this.floorUnder(ox, oz, 0.3)) { this.pos.x = ox; this.pos.z = oz; } this.mv = Math.hypot(this.pos.x - ox, this.pos.z - oz) / Math.max(dt, 1e-4) / NUM.speed; }
      idlePose() {
        const T = this.T, dt = this._dt || 0, t = this.t, lk = this.look; Object.assign(T, this.phase >= 3 ? ALL4 : REST); const m = Math.min(1.3, this.mv), br = sin(t * 1.25);
        T.cp += 0.022 * br + 0.09 * m; T.py += 0.03 * br - 0.05 * m; T.pz += 0.1 * m; T.pr = 0.018 * sin(t * 0.7); T.cr += 0.03 * sin(t * 0.7 + 0.8); T.cw += 0.05 * sin(t * 0.43);
        // (she cocks her head to where the sound comes from: one ear to it, then the other)
        const w = this.real && !this.dead ? U.wrapAngle(Math.atan2(Pl().pos.x - this.pos.x, Pl().pos.z - this.pos.z) - this.yaw) : 0; T.hw = clamp(w * 0.6, -0.6, 0.6) + 0.16 * sin(t * 0.61); T.hr += 0.2 * sst(-0.2, 0.6, sin(t * 0.37)) - 0.24 * sst(0.3, 0.8, sin(t * 0.29 + 2));
        if (this.phase < 3) { T.lx += 0.08 * sin(t * 0.9); T.lz += 0.12 * sin(t * 0.8 + 1) - 0.55 * m; T.ly += 0.05 * br; T.rx += 0.05 * sin(t * 1.1); T.ry += 0.07 * sin(t * 1.25 + 0.6); T.rc += 0.12 * sin(t * 1.9); T.ro = 0.4 + 0.4 * sin(t * 0.8); }
        else { T.hp += 0.1 * sin(t * 2.3); T.hr += 0.12 * sin(t * 3.1); }
        if (this.real && !this.dead && !this.act && this.state === 'fight' && (this.murT -= dt) < 0) { this.murT = 6 + Math.random() * 7; snd(Math.random() < 0.6 ? 'lbMurmur' : 'lbRustle', this.partW(this.J.hed, 0, 0.4, 0.3), 1.1); }
        lk.light = 1; lk.open = this.bookOut > 0 ? 0.02 : 0.36 + 0.06 * sin(t * 1.4); lk.wild = this.phase >= 3 ? 0.4 : 0.1; lk.gaze = 0;
      }
      // (leaves shaken loose of her)
      scraps(p, n, v) { this.bits('leaf', p, n, v || 3.5); }
      bits(k, p, n, v) { if (G.vfx.foeMove) G.vfx.foeMove('lbBits', k, p.clone(), n, v); }
      // ---------------------------------------------------------------- the catalogue on her breast
      updBook(dt) {
        const l = this.book;
        if (this.bookMx !== l.maxHp) { this.bookMx = l.maxHp; this.bookSeen = l.hp; } // (its health set anew from outside: made harder for more players after it was built)
        if (l.hp < this.bookSeen) { const d = this.bookSeen - Math.max(0, l.hp); this.bookSeen = Math.max(0, l.hp); if (this.hp > 1) this.hp = this.toGate(Math.max(1, this.hp - d * NUM.bookLeak)); if (Math.random() < 0.4) this.scraps(this.partW(this.J.che, LED[0], LED[1], LED[2] + 0.2), 1, 3); }
        if (l.hp <= 0 && !(this.bookOut > 0)) this.bookTorn();
        if (this.bookOut > 0) { this.bookOut -= dt; if (this.bookOut <= 0) { l.hp = l.maxHp; this.bookSeen = l.hp; snd('lbRustle', this.partW(this.J.che, 0, -0.4, 0.9), 0.5); } }
        l.untargetable = this.bookOut > 0; l.invuln = this.bookOut > 0;
      }
      bookTorn() {
        const p = this.partW(this.J.che, LED[0], LED[1], LED[2] + 0.4); this.bookOut = NUM.shut;
        FX().flash(p, this.J.v.glow, 80, 0.25, 22); this.scraps(p, 26, 8); FX().sparks(p, this.fwd(T1), 18, this.J.v.glow, 8); snd('lbRip', p); snd('lbRustle', p, 0.9, 1); sfx('impact', p, 'metal'); Pl().addShake(0.3);
        if (this.state === 'intro' || this.state === 'shift') return;
        this.endAct(true); this.state = 'stun'; this.stunT = NUM.stun; this._s0 = 0;
        G.ui.toast('💫 大目録が破れた！ 好機だ', 'good');
      }
      // ---------------------------------------------------------------- the states
      // she has been sitting there over a book all along. She stops reading; lifts her head and listens; gets up, and up; lays a finger to her lips - and
      // then the hall is full of paper
      updIntro(dt) {
        const k = (this.introT += dt), T = this.T, J = this.J, lk = this.look, P = Pl(), c = this.pos; Object.assign(T, READP); const once = (n, t, f) => { if (!this['_i' + n] && k > t) { this['_i' + n] = 1; f(); } };
        T.ro = 0.8 + 0.2 * sin(this.t * 3) * (k < 0.7 ? 1 : 0); this.kk = 5; lk.light = 0.4 + 0.6 * sst(1.2, 2.2, k); lk.open = 0.36; lk.wild = 0;
        once(0, 0.1, () => snd('lbMurmur', c.clone().setY(3), 0.7)); once(1, 0.75, () => snd('lbRustle', c.clone().setY(2), 0.25));
        const up = ease((k - 0.75) / 0.45), rise = ease((k - 1.35) / 1.0), q = ease((k - 2.35) / 0.35) * (1 - ease((k - 3.3) / 0.22));
        T.hp = lerp(READP.hp, -0.1, up); T.hr = lerp(READP.hr, 0.42, up) * (1 - 0.7 * rise); T.cp -= 0.15 * up; for (const n of KEYS) if (n !== 'hr') T[n] = lerp(T[n], REST[n], rise); T.ly += 2.2 * sin(rise * PI); T.lx -= 1.2 * sin(rise * PI); T.rx += 1.1 * sin(rise * PI); T.py += 0.25 * sin(rise * PI);
        { const w = U.wrapAngle(Math.atan2(P.pos.x - c.x, P.pos.z - c.z) - this.yaw); this.yaw += w * Math.min(1, dt * 1.6 * rise); T.hw = clamp(w * 0.5, -0.5, 0.5) * up; }
        once(2, 1.35, () => { snd('lbCreak', c.clone().setY(4), 1.0); snd('lbChain', c.clone().setY(3)); sfx('rumble', 0.9, 0.5); FX().dust(c.clone().setY(0.2), UP, DUST, 16); });
        mix(T, QUIET, q); once(3, 2.45, () => snd('lbHush', this.partW(J.hed, 0, 0.2, 0.6), 0.85));
        if (k > 3.3) { const s = Math.sin(clamp((k - 3.3) / 1.35, 0, 1) * PI); mix(T, CRY, Math.min(1, s * 1.25)); lk.open = 0.36 + 0.64 * s; lk.wild = s; lk.light = 1 + 1.4 * s; this.kk = 11; if (Math.random() < dt * 26) this.scraps(this.partW(J.che, U.rand(-0.8, 0.8), U.rand(-0.6, 1), U.rand(-1, 0.8)), 2, 7); }
        once(4, 3.34, () => { const p = c.clone().setY(6); snd('lbWail', p, 1.2); snd('lbRustle', p, 1.3, 1); snd('lbBlade', p); sfx('rumble', 1.2, 0.8); P.addShake(0.5); this.scraps(this.partW(J.che, 0, -0.4, 1.1), 26, 9); VX().nova(c.clone(), 9, 0.7, { style: 'shock', dome: false, ground: this.J.v.glow, lin: true, hw: 0.8 }); G.ui.banner && G.ui.banner(this.def.name, '— 書庫では静かに —', true); });
        if (k > 4.7) { this.state = 'fight'; this.cd = 1.0; }
      }
      beginShift(n) {
        this.phase = n; this.state = 'shift'; this.shiftT = 0; this.endAct(true); this.speedK = n >= 3 ? 1.2 : 1.08; this._z = {}; const p = this.pos.clone().setY(6);
        snd('lbWail', p, 0.9); snd('lbRustle', p, 1.2, 1); Pl().addShake(0.45);
        G.ui.toast(n === 2 ? '⚠ 背の本棚から本が舞い上がった — ページの渦を起こす' : '⚠ 目隠しが裂けた — 這って突っ込み 目の光で追ってくる', 'warn');
      }
      updShift(dt) {
        const k = (this.shiftT += dt), T = this.T, J = this.J, lk = this.look, c = this.pos, Z = this._z, once = (n, t, f) => { if (!Z[n] && k > t) { Z[n] = 1; f(); } }; Object.assign(T, REST); this.kk = 8; lk.light = 1.4;
        if (this.phase === 2) {
          // she bows, and what is on her back gets up and goes round her
          const q = ease(k / 0.55) * (1 - ease((k - 0.95) / 0.3)), o = ease((k - 0.95) / 0.35) * (1 - ease((k - 1.95) / 0.4)); mix(T, { py: 3.0, cp: 0.85, hp: 0.8, pz: -0.4, lx: -1.2, ly: 3.6, lz: 1.7, rx: 1.1, ry: 3.6, rz: 1.8, lc: 0.8, rc: 0.8 }, q); mix(T, CRY, 0.85 * o); lk.open = 0.36 + 0.6 * o; lk.wild = o + 0.3 * q; lk.orb = sst(0.8, 1.7, k);
          once('a', 0.2, () => snd('lbCreak', c.clone().setY(5), 0.7)); once('b', 0.98, () => { const p = this.partW(J.che, 0, 0.6, -1); snd('lbBlade', p); snd('lbCrash', p); this.scraps(p, 22, 9); FX().dust(p, UP, 0xc8b88c, 18); Pl().addShake(0.45); });
          if (k > 0.9 && k < 1.8 && Math.random() < dt * 16) this.scraps(this.partW(J.che, U.rand(-1, 1), U.rand(-0.8, 1.2), -0.9), 2, 6);
        } else {
          // both hands to the cloth; it goes; and she comes down onto them
          const h = ease(k / 0.4) * (1 - ease((k - 0.85) / 0.12)), o = ease((k - 0.85) / 0.14) * (1 - ease((k - 1.45) / 0.25)), g = ease((k - 1.5) / 0.32), sh = sin(k * 47) * h; mix(T, { cp: 0.35, hp: 0.5, lx: -0.42, ly: 5.55, lz: 1.55, lp: 2.6, la: 0.35, lk: 0, lc: 0.75, ls: 0.3, rx: 0.42, ry: 5.55, rz: 1.55, rp: 2.6, ra: -0.35, rk: 0, rc: 0.75, rs: 0.3, ro: 0 }, h); T.hw += 0.12 * sh; T.cw += 0.06 * sh; mix(T, CRY, o); for (const n of KEYS) T[n] = lerp(T[n], ALL4[n], g); this.kk = 13; lk.orb = 1; lk.wild = 1; lk.open = 0.5; lk.light = 1.6;
          once('a', 0.12, () => snd('lbRip', c.clone().setY(7))); once('b', 0.88, () => { this.on = 0; const p = this.partW(J.hed, 0, 0.55, 0.6); snd('lbRip', p); snd('lbWail', p, 1.0); FX().flash(p, 0xffe0a0, 90, 0.3, 24); this.scraps(p, 14, 6); FX().sparks(p, this.fwd(T1), 16, 0xffe0a0, 7); Pl().addShake(0.5); });
          once('c', 1.78, () => { const p = c.clone().addScaledVector(this.fwd(T1), 2.6); snd('lbHand', p.clone().setY(0.2)); snd('lbThud', p.clone().setY(0.2)); snd('lbCrash', c.clone().setY(3)); FX().dust(p.clone().setY(0.2), UP, DUST, 26); this.scraps(this.partW(J.che, 0, 0.5, -0.8), 16, 6); Pl().addShake(0.7); });
        }
        if (k > 2.5) { this.state = 'fight'; this.cd = 0.5; this.recover(0.5); }
      }
      updStun(dt) {
        const T = this.T, lk = this.look, s = (this.stunT -= dt), up = 1 - clamp(s / 0.4, 0, 1), base = this.phase >= 3 ? ALL4 : REST; this.kk = 9; for (const n of KEYS) T[n] = lerp(DOWN[n] ?? REST[n], base[n], ease(up)); T.cp += 0.05 * sin(this.t * 5); T.hr += 0.08 * sin(this.t * 7); lk.open = 0.7 * (1 - up); lk.light = 0.35 + 0.3 * Math.abs(sin(this.t * 19)); lk.wild = 0.7;
        if (!this._s0) { this._s0 = 1; snd('lbThud', this.pos.clone().setY(1)); snd('lbChain', this.pos.clone().setY(3)); FX().dust(this.pos.clone().setY(0.2), UP, DUST, 16); }
        if (Math.random() < dt * 9) this.scraps(this.partW(this.J.che, U.rand(-0.3, 0.3), -0.3, 1.0), 1, 3);
        if (s <= 0) { this.state = 'fight'; snd('lbRustle', this.pos.clone().setY(4), 0.6); this.recover(1.1); }
      }
      // ---------------------------------------------------------------- choosing
      choose(dh) {
        const free = !BS.bigFree || BS.bigFree(this);
        const list = BS.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || a.k === 'swipe' || a.k === 'volley') && !(a.gap && this.t - (this.lastAt[a.k] ?? -99) < a.gap)), dh);
        if (!list.length) { this.cd = 0.35; return; }
        const wt = (a) => (a.w || 1) * (a.k === this.lastK ? 0.25 : 1) * (a.heavy && BS.heavyMul ? BS.heavyMul() : 1);
        let tot = 0; for (const a of list) tot += wt(a);
        let x = Math.random() * tot, pick = list[0]; for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.startAct(pick); if (pick.k === 'swipe' && this.phase >= 3) this.act.combo = 2;
      }
      startAct(spec) { this.act = Object.assign({ t: 0, step: 0 }, spec); this.lastK = spec.k; this.lastAt[spec.k] = this.t; }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      endAct(quiet) {
        const a = this.act; this.act = null; const J = this.J;
        if (a && quiet) { BS.callOff(this); for (const c of this.cases) if (c.on === 1 && c.a === a) { c.on = 3; c.t = 0; } } // (what she had called up sinks away again with its marks)
        J.tome.visible = J.ring.visible = J.beam.visible = J.spot.visible = false; this.look.gaze = 0;
        if (!quiet) this.cd = NUM.cd[Math.min(2, this.phase - 1)];
      }
      // `end` as the other guardians have it (multiboss.js calls it on a group's guardian that must wait)
      end(cd) { this.endAct(true); this.cd = cd ?? NUM.cd[Math.min(2, this.phase - 1)]; }
      runAct(dt) {
        const a = this.act, rate = (this.rt = this.atkRate()); G.fx.teleK = rate; let done = false; Object.assign(this.T, REST); this.T.nt = 0; if (this.phase >= 3) Object.assign(this.T, HALF);
        const lk = this.look; lk.light = 1.15; lk.open = this.bookOut > 0 ? 0.02 : 0.36; lk.wild = 0.3; lk.gaze = 0;
        try { a.t += dt * rate; done = this['a_' + a.k] ? this['a_' + a.k](a, dt * rate, dt) : true; } finally { G.fx.teleK = 1; }
        if (done && this.act === a) this.endAct(false);
      }
      // the way to where they will be a moment on, at the pace they go now (she listens to their steps): stop or turn, and it goes by
      lead(t) { const P = Pl(), v = Math.min(1, 7 / (Math.hypot(P.vel.x, P.vel.z) || 1)) * t; return T7.set(P.pos.x + P.vel.x * v - this.pos.x, 0, P.pos.z + P.vel.z * v - this.pos.z); }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src || 'melee', pos, elem); }
      shove(from, h, v) { const P = Pl(), d = T7.copy(P.pos).sub(from).setY(0); if (d.lengthSq() < 1e-4) d.set(0, 0, 1); P.vel.addScaledVector(d.normalize(), h); P.vel.y = Math.max(P.vel.y, v); }
      fwd(o) { return (o || T0).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      partW(j, x, y, z) { j.updateWorldMatrix(true, false); return V(x, y, z).applyMatrix4(j.matrixWorld); }
      toRoot(p, o) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dx = p.x - this.pos.x, dz = p.z - this.pos.z; return (o || V()).set(dx * c - dz * s, p.y, dx * s + dz * c); }
      arenaClamp(p) { const w = this.world, m = 4; p.x = clamp(p.x, m, w.W - m); p.z = clamp(p.z, m, (w.arenaD || w.D) - m); return p; }
      // whole floor under a circle (extra's last hall has holes: bossabyss.js; elsewhere the floor is everywhere)
      floorUnder(x, z, r) { const w = this.world; if (!w.tiles || !w.floorBelow) return true; for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!(w.floorBelow(x + dx, 3, z + dz) > -1)) return false; return true; }
      put(k, x, y, z, p, a, c, s, u) { const T = this.T; T[k + 'x'] = x; T[k + 'y'] = y; T[k + 'z'] = z; if (p !== undefined) T[k + 'p'] = p; if (a !== undefined) T[k + 'a'] = a; if (c !== undefined) T[k + 'c'] = c; if (s !== undefined) T[k + 's'] = s; T[k + 'k'] = u === undefined ? 0.2 : u; T[k + 'o'] = 0; }

      // ---------------------------------------------------------------- the attacks (a.t runs on the attack's own clock, this.rt times real time)
      // sweep: one long arm drawn right back and run low across the front (jump it); once she is on her hands the other goes back the other way
      a_swipe(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, fy = this.swingY(a, W), sd = a.n === 2 ? 1 : -1, J = this.J, X0 = 1.85, X1 = -1.45, k = sd < 0 ? 'l' : 'r', o = sd < 0 ? 'r' : 'l';
        const go = (az, r, y, p) => this.put(k, sd * Math.sin(az) * r, y, Math.cos(az) * r + 0.5, p, sd * az, 0.1, 0.75, 0.1);
        T.py = 2.75; T.pz = -0.3; T.pp = 0.3; T.cp = 0.66; T.hp = 0.15; this.put(o, -sd * 1.5, 2.6, 1.0, 1.0, -sd * 0.6, 0.6, 0.4);
        if (a.t < W) {
          this.face(P.pos, rdt, 2.6); const e = ease(a.t / (W * 0.6)), f = sst(W - 0.16, W, a.t);
          T.pw = sd * 0.25 * e; T.cw = sd * 0.75 * e; T.hw = -sd * 0.1 * e; T.py = 2.75 + 0.4 * e - 0.3 * f; T.pr = -sd * 0.08 * e; go(X0 + 0.5 * e, lerp(3.4, 4.3, e), lerp(2.2, 4.6, e) + fy - 3.0 * f, lerp(0.7, 1.9, e) - 0.6 * f); this.kk = f > 0 ? 18 : 9;
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, W - a.t, COL.phys, [this.yaw, 2.2]); snd('lbCreak', this.partW(J.che, 0, 0, -1), W * 0.7 / this.rt); snd('lbChain', this.partW(J.pel, 0, 0, 0)); sfx('attackWind', this.pos.clone().setY(4), true); } else G.fx.teleMove(a.tc, this.pos.clone().setY(0), this.yaw);
          return false;
        }
        const s = (a.t - W) / 0.5;
        if (s <= 1.12) {
          const e = ease(s); this.kk = 50; go(lerp(X0 + 0.3, X1, e), 4.75, 0.92 + fy, 1.34); T.cw = lerp(sd * 0.75, -sd * 0.8, e); T.pw = lerp(sd * 0.25, -sd * 0.3, e); T.cp = 0.78; T.py = 2.5;
          if (!a.sw) { a.sw = 1; a._sw = null; sfx('whoosh', 0.8, 1.0); snd('lbBlade', this.pos.clone().setY(1)); }
          const A = J.arm[k], g = A.hand.getWorldPosition(V()), t = this.partW(A.hand, 0, 1.75, 0); g.lerp(A.el.getWorldPosition(T3), 0.75); t.y = Math.min(t.y, fy + 0.6); // (the forearm, the hand and its fingers)
          this.each(a, a.n || 1, { hitP: false, _sw: null }, () => { if (!a.hitP && s > 0.08 && this.swung(a, g, t, 1.1) && this.swept(a, 0.7)) { a.hitP = true; this.hit(a.dmg, 'melee', t.clone(), null); const q = T4.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize(); P.vel.addScaledVector(T5.set(q.z * sd, 0, -q.x * sd), -9).addScaledVector(q, 5); P.vel.y = Math.max(P.vel.y, 4); sfx('impact', t.clone(), 'flesh'); } });
          if (Math.random() < 0.6) FX().dust(V(t.x, fy + 0.1, t.z), UP, DUST, 2); if (Math.random() < 0.25) this.scraps(V(t.x, fy + 0.4, t.z), 1, 3);
          return false;
        }
        go(X1, 4.0, 1.5 + fy, 1.0); T.cw = -sd * 0.5; this.kk = 6;
        if (a.combo > 1 && (a.n || 1) < a.combo) { a.n = (a.n || 1) + 1; a.t = W * 0.4; a.tc = null; a.hitP = false; a.sw = 0; a._sw = null; return false; }
        return a.t > W + 0.56 + a.rec;
      }
      // slam: a book as big as a door drawn off her back, right up over her head, and brought down on the circle; a shock runs out from it (jump it)
      a_slam(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, N = this.J.tome;
        if (!a.c) { const q = this.lead(0.45), d = q.length() || 1, r = clamp(d, 3.6, 5.6); a.c = V(this.pos.x + q.x / d * r, 0, this.pos.z + q.z / d * r); this.arenaClamp(a.c); a.c.y = this.landY(a.c); a.tc = this.mark(a.c.clone(), a.r, W, COL.phys, 2.6); snd('lbCreak', this.pos.clone().setY(7), W * 0.7 / this.rt); snd('lbChain', this.pos.clone().setY(5)); sfx('attackWind', this.pos.clone().setY(5), true); }
        const L = this.toRoot(a.c, a.L || (a.L = V())), e = ease(a.t / (W * 0.55)), f = clamp((a.t - (W - 0.17)) / 0.17, 0, 1), g = f * f, tx = lerp(0, L.x, g), ty = lerp(lerp(6.4, 9.0, e), L.y + 0.46, g), tz = lerp(lerp(-0.9, -0.1, e), L.z, g) + 1.6 * sin(g * PI); N.visible = a.t > W * 0.12;
        const s = a.t - W; if (s < 0) { this.face(a.c, rdt, 3.4); N.position.set(tx, ty, tz); N.quaternion.setFromEuler(E0.set(lerp(-0.5, 0, e) * (1 - g) + 0.15 * g * (1 - g), 0, PI / 2)); N.scale.setScalar(sst(W * 0.1, W * 0.4, a.t) * 0.98 + 0.02); } else { N.position.set(L.x, L.y + 0.42, L.z); N.quaternion.setFromEuler(E0.set(0, 0.06, PI / 2)); N.scale.setScalar(1); }
        const gx = 1.35; this.put('l', tx - gx, ty + 0.1, tz - 0.35, lerp(2.3, 1.1, g), 0.5, 0.35, 0.8, 0.1); this.put('r', tx + gx, ty + 0.1, tz - 0.35, lerp(2.3, 1.1, g), -0.5, 0.35, 0.8, 0.1);
        T.py = lerp(3.75 + 0.2 * e, 2.5, g); T.pp = lerp(-0.1 * e, 0.45, g); T.cp = lerp(0.1 - 0.42 * e, 0.98, g); T.hp = lerp(-0.4 * e, 0.4, g); T.pz = lerp(-0.2, 0.2, g); this.kk = f > 0 ? 34 : 12;
        if (s < 0) return false;
        if (!a.land) {
          a.land = 1; const c = a.c; FX().dust(V(c.x, c.y + 0.2, c.z), UP, DUST, 30); this.scraps(V(c.x, c.y + 0.6, c.z), 22, 8); this.bits('wood', V(c.x, c.y + 0.3, c.z), 8, 7); VX().nova(c.clone(), 8.5, 0.55 / this.rt, { style: 'shock', dome: false, ground: this.J.v.glow, lin: true, hw: 0.8 }); if (VX().quake && c.y < 0.2) VX().quake(c.clone(), 3.4, this.fwd(T1).clone());
          snd('lbTome', c.clone()); sfx('rumble', 0.7, 1.0); Pl().addShake(Math.max(0.15, 0.75 - hd(P.pos, c) * 0.03));
          this.area(() => { if (hd(P.pos, c) < a.r && this.felt(c, a.r, 2.6)) { this.hit(a.dmg, 'aoe', c.clone(), null); this.shove(c, 10, 5); a.hitP = true; } }, a, 0, { hitP: false, ring: 0 });
        }
        const rf = 8.5 * Math.min(1, s / 0.55);
        if (s < 0.6) this.area(() => { const d = hd(P.pos, a.c); if (!a.hitP && !a.ring && d > a.r && Math.abs(d - rf) < 0.8 && this.over() < 0.6) { a.ring = 1; this.hit(NUM.dmg.slamRing, 'aoe', a.c.clone(), null); P.vel.y = Math.max(P.vel.y, 3); } }, a, 0, { hitP: false, ring: 0 }, 0.6);
        if (s > a.rec * 0.7) { this.kk = 7; if (N.visible && !a.gn) { a.gn = 1; const p = V(a.c.x, a.c.y + 0.6, a.c.z); this.scraps(p, 14, 5); FX().dust(p, UP, 0xd8c79c, 14); snd('lbRustle', p, 0.5); } N.visible = false; T.py = 3.1; T.cp = 0.6; }
        return s > a.rec;
      }
      // pages: the catalogue thrown open, and its leaves let go in rows, edge on (stand between the rows). Later on a second time, where the gaps were
      a_volley(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = Math.min(W, 0.74 * this.rt), last = this.phase >= 3 ? 1 : 0, n = 5, lk = this.look, e = ease(a.t / (W * 0.45));
        lk.open = this.bookOut > 0 ? 0.3 : 0.36 + 0.64 * e; lk.light = 1.1 + 1.2 * e; lk.wild = 0.4 + 0.6 * e;
        T.py = 3.6; T.pz = -0.25 * e; T.cp = 0.17 - 0.24 * e; T.hp = -0.05; this.put('l', lerp(-1.9, -1.25, e), lerp(2, 4.6, e), lerp(0.8, 1.7, e), 1.9, 0.5, 0.35, 0.6, 0.1); this.put('r', lerp(1.9, 1.3, e), lerp(3, 4.6, e), lerp(1, 1.7, e), 1.9, -0.5, 0.35, 0.6, 0.1); this.kk = 10;
        if (a.t < W) {
          if (!a.tl) this.face(P.pos, rdt, 4); if (Math.random() < rdt * 16 * e) this.scraps(this.partW(this.J.che, 0, -0.4, 1.1), 1, 2.5); if (!a.s0) { a.s0 = 1; snd('lbRustle', this.pos.clone().setY(5), W / this.rt); }
          if (!a.tl && a.t >= W - LK) {
            const q = this.lead(0.5), y0 = Math.atan2(q.x, q.z); a.fl = this.floorOf(3); a.tl = []; a.az = []; const m = a.step ? n - 1 : n;
            for (let i = 0; i < m; i++) { const az = y0 + (i - (m - 1) / 2) * 0.36, o = this.pos.clone().setY(0.05), d = V(Math.sin(az), 0, Math.cos(az)); a.az.push(az); const l = G.fx.teleLine(o.clone().addScaledVector(d, 2.4), o.addScaledVector(d, 24), 1.25, W - a.t, COL.page); if (l && l.v && l.v.visible) { l.v.material.uniforms.uH.value = 2; l.v.scale.y = 2; } a.tl.push(l); }
            sfx('attackWind', this.pos.clone().setY(5), false);
          }
          return false;
        }
        const s = (a.t - W) / this.rt, q = sst(0, 0.08, s) * (1 - sst(0.3, 0.6, s)); T.cp = 0.17 + 0.35 * q; T.pz = 0.3 * q; T.py = 3.4; this.put('l', lerp(-1.6, -3.4, q), 4.0, lerp(1.5, 2.9, q), 1.7, -0.6, 0.02, 1.2, 0.3); this.put('r', lerp(1.6, 3.4, q), 4.1, lerp(1.5, 2.9, q), 1.7, 0.6, 0.02, 1.2, 0.3); this.kk = 26;
        if (!a.go) { a.go = 1; const o = this.partW(this.J.che, LED[0], LED[1], LED[2] + 0.3); const grp = { hit: false }; a.az.forEach((az) => this.loose(az, o, a.fl, a.dmg, 2.4, grp)); sfx('whoosh', 0.5, 1.2); snd('lbBlade', o); this.scraps(o, 10, 7); FX().flash(o, this.J.v.glow, 40, 0.2, 16); }
        if (s > 0.42 && (a.step || 0) < last) { a.step = 1; a.t = W - LK - 0.2 * this.rt; a.tl = null; a.go = 0; return false; }
        return s > 0.35 + a.rec / this.rt;
      }
      // one row of leaves on its way: from o, out along az at the height of a breast over the floor fl
      // (grp: what was let go together takes from each only once)
      loose(az, o, fl, dmg, d0, grp) { const s = this.shots[(this.shotI = ((this.shotI || 0) + 1) % FLY)]; s.on = 1; s.o.copy(this.pos).setY(0); s.p.copy(o); s.az = az; s.d = d0; s.d0 = d0; s.fl = fl; s.h0 = o.y; s.dmg = dmg; s.grp = grp; s.a = Math.random() * TAU; s.n.visible = true; }
      updShots(dt) {
        const P = Pl(), w = this.world;
        for (const s of this.shots) {
          if (!s.on) { if (s.n.visible) s.n.visible = false; continue; }
          const dx = Math.sin(s.az), dz = Math.cos(s.az), st = 20 * dt; s.d += st; s.a += dt * 9; const k = Math.min(1, (s.d - s.d0) / 3), y = lerp(s.h0, s.fl + 1.0, ease(k)); T1.set(s.o.x + dx * s.d, y, s.o.z + dz * s.d); s.p.lerp(T1, k < 1 ? Math.min(1, dt * 26) : 1); s.p.y = y;
          const wall = this.real && w.raycast && w.raycast(T2.set(T1.x, s.fl + 1.0, T1.z), T3.set(dx, 0, dz), st + 0.4), out = s.d > 23.5 || T1.x < 1 || T1.z < 1 || T1.x > w.W - 1 || T1.z > (w.arenaD || w.D) - 1;
          const qx = T1.x, qz = T1.z, g = s.grp, far = s.d > s.d0 + 0.3, sy = s.fl + 1.0; this.each(g, 0, { hit: false }, () => { if (!g.hit && far && Math.hypot(P.pos.x - qx, P.pos.z - qz) < 0.75 && Math.abs(P.pos.y + 0.9 - sy) < 1.3) { g.hit = true; this.hit(s.dmg, 'ranged', V(qx, sy, qz), null); this.scraps(V(qx, sy, qz), 6, 5); } });
          Q0.setFromAxisAngle(UP, s.az); Q1.setFromAxisAngle(FW, s.a); Q0.multiply(Q1); this.setRootNode(s.n, s.p, Q0); s.n.scale.setScalar(Math.min(1, 0.4 + k));
          if (wall || out) { s.on = 0; s.n.visible = false; this.scraps(s.p.clone(), 7, 4); if (wall) { FX().dust(s.p.clone(), UP, 0xd8c79c, 5); snd('lbBlade', s.p.clone()); } }
        }
      }
      // shelves: a hand laid on the floor, and a row of bookcases comes up out of it toward you and goes over, one onto the next (out of the line).
      // Later on two rows, the second where you have gone to
      a_shelves(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, n = this.phase >= 2 ? 2 : 1, gap = 0.75 * this.rt, STEP = 0.17; a.m = a.m || 0;
        const e = ease(a.t / (W * 0.4)), g = sst(W * 0.45, W * 0.6, a.t); if (a.m < n) this.face(P.pos, rdt, 3); T.py = 2.9 - 0.4 * g; T.pp = 0.35; T.cp = 0.45 + 0.35 * g - 0.4 * e * (1 - g); T.hp = 0.2; T.pz = -0.3;
        const up = a.t > W && a.t < W + 0.5 ? sin((a.t - W) / 0.5 * PI) : 0; this.put('l', -1.3, lerp(3, 6.8, e) * (1 - g) + (0.55 + 2.2 * up) * g, lerp(1, 1.6, e) + 1.5 * g, lerp(2.2, 1.3 + 0.6 * up, g), 0, 0.05, 1.1, 0); this.put('r', 1.4, lerp(3, 6.6, e) * (1 - g) + (0.55 + 2.4 * up) * g, lerp(1, 1.5, e) + 1.4 * g, lerp(2.2, 1.3 + 0.6 * up, g), 0, 0.05, 1.1, 0); this.kk = g > 0 ? 18 : 9;
        if (!a.s0) { a.s0 = 1; snd('lbCreak', this.pos.clone().setY(3), W * 0.6 / this.rt); sfx('attackWind', this.pos.clone().setY(3), true); }
        // (the first row is laid out as her hands come down, the next a while after)
        while (a.m < n && a.t >= W * 0.5 + a.m * gap) {
          const LK = Math.max(0.62, W * 0.5 / this.rt), q = this.lead(a.m ? 0.6 : 0.35), yw = Math.atan2(q.x, q.z), dx = Math.sin(yw), dz = Math.cos(yw), dp = this.playerDistH(), D0 = this.rowAt(dp), row = this.rowLen(yw, D0), grp = { hit: false }; if (!a.m) { const c = this.pos.clone().addScaledVector(this.fwd(T1), 3); snd('lbHand', c); FX().dust(c.clone().setY(0.2), UP, DUST, 12); Pl().addShake(0.2); }
          for (let i = 0; i < row; i++) { const c = this.cases.find((q) => !q.on); if (!c) break; const d = D0 + i * 4.1; c.on = 1; c.a = a; c.t = 0; c.yaw = yw; c.p.set(this.pos.x + dx * d, 0, this.pos.z + dz * d); T1.copy(c.p).addScaledVector(T2.set(dx, 0, dz), 2.1); c.p.y = c.fl = this.landY(T1.clone()); c.T = LK + i * STEP; c.last = i === row - 1; c.grp = grp; c.dmg = a.dmg; const A = c.p.clone().setY(c.fl + 0.05), l = G.fx.teleLine(A, A.clone().addScaledVector(T2.set(dx, 0, dz), 4.2), a.wid, c.T * this.rt, COL.phys); c.l = l; FX().dust(c.p.clone().setY(c.fl + 0.2), UP, DUST, 8); }
          snd('lbCreak', this.pos.clone().addScaledVector(T2.set(dx, 0, dz), 6), LK); sfx('rumble', LK, 0.5); a.m++; a.end = a.t + (LK + row * STEP) * this.rt;
        }
        return a.m >= n && a.t > a.end + a.rec;
      }
      // how many of them stand in a row that way before a wall, a pillar or a hole
      // where the first of a row comes up: so that none of them does right under the one it is meant for
      rowAt(dp) { let m = (((dp - 3.4) % 4.1) + 4.1) % 4.1; if (m > 2.05) m -= 4.1; return 3.4 + (Math.abs(m) >= 1.5 ? 0 : m > 0 ? m - 1.5 : m + 1.5); }
      rowLen(yw, D0) {
        const w = this.world, dx = Math.sin(yw), dz = Math.cos(yw), D = w.arenaD || w.D; let n = 0;
        for (let i = 0; i < 4; i++) { let ok = true; for (let d = D0 + i * 4.1; ok && d < D0 + i * 4.1 + 4.0; d += 0.7) for (const s of [-1.2, 0, 1.2]) { const x = this.pos.x + dx * d + dz * s, z = this.pos.z + dz * d - dx * s; if (x < 0.6 || z < 0.6 || x > w.W - 0.6 || z > D - 0.6 || !this.floorUnder(x, z, 0.4) || (w.query && w.query(x - 0.2, 1.4, z - 0.2, x + 0.2, 4, z + 0.2).some((c) => c.y1 > 3 && !c.dead))) { ok = false; break; } } if (!ok) break; n++; }
        return Math.max(1, n);
      }
      updCases(dt) {
        const P = Pl(), FALL = 0.44, H = 4.3;
        for (const c of this.cases) {
          if (!c.on) { if (c.n.visible) c.n.visible = false; continue; } c.t += dt; c.n.visible = true; let y = c.fl, tilt = 0; const dx = Math.sin(c.yaw), dz = Math.cos(c.yaw);
          if (c.on === 1) {
            const up = Math.min(0.42, (c.T - FALL) * 0.8), e = sst(0, up, c.t), f = clamp((c.t - (c.T - FALL)) / FALL, 0, 1); y = c.fl - (H + 0.5) * (1 - e); tilt = (c.last ? 1.5 : 1.42) * f * f - 0.05 * sin(clamp(c.t / up, 0, 1) * PI); if (f <= 0 && e >= 1) tilt = -0.03 * sin(c.t * 40);
            if (c.t >= c.T) {
              c.on = 2; c.t = 0; const m = T1.copy(c.p).addScaledVector(T2.set(dx, 0, dz), 2.2).setY(c.fl + 0.3).clone(); snd('lbCrash', m); FX().dust(m, UP, DUST, 22); this.scraps(m, 9, 6); this.bits('wood', m, 6, 6); this.bits('book', m, 6, 6); P.addShake(Math.max(0.05, 0.4 - hd(P.pos, m) * 0.02));
              const g = c.grp; this.area(() => { if (g.hit) return; const rx = P.pos.x - c.p.x, rz = P.pos.z - c.p.z, al = rx * dx + rz * dz, sd = rx * dz - rz * dx; if (al > -0.4 && al < 4.4 && Math.abs(sd) < 1.75 && P.pos.y - c.fl < 2.2 && P.pos.y - c.fl > -0.9) { g.hit = true; this.hit(c.dmg, 'aoe', m.clone(), null); P.vel.addScaledVector(T5.set(dz, 0, -dx), 8 * (sd >= 0 ? 1 : -1)); P.vel.y = Math.max(P.vel.y, 4); } }, g, 0, { hit: false });
            }
          } else if (c.on === 2) { tilt = c.last ? 1.5 : 1.42; y = c.fl + 0.05 * Math.exp(-c.t * 9) * Math.abs(sin(c.t * 30)); if (c.t > 0.9) { c.on = 3; c.t = 0; c.lay = 1; } }
          else { const g = c.t / 0.7; tilt = c.lay ? (c.last ? 1.5 : 1.42) : 0; y = c.fl - (c.lay ? 1.1 : 5) * g * g; if (g >= 1) { c.on = 0; c.lay = 0; c.n.visible = false; continue; } if (Math.random() < dt * 10) FX().dust(T1.copy(c.p).addScaledVector(T2.set(dx, 0, dz), Math.random() * 4).setY(c.fl + 0.1).clone(), UP, DUST, 2); }
          Q0.setFromAxisAngle(UP, c.yaw); Q1.setFromAxisAngle(T2.set(1, 0, 0), tilt); Q0.multiply(Q1); this.setRootNode(c.n, T1.copy(c.p).setY(y + 0.42 * sin(Math.max(0, tilt))), Q0);
        }
      }
      // hush: a finger to her lips, and then she listens. Whoever runs or shoots has a book let fall on them for each time she hears it; walk, hold your
      // fire, and it is a long rest
      a_hush(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, ON = 3.3 * this.rt, e = ease(a.t / (W * 0.5)), lk = this.look; if (this.phase >= 3) Object.assign(T, REST, { nt: 0 }); mix(T, QUIET, e); this.kk = 9; lk.light = 1 - 0.55 * e; lk.wild = 0; T.lx = -2.6; T.ly = 4.4; T.lz = 0.6; T.lp = 2.4; T.la = -1.2; T.lk = 0; T.lc = 0.15; T.ls = 0.9;
        const s = a.t - W; T.hr = 0.34 * sin(Math.max(0, s) * 1.5) * e; T.hw = 0.5 * sin(Math.max(0, s) * 1.1); T.cr = 0.08 * sin(Math.max(0, s) * 1.5);
        if (!a.s0) { a.s0 = 1; snd('lbHush', this.partW(this.J.hed, 0, 0.2, 0.5), W / this.rt); this.sayHush(); }
        if (s < 0) { this.face(P.pos, rdt, 1.5); return false; }
        if (s < ON) {
          this.area(() => {
            a.tk = (a.tk ?? 0.12) - rdt; if (a.tk > 0) return; const t = this.t, v = a.lt === undefined ? 0 : Math.hypot(P.pos.x - a.lx, P.pos.z - a.lz) / Math.max(0.05, t - a.lt); a.lx = P.pos.x; a.lz = P.pos.z; a.lt = t; a.tk = 0.4;
            const shot = G.game.time - (P.lastShotT ?? -9) < 0.42 || BS.firedOn(this.partW(this.J.che, 0, 0, 0)); if (!(shot || v > 8)) return;
            const c = P.pos.clone(); this.arenaClamp(c); c.y = this.landY(c.setY(P.pos.y)); this.fall(c, a.dmg, a.r); a.heard = 1;
          }, a, 0, { tk: 0.12, lt: undefined, lx: 0, lz: 0 });
          if (Math.random() < rdt * 1.6) snd('lbMurmur', this.partW(this.J.hed, 0, 0.3, 0.5), 0.6);
          return false;
        }
        return s > ON + a.rec;
      }
      sayHush() { VX().nova(this.pos.clone().setY(0), 14, 1.1, { style: 'shock', dome: false, ground: COL.hush, lin: true, hw: 0.5 }); }
      fall(c, dmg, r) { const f = this.falls.find((q) => !q.on); if (!f) return; f.on = 1; f.c.copy(c); f.S = {}; f.t = 0; f.T = 0.82; f.dmg = dmg; f.r = r; f.a = Math.random() * TAU; f.y0 = c.y + 11; const k = G.fx.teleK; G.fx.teleK = 1; try { BS.loose(this.mark(c.clone(), r, f.T, COL.phys, 2.4)); } finally { G.fx.teleK = k; } snd('lbRustle', c.clone().setY(c.y + 6), 0.7); }
      updFalls(dt) {
        const P = Pl();
        for (const f of this.falls) {
          if (!f.on) { if (f.n.visible) f.n.visible = false; continue; } f.t += dt; f.n.visible = true;
          if (f.on === 1) {
            const q = f.t / f.T, y = lerp(f.y0, f.c.y + 0.35, q * q); Q0.setFromEuler(E0.set(0.5 * sin(f.t * 11), f.a + f.t * 3, 0.4 * sin(f.t * 9 + 1))); this.setRootNode(f.n, T1.copy(f.c).setY(y), Q0);
            const on = () => { this.hit(f.dmg, 'aoe', f.c.clone(), null); this.shove(f.c, 6, 4); };
            if (q < 1) this.downOn(f.S, f.c, f.r, y - 0.35, { up: 2.4, top: 11 }, on);
            if (q >= 1) { f.on = 2; f.t = 0; const c = f.c, S = f.S; snd('lbThud', c.clone()); FX().dust(V(c.x, c.y + 0.2, c.z), UP, DUST, 16); this.scraps(V(c.x, c.y + 0.5, c.z), 9, 6); P.addShake(Math.max(0.05, 0.3 - hd(P.pos, c) * 0.02)); this.area(() => { if (!S.air && hd(P.pos, c) < f.r && this.felt(c, f.r, 2.4)) on(); }, S, 0, { air: false }); }
          } else { Q0.setFromEuler(E0.set(0, f.a, 0.04)); this.setRootNode(f.n, T1.copy(f.c).setY(f.c.y + 0.28 - Math.max(0, f.t - 0.6) * 1.6), Q0); if (f.t > 0.95) { f.on = 0; f.n.visible = false; } }
        }
      }
      // whirl: every loose leaf in the hall drawn in and round her (out of the circle), and then let go to all sides at once (between them)
      a_whirl(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, lk = this.look, N = this.J.ring, last = this.phase >= 3 ? 2 : 1, n = 10, GP = 0.62 * this.rt, e = ease(a.t / (W * 0.7)), s = a.t - W; lk.open = this.bookOut > 0 ? 0.3 : 0.36 + 0.64 * e; lk.light = 1.2 + 1.2 * e; lk.wild = 1; this.kk = 11;
        if (this.phase >= 3) Object.assign(T, REST, { nt: 0 });
        if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, W, COL.phys); snd('lbRustle', this.pos.clone().setY(3), W / this.rt, 1); snd('lbMurmur', this.pos.clone().setY(5), 1); sfx('attackWind', this.pos.clone().setY(4), true); a.y0 = Math.random() * TAU; }
        a.sp = (a.sp || 0) + rdt * (2 + 7 * e); const g = s < 0 ? e : 1 - sst(0.25, 0.7, s); N.visible = g > 0.02; N.position.set(0, 0.1, 0); N.rotation.set(0, a.sp - this.yaw, 0); N.scale.set(lerp(0.45, a.r / 5, e), Math.max(0.02, g), lerp(0.45, a.r / 5, e));
        const o = s < 0 ? 0 : sst(0, 0.08, s) * (1 - sst(0.5, 1, s)); mix(T, { cp: 0.5, hp: 0.55, py: 3.4, lx: -1.0, ly: 4.5, lz: 1.5, lp: 1.5, la: 1.2, lc: 0.7, rx: 1.0, ry: 4.7, rz: 1.5, rp: 1.5, ra: -1.2, rc: 0.7 }, e * (1 - o)); mix(T, CRY, o); T.cw = 0.35 * sin(a.t * 3) * e * (1 - o);
        if (Math.random() < rdt * 22 * g) { const q = Math.random() * TAU, r = a.r * (0.5 + 0.5 * Math.random()); FX().dust(V(this.pos.x + sin(q) * r, 0.2 + Math.random() * 1.5, this.pos.z + cos(q) * r), UP, 0xd8c79c, 1); }
        // (the ways the leaves will go: laid on the floor a while before)
        a.ln = a.ln || 0; if (a.ln < last && a.t >= W * 0.42 + a.ln * GP) { const off = a.y0 + (a.ln % 2) * PI / n, T9 = W + 0.18 * this.rt + a.ln * GP - a.t; a.fl = this.floorOf(3); for (let i = 0; i < n; i++) { const az = off + i / n * TAU, d = V(Math.sin(az), 0, Math.cos(az)), b = this.pos.clone().setY(0.05); const l = G.fx.teleLine(b.clone().addScaledVector(d, 1.6), b.addScaledVector(d, 24), 1.25, T9, COL.page); if (l && l.v && l.v.visible) { l.v.material.uniforms.uH.value = 2; l.v.scale.y = 2; } } a.ln++; }
        if (s < 0) return false;
        if (!a.b0) { a.b0 = 1; const c = this.pos.clone(); snd('lbBlade', c.clone().setY(2)); sfx('whoosh', 1, 1.2); VX().nova(c.setY(0).clone(), a.r, 0.3, { style: 'shock', dome: false, ground: this.J.v.glow, lin: true, hw: 0.8 }); this.scraps(this.pos.clone().setY(2), 24, 10); P.addShake(0.35); }
        if (s < 0.28) this.area(() => { if (!a.hitP && hd(P.pos, this.pos) < a.r && P.pos.y < 3.4) { a.hitP = true; this.hit(a.dmg, 'aoe', this.pos.clone().setY(1.2), null); this.shove(this.pos, 9, 5); } }, a, 0, { hitP: false });
        a.gn = a.gn || 0; if (a.gn < last && s >= 0.18 * this.rt + a.gn * GP) { const off = a.y0 + (a.gn % 2) * PI / n, grp = { hit: false }; for (let i = 0; i < n; i++) { const az = off + i / n * TAU; this.loose(az, V(this.pos.x + Math.sin(az) * 1.6, 2.2, this.pos.z + Math.cos(az) * 1.6), a.fl || 0, NUM.dmg.blade, 1.6, grp); } snd('lbBlade', this.pos.clone().setY(2)); a.gn++; }
        return s > last * GP + 0.3 + a.rec;
      }
      // gaze: what the cloth kept in. Her eyes light a circle of the floor, and it comes after you at not quite a run (keep moving, or put something between)
      a_gaze(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, ON = 3.6, J = this.J, lk = this.look, e = ease(a.t / (W * 0.6)); Object.assign(T, REST, { nt: 0 }); mix(T, { py: 3.9, cp: 0.05, hp: 0.1, pz: 0, lx: -2.9, ly: 3.2, lz: 0.4, lp: 1.2, la: -1.0, lc: 0.05, ls: 1.2, lk: 0.2, rx: 2.9, ry: 3.2, rz: 0.4, rp: 1.2, ra: 1.0, rc: 0.05, rs: 1.2, rk: 0.2, ro: 0 }, e); this.kk = 8; lk.light = 0.4; lk.wild = 0.9; const head = this.partW(J.hed, 0, 0.5, 0.45);
        if (!a.p) { const d = this.playerDistH() || 1, ux = (P.pos.x - this.pos.x) / d, uz = (P.pos.z - this.pos.z) / d, r = Math.max(2.4, d - 5.5), sd = Math.sqrt(Math.max(0, 20 - (d - r) * (d - r))) * (Math.random() < 0.5 ? 1 : -1); /* (never lit nearer to you than 4.5 m: off to one side when you stand close) */ a.p = V(this.pos.x + ux * r + uz * sd, 0, this.pos.z + uz * r - ux * sd); this.arenaClamp(a.p); a.p.y = this.landY(a.p.clone()); a.tc = G.fx.telegraph(a.p.clone(), a.r, W, COL.gaze); snd('lbWail', head, 0.7); sfx('attackWind', head, true); }
        this.face(a.p, rdt, 3); const s = (a.t - W) / this.rt, live = s >= 0 && s < ON;
        if (live) {
          if (!a.on) { a.on = 1; snd('lbGaze', head, ON); FX().flash(head, 0xffe0a0, 70, 0.3, 22); a.tc = null; }
          const dx = P.pos.x - a.p.x, dz = P.pos.z - a.p.z, d = Math.hypot(dx, dz), v = Math.min(d, 5.4 * Math.min(1, s / 0.8) * rdt); if (d > 0.05) { a.p.x += dx / d * v; a.p.z += dz / d * v; } a.p.y = damp(a.p.y, this.landY(T1.set(a.p.x, P.pos.y, a.p.z).clone()), 12, rdt);
          this.area(() => { a.tk = (a.tk || 0) - rdt; if (a.tk <= 0 && hd(P.pos, a.p) < a.r && Math.abs(P.pos.y - a.p.y) < 2.6 && (!G.world.los || G.world.los(head, P.chestPos()))) { a.tk = 0.36; this.hit(a.dmg, 'aoe', a.p.clone(), null); } }, a, 0, { tk: 0 });
          if (Math.random() < rdt * 14) FX().smoke(V(a.p.x + U.rand(-1, 1), a.p.y + 0.1, a.p.z + U.rand(-1, 1)), 1, 0.5, 0x8a7a5a, 0.8, 0.7);
        }
        const q = s < 0 ? 0.25 * e : live ? Math.min(1, s / 0.12) * Math.min(1, (ON - s) / 0.2) : 0; lk.gaze = q; J.beam.visible = J.spot.visible = q > 0.02;
        if (q > 0.02) { T1.copy(a.p).sub(head); const L = T1.length(); Q2.setFromUnitVectors(FW, T1.multiplyScalar(1 / L)); this.setRootNode(J.beam, head, Q2); J.beam.scale.set(a.r * 0.95, a.r * 0.95, L); this.setRootNode(J.spot, T2.copy(a.p).setY(a.p.y + 0.09), null); J.spot.quaternion.identity(); J.spot.scale.set(a.r, 1, a.r); const w = this.toRoot(a.p, T3); T.hw = clamp(Math.atan2(w.x, w.z), -0.9, 0.9); T.hp = clamp(Math.atan2(6.8 - a.p.y, Math.max(1, Math.hypot(w.x, w.z))) - 0.05, 0, 1.1); }
        return s > ON + a.rec;
      }
      // rush: on her hands along the line until something stops her (out of the line); against a wall it takes her a while to get up
      a_rush(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 0.95 * this.rt; Object.assign(T, ALL4); this.look.wild = 1;
        if (a.t < W) {
          const e = ease(a.t / (W * 0.5)), sh = a.tl ? sin(a.t * 60) : 0; T.py = 2.35 - 0.6 * e; T.pz = -0.9 - 0.7 * e; T.cp = 1.05 + 0.1 * e; T.hp = -0.1; T.hr = 0.05 * sh; T.cw = 0.04 * sh; if (!a.tl) this.face(P.pos, rdt, 5); this.kk = 10;
          if (!a.tl && a.t >= W - LK) {
            { const q = this.lead(0.55); a.yw = Math.atan2(q.x, q.z); } a.L = this.runLen(a.yw, 32); const o = (a.from = this.pos.clone().setY(0.05)), d = V(Math.sin(a.yw), 0, Math.cos(a.yw)); a.tl = G.fx.teleLine(o, o.clone().addScaledVector(d, a.L + NUM.radius), a.wid, W - a.t, COL.phys); snd('lbCreak', this.pos.clone().setY(3), LK / this.rt); snd('lbHush', this.pos.clone().setY(3), LK / this.rt); sfx('attackWind', this.pos.clone().setY(3), true);
          }
          if (a.tl) this.yaw += U.wrapAngle(a.yw - this.yaw) * Math.min(1, rdt * 10); return false;
        }
        if (!a.end) {
          const dx = Math.sin(a.yw), dz = Math.cos(a.yw), st = Math.min(24 * rdt, a.L - (a.d || 0)); this.yaw = a.yw; const x0 = this.pos.x, z0 = this.pos.z, hit = this.groundMove(dx, dz, 1, st, NUM.radius * 0.85); a.d = (a.d || 0) + st; this.mv = 2.2; a.g = (a.g || 0) + rdt * 13; if (!a.s0) { a.s0 = 1; snd('lbWail', this.pos.clone().setY(3), 0.8); }
          // (one long arm after the other thrown out ahead, and the rest of her drawn up to it)
          const lim = (k, x, ph) => { const c = Math.cos(a.g + ph); this.put(k, x, 0.5 + 2.2 * Math.max(0, c), 2.6 + 2.0 * Math.sin(a.g + ph), 1.15 + 0.6 * Math.max(0, c), 0, 0.1, 1.1, 0); }; lim('l', -1.9, 0); lim('r', 1.9, PI); T.cw = 0.3 * Math.sin(a.g); T.cr = 0.12 * Math.sin(a.g + 1); T.py = 2.0 + 0.25 * Math.sin(a.g * 2); T.pz = -0.6; T.hp = 0; this.kk = 26;
          if ((a.fs = (a.fs || 0) - rdt) <= 0) { a.fs = 0.2; const p = this.pos.clone().add(V(dx * 3 + U.rand(-1.5, 1.5), 0.1, dz * 3 + U.rand(-1.5, 1.5))); snd('lbHand', p); FX().dust(p, UP, DUST, 8); this.scraps(this.partW(this.J.che, 0, 0.5, -0.9), 2, 4); Pl().addShake(0.15); }
          this.each(a, 0, { hitP: false }, () => { if (!a.hitP && hd(P.pos, this.pos) < NUM.radius + 0.35 && (P.pos.x - this.pos.x) * dx + (P.pos.z - this.pos.z) * dz > -1 && P.pos.y < 3.4 && P.pos.y > -0.9) { a.hitP = true; this.hit(a.dmg, 'melee', this.pos.clone().setY(1.5), null); const side = T5.set(dz, 0, -dx), k = (P.pos.x - this.pos.x) * side.x + (P.pos.z - this.pos.z) * side.z >= 0 ? 1 : -1; P.vel.addScaledVector(side, 13 * k); P.vel.y = Math.max(P.vel.y, 6); } });
          const stuck = hit && (Math.hypot(this.pos.x - x0, this.pos.z - z0) < st * 0.35 || Math.abs((this.pos.x - a.from.x) * dz - (this.pos.z - a.from.z) * dx) > 0.4);
          if (stuck || a.d >= a.L - 0.01) { a.end = 1; a.et = 0; a.crash = stuck || a.wallEnd || this.atWall(a.yw); if (a.crash) { const c = this.pos.clone().addScaledVector(V(dx, 0, dz), 2.3).setY(1.8); FX().dust(c, UP, DUST, 30); this.scraps(c, 18, 8); this.bits('book', c, 12, 8); this.bits('wood', c, 8, 8); snd('lbCrash', c); snd('lbChain', c.clone()); sfx('rumble', 0.8, 1.1); Pl().addShake(0.7); } }
          return false;
        }
        a.et += rdt; if (a.crash) { const e = ease((a.et - 0.05) / 0.25) * (1 - ease((a.et - 1.25) / 0.3)); for (const n of KEYS) T[n] = lerp(ALL4[n], DOWN[n] ?? ALL4[n], e); T.hr = 0.3 * sin(a.et * 5) * e; this.kk = a.et < 0.2 ? 24 : 9; } else this.kk = 8;
        return a.et > (a.crash ? 1.55 : 0.55);
      }
      // how far she can run that way: to a wall or a pillar (act.wallEnd: into that one), or to where the floor ends
      runLen(yw, max) {
        const w = this.world, dx = Math.sin(yw), dz = Math.cos(yw), D = w.arenaD || w.D, r = NUM.radius; let L = max;
        for (let d = 1; d <= max; d += 1) { const x = this.pos.x + dx * d, z = this.pos.z + dz * d; if (x < r || z < r || x > w.W - r || z > D - r || !this.floorUnder(x, z, 1.8)) { L = Math.max(0.5, d - 1); break; } }
        const q = r * 0.85, touch = (d) => { const x = this.pos.x + dx * d, z = this.pos.z + dz * d; return w.query(x - q, 0.8, z - q, x + q, 6, z + q).some((c) => Math.hypot(x - clamp(x, c.x0, c.x1), z - clamp(z, c.z0, c.z1)) < q - 0.05); };
        let clear = !touch(0); for (let d = 0.25; d <= L; d += 0.25) { if (!touch(d)) clear = true; else if (clear) { L = Math.max(0.5, d - 0.25); if (this.act) this.act.wallEnd = 1; break; } }
        return L;
      }
      atWall(yw) { const w = this.world, D = w.arenaD || w.D, x = this.pos.x + Math.sin(yw) * 2, z = this.pos.z + Math.cos(yw) * 2, r = NUM.radius; return !w.tiles && (x < r || z < r || x > w.W - r || z > D - r); }

      // ---------------------------------------------------------------- the body
      setRootNode(n, p, q) { this.toRoot(p, T0); n.position.copy(T0); if (q) { Q1.setFromAxisAngle(UP, -this.yaw); n.quaternion.copy(Q1.multiply(q)); } }
      placeAll() { this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true); this.J.hem = null; this.J.vl = null; this.J.lp = null; for (const h of this.hands) { h.sw = false; h.w = 0; } }
      // on her hands: each lies where it lies on the floor until she has gone on without it, and is then set down ahead, in turn
      stepHands(dt) {
        const A = this.A, B = this.B, on = !this.act && this.state === 'fight' && !this.dead && this.real && A.cr2 > 0.6, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
        for (const n of KEYS) B[n] = A[n];
        for (const h of this.hands) {
          const k = h.k; h.w = damp(h.w, on ? 1 : 0, on ? 9 : 26, dt); const x = A[k + 'x'], y = A[k + 'y'], z = A[k + 'z'], want = T0.set(this.pos.x + x * cs + z * sn, y, this.pos.z - x * sn + z * cs);
          if (h.w < 0.05) { h.p.copy(want); h.sw = false; continue; }
          if (h.sw) { h.t += dt * 4.6; h.p.lerpVectors(h.from, h.to, ease(h.t)); h.p.y = y + Math.sin(Math.min(1, h.t) * PI) * 1.1; if (h.t >= 1) { h.sw = false; const p = T1.copy(h.p).setY(0.1).clone(), d = hd(Pl().pos, p); FX().dust(p, UP, DUST, 4); if (d < 32) { snd('lbHand', p); Pl().addShake(Math.max(0, 0.12 - d * 0.006)); } } }
          else { h.p.y = y; const d = hd(h.p, want), o = this.hands[1 - h.i]; if (d > 5) h.p.copy(want); else if (d > 0.95 && !o.sw) { h.sw = true; h.t = 0; h.from.copy(h.p); h.to.copy(want); if (this.mv > 0.05) { T1.copy(want).sub(h.p).setY(0); if (T1.lengthSq() > 1e-4) h.to.addScaledVector(T1.normalize(), 0.7); } } }
          this.toRoot(h.p, T1); B[k + 'x'] = lerp(x, T1.x, h.w); B[k + 'y'] = lerp(y, h.p.y, h.w); B[k + 'z'] = lerp(z, T1.z, h.w);
        }
      }
      animate(dt) {
        const T = this.T, A = this.A, J = this.J, kk = this.kk || 5; for (const n of KEYS) A[n] = damp(A[n], T[n], HANDK.has(n) ? kk : Math.min(kk, 17), dt);
        this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true);
        this.stepHands(dt); poseJ(J, this.B, 0);
        const a = this.look, b = this.lk; if (this.phase >= 2 && this.state !== 'shift') a.orb = 1; for (const n in b) b[n] = damp(b[n], a[n], n === 'gaze' ? 30 : 9, dt);
        J.sig.position.set(b.light, b.open, b.gaze); J.sig2.position.set(this.phase - 1, this.on, this.bookOut > 0 ? 1 : 0); J.sig3.position.set(b.orb, b.wild, 0);
      }
      // ---------------------------------------------------------------- what every page works out for itself (a guest's copy too: it has the joints)
      updateHits() {
        const J = this.J, now = performance.now() / 1000, dt = this.real ? clamp(now - (this._lt || now), 0, 0.05) : this._dt || 0; this._lt = now;
        // (the clock of cloth, lamp and books is each page's own; a page stepped by hand goes by the steps it is given)
        const d = this._dt > 0 && !this.puppet ? this._dt : dt; this._dt = 0; J.dt = d; J.t += d; rigUp(J); if (this.leaf && (!BS.list || !BS.list.length || BS.list.find((b) => b && b.leaf && !b._off) === this || BS.list.indexOf(this) < 0)) tickLeaves(d); this.readLooks(); super.updateHits(); if (!this.main) return;
        const m = this.root.matrixWorld, L = this.main.hitW, p = J.pel.position, y = Math.max(0.8, p.y); L[this.nR].w.set(p.x, y * 0.56, p.z).applyMatrix4(m); L[this.nR + 1].w.set(p.x, Math.min(0.95, y * 0.3), p.z - 0.1).applyMatrix4(m);
        AK.forEach((k, i) => { const A = J.arm[k], S = T1.set(...SHO[k]).applyMatrix4(J.m.che), E = A.el.position, W = A.hand.position, n = this.nH + i * 8; for (let j = 0; j < 3; j++) L[n + j].w.lerpVectors(S, E, 0.25 + j * 0.3).applyMatrix4(m); for (let j = 0; j < 3; j++) L[n + 3 + j].w.lerpVectors(E, W, 0.1 + j * 0.35).applyMatrix4(m); L[n + 6].w.set(0, 0.45, 0).applyMatrix4(J.m.h[k]).applyMatrix4(m); L[n + 7].w.set(0, 1.15, 0.2).applyMatrix4(J.m.h[k]).applyMatrix4(m); });
      }
      readLooks() {
        // one of a group wears the look of its place in it (here and on a guest's page alike: BS.place gives both the place), unless told otherwise
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && BS.list && BS.list.filter(Boolean).length > 1) { this._vI = this.mbI; this.variant = this.mbI % VARS.length; applyVariant(this.J, this.variant); }
        const J = this.J, M = J.M, light = J.sig.position.x, open = J.sig.position.y, gaze = J.sig.position.z, bare = J.sig2.position.y < 0.5, out = J.sig2.position.z > 0.5, dim = this.dead ? this._dim ?? 1 : 1, f = 0.94 + 0.06 * Math.sin(J.t * 13) * Math.sin(J.t * 7.3);
        M.glow.color.copy(M.lightC).multiplyScalar((0.05 + 1.5 * light * f) * dim); M.shade.emissiveIntensity = 0.55 * light * f * dim; M.eye.color.setRGB(3.2, 2.5, 1.1).multiplyScalar((bare ? 0.75 + 1.2 * gaze : 0) * dim);
        if (J.led) { J.halo.position.set(0, 0, 0.34).applyMatrix4(J.led); J.halo.quaternion.copy(J.che.quaternion); } M.halo.opacity = out ? 0 : 0.34 * clamp(open, 0, 1) * light * f * dim; J.halo.visible = M.halo.opacity > 0.01;
        M.beam.uniforms.uOp.value = 0.34 * gaze; M.beam.uniforms.uT.value = J.t; M.spot.opacity = 0.75 * gaze;
        if (!this.real) return; const L = this.light; L.pos.copy(J.lampP).applyMatrix4(this.root.matrixWorld); L.color.setHex(J.v.glow); L.intensity = this._off ? 0 : (6 * light * f + 5 * open) * dim / (G.LIGHT_K || 1); L.range = 13;
      }
      // ---------------------------------------------------------------- the fall
      // the pose taken back from the joints as they stand (a guest's copy is posed by the host's snapshots and falls on its own from here)
      joints() { const J = this.J; return [J.pel, J.che, J.hed, J.arm.l.el, J.arm.l.hand, J.arm.r.el, J.arm.r.hand]; }
      grab() { return this.joints().map((n) => ({ p: n.position.clone(), q: n.quaternion.clone() })); }
      kill() {
        super.kill(); const J = this.J; this.root.updateMatrixWorld(true); this.pos.set(this.root.position.x, 0, this.root.position.z); this.yaw = this.root.rotation.y; this.phase = Math.max(this.phase || 1, Math.round(J.sig2.position.x) + 1); this._placed = 1;
        const g = J.arm, keep = [g.l.g.position.clone(), g.r.g.position.clone()]; this.endAct(true); this.state = 'dead'; this._fallT = -2.05; for (const L of [J.fly, J.shelf, J.drop]) for (const n of L) n.visible = false; for (const L of [this.shots, this.cases, this.falls]) for (const s of L) s.on = 0;
        this._p0 = this.grab(); poseJ(J, Object.assign({}, REST, CRY), 0); this._p1 = this.grab(); poseJ(J, Object.assign({}, REST, HEAP), 0); this._p2 = this.grab(); this.setJ(this._p0, this._p0, 0); g.l.g.position.copy(keep[0]); g.r.g.position.copy(keep[1]); this._dim = 1;
        const p = this.pos.clone().setY(6); snd('lbWail', p, 1.5); snd('lbRip', p); snd('lbRustle', p, 1.6, 1);
      }
      setJ(a, b, q) { this.joints().forEach((n, i) => { n.position.lerpVectors(a[i].p, b[i].p, q); n.quaternion.slerpQuaternions(a[i].q, b[i].q, q); }); }
      // she is thrown upright and back, the light pours out of the book; then there is nothing left to hold the robe up, and what is lying there goes
      // leaf by leaf into the air, the lamp last
      updateDeath(dt) {
        if (this.hu) return this.quietDeath(dt);
        const k = (this.deathT += dt), J = this.J, P = Pl(), c = this.pos; this.t += dt; this._dt = dt; const D1 = 1.35, D2 = 2.05, once = (n, t, f) => { if (!this['_e' + n] && k > t) { this['_e' + n] = 1; f(); } };
        J.sig.position.set(k < D1 ? 2.4 : 1.2, k < D1 ? sst(0, 0.4, k) : lerp(1, 0.6, sst(D1, D2, k)), 0); J.sig2.position.z = 0; J.sig3.position.set(k < 2.4 && this.phase >= 2 ? 1 - sst(D1, D2, k) : 0, 1, 0);
        if (k < D1) { this.setJ(this._p0, this._p1, ease(k / 0.5)); J.che.rotation.z += 0.05 * sin(k * 43) * sst(0.4, 0.8, k); J.hed.rotation.z += 0.09 * sin(k * 37); if (Math.random() < dt * 30) this.scraps(this.partW(J.che, U.rand(-0.5, 0.5), U.rand(-0.8, 0.5), 0.9), 2, 7); }
        else { const q = clamp((k - D1) / (D2 - D1), 0, 1); this.setJ(this._p1, this._p2, q * q * (1 + 0.15 * (1 - q))); }
        once(1, D1, () => { snd('lbCreak', c.clone().setY(5), 0.6); snd('lbChain', c.clone().setY(3)); });
        once(2, D2 - 0.05, () => { snd('lbCrash', c.clone().setY(1)); snd('lbTome', c.clone()); sfx('rumble', 1.1, 1.0); P.addShake(Math.max(0.15, 0.7 - this.playerDistH() * 0.03)); FX().dust(c.clone().setY(0.4), UP, DUST, 40); this.scraps(c.clone().setY(2), 30, 8); this.bits('book', c.clone().setY(2.5), 14, 7); });
        const g = sst(2.45, 4.7, k); J.M.U.uGone.value = g; J.M.U2.uGone.value = g; if (g > 0 && g < 1 && Math.random() < dt * 34) { const p = c.clone().add(V(U.rand(-1.9, 1.9), U.rand(0.3, 2.6), U.rand(-1.4, 2.4))); this.scraps(p, 1, 4); FX().dust(p, UP, this.J.v.glow, 2); } once(3, 2.45, () => snd('lbRustle', c.clone().setY(1.5), 2.0, 1)); once(5, 3.5, () => snd('lbMurmur', c.clone().setY(1.5), 1.2));
        this._dim = k < 4.6 ? 1 : Math.max(0, 1 - (k - 4.6) * 3); if (g >= 1) for (const o of J.skins) o.castShadow = false; if (g > 0.6) J.skirt.castShadow = J.front.castShadow = false;
        this.root.updateMatrixWorld(true); this.updateHits();
        if (k > 5.1) {
          this._off = 1; const p = c.clone().setY(0.5); FX().dust(p, UP, 0xd8c79c, 26); this.scraps(p, 16, 5); snd('lbRustle', p, 0.8); P.addShake(0.3);
          this.dispose(); BS.active = null; BS.defeated(this); return true;
        }
        return false;
      }
      // the codex: she stands there
      showPose() { this.state = 'fight'; this._dt = 0; this.t = 1; this.idlePose(); this.T.hw = 0; for (const q of [this.A, this.B]) Object.assign(q, this.T); this.placeAll(); this.animate(0); this.J.t = 2; for (let i = 0; i < 24; i++) { this._dt = 0.04; this.updateHits(); } }
    }

    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn; onto: how high
    // a floor it gets to, ontoLow: its shock or its line there: bosses.js)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'swipe', wind: 1.05, r: 7.4, dmg: D.sweep, max: 6.9, w: 2.4, rec: 0.55, combo: 1, onto: 2.2 },
      { k: 'slam', wind: 1.35, r: 3.2, dmg: D.slam, max: 9.5, w: 2.1, rec: 1.0, onto: 2.4, ontoLow: 1.6 },
      { k: 'volley', wind: 1.2, dmg: D.page, min: 6, max: 26, w: 2.0, rec: 0.6, onto: 3 },
      { k: 'shelves', wind: 1.5, dmg: D.shelf, wid: 3.5, min: 4, max: 22, w: 2.0, rec: 0.7, gap: 6, onto: 2.4 },
      { k: 'hush', wind: 1.1, r: 2.4, dmg: D.hush, w: 1.1, rec: 0.5, gap: 26, heavy: 1, onto: 99 },
      { k: 'whirl', wind: 1.95, r: 5.0, dmg: D.whirl, max: 12, w: 1.9, rec: 0.8, gap: 7, phase: 2, onto: 3 },
      { k: 'gaze', wind: 1.35, r: 1.9, dmg: D.gaze, min: 4, w: 1.5, rec: 0.8, gap: 15, heavy: 1, phase: 3, onto: 99 },
      { k: 'rush', wind: 1.35, dmg: D.rush, wid: 4.8, min: 5, w: 1.9, phase: 3, onto: 3 },
    ];
    BS.CLS[ID] = Librarian;
    // in a group: her two plain moves are the sweep and the pages (multiboss.js), she may stand two or three together, and her shapes are warmed with the hall's
    { const mo = BS.multiOk; if (mo) BS.multiOk = (id) => id === ID || mo(id); }
    // (a model on its own - the codex, by whose box it is framed and measured - goes without what is not shown of it, unless whole)
    let whole = false;
    { const W = G.Warm, lk = W && W.lateKit; if (lk) W.lateKit = function () {
      const kit = lk.apply(this, arguments);
      try {
        const GM = G.game, ids = (GM && GM.bossIds) || [];
        if (kit && GM.stage === 'boss' && ids.includes(ID)) { whole = true; const m = BS.buildModelOnly(ID, 5); if (m && m.root) { m.root.traverse((o) => { o.visible = true; o.frustumCulled = false; }); kit.add(m.root); } }
      } catch (e) { if (W.log) console.warn('warm kit fb_library', e); }
      whole = false;
      return kit;
    }; }
    if (BS.buildModelOnly) { const bm = BS.buildModelOnly; BS.buildModelOnly = function () { const m = bm.apply(this, arguments); if (m && m.boss instanceof Librarian) { try { m.boss.showPose(); if (!whole) { const off = []; m.root.traverse((o) => { if (!o.visible) off.push(o); }); for (const o of off) o.removeFromParent(); } } catch (e) { console.error(e); } } return m; }; }

    // ---------------------------------------------------------------- the hall: she is sitting there already, over a book, before anyone has come in
    const LG = G.LevelGen, lb = LG && LG.boss;
    if (lb && !lb._fbLib) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try {
          const ids = Array.isArray(bossId) ? bossId : [bossId];
          if (w && w.group && ids.includes(ID) && w.arenaCenter && !w.final && !w.abyssIds) { // (not in extra's last hall of falling tiles: bossabyss.js)
            const n = ids.length, sp = SPREAD[n] || [0]; w.fbLibProps = [];
            ids.forEach((id, i) => {
              if (id !== ID) return; const g = new THREE.Group(), J = buildBody(g), x = w.arenaCenter.x + (sp[i] || 0), z = w.arenaCenter.z - 8; applyVariant(J, n > 1 ? i % VARS.length : 0); J.M.glow.color.copy(J.M.lightC).multiplyScalar(0.65); J.M.shade.emissiveIntensity = 0.25; J.halo.removeFromParent(); for (const q of [...J.fly, ...J.shelf, ...J.drop, J.tome, J.ring, J.beam, J.spot]) q.removeFromParent();
              g.position.set(x, 0, z); g.updateMatrixWorld(true); poseJ(J, READP, 0); J.dt = 0.05; for (let q = 0; q < 20; q++) { J.t += 0.05; rigUp(J); } g.userData.sk = J.sk; w.group.add(g); w.fbLibProps.push(g);
            });
          }
        } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbLib = true;
    }
  }
  G.FBossLibrary = { NUM, VARS, buildBody, applyVariant, poseJ, rigUp, rimOf, REST, CRAWL, READ, HALF, BI };
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
