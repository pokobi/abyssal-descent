'use strict';
// ネオン街 (neon, the surface tier), on a framework of its own: a district of high buildings at night, buried in the light of its signs.
// Streets and alleys between blocks: some are towers, some low houses whose roofs are walked on (stairs up from the street). Across the
// district from wall to wall runs a railway on a viaduct, its deck as high as the roofs and joined to them by footbridges, stalls under
// its girders. A train with nobody in it runs through at set times; the crossing's bell and red lamps tell of it before it is there.
// Nobody has lived here for fifteen years: the current is still on, so some of the signs burn, over shops with their panes broken in,
// boards over the doors, weeds in the kerb and cars that stand where they were left. What is dead and what burns goes by place (live).
// All the light is painted into the vertex colours from the places of the signs and the shop fronts (K.light), so a street is as bright
// and as coloured as what hangs over it; a few of them are lights of the pool too, for what moves.
(function () {
  const LG = G.LevelGen, H = LG._, F = G.FieldGen, FB = F._, U = G.U;
  const NN = (G.Neon = {});
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const T0 = G.Backroom.T, MM = T0.MM, quad = T0.quad, tube = T0.tube;
  const noop = () => {};
  // a number from 0 to 1 by place (the field's dice are not thrown for looks)
  const hsh = (x, z, k) => { let h = Math.imul(Math.round(x * 97) | 0, 374761393) ^ Math.imul(Math.round(z * 89) | 0, 668265263) ^ Math.imul((k | 0) + 1, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  // (does the lamp, the sign, the tube at this place still burn? k: how many of a kind do)
  const live = (x, z, n, k) => hsh(x, z, 700 + n) < k;
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k], tin = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];

  // ================================================================ the look of the place
  G.Tex.BIOMES.neon = { name: 'ネオン街', stone: '#8d9096', stone2: '#7c7f86', floor: '#6a6c72', trim: '#9a9ca2', rock: '#55565c', wood: '#6e5844', fog: '#1a1626', fogD: 0.0075, hemiS: '#7a80b4', hemiG: '#4a3a4c', amb: 1.3, moon: '#b4bce6', moonI: 1.7, torch: '#ff9ad0', cloth: '#7a2440', accent: 'bones', outdoor: 'city', sky: ['#07060f', '#1a1230', '#4a2350'], sunDir: [-0.45, 0.62, -0.62], sunCol: [0.55, 0.6, 0.95], stars: false, mtnCol: 0x14121c, leaf: 0x2c4028, night: true };

  // ---------------------------------------------------------------- surfaces (baked on the GPU by gfx.js, X.tex). A front is eight by eight
  // windows to the tile; what of it gives light is a second picture made by the same lines (_e)
  const HEAD = `
float litAt(vec2 id, float s){ return hash12(id * 1.37 + s); }
vec3 lampC(float k){ return k < .42 ? vec3(1., .72, .42) : k < .72 ? vec3(1., .88, .68) : k < .9 ? vec3(.72, .86, 1.) : vec3(1., .55, .72); }
// a pane with a hole knocked in it: a star of dark round p
float hole(vec2 d, float k){ float a = atan(d.y, d.x); return smoothstep(.0, .012, .13 + .07 * sin(a * 5. + k * 31.) + .04 * sin(a * 11. + k * 57.) - length(d)); }
float bx(vec2 p, vec2 a, vec2 b, float e){ vec2 q = smoothstep(a - e, a + e, p) * (1. - smoothstep(b - e, b + e, p)); return q.x * q.y; }
`;
  const FRONT = {
    // flats: rendered concrete, a sash of two panes with curtains behind, a sill, the box of a cooler under some
    A: `
  vec2 q = uv * 8., id = floor(q), f = fract(q); float k1 = litAt(id, 1.), k2 = litAt(id, 7.), k3 = litAt(id, 13.);
  float n1 = fbm(uv, 5., 1.), n2 = fbm(uv, 40., 2.), n3 = vnoise(uv * 500., 500., 3.), run = fbmA(uv, vec2(60., 3.), 5.);
  float win = bx(f, vec2(.17, .30), vec2(.83, .80), .006), fr = bx(f, vec2(.145, .275), vec2(.855, .825), .006) - win, mid = bx(f, vec2(.488, .30), vec2(.512, .80), .004) * win, sill = bx(f, vec2(.12, .245), vec2(.88, .275), .004);
  float cool = step(.62, k3) * bx(f, vec2(.56, .06), vec2(.86, .22), .006), fan = cool * smoothstep(.075, .06, length((f - vec2(.66, .14)) * vec2(1., 1.)));
  float cur = smoothstep(.2, .9, sin(f.x * 90. + k2 * 30.) * .5 + .5), half_ = step(.5, k2) * step(f.x, .5) + step(k2, .25) * step(.5, f.x);
  vec3 wall = vec3(.60, .59, .60) * (.86 + n1 * .2 + (n2 - .5) * .12 + (n3 - .5) * .06) * (1. - smoothstep(.5, .85, run) * .22); wall *= 1. - .16 * smoothstep(.02, .0, min(f.y, 1. - f.y));
  vec3 gl = mix(vec3(.035, .045, .06), vec3(.09, .10, .13), smoothstep(.3, .8, f.y + f.x * .3)) + cur * half_ * vec3(.10, .09, .08);
  vec3 c = wall; c = mix(c, vec3(.32, .33, .35), clamp(fr + mid, 0., 1.)); c = mix(c, gl, win * (1. - mid)); c = mix(c, vec3(.52), sill); c = mix(c, vec3(.62, .62, .58) * (.8 + n1 * .3), cool); c = mix(c, vec3(.10), fan);
  { float bk = step(.52, litAt(id, 61.)) * win * hole((f - vec2(k2 < .5 ? .34 : .66, .48 + .16 * k3)) * vec2(1., .8), k1), bd = step(.86, litAt(id, 67.)) * win, pl = fract(f.y * 13. + .3 * sin(f.x * 3. + k2 * 9.)); c = mix(c, vec3(.008), bk); c = mix(c, vec3(.24, .17, .11) * (.55 + .5 * hash12(vec2(floor(f.y * 13.), id.x + id.y * 7.))) * smoothstep(.0, .12, pl), bd);
    float so = smoothstep(.0, .25, f.y) * smoothstep(.30, .22, f.y) * step(.17, f.x) * step(f.x, .83); c *= 1. - .30 * so * n1 - .34 * smoothstep(.46, .78, run) * (1. - win); c = mix(c, c * vec3(.74, .60, .44), smoothstep(.56, .72, n1 * .6 + n2 * .4) * (1. - win) * .7); }
  float on = step(.94, k1) * win * (1. - mid); vec3 e = lampC(k2) * on * (.55 + .45 * smoothstep(.3, .78, f.y)) * mix(1., .42 + .3 * cur, half_) * (.35 + .65 * k3);
  hh = .5 + fr * .12 + mid * .1 - win * .12 + sill * .2 + cool * .25 - fan * .1 + (n2 - .5) * .05; rr = mix(.9, .16, win * (1. - mid)); rr = mix(rr, .5, cool); mm = 0.; cc = c; ee = e;`,
    // offices: a curtain wall, dark glass between mullions, a spandrel at each floor; whole runs of a floor lit, tubes at the ceiling
    B: `
  vec2 q = uv * 8., id = floor(q), f = fract(q); float fl = litAt(vec2(floor(id.x / 3.), id.y), 21.), k1 = litAt(id, 3.), k2 = litAt(vec2(3., id.y), 5.);
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 30., 2.), n3 = vnoise(uv * 400., 400., 3.);
  float mx = min(fract(q.x * 2.), 1. - fract(q.x * 2.)), mul1 = smoothstep(.035, .025, mx), big = smoothstep(.03, .02, min(f.x, 1. - f.x)), sp = smoothstep(.235, .225, f.y), ledge = smoothstep(.02, .0, abs(f.y - .235));
  float pane = (1. - mul1) * (1. - sp);
  vec3 gl = mix(vec3(.03, .045, .07), vec3(.10, .12, .19), f.y * .7 + n1 * .3); vec3 c = mix(gl, vec3(.22, .23, .26), clamp(mul1 + big, 0., 1.)); c = mix(c, vec3(.16, .17, .20) * (.8 + n2 * .4), sp); c = mix(c, vec3(.34, .35, .38), ledge);
  { float gone = step(.90, litAt(vec2(floor(q.x * 2.), id.y), 71.)) * pane, bk = step(.80, litAt(vec2(floor(q.x * 2.), id.y), 73.)) * pane * hole(vec2(fract(q.x * 2.) - .5, (f.y - .6) * 1.6) * .5, k1); c = mix(c, vec3(.006), max(gone, bk)); c = mix(c, c * .6 + vec3(.05, .046, .038), pane * smoothstep(.4, .8, n2) * .55); }
  float on = step(.93, fl) * step(.5, k1) * pane; vec3 L = k2 < .5 ? vec3(.80, .92, 1.) : vec3(1., .86, .64);
  float tubeL = smoothstep(.04, .0, abs(f.y - .88)) * step(.1, f.x) * step(f.x, .9); float desk = smoothstep(.42, .30, f.y) * step(.4, vnoise(vec2(q.x * 5., id.y), 40., 9.));
  vec3 e = L * on * (.30 + .40 * smoothstep(.25, .95, f.y) + tubeL * 1.0) * (1. - desk * .75) * (.5 + .5 * k1);
  hh = .5 + mul1 * .2 + big * .1 + ledge * .15 + sp * .02 + (n3 - .5) * .004; rr = mix(.10 + n1 * .05, .45, clamp(sp + mul1 + big, 0., 1.)); mm = 0.; cc = c; ee = e;`,
    // the pleasure houses: small glazed tiles, a band of windows to each floor, most of them lit and coloured
    C: `
  vec2 q = uv * 8., id = floor(q), f = fract(q); float k1 = litAt(id, 41.), k2 = litAt(vec2(id.y, 2.), 45.), k3 = litAt(id, 47.);
  vec2 t = uv * vec2(8. * 14., 8. * 28.), ti = floor(t), tf = fract(t); float g = smoothstep(.0, .07, min(tf.x, 1. - tf.x)) * smoothstep(.0, .12, min(tf.y, 1. - tf.y)), tk = hash12(mod(ti, vec2(112., 224.)) + 3.);
  float n1 = fbm(uv, 5., 1.), n2 = fbm(uv, 26., 2.), run = fbmA(uv, vec2(50., 3.), 5.);
  float win = bx(f, vec2(.05, .34), vec2(.95, .84), .006), fr = bx(f, vec2(.02, .31), vec2(.98, .87), .006) - win, mid = clamp(bx(f, vec2(.34, .34), vec2(.36, .84), .004) + bx(f, vec2(.64, .34), vec2(.66, .84), .004), 0., 1.) * win;
  vec3 wall = mix(vec3(.30), vec3(.62, .60, .60) * (.82 + tk * .3), g) * (1. - smoothstep(.5, .85, run) * .25) * (.9 + n1 * .15);
  vec3 c = mix(wall, vec3(.20, .20, .22), clamp(fr + mid, 0., 1.)); c = mix(c, vec3(.05, .05, .07), win * (1. - mid));
  { float bk = step(.45, litAt(id, 61.)) * win * hole(f - vec2(.25 + .5 * k3, .58), k1), bd = step(.84, litAt(id, 67.)) * win, pl = fract(f.y * 12.); c = mix(c, vec3(.008), bk); c = mix(c, vec3(.24, .17, .11) * (.55 + .5 * hash12(vec2(floor(f.y * 12.), id.x + id.y * 7.))) * smoothstep(.0, .12, pl), bd); float off = smoothstep(.60, .63, n1 * .55 + n2 * .45) * (1. - win); c = mix(c, vec3(.20, .17, .14) * (.7 + n2 * .6), off * .85); c *= 1. - .34 * smoothstep(.46, .78, run) * (1. - win); }
  float on = step(.92, k1) * win * (1. - mid); vec3 L = k2 < .3 ? vec3(1., .42, .66) : k2 < .55 ? vec3(.66, .5, 1.) : k2 < .75 ? vec3(1., .66, .36) : vec3(.42, .82, 1.);
  float fig = smoothstep(.0, .02, .10 - length((f - vec2(.2 + k3 * .6, .60)) * vec2(1.3, 1.))) ; fig = max(fig, bx(f, vec2(.12 + k3 * .6, .34), vec2(.28 + k3 * .6, .55), .02));
  vec3 e = L * on * (.45 + .55 * f.y) * (.4 + .6 * k3) * (1. - .45 * fig) * (.86 + .14 * sin(f.x * 120.));
  hh = .5 + g * .06 * (1. - win) + fr * .12 + mid * .08 - win * .1; rr = mix(.34 + (1. - g) * .4 + n2 * .1, .14, win * (1. - mid)); mm = 0.; cc = c; ee = e;`,
  };
  const SURF = {
    // the road: tar and small stones, wet-dark patches worn smooth, old cracks filled with tar
    nnAsph: [1024, 0.7, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 12., 2.), n3 = vnoise(uv * 420., 420., 3.); vec3 v = voro(uv, 150., 4.); float st = smoothstep(.5, .12, v.x) * step(.35, v.z);
  vec2 w = uv + (vec2(fbm(uv, 6., 7.), fbm(uv, 6., 8.)) - .5) * .12; vec3 c1 = voro(w, 4., 9.); float cr = smoothstep(.012, .004, c1.y - c1.x) * smoothstep(.48, .6, fbm(uv, 4., 10.));
  float slick = smoothstep(.52, .66, n1 * .75 + n2 * .25);
  vec3 c = vec3(.37, .37, .385) * (.82 + n1 * .3 + (n2 - .5) * .16) + (v.z - .5) * .09 * st + (n3 - .5) * .06; c = mix(c, vec3(.13, .13, .14), cr * .9); c = mix(c, c * vec3(.76, .76, .80), slick);
  h = .4 + st * .22 * (1. - slick * .7) + (n3 - .5) * .10 - cr * .1; col = S(c); rough = mix(.86, .26, slick) - st * .05; rough = mix(rough, .4, cr); metal = 0.;
}`],
    // pavement: square slabs (0.5 m; the tile is 2 m), worn, dark joints, gum
    nnPave: [1024, 0.6, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 q = uv * 4., id = mod(floor(q), 4.), f = fract(q); float e = min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)), j = smoothstep(.022, .008, e), k = hash12(id + 3.);
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 30., 2.), n3 = vnoise(uv * 380., 380., 3.), gum = smoothstep(.10, .07, voro(uv, 9., 6.).x), wet = smoothstep(.55, .7, fbm(uv, 3., 8.));
  vec3 c = vec3(.50, .49, .49) * (.80 + k * .22 + (n1 - .5) * .2 + (n2 - .5) * .14 + (n3 - .5) * .08); c = mix(c, vec3(.16), j * .85); c = mix(c, c * .7, gum); c = mix(c, c * .93, wet);
  h = .55 - j * .3 + (n2 - .5) * .08 + (n3 - .5) * .05 + (k - .5) * .05; col = S(c); rough = mix(.80, .56, wet) + j * .1; metal = 0.;
}`],
    // concrete cast against boards of steel: the joints of the forms, the four holes, rain down it
    nnConc: [1024, 0.6, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  vec2 q = uv * vec2(2., 2.), f = fract(q); float e = min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)), j = smoothstep(.008, .003, e); vec2 b = abs(fract(q * 2. + .5) - .5); float ho = smoothstep(.034, .026, length(abs(f - .5) - .25));
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 24., 2.), n3 = vnoise(uv * 400., 400., 3.), run = fbmA(uv, vec2(40., 2.), 5.), pit = smoothstep(.16, .06, voro(uv, 70., 6.).x) * step(.5, voro(uv, 70., 6.).z);
  vec3 c = vec3(.56, .555, .56) * (.84 + n1 * .26 + (n2 - .5) * .14 + (n3 - .5) * .05); c = mix(c, c * vec3(.62, .60, .58), smoothstep(.5, .8, run) * .7); c = mix(c, vec3(.2), clamp(j * .6 + ho * .9 + pit * .4, 0., 1.));
  h = .5 - j * .15 - ho * .3 - pit * .15 + (n2 - .5) * .1; col = S(c); rough = .84 + (n1 - .5) * .1; metal = 0.;
}`],
    // painted steel: girders, doors, frames; rust at its seams (the vertex colour tints it)
    nnSteel: [512, 0.6, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 18., 2.), n3 = vnoise(uv * 256., 256., 3.), run = smoothstep(.55, .85, fbmA(uv, vec2(36., 3.), 6.)), chip = smoothstep(.70, .74, fbm(uv, 14., 5.) * .6 + n2 * .4);
  vec3 c = vec3(.78) * (.88 + n1 * .16 + (n3 - .5) * .04) * (1. - run * .16); c = mix(c, mix(vec3(.30, .17, .10), vec3(.42, .24, .13), n3), chip); c = mix(c, c * vec3(.86, .66, .5), run * .3);
  h = .5 + (n2 - .5) * .05 - chip * .12; col = S(c); rough = .46 + n1 * .16 + chip * .3; metal = .15 * (1. - chip);
}`],
    // the slats of a shutter (1 m a tile, ten slats), a dent here and there
    nnSlat: [512, 1.0, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float s = fract(uv.y * 10.), n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 20., 2.), run = smoothstep(.5, .8, fbmA(uv, vec2(30., 2.), 5.)), g = smoothstep(.0, .12, s) * smoothstep(1., .86, s);
  vec3 c = vec3(.72) * (.7 + g * .3) * (.86 + n1 * .2 + (n2 - .5) * .08) * (1. - run * .2);
  h = .3 + sin(s * 3.14159) * .4 + n1 * .1; col = S(c); rough = .5 + run * .2; metal = .2;
}`],
    // cloth of an awning (2 m a tile)
    nnCloth: [512, 0.6, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), a = sin(uv.x * 6.2831853 * 128.) * .5 + .5, b = sin(uv.y * 6.2831853 * 128.) * .5 + .5, run = smoothstep(.5, .8, fbmA(uv, vec2(20., 3.), 5.));
  vec3 c = vec3(.86) * (.86 + n1 * .2) * (.9 + a * b * .12) * (1. - run * .25); h = .5 + (a + b) * .1; col = S(c); rough = .92; metal = 0.;
}`],
    // moulded plastic and lacquered board: a fine grain, rubbed patches, dust that has run down (the vertex colour tints it)
    nnPlas: [512, 0.5, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 22., 2.), n3 = vnoise(uv * 256., 256., 3.), run = smoothstep(.5, .82, fbmA(uv, vec2(44., 3.), 5.)), rub = smoothstep(.62, .72, fbm(uv, 9., 8.));
  vec3 c = vec3(.90) * (.84 + n1 * .24 + (n2 - .5) * .12 + (n3 - .5) * .07) * (1. - run * .2); c = mix(c, c * 1.12 + .02, rub * .6);
  h = .5 + (n3 - .5) * .12 + (n2 - .5) * .06 - rub * .05; col = S(c); rough = .52 + run * .26 - rub * .14 + (n2 - .5) * .1; metal = 0.;
}`],
    // car paint and enamel: even, a film of street dust, dried drops, hair scratches
    nnGloss: [512, 0.35, `
