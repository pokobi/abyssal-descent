'use strict';
// The clothes of the classes, seen from outside (js/avatar.js AV.dress, with its tools AV.KC). A class's clothes are made once, as shapes
// of cloth, leather and metal laid out round the figure standing with every joint straight, in the pelvis' own frame (y 0 at the pelvis,
// the ground at -0.95; +x the right side); then each is given to the bone it lies on. What is soft bends with more than that bone
// (KC.bend): a sleeve is one piece from the shoulder to the wrist, a trouser leg one from the waist to the boot, with no ball at the joint.
// The folds of the cloth are lines drawn once (FOLDS): the same lines raise the shape, its light (the normal map) and its shade (the
// colour), so they lie on one another.
(function () {
  const AV = G.avatar; if (!AV || !AV.KC || !AV.DRESS) return;
  const KC = AV.KC, MEN = AV.Men, nz = AV.B.nz, nz2 = AV.B.nz2, TAU = Math.PI * 2, PI = Math.PI, UPY = new THREE.Vector3(0, 1, 0);
  const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), COL = (h) => new THREE.Color(h), arr = (c, k) => { k = k === undefined ? 1 : k; return [c.r * k, c.g * k, c.b * k]; };
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), mix = (a, b, k) => a + (b - a) * k, ksm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, bump = (x, w) => Math.exp(-(x / w) * (x / w)), frac = (x) => x - Math.floor(x);
  const hsh = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
  // the lesser of two, the corner between them rounded over k
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  // a table [[x, y, z ..], ...] read at x along a smooth curve, its column c
  const tab = (T, x, c) => {
    c = c || 1; const n = T.length; if (x <= T[0][0]) return T[0][c]; if (x >= T[n - 1][0]) return T[n - 1][c];
    let i = 1; while (x > T[i][0]) i++; const a = T[i - 1], b = T[i], h = b[0] - a[0], t = (x - a[0]) / h, t2 = t * t, t3 = t2 * t;
    const p = i > 1 ? T[i - 2] : a, q = i < n - 1 ? T[i + 1] : b, ma = (b[c] - p[c]) / (b[0] - p[0]), mb = (q[c] - a[c]) / (q[0] - a[0]);
    return (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * ma + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * h * mb;
  };

  // ==== the folds ====
  // A fold: [u, v, way, length, breadth, height, bend]: its middle on the piece (0..1 round it, 0..1 down it), the way it runs (0 round
  // the piece, a quarter turn straight down), and in metres how long, how broad, how high; how much it curves. One side of it falls off
  // sharply, the other softly. A piece's folds are kept for its picture (W x H metres of cloth) and its shape alike.
  const FOLDS = {};
  function foldSet(name, W, H, list) { FOLDS[name] = { W, H, L: list.map((f) => { const c = Math.cos(f[2]), s = Math.sin(f[2]); return { u: f[0], v: f[1], c, s, l: f[3] / 2, w: f[4], h: f[5], b: f[6] || 0, rv: (Math.abs(s) * f[3] / 2 + f[4] * 2.6 + Math.abs(f[6] || 0) * f[3]) / H }; }) }; }
  function foldAt(name, u, v) {
    const F = FOLDS[name], L = F.L; let h = 0;
    for (let i = 0; i < L.length; i++) {
      const f = L[i], dv = v - f.v; if (dv > f.rv || dv < -f.rv) continue;
      let du = u - f.u; du -= Math.round(du); const x = du * F.W, y = dv * F.H, t = (x * f.c + y * f.s) / f.l; if (t > 1 || t < -1) continue;
      const d = (-x * f.s + y * f.c - f.b * f.l * t * t) / f.w, e = 1 - t * t, p = f.h * e * e * Math.exp(d > 0 ? -d * d : -d * d * 5);
      const k = Math.max(0.0022 - Math.abs(h - p), 0) / 0.0022; h = Math.max(h, p) + k * k * 0.00055;
    }
    return h;
  }
  const fl = (x) => { const s = x.toFixed(5); return s.indexOf('.') < 0 ? s + '.' : s; };
  // the same in the picture's own words. o: the part of the picture it fills across [from, to]
  const foldCode = (name, a, b) => { const F = FOLDS[name]; return F.L.map((f) => `F(h, q, vec2(${fl(f.u * F.W)}, ${fl(f.v * F.H)}), ${fl(F.W)}, vec2(${fl(f.c)}, ${fl(f.s)}), vec4(${fl(f.l)}, ${fl(f.w)}, ${fl(f.h)}, ${fl(f.b)}));`).join('\n'); };
  const FOLDFN = `
void F(inout float h, vec2 q, vec2 o, float W, vec2 r, vec4 k){
  vec2 d = q - o; d.x -= W * floor(d.x / W + .5); float t = dot(d, r) / k.x; if (abs(t) > 1.) return;
  float s = (-d.x * r.y + d.y * r.x - k.w * k.x * t * t) / k.y, e = 1. - t * t, p = k.z * e * e * exp(s > 0. ? -s * s : -s * s * 5.), g = max(.0022 - abs(h - p), 0.) / .0022;
  h = max(h, p) + g * g * .00055;
}
// the thread of it, the small creases it has from being worn, what is dark in it and what is rubbed pale
void worn(vec2 uv, vec2 per, float h, inout float hh, out vec3 col, out float rough){
  float a = vnA(uv * per, per, 1.), b = vnA(uv * per.yx, per.yx, 2.), th = a + b - 1., n1 = fbm(uv, 5., 3.), n2 = fbm(uv, 24., 4.);
  float cr = smoothstep(.6, .95, ridge(uv, 8., 5.)) * smoothstep(.35, .65, fbm(uv, 5., 7.));
  hh = h + th * .00022 + (n2 - .5) * .0014 + cr * .0013;
  float up = clamp(h / .008, 0., 1.);
  col = vec3(.72 + th * .08 + (n1 - .5) * .18 + (n2 - .5) * .13 + cr * .09 + (up - .3) * .2); rough = .98 - up * .06;
}`;
  const rnd = (seed) => { let s = seed * 7919 + 13; return (a, b) => { s = (s * 16807) % 2147483647; return a + (b - a) * (s / 2147483647); }; };
  // a sleeve: u 0 along the side toward the body, a quarter behind, half outside, three quarters in front; the elbow at half its length
  { const r = rnd(3), L = [];
    for (let i = 0; i < 5; i++) L.push([0.75 + r(-0.1, 0.1), 0.5 + (i - 2) * 0.036, (i - 2) * 0.24 + r(-0.12, 0.12), r(0.09, 0.15), r(0.008, 0.012), r(0.0045, 0.0075), r(-0.12, 0.12)]);
    for (let i = 0; i < 4; i++) L.push([0.45 + r(-0.08, 0.1), 0.47 + i * 0.045, 0.45 + r(-0.3, 0.3), r(0.07, 0.11), r(0.009, 0.014), r(0.003, 0.005), r(-0.15, 0.15)], [0.12 + r(-0.08, 0.08), 0.46 + i * 0.05, -0.4 + r(-0.3, 0.3), r(0.06, 0.1), r(0.008, 0.012), r(0.003, 0.0045), 0.1]);
    for (let i = 0; i < 5; i++) L.push([0.08 + 0.05 * i, 0.12 + 0.045 * i, 0.75 + r(-0.15, 0.2), r(0.12, 0.17), r(0.01, 0.014), r(0.0035, 0.0055), -0.1], [0.92 - 0.05 * i, 0.13 + 0.05 * i, -0.8 + r(-0.2, 0.15), r(0.11, 0.17), r(0.01, 0.014), r(0.0035, 0.005), 0.1]);
    for (let i = 0; i < 7; i++) L.push([r(0, 1), r(0.62, 0.84), (i % 2 ? 1 : -1) * r(0.5, 1), r(0.09, 0.15), r(0.008, 0.013), r(0.0025, 0.004), r(-0.2, 0.2)]);
    for (let i = 0; i < 9; i++) L.push([i / 9 + r(-0.05, 0.05), 0.89 + (i % 3) * 0.032 + r(-0.008, 0.008), r(-0.25, 0.25), r(0.07, 0.13), r(0.006, 0.009), r(0.003, 0.005), r(-0.1, 0.1)]);
    foldSet('arm', 0.34, 0.6, L); }
  // a trouser leg: u as a sleeve's; from the waist to the boot, the crotch at 0.27 of its length, the knee at 0.6
  { const r = rnd(11), L = [];
    for (let i = 0; i < 6; i++) L.push([0.93 - i * 0.035, 0.265 + i * 0.022, -0.35 - i * 0.16 + r(-0.08, 0.08), r(0.12, 0.2), r(0.01, 0.015), r(0.0045, 0.007), 0.12], [0.07 + i * 0.03, 0.275 + i * 0.024, 0.3 + i * 0.16 + r(-0.08, 0.08), r(0.12, 0.2), r(0.011, 0.016), r(0.0045, 0.007), -0.12]);
    for (let i = 0; i < 4; i++) L.push([0.72 + r(-0.06, 0.06), 0.13 + i * 0.03, -0.2 + r(-0.15, 0.15), r(0.08, 0.13), r(0.008, 0.011), r(0.002, 0.0035), 0]);
    for (let i = 0; i < 5; i++) L.push([0.25 + r(-0.06, 0.06), 0.55 + i * 0.027, (i - 2) * 0.2 + r(-0.1, 0.1), r(0.12, 0.18), r(0.009, 0.013), r(0.005, 0.0075), r(-0.1, 0.1)]);
    for (let i = 0; i < 4; i++) L.push([0.72 + r(-0.1, 0.1), 0.635 + i * 0.03, (i % 2 ? 0.35 : -0.35) + r(-0.15, 0.15), r(0.1, 0.16), r(0.009, 0.014), r(0.0035, 0.0055), 0.12]);
    for (let i = 0; i < 6; i++) L.push([r(0, 1), r(0.38, 0.55), (i % 2 ? 1 : -1) * r(1, 1.35), r(0.14, 0.24), r(0.012, 0.018), r(0.0025, 0.0045), r(-0.1, 0.1)]);
    for (let i = 0; i < 16; i++) L.push([i / 8 + r(-0.05, 0.05), 0.8 + 0.017 * (i % 8) + (i > 7 ? 0.06 : 0) + r(-0.01, 0.01), (i % 2 ? 0.22 : -0.22) + r(-0.15, 0.15), r(0.12, 0.2), r(0.009, 0.013), r(0.005, 0.0085), r(-0.12, 0.12)]);
    foldSet('leg', 0.5, 0.94, L); }
  // a jacket: u 0 down the middle of the back, half in front; from the neck to the waist and a hand below
  { const r = rnd(23), L = [];
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) L.push([0.5 + s * (0.2 - 0.012 * i), 0.27 + i * 0.05, s > 0 ? PI - 0.35 - i * 0.17 : 0.35 + i * 0.17, r(0.12, 0.2), r(0.011, 0.016), r(0.0035, 0.006), s * 0.1], [0.5 + s * (0.3 + 0.012 * i), 0.29 + i * 0.05, s > 0 ? 0.4 + i * 0.15 : PI - 0.4 - i * 0.15, r(0.12, 0.2), r(0.011, 0.017), r(0.004, 0.0065), -s * 0.1]);
      for (let i = 0; i < 4; i++) L.push([0.5 + s * (0.25 + r(-0.04, 0.04)), 0.6 + i * 0.055, s * (i % 2 ? 0.3 : -0.25) + r(-0.12, 0.12), r(0.1, 0.17), r(0.01, 0.014), r(0.004, 0.0065), r(-0.1, 0.1)]);
    }
    for (let i = 0; i < 22; i++) L.push([i / 22 + r(-0.015, 0.015), r(0.76, 0.84), PI / 2 + r(-0.3, 0.3), r(0.07, 0.14), r(0.007, 0.012), r(0.003, 0.006), r(-0.1, 0.1)]);
    for (let i = 0; i < 14; i++) L.push([i / 14 + r(-0.02, 0.02), r(0.93, 0.97), PI / 2 + r(-0.3, 0.3), r(0.06, 0.1), r(0.008, 0.012), r(0.003, 0.005), 0]);
    for (let i = 0; i < 5; i++) L.push([r(-0.08, 0.08), 0.6 + i * 0.05, r(-0.25, 0.25), r(0.12, 0.2), r(0.01, 0.015), r(0.003, 0.005), r(-0.1, 0.1)]);
    // (the breast and the shoulders: pulled from the arm toward the collar, slack above the shoulder blades)
    for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) L.push([0.5 + s * (0.17 - 0.03 * i + r(-0.01, 0.01)), 0.13 + 0.035 * i, s > 0 ? PI - 0.75 + i * 0.12 : 0.75 - i * 0.12, r(0.09, 0.15), r(0.009, 0.013), r(0.0025, 0.004), s * 0.12], [0.5 + s * (0.33 + 0.03 * i), 0.14 + 0.04 * i, s > 0 ? 0.7 - i * 0.12 : PI - 0.7 + i * 0.12, r(0.1, 0.16), r(0.01, 0.014), r(0.0025, 0.0042), -s * 0.12]); }
    for (let i = 0; i < 4; i++) L.push([r(-0.05, 0.05), 0.2 + i * 0.08, r(-0.3, 0.3), r(0.1, 0.18), r(0.01, 0.015), r(0.002, 0.0035), r(-0.15, 0.15)]);
    foldSet('coat', 0.94, 0.72, L); }
  // cloth that hangs (a cloak, a coat's skirts, a wide sleeve): long falls down it, a few that join and part
  { const r = rnd(41), L = [];
    for (let i = 0; i < 15; i++) L.push([i / 15 + r(-0.02, 0.02), r(0.55, 0.75), PI / 2 + r(-0.09, 0.09), r(0.5, 0.75), r(0.012, 0.02), r(0.005, 0.009), r(-0.06, 0.06)]);
    for (let i = 0; i < 16; i++) L.push([r(0, 1), r(0.15, 0.5), PI / 2 + r(-0.3, 0.3), r(0.15, 0.32), r(0.009, 0.015), r(0.003, 0.0055), r(-0.15, 0.15)]);
    for (let i = 0; i < 8; i++) L.push([r(0, 1), r(0.3, 0.8), r(-0.5, 0.5), r(0.08, 0.16), r(0.008, 0.013), r(0.002, 0.0035), r(-0.2, 0.2)]);
    foldSet('fall', 0.8, 0.8, L); }
  const picture = (W, H, px, str, sets) => [px, str, `${FOLDFN}
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  h = 0.; vec2 q; ${sets}
  float f = h, hh; worn(uv, vec2(${fl(Math.round(W * 620))}, ${fl(Math.round(W * 110))}), f, hh, col, rough); h = hh * 50.; col = S(col); metal = 0.;
}`];
  const EX = G.GFX && G.GFX.EXSRC;
  if (EX) {
    // (h: fiftieths of a metre; the strength brings the slope back to what the folds have over a picture so broad)
    EX['k1_limb'] = picture(0.85, 0.94, 1024, 0.62, `if (uv.x < .4) { q = vec2(uv.x / .4 * ${fl(FOLDS.arm.W)}, uv.y * ${fl(FOLDS.arm.H)}); ${foldCode('arm')} } else { q = vec2((uv.x - .4) / .6 * ${fl(FOLDS.leg.W)}, uv.y * ${fl(FOLDS.leg.H)}); ${foldCode('leg')} }`);
    EX['k1_coat'] = picture(0.94, 0.72, 1024, 0.56, `q = uv * vec2(${fl(FOLDS.coat.W)}, ${fl(FOLDS.coat.H)}); ${foldCode('coat')}`);
    EX['k1_fall'] = picture(0.8, 0.8, 1024, 0.64, `q = uv * vec2(${fl(FOLDS.fall.W)}, ${fl(FOLDS.fall.H)}); ${foldCode('fall')}`);
    // plain cloth, 25 cm of it: pouches, straps of webbing, sashes, linen
    EX['k1_cloth'] = [512, 0.7, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float a = vnA(uv * vec2(180., 32.), vec2(180., 32.), 1.), b = vnA(uv * vec2(32., 180.), vec2(32., 180.), 2.), t = a + b - 1., n1 = fbm(uv, 5., 3.), n2 = fbm(uv, 22., 4.);
  float cr = smoothstep(.62, .95, ridge(uv, 6., 5.)) * smoothstep(.35, .65, fbm(uv, 4., 7.));
  h = .5 + t * .07 + (n2 - .5) * .22 + cr * .16;
  col = S(vec3(.76 + t * .06 + (n1 - .5) * .14 + (n2 - .5) * .1 + cr * .05)); rough = 1.; metal = 0.;
}`];
    // iron and brass: brushed and struck, scratches that catch the light, tarnish in the hollows
    EX['k1_iron'] = [512, 0.35, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 21.), n2 = fbm(uv, 30., 22.), br = vnA(uv * vec2(14., 260.), vec2(14., 260.), 3.), dent = smoothstep(.55, .85, fbm(uv, 7., 24.));
  float sc = smoothstep(.88, .99, ridge(uv, 11., 25.)) * smoothstep(.45, .7, fbm(uv, 6., 26.)), tar = smoothstep(.5, .8, fbm(uv, 5., 28.));
  h = .5 + (n1 - .5) * .3 - dent * .16 + (br - .5) * .03 - sc * .1 + (n2 - .5) * .05;
  col = S(vec3(.86 + (n1 - .5) * .12 + (br - .5) * .06 + sc * .14 - tar * .2)); rough = .62 + (n2 - .5) * .2 + tar * .28 - sc * .2 + (br - .5) * .1; metal = 1.;
}`];
    // mail, 5 cm of it: rings hung in rows, each row through the last
    EX['k1_mail'] = [512, 0.9, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 g = uv * vec2(10., 14.); float best = 0., sh = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = floor(g) + vec2(float(i), float(j)); float o = mod(c.y, 2.) * .5; vec2 d = (g - c - vec2(.5 + o, .5)) * vec2(1., .78); float r = length(d), k = 1. - smoothstep(.1, .19, abs(r - .44)); float z = k * (.72 + .28 * sin(atan(d.y, d.x) + 1.2)); if (z > best) { best = z; sh = k; } }
  float n = fbm(uv, 6., 31.); h = best * .8; col = S(vec3(mix(.16, .92, sh) * (.85 + .3 * n))); rough = .5 + .3 * n; metal = 1.;
}`];
    // braid: gold thread worked on a darker ground, corded edges. Its left half a chain of lozenges, its right a vine
    EX['k1_braid'] = [512, 0.8, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float kind = step(.5, uv.x), x = fract(uv.x * 2.) * 2. - 1., v = uv.y * 2., t = fract(v) * 2. - 1.;
  float edge = smoothstep(.72, .78, abs(x)), g;
  if (kind < .5) { float a = abs(abs(x) / .62 + abs(t) * 1.05 - .86), b = length(vec2(x, (abs(t) - 1.) * 1.1)); g = max(1. - smoothstep(.1, .17, a), max(1. - smoothstep(.1, .15, length(vec2(x, t * 1.1))), 1. - smoothstep(.05, .09, abs(b - .2)))); }
  else { float w = .4 * sin(v * 6.28318), a = abs(x - w); vec2 q = vec2(x + .36 * sign(sin(v * 6.28318)), (fract(v * 2.) - .5) * .8); g = max(1. - smoothstep(.07, .13, a), 1. - smoothstep(.13, .18, length(q * vec2(1., 1.5)))); }
  float cord = .5 + .5 * sin((uv.y * 40. + abs(x) * 3.) * 6.28318), th = .5 + .5 * sin((uv.y * 64. + x * 6.) * 6.28318), n = fbm(uv, 18., 33.);
  g = max(g, edge); h = .3 + g * (.42 + .14 * mix(th, cord, edge)) + n * .08; col = S(vec3(mix(.68, 1., g) * (.82 + .16 * mix(th, cord, edge)) * (.9 + .2 * n))); rough = mix(.95, .5, g); metal = .45 * g;
}`];
  }

  // ==== the tools ====
  const DUST = COL(0x8c8470), MUD = COL(0x3c3226), OIL = COL(0x14110e), THR = COL(0x9a8a68), STEEL = COL(0x8a8e92), DARK = COL(0x34363a), BRASS = COL(0x9a7a3e), LEA = COL(0x5a3a22), LEAD = COL(0x2c1c14), _c = new THREE.Color();
  // what each picture is laid on: [its name, roughness, metalness, how strong its relief]
  const SURF = { limb: ['k1_limb', 1, 0, 1], coat: ['k1_coat', 1, 0, 1], fall: ['k1_fall', 1, 0, 1], cloth: ['k1_cloth', 1, 0, 0.9], hide: ['leather', 0.8, 0, 0.9], iron: ['k1_iron', 0.62, 0.92, 0.7], mail: ['k1_mail', 1, 1, 1], braid: ['k1_braid', 1, 1, 0.9], lacq: ['k1_iron', 0.42, 0, 0.5], paint: ['k1_iron', 0.95, 0, 0.6], skin: ['skin', 0.62, 0, 0.8] };
  const BONES = { B: 0, C: 1, H: 2, Sl: 3, Sr: 4, El: 5, Er: 6, Nl: 7, Nr: 8, Tl: 9, Tr: 10, Kl: 11, Kr: 12 };
  // a shape seen in a mirror (its other side)
  function mirrored(g) {
    const m = new THREE.BufferGeometry(); for (const k in g.attributes) m.setAttribute(k, k === 'position' || k === 'normal' ? g.attributes[k].clone() : g.attributes[k]);
    const P = m.attributes.position, N = m.attributes.normal, I = g.index.array, J = new I.constructor(I.length);
    for (let i = 0; i < P.count; i++) { P.setX(i, -P.getX(i)); N.setX(i, -N.getX(i)); } for (let i = 0; i < I.length; i += 3) { J[i] = I[i]; J[i + 1] = I[i + 2]; J[i + 2] = I[i + 1]; }
    m.setIndex(new THREE.BufferAttribute(J, 1)); return m;
  }
  // the makings of a class: at: where its shoulder's joint is (AV.SHAPE). What is made is put together by the bone, the surface, and
  // whether it bends or is stiff
  const FINE = 0.66;
  function joined(L) {
    let nv = 0, ni = 0; for (const g of L) { nv += g.attributes.position.count; ni += g.index.count; } const g = new THREE.BufferGeometry(), I = new Uint32Array(ni); let k = 0, j = 0;
    for (const [n, w] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { const A = new Float32Array(nv * w); let e = 0; for (const q of L) { A.set(q.attributes[n].array, e); e += q.attributes[n].array.length; } g.setAttribute(n, new THREE.BufferAttribute(A, w)); }
    for (const q of L) { for (let i = 0; i < q.index.count; i++) I[j + i] = q.index.getX(i) + k; j += q.index.count; k += q.attributes.position.count; } g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
  }
  const bandOf = (f, w, th, n, o) => KC.band(f, w, th, n > 9 ? Math.max(9, Math.round(n * 0.52)) : n, o);
  function workshop(at) {
    const sx = at[0], sy = at[1] + 0.12, T = { sx, sy, parts: new Map(), falls: null }, B0 = { B: [0, 0, 0], C: [0, 0.12, 0], H: [0, 0.7, 0], S: [sx, sy, 0], E: [sx, sy - 0.3, 0], N: [sx, sy - 0.6, 0], T: [0.1, -0.06, 0], K: [0.1, -0.49, 0] };
    const org = (b) => { const q = B0[b[0]]; return b[1] === 'l' ? [-q[0], q[1], q[2]] : q; }; T.org = org;
    // how the cloth goes with the joints, at p; s: the side of a limb
    const W = (T.W = {
      trunk: (p) => { const c = ksm(0.07, 0.25, p.y), ax = Math.abs(p.x), s = 0.42 * ksm(sx - 0.075, sx + 0.01, ax) * ksm(sy - 0.13, sy - 0.03, p.y); return [[0, 1 - c], [1, c - s], [p.x > 0 ? 4 : 3, s]]; },
      coat: (p) => { const c = ksm(0.12, 0.3, p.y), ax = Math.abs(p.x), s = 0.42 * ksm(sx - 0.075, sx + 0.01, ax) * ksm(sy - 0.13, sy - 0.03, p.y); return [[0, 1 - c], [1, c - s], [p.x > 0 ? 4 : 3, s]]; },
      arm: (p) => { const r = p.x > 0 ? 1 : 0, d = sy - p.y, s = Math.max(ksm(0.05, 0.15, d), 0.42 + 0.58 * ksm(sx - 0.05, sx + 0.02, Math.abs(p.x))), e = ksm(0.235, 0.365, d); return [[1, 1 - s], [3 + r, s * (1 - e)], [5 + r, s * e]]; },
      leg: (p) => { const r = p.x > 0 ? 1 : 0, t = ksm(0.03, -0.14, p.y) * mix(ksm(-0.06, -0.2, p.y), 1, 0.35 + 0.65 * ksm(0, 0.07, Math.abs(p.x))), k = ksm(-0.42, -0.56, p.y); return [[0, 1 - t], [9 + r, t * (1 - k)], [11 + r, t * k]]; },
    });
    // (a cup on the knee, half with the thigh and half with the shin)
    W.knee = (p) => (p.x > 0 ? [[10, 0.5], [12, 0.5]] : [[9, 0.5], [11, 0.5]]);
    const list = (b, m, bend) => { const k = b + '|' + m + '|' + (bend ? 1 : 0); let l = T.parts.get(k); if (!l) T.parts.set(k, (l = [])); return l; };
    // a shape g (in the pelvis' frame) put on the bone b with the surface m; w: how it bends (none: stiff)
    T.put = (b, m, g, w) => { list(b, m, w).push({ g, w: w || null }); return g; };
    // the right side's, and the left's in a mirror (b: S, E, N, T, K, or a bone in the middle)
    T.pair = (b, m, g, w) => { const two = 'SENTK'.includes(b); const q = V3(), on = (s) => w && ((p) => w(q.set(s * Math.max(1e-4, s * p.x), p.y, p.z))); T.put(two ? b + 'r' : b, m, g, on(1)); T.put(two ? b + 'l' : b, m, mirrored(g), on(-1)); return g; };
    T.sheet = (f, o) => { const g = sheetOf(f, o); if (o.uv) { const q = g.attributes.uv; for (let i = 0; i < q.count; i++) { const r = o.uv(q.getX(i), q.getY(i)); q.setXY(i, r[0], r[1]); } } return g; };
    // (a sheet no finer than it need be: the small folds are in the picture on it. The lining one looks into is coarser still)
    const fewer = (n, k) => (n > 11 ? Math.max(10, Math.round(n * k)) : n), thin = (a) => (a.length < 12 ? a : a.filter((x, i) => i === 0 || i === a.length - 1 || i % 2 === 0));
    function sheetOf(f, o) {
      const q = Object.assign({}, o); if (!q.us) q.nu = fewer(q.nu, FINE); if (!q.vs) q.nv = fewer(q.nv, FINE);
      if (q.inner !== 'full' || q.hole) return KC.sheet(f, q);
      const us = q.us || KC.lin(q.nu), vs = q.vs || KC.lin(q.nv), ik = q.inCol === undefined ? 0.4 : q.inCol, a = KC.sheet(f, Object.assign({}, q, { inner: null, rim: 0.004 })), b = KC.sheet(f, Object.assign({}, q, { us: thin(us), vs: thin(vs), th: 0, inner: null, col: q.col ? (u, v, p, n) => q.col(u, v, p, n).map((x) => x * ik) : null })), P = b.attributes.position, N = b.attributes.normal, I = b.index;
      for (let i = 0; i < P.count; i++) { P.setXYZ(i, P.getX(i) - N.getX(i) * q.th, P.getY(i) - N.getY(i) * q.th, P.getZ(i) - N.getZ(i) * q.th); N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); } for (let i = 0; i < I.count; i += 3) { const t = I.getX(i + 1); I.setX(i + 1, I.getX(i + 2)); I.setX(i + 2, t); }
      return joined([a, b]);
    }
    T.band = (path, w, th, n, o) => bandOf(path, w, th, n, o);
    // a shape of three.js, coloured and set in its place
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
    T.solid = (g0, c, p, r, s) => { const g = KC.tint(g0, Array.isArray(c) ? c : arr(c)), sh = g0.userData.shade; if (sh) { const A = g.attributes.color.array; for (let i = 0; i < sh.length; i++) for (let k = 0; k < 3; k++) A[i * 3 + k] *= sh[i]; } if (!g.index) { const n = g.attributes.position.count, I = new Uint32Array(n); for (let i = 0; i < n; i++) I[i] = i; g.setIndex(new THREE.BufferAttribute(I, 1)); } M4.compose(p, r && r.isQuaternion ? r : Q.setFromEuler(E.set(...(r || [0, 0, 0]))), typeof s === 'number' ? V3(s, s, s) : V3(...s)); g.applyMatrix4(M4); return g; };
    // the turn that lays a shape on a surface: its z along n, its y as near to up (or to `up`) as it goes, then rolled
    T.lay = (n, roll, up) => { const Z = n.clone().normalize(), U = up || (Math.abs(Z.y) > 0.97 ? V3(0, 0, 1) : UPY), X = V3().crossVectors(U, Z).normalize(), Y = V3().crossVectors(Z, X), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); return roll ? q.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), roll)) : q; };
    const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(1, 1, 1, 11, 1), ball = new THREE.SphereGeometry(1, 9, 6), dome = new THREE.SphereGeometry(1, 8, 3, 0, TAU, 0, PI / 2); T.G = { box, cyl, ball, dome, ring: (t, n, m) => new THREE.TorusGeometry(1, t, m || 6, n || 20) };
    // a slab with its edges broken, filled out a little (a pouch, a plate): w, h, d; f: how far its face swells
    T.slab = (w, h, d, f, r) => { r = r || Math.min(w, h, d) * 0.22; const sq = (t, l) => { const e = l / 2; return clamp(t, -e, e); }; const big = Math.max(w, h) > 0.05, g = new THREE.BoxGeometry(w, h, d, big ? 4 : 2, big ? 4 : 2, Math.min(w, h, d) > 0.03 ? 2 : 1), P = g.attributes.position, near = (t, l) => { const q = Math.abs(t) / l; return big && q > 0.2 && q < 0.3 ? Math.sign(t) * (l / 2 - Math.max(r * 1.15, Math.min(0.006, l * 0.12))) : t; }, K = []; for (let i = 0; i < P.count; i++) { const x = near(P.getX(i), w), y = near(P.getY(i), h), z = P.getZ(i); K.push(big && (Math.abs(x) > w * 0.499 || Math.abs(y) > h * 0.499) ? 0.68 : 1.03); const ix = sq(x, w - 2 * r), iy = sq(y, h - 2 * r), iz = sq(z, d - 2 * r), v = V3(x - ix, y - iy, z - iz), l = v.length(); if (l > 1e-6) v.multiplyScalar(r / l); const e = (1 - Math.pow(2 * x / w, 2)) * (1 - Math.pow(2 * y / h, 2)); P.setXYZ(i, ix + v.x, iy + v.y, iz + v.z + (z > 0 ? (f || 0) * e : 0)); } g.userData.shade = K; g.computeVertexNormals(); { const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, (P.getX(i) + P.getZ(i)) * 4, (P.getY(i) + P.getZ(i)) * 4); } return g; };
    // a smooth line through { p, n }
    T.along = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map((q) => q.p), false, 'centripetal'), N = pts.length - 1; return (t) => { const x = clamp(t * N, 0, N - 1e-4), i = x | 0; return { p: c.getPoint(clamp(t, 0, 1)), n: pts[i].n.clone().lerp(pts[i + 1].n, x - i).normalize() }; }; };
    // a strap along such a line, a row of stitches down each side of it; put with put(g)
    T.strap = (put, pts, w, n, o) => {
      o = o || {}; const th = o.th || 0.0036, base = o.c || LEA, L = T.along(pts), web = o.web;
      put(o.m || (web ? 'cloth' : 'hide'), bandOf(L, w, th, n, { us: [0, 0.08, 0.5, 0.92, 1], crown: web ? 0.0006 : 0.0014, lift: o.lift || 0, tile: web ? [0.1, 0.1] : [0.12, 0.12], col: web ? T.webCol(base) : T.strapCol(base) }));
      if (!o.plain) for (const s of [-1, 1]) put('cloth', bandOf((t) => { const q = L(t), d = L(Math.min(1, t + 0.01)).p.clone().sub(L(Math.max(0, t - 0.01)).p).normalize(), x = V3().crossVectors(d, q.n).normalize(); return { p: q.p.clone().addScaledVector(x, s * (w / 2 - 0.0042)), n: q.n }; }, 0.0015, 0, Math.round(n * 1.25), { us: [0, 1], edges: NOEDGE, lift: th + (o.lift || 0) + 0.0011, col: (u, v) => arr(o.thr || THR, (v * (o.rep || n * 2.2)) % 1 < 0.6 ? 1.05 : 0.4) }));
      return L;
    };
    // a buckle at p facing n: a frame and its tongue
    T.buckle = (put, p, n, w, h, roll, c) => { const q = T.lay(n, roll), t = 0.0044, b = c || BRASS, at = (x, y, z, a, d, e) => put('iron', T.solid(box, b, V3(x, y, z).applyQuaternion(q).add(p), q, [a, d, e])); for (const s of [-1, 1]) { at(0, s * h / 2, 0, w, t, 0.005); at(s * w / 2, 0, 0, t, h + t, 0.005); } at(w * 0.02, 0, 0.002, w * 0.92, 0.0032, 0.0032); };
    T.stud = (put, p, n, r, c, m) => { const q = new THREE.Quaternion().setFromUnitVectors(UPY, n.clone().normalize()); put(m || 'iron', T.solid(dome, c || BRASS, p, q, [r, r * 0.55, r])); };
    T.tube = (pts, r, c, n, k) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V3(...p)))), Math.max(4, Math.round((n || 20) * 0.7)), r, Math.min(k || 6, 6)); return KC.tint(g, arr(c)); };
    // carved whole from what it is made of: fn a distance, col(p, n) its colour; the picture laid on from the side each point faces
    T.carve = (fn, lo, hi, cell, col, uvk) => {
      const q = G.GFX.S.mesh(fn, lo, hi, cell), P = q.attributes.position, N = q.attributes.normal, n = P.count, uv = new Float32Array(n * 2), c = new Float32Array(n * 3), p = V3(), v = V3(); uvk = uvk || 7;
      for (let i = 0; i < n; i++) { p.fromBufferAttribute(P, i); v.fromBufferAttribute(N, i); const ax = Math.abs(v.x), ay = Math.abs(v.y), az = Math.abs(v.z); uv[i * 2] = (ax >= ay && ax >= az ? p.z : p.x) * uvk; uv[i * 2 + 1] = (ay > ax && ay >= az ? p.z : p.y) * uvk; const k = col(p, v); c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2]; }
      q.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); q.setAttribute('color', new THREE.BufferAttribute(c, 3)); return q;
    };
    // cloth: its dye uneven, paler where the weather falls on it, dirty in patches and where dirt says so
    T.dye = (base, o) => { o = o || {}; return (p, n, dirt, k) => {
      const n1 = nz2(p.x * 1.7 + 2.7, p.y * 1.4 + 0.4 + (o.s || 0), p.z * 1.7 + 1.9), n2 = nz(p.x * 6, p.y * 5 + 1, p.z * 6 + 3);
      _c.copy(base).multiplyScalar(1.12 + 0.09 * n1 + 0.05 * n2).lerp(DUST, Math.max(0, n.y) * (o.fade === undefined ? 0.12 : o.fade)).lerp(MUD, clamp((dirt || 0) * (0.7 + 0.5 * n1) + (o.soil === undefined ? 0.1 : o.soil) * ksm(0, 0.9, nz2(p.x * 0.7 + 4, p.y * 0.6 + (o.s || 0), p.z * 0.7 + 2)), 0, 0.85));
      return arr(_c, k); }; };
    // leather: darker at its edges (e: how far from one, 0..1), rubbed pale in places
    T.lea = (base) => (p, e, k) => { const q = nz2(p.x * 1.3 + 3, p.y * 1.1, p.z * 1.3 + 1), r = nz(p.x * 5, p.y * 5, p.z * 5); _c.copy(base).multiplyScalar(1.12 + 0.16 * q + 0.07 * r + 0.16 * bump(e - 0.17, 0.07)).lerp(LEAD, clamp((1 - ksm(0, 0.14, e)) * 0.65 + 0.2 * ksm(0.1, 0.8, nz2(p.x * 0.7 + 1, p.y * 0.7, p.z * 0.7)), 0, 0.85)); return arr(_c, k); };
    T.strapCol = (base) => { const L = T.lea(base); return (u, v, p) => L(p, Math.min(u, 1 - u) * 2); };
    T.webCol = (base) => (u, v, p) => { _c.copy(base).multiplyScalar(1.05 + 0.1 * nz2(p.x * 3, p.y * 3, p.z * 3) - 0.35 * (1 - ksm(0, 0.08, Math.min(u, 1 - u)))); return arr(_c); };
    // metal: its hollows dark, its edges bright (e: 1 at an edge)
    T.met = (base) => (p, e, k) => { const q = nz2(p.x * 2 + 3, p.y * 2, p.z * 2 + 1), r = nz(p.x * 9, p.y * 9, p.z * 9); _c.copy(base).multiplyScalar(0.92 + 0.12 * q + 0.08 * r + 0.35 * (e || 0)); return arr(_c, k); };
    return T;
  }
  const NOEDGE = { v0: false, v1: false, u0: false, u1: false };

  // ---- a trunk by its rows [v, height, half its width, depth in front, depth behind], top to bottom: surf(a, v), a the way round from the
  // front (+: the right side)
  function trunkOf(R, off, pw) {
    pw = pw || 0.9;
    const surf = (a, v) => { const s = Math.sin(a), c = Math.cos(a), o = off ? off(a, v) : 0, W = tab(R, v, 2) + o, D = tab(R, v, c >= 0 ? 3 : 4) + o; return [W * Math.sign(s) * Math.pow(Math.abs(s), pw), tab(R, v, 1), D * Math.sign(c) * Math.pow(Math.abs(c), pw)]; };
    // (the way down it at a height: between which rows, then closer by the chord, the far end's weight halved when it stays; the last one kept)
    let y1, v1; const vOf = (y) => {
      if (y === y1) return v1; const n = R.length; let i = 1; while (i < n - 1 && R[i][1] > y) i++;
      let lo = R[i - 1][0], hi = R[i][0], a = R[i - 1][1] - y, b = R[i][1] - y, m = lo, s = 0; if (a <= 0) m = lo; else if (b >= 0) m = hi;
      else for (let k = 0; k < 24; k++) { m = (lo * b - hi * a) / (b - a); const e = tab(R, m, 1) - y; if (Math.abs(e) < 2e-9) break; if (e > 0) { lo = m; a = e; if (s > 0) b /= 2; s = 1; } else { hi = m; b = e; if (s < 0) a /= 2; s = -1; } }
      y1 = y; return (v1 = m); };
    const on = (a, v, o) => { const q = KC.at(surf, a, v); q.n.negate(); q.p.addScaledVector(q.n, o || 0); return q; };
    return { surf, vOf, on, y: (a, y, o) => on(a, vOf(y), o), x: (x, y, o, back) => { const v = vOf(y), t = Math.min(1, Math.abs(x) / tab(R, v, 2)); let a = Math.sign(x) * Math.asin(Math.pow(t, 1 / pw)); if (back) a = PI - a; return on(a, v, o); } };
  }
  // (u from the middle of the back round by the right to the front and on: the way round that turns the outer side out)
  const aOf = (u) => -(u - 0.5) * TAU, uOf = (a) => 0.5 - a / TAU;
  // a man's trunk in a shirt: broad at the breast, drawn in at the waist
  const MAN = [[0, 0.682, 0.05, 0.041, 0.071], [0.06, 0.65, 0.1, 0.068, 0.089], [0.13, 0.612, 0.153, 0.094, 0.104], [0.2, 0.566, 0.172, 0.116, 0.121], [0.3, 0.5, 0.174, 0.135, 0.134], [0.45, 0.4, 0.166, 0.137, 0.134], [0.62, 0.28, 0.151, 0.123, 0.12], [0.8, 0.15, 0.143, 0.112, 0.11], [0.9, 0.08, 0.149, 0.114, 0.114], [1, 0, 0.162, 0.118, 0.127]];

  // ---- a sleeve: from inside the shoulder, over it and down. sleeveF(T, o) -> f(u, v): o.R rows [v, half its breadth, half its depth], o.k how
  // much of the folds it takes, o.end where it ends (m below the shoulder's joint), o.cz how it leans
  function sleeveF(T, o) {
    const { sx, sy } = T, rho = 0.056, L0 = rho * PI / 2 * 0.86, end = o.end, L = L0 + end - 0.1;
    return (u, v) => {
      const a = PI + TAU * u, d = v * L, t = Math.min(1, d / L0), ph = PI / 2 * (0.86 * (1 - t) ), dn = Math.max(0, d - L0), cx = sx - rho + rho * Math.cos(ph), cy = sy - 0.1 + rho * Math.sin(ph) - dn;
      const r1 = tab(o.R, v, 1), r2 = tab(o.R, v, 2), below = Math.max(0, sy - cy), h = (o.k || 0) * foldAt(o.set || 'arm', u, (o.v0 || 0) + below / (o.H || 0.6)) * ksm(0.02, 0.09, below) + (o.off ? o.off(a, v, below) : 0), c = Math.cos(a) * (r1 + h), s = Math.sin(a) * (r2 + h);
      return [cx + c * Math.cos(ph), cy + c * Math.sin(ph), s + (o.cz ? o.cz(v) : 0)];
    };
  }
  // where on the limb's picture it lies
  const armUV = (end) => (u, v) => [0.4 * u, (v * (0.0757 + end - 0.1) + 0.03) / 0.6];
  // ---- a trouser leg, the right one: from the waist, half of the seat with a seam down the middle before and behind, then the leg. o.R rows
  // [height, half its breadth, half its depth, its middle's x, z]; o.y1 where it ends
  const SEAT = [[-0.2, 0.18, 0.104, 0.124], [-0.1, 0.177, 0.11, 0.137], [-0.03, 0.173, 0.117, 0.14], [0.05, 0.158, 0.118, 0.126], [0.13, 0.147, 0.113, 0.111]];
  function legF(o) {
    const y0 = o.y0 || 0.12, y1 = o.y1, S = o.seat || SEAT;
    return (u, v) => {
      const a = PI + TAU * u, y = y0 + (y1 - y0) * v, c = Math.cos(a), s = Math.sin(a), rx = tab(o.R, y, 1), rz = tab(o.R, y, 2), k = ksm(-0.1, -0.23, y), cx = mix(0.085, tab(o.R, y, 3), ksm(0.05, -0.2, y)), cz = tab(o.R, y, 4) * k;
      let r = 1 / Math.sqrt(c * c / (rx * rx) + s * s / (rz * rz));
      if (k < 1) { const W = tab(S, y, 1), D = tab(S, y, s >= 0 ? 2 : 3), A = c * c / (W * W) + s * s / (D * D), B = c * cx / (W * W), C = cx * cx / (W * W) - 1; r = mix((-B + Math.sqrt(Math.max(0, B * B - A * C))) / A, r, k); }
      if (c < -0.02) r = smin(r, (cx - mix(0.0008, 0.004, k)) / -c, 0.012 * k + 0.004);
      r += (o.k || 0) * foldAt('leg', u, (y0 - y) / 0.94) * ksm(0.1, 0.02, y) * (c < 0 ? ksm(0.0, 0.02, cx + r * c) * k + (1 - k) : 1) + (o.off ? o.off(a, y) : 0);
      return [cx + r * c, y, cz + r * s];
    };
  }
  const legUV = (y0, y1) => (u, v) => [0.4 + 0.6 * u, v * (y0 - y1) / 0.94];

  // ==== putting it on ====
  const MADE = {};
  // the shapes of a list put together, laid out from the bone's own place
  function together(list, o, bend) {
    let nv = 0, ni = 0; for (const q of list) { nv += q.g.attributes.position.count; ni += q.g.index.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), si = bend ? new Uint16Array(nv * 4) : null, sw = bend ? new Float32Array(nv * 4) : null, p = V3(); let k = 0, j = 0;
    for (const { g, w } of list) {
      const A = g.attributes, n = A.position.count, I = g.index;
      for (let i = 0; i < n; i++) {
        const e = k + i, e3 = e * 3; p.fromBufferAttribute(A.position, i); pos[e3] = p.x - o[0]; pos[e3 + 1] = p.y - o[1]; pos[e3 + 2] = p.z - o[2]; nor[e3] = A.normal.getX(i); nor[e3 + 1] = A.normal.getY(i); nor[e3 + 2] = A.normal.getZ(i);
        if (A.uv) { uv[e * 2] = A.uv.getX(i); uv[e * 2 + 1] = A.uv.getY(i); } if (A.color) { col[e3] = A.color.getX(i); col[e3 + 1] = A.color.getY(i); col[e3 + 2] = A.color.getZ(i); } else col[e3] = col[e3 + 1] = col[e3 + 2] = 1;
        if (bend) { const q = w(p); for (let c = 0; c < q.length; c++) { si[e * 4 + c] = q[c][0]; sw[e * 4 + c] = Math.max(0, q[c][1]); } }
      }
      for (let i = 0; i < I.count; i++) idx[j + i] = I.getX(i) + k; k += n; j += I.count;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (bend) { g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  const HIDE = { suit: (J) => [J.chest, J.body, ...J.arms.flatMap((a) => [a.sh, a.el]), ...J.legs.flatMap((l) => [l.hip, l.kn])].map((b) => [b, J.M.suit]), boot: (J) => J.legs.map((l) => [l.kn, J.M.boot]), skin: (J) => [[J.chest, J.M.skin]] };
  function wear(J, K, cls) {
    let D = MADE[cls];
    if (!D) {
      const at = AV.SHAPE[cls].at, T = workshop(at); MAKE[cls](T, K); D = MADE[cls] = { L: [], falls: null, hide: T.hide || ['suit', 'boot', 'skin'], after: T.after };
      for (const [k, list] of T.parts) { const [b, m, bend] = k.split('|'); D.L.push({ b, m, bend: bend === '1', g: together(list, T.org(b), bend === '1') }); }
      if (T.falls) D.falls = T.falls.map((q) => ({ D: q.D, L: [...q.parts].map(([m, list]) => ({ m, g: together(list, [0, 0, 0], false) })) }));
    }
    if (J.hood) J.hood.visible = false;
    const surf = (m, how) => { const q = SURF[m], o = { roughness: q[1], metalness: q[2], vertexColors: true }, x = K.mat('k1_' + m + how, 0xffffff, o); x.userData.surf = m; return KC.grain(x, q[0], q[3]); };
    const bone = { B: J.body, C: J.chest, H: J.head, Sl: J.arms[0].sh, Sr: J.arms[1].sh, El: J.arms[0].el, Er: J.arms[1].el, Nl: J.arms[0].hand, Nr: J.arms[1].hand, Tl: J.legs[0].hip, Tr: J.legs[1].hip, Kl: J.legs[0].kn, Kr: J.legs[1].kn }, sk = {};
    const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.frustumCulled = false; return o; };
    for (const q of D.L) { const b = bone[q.b], o = q.bend ? KC.bent(q.g, surf(q.m, 'b'), sk[q.b] || (sk[q.b] = KC.bend(J, b))) : mesh(q.g, surf(q.m, '')); b.add(o); J.dressed.push(o); }
    if (D.falls) for (const F of D.falls) { const g = new THREE.Group(); J.body.add(g); J.dressed.push(g); for (const q of F.L) g.add(mesh(q.g, surf(q.m, ''))); KC.cloth(J, [g], F.D); }
    KC.hide(J, D.hide.flatMap((k) => HIDE[k](J))); if (D.after) D.after(J, K);
  }
  const MAKE = {};
  const enlist = (cls) => { AV.SHAPE1[cls] = Object.assign({}, AV.SHAPE[cls], { own: true, fn: null, k: 'k1' }); AV.DRESS[cls] = (J, K) => wear(J, K, cls); };
  AV.K1 = { MAKE, enlist, workshop, trunkOf, sleeveF, legF, FOLDS, foldAt };

//@COMMON
  // a colour made darker or lighter
  const arrC = (c, k) => new THREE.Color(c.r * k, c.g * k, c.b * k);
  // ==== what several of them wear ====
  // a leg of trousers full enough to fold, tucked into the boot
  const LEGS = [[-0.735, 0.058, 0.06, 0.1, -0.012], [-0.715, 0.074, 0.077, 0.101, -0.011], [-0.67, 0.08, 0.083, 0.101, -0.008], [-0.58, 0.074, 0.079, 0.101, -0.006], [-0.49, 0.072, 0.078, 0.1, 0.002], [-0.38, 0.081, 0.088, 0.098, 0], [-0.27, 0.089, 0.098, 0.095, -0.002], [-0.18, 0.093, 0.104, 0.092, -0.003], [-0.1, 0.092, 0.104, 0.09, 0], [0.13, 0.09, 0.1, 0.088, 0]];
  function trousers(T, col, o) {
    o = o || {}; const y0 = 0.12, y1 = o.y1 || -0.735, f = legF({ y0, y1, R: o.R || LEGS, seat: o.seat, k: o.k === undefined ? 0.75 : o.k, off: o.off });
    T.pair('T', 'limb', T.sheet(f, { nu: 32, nv: 50, closedU: true, uv: legUV(y0, y1), col: (u, v, p, n) => {
      const knee = bump(p.y + 0.5, 0.06) * ksm(0, 0.05, p.z), low = ksm(-0.55, -0.74, p.y), c = Math.cos(PI + TAU * u);
      return col(p, n, 0.1 + 0.4 * knee + 0.3 * low + (o.dirt || 0), (1 - 0.4 * ksm(0.03, 0.005, p.x) * ksm(-0.28, -0.16, p.y)) * (1 - 0.35 * ksm(0.02, 0.08, p.y)) * (1 - 0.3 * bump(c + 0.98, 0.04) * ksm(-0.15, -0.22, p.y)) * (1 - 0.2 * bump(p.x - 0.004, 0.004) * ksm(-0.2, -0.1, p.y)));
    } }), T.W.leg);
    // (the seam down the outside)
    T.pair('T', 'cloth', bandOf((t) => { const q = KC.at(f, 0.5, 0.16 + 0.76 * t); return { p: q.p, n: q.n }; }, 0.006, 0.0013, 44, { us: [0, 0.5, 1], tile: [0.1, 0.1], col: (u, v, p) => col(p, V3(1, 0, 0), 0.15, 0.85) }), T.W.leg);
    T.legAt = (u, y, out) => { const q = KC.at(f, u, (y0 - y) / (y0 - y1)); q.p.addScaledVector(q.n, out || 0); return q; }; return f;
  }
  // a boot on the right foot, laid out from the knee: laced over its tongue, a welted sole; o: top (its height), c the leather, lace, cap (a
  // toe of steel), wrap (canvas wound round its leg, this colour), buckles (straps instead of laces)
  function boots(T, o) {
    const S = G.GFX.S, base = o.c, L = T.lea(base), top = o.top || -0.2, RUB = COL(0x1e1b18), at = (g) => g.applyMatrix4(new THREE.Matrix4().makeTranslation(0.1, -0.49, 0)), K = (m, g) => T.pair('K', m, at(g));
    const foot = (x, z) => { const t = clamp((z + 0.02) / 0.13, 0, 1), w = 0.0365 + 0.0095 * Math.sin(t * PI * 0.62), c = 0.004 * t; return Math.hypot(x - c, Math.max(0, z - 0.112, -0.028 - z)) - w; };
    const fn = (x, y, z) => {
      let d = S.cone(x, y, z, 0, top + 0.03, -0.01, 0, -0.375, -0.014, o.r || 0.058, 0.0425); d = Math.max(d, y - top);
      d = S.smin(d, S.ell(x, y, z, 0, -0.41, -0.026, 0.0385, 0.04, 0.043), 0.02); d = S.smin(d, S.ell(x, y, z, 0.002, -0.392, 0.04, 0.039, 0.042, 0.075), 0.03); d = S.smin(d, S.ell(x, y, z, 0.004, -0.414, 0.104, 0.044, 0.032, 0.047), 0.022);
      d += 0.0026 * Math.sin((y + 0.36) * 200 + z * 60) * bump(y + 0.36, 0.035) * ksm(-0.05, 0.03, z + 0.02) + 0.002 * Math.sin(y * 150 + x * 70 + z * 40) * ksm(-0.33, -0.25, y);
      d = Math.max(d, -0.436 - y);
      return Math.min(d, Math.max(foot(x, z), Math.abs(y + 0.4445) - 0.0095, -Math.max(Math.abs(z - 0.008) - 0.012, y + 0.4455)));
    };
    K('hide', T.carve(fn, [-0.075, -0.46, -0.085], [0.075, top + 0.012, 0.166], o.cell || 0.0135, (p, n) => {
      if (p.y < -0.4345) return arr(RUB, 0.9 + 0.3 * nz(p.x * 20, p.y * 40, p.z * 20)); const cap = o.cap && p.z > 0.096 && p.y < -0.39, c = cap ? arr(STEEL, 0.6 + 0.2 * nz2(p.x * 9, p.y * 9, p.z * 9)) : L(p, ksm(-0.432, -0.415, p.y) * ksm(top, top - 0.012, p.y) * (p.z > 0.07 ? ksm(0.0, 0.008, Math.abs(p.z - 0.078)) : 1), 1 + 0.35 * bump(p.y + 0.4, 0.03) * ksm(0.09, 0.14, p.z)), m = 0.5 * ksm(-0.385, -0.43, p.y) * (0.6 + 0.5 * nz2(p.x * 7, p.y * 7, p.z * 7));
      return [mix(c[0], MUD.r, m), mix(c[1], MUD.g, m), mix(c[2], MUD.b, m)];
    }, 7));
    const on = (x, y) => { let z = 0.13; for (let k = 0; k < 40; k++) { const d = fn(x, y, z); if (d < 0.0004) break; z -= d * 0.8; } return V3(x, y, z); };
    if (!o.buckles) { const N = o.n || 7, kn = [], y1 = o.wrap ? -0.31 : top - 0.014; for (let k = 0; k <= N; k++) { const y = y1 - k * (0.372 + y1) / N, w = 0.0165; kn.push([on(-w, y), on(w, y)]); }
      const ring = T.G.ring(0.35, 6, 3); for (let k = 0; k <= N; k++) for (const s of [0, 1]) { const p = kn[k][s]; K('iron', T.solid(ring, BRASS, p.clone().add(V3(0, 0, 0.001)), null, [0.0034, 0.0034, 0.003])); if (k < N) { const b = kn[k + 1][1 - s], m = p.clone().add(b).multiplyScalar(0.5); m.z = on(m.x, m.y).z + 0.0035; K('cloth', T.tube([p.clone().add(V3(0, 0, 0.002)), m, b.clone().add(V3(0, 0, 0.002))], 0.0018, o.lace || COL(0x8a7a58), 4, 3)); } } }
    else for (const y of o.buckles) { const P = []; for (let i = 0; i <= 18; i++) { const a = i / 18 * TAU, d = V3(Math.sin(a), 0, Math.cos(a)); let r = 0.09; for (let k = 0; k < 30; k++) { const q = fn(d.x * r, y, -0.012 + d.z * r); if (q < 0.0004) break; r -= q * 0.8; } P.push({ p: V3(d.x * r, y, -0.012 + d.z * r), n: d }); } T.strap(K, P, 0.02, 24, { c: LEAD, plain: true, lift: 0.0005 }); const q = P[3]; T.buckle(K, q.p.clone().addScaledVector(q.n, 0.006), q.n, 0.018, 0.026, 0, o.bc || BRASS); }
    // (canvas wound round the leg of it, each turn over the last)
    if (o.wrap) { const wc = T.dye(o.wrap, { soil: 0.3, s: 7 }), wy0 = top + 0.004, wy1 = -0.335, n = 7; K('cloth', T.sheet((u, v) => { const a = (u - 0.5) * TAU, y = mix(wy0, wy1, v), s = frac(v * n + u), r = mix(0.0615, 0.0475, v) + 0.0042 * (1 - s) + 0.0008 * Math.sin(a * 9 + v * 40); return [r * Math.cos(a), y, -0.011 + r * 1.03 * Math.sin(a)]; }, { nu: 30, nv: 34, closedU: true, th: 0.003, tile: [0.2, 0.2], col: (u, v, p, n2) => wc(p, n2, 0.2 + 0.4 * v, 0.62 + 0.5 * Math.pow(1 - frac(v * n + u), 0.6)) })); }
    return { fn, on, K };
  }
  // a jacket: its trunk from the neck to the hem below the belt; o: rows, k the folds, open(v) how far its fronts stand apart
  const JACK = [[0, 0.68, 0.056, 0.047, 0.074], [0.05, 0.652, 0.104, 0.074, 0.093], [0.11, 0.614, 0.156, 0.1, 0.109], [0.17, 0.568, 0.177, 0.123, 0.126], [0.26, 0.5, 0.179, 0.143, 0.14], [0.38, 0.4, 0.171, 0.145, 0.14], [0.52, 0.28, 0.159, 0.132, 0.127], [0.66, 0.16, 0.155, 0.124, 0.122], [0.74, 0.095, 0.16, 0.126, 0.127], [0.84, 0.02, 0.177, 0.134, 0.142], [1, -0.115, 0.198, 0.14, 0.158]];
  // (its skirts go with the thighs as much as with the pelvis)
  const hemW = (T) => (p) => { const q = T.W.trunk(p), t = 0.55 * ksm(-0.0, -0.15, p.y); return t > 0 ? [[0, 1 - t], [9, t * ksm(0.05, -0.05, p.x)], [10, t * ksm(-0.05, 0.05, p.x)]] : q; };
  function jacket(T, col, o) {
    o = o || {}; const nk = (T.neck = (a) => (o.dip ? o.dip * Math.max(0, 1 - Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / 0.85) : 0)), nv = (a, v) => mix(nk(a), 1, v), R = o.R || JACK, k = o.k === undefined ? 0.8 : o.k, yT = R[0][1], yB = R[R.length - 1][1], fv = (v) => (yT - tab(R, v, 1)) / 0.72;
    const F = trunkOf(R, (a, v) => (o.fat ? o.fat(a, v) : 0) + k * foldAt('coat', uOf(a), fv(v)) * ksm(0.06, 0.18, v) * (o.calm ? o.calm(a, tab(R, v, 1)) : 1), o.pw);
    const op = o.open, f = op ? (u, v) => { const g = op(v); const a = TAU - g - u * (TAU - 2 * g); return F.surf(a, nv(a, v)); } : (u, v) => F.surf(aOf(u), nv(aOf(u), v));
    T.put('C', o.m || 'coat', T.sheet(f, { us: op ? KC.ends(o.nu || 54, 0.35, 'both') : KC.lin(o.nu || 54), nv: o.nv || 40, closedU: !op, th: 0.004, rim: 0.02, edges: { v0: false }, uv: (u, v) => { const g = op ? op(v) : 0, a = op ? TAU - g - u * (TAU - 2 * g) : aOf(u); return [uOf(a), fv(nv(a, v))]; }, col: (u, v, p, n) => {
      const g = op ? op(v) : 0, a = op ? TAU - g - u * (TAU - 2 * g) : aOf(u), back = Math.abs(Math.sin(a / 2)); return col(p, n, 0.12 * ksm(0.2, -0.1, p.y), (1 - 0.25 * bump(back - 1, 0.0006) * ksm(0.6, 0.55, p.y)) * (1 - 0.35 * bump(Math.abs(p.x) - T.sx + 0.028, 0.018) * ksm(0.36, 0.44, p.y) * ksm(0.56, 0.46, p.y)) * (o.shade ? o.shade(a, p) : 1)); } }), o.w || hemW(T));
    T.F = F; T.open = op; return F;
  }
  // its collar turned down over it, two points on the breast: it stands on the edge of the neck, folds and lies on the shoulders; g: how far
  // from the middle in front it begins, w how broad, pt how much longer at its points
  function collar(T, F, col, o) {
    o = o || {}; const g = o.g || 0.06, w0 = o.w || 0.05, pt = o.pt || 0.03, q = V3(), top = V3();
    T.put('C', 'cloth', T.sheet((u, v) => {
      const a = TAU - g - u * (TAU - 2 * g), s = Math.sin(a), c = Math.cos(a), bk = 0.5 - 0.5 * c, P = ksm(0.17, 0, Math.min(u, 1 - u)), B = F.surf(a, T.neck ? T.neck(a) : 0), H = 0.009 + 0.026 * bk, t = Math.min(1, v / 0.35);
      q.set(B[0], B[1] - 0.002, B[2]); q.x -= 0.0035 * t * s * bk; q.z -= 0.0035 * t * c * bk; q.y += H * t; if (v <= 0.35) return q.toArray();
      const k = clamp((v - 0.35) / 0.15, 0, 1) * PI, r = 0.0048 * (1 - Math.cos(k)); q.x += r * s; q.z += r * c; q.y += 0.0048 * Math.sin(k); if (v <= 0.5) return q.toArray();
      const e = (v - 0.5) / 0.5, w = (w0 + pt * P) * mix(1, 0.62, Math.pow(Math.abs(s), 3)), aa = a + (a < PI ? 1 : -1) * 0.12 * P * e, l = F.y(aa, B[1] - w * (0.12 + 0.88 * e), 0.0065); top.copy(l.p); q.lerp(top, ksm(-0.1, 0.42, e)); return q.toArray();
    }, { us: KC.ends(48, 0.5, 'both'), vs: [0, 0.12, 0.24, 0.35, 0.39, 0.43, 0.47, 0.5, 0.56, 0.62, 0.7, 0.8, 0.9, 0.96, 1], th: 0.0032, inner: 'full', inCol: 0.7, tile: [0.2, 0.2], col: (u, v, p, n) => col(p, n, 0.04, (v > 0.97 || Math.min(u, 1 - u) < 0.012 ? 0.7 : Math.abs(v - 0.9) < 0.02 ? 0.85 : 1.1) * (v < 0.35 ? 0.7 : 1)) }), T.W.trunk);
  }
  // a pocket or a pouch of cloth lying on a surface at q { p, n }: w, h, how deep; its flap over it, a button or a strap
  function pouch(put, T, q, w, h, d, c, o) {
    o = o || {}; const col = (k) => { _c.copy(c).multiplyScalar(k); return arr(_c); }, r = T.lay(o.up ? V3(q.n.x, 0, q.n.z) : q.n, o.roll || 0), N = V3(0, 0, 1).applyQuaternion(r), Y = V3(0, 1, 0).applyQuaternion(r), X = V3(1, 0, 0).applyQuaternion(r), m = o.m || 'cloth', at = (x, y, z) => q.p.clone().addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(N, z);
    put(m, T.solid(T.slab(w, h, d, d * 0.22), col(1.05), at(0, 0, d / 2 - 0.002), r, 1)); const fh = o.fh || h * 0.42; put(m, T.solid(T.slab(w * 1.07, fh, d * 0.5 + 0.007, d * 0.12), col(1.2), at(0, h / 2 - fh / 2 + 0.004, d * 0.78), r, 1));
    if (o.strap) { put(o.sm || 'hide', T.solid(T.slab(w * 0.2, fh * 1.35, 0.004, 0.001), arr(o.strap), at(0, h / 2 - fh * 0.7, d * 1.12 + 0.002), r, 1)); put('iron', T.solid(T.G.box, BRASS, at(0, h / 2 - fh * 1.05, d * 1.12 + 0.005), r, [w * 0.26, 0.007, 0.004])); }
    else if (o.btn !== 0) T.stud(put, at(0, h / 2 - fh * 0.72, d * 1.13 + 0.0015), N, 0.0055, o.btn || BRASS);
  }
  // points that lie on a trunk all the way: [x, y, how far off it, behind] each, with more of them put between
  const lie = (F, L, n) => { const P = []; for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1], N = !!a[3] === !!b[3] ? n || 4 : 0; if (!N) { P.push(F.x(a[0], a[1], a[2], a[3]), F.on(Math.sign(a[0]) * PI / 2, F.vOf(a[1] + 0.006), a[2])); continue; } for (let k = 0; k < N; k++) { const t = k / N; P.push(F.x(mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t), a[3])); } } const e = L[L.length - 1]; P.push(F.x(e[0], e[1], e[2], e[3])); return P; };
  // a seam: the edge of the cloth turned under, a row of stitches beside it
  function seam(T, put, pts, col, thr, n) {
    n = n || 40; const L = T.along(pts); put('cloth', bandOf(L, 0.0075, 0.0011, n, { us: [0, 0.3, 1], tile: [0.1, 0.1], col: (u, v, p) => col(p, UPY, 0, u < 0.1 ? 0.45 : 1.02) }));
    put('cloth', bandOf((t) => { const q = L(t), d = L(Math.min(1, t + 0.01)).p.clone().sub(L(Math.max(0, t - 0.01)).p).normalize(), x = V3().crossVectors(d, q.n).normalize(); return { p: q.p.clone().addScaledVector(x, 0.0012), n: q.n }; }, 0.0014, 0, Math.round(n * 1.6), { us: [0, 1], edges: NOEDGE, lift: 0.0019, col: (u, v) => arr(thr, (v * n * 1.8) % 1 < 0.6 ? 1.05 : 0.45) }));
  }
  // points round a trunk at a height that may change with the way round
  const girth = (F, y, o, n) => { const P = []; for (let i = 0; i <= (n || 48); i++) { const a = i / (n || 48) * TAU; P.push(F.y(a, typeof y === 'function' ? y(a) : y, typeof o === 'function' ? o(a) : o)); } for (const q of P) { q.n.y *= 0.3; q.n.normalize(); } return P; };
  // round a sleeve or a leg at v
  const ringOf = (f, v, o, n) => { const P = []; for (let i = 0; i <= (n || 22); i++) { const q = KC.at(f, i / (n || 22), typeof v === 'function' ? v(i / (n || 22)) : v); P.push({ p: q.p.addScaledVector(q.n, o || 0), n: q.n }); } return P; };
  // a round of a gun: its case and its nose, from p along d
  const round = (put, T, p, d, r, l, c, nose) => { const q = new THREE.Quaternion().setFromUnitVectors(UPY, d); put('iron', T.solid(T.G.cyl8 || (T.G.cyl8 = new THREE.CylinderGeometry(1, 1, 1, 9, 1)), c, p, q, [r, l, r])); if (nose) put('iron', T.solid(T.G.nose || (T.G.nose = new THREE.SphereGeometry(1, 8, 4, 0, TAU, 0, PI / 2)), nose, p.clone().addScaledVector(d, l / 2), q, [r * 0.86, l * 0.42, r * 0.86])); };
  // a cup of hard leather over the knee, two straps behind it (it goes with the shin)
  function kneeGuard(T, c, sc, o) {
    o = o || {}; const K = (m, g) => T.pair('K', m, g, T.W.knee), L = T.lea(c), f = (x, y) => { const a = (0.5 - x) * 2.5, h = mix(0.075, -0.075, y), q = 1 - 0.3 * Math.pow(Math.abs(2 * y - 1), 3), sw = 0.012 * bump(h - 0.006, 0.035) * bump(a, 0.8), r = 0.088 + sw + 0.004 * bump(Math.abs(h) - 0.05, 0.007); return [0.1 + r * Math.sin(a * q) * 0.93, -0.497 + h, 0.004 + r * Math.cos(a * q) * 1.02]; };
    K(o.m || 'hide', T.sheet(f, { nu: 18, nv: 16, th: 0.005, rim: 0.012, tile: [0.12, 0.12], col: (x, y, p) => { const e = Math.min(x, 1 - x, y, 1 - y) * 2; return o.m === 'iron' ? T.met(c)(p, e < 0.08 ? 0.7 : 0) : L(p, e, 1 + 0.25 * bump(p.y + 0.49, 0.03)); } }));
    for (const x of [0.06, 0.94]) for (const y of [0.18, 0.82]) { const q = KC.at(f, x, y); T.stud(K, q.p.addScaledVector(q.n, 0.001), q.n, 0.005); }
    for (const h of [0.045, -0.052]) { const P = []; for (let i = 0; i <= 14; i++) { const a = PI + (i / 14 - 0.5) * 3.9, r = h > 0 ? 0.086 : 0.082; P.push({ p: V3(0.1 + r * Math.sin(a) * 0.95, -0.497 + h, 0.002 + r * Math.cos(a)), n: V3(Math.sin(a), 0, Math.cos(a)) }); } T.strap(K, P, 0.022, 22, { c: sc, web: 1, plain: true, th: 0.003 }); }
  }
  // cloth thrown over both shoulders: rows [v, height, half its width, its depth before, behind]; o.gap(v) how far its edges stand apart in
  // front (none: whole), o.hem(a) how much longer it is there, o.n how many folds, o.amp how deep. surf(a, v)
  function mantle(T, R, col, o) {
    const n = o.n || 9, amp = o.amp === undefined ? 0.012 : o.amp, y0 = R[0][1], ph = o.ph || 0, set = o.set || 'fall';
    const surf = (a, v) => { const s = Math.sin(a), c = Math.cos(a), k = Math.pow(ksm(0.15, 1, v), 1.3), fo = amp * k * (0.6 * Math.sin(a * n + ph + 0.6 * Math.sin(v * 3 + a)) + 0.4 * Math.sin(a * (n * 1.7) + 2 + ph)) + 0.45 * foldAt(set, uOf(a) * 1.4, v * 0.4) * ksm(0.1, 0.35, v), y = y0 + (tab(R, v, 1) - y0) * (1 + (o.hem ? o.hem(a) : 0) * v), W = tab(R, v, 2) + fo, D = tab(R, v, c >= 0 ? 3 : 4) + fo + (c > 0 ? 0.035 * ksm(0.3, 0.8, v) * ksm(0.2, 0.8, Math.abs(s)) : 0); return [W * Math.sign(s) * Math.pow(Math.abs(s), 0.85), y + 0.35 * fo * k, D * Math.sign(c) * Math.pow(Math.abs(c), 0.85)]; };
    const gap = o.gap, A = (u, v) => { if (!gap) return aOf(u); const g = gap(v); return TAU - g - u * (TAU - 2 * g); }, w = (p) => { const s = 0.84 * (1 - 0.8 * ksm(0.02, -0.07, p.z)) * ksm(T.sx - 0.12, T.sx + 0.012, Math.abs(p.x)) * ksm(T.sy + 0.1, T.sy + 0.01, p.y); return [[1, 1 - s], [p.x > 0 ? 4 : 3, s]]; };
    T.put('C', o.m || 'fall', T.sheet((u, v) => surf(A(u, v), v), { us: gap ? KC.ends(o.nu || 72, 0.35, 'both') : KC.lin(o.nu || 72), nv: o.nv || 20, closedU: !gap, th: o.th || 0.0045, inner: 'full', inCol: 0.35, edges: { v0: false }, uv: (u, v) => [uOf(A(u, v)) * 1.4, v * 0.4], col: (u, v, p, q) => col(p, q, 0.12 * ksm(0.7, 1, v), 1, A(u, v), v) }), w);
    return { surf, A, w, edge: (v, o2, k) => { const P = []; for (let i = 0; i <= (k || 60); i++) { const u = i / (k || 60), q = KC.at(surf, A(u, v), v); q.n.negate(); P.push({ p: q.p.addScaledVector(q.n, o2 || 0.001), n: q.n }); } return P; }, side: (s, d, o2, k) => { const P = []; for (let i = 0; i <= (k || 16); i++) { const v = i / (k || 16) * 0.995, g = gap(v) + d, q = KC.at(surf, s > 0 ? g : TAU - g, v); q.n.negate(); P.push({ p: q.p.addScaledVector(q.n, o2 || 0.001), n: q.n }); } return P; } };
  }
  // what hangs from the waist and swings (KC.cloth): f(a, v); o.gap(v) open in front, o.D the cloth's own measures. Gives the way to add to it
  function skirts(T, f, col, o) {
    const gap = o.gap, A = (u, v) => { if (!gap) return aOf(u); const g = gap(v); return TAU - g - u * (TAU - 2 * g); }, F = { parts: new Map(), D: Object.assign({ f: (u, v) => f(aOf(u), v) }, o.D) }, put = (m, g) => { if (!F.parts.has(m)) F.parts.set(m, []); F.parts.get(m).push({ g }); };
    (T.falls || (T.falls = [])).push(F); const k = o.uk || 1.5, h = o.uh || 0.8;
    put(o.m || 'fall', T.sheet((u, v) => f(A(u, v), v), { us: o.us || (gap ? KC.ends(o.nu || 84, 0.35, 'both') : KC.lin(o.nu || 84)), nv: o.nv || 26, closedU: !gap, th: 0.0045, inner: 'full', inCol: o.inCol || 0.35, edges: { v0: false }, uv: (u, v) => [uOf(A(u, v)) * k, 0.05 + v * h], col: (u, v, p, q) => col(p, q, A(u, v), v) }));
    return { put, A, at: (a, v, o2) => { const q = KC.at(f, a, v); q.n.negate(); q.p.addScaledVector(q.n, o2 || 0); return q; } };
  }
  // cloth gathered round the neck in rolls, one over another: rows [height, half its width, depth before, behind, how thick]
  function cowl(T, rows, col, o) {
    o = o || {}; rows.forEach((r, i) => T.put('C', 'fall', T.sheet((u, v) => { const a = aOf(u), q = -v * TAU, s = Math.sin(a), c = Math.cos(a), t = r[4] * (1 + 0.16 * Math.sin(a * 3 + i * 2) + 0.1 * Math.sin(a * 7 + i)), e = t * Math.cos(q) + 0.12 * t * Math.sin(q * 3 + a * 4), h = t * (o.tall || 1.25) * Math.sin(q); return [(r[1] + e) * s, r[0] + h - 0.02 * Math.max(0, c) * (o.dip === undefined ? 1 : o.dip) + 0.004 * Math.sin(a * 2 + i * 1.7), ((c > 0 ? r[2] : r[3]) + e) * c]; }, { nu: 44, nv: 12, closedU: true, uv: (u, v) => [u * 1.2, 0.1 + 0.1 * v + i * 0.2], col: (u, v, p, n) => col(p, n, 0, 0.72 + 0.36 * Math.max(0, Math.cos(v * TAU))) }), T.W.trunk));
  }
  // a long robe: its trunk close to the body down to the cord, and its skirt to the ankles in deep folds; o.w how wide its hem, o.gap how far
  // open in front (none: whole), o.k the depth of the folds. Gives { F, SK }
  function robe(T, col, o) {
    const R = [[0, 0.67, 0.07, 0.066, 0.078], [0.06, 0.65, 0.108, 0.08, 0.095], [0.13, 0.612, 0.156, 0.102, 0.11], [0.2, 0.566, 0.178, 0.126, 0.127], [0.32, 0.49, 0.18, 0.146, 0.141], [0.5, 0.37, 0.172, 0.148, 0.141], [0.72, 0.22, 0.163, 0.137, 0.131], [0.86, 0.135, 0.163, 0.135, 0.13], [0.94, 0.09, 0.155, 0.124, 0.121], [1, 0.05, 0.165, 0.13, 0.134]];
    const F = jacket(T, col, { R, k: 0.75, nu: 60, w: T.W.coat, fat: (a, v) => 0.005 * (0.5 + 0.5 * Math.sin(a * 13 + 1)) * bump(v - 0.84, 0.09), shade: o.shade, m: 'coat' });
    const hw = o.w || 0.33, L = o.L || 0.98, K = o.k || 0.034, ph = o.ph || 0, skF = (a, v) => { const s = Math.sin(a), c = Math.cos(a), k = Math.pow(v, 0.62), w0 = Math.sin(a * 8 + ph + 0.7 * Math.sin(v * 2.4 + a)), w1 = Math.sin(a * 13 + 2 + ph - v * 0.8), sh = (w) => Math.sign(w) * Math.pow(Math.abs(w), 0.8), fo = K * ksm(-0.05, 0.8, v) * k * (0.62 * sh(w0) + 0.3 * sh(w1) + 0.25 * Math.sin(a * 4 - 1)) + 0.0045 * Math.sin(a * 22) * ksm(0.12, 0.0, v) + 0.6 * foldAt('fall', uOf(a) * 2, 0.02 + v * 1.1) * ksm(0.05, 0.3, v), W = tab([[0, 0.163], [0.1, 0.186], [0.3, 0.212], [0.65, mix(0.212, hw, 0.48)], [1, hw]], v) + fo, D = tab(c >= 0 ? [[0, 0.13], [0.1, 0.146], [0.3, 0.17], [1, hw * 0.79]] : [[0, 0.134], [0.1, 0.162], [0.25, 0.186], [0.6, hw * 0.74], [1, hw * 0.94]], v) + fo; return [W * Math.sign(s) * Math.pow(Math.abs(s), 0.92), 0.075 - L * v + 0.4 * fo * v * v, D * Math.sign(c) * Math.pow(Math.abs(c), 0.92) - 0.02 * v]; };
    const SK = skirts(T, skF, (p, n, a, v) => { const w = 0.6 * Math.sin(a * 8 + ph + 0.7 * Math.sin(v * 2.4 + a)) + 0.32 * Math.sin(a * 13 + 2 + ph - v * 0.8); return (o.paint && o.paint(p, n, a, v)) || col(p, n, 0.5 * ksm(0.8, 1, v), 1 - 0.34 * ksm(0.1, -0.8, w) * ksm(0.03, 0.3, v)); }, { gap: o.gap, nu: o.nu || 120, nv: o.nv || 34, uk: 2, uh: 1.1, D: { top: 0.06, hip: 0, mid: -0.42, rx: 0.25, rz: 0.21, r: 0.105, ft: 0.03 } });
    return { F, SK, skF };
  }
  // a wide sleeve hanging from the arm, longer under it: o.end, o.w how wide its mouth, o.drop how much longer below
  function bell(T, col, o) {
    const w = o.w || 0.11, f0 = sleeveF(T, { end: o.end, k: 0.85, H: 0.62, R: [[0, 0.052, 0.063], [0.2, 0.058, 0.068], [0.45, 0.057, 0.068], [0.65, 0.057, 0.076], [0.85, 0.058, w * 0.85], [1, 0.062, w]], cz: (v) => -0.03 * v * v, off: (a, v) => 0.009 * v * v * Math.sin(a * 5 + 1 + v * 2) + 0.004 * v * Math.sin(a * 9) }), f = (u, v) => { const p = f0(u, v), b = clamp((0.02 - p[2]) / 0.13, 0, 1); p[1] -= (o.drop || 0.09) * Math.pow(v, 4) * b; p[2] -= 0.015 * Math.pow(v, 3) * b; return p; };
    T.pair('S', 'limb', T.sheet((u, v) => f(u, v * 0.5), { nu: 34, nv: 24, closedU: true, uv: (u, v) => armUV(o.end)(u, v * 0.5), col: (u, v, p, n) => col(p, n, 0, 1) }), T.W.arm); T.pair('E', 'limb', T.sheet((u, v) => f(u, 0.5 + v * 0.5), { nu: 34, nv: 26, closedU: true, th: 0.0045, inner: 'full', inCol: 0.3, edges: { v0: false }, uv: (u, v) => armUV(o.end)(u, 0.5 + v * 0.5), col: (u, v, p, n) => col(p, n, 0.15 * ksm(0.8, 1, v), 1) }), T.W.arm);
    return f;
  }
  // a braid sewn along a line: gold thread in a pattern (kind 0: a chain of lozenges, 1: a vine that waves), its edges corded
  function braid(put, T, P, w, n, c, kind) {
    const L = P.length ? T.along(P) : P, g = bandOf(L, w, 0.0026, n * 0.5, { us: [0, 0.1, 0.5, 0.9, 1], crown: 0.0006, col: (u, v, p) => { const k = 1 + 0.12 * nz2(p.x * 9, p.y * 9, p.z * 9); return [c.r * k * 1.15, c.g * k * 1.15, c.b * k * 1.15]; } }), U = g.attributes.uv; let len = 0, q = L(0).p; for (let i = 1; i <= 60; i++) { const r = L(i / 60).p; len += r.distanceTo(q); q = r; }
    const m = Math.max(1, Math.round(len / (w * 2.2))); for (let i = 0; i < U.count; i++) U.setXY(i, ((kind ? 1 : 0) + 0.02 + 0.96 * U.getX(i)) * 0.5, U.getY(i) * m); put('braid', g); return L;
  }
