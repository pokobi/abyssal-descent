'use strict';
// 霧の樹海 (jukai, the surface tier), on a framework of its own: a wood of dead trees as thick as towers, their roots grown into each
// other, closed on every side by trunks that stand too close to pass. Two ways lie through it: the floor of the wood between the roots, and
// over it, from tree to tree, the great boughs, reached by roots that rise to them from the ground. A thick mist lies in the low parts and
// never goes: down in it one sees some thirty metres, up on the boughs the eyes are over it (the haze thins with the height of the eye, M.haze).
// Every round thing is made from one function of its outline: the skin that is drawn and the boxes that stop you are both cut from it.
(function () {
  const LG = G.LevelGen, H = LG._, F = G.FieldGen, FB = F._, U = G.U;
  const JK = (G.Jukai = {});
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const T0 = G.Backroom.T, MM = T0.MM, quad = T0.quad, tube = T0.tube;
  const noop = () => {}, PI = Math.PI, TAU = PI * 2;
  // a number from 0 to 1 by place (the field's dice are not thrown for looks)
  const hsh = (x, z, k) => { let h = Math.imul(Math.round(x * 97) | 0, 374761393) ^ Math.imul(Math.round(z * 89) | 0, 668265263) ^ Math.imul((k | 0) + 1, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k], tin = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]], lerp = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, v) => { const t = cl((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // a smooth unevenness between -1 and 1
  const wav = (x, y, k) => Math.sin(x * 1.31 + 2.1 * Math.sin(y * 0.73 + k)) * 0.5 + Math.sin(y * 1.17 + x * 0.57 + k * 1.7) * 0.5;

  // ================================================================ the look of the place
  G.Tex.BIOMES.jukai = { name: '霧の樹海', stone: '#8c9286', stone2: '#7b8276', floor: '#5c6450', trim: '#a0a698', rock: '#666c62', wood: '#7a6852', fog: '#9fb0a8', fogD: 0.026, hemiS: '#c2d2cc', hemiG: '#5a6048', amb: 0.95, moon: '#fff0d4', moonI: 1.5, torch: '#ffc07a', cloth: '#a4988a', accent: 'grass', outdoor: 'wood', sky: ['#8ea4a6', '#a9bab4', '#b4c2ba'], sunDir: [-0.5, 0.78, 0.38], sunCol: [1.0, 0.94, 0.78], stars: false, mtnCol: 0x8a9a92, leaf: 0x5c6c3c };

  // ---------------------------------------------------------------- surfaces (baked on the GPU by gfx.js, X.tex)
  const SURF = {
    // bark of a very old tree, split down its length into long plates; moss in the clefts (3 m a tile, up is v)
    jkBark: [1024, 1.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 w = vec2(fbm(uv, 4., 1.) - .5, fbm(uv, 4., 2.) - .5); float a = fbmA(uv + w * vec2(.05, .0), vec2(26., 4.), 3.), b = fbmA(uv + w * .06, vec2(11., 2.), 4.), n1 = fbm(uv, 4., 5.), n2 = fbm(uv, 40., 6.), n3 = vnoise(uv * 360., 360., 7.);
  float r1 = 1. - abs(a * 2. - 1.), r2 = 1. - abs(b * 2. - 1.), cl = smoothstep(.80, .97, r1) * .7 + smoothstep(.84, .98, r2); cl = clamp(cl, 0., 1.);
  float cross_ = smoothstep(.93, .99, 1. - abs(fbmA(uv + w * .08, vec2(8., 14.), 8.) * 2. - 1.)) * .5;
  vec3 c = mix(vec3(.30, .25, .205), vec3(.47, .425, .37), n1 * .7 + n2 * .3) * (.84 + (n3 - .5) * .16 + a * .22); c = mix(c, vec3(.56, .55, .52), smoothstep(.60, .78, fbm(uv, 7., 9.)) * .45);
  c = mix(c, vec3(.085, .07, .055), cl * .88); c = mix(c, c * .7, cross_); float mo = smoothstep(.50, .70, fbm(uv, 5., 11.) + cl * .16); c = mix(c, vec3(.20, .26, .11) * (.75 + n2 * .6), mo * .55);
  h = .62 - cl * .55 - cross_ * .16 + (n2 - .5) * .18 + a * .12; col = S(c); rough = .93 - mo * .04; metal = 0.;
}`],
    // roots grown over and into each other, earth and moss between them (4 m a tile)
    jkRoot: [1024, 1.7, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 36., 2.), n3 = vnoise(uv * 380., 380., 3.); float hh = .12; vec3 c = vec3(.17, .14, .10) * (.7 + n1 * .5 + n2 * .3);
  for (int i = 0; i < 4; i++) { float fi = float(i), f = 3. + fi; vec2 q = uv + vec2(fbm(uv, 3., 10. + fi) - .5, fbm(uv, 3., 20. + fi) - .5) * .34; float s = (mod(fi, 2.) < .5 ? q.x + .0 * q.y : q.y) * f; if (i == 2) s = (q.x + q.y) * 4.; float k = floor(s), e = abs(fract(s) - .5) * 2., wd = .34 + .34 * hash12(vec2(k, fi * 7. + 1.)); float d = 1. - smoothstep(wd - .1, wd, e), rd = sqrt(max(0., 1. - (e / wd) * (e / wd)));
    float top = .2 + fi * .13 + rd * .24; float on = d * step(hh, top); float gr = .5 + .5 * sin(s * 40. + n2 * 9.); vec3 rc = mix(vec3(.33, .27, .215), vec3(.47, .42, .36), hash12(vec2(k, fi)) * .6 + n1 * .4) * (.45 + rd * .62) * (.88 + gr * .14); rc = mix(rc, vec3(.20, .27, .11) * (.7 + n2 * .7), smoothstep(.48, .68, fbm(uv, 6., 30. + fi)) * .6 * rd); c = mix(c, rc, on); hh = mix(hh, top + gr * .02, on); }
  c *= .94 + (n3 - .5) * .14; h = hh + (n2 - .5) * .06; col = S(c); rough = .94; metal = 0.;
}`],
    // the floor of the wood: dead leaves, needles, black earth, moss creeping over it (5 m a tile)
    jkSoil: [1024, 1.1, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 22., 2.), n3 = vnoise(uv * 420., 420., 3.); vec3 v = voro(uv + (vec2(n2, fbm(uv, 22., 9.)) - .5) * .02, 46., 4.), v2 = voro(uv + .37, 70., 5.);
  float lf = smoothstep(.46, .30, v.x) * step(.30, v.z), lf2 = smoothstep(.44, .30, v2.x) * step(.42, v2.z), tw = smoothstep(.965, .99, 1. - abs(fbmA(uv + (n1 - .5) * .1, vec2(30., 5.), 6.) * 2. - 1.));
  vec3 c = vec3(.215, .175, .13) * (.72 + n1 * .5 + (n2 - .5) * .4); c = mix(c, mix(vec3(.36, .27, .155), vec3(.46, .38, .26), fract(v2.z * 7.3)) * (.75 + n3 * .3), lf2 * .8); c = mix(c, mix(vec3(.40, .285, .15), vec3(.30, .225, .15), fract(v.z * 5.1)) * (.75 + n3 * .35), lf * .9); c = mix(c, vec3(.42, .37, .30), tw * .7);
  float mo = smoothstep(.47, .63, fbm(uv, 5., 11.) * .75 + n2 * .25), mg = fbm(uv, 90., 12.); c = mix(c, mix(vec3(.17, .235, .09), vec3(.33, .40, .165), mg) * (.8 + n2 * .4), mo * .92);
  h = .34 + lf * .20 + lf2 * .12 + tw * .2 + mo * (.16 + mg * .26) + (n2 - .5) * .2; col = S(c); rough = .95; metal = 0.;
}`],
    // moss, thick and uneven (2 m a tile)
    jkMoss: [1024, 1.3, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 26., 2.), n3 = fbm(uv, 120., 3.); vec3 v = voro(uv, 26., 4.); float cu = 1. - smoothstep(.0, .62, v.x);
  vec3 c = mix(vec3(.155, .215, .08), vec3(.37, .44, .185), n3 * .55 + cu * .45) * (.74 + n1 * .5); c = mix(c, vec3(.34, .28, .18) * (.7 + n2 * .6), smoothstep(.60, .76, fbm(uv, 6., 7.)) * .75); h = .3 + cu * .3 + n3 * .34 + (n2 - .5) * .12; col = S(c); rough = .97; metal = 0.;
}`],
    // the wood inside a broken trunk: long fibres, splits, rot (2 m a tile, up is v)
    jkWood: [1024, 1.1, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float w = (fbm(uv, 4., 1.) - .5) * .07, a = fbmA(uv + vec2(w, 0.), vec2(44., 2.), 2.), b = fbmA(uv + vec2(w, 0.), vec2(120., 3.), 3.), n1 = fbm(uv, 4., 4.), n3 = vnoise(uv * 300., 300., 5.), sp = smoothstep(.94, .99, 1. - abs(fbmA(uv + vec2(w, 0.), vec2(15., 1.), 6.) * 2. - 1.)), rot_ = smoothstep(.52, .72, fbm(uv, 5., 7.));
  vec3 c = mix(vec3(.375, .335, .285), vec3(.565, .52, .45), a * .6 + b * .4) * (.84 + n1 * .26 + (n3 - .5) * .08); c = mix(c, vec3(.27, .24, .20) * (.7 + b * .6), rot_ * .5); c = mix(c, vec3(.12, .10, .085), sp * .7);
  h = .5 + (a - .5) * .34 + (b - .5) * .2 - sp * .4 - rot_ * .1; col = S(c); rough = .9; metal = 0.;
}`],
    // the rings of a tree cut or broken across (one tile is the whole section, from its middle)
    jkRing: [1024, 0.9, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 p = uv * 2. - 1.; float r = length(p) + (fbm(uv, 3., 1.) - .5) * .12 + (fbm(uv, 9., 2.) - .5) * .03, an = atan(p.y, p.x), g = .5 + .5 * sin(r * 190. + sin(r * 31.) * 3.), n1 = fbm(uv, 5., 3.), n2 = fbm(uv, 50., 4.), ck = 0.;
  for (int i = 0; i < 6; i++) { float fi = float(i), a0 = fi * 1.07 + .4, d = abs(mod(an - a0 + (n1 - .5) * .5 + 9.4248, 6.2832) - 3.1416); ck = max(ck, smoothstep(.030, .006, d * r) * smoothstep(.10, .3, r)); }
  float mo = smoothstep(.47, .60, fbm(uv, 7., 7.) + r * .12); vec3 c = mix(vec3(.34, .26, .175), vec3(.55, .455, .33), g * .6 + n2 * .4) * (.72 + n1 * .5) * (1. - smoothstep(.16, .0, r) * .6); c = mix(c, vec3(.07, .055, .04), ck * .9); c = mix(c, mix(vec3(.17, .235, .09), vec3(.33, .40, .17), n2) , mo * .9);
  h = .4 + g * .12 - ck * .4 + mo * (.2 + n2 * .2); col = S(c); rough = .93; metal = 0.;
}`],
    // grey stone that has stood in the wet for long: pits, lichen, moss from above (1.5 m a tile)
    jkStone: [1024, 0.9, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 24., 2.), n3 = vnoise(uv * 300., 300., 3.), pit = smoothstep(.22, .06, voro(uv, 40., 4.).x), li = smoothstep(.60, .70, fbm(uv, 8., 5.)), mo = smoothstep(.56, .72, fbm(uv, 5., 6.) * .7 + n2 * .3);
  vec3 c = vec3(.47, .48, .455) * (.72 + n1 * .5 + (n2 - .5) * .3 + (n3 - .5) * .14); c = mix(c, vec3(.66, .68, .60), li * .5); c = mix(c, vec3(.2), pit * .5); c = mix(c, vec3(.22, .285, .12) * (.7 + n2 * .6), mo * .8); h = .5 + (n2 - .5) * .3 - pit * .24 + mo * .16; col = S(c); rough = .92; metal = 0.;
}`],
  };
  const regSurf = () => { const X = G.GFX; if (X && X.EXSRC) for (const k in SURF) if (!X.EXSRC[k]) X.EXSRC[k] = SURF[k]; };
  regSurf();

  // ---------------------------------------------------------------- pictures drawn on a canvas (no dice: a fixed sequence)
  const GC = {}, gk = (k, f) => GC[k] || (GC[k] = f());
  const canvasTex = (wd, ht, draw) => { const c = document.createElement('canvas'); c.width = wd; c.height = ht; const g = c.getContext('2d'); draw(g, wd, ht); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const prand = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // cards of green, four by two on one sheet: two ferns, two tufts of grass, two hangings of grey lichen, a hanging of ivy, dead twigs
  const CARD = { fern: [0, 1], grass: [2, 3], lichen: [4, 5], ivy: [6], twig: [7] };
  const cardUV = (i) => [(i % 4) / 4 + 0.004, i < 4 ? 0.504 : 0.004, (i % 4 + 1) / 4 - 0.004, i < 4 ? 0.996 : 0.496];
  const cardTex = () => canvasTex(2048, 1024, (g) => {
    const r = prand(77123), hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`; g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const X = (i % 4) * 512, Y = i < 4 ? 0 : 512; g.save(); g.beginPath(); g.rect(X + 4, Y + 4, 504, 504); g.clip(); g.translate(X + 256, Y);
      if (i < 2) for (let k = 0; k < 9; k++) { const a = (k / 8 - 0.5) * 2.5 + (r() - 0.5) * 0.15, L = 330 + r() * 130, n = 22, h = 78 + r() * 22; let x = 0, y = 508, an = a * 0.42; const px = []; for (let s = 0; s <= n; s++) { px.push([x, y, an]); an += a * 0.052; x += Math.sin(an) * L / n; y -= Math.cos(an) * L / n; } for (let s = 2; s < n; s++) for (const q of [-1, 1]) { const w = (1 - s / n) * 74 * Math.min(1, s / 4) + 8, b = px[s][2] + q * 1.15; g.strokeStyle = hsl(h, 32 + r() * 14, 22 + 17 * s / n + r() * 7); g.lineWidth = 9 * (1 - s / n) + 4; g.beginPath(); g.moveTo(px[s][0], px[s][1]); g.quadraticCurveTo(px[s][0] + Math.sin(b) * w * 0.6, px[s][1] - Math.cos(b) * w * 0.6, px[s][0] + Math.sin(b) * w, px[s][1] - Math.cos(b) * w + 7); g.stroke(); } g.strokeStyle = hsl(70, 30, 26); g.lineWidth = 5; g.beginPath(); px.forEach((p, s) => (s ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); }
      else if (i < 4) for (let k = 0; k < 74; k++) { const x = (r() - 0.5) * 300, L = 170 + r() * 300, b = (r() - 0.5) * 260 + x * 0.5; g.strokeStyle = hsl(i === 2 ? 74 + r() * 20 : 46 + r() * 16, 26 + r() * 16, 20 + r() * 24); g.lineWidth = 4 + r() * 6; g.beginPath(); g.moveTo(x, 512); g.quadraticCurveTo(x + b * 0.2, 512 - L * 0.7, x + b, 512 - L); g.stroke(); }
      else if (i < 6) for (let k = 0; k < 130; k++) { const x = (r() - 0.5) * 430, L = (120 + r() * 380) * (1 - Math.abs(x) / 330), y0 = 4 + r() * 20; g.strokeStyle = hsl(88 + r() * 24, 8 + r() * 12, 44 + r() * 26); g.lineWidth = 2.5 + r() * 4; g.beginPath(); g.moveTo(x, y0); let px = x; for (let y = y0; y < y0 + L; y += 26) { px += (r() - 0.5) * 20; g.lineTo(px, y); } g.stroke(); }
      else if (i === 6) for (let k = 0; k < 12; k++) { let x = (k / 11 - 0.5) * 400, y = 4; const L = 260 + r() * 240; while (y < L) { const nx = x + (r() - 0.5) * 26, ny = y + 17; g.strokeStyle = hsl(40, 20, 20); g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); for (let q = 0; q < 2; q++) { const lx = nx + (r() - 0.5) * 62, ly = ny + (r() - 0.5) * 20, s = 12 + r() * 12; g.fillStyle = hsl(86 + r() * 26, 30 + r() * 14, 18 + r() * 18); g.beginPath(); g.moveTo(lx, ly + s); g.quadraticCurveTo(lx - s * 1.3, ly, lx - s * 0.5, ly - s * 0.7); g.lineTo(lx, ly - s * 0.3); g.lineTo(lx + s * 0.5, ly - s * 0.7); g.quadraticCurveTo(lx + s * 1.3, ly, lx, ly + s); g.fill(); } x = nx; y = ny; } }
      else { const br = (x, y, a, L, w) => { if (L < 16) return; const x1 = x + Math.sin(a) * L, y1 = y - Math.cos(a) * L; g.strokeStyle = hsl(30, 12, 24 + r() * 14); g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke(); const n = 2 + Math.floor(r() * 2); for (let q = 0; q < n; q++) br(lerp(x, x1, 0.55 + r() * 0.45), lerp(y, y1, 0.55 + r() * 0.45), a + (r() - 0.5) * 1.5, L * (0.55 + r() * 0.25), w * 0.62); }; br(0, 510, 0, 180, 13); br(0, 510, -0.5, 140, 9); br(0, 510, 0.55, 150, 9); }
      g.restore();
    }
  });
  // folded paper on a rope and the rope itself; no writing
  const haloTex = () => canvasTex(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.3, 'rgba(255,255,255,.42)'); q.addColorStop(0.65, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
  const shaftTex = () => canvasTex(256, 256, (g) => { const im = g.createImageData(256, 256), r = prand(5), L = Array.from({ length: 9 }, () => [r(), 0.02 + r() * 0.07, 0.3 + r() * 0.7]); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const u = x / 255, v = y / 255; let a = 0; for (const [c, w, k] of L) a += k * Math.exp(-((u - c) * (u - c)) / (w * w)); a *= Math.sin(PI * u) * Math.pow(Math.sin(PI * Math.min(1, v * 0.9 + 0.1)), 0.8); const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.min(255, a * 120); } g.putImageData(im, 0, 0); });

  const MK = ['jkBark', 'jkBarkD', 'jkRoot', 'jkSoil', 'jkMoss', 'jkWood', 'jkRing', 'jkStone', 'jkCard', 'jkRope', 'jkPaper', 'jkGlow', 'jkHalo', 'jkShaft', 'jkBlack', 'jkFar'];
  function mats(w) {
    const M = G.Tex.materials('jukai');
    if (!M.jkBark) {
      regSurf();
      const X = G.GFX, t = G.Tex.tex || {};
      const tx = (n, fb) => { let r = null; try { r = X && X.tex ? X.tex(n) : null; } catch (e) { r = null; } return r || fb || {}; };
      const mat = (tex, ns, extra) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: tex.map || null, normalMap: tex.normalMap || null, color: new THREE.Color(0xffffff), roughness: 1, metalness: 0 }, tex.orm ? { roughnessMap: tex.orm, aoMap: tex.orm } : null, extra || {})); m.normalScale.set(ns, ns); return m; };
      const bare = (o) => new THREE.MeshBasicMaterial(Object.assign({ color: 0xffffff }, o)), add = { fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide };
      const L = {
        jkBark: mat(tx('jkBark', t.wood), 1.3), jkBarkD: mat(tx('jkBark', t.wood), 1.0), jkRoot: mat(tx('jkRoot', t.wood), 1.3), jkSoil: mat(tx('jkSoil', t.grass || t.smooth), 1.1), jkMoss: mat(tx('jkMoss', t.grass || t.smooth), 1.1), jkWood: mat(tx('jkWood', t.wood), 1.0), jkRing: mat(tx('jkRing', t.wood), 1.0), jkStone: mat(tx('jkStone', t.smooth), 1.0),
        jkCard: new THREE.MeshStandardMaterial({ map: gk('cardT', cardTex), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 }),
        jkRope: mat(tx('jkWood', t.wood), 0.8, { color: new THREE.Color('#d8c8a0') }), jkPaper: new THREE.MeshStandardMaterial({ color: 0xe8e4d6, roughness: 0.9, side: THREE.DoubleSide }),
        jkGlow: bare({}), jkHalo: bare(Object.assign({ map: gk('haloT', haloTex), blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, add, { fog: false })), jkShaft: bare(Object.assign({ map: gk('shaftT', shaftTex), blending: THREE.AdditiveBlending, opacity: 0.5 }, add, { fog: false })),
        jkBlack: new THREE.MeshStandardMaterial({ color: 0x0d0a08, roughness: 1 }), jkFar: mat(tx('jkBark', t.wood), 0.6),
      };
      for (const k of MK) { const m = L[k]; m.name = k; if (m.isMeshStandardMaterial) m.envMapIntensity = 0.35; M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; }
      // the stone, the flags and the timber of what every field shares in this field's own
      const as = (k, from, color) => { const m = L[from].clone(); if (color) m.color.set(color); M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; };
      as('wall', 'jkStone', '#d8dcd0'); as('block', 'jkStone', '#ccd0c4'); as('trim', 'jkStone', '#e6e8dc'); as('rock', 'jkStone', '#b4b8ac'); as('floor', 'jkSoil'); as('cobble', 'jkSoil');
    }
    if (w && w.mats && w.mats.vc && w.mats.vc !== M.vc) for (const k of MK) if (!w.mats.vc[k]) w.mats.vc[k] = M.vc[k];
    return M;
  }

  // ================================================================ drawing kit
  // What is built is set down first, its boxes at once and its look put off (K.q); what gives light says so (K.emit). Then K.flush draws it
  // all, every corner in the light that falls there: green and dim at the foot of the trees, pale and warm up where the boughs are
  const I4 = new THREE.Matrix4();
  const TUNE = { lo: [0.86, 0.98, 0.90], hi: [1.32, 1.27, 1.12], y0: 0.5, y1: 9 };
  function kit(w) {
    if (w._jk) return w._jk;
    const em = [], q = [], C = 9, cells = new Map(), key = (i, j) => (i + 500) * 4096 + j + 500;
    const K = { w, em, q, soft: new G.Batch(), dim: [] };
    K.emit = (x, y, z, c, k, r) => { em.push([x, y, z, c[0] * k, c[1] * k, c[2] * k, r || 5]); };
    // (a place under something: k of the open light is left there, out to r)
    K.shade = (x, z, r, k, y1) => { K.dim.push([x, z, r, k, y1 === undefined ? 99 : y1]); };
    K.draw = (fn) => { q.push(fn); };
    const SOFT = new Set(['jkCard', 'jkHalo', 'jkShaft', 'jkFar']);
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
      const at = (i, j, a) => Q[(j * N + i) * 3 + a]; let out = o.flip ? -1 : 1, nx = 0, ny = 0, nz = 0;
      const nrm = (i, j) => {
        const r = j * N, a = (r + (i > 0 ? i - 1 : W ? nu - 1 : 0)) * 3, b = (r + (i < nu ? i + 1 : W ? 1 : nu)) * 3, c = (Math.max(0, j - 1) * N + i) * 3, d = (Math.min(nv, j + 1) * N + i) * 3, ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2], vx = Q[d] - Q[c], vy = Q[d + 1] - Q[c + 1], vz = Q[d + 2] - Q[c + 2];
        nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx; const L = Math.sqrt(nx * nx + ny * ny + nz * nz); if (L > 1e-9) { nx /= L; ny /= L; nz /= L; return true; } nx = nz = 0; ny = out; return false;
      };
      if (W) { let s = 0; for (const j of [nv >> 1, nv >> 2, Math.min(nv, (nv * 3) >> 2)]) { let cx = 0, cy = 0, cz = 0; for (let i = 0; i < nu; i++) { cx += at(i, j, 0) / nu; cy += at(i, j, 1) / nu; cz += at(i, j, 2) / nu; } for (let i = 0; i < nu; i += Math.max(1, nu >> 3)) { if (nrm(i, j)) s += nx * (at(i, j, 0) - cx) + ny * (at(i, j, 1) - cy) + nz * (at(i, j, 2) - cz); } } if (s < 0) out = -out; }
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const x = at(i, j, 0), y = at(i, j, 1), z = at(i, j, 2); nrm(i, j) || nrm(i, j ? j - 1 : 1); nx *= out; ny *= out; nz *= out; const L = o.raw ? [1, 1, 1] : K.light(x + nx * 0.3, y + ny * 0.3, z + nz * 0.3, nx, ny, nz), c = cf ? o.c(i, j, x, y, z, ny) : o.c || [1, 1, 1], uv = o.uv(i, j, x, y, z);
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
    // a soft light over the ground or a wall round what shines; a card of leaves (its foot or its head at y)
    K.halo = (x, y, z, n, s, c, k) => { const G0 = K.g('jkHalo'); if (!G0) return; quad(G0, n[1] ? [[x - s, y, z + s], [x + s, y, z + s], [x + s, y, z - s], [x - s, y, z - s]] : n[0] ? [[x, y - s, z + s], [x, y - s, z - s], [x, y + s, z - s], [x, y + s, z + s]] : [[x - s, y - s, z], [x + s, y - s, z], [x + s, y + s, z], [x - s, y + s, z]], n, [[0, 0], [1, 0], [1, 1], [0, 1]], mul(c, k)); };
    K.card = (i, x, y, z, a, wd, h, lean, c) => { const G0 = K.g('jkCard'); if (!G0) return; const q2 = cardUV(i), ux = Math.cos(a) * wd / 2, uz = Math.sin(a) * wd / 2, lx = -Math.sin(a) * (lean || 0), lz = Math.cos(a) * (lean || 0), y0 = Math.min(y, y + h), y1 = Math.max(y, y + h), t = h > 0, L = K.light(x, y + h * 0.5, z), C0 = tin(c || [1, 1, 1], L), lo = t ? mul(C0, 0.6) : mul(C0, 0.95), hi = t ? mul(C0, 1.15) : C0; quad(G0, [[x - ux + (t ? 0 : lx), y0, z - uz + (t ? 0 : lz)], [x + ux + (t ? 0 : lx), y0, z + uz + (t ? 0 : lz)], [x + ux + (t ? lx : 0), y1, z + uz + (t ? lz : 0)], [x - ux + (t ? lx : 0), y1, z - uz + (t ? lz : 0)]], [0, 1, 0], [[q2[0], q2[1]], [q2[2], q2[1]], [q2[2], q2[3]], [q2[0], q2[3]]], [lo, lo, hi, hi]); };
    K.flush = () => { for (const f of q.splice(0)) f(); };
    w.deferred.push((grp) => { if (K.soft.g) for (const m of K.soft.build(w.mats, grp, false, null)) { m.receiveShadow = m.material.isMeshStandardMaterial; if (m.material.transparent) m.renderOrder = 3; } });
    Object.defineProperty(w, '_jk', { value: K, enumerable: false, configurable: true, writable: true });
    return K;
  }
  // a box that stops you: what is drawn on it is its own business (no fire laid on its top)
  // (24 m up the boxes of trunks and walls end and what is drawn goes on: no standing up there, World.skyCap)
  const stop = (w, x0, y0, z0, x1, y1, z1, surf, o) => { if (y1 === 24 || (o && o.cap)) w.skyCap(x0, y1, z0, x1, z1); const c = w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'wood', tag: o && o.tag }); c.vis = true; c.noFire = true; c.mk = surf === 'stone' ? 'jkStone' : 'jkBark'; return c; };
  const both = (w, mk, x0, y0, z0, x1, y1, z1, o) => { const K = kit(w), c = stop(w, x0, y0, z0, x1, y1, z1, (o && o.surf) || (mk === 'jkStone' ? 'stone' : 'wood'), o); K.draw(() => K.box(mk, x0, y0, z0, x1, y1, z1, o)); return c; };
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

  // ================================================================ trees, roots, boughs
  const BARK = [[1.05, 1.0, 0.94], [0.92, 0.95, 0.92], [1.12, 1.06, 1.0], [0.96, 0.9, 0.84], [0.88, 0.94, 0.86]];
  const greened = (c, k) => [c[0] * lerp(1, 0.72, k), c[1] * lerp(1, 1.06, k), c[2] * lerp(1, 0.62, k)];
  // the outline of a trunk: how far its bark is from its middle, at the angle a and the height y. R its radius from 3 m up
  function trunkFn(R, seed, o) {
    const n = 5 + Math.floor(hsh(seed, 1, 20) * 3), ph = hsh(seed, 2, 21) * TAU, fl = (o && o.flare) === undefined ? 0.5 : o.flare, lob = (o && o.lobe) === undefined ? 0.2 : o.lobe;
    return (a, y) => { const e = Math.exp(-Math.max(0, y) / 1.15), l = Math.cos(n * a + ph + 0.5 * Math.sin(a * 2 + ph)), m = Math.sin(3 * a + ph * 2) * 0.035 + Math.sin(7 * a + y * 0.35 + ph) * 0.02; return R * (1 + fl * e * (0.65 + 0.35 * l) + lob * (0.25 + 0.75 * Math.exp(-y / 2.2)) * 0.5 * l + m) * (1 - 0.012 * Math.max(0, y - 4)); };
  }
  // the boxes of a round thing that stands: f(a, y) its outline, up through the heights ys; hole(x, z): what is hollow in it
  function roundStop(w, x, z, f, ys, o) {
    for (let k = 0; k < ys.length - 1; k++) { const y0 = ys[k], y1 = ys[k + 1], ym = k === 0 && y0 < 0.1 ? y1 * 0.62 : (y0 + y1) / 2; let R = 0; for (let i = 0; i < 48; i++) R = Math.max(R, f(i / 48 * TAU, ym)); const hole = o && o.hole, tb = new Float64Array(722); let r0 = 1e9, r1 = 0; for (let i = 0; i < 722; i++) { const v = tb[i] = f(i / 720 * TAU, ym); if (v < r0) r0 = v; if (v > r1) r1 = v; } if (w.jkLedges && y1 < 1.7) w.jkLedges.push([x, z, r1 + 0.05, y1]); r0 *= r0; r1 *= r1; raster(w, x - R, z - R, x + R, z + R, (px, pz) => { const ux = px - x, uz = pz - z, d2 = ux * ux + uz * uz; if (d2 > r1) return false; if (d2 < r0) return !(hole && hole(ux, uz, ym)); let a = Math.atan2(uz, ux) / TAU * 720; if (a < 0) a += 720; const i = a | 0, e = tb[i] + (tb[i + 1] - tb[i]) * (a - i); return d2 <= e * e && !(hole && hole(ux, uz, ym)); }, k === 0 && y0 < 0.1 ? -1 : y0, y1, 'wood', Math.max(0.3, Math.min(0.5, R / 5)), o); }
  }
  // the bark of a trunk from y0 to y1
  function bark(w, x, z, f, y0, y1, c, o) {
    const K = kit(w), R = f(0, 4), seg = (o && o.seg) || Math.max(14, Math.min(40, Math.round(R * 11))), ys = []; for (let y = y0; y < y1 - 0.2;) { ys.push(y); y += y < 1.2 ? 0.3 : y < 4 ? 0.7 : y < 9 ? 1.6 : 3.2; } ys.push(y1); const rep = Math.max(1, Math.round(TAU * R / 3));
    K.draw(() => K.skin('jkBark', seg, ys.length - 1, (i, j) => { const a = (i % seg) / seg * TAU, y = ys[j], r = f(a, y), dx = o && o.bend ? o.bend(y) : 0; return [x + Math.cos(a) * r + dx, y, z + Math.sin(a) * r]; }, { wrap: true, hole: o && o.cut ? (i, j) => o.cut((i + 0.5) / seg * TAU, (ys[j] + ys[j + 1]) / 2) : null, uv: (i, j) => [i / seg * rep, ys[j] / 3], c: (i, j, px, y, pz) => greened(mul(c, (0.62 + 0.38 * ss(0, 1.4, y)) * (0.93 + 0.1 * wav(px * 1.7, pz * 1.7 + y * 0.4, 5))), (1 - ss(0.4, 4.5, y + wav(px, pz, 9) * 1.2)) * 0.85) }));
  }
  // a dead bough that goes up and out from p along the heading a (drawn only: high over everything), with what grows from it
  function bough(K, x, y, z, a, rise, len, r, c, lev, o) {
    const n = lev ? 4 : 5, pts = []; let px = x, py = y, pz = z, an = a, rs = rise; for (let i = 0; i <= n; i++) { pts.push([px, py, pz, Math.max(0.018, r * Math.pow(1 - i / n * 0.93, 1.15))]); an += (hsh(px, pz + i, 31) - 0.5) * 0.7; rs += (hsh(pz, px + i, 32) - 0.42) * 0.42; const s = len / n; px += Math.cos(an) * Math.cos(rs) * s; py += Math.sin(rs) * s; pz += Math.sin(an) * Math.cos(rs) * s; }
    K.pipe('jkBark', lev < 2 ? pts : y > 15 ? [pts[0], pts[n]] : [pts[0], pts[2], pts[n]], lev === 0 ? 7 : lev === 1 ? 4 : 3, c, {});   // (the thinnest are a hand wide at most and ten metres up)
    if (lev < 2) for (let i = 1; i <= n; i++) { const p = pts[i], m = lev ? 1 : 2; for (let q = 0; q < m; q++) { const s = hsh(p[0] + q, p[2], 33) < 0.5 ? -1 : 1; if (lev && hsh(p[0], p[2], 34) < 0.3) continue; bough(K, p[0], p[1], p[2], a + s * (0.5 + hsh(p[2], p[0] + q, 35) * 0.9), rise + (hsh(p[0], p[1], 36 + q) - 0.35) * 0.9, len * (0.34 + 0.22 * hsh(p[1], p[0] + q, 37)) * (1 - i / n * 0.35), p[3] * 0.62, c, lev + 1, o); } }
    if (lev < 2 && !(o && o.bald)) for (let i = 1; i < n; i++) { const p = pts[i], q = hsh(p[0], p[2], 38); if (q < 0.55) { const h = 1.1 + q * 3.2; K.card(CARD.lichen[q < 0.27 ? 0 : 1], p[0], p[1] - p[3] * 0.4, p[2], q * 40, 1.1 + q, -h, 0, [0.64, 0.74, 0.64]); } }
  }
  // the crown of a great tree: boughs from y0 up to its broken head
  function crown(w, x, z, R, y0, h, c, n, seed, o) {
    const K = kit(w); K.draw(() => { for (let i = 0; i < n; i++) { const t = (i + 0.3) / n, y = lerp(y0, h * 0.94, t), a = i * 2.4 + hsh(seed, i, 40) * 1.2, r = R * (1 - 0.012 * (y - 4)) * 0.8; bough(K, x + Math.cos(a) * r, y, z + Math.sin(a) * r, a, 0.25 + 0.5 * hsh(i, seed, 41) + t * 0.3, (6.5 + 5 * hsh(seed, i, 42)) * (1 - t * 0.45) * (0.7 + R * 0.12), R * (0.2 - t * 0.07), c, 0, o); } });
  }
  // a path along x (ax 'x') or z: from u0 to u1, its middle c(u), its top h(u), half its width hw(u), th(u) thick (reaching the ground where
  // little room is left under it). The roots that rise, the boughs one walks on, both: what is drawn and what stops you from the same numbers
  const sqz = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
  function way(w, ax, u0, u1, S, o) {
    o = o || {}; const flip = [], K = kit(w), X = ax === 'x', L = Math.abs(u1 - u0), sg = u1 > u0 ? 1 : -1, low = (t) => { const h = S.h(t), b = h - S.th(t); return b < 2.35 ? -0.4 : b; }, du = o.du || 0.5, n = Math.max(1, Math.round(L / du));
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, a = u0 + sg * L * i / n, b = u0 + sg * L * (i + 1) / n, c = S.c(t), hw = S.hw(t) * 0.905, h = S.h(t), y0 = low(t); if (h < 0.06) continue; const lo = Math.min(a, b), hi = Math.max(a, b), q = X ? [lo, c - hw, hi, c + hw] : [c - hw, lo, c + hw, hi]; stop(w, q[0], y0 < 0 ? -1 : y0, q[1], q[2], h, q[3], 'wood', { tag: 'bridge' }); }
    const ts = [], m0 = Math.max(4, Math.round(L / 0.7)); for (let j = 0; j <= m0; j++) ts.push(j / m0);
    // (where it stops hanging clear and is earth from there down, the drawn one turns as sharply as its boxes)
    for (let i = 1; i < n; i++) if ((low((i - 0.5) / n) < 0) !== (low((i + 0.5) / n) < 0)) { const t = i / n, hang = low((i - 0.5) / n) >= 0; flip.push([t - 2e-4, hang], [t + 2e-4, !hang]); ts.push(t - 2e-4, t + 2e-4); }
    ts.sort((a, b) => a - b); const m = ts.length - 1, sec = 18, c0 = o.c || BARK[0], len = ts.map((t) => L * t), base = (t) => { const q = flip.find((v) => v[0] === t); return q ? (q[1] ? S.h(t) - S.th(t) : -0.4) : low(t); };
    K.draw(() => K.skin('jkBark', sec, m, (i, j) => {
      const t = ts[j], a = (i % sec) / sec * TAU, cs = Math.cos(a), sn = Math.sin(a), h = S.h(t), b = base(t), hw = S.hw(t), my = (h + b) / 2, ry = (h - b) / 2, d = sqz(cs, 0.62) * hw, u = u0 + sg * L * t; let y = my + sqz(sn, 0.45) * ry; const side = Math.abs(cs), q = wav(u * 0.9, a * 3 + (o.seed || 0), 7) * 0.09 * side * (sn < 0.75 ? 1 : 0), D = d * (1 + (b < 0 ? 0.10 * (1 - sn) * 0.5 : -0.16 * Math.max(0, -sn))) + q * Math.sign(cs); if (sn > 0.5) y = Math.min(y, h + 0.01);
      return X ? [u, y, S.c(t) + D] : [S.c(t) + D, y, u];
    }, { wrap: true, uv: (i, j) => [i / sec * 2, len[j] / 3], c: (i, j, x, y, z, ny) => { const up = ss(0.3, 0.8, Math.abs(ny)) * (i > 0 && i < sec / 2 ? 1 : 0), k = 0.72 + 0.28 * ss(0, 1.1, y); return greened(mul(c0, k * (up ? 1.12 : 0.94)), up * (0.55 + 0.35 * wav(x * 0.7, z * 0.7, 2)) + (1 - ss(0.2, 2, y)) * 0.5); } }));
  }
  // a round floor of grown wood about a trunk (or the top of a broken one): its top at y, its rim at f(a), t thick, drawn in under to the trunk
  function collar(w, x, z, f, y, t, inner, c, o) {
    const K = kit(w), N = 40; let R = 0; for (let i = 0; i < 48; i++) R = Math.max(R, f(i / 48 * TAU)); raster(w, x - R, z - R, x + R, z + R, (px, pz) => { const d = Math.hypot(px - x, pz - z); return d <= f(Math.atan2(pz - z, px - x)) * 0.985; }, y - t, y, 'wood', 0.5, { tag: 'bridge' });
    // (the swelling under it: one band of boxes half way in)
    raster(w, x - R, z - R, x + R, z + R, (px, pz) => { const d = Math.hypot(px - x, pz - z), a = Math.atan2(pz - z, px - x); return d <= lerp(inner(a), f(a), 0.52); }, y - t - 0.75, y - t, 'wood', 0.5);
    K.draw(() => {
      K.skin('jkBark', N, 6, (i, j) => { const a = (i % N) / N * TAU, r1 = f(a), r0 = inner(a) * 0.96, k = [0.0, 0.26, 0.58, 0.9, 1.0, 1.0, 0.965][j], h = [-t - 1.5, -t - 0.95, -t - 0.4, -t + 0.02, -t * 0.62, -t * 0.2, 0][j], r = lerp(r0, r1, k); return [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r]; }, { wrap: true, uv: (i, j) => [i / N * Math.round(TAU * R / 3), j * 0.28], c: (i, j) => greened(mul(c, j < 3 ? 0.66 : 0.95), j > 3 ? 0.6 : 0.1) });
      const top = o && o.ring ? 'jkRing' : 'jkMoss'; K.skin(top, N, 4, (i, j) => { const a = (i % N) / N * TAU, r = f(a) * 0.967 * (j / 4); return [x + Math.cos(a) * r, y + (j === 4 ? 0 : 0.012), z + Math.sin(a) * r]; }, { uv: (i, j, px, py, pz) => (o && o.ring ? [0.5 + (px - x) / (R * 2.02), 0.5 + (pz - z) / (R * 2.02)] : [px / 2, pz / 2]), c: (i, j, px, py, pz) => mul(o && o.ring ? [1.1, 1.06, 1] : [1.0, 1.0, 0.96], 0.94 + 0.14 * wav(px, pz, 4)) });
    });
  }

  // ================================================================ the great trees
  // the folded papers on their rope, about a trunk (f: its outline)
  function girdle(w, x, z, f, y) {
    const K = kit(w); K.draw(() => { const N = 30, P = []; for (let i = 0; i <= N; i++) { const a = (i % N) / N * TAU, r = f(a, y) + 0.06; P.push([x + Math.cos(a) * r, y + 0.07 * Math.sin(a * 3), z + Math.sin(a) * r, 0.10 + 0.025 * Math.sin(i * 2.1)]); } K.pipe('jkRope', P, 7, [1.05, 1.0, 0.88], {});
      const n = Math.max(5, Math.round(f(0, y) * 3)); for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, r = f(a, y) + 0.17; paper(K, x + Math.cos(a) * r, y - 0.05, z + Math.sin(a) * r, a + PI / 2, 1); } });
  }
  function paper(K, x, y, z, a, s) { const G0 = K.g('jkPaper'); if (!G0) return; const ux = Math.cos(a) * 0.09 * s, uz = Math.sin(a) * 0.09 * s, n = [-Math.sin(a), 0, Math.cos(a)], L = K.light(x, y - 0.3, z); let cx = x, cz = z; for (let i = 0; i < 3; i++) { const y1 = y - i * 0.19 * s, d = (i % 2 ? 1 : -1) * 0.5; quad(G0, [[cx - ux, y1 - 0.2 * s, cz - uz], [cx + ux, y1 - 0.2 * s, cz + uz], [cx + ux, y1, cz + uz], [cx - ux, y1, cz - uz]], n, [[0, 0], [1, 0], [1, 1], [0, 1]], mul(L, 0.95 - i * 0.07)); cx += ux * d * 1.2; cz += uz * d * 1.2; } }
  const YS = [0, 0.5, 1.1, 2.6, 5];   // (no ledge at 2.2 m: under a collar one would climb on to it and find no room to stand)
  // roots that run out from a trunk over the ground: low enough to step on
  function rootlets(w, x, z, f, seed, n, skip, len) {
    const K = kit(w), c = BARK[Math.floor(hsh(seed, 3, 50) * 5)]; for (let i = 0; i < n; i++) {
      const a0 = (i + 0.7 * hsh(seed, i, 51)) / n * TAU; if (skip && skip(a0)) continue; const L = (len || 5.5) * (0.6 + 0.7 * hsh(i, seed, 52)), r0 = 0.30 + 0.16 * hsh(seed, i, 53), P = []; let px = x + Math.cos(a0) * f(a0, 0.3) * 0.86, pz = z + Math.sin(a0) * f(a0, 0.3) * 0.86, a = a0; const m = Math.ceil(L / 0.55);
      for (let j = 0; j <= m; j++) { const t = j / m, r = r0 * (1 - t * 0.72), h = lerp(0.42, 0.02, Math.pow(t, 0.7)) + 0.05 * Math.sin(j * 1.3 + seed); P.push([px, h - r, pz, r]); if (px > 1 && pz > 1 && px < w.W - 1 && pz < w.D - 1 && h > 0.2 && j > 1) { const q = Math.sqrt(Math.max(0.01, r * r - (r - 0.1) * (r - 0.1))); stop(w, px - q - 0.06, -0.5, pz - q - 0.06, px + q + 0.06, h - 0.03, pz + q + 0.06); } a += (hsh(px, pz, 54) - 0.5) * 0.75; px += Math.cos(a) * 0.55; pz += Math.sin(a) * 0.55; }
      K.draw(() => K.pipe('jkBark', P, 8, greened(mul(c, 0.84), 0.35 + 0.3 * hsh(i, seed, 55)), { hole: (i) => i === 3 || i === 4 }));   // (its underside lies in the earth)
    }
  }
  // a tree that stands whole. o.up: the height of the floor grown about it (none: no floor)
  function tree(w, x, z, R, h, seed, o) {
    o = o || {}; const f = trunkFn(R, seed, o), c = BARK[Math.floor(hsh(seed, 5, 60) * 5)], n = { x, z, R, f, c, seed, kind: 'tree', y: o.up || 0, rim: (a) => f(a, 3) };
    roundStop(w, x, z, f, [...YS, ...(h > 20 ? [8, 13, 24] : [h])]); bark(w, x, z, f, -0.1, h, c, o);
    if (o.up) { const g = (a) => f(a, 3) + 2.5 + 0.28 * Math.sin(a * 3 + seed) + 0.14 * Math.sin(a * 5 + seed * 2); n.rim = g; collar(w, x, z, g, o.up, 0.62, (a) => f(a, o.up - 1), c, {}); kit(w).shade(x, z, R + 2.6, 0.7, o.up - 0.5); }
    crown(w, x, z, R, (o.up || 5) + 5, h, c, Math.round(5 + R * 1.5), seed, o); rootlets(w, x, z, f, seed, Math.round(5 + R * 1.6), o.skip); return n;
  }
  // a great tree broken off: its top is a floor
  function stump(w, x, z, R, y, seed, o) {
    o = o || {}; const f = trunkFn(R, seed, { flare: 0.3, lobe: 0.13 }), c = BARK[Math.floor(hsh(seed, 5, 60) * 5)], K = kit(w), rim = (a) => f(a, y); roundStop(w, x, z, f, [0, 0.5, 1.1, 2.4, y - 0.01]); bark(w, x, z, f, -0.1, y, c, {});
    K.draw(() => { const N = 40, rr = (a) => f(a, y) * 1.003; K.skin('jkRing', N, 4, (i, j) => { const a = (i % N) / N * TAU, r = rr(a) * j / 4; return [x + Math.cos(a) * r, y + 0.01, z + Math.sin(a) * r]; }, { uv: (i, j, px, py, pz) => [0.5 + (px - x) / (R * 2.5), 0.5 + (pz - z) / (R * 2.5)], c: (i, j, px, py, pz) => mul([1.14, 1.1, 1.02], 0.92 + 0.14 * wav(px, pz, 4)) });
      // (splinters left standing at its rim, no higher than a hand, and a few boughs of moss)
      for (let i = 0; i < 46; i++) { const a = (i + hsh(seed, i, 61)) / 46 * TAU; if (o.open && o.open(a)) continue; const r = rr(a) - 0.1, s = 0.08 + 0.20 * hsh(i, seed, 62), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; K.pipe('jkWood', [[px, y - 0.1, pz, 0.09], [px + (hsh(i, 1, 63) - 0.5) * 0.08, y + s, pz, 0.012]], 4, [0.95, 0.9, 0.82], {}); } });
    rootlets(w, x, z, f, seed, Math.round(6 + R * 1.3), o.skip, 4.6); return { x, z, R, f, c, seed, kind: 'stump', y, rim };
  }
  // a great tree with a hollow through it: two openings across from each other (ax: the way one walks through), a floor about it over them
  const HOL = { half: 1.55, top: 3.5, roof: 4.25 };
  function hollow(w, x, z, R, h, up, ax, seed, o) {
    o = o || {}; const f = trunkFn(R, seed, { flare: 0.26, lobe: 0.09 }), c = BARK[Math.floor(hsh(seed, 5, 60) * 5)], K = kit(w), X = ax === 'x', th = X ? 0 : PI / 2, B = HOL.half, ri = R - 1.25, rib = (a, y) => Math.sin(a * 31 + 1.6 * Math.sin(y * 0.9 + a * 4) + seed), fi = (a, y) => (ri + 0.12 * Math.sin(a * 5 + seed) + 0.06 * Math.sin(y * 2 + a * 3) + 0.05 * rib(a, y)) * (y > 3 ? 1 - 0.05 * (y - 3) : 1);
    roundStop(w, x, z, f, [0, 0.5, 1.1, 2.6, HOL.top], { hole: (px, pz, y) => y > -0.5 && (Math.hypot(px, pz) < ri || Math.abs(X ? pz : px) < B) }); roundStop(w, x, z, f, [HOL.top, HOL.roof], { hole: (px, pz) => Math.hypot(px, pz) < ri * 0.95 }); roundStop(w, x, z, f, [HOL.roof, up - 0.3, up + 2.2, up + 6, 24]);
    const edge = (y, g) => { let a = Math.asin(Math.min(0.95, B / R)); for (let i = 0; i < 8; i++) a = Math.asin(Math.min(0.95, B / g(th + a, y))); return a; }, ys = [-0.1, 0.25, 0.6, 1, 1.5, 2.2, 2.9, HOL.top], yu = [HOL.top - 0.1, 4.4, 5.5, 7, 9, 12, 16, 20, h], rep = Math.round(TAU * R / 3);
    K.shade(x, z, ri + 1.1, 0.5, HOL.roof); K.emit(x, 2.3, z, [1, 0.86, 0.7], 0.5, 3.2); w.addLight(x, 2.6, z, { flame: 0, emit: false, steady: true, intensity: 3.2, range: 9, color: '#ffe2bc', prio: 1 });
    const cc = (i, j, px, y, pz) => greened(mul(c, 0.62 + 0.38 * ss(0, 1.4, y)), (1 - ss(0.4, 4.5, y + wav(px, pz, 9) * 1.2)) * 0.85), cw = (i, j, px, y, pz) => { const a = Math.atan2(pz - z, px - x), d = 0.5 + 0.5 * rib(a, y), g = 1 - ss(0.1, 1.5, y + 0.5 * wav(px * 2, pz * 2, 3)); return greened(mul([0.34, 0.37, 0.39], (0.62 + 0.38 * ss(0, 1.6, y)) * (1.18 - 0.62 * d) * (1 + 0.16 * wav(a * 9, y * 1.3, seed))), g * 0.9); };   // (the clefts between its ribs dark, moss at its foot)
    K.draw(() => {
      for (const s of [0, 1]) {
        const t0 = th + s * PI, wall = (g, mk, fl, yy, col, N, k) => K.skin(mk, N, yy.length - 1, (i, j) => { const y = yy[j], e0 = edge(y, (a) => g(a - th + t0, y)), e1 = edge(y, (a) => g(th - a + t0 + PI, y)), a = lerp(t0 + e0, t0 + PI - e1, i / N), r = g(a, y); return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; }, { flip: fl, uv: (i, j) => [(s + i / N) / 2 * rep * k, yy[j] / 3 * k], c: col });
        wall(f, 'jkBark', true, ys, cc, 17, 1); wall(fi, 'jkWood', false, ys, cw, 62, 2);
        // (the sides of the opening and what is over it)
        for (const q of [-1, 1]) K.skin('jkWood', 2, ys.length - 1, (i, j) => { const y = ys[j], eo = edge(y, (a) => f(q > 0 ? a - th + t0 : t0 - (a - th), y)), ei = edge(y, (a) => fi(q > 0 ? a - th + t0 : t0 - (a - th), y)), ro = f(t0 + q * eo, y), rq = fi(t0 + q * ei, y), po = [Math.cos(t0 + q * eo) * ro, Math.sin(t0 + q * eo) * ro], pi = [Math.cos(t0 + q * ei) * rq, Math.sin(t0 + q * ei) * rq]; return [x + lerp(po[0], pi[0], i / 2), y, z + lerp(po[1], pi[1], i / 2)]; }, { flip: q < 0, uv: (i, j) => [i * 0.5, ys[j] / 1.5], c: cw });
        const eo = edge(HOL.top, (a) => f(a - th + t0, HOL.top)), ei = edge(HOL.top, (a) => fi(a - th + t0, HOL.top)); K.skin('jkWood', 5, 2, (i, j) => { const a = lerp(lerp(-eo, eo, i / 5), lerp(-ei, ei, i / 5), j / 2), r = lerp(f(t0 + lerp(-eo, eo, i / 5), HOL.top), fi(t0 + lerp(-ei, ei, i / 5), HOL.top), j / 2); return [x + Math.cos(t0 + a) * r, HOL.top, z + Math.sin(t0 + a) * r]; }, { uv: (i, j) => [i * 0.4, j * 0.4], c: [0.3, 0.32, 0.33] });
      }
      K.skin('jkBark', 40, yu.length - 1, (i, j) => { const a = (i % 40) / 40 * TAU, r = f(a, yu[j]); return [x + Math.cos(a) * r, yu[j], z + Math.sin(a) * r]; }, { wrap: true, uv: (i, j) => [i / 40 * rep, yu[j] / 3], c: cc });
      K.skin('jkWood', 64, 1, (i, j) => { const a = (i % 64) / 64 * TAU, y = [HOL.top - 0.14, HOL.roof + 0.02][j], r = fi(a, y) - (j ? 0.02 : 0.09); return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; }, { flip: false, uv: (i, j) => [i / 64 * rep * 2, j * 0.5 + 2.33], c: cw });
      K.skin('jkWood', 32, 3, (i, j) => { const a = (i % 32) / 32 * TAU, r = fi(a, HOL.roof) * j / 3; return [x + Math.cos(a) * r, HOL.roof, z + Math.sin(a) * r]; }, { flip: true, uv: (i, j, px, py, pz) => [px / 1.3, pz / 1.3], c: [0.26, 0.27, 0.27] });
      for (let i = 0; i < 9; i++) { const a = i * 0.7 + seed, r = ri * 0.62 * hsh(i, seed, 64), l = 0.5 + hsh(seed, i, 65) * 0.9; K.pipe('jkBark', [[x + Math.cos(a) * r, HOL.roof + 0.05, z + Math.sin(a) * r, 0.05], [x + Math.cos(a) * r + 0.06, HOL.roof - l, z + Math.sin(a) * r, 0.01]], 4, [0.8, 0.7, 0.6], {}); }
    });
    lantern(w, x + (X ? 0 : ri - 0.9), 0, z + (X ? ri - 0.9 : 0), 0.9);
    const g = (a) => f(a, up) + 2.5 + 0.25 * Math.sin(a * 3 + seed); collar(w, x, z, g, up, 0.6, (a) => f(a, up - 1), c, {});
    crown(w, x, z, R, up + 5.5, h, c, 11, seed, o); rootlets(w, x, z, f, seed, 12, (a) => Math.abs(Math.sin(a - th)) < 0.42 || (o.skip && o.skip(a))); girdle(w, x, z, f, up + 2.3); return { x, z, R, f, c, seed, kind: 'hollow', y: up, rim: g, ax };
  }
  // a fallen trunk one walks through: along ax from u0 to u1, its middle at c; open at both ends
  function tunnel(w, ax, u0, u1, c, seed) {
    const K = kit(w), X = ax === 'x', R = 2.75, r1 = 2.1, yc = 2.0, fl = 0.5, col = BARK[Math.floor(hsh(seed, 5, 60) * 5)], L = u1 - u0, ho = (y) => Math.sqrt(Math.max(0, R * R - (y - yc) * (y - yc))), hi = (y) => Math.sqrt(Math.max(0, r1 * r1 - (y - yc) * (y - yc)));
    const put = (v0, v1, y0, y1, e) => { const a = u0 + (e || 0), b = u1 - (e || 0); stop(w, X ? a : c + v0, y0, X ? c + v0 : a, X ? b : c + v1, y1, X ? c + v1 : b, 'wood', { tag: 'bridge' }); };
    put(-2.3, 2.3, -1, fl); for (const [y0, y1] of [[fl, 1.1], [1.1, 1.8], [1.8, 2.6], [2.6, 3.2], [3.2, 3.7], [3.7, 4.1]]) { const m = (y0 + y1) / 2, o = ho(m), i = hi(m); put(-o, -i, y0, y1); put(i, o, y0, y1); } put(-ho(4.25), ho(4.25), 4.1, 4.4); put(-ho(4.6) - 0.1, ho(4.6) + 0.1, 4.4, 4.72);
    for (const [e, s] of [[u0, -1], [u1, 1]]) { const a = Math.min(e, e + s * 0.7), b = Math.max(e, e + s * 0.7); both(w, 'jkMoss', X ? a : c - 1.45, 0, X ? c - 1.45 : a, X ? b : c + 1.45, 0.25, X ? c + 1.45 : b, { c: [0.95, 1, 0.9] }); }
    K.shade(X ? (u0 + u1) / 2 : c, X ? c : (u0 + u1) / 2, 2.6, 0.72, 4);
    K.draw(() => {
      const m = Math.max(5, Math.round(L / 1.1)), N = 26, P = (a, u, r) => { const k = r * (1 + 0.03 * wav(a * 3, u, seed)); return X ? [u, yc + Math.sin(a) * k, c + Math.cos(a) * k] : [c + Math.cos(a) * k, yc + Math.sin(a) * k, u]; }, end = (a, s) => (s > 0 ? u1 : u0) + s * 0.05 * Math.sin(a * 7 + seed);
      K.skin('jkBark', N, m, (i, j) => { const a = (i % N) / N * TAU; return P(a, lerp(end(a, -1), end(a, 1), j / m), R); }, { wrap: true, uv: (i, j) => [i / N * 6, j / m * L / 3], c: (i, j, px, y) => greened(mul(col, 0.66 + 0.34 * ss(0, 1.5, y)), y > 3.6 ? 0.75 : 0.35 * (1 - ss(0, 2, y))) });
      K.skin('jkWood', N, m, (i, j) => { const a = (i % N) / N * TAU; return P(a, lerp(end(a, -1), end(a, 1), j / m), r1); }, { flip: !X, uv: (i, j) => [i / N * 6, j / m * L / 2], c: (i, j, px, y) => mul([0.86, 0.78, 0.68], 0.72 + 0.28 * Math.min(1, Math.abs(j / m - 0.5) * 2)) });
      for (const s of [-1, 1]) K.skin('jkWood', N, 2, (i, j) => { const a = (i % N) / N * TAU, p = P(a, end(a, s), lerp(r1, R, j / 2)); return p; }, { flip: (s > 0) !== X, uv: (i, j) => [i / N * 7, j * 0.3], c: [1, 0.95, 0.86] });
      K.face('jkSoil', X ? [u0, fl + 0.005, c + 1.5] : [c - 1.5, fl + 0.005, u1], X ? [L, 0, 0] : [3, 0, 0], X ? [0, 0, -3] : [0, 0, -L], [0, 1, 0], X ? [u0 / 5, 0, u1 / 5, 0.6] : [0, u0 / 5, 0.6, u1 / 5], [0.95, 0.95, 0.9]);
    });
  }
  // a fallen trunk that lies whole: cover. R its radius
  function log(w, ax, u0, u1, c, R, seed) {
    const K = kit(w), X = ax === 'x', yc = R * 0.82, col = BARK[Math.floor(hsh(seed, 5, 60) * 5)], ho = (y) => Math.sqrt(Math.max(0, R * R - (y - yc) * (y - yc))), put = (v, y0, y1) => stop(w, X ? u0 : c - v, y0, X ? c - v : u0, X ? u1 : c + v, y1, X ? c + v : u1, 'wood'); const top = yc + R; put(R * 0.97, -0.6, yc + R * 0.42); put(ho(yc + R * 0.6), yc + R * 0.42, yc + R * 0.76); put(ho(yc + R * 0.88), yc + R * 0.76, top - 0.03 * R);
    K.draw(() => { const L = u1 - u0, m = Math.max(3, Math.round(L / 1.1)), N = 16, P = (a, u, r) => (X ? [u, yc + Math.sin(a) * r, c + Math.cos(a) * r] : [c + Math.cos(a) * r, yc + Math.sin(a) * r, u]); K.skin('jkBark', N, m, (i, j) => { const a = (i % N) / N * TAU, u = lerp(u0, u1, j / m); return P(a, u, R * (1 + 0.035 * wav(a * 3, u, seed))); }, { wrap: true, uv: (i, j) => [i / N * Math.max(1, Math.round(R * 2)), j / m * L / 3], c: (i, j, px, y) => greened(mul(col, 0.66 + 0.34 * ss(0, 0.9, y)), y > yc + R * 0.5 ? 0.85 : 0.3) });
      for (const [u, s] of [[u0, -1], [u1, 1]]) K.skin('jkRing', N, 2, (i, j) => P((i % N) / N * TAU, u + s * 0.02, R * j / 2 * 1.02), { flip: (s > 0) !== X, uv: (i, j) => { const a = i / N * TAU; return [0.5 + Math.cos(a) * j * 0.24, 0.5 + Math.sin(a) * j * 0.24]; }, c: [1.05, 1, 0.9] });
      for (let i = 0; i < 3; i++) { const u = lerp(u0, u1, 0.2 + 0.28 * i + 0.1 * hsh(seed, i, 66)), a = 0.7 + hsh(i, seed, 67) * 1.7, p = P(a, u, R * 0.9), q = P(a, u, R + 0.25 + 0.3 * hsh(seed, i, 68)); K.pipe('jkBark', [[...p, 0.11], [...q, 0.05]], 6, col, {}); } });
  }
  // ---- small things
  function boulder(w, x, z, R, h, seed) {
    const K = kit(w), f = (a, y) => R * (1 + 0.13 * Math.sin(a * 2 + seed) + 0.07 * Math.sin(a * 5 + seed * 3 + y * 2)) * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, y) / h, 3)), 0.42); for (let k = 0, ys = [0, 0.5, 0.78, 0.93]; k < 3; k++) { const y0 = ys[k] * h, y1 = ys[k + 1] * h, ym = (y0 + y1) / 2; if (w.jkLedges) w.jkLedges.push([x, z, R * 1.25, y1]); raster(w, x - R * 1.3, z - R * 1.3, x + R * 1.3, z + R * 1.3, (px, pz) => Math.hypot(px - x, pz - z) <= f(Math.atan2(pz - z, px - x), ym), k ? y0 : -0.5, y1, 'stone', Math.max(0.3, R / 4)); }
    K.draw(() => { const N = 18, ys = [-0.1, 0.25, 0.5, 0.7, 0.84, 0.94, 0.985, 1]; K.skin('jkStone', N, 7, (i, j) => { const a = (i % N) / N * TAU, y = ys[j] * h, r = f(a, y) * (1 + 0.05 * wav(a * 4, y * 3, seed)); return [x + Math.cos(a) * r, Math.min(y, h * 0.95) , z + Math.sin(a) * r]; }, { wrap: true, uv: (i, j, px, y, pz) => [(px + pz * 0.6) / 1.5, (y + pz * 0.7) / 1.5], c: (i, j, px, y, pz, ny) => greened(mul([1, 1, 0.96], 0.66 + 0.34 * ss(0, 0.7, y)), ss(0.35, 0.85, Math.abs(ny)) * 0.8) }); });
  }
  function snag(w, x, z, R, h, seed) { const f = trunkFn(R, seed, { flare: 0.6, lobe: 0.15 }), c = BARK[Math.floor(hsh(seed, 5, 60) * 5)], k = (hsh(seed, 7, 69) - 0.5) * 0.02, K = kit(w); roundStop(w, x, z, f, [0, 0.5, 2]); roundStop(w, x, z, f, [2, Math.min(h, 12)], { cap: true }); bark(w, x, z, f, -0.1, h, c, { seg: 10, bend: (y) => k * Math.max(0, y - 6) * Math.max(0, y - 6) }); K.draw(() => { for (let i = 0; i < 5; i++) { const y = lerp(4.5, h * 0.95, (i + 0.5) / 5), a = i * 2.4 + seed; bough(K, x + Math.cos(a) * R * 0.6 + k * Math.max(0, y - 6) * Math.max(0, y - 6), y, z + Math.sin(a) * R * 0.6, a, 0.5, 2 + 2 * hsh(seed, i, 70), R * 0.3, c, 1); } }); rootlets(w, x, z, f, seed, 4, null, 2.2); }
  function smallStump(w, x, z, R, h, seed) { const f = trunkFn(R, seed, { flare: 0.5, lobe: 0.16 }), K = kit(w), c = BARK[Math.floor(hsh(seed, 5, 60) * 5)]; roundStop(w, x, z, f, [0, h * 0.5, h]); bark(w, x, z, f, -0.1, h, c, { seg: 16 }); K.draw(() => K.skin('jkRing', 16, 2, (i, j) => { const a = (i % 16) / 16 * TAU, r = f(a, h) * j / 2 * 1.01; return [x + Math.cos(a) * r, h + 0.005, z + Math.sin(a) * r]; }, { uv: (i, j, px, py, pz) => [0.5 + (px - x) / (R * 2.5), 0.5 + (pz - z) / (R * 2.5)], c: [1.1, 1.05, 0.96] })); rootlets(w, x, z, f, seed, 5, null, 2); }
  // a lantern of stone: its fire is small and steady
  function lantern(w, x, y, z, s) {
    const K = kit(w), c = [1, 1.02, 0.96]; s = s || 1; for (const [a, y0, y1] of [[0.33, 0, 0.28], [0.17, 0.28, 0.92], [0.27, 0.92, 1.4], [0.34, 1.4, 1.62]]) stop(w, x - a * s, y + y0 * s, z - a * s, x + a * s, y + y1 * s, z + a * s, 'stone'); w.addLight(x, y + 1.35 * s, z, { flame: 0, emit: false, steady: true, intensity: 7, range: 10, color: '#ffb060', prio: 1 }); K.emit(x, y + 1.5 * s, z, [1, 0.62, 0.28], 1.5, 3.4);
    K.draw(() => { const S = (a, y0, y1, k, o) => K.box('jkStone', x - a * s, y + y0 * s, z - a * s, x + a * s, y + y1 * s, z + a * s, Object.assign({ c: mul(c, k), uv: 1.5, st: 0.8, g: 0 }, o)); S(0.34, 0, 0.16, 0.8); S(0.26, 0.16, 0.28, 0.9); S(0.13, 0.28, 0.92, 0.95); S(0.27, 0.92, 1.06, 1); for (const a of [-1, 1]) for (const b of [-1, 1]) K.box('jkStone', x + (a * 0.19 - 0.05) * s, y + 1.06 * s, z + (b * 0.19 - 0.05) * s, x + (a * 0.19 + 0.05) * s, y + 1.4 * s, z + (b * 0.19 + 0.05) * s, { c, uv: 1.5, g: 0 }); K.box('jkGlow', x - 0.17 * s, y + 1.08 * s, z - 0.17 * s, x + 0.17 * s, y + 1.38 * s, z + 0.17 * s, { c: [2.2, 1.25, 0.5], raw: true, g: 0 }); S(0.36, 1.4, 1.5, 1); S(0.25, 1.5, 1.62, 0.95); S(0.10, 1.62, 1.8, 0.9); K.halo(x, y + 0.03, z, [0, 1, 0], 2.6, [1, 0.6, 0.28], 0.22); });
  }
  // green things that no one is stopped by: ferns, tufts, twigs. taken(x, z): where none grow
  function greenery(w, W, D, n, taken, seed) {
    const K = kit(w); K.draw(() => { for (let i = 0; i < n; i++) { const x = 1.5 + hsh(i, seed, 80) * (W - 3), z = 1.5 + hsh(seed, i, 81) * (D - 3), k = hsh(i, seed, 82); if (wav(x * 0.5, z * 0.5, 6) + 0.35 * wav(x * 2, z * 2, 1) < -0.25 + k * 0.5 || taken(x, z) || Math.abs(w.floorBelow(x, 1.2, z)) > 0.12) continue;
      const fern = k < 0.34, tw = k > 0.9, h = fern ? 0.5 + k * 1.2 : tw ? 0.5 : 0.24 + 0.3 * hsh(i, 3, 83), id = fern ? CARD.fern[i % 2] : tw ? CARD.twig[0] : CARD.grass[i % 2], a = i * 1.7, m = fern ? 3 : 2; for (let q = 0; q < m; q++) K.card(id, x, -0.03, z, a + q * PI / m, h * (fern ? 1.9 : tw ? 1.2 : 1.5), h, (hsh(i, q, 84) - 0.5) * 0.25, tin([1.5, 1.5, 1.4], [0.9 + 0.2 * k, 1, 0.9])); } });
  }

  // ================================================================ the bounds of a place
  // the wall of a place: trunks so near each other that nobody passes, their bark the wall. From a to b along a side; deep(u): how far it
  // stands into the place at u; over ten metres up they come apart
  const WTOP = 34;
  function wallOf(w, side, W, D, a, b, o) {
    if (b - a < 0.3) return; o = o || {}; const K = kit(w), X = side === 'W' || side === 'E', n = side === 'W' || side === 'N' ? 1 : -1, at0 = o.at !== undefined ? o.at : n > 0 ? 0 : X ? W : D, L = b - a, T = [], m = Math.max(1, Math.round(L / 4.6)), most = o.most === undefined ? 1.45 : o.most;
    for (let i = 0; i < m; i++) { const k = hsh(a + i * 3.7, at0 + n, 90), u = a + L * (i + 0.5 + (m > 1 ? (k - 0.5) * 0.3 : 0)) / m, r = L / m * (0.52 + 0.16 * hsh(u, at0, 91)); T.push({ u, r, e: Math.min(most, r * 0.9) * (0.45 + 0.55 * hsh(at0, u, 92)), h: WTOP - 10 * hsh(u, n, 93), c: BARK[Math.floor(hsh(u, 3, 94) * 5)] }); }
    const ends = (u) => Math.min(ss(a - 0.01, a + (o.capA ? 0 : 1.2), u) , ss(b + 0.01, b - (o.capB ? 0 : 1.2), u)), prof = (u, y) => { let d = lerp(0, -7, ss(7.5, 15, y)); const e = ends(u); for (const t of T) { const r = t.r * (1 - 0.011 * y) + 0.22 * Math.exp(-Math.max(0, y) / 0.7), v = u - t.u; if (Math.abs(v) < r) { const q = Math.sqrt(r * r - v * v) - r + t.e * (e < 1 ? e : 1) + 0.1 * Math.exp(-y / 0.7); if (q > d) d = q; } } return d > 0.05 && most > 0.3 ? d + 0.12 * (1 + wav(u * 1.5, at0 + 3, 5)) * e * Math.min(1, d * 2) * (1 - ss(5, 8, y)) : d; };
    // the boxes: half a metre of wall each, alike ones in one
    { const s = 0.5, k = Math.max(1, Math.round(L / s)), R = []; for (let i = 0; i < k; i++) { const u0 = a + L * i / k, u1 = a + L * (i + 1) / k, d = Math.max(0, prof((u0 + u1) / 2, 1.6)), q = R[R.length - 1]; if (q && Math.abs(q.d - d) < 0.09) q.u1 = u1; else R.push({ u0, u1, d }); } for (const r of R) { const p0 = o.back !== undefined ? o.back : at0 - n * 3, p1 = at0 + n * r.d; stop(w, X ? Math.min(p0, p1) : r.u0 - (r.u0 < a + 0.01 && o.capA ? 3 : 0), -1, X ? r.u0 - (r.u0 < a + 0.01 && o.capA ? 3 : 0) : Math.min(p0, p1), X ? Math.max(p0, p1) : r.u1 + (r.u1 > b - 0.01 && o.capB ? 3 : 0), 24, X ? r.u1 + (r.u1 > b - 0.01 && o.capB ? 3 : 0) : Math.max(p0, p1)); } }
    K.draw(() => {
      const nu = Math.max(3, Math.round(L / 0.42)), ys = [-0.1, 0.35, 0.9, 1.7, 3, 5, 7.5, 9.5, 12, 15]; const c = (i, j, x, y, z) => { const u = X ? z : x; let bt = null, bd = 9; for (const t of T) { const q = Math.abs(u - t.u) / t.r; if (q < bd) { bd = q; bt = t; } } const k = (0.60 + 0.40 * ss(0, 1.6, y)) * lerp(1.06, 0.34, ss(0.5, 0.92, bd)) * (1 + 0.2 * wav(u * 0.37, y * 0.3, 13)); return greened(mul(bt.c, k), (1 - ss(0.4, 5, y + wav(u, y * 0.3, 9) * 1.5)) * 0.8); };
      K.skin('jkBark', nu, ys.length - 1, (i, j) => { const u = a + L * i / nu, y = ys[j], d = prof(u, y); return X ? [at0 + n * d, y, u] : [u, y, at0 + n * d]; }, { flip: X ? n > 0 : n < 0, uv: (i, j) => { const u = a + L * i / nu, y = ys[j]; return [u / 3 + 0.26 * Math.sin(y * 0.4 + u * 0.19 + at0), y / 3 + 0.2 * wav(u * 0.42, y * 0.16, 11) + 0.37 * Math.sin(u * 0.13 + at0)]; }, c });   // (drawn askew a little, more here and less there: the same plate of bark is not met again every three metres)
      // (each of them up to its head, and the boughs of some)
      T.forEach((t) => { const cx = at0 + n * (t.e - t.r), y0 = 8, f = (y) => t.r * (1 - 0.011 * y); const yy = [y0, 12, 17, 23, t.h, t.h + 3.5, t.h + 4.6], lean = [0, 0, 0, 0, 0.15, 0.5, 0.9].map((v) => v * (hsh(t.u, 9, 98) - 0.5) * 3); K.skin('jkBark', 14, 6, (i, j) => { const an = (i % 14) / 14 * TAU, r = f(yy[j]) * [0.985, 0.985, 0.97, 0.92, 0.74, 0.5, 0.05][j], p = [cx + Math.cos(an) * r, t.u + Math.sin(an) * r + lean[j]]; return X ? [p[0], yy[j], p[1]] : [p[1], yy[j], p[0]]; }, { wrap: true, hole: (i) => Math.cos((i + 0.5) / 14 * TAU) * n < -0.4, uv: (i, j) => [i / 14 * Math.round(TAU * t.r / 3), yy[j] / 3], c: mul(t.c, 0.96) }); for (let i = 0; i < (o.boughs === undefined ? 3 : o.boughs); i++) { const y = 10 + i * 6 + hsh(t.u, i, 95) * 3, an = (n > 0 ? 0 : PI) + (hsh(i, t.u, 96) - 0.5) * 2, p = X ? [cx + Math.cos(an) * f(y) * 0.8, t.u + Math.sin(an) * f(y) * 0.8] : [t.u + Math.sin(an) * f(y) * 0.8, cx + Math.cos(an) * f(y) * 0.8]; bough(K, p[0], y, p[1], X ? an : PI / 2 - an, 0.3 + 0.4 * hsh(t.u, i, 97), 5 + 4 * hsh(i, t.u, 98), 0.34, t.c, 0); } for (let i = 0; i < 3; i++) { const y = t.h - 5 + i * 2.6, an = (hsh(i, t.u, 99) - 0.5) * 5 + (n > 0 ? 0 : PI), p = X ? [cx, t.u] : [t.u, cx]; bough(K, p[0], y, p[1], X ? an : PI / 2 - an, 0.45, 6, 0.3, t.c, 1); } });
    });
  }
  // the wood beyond: trunks in the haze, one behind another (drawn only)
  function beyond(w, W, D) {
    const K = kit(w); K.draw(() => { for (let i = 0; i < 110; i++) { const a = (i + hsh(i, 1, 100) * 0.9) / 110 * TAU, ux = Math.cos(a), uz = Math.sin(a), t = Math.min((W / 2 + 5) / Math.max(0.001, Math.abs(ux)), (D / 2 + 5) / Math.max(0.001, Math.abs(uz))) + 3 + Math.pow(hsh(i, 2, 101), 1.4) * 46, x = W / 2 + ux * t, z = D / 2 + uz * t, r = 0.8 + hsh(i, 3, 102) * 2.2, h = 26 + hsh(i, 4, 103) * 20; if (x > -7 && x < W + 7 && z > -18 && z < D + 14) continue; const c = mul(BARK[i % 5], 0.9); K.pipe('jkFar', [[x, 2, z, r], [x, h * 0.5, z, r * 0.82], [x + 0.6, h, z, r * 0.6], [x + 0.9, h + 3, z + 0.3, r * 0.42], [x + 1.1, h + 4, z + 0.4, 0.05]], 8, c, {}); for (let q = 0; q < 4; q++) { const y = h * (0.42 + q * 0.14), b = i * 1.3 + q * 2.2, l = 4 + 4 * hsh(i, q, 104); K.pipe('jkFar', [[x, y, z, r * 0.22], [x + Math.cos(b) * l * 0.5, y + l * 0.24, z + Math.sin(b) * l * 0.5, r * 0.13], [x + Math.cos(b) * l, y + l * 0.62, z + Math.sin(b) * l, 0.03]], 4, c, {}); } } });
  }
  function ground(w, W, D) {
    const K = kit(w), c = w.addCollider(0, -14, 0, W, 0, D, { surf: 'grass' }); c.vis = true; c.noFire = true; c.mk = 'jkSoil';
    K.draw(() => { const s = 1.5, nx = Math.ceil(W / s), nz = Math.ceil(D / s); K.skin('jkSoil', nx, nz, (i, j) => { const x = W * i / nx, z = D * j / nz, e = Math.min(1, Math.min(x, z, W - x, D - z) / 3); return [x, 0.035 * wav(x * 0.9, z * 0.9, 2) * e - 0.012, z]; }, { flip: true, uv: (i, j, x, y, z) => [x / 5, -z / 5], c: (i, j, x, y, z) => { const k = ss(-0.3, 0.6, wav(x * 0.22, z * 0.22, 8)); return [lerp(1.25, 1.0, k) * (1 + 0.1 * wav(x, z, 1)), lerp(1.14, 1.12, k) * (1 + 0.1 * wav(x, z, 1)), lerp(1.0, 0.82, k)]; } }); });
  }
  // ---- the gates: the boxes and the rules of every field's (perimeter), drawn as this field has them: hewn posts and beams, a rope with its
  // papers across, a lamp on either side; behind, a way dug under the roots, closed by a door of logs
  const BAY_W = 4.9;
  function gates(w, rng, W, D, h, o) {
    const n0 = w.colliders.length, K = kit(w), got = silent(w, () => H.perimeter(w, rng, W, D, Object.assign({ beams: 0, walls: false, stub: 0, h: 12 }, o)));
    for (let i = n0; i < w.colliders.length; i++) { const c = w.colliders[i]; c.vis = true; c.noFire = true; c.mk = 'jkWood'; if (c.surf === 'stone' || !c.surf) c.surf = 'wood'; }
    const cx = W / 2, cove = w.arrCove, ex = w.exits.slice(), y = (o && o.southY) || 0, cc = [0.66, 0.66, 0.66], GOLD = [1, 0.76, 0.5];
    const frame = (x, z, n, lit) => {
      const Z = (a, b) => (n > 0 ? [z + a, z + b] : [z - b, z - a]), B = (mk, x0, y0, d0, x1, y1, d1, c, oo) => { const q = Z(d0, d1); K.box(mk, x + x0, y + y0, q[0], x + x1, y + y1, q[1], Object.assign({ c, uv: 2 }, oo)); };
      for (const s of [-1, 1]) { const q = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)], p = q(2.6, 4.2), k = q(1.9, 2.6), e = q(2.5, 4.3); B('jkWood', p[0], 0, 0, p[1], 7.2, 1.3, cc); B('jkWood', k[0], 6, 0, k[1], 7.2, 1.3, mul(cc, 0.9), { g: 0 }); B('jkStone', e[0], 0, 0, e[1], 0.5, 1.4, [0.95, 0.98, 0.92], { uv: 1.5 }); for (const v of [2.3, 4.8]) B('jkWood', e[0] + 0.03, v, 0, e[1] - 0.03, v + 0.22, 1.35, mul(cc, 0.62), { g: 0 }); }
      B('jkWood', -4.9, 7.2, -0.1, 4.9, 8.0, 1.45, mul(cc, 0.95), { g: 0 }); B('jkWood', -4.4, 8.0, 0.05, 4.4, 8.3, 1.3, mul(cc, 0.7), { g: 0 }); B('jkWood', -5.1, 8.3, -0.15, 5.1, 8.9, 1.55, mul(cc, 1.05), { g: 0 }); B('jkMoss', -5.12, 8.88, -0.17, 5.12, 8.97, 1.57, [1, 1, 0.95], { g: 0 });
      // (the rope sags over the opening, papers hang from it, over the heads of all)
      const P = [], zz = Z(1.52, 1.52)[0]; for (let i = 0; i <= 16; i++) { const u = i / 16 * 2 - 1; P.push([x + u * 2.7, y + 7.0 - 0.42 * (1 - u * u), zz, 0.13 - 0.05 * u * u]); } K.pipe('jkRope', P, 8, [1.1, 1.05, 0.92], {}); for (const u of [-0.72, -0.3, 0.3, 0.72]) paper(K, x + u * 2.7, y + 6.9 - 0.42 * (1 - u * u), Z(1.6, 1.6)[0], 0, 1.05);
      if (lit) for (const s of [-1, 1]) { const q = Z(1.32, 1.66); K.box('jkGlow', x + s * 3.4 - 0.15, y + 3.55, q[0] + 0.03, x + s * 3.4 + 0.15, y + 4.05, q[1] - 0.03, { c: [2.3, 1.4, 0.62], raw: true, g: 0 }); for (const v of [3.47, 4.05]) K.box('jkWood', x + s * 3.4 - 0.2, y + v, q[0], x + s * 3.4 + 0.2, y + v + 0.08, q[1] + 0.02, { c: mul(cc, 0.5), g: 0 }); for (const a of [-0.17, 0.17]) K.box('jkWood', x + s * 3.4 + a - 0.02, y + 3.5, q[1] - 0.03, x + s * 3.4 + a + 0.02, y + 4.1, q[1] + 0.01, { c: mul(cc, 0.5), g: 0 }); K.halo(x + s * 3.4, y + 3.8, Z(1.34, 1.34)[0], [0, 0, n], 1.1, GOLD, 0.3); K.halo(x + s * 3.4, y + 3.8, Z(1.7, 1.7)[0], [0, 0, n], 2.3, GOLD, 0.26); }
      if (lit) lamps(x, B, Z);
    };
    // over each gate, higher than the boughs and than its sign: a rack of poles with three great lamps in it. Their shine is not lost in the mist, so that from
    // wherever the fight ended one sees over the heads of the roots which way the gates are, and how many
    const lamps = (x, B, Z) => {
      const dk = mul(cc, 0.55); for (const s of [-1, 1]) B('jkWood', s * 4.1 - 0.13, 8.9, 0.5, s * 4.1 + 0.13, 18.4, 0.76, mul(cc, 0.8), { g: 0 }); for (const [v, e] of [[17.8, 4.9], [13.7, 4.3]]) B('jkWood', -e, v, 0.45, e, v + 0.26, 0.81, mul(cc, 0.85), { g: 0 }); B('jkMoss', -4.9, 18.055, 0.44, 4.9, 18.1, 0.82, [1, 1, 0.95], { g: 0 });
      for (const u of [-2.6, 0, 2.6]) { const h = u ? 16.0 : 15.7; K.pipe('jkRope', [[x + u, y + 17.8, Z(0.63, 0.63)[0], 0.035], [x + u, y + h + 0.95, Z(0.63, 0.63)[0], 0.035]], 4, [1, 0.95, 0.8], {}); B('jkGlow', u - 0.34, h - 0.5, 0.29, u + 0.34, h + 0.7, 0.97, [2.6, 1.6, 0.72], { raw: true, g: 0 }); for (const v of [-0.62, 0.7]) B('jkWood', u - 0.42, h + v, 0.21, u + 0.42, h + v + 0.12, 1.05, dk, { g: 0 }); for (const a of [-0.36, 0.36]) for (const b of [0.27, 0.99]) B('jkWood', u + a - 0.03, h - 0.5, b - 0.03, u + a + 0.03, h + 0.7, b + 0.03, dk, { g: 0 }); K.halo(x + u, y + h + 0.1, Z(1.1, 1.1)[0], [0, 0, 1], 3.1, GOLD, 0.5); }
    };
    for (const e of ex) { K.emit(e.x, 15.6, 2.6, GOLD, 0.8, 5); const c = stop(w, e.x - 2.5, 6, -3, e.x + 2.5, h, 0); c.navIgnore = true; for (const s of [-1, 1]) K.emit(e.x + s * 3.0, 3.8, 3.4, GOLD, 0.62, 4.6); K.emit(e.x, 7.4, 3.2, [1, 0.9, 0.76], 0.5, 4); for (const z of [-3, -8]) K.emit(e.x, 4.2, z, GOLD, 0.9, 4); for (const s of [-1, 1]) w.addLight(e.x + s * 3.4, 3.8, 2.2, { flame: 0, emit: false, steady: true, intensity: 7, range: 11, color: '#ffb468', prio: 1.1 }); }
    if (!cove) K.emit(cx, 4, D - 2.4, GOLD, 0.9, 5);
    K.draw(() => {
      for (const e of ex) { frame(e.x, 0, 1, true); const x0 = e.x - 2.5, x1 = e.x + 2.5, dk = [0.8, 0.78, 0.74]; K.face('jkSoil', [x0, 0.004, 0], [5, 0, 0], [0, 0, -12], [0, 1, 0], [0, 0, 1, 2.4], [1, 1, 0.95]); K.face('jkRoot', [x0, 0, 0], [0, 0, -12], [0, 6, 0], [1, 0, 0], [0, 0, 3, 1.5], dk); K.face('jkRoot', [x1, 0, 0], [0, 0, -12], [0, 6, 0], [-1, 0, 0], [0, 0, 3, 1.5], dk); K.face('jkRoot', [x0, 6, 0], [5, 0, 0], [0, 0, -12], [0, -1, 0], [0, 0, 1.2, 3], dk); K.face('jkRoot', [x0, 0, -12], [5, 0, 0], [0, 6, 0], [0, 0, 1], [0, 0, 1.2, 1.5], mul(dk, 0.7)); }
      frame(cx, D, -1, false); if (!cove) doorOf((mk, x0, y0, z0, x1, y1, z1, c) => K.box(mk, x0, y0, z0, x1, y1, z1, { c, g: 0.2 }, MM(cx, y, D - 0.1, 0, PI, 0)), [1, 1, 1]);
    });
    w.deferred.push((grp) => {
      const tmp = new THREE.Group(); for (const f of got) f(tmp);
      ex.forEach((e) => { const pc = e.portcullis; if (!pc) return; while (pc.children.length) pc.remove(pc.children[0]); const B = new G.Batch(), L = K.light(e.x, 2.4, 1.2); doorOf((mk, x0, y0, z0, x1, y1, z1, c) => T0.bxm(B, I4, mk, x0, y0, z0, x1, y1, z1, { uv: 2, tint: tin(c, L), g: 0.6 }), [1, 1, 1]); B.build(w.mats, pc, true, null); grp.add(pc); if (e.glow) grp.add(e.glow); });
    });
    return ex;
  }
  // a door of logs, 5 by 6 m, its foot at 0, its face at z = 0
  function doorOf(bx, k) { const n = 9; for (let i = 0; i < n; i++) { const x = -2.5 + i * 5 / n, q = 0.82 + 0.3 * hsh(i, 1, 110), d = 0.03 * (i % 2); bx('jkWood', x + 0.01, 0, -0.1 + d, x + 5 / n - 0.01, 6.0, 0.02 + d, [0.6 * q * k[0], 0.58 * q * k[1], 0.56 * q * k[2]]); } for (const y of [0.9, 3, 5.1]) bx('jkWood', -2.5, y, 0.02, 2.5, y + 0.28, 0.1, [0.5 * k[0], 0.43 * k[1], 0.36 * k[2]]); }
  // the wall round a gate: earth held by roots, flat, nothing on it to be taken for anything else
  function bay(w, x, z, n, h, open) {
    const K = kit(w), T = 3, z0 = n > 0 ? z - T : z, z1 = n > 0 ? z : z + T; for (const s of [-1, 1]) stop(w, Math.min(x + s * open, x + s * BAY_W), -1, z0, Math.max(x + s * open, x + s * BAY_W), h, z1);
    K.draw(() => { const F0 = (x0, x1, ys) => K.skin('jkRoot', Math.max(2, Math.round((x1 - x0) / 0.8)), ys.length - 1, (i, j) => { const nu = Math.max(2, Math.round((x1 - x0) / 0.8)), px = lerp(x0, x1, i / nu), y = ys[j]; return [px, y, z - n * 5 * ss(10, 17, y + 1.5 * Math.abs(px - x) / BAY_W)]; }, { flip: n < 0, uv: (i, j, px, y) => [px / 4, y / 4], c: (i, j, px, y) => greened(mul([0.95, 0.9, 0.84], 0.66 + 0.34 * ss(0, 1.5, y)), 0.25 + 0.3 * wav(px, y, 3)) }); F0(x - BAY_W - 0.3, x - 2.5, [0, 0.8, 2, 4, 6]); F0(x + 2.5, x + BAY_W + 0.3, [0, 0.8, 2, 4, 6]); F0(x - BAY_W - 0.3, x + BAY_W + 0.3, [6, 8, 10, 12, 14, 17]);
      for (const s of [-0.55, 0.5]) { const X = x + s * BAY_W, zc = z - n * 6.5, c = BARK[Math.floor(hsh(X, z, 111) * 5)]; K.pipe('jkBark', [[X, 6, zc, 2.3], [X, 15, zc, 2.0], [X, 27, zc, 1.7], [X + s, 35, zc, 1.3]], 14, c, {}); for (let i = 0; i < 3; i++) bough(K, X, 15 + i * 5, zc + n * 1.5, (n > 0 ? PI / 2 : -PI / 2) + (i - 1) * 0.8, 0.5, 7, 0.36, c, 0); } });
  }
  // the four sides of a place, its gates in them
  function bounds(w, rng, W, D, gxs, o) {
    gates(w, rng, W, D, 24, { gates: o.gates }); let x = 0; gxs.forEach((g, i) => { wallOf(w, 'N', W, D, x, g - BAY_W, { capA: i === 0, most: 1.2 }); bay(w, g, 0, 1, 24, 2.5); x = g + BAY_W; }); wallOf(w, 'N', W, D, x, W, { capB: true, most: 1.2 });
    wallOf(w, 'S', W, D, 0, W / 2 - BAY_W, { capA: true }); wallOf(w, 'S', W, D, W / 2 + BAY_W, W, { capB: true }); bay(w, W / 2, D, -1, 24, 4.6); stop(w, W / 2 - 4.6, w.arrCove ? 8.4 : 6, D, W / 2 + 4.6, 24, D + 3).navIgnore = true;
    for (const s of ['W', 'E']) wallOf(w, s, W, D, 0, D, {});
  }

  // ================================================================ the mist
  // It lies in sheets one over another from the ground to the height of a man, always there, moving slowly with the time of the game. In
  // it the eye is stopped some way off by the haze of the scene; the higher the eye, the thinner that is (the haze itself is never changed for
  // others to read: only while the picture is drawn). Foes and gates near by are seen in it
  const MIST_VS = 'attribute float aK; varying float vK; varying vec3 vP; varying float vD; uniform float uT; void main(){ vec4 p = modelMatrix * vec4(position, 1.); p.y += .13 * sin(p.x * .9 + p.y * 7. + uT * .21) + .11 * sin(p.z * 1.1 - p.y * 5. - uT * .17) + .06 * sin((p.x + p.z) * 1.9 + uT * .3); vP = p.xyz; vK = aK; vec4 m = viewMatrix * p; vD = -m.z; gl_Position = projectionMatrix * m; }';
  const MIST_FS = `uniform float uT; uniform vec3 uC; uniform float uA; uniform vec3 uE; uniform vec4 uR; varying float vK; varying vec3 vP; varying float vD;
    float h2(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }
    void main(){
      vec2 q = vP.xz * .085 + vec2(uT * .018 + vP.y * .9, uT * .011 - vP.y * .6); float n = vn(q) * .55 + vn(q * 2.3 + vec2(uT * .03, 0.)) * .3 + vn(q * 5.1 - vec2(0., uT * .04)) * .15;
      float d = distance(vP, uE), ab = smoothstep(.3, 3.2, uE.y - vP.y), e = min(min(vP.x - uR.x, uR.z - vP.x), min(vP.z - uR.y, uR.w - vP.z));
      float a = uA * vK * smoothstep(.26, .74, n) * mix(.38 * smoothstep(1.2, 9., d) * smoothstep(.0, .07, abs(uE.y - vP.y) / d), 1., ab) * (1. - .34 * smoothstep(.4, 2.1, vP.y)) * smoothstep(0., 1.5, e); if (a < .004) discard; gl_FragColor = vec4(uC, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const SHEETS = [0.24, 0.44, 0.66, 0.88, 1.12, 1.36, 1.62, 1.9, 2.2];
  const M = (JK.mist = { on: 0.21, w: null, mesh: null });
  function mist(w, x0, z0, x1, z1, k) {
    w.jkMist = { k: k || 1 }; w.deferred.push((grp) => {
      const g = new THREE.BufferGeometry(), p = [], ak = [], ix = []; const nx = Math.ceil((x1 - x0) / 2.4), nz = Math.ceil((z1 - z0) / 2.4); // (how freely it lies at each place: near nothing against a trunk, a root, a wall, so that no sheet is seen to end on one)
      const fr = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = lerp(x0, x1, i / nx), z = lerp(z0, z1, j / nz), c = (q) => w.boxFree(x - q, 0.35, z - q, x + q, 2.0, z + q); fr.push(c(2.0) ? 1 : c(1.2) ? 0.5 : 0.06); }
      SHEETS.forEach((y) => { const b = p.length / 3; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { p.push(lerp(x0, x1, i / nx), y, lerp(z0, z1, j / nz)); ak.push(fr[j * (nx + 1) + i]); if (i < nx && j < nz) { const q = b + j * (nx + 1) + i; ix.push(q, q + nx + 2, q + 1, q, q + nx + 1, q + nx + 2); } } }); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(ak, 1)); g.setIndex(ix);
      const mat = mistMat(), m = new THREE.Mesh(g, mat); mat.uniforms.uR.value.set(x0, z0, x1, z1); m.name = 'jkMist'; m.frustumCulled = false; m.renderOrder = 6; m.castShadow = m.receiveShadow = false; m.userData.noAudit = true; m.onBeforeRender = (r, s, cam) => { const u = mat.uniforms; u.uT.value = (G.game && G.game.time || 0) % 7200; u.uE.value.setFromMatrixPosition(cam.matrixWorld); if (s.fog) u.uC.value.copy(s.fog.color).multiplyScalar(1.06); u.uA.value = M.on * (w.jkMist.k || 1); mat.uniformsNeedUpdate = true; }; grp.add(m);
    });
  }
  const mistMat = () => gk('mistM', () => new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(0xaabbaa) }, uA: { value: 0.3 }, uE: { value: V(0, 0, 0) }, uR: { value: new THREE.Vector4(0, 0, 1, 1) } }, vertexShader: MIST_VS, fragmentShader: MIST_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  JK.haze = (y) => lerp(1, 0.36, ss(2.7, 6.3, y));
  function hazeHook() { const R = G.renderer; if (!R || !R.render || R.render._jk) return; const r0 = R.render, e = V(0, 0, 0), f = function (s, c) { const w = G.world, fg = s && s === G.scene && s.fog; if (!fg || !w || w.biome !== 'jukai' || !c || !fg.isFogExp2) return r0.apply(this, arguments); const d = fg.density; e.setFromMatrixPosition(c.matrixWorld); fg.density = Math.min(d, 0.034) * JK.haze(e.y); try { return r0.apply(this, arguments); } finally { fg.density = d; } }; f._jk = true; R.render = f; }

  // ================================================================ the area
  // Three by three places for the great trees, twenty-five metres apart. What lies between two neighbours: 'L' a bough from one to the other,
  // 'a' / 'b' a root that comes down from the first / the second of them, 'T' a fallen trunk to walk through, '' open
  JK.LAYOUTS = ['ring', 'heart', 'fallen'];
  const RING = [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [2, 1], [2, 0], [1, 0]];
  const ek = (p, q) => (p[0] < q[0] || p[1] < q[1] ? p.join('') + q.join('') : q.join('') + p.join(''));
  // (which end of an edge a place is)
  const endOf = (p, q) => (p[0] < q[0] || p[1] < q[1] ? 'a' : 'b');
  function plan(rng, layout) {
    const N = {}, E = {}, at = (p) => p.join('');
    if (layout === 'ring') {
      // a glade in the middle, eight trees round it; three breaks in their ring of boughs, a root at each
      for (const p of RING) N[at(p)] = rng.chance(0.42) ? 'stump' : 'tree'; const h = rng.int(0, 3) * 2 + 1; N[at(RING[h])] = 'hollow';
      const s = rng.int(0, 7), cuts = [s, (s + 3) % 8, (s + 5 + rng.int(0, 1)) % 8]; for (let i = 0; i < 8; i++) { const p = RING[i], q = RING[(i + 1) % 8]; E[ek(p, q)] = cuts.includes(i) ? endOf(q, p) : 'L'; }
      for (const i of [1, 3, 5, 7]) if (i !== h && rng.chance(0.5)) E[ek(RING[i], [1, 1])] = endOf(RING[i], [1, 1]);
    } else if (layout === 'heart') {
      // the greatest of them in the middle, hollow; boughs to most of the four about it, a corner tree grown to each of those
      N['11'] = 'heart'; for (const p of RING) N[at(p)] = rng.chance(0.4) ? 'stump' : 'tree'; const off = rng.int(0, 3), t = rng.chance(0.5) ? 0 : 1;
      for (let i = 0; i < 4; i++) { const m = RING[i * 2 + 1], e = ek(m, [1, 1]); E[e] = i === off ? endOf([1, 1], m) : 'L'; if (i === off) N[at(m)] = 'tree'; }
      for (let i = 0; i < 4; i++) { const c = RING[i * 2], m = RING[(i * 2 + (t ? 1 : 7)) % 8], o = RING[(i * 2 + (t ? 7 : 1)) % 8]; E[ek(c, m)] = 'L'; E[ek(c, o)] = endOf(c, o); }
    } else {
      // two rows of trees and a way over from the one to the other; where the middle ones of the other rows stood they lie, hollow
      for (const r of [0, 1, 2]) for (const c of [0, 2]) N[r + '' + c] = rng.chance(0.4) ? 'stump' : 'tree'; N['11'] = rng.chance(0.5) ? 'hollow' : 'stump';
      for (const c of [0, 2]) { const k = rng.int(0, 2); E[ek([0, c], [1, c])] = k === 1 ? endOf([0, c], [1, c]) : 'L'; E[ek([1, c], [2, c])] = k === 2 ? endOf([2, c], [1, c]) : 'L'; E[ek([1, c], [1, 1])] = 'L'; }
      N['01'] = N['21'] = 'log'; const u = rng.chance(0.5); E[ek([0, 1], [1, 1])] = u ? 'b' : ''; E[ek([1, 1], [2, 1])] = u ? '' : 'a'; for (const r of [0, 2]) { const c = rng.chance(0.5) ? 0 : 2; E[ek([r, c], [r, 1])] = endOf([r, c], [r, 1]); }
    }
    return { N, E };
  }
  // the numbers of a root that comes down from a tree, of a bough between two
  const downWay = (n, dir, c2, rng) => { const y = n.y, bend = rng.range(-1.3, 1.3), ph = rng.range(0, 6), hw = rng.range(1.36, 1.56); return { c: (t) => lerp(n[dir], c2, 0) + bend * Math.sin(t * PI * 0.8) + 0.22 * Math.sin(t * 9 + ph) * t, h: (t) => (y - 0.03) * Math.min(1, (1 - t) * 1.03), hw: (t) => hw * (1 + 0.22 * ss(0.75, 1, t)), th: () => 1.45 }; };
  const overWay = (a, b, dir, rng) => { const bend = rng.range(-1.2, 1.2), sag = rng.range(-0.35, 0.45), hw = rng.range(1.3, 1.5); return { c: (t) => lerp(a[dir], b[dir], ss(0, 1, t)) + bend * Math.sin(t * PI), h: (t) => lerp(a.y, b.y, ss(0, 1, t)) - 0.03 + sag * Math.pow(Math.sin(t * PI), 2), hw: (t) => hw * (1 + 0.3 * Math.pow(Math.abs(t * 2 - 1), 3)), th: (t) => 1.25 + 0.3 * Math.abs(t * 2 - 1) }; };

  function genJukai(area, seed, extraChests, gateN, kind) {
    hooks();
    const rng = new G.RNG(seed), layout = F.pickLayout(rng, 'jukai', JK.LAYOUTS), W = 84, D = 97 + rng.int(0, 3), gxs = LG.gateXs(W, gateN || 1);
    const w = new G.World(W, D, 'jukai'); mats(w); const K = kit(w), PL = plan(rng.fork('plan'), layout), gr = rng.fork('shape');
    w._fmask = new Uint8Array(W * D).fill(1); w._floorDone = {}; w.platTops = []; w._dressed = true; w.layout = layout; w.navLayers = 2; w.jkWays = []; w.jkNodes = [];
    // (the foot of a trunk, a low stump, a boulder: each has a ledge a foe could step on to and then get no further. No way for them: they go round)
    w.jkLedges = []; w.navHazard = (x, y, z) => { if (y < 0.15 || y > 2.1) return false; for (const q of w.jkLedges) if (Math.abs(y - q[3]) < 0.03 && (x - q[0]) * (x - q[0]) + (z - q[1]) * (z - q[1]) < q[2] * q[2]) return true; return false; };
    const occ = H.Occ(W, D); FB.reserve(occ, W, D, gateN);
    bounds(w, rng, W, D, gxs, { gates: gateN }); ground(w, W, D);
    // ---- the great trees
    const X = [17, 42, 67], Z = [25.5, 50, 74.5], nodes = {}, used = (k) => { const s = new Set(); for (const e in PL.E) { const v = PL.E[e], a = e.slice(0, 2), b = e.slice(2); if (!v || v === 'L') { if (v === 'L') { /* over the heads */ } continue; } const me = v === 'a' ? a : b, to = v === 'a' ? b : a; if (me === k) s.add(Math.atan2(+to[0] - +me[0], +to[1] - +me[1])); } return [...s]; };
    for (const k in PL.N) {
      const kd = PL.N[k], r = +k[0], c = +k[1], x = X[c] + gr.int(-2, 2) * 0.5, z = Z[r] + gr.int(-2, 2) * 0.5, sd = Math.round(x * 31 + z * 7 + seed % 97), dn = used(k), skip = (a) => dn.some((q) => Math.cos(a - q) > 0.72), y = gr.range(4.7, 6.1);
      if (kd === 'log') { const L = gr.range(10, 13); tunnel(w, 'x', x - L / 2, x + L / 2, z, sd); occ.mark(x - L / 2 - 1.5, z - 3, x + L / 2 + 1.5, z + 3, 1); w.jkTunnels = (w.jkTunnels || 0) + 1; continue; }
      const n = kd === 'tree' ? tree(w, x, z, gr.range(2.1, 2.9), gr.range(27, 34), sd, { up: y, skip }) : kd === 'stump' ? stump(w, x, z, gr.range(3.8, 4.6), y - 0.3, sd, { skip, open: () => false }) : hollow(w, x, z, kd === 'heart' ? gr.range(6.0, 6.5) : gr.range(4.9, 5.3), 33, Math.max(5.5, y), (() => { const s = dn.length ? Math.abs(Math.cos(dn[0])) > 0.5 : gr.chance(0.5); return s ? 'z' : 'x'; })(), sd, { skip });
      n.k = k; nodes[k] = n; w.jkNodes.push({ x: n.x, z: n.z, y: n.y, R: n.R, kind: kd }); if (kd === 'tree' && gr.chance(0.4)) girdle(w, x, z, n.f, n.y + 2.1);
      const q = n.R + (kd === 'tree' ? 1.1 : 0.9); occ.mark(x - q, z - q, x + q, z + q, 1); if (kd === 'stump') w.platTops.push({ x0: x - n.R * 0.62, z0: z - n.R * 0.62, x1: x + n.R * 0.62, z1: z + n.R * 0.62, y: n.y, cx: x, cz: z });
    }
    // ---- the ways between them
    for (const e in PL.E) {
      const v = PL.E[e]; if (!v) continue; const A = nodes[e.slice(0, 2)], B = nodes[e.slice(2)], h = e[0] === e[2], ax = h ? 'x' : 'z', o = h ? 'z' : 'x', aA = h ? 0 : PI / 2;
      if (v === 'L') { if (!A || !B) continue; const S = overWay(A, B, o, gr), u0 = A[ax] + A.rim(aA) - 0.9, u1 = B[ax] - B.rim(aA + PI) + 0.9; way(w, ax, u0, u1, S, { c: A.c, seed: A.seed }); w.jkWays.push({ t: 'L', ax, u0, u1, S }); limbTwigs(w, ax, u0, u1, S, A.c, A.seed); }
      else { const n = v === 'a' ? A : B; if (!n) continue; const sg = v === 'a' ? 1 : -1, ao = v === 'a' ? aA : aA + PI, u0 = n[ax] + sg * ((n.kind === 'stump' ? Math.max(...[-0.36, -0.18, 0, 0.18, 0.36].map((d) => n.rim(ao + d))) + 0.25 : n.rim(ao)) - 0.9), far = v === 'a' ? B : A, L = Math.min(n.y * 2.05 + 0.9, far ? Math.abs(far[ax] - u0) - far.R * 1.5 - 1.9 : 99), u1 = u0 + sg * L, S = downWay(n, o, n[o], gr); way(w, ax, u0, u1, S, { c: n.c, seed: n.seed, du: 0.25 }); w.jkWays.push({ t: 'R', ax, u0, u1, S });
        const c = S.c(0.6), a0 = Math.min(u0 + sg * 3, u1 + sg * 2.2), a1 = Math.max(u0 + sg * 3, u1 + sg * 2.2); occ.mark(h ? a0 : c - 2.3, h ? c - 2.3 : a0, h ? a1 : c + 2.3, h ? c + 2.3 : a1, 1); const lc = S.c(1) + (gr.chance(0.5) ? 1 : -1) * 2.35, lu = u1 - sg * 0.6; lantern(w, h ? lu : lc, 0, h ? lc : lu, 1); occ.mark((h ? lu : lc) - 0.6, (h ? lc : lu) - 0.6, (h ? lu : lc) + 0.6, (h ? lc : lu) + 0.6); }
    }
    // ---- what stands between
    under(w, rng.fork('under'), occ, { W, D, layout, gxs });
    beams(w, layout === 'ring' ? [[42, 50], [30, 38], [56, 62]] : [[29.5, 37.5], [54.5, 63], [29.5, 63], [54.5, 37]]);
    beyond(w, W, D); K.flush(); mist(w, 0, 0, W, D, 1);
    // ---- what every area has (fieldgen.js finish; not its fire trays over the gates)
    w.fireRects = w.fireRects || [];
    if (G.Fields) G.Fields.place(w, rng, occ, W, D, area);
    if (G.Graves) G.Graves.scatter(w, rng, occ, W, D, 2);
    H.placeChests(w, rng, occ, LG.chestCount(rng, area, kind, extraChests), area);
    w.miniSlots = [-6, -2, 2].map((dx) => ({ x: W / 2 + dx, y: 1.15, z: 12, face: 1 })); w.miniHeal = V(W / 2 + 6, 0, 12);
    w.spawn = { x: W / 2, y: 0, z: D - 4.5, yaw: 0 };
    spawnOnFloor(w);
    return w;
  }
  // twigs and hanging lichen along a bough one walks on: under it and at its sides, nothing over it
  function limbTwigs(w, ax, u0, u1, S, c, seed) { const K = kit(w), X = ax === 'x', L = u1 - u0; K.draw(() => { const n = Math.round(L / 1.5); for (let i = 1; i < n; i++) { const t = i / n, u = lerp(u0, u1, t), s = hsh(i, seed, 120) < 0.5 ? -1 : 1, k = hsh(seed, i, 121), h = S.h(t) - S.th(t) * 0.55, d = S.c(t) + s * S.hw(t) * 0.9, p = X ? [u, h, d] : [d, h, u]; if (k < 0.3) bough(K, p[0], p[1], p[2], (X ? s * PI / 2 : s > 0 ? 0 : PI) + (k - 0.15) * 4, -0.55 - k, 1.6 + k * 4, 0.13, c, 1); else K.card(CARD.lichen[i % 2], p[0], p[1] - 0.25, p[2], (X ? 0 : PI / 2) + (k - 0.6) * 0.8, 1.5 + k, -(0.9 + k * 1.5), 0, [0.64, 0.74, 0.64]); } }); }
  // foes come in on the ground itself, clear of what stands on it
  function spawnOnFloor(ww) {
    const R = 0.5, ok = (w, x, y, z) => w.boxFree(x - R, y + 0.45, z - R, x + R, y + 1.9, z + R) && Math.abs(w.floorBelow(x, y + 0.3, z) - y) < 0.06, base = ww.randomOpenCell;
    ww.randomOpenCell = function (rng, filter) { return base.call(this, rng, (x, z, i) => (!filter || filter(x, z, i)) && Math.abs(this.nf[i]) < 0.45 && ok(this, x, this.nf[i], z)); };
    ww.spawnClear = (x, y, z) => ok(ww, x, y, z);
  }
  // light that falls in where the crowns are thin: a few pale slants of it, the ground under them brighter
  function beams(w, L) {
    const K = kit(w), B = w.mats.biome.sunDir; for (const [x, z] of L) { K.emit(x, 1.2, z, [1, 0.95, 0.76], 0.75, 5.5); K.draw(() => { const G0 = K.g('jkShaft'); if (!G0) return; for (let i = 0; i < 3; i++) { const a = i * PI / 3 + 0.3, wd = 3.4, ux = Math.cos(a) * wd, uz = Math.sin(a) * wd, h = 19, dx = B[0] / B[1] * h, dz = B[2] / B[1] * h, k = 0.17; quad(G0, [[x - ux, -0.1, z - uz], [x + ux, -0.1, z + uz], [x + ux + dx, h, z + uz + dz], [x - ux + dx, h, z - uz + dz]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], [1.0 * k, 0.94 * k, 0.74 * k]); } K.halo(x, 0.05, z, [0, 1, 0], 4.6, [1, 0.92, 0.7], 0.13); }); }
  }
  // (is there a bough or a root over this place?)
  const underWay = (w, x, z, g) => w.jkWays.some((q) => { const u = q.ax === 'x' ? x : z, v = q.ax === 'x' ? z : x, t = (u - q.u0) / (q.u1 - q.u0); return t > -0.12 && t < 1.12 && Math.abs(v - q.S.c(cl(t, 0, 1))) < q.S.hw(cl(t, 0, 1)) + g; });
  // ---- between the great trees: thin dead ones, fallen ones, stones, stumps; what breaks
  function under(w, rng, occ, o) {
    const { W, D, gxs } = o, K = kit(w), P = G.Props, clear = (x0, z0, x1, z1, g) => occ.free(x0 - g, z0 - g, x1 + g, z1 + g), seedOf = (x, z) => Math.round(x * 13 + z * 29);
    const tries = (n, most, fn) => { let k = 0; for (let t = 0; t < n && k < most; t++) { const x = Math.round(rng.range(4, W - 4) * 2) / 2, z = Math.round(rng.range(17.5, D - 8) * 2) / 2; if (fn(x, z)) k++; } return k; };
    tries(90, 7, (x, z) => { const X = rng.chance(0.5), L = rng.range(5, 8.5), R = rng.range(0.62, 1.15), q = X ? [x - L / 2, z - R, x + L / 2, z + R] : [x - R, z - L / 2, x + R, z + L / 2]; if (!clear(...q, 1.9) || q[0] < 3 || q[2] > W - 3) return false; occ.mark(...q); log(w, X ? 'x' : 'z', X ? q[0] : q[1], X ? q[2] : q[3], X ? z : x, R, seedOf(x, z)); return true; });
    tries(110, 11, (x, z) => { const R = rng.range(0.7, 1.5), h = R * rng.range(0.9, 1.35); if (!clear(x - R, z - R, x + R, z + R, 1.7)) return false; occ.mark(x - R, z - R, x + R, z + R); boulder(w, x, z, R, h, seedOf(x, z)); return true; });
    tries(160, 18, (x, z) => { const R = rng.range(0.3, 0.62); if (!clear(x - R, z - R, x + R, z + R, 1.6) || underWay(w, x, z, R + 0.6) || z < 17.5) return false; occ.mark(x - R, z - R, x + R, z + R); snag(w, x, z, R, rng.range(11, 19), seedOf(x, z)); return true; });
    tries(60, 6, (x, z) => { const R = rng.range(0.5, 0.95); if (!clear(x - R, z - R, x + R, z + R, 1.6)) return false; occ.mark(x - R * 1.2, z - R * 1.2, x + R * 1.2, z + R * 1.2); smallStump(w, x, z, R, rng.range(0.75, 1.1), seedOf(x, z)); return true; });
    // what breaks: left in the open and by the trees, a little of it up on the floors over the mist
    let nx = 0; tries(160, 17, (x, z) => { if (!clear(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 0.7)) return false; const k = rng.next(); if (k < 0.5) P.crate(w, x, z, 0, rng); else if (k < 0.68 && nx < 4) { P.barrel(w, x, z, 0, rng, rng.chance(0.6)); nx++; } else P.urn(w, x, z, 0, rng); occ.mark(x - 0.5, z - 0.5, x + 0.5, z + 0.5); return true; });
    for (const n of w.jkNodes) if (rng.chance(0.75) && n.kind === 'stump') { const a = Math.PI * (0.25 + 0.5 * rng.int(0, 3)), r = n.R * 0.66; (rng.chance(0.5) ? P.crate : P.urn)(w, n.x + Math.cos(a) * r, n.z + Math.sin(a) * r, n.y, rng); }
    // a pair of lanterns where one comes in, and before the gates
    for (const s of [-1, 1]) lantern(w, W / 2 + s * 5.2, 0, D - 8.6, 1.05); for (let i = 0; i < gxs.length; i++) if (i + 1 < gxs.length) lantern(w, (gxs[i] + gxs[i + 1]) / 2, 0, 5.4, 1.05); if (gxs.length === 1) for (const s of [-1, 1]) lantern(w, gxs[0] + s * 6.4, 0, 4.6, 1.05);
    greenery(w, W, D, 1000, (x, z) => gxs.some((g) => Math.abs(g - x) < 3.4 && z < 8) || (Math.abs(x - W / 2) < 3 && z > D - 7), 7 + (W * D | 0) % 90); void K;
  }
  F.gen.jukai = genJukai;

  // ================================================================ the other places of a run through this field
  // ---- the merchant's place and the rooms (LG.shop, LG.room: what stands in them is theirs): a glade closed by trunks, open to the sky
  function roomShell(w0, rng, RW0, RD, o) {
    const gxs = LG.gateXs(RW0, o.gates || 1), K = kit(w0); mats(w0); w0._dressed = true;
    bounds(w0, rng, RW0, RD, gxs, { gates: o.gates }); ground(w0, RW0, RD);
    // (in two corners a tree stands into the place; roots run in from the walls)
    for (const [x, z, R] of [[3.1, RD * 0.36, 1.5], [RW0 - 2.8, RD * 0.66, 1.7]]) { const sd = Math.round(x * 7 + z * 11), f = trunkFn(R, sd, { flare: 0.4 }); roundStop(w0, x, z, f, [0, 0.6, 1.4, 24]); bark(w0, x, z, f, -0.1, 30, BARK[sd % 5], {}); crown(w0, x, z, R, 9, 30, BARK[sd % 5], 7, sd); girdle(w0, x, z, f, 2.6); K.draw(() => { for (let i = 0; i < 7; i++) { const a0 = i * 0.9, P = []; let px = x + Math.cos(a0) * R, pz = z + Math.sin(a0) * R, a = a0; for (let j = 0; j < 7; j++) { const t = j / 6; P.push([px, lerp(0.12, -0.1, t), pz, 0.22 * (1 - t * 0.7)]); a += (hsh(px, pz, 54) - 0.5) * 0.8; px += Math.cos(a) * 0.5; pz += Math.sin(a) * 0.5; } K.pipe('jkBark', P, 7, greened([0.8, 0.8, 0.76], 0.5), {}); } }); }
    for (const [x, z] of [[2.0, RD * 0.66], [RW0 - 2.0, RD * 0.34]]) lantern(w0, x, 0, z, 1.1);
    for (const [x, z] of [[0.3, 0.35], [0.7, 0.35], [0.3, 0.72], [0.7, 0.72]]) K.emit(RW0 * x, 4.5, RD * z, [1, 0.94, 0.8], 0.42, 8);
    beams(w0, [[RW0 * 0.5, RD * 0.5]]); greenery(w0, RW0, RD, 420, (x, z) => (x > 5.5 && x < RW0 - 5.5 && z > 5 && z < RD - 5) || gxs.some((g) => Math.abs(g - x) < 3.6 && z < 7) || (Math.abs(x - RW0 / 2) < 3.4 && z > RD - 7), 31);
    beyond(w0, RW0, RD); K.flush(); mist(w0, 0, 0, RW0, RD, 0.5);
    for (const [x, z] of [[0.28, 0.4], [0.72, 0.4], [0.5, 0.7]]) w0.addLight(RW0 * x, 5.2, RD * z, { flame: 0, emit: false, steady: true, intensity: 7, range: 15, color: '#fff0d8', prio: 1.2 });
  }

  // ---- the way to the guardian: a path 11 m wide between two walls of trunks, boughs met over it, a bay for the merchant half way; at its end a
  // door of logs under the roots slides aside. The guardian's place: a round glade with nothing in its middle, eight broken trunks about it
  const GATE = 3.2, RHW = 5.5;
  F.SHELL.jukai = Object.assign({}, F.SHELL.hall, {
    outdoor: true, wallH: 12, shafts: false, perim: () => ({}),
    ring(w0, rng, RW0, AD) {
      const g = w0.exits.map((e) => e.x); let x = 0; g.forEach((v, i) => { wallOf(w0, 'N', RW0, w0.D, x, v - BAY_W, { capA: i === 0, most: 1.2 }); bay(w0, v, 0, 1, 24, 2.5); x = v + BAY_W; }); wallOf(w0, 'N', RW0, w0.D, x, RW0, { capB: true, most: 1.2 });
      for (const s of ['W', 'E']) wallOf(w0, s, RW0, w0.D, 0, AD, {});
    },
    road(w0, rng, RW0, AD, RD) {
      const cx = RW0 / 2, gz0 = AD, gz1 = AD + 3, nz = gz1 + Math.round((RD - gz1) * 0.5), K = kit(w0), xw = cx - RHW, xe = cx + RHW, xb = xw - 6;
      wallOf(w0, 'E', RW0, w0.D, gz1, RD, { at: xe, back: RW0, most: 0.9 }); wallOf(w0, 'W', RW0, w0.D, gz1, nz - 5, { at: xw, back: 0, most: 0.9 }); wallOf(w0, 'W', RW0, w0.D, nz + 5, RD, { at: xw, back: 0, most: 0.9 }); wallOf(w0, 'W', RW0, w0.D, nz - 5, nz + 5, { at: xb, back: 0, most: 0.35 });
      wallOf(w0, 'N', RW0, w0.D, xb - 0.2, xw, { at: nz - 5, back: nz - 8, most: 0.2, boughs: 1 }); wallOf(w0, 'S', RW0, w0.D, xb - 0.2, xw, { at: nz + 5, back: nz + 8, most: 0.2, boughs: 1 });
      w0.skyCap(0, 24, gz1, xb, RD); w0.skyCap(xb, 24, gz1, xw, nz - 5); w0.skyCap(xb, 24, nz + 5, xw, RD); w0.skyCap(xe, 24, gz1, RW0, RD);
      bay(w0, cx, RD, -1, 24, 4.6); for (const s of [-1, 1]) wallOf(w0, 'S', RW0, w0.D, s < 0 ? xw - 1 : cx + BAY_W, s < 0 ? cx - BAY_W : xe + 1, { capA: true, capB: true, most: 0.1, boughs: 0 }); stop(w0, 0, 0, RD - 0.01, xw, 24, RD + 3); stop(w0, xe, 0, RD - 0.01, RW0, 24, RD + 3); stop(w0, cx - 4.6, w0.arrCove ? 8.4 : 6, RD, cx + 4.6, 24, RD + 3).navIgnore = true;
      K.emit(xw - 1.5, 4.2, nz, [1, 0.94, 0.84], 1.5, 8); w0.addLight(xw - 1.6, 4.0, nz, { flame: 0, emit: false, steady: true, intensity: 11, range: 12, color: '#fff0d8', prio: 1.2 }); for (let z = RD - 10; z > gz1 + 4; z -= 11) K.emit(cx, 5, z, [0.9, 1, 0.92], 0.45, 7);
      // the wall across, the door in it
      const dh = 4.2, HW = 24, rt = [0.95, 0.9, 0.84], tm = [0.66, 0.65, 0.63]; for (const [a, b] of [[0, cx - GATE], [cx + GATE, RW0]]) stop(w0, a, 0, gz0, b, HW, gz1); stop(w0, cx - GATE, dh, gz0, cx + GATE, HW, gz1).navIgnore = true; w0.skyCap(0, HW, gz0, RW0, gz1);
      wallOf(w0, 'S', RW0, w0.D, 0, cx - BAY_W, { at: gz0, back: gz1, capA: true }); wallOf(w0, 'S', RW0, w0.D, cx + BAY_W, RW0, { at: gz0, back: gz1, capB: true });
      for (const z of [gz0 - 1.8, gz1 + 1.8]) for (const s of [-1, 1]) K.emit(cx + s * 3.6, 3, z, [1, 0.6, 0.28], 1.1, 4.5);
      K.draw(() => {
        for (const [z, n] of [[gz0, -1], [gz1, 1]]) { const q = n > 0 ? RHW + 0.2 : BAY_W + 0.3, f = (x0, x1, y0, y1) => K.face('jkRoot', n > 0 ? [x0, y0, z] : [x1, y0, z], [n > 0 ? x1 - x0 : x0 - x1, 0, 0], [0, y1 - y0, 0], [0, 0, n], [x0 / 4, y0 / 4, x1 / 4, y1 / 4], rt, { g0: 0.3 }); f(cx - q, cx - GATE, 0, 15); f(cx + GATE, cx + q, 0, 15); f(cx - GATE, cx + GATE, dh, 15);
          const Zb = (a, b) => [Math.min(z + n * a, z + n * b), Math.max(z + n * a, z + n * b)], zb = Zb(0, 0.24), zg = Zb(0.24, 0.5); for (const s of [-1, 1]) { K.box('jkWood', Math.min(cx + s * GATE, cx + s * (GATE + 0.55)), 0, zb[0], Math.max(cx + s * GATE, cx + s * (GATE + 0.55)), dh + 0.1, zb[1], { c: tm }); K.box('jkGlow', cx + s * (GATE + 0.28) - 0.13, 2.6, zg[0], cx + s * (GATE + 0.28) + 0.13, 3.0, zg[1], { c: [2.3, 1.3, 0.55], raw: true, g: 0 }); K.box('jkWood', cx + s * (GATE + 0.28) - 0.18, 3.0, zg[0] - 0.02, cx + s * (GATE + 0.28) + 0.18, 3.08, zg[1] + 0.02, { c: [0.35, 0.3, 0.25], g: 0 }); } K.box('jkWood', cx - GATE - 0.9, dh + 0.1, zb[0], cx + GATE + 0.9, dh + 0.75, zb[1], { c: mul(tm, 1.1), g: 0 });
          const P = []; for (let i = 0; i <= 14; i++) { const u = i / 14 * 2 - 1; P.push([cx + u * 3.7, dh + 0.9 - 0.36 * (1 - u * u), z + n * 0.36, 0.12 - 0.04 * u * u]); } K.pipe('jkRope', P, 8, [1.1, 1.05, 0.92], {}); for (const u of [-0.7, -0.25, 0.25, 0.7]) paper(K, cx + u * 3.7, dh + 0.8 - 0.36 * (1 - u * u), z + n * 0.46, 0, 1); }
        for (const s of [-1, 1]) K.face('jkRoot', [cx + s * GATE, 0, gz0], [0, 0, 3], [0, dh, 0], [-s, 0, 0], [0, 0, 0.75, 1.05], mul(rt, 0.9)); K.face('jkRoot', [cx - GATE, dh, gz0], [2 * GATE, 0, 0], [0, 0, 3], [0, -1, 0], [0, 0, 1.6, 0.75], mul(rt, 0.7));
        for (const s of [-0.5, 0.5]) { const X = cx + s * 9.5, c = BARK[s > 0 ? 1 : 3]; K.pipe('jkBark', [[X, 9, (gz0 + gz1) / 2, 2.5], [X, 18, (gz0 + gz1) / 2, 2.1], [X - s * 2, 33, (gz0 + gz1) / 2, 1.5]], 16, c, {}); for (let i = 0; i < 4; i++) bough(K, X, 14 + i * 4, (gz0 + gz1) / 2, (i % 2 ? PI / 2 : -PI / 2) + s * 0.8, 0.4, 7, 0.36, c, 0); }
        // (boughs that meet over the path)
        for (let z = gz1 + 7; z < RD - 6; z += 6.5) for (const s of [-1, 1]) bough(K, cx + s * (RHW + 0.6), 8.5 + 2 * hsh(z, s, 130), z + s, s > 0 ? PI : 0, 0.42, 7.5, 0.42, BARK[Math.floor(hsh(z, 2, 131) * 5)], 0);
      });
      const col = w0.addCollider(cx - GATE, 0, gz0 + 1.2, cx + GATE, dh, gz1 - 0.6, { surf: 'wood' }); col.vis = true; col.noFire = true;
      const door = { x: cx, gate: GATE, dh, z: (gz0 + gz1) / 2 + 0.3, col, k: 0, mesh: null, state: 'closed' }; col.follow = () => door.mesh; w0.slideDoor = door; w0.bossGate = { x: cx, z0: gz0, z1: gz1, w: GATE * 2, pc: null, slide: door };
      w0.deferred.push((grp) => { const g = new THREE.Group(), B = new G.Batch(), L = K.light(cx, 2, gz1 + 1), bx = (mk, ...q) => { const c = q.pop(); T0.bxm(B, I4, mk, ...q, { uv: 2, tint: tin(c, L), g: 0 }); }, n = 11; for (let i = 0; i < n; i++) { const x = -GATE + i * 2 * GATE / n, q = 0.8 + 0.3 * hsh(i, 2, 110); bx('jkWood', x + 0.01, 0, -0.38 + 0.03 * (i % 2), x + 2 * GATE / n - 0.01, dh, 0.38 + 0.03 * (i % 2), [0.6 * q, 0.58 * q, 0.55 * q]); } for (const s of [-1, 1]) for (const y of [0.7, 2, 3.4]) bx('jkWood', -GATE, y, s > 0 ? 0.4 : -0.5, GATE, y + 0.26, s > 0 ? 0.5 : -0.4, [0.46, 0.39, 0.32]); for (const m of B.build(w0.mats, g, true, null)) m.receiveShadow = true; g.position.set(cx, 0, door.z); grp.add(g); door.mesh = g; });
      // along the path: lanterns by turns, stones and stumps by the walls, the middle always open
      const near = (z) => Math.abs(z - nz) < 7; let i = 0; for (let z = RD - 12; z > gz1 + 5; z -= 5.6, i++) { const s = i % 2 ? 1 : -1, k = hsh(z, i, 132), x = cx + s * (RHW - 1.25); if (near(z) && s < 0) continue; if (i % 2 === 0 || k < 0.4) lantern(w0, x, 0, z, 1.05); else if (k < 0.7) boulder(w0, x, z, 0.75, 0.9, i * 7); else smallStump(w0, x, z, 0.55, 0.9, i * 5); }
      const bx = xb + 1.25; return { nz, side: -1, stands: [-3.2, -1.2, 0.8].map((dz) => [bx, nz + dz]), heal: [bx, nz + 3.6] };
    },
    dress(w0, rng, RW0, AD) {
      const K = kit(w0), cx = RW0 / 2, cz = AD / 2 - 2, D = w0.D; greenery(w0, RW0, AD, 700, (x, z) => Math.hypot(x - cx, z - cz) < 17 || w0.exits.some((e) => Math.abs(e.x - x) < 3.6 && z < 8) || (Math.abs(x - cx) < 4 && z > AD - 8), 51);
      K.draw(() => { for (let i = 0; i < 150; i++) { const s = hsh(i, 1, 133) < 0.5 ? -1 : 1, x = cx + s * (RHW - 0.3 - 1.3 * hsh(i, 2, 134)), z = AD + 5 + hsh(i, 3, 135) * (D - AD - 12), k = hsh(i, 4, 136), h = k < 0.4 ? 0.5 + k : 0.3 + k * 0.2; if (Math.abs(w0.floorBelow(x, 1.2, z)) > 0.1) continue; for (let q = 0; q < 2; q++) K.card(k < 0.4 ? CARD.fern[i % 2] : CARD.grass[i % 2], x, -0.03, z, i + q * 1.57, h * 1.7, h, 0.1, [1.35, 1.5, 1.26]); } });
      beams(w0, [[cx, cz], [cx - 20, cz + 14], [cx + 21, cz - 12]]); beyond(w0, RW0, D); K.flush(); mist(w0, 0, 0, RW0, D, 0.6);
      for (const [x, z] of [[cx - 12, 22], [cx + 12, 22], [cx - 12, 50], [cx + 12, 50], [cx, 36]]) w0.addLight(x, 7, z, { flame: 0, emit: false, steady: true, intensity: 12, range: 24, color: '#fff2dc', prio: 1.1 });
    },
    text: { sub: '— 木々の奥へ —', icon: '🌲', obj: '森の奥へ進め' },
  });
  H.ARENA.jukai = function (w0, rng, RW0, AD, cx) {
    const cz = AD / 2 - 2, K = kit(w0);
    // eight broken trunks in a ring wide of the middle: cover from what runs across the glade
    for (const [dx, dz, h] of [[-14, -9.5, 9], [14, -9.5, 7.5], [-14, 10, 7], [14, 10, 10], [-7, -17, 8], [7, -17, 10], [-7, 17.5, 10], [7, 17.5, 7.5]]) { const x = cx + dx, z = cz + dz, sd = Math.round(dx * 3 + dz * 5 + 200), f = trunkFn(1.22, sd, { flare: 0.3, lobe: 0.1 }), c = BARK[sd % 5]; roundStop(w0, x, z, f, [0, 0.6, 1.4, h]); bark(w0, x, z, f, -0.1, h, c, {}); w0.bossPillars.push(V(x, 0, z));
      K.draw(() => { K.skin('jkRing', 16, 2, (i, j) => { const a = (i % 16) / 16 * TAU, r = f(a, h) * j / 2 * 1.01; return [x + Math.cos(a) * r, h + 0.01, z + Math.sin(a) * r]; }, { uv: (i, j, px, py, pz) => [0.5 + (px - x) / 3, 0.5 + (pz - z) / 3], c: [1, 0.95, 0.86] }); for (let i = 0; i < 13; i++) { const a = i / 13 * TAU, r = f(a, h) * 0.86, s = 0.3 + 1.0 * hsh(i, sd, 137); K.pipe('jkWood', [[x + Math.cos(a) * r, h - 0.3, z + Math.sin(a) * r, 0.16], [x + Math.cos(a) * r * 1.02, h + s, z + Math.sin(a) * r * 1.02, 0.015]], 5, [0.95, 0.9, 0.8], {}); } }); girdle(w0, x, z, f, 3.1); rootlets(w0, x, z, f, sd, 5, null, 2.0); }
    // low cover wide of it, lanterns by the walls
    for (const [dx, dz, L, R, ax] of [[-21, 0, 6, 0.75, 'z'], [21, 1, 6, 0.75, 'z'], [-10.5, 27, 6, 0.8, 'x']]) { const x = cx + dx, z = cz + dz; log(w0, ax, (ax === 'x' ? x : z) - L / 2, (ax === 'x' ? x : z) + L / 2, ax === 'x' ? z : x, R, Math.round(dx + dz * 3 + 90)); } for (const [dx, dz, R] of [[-22, 19, 1.3], [22, -18, 1.3], [-20, -19, 1.1], [21, 21, 1.1]]) boulder(w0, cx + dx, cz + dz, R, R * 1.1, Math.round(dx * 3 + dz + 90));
    for (const [x, z] of [[3.2, 12], [RW0 - 3.2, 12], [3.2, 36], [RW0 - 3.2, 36], [3.2, 60], [RW0 - 3.2, 60], [cx - 6.5, AD - 4], [cx + 6.5, AD - 4]]) lantern(w0, x, 0, z, 1.2);
  };
  // (LG.boss in this field: the shared floor, walls, gates and dressing put aside for the time it is built)
  function bossHall(f0, self, args) {
    const fl = H.floors, pe = H.perimeter, ad = H.arenaDressing, st = LG.bossStyle;
    H.floors = (w0, W0) => { mats(w0); w0._dressed = true; w0._fmask.fill(1); ground(w0, W0, w0.D); };
    const own1 = function (w0, rng, W0, D0, o) { H.perimeter = pe; try { gates(w0, rng, W0, D0, 24, { gates: o.gates, noExits: o.noExits }); } finally { H.perimeter = own1; } };
    H.perimeter = own1; H.arenaDressing = noop; LG.bossStyle = function () { return Object.assign({}, st.apply(this, arguments), { arena: 'jukai' }); };
    try { return f0.apply(self, args); } finally { H.floors = fl; H.perimeter = pe; H.arenaDressing = ad; LG.bossStyle = st; }
  }

  // ---------------------------------------------------------------- into the shared code (put in once, when the first place of this field is made:
  // what is wrapped is loaded after this file)
  let hooked = false;
  function hooks() {
    hazeHook(); if (hooked) return; hooked = true;
    const A = G.Arrival; if (A && A.build) { const b0 = A.build; A.build = function (w0, ...r) { const v = b0.call(this, w0, ...r); if (w0 && w0.biome === 'jukai' && w0._jk) w0._jk.flush(); return v; }; }
    // (the signs hang in the mist: each open gate has its mark on the screen too, as where a ceiling hides them, areas.js exitMarks)
    const AR = G.Areas; if (AR && AR.openGates) { const f0 = AR.openGates; AR.openGates = function () { const v = f0.apply(this, arguments), w0 = G.world; if (w0 && w0.biome === 'jukai' && (w0.jkNodes || w0.bossGate)) for (const e of w0.exits || []) if (e.open) e.lowSign = true; return v; }; }
    // (the shrine set up in some areas, shrine.js, keeps off the ground before the gates as it does off a machine: its roof hid a gate from
    // the glade before it)
    const SH = G.Shrine; if (SH && SH.findSpot) { const f0 = SH.findSpot; SH.findSpot = function (w0) { if (!w0 || w0.biome !== 'jukai' || !w0.exits) return f0.apply(this, arguments); const g = w0.gims; w0.gims = (g || []).concat(w0.exits.map((e) => ({ look: { x: e.x, z: 8 } }))); try { return f0.apply(this, arguments); } finally { if (g) w0.gims = g; else delete w0.gims; } }; }
  }
  for (const k of ['shop', 'room', 'boss']) { const f0 = LG[k]; if (!f0) continue; LG[k] = function (area, ...r) { if (!(G.Tex && G.Tex.biomeFor && G.Tex.biomeFor(area) === 'jukai') || r[1] === 'casino' || [].concat(r[1])[0] === 'sovereign') return f0.call(this, area, ...r);   // (the casino is a hall of its own, and so is the last king's: fieldgen.js finalArena)
    hooks(); const w0 = k === 'boss' ? bossHall(f0, this, [area, ...r]) : f0.call(this, area, ...r); if (w0 && w0._jk) w0._jk.flush(); return w0; }; }
  { const base = LG.shellFor; LG.shellFor = (w0) => (w0 && w0.biome === 'jukai' ? roomShell : base ? base(w0) : null); }
  // for what is built in this field elsewhere (the duel's cover, js/coop/cover.js; the guardian's roots), the same way and in the same light
  JK.T = { kit, stop, both, mats, trunkFn, roundStop, bark, log, boulder, stump, smallStump, snag, lantern, girdle, paper, rootlets, BARK, CARD, hsh, wav, greened, raster, way };
})();
