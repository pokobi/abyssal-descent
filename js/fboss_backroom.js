'use strict';
// The guardian of the backroom, 間借り人 (THE LODGER): the wiring of the place, crept together and got up on its hind legs. No head and no face:
// a wide black tangle where both would be, a spine of one or two twisted lines, a knot for a hip with a long spike to it, arms longer than it
// is tall that end in hooks, short legs with a loop at the knee. Deep in the tangle burns one light it has swallowed: that is where it hurts.
//  - it has no surfaces, only lines: everything of it is a tube run along a curve (Wires.tube), thick here and thin there, wound and split;
//  - arms, legs, spine and claws are one skinned mesh. Its bones are worked out on every page from a handful of joints (rigUp): only the
//    joints are sent to the others (coop: host.js), and what a guest must see of its state rides on the signal joints (sig, sig2, sig3);
//  - it stands dead still, and when it moves it moves at once: its pose goes from one held picture to the next (animate), the blows alone run smooth.
(function () {
  const ID = 'fb_backroom', FIELD = 'backroom';
  // ---- the entry (the codex, the boss bar)
  const DEF = {
    id: ID, name: '間借り人', title: 'THE LODGER', icon: '🚪', field: true,
    desc: '天井裏の電線が絡み合って立ち上がった巨体。頭も顔もない黒い塊の奥で明かりがひとつだけ灯る。',
    mech: ['塊の奥の明かりが弱点（+50%）', '明かりを割ると怯み', '叫びの間は塊が裂けて弱点の被ダメージ+100%', '叫びは柱の陰か背後へ', '薙ぎ払いは跳ぶ', '床の電線は線の間へ', '柱の陰に潜んだら回り込んで撃つ', '第3形態は体がほどける（+15%）'],
  };
  if (G.BOSSES && !G.BOSSES.some((b) => b.id === ID)) { G.BOSSES.push(DEF); G.BOSS_BY_ID = Object.fromEntries(G.BOSSES.map((b) => [b.id, b])); }
  if (G.Elem && G.Elem.BOSS) G.Elem.BOSS[ID] = ['volt', 'fire'];
  { const R = (G.Run = G.Run || {}); (R.FIELD_BOSS = R.FIELD_BOSS || {})[FIELD] = ID; } // (its field's guardian, every time: runplan.js R.fixedBoss)

  // ---- the numbers, in one place (base health and blows at the surface tier's measure: R.TIER_POW.grave = 4000 / 22)
  const NUM = {
    hp: 4000,
    lampHp: 0.05,          // the light's own health, a share of the guardian's
    lampLeak: 1,           // what a shot on it also takes from the guardian (times mul.lamp)
    stun: 2.6,             // the light shot out: on its knees for this long
    relit: 14,             // and dark for this long
    dmg: { sweep: 26, slam: 32, slamRing: 16, reach: 27, shriek: 11, wires: 19, tile: 23, lurk: 32, lurkRing: 16, bundle: 15, shock: 6, rush: 30 },
    mul: { lamp: 1.5, lampOpen: 2.0, limb: 0.8, bare: 1.15, stun: 1.3 },
    speed: 3.3, turn: 1.7, range: 7, radius: 2.6,
    cd: [1.5, 1.2, 1.0],
    p2: 2 / 3, p3: 1 / 3,
  };
  // ---- the three looks (a group of two or three in the extra wears them: setVariant). the covering / bare metal where it has split / the
  // light it has swallowed / how its edges catch the light of the hall
  const VARS = [
    { skin: '#090807', metal: [0.46, 0.21, 0.09], light: '#ffdf9c', glow: 0xffd68a, rim: [0.60, 0.47, 0.22] },   // black, a warm bulb
    { skin: '#060909', metal: [0.16, 0.36, 0.30], light: '#c4ecff', glow: 0xaee2ff, rim: [0.34, 0.52, 0.56] },   // black gone green at the breaks, a cold tube
    { skin: '#0d0706', metal: [0.42, 0.34, 0.28], light: '#ff9358', glow: 0xff7a3c, rim: [0.62, 0.36, 0.22] },   // scorched, an ember
  ];
  const COL = { phys: 0xff5030, light: 0xfff0b0, elec: 0x9ac8ff, wire: 0x6c9cdc };
  const SPREAD = { 2: [-9, 9], 3: [0, -13, 13] }; // (where a group stands, multiboss.js: the shapes in the hall are set over there too)
  const CRY = { half: 0.36, r: 17 };              // the fan of the shriek: half its angle, how far it carries
  const LANES = 5, SETS = 3, BUNDLES = 6, BOARDS = 4;

  // ================================================================ surfaces and shapes
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const PI = Math.PI, TAU = PI * 2;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, k) => a + (b - a) * k, sst = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  // noise of its own (its shapes are the same on every page: nothing here draws on the game's dice)
  const h2 = (x, y, s) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function vn2(x, y, s, p) {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); let i0 = i, i1 = i + 1, j0 = j, j1 = j + 1;
    if (p) { i0 = ((i0 % p) + p) % p; i1 = (i0 + 1) % p; j0 = ((j0 % p) + p) % p; j1 = (j0 + 1) % p; }
    const k = h2(i0, j0, s), l = h2(i1, j0, s), m = h2(i0, j1, s), n = h2(i1, j1, s); return k + (l - k) * u + (m - k) * v + (k - l - m + n) * u * v;
  }
  const vn1 = (x, s) => { const i = Math.floor(x), a = x - i; return lerp(h2(i, 7, s), h2(i + 1, 7, s), a * a * (3 - 2 * a)); };
  let SEEDN = 1; const rnd = (a, b) => { SEEDN = (SEEDN * 16807) % 2147483647; return a + (b - a) * SEEDN / 2147483647; };

  // ---- the two surfaces it paints for itself, once: the covering of a wire (relief only) and the ceiling's boards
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
  function surfaces() {
    if (TX.ok) return TX;
    // (u: once round the wire, v: 0.6 m along it. Drawn tight round the core, the covering has wrinkled across, and cracked lengthwise)
    paint('hose', 128, 3.0, (u, v, o) => {
      const w = v * 26 + vn2(u * 4, v * 6, 3, 0) * 2.2 + Math.sin(u * TAU) * 0.8, r = 0.5 + 0.5 * Math.sin(w * TAU), k = vn2(u * 5, v * 9, 9, 0), cr = Math.abs(vn2(u * 6, v * 2.5, 13, 0) - 0.5) < 0.02 ? 1 : 0;
      o[0] = o[1] = o[2] = 0.8; o[3] = r * r * 0.5 * (0.35 + 0.65 * k) + vn2(u * 40, v * 40, 5, 40) * 0.12 - cr * 0.5;
    });
    paint('tile', 256, 2.6, (u, v, o) => {
      const e = Math.min(u, v, 1 - u, 1 - v), pit = vn2(u * 84, v * 84, 31, 84), wm = Math.abs(vn2(u * 16, v * 34, 33, 0) - 0.5), hole = pit > 0.86 ? 1 : wm < 0.012 && pit > 0.5 ? 0.7 : 0, rim = e < 0.02 ? 1 : 0;
      const k = (0.92 + vn2(u * 80, v * 80, 39, 80) * 0.1) * (1 - hole * 0.18) * (1 - rim * 0.14);
      o[0] = 0.80 * k; o[1] = 0.735 * k; o[2] = 0.58 * k; o[3] = 0.5 - hole * 0.3 - rim * 0.17 + pit * 0.05;
    });
    TX.ok = true; return TX;
  }
  // ---- black, but for its edges: where it turns away from the eye it takes a dull shine off the light of the hall (uRim, set where it stands)
  function wiry(lo) {
    const T = surfaces(), m = new THREE.MeshStandardMaterial({ color: 0x0c0b0a, roughness: 0.44, metalness: 0.05, vertexColors: true, normalMap: T.hose.normalMap });
    m.envMapIntensity = 0.4; m.userData.regrained = true; const u = (m.userData.u = { uRim: { value: new THREE.Color(0.3, 0.28, 0.2) }, uMet: { value: new THREE.Color(0.46, 0.21, 0.09) }, uLo: { value: lo } });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aM; varying float vM;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vM = aM;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vM; uniform vec3 uRim, uMet; uniform float uLo;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  float wM = smoothstep(0.35, 0.65, vM); diffuseColor.rgb = mix(diffuseColor.rgb, uMet, wM);')
        .replace('#include <opaque_fragment>', '{ float wF = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0); outgoingLight += uRim * mix(1.0, 0.12, smoothstep(9.0, 30.0, length(vViewPosition))) * mix(0.55, 1.0, smoothstep(2.5, 9.0, length(vViewPosition))) * (wF * wF * wF * mix(uLo * 0.5, 1.0, smoothstep(0.35, 1.0, normal.y * 0.5 + 0.5))) * (1.0 - 0.5 * wM); }\n  #include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'brWiry'; return m;
  }
  // ---- a wire along the floor: its node's height is how far it has sprung up (1: as high as it goes), its thickness stays as it is
  function lashed(m) {
    const f0 = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => { f0(sh, r); sh.vertexShader = sh.vertexShader.replace('varying float vM;', 'varying float vM; attribute float aUp;').replace('vM = aM;', 'vM = aM; { float sy = max(0.001, length(modelMatrix[1].xyz)); transformed.y = (position.y + aUp * sy) / sy; }').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  objectNormal.y *= max(0.001, length(modelMatrix[1].xyz));'); };
    m.customProgramCacheKey = () => 'brLashed'; m.userData.up = 1; return m;
  }
  // ---- the shriek, seen: rings of it going out through the fan, one behind another, and thinning
  function crying() {
    const m = new THREE.MeshBasicMaterial({ color: 0xffe9b8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), u = (m.userData.u = { uT: { value: 0 } });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aR; varying float vA; uniform float uT;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  { float q = aR.z > 0.5 ? aR.x : fract(aR.x + uT); float r = 1.2 + q * ' + (CRY.r - 1.2).toFixed(2) + '; float w = 0.10 * sin(position.x * 31.0 + uT * 40.0 + aR.x * 9.0) * q; vA = (aR.z > 0.5 ? 0.30 : (1.0 - aR.y * 0.8)) * smoothstep(0.0, 0.08, q) * (1.0 - smoothstep(0.86, 1.0, q)) * (1.0 - 0.45 * q); transformed = vec3(position.x * r, aR.z > 0.5 ? 0.06 : 0.05 + aR.y * (0.7 + 2.3 * q) + w, position.z * r); }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <opaque_fragment>', 'outgoingLight *= vA;\n  #include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'brCry'; return m;
  }
  let softT = null;
  const soft = () => { if (softT) return softT; const n = 64, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.hypot((i % n + 0.5) / n * 2 - 1, (Math.floor(i / n) + 0.5) / n * 2 - 1), v = Math.pow(clamp(1 - r, 0, 1), 1.8) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } softT = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); softT.magFilter = softT.minFilter = THREE.LinearFilter; softT.needsUpdate = true; return softT; };
  function makeMats() {
    const T = surfaces(), M = {
      wire: wiry(0.06), limb: wiry(0.3), lash: lashed(wiry(0.35)),
      core: new THREE.MeshStandardMaterial({ color: 0x050404, roughness: 1, metalness: 0, side: THREE.DoubleSide }),  // the thick of the tangle: no light comes out of it
      tile: new THREE.MeshStandardMaterial({ map: T.tile.map, normalMap: T.tile.normalMap, roughness: 0.92, metalness: 0 }),
      lamp: new THREE.MeshBasicMaterial({ color: 0xffffff }),        // the light it has swallowed (how bright: readLooks)
      halo: new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, map: soft() }),
      cry: crying(),
    };
    M.core.userData.regrained = M.tile.userData.regrained = true; M.core.envMapIntensity = 0; M.tile.envMapIntensity = 0.45; M.lampC = new THREE.Color('#ffdf9c');
    const bit = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, metalness: 0 }); M.dWire = bit(0x0d0c0b); M.dTile = bit(0xcfc4a4); M.dGlass = bit(0xf0ecdc); // (what flies off it: no colours of their own on those bits)
    return M;
  }

  // ================================================================ the lines
  const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; a[0] /= l; a[1] /= l; a[2] /= l; return a; }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // a smooth run through the points given, n steps of it
  function curve(C, n) {
    const out = [], m = C.length - 1;
    for (let i = 0; i <= n; i++) {
      const f = i / n * m, k = Math.min(m - 1, Math.floor(f)), t = f - k, a = C[Math.max(0, k - 1)], b = C[k], c = C[k + 1], d = C[Math.min(m, k + 2)], p = [0, 0, 0];
      for (let q = 0; q < 3; q++) p[q] = 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
      out.push(p);
    }
    return out;
  }
  // the frames along a run of points: carried on from one to the next, so nothing twists of itself
  function along(P) {
    const n = P.length - 1, F = []; let N = null;
    for (let i = 0; i <= n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], T = nrm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      if (!N) N = Math.abs(T[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]; const d = N[0] * T[0] + N[1] * T[1] + N[2] * T[2]; N = nrm([N[0] - T[0] * d, N[1] - T[1] * d, N[2] - T[2] * d]); F.push([N, crs(T, N)]);
    }
    return F;
  }
  class Wires {
    // bone(p): the two bones a point hangs between and how far toward the second; none: a shape that moves as one
    constructor(bone) { this.p = []; this.n = []; this.u = []; this.m = []; this.i = []; this.si = []; this.sw = []; this.up = []; this.bone = bone || null; }
    // one line along the points P. o: r its half thickness (a number, or by how far along, 0..1), s its sides, m where the covering is off, up: aUp
    tube(P, o) {
      const n = P.length - 1, s = o.s || 5, F = along(P), v0 = rnd(0, 1); let L = 0;
      for (let i = 0; i <= n; i++) {
        const t = i / n, c = P[i], [N, B] = F[i], me = o.m ? o.m(t) : 0, r = (typeof o.r === 'function' ? o.r(t) : o.r) * (1 - 0.34 * me); if (i) L += Math.hypot(c[0] - P[i - 1][0], c[1] - P[i - 1][1], c[2] - P[i - 1][2]);
        const base = this.p.length / 3, bw = this.bone ? this.bone(c) : null, up = o.up ? o.up(t) : 0;
        for (let k = 0; k <= s; k++) {
          const a = k / s * TAU, x = Math.cos(a), y = Math.sin(a), nx = N[0] * x + B[0] * y, ny = N[1] * x + B[1] * y, nz = N[2] * x + B[2] * y;
          this.p.push(c[0] + nx * r, c[1] + ny * r, c[2] + nz * r); this.n.push(nx, ny, nz); this.u.push(k / s, v0 + L / 0.6); this.m.push(me); if (o.up) this.up.push(up);
          if (bw) { this.si.push(bw[0], bw[1], 0, 0); this.sw.push(1 - bw[2], bw[2], 0, 0); }
          if (i && k) { const q = base + k, w = q - s - 1; this.i.push(w - 1, w, q - 1, w, q, q - 1); }
        }
      }
      return this;
    }
    // several lines wound round one run of points. o: n how many, r their half thickness, h how far off the middle each lies, tw turns from end to end
    rope(P, o) {
      const F = along(P), m = P.length - 1, sd = o.seed || 1, n = o.n || 3;
      for (let j = 0; j < n; j++) {
        const a0 = j / n * TAU + h2(j, 3, sd) * 0.9, Q = P.map((c, i) => { const t = i / m, a = a0 + (o.tw || 0) * TAU * t + (vn1(t * 7 + j * 9.1, sd) - 0.5) * 1.5, h = (typeof o.h === 'function' ? o.h(t) : o.h) * (0.72 + 0.56 * vn1(t * 9 + j * 5.3, sd + 1)), x = Math.cos(a) * h, y = Math.sin(a) * h, [N, B] = F[i]; return [c[0] + N[0] * x + B[0] * y, c[1] + N[1] * x + B[1] * y, c[2] + N[2] * x + B[2] * y]; });
        const rr = o.r, k = 0.82 + 0.4 * h2(j, 5, sd), wav = (t) => 1 + 0.16 * (vn1(t * 11 + j * 3.7, sd + 2) - 0.5);
        this.tube(Q, { s: o.s, r: typeof rr === 'function' ? (t) => rr(t) * k * wav(t) : (t) => rr * k * wav(t), m: o.bare ? split(sd * 7 + j, o.bare) : o.m });
      }
      return this;
    }
    // a line wound tight round the run of points from f0 to f1 of it: a knot
    knot(c, ax, h, R, r, turns, seed) {
      const T = nrm([...ax]), N = nrm(Math.abs(T[1]) > 0.8 ? [1, 0, 0].map((q, i) => q - T[i] * T[0]) : [0, 1, 0].map((q, i) => q - T[i] * T[1])), B = crs(T, N);
      for (let j = 0; j < 2; j++) {
        const n = Math.round(turns * 9), P = [], t0 = j ? 0.5 : 0; for (let i = 0; i <= n; i++) { const t = i / n, a = (t * turns + t0) * TAU * (j ? -1 : 1), y = (t - 0.5) * 2 * h, q = R * Math.sqrt(Math.max(0.12, 1 - Math.pow(y / h, 2) * 0.8)) * (0.74 + 0.5 * vn1(i * 0.45, seed + j)) + (j ? r * 0.7 : 0), tl = h * (0.75 * Math.sin(a + seed) * (j ? 1 : -0.6) + (vn1(i * 0.3, seed + 7 + j) - 0.5) * 0.6); P.push([0, 1, 2].map((k) => c[k] + T[k] * (y + tl) + (N[k] * Math.cos(a) + B[k] * Math.sin(a)) * q)); }
        // (its loose end sticks out)
        const e = P[n], d = nrm([e[0] - c[0], e[1] - c[1], e[2] - c[2]]); for (let i = 1; i <= 3; i++) P.push([0, 1, 2].map((k) => e[k] + d[k] * i * 0.07 + (h2(i, k, seed + j * 5) - 0.5) * 0.07));
        const m = P.length - 1; this.tube(P, { s: 5, r: (t) => r * (t * m > n ? Math.max(0.25, 1 - (t * m - n) * 0.25) : 1), m: (t) => (t * m > n + 1.4 ? 1 : 0) });
      }
      return this;
    }
    geo() {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aM', new THREE.Float32BufferAttribute(this.m, 1));
      const c = new Float32Array(this.p.length); for (let i = 0; i < c.length; i += 3) { const k = 0.72 + 0.5 * h2(i, 1, 77); c[i] = c[i + 1] = c[i + 2] = k; } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      if (this.up.length) g.setAttribute('aUp', new THREE.Float32BufferAttribute(this.up, 1));
      if (this.bone) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); }
      g.setIndex(this.i); return g;
    }
  }
  // where a covering has split and shows the metal: `per` of them along the line, each a hand long
  const split = (seed, per) => { const n = Math.round(per * (0.6 + h2(seed, 1, 5) * 0.9)), L = []; for (let i = 0; i < n; i++) L.push([0.06 + 0.88 * h2(seed, i, 11), 0.008 + 0.018 * h2(seed, i, 13)]); return L.length ? (t) => { for (const [c, w] of L) if (Math.abs(t - c) < w) return 1; return 0; } : null; };

  // ================================================================ the limbs: how long each is, and the bones in it (rest: straight up y from 0)
  // l is the arm on its -x side (the long one: its elbow low, its claws near the floor), r the one on +x (its elbow high, a heavy hand),
  // c and d the two that come loose of it later on
  const ARM = { l: { a: 3.9, b: 1.85, palm: 0.28 }, r: { a: 1.55, b: 4.05, palm: 0.95 }, c: { a: 3.0, b: 2.9, palm: 0.2 }, d: { a: 2.6, b: 2.7, palm: 0.2 } }, AK = ['l', 'r', 'c', 'd'];
  const LEG = { l: { a: 1.95, b: 2.5 }, r: { a: 1.8, b: 2.6 } }, LK2 = ['l', 'r'];
  const SH = { l: [-1.9, -0.62, 0.05], r: [1.62, -0.12, 0], c: [0.75, -0.7, -0.5], d: [-0.6, -0.78, 0.3] }, NECK = [0.02, -1.06, 0], HTOP = [0, 0.42, 0], PEL = [0, -0.42, 0], ANK = 0.7;
  // the claws of each hand: L how long, x and y where on the hand it starts, sp how far to the side it stands, r its thickness, w how hooked
  const CLAW = {
    l: [{ L: 1.8, x: 0.06, sp: 0.16, r: 0.06, w: 0.9 }, { L: 1.6, x: -0.05, sp: -0.12, r: 0.056, w: 1.05 }, { L: 1.15, x: 0.1, sp: 0.46, r: 0.046, w: 1.1 }, { L: 1.1, x: -0.08, y: 0.04, sp: -1.15, r: 0.05, w: 1.5 }],
    r: [{ L: 1.4, x: -0.03, sp: -0.12, r: 0.075, w: 0.6 }, { L: 1.05, x: 0.06, sp: 0.16, r: 0.062, w: 0.75 }, { L: 0.8, x: 0.1, y: 0.75, sp: 0.6, r: 0.05, w: 1.1 }],
    c: [{ L: 1.55, x: -0.04, sp: -0.2, r: 0.058, w: 1.0 }, { L: 1.25, x: 0.04, sp: 0.22, r: 0.054, w: 1.15 }, { L: 0.85, x: 0.08, sp: 0.75, r: 0.046, w: 1.3 }], d: [{ L: 1.3, x: -0.04, sp: -0.25, r: 0.054, w: 1.1 }, { L: 1.0, x: 0.04, sp: 0.25, r: 0.05, w: 1.2 }],
  };
  // a foot is a hook that takes the floor, and a small one the other way
  const TOE = [{ L: 1.2, th: [0.08, 0.5, 1.25, 1.95], sg: 1, y: 0, r: 0.066 }, { L: 0.5, th: [0.3, 0.9, 1.4, 1.7], sg: -1, y: 0.42, r: 0.046 }];
  const LB = {}; let NB = 0;
  const limb = (k, ys) => { LB[k] = { k, i: NB, n: ys.length, ys, L: ys[ys.length - 1] }; NB += ys.length; };
  const bentAt = (a, b, na, nb) => { const y = []; for (let i = 0; i < na; i++) y.push((a - 0.34) * i / (na - 1)); y.push(a - 0.12, a + 0.12); for (let i = 0; i < nb; i++) y.push(a + 0.34 + (b - 0.34) * i / (nb - 1)); return y; };
  for (const k of AK) { limb('arm' + k, bentAt(ARM[k].a, ARM[k].b, k === 'l' ? 7 : k === 'r' ? 4 : 5, k === 'r' ? 7 : 4)); limb('hand' + k, [0]); CLAW[k].forEach((c, i) => limb('claw' + k + i, [0, 0.25, 0.5, 0.75, 1].map((q) => q * c.L))); }
  for (const k of LK2) { limb('leg' + k, bentAt(LEG[k].a, LEG[k].b, 5, 5)); TOE.forEach((c, i) => limb('toe' + k + i, [0, 0.25, 0.5, 0.75, 1].map((q) => q * c.L))); }
  limb('spine', [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8]);
  const boneOf = (k) => { const b = LB[k], y = b.ys, n = b.n; return n === 1 ? () => [b.i, b.i, 0] : (p) => { let j = 0; while (j < n - 2 && p[1] > y[j + 1]) j++; return [b.i + j, b.i + j + 1, clamp((p[1] - y[j]) / (y[j + 1] - y[j]), 0, 1)]; }; };

  // the bundle of a limb: one thick line, and a few thin ones drawn along it, wound loosely, slack here and tight there. o: y0 y1, c(y) where
  // the middle runs, r how thick the thick one is, n and r2 the thin ones, h how far off them, op [[from, to, how wide, which way, how much of it
  // is the thick one's part]] where the two part and come together again, tw turns a metre
  function bundle(W, o) {
    const n = Math.max(6, Math.round((o.y1 - o.y0) / (o.ds || 0.13))), mid = o.c || (() => [0, 0]), L = o.y1 - o.y0, R = typeof o.r === 'function' ? o.r : () => o.r;
    for (const g of [1, -1]) {
      const P = []; for (let i = 0; i <= n; i++) {
        const y = lerp(o.y0, o.y1, i / n), c = mid(y), a = (o.ph || 0) + y * (o.tw || 0.3) * TAU + (vn1(y * 1.3, o.seed) - 0.5) * 3.4; let s = 0, sx = 0, sz = 0;
        for (const [f, t, w, x, q] of o.op || []) if (y > f && y < t) { const e = lerp(Math.pow(Math.sin((y - f) / (t - f) * PI), 0.8), 1 - Math.abs((y - f) / (t - f) * 2 - 1), 0.45), k = g > 0 ? (q === undefined ? 0.5 : q) : 1 - (q === undefined ? 0.5 : q); s = Math.max(s, e); sx += Math.cos(x) * w * 2 * k * e; sz += Math.sin(x) * w * 2 * k * e; }
        const h = (g > 0 ? 0.012 : R(y) * 0.75 + 0.035 * vn1(y * 1.9, o.seed + 9)) * (1 - s), wb = o.wb === undefined ? 0.08 : o.wb, wx = (vn1(y * 2.1, o.seed + 4) - 0.5) * wb, wz = (vn1(y * 2.1, o.seed + 6) - 0.5) * wb;
        P.push([c[0] + wx + g * (Math.cos(a) * h + sx), y, c[1] + wz + g * (Math.sin(a) * h + sz)]);
      }
      if (g > 0) W.rope(P, { n: 1, r: (t) => R(o.y0 + t * L), h: 0, s: o.s || 6, seed: o.seed, bare: o.bare === undefined ? 1 : o.bare });
      else W.rope(P, { n: o.n || 2, r: o.r2 || 0.036, h: (t) => (o.r2 || 0.036) * (0.9 + 1.1 * vn1(t * 13, o.seed + 2)), tw: L * (o.tw2 || 0.55), s: 5, seed: o.seed + 50, bare: 0.6 });
    }
  }
  // ends that have come out of the bundle: from y, out to the side and back down, the metal bare at the tip
  function fray(W, y, a, len, r, seed, c) { const [cx, cz] = c ? c(y) : [0, 0]; const P = []; for (let i = 0; i <= 7; i++) { const t = i / 7, q = 0.02 + len * 0.72 * Math.pow(t, 1.3) * (1 - 0.35 * t); P.push([cx + Math.cos(a + t * 0.8) * q + (h2(i, 1, seed) - 0.5) * 0.03, y + len * (0.62 * t - 0.5 * t * t * (h2(1, 1, seed) + 0.4)), cz + Math.sin(a + t * 0.8) * q]); } W.tube(P, { s: 4, r: (t) => r * (1 - 0.55 * t), m: (t) => (t > 0.84 ? 1 : 0) }); }

  // everything that bends, one shape for all of them (worked out once)
  let LIMBS = null;
  function limbGeo() {
    if (LIMBS) return LIMBS; SEEDN = 4711; const W = new Wires((p) => W.of(p)); const on = (k) => { W.of = boneOf(k); };
    // ---- the long arm: thin and nearly straight from the shoulder, a small knot low down for an elbow
    on('arml'); { const A = ARM.l, L = A.a + A.b;
      bundle(W, { y0: -0.15, y1: L + 0.12, r: (y) => lerp(0.076, 0.058, clamp(y / L, 0, 1)), n: 2, r2: 0.03, wb: 0.05, seed: 101, bare: 1, op: [[2.5, 3.2, 0.04, 0.3, 0.15], [4.5, 5.2, 0.04, 1.2, 0.2]] });
      W.knot([0, A.a, 0], [0.1, 1, 0], 0.15, 0.105, 0.046, 2.2, 111); W.knot([0, 0.06, 0], [0, 1, 0.1], 0.14, 0.12, 0.05, 2.2, 113);
      fray(W, 1.3, 2.4, 0.7, 0.024, 121); fray(W, 3.4, 0.4, 0.55, 0.022, 122); fray(W, 4.1, 3.5, 0.6, 0.022, 123); }
    // ---- the other: it sinks from the shoulder, kinks out, and then hangs long to a heavy hand
    on('armr'); { const A = ARM.r, L = A.a + A.b, K = curve([[0, 0, 0], [-0.03, 0.5, 0], [-0.26, 1.05, 0.05], [-0.2, 1.4, 0.05], [0.18, 1.68, 0], [0.5, 2.15, 0], [0.5, 2.8, 0], [0.26, 3.7, 0], [0.06, 4.7, 0], [0, L, 0]], 60), at = (y) => { let i = 0; while (i < 59 && K[i + 1][1] < y) i++; const a = K[i], b = K[i + 1], t = clamp((y - a[1]) / ((b[1] - a[1]) || 1), 0, 1); return [lerp(a[0], b[0], t), lerp(a[2], b[2], t)]; };
      bundle(W, { y0: -0.15, y1: L + 0.12, c: at, r: (y) => lerp(0.066, 0.074, clamp(y / L, 0, 1)), n: 2, r2: 0.034, seed: 201, bare: 1, wb: 0.06, op: [[2.9, 3.6, 0.04, 0.2, 0.15]] });
      W.knot([-0.02, A.a, 0.02], [0.75, 0.6, 0], 0.15, 0.1, 0.045, 2, 211); W.knot([0, 0.06, 0], [0, 1, 0.1], 0.15, 0.13, 0.05, 2.4, 213);
      fray(W, 0.7, 0.6, 0.55, 0.022, 221, at); fray(W, 2.2, 3.0, 0.75, 0.024, 222, at); fray(W, 4.1, 5.4, 0.6, 0.022, 223, at); }
    // ---- the two that come loose of it
    for (const [k, sd] of [['c', 301], ['d', 351]]) { on('arm' + k); const A = ARM[k], L = A.a + A.b; bundle(W, { y0: -0.1, y1: L + 0.08, r: (y) => lerp(0.08, 0.06, y / L), n: 3, r2: 0.034, wb: 0.05, seed: sd, bare: 2, op: [[0.8, 2.1, 0.13, 0.4, 0.4], [3.4, 4.7, 0.13, 1.0, 0.4]] }); W.knot([0, A.a, 0], [0.2, 1, 0], 0.15, 0.12, 0.046, 2, sd + 9); fray(W, 1.3, 1, 1.0, 0.024, sd + 3); fray(W, 2.3, 4, 1.2, 0.024, sd + 4); fray(W, 3.7, 2.2, 1.1, 0.022, sd + 5); fray(W, 4.6, 5.2, 0.9, 0.022, sd + 6); }
    // ---- the hands: a knot and a short bundle (the heavy one: a clot of wire as long as a forearm)
    for (const k of AK) {
      on('hand' + k); const p = ARM[k].palm, big = k === 'r';
      if (big) { const P = curve([[0, -0.1, 0], [0.05, 0.12, 0.02], [-0.03, 0.42, -0.02], [0.05, 0.72, 0.02], [0, 1.05, 0]], 12); W.rope(P, { n: 5, r: (t) => 0.066 * (1 - 0.2 * t), h: (t) => 0.05 + 0.13 * Math.pow(Math.sin(clamp(t * 1.05, 0, 1) * PI), 0.7), tw: 1.2, seed: 401, bare: 2 }); W.rope(P, { n: 3, r: 0.06, h: 0.04, tw: -1, seed: 403 }); W.knot([0, 0.02, 0], [0.3, 1, 0], 0.17, 0.2, 0.055, 3, 405); W.knot([0.02, 0.52, 0], [-0.2, 1, 0.2], 0.15, 0.2, 0.05, 3, 407); W.tube(curve([[0.1, 0.35, 0.02], [0.24, 0.3, 0.05], [0.33, 0.42, 0.04], [0.42, 0.38, 0.1]], 8), { s: 5, r: (t) => 0.05 * (1 - 0.7 * t) }); W.tube(curve([[-0.1, 0.6, 0], [-0.24, 0.52, -0.05], [-0.28, 0.66, -0.12]], 7), { s: 5, r: (t) => 0.045 * (1 - 0.7 * t) }); }
      else W.rope([[0, -0.1, 0], [0.01, p * 0.3, 0], [0, p * 0.7, 0], [0, p + 0.06, 0]], { n: 4, r: k === 'l' ? 0.055 : 0.05, h: k === 'l' ? 0.06 : 0.055, tw: 0.3, seed: 411 });
      CLAW[k].forEach((c, i) => { on('claw' + k + i); const n = 13, P = []; for (let j = 0; j <= n; j++) { const t = j / n; P.push([(vn1(t * 4 + i, 420 + i) - 0.5) * (c.w > 1.4 ? 0.34 : 0.12) * Math.sin(t * PI), t * c.L - (j ? 0 : 0.08), (vn1(t * 4 + i, 430 + i) - 0.5) * 0.08 * Math.sin(t * PI)]); }
        const r = (t) => c.r * (t < 0.12 ? 1.1 : 1) * (1 - 0.82 * Math.pow(t, 1.7)); W.rope(P, { n: 1, r: (t) => r(t) * 1.15, h: 0, seed: 440 + i, s: 6, bare: 0 }); W.rope(P.slice(0, 10), { n: 1, r: (t) => r(t) * 0.6 * (1 - 0.5 * t), h: (t) => r(t) * 0.95, tw: 1.5, seed: 460 + i, s: 4, bare: 1 }); });
    }
    // ---- the legs: out from the hip, parting and closing over the thigh, a great loop at the knee, a knot, one line down to the hook
    on('legl'); { const A = LEG.l, L = A.a + A.b;
      bundle(W, { y0: -0.05, y1: L + 0.1, r: (y) => lerp(0.078, 0.062, clamp(y / L, 0, 1)), n: 2, r2: 0.04, tw: 0.25, seed: 501, bare: 1, op: [[0.3, 1.62, 0.27, 0.1, 0.3], [2.05, 3.25, 0.19, 0.1, 0.4]] });
      W.knot([0, 1.72, 0], [0.2, 1, 0], 0.14, 0.13, 0.052, 2, 511); W.knot([0, 3.42, 0], [0.1, 1, 0], 0.18, 0.17, 0.058, 3, 513); fray(W, 3.3, 0.5, 0.6, 0.026, 531); fray(W, 1.6, 3.8, 0.55, 0.024, 532); fray(W, 3.5, 2.9, 0.5, 0.024, 533); }
    on('legr'); { const A = LEG.r, L = A.a + A.b;
      bundle(W, { y0: -0.05, y1: L + 0.1, r: (y) => lerp(0.078, 0.062, clamp(y / L, 0, 1)), n: 2, r2: 0.04, tw: 0.25, seed: 551, bare: 1, op: [[0.7, 1.5, 0.08, 1.2, 0.3], [1.72, 2.5, 0.13, 0.1, 0.5]] });
      ring(W, [0.3, 2.74, 0.02], 0.34, 0.4, 0.06, 571, 0.1); ring(W, [-0.25, 3.04, 0.06], 0.3, 0.33, 0.056, 573, -0.3); W.knot([0, 3.42, 0], [0.2, 1, 0], 0.24, 0.23, 0.066, 3.5, 561); W.knot([0, 1.66, 0], [0.2, 1, 0], 0.12, 0.13, 0.05, 2, 563); fray(W, 2.3, 4.6, 0.55, 0.024, 581); fray(W, 3.6, 1.2, 0.6, 0.026, 582); }
    for (const k of LK2) TOE.forEach((c, i) => { on('toe' + k + i); const P = []; for (let j = 0; j <= 12; j++) P.push([0, j / 12 * c.L - (j ? 0 : 0.12), 0]); W.rope(P, { n: 1, r: (t) => c.r * 1.12 * (1 - 0.7 * t * t), h: 0, seed: 590 + i, s: 6 }); W.rope(P.slice(0, 8), { n: 1, r: (t) => c.r * 0.6 * (1 - 0.5 * t), h: c.r * 0.9, tw: 0.8, seed: 595 + i, s: 4 }); });
    // ---- the spine: out of the tangle, open like the eye of a needle, shut, down into the hip
    on('spine'); { const L = LB.spine.L; bundle(W, { y0: -0.25, y1: L + 0.15, r: 0.085, n: 2, r2: 0.05, tw: 0.2, seed: 601, bare: 1, op: [[0.1, 1.1, 0.33, 0, 0.5]] }); W.knot([0, 0.06, 0], [0, 1, 0], 0.12, 0.13, 0.05, 2, 611); W.knot([0, 1.06, 0], [0.2, 1, 0], 0.1, 0.11, 0.046, 2, 612); fray(W, 1.3, 2, 0.5, 0.022, 613); }
    return (LIMBS = W.geo());
  }
  // a loop standing out of the bundle
  function ring(W, c, rx, ry, r, seed, turn) { const P = [], cs = Math.cos(turn || 0), sn = Math.sin(turn || 0); for (let i = 0; i <= 22; i++) { const a = i / 22 * TAU * 1.12 + PI * 0.45, q = 0.9 + 0.22 * vn1(i * 0.5, seed), x = Math.cos(a) * rx * q; P.push([c[0] + x * cs, c[1] + Math.sin(a) * ry * q, c[2] + x * sn + (i / 22 - 0.5) * 0.16]); } W.tube(P, { s: 5, r, m: split(seed, 1) }); }

  // ================================================================ the tangle that is its head and its chest, and the hip
  const DH = 1.0; // (the two halves of its front swing on lines this far out to the sides)
  // a place in the tangle: az round from straight ahead, el up, d how deep (1: its skin). Flat over the top, drawn in below toward the spine
  const lump = (az, el, d) => { const ce = Math.cos(el), x0 = Math.sin(az) * ce, y0 = Math.sin(el), z0 = Math.cos(az) * ce, q = d * (0.93 + 0.16 * vn2(az * 1.3 + 9, el * 1.6 + 5, 701)); let x = x0 * 1.46 * q, y = y0 * (y0 > 0 ? 1.04 : 1.12) * q, z = z0 * 0.9 * q; const k = 1 - 0.5 * sst(-0.15, -1.1, y); x *= k; z *= k; y -= 0.07 * x; return [x, y, z]; };
  let MASS = null;
  function massGeo() {
    if (MASS) return MASS; SEEDN = 9113; const S = { dl: new Wires(), dr: new Wires(), back: new Wires(), top: new Wires(), bot: new Wires() }, R = PI / 180;
    // each piece: lines wandering about its own part of the lump
    const wander = (W, n, a0, a1, e0, e1, ox, sd) => { for (let j = 0; j < n; j++) { let a = rnd(a0, a1), e = rnd(e0, e1); const C = [], m = 6, da = (a1 - a0) * 0.62, de = (e1 - e0) * 0.62, dd = rnd(0.86, 1.04); for (let i = 0; i <= m; i++) { const q = lump(a, e, i === 0 || i === m ? 0.72 : dd + rnd(-0.1, 0.06)); C.push([q[0] - ox, q[1], q[2]]); a += rnd(0.3, 1) * da * (a > (a0 + a1) / 2 ? -1 : 1); e += rnd(0.1, 1) * de * (rnd(0, 1) < (e - e0) / (e1 - e0) ? -1 : 1); a = clamp(a, a0, a1); e = clamp(e, e0, e1); } const r = rnd(0.046, 0.094); W.tube(curve(C, 26), { s: 5, r: (t) => r * (0.3 + 0.7 * sst(0, 0.1, t) * sst(1, 0.9, t)) * (0.9 + 0.25 * vn1(t * 9 + j, sd)), m: j % 4 ? null : split(sd + j, 0.8) }); } };
    wander(S.dl, 17, -88 * R, 7 * R, -48 * R, 50 * R, -DH, 710); wander(S.dr, 17, -7 * R, 88 * R, -48 * R, 50 * R, DH, 730); wander(S.back, 14, 88 * R, 272 * R, -46 * R, 46 * R, 0, 750); wander(S.top, 9, -PI, PI, 42 * R, 84 * R, 0, 770); wander(S.bot, 8, -PI, PI, -84 * R, -40 * R, 0, 790);
    // (thin lines drawn right across inside: what is left strung over the light when it tears open)
    for (let j = 0; j < 5; j++) { const y = -0.5 + j * 0.24, s = j % 2 ? 1 : -1; S.back.tube(curve([[-1.0, y + 0.1 * s, 0.1], [-0.4, y - 0.12, 0.42 + rnd(-0.08, 0.08)], [0.3, y + 0.14 * s, 0.46 + rnd(-0.08, 0.08)], [1.0, y - 0.06, 0.12]], 12), { s: 4, r: 0.024 }); }
    // down into the spine
    for (let j = 0; j < 6; j++) { const a = j / 6 * TAU; S.bot.tube(curve([lump(a, -0.75, 0.95), [Math.sin(a) * 0.32, -0.92, Math.cos(a) * 0.26], [Math.sin(a + 0.6) * 0.11, -1.12, Math.cos(a + 0.6) * 0.11], [Math.sin(a + 1.2) * 0.07, -1.32, Math.cos(a + 1.2) * 0.07]], 10), { s: 5, r: (t) => 0.062 * (1 - 0.25 * t) }); }
    // ---- what stands out of it. On its -x side a loop down to the shoulder with two rungs back to the lump; on the other a thick branch slanting up, and a spike
    const B = S.back, twig = (W, C, n, r0, r1, sd, k) => W.rope(curve(C, k || 12), { n, r: (t) => lerp(r0, r1, Math.pow(t, 1.4)), h: (t) => lerp(r0, r1 * 0.6, t) * (n > 1 ? 0.95 : 0), tw: 1.3, seed: sd, bare: 1 });
    twig(B, [[-0.7, 0.72, 0], [-1.15, 0.72, 0.02], [-1.56, 0.46, 0.04], [-1.76, 0.02, 0.05], [-1.84, -0.35, 0.05], [-1.92, -0.72, 0.05]], 3, 0.07, 0.066, 801, 18); twig(B, [[-0.9, 0.1, 0], [-1.35, 0.08, 0.05], [-1.78, 0.03, 0.04]], 2, 0.055, 0.045, 803); twig(B, [[-0.75, -0.42, 0.02], [-1.25, -0.52, 0.06], [-1.6, -0.62, 0.02], [-1.9, -0.6, 0.05]], 3, 0.06, 0.05, 805);
    twig(B, [[0.7, 0.34, 0], [1.15, 0.42, 0.03], [1.6, 0.6, 0], [2.0, 0.86, 0.06], [2.36, 1.02, 0.02]], 4, 0.082, 0.03, 811, 16); twig(B, [[1.62, 0.6, 0], [1.72, 0.86, 0.05], [1.68, 1.05, 0.08]], 1, 0.045, 0.014, 812, 7); twig(B, [[0.8, 0.02, 0], [1.3, -0.04, 0.02], [1.8, -0.08, 0], [2.42, -0.16, 0.05]], 3, 0.066, 0.016, 813, 14);
    twig(B, [[1.2, 0.44, 0.02], [1.5, 0.3, 0.05], [1.64, 0.05, 0.02], [1.62, -0.22, 0]], 3, 0.062, 0.06, 815); twig(B, [[0.7, -0.5, -0.1], [1.2, -0.42, 0], [1.62, -0.14, 0]], 2, 0.05, 0.045, 817);
    // short stubs over the top, and a few low on the sides
    const stub = (W, a, e, len, r, sd, lean) => { const p = lump(a * R, e * R, 0.92), d = nrm([p[0] * 0.5 + (lean || 0), 0.4 + p[1], p[2] * 0.6]), k = (h2(sd, 1, 3) - 0.5) * 0.3; W.rope(curve([p, [p[0] + d[0] * len * 0.5 + k * 0.3, p[1] + d[1] * len * 0.55, p[2] + d[2] * len * 0.5], [p[0] + d[0] * len + k * len, p[1] + d[1] * len, p[2] + d[2] * len]], 8), { n: 2, r: (t) => r * (1 - 0.6 * t * t), h: (t) => r * 0.7 * (1 - 0.6 * t), tw: 0.8, seed: sd }); };
    stub(S.top, -70, 58, 0.52, 0.056, 821, -0.1); stub(S.top, 60, 66, 0.46, 0.052, 822, 0.06); stub(S.top, 150, 72, 0.34, 0.045, 823, 0.1); stub(S.top, -140, 52, 0.42, 0.045, 824, -0.25); stub(S.top, 96, 44, 0.4, 0.045, 825, 0.3); stub(S.top, -20, 74, 0.26, 0.04, 826, 0); stub(S.top, -92, 40, 0.5, 0.05, 827, -0.4);
    stub(B, 128, 8, 0.6, 0.05, 831, 0.2); stub(B, 215, -8, 0.7, 0.05, 832, -0.2); stub(B, 178, 20, 0.5, 0.05, 833, 0);
    for (let j = 0; j < 9; j++) { const a = rnd(-PI, PI), e = rnd(-0.75, 0.2), p = lump(a, e, 0.95), l = rnd(0.35, 0.95); S.bot.tube(curve([p, [p[0] * 1.15, p[1] - l * 0.3, p[2] * 1.2], [p[0] * 1.12 + rnd(-0.1, 0.1), p[1] - l, p[2] * 1.15 + rnd(-0.1, 0.1)]], 8), { s: 4, r: (t) => 0.026 * (1 - 0.45 * t), m: (t) => (t > 0.9 ? 1 : 0) }); }   // (ends hanging out of it)
    // ---- the thick of it: a dark bowl open to the front, so the light shows through its front only
    const sp = new THREE.SphereGeometry(1, 28, 18), P = sp.attributes.position, v = V(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).normalize(); const q = lump(Math.atan2(v.x, v.z), Math.asin(clamp(v.y, -1, 1)), 0.8); P.setXYZ(i, q[0], q[1], q[2]); }
    // (and a dark lining to each half of the front, with a ragged hole in the middle where they meet)
    const I = sp.index, side = { back: [], dl: [], dr: [] }; for (let i = 0; i < I.count; i += 3) { let z = 0, x = 0, y = 0; const q = [0, 1, 2].map((k) => I.getX(i + k)); for (const j of q) { x += P.getX(j) / 3; y += P.getY(j) / 3; z += P.getZ(j) / 3; } if (z > 0.12 && Math.abs(y) < 0.72) { if (Math.hypot(x / 0.5, (y + 0.06) / 0.46) > 0.8 + 0.4 * h2(i, 1, 61)) side[x < 0 ? 'dl' : 'dr'].push(...q); } else side.back.push(...q); }
    const part = (ix2, dx) => { const g = new THREE.BufferGeometry(), p2 = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { p2[i * 3] = P.getX(i) - dx; p2[i * 3 + 1] = P.getY(i); p2[i * 3 + 2] = P.getZ(i); } g.setAttribute('position', new THREE.BufferAttribute(p2, 3)); g.setIndex(ix2); g.computeVertexNormals(); return g; };
    // ---- the light it has swallowed: a clot of glowing thread
    const F = new Wires(); for (let j = 0; j < 7; j++) { const C = []; let a = rnd(0, TAU), e = rnd(-1, 1); for (let i = 0; i < 7; i++) { C.push([Math.sin(a) * Math.cos(e) * 0.27, Math.sin(e) * 0.3, Math.cos(a) * Math.cos(e) * 0.2]); a += rnd(0.8, 1.7); e = clamp(e + rnd(-0.9, 0.9), -1.2, 1.2); } F.tube(curve(C, 26), { s: 4, r: 0.02 }); }
    const nest = new Wires(); for (let j = 0; j < 5; j++) { const a = j * 1.3, C = []; for (let i = 0; i <= 6; i++) { const q = a + i * 1.1; C.push([Math.cos(q) * 0.36, Math.sin(q) * 0.38 * (1 - j * 0.05), Math.sin(q * 1.7 + j) * 0.18]); } nest.tube(curve(C, 24), { s: 4, r: 0.03, m: split(840 + j, 2) }); }
    MASS = { core: part(side.back, 0), linl: part(side.dl, -DH), linr: part(side.dr, DH), fil: F.geo(), nest: nest.geo() }; for (const k in S) MASS[k] = S[k].geo(); return MASS;
  }
  let HIPG = null;
  function hipGeo() {
    if (HIPG) return HIPG; SEEDN = 3301; const W = new Wires();
    for (let j = 0; j < 12; j++) { const C = []; let a = rnd(0, TAU), e = rnd(-0.9, 0.9); for (let i = 0; i < 6; i++) { C.push([Math.sin(a) * Math.cos(e) * 0.43 + 0.05, Math.sin(e) * 0.25, Math.cos(a) * Math.cos(e) * 0.27]); a += rnd(0.7, 1.5); e = clamp(e + rnd(-0.8, 0.8), -1.2, 1.2); } W.tube(curve(C, 20), { s: 5, r: rnd(0.045, 0.07), m: split(900 + j, 0.5) }); }
    // (the long spike to its -x side: two lines that part, meet and run out to a bent point; a short one the other way)
    W.tube(curve([[-0.3, 0.1, 0], [-0.8, 0.1, 0.02], [-1.3, 0.02, 0], [-1.6, -0.05, 0], [-1.86, -0.2, 0.02], [-2.14, -0.27, 0.04]], 20), { s: 5, r: (t) => 0.088 * (1 - 0.5 * t * t) }); W.tube(curve([[-0.3, -0.1, 0.03], [-0.8, -0.11, 0], [-1.3, -0.07, 0.03], [-1.62, -0.08, 0.03], [-1.86, -0.2, 0]], 16), { s: 5, r: (t) => 0.076 * (1 - 0.3 * t), m: split(921, 2) }); W.tube(curve([[-0.6, 0, 0.05], [-1.1, 0.05, 0.06], [-1.65, -0.08, 0.05]], 12), { s: 4, r: 0.03 });
    W.rope(curve([[0.3, 0.05, 0], [0.52, 0.12, 0], [0.7, 0.05, 0.06]], 7), { n: 2, r: (t) => 0.05 * (1 - 0.7 * t), h: 0.03, tw: 0.6, seed: 931 }); W.tube(curve([[0.1, 0, -0.2], [0.2, 0.1, -0.5], [0.1, 0.02, -0.8]], 9), { s: 5, r: (t) => 0.05 * (1 - 0.7 * t) });
    // (up to the spine, down to where the legs part)
    W.rope(curve([[0, 0.62, 0], [0.02, 0.3, 0], [0, 0, 0]], 7), { n: 4, r: 0.058, h: 0.06, tw: 0.5, seed: 941 }); W.rope(curve([[0, 0, 0], [-0.05, -0.2, 0.02], [0.02, -0.34, 0], [0, -0.46, 0]], 8), { n: 4, r: 0.062, h: 0.07, tw: 0.7, seed: 943 }); W.knot([0, -0.42, 0], [1, 0.05, 0], 0.26, 0.11, 0.055, 3.5, 945);
    return (HIPG = W.geo());
  }
  // ---- what it throws and lays: a wire along the floor (1 long, stretched to its length), a torn clot of cable, a board of the ceiling, the shriek
  let WIREG = null, BUNG = null, TILEG = null, CRYG = null;
  function laneGeo() {
    if (WIREG) return WIREG; SEEDN = 77; const W = new Wires(), n = 132, LEN = 24;
    for (let j = 0; j < 3; j++) { const P = []; for (let i = 0; i <= n; i++) { const t = i / n; P.push([(vn1(t * 26, 51) - 0.5) * 0.5 + Math.sin(t * 58 + j * 2.1) * 0.11, 0.07 + 0.05 * Math.cos(t * 58 + j * 2.1), t * LEN]); } W.tube(P, { s: 4, r: j ? 0.05 : 0.065, m: split(60 + j, 9), up: (t) => (0.34 + 0.62 * Math.pow(Math.sin(t * PI * 8 + 0.4), 2)) * sst(0, 0.03, t) * sst(1, 0.98, t) }); }
    for (let i = 2; i < W.p.length; i += 3) { W.p[i] /= LEN; W.n[i] *= LEN; } // (drawn at its full length and pressed to 1: laid out again its rings stand square to its run)
    return (WIREG = W.geo());
  }
  function bunGeo() { if (BUNG) return BUNG; SEEDN = 99; const W = new Wires(); for (let j = 0; j < 7; j++) { const C = []; let a = rnd(0, TAU); for (let i = 0; i < 6; i++) { C.push([Math.cos(a) * rnd(0.16, 0.3), (i / 5 - 0.5) * 0.7 * rnd(0.6, 1.3), Math.sin(a) * rnd(0.16, 0.3)]); a += rnd(1.2, 2.2); } W.tube(curve(C, 18), { s: 4, r: rnd(0.035, 0.055), m: split(70 + j, 1.5) }); } for (let j = 0; j < 7; j++) { const a = j * 0.9, s = j % 2 ? 1 : -1; W.tube(curve([[Math.cos(a) * 0.12, s * 0.3, Math.sin(a) * 0.12], [Math.cos(a) * 0.25, s * 0.62, Math.sin(a) * 0.25], [Math.cos(a + 0.5) * 0.42, s * rnd(0.75, 1.0), Math.sin(a + 0.5) * 0.42]], 7), { s: 4, r: (t) => 0.035 * (1 - 0.5 * t), m: (t) => (t > 0.75 ? 1 : 0) }); } return (BUNG = W.geo()); }
  function tileGeo() {
    if (TILEG) return TILEG; const p = [], n = [], u = [], ix = [], N = 20, R = (i) => { const a = i / N * TAU + PI / 4, c = Math.cos(a), s = Math.sin(a), q = 0.62 / Math.max(Math.abs(c), Math.abs(s)) * (i > 11 && i < 18 ? 0.62 + 0.3 * h2(i, 2, 9) : 1); return [c * q, s * q]; };
    for (const z of [0.04, -0.04]) { const b = p.length / 3; p.push(0, 0, z); n.push(0, 0, Math.sign(z)); u.push(0.5, 0.5); for (let i = 0; i <= N; i++) { const [x, y] = R(i % N); p.push(x, y, z); n.push(0, 0, Math.sign(z)); u.push(x / 1.24 + 0.5, y / 1.24 + 0.5); if (i) { if (z > 0) ix.push(b, b + i, b + i + 1); else ix.push(b, b + i + 1, b + i); } } }
    for (let i = 0; i < N; i++) { const A = R(i), B = R((i + 1) % N), b = p.length / 3, nx = B[1] - A[1], ny = A[0] - B[0], l = Math.hypot(nx, ny) || 1; for (const [q, z] of [[A, 0.04], [A, -0.04], [B, 0.04], [B, -0.04]]) { p.push(q[0], q[1], z); n.push(nx / l, ny / l, 0); u.push(q[0] * 0.8, z); } ix.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
    const g = (TILEG = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g;
  }
  function cryGeo() {
    if (CRYG) return CRYG; const p = [], r = [], ix = [], NA = 22, K = 8; // aR: which ring (0..1), up its height, 1: the floor under all of it
    for (let k = 0; k < K; k++) for (let i = 0; i <= NA; i++) { const a = (i / NA * 2 - 1) * CRY.half; for (const v of [0, 1]) { p.push(Math.sin(a), 0, Math.cos(a)); r.push(k / K, v, 0); } if (i) { const q = p.length / 3 - 4; ix.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
    for (let j = 0; j <= 10; j++) for (let i = 0; i <= NA; i++) { const a = (i / NA * 2 - 1) * CRY.half; p.push(Math.sin(a), 0, Math.cos(a)); r.push(j / 10, 0, 1); if (i && j) { const q = p.length / 3 - 1, w = q - NA - 1; ix.push(w - 1, q - 1, w, w, q - 1, q); } }
    const g = (CRYG = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(r, 3)); g.setIndex(ix); return g;
  }

  // ================================================================ the body: its joints, all of them straight on the root but for the pieces of the tangle
  const joint = (par, x, y, z, order) => { const g = new THREE.Group(); g.position.set(x || 0, y || 0, z || 0); if (order) g.rotation.order = order; par.add(g); return g; };
  function buildBody(root) {
    const M = makeMats(), J = { M, root }, MG = massGeo(), hang = (j, g, m, shade) => { const o = new THREE.Mesh(g, m); o.castShadow = shade !== false; o.receiveShadow = shade !== false; j.add(o); return o; };
    J.mass = joint(root, 0, 7.3, 0, 'YXZ'); J.hip = joint(root, 0, 4.4, 0, 'YXZ'); hang(J.hip, hipGeo(), M.wire);
    J.shell = {}; for (const [k, x] of [['dl', -DH], ['dr', DH], ['back', 0], ['top', 0], ['bot', 0]]) { J.shell[k] = joint(J.mass, x, 0, 0); hang(J.shell[k], MG[k], M.wire); } J.core = hang(J.shell.back, MG.core, M.core); J.linL = hang(J.shell.dl, MG.linl, M.core); J.linR = hang(J.shell.dr, MG.linr, M.core);
    J.lampJ = joint(J.mass, 0, -0.06, 0.3); J.bulb = hang(J.lampJ, MG.fil, M.lamp, false); hang(J.lampJ, MG.nest, M.wire, false); J.halo = hang(J.lampJ, haloGeo(), M.halo, false); J.halo.position.z = 0.12; J.halo.renderOrder = 6;
    J.arm = {}; for (const k of AK) J.arm[k] = { el: joint(root), hand: joint(root), g: joint(root) }; J.leg = {}; for (const k of LK2) J.leg[k] = { kn: joint(root), ft: joint(root) };
    // the limbs: one shape, its bones written straight into the skeleton's table in the root's own space (rigUp)
    const bones = [], inv = []; for (let i = 0; i < NB; i++) { bones.push(new THREE.Bone()); inv.push(new THREE.Matrix4()); }
    const sk = (J.sk = new THREE.Skeleton(bones, inv)), rig = (J.rig = new THREE.SkinnedMesh(limbGeo(), M.limb)); sk.update = function () { if (this.boneTexture && this.fresh) { this.fresh = false; this.boneTexture.needsUpdate = true; } };
    rig.bindMode = 'detached'; rig.bind(sk, new THREE.Matrix4()); rig.frustumCulled = false; rig.castShadow = rig.receiveShadow = true; root.add(rig); J.F = new Float32Array(NB * 3); J.ref = {}; J.thin = {}; for (const k in LB) { J.ref[k] = [1, 0, 0]; J.thin[k] = 1; }
    rig.applyBoneTransform = function (i, v) { const a = this.geometry.attributes, B = this.skeleton.boneMatrices, x = v.x, y = v.y, z = v.z; v.set(0, 0, 0); for (let k = 0; k < 2; k++) { const w = k ? a.skinWeight.getY(i) : a.skinWeight.getX(i), o = (k ? a.skinIndex.getY(i) : a.skinIndex.getX(i)) * 16; if (w) { v.x += w * (B[o] * x + B[o + 4] * y + B[o + 8] * z + B[o + 12]); v.y += w * (B[o + 1] * x + B[o + 5] * y + B[o + 9] * z + B[o + 13]); v.z += w * (B[o + 2] * x + B[o + 6] * y + B[o + 10] * z + B[o + 14]); } } return v; };
    rig.computeBoundingBox = function () { const b = this.boundingBox || (this.boundingBox = new THREE.Box3()), F = J.F; b.makeEmpty(); for (let i = 0; i < NB; i++) if (J.thin[OWN[i]] > 0.05) b.expandByPoint(V(F[i * 3], F[i * 3 + 1], F[i * 3 + 2])); b.expandByScalar(0.15); };
    rig.computeBoundingSphere = function () { const s = this.boundingSphere || (this.boundingSphere = new THREE.Sphere()); this.computeBoundingBox(); this.boundingBox.getBoundingSphere(s); };
    // what it throws, lays and lets out
    J.fly = []; for (let i = 0; i < BUNDLES; i++) { const j = joint(root); hang(j, bunGeo(), M.wire); j.visible = false; J.fly.push(j); }
    J.tile = []; for (let i = 0; i < BOARDS; i++) { const j = joint(root); hang(j, tileGeo(), M.tile); j.visible = false; J.tile.push(j); }
    J.wire = []; for (let i = 0; i < LANES * SETS; i++) { const j = joint(root), m = hang(j, laneGeo(), M.lash, true); m.frustumCulled = false; j.visible = false; J.wire.push(j); }
    J.cry = joint(root); J.cry.visible = false; { const m = hang(J.cry, cryGeo(), M.cry, false); m.frustumCulled = false; m.renderOrder = 7; }
    J.sig = joint(root); J.sig2 = joint(root); J.sig3 = joint(root); // (signals: no shape. sig [light, how hard it creaks, -], sig2 [shriek, how far it has come apart, light out], sig3 [stir, flicker, twitch])
    applyVariant(J, 0); return J;
  }
  let HALOG = null; const haloGeo = () => HALOG || (HALOG = new THREE.PlaneGeometry(2.1, 1.9));
  const OWN = []; for (const k in LB) for (let i = 0; i < LB[k].n; i++) OWN[LB[k].i + i] = k;
  function applyVariant(J, k) { const v = VARS[(k | 0) % VARS.length], M = J.M; J.v = v; for (const n of ['wire', 'limb', 'lash']) { M[n].color.set(v.skin); M[n].userData.u.uMet.value.setRGB(...v.metal); } M.lampC.set(v.light); M.halo.color.set(v.glow); M.cry.color.set(v.glow); rimOf(J, 0.45, 0.42, 0.33); }
  // its edges take the light of the place it stands in, and never so little that it is lost against a dark wall
  function rimOf(J, r, g, b) { const q = J.v.rim, k = clamp((r + g + b) / 3 * 0.62, 0.17, 0.55), m = Math.max(0.05, (r + g + b) / 3); for (const n of ['wire', 'limb', 'lash']) { const e = n === 'lash' ? k * 0.45 : k; J.M[n].userData.u.uRim.value.setRGB(q[0] * e * lerp(1, r / m, 0.5), q[1] * e * lerp(1, g / m, 0.5), q[2] * e * lerp(1, b / m, 0.5)); } }

  // ================================================================ the bones, from the joints
  const t0 = V(), t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), V0 = V(), bx = V(), by = V(), bz = V(), RX = V(1, 0, 0), mB = new THREE.Matrix4();
  const mix3 = (o, a, b, t) => o.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
  const put = (J, i, v) => { J.F[i * 3] = v.x; J.F[i * 3 + 1] = v.y; J.F[i * 3 + 2] = v.z; }, getF = (J, i, o) => o.set(J.F[i * 3], J.F[i * 3 + 1], J.F[i * 3 + 2]);
  const bez2 = (o, a, q, b, t) => { const u = 1 - t; return o.set(u * u * a.x + 2 * u * t * q.x + t * t * b.x, u * u * a.y + 2 * u * t * q.y + t * t * b.y, u * u * a.z + 2 * u * t * q.z + t * t * b.z); };
  // two lengths with the corner between them rounded; q: where the first one is drawn out toward (a hip that goes sideways before it goes down)
  function chain(J, lb, a, b, S, E, W, q) {
    const w = Math.min(0.36, a * 0.4, b * 0.4), first = (o, t) => (q ? bez2(o, S, q, E, t) : mix3(o, S, E, t));
    for (let i = 0; i < lb.n; i++) { const y = lb.ys[i]; if (y <= a - w) first(t0, y / a); else if (y >= a + w) mix3(t0, E, W, (y - a) / b); else { first(t1, (a - w) / a); mix3(t2, E, W, w / b); bez2(t0, t1, E, t2, (y - a + w) / (2 * w)); } put(J, lb.i + i, t0); }
  }
  // an arm let out: shoulder to floor to where its hand has got to, its bones shared out over all of that, snaking from side to side by amp
  function snake(J, lb, S, E, W, amp) {
    const l1 = Math.max(0.01, S.distanceTo(E)), l2 = Math.max(0.01, E.distanceTo(W)), L = l1 + l2, dx = (W.x - E.x) / l2, dz = (W.z - E.z) / l2;
    for (let i = 0; i < lb.n; i++) { const t = lb.ys[i] / lb.L, s = t * L; if (s < l1) mix3(t0, S, E, s / l1); else mix3(t0, E, W, (s - l1) / l2); const q = clamp((s - l1 * 0.7) / 3, 0, 1) * clamp((L - s) / 2, 0, 1), o = Math.sin(s * 0.92) * amp * q; t0.x += dz * o; t0.z -= dx * o; t0.y += q * 0.12 * Math.sin(s * 1.7); put(J, lb.i + i, t0); }
  }
  // the claws of a hand, or the hooks of a foot: from the frame of it (bx, by along it, bz the way they close)
  // (fl: they take the floor: what would go through it lies along it)
  function claw(J, lb, at, sp, angle, fl) {
    mix3(t1, by, bx, 0).multiplyScalar(Math.cos(sp)).addScaledVector(bx, Math.sin(sp)); t0.copy(at); if (fl && t0.y < 0.06) t0.y = 0.06; put(J, lb.i, t0); const st = lb.L / (lb.n - 1);
    for (let i = 1; i < lb.n; i++) {
      const a = angle(i - 1), x = t0.x, y = t0.y, z = t0.z; t0.addScaledVector(t1, Math.cos(a) * st).addScaledVector(bz, Math.sin(a) * st);
      if (fl && t0.y < 0.05) { let hx = t0.x - x, hz = t0.z - z, h = Math.hypot(hx, hz); if (h < 0.02) { hx = bz.x + 1e-3; hz = bz.z; h = Math.hypot(hx, hz); } const dy = clamp(0.05 - y, -st, st), q = Math.sqrt(Math.max(0, st * st - dy * dy)) / h; t0.set(x + hx * q, 0.05, z + hz * q); }
      put(J, lb.i + i, t0);
    }
  }
  function rigUp(J) {
    J.mass.updateMatrix(); J.hip.updateMatrix(); const mm = J.mass.matrix, hm = J.hip.matrix, setRef = (k, v) => { const r = J.ref[k]; r[0] = v.x; r[1] = v.y; r[2] = v.z; };
    for (const k of AK) {
      const A = J.arm[k], D = ARM[k], g = A.g.position.z, S = t3.set(...SH[k]).applyMatrix4(mm), E = t4.copy(A.el.position), W = t5.copy(A.hand.position), th = k === 'l' || k === 'r' ? 1 : clamp(g * 2.5, 0, 1);
      J.thin['arm' + k] = J.thin['hand' + k] = th; CLAW[k].forEach((c, i) => { J.thin['claw' + k + i] = th; }); if (g < 1) { mix3(E, S, E, g); mix3(W, S, W, g); }
      if (g > 1) snake(J, LB['arm' + k], S, E, W, g - 1); else chain(J, LB['arm' + k], D.a, D.b, S, E, W); setRef('arm' + k, RX);
      mB.makeRotationFromQuaternion(A.hand.quaternion); mB.extractBasis(bx, by, bz); put(J, LB['hand' + k].i, W); setRef('hand' + k, bx); J.hy = J.hy || {}; (J.hy[k] = J.hy[k] || V()).copy(by);
      const c = A.g.position.x, s = A.g.position.y; CLAW[k].forEach((q, i) => { t2.copy(W).addScaledVector(by, q.y !== undefined ? q.y : D.palm).addScaledVector(bx, q.x); claw(J, LB['claw' + k + i], t2, q.sp * (0.2 + 1.25 * s), (n) => (lerp(0.02, 0.45, c) + lerp(0.15, 0.62, c) * n + (n === 3 ? 0.25 : 0)) * q.w, true); setRef('claw' + k + i, bx); });
    }
    t3.set(...PEL).applyMatrix4(hm);
    for (const k of LK2) {
      const A = J.leg[k], D = LEG[k], K = A.kn.position, F = A.ft.position; t4.set(lerp(t3.x, K.x, 0.66), lerp(t3.y, K.y, 0.02) + 0.06, lerp(t3.z, K.z, 0.5)); V0.copy(t4); t5.copy(t3); chain(J, LB['leg' + k], D.a, D.b, t5, K, F, V0); setRef('leg' + k, RX);
      mB.makeRotationFromQuaternion(A.ft.quaternion); mB.extractBasis(bx, by, bz); TOE.forEach((c, i) => { t2.copy(F).addScaledVector(by, c.y); if (c.sg < 0) { bz.set(-0.2 * bz.x, 0, -1); bz.addScaledVector(by, -bz.dot(by)).normalize(); bx.crossVectors(by, bz); } claw(J, LB['toe' + k + i], t2, 0, (n) => c.th[n]); setRef('toe' + k + i, bx); });
    }
    // the spine: off the way the tangle hangs, into the way the hip stands
    { const S = LB.spine, P0 = t1.set(...NECK).applyMatrix4(mm), P3 = t2.set(...HTOP).applyMatrix4(hm), d = P0.distanceTo(P3) * 0.36, me = mm.elements, he = hm.elements; t3.set(P0.x - me[4] * d, P0.y - me[5] * d, P0.z - me[6] * d); t4.set(P3.x + he[4] * d, P3.y + he[5] * d, P3.z + he[6] * d);
      for (let i = 0; i < S.n; i++) { const t = S.ys[i] / S.L, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t; put(J, S.i + i, t0.set(P0.x * a + t3.x * b + t4.x * c + P3.x * e, P0.y * a + t3.y * b + t4.y * c + P3.y * e, P0.z * a + t3.z * b + t4.z * c + P3.z * e)); } const r = J.ref.spine; r[0] = lerp(me[0], he[0], 0.5); r[1] = lerp(me[1], he[1], 0.5); r[2] = lerp(me[2], he[2], 0.5); }
    skinUp(J);
  }
  // from where the bones stand (J.F) to the table the shape is bent by
  function skinUp(J) {
    const B = J.sk.boneMatrices, F = J.F;
    for (const k in LB) {
      const L = LB[k], r = J.ref[k], w = J.thin[k];
      for (let i = 0; i < L.n; i++) {
        const o = (L.i + i) * 16, c = (L.i + i) * 3;
        if (L.n === 1) by.copy(J.hy[k.slice(4)]); else { const a = (L.i + Math.max(0, i - 1)) * 3, b = (L.i + Math.min(L.n - 1, i + 1)) * 3; by.set(F[b] - F[a], F[b + 1] - F[a + 1], F[b + 2] - F[a + 2]); if (by.lengthSq() < 1e-8) by.set(0, -1, 0); else by.normalize(); }
        const d = by.x * r[0] + by.y * r[1] + by.z * r[2]; bx.set(r[0] - by.x * d, r[1] - by.y * d, r[2] - by.z * d); let l = bx.length();
        if (l < 0.4) { const q = 0.4 - l, e = by.z; bx.x -= by.x * e * q * 2; bx.y -= by.y * e * q * 2; bx.z += (1 - by.z * e) * q * 2; l = bx.length(); if (l < 1e-3) { bx.set(by.y, -by.x, 0); l = bx.length() || 1; } }
        bx.multiplyScalar(1 / l); bz.crossVectors(bx, by); const y = L.ys[i];
        B[o] = bx.x * w; B[o + 1] = bx.y * w; B[o + 2] = bx.z * w; B[o + 3] = 0; B[o + 4] = by.x; B[o + 5] = by.y; B[o + 6] = by.z; B[o + 7] = 0; B[o + 8] = bz.x * w; B[o + 9] = bz.y * w; B[o + 10] = bz.z * w; B[o + 11] = 0; B[o + 12] = F[c] - by.x * y; B[o + 13] = F[c + 1] - by.y * y; B[o + 14] = F[c + 2] - by.z * y; B[o + 15] = 1;
      }
    }
    J.sk.fresh = true;
  }

  // ================================================================ a pose, set on the joints
  // m: the tangle (where, pitch p, turn w, roll r), h: the hip, op: how far it is torn open, cr: on all fours. A hand (l r c d): x y z, p a the way
  // it points (p: 0 straight down, up to PI; a: round from ahead), k: how much of that is simply on along the forearm, c: its claws shut, s: spread
  const REST = {
    mx: -0.08, my: 7.3, mz: 0, mp: 0.05, mw: 0, mr: -0.05, hx: 0.02, hy: 4.42, hz: -0.05, hp: 0, hw: 0, hr: 0.03, op: 0, cr: 0, nt: 1,
    lx: -4.3, ly: 1.62, lz: 1.35, lp: 0.62, la: -0.35, lk: 0.2, lc: 0.2, ls: 0.4,
    rx: 3.7, ry: 2.4, rz: 0.8, rp: 1.22, ra: 1.4, rk: 0.1, rc: 0.05, rs: 0,
    cx: 1.0, cy: 10.3, cz: 0.9, cp: 1.25, ca: -0.35, ck: 0, cc: 0.35, cs: 0.8, dx: -1.6, dy: 3.8, dz: 1.5, dp: 0.2, da: 0, dk: 0.7, dc: 0.5, ds: 0.5,
  };
  const CRAWL = { my: 3.55, mz: 1.75, mp: 0.34, mr: 0, hy: 3.15, hz: -1.15, hp: 0.95, hr: 0, cr: 1, lx: -3.1, ly: 1.05, lz: 3.6, lp: 0.35, la: -0.4, lk: 0.2, lc: 0.5, rx: 2.9, ry: 1.15, rz: 3.2, rp: 0.7, ra: 0.5, rk: 0.1, rc: 0.4, cx: 3.1, cy: 1.15, cz: 0.9, cp: 0.3, ca: 0.8, ck: 0.3, cc: 0.4, cs: 0.7, dx: -2.9, dy: 1.1, dz: 1.2, ds: 0.8 };
  // far off, and before it has been seen: drawn up to its full height, its arms hung straight down
  const TALL = { mx: -0.05, my: 8.05, mp: 0.02, mr: -0.02, hy: 4.35, lx: -3.05, ly: 1.5, lz: 0.6, lp: 0.2, rx: 2.35, ry: 2.25, rz: 0.3, rp: 0.25, ra: 1.2 };
  // what it takes a blow from once it has come apart: between standing and all fours
  const HALF = { my: 5.6, mz: 0.9, mp: 0.3, hy: 3.6, hz: -0.5, hp: 0.4, cr: 0.5, cx: 2.6, cy: 1.2, cz: 0.8, dx: -2.6, dy: 1.2, dz: 1.0 };
  const TURNED = 2.45, CLINGZ = 1.45;
  const WIRE = { gap: 3.6, wid: 1.5, half: 13 }; // (the lines under the floor: how far apart, how wide each strikes, how far to either side of you they run)
  const KEYS = Object.keys(REST), HANDK = new Set(['lx', 'ly', 'lz', 'rx', 'ry', 'rz', 'cx', 'cy', 'cz', 'dx', 'dy', 'dz']);
  const FOOT0 = [{ x: -1.42, z: 0.15 }, { x: 1.05, z: -0.15 }];
  // (which way an elbow goes: hanging at rest, in a blow, on all fours)
  const POLE0 = { l: V(0.5, 0.1, 0.35), r: V(-0.85, -0.2, 0.15), c: V(0.6, 0.5, -0.8), d: V(-0.8, 0.5, 0.3) }, POLE = { l: V(-0.7, 0.25, -0.45), r: V(0.75, 0.25, -0.45), c: V(0.6, 0.5, -0.8), d: V(-0.8, 0.5, 0.3) }, POLEC = { l: V(-0.8, 0.75, -0.2), r: V(0.8, 0.75, -0.2), c: V(0.7, 0.8, -0.3), d: V(-0.7, 0.8, -0.3) }, PALM = { l: V(0.45, -0.1, 0.9), r: V(-0.2, -0.75, 0.6), c: V(0.1, -0.3, 0.9), d: V(0.2, -0.3, 0.9) };
  // a bend between S and W of lengths a and b, out toward pole; what is too far to reach is reached all the same: it is drawn out thin
  function elbow(o, S, W, a, b, pole) { const D = t1.copy(W).sub(S), d0 = D.length() || 1e-3; D.multiplyScalar(1 / d0); if (d0 >= a + b - 0.01) return o.copy(S).addScaledVector(D, d0 * a / (a + b)); const d = Math.max(d0, Math.abs(a - b) + 0.02), x = clamp((a * a + d * d - b * b) / (2 * d), -a, a), h = Math.sqrt(Math.max(0, a * a - x * x)); t2.copy(pole).addScaledVector(D, -pole.dot(D)); if (t2.lengthSq() < 1e-4) t2.set(1, 0, 0).addScaledVector(D, -D.x); t2.normalize(); return o.copy(S).addScaledVector(D, x * (d0 < d ? d0 / d : 1)).addScaledVector(t2, h); }
  const frameQ = (q, y, z) => { bx.crossVectors(y, z); if (bx.lengthSq() < 1e-5) bx.set(1, 0, 0).addScaledVector(y, -y.x); bx.normalize(); bz.crossVectors(bx, y); mB.makeBasis(bx, y, bz); return q.setFromRotationMatrix(mB); };
  const hE = V(), hS = V(), hD = V(), hP = V();
  // F: the two feet, about the root (x y z, up: off the floor). O: { l: { e, w, d } }: an arm laid out by hand (its elbow, its wrist, the way it points); grow: the late arms
  function poseJ(J, A, F, jy, O, grow) {
    J.mass.position.set(A.mx, A.my + jy, A.mz); J.mass.rotation.set(A.mp, A.mw, A.mr); J.hip.position.set(A.hx, A.hy + jy, A.hz); J.hip.rotation.set(A.hp, A.hw, A.hr); J.mass.updateMatrix(); J.hip.updateMatrix(); const S = J.shell, op = clamp(A.op, 0, 1.2);
    S.dl.rotation.set(0.1 * op, -1.25 * op, 0.12 * op); S.dr.rotation.set(-0.08 * op, 1.2 * op, -0.16 * op); S.dl.position.x = -DH - 0.3 * op; S.dr.position.x = DH + 0.3 * op; S.top.rotation.x = -0.42 * op; S.top.position.y = 0.14 * op; S.bot.rotation.x = 0.3 * op; S.bot.position.y = -0.05 * op;
    for (const k of AK) {
      const R = J.arm[k], D = ARM[k], q = O && O[k], sh = hS.set(...SH[k]).applyMatrix4(J.mass.matrix);
      if (q) { R.el.position.copy(q.e); R.hand.position.copy(q.w); hD.copy(q.d); } else {
        R.hand.position.set(A[k + 'x'], A[k + 'y'] + jy, A[k + 'z']); hP.copy(POLE[k]).lerp(POLE0[k], clamp(A.nt, 0, 1)).lerp(POLEC[k], clamp(A.cr, 0, 1)); elbow(R.el.position, sh, R.hand.position, D.a, D.b, hP); hD.copy(R.hand.position).sub(R.el.position).normalize();
        const p = A[k + 'p'], a = A[k + 'a'], u = clamp(A[k + 'k'], 0, 1); hD.multiplyScalar(u); hD.x += Math.sin(a) * Math.sin(p) * (1 - u); hD.y -= Math.cos(p) * (1 - u); hD.z += Math.cos(a) * Math.sin(p) * (1 - u); if (hD.lengthSq() < 1e-4) hD.set(0, -1, 0); hD.normalize();
      }
      frameQ(R.hand.quaternion, hD, q && q.p ? q.p : PALM[k]); R.g.position.set(clamp(A[k + 'c'], 0, 1.2), clamp(A[k + 's'], 0, 1.4), q && q.g ? q.g : k === 'c' ? grow[0] : k === 'd' ? grow[1] : 1);
    }
    LK2.forEach((k, i) => {
      const L = J.leg[k], D = LEG[k], f = F[i], s = i ? 1 : -1; hS.set(...PEL).applyMatrix4(J.hip.matrix); L.ft.position.set(f.x, f.y + ANK, f.z); hP.set(s * 1.0, 0.25 + 0.5 * A.cr, 0.35 - 0.5 * A.cr); elbow(L.kn.position, hS, L.ft.position, D.a, D.b, hP);
      hD.set(-s * 0.05, -1, f.up ? -0.5 : 0).normalize(); hE.set(s * 0.9, 0, 0.45); frameQ(L.ft.quaternion, hD, hE);
    });
  }

  // ================================================================ its sounds: wire drawn tight, hooks on a floor, metal that cries out (sent to the others with the foes' own: foemoves.js MV.S)
  function sounds() {
    const S = G.FoeMoves && G.FoeMoves.S; if (!S || S.brHook) return;
    const ring = (k, t, f, g, d) => { for (const [m, q] of [[1, 1], [1.83, 0.55], [2.71, 0.4], [4.07, 0.22]]) k.tn({ t, f0: k.vr(f * m, 0.02), f1: f * m * 0.985, g: g * q, d: d * (1.2 - 0.18 * m) }); };
    // (a cable taking a load: it gives in small jerks, each a little higher than the last)
    S.brCreak = (pos, d) => G.sfx.make(pos, d || 0.8, 0.75, (k) => { let t = k.t; const f = k.vr(150, 0.2), n = Math.round((d || 0.8) * 24); for (let i = 0; i < n; i++) { t += k.vr(0.02 + 0.03 * Math.abs(Math.sin(i * 0.37)), 0.5); const q = f * (3.4 + i * 0.16); k.nz({ t, f: [['bandpass', q, 14]], g: 2.6, d: 0.026 }); k.nz({ t, f: [['bandpass', q * 2.3, 10]], g: 1.3, d: 0.018 }); if (i % 3 === 0) k.tn({ t, f0: f * (1 + i * 0.025), f1: f * 0.92, g: 0.3, d: 0.035, type: 'sawtooth', lp: 900 }); } });
    // (hooks drawn over the floor)
    S.brScrape = (pos, d) => { d = d || 0.45; return G.sfx.make(pos, d, 0.65, (k) => { const n = Math.round(d * 46); for (let i = 0; i < n; i++) { const q = i / n; k.nz({ t: k.t + q * d + Math.random() * 0.012, f: [['bandpass', k.vr(2300 - 700 * q, 0.12), 3.2]], g: (0.6 + 1.0 * Math.random()) * Math.sin(Math.PI * Math.min(1, q * 1.2 + 0.12)), d: 0.02 }); } const f = k.vr(1650, 0.12); k.tn({ f0: f, f1: f * 0.86, g: 0.05, a: d * 0.2, d: d * 0.8, type: 'triangle' }); k.nz({ buf: 'brown', f: [['lowpass', 380]], g: 0.16, a: d * 0.2, d: d * 0.8 }); }); };
    // (a hook set down with weight on it)
    S.brHook = (pos, h) => G.sfx.make(pos, 0.45, h ? 1.0 : 0.7, (k) => { k.tn({ f0: h ? 130 : 170, f1: 52, g: h ? 0.75 : 0.45, d: h ? 0.16 : 0.1 }); k.nz({ f: [['bandpass', 1700, 1.6]], g: 0.5, d: 0.03 }); k.nz({ buf: 'pink', f: [['bandpass', 620, 0.9]], g: 0.45, d: 0.08 }); ring(k, k.t + 0.004, k.vr(430, 0.14), h ? 0.1 : 0.06, 0.22); });
    // (a line let go of under load: the crack, and the note it is left on)
    S.brSnap = (pos, big) => G.sfx.make(pos, 0.7, big ? 1.0 : 0.8, (k) => { k.nz({ f: [['highpass', 1500]], g: 1.0, d: 0.02 }); k.nz({ t: k.t + 0.004, buf: 'pink', f: [['bandpass', 980, 0.8]], g: 0.7, d: 0.07 }); if (big) k.tn({ f0: 160, f1: 48, g: 0.55, d: 0.15 }); const f = k.vr(240, 0.2); k.tn({ t: k.t + 0.01, f0: f * 2.2, f1: f, fd: 0.08, g: 0.16, d: 0.42, type: 'sawtooth', lp: 1800 }); ring(k, k.t + 0.012, k.vr(760, 0.15), 0.05, 0.3); });
    // (several of them drawn tight together, up to d)
    S.brTaut = (pos, d) => { d = d || 0.8; return G.sfx.make(pos, d, 0.7, (k) => { for (const [f, g] of [[74, 0.24], [111, 0.16], [167, 0.1]]) k.tn({ f0: f, f1: f * 2.1, fd: d, g, a: d * 0.7, d: d * 0.3, type: 'sawtooth', lp: 1300 }); let t = k.t; for (let i = 0; i < 16; i++) { t += d / 20 * (1.4 - i * 0.05); k.nz({ t, f: [['bandpass', 1100 + i * 130, 12]], g: 0.3, d: 0.018 }); } }); };
    S.brSlack = (pos) => G.sfx.make(pos, 0.9, 0.8, (k) => { for (let i = 0; i < 11; i++) { const t = k.t + Math.pow(Math.random(), 1.3) * 0.6; k.nz({ t, buf: 'pink', f: [['bandpass', k.vr(900, 0.5), 1.4]], g: 0.9, d: 0.05 }); if (i % 2) k.tn({ t, f0: k.vr(150, 0.3), f1: 70, g: 0.26, d: 0.06 }); if (i % 3 === 0) ring(k, t, k.vr(520, 0.4), 0.07, 0.16); } });
    // (its cry: sheets of metal dragged over each other, with something of a throat in it)
    S.brShriek = (pos, d) => { d = d || 1.2; return G.sfx.make(pos, d, 1.0, (k) => { for (const [f, g] of [[610, 0.17], [927, 0.2], [1412, 0.17], [2230, 0.12], [3110, 0.07]]) { const n = Math.round(d * 10); for (let i = 0; i < n; i++) { const q = i / n, w = k.vr(f * (1 + 0.16 * Math.sin(q * 9 + f)), 0.05); k.tn({ t: k.t + q * d, f0: w, f1: w * k.vr(1.05, 0.08), g: g * Math.sin(Math.PI * Math.min(1, q * 1.5 + 0.12)), a: 0.012, d: d / n * 1.3, type: 'sawtooth', lp: 5200 }); } } k.nz({ f: [['bandpass', 2700, 1.4, 1700, d]], g: 0.9, a: 0.08, d: d * 0.9 }); k.tn({ f0: 96, f1: 61, g: 0.26, a: 0.05, d: d * 0.9, type: 'sawtooth', lp: 420 }); }); };
    // (somebody calling from another room, very nearly)
    S.brCall = (pos) => G.sfx.make(pos, 1.5, 0.6, (k) => { for (const [t0, f, l] of [[0, 172, 0.34], [0.46, 208, 0.62]]) { const n = Math.round(l * 22); for (let i = 0; i < n; i++) { const q = i / n, w = f * (1 + 0.1 * Math.sin(q * 3) - 0.18 * q * q); k.tn({ t: k.t + t0 + q * l, f0: w, f1: w * 0.995, g: 0.36 * Math.sin(Math.PI * Math.min(1, q + 0.12)), a: 0.008, d: l / n * 1.25, type: 'sawtooth', lp: 720 + 360 * Math.sin(q * 3) }); } k.nz({ t: k.t + t0, f: [['bandpass', 1150, 5]], g: 0.18, a: 0.05, d: l }); } });
    S.brStart = (pos) => G.sfx.make(pos, 1.0, 0.8, (k) => { for (const [t, g] of [[0, 1], [0.16, 0.6], [0.42, 0.8]]) { k.tn({ t: k.t + t, f0: k.vr(3300, 0.05), f1: 3100, g: 0.1 * g, d: 0.05 }); k.nz({ t: k.t + t, f: [['bandpass', 4800, 5]], g: 0.35 * g, d: 0.02 }); k.tn({ t: k.t + t + 0.01, f0: 100, f1: 100, g: 0.25 * g, d: 0.09, type: 'sawtooth' }); } k.tn({ t: k.t + 0.5, f0: 100, f1: 100, g: 0.22, a: 0.1, d: 0.5, type: 'sawtooth' }); });
    S.brGlass = (pos) => G.sfx.make(pos, 0.7, 0.9, (k) => { k.nz({ f: [['highpass', 2600]], g: 0.9, d: 0.05 }); k.tn({ f0: 190, f1: 70, g: 0.4, d: 0.09 }); for (let i = 0; i < 14; i++) { const t = k.t + 0.02 + Math.pow(Math.random(), 1.5) * 0.5, f = k.vr(5200, 0.35); k.tn({ t, f0: f, f1: f * 0.98, g: 0.06 + Math.random() * 0.08, d: k.vr(0.05, 0.5) }); } });
    S.brBoard = (pos) => G.sfx.make(pos, 0.45, 1.0, (k) => { k.nz({ f: [['highpass', 1200]], g: 0.9, d: 0.022 }); k.nz({ t: k.t + 0.004, buf: 'pink', f: [['bandpass', 900, 0.8]], g: 0.8, d: 0.1 }); k.tn({ f0: 150, f1: 50, g: 0.45, d: 0.12 }); for (let i = 0; i < 5; i++) k.nz({ t: k.t + 0.05 + Math.random() * 0.2, f: [['bandpass', k.vr(2100, 0.4), 2]], g: 0.2, d: 0.02 }); });
  }

  // ================================================================ the guardian
  function setup() {
    const BS = G.bosses, U = G.U; if (!BS || !BS.Boss || BS.CLS[ID]) return;
    sounds();
    const Pl = () => G.player, C = () => G.combat, FX = () => G.fx, VX = () => G.vfx;
    const sfx = (fn, ...a) => { try { if (G.sfx[fn]) G.sfx[fn](...a); } catch (e) { /* no sound */ } };
    const snd = (name, pos, ...a) => sfx('foeMove', name, pos, ...a);
    const T0 = V(), T1 = V(), T2 = V(), T3 = V(), T4 = V(), T5 = V(), T6 = V(), T7 = V(), T8 = V(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), E0 = new THREE.Euler(), UP = V(0, 1, 0), DUST = 0x9a8648, LENS = 0xfff0c8;
    const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
    const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, easeIn = (x) => { x = clamp(x, 0, 1); return x * x; };
    const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    const segDist = (px, pz, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-6, t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / l2, 0, 1); return Math.hypot(px - (a.x + dx * t), pz - (a.z + dz * t)); };
    // the ways it stands: far off, drawn up to its full height with its arms hung down; in reach, bowed and spread; come apart, on all fours;
    // struck down; round a pillar (h: half as wide as the pillar is)
    const TALLP = Object.assign({}, REST, TALL), ALL4 = Object.assign({}, REST, CRAWL, { nt: 0 });
    const DOWN = { my: 3.1, mz: 1.5, mp: 0.72, mr: 0.14, mw: 0.1, hy: 2.35, hz: -0.7, hp: 0.55, hr: -0.08, op: 0.5, nt: 0, lx: -3.3, ly: 0.55, lz: 3.3, lp: 1.35, la: -0.3, lk: 0.1, lc: 0.05, ls: 0.9, rx: 2.8, ry: 0.6, rz: 3.0, rp: 1.4, ra: 0.5, rk: 0.1, rc: 0, rs: 0.5, cx: 2.2, cy: 0.5, cz: 1.6, dx: -2.0, dy: 0.5, dz: 2.0 };
    const REACH = CLINGZ;
    const clingPose = (T, h) => Object.assign(T, { mx: 0, my: 7.3, mz: -0.1, mp: 0.12, mr: 0.05, mw: 0, hx: 0, hy: 4.5, hz: -0.35, hp: -0.1, hr: 0, op: 0, cr: 0.6, nt: 0, lx: -(h + 0.16), ly: 8.9, lz: REACH + 0.2, lp: PI / 2, la: 0.12, lk: 0, lc: 0.35, ls: 0.7, rx: h + 0.16, ry: 6.5, rz: REACH + 0.1, rp: PI / 2 + 0.1, ra: -0.12, rk: 0, rc: 0.25, rs: 0.3, cx: h + 0.2, cy: 4.0, cz: REACH + 0.1, cp: PI / 2, ca: 0, ck: 0, dx: -(h + 0.2), dy: 4.6, dz: REACH + 0.1, dp: PI / 2, da: 0, dk: 0 });

    // where along the limbs what a shot hits sits: [bone, the next, how far to it, its size, whose arm it is, part]
    const HITS = []; {
      const on = (k, step, r, who, from) => { const b = LB[k], y = b.ys; for (let s = from === undefined ? step * 0.5 : from; s <= b.L; s += step) { let j = 0; while (j < b.n - 2 && s > y[j + 1]) j++; HITS.push([b.i + j, b.i + j + 1, clamp((s - y[j]) / (y[j + 1] - y[j]), 0, 1), r, who]); } };
      on('spine', 0.6, 0.34); for (const k of LK2) on('leg' + k, 0.56, 0.32); on('arml', 0.58, 0.3); on('armr', 0.58, 0.31); on('clawl0', 0.7, 0.26, undefined, 0.35); on('clawr0', 0.6, 0.34, undefined, 0); on('armc', 0.6, 0.28, 'c'); on('armd', 0.6, 0.28, 'd');
    }

    class Lodger extends BS.Boss {
      constructor(def, level, world) {
        super(def, level, world);
        this.maxHp = Math.round(NUM.hp * this.hpScale); this.hp = this.maxHp; this.gates = [NUM.p2, NUM.p3];
        this.bloodColor = 0x15120e;
        this.S = { radius: NUM.radius, speed: NUM.speed, stride: 3, attacks: ATTACKS };
        const J = (this.J = buildBody(this.root)); J.height = 8.8; J.anim = (b, dt) => { b.t += dt; b._dt = dt; b.idlePose(); b.animate(dt); b.updateHits(); };
        this.real = typeof world.query === 'function';
        this.variant = 0; this.pos.set(world.arenaCenter.x, 0, world.arenaCenter.z - 8); this.yaw = this.real ? TURNED : 0;
        // what a shot hits: the tangle (its upper part counts for the head), the hip; a row of small ones along every limb (updateHits); and the light, a part of its own
        const H = [
          { n: J.mass, r: 0.9, part: 'body', o: V(0, -0.1, -0.1) }, { n: J.mass, r: 0.82, part: 'body', o: V(-0.82, -0.02, 0) }, { n: J.mass, r: 0.82, part: 'body', o: V(0.82, -0.12, 0) }, { n: J.mass, r: 0.6, part: 'body', o: V(0, -0.72, 0) },
          { n: J.mass, r: 0.78, part: 'head', o: V(-0.1, 0.52, 0.05) }, { n: J.hip, r: 0.56, part: 'body', o: V(0.02, 0, 0) }, { n: J.hip, r: 0.32, part: 'leg', o: V(-0.95, 0, 0) },
        ];
        this.nH = H.length; for (const q of HITS) H.push({ r: q[3], part: 'leg' });
        this.main = this.part({ name: def.name, hitW: H, blood: this.bloodColor, radius: NUM.radius, height: 8 });
        this.main.dmgMul = (info) => this.dmgMulOf(info);
        const lh = Math.round(this.maxHp * NUM.lampHp);
        this.lamp = this.part({ name: '塊の奥の明かり', shared: false, hp: lh, maxHp: lh, hitW: [{ n: J.mass, r: 0.6, part: 'core', o: V(0, -0.08, 0.95) }], radius: 0.6, height: 1.2, blood: 0xfff0c0 });
        this.lamp.die = () => false; this.lamp.dmgMul = () => this.lampMul(); this.lampSeen = lh; this.lampMx = lh; this.lampOut = 0;
        // state
        this.state = this.real ? 'intro' : 'fight'; this.introT = 0; this.cd = 2; this.speedK = 1; this.tempo = BS.tempo ? BS.tempo() : 1;
        this.minions = []; this.owned = []; this.lastK = null; this.lastAt = {}; this.graceT = 0; this.stunT = 0;
        this.mv = 0; this.jumpY = 0; this.hid = 0; this.kk = 0; this.tall = 1; this.tick = 0; this.tw = 2; this.twT = 0; this.twK = 'mr'; this.twV = 0; this.callT = 9; this.turnT = 0;
        this.T = Object.assign({}, TALLP); this.H = Object.assign({}, TALLP); this.A = Object.assign({}, TALLP); this.B = Object.assign({}, TALLP);
        this.look = { lamp: 0, cry: 0, fl: 0, stir: 1 }; this.grow = [0, 0];
        this.feet = [0, 1].map((i) => ({ i, p: V(), from: V(), to: V(), t: 1, sw: false, lift: 0, fix: null })); this.F = [0, 1].map(() => ({ x: 0, y: 0, z: 0, up: 0 }));
        this.hands = AK.map((k, i) => ({ k, i, p: V(), from: V(), to: V(), t: 1, sw: false, w: 0 }));
        this.lash = null; this.O = {}; this.Ob = { e: V(), w: V(), d: V(0, 0, 1) }; this.e0 = V();
        this.shots = J.fly.map((n) => ({ n, on: 0, p: V(), o: V(), a: 0 })); this.boards = J.tile.map((n) => ({ n, on: 0, a: V(), c: V(), t: 0, T: 1 })); this.waves = [];
        // one of the hall's own lights, deep in it
        this.light = { pos: V(), color: new THREE.Color(VARS[0].glow), intensity: 0, range: 14, flame: 0, emit: false, ph: 0, prio: 5, steady: true };
        if (world.lightSources) world.lightSources.push(this.light);
        if (world.fbBackProps) { for (const g of world.fbBackProps) { if (g.parent) g.parent.remove(g); if (g.userData.sk) g.userData.sk.dispose(); } world.fbBackProps = null; }
        if (!this.real) { this.tall = 0; this.idlePose(); for (const P of [this.H, this.A, this.B]) Object.assign(P, this.T); this.look.lamp = 1; }
        this.placeAll(); this.animate(0); this.updateHits();
      }
      setVariant(k) { this.variant = k | 0; this._vSet = true; applyVariant(this.J, this.variant); this._rm = 0; }
      own(o) { G.scene.add(o); this.owned.push(o); return o; }
      phaseText() {
        const a = this.act, k = a && a.k;
        if (this.state === 'stun') return '💫 明かりが割れた — 総攻撃！';
        if (k === 'shriek') return this.lampOut > 0 ? '⚠ 叫び' : `💡 叫び — ${this.world.abyssIds ? '' : '柱の陰か'}背後へ　|　塊の奥の明かりに被ダメージ+100%`;
        if (k === 'lurk') return a.c ? '⚠ 飛びかかり — 円から出て衝撃は跳べ' : a.low ? '⚠ 這い寄り — 離れろ' : '⚠ 柱の陰に潜んでいる — 回り込んで撃て';
        const HINT = { swipe: '⚠ 薙ぎ払い — 跳べ', slam: '⚠ 叩きつけ — 円から出て衝撃は跳べ', reach: '⚠ 伸びる腕 — 線から横へ', wires: '⚠ 床の電線 — 線の間へ', tiles: '⚠ 天井板 — 円から出ろ', volley: '⚠ 電線の束 — 隙間を抜けろ', rush: '⚠ 突進 — 線から横へ' };
        if (k && HINT[k]) return HINT[k];
        if (this.lampOut > 0) return this.phase >= 3 ? '体がほどけている（被ダメージ+15%）' : '明かりが消えている';
        return this.phase >= 3 ? '体がほどけている（被ダメージ+15%）　|　塊の奥の明かりが弱点' : '塊の奥の明かりが弱点　|　割ると怯む';
      }
      // under way with its ambush: from the leap to the pillar on, up to its step n (4: it has come down)
      ambush(n) { const a = this.act; return !!a && a.k === 'lurk' && a.st > 0 && a.st < n; }
      common() { let m = this.phase >= 3 ? NUM.mul.bare : 1; if (this.state === 'stun') m *= NUM.mul.stun; return m; }
      dmgMulOf(info) { return (info && info.part === 'leg' ? NUM.mul.limb : 1) * this.common(); }
      lampMul() { return (this.act && this.act.k === 'shriek' ? NUM.mul.lampOpen : NUM.mul.lamp) * this.common(); }
      dispose() { this._off = 1; super.dispose(); }
      extraDispose() {
        if (this.dead && !this._off) { this.waves = []; return; } // (called at the killing blow too, bosses.js purgeHazards: its light is still wanted while it falls)
        for (const o of this.owned) if (o.parent) o.parent.remove(o);
        this.owned = []; this.J.sk.dispose();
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
        if (this.act && this.state !== 'fight') { this.jumpY = 0; this.state = 'fight'; }
        if (this.state === 'intro') this.updIntro(dt);
        else if (this.state === 'shift') this.updShift(dt);
        else if (this.state === 'stun') this.updStun(dt);
        else if (this.act) this.runAct(dt);
        else {
          this.idlePose();
          const dh = this.playerDistH();
          this.turnJerk(dt);
          // (it comes on in lurches: still, and then all at once - over a whole one just as fast as the others walk)
          const go = this.lurch();
          if (dh > NUM.range) this.stepMove((P.pos.x - this.pos.x) / dh, (P.pos.z - this.pos.z) / dh, NUM.speed * this.speedK * go, dt);
          else if (dh < 4) this.stepMove(-(P.pos.x - this.pos.x) / (dh || 1), -(P.pos.z - this.pos.z) / (dh || 1), NUM.speed * 0.6 * go, dt);
          this.cd -= dt * this.speedK * this.tempo;
          if (this.cd <= 0 && !(this.graceT > 0)) this.choose(dh);
        }
        // a heavy hit rocks it back (a burst of damage over a short time: shotgun, explosive)
        const lost = (this._hp0 ?? this.hp) - this.hp; this._hp0 = this.hp;
        this._jolt = Math.max(0, (this._jolt || 0) - dt * 3) + Math.max(0, lost / this.maxHp - 0.002) * 12;
        if (this._jolt > 0.02 && !this._jk) { this._jk = 1; this.A.mp -= Math.min(0.14, this._jolt * 0.7); this.A.mw += (Math.random() - 0.5) * Math.min(0.3, this._jolt * 2); this.A.mz -= Math.min(0.3, this._jolt); this.look.stir = 3; }
        if (this._jolt <= 0.01) this._jk = 0;
        this.updLash(dt); this.updWaves(dt); this.updBoards(dt); this.updShots(dt);
        this.animate(dt); this.updateHits(); this.bar();
      }
      lurch() { const T = 0.56, f = (this.t % T) / T; return f < 0.42 ? 0 : 2.708 * Math.sin((f - 0.42) / 0.58 * PI); }
      // it turns the same way: a glance's worth at a time, all of it at once
      turnJerk(dt) {
        const P = Pl(), w = U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw), T = 0.38, on = 0.13; this.turnT = (this.turnT + dt) % T;
        if (this.turnT < on && (Math.abs(w) > 0.12 || this._tn)) { this._tn = 1; const m = NUM.turn * this.speedK * T / on * dt; this.yaw += clamp(w, -m, m); } else this._tn = 0;
      }
      stepMove(dx, dz, sp, dt) { const ox = this.pos.x, oz = this.pos.z; this.groundMove(dx, dz, sp, dt, NUM.radius); if (this.world.tiles && !this.floorUnder(this.pos.x, this.pos.z, 1.2) && this.floorUnder(ox, oz, 0.3)) { this.pos.x = ox; this.pos.z = oz; } this.mv = Math.hypot(this.pos.x - ox, this.pos.z - oz) / Math.max(dt, 1e-4) / NUM.speed; }
      idlePose() {
        const T = this.T, dt = this._dt || 0, lk = this.look;
        if (this.real) { const d = this.playerDistH(); if (d > 16) this.tall = 1; else if (d < 12) this.tall = 0; }
        Object.assign(T, this.phase >= 3 ? ALL4 : this.tall ? TALLP : REST); const m = Math.min(1.2, this.mv); T.mp += 0.13 * m; T.mz += 0.35 * m; T.my -= 0.12 * m;
        // (dead still, but that now and then one part of it starts, and is still again)
        if ((this.tw -= dt) < 0) { this.tw = 1.1 + Math.random() * 3.2; const L = [['mr', 0.17], ['mw', 0.34], ['mp', 0.16], ['op', 0.16], ['lc', 0.7], ['ry', 0.7], ['hr', 0.2], ['rw', 0.4], ['lx', 0.6]], q = L[Math.floor(Math.random() * L.length)]; this.twK = T[q[0]] === undefined ? 'mr' : q[0]; this.twV = q[1] * (this.twK === 'op' || this.twK === 'lc' || Math.random() < 0.5 ? 1 : -1); this.twT = 0.08 + Math.random() * 0.1; if (this.real && !this.dead) snd('brCreak', this.partW(this.J.mass, 0, 0, 0), 0.25); lk.fl = Math.max(lk.fl, 0.4); }
        if (this.real && !this.dead && (this.callT -= dt) < 0) { this.callT = 14 + Math.random() * 8; if (!this.act) snd('brCall', this.partW(this.J.mass, 0, 0, 0)); }
        lk.lamp = this.lampOut > 0 ? 0 : 1; lk.cry = 0;
      }
      // ---------------------------------------------------------------- the light deep in it
      updLamp(dt) {
        const l = this.lamp, lk = this.look;
        if (this.lampMx !== l.maxHp) { this.lampMx = l.maxHp; this.lampSeen = l.hp; } // (its health set anew from outside: made harder for more players after it was built)
        if (l.hp < this.lampSeen) { const d = this.lampSeen - Math.max(0, l.hp); this.lampSeen = Math.max(0, l.hp); if (this.hp > 1) this.hp = this.toGate(Math.max(1, this.hp - d * NUM.lampLeak)); lk.fl = Math.max(lk.fl, 0.5); }
        if (l.hp <= 0 && !(this.lampOut > 0)) this.lampBroken();
        if (this.lampOut > 0) { this.lampOut -= dt; if (this.lampOut <= 0) { l.hp = l.maxHp; this.lampSeen = l.hp; lk.lamp = 1; lk.fl = 1; snd('brStart', this.partW(this.J.lampJ, 0, 0, 0)); } }
        l.untargetable = this.lampOut > 0; l.invuln = this.lampOut > 0;
        lk.fl = Math.max(0, lk.fl - dt * 1.2); lk.stir = damp(lk.stir, 1, 1.5, dt);
      }
      lampBroken() {
        const p = this.partW(this.J.lampJ, 0, 0, 0.7); this.lampOut = NUM.relit; this.look.lamp = 0; this.look.cry = 0;
        FX().flash(p, this.J.v.glow, 90, 0.25, 22); FX().sparks(p, this.fwd(T1), 26, LENS, 9); FX().debris(p, this.J.M.dGlass, 10, 0.12, 7); FX().debris(p, this.J.M.dWire, 8, 0.2, 6); snd('brGlass', p); snd('brSnap', p, 1); sfx('elecSnap', p, 'arc'); Pl().addShake(0.3);
        const a = this.act, hung = a && a.k === 'lurk' && a.st === 2 && !a.low; // (shot out from behind the pillar it hangs on: it drops off it)
        if (this.state === 'intro' || this.state === 'shift' || (!hung && (this.hid || this.jumpY > 0.5 || this.ambush(4)))) return;
        this.endAct(true); if (hung) { this.groundMove(0, 0, 0, 0, NUM.radius); this.placeFeet(); } this.state = 'stun'; this.stunT = NUM.stun; this.look.stir = 3;
        G.ui.toast('💫 明かりが割れた！ 好機だ', 'good');
      }
      // ---------------------------------------------------------------- the states
      // it has been standing there all along, turned away and dark. It is called out to; it turns round, a piece at a time; comes on with a rush; and
      // tears itself open over the light
      updIntro(dt) {
        const k = (this.introT += dt), T = this.T, J = this.J, lk = this.look, P = Pl(), c = this.pos, want = Math.atan2(P.pos.x - c.x, P.pos.z - c.z); Object.assign(T, TALLP);
        if (!this._i0) { this._i0 = 1; this._y0 = this.yaw; this._i6 = 0; snd('brCall', c.clone().setY(7)); }
        if (!this._i1 && k > 0.95) { this._i1 = 1; snd('brCreak', c.clone().setY(7), 0.5); }
        if (k > 0.95 && k < 1.12) T.mr = 0.42; else if (k > 1.12 && k < 1.32) { T.mr = -0.12; T.mw = 0.4; }
        // (round to you in four starts)
        const n = Math.min(4, Math.floor((k - 1.32) / 0.2) + 1);
        if (k > 1.32 && this._i6 < n) { this._i6 = n; snd(n % 2 ? 'brHook' : 'brScrape', c.clone(), n % 2 ? 0 : 0.18); P.addShake(0.08); }
        if (this._i6 > 0) this.yaw += U.wrapAngle(this._y0 + U.wrapAngle(want - this._y0) * [0, 0.2, 0.34, 0.72, 1][this._i6] - this.yaw) * Math.min(1, dt * 26);
        const go = k > 2.2 && k < 2.85; if (go) { const far = this.playerDistH() > 14; if (far && Math.floor(k / 0.16) % 2) this.stepMove(Math.sin(this.yaw), Math.cos(this.yaw), 14, dt); this.kk = 14; T.my = 6.1; T.mz = 1.0; T.mp = 0.5; T.hy = 3.7; T.lx = -3.4; T.ly = 1.3; T.lz = 3.4 - 2.6 * ((k / 0.32) % 1); T.rx = 3.0; T.ry = 1.5; T.rz = 0.8 + 2.6 * ((k / 0.32) % 1); T.nt = 0; }
        if (!this._i2 && k > 2.2) { this._i2 = 1; snd('brScrape', c.clone(), 0.6); sfx('rumble', 0.8, 0.7); }
        if (k > 2.85) Object.assign(T, REST);
        if (!this._i4 && k > 2.95) { this._i4 = 1; snd('brStart', this.partW(J.lampJ, 0, 0, 0)); lk.fl = 1.4; }
        lk.lamp = k > 2.95 ? 1 : 0;
        if (k > 3.15) { const q = Math.sin(clamp((k - 3.15) / 1.3, 0, 1) * PI); this.cryPose(T, q); lk.lamp = 1 + 1.6 * q; lk.stir = 1 + 2.5 * q; this.kk = 12; }
        if (!this._i5 && k > 3.25) { this._i5 = 1; const p = c.clone().setY(7); snd('brShriek', p, 1.2); snd('brCreak', p, 0.8); sfx('rumble', 1.2, 0.8); P.addShake(0.5); FX().sparks(this.partW(J.lampJ, 0, 0, 0.6), this.fwd(T1), 16, LENS, 6); G.ui.banner && G.ui.banner(this.def.name, '— 誰もいない部屋に明かりが灯った —', true); }
        if (k > 4.6) { this.state = 'fight'; this.cd = 1.0; this.jumpY = 0; }
      }
      // torn open and thrown back, its arms out: q, how far
      cryPose(T, q) { T.op = q; T.nt = 1 - q; T.my += 0.35 * q; T.mz -= 0.35 * q; T.mp = lerp(T.mp, -0.16, q); T.hz += 0.2 * q; const w = (n, v) => { T[n] = lerp(T[n], v, q); }; w('lx', -4.9); w('ly', 5.3); w('lz', -0.7); w('lp', 1.45); w('la', -1.15); w('lk', 0.3); w('ls', 1.2); w('lc', 0.45); w('rx', 4.7); w('ry', 6.0); w('rz', -0.6); w('rp', 1.7); w('ra', 1.2); w('rk', 0.3); w('rs', 1.1); w('cx', 3.2); w('cy', 9.4); w('cz', -0.4); w('dx', -3.0); w('dy', 9.6); w('dz', 0.2); w('cs', 1.2); w('ds', 1.2); }
      beginShift(n) {
        this.phase = n; this.state = 'shift'; this.shiftT = 0; this.endAct(true); this.speedK = n >= 3 ? 1.2 : 1.08; const p = this.pos.clone().setY(6);
        snd('brShriek', p, 0.8); snd('brCreak', p, 1.0); Pl().addShake(0.45);
        G.ui.toast(n === 2 ? '⚠ 塊から腕が増えた — 電線の束を投げてくる' : '⚠ 体がほどけた — 四つん這いで突っ込んでくる', 'warn');
      }
      updShift(dt) {
        const k = (this.shiftT += dt), T = this.T, J = this.J, lk = this.look; Object.assign(T, REST); T.nt = 0; const c = this.pos;
        if (this.phase === 2) {
          // it doubles up, and a third arm tears its way out of the back of the tangle
          const q = ease(k / 0.5) * (1 - ease((k - 1.8) / 0.5)); T.my = 7.3 - 1.4 * q; T.mz = 0.7 * q; T.mp = 0.05 + 0.6 * q; T.hy = 4.42 - 0.7 * q; T.mr = 0.16 * q * (Math.floor(k / 0.11) % 2 ? 1 : -1); T.lx = -2.4; T.ly = 1.4; T.lz = 2.4; T.rx = 2.3; T.ry = 1.6; T.rz = 2.1; T.op = 0.25 * q; this.kk = 10;
          this.grow[0] = Math.max(this.grow[0], ease((k - 0.75) / 0.16) * 0.45 + ease((k - 1.15) / 0.12) * 0.55); { const f = ease((k - 1.45) / 0.3); T.cx = lerp(2.6, 1.0, f); T.cy = lerp(9.2, 10.3, f); T.cz = lerp(-2.2, 0.9, f); T.ck = 1 - f; T.cs = 1.4 - 0.6 * f; }
          lk.stir = 2.5; if (!this._p2 && k > 0.78) { this._p2 = 1; const p = this.partW(J.mass, 0.7, 0.2, -0.7); snd('brSnap', p, 1); snd('brCreak', p, 0.5); lk.fl = 1.4; Pl().addShake(0.4); FX().sparks(p, null, 18, LENS, 6); FX().debris(p, J.M.dWire, 12, 0.25, 7); }
          if (!this._p2b && k > 1.16) { this._p2b = 1; snd('brSnap', this.partW(J.mass, 0.7, 0.8, -0.7)); Pl().addShake(0.25); }
        } else {
          // the lines of it let go one after another; it comes down on its hands, with a fourth
          const g = ease((k - 1.15) / 0.35), sh = Math.floor(k / 0.09) % 2 ? 1 : -1; for (const n of KEYS) T[n] = lerp(REST[n], ALL4[n], g); T.nt = 0; const s = (1 - g) * ease(k / 0.3); T.mr += 0.2 * sh * s; T.mw += 0.25 * sh * s; T.op = 0.55 * ease(k / 0.4) * (1 - ease((k - 1.6) / 0.4)); T.ly += 2.6 * s; T.ry += 3.0 * s; this.kk = 12; lk.stir = 3.5;
          this.grow[1] = Math.max(this.grow[1], ease((k - 0.55) / 0.16)); this.grow[0] = 1;
          if (Math.random() < dt * 9 && k < 1.2) { const p = this.partW(J.mass, U.rand(-1, 1), U.rand(-0.6, 0.6), 0.6); snd('brSnap', p); FX().debris(p, J.M.dWire, 4, 0.22, 5); }
          if (!this._p3 && k > 1.3) { this._p3 = 1; snd('brHook', c.clone(), 1); snd('brSlack', c.clone().setY(3)); sfx('impact', c.clone().setY(1), 'metal'); Pl().addShake(0.8); FX().dust(c.clone().setY(0.4), UP, DUST, 34); FX().debris(c.clone().setY(4), J.M.dWire, 14, 0.25, 8); }
        }
        if (k > 2.5) { this.state = 'fight'; this.cd = 0.5; this.recover(0.5); }
      }
      // the light shot out: everything lets go, and it is down
      updStun(dt) {
        const T = this.T, lk = this.look, s = (this.stunT -= dt), up = 1 - clamp(s / 0.35, 0, 1), base = this.phase >= 3 ? ALL4 : REST; for (const n of KEYS) T[n] = lerp(DOWN[n] ?? REST[n], base[n], up); lk.lamp = 0; lk.cry = 0;
        if (!this._s0) { this._s0 = 1; snd('brSlack', this.pos.clone().setY(2)); FX().dust(this.pos.clone().setY(0.2), UP, DUST, 14); }
        if (Math.random() < dt * 7) FX().sparks(this.partW(this.J.lampJ, U.rand(-0.4, 0.4), U.rand(-0.4, 0.4), 0.6), null, 4, LENS, 5);
        if (Math.random() < dt * 1.5) sfx('elecSnap', this.partW(this.J.lampJ, 0, 0, 0.2), 'zone');
        if (Math.random() < dt * 3 && s > 0.6) { this.twK = 'mr'; this.twV = U.rand(-0.15, 0.15); this.twT = 0.1; }
        if (s <= 0) { this._s0 = 0; this.state = 'fight'; snd('brTaut', this.pos.clone().setY(4), 0.4); this.recover(1.1); }
      }
      // ---------------------------------------------------------------- choosing
      choose(dh) {
        const free = !BS.bigFree || BS.bigFree(this);
        const list = BS.reach(ATTACKS.filter((a) => (a.phase || 1) <= this.phase && (free || a.k === 'swipe' || a.k === 'volley') && !(a.k === 'shriek' && this.lampOut > 0) && !(a.gap && this.t - (this.lastAt[a.k] ?? -99) < a.gap)), dh);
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
        if (a && quiet) { BS.callOff(this); for (const w of this.waves) if (w.a === a && w.t < w.T) w.off = 1; } // (its lines on the floor go with their marks)
        this.hid = 0; if (this.lash) this.lash.back = 1;
        for (const b of this.boards) if (b.on === 1) { b.on = 0; b.n.visible = false; }
        this.look.cry = 0; if (this.state !== 'intro') this.jumpY = 0; for (const f of this.feet) if (f.lift || f.fix) { f.lift = 0; f.fix = null; this.placeFeet(); }
        if (!quiet) this.cd = NUM.cd[Math.min(2, this.phase - 1)];
      }
      // `end` as the other guardians have it (multiboss.js calls it on a group's guardian that must wait)
      end(cd) { this.endAct(true); this.cd = cd ?? NUM.cd[Math.min(2, this.phase - 1)]; }
      runAct(dt) {
        const a = this.act, rate = (this.rt = this.atkRate()); G.fx.teleK = rate; let done = false; Object.assign(this.T, REST); this.T.nt = 0; if (this.phase >= 3) Object.assign(this.T, HALF);
        const lk = this.look; lk.lamp = this.lampOut > 0 ? 0 : 1.1; lk.cry = 0;
        try { a.t += dt * rate; done = this['a_' + a.k] ? this['a_' + a.k](a, dt * rate, dt) : true; } finally { G.fx.teleK = 1; }
        if (done && this.act === a) this.endAct(false);
      }
      hit(dmg, src, pos, elem) { this.hurtPlayer(dmg, src || 'melee', pos, elem); }
      shove(from, h, v) { const P = Pl(), d = T7.copy(P.pos).sub(from).setY(0); if (d.lengthSq() < 1e-4) d.set(0, 0, 1); P.vel.addScaledVector(d.normalize(), h); P.vel.y = Math.max(P.vel.y, v); }
      fwd(o) { return (o || T0).set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
      partW(j, x, y, z) { j.updateWorldMatrix(true, false); return V(x, y, z).applyMatrix4(j.matrixWorld); }
      // a bone of its limbs, in the world (as it stood when last drawn)
      boneW(i, o) { const F = this.J.F; return o.set(F[i * 3], F[i * 3 + 1], F[i * 3 + 2]).applyMatrix4(this.root.matrixWorld); }
      toRoot(p, o) { const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dx = p.x - this.pos.x, dz = p.z - this.pos.z; return (o || V()).set(dx * c - dz * s, p.y - this.jumpY, dx * s + dz * c); }
      arenaClamp(p) { const w = this.world, m = 4; p.x = clamp(p.x, m, w.W - m); p.z = clamp(p.z, m, (w.arenaD || w.D) - m); return p; }
      // whole floor under a circle (extra's last hall has holes: bossabyss.js; elsewhere the floor is everywhere), and the nearest spot of it
      floorUnder(x, z, r) { const w = this.world; if (!w.tiles || !w.floorBelow) return true; for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (!(w.floorBelow(x + dx, 3, z + dz) > -1)) return false; return true; }
      solid(p, r) { if (this.floorUnder(p.x, p.z, r)) return p; for (let d = 2; d <= 30; d += 2) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (this.floorUnder(x, z, r)) { p.x = x; p.z = z; return p; } } p.x = this.pos.x; p.z = this.pos.z; return p; }
      // a hand of its own to a place (from its feet), turned to point `p` up from straight down and `a` round from ahead
      put(k, x, y, z, p, a, c, s, u) { const T = this.T; T[k + 'x'] = x; T[k + 'y'] = y; T[k + 'z'] = z; if (p !== undefined) T[k + 'p'] = p; if (a !== undefined) T[k + 'a'] = a; if (c !== undefined) T[k + 'c'] = c; if (s !== undefined) T[k + 's'] = s; T[k + 'k'] = u === undefined ? 0.2 : u; }
      // the arms that are not at it: hands on the floor before it, taking its weight
      prop(k, z) { const s = k === 'l' || k === 'd' ? -1 : 1; this.put(k, s * (k === 'l' || k === 'r' ? 2.7 : 2.1), k === 'r' ? 1.35 : 1.25, z === undefined ? 1.9 : z, 0.35, s * 0.6, 0.35, 0.6); }

      // ---------------------------------------------------------------- the attacks (a.t runs on the attack's own clock, this.rt times real time)
      // sweep: the long arm run low across the front, its hooks on the floor (jump it); come apart, the other arm goes back the other way
      a_swipe(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, fy = this.swingY(a, W), sd = a.n === 2 ? 1 : -1, J = this.J, R = 5.3, X0 = 1.75, X1 = -1.55, k = sd < 0 ? 'l' : 'r', o = sd < 0 ? 'r' : 'l';
        const go = (az, r, y, p) => { this.put(k, sd * Math.sin(az) * r, y, Math.cos(az) * r + 0.3, p, sd * az, 0.12, 1.0, 0.15); if (this.grow[1] > 0) { const c = sd < 0 ? 'd' : 'c'; this.put(c, sd * Math.sin(az + 0.25) * (r - 1.6), y + 0.5, Math.cos(az + 0.25) * (r - 1.6), p, sd * az, 0.2, 1); } };
        T.my = 5.6; T.mz = 1.0; T.mp = 0.42; T.hy = 3.5; T.hz = -0.3; T.hp = 0.3; this.prop(o);
        if (a.t < W) {
          this.face(P.pos, rdt, 2.6); const e = ease(a.t / (W * 0.6)), f = sst(W - 0.16, W, a.t);
          T.mw = sd * 0.6 * e; T.mr = -sd * 0.1 * e; T.my = 5.6 + 0.5 * e - 0.4 * f; go(X0 + 0.45 * e, 5.0, lerp(1.9, 4.2, e) + fy - 2.6 * f, lerp(0.6, 1.9, e) - 0.6 * f); this.kk = f > 0 ? 18 : 9;
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), a.r, W - a.t, COL.phys, [this.yaw, 2.2]); snd('brTaut', this.partW(J.arm[k].el, 0, 0, 0), W * 0.8 / this.rt); sfx('attackWind', this.pos.clone().setY(4), true); } else G.fx.teleMove(a.tc, this.pos.clone().setY(0), this.yaw);
          return false;
        }
        const s = (a.t - W) / 0.5;
        if (s <= 1.12) {
          const e = ease(s); this.kk = 50; go(lerp(X0 + 0.25, X1, e), R, 0.95 + fy, 1.32); T.mw = lerp(sd * 0.6, -sd * 0.75, e); T.mr = sd * 0.08; T.my = 5.3;
          if (!a.sw) { a.sw = 1; a._sw = null; sfx('whoosh', 0.8, 1.1); snd('brScrape', this.pos.clone().setY(0.5), 0.5); }
          const A = J.arm[k], g = A.hand.getWorldPosition(V()), t = this.boneW(LB['claw' + k + '0'].i + 4, V()); g.lerp(A.el.getWorldPosition(T3), 0.8); t.y = Math.min(t.y, fy + 0.6); // (the forearm, the hand and its hooks)
          this.each(a, a.n || 1, { hitP: false, _sw: null }, () => { if (!a.hitP && s > 0.08 && this.swung(a, g, t, 1.1) && this.swept(a, 0.7)) { a.hitP = true; this.hit(a.dmg, 'melee', t.clone(), null); const q = T4.set(P.pos.x - this.pos.x, 0, P.pos.z - this.pos.z).normalize(); P.vel.addScaledVector(T5.set(q.z * sd, 0, -q.x * sd), -9).addScaledVector(q, 5); P.vel.y = Math.max(P.vel.y, 4); sfx('impact', t.clone(), 'metal'); } });
          if (Math.random() < 0.6) FX().dust(V(t.x, fy + 0.1, t.z), UP, DUST, 2); if (Math.random() < 0.35) FX().sparks(V(t.x, fy + 0.12, t.z), null, 2, 0xffc070, 4);
          return false;
        }
        go(X1, R - 0.8, 1.3 + fy, 1.0); T.mw = -sd * 0.45; this.kk = 6;
        if (a.combo > 1 && (a.n || 1) < a.combo) { a.n = (a.n || 1) + 1; a.t = W * 0.4; a.tc = null; a.hitP = false; a.sw = 0; a._sw = null; return false; }
        return a.t > W + 0.56 + a.rec;
      }
      // slam: both hands right up under the ceiling and brought down on the circle; a shock runs out over the floor from it (jump it)
      a_slam(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind;
        if (!a.c) { const d = this.playerDistH() || 1, r = clamp(d, 4.2, 6.6); a.c = V(this.pos.x + (P.pos.x - this.pos.x) / d * r, 0, this.pos.z + (P.pos.z - this.pos.z) / d * r); this.arenaClamp(a.c); a.c.y = this.landY(a.c); a.tc = this.mark(a.c.clone(), a.r, W, COL.phys, 2.6); snd('brTaut', this.pos.clone().setY(8), W * 0.85 / this.rt); sfx('attackWind', this.pos.clone().setY(5), true); }
        const L = this.toRoot(a.c, T6);
        if (a.t < W - 0.16) {
          this.face(a.c, rdt, 3.4); const e = ease(a.t / (W * 0.5)); T.my = 7.3 + 0.5 * e; T.mp = -0.3 * e; T.mz = -0.4 * e; T.hy = 4.42 + 0.2 * e; T.op = 0.12 * e;
          this.put('l', lerp(-3.4, -1.5, e), lerp(2.4, 11.9, e), lerp(1.2, 0.3, e), lerp(0.5, 2.75, e), 0, 0.65, 0.8); this.put('r', lerp(3.2, 1.4, e), lerp(2.6, 11.5, e), lerp(1.0, 0.4, e), lerp(0.8, 2.75, e), 0, 0.5, 0.6); this.put('c', 2.6, lerp(4, 10.6, e), -0.6, 2.6, 0.4, 0.5, 0.8); this.put('d', -2.4, lerp(4, 10.4, e), -0.4, 2.6, -0.4, 0.5, 0.8); this.kk = 10; return false;
        }
        this.kk = 30; T.my = 4.7; T.mz = 1.7 + Math.max(0, L.z - 5.2) * 0.8; T.mp = 0.85; T.hy = 3.2; T.hz = -0.4; T.hp = 0.5; this.put('l', L.x - 1.0, L.y + 0.95, L.z - 0.5, 0.8, -0.3, 0.3, 1.3); this.put('r', L.x + 0.95, L.y + 1.0, L.z - 0.4, 0.75, 0.2, 0.2, 0.9); this.put('c', L.x + 1.5, L.y + 0.9, L.z - 0.2, 0.6, 0, 0.5, 1); this.put('d', L.x - 1.5, L.y + 0.9, L.z - 0.1, 0.6, 0, 0.5, 1);
        if (a.t < W) return false;
        if (!a.land) {
          a.land = 1; const c = a.c; FX().dust(V(c.x, c.y + 0.2, c.z), UP, DUST, 26); FX().debris(V(c.x, c.y + 0.4, c.z), this.J.M.dWire, 8, 0.2, 8); FX().sparks(V(c.x, c.y + 0.3, c.z), null, 10, 0xffc070, 7); VX().nova(c.clone(), 8.5, 0.55 / this.rt, { style: 'shock', dome: false, ground: 0xffd080, lin: true, hw: 0.8 }); if (VX().quake && c.y < 0.2) VX().quake(c.clone(), 3.4, this.fwd(T1).clone());
          sfx('impact', c.clone(), 'metal'); snd('brHook', c.clone(), 1); sfx('rumble', 0.7, 1.0); Pl().addShake(Math.max(0.15, 0.75 - hd(P.pos, c) * 0.03));
          this.area(() => { if (hd(P.pos, c) < a.r && this.felt(c, a.r, 2.6)) { this.hit(a.dmg, 'aoe', c.clone(), null); this.shove(c, 10, 5); a.hitP = true; } }, a, 0, { hitP: false, ring: 0 });
        }
        const s = a.t - W, rf = 8.5 * Math.min(1, s / 0.55);
        if (s < 0.6) this.area(() => { const d = hd(P.pos, a.c); if (!a.hitP && !a.ring && d > a.r && Math.abs(d - rf) < 0.8 && this.over() < 0.6) { a.ring = 1; this.hit(NUM.dmg.slamRing, 'aoe', a.c.clone(), null); P.vel.y = Math.max(P.vel.y, 3); } }, a, 0, { hitP: false, ring: 0 }, 0.6);
        if (s > 0.45) { this.kk = 6; T.my = 6.0; T.mp = 0.4; T.hy = 3.8; }
        return s > a.rec;
      }
      // reach: an arm drawn back, and then all at once the length of the hall long, along the line (step out of the line); two or three of them later on, by turns
      a_reach(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 0.62 * this.rt, n = this.phase, k = (a.n || 1) % 2 ? 'l' : 'r', o = k === 'l' ? 'r' : 'l', sd = k === 'l' ? -1 : 1;
        T.my = 6.5; T.mp = 0.2; T.hy = 4.0; this.prop(o, 1.2);
        if (a.t < W) {
          const e = ease((a.t - (a.n ? W - LK - 0.3 * this.rt : 0)) / (0.35 * this.rt)); if (!a.tl) this.face(P.pos, rdt, 4.5);
          T.mw = sd * 0.5 * e; T.mr = -sd * 0.12 * e; this.put(k, sd * lerp(3.4, 2.7, e), lerp(2.4, 7.2, e), lerp(1.0, -3.2, e), lerp(0.4, a.tl ? 1.5 : 2.3, e), a.tl ? 0 : sd * 2.4, a.tl ? 0.1 : 0.8, a.tl ? 1.2 : 0.4, 0); this.kk = 12;
          if (!a.tl && a.t >= W - LK) {
            const f = T1.copy(P.pos).sub(this.pos).setY(0); if (f.lengthSq() < 0.01) this.fwd(f); f.normalize(); a.dir = f.clone(); a.o = this.pos.clone().setY(0.05); a.e = a.o.clone().addScaledVector(f, a.len); a.fl = this.floorOf(3); a.tl = G.fx.teleLine(a.o, a.e, a.wid, W - a.t, COL.phys); snd('brTaut', this.pos.clone().setY(6), (W - a.t) / this.rt); if (!a.n) sfx('attackWind', this.pos.clone().setY(5), false);
          }
          return false;
        }
        const s = (a.t - W) / this.rt; this.kk = 28; T.mw = -sd * 0.45; T.mz = 0.9; T.mp = 0.4; T.my = 5.7; this.put(k, sd * 1.1, 1.6 + (a.fl || 0), 4.6, 1.5, 0, 0.1, 1.2, 0);
        if (!a.go) { a.go = 1; this.lash = { k: 0, sd: k, back: 0, dir: a.dir.clone(), len: a.len, fl: a.fl, t: 0, o: a.o.clone() }; this.e0.copy(this.J.arm[k].el.position); sfx('whoosh', 0.35, 1.2); }
        if (!a.cr && s > 0.1) {
          a.cr = 1; for (let i = 1; i < 8; i++) FX().dust(a.o.clone().addScaledVector(a.dir, i * 3.0).setY(a.fl + 0.15), UP, DUST, 4); const q = a.o.clone().addScaledVector(a.dir, Math.min(this.playerDistH(), a.len)); snd('brSnap', q, 1); snd('brScrape', q, 0.3); FX().sparks(a.e.clone().setY(a.fl + 0.3), null, 8, 0xffc070, 6); Pl().addShake(0.25);
        }
        if (s > 0.04 && s < 0.2) { this.each(a, a.n || 1, { hitP: false }, () => { if (a.hitP) return; const y = P.pos.y - a.fl; if (segDist(P.pos.x, P.pos.z, a.o, a.e) < a.wid / 2 + 0.1 && y < 1.1 && y > -0.9) { a.hitP = true; this.hit(a.dmg, 'melee', P.pos.clone(), null); const side = T5.set(a.dir.z, 0, -a.dir.x), q = (P.pos.x - a.o.x) * side.x + (P.pos.z - a.o.z) * side.z >= 0 ? 1 : -1; P.vel.addScaledVector(side, 7 * q); P.vel.y = Math.max(P.vel.y, 5); } }); }
        if (s > 0.35 && this.lash) this.lash.back = 1;
        if (s > 0.35 && (a.n || 1) < n) { a.n = (a.n || 1) + 1; a.t = W - LK - 0.3 * this.rt; a.tl = null; a.go = a.cr = 0; a.hitP = false; return false; }
        return a.t > W + 0.35 * this.rt + a.rec;
      }
      // shriek: the tangle tears open down the front, and what is in it cries out through the fan (a pillar, its flanks, its back are safe; the light shot out, it stops)
      a_shriek(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 1.35 * this.rt, ON = 1.1 * this.rt, lk = this.look, lp = this.partW(this.J.lampJ, 0, 0, 0.7), out = this.lampOut > 0; this.kk = 8;
        if (a.t < W) { this.face(P.pos, rdt, 3); const e = ease(a.t / (W * 0.8)); T.my = lerp(T.my, 6.3, e); T.mp = 0.45 * e; T.mz = 0.4 * e; T.op = 0.1 * e; this.put('l', -2.2, lerp(2.5, 5.4, e), 2.0, 2.2, 0.8, 0.8, 0.5); this.put('r', 2.0, lerp(2.5, 5.2, e), 2.0, 2.2, -0.8, 0.5, 0.5); lk.lamp = out ? 0 : 1.1 + 0.5 * a.t / W; if (!a.s0) { a.s0 = 1; snd('brCreak', lp, 1.0); snd('brStart', lp); } return false; }
        if (!a.tc) { a.yw = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z); a.tc = G.fx.telegraph(this.pos.clone().setY(0), CRY.r, LK, COL.light, [a.yw, CRY.half]); snd('brTaut', lp, LK / this.rt); sfx('attackWind', lp, true); }
        this.yaw += U.wrapAngle(a.yw - this.yaw) * Math.min(1, rdt * 9);
        const s = a.t - W - LK;
        if (s < 0) { const q = 1 + s / LK; this.cryPose(T, 0.25 + 0.6 * ease(q * 1.3)); lk.lamp = out ? 0 : 1.6 + 1.6 * q; lk.fl = Math.max(lk.fl, 0.25 + 0.3 * q); lk.stir = 1 + 2 * q; if (Math.random() < rdt * 14 * q) FX().sparks(lp, this.fwd(T1), 2, LENS, 4); return false; }
        if (s < ON) {
          if (!a.on) { a.on = 1; a.tk = 0; snd('brShriek', lp, ON / this.rt + 0.15); sfx('whoosh', 1.0, 1.0); Pl().addShake(0.3); FX().flash(lp, this.J.v.glow, 60, 0.4, 26); FX().debris(lp, this.J.M.dWire, 6, 0.2, 8); }
          this.cryPose(T, 1.05); T.mr += 0.05 * (Math.floor(a.t / 0.06) % 2 ? 1 : -1); lk.lamp = 3.4; lk.cry = Math.min(1, s / 0.08) * Math.min(1, (ON - s) / 0.15); lk.stir = 3; this.kk = 14;
          if (this.phase >= 3) { const w = U.wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - a.yw); a.yw += clamp(w, -0.25 * rdt, 0.25 * rdt); }
          const yaw = this.yaw; this.area(() => { a.tk -= rdt; const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, d = Math.hypot(dx, dz);
          if (a.tk <= 0 && d < CRY.r && P.pos.y < 6 && Math.abs(U.wrapAngle(Math.atan2(dx, dz) - yaw)) < CRY.half + 0.2 / Math.max(1, d) && G.world.los(lp, P.chestPos())) { a.tk = 0.36; this.hit(a.dmg, 'aoe', lp.clone(), null); } }, a, 0, { tk: 0 });
          return false;
        }
        lk.lamp = 0.6; T.mp = 0.4; T.my = 6.5; T.op = 0.2; this.kk = 6;
        return s > ON + a.rec;
      }
      // wires: both hands driven into the floor, and what runs under it is drawn tight: line beside line, that lie there and then spring up (stand between
      // them, or be in the air). One set, two or three of them, each lying another way
      a_wires(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, n = this.phase, gap = 0.8 * this.rt, LK = 0.95 * this.rt; T.my = 5.3; T.mz = 0.9; T.mp = 0.6; T.hy = 3.4; T.hp = 0.3;
        if (a.t < W) {
          this.face(P.pos, rdt, 2); const e = ease(a.t / (W * 0.45)), q = sst(W * 0.62, W * 0.8, a.t); T.my = 5.3 + 1.5 * e * (1 - q); T.mp = 0.6 - 0.5 * e * (1 - q); this.put('l', -1.9, lerp(3, 6.8, e) * (1 - q) + 1.25 * q, 3.2, lerp(1.2, 0.1, q), 0, 0.2, 0.7); this.put('r', 1.9, lerp(3, 6.4, e) * (1 - q) + 1.45 * q, 3.1, lerp(1.2, 0.1, q), 0, 0.1, 0.4); this.kk = q > 0 ? 24 : 9;
          if (!a.tc) { a.tc = G.fx.telegraph(this.pos.clone().setY(0), 4, W, COL.phys); snd('brCreak', this.pos.clone().setY(5), W / this.rt); sfx('attackWind', this.pos.clone().setY(3), true); }
          return false;
        }
        const s = a.t - W; a.wn = a.wn || 0;
        if (!a.in) { a.in = 1; const c = this.pos.clone().addScaledVector(this.fwd(T1), 3.2); snd('brHook', c, 1); sfx('impact', c.clone().setY(0.2), 'stone'); FX().dust(c.clone().setY(0.2), UP, DUST, 16); FX().sparks(c.clone().setY(0.3), null, 10, 0x9ac8ff, 5); Pl().addShake(0.35); }
        if (a.wn < n && s >= a.wn * gap) this.layWires(a, a.wn++, LK);
        // (a pull at them for each set as it springs)
        let up = 0; for (let i = 0; i < n; i++) { const f = s - i * gap - LK; if (f > -0.1 && f < 0.28) up = Math.sin(clamp((f + 0.1) / 0.38, 0, 1) * PI); }
        T.my += 1.5 * up; T.mp -= 0.55 * up; this.put('l', -1.9, 1.25 + 2.6 * up, 3.2 - 0.7 * up, 0.1 + 0.6 * up, 0, 0.7, 0.4); this.put('r', 1.9, 1.45 + 2.4 * up, 3.1 - 0.6 * up, 0.1 + 0.6 * up, 0, 0.6, 0.2); this.kk = up > 0 ? 26 : 7;
        return s > (n - 1) * gap + LK + 0.2 + a.rec;
      }
      // one set of them: LANES lines side by side, one right under you
      layWires(a, i, LK) {
        const P = Pl(), y0 = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z), yw = y0 + [0, 1, -1][i % 3] * PI / 3, dx = Math.sin(yw), dz = Math.cos(yw), D = (this.world.arenaD || this.world.D), m = 1.2, w = this.world; let set = 0; while (this.waves.some((q) => q.set === set)) set++; if (set >= SETS) return;
        const c = P.pos.clone().setY(0), W = { a, set, t: 0, T: LK / this.rt, hit: false, L: [] };
        for (let j = 0; j < LANES; j++) {
          const o = (j - (LANES - 1) / 2) * WIRE.gap, ox = c.x + dz * o, oz = c.z - dx * o; let t0 = -WIRE.half, t1 = WIRE.half;
          for (const [p, d, hi] of [[ox, dx, w.W], [oz, dz, D]]) { if (Math.abs(d) < 1e-4) { if (p < m || p > hi - m) t1 = t0; continue; } const q0 = (m - p) / d, q1 = (hi - m - p) / d; t0 = Math.max(t0, Math.min(q0, q1)); t1 = Math.min(t1, Math.max(q0, q1)); }
          if (t1 - t0 < 3) continue; const A = V(ox + dx * t0, 0.05, oz + dz * t0), B = V(ox + dx * t1, 0.05, oz + dz * t1), tl = G.fx.teleLine(A, B, WIRE.wid, LK, COL.wire); if (tl && tl.v && tl.v.visible) { tl.v.material.uniforms.uH.value = 1.2; tl.v.scale.y = 1.2; } W.L.push({ A, B, yw, len: t1 - t0, n: this.J.wire[set * LANES + j] });
        }
        this.waves.push(W); snd('brTaut', c.clone(), LK / this.rt); snd('brScrape', c.clone(), 0.4);
      }
      updWaves(dt) {
        const P = Pl(); if (!this.waves.length) return; let gone = 0;
        for (const w of this.waves) {
          w.t += dt; const s = w.t - w.T, over = w.off || s > 0.42, up = s < 0 ? 0.03 + 0.05 * Math.max(0, 1 + s / w.T) * (Math.sin(w.t * 61) * 0.5 + 0.5) : s < 0.05 ? s / 0.05 : s < 0.16 ? 1 : Math.max(0.02, 1 - (s - 0.16) / 0.2), run = Math.min(1, w.t / (w.T * 0.45));
          for (const l of w.L) { l.n.visible = !over; if (over) continue; T1.copy(l.A).setY(0); Q0.setFromAxisAngle(UP, l.yw); this.setRootNode(l.n, T1, Q0); l.n.scale.set(1, up, Math.max(0.05, l.len * run)); }
          if (over) { w.done = 1; gone = 1; continue; }
          if (s >= 0 && !w.sp) { w.sp = 1; const k = w.L[Math.floor(w.L.length / 2)]; if (k) snd('brSnap', P.pos.clone().setY(0.4), 1); Pl().addShake(0.3); for (const l of w.L) for (let i = 1; i < 5; i++) { T1.lerpVectors(l.A, l.B, i / 5 + U.rand(-0.06, 0.06)); FX().dust(T1.clone().setY(0.15), UP, DUST, 3); if (i % 2) FX().sparks(T1.clone().setY(0.5), null, 3, 0xa8ccff, 5); } }
          if (s >= 0 && s < 0.12) this.area(() => { if (!w.hit && this.over(1.2) < 0.6) for (const l of w.L) if (segDist(P.pos.x, P.pos.z, l.A, l.B) < WIRE.wid / 2 + 0.05) { w.hit = true; this.hit(NUM.dmg.wires, 'aoe', T1.set(P.pos.x, 0, P.pos.z).clone(), null); this.shove(l.A, 3, 5); break; } }, w, 0, { hit: false }, 0.6);
        }
        if (gone) this.waves = this.waves.filter((w) => !w.done);
      }
      // boards: a hand up into the ceiling, and pieces of it thrown one after another (out of each circle)
      a_tiles(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, n = this.phase >= 2 ? 4 : 3, gap = 0.5 * this.rt, WN = 0.95 * this.rt; a.m = a.m || 0;
        this.face(P.pos, rdt, 2.5); const s = a.t - W, i = Math.floor(s / gap), f = s < 0 ? 0 : (s % gap) / gap, thr = s >= 0 && i < n ? Math.sin(clamp(f / 0.5, 0, 1) * PI) : 0, e = ease(a.t / (W * 0.5));
        T.my = 7.3 + 0.5 * e - 0.5 * thr; T.mp = -0.12 * e + 0.35 * thr; T.mw = 0.3 - 0.6 * thr; T.mr = 0.16 * e; T.hy = 4.6; this.prop('l', 1.0); this.put('r', lerp(1.7, 2.2, thr), lerp(lerp(3, 12.1, e), 7.2, thr), lerp(0.4, 4.3, thr), lerp(2.9, 1.5, thr), 0, lerp(0.7, 0.05, thr), 0.7); if (this.grow[0] > 0) this.put('c', 2.6, lerp(5, 11.2, e) - 2 * thr, -0.4 + 2 * thr, 2.7, 0.2, 0.6, 0.8); this.kk = s < 0 ? 9 : 20;
        if (!a.s0) { a.s0 = 1; snd('brCreak', this.pos.clone().setY(9), 0.7); sfx('attackWind', this.pos.clone().setY(6), false); }
        if (!a.s1 && a.t > W * 0.6) { a.s1 = 1; const p = this.partW(this.J.arm.r.hand, 0, 1.6, 0); snd('brBoard', p); FX().dust(p, UP, 0xc8bc9a, 14); FX().debris(p, this.J.M.dTile, 6, 0.24, 3); }
        while (a.m < n && s >= a.m * gap) {
          const k = a.m++, c = P.pos.clone(); if (k === 1) c.addScaledVector(T1.copy(P.vel).setY(0).clampLength(0, 8), 0.75); else if (k === 3) c.add(V(U.rand(-4, 4), 0, U.rand(-4, 4))); this.arenaClamp(c); c.y = 0; c.y = this.landY(c);
          const b = this.boards.find((q) => !q.on) || this.boards[0], o = this.partW(this.J.arm.r.hand, 0, 1.3, 0); b.on = 2; b.a.copy(o); b.c.copy(c); b.t = 0; b.T = WN / this.rt; b.r = a.r; b.dmg = a.dmg; b.S = {}; b.sp = U.rand(-1, 1); b.n.visible = true; BS.loose(this.mark(c.clone(), a.r, WN, COL.phys, 2.4)); snd('brSnap', o); sfx('whoosh', 0.5, 0.7);
        }
        return s > (n - 1) * gap + 0.4 + a.rec;
      }
      updBoards(dt) {
        const P = Pl();
        for (const b of this.boards) {
          if (b.on !== 2) { if (b.n.visible) b.n.visible = false; continue; }
          b.t += dt; const f = Math.min(1, b.t / b.T), h = Math.min(3.2, Math.max(0.5, 13 - Math.max(b.a.y, b.c.y)) * 0.8); // (thrown up under the ceiling and down)
          T1.lerpVectors(b.a, b.c, f); T1.y = lerp(b.a.y, b.c.y + 0.12, f * f) + Math.sin(f * PI) * h * (1 - f * 0.4);
          Q0.setFromEuler(E0.set(lerp(2.4 + b.sp, PI / 2 * 5, f), b.sp * 5 * (1 - f), b.sp * 3 * (1 - f))); this.setRootNode(b.n, T1, Q0); b.n.visible = true;
          const S = b.S || (b.S = {}), on = (c) => { this.hit(b.dmg, 'aoe', c.clone(), null); this.shove(c, 7, 4); };
          if (f > 0.5 && f < 1) this.downOn(S, V(T1.x, b.c.y, T1.z), 1.5, T1.y - 0.5, { up: 2.4, arc: true }, () => on(b.c));
          if (f >= 1) { b.on = 0; b.n.visible = false; const c = b.c; FX().debris(V(c.x, c.y + 0.4, c.z), this.J.M.dTile, 14, 0.34, 8); FX().dust(V(c.x, c.y + 0.2, c.z), UP, 0xc8bc9a, 18); snd('brBoard', c.clone()); sfx('impact', c.clone(), 'stone'); Pl().addShake(Math.max(0.05, 0.3 - hd(P.pos, c) * 0.015)); this.area(() => { if (!S.air && hd(P.pos, c) < b.r && this.felt(c, b.r, 2.4)) on(c); }, S, 0, { air: false }); }
        }
      }
      // lurk: it leaps to a pillar and hangs behind it with only its hooks showing, goes over to another, comes round that one and down onto the
      // circle (then a shock: jump it). Where there are no pillars (extra's last hall, an odd room) it comes on low over the floor
      a_lurk(a, dt, rdt) {
        const P = Pl(), T = this.T; a.r2 = (a.r2 || 0) + rdt;
        const go = (n) => { a.st = n; a.r2 = 0; }, hop = (to) => { a.from = this.pos.clone(); a.to = to; a.air = clamp(hd(this.pos, to.p) / 26, 0.5, 1.5); a.h = Math.min(4.5, to.p.arc || 4); a.y0 = this.yaw; a.up = a.pl ? 1 : 0; a.pl = to; sfx('whoosh', 0.8, 1.1); snd('brSnap', this.pos.clone().setY(3)); FX().dust(this.pos.clone().setY(0.2), UP, DUST, 14); go(1); };
        if (!a.k1) { a.k1 = 1; a.st = 0; a.r2 = 0; a.next = this.pillarFor(null); a.low = !a.next; snd('brTaut', this.pos.clone().setY(3), 0.55); sfx('attackWind', this.pos.clone().setY(4), true); }
        if (a.st === 0) {   // gathers itself
          const e = ease(a.r2 / 0.4); Object.assign(T, ALL4); T.my = lerp(6.5, 3.3, e); T.mz = lerp(0.4, 1.2, e); T.hy = lerp(4.2, 2.9, e); T.hz = -0.8 * e; T.lz = 2.6; T.rz = 2.4; this.kk = 12; if (a.next) { const w = Math.atan2(a.next.p.x - this.pos.x, a.next.p.z - this.pos.z); this.yaw += U.wrapAngle(w - this.yaw) * Math.min(1, rdt * 7); }
          if (a.r2 > 0.55) { this.hid = 1; if (a.low) { snd('brScrape', this.pos.clone(), 0.5); this.hid = 0; go(2); } else hop(a.next); }
          return false;
        }
        if (a.st === 1) {   // through the air to it, arms first
          const f = Math.min(1, a.r2 / a.air), q = a.to, e = ease(f); this.pos.lerpVectors(a.from, q.p, e).setY(0); this.jumpY = Math.sin(f * PI) * a.h * 0.8; clingPose(T, q.h); const face = Math.atan2(q.p.x - a.from.x, q.p.z - a.from.z), end = Math.atan2(-q.ln.x, -q.ln.z);
          this.yaw += U.wrapAngle((f < 0.55 ? face : end) - this.yaw) * Math.min(1, rdt * 12); if (f < 0.7) { this.put('l', -1.5, 8.6, 4.2, 1.9, 0, 0.1, 1.2); this.put('r', 1.4, 8.0, 4.0, 1.9, 0, 0.1, 0.8); T.mp = 0.4; T.hz = -1.4; T.hy = 4.6; } for (const ft of this.feet) { if (f > 0.7) this.footOn(ft, q); else { ft.fix = null; ft.lift = 1; } } this.kk = 16;
          if (f >= 1) { this.jumpY = 0; const p = V(q.x, 6, q.z).addScaledVector(q.ln, q.h); snd('brHook', p, 1); snd('brScrape', p, 0.3); sfx('impact', p, 'stone'); FX().dust(p, q.ln, 0xc8bc8a, 18); FX().debris(p, this.J.M.dTile, 6, 0.2, 5); Pl().addShake(0.3); a.hops = (a.hops || 0) + 1; go(2); }
          return false;
        }
        if (a.st === 2) {   // hung behind it, or on its way over the floor
          if (a.low) {
            Object.assign(T, ALL4); T.my = 2.5; T.mp = 0.2; T.hy = 2.3; T.mz = 1.6; this.kk = 14; const to = T1.copy(P.pos).sub(this.pos).setY(0), d = to.length() || 1; if (d > 7.5) { to.divideScalar(d); this.stepMove(to.x, to.z, Math.min(10.5, (d - 7) / Math.max(rdt, 1e-3)), rdt); this.yaw += U.wrapAngle(Math.atan2(to.x, to.z) - this.yaw) * Math.min(1, rdt * 9); }
            if (Math.random() < rdt * 12) FX().dust(this.pos.clone().add(V(U.rand(-2, 2), 0.2, U.rand(-2, 2))), UP, DUST, 2); if ((a.dg = (a.dg || 0) - rdt) <= 0) { a.dg = 0.32; snd('brScrape', this.pos.clone(), 0.25); }
            if ((d <= 8 && a.r2 > 0.9) || a.r2 > 2.6) a.tgt = 1;
          } else {
            const q = a.pl; clingPose(T, q.h); for (const ft of this.feet) this.footOn(ft, q); this.kk = 16;
            // (it could only be reached from the side you see: it goes round to the other, a hold at a time)
            if (q.turn && !a.rd) { const e = Math.min(1, a.r2 / q.tt), g = Math.floor(e * 4), f = (g + ease((e * 4 - g) * 1.7)) / 4, w = Math.atan2(q.ln.x, q.ln.z) + q.turn * Math.min(1, f), r = (q.h + REACH) / Math.max(Math.abs(Math.sin(w)), Math.abs(Math.cos(w)), 0.8); this.pos.set(q.x + Math.sin(w) * r, 0, q.z + Math.cos(w) * r); this.yaw = w + PI; T.mr = 0.16 * (g % 2 ? 1 : -1); T.ly += g % 2 ? 0.7 : -0.5; T.ry += g % 2 ? -0.5 : 0.7; if (g !== a.gg) { a.gg = g; snd('brHook', this.pos.clone().setY(6)); } if (e >= 1) { a.rd = 1; a.r2 = 0; } return false; }
            this.pos.copy(q.at); this.yaw = Math.atan2(-q.n.x, -q.n.z); if (a.r2 > 0.3 && a.r2 < 0.42) T.mr = 0.3; // (one start of its shoulders, and still)
            if (!a.cl && a.r2 > 0.3) { a.cl = 1; snd('brCreak', V(q.x, 7, q.z), 0.35); }
            if (a.hops < 2 && a.r2 > 0.55) { const nx = this.pillarFor(q); if (nx) { a.cl = 0; a.rd = 0; a.gg = -1; hop(nx); return false; } a.hops = 2; a.r2 = 0; }
            if (a.hops >= 2 && a.r2 > 0.5) a.tgt = 1;
          }
          if (a.tgt) {
            a.c = this.solid(this.arenaClamp(P.pos.clone().setY(0)), NUM.radius); a.s0 = this.pos.clone(); a.s1 = this.pos.clone();
            if (!a.low) this.wayRound(a); { const at = this.pos.clone(); this.pos.copy(a.s1); const q = BS.leapTo(this, a.c, 3.8); this.pos.copy(at); a.c = V(q.x, 0, q.z); a.h = q.arc; }
            this.hid = 1; a.WN = 1.12; BS.loose(a.tc = G.fx.telegraph(a.c.clone(), a.r, a.WN * this.rt, COL.phys)); snd('brTaut', this.pos.clone().setY(4), 0.46); go(3);
          }
          return false;
        }
        if (a.st === 3) {   // round the edge of it, and down
          const s = a.r2, q = 0.46, yw = Math.atan2(a.c.x - a.s1.x, a.c.z - a.s1.z);
          if (s < q) {
            const e = ease(s / q); if (a.low) { Object.assign(T, ALL4); T.my = lerp(2.6, 2.2, e); T.hz = -1.5; T.mz = 0.9; this.kk = 18; } else { const L = a.pl, A0 = Math.atan2(a.s0.x - L.x, a.s0.z - L.z), A1 = A0 + U.wrapAngle(Math.atan2(a.s1.x - L.x, a.s1.z - L.z) - A0) * e, r = lerp(hd(a.s0, L), hd(a.s1, L), e) + 0.35 * Math.sin(e * PI); this.pos.set(L.x + Math.sin(A1) * r, 0, L.z + Math.cos(A1) * r); clingPose(T, L.h); T.hz = -0.8; for (const ft of this.feet) { ft.fix = null; ft.lift = 1; } this.jumpY = 0.8 * e; this.kk = 20; }
            this.yaw += U.wrapAngle(yw - this.yaw) * Math.min(1, rdt * (a.low ? 12 : 9)); return false;
          }
          if (!a.out) { a.out = 1; a.from2 = this.pos.clone(); a.j0 = this.jumpY; const p = this.pos.clone().setY(5); snd('brShriek', p, 0.6); snd('brSnap', p, 1); sfx('whoosh', 0.7, 1.2); FX().dust(p, UP, 0xc8bc8a, 14); a.h = Math.min(3.8, a.h || 3.8); }
          const f = clamp((s - q) / (a.WN - q), 0, 1); this.pos.lerpVectors(a.from2, a.c, f).setY(0); this.jumpY = Math.sin(f * PI) * a.h + a.j0 * (1 - f); this.yaw += U.wrapAngle(yw - this.yaw) * Math.min(1, rdt * 14); for (const ft of this.feet) { ft.fix = null; ft.lift = 1; } this.kk = 18;
          T.my = 6.2; T.mz = 0.8; T.mp = 0.1 + 0.7 * f; T.hy = 4.4; T.hz = -1.2; T.op = 0.3; this.put('l', -2.4, 8.6 - 5.5 * f, 3.4, 1.9 - 1.2 * f, -0.2, 0.1, 1.3); this.put('r', 2.3, 8.2 - 5.0 * f, 3.3, 1.9 - 1.2 * f, 0.2, 0.05, 0.9); this.put('c', 3.4, 7.5 - 4.5 * f, 1.8, 1.8 - f, 0.4, 0.1, 1.2); this.put('d', -3.4, 7.6 - 4.5 * f, 1.9, 1.8 - f, -0.4, 0.1, 1.2);
          if (f < 1) return false;
          this.jumpY = 0; this.hid = 0; for (const ft of this.feet) ft.lift = 0; this.groundMove(0, 0, 0, 0, NUM.radius); this.placeFeet(); go(4);
          const c = a.c; VX().nova(c.clone(), 9.5, 0.62 / this.rt, { style: 'shock', dome: false, ground: 0xffd080, lin: true, hw: 0.8 }); if (VX().quake) VX().quake(c.clone(), a.r, this.fwd(T1).clone()); FX().dust(c.clone().setY(0.2), UP, DUST, 34); FX().debris(c.clone().setY(0.5), this.J.M.dWire, 12, 0.25, 9); FX().sparks(c.clone().setY(0.3), null, 14, 0xffc070, 8); sfx('impact', c.clone(), 'metal'); sfx('rumble', 0.9, 1.1); snd('brHook', c.clone(), 1); Pl().addShake(0.8); this.look.stir = 3.5;
          this.area(() => { if (hd(P.pos, c) < a.r && P.pos.y < 2.4) { a.hitP = true; this.hit(a.dmg, 'aoe', c.clone(), null); this.shove(c, 12, 6); } }, a, 0, { hitP: false, ring: 0 });
        }
        // (landed: the shock of it goes out over the floor)
        Object.assign(T, ALL4); T.my = 2.9; T.mz = 1.3; T.hy = 2.6; T.lx = -3.4; T.lz = 3.2; T.rx = 3.2; T.rz = 3.0; T.ls = 1; this.kk = a.r2 < 0.2 ? 30 : 6;
        { const s = a.r2 * this.rt, rf = 9.5 * Math.min(1, s / 0.62); if (s < 0.66) this.area(() => { const d = hd(P.pos, a.c); if (!a.hitP && !a.ring && d > a.r && Math.abs(d - rf) < 0.8 && this.over(1.6) < 0.6) { a.ring = 1; this.hit(NUM.dmg.lurkRing, 'aoe', a.c.clone(), null); P.vel.y = Math.max(P.vel.y, 3); } }, a, 0, { hitP: false, ring: 0 }, 0.6); }
        return a.r2 > a.rec;
      }
      // the pillars of the hall as they stand { x, z, h: half as wide }, and the face of one to hang on, away from you: the nearest it can leap to (not `not`)
      pillarFor(not) {
        const w = this.world, P = Pl(), me = this.pos; if (!this.real || w.final || w.abyssIds || w.tiles || this.hu || !w.bossPillars) return null; let best = null;
        for (const p of w.bossPillars) {
          const b = w.query(p.x - 0.2, 1, p.z - 0.2, p.x + 0.2, 7, p.z + 0.2).find((q) => q.y0 < 1 && q.y1 > 8.5 && q.x1 - q.x0 < 4.4 && q.z1 - q.z0 < 4.4); if (!b) continue; const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2; if (not && Math.hypot(x - not.x, z - not.z) < 1) continue;
          const dx = x - P.pos.x, dz = z - P.pos.z, d = Math.hypot(dx, dz); if (d < 6 || d > 36) continue; const hx = (b.x1 - b.x0) / 2 + REACH, hz = (b.z1 - b.z0) / 2 + REACH, face = (n) => V(x + n.x * hx, 0, z + n.z * hz), inside = (q) => q.x > 1.5 && q.z > 1.5 && q.x < w.W - 1.5 && q.z < (w.arenaD || w.D) - 1.5;
          const ax = Math.abs(dx) > Math.abs(dz), n = V(ax ? Math.sign(dx) : 0, 0, ax ? 0 : Math.sign(dz) || 1), h = (ax ? b.z1 - b.z0 : b.x1 - b.x0) / 2, at = face(n); if (!inside(at) || hd(me, at) > 40) continue;
          // (the way there: onto that side of it at once, or onto another and round)
          for (const t of [0, PI / 2, -PI / 2, PI]) {
            const c = Math.round(Math.cos(t)), s = Math.round(Math.sin(t)), ln = V(n.x * c + n.z * s, 0, n.z * c - n.x * s), p0 = face(ln), l = hd(me, p0); if (!inside(p0) || l < 2) continue; const v = (not ? d : l) + Math.abs(t) * 3; if (best && v >= best.v) continue;
            const to = BS.leapTo(this, p0.clone(), 4.5); if (hd(to, p0) > 0.5) continue; best = { x, z, h, n, ln, at, turn: -t, tt: 0.3 * Math.abs(t), p: to, v };
          }
        }
        return best;
      }
      // a foot of it on the face of that pillar
      footOn(f, q) { f.fix = f.fx || (f.fx = V()); const s = f.i ? 1 : -1; f.fix.set(s * Math.min(0.9, q.h * 0.8), f.i ? 2.0 : 3.0, REACH - 0.32); }
      // which side of its pillar to come round for the leap at act.c: the one next to it from which nothing is in the way
      wayRound(a) {
        const L = a.pl, r = hd(a.s0, L), at = this.pos.clone(), A0 = Math.atan2(a.s0.x - L.x, a.s0.z - L.z), wt = Math.atan2(a.c.x - L.x, a.c.z - L.z), sg = Math.sign(U.wrapAngle(wt - A0)) || 1, w = this.world; let ok = false;
        for (const t of [0, sg * 0.9, -sg * 0.9, sg * 1.45, -sg * 1.45, sg * 2.0, -sg * 2.0, PI]) { const q = r * (Math.abs(Math.sin(2 * (A0 + t))) * 0.25 + 1); T8.set(L.x + Math.sin(A0 + t) * q, 0, L.z + Math.cos(A0 + t) * q); if (T8.x < 1.5 || T8.z < 1.5 || T8.x > w.W - 1.5 || T8.z > (w.arenaD || w.D) - 1.5) continue; this.pos.copy(T8); const c = BS.leapTo(this, a.c, 3.8); if (hd(c, a.c) < 0.5) { a.s1 = T8.clone(); ok = true; break; } }
        this.pos.copy(at); return ok;
      }
      // bundles: a fan of clots torn out of itself; where they stick, the ends of them are live for a while (stand between the lines)
      a_volley(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 0.6 * this.rt, last = this.phase >= 3 ? 1 : 0, n = last ? 3 : 5;
        const e = ease(a.t / (W * 0.5)); T.my = 6.9; T.mp = -0.1; T.op = 0.35 * e; T.mz = -0.2; this.put('l', lerp(-3.4, -1.3, e), lerp(3, 6.9, e), lerp(1.4, 1.5, e), 1.4, 1.2, 0.7, 0.6, 0); this.put('r', lerp(3.2, 1.4, e), lerp(3, 7.0, e), lerp(1.4, 1.4, e), 1.4, -1.2, 0.5, 0.5, 0); this.put('c', 1.9, 8.9, -0.6, 2.2, 2.6, 0.8, 0.4); this.kk = 10;
        if (a.t < W) {
          if (!a.tl) this.face(P.pos, rdt, 4); if (e > 0.95) T.mr = 0.1 * (Math.floor(a.t / 0.08) % 2 ? 1 : -1);
          if (!a.tl && a.t >= W - LK) {
            const y0 = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z); a.fl = this.floorOf(3); a.tl = []; a.az = [];
            for (let i = 0; i < n; i++) { const az = y0 + (i - (n - 1) / 2) * 0.28, o = this.pos.clone().setY(0.05), d = V(Math.sin(az), 0, Math.cos(az)); a.az.push(az); const l = G.fx.teleLine(o.clone().addScaledVector(d, 2.4), o.addScaledVector(d, 24), 1.3, W - a.t, COL.elec); if (l && l.v && l.v.visible) { l.v.material.uniforms.uH.value = 2; l.v.scale.y = 2; } a.tl.push(l); }
            snd('brCreak', this.pos.clone().setY(7), 0.5); sfx('attackWind', this.pos.clone().setY(6), false);
          }
          return false;
        }
        T.mp = 0.4; T.my = 6.2; T.mz = 0.7; T.op = 0.1; this.put('l', -2.4, 5.0, 4.9, 1.6, -0.3, 0, 1.3, 0.3); this.put('r', 2.3, 5.2, 4.8, 1.6, 0.3, 0, 1, 0.3); this.put('c', 1.4, 7.4, 3.0, 1.7, 0, 0, 1.2, 0.3); this.kk = 26;
        if (!a.go) { a.go = 1; a.az.forEach((az, i) => { const s = this.shots[(this.shotI = ((this.shotI || 0) + 1)) % BUNDLES], o = this.partW(i < n / 2 ? this.J.arm.l.hand : this.J.arm.r.hand, 0, 0.8, 0); s.on = 1; s.o.copy(this.pos).setY(0).addScaledVector(T1.set(Math.sin(az), 0, Math.cos(az)), 2.4); s.p.copy(o); s.az = az; s.d = 0; s.fl = a.fl; s.h0 = o.y; s.hit = false; s.n.visible = true; s.a = i; }); sfx('whoosh', 0.5, 1.1); snd('brSnap', this.pos.clone().setY(5), 1); FX().debris(this.partW(this.J.mass, 0, 0, 0.8), this.J.M.dWire, 8, 0.2, 7); }
        if (a.t > W + 0.45 * this.rt && (a.step || 0) < last) { a.step = 1; a.t = W - LK - 0.25 * this.rt; a.tl = null; a.go = 0; return false; }
        return a.t > W + 0.4 + a.rec;
      }
      updShots(dt) {
        const P = Pl(), w = this.world;
        for (const s of this.shots) {
          if (!s.on) { if (s.n.visible) s.n.visible = false; continue; }
          if (s.on === 1) {
            const dx = Math.sin(s.az), dz = Math.cos(s.az), st = 19 * dt; s.d += st; s.a += dt * 13; const k = Math.min(1, s.d / 3.5), y = lerp(s.h0, s.fl + 0.95, ease(k)); T1.set(s.o.x + dx * s.d, y, s.o.z + dz * s.d); s.p.lerp(T1, k < 1 ? Math.min(1, dt * 24) : 1); s.p.y = y;
            const wall = this.real && w.raycast && w.raycast(T2.set(T1.x, s.fl + 0.95, T1.z), T3.set(dx, 0, dz), st + 0.4), out = s.d > 21.5 || T1.x < 1 || T1.z < 1 || T1.x > w.W - 1 || T1.z > (w.arenaD || w.D) - 1;
            if (!s.hit && s.d > 0.8 && Math.hypot(P.pos.x - T1.x, P.pos.z - T1.z) < 0.85 && Math.abs(P.pos.y + 0.9 - (s.fl + 0.95)) < 1.3) { s.hit = true; this.hit(NUM.dmg.bundle, 'melee', T1.clone(), 'volt'); }
            Q0.setFromAxisAngle(T4.set(0, 1, 0), s.az); Q1.setFromAxisAngle(T4.set(1, 0, 0), s.a); Q0.multiply(Q1); this.setRootNode(s.n, s.p, Q0); if (Math.random() < dt * 9) FX().sparks(s.p.clone(), null, 2, 0xc8e0ff, 3);
            if (wall || out || s.hit) {
              s.on = 2; s.t = s.hit ? 0.05 : 2.2; const f = w.floorBelow ? w.floorBelow(T1.x, s.fl + 1.2, T1.z) : 0; if (!(f > -1)) { s.on = 0; s.n.visible = false; continue; }
              s.p.set(T1.x - dx * 0.5, f + 0.42, T1.z - dz * 0.5); FX().sparks(s.p.clone(), null, 8, 0xe8f4ff, 6); snd('brSlack', s.p.clone()); sfx('elecSnap', s.p.clone(), 'zone'); Q0.setFromEuler(E0.set(1.2 + Math.random() * 0.5, s.az, Math.random() - 0.5)); this.setRootNode(s.n, s.p, Q0); s.q = Q0.clone();
              if (!s.hit) { const [q, r] = BS.poolAt(V(s.p.x, f, s.p.z), 1.6); C().zone(q, r, 2.2, 'shock', NUM.dmg.shock * this.dmgScale, { enemy: true, elem: 'volt', interval: 0.4, flat: true }); }
            }
          } else { s.t -= dt; this.setRootNode(s.n, s.p, s.q); if (Math.random() < dt * 8) FX().sparks(s.p.clone(), null, 2, 0xe8f4ff, 4); if (s.t <= 0) { s.on = 0; s.n.visible = false; FX().sparks(s.p.clone(), null, 6, 0xc8e0ff, 5); } }
        }
      }
      // rush: on every limb it has along the line until something stops it (step out of the line); against a wall it is a while getting up
      a_rush(a, dt, rdt) {
        const P = Pl(), T = this.T, W = a.wind, LK = 0.95 * this.rt; Object.assign(T, ALL4);
        if (a.t < W) {
          const e = ease(a.t / (W * 0.5)), tight = a.tl ? 1 : 0; T.my = 3.55 - 0.9 * e; T.mz = 1.75 - 0.9 * e; T.hz = -1.15 - 0.6 * e; T.hy = 3.15 + 0.5 * e; T.mr = tight ? 0.08 * (Math.floor(a.t / 0.07) % 2 ? 1 : -1) : 0; T.lz = 3.0; T.rz = 2.8; T.ls = T.rs = 1; T.op = 0.2 * e; if (!a.tl) this.face(P.pos, rdt, 5); this.look.stir = 2; this.kk = 10;
          if (!a.tl && a.t >= W - LK) {
            a.yw = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z); a.L = this.runLen(a.yw, 32); const o = (a.from = this.pos.clone().setY(0.05)), d = V(Math.sin(a.yw), 0, Math.cos(a.yw)); a.tl = G.fx.teleLine(o, o.clone().addScaledVector(d, a.L + NUM.radius), a.wid, W - a.t, COL.phys); snd('brTaut', this.pos.clone().setY(3), LK / this.rt); snd('brScrape', this.pos.clone(), 0.5); sfx('attackWind', this.pos.clone().setY(3), true);
          }
          if (a.tl) this.yaw += U.wrapAngle(a.yw - this.yaw) * Math.min(1, rdt * 10); return false;
        }
        if (!a.end) {
          const dx = Math.sin(a.yw), dz = Math.cos(a.yw), st = Math.min(25 * rdt, a.L - (a.d || 0)); this.yaw = a.yw; const x0 = this.pos.x, z0 = this.pos.z, hit = this.groundMove(dx, dz, 1, st, NUM.radius * 0.85); a.d = (a.d || 0) + st; this.mv = 2.2; a.g = (a.g || 0) + rdt * 15; if (!a.s0) { a.s0 = 1; snd('brShriek', this.pos.clone().setY(3), 0.7); }
          // (each limb thrown forward by itself, none in step with another)
          const lim = (k, x, ph, s) => { const c = Math.cos(a.g + ph); this.put(k, x, 1.1 + 1.7 * Math.max(0, c), s + 1.9 * Math.sin(a.g + ph), 0.5 + 0.7 * Math.max(0, c), 0, 0.2, 1); }; lim('l', -2.9, 0, 3.2); lim('r', 2.7, 1.9, 3.0); lim('c', 3.0, 3.6, 1.2); lim('d', -3.0, 5.0, 1.4); for (const ft of this.feet) { const q = a.g + (ft.i ? 4.2 : 0.9); (ft.fix = ft.fx || (ft.fx = V())).set(ft.i ? 1.15 : -1.2, 0.9 * Math.max(0, Math.cos(q)), T.hz - 0.5 + 1.5 * Math.sin(q)); } T.mw = 0.16 * Math.sin(a.g); T.mr = 0.12 * Math.sin(a.g + 1); T.my = 3.2 + 0.35 * Math.sin(a.g * 2); T.mz = 1.9; this.kk = 24;
          if ((a.fs = (a.fs || 0) - rdt) <= 0) { a.fs = 0.13; snd('brHook', this.pos.clone()); FX().dust(this.pos.clone().setY(0.2), UP, DUST, 8); if (Math.random() < 0.5) FX().sparks(this.pos.clone().add(V(U.rand(-2, 2), 0.2, U.rand(-2, 2))), null, 4, 0xffc070, 5); Pl().addShake(0.15); }
          this.each(a, 0, { hitP: false }, () => { if (!a.hitP && hd(P.pos, this.pos) < NUM.radius + 0.35 && (P.pos.x - this.pos.x) * dx + (P.pos.z - this.pos.z) * dz > -1 && P.pos.y < 3.4 && P.pos.y > -0.9) { a.hitP = true; this.hit(a.dmg, 'melee', this.pos.clone().setY(1.5), null); const side = T5.set(dz, 0, -dx), k = (P.pos.x - this.pos.x) * side.x + (P.pos.z - this.pos.z) * side.z >= 0 ? 1 : -1; P.vel.addScaledVector(side, 13 * k); P.vel.y = Math.max(P.vel.y, 6); } });
          // (stopped, or turned aside by something put in its way since: it does not slide past it out of its lane)
          const stuck = hit && (Math.hypot(this.pos.x - x0, this.pos.z - z0) < st * 0.35 || Math.abs((this.pos.x - a.from.x) * dz - (this.pos.z - a.from.z) * dx) > 0.4);
          if (stuck || a.d >= a.L - 0.01) { a.end = 1; a.et = 0; for (const ft of this.feet) ft.fix = null; this.placeFeet(); a.crash = stuck || a.wallEnd || this.atWall(a.yw); if (a.crash) { const c = this.pos.clone().addScaledVector(V(dx, 0, dz), 2.4).setY(1.6); FX().dust(c, UP, 0xc8bc8a, 30); FX().debris(c, this.J.M.dWire, 14, 0.25, 9); FX().sparks(c, null, 16, 0xffc070, 8); sfx('impact', c, 'metal'); snd('brHook', c, 1); snd('brSlack', c.clone()); sfx('rumble', 0.8, 1.1); Pl().addShake(0.7); } }
          return false;
        }
        a.et += rdt; if (a.crash) { const e = ease((a.et - 0.12) / 0.3) * (1 - ease((a.et - 1.25) / 0.25)); for (const n of KEYS) T[n] = lerp(ALL4[n], DOWN[n] ?? ALL4[n], e); T.op = 0.4 * e; this.look.fl = Math.max(this.look.fl, 0.3); this.kk = a.et < 0.2 ? 24 : 7; } else { T.my = 3.2; this.kk = 8; }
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
      placeAll() { this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true); this.placeFeet(); for (const h of this.hands) { h.sw = false; h.w = 0; } }
      placeFeet() { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); for (const f of this.feet) { const x = FOOT0[f.i].x, z = FOOT0[f.i].z; f.p.set(this.pos.x + x * c + z * s, 0, this.pos.z - x * s + z * c); f.sw = false; f.t = 1; } }
      // its feet stand where they stand until it has gone on without them; then one is thrown after it, the other dragged (this one stays low)
      stepFeet(dt) {
        const sp = (this.mv > 1.7 ? 7 : 5.2) * Math.max(1, this.speedK), sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), wide = this.A.cr > 0.5 ? 1.25 : 1, zz = this.A.hz * 0.8;
        for (const f of this.feet) {
          const o = this.feet[1 - f.i], F = this.F[f.i], x = FOOT0[f.i].x * wide, z = FOOT0[f.i].z + zz, want = T0.set(this.pos.x + x * cs + z * sn, 0, this.pos.z - x * sn + z * cs);
          if (f.fix) { f.p.copy(want); f.sw = false; f.t = 1; F.x = damp(F.x, f.fix.x, 22, dt); F.y = damp(F.y, f.fix.y, 22, dt); F.z = damp(F.z, f.fix.z, 22, dt); F.up = f.fix.y > 0.12 ? 1 : 0; continue; }
          if (f.lift) { f.p.copy(want).addScaledVector(this.fwd(T1), -0.9 - 0.3 * f.i); f.p.y = this.jumpY + 0.9 + 0.5 * f.i; f.sw = false; f.t = 1; F.up = 1; } else {
            if (f.sw) { f.t += dt * sp; const e = ease(f.t); f.p.lerpVectors(f.from, f.to, e); f.p.y = Math.sin(Math.min(1, f.t) * PI) * (f.i ? 0.14 : 0.7); F.up = 0; if (f.t >= 1) { f.sw = false; f.p.copy(f.to); f.p.y = 0; this.footfall(f.p, f.i); } }
            else if (!o.sw) { f.p.y = 0; const d = hd(f.p, want); if (d > 7) { f.p.copy(want); } else if (d > (this.mv > 0.05 ? 0.9 : 0.45)) { f.sw = true; f.t = 0; f.from.copy(f.p); f.to.copy(want); if (this.mv > 0.05) { T1.copy(want).sub(f.p).setY(0); if (T1.lengthSq() > 1e-4) f.to.addScaledVector(T1.normalize(), 0.6); } if (f.i && this.real && !this.dead) snd('brScrape', f.p.clone(), 0.2); } } else f.p.y = 0;
          }
          this.toRoot(f.p, T1); F.x = T1.x; F.y = f.p.y; F.z = T1.z;
        }
      }
      footfall(p, i) { const P = Pl(), d = hd(P.pos, p); FX().dust(p.clone().setY(0.1), UP, DUST, 4); if (d < 32) { snd('brHook', p.clone(), i ? 0 : 1); P.addShake(Math.max(0, 0.16 - d * 0.007)); } this.sway = i ? -1 : 1; this.swayT = 0.12; }
      // the hands, when it is not striking: each lies where it lies on the floor and is dragged after it (all fours: set down in turn, as the feet are)
      stepHands(dt) {
        const A = this.A, B = this.B, idle = !this.act && this.state === 'fight' && !this.dead && this.real, four = A.cr > 0.5, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
        for (const n of KEYS) B[n] = A[n];
        for (const h of this.hands) {
          if (h.i > 1 && !(this.grow[h.i - 2] > 0.5)) continue; const k = h.k, low = four || k === 'l'; h.w = damp(h.w, idle && low ? 1 : 0, idle ? 9 : 26, dt); const x = A[k + 'x'], y = A[k + 'y'], z = A[k + 'z'], want = T0.set(this.pos.x + x * cs + z * sn, y, this.pos.z - x * sn + z * cs);
          if (h.w < 0.05) { h.p.copy(want); h.sw = false; continue; }
          if (h.sw) { h.t += dt * (four ? 5.5 : 6.5); h.p.lerpVectors(h.from, h.to, ease(h.t)); h.p.y = y + Math.sin(Math.min(1, h.t) * PI) * (four ? 0.9 : 0.12); if (h.t >= 1) { h.sw = false; if (four) this.footfall(T1.copy(h.p).setY(0), 1); } }
          else { h.p.y = y; const d = hd(h.p, want), o = this.hands[h.i ^ 1]; if (d > 5) h.p.copy(want); else if (d > (four ? 0.95 : 1.15) && (!four || !o.sw)) { h.sw = true; h.t = 0; h.from.copy(h.p); h.to.copy(want); if (this.mv > 0.05) { T1.copy(want).sub(h.p).setY(0); if (T1.lengthSq() > 1e-4) h.to.addScaledVector(T1.normalize(), 0.6); } if (!four) snd('brScrape', h.p.clone().setY(0.2), 0.22); } }
          this.toRoot(h.p, T1); B[k + 'x'] = lerp(x, T1.x, h.w); B[k + 'y'] = lerp(y, h.p.y, h.w); B[k + 'z'] = lerp(z, T1.z, h.w);
        }
      }
      // from one held picture to the next: a new one some ten times a second, gone to at once, and held. Only the blows (kk over 15) run smooth
      animate(dt) {
        const T = this.T, H = this.H, A = this.A, J = this.J, kk = this.kk || 6, smooth = kk > 15;
        if (this.twT > 0) this.twT -= dt; if (this.swayT > 0) this.swayT -= dt;
        if (smooth) for (const n of KEYS) H[n] = T[n];
        else if ((this.tick -= dt) <= 0) { const st = (this.tick = 0.065 + 0.055 * Math.random()), q = 1 - Math.exp(-kk * 1.7 * st); for (const n of KEYS) { H[n] += (T[n] - H[n]) * q; if (Math.abs(T[n] - H[n]) < 0.012) H[n] = T[n]; } if (this.twT > 0) H[this.twK] += this.twV; if (this.swayT > 0) { H.mr += 0.055 * this.sway; H.my -= 0.12; H.hr -= 0.05 * this.sway; } }
        for (const n of KEYS) A[n] = damp(A[n], H[n], smooth ? (HANDK.has(n) ? kk : Math.min(kk, 17)) : 30, dt);
        this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.yaw; this.root.updateMatrixWorld(true);
        this.stepFeet(dt); this.stepHands(dt);
        if (!this.dead) { if (this.phase >= 2 && this.state !== 'shift') this.grow[0] = Math.min(1, this.grow[0] + dt * 5); if (this.phase >= 3 && this.state !== 'shift') this.grow[1] = Math.min(1, this.grow[1] + dt * 5); }
        poseJ(J, this.B, this.F, this.jumpY, this.drawLash(), this.grow);
        const b = this.look; J.cry.visible = b.cry > 0.01; J.sig.position.set(b.lamp, b.stir, 0); J.sig2.position.set(b.cry, this.phase - 1, this.lampOut > 0 ? 1 : 0); J.sig3.position.set(b.stir, b.fl, 0);
      }
      // the arm let out along its line, and drawn in again
      updLash(dt) { const l = this.lash; if (!l) return; if (l.back) { l.k -= dt * 3.4; if (l.k <= 0) this.lash = null; } else { l.t += dt; l.k = Math.min(1, l.t / 0.1); } }
      drawLash() {
        const l = this.lash, O = this.O, B = this.B; O.l = O.r = null; if (!l) return null; const k = l.sd, b = this.Ob, e = l.back ? easeIn(l.k) : l.k, y0 = l.fl + 0.45;
        T1.copy(l.o).addScaledVector(l.dir, 2.6 + (l.len - 4.4) * e); this.toRoot(T1, T2); T2.y = y0; b.w.set(lerp(B[k + 'x'], T2.x, sst(0, 0.12, e)), lerp(B[k + 'y'], T2.y, sst(0, 0.12, e)), lerp(B[k + 'z'], T2.z, sst(0, 0.12, e)));
        T1.copy(l.o).addScaledVector(l.dir, 2.4 + 2.4 * e); this.toRoot(T1, T2); T2.y = y0 + 0.5; b.e.lerpVectors(this.e0, T2, sst(0, 0.35, e));
        T1.copy(this.pos).add(l.dir); this.toRoot(T1, T2); b.d.set(T2.x, -0.12, T2.z).normalize(); b.g = 1 + 0.8 * sst(0.25, 0.9, e); O[k] = b; return O;
      }
      // ---------------------------------------------------------------- what every page works out for itself (a guest's copy too: it has the joints)
      updateHits() {
        const J = this.J; if (!this.dead) rigUp(J); this.readLooks(); super.updateHits(); if (!this.main) return;
        const F = J.F, m = this.root.matrixWorld, L = this.main.hitW; for (let i = 0; i < HITS.length; i++) { const q = HITS[i], w = L[this.nH + i].w; if (q[4] && J.arm[q[4]].g.position.z < 0.6) { w.set(0, -60, 0); continue; } const a = q[0] * 3, b = q[1] * 3, t = q[2]; w.set(lerp(F[a], F[b], t), lerp(F[a + 1], F[b + 1], t), lerp(F[a + 2], F[b + 2], t)).applyMatrix4(m); }
      }
      readLooks() {
        // one of a group wears the look of its place in it (here and on a guest's page alike: BS.place gives both the place), unless told otherwise
        if (!this._vSet && this.mbI !== undefined && this._vI !== this.mbI && BS.list && BS.list.filter(Boolean).length > 1) { this._vI = this.mbI; this.variant = this.mbI % VARS.length; applyVariant(this.J, this.variant); this._rm = 0; }
        const J = this.J, M = J.M, now = performance.now() / 1000, dt = Math.min(0.1, now - (this._lt || now)); this._lt = now;
        const lamp = J.sig.position.x, cry = J.sig2.position.x, out = J.sig2.position.z > 0.5, fl = J.sig3.position.y;
        // a light that is failing: it drops out for a moment at a time
        const bz = Math.sin(now * 37) * Math.sin(now * 23.3 + 1) * Math.sin(now * 6.1), f = (fl > 0.03 && 0.5 + 0.5 * bz < fl * 0.62 ? 0.12 : 1) * (0.96 + 0.04 * Math.sin(now * 90)), on = out ? 0 : lamp * f, dim = this.dead ? this._dim ?? 1 : 1;
        // (the shriek head on: an eye that stands in it would see nothing but white)
        let inC = 0; if (cry > 0.01) { const e = G.camera.position, m = this.root.matrixWorld.elements; inC = sst(CRY.half + 0.3, CRY.half - 0.04, Math.abs(U.wrapAngle(Math.atan2(e.x - m[12], e.z - m[14]) - this.root.rotation.y))); }
        const op = clamp(-J.shell.dl.rotation.y / 1.25, 0, 1); M.lamp.color.copy(M.lampC).multiplyScalar((0.03 + Math.min(on, 3.4 - 1.5 * inC) * lerp(1.15, 1.9, op)) * dim); M.halo.opacity = on > 0.02 ? (0.05 + 0.12 * Math.min(3.4, on) * lerp(0.7, 1.2, op)) * dim * (1 - 0.4 * inC) : 0; J.halo.visible = M.halo.opacity > 0.01;
        this.uT = ((this.uT || 0) + dt * 1.35) % 1; M.cry.userData.u.uT.value = this.uT; M.cry.opacity = cry * lerp(0.5, 0.2, inC);
        if (!this.real) { M.wire.userData.u.uRim.value.setRGB(0.4, 0.38, 0.32); M.limb.userData.u.uRim.value.setRGB(0.4, 0.38, 0.32); return; }
        // the light of its own hall lies in the colours of what is drawn there (field_backroom.js): its edges take the colour of the place it stands in
        if (!((this._rm = (this._rm || 0) - dt) > 0)) { this._rm = 0.2; const e = this.root.matrixWorld.elements, w = this.world, B = G.Backroom && G.Backroom.T; let c = null; if (B && B.lightAt && w && w._brL) { try { c = B.lightAt(w, e[12], e[14]); } catch (x) { c = null; } } if (c) rimOf(J, c[0], c[1], c[2]); else rimOf(J, 0.5, 0.48, 0.42); }
        const L = this.light; J.lampJ.getWorldPosition(L.pos); L.pos.addScaledVector(T0.set(Math.sin(this.root.rotation.y), 0, Math.cos(this.root.rotation.y)), 1.3); L.color.setHex(J.v.glow); L.intensity = !this._off ? (on * lerp(5, 11, op) + cry * 26) * dim / (G.LIGHT_K || 1) : 0; L.range = 14 + 8 * cry;
        if (on > 0.25 && !this.dead) { sfx('elecHum', 'fbbr' + (this.mbI | 0), 'zone', L.pos, 0.2 + 0.4 * Math.min(2, on * (0.4 + 0.6 * op))); this._hm = 1; } else if (this._hm) { this._hm = 0; sfx('elecHumStop', 'fbbr' + (this.mbI | 0), 0.15); }
      }
      // ---------------------------------------------------------------- the fall
      // the pose taken back from the joints as they stand (a guest's copy is posed by the host's snapshots and falls on its own from here)
      adoptPose() {
        const J = this.J; this.root.updateMatrixWorld(true); this.pos.set(this.root.position.x, 0, this.root.position.z); this.yaw = this.root.rotation.y; this.phase = Math.max(this.phase || 1, Math.round(J.sig2.position.y) + 1);
        const L = []; const keep = (n) => L.push({ n, p: n.position.clone(), q: n.quaternion.clone() }); keep(J.mass); keep(J.hip); for (const k of AK) { keep(J.arm[k].el); keep(J.arm[k].hand); } for (const k of LK2) { keep(J.leg[k].kn); keep(J.leg[k].ft); } this._pj = L; this._placed = 1; rigUp(J);
      }
      kill() {
        super.kill(); this.adoptPose(); this.endAct(true); this.state = 'dead'; this.lash = null; this.waves = []; for (const n of [...this.J.wire, ...this.J.tile, ...this.J.fly, this.J.cry]) n.visible = false; for (const s of this.shots) s.on = 0; for (const b of this.boards) b.on = 0;
        this._dim = 1; this.lampOut = 0; const p = this.pos.clone().setY(6); snd('brShriek', p, 1.1); snd('brCreak', p, 1.2);
      }
      // the lines of a limb let go of whatever they hung from (from here on they lie where they fall; an arm let out along the floor as it was
      // struck down stays as long as it was let out, not drawn in to the length it hangs at)
      loose(names) {
        const J = this.J, R = this._ropes || (this._ropes = []);
        for (const k of names) { const b = LB[k]; if (!b || !(J.thin[k] > 0.1)) { J.thin[k] = 0; continue; } const n = b.n, p = new Float32Array(n * 3), q = new Float32Array(n * 3), len = []; for (let i = 0; i < n * 3; i++) { p[i] = J.F[b.i * 3 + i]; q[i] = p[i] - (Math.random() - 0.5) * 0.05; } for (let i = 0; i < n - 1; i++) len.push(Math.max(b.ys[i + 1] - b.ys[i], Math.hypot(p[i * 3 + 3] - p[i * 3], p[i * 3 + 4] - p[i * 3 + 1], p[i * 3 + 5] - p[i * 3 + 2]))); R.push({ k, b, n, p, q, len, t: 0, fl: new Float32Array(n).fill(1e9) }); }
      }
      // (the hand goes with its arm, the hooks with the hand)
      tie(a, i, b) { const R = this._ropes, A = R.find((r) => r.k === a), B = R.find((r) => r.k === b); if (A && B) (B.on = B.on || []).push([A, i < 0 ? A.n + i : i]); }
      floorY(x, z) { if (!this.world.tiles) return 0; const s = Math.sin(this.yaw), c = Math.cos(this.yaw), y = this.world.floorBelow ? this.world.floorBelow(this.pos.x + x * c + z * s, 1, this.pos.z - x * s + z * c) : 0; return y > -1 ? 0 : -30; }
      runRopes(dt) {
        const J = this.J, R = this._ropes; if (!R) return; const h = Math.min(dt, 0.033), g = 24 * h * h;
        for (const r of R) {
          r.t += dt; const { p, q, n, len, fl } = r;
          for (let i = 0; i < n; i++) { const o = i * 3, on = p[o + 1] < 0.09, f = on ? 0.55 : 0.988; for (let c = 0; c < 3; c++) { const v = (p[o + c] - q[o + c]) * f; q[o + c] = p[o + c]; p[o + c] += v; } p[o + 1] -= g; }
          for (let it = 0; it < 5; it++) {
            if (r.on) for (const [A, j] of r.on) { p[0] = A.p[j * 3]; p[1] = A.p[j * 3 + 1]; p[2] = A.p[j * 3 + 2]; }
            for (let i = 0; i < n - 1; i++) { const a = i * 3, b = a + 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.hypot(dx, dy, dz) || 1e-4, w = (d - len[i]) / d * 0.5; p[a] += dx * w; p[a + 1] += dy * w; p[a + 2] += dz * w; p[b] -= dx * w; p[b + 1] -= dy * w; p[b + 2] -= dz * w; }
            for (let i = 0; i < n; i++) { const o = i * 3; if (p[o + 1] < 0.07) { if (fl[i] > 1e8) { fl[i] = this.floorY(p[o], p[o + 2]); if (!r.snd && fl[i] === 0) { r.snd = 1; if (r.n > 5) { const w = T8.set(p[o], 0, p[o + 2]).applyMatrix4(this.root.matrixWorld); snd(Math.random() < 0.5 ? 'brSlack' : 'brHook', w.clone()); FX().dust(w.clone().setY(0.1), UP, DUST, 5); } } } if (fl[i] === 0) p[o + 1] = 0.07; } }
          }
          J.F.set(p, r.b.i * 3);
        }
      }
      // it is wrung once more, the arms drop off it, the knees go and the tangle comes to pieces over the floor; the lines thin away until the knot
      // round the light is all that is left, and that goes out
      updateDeath(dt) {
        if (this.hu) return this.quietDeath(dt);
        const k = (this.deathT += dt), J = this.J, lk = this.look, P = Pl(); this.t += dt; this._dt = dt; const D1 = 1.15, D2 = 1.75;
        J.sig.position.x = k < 4.75 ? (k < D2 ? 2.2 : 1.15) : 0; J.sig3.position.y = lk.fl = k < D2 ? 0.7 : k < 4.2 ? 0.35 : 1.5; J.sig2.position.z = 0; this._dim = k < 4.75 ? 1 : Math.max(0, 1 - (k - 4.75) * 6);
        if (k < D2) {
          if ((this._dk = (this._dk || 0) - dt) <= 0) { this._dk = 0.07 + Math.random() * 0.05; const q = Math.min(1, k / 0.8) * 0.9; this._dv = this._pj.map(() => [U.rand(-1, 1) * q, U.rand(-0.6, 1) * q, U.rand(-1, 1) * q]); }
          this._pj.forEach((o, i) => { const v = this._dv[i], m = i === 0 ? 0.32 : i === 1 ? 0.12 : i > 9 ? 0 : 0.55, up = i === 0 ? 0.45 * ease(k / 0.6) : 0, s = Math.min(1, dt * 30); o.n.position.x += (o.p.x + v[0] * m - o.n.position.x) * s; o.n.position.y += (o.p.y + v[1] * m + up - o.n.position.y) * s; o.n.position.z += (o.p.z + v[2] * m - o.n.position.z) * s; if (i < 2) { E0.set(v[2] * 0.2, v[1] * 0.35, v[0] * 0.24, 'YXZ'); o.n.quaternion.slerp(Q0.copy(o.q).multiply(Q1.setFromEuler(E0)), s); } });
          { const o = 0.55 * ease(k / 0.7), S = J.shell; S.dl.rotation.y = Math.min(S.dl.rotation.y, -1.25 * o); S.dr.rotation.y = Math.max(S.dr.rotation.y, 1.2 * o); }
          if (Math.random() < dt * 9) { const p = this.partW(J.mass, U.rand(-1, 1), U.rand(-0.6, 0.6), 0.5); snd('brSnap', p); FX().debris(p, J.M.dWire, 4, 0.22, 6); FX().sparks(p, null, 5, LENS, 5); }
          rigUp(J);
          if (!this._d1 && k > D1) { this._d1 = 1; for (const a of AK) { this.loose(['arm' + a, 'hand' + a, ...CLAW[a].map((c, i) => 'claw' + a + i)]); this.tie('arm' + a, -1, 'hand' + a); CLAW[a].forEach((c, i) => this.tie('hand' + a, 0, 'claw' + a + i)); } snd('brSnap', this.pos.clone().setY(6), 1); snd('brSlack', this.pos.clone().setY(3)); }
        } else {
          if (!this._d2) { this._d2 = 1; this.breakUp(); }
          for (const o of this._bits) {
            o.v.y -= 20 * dt; o.n.position.addScaledVector(o.v, dt); E0.set(o.w.x * dt, o.w.y * dt, o.w.z * dt); o.n.quaternion.premultiply(Q0.setFromEuler(E0));
            if (o.n.position.y < o.r) { if (o.fl === undefined) o.fl = this.floorY(o.n.position.x, o.n.position.z); if (o.fl === 0) { if (o.v.y < -4) { const w = o.n.getWorldPosition(T8).clone().setY(0.2); snd('brHook', w, 1); FX().dust(w, UP, DUST, 12); FX().debris(w.clone().setY(0.6), J.M.dWire, 6, 0.22, 5); P.addShake(Math.max(0, 0.35 - this.playerDistH() * 0.012)); } o.n.position.y = o.r; o.v.y = o.v.y < -4 ? -o.v.y * 0.22 : 0; o.v.x *= 0.6; o.v.z *= 0.6; o.w.multiplyScalar(0.45); } }
            // (it settles flat, and goes down into nothing)
            if (o.k !== 'lamp') { const s = sst(0.25, 0.9, k - D2), g = sst(o.at, o.at + 0.9, k); o.n.scale.set((1 + 0.18 * s) * (1 - 0.6 * g), Math.max(0.02, (1 - 0.5 * s) * (1 - g)), (1 + 0.18 * s) * (1 - 0.6 * g)); if (g >= 1) o.n.visible = false; }
          }
        }
        if (this._ropes) { this.runRopes(dt); for (const r of this._ropes) { const h = h2(r.b.i, 3, 5), at = 3.0 + 1.0 * h; J.thin[r.k] = Math.min(J.thin[r.k], 1 - sst(at, at + 0.75, k)); } skinUp(J); }
        if (!this._d3 && k > 4.75) { this._d3 = 1; const p = this.partW(J.lampJ, 0, 0, 0.2); FX().sparks(p, null, 18, LENS, 6); snd('brGlass', p); sfx('elecSnap', p, 'arc'); }
        this.root.updateMatrixWorld(true); this.readLooks();
        if (k > 5.3) {
          this._off = 1; const c = this.partW(J.lampJ, 0, 0, 0).setY(0.4); FX().dust(c, UP, DUST, 30); FX().smoke(c, 14, 2.4, 0x6a6252, 1.0, 2.0); FX().debris(c, J.M.dWire, 12, 0.2, 5); snd('brSnap', c.clone(), 1); sfx('rumble', 0.9, 0.9); P.addShake(0.4);
          this.dispose(); BS.active = null; BS.defeated(this); return true;
        }
        return false;
      }
      // the tangle, its light, the hip: each a piece of its own from here
      breakUp() {
        const J = this.J, S = J.shell; this.loose(['spine', ...LK2.map((k) => 'leg' + k), ...LK2.flatMap((k) => TOE.map((c, i) => 'toe' + k + i))]); for (const k of LK2) TOE.forEach((c, i) => this.tie('leg' + k, -1, 'toe' + k + i));
        for (const r of this._ropes) if (r.k === 'spine' || r.k.startsWith('leg')) for (let i = 0; i < r.n; i++) { const w = 0.03 * (1 - i / r.n); r.q[i * 3] = r.p[i * 3] - (Math.random() - 0.5) * w * 3; r.q[i * 3 + 2] = r.p[i * 3 + 2] - (Math.random() - 0.5) * w * 3; }
        J.mass.updateMatrix(); const M = J.mass.matrix.clone(), m = new THREE.Matrix4(), s = V(); const bit = (k, n, r, at, v, w) => { n.updateMatrix(); if (n.parent === J.mass) { m.multiplyMatrices(M, n.matrix); m.decompose(n.position, n.quaternion, s); } this._bits.push({ k, n, r, at, v, w }); };
        this._bits = []; bit('dl', S.dl, 0.45, 3.2, V(-2.6, 1.4, 1.8), V(0.8, -1.2, 1.6)); bit('dr', S.dr, 0.42, 3.5, V(2.8, 1.8, 1.4), V(0.6, 1.4, -1.8)); bit('back', S.back, 0.5, 3.7, V(-0.4, 0.4, -1.8), V(-1.1, 0.3, 0.3)); bit('top', S.top, 0.3, 3.3, V(0.6, 3.2, -0.8), V(1.8, 0.5, 0.9)); bit('bot', S.bot, 0.7, 3.4, V(0.3, -0.4, 0.4), V(0.5, 0.2, -0.6)); bit('lamp', J.lampJ, 0.34, 9, V(0.1, 0.6, 0.9), V(-1.0, 0, 0.2)); bit('hip', J.hip, 0.3, 3.6, V(0.3, 0, -0.5), V(-0.5, 0.4, 1.0));
        J.mass.position.set(0, 0, 0); J.mass.quaternion.identity(); for (const c of [J.core, J.linL, J.linR]) if (c) c.visible = false;
        const c = this.pos.clone().setY(3); snd('brSlack', c.clone()); snd('brSnap', c.clone(), 1); snd('brCreak', c.clone(), 0.6); FX().dust(c.clone().setY(1), UP, DUST, 26); FX().debris(c.clone().setY(5), J.M.dWire, 18, 0.26, 7); sfx('rumble', 1.2, 1.0);
      }
      // the codex: it stands there
      showPose() { this.state = 'fight'; this.tall = 0; this._dt = 0; this.idlePose(); for (const q of [this.H, this.A, this.B]) Object.assign(q, this.T); this.placeAll(); this.animate(0); this.updateHits(); }
    }

    // ---------------------------------------------------------------- the attack list (tests/bosstest.js forces each in turn; onto: how high
    // a floor it gets to, ontoLow: its shock or its line there: bosses.js)
    const D = NUM.dmg;
    const ATTACKS = [
      { k: 'swipe', wind: 1.05, r: 8, dmg: D.sweep, max: 7.6, w: 2.4, rec: 0.5, combo: 1, onto: 2.2 },
      { k: 'slam', wind: 1.35, r: 3.3, dmg: D.slam, max: 10.5, w: 2.1, rec: 0.95, onto: 2.4, ontoLow: 1.6 },
      { k: 'reach', wind: 1.35, dmg: D.reach, len: 22, wid: 2.6, min: 4.5, max: 20, w: 2.0, rec: 0.6, onto: 3 },
      { k: 'shriek', wind: 1.1, dmg: D.shriek, min: 3, max: 16, w: 1.6, rec: 0.8, gap: 12, heavy: 1, onto: 5.5 },
      { k: 'wires', wind: 0.8, dmg: D.wires, max: 24, w: 1.5, rec: 0.6, gap: 8, onto: 1.2 },
      { k: 'tiles', wind: 0.9, r: 2.6, dmg: D.tile, min: 5, w: 1.8, rec: 0.7, onto: 99 },
      { k: 'lurk', wind: 1.0, r: 4.2, dmg: D.lurk, min: 5, w: 1.3, rec: 1.2, gap: 16, heavy: 1, onto: 2.2, ontoLow: 1.6 },
      { k: 'volley', wind: 1.15, dmg: D.bundle, min: 6.5, max: 26, w: 1.7, rec: 0.6, phase: 2, onto: 3 },
      { k: 'rush', wind: 1.35, dmg: D.rush, wid: 5, min: 5, w: 1.9, phase: 3, onto: 3 },
    ];
    BS.CLS[ID] = Lodger;
    // in a group: its two plain moves are the sweep and the bundles (multiboss.js), it may stand two or three together, and its shapes are warmed with the hall's
    { const mo = BS.multiOk; if (mo) BS.multiOk = (id) => id === ID || mo(id); }
    // (a model on its own - the codex, by whose box it is framed and measured - goes without what is not shown of it, unless whole)
    let whole = false;
    { const W = G.Warm, lk = W && W.lateKit; if (lk) W.lateKit = function () {
      const kit = lk.apply(this, arguments);
      try {
        const GM = G.game, ids = (GM && GM.bossIds) || [];
        if (kit && GM.stage === 'boss' && ids.includes(ID)) { whole = true; const m = BS.buildModelOnly(ID, 5); if (m && m.root) { m.root.traverse((o) => { o.visible = true; o.frustumCulled = false; }); kit.add(m.root); } }
      } catch (e) { if (W.log) console.warn('warm kit fb_backroom', e); }
      whole = false;
      return kit;
    }; }
    if (BS.buildModelOnly) { const bm = BS.buildModelOnly; BS.buildModelOnly = function () { const m = bm.apply(this, arguments); if (m && m.boss instanceof Lodger) { try { m.boss.showPose(); if (!whole) { const off = []; m.root.traverse((o) => { if (!o.visible) off.push(o); }); for (const o of off) o.removeFromParent(); } } catch (e) { console.error(e); } } return m; }; }

    // ---------------------------------------------------------------- the hall: it is standing there already, dark and turned away, before anyone has come in
    const LG = G.LevelGen, lb = LG && LG.boss;
    if (lb && !lb._fbBack) {
      LG.boss = function (area, seed, bossId) {
        const w = lb.apply(this, arguments);
        try {
          const ids = Array.isArray(bossId) ? bossId : [bossId];
          if (w && w.group && ids.includes(ID) && w.arenaCenter && !w.final && !w.abyssIds) { // (not in extra's last hall of falling tiles: bossabyss.js)
            const n = ids.length, sp = SPREAD[n] || [0]; w.fbBackProps = [];
            ids.forEach((id, i) => {
              if (id !== ID) return; const g = new THREE.Group(), J = buildBody(g), x = w.arenaCenter.x + (sp[i] || 0), z = w.arenaCenter.z - 8, T = G.Backroom && G.Backroom.T; applyVariant(J, n > 1 ? i % VARS.length : 0); J.M.lamp.color.copy(J.M.lampC).multiplyScalar(0.03); J.halo.visible = false; for (const q of [...J.fly, ...J.tile, ...J.wire, J.cry]) q.removeFromParent();
              poseJ(J, Object.assign({}, REST, TALL), FOOT0.map((f) => ({ x: f.x, y: 0, z: f.z, up: 0 })), 0, null, [0, 0]); rigUp(J); if (T && T.lightAt && w._brL) rimOf(J, ...T.lightAt(w, x, z)); else rimOf(J, 0.5, 0.48, 0.42); g.position.set(x, 0, z); g.rotation.y = TURNED; g.userData.sk = J.sk; w.group.add(g); w.fbBackProps.push(g);
            });
          }
        } catch (e) { console.error(e); }
        return w;
      };
      LG.boss._fbBack = true;
    }
  }
  G.FBossBackroom = { NUM, VARS, buildBody, applyVariant, poseJ, rigUp, rimOf, REST, TALL, CRAWL, FOOT0, LB, CRY, WIRE };
  if (typeof document !== 'undefined' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