//@BLADE
  // ==== the swordsman ====
  // a persimmon haori, its hem and its cuffs edged with white teeth, a dark collar down both its fronts, the crest on the back and the breast;
  // under it a charcoal kimono, a sash, an indigo hakama pressed in deep pleats; splints of iron on the forearms; two swords through the sash
  MAKE.blade = (T) => {
    const { sx, sy, G: GG } = T, HAO = COL(0xa65f28), LIN = COL(0x3a2417), NAVY = COL(0x20263a), HAK = COL(0x262f4c), KIM = COL(0x25262e), WHT = COL(0xbdb39c), OBI = COL(0x5c1f1a), IRON = COL(0x55585c), hao = T.dye(HAO, { fade: 0.06, soil: 0.07 }), hak = T.dye(HAK, { fade: 0.05, soil: 0.08, s: 4 }), nav = T.dye(NAVY, { fade: 0.05, soil: 0.05, s: 2 }), kim = T.dye(KIM, { fade: 0.04, soil: 0.04, s: 6 });
    const C = (m, g) => T.put('C', m, g, T.W.coat), B = (m, g) => T.put('B', m, g), tile = (k) => (u, v) => [u * k, v * k];
    // ---- the kimono, its collar crossed left over right with the white of the shirt along it
    const M = trunkOf(MAN.map((r) => [r[0], r[1], r[2] + 0.002, r[3] + 0.003, r[4] + 0.002]));
    C('cloth', T.sheet((u, v) => M.surf(aOf(u), 0.03 + 0.95 * v), { nu: 40, nv: 20, closedU: true, tile: [0.25, 0.25], col: (u, v, p, n) => kim(p, n, 0, 0.55 + 0.45 * ksm(0.25, 0.45, Math.abs(p.x) / 0.1 + (p.y < 0.2 ? 0.3 : 0))) }));
    const cross = (pts, w, lift, col) => { const s0 = Math.sign(pts[0][1]), P = [[0.02, 0.683, -0.075, 0, -1], [0.043, 0.683, -0.05, 0.7, -0.7], [0.054, 0.68, -0.01, 1, 0.1]].map(([x, y, z, a, c]) => ({ p: V3(s0 * (x + lift * 0.6 * Math.abs(a)), y, z + lift * 0.6 * c), n: V3(s0 * a, 0.15, c).normalize() })); for (let i = 0; i <= 14; i++) { const t = i / 14, x = tab(pts, t, 1), y = tab(pts, t, 2), q = M.x(x, y, lift); P.push(q); } C('cloth', bandOf(T.along(P), w, 0.0035, 30, { us: [0, 0.12, 0.5, 0.88, 1], crown: 0.0016, tile: [0.1, 0.1], col: (u, v, p) => col(p, UPY, 0, u < 0.1 || u > 0.9 ? 0.7 : 1.15) })); };
    const wht = T.dye(WHT, { fade: 0, soil: 0.1 });
    for (const [s, l] of [[1, 0.002], [-1, 0.0062]]) { cross([[0, s * 0.046, 0.672], [0.2, s * 0.05, 0.63], [0.6, s * 0.012, 0.52], [1, -s * 0.05, 0.38]], 0.05, l, wht); cross([[0, s * 0.056, 0.668], [0.2, s * 0.064, 0.625], [0.6, s * 0.026, 0.51], [1, -s * 0.075, 0.3]], 0.05, l + 0.0024, nav); }
    // ---- the sash, wound three times; the ties of the hakama over it, their knot in front
    const waist = (y) => tab([[-0.02, 0.166, 0.128, 0.134], [0.06, 0.154, 0.124, 0.122], [0.16, 0.15, 0.121, 0.117]], y, 1), wf = (y) => tab([[-0.02, 0.128], [0.06, 0.124], [0.16, 0.121]], y, 1), wb = (y) => tab([[-0.02, 0.134], [0.06, 0.122], [0.16, 0.117]], y, 1);
    const WA = (a, y, o) => { const f = (q, w) => { const s = Math.sin(q), c = Math.cos(q); return [(waist(w) + o) * Math.sign(s) * Math.pow(Math.abs(s), 0.9), w, ((c >= 0 ? wf(w) : wb(w)) + o) * Math.sign(c) * Math.pow(Math.abs(c), 0.9)]; }; const q = KC.at(f, a, y); if (q.n.x * q.p.x + q.n.z * q.p.z < 0) q.n.negate(); return q; };
    B('cloth', T.sheet((u, v) => { const a = aOf(u), y = 0.172 - 0.105 * v, q = WA(a, y, 0.007 + 0.003 * Math.pow(Math.abs(Math.sin(v * PI * 3 + 0.18 * Math.sin(a * 2))), 0.6)); return q.p.toArray(); }, { nu: 44, nv: 18, closedU: true, th: 0.004, tile: [0.2, 0.2], col: (u, v, p, n) => { const e = Math.abs(Math.sin(v * PI * 3 + 0.18 * Math.sin(aOf(u) * 2))); _c.copy(OBI).multiplyScalar((0.55 + 0.6 * ksm(0, 0.35, e)) * (Math.abs(frac(v * 3) - 0.5) < 0.1 ? 1.5 : 1)); return arr(_c); } }));
    for (const [y0, o, sl] of [[0.078, 0.013, 0.012], [0.062, 0.0145, -0.01]]) { const P = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU; P.push(WA(a, y0 + sl * Math.cos(a), o)); } B('cloth', bandOf(T.along(P), 0.021, 0.003, 44, { us: [0, 0.15, 0.5, 0.85, 1], crown: 0.0015, tile: [0.15, 0.15], col: (u, v, p) => hak(p, UPY, 0, u < 0.12 || u > 0.88 ? 0.7 : 1.25) })); }
    { const q = WA(0, 0.07, 0.02), k = (w, h, x, y, r, z) => B('cloth', T.solid(T.slab(w, h, 0.012, 0.004), arr(HAK, 1.25), q.p.clone().add(V3(x, y, z || 0)), [0.05, 0, r], 1)); k(0.03, 0.036, 0, 0, 0, 0.004); k(0.066, 0.02, 0.034, 0.004, 0.18); k(0.066, 0.02, -0.034, 0.004, -0.18);
      for (const s of [-1, 1]) B('cloth', T.sheet((u, v) => [s * (0.012 + 0.03 * v + 0.004 * Math.sin(v * 5)) + (u - 0.5) * 0.021 * (s > 0 ? 1 : 1), 0.062 - 0.17 * v - (s > 0 ? 0.03 * v : 0), q.p.z + 0.006 + 0.016 * v + 0.003 * Math.sin(v * 7 + s)], { nu: 3, nv: 12, th: 0.002, inner: 'full', inCol: 0.8, uv: tile(1), col: (u, v, p) => hak(p, UPY, 0, 1.2 - 0.3 * Math.abs(u - 0.5)) })); }
    // ---- the hakama
    const PL = [], F0 = 0.36, FW = 0.485, HR = [[-0.875, 0.152, 0.156, 0.113, -0.004], [-0.7, 0.143, 0.148, 0.112, 0], [-0.49, 0.13, 0.138, 0.109, 0.004], [-0.3, 0.111, 0.128, 0.102, 0.002], [-0.2, 0.1, 0.122, 0.099, 0], [-0.1, 0.095, 0.118, 0.095, 0], [0.16, 0.09, 0.11, 0.09, 0]], HS = [[-0.2, 0.196, 0.136, 0.144], [-0.1, 0.186, 0.134, 0.142], [0, 0.17, 0.128, 0.134], [0.07, 0.158, 0.124, 0.125], [0.17, 0.15, 0.12, 0.117]];
    const saw = (s) => (s < 0.93 ? s / 0.93 : (1 - s) / 0.07);
    const pleat = (a, y) => { a = ((a % TAU) + TAU) % TAU; const d = 0.0045 + 0.0125 * ksm(0.1, -0.8, y); if (a > F0 && a < F0 + FW * 5) { const s = frac((a - F0) / FW), i = Math.floor((a - F0) / FW); return [i < 3 ? saw(s) : saw(1 - s), d]; } if (a > 3.62 && a < 3.62 + 2.3) return [saw(frac((a - 3.62) / 1.15)), d * 1.2]; return [0.55, d * 0.6]; };
    const hF = legF({ y0: 0.15, y1: -0.875, R: HR, seat: HS, off: (a, y) => { const [s, d] = pleat(a, y), k = ksm(0.13, -0.05, y); return (s - 0.5) * d * (0.35 + 0.65 * k) + 0.005 * Math.sin(a * 2 + y * 9) * ksm(-0.4, -0.85, y) + 0.004 * Math.sin(y * 34 + 2 * Math.sin(a)) * ksm(-0.32, -0.5, y) * ksm(-0.75, -0.6, y); } });
    { const U = []; for (let i = 0; i < 5; i++) for (const s of i < 3 ? [0.001, 0.32, 0.64, 0.93] : [0.001, 0.07, 0.36, 0.68]) U.push(0.5 + (F0 + FW * (i + s)) / TAU); U.push(0.5 + (F0 + FW * 5) / TAU); for (let i = 0; i < 2; i++) for (const s of [0.001, 0.25, 0.5, 0.75, 0.93]) U.push((3.62 + 1.15 * (i + s)) / TAU - 0.5); U.push((3.62 + 2.3) / TAU - 0.5, 0, 0.02, 0.045, 0.47, 0.5, 0.53, 0.965, 0.985, 1); U.sort((a, b) => a - b);
      const us = U.filter((u, i) => !i || u - U[i - 1] > 0.0015);
      T.pair('T', 'cloth', T.sheet(hF, { us, vs: KC.lin(26), closedU: true, th: 0.005, rim: 0.03, edges: { v0: false }, tile: [0.25, 0.25], col: (u, v, p, n) => { const [s] = pleat(PI + TAU * u, p.y), low = ksm(-0.6, -0.87, p.y); return hak(p, n, 0.5 * low * low, (0.58 + 0.62 * s) * (1 - 0.35 * ksm(0.02, 0.1, p.y)) * (p.x < 0.02 && p.y < -0.12 ? 0.6 : 1)); } }), T.W.leg); }
    // ---- the haori: its body and fronts
    const HA = trunkOf([[0, 0.672, 0.066, 0.056, 0.083], [0.08, 0.65, 0.112, 0.082, 0.1], [0.17, 0.612, 0.163, 0.108, 0.117], [0.27, 0.56, 0.186, 0.131, 0.133], [0.42, 0.47, 0.189, 0.15, 0.146], [0.62, 0.34, 0.18, 0.15, 0.143], [0.82, 0.21, 0.175, 0.148, 0.141], [1, 0.1, 0.1835, 0.154, 0.149]], (a, v) => 0.75 * foldAt('coat', uOf(a), 0.03 + 0.76 * v) * ksm(0.1, 0.25, v) * ksm(0.99, 0.8, v) + 0.003 * Math.sin(a * 6 + 1) * ksm(0.5, 0.75, v) * ksm(1, 0.85, v));
    const GAP = [[0, 0.66], [0.12, 0.52], [0.3, 0.44], [0.6, 0.4], [1, 0.42]], round = (g, u) => TAU - g - u * (TAU - 2 * g), ends = KC.ends(56, 0.35, 'both');
    const edge = (g, a, w) => { const d = Math.min(Math.abs(a - g), Math.abs(TAU - g - a)); return d < w ? 1 - d / w : 0; };
    const up = (u, v) => HA.surf(round(tab(GAP, v), u), v);
    C('coat', T.sheet(up, { us: ends, nv: 30, th: 0.0045, rim: 0.03, edges: { v1: false }, uv: (u, v) => [uOf(round(tab(GAP, v), u)), 0.03 + 0.76 * v], col: (u, v, p, n) => { const a = Math.abs(round(tab(GAP, v), u) - PI); return hao(p, n, 0, (1 - 0.3 * bump(a, 0.02) * ksm(0.06, 0.1, v)) * (1 - 0.3 * bump(Math.abs(p.x) - 0.165, 0.02) * ksm(0.3, 0.42, p.y) * ksm(0.5, 0.42, p.y))); } }));
    // (its skirts: cloth that hangs and swings)
    const len = (c) => 0.55 + 0.05 * (0.5 - 0.5 * c), skF = (a, v) => {
      const s = Math.sin(a), c = Math.cos(a), y = 0.125 - len(c) * v, k = Math.pow(v, 1.3), fo = 0.026 * ksm(0, 1, v) * Math.pow(v, 0.5) * (0.55 * Math.sin(a * 7 + 0.9 + 0.5 * Math.sin(v * 3)) + 0.35 * Math.sin(a * 12 + 2.1 - v) + 0.2 * Math.sin(a * 4 - 1)) + 0.5 * foldAt('fall', uOf(a) * 1.5, 0.1 + v * 0.7) * ksm(0.1, 0.4, v);
      const Wd = tab([[0, 0.1795], [0.15, 0.197], [0.4, 0.236], [1, 0.28]], v) + fo, D = tab(c >= 0 ? [[0, 0.1505], [0.2, 0.163], [0.6, 0.198], [1, 0.226]] : [[0, 0.1455], [0.2, 0.16], [0.5, 0.194], [1, 0.275]], v) + fo;
      return [Wd * Math.sign(s) * Math.pow(Math.abs(s), 0.9) - 0.018 * k * v, y + 0.004 * Math.sin(a * 7) * k, D * Math.sign(c) * Math.pow(Math.abs(c), 0.9) - 0.02 * k]; };
    const GP2 = (v) => 0.42 + 0.34 * Math.pow(v, 0.8), sk = (u, v) => skF(round(GP2(v), u), v), fall = { parts: new Map(), D: { f: (u, v) => skF(aOf(u), v), top: 0.12, hip: 0.085, mid: -0.13, rx: 0.2, rz: 0.17, r: 0.162 } }, FP = (m, g) => { if (!fall.parts.has(m)) fall.parts.set(m, []); fall.parts.get(m).push({ g }); };
    T.falls = [fall];
    FP('fall', T.sheet(sk, { us: KC.ends(76, 0.35, 'both'), nv: 24, th: 0.004, inner: 'full', inCol: 0.32, edges: { v0: false }, uv: (u, v) => [u * 1.5, 0.1 + v * 0.7], col: (u, v, p, n) => hao(p, n, 0.22 * ksm(0.75, 1, v), 1 - 0.3 * bump(u - 0.5, 0.006)) }));
    // (the teeth along a hem: f a surface, w how broad one is, h how high)
    const teeth = (f, n, v0, put, side, u0, u1) => { u0 = u0 || 0; u1 = u1 === undefined ? 1 : u1; for (let i = 0; i < n; i++) { const a = mix(u0, u1, i / n), b = mix(u0, u1, (i + 1) / n), g = T.sheet((s, t) => { const v = 0.992 - (0.992 - v0) * t, u = mix(a, b, 0.5 + (0.5 - s) * (1 - 0.98 * t)), q = KC.at(f, u, v); return q.p.addScaledVector(q.n, 0.0016 * side).toArray(); }, { nu: 4, nv: 4, uv: (x, y) => [x * 0.1, y * 0.25], col: (x, y, p) => wht(p, UPY, 0.25 * (1 - y), 0.95) }); put(g); } };
    teeth(sk, 26, 0.885, (g) => FP('cloth', g), 1);
    // (the collar down both edges, and standing round the neck)
    const lap = (f, g, w0, w1, n) => [-1, 1].forEach((s) => { const put = f === sk ? (q) => FP('cloth', q) : (q) => C('cloth', q); put(T.sheet((x, v) => { const e = s > 0 ? 1 - x : x, w = mix(w0, w1, v), a = g(v) - 0.03 + e * w, A = s > 0 ? a : TAU - a, S = f === sk ? skF : HA.surf, q = KC.at(S, A, v); q.n.negate(); return q.p.addScaledVector(q.n, f === sk ? 0.0052 : 0.0028).toArray(); }, { us: [0, 0.05, 0.1, 0.5, 0.9, 0.95, 1], nv: n, th: 0.004, rim: 0.006, edges: { v0: false, v1: f === sk }, tile: [0.2, 0.2], col: (x, v, p) => nav(p, UPY, f === sk ? 0.2 * v * v : 0, x < 0.03 || x > 0.97 ? 0.6 : Math.abs(Math.abs(x - 0.5) - 0.4) < 0.02 ? 0.8 : 1.2) })); });
    lap(up, (v) => tab(GAP, v), 0.36, 0.24, 26); lap(sk, GP2, 0.24, 0.2, 24);
    C('cloth', T.sheet((u, v) => { const a = round(0.62, u), bk = 0.5 - 0.5 * Math.cos(a), q = v < 0.5 ? v * 2 : 2 - v * 2, r = 0.004 + (v < 0.5 ? 0 : 0.011 * Math.sin((v - 0.5) * PI)); return [(0.057 + r + 0.009 * (v > 0.5 ? (v - 0.5) * 2 : 0)) * Math.sin(a), 0.652 + 0.012 * bk + (0.016 + 0.018 * bk) * Math.sin(q * PI / 2) - (v > 0.75 ? 0.05 * (v - 0.75) : 0), (Math.cos(a) > 0 ? 0.05 : 0.08) * Math.cos(a) + (r + 0.014 * (v > 0.5 ? (v - 0.5) * 2 : 0)) * Math.cos(a)]; }, { nu: 34, nv: 10, th: 0.003, inner: 'full', tile: [0.2, 0.2], col: (u, v, p) => nav(p, UPY, 0, 1.1) }));
    // (the crest: a ring and two bars, on the back, on both breasts)
    const kamon = (q, k) => { const r = T.lay(q.n), p = q.p.clone().addScaledVector(q.n, 0.002); C('cloth', T.solid(GG.ring(0.13, 26, 4), arr(WHT, 1.1), p, r, [0.024 * k, 0.024 * k, 0.006])); for (const s of [-1, 1]) C('cloth', T.solid(GG.box, arr(WHT, 1.1), V3(0, s * 0.0065 * k, 0).applyQuaternion(r).add(p), r, [0.034 * k, 0.0055 * k, 0.0022])); };
    kamon(HA.y(PI, 0.545, 0.001), 1.5); kamon(HA.x(0.143, 0.5, 0.002), 0.66); kamon(HA.x(-0.143, 0.5, 0.002), 0.66);
    // (the cord that holds it, knotted, two tassels)
    { const l = HA.y(-0.52, 0.4, 0.008).p, r = HA.y(0.52, 0.4, 0.008).p, k = V3(0, 0.378, Math.max(l.z, r.z) + 0.012); C('cloth', T.tube([l, l.clone().lerp(k, 0.55).add(V3(0, -0.012, 0.004)), k], 0.0036, COL(0xc8bb9a), 10, 6)); C('cloth', T.tube([r, r.clone().lerp(k, 0.55).add(V3(0, -0.012, 0.004)), k], 0.0036, COL(0xc8bb9a), 10, 6)); C('cloth', T.solid(GG.ball, COL(0xc8bb9a), k, null, [0.0095, 0.008, 0.0075]));
      for (const s of [-1, 1]) { C('cloth', T.tube([k, k.clone().add(V3(s * 0.007, -0.02, 0.003)), k.clone().add(V3(s * 0.008, -0.04, 0))], 0.0028, COL(0xc8bb9a), 6, 5)); C('cloth', T.solid(new THREE.ConeGeometry(1, 1, 8, 1), COL(0xb8ab8a), k.clone().add(V3(s * 0.008, -0.057, 0)), null, [0.0085, 0.038, 0.0085])); } }
    // ---- its sleeves: wide, cut off below the elbow, longer behind
    { const s0 = sleeveF(T, { end: 0.415, k: 0.8, H: 0.6, R: [[0, 0.048, 0.078], [0.2, 0.054, 0.079], [0.45, 0.058, 0.09], [0.75, 0.06, 0.108], [1, 0.062, 0.122]], cz: (v) => -0.012 * v, off: (a, v) => 0.007 * v * Math.sin(a * 4 + 1.2 + v) + 0.004 * v * Math.sin(a * 7 + 0.4) }), sl = (u, v) => { const p = s0(u, v), b = clamp((0.03 - p[2]) / 0.15, 0, 1); p[1] -= 0.085 * v * v * v * b; p[2] -= 0.02 * v * v * b; return p; };
      T.pair('S', 'limb', T.sheet(sl, { nu: 34, nv: 26, closedU: true, th: 0.004, inner: 'full', inCol: 0.3, edges: { v0: false }, uv: armUV(0.415), col: (u, v, p, n) => hao(p, n, 0.1 * ksm(0.8, 1, v), 1 - 0.3 * ksm(0.12, 0.02, v)) }), T.W.arm);
      teeth(sl, 12, 0.875, (g) => T.pair('S', 'cloth', g, T.W.arm), 1); }
    // ---- the forearms: a close sleeve of dark cloth, splints of iron on it, laced at the wrist; a plate on the back of the hand
    { const f = sleeveF(T, { end: 0.592, k: 0.4, H: 0.6, R: [[0, 0.05, 0.05], [0.5, 0.046, 0.047], [0.62, 0.046, 0.048], [0.8, 0.041, 0.044], [1, 0.0345, 0.0385]] }), g = (u, v) => f(u, 0.42 + 0.58 * v);
      T.pair('E', 'limb', T.sheet(g, { nu: 24, nv: 20, closedU: true, th: 0.003, edges: { v0: false }, uv: (u, v) => armUV(0.592)(u, 0.42 + 0.58 * v), col: (u, v, p, n) => nav(p, n, 0, 1.1) }), T.W.arm);
      const plate = (a0, w) => T.pair('E', 'iron', T.sheet((x, y) => { const a = a0 + (0.5 - x) * w / 0.045, v = 0.66 + 0.29 * y, u = frac((a - PI) / TAU), q = KC.at(f, u, v), e = 1 - Math.pow(2 * x - 1, 4); q.n.set(Math.cos(a), 0, Math.sin(a)); return q.p.addScaledVector(q.n, 0.002 + 0.003 * e).toArray(); }, { us: [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1], nv: 8, th: 0.003, tile: [0.2, 0.2], col: (x, y, p) => T.met(IRON)(p, x < 0.08 || x > 0.92 || y < 0.05 || y > 0.95 ? 0.8 : 0) }));
      for (const a of [-1.15, -0.58, 0, 0.58, 1.15]) plate(a + 0.55, 0.017);
      for (const v of [0.7, 0.92]) { const P = []; for (let i = 0; i <= 20; i++) { const u = i / 20, q = KC.at(f, u, v), a = PI + TAU * u; P.push({ p: q.p.addScaledVector(V3(Math.cos(a), 0, Math.sin(a)), 0.0045), n: V3(Math.cos(a), 0, Math.sin(a)) }); } T.strap((m, q) => T.pair('E', m, q), P, 0.013, 24, { c: COL(0x6a2a1c), plain: true, th: 0.0026 }); }
      T.pair('N', 'iron', T.solid(T.slab(0.058, 0.058, 0.009, 0.004), arr(IRON), V3(sx, sy - 0.636, 0.031), [-0.08, 0, 0], 1)); }
    // ---- the feet: split-toed socks, straw sandals tied over them
    { const S = G.GFX.S, tabi = T.dye(COL(0x23262f), { soil: 0.25 }), STR = COL(0x9a8450), fn = (x, y, z) => { let d = S.cone(x, y, z, 0, -0.2, -0.012, 0, -0.385, -0.016, 0.052, 0.037); d = S.smin(d, S.ell(x, y, z, 0, -0.42, -0.026, 0.035, 0.034, 0.04), 0.02); d = S.smin(d, S.ell(x, y, z, 0.002, -0.402, 0.036, 0.036, 0.036, 0.07), 0.03); d = S.smin(d, S.ell(x, y, z, 0.008, -0.42, 0.098, 0.031, 0.022, 0.04), 0.02); d = S.smin(d, S.ell(x, y, z, -0.024, -0.42, 0.104, 0.0135, 0.02, 0.038), 0.006); return Math.max(d, -0.439 - y, y + 0.27); };
      const off = (g) => g.applyMatrix4(new THREE.Matrix4().makeTranslation(0.1, -0.49, 0)), K = (m, g) => T.pair('K', m, off(g));
      K('cloth', T.carve(fn, [-0.07, -0.445, -0.09], [0.07, -0.26, 0.16], 0.0135, (p, n) => tabi(p, n, 0.4 * ksm(-0.4, -0.44, p.y), 1), 5));
      const sole = (x, z) => { const t = clamp((z + 0.05) / 0.18, 0, 1), w = 0.034 + 0.012 * Math.sin(t * PI * 0.7); return Math.hypot(x - 0.002, Math.max(0, z - 0.104, -0.03 - z)) - w; };
      K('cloth', T.carve((x, y, z) => { const w = 0.0015 * Math.sin(z * 520); return Math.max(sole(x, z) + w, Math.abs(y + 0.448) - 0.0095 + w * 0.7); }, [-0.06, -0.462, -0.08], [0.06, -0.434, 0.165], 0.013, (p) => arr(STR, 0.75 + 0.35 * Math.abs(Math.sin(p.z * 260)) + 0.15 * nz(p.x * 30, p.y, p.z * 30)), 6));
      const on = (x, z) => { let y = -0.33; for (let i = 0; i < 30; i++) { const d = fn(x, y, z); if (d < 0.0005) break; y -= d * 0.8; } return V3(x, y + 0.003, z); };
      for (const s of [-1, 1]) K('cloth', T.tube([V3(s * 0.041, -0.445, 0.05), on(s * 0.03, 0.05), on(s * 0.014, 0.066), on(-0.0125, 0.092), V3(-0.0125, -0.44, 0.112)], 0.0042, STR, 16, 6));
      for (const y of [-0.372, -0.36]) K('cloth', T.solid(GG.ring(0.09, 20, 5), STR, V3(0, y, -0.014), [PI / 2 - 0.15, 0, 0], [0.041, 0.044, 0.045])); for (const s of [-1, 1]) K('cloth', T.tube([V3(s * 0.036, -0.445, -0.02), V3(s * 0.041, -0.41, -0.022), V3(s * 0.04, -0.37, -0.016)], 0.004, STR, 8, 5)); }
    // ---- the swords through the sash at the left hip, their edges up: the long one, and the short one before it
    const sword = (P0, dir, L, hl, k) => {
      const d = dir.clone().normalize(), bow = 0.035 * k, X = V3().crossVectors(UPY, d).normalize(), Y = V3().crossVectors(d, X), at = (t, up) => P0.clone().addScaledVector(d, t).addScaledVector(Y, bow * Math.pow(Math.max(0, t) / 0.7, 2) + (up || 0)), LAC = COL(0x17120f), rot = (t) => { const z = at(t + 0.01).sub(at(t - 0.01)).normalize(); return T.lay(z, 0, Y); };
      B('lacq', T.sheet((u, v) => { const t = 0.012 + L * v, a = u * TAU, e = v > 0.985 ? 0.75 : 1; return at(t).addScaledVector(X, 0.0125 * k * e * Math.cos(a)).addScaledVector(Y, 0.0195 * k * e * Math.sin(a)).toArray(); }, { nu: 14, nv: 26, closedU: true, tile: [0.2, 0.2], col: (u, v, p) => (v > 0.94 || v < 0.03 ? arr(COL(0x6a5228), 1) : arr(LAC, 1 + 0.4 * nz2(p.x * 5, p.y * 5, p.z * 5))) }));
      const z = (t, g, m, c, s, up) => B(m, T.solid(g, c, at(t, up), rot(t), s)), disc = (t, rx, ry, h, m, c) => { const q = rot(t).multiply(new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), PI / 2)); B(m, T.solid(GG.cyl, c, at(t), q, [rx, h, ry])); };
      disc(0.012, 0.0145 * k, 0.0215 * k, 0.012, 'iron', BRASS); disc(0, 0.037 * k, 0.0405 * k, 0.0065, 'iron', COL(0x3c3a38)); for (const s of [-1, 1]) disc(s * 0.0048, 0.0165 * k, 0.0225 * k, 0.003, 'iron', BRASS); disc(-0.012, 0.0145 * k, 0.019 * k, 0.018, 'iron', BRASS);
      // (the hilt: ray skin, bound crosswise in dark cord)
      disc(-0.02 - hl / 2, 0.0122 * k, 0.0165 * k, hl, 'cloth', COL(0xb8b09a)); disc(-0.022 - hl, 0.0138 * k, 0.0185 * k, 0.014, 'iron', COL(0x4a443a));
      const n = Math.round(hl / 0.027); for (let i = 0; i < n; i++) for (const s of [-1, 1]) for (const r of [-1, 1]) { const t = -0.03 - (i + 0.5) * (hl - 0.015) / n, q = rot(t).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), PI / 2)).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), r * 0.62)); B('cloth', T.solid(GG.box, COL(0x1d2236), at(t).addScaledVector(X, s * 0.0125 * k), q, [0.034 * k, 0.0085, 0.0036])); }
      for (let i = 0; i <= n; i++) for (const s of [-1, 1]) z(-0.03 - i * (hl - 0.015) / n, GG.box, 'cloth', COL(0x1d2236), [0.021 * k, 0.004, 0.011], s * 0.0163 * k);
      return { at, X, Y, d };
    };
    { const a = sword(V3(-0.158, 0.118, 0.13), V3(-0.2, -0.36, -0.91), 0.73, 0.25, 1); sword(V3(-0.118, 0.142, 0.155), V3(-0.3, -0.24, -0.92), 0.4, 0.15, 0.88);
      const p = a.at(0.1).addScaledVector(a.X, -0.014), q = (x, y, z) => p.clone().add(V3(x, y, z)); B('cloth', T.tube([q(0, 0.016, 0), q(-0.012, 0, 0.004), q(-0.016, -0.06, 0.008), q(-0.012, -0.13, 0.004), q(-0.016, -0.2, 0.01)], 0.0045, COL(0x7a2a1c), 22, 6)); B('cloth', T.tube([q(0, 0.016, -0.01), q(-0.013, -0.01, -0.012), q(-0.02, -0.07, -0.02), q(-0.012, -0.12, -0.014), q(-0.018, -0.17, -0.02)], 0.0045, COL(0x7a2a1c), 22, 6)); for (const [x, y, z] of [[-0.016, -0.215, 0.01], [-0.018, -0.185, -0.02]]) B('cloth', T.solid(new THREE.ConeGeometry(1, 1, 8), COL(0x8a3020), q(x, y, z), null, [0.009, 0.04, 0.009])); }
  };
  enlist('blade');
