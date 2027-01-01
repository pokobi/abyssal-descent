'use strict';
// The guardian of the mall, 迷子係 (LOST AND FOUND): the mall's own mascot, a rabbit suit some nine metres high without its ears, that still minds the
// desk for lost children. A signboard in its right hand, a bunch of balloons in its left, a zip gaping down its back. There is nobody in it:
// what holds it up is balloons, and in its last form it takes its head off and they stand up out of the neck.
//  - The suit is sculpted (sculpt: distance fields run once to a mesh, shared by every body made after) and drawn by one plush surface: a weight per
//    vertex says which cloth a place is of (fur, waistcoat, trim, pink, the dark inside), so a look is four colours changed (setVariant).
//  - Its pose is a list of wants (T) eased into what is (A); hands are given as places in the pelvis's frame and reached for (limb), the board and
//    the head are joints of the root set down in the hands. A guest is sent the joints and reads the rest off them: eyes on sig, a balloon on the
//    wing by whether its flag joint shows (ff).
//  - Nothing here draws on the hall: carts, boxes and falling balloons are its own, so it fights the same on extra's last floor of falling tiles.
(function () {
  const ID = 'fb_mall', FIELD = 'mall';
  // ---- the entry (the codex, the boss bar)
  const DEF = {
    id: ID, name: '迷子係', title: 'LOST AND FOUND', icon: '🎈', field: true,
    desc: '無人のモールで迷子を待ち続ける着ぐるみ。背中のファスナーは開いたままで中には誰もいない。',
    mech: ['背中のファスナーが弱点（+50%）', '手に持った風船の束を割ると怯み', '看板の足払いと着地の衝撃は跳ぶ', '追ってくる風船は撃ち落とせる', '腹滑りが壁に当たると起き上がるまで隙', '第3形態は頭を外す。首の風船が弱点（+50%）'],
  };
  if (G.BOSSES && !G.BOSSES.some((b) => b.id === ID)) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
  if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['fire', 'volt'];
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {})[FIELD] = ID; } // (its field's guardian, every time: runplan.js R.fixedBoss)

  const BLAME = { swipe: '看板の足払い', slam: '看板の叩きつけ', leap: 'のしかかり', balloons: '爆発する風船', gifts: '爆発する贈り物', carts: 'カートの列', slide: '腹滑り', rain: '風船の雨', bowl: '転がる頭' };

  // ---- the numbers, in one place (base health and blows at the surface tier's measure: R.TIER_POW.grave = 4000 / 22)
  const NUM = {
    hp: 4000,
    bunchHp: 0.05,         // the bunch's own health, a share of the guardian's
    bunchLeak: 1,          // what a shot on it also takes from the guardian (times mul.bunch)
    stun: 2.6, refill: 14, // the bunch burst: down for this long, and this long till it is blown up again
    dmg: { sweep: 25, slam: 31, slamRing: 15, leap: 32, leapRing: 15, balloon: 17, gift: 20, cart: 27, slide: 29, rain: 18, bowl: 26 },
    mul: { zip: 1.5, zipOpen: 2.0, bunch: 1, neck: 1.5, limb: 0.8, balloon: 0.2, bare: 1.15, stun: 1.3 },
    speed: 3.4, turn: 1.9, range: 6, radius: 2.4,
    cd: [1.5, 1.2, 1.0],
    p2: 2 / 3, p3: 1 / 3,
    balR: 2.8, balFuse: 0.75, balV: 4.6, balLife: 9,
  };
  // ---- the three looks (a group of two or three in the extra wears them: setVariant)
  const VARS = [
    { fur: '#cfc3ab', vest: '#8e2a26', trim: '#d6a53a', pink: '#c98a86', eye: 0xff5a38 },   // cream gone grey, a red waistcoat
    { fur: '#7f9cb4', vest: '#24344f', trim: '#dfe3e2', pink: '#c7a0ae', eye: 0x62d2ff },   // pale blue, a navy one
    { fur: '#4b4348', vest: '#5b2f6b', trim: '#e07a2e', pink: '#a8586a', eye: 0xffb43a },   // charcoal, a violet one
  ];
  const BCOL = ['#d23a34', '#e2b32c', '#2f78c4', '#3f9a56', '#d8d2c6', '#c2558f'];
  const COL = { phys: 0xff5030, heat: 0xff7020 };
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] }; // (where a group stands, multiboss.js: the shapes in the hall are set over there too)
  const HIP = 2.55, HX = 0.82, L1 = 1.08, L2 = 1.0, ANK = 0.5, AU = 1.45, AF = 1.3, SHX = 1.4, SHY = 2.45, NECK = 3.12, GRIP = [0, -AF - 0.6, 0.38], SL = 3.45, TIP = 4.2;
  const NB = 6, NG = 5, ND = 12;

  // ================================================================ sums
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const PI = Math.PI, TAU = PI * 2;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, k) => a + (b - a) * k, sst = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  // noise of its own (its shapes are the same on every page: nothing here draws on the game's dice)
  const h3 = (x, y, z) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function n3(x, y, z) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), a = x - i, b = y - j, c = z - k, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c);
    const L = (q) => lerp(lerp(h3(i, j, q), h3(i + 1, j, q), u), lerp(h3(i, j + 1, q), h3(i + 1, j + 1, q), u), v); return lerp(L(k), L(k + 1), w);
  }
  const ell = (x, y, z, cx, cy, cz, a, b, c) => { const px = (x - cx) / a, py = (y - cy) / b, pz = (z - cz) / c, k0 = Math.sqrt(px * px + py * py + pz * pz), k1 = Math.sqrt(px * px / (a * a) + py * py / (b * b) + pz * pz / (c * c)) || 1e-6; return k0 * (k0 - 1) / k1; };
  const cap = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => { const dx = bx - ax, dy = by - ay, dz = bz - az, t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - (ra + (rb - ra) * t); };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);

  // ================================================================ surfaces
  const TX = {};
  function paint(name, size, str, fn) {
    if (TX[name]) return TX[name];
    const col = new Uint8Array(size * size * 4), hg = new Float32Array(size * size), o = [0, 0];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { fn(x, y, o); const i = y * size + x; col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = clamp(o[0] * 255, 0, 255); col[i * 4 + 3] = clamp(o[1] * 255, 0, 255); hg[i] = o[1]; }
    const nor = new Uint8Array(size * size * 4), H = (x, y) => hg[((y + size) % size) * size + (x + size) % size];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const nx = (H(x - 1, y) - H(x + 1, y)) * str, ny = (H(x, y - 1) - H(x, y + 1)) * str, l = Math.hypot(nx, ny, 1), i = (y * size + x) * 4; nor[i] = (nx / l * 0.5 + 0.5) * 255; nor[i + 1] = (ny / l * 0.5 + 0.5) * 255; nor[i + 2] = (1 / l * 0.5 + 0.5) * 255; nor[i + 3] = 255; }
    const mk = (d) => { const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
    return (TX[name] = { map: mk(col), normalMap: mk(nor) });
  }
  // the pile of the plush: short hairs combed down, in clumps, matted here and there (alpha: how high a hair stands - the ragged edge is cut by it)
  function plushTex() {
    if (TX.pile) return TX.pile;
    const S = 256, P = (x, y, px, py, s) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), q = (m, n) => h3(((m % px) + px) % px, ((n % py) + py) % py, s); return lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), v); };
    return paint('pile', S, 2.6, (x, y, o) => {
      const u = x / S, v = y / S, wv = (P(u * 8, v * 8, 8, 8, 3) - 0.5) * 7, hair = P(u * 96 + wv, v * 22, 96, 22, 5) * 0.6 + P(u * 170 + wv * 1.6, v * 40, 170, 40, 7) * 0.4, cl = P(u * 22, v * 15, 22, 15, 11), mat = P(u * 5, v * 5, 5, 5, 13);
      const h = clamp(hair * (0.55 + 0.6 * cl), 0, 1); o[1] = h; o[0] = (0.66 + 0.42 * h) * (0.9 + 0.1 * cl) * (1 - 0.14 * sst(0.55, 0.85, mat));
    });
  }
  function plush() {
    const T = plushTex(), m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0, vertexColors: true, map: T.map, normalMap: T.normalMap });
    m.envMapIntensity = 0.35; m.userData.regrained = true;
    const c = () => ({ value: new THREE.Color() }), u = (m.userData.u = { uFur: c(), uVest: c(), uTrim: c(), uPink: c() });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW; attribute float aF; varying vec4 vW; varying float vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vW = aW; vF = aF;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vW; varying float vF; uniform vec3 uFur, uVest, uTrim, uPink;')
        .replace('#include <map_fragment>', `{ vec4 tx = texture2D(map, vMapUv); vec4 w = vW; float s = clamp(1.0 - w.x - w.y - w.z - w.w, 0.0, 1.0);
          float e = 1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0);
          if (vF > 0.3 && e > 0.70 && tx.a < (e - 0.70) * 2.1 * vF * (1.0 - smoothstep(14.0, 40.0, length(vViewPosition)))) discard;
          diffuseColor.rgb *= (uFur * s + uVest * w.x + uTrim * w.y + uPink * w.z + vec3(0.012, 0.009, 0.010) * w.w) * mix(1.0, tx.r, 0.35 + 0.65 * vF) * (1.0 + 0.55 * e * e * vF); }`)
        .replace('#include <opaque_fragment>', 'outgoingLight = min(outgoingLight, diffuseColor.rgb * 1.5 + 0.02);\n  #include <opaque_fragment>') // (its ears stand up among the lamps of a hall: cloth never goes white)
        .replace('#include <normal_fragment_maps>', '{ vec3 n0 = normal;\n  #include <normal_fragment_maps>\n  normal = normalize(mix(n0, normal, 0.25 + 0.75 * vF)); }');
    };
    m.customProgramCacheKey = () => 'maPlush'; return m;
  }
  function canvasTex(w, h, draw) {
    if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (!g) return null; draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  // its own board: the desk it minds, a rabbit's face and an arrow, its word (oddscript.js), rained on and scraped
  const wear = (g, w, h, n, s) => { for (let i = 0; i < n; i++) { const a = h3(i, 1, s), b = h3(i, 2, s), c = h3(i, 3, s), d = h3(i, 4, s); g.fillStyle = `rgba(${40 + c * 50},${30 + c * 30},${22},${0.05 + d * 0.3})`; g.fillRect(a * w, b * h, 1 + c * c * w * 0.06, 1 + d * d * h * 0.03); } for (let i = 0; i < 9; i++) { const x = h3(i, 5, s) * w, l = h3(i, 6, s) * h * 0.6, q = g.createLinearGradient(0, 0, 0, l); q.addColorStop(0, 'rgba(70,40,20,0.4)'); q.addColorStop(1, 'rgba(70,40,20,0)'); g.fillStyle = q; g.fillRect(x, 0, 3 + h3(i, 7, s) * 9, l); } };
  function signs() {
    if (TX.sign !== undefined) return TX;
    TX.sign = canvasTex(768, 560, (g, w, h) => {
      g.fillStyle = '#e9dfc6'; g.fillRect(0, 0, w, h); g.fillStyle = '#a5302a'; g.fillRect(0, 0, w, 40); g.fillRect(0, h - 150, w, 150);
      G.Odd.text(g, 'the lost children', w / 2, h - 74, 92, { n: 7, col: '#f3ead4', w: 0.16, max: w - 80 });
      g.fillStyle = '#a5302a'; g.beginPath(); g.ellipse(250, 250, 112, 96, 0, 0, TAU); g.ellipse(196, 128, 27, 82, -0.16, 0, TAU); g.ellipse(304, 128, 27, 82, 0.16, 0, TAU); g.fill();
      g.fillStyle = '#e9dfc6'; g.beginPath(); g.arc(208, 236, 17, 0, TAU); g.arc(292, 236, 17, 0, TAU); g.fill(); g.strokeStyle = '#e9dfc6'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.arc(250, 254, 52, 0.35, PI - 0.35); g.stroke();
      g.fillStyle = '#c78f28'; g.beginPath(); g.moveTo(450, 205); g.lineTo(575, 205); g.lineTo(575, 135); g.lineTo(705, 245); g.lineTo(575, 355); g.lineTo(575, 285); g.lineTo(450, 285); g.closePath(); g.fill(); wear(g, w, h, 420, 21);
    });
    TX.band = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#d8a63a'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a1a14'; g.fillRect(0, 6, w, 7); g.fillRect(0, h - 13, w, 7); for (const x of [0.25, 0.75]) G.Odd.text(g, 'the one who minds them', w * x, h / 2, 66, { n: 4, col: '#2a1a14', w: 0.17 }); wear(g, w, h, 200, 33); });
    // (an eye: black glass, and in it a ring that burns round a black pupil)
    TX.iris = canvasTex(512, 256, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256); const q = g.createRadialGradient(128, 128, 0, 128, 128, 66); for (const [k, c] of [[0, '#000'], [0.24, '#000'], [0.34, '#c8c8c8'], [0.46, '#ffffff'], [0.62, '#6a6a6a'], [0.85, '#161616'], [1, '#000']]) q.addColorStop(k, c); g.fillStyle = q; g.fillRect(40, 40, 176, 176); });
    return TX;
  }
  function makeMats() {
    const S = signs(), std = (o) => { const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true }, o)); m.userData.regrained = true; return m; };
    const M = {
      plush: plush(), gloss: std({ roughness: 0.16, metalness: 0 }), soft: std({ roughness: 0.85, metalness: 0 }), metal: std({ roughness: 0.42, metalness: 0.75 }),
      eye: std({ roughness: 0.1, metalness: 0, vertexColors: false, color: 0x0a0808, emissive: new THREE.Color(0xff5a38), emissiveMap: S.iris || null, emissiveIntensity: 0 }), wire: std({ roughness: 0.38, metalness: 0.35 }),
      ball: std({ roughness: 0.2, metalness: 0 }), board: std({ vertexColors: false, color: S.sign ? 0xffffff : 0xe0d4b8, map: S.sign || null, roughness: 0.6, metalness: 0 }), band: std({ vertexColors: false, color: S.band ? 0xffffff : 0xd8a63a, map: S.band || null, roughness: 0.8, metalness: 0 }),
      fuse: std({ roughness: 0.2, metalness: 0, vertexColors: false, color: 0x8a1410, emissive: new THREE.Color(0xff2a10), emissiveIntensity: 0.7 }), // (a balloon about to go off, and those let fall)
    };
    // (light goes through the skin of a balloon: it never goes black on its dark side)
    M.ball.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * 0.10;\n  #include <opaque_fragment>'); }; M.ball.customProgramCacheKey = () => 'maBall';
    const bit = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, metalness: 0 }); M.dFur = bit(0xc8bca4); M.dBits = ['#d23a34', '#e2b32c', '#2f78c4', '#d8d2c6'].map(bit); M.dMetal = bit(0x8c9096);
    return M;
  }

  // ================================================================ shapes
  // sculpt: a distance field f to a smooth mesh (surface nets, each point drawn onto the surface), its colours by tint(x, y, z, o, n): o = [shade, waistcoat,
  // trim, pink, dark, pile]; texture laid on from three sides, seams falling where the pile hides them
  const UVK = 0.95;
  function sculpt(lo, hi, st, f, tint) {
    const nx = Math.ceil((hi[0] - lo[0]) / st) + 1, ny = Math.ceil((hi[1] - lo[1]) / st) + 1, nz = Math.ceil((hi[2] - lo[2]) / st) + 1, D = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx;) { const d = f(lo[0] + i * st, lo[1] + j * st, lo[2] + k * st); let m = Math.max(1, Math.floor(Math.abs(d) * 0.55 / st)); while (m-- && i < nx) D[at(i++, j, k)] = d; } // (far from the surface it is not asked at every step)
    const id = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], C = new Float32Array(8), g = [0, 0, 0], E = 0.025;
    const grad = (x, y, z) => { g[0] = f(x + E, y, z) - f(x - E, y, z); g[1] = f(x, y + E, z) - f(x, y - E, z); g[2] = f(x, y, z + E) - f(x, y, z - E); const l = Math.hypot(g[0], g[1], g[2]) || 1; g[0] /= l; g[1] /= l; g[2] /= l; return l / (2 * E); };
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let m = 0; for (let c = 0; c < 8; c++) { C[c] = D[at(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; if (C[c] < 0) m |= 1 << c; } if (m === 0 || m === 255) continue;
      let sx = 0, sy = 0, sz = 0, n = 0; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) { if (a & b) continue; const q = a | b; if ((C[a] < 0) === (C[q] < 0)) continue; const t = C[a] / (C[a] - C[q]); sx += (a & 1) + (b === 1 ? t : 0); sy += (a >> 1 & 1) + (b === 2 ? t : 0); sz += (a >> 2) + (b === 4 ? t : 0); n++; }
      let x = lo[0] + (i + sx / n) * st, y = lo[1] + (j + sy / n) * st, z = lo[2] + (k + sz / n) * st;
      for (let r = 0; r < 2; r++) { const d = f(x, y, z), l = grad(x, y, z), s = clamp(d / Math.max(0.3, l), -st * 0.6, st * 0.6); x -= g[0] * s; y -= g[1] * s; z -= g[2] * s; }
      grad(x, y, z); id[at(i, j, k)] = P.length / 3; P.push(x, y, z); N.push(g[0], g[1], g[2]);
    }
    const T = [], quad = (a, b, c, d, fl) => { if (fl) T.push(a, c, b, a, d, c); else T.push(a, b, c, a, c, d); };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s = D[at(i, j, k)] < 0;
      if (s !== D[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
      if (s !== D[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
      if (s !== D[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
    }
    const map = new Map(), p = [], n = [], u = [], c = [], w = [], fz = [], ix = [], o = [1, 0, 0, 0, 0, 1], nn = [0, 0, 0];
    for (let t = 0; t < T.length; t += 3) {
      const ax = [0, 1, 2].map((q) => Math.abs(N[T[t] * 3 + q] + N[T[t + 1] * 3 + q] + N[T[t + 2] * 3 + q])), A = ax[0] >= ax[1] && ax[0] >= ax[2] ? 0 : ax[1] >= ax[2] ? 1 : 2;
      for (let q = 0; q < 3; q++) {
        const v = T[t + q], key = v * 3 + A; let e = map.get(key);
        if (e === undefined) {
          e = p.length / 3; map.set(key, e); const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; for (let r = 0; r < 3; r++) nn[r] = N[v * 3 + r]; p.push(x, y, z); n.push(nn[0], nn[1], nn[2]);
          if (A === 0) u.push(z * UVK, y * UVK); else if (A === 1) u.push(x * UVK, z * UVK); else u.push(x * UVK, y * UVK);
          o[0] = 1; o[1] = o[2] = o[3] = o[4] = 0; o[5] = 1; if (tint) tint(x, y, z, o, nn);
          // (how open a place lies: folds and joins go dark; and years of dirt, more of it low down)
          const ao = 0.5 + 0.5 * clamp(f(x + nn[0] * 0.3, y + nn[1] * 0.3, z + nn[2] * 0.3) / 0.27, 0, 1), dirt = 1 - 0.3 * sst(0.52, 0.8, n3(x * 1.7 + 9, y * 1.3, z * 1.7)) - 0.14 * n3(x * 5, y * 5, z * 5), s = o[0] * ao * dirt; c.push(s, s * (0.985 - (1 - dirt) * 0.12), s * (0.96 - (1 - dirt) * 0.3)); w.push(o[1], o[2], o[3], o[4]); fz.push(o[5]);
        }
        ix.push(e);
      }
    }
    return geoOf({ p, n, u, c, w, fz, ix });
  }
  function geoOf(q) {
    const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k); g.setAttribute('position', F(q.p, 3)); g.setAttribute('normal', F(q.n, 3)); g.setAttribute('uv', F(q.u, 2)); g.setAttribute('color', F(q.c, 3)); if (q.w) { g.setAttribute('aW', F(q.w, 4)); g.setAttribute('aF', F(q.fz, 1)); }
    g.setIndex(q.ix); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  // plain shapes gathered into one, each with a colour (w: of which cloth instead, for the plush surface: [waistcoat, trim, pink, dark, pile])
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
  const put = (g, x, y, z, rx, ry, rz, sx, sy, sz) => { const a = sx === undefined ? 1 : sx; _m4.compose(_p.set(x || 0, y || 0, z || 0), _q.setFromEuler(_e.set(rx || 0, ry || 0, rz || 0)), _s.set(a, sy === undefined ? a : sy, sz === undefined ? a : sz)); return g.applyMatrix4(_m4); };
  const rod = (a, b, r, seg) => { const d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), g = new THREE.CylinderGeometry(r, r, l, seg || 5, 1); g.translate(0, l / 2, 0); _m4.makeRotationFromQuaternion(_q.setFromUnitVectors(_p.set(0, 1, 0), d.normalize())); _m4.setPosition(a[0], a[1], a[2]); return g.applyMatrix4(_m4); };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, s, o) => new THREE.CylinderGeometry(a, b, h, s || 14, 1, !!o), sph = (r, a, b) => new THREE.SphereGeometry(r, a || 16, b || 12), tor = (R, r, a, b, t) => new THREE.TorusGeometry(R, r, a || 6, b || 24, t || TAU);
  function gather(list, cloth) {
    const q = { p: [], n: [], u: [], c: [], ix: [] }; if (cloth) { q.w = []; q.fz = []; }
    for (const [g, col, w] of list) {
      const b = q.p.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, n = P.count; _c.set(col || '#ffffff');
      for (let i = 0; i < n; i++) { q.p.push(P.getX(i), P.getY(i), P.getZ(i)); q.n.push(N.getX(i), N.getY(i), N.getZ(i)); if (cloth) q.u.push((P.getX(i) + P.getZ(i)) * UVK, P.getY(i) * UVK); else q.u.push(U.getX(i), U.getY(i)); q.c.push(_c.r, _c.g, _c.b); if (cloth) { const k = w || [0, 0, 0, 0, 1]; q.w.push(k[0], k[1], k[2], k[3]); q.fz.push(k[4]); } }
      if (g.index) for (let i = 0; i < g.index.count; i++) q.ix.push(b + g.index.getX(i)); else for (let i = 0; i < n; i++) q.ix.push(b + i); g.dispose();
    }
    return geoOf(q);
  }

  const lumps = (x, y, z, k) => (n3(x * 1.6 + 3, y * 1.6, z * 1.6 + 7) - 0.5) * k;
  let GEO = null;
  function shapes() {
    if (GEO) return GEO; const S = {};
    // ---- the head (from the neck up)
    const mouth = (x, y, z) => ell(x, y, z, 0, 0.62, 1.62, 0.7, 0.3, 0.62), hole = (x, y, z) => ell(x, y, z, 0, -0.1, 0, 0.82, 0.6, 0.82);
    S.head = sculpt([-2.0, -0.05, -1.75], [2.0, 3.55, 2.1], 0.1, (x, y, z) => {
      const a = Math.abs(x); let d = ell(x, y, z, 0, 1.6, 0, 1.75, 1.5, 1.5); d = smin(d, ell(a, y, z, 0.86, 1.08, 0.58, 0.9, 0.78, 0.86), 0.35); d = smin(d, ell(x, y, z, 0, 0.46, 1.0, 0.72, 0.38, 0.56), 0.2); d = smin(d, ell(a, y, z, 0.35, 1.04, 1.42, 0.5, 0.4, 0.42), 0.12);
      d = smin(d, cap(x, y, z, 0.05, 2.95, 0.3, 0.2, 3.25, 0.62, 0.22, 0.08), 0.16); d = smin(d, cap(x, y, z, -0.08, 2.95, 0.2, -0.28, 3.3, 0.42, 0.2, 0.07), 0.12); d = smin(d, ell(a, y, z, 0.7, 2.78, -0.05, 0.42, 0.34, 0.36), 0.25);
      d += 0.05 * Math.exp(-(x * x) / 0.004) * sst(1.5, 2.0, y) + lumps(x, y, z, 0.06); d = smax(d, -mouth(x, y, z), 0.07); d = smax(d, -hole(x, y, z), 0.05); return smax(d, -ell(a, y, z, 0.68, 1.9, 1.42, 0.4, 0.44, 0.2), 0.05);
    }, (x, y, z, o) => {
      const a = Math.abs(x); if (mouth(x, y, z) < 0.045 || hole(x, y, z) < 0.04) { o[4] = 1; o[5] = 0.1; return; }
      const b = sst(0.36, 0.26, Math.hypot(a - 1.22, y - 1.14)) * (z > 0.5 ? 1 : 0); o[3] = b * 0.75; o[5] = 1 - 0.4 * b; if (ell(a, y, z, 0.35, 1.04, 1.42, 0.55, 0.45, 0.5) < 0) o[0] = 1.13; if (Math.abs(x) < 0.05 && y > 1.6) o[0] *= 0.6;
      if (ell(a, y, z, 0.68, 1.9, 1.42, 0.52, 0.56, 0.4) < 0) o[0] *= 0.62;
    });
    // (its features: nose, teeth with a gap, whisker stubs, the rims of its eyes; the eye of glass)
    const F = [[put(sph(0.2, 18, 12), 0, 1.3, 1.84, 0, 0, 0, 1.25, 0.8, 0.8), '#6e2f36']];
    F.push([put(box(0.27, 0.36, 0.09), -0.155, 0.71, 1.6, -0.1, 0.06, 0.02), '#d9cfae'], [put(box(0.26, 0.31, 0.09), 0.15, 0.73, 1.6, -0.1, -0.06, -0.05), '#c9bd98']); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) F.push([rod([s * 0.5, 1.02 + i * 0.12, 1.72], [s * (1.45 + 0.1 * i), 0.9 + i * 0.24, 1.75 - i * 0.05], 0.013, 4), '#2a2420']);
    for (const s of [-1, 1]) F.push([put(tor(0.4, 0.055, 7, 26), s * 0.68, 1.9, 1.37, 0, s * 0.42, 0, 1, 1.08, 1), '#1c1614']); S.face = gather(F);
    S.eye = put(sph(0.4, 26, 16), 0, 0, 0, 0, 0, 0, 1, 1.08, 0.62); S.glint = gather([[put(sph(0.075, 10, 8), 0.13, 0.17, 0.2), '#ffffff'], [put(sph(0.04, 8, 6), -0.1, -0.12, 0.23), '#b8b8b8']]);
    S.thread = gather([[rod([0, 0, 0], [0.03, -0.42, 0.05], 0.022, 5), '#1c1614'], [rod([0.03, -0.42, 0.05], [-0.02, -0.85, 0.02], 0.02, 5), '#1c1614']]);
    S.brow = sculpt([-0.52, -0.2, -0.16], [0.52, 0.24, 0.2], 0.05, (x, y, z) => cap(x, y - 0.05 * (1 - x * x * 4), z, -0.34, 0, 0, 0.34, 0, 0, 0.1, 0.075), (x, y, z, o) => { o[4] = 0.8; o[5] = 0.7; });
    // (an ear in two lengths; its back fur, its hollow pink)
    const earW = (b, y) => (b ? 0.58 * Math.sqrt(Math.max(0, 1 - Math.pow(clamp(y / 1.62, 0, 1), 2.6))) : 0.3 + 0.28 * sst(-0.2, 1.1, y));
    const ear = (b) => (x, y, z) => { const w = earW(b, y), lo = b ? -0.28 : -0.35, hi = b ? 1.62 : 1.5; let d = ell(x, 0, z, 0, 0, 0, Math.max(0.1, w), 1, 0.12 + 0.2 * w); d = smax(d, Math.max(lo - y, y - hi) + (b && y > 0 ? 0.06 : 0), 0.3); d = smax(d, -ell(x, 0, z, 0, 0, 0.3, Math.max(0.05, w * 0.6), 1, 0.26), 0.09); return d * 0.85 + lumps(x, y + b * 3, z, 0.03); };
    const earC = (b) => (x, y, z, o) => { const w = earW(b, y), k = z > 0 ? sst(w * 0.72, w * 0.52, Math.abs(x)) * (b ? sst(1.5, 1.2, y) : 1) : 0; o[3] = k; o[5] = 1 - 0.45 * k; };
    S.earA = sculpt([-0.8, -0.5, -0.42], [0.8, 1.7, 0.42], 0.075, ear(0), earC(0)); S.earB = sculpt([-0.8, -0.45, -0.42], [0.8, 1.8, 0.42], 0.075, ear(1), earC(1));
    // (the pillbox cap of an attendant, set crooked)
    S.hat = gather([[put(cyl(0.62, 0.66, 0.42, 28), 0, 0.2, 0), '#ffffff', [1, 0, 0, 0, 0.25]], [put(cyl(0.675, 0.685, 0.12, 28), 0, 0.06, 0), '#ffffff', [0, 1, 0, 0, 0.1]], [put(sph(0.1, 10, 8), 0, 0.44, 0), '#ffffff', [0, 1, 0, 0, 0.1]]], true);
    // ---- the body (from the pelvis up): pear-shaped, the waistcoat drawn in with it, its back open at the zip
    const slit = (x, y, z) => ell(x + 0.05 * Math.sin(y * 4), y, z, 0, 1.75, -1.5, 0.26, 1.12, 0.62), throat = (x, y, z) => ell(x, y, z, 0, 3.5, 0, 0.78, 0.55, 0.78), open = (x, y) => Math.abs(x) - (0.16 + 0.42 * sst(1.0, 2.9, y) + 0.42 * sst(1.15, 0.6, y));
    const vest = (x, y, z) => sst(0.62, 0.72, y - 0.1 * Math.cos(Math.atan2(x, z) * 2)) * (z > 0 ? sst(0, 0.07, open(x, y)) : 1);
    S.torso = sculpt([-2.05, -0.95, -1.8], [2.05, 3.45, 2.0], 0.105, (x, y, z) => {
      let d = ell(x, y, z, 0, 1.12, 0.14, 1.72, 1.55, 1.52); d = smin(d, ell(x, y, z, 0, 2.4, 0, 1.32, 1.05, 1.08), 0.6); d = smin(d, ell(x, y, z, 0, 0, 0, 1.36, 0.8, 1.14), 0.45);
      d -= 0.075 * vest(x, y, z); d += 0.035 * Math.sin(y * 10 + x * 2.2 + Math.sin(z * 3)) * sst(0.75, 0.25, Math.abs(y - 0.3)) + 0.02 * Math.sin(y * 13 - Math.abs(x) * 7) * sst(0.6, 1.3, Math.abs(x)) * sst(1.4, 2.2, y) + lumps(x, y, z, 0.08);
      d = smax(d, -slit(x, y, z), 0.08); return smax(d, -throat(x, y, z), 0.06);
    }, (x, y, z, o) => { if (slit(x, y, z) < 0.05 || throat(x, y, z) < 0.05) { o[4] = 1; o[5] = 0.1; return; } const v = vest(x, y, z); o[1] = v; o[5] = 1 - 0.72 * v; if (v > 0.5 && (Math.abs(open(x, y) - 0.12) < 0.05 && z > 0 || y < 0.84 - 0.0 * x)) { o[1] = 0; o[2] = 1; } if (v < 0.5 && z > 0.3 && y > 0) o[0] = 1.1; });
    // (buttons, a badge; the zip's teeth down both lips of the slit and its pull hung at the bottom; what is inside, showing: balloons)
    const B = []; for (let i = 0; i < 3; i++) { const y = 1.05 + i * 0.52, s = i === 1 ? 0.33 : 0.36, z = 1.65 - 0.06 * i * i - (i === 2 ? 0.2 : 0); if (i !== 2) B.push([put(cyl(0.11, 0.11, 0.06, 14), s + 0.06 + 0.06 * i, y, z, PI / 2, 0, 0), '#c79a36']); }
    B.push([put(cyl(0.3, 0.3, 0.07, 22), 0.82, 2.25, 1.03, PI / 2 - 0.35, 0, -0.62), '#e4d8b4'], [put(tor(0.3, 0.035, 6, 22), 0.83, 2.26, 1.06, -0.35, 0.62, 0), '#c79a36']); for (const [x, y] of [[-0.09, 0.07], [0.09, 0.07]]) B.push([put(sph(0.035, 8, 6), 0.86 + x * 0.8, 2.26 + y, 1.09 - x * 0.5), '#8e2a26']); S.trims = gather(B);
    const Z = []; for (const s of [-1, 1]) for (let i = 0; i < 21; i++) { const y = 0.82 + i * 0.094, h = Math.sqrt(Math.max(0, 1 - Math.pow((y - 1.75) / 1.12, 2))), x = s * (0.31 * h + 0.03) - 0.05 * Math.sin(y * 4), z = -(1.33 + 0.06 * Math.sin((y - 0.5) * 1.6)) + 0.2 * sst(1.9, 2.9, y); Z.push([put(box(0.13, 0.05, 0.1), x, y, z, 0, 0, s * 0.35 * (1 - h)), '#b9b4a6']); }
    Z.push([put(box(0.17, 0.22, 0.12), 0.02, 0.62, -1.42), '#c9c3b2'], [put(tor(0.09, 0.025, 5, 12), 0.03, 0.42, -1.5, 0.3, 0, 0), '#c9c3b2'], [put(box(0.1, 0.34, 0.035), 0.05, 0.2, -1.5, 0.14, 0, 0.12), '#c9c3b2']); S.zip = gather(Z);
    S.inner = gather([[0.0, 2.3, -0.95, 0.42, 0], [0.12, 1.7, -0.98, 0.45, 1], [-0.1, 1.15, -0.95, 0.4, 2]].map(([x, y, z, r, c]) => [put(sph(r, 18, 14), x, y, z), BCOL[c]]));
    // ---- limbs: stuffed sleeves with folds at their ends
    const sleeve = (L, r0, r1, sd) => (x, y, z) => cap(x, y, z, 0, 0, 0, 0, -L, 0, r0, r1) + 0.035 * Math.sin(y * 15 + sd + x * 2) * (sst(0.5, 0.15, -y) + sst(L - 0.5, L - 0.15, -y)) + lumps(x + sd, y, z, 0.07);
    S.armU = sculpt([-0.8, -AU - 0.75, -0.8], [0.8, 0.8, 0.8], 0.105, sleeve(AU, 0.6, 0.5, 1), (x, y, z, o) => { const v = sst(-0.42, -0.34, y); o[1] = v; o[5] = 1 - 0.7 * v; if (y > -0.44 && y < -0.32) { o[1] = 0; o[2] = 1; } });
    const cuff = (y) => sst(0.16, 0.06, Math.abs(y + AF - 0.12)); const fist = (x, y, z) => { let d = ell(x, y, z, 0, -AF - 0.5, 0.02, 0.62, 0.56, 0.46); for (const q of [-0.4, 0, 0.4]) { d = smin(d, cap(x, y, z, q, -AF - 0.86, 0.1, q, -AF - 1.02, 0.5, 0.2, 0.2), 0.1); d = smin(d, cap(x, y, z, q, -AF - 1.02, 0.5, q * 0.95, -AF - 0.72, 0.84, 0.2, 0.18), 0.07); } return d; };
    const fore = (s) => sculpt([-0.85, -AF - 1.35, -0.75], [0.85, 0.65, 1.15], 0.085, (x, y, z) => { let d = smin(sleeve(AF, 0.52, 0.42, 5)(x, y, z), fist(x, y, z), 0.12); d = smin(d, cap(x, y, z, s * 0.36, -AF - 0.24, 0.25, s * 0.26, -AF - 0.34, 0.72, 0.19, 0.16), 0.1); return d - 0.06 * cuff(y) * (z < 0.55 ? 1 : 0); }, (x, y, z, o) => { if (cuff(y) > 0.6 && z < 0.5) { o[2] = 1; o[5] = 0.25; } });
    S.foreL = fore(-1); S.foreR = fore(1);
    S.thigh = sculpt([-0.95, -L1 - 0.85, -0.95], [0.95, 0.95, 0.95], 0.115, sleeve(L1, 0.76, 0.66, 9), null); S.shin = sculpt([-0.85, -L2 - 0.7, -0.85], [0.85, 0.85, 0.85], 0.11, sleeve(L2, 0.64, 0.56, 13), null);
    S.foot = sculpt([-0.95, -0.62, -0.95], [0.95, 0.75, 2.2], 0.095, (x, y, z) => { let d = ell(x, y, z, 0, -0.08, 0.55, 0.74, 0.52, 1.25); for (const q of [-0.4, 0, 0.4]) d = smin(d, ell(x, y, z, q, -0.12, 1.55 - Math.abs(q) * 0.35, 0.27, 0.36, 0.4), 0.1); d = smin(d, ell(x, y, z, 0, 0.15, -0.05, 0.58, 0.5, 0.6), 0.25); return smax(d + lumps(x, y, z, 0.05), -0.5 - y, 0.08); }, (x, y, z, o, n) => { if (n[1] < -0.7) { o[3] = 0.8; o[5] = 0.4; } if (y < -0.2) o[0] = 0.72; });
    S.tail = sculpt([-0.7, -0.7, -0.7], [0.7, 0.7, 0.7], 0.1, (x, y, z) => Math.hypot(x, y, z) - 0.48 + lumps(x * 2.4, y * 2.4, z * 2.4, 0.22), (x, y, z, o) => { o[0] = 1.12; });
    S.bow = sculpt([-0.95, -0.42, -0.3], [0.95, 0.42, 0.35], 0.055, (x, y, z) => { const a = Math.abs(x); let d = ell(a, y, z, 0.48, 0, 0, 0.42, 0.13 + 0.24 * clamp(a / 0.8, 0, 1), 0.17); d = smin(d, ell(x, y, z, 0, 0, 0.06, 0.17, 0.19, 0.2), 0.06); return d + 0.02 * Math.sin(a * 6 + y * 22) * sst(0.1, 0.3, a); }, (x, y, z, o) => { o[2] = 1; o[5] = 0.3; });
    S.band = cyl(0.63, 0.6, 0.46, 30, true);
    // ---- what it carries: the board on its pole, a balloon and its string
    S.board = put(box(2.15, 1.55, 0.1), 0, SL, 0); S.pole = gather([[put(cyl(0.075, 0.075, SL + 1.45, 10), 0, (SL - 1.45) / 2, 0), '#8d9298'], [put(cyl(0.1, 0.1, 0.16, 10), 0, -1.45, 0), '#1c1c1e'], [put(box(2.27, 0.09, 0.17), 0, SL + 0.79, 0), '#6c7076'], [put(box(2.27, 0.09, 0.17), 0, SL - 0.79, 0), '#6c7076'], [put(box(0.09, 1.66, 0.17), 1.1, SL, 0), '#6c7076'], [put(box(0.09, 1.66, 0.17), -1.1, SL, 0), '#6c7076'], ...[-0.4, 0.4].map((y) => [put(box(0.5, 0.12, 0.14), 0, SL + y, -0.1), '#54585e'])]);
    const lathe = new THREE.LatheGeometry([[0.001, -0.86], [0.07, -0.87], [0.05, -0.79], [0.12, -0.7], [0.33, -0.48], [0.53, -0.16], [0.62, 0.16], [0.58, 0.44], [0.42, 0.67], [0.2, 0.79], [0.001, 0.82]].map(([a, b]) => new THREE.Vector2(a, b)), 22);
    S.ball = BCOL.map((c) => gather([[lathe.clone(), c]])); S.fuse = lathe; S.str = gather([[put(cyl(0.014, 0.014, 1, 4), 0, -0.5, 0), '#d8d4c8']]);
    // ---- five carts pushed into each other (nose along +z, 6.4 long, wheels on the floor)
    const K = [], W = '#c9ced4', basket = (z) => { const top = [0.62, 1.28, 0.85], P = (x, y, k) => [x * (0.78 + 0.22 * (y - 0.6) / 0.68), y, z + lerp(-0.85, top[2], k) * (0.9 + 0.1 * (y - 0.6) / 0.68)], r = 0.024; for (const y of [0.62, 0.84, 1.06, 1.28]) { const q = y > 1.2 ? 0.045 : r; K.push([rod(P(-0.62, y, 0), P(-0.55, y, 1), q, 4), W], [rod(P(0.62, y, 0), P(0.55, y, 1), q, 4), W], [rod(P(-0.55, y, 1), P(0.55, y, 1), q, 4), W]); } for (let i = 0; i <= 5; i++) for (const s of [-1, 1]) K.push([rod(P(s * lerp(0.62, 0.55, i / 5), 0.62, i / 5), P(s * lerp(0.62, 0.55, i / 5), 1.28, i / 5), r, 4), W]); for (let i = -2; i <= 2; i++) K.push([rod(P(i * 0.25, 0.62, 0), P(i * 0.22, 0.62, 1), r, 4), W]); K.push([put(box(1.3, 0.09, 0.09), 0, 1.36, z - 0.98), '#a5302a'], [rod([-0.5, 1.3, z - 0.95], [-0.5, 0.2, z - 0.7], 0.03, 5), W], [rod([0.5, 1.3, z - 0.95], [0.5, 0.2, z - 0.7], 0.03, 5), W], [rod([-0.5, 0.22, z - 0.72], [-0.42, 0.22, z + 0.8], 0.03, 5), W], [rod([0.5, 0.22, z - 0.72], [0.42, 0.22, z + 0.8], 0.03, 5), W]); for (const s of [-1, 1]) for (const q of [-0.7, 0.72]) K.push([put(cyl(0.12, 0.12, 0.06, 12), s * 0.45, 0.12, z + q, 0, 0, PI / 2), '#17171a']); };
    for (let i = 0; i < 5; i++) basket(-2.2 + i * 1.1); S.cart = gather(K);
    S.gift = [['#a5302a', '#e6d9b4'], ['#2f5f8f', '#e2b32c'], ['#e2d6ba', '#a5302a']].map(([a, b]) => gather([[box(1.1, 0.9, 1.1), a], [put(box(1.2, 0.22, 1.2), 0, 0.5, 0), a], [put(box(0.22, 1.14, 1.22), 0, 0.055, 0), b], [put(box(1.22, 1.14, 0.22), 0, 0.055, 0), b], [put(tor(0.2, 0.06, 6, 14), 0.2, 0.76, 0, 0, 0.4, 0.5), b], [put(tor(0.2, 0.06, 6, 14), -0.2, 0.76, 0, 0, -0.4, -0.5), b]]));
    return (GEO = S);
  }

  // ================================================================ the body: front +z, its left hand at +x
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
  function buildBody(root) {
    const M = makeMats(), S = shapes(), J = { M, root }, hang = (j, g, m, shade) => { const o = new THREE.Mesh(g, m); o.castShadow = shade !== false; o.receiveShadow = true; j.add(o); return o; };
    J.body = joint(root, 0, HIP, 0); J.body.rotation.order = 'YXZ'; J.spine = joint(J.body); J.spine.rotation.order = 'YXZ';
    hang(J.spine, S.torso, M.plush); hang(J.spine, S.trims, M.gloss, false); hang(J.spine, S.zip, M.metal, false); hang(J.spine, S.inner, M.ball, false); { const b = hang(J.spine, S.bow, M.plush); b.position.set(0, 2.93, 0.98); b.rotation.set(-0.3, 0, 0.09); b.scale.setScalar(1.15); }
    J.tail = joint(J.body, 0, 0.35, -1.3); hang(J.tail, S.tail, M.plush);
    J.arm = {}; for (const [k, s] of [['l', 1], ['r', -1]]) { const sh = joint(J.spine, s * SHX, SHY, 0.02), el = joint(sh, 0, -AU, 0); hang(sh, S.armU, M.plush); hang(el, k === 'l' ? S.foreL : S.foreR, M.plush); J.arm[k] = { sh, el, s }; }
    { const b = hang(J.arm.l.sh, S.band, M.band, false); b.position.y = -0.82; b.rotation.y = -PI / 2; b.scale.set(0.96, 1, 0.96); }
    J.leg = [1, -1].map((s) => { const hip = joint(J.body, s * HX, -0.2, 0), kn = joint(hip, 0, -L1, 0), an = joint(kn, 0, -L2, 0); hang(hip, S.thigh, M.plush); hang(kn, S.shin, M.plush); hang(an, S.foot, M.plush); return { hip, kn, an, s }; });
    // the head and all that is on it
    const H = (J.head = joint(root, 0, HIP + NECK, 0)); hang(H, S.head, M.plush); hang(H, S.face, M.gloss, false);
    J.eye = [1, -1].map((s) => { const e = joint(H, s * 0.68, 1.9, 1.3); e.rotation.y = s * 0.42; hang(e, S.eye, M.eye, false); hang(e, S.glint, M.gloss, false); return e; });
    J.lost = joint(H, -0.74, 1.72, 1.55); hang(J.lost, S.thread, M.soft, false); { const e = joint(J.lost, -0.02, -1.15, 0.05); e.rotation.set(0.5, -0.5, 0.4); hang(e, S.eye, M.eye); hang(e, S.glint, M.gloss, false); } J.lost.visible = false;
    J.brow = [1, -1].map((s) => { const b = joint(H, s * 0.66, 2.46, 1.27); b.rotation.set(-0.3, s * 0.42, s * -0.12); hang(b, S.brow, M.plush, false); return b; });
    J.ear = [1, -1].map((s) => { const a = joint(H, s * 0.68, 2.88, -0.08), b = joint(a, 0, 1.3, 0); hang(a, S.earA, M.plush); hang(b, S.earB, M.plush); return { a, b, s }; });
    { const h = joint(H, 0.12, 2.98, 0.42); h.rotation.set(0.2, 0, -0.2); h.scale.setScalar(0.92); hang(h, S.hat, M.plush); }
    // what it holds, what it lets go
    J.sign = joint(root); hang(J.sign, S.board, M.board); hang(J.sign, S.pole, M.metal);
    J.ball = []; J.str = []; J.ff = []; for (let i = 0; i < NB; i++) { const b = joint(root); J.ball.push(b); hang(b, S.ball[i], M.ball); const f = joint(b); hang(f, S.fuse, M.fuse, false).scale.setScalar(1.015); f.visible = false; J.ff.push(f); const s = joint(root); hang(s, S.str, M.soft, false); J.str.push(s); }
    J.gift = []; for (let i = 0; i < NG; i++) { const g = joint(root); hang(g, S.gift[i % 3], M.soft); g.visible = false; J.gift.push(g); }
    J.drop = []; for (let i = 0; i < ND; i++) { const g = joint(root); hang(g, i % 3 ? S.ball[i % NB] : S.fuse, i % 3 ? M.ball : M.fuse); g.visible = false; J.drop.push(g); }
    J.cart = joint(root); hang(J.cart, S.cart, M.wire); J.cart.visible = false;
    J.sig = joint(root); // (x: how its eyes burn)
    return J;
  }
  function applyVariant(J, k) { const v = VARS[(k | 0) % VARS.length], u = J.M.plush.userData.u; J.v = v; u.uFur.value.set(v.fur); u.uVest.value.set(v.vest); u.uTrim.value.set(v.trim); u.uPink.value.set(v.pink); J.M.eye.emissive.setHex(v.eye); J.M.dFur.color.set(v.fur); }

  // ---------------------------------------------------------------- the pose
  // two bones from s to t (all in the frame of the one they hang from), bent toward pole, the second one turned so that its x lies along ax:
  // sets both joints; qB: the second's turn in that frame
  const a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), mB = new THREE.Matrix4();
  const basis = (q, down, ax) => { a3.copy(down).negate(); a4.copy(ax).addScaledVector(a3, -ax.dot(a3)); if (a4.lengthSq() < 1e-5) a4.set(1, 0, 0).addScaledVector(a3, -a3.x); a4.normalize(); a5.crossVectors(a4, a3); return q.setFromRotationMatrix(mB.makeBasis(a4, a3, a5)); };
  function limb(j1, j2, t, pole, la, lb, ax1, ax2) {
    const D = a1.copy(t).sub(j1.position), d = clamp(D.length(), Math.abs(la - lb) + 0.08, la + lb - 0.02), x = (la * la + d * d - lb * lb) / (2 * d), h = Math.sqrt(Math.max(0, la * la - x * x)); D.normalize();
    const p = a2.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(), e = V().copy(D).multiplyScalar(x).addScaledVector(p, h), f = V().copy(D).multiplyScalar(d).sub(e).normalize(); e.normalize();
    basis(qA, e, ax1); j1.quaternion.copy(qA); basis(qB, f, ax2); j2.quaternion.copy(qA).invert().multiply(qB); return qB;
  }
  const REST = { crouch: 0.1, lean: 0.03, twist: 0, roll: 0, tilt: 0, sq: 0, hp: 0, hy: 0, hr: 0, brow: 0, earL: 0.1, earR: 1.5, lx: 2.3, ly: 1.5, lz: 1.3, rx: -2.35, ry: 0.55, rz: 1.0, sa: -0.3, sp: 1.42, sr: 0, k: 7, kh: 9 };
  const SAT = { crouch: 1.75, lean: 0.36, hp: 0.62, hr: 0.16, hy: 0, earL: 0.9, earR: 1.8, lx: 1.9, ly: -0.3, lz: 1.9, rx: -2.3, ry: 0.35, rz: 1.1, sa: -0.35, sp: 1.3 };
  const KEYS = Object.keys(REST).filter((k) => k !== 'k' && k !== 'kh'), HANDS = { lx: 1, ly: 1, lz: 1, rx: 1, ry: 1, rz: 1, sa: 1, sp: 1, sr: 1 };

  function sounds() {
    const S = G.FoeMoves && G.FoeMoves.S; if (!S || S.maChime) return;
    const bell = (k, t, f, g, d) => { for (const [m, q] of [[1, 1], [2.01, 0.35], [3.02, 0.14]]) k.tn({ t, f0: f * m, f1: f * m, g: g * q, d: d / m }); };
    // (the four notes before an announcement; low: the same a good way flat and slowing down)
    S.maChime = (pos, low) => G.sfx.make(pos, 2.6, 0.7, (k) => { [523.3, 659.3, 784, 1046.5].forEach((f, i) => bell(k, k.t + i * (low ? 0.42 + i * 0.06 : 0.34), f * (low ? 0.62 - i * 0.03 : 1), 0.3, 1.1)); });
    // (a few bars of the mall's tune off a worn tape)
    S.maTune = (pos, w) => G.sfx.make(pos, 1.9, 0.45, (k) => { [659, 784, 880, 784, 659, 523, 587].forEach((f, i) => { const q = f * (1 - (w || 0) * (0.05 * i)) * k.vr(1, 0.012 + 0.03 * (w || 0)); bell(k, k.t + i * 0.2 * (1 + (w || 0) * 0.3), q, 0.2, 0.4); k.tn({ t: k.t + i * 0.2, f0: q / 2, f1: q / 2, g: 0.07, d: 0.16, type: 'triangle' }); }); });
    S.maPop = (pos, big) => G.sfx.make(pos, 0.5, big ? 1 : 0.8, (k) => { k.nz({ f: [['highpass', 700]], g: 1.1, d: 0.02 }); k.nz({ t: k.t + 0.003, buf: 'pink', f: [['bandpass', big ? 420 : 900, 0.8]], g: 0.9, d: big ? 0.14 : 0.06 }); k.tn({ f0: big ? 190 : 380, f1: big ? 45 : 120, g: big ? 0.8 : 0.35, d: big ? 0.2 : 0.06 }); });
    S.maSqueak = (pos, d) => { d = d || 0.4; return G.sfx.make(pos, d, 0.55, (k) => { const n = Math.round(d * 34); for (let i = 0; i < n; i++) { const q = i / n, f = k.vr(620 + 900 * Math.sin(q * 5), 0.06); k.tn({ t: k.t + q * d, f0: f, f1: f * 1.12, g: 0.13, d: 0.035, type: 'sawtooth', lp: 3800 }); } }); };
    S.maStep = (pos, big) => G.sfx.make(pos, 0.5, big ? 1 : 0.65, (k) => { k.tn({ f0: big ? 120 : 105, f1: 38, g: big ? 1 : 0.5, d: big ? 0.26 : 0.12 }); k.nz({ buf: 'brown', f: [['lowpass', big ? 700 : 420]], g: 0.9, d: big ? 0.2 : 0.09 }); k.tn({ t: k.t + 0.02, f0: k.vr(950, 0.15), f1: 520, g: 0.06, d: 0.07 }); });
    S.maCart = (pos, d) => { d = d || 1; return G.sfx.make(pos, d, 0.9, (k) => { const n = Math.round(d * 40); for (let i = 0; i < n; i++) { const t = k.t + (i + Math.random() * 0.6) / n * d, f = k.vr(2300, 0.35); k.tn({ t, f0: f, f1: f * 0.98, g: 0.07, d: 0.05 }); if (i % 3 === 0) k.nz({ t, f: [['bandpass', k.vr(1400, 0.3), 3]], g: 0.35, d: 0.02 }); } k.nz({ buf: 'brown', f: [['bandpass', 240, 0.8]], g: 0.8, a: 0.05, d }); }); };
    S.maCrash = (pos) => G.sfx.make(pos, 0.9, 1, (k) => { k.nz({ f: [['highpass', 900]], g: 1, d: 0.05 }); k.tn({ f0: 140, f1: 50, g: 0.6, d: 0.14 }); for (let i = 0; i < 16; i++) { const t = k.t + Math.pow(Math.random(), 1.6) * 0.6, f = k.vr(1900, 0.5); k.tn({ t, f0: f, f1: f * 0.98, g: 0.09, d: k.vr(0.12, 0.5) }); } });
    S.maHiss = (pos, d) => { d = d || 1; return G.sfx.make(pos, d, 0.7, (k) => { k.nz({ f: [['bandpass', 4200, 0.8, 2000, d]], g: 0.8, a: 0.04, d }); k.nz({ buf: 'pink', f: [['bandpass', 900, 1.2]], g: 0.3, a: 0.04, d: d * 0.8 }); }); };
    S.maRip = (pos) => G.sfx.make(pos, 0.7, 0.9, (k) => { for (let i = 0; i < 26; i++) k.nz({ t: k.t + i * 0.017, f: [['bandpass', 1300 + i * 60, 2.4]], g: 0.7 * k.vr(1, 0.4), d: 0.014 }); });
  }

  // ================================================================ the guardian
  function setup() {
    const BS = G.bosses, U = G.U; if (!BS || !BS.Boss || BS.CLS[ID]) return; sounds(); if (G.Blame && G.Blame.BOSS) G.Blame.BOSS[ID] = BLAME;
    const Pl = () => G.player, FX = () => G.fx, VX = () => G.vfx;
    const sfx = (fn, ...a) => { try { if (G.sfx[fn]) G.sfx[fn](...a); } catch (e) { /* no sound */ } }, snd = (name, pos, ...a) => sfx('foeMove', name, pos, ...a);
    const T0 = V(), T1 = V(), T2 = V(), T3 = V(), T4 = V(), T5 = V(), T7 = V(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E0 = new THREE.Euler(), UP = V(0, 1, 0), XV = V(1, 0, 0), DUST = 0xa89f90;
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, easeIn = (x) => { x = clamp(x, 0, 1); return x * x; };
    const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), segDist = (px, pz, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-6, t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / l2, 0, 1); return Math.hypot(px - (a.x + dx * t), pz - (a.z + dz * t)); };
    // (where the balloons of the bunch stand over the hand, and how long the string of each is; out of the neck they stand closer)
    const OFF = [[0, 3.35, 0], [0.78, 2.85, 0.25], [-0.72, 2.75, 0.2], [0.2, 2.65, -0.8], [0.1, 2.35, 0.78], [-0.5, 2.1, -0.55]].map((q) => V(...q)), OFFN = [[0, 2.5, 0], [0.74, 1.9, 0.2], [-0.72, 1.95, 0.15], [0.1, 1.75, -0.75], [0.08, 1.65, 0.78], [-0.3, 1.2, -0.1]].map((q) => V(...q));

    class Mascot extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = [NUM.p2, NUM.p3]; this.bloodColor = 0xb8ad98;
        this.S = { radius: NUM.radius, speed: NUM.speed, stride: 3, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root)); J.height = 10.4; J.anim = (b, dt) => { b.t += dt; b._dt = dt; b.idlePose(); b.animate(dt); b.updateHits(); };
        this.real = typeof world.query === 'function'; this.variant = 0; applyVariant(J, 0);
        this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z - 8); this.yaw = 0;
        const H = [{ n: J.spine, r: 1.5, part: 'body', o: V(0, 1.15, 0.25) }, { n: J.spine, r: 1.15, part: 'body', o: V(0, 2.35, 0.1) }, { n: J.head, r: 1.5, part: 'head', o: V(0, 1.55, 0.15) }, { n: J.spine, r: 0.8, part: 'zip', o: V(0, 1.95, -0.85) }, { n: J.spine, r: 0.7, part: 'zip', o: V(0, 1.1, -0.9) }, { n: J.body, r: 1.0, part: 'body', o: V(0, 0, 0) }];
        for (const k of ['l', 'r']) H.push({ n: J.arm[k].sh, r: 0.6, part: 'limb', o: V(0, -0.7, 0) }, { n: J.arm[k].el, r: 0.52, part: 'limb', o: V(0, -0.5, 0) }, { n: J.arm[k].el, r: 0.62, part: 'limb', o: V(0, -AF - 0.55, 0.2) });
        for (const L of J.leg) H.push({ n: L.hip, r: 0.76, part: 'limb', o: V(0, -0.6, 0) }, { n: L.kn, r: 0.66, part: 'limb', o: V(0, -0.5, 0) }, { n: L.an, r: 0.6, part: 'limb', o: V(0, 0, 0.7) });
        for (const e of J.ear) H.push({ n: e.a, r: 0.45, part: 'limb', o: V(0, 0.75, 0) }, { n: e.b, r: 0.42, part: 'limb', o: V(0, 0.6, 0) });
        this.nF = H.length; for (let i = 0; i < NB; i++) H.push({ n: J.ball[i], r: 0.85, part: 'balloon', o: V() }); // (those on the wing)
        this.main = this.part({ name: def.name, hitW: H, blood: this.bloodColor, radius: NUM.radius, height: 8 }); this.main.dmgMul = (info) => this.dmgMulOf(info); this.main.struck = (info) => { if (info && info.part === 'balloon') this.shootDown(info.pos); };
        const bh = Math.round(this.maxHp * NUM.bunchHp); this.bunch = this.part({ name: '風船の束', shared: false, hp: bh, maxHp: bh, hitW: J.ball.map((n) => ({ n, r: 0.72, part: 'core', o: V() })), radius: 0.8, height: 1.6, blood: 0xd23a34 });
        this.bunch.die = () => false; this.bunch.dmgMul = () => this.bunchMul(); this.bSeen = this.bMx = bh; this.bOut = 0;
        // state
        this.state = this.real ? 'intro' : 'fight'; this.introT = 0; this.cd = 2; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1; this.rt = 1; this.minions = []; this.owned = []; this.lastK = null; this.lastAt = {}; this.graceT = 0; this.stunT = 0; this.mv = 0; this.jumpY = 0; this.air = 0; this.tuneT = 6; this.sq = 0; this.sqv = 0; this.earV = [0, 0]; this.earA = [0, 0]; this.lx = 0; this.lz = 0;
        this.T = Object.assign({}, REST); this.A = Object.assign({}, REST); if (this.real) { Object.assign(this.T, SAT); Object.assign(this.A, SAT); }
        this.look = { eye: 0 }; this.headAt = 'neck'; this.HQ = new THREE.Quaternion(); this.HP = V();
        this.feet = [0, 1].map((i) => ({ i, p: V(), from: V(), to: V(), t: 1, sw: false, lift: 0, up: 0 })); this.balls = J.ball.map((n, i) => ({ n, i, st: 0, p: V(), v: V(), s: 1, t: 0, ph: i * 1.7 }));
        this.gifts = J.gift.map((n) => ({ n, on: 0, a: V(), c: V(), t: 0, T: 1, sp: 0 })); this.drops = J.drop.map((n) => ({ n, on: 0, c: V(), y: 0, t: 0, T: 1 })); this.cart = { on: 0, p: V(), yw: 0, d: 0, L: 0 }; this.handW = { l: V(), r: V() };
        if (world.fbMallProps) { for (const g of world.fbMallProps) if (g.parent) g.parent.remove(g); world.fbMallProps = null; }
        if (!this.real) this.showPose(); else { this.placeAll(); this.animate(0); this.updateHits(); }
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant); }
      phaseText() {
        const a = this.act, k = a && a.k; if (this.state === 'stun') return '💫 風船が割れた — 総攻撃！';
        if (k === 'slide' && a.crash) return '💫 起き上がれない — 背中のファスナーに被ダメージ+100%';
        const HINT = { swipe: '⚠ 看板の足払い — 跳べ', slam: '⚠ 看板の叩きつけ — 円から出て衝撃は跳べ', leap: '⚠ のしかかり — 円から出て衝撃は跳べ', balloons: '🎈 爆発する風船 — 撃ち落とせ', gifts: '⚠ 贈り物 — 円から出ろ', carts: '⚠ カート — 線から横へ', slide: '⚠ 腹滑り — 線から横へ', rain: '🎈 風船の雨 — 円の外へ', bowl: '⚠ 頭が転がる — 線から横へ　跳ね返る' };
        if (k && HINT[k]) return HINT[k]; if (this.phase >= 3) return this.bOut > 0 ? '頭を外している（被ダメージ+15%）　|　背中のファスナーが弱点' : '頭を外している（被ダメージ+15%）　|　首の風船と背中のファスナーが弱点';
        return this.bOut > 0 ? '背中のファスナーが弱点' : '背中のファスナーが弱点　|　風船の束を割ると怯む';
      }
      common() { return (this.phase >= 3 ? NUM.mul.bare : 1) * (this.state === 'stun' ? NUM.mul.stun : 1); }
      dmgMulOf(info) { const p = info && info.part, N = NUM.mul; if (p === 'balloon') return N.balloon; return (p === 'zip' ? (this.act && this.act.k === 'slide' && this.act.crash ? N.zipOpen : N.zip) : p === 'limb' ? N.limb : 1) * this.common(); }
      bunchMul() { return (this.phase >= 3 ? NUM.mul.neck : NUM.mul.bunch) * this.common(); }
      extraDispose() { for (const q of this._ringL || []) if (q.o) { q.o.dispose(); q.o = null; } }
      // ---------------------------------------------------------------- the frame
      update(dt) {
        if (this.dead) return this.updateDeath(dt);
        this.t += dt; this._dt = dt; if (!this._placed) { this._placed = 1; this.placeAll(); } // (a group's guardian is moved aside after it is made: multiboss.js)
        const P = Pl(), frac = this.hp / this.maxHp; this.updBunch(dt);
        // (a leap or a slide cut off from outside: it is on its feet again, or nothing more would come of it)
        if (this.air && !this.act) { this.air = 0; this.jumpY = 0; for (const f of this.feet) f.lift = 0; this.placeFeet(); if (this.headAt === 'free') { this.headAt = 'arm'; this.HK = 0; } }
        if (this.state !== 'intro' && this.state !== 'shift' && !this.air) { if (this.phase === 1 && frac <= NUM.p2) this.beginShift(2); else if (this.phase === 2 && frac <= NUM.p3) this.beginShift(3); else if (this.stunQ) { this.stunQ = 0; this.goDown(); } }
        if (this.graceT > 0) this.graceT -= dt; this.mv = 0;
        // (an attack set from outside - tests/bosstest.js - is run at once, whatever it was doing)
        if (this.act && this.state !== 'fight') { this.state = 'fight'; this.look.eye = Math.max(this.look.eye, 0.4); }
        if (this.state === 'intro') this.updIntro(dt); else if (this.state === 'shift') this.updShift(dt); else if (this.state === 'stun') this.updStun(dt); else if (this.act) this.runAct(dt);
        else {
          this.idlePose(); const dh = this.playerDistH(); this.face(P.pos, dt, NUM.turn * this.speedK);
          if (dh > NUM.range) this.stepMove((P.pos.x - this.pos.x) / dh, (P.pos.z - this.pos.z) / dh, NUM.speed * this.speedK, dt); else if (dh < 3.6) this.stepMove(-(P.pos.x - this.pos.x) / (dh || 1), -(P.pos.z - this.pos.z) / (dh || 1), NUM.speed * 0.6, dt);
          this.cd -= dt * this.speedK * this.tempo; if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
          if ((this.tuneT -= dt) <= 0) { this.tuneT = U.rand(11, 17); snd('maTune', this.pos.clone().setY(5), this.phase - 1); }
        }
        // a heavy hit dents it (a burst of damage over a short time: shotgun, explosive)
        const lost = (this._hp0 ?? this.hp) - this.hp; this._hp0 = this.hp; this._jolt = Math.max(0, (this._jolt || 0) - dt * 3) + Math.max(0, lost / this.maxHp - 0.002) * 12; if (this._jolt > 0.02 && !this._jk) { this._jk = 1; this.sqv += Math.min(2.4, this._jolt * 14); this.A.lean -= Math.min(0.12, this._jolt * 0.6); } if (this._jolt <= 0.01) this._jk = 0;
        this.updGifts(dt); this.updDrops(dt); this.updCart(dt); this.animate(dt); this.updBalls(dt); this.updateHits(); this.bar();
      }
      stepMove(dx, dz, sp, dt) { const ox = this.pos.x, oz = this.pos.z; this.groundMove(dx, dz, sp, dt, NUM.radius); if (!this.floorUnder(this.pos.x, this.pos.z, 1.6)) { this.pos.x = ox; this.pos.z = oz; } this.mv = Math.hypot(this.pos.x - ox, this.pos.z - oz) / Math.max(dt, 1e-4) / NUM.speed; }
      restPose() { const T = this.T; Object.assign(T, REST); if (this.phase >= 2) { T.brow = 1; T.earL = 0.35; } if (this.phase >= 3) { T.lx = 2.75; T.ly = 0.7; T.lz = 1.35; } }
      idlePose() {
        const T = this.T, t = this.t, br = Math.sin(t * 1.7); this.restPose(); T.sq = 0.012 * br; T.crouch = 0.1 + 0.03 * br; T.ry += 0.06 * br; T.ly += 0.12 * Math.sin(t * 1.1);
        // (it cocks its head at you, and holds it there)
        const c = t % 7.3; T.hr = c > 4.6 && c < 6.6 ? 0.42 : 0.05 * Math.sin(t * 0.7); T.roll = 0.03 * Math.sin(t * 0.9); if (this.phase >= 2) T.hr += 0.08 * (h3(Math.floor(t * 9), 3, 1) > 0.86 ? 1 : 0); this.look.eye = [0.12, 1, 1.4][this.phase - 1];
      }
      // ---------------------------------------------------------------- the bunch of balloons
      updBunch(dt) {
        const l = this.bunch; if (this.bMx !== l.maxHp) { this.bMx = l.maxHp; this.bSeen = l.hp; } // (its health set anew from outside: made harder for more players after it was built)
        if (l.hp < this.bSeen) { const d = this.bSeen - Math.max(0, l.hp); this.bSeen = Math.max(0, l.hp); if (this.hp > 1) this.hp = this.toGate(Math.max(1, this.hp - d * NUM.bunchLeak)); for (const b of this.balls) if (!b.st) b.v.add(T1.set(U.rand(-3, 3), U.rand(-1, 2), U.rand(-3, 3))); }
        if (l.hp <= 0 && !(this.bOut > 0)) this.bunchBurst(); if (this.bOut > 0) { this.bOut -= dt; if (this.bOut <= 0) { l.hp = l.maxHp; this.bSeen = l.hp; } }
        l.untargetable = l.invuln = this.bOut > 0 || !this.balls.some((b) => !b.st);
      }
      bunchBurst() {
        this.bOut = NUM.refill; for (const b of this.balls) if (!b.st) { this.pop(b, 0); b.t = NUM.refill + b.i * 0.15; } const p = this.balls[0].p; for (const q of this.J.M.dBits) FX().debris(p.clone(), q, 8, 0.2, 9); snd('maPop', p.clone(), 1); sfx('shieldBreak', p.clone()); Pl().addShake(0.3);
        if (this.state === 'intro' || this.state === 'shift' || this.dead) return; if (this.air) this.stunQ = 1; else this.goDown();
      }
      goDown() { this.endAct(true); this.state = 'stun'; this.stunT = NUM.stun; this.sqv += 5; snd('maHiss', this.pos.clone().setY(4), 1.6); G.ui.toast('💫 風船が割れた！ 好機だ', 'good'); }
      // one gone: bits of it, the bang (big: what it does is done by the one who calls)
      pop(b, big) { const p = b.p.clone(); b.st = 2; b.t = 7; b.s = 0; b.n.visible = false; this.J.ff[b.i].visible = false; this.J.str[b.i].visible = false; FX().debris(p, this.J.M.dBits[b.i % 4], 7, 0.16, 6); snd('maPop', p, big); }
      shootDown(at) { let best = null, bd = 3; for (const b of this.balls) if (b.st === 1) { const d = at ? at.distanceTo(b.p) : 0; if (d < bd) { bd = d; best = b; } } if (!best) return; if (best.mk) { FX().endTelegraph(best.mk); best.mk = null; } this.pop(best, 0); }
      anchor(o) { if (this.phase >= 3 && this.headAt !== 'neck') return o.set(0, NECK - 0.35, 0).applyMatrix4(this.J.spine.matrixWorld); return o.copy(this.handW.l); }
      updBalls(dt) {
        const J = this.J, A = this.anchor(T5), neck = this.phase >= 3 && this.headAt !== 'neck', P = Pl(), w = this.world;
        for (const b of this.balls) {
          const n = b.n, str = J.str[b.i];
          if (b.st === 2) { b.t -= dt; if (b.t > 0 || this.dead) continue; b.st = 0; b.s = 0.05; b.p.copy(A); b.v.set(0, 0, 0); n.visible = str.visible = true; J.ff[b.i].visible = false; if (!b.i || Math.random() < 0.4) snd('maSqueak', A.clone(), 0.4); }
          if (b.st === 0) {
            b.s = Math.min(1, b.s + dt * 0.9); const o = (neck ? OFFN : OFF)[b.i], L = Math.max(0.5, o.length() * b.s), wv = T1.set(Math.sin(this.t * 1.3 + b.ph) * 0.25, 0, Math.cos(this.t * 1.1 + b.ph) * 0.25);
            // (each strains up on its string, and lags behind where the hand goes)
            const want = T2.copy(o).multiplyScalar(b.s); if (!neck) want.applyAxisAngle(UP, this.yaw); want.add(A).add(wv); const st = Math.min(dt, 0.033); for (let q = 0; q < Math.ceil(dt / 0.033); q++) { b.v.addScaledVector(T3.copy(want).sub(b.p), 38 * st).multiplyScalar(Math.exp(-5.5 * st)); b.p.addScaledVector(b.v, st); } T3.copy(b.p).sub(A); const l = T3.length(); if (l > L * 1.25) { b.p.copy(A).addScaledVector(T3, L * 1.25 / l); } else if (!(l > 0)) b.p.copy(A).setY(A.y + 0.2);
            T3.copy(b.p).sub(A).normalize(); Q0.setFromUnitVectors(UP, T3); this.setNode(n, b.p, Q0); n.scale.setScalar(Math.max(0.05, b.s)); this.string(str, T4.copy(b.p).addScaledVector(T3, -0.84 * b.s), A);
          } else {
            b.t += dt; const fl = w.floorBelow ? w.floorBelow(b.p.x, b.p.y + 0.4, b.p.z) : 0;
            if (b.fz > 0) {
              b.fz -= dt; const q = 1 - b.fz / NUM.balFuse; b.s = 1 + 0.45 * q + 0.06 * Math.sin(q * 60); b.v.multiplyScalar(Math.exp(-7 * dt)); b.p.addScaledVector(b.v, dt); J.ff[b.i].visible = Math.floor(q * 9) % 2 === 0 || q > 0.8;
              if (b.fz <= 0) { const c = b.p.clone(), g = V(c.x, b.fl, c.z); b.mk = null; this.pop(b, 1); FX().explosion(c, NUM.balR * 0.85, 0xff9050, { decal: false }); sfx('explosion', c, 0.8); Pl().addShake(Math.max(0.05, 0.4 - hd(P.pos, c) * 0.02)); this.area(() => { if (hd(P.pos, g) < NUM.balR && this.felt(g, NUM.balR, 3) && w.los(c, P.chestPos())) { this.hit(NUM.dmg.balloon, 'explosion', c.clone(), 'fire'); this.shove(c, 7, 4); } }); continue; }
            } else {
              const ty = Math.max(fl > -1 ? fl : 0, 0) + 1.9 + 0.25 * Math.sin(b.t * 2 + b.ph), to = T1.copy(P.pos).sub(b.p).setY(0), d = to.length() || 1, sp = b.t < 0.7 ? 0 : NUM.balV * sst(0.7, 2.2, b.t); to.multiplyScalar(sp / d); to.x += Math.cos(b.ph + b.t * 1.3) * 0.7; to.z += Math.sin(b.ph + b.t * 1.7) * 0.7;
              b.v.x = damp(b.v.x, to.x, 2.2, dt); b.v.z = damp(b.v.z, to.z, 2.2, dt); b.v.y = damp(b.v.y, clamp((ty + (b.t < 0.7 ? 3 : Math.max(0, P.pos.y - Math.max(0, fl)) * 0.6) - b.p.y) * 1.6, -4, 4), 3, dt); const sv = b.v.length();
              // (a wall in its way ends it; so does the edge of the floor)
              if (sv > 0.3 && b.t > 0.5 && w.raycast && w.raycast(b.p, T2.copy(b.v).multiplyScalar(1 / sv), sv * dt + 0.6)) { this.pop(b, 0); continue; } b.p.addScaledVector(b.v, dt);
              if (b.t > 1.0 && (d < 1.7 || b.t > NUM.balLife) && Math.abs(b.p.y - P.pos.y - 1.2) < 3.4 || b.t > NUM.balLife + 2) { const f2 = w.floorBelow ? w.floorBelow(b.p.x, b.p.y, b.p.z) : 0; if (!(f2 > -1)) { this.pop(b, 0); continue; } b.fz = NUM.balFuse; b.fl = f2; b.mk = BS.loose(this.mark(V(b.p.x, f2, b.p.z), NUM.balR, NUM.balFuse, COL.heat, 3)); b.v.multiplyScalar(0.2); snd('maSqueak', b.p.clone(), NUM.balFuse); }
            }
            E0.set(b.v.z * 0.06, 0, -b.v.x * 0.06); Q0.setFromEuler(E0); this.setNode(n, b.p, Q0); n.scale.setScalar(b.s); this.string(str, T4.copy(b.p).setY(b.p.y - 0.84 * b.s), T3.copy(b.p).add(T2.set(-b.v.x * 0.12, -2.1, -b.v.z * 0.12)));
          }
        }
      }
      string(n, a, b) { const d = T0.copy(a).sub(b), l = d.length(); Q1.setFromUnitVectors(UP, l > 1e-4 ? d.multiplyScalar(1 / l) : UP); const q = Q1.clone(); this.setNode(n, a, q); n.scale.set(1, Math.max(0.05, l), 1); }
      release(b) { b.st = 1; b.t = 0; b.fz = 0; b.mk = null; b.s = 1; b.v.set(U.rand(-2.5, 2.5), 2.5, U.rand(-2.5, 2.5)); }
      // ---------------------------------------------------------------- the states
      // it sits slumped by its board. The chime; its head comes up; it waves to you, cocks its head, and gets to its feet in one bound
      updIntro(dt) {
        const k = (this.introT += dt), T = this.T, P = Pl(); Object.assign(T, REST, SAT); T.k = 6;
        if (!this._s1 && k > 0.2) { this._s1 = 1; snd('maChime', this.pos.clone().setY(6)); } if (k > 0.9) { T.hp = -0.1; T.hr = 0; T.earL = 0.2; this.look.eye = 0.12; T.lean = 0.2; T.hy = clamp(U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw), -0.7, 0.7); }
        if (k > 1.5 && k < 2.8) { T.lx = 2.3 + 0.55 * Math.sin((k - 1.5) * 13); T.ly = 3.6; T.lz = 0.9; } if (k > 2.3) T.hr = 0.75; if (!this._s2 && k > 2.3) { this._s2 = 1; snd('maSqueak', this.pos.clone().setY(6), 0.5); }
        if (k > 2.9) { T.crouch = 2.0; T.sq = 0.16; T.hr = 0.2; } if (k > 3.2) { const f = clamp((k - 3.2) / 0.75, 0, 1); this.jumpY = Math.sin(f * PI) * 2.6; T.crouch = 0.05; T.lean = -0.05; T.sq = f < 1 ? -0.16 : 0; T.lx = 2.6; T.ly = 2.9; T.lz = 0.5; T.rx = -2.6; T.ry = 2.2; T.sp = 1.0; for (const q of this.feet) q.lift = f < 1 ? 1 : 0; this.look.eye = 0.6; T.brow = 1; }
        if (!this._s3 && k > 3.95) { this._s3 = 1; this.jumpY = 0; this.sqv += 7; for (const q of this.feet) q.lift = 0; this.placeFeet(); this.thump(1); snd('maTune', this.pos.clone().setY(6), 0.6); G.ui.banner && G.ui.banner(this.def.name, '— 館内放送が迷子を呼んでいる —', true); } if (k > 5.2) { this.state = 'fight'; this.cd = 0.8; }
      }
      beginShift(n) { this.endAct(true); this.phase = n; this.state = 'shift'; this.shiftT = 0; this.speedK = n >= 3 ? 1.22 : 1.08; this.stunQ = 0; snd('maChime', this.pos.clone().setY(6), 1); Pl().addShake(0.3); }
      updShift(dt) {
        const k = (this.shiftT += dt), T = this.T; this.restPose(); T.k = 8;
        if (this.phase === 2) {
          // it shakes its head till an eye comes out and hangs; when it looks up again it is no longer smiling at you
          T.crouch = 0.5; T.lean = 0.3; T.hp = 0.3; T.brow = 0; if (k < 1.3) { T.hy = 0.75 * Math.sin(k * 17); T.hr = 0.25 * Math.sin(k * 13); T.earL = 0.6 + 0.5 * Math.sin(k * 17); this.look.eye = h3(Math.floor(k * 20), 1, 1) > 0.5 ? 1.2 : 0; }
          if (!this._p2 && k > 1.2) { this._p2 = 1; this.eyeOut(); const p = this.partW(this.J.head, -0.7, 1.9, 1.6); snd('maPop', p, 0); snd('maRip', p); FX().debris(p, this.J.M.dFur, 8, 0.14, 4); G.ui.toast('⚠ 片目が外れた — 跳躍が続くようになる', 'warn'); }
          if (k > 1.6) { T.lean = -0.08; T.hp = -0.12; T.brow = 1; T.crouch = 0.05; T.lx = 2.6; T.ly = 3.4; T.rx = -2.7; T.ry = 2.4; this.look.eye = 1.6; if (!this._r2) { this._r2 = 1; sfx('monster', this.pos.clone().setY(7), 'roar', 0.55, 1.1); Pl().addShake(0.5); this.sqv -= 3; } }
        } else {
          // both hands to its head: a wrench, another, and it comes off. The balloons stand up out of the neck
          if (k < 1.5) { T.lx = 1.5; T.ly = NECK + 1.2; T.lz = 0.7; T.rx = -1.6; T.ry = NECK + 1.1; T.rz = 0.8; T.sp = 0.7; T.sa = -1.2; T.hy = 0.35 * Math.sin(k * 11) * sst(0.3, 0.6, k); T.hr = 0.2 * Math.sin(k * 8); T.crouch = 0.3; T.sq = -0.1 * sst(0.8, 1.4, k); T.kh = 10; if (!this._r3 && k > 0.5) { this._r3 = 1; snd('maRip', this.pos.clone().setY(6)); } }
          if (!this._p3 && k > 1.45) { this._p3 = 1; for (const b of this.balls) if (b.st === 0) { b.p.copy(this.partW(this.J.spine, 0, NECK, 0)); b.v.set(0, 6, 0); } else if (!(this.bOut > 0)) { if (b.st === 1) this.shootDown(b.p); b.t = 0; } this.headAt = 'arm'; this.HK = 1; const p = this.partW(this.J.spine, 0, NECK, 0); snd('maRip', p); snd('maHiss', p, 1.2); FX().debris(p, this.J.M.dFur, 16, 0.2, 7); FX().smoke(p, 10, 1.4, 0xd8d0c0, 2, 1.4); Pl().addShake(0.6); this.sqv += 5; G.ui.toast('⚠ 頭が外れた — 首の風船が弱点', 'warn'); }
          if (k > 1.9) { T.lean = -0.1; T.rx = -2.9; T.ry = 2.6; T.sp = 1.2; this.look.eye = 1.8; }
        }
        if (k > 2.7) { this.state = 'fight'; this.cd = 0.5; this.recover(0.5); }
      }
      eyeOut() { this.J.eye[1].visible = false; this.J.lost.visible = true; }
      updStun(dt) { const T = this.T; this.stunT -= dt; this.restPose(); T.crouch = 1.5; T.lean = 0.75; T.hp = 0.6; T.hr = 0.3 + 0.1 * Math.sin(this.t * 3); T.sq = 0.16 + 0.03 * Math.sin(this.t * 7); T.earL = 1.3; T.brow = -0.6; T.lx = 1.7; T.ly = -0.2; T.lz = 2.2; T.rx = -2.0; T.ry = -0.1; T.rz = 2.0; T.sp = 0.3; T.sa = -0.7; this.look.eye = 0.05; if (Math.random() < dt * 3) snd('maHiss', this.pos.clone().setY(3), 0.4); if (this.stunT <= 0) { this.state = 'fight'; this.recover(1.0); this.sqv -= 4; } }
      // ---------------------------------------------------------------- choosing
      choose(dh) {
        const free = !BS.bigFree || BS.bigFree(this), held = this.balls.filter((b) => b.st === 0 && b.s > 0.8).length;
        const list = BS.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || a.k === 'swipe') && !(a.k === 'balloons' && (held < 3 || this.balls.some((b) => b.st === 1))) && !(a.gap && this.t - (this.lastAt[a.k] ?? -99) < a.gap)), dh); if (!list.length) { this.cd = 0.35; return; }
        const wt = (a) => (a.w || 1) * (a.k === this.lastK ? 0.25 : 1) * (a.heavy && BS.heavyMul ? BS.heavyMul() : 1); let tot = 0; for (const a of list) tot += wt(a); let x = Math.random() * tot, pick = list[0]; for (const a of list) { x -= wt(a); if (x <= 0) { pick = a; break; } }
        this.startAct(pick); if (pick.k === 'swipe' && this.phase >= 3) this.act.combo = 2;
      }
      startAct(spec) { this.act = Object.assign({ t: 0, step: 0 }, spec); this.lastK = spec.k; this.lastAt[spec.k] = this.t; }
      atkRate() { const cap = [1.15, 1.25, 1.35, 1.45][BS.diffRank ? BS.diffRank() : 1]; return Math.min(this.speedK * this.tempo, cap); }
      endAct(quiet) {
        const a = this.act; this.act = null; if (a && quiet) BS.callOff(this); if (this.state !== 'intro') { this.jumpY = 0; this.air = 0; } if (this.feet.some((f) => f.lift)) { for (const f of this.feet) f.lift = 0; this.placeFeet(); }
        if (this.cart.on === 1) this.cart.on = 0; if (this.headAt === 'free') { this.headAt = 'arm'; this.HK = 0; } if (!quiet) this.cd = NUM.cd[Math.min(2, this.phase - 1)];
      }
      // `end` as the other guardians have it (multiboss.js calls it on a group's guardian that must wait)
      end(cd) { this.endAct(true); this.cd = cd ?? NUM.cd[Math.min(2, this.phase - 1)]; }
      runAct(dt) { const a = this.act, rate = (this.rt = this.atkRate()); G.fx.teleK = rate; let done = false; this.restPose(); this.look.eye = [0.5, 1.4, 1.7][this.phase - 1]; try { a.t += dt * rate; done = this['a_' + a.k] ? this['a_' + a.k](a, dt * rate, dt) : true; } finally { G.fx.teleK = 1; } if (done && this.act === a) this.endAct(false); }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src || 'melee', pos, elem); }
      shove(from, h, v) { const P = Pl(), d = T7.copy(P.pos).sub(from).setY(0); if (d.lengthSq() < 1e-4) d.set(0, 0, 1); P.vel.addScaledVector(d.normalize(), h); P.vel.y = Math.max(P.vel.y, v); }
      fwd(o) { return (o || T0).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      partW(j, x, y, z) { j.updateWorldMatrix(true, false); return V(x, y, z).applyMatrix4(j.matrixWorld); }
      arenaClamp(p) { const w = this.world, m = 4; p.x = clamp(p.x, m, w.W - m); p.z = clamp(p.z, m, (w.arenaD || w.D) - m); return p; }
      // whole floor under a circle (extra's last hall has holes: bossabyss.js; elsewhere the floor is everywhere), and the nearest spot of it
      floorUnder(x, z, r) { const w = this.world; if (!w.tiles || !w.floorBelow) return true; for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!(w.floorBelow(x + dx, 3, z + dz) > -1)) return false; return true; }
      solid(p, r) { if (this.floorUnder(p.x, p.z, r)) return p; for (let d = 2; d <= 30; d += 2) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (this.floorUnder(x, z, r)) { p.x = x; p.z = z; return p; } } p.x = this.pos.x; p.z = this.pos.z; return p; }
      // how far something half-breadth q goes from (x, z) that way before it meets anything between y0 and y1, the hall's wall or the end of the floor (hit: it met something)
      laneLen(x0, z0, yw, max, q, y0, y1) {
        const w = this.world, dx = Math.sin(yw), dz = Math.cos(yw), D = w.arenaD || w.D; let clear = false;
        for (let d = 0; d <= max; d += 0.25) { const x = x0 + dx * d, z = z0 + dz * d; if (x < q || z < q || x > w.W - q || z > D - q) return { L: Math.max(0.5, d - 0.25), hit: !w.tiles }; if (d > 1 && !this.floorUnder(x, z, q * 0.7)) return { L: Math.max(0.5, d - 0.75), hit: false }; const t = w.query(x - q, y0, z - q, x + q, y1, z + q).some((c) => Math.hypot(x - clamp(x, c.x0, c.x1), z - clamp(z, c.z0, c.z1)) < q - 0.05); if (!t) clear = true; else if (clear || d > 3) return { L: Math.max(0.5, d - 0.25), hit: true }; }
        return { L: max, hit: false };
      }
      line(x, z, yw, L, wid, t, col) { const o = V(x, 0.05, z); return G.fx.teleLine(o, V(x + Math.sin(yw) * L, 0.05, z + Math.cos(yw) * L), wid, t, col || COL.phys); }
      thump(big) { const c = this.pos.clone().setY(0); FX().dust(c.clone().setY(0.15), UP, DUST, big ? 26 : 10); snd('maStep', c, big); if (big) { sfx('rumble', 0.6, 0.9); FX().smoke(c.clone().setY(0.4), 12, 1.8, 0xb8b0a2, 0.6, 1.2); } Pl().addShake(Math.max(0.05, (big ? 0.7 : 0.25) - this.playerDistH() * 0.03)); }
      // a shock out over the floor from c (jump it): laid down, and felt while it runs
      shock(a, c, r) { a.sh = { c: c.clone().setY(0), r, t0: a.t, hitP: false }; VX().nova(a.sh.c, r, 0.5 / this.rt, { style: 'shock', dome: false, ground: 0xffc890, lin: true, hw: 0.9 }); }
      runShock(a, dmg, r0) { const s = a.sh; if (!s) return; const P = Pl(), rf = s.r * Math.min(1, (a.t - s.t0) / 0.5); if (a.t - s.t0 < 0.54) this.area(() => { const d = hd(P.pos, s.c); if (!s.hitP && d > r0 && d < s.r && Math.abs(d - rf) < 1.0 && this.over() < 0.6) { s.hitP = true; this.hit(dmg, 'aoe', s.c.clone(), null); this.shove(s.c, 8, 5); } }, s, 0, { hitP: false }, 0.6); }

      // ---------------------------------------------------------------- the attacks (a.t runs on the attack's own clock, this.rt times real time)
      // swipe: the board laid flat and swept round at the shins (jump it); the last form sends it back again
      a_swipe(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, n = a.n || 1, sd = n % 2 ? 1 : -1, fy = this.swingY(a, W), low = (th) => { const h = this.handW.r; T.sp = Math.asin(clamp((fy + 0.42 - h.y) / (SL + 0.3), -0.95, 0.4)); T.sa = th; T.sr = th; T.rx = Math.sin(th) * 2.3; T.rz = Math.max(-0.2, Math.cos(th) * 2.3); T.ry = 1.55 - HIP + fy * 0.8; T.twist = clamp(th * 0.42, -0.75, 0.75); };
        const th0 = -1.95 * sd, th1 = 1.65 * sd;
        if (a.t < W) {
          const e = ease(a.t / (W * 0.7)); this.face(P.pos, rdt, 2.6); if (n === 1) low(lerp(-0.6, th0, e)); else low(th0); T.crouch = 0.75 * e; T.lean = 0.2 * e; T.hy = -T.twist * 0.8; T.sq = 0.06 * e; T.kh = 11;
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, W - a.t, COL.phys, [this.yaw, 1.45]); sfx('attackWind', this.pos.clone().setY(3), false); snd('maSqueak', this.pos.clone().setY(4), 0.3); } else G.fx.teleMove(a.tc, this.pos.clone().setY(0), this.yaw);
          return false;
        }
        const s = (a.t - W) / 0.46;
        if (s <= 1) {
          low(lerp(th0, th1, ease(s))); T.crouch = 0.85; T.lean = 0.24; T.k = 16; T.kh = 40; if (!a.sw) { a.sw = 1; sfx('whoosh', 0.7, 1.0); }
          const g = this.J.sign.getWorldPosition(V()), t = this.partW(this.J.sign, 0, TIP, 0);
          this.each(a, n, { hitP: false, _sw: null }, () => { if (!a.hitP && this.swung(a, g, t, 0.95) && this.swept(a, 0.62)) { a.hitP = true; this.hit(a.dmg, 'melee', t.clone(), null); const o = T1.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize(); P.vel.addScaledVector(T2.set(o.z, 0, -o.x), 9 * sd).addScaledVector(o, 4); P.vel.y = Math.max(P.vel.y, 5); sfx('impact', t.clone(), 'metal'); } });
          if (Math.random() < 0.6) FX().dust(V(t.x, fy + 0.1, t.z), UP, DUST, 2); return false;
        }
        low(th1); T.crouch = 0.6; if (a.combo > 1 && n < a.combo) { a.n = n + 1; a.t = W * 0.35; a.tc = null; a.hitP = false; a.sw = 0; a._sw = null; return false; } return a.t > W + 0.46 + a.rec;
      }
      // slam: the board swung up over its head and brought down flat (out of the circle, then jump the shock)
      a_slam(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 0.62;
        if (a.t < W) {
          const e = ease(a.t / (W * 0.65)); if (!a.c) this.face(P.pos, rdt, 3.4); T.rx = lerp(-2.2, -0.75, e); T.ry = lerp(0.6, 4.3, e); T.rz = lerp(1, -0.35, e); T.sa = 0; T.sp = lerp(1.42, 2.35, e); T.lean = -0.22 * e; T.twist = -0.2 * e; T.crouch = 0.1; T.hp = -0.1; T.sq = -0.07 * e; T.kh = 9; T.lx = 2.6; T.ly = this.phase >= 3 ? 1.2 : 2.6;
          if (!a.s0) { a.s0 = 1; sfx('attackWind', this.pos.clone().setY(6), true); snd('maSqueak', this.pos.clone().setY(6), 0.5); }
          if (!a.c && a.t >= W - LK) { const d = clamp(this.playerDistH(), 4.4, 9), y = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z), c = this.arenaClamp(V(this.pos.x + Math.sin(y) * d, 0, this.pos.z + Math.cos(y) * d)); a.dy = this.landY(c); a.c = c; a.yw = Math.atan2(c.x - this.pos.x, c.z - this.pos.z); a.o = this.pos.clone(); a.go = Math.max(0, hd(c, this.pos) - 5.4); a.tc = G.fx.telegraph(c.clone(), a.r, W + 0.12 - a.t, COL.phys); }
          if (a.c) this.yaw += U.wrapAngle(a.yw - this.yaw) * Math.min(1, rdt * 12); return false;
        }
        const s = a.t - W, d = hd(a.c, this.pos), f = ease(s / 0.12); this.yaw = a.yw; T.kh = 34; T.k = 18; T.rx = -0.35; T.sa = 0; T.rz = clamp(d - SL + 0.15, 0.7, 2.6); T.ry = lerp(3.4, 0.75 - HIP + 0.3 + a.dy * 0.8, f); T.sp = lerp(1.2, -Math.asin(clamp((this.handW.r.y - a.dy - 0.12) / SL, -0.6, 0.6)), f); T.lean = 0.5 * f; T.crouch = 0.95 * f; T.sq = 0.1 * f; T.hp = 0.1;
        // (it steps into the blow: as far as the board does not reach)
        if (a.go > 0 && s < 0.14) { const st = Math.min(a.go, a.go * rdt * this.rt / 0.12 + 0.02), x0 = this.pos.x, z0 = this.pos.z; this.groundMove(Math.sin(a.yw), Math.cos(a.yw), 1, st, NUM.radius); if (!this.floorUnder(this.pos.x, this.pos.z, 1.4)) { this.pos.x = x0; this.pos.z = z0; } this.mv = 2; }
        if (!a.land && s >= 0.12) { a.land = 1; const c = a.c.clone().setY(a.dy); FX().dust(c.clone().setY(a.dy + 0.15), UP, DUST, 26); FX().debris(c.clone().setY(a.dy + 0.3), this.J.M.dBits[3], 8, 0.2, 7); sfx('impact', c.clone(), 'metal'); snd('maStep', c.clone(), 1); sfx('rumble', 0.6, 0.9); Pl().addShake(Math.max(0.1, 0.7 - hd(P.pos, c) * 0.03)); this.sqv += 3; this.area(() => { if (hd(P.pos, a.c) < a.r && this.felt(c, a.r, 2.4)) { this.hit(a.dmg, 'aoe', c.clone(), null); this.shove(c, 8, 5); } }); this.shock(a, a.c, a.r2); }
        this.runShock(a, NUM.dmg.slamRing, a.r); return s > 0.7 + a.rec;
      }
      // leap: down on its haunches and up, flat onto where you stood (out of the circle, then jump the shock); from the second form three in a row
      a_leap(a, dt, rdt) {
        const P = Pl(), T = this.T, n = this.phase >= 2 ? 3 : 1, i = a.i || 0, W = i ? 0.42 : a.wind; T.lx = 2.4; T.rx = -2.5; T.sp = 1.1; T.k = 11;
        if (!a.up) {
          this.face(P.pos, rdt, 4); const e = ease(a.t / W); T.crouch = 1.5 * e; T.sq = 0.24 * e; T.lean = 0.3 * e; T.ly = lerp(1.5, 0.2, e); T.ry = lerp(0.6, -0.2, e); T.hp = -0.25 * e; T.earL = 0.9 * e; if (!a.s0) { a.s0 = 1; snd('maSqueak', this.pos.clone().setY(3), 0.45); sfx('attackWind', this.pos.clone().setY(4), true); }
          if (a.t < W) return false; const to = this.solid(this.arenaClamp(P.pos.clone().setY(0)), 2.2), q = BS.leapTo ? BS.leapTo(this, to, i ? 5.5 : a.height) : to; a.c = V(q.x, 0, q.z); a.arc = q.arc || BS.arcOf(this, this.pos, a.c, a.height); a.from = this.pos.clone(); a.up = 1; a.t0 = a.t; a.T = i ? 0.95 : a.air; this.air = 1; for (const f of this.feet) f.lift = 1; a.tc = G.fx.telegraph(a.c.clone(), a.r, a.T, COL.phys); this.thump(0); sfx('whoosh', 0.9, 0.9); this.sqv -= 6; return false;
        }
        const f = (a.t - a.t0) / a.T;
        if (f < 1) { this.pos.lerpVectors(a.from, a.c, clamp(f * 1.12, 0, 1)); this.pos.y = 0; this.jumpY = a.arc * (1 - Math.pow(Math.abs(2 * f - 1), 2.2)); this.yaw += U.wrapAngle(Math.atan2(a.c.x - a.from.x, a.c.z - a.from.z) - this.yaw) * (hd(a.c, a.from) > 1 ? Math.min(1, rdt * 6) : 0); const dn = sst(0.5, 0.85, f); T.crouch = 0.5; T.sq = lerp(-0.2, 0.06, dn); T.lean = lerp(-0.12, 0.35, dn); T.lx = 3.0; T.ly = lerp(3.4, 2.2, dn); T.lz = 0.6; T.rx = -3.0; T.ry = lerp(3.0, 2.0, dn); T.sp = 1.5; T.earL = lerp(1.1, -0.4, dn); T.hp = 0.2 * dn; return false; }
        if (!a.land) {
          a.land = 1; this.pos.copy(a.c); this.jumpY = 0; this.air = 0; for (const q of this.feet) q.lift = 0; this.placeFeet(); this.sqv += 9; a.lt = a.t; const c = a.c; this.thump(1); sfx('explosion', c.clone(), 0.7); VX().quake && VX().quake(c, a.r, this.fwd(T1).clone());
          this.area(() => { if (hd(P.pos, c) < a.r && P.pos.y < 2.4) { this.hit(a.dmg, 'aoe', c.clone(), null); this.shove(c, 12, 6); } }); this.shock(a, c, a.r2);
        }
        this.runShock(a, NUM.dmg.leapRing, a.r); const l = a.t - a.lt; T.crouch = 1.3 * (1 - ease((l - 0.2) / 0.4)); T.sq = 0.3 * (1 - ease(l / 0.35)); T.lean = 0.2; T.earL = 1.2;
        if (l > 0.55 && i < n - 1 && !this.stunQ) { a.i = i + 1; a.t = 0; a.up = a.land = a.s0 = 0; a.sh = null; return false; } return l > a.rec;
      }
      // balloons: some of the bunch let go. They drift after you and go off beside you (shoot them down, or leave the circle)
      a_balloons(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, L = this.balls.filter((b) => b.st === 0); this.face(P.pos, rdt, 2.5); const e = ease(a.t / W); T.lean = -0.1 * e; T.hp = -0.2 * e; T.sq = -0.05 * e; if (this.phase >= 3) { T.lean = 0.35 * Math.sin(e * PI) - 0.1; } else { T.lx = 1.9; T.ly = lerp(1.5, 3.9, e); T.lz = 1.2; }
        if (!a.s0) { a.s0 = 1; a.m = 0; a.nn = Math.min(L.length, this.phase >= 2 ? 5 : 4); snd('maTune', this.pos.clone().setY(6), 0.4); sfx('attackWind', this.pos.clone().setY(6), false); }
        while (a.t >= W + a.m * 0.22 && a.m < a.nn && L.length) { a.m++; const b = L.pop(); this.release(b); snd('maSqueak', b.p.clone(), 0.2); sfx('whoosh', 0.3, 1.6); } if (!L.length && a.t > W) a.m = a.nn; if (a.t > W) { T.ly = 3.2; T.lx = 2.3 + 0.5 * Math.sin(a.t * 12); } return a.t > W + a.nn * 0.22 + a.rec;
      }
      // gifts: boxes tossed up one after another; each goes off as it lands (out of the circles)
      a_gifts(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, n = 3 + (this.phase >= 2 ? 1 : 0) + (this.phase >= 3 ? 1 : 0), gap = 0.42 * this.rt, FL = 1.05, s = a.t - W; a.m = a.m || 0; this.face(P.pos, rdt, 2.8); const f = s < 0 ? 0 : (s % gap) / gap, thr = s >= 0 && s < n * gap ? Math.sin(clamp(f / 0.6, 0, 1) * PI) : 0, e = ease(a.t / W);
        T.twist = -0.35 * e + 0.6 * thr; T.sq = 0.08 * e - 0.14 * thr; T.lean = 0.12 * e - 0.1 * thr; T.crouch = 0.45 * e - 0.3 * thr; T.lx = lerp(1.5, 2.1, thr); T.ly = lerp(0.5, 3.8, thr); T.lz = lerp(0.3, 2.0, thr); T.kh = 20; T.hp = -0.15 * thr; if (this.phase >= 3) { T.lx = 2.75; T.ly = 0.7; T.lz = 1.35; T.rx = lerp(-1.6, -2.1, thr); T.ry = lerp(0.4, 3.6, thr); T.rz = lerp(0.3, 2, thr); T.sp = 1.5; }
        if (!a.s0) { a.s0 = 1; snd('maRip', this.pos.clone().setY(4)); sfx('attackWind', this.pos.clone().setY(5), false); }
        while (a.m < n && s >= a.m * gap) {
          const k = a.m++, c = P.pos.clone(); if (k === 1 || k === 3) c.addScaledVector(T1.copy(P.vel).setY(0).clampLength(0, 8), 0.8); else if (k > 1) c.add(V(U.rand(-4, 4), 0, U.rand(-4, 4))); this.arenaClamp(c); c.y = 0; c.y = this.landY(c); if (this.world.tiles && !this.floorUnder(c.x, c.z, 0.2)) continue;
          const g = this.gifts.find((q) => !q.on) || this.gifts[k % NG]; g.on = 1; g.a.copy(this.handW[this.phase >= 3 ? 'r' : 'l']).add(T1.set(0, 0.8, 0)); g.c.copy(c); g.S = {}; g.t = 0; g.T = FL; g.r = a.r; g.dmg = a.dmg; g.sp = U.rand(-3, 3); g.n.visible = true; G.fx.teleK = 1; BS.loose(this.mark(c.clone(), a.r, FL, COL.phys, 2.6)); G.fx.teleK = this.rt; sfx('whoosh', 0.45, 0.9);
        }
        return s > n * gap + a.rec;
      }
      updGifts(dt) {
        const P = Pl(); for (const g of this.gifts) {
          if (!g.on) { if (g.n.visible) g.n.visible = false; continue; } g.t += dt; const f = Math.min(1, g.t / g.T), w = this.world, top = w.raycast ? w.raycast(T1.copy(g.a), UP, 6) : null, h = top ? Math.max(0.4, (top.t || 6) - 1) : 4.2; T1.lerpVectors(g.a, g.c, f); T1.y = lerp(g.a.y, g.c.y + 0.5, f) + Math.sin(f * PI) * Math.min(h, 4.2); Q0.setFromEuler(E0.set(g.sp * f * 2, g.sp * 0.7 * f, (g.sp > 0 ? 1 : -1) * 4 * f)); this.setNode(g.n, T1, Q0); g.n.scale.setScalar(Math.min(1, 0.3 + f * 6)); g.n.visible = true;
          const S = g.S || (g.S = {}), on = (m) => { this.hit(g.dmg, 'explosion', m.clone(), 'fire'); this.shove(g.c, 7, 4); };
          if (f > 0.5 && f < 1) this.downOn(S, V(T1.x, g.c.y, T1.z), 1.3, T1.y - 0.5, { up: 2.6, arc: true }, () => on(g.c.clone().setY(g.c.y + 0.6)));
          if (f >= 1) { g.on = 0; g.n.visible = false; const c = g.c.clone(), m = c.clone().setY(c.y + 0.6); FX().explosion(m, g.r * 0.8, 0xffa860, { decal: false }); for (const q of this.J.M.dBits) FX().debris(m, q, 5, 0.13, 8); sfx('explosion', m, 0.7); snd('maPop', m, 1); Pl().addShake(Math.max(0.05, 0.35 - hd(P.pos, c) * 0.015)); this.area(() => { if (!S.air && hd(P.pos, c) < g.r && this.felt(c, g.r, 2.6) && w.los(m, P.chestPos())) on(m); }, S, 0, { air: false }); }
        }
      }
      // carts: a row of them dragged round from behind it and sent down the line (step aside); from the second form a second row at once
      a_carts(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 0.8, c = this.cart, n = this.phase >= 2 ? 2 : 1; T.lean = 0.35; T.crouch = 0.6;
        if (a.t < W) {
          const e = ease(a.t / (W - LK)); if (!a.yw) this.face(P.pos, rdt, 3.5); if (!a.s0) { a.s0 = 1; c.on = 1; snd('maCart', this.pos.clone(), 0.7); sfx('attackWind', this.pos.clone().setY(3), true); }
          c.yw = this.yaw; const z = lerp(-4.6, 4.9, e) - (a.yw ? 0.9 * ease((a.t - W + LK) / LK) : 0), x = lerp(3.0, 0.4, ease((e - 0.4) / 0.6)); c.p.set(this.pos.x + Math.sin(c.yw) * z + Math.cos(c.yw) * x, 0, this.pos.z + Math.cos(c.yw) * z - Math.sin(c.yw) * x); c.s = Math.min(1, 0.2 + a.t * 4);
          T.lx = 1.9; T.ly = -0.5; T.lz = lerp(-0.6, 1.9, e); T.rx = -1.0; T.ry = lerp(0.5, -0.4, e); T.rz = 2.1; T.sp = 0.9; T.sa = -1.2; T.twist = lerp(0.5, 0, e); T.sq = a.yw ? 0.1 : 0;
          if (!a.yw && a.t >= W - LK) { const y = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z); a.yw = y || 1e-4; const q = this.laneLen(this.pos.x + Math.sin(y) * 2.6, this.pos.z + Math.cos(y) * 2.6, y, 34, 0.95, 0.35, 1.3); a.L = q.L + 2.6; a.bang = q.hit; this.line(this.pos.x + Math.sin(y) * 2, this.pos.z + Math.cos(y) * 2, y, a.L - 1.2, a.wid, W - a.t, COL.phys); }
          if (a.yw) this.yaw += U.wrapAngle(a.yw - this.yaw) * Math.min(1, rdt * 14); return false;
        }
        if (!a.go) { a.go = 1; c.on = 2; c.yw = a.yw; c.d = 4.0; c.o = this.pos.clone(); c.L = a.L; c.bang = a.bang; c.hitP = false; c.dmg = a.dmg; c.t = 0; snd('maCart', this.pos.clone(), 1.2); sfx('whoosh', 0.8, 0.8); this.sqv += 3; }
        const s = a.t - W; T.lx = 1.0; T.rx = -1.0; T.ly = T.ry = 0.3; T.lz = T.rz = 2.7; T.k = T.kh = 18; T.lean = 0.6; T.sp = 1.2; if (s > 0.75 && (a.n || 1) < n && c.on !== 2) { a.n = 2; a.t = 0; a.go = a.s0 = 0; a.yw = 0; return false; } return s > a.rec && ((a.n || 1) >= n || s > 4);
      }
      updCart(dt) {
        const c = this.cart, n = this.J.cart, P = Pl(); if (!c.on) { if (n.visible) n.visible = false; return; } n.visible = true; const dx = Math.sin(c.yw), dz = Math.cos(c.yw); Q0.setFromAxisAngle(UP, c.yw);
        if (c.on === 1) { n.scale.setScalar(c.s || 1); this.setNode(n, c.p, Q0); return; } n.scale.setScalar(1);
        if (c.on === 2) {
          c.d += 21 * dt; const nose = Math.min(c.L, c.d + 3.1), m = nose - 3.1; c.p.set(c.o.x + dx * m, 0, c.o.z + dz * m); this.setNode(n, c.p, Q0); const A = V(c.o.x + dx * Math.max(1.8, m - 3.2), 0, c.o.z + dz * Math.max(1.8, m - 3.2)), B = V(c.o.x + dx * nose, 0, c.o.z + dz * nose);
          this.each(c, 0, { hitP: false }, () => { if (!c.hitP && segDist(P.pos.x, P.pos.z, A, B) < 1.15 && P.pos.y < 1.3 && P.pos.y > -0.9) { c.hitP = true; this.hit(c.dmg, 'melee', B.clone().setY(1), null); P.vel.addScaledVector(T1.set(dx, 0, dz), 12); P.vel.y = Math.max(P.vel.y, 6); sfx('impact', P.pos.clone(), 'metal'); } });
          if (Math.random() < dt * 14) FX().sparks(c.p.clone().setY(0.1), null, 3, 0xffd8a0, 5);
          if (nose >= c.L - 0.01) { c.on = 3; c.t = 0; c.y0 = U.rand(-0.35, 0.35); if (c.bang) { FX().sparks(B.clone().setY(1), null, 18, 0xffd8a0, 8); FX().debris(B.clone().setY(1), this.J.M.dMetal, 12, 0.18, 8); snd('maCrash', B.clone()); Pl().addShake(Math.max(0.1, 0.5 - hd(P.pos, B) * 0.02)); } }
          return;
        }
        // (stopped: it rocks up on its nose, falls back aslant and is gone in its own dust)
        c.t += dt; const r = c.bang ? Math.sin(clamp(c.t / 0.45, 0, 1) * PI) * 0.35 : 0; Q1.setFromEuler(E0.set(r, c.yw + c.y0 * ease(c.t / 0.4), c.y0 * 0.2 * ease(c.t / 0.4), 'YXZ')); this.setNode(n, T1.copy(c.p).setY(r * 1.6), Q1); if (c.t > 1.0) { c.on = 0; n.visible = false; FX().smoke(c.p.clone().setY(0.7), 16, 1.9, 0xb0aca4, 0.8, 1.1); FX().debris(c.p.clone().setY(0.7), this.J.M.dMetal, 14, 0.2, 5); snd('maCrash', c.p.clone()); }
      }
      // slide: flat on its belly down the line (step aside). Against a wall it lies there a while, its back to you
      a_slide(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 0.85, prone = (q) => { T.tilt = 1.42 * q; T.crouch = lerp(0.1, HIP - 1.35, q); T.lean = -0.1 * q; T.hp = -0.95 * q; T.lx = lerp(2, 1.5, q); T.ly = lerp(1.5, 4.5, q); T.lz = lerp(1.2, 0.2, q); T.rx = lerp(-2, -1.7, q); T.ry = lerp(0.6, 4.2, q); T.rz = 0.3; T.sp = lerp(1.4, -1.35, q); T.sa = -0.3; T.earL = 1.5 * q; for (const f of this.feet) f.lift = q > 0.3 ? 2 : 0; };
        if (a.t < W) {
          const e = ease(a.t / (W * 0.6)); if (!a.yw) this.face(P.pos, rdt, 4); T.crouch = 0.9 * e; T.lean = -0.28 * e; T.sq = 0.16 * e; T.lx = 2.9; T.ly = 2.9; T.lz = -0.6; T.rx = -2.9; T.ry = 2.6; T.rz = -0.6; T.twist = 0.1 * Math.sin(a.t * 24); T.sp = 1.9; if (!a.s0) { a.s0 = 1; sfx('attackWind', this.pos.clone().setY(4), true); snd('maSqueak', this.pos.clone().setY(4), 0.6); }
          if (!a.yw && a.t >= W - LK) { a.yw = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) || 1e-4; const q = this.laneLen(this.pos.x, this.pos.z, a.yw, 30, NUM.radius * 0.85, 0.8, 5); a.L = q.L; a.bang = q.hit; a.o = this.pos.clone(); this.line(this.pos.x, this.pos.z, a.yw, a.L + 2.2, a.wid, W - a.t, COL.phys); } if (a.yw) this.yaw += U.wrapAngle(a.yw - this.yaw) * Math.min(1, rdt * 12); return false;
        }
        if (!a.end) {
          this.air = 1; const s = a.t - W, dx = Math.sin(a.yw), dz = Math.cos(a.yw); prone(ease(s / 0.16)); T.k = 20; T.kh = 24; this.yaw = a.yw; this.jumpY = 0.7 * Math.sin(clamp(s / 0.26, 0, 1) * PI); const st = Math.min(25 * rdt, a.L - (a.d || 0)), x0 = this.pos.x, z0 = this.pos.z, hit = this.groundMove(dx, dz, 1, st, NUM.radius * 0.85); a.d = (a.d || 0) + st; T.roll = 0.09 * Math.sin(s * 26);
          if (!a.s1) { a.s1 = 1; snd('maHiss', this.pos.clone().setY(1), 1); sfx('whoosh', 1, 0.7); } if (Math.random() < dt * 26) FX().dust(V(this.pos.x + U.rand(-1.5, 1.5), 0.2, this.pos.z + U.rand(-1.5, 1.5)), UP, DUST, 4);
          this.each(a, 0, { hitP: false }, () => { const f = (P.pos.x - this.pos.x) * dx + (P.pos.z - this.pos.z) * dz, w = Math.abs((P.pos.x - this.pos.x) * dz - (P.pos.z - this.pos.z) * dx); if (!a.hitP && f > -2.4 && f < 4.4 && w < 2.15 && P.pos.y < 2.8 && P.pos.y > -0.9) { a.hitP = true; this.hit(a.dmg, 'melee', this.pos.clone().setY(1.5), null); const sd = (P.pos.x - this.pos.x) * dz - (P.pos.z - this.pos.z) * dx >= 0 ? 1 : -1; P.vel.addScaledVector(T5.set(dz, 0, -dx), 13 * sd); P.vel.y = Math.max(P.vel.y, 6); } });
          const stuck = hit && (Math.hypot(this.pos.x - x0, this.pos.z - z0) < st * 0.35 || Math.abs((this.pos.x - a.o.x) * dz - (this.pos.z - a.o.z) * dx) > 0.4);
          if (stuck || a.d >= a.L - 0.01) { a.end = 1; a.et = 0; this.jumpY = 0; this.air = 0; a.crash = stuck || a.bang; if (a.crash) { const c = this.pos.clone().addScaledVector(T1.set(dx, 0, dz), 3).setY(1.4); FX().dust(c, UP, DUST, 30); FX().debris(c, this.J.M.dFur, 14, 0.2, 7); this.thump(1); sfx('impact', c.clone(), 'stone'); this.sqv += 6; Pl().addShake(0.6); } }
          return false;
        }
        a.et += rdt; const up = a.crash ? 1.7 : 0.35, q = 1 - ease((a.et - up) / 0.4); prone(q); T.k = 9; if (a.crash && q > 0.9) { T.lx = 2.3 + 0.3 * Math.sin(a.et * 14); T.rx = -2.3 + 0.3 * Math.sin(a.et * 12); T.ly = 3.4; T.ry = 3.2; T.hr = 0.2 * Math.sin(a.et * 9); } if (q < 0.3 && !a.pf) { a.pf = 1; a.crash = false; for (const f of this.feet) f.lift = 0; this.placeFeet(); } return a.et > up + 0.55;
      }
      // rain: the chime, and balloons let down out of the ceiling onto the circles all round (between them, and keep going)
      a_rain(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, n = this.phase >= 3 ? 14 : 11, gap = 0.26; a.m = a.m || 0; this.face(P.pos, rdt, 1.5); const q = Math.sin(a.t * 7); T.roll = 0.16 * q; T.lx = 2.5; T.ly = 3.4 + 0.5 * q; T.lz = 0.6; T.rx = -2.5; T.ry = 2.8 - 0.5 * q; T.rz = 0.6; T.sp = 1.4 + 0.2 * q; T.hr = -0.25 * q; T.crouch = 0.25 + 0.2 * Math.abs(q); T.sq = 0.05 * Math.abs(q); if (this.phase >= 3) { T.lx = 2.75; T.ly = 1.6; T.lz = 1.3; }
        if (!a.s0) { a.s0 = 1; snd('maChime', P.pos.clone().setY(P.pos.y + 6), 1); G.ui.toastSmall('📢 迷子のお知らせ'); }
        while (a.m < n && a.t >= W + a.m * gap) {
          const k = a.m++, c = P.pos.clone(); if (k % 3 === 0) c.addScaledVector(T1.copy(P.vel).setY(0).clampLength(0, 8), k % 2 ? 0.9 : 0.2); else { const an = k * 2.399, R = U.rand(3.6, 9); c.x += Math.cos(an) * R; c.z += Math.sin(an) * R; } this.arenaClamp(c); c.y = 0; c.y = this.landY(c); if (this.world.tiles && !this.floorUnder(c.x, c.z, 0.2)) continue; if (this.drops.some((o) => o.on && hd(o.c, c) < 2.2)) continue;
          const o = this.drops.find((z) => !z.on); if (!o) continue; const up = this.world.raycast ? this.world.raycast(V(c.x, c.y + 1.5, c.z), UP, 14) : null; o.on = 1; o.c.copy(c); o.S = {}; o.y = (up ? clamp((up.t || 14) + 0.3, 2.5, 13) : 13); o.t = 0; o.T = 1.25; o.r = a.r; o.dmg = a.dmg; G.fx.teleK = 1; BS.loose(this.mark(c.clone(), a.r, o.T, COL.heat, 2.6)); G.fx.teleK = this.rt;
        }
        return a.t > W + n * gap + a.rec;
      }
      updDrops(dt) {
        const P = Pl(); for (const o of this.drops) {
          if (!o.on) { if (o.n.visible && !this.dead) o.n.visible = false; continue; } o.t += dt; const f = Math.min(1, o.t / o.T); T1.copy(o.c); T1.y += 1.0 + o.y * (1 - easeIn(f)); T1.x += 0.3 * Math.sin(o.t * 5) * (1 - f); Q0.setFromEuler(E0.set(0.15 * Math.sin(o.t * 6), o.t, 0.12)); this.setNode(o.n, T1, Q0); o.n.scale.setScalar(1.25 * Math.min(1, 0.2 + f * 5)); o.n.visible = true;
          const S = o.S || (o.S = {}), on = (m) => { this.hit(o.dmg, 'explosion', m.clone(), 'fire'); this.shove(o.c, 6, 4); };
          if (f < 1) this.downOn(S, o.c, 1.6, T1.y - 1.2, { up: 2.6, top: o.y + 1 }, () => on(o.c.clone().setY(o.c.y + 0.8)));
          if (f >= 1) { o.on = 0; o.n.visible = false; const c = o.c.clone(), m = c.clone().setY(c.y + 0.8); FX().explosion(m, o.r * 0.8, 0xff9050, { decal: false }); FX().debris(m, this.J.M.dBits[0], 6, 0.14, 7); snd('maPop', m, 1); sfx('explosion', m, 0.5); Pl().addShake(Math.max(0.03, 0.25 - hd(P.pos, c) * 0.015)); this.area(() => { if (!S.air && hd(P.pos, c) < o.r && this.felt(c, o.r, 2.6)) on(m); }, S, 0, { air: false }); }
        }
      }
      // bowl: its own head sent down the line; it comes to a stop at the end of it, looks at you, and rolls back at where you are now
      a_bowl(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 0.8, R = 1.5; T.crouch = 0.7; T.lean = 0.3; const aim = (x, z, yw, max) => { const q = this.laneLen(x, z, yw, max, R * 0.8, 0.5, 2.6); this.line(x, z, yw, q.L + 0.8, a.wid, a.lead, COL.phys); return q.L; };
        if (a.t < W) {
          const e = ease(a.t / (W * 0.7)); if (!a.yw) this.face(P.pos, rdt, 4); T.lx = lerp(2.75, 2.2, e); T.ly = lerp(0.7, 0.2, e); T.lz = lerp(1.35, -1.9, e); T.twist = 0.55 * e; T.crouch = 0.9 * e; if (!a.s0) { a.s0 = 1; sfx('attackWind', this.pos.clone().setY(4), true); snd('maSqueak', this.pos.clone().setY(4), 0.5); }
          if (!a.yw && a.t >= W - LK) { a.yw = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) || 1e-4; a.lead = W + 0.14 - a.t; a.x = this.pos.x + Math.sin(a.yw) * 2.4; a.z = this.pos.z + Math.cos(a.yw) * 2.4; a.L = aim(a.x, a.z, a.yw, 30); } if (a.yw) this.yaw += U.wrapAngle(a.yw - this.yaw) * Math.min(1, rdt * 12); return false;
        }
        const s = a.t - W; if (s < 0.9) { T.kh = 26; T.k = 16; T.lx = 1.2; T.ly = -0.9; T.lz = 2.4; T.twist = -0.5; T.lean = 0.65; T.crouch = 1.1; } else { T.lx = 2.75; T.ly = 0.3; T.lz = 1.5; if (!a.back) this.face(P.pos, rdt, 1.5); } if (s < 0.14) return false;
        if (!a.go) { a.go = 1; a.d = 0; this.headAt = 'free'; snd('maStep', V(a.x, 0, a.z), 1); sfx('whoosh', 0.8, 0.7); }
        const H = this.HP;
        if (a.wait > 0) { a.wait -= dt; a.spin = (a.spin || 0); H.set(a.x, R, a.z); const y = Math.atan2(P.pos.x - a.x, P.pos.z - a.z); if (a.wait > 0.75) a.hy = y; Q1.setFromAxisAngle(UP, a.hy); this.HQ.slerp(Q1, Math.min(1, rdt * 9)); if (!a.bk && a.wait <= 0.75) { a.bk = 1; a.yw = a.hy; a.lead = 0.75; a.L = aim(a.x, a.z, a.yw, 34); snd('maTune', H.clone(), 1); } if (a.wait <= 0) { a.d = 0; a.hitP = false; a.back = 1; sfx('whoosh', 0.7, 0.8); } return false; }
        const dx = Math.sin(a.yw), dz = Math.cos(a.yw), st = Math.min(19 * rdt, a.L - a.d); a.d += st; a.x += dx * st; a.z += dz * st; H.set(a.x, R + 0.12 * Math.abs(Math.sin(a.d * 1.1)), a.z); Q1.setFromAxisAngle(T1.set(dz, 0, -dx), st / R); this.HQ.premultiply(Q1); if (Math.random() < dt * 12) FX().dust(V(a.x, 0.15, a.z), UP, DUST, 3); if ((a.fs = (a.fs || 0) - rdt) <= 0) { a.fs = 0.17; snd('maStep', H.clone().setY(0)); }
        this.each(a, a.back ? 2 : 1, { hitP: false }, () => { if (!a.hitP && Math.hypot(P.pos.x - a.x, P.pos.z - a.z) < R + 0.25 && P.pos.y < 2.7 && P.pos.y > -0.9) { a.hitP = true; this.hit(a.dmg, 'melee', H.clone(), null); P.vel.addScaledVector(T5.set(dx, 0, dz), 10); P.vel.y = Math.max(P.vel.y, 6); } });
        if (a.d >= a.L - 0.01) { this.sqH = 0.3; snd('maStep', H.clone().setY(0), 1); FX().dust(H.clone().setY(0.4), UP, DUST, 16); Pl().addShake(0.15); if (!a.back) { a.wait = 1.35; a.hy = Math.atan2(P.pos.x - a.x, P.pos.z - a.z); return false; } this.headAt = 'arm'; this.HK = 0; return true; } return false;
      }

      // ---------------------------------------------------------------- the body in motion
      setNode(n, p, q) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dx = p.x - this.pos.x, dz = p.z - this.pos.z; n.position.set(dx * c - dz * s, p.y, dx * s + dz * c); if (q) { Q2.setFromAxisAngle(UP, -this.yaw); n.quaternion.copy(Q2.multiply(q)); } }
      placeAll() { this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true); this.placeFeet(); const s = Math.sin(this.yaw), c = Math.cos(this.yaw); for (const b of this.balls) if (!b.st) { const o = OFF[b.i]; b.p.set(this.pos.x + (2.3 + o.x) * c + 1.3 * s, 3 + o.y, this.pos.z - (2.3 + o.x) * s + 1.3 * c + o.z); b.v.set(0, 0, 0); } }
      footRest(f, o) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), x = (f.i ? -1 : 1) * (HX + 0.1), z = 0.05; return o.set(this.pos.x + x * c + z * s, 0, this.pos.z - x * s + z * c); }
      placeFeet() { for (const f of this.feet) { this.footRest(f, f.p); f.sw = false; f.t = 1; f.up = 0; } }
      stepFeet(dt) {
        const sp = Math.max(0.8, this.speedK) * (this.mv > 1.4 ? 2 : 1); for (const f of this.feet) {
          const o = this.feet[1 - f.i], want = this.footRest(f, T0);
          if (f.sw) { f.t += dt * 3.1 * sp; const e = ease(f.t); f.p.lerpVectors(f.from, f.to, e); f.up = Math.sin(Math.min(1, f.t) * PI) * 0.5; if (f.t >= 1) { f.sw = false; f.up = 0; f.p.copy(f.to); const d = hd(Pl().pos, f.p); FX().dust(f.p.clone().setY(0.1), UP, DUST, 3); if (d < 34) snd('maStep', f.p.clone()); Pl().addShake(Math.max(0, 0.16 - d * 0.008)); this.sqv += 0.9; } }
          else if (!o.sw) { const d = hd(f.p, want); if (d > (this.mv > 0.05 ? 0.55 : 0.3)) { f.sw = true; f.t = 0; f.from.copy(f.p); f.to.copy(want); if (this.mv > 0.05) { const g = T1.copy(want).sub(f.p).setY(0); if (g.lengthSq() > 1e-4) f.to.addScaledVector(g.normalize(), 0.5); } } }
        }
      }
      animate(dt) {
        const T = this.T, A = this.A, J = this.J, P = Pl();
        // (it looks at you, but where it is told to look)
        if (this.real && this.state !== 'intro' && !this.dead && !T.hy && this.state !== 'stun') T.hy = clamp(U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw), -0.8, 0.8);
        for (const k of KEYS) A[k] = damp(A[k], T[k], HANDS[k] ? T.kh : T.k, dt);
        // the stuffing: it gives and springs back
        for (let q = Math.max(1, Math.ceil(dt / 0.02)), h = dt / q, i = 0; i < q; i++) { this.sqv += ((A.sq - this.sq) * 210 - this.sqv * 13) * h; this.sq += this.sqv * h; } this.sq = clamp(this.sq, -0.35, 0.85); const q = this.sq;
        this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.yaw; const w = this.feet[0].sw ? 1 : this.feet[1].sw ? -1 : 0; this.wd = damp(this.wd || 0, w, 9, dt);
        J.body.position.set(0.12 * -this.wd, HIP - A.crouch - q * 1.2 + this.jumpY + (this.fall || 0), 0); J.body.rotation.set(A.tilt + A.lean * 0.25, 0, A.roll - 0.07 * this.wd); J.body.scale.set(1 + q * 0.42, 1 - q, 1 + q * 0.42); J.spine.rotation.set(A.lean * 0.75, A.twist, 0); J.tail.rotation.set(0.1 * Math.sin(this.t * 9) * (this.phase > 1 ? 1 : 0.3), 0.2 * Math.sin(this.t * 6), 0);
        this.root.updateMatrixWorld(true); if (!this.dead && this.state !== 'intro' && !this.feet[0].lift) this.stepFeet(dt);
        const bq = Q0.copy(J.body.quaternion), sq = J.spine.quaternion;
        // the legs, reaching for the feet (off the floor they hang from it)
        for (const f of this.feet) { const L = J.leg[f.i], t = T1; if (f.lift) t.set(L.s * HX * 1.05, f.lift === 2 ? -1.95 : -1.55, f.lift === 2 ? -0.35 : 0.35); else J.body.worldToLocal(t.copy(f.p).setY(f.up + ANK * (1 - Math.max(0, q) * 0.5))); const qk = limb(L.hip, L.kn, t, T2.set(L.s * 0.35, 0, 1), L1, L2, XV, XV); Q1.setFromEuler(E0.set(f.lift ? (f.lift === 2 ? 0.9 : 0.45) : 0.35 * f.up, L.s * 0.16, 0)); if (!f.lift) Q1.premultiply(Q2.copy(bq).invert()); L.an.quaternion.copy(qk).invert().multiply(Q1); }
        // the arms: hands to their places, the right fist closed round the pole
        const dir = T3.set(Math.sin(A.sa) * Math.cos(A.sp), Math.sin(A.sp), Math.cos(A.sa) * Math.cos(A.sp)); Q1.copy(sq).invert(); const ds = T4.copy(dir).applyQuaternion(Q1);
        for (const k of ['l', 'r']) { const R = J.arm[k], t = T1.set(A[k + 'x'], A[k + 'y'], A[k + 'z']).applyQuaternion(Q1); limb(R.sh, R.el, t, T2.set(R.s * 0.9, -0.55, -0.55), AU, AF + 0.5, XV, k === 'r' ? ds : T5.set(1, 0, 0.3)); }
        this.root.updateMatrixWorld(true); for (const k of ['l', 'r']) this.handW[k].set(GRIP[0], GRIP[1], GRIP[2]).applyMatrix4(J.arm[k].el.matrixWorld);
        Q1.setFromUnitVectors(UP, dir.normalize()); Q2.setFromAxisAngle(UP, A.sr); J.sign.position.copy(this.root.worldToLocal(T1.copy(this.handW.r))); J.sign.quaternion.copy(bq).multiply(Q1).multiply(Q2);
        this.placeHead(dt, bq, sq); this.ears(dt); J.sig.position.x = this.look.eye;
        for (const b of J.brow) { const s = b.position.x > 0 ? 1 : -1; b.rotation.z = s * lerp(-0.12, 0.42, clamp(A.brow, -1, 1)); b.position.y = 2.46 - 0.1 * clamp(A.brow, 0, 1); }
      }
      placeHead(dt, bq, sq) {
        const J = this.J, A = this.A, H = J.head; this.sqH = damp(this.sqH || 0, 0, 8, dt); Q1.setFromEuler(E0.set(A.hp, A.hy - A.twist * 0.6, A.hr, 'YXZ'));
        if (this.headAt === 'neck') { J.spine.localToWorld(T1.set(0, NECK, 0.05)); H.position.copy(this.root.worldToLocal(T1)); H.quaternion.copy(bq).multiply(sq).multiply(Q1); const s = clamp(this.sq * 0.5, -0.12, 0.4); H.scale.set(1 + s * 0.4, 1 - s, 1 + s * 0.4); }
        else if (this.headAt === 'arm') {
          // (on the flat of its left hand, a little on one side; HK: how far it has got there)
          this.HK = Math.min(1, (this.HK ?? 1) + dt * 2.2); const t = this.root.worldToLocal(T1.copy(this.handW.l)); t.y += 0.25; Q2.setFromEuler(E0.set(A.hp * 0.7 + 0.04, A.hy * 0.8 + 0.1, A.hr * 0.6 - 0.1, 'YXZ')).premultiply(bq); if (this.HK < 1 && this.HK > 0) { const e = ease(this.HK); H.position.lerp(t, e); H.quaternion.slerp(Q2, e); } else if (this.HK >= 1) { H.position.copy(t); H.quaternion.copy(Q2); } H.scale.set(1, 1, 1);
        } else { T1.set(0, -1.55, 0).applyQuaternion(this.HQ).add(this.HP); this.setNode(H, T1, this.HQ); const s = this.sqH; H.scale.set(1 + s * 0.3, 1 - s, 1 + s * 0.3); }
        if (this.headAt !== 'free') { Q2.setFromAxisAngle(UP, this.yaw).multiply(H.quaternion); this.HQ.copy(Q2); }
      }
      // the ears lag behind the head: thrown back as it runs, up as it falls (the right one is broken at its middle and flops)
      ears(dt) {
        const J = this.J, A = this.A, hp = J.head.getWorldPosition(T1), v = this._hv || (this._hv = V()); if (dt > 0) { v.copy(hp).sub(this._hp || hp).multiplyScalar(1 / dt); (this._hp || (this._hp = V())).copy(hp); } const f = clamp((v.x * Math.sin(this.yaw) + v.z * Math.cos(this.yaw)) * -0.05 + v.y * -0.05, -1, 1);
        J.ear.forEach((e, i) => { for (let q = Math.max(1, Math.ceil(dt / 0.025)), h = dt / q, k = 0; k < q; k++) { this.earV[i] += ((f - this.earA[i]) * 90 - this.earV[i] * 7) * h; this.earA[i] += this.earV[i] * h; } const s = clamp(this.earA[i], -1.2, 1.2), b = i ? A.earR : A.earL; e.a.rotation.set(-0.12 + s * 0.6 + (i ? 0.1 : A.earL * 0.3), 0, e.s * -0.17); e.b.rotation.set(i ? 1.0 + b * 0.55 + s * 0.7 : b * 0.7 + s * 0.9, 0, i ? 0.35 : -0.06); });
      }
      updateHits() {
        this.readLooks(); super.updateHits(); if (!this.main) return; const F = this.main.hitW, B = this.bunch.hitW;
        for (let i = 0; i < NB; i++) { const v = this.J.ball[i].visible, fly = v && !!this.flying(i); if (!fly) F[this.nF + i].w.set(0, -60, 0); if (!v || fly) B[i].w.set(0, -60, 0); }
      }
      // (a guest's page has only the joints to go by: one on the wing trails its string, one of the bunch has it drawn to the hand)
      flying(i) { if (!this._kPose || this.dead) return this.balls[i].st === 1; const s = this.J.str[i], e = T0.set(0, -1, 0).applyMatrix4(s.matrixWorld), a = this.phase >= 3 ? T1.set(0, NECK - 0.35, 0).applyMatrix4(this.J.spine.matrixWorld) : T1.set(GRIP[0], GRIP[1], GRIP[2]).applyMatrix4(this.J.arm.l.el.matrixWorld); return e.distanceTo(a) > 1.1; }
      readLooks() {
        // one of a group wears the look of its place in it (here and on a guest's page alike: BS.place gives both the place), unless told otherwise
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && BS.list && BS.list.filter(Boolean).length > 1) { this._vI = this.mbI; this.variant = this.mbI % VARS.length; applyVariant(this.J, this.variant); }
        const M = this.J.M, e = this.J.sig.position.x, t = performance.now() / 1000; M.eye.emissiveIntensity = Math.max(0, e) * 1.5 * (0.9 + 0.1 * Math.sin(t * 31)); M.fuse.emissiveIntensity = 0.7 + 0.5 * Math.sin(t * 17);
      }
      // ---------------------------------------------------------------- the fall
      // the pose taken back from the joints as they stand (a guest's copy is posed by the host's snapshots and falls on its own from here)
      adoptPose() {
        const J = this.J, A = this.A; this.root.updateMatrixWorld(true); this.pos.set(this.root.position.x, 0, this.root.position.z); this.yaw = this.root.rotation.y; this._placed = 1; const bi = Q0.copy(J.body.quaternion).invert();
        this.sq = 1 - J.body.scale.y; this.sqv = 0; A.sq = this.sq; A.tilt = 0; A.lean = J.spine.rotation.x / 0.75; A.twist = J.spine.rotation.y; A.roll = J.body.rotation.z; A.tilt = J.body.rotation.x - A.lean * 0.25; A.crouch = HIP - J.body.position.y - this.sq * 1.2;
        for (const k of ['l', 'r']) { const p = J.body.worldToLocal(this.partW(J.arm[k].el, 0, -AF - 0.5, 0)); A[k + 'x'] = p.x; A[k + 'y'] = p.y; A[k + 'z'] = p.z; } const d = T1.set(0, 1, 0).applyQuaternion(J.sign.quaternion).applyQuaternion(bi); A.sp = Math.asin(clamp(d.y, -1, 1)); A.sa = Math.atan2(d.x, d.z);
        for (const f of this.feet) { J.leg[f.i].an.getWorldPosition(f.p); f.p.y = 0; f.sw = false; f.up = 0; f.lift = 0; } for (const b of this.balls) { b.n.getWorldPosition(b.p); if (this._kPose) { b.st = !b.n.visible ? 2 : this.flying(b.i) ? 1 : 0; b.s = b.n.scale.x; } b.v.set(0, 0, 0); }
        if (this._kPose) { this.phase = Math.max(this.phase || 1, 1); this.headAt = this.phase >= 3 ? 'arm' : 'neck'; this.HK = 0; this.look.eye = J.sig.position.x; }
      }
      kill() {
        super.kill(); this.adoptPose(); this.endAct(true); this.state = 'dead'; this.jumpY = 0; for (const n of [...this.J.gift, ...this.J.drop, this.J.cart]) n.visible = false; for (const g of this.gifts) g.on = 0; for (const o of this.drops) o.on = 0; this.cart.on = 0;
        for (const b of this.balls) if (b.st === 1) this.pop(b, 0); snd('maTune', this.pos.clone().setY(5), 1.6);
      }
      // it stands, puts up a hand to wave; the zip gives, and what was in it goes up to the ceiling. The suit comes down empty on the floor, and the last of them goes off
      updateDeath(dt) {
        if (this.hu) return this.quietDeath(dt);
        this.deathT += dt; this.t += dt; const k = this.deathT, T = this.T, J = this.J, P = Pl(); this.restPose(); T.k = 5; T.kh = 7; T.hy = 0.001; this.mv = 0; this.look.eye = Math.max(0, (this.look.eye || 0) - dt * 0.8) * (h3(Math.floor(k * 14), 2, 2) > 0.35 ? 1 : 0.2);
        if (k < 1.5) { T.rx = -2.6 + 0.5 * Math.sin(k * 12) * sst(0.4, 0.8, k); T.ry = 3.5; T.rz = 0.8; T.sp = 1.2; T.hr = 0.5 * ease(k); T.brow = -1; }
        else {
          const e = ease((k - 1.5) / 2.3); T.sq = 0.74 * e; T.crouch = 0.6 * e; T.lean = 0.5 * e; T.hp = 0.7 * e; T.hr = 0.5 + 0.3 * e; T.earL = 1.6 * e; T.ly = lerp(1.5, 0.2, e); T.ry = lerp(1, -0.1, e); T.lx = 2.8; T.rx = -2.8; T.sp = lerp(1.2, 0.02, e); T.sa = -0.8; T.roll = 0.09 * Math.sin(k * 11) * (1 - e); T.brow = -1;
          if (!this._d1) { this._d1 = 1; const p = this.partW(J.spine, 0, 1.8, -1.4); snd('maRip', p); snd('maHiss', p, 2.6); FX().smoke(p, 12, 1.4, 0xd8d0c0, 2, 1.6); Pl().addShake(0.3); for (const b of this.balls) if (b.st === 0) { b.st = 3; b.v.set(U.rand(-1, 1), 2, U.rand(-1, 1)); } }
          const m = Math.min(ND, Math.floor((k - 1.5) / 0.15)); for (let i = 0; i < ND; i++) { const o = this.drops[i], n = o.n; if (i < m && !o.up) { o.up = 1; o.c.copy(this.partW(J.spine, U.rand(-0.2, 0.2), 1.7, -1.3)); o.vx = U.rand(-1.6, 1.6); o.vz = U.rand(-1.6, 1.6); o.t = 0; o.q = U.rand(3.6, 5) - i * 0.04; if (i % 3 === 0) snd('maSqueak', o.c.clone(), 0.2); } if (o.up === 1) { o.t += dt; o.c.x += o.vx * dt; o.c.z += o.vz * dt; o.c.y += (1.2 + Math.min(3, o.t * 2)) * dt; this.setNode(n, o.c, Q0.setFromEuler(E0.set(o.vz * 0.1, 0, -o.vx * 0.1))); n.scale.setScalar(Math.min(1, 0.2 + o.t * 2)); n.visible = true; if (k > o.q + 0.9) { o.up = 2; n.visible = false; snd('maPop', o.c.clone(), 0); FX().debris(o.c.clone(), J.M.dBits[i % 4], 7, 0.15, 6); } } }
        }
        for (const b of this.balls) if (b.st === 3) { b.v.y = Math.min(4, b.v.y + dt * 3); b.p.addScaledVector(b.v, dt); this.setNode(b.n, b.p, Q0.identity()); this.string(J.str[b.i], T4.copy(b.p).setY(b.p.y - 0.84), T3.copy(b.p).setY(b.p.y - 2.6)); if (k > 3.4 + b.i * 0.2) this.pop(b, 0); }
        for (const f of this.feet) f.lift = 0; this.animate(dt); if (k <= 1.5) this.updBalls(dt); this.updateHits();
        if (!this._d2 && k > 3.4) { this._d2 = 1; const c = this.pos.clone().setY(0); FX().dust(c.clone().setY(0.2), UP, DUST, 26); snd('maStep', c, 1); Pl().addShake(0.3); snd('maChime', c.clone().setY(5), 1); }
        if (k > 5.4) { const c = this.pos.clone().setY(1.6); FX().explosion(c, 5, 0xffb060); for (const q of J.M.dBits) FX().debris(c, q, 12, 0.2, 11); FX().debris(c, J.M.dFur, 20, 0.28, 9); sfx('explosion', c, 2.0); snd('maPop', c, 1); sfx('bell'); P.addShake(0.6); this.dispose(); BS.active = null; BS.defeated(this); return true; }
        return false;
      }
      // the codex: it stands there
      showPose() { this.state = 'fight'; this._dt = 0; this.t = 0.6; this.idlePose(); Object.assign(this.A, this.T); this.sq = 0; this.placeAll(); this.animate(0); for (let i = 0; i < 40; i++) this.updBalls(0.05); this.updateHits(); }
    }

    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn; onto: how high
    // a floor it gets to, ontoLow: its shock or its line there: bosses.js)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'swipe', wind: 1.0, r: 6.9, dmg: D.sweep, max: 6.8, w: 2.4, rec: 0.5, combo: 1, onto: 2.2 },
      { k: 'slam', wind: 1.3, r: 2.5, r2: 8, dmg: D.slam, max: 9.5, w: 2.0, rec: 0.35, onto: 2.4, ontoLow: 1.6 },
      { k: 'leap', wind: 0.95, air: 1.25, r: 3.8, r2: 9, height: 8, dmg: D.leap, min: 4, max: 30, w: 2.1, rec: 1.0, onto: 2.2, ontoLow: 1.6 },
      { k: 'balloons', wind: 0.9, dmg: D.balloon, w: 1.6, rec: 0.5, gap: 9, onto: 99 },
      { k: 'gifts', wind: 0.8, r: 2.6, dmg: D.gift, min: 5, w: 1.8, rec: 0.6, onto: 99 },
      { k: 'carts', wind: 1.45, wid: 2.4, dmg: D.cart, min: 5, max: 32, w: 1.7, rec: 0.7, onto: 0.9 },
      { k: 'slide', wind: 1.25, wid: 4.6, dmg: D.slide, min: 5, max: 28, w: 1.7, phase: 2, onto: 2.4 },
      { k: 'rain', wind: 1.1, r: 2.3, dmg: D.rain, w: 1.4, rec: 0.8, gap: 15, heavy: 1, phase: 2, onto: 99 },
      { k: 'bowl', wind: 1.15, wid: 3.2, dmg: D.bowl, min: 4, max: 30, w: 1.9, phase: 3, onto: 2.4 },
    ];
    BS.CLS[ID] = Mascot;
    // (its shapes are warmed with the hall's, those not shown yet too; a model on its own - the codex, framed by its box - goes without what is not shown of it)
    let whole = false;
    { const W = G.Warm, lk = W && W.lateKit; if (lk) W.lateKit = function () {
      const kit = lk.apply(this, arguments);
      try { const GM = G.game, ids = (GM && GM.bossIds) || []; if (kit && GM.stage === 'boss' && ids.includes(ID)) { whole = true; const m = BS.buildModelOnly(ID, 5); if (m && m.root) { m.root.traverse((o) => { o.visible = true; o.frustumCulled = false; }); kit.add(m.root); } } } catch (e) { if (W.log) console.warn('warm kit fb_mall', e); }
      whole = false; return kit;
    }; }
    if (BS.buildModelOnly) { const bm = BS.buildModelOnly; BS.buildModelOnly = function () { const m = bm.apply(this, arguments); if (m && m.boss instanceof Mascot && !whole) { const off = []; m.root.traverse((o) => { if (!o.visible) off.push(o); }); for (const o of off) o.removeFromParent(); } return m; }; }

    // ---------------------------------------------------------------- the hall: it is sitting there already, before anyone has come in
    const LG = G.LevelGen, lb = LG && LG.boss;
    if (lb && !lb._fbMall) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try {
          const ids = Array.isArray(bossId) ? bossId : [bossId];
          if (w && w.group && ids.includes(ID) && w.arenaCenter && !w.final && !w.abyssIds) { // (not in extra's last hall of falling tiles: bossabyss.js)
            const n = ids.length, sp = SPREAD[n] || [0]; w.fbMallProps = [];
            ids.forEach((id, i) => { if (id !== ID) return; const h = sit(n > 1 ? i % VARS.length : 0); h.position.set(w.arenaCenter.x + (sp[i] || 0), 0, w.arenaCenter.z - 8); w.group.add(h); w.fbMallProps.push(h); });
          }
        } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbMall = true;
    }
    // a body with nobody's hand on it, posed as it sits when they come in
    function sit(k) {
      const g = new THREE.Group(), J = buildBody(g), o = Object.create(Mascot.prototype); applyVariant(J, k); for (const q of [...J.gift, ...J.drop, J.cart, J.lost]) q.removeFromParent();
      Object.assign(o, { J, root: g, pos: V(), yaw: 0, t: 0, phase: 1, state: 'intro', real: false, T: Object.assign({}, REST, SAT), A: Object.assign({}, REST, SAT), sq: 0, sqv: 0, jumpY: 0, mv: 0, earV: [0, 0], earA: [0, 0], look: { eye: 0 }, headAt: 'neck', HQ: new THREE.Quaternion(), HP: V(), handW: { l: V(), r: V() }, world: {}, speedK: 1, feet: [0, 1].map((i) => ({ i, p: V(), from: V(), to: V(), t: 1, sw: false, lift: 0, up: 0 })), balls: J.ball.map((n, i) => ({ n, i, st: 0, p: V(), v: V(), s: 1, t: 0, ph: i * 1.7 })) });
      o.placeAll(); o.animate(0); for (let i = 0; i < 40; i++) o.updBalls(0.05); return g;
    }
  }
  G.FBossMall = { NUM, VARS, buildBody, applyVariant, shapes, sculpt };
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