void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){
  float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 16., 2.), n3 = vnoise(uv * 300., 300., 3.), film = smoothstep(.42, .75, n1 * .6 + n2 * .4), drop_ = smoothstep(.10, .05, voro(uv, 34., 6.).x) * step(.55, voro(uv, 34., 6.).z), scr = smoothstep(.80, .84, fbmA(uv, vec2(3., 90.), 7.));
  vec3 c = vec3(.94) * (.93 + n1 * .1 + (n3 - .5) * .03); c = mix(c, c * .86 + .03, film * .7); c = mix(c, c * .88, drop_ * .6);
  h = .5 + (n2 - .5) * .02 - scr * .05 + drop_ * .03; col = S(c); rough = .15 + film * .22 + drop_ * .2 + scr * .12; metal = .05;
}`],
  };
  for (const k in FRONT) {
    SURF['nnF' + k] = [1024, 0.8, HEAD + `void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){ float hh, rr, mm; vec3 cc, ee; ${FRONT[k]}\n h = hh; col = S(cc); rough = rr; metal = mm; }`];
    SURF['nnF' + k + '_e'] = [1024, 0.01, HEAD + `void mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){ float hh, rr, mm; vec3 cc, ee; ${FRONT[k]}\n h = .5; col = S(ee); rough = 1.; metal = 0.; }`];
  }
  const regSurf = () => { const X = G.GFX; if (X && X.EXSRC) for (const k in SURF) if (!X.EXSRC[k]) X.EXSRC[k] = SURF[k]; };
  regSurf();

  // ---------------------------------------------------------------- pictures drawn on a canvas (no dice: a fixed sequence)
  const GC = {}, gk = (k, f) => GC[k] || (GC[k] = f());
  const canvasTex = (wd, ht, draw, o) => {
    const c = document.createElement('canvas'); c.width = wd; c.height = ht; const g = c.getContext('2d'); draw(g, wd, ht);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (o && o.rep) t.repeat.set(1, 1); return t;
  };
  const prand = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // the signs' colours, as [the light it throws, the page's colour]
  const HUE = [[[1, 0.16, 0.34], '#ff2f62'], [[1, 0.36, 0.1], '#ff6a24'], [[1, 0.72, 0.22], '#ffc23c'], [[0.16, 0.95, 0.5], '#2cf08a'], [[0.12, 0.78, 1], '#22d0ff'], [[0.26, 0.4, 1], '#4a78ff'], [[0.7, 0.26, 1], '#b04cff'], [[1, 0.24, 0.78], '#ff44c8'], [[0.95, 0.93, 1], '#f2f0ff']];
  // The signs, one picture of 2048 by 2048: 32 wide ones (4 across, 512 by 128), 16 tall (128 by 512), 16 square (256 by 256). What is
  // written on them is plain English (oddscript.js) and shapes. [hue, st, a shape before the letters]; st: 0 a lit panel with dark
  // letters, 1 letters in tube on a dark board, 2 a coloured panel with pale letters
  const WIDE = [[1, 0, 'cup'], [0, 2, ''], [6, 2, 'star'], [1, 1, ''], [3, 0, 'drop'], [2, 0, ''], [4, 0, 'bolt'], [7, 1, 'ring'], [2, 1, 'cup'], [8, 0, ''], [5, 2, ''], [0, 1, 'drop'], [7, 1, ''], [4, 1, 'star'], [6, 1, ''], [0, 1, 'cup'], [3, 1, ''], [2, 1, 'star'], [6, 1, 'ring'], [8, 0, 'gate'], [5, 0, ''], [1, 2, 'ring'], [3, 2, ''], [8, 0, 'bolt'], [7, 1, 'star'], [0, 1, ''], [3, 2, 'ring'], [2, 0, 'cup'], [7, 0, ''], [4, 2, 'bolt'], [4, 0, ''], [8, 1, '']];
  const TALL = [[0, 2], [3, 1], [7, 1], [2, 0], [4, 1], [1, 1], [0, 0], [8, 0], [5, 2], [4, 0], [0, 2], [8, 0], [2, 2], [6, 1], [5, 0], [7, 1]];
  const SQH = [0, 4, 2, 7, 3, 6, 1, 5, 7, 0, 4, 2, 6, 3, 8, 1];
  const signTex = () => canvasTex(2048, 2048, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 2048); const r = prand(77);
    const board = (x, y, w, h, hue, st) => {
      const c = HUE[hue][1]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      if (st === 1) { g.fillStyle = '#0b0a10'; g.fillRect(x, y, w, h); g.strokeStyle = c; g.lineWidth = 5; g.shadowColor = c; g.shadowBlur = 16; for (let i = 0; i < 2; i++) g.strokeRect(x + 11, y + 11, w - 22, h - 22); }
      else { const q = g.createLinearGradient(x, y, x + (h > w ? w : 0), y + (h > w ? 0 : h)); const a = st === 0 ? '#fff6e4' : c, b = st === 0 ? '#d8cdb8' : c; q.addColorStop(0, b); q.addColorStop(0.5, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < 3; i++) g.fillRect(x + r() * w, y, 2 + r() * 3, h); g.strokeStyle = st === 0 ? c : '#fff4e0'; g.lineWidth = 7; g.strokeRect(x + 9, y + 9, w - 18, h - 18); }
    };
    // (a board's years: soot and rust run down it, its edges eaten, a length of its tube dead or a hole in its face)
    const aged = (x, y, w, h, st, i) => {
      const q = prand(907 + i * 131 + st * 17); g.shadowBlur = 0; g.globalAlpha = 1; for (let k = 0; k < 5 + w * h / 9000; k++) { const u = x + q() * w, L = h * (0.25 + q() * 0.75), t = g.createLinearGradient(0, y, 0, y + L); t.addColorStop(0, q() < 0.4 ? 'rgba(70,36,16,.5)' : 'rgba(16,13,10,.5)'); t.addColorStop(1, 'rgba(16,13,10,0)'); g.fillStyle = t; g.fillRect(u, y, 3 + q() * 22, L); }
      for (let k = 0; k < 26; k++) { const e = Math.floor(q() * 4), u = e < 2 ? q() * w : e === 2 ? 0 : w, v = e < 2 ? e * h : q() * h; g.fillStyle = `rgba(${q() < 0.5 ? '66,36,18' : '14,12,10'},${0.3 + q() * 0.5})`; g.beginPath(); g.ellipse(x + u, y + v, 5 + q() * 26, 4 + q() * 13, q() * 3, 0, 7); g.fill(); }
      if (st === 1) { if (i % 3 !== 1) { const n = 0.24 + q() * 0.2, u = 0.12 + q() * (0.7 - n); g.fillStyle = 'rgba(6,5,8,.84)'; if (w > h) g.fillRect(x + u * w, y + 16, n * w, h - 32); else g.fillRect(x + 16, y + u * h, w - 32, n * h); } }
      else { g.fillStyle = 'rgba(58,48,34,.30)'; g.fillRect(x, y, w, h); if (i % 2) { const cx = x + w * (q() < 0.5 ? 0.06 + q() * 0.14 : 0.80 + q() * 0.14), cy = y + h * (0.2 + q() * 0.6), R = Math.min(w, h) * (0.24 + q() * 0.2); g.fillStyle = '#07060a'; g.beginPath(); for (let k = 0; k < 13; k++) { const a = k / 13 * 6.283, d = R * (0.55 + q() * 0.8); g.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); } g.closePath(); g.fill(); g.strokeStyle = 'rgba(20,16,14,.8)'; g.lineWidth = 2; for (let k = 0; k < 5; k++) { const a = q() * 6.283, L = R * (1.4 + q()); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L); g.stroke(); } } }
    };
    // (ink: the line drawn by fn(colour, its weight) as tube lit from within, or as plain paint)
    const ink = (hue, st, fn) => { const c = HUE[hue][1]; if (st === 1) { g.shadowColor = c; g.shadowBlur = 22; fn(c, 0.15); fn(c, 0.15); g.shadowBlur = 0; fn('#fff', 0.045); } else { g.shadowBlur = 0; fn(st === 0 ? (hue === 8 || hue === 2 ? '#24202a' : c) : '#fffaf0', 0.17); } };
    WIDE.forEach(([hue, st, mk], i) => { const x = (i % 4) * 512, y = Math.floor(i / 4) * 128, n = 3 + (i * 5 + 1) % 4, a = mk ? 46 : 0; board(x, y, 512, 128, hue, st); if (mk) ink(hue, st, (c, w) => { g.save(); g.translate(x + 74, y + 64); if (w < 0.1) g.scale(0.99, 0.99); G.Odd.mark(g, mk, 0, 0, w < 0.1 ? 56 : 62, c); g.restore(); }); ink(hue, st, (c, w) => G.Odd.text(g, 'wide' + i, x + 256 + a, y + 64, 66, { n, col: c, w, max: mk ? 330 : 430 })); aged(x, y, 512, 128, st, i); g.restore(); });
    TALL.forEach(([hue, st], i) => { const x = i * 128, y = 1024; board(x, y, 128, 512, hue, st); ink(hue, st, (c, w) => G.Odd.text(g, 'tall' + i, x + 64, y + 256, 84, { n: 2 + (i * 3) % 4, col: c, w, down: true, max: 430 })); aged(x, y, 128, 512, st, i + 40); g.restore(); });
    // the square ones: things drawn in tube
    for (let i = 0; i < 16; i++) {
      const x = (i % 8) * 256, y = 1536 + Math.floor(i / 8) * 256, hue = SQH[i], c = HUE[hue][1]; board(x, y, 256, 256, hue, 1); g.translate(x + 128, y + 128); g.lineCap = g.lineJoin = 'round';
      const P = [() => { g.moveTo(-70, 0); g.quadraticCurveTo(-10, -62, 52, -6); g.lineTo(82, -36); g.lineTo(76, 6); g.lineTo(84, 40); g.lineTo(52, 8); g.quadraticCurveTo(-10, 60, -70, 0); g.moveTo(-34, -10); g.arc(-38, -10, 5, 0, 7); },
        () => { g.moveTo(-60, -50); g.lineTo(60, -50); g.lineTo(0, 16); g.closePath(); g.moveTo(0, 16); g.lineTo(0, 66); g.moveTo(-36, 68); g.lineTo(36, 68); g.moveTo(-34, -22); g.lineTo(34, -22); },
        () => { g.moveTo(-50, -20); g.lineTo(-42, 52); g.lineTo(34, 52); g.lineTo(42, -20); g.closePath(); g.moveTo(41, -8); g.quadraticCurveTo(78, -6, 62, 24); g.quadraticCurveTo(54, 36, 37, 34); for (const u of [-24, 0, 24]) { g.moveTo(u, -36); g.quadraticCurveTo(u + 12, -50, u, -62); g.quadraticCurveTo(u - 10, -72, u, -84); } },
        () => { g.moveTo(0, 62); g.bezierCurveTo(-104, -10, -58, -82, 0, -34); g.bezierCurveTo(58, -82, 104, -10, 0, 62); },
        () => { for (let k = 0; k <= 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? 32 : 78; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } },
        () => { g.arc(0, 0, 70, 0.6, 5.2); g.quadraticCurveTo(-44, 0, 58, 40); },
        () => { g.moveTo(16, -84); g.lineTo(-42, 10); g.lineTo(-4, 10); g.lineTo(-20, 84); g.lineTo(46, -18); g.lineTo(6, -18); g.closePath(); },
        () => { g.moveTo(-76, 0); g.lineTo(60, 0); g.moveTo(16, -50); g.lineTo(68, 0); g.lineTo(16, 50); g.moveTo(-76, -34); g.lineTo(-20, -34); g.moveTo(-76, 34); g.lineTo(-20, 34); }][i % 8];
      for (const [lw, sc, bl] of [[11, c, 24], [11, c, 24], [4, '#fff', 0]]) { g.beginPath(); g.shadowColor = c; g.shadowBlur = bl; g.strokeStyle = sc; g.lineWidth = lw; P(); g.stroke(); }
      aged(-128, -128, 256, 256, 1, i + 70); g.restore();
    }
  });
  const cellW = (i) => [(i % 4) / 4, 1 - (Math.floor(i / 4) + 1) / 16, (i % 4 + 1) / 4, 1 - Math.floor(i / 4) / 16], cellT = (i) => [i / 16, 0.25, (i + 1) / 16, 0.5], cellQ = (i) => [(i % 8) / 8, 0.125 * (1 - Math.floor(i / 8)), (i % 8 + 1) / 8, 0.125 * (2 - Math.floor(i / 8))];

  // The shop fronts (8 of them, 4 by 2, each 4 m by 3.3): the picture, and (glow) only what of it gives light. What the light of each is: SHOPS
  const SHOPS = [{ c: [0.9, 0.95, 1], k: 0.55 }, { c: [1, 0.62, 0.26], k: 0.4 }, { c: [0.85, 0.3, 1], k: 0.5 }, { c: [1, 0.2, 0.4], k: 0.4 }, { c: [0.7, 1, 0.82], k: 0.45 }, { c: [1, 0.86, 0.66], k: 0.35 }, { c: [1, 0.84, 0.72], k: 0.35 }, { c: [0.3, 0.8, 1], k: 0.45 }];
  // what fifteen years left of a shop's window (g: its square of 512): the shelves cleared out, the colours gone, filth on the glass, the pane
  // knocked in, a notice taped to it. In the picture of its light most of it is dark: one lamp of it still burns, or none
  function left(g, i, glow) {
    const r = prand(6151 + i * 419), R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    if (glow) { R(0, 0, 512, 512, 'rgba(0,0,0,.72)'); const u = 110 + r() * 300, q = g.createRadialGradient(u, 120, 20, u, 170, 330); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.92)'); g.fillStyle = q; g.fillRect(0, 0, 512, 512); }
    else { g.globalCompositeOperation = 'saturation'; R(0, 0, 512, 512, 'rgba(120,120,120,.62)'); g.globalCompositeOperation = 'multiply'; R(0, 0, 512, 512, '#77705f'); g.globalCompositeOperation = 'source-over'; }
    for (let k = 0; k < (i === 0 || i === 4 ? 26 : i === 7 ? 9 : 6); k++) { const w = 40 + r() * 110; R(r() * 480, 70 + Math.floor(r() * 6) * 64, w, 30 + r() * 46, glow ? 'rgba(0,0,0,.8)' : `rgba(${14 + r() * 12 | 0},${13 + r() * 9 | 0},12,.9)`); }   // (gaps on the shelves)
    if (!glow) for (let k = 0; k < 26; k++) { const w = 10 + r() * 46; g.save(); g.translate(r() * 512, 452 - r() * 26); g.rotate((r() - 0.5) * 1.6); R(-w / 2, -6, w, 6 + r() * 14, `rgb(${40 + r() * 50 | 0},${34 + r() * 40 | 0},${26 + r() * 30 | 0})`); g.restore(); }   // (what fell lies at the foot of it)
    if (!glow) { const q = g.createLinearGradient(0, 512, 0, 180); q.addColorStop(0, 'rgba(66,58,44,.85)'); q.addColorStop(0.4, 'rgba(74,68,54,.42)'); q.addColorStop(1, 'rgba(74,68,54,.16)'); g.fillStyle = q; g.fillRect(0, 0, 512, 512); for (let k = 0; k < 22; k++) { const x = r() * 512, L = 120 + r() * 380, t = g.createLinearGradient(0, 0, 0, L); t.addColorStop(0, 'rgba(30,25,17,.42)'); t.addColorStop(1, 'rgba(30,25,17,0)'); g.fillStyle = t; g.fillRect(x, 0, 4 + r() * 26, L); } }
    // (the pane: one or two holes with teeth of glass round them, and the cracks that run from them)
    for (let n = 0; n < 1 + i % 2; n++) {
      const cx = 90 + r() * 330, cy = 160 + r() * 210, A = 50 + r() * 75, P = []; for (let k = 0; k < 19; k++) { const a = k / 19 * 6.283, d = A * (k % 2 ? 0.62 + r() * 0.3 : 1 + r() * 0.65); P.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d * 1.15]); }
      g.fillStyle = glow ? '#000' : '#08070a'; g.beginPath(); P.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); g.fill(); if (glow) continue; g.strokeStyle = 'rgba(186,200,196,.55)'; g.lineWidth = 2.5; g.stroke(); g.lineWidth = 1.4; for (let k = 0; k < 11; k++) { let [x, y] = P[Math.floor(r() * 19)]; let a = Math.atan2(y - cy, x - cx); g.strokeStyle = `rgba(190,204,200,${0.25 + r() * 0.4})`; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { a += (r() - 0.5) * 0.7; x += Math.cos(a) * 34; y += Math.sin(a) * 34; g.lineTo(x, y); } g.stroke(); }
    }
    { const t = ['CLOSED', 'NO ENTRY', 'KEEP OUT', 'CLOSED', 'SOLD OUT', 'MOVED', 'CLOSED', 'NO POWER'][i], x = 70 + r() * 330, y = 210 + r() * 80; g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 0.3); R(-46, -32, 92, 64, glow ? '#000' : '#a89d80'); if (!glow) { R(-46, 18, 92, 14, 'rgba(60,46,26,.35)'); G.Odd.text(g, t, 0, -4, 20, { n: t.length, col: '#3a1c16', max: 80 }); } g.restore(); }
  }
  const shopTex = (glow) => canvasTex(2048, 1024, (g) => {
    const r = prand(4711); g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 1024);
    const dim = (s) => (glow ? '#000' : s), R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
    const goods = (x, y, w, h, n, l) => { for (let k = 0; k < n; k++) { const sy = y + k * h / n, sh = h / n; R(x, sy + sh - 5, w, 5, dim('#77777c')); for (let u = x + 2; u < x + w - 8;) { const bw = 7 + r() * 13, bh = sh * (0.45 + r() * 0.4); R(u, sy + sh - 5 - bh, bw - 1.5, bh, hsl(r() * 360, 24 + r() * 44, l * (0.42 + r() * 0.8))); u += bw; } } };
    for (let i = 0; i < 8; i++) {
      const X = (i % 4) * 512, Y = Math.floor(i / 4) * 512, W = 512, HH = 512; g.save(); g.beginPath(); g.rect(X, Y, W, HH); g.clip(); g.translate(X, Y);
      const frame = (c) => { for (const x of [0, 166, 338, 498]) R(x, 0, 14, 512, dim(c)); R(0, 0, 512, 14, dim(c)); R(0, 470, 512, 42, dim(c)); };
      const room = (a, b) => { const q = g.createLinearGradient(0, 0, 0, 512); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, 512, 512); };
      if (i === 0) { room('#f2f7ff', '#9aa6b4'); for (let k = 0; k < 6; k++) R(30 + k * 80, 30 + k % 2 * 8, 60, 9, '#ffffff'); goods(16, 120, 150, 340, 5, 46); goods(182, 170, 156, 290, 4, 50); goods(354, 120, 144, 340, 5, 46); frame('#4a4e56'); R(166, 14, 14, 456, dim('#5a5e66')); }
      if (i === 1) { room('#ffcf86', '#6a3a18'); R(0, 300, 512, 14, '#8a5426'); for (let k = 0; k < 5; k++) { R(40 + k * 96, 330, 44, 12, '#3a2416'); R(58 + k * 96, 342, 8, 128, '#2a1a10'); } for (let k = 0; k < 9; k++) R(24 + k * 54, 150, 34, 60, k % 2 ? '#f4e6c4' : '#e8d4a0'); for (let k = 0; k < 6; k++) { const x = 6 + k * 84; R(x, 14, 80, 118, glow ? '#5a1408' : '#a22a18'); G.Odd.text(g, 'NOODLE'[k], x + 40, 74, 54, { n: 1, col: glow ? '#a08a60' : '#f6ead0', w: 0.14 }); } R(0, 470, 512, 42, dim('#3a2618')); R(0, 0, 12, 512, dim('#4a3020')); R(500, 0, 12, 512, dim('#4a3020')); }
      if (i === 2) { room('#3a1260', '#160828'); for (let k = 0; k < 5; k++) { const x = 24 + k * 96, c = hsl(260 + k * 32, 95, 62); R(x, 170, 78, 290, '#120a1c'); R(x + 9, 200, 60, 74, c); R(x + 9, 184, 60, 9, '#ffffff'); for (let u = 0; u < 14; u++) R(x + 12 + r() * 50, 204 + r() * 62, 6, 5, hsl(r() * 360, 95, 72)); R(x + 6, 296, 66, 10, hsl(r() * 360, 90, 60)); for (let u = 0; u < 4; u++) R(x + 14 + u * 14, 288, 7, 6, hsl(u * 90, 95, 65)); } for (let k = 0; k < 24; k++) R(k * 22, 60 + Math.sin(k) * 10, 10, 10, hsl(k * 40, 95, 65)); frame('#2a2034'); }
      if (i === 3) { R(0, 0, 512, 512, dim('#241a22')); for (let k = 0; k < 9; k++) R(0, k * 58, 512, 3, dim('#120c12')); R(180, 110, 152, 402, dim('#5a1826')); R(192, 122, 128, 380, dim('#7a2434')); R(226, 170, 60, 76, '#ffb060'); R(300, 320, 10, 50, dim('#c8a860')); g.strokeStyle = '#ff3a66'; g.lineWidth = 7; g.shadowColor = '#ff3a66'; g.shadowBlur = 18; g.beginPath(); g.arc(80, 200, 44, 0, 7); g.moveTo(400, 150); g.lineTo(460, 150); g.lineTo(430, 190); g.closePath(); g.moveTo(430, 190); g.lineTo(430, 236); g.stroke(); g.shadowBlur = 0; }
      if (i === 4) { room('#eafff2', '#8ab49a'); goods(16, 60, 482, 400, 7, 52); R(0, 30, 512, 22, '#ffffff'); for (let k = 0; k < 5; k++) { R(30 + k * 100, 300, 70, 46, k % 2 ? '#ffe03a' : '#ff4a4a'); R(40 + k * 100, 316, 48, 12, '#ffffff'); } R(0, 470, 512, 42, dim('#6a6e6c')); R(0, 0, 12, 512, dim('#7a807c')); R(500, 0, 12, 512, dim('#7a807c')); }
      // (a coffee house: shelves of cups, lamps on cords over a counter, chairs at round tables, a plant in the window)
      if (i === 5) {
        room('#ffdfae', '#6a4e36'); for (let y = 60; y < 250; y += 62) { R(180, y + 44, 300, 7, dim('#5a3a22')); for (let x = 188; x < 470; x += 15 + r() * 10) { const h = 14 + r() * 22; R(x, y + 44 - h, 10 + r() * 5, h, hsl(18 + r() * 40, 30 + r() * 40, 26 + r() * 48)); } }
        R(0, 388, 512, 90, '#4a3626'); R(170, 286, 342, 14, '#8a6038'); R(180, 300, 322, 90, '#5e3e26'); for (let x = 190; x < 500; x += 26) R(x, 304, 3, 84, '#472c1a'); R(390, 236, 56, 50, dim('#9aa0a6')); R(398, 246, 40, 16, dim('#3a3e44'));
        for (const [x, y] of [[60, 120], [150, 92], [260, 110], [360, 96], [450, 118]]) { R(x - 1, 0, 2, y, dim('#201812')); g.fillStyle = dim('#2c2620'); g.beginPath(); g.arc(x, y + 14, 20, Math.PI, 0); g.fill(); g.fillStyle = '#fff2c8'; g.beginPath(); g.ellipse(x, y + 15, 17, 7, 0, 0, 7); g.fill(); const q = g.createRadialGradient(x, y + 20, 4, x, y + 20, 90); q.addColorStop(0, 'rgba(255,226,160,.5)'); q.addColorStop(1, 'rgba(255,226,160,0)'); g.fillStyle = q; g.fillRect(x - 90, y - 60, 180, 180); }
        for (const x of [70, 200]) { R(x - 34, 384, 68, 7, '#7a5232'); R(x - 3, 390, 6, 74, '#2a1e16'); for (const s of [-1, 1]) { const u = x + s * 52; R(u - 13, 404, 26, 6, '#3a281a'); R(u + s * 11 - 2, 352, 4, 56, '#3a281a'); R(u - 12, 410, 3, 54, '#3a281a'); R(u + 9, 410, 3, 54, '#3a281a'); } R(x - 8, 374, 10, 10, '#f0e8da'); }
        R(428, 410, 48, 54, dim('#8a8f92')); for (let k = 0; k < 46; k++) { const a = -Math.PI / 2 + (r() - 0.5) * 2.7, d = 40 + r() * 92, x = 452 + Math.cos(a) * d, y = 408 + Math.sin(a) * d; g.strokeStyle = hsl(96 + r() * 36, 34, glow ? 8 : 18 + r() * 18); g.lineWidth = 4 + r() * 5; g.beginPath(); g.moveTo(452, 412); g.quadraticCurveTo((452 + x) / 2 + (r() - 0.5) * 18, (408 + y) / 2 - 16, x, y); g.stroke(); }
        frame('#26282e'); R(246, 14, 8, 456, dim('#26282e'));
      }
      // (a tailor's: three figures dressed for the window, a rail of coats behind them, spots over each)
      if (i === 6) {
        room('#f6e2d2', '#8a7064'); R(0, 400, 512, 74, '#6e564a'); R(20, 196, 472, 5, dim('#8a8a90')); for (let x = 24; x < 486;) { const w0 = 9 + r() * 9; R(x, 200, w0 - 1, 110 + r() * 46, hsl(r() * 360, 14 + r() * 34, 20 + r() * 30)); x += w0; }
        for (let k = 0; k < 3; k++) {
          const x = 92 + k * 164, h = [352, 214, 28][k], c = hsl(h, 46, 36), c2 = hsl(h, 46, 25), q = g.createRadialGradient(x, 150, 10, x, 230, 210); q.addColorStop(0, 'rgba(255,246,228,.66)'); q.addColorStop(1, 'rgba(255,246,228,0)'); g.fillStyle = q; g.fillRect(x - 84, 20, 168, 440); R(x - 15, 14, 30, 13, '#ffffff'); R(x - 42, 448, 84, 12, dim('#d8d0c6'));
          const sh = (f, pts) => { g.fillStyle = f; g.beginPath(); pts.forEach((p, u) => (u ? g.quadraticCurveTo(p[0] + x, p[1], p[2] + x, p[3]) : g.moveTo(p[0] + x, p[1]))); g.closePath(); g.fill(); };
          for (const s of [-1, 1]) { R(x + s * 10 - 5, 356, 10, 92, '#d9c9ba'); sh(c2, [[s * 26, 172], [s * 42, 190, s * 40, 292], [s * 34, 298, s * 30, 290], [s * 30, 210, s * 22, 190]]); }
          sh(c, [[-28, 170], [0, 160, 28, 170], [25, 210, 20, 236], [30, 300, 38, 366], [0, 378, -38, 366], [-30, 300, -20, 236], [-25, 210, -28, 170]]); sh(c2, [[2, 166], [6, 240, 4, 372], [18, 372, 24, 368], [16, 260, 12, 166]]); R(x - 21, 230, 42, 7, dim('#2a2220')); R(x - 6, 146, 12, 20, '#d9c9ba'); g.fillStyle = '#e4d6c8'; g.beginPath(); g.ellipse(x, 132, 14, 19, 0, 0, 7); g.fill();
        }
        frame('#a89c90');
      }
      if (i === 7) { room('#0c2c44', '#07141e'); for (let k = 0; k < 6; k++) for (let j = 0; j < 4; j++) { const x = 26 + k * 78, y = 60 + j * 98; R(x, y, 66, 54, '#05080c'); R(x + 4, y + 4, 58, 46, hsl(180 + r() * 120, 85, 40 + r() * 25)); R(x + 4, y + 26 + r() * 8, 58, 8, hsl(r() * 360, 80, 60)); R(x, y + 66, 66, 5, dim('#5a6470')); } frame('#3a4048'); }
      if (i === 0 || i === 4) R(0, 0, 512, 512, 'rgba(10,14,22,.42)'); { const q = g.createLinearGradient(0, 0, 0, 512); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.55, 'rgba(0,0,0,.08)'); q.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = q; g.fillRect(0, 0, 512, 512); }
      left(g, i, glow); g.restore();
    }
  });
  const cellS = (i) => [(i % 4) / 4 + 0.0006, i < 4 ? 0.5 : 0, (i % 4 + 1) / 4 - 0.0006, i < 4 ? 1 : 0.5];
  // the big screens: bands and shapes of light that run over them (4 pictures, one over the other: the page moves up by a fourth)
  const screenTex = () => canvasTex(512, 1024, (g) => {
    const r = prand(991);
    for (let p = 0; p < 4; p++) { const y0 = p * 256, q = g.createLinearGradient(0, y0, 512, y0 + 256), hs = [[300, 200], [190, 260], [20, 330], [160, 210]][p]; q.addColorStop(0, `hsl(${hs[0]},90%,46%)`); q.addColorStop(1, `hsl(${hs[1]},90%,34%)`); g.fillStyle = q; g.fillRect(0, y0, 512, 256); g.save(); g.beginPath(); g.rect(0, y0, 512, 256); g.clip();
      for (let k = 0; k < 7; k++) { g.fillStyle = `hsla(${hs[k % 2] + 40 * r()},95%,${60 + r() * 30}%,.55)`; g.beginPath(); g.arc(r() * 512, y0 + r() * 256, 16 + r() * 60, 0, 7); g.fill(); }
      G.Odd.mark(g, ['ring', 'star', 'drop', 'bolt'][p], 256, y0 + 82, 104, '#fff'); G.Odd.text(g, 'screen' + p, 256, y0 + 190, 58, { n: 3 + p % 3, col: '#fff', w: 0.14, max: 260 }); g.restore(); }
    // (what still works of them: whole blocks dead, bands torn sideways, one picture all but gone)
    for (let p = 0; p < 4; p++) { const y0 = p * 256; for (let k = 0; k < 7; k++) { const y = y0 + Math.floor(r() * 15) * 16, h = 8 + r() * 22; g.drawImage(g.canvas, 0, y, 512, h, (r() - 0.5) * 150, y, 512, h); } for (let k = 0; k < [13, 9, 24, 11][p]; k++) { g.fillStyle = r() < 0.9 ? '#050409' : '#1c3a8a'; g.fillRect(Math.floor(r() * 8) * 64, y0 + Math.floor(r() * 8) * 32, 64 * (1 + Math.floor(r() * 2)), 32 * (1 + Math.floor(r() * 2))); } }
    g.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < 1024; y += 4) g.fillRect(0, y, 512, 1.4); for (let x = 0; x < 512; x += 4) g.fillRect(x, 0, 1.2, 1024);
  });
  // what is seen through a window of the train (left half) and of its doors (right half): a lit ceiling, straps, a bench, the far windows; nobody
  const carTex = () => canvasTex(512, 256, (g) => {
    const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, back = (x, w) => { const q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, '#fbfaf0'); q.addColorStop(0.3, '#dfe2dc'); q.addColorStop(1, '#9fa6a6'); g.fillStyle = q; g.fillRect(x, 0, w, 256); R(x, 0, w, 10, '#ffffff'); R(x, 22, w, 7, '#b9bfbf'); };
    back(0, 256); for (const x of [14, 138]) { R(x, 76, 104, 84, '#8c9494'); R(x + 5, 81, 94, 74, '#141c2c'); for (let k = 0; k < 7; k++) R(x + 9 + (k * 37) % 84, 90 + (k * 23) % 54, 5, 7, ['#ffcf80', '#ff6aa0', '#7ad8ff'][k % 3]); }
    R(0, 178, 256, 46, '#2f6a78'); for (let x = 0; x < 256; x += 32) R(x, 178, 2, 46, '#204c58'); R(0, 222, 256, 34, '#3a7c8a'); R(0, 172, 256, 7, '#c8cccc'); R(124, 0, 6, 256, '#d8dcdc'); R(0, 40, 256, 4, '#c2c8c8');
    for (let x = 18; x < 256; x += 30) { R(x, 42, 3, 22, '#e8e4d4'); g.strokeStyle = '#f6f2e4'; g.lineWidth = 3.5; g.beginPath(); g.arc(x + 1.5, 72, 8, 0, 7); g.stroke(); }
    back(256, 256); R(276, 46, 90, 210, '#aeb6b6'); R(384, 46, 108, 210, '#aeb6b6'); R(292, 66, 60, 108, '#141c2c'); R(402, 66, 72, 108, '#141c2c'); for (let k = 0; k < 6; k++) R(300 + (k * 53) % 160, 80 + (k * 31) % 80, 5, 8, ['#ffcf80', '#7ad8ff', '#ff6aa0'][k % 3]); R(370, 0, 7, 256, '#dfe3e3');
    const q = g.createLinearGradient(0, 0, 512, 256); for (const [a, c] of [[0, 0], [0.18, 0.16], [0.24, 0], [0.6, 0], [0.7, 0.14], [0.76, 0]]) q.addColorStop(a, `rgba(190,215,255,${c})`); g.fillStyle = q; g.fillRect(0, 0, 512, 256);
  });
  const haloTex = () => canvasTex(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.25, 'rgba(255,255,255,.46)'); q.addColorStop(0.6, 'rgba(255,255,255,.12)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });

  // ---------------------------------------------------------------- materials (made once, kept in the field's table of materials)
  // bills of paper, 4 by 4: a faded ground, a broad mark, lines of the signs' script, creases, a corner gone or a strip torn off
  const billTex = () => canvasTex(1024, 1024, (g) => {
    const GR = ['#c9bea4', '#b8524a', '#3f6f8c', '#c79a3a', '#a9b3ae', '#6b4f86', '#4d8268', '#cfc7b6'], INK = ['#2a2420', '#f0e4cc', '#efe6d2', '#33241c', '#8c2f2c', '#f0dfc0', '#f2ead6', '#2f4f6e'], KD = ['star', 'bolt', 'cup', 'drop', 'ring', 'gate', 'cross', 'up'];
    for (let i = 0; i < 16; i++) {
      const x = (i % 4) * 256, y = (i >> 2) * 256, k = (n) => hsh(i * 3.7, n * 1.9, 741), q = (i * 5 + (i >> 3)) % 8, ink = INK[q]; g.save(); g.beginPath(); g.rect(x, y, 256, 256); g.clip(); g.translate(x, y); g.fillStyle = GR[q]; g.fillRect(0, 0, 256, 256);
      if (i % 3 === 1) { g.fillStyle = ink; g.fillRect(0, 0, 256, 74); G.Odd.text(g, 'neon' + i, 128, 38, 40, { n: 4, col: GR[q] }); } else G.Odd.text(g, 'neon' + i, 128, 40, 42, { n: 4, col: ink });
      if (i % 4 === 2) { g.fillStyle = ink; g.beginPath(); g.arc(128, 138, 58, 0, 7); g.fill(); g.lineCap = g.lineJoin = 'round'; G.Odd.mark(g, KD[(i * 3) % 8], 128, 138, 70, GR[q]); } else { g.lineCap = g.lineJoin = 'round'; G.Odd.mark(g, KD[(i * 3 + 1) % 8], 128, 136, 100, ink); }
      for (let j = 0; j < 2; j++) G.Odd.text(g, 'b' + i + j, 128, 210 + j * 24, 17, { n: 9, col: ink });
      g.globalAlpha = 0.16; for (let j = 0; j < 5; j++) { const a = k(j) * 256, b = k(j + 9) * 256; g.strokeStyle = j % 2 ? '#fff' : '#000'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(a, 0); g.lineTo(b, 256); g.stroke(); } g.fillStyle = '#1c1810'; for (let j = 0; j < 9; j++) { g.beginPath(); g.ellipse(k(j + 20) * 256, k(j + 40) * 256, 12 + k(j + 60) * 40, 8 + k(j + 80) * 26, k(j) * 3, 0, 7); g.globalAlpha = 0.05; g.fill(); }
      g.globalAlpha = 1; g.fillStyle = '#8a8378'; if (k(3) < 0.5) { const t = 24 + k(4) * 40; g.beginPath(); g.moveTo(256, 256); g.lineTo(256 - t, 256); g.lineTo(256 - t * 0.5, 256 - t * 0.35); g.lineTo(256, 256 - t); g.fill(); } if (k(5) < 0.35) { const a = 30 + k(6) * 180; g.beginPath(); g.moveTo(a, 0); g.lineTo(a + 20, 0); g.lineTo(a + 13, 70); g.lineTo(a + 17, 120); g.lineTo(a + 5, 90); g.fill(); }
      g.restore();
    }
  });
  const MK = ['nnFA', 'nnFB', 'nnFC', 'nnGA', 'nnGB', 'nnGC', 'nnShop', 'nnSign', 'nnSign2', 'nnTube', 'nnScreen', 'nnCar', 'nnHalo', 'nnAsph', 'nnPave', 'nnPaveG', 'nnConc', 'nnSteel', 'nnSlat', 'nnCloth', 'nnPlas', 'nnGloss', 'nnGlass', 'nnPaint', 'nnBlack', 'nnBill', 'nnShopD', 'nnSignD', 'nnDec', 'nnVine', 'nnRide'];
  const LIT = ['nnFA', 'nnFB', 'nnFC', 'nnGA', 'nnGB', 'nnGC', 'nnShop'], BARE = ['nnSign', 'nnSign2', 'nnTube', 'nnScreen', 'nnCar', 'nnHalo'];
  // the years in the shader, by where in the world a thing is, so that nothing repeats with a tile: 'wall' damp run down it, rust, its foot gone
  // green; 'iron' rust in patches and runs; 'road' filth, moss where it stays wet, dust of leaves; 'gloss' a grey film, rust at the edges of it
  const AGE = {
    wall: 'float ru = smoothstep(.50, .80, nnV(vec2(q.x * 2.7, q.y * .17 + b * 2.))) * smoothstep(.30, .62, b + f * .2) * s; c *= 1. - .46 * ru; c = mix(c, c * vec3(1.05, .72, .46), smoothstep(.62, .84, nnV(q * .9 + 17.) * .6 + f * .4) * .6); { float m = (1. - smoothstep(.0, .5 + 1.5 * f, nnP.y)) * s; c = mix(c, vec3(.030, .040, .018) * (.6 + f), m * .62); } c *= .84 + .2 * f;',
    iron: 'float a = nnV(q * 1.1 + 2.) * .55 + nnV(q * 4.7) * .45, ru = smoothstep(.50, .70, a + .25 * nnV(vec2(q.x * 5., q.y * .3)) - .12); c = mix(c, vec3(.120, .050, .020) * (.55 + f * .9), ru * .82); r += ru * .4; mt = 1. - ru; c *= .8 + .2 * f;',
    road: 'float u = smoothstep(.5, .9, nnN.y), a = nnV(nnP.xz * .23 + 3.), e = nnV(nnP.xz * 1.9 + 11.), g = nnV(nnP.xz * 7.3); c = mix(c, vec3(.085, .070, .046) * (.6 + g * .7), smoothstep(.42, .78, a * .6 + e * .4) * .62 * u); c = mix(c, vec3(.030, .044, .016) * (.6 + g), smoothstep(.60, .74, nnV(nnP.xz * .37 + 41.) * .6 + e * .25 + g * .15) * .85 * u); r += .12 * smoothstep(.4, .8, e);',
    gloss: 'float d = smoothstep(.25, .9, nnN.y); c = mix(c, vec3(dot(c, vec3(.3, .6, .1))), .34); c = mix(c, vec3(.150, .135, .105) * (.7 + .5 * f), .16 + .44 * d * (.6 + .6 * b)); { float a = nnV(q * 3.1 + 5.) * .40 + nnV(q * 11.) * .33 + nnV(q * 31.) * .27, low = 1. - smoothstep(.25, 1.1, nnP.y), ru = smoothstep(.60 - .09 * low, .72, a), st = smoothstep(.55, .85, nnV(vec2(q.x * 19., q.y * 1.1))) * s; c = mix(c, c * vec3(.86, .62, .44), smoothstep(.48, .66, a) * .6); c *= 1. - .30 * st; c = mix(c, mix(vec3(.120, .050, .020), vec3(.040, .020, .012), nnV(q * 23.)) , ru * .8); r += ru * .5; } r += .28;',
    dull: 'c = mix(c, vec3(dot(c, vec3(.3, .6, .1))) * vec3(1.08, 1., .84), .32); c *= .72 + .34 * f; c = mix(c, vec3(.105, .092, .068), .12 + .26 * smoothstep(.5, .9, nnN.y)); r += .15;',
  };
  AGE.ride = AGE.gloss;   // (one that moves: by where on itself, not where in the world)
  const age = (m, kind) => {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 nnP, nnN;').replace('#include <project_vertex>', '#include <project_vertex>\n  ' + (kind === 'ride' ? 'nnP = transformed; nnN = normalize(objectNormal);' : 'nnP = (modelMatrix * vec4(transformed, 1.)).xyz; nnN = normalize(mat3(modelMatrix) * objectNormal);'));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 nnP, nnN;
float nnH(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float nnV(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(nnH(i), nnH(i + vec2(1., 0.)), f.x), mix(nnH(i + vec2(0., 1.)), nnH(i + 1.), f.x), f.y); }`).replace('#include <color_fragment>', `#include <color_fragment>
  float nnR = 0., nnM = 1.; { vec3 c = diffuseColor.rgb; float r = 0., mt = 1.; vec2 q = abs(nnN.y) > .6 ? nnP.xz : vec2(abs(nnN.x) > abs(nnN.z) ? nnP.z : nnP.x, nnP.y); float s = 1. - abs(nnN.y), b = nnV(q * vec2(.29, .21) + 3.1), f = nnV(q * 2.3 + 9.); ${AGE[kind]} diffuseColor.rgb = c; nnR = r; nnM = mt; }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = min(1., roughnessFactor + nnR);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= nnM;');
    };
    m.customProgramCacheKey = () => 'nnAge_' + kind;
  };
  const AGED = { nnConc: 'wall', nnSteel: 'iron', nnSlat: 'iron', nnAsph: 'road', nnPave: 'road', nnPaveG: 'road', nnPaint: 'road', nnGloss: 'gloss', nnRide: 'ride', nnGlass: 'gloss', nnPlas: 'dull', nnCloth: 'dull', nnBill: 'dull', nnSignD: 'dull', nnFA: 'wall', nnFC: 'wall' };
  function mats(w) {
    const M = G.Tex.materials('neon');
    if (!M.nnConc) {
      regSurf();
      const X = G.GFX, t = G.Tex.tex || {};
      const tx = (n, fb) => { let r = null; try { r = X && X.tex ? X.tex(n) : null; } catch (e) { r = null; } return r || fb || {}; };
      const mat = (tex, color, rough, ns, extra) => { const m = new THREE.MeshStandardMaterial(Object.assign({ map: tex.map || null, normalMap: tex.normalMap || null, color: new THREE.Color(color), roughness: rough, metalness: tex.orm ? 1 : 0 }, tex.orm ? { roughnessMap: tex.orm, aoMap: tex.orm, metalnessMap: tex.orm } : null, extra || {})); m.normalScale.set(ns, ns); return m; };
      const front = (k) => mat(tx('nnF' + k, t.smooth), '#ffffff', 1, 0.8, { emissive: new THREE.Color(0xffffff), emissiveMap: tx('nnF' + k + '_e', t.smooth).map || null, emissiveIntensity: 1.2 });
      const bare = (o) => new THREE.MeshBasicMaterial(Object.assign({ color: 0xffffff }, o)), st = gk('signT', signTex);
      // (the towers beyond the houses stand against a sky no haze covers: they take a third of it, and all of it once a fog lies on the place)
      const far = (m) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG
        float fogFar = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth ); fogFar *= mix( 0.34, 1.0, smoothstep( 0.012, 0.03, fogDensity ) ); gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFar );
        #endif`); }; m.customProgramCacheKey = () => 'nnFar'; };
      const L = {
        nnFA: front('A'), nnFB: front('B'), nnFC: front('C'), nnGA: front('A'), nnGB: front('B'), nnGC: front('C'),
        nnShop: new THREE.MeshStandardMaterial({ map: gk('shopT', () => shopTex(false)), emissive: 0xffffff, emissiveMap: gk('shopE', () => shopTex(true)), emissiveIntensity: 0.9, roughness: 0.3, metalness: 0 }),
        nnSign: bare({ map: st }), nnSign2: bare({ map: st }), nnTube: bare({}), nnScreen: bare({ map: gk('scrT', screenTex) }), nnCar: bare({ map: gk('carT', carTex) }),
        nnHalo: bare({ map: gk('haloT', haloTex), fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
        nnAsph: mat(tx('nnAsph', t.smooth), '#ffffff', 1, 0.8), nnPave: mat(tx('nnPave', t.smooth), '#ffffff', 1, 0.8), nnPaveG: mat(tx('nnPave', t.smooth), '#ffffff', 1, 0.8, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), nnConc: mat(tx('nnConc', t.smooth), '#ffffff', 1, 0.8), nnSteel: mat(tx('nnSteel', t.metal), '#ffffff', 1, 0.6), nnSlat: mat(tx('nnSlat', t.metal), '#ffffff', 1, 0.9),
        nnCloth: mat(tx('nnCloth', t.cloth), '#ffffff', 1, 0.6, { side: THREE.DoubleSide }), nnPlas: mat(tx('nnPlas', t.smooth), '#ffffff', 1, 0.5), nnGloss: mat(tx('nnGloss', t.smooth), '#ffffff', 1, 0.3),
        nnGlass: new THREE.MeshStandardMaterial({ color: 0x141a24, roughness: 0.08, metalness: 0.2 }), nnPaint: mat(tx('nnConc', t.smooth), '#ffffff', 1, 0.2, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), nnBlack: new THREE.MeshBasicMaterial({ color: 0x030206 }), nnBill: new THREE.MeshStandardMaterial({ map: gk('billT', billTex), roughness: 0.92, metalness: 0 }),
        nnSignD: new THREE.MeshStandardMaterial({ map: st, roughness: 0.7, metalness: 0 }),
      };
      L.nnRide = L.nnGloss.clone(); L.nnShopD = L.nnShop.clone(); L.nnShopD.emissiveIntensity = 0; L.nnShopD.roughness = 0.5;
      { const d = G.Mall && G.Mall.marks ? G.Mall.marks().map : null; L.nnDec = new THREE.MeshStandardMaterial({ map: d, roughness: 0.95, metalness: 0, transparent: true, depthWrite: false, alphaTest: 0.02, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); L.nnVine = new THREE.MeshStandardMaterial({ map: d, roughness: 0.9, metalness: 0, alphaTest: 0.45, side: THREE.DoubleSide }); for (const k of ['nnDec', 'nnVine']) L[k].userData.noCast = true; }
      for (const k of MK) { const m = L[k]; m.name = k; if (m.isMeshStandardMaterial) m.envMapIntensity = k === 'nnFB' || k === 'nnGlass' || k === 'nnGloss' ? 0.8 : 0.4; M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; if (k.startsWith('nnG') && k.length === 4) for (const q of [m, c]) far(q); if (AGED[k]) for (const q of [m, c]) age(q, AGED[k]); }
      // the stone, the flags and the timber of what every field shares (the merchant's stalls, an altar, the lift's hall) in this field's own
      const as = (k, from, color) => { const m = L[from].clone(); if (AGED[from]) age(m, AGED[from]); if (color) m.color.set(color); M[k] = m; const c = m.clone(); if (AGED[from]) age(c, AGED[from]); c.vertexColors = true; M.vc[k] = c; };
      as('wall', 'nnConc', '#b4b6c0'); as('block', 'nnConc', '#a4a6b2'); as('trim', 'nnConc', '#c4c6d0'); as('rock', 'nnConc', '#7a7c88'); as('floor', 'nnPave', '#c4c4d0'); as('cobble', 'nnPave', '#b4b4c2');
      for (const m of [M.cloth2, M.vc.cloth2]) if (m) m.color.set('#8a5a78');
    }
    if (w && w.mats && w.mats.vc && w.mats.vc !== M.vc) for (const k of MK) if (!w.mats.vc[k]) w.mats.vc[k] = M.vc[k];
    return M;
  }

  // ================================================================ drawing kit
  // What is built is set down first, its boxes at once and its look put off (K.q); what gives light says so (K.emit). Then K.flush draws
  // it all, every corner in the light that falls there
  const BASE = [0.70, 0.70, 0.86], BIAS = 0.55;
  function kit(w) {
    if (w._nn) return w._nn;
    const em = [], q = [], C = 9, cells = new Map(), key = (i, j) => (i + 500) * 4096 + j + 500;
    const K = { w, em, q, zs: [] };
    K.emit = (x, y, z, c, k, r) => { em.push([x, y, z, c[0] * k, c[1] * k, c[2] * k, r || 5]); };
    K.draw = (fn) => { q.push(fn); };
    // (of each light what the sum needs, its reach squared and so on worked out once, in one row of numbers to a cell)
    const sort = () => { cells.clear(); for (const e of em) { const R = e[6] * 2.5, m = R * R; for (let i = Math.floor((e[0] - R) / C); i <= Math.floor((e[0] + R) / C); i++) for (let j = Math.floor((e[2] - R) / C); j <= Math.floor((e[2] + R) / C); j++) { const nx = Math.max(i * C - e[0], e[0] - (i + 1) * C, 0), nz = Math.max(j * C - e[2], e[2] - (j + 1) * C, 0); if (nx * nx + nz * nz >= m) continue; const k = key(i, j); let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(e[0], e[1], e[2], e[3], e[4], e[5], m, 1 / m, 3.2 / (e[6] * e[6])); } } for (const [k, a] of cells) cells.set(k, Float64Array.from(a)); K.done = em.length; };
    const knee = (v) => (v < 1 ? v : 1 + (v - 1) / (1 + (v - 1) * 0.34));
    // the light at a point (nx, ny, nz: the way the face there looks, if it is one)
    K.light = (x, y, z, nx, ny, nz) => {
      if (K.done !== em.length) sort();
      const up = ny || 0, b = 1 - 0.18 * Math.min(1, Math.max(0, y) / 26) + up * 0.12; let r = BASE[0] * b, g = BASE[1] * b, l = BASE[2] * b; const a = cells.get(key(Math.floor(x / C), Math.floor(z / C)));
      if (a) for (let i = 0; i < a.length; i += 9) { const dx = a[i] - x, dz = a[i + 2] - z, h2 = dx * dx + dz * dz, m = a[i + 6]; if (h2 >= m) continue; const dy = a[i + 1] - y, d2 = h2 + dy * dy; if (d2 >= m) continue; const f = 1 - d2 * a[i + 7]; let k = f * f / (1 + d2 * a[i + 8]); if (nx !== undefined) { const c = BIAS + (1 - BIAS) * (dx * nx + dy * ny + dz * nz) / (Math.sqrt(d2) + 0.3); if (c <= 0) continue; k *= c; } r += a[i + 3] * k; g += a[i + 4] * k; l += a[i + 5] * k; }
      return [knee(r), knee(g), knee(l)];
    };
    // a face from O along U and Vv (metres, 3 numbers each), seen from the side n points to; uv: [u0, v0, u1, v1]; cut up so that the light on it runs smoothly
    K.face = (mk, O, U, W, n, uv, c, o) => {
      const G0 = w.batch._grp ? w.batch._grp(mk) : null; if (!G0) return; const st = (o && o.st) || 3.2, lu = Math.hypot(U[0], U[1], U[2]), lv = Math.hypot(W[0], W[1], W[2]), nu = Math.max(1, Math.min(60, Math.ceil(lu / st))), nv = Math.max(1, Math.min(24, Math.ceil(lv / st))), b = G0.p.length / 3, k0 = (o && o.g0) || 0;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const a = i / nu, e = j / nv, x = O[0] + U[0] * a + W[0] * e, y = O[1] + U[1] * a + W[1] * e, z = O[2] + U[2] * a + W[2] * e, L = o && o.raw ? [1, 1, 1] : K.light(x + n[0] * 0.35, y + n[1] * 0.35, z + n[2] * 0.35, n[0], n[1], n[2]), s = k0 ? 1 - k0 * Math.max(0, 1 - Math.abs(y - (o.gy || 0)) / 0.9) : o && o.vary ? 1 + 0.13 * Math.sin(x * 0.61 + 1.7 * Math.sin(z * 0.43)) * Math.sin(z * 0.53 + 1.3 * Math.sin(x * 0.37 + 2)) : 1;
        G0.p.push(x, y, z); G0.n.push(n[0], n[1], n[2]); G0.u.push(uv[0] + (uv[2] - uv[0]) * a, uv[1] + (uv[3] - uv[1]) * e); G0.c.push(c[0] * L[0] * s, c[1] * L[1] * s, c[2] * L[2] * s);
      }
      const cx = U[1] * W[2] - U[2] * W[1], cy = U[2] * W[0] - U[0] * W[2], cz = U[0] * W[1] - U[1] * W[0], out = cx * n[0] + cy * n[1] + cz * n[2] > 0, N = nu + 1;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = b + j * N + i, r = p + 1, s = p + N, t = s + 1; if (out) G0.i.push(p, r, t, p, t, s); else G0.i.push(p, t, r, p, s, t); }
    };
    // a box in m's space (none: the world's). o: { c the colour, uv metres a tile, sk the sides left out ('ewsntb': +x -x +z -z top bottom), raw: gives its own light }
    K.box = (mk, x0, y0, z0, x1, y1, z1, o, m) => {
      o = o || {}; const s = 1 / (o.uv || 2), c = o.c || [1, 1, 1], sk = o.sk || '', X = x1 - x0, Y = y1 - y0, Z = z1 - z0, g = o.g === undefined ? (y0 < 0.3 && Y > 0.5 ? 0.34 : 0) : o.g, oo = { raw: o.raw, g0: g, st: o.st, gy: m ? m.elements[13] : 0 };
      const P = (x, y, z) => { if (!m) return [x, y, z]; const e = m.elements; return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; }, D = (x, y, z) => { if (!m) return [x, y, z]; const e = m.elements; return [e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z]; };
      const f = (k, O, U, W, n, uv) => { if (!sk.includes(k)) K.face(mk, P(...O), D(...U), D(...W), D(...n), uv.map((q) => q * s), c, oo); };
      f('e', [x1, y0, z1], [0, 0, -Z], [0, Y, 0], [1, 0, 0], [-z1, y0, -z0, y1]); f('w', [x0, y0, z0], [0, 0, Z], [0, Y, 0], [-1, 0, 0], [z0, y0, z1, y1]);
      f('s', [x0, y0, z1], [X, 0, 0], [0, Y, 0], [0, 0, 1], [x0, y0, x1, y1]); f('n', [x1, y0, z0], [-X, 0, 0], [0, Y, 0], [0, 0, -1], [-x1, y0, -x0, y1]);
      f('t', [x0, y1, z1], [X, 0, 0], [0, 0, -Z], [0, 1, 0], [x0, -z1, x1, -z0]); if (!sk.includes('b') && (y0 > 0.02 || m)) f('b', [x0, y0, z0], [X, 0, 0], [0, 0, Z], [0, -1, 0], [x0, z0, x1, z1]);
    };
    K.tube = (mk, a, b, r, c, seg, m, raw) => { const p = m ? V(...a).applyMatrix4(m) : V(...a), L = raw ? [1, 1, 1] : K.light(p.x, p.y, p.z); tube(w.batch, m || I4, mk, a, b, r, tin(c, L), seg || 8); };
    K.geo = (mk, geo, m, c, raw) => { const e = m.elements, L = raw ? [1, 1, 1] : K.light(e[12], e[13] + 0.6, e[14]); w.batch.geo(mk, geo, m, { tint: tin(c, L) }); };
    // a picture (a sign, a screen) giving its own light: the middle, half its width along r, half its height, the way it looks
    K.pic = (mk, x, y, z, r, hw, hh, n, cell, k) => { const dead = k < 0, G0 = w.batch._grp && w.batch._grp(!dead ? mk : mk === 'nnScreen' ? 'nnGlass' : 'nnSignD'); if (!G0) return; if (dead) { const L = K.light(x + n[0] * 0.4, y, z + n[2] * 0.4, n[0], n[1], n[2]); k = -k * (L[0] + L[1] + L[2]) / 3; } quad(G0, [[x - r[0] * hw, y - hh, z - r[2] * hw], [x + r[0] * hw, y - hh, z + r[2] * hw], [x + r[0] * hw, y + hh, z + r[2] * hw], [x - r[0] * hw, y + hh, z - r[2] * hw]], n, [[cell[0], cell[1]], [cell[2], cell[1]], [cell[2], cell[3]], [cell[0], cell[3]]], [k, k, k]); };
    // a mark out of the sheet (DEC: the mall's): on the ground at (x, y, z) turned by a, or on a wall looking the way n; a tuft of weeds
    const MS = () => G.Mall && G.Mall.marks && G.Mall.marks(); K.DEC = (G.Mall && G.Mall.marks && G.Mall.marks().DEC) || {};
    K.mark = (k, x, y, z, wd, ht, a, c, n) => { const D = MS(), G0 = D && w.batch._grp && w.batch._grp('nnDec'); if (!G0) return; const L = mul(K.light(x + (n ? n[0] * 0.3 : 0), y + 0.3, z + (n ? n[2] * 0.3 : 0)), c === undefined ? 1 : c), s = Math.sin(a || 0), q = Math.cos(a || 0), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const i = (u * q - v * s) * wd / 2, j = (u * s + v * q) * ht / 2; return n ? [x + n[2] * i + n[0] * 0.02, y + j, z - n[0] * i + n[2] * 0.02] : [x + i, y, z - j]; }); quad(G0, P, n || [0, 1, 0], D.uv(k), L); };
    K.vine = (k, x, y, z, wd, ht, n, c) => { const D = MS(), G0 = D && w.batch._grp && w.batch._grp('nnVine'); if (!G0) return; const L = mul(K.light(x + n[0] * 0.3, y, z + n[2] * 0.3), c || 1); quad(G0, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + n[2] * u * wd / 2 + n[0] * 0.05, y + v * ht / 2, z - n[0] * u * wd / 2 + n[2] * 0.05]), n, D.uv(k), L); };
    K.tuft = (x, y, z, s, k) => { for (let i = 0; i < 2; i++) { const a = k * 6 + i * 1.57; K.vine(K.DEC.grass, x, y + s * 0.44, z, s, s * 0.92, [Math.sin(a), 0, Math.cos(a)], 0.7 + 0.5 * k); } };
    // a soft light over a face or the ground round what shines
    K.halo = (x, y, z, n, s, c, k, s2) => { const G0 = w.batch._grp && w.batch._grp('nnHalo'); if (!G0) return; const h = s2 || s, P = n[1] ? [[x - s, y, z + h], [x + s, y, z + h], [x + s, y, z - h], [x - s, y, z - h]] : n[0] ? [[x, y - h, z + s], [x, y - h, z - s], [x, y + h, z - s], [x, y + h, z + s]] : [[x - s, y - h, z], [x + s, y - h, z], [x + s, y + h, z], [x - s, y + h, z]]; quad(G0, P, n, [[0, 0], [1, 0], [1, 1], [0, 1]], mul(c, k)); };
    K.flush = () => { for (const f of q.splice(0)) f(); };
    Object.defineProperty(w, '_nn', { value: K, enumerable: false, configurable: true, writable: true });
    return K;
  }
  const I4 = new THREE.Matrix4();
  // a box that stops you: what is drawn on it is its own business (no fire laid on its top)
  const stop = (w, x0, y0, z0, x1, y1, z1, surf, o) => { const c = w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'stone', tag: o && o.tag }); c.vis = true; c.noFire = true; c.mk = (o && o.mk) || 'nnConc'; return c; };
  // (a sign flat on a wall: shots, sight and the hook find its face; a body goes by the wall behind it)
  const plate = (w, x0, y0, z0, x1, y1, z1) => { const c = stop(w, x0, y0, z0, x1, y1, z1, 'metal'); c.shotOnly = true; c.navIgnore = true; return c; };
  // both at once
  const both = (w, mk, x0, y0, z0, x1, y1, z1, o) => { const K = kit(w), c = stop(w, x0, y0, z0, x1, y1, z1, (o && o.surf) || (mk === 'nnSteel' || mk === 'nnSlat' ? 'metal' : 'stone'), o); K.draw(() => K.box(mk, x0, y0, z0, x1, y1, z1, o)); return c; };
  // a thing at (x, y, z) turned by q quarters: T.stop its boxes, T.box its look, T.both the two, all in its own space
  const at = (w, x, y, z, q) => {
    const K = kit(w), m = MM(x, y, z, 0, q * Math.PI / 2, 0), c = [1, 0, -1, 0][q & 3], s = [0, 1, 0, -1][q & 3], T = { m, K, w, P: (a, b, d) => [x + a * c + d * s, y + b, z - a * s + d * c], n: (a, d) => [a * c + d * s, 0, -a * s + d * c] };
    T.stop = (x0, y0, z0, x1, y1, z1, surf) => { const A = T.P(x0, y0, z0), B = T.P(x1, y1, z1); return stop(w, Math.min(A[0], B[0]), y + y0, Math.min(A[2], B[2]), Math.max(A[0], B[0]), y + y1, Math.max(A[2], B[2]), surf); };
    T.box = (mk, x0, y0, z0, x1, y1, z1, o) => { K.draw(() => K.box(mk, x0, y0, z0, x1, y1, z1, o, m)); };
    T.both = (mk, x0, y0, z0, x1, y1, z1, o) => { T.box(mk, x0, y0, z0, x1, y1, z1, o); return T.stop(x0, y0, z0, x1, y1, z1, (o && o.surf) || (mk === 'nnSteel' ? 'metal' : 'stone')); };
    T.tube = (mk, a, b, r, col, seg, raw) => { K.draw(() => K.tube(mk, a, b, r, col, seg, m, raw)); };
    T.pic = (mk, a, b, d, hw, hh, cell, k, back) => { K.draw(() => { const p = T.P(a, b, d), s1 = back ? -1 : 1; K.pic(mk, p[0], p[1], p[2], T.n(s1, 0), hw, hh, T.n(0, s1), cell, k); }); };
    T.emit = (a, b, d, col, k, r) => { const p = T.P(a, b, d); K.emit(p[0], p[1], p[2], col, k, r); };
    return T;
  };
  const silentB = new Proxy({}, { get: () => noop });
  // fn with nothing drawn: the shared builders (the gates of every field: levelgen.js perimeter) lay their boxes and set down what else
  // counts on them, and draw into nothing. Gives what they had put off to the end of the making
  function silent(w, fn) {
    const b = w.batch, df = w.deferred, vb = w.visBoxes.length, pv = w.paved ? w.paved.length : 0, ind = w.indoor, nd = LG._noDress;
    w.batch = silentB; w.deferred = []; w.indoor = true; LG._noDress = true;
    try { fn(); return w.deferred; } finally { w.batch = b; w.deferred = df; w.visBoxes.length = vb; if (w.paved) w.paved.length = pv; if (ind === undefined) delete w.indoor; else w.indoor = ind; LG._noDress = nd; delete w._mason; }
  }
  // a few of the lights that are painted are the pool's too, well apart, the strongest first
  function lamps(w, n, gap) {
    const K = kit(w), L = K.em.map((e) => [e, (e[3] + e[4] + e[5]) * e[6]]).sort((a, b) => b[1] - a[1]), got = [], col = new THREE.Color();
    for (const [e] of L) { if (got.length >= n) break; if (e[1] > 9 || got.some((g) => Math.hypot(g[0] - e[0], (g[1] - e[1]) * 0.7, g[2] - e[2]) < gap)) continue; got.push(e); const m = Math.max(e[3], e[4], e[5], 0.01); col.setRGB(e[3] / m, e[4] / m, e[5] / m, THREE.SRGBColorSpace); w.addLight(e[0], e[1], e[2], { flame: 0, emit: false, steady: true, intensity: 5 + Math.min(4, m * 3), range: 11, color: '#' + col.getHexString(), prio: 1 }); w.lightSources[w.lightSources.length - 1].nn = true; }
  }

  // ================================================================ fronts, houses, towers
  const F1 = 4.2, BAY = 3.4, FLR = 3.4, ROOF = 6;
  // a house front: on the line ax = at (ax 'x' or 'z'), from a to b, looking n; from y0 to y1. o: { kind 'A' 'B' 'C', c its colour, shop: a row of shops at its foot, blank: [[a, b]] stretches of plain wall at the foot (a door, a stair) }
  function front(w, ax, at0, a, b, n, y0, y1, o) {
    const K = kit(w), X = ax === 'x', L = b - a; if (L < 0.4 || y1 - y0 < 0.2) return;
    const pt = (u, y, d) => (X ? [at0 + n * d, y, u] : [u, y, at0 + n * d]), nv = X ? [n, 0, 0] : [0, 0, n], uv = X ? [0, 0, 1] : [1, 0, 0], sd = o.seed || 0, c = o.c || [1, 1, 1], right = (X ? n < 0 : n > 0) ? 1 : -1;
    // (a flat piece of it: from u0 to u1, y a to b, d out of the wall; the picture's left is the looker's left)
    const F0 = (mk, u0, u1, ya, yb, d, t, col, oo) => { const s = right > 0 ? u0 : u1; K.face(mk, pt(s, ya, d), mul(uv, right * (u1 - u0)), [0, yb - ya, 0], nv, t, col, oo); };
    const slab = (mk, u0, u1, ya, yb, d0, d1, oo) => { const p = pt(u0, ya, d0), r = pt(u1, yb, d1); K.box(mk, Math.min(p[0], r[0]), ya, Math.min(p[2], r[2]), Math.max(p[0], r[0]), yb, Math.max(p[2], r[2]), oo); };
    let yb = y0;
    if (o.shop) {
      yb = y0 + F1; const m = Math.max(1, Math.round(L / 4.1)), s = L / m;
      for (let i = 0; i < m; i++) {
        const u0 = a + i * s, u1 = u0 + s, uc = (u0 + u1) / 2, h1 = hsh(at0 + uc, uc, 300 + sd), h2 = hsh(uc, at0, 301 + sd), h3 = hsh(uc + at0, at0 - uc, 302 + sd), bl = (o.blank || []).some(([p, q]) => u1 > p + 0.05 && u0 < q - 0.05), sh = bl ? -2 : h1 < 0.36 ? -1 : Math.floor(h2 * 8), P0 = pt(uc, 1.5, 1.3);
        const lit = sh >= 0 && live(at0 + uc, uc, 1, 0.24); if (lit) { const S = SHOPS[sh]; K.emit(P0[0], y0 + 1.7, P0[2], S.c, S.k * 1.25, 4.4); }
        const wi = Math.floor(h3 * 32), hu = HUE[WIDE[wi][0]], sg = !bl && (sh >= 0 || h2 < 0.35), on = sg && live(uc, at0 - uc, 2, 0.38); if (on) { const p = pt(uc, 0, 0.9); K.emit(p[0], y0 + 3.8, p[2], hu[0], 1.0, 3.8); }
        if (sg) { const hw = Math.min(1.72, s / 2 - 0.3) + 0.05, p = pt(uc - hw, 0, 0), e = pt(uc + hw, 0, 0.235); plate(w, p[0], y0 + 3.24, p[2], e[0], y0 + 4.12, e[2]); }
        // (what of it lies on the wet tar before it)
        if (y0 === 0 && (lit || on)) K.draw(() => { const lie = (c0, k0, s, d) => { const p = pt(uc, 0, d * 0.86); K.halo(p[0], 0.03, p[2], [0, 1, 0], X ? d : s, c0, k0, X ? s : d); }; if (lit) lie(SHOPS[sh].c, 0.15 * SHOPS[sh].k, s * 0.62, 3.2); if (on) lie(hu[0], 0.17, s * 0.4, 4.6); });
        K.draw(() => {
          const w2 = 0.24;
          if (sh === -2) F0('nnConc', u0, u1, y0, yb, 0, [u0 / 3, y0 / 3, u1 / 3, yb / 3], mul(c, 0.8), { g0: 0.3, gy: y0 });
          else if (sh === -1) { F0('nnSlat', u0 + w2, u1 - w2, y0, y0 + 3.2, 0.02, [0, 0, (u1 - u0 - 2 * w2), 3.2], mul([[0.62, 0.66, 0.7], [0.5, 0.62, 0.56], [0.72, 0.62, 0.5], [0.56, 0.5, 0.6]][Math.floor(h2 * 4)], 0.95), { g0: 0.35, gy: y0 }); slab('nnSteel', u0 + w2, u1 - w2, y0, y0 + 0.12, 0, 0.07, { c: [0.3, 0.3, 0.32] }); }
          else { const q = cellS(sh); F0(lit ? 'nnShop' : 'nnShopD', u0 + w2, u1 - w2, y0, y0 + 3.25, 0.02, q, lit ? [1, 1, 1] : [0.9, 0.9, 0.9]);
            // (boards over some, nailed on any how)
            if (hsh(uc, at0 + uc, 712) < 0.34) for (let j = 0; j < 5; j++) { const y = y0 + 0.5 + j * 0.52 + (hsh(uc, j, 713) - 0.5) * 0.2, e = 0.1 + hsh(j, uc, 714) * 0.5, k0 = 0.7 + 0.5 * hsh(j, at0 + uc, 715); if (hsh(uc + j, at0, 716) < 0.22) continue; slab('nnPlas', u0 + w2 + e * 0.5, u1 - w2 - (0.6 - e) * 0.5, y, y + 0.2, 0.025, 0.055 + (j % 2) * 0.012, { c: [0.33 * k0, 0.24 * k0, 0.16 * k0], g: 0 }); } slab('nnSteel', u0 + w2, u1 - w2, y0, y0 + 0.1, 0, 0.06, { c: [0.34, 0.34, 0.36] }); }
          if (sh !== -2) {
            slab('nnSteel', u0, u0 + w2, y0, yb, 0, 0.09, { c: mul(c, 0.5), sk: 'b' }); slab('nnSteel', u1 - w2, u1, y0, yb, 0, 0.09, { c: mul(c, 0.5), sk: 'b' });
            F0('nnConc', u0, u1, y0 + 3.2, yb, 0.03, [u0 / 3, 0, u1 / 3, 0.33], mul(c, 0.6));
            if (sg) { const hw = Math.min(1.72, s / 2 - 0.3), p = pt(uc, y0 + 3.68, 0.24); slab('nnSteel', uc - hw - 0.05, uc + hw + 0.05, y0 + 3.24, y0 + 4.12, 0.02, 0.22, { c: [0.2, 0.2, 0.22] }); K.pic(h1 > 0.93 ? 'nnSign2' : 'nnSign', p[0], p[1], p[2], mul(uv, right), hw, 0.42, nv, cellW(wi), on ? 1.1 : -0.5); const e = pt(uc, y0 + 3.68, 0.05); if (on) K.halo(e[0], e[1], e[2], nv, hw * 1.5, hu[0], 0.32, 1.5); }
            else slab('nnSteel', u0 + w2, u1 - w2, y0 + 3.2, y0 + 3.6, 0, 0.12, { c: [0.4, 0.41, 0.44] });
          }
        });
        // (at the foot of the houses: leaves, paper, the glass out of the panes; weeds in the crack; creepers up some of it)
        if (y0 === 0) K.draw(() => {
          const D = K.DEC, H1 = (k) => hsh(uc * 1.7 + k, at0 + k * 3.1, 720), g = (d, e) => pt(uc + e * s, 0.02, d); if (D.grass === undefined) return;
          if (sh >= 0) { const p = g(0.75, H1(1) - 0.5); K.mark(D.shards, p[0], 0.022, p[2], 1.7, 1.5, H1(2) * 6, 0.9); } if (H1(3) < 0.62) { const p = g(0.5 + H1(4) * 0.5, H1(5) - 0.5); K.mark(H1(6) < 0.65 ? D.leaves : D.paper, p[0], 0.026, p[2], 1.5 + H1(7), 1.3 + H1(8), H1(9) * 6, 0.9); }
          if (sh !== -2) for (let j = 0; j < 4; j++) if (H1(10 + j) < 0.62) { const p = pt(u0 + (j + H1(20 + j)) * s / 4, 0, 0.12 + H1(30 + j) * 0.16); K.tuft(p[0], 0, p[2], 0.28 + H1(40 + j) * 0.55, H1(50 + j)); }
          if (sh === -1 && H1(60) < 0.2) { const p = pt(uc, 0, 0.03); K.mark(D.tag, p[0], 1.5, p[2], 2.2, 2.2, (H1(61) - 0.5) * 0.2, 1, nv); } if (sh >= 0 && H1(62) < 0.5) { const p = pt(u0 + 0.9, 0, 0.03); K.mark(D.web, p[0], 1.7, p[2], 1.3, 1.3, 0, 0.8, nv); }
          if (sh !== -2 && H1(63) < 0.26) { const h = Math.min(y1 - 0.1, 2.6 + H1(64) * 3.6), n = Math.ceil(h / 1.7); for (let j = 0; j < n; j++) for (let e = 0; e < (j > n * 0.6 ? 1 : 2); e++) { const p = pt(u0 + 0.6 + (H1(65) + e * 0.9 + (H1(70 + j) - 0.5) * 0.5) * s, 0, 0.08 + e * 0.02); K.vine(D.ivy, p[0], h / n * (j + 0.5), p[2], 1.25 + H1(66 + j) * 0.4, h / n * 1.25, nv, 0.42 + H1(67 + j + e) * 0.16); } }
        });
        // (an awning over some: it holds who lands on it, the walkers' map knows nothing of it)
        if (sh > 0 && h1 > 0.62 && !o.noAwn) { const A = pt(u0 + 0.2, 0, 0), E = pt(u1 - 0.2, 0, 0.93); stop(w, Math.min(A[0], E[0]), y0 + 2.6, Math.min(A[2], E[2]), Math.max(A[0], E[0]), y0 + 3.05, Math.max(A[2], E[2]), 'cloth').navIgnore = true; }
        if (sh > 0 && h1 > 0.62 && !o.noAwn) K.draw(() => { const col = [[0.7, 0.14, 0.16], [0.14, 0.3, 0.6], [0.12, 0.42, 0.3], [0.75, 0.6, 0.3]][Math.floor(h3 * 97 % 4)], p = pt(right > 0 ? u0 + 0.2 : u1 - 0.2, y0 + 2.75, 0.95), up = pt(0, 0.5, 0), z0 = pt(0, 0, 0), dn = pt(0, 0, -0.93); K.face('nnCloth', p, mul(uv, right * (s - 0.4)), [dn[0] - z0[0], 0.46, dn[2] - z0[2]], [nv[0] * 0.44, 0.9, nv[2] * 0.44], [0, 0, (s - 0.4) / 2, 0.5], col); K.face('nnCloth', [p[0], p[1] - 0.24, p[2]], mul(uv, right * (s - 0.4)), [0, 0.24, 0], nv, [0, 0, (s - 0.4) / 2, 0.12], mul(col, 1.15)); });
      }
    }
    if (y1 - yb < 0.2) return;
    if (o.plain || y1 - yb < 2.6) { K.draw(() => { F0('nnConc', a, b, yb, y1, 0, [a / 3, yb / 3, b / 3, y1 / 3], mul(c, 0.85)); slab('nnConc', a, b, y1 - 0.18, y1, 0, 0.08, { c }); }); return; }
    // the windows: whole bays and whole floors of the picture, begun somewhere else in it for every front
    const nb = Math.max(1, Math.round(L / BAY)), nf = Math.max(1, Math.round((y1 - yb) / FLR)), cu = Math.floor(hsh(at0, a, 310) * 8) / 8, cv = Math.floor(hsh(b, at0, 311) * 8) / 8, fh = (y1 - yb) / nf, kd = o.kind || 'A';
    K.draw(() => {
      F0('nnF' + kd, a, b, yb, y1, 0, [cu, cv, cu + nb / 8, cv + nf / 8], c, { st: 4.2 });
      if (yb > y0 + 0.1) slab('nnConc', a, b, yb - 0.02, yb + 0.22, 0, 0.16, { c: mul(c, 0.9) });
      if (kd !== 'B') for (let j = 1; j < nf; j++) if (kd === 'C' ? j % 2 === 0 : true) slab('nnConc', a, b, yb + j * fh - 0.07, yb + j * fh + 0.07, 0, 0.1, { c: mul(c, 0.8), st: 5 });
      // (flats: a balcony to some of the bays; coolers and pipes on the back walls)
      if (kd === 'A' && !o.flat) for (let i = 0; i < nb; i++) { const bay = L / nb, u = a + i * bay; if (hsh(at0 + i, a, 320) > 0.42) continue; for (let j = 0; j < nf; j++) { const y = yb + j * fh; slab('nnConc', u + 0.12, u + bay - 0.12, y + 0.02, y + 0.16, 0, 0.38, { c: mul(c, 0.85), st: 5 }); slab('nnSteel', u + 0.12, u + bay - 0.12, y + 0.16, y + 1.02, 0.33, 0.38, { c: mul(c, 0.55), st: 5 }); for (const v of [u + 0.12, u + bay - 0.17]) slab('nnSteel', v, v + 0.05, y + 0.16, y + 1.02, 0, 0.33, { c: mul(c, 0.5), st: 5 }); } }
      if (kd !== 'B' && L > 5) for (let i = 0; i < Math.floor(L / 6); i++) { const u = a + 1 + hsh(at0, i + a, 330) * (L - 2); slab('nnSteel', u - 0.06, u + 0.06, yb, y1 - 0.4, 0.02, 0.14, { c: [0.42, 0.43, 0.46], st: 6 }); }
      slab('nnConc', a, b, y1 - 0.34, y1, 0, 0.2, { c: mul(c, 0.95) });
    });
  }
  // a tower: its box up to its top, the sky over it closed (no one stands on it), four fronts, what is on its roof
  const TINT = [[0.92, 0.90, 0.95], [0.78, 0.80, 0.90], [0.95, 0.82, 0.78], [0.72, 0.78, 0.82], [0.86, 0.80, 0.92], [0.70, 0.68, 0.72]];
  function tower(w, R, h, o) {
    const K = kit(w), k = hsh(R.x0, R.z0, 340), kd = (o && o.kind) || 'ABC'[Math.floor(k * 3)], c = TINT[Math.floor(hsh(R.z0, R.x0, 341) * TINT.length)], O = { kind: kd, c, shop: !(o && o.noShop), seed: Math.floor(k * 90) };
    stop(w, R.x0, 0, R.z0, R.x1, h, R.z1); w.skyCap(R.x0, h, R.z0, R.x1, R.z1);
    front(w, 'x', R.x0, R.z0, R.z1, -1, 0, h, O); front(w, 'x', R.x1, R.z0, R.z1, 1, 0, h, O); front(w, 'z', R.z0, R.x0, R.x1, -1, 0, h, O); front(w, 'z', R.z1, R.x0, R.x1, 1, 0, h, O);
    K.draw(() => { K.box('nnConc', R.x0 - 0.2, h - 0.02, R.z0 - 0.2, R.x1 + 0.2, h + 0.5, R.z1 + 0.2, { c: mul(c, 0.8), st: 8, sk: 't' }); K.face('nnAsph', [R.x0 - 0.2, h + 0.5, R.z1 + 0.2], [R.x1 - R.x0 + 0.4, 0, 0], [0, 0, R.z0 - R.z1 - 0.4], [0, 1, 0], [0, 0, (R.x1 - R.x0) / 4, (R.z1 - R.z0) / 4], [0.8, 0.84, 0.9], { st: 8 }); const x = (R.x0 + R.x1) / 2, z = (R.z0 + R.z1) / 2; K.tube('nnSteel', [x, h, z], [x, h + 6, z], 0.09, [0.5, 0.5, 0.5]); K.box('nnTube', x - 0.14, h + 6, z - 0.14, x + 0.14, h + 6.3, z + 0.14, { c: [3, 0.25, 0.2], raw: true, g: 0 }); K.box('nnSteel', x - 2, h + 0.5, z - 1.6, x + 0.4, h + 2.6, z + 1.4, { c: [0.5, 0.52, 0.56], st: 8 }); });
    // (the pleasure houses have lines of tube down their corners)
    if ((kd === 'C' || k > 0.8)) { const on = live(R.x0, R.z1, 3, 0.45); const hu = HUE[Math.floor(hsh(R.x1, R.z1, 342) * 8)]; for (const [x, z, a, b] of [[R.x0, R.z0, -1, -1], [R.x1, R.z0, 1, -1], [R.x0, R.z1, -1, 1], [R.x1, R.z1, 1, 1]]) { if (on) for (const y of [6, 11]) K.emit(x + a * 0.6, y, z + b * 0.6, hu[0], 0.8, 4); K.draw(() => K.box(on ? 'nnTube' : 'nnPlas', x + a * 0.12 - 0.05, F1 + 0.3, z + b * 0.12 - 0.05, x + a * 0.12 + 0.05, h - 0.5, z + b * 0.12 + 0.05, { c: on ? mul(hu[0], 1.9) : [0.4, 0.4, 0.42], raw: on, g: 0, st: 40 })); } }
  }
  // What has gathered on a bare wall of concrete beside a flight (at p, along z if X or else along x, from e by sg; it looks the way n; L long, its
  // top at the height top(u)): a band of old paint at its foot, bills in rows, a run of pipe with its clamps, a meter's box, a vent
  function dress(w, X, p, n, e, sg, L, top) {
    const K = kit(w), k = (i) => hsh(p * 3.1 + i * 7.3, e * 1.7 + n + i, 731), fit = (a, b, y) => Math.min(top(a), top(b)) > y + 0.12;
    const B = (mk, a, b, y0, y1, d, c, o) => { const u = e + sg * a, v = e + sg * b, lo = Math.min(u, v), hi = Math.max(u, v), q = Math.min(p, p + n * d), r = Math.max(p, p + n * d); K.box(mk, X ? q : lo, y0, X ? lo : q, X ? r : hi, y1, X ? hi : r, Object.assign({ c, g: 0 }, o)); };
    K.draw(() => {
      const band = [[0.2, 0.3, 0.34], [0.34, 0.2, 0.2], [0.2, 0.24, 0.36]][Math.floor(k(0) * 3)]; let end = 0; while (end + 0.5 <= L + 0.01 && fit(end, end + 0.5, 1.02)) end += 0.5; if (end > 0.4) { B('nnPlas', 0, end, 0.1, 1.0, 0.006, band); B('nnPlas', 0, end, 1.0, 1.05, 0.009, mul(band, 1.9)); }
      let i = 1; for (let u = 0.22 + k(1) * 0.3; u < L - 0.6; i++) { // the bills: paper, so they take the street's light and give none
        const s = [0.62, 0.84, 1.05][Math.floor(k(i + 10) * 3)], y = 1.16 + k(i + 30) * 0.16; if (!fit(u, u + s, y + s)) break; if (k(i + 50) < 0.2) { u += s * 0.7; continue; }
        const put = (y0, j) => { const ci = Math.floor(k(j + 70) * 16), c = [(ci % 4) / 4 + 0.002, 1 - ((ci >> 2) + 1) / 4 + 0.002, (ci % 4 + 1) / 4 - 0.002, 1 - (ci >> 2) / 4 - 0.002], a = (sg > 0) === (X ? n < 0 : n > 0) ? u : u + s, b = a === u ? u + s : u, f = 0.75 + 0.3 * k(j + 90), A = X ? [p + n * 0.012, y0, e + sg * a] : [e + sg * a, y0, p + n * 0.012], U = X ? [0, 0, sg * (b - a)] : [sg * (b - a), 0, 0]; K.face('nnBill', A, U, [0, s, 0], X ? [n, 0, 0] : [0, 0, n], c, [f, f, f]); };
        put(y, i); if (fit(u, u + s, y + 2 * s + 0.06) && k(i + 110) > 0.35) put(y + s + 0.05, i + 300); u += s + (k(i + 130) < 0.3 ? 0.5 : 0.06);
      }
      let m = 0; while (m + 0.25 <= L && fit(0, m + 0.25, 4.1)) m += 0.25; if (m > 0.9) { // the pipe along it, and down
        const C = [0.42, 0.45, 0.5], at1 = (u, y) => (X ? [p + n * 0.07, y, e + sg * u] : [e + sg * u, y, p + n * 0.07]); for (const y of [3.72, 3.9]) { K.tube('nnSteel', at1(0.06, y), at1(m, y), 0.032, C, 8); for (let u = 0.3; u < m; u += 1.1) B('nnSteel', u, u + 0.05, y - 0.06, y + 0.06, 0.09, mul(C, 0.8)); }
        K.tube('nnSteel', at1(m, 3.9), at1(m, 0.02), 0.032, C, 8); if (top(0) > 5.2) { B('nnSteel', 0.35, 1.15, 4.3, 4.9, 0.03, [0.3, 0.32, 0.36]); for (let j = 0; j < 5; j++) B('nnSteel', 0.4, 1.1, 4.36 + j * 0.1, 4.4 + j * 0.1, 0.055, [0.55, 0.58, 0.62]); }
        if (m > 1.5) { B('nnSteel', m - 0.62, m - 0.12, 3.0, 3.6, 0.13, [0.4, 0.44, 0.42]); B('nnTube', m - 0.52, m - 0.44, 3.46, 3.5, 0.14, [0.4, 1.5, 0.7], { raw: true }); }
      }
    });
  }
  // steps of steel and concrete, 0.25 m high and 0.5 m deep: down from h1 at x (or z) = e, along dir ('E' 'W' 'S' 'N'), its middle at c, wd wide
  function steps(w, dir, e, c, wd, h0, h1) {
    const K = kit(w), n = Math.round((h1 - h0) / 0.25), sg = dir === 'E' || dir === 'S' ? 1 : -1, X = dir === 'E' || dir === 'W';
    for (let i = 0; i < n; i++) {
      const top = h1 - i * 0.25, a = e + sg * i * 0.5, b = a + sg * 0.5, lo = Math.min(a, b), hi = Math.max(a, b), B = X ? [lo, c - wd / 2, hi, c + wd / 2] : [c - wd / 2, lo, c + wd / 2, hi];
      stop(w, B[0], h0, B[1], B[2], top, B[3], 'metal');
      K.draw(() => { K.box('nnConc', B[0], h0, B[1], B[2], top, B[3], { c: [0.78, 0.78, 0.82], uv: 3 }); const f = b - sg * 0.07, q = X ? [Math.min(f, b), B[1] + 0.05, Math.max(f, b), B[3] - 0.05] : [B[0] + 0.05, Math.min(f, b), B[2] - 0.05, Math.max(f, b)]; K.box('nnPlas', q[0], top - 0.03, q[1], q[2], top + 0.006, q[3], { c: [0.85, 0.62, 0.12], g: 0 }); });
    }
    // (a string of painted steel up either side, over the ends of the steps)
    { const L = n * 0.5, g = gk('string' + n, () => { const s = new THREE.Shape(); s.moveTo(0, h1 + 0.04); s.lineTo(0.5, h1 + 0.04); s.lineTo(L, h0 + 0.29); s.lineTo(L, h0); s.lineTo(L - 0.35, h0); s.lineTo(0.35, h1 - 0.42); s.lineTo(0, h1 - 0.42); s.closePath(); const e2 = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false, steps: 1 }); return e2; });
      for (const f of [-1, 1]) K.draw(() => { const o = c + f * (wd / 2 + 0.002) + (f > 0 ? 0 : -0.035), m = X ? (sg > 0 ? MM(e, 0, o) : MM(e, 0, o + 0.035, 0, Math.PI, 0)) : (sg > 0 ? MM(o + 0.035, 0, e, 0, -Math.PI / 2, 0) : MM(o, 0, e, 0, Math.PI / 2, 0)); K.geo('nnSteel', g, m, [0.24, 0.31, 0.35]); }); }
    return n * 0.5;
  }
  // the railing that goes down with a flight: one pane of steel between two bars, posts a metre apart. From u0 to u1 along it (dir sg, along x
  // or z from e, on the line o), its top at the height t0 - u / 2; what stops you is the row of boxes its makers lay
  function slope(w, X, e, sg, o, u0, u1, t0) {
    const K = kit(w), P = (u, y) => (X ? [e + sg * u, y, o] : [o, y, e + sg * u]), c = [0.34, 0.38, 0.44], top = (u) => t0 - u / 2;
    K.draw(() => {
      for (const s of [-1, 1]) { const a = P(u0, top(u0) - 0.94), d = 0.013 * s; K.face('nnSteel', X ? [a[0], a[1], a[2] + d] : [a[0] + d, a[1], a[2]], X ? [sg * (u1 - u0), (u0 - u1) / 2, 0] : [0, (u0 - u1) / 2, sg * (u1 - u0)], [0, 0.84, 0], X ? [0, 0, s] : [s, 0, 0], [0, 0, (u1 - u0) / 2, 0.42], mul(c, 0.8)); }
      for (const [h, r, k] of [[0, 0.032, 1.5], [-0.12, 0.016, 1], [-0.95, 0.02, 1]]) { let p = P(u0, top(u0) + h); for (let u = u0; u < u1 - 0.01;) { u = Math.min(u1, u + 2.5); const q = P(u, top(u) + h); K.tube('nnSteel', p, q, r, mul(c, k), 7); p = q; } }
      for (let u = u0 + 0.04; u <= u1; u += 1) K.tube('nnSteel', P(u, top(u) - 1.1), P(u, top(u)), 0.026, mul(c, 1.2), 6);
    });
  }
  // a railing from (x0, z0) to (x1, z1), its foot at y: a steel box to lean on, 1.05 m high; drawn as posts and three bars, or as a glazed panel
  function rail(w, x0, z0, x1, z1, y, o) {
    if (Math.hypot(x1 - x0, z1 - z0) < 0.3) return; const K = kit(w), X = Math.abs(x1 - x0) > Math.abs(z1 - z0), t = 0.07, c = (o && o.c) || [0.34, 0.36, 0.42], L = X ? x1 - x0 : z1 - z0; stop(w, X ? x0 : x0 - t, y, X ? z0 - t : z0, X ? x1 : x0 + t, y + 1.05, X ? z0 + t : z1, 'metal');
    K.draw(() => { const n = Math.max(1, Math.round(L / 1.6)); for (let i = 0; i <= n; i++) { const u = (X ? x0 : z0) + 0.04 + (L - 0.08) * i / n, p = X ? [u, z0] : [x0, u]; K.box('nnSteel', p[0] - 0.035, y, p[1] - 0.035, p[0] + 0.035, y + 1.0, p[1] + 0.035, { c, g: 0, sk: 'tb' }); } const B = (a, b, h, k) => K.box('nnSteel', X ? x0 : x0 - h, a, X ? z0 - h : z0, X ? x1 : x0 + h, b, X ? z0 + h : z1, { c: mul(c, k), g: 0 }); B(y + 0.99, y + 1.05, 0.05, 1.3); B(y + 0.08, y + 0.92, 0.014, 0.75); });
  }
  // a low house: its roof (6 m) is walked on. o: { stair: 'W' | 'E' (a flight up inside its footprint along that side, from the south or, s < 0, the north end), gaps: [{ side, a, b }] openings in the roof's edge }
  function low(w, R, o) {
    const K = kit(w), k = hsh(R.x0, R.z0, 350), c = TINT[Math.floor(k * 97 % TINT.length)], SW = 3 /* (whole metres: what is left of a cell beside the house was its roof to the plan of the ways) */, gaps = (o.gaps || []).slice(), B = { x0: R.x0, z0: R.z0, x1: R.x1, z1: R.z1 };
    if (o.stair) {
      const W0 = o.stair === 'W', sx = W0 ? R.x0 + SW / 2 : R.x1 - SW / 2, up = o.up || 1, zt = up > 0 ? R.z0 + 2.2 : R.z1 - 2.2;   // (up 1: its head at the north end)
      if (W0) B.x0 += SW; else B.x1 -= SW;
      steps(w, up > 0 ? 'S' : 'N', zt, sx, SW - 0.2, 0, ROOF); both(w, 'nnConc', sx - SW / 2, 0, up > 0 ? R.z0 : zt, sx + SW / 2, ROOF, up > 0 ? zt : R.z1, { c: mul(c, 0.8), uv: 3 });
      const s = up > 0 ? 'z0' : 'z1', a = up > 0 ? R.z0 : zt, b = up > 0 ? zt : R.z1; gaps.push({ side: W0 ? 'W' : 'E', a, b }); const ex = W0 ? R.x0 + 0.1 : R.x1 - 0.1; rail(w, ex, a, ex, b, ROOF); rail(w, sx - SW / 2, up > 0 ? R.z0 + 0.1 : R.z1 - 0.1, sx + SW / 2, up > 0 ? R.z0 + 0.1 : R.z1 - 0.1, ROOF);
      // (the flight's open side: a rail that comes down with it, in lengths of a metre)
      for (let i = 0; i < 10; i++) { const y = ROOF - 0.5 * i, z0 = zt + (up > 0 ? i + 0.5 : -i - 1.5); stop(w, ex - 0.07, y - 0.5, z0, ex + 0.07, y + 0.62, z0 + 1, 'metal'); }
      slope(w, false, zt, up > 0 ? 1 : -1, ex, 0.5, 10.5, ROOF + 1.12);
      { const n = W0 ? -1 : 1, g = up > 0 ? 1 : -1; dress(w, true, sx + n * SW / 2, n, zt - g * 2.2, g, 2.2, () => ROOF); dress(w, true, sx + n * (SW - 0.2) / 2, n, zt, g, 12, (u) => ROOF - 0.45 - u / 2); dress(w, false, zt - g * 2.2, -g, sx - SW / 2, 1, SW, () => ROOF); }
      o.stairAt = { x: sx, z: up > 0 ? zt + 12 : zt - 12, up };
    }
    stop(w, B.x0, 0, B.z0, B.x1, ROOF, B.z1); const O = { c, shop: true, seed: Math.floor(k * 90) + 7 }, sW = o.stair === 'W', sE = o.stair === 'E';
    front(w, 'x', B.x0, B.z0, B.z1, -1, 0, ROOF, sW ? { c, plain: true } : O); front(w, 'x', B.x1, B.z0, B.z1, 1, 0, ROOF, sE ? { c, plain: true } : O); front(w, 'z', B.z0, B.x0, B.x1, -1, 0, ROOF, O); front(w, 'z', B.z1, B.x0, B.x1, 1, 0, ROOF, O);
    K.draw(() => K.face('nnAsph', [B.x0, ROOF, B.z1], [B.x1 - B.x0, 0, 0], [0, 0, B.z0 - B.z1], [0, 1, 0], [B.x0 / 4, -B.z1 / 4, B.x1 / 4, -B.z0 / 4], [1.0, 1.08, 1.1]));
    // the roof's edge: a wall a metre high, with the openings
    const hue = HUE[Math.floor(hsh(R.z1, R.x0, 351) * 8)][0], edge = (side, a0, a1) => { let s = a0; const gs = gaps.filter((g) => g.side === side).sort((p, q) => p.a - q.a), put = (a, b) => { if (b - a < 0.2) return; const t = 0.24, Q = side === 'N' ? [a, B.z0, b, B.z0 + t] : side === 'S' ? [a, B.z1 - t, b, B.z1] : side === 'W' ? [B.x0, a, B.x0 + t, b] : [B.x1 - t, a, B.x1, b]; both(w, 'nnConc', Q[0], ROOF, Q[1], Q[2], ROOF + 1, Q[3], { c: mul(c, 0.9), uv: 3, g: 0 });
      // (a line of tube along its outer face, a dimmer one within that lights the roof)
      const X = side === 'N' || side === 'S', o1 = side === 'N' || side === 'W' ? -1 : 1, e0 = o1 < 0 ? (X ? Q[1] : Q[0]) : (X ? Q[3] : Q[2]), e1 = e0 - o1 * t, ln = (p, y, c0, d, on) => { const u = Math.min(p, p + d), v = Math.max(p, p + d); K.box(on ? 'nnTube' : 'nnPlas', X ? a + 0.05 : u, y, X ? u : a + 0.05, X ? b - 0.05 : v, y + 0.06, X ? v : b - 0.05, { c: on ? c0 : [0.4, 0.4, 0.42], raw: on, g: 0, st: 30 }); };
      const on = live(a + e0, b - e0, 4, 0.4), on2 = live(b + e0, a, 5, 0.6); for (let u = a + 1.2; u < b; u += 3.6) { if (on) K.emit(X ? u : e0 + o1 * 0.9, ROOF + 0.9, X ? e0 + o1 * 0.9 : u, hue, 0.55, 3.4); if (on2) K.emit(X ? u : e1 - o1 * 0.9, ROOF + 0.9, X ? e1 - o1 * 0.9 : u, [1, 0.84, 0.66], 1.0, 4.6); }
      K.draw(() => { ln(e0, ROOF + 0.82, mul(hue, 1.9), o1 * 0.05, on); ln(e1, ROOF + 0.74, [1.5, 1.2, 0.86], -o1 * 0.04, on2); K.box('nnSteel', X ? a : Q[0] - 0.05, ROOF + 0.98, X ? Q[1] - 0.05 : a, X ? b : Q[2] + 0.05, ROOF + 1.03, X ? Q[3] + 0.05 : b, { c: [0.5, 0.52, 0.56], g: 0, st: 6 }); }); }; for (const g of gs) { put(s, g.a); s = Math.max(s, g.b); } put(s, a1); };
    edge('N', B.x0, B.x1); edge('S', B.x0, B.x1); edge('W', B.z0 + 0.24, B.z1 - 0.24); edge('E', B.z0 + 0.24, B.z1 - 0.24);
    w.platTops.push({ x0: B.x0 + 1, z0: B.z0 + 1, x1: B.x1 - 1, z1: B.z1 - 1, y: ROOF, cx: (B.x0 + B.x1) / 2, cz: (B.z0 + B.z1) / 2 });
    return B;
  }
  // what stands on a low roof: coolers, a tank on legs, a sign on its frame over the street
  function roofThings(w, rng, B, keep, out) {
    const free = (x0, z0, x1, z1) => x0 > B.x0 + 0.9 && z0 > B.z0 + 0.9 && x1 < B.x1 - 0.9 && z1 < B.z1 - 0.9 && !keep.some((k) => x1 > k[0] && x0 < k[2] && z1 > k[1] && z0 < k[3]); let n = 0;
    if (out) roofBoard(w, B, out, keep);
    const KIND = [[tank, 0.85, 0.85], [cooler, 1.0, 0.5], [duct, 1.25, 0.35], [cooler, 1.0, 0.5], [vents, 0.6, 0.35]];
    for (let t = 0; t < 46 && n < KIND.length; t++) {
      const [fn, a, b] = KIND[n], q = rng.int(0, 3), hx = q % 2 ? b : a, hz = q % 2 ? a : b, x = Math.round(rng.range(B.x0 + 1, B.x1 - 1) * 2) / 2, z = Math.round(rng.range(B.z0 + 1, B.z1 - 1) * 2) / 2; if (!free(x - hx - 1.1, z - hz - 1.1, x + hx + 1.1, z + hz + 1.1)) { if (t % 9 === 8) KIND.splice(n, 1); continue; }
      keep.push([x - hx - 0.9, z - hz - 0.9, x + hx + 0.9, z + hz + 0.9]); fn(w, x, ROOF, z, q); n++;
    }
  }
  // a big sign that stands on the roof's edge over the street (out: -1 north, 1 south): a steel case on a closed foot, struts behind it
  function roofBoard(w, B, out, keep) {
    const K = kit(w), L = B.x1 - B.x0, hw = Math.min(3.1, L / 2 - 1.6); if (hw < 1.8) return; const k = hsh(B.x0, B.z1, 352), x = (B.x0 + B.x1) / 2 + (k - 0.5) * (L - 2 * hw - 2.4), e = out < 0 ? B.z0 : B.z1, z = e - out * 0.42, y0 = ROOF + 1.15, hh = hw / 4, y1 = y0 + hh * 2 + 0.2, i = Math.floor(hsh(B.z0, B.x1, 353) * 32), hu = HUE[WIDE[i][0]][0];
    keep.push([x - hw - 0.9, Math.min(e, e - out * 2.4), x + hw + 0.9, Math.max(e, e - out * 2.4)]); stop(w, x - hw - 0.1, ROOF, z - 0.14, x + hw + 0.1, y1, z + 0.14, 'metal');
    const on = live(x, z, 6, 0.55); if (on) for (const t of [-0.6, 0, 0.6]) { K.emit(x + hw * t, y0, z + out * 1.5, hu, 0.95, 5); K.emit(x + hw * t, y0 + 0.4, z - out * 1.6, [1, 0.86, 0.7], 0.8, 5); }
    K.draw(() => {
      K.box('nnSteel', x - hw - 0.1, y0, z - 0.14, x + hw + 0.1, y1, z + 0.14, { c: [0.2, 0.2, 0.23], g: 0 }); K.box('nnSlat', x - hw - 0.05, ROOF, z - 0.1, x + hw + 0.05, y0, z + 0.1, { c: [0.5, 0.52, 0.56], uv: 1, g: 0 });
      K.pic('nnSign', x, (y0 + y1) / 2, z + out * 0.15, [out, 0, 0], hw, hh, [0, 0, out], cellW(i), on ? 1.15 : -0.5); if (on) K.halo(x, (y0 + y1) / 2, z + out * 0.13, [0, 0, out], hw * 1.5, hu, 0.22, hh * 2.6);
      for (let u = -hw + 0.3; u <= hw; u += (2 * hw - 0.6) / 4) { K.box('nnSteel', x + u - 0.04, ROOF, z - out * 0.14 - 0.04, x + u + 0.04, y1, z - out * 0.14 + 0.04, { c: [0.46, 0.5, 0.54], g: 0 }); K.tube('nnSteel', [x + u, y1 - 0.2, z - out * 0.16], [x + u, ROOF, z - out * 0.5], 0.03, [0.46, 0.5, 0.54], 6); }
      for (const v of [y0 + 0.3, y1 - 0.3]) K.box('nnSteel', x - hw, v - 0.03, z - out * 0.14 - 0.05, x + hw, v + 0.03, z - out * 0.14 + 0.05, { c: [0.46, 0.5, 0.54], g: 0 });
    });
  }
  // the round mouth of a fan: a dark pit, five blades, rings of wire over it (at a, b on the face that looks along +z at d)
  function fan(T, a, b, d, r) {
    const K = T.K, ring = (q) => gk('ring' + q, () => new THREE.TorusGeometry(q, 0.008, 5, 22)), disc = gk('disc', () => new THREE.CircleGeometry(1, 24));
    K.draw(() => { const m = T.m.clone().multiply(MM(a, b, d + 0.004)), s = m.clone().scale(V(r, r, 1)); K.geo('nnBlack', disc, s, [1, 1, 1], true); for (const q of [0.97, 0.7, 0.42]) K.geo('nnSteel', ring(+(r * q).toFixed(3)), m.clone().multiply(MM(0, 0, 0.03)), [0.62, 0.64, 0.66]); });
    for (let i = 0; i < 5; i++) { const g = i * 1.2566 + 0.4; T.tube('nnSteel', [a + Math.cos(g) * r * 0.16, b + Math.sin(g) * r * 0.16, d + 0.012], [a + Math.cos(g) * r * 0.88, b + Math.sin(g) * r * 0.88, d + 0.012], r * 0.1, [0.3, 0.32, 0.35], 4); } T.tube('nnSteel', [a, b, d], [a, b, d + 0.04], r * 0.2, [0.5, 0.52, 0.54], 12);
  }
  function cooler(w, x, y, z, q) {
    const T = at(w, x, y, z, q), c = [0.80, 0.80, 0.77]; T.stop(-1.0, 0, -0.45, 1.0, 1.25, 0.45, 'metal'); T.box('nnSteel', -1.0, 0.1, -0.45, 1.0, 1.22, 0.45, { c, uv: 2, g: 0.2 }); T.box('nnSteel', -1.03, 1.2, -0.48, 1.03, 1.25, 0.48, { c: mul(c, 0.85), g: 0 }); for (const s of [-0.8, 0.8]) T.box('nnConc', s - 0.12, 0, -0.42, s + 0.12, 0.1, 0.42, { c: [0.7, 0.7, 0.7], g: 0 });
    for (const s of [-0.5, 0.5]) fan(T, s, 0.66, 0.45, 0.4); T.box('nnPlas', -0.006, 0.12, 0.448, 0.006, 1.2, 0.456, { c: [0.2, 0.2, 0.2], g: 0 }); for (let i = 0; i < 9; i++) T.box('nnSteel', -0.9, 0.22 + i * 0.1, -0.47, 0.9, 0.25 + i * 0.1, -0.45, { c: [0.5, 0.5, 0.5], g: 0, st: 9 });
    T.tube('nnPlas', [1.0, 0.5, -0.2], [1.14, 0.5, -0.2], 0.03, [0.2, 0.2, 0.2], 6); T.tube('nnPlas', [1.14, 0.5, -0.2], [1.14, 0.03, -0.2], 0.03, [0.2, 0.2, 0.2], 6);
  }
  // a tank of water on its frame
  function tank(w, x, y, z, q) {
    const T = at(w, x, y, z, q), c = [0.74, 0.78, 0.80], f = [0.42, 0.46, 0.50]; T.stop(-0.8, 0, -0.8, 0.8, 2.75, 0.8, 'metal'); for (const a of [-0.7, 0.7]) for (const b of [-0.7, 0.7]) T.box('nnSteel', a - 0.06, 0, b - 0.06, a + 0.06, 0.75, b + 0.06, { c: f, g: 0 });
    T.box('nnSteel', -0.8, 0.66, -0.8, 0.8, 0.78, 0.8, { c: f, g: 0 }); for (const s of [-0.7, 0.7]) { T.tube('nnSteel', [-0.7, 0.05, s], [0.7, 0.66, s], 0.025, f, 5); T.tube('nnSteel', [0.7, 0.05, s], [-0.7, 0.66, s], 0.025, f, 5); } T.box('nnBlack', -0.62, 0.02, -0.62, 0.62, 0.62, 0.62, { raw: true, g: 0 });
    T.tube('nnSteel', [0, 0.78, 0], [0, 2.4, 0], 0.76, c, 20); for (const h of [0.82, 1.3, 1.8, 2.34]) T.tube('nnSteel', [0, h, 0], [0, h + 0.05, 0], 0.78, mul(c, 0.72), 20); const cone = gk('cone', () => new THREE.CylinderGeometry(0.16, 0.8, 0.3, 20, 1)); T.K.draw(() => T.K.geo('nnSteel', cone, T.m.clone().multiply(MM(0, 2.55, 0)), mul(c, 0.9))); T.tube('nnSteel', [0, 2.66, 0], [0, 2.75, 0], 0.18, f, 12);
    for (const s of [-0.14, 0.14]) T.tube('nnSteel', [s, 0.1, 0.8], [s, 2.5, 0.8], 0.018, f, 5); for (let i = 0; i < 8; i++) T.tube('nnSteel', [-0.14, 0.3 + i * 0.29, 0.8], [0.14, 0.3 + i * 0.29, 0.8], 0.014, f, 5); T.tube('nnPlas', [-0.66, 0, 0.3], [-0.66, 0.9, 0.3], 0.05, [0.3, 0.32, 0.5], 8);
  }
  // a run of duct along the roof, its mouth turned up
  function duct(w, x, y, z, q) {
    const T = at(w, x, y, z, q), c = [0.72, 0.74, 0.77]; T.stop(-1.25, 0, -0.3, 0.65, 0.7, 0.3, 'metal'); T.stop(0.65, 0, -0.3, 1.25, 1.35, 0.3, 'metal'); T.box('nnSteel', -1.25, 0.14, -0.28, 1.22, 0.68, 0.28, { c, g: 0 }); T.box('nnSteel', 0.66, 0.14, -0.28, 1.22, 1.2, 0.28, { c, g: 0 }); for (const a of [-1.2, -0.6, 0.0, 0.6]) T.box('nnSteel', a - 0.03, 0.12, -0.3, a + 0.03, 0.7, 0.3, { c: mul(c, 0.75), g: 0 });
    for (const a of [-0.9, 0.3]) T.box('nnConc', a - 0.1, 0, -0.3, a + 0.1, 0.14, 0.3, { c: [0.7, 0.7, 0.7], g: 0 }); T.box('nnSteel', 0.62, 1.2, -0.32, 1.26, 1.35, 0.32, { c: mul(c, 0.8), g: 0 }); fan(T, 0.94, 0.9, 0.28, 0.2);
  }
  function vents(w, x, y, z, q) {
    const T = at(w, x, y, z, q); T.stop(-0.55, 0, -0.25, 0.55, 0.95, 0.25, 'metal'); T.box('nnConc', -0.55, 0, -0.25, 0.55, 0.18, 0.25, { c: [0.75, 0.75, 0.76], g: 0 }); const cap = gk('vcap', () => new THREE.LatheGeometry([[0.1, 0], [0.19, 0.02], [0.21, 0.1], [0.17, 0.2], [0.08, 0.26], [0, 0.27]].map((p) => new THREE.Vector2(p[0], p[1])), 14)); for (const a of [-0.34, 0, 0.34]) { const h = a ? 0.62 : 0.5; T.tube('nnSteel', [a, 0.18, 0], [a, h, 0], 0.1, [0.6, 0.62, 0.64], 12); T.K.draw(() => T.K.geo('nnSteel', cap, T.m.clone().multiply(MM(a, h, 0)), [0.78, 0.8, 0.82])); }
  }

  // ================================================================ the railway
  // Its deck lies along x at z = zr: a platform either side of the track, the track half a metre lower. A train of three cars runs its
  // whole length in under three seconds, first one way, then the other. All of it comes from one clock, m.t (w.movers[0], as the works'
  // plates have it: the host's clock is everyone's, js/coop/sync.js), so it is where it is on every screen
  const RW = NN.RAIL = { HW: 4.5, TR: 1.7, Y: 6, YT: 5.5, UND: 4.9 }, TR = NN.TRAIN = { L: 37, hw: 1.42, y0: 0.35, h: 3.7, V: 27, EVERY: 24, WARN: 4.5, FOE: 0.4, ME: 0.2, OUT: 16 };
  // where the head of the train is t seconds into its round, or null: { x0, x1, dir, w: 0..1 how near its coming is }
  NN.trainAt = (w, t) => {
    const P = TR.EVERY, t2 = ((t % (2 * P)) + 2 * P) % (2 * P), dir = t2 < P ? 1 : -1, p = t2 % P, W = w.W, run = (W + 2 * TR.OUT + TR.L) / TR.V, go = P - run - 0.5, s = (p - go) * TR.V, enter = go + TR.OUT / TR.V, warn = p > enter - TR.WARN && p < go + (W + TR.OUT + TR.L) / TR.V ? Math.min(1, (p - enter + TR.WARN) / TR.WARN) : 0;
    if (s < 0 || p > go + run) return { on: false, dir, warn }; const head = -TR.OUT + s, a = head - TR.L; return { on: true, dir, warn, x0: dir > 0 ? a : W - head, x1: dir > 0 ? head : W - a };
  };
  function railway(w, rng, zr, W, o) {
    const K = kit(w), y = RW.Y, yt = RW.YT, zN = zr - RW.HW, zS = zr + RW.HW, a = zr - RW.TR, b = zr + RW.TR, cc = [0.70, 0.71, 0.76];
    const c1 = stop(w, 0, RW.UND, zN, W, y, a), c2 = stop(w, 0, RW.UND, a, W, yt, b), c3 = stop(w, 0, RW.UND, b, W, y, zS); for (const c of [c1, c2, c3]) c.tag = 'bridge'; void c2;
    K.draw(() => {
      const top = (z0, z1, h, mk, c, uv) => K.face(mk, [0, h, z1], [W, 0, 0], [0, 0, z0 - z1], [0, 1, 0], [0, -z1 / uv, W / uv, -z0 / uv], c, { st: 2.8 });
      top(zN, a, y, 'nnPave', [0.95, 0.95, 1], 2); top(b, zS, y, 'nnPave', [0.95, 0.95, 1], 2); top(a, b, yt, 'nnAsph', [0.95, 0.9, 0.86], 2);
      K.face('nnConc', [0, yt, a], [W, 0, 0], [0, y - yt, 0], [0, 0, 1], [0, 0, W / 3, 0.17], cc); K.face('nnConc', [0, yt, b], [W, 0, 0], [0, y - yt, 0], [0, 0, -1], [0, 0, W / 3, 0.17], cc);
      // (the line at the platform's edge)
      for (const [p, q] of [[a - 0.75, a - 0.4], [b + 0.4, b + 0.75]]) K.face('nnPlas', [0, y + 0.012, q], [W, 0, 0], [0, 0, p - q], [0, 1, 0], [0, 0, 1, 1], [0.95, 0.68, 0.08], { st: 3 });
      // the girders and what is seen from under them
      for (const [z, n] of [[zN, -1], [zS, 1]]) { K.face('nnSteel', [0, RW.UND, z], [W, 0, 0], [0, y - RW.UND, 0], [0, 0, n], [0, 0, W / 2, 0.55], [0.30, 0.42, 0.44]); K.box('nnSteel', 0, RW.UND - 0.02, z - 0.16, W, RW.UND + 0.08, z + 0.16, { c: [0.28, 0.38, 0.40], uv: 2 }); K.box('nnSteel', 0, y - 0.12, z - 0.12, W, y + 0.02, z + 0.12, { c: [0.28, 0.38, 0.40], uv: 2 }); for (let x = 1.5; x < W; x += 3) K.box('nnSteel', x - 0.05, RW.UND, Math.min(z, z + n * 0.13), x + 0.05, y - 0.1, Math.max(z, z + n * 0.13), { c: [0.26, 0.36, 0.38], g: 0, st: 6 }); }
      K.face('nnConc', [0, RW.UND, zN], [W, 0, 0], [0, 0, zS - zN], [0, -1, 0], [0, 0, W / 3, 3], [0.6, 0.6, 0.64], { st: 3.5 });
      // the track: sleepers and two rails
      for (let x = 0.5; x < W; x += 0.9) K.box('nnConc', x - 0.14, yt, zr - 1.25, x + 0.14, yt + 0.05, zr + 1.25, { c: [0.5, 0.48, 0.47], sk: 'b', g: 0, st: 6 });
      for (const s of [-0.72, 0.72]) { K.box('nnGloss', 0, yt + 0.05, zr + s - 0.035, W, yt + 0.14, zr + s + 0.035, { c: [0.55, 0.52, 0.5], g: 0, st: 3 }); }
    });
    // piers under it, a beam across each pair
    for (let x = 6; x < W - 3; x += 12) { if (Math.abs(x - W / 2) < 4) continue; for (const s of [-1, 1]) both(w, 'nnConc', x - 0.55, 0, zr + s * 3.3 - 0.55, x + 0.55, RW.UND, zr + s * 3.3 + 0.55, { c: [0.66, 0.67, 0.72], uv: 3 }); }
    // the rails along its outer edges, open where a flight or a footbridge comes up
    for (const [z, side] of [[zN + 0.07, 'N'], [zS - 0.07, 'S']]) { let s = 0; for (const g of (o.gaps || []).filter((g0) => g0.side === side).sort((p, q) => p.a - q.a).concat([{ a: W, b: W }])) { if (g.a - s > 0.3) rail(w, s, z, g.a, z, y); s = Math.max(s, g.b); } }
    // the masts for the wire, on the outer edge of the platforms; the wires
    for (let x = 9; x < W - 4; x += 15) { const g = (o.gaps || []).some((q) => q.side === 'N' && x > q.a - 0.5 && x < q.b + 0.5); if (g) continue; const z = zN + 0.28; stop(w, x - 0.12, y, z - 0.12, x + 0.12, y + 5.4, z + 0.12, 'metal'); K.draw(() => { K.box('nnSteel', x - 0.11, y, z - 0.11, x + 0.11, y + 5.4, z + 0.11, { c: [0.36, 0.42, 0.44], g: 0 }); K.box('nnSteel', x - 0.05, y + 5.0, z, x + 0.05, y + 5.12, zr + 0.4, { c: [0.36, 0.42, 0.44], g: 0 }); K.tube('nnSteel', [x, y + 5.3, z], [x, y + 5.06, zr], 0.02, [0.3, 0.3, 0.3], 5); K.tube('nnPlas', [x, y + 5.0, zr], [x, y + 4.7, zr], 0.05, [0.5, 0.3, 0.2], 6); }); }
    K.draw(() => { for (const [h, r] of [[4.68, 0.018], [5.05, 0.014]]) K.tube('nnPlas', [0, y + h, zr], [W, y + h, zr], r, [0.12, 0.12, 0.13], 5); });
    // the mouths of its tunnels in the houses either end, each shut to walkers by a gate of light the train comes through
    for (const s of [0, 1]) mouth(w, s, zr, W);
    // red lamps and a bell at the foot of each end and along the platforms: when they flash, it is coming
    const lampsAt = []; for (const x of [2.2, W / 2 - 9, W / 2 + 9, W - 2.2]) for (const [z, n] of [[zN + 0.35, 1], [zS - 0.35, -1]]) { if ((o.gaps || []).some((q) => q.side === (n > 0 ? 'N' : 'S') && x > q.a - 0.5 && x < q.b + 0.5)) continue; stop(w, x - 0.09, y, z - 0.09, x + 0.09, y + 3.0, z + 0.09, 'metal'); K.draw(() => { K.box('nnSteel', x - 0.05, y, z - 0.05, x + 0.05, y + 3.0, z + 0.05, { c: [0.8, 0.66, 0.1], g: 0 }); K.box('nnPlas', x - 0.5, y + 2.36, z - 0.06, x + 0.5, y + 2.72, z + 0.06, { c: [0.06, 0.06, 0.07], g: 0 }); }); lampsAt.push([x, y + 2.54, z, n]); }
    for (const x of [3, W - 3]) for (const [z, n] of [[zN - 0.2, -1], [zS + 0.2, 1]]) { K.draw(() => K.box('nnPlas', x - 0.5, 5.2, z - 0.06, x + 0.5, 5.56, z + 0.06, { c: [0.06, 0.06, 0.07], g: 0 })); lampsAt.push([x, 5.38, z, n]); }
    const m = { train: true, t: rng.range(0, TR.EVERY * 0.45), period: TR.EVERY * 2, col: null, zr, lamps: lampsAt, foes: new Set(), me: false }; w.movers = w.movers || []; w.movers.push(m);
    // (its box stops shots and sight only: a body is thrown clear of it, never carried or pressed, tick below. Laid over its whole way once, then where it is)
    const c = w.addCollider(-TR.OUT - TR.L, yt + TR.y0, zr - TR.hw, W + TR.OUT + TR.L, yt + TR.h, zr + TR.hw, { surf: 'metal', noGrapple: true }); c.shotOnly = true; c.navIgnore = true; c.noFire = true; c.vis = true; c.alive = false; c.x0 = c.x1 = -500; m.col = c;
    Object.defineProperty(w, 'neonTrain', { value: m, enumerable: false, configurable: true, writable: true });
    w.deferred.push((grp) => { m.mesh = trainMesh(w); m.mesh.visible = false; grp.add(m.mesh); m.red = redLamps(lampsAt); grp.add(m.red); });
    return m;
  }
  function mouth(w, s, zr, W) {
    const K = kit(w), x0 = s ? W : 0, n = s ? -1 : 1, yt = RW.YT, hz = RW.TR, h = 5.4, o = (d) => x0 - n * d, bx = (d0, y0, z0, d1, y1, z1) => { const p = o(d0), q = o(d1); return [Math.min(p, q), y0, z0, Math.max(p, q), y1, z1]; };
    // its insides: floor, sides, roof, black at the end (12 m in: what comes through it comes out of the dark)
    for (const q of [bx(0, yt - 0.6, zr - hz, 12, yt, zr + hz), bx(3, yt, zr - hz - 1, 12, yt + h, zr - hz), bx(3, yt, zr + hz, 12, yt + h, zr + hz + 1), bx(3, yt + h, zr - hz - 1, 12, yt + h + 1, zr + hz + 1), bx(12, yt - 1, zr - hz - 1, 13, yt + h + 1, zr + hz + 1)]) stop(w, ...q);
    const g = w.addCollider(Math.min(x0, x0 + n * 0.06), yt, zr - hz, Math.max(x0, x0 + n * 0.06), yt + h, zr + hz, { surf: 'veil', noGrapple: true }); g.ghost = true; g.noFire = true;
    for (const d of [2.5, 7]) K.emit(o(d), yt + 4, zr, [0.9, 0.7, 0.5], 0.9, 4);
    K.draw(() => {
      const c = [0.5, 0.5, 0.54], q = (O, U, Wv, nn, uv, mk) => K.face(mk || 'nnConc', O, U, Wv, nn, uv, c); q([o(0), yt + 0.001, zr - hz], [-n * 12, 0, 0], [0, 0, 2 * hz], [0, 1, 0], [0, 0, 6, 1.7], 'nnAsph'); q([o(0), yt, zr - hz], [-n * 12, 0, 0], [0, h, 0], [0, 0, 1], [0, 0, 4, 1.8]); q([o(0), yt, zr + hz], [-n * 12, 0, 0], [0, h, 0], [0, 0, -1], [0, 0, 4, 1.8]); q([o(0), yt + h, zr - hz], [-n * 12, 0, 0], [0, 0, 2 * hz], [0, -1, 0], [0, 0, 4, 1.1]);
      K.face('nnBlack', [o(12), yt, zr - hz], [0, 0, 2 * hz], [0, h, 0], [n, 0, 0], [0, 0, 1, 1], [1, 1, 1], { raw: true }); for (const d of [2.5, 7]) for (const z of [zr - hz + 0.06, zr + hz - 0.06]) K.box('nnTube', Math.min(o(d - 0.5), o(d + 0.5)), yt + 3.9, z - 0.03, Math.max(o(d - 0.5), o(d + 0.5)), yt + 3.98, z + 0.03, { c: [2, 1.5, 0.9], raw: true, g: 0 });
      // the frame: concrete, a line of yellow; the bars of light
      for (const [z0, z1, y0, y1] of [[zr - hz - 0.5, zr - hz, yt + 0.5, yt + h + 0.5], [zr + hz, zr + hz + 0.5, yt + 0.5, yt + h + 0.5], [zr - hz, zr + hz, yt + h, yt + h + 0.5]]) K.box('nnConc', Math.min(x0, x0 + n * 0.18), y0, z0, Math.max(x0, x0 + n * 0.18), y1, z1, { c: [0.85, 0.7, 0.24], g: 0 });
      for (let i = 0; i < 5; i++) K.box('nnTube', Math.min(x0 + n * 0.02, x0 + n * 0.05), yt + 0.35 + i * 0.42, zr - hz, Math.max(x0 + n * 0.02, x0 + n * 0.05), yt + 0.375 + i * 0.42, zr + hz, { c: [2.4, 0.18, 0.14], raw: true, g: 0, st: 9 });
    });
  }
  // the red lamps' own light (one mesh: lit and dark as the clock says)
  function redLamps(L) {
    const p = [], ix = [], uv = [], q = (x, y, z, s, n) => { const b = p.length / 3; p.push(x - s, y - s, z, x + s, y - s, z, x + s, y + s, z, x - s, y + s, z); uv.push(0, 0, 1, 0, 1, 1, 0, 1); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); void n; };
    const mk = (s0) => { const k = p.length; p.length = 0; ix.length = 0; uv.length = 0; void k; for (const [x, y, z, n] of L) for (const f of [1, -1]) { q(x + s0 * 0.28, y, z + f * 0.075, 0.13, n); q(x + s0 * 0.28, y, z + f * 0.085, 0.5, n); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.slice(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.slice(), 2)); g.setIndex(ix.slice()); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: gk('haloT', haloTex), color: 0xff2a1c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.castShadow = false; m.frustumCulled = false; return m; };
    const g = new THREE.Group(); g.add(mk(-1), mk(1)); g.name = 'nnRed'; return g;
  }
  // the train: three cars of steel, a dark band of glass lit from within and nobody behind it, a line of light along it; lamps at both ends. Its middle at the origin, its foot on the rails, along x
  function trainMesh(w) {
    const B = new G.Batch(), w2 = { batch: B }, K = { }, L = TR.L, cl = L / 3; void w2;
    const S = [[0.35, 1.30], [0.75, 1.40], [2.6, 1.42], [3.15, 1.28], [3.5, 0.95], [3.68, 0.5], [3.7, 0]], G1 = B._grp('nnRide'), G2 = B._grp('nnTube'), G3 = B._grp('nnSteel'), G4 = B._grp('nnPlas'), G5 = B._grp('nnGlass'); void K;
    const bx = (mk, x0, y0, z0, x1, y1, z1, c) => T0.bxm(B, I4, mk, x0, y0, z0, x1, y1, z1, { tint: c, g: 0, uv: 2 });
    for (let i = 0; i < 3; i++) {
      const a = -L / 2 + i * cl + 0.25, b = a + cl - 0.5, st = [1.0, 1.0, 0.98], lamp = [0.5, 0.12, 0.3][i];
      for (const s of [-1, 1]) for (let j = 0; j < S.length - 1; j++) { const [y0, z0] = S[j], [y1, z1] = S[j + 1], d = Math.hypot(y1 - y0, z1 - z0), nn = [0, -(z1 - z0) / d, s * (y1 - y0) / d]; quad(G1, [[a, y0, s * z0], [b, y0, s * z0], [b, y1, s * z1], [a, y1, s * z1]], nn, [[0, 0], [1, 0], [1, 1], [0, 1]], j > 2 ? mul(st, 0.55) : st); }
      // (the windows, the doors, the line of light)
      for (const s of [-1, 1]) {
        const z = s * 1.425, ds = [a + 2.2, a + cl / 2 - 0.25, b - 2.2]; const F = (mk, x0, x1, y0, y1, q, c) => quad(B._grp(mk), [[x0, y0, s * q], [x1, y0, s * q], [x1, y1, s * q], [x0, y1, s * q]], [0, 0, s], mk === 'nnCar' ? (x1 - x0 > 0.6 ? [[0.004, 0], [0.496, 0], [0.496, 1], [0.004, 1]] : [[0.56, 0.1], [0.7, 0.1], [0.7, 0.95], [0.56, 0.95]]) : [[0, 0], [(x1 - x0) / 2, 0], [(x1 - x0) / 2, (y1 - y0) / 2], [0, (y1 - y0) / 2]], c);
        F('nnPlas', a, b, 1.55, 2.62, Math.abs(z) + 0.004, [0.05, 0.05, 0.06]); for (let x = a + 0.5; x < b - 1.2; x += 1.45) if (!ds.some((q) => Math.abs(q - x - 0.55) < 1.1)) F('nnCar', x, x + 1.12, 1.66, 2.52, Math.abs(z) + 0.008, mul([0.95, 0.97, 0.94], hsh(x, s, 722) < 0.25 ? 0.06 : lamp));
        for (const q of ds) { for (const u of [-0.66, 0.03]) { F('nnRide', q + u, q + u + 0.63, 0.8, 2.56, Math.abs(z) + 0.012, [0.8, 0.8, 0.82]); F('nnCar', q + u + 0.12, q + u + 0.51, 1.5, 2.4, Math.abs(z) + 0.016, mul([0.95, 0.97, 0.94], lamp)); } }
        F('nnPlas', a, b, 1.04, 1.24, Math.abs(z) + 0.024, [0.10, 0.28, 0.34]);
      }
      // its ends, its floor, what is under it and on it
      for (const [x, n] of [[a, -1], [b, 1]]) { for (let j = 0; j < S.length - 1; j++) quad(G1, [[x, S[j][0], -S[j][1]], [x, S[j][0], S[j][1]], [x, S[j + 1][0], S[j + 1][1]], [x, S[j + 1][0], -S[j + 1][1]]], [n, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.9, 0.9, 0.95]); }
      bx('nnPlas', a, 0.33, -1.3, b, 0.36, 1.3, [0.08, 0.08, 0.08]); for (const x of [a + 2, b - 2]) { bx('nnPlas', x - 1.3, 0.12, -1.0, x + 1.3, 0.4, 1.0, [0.12, 0.12, 0.13]); for (const dx of [-0.8, 0.8]) for (const z of [-0.72, 0.72]) tube(B, I4, 'nnSteel', [x + dx, 0.42, z - 0.06], [x + dx, 0.42, z + 0.06], 0.38, [0.3, 0.3, 0.32], 14); }
      bx('nnSteel', a + 3, 3.66, -0.7, b - 3, 3.92, 0.7, [0.6, 0.62, 0.66]); if (i < 2) bx('nnPlas', b, 0.6, -0.9, b + 0.5, 3.2, 0.9, [0.07, 0.07, 0.08]);
    }
    for (const s of [-1, 1]) { const x = s * (L / 2 - 0.25), F = (mk, z0, z1, y0, y1, d, c) => quad(B._grp(mk), [[x + s * d, y0, z0], [x + s * d, y0, z1], [x + s * d, y1, z1], [x + s * d, y1, z0]], [s, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], c); F('nnGlass', -1.12, 1.12, 1.62, 2.86, 0.012, [1, 1, 1]); F('nnSteel', -1.3, 1.3, 0.36, 0.8, 0.02, [0.95, 0.3, 0.12]); for (const z of [-0.98, 0.98]) { F('nnTube', z - 0.2, z + 0.2, 0.98, 1.22, 0.02, [4, 3.9, 3.4]); } F('nnTube', -0.62, 0.62, 2.94, 3.14, 0.014, [2.4, 1.3, 0.2]); }
    // the pantograph
    for (const s of [-1, 1]) { tube(B, I4, 'nnSteel', [2.2, 3.9, s * 0.45], [3.1, 4.5, s * 0.4], 0.03, [0.4, 0.4, 0.42], 6); tube(B, I4, 'nnSteel', [3.1, 4.5, s * 0.4], [2.4, 5.1, s * 0.4], 0.025, [0.4, 0.4, 0.42], 6); } bx('nnSteel', 2.34, 5.08, -0.8, 2.46, 5.13, 0.8, [0.4, 0.4, 0.42]); void G2; void G3; void G4; void G5;
    const g = new THREE.Group(); for (const m of B.build(w.mats, g, true, null)) { m.frustumCulled = false; if (m.material && BARE.includes(m.material.name)) m.castShadow = false; }
    // the light its lamps throw ahead: two broad glows, one at each end
    const hm = new THREE.MeshBasicMaterial({ map: gk('haloT', haloTex), color: 0xfff0d0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), hg = new THREE.PlaneGeometry(1, 1);
    for (const s of [-1, 1]) for (const z of [-0.98, 0.98]) { const h = new THREE.Mesh(hg, hm); h.scale.set(2.2, 2.2, 1); h.position.set(s * (L / 2 + 0.1), 1.1, z); h.rotation.y = Math.PI / 2; h.castShadow = false; h.frustumCulled = false; g.add(h); }
    g.name = 'nnTrain'; return g;
  }
  // one step of its clock. What it does: a foe or you in its way takes the blow once a passing and is thrown out to the nearer platform
  const _d = V(0, 0, 0);
  function tick(w, dt) {
    if (w.nnGuide) guideTick(w);
    const m = w.neonTrain, GM = G.game, S = G.sfx || {}; m.t = (m.t + dt) % m.period; const q = NN.trainAt(w, m.t), c = m.col, on = q.on && q.x1 > -TR.OUT && q.x0 < w.W + TR.OUT, y0 = RW.YT, P = G.player, Gm = G.Gim;
    if (m.red) { const f = q.warn > 0, k = Math.floor(m.t * 2.6) % 2; m.red.visible = f; if (f) { m.red.children[0].visible = !k; m.red.children[1].visible = !!k; } if (f && m.bell !== k) { m.bell = k; bell(w, m); } if (!f) m.bell = -1; }
    if (m.mesh) { m.mesh.visible = on; if (on) { m.mesh.position.set((q.x0 + q.x1) / 2, y0, m.zr); } }
    c.alive = on; if (on) { c.x0 = q.x0 + 0.25; c.x1 = q.x1 - 0.25; } else { c.x0 = c.x1 = -500; if (m.foes.size) m.foes.clear(); m.me = false; m.pass = false; }
    if (!on || !Gm) return;
    const mid = V(Math.max(0, Math.min(w.W, P ? Math.max(q.x0, Math.min(q.x1, P.pos.x)) : w.W / 2)), y0 + 1.6, m.zr); if (S.loopFrom) S.loopFrom('nnTrain', 'flame', mid, 1.5); if (!m.pass) { m.pass = true; if (S.whoosh) S.from ? S.from(mid, { near: 6 }, () => S.whoosh(1.6, 1.1)) : S.whoosh(1.6, 1.1); if (S.rumble && P && P.pos.distanceTo(mid) < 45) S.rumble(2.6, 0.7); }
    if ((m.sh = (m.sh || 0) - dt) <= 0) { m.sh = 0.13; Gm.shake(mid, 0.13, 20); }   // (a tremble, not blow upon blow)
    const inn = (p, r, h) => p.x + r > c.x0 && p.x - r < c.x1 && p.z + r > c.z0 && p.z - r < c.z1 && p.y + h > c.y0 - 0.3 && p.y < c.y1, side = (z) => (z >= m.zr ? 1 : -1);
    for (const e of Gm.foes()) { if (e.pos.y > c.y1 || !inn(e.pos, (e.radius || 0.45) * 0.8, e.height || 1.8) || m.foes.has(e)) continue; m.foes.add(e); const s = side(e.pos.z); if (e.knockback) e.knockback(V(q.dir * 0.35, 0.25, s), 12); Gm.hurtFoe(e, TR.FOE); if (!e.big && !e.boss) Gm.stunFoe(e, 1); G.fx.sparks(e.centerPos(), null, 10, 0xffd8a8, 8); }
    { const a = G.Rooms2 && G.Rooms2.mercAlly, e = a && !a.dead && a.ent; if (e && e.pos && inn(e.pos, 0.4, 1.8)) { const s = side(e.pos.z), z = s > 0 ? c.z1 + 0.6 : c.z0 - 0.6; e.pos.z += s * Math.min(Math.abs(z - e.pos.z), 22 * dt); if (e.pos.y < RW.Y) e.pos.y = RW.Y + 0.02; } }
    if (P && !P.dead && inn(P.pos, P.hw, P.height)) {
      const s = m.me ? m.side : side(P.pos.z); m.side = s; if (!m.me) { m.me = true; Gm.hurtMe(TR.ME, { pos: mid, cause: '電車' }); if (P.addShake) P.addShake(0.7); P.vel.x += q.dir * 4; P.vel.y = Math.max(P.vel.y, 4.5); }
      // (out of its side, over the edge of the platform; by the player's own physics, so no wall is passed)
      const out = s > 0 ? c.z1 + P.hw + 0.08 - P.pos.z : P.pos.z - (c.z0 - P.hw - 0.08), lift = Math.max(0, RW.Y + 0.02 - P.pos.y); w.pp = true; try { if (lift > 0) w.moveBox(P.pos, _d.set(0, lift / dt, 0), dt, P.hw, P.height, {}); w.moveBox(P.pos, _d.set(0, 0, s * Math.min(out, 22 * dt) / dt), dt, P.hw, P.height, {}); } finally { w.pp = false; } P.vel.z = s * 7; P.grounded = false;
    }
    void GM;
  }
  NN.tick = tick;
  // the crossing's bell: two notes of struck steel, near the end it comes from and by you
  function bell(w, m) { const S = G.sfx, P = G.player; if (!S || !S.named || !P) return; const at0 = V(Math.max(4, Math.min(w.W - 4, P.pos.x)), RW.Y + 2.5, m.zr); if (P.pos.distanceTo(at0) > 60) return; S.named('neon:bell', at0, [m.bell], NN.ding); }
  NN.ding = (pos, hi) => G.sfx.make(pos, 0.6, 0.5, (k) => { const f = hi ? 742 : 612; for (const [q, g, d] of [[1, 0.34, 0.42], [2.76, 0.16, 0.24], [5.4, 0.08, 0.1]]) k.tn({ f0: f * q, g, a: 0.002, d }); k.nz({ f: [['bandpass', 3400, 2]], g: 0.12, a: 0.001, d: 0.02 }); });
  { const t0 = F.tickMovers; F.tickMovers = function (w, dt) { if (w.neonTrain) return tick(w, dt); return t0 ? t0.apply(this, arguments) : undefined; }; }

  // ================================================================ things in the street
  const EXTR = (pts, wd, bev) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: wd - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, steps: 1, curveSegments: 4 }); g.translate(0, 0, -wd / 2 + bev); return g; };
  // a body drawn over ribs: each rib is [x, the points of its right half from the sill up to the middle of the top as [z, y]]; its edges
  // are kept where they turn by more than 32 degrees
  const LOFT = (ribs) => {
    const n = ribs[0][1].length, full = ribs.map(([x, P]) => [...P.map(([z, y]) => [x, y, z]), ...P.slice(0, -1).reverse().map(([z, y]) => [x, y, -z])]), N = 2 * n - 1, p = [], t = (...q) => { for (const v of q) p.push(v[0], v[1], v[2]); };
    for (let i = 0; i + 1 < full.length; i++) for (let j = 0; j + 1 < N; j++) { const a = full[i][j], b = full[i + 1][j], c = full[i + 1][j + 1], d = full[i][j + 1]; t(a, b, c); t(a, c, d); }
    for (const [R, f] of [[full[0], 0], [full[full.length - 1], 1]]) for (let j = 0; j < n - 1; j++) { const a = R[j], b = R[N - 1 - j], c = R[N - 2 - j], d = R[j + 1]; if (f) { t(a, b, c); t(a, c, d); } else { t(a, c, b); t(a, d, c); } }
    const m = p.length / 9, fn = [], at0 = new Map(), nr = new Float32Array(p.length), uv = new Float32Array(p.length / 3 * 2), A = V(0, 0, 0), B = V(0, 0, 0), ky = (i) => Math.round(p[i * 3] * 2000) + ',' + Math.round(p[i * 3 + 1] * 2000) + ',' + Math.round(p[i * 3 + 2] * 2000);
    for (let f = 0; f < m; f++) { const o = f * 9; A.set(p[o + 3] - p[o], p[o + 4] - p[o + 1], p[o + 5] - p[o + 2]); B.set(p[o + 6] - p[o], p[o + 7] - p[o + 1], p[o + 8] - p[o + 2]); fn.push(A.clone().cross(B)); for (let k = 0; k < 3; k++) { const q = ky(f * 3 + k); let L = at0.get(q); if (!L) at0.set(q, L = []); L.push(f); } }
    const u = fn.map((v) => v.clone().normalize()); for (let i = 0; i < m * 3; i++) { const f = (i / 3) | 0; A.set(0, 0, 0); for (const g of at0.get(ky(i))) if (u[g].dot(u[f]) > 0.85) A.add(fn[g]); A.normalize(); nr.set([A.x, A.y, A.z], i * 3); uv[i * 2] = p[i * 3] / 2; uv[i * 2 + 1] = (p[i * 3 + 1] + Math.abs(p[i * 3 + 2])) / 2; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex([...Array(m * 3).keys()]); return g;
  };
  const lerpT = (T, x) => { for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * Math.max(0, (x - a[0]) / (b[0] - a[0])); } return T[T.length - 1][1]; };
  // where the ribs of a car stand, close together round its wheels (wh), and its sill there: the arch over the wheel
  const RIB = (x0, x1, wh, R) => { const S = new Set([x0, x0 + 0.03, x0 + 0.1, x1 - 0.1, x1 - 0.03, x1]); for (let x = x0 + 0.25; x < x1 - 0.15; x += 0.3) if (!wh.some((a) => Math.abs(a - x) < R + 0.06)) S.add(+x.toFixed(3)); for (const a of wh) for (let i = -6; i <= 6; i++) S.add(+(a + R * Math.sin(i * Math.PI / 12)).toFixed(3)); for (const a of wh) S.add(a - R - 0.005), S.add(a + R + 0.005); return [...S].sort((a, b) => a - b); };
  const sill = (x, wh, R, lo, ax) => { for (const a of wh) if (Math.abs(x - a) <= R + 0.001) return Math.max(lo, ax + Math.sqrt(Math.max(0, R * R - (x - a) * (x - a)))); return lo; };
  const wheel = (T, a, s, zi, zo, r) => { T.tube('nnPlas', [a, r, s * zi], [a, r, s * zo], r, [0.075, 0.075, 0.08], 20); T.tube('nnBlack', [a, r, s * zo], [a, r, s * (zo + 0.003)], r * 0.68, [1, 1, 1], 16, true); T.tube('nnSteel', [a, r, s * zo], [a, r, s * (zo + 0.02)], r * 0.17, [0.8, 0.8, 0.83], 10); const tor = gk('rim' + r, () => new THREE.TorusGeometry(r * 0.68, 0.018, 6, 22)); T.K.draw(() => T.K.geo('nnSteel', tor, T.m.clone().multiply(MM(a, r, s * zo)), [0.86, 0.87, 0.9])); for (let i = 0; i < 5; i++) { const g = i * 1.2566 + a; T.tube('nnSteel', [a + Math.cos(g) * r * 0.12, r + Math.sin(g) * r * 0.12, s * (zo + 0.006)], [a + Math.cos(g) * r * 0.68, r + Math.sin(g) * r * 0.68, s * (zo + 0.006)], 0.022, [0.76, 0.77, 0.8], 5); } };
  // round a car left for years: weeds along its sills, leaves blown under it, oil it has lost (hl, hw: half its length and breadth)
  function wreck(T, x, z, hl, hw) { T.K.draw(() => { const D = T.K.DEC, k = (i) => hsh(x + i, z - i, 718); if (D.grass === undefined) return; { const p = T.P(0, 0.1, 0); T.K.mark(D.leaves, p[0], 0.028, p[2], 3.2, 2.9, k(1) * 6, 0.8); } for (let i = 0; i < 9; i++) { const u = (i % 5 - 2) / 2 * hl * (0.8 + 0.3 * k(i)), v = (i < 5 ? 1 : -1) * (hw - 0.22 + k(i + 20) * 0.12), p = T.P(u, 0, v); T.K.tuft(p[0], 0, p[2], 0.3 + k(i + 40) * 0.5, k(i + 60)); } }); }
  const THINGS = {
    // drinks from a lit front
    vend(w, x, z, q, k) { const on = live(x, z, 7, 0.3), T = at(w, x, 0, z, q), c = [[0.85, 0.2, 0.2], [0.2, 0.36, 0.8], [0.85, 0.86, 0.9]][Math.floor(k * 3)]; T.stop(-0.52, 0, -0.4, 0.52, 1.9, 0.36, 'metal'); T.box('nnGloss', -0.52, 0.06, -0.4, 0.52, 1.9, 0.34, { c }); T.box('nnPlas', -0.5, 0, -0.38, 0.5, 0.07, 0.3, { c: [0.1, 0.1, 0.1] }); T.pic(on ? 'nnShop' : 'nnShopD', -0.06, 1.28, 0.352, 0.4, 0.5, [0.02, 0.06, 0.1, 0.34], on ? 1.3 : 0.5); T.box(on ? 'nnTube' : 'nnPlas', -0.46, 1.79, 0.34, 0.46, 1.85, 0.36, { c: on ? [1.6, 1.7, 1.8] : [0.5, 0.5, 0.5], raw: on, g: 0 }); T.box('nnPlas', 0.36, 0.9, 0.34, 0.48, 1.5, 0.36, { c: [0.12, 0.12, 0.13], g: 0 }); T.box('nnBlack', -0.4, 0.28, 0.341, 0.26, 0.52, 0.35, { raw: true, g: 0 }); if (on) T.emit(0, 1.3, 0.9, [0.8, 0.92, 1], 1.0, 3); return [1.04, 0.8]; },
    // a stall under a cloth, its lanterns lit, three stools before it
    stall(w, x, z, q, k) {
      const T = at(w, x, 0, z, q), red = k < 0.5, cl = red ? [0.5, 0.14, 0.12] : [0.15, 0.22, 0.4]; let lit0 = 0; T.both('nnPlas', -1.4, 0, -0.2, 1.4, 1.02, 0.45, { c: [0.42, 0.26, 0.15], surf: 'wood' }); T.box('nnPlas', -1.5, 1.02, -0.3, 1.5, 1.08, 0.62, { c: [0.62, 0.42, 0.26], g: 0 }); T.stop(-1.4, 0, -1.0, 1.4, 0.95, -0.7, 'wood'); T.box('nnSteel', -1.4, 0, -1.0, 1.4, 0.95, -0.7, { c: [0.6, 0.6, 0.62] });
      for (const a of [-1.42, 1.42]) for (const b of [-0.95, 0.5]) { T.stop(a - 0.05, 0, b - 0.05, a + 0.05, 2.3, b + 0.05, 'wood'); T.box('nnPlas', a - 0.04, 0, b - 0.04, a + 0.04, 2.3, b + 0.04, { c: [0.4, 0.26, 0.16] }); }
      T.stop(-1.65, 2.3, -1.15, 1.65, 2.5, 0.95, 'cloth'); T.box('nnCloth', -1.65, 2.42, -1.15, 1.65, 2.5, 0.95, { c: cl, g: 0 }); T.box('nnCloth', -1.65, 2.12, 0.93, 1.65, 2.46, 0.95, { c: mul(cl, 1.2), g: 0 });
      for (const a of [-1.1, -0.37, 0.37, 1.1]) { const on = live(x + a, z, 8, 0.34); if (on || hsh(x + a, z, 717) < 0.6) K_lantern(T, a, 2.02, 0.75, on ? (red ? [1, 0.34, 0.12] : [1, 0.72, 0.36]) : null); lit0 += on ? 1 : 0; } for (let i = 0; i < 5; i++) T.tube(i % 2 ? 'nnGloss' : 'nnPlas', [-1.1 + i * 0.5, 1.08, 0.1], [-1.1 + i * 0.5, 1.24 + (i % 3) * 0.05, 0.1], 0.07, [[0.8, 0.8, 0.82], [0.7, 0.2, 0.15], [0.8, 0.76, 0.6]][i % 3], 10);
      for (const a of [-0.9, 0, 0.9]) { T.tube('nnPlas', [a, 0.42, 1.05], [a, 0.5, 1.05], 0.17, [0.7, 0.14, 0.14], 14); T.tube('nnSteel', [a, 0, 1.05], [a, 0.42, 1.05], 0.035, [0.6, 0.6, 0.62], 6); T.stop(a - 0.15, 0, 0.9, a + 0.15, 0.5, 1.2, 'wood'); }
      if (lit0) T.emit(0, 1.7, 0.9, red ? [1, 0.5, 0.2] : [1, 0.76, 0.42], 0.5 * lit0 + 0.3, 4.2); return [3.3, 2.4];
    },
    car(w, x, z, q, k) {
      const T = at(w, x, -0.08, z, q), taxi = k > 0.66, c = taxi ? [0.95, 0.68, 0.06] : [[0.62, 0.64, 0.7], [0.12, 0.13, 0.16], [0.6, 0.08, 0.1], [0.12, 0.2, 0.42]][Math.floor(k * 6) % 4]; T.stop(-2.15, 0, -0.86, 2.15, 0.88, 0.86, 'metal'); T.stop(-1.55, 0.88, -0.74, 0.95, 1.44, 0.74, 'metal');
      const WH = [-1.32, 1.34], R = 0.39, top = [[-2.16, 0.72], [-2.1, 0.88], [-1.95, 0.93], [-1.3, 0.94], [0.9, 0.94], [1.6, 0.87], [2.0, 0.78], [2.1, 0.70], [2.16, 0.60]], hwT = [[-2.16, 0.70], [-2.06, 0.79], [-1.7, 0.835], [-1, 0.85], [1.2, 0.85], [1.8, 0.82], [2.06, 0.74], [2.16, 0.64]];
      const body = gk('carB2', () => LOFT(RIB(-2.16, 2.16, WH, R).map((x) => { const t = lerpT(top, x), h = lerpT(hwT, x), s = sill(x, WH, R, 0.24, 0.33), b = Math.min(0.74, t - 0.08); return [x, [[h - 0.03, s], [h - 0.005, Math.max(s + 0.01, 0.42)], [h, Math.max(s + 0.02, 0.58)], [h - 0.015, Math.max(s + 0.03, b)], [h - 0.1, t - 0.025], [h - 0.3, t], [0, t + 0.012]]]; })));
      // (the glass is one piece, the roof over it and the posts at its corners are painted)
      const gls = gk('carG2', () => LOFT([[-1.56, [[0.70, 0.90], [0.69, 0.905], [0, 0.91]]], [-0.98, [[0.735, 0.90], [0.585, 1.36], [0, 1.38]]], [0.26, [[0.735, 0.90], [0.585, 1.36], [0, 1.38]]], [1.0, [[0.70, 0.90], [0.69, 0.905], [0, 0.91]]]])), roof = gk('carR2', () => LOFT([[-1.06, [[0.56, 1.335], [0.5, 1.37], [0, 1.385]]], [-0.9, [[0.6, 1.345], [0.54, 1.41], [0, 1.43]]], [0.14, [[0.6, 1.345], [0.54, 1.41], [0, 1.43]]], [0.32, [[0.56, 1.335], [0.5, 1.365], [0, 1.38]]]]));
      T.K.draw(() => { T.K.geo('nnGloss', body, T.m, c); T.K.geo('nnGloss', roof, T.m, c); T.K.geo('nnGlass', gls, T.m, [1, 1, 1]); }); T.box('nnBlack', -2.0, 0.2, -0.62, 2.0, 0.72, 0.62, { raw: true, g: 0 });
      const dk = [0.1, 0.1, 0.11];
      for (const s of [-1, 1]) {
        for (const a of WH) wheel(T, a, s, 0.6, 0.825, 0.32); const Z = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)], side = (mk, x0, y0, x1, y1, a, b, o) => { const z = Z(a, b); T.box(mk, x0, y0, z[0], x1, y1, z[1], Object.assign({ g: 0 }, o)); };
        T.tube('nnGloss', [1.0, 0.91, s * 0.70], [0.28, 1.37, s * 0.575], 0.03, c, 6); T.tube('nnGloss', [-1.54, 0.91, s * 0.70], [-1.0, 1.37, s * 0.575], 0.045, c, 6); T.tube('nnPlas', [-0.34, 0.91, s * 0.738], [-0.34, 1.37, s * 0.588], 0.03, dk, 6); T.tube('nnPlas', [0.24, 0.93, s * 0.742], [-0.98, 0.93, s * 0.742], 0.012, dk, 5); T.tube('nnPlas', [0.24, 1.355, s * 0.595], [-0.94, 1.355, s * 0.595], 0.014, dk, 5);
        side('nnPlas', -0.9, 0.24, 0.92, 0.34, 0.79, 0.855, { c: dk }); for (const u of [-0.88, -0.02, 0.82]) side('nnBlack', u - 0.005, 0.36, u + 0.005, 0.74, 0.845, 0.853, { raw: true }); for (const u of [-0.76, 0.1]) side('nnSteel', u, 0.655, u + 0.16, 0.685, 0.845, 0.868, { c: [0.8, 0.8, 0.84] });
        side('nnGloss', 0.60, 0.93, 0.76, 1.05, 0.80, 0.97, { c }); side('nnPlas', 0.66, 0.9, 0.72, 0.95, 0.72, 0.84, { c: dk });
        side('nnGlass', 2.03, 0.55, 2.15, 0.69, 0.36, 0.68, { c: [1.6, 1.6, 1.7] }); side('nnPlas', 2.15, 0.6, 2.158, 0.65, 0.38, 0.66, { c: [0.4, 0.4, 0.38] }); side('nnPlas', -2.166, 0.66, -2.13, 0.75, 0.3, 0.7, { c: [0.3, 0.05, 0.05] });
      }
      T.box('nnPlas', 2.0, 0.24, -0.72, 2.19, 0.42, 0.72, { c: dk, g: 0 }); T.box('nnPlas', -2.2, 0.24, -0.74, -2.0, 0.44, 0.74, { c: dk, g: 0 }); T.box('nnBlack', 2.12, 0.45, -0.34, 2.17, 0.66, 0.34, { raw: true, g: 0 }); for (let i = 0; i < 4; i++) T.box('nnSteel', 2.165, 0.475 + i * 0.05, -0.34, 2.18, 0.49 + i * 0.05, 0.34, { c: [0.75, 0.76, 0.8], g: 0 });
      T.box('nnPlas', 2.19, 0.28, -0.2, 2.2, 0.39, 0.2, { c: [0.8, 0.82, 0.78], g: 0 }); T.box('nnPlas', -2.18, 0.5, -0.2, -2.165, 0.61, 0.2, { c: [0.8, 0.82, 0.78], g: 0 }); T.box('nnSteel', -2.168, 0.7, -0.3, -2.14, 0.715, 0.3, { c: [0.8, 0.8, 0.84], g: 0 }); T.tube('nnPlas', [1.02, 0.955, -0.5], [0.72, 1.12, -0.1], 0.008, dk, 4); T.tube('nnPlas', [1.02, 0.955, 0.1], [0.72, 1.12, 0.5], 0.008, dk, 4);
      wreck(T, x, z, 2.3, 1.15); if (taxi) { T.box('nnPlas', -0.5, 1.43, -0.26, -0.26, 1.58, 0.26, { c: [0.7, 0.62, 0.36], g: 0 }); for (const s of [-1, 1]) T.box('nnPlas', -0.86, 0.44, Math.min(s * 0.846, s * 0.852), 0.8, 0.54, Math.max(s * 0.846, s * 0.852), { c: dk, g: 0 }); } return [4.4, 1.9];
    },
    van(w, x, z, q, k) {
      const T = at(w, x, -0.08, z, q); wreck(T, x, z, 2.4, 1.2); const c = k < 0.5 ? [0.62, 0.62, 0.60] : [0.24, 0.42, 0.40]; T.stop(-2.2, 0, -0.9, 1.75, 2.05, 0.9, 'metal'); T.stop(1.75, 0, -0.9, 2.3, 1.1, 0.9, 'metal'); const VW = [-1.4, 1.5], VR = 0.42, vt = [[-2.16, 1.7], [-2.1, 1.9], [-1.95, 1.98], [1.3, 1.98], [1.62, 1.86], [2.06, 1.08], [2.2, 0.97], [2.26, 0.88]], vh = [[-2.16, 0.84], [-2.05, 0.89], [1.6, 0.89], [2.1, 0.86], [2.26, 0.78]];
      const body = gk('vanB2', () => LOFT([...new Set([...RIB(-2.16, 2.26, VW, VR), 1.3, 1.62, 2.06])].sort((a, b) => a - b).map((x) => { const t = lerpT(vt, x), h = lerpT(vh, x), s = sill(x, VW, VR, 0.3, 0.35), y = (v, d) => Math.max(s + d, Math.min(v, t - 0.24 + d)); return [x, [[h - 0.03, s], [h, Math.max(s + 0.02, 0.5)], [h, y(0.95, 0.04)], [h - 0.004, y(1.78, 0.08)], [h - 0.09, t - 0.03], [h - 0.26, t], [0, t + 0.01]]]; }))); T.box('nnBlack', -2.05, 0.26, -0.64, 2.1, 0.8, 0.64, { raw: true, g: 0 }); { const i = Math.floor(k * 97) % 32; for (const s of [0, 1]) T.pic('nnSign', -0.85, 1.28, s ? -0.896 : 0.896, 0.84, 0.21, cellW(i), -0.5, s); }
      T.K.draw(() => T.K.geo('nnGloss', body, T.m, c)); for (const s of [-1, 1]) { T.box('nnGlass', 0.7, 1.12, Math.min(s * 0.9, s * 0.905), 1.45, 1.7, Math.max(s * 0.9, s * 0.905), { g: 0 }); T.box('nnPlas', 0.55, 0.4, Math.min(s * 0.9, s * 0.903), 0.57, 1.85, Math.max(s * 0.9, s * 0.903), { c: mul(c, 0.4), g: 0 }); for (const a of VW) wheel(T, a, s, 0.64, 0.865, 0.34); T.box('nnGlass', 2.2, 0.60, s * 0.66 - 0.19, 2.30, 0.86, s * 0.66 + 0.19, { c: [1.5, 1.5, 1.6], g: 0 }); T.box('nnPlas', 2.3, 0.65, s * 0.66 - 0.12, 2.312, 0.8, s * 0.66 + 0.12, { c: [0.4, 0.4, 0.38], g: 0 }); T.box('nnPlas', -2.24, 0.9, s * 0.78 - 0.06, -2.19, 1.25, s * 0.78 + 0.06, { c: [0.3, 0.05, 0.05], g: 0 }); }
      { const g = gk('vanG', () => { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute([1.70, 1.80, -0.74, 1.70, 1.80, 0.74, 2.10, 1.14, 0.78, 2.10, 1.14, -0.78], 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); b.setIndex([0, 1, 2, 0, 2, 3]); b.computeVertexNormals(); return b; }); T.K.draw(() => T.K.geo('nnGlass', g, T.m, [1, 1, 1])); } T.box('nnPlas', 2.2, 0.32, -0.88, 2.33, 0.54, 0.88, { c: [0.09, 0.09, 0.1], g: 0 }); T.box('nnBlack', 2.29, 0.66, -0.4, 2.3, 0.8, 0.4, { raw: true, g: 0 }); T.box('nnGlass', -2.225, 1.2, -0.72, -2.215, 1.76, 0.72, { g: 0 }); T.box('nnPlas', -2.2, 0.3, -0.89, 1.0, 0.42, 0.89, { c: [0.09, 0.09, 0.1], g: 0 }); return [4.6, 2.0];
    },
    // a tub of concrete with a hedge in it
    planter(w, x, z, q, k) { const T = at(w, x, 0, z, q); T.both('nnConc', -1.3, 0, -0.45, 1.3, 0.55, 0.45, { c: [0.8, 0.8, 0.84] }); T.stop(-1.2, 0.55, -0.36, 1.2, 1.1, 0.36, 'grass'); const g = gk('bush', () => { const b = new THREE.IcosahedronGeometry(1, 2), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const s = 0.84 + 0.3 * hsh(p.getX(i) * 9, p.getY(i) * 9 + p.getZ(i) * 5, 400); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); } b.computeVertexNormals(); return b; }); T.K.draw(() => { for (let i = 0; i < 7; i++) { const m = T.m.clone().multiply(MM(-1.0 + i * 0.33, 0.76, (hsh(x + i, z, 401) - 0.5) * 0.1, 0, i * 2.1, 0)); m.scale(V(0.3, 0.32, 0.34)); if (hsh(x + i, z, 403) < 0.55) T.K.geo('nnPlas', g, m, [0.17 + hsh(i, x, 402) * 0.08, 0.15, 0.08]); const p = T.P(-1.05 + i * 0.35, 0.5, (hsh(x + i, z, 404) - 0.5) * 0.4); T.K.tuft(p[0], p[1], p[2], 0.6 + hsh(i, z, 405) * 0.6, hsh(x, i, 406)); } }); void k; return [2.6, 0.9]; },
    // a length of road wall
    wall(w, x, z, q) { const T = at(w, x, 0, z, q); T.stop(-1.1, 0, -0.27, 1.1, 0.95, 0.27); const g = gk('kerb', () => { const e = EXTR([[-0.27, 0], [-0.25, 0.16], [-0.12, 0.42], [-0.1, 0.94], [0.1, 0.94], [0.12, 0.42], [0.25, 0.16], [0.27, 0]], 2.2, 0.01); e.rotateY(Math.PI / 2); return e; }); T.K.draw(() => T.K.geo('nnConc', g, T.m, [0.85, 0.85, 0.88])); { const on = live(x, z, 9, 0.35); T.box(on ? 'nnTube' : 'nnPlas', -0.06, 0.95, -0.03, 0.06, 1.07, 0.03, { c: on ? [2, 0.9, 0.1] : [0.5, 0.26, 0.08], raw: on, g: 0 }); } return [2.2, 0.6]; },
    // a board that stands on the pavement, lit from inside
    board(w, x, z, q, k) { const T = at(w, x, 0, z, q), i = Math.floor(k * 16), hu = HUE[TALL[i][0]], on = live(x, z, 10, 0.4); T.both('nnPlas', -0.3, 0, -0.16, 0.3, 1.5, 0.16, { c: [0.12, 0.12, 0.13], surf: 'metal' }); for (const s of [0, 1]) T.pic('nnSign', 0, 0.8, s ? -0.166 : 0.166, 0.25, 0.64, cellT(i), on ? 1.1 : -0.5, s); if (on) T.emit(0, 0.9, 0.8, hu[0], 0.7, 2.4); return [0.6, 0.4]; },
    bikes(w, x, z, q, k) { const T = at(w, x, 0, z, q); w.openWork(T.stop(-0.85, 0, -0.7, 0.85, 0.98, 0.7, 'metal')); const tor = gk('tyre', () => new THREE.TorusGeometry(0.31, 0.024, 6, 20)); for (let i = 0; i < 3; i++) { const d = -0.46 + i * 0.46, c = [[0.6, 0.1, 0.1], [0.12, 0.3, 0.5], [0.5, 0.5, 0.52], [0.1, 0.36, 0.2]][Math.floor(k * 13 + i) % 4], L = (a, b, r, cc) => T.tube('nnGloss', [a[0], a[1], d], [b[0], b[1], d], r || 0.018, cc || c, 6); T.K.draw(() => { for (const a of [-0.5, 0.5]) T.K.geo('nnPlas', tor, T.m.clone().multiply(MM(a, 0.335, d)), [0.07, 0.07, 0.07]); }); L([-0.5, 0.335], [-0.1, 0.33]); L([-0.1, 0.33], [-0.26, 0.82]); L([-0.5, 0.335], [-0.22, 0.7]); L([-0.22, 0.7], [0.36, 0.74]); L([-0.1, 0.33], [0.38, 0.68]); L([0.5, 0.335], [0.34, 0.9]); T.box('nnPlas', -0.38, 0.82, d - 0.07, -0.14, 0.87, d + 0.07, { c: [0.08, 0.08, 0.08], g: 0 }); T.tube('nnSteel', [0.34, 0.92, d - 0.2], [0.34, 0.92, d + 0.2], 0.014, [0.6, 0.6, 0.6], 6); T.box('nnSteel', 0.42, 0.66, d - 0.13, 0.7, 0.86, d + 0.13, { c: [0.4, 0.4, 0.42], g: 0 }); } return [1.7, 1.4]; },
    // the telephone company's box
    booth(w, x, z, q) { const T = at(w, x, 0, z, q); T.stop(-0.5, 0, -0.5, 0.5, 2.35, 0.5, 'metal'); for (const a of [-0.47, 0.47]) for (const b of [-0.47, 0.47]) T.box('nnSteel', a - 0.03, 0, b - 0.03, a + 0.03, 2.3, b + 0.03, { c: [0.25, 0.5, 0.36], g: 0 }); T.box('nnSteel', -0.52, 2.12, -0.52, 0.52, 2.35, 0.52, { c: [0.25, 0.5, 0.36], g: 0 }); const on = live(x, z, 11, 0.35); T.box(on ? 'nnTube' : 'nnPlas', -0.4, 2.09, -0.4, 0.4, 2.12, 0.4, { c: on ? [1.6, 1.7, 1.6] : [0.5, 0.5, 0.48], raw: on, g: 0 }); for (const [a, b, c, d] of [[-0.44, -0.475, 0.44, -0.465], [-0.44, 0.465, 0.44, 0.475]]) T.box('nnGlass', a, 0.12, b, c, 2.1, d, { c: [2.6, 3.0, 3.0], g: 0 }); for (const a of [-0.47, 0.47]) T.box('nnGlass', a - 0.005, 0.12, -0.44, a + 0.005, 2.1, 0.44, { c: [2.6, 3.0, 3.0], g: 0 }); if (on) T.emit(0, 1.6, 0.9, [0.7, 1, 0.85], 0.9, 3); return [1.05, 1.05]; },
  };
  function K_lantern(T, a, b, d, col) { const g = gk('lant', () => new THREE.LatheGeometry([[0, -0.2], [0.09, -0.19], [0.15, -0.12], [0.17, 0], [0.15, 0.12], [0.09, 0.19], [0, 0.2]].map((p) => new THREE.Vector2(p[0], p[1])), 12)); T.K.draw(() => { const m = T.m.clone().multiply(MM(a, b, d)); if (col) T.K.geo('nnTube', g, m, mul(col, 1.35), true); else T.K.geo('nnPlas', g, m, [0.42, 0.34, 0.26]); m.multiply(MM(0, 0.2, 0)); T.K.geo('nnPlas', gk('cap', () => new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10)), m, [0.05, 0.05, 0.05]); const m2 = T.m.clone().multiply(MM(a, b - 0.2, d)); T.K.geo('nnPlas', gk('cap'), m2, [0.05, 0.05, 0.05]); }); }
  // a street lamp: a post, an arm to one side, its head lit
  function lamp(w, x, z, dx, dz, col, h) { const K = kit(w), y = h || 6.2; stop(w, x - 0.12, 0, z - 0.12, x + 0.12, y, z + 0.12, 'metal'); const c = col || [1, 0.82, 0.62], X = x + dx * 1.3, Z = z + dz * 1.3, on = live(x, z, 12, 0.6); if (on) K.emit(X, y - 0.9, Z, c, 1.4, 6.5); K.draw(() => { K.tube('nnSteel', [x, 0, z], [x, y, z], 0.075, [0.3, 0.32, 0.36], 10); K.tube('nnSteel', [x, 0, z], [x, 0.7, z], 0.12, [0.26, 0.28, 0.32], 10); K.tube('nnSteel', [x, y - 0.05, z], [X, y + 0.1, Z], 0.045, [0.3, 0.32, 0.36], 8); K.box('nnSteel', X - 0.3, y + 0.02, Z - 0.16, X + 0.3, y + 0.14, Z + 0.16, { c: [0.3, 0.32, 0.36], g: 0 }); K.box(on ? 'nnTube' : 'nnPlas', X - 0.26, y - 0.01, Z - 0.13, X + 0.26, y + 0.02, Z + 0.13, { c: on ? mul(c, 2.2) : [0.4, 0.4, 0.4], raw: on, g: 0 }); if (on) K.halo(X, y, Z, [0, 1, 0], 0.9, c, 0.35); }); }
  // the poles that carry the wires, and the wires from each to the next (above every head: nothing to walk into or shoot at)
  function poles(w, L) { const K = kit(w); for (const [x, z] of L) { stop(w, x - 0.15, 0, z - 0.15, x + 0.15, 9, z + 0.15); K.draw(() => { K.tube('nnPlas', [x, 0, z], [x, 9.6, z], 0.15, [0.40, 0.40, 0.42], 12); K.tube('nnPlas', [x, 0.9, z], [x, 1.9, z], 0.156, [0.85, 0.62, 0.1], 12); for (const y of [8.4, 9.1]) K.box('nnSteel', x - 0.9, y, z - 0.05, x + 0.9, y + 0.1, z + 0.05, { c: [0.4, 0.4, 0.42], g: 0 }); K.tube('nnSteel', [x + 0.42, 7.0, z], [x + 0.42, 7.9, z], 0.26, [0.55, 0.57, 0.6], 12); }); } K.draw(() => { for (let i = 0; i + 1 < L.length; i++) for (const [o, y] of [[-0.8, 8.5], [0.8, 8.5], [-0.8, 9.2], [0, 9.2], [0.8, 9.2]]) { const [x0, z0] = L[i], [x1, z1] = L[i + 1]; let p = null; for (let k = 0; k <= 8; k++) { const t = k / 8, q = [x0 + o + (x1 - x0) * t, y - 0.9 * 4 * t * (1 - t) * 0.7, z0 + (z1 - z0) * t]; if (p) K.tube('nnPlas', p, q, 0.014, [0.05, 0.05, 0.06], 4); p = q; } } }); }
  // a tall sign standing out from a wall over the street, both its faces lit: on the wall at (x, z), out along n; y its foot
  function outSign(w, x, z, n, y, i, h, cap) {
    const K = kit(w), wd = h / 4, a = 0.18, b = a + wd, X = Math.abs(n[0]) > 0.5, q = X ? [Math.min(x + n[0] * a, x + n[0] * b), z - 0.13, Math.max(x + n[0] * a, x + n[0] * b), z + 0.13] : [x - 0.13, Math.min(z + n[1] * a, z + n[1] * b), x + 0.13, Math.max(z + n[1] * a, z + n[1] * b)], m = 0.35;
    if (!w.boxFree(q[0] - m * (X ? 0 : 1), y - 0.6, q[1] - m * (X ? 1 : 0), q[2] + m * (X ? 0 : 1), y + h + 0.4, q[3] + m * (X ? 1 : 0))) return false; const hu = HUE[TALL[i][0]];
    stop(w, q[0], y, q[1], q[2], y + h, q[3], 'metal'); if (cap) w.skyCap(q[0] - 0.05, y + h, q[1] - 0.05, q[2] + 0.05, q[3] + 0.05); const on = live(x, z, 13, 0.46); if (on) for (const s of [-1, 1]) for (const t of [0.25, 0.75]) K.emit((q[0] + q[2]) / 2 + (X ? 0 : s * 0.7), y + h * t, (q[1] + q[3]) / 2 + (X ? s * 0.7 : 0), hu[0], 0.95, 4.6);
    if (on) K.draw(() => K.halo((q[0] + q[2]) / 2, 0.032, (q[1] + q[3]) / 2, [0, 1, 0], X ? 1.0 : 3.0, hu[0], 0.16, X ? 3.0 : 1.0));
    K.draw(() => { K.box('nnSteel', q[0], y, q[1], q[2], y + h, q[3], { c: [0.16, 0.16, 0.18], g: 0 }); const cx = (q[0] + q[2]) / 2, cz = (q[1] + q[3]) / 2; for (const s of [-1, 1]) K.pic(hsh(x, z, 410) > 0.9 ? 'nnSign2' : 'nnSign', cx + (X ? 0 : s * 0.137), y + h / 2, cz + (X ? s * 0.137 : 0), X ? [s, 0, 0] : [0, 0, -s], wd / 2 - 0.03, h / 2 - 0.05, X ? [0, 0, s] : [s, 0, 0], cellT(i), on ? 1.15 : -0.5); for (const v of [y + 0.3, y + h - 0.3]) K.box('nnSteel', Math.min(x, x + n[0] * 0.2) - (X ? 0 : 0.04), v - 0.04, Math.min(z, z + n[1] * 0.2) - (X ? 0.04 : 0), Math.max(x, x + n[0] * 0.2) + (X ? 0 : 0.04), v + 0.04, Math.max(z, z + n[1] * 0.2) + (X ? 0.04 : 0), { c: [0.3, 0.3, 0.3], g: 0 }); });
    return true;
  }
  // a big sign or a screen flat on a wall, high up: hw, hh half its size
  function flatSign(w, x, y, z, n, hw, hh, cell, hue, k, mk) { const K = kit(w), X = Math.abs(n[0]) > 0.5, r = X ? [0, 0, -n[0]] : [n[1], 0, 0], on = live(x, z, 14, mk ? 0.6 : 0.46); if (on) for (const t of hw > 3 ? [-0.6, 0, 0.6] : [0]) K.emit(x + n[0] * 1.6 + r[0] * hw * t, y - hh * 0.4, z + n[1] * 1.6 + r[2] * hw * t, hue, k, 3.4 + hw * 0.7); { const a = X ? 0 : hw + 0.12, b = X ? hw + 0.12 : 0; plate(w, Math.min(x, x + n[0] * 0.235) - a, y - hh - 0.12, Math.min(z, z + n[1] * 0.235) - b, Math.max(x, x + n[0] * 0.235) + a, y + hh + 0.12, Math.max(z, z + n[1] * 0.235) + b); } K.draw(() => { const d = 0.22, a = X ? 0 : hw + 0.12, b = X ? hw + 0.12 : 0; K.box('nnSteel', Math.min(x, x + n[0] * d) - a, y - hh - 0.12, Math.min(z, z + n[1] * d) - b, Math.max(x, x + n[0] * d) + a, y + hh + 0.12, Math.max(z, z + n[1] * d) + b, { c: [0.14, 0.14, 0.16], g: 0 }); K.pic(mk || 'nnSign', x + n[0] * (d + 0.01), y, z + n[1] * (d + 0.01), r, hw, hh, [n[0], 0, n[1]], cell, on ? 1.1 : -0.5); if (on) K.halo(x + n[0] * 0.04, y, z + n[1] * 0.04, [n[0], 0, n[1]], hw * 1.9, hue, 0.3, hh * 2.6); }); }

  // ---------------------------------------------------------------- what breaks. A crate is beer cases in a stack, a barrel a keg or (red: it burns) a
  // pair of gas bottles, an urn bags of rubbish; the rules of each are the shared ones (props.js)
  const PR0 = {};
  const thing = (w, x, y, z, ry, fn) => { const B = new G.Batch(), L = w._nn ? w._nn.light(x, y + 0.8, z) : [0.9, 0.9, 1]; fn(B, I4, L); const g = new THREE.Group(); for (const m of B.build(w.mats, g, true, null)) m.receiveShadow = true; g.position.set(x, y, z); g.rotation.y = ry || 0; return g; };
  const own = (d, w0, n0, draw) => { w0.deferred.splice(n0); hookBreak(); d.nnThing = true; w0.deferred.push((grp) => { const g = draw(); grp.add(g); d.mesh = g; }); return d; };
  const bxm = (B, mk, x0, y0, z0, x1, y1, z1, c) => T0.bxm(B, I4, mk, x0, y0, z0, x1, y1, z1, { tint: c, g: 0, uv: 1 });
  function cases(B, s, L, k) { const n = Math.max(2, Math.round(s / 0.32)), h = s / n, c = tin([[0.85, 0.62, 0.08], [0.72, 0.14, 0.1], [0.14, 0.3, 0.6]][Math.floor(k * 3)], L), a = s / 2; for (let i = 0; i < n; i++) { const y = i * h, e = (hsh(k, i, 420) - 0.5) * 0.03; for (const q of [-1, 1]) { bxm(B, 'nnPlas', -a + e, y, q > 0 ? a - 0.04 : -a, a + e - 0.02, y + h * 0.93, q > 0 ? a : -a + 0.04, c); bxm(B, 'nnPlas', q > 0 ? a - 0.05 : -a + e, y, -a + 0.04, q > 0 ? a - 0.01 : -a + 0.04 + e, y + h * 0.93, a - 0.04, mul(c, 0.92)); bxm(B, 'nnBlack', -0.12, y + h * 0.6, q * (a + 0.002) - 0.002, 0.12, y + h * 0.78, q * (a + 0.002) + 0.002, [1, 1, 1]); } bxm(B, 'nnPlas', -a + 0.03, y + 0.01, -a + 0.03, a - 0.06, y + h * 0.62, a - 0.03, mul(c, 0.4)); if (i === n - 1) for (let u = 0; u < 4; u++) for (let v = 0; v < 4; v++) if (hsh(u + k * 9, v, 421) > 0.25) tube(B, I4, 'nnGloss', [-a + 0.14 + u * (s - 0.28) / 3, y + h * 0.5, -a + 0.14 + v * (s - 0.28) / 3], [-a + 0.14 + u * (s - 0.28) / 3, y + h * 0.98, -a + 0.14 + v * (s - 0.28) / 3], 0.034, tin([0.22, 0.12, 0.05], L), 6); } }
  function gas(B, L) { for (const [x, z, h] of [[-0.17, 0.02, 1.0], [0.19, -0.03, 0.94]]) { const c = tin([0.66, 0.1, 0.08], L); tube(B, I4, 'nnGloss', [x, 0.04, z], [x, h * 0.84, z], 0.165, c, 16); const g = gk('dome', () => { const s = new THREE.SphereGeometry(1, 16, 6, 0, 6.3, 0, Math.PI / 2); return s; }); B.geo('nnGloss', g, MM(x, h * 0.84, z).scale(V(0.165, 0.1, 0.165)), { tint: c }); tube(B, I4, 'nnSteel', [x, h * 0.9, z], [x, h * 1.0, z], 0.035, tin([0.7, 0.62, 0.3], L), 8); for (const s of [0, 1, 2]) { const a = s * 2.1; tube(B, I4, 'nnGloss', [x + Math.cos(a) * 0.1, h * 0.88, z + Math.sin(a) * 0.1], [x + Math.cos(a) * 0.1, h * 1.02, z + Math.sin(a) * 0.1], 0.013, c, 5); } bxm(B, 'nnPlas', x - 0.07, h * 0.45, z + 0.155, x + 0.07, h * 0.6, z + 0.168, tin([0.9, 0.88, 0.8], L)); } tube(B, I4, 'nnPlas', [-0.17, 0.98, 0.02], [0.19, 0.93, -0.03], 0.012, [0.4, 0.2, 0.06], 5); }
  function keg(B, L, h) { const g = gk('keg', () => new THREE.LatheGeometry([[0, 0], [0.25, 0], [0.28, 0.04], [0.27, 0.12], [0.31, 0.2], [0.325, 0.24], [0.31, 0.28], [0.31, 0.58], [0.325, 0.62], [0.31, 0.66], [0.27, 0.76], [0.28, 0.86], [0.26, 0.9], [0.22, 0.84], [0, 0.82]].map((p) => new THREE.Vector2(p[0], p[1])), 20)); B.geo('nnSteel', g, new THREE.Matrix4().makeScale(1.05, h / 0.9, 1.05), { tint: tin([0.86, 0.88, 0.94], L) }); tube(B, I4, 'nnSteel', [0, 0.8 * h, 0], [0, 0.96 * h, 0], 0.045, tin([0.5, 0.5, 0.52], L), 10); }
  function bags(B, L, s, k) { const g = gk('bag', () => { const b = new THREE.IcosahedronGeometry(1, 3), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), q = 1 + 0.05 * Math.sin(a * 9 + y * 5) * (0.4 + y) + (hsh(x * 7, y * 7 + z * 3, 430) - 0.5) * 0.05, up = y > 0.7 ? 1 - (y - 0.7) * 2.1 : 1; p.setXYZ(i, x * q * up, y < -0.72 ? -0.72 : y * (y > 0.7 ? 1.14 : 1), z * q * up); } b.computeVertexNormals(); return b; }); for (const [x, z, r, c] of [[-0.13, 0.05, 0.3, [0.10, 0.10, 0.12]], [0.17, -0.1, 0.27, k > 0.5 ? [0.16, 0.24, 0.4] : [0.10, 0.10, 0.12]], [0.1, 0.19, 0.2, [0.6, 0.62, 0.62]]]) B.geo('nnGloss', g, MM(x * s, r * 0.72 * s, z * s, 0, k * 7 + x * 9, 0).scale(V(r * s, r * 1.02 * s, r * s)), { tint: tin(c, L) }); }
  function nnCrate(w0, x, z, y, rng, s) { s = s || (rng ? rng.range(0.8, 1.05) : 0.92); const n0 = w0.deferred.length, d = PR0.crate(w0, x, z, y, null, s), k = hsh(x, z, 80); d.shards = 'nnPlas'; return own(d, w0, n0, () => thing(w0, x, y || 0, z, 0, (B, m, L) => cases(B, s, L, k))); }
  function nnBarrel(w0, x, z, y, rng, explosive) { const n0 = w0.deferred.length, d = PR0.barrel(w0, x, z, y, null, explosive), h = d.col ? d.col.y1 - d.col.y0 : 1; d.shards = 'nnSteel'; return own(d, w0, n0, () => thing(w0, x, y || 0, z, hsh(x, z, 81) * 6, (B, m, L) => (explosive ? gas(B, L) : keg(B, L, h)))); }
  function nnUrn(w0, x, z, y, rng) { const n0 = w0.deferred.length, d = PR0.urn(w0, x, z, y, rng), s = (d.col.y1 - d.col.y0) / 0.85 * 0.8, k = hsh(x, z, 82); d.shards = 'nnPlas'; d.mat = 'wood'; d.surf = d.col.surf = 'cloth'; return own(d, w0, n0, () => thing(w0, x, y || 0, z, k * 6, (B, m, L) => bags(B, L, s, k))); }
  const hookBreak = () => {
    const C = G.combat; if (!C || !C.breakDestructible || C.breakDestructible._nn) return;
    const b0 = C.breakDestructible;
    C.breakDestructible = function (d) {
      if (!d || !d.nnThing || !d.alive || !G.world) return b0.apply(this, arguments);
      const M = G.world.mats, has = Object.prototype.hasOwnProperty.call(M, 'wood'), wd = M.wood; M.wood = M[d.shards] || wd;
      try { return b0.apply(this, arguments); } finally { if (has) M.wood = wd; else delete M.wood; }
    };
    C.breakDestructible._nn = true;
  };
  // ---- in place of what the other fields have (props.js), for the time a place of this field is made: no fire and nothing old. A brand on a
  // wall is a lamp in a cage, a brazier a lamp on a post
  function tubeLamp(w0, x, y, z, side) { const d = { px: [1, 0], nx: [-1, 0], pz: [0, 1], nz: [0, -1] }[side] || [0, 1], K = kit(w0), T = [0.95, 0.96, 1], X = x + d[0] * 0.1, Z = z + d[1] * 0.1, a = d[0] ? 0 : 0.5, b = d[0] ? 0.5 : 0; w0.addLight(x + d[0] * 0.5, y + 0.3, z + d[1] * 0.5, { flame: 0, emit: false, steady: true, intensity: 6, range: 11, color: '#dfe6ff', prio: 1 }); K.emit(x + d[0] * 0.6, y + 0.3, z + d[1] * 0.6, T, 1.1, 4); const f = () => { K.box('nnSteel', X - a - 0.06, y + 0.24, Z - b - 0.06, X + a + 0.06, y + 0.36, Z + b + 0.06, { c: [0.5, 0.5, 0.54], g: 0 }); K.box('nnTube', X - a + d[0] * 0.07 - 0.02, y + 0.27, Z - b + d[1] * 0.07 - 0.02, X + a + d[0] * 0.07 + 0.02, y + 0.33, Z + b + d[1] * 0.07 + 0.02, { c: [2, 2.05, 2.2], raw: true, g: 0 }); }; K.draw(f); }
  const round = (w0, x, z, y0, h, r) => { const s = Math.max(0.35, (r || 0.4) * 1.05); both(w0, 'nnConc', x - s, y0, z - s, x + s, y0 + h, z + s, { c: [0.75, 0.75, 0.8], uv: 3 }); };
  const SWAP = { torch: tubeLamp, pillarRound: round, pillarSquare: (w0, x, z, y0, h, s) => round(w0, x, z, y0, h, (s || 0.9) / 2), brazier: noop, candles: noop, chandelier: noop, chain: noop, banner: noop, web: noop, vines: noop, bones: noop, skull: noop, rug: noop, rubble: noop, crate: nnCrate, barrel: nnBarrel, urn: nnUrn };
  let busy = false;
  const within = (fn) => { const PR = G.Props, was = {}; if (busy) return fn(); for (const k in SWAP) { was[k] = PR[k]; PR[k] = SWAP[k]; } PR0.crate = was.crate; PR0.barrel = was.barrel; PR0.urn = was.urn; busy = true; try { return fn(); } finally { busy = false; for (const k in was) PR[k] = was[k]; } };

  // ================================================================ the bounds of a place, its gates
  // the gates: the boxes and the rules of every field's (perimeter), drawn as this field has them: a plain bay of concrete in the row of
  // houses, a steel shutter in it, tubes of white light round it; behind it a service way
  function gates(w, rng, W, D, h, o) {
    const n0 = w.colliders.length, K = kit(w), got = silent(w, () => H.perimeter(w, rng, W, D, Object.assign({ beams: 0, walls: false, stub: 0, h: 12 }, o)));
    for (let i = n0; i < w.colliders.length; i++) { const c = w.colliders[i]; c.vis = true; c.noFire = true; c.mk = 'nnConc'; }
    const cx = W / 2, cove = w.arrCove, ex = w.exits.slice(), y = (o && o.southY) || 0, cc = [0.66, 0.67, 0.74], WHITE = [0.86, 0.94, 1];
    const frame = (x, z, n) => {
      // (n: the way it looks) the two piers, the beam over them, its cap: the shared gate's own boxes
      const Z = (a, b) => (n > 0 ? [z + a, z + b] : [z - b, z - a]), B = (mk, x0, y0, d0, x1, y1, d1, c, oo) => { const q = Z(d0, d1); K.box(mk, x + x0, y + y0, q[0], x + x1, y + y1, q[1], Object.assign({ c, uv: 3 }, oo)); };
      for (const s of [-1, 1]) { B('nnConc', Math.min(s * 2.6, s * 4.2), 0, 0, Math.max(s * 2.6, s * 4.2), 7.2, 1.3, cc); B('nnConc', Math.min(s * 1.9, s * 2.6), 6, 0, Math.max(s * 1.9, s * 2.6), 7.2, 1.3, cc, { g: 0 }); }
      B('nnConc', -4.4, 7.2, -0.1, 4.4, 8.6, 1.4, mul(cc, 0.95), { g: 0 }); B('nnConc', -4.6, 8.6, -0.15, 4.6, 8.9, 1.45, mul(cc, 1.1), { g: 0 });
      const t = (x0, y0, x1, y1, d) => B('nnTube', x0, y0, d, x1, y1, d + 0.07, mul(WHITE, 1.9), { raw: true, g: 0, st: 20 }); for (const s of [-1, 1]) t(s * 2.85 - 0.04, 0.3, s * 2.85 + 0.04, 7.0, 1.31); t(-2.89, 6.96, 2.89, 7.04, 1.41); t(-4.1, 8.3, 4.1, 8.36, 1.41);
      for (const s of [-1, 1]) B('nnPlas', s * 3.55 - 0.3, 1.2, 1.3, s * 3.55 + 0.3, 1.9, 1.34, [0.85, 0.62, 0.1], { g: 0 });
    };
    for (const e of ex) { const c = stop(w, e.x - 2.5, 6, -3, e.x + 2.5, h, 0); c.navIgnore = true; for (const s of [-1.4, 1.4]) K.emit(e.x + s * 1.4, 4.0, 4.2, WHITE, 0.6, 6); K.emit(e.x, 7.6, 2.4, WHITE, 0.6, 4); for (const z of [-3, -8]) K.emit(e.x, 4.6, z, [0.9, 0.94, 1], 1.1, 4); }
    if (!cove) K.emit(cx, 4, D - 2.4, WHITE, 0.8, 5);
    K.draw(() => {
      for (const e of ex) {
        frame(e.x, 0, 1); const x0 = e.x - 2.5, x1 = e.x + 2.5; K.face('nnPave', [x0, 0.004, 0], [5, 0, 0], [0, 0, -12], [0, 1, 0], [0, 0, 2.5, 6], [0.8, 0.8, 0.85]); K.face('nnConc', [x0, 0, 0], [0, 0, -12], [0, 6, 0], [1, 0, 0], [0, 0, 4, 2], cc); K.face('nnConc', [x1, 0, 0], [0, 0, -12], [0, 6, 0], [-1, 0, 0], [0, 0, 4, 2], cc); K.face('nnConc', [x0, 6, 0], [5, 0, 0], [0, 0, -12], [0, -1, 0], [0, 0, 1.7, 4], cc); K.face('nnConc', [x0, 0, -12], [5, 0, 0], [0, 6, 0], [0, 0, 1], [0, 0, 1.7, 2], mul(cc, 0.8));
        for (const z of [-3, -8]) K.box('nnTube', e.x - 0.9, 5.86, z - 0.06, e.x + 0.9, 5.94, z + 0.06, { c: [2, 2.1, 2.3], raw: true, g: 0 });
      }
      frame(cx, D, -1); if (!cove) { const m = MM(cx, y, D - 0.04, 0, Math.PI, 0); K.box('nnSlat', -2.5, 0, -0.05, 2.5, 6, 0.0, { c: [0.6, 0.62, 0.66], uv: 1 }, m); }
    });
    w.deferred.push((grp) => {
      const tmp = new THREE.Group(); for (const f of got) f(tmp);
      ex.forEach((e) => {
        const pc = e.portcullis; if (!pc) return; while (pc.children.length) pc.remove(pc.children[0]);
        const B = new G.Batch(), L = K.light(e.x, 2.4, 1), c = tin([0.66, 0.68, 0.74], L); T0.bxm(B, I4, 'nnSlat', -2.5, 0.16, -0.05, 2.5, 6.02, 0.03, { uv: 1, tint: c, g: 0.8 }); T0.bxm(B, I4, 'nnSteel', -2.5, 0, -0.07, 2.5, 0.18, 0.06, { uv: 2, tint: tin([0.85, 0.62, 0.12], L), g: 0 }); B.build(w.mats, pc, true, null); grp.add(pc); if (e.glow) grp.add(e.glow);
      });
    });
    return ex;
  }
  // a street of houses that closes one side of a place: from a to b along it, cut into houses of some 13 m, each its own height and make;
  // hs: [lowest, highest]
  function row(w, side, W, D, a, b, hs, o) {
    const X = side === 'W' || side === 'E', at0 = side === 'W' || side === 'N' ? 0 : X ? W : D, n = side === 'W' || side === 'N' ? 1 : -1, L = b - a; if (L < 0.05) return; const m = Math.max(1, Math.round(L / 13));
    for (let i = 0; i < m; i++) {
      const u0 = a + L * i / m, u1 = a + L * (i + 1) / m, k = hsh(u0, at0, 500), h = hs[0] + Math.round(k * (hs[1] - hs[0])), kd = 'ABCA'[Math.floor(hsh(at0, u1, 501) * 4)], c = TINT[Math.floor(hsh(u1, u0, 502) * TINT.length)], q = X ? [Math.min(at0, at0 - n * 3), u0, Math.max(at0, at0 - n * 3), u1] : [u0, Math.min(at0, at0 - n * 3), u1, Math.max(at0, at0 - n * 3)];
      if (i === 0 && o && o.capA) { if (X) q[1] -= 3; else q[0] -= 3; } if (i === m - 1 && o && o.capB) { if (X) q[3] += 3; else q[2] += 3; }
      stop(w, q[0], -1, q[1], q[2], h, q[3]); front(w, X ? 'x' : 'z', at0, u0, u1, n, 0, h, { kind: kd, c, shop: !(o && o.noShop), seed: Math.floor(k * 50) + 3, noAwn: o && o.noAwn });
      kit(w).draw(() => { const K = kit(w), lo = Math.min(at0 + n * 0.25, at0 - n * 3), hi = Math.max(at0 + n * 0.25, at0 - n * 3); K.box('nnConc', X ? lo : u0, h - 0.02, X ? u0 : lo, X ? hi : u1, h + 0.5, X ? u1 : hi, { c: mul(c, 0.8), st: 8 });
        // (the wall of a house that stands over a lower neighbour)
        for (const [e, s] of [[u0, -1], [u1, 1]]) K.face('nnConc', X ? [at0, F1, e] : [e, F1, at0], X ? [-n * 3, 0, 0] : [0, 0, -n * 3], [0, h - F1, 0], X ? [0, 0, s] : [s, 0, 0], [0, 0, 1, (h - F1) / 3], mul(c, 0.8), { st: 8 }); });
      (w._nnRows || (w._nnRows = [])).push({ side, u0, u1, h, kd });
    }
  }
  // the bay round each gate: plain concrete, nothing on it to be taken for a sign, windows only high up
  const BAY_W = 4.8;
  function bay(w, x, z, n, h, open) {
    const K = kit(w), T = 3, z0 = n > 0 ? z - T : z, z1 = n > 0 ? z : z + T; for (const s of [-1, 1]) stop(w, Math.min(x + s * open, x + s * BAY_W), -1, z0, Math.max(x + s * open, x + s * BAY_W), h, z1);
    K.draw(() => { const F0 = (x0, x1, y0, y1) => K.face('nnConc', n > 0 ? [x0, y0, z] : [x1, y0, z], [n > 0 ? x1 - x0 : x0 - x1, 0, 0], [0, y1 - y0, 0], [0, 0, n], [x0 / 3, y0 / 3, x1 / 3, y1 / 3], [0.42, 0.42, 0.48], { g0: 0.3 }); F0(x - BAY_W, x - 2.5, 0, 15); F0(x + 2.5, x + BAY_W, 0, 15); F0(x - 2.5, x + 2.5, 6, 15); for (const s of [-1, 1]) K.face('nnConc', [x + s * BAY_W, F1, z], [0, 0, -n * T], [0, h - F1, 0], [s, 0, 0], [0, 0, 1, (h - F1) / 3], [0.5, 0.5, 0.55], { st: 8 }); K.box('nnConc', x - BAY_W, h, n > 0 ? z0 : z0 - 0.25, x + BAY_W, h + 0.5, n > 0 ? z1 + 0.25 : z1, { c: [0.5, 0.5, 0.55], st: 8 }); });
    front(w, 'z', z, x - BAY_W, x + BAY_W, n, 15, h, { kind: 'B', c: [0.8, 0.84, 0.95], seed: 5 });
  }
  // the city beyond: towers behind the houses, drawn only
  function beyond(w, W, D) {
    const K = kit(w); K.draw(() => {
      for (let i = 0; i < 64; i++) {
        const a = (i + hsh(i, 1, 510) * 0.8) / 64 * 6.2832, far = i % 2, r = (far ? 58 : 16) + hsh(i, 2, 511) * (far ? 60 : 22), ux = Math.cos(a), uz = Math.sin(a), t = Math.min((W / 2 + 6) / Math.max(0.001, Math.abs(ux)), (D / 2 + 6) / Math.max(0.001, Math.abs(uz))) + r, x = W / 2 + ux * t, z = D / 2 + uz * t, hx = 7 + hsh(i, 3, 512) * 7, hz = 7 + hsh(i, 4, 513) * 7, h = (far ? 50 : 30) + hsh(i, 5, 514) * (far ? 80 : 34), kd = 'BBCA'[Math.floor(hsh(i, 6, 515) * 4)], c = mul(TINT[i % TINT.length], 0.42);
        if (x + hx > -14 && x - hx < W + 14 && z + hz > -26 && z - hz < D + 16) continue; const nb = Math.round(hx * 2 / 3.6), nf = Math.round(h / 3.6), cu = Math.floor(hsh(i, 7, 516) * 8) / 8;
        const F0 = (O, U, n, m) => K.face('nnG' + kd, O, U, [0, h, 0], n, [cu, 0, cu + m / 8, nf / 8], c, { raw: true, st: 200 }), md = Math.round(hz * 2 / 3.6);
        F0([x - hx, 0, z + hz], [2 * hx, 0, 0], [0, 0, 1], nb); F0([x + hx, 0, z - hz], [-2 * hx, 0, 0], [0, 0, -1], nb); F0([x + hx, 0, z + hz], [0, 0, -2 * hz], [1, 0, 0], md); F0([x - hx, 0, z - hz], [0, 0, 2 * hz], [-1, 0, 0], md); K.box('nnConc', x - hx, h, z - hz, x + hx, h + 0.6, z + hz, { c: mul(c, 0.7), raw: true, st: 200 });
        if (hsh(i, 8, 517) > 0.82) K.box('nnTube', x - 0.4, h + 3, z - 0.4, x + 0.4, h + 3.8, z + 0.4, { c: [2.4, 0.2, 0.16], raw: true, g: 0 }); if (hsh(i, 9, 518) > 0.9) { const hu = HUE[Math.floor(hsh(i, 10, 519) * 8)][0]; for (const s of [-1, 1]) for (const q of [-1, 1]) K.box('nnTube', x + s * hx - 0.12, h * 0.3, z + q * hz - 0.12, x + s * hx + 0.12, h, z + q * hz + 0.12, { c: mul(hu, 1.5), raw: true, g: 0, st: 200 }); }
      }
    });
  }
  // the ground: one box, tarred; pavements (rects) of slabs, white lines
  function ground(w, W, D, o) {
    const K = kit(w), c = w.addCollider(0, -14, 0, W, 0, D, { surf: 'stone' }); c.vis = true; c.noFire = true; c.mk = 'nnAsph';
    K.draw(() => {
      for (let z = 0; z < D; z += 20) { const d = Math.min(20, D - z); K.face('nnAsph', [0, 0, z + d], [W, 0, 0], [0, 0, -d], [0, 1, 0], [0, -(z + d) / 5, W / 5, -z / 5], [1.02, 1.02, 1.08], { st: 1.9, vary: true }); }
      for (const [x0, z0, x1, z1] of (o && o.pave) || []) K.face('nnPaveG', [x0, 0.006, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], [0, 1, 0], [x0 / 2, -z1 / 2, x1 / 2, -z0 / 2], [0.94, 0.94, 0.98], { st: 2, vary: true });
      for (const [x0, z0, x1, z1, k] of (o && o.lines) || []) K.face('nnPaint', [x0, 0.012, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], [0, 1, 0], [x0 / 2, -z1 / 2, x1 / 2, -z0 / 2], mul([0.9, 0.9, 0.9], k || 1), { st: 2.5 });
      // (and what fifteen years laid on it, by a grid of three metres; a thing that stands there hides what is under it)
      const N = K.DEC; if (N.grass !== undefined) for (let gx = 1.5; gx < W - 1; gx += 3) for (let gz = 1.5; gz < D - 1; gz += 3) {
        const h1 = (k) => hsh(gx + k * 2.3, gz - k, 721), k = h1(0), x = gx + (h1(1) - 0.5) * 2, z = gz + (h1(2) - 0.5) * 2, a = h1(3) * 6; if (k < 0.5 && w.floorBelow(x, 2, z) > 0.03) continue;
        if (k < 0.10) K.mark(N.crack, x, 0.02, z, 2.6 + h1(4) * 1.6, 2.6 + h1(4) * 1.6, a, 0.8); else if (k < 0.20) K.mark(N.leaves, x, 0.021, z, 1.6 + h1(4) * 1.4, 1.6 + h1(4) * 1.4, a, 0.8); else if (k < 0.27) K.mark(N.moss, x, 0.019, z, 2 + h1(4) * 1.6, 1.6 + h1(4) * 1.6, a, 0.8); else if (k < 0.33) K.mark(N.paper, x, 0.022, z, 1.5 + h1(4) * 0.8, 1.5 + h1(4) * 0.8, a, 0.7); else if (k < 0.37) K.mark(N.dust, x, 0.018, z, 2.4, 2.4, a, 0.7);
        if (k < 0.10 || (k > 0.20 && k < 0.24)) for (let j = 0; j < 4; j++) K.tuft(x + Math.cos(a + j) * h1(j + 5) * 1.1, 0, z + Math.sin(a + j) * h1(j + 9) * 1.1, 0.2 + h1(j + 13) * 0.36, h1(j + 17));
      }
    });
  }
  // foes come in on the ground itself, clear of what stands on it and off the track (as in the works: field_plant.js)
  function spawnOnFloor(ww) {
    const R = 0.5, ok = (w, x, y, z) => w.boxFree(x - R, y + 0.05, z - R, x + R, y + 1.9, z + R) && Math.abs(w.floorBelow(x, y + 0.3, z) - y) < 0.06, base = ww.randomOpenCell;
    ww.randomOpenCell = function (rng, filter) { return base.call(this, rng, (x, z, i) => (!filter || filter(x, z, i)) && Math.abs(this.nf[i]) < 0.3 && ok(this, x, this.nf[i], z)); };
    ww.spawnClear = (x, y, z) => ok(ww, x, y, z);
  }

  // ================================================================ the area
  NN.LAYOUTS = ['avenue', 'alleys', 'square'];
  function plan(rng, layout, W, D, zr) {
    const j = () => rng.int(-1, 1), zN = [17, zr - 9.5], zS = [zr + 9.5, D - 13], B = [], put = (r, x0, x1, t, o) => { const z = r === 'N' ? zN : zS; B.push(Object.assign({ row: r, x0: Math.ceil(x0), x1: Math.floor(x1), z0: Math.ceil(z[0]), z1: Math.floor(z[1]), t }, o)); }; // (on the metre, as the plan of the ways is: a strip of street in a cell whose middle the house has was taken for its roof, and what stood in it stayed there)
    // t: 'low' a house with a roof to walk on, 'tall'. br: a footbridge to the railway's deck; stair: a flight up on that side; over: joined across the avenue
    for (const r of ['N', 'S']) {
      if (layout === 'avenue') { const a = j(), b = j(), f = rng.chance(0.5), g = rng.chance(0.65) ? f : !f; put(r, 5, 19 + a, f ? 'tall' : 'low', { br: true }); put(r, 22.5 + a, 36, f ? 'low' : 'tall', { br: true, stair: 'W', over: 1 }); put(r, 48, 61.5 + b, g ? 'low' : 'tall', { br: true, stair: 'E', over: 1 }); put(r, 65 + b, 79, g ? 'tall' : 'low', { br: true }); }
      if (layout === 'alleys') { const f = rng.chance(0.5); put(r, 5, 14.5, f ? 'low' : 'tall', { br: true, stair: 'E' }); put(r, 18, 27, f ? 'tall' : 'low', { br: true, stair: 'W' }); put(r, 30, 38, 'tall', { split: true }); put(r, 46, 54, 'tall', { split: true }); put(r, 57, 66, f ? 'low' : 'tall', { br: true, stair: 'E' }); put(r, 69.5, 79, f ? 'tall' : 'low', { br: true, stair: 'W' }); }
      if (layout === 'square') { if (r === 'N') { put(r, 5, 22 + j(), 'tall'); put(r, 32, 52, 'low', { br: true, stair: rng.chance(0.5) ? 'W' : 'E' }); put(r, 62 + j(), 79, 'tall'); } else { const f = rng.chance(0.5); put(r, 5, 21, f ? 'low' : 'tall', { br: true, stair: 'E' }); put(r, 63, 79, f ? 'tall' : 'low', { br: true, stair: 'W' }); } }
    }
    return B;
  }
  // the flights up to the railway's deck, along its edge: one in the west half and one in the east half of each side
  function flights(w, rng, occ, W, zr, deckGaps) {
    const K = kit(w); w.nnStairs = [];
    for (const side of ['N', 'S']) for (const half of [0, 1]) {
      const zc = side === 'N' ? zr - RW.HW - 1.2 : zr + RW.HW + 1.2, tak = deckGaps.filter((g) => g.side === side).map((g) => [g.a - 0.4, g.b + 0.4]), lo = half ? W / 2 + 5 : 4, hi = half ? W - 4 : W / 2 - 5;
      for (let t = 0; t < 60; t++) {
        const dir = rng.chance(0.5) ? 1 : -1, a = Math.round(rng.range(lo, hi - 14.2)), b = a + 14.2; if (b > hi + 0.6 || tak.some(([p, q]) => b > p && a < q)) continue;
        const L0 = dir > 0 ? a : b - 2.2, L1 = L0 + 2.2, zo = side === 'N' ? zc - 1.13 : zc + 1.13, xe = dir > 0 ? L0 + 0.07 : L1 - 0.07;
        both(w, 'nnConc', L0, 0, zc - 1.2, L1, RW.Y, zc + 1.2, { c: [0.75, 0.76, 0.8], uv: 3, tag: 'bridge' }); steps(w, dir > 0 ? 'E' : 'W', dir > 0 ? L1 : L0, zc, 2.4, 0, RW.Y); deckGaps.push({ side, a: L0 + 0.1, b: L1 - 0.1 });
        // (the half metre between the flight and the middle of the next cell, under the deck's edge, goes up with the steps: left as floor, a foe
        // in it stood, by the plan, on the step over it, and pushed at the flight's side for good)
        { const zi = side === 'N' ? zc + 1.2 : zc - 1.7, top = (i) => Math.min(RW.Y - i * 0.25, RW.YT - 0.35); both(w, 'nnConc', L0, 0, zi, L1, RW.YT - 0.35, zi + 0.5, { c: [0.75, 0.76, 0.8], uv: 3 }); for (let i = 0; i < 24; i++) { const e = (dir > 0 ? L1 : L0) + dir * i * 0.5; both(w, 'nnConc', Math.min(e, e + dir * 0.5), 0, zi, Math.max(e, e + dir * 0.5), top(i), zi + 0.5, { c: [0.78, 0.78, 0.82], uv: 3 }); } }
        rail(w, L0, zo, L1, zo, RW.Y); rail(w, xe, zc - 1.2, xe, zc + 1.2, RW.Y);
        for (let i = 0; i < 11; i++) { const y = RW.Y - 0.5 * i, x0 = dir > 0 ? L1 + i : L0 - i - 1; stop(w, x0, y - 0.6, zo - 0.07, x0 + 1, y + 0.62, zo + 0.07, 'metal'); }
        slope(w, true, dir > 0 ? L1 : L0, dir, zo, 0, 11, RW.Y + 0.87);
        { const n = side === 'N' ? -1 : 1, e = dir > 0 ? L1 : L0; dress(w, false, zc + n * 1.2, n, e - dir * 2.2, dir, 2.2, () => RW.Y); dress(w, false, zc + n * 1.2, n, e, dir, 12, (u) => RW.Y - 0.45 - u / 2); dress(w, true, e - dir * 2.2, -dir, zc - 1.2, 1, 2.4, () => RW.Y); }
        occ.mark(a - 1.6, zc - 1.3, b + 1.6, zc + 1.3); w.nnStairs.push({ side, a, b, zc }); break;
      }
    }
  }
  // A step down that goes over a railing is no way down: the plan of the ways looks for one on the level only (world.js navEdges), and sent a
  // foe on a flight of stairs sideways through its rail, where it pressed for good
  function railed(w) {
    const d0 = w.dropBarred, memo = new Map(), q = [], M = (n) => { const i = n % w.N; return [i % w.Wn - w.xo + 0.5, ((i / w.Wn) | 0) - w.zo + 0.5]; };
    w.dropBarred = function (a, b, c1, c2) {
      if (d0.call(this, a, b, c1, c2)) return true; const f = this.nf[a]; if (!(this.nf[b] - f < -0.8)) return false;
      const key = a * 65536 + b; let r = memo.get(key); if (r !== undefined) return r;
      const [x0, z0] = M(a), [x1, z1] = M(b), dx = x1 - x0, dz = z1 - z0; q.length = 0; r = false;
      for (const c of this.query(Math.min(x0, x1) - 0.01, f + 0.6, Math.min(z0, z1) - 0.01, Math.max(x0, x1) + 0.01, f + 1, Math.max(z0, z1) + 0.01, q)) {
        if (c.dest || c.navIgnore || c.shotOnly || c.y1 <= f + 0.6 || c.y0 >= f + 1) continue; let t0 = 0, t1 = 1;
        for (const [o, d, lo, hi] of [[x0, dx, c.x0, c.x1], [z0, dz, c.z0, c.z1]]) { if (!d) { if (o <= lo || o >= hi) t1 = -1; } else { const p = (lo - o) / d, s = (hi - o) / d; t0 = Math.max(t0, Math.min(p, s)); t1 = Math.min(t1, Math.max(p, s)); } }
        if (t0 < t1) { r = true; break; }
      }
      memo.set(key, r); return r;
    };
  }
  function genNeon(area, seed, extraChests, gateN, kind) {
    hooks();
    const rng = new G.RNG(seed), layout = F.pickLayout(rng, 'neon', NN.LAYOUTS), W = 84, zr = 45 + rng.int(0, 3), D = zr + 32 + rng.int(0, 4), gxs = LG.gateXs(W, gateN || 1);
    const w = new G.World(W, D, 'neon'); railed(w); mats(w); const K = kit(w), BL = plan(rng.fork('plan'), layout, W, D, zr);
    w._fmask = new Uint8Array(W * D).fill(1); w._floorDone = {}; w.platTops = []; w._dressed = true; w.layout = layout; w.navLayers = 2; w.airMaxY = ROOF + 2;   // (what flies goes round the towers, never up over a corner of one: there it stayed, out of your reach)
    const occ = H.Occ(W, D); FB.reserve(occ, W, D, gateN);
    // ---- the four sides
    gates(w, rng, W, D, 24, { gates: gateN }); for (const g of gxs) w.skyCap(g - BAY_W, 24, 0, g + BAY_W, 1.5);
    { let x = 0; gxs.forEach((g, i) => { row(w, 'N', W, D, x, g - BAY_W, [15, 27], { capA: i === 0 }); bay(w, g, 0, 1, 24, 2.5); x = g + BAY_W; }); row(w, 'N', W, D, x, W, [15, 27], { capB: true }); }
    row(w, 'S', W, D, 0, W / 2 - BAY_W, [15, 27], { capA: true }); row(w, 'S', W, D, W / 2 + BAY_W, W, [15, 27], { capB: true }); bay(w, W / 2, D, -1, 24, 4.6);
    stop(w, W / 2 - 4.6, w.arrCove ? 8.4 : 6, D, W / 2 + 4.6, 24, D + 3).navIgnore = true;
    for (const s of ['W', 'E']) { row(w, s, W, D, 0, zr - 5.2, [16, 30], {}); row(w, s, W, D, zr + 5.2, D, [16, 30], {}); portal(w, s, zr, W, 21); }
    // ---- the blocks. A low one by the railway is joined to its deck; two of them across the avenue to each other
    const deckGaps = [], lows = BL.filter((b) => b.t === 'low'), br = [];
    for (const b of lows) { b.gaps = []; if (b.br) { const sw = b.stair === 'W' ? 3 : 0, se = b.stair === 'E' ? 3 : 0, c = Math.round(rng.range(b.x0 + sw + 2, b.x1 - se - 2)); b.gaps.push({ side: b.row === 'N' ? 'S' : 'N', a: c - 1.1, b: c + 1.1 }); deckGaps.push({ side: b.row, a: c - 1.1, b: c + 1.1 }); br.push(b.row === 'N' ? ['z', c, b.z1, zr - RW.HW] : ['z', c, zr + RW.HW, b.z0]); } }
    for (const r of ['N', 'S']) { const q = lows.filter((b) => b.row === r && b.over); if (q.length === 2) { const c = Math.round((q[0].z0 + q[0].z1) / 2 + rng.range(-3, 3)); q[0].gaps.push({ side: 'E', a: c - 1.1, b: c + 1.1 }); q[1].gaps.push({ side: 'W', a: c - 1.1, b: c + 1.1 }); br.push(['x', c, q[0].x1, q[1].x0]); } }
    flights(w, rng, occ, W, zr, deckGaps);
    for (const b of BL) {
      if (b.t === 'low') {
        const o = { stair: b.stair, up: rng.chance(0.5) ? 1 : -1, gaps: b.gaps }, B = low(w, b, o); b.B = B;
        const keep = b.gaps.map((g) => (g.side === 'N' ? [g.a - 0.4, B.z0, g.b + 0.4, B.z0 + 3.5] : g.side === 'S' ? [g.a - 0.4, B.z1 - 3.5, g.b + 0.4, B.z1] : g.side === 'E' ? [B.x1 - 3.5, g.a - 0.4, B.x1, g.b + 0.4] : [B.x0, g.a - 0.4, B.x0 + 3.5, g.b + 0.4]));
        if (o.stairAt) { const S = o.stairAt, z = S.up > 0 ? B.z0 : B.z1 - 3; keep.push(b.stair === 'W' ? [B.x0, z, B.x0 + 2, z + 3] : [B.x1 - 2, z, B.x1, z + 3]); occ.mark(S.x - 1.4, S.up > 0 ? S.z - 0.2 : S.z - 2.2, S.x + 1.4, S.up > 0 ? S.z + 2.2 : S.z + 0.2); }
        roofThings(w, rng, B, keep, b.row === 'N' ? -1 : 1);
      } else {
        const h = 15 + rng.int(0, 5) * 3, d = b.z1 - b.z0;
        if (b.split && d > 15) { const c = b.cut = Math.round((b.z0 + b.z1) / 2 + rng.range(-2, 2)); tower(w, { x0: b.x0, x1: b.x1, z0: b.z0, z1: c - 1.6 }, h); tower(w, { x0: b.x0, x1: b.x1, z0: c + 1.6, z1: b.z1 }, 15 + rng.int(0, 5) * 3); } else tower(w, b, h);
      }
      if (b.cut) { occ.mark(b.x0, b.z0, b.x1, b.cut - 1.6, 2); occ.mark(b.x0, b.cut + 1.6, b.x1, b.z1, 2); } else occ.mark(b.x0, b.z0, b.x1, b.z1, 2);
    }
    for (const [ax, c, a, b] of br) footbridge(w, ax, c, a, b);
    railway(w, rng, zr, W, { gaps: deckGaps }); for (let x = 6; x < W - 3; x += 12) for (const s of [-1, 1]) occ.mark(x - 1, zr + s * 3.3 - 1, x + 1, zr + s * 3.3 + 1);
    // ---- the ground's pavements and lines
    const pave = [[0, 0, W, 4.2], [0, D - 5.2, W, D], [0, 4.2, 1.8, D - 5.2], [W - 1.8, 4.2, W, D - 5.2]], lines = [], av = layout === 'square' ? null : layout === 'avenue' ? [36, 48] : [38, 46];
    for (const b of BL) pave.push([b.x0 - 1.5, b.z0 - 1.5, b.x1 + 1.5, b.z1 + 1.5]);
    if (av) for (let z = 18; z < D - 14; z += 4) if (Math.abs(z + 1 - zr) > 10) lines.push([W / 2 - 0.07, z, W / 2 + 0.07, z + 2, 0.8]);
    for (const z of [zr - 9.2, zr + 6.6]) for (let x = W / 2 - 3.6; x < W / 2 + 3.6; x += 0.9) lines.push([x, z, x + 0.45, z + 2.6, 0.8]);
    for (let x = 4; x < W - 6; x += 5) lines.push([x, 10.4, x + 2.4, 10.54, 0.7], [x, D - 9.1, x + 2.4, D - 8.96, 0.7]);
    ground(w, W, D, { pave, lines });
    guides(w, BL, W, gxs);
    street(w, rng, occ, { BL, W, D, zr, layout, gxs, av });
    beyond(w, W, D); K.flush(); lamps(w, 34, 6.5);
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
  // the house the railway runs into: its foot closed, the mouth in it, windows over that
  function portal(w, s, zr, W, h) {
    const K = kit(w), x0 = s === 'W' ? 0 : W, n = s === 'W' ? 1 : -1, a = zr - 5.2, b = zr + 5.2, t = RW.TR, yt = RW.YT, top = yt + 5.4, q = (z0, z1, y0, y1) => stop(w, Math.min(x0, x0 - n * 3), y0, z0, Math.max(x0, x0 - n * 3), y1, z1); q(a, b, -1, yt); q(a, zr - t, yt, h); q(zr + t, b, yt, h); q(zr - t, zr + t, top, h);
    K.draw(() => { const F0 = (z0, z1, y0, y1) => K.face('nnConc', n > 0 ? [x0, y0, z1] : [x0, y0, z0], [0, 0, n > 0 ? z0 - z1 : z1 - z0], [0, y1 - y0, 0], [n, 0, 0], [z0 / 3, y0 / 3, z1 / 3, y1 / 3], [0.6, 0.6, 0.66], { g0: 0.3 }); F0(a, b, 0, yt); F0(a, zr - t, yt, top + 0.9); F0(zr + t, b, yt, top + 0.9); F0(zr - t, zr + t, top, top + 0.9); K.box('nnConc', Math.min(x0 + n * 0.25, x0 - n * 3), h, a, Math.max(x0 + n * 0.25, x0 - n * 3), h + 0.5, b, { c: [0.6, 0.6, 0.64], st: 8 }); });
    front(w, 'x', x0, a, b, n, top + 0.9, h, { kind: 'B', c: [0.8, 0.84, 0.95], seed: 9 });
  }
  function footbridge(w, ax, c, a, b) {
    const X = ax === 'x', K = kit(w), Q = (u0, v0, u1, v1) => (X ? [u0, c + v0, u1, c + v1] : [c + v0, u0, c + v1, u1]), y = ROOF, q = Q(a, -1.1, b, 1.1); stop(w, q[0], y - 0.35, q[1], q[2], y, q[3], 'metal', { tag: 'bridge' });
    K.draw(() => { K.box('nnConc', q[0], y - 0.12, q[1], q[2], y, q[3], { c: [0.72, 0.73, 0.78], uv: 3, g: 0 }); for (const v of [-1.1, 0.96]) { const r = Q(a, v, b, v + 0.14); K.box('nnSteel', r[0], y - 0.35, r[1], r[2], y - 0.02, r[3], { c: [0.30, 0.42, 0.44], g: 0 }); } for (let u = a + 0.6; u < b; u += 1.5) { const r = Q(u - 0.05, -1, u + 0.05, 1); K.box('nnSteel', r[0], y - 0.32, r[1], r[2], y - 0.12, r[3], { c: [0.28, 0.38, 0.4], g: 0 }); } });
    for (const v of [-1.03, 1.03]) { const r = Q(a, v, b, v); rail(w, r[0], r[1], r[2], r[3], y, { c: [0.30, 0.42, 0.44] }); }
    // (a line of light along its foot, over the street)
    const hu = HUE[Math.floor(hsh(a, c, 520) * 8)][0], on = live(a, c, 16, 0.5); for (const v of [-1.16, 1.12]) K.draw(() => { const r = Q(a, v, b, v + 0.04); K.box(on ? 'nnTube' : 'nnPlas', r[0], y - 0.2, r[1], r[2], y - 0.15, r[3], { c: on ? mul(hu, 1.8) : [0.4, 0.4, 0.42], raw: on, g: 0, st: 30 }); }); if (on) for (let u = a + 1.5; u < b; u += 4) for (const v of [-2, 2]) { const r = Q(u, v, u, v); K.emit(r[0], y - 0.6, r[1], hu, 0.7, 4); }
  }
  // Over the mouth of every street that comes out before the gates hangs a board with a cell to each gate: an arrow to it and, once it
  // is open, the very face that hangs over it (areas.js). Until then the arrows are dim and the cells are dark
  function guides(w, BL, W, gxs) {
    const N = BL.filter((b) => b.row === 'N').sort((a, b) => a.x0 - b.x0), L = w.nnGuides = []; let x = 0; const gaps = []; for (const b of N) { gaps.push([x, b.x0]); x = b.x1; } gaps.push([x, W]);
    for (const [a, b] of gaps) {
      const wd = b - a, n = gxs.length, cw = Math.min(2.5, (Math.min(wd, 11) - 0.5) / n), hf = (cw - 0.16) * 2.4 / 5.6, ha = Math.min(0.62, cw * 0.5), h = hf + ha + 0.3, y = 3.9, cx = (a + b) / 2, hw = cw * n / 2 + 0.06; if (wd < 2.8) continue;
      let z = 0; for (let k = 0; k < 9 && !z; k++) { const q = N[0].z0 + 0.9 + k * 0.6; if (w.boxFree(a + 0.02, y - 0.1, q - 0.3, b - 0.02, y + h + 0.5, q + 0.3)) z = q; } if (!z) continue;
      const K = kit(w); stop(w, cx - hw, y, z - 0.1, cx + hw, y + h, z + 0.1, 'metal').navIgnore = true; stop(w, a, y + h, z - 0.1, b, y + h + 0.2, z + 0.1, 'metal').navIgnore = true; for (const s of [-0.5, 0.5]) K.emit(cx + hw * s, y, z + 1.3, [0.9, 0.95, 1], 0.5, 4);
      K.draw(() => { K.box('nnSteel', cx - hw, y, z - 0.1, cx + hw, y + h, z + 0.1, { c: [0.16, 0.17, 0.2], g: 0 }); K.box('nnSteel', a, y + h, z - 0.1, b, y + h + 0.2, z + 0.1, { c: [0.3, 0.33, 0.38], g: 0 }); for (const s of [-1, 1]) K.box('nnSteel', s < 0 ? a : b - 0.06, y + h - 0.12, z - 0.18, s < 0 ? a + 0.06 : b, y + h + 0.32, z + 0.18, { c: [0.24, 0.26, 0.3], g: 0 }); K.box('nnTube', cx - hw, y - 0.05, z + 0.03, cx + hw, y, z + 0.1, { c: [1.5, 1.6, 1.75], raw: true, g: 0, st: 20 }); for (let i = 1; i < n; i++) K.box('nnSteel', cx - hw + 0.06 + cw * i - 0.025, y + 0.06, z + 0.1, cx - hw + 0.06 + cw * i + 0.025, y + h - 0.06, z + 0.115, { c: [0.5, 0.53, 0.58], g: 0 }); });
      gxs.forEach((g, i) => L.push({ i, x: cx - hw + 0.06 + cw * (i + 0.5), y: y + 0.08 + hf / 2, z: z + 0.112, hw: cw / 2 - 0.08, hh: hf / 2, ya: y + 0.16 + hf + ha / 2, r: ha / 2, d: Math.abs(g - cx) < 5 ? 1 : g < cx ? 0 : 2 }));
    }
    const flat1 = (Q) => { const p = [], uv = [], ix = []; for (const [x, y, z, a, b, u0, u1] of Q) { const k = p.length / 3; p.push(x - a, y - b, z, x + a, y - b, z, x + a, y + b, z, x - a, y + b, z); uv.push(u0, 0, u1, 0, u1, 1, u0, 1); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; };
    w.deferred.push((grp) => {
      const M = w.nnGuide = { cells: [], open: 0 }, add = (Q, m) => { const o = new THREE.Mesh(flat1(Q), m); o.castShadow = false; grp.add(o); return o; };
      gxs.forEach((g, i) => {
        const Q = L.filter((q) => q.i === i); if (!Q.length) return; const mt = (map, c) => new THREE.MeshBasicMaterial({ map, color: c, transparent: true });
        M.cells.push({ i, arrow: add(Q.map((q) => [q.x, q.ya, q.z, q.r, q.r, q.d / 3, (q.d + 1) / 3]), mt(gk('arrowT', arrowTex), 0x4a5058)), face: add(Q.map((q) => [q.x, q.y, q.z, q.hw, q.hh, 0, 1]), mt(gk('arrowT', arrowTex), 0x000000)) });
      });
    });
  }
  const arrowTex = () => canvasTex(384, 128, (g) => { g.clearRect(0, 0, 384, 128); ['left', 'up', 'right'].forEach((k, i) => { g.lineCap = g.lineJoin = 'round'; g.lineWidth = 17; G.Odd.mark(g, k, 64 + i * 128, 64, 92, '#fff'); }); });
  function guideTick(w) {
    const M = w.nnGuide; if (!M || M.open === w.exits.length) return; M.open = 0;
    for (const e of w.exits) { if (!e.open || !e.label) continue; M.open++; const c = M.cells.find((q) => q.i === w.exits.indexOf(e)); if (!c || c.on) continue; c.on = true; c.face.material.map = e.label.material.map; c.face.material.color.set(0xffffff); const T = G.Areas && G.Areas.TYPES[e.type]; c.arrow.material.color.set(T ? T.color : 0xffffff).multiplyScalar(1.25); }
  }
  // ---- what stands and hangs in the streets
  const SIZE = { vend: [1.04, 0.8], stall: [3.3, 2.6], car: [4.4, 1.9], van: [4.6, 2.0], planter: [2.6, 0.9], wall: [2.2, 0.6], board: [0.6, 0.4], bikes: [1.7, 1.4], booth: [1.05, 1.05] };
  const FOUR = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  // the big signs flat on a tower's walls (R: its box; zc, nz: the side that looks at the open)
  function towerSigns(w, R, nz) {
    const zc = nz < 0 ? R.z0 : R.z1, zb = nz < 0 ? R.z1 : R.z0, x = (R.x0 + R.x1) / 2, wd = R.x1 - R.x0, k = hsh(R.x0, R.z1, 620), p = Math.floor(k * 6.6) % 4;
    if (k < 0.6 && wd > 7.5) flatSign(w, x, 12.0, zc, [0, nz], Math.min(4, wd / 2 - 1.2), Math.min(2, wd / 4 - 0.6), [0, p / 4, 1, p / 4 + 0.25], [[1, 0.5, 0.9], [0.4, 0.7, 1], [1, 0.7, 0.4], [0.4, 1, 0.8]][p], 1.5, 'nnScreen');
    const j = Math.floor(hsh(R.z1, R.x1, 621) * 16), sx = hsh(R.x1, R.z0, 622) < 0.5 ? [R.x0, [-1, 0]] : [R.x1, [1, 0]]; flatSign(w, sx[0], 9.8, (R.z0 + R.z1) / 2, sx[1], 1.5, 1.5, cellQ(j), HUE[SQH[j]][0], 1.1);
    const i = Math.floor(hsh(R.x0, R.x1, 623) * 32); flatSign(w, x, 11.2, zb, [0, -nz], Math.min(3.2, wd / 2 - 0.8), Math.min(3.2, wd / 2 - 0.8) / 4, cellW(i), HUE[WIDE[i][0]][0], 1.2);
  }
  function street(w, rng, occ, o) {
    const { BL, W, D, zr, layout, gxs } = o, K = kit(w), P = G.Props;
    const put = (nm, x, z, q, m) => { const sz = SIZE[nm], a = q % 2 ? sz[1] : sz[0], b = q % 2 ? sz[0] : sz[1], g = m === undefined ? 0.3 : m; if (!occ.free(x - a / 2 - g, z - b / 2 - g, x + a / 2 + g, z + b / 2 + g)) return false; occ.mark(x - a / 2, z - b / 2, x + a / 2, z + b / 2); THINGS[nm](w, x, z, q, hsh(x, z, 600)); return true; };
    // under the railway, between its piers: stalls, a machine beside some
    for (let x = 12; x < W - 6; x += 12) { if (Math.abs(x - W / 2) < 7 || rng.chance(0.25)) continue; const s = rng.chance(0.5) ? 0 : 2, z = zr + (s ? 0.9 : -0.9); if (put('stall', x, z, s, 0) && rng.chance(0.6)) put('vend', x + (rng.chance(0.5) ? 2.7 : -2.7), z, s, 0); }
    for (const x of [9, 21, 33, 51, 63, 75]) { const on = live(x, zr, 15, 0.55); if (on) K.emit(x, 4.5, zr, [1, 0.86, 0.66], 0.9, 5); K.draw(() => K.box(on ? 'nnTube' : 'nnPlas', x - 0.8, 4.84, zr - 0.05, x + 0.8, 4.9, zr + 0.05, { c: on ? [2.1, 1.8, 1.4] : [0.5, 0.5, 0.5], raw: on, g: 0 })); }
    // against the walls: machines, boards, bicycles, what breaks
    const walls = [], want = { vend: 7, board: 9, bikes: 4, booth: 2 }, upTo = { vend: 0.22, board: 0.5, bikes: 0.62, booth: 0.68 }; let nc = 0, nx = 0, nu = 0;
    for (const b of BL) { for (let z = b.z0 + 1.6; z < b.z1 - 1; z += 2.1) walls.push([b.x0, z, 3], [b.x1, z, 1]); for (let x = b.x0 + 1.6; x < b.x1 - 1; x += 2.1) walls.push([x, b.z0, 2], [x, b.z1, 0]); }
    for (let z = 8; z < D - 6; z += 2.3) if (Math.abs(z - zr) > 6) walls.push([0, z, 1], [W, z, 3]); for (let x = 3; x < W - 2; x += 2.3) { if (!gxs.some((g) => Math.abs(g - x) < 6)) walls.push([x, 0, 0]); if (Math.abs(x - W / 2) > 7) walls.push([x, D, 2]); }
    walls.sort((a, b) => hsh(a[0], a[1], 601) - hsh(b[0], b[1], 601));
    for (const [x, z, q] of walls) {
      const n = FOUR[q], k = rng.next(), nm = Object.keys(want).find((s) => want[s] > 0 && k < upTo[s]);
      if (nm) { const d = SIZE[nm][1] / 2 + 0.12; if (put(nm, x + n[0] * d, z + n[1] * d, q, 0.2)) want[nm]--; continue; }
      const X = x + n[0] * 0.75, Z = z + n[1] * 0.75; if (nc + nx + nu > 22 || !occ.free(X - 0.7, Z - 0.7, X + 0.7, Z + 0.7)) continue;
      if (k < 0.8 && nc < 10) { P.crate(w, X, Z, 0, rng); nc++; } else if (k < 0.88 && nx < 5) { P.barrel(w, X, Z, 0, rng, rng.chance(0.6)); nx++; } else if (nu < 7) { P.urn(w, X, Z, 0, rng); nu++; } else continue; occ.mark(X - 0.5, Z - 0.5, X + 0.5, Z + 0.5);
    }
    // in the open: cars by the kerb, tubs, lengths of road wall
    const park = []; for (const z of [D - 7.6, 7.4]) for (let x = 6; x < W - 5; x += 6.5) park.push([x, z, rng.chance(0.5) ? 0 : 2]);
    if (layout === 'avenue') for (const x of [o.av[0] + 3.2, o.av[1] - 3.2]) for (let z = 20; z < D - 16; z += 7) park.push([x, z, rng.chance(0.5) ? 1 : 3]);
    if (layout === 'square') for (const [x, z] of [[27.5, 24], [56.5, 24], [27.5, 32], [56.5, 32]]) park.push([x, z, 1]);
    for (const [x, z, q] of park) { if (!rng.chance(0.36) || (z < 12 && gxs.some((g) => Math.abs(g - x) < 7))) continue; put(rng.chance(0.35) ? 'van' : 'car', x + (q & 1 ? 0 : 1) * (o.j = rng.range(-0.6, 0.6)), z + (q & 1 ? o.j : 0), q, 0.7); }   // (moved along its length: between it and the wall a big one gets by)
    if (layout === 'square') plaza(w, occ, W / 2, (zr + 9.5 + D - 13) / 2);
    for (let i = 0, n = 0; i < 60 && n < 7; i++) { const q = rng.int(0, 1), x = Math.round(rng.range(4, W - 4)) + (q ? 0 : 0.5), z = Math.round(rng.range(14, D - 8)) + (q ? 0.5 : 0);   // (their length between the cells of the walkers' map: nobody stands along their tops)
      if (put(rng.chance(0.55) ? 'planter' : 'wall', x, z, q, 1.3)) n++; }
    // lamps at the corners, poles down one side of the south street
    for (const b of BL) { const x = b.x0 - 1.1, z = b.row === 'N' ? b.z0 - 1.1 : b.z1 + 1.1; if (occ.free(x - 0.3, z - 0.3, x + 0.3, z + 0.3)) { occ.mark(x - 0.3, z - 0.3, x + 0.3, z + 0.3); lamp(w, x, z, 0, b.row === 'N' ? -1 : 1, hsh(x, z, 602) < 0.5 ? [1, 0.82, 0.62] : [0.8, 0.9, 1]); } }
    { const L = [], z = D - 11.6; for (let x = 7; x < W; x += 17.5) if (Math.abs(x - W / 2) > 6 && occ.free(x - 0.4, z - 0.4, x + 0.4, z + 0.4)) { occ.mark(x - 0.4, z - 0.4, x + 0.4, z + 0.4); L.push([x, z]); } poles(w, L); }
    // the signs: standing out from the walls over the streets, flat on the towers
    const spots = []; for (const b of BL) if (b.t === 'tall') { for (let z = b.z0 + 1.2; z < b.z1 - 0.8; z += 3.4) if (!b.cut || Math.abs(z - b.cut) > 2.2) spots.push([b.x0, z, [-1, 0]], [b.x1, z, [1, 0]]); for (let x = b.x0 + 1.2; x < b.x1 - 0.8; x += 3.4) spots.push([x, b.z0, [0, -1]], [x, b.z1, [0, 1]]); }
    for (const r of w._nnRows || []) for (let u = r.u0 + 1.3; u < r.u1 - 1; u += 3.6) { if (r.side === 'W' && Math.abs(u - zr) > 6) spots.push([0, u, [1, 0]]); if (r.side === 'E' && Math.abs(u - zr) > 6) spots.push([W, u, [-1, 0]]); if (r.side === 'S') spots.push([u, D, [0, -1]]); if (r.side === 'N' && !gxs.some((g) => Math.abs(g - u) < 8)) spots.push([u, 0, [0, 1]]); }
    for (const [x, z, n] of spots) { const k = hsh(x, z, 610); if (k < 0.5) outSign(w, x, z, n, 4.7 + Math.floor(hsh(z, x, 611) * 3) * 0.7, Math.floor(hsh(x + z, z, 612) * 16), k < 0.2 ? 5.2 : 3.8); }
    for (const b of BL) if (b.t === 'tall') { const nz = b.row === 'N' ? -1 : 1; if (b.cut) towerSigns(w, nz < 0 ? { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.cut - 1.6 } : { x0: b.x0, x1: b.x1, z0: b.cut + 1.6, z1: b.z1 }, nz); else towerSigns(w, b, nz); }
    for (const b of BL) if (b.t === 'low' && b.B) { const R = b.B; for (const [ax, p, a, e, n] of [['x', R.x0, R.z0, R.z1, -1], ['x', R.x1, R.z0, R.z1, 1], ['z', R.z0, R.x0, R.x1, -1], ['z', R.z1, R.x0, R.x1, 1]]) { if ((b.stair === 'W' && ax === 'x' && n < 0) || (b.stair === 'E' && ax === 'x' && n > 0)) continue; const m = Math.max(1, Math.round((e - a) / 4.1)), s = (e - a) / m; for (let i = 0; i < m; i++) { const u = a + (i + 0.5) * s, k = hsh(p + u, u, 630); if (k > 0.62) continue; const j = Math.floor(hsh(u, p, 631) * 32), sq = k < 0.14, g = Math.floor(k * 110) % 16; flatSign(w, ax === 'x' ? p : u, 5.15, ax === 'x' ? u : p, ax === 'x' ? [n, 0] : [0, n], sq ? 0.66 : Math.min(1.8, s / 2 - 0.25), sq ? 0.66 : Math.min(1.8, s / 2 - 0.25) / 4, sq ? cellQ(g) : cellW(j), sq ? HUE[SQH[g]][0] : HUE[WIDE[j][0]][0], 0.8); } } }
    if (o.av) arch(w, W / 2, D - 14.6, (o.av[1] - o.av[0]) / 2 + 0.8, occ);
  }
  // the arch over the way in to the avenue
  function arch(w, x, z, hw, occ) {
    const K = kit(w), hu = HUE[7][0], hu2 = HUE[4][0];
    for (const s of [-1, 1]) { const X = x + s * hw; stop(w, X - 0.25, 0, z - 0.25, X + 0.25, 6.6, z + 0.25, 'metal'); if (occ) occ.mark(X - 0.6, z - 0.6, X + 0.6, z + 0.6); K.draw(() => { K.box('nnSteel', X - 0.22, 0, z - 0.22, X + 0.22, 6.6, z + 0.22, { c: [0.5, 0.12, 0.16] }); for (const d of [-0.24, 0.24]) K.box(s < 0 ? 'nnTube' : 'nnPlas', X - 0.03, 0.8, z + d - 0.03, X + 0.03, 6.4, z + d + 0.03, { c: s < 0 ? mul(hu, 1.9) : [0.4, 0.4, 0.42], raw: s < 0, g: 0, st: 20 }); }); if (s < 0) { K.emit(X, 3, z + 1, hu, 0.8, 4); K.emit(X, 3, z - 1, hu, 0.8, 4); } }
    stop(w, x - hw, 6.0, z - 0.2, x + hw, 7.6, z + 0.2, 'metal').navIgnore = true; for (const u of [-0.6, 0, 0.6]) for (const d of [-1.4, 1.4]) K.emit(x + hw * u, 6, z + d, u ? hu : hu2, 0.9, 5);
    K.draw(() => { K.box('nnSteel', x - hw, 6.0, z - 0.17, x + hw, 7.6, z + 0.17, { c: [0.14, 0.12, 0.18], g: 0 }); const a = Math.min(2.7, hw - 1.8); for (const s of [-1, 1]) { K.pic('nnSign', x, 6.8, z + s * 0.19, [s, 0, 0], a, a / 4, [0, 0, s], cellW(31), 1.1); for (const q of [-1, 1]) K.pic('nnSign', x + q * (hw - 0.95), 6.8, z + s * 0.19, [s, 0, 0], 0.66, 0.66, [0, 0, s], cellQ(4), q * s < 0 ? 1.1 : -0.5); for (const y of [6.04, 7.52]) K.box(y > 7 ? 'nnTube' : 'nnPlas', x - hw, y, z + s * 0.2 - 0.03, x + hw, y + 0.06, z + s * 0.2 + 0.03, { c: y > 7 ? mul(hu2, 1.9) : [0.4, 0.4, 0.42], raw: y > 7, g: 0, st: 20 }); } });
  }
  // the middle of the square: two steps round a pillar of screens
  function plaza(w, occ, x, z) {
    const K = kit(w); occ.mark(x - 4.5, z - 4.5, x + 4.5, z + 4.5); both(w, 'nnConc', x - 4, 0, z - 4, x + 4, 0.25, z + 4, { c: [0.8, 0.8, 0.85], uv: 3 }); both(w, 'nnConc', x - 3.2, 0.25, z - 3.2, x + 3.2, 0.5, z + 3.2, { c: [0.85, 0.85, 0.9], uv: 3 }); stop(w, x - 1.5, 0.5, z - 1.5, x + 1.5, 9, z + 1.5, 'metal');
    for (const n of FOUR) for (const y of [2.6, 6]) if (live(x + n[0], z + n[1] + y, 17, 0.6)) K.emit(x + n[0] * 3, y, z + n[1] * 3, [0.75, 0.6, 1], 1.3, 6);
    K.draw(() => { K.box('nnSteel', x - 1.5, 0.5, z - 1.5, x + 1.5, 9, z + 1.5, { c: [0.2, 0.2, 0.24] }); FOUR.forEach((n, i) => { const r = n[0] ? [0, 0, -n[0]] : [n[1], 0, 0]; for (let j = 0; j < 3; j++) { const p = ((i + j) % 4) / 4; if (hsh(i * 3, j * 5, 719) < 0.5) K.box('nnGlass', x + n[0] * 1.51 - (n[0] ? 0.01 : 1.4), 2.15 + j * 2.1, z + n[1] * 1.51 - (n[1] ? 0.01 : 1.4), x + n[0] * 1.51 + (n[0] ? 0.01 : 1.4), 4.05 + j * 2.1, z + n[1] * 1.51 + (n[1] ? 0.01 : 1.4), { g: 0 }); else K.pic('nnScreen', x + n[0] * 1.52, 3.1 + j * 2.1, z + n[1] * 1.52, r, 1.4, 0.95, [n[0], 0, n[1]], [0.18, p, 0.82, p + 0.25], 1.15); } }); });
  }
  F.gen.neon = (...a) => within(() => genNeon(...a));

  // ================================================================ the other places of a run through this field
  // ---- the merchant's place and the rooms (LG.shop, LG.room: what stands in them is theirs): a yard between the houses, open to the sky
  function roomShell(w0, rng, RW0, RD, o) {
    const gxs = LG.gateXs(RW0, o.gates || 1), K = kit(w0); mats(w0); w0._dressed = true;
    gates(w0, rng, RW0, RD, 18, { gates: o.gates }); { let x = 0; gxs.forEach((g, i) => { row(w0, 'N', RW0, RD, x, g - BAY_W, [12, 20], { capA: i === 0 }); bay(w0, g, 0, 1, 18, 2.5); x = g + BAY_W; }); row(w0, 'N', RW0, RD, x, RW0, [12, 20], { capB: true }); }
    row(w0, 'S', RW0, RD, 0, RW0 / 2 - BAY_W, [12, 20], { capA: true }); row(w0, 'S', RW0, RD, RW0 / 2 + BAY_W, RW0, [12, 20], { capB: true }); bay(w0, RW0 / 2, RD, -1, 18, 4.6); stop(w0, RW0 / 2 - 4.6, w0.arrCove ? 8.4 : 6, RD, RW0 / 2 + 4.6, 18, RD + 3).navIgnore = true;
    for (const s of ['W', 'E']) row(w0, s, RW0, RD, 0, RD, [13, 22], {});
    ground(w0, RW0, RD, { pave: [[0, 0, RW0, RD]] });
    for (const r of w0._nnRows || []) for (let u = r.u0 + 1.6; u < r.u1 - 1; u += 4.2) { const X = r.side === 'W' ? 0 : r.side === 'E' ? RW0 : u, Z = r.side === 'N' ? 0 : r.side === 'S' ? RD : u, n = { W: [1, 0], E: [-1, 0], N: [0, 1], S: [0, -1] }[r.side], k = hsh(X, Z, 640); if (k > 0.45 || (r.side === 'N' && gxs.some((g) => Math.abs(g - u) < 8)) || (r.side === 'S' && Math.abs(u - RW0 / 2) < 7)) continue; outSign(w0, X, Z, n, 4.8 + k * 2, Math.floor(hsh(Z, X, 641) * 16), 3.8); }
    // (the middle is lit from the houses' tops, so that what stands there is seen for what it is)
    for (const [x, z] of [[0.3, 0.35], [0.7, 0.35], [0.3, 0.72], [0.7, 0.72]]) K.emit(RW0 * x, 5, RD * z, [0.95, 0.9, 1], 0.9, 8);
    beyond(w0, RW0, RD); K.flush(); lamps(w0, 12, 6);
    for (const [x, z] of [[0.28, 0.4], [0.72, 0.4], [0.5, 0.7]]) w0.addLight(RW0 * x, 5.2, RD * z, { flame: 0, emit: false, steady: true, intensity: 9, range: 15, color: '#fff0e2', prio: 1.2 });
  }

  // ---- the way to the guardian: a back street 11 m wide between two rows of houses, the shop's bay half way down; a steel door slides aside
  // at its end. The guardian's place: a square among towers. Six of them stand into it, their walls bare and upright for one that climbs
  const GATE = 3.2, RHW = 5.5;
  // (where the towers stand into the square, by the middle of it: tests and the guardian's own file read w.neonWalls, the faces of them)
  const INTO = [{ x0: 0, z0: 8, x1: 12, z1: 20 }, { x0: 64, z0: 8, x1: 76, z1: 20 }, { x0: 0, z0: 46, x1: 12, z1: 58 }, { x0: 64, z0: 46, x1: 76, z1: 58 }, { x0: 24.6, z0: 0, x1: 33.2, z1: 7 }, { x0: 42.8, z0: 0, x1: 51.4, z1: 7 }];
  // (a wall of a tower with nothing on it but its windows and lines of tube: no sign, no awning)
  function bare(w, R, h, kd) { const K = kit(w), c = TINT[Math.floor(hsh(R.x0, R.z1, 650) * TINT.length)], k = Math.floor(hsh(R.z0, R.x1, 651) * 8), hu = HUE[k][0]; stop(w, R.x0, 0, R.z0, R.x1, h, R.z1); w.skyCap(R.x0, h, R.z0, R.x1, R.z1); for (const [ax, p, a, b, n, e] of [['x', R.x0, R.z0, R.z1, -1, R.x0 < 0.1], ['x', R.x1, R.z0, R.z1, 1, R.x1 > 75.9], ['z', R.z0, R.x0, R.x1, -1, R.z0 < 0.1], ['z', R.z1, R.x0, R.x1, 1, false]]) if (!e) { front(w, ax, p, a, b, n, 0, h, { kind: kd, c, flat: true, seed: k, shop: true, noAwn: true }); const m = (a + b) / 2; const on = live(p, m, 18, 0.55); if (on) for (const y of [5.5, 10]) K.emit(ax === 'x' ? p + n : m, y, ax === 'x' ? m : p + n, hu, 0.9, 5); K.draw(() => { for (const y of [4.45, h - 0.6]) { const q = ax === 'x' ? [Math.min(p, p + n * 0.24), a, Math.max(p, p + n * 0.24), b] : [a, Math.min(p, p + n * 0.24), b, Math.max(p, p + n * 0.24)]; K.box(on ? 'nnTube' : 'nnPlas', q[0], y, q[1], q[2], y + 0.07, q[3], { c: on ? mul(hu, 1.9) : [0.4, 0.4, 0.42], raw: on, g: 0, st: 20 }); } }); } K.draw(() => K.box('nnConc', R.x0 - 0.2, h - 0.02, R.z0 - 0.2, R.x1 + 0.2, h + 0.5, R.z1 + 0.2, { c: mul(c, 0.8), st: 8 })); return hu; }
  F.SHELL.neon = Object.assign({}, F.SHELL.hall, {
    outdoor: true, wallH: 12, shafts: false, perim: () => ({}),
    ring(w0, rng, RW0, AD) {
      const g = w0.exits.map((e) => e.x); let x = 0; g.forEach((v, i) => { row(w0, 'N', RW0, w0.D, x, v - BAY_W, [18, 27], { capA: i === 0 }); bay(w0, v, 0, 1, 24, 2.5); x = v + BAY_W; }); row(w0, 'N', RW0, w0.D, x, RW0, [18, 27], { capB: true });
      for (const s of ['W', 'E']) { row(w0, s, RW0, w0.D, 0, AD, [18, 28], {}); for (let z = 23; z < 44; z += 3.9) { const k = hsh(z, s === 'W' ? 1 : 2, 690); if (k < 0.75) outSign(w0, s === 'W' ? 0 : RW0, z, s === 'W' ? [1, 0] : [-1, 0], 4.8 + k * 1.6, Math.floor(hsh(z, k * 50, 691) * 16), k < 0.35 ? 5.2 : 3.8, true); } }
    },
    road(w0, rng, RW0, AD, RD) {
      const cx = RW0 / 2, gz0 = AD, gz1 = AD + 3, nz = gz1 + Math.round((RD - gz1) * 0.5), K = kit(w0), HH = [14, 22];
      // the two rows of houses along it, the bay for the stalls on its west side
      const side = (x, n, a, b) => { const m = Math.max(1, Math.round((b - a) / 12)); for (let i = 0; i < m; i++) { const z0 = a + (b - a) * i / m, z1 = a + (b - a) * (i + 1) / m, k = hsh(x, z0, 660), h = HH[0] + Math.round(k * (HH[1] - HH[0])), c = TINT[Math.floor(hsh(z1, x, 661) * TINT.length)]; stop(w0, n > 0 ? 0 : x, 0, z0, n > 0 ? x : RW0, h, z1); w0.skyCap(n > 0 ? 0 : x, h, z0, n > 0 ? x : RW0, z1); front(w0, 'x', x, z0, z1, n, 0, h, { kind: 'ACB'[Math.floor(k * 3)], c, shop: true, seed: Math.floor(k * 50) }); K.draw(() => K.box('nnConc', Math.min(x + n * 0.2, x - n * 6), h, z0, Math.max(x + n * 0.2, x - n * 6), h + 0.5, z1, { c: mul(c, 0.8), st: 8 })); for (let z = z0 + 2; z < z1 - 1; z += 3.7) if (hsh(z, x, 662) < 0.62) outSign(w0, x, z, [n, 0], 4.7 + hsh(x, z, 663) * 1.4, Math.floor(hsh(z, z + x, 664) * 16), hsh(z, x, 665) < 0.4 ? 5.2 : 3.8); } };
      const xw = cx - RHW, xe = cx + RHW; side(xe, -1, gz1, RD); side(xw, 1, gz1, nz - 5); side(xw, 1, nz + 5, RD); const xb = xw - 6; stop(w0, 0, 0, nz - 5, xb, 16, nz + 5); w0.skyCap(0, 16, nz - 5, xb, nz + 5); front(w0, 'x', xb, nz - 5, nz + 5, 1, 0, 16, { kind: 'C', c: TINT[2], shop: true, seed: 3, noAwn: true });
      for (const [z, n] of [[nz - 5, 1], [nz + 5, -1]]) K.draw(() => K.face('nnConc', n > 0 ? [xb, 0, z] : [xw, 0, z], [n > 0 ? 6 : -6, 0, 0], [0, 22, 0], [0, 0, n], [0, 0, 2, 7.3], [0.6, 0.6, 0.66], { g0: 0.3 })); K.emit(xw - 3, 4, nz, [1, 0.86, 0.7], 1.5, 6);
      row(w0, 'S', RW0, RD, 0, cx - BAY_W, [15, 22], { capA: true }); row(w0, 'S', RW0, RD, cx + BAY_W, RW0, [15, 22], { capB: true }); bay(w0, cx, RD, -1, 24, 4.6); stop(w0, cx - 4.6, w0.arrCove ? 8.4 : 6, RD, cx + 4.6, 24, RD + 3).navIgnore = true;
      // the wall across, its door
      const dh = 4.2, HW = 20; for (const [a, b] of [[0, cx - GATE], [cx + GATE, RW0]]) stop(w0, a, 0, gz0, b, HW, gz1); stop(w0, cx - GATE, dh, gz0, cx + GATE, HW, gz1).navIgnore = true; w0.skyCap(0, HW, gz0, RW0, gz1);
      for (const [a, b] of [[0, cx - BAY_W], [cx + BAY_W, RW0]]) { const m = Math.round((b - a) / 11); for (let i = 0; i < m; i++) { const u0 = a + (b - a) * i / m, u1 = a + (b - a) * (i + 1) / m; front(w0, 'z', gz0, u0, u1, -1, 0, HW, { kind: 'BAC'[i % 3], c: TINT[(i * 2 + (a ? 1 : 0)) % 6], flat: true, shop: true, noAwn: true, seed: i }); } }
      K.draw(() => { const cc = [0.5, 0.5, 0.56]; for (const [z, n] of [[gz0, -1], [gz1, 1]]) { const f = (x0, x1, y0, y1) => K.face('nnConc', n > 0 ? [x0, y0, z] : [x1, y0, z], [n > 0 ? x1 - x0 : x0 - x1, 0, 0], [0, y1 - y0, 0], [0, 0, n], [x0 / 3, y0 / 3, x1 / 3, y1 / 3], cc, { g0: 0.3 }); const q = n > 0 ? RHW : BAY_W; f(cx - q, cx - GATE, 0, HW); f(cx + GATE, cx + q, 0, HW); f(cx - GATE, cx + GATE, dh, HW); for (const s of [-1, 1]) K.box('nnTube', cx + s * (GATE + 0.2) - 0.04, 0.2, z + n * 0.02 - 0.03, cx + s * (GATE + 0.2) + 0.04, dh + 0.3, z + n * 0.02 + 0.03, { c: [2.4, 0.5, 0.3], raw: true, g: 0, st: 9 }); K.box('nnTube', cx - GATE - 0.24, dh + 0.26, z + n * 0.02 - 0.03, cx + GATE + 0.24, dh + 0.34, z + n * 0.02 + 0.03, { c: [2.4, 0.5, 0.3], raw: true, g: 0, st: 9 }); }
        K.face('nnConc', [cx - GATE, 0, gz0], [0, 0, 3], [0, dh, 0], [1, 0, 0], [0, 0, 1, 1.4], cc); K.face('nnConc', [cx + GATE, 0, gz0], [0, 0, 3], [0, dh, 0], [-1, 0, 0], [0, 0, 1, 1.4], cc); K.face('nnConc', [cx - GATE, dh, gz0], [2 * GATE, 0, 0], [0, 0, 3], [0, -1, 0], [0, 0, 2.1, 1], cc); K.box('nnConc', 0, HW, gz0 - 0.2, RW0, HW + 0.5, gz1 + 0.2, { c: cc, st: 8 }); });
      for (const z of [gz0 - 1.5, gz1 + 1.5]) K.emit(cx, 3.6, z, [1, 0.42, 0.3], 1.3, 5);
      const col = w0.addCollider(cx - GATE, 0, gz0 + 1.2, cx + GATE, dh, gz1 - 0.6, { surf: 'metal' }); col.vis = true; col.noFire = true;
      const door = { x: cx, gate: GATE, dh, z: (gz0 + gz1) / 2 + 0.3, col, k: 0, mesh: null, state: 'closed' }; col.follow = () => door.mesh; w0.slideDoor = door; w0.bossGate = { x: cx, z0: gz0, z1: gz1, w: GATE * 2, pc: null, slide: door };
      w0.deferred.push((grp) => { const g = new THREE.Group(), B = new G.Batch(), L = K.light(cx, 2, gz1 + 1), st = tin([0.62, 0.64, 0.70], L), bx = (mk, ...q) => { const c = q.pop(); T0.bxm(B, I4, mk, ...q, { uv: 2, tint: c, g: 0 }); }; bx('nnSteel', -GATE, 0, -0.45, GATE, dh, 0.45, st); for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) { const x = -GATE + 0.3 + i * (2 * GATE - 0.3) / 6; bx('nnSteel', x, 0.3, s > 0 ? 0.45 : -0.52, x + 0.76, dh - 0.3, s > 0 ? 0.52 : -0.45, mul(st, 0.86)); } bx('nnPlas', -GATE, 1.9, s > 0 ? 0.52 : -0.535, GATE, 2.15, s > 0 ? 0.535 : -0.52, tin([0.85, 0.16, 0.12], L)); } for (const m of B.build(w0.mats, g, true, null)) m.receiveShadow = true; g.position.set(cx, 0, door.z); grp.add(g); door.mesh = g; });
      // what stands along the street: machines and boards by the walls, a car, the middle always open
      const near = (z) => Math.abs(z - nz) < 7; let i = 0; for (let z = RD - 13; z > gz1 + 7; z -= 5.4, i++) { if (near(z)) continue; const s = i % 2 ? 1 : -1, x = cx + s * (RHW - 0.55), k = hsh(z, i, 670), q = s > 0 ? 3 : 1; if (k < 0.32) THINGS.vend(w0, x, z, q, k * 3); else if (k < 0.52) THINGS.board(w0, cx + s * (RHW - 0.4), z, q, hsh(i, z, 671)); else if (k < 0.7) THINGS.car(w0, cx + s * (RHW - 1.25), z, 1 + (i % 2) * 2, hsh(i, z, 672)); else if (k < 0.85) THINGS.bikes(w0, cx + s * (RHW - 0.95), z, q, k); }
      const bx = xb + 0.95; return { nz, side: -1, stands: [-3.2, -1.2, 0.8].map((dz) => [bx, nz + dz]), heal: [bx, nz + 3.6] };
    },
    dress(w0, rng, RW0, AD) { const K = kit(w0); beyond(w0, RW0, w0.D); K.flush(); lamps(w0, 40, 7); const cx = RW0 / 2; for (const [x, z] of [[cx - 12, 22], [cx + 12, 22], [cx - 12, 50], [cx + 12, 50], [cx, 36]]) w0.addLight(x, 7, z, { flame: 0, emit: false, steady: true, intensity: 16, range: 24, color: '#dfe4ff', prio: 1.1 }); },
    text: { sub: '— 裏通りの奥へ —', icon: '🌃', obj: '裏通りの奥へ進め' },
  });
  H.ARENA.neon = function (w0, rng, RW0, AD, cx) {
    const K = kit(w0), cz = AD / 2 - 2; w0.neonWalls = [];
    INTO.forEach((r, i) => { const h = [20, 18, 18, 20, 17, 17][i]; bare(w0, r, h, 'BCAB'[i % 4]); if (r.x0 < 0.1) w0.neonWalls.push({ ax: 'x', at: r.x1, a: r.z0, b: r.z1, n: 1, h }); else if (r.x1 > 75.9) w0.neonWalls.push({ ax: 'x', at: r.x0, a: r.z0, b: r.z1, n: -1, h }); else w0.neonWalls.push({ ax: 'z', at: r.z1, a: r.x0, b: r.x1, n: 1, h }); });
    // eight pillars, 1.8 m, in a ring wide of the middle: cover from what sweeps the square; each carries a ring of light
    for (const [dx, dz] of [[-13, -9], [13, -9], [-13, 9], [13, 9], [-6.5, -15], [6.5, -15], [-6.5, 16], [6.5, 16]]) { const x = cx + dx, z = cz + dz, s = 0.9; both(w0, 'nnConc', x - s, 0, z - s, x + s, 9, z + s, { c: [0.7, 0.71, 0.78], uv: 3 }); w0.bossPillars.push(V(x, 0, z)); const hu = HUE[(Math.abs(dx) > 10 ? 4 : 7)][0]; const on = live(dx, dz, 19, 0.6); if (on) for (const n of FOUR) K.emit(x + n[0] * 2, 3.2, z + n[1] * 2, hu, 1.0, 6.5); K.draw(() => { for (const y of [3.4, 8.4]) for (const [a, b, c, d] of [[-s - 0.04, -s - 0.04, s + 0.04, -s], [-s - 0.04, s, s + 0.04, s + 0.04], [-s - 0.04, -s, -s, s], [s, -s, s + 0.04, s]]) K.box(on ? 'nnTube' : 'nnPlas', x + a, y, z + b, x + c, y + 0.09, z + d, { c: on ? mul(hu, 1.9) : [0.4, 0.4, 0.42], raw: on, g: 0 }); }); }
    for (const p of w0.bossPillars) w0.skyCap(p.x - 0.96, 9, p.z - 0.96, p.x + 0.96, p.z + 0.96);
    // low cover: tubs, road walls, a car or two
    for (const [nm, dx, dz, q] of [['planter', -20, 0, 1], ['planter', 20, 0, 1], ['wall', -10, 0, 1], ['wall', 10, 0, 1], ['car', -21, 22, 0], ['van', 21, -16, 1], ['planter', 0, 23, 0], ['wall', -17, -15, 0], ['wall', 17, 17, 0]]) THINGS[nm](w0, cx + dx, cz + dz, q, hsh(dx, dz, 680));
  };
  // (LG.boss in this field: the shared floor, walls, gates and dressing put aside for the time it is built)
  function bossHall(f0, self, args) {
    const fl = H.floors, pe = H.perimeter, ad = H.arenaDressing, st = LG.bossStyle;
    H.floors = (w0, W0) => { mats(w0); w0._dressed = true; w0._fmask.fill(1); const D = w0.D, cx = W0 / 2; ground(w0, W0, D, { pave: [[0, 0, W0, 5], [0, 5, 14, 76], [W0 - 14, 5, W0, 76], [14, 70, W0 - 14, 76], [cx - RHW, 79, cx - RHW + 1.6, D], [cx + RHW - 1.6, 79, cx + RHW, D], [cx - RHW - 6, 79 + Math.round((D - 79) / 2) - 5, cx - RHW, 79 + Math.round((D - 79) / 2) + 5]], lines: [] }); };
    const own1 = function (w0, rng, W0, D0, o) { H.perimeter = pe; try { gates(w0, rng, W0, D0, 24, { gates: o.gates, noExits: o.noExits }); for (const e of w0.exits) w0.skyCap(e.x - 4.6, 8.9, 0, e.x + 4.6, 1.5); } finally { H.perimeter = own1; } };
    H.perimeter = own1; H.arenaDressing = noop; LG.bossStyle = function () { return Object.assign({}, st.apply(this, arguments), { arena: 'neon' }); };
    try { return f0.apply(self, args); } finally { H.floors = fl; H.perimeter = pe; H.arenaDressing = ad; LG.bossStyle = st; }
  }

  // ---------------------------------------------------------------- into the shared code (put in once, when the first place of this field is made:
  // what is wrapped is loaded after this file)
  let hooked = false;
  // the anomaly that takes the light (depth.js, 暗黒): the current is cut, signs and windows go out; the crossing's lamps and the train keep theirs
  function out(on) {
    const M = G.Tex.materials('neon'), w = G.world; if (!M.nnConc) return; on = on && !!w && w.biome === 'neon';
    for (const k of LIT) for (const m of [M[k], M.vc[k]]) { if (m.nnE === undefined) m.nnE = m.emissiveIntensity; m.emissiveIntensity = on ? m.nnE * 0.05 : m.nnE; }
    for (const k of ['nnSign', 'nnSign2', 'nnScreen', 'nnTube']) for (const m of [M[k], M.vc[k]]) m.color.setScalar(on ? 0.1 : 1); for (const m of [M.nnHalo, M.vc.nnHalo]) m.color.setScalar(on ? 0.05 : 1); M.nnDark = !!on;
    if (w && w.biome === 'neon') for (const l of w.lightSources) if (l.nn) { if (on) { if (l.nnI === undefined) l.nnI = l.intensity; l.intensity = l.nnI * 0.12; } else if (l.nnI !== undefined) l.intensity = l.nnI; }
  }
  function hooks() {
    if (hooked) return; hooked = true; hookBreak();
    const GM = G.game; if (GM && GM.setDarkness) { const d0 = GM.setDarkness; GM.setDarkness = function (on) { const r = d0.apply(this, arguments); out(!!on); return r; }; }
    const EN = G.Engineer; if (EN && EN.spot) { const s0 = EN.spot; EN.spot = function () { const o = s0.apply(this, arguments), w = G.world, m = w && w.neonTrain; if (o && m && o.at && o.at.y > RW.YT - 0.3 && o.at.y < RW.Y + 1.5 && Math.abs(o.at.z - m.zr) < RW.TR + 0.35) o.ok = false; return o; }; }
    const A = G.Arrival; if (A && A.build) { const b0 = A.build; A.build = function (w0, ...r) { if (!w0 || w0.biome !== 'neon') return b0.call(this, w0, ...r); const v = within(() => b0.call(this, w0, ...r)); if (w0._nn) w0._nn.flush(); return v; }; }
  }
  for (const k of ['shop', 'room', 'boss']) { const f0 = LG[k]; if (!f0) continue; LG[k] = function (area, ...r) { if (!(G.Tex && G.Tex.biomeFor && G.Tex.biomeFor(area) === 'neon') || r[1] === 'casino' || [].concat(r[1])[0] === 'sovereign') return f0.call(this, area, ...r);   // (the casino is a hall of its own, and so is the last king's: fieldgen.js finalArena)
    hooks(); return within(() => { const w0 = k === 'boss' ? bossHall(f0, this, [area, ...r]) : f0.call(this, area, ...r); if (w0 && w0._nn) w0._nn.flush(); return w0; }); }; }
  { const base = LG.shellFor; LG.shellFor = (w0) => (w0 && w0.biome === 'neon' ? roomShell : base ? base(w0) : null); }
  // for what is built in this field elsewhere (the duel's cover, js/coop/cover.js), the same way and in the same light
  NN.T = { kit, at, both, stop, THINGS, mats, thing, within, HUE, SIZE, cellT, cellW, cellQ };
})();