//@SOLDIER
  // ==== the soldier ====
  // a field jacket of green cloth with a turned-down collar, breast pockets; webbing over it - braces, a row of magazine pouches, a belt with a
  // holster, a canteen and a dressing pouch; on the back a rucksack with a blanket rolled on it; trousers tucked into laced boots with canvas
  // wound round them, guards of hard leather on the knees
  MAKE.soldier = (T) => {
    const { sx, sy, G: GG } = T, JK = COL(0x505a38), TR = COL(0x494e35), WEB = COL(0x82744e), SACK = COL(0x5e5a3c), HID = COL(0x5c3b22), jk = T.dye(JK, { s: 1 }), tr = T.dye(TR, { s: 5 }), C = (m, g) => T.put('C', m, g), Cw = (m, g) => T.put('C', m, g, T.W.trunk), B = (m, g) => T.put('B', m, g);
    const F = jacket(T, jk, { dip: 0.16 }); collar(T, F, jk, { g: 0.05, w: 0.048, pt: 0.03 });
    // (the shirt under it at the throat)
    { const M = trunkOf(MAN), sh = T.dye(COL(0x4a4433), { s: 4 }); Cw('cloth', T.sheet((u, v) => M.surf(aOf(u), 0.26 * v), { nu: 36, nv: 10, closedU: true, tile: [0.25, 0.25], col: (u, v, p, n) => sh(p, n, 0, v < 0.06 ? 0.7 : 1) })); const P = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * TAU, s = Math.sin(a), c = Math.cos(a); P.push({ p: V3(0.0545 * s, 0.678 + 0.006 * (0.5 - 0.5 * c) - 0.012 * Math.max(0, c), (c > 0 ? 0.043 : 0.0745) * c), n: V3(s, 0.35, c).normalize() }); } Cw('cloth', bandOf(T.along(P), 0.024, 0.003, 44, { us: [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1], crown: 0.0025, tile: [0.1, 0.1], col: (u, v, p) => sh(p, UPY, 0, (u < 0.08 || u > 0.92 ? 0.7 : 1.12) * (0.88 + 0.12 * Math.sin(v * 420))) })); }
    // (its yoke before and behind, the seams down its sides)
    { const TH = COL(0x8c9460), y = (l) => lie(F, l, 5); for (const s of [-1, 1]) { seam(T, Cw, y([[s * 0.022, 0.552, 0.001], [s * 0.09, 0.556, 0.001], [s * 0.158, 0.566, 0.001]]), jk, TH, 24); seam(T, Cw, y([[s * 0.142, 0.43, 0.001, true], [s * 0.138, 0.3, 0.001, true], [s * 0.128, 0.12, 0.001, true]]), jk, TH, 30); seam(T, Cw, y([[s * 0.138, 0.41, 0.001], [s * 0.13, 0.3, 0.001], [s * 0.12, 0.12, 0.001]]), jk, TH, 30); } seam(T, Cw, y([[-0.16, 0.55, 0.001, true], [-0.06, 0.535, 0.001, true], [0.06, 0.535, 0.001, true], [0.16, 0.55, 0.001, true]]), jk, TH, 40); }
    // the front of it: a strip with its buttons, a pocket on each breast, loops on the shoulders
    { const P = []; for (let i = 0; i <= 20; i++) P.push(F.x(0.004, mix(0.572, -0.105, i / 20), 0.001)); Cw('cloth', bandOf(T.along(P), 0.034, 0.0026, 40, { us: [0, 0.08, 0.5, 0.92, 1], tile: [0.2, 0.2], col: (u, v, p) => jk(p, UPY, 0.05, u < 0.06 || u > 0.94 ? 0.75 : 1.05) })); for (const y of [0.548, 0.465, 0.382]) { const q = F.x(0.004, y, 0.0045); T.stud(C, q.p, q.n, 0.0065, COL(0x3a3222), 'cloth'); } }
    for (const s of [-1, 1]) { pouch(C, T, F.x(s * 0.092, 0.455, 0), 0.082, 0.088, 0.013, JK, { btn: COL(0x3a3222), fh: 0.034 }); const lp = (x, y) => F.on(s * (PI / 2 - 0.04 + (x - 0.5) * 0.44 * (y < 0.12 ? 0.55 + 3.75 * y : 1)), mix(0.042, 0.128, y), 0.0025).p.toArray(); Cw('cloth', T.sheet(s > 0 ? lp : (x, y) => lp(1 - x, y), { nu: 8, nv: 8, th: 0.003, tile: [0.2, 0.2], col: (x, y, p, n) => jk(p, n, 0, Math.min(x, 1 - x, y) < 0.06 ? 0.65 : 1.12) })); const q = KC.at(lp, 0.5, 0.1); if (q.n.y < 0) q.n.negate(); T.stud(C, q.p.addScaledVector(q.n, 0.003), q.n, 0.006, COL(0x3a3222), 'cloth'); }
    // the sleeves, a patch on each elbow, buttoned cuffs, the badge on the left one
    { const f = sleeveF(T, { end: 0.588, k: 0.9, R: [[0, 0.05, 0.076], [0.12, 0.057, 0.073], [0.25, 0.057, 0.064], [0.4, 0.054, 0.058], [0.6, 0.052, 0.056], [0.85, 0.046, 0.05], [0.95, 0.044, 0.048], [1, 0.039, 0.043]] });
      T.pair('S', 'limb', T.sheet((u, v) => f(u, v * 0.53), { nu: 32, nv: 26, closedU: true, uv: (u, v) => armUV(0.588)(u, v * 0.53), col: (u, v, p, n) => jk(p, n, 0.03, 1 - 0.3 * ksm(0.14, 0.02, v)) }), T.W.arm);
      T.pair('E', 'limb', T.sheet((u, v) => f(u, 0.53 + v * 0.47), { nu: 32, nv: 26, closedU: true, th: 0.003, edges: { v0: false }, uv: (u, v) => armUV(0.588)(u, 0.53 + v * 0.47), col: (u, v, p, n) => jk(p, n, 0.05 + 0.2 * ksm(0.7, 1, v), 1) }), T.W.arm);
      T.pair('E', 'cloth', bandOf(T.along(ringOf(f, 0.93, 0.001)), 0.044, 0.0032, 30, { us: [0, 0.08, 0.5, 0.92, 1], tile: [0.2, 0.2], col: (u, v, p) => jk(p, UPY, 0.15, u < 0.06 || u > 0.94 ? 0.75 : 1.08) })); { const q = KC.at(f, 0.6, 0.93); T.stud((m, g) => T.pair('E', m, g), q.p.addScaledVector(q.n, 0.005), q.n, 0.006, COL(0x3a3222), 'cloth'); }
      T.pair('E', 'cloth', T.sheet((x, y) => { const q = KC.at(f, 0.36 + 0.24 * (1 - x) , 0.5 + 0.15 * y), e = Math.min(x, 1 - x, y, 1 - y); return q.p.addScaledVector(q.n, 0.0005 + 0.003 * ksm(0, 0.12, e)).toArray(); }, { nu: 10, nv: 10, tile: [0.2, 0.2], col: (x, y, p, n) => jk(p, n, 0.3, Math.min(x, 1 - x, y, 1 - y) < 0.06 ? 0.6 : 0.85) }), T.W.arm);
      const q = KC.at(f, 0.5, 0.33), r = T.lay(V3(1, 0, 0)), at = (x, y, z) => V3(x, y, z).applyQuaternion(r).add(q.p); const L = (m, g) => T.put('Sl', m, mirrored(g)); L('cloth', T.solid(T.slab(0.056, 0.064, 0.007, 0.002), COL(0x2c3322), at(0, 0, 0.003), r, 1)); for (let i = 0; i < 2; i++) for (const s of [-1, 1]) L('cloth', T.solid(GG.box, COL(0xc2a452), at(s * 0.0095, 0.008 - i * 0.016, 0.0078), r.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), -s * 0.6)), [0.024, 0.0075, 0.0022])); }
    // ---- the webbing: braces from the belt in front over the shoulders, crossed behind; two bands round the ribs that carry the pouches
    const web = (P, w, n, o) => T.strap(Cw, P, w, n, Object.assign({ c: WEB, web: 1, th: 0.003, thr: COL(0xa49a74) }, o || {}));
    for (const s of [-1, 1]) { const y = [0.1, 0.2, 0.3, 0.4, 0.5, 0.58, 0.625, 0.648], x = [0.1, 0.096, 0.09, 0.088, 0.09, 0.096, 0.1, 0.1], P = y.map((h, i) => F.x(s * x[i], h, 0.0135 - 0.007 * ksm(0.4, 0.3, 0.6 - h) )); const by = [0.64, 0.6, 0.52, 0.42, 0.32, 0.22, 0.1], bx = [0.098, 0.09, 0.066, 0.03, -0.01, -0.05, -0.085]; by.forEach((h, i) => P.push(F.x(s * bx[i], h, 0.006 + (s > 0 ? 0.003 : 0), true))); web(P, 0.042, 80); const q = F.x(s * 0.089, 0.545, 0.018); T.buckle(C, q.p, q.n, 0.05, 0.03, 0, COL(0x6a6a5e)); }
    for (const y of [0.325, 0.222]) web(girth(F, y, 0.008), 0.03, 60, { plain: true });
    for (const x of [-0.111, -0.037, 0.037, 0.111]) { const q = F.x(x, 0.272, 0.011); q.n.y = 0; q.n.normalize(); pouch(C, T, q, 0.066, 0.118, 0.034, WEB, { up: 1, strap: COL(0x6a5c3a), sm: 'cloth', fh: 0.044 }); }
    // ---- the belt and what hangs on it
    const bw = (m, g) => T.put('B', m, g); T.strap(bw, girth(F, 0.09, 0.006), 0.05, 60, { c: HID }); { const q = F.y(0, 0.09, 0.013); T.buckle(B, q.p, q.n, 0.052, 0.056, 0, COL(0x9a8248)); }
    { const q = F.y(1.45, 0.03, 0.012), n = V3(q.n.x, 0, q.n.z).normalize(), r = T.lay(n, 0.06), at = (x, y, z) => V3(x, y, z).applyQuaternion(r).add(q.p); // the holster, its flap buckled over the grip
      B('hide', T.solid(T.slab(0.075, 0.12, 0.036, 0.006), COL(0x4e321e), at(0, -0.015, 0.016), r, 1)); B('hide', T.solid(T.slab(0.045, 0.1, 0.03, 0.005), COL(0x4a2f1c), at(0.006, -0.105, 0.014), r, 1)); B('hide', T.solid(T.slab(0.082, 0.062, 0.044, 0.006), COL(0x62422a), at(0, 0.03, 0.017), r, 1)); B('hide', T.solid(T.slab(0.016, 0.05, 0.005, 0.001), COL(0x3a2416), at(0, -0.004, 0.044), r, 1)); T.stud(B, at(0, -0.016, 0.046), n, 0.006); }
    { const q = F.y(-1.35, 0.055, 0.01); pouch(B, T, q, 0.09, 0.085, 0.042, COL(0x6c6646), { up: 1, fh: 0.04, btn: COL(0x3a3222) }); const n = V3(q.n.x, 0, q.n.z).normalize(), r = T.lay(n), at = (x, y, z) => V3(x, y, z).applyQuaternion(r).add(q.p); for (const k of [[0.026, 0.008], [0.008, 0.026]]) B('cloth', T.solid(GG.box, COL(0xb0482e), at(0, -0.018, 0.0475), r, [k[0], k[1], 0.002])); }
    { const q = F.y(-2.35, 0.01, 0.03), n = V3(q.n.x, 0, q.n.z).normalize(), r = T.lay(n), at = (x, y, z) => V3(x, y, z).applyQuaternion(r).add(q.p); B('cloth', T.solid(new THREE.CapsuleGeometry(0.05, 0.06, 5, 14), COL(0x5a5c3e), at(0, 0, 0.012), r, [1, 1, 0.55])); B('iron', T.solid(GG.cyl, COL(0x5a5c58), at(0, 0.092, 0.012), r, [0.014, 0.024, 0.014])); for (const s of [-1, 1]) B('cloth', T.solid(GG.box, WEB, at(s * 0.026, 0.005, 0.0405), r, [0.014, 0.12, 0.004])); }
    // ---- the rucksack, the blanket rolled on top of it
    { const z = -0.142, sack = (m, w, h, d, f, c, x, y, zz, rx, ry) => C(m, T.solid(T.slab(w, h, d, f, Math.min(w, h, d) * 0.3), c, V3(x, y, zz), [rx || 0, PI + (ry || 0), 0], 1)), sc = COL(0x5f5c3e), sd = COL(0x545138);
      sack('cloth', 0.262, 0.31, 0.115, 0.022, sc, 0, 0.345, z - 0.052); sack('cloth', 0.272, 0.12, 0.13, 0.014, arr(sc, 1.15), 0, 0.455, z - 0.056, -0.1); sack('cloth', 0.17, 0.125, 0.045, 0.014, sd, 0, 0.275, z - 0.13); sack('cloth', 0.176, 0.05, 0.052, 0.008, arr(sd, 1.2), 0, 0.325, z - 0.13); for (const s of [-1, 1]) { sack('cloth', 0.085, 0.16, 0.05, 0.012, sd, s * 0.146, 0.3, z - 0.05, 0, -s * PI / 2); sack('cloth', 0.09, 0.05, 0.056, 0.006, arr(sd, 1.2), s * 0.147, 0.368, z - 0.05, 0, -s * PI / 2); }
      for (const s of [-1, 1]) { const P = [[0.518, 0.062], [0.5, 0.118], [0.46, 0.136], [0.4, 0.137], [0.33, 0.157], [0.26, 0.163], [0.215, 0.15]].map(([y, d]) => ({ p: V3(s * 0.062, y, z - d + 0.004), n: V3(0, y > 0.5 ? 1 : 0.1, -1).normalize() })); T.strap(C, P, 0.02, 26, { c: HID }); T.buckle(C, V3(s * 0.062, 0.395, z - 0.142), V3(0, 0, -1), 0.026, 0.026, 0, BRASS); }
      const BL = COL(0x7c7458), R = 0.056, bl = (u, v) => { const a = -u * TAU, x = (v - 0.5) * 0.36, q = R + 0.0035 * Math.sin(a * 5 + x * 30) * 0.6 + 0.003 * nz2(a * 0.4, x * 2, 1) - 0.009 * (bump(x - 0.062, 0.014) + bump(x + 0.062, 0.014)); return [x, 0.565 + q * Math.cos(a), z - 0.052 + q * Math.sin(a)]; }, blc = T.dye(BL, { s: 9, soil: 0.2 });
      C('cloth', T.sheet((u, v) => bl(1 - u, v), { nu: 24, nv: 26, closedU: true, tile: [0.2, 0.2], col: (u, v, p, n) => blc(p, n, 0.05, 1) }));
      for (const s of [-1, 1]) { C('cloth', T.sheet((u, v) => { const a = u * TAU * s, r = R * (1 - v) * 0.995; return [s * (0.18 + 0.004 * Math.sin((v * 5 + u) * TAU) * (v < 0.98 ? 1 : 0)), 0.565 + r * Math.cos(a), z - 0.052 + r * Math.sin(a)]; }, { nu: 22, nv: 18, closedU: true, tile: [0.2, 0.2], col: (u, v, p) => blc(p, UPY, 0.1, 0.45 + 0.6 * Math.pow(Math.abs(Math.sin((v * 5 + u) * PI)), 0.5)) }));
        const P = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * TAU; P.push({ p: V3(s * 0.062, 0.565 + 0.05 * Math.cos(a), z - 0.052 + 0.05 * Math.sin(a)), n: V3(0, Math.cos(a), Math.sin(a)) }); } T.strap(C, P, 0.018, 26, { c: HID, plain: true }); } }
    // ---- the trousers, a pocket on each thigh, the knee guards, the boots
    trousers(T, tr); const Tt = (m, g) => T.pair('T', m, g); { const q = T.legAt(0.5, -0.31, 0.001); pouch(Tt, T, q, 0.105, 0.115, 0.024, TR, { btn: COL(0x3a3222), fh: 0.04 }); }
    kneeGuard(T, COL(0x4c3220), WEB);
    boots(T, { top: -0.205, c: COL(0x5a3a22), wrap: COL(0x7a7050), cap: 0 });
  };
  enlist('soldier');
