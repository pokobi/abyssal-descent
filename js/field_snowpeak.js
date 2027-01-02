'use strict';
// 吹雪の山頂 (snowpeak, the middle tier), on a framework of its own: the top of a high mountain, open to the sky on two sides. Shelves of rock
// under snow, each an outline of its own (an F(x, z): how far inside it a point lies), joined by slopes of snow, a ridge, rope bridges over
// the drop; under them cloud, beyond it other peaks. Over all of it one wind that never turns while you are there (the field's one device):
// it carries who is in the air, hastens the walk down it and holds back the walk up it, and never moves who stands.
// Who falls comes back to the last firm ground (w.killY, player.js fellInPit).
(function () {
  const LG = G.LevelGen, H = LG._, F = G.FieldGen, FB = F._, U = G.U, TR = G.Terrain;
  const SP = (G.Snowpeak = {});
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const T0 = G.Backroom.T, MM = T0.MM, quad = T0.quad;
  const noop = () => {}, PI = Math.PI, TAU = PI * 2;
  // a number from 0 to 1 by place (the field's dice are not thrown for looks)
  const hsh = (x, z, k) => { let h = Math.imul(Math.round(x * 97) | 0, 374761393) ^ Math.imul(Math.round(z * 89) | 0, 668265263) ^ Math.imul((k | 0) + 1, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k], tin = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]], lerp = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, v) => { const t = cl((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  // a smooth unevenness between -1 and 1; and one of several sizes, by noise
  const wav = (x, y, k) => Math.sin(x * 1.31 + 2.1 * Math.sin(y * 0.73 + k)) * 0.5 + Math.sin(y * 1.17 + x * 0.57 + k * 1.7) * 0.5;
  // (from a table of numbers, 128 m before it comes again: asked half a million times for an area)
  const lattice = (sd) => { const T = new Float32Array(16384); let h = sd | 0; for (let i = 0; i < 16384; i++) { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; T[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    return (x, z) => { const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = (j & 127) << 7, b = ((j + 1) & 127) << 7, c = i & 127, d = (i + 1) & 127, p = T[a + c], q = T[b + c]; const r = p + (T[a + d] - p) * u; return r + (q + (T[b + d] - q) * u - r) * v; }; };
  const NA = lattice(0x51a7), NB = lattice(0x2c19), nz2 = (x, z) => NA(x, z) * 2 - 1;

  // ================================================================ the look of the place
  // (a low sun from the west over a sea of cloud: warm on what faces it, blue in the shade)
  G.Tex.BIOMES.snowpeak = { name: '吹雪の山頂', stone: '#6c727c', stone2: '#5c626c', floor: '#aab4c4', trim: '#8a909a', rock: '#4c525c', wood: '#6a5a48', fog: '#a9b6cf', fogD: 0.0050, hemiS: '#8fa9dc', hemiG: '#7f8cab', amb: 0.62, moon: '#ffc890', moonI: 2.5, torch: '#ffa050', cloth: '#a03c28', accent: 'rocks', outdoor: 'snow', sky: ['#1f4384', '#7189bd', '#f6b27c'], sunDir: [-0.80, 0.40, 0.30], sunCol: [1.0, 0.76, 0.46], stars: false, mtnCol: 0x8a9ab8, leaf: 0x5c6c5c };

  // the sky over it: the clear morning, snow driven by, a blizzard, the sun gone red. What falls goes the way the wind blows there
  { const S = G.Sky, flake = (o, v, up) => { const r = Object.assign({ kind: 'dot', roof: true, col: 0xf0f4fc, a: 0.85, sway: 0.7, size: 0.055, max: 7, tone: 0.25 }, o); Object.defineProperty(r, 'vel', { enumerable: true, get() { const d = G.world && G.world.wind || { x: 1, z: 0 }; return [d.x * v, up, d.z * v]; } }); return r; };
    const few = flake({ n: 520, size: 0.045 }, 5.5, -1.1), snow = flake({ n: 1700 }, 8.5, -2.0), storm = flake({ n: 3200, size: 0.075, a: 0.95 }, 18, -3.0);
    // (in the blizzard also streaks of snow close by and clouds of it run over the ground, down the wind)
    const along = (r, k, fn) => Object.defineProperty(r, k, { enumerable: true, get() { const d = G.world && G.world.wind || { x: 1, z: 0 }; return fn(d); } }), streak = along({ kind: 'rain', n: 1500, col: 0xf0f4fc, a: 0.5, len: 1.1 }, 'vel', (d) => [d.x * 26, -5, d.z * 26]), cloud = along({ kind: 'bank', n: 52, a: 0.5 }, 'wind', (d) => [d.x * 8, d.z * 8]);
    if (S && S.V) S.V.snowpeak = [
      { id: 'clear', name: '朝焼け', w: 4, p: [few], cl: [0.30, 0.18, 0.4, 0, 1.2, 1, 1] },
      { id: 'snow', name: '地吹雪', w: 3, fogD: 1.35, fog: '#b9c3d8', k: 0.5, amb: 1.04, moonI: 0.86, sunK: 0.75, p: [snow], el: 'ice', cl: [0.55, 0.28, 0.2, 0.15, 2.0, 0.9, 0.6] },
      { id: 'storm', name: '猛吹雪', w: 1.5, fogD: 2.8, fog: '#9fadc6', k: 0.85, amb: 1.04, moonI: 0.4, sky: ['#3c4c6c', '#74859f', '#a3afc2'], sunK: 0.15, p: [storm, streak, cloud], el: 'ice', cl: [0.85, 0.42, 0, 0.3, 2.2, 0.8, 0] },
      { id: 'red', name: '赤い夜明け', w: 1, moon: '#ff9a70', fog: '#b08a92', k: 0.45, hemiS: '#8a86c0', sky: ['#1e2c58', '#7c6a92', '#f09060'], sunCol: [1.0, 0.5, 0.3], p: [few], cl: [0.42, 0.28, 0.45, 0, 1.0, 1, 1] },
    ]; }

  // ---------------------------------------------------------------- surfaces (baked on the GPU by gfx.js, X.tex)
  const SURF = {
    // snow packed by the wind: long low ridges along u, a crust broken here and there (5 m a tile)
    spSnow: [1024, 1.0, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 w = vec2(fbm(uv, 4., 1.) - .5, fbm(uv, 4., 2.) - .5); float a = fbmA(uv + w * .10, vec2(5., 22.), 3.), b = fbmA(uv + w * .06, vec2(13., 50.), 4.), n1 = fbm(uv, 4., 5.), n2 = fbm(uv, 60., 6.), n3 = vnoise(uv * 420., 420., 7.);
  float r1 = 1. - abs(a * 2. - 1.), r2 = 1. - abs(b * 2. - 1.), cr = smoothstep(.55, .72, n1), lip = smoothstep(.80, .97, r1);
  h = .34 + lip * .22 + r2 * .16 * cr + (n2 - .5) * .10 + (n1 - .5) * .2;
  vec3 c = mix(vec3(.68, .745, .86), vec3(.88, .895, .92), clamp(.35 + lip * .35 + r2 * .25 + (n2 - .5) * .5, 0., 1.)); c *= .95 + n3 * .07; c = mix(c, vec3(.70, .78, .90), smoothstep(.60, .30, a) * .35);
  col = S(c); rough = .82 - lip * .1; metal = 0.;
}`],
    // dark schist in tilted beds: ledge over ledge, each bed another depth and shade, broken across in places, rime on the ledges (5 m a
    // tile, up is v)
    spRock: [1024, 2.0, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 w = vec2(fbm(uv, 3., 1.) - .5, fbm(uv, 3., 2.) - .5), w2 = vec2(fbm(uv, 11., 11.) - .5, fbm(uv, 11., 12.) - .5); float n1 = fbm(uv, 3., 3.), n2 = fbm(uv, 26., 4.), n4 = fbm(uv, 70., 14.), n3 = vnoise(uv * 380., 380., 5.);
  float by = (uv.y + w.y * .07 + w2.y * .014) * 7. + uv.x, k = floor(by), f = fract(by), e = hash12(vec2(mod(k, 7.), 3.)), e2 = hash12(vec2(mod(k + 1., 7.), 3.)); float d = mix(e, e2, smoothstep(.78, .98, f)); float fb = fract((uv.y + w.y * .07 + w2.y * .02) * 29. + uv.x * 3.), lam = smoothstep(.0, .25, fb) * smoothstep(1., .7, fb);
  float cx = (uv.x + w.x * .10 + w2.x * .03) * 6. + e * 5.3, cf = abs(fract(cx) - .5) * 2., cr = smoothstep(.965, .995, cf) * step(.35, hash12(vec2(mod(floor(cx + .5), 64.), k))), blk = hash12(vec2(floor(cx + .5), k + 7.));
  float rg = 1. - abs(fbm(uv + w * .2, 7., 8.) * 2. - 1.);
  h = .16 + d * .26 + blk * .14 + lam * .06 + (n2 - .5) * .24 + (n4 - .5) * .12 + rg * .12 - cr * .16 - smoothstep(.1, .0, f) * .12;
  vec3 c = mix(vec3(.19, .205, .235), vec3(.385, .395, .415), clamp(d * .4 + blk * .25 + n1 * .5 + (n2 - .5) * .5, 0., 1.)) * (.86 + (n4 - .5) * .5 + (n3 - .5) * .14); c = mix(c, vec3(.33, .275, .225), smoothstep(.56, .72, fbm(uv, 5., 18.)) * .45); c *= 1. - cr * .55; c *= mix(.62, 1., smoothstep(.0, .14, f)); c *= .88 + lam * .14;
  c = mix(c, vec3(.74, .79, .87), smoothstep(.22, .03, f) * smoothstep(.56, .74, fbm(uv, 9., 16.)) * .5); col = S(c); rough = .9 - n2 * .1; metal = 0.;
}`],
    // ice, deep blue, white cracks run through it, bubbles held in it (3 m a tile)
    spIce: [1024, 0.7, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 w = vec2(fbm(uv, 4., 1.) - .5, fbm(uv, 4., 2.) - .5); float n1 = fbm(uv, 3., 3.), n2 = fbm(uv, 24., 4.); float c1 = smoothstep(.978, .998, 1. - abs(fbm(uv + w * .22, 3., 5.) * 2. - 1.)), c2 = smoothstep(.972, .996, 1. - abs(fbm(uv + w * .1 + .4, 9., 6.) * 2. - 1.)) * smoothstep(.45, .62, n1), halo = smoothstep(.80, 1., 1. - abs(fbm(uv + w * .22, 3., 5.) * 2. - 1.)), strat = .5 + .5 * sin((uv.y + w.y * .1) * 6.2832 * 7. + n1 * 4.);
  float bub = smoothstep(.20, .10, voro(uv, 60., 8.).x) * smoothstep(.52, .66, fbm(uv, 6., 9.));
  vec3 c = mix(vec3(.13, .25, .34), vec3(.36, .53, .62), n1 * .6 + n2 * .2 + strat * .2); c = mix(c, vec3(.52, .67, .75), halo * .22); c = mix(c, vec3(.74, .83, .88), max(c1 * .45, c2 * .3)); c = mix(c, vec3(.78, .88, .94), bub * .6);
  float fr = smoothstep(.50, .86, fbm(uv, 5., 10.)) * .8; c = mix(c, vec3(.80, .86, .91), fr * .7); h = .5 + (n2 - .5) * .16 - c1 * .2 + fr * .12; col = S(c); rough = .14 + fr * .5 + c1 * .2; metal = 0.;
}`],
    // timber grey from the weather: grain raised by frost, splits, nail stains, rime in the grain (2 m a tile, along u)
    spWood: [1024, 1.2, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float w = (fbm(uv, 4., 1.) - .5) * .05, a = fbmA(uv + vec2(0., w), vec2(2., 46.), 2.), b = fbmA(uv + vec2(0., w), vec2(4., 130.), 3.), n1 = fbm(uv, 4., 4.), n3 = vnoise(uv * 320., 320., 5.), sp = smoothstep(.93, .99, 1. - abs(fbmA(uv + vec2(0., w), vec2(1., 15.), 6.) * 2. - 1.));
  vec3 kn = voro(uv * vec2(1., 1.), 5., 7.); float kt = smoothstep(.16, .05, kn.x) * step(.72, kn.z);
  vec3 c = mix(vec3(.31, .285, .26), vec3(.47, .44, .405), a * .45 + b * .55) * (.78 + n1 * .36 + (n3 - .5) * .1); c = mix(c, vec3(.19, .165, .145), kt * .6); c = mix(c, vec3(.11, .098, .09), sp * .6); c = mix(c, vec3(.60, .63, .68), smoothstep(.50, .74, fbm(uv, 7., 9.)) * b * .38);
  h = .5 + (a - .5) * .3 + (b - .5) * .3 - sp * .42 + kt * .1; col = S(c); rough = .9; metal = 0.;
}`],
    // a wall of stones laid dry, each another size, snow blown into the joints (2.4 m a tile, up is v)
    spWall: [1024, 1.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 30., 2.), n3 = vnoise(uv * 320., 320., 3.); float row = floor(uv.y * 9.), fy = fract(uv.y * 9.), nx = 4. + floor(hash12(vec2(row, 5.)) * 3.), o = hash12(vec2(row, 9.)), X = uv.x * nx + o + (fbm(uv, 9., 4.) - .5) * .16, kx = floor(X), fx = fract(X), id = hash12(vec2(mod(kx, nx), row));
  float e = min(min(fx, 1. - fx) * 9. / nx * 1.1, min(fy, 1. - fy)) + (n2 - .5) * .10, st = smoothstep(.03, .17, e), dome = smoothstep(.0, .42, e);
  vec3 c = mix(vec3(.25, .265, .29), vec3(.47, .475, .48), id * .7 + n1 * .3) * (.80 + n2 * .34 + (n3 - .5) * .16); c = mix(c, vec3(.42, .36, .29), step(.74, id) * .5); c *= .62 + .38 * dome; c = mix(vec3(.10, .105, .12), c, st); float sn = (1. - st) * smoothstep(.52, .68, fbm(uv, 7., 6.)); c = mix(c, vec3(.80, .85, .92), sn * .9);
  h = .12 + st * .3 + dome * .22 + id * .14 + (n2 - .5) * .16 + sn * .2; col = S(c); rough = .92; metal = 0.;
}`],
    // heavy cloth, woven, faded by the sun (1 m a tile)
    spCloth: [512, 0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float a = .5 + .5 * sin(uv.x * 6.2832 * 64.), b = .5 + .5 * sin(uv.y * 6.2832 * 64.), ch = step(.5, fract(uv.x * 32. + step(.5, fract(uv.y * 32.)) * .5)), n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 24., 2.);
  float t = mix(a, b, ch); vec3 c = vec3(.80) * (.72 + n1 * .34 + (n2 - .5) * .2) * (.86 + t * .16); c = mix(c, vec3(.9), smoothstep(.62, .78, fbm(uv, 7., 3.)) * .3); h = .4 + t * .3 + (n1 - .5) * .3; col = S(c); rough = .95; metal = 0.;
}`],
  };
  const regSurf = () => { const X = G.GFX; if (X && X.EXSRC) for (const k in SURF) if (!X.EXSRC[k]) X.EXSRC[k] = SURF[k]; };
  regSurf();

  // snow that lies on a thing: where its faces look up (before the picture's own unevenness is counted in, by which its edge is ragged).
  // lo, hi: how far up a face must look for the first and for all of it
  function snowy(m, sn, lo, hi) {
    const u = { uSnT: { value: sn && sn.map || null }, uSnK: { value: new THREE.Vector2(lo, hi) } }; if (!u.uSnT.value) return m;
    m.onBeforeCompile = (q) => {
      q.uniforms.uSnT = u.uSnT; q.uniforms.uSnK = u.uSnK;
      q.vertexShader = 'varying vec3 vSnP;\n' + q.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  { vec4 snQ = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n  snQ = instanceMatrix * snQ;\n#endif\n  vSnP = (modelMatrix * snQ).xyz; }');
      q.fragmentShader = 'varying vec3 vSnP; uniform sampler2D uSnT; uniform vec2 uSnK; float snW = 0.;\n' + q.fragmentShader
        .replace('#include <map_fragment>', '#include <map_fragment>\n  { vec3 snN = inverseTransformDirection(normalize(vNormal), viewMatrix); vec3 snA = texture2D(uSnT, vSnP.xz * .2).rgb, snB = texture2D(uSnT, vSnP.zx * .043 + vSnP.y * .05).rgb; float snL = dot(diffuseColor.rgb, vec3(.333)); snW = smoothstep(uSnK.x, uSnK.y, snN.y + (snB.r - .62) * .9 + (.13 - snL) * .9); diffuseColor.rgb = mix(diffuseColor.rgb, snA, snW); }')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, .84, snW);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize(mix(normal, nonPerturbedNormal, snW * .8));');
    };
    m.customProgramCacheKey = () => 'spSnowy'; m.userData.snowy = [lo, hi]; return m;
  }
  const GC = {}, gk = (k, f) => GC[k] || (GC[k] = f());
  const canvasTex = (wd, ht, draw) => { const c = document.createElement('canvas'); c.width = wd; c.height = ht; const g = c.getContext('2d'); draw(g, wd, ht); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const haloTex = () => canvasTex(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.3, 'rgba(255,255,255,.42)'); q.addColorStop(0.65, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
  // what hangs or flies in the wind, by the time of the game: a is how far from where it is held (0) to its free end (1)
  const WT = { value: 0 }, WD = { value: new THREE.Vector2(1, 0) };
  function flying(m) {
    m.onBeforeCompile = (q) => { q.uniforms.uWT = WT; q.uniforms.uWD = WD;
      q.vertexShader = 'uniform float uWT; uniform vec2 uWD;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  { float a = clamp(uv.x, 0., 1.), ph = dot(position.xz, vec2(.37, .53)), s = uWT * 7.5 + ph - a * 7.; transformed.xz += vec2(-uWD.y, uWD.x) * (sin(s) * .30 + sin(s * 1.7 + 1.3) * .12) * a; transformed.y += (sin(s * .8 + 2.) * .13 - .10) * a; }'); };
    m.customProgramCacheKey = () => 'spFlying'; return m;
  }

  const MK = ['spSnow', 'spRock', 'spBare', 'spIce', 'spWood', 'spWall', 'spCloth', 'spFlag', 'spRope', 'spIron', 'spGlow', 'spHalo', 'spBlack'];
  function mats(w) {
    const M = G.Tex.materials('snowpeak');
    if (!M.spSnow) {
      regSurf();
      const X = G.GFX, t = G.Tex.tex || {};
      const tx = (n, fb) => { let r = null; try { r = X && X.tex ? X.tex(n) : null; } catch (e) { r = null; } return r || fb || {}; };
      const mat = (tex, ns, extra) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: tex.map || null, normalMap: tex.normalMap || null, color: new THREE.Color(0xffffff), roughness: 1, metalness: 0 }, tex.orm ? { roughnessMap: tex.orm, aoMap: tex.orm } : null, extra || {})); m.normalScale.set(ns, ns); return m; };
      const bare = (o) => new THREE.MeshBasicMaterial(Object.assign({ color: 0xffffff }, o)), sn = tx('spSnow', t.smooth), rk = tx('spRock', t.smooth);
      const L = {
        spSnow: mat(sn, 1.0), spRock: mat(rk, 1.3), spBare: mat(rk, 1.5), spIce: mat(tx('spIce', t.smooth), 0.7, { envMapIntensity: 1.1 }), spWood: mat(tx('spWood', t.wood), 1.1), spWall: mat(tx('spWall', t.smooth), 1.4),
        spCloth: mat(tx('spCloth', t.smooth), 0.7, { side: THREE.DoubleSide }), spFlag: mat(tx('spCloth', t.smooth), 0.5, { side: THREE.DoubleSide }), spRope: mat(tx('spCloth', t.smooth), 0.8, { color: new THREE.Color('#b8a888') }), spIron: new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.62, metalness: 0.55 }),
        spGlow: bare({}), spHalo: bare({ map: gk('haloT', haloTex), blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide }), spBlack: new THREE.MeshStandardMaterial({ color: 0x0a0b0d, roughness: 1 }),
      };
      const SN = { spRock: [0.42, 0.66], spBare: [0.90, 1.16], spWood: [0.66, 0.90], spWall: [0.60, 0.84] };
      for (const k of MK) { const m = L[k]; m.name = k; if (m.isMeshStandardMaterial && k !== 'spIce') m.envMapIntensity = 0.4; M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; for (const q of [m, c]) { if (SN[k]) snowy(q, sn, ...SN[k]); if (k === 'spFlag') flying(q); } }
      // the stone, the flags and the timber of what every field shares in this field's own
      const as = (k, from, color) => { const m = L[from].clone(); if (color) m.color.set(color); M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; if (SN[from]) for (const q of [m, c]) snowy(q, sn, ...SN[from]); };
      as('wall', 'spWall'); as('block', 'spWall', '#e4e8f0'); as('trim', 'spWall', '#ffffff'); as('rock', 'spRock'); as('floor', 'spSnow'); as('cobble', 'spSnow'); as('wood', 'spWood', '#d8ccb8'); as('woodDark', 'spWood', '#9a8c7c');
    }
    if (w && w.mats && w.mats.vc && w.mats.vc !== M.vc) for (const k of MK) if (!w.mats.vc[k]) w.mats.vc[k] = M.vc[k];
    return M;
  }

  // ================================================================ drawing kit
  // What is built is set down first, its boxes at once and its look put off (K.q); what gives light says so (K.emit). Then K.flush draws it
  // all, every corner in the light that falls there: the sun and the sky are the scene's own; here the warmth of lamps, the shade under what stands over a place
  const I4 = new THREE.Matrix4();
  const TUNE = { lo: [0.93, 0.95, 1.0], hi: [1.04, 1.02, 1.0], y0: -3, y1: 7 };
  function kit(w) {
    if (w._sp) return w._sp;
    const em = [], q = [], C = 9, cells = new Map(), key = (i, j) => (i + 500) * 4096 + j + 500;
    const K = { w, em, q, soft: new G.Batch(), dim: [] };
    K.emit = (x, y, z, c, k, r) => { em.push([x, y, z, c[0] * k, c[1] * k, c[2] * k, r || 5]); };
    // (a place under something: k of the open light is left there, out to r)
    K.shade = (x, z, r, k, y1) => { K.dim.push([x, z, r, k, y1 === undefined ? 99 : y1]); };
    K.draw = (fn) => { q.push(fn); };
    const SOFT = new Set(['spHalo', 'spFlag']);
    K.g = (mk) => (w.batch._grp ? (SOFT.has(mk) ? K.soft : w.batch)._grp(mk) : null);
    const sort = () => { cells.clear(); const put = (e, R, v) => { for (let i = Math.floor((e[0] - R) / C); i <= Math.floor((e[0] + R) / C); i++) for (let j = Math.floor((e[1] - R) / C); j <= Math.floor((e[1] + R) / C); j++) { const k = key(i, j); let a = cells.get(k); if (!a) cells.set(k, a = { e: [], d: [] }); v(a); } }; for (const e of em) put([e[0], e[2]], e[6] * 2.5, (a) => a.e.push(e)); for (const d of K.dim) put(d, d[2], (a) => a.d.push(d)); K.done = em.length + K.dim.length; };
    const knee = (v) => (v < 1.25 ? v : 1.25 + (v - 1.25) / (1 + (v - 1.25) * 0.6));
    // the light at a point (nx, ny, nz: the way the face there looks, if it is one)
    K.light = (x, y, z, nx, ny, nz) => {
      if (K.done !== em.length + K.dim.length) sort();
      const t = ss(TUNE.y0, TUNE.y1, y), un = 1 + 0.10 * wav(x * 0.34, z * 0.34, 3), b = (1 + (ny || 0) * 0.10) * un; let k0 = 1; const a = cells.get(key(Math.floor(x / C), Math.floor(z / C)));
      if (a) for (const d of a.d) { if (y > d[4]) continue; const u = Math.hypot(x - d[0], z - d[1]) / d[2]; if (u < 1) k0 *= d[3] + (1 - d[3]) * ss(0.55, 1, u); }
      let r = lerp(TUNE.lo[0], TUNE.hi[0], t) * b * k0, g = lerp(TUNE.lo[1], TUNE.hi[1], t) * b * k0, l = lerp(TUNE.lo[2], TUNE.hi[2], t) * b * k0;
      if (a) for (const e of a.e) { const dx = e[0] - x, dy = e[1] - y, dz = e[2] - z, R = e[6] * 2.5, d2 = dx * dx + dy * dy + dz * dz, m = R * R; if (d2 >= m) continue; const f = 1 - d2 / m; let k = f * f / (1 + d2 * 3.2 / (e[6] * e[6])); if (nx !== undefined) { const c = 0.5 + 0.5 * (dx * nx + dy * ny + dz * nz) / (Math.sqrt(d2) + 0.3); if (c <= 0) continue; k *= c; } r += e[3] * k; g += e[4] * k; l += e[5] * k; }
      return [knee(r), knee(g), knee(l)];
    };
    // a skin: P(i, j) -> [x, y, z] for i 0..nu, j 0..nv, smooth, lit at every corner. o: wrap (i runs round: the last column lies on the first;
    // it looks away from the middle of each ring), flip (the other way: seen from within), uv(i, j), c colour or c(i, j, x, y, z), raw
    K.skin = (mk, nu, nv, P, o) => {
      const G0 = K.g(mk); if (!G0) return; const N = nu + 1, Q = new Float64Array(N * (nv + 1) * 3), W = o.wrap, b = G0.p.length / 3, cf = typeof o.c === 'function';
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = P(i, j), k = (j * N + i) * 3; Q[k] = p[0]; Q[k + 1] = p[1]; Q[k + 2] = p[2]; }
      const at = (i, j, a) => Q[(j * N + i) * 3 + a]; let out = o.flip ? -1 : 1;
      const nrm = (i, j) => { const i0 = i > 0 ? i - 1 : W ? nu - 1 : 0, i1 = i < nu ? i + 1 : W ? 1 : nu, j0 = Math.max(0, j - 1), j1 = Math.min(nv, j + 1), ux = at(i1, j, 0) - at(i0, j, 0), uy = at(i1, j, 1) - at(i0, j, 1), uz = at(i1, j, 2) - at(i0, j, 2), vx = at(i, j1, 0) - at(i, j0, 0), vy = at(i, j1, 1) - at(i, j0, 1), vz = at(i, j1, 2) - at(i, j0, 2), x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, L = Math.hypot(x, y, z); return L > 1e-9 ? [x / L, y / L, z / L] : null; };
      if (W) { let s = 0; for (const j of [nv >> 1, nv >> 2, Math.min(nv, (nv * 3) >> 2)]) { let cx = 0, cy = 0, cz = 0; for (let i = 0; i < nu; i++) { cx += at(i, j, 0) / nu; cy += at(i, j, 1) / nu; cz += at(i, j, 2) / nu; } for (let i = 0; i < nu; i += Math.max(1, nu >> 3)) { const n = nrm(i, j); if (n) s += n[0] * (at(i, j, 0) - cx) + n[1] * (at(i, j, 1) - cy) + n[2] * (at(i, j, 2) - cz); } } if (s < 0) out = -out; }
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const x = at(i, j, 0), y = at(i, j, 1), z = at(i, j, 2), n = nrm(i, j) || nrm(i, j ? j - 1 : 1) || [0, out, 0], nx = n[0] * out, ny = n[1] * out, nz = n[2] * out, L = o.raw ? [1, 1, 1] : K.light(x + nx * 0.3, y + ny * 0.3, z + nz * 0.3, nx, ny, nz), c = cf ? o.c(i, j, x, y, z, ny) : o.c || [1, 1, 1], uv = o.uv(i, j, x, y, z);
        G0.p.push(x, y, z); G0.n.push(nx, ny, nz); G0.u.push(uv[0], uv[1]); G0.c.push(c[0] * L[0], c[1] * L[1], c[2] * L[2]);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (o.hole && o.hole(i, j)) continue; const p = b + j * N + i, r = p + 1, s = p + N, t = s + 1; if (out > 0) G0.i.push(p, r, t, p, t, s); else G0.i.push(p, t, r, p, s, t); }
    };
    // a flat face from O along U and W, seen from the side n looks to; uv [u0, v0, u1, v1]
    K.face = (mk, O, U, W, n, uv, c, o) => {
      const G0 = K.g(mk); if (!G0) return; const st = (o && o.st) || 2.5, lu = Math.hypot(...U), lv = Math.hypot(...W), nu = Math.max(1, Math.min(60, Math.ceil(lu / st))), nv = Math.max(1, Math.min(24, Math.ceil(lv / st))), b = G0.p.length / 3, k0 = (o && o.g0) || 0;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = i / nu, e = j / nv, x = O[0] + U[0] * a + W[0] * e, y = O[1] + U[1] * a + W[1] * e, z = O[2] + U[2] * a + W[2] * e, L = o && o.raw ? [1, 1, 1] : K.light(x + n[0] * 0.3, y + n[1] * 0.3, z + n[2] * 0.3, n[0], n[1], n[2]), s = k0 ? 1 - k0 * Math.max(0, 1 - Math.abs(y - (o.gy || 0)) / 0.9) : 1; G0.p.push(x, y, z); G0.n.push(n[0], n[1], n[2]); G0.u.push(uv[0] + (uv[2] - uv[0]) * a, uv[1] + (uv[3] - uv[1]) * e); G0.c.push(c[0] * L[0] * s, c[1] * L[1] * s, c[2] * L[2] * s); }
      const cx = U[1] * W[2] - U[2] * W[1], cy = U[2] * W[0] - U[0] * W[2], cz = U[0] * W[1] - U[1] * W[0], up = cx * n[0] + cy * n[1] + cz * n[2] > 0, N = nu + 1;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = b + j * N + i, r = p + 1, s = p + N, t = s + 1; if (up) G0.i.push(p, r, t, p, t, s); else G0.i.push(p, t, r, p, s, t); }
    };
    K.box = (mk, x0, y0, z0, x1, y1, z1, o, m) => {
      o = o || {}; const s = 1 / (o.uv || 2), c = o.c || [1, 1, 1], sk = o.sk || '', X = x1 - x0, Y = y1 - y0, Z = z1 - z0, oo = { raw: o.raw, g0: o.g === undefined ? (y0 < 0.3 && Y > 0.5 ? 0.3 : 0) : o.g, st: o.st, gy: m ? m.elements[13] : 0 }, e = m && m.elements;
      const P = (x, y, z) => (e ? [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]] : [x, y, z]), D = (x, y, z) => (e ? [e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z] : [x, y, z]);
      const f = (k, O, U, W, n, uv) => { if (!sk.includes(k)) K.face(mk, P(...O), D(...U), D(...W), D(...n), uv.map((q) => q * s), c, oo); };
      f('e', [x1, y0, z1], [0, 0, -Z], [0, Y, 0], [1, 0, 0], [-z1, y0, -z0, y1]); f('w', [x0, y0, z0], [0, 0, Z], [0, Y, 0], [-1, 0, 0], [z0, y0, z1, y1]); f('s', [x0, y0, z1], [X, 0, 0], [0, Y, 0], [0, 0, 1], [x0, y0, x1, y1]); f('n', [x1, y0, z0], [-X, 0, 0], [0, Y, 0], [0, 0, -1], [-x1, y0, -x0, y1]);
      f('t', [x0, y1, z1], [X, 0, 0], [0, 0, -Z], [0, 1, 0], [x0, -z1, x1, -z0]); if (y0 > 0.02 || m) f('b', [x0, y0, z0], [X, 0, 0], [0, 0, Z], [0, -1, 0], [x0, z0, x1, z1]);
    };
    K.geo = (mk, geo, m, c, raw) => { const e = m.elements, L = raw ? [1, 1, 1] : K.light(e[12], e[13] + 0.5, e[14]), B = SOFT.has(mk) ? K.soft : w.batch; if (B.geo) B.geo(mk, geo, m, { tint: tin(c, L) }); };
    // a tube along points, each [x, y, z, r]; len: metres a tile up its bark
    K.pipe = (mk, pts, seg, c, o) => {
      const n = pts.length - 1, fr = []; let up = [0, 1, 0], L = 0; const Ls = [0];
      for (let j = 0; j <= n; j++) { const a = pts[Math.max(0, j - 1)], b = pts[Math.min(n, j + 1)], d = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); if (j) { L += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1], pts[j][2] - pts[j - 1][2]); Ls.push(L); } const u = V(...up); if (j === 0 && Math.abs(d.y) > 0.9) u.set(1, 0, 0); u.addScaledVector(d, -u.dot(d)).normalize(); up = [u.x, u.y, u.z]; fr.push([u, V(0, 0, 0).crossVectors(d, u)]); }
      const rep = Math.max(1, Math.round(TAU * pts[0][3] / 1.5)) / 2;
      K.skin(mk, seg, n, (i, j) => { const a = i / seg * TAU, p = pts[j], [u, v] = fr[j], cu = Math.cos(a) * p[3], cv = Math.sin(a) * p[3]; return [p[0] + u.x * cu + v.x * cv, p[1] + u.y * cu + v.y * cv, p[2] + u.z * cu + v.z * cv]; }, Object.assign({ wrap: true, c, uv: (i, j) => [i / seg * rep, Ls[j] / 3] }, o));
    };
    // a soft light over the ground or a wall round what shines
    K.halo = (x, y, z, n, s, c, k) => { const G0 = K.g('spHalo'); if (!G0) return; quad(G0, n[1] ? [[x - s, y, z + s], [x + s, y, z + s], [x + s, y, z - s], [x - s, y, z - s]] : n[0] ? [[x, y - s, z + s], [x, y - s, z - s], [x, y + s, z - s], [x, y + s, z + s]] : [[x - s, y - s, z], [x + s, y - s, z], [x + s, y + s, z], [x - s, y + s, z]], n, [[0, 0], [1, 0], [1, 1], [0, 1]], mul(c, k)); };
    K.flush = () => { for (const f of q.splice(0)) f(); };
    w.deferred.push((grp) => { if (K.soft.g) for (const m of K.soft.build(w.mats, grp, false, null)) { m.receiveShadow = m.material.isMeshStandardMaterial; if (m.material.transparent) m.renderOrder = 3; } });
    Object.defineProperty(w, '_sp', { value: K, enumerable: false, configurable: true, writable: true });
    return K;
  }
  // a box that stops you: what is drawn on it is its own business (no fire laid on its top)
  // (24 m up the boxes of the rock end and what is drawn goes on: no standing up there, World.skyCap)
  const stop = (w, x0, y0, z0, x1, y1, z1, surf, o) => { if (y1 === 24) w.skyCap(x0, y1, z0, x1, z1); const c = w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'stone', tag: o && o.tag }); c.vis = true; c.noFire = true; c.mk = surf === 'wood' ? 'spWood' : surf === 'ice' ? 'spIce' : surf === 'dirt' ? 'spSnow' : 'spRock'; return c; };
  const both = (w, mk, x0, y0, z0, x1, y1, z1, o) => { const K = kit(w), c = stop(w, x0, y0, z0, x1, y1, z1, (o && o.surf) || (mk === 'spWood' || mk === 'spIron' ? 'wood' : mk === 'spIce' ? 'ice' : 'stone'), o); K.draw(() => K.box(mk, x0, y0, z0, x1, y1, z1, o)); return c; };
  // boxes for a shape that is not square: cut in strips s deep along z, in each the runs along x where inside(x, z); strips alike are one box
  function raster(w, x0, z0, x1, z1, inside, y0, y1, surf, s, o) {
    s = s || 0.5; const nz = Math.max(1, Math.round((z1 - z0) / s)), dz = (z1 - z0) / nz, st = 0.05, open = []; let n = 0;
    const put = (r) => { stop(w, r.a, y0, r.z0, r.b, y1, r.z1, surf, o); n++; };
    for (let j = 0; j <= nz; j++) {
      const runs = []; if (j < nz) { const z = z0 + (j + 0.5) * dz; let a = null; for (let x = x0; x <= x1 + st; x += st) { const on = x <= x1 && inside(x, z); if (on && a === null) a = x; else if (!on && a !== null) { if (x - a > 0.12) runs.push([a, x - st]); a = null; } } }
      for (let k = open.length - 1; k >= 0; k--) { const r = open[k], q = runs.findIndex((u) => Math.abs(u[0] - r.a) < 0.07 && Math.abs(u[1] - r.b) < 0.07); if (q >= 0) { r.z1 = z0 + (j + 1) * dz; runs.splice(q, 1); } else { put(r); open.splice(k, 1); } }
      for (const u of runs) open.push({ a: u[0], b: u[1], z0: z0 + j * dz, z1: z0 + (j + 1) * dz });
    }
    return n;
  }
  const silentB = new Proxy({}, { get: () => noop });
  // fn with nothing drawn: the shared builders (the gates of every field: levelgen.js perimeter) lay their boxes and set down what else
  // counts on them, and draw into nothing. Gives what they had put off to the end of the making
  function silent(w, fn) {
    const b = w.batch, df = w.deferred, vb = w.visBoxes.length, pv = w.paved ? w.paved.length : 0, ind = w.indoor, nd = LG._noDress;
    w.batch = silentB; w.deferred = []; w.indoor = true; LG._noDress = true;
    try { fn(); return w.deferred; } finally { w.batch = b; w.deferred = df; w.visBoxes.length = vb; if (w.paved) w.paved.length = pv; if (ind === undefined) delete w.indoor; else w.indoor = ind; LG._noDress = nd; delete w._mason; }
  }

  // ================================================================ the land
  // Shelves, one laid over another: { f(x, z): how far inside its outline the point lies (m, about; under 0: outside), h(x, z): its height
  // there }. What is drawn and what stops you are both cut from them: the half-metre squares whose middle lies in a shelf are its ground (a
  // box each, or one for a metre, or for a run of metres alike); the drawn edge runs along f = 0 itself, its corners drawn to it. Where the
  // ground of one shelf ends over another's, or over nothing, a face of rock goes down
  const DEEP = -24, KILL = -13;
  // the ragged part of an outline
  const wob = (x, z, k) => 1.0 * nz2(x * 0.17 + k, z * 0.17 - k) + 0.55 * nz2(x * 0.47 - k, z * 0.47 + k * 2) + 0.18 * nz2(x * 1.3, z * 1.3 + k);
  // a broad unevenness of the snow, in metres
  const roll = (x, z, k) => 0.75 * (NB(x * 0.075 + k, z * 0.075) * 2 - 1) + 0.30 * (NB(x * 0.19 - k, z * 0.19 + 9) * 2 - 1);
  const PAINT = { snow: 0, bare: 1, ice: 2 }, PMK = ['spSnow', 'spBare', 'spIce'], PSURF = ['dirt', 'stone', 'stone'];
  function land(w, W, D, sh, o) {
    o = o || {}; const K = kit(w), N2 = W * 2, M2 = D * 2, own = new Int8Array(N2 * M2).fill(-1), pnt = new Uint8Array(N2 * M2), V1 = W + 1;
    const lat = sh.map(() => new Float32Array(V1 * (D + 1)).fill(NaN));
    const L = (i, x, z) => { const q = z * V1 + x, a = lat[i]; let v = a[q]; if (v !== v) v = a[q] = sh[i].h(x, z); return v; };
    // the height of shelf i at any point: the two triangles of each square metre, as the feet read them (terrain.js T.surf, a grid with cliffs)
    const hAt = (i, x, z) => { const cx = cl(Math.floor(x), 0, W - 1), cz = cl(Math.floor(z), 0, D - 1), fx = cl(x - cx, 0, 1), fz = cl(z - cz, 0, 1), a = L(i, cx, cz), b = L(i, cx + 1, cz), c = L(i, cx, cz + 1), d = L(i, cx + 1, cz + 1); return fz >= fx ? a + fx * (d - c) + fz * (c - a) : a + fx * (b - a) + fz * (d - b); };
    const ownOf = (x, z) => { for (let i = sh.length - 1; i >= 0; i--) if (sh[i].f(x, z) >= 0) return i; return -1; }, pf = o.paint || (() => 0);
    for (let j = 0; j < M2; j++) for (let i = 0; i < N2; i++) { const x = i / 2 + 0.25, z = j / 2 + 0.25, q = j * N2 + i; own[q] = ownOf(x, z); if (own[q] >= 0) { const p = sh[own[q]].mk; pnt[q] = p !== undefined ? p : pf(1, x, z) >= 0 ? 1 : pf(2, x, z) >= 0 ? 2 : 0; } }
    // (a square of ground alone in the air, a hole of one square: taken away, filled)
    for (let j = 1; j < M2 - 1; j++) for (let i = 1; i < N2 - 1; i++) { const q = j * N2 + i, nb = [own[q - 1], own[q + 1], own[q - N2], own[q + N2]], on = nb.filter((v) => v >= 0).length; if (own[q] >= 0 && on <= 1) own[q] = -1; else if (own[q] < 0 && on >= 3) { own[q] = nb.find((v) => v >= 0); } }
    // ---- the boxes
    const hf = TR.grid(W, D, DEEP), cc = new Float32Array(W * D * 4), grid = { hf, ox: 0, oz: 0, cc, cliff: true }, whole = new Uint8Array(W * D), steep = (i) => Math.max(cc[i * 4], cc[i * 4 + 1], cc[i * 4 + 2], cc[i * 4 + 3]) - Math.min(cc[i * 4], cc[i * 4 + 1], cc[i * 4 + 2], cc[i * 4 + 3]) > 0.3, r16 = (v) => Math.round(v * 16) / 16;
    const S4 = (x, z) => { const a = z * 2 * N2 + x * 2; return [a, a + 1, a + N2, a + N2 + 1]; };
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const i = z * W + x, s = S4(x, z), t = s.map((q) => own[q]), n = t.filter((v) => v >= 0).length; if (!n) { hf.m[i] = 0; continue; }
      const k = t.find((v) => v >= 0); whole[i] = n === 4 && t.every((v) => v === k) ? (s.every((q) => pnt[q] === pnt[s[0]]) ? 2 : 1) : 0;
      cc[i * 4] = L(k, x, z); cc[i * 4 + 1] = L(k, x + 1, z); cc[i * 4 + 2] = L(k, x, z + 1); cc[i * 4 + 3] = L(k, x + 1, z + 1); hf.h[i] = r16((cc[i * 4] + cc[i * 4 + 1] + cc[i * 4 + 2] + cc[i * 4 + 3]) / 4);
      if (!whole[i]) { let m = -99; s.forEach((q, e) => { if (own[q] >= 0) m = Math.max(m, hAt(own[q], x + 0.25 + (e & 1) * 0.5, z + 0.25 + (e >> 1) * 0.5)); }); hf.h[i] = r16(m); }
    }
    const put = (x0, y1, z0, x1, z1, p, tg) => { const c = w.addCollider(x0, DEEP, z0, x1, y1, z1, { surf: PSURF[p] }); if (tg) c.tg = grid; c.vis = true; c.noFire = true; c.mk = PMK[p]; };
    for (let z = 0; z < D; z++) for (let x = 0; x < W;) {
      const i = z * W + x; if (!hf.m[i]) { x++; continue; } const s = S4(x, z);
      if (!whole[i] || steep(i)) {
        const y = s.map((q, e) => (own[q] < 0 ? null : r16(hAt(own[q], x + 0.25 + (e & 1) * 0.5, z + 0.25 + (e >> 1) * 0.5)))), tg = whole[i] > 0;
        for (const r of [0, 2]) { const z0 = z + r / 4; if (y[r] !== null && y[r] === y[r + 1]) put(x, y[r], z0, x + 1, z0 + 0.5, pnt[s[r]], tg); else for (const e of [0, 1]) if (y[r + e] !== null) put(x + e / 2, y[r + e], z0, x + e / 2 + 0.5, z0 + 0.5, pnt[s[r + e]], tg); }
        x++; continue;
      }
      let x2 = x + 1; const p = pnt[s[0]]; while (x2 < W) { const k = z * W + x2; if (!hf.m[k] || !whole[k] || hf.h[k] !== hf.h[i] || steep(k) || pnt[S4(x2, z)[0]] !== p) break; x2++; }
      put(x, hf.h[i], z, x2, z + 1, p, true); x = x2;
    }
    hf._cc = cc; w.groundGrid = [grid]; w.groundElse = () => null;
    w.groundTop = (x, z) => { const a = Math.floor(x), b = Math.floor(z); if (a < 0 || b < 0 || a >= W || b >= D) return null; const i = b * W + a; return hf.m[i] && whole[i] ? hf.h[i] : null; };
    const subAt = (x, z) => { const a = Math.floor(x * 2), b = Math.floor(z * 2); return a < 0 || b < 0 || a >= N2 || b >= M2 ? -1 : own[b * N2 + a]; };
    w.groundSub = (x, z) => { const k = subAt(x, z); return k < 0 ? null : hAt(k, x, z); };
    const A = { W, D, sh, own: subAt, h: (x, z) => { const k = subAt(x, z); return k < 0 ? null : hAt(k, x, z); }, hAt, whole: (x, z) => { const a = Math.floor(x), b = Math.floor(z); return a < 0 || b < 0 || a >= W || b >= D ? false : whole[b * W + a] > 0; }, steep: (x, z) => steep(Math.floor(z) * W + Math.floor(x)), paint: (x, z) => pnt[Math.floor(z * 2) * N2 + Math.floor(x * 2)] };
    K.draw(() => drawLand(w, K, A, own, pnt, pf, hAt, L)); return A;
  }
  function drawLand(w, K, A, own, pnt, pf, hAt, L) {
    const { W, D, sh } = A, N2 = W * 2, M2 = D * 2, key = (i, j) => (i < 0 || j < 0 || i >= N2 || j >= M2 ? -2 : own[j * N2 + i] < 0 ? -1 : own[j * N2 + i] * 4 + pnt[j * N2 + i]), e = 0.12;
    const grad = (f, x, z) => { const a = (f(x + e, z) - f(x - e, z)) / (2 * e), b = (f(x, z + e) - f(x, z - e)) / (2 * e), l = Math.hypot(a, b) || 1e-6; return [a / l, b / l, l]; };
    // the corners of the half-metre net: those on an edge drawn to the outline they lie by. [x, z, the way out of the outline, whose]
    const VC = new Map(), corner = (i, j) => {
      const q = j * (N2 + 1) + i; let v = VC.get(q); if (v) return v; const k = [key(i - 1, j - 1), key(i, j - 1), key(i - 1, j), key(i, j)], x = i / 2, z = j / 2, R = k.filter((s) => s !== -2); v = [x, z, 0, 0, -1];
      if (R.some((s) => s !== R[0]) && R.length === 4) {
        const S = [...new Set(R.map((s) => (s < 0 ? -1 : s >> 2)))].sort((a, b) => b - a); let f = null, who = -1; if (S.length > 1) { who = S[0]; f = sh[who].f; } else { const p = Math.max(...R.map((s) => s & 3)); f = (a, b) => pf(p, a, b); }
        const g = grad(f, x, z), d = cl(f(x, z) / Math.max(0.35, g[2]), -0.36, 0.36); v = [x - g[0] * d, z - g[1] * d, -g[0], -g[1], who];
      } VC.set(q, v); return v; };
    const nrm = (i, x, z) => { const a = Math.max(0, x - 1), b = Math.min(W, x + 1), c = Math.max(0, z - 1), d = Math.min(D, z + 1), nx = (hAt(i, a, z) - hAt(i, b, z)) / (b - a), nz = (hAt(i, x, c) - hAt(i, x, d)) / (d - c), l = Math.hypot(nx, 1, nz); return [nx / l, 1 / l, nz / l]; };
    // the shade at the foot of a face: how much higher than here the ground is within a metre
    const foot = (i, x, z, y) => { let m = 0; for (const [a, b] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) { const h = A.h(x + a, z + b); if (h !== null) m = Math.max(m, h - y); } return 1 - 0.34 * ss(0.5, 2.2, m); };
    const SC = (i, p, x, z, y) => { const v = nz2(x * 0.11, z * 0.11), u = nz2(x * 0.5 + 7, z * 0.5), k = (p === 0 ? 0.95 + 0.07 * v + 0.03 * u : 1.0 + 0.14 * v) * foot(i, x, z, y); return p === 0 ? [k * (1 + 0.02 * v), k, k * (1.01 - 0.015 * v)] : [k, k, k]; };
    const vert = (G0, i, p, x, z) => { const y = hAt(i, x, z), n = nrm(i, x, z), c = tin(SC(i, p, x, z, y), K.light(x, y + 0.3, z, n[0], n[1], n[2])), s = p === 0 ? 5 : p === 1 ? 4 : 3; G0.p.push(x, y, z); G0.n.push(n[0], n[1], n[2]); G0.u.push(x / s, -z / s); G0.c.push(c[0], c[1], c[2]); return G0.p.length / 3 - 1; };
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const k = [key(x * 2, z * 2), key(x * 2 + 1, z * 2), key(x * 2, z * 2 + 1), key(x * 2 + 1, z * 2 + 1)]; if (k.every((v) => v < 0)) continue;
      let plain = k.every((v) => v === k[0]); if (plain) for (let a = -1; a < 3 && plain; a++) for (const q of [key(x * 2 + a, z * 2 - 1), key(x * 2 + a, z * 2 + 2), key(x * 2 - 1, z * 2 + a), key(x * 2 + 2, z * 2 + a)]) if (q !== k[0] && q !== -2) { plain = false; break; }
      if (plain) { const i = k[0] >> 2, p = k[0] & 3, G0 = K.g(PMK[p]); if (!G0) return; const a = vert(G0, i, p, x, z), b = vert(G0, i, p, x + 1, z), c = vert(G0, i, p, x, z + 1), d = vert(G0, i, p, x + 1, z + 1); G0.i.push(a, d, b, a, c, d); continue; }
      k.forEach((v, e4) => { if (v < 0) return; const i = v >> 2, p = v & 3, G0 = K.g(PMK[p]); if (!G0) return; const a0 = x * 2 + (e4 & 1), b0 = z * 2 + (e4 >> 1), q = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => { const c = corner(a0 + a, b0 + b); return vert(G0, i, p, c[0], c[1]); }); if (e4 === 0 || e4 === 3) G0.i.push(q[0], q[3], q[1], q[0], q[2], q[3]); else G0.i.push(q[0], q[2], q[1], q[1], q[2], q[3]); });
    }
    // ---- the faces of rock where the ground ends
    const bulge = (x, y, z, d) => { const a = NA(x * 0.55 + y * 0.21, z * 0.55 - y * 0.33), b = NB(x * 1.3 + y * 0.9, z * 1.3 + y * 0.7), s = Math.floor(y * 0.62 + NA(x * 0.2, z * 0.2) * 3), st = (hsh(s, Math.round(x * 0.4) + Math.round(z * 0.4) * 7, 12) - 0.5); return (a - 0.42) * 0.42 * Math.min(1, d / 1.2) + (b - 0.5) * 0.16 + st * 0.12 + Math.max(0, d - 11) * 0.22 + ss(4, 11, d) * (a - 0.3) * 1.6; };
    const colr = (x, y, z, n, c0) => tin(c0, K.light(x + n[0] * 0.3, y, z + n[2] * 0.3, n[0], n[1], n[2]));
    const edge = (i0, j0, i1, j1, i, lo, ex, ez) => {
      const P = [corner(i0, j0), corner(i1, j1)], T = P.map((p) => hAt(i, p[0], p[1])), B = P.map((p) => (lo < 0 ? DEEP : hAt(lo, p[0], p[1]))), dp = Math.max(T[0] - B[0], T[1] - B[1]); if (dp < 0.03) return;
      // (which way each of its ends stands out: one way for every face that meets there, whichever shelf it is of - away from all the land
      // where the drop is beside it, else away from the highest of the shelves)
      const O = P.map((p, q) => { const a = q ? i1 : i0, b = q ? j1 : j0, sq = []; let open = false, top = -1, ty = -1e9; for (const [u, v] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const X = a + u, Z = b + v, o = X >= 0 && Z >= 0 && X < N2 && Z < M2 ? own[Z * N2 + X] : -1; if (o < 0) { open = true; continue; } sq.push([o, u + 0.5, v + 0.5]); const y = hAt(o, p[0], p[1]); if (y > ty) { ty = y; top = o; } }
        let cx = 0, cz = 0; for (const [o, u, v] of sq) if (open || o === top) { cx -= u; cz -= v; } const l = Math.hypot(cx, cz); if (l < 0.1) return [ex, ez]; cx /= l; cz /= l; let x = p[2], z = p[3]; if (x * cx + z * cz < 0) { x = -x; z = -z; } if (!(x * cx + z * cz > 0.75)) { x = cx; z = cz; } return [x, z]; });
      // rows by how deep under the edge they lie: snow rolled over the edge, then the rock
      const rows = dp < 0.5 ? [0, 1] : lo < 0 ? [0, 0.05, 0.16, 0.34, 0.5, 1.2, 2.1, 3.3, 4.8, 6.6, 9, 12, 16, 20, 24] : [0, 0.05, 0.16, 0.34, 0.5, ...[0.28, 0.5, 0.75, 1].map((t) => lerp(0.5, dp, t))], LIP = [0, 0.09, 0.14, 0.08, 0];
      const at = (e2, r) => { const t = T[e2], b = B[e2], full = t - b, d = dp < 0.5 ? full * r : lo >= 0 && r > 4 && full > 0.5 ? lerp(0.5, full, [0.28, 0.5, 0.75, 1][r - 5]) : Math.min(rows[r], Math.max(0, full)), x = P[e2][0], z = P[e2][1], y = t - d; if (dp < 0.5) return [x, y, z, 0]; const k = Math.min(1, full / 0.9), off = (r < 4 ? LIP[r] : bulge(x, y, z, d - 0.5)) * k; return [x + O[e2][0] * off, y, z + O[e2][1] * off, off]; };
      const X = Math.abs(ex) > Math.abs(ez), flip = (i1 - i0) * ez - (j1 - j0) * ex > 0;
      for (let r = 0; r + 1 < rows.length; r++) {
        const a = at(0, r), b = at(1, r), c = at(0, r + 1), d = at(1, r + 1); if (Math.abs(a[1] - c[1]) < 1e-4 && Math.abs(b[1] - d[1]) < 1e-4) continue; const sn = r < 3 && dp >= 0.5, G0 = K.g(sn ? 'spSnow' : 'spRock'); if (!G0) return; const s = sn ? 5 : 4, o = G0.p.length / 3;
        [[a, 0, r], [b, 1, r], [d, 1, r + 1], [c, 0, r + 1]].forEach(([p, e2, rr]) => { const u = at(e2, Math.max(0, rr - 1)), v = at(e2, Math.min(rows.length - 1, rr + 1)), dy = u[1] - v[1], up = dp < 0.5 ? 0.3 : sn ? [0.9, 0.7, 0.2, -0.3][rr] : dy > 0.01 ? cl((v[3] - u[3]) / dy, -0.8, 1.6) : 0, l = Math.hypot(1, up), n = [O[e2][0] / l, up / l, O[e2][1] / l], dd = T[e2] - p[1], k = sn ? 0.97 - 0.06 * rr : (0.96 + 0.16 * (NA(p[0] * 0.3, p[2] * 0.3 + p[1] * 0.4) - 0.5)) * lerp(1, 0.8, ss(0, 1, lo >= 0 ? 1 - (p[1] - B[e2]) / 0.8 : 0)), c2 = lo < 0 ? mix3([k, k, k], [0.95, 1.15, 1.5], ss(6, 22, dd) * 0.5) : [k, k, k], q = colr(p[0], p[1], p[2], n, c2);
          G0.p.push(p[0], p[1], p[2]); G0.n.push(n[0], n[1], n[2]); G0.u.push((X ? p[2] : p[0]) / s, p[1] / s); G0.c.push(q[0], q[1], q[2]); });
        if (flip) G0.i.push(o, o + 2, o + 1, o, o + 3, o + 2); else G0.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
    };
    for (let j = 0; j < M2; j++) for (let i = 0; i < N2; i++) {
      const a = own[j * N2 + i], one = (b, i0, j0, i1, j1, ex, ez) => { if (a >= 0 && b !== a) edge(i0, j0, i1, j1, a, b, ex, ez); if (b >= 0 && b !== a) edge(i0, j0, i1, j1, b, a, -ex, -ez); };
      if (i + 1 < N2) one(own[j * N2 + i + 1], i + 1, j, i + 1, j + 1, 1, 0); if (j + 1 < M2) one(own[(j + 1) * N2 + i], i, j + 1, i + 1, j + 1, 0, 1);
    }
  }
  // ---- outlines and ways, to put a land together from
  const oval = (x0, z0, rx, rz, k, p) => { p = p || 2.5; const m = Math.min(rx, rz); return (x, z) => (1 - Math.pow(Math.pow(Math.abs(x - x0) / rx, p) + Math.pow(Math.abs(z - z0) / rz, p), 1 / p)) * m + wob(x, z, k); };
  // a slope from shelf a to shelf b along ax between u0 (on a) and u1 (on b), its middle at c, hw half its width: at either end it lies in
  // the ground of that shelf itself
  const slope = (a, b, ax, u0, u1, c, hw, k) => { const X = ax === 'x', lo = Math.min(u0, u1), hi = Math.max(u0, u1); return { way: [X ? lo : c - hw, X ? c - hw : lo, X ? hi : c + hw, X ? c + hw : hi], f: (x, z) => { const u = X ? x : z, v = X ? z : x; return Math.min(hw - Math.abs(v - c) + 0.5 * wob(x, z, k), u - lo, hi - u); }, h: (x, z) => { const t = cl(((X ? x : z) - u0) / (u1 - u0), 0, 1); return lerp(a.h(x, z), b.h(x, z), t); } }; };
  // ================================================================ what stands on it
  // rock: its outline at the angle a and the height y over its foot, ridged and stepped
  // (the least of a dozen planes that cut it: flat faces, edges between them; its head a slanting one)
  const rockFn = (R, h, seed, steep) => { const Q = [], n = 11; for (let k = 0; k < n; k++) { const a = k * 2.3999 + hsh(seed, k, 24) * 0.9, ny = (k < 6 ? 0.02 + 0.26 * hsh(k, seed, 25) : 0.34 + 0.34 * hsh(k, seed, 25)) * (steep || 1), d0 = R * (k < 6 ? 0.80 + 0.24 * hsh(seed, k, 26) : 0.74 + 0.2 * hsh(seed, k, 26) + ny * h / R * (0.50 + 0.16 * hsh(k, seed, 27))); Q.push([a, Math.sqrt(1 - ny * ny), ny, d0]); } { const a0 = hsh(seed, 1, 28) * TAU; for (let k = 0; k < 3; k++) { const ny = steep ? 0.95 : 0.80 + 0.11 * hsh(seed, k, 29); Q.push([a0 + k * 2.1 + 0.7 * hsh(seed, k, 30), Math.sqrt(1 - ny * ny), ny, ny * h * (1 - 0.05 * k)]); } }
    return (a, y) => { const yy = Math.max(0, y); let r = R * 1.22; for (const q of Q) { const c = Math.cos(a - q[0]); if (c > 0.06) { const v = (q[3] - q[2] * yy) / (q[1] * c); if (v < r) r = v; } } return Math.max(0, r) * (1 + 0.035 * nz2(Math.cos(a) * 3 + seed, Math.sin(a) * 3 + y * 1.3)) + 0.16 * R * Math.exp(-yy * 3.2 / R) * (r > 0 ? 1 : 0); }; };
  const Y4 = [0, 0.3, 0.58, 0.8, 0.95];
  function rock(w, x, z, y, R, h, seed, o) {
    const K = kit(w), f = rockFn(R, h, seed), c0 = o && o.c || [0.95, 0.96, 1.0], ice = o && o.ice; let n = 0; const cuts = h > 3 ? [0, 0.18, 0.4, 0.62, 0.8, 0.94] : Y4;
    for (let k = 0; k + 1 < cuts.length; k++) { const y0 = cuts[k] * h, y1 = cuts[k + 1] * h, ym = (y0 + y1) / 2; n += raster(w, x - R * 1.35, z - R * 1.35, x + R * 1.35, z + R * 1.35, (px, pz) => Math.hypot(px - x, pz - z) <= f(Math.atan2(pz - z, px - x), ym), k ? y + y0 : y - 1, y + y1, 'stone', Math.max(0.3, R / 4)); }
    K.draw(() => { const N = Math.max(22, Math.round(R * 20)), ys = [-0.35, 0.02, 0.10, 0.2, 0.3, 0.4, 0.5, 0.6, 0.68, 0.76, 0.83, 0.89, 0.94, 0.975, 1]; K.skin(ice ? 'spIce' : 'spRock', N, ys.length - 1, (i, j) => { const a = (i % N) / N * TAU, yy = ys[j] * h, r = f(a, yy); return [x + Math.cos(a) * r, y + Math.min(yy, h * 0.985), z + Math.sin(a) * r]; }, { wrap: true, uv: (i, j, px, py, pz) => [(px * 0.8 + pz * 0.8) / 4 + seed * 0.13, py / 4 + (pz - px) * 0.05], c: (i, j, px, py) => mul(c0, (0.72 + 0.28 * ss(-0.1, 0.9, py - y)) * (0.94 + 0.12 * hsh(px, pz0(j), 7))) }); });
    return n;
  }
  const pz0 = (j) => j * 1.7;
  // blades of ice grown up against the wind, one before another
  function blades(w, x, z, y, R, h, seed) {
    const K = kit(w), d = w.wind || { x: 1, z: 0 }, n = 4 + Math.floor(hsh(seed, 1, 20) * 3), B = []; for (let i = 0; i < n; i++) { const a = i * 2.4 + seed, q = i ? R * (0.45 + 0.5 * hsh(seed, i, 21)) : 0; B.push([x + Math.cos(a) * q, z + Math.sin(a) * q, h * (i ? 0.4 + 0.45 * hsh(i, seed, 22) : 1), R * (i ? 0.34 : 0.5) * (0.8 + 0.4 * hsh(seed, i, 23))]); }
    for (const [bx, bz, bh, r] of B) { stop(w, bx - r * 0.86, y - 0.6, bz - r * 0.86, bx + r * 0.86, y + bh * 0.5, bz + r * 0.86, 'stone'); if (bh > 1.3) { const o = bh * 0.10, k = r * 0.58; stop(w, bx - k - d.x * o, y + bh * 0.5, bz - k - d.z * o, bx + k - d.x * o, y + bh * 0.84, bz + k - d.z * o, 'stone'); } }
    K.draw(() => { for (const [bx, bz, bh, r] of B) { const N = 7, L = [[-0.15, 1.08], [0.12, 1.0], [0.4, 0.86], [0.66, 0.62], [0.86, 0.34], [1, 0.03]]; K.skin('spIce', N, L.length - 1, (i, j) => { const a = (i % N) / N * TAU + seed, [t, k] = L[j], q = r * k * (1 + 0.16 * Math.sin(a * 3 + bx * 5)), ln = bh * 0.2 * Math.max(0, t) * Math.max(0, t); return [bx + Math.cos(a) * q - d.x * ln, y + t * bh, bz + Math.sin(a) * q - d.z * ln]; }, { wrap: true, uv: (i, j) => [i / N * r * 1.6 + bx, L[j][0] * bh / 3 + bz], c: (i, j) => mix3([0.66, 0.8, 0.92], [1.22, 1.24, 1.24], L[j][0]) }); } });
  }
  // snow heaped up: fn(u, v) its height at a place of its rectangle (0..1 each way); its boxes half a metre each, alike ones in one
  function mound(w, x0, z0, x1, z1, y, fn, o) {
    const K = kit(w), nx = Math.max(1, Math.round((x1 - x0) * 2)), nz = Math.max(1, Math.round((z1 - z0) * 2)), dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
    for (let j = 0; j < nz; j++) { let a = 0, ha = null; for (let i = 0; i <= nx; i++) { const h = i < nx ? Math.round(fn((i + 0.5) / nx, (j + 0.5) / nz) * 8) / 8 : null; if (h === ha) continue; if (ha !== null && ha > 0.1) stop(w, x0 + a * dx, y - 0.5, z0 + j * dz, x0 + i * dx, y + ha, z0 + (j + 1) * dz, 'dirt'); a = i; ha = h; } }
    K.draw(() => K.skin('spSnow', nx, nz, (i, j) => { const u = i / nx, v = j / nz; return [x0 + u * (x1 - x0), y + fn(u, v) - (u === 0 || v === 0 || u === 1 || v === 1 ? 0.12 : 0), z0 + v * (z1 - z0)]; }, { flip: true, uv: (i, j, x, yy, z) => [x / 5, -z / 5], c: (i, j, x, yy) => mul([0.97, 0.98, 1], 0.9 + 0.1 * ss(0, 0.6, yy - y)) }));
  }
  // a bank of snow the wind has laid across its way: steep before it, long behind
  function bank(w, x, z, y, L, B, h, ax, seed) {
    const X = ax === 'x', hx = X ? L / 2 : B / 2, hz = X ? B / 2 : L / 2, wd = w.wind || { x: 1, z: 0 }, sg = (X ? wd.z : wd.x) >= 0 ? 1 : -1;
    mound(w, x - hx, z - hz, x + hx, z + hz, y, (u, v) => { const a = X ? u : v, b0 = X ? v : u, b = sg > 0 ? b0 : 1 - b0, e = Math.pow(Math.max(0, Math.sin(PI * a)), 0.45), c = b < 0.34 ? ss(0, 0.34, b) : 1 - ss(0.34, 1, b); return h * e * c * (0.9 + 0.16 * nz2(a * 4 + seed, b * 2)); });
  }
  // a beam hewn square, or a board: along the way from p to q, a by b
  const beam = (K, mk, p, q, a, b, c) => { const d = V(q[0] - p[0], q[1] - p[1], q[2] - p[2]), L = d.length(); d.normalize(); const m = new THREE.Matrix4().lookAt(V(0, 0, 0), d, Math.abs(d.y) > 0.98 ? V(1, 0, 0) : V(0, 1, 0)); m.setPosition((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2); K.box(mk, -a / 2, -b / 2, -L / 2, a / 2, b / 2, L / 2, { c, uv: 2, g: 0, st: 3 }, m); };
  const rope = (K, p, q, sag, r, c, n) => { const P = []; n = n || 10; for (let i = 0; i <= n; i++) { const t = i / n; P.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t) - sag * 4 * t * (1 - t), lerp(p[2], q[2], t), r]); } K.pipe('spRope', P, 5, c || [0.8, 0.76, 0.7], {}); return P; };
  // cloth in the wind, held along its upright edge at x, z from y down h, L long; tip: how high its free end is (1: as its foot)
  const RED = [0.80, 0.07, 0.045], ORANGE = [0.95, 0.30, 0.05];
  function flag(w, x, y, z, L, h, c, tip) {
    const K = kit(w), d = w.wind || { x: 1, z: 0 }; K.draw(() => { const G0 = K.g('spFlag'); if (!G0) return; const nu = Math.max(4, Math.round(L * 4)), nv = 3, b = G0.p.length / 3, t1 = tip === undefined ? 1 : tip, l = K.light(x, y, z); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, hh = h * lerp(1, t1, u), fr = i === nu ? (hsh(j, x + y, 31) - 0.5) * 0.12 * L : 0; G0.p.push(x + d.x * (L * u + fr), y - h / 2 + hh / 2 - v * hh - 0.10 * L * u * u, z + d.z * (L * u + fr)); G0.n.push(-d.z, 0.15, d.x); G0.u.push(u, v * h / L); const k = (0.86 + 0.14 * Math.cos(u * 9)) * (1 - 0.15 * v); G0.c.push(c[0] * l[0] * k, c[1] * l[1] * k, c[2] * l[2] * k); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = b + j * (nu + 1) + i; G0.i.push(p, p + nu + 1, p + nu + 2, p, p + nu + 2, p + 1); } });
  }
  // a line of small cloths from p to q, each another colour
  const CLOTHS = [[0.16, 0.30, 0.62], [0.88, 0.88, 0.84], [0.74, 0.14, 0.10], [0.16, 0.44, 0.26], [0.92, 0.62, 0.10]];
  function cloths(w, p, q, sag) {
    const K = kit(w), L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), n = Math.max(4, Math.round(L / 0.5)), d = w.wind || { x: 1, z: 0 }; K.draw(() => { const P = rope(K, p, q, sag, 0.014, [0.6, 0.58, 0.54], 14), at = (t) => { const k = cl(t, 0, 0.9999) * 14, i = Math.floor(k), f = k - i; return [0, 1, 2].map((a) => lerp(P[i][a], P[i + 1][a], f)); }, G0 = K.g('spFlag'); if (!G0) return; const ux = (q[0] - p[0]) / L, uz = (q[2] - p[2]) / L;
      for (let i = 0; i < n; i++) { const a = at((i + 0.12) / n), b = at((i + 0.88) / n), h = 0.34 + 0.08 * hsh(i, L, 32), c = CLOTHS[i % 5], l = K.light(a[0], a[1], a[2]), f = mul(tin(c, l), 0.8 + 0.25 * hsh(i, p[0], 33)), lx = d.x * h * 0.7, lz = d.z * h * 0.7, o = G0.p.length / 3; for (let j = 0; j <= 2; j++) { const v = j / 2; for (const e of [a, b]) { G0.p.push(e[0] + lx * v, e[1] - h * 0.72 * v, e[2] + lz * v); G0.n.push(-uz, 0.3, ux); G0.u.push(v * 0.45, e === a ? 0 : 0.4); G0.c.push(f[0] * (1 - 0.1 * v), f[1] * (1 - 0.1 * v), f[2] * (1 - 0.1 * v)); } } for (let j = 0; j < 2; j++) { const k = o + j * 2; G0.i.push(k, k + 2, k + 3, k, k + 3, k + 1); } } });
  }
  // a pole beside the way, a strip of orange cloth at its head: nobody is stopped by it
  function marker(w, x, z, y, h) { const K = kit(w), a = (hsh(x, z, 34) - 0.5) * 0.14, b = (hsh(z, x, 35) - 0.5) * 0.14; h = h || 2.3; K.draw(() => K.pipe('spWood', [[x, y - 0.3, z, 0.035], [x + a, y + h, z + b, 0.028]], 5, [0.8, 0.75, 0.7], {})); flag(w, x + a, y + h - 0.02, z + b, 0.85, 0.26, ORANGE, 0.5); }
  // stones piled to a head-high heap, a pole in it, lines of cloths down to the ground about it
  function cairn(w, x, z, y, s, A, seed) {
    rock(w, x, z, y, 1.05 * s, 1.15 * s, seed, { c: [1.1, 1.1, 1.12] }); const K = kit(w); stop(w, x - 0.5 * s, y + 0.9 * s, z - 0.5 * s, x + 0.5 * s, y + 1.75 * s, z + 0.5 * s, 'stone');
    K.draw(() => { for (let i = 0; i < 26; i++) { const t = i / 26, a = i * 2.4, r = 0.62 * s * (1 - t * 0.75), yy = y + (0.75 + t * 1.0) * s, q = 0.24 * s * (1 - 0.4 * t) * (0.8 + 0.5 * hsh(i, seed, 36)); K.box('spRock', -q, -q * 0.5, -q * 0.8, q, q * 0.5, q * 0.8, { c: mul([1, 1, 1], 0.8 + 0.4 * hsh(seed, i, 37)), uv: 3, g: 0, st: 3 }, MM(x + Math.cos(a) * r, yy, z + Math.sin(a) * r, 0.15 * Math.sin(i), a, 0.15 * Math.cos(i * 2))); } });
    const top = y + 4.6 * s; stop(w, x - 0.1, y + 1.7 * s, z - 0.1, x + 0.1, top, z + 0.1, 'wood'); K.draw(() => K.pipe('spWood', [[x, y + 1, z, 0.085], [x, top, z, 0.06]], 7, [0.8, 0.74, 0.68], {})); flag(w, x, top - 0.05, z, 2.0, 0.8, RED, 0.5);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.4, d = 6.4 * s, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = A ? A.h(px, pz) : y; if (h === null || Math.abs(h - y) > 1.6) continue; cloths(w, [x, top - 0.25, z], [px, h + 0.02, pz], 0.35); }
  }
  // a storm lantern on a post; its fire is small and steady
  const WARM = [1, 0.60, 0.26];
  function lantern(w, x, y, z, s) {
    const K = kit(w); s = s || 1; stop(w, x - 0.11, y - 0.4, z - 0.11, x + 0.11, y + 2.1 * s, z + 0.11, 'wood'); w.addLight(x, y + 2.0 * s, z, { flame: 0, emit: false, steady: true, intensity: 8, range: 11, color: '#ffb060', prio: 1 }); K.emit(x, y + 1.9 * s, z, WARM, 1.0, 3.6);
    K.draw(() => { const B = (x0, y0, z0, x1, y1, z1, mk, c, o) => K.box(mk, x + x0 * s, y + y0 * s, z + z0 * s, x + x1 * s, y + y1 * s, z + z1 * s, Object.assign({ c, uv: 2, g: 0 }, o)); B(-0.09, -0.3, -0.09, 0.09, 2.05, 0.09, 'spWood', [0.7, 0.64, 0.58]); B(-0.19, 2.05, -0.19, 0.19, 2.1, 0.19, 'spIron', [0.8, 0.8, 0.8]); B(-0.13, 2.12, -0.13, 0.13, 2.42, 0.13, 'spGlow', [2.3, 1.3, 0.5], { raw: true }); for (const a of [-0.16, 0.16]) for (const b of [-0.16, 0.16]) B(a - 0.018, 2.1, b - 0.018, a + 0.018, 2.46, b + 0.018, 'spIron', [0.7, 0.7, 0.7]); B(-0.22, 2.46, -0.22, 0.22, 2.53, 0.22, 'spSnow', [0.95, 0.96, 1]); K.halo(x, y + 2.27 * s, z + 0.17 * s, [0, 0, 1], 0.7, WARM, 0.3); K.halo(x + 0.17 * s, y + 2.27 * s, z, [1, 0, 0], 0.7, WARM, 0.3); });
  }
  // ---- a rope bridge with rime on its boards, along ax from u0 to u1, its middle at c; from the height h0 to h1
  // (its boards lie level where they lie on the ground, LET m at either end, and hang between)
  const BHW = 1.35, LET = 1.4;
  SP.deck = (L, h0, h1, t) => { const q = cl((t * L - LET) / Math.max(1, L - 2 * LET), 0, 1), sag = Math.min(0.75, (L - 2 * LET) * 0.06); return lerp(h0, h1, q) - sag * 4 * q * (1 - q); };
  function bridge(w, ax, u0, u1, c, h0, h1, seed) {
    const K = kit(w), X = ax === 'x', L = Math.abs(u1 - u0), sg = u1 > u0 ? 1 : -1, hy = (t) => SP.deck(L, h0, h1, t), n = Math.max(2, Math.round(L * 2)), P = (u, y, v) => (X ? [u, y, c + v] : [c + v, y, u]);
    for (let i = 0; i < n; i++) { const a = u0 + sg * L * i / n, b = u0 + sg * L * (i + 1) / n, lo = Math.min(a, b), hi = Math.max(a, b), y = Math.round(hy((i + 0.5) / n) * 16) / 16; stop(w, X ? lo : c - BHW, y - 0.24, X ? c - BHW : lo, X ? hi : c + BHW, y, X ? c + BHW : hi, 'wood', { tag: 'bridge' }); }
    for (const e of [0, 1]) for (const s of [-1, 1]) { const u = (e ? u1 : u0) - (e ? -sg : sg) * 0.15, p = P(u, e ? h1 : h0, s * (BHW + 0.14)); stop(w, p[0] - 0.13, p[1] - 0.6, p[2] - 0.13, p[0] + 0.13, p[1] + 1.55, p[2] + 0.13, 'wood'); }
    K.draw(() => {
      const m = Math.round(L / 0.34); for (let i = 0; i < m; i++) { const t = (i + 0.5) / m, u = u0 + sg * L * t, y = hy(t), k = hsh(i, seed, 40), q = P(u, y - 0.035, (k - 0.5) * 0.12), tl = (hsh(seed, i, 41) - 0.5) * 0.05, hf = BHW + (hsh(i + 3, seed, 42) - 0.5) * 0.14, dy = Math.atan((hy(Math.min(1, t + 0.02)) - hy(Math.max(0, t - 0.02))) / (L * 0.04)) * sg; K.box('spWood', -hf, -0.03, -0.145, hf, 0.035, 0.145, { c: mul([0.86, 0.8, 0.72], 0.78 + 0.4 * k), uv: 2, g: 0, st: 3 }, MM(q[0], q[1], q[2], X ? 0 : -dy, X ? PI / 2 + tl : tl, X ? dy * 0 : 0)); }
      for (const s of [-1, 1]) {
        const R = [], Q = [], N = Math.max(8, Math.round(L * 1.5)); for (let i = 0; i <= N; i++) { const t = i / N, u = u0 + sg * L * t, a = P(u, hy(t) + 1.06 + 0.35 * Math.pow(2 * t - 1, 2) - 0.03, s * (BHW + 0.10)), b = P(u, hy(t) - 0.09, s * (BHW - 0.12)); R.push([...a, 0.032]); Q.push([...b, 0.045]); } K.pipe('spRope', R, 6, [0.92, 0.88, 0.82], {}); K.pipe('spRope', Q, 6, [0.72, 0.68, 0.62], {});
        for (let i = 1; i < N; i++) K.pipe('spRope', [[R[i][0], R[i][1], R[i][2], 0.014], [Q[i][0], Q[i][1], Q[i][2], 0.014]], 4, [0.9, 0.9, 0.9], {});
        for (let i = 1; i < N; i += 1) if (hsh(i, seed + s, 43) < 0.5) { const h = 0.16 + 0.3 * hsh(i, s, 44); K.pipe('spIce', [[Q[i][0], Q[i][1], Q[i][2], 0.032], [Q[i][0], Q[i][1] - h, Q[i][2], 0.004]], 5, [1, 1.05, 1.1], {}); }
        for (const e of [0, 1]) { const u = (e ? u1 : u0) - (e ? -sg : sg) * 0.15, p = P(u, e ? h1 : h0, s * (BHW + 0.14)); K.box('spWood', p[0] - 0.12, p[1] - 0.5, p[2] - 0.12, p[0] + 0.12, p[1] + 1.55, p[2] + 0.12, { c: [0.72, 0.66, 0.58], uv: 2, g: 0 }); K.box('spSnow', p[0] - 0.14, p[1] + 1.55, p[2] - 0.14, p[0] + 0.14, p[1] + 1.63, p[2] + 0.14, { c: [1, 1, 1], uv: 5, g: 0 }); const back = P(u + (e ? sg : -sg) * 2.1, (e ? h1 : h0) - 0.1, s * (BHW + 0.5)); rope(K, [p[0], p[1] + 1.4, p[2]], back, 0.05, 0.022, null, 4); }
      }
    });
    for (const e of [0, 1]) { const u = (e ? u1 : u0) - (e ? -sg : sg) * 0.15, p = P(u, e ? h1 : h0, (e ? 1 : -1) * (BHW + 0.14)); stop(w, p[0] - 0.06, p[1] + 1.55, p[2] - 0.06, p[0] + 0.06, p[1] + 3.5, p[2] + 0.06, 'wood').navIgnore = true; K.draw(() => K.pipe('spWood', [[p[0], p[1] + 1.4, p[2], 0.05], [p[0], p[1] + 3.5, p[2], 0.04]], 6, [0.76, 0.7, 0.62], {})); flag(w, p[0], p[1] + 3.46, p[2], 1.5, 0.5, e ? ORANGE : RED, 0.45); }
    (w.spBridges = w.spBridges || []).push({ ax, u0, u1, c, h: hy, L });
  }
  // ---- what is left of a hut: a foot of dry stones, squared logs over it, half a roof with snow on it, the rest open to the sky
  // x, z its middle, y its floor; hw, hd half its sides; the doors in its north and south walls, a third of its roof left at the side rs (-1 west)
  function hut(w, x, z, y, hw, hd, rs, seed) {
    const K = kit(w), T = 0.24, H1 = 0.95, H2 = 2.75, c0 = [0.74, 0.66, 0.57];
    const wall = (ax, c, a, b, h, hole) => { // (a wall along ax at c from a to b, h high; hole: a window [a, b])
      const X = ax === 'x', box = (u0, y0, u1, y1, t, mk, c2, k) => { const q = X ? [u0, c - t, u1, c + t] : [c - t, u0, c + t, u1]; if (k !== 2) stop(w, q[0], y + y0 - (y0 === 0 ? 0.6 : 0), q[1], q[2], y + y1, q[3], mk === 'spWall' ? 'stone' : 'wood'); if (k !== 1) K.draw(() => K.box(mk, q[0], y + y0 - (y0 === 0 ? 0.3 : 0), q[1], q[2], y + y1, q[3], { c: c2, uv: mk === 'spWall' ? 2.4 : 2, g: 0.15 })); };
      box(a, 0, b, Math.min(H1, h), T + 0.07, 'spWall', [1, 1, 1.02]); if (h <= H1) return; const S = hole ? [[a, hole[0]], [hole[1], b]] : [[a, b]];
      for (const [u0, u1] of S) { box(u0, H1, u1, h, T, 'spWood', c0, 1); } if (hole) box(hole[0], 2.05, hole[1], h, T, 'spWood', c0, 1);
      const n = Math.round((h - H1) / 0.3); for (let i = 0; i < n; i++) { const y0 = H1 + (h - H1) * i / n, y1 = H1 + (h - H1) * (i + 1) / n - 0.015, ov = i % 2 ? 0.18 : 0.02, d = 0.03 * (i % 2); for (const [u0, u1] of hole && y0 < 2.0 ? S : [[a, b]]) box(u0 - (u0 === a ? ov : 0), y0, u1 + (u1 === b ? ov : 0), y1, T - d, 'spWood', mul(c0, 0.78 + 0.4 * hsh(i, c + u0, 45)), 2); }
      K.draw(() => K.box('spSnow', X ? a : c - T - 0.03, y + h - 0.01, X ? c - T - 0.03 : a, X ? b : c + T + 0.03, y + h + 0.09, X ? c + T + 0.03 : b, { c: [1, 1, 1], uv: 5, g: 0 }));
    };
    const x0 = x - hw, x1 = x + hw, z0 = z - hd, z1 = z + hd, dr = 1.5, rw = rs < 0 ? x0 : x1, ow = rs < 0 ? x1 : x0;
    wall('x', z0, x0, x - dr, rs < 0 ? H2 : 1.55); wall('x', z0, x + dr, x1, rs < 0 ? 1.55 : H2); wall('x', z1, x0, x - dr, rs < 0 ? H2 : 1.25); wall('x', z1, x + dr, x1, rs < 0 ? 1.25 : H2); wall('z', rw, z0, z1, H2, [z - 0.8, z + 0.8]); wall('z', ow, z0, z - hd * 0.2, 1.25); wall('z', ow, z + hd * 0.55, z1, 0.95);
    // the roof that is left: boards over rafters, snow on them
    const r0 = rs < 0 ? x0 - 0.45 : x1 - hw * 0.95, r1 = rs < 0 ? x0 + hw * 0.95 : x1 + 0.45; stop(w, r0, y + H2 + 0.16, z0 - 0.45, r1, y + H2 + 0.62, z1 + 0.45, 'dirt'); K.shade((r0 + r1) / 2, z, hd + 0.6, 0.55, y + H2);
    K.draw(() => { const n = Math.round((z1 - z0 + 0.9) / 0.9); for (let i = 0; i <= n; i++) { const zz = z0 - 0.4 + (z1 - z0 + 0.8) * i / n; K.box('spWood', r0 + 0.1, y + H2, zz - 0.07, rs < 0 ? r1 + 0.5 * hsh(i, seed, 46) : r1 - 0.1, y + H2 + 0.17, zz + 0.07, { c: mul(c0, 0.8), uv: 2, g: 0 }); } const m = Math.round((r1 - r0) / 0.28); for (let i = 0; i < m; i++) { const a = r0 + (r1 - r0) * i / m; K.box('spWood', a + 0.01, y + H2 + 0.16, z0 - 0.45 - 0.1 * hsh(i, 1, 47), a + (r1 - r0) / m - 0.01, y + H2 + 0.21, z1 + 0.45 + 0.1 * hsh(i, 2, 47), { c: mul(c0, 0.75 + 0.3 * hsh(i, seed, 48)), uv: 2, g: 0 }); }
      const A = 10, B = 12, zz0 = z0 - 0.47, zz1 = z1 + 0.47; K.skin('spSnow', A, B, (i, j) => { const u = i / A, v = j / B, e = Math.min(1, Math.min(u, 1 - u, v, 1 - v) * 9), ed = i === 0 || j === 0 || i === A || j === B; return [lerp(r0 - 0.02, r1 + 0.02, u), y + H2 + (ed ? 0.2 : 0.5 + 0.12 * e + 0.05 * nz2(u * 4, v * 4)), lerp(zz0, zz1, v)]; }, { flip: true, uv: (i, j, px, py, pz) => [px / 5, -pz / 5], c: [1, 1, 1] });
      for (let i = 0; i < 26; i++) { const u = lerp(zz0, zz1, hsh(i, seed, 49)), h = 0.15 + 0.45 * hsh(seed, i, 50), ex = rs < 0 ? r1 : r0; K.pipe('spIce', [[ex, y + H2 + 0.3, u, 0.035], [ex, y + H2 + 0.25 - h, u, 0.004]], 5, [1, 1.05, 1.1], {}); }
      // (what fell in: rafters across the open half; a bunk and a stove under the roof that is left)
      for (let i = 0; i < 3; i++) beam(K, 'spWood', [ow - rs * -0.1, y + [1.3, 1.0, 1.28][i], z + (i - 1) * hd * 0.5], [x - rs * 0.3, y + 0.06, z + (i - 1) * hd * 0.5 + (hsh(i, seed, 51) - 0.5) * 1.8], 0.16, 0.2, mul(c0, 0.82)); });
    const sx = rw - rs * 0.62, sz = z0 + 0.75; both(w, 'spIron', sx - 0.32, y, sz - 0.3, sx + 0.32, y + 0.85, sz + 0.3, { c: [0.7, 0.7, 0.72], surf: 'metal' }); stop(w, sx - 0.08, y + 0.85, sz - 0.08, sx + 0.08, y + H2, sz + 0.08, 'metal'); K.emit(sx, y + 0.7, sz + 0.9, WARM, 1.5, 3.4); K.emit(x + rs * hw * 0.5, y + 1.9, z, [1, 0.74, 0.44], 0.9, 4);
    w.addLight(sx - rs * 0.5, y + 1.3, sz + 0.7, { flame: 0, emit: false, steady: true, intensity: 9, range: 10, color: '#ff9a48', prio: 1.1 }); K.draw(() => { K.pipe('spIron', [[sx, y + 0.8, sz, 0.075], [sx, y + 4.1, sz, 0.075]], 8, [0.75, 0.75, 0.78], {}); K.box('spGlow', sx - 0.18, y + 0.2, sz + 0.3, sx + 0.18, y + 0.42, sz + 0.315, { c: [2.4, 0.95, 0.25], raw: true, g: 0 }); });
    const bx = rw - rs * 0.66; both(w, 'spWood', bx - 0.5, y, z1 - 2.35, bx + 0.5, y + 0.5, z1 - 0.35, { c: mul(c0, 0.9) }); K.draw(() => K.box('spCloth', bx - 0.46, y + 0.5, z1 - 2.3, bx + 0.46, y + 0.6, z1 - 0.4, { c: [0.42, 0.30, 0.22], uv: 1, g: 0 }));
    K.draw(() => { const q = Math.round(hw * 2 / 0.3); for (let i = 0; i < q; i++) { const a = x0 + 0.2 + (hw * 2 - 0.4) * i / q; K.box('spWood', a + 0.01, y - 0.05, z0 + 0.2, a + (hw * 2 - 0.4) / q - 0.01, y + 0.025, z1 - 0.2, { c: mul(c0, 0.66 + 0.3 * hsh(i, seed, 52)), uv: 2, g: 0 }); } });
  }
  // a sled left behind, its load under a cloth (between its runners one shoots through)
  function sled(w, x, z, y, ax, seed) { const K = kit(w), X = ax === 'x', q = X ? [x - 1.0, z - 0.45, x + 1.0, z + 0.45] : [x - 0.45, z - 1.0, x + 0.45, z + 1.0]; const ex = X ? 0.14 : 0.03, ez = X ? 0.03 : 0.14; w.openWork(stop(w, q[0], y - 0.3, q[1], q[2], y + 0.82, q[3], 'wood'), [[q[0], y + 0.26, q[1], q[2], y + 0.33, q[3]], [q[0] + ex, y + 0.33, q[1] + ez, q[2] - ex, y + 0.8, q[3] - ez]]); K.draw(() => { const m = MM(x, y, z, 0, X ? PI / 2 : 0, 0), c = [0.72, 0.62, 0.5]; for (const s of [-1, 1]) { K.box('spWood', s * 0.36 - 0.03, 0, -1.05, s * 0.36 + 0.03, 0.07, 1.05, { c, uv: 2, g: 0 }, m); for (const v of [-0.7, 0, 0.7]) K.box('spWood', s * 0.36 - 0.025, 0.07, v - 0.03, s * 0.36 + 0.025, 0.26, v + 0.03, { c, uv: 2, g: 0 }, m); } K.box('spWood', -0.44, 0.26, -1.0, 0.44, 0.31, 1.0, { c, uv: 2, g: 0 }, m);
    const N = 14; K.skin('spCloth', N, 6, (i, j) => { const a = (i % N) / N * TAU, t = j / 6, r = Math.pow(Math.cos(t * PI / 2 * 0.98), 0.5), cs = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.6), sn = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.6), k = 1 + 0.05 * Math.sin(a * 5 + seed), lx = cs * 0.42 * r * k, lz = sn * 0.86 * r * k, yy = 0.31 + 0.50 * Math.sin(t * PI / 2) * (0.92 + 0.1 * Math.sin(a * 2 + seed)); return X ? [x + lz, y + yy, z + lx] : [x + lx, y + yy, z + lz]; }, { wrap: true, uv: (i, j) => [i / N * 2.6, j * 0.14], c: seed % 2 ? [0.56, 0.27, 0.15] : [0.34, 0.38, 0.28] }); for (const v of [-0.42, 0.35]) for (const s of [-1, 1]) beam(K, 'spRope', X ? [x + v, y + 0.3, z + s * 0.44] : [x + s * 0.44, y + 0.3, z + v], X ? [x + v, y + 0.84, z] : [x, y + 0.84, z + v], 0.03, 0.03, [0.8, 0.76, 0.7]); }); }
  // ================================================================ the bounds of a place
  // a tall pole, a great red cloth flying from its head; the pole stands in a heap of stones
  function pole(w, x, z, y, h, L, hh) { const K = kit(w); stop(w, x - 0.34, y - 0.5, z - 0.9, x + 0.34, y + 0.7, z + 0.34, 'stone'); const c = stop(w, x - 0.1, y + 0.7, z - 0.1, x + 0.1, y + h, z + 0.1, 'wood'); c.navIgnore = true; w.skyCap(x - 0.1, y + h, z - 0.1, x + 0.1, z + 0.1); K.draw(() => { K.pipe('spWood', [[x, y - 0.3, z, 0.11], [x, y + h * 0.5, z, 0.09], [x, y + h, z, 0.06]], 8, [0.74, 0.66, 0.56], {}); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.30 * (1 - i * 0.04); K.box('spRock', -0.2, -0.13, -0.16, 0.2, 0.13, 0.16, { c: mul([1, 1, 1], 0.8 + 0.4 * hsh(x, i, 60)), uv: 3, g: 0 }, MM(x + Math.cos(a) * r, y + 0.1 + i * 0.065, z + Math.sin(a) * r, 0.2 * Math.sin(i), a, 0.1)); } }); flag(w, x, y + h - 0.08, z, L, hh, RED, 0.55); }
  // how far a wall of rock stands out at u (along it) and y; k: how rough it is; its head falls back
  const cragOut = (u, y, sd, most) => { const s = sd * 3.1, a = NA(u * 0.16 + s, y * 0.05 + s), b = 1 - Math.abs(nz2(u * 0.42 - s, y * 0.16 + s)), st = hsh(Math.floor(y * 0.45 + NA(u * 0.21, s) * 4), Math.floor(u * 0.3 + 2 * NA(y * 0.3, s)), 61), c = NB(u * 1.5, y * 1.2 + s) - 0.5; return most * cl(a * 0.75 + b * 0.35 + st * 0.3 - 0.35, 0, 1) + c * 0.16; };
  // (nor is there standing on the ledges 7 and 11 m up: nothing on the ground could answer from there)
  const WYS = [-24, -18, -13, -9, -6, -3.6, -1.8, -0.5, 0.25, 0.9, 1.6, 2.4, 3.2, 4.1, 5.1, 6.2, 7.4, 8.8, 10.4, 12.2, 14.2, 16.6, 19.4, 22.6], WB = [[-24, 1.1, 0.7], [1.1, 2.3, 1.7], [2.3, 4, 3.2], [4, 7, 5.4], [7, 11, 9], [11, 24, 15]];
  // a wall of rock along a side from a to b: o.at where it stands, o.back how far its boxes go behind, o.most how far it stands out at
  // the most, o.lo its foot (the drop's: -24), o.cut: its head (m) at u
  function wallOf(w, side, W, D, a, b, o) {
    if (b - a < 0.3) return; o = o || {}; const K = kit(w), X = side === 'W' || side === 'E', n = side === 'W' || side === 'N' ? 1 : -1, at0 = o.at !== undefined ? o.at : n > 0 ? 0 : X ? W : D, L = b - a, most = o.most === undefined ? 1.5 : o.most, sd = (at0 * 0.37 + (X ? 11 : 3) + n) % 17, lo = o.lo === undefined ? -0.5 : o.lo;
    const ends = (u) => Math.min(o.capA ? 1 : ss(a, a + 1.2, u), o.capB ? 1 : ss(b, b - 1.2, u)), doors = o.doors || [], flat = (u, y) => { let k = 1; for (const g of doors) k = Math.min(k, Math.max(ss(BAY_W + 0.5, BAY_W + 2.4, Math.abs(u - g)), ss(8.2, 11.5, y))); return k; }, prof = (u, y) => Math.max(0.02, cragOut(u, y, sd, most)) * ends(u) * flat(u, y) - 5 * ss(9, 23, y) * (0.5 + 0.9 * NA(u * 0.12, sd)) , head = (u) => 15 + 10 * NB(u * 0.085 + sd, sd) + 3 * NA(u * 0.4, sd);
    const p0 = o.back !== undefined ? o.back : at0 - n * 3; for (const [y0, y1, ym] of WB) { if (y1 <= lo) continue; const k = Math.max(1, Math.round(L / 0.5)), R = []; for (let i = 0; i < k; i++) { const u0 = a + L * i / k, u1 = a + L * (i + 1) / k, um = (u0 + u1) / 2, d = Math.max(0, prof(um, ym)), q = R[R.length - 1]; if (y0 < 7 && doors.some((g) => Math.abs(um - g) < BAY_W)) { R.push(null); continue; } if (q && Math.abs(q.d - d) < 0.08) q.u1 = u1; else R.push({ u0, u1, d }); } for (const r of R) { if (!r) continue; const p1 = at0 + n * r.d, u0 = r.u0 - (r.u0 < a + 0.01 && o.capA ? 3 : 0), u1 = r.u1 + (r.u1 > b - 0.01 && o.capB ? 3 : 0); stop(w, X ? Math.min(p0, p1) : u0, Math.max(y0, lo - 0.5), X ? u0 : Math.min(p0, p1), X ? Math.max(p0, p1) : u1, y1, X ? u1 : Math.max(p0, p1)); if (y1 === 7 || y1 === 11) w.skyCap(X ? Math.min(p0, p1) : u0, y1, X ? u0 : Math.min(p0, p1), X ? Math.max(p0, p1) : u1, X ? u1 : Math.max(p0, p1)); } }
    K.draw(() => { const nu = Math.max(3, Math.round(L / 0.55)), ys = [lo, ...WYS.filter((y) => y > lo + 0.3)], m = ys.length, P = (u, y, d) => (X ? [at0 + n * d, y, u] : [u, y, at0 + n * d]);
      // (over its head it runs back up the mountain)
      K.skin('spRock', nu, m + 2, (i, j) => { const u = a + L * i / nu, H1 = head(u); if (j < m) { const y = ys[j] > 12 ? lerp(12, H1, (ys[j] - 12) / (22.6 - 12)) : ys[j]; return P(u, y, prof(u, ys[j])); } const t = j - m + 1, d = prof(u, 22.6); return P(u + 2 * nz2(u * 0.2, t), H1 + [0, 0.5, 4, 9][t] * (0.5 + NA(u * 0.09, sd + t)), d - [0, 2.2, 7, 15][t]); }, { flip: X ? n > 0 : n < 0, uv: (i, j, x, y, z) => [(X ? z : x) / 4, (y + (j >= m ? (j - m) * 3 : 0)) / 4], hole: doors.length ? (i, j) => j + 1 < m && ys[j + 1] < 6.3 && doors.some((g) => Math.abs(a + L * (i + 0.5) / nu - g) < BAY_W - 0.2) : null, c: (i, j, x, y, z) => { const u = X ? z : x, k = 0.80 + 0.34 * NA(u * 0.3, y * 0.3 + 4), f = 1 - 0.28 * (1 - ss(0, 1.5, Math.abs(y - 0.2))) * (y > -0.6 ? 1 : 0); return mul(mix3([1, 1, 1.02], [1.12, 1.02, 0.92], NB(u * 0.1, y * 0.12 + sd)), k * f); } });
      if (o.drift !== 0) { const nn = Math.max(3, Math.round(L / 0.8)), y0 = o.y || 0; K.skin('spSnow', nn, 3, (i, j) => { const u = a + L * i / nn, hh = (0.10 + 0.34 * NA(u * 0.5, sd + 8)) * (i && i < nn ? 1 : 0.1), d0 = Math.max(0, prof(u, 0.7)); return P(u, y0 + hh * [1, 0.62, 0.2, -0.04][j], d0 + [-0.25, 0.15, 0.42, 0.8][j]); }, { flip: X ? n < 0 : n > 0, uv: (i, j, x, y, z) => [x / 5, -z / 5 + y], c: [0.95, 0.96, 1] }); }
    });
  }
  const BAY_W = 4.9;
  // ---- the gates: the boxes and the rules of every field's (perimeter), drawn as this field has them: squared posts on stone feet, snow on
  // the beam, red cloth hung at either side and flown from tall poles, lamps; behind, a way cut into the rock, closed by a door of timber
  function gates(w, rng, W, D, h, o) {
    const n0 = w.colliders.length, l0 = (w.lights || []).length, K = kit(w), got = silent(w, () => H.perimeter(w, rng, W, D, Object.assign({ beams: 0, walls: false, stub: 0, h: 12 }, o)));
    for (let i = n0; i < w.colliders.length; i++) { const c = w.colliders[i]; c.vis = true; c.noFire = true; c.mk = 'spWood'; if (c.surf === 'stone' || !c.surf) c.surf = 'wood'; }
    for (const l of (w.lights || []).slice(l0)) if (l.intensity) l.intensity *= 0.4;   // (the shared fires by a gate: here lamps)
    const cx = W / 2, cove = w.arrCove, ex = w.exits.slice(), y = (o && o.southY) || 0, GOLD = [1, 0.76, 0.5];
    const frame = (x, z, n, lit) => {
      const cc = lit ? [1.25, 0.32, 0.20] : [0.66, 0.66, 0.66]; // (the ones ahead painted red, long ago: seen from far before the dark rock)
      const Z = (a, b) => (n > 0 ? [z + a, z + b] : [z - b, z - a]), B = (mk, x0, y0, d0, x1, y1, d1, c, oo) => { const q = Z(d0, d1); K.box(mk, x + x0, y + y0, q[0], x + x1, y + y1, q[1], Object.assign({ c, uv: 2 }, oo)); };
      for (const s of [-1, 1]) { const q = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)], p = q(2.6, 4.2), k = q(1.9, 2.6), e = q(2.5, 4.3); B('spWood', p[0], 0, 0, p[1], 7.2, 1.3, cc); B('spWood', k[0], 6, 0, k[1], 7.2, 1.3, mul(cc, 0.9), { g: 0 }); B('spWall', e[0], 0, 0, e[1], 0.5, 1.4, [0.95, 0.98, 0.92], { uv: 1.5 }); for (const v of [2.3, 4.8]) B('spWood', e[0] + 0.03, v, 0, e[1] - 0.03, v + 0.22, 1.35, mul(cc, 0.62), { g: 0 }); }
      B('spWood', -4.9, 7.2, -0.1, 4.9, 8.0, 1.45, mul(cc, 0.95), { g: 0 }); B('spWood', -4.4, 8.0, 0.05, 4.4, 8.3, 1.3, mul(cc, 0.7), { g: 0 }); B('spWood', -5.1, 8.3, -0.15, 5.1, 8.9, 1.55, mul(cc, 1.05), { g: 0 }); B('spSnow', -5.12, 8.88, -0.17, 5.12, 8.97, 1.57, [1, 1, 0.95], { g: 0 });
      // (red cloth on the posts, seen from far over the snow; lamps hung from the beam)
      if (lit) for (const s of [-1, 1]) { const q = Z(1.37, 1.37)[0], k = [0.72, 0.075, 0.05], x0 = x + s * 3.4 - 0.62, N = 8; K.skin('spCloth', 6, N, (i, jj) => { const t = jj / N; return [x0 + 1.24 * i / 6, y + 7.15 - t * 2.75 - (i === 3 && jj === N ? 0.42 : Math.abs(i - 3) === 1 && jj === N ? 0.28 : Math.abs(i - 3) === 2 && jj === N ? 0.14 : 0), q + n * (0.05 + 0.05 * Math.sin(i * 1.9 + t * 3))]; }, { flip: n > 0, uv: (i, jj) => [i * 0.2, jj * 0.34], c: (i, jj) => (i === 0 || i === 6 || jj === 0 ? [0.62, 0.42, 0.16] : mul(k, 0.9 + 0.12 * Math.sin(i * 1.9))) }); }
      if (lit) for (const s of [-1, 1]) { const q = Z(1.32, 1.66); K.box('spGlow', x + s * 3.4 - 0.15, y + 3.55, q[0] + 0.03, x + s * 3.4 + 0.15, y + 4.05, q[1] - 0.03, { c: [2.3, 1.4, 0.62], raw: true, g: 0 }); for (const v of [3.47, 4.05]) K.box('spWood', x + s * 3.4 - 0.2, y + v, q[0], x + s * 3.4 + 0.2, y + v + 0.08, q[1] + 0.02, { c: mul(cc, 0.5), g: 0 }); for (const a of [-0.17, 0.17]) K.box('spWood', x + s * 3.4 + a - 0.02, y + 3.5, q[1] - 0.03, x + s * 3.4 + a + 0.02, y + 4.1, q[1] + 0.01, { c: mul(cc, 0.5), g: 0 }); K.halo(x + s * 3.4, y + 3.8, Z(1.34, 1.34)[0], [0, 0, n], 0.9, GOLD, 0.16); }
    };
    for (const e of ex) { const c = stop(w, e.x - 2.5, 6, -3, e.x + 2.5, h, 0); c.navIgnore = true; if (!o.plain) for (const s of [-1, 1]) pole(w, e.x + s * 4.68, 0.6, 0, 15.5, 4.6, 2.0); for (const s of [-1, 1]) K.emit(e.x + s * 2.6, 2.2, 3.6, GOLD, 0.5, 4.0);  for (const z of [-3, -8]) K.emit(e.x, 4.2, z, GOLD, 0.9, 4); for (const s of [-1, 1]) w.addLight(e.x + s * 2.4, 3.2, 3.6, { flame: 0, emit: false, steady: true, intensity: 4.5, range: 11, color: '#ffb060', prio: 1.1 }); }
    if (!cove) K.emit(cx, 4, D - 2.4, GOLD, 0.9, 5);
    K.draw(() => {
      for (const e of ex) { frame(e.x, 0, 1, true); const x0 = e.x - 2.5, x1 = e.x + 2.5, dk = [0.8, 0.78, 0.74]; K.face('spSnow', [x0, 0.004, 0], [5, 0, 0], [0, 0, -12], [0, 1, 0], [0, 0, 1, 2.4], [1, 1, 0.95]); K.face('spBare', [x0, 0, 0], [0, 0, -12], [0, 6, 0], [1, 0, 0], [0, 0, 3, 1.5], dk); K.face('spBare', [x1, 0, 0], [0, 0, -12], [0, 6, 0], [-1, 0, 0], [0, 0, 3, 1.5], dk); K.face('spBare', [x0, 6, 0], [5, 0, 0], [0, 0, -12], [0, -1, 0], [0, 0, 1.2, 3], dk); K.face('spBare', [x0, 0, -12], [5, 0, 0], [0, 6, 0], [0, 0, 1], [0, 0, 1.2, 1.5], mul(dk, 0.7)); }
      frame(cx, D, -1, false); if (!cove) doorOf((mk, x0, y0, z0, x1, y1, z1, c) => K.box(mk, x0, y0, z0, x1, y1, z1, { c, g: 0.2 }, MM(cx, y, D - 0.1, 0, PI, 0)), [1, 1, 1]);
    });
    w.deferred.push((grp) => {
      const tmp = new THREE.Group(); for (const f of got) f(tmp);
      ex.forEach((e) => { const pc = e.portcullis; if (!pc) return; while (pc.children.length) pc.remove(pc.children[0]); const B = new G.Batch(), L = K.light(e.x, 2.4, 1.2); doorOf((mk, x0, y0, z0, x1, y1, z1, c) => T0.bxm(B, I4, mk, x0, y0, z0, x1, y1, z1, { uv: 2, tint: tin(c, L), g: 0.6 }), [1, 1, 1]); B.build(w.mats, pc, true, null); grp.add(pc); if (e.glow) grp.add(e.glow); });
    });
    return ex;
  }
  // a door of logs, 5 by 6 m, its foot at 0, its face at z = 0
  function doorOf(bx, k) { const n = 9; for (let i = 0; i < n; i++) { const x = -2.5 + i * 5 / n, q = 0.82 + 0.3 * hsh(i, 1, 110), d = 0.03 * (i % 2); bx('spWood', x + 0.01, 0, -0.1 + d, x + 5 / n - 0.01, 6.0, 0.02 + d, [0.6 * q * k[0], 0.58 * q * k[1], 0.56 * q * k[2]]); } for (const y of [0.9, 3, 5.1]) bx('spWood', -2.5, y, 0.02, 2.5, y + 0.28, 0.1, [0.5 * k[0], 0.43 * k[1], 0.36 * k[2]]); }
  // the rock round a gate, dressed flat for it
  function bay(w, x, z, n, h, open, lo) {
    const K = kit(w), T = 3, z0 = n > 0 ? z - T : z, z1 = n > 0 ? z : z + T; lo = lo === undefined ? -0.5 : lo; for (const s of [-1, 1]) stop(w, Math.min(x + s * open, x + s * BAY_W), lo - 0.5, z0, Math.max(x + s * open, x + s * BAY_W), h, z1);
    // (rime on it, the more the nearer the gate: the painted frame stands out from it)
    const rime = [1.35, 1.5, 1.72], rk = (px) => 1 - ss(BAY_W - 2.2, BAY_W + 0.1, Math.abs(px - x));
    K.draw(() => { const F0 = (x0, x1, ys) => { const nu = Math.max(2, Math.round((x1 - x0) / 0.8)); K.skin('spBare', nu, ys.length - 1, (i, j) => [lerp(x0, x1, i / nu), ys[j], z - n * 5 * ss(9.5, 20, ys[j]) * (0.6 + 0.5 * NA(x0 + i, j))], { flip: n < 0, uv: (i, j, px, y) => [px / 4, y / 4], c: (i, j, px, y) => mul([lerp(1, rime[0], rk(px)), lerp(1, rime[1], rk(px)), lerp(1.02, rime[2], rk(px))], (0.72 + 0.28 * ss(0, 1.5, y)) * (0.9 + 0.2 * NA(px, y))) }); }, lw = lo < -1 ? [lo, -10, -3, 0] : [0]; F0(x - BAY_W - 0.3, x - 2.5, [...lw, 0.8, 2, 4, 6]); F0(x + 2.5, x + BAY_W + 0.3, [...lw, 0.8, 2, 4, 6]); F0(x - BAY_W - 0.3, x + BAY_W + 0.3, [6, 7.2]); if (lo < -1) F0(x - 2.5, x + 2.5, [lo, -10, -3, 0]); });
  }
  // the north side with its gates, and the south one with the way in, sw either side of it; o.lo: how far down they go; o.side: walls
  // on the other two as well
  function bounds(w, rng, W, D, gxs, o) {
    gates(w, rng, W, D, 24, { gates: o.gates }); const lo = o.lo, N = { lo, most: o.most === undefined ? 1.6 : o.most }; wallOf(w, 'N', W, D, 0, W, Object.assign({ capA: true, capB: true, doors: gxs }, N)); for (const g of gxs) bay(w, g, 0, 1, 24, 2.5, lo);
    const s0 = o.sw ? W / 2 - o.sw : 0, s1 = o.sw ? W / 2 + o.sw : W; wallOf(w, 'S', W, D, s0, s1, Object.assign({ capA: !o.sw, capB: !o.sw, doors: [W / 2] }, N)); bay(w, W / 2, D, -1, 24, 4.6, lo); stop(w, W / 2 - 4.6, w.arrCove ? 8.4 : 6, D, W / 2 + 4.6, 24, D + 3).navIgnore = true;
    if (o.side) for (const s of ['W', 'E']) wallOf(w, s, W, D, 0, D, N);
    if (o.sw) { massif(w, W / 2, W / 2 + 4, 0, -1, 34, 3); massif(w, W / 2, o.sw + 1, D, 1, 22, 8); }
  }
  // the mountain a wall of rock is the foot of: from z on, the way s (-1 north), hw either side of x before it falls off to the cloud;
  // drawn only
  function massif(w, x, hw, z, s, H1, k) { const K = kit(w); K.draw(() => { const nx = 96, nz = 26, X0 = hw + 130, hh = (px, t) => { const dx = Math.abs(px - x), dp = t * 105, side = 1 - ss(hw + 2, hw + 112, dx + 9 * nz2(px * 0.03 + k, dp * 0.03)), rg = 1 - Math.abs(nz2(px * 0.034 + k * 3, dp * 0.03 + k)), r2 = 1 - Math.abs(nz2(px * 0.09 - k, dp * 0.085 + k)), r3 = NA(px * 0.3, dp * 0.3 + k); return -30 + (30 + 15 + (H1 - 15) * Math.pow(rg, 1.5) * Math.sin(Math.min(1, t * 2.2) * PI / 2) * (1 - 0.5 * ss(0.5, 1, t)) + 7 * r2 * Math.min(1, t * 5) * ss(0, 0.12, t) + 3 * (r3 - 0.5)) * side; };
      K.skin('spRock', nx, nz + 1, (i, j) => { const u = i / nx * 2 - 1, px = x + Math.sign(u) * Math.pow(Math.abs(u), 1.15) * X0, t = Math.pow(Math.max(0, j - 1) / nz, 1.4), out = Math.abs(px - x) > hw ? 1.5 + 3 * NA(px * 0.11, k) + (Math.abs(px - x) - hw) * 0.25 : 2.2; return [px, j ? hh(px, t) : -32, z + s * (j ? out + t * 105 : out - 0.5)]; }, { flip: s > 0, uv: (i, j, a, b, c) => [(a + c * 0.3) / 6, (b + c * 0.6) / 6], c: (i, j, a, b) => mul([1, 1, 1.03], 0.84 + 0.3 * NA(a * 0.1, b * 0.1)) }); }); }

  // ================================================================ beyond it: cloud under the mountain, other peaks
  // (drawn only, in colours of their own: the sun on one side of them, the haze between counted in)
  const FAR_VS = 'attribute vec3 color; varying vec3 vC; varying vec3 vP; void main(){ vC = color; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; if (gl_Position.w > 100.) gl_Position.z = gl_Position.w * (1. - .004 / gl_Position.w); }';   // (never cut off by how far this quality sees: behind everything else, in their own order)
  const NOISE = 'float h2(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }';
  const PEAK_FS = NOISE + ' uniform vec3 uH; uniform vec4 uF; varying vec3 vC; varying vec3 vP; void main(){ float k = smoothstep(16., -27., vP.y), q = vn(vP.xz * .11 + vP.y * .05) * .5 + vn(vP.xz * .31 - vP.y * .11) * .3 + vn(vec2(vP.x + vP.z, vP.y * .35) * .8) * .2, l = dot(vC, vec3(.333)); vec3 c = vC * (.72 + .56 * q); c = mix(c, c * 1.5 + .03, smoothstep(.52, .66, q) * smoothstep(.05, .22, l) * .5); gl_FragColor = vec4(mix(c, uH, k * .7), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, uF.rgb, uF.a * (1. - .35 * smoothstep(20., 110., vP.y))); }';
  const SEA_FS = NOISE + ' uniform float uT; uniform vec3 uA, uB, uH; uniform vec2 uC; varying vec3 vC; varying vec3 vP; float f3(vec2 p){ return vn(p) * .52 + vn(p * 2.1 + 3.) * .28 + vn(p * 4.7 + 7.) * .13 + vn(p * 11.) * .07; } void main(){ vec2 q = vP.xz * .022 + vec2(uT * .006, uT * .002); float a = f3(q), b = f3(q + vec2(-.34, .13)), l = clamp(.5 + (a - b) * 3.2, 0., 1.), d = length(vP.xz - uC); vec3 c = mix(uB, uA, l * (.45 + .55 * smoothstep(.25, .7, a))); c = mix(c, uH, smoothstep(60., 520., d)); float e = smoothstep(.16, .44, a + smoothstep(120., 20., d) * .12 + smoothstep(150., 260., d)); gl_FragColor = vec4(c, e * (1. - smoothstep(170., 400., d)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
  const shMat = (k, fs, u, o) => gk(k, () => new THREE.ShaderMaterial(Object.assign({ uniforms: u, vertexShader: FAR_VS, fragmentShader: fs, fog: false }, o)));
  const lin = (h) => new THREE.Color(h), HZ = '#b9a9b4';
  const peakMat = () => shMat('peakM', PEAK_FS, { uH: { value: lin(HZ) }, uF: { value: new THREE.Vector4(1, 1, 1, 0) } }, { side: THREE.DoubleSide }), seaMat = () => shMat('seaM', SEA_FS, { uT: { value: 0 }, uA: { value: lin('#e9c3a0') }, uB: { value: lin('#5d77ac') }, uH: { value: lin(HZ) }, uC: { value: new THREE.Vector2() } }, { transparent: true, depthWrite: false });
  function beyond(w, W, D, o) {
    o = o || {}; w.deferred.push((grp) => {
      const B = w.mats.biome, S = V(...B.sunDir).normalize(), cx = W / 2, cz = D / 2, p = [], c = [], ix = [], n = V(0, 0, 0), warm = lin('#ffd2a0'), cool = lin('#5f7bb4'), rk = lin('#39435c'), sn = lin('#dfe6f4'), hz = lin('#b4bcd6'), T = new THREE.Color();
      // one land of ridges all round, from R0 on: its height by folds of noise, its tops some way off, each corner lit here
      const nr = 56, na = 380, R0 = 165, R1 = 680, P = new Float32Array((nr + 1) * na * 3), fold = (x, z, q, s) => 1 - Math.abs(NA(x * q + s, z * q - s) * 2 - 1), HF = (x, z, d) => { const wx = x + 26 * nz2(x * 0.011, z * 0.011), wz = z + 26 * nz2(x * 0.011 + 40, z * 0.011), big = NB(x * 0.0062 + 3, z * 0.0062 + 8), a = fold(wx, wz, 0.0105, 5), b = fold(wx, wz, 0.026, 17), c1 = fold(x, z, 0.063, 31), c2 = NA(x * 0.17, z * 0.17); let y = Math.pow(a, 1.7) * (0.35 + 1.1 * big); y += Math.pow(b, 1.5) * 0.34 * (0.25 + y) + c1 * 0.11 * (0.2 + y) + (c2 - 0.5) * 0.035; return -46 + y * lerp(64, 158, ss(140, 560, d)) * (0.55 + 0.45 * ss(R0, R0 + 60, d)); };
      for (let j = 0; j <= nr; j++) for (let i = 0; i < na; i++) { const a = (i + (j % 2) * 0.5) / na * TAU, d = R0 * Math.pow(R1 / R0, j / nr), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, k = (j * na + i) * 3; P[k] = x; P[k + 1] = HF(x, z, d); P[k + 2] = z; }
      // (no needles: none stands far over the four about it)
      for (let n2 = 0; n2 < 2; n2++) for (let j = 1; j < nr; j++) for (let i = 0; i < na; i++) { const at = (a, b) => P[(b * na + (a + na) % na) * 3 + 1], k = (j * na + i) * 3, m = (at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1)) / 4, lim = m + 2.5 + 0.010 * Math.hypot(P[k] - cx, P[k + 2] - cz); if (P[k + 1] > lim) P[k + 1] = lim; }
      for (const v of P) p.push(v);
      for (let j = 0; j <= nr; j++) for (let i = 0; i < na; i++) { const k0 = (j * na + i) * 3, x = P[k0], y = P[k0 + 1], z = P[k0 + 2], d = Math.hypot(x - cx, z - cz), q = 2 + d * 0.006, gx = (HF(x + q, z, d) - HF(x - q, z, d)) / (2 * q), gz = (HF(x, z + q, d) - HF(x, z - q, d)) / (2 * q); n.set(-gx, 1, -gz).normalize(); const l = Math.max(0, n.dot(S)), sw = ss(0.60, 0.80, n.y + 0.16 * nz2(x * 0.09, z * 0.09) + 0.0012 * y); T.copy(rk).lerp(sn, sw); T.r *= 0.42 * cool.r + 1.30 * l * warm.r + 0.20; T.g *= 0.44 * cool.g + 1.18 * l * warm.g + 0.19; T.b *= 0.55 * cool.b + 1.0 * l * warm.b + 0.24; T.lerp(hz, 0.16 + 0.60 * ss(150, 640, d)); c.push(T.r, T.g, T.b);
        if (j < nr) { const a = j * na + i, b = j * na + (i + 1) % na, e = a + na, f = b + na; if (j % 2) ix.push(a, b, f, a, f, e); else ix.push(a, b, e, b, f, e); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, peakMat()); m.name = 'spPeaks'; // (in the fog of a blizzard they fade as the rock of the place does, which stands nearer)
      m.onBeforeRender = (r, sc) => { const f = sc.fog, u = m.material.uniforms.uF.value; if (f) u.set(f.color.r, f.color.g, f.color.b, f.color.b < 0.03 ? 0.97 : 0.95 * ss(0.0070, 0.0125, f.density || 0)); m.material.uniformsNeedUpdate = true; };
       m.userData.noAudit = true; m.castShadow = m.receiveShadow = false; m.frustumCulled = false; grp.add(m);
      // the cloud: three sheets of it, the top one thin
      const sg = gk('seaG', () => { const q = new THREE.RingGeometry(0.02, 1, 48, 1); q.rotateX(-PI / 2); q.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 3).fill(1), 3)); return q; }), sm = seaMat();
      for (const [y, r] of o.sea === false ? [] : [[-34, 720], [-27, 620], [-20.5, 560]]) { const s = new THREE.Mesh(sg, sm); s.name = 'spSea'; s.position.set(cx, y, cz); s.scale.set(r, 1, r); s.rotation.y = y; s.renderOrder = -2 + y * 0.01; s.userData.noAudit = true; s.frustumCulled = false; s.castShadow = s.receiveShadow = false; s.onBeforeRender = () => { sm.uniforms.uT.value = (G.game && G.game.time || 0) % 7200; sm.uniforms.uC.value.set(cx, cz); }; grp.add(s); }
    });
  }
  // ---- snow the wind carries over the ground: streaks of it, running the way it blows, over what is ground (h(x, z), null: none)
  const DRIFT_VS = 'attribute float edge; varying vec3 vP; varying float vE; void main(){ vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vE = edge; gl_Position = projectionMatrix * viewMatrix * p; }';
  const DRIFT_FS = NOISE + ' uniform float uT, uA; uniform vec2 uW; uniform vec3 uC, uE; varying vec3 vP; varying float vE; void main(){ vec2 q = vec2(dot(vP.xz, uW), dot(vP.xz, vec2(-uW.y, uW.x))); q.y += sin(q.x * .21 + uT * .5) * .5; float a = vn(vec2(q.x * .16 - uT * 1.5, q.y * 1.5 + vP.y)) * .6 + vn(vec2(q.x * .42 - uT * 3.6, q.y * 4.2)) * .4, g = vn(vec2(q.x * .035 - uT * .42, q.y * .05)), d = distance(vP, uE); float k = uA * smoothstep(.50, .86, a) * (.30 + 1.0 * smoothstep(.35, .75, g)) * vE * smoothstep(.5, 2.5, d); if (k < .006) discard; gl_FragColor = vec4(uC, k);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
  const driftMat = () => gk('driftM', () => new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uA: { value: 0.5 }, uW: { value: new THREE.Vector2(1, 0) }, uC: { value: lin('#eef2fb') }, uE: { value: V(0, 0, 0) } }, vertexShader: DRIFT_VS, fragmentShader: DRIFT_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  function drift(w, x0, z0, x1, z1, hAt, k) {
    w.deferred.push((grp) => {
      const p = [], e = [], ix = [], s = 1.5, nx = Math.ceil((x1 - x0) / s), nz = Math.ceil((z1 - z0) / s), H1 = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = lerp(x0, x1, i / nx), z = lerp(z0, z1, j / nz); H1.push(hAt(Math.min(x1 - 0.01, x), Math.min(z1 - 0.01, z))); } const at = (i, j) => (i < 0 || j < 0 || i > nx || j > nz ? null : H1[j * (nx + 1) + i]);
      for (const [dy, kk] of [[0.10, 1], [0.34, 0.6]]) { const b = p.length / 3; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const h = at(i, j); let ok = h !== null; for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = at(i + a, j + c); if (q === null || (h !== null && Math.abs(q - h) > 1)) ok = false; } p.push(lerp(x0, x1, i / nx), (h === null ? 0 : h) + dy, lerp(z0, z1, j / nz)); e.push(ok ? kk : 0); if (i < nx && j < nz) { const q = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)]; if (q.some((v) => v === null) || Math.max(...q) - Math.min(...q) > 1.1) continue; const o = b + j * (nx + 1) + i; ix.push(o, o + nx + 2, o + 1, o, o + nx + 1, o + nx + 2); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(e, 1)); g.setIndex(ix); const mat = driftMat(), m = new THREE.Mesh(g, mat), d = w.wind || { x: 1, z: 0 }; m.name = 'spDrift'; m.frustumCulled = false; m.renderOrder = 6; m.castShadow = m.receiveShadow = false; m.userData.noAudit = true;
      m.onBeforeRender = (r, sc, cam) => { const u = mat.uniforms, t = (G.game && G.game.time || 0) % 7200; u.uT.value = t; WT.value = t; WD.value.set(d.x, d.z); u.uW.value.set(d.x, d.z); const v = G.Sky && G.Sky.current && G.Sky.current(); u.uA.value = 0.62 * (k || 1) * SP.gust(t) * (v && v.id === 'storm' ? 1.5 : 1); if (sc.fog && sc.fog.color.b < 0.03) u.uA.value *= 0.1; u.uE.value.setFromMatrixPosition(cam.matrixWorld); mat.uniformsNeedUpdate = true; }; grp.add(m);
    });
  }

  // ================================================================ the wind (the field's one device)
  // It blows one way for as long as the place is yours (w.wind: the way, level, and k its strength), a little stronger and weaker by the
  // clock. In the air it carries you along it, so much a second on top of your own flight (full after RAMP s off the ground; who steers
  // nowhere is carried a little only, a jet pack half). On foot the run down it is faster, up it slower; who stands is not moved, nor who
  // slides, hangs on a rope or is pulled. Shots, what is thrown, what lies about and foes are not touched by it.
  // What of it player.js asks for: w.windAir, w.windWalk (and the leap's look ahead, skillcast_b.js)
  const WIND = (SP.WIND = { AIR: 3.3, RAMP: 0.2, IDLE: 0.3, WALK: 0.14, JET: 0.5 });
  SP.gust = (t) => 1 + 0.10 * Math.sin(t * 0.55) + 0.05 * Math.sin(t * 1.37 + 1);
  function blow(w, rng, k, flat) {
    const r = rng.fork('wind'), a = (r.chance(0.5) ? 0 : PI) + (flat ? 0 : r.range(-0.62, 0.62)), W0 = (w.wind = { x: Math.cos(a), z: Math.sin(a), k, a }); if (flat) W0.z = 0;
    if (!k) return; let on = 0, last = -9; const now = () => (G.game && G.game.time || 0);
    // how fast it carries you, t s off the ground
    W0.air = (t, steer) => WIND.AIR * k * SP.gust(now()) * Math.min(1, t / WIND.RAMP) * (steer ? 1 : WIND.IDLE);
    W0.up = () => (now() - last < 0.1 ? on : 0);
    w.windAir = (p, corr, dt, steer) => { const t = now(); on = t - last < dt * 2.5 + 0.02 ? on + dt : 0; last = t; const v = W0.air(on, steer) * (p.jet > 0 ? WIND.JET : 1); const X = W0.x * v, Z = W0.z * v;
      // (not into what stands right down the wind of you: pressed there every frame, your own speed away from it would be stopped with it)
      const q = p.pos, h = p.hw, free = (dx, dz) => w.boxFree(q.x - h + Math.min(0, dx), q.y + 0.02, q.z - h + Math.min(0, dz), q.x + h + Math.max(0, dx), q.y + p.height - 0.02, q.z + h + Math.max(0, dz)), pp = w.pp; w.pp = true; const gx = Math.sign(X) * (Math.abs(X) * dt + 0.02), gz = Math.sign(Z) * (Math.abs(Z) * dt + 0.02), fx = free(gx, 0), fz = free(0, gz); w.pp = pp;
      if (fx) corr.x -= X; if (fz) corr.z -= Z; };
    w.windWalk = (wx, wz) => 1 + WIND.WALK * k * (wx * W0.x + wz * W0.z);
  }

  // ================================================================ the area
  SP.LAYOUTS = ['ridge', 'crevasse', 'terraces'];
  // the ground of h kept level about a place (r all of it, r + q none)
  const level = (S, x, z, r, y, q) => { const h0 = S.h, y0 = y === undefined ? h0(x, z) : y; S.h = (a, b) => lerp(y0, h0(a, b), ss(r, r + (q || 5), Math.hypot(a - x, b - z))); return y0; };
  function plan(rng, layout, W, D) {
    const r = rng.fork('plan'), S = [], P = { S, bridges: [], huts: [], cairns: [], ledges: [], keep: [] }, k0 = r.range(0, 60), add = (s) => (S.push(s), s), cx = W / 2, zs = D - 19;
    // the ground before the gates, and where one comes in
    const north = add({ id: 'north', f: (x, z) => Math.min(15.5 - z + 0.8 * wob(x, z, k0), x - 2.2 + wob(z, x, k0 + 3), W - 2.2 - x + wob(z, x, k0 + 5)), h: () => 0 }), south = add({ id: 'south', f: (x, z) => oval(cx, D - 2, 29, 17.5, k0 + 9)(x, z), h: (x, z) => 0.5 * roll(x, z, k0) * (1 - ss(D - 17, D - 11, z)) });
    const shelf = (id, x, z, rx, rz, y, amp, k) => { const s = { id, x, z, rx, rz, y, f: oval(x, z, rx, rz, k0 + k), h: (a, b) => y + amp * roll(a, b, k0 + k) * ss(0.5, 4, S0(a, b, x, z, rx, rz)) }; P.ledges.push(s); return add(s); }, S0 = (a, b, x, z, rx, rz) => (1 - Math.hypot((a - x) / rx, (b - z) / rz)) * Math.min(rx, rz);
    const br = (ax, u0, u1, c, a, b) => { const q = (u) => (ax === 'x' ? [u, c] : [c, u]), h = (s, u) => s.h(...q(u)); P.bridges.push({ ax, u0, u1, c, get h0() { return h(a, u0); }, get h1() { return h(b, u1); } }); };
    // the far edges of two shelves along a line: from a towards b, where a ends and where b begins
    const gap = (ax, a, b, c, u, v) => { const at = (s, t) => (ax === 'x' ? s.f(t, c) : s.f(c, t)), sg = v > u ? 1 : -1; let p = u, q = v; while (sg * (v - p) > 0 && at(a, p) > 0) p += sg * 0.25; while (sg * (q - u) > 0 && at(b, q) > 0) q -= sg * 0.25; return [p, q]; };
    // a rope bridge between two shelves along ax at c, its ends let a metre into either, the ground there level
    const span = (ax, a, b, c, u, v) => { const [p, q] = gap(ax, a, b, c, u, v), sg = v > u ? 1 : -1; if (sg * (q - p) < 1.5) return false; const p1 = p - sg * 1.5, q1 = q + sg * 1.5, pt = (t) => (ax === 'x' ? [t, c] : [c, t]); const A1 = pt(p1 - sg * 1.2), B1 = pt(q1 + sg * 1.2), ha = a.h(...A1), hb = b.h(...B1), most = 0.34 * Math.abs(q - p), over = Math.max(0, Math.abs(hb - ha) - most) / 2 * Math.sign(hb - ha);
      // (its two ends no farther apart in height than one walks down so short a bridge; no ground beside its boards)
      level(a, ...A1, 3.1, ha + over, Math.max(3.2, Math.abs(over) * 4.2)); level(b, ...B1, 3.1, hb - over, Math.max(3.2, Math.abs(over) * 4.2));
      const lo = Math.min(p, q) + 0.2, hi = Math.max(p, q) - 0.2; for (const s of new Set([a.base || a, b.base || b])) { const f0 = s.f; s.f = (x, z) => { const u1 = ax === 'x' ? x : z, v1 = ax === 'x' ? z : x; return Math.min(f0(x, z), Math.max(Math.abs(v1 - c) - 1.75, lo - u1, u1 - hi)); }; } br(ax, p1, q1, c, a, b); P.keep.push([...pt(p1 - sg * 1.5), 2.6], [...pt(q1 + sg * 1.5), 2.6]); return true; };
    const neck = (ax, a, b, c, u, v, hw, k) => { const [p0, q] = gap(ax, a, b, c, u, v), sg = v > u ? 1 : -1, over = sg * (p0 - q) > 0, p = over ? q : p0, da = Math.abs((ax === 'x' ? a.h(p, c) : a.h(c, p)) - (ax === 'x' ? b.h(q, c) : b.h(c, q))), need = Math.max(Math.abs(q - p) + 4, da / 0.36), ex = (need - Math.abs(q - p)) / 2; const s = over ? slope(a, b, ax, q - sg * (da / 0.37 + 0.6), q + sg * 0.9, c, hw, k0 + k) : slope(a, b, ax, p - sg * ex, q + sg * ex, c, hw, k0 + k); add(s); P.keep.push(ax === 'x' ? [(p + q) / 2, c, hw + 1] : [c, (p + q) / 2, hw + 1]); if (over) P.keep.push(ax === 'x' ? [q - sg * (da / 0.37 + 1.5), c, hw] : [c, q - sg * (da / 0.37 + 1.5), hw]); return s; };
    if (layout === 'ridge') {
      const A = r.range(2.5, 4.5) * (r.chance(0.5) ? 1 : -1), ph = r.range(0, 1.2), mid = (z) => cx + A * Math.sin((z - 15) / (zs - 15) * TAU * 0.9 + ph) * ss(12, 24, z) * (1 - ss(zs - 10, zs + 2, z)), top = r.range(2.2, 2.7), hw = r.range(7.6, 9.2);
      const ridge = add({ id: 'ridge', f: (x, z) => Math.min(hw * (1 + 0.22 * Math.sin(z * 0.16 + ph * 3)) - Math.abs(x - mid(z)) + 0.9 * wob(x, z, k0 + 1), z - 11, D - 14 - z), h: (x, z) => { const t = Math.min(ss(13, 27, z), 1 - ss(zs - 11, zs + 3, z)); return t * (top + 0.9 * roll(x, z, k0 + 2) - 0.055 * Math.pow(Math.max(0, Math.abs(x - mid(z)) - 2.5), 1.6)); } }); P.ridge = mid;
      const L = []; for (const s of [-1, 1]) for (const e of [0, 1]) L.push(shelf('ledge' + L.length, cx + s * r.range(28.2, 29.5), e ? r.range(63, 66) : r.range(33, 36), r.range(11, 12.2), r.range(12, 13.2), r.range(1.2, 4.4), 0.5, 11 + L.length * 7));
      const H0 = r.int(0, 3), C0 = (H0 + r.int(1, 3)) % 4; L.forEach((l, i) => { if (i === H0) { level(l, l.x, l.z, 6.2); P.huts.push({ x: l.x + Math.sign(l.x - cx) * 1.5, z: l.z, y: l.h(l.x, l.z), rs: Math.sign(l.x - cx), ramp: false }); } else if (i === C0) { level(l, l.x, l.z, 2); P.cairns.push({ x: l.x, z: l.z, y: l.h(l.x, l.z), s: 1.15 }); } });
      for (const q of [0, 1]) { const a = L[q * 2], b = L[q * 2 + 1]; neck('z', north, a, a.x + (q ? 1.5 : -1.5), 9, a.z, 3.1, 31 + q); if (r.chance(0.5)) span('z', a, b, (a.x + b.x) / 2 + (q ? -1 : 1) * r.range(0, 2), a.z, b.z); else neck('z', a, b, (a.x + b.x) / 2, a.z, b.z, 3, 35 + q); neck('z', b, south, cx + (q ? 1 : -1) * 23, b.z + 2, D - 7, 3.1, 39 + q); }
      for (const l of L) span('x', ridge, l, l.z + r.range(-3, 3), mid(l.z), l.x);
    } else if (layout === 'crevasse') {
      const C = [r.range(32, 36), r.range(60, 64)].map((z, i) => ({ z, a: r.range(0.9, 2.2) * (r.chance(0.5) ? 1 : -1), b: r.range(-0.09, 0.09), w: r.range(2.5, 3.2), p: r.range(0, 6), i })), zc = (c, x) => c.z + c.a * Math.sin(x * 0.13 + c.p) + c.b * (x - cx), cut = (x, z) => { let m = 99; for (const c of C) m = Math.min(m, Math.abs(z - zc(c, x)) - c.w * (1 + 0.18 * Math.sin(x * 0.31 + c.p)) + 0.35 * wob(x, z, k0 + 4)); return m; };
      const hill = [0, 1, 2].map((i) => [r.range(20, 68), [25, 48, 72][i] + r.range(-2, 2), r.range(1.5, 2.6), r.range(10, 14)]), hp = (x, z) => { let y = 1.0 * roll(x, z, k0 + 2); for (const [a, b, h, R] of hill) { const d = Math.hypot(x - a, z - b) / R; if (d < 1) y += h * (1 - ss(0, 1, d)); } return y * ss(13, 24, z) * (1 - ss(zs - 9, zs + 2, z)); };
      const field = add({ id: 'field', f: (x, z) => Math.min(z - 10.5, D - 10 - z, x - 6 - 2.4 * NA(z * 0.09, k0) * 2 + 0.9 * wob(x, z, k0 + 1), W - 6 - x - 2.4 * NA(z * 0.09, k0 + 7) * 2 + 0.9 * wob(x, z, k0 + 6), cut(x, z)), h: hp }); P.field = true; P.cut = cut;
      const hz = [[24, 48], [64, 48], [22, 24], [66, 24]], a = r.int(0, 1), b = r.int(2, 3); for (const [i, t] of [[a, 'hut'], [b, 'cairn'], [1 - a, 'cairn']]) { const [x, z] = hz[i]; const rs = Math.sign(x - cx); level(field, t === 'hut' ? x + rs * 3.6 : x, z, t === 'hut' ? 8.6 : 2.2); (t === 'hut' ? P.huts : P.cairns).push({ x, z, y: field.h(x, z), rs, s: 1.1 }); }
      const xs = r.shuffle([r.range(15, 20), r.range(40, 48), r.range(68, 73)]), x2 = r.shuffle([r.range(15, 20), r.range(40, 48), r.range(68, 73)]);
      C.forEach((c, i) => { const q = i ? x2 : xs; for (let j = 0; j < 3; j++) { const x = q[j], z = zc(c, x), a = { h: hp, f: (u, v) => (v < z ? field.f(u, v) : -1) }, b = { h: hp, f: (u, v) => (v > z ? field.f(u, v) : -1) }; if (j < 2) { const F1 = { base: field, get h() { return field.h; }, set h(v) { field.h = v; }, f: a.f }, F2 = { base: field, get h() { return field.h; }, set h(v) { field.h = v; }, f: b.f }; span('z', F1, F2, x, z - 6, z + 6); } else { const wd = r.range(2.3, 3.0), z0 = z - 6, z1 = z + 6; add({ id: 'plug', mk: r.chance(0.5) ? 2 : 0, f: (u, v) => Math.min(wd - Math.abs(u - x) + 0.5 * wob(u, v, k0 + 21 + i), v - z0, z1 - v), h: (u, v) => field.h(u, v) }); P.keep.push([x, z, 4]); } } });
    } else {
      const sx = r.chance(0.5) ? 1 : -1, tx = cx + sx * r.range(9, 12), tz = r.range(45, 49);
      const low = add({ id: 'low', f: (x, z) => Math.min(z - 10.5, D - 10 - z, (sx > 0 ? x - 26 : x - 5) + 1.6 * nz2(z * 0.1, k0) + 0.9 * wob(x, z, k0 + 1), (sx > 0 ? W - 5 - x : W - 26 - x) + 1.6 * nz2(z * 0.1, k0 + 7) + 0.9 * wob(x, z, k0 + 6)), h: (x, z) => 0.8 * roll(x, z, k0 + 2) * ss(13, 24, z) * (1 - ss(zs - 9, zs + 2, z)) });
      // (a pillar of rock apart on the other side, over its own drop)
      const far = shelf('far', cx - sx * r.range(31.8, 32.4), tz + r.range(-0.8, 0.8), 9.6, r.range(16, 18), r.range(2.2, 3.4), 0.6, 13);
      const t1 = shelf('mid', tx, tz, r.range(16.8, 18.2), r.range(17.2, 18.6), 3.5, 0.35, 17), t2 = shelf('top', tx + sx * r.range(0.5, 2.5), tz + r.range(-0.8, 0.8), r.range(9.2, 9.9), r.range(8.4, 8.9), 6.6, 0.0, 23); level(t1, t1.x, t1.z, 12);
      neck('z', low, t1, t1.x - sx * 6, 20, t1.z, 3.0, 41); neck('z', low, t1, t1.x + sx * 5, D - 22, t1.z, 3.0, 43); neck('x', low, t1, t1.z + r.range(-1, 1), sx > 0 ? 28 : W - 28, t1.x, 2.8, 45);
      neck('z', t1, t2, t2.x - sx * 3.6, t1.z - 15, t2.z, 2.5, 47); neck('z', t1, t2, t2.x + sx * 2.6, t1.z + 15, t2.z, 2.5, 49);
      span('x', far, low, far.z + r.range(6.8, 8), far.x, sx > 0 ? 34 : W - 34); span('x', far, low, far.z - r.range(6.8, 8), far.x, sx > 0 ? 34 : W - 34); neck('z', north, far, far.x + sx * 1, 9, far.z, 3.0, 51); neck('z', far, south, cx - sx * 25.5, far.z + 4, D - 7, 3.0, 53);
      P.huts.push({ x: t2.x - sx * 1.2, z: t2.z, y: 6.6, rs: sx, ramp: false }); level(far, far.x, far.z, 2.2); P.cairns.push({ x: far.x, z: far.z, y: far.h(far.x, far.z), s: 1.15 });
    }
    P.bridges = P.bridges.map((b) => ({ ax: b.ax, u0: b.u0, u1: b.u1, c: b.c, h0: b.h0 + 0.02, h1: b.h1 + 0.02 })); return P;
  }

  // the routes of foes on foot: from one square metre of the ground to the next only where the floor goes on between their middles. A strip of
  // nothing a hand wide beside a bridge's side was a way by the map, and no foe stepped over it (World.edgeSafe): it stood there for good.
  // Nor onto a bridge from its side, past the post at its end: there is room there for a hound, for a brute none
  function voidSteps(w) {
    const own = w.navEdges, D4 = [[1, 0, -1], [3, -1, 0], [4, 1, 0], [6, 0, 1]], D8 = [...D4, [0, -1, -1], [2, 1, -1], [5, -1, 1], [7, 1, 1]];   // (the bits of World's DIRS: straight, then aslant)
    // (in sight over a cleft is not on the way to you: who walks goes round by the bridge. It stood at the edge. Not for one over the drop itself)
    const bars = w.barsBetween; w.barsBetween = function (a, b) {
      if (bars.call(this, a, b)) return true; const q0 = this.navIdx(b.x, b.z, b.y); if (q0 < 0 || this.nf[q0] === -Infinity) return false;
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz), n = Math.ceil(l / 0.3); let run = 0;
      for (let i = 1; i < n; i++) { const q = this.navIdx(a.x + dx * i / n, a.z + dz * i / n, a.y); if (q >= 0 && this.nf[q] === -Infinity) { if ((run += l / n) > 1.2) return true; } else run = 0; }
      return false;
    };
    w.navEdges = function (ax, az, bx, bz) {
      own.call(this, ax, az, bx, bz); const W = this.Wn, nook = this.spNook = this.spNook || new Map(), shut = (b) => { let v = nook.get(b); if (v === undefined) nook.set(b, v = !this.leadsOut(b)); return v; };
      const posts = []; for (const q of this.spBridges || []) for (const e of [0, 1]) for (const s of [-1, 1]) { const u = (e ? q.u1 : q.u0) + (e ? -1 : 1) * Math.sign(q.u1 - q.u0) * 0.15, v = q.c + s * (BHW + 0.14); posts.push(q.ax === 'x' ? [u, v] : [v, u]); }
      for (let z = Math.max(0, az); z <= Math.min(this.Dn - 1, bz); z++) for (let x = Math.max(0, ax); x <= Math.min(W - 1, bx); x++) {
        const i = z * W + x, f = this.nf[i]; if (f === -Infinity || this.nb[i]) continue;
        // (nor down into a nook of a square metre it would not find its way out of)
        for (const [d, dx, dz] of D8) { const xx = x + dx, zz = z + dz, b = zz * W + xx; if (xx >= 0 && zz >= 0 && xx < W && zz < this.Dn && !this.nb[b] && this.nf[b] > -50 && this.nf[b] < f - 0.8 && shut(b)) this.nfe[i] |= 1 << d; }
        // (nor with a shoulder against the post of a bridge)
        const X = x - this.xo + 0.5, Z = z - this.zo + 0.5;
        for (const q of posts) { const px = q[0] - X, pz = q[1] - Z; if (Math.abs(px) < 1.5 && Math.abs(pz) < 1.5) for (const [d, dx, dz] of D8) { const t = cl((px * dx + pz * dz) / (dx * dx + dz * dz), 0, 1); if (Math.hypot(px - dx * t, pz - dz * t) < 0.45) this.nfe[i] |= 1 << d; } }
        if (!this.nearVoid(i)) continue;
        for (const [d, dx, dz] of D4) {
          const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx >= W || zz >= this.Dn) continue; const b = zz * W + xx; if (this.nf[b] === -Infinity || this.nb[b]) continue;
          for (let t = 0.1; t < 1; t += 0.2) { const px = X + dx * t, pz = Z + dz * t; if (this.openVoid(px, f, pz) && !(Math.abs(this.floorBelow(px + dx * 0.3, f + 0.85, pz + dz * 0.3) - f) < 0.85)) { this.nfe[i] |= 1 << d; break; } }
          for (const q of this.spBridges || []) { const B = q.ax === 'x'; if (B ? dx : dz) continue; const u = B ? X : Z, v = (B ? Z : X) - q.c, v1 = v + dx + dz; if (u < Math.min(q.u0, q.u1) || u > Math.max(q.u0, q.u1)) continue; if ((v - BHW) * (v1 - BHW) < 0 || (v + BHW) * (v1 + BHW) < 0) this.nfe[i] |= 1 << d; }
        }
      }
    };
  }
  function genSnow(area, seed, extraChests, gateN, kind) {
    hooks();
    const rng = new G.RNG(seed), layout = F.pickLayout(rng, 'snowpeak', SP.LAYOUTS), W = 88, D = 98 + rng.int(0, 3), gxs = LG.gateXs(W, gateN || 1);
    const w = new G.World(W, D, 'snowpeak'); voidSteps(w); mats(w); const K = kit(w); blow(w, rng, 1);
    w._fmask = new Uint8Array(W * D).fill(1); w._floorDone = {}; w.platTops = []; w._dressed = true; w.layout = layout; w.navLayers = 2; w.noRim = true; w.killY = KILL;
    const occ = H.Occ(W, D); FB.reserve(occ, W, D, gateN);
    const P = plan(rng, layout, W, D); w.spPlan = P; bounds(w, rng, W, D, gxs, { gates: gateN, lo: -24, sw: 30 });
    // (where the snow is blown off the rock, where ice lies open)
    const pk = rng.fork('paint').range(0, 50), paint = (p, x, z) => { const n = NA(x * 0.13 + pk, z * 0.13) + 0.22 * NB(x * 0.5, z * 0.5 + pk), e = z < 15 || z > D - 17 ? 0.25 : 0; return p === 1 ? (n - 0.98 - e) * 6 : (NB(x * 0.10 - pk, z * 0.10) + 0.15 * NA(x * 0.6, z * 0.6) - 0.97 - e) * 6; };
    const A = land(w, W, D, P.S, { paint }); w.spLand = A;
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { if (!A.whole(x + 0.5, z + 0.5)) occ.mark(x, z, x + 1, z + 1, 2); } for (const [x, z, r] of P.keep) occ.mark(x - r, z - r, x + r, z + r, 2); for (const s of P.S) if (s.way) occ.mark(...s.way, 2);
    P.bridges.forEach((b, i) => { bridge(w, b.ax, b.u0, b.u1, b.c, b.h0, b.h1, i * 7 + seed % 50); const X = b.ax === 'x', lo = Math.min(b.u0, b.u1) - 1, hi = Math.max(b.u0, b.u1) + 1; occ.mark(X ? lo : b.c - 2, X ? b.c - 2 : lo, X ? hi : b.c + 2, X ? b.c + 2 : hi, 2); });
    for (const q of P.huts) { const hw = 3.5, hd = 3.1, rs = q.rs; hut(w, q.x, q.z, q.y, hw, hd, rs, seed % 91 + 3); w.platTops.push({ x0: rs < 0 ? q.x - hw - 0.3 : q.x + 0.3, x1: rs < 0 ? q.x - 0.3 : q.x + hw + 0.3, z0: q.z - hd, z1: q.z + hd, y: q.y + 3.37, cx: q.x + rs * hw * 0.5, cz: q.z });
      // (snow blown up against the wall under its roof, to the roof: the way onto it)
      const e = q.x + rs * (hw + 0.45), L = q.ramp === false ? 0 : 7.5; if (L && A.h(e + rs * 6.5, q.z) !== null) { const y = q.y, x0 = Math.min(e, e + rs * L), x1 = Math.max(e, e + rs * L), g = A.h(e + rs * L * 0.95, q.z); mound(w, x0, q.z - 2.1, x1, q.z + 2.1, y, (u, v) => { const t = rs > 0 ? u : 1 - u, s = Math.abs(v - 0.5) * 2; return Math.max(0, 3.34 * (1 - t) - (1 - t) * 0.4 * ss(0.62, 1, s)); }); void g; occ.mark(x0, q.z - 3, x1, q.z + 3); } else w.platTops.pop();
      occ.mark(q.x - hw - 1.4, q.z - hd - 2.2, q.x + hw + 1.4, q.z + hd + 2.2); }
    for (const q of P.cairns) { cairn(w, q.x, q.z, q.y, q.s, A, 7); occ.mark(q.x - 2.2, q.z - 2.2, q.x + 2.2, q.z + 2.2); }
    between(w, rng.fork('between'), occ, A, P, { W, D, layout, gxs });
    trail(w, A, W, D, gxs, occ);
    beyond(w, W, D); drift(w, 0, 0, W, D, (x, z) => A.h(x, z), 1); K.flush();
    w.fireRects = w.fireRects || [];
    if (G.Fields) G.Fields.place(w, rng, occ, W, D, area);
    if (G.Graves) G.Graves.scatter(w, rng, occ, W, D, 1);
    H.placeChests(w, rng, occ, LG.chestCount(rng, area, kind, extraChests), area);
    w.miniSlots = [-6, -2, 2].map((dx) => ({ x: W / 2 + dx, y: 1.15, z: 12, face: 1 })); w.miniHeal = V(W / 2 + 6, 0, 12);
    w.spawn = { x: W / 2, y: 0, z: D - 4.5, yaw: 0 };
    w.noShrineAt = (x, z) => z < 22 && w.exits.some((e) => Math.abs(x - e.x) < 9);   // (it would stand between you and the gate)
    spawnOnGround(w, A);
    return w;
  }
  // foes come in on firm ground, a step from its edge, clear of what stands on it
  function spawnOnGround(ww, A) {
    const R = 0.5, ok = (w, x, y, z) => w.boxFree(x - R, y + 0.5, z - R, x + R, y + 1.9, z + R) && Math.abs(w.floorBelow(x, y + 0.5, z) - y) < 0.2 && (!A || (A.whole(x + 1.1, z) && A.whole(x - 1.1, z) && A.whole(x, z + 1.1) && A.whole(x, z - 1.1))), base = ww.randomOpenCell;
    ww.randomOpenCell = function (rng, filter) { return base.call(this, rng, (x, z, i) => (!filter || filter(x, z, i)) && this.nf[i] > -2 && ok(this, x, this.nf[i], z)); };
    ww.spawnClear = (x, y, z) => ok(ww, x, y, z);
  }
  // ---- what stands between: rock, ice, banks of snow, low walls, sleds; what breaks; poles along the ways
  function between(w, rng, occ, A, P, o) {
    const { W, D, gxs } = o, PR = G.Props, K = kit(w), sd = (x, z) => Math.round(x * 13 + z * 29);
    const spot = (x0, z0, x1, z1, g, tol) => { if (!occ.free(x0 - g, z0 - g, x1 + g, z1 + g)) return null; let lo = 99, hi = -99; for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) { const h = A.h(lerp(x0, x1, i / 2), lerp(z0, z1, j / 2)); if (h === null) return null; lo = Math.min(lo, h); hi = Math.max(hi, h); } return hi - lo > tol ? null : lo; };
    // (from the way in to each gate: nothing tall in the line of the eye)
    const seen = (x, z, R) => z > 26 && gxs.some((g) => { const t = (D - 5 - z) / (D - 6); return Math.abs(x - lerp(W / 2, g, t)) < R + 1.6; });
    const tries = (n, most, fn) => { let k = 0; for (let t = 0; t < n && k < most; t++) { const x = Math.round(rng.range(3, W - 3) * 2) / 2, z = Math.round(rng.range(16.5, D - 8) * 2) / 2; if (fn(x, z)) k++; } return k; };
    tries(260, 9, (x, z) => { const R = rng.range(1.5, 2.3), y = seen(x, z, R) ? null : spot(x - R, z - R, x + R, z + R, 1.5, 0.9); if (y === null) return false; occ.mark(x - R * 1.1, z - R * 1.1, x + R * 1.1, z + R * 1.1); rock(w, x, z, y, R, R * rng.range(1.5, 2.1), sd(x, z)); return true; });
    tries(260, 9, (x, z) => { if (z > D - 27 && seen(x, z, 2.4)) return false; const X = Math.abs(w.wind.x) > 0.5 ? rng.chance(0.25) : rng.chance(0.75), L = rng.range(4.5, 7.5), B = rng.range(1.9, 2.5), hx = X ? L / 2 : B / 2, hz = X ? B / 2 : L / 2, y = spot(x - hx, z - hz, x + hx, z + hz, 1.3, 0.45); if (y === null) return false; occ.mark(x - hx, z - hz, x + hx, z + hz); bank(w, x, z, y, L, B, rng.range(1.15, 1.6), X ? 'x' : 'z', sd(x, z) % 19); return true; });
    tries(240, 7, (x, z) => { const R = rng.range(0.9, 1.3), y = seen(x, z, R) ? null : spot(x - R, z - R, x + R, z + R, 1.3, 0.5); if (y === null) return false; occ.mark(x - R * 1.2, z - R * 1.2, x + R * 1.2, z + R * 1.2); blades(w, x, z, y, R, rng.range(2.4, 3.8), sd(x, z)); return true; });
    tries(240, 14, (x, z) => { const R = rng.range(0.7, 1.15), y = spot(x - R, z - R, x + R, z + R, 1.2, 0.5); if (y === null) return false; occ.mark(x - R, z - R, x + R, z + R); rock(w, x, z, y, R, R * rng.range(1.0, 1.45), sd(x, z)); return true; });
    // (what is left of a wall: dry stone, breast high, stepped down at one end)
    tries(160, 4, (x, z) => { const X = rng.chance(0.5), L = rng.range(3.5, 5.5), hx = X ? L / 2 : 0.4, hz = X ? 0.4 : L / 2, y = spot(x - hx, z - hz, x + hx, z + hz, 1.4, 0.3); if (y === null) return false; occ.mark(x - hx, z - hz, x + hx, z + hz); const n = 4, e = rng.chance(0.5); for (let i = 0; i < n; i++) { const t = (e ? i : n - 1 - i), h = [1.25, 1.25, 1.05, 0.6][t], a = (X ? x : z) - L / 2 + L * i / n, b = a + L / n, q = X ? [a, z - 0.36, b, z + 0.36] : [x - 0.36, a, x + 0.36, b]; both(w, 'spWall', q[0], y - 0.3, q[1], q[2], y + h, q[3], { uv: 2.4, c: [1, 1, 1.02], sk: '' }); K.draw(() => K.box('spSnow', q[0] - 0.02, y + h - 0.01, q[1] - 0.02, q[2] + 0.02, y + h + 0.07, q[3] + 0.02, { c: [1, 1, 1], uv: 5, g: 0 })); } return true; });
    tries(100, 3, (x, z) => { const X = rng.chance(0.5), hx = X ? 1.1 : 0.5, hz = X ? 0.5 : 1.1, y = spot(x - hx, z - hz, x + hx, z + hz, 1.1, 0.2); if (y === null) return false; occ.mark(x - hx, z - hz, x + hx, z + hz); sled(w, x, z, y, X ? 'x' : 'z', sd(x, z) % 23); return true; });
    // (each in the middle of its square metre: beside one a hand's breadth off it, a foe that had climbed it stood there for good)
    let nx = 0; tries(260, 18, (x, z) => { x = Math.floor(x) + 0.5; z = Math.floor(z) + 0.5; const y = spot(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 0.7, 0.16); if (y === null) return false; const k = rng.next(); if (k < 0.58) PR.crate(w, x, z, y, rng); else if (k < 0.78 && nx < 4) { PR.barrel(w, x, z, y, rng, rng.chance(0.6)); nx++; } else PR.urn(w, x, z, y, rng); occ.mark(x - 0.5, z - 0.5, x + 0.5, z + 0.5); return true; });
    // lamps where one comes in and before the gates; poles with a strip of cloth by either end of a bridge and along the edges
    for (const s of [-1, 1]) lantern(w, W / 2 + s * 5.6, 0, D - 9, 1.05); for (let i = 0; i + 1 < gxs.length; i++) lantern(w, (gxs[i] + gxs[i + 1]) / 2, 0, 5.2, 1.05); if (gxs.length === 1) for (const s of [-1, 1]) lantern(w, gxs[0] + s * 7.6, 0, 4.8, 1.05);
    for (const b of P.bridges) for (const e of [0, 1]) { const u = (e ? b.u1 : b.u0) + (e ? 1 : -1) * Math.sign(b.u1 - b.u0) * 2.0, v = b.c + (e ? 1 : -1) * 3.5, x = b.ax === 'x' ? u : v, z = b.ax === 'x' ? v : u, h = A.h(x, z); if (h !== null && e === 0 && A.whole(x + 0.4, z) && A.whole(x - 0.4, z) && A.whole(x, z + 0.4) && A.whole(x, z - 0.4)) lantern(w, x, h - 0.03, z, 0.95); }
    let m = 0; for (let t = 0; t < 400 && m < 26; t++) { const x = rng.range(3, W - 3), z = rng.range(16, D - 10), h = A.h(x, z); if (h === null || !occ.free(x - 0.4, z - 0.4, x + 0.4, z + 0.4)) continue; const near = [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].some(([a, b]) => A.h(x + a, z + b) === null); if (!near && hsh(x, z, 80) > 0.12) continue; marker(w, x, z, h, rng.range(1.9, 2.5)); occ.mark(x - 3, z - 3, x + 3, z + 3, 0 || occ.a[Math.floor(z) * W + Math.floor(x)]); m++; }
    // small stones about, half in the snow: nobody is stopped by them
    K.draw(() => { for (let i = 0; i < 420; i++) { const x = 2 + hsh(i, 5, 81) * (W - 4), z = 2 + hsh(7, i, 82) * (D - 4), h = A.h(x, z), r = 0.06 + 0.16 * Math.pow(hsh(i, 9, 83), 2); if (h === null || NA(x * 0.2, z * 0.2) < 0.45) continue; K.box('spRock', -r, -r * 0.6, -r * 0.8, r, r * 0.6, r * 0.8, { c: mul([1, 1, 1], 0.75 + 0.5 * hsh(i, 3, 84)), uv: 2, g: 0, st: 3 }, MM(x, h + r * 0.2, z, hsh(i, 1, 85) - 0.5, i, hsh(i, 2, 86) - 0.5)); } });
  }
  // the way on foot from the start to each gate, marked by poles with a red cloth, a small lamp on every other (nobody is stopped by them;
  // the orange ones stand along the edges)
  function trail(w, A, W, D, gxs, occ) {
    const n = W * D, H1 = new Float32Array(n).fill(-99), K = kit(w), at = [];
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const x = i + 0.5, z = j + 0.5, h = A.h(x, z); if (h !== null && A.whole(x, z) && w.boxFree(x - 0.45, h + 0.6, z - 0.45, x + 0.45, h + 1.8, z + 0.45)) H1[j * W + i] = h; }
    for (const b of w.spBridges || []) { const X = b.ax === 'x', lo = Math.min(b.u0, b.u1), hi = Math.max(b.u0, b.u1); for (let u = Math.ceil(lo); u <= Math.floor(hi); u++) for (const v of [-0.6, 0.6]) { const i = Math.floor(X ? u : b.c + v), j = Math.floor(X ? b.c + v : u); if (i >= 0 && j >= 0 && i < W && j < D) H1[j * W + i] = b.h(Math.abs(u - b.u0) / b.L); } }
    // (how far each cell lies from the start, by rounds: a climb counts double)
    const C = new Float32Array(n).fill(1e9), from = new Int32Array(n).fill(-1), s0 = Math.floor(D - 6) * W + Math.floor(W / 2); C[s0] = 0; let front = [s0];
    while (front.length) { const nx = []; for (const c of front) { const i = c % W, j = (c / W) | 0; for (const [a, b, l] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41]]) { const u = i + a, v = j + b, q = v * W + u; if (u < 1 || v < 1 || u >= W - 1 || v >= D - 1 || H1[q] < -90) continue; const dh = Math.abs(H1[q] - H1[c]), t = C[c] + l + dh * 2; if (dh > 0.75 * l || t >= C[q] - 1e-4) continue; C[q] = t; from[q] = c; nx.push(q); } } front = nx; }
    let k = 0; for (const g of gxs) {
      let c = 4 * W + Math.floor(g); if (from[c] < 0) continue; const L = []; for (let m = 0; c >= 0 && m < n; m++) { L.push([c % W + 0.5, ((c / W) | 0) + 0.5]); c = from[c]; }
      L.reverse(); for (let i = 8, side = 1; i < L.length - 6; i += 8, side = -side) {
        const p = L[i - 2], q = L[i + 2], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l; if (at.some((e) => Math.hypot(e[0] - L[i][0], e[1] - L[i][1]) < 5.5)) continue;
        for (const s of [side * 1.9, -side * 1.9, side * 2.6, -side * 2.6]) { const x = L[i][0] - dz * s, z = L[i][1] + dx * s, h = A.h(x, z); if (h === null || !A.whole(x, z) || !w.boxFree(x - 0.25, h + 0.3, z - 0.25, x + 0.25, h + 3, z + 0.25)) continue; way(w, K, x, h, z, k++ % 2 === 0); at.push([x, z]); occ.mark(x - 0.3, z - 0.3, x + 0.3, z + 0.3); break; }
      }
    }
    w.spTrail = at;
  }
  function way(w, K, x, y, z, lamp) {
    const a = (hsh(x, z, 90) - 0.5) * 0.12, b = (hsh(z, x, 91) - 0.5) * 0.12, h = 3.0; K.draw(() => { K.pipe('spWood', [[x, y - 0.3, z, 0.05], [x + a, y + h, z + b, 0.038]], 6, [0.8, 0.72, 0.64], {}); if (lamp) { const q = [x + a * 0.6, y + 1.85, z + b * 0.6]; K.box('spGlow', q[0] - 0.09, q[1], q[2] - 0.09, q[0] + 0.09, q[1] + 0.2, q[2] + 0.09, { c: [2.3, 1.3, 0.5], raw: true, g: 0 }); for (const v of [-0.04, 0.2]) K.box('spIron', q[0] - 0.12, q[1] + v, q[2] - 0.12, q[0] + 0.12, q[1] + v + 0.04, q[2] + 0.12, { c: [0.7, 0.7, 0.7], g: 0 }); K.halo(q[0], q[1] + 0.1, q[2] + 0.13, [0, 0, 1], 0.6, WARM, 0.3); } }); flag(w, x + a, y + h - 0.03, z + b, 1.25, 0.46, RED, 0.5);
  }
  F.gen.snowpeak = genSnow;

  // ================================================================ the other places of a run through this field
  const flatGround = (w, W, D) => { const K = kit(w), c = w.addCollider(0, -14, 0, W, 0, D, { surf: 'dirt' }); c.vis = true; c.noFire = true; c.mk = 'spSnow'; K.draw(() => { const s = 1.5, nx = Math.ceil(W / s), nz = Math.ceil(D / s); K.skin('spSnow', nx, nz, (i, j) => { const x = W * i / nx, z = D * j / nz, e = Math.min(1, Math.min(x, z, W - x, D - z) / 3); return [x, 0.035 * nz2(x * 0.4, z * 0.4) * e - 0.012, z]; }, { flip: true, uv: (i, j, x, y, z) => [x / 5, -z / 5], c: (i, j, x, y, z) => { const v = nz2(x * 0.11, z * 0.11), u = nz2(x * 0.5 + 7, z * 0.5), k = 0.95 + 0.07 * v + 0.03 * u; return [k * (1 + 0.02 * v), k, k * (1.01 - 0.015 * v)]; } }); }); };
  // ---- the merchant's place and the rooms (LG.shop, LG.room: what stands in them is theirs): a hollow in the rock, open to the sky
  function roomShell(w0, rng, RW0, RD, o) {
    const gxs = LG.gateXs(RW0, o.gates || 1), K = kit(w0); mats(w0); w0._dressed = true; blow(w0, rng, 0);
    bounds(w0, rng, RW0, RD, gxs, { gates: o.gates, side: true, most: 1.2 }); flatGround(w0, RW0, RD);
    for (const [x, z, R] of [[2.6, RD * 0.36, 1.5], [RW0 - 2.5, RD * 0.66, 1.6]]) rock(w0, x, z, 0, R, R * 2.1, Math.round(x * 7 + z * 11));
    blades(w0, 2.3, RD * 0.80, 0, 0.9, 2.8, 5); blades(w0, RW0 - 2.3, RD * 0.22, 0, 0.9, 2.6, 9);
    for (const [x, z] of [[2.0, RD * 0.62], [RW0 - 2.0, RD * 0.38]]) lantern(w0, x, 0, z, 1.1);
    cloths(w0, [0.6, 7.4, RD * 0.45], [RW0 - 0.6, 7.8, RD * 0.40], 1.1); cloths(w0, [RW0 - 0.6, 7.2, RD * 0.72], [0.6, 7.6, RD * 0.66], 1.0);
    beyond(w0, RW0, RD, { sea: false }); drift(w0, 0.5, 0.5, RW0 - 0.5, RD - 0.5, () => 0, 0.5); K.flush();
    for (const [x, z] of [[0.28, 0.4], [0.72, 0.4], [0.5, 0.7]]) w0.addLight(RW0 * x, 5.2, RD * z, { flame: 0, emit: false, steady: true, intensity: 5, range: 15, color: '#ffe0c0', prio: 1.2 });
  }

  // ---- the way to the guardian: a cleft 11 m wide in the rock, a bay for the merchant half way; at its end a wall across it, a door of
  // timber slides aside. The guardian's place: a round of snow with nothing in its middle, eight stacks of rock and ice about it
  const GATE = 3.2, RHW = 5.5;
  F.SHELL.snowpeak = Object.assign({}, F.SHELL.hall, {
    outdoor: true, wallH: 12, shafts: false, perim: () => ({}),
    ring(w0, rng, RW0, AD) {
      const g = w0.exits.map((e) => e.x); wallOf(w0, 'N', RW0, w0.D, 0, RW0, { capA: true, capB: true, doors: g, most: 1.3 }); for (const v of g) bay(w0, v, 0, 1, 24, 2.5);
      for (const s of ['W', 'E']) wallOf(w0, s, RW0, w0.D, 0, AD, {});
    },
    road(w0, rng, RW0, AD, RD) {
      const cx = RW0 / 2, gz0 = AD, gz1 = AD + 3, nz = gz1 + Math.round((RD - gz1) * 0.5), K = kit(w0), xw = cx - RHW, xe = cx + RHW, xb = xw - 6;
      wallOf(w0, 'E', RW0, w0.D, gz1, RD, { at: xe, back: RW0, most: 0.9 }); wallOf(w0, 'W', RW0, w0.D, gz1, nz - 5, { at: xw, back: 0, most: 0.9 }); wallOf(w0, 'W', RW0, w0.D, nz + 5, RD, { at: xw, back: 0, most: 0.9 }); wallOf(w0, 'W', RW0, w0.D, nz - 5, nz + 5, { at: xb, back: 0, most: 0.35 });
      wallOf(w0, 'N', RW0, w0.D, xb - 0.2, xw, { at: nz - 5, back: nz - 8, most: 0.2 }); wallOf(w0, 'S', RW0, w0.D, xb - 0.2, xw, { at: nz + 5, back: nz + 8, most: 0.2 });
      w0.skyCap(0, 24, gz1, xb, RD); w0.skyCap(xb, 24, gz1, xw, nz - 5); w0.skyCap(xb, 24, nz + 5, xw, RD); w0.skyCap(xe, 24, gz1, RW0, RD);
      bay(w0, cx, RD, -1, 24, 4.6); for (const s of [-1, 1]) wallOf(w0, 'S', RW0, w0.D, s < 0 ? xw - 1 : cx + BAY_W, s < 0 ? cx - BAY_W : xe + 1, { capA: true, capB: true, most: 0.1 }); stop(w0, 0, 0, RD - 0.01, xw, 24, RD + 3); stop(w0, xe, 0, RD - 0.01, RW0, 24, RD + 3); stop(w0, cx - 4.6, w0.arrCove ? 8.4 : 6, RD, cx + 4.6, 24, RD + 3).navIgnore = true;
      K.emit(xw - 1.5, 4.2, nz, [1, 0.94, 0.84], 1.5, 8); w0.addLight(xw - 1.6, 4.0, nz, { flame: 0, emit: false, steady: true, intensity: 11, range: 12, color: '#ffc890', prio: 1.2 }); for (let z = RD - 10; z > gz1 + 4; z -= 11) K.emit(cx, 5, z, [1, 0.95, 0.88], 0.45, 7);
      // the wall across, the door in it
      const dh = 4.2, HW = 24, rt = [0.95, 0.9, 0.84], tm = [0.66, 0.65, 0.63]; for (const [a, b] of [[0, cx - GATE], [cx + GATE, RW0]]) stop(w0, a, 0, gz0, b, HW, gz1); stop(w0, cx - GATE, dh, gz0, cx + GATE, HW, gz1).navIgnore = true; w0.skyCap(0, HW, gz0, RW0, gz1);
      wallOf(w0, 'S', RW0, w0.D, 0, cx - BAY_W, { at: gz0, back: gz1, capA: true }); wallOf(w0, 'S', RW0, w0.D, cx + BAY_W, RW0, { at: gz0, back: gz1, capB: true });
      for (const z of [gz0 - 1.8, gz1 + 1.8]) for (const s of [-1, 1]) K.emit(cx + s * 3.6, 3, z, [1, 0.6, 0.28], 1.1, 4.5);
      K.draw(() => {
        for (const [z, n] of [[gz0, -1], [gz1, 1]]) { const q = n > 0 ? RHW + 0.2 : BAY_W + 0.3, f = (x0, x1, y0, y1) => K.face('spBare', n > 0 ? [x0, y0, z] : [x1, y0, z], [n > 0 ? x1 - x0 : x0 - x1, 0, 0], [0, y1 - y0, 0], [0, 0, n], [x0 / 4, y0 / 4, x1 / 4, y1 / 4], rt, { g0: 0.3 }); f(cx - q, cx - GATE, 0, 15); f(cx + GATE, cx + q, 0, 15); f(cx - GATE, cx + GATE, dh, 15);
          const Zb = (a, b) => [Math.min(z + n * a, z + n * b), Math.max(z + n * a, z + n * b)], zb = Zb(0, 0.24), zg = Zb(0.24, 0.5); for (const s of [-1, 1]) { K.box('spWood', Math.min(cx + s * GATE, cx + s * (GATE + 0.55)), 0, zb[0], Math.max(cx + s * GATE, cx + s * (GATE + 0.55)), dh + 0.1, zb[1], { c: tm }); K.box('spGlow', cx + s * (GATE + 0.28) - 0.13, 2.6, zg[0], cx + s * (GATE + 0.28) + 0.13, 3.0, zg[1], { c: [2.3, 1.3, 0.55], raw: true, g: 0 }); K.box('spWood', cx + s * (GATE + 0.28) - 0.18, 3.0, zg[0] - 0.02, cx + s * (GATE + 0.28) + 0.18, 3.08, zg[1] + 0.02, { c: [0.35, 0.3, 0.25], g: 0 }); } K.box('spWood', cx - GATE - 0.9, dh + 0.1, zb[0], cx + GATE + 0.9, dh + 0.75, zb[1], { c: mul(tm, 1.1), g: 0 });
for (const s of [-1, 1]) { const u = cx + s * (GATE + 1.35); for (let k = 0; k < 1; k++) K.skin('spCloth', 4, 6, (i, jj) => [u - 0.5 + i * 0.25, dh + 0.6 - jj / 6 * 2.6 - (jj === 6 ? [0, 0.16, 0.34, 0.16, 0][i] : 0), z + n * (0.3 + 0.04 * Math.sin(i * 2 + jj))], { flip: n > 0, uv: (i, jj) => [i * 0.25, jj * 0.4], c: [0.92, 0.17, 0.10] }); } K.box('spSnow', cx - GATE - 0.92, dh + 0.74, zb[0] - 0.02, cx + GATE + 0.92, dh + 0.84, zb[1] + 0.02, { c: [1, 1, 1], uv: 5, g: 0 }); }
        for (const s of [-1, 1]) K.face('spBare', [cx + s * GATE, 0, gz0], [0, 0, 3], [0, dh, 0], [-s, 0, 0], [0, 0, 0.75, 1.05], mul(rt, 0.9)); K.face('spBare', [cx - GATE, dh, gz0], [2 * GATE, 0, 0], [0, 0, 3], [0, -1, 0], [0, 0, 1.6, 0.75], mul(rt, 0.7));
      });
      const col = w0.addCollider(cx - GATE, 0, gz0 + 1.2, cx + GATE, dh, gz1 - 0.6, { surf: 'wood' }); col.vis = true; col.noFire = true;
      const door = { x: cx, gate: GATE, dh, z: (gz0 + gz1) / 2 + 0.3, col, k: 0, mesh: null, state: 'closed' }; col.follow = () => door.mesh; w0.slideDoor = door; w0.bossGate = { x: cx, z0: gz0, z1: gz1, w: GATE * 2, pc: null, slide: door };
      w0.deferred.push((grp) => { const g = new THREE.Group(), B = new G.Batch(), L = K.light(cx, 2, gz1 + 1), bx = (mk, ...q) => { const c = q.pop(); T0.bxm(B, I4, mk, ...q, { uv: 2, tint: tin(c, L), g: 0 }); }, n = 11; for (let i = 0; i < n; i++) { const x = -GATE + i * 2 * GATE / n, q = 0.8 + 0.3 * hsh(i, 2, 110); bx('spWood', x + 0.01, 0, -0.38 + 0.03 * (i % 2), x + 2 * GATE / n - 0.01, dh, 0.38 + 0.03 * (i % 2), [0.6 * q, 0.58 * q, 0.55 * q]); } for (const s of [-1, 1]) for (const y of [0.7, 2, 3.4]) bx('spWood', -GATE, y, s > 0 ? 0.4 : -0.5, GATE, y + 0.26, s > 0 ? 0.5 : -0.4, [0.46, 0.39, 0.32]); for (const m of B.build(w0.mats, g, true, null)) m.receiveShadow = true; g.position.set(cx, 0, door.z); grp.add(g); door.mesh = g; });
      // along the path: lanterns by turns, stones and stumps by the walls, the middle always open
      const near = (z) => Math.abs(z - nz) < 7; let i = 0; for (let z = RD - 12; z > gz1 + 5; z -= 5.6, i++) { const s = i % 2 ? 1 : -1, k = hsh(z, i, 132), x = cx + s * (RHW - 1.25); if (near(z) && s < 0) continue; if (i % 2 === 0 || k < 0.4) lantern(w0, x, 0, z, 1.05); else if (k < 0.7) rock(w0, x, z, 0, 0.8, 1.0, i * 7); else blades(w0, x, z, 0, 0.62, 2.0, i * 5); }
      const bx = xb + 1.25; return { nz, side: -1, stands: [-3.2, -1.2, 0.8].map((dz) => [bx, nz + dz]), heal: [bx, nz + 3.6] };
    },
    dress(w0, rng, RW0, AD) {
      const K = kit(w0), cx = RW0 / 2, D = w0.D;
      for (let z = AD + 9, i = 0; z < D - 8; z += 9, i++) cloths(w0, [cx - RHW + 0.2, 7.5 + hsh(z, 1, 130), z], [cx + RHW - 0.2, 7.5 + hsh(z, 2, 130), z + 2 * (hsh(z, 3, 130) - 0.5)], 0.8);
      beyond(w0, RW0, D, { sea: false }); drift(w0, 0.5, 0.5, RW0 - 0.5, AD - 0.5, () => 0, 0.8); drift(w0, cx - RHW, AD + 3.5, cx + RHW, D - 0.5, () => 0, 0.5); K.flush();
      for (const [x, z] of [[cx - 12, 22], [cx + 12, 22], [cx - 12, 50], [cx + 12, 50], [cx, 36]]) w0.addLight(x, 7, z, { flame: 0, emit: false, steady: true, intensity: 7, range: 24, color: '#ffe2c0', prio: 1.1 });
    },
    text: { sub: '— 頂へ —', icon: '🏔️', obj: '山頂へ進め' },
  });
  // (half the wind there, across the place: with the guardian in the north or the south of you it helps to one side as much as it holds
  // to the other)
  SP.HALL_K = 0.5;
  // from the middle of the place (38, 36): [dx, dz, radius, height, ice]
  SP.STACKS = [[-16, -12, 1.45, 8.4, 0], [16, -12, 1.35, 7.0, 1], [-16, 11, 1.35, 6.6, 1], [16, 11, 1.45, 9.0, 0], [-7.5, -20, 1.3, 7.4, 1], [7.5, -20, 1.45, 9.2, 0], [-7.5, 20, 1.45, 8.8, 0], [7.5, 20, 1.3, 7.2, 1]];
  H.ARENA.snowpeak = function (w0, rng, RW0, AD, cx) {
    const cz = AD / 2 - 2;
    for (const [dx, dz, R, h, ice] of SP.STACKS) { const x = cx + dx, z = cz + dz; stack(w0, x, z, R, h, Math.round(dx * 3 + dz * 5 + 200), ice); w0.bossPillars.push(V(x, 0, z)); }
    for (const [dx, dz, L, ax] of [[-24, 0, 6, 'z'], [24, 1, 6, 'z'], [-11, 28, 6, 'x'], [12, 28, 5, 'x']]) bank(w0, cx + dx, cz + dz, 0, L, 2.1, 1.35, ax, Math.abs(dx));
    for (const [dx, dz, R] of [[-25, 20, 1.5], [25, -19, 1.5], [-24, -20, 1.3], [24, 21, 1.3]]) rock(w0, cx + dx, cz + dz, 0, R, R * 1.5, Math.round(dx * 3 + dz + 90));
    for (const [x, z] of [[3.2, 12], [RW0 - 3.2, 12], [3.2, 36], [RW0 - 3.2, 36], [3.2, 60], [RW0 - 3.2, 60], [cx - 6.5, AD - 4], [cx + 6.5, AD - 4]]) lantern(w0, x, 0, z, 1.2);
  };
  // a stack of rock (or of ice) that stands alone: near upright, R at its foot
  function stack(w, x, z, R, h, seed, ice) {
    const K = kit(w), f0 = rockFn(R * 1.12, h, seed, 0.30), f = (a, y) => f0(a, y) * (1 + 0.16 * Math.exp(-Math.max(0, y) * 1.6));
    const Y = [0, 0.7, 2, h * 0.5, h * 0.82, h * 0.94]; for (let k = 0; k + 1 < Y.length; k++) { const ym = (Y[k] + Y[k + 1]) / 2; raster(w, x - R * 1.5, z - R * 1.5, x + R * 1.5, z + R * 1.5, (px, pz) => Math.hypot(px - x, pz - z) <= f(Math.atan2(pz - z, px - x), ym), k ? Y[k] : -0.6, Y[k + 1], 'stone', 0.4); }
    K.draw(() => { const N = 34, ys = [-0.3, 0.1, 0.5, 1.1, 1.9, 2.9, 4, h * 0.6, h * 0.74, h * 0.86, h * 0.91, h * 0.95, h * 0.98, h].sort((a, b) => a - b); K.skin(ice ? 'spIce' : 'spRock', N, ys.length - 1, (i, j) => { const a = (i % N) / N * TAU, r = f(a, ys[j]); return [x + Math.cos(a) * r, ys[j], z + Math.sin(a) * r]; }, { wrap: true, uv: (i, j) => [i / N * Math.round(TAU * R / 3) , ys[j] / (ice ? 3 : 4)], c: (i, j, px, y) => (ice ? mix3([0.74, 0.9, 1.04], [1.14, 1.14, 1.12], y / h) : mul([1, 1, 1.02], 0.72 + 0.28 * ss(0, 1.2, y))) }); K.skin('spSnow', N, 3, (i, j) => { const a = (i % N) / N * TAU, r = f(a, 0.1) + [-0.1, 0.16, 0.5, 0.95][j]; return [x + Math.cos(a) * r, [0.34, 0.2, 0.06, -0.03][j], z + Math.sin(a) * r]; }, { flip: false, uv: (i, j, px, y, pz) => [px / 5, -pz / 5], c: [0.96, 0.97, 1] }); });
  }
  // (LG.boss in this field: the shared floor, walls, gates and dressing put aside for the time it is built)
  function bossHall(f0, self, args) {
    const fl = H.floors, pe = H.perimeter, ad = H.arenaDressing, st = LG.bossStyle;
    H.floors = (w0, W0) => { mats(w0); w0._dressed = true; w0._fmask.fill(1); blow(w0, new G.RNG((args[1] >>> 0) || 1), SP.HALL_K, true); flatGround(w0, W0, w0.D); };
    const own1 = function (w0, rng, W0, D0, o) { H.perimeter = pe; try { gates(w0, rng, W0, D0, 24, { gates: o.gates, noExits: o.noExits }); } finally { H.perimeter = own1; } };
    H.perimeter = own1; H.arenaDressing = noop; LG.bossStyle = function () { return Object.assign({}, st.apply(this, arguments), { arena: 'snowpeak' }); };
    try { return f0.apply(self, args); } finally { H.floors = fl; H.perimeter = pe; H.arenaDressing = ad; LG.bossStyle = st; }
  }

  // ---------------------------------------------------------------- into the shared code (put in once, when the first place of this field is made:
  // what is wrapped is loaded after this file)
  let hooked = false;
  function hooks() {
    if (hooked) return; hooked = true;
    const A = G.Arrival; if (A && A.build) { const b0 = A.build; A.build = function (w0, ...r) { const v = b0.call(this, w0, ...r); if (w0 && w0.biome === 'snowpeak' && w0._sp) w0._sp.flush(); return v; }; }
  }
  for (const k of ['shop', 'room', 'boss']) { const f0 = LG[k]; if (!f0) continue; LG[k] = function (area, ...r) { if (!(G.Tex && G.Tex.biomeFor && G.Tex.biomeFor(area) === 'snowpeak') || r[1] === 'casino' || [].concat(r[1])[0] === 'sovereign') return f0.call(this, area, ...r);   // (the casino is a hall of its own, and so is the last king's: fieldgen.js finalArena)
    hooks(); const w0 = k === 'boss' ? bossHall(f0, this, [area, ...r]) : f0.call(this, area, ...r); if (w0 && w0._sp) w0._sp.flush(); return w0; }; }
  { const base = LG.shellFor; LG.shellFor = (w0) => (w0 && w0.biome === 'snowpeak' ? roomShell : base ? base(w0) : null); }
  // for what is built in this field elsewhere (the duel's cover, js/coop/cover.js; the guardian's), the same way and in the same light
  SP.T = { kit, stop, both, mats, rock, blades, bank, mound, sled, lantern, flag, pole, cairn, stack, raster, beam, rope, cloths, hsh, WT, WD };
})();