//@ASSAULT
  // ==== the assault ====
  // a charcoal shirt, its sleeves rolled up over bare arms, an oxblood vest of canvas edged with leather, open at the throat; shotgun shells in a
  // bandolier across it; a broad belt with a hatchet behind and a pouch of shells; a holster strapped to the thigh; heavy buckled boots with guards
  // of leather on the shins
  MAKE.assault = (T) => {
    const { sx, sy, G: GG } = T, RED = COL(0x68231c), CHA = COL(0x34343a), TRO = COL(0x433c34), HID = COL(0x5a3822), HD = COL(0x3c2618), SKN = COL((MEN.WHO.assault || {}).skin || 0x6a4632), red = T.dye(RED, { s: 3, fade: 0.1, soil: 0.14 }), cha = T.dye(CHA, { s: 2, fade: 0.07 }), tro = T.dye(TRO, { s: 8 }), Cw = (m, g) => T.put('C', m, g, T.W.trunk), C = (m, g) => T.put('C', m, g), B = (m, g) => T.put('B', m, g), L = T.lea(HID);
    // the shirt, a round neck; the vest over it
    const M = trunkOf(MAN.map((r) => [r[0], r[1], r[2] + 0.003, r[3] + 0.003, r[4] + 0.003]), (a, v) => 0.5 * foldAt('coat', uOf(a), 0.02 + 0.95 * v) * ksm(0.1, 0.3, v));
    Cw('coat', T.sheet((u, v) => M.surf(aOf(u), v), { nu: 44, nv: 30, closedU: true, th: 0.003, edges: { v1: false }, uv: (u, v) => [u, 0.02 + 0.95 * v], col: (u, v, p, n) => cha(p, n, 0, 1) }));
    // (a neckerchief wound at the throat, its knot and one end in front)
    { const nk = T.dye(COL(0x54271f), { s: 8, soil: 0.2 }); cowl(T, [[0.662, 0.07, 0.058, 0.082, 0.02], [0.687, 0.058, 0.046, 0.074, 0.0165]], nk, { dip: 1.4 }); Cw('cloth', T.sheet((x, y) => { const w = 0.05 * Math.pow(Math.sin(Math.min(1, 0.35 + y * 0.65) * PI), 0.8) + 0.004, X = (0.5 - x) * 2 * w + 0.008; return [X, 0.65 - 0.115 * y, tab([[0.52, 0.146], [0.6, 0.118], [0.66, 0.1]], 0.65 - 0.115 * y, 1) + 0.008 - 0.012 * Math.pow(2 * x - 1, 2) + 0.004 * Math.sin(x * 14 + y * 3)]; }, { nu: 12, nv: 10, th: 0.003, inner: 'full', tile: [0.2, 0.2], col: (x, y, p, n) => nk(p, n, 0, 0.8 + 0.25 * Math.sin(x * 14 + y * 3 + 1)) })); C('cloth', T.solid(GG.ball, arr(COL(0x54271f), 1.2), V3(0.008, 0.652, 0.112), [0.2, 0, 0.4], [0.02, 0.015, 0.014])); }
    const VR = [[0, 0.648, 0.118, 0.086, 0.1], [0.08, 0.622, 0.146, 0.102, 0.111], [0.18, 0.57, 0.168, 0.127, 0.129], [0.32, 0.49, 0.181, 0.15, 0.146], [0.48, 0.39, 0.174, 0.151, 0.145], [0.66, 0.27, 0.16, 0.137, 0.132], [0.84, 0.15, 0.154, 0.127, 0.123], [1, 0.045, 0.165, 0.132, 0.134]];
    const V = trunkOf(VR, (a, v) => 0.45 * foldAt('coat', uOf(a), 0.05 + 0.8 * v) * ksm(0.1, 0.3, v)), op = (v) => 0.05 + 0.62 * Math.pow(clamp(1 - v / 0.42, 0, 1), 1.2), yv = (v) => tab(VR, v, 1);
    // (cut away round the arm: the edge of the hole follows the shoulder)
    const inHole = (a, v) => { const s = Math.abs(Math.sin(a)), y = yv(v), z = Math.cos(a) * 0.14; return s > 0.4 && Math.hypot((y - 0.545) / 0.098, z / 0.078) < 1; };
    const vs = KC.lin(40), us = KC.ends(64, 0.3, 'both'), AV1 = (u, v) => { const g = op(v); return TAU - g - u * (TAU - 2 * g); };
    Cw('coat', T.sheet((u, v) => V.surf(AV1(u, v), v), { us, vs, th: 0.005, rim: 0.02, hole: (u, v) => inHole(AV1(u, v), v), uv: (u, v) => [uOf(AV1(u, v)), 0.05 + 0.8 * v], col: (u, v, p, n) => { const a = AV1(u, v), b = Math.abs(Math.sin(a / 2)); return red(p, n, 0.18 * ksm(0.2, 0.05, p.y), (1 - 0.4 * bump(b - 1, 0.0006)) * (1 - 0.3 * bump(Math.abs(Math.abs(Math.sin(a)) - 0.93), 0.03) * ksm(0.44, 0.38, p.y))); } }));
    const edge = (P, w, n) => T.strap(Cw, P, w, n, { c: HID, th: 0.0042, lift: -0.001 });
    for (const s of [-1, 1]) { const P = []; for (let i = 0; i <= 26; i++) { const v = i / 26 * 0.99 + 0.003; P.push(V.on(s * (op(v) + 0.055), v, 0.001)); } edge(P, 0.022, 44);
      const Q = []; for (let i = 0; i <= 36; i++) { const t = i / 36 * TAU, y = 0.545 + 0.1 * Math.cos(t), z = 0.08 * Math.sin(t), v = V.vOf(Math.min(0.647, y)), D = tab(VR, v, z > 0 ? 3 : 4), c = clamp(z / D, -0.95, 0.95), a = s * Math.acos(Math.sign(c) * Math.pow(Math.abs(c), 1 / 0.9)); const q = V.on(a, v, 0.0015); Q.push(q); } edge(Q, 0.02, 60);
      // (pockets low on it, their flaps edged with leather)
      { const q = V.x(s * 0.093, 0.155, 0.001); pouch(C, T, q, 0.085, 0.085, 0.02, RED, { strap: HD, fh: 0.034 }); } }
    { const P = []; for (let i = 0; i <= 50; i++) P.push(V.on(AV1(i / 50, 0.985), 0.985, 0.001)); edge(P, 0.022, 66); }
    for (const y of [0.42, 0.35, 0.28]) { const q = V.x(0, y, 0.004); C('hide', T.solid(T.slab(0.06, 0.017, 0.004, 0.001), HD, q.p, T.lay(q.n), 1)); T.buckle(C, q.p.clone().addScaledVector(q.n, 0.003), q.n, 0.02, 0.022, 0, STEEL); }
    // ---- the arms: the sleeve rolled above the elbow, a red band on the left one, the bare arm with its muscle, a leather brace at the wrist
    { const f = sleeveF(T, { end: 0.3, k: 0.8, R: [[0, 0.05, 0.06], [0.2, 0.057, 0.063], [0.55, 0.056, 0.061], [1, 0.054, 0.058]] });
      T.pair('S', 'limb', T.sheet((u, v) => f(u, v * 0.8), { nu: 30, nv: 20, closedU: true, uv: (u, v) => armUV(0.3)(u, v * 0.8), col: (u, v, p, n) => cha(p, n, 0, 1 - 0.3 * ksm(0.14, 0.02, v)) }), T.W.arm);
      [[0.76, 0.0035, 0.024], [0.83, 0.006, 0.02], [0.885, 0.0035, 0.017]].forEach(([v, o, w], i) => T.pair('S', 'cloth', bandOf(T.along(ringOf(f, (u) => v + 0.012 * Math.sin(u * TAU + i), o - 0.002, 26)), w, 0.004, 40, { us: [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1], crown: 0.0038, tile: [0.15, 0.15], col: (u, w2, p) => cha(p, UPY, 0, (0.6 + 0.55 * Math.sin(PI * u)) * (0.95 + 0.12 * Math.sin(w2 * 60 + i))) }), T.W.arm));
      T.put('Sl', 'cloth', mirrored(bandOf(T.along(ringOf(f, (u) => 0.56 + 0.01 * Math.sin(u * TAU), 0.001, 26)), 0.04, 0.003, 36, { us: [0, 0.08, 0.3, 0.6, 0.92, 1], crown: 0.001, tile: [0.15, 0.15], col: (u, w2, p) => red(p, UPY, 0, u < 0.06 || u > 0.94 ? 0.7 : 1.25) })), T.W.arm);
      const arm = sleeveF(T, { end: 0.585, k: 0, R: [[0, 0.046, 0.05], [0.4, 0.0475, 0.053], [0.52, 0.044, 0.046], [0.6, 0.0445, 0.0455], [0.7, 0.044, 0.0455], [0.85, 0.0345, 0.0365], [1, 0.027, 0.0325]], off: (a, v, d) => { const c = Math.cos(a), s = Math.sin(a); return 0.0055 * bump(d - 0.17, 0.07) * ksm(0.2, 1, s) + 0.004 * bump(d - 0.14, 0.07) * ksm(0.1, 1, -s) - 0.0022 * bump(d - 0.18, 0.06) * bump(s, 0.22) * ksm(0, 0.5, c) + 0.005 * bump(d - 0.355, 0.045) * ksm(0.1, 1, c * 0.6 + s * 0.75) + 0.0035 * bump(d - 0.38, 0.055) * ksm(0, 1, -c * 0.7 - s * 0.4) - 0.0016 * bump(d - 0.4, 0.08) * bump(a % TAU - 5.4, 0.25) + 0.002 * bump(d - 0.3, 0.018) * ksm(0.5, 1, -s) - 0.0035 * bump(d - 0.3, 0.014) * ksm(0.6, 1, s); } });
      const skin = (u, v, p) => { const d = sy - p.y, a = PI + TAU * u, k = 1 - 0.3 * bump(d - 0.3, 0.012) * ksm(0.4, 1, Math.sin(a)) - 0.45 * ksm(0.255, 0.225, d) + 0.06 * nz2(p.x * 4, p.y * 4, p.z * 4) - 0.18 * bump(Math.cos(a) + 1, 0.4); _c.copy(SKN).multiplyScalar(k * 1.1); _c.r *= 1 + 0.1 * bump(d - 0.31, 0.04); return arr(_c); };
      const v0 = 0.36; T.pair('E', 'skin', T.sheet((u, v) => arm(u, v0 + v * (1 - v0)), { nu: 28, nv: 34, closedU: true, tile: [0.09, 0.09], col: (u, v, p) => skin(u, v, p) }), T.W.arm);
      const br = (u, v) => { const q = KC.at(arm, u, 0.8 + 0.18 * v); return q.p.addScaledVector(q.n, 0.003 + 0.002 * bump(v - 0.5, 0.3)).toArray(); };
      T.pair('E', 'hide', T.sheet(br, { nu: 24, nv: 10, closedU: true, th: 0.003, tile: [0.12, 0.12], col: (u, v, p) => L(p, Math.min(v, 1 - v) * 2) })); for (const v of [0.28, 0.74]) { T.strap((m, g) => T.pair('E', m, g), ringOf(br, v, 0.0005, 18), 0.012, 22, { c: HD, plain: true, th: 0.0026 }); const q = KC.at(br, 0.62, v); T.buckle((m, g) => T.pair('E', m, g), q.p.addScaledVector(q.n, 0.004), q.n, 0.013, 0.016, 0, BRASS); } }
    // (its seams: a yoke, two down the breast and the back)
    { const F0 = V, TH = COL(0xa8584a), sm = (l) => seam(T, Cw, lie(F0, l, 5), red, TH, 30); for (const s of [-1, 1]) { sm([[s * 0.128, 0.42, 0.001], [s * 0.112, 0.32, 0.001], [s * 0.1, 0.215, 0.001]]); sm([[s * 0.118, 0.47, 0.001, 1], [s * 0.1, 0.36, 0.001, 1], [s * 0.084, 0.24, 0.001, 1], [s * 0.088, 0.075, 0.001, 1]]); } sm([[-0.128, 0.5, 0.001, 1], [-0.05, 0.482, 0.001, 1], [0.05, 0.482, 0.001, 1], [0.128, 0.5, 0.001, 1]]); }
    // ---- the bandolier over the right shoulder, a shell in every loop
    { const y = [0.12, 0.2, 0.28, 0.36, 0.44, 0.52, 0.59, 0.635, 0.655], x = [-0.128, -0.106, -0.076, -0.044, -0.008, 0.032, 0.07, 0.095, 0.104], P = y.map((h, i) => V.x(x[i], Math.min(h, 0.646), 0.0065)); const bk = [[0.105, 0.64], [0.085, 0.58], [0.035, 0.48], [-0.02, 0.38], [-0.07, 0.28], [-0.11, 0.19], [-0.14, 0.12]]; const back = lie(trunkOf(VR), bk.map((q) => [q[0], q[1], 0.007, 1]), 2);
      const S = P.concat(back), Ln = T.strap(C, S, 0.052, 84, { c: HID, th: 0.0044 }); const n = 11; for (let i = 0; i < n; i++) { const t = 0.032 + i * 0.0282, q = Ln(t), d = Ln(t + 0.01).p.clone().sub(Ln(t - 0.01).p).normalize(), w = V3().crossVectors(d, q.n).normalize(); if (w.y < 0) w.negate(); const p = q.p.clone().addScaledVector(q.n, 0.0125);
        const R = new THREE.Quaternion().setFromUnitVectors(UPY, w), G = GG.cyl; C('cloth', T.solid(G, COL(i === 3 || i === 7 ? 0x9a6a2a : 0xa2321e), p.clone().addScaledVector(w, 0.008), R, [0.0098, 0.044, 0.0098])); C('iron', T.solid(G, COL(0xb08c44), p.clone().addScaledVector(w, -0.019), R, [0.0102, 0.013, 0.0102])); C('hide', T.solid(GG.box, arr(HD, 1.3), p.clone().addScaledVector(q.n, 0.0035), T.lay(q.n, 0, w), [0.026, 0.019, 0.0155])); }
      const q = Ln(0.407); T.buckle(C, q.p.clone().addScaledVector(q.n, 0.008), q.n, 0.03, 0.056, 0.4, BRASS); }
    // ---- the trousers, the belt, the hatchet, the pouches
    const lr = LEGS.map((r) => r.slice()); trousers(T, tro, { R: lr });
    const HB = trunkOf([[0, 0.09, 0.152, 0.123, 0.121], [0.5, 0.045, 0.163, 0.126, 0.132], [1, -0.02, 0.177, 0.124, 0.146]]); T.strap(B, girth(HB, 0.032, 0.004), 0.056, 60, { c: HD, thr: COL(0xb8a070) }); { const q = HB.y(0, 0.032, 0.011); T.buckle(B, q.p, q.n, 0.058, 0.064, 0, COL(0x9a8248)); }
    for (const a of [-0.85, -1.35]) pouch(B, T, HB.y(a, 0.02, 0.007), 0.066, 0.078, 0.036, HID, { up: 1, m: 'hide', strap: HD, fh: 0.034 });
    { const q = HB.y(2.5, 0.0, 0.03), r = T.lay(V3(q.n.x, 0, q.n.z), -0.5), at = (x, y, z) => V3(x, y, z).applyQuaternion(r).add(q.p); B('hide', T.solid(new THREE.CylinderGeometry(0.0115, 0.0145, 0.36, 9, 1), COL(0x7a5230), at(0, -0.13, 0.006), r, [1, 1, 0.75])); B('cloth', T.solid(new THREE.CylinderGeometry(0.0155, 0.016, 0.11, 9, 1), COL(0x2c2622), at(0, -0.24, 0.006), r, [1, 1, 0.8]));
      const hs = new THREE.Shape([[-0.034, 0.022], [0.02, 0.02], [0.05, 0.034], [0.078, 0.046], [0.086, 0.012], [0.08, -0.03], [0.05, -0.012], [0.02, -0.014], [-0.034, -0.016]].map((p) => new THREE.Vector2(p[0], p[1]))), hg = new THREE.ExtrudeGeometry(hs, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1 }); B('iron', T.solid(hg, COL(0x8a8c8e), at(0, 0.02, 0), r, 1)); B('hide', T.solid(T.slab(0.034, 0.07, 0.034, 0.003), HD, at(0, -0.03, 0.006), r, 1)); }
    // ---- the holster on the right thigh; the guards on the shins; the boots
    { const Tr = (m, g) => T.put('Tr', m, g); for (const y of [-0.245, -0.34]) T.strap(Tr, Array.from({ length: 25 }, (_, i) => T.legAt(i / 24, y, 0.003)), 0.026, 36, { c: HD, plain: true }); const q = T.legAt(0.5, -0.285, 0.004), r = T.lay(V3(q.n.x, 0, q.n.z), 0.04), at = (x, y, z) => V3(x, y, z).applyQuaternion(r).add(q.p); Tr('hide', T.solid(T.slab(0.078, 0.14, 0.012, 0.002), HD, at(0, 0, 0.004), r, 1)); Tr('hide', T.solid(T.slab(0.058, 0.125, 0.036, 0.006), HID, at(0.002, -0.012, 0.024), r, 1)); Tr('hide', T.solid(T.slab(0.036, 0.075, 0.03, 0.004), HID, at(0.008, -0.095, 0.02), r, 1)); Tr('iron', T.solid(T.slab(0.026, 0.07, 0.024, 0.002), COL(0x4c4e52), at(-0.004, 0.07, 0.022), r.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), 0.3)), 1)); Tr('hide', T.solid(T.slab(0.02, 0.09, 0.006, 0.001), HD, at(-0.004, 0.03, 0.045), r, 1)); T.stud(Tr, at(-0.004, -0.005, 0.049), q.n, 0.006); T.strap(Tr, [-0.09, -0.15, -0.21].map((y) => T.legAt(0.5, y, 0.004)), 0.03, 10, { c: HD, plain: true }); }
    kneeGuard(T, HID, HD);
    boots(T, { top: -0.2, c: COL(0x41291b), buckles: [-0.225, -0.268, -0.312, -0.356], bc: COL(0x8a8c8c), cap: 1 });
  };
  enlist('assault');
//@SNIPER
  // ==== the sniper ====
  // a long coat of dark blue canvas belted at the waist, its skirts open before and torn at the hem, a mantle of woad-dyed wool over the
  // shoulders, longer on the left and ragged; rifle rounds in a bandolier, strips of cloth wound round the left forearm, a pad on each knee,
  // the rangefinder's case, clips and a knife on the belt
  MAKE.sniper = (T) => {
    const { sx, sy, G: GG } = T, CT = COL(0x2b3547), WO = COL(0x39547c), TR = COL(0x2a2b30), HID = COL(0x553520), HD = COL(0x33241b), RAG = COL(0x6e6a5c), ct = T.dye(CT, { s: 4 }), wo = T.dye(WO, { s: 6, fade: 0.14 }), tr = T.dye(TR, { s: 3 }), C = (m, g) => T.put('C', m, g), Cw = (m, g) => T.put('C', m, g, T.W.trunk), B = (m, g) => T.put('B', m, g);
    const R = JACK.map((r) => r.slice()); R[R.length - 1][1] = 0.04; R[R.length - 2][1] = 0.06; R[R.length - 2][2] = 0.163; R[R.length - 1][2] = 0.169; R[R.length - 2][3] = 0.128; R[R.length - 1][3] = 0.13; R[R.length - 2][4] = 0.133; R[R.length - 1][4] = 0.139;
    const F = jacket(T, ct, { R, w: T.W.coat });
    // its front buttoned over to one side: the edge, two rows of buttons
    { const P = []; for (let i = 0; i <= 18; i++) { const y = mix(0.64, 0.06, i / 18); P.push(F.x(0.062 * ksm(0.655, 0.56, y) + 0.01, y, 0.0015)); } Cw('cloth', bandOf(T.along(P), 0.03, 0.003, 40, { us: [0, 0.1, 0.5, 0.9, 1], tile: [0.2, 0.2], col: (u, v, p) => ct(p, UPY, 0.03, u < 0.08 || u > 0.92 ? 0.65 : 1.12) })); for (const y of [0.4, 0.31, 0.22]) for (const x of [0.045, -0.06]) { const q = F.x(x, y, x > 0 ? 0.0048 : 0.002); T.stud(C, q.p, q.n, 0.0085, BRASS); } }
    // ---- the skirts of the coat: down to the calves behind, torn
    const tear = (a) => { const x = a * 7; let t = 0.05 * Math.pow(Math.abs(Math.sin(x + 0.7 * Math.sin(a * 3))), 1.5) + 0.03 * Math.abs(Math.sin(a * 17 + 1)); for (const [q, w, d] of [[1.7, 0.09, 0.2], [2.75, 0.06, 0.12], [3.7, 0.08, 0.23], [4.55, 0.06, 0.13], [5.3, 0.07, 0.17]]) { const e = Math.abs(((a % TAU) + TAU) % TAU - q) / w; if (e < 1) t += d * (1 - e); } return t; };
    const skF = (a, v) => { const s = Math.sin(a), c = Math.cos(a), b = 0.5 - 0.5 * c, L = 0.66 + 0.09 * b - tear(a), k = Math.pow(v, 1.25), fo = 0.024 * ksm(0, 1, v) * Math.pow(v, 0.5) * (0.55 * Math.sin(a * 6 + 0.5 + 0.5 * Math.sin(v * 3)) + 0.35 * Math.sin(a * 11 + 1 - v) + 0.2 * Math.sin(a * 4)) + 0.6 * foldAt('fall', uOf(a) * 1.5, 0.05 + v * 0.8) * ksm(0.08, 0.35, v), W = tab([[0, 0.166], [0.15, 0.183], [0.4, 0.212], [1, 0.262]], v) + fo, D = tab(c >= 0 ? [[0, 0.13], [0.2, 0.146], [1, 0.185]] : [[0, 0.138], [0.2, 0.16], [0.5, 0.192], [1, 0.262]], v) + fo; return [W * Math.sign(s) * Math.pow(Math.abs(s), 0.88), 0.066 - L * v + 0.003 * Math.sin(a * 9) * v, D * Math.sign(c) * Math.pow(Math.abs(c), 0.88) - 0.02 * k]; };
    const gp = (v) => 0.12 + 0.62 * Math.pow(v, 0.8), SK = skirts(T, skF, (p, n, a, v) => ct(p, n, 0.35 * ksm(0.55, 1, v), (1 - 0.3 * bump(a - PI, 0.012)) * (1 - 0.3 * ksm(0.97, 1, v))), { gap: gp, nu: 112, nv: 24, uh: 0.85, inCol: 0.42, D: { top: 0.06, hip: 0, mid: -0.3, rx: 0.2, rz: 0.17, r: 0.098 } });
    for (const s of [-1, 1]) { const P = []; for (let i = 0; i <= 18; i++) { const v = i / 18 * 0.99; const a = gp(v) + 0.045; P.push(SK.at(s > 0 ? a : TAU - a, v, 0.0008)); } SK.put('cloth', bandOf(T.along(P), 0.02, 0.0026, 30, { tile: [0.2, 0.2], col: (u, v, p) => ct(p, UPY, 0.2 * v, u < 0.1 || u > 0.9 ? 0.65 : 1.12) })); }
    // ---- the mantle and the wool gathered at the neck
    const MR = [[0, 0.668, 0.072, 0.066, 0.08], [0.12, 0.65, 0.118, 0.088, 0.102], [0.25, 0.622, 0.178, 0.112, 0.121], [0.38, 0.575, 0.226, 0.134, 0.139], [0.52, 0.515, 0.246, 0.152, 0.153], [0.75, 0.43, 0.254, 0.164, 0.162], [1, 0.345, 0.264, 0.172, 0.172]];
    const rag = (a) => { const s = Math.sin(a); return 0.1 - 0.42 * s * ksm(-0.3, 1, Math.abs(s)) + 0.22 * ksm(0.2, -1, Math.cos(a)) - 0.16 * Math.pow(Math.abs(Math.sin(a * 4.5 + 0.8)), 2) - 0.08 * Math.abs(Math.sin(a * 13)) - 0.2 * bump(a - 2.5, 0.07) - 0.25 * bump(a - 4.1, 0.08); };
    const MT = mantle(T, MR, (p, n, d, k, a, v) => wo(p, n, d + 0.12 * ksm(0.8, 1, v), k * (1 - 0.25 * ksm(0.965, 0.99, v))), { hem: (a) => rag(((a % TAU) + TAU) % TAU), nu: 96, nv: 22, amp: 0.013, n: 8 });
    cowl(T, [[0.66, 0.075, 0.07, 0.082, 0.021], [0.688, 0.066, 0.062, 0.074, 0.019]], wo);
    // ---- the sleeves, their cuffs turned back; pads on the elbows; the left forearm wound in rags
    { const f = sleeveF(T, { end: 0.588, k: 0.95, R: [[0, 0.052, 0.062], [0.15, 0.056, 0.063], [0.4, 0.052, 0.057], [0.6, 0.049, 0.053], [0.85, 0.043, 0.048], [1, 0.04, 0.045]] });
      T.pair('S', 'limb', T.sheet((u, v) => f(u, v * 0.53), { nu: 32, nv: 26, closedU: true, uv: (u, v) => armUV(0.588)(u, v * 0.53), col: (u, v, p, n) => ct(p, n, 0.03, 1) }), T.W.arm); T.pair('E', 'limb', T.sheet((u, v) => f(u, 0.53 + v * 0.47), { nu: 32, nv: 26, closedU: true, th: 0.003, edges: { v0: false }, uv: (u, v) => armUV(0.588)(u, 0.53 + v * 0.47), col: (u, v, p, n) => ct(p, n, 0.05 + 0.15 * ksm(0.7, 1, v), 1) }), T.W.arm);
      T.put('Er', 'cloth', T.sheet((u, v) => { const q = KC.at(f, u, 0.985 - 0.15 * v); return q.p.addScaledVector(q.n, 0.002 + 0.007 * Math.pow(v, 0.6)).toArray(); }, { nu: 30, nv: 8, closedU: true, flip: true, th: 0.003, tile: [0.2, 0.2], col: (u, v, p, n) => ct(p, n, 0.1, v > 0.9 ? 0.75 : 1.15) }), T.W.arm);
      const rc = T.dye(RAG, { soil: 0.3, s: 9 }); T.put('El', 'cloth', mirrored(T.sheet((u, v) => { const V = 0.66 + 0.325 * v, q = KC.at(f, u, V), t = frac(v * 6 + u); return q.p.addScaledVector(q.n, 0.0022 + 0.0055 * (1 - t)).toArray(); }, { nu: 26, nv: 34, closedU: true, th: 0.003, tile: [0.2, 0.2], col: (u, v, p, n) => rc(p, n, 0.1, 0.5 + 0.6 * Math.pow(1 - frac(v * 6 + u), 0.5)) })), T.W.arm);
      T.strap((m, g) => T.put('El', m, mirrored(g), T.W.arm), ringOf(f, 0.93, 0.008), 0.013, 24, { c: HID, plain: true });
      T.pair('E', 'hide', T.sheet((x, y) => { const q = KC.at(f, 0.36 + 0.26 * (1 - x), 0.49 + 0.17 * y), e = Math.min(x, 1 - x, y, 1 - y); return q.p.addScaledVector(q.n, 0.001 + 0.007 * ksm(0, 0.3, e)).toArray(); }, { nu: 10, nv: 10, tile: [0.12, 0.12], col: (x, y, p) => T.lea(HID)(p, Math.min(x, 1 - x, y, 1 - y) * 2) }), T.W.arm); }
    // ---- the bandolier, from under the mantle to the left hip, and round behind; a rifle round in every loop
    { const P = [[0.055, 0.465], [0.04, 0.44], [-0.005, 0.36], [-0.05, 0.28], [-0.092, 0.2], [-0.125, 0.13]].map(([x, y]) => F.x(x, y, 0.005)).concat([[-0.14, 0.13], [-0.1, 0.2], [-0.04, 0.32], [0.03, 0.46]].map(([x, y]) => F.x(x, y, 0.005, true))), Ln = T.strap(C, P, 0.05, 74, { c: HID, th: 0.0042 });
      for (let i = 0; i < 11; i++) { const t = 0.01 + i * 0.042, q = Ln(t); if (q.p.y > 0.4 + 0.5 * Math.max(0, q.p.x)) continue; const d = Ln(t + 0.01).p.clone().sub(Ln(t - 0.01).p).normalize(), w = V3().crossVectors(d, q.n).normalize(); if (w.y < 0) w.negate(); round(C, T, q.p.clone().addScaledVector(q.n, 0.0105).addScaledVector(w, -0.004), w, 0.0068, 0.056, COL(0xb8944c), COL(0xa8683c)); C('hide', T.solid(GG.box, arr(HD, 1.3), q.p.clone().addScaledVector(q.n, 0.0115).addScaledVector(w, -0.006), T.lay(q.n, 0, w), [0.021, 0.018, 0.015])); } }
    // ---- the belt: pouches of clips, the knife, the rangefinder's case
    T.strap(B, girth(F, 0.088, 0.005), 0.054, 60, { c: HID }); { const q = F.y(0, 0.088, 0.012); T.buckle(B, q.p, q.n, 0.056, 0.062, 0, BRASS); }
    for (const a of [0.62, -0.62, -0.98]) pouch(B, T, F.y(a, 0.082, 0.009), 0.056, 0.072, 0.034, HID, { up: 1, m: 'hide', strap: HD, fh: 0.032 });
    { const q = F.y(1.5, 0.03, 0.02), n = V3(q.n.x, 0, q.n.z).normalize(), r = T.lay(n), at = (x, y, z) => V3(x, y, z).applyQuaternion(r).add(q.p); B('hide', T.solid(T.slab(0.115, 0.082, 0.058, 0.004), COL(0x3e2a1c), at(0, 0, 0.026), r, 1)); B('hide', T.solid(T.slab(0.12, 0.034, 0.064, 0.003), COL(0x4c3322), at(0, 0.034, 0.026), r, 1)); for (const s of [-1, 1]) { B('hide', T.solid(GG.box, HD, at(s * 0.036, 0.008, 0.0585), r, [0.014, 0.075, 0.004])); T.buckle(B, at(s * 0.036, 0.004, 0.062), n, 0.016, 0.016, 0, BRASS); } }
    { const q = F.y(-1.7, 0.05, 0.016), r = T.lay(V3(q.n.x, 0, q.n.z), 0.28), at = (x, y, z) => V3(x, y, z).applyQuaternion(r).add(q.p); B('hide', T.solid(T.slab(0.034, 0.17, 0.014, 0.002), HD, at(0, -0.075, 0.01), r, 1)); B('iron', T.solid(GG.box, BRASS, at(0, 0.016, 0.01), r, [0.05, 0.009, 0.014])); B('hide', T.solid(new THREE.CylinderGeometry(0.0095, 0.0115, 0.09, 8), COL(0x6a4a30), at(0, 0.064, 0.01), r, 1)); B('iron', T.solid(GG.ball, BRASS, at(0, 0.113, 0.01), r, [0.0125, 0.008, 0.0125])); B('iron', T.solid(GG.box, STEEL, at(0, -0.155, 0.01), r, [0.026, 0.02, 0.016])); }
    // ---- the trousers, the pads, the boots
    trousers(T, tr); kneeGuard(T, HID, HD); boots(T, { top: -0.19, c: COL(0x36261c), lace: COL(0x6a6458), n: 9 });
  };
  enlist('sniper');
//@GRENADIER
  // ==== the grenadier ====
  // a coat of ochre canvas quilted in channels, its collar high, a bib of hard leather buckled over the breast, its skirts to mid-thigh bound in
  // leather; a bandolier of grenade rounds, grenades on the belt, a haversack, a coil of fuse; gauntlets, tall boots with a turned-down top
  MAKE.grenadier = (T) => {
    const { sx, sy, G: GG } = T, OCH = COL(0x8a6d34), TR = COL(0x40382c), HID = COL(0x4f331f), HD = COL(0x2f2118), WEB = COL(0x6a5c3c), YEL = COL(0xb99a2e), och = T.dye(OCH, { s: 2, soil: 0.18, fade: 0.1 }), tr = T.dye(TR, { s: 5 }), L = T.lea(HID), C = (m, g) => T.put('C', m, g), Cw = (m, g) => T.put('C', m, g, T.W.trunk), B = (m, g) => T.put('B', m, g);
    const N = 26, qv = (a) => Math.pow(Math.abs(Math.sin(a * N / 2)), 0.55), R = JACK.map((r) => [r[0], r[1], r[2] + 0.002, r[3] + 0.003, r[4] + 0.002]); R[R.length - 1] = [1, 0.04, 0.17, 0.132, 0.139]; R[R.length - 2] = [0.9, 0.06, 0.164, 0.13, 0.133];
    const F = jacket(T, och, { R, k: 0.45, nu: 130, nv: 34, w: T.W.coat, m: 'coat', fat: (a, v) => 0.0075 * (qv(a) - 0.4) * ksm(0.03, 0.14, v), shade: (a) => 0.52 + 0.56 * qv(a) });
    // the collar: standing, quilted, bound along its top
    { const cf = (u, v) => { const a = aOf(u), c = Math.cos(a), k = 0.004 * qv(a) , y = 0.652 + (0.05 + 0.014 * (0.5 - 0.5 * c)) * v; return [(0.0665 - 0.003 * v + k) * Math.sin(a), y - 0.012 * Math.max(0, c) * v, (c > 0 ? 0.056 : 0.083) * c + k * c]; }; Cw('cloth', T.sheet(cf, { nu: 104, nv: 8, closedU: true, th: 0.007, inner: 'full', inCol: 0.6, edges: { v1: true }, tile: [0.2, 0.2], col: (u, v, p, n) => och(p, n, 0.05, 0.55 + 0.5 * qv(aOf(u))) })); const P = []; for (let i = 0; i <= 40; i++) { const q = KC.at(cf, i / 40, 0.97); q.n.negate(); P.push({ p: q.p.addScaledVector(q.n, 0.001), n: q.n }); } T.strap(Cw, P, 0.015, 60, { c: HID, th: 0.003, plain: true }); }
    // the bib of leather, its straps over the shoulders and round the ribs
    { const F0 = trunkOf(R), bf = (x, y) => { const Y = mix(0.585, 0.215, y), w = 0.118 - 0.028 * ksm(0.45, 0.58, Y) - 0.02 * ksm(0.3, 0.2, Y), q = F0.x((0.5 - x) * 2 * w, Y, 0.0125 + 0.003 * bump(x - 0.5, 0.25)); return q.p.toArray(); };
      C('hide', T.sheet(bf, { nu: 22, nv: 26, th: 0.006, rim: 0.02, tile: [0.12, 0.12], col: (x, y, p) => L(p, Math.min(x, 1 - x, y, 1 - y) * 2.4, 1 - 0.3 * bump(y - 0.52, 0.012)) }));
      for (const [x, y] of [[0.05, 0.03], [0.95, 0.03], [0.04, 0.35], [0.96, 0.35], [0.05, 0.68], [0.95, 0.68], [0.06, 0.97], [0.94, 0.97], [0.5, 0.03], [0.5, 0.97]]) { const q = KC.at(bf, x, y); T.stud(C, q.p.addScaledVector(q.n, 0.001), q.n, 0.0055); }
      for (const s of [-1, 1]) { const bo = 0.011 + (s > 0 ? 0.004 : 0), P = lie(F0, [[0.082, 0.55, 0.018], [0.088, 0.6, 0.012], [0.096, 0.645, 0.01], [0.096, 0.645, 0.01, 1], [0.082, 0.59, bo, 1], [0.06, 0.5, bo, 1], [0.02, 0.4, bo, 1], [-0.03, 0.31, bo, 1], [-0.08, 0.24, bo, 1]].map((q) => [s * q[0], q[1], q[2], q[3]]), 3), Ln = T.strap(Cw, P, 0.034, 50, { c: HID }), q = Ln(0.09); T.buckle(Cw, q.p.addScaledVector(q.n, 0.006), q.n, 0.044, 0.028, 0, BRASS); }
      T.strap(Cw, girth(F, 0.245, (a) => (Math.cos(a) > 0.72 ? 0.0135 : 0.007)), 0.03, 70, { c: HID }); const q = F.x(0.03, 0.245, 0.021); T.buckle(C, q.p, q.n, 0.036, 0.038, 0, BRASS); }
    // ---- the skirts of the coat, split in front, bound in leather
    const skF = (a, v) => { const s = Math.sin(a), c = Math.cos(a), k = Math.pow(v, 1.1), fo = 0.0075 * (qv(a) - 0.4) + 0.013 * ksm(0, 1, v) * (0.6 * Math.sin(a * 5 + 0.7) + 0.4 * Math.sin(a * 8 + 2)), W = tab([[0, 0.168], [0.25, 0.188], [1, 0.23]], v) + fo, D = tab(c >= 0 ? [[0, 0.131], [0.3, 0.147], [1, 0.172]] : [[0, 0.138], [0.3, 0.165], [1, 0.208]], v) + fo; return [W * Math.sign(s) * Math.pow(Math.abs(s), 0.88), 0.066 - 0.36 * v, D * Math.sign(c) * Math.pow(Math.abs(c), 0.88)]; };
    const gp = (v) => 0.03 + 0.26 * v, SK = skirts(T, skF, (p, n, a, v) => och(p, n, 0.28 * ksm(0.4, 1, v), 0.52 + 0.56 * qv(a)), { gap: gp, nu: 132, nv: 14, uh: 0.42, m: 'fall', D: { top: 0.05, hip: 0, mid: -0.14, rx: 0.19, rz: 0.16, r: 0.1 } });
    { const P = []; for (let i = 0; i <= 60; i++) P.push(SK.at(SK.A(i / 60, 0.965), 0.965, 0.001)); T.strap(SK.put, P, 0.024, 90, { c: HID, th: 0.0034 }); for (const s of [-1, 1]) { const Q = []; for (let i = 0; i <= 12; i++) { const v = i / 12 * 0.985, a = gp(v) + 0.045; Q.push(SK.at(s > 0 ? a : TAU - a, v, 0.0015)); } T.strap(SK.put, Q, 0.022, 18, { c: HID, th: 0.0034 }); } }
    // ---- the sleeves quilted in rings, the yellow band on the left; gauntlets of leather
    { const rg = (d) => Math.pow(Math.abs(Math.sin(d * 78)), 0.55), f = sleeveF(T, { end: 0.5, k: 0.4, R: [[0, 0.053, 0.063], [0.15, 0.058, 0.064], [0.4, 0.055, 0.06], [0.6, 0.053, 0.058], [1, 0.047, 0.052]], off: (a, v, d) => 0.006 * (rg(d) - 0.45) * ksm(0.02, 0.06, d) }), ec = (u, v, p, n) => och(p, n, 0.05, 0.52 + 0.56 * rg(sy - p.y));
      T.pair('S', 'limb', T.sheet((u, v) => f(u, v * 0.6), { nu: 28, nv: 44, closedU: true, uv: (u, v) => armUV(0.5)(u, v * 0.6), col: ec }), T.W.arm); T.pair('E', 'limb', T.sheet((u, v) => f(u, 0.6 + v * 0.4), { nu: 28, nv: 30, closedU: true, uv: (u, v) => armUV(0.5)(u, 0.6 + v * 0.4), col: ec }), T.W.arm);
      const yc = T.dye(YEL, { soil: 0.2 }); T.put('Sl', 'cloth', mirrored(bandOf(T.along(ringOf(f, (u) => 0.42 + 0.008 * Math.sin(u * TAU), 0.0065, 26)), 0.05, 0.003, 36, { us: [0, 0.08, 0.3, 0.6, 0.92, 1], crown: 0.001, tile: [0.15, 0.15], col: (u, w2, p) => yc(p, UPY, 0, u < 0.06 || u > 0.94 ? 0.7 : 1.15) })), T.W.arm);
      const g = sleeveF(T, { end: 0.605, k: 0, R: [[0, 0.06, 0.066], [0.6, 0.064, 0.07], [0.72, 0.061, 0.067], [0.88, 0.047, 0.052], [0.95, 0.04, 0.0455], [1, 0.042, 0.047]] }), gf = (u, v) => g(u, 0.68 + 0.32 * v);
      T.pair('E', 'hide', T.sheet(gf, { nu: 26, nv: 14, closedU: true, th: 0.0045, inner: 'full', inCol: 0.45, tile: [0.12, 0.12], col: (u, v, p) => L(p, v * 2, 1 - 0.25 * bump(v - 0.2, 0.02)) })); for (const v of [0.45, 0.86]) { T.strap((m, q) => T.pair('E', m, q), ringOf(gf, v, 0.0008, 20), 0.017, 24, { c: HD, plain: true, th: 0.003 }); const q = KC.at(gf, 0.6, v); T.buckle((m, x) => T.pair('E', m, x), q.p.addScaledVector(q.n, 0.005), q.n, 0.018, 0.022, 0, BRASS); } }
    // ---- the bandolier: canvas over the left shoulder to the right hip, a grenade round in every loop
    { const P = [[-0.1, 0.645], [-0.082, 0.59], [-0.048, 0.52], [-0.01, 0.44], [0.034, 0.36], [0.08, 0.28], [0.118, 0.2], [0.138, 0.14]].map(([x, y]) => F.x(x, y, y > 0.23 ? 0.018 : 0.011)).concat(lie(trunkOf(R), [[0.145, 0.14], [0.11, 0.22], [0.05, 0.34], [-0.02, 0.47], [-0.08, 0.58], [-0.1, 0.64]].map((q) => [q[0], q[1], 0.018, 1]), 1)), Ln = T.strap(C, P, 0.058, 80, { c: WEB, web: 1, th: 0.004, thr: COL(0x9a8c64) });
      for (let i = 0; i < 8; i++) { const t = 0.07 + i * 0.052, q = Ln(t), d = Ln(t + 0.01).p.clone().sub(Ln(t - 0.01).p).normalize(), w = V3().crossVectors(d, q.n).normalize(); if (w.y < 0) w.negate(); const p = q.p.clone().addScaledVector(q.n, 0.019), Q = new THREE.Quaternion().setFromUnitVectors(UPY, w); round(C, T, p.clone().addScaledVector(w, -0.012), w, 0.0158, 0.044, COL(0xa88444)); C('iron', T.solid(GG.cyl, COL(0x7e6230), p.clone().addScaledVector(w, -0.034), Q, [0.0172, 0.005, 0.0172])); C('paint', T.solid(GG.cyl, i % 4 === 2 ? COL(0x8a2a1c) : COL(0x4e5838), p.clone().addScaledVector(w, 0.017), Q, [0.0152, 0.016, 0.0152])); C('paint', T.solid(GG.ball, i % 4 === 2 ? COL(0x8a2a1c) : COL(0x4e5838), p.clone().addScaledVector(w, 0.025), Q, [0.0152, 0.02, 0.0152])); C('cloth', T.solid(GG.box, arr(WEB, 1.2), p.clone().addScaledVector(q.n, 0.002).addScaledVector(w, -0.008), T.lay(q.n, 0, w), [0.038, 0.022, 0.031])); } }
    // ---- the belt; grenades hung on it, a haversack at the left, a coil of fuse at the right
    T.strap(B, girth(F, 0.088, 0.01), 0.056, 60, { c: HID }); { const q = F.y(0, 0.088, 0.018); T.buckle(B, q.p, q.n, 0.06, 0.066, 0, BRASS); }
    { const pr = [[0, 0.3], [0.08, 0.72], [0.25, 0.96], [0.5, 1], [0.75, 0.93], [0.92, 0.68], [1, 0.36]], gc = COL(0x4a5236), body = (u, v) => { const a = -u * TAU, g = Math.min(Math.abs(frac(u * 8) - 0.5) * -2 + 1, 1), h = 1 - Math.abs(frac(v * 5 + 0.5) - 0.5) * 2, r = 0.03 * tab(pr, v, 1) * (1 - 0.13 * (1 - ksm(0, 0.35, g)) - 0.11 * (1 - ksm(0, 0.35, h)) * ksm(0, 0.15, v) * ksm(1, 0.85, v)); return [r * Math.cos(a), 0.042 - 0.084 * v, r * Math.sin(a)]; };
      for (const a of [0.62, 1.08, -0.62]) { const q = F.y(a, 0.045, 0.034), n = V3(q.n.x, 0, q.n.z).normalize(), r = T.lay(n), at = (x, y, z) => V3(x, y, z).applyQuaternion(r).add(q.p), c0 = at(0, -0.025, 0), g = T.sheet(body, { nu: 24, nv: 15, closedU: true, tile: [0.15, 0.15], col: (u, v, p) => arr(gc, 0.75 + 0.5 * nz2(p.x * 9, p.y * 9, p.z * 9) * 0.4 + 0.25) }); g.translate(c0.x, c0.y, c0.z); B('paint', g);
        B('iron', T.solid(GG.cyl, BRASS, at(0, 0.024, 0), r, [0.0115, 0.02, 0.0115])); B('iron', T.solid(GG.box, COL(0x6a6c60), at(0, 0.036, 0.004), r, [0.014, 0.006, 0.026])); B('iron', T.solid(GG.box, COL(0x6a6c60), at(0, 0.01, 0.0265), r.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), -0.12)), [0.012, 0.056, 0.003])); B('iron', T.solid(GG.ring(0.13, 14, 5), STEEL, at(0.018, 0.03, 0.004), r, [0.0115, 0.0115, 0.0115])); B('hide', T.solid(GG.box, HD, at(0, 0.048, -0.012), r, [0.02, 0.05, 0.005])); } }
    { const q = F.y(-1.75, 0.0, 0.03); pouch(B, T, q, 0.15, 0.15, 0.062, COL(0x6e6040), { up: 1, fh: 0.07, strap: HD }); const s = [F.x(0.09, 0.64, 0.006, true), F.x(0.05, 0.5, 0.006, true), F.x(-0.04, 0.32, 0.006, true), F.x(-0.12, 0.16, 0.008, true)]; T.strap(Cw, s, 0.026, 26, { c: WEB, web: 1, plain: true }); }
    { const q = F.y(1.75, 0.01, 0.03), n = V3(q.n.x, 0, q.n.z).normalize(), r = T.lay(n); for (let i = 0; i < 5; i++) B('cloth', T.solid(GG.ring(0.09, 24, 6), COL(i % 2 ? 0x8a7a54 : 0x74653f), q.p.clone().addScaledVector(n, (i - 2) * 0.0075), r, [0.052 + 0.002 * Math.sin(i * 2), 0.056, 0.05])); B('hide', T.solid(GG.box, HD, q.p.clone().add(V3(0, 0.05, 0)), r, [0.018, 0.03, 0.046])); }
    // ---- the trousers and the tall boots
    const LK = LEGS.map((r) => r.slice()).filter((r) => r[0] > -0.5); trousers(T, tr, { y1: -0.62, R: [[-0.62, 0.062, 0.066, 0.1, -0.006], [-0.6, 0.076, 0.082, 0.1, -0.004], [-0.56, 0.08, 0.087, 0.1, -0.002], [-0.52, 0.077, 0.084, 0.1, 0]].concat(LK) }); kneeGuard(T, HID, HD);
    { const b = boots(T, { top: -0.12, r: 0.0655, c: COL(0x40291a), buckles: [-0.225, -0.285, -0.35], bc: BRASS }), cf = (u, v) => { const a = (u - 0.5) * TAU, y = -0.112 - 0.055 * v, r = 0.071 + 0.006 * Math.sin(v * PI) + 0.004 * v; return [r * Math.cos(a), y - 0.006 * Math.sin(a), -0.008 + r * 1.04 * Math.sin(a)]; }; b.K('hide', T.sheet(cf, { nu: 28, nv: 6, closedU: true, th: 0.005, rim: 0.01, tile: [0.12, 0.12], col: (u, v, p) => T.lea(COL(0x5c3e28))(p, Math.min(v, 1 - v) * 2) })); }
  };
  enlist('grenadier');
//@HEAVY
  // ==== the heavy ====
  // a full harness worn in the field: a cuirass with a ridge down its breast, lames at the waist, shoulders and arms in plate over mail, a
  // tabard of brown wool with the sign of the shield on it belted over the breast, legs in plate; a dark cloak from the shoulders
  MAKE.heavy = (T) => {
    const { sx, sy, G: GG } = T, ST = COL(0xb0b4b8), SD = COL(0x82868a), BR = COL(0x9c7a3c), BRN = COL(0x6e4323), WINE = COL(0x3a2a22), HID = COL(0x4a301e), HD = COL(0x2c1f17), GOLD = COL(0xa88a4a), DK = COL(0x2c2a2a), brn = T.dye(BRN, { s: 2, soil: 0.16, fade: 0.1 }), clk = T.dye(WINE, { s: 7, fade: 0.08 }), pad = T.dye(DK, { s: 3 }), M = T.met(ST), MD = T.met(SD), C = (m, g) => T.put('C', m, g), Cw = (m, g) => T.put('C', m, g, T.W.trunk), B = (m, g) => T.put('B', m, g);
    const im = (e) => [0.22 * e, 0.22 * e], rivets = (put, P, r, c) => { for (const q of P) T.stud(put, q.p.clone().addScaledVector(q.n, 0.0008), q.n, r || 0.0048, c || BR); };
    // a plate: f(u, v) an outer side, its rim turned over and bright (e: which edges)
    const plate = (put, f, o) => { o = o || {}; put('iron', T.sheet(f, { nu: o.nu || 24, nv: o.nv || 12, us: o.us, vs: o.vs, closedU: !!o.closed, th: o.th || 0.0045, rim: 0.012, inner: o.inner, inCol: 0.35, tile: im(1), hole: o.hole, col: (u, v, p, n) => { const e = Math.min(v, 1 - v, o.closed ? 1 : Math.min(u, 1 - u)); return M(p, ksm(0.05, 0.0, e) * 0.9, (o.k || 1) * (0.7 + 0.3 * ksm(0.0, 0.14, e < 0.05 ? 0.14 : e - 0.05)) * (o.shade ? o.shade(u, v, p) : 1)); } })); };
    // rings of mail: a sleeve or a skirt of them, in relief
    const mail = (f, o, w, b, pair) => { const g = T.sheet(f, { nu: Math.round(o.nu * 0.7), nv: Math.round(o.nv * 0.6), closedU: true, th: 0.003, tile: [0.05, 0.05], col: () => arr(SD, 1.1) }), U = g.attributes.uv; let m = 0; for (let i = 0; i < U.count; i++) m = Math.max(m, U.getX(i)); for (let i = 0; i < U.count; i++) U.setX(i, U.getX(i) * Math.round(m) / m); (pair ? T.pair : T.put)(b, 'mail', g, w); };
    // ---- under it: a padded coat and mail at the throat, the arms' insides and below the waist
    const U = trunkOf(MAN.map((r) => [r[0], r[1], r[2] + 0.002, r[3] + 0.002, r[4] + 0.002])); Cw('cloth', T.sheet((u, v) => U.surf(aOf(u), v), { nu: 40, nv: 18, closedU: true, tile: [0.2, 0.2], col: (u, v, p, n) => pad(p, n, 0, 0.9) }));
    mail((u, v) => { const a = aOf(u), c = Math.cos(a), k = Math.pow(v, 0.7); return [mix(0.06, 0.142, k) * Math.sin(a), 0.7 - 0.075 * v - 0.012 * c * v, (c > 0 ? mix(0.06, 0.1, k) : mix(0.068, 0.108, k)) * c]; }, { nu: 60, nv: 12, ku: 3, kv: 0.5, r: 9, c: 60 }, T.W.trunk, 'C');
    // ---- the cuirass: breast and back in one, a ridge down the breast, a rolled edge at the neck and the arms
    const CR = [[0, 0.642, 0.126, 0.092, 0.108], [0.08, 0.622, 0.15, 0.106, 0.116], [0.18, 0.575, 0.172, 0.134, 0.134], [0.34, 0.485, 0.186, 0.163, 0.152], [0.52, 0.38, 0.182, 0.17, 0.152], [0.72, 0.26, 0.166, 0.153, 0.137], [0.88, 0.165, 0.157, 0.136, 0.128], [1, 0.115, 0.163, 0.137, 0.134]], CU = trunkOf(CR, (a, v) => 0.012 * Math.pow(Math.max(0, Math.cos(a)), 24) * ksm(0.05, 0.3, v) + 0.002 * bump(v - 0.93, 0.02), 0.94), yv = (v) => tab(CR, v, 1);
    const hole = (u, v) => { const a = aOf(u), s = Math.abs(Math.sin(a)), z = Math.cos(a) * 0.15; return s > 0.4 && Math.hypot((yv(v) - 0.55) / 0.098, z / 0.082) < 1; };
    plate(Cw, (u, v) => CU.surf(aOf(u), v), { nu: 64, nv: 36, closed: true, th: 0.005, hole, shade: (u, v, p) => 1 - 0.35 * bump(p.x, 0.008) * 0 - 0.4 * bump(Math.abs(p.x) - 0.166, 0.006) * ksm(0.44, 0.38, p.y) });
    const roll = (put, P, r, n) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map((q) => q.p)), n || 40, r, 7); put('iron', KC.tint(g, arr(ST, 1.12))); };
    for (const s of [-1, 1]) { const Q = []; for (let i = 0; i <= 36; i++) { const t = i / 36 * TAU, y = 0.55 + 0.1 * Math.cos(t), z = 0.085 * Math.sin(t), v = CU.vOf(Math.min(0.641, y)), D = tab(CR, v, z > 0 ? 3 : 4), c = clamp(z / D, -0.95, 0.95); Q.push(CU.on(s * Math.acos(Math.sign(c) * Math.pow(Math.abs(c), 1 / 0.94)), v, 0.001)); } roll(Cw, Q, 0.0058, 54); }
    // (the gorget: two rings round the throat)
    for (const [y0, y1, r0, r1, k] of [[0.712, 0.668, 0.078, 0.092, 1], [0.678, 0.632, 0.094, 0.128, 0.95]]) plate(Cw, (u, v) => { const a = aOf(u), c = Math.cos(a), r = mix(r0, r1, Math.pow(v, 0.8)); return [r * 1.02 * Math.sin(a), mix(y0, y1, v) - 0.014 * Math.max(0, c) * (0.4 + v * 0.6), r * (c > 0 ? 0.9 : 1.02) * c]; }, { nu: 44, nv: 8, closed: true, k, inner: 'full' });
    // ---- the lames of the waist, over a skirt of mail; a plate hung on each hip
    const WR = trunkOf([[0, 0.13, 0.162, 0.14, 0.134], [0.35, 0.06, 0.176, 0.144, 0.148], [1, -0.08, 0.206, 0.158, 0.176]], null, 0.94);
    for (let i = 0; i < 4; i++) { const v0 = 0.02 + i * 0.235, v1 = v0 + 0.285; plate(B, (u, v) => { const p = WR.surf(aOf(u), mix(v0, v1, v)), k = 1 + 0.02 * v + 0.004 * (3 - i); return [p[0] * k, p[1], p[2] * k]; }, { nu: 48, nv: 6, closed: true, k: 0.95, th: 0.004 }); for (const s of [-1, 1]) rivets(B, [WR.on(s * 1.05, v1 - 0.06, 0.0055 + 0.004), WR.on(s * 2.1, v1 - 0.06, 0.0095)], 0.005); }
    mail((u, v) => { const a = aOf(u), p = WR.surf(a, 1), k = 0.97 + 0.05 * v + 0.02 * v * Math.sin(a * 9); return [p[0] * k, -0.06 - 0.15 * v - 0.012 * Math.sin(a * 5) * v, p[2] * k * (1 - 0.13 * v * Math.max(0, Math.cos(a)))]; }, { nu: 72, nv: 20, ku: 5, kv: 0.8, r: 15, c: 96 }, (p) => { const t = 0.45 * ksm(-0.04, -0.2, p.y); return [[0, 1 - t], [9, t * ksm(0.05, -0.05, p.x)], [10, t * ksm(-0.05, 0.05, p.x)]]; }, 'B');
    { const tf = (x, y) => { const a = 1.18 + (0.5 - x) * 1.05, w = 1 - 0.28 * Math.pow(y, 2.2) * Math.abs(2 * x - 1), Y = -0.052 - 0.2 * y - 0.022 * (1 - Math.pow(2 * x - 1, 2)) * y, k = 1.02 + 0.045 * y, A2 = 1.18 + (a - 1.18) * w, q = WR.surf(A2, 0.9); return [q[0] * k + 0.006, Y, q[2] * k + (q[2] > 0 ? 0.004 : 0)]; }; const Th = (m, g) => T.pair('T', m, g); plate(Th, tf, { nu: 18, nv: 18, shade: (u, v) => 1 - 0.28 * bump(Math.abs(u - 0.5) - 0.22, 0.02) }); for (const x of [0.25, 0.75]) { const q = KC.at(tf, x, 0.05); T.strap(Th, [{ p: q.p.clone().add(V3(0.001, 0.045, 0)), n: q.n }, { p: q.p.clone().add(V3(0.003, 0.02, 0)), n: q.n }, { p: q.p.clone().addScaledVector(q.n, 0.003).add(V3(0, -0.025, 0)), n: q.n }], 0.02, 8, { c: HID, plain: true }); T.buckle(Th, q.p.clone().addScaledVector(q.n, 0.0065).add(V3(0, -0.012, 0)), q.n, 0.024, 0.022, 0, BR); } }
    // ---- the arms. A pauldron of three lames, a plate round the upper arm, a wing at the elbow, the forearm closed in plate, a cuff
    { const S = (m, g) => T.pair('S', m, g), E = (m, g) => T.pair('E', m, g), N = (m, g) => T.pair('N', m, g);
      const af = sleeveF(T, { end: 0.56, k: 0, R: [[0, 0.048, 0.055], [0.18, 0.05, 0.055], [0.3, 0.046, 0.05], [0.5, 0.044, 0.048], [0.6, 0.044, 0.047], [1, 0.033, 0.038]] }); mail((u, v) => af(u, v), { nu: 30, nv: 40, ku: 1.5, kv: 2.6, r: 46, c: 28 }, T.W.arm, 'S', true);
      // (a cap over the shoulder: from the neck's side outward and down)
      const cap = (ph0, ph1, R0, a0) => (x, y) => { const ph = mix(ph0, ph1, y), a = (x - 0.5) * a0, r = R0, cz = Math.sin(a), cx = Math.cos(a); return [sx - 0.052 + (0.052 + r * 0.98) * Math.sin(ph) * (0.35 + 0.65 * cx) - 0.0, sy - 0.034 + (0.034 + r * 0.76) * Math.cos(ph) * (0.42 + 0.58 * cx), 0.0885 * cz * (0.8 + 0.2 * Math.sin(ph)) * (R0 / 0.062)]; };
      plate(S, cap(-0.42, 0.98, 0.066, 2.7), { nu: 22, nv: 14, inner: 'full', shade: (u, v) => 1 - 0.25 * bump(v - 0.78, 0.02) }); plate(S, cap(0.9, 1.36, 0.0625, 2.6), { nu: 22, nv: 6, k: 0.93 }); plate(S, cap(1.28, 1.74, 0.0595, 2.5), { nu: 22, nv: 6, k: 0.97 });
      { const f = cap(-0.42, 0.98, 0.0665, 2.7), P = []; for (let i = 0; i <= 18; i++) { const q = KC.at(f, 0.02 + 0.96 * i / 18, 0.965); P.push(q); } roll(S, P, 0.0042, 26); for (const u of [0.12, 0.5, 0.88]) rivets(S, [KC.at(f, u, 0.86)], 0.0062); const q = KC.at(f, 0.5, 0.55); S('iron', T.solid(GG.ring(0.14, 20, 5), BR, q.p.clone().addScaledVector(q.n, 0.003), T.lay(q.n), [0.02, 0.02, 0.008])); S('iron', T.solid(GG.dome, BR, q.p, new THREE.Quaternion().setFromUnitVectors(UPY, q.n), [0.0095, 0.006, 0.0095])); }
      const tube = (y0, y1, r, o) => (u, v) => { const a = PI + TAU * u, d = mix(y0, y1, v), q = r(v); return [sx + q[0] * Math.cos(a), sy - d, q[1] * Math.sin(a) + (o || 0)]; };
      plate(S, tube(0.115, 0.258, (v) => [0.0545 - 0.003 * v + 0.0025 * bump(v - 0.1, 0.05), 0.058 - 0.003 * v]), { nu: 26, nv: 12, closed: true, shade: (u, v) => 1 - 0.3 * bump(u - 0.27, 0.01) - 0.3 * bump(v - 0.88, 0.02) });
      plate(E, (x, y) => { const a = -PI / 2 + 0.25 + (x - 0.5) * 3.6, h = mix(0.052, -0.052, y) * (1 - 0.18 * Math.pow(2 * x - 1, 2)), r = 0.059 + 0.013 * bump(h, 0.02) + 0.004 * bump(Math.abs(h) - 0.034, 0.006); return [sx + r * Math.cos(a), sy - 0.302 + h, r * 1.04 * Math.sin(a)]; }, { nu: 24, nv: 14 });
      E('iron', T.sheet((x, y) => { const a = x * TAU, r = 0.046 * y * (1 - 0.22 * Math.pow(Math.abs(Math.cos(a)), 6)); return [sx + 0.066 + 0.011 * (1 - y * y), sy - 0.302 + r * Math.sin(a), 0.004 + r * 1.05 * Math.cos(a)]; }, { nu: 24, nv: 6, closedU: true, th: 0.004, flip: true, tile: im(1), col: (x, y, p) => M(p, ksm(0.85, 1, y), 0.75 + 0.25 * Math.abs(Math.sin(x * TAU * 4))) })); T.stud(E, V3(sx + 0.077, sy - 0.302, 0.004), V3(1, 0, 0), 0.009, BR);
      plate(E, tube(0.345, 0.545, (v) => [tab([[0, 0.05], [0.25, 0.0525], [0.7, 0.043], [1, 0.0405]], v, 1), tab([[0, 0.053], [0.25, 0.055], [0.7, 0.046], [1, 0.044]], v, 1)]), { nu: 28, nv: 16, closed: true, shade: (u, v) => 1 - 0.3 * bump(u - 0.02, 0.012) - 0.25 * bump(v - 0.16, 0.02) - 0.2 * bump(v - 0.86, 0.02) }); for (const v of [0.41, 0.5]) { const P = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * TAU, r = v < 0.45 ? 0.0515 : 0.0455; P.push({ p: V3(sx + r * Math.cos(a), sy - v, r * 1.05 * Math.sin(a)), n: V3(Math.cos(a), 0, Math.sin(a)) }); } T.strap(E, P, 0.014, 24, { c: HD, plain: true }); T.buckle(E, V3(sx + (v < 0.45 ? 0.0565 : 0.0505), sy - v, 0.004), V3(1, 0, 0), 0.016, 0.018, 0, BR); }
      plate(N, tube(-0.04 + 0.6, 0.632, (v) => { const r = mix(0.056, 0.041, Math.pow(v, 0.8)); return [r, r * 1.08]; }), { nu: 24, nv: 8, closed: true, inner: 'full' }); { const hp = (x, y) => [sx + (0.5 - x) * 0.076 * 1 , sy - 0.63 - 0.066 * y, 0.031 + 0.0125 * (1 - Math.pow(2 * x - 1, 2)) - 0.004 * y]; plate(N, hp, { nu: 10, nv: 8, shade: (u, v) => 1 - 0.35 * (frac(v * 3) < 0.12 ? 1 : 0) }); } }
    // ---- the legs: cuisses, knees with a wing, greaves, shoes of lames
    { const Q = (m, g) => T.pair('T', m, g), K = (m, g) => T.pair('K', m, g), Kn = (m, g) => T.pair('K', m, g, T.W.knee);
      trousers(T, pad, { k: 0.4, y1: -0.8, R: [[-0.8, 0.04, 0.045, 0.1, -0.012], [-0.6, 0.055, 0.062, 0.1, -0.008], [-0.49, 0.062, 0.068, 0.1, 0]].concat(LEGS.filter((r) => r[0] > -0.4).map((r) => [r[0], r[1] - 0.006, r[2] - 0.006, r[3], r[4]])) });
      const leg = (y0, y1, R, cz) => (u, v) => { const a = PI + TAU * u, y = mix(y0, y1, v); return [0.1 + tab(R, v, 1) * Math.cos(a), y, (cz || 0) + tab(R, v, 2) * Math.sin(a) + (R[0][3] !== undefined ? tab(R, v, 3) : 0)]; };
      plate(Q, leg(-0.225, -0.425, [[0, 0.088, 0.097, 0.002], [0.5, 0.083, 0.092, 0.002], [1, 0.0735, 0.081, 0.003]]), { nu: 32, nv: 16, closed: true, shade: (u, v) => 1 - 0.3 * bump(u - 0.75, 0.006) - 0.25 * bump(v - 0.12, 0.015) });
      const kf = (x, y) => { const a = PI / 2 + (x - 0.5) * 3.7, h = mix(0.066, -0.066, y) * (1 - 0.15 * Math.pow(2 * x - 1, 2)), r = 0.083 + 0.013 * bump(h - 0.004, 0.026) + 0.004 * bump(Math.abs(h) - 0.043, 0.007); return [0.1 + r * 0.94 * Math.cos(a), -0.49 + h, 0.002 + r * 1.03 * Math.sin(a) + 0.006 * bump(x - 0.5, 0.05)]; }; plate(Kn, kf, { nu: 26, nv: 16 });
      Kn('iron', T.sheet((x, y) => { const a = x * TAU, r = 0.05 * y * (1 - 0.25 * Math.pow(Math.abs(Math.cos(a)), 6)); return [0.1 + 0.08 + 0.012 * (1 - y * y), -0.488 + r * Math.sin(a), r * 1.08 * Math.cos(a)]; }, { nu: 24, nv: 6, closedU: true, th: 0.004, flip: true, tile: im(1), col: (x, y, p) => M(p, ksm(0.85, 1, y), 0.75 + 0.25 * Math.abs(Math.sin(x * TAU * 4))) })); T.stud(Kn, V3(0.193, -0.488, 0), V3(1, 0, 0), 0.01, BR);
      plate(K, leg(-0.555, -0.868, [[0, 0.069, 0.074, 0], [0.2, 0.07, 0.079, -0.007], [0.5, 0.061, 0.069, -0.01], [0.85, 0.0465, 0.052, -0.013], [1, 0.052, 0.06, -0.012]]), { nu: 32, nv: 24, closed: true, shade: (u, v, p) => 1 - 0.35 * bump(u - 0.5, 0.006) - 0.35 * bump(u, 0.006) - 0.2 * bump(v - 0.08, 0.012) }); for (const y of [-0.62, -0.76]) { const P = []; for (let i = 0; i <= 14; i++) { const a = PI + 0.4 + i / 14 * (PI - 0.8), v = (-0.555 - y) / 0.313, r = tab([[0, 0.069], [0.2, 0.07], [0.5, 0.061], [0.85, 0.0465]], v, 1) + 0.0015; P.push({ p: V3(0.1 + r * Math.cos(a), y, -0.008 + r * 1.12 * Math.sin(a)), n: V3(Math.cos(a), 0, Math.sin(a)) }); } T.strap(K, P, 0.018, 18, { c: HD, plain: true }); }
      // (the shoe: a sole, and lames over the foot, each over the next)
      const prof = (t) => [tab([[0, 0.044], [0.25, 0.046], [0.6, 0.05], [0.85, 0.043], [1, 0.012]], t, 1), tab([[0, 0.094], [0.25, 0.084], [0.6, 0.056], [0.85, 0.042], [1, 0.024]], t, 1)], shoe = (t0, t1, l) => (x, y) => { const t = mix(t0, t1, y), q = prof(t), a = (0.5 - x) * PI * 1.02, z = -0.062 + 0.226 * t; return [0.1 + 0.003 + (q[0] + l) * Math.sin(a), -0.936 + (q[1] + l) * Math.pow(Math.max(0, Math.cos(a)), 0.75), z]; };
      plate(K, shoe(0, 0.42, 0.004), { nu: 20, nv: 8 }); for (let i = 0; i < 4; i++) plate(K, shoe(0.37 + i * 0.115, 0.52 + i * 0.115, 0.0036 - i * 0.0008), { nu: 20, nv: 4, k: 0.95 }); plate(K, shoe(0.82, 1, 0.0015), { nu: 20, nv: 8 }); K('hide', T.sheet((u, v) => { const a = -u * TAU, t = 0.5 + 0.5 * Math.cos(a), w = prof(clamp(t, 0.02, 0.995))[0] + 0.003, y = -0.936 - 0.014 * Math.min(1, v * 2), k = v > 0.5 ? 2 - v * 2 : 1; return [0.103 + w * Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.5) * k, y, -0.062 + 0.226 * t]; }, { nu: 30, nv: 4, closedU: true, tile: [0.12, 0.12], col: () => arr(COL(0x1c1814)) })); K('iron', T.sheet((u, v) => { const a = u * PI - PI, y = mix(-0.845, -0.945, v), r = mix(0.05, 0.047, v); return [0.1 + r * Math.cos(a), y, -0.028 + r * 0.95 * Math.sin(a)]; }, { nu: 16, nv: 6, flip: true, th: 0.003, tile: im(1), col: (u, v, p) => M(p, 0) })); }
    // ---- the tabard: wool over the breast and the back, belted; below the belt it hangs and swings, before and behind; the sign on it
    const half = (Y) => tab([[0.05, 0.128], [0.25, 0.124], [0.45, 0.118], [0.58, 0.104], [0.66, 0.088]], Y, 1);
    const tb = (bk) => (x, y) => { const Y = mix(0.625, 0.075, y), v = CU.vOf(Math.max(0.12, Y)), w = half(Y), X = (bk ? 1 : -1) * (x - 0.5) * 2 * w, q = CU.x(X, Math.max(0.12, Y), 0.009 + 0.55 * foldAt('coat', bk ? x * 0.4 : 0.5 + (x - 0.5) * 0.4, y * 0.8) + 0.004 * Math.sin(X * 60 + y * 3) * ksm(0.4, 1, y), !!bk); if (Y < 0.12) q.p.y = Y; return q.p.toArray(); };
    const edge = (x) => Math.min(x, 1 - x), trim = (x, y, lo) => (edge(x) < 0.075 && edge(x) > 0.025) || (lo && y > 0.9 && y < 0.955) ? 1 : 0;
    for (const bk of [0, 1]) Cw('coat', T.sheet(tb(bk), { nu: 36, nv: 40, th: 0.005, rim: 0.02, uv: (x, y) => [bk ? x * 0.4 : 0.5 + (x - 0.5) * 0.4, y * 0.8], col: (x, y, p, n) => (trim(x, y) ? arr(GOLD, 0.8 + 0.3 * Math.sin(y * 420)) : brn(p, n, 0.05, edge(x) < 0.02 ? 0.7 : 1)) }));
    { const P = [0, 1].map((s) => { const r = []; for (let i = 0; i <= 6; i++) { const t = i / 6, z = mix(0.088, -0.085, t); r.push({ p: V3((s ? 1 : -1) * 0.09, 0.645 + 0.014 * Math.sin(t * PI), z), n: V3((s ? 1 : -1) * 0.35, 1, (0.5 - t) * 0.9).normalize() }); } return r; }); for (const q of P) Cw('cloth', bandOf(T.along(q), 0.052, 0.005, 14, { us: [0, 0.08, 0.5, 0.92, 1], tile: [0.2, 0.2], col: (u, v, p) => brn(p, UPY, 0.03, 1) })); }
    // (the sign: a shield with a tower's bar and two stars, sewn on, on the breast)
    { const fr = tb(0), seen = new Map(), sew = (pts, c, l) => { const xy = pts.map(([x, y]) => new THREE.Vector2(x, y)), sh = new THREE.ShapeGeometry(new THREE.Shape(xy)), g0 = sh.toNonIndexed(), pa = g0.attributes.position, tri = []; const sub = (a, b, d, k) => { if (!k) { tri.push(a, b, d); return; } const m = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], ab = m(a, b), bd = m(b, d), da = m(d, a); sub(a, ab, da, k - 1); sub(ab, b, bd, k - 1); sub(da, bd, d, k - 1); sub(ab, bd, da, k - 1); }; for (let i = 0; i < pa.count; i += 3) sub([pa.getX(i), pa.getY(i)], [pa.getX(i + 1), pa.getY(i + 1)], [pa.getX(i + 2), pa.getY(i + 2)], 3); const pos = [], nor = [], uv = [], col = [], ix = []; for (const [x, y] of tri) { const kk = x.toFixed(6) + ',' + y.toFixed(6), q0 = seen.get(kk) || KC.at(fr, clamp(0.5 - x / 0.24, 0.02, 0.98), clamp((0.625 - y) / 0.55, 0, 1)); seen.set(kk, q0); const q = { p: q0.p.clone().addScaledVector(q0.n, l), n: q0.n }; pos.push(q.p.x, q.p.y, q.p.z); nor.push(q.n.x, q.n.y, q.n.z); uv.push(x * 5, y * 5); const k = 0.9 + 0.15 * nz2(x * 30, y * 30, 1); col.push(c.r * k, c.g * k, c.b * k); ix.push(ix.length); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1)); Cw('cloth', g); };
      const sd = (k, dx, dy) => { const r = []; for (let i = 0; i <= 16; i++) { const t = i / 16; r.push([dx + k * 0.062 * (1 - Math.pow(Math.max(0, t - 0.35) / 0.65, 1.8)), dy + k * (0.06 - 0.15 * t)]); } for (let i = 15; i >= 0; i--) { const t = i / 16; r.push([dx - k * 0.062 * (1 - Math.pow(Math.max(0, t - 0.35) / 0.65, 1.8)), dy + k * (0.06 - 0.15 * t)]); } return r; }; const big = (P) => P.map(([x, y]) => [x * 1.22, 0.42 + (y - 0.43) * 1.22]); sew(big(sd(1, 0, 0.43)), GOLD, 0.0016); sew(big(sd(0.86, 0, 0.429)), COL(0x2c1d14), 0.0026); sew(big([[0.0075, 0.474], [0.0075, 0.35], [-0.0075, 0.35], [-0.0075, 0.474]]), GOLD, 0.0036); sew(big([[0.046, 0.448], [0.046, 0.434], [-0.046, 0.434], [-0.046, 0.448]]), GOLD, 0.0038); }
    { const tf = (bk) => (a, v) => { const s = Math.sin(a), c = Math.cos(a), k = Math.pow(v, 1.15), fo = 0.02 * k * (0.6 * Math.sin(s * 9 + 1 + bk) + 0.4 * Math.sin(s * 17 + 2.4)) + 0.6 * foldAt('fall', s * 0.6 + 0.3, 0.1 + v * 0.6) * ksm(0.1, 0.4, v), D = (bk ? mix(0.166, 0.228, k) : mix(0.166, 0.2, k)) + fo; return [s * mix(0.2, 0.235, k), 0.088 - (bk ? 0.6 : 0.62) * v + 0.006 * Math.sin(s * 14) * k, (bk ? -1 : 1) * D * Math.pow(Math.max(0.05, 1 - s * s * 0.8), 0.5)]; };
      for (const bk of [0, 1]) { const f = tf(bk), F = { parts: new Map(), D: { f: (u, v) => { const a = aOf(u), s = Math.sin(a), c = Math.cos(a); return [0.21 * s, 0.088 - 0.6 * v, (c > 0 ? mix(0.155, 0.19, v) : -mix(0.158, 0.225, v)) * Math.abs(c)]; }, top: 0.07, hip: 0.03, mid: -0.3, rx: 0.21, rz: 0.18, r: 0.12, kn: 0.055, ft: 0.01 } }; (T.falls || (T.falls = [])).push(F); const W = 0.66; F.parts.set('fall', [{ g: T.sheet((x, y) => f((bk ? 1 : -1) * (x - 0.5) * 2 * W, y), { nu: 36, nv: 26, th: 0.005, inner: 'full', inCol: 0.5, edges: { v0: false }, uv: (x, y) => [x * 0.55, 0.1 + y * 0.75], col: (x, y, p, n) => (trim(x, y, 1) ? arr(GOLD, (0.8 + 0.3 * Math.sin((edge(x) < 0.08 ? y : x) * 420)) * (1 - 0.3 * y)) : brn(p, n, 0.3 * ksm(0.6, 1, y), edge(x) < 0.02 || y > 0.985 ? 0.7 : 1)) }) }]); } }
    // ---- the belt over it, a pouch, the dagger
    { const BL = trunkOf([[0, 0.14, 0.166, 0.158, 0.15], [1, 0.04, 0.183, 0.163, 0.163]], null, 0.94); T.strap(B, girth(BL, 0.092, 0.006), 0.05, 60, { c: HID, th: 0.0045 }); const q = BL.y(0, 0.092, 0.014); T.buckle(B, q.p, q.n, 0.056, 0.06, 0, BR); T.strap(B, [q, BL.y(-0.1, 0.09, 0.013), BL.y(-0.17, 0.05, 0.016), BL.y(-0.19, -0.05, 0.02), BL.y(-0.18, -0.13, 0.03)].map((r) => ({ p: r.p.clone().add(V3(0, 0, 0.002)), n: r.n })), 0.03, 20, { c: HID });
      pouch(B, T, BL.y(0.95, 0.05, 0.012), 0.085, 0.1, 0.045, HID, { up: 1, m: 'hide', strap: HD, fh: 0.05 });
      { const p = BL.y(-0.98, 0.03, 0.035), r = T.lay(V3(p.n.x, 0, p.n.z), 0.22), at = (x, y, z) => V3(x, y, z).applyQuaternion(r).add(p.p); B('hide', T.solid(T.slab(0.03, 0.24, 0.016, 0.002), HD, at(0, -0.13, 0), r, 1)); for (const y of [-0.02, -0.12, -0.24]) B('iron', T.solid(GG.box, BR, at(0, y, 0), r, [0.034, 0.014, 0.02])); for (const [y, w] of [[0.006, 0.026], [0.108, 0.024]]) B('iron', T.solid(GG.cyl, STEEL, at(0, y, 0), r, [w, 0.007, w * 0.8])); B('hide', T.solid(GG.cyl, COL(0x3c2416), at(0, 0.057, 0), r, [0.0115, 0.095, 0.0115])); for (let i = 0; i < 6; i++) B('iron', T.solid(GG.ring(0.12, 12, 4), BR, at(0, 0.02 + i * 0.015, 0), r.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), PI / 2)), [0.0125, 0.0125, 0.01])); } }
    // ---- the cloak: from two bosses on the shoulders, down the back to the calves
    { const g0 = 1.62, W = (v, a) => 0, hem = (a) => 0.04 * Math.pow(Math.abs(Math.sin(a * 5 + 1)), 2) + 0.025 * Math.abs(Math.sin(a * 13)) + 0.1 * bump(a - 2.7, 0.05) + 0.08 * bump(a - 3.9, 0.05); const cf = (a, Y) => { const s = Math.sin(a), c = Math.cos(a), t = clamp((0.66 - Y) / 1.3, 0, 1), k = Math.pow(t, 1.2), fo = (0.004 + 0.026 * Math.pow(t, 0.7)) * (0.6 * Math.sin(a * 9 + 0.4 + t) + 0.4 * Math.sin(a * 15 + 2)) + 0.5 * foldAt('fall', uOf(a) * 1.5, 0.1 + t) * ksm(0.05, 0.2, t), w = tab([[-0.7, 0.29], [-0.2, 0.258], [0.1, 0.236], [0.35, 0.222], [0.5, 0.208], [0.6, 0.182], [0.645, 0.147], [0.672, 0.118]], Y, 1) + fo, d = tab([[-0.7, 0.32], [-0.2, 0.256], [0.1, 0.212], [0.35, 0.196], [0.5, 0.184], [0.6, 0.16], [0.645, 0.138], [0.672, 0.124]], Y, 1) + fo; return [w * Math.sign(s) * Math.pow(Math.abs(s), 0.85), Y, d * c - 0.004]; };
      const A = (u) => TAU - g0 - u * (TAU - 2 * g0), cc = (p, n, a, v) => clk(p, n, 0.4 * ksm(-0.3, -0.72, p.y), 1);
      T.put('C', 'fall', T.sheet((u, v) => cf(A(u), mix(0.668, 0.1, v)), { us: KC.ends(54, 0.35, 'both'), nv: 22, th: 0.006, inner: 'full', inCol: 0.5, edges: { v1: false }, uv: (u, v) => [uOf(A(u)) * 1.5, v * 0.6], col: (u, v, p, n) => cc(p, n) }), (p) => { const c = ksm(0.1, 0.3, p.y); return [[0, 1 - c], [1, c]]; });
      const F = { parts: new Map(), D: { f: (u, v) => cf(aOf(u), 0.1 - 0.8 * v), top: 0.09, hip: 0, mid: -0.3, rx: 0.24, rz: 0.22, r: 0.1 } }; T.falls.push(F); F.parts.set('fall', [{ g: T.sheet((u, v) => { const a = A(u); return cf(a, 0.1 - (0.78 - hem(a)) * v); }, { us: KC.ends(80, 0.35, 'both'), nv: 24, th: 0.006, inner: 'full', inCol: 0.5, edges: { v0: false }, uv: (u, v) => [uOf(A(u)) * 1.5, 0.6 + v * 0.9], col: (u, v, p, n) => cc(p, n) }) }]);
      for (const s of [-1, 1]) { const p = V3(s * 0.112, 0.655, 0.055), n = V3(s * 0.35, 0.6, 0.75).normalize(); T.stud(C, p, n, 0.017, BR); C('iron', T.solid(GG.ring(0.16, 20, 5), GOLD, p, T.lay(n), [0.0185, 0.0185, 0.01])); } }
    T.hide = ['suit', 'boot', 'skin'];
  };
  enlist('heavy');
//@MAGE
  // ==== the mage ====
  // a robe of dusky purple wool in deep folds, crossed over at the breast, bound in ochre braid; a mantle clasped at the throat; bell sleeves over
  // close ones; a cord knotted at the waist, a book in a girdle, cases for the cores and a bundle of charms
  MAKE.mage = (T) => {
    const { sx, sy, G: GG } = T, PUR = COL(0x4b3368), DP = COL(0x33244a), LIN = COL(0x1f1a2a), GO = COL(0xb08a3e), HID = COL(0x50331f), HD = COL(0x2e2018), CO = COL(0xb7a678), pur = T.dye(PUR, { s: 2, fade: 0.1, soil: 0.08 }), dp = T.dye(DP, { s: 5, fade: 0.1 }), C = (m, g) => T.put('C', m, g), Cw = (m, g) => T.put('C', m, g, T.W.coat), B = (m, g) => T.put('B', m, g);
    const gp = (v) => 0.02 + 0.24 * Math.pow(v, 1.3), { F, SK } = robe(T, pur, { w: 0.335, L: 0.985, k: 0.052, gap: gp });
    // (what shows where it opens: an under-robe, dark)
    { const f = (x, v) => { const a = (0.5 - x) * 1.3, W = mix(0.13, 0.235, v); return [Math.sin(a) * W * 1.1, 0.06 - 0.93 * v, Math.cos(a) * W * (1 + 0.05 * Math.sin(a * 14) * v) - 0.004]; }; SK.put('fall', T.sheet(f, { nu: 20, nv: 18, tile: [0.8, 0.8], col: (x, v, p, n) => T.dye(LIN)(p, n, 0.3 * v * v, 0.75 + 0.3 * Math.sin(x * 30)) })); }
    // its front crossed left over right, braid along the edge and on down the skirt; round the hem
    { const e = [[0.03, 0.655], [0.026, 0.6], [0.012, 0.5], [-0.01, 0.38], [-0.02, 0.24], [-0.012, 0.1]].map(([x, y]) => F.x(x, y, y < 0.3 ? 0.009 : 0.0035)); braid(Cw, T, e, 0.034, 60, GO, 1);
      for (const s of [-1, 1]) { const P = []; for (let i = 0; i <= 22; i++) { const v = 0.01 + i / 22 * 0.975, a = gp(v) + 0.09 - 0.03 * v; P.push(SK.at(s > 0 ? a : TAU - a, v, 0.0075)); } braid(SK.put, T, P, 0.034, 110, GO, 1); } const P = []; for (let i = 0; i <= 150; i++) P.push(SK.at(SK.A(i / 150, 0.955), 0.955, 0.006)); braid(SK.put, T, P, 0.036, 300, GO, 0); }
    // ---- the mantle, deep, its hem braided; the wool turned up round the neck; the clasp
    const MR = [[0, 0.676, 0.07, 0.066, 0.078], [0.1, 0.656, 0.108, 0.086, 0.1], [0.22, 0.628, 0.17, 0.112, 0.121], [0.36, 0.58, 0.222, 0.136, 0.141], [0.52, 0.515, 0.24, 0.156, 0.157], [0.76, 0.43, 0.248, 0.17, 0.168], [1, 0.35, 0.26, 0.182, 0.181]], mg = (v) => 0.03 + 0.4 * Math.pow(v, 1.5), MT = mantle(T, MR, dp, { gap: mg, n: 9, amp: 0.014, nu: 88, nv: 20, hem: (a) => 0.16 * Math.pow(0.5 - 0.5 * Math.cos(a), 2) - 0.12 * Math.pow(Math.abs(Math.sin(a)), 4) });
    const Mw = (m, g) => T.put('C', m, g, MT.w); braid(Mw, T, MT.edge(0.94, 0.0012, 110), 0.032, 190, GO, 0); for (const s of [-1, 1]) braid(Mw, T, MT.side(s, 0.085, 0.0012, 16), 0.026, 44, GO, 1);
    cowl(T, [[0.665, 0.079, 0.074, 0.085, 0.017]], dp, { tall: 1.5 });
    for (const s of [-1, 1]) { const p = V3(s * 0.036, 0.618, 0.122), n = V3(s * 0.25, 0.35, 0.9).normalize(), r = T.lay(n); C('iron', T.solid(GG.cyl, BRASS, p, r.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), PI / 2)), [0.021, 0.006, 0.021])); C('iron', T.solid(GG.ring(0.16, 22, 6), COL(0xc09a50), p.clone().addScaledVector(n, 0.003), r, [0.0195, 0.0195, 0.012])); C('lacq', T.solid(GG.ball, COL(0x5a3a9a), p.clone().addScaledVector(n, 0.003), r, [0.011, 0.011, 0.007])); } C('iron', T.tube([[-0.02, 0.612, 0.13], [0, 0.602, 0.137], [0.02, 0.612, 0.13]], 0.0032, COL(0xc09a50), 10, 6));
    // ---- the sleeves
    { const f = bell(T, pur, { end: 0.6, w: 0.118, drop: 0.12 }); braid((m, g) => T.pair('E', m, g, T.W.arm), T, ringOf(f, 0.945, 0.0012, 50), 0.034, 76, GO, 0);
      const g = sleeveF(T, { end: 0.6, k: 0.3, R: [[0, 0.045, 0.048], [0.6, 0.043, 0.046], [1, 0.035, 0.04]] }); T.pair('E', 'limb', T.sheet((u, v) => g(u, 0.55 + 0.45 * v), { nu: 22, nv: 16, closedU: true, th: 0.003, edges: { v0: false }, uv: (u, v) => armUV(0.6)(u, 0.55 + 0.45 * v), col: (u, v, p, n) => arr(LIN, 1.2) }), T.W.arm); T.pair('E', 'cloth', bandOf(T.along(ringOf(g, 0.965, 0.0015)), 0.022, 0.0024, 34, { tile: [0.1, 0.1], col: () => arr(GO, 0.9) })); }
    // ---- the cord twice round the waist, knotted, its ends hanging with knots and tassels
    { const W = trunkOf([[0, 0.125, 0.166, 0.139, 0.134], [0.5, 0.09, 0.159, 0.13, 0.126], [1, 0.05, 0.17, 0.136, 0.14]]), twist = (put, P, r, n) => { for (const o of [0, PI]) { const L = T.along(P), Q = []; for (let i = 0; i <= n; i++) { const t = i / n, q = L(t), d = L(Math.min(1, t + 0.004)).p.sub(L(Math.max(0, t - 0.004)).p).normalize(), x = V3().crossVectors(d, q.n).normalize(), a = i * 0.95 + o; Q.push(q.p.clone().addScaledVector(x, Math.cos(a) * r * 0.55).addScaledVector(q.n, Math.sin(a) * r * 0.55)); } put('cloth', T.tube(Q, r * 0.62, o ? arrC(CO, 0.86) : CO, n * 2, 5)); } };
      twist(B, girth(W, (a) => 0.098 + 0.004 * Math.cos(a), 0.008, 40), 0.0085, 76); twist(B, girth(W, (a) => 0.078 - 0.004 * Math.cos(a), 0.0095, 40), 0.0085, 76);
      const k = W.y(-0.12, 0.086, 0.02).p; for (const [x, y, z, a] of [[0, 0, 0, 0.6], [0.006, -0.008, 0.004, -0.5], [-0.004, 0.006, 0.006, 1.6]]) B('cloth', T.solid(GG.ring(0.42, 14, 8), CO, k.clone().add(V3(x, y, z)), [0.3, 0.2, a], [0.0135, 0.0135, 0.013]));
      for (const [dx, L] of [[0.0, 0.36], [0.03, 0.27]]) { const P = []; for (let i = 0; i <= 8; i++) { const t = i / 8; P.push({ p: k.clone().add(V3(dx * Math.min(1, t * 3) - 0.012 * Math.sin(t * 3), -L * t, 0.012 + 0.05 * t)), n: V3(0, 0, 1) }); } twist(SK.put, P, 0.0075, 44); for (const t of [0.5, 0.75]) { const q = T.along(P)(t).p; SK.put('cloth', T.solid(GG.ball, CO, q, null, [0.012, 0.013, 0.012])); } const e = P[8].p; SK.put('cloth', T.solid(GG.ball, CO, e, null, [0.0125, 0.0135, 0.0125])); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; SK.put('cloth', T.tube([e.clone().add(V3(0, -0.006, 0)), e.clone().add(V3(Math.cos(a) * 0.01, -0.03, Math.sin(a) * 0.01)), e.clone().add(V3(Math.cos(a) * 0.012, -0.062, Math.sin(a) * 0.012))], 0.0036, i % 2 ? CO : arrC(CO, 0.8), 6, 4)); } }
      // the book, chained; the cases; the charms
      { const q = W.y(-0.95, 0.0, 0.05), n = V3(q.n.x, 0, q.n.z).normalize(), r = T.lay(n, -0.05), at = (x, y, z) => V3(x, y, z).applyQuaternion(r).add(q.p); SK.put('hide', T.solid(T.slab(0.1, 0.135, 0.044, 0.002, 0.006), COL(0x5a2a22), at(0, -0.05, 0), r, 1)); SK.put('cloth', T.solid(GG.box, COL(0xb8a888), at(0.004, -0.05, 0), r, [0.0985, 0.124, 0.034])); for (const x of [-1, 1]) for (const y of [-1, 1]) SK.put('iron', T.solid(T.slab(0.022, 0.022, 0.05, 0.001, 0.003), BRASS, at(x * 0.041, -0.05 + y * 0.058, 0), r, 1)); SK.put('iron', T.solid(GG.ring(0.12, 24, 5), COL(0xb8944c), at(0, -0.05, 0.0255), r, [0.026, 0.026, 0.012])); for (let i = 0; i < 3; i++) SK.put('iron', T.solid(GG.box, COL(0xb8944c), at(0, -0.05, 0.0255), r.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), i * PI / 3)), [0.05, 0.003, 0.003])); SK.put('hide', T.solid(GG.box, HD, at(0, 0.05, -0.01), r, [0.022, 0.09, 0.005])); }
      for (const [a, c] of [[0.62, 0x7a3a2a], [0.88, 0x2e5a7a], [1.14, 0x5a6a2e]]) { const q = W.y(a, 0.045, 0.026), n = V3(q.n.x, 0, q.n.z).normalize(), r = T.lay(n), at = (x, y, z) => V3(x, y, z).applyQuaternion(r).add(q.p); B('hide', T.solid(GG.cyl, HID, at(0, -0.012, 0), r, [0.0165, 0.085, 0.0165])); B('iron', T.solid(GG.cyl, BRASS, at(0, 0.036, 0), r, [0.0178, 0.018, 0.0178])); B('iron', T.solid(GG.cyl, BRASS, at(0, -0.056, 0), r, [0.0178, 0.01, 0.0178])); B('lacq', T.solid(GG.ball, COL(c), at(0, 0.045, 0), r, [0.0125, 0.01, 0.0125])); B('hide', T.solid(GG.box, HD, at(0, -0.01, 0.0165), r, [0.008, 0.084, 0.004])); }
      { const q = W.y(1.5, 0.02, 0.022), n = V3(q.n.x, 0, q.n.z).normalize(), r = T.lay(n); for (let i = 0; i < 4; i++) { const R = r.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), (i - 1.5) * 0.11)); SK.put('cloth', T.solid(GG.box, arr(COL(0xc4b48c), 0.8 + i * 0.07), V3((i - 1.5) * 0.007, -0.08, i * 0.003).applyQuaternion(R).add(q.p), R, [0.036, 0.15, 0.0016])); for (let k2 = 0; k2 < 3; k2++) SK.put('cloth', T.solid(k2 === 1 ? GG.ring(0.16, 14, 4) : GG.box, COL(0x7a2c22), V3((i - 1.5) * 0.007, -0.04 - k2 * 0.035, i * 0.003 + 0.0014).applyQuaternion(R).add(q.p), R, k2 === 1 ? [0.0095, 0.0095, 0.004] : [0.018, 0.004, 0.001])); } B('iron', T.solid(GG.ring(0.14, 16, 5), BRASS, q.p, r, [0.014, 0.014, 0.014])); } }
    boots(T, { top: -0.24, c: COL(0x33241c), n: 5 });
  };
  enlist('mage');
//@PRIEST
  // ==== the priest ====
  // a vestment of undyed wool falling in deep folds, bound in gold; a mantle with its hood thrown back, a white collar; a stole of wine red edged
  // and crossed in gold, a silver cross on the breast; a belt with a prayer book, a flask and a string of beads
  MAKE.priest = (T) => {
    const { sx, sy, G: GG } = T, WH = COL(0xb9ad94), MA = COL(0xc4b89f), LI = COL(0xd2cabb), GO = COL(0xb8903e), RED = COL(0x6c1c1c), SIL = COL(0xb4b8bc), HID = COL(0x4e3120), HD = COL(0x2e2018), wh = T.dye(WH, { s: 2, fade: 0.05, soil: 0.1 }), ma = T.dye(MA, { s: 5, fade: 0.05, soil: 0.07 }), red = T.dye(RED, { s: 4, fade: 0.05, soil: 0.06 }), li = T.dye(LI, { fade: 0, soil: 0.03 }), C = (m, g) => T.put('C', m, g), Cw = (m, g) => T.put('C', m, g, T.W.coat), B = (m, g) => T.put('B', m, g);
    const { F, SK } = robe(T, wh, { w: 0.315, L: 0.98, k: 0.046, ph: 1.1 });
    { const P = []; for (let i = 0; i <= 150; i++) P.push(SK.at(SK.A(i / 150, 0.945), 0.945, 0.006)); braid(SK.put, T, P, 0.038, 300, GO, 0); for (let i = 0; i < 9; i++) { const q = SK.at(0, 0.1 + i * 0.088, 0.004); T.stud(SK.put, q.p, q.n, 0.0068, COL(0x7a2a24), 'cloth'); } for (const y of [0.46, 0.4, 0.34, 0.28, 0.22, 0.16]) { const q = F.y(0, y, 0.001); T.stud(C, q.p, q.n, 0.0068, COL(0x7a2a24), 'cloth'); } }
    // ---- the mantle, the hood lying back on it, the collar
    // (the cross on the back, below the cape)
    { const ln = (a, b) => { const P = []; for (let i = 0; i <= 16; i++) { const t = i / 16; P.push(F.y(mix(a[0], b[0], t), mix(a[1], b[1], t), a[0] === b[0] ? 0.004 : 0.0055)); } braid(Cw, T, P, 0.026, 30, GO, 0); }; ln([PI, 0.372], [PI, 0.13]); ln([PI - 0.5, 0.29], [PI + 0.5, 0.29]); }
    const MR = [[0, 0.668, 0.074, 0.068, 0.08], [0.1, 0.652, 0.11, 0.087, 0.1], [0.22, 0.625, 0.17, 0.112, 0.12], [0.36, 0.578, 0.22, 0.135, 0.139], [0.52, 0.515, 0.238, 0.153, 0.154], [0.76, 0.44, 0.245, 0.166, 0.165], [1, 0.375, 0.256, 0.177, 0.177]], MT = mantle(T, MR, ma, { n: 8, amp: 0.012, nu: 84, nv: 18, gap: (v) => 0.02 + 0.3 * Math.pow(v, 1.6), hem: (a) => 0.1 * Math.pow(0.5 - 0.5 * Math.cos(a), 2) - 0.1 * Math.pow(Math.abs(Math.sin(a)), 4) }), Mw = (m, g) => T.put('C', m, g, MT.w); braid(Mw, T, MT.edge(0.935, 0.0012, 110), 0.034, 190, GO, 0); for (const s of [-1, 1]) braid(Mw, T, MT.side(s, 0.09, 0.0012, 16), 0.024, 40, GO, 0);
    Cw('cloth', T.sheet((u, v) => { const a = aOf(u), c = Math.cos(a), r = 0.0625 + 0.003 * v; return [r * Math.sin(a), 0.708 - 0.055 * v - 0.008 * Math.max(0, c), (c > 0 ? 0.061 : 0.072) * c]; }, { nu: 40, nv: 5, closedU: true, th: 0.0045, inner: 'full', edges: { v1: false }, tile: [0.2, 0.2], col: (u, v, p, n) => li(p, n, 0, 1.05) }));
    { const hf = (u, v) => { const a = aOf(u), s = Math.sin(a), c = Math.cos(a), b = Math.pow(0.5 - 0.5 * c, 1.3), q = -v * TAU, t = 0.017 + 0.021 * b, e = -Math.cos(q) * t * (1 + 0.14 * Math.sin(a * 5) + 0.1 * Math.sin(a * 9 + 1)), h = -Math.sin(q) * t * (1.1 + 0.55 * b) - 0.025 * b * ksm(-1, 1, -Math.cos(q)); return [(0.093 + e + 0.012 * b) * s, 0.648 - 0.034 * (1 - b) + 0.012 * b + h + 0.004 * Math.sin(a * 3), ((c > 0 ? 0.093 : 0.108) + e) * c - 0.012 * b]; }; T.put('C', 'fall', T.sheet(hf, { nu: 56, nv: 14, closedU: true, flip: false, uv: (u, v) => [u * 1.2, 0.1 + v * 0.2], col: (u, v, p, n) => ma(p, n, 0, 0.7 + 0.36 * ksm(-0.6, 0.6, -Math.cos(v * TAU))) }), T.W.trunk);
      // (its bag, hanging down between the shoulders to a point)
      T.put('C', 'fall', T.sheet((x, y) => { const X = 0.5 - x, w = mix(0.066, 0.112, ksm(-0.05, 0.32, y)) * Math.pow(Math.max(0, 1 - Math.pow(y, 2.2)), 0.7) + 0.004, d = 0.03 * Math.sin(Math.min(1, y * 1.1 + 0.1) * PI) * (1 - Math.pow(Math.abs(2 * X), 2.5)) + 0.003, Y = 0.655 - 0.235 * y + 0.02 * Math.pow(2 * X, 2), z = -tab([[0.4, 0.172], [0.52, 0.158], [0.6, 0.134], [0.66, 0.1]], Y, 1); return [-X * 2 * w, Y, z * (1 - 0.16 * Math.pow(2 * X * w / 0.115, 2)) - d - 0.004 * Math.sin(y * 16 + 2 * X) * (1 - y)]; }, { nu: 20, nv: 18, uv: (x, y) => [x * 0.4, y * 0.35], col: (x, y, p, n) => ma(p, n, 0.03, 0.72 + 0.32 * Math.sin(Math.min(1, y + 0.2) * PI)) }), T.W.trunk); }
    // ---- the stole: round the neck, down both sides of the breast, under the belt, to the knees
    { const w = 0.066, sc = (x, v, p, n, lo) => { const e = Math.min(x, 1 - x); return e < 0.12 && e > 0.03 ? arr(GO, 0.85 + 0.25 * Math.sin(v * 900)) : red(p, n, lo || 0, e < 0.03 ? 0.7 : 1); };
      for (const s of [-1, 1]) { const N0 = []; for (let i = 0; i <= 9; i++) { const a = PI - s * i / 9 * 2.12, q = Math.sin(a), c = Math.cos(a); N0.push({ p: V3(0.1 * q, 0.666 + 0.012 * (0.5 - 0.5 * c), (c > 0 ? 0.094 : 0.1) * c), n: V3(q * 0.8, 0.7, c * 0.8).normalize() }); } const Y = [0.625, 0.59, 0.53, 0.45, 0.36, 0.26, 0.16, 0.085], X = [0.072, 0.075, 0.074, 0.071, 0.068, 0.066, 0.065, 0.066], P = Y.map((y, i) => F.x(s * X[i], y, tab([[0, 0.006], [0.27, 0.012], [0.35, 0.038], [0.42, 0.042], [0.5, 0.036], [0.62, 0.02], [0.66, 0.014]], y, 1))); Cw('cloth', bandOf(T.along(N0.concat(P)), w, 0.0036, 84, { us: [0, 0.03, 0.12, 0.3, 0.5, 0.7, 0.88, 0.97, 1], tile: [0.2, 0.2], col: (u, v, p) => sc(u, v, p, UPY) }));
        const f = (x, y) => { const a = s * (0.46 - 0.06 * y) + (0.5 - x) * w / mix(0.15, 0.27, y), q = SK.at(((a % TAU) + TAU) % TAU, 0.01 + 0.6 * y, 0), o = 0.008 + 0.012 * ksm(0, 0.3, y); return [q.p.x + Math.sin(a) * o, q.p.y, q.p.z + Math.cos(a) * o]; }; SK.put('cloth', T.sheet(f, { us: [0, 0.03, 0.12, 0.3, 0.5, 0.7, 0.88, 0.97, 1], nv: 40, th: 0.003, inner: 'full', tile: [0.2, 0.2], col: (x, y, p, n) => (y > 0.955 && y < 0.985 ? arr(GO) : sc(x, y, p, n, 0.1 * y)) }));
        const on = (x, y, o) => { const q = KC.at(f, x, y); return { p: q.p.addScaledVector(q.n, o), n: q.n }; }; { const q = on(0.5, 0.82, 0.004), r = T.lay(q.n); for (const [bw, bh, by] of [[0.011, 0.074, 0], [0.042, 0.011, 0.011]]) SK.put('cloth', T.solid(T.slab(bw, bh, 0.003, 0.0004), COL(0xc09a48), V3(0, by, 0.0015).applyQuaternion(r).add(q.p), r, 1)); for (const [x, y] of [[0, 0.04], [0, -0.04], [0.024, 0.011], [-0.024, 0.011]]) SK.put('cloth', T.solid(GG.dome, COL(0xc09a48), V3(x, y, 0.0015).applyQuaternion(r).add(q.p), r.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), PI / 2)), [0.0078, 0.003, 0.0078])); }
        for (let i = 0; i < 11; i++) { const q = on(0.05 + 0.9 * i / 10, 0.995, 0.002); SK.put('cloth', T.tube([q.p.clone(), q.p.clone().add(V3(0, -0.022, 0.002)), q.p.clone().add(V3(0.002 * Math.sin(i * 3), -0.045, 0.001))], 0.0026, i % 2 ? GO : arrC(GO, 0.75), 4, 4)); } } }
    // ---- the cross on its chain
    { const z = F.y(0, 0.43, 0.034).p.z, k = V3(0, 0.43, z), n = V3(0, 0.05, 1).normalize(), r = T.lay(n); for (const [w, h, y] of [[0.0125, 0.084, -0.012], [0.052, 0.0125, 0.004]]) C('iron', T.solid(T.slab(w, h, 0.007, 0.001, 0.002), SIL, k.clone().add(V3(0, y, 0)), r, 1)); for (const [x, y] of [[0, 0.03], [0, -0.054], [0.027, 0.004], [-0.027, 0.004]]) C('iron', T.solid(GG.ball, SIL, k.clone().add(V3(x, y, 0)), null, [0.0088, 0.0088, 0.005])); C('lacq', T.solid(GG.ball, COL(0x7a1c20), k.clone().add(V3(0, 0.004, 0.004)), null, [0.0064, 0.0064, 0.0045]));
      for (const s of [-1, 1]) { const P = [[0.0, 0.464], [0.022, 0.52], [0.044, 0.572], [0.062, 0.615], [0.078, 0.645]].map(([x, y]) => F.x(s * x, y, tab([[0.4, 0.034], [0.5, 0.036], [0.56, 0.0385], [0.6, 0.032], [0.65, 0.024]], y, 1))).concat([V3(s * 0.096, 0.678, 0.02), V3(s * 0.09, 0.685, -0.05)].map((p) => ({ p, n: V3(s * 0.7, 0.7, 0) }))), L = T.along(P); for (let i = 0; i < 32; i++) { const q = L(i / 31), d = L(Math.min(1, i / 31 + 0.01)).p.sub(L(Math.max(0, i / 31 - 0.01)).p).normalize(), R = T.lay(q.n, 0, d).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), i % 2 ? 1.2 : 0.2)); C('iron', T.solid(GG.ring(0.26, 8, 4), SIL, q.p, R, [0.0036, 0.0062, 0.0036])); } } }
    // ---- the sleeves: wide, white linen under them at the wrist
    { const f = bell(T, wh, { end: 0.575, w: 0.098, drop: 0.075 }); braid((m, g) => T.pair('E', m, g, T.W.arm), T, ringOf(f, 0.945, 0.0012, 50), 0.034, 72, GO, 0);
      const g = sleeveF(T, { end: 0.6, k: 0.5, R: [[0, 0.045, 0.048], [0.6, 0.044, 0.047], [0.93, 0.039, 0.044], [1, 0.034, 0.039]] }); T.pair('E', 'limb', T.sheet((u, v) => g(u, 0.55 + 0.45 * v), { nu: 22, nv: 16, closedU: true, th: 0.003, edges: { v0: false }, uv: (u, v) => armUV(0.6)(u, 0.55 + 0.45 * v), col: (u, v, p, n) => li(p, n, 0, 1) }), T.W.arm); T.pair('E', 'cloth', bandOf(T.along(ringOf(g, 0.965, 0.0015)), 0.024, 0.0024, 34, { tile: [0.1, 0.1], col: (u, v, p) => li(p, UPY, 0, 1.08) })); }
    // ---- the belt; the book, the flask of holy water, the beads
    { const W = trunkOf([[0, 0.125, 0.168, 0.147, 0.135], [0.5, 0.09, 0.163, 0.146, 0.128], [1, 0.05, 0.172, 0.15, 0.142]]); T.strap(B, girth(W, 0.09, 0.006), 0.042, 64, { c: HID }); { const q = W.y(0, 0.09, 0.014); T.buckle(B, q.p, q.n, 0.05, 0.052, 0, COL(0xb8944c)); } T.strap(B, [W.y(-0.06, 0.09, 0.013), W.y(-0.13, 0.08, 0.016), W.y(-0.16, 0.02, 0.022), W.y(-0.165, -0.07, 0.034), W.y(-0.165, -0.13, 0.04)], 0.026, 20, { c: HID });
      { const q = W.y(-1.05, -0.005, 0.034), n = V3(q.n.x, 0, q.n.z).normalize(), r = T.lay(n), at = (x, y, z) => V3(x, y, z).applyQuaternion(r).add(q.p); B('hide', T.solid(T.slab(0.09, 0.12, 0.04, 0.002, 0.006), COL(0x3a2030), at(0, -0.02, 0), r, 1)); B('cloth', T.solid(GG.box, COL(0xb8a888), at(0.004, -0.02, 0), r, [0.0885, 0.11, 0.031])); for (const x of [-1, 1]) for (const y of [-1, 1]) B('iron', T.solid(T.slab(0.019, 0.019, 0.045, 0.001, 0.003), COL(0xb8944c), at(x * 0.037, -0.02 + y * 0.051, 0), r, 1)); for (const [w, h, y] of [[0.007, 0.05, 0], [0.03, 0.007, 0.008]]) B('iron', T.solid(GG.box, COL(0xc8a458), at(0, -0.02 + y, 0.022), r, [w, h, 0.004])); B('hide', T.solid(GG.box, HD, at(0, 0.06, -0.008), r, [0.02, 0.07, 0.005])); }
      { const q = W.y(0.98, 0.0, 0.03), n = V3(q.n.x, 0, q.n.z).normalize(), r = T.lay(n), at = (x, y, z) => V3(x, y, z).applyQuaternion(r).add(q.p); B('iron', T.solid(GG.ball, SIL, at(0, -0.02, 0), r, [0.03, 0.034, 0.018])); B('iron', T.solid(GG.cyl, SIL, at(0, 0.02, 0), r, [0.009, 0.026, 0.009])); B('iron', T.solid(GG.ball, COL(0xb8944c), at(0, 0.038, 0), r, [0.0115, 0.009, 0.0115])); for (const [w, h] of [[0.006, 0.034], [0.024, 0.006]]) B('iron', T.solid(GG.box, COL(0xc8a458), at(0, -0.018, 0.0175), r, [w, h, 0.004])); B('iron', T.solid(GG.ring(0.12, 16, 4), STEEL, at(0, 0.055, -0.004), r, [0.014, 0.018, 0.012])); }
      { const a0 = W.y(1.35, 0.075, 0.014).p, a1 = W.y(1.85, 0.075, 0.014).p, P = []; for (let i = 0; i <= 6; i++) { const t = i / 6; P.push(a0.clone().lerp(a1, t).add(V3(0.045 * Math.sin(t * PI), -0.2 * Math.pow(Math.sin(t * PI), 0.8), 0))); } const c = new THREE.CatmullRomCurve3(P); for (let i = 0; i <= 26; i++) SK.put('lacq', T.solid(T.G.bead || (T.G.bead = new THREE.SphereGeometry(1, 7, 5)), i % 9 === 4 ? COL(0xb8944c) : COL(0x4a1c18), c.getPoint(i / 26), null, i % 9 === 4 ? 0.0082 : 0.0066)); const e = c.getPoint(0.5); for (const [w, h, y] of [[0.007, 0.05, -0.04], [0.03, 0.007, -0.031]]) SK.put('iron', T.solid(GG.box, SIL, e.clone().add(V3(0, y, 0)), [0, PI / 2, 0], [w, h, 0.005])); } }
    boots(T, { top: -0.24, c: COL(0x3c281c), n: 5 });
  };
  enlist('priest');
  Object.assign(AV.K1, { trousers, boots, pouch, girth, tab, together, SURF });
})();
