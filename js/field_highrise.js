'use strict';
// 建設中の高層ビル (highrise, the middle tier), on a framework of its own: the top of a tower still being built, over the clouds. Floors of
// fresh concrete (each a rectangle at a height of its own) on a frame of red steel, wells between them that go down to the cloud, bridges
// of slab and of scaffold boards over those; stairs to what lies higher. The field's one device: bundles of steel that cranes carry to and
// fro across the wells, and hoists that go up and down, all on ways that never change (the clock of F.tickMovers, the same on every screen:
// coop/sync.js 'mv'). Every one of them moves over the open well only, so nobody is ever under one or between one and a floor; they are short
// cuts and high places, no place needs them. Who falls comes back to the last firm ground (w.killY, player.js fellInPit).
(function () {
  const LG = G.LevelGen, H = LG._, F = G.FieldGen, FB = F._, U = G.U;
  const HR = (G.Highrise = {});
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const T0 = G.Backroom.T, MM = T0.MM, quad = T0.quad;
  const noop = () => {}, PI = Math.PI, TAU = PI * 2;
  // a number from 0 to 1 by place (the field's dice are not thrown for looks)
  const hsh = (x, z, k) => { let h = Math.imul(Math.round(x * 97) | 0, 374761393) ^ Math.imul(Math.round(z * 89) | 0, 668265263) ^ Math.imul((k | 0) + 1, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k], tin = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]], lerp = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => (v < a ? a : v > b ? b : v), ss = (a, b, v) => { const t = cl((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const wav = (x, y, k) => Math.sin(x * 1.31 + 2.1 * Math.sin(y * 0.73 + k)) * 0.5 + Math.sin(y * 1.17 + x * 0.57 + k * 1.7) * 0.5;

  // ================================================================ the look of the place
  // (the sun going down in the west over a sea of cloud: rose and amber on pale concrete, violet in the shade, white work lamps)
  G.Tex.BIOMES.highrise = { name: '建設中の高層ビル', stone: '#8c8a86', stone2: '#77757a', floor: '#96928c', trim: '#a8a29a', rock: '#6c6a6e', wood: '#a87c48', fog: '#9c7c90', fogD: 0.0052, hemiS: '#a89ad8', hemiG: '#8a7478', amb: 0.56, moon: '#ffa878', moonI: 1.85, torch: '#ffd9a0', cloth: '#3a78a8', accent: 'rocks', outdoor: 'highrise', sky: ['#33407e', '#a8748e', '#ffab68'], sunDir: [-0.84, 0.36, -0.22], sunCol: [1.0, 0.62, 0.36], stars: false, mtnCol: 0x8a7a98, leaf: 0x5c6c5c };
  { const S = G.Sky, dot = { kind: 'dot', roof: true, col: 0xf4dcc4, a: 0.5, sway: 0.7, size: 0.035, max: 7, tone: 0.25 }, rain = { kind: 'rain', n: 1300, col: 0xb0bcd0, a: 0.32, vel: [4.5, -22, 1.2], len: 0.85, splash: 150 };
    const few = Object.assign({}, dot, { n: 240, vel: [2.2, -0.25, 0.6] }), dust = Object.assign({}, dot, { n: 900, vel: [5.5, -0.3, 1.5], col: 0xd8c0a4 });
    if (S && S.V) S.V.highrise = [
      { id: 'dusk', name: '夕焼け', w: 4, p: [few], cl: [0.34, 0.2, 0.45, 0, 1.2, 1, 1] },
      { id: 'wind', name: '砂ぼこり', w: 2.5, fogD: 1.4, fog: '#b89884', k: 0.5, moonI: 0.85, p: [dust], cl: [0.45, 0.25, 0.3, 0, 1.8, 1, 0.5] },
      { id: 'rain', name: '通り雨', w: 2, fogD: 1.5, fog: '#7c7f94', k: 0.6, amb: 1.04, moonI: 0.5, sky: ['#3c4560', '#6e7288', '#a08c8c'], sunK: 0.3, p: [rain], el: 'water', cl: [0.86, 0.6, 0, 0.35, 1.8, 0.75, 0] },
      { id: 'blue', name: '宵の口', w: 1.5, moon: '#b8b4ff', fog: '#6a6c9c', k: 0.55, moonI: 0.62, amb: 1.08, hemiS: '#8c94e0', sky: ['#1a2358', '#4e5290', '#d08484'], sunCol: [1.0, 0.5, 0.42], sunK: 0.5, p: [few], cl: [0.3, 0.2, 0.4, 0, 0.9, 1, 0.6] },
    ]; }

  // ---------------------------------------------------------------- surfaces (baked on the GPU by gfx.js, X.tex)
  const HD = '\nvoid mat(vec2 uv, out float h, out vec3 col, out float rough, out float metal){\n  ';
  const SURF = {
    // a slab just struck off: broom marks, the joints cut in it 2.5 m apart, water stains, hair cracks, mud off boots (5 m a tile)
    hrSlab: [1024, 1.0, HD + `vec2 w = vec2(fbm(uv, 4., 1.) - .5, fbm(uv, 4., 2.) - .5); float n1 = fbm(uv + w * .05, 3., 3.), n2 = fbm(uv, 24., 4.), n3 = vnoise(uv * 460., 460., 5.), br = fbmA(uv + w * .012, vec2(3., 210.), 6.), ag = smoothstep(.16, .08, voro(uv, 70., 7.).x);
  vec2 g = abs(fract(uv * 2. + .5) - .5) * 2.5; float jt = smoothstep(.022, .010, min(g.x, g.y)), ck = smoothstep(.990, .999, 1. - abs(fbm(uv + w * .18, 2., 8.) * 2. - 1.)) * smoothstep(.56, .66, fbm(uv, 3., 9.));
  float q1 = fbm(uv + w * .1, 3., 10.) + (n2 - .5) * .10, wet = smoothstep(.54, .80, q1), ring = smoothstep(.06, .0, abs(q1 - .55)), mud = smoothstep(.58, .78, fbm(uv + w * .2, 5., 11.)) * (.4 + .6 * n2);
  vec3 c = mix(vec3(.47, .465, .455), vec3(.66, .65, .63), clamp(n1 * .7 + (n2 - .5) * .7 + .1, 0., 1.)) * (.90 + br * .16 + (n3 - .5) * .10); c = mix(c, c * .80, ag * .5); c *= 1. - wet * .26; c = mix(c, vec3(.76, .74, .71), ring * .30); c = mix(c, vec3(.37, .31, .24), mud * .52); c = mix(c, vec3(.33, .33, .28), smoothstep(.52, .78, fbm(uv + w * .15, 4., 13.)) * .42); c *= 1. - jt * .62; c *= 1. - ck * .34;
  float pt = smoothstep(.014, .009, abs(uv.y - .31 + w.x * .004)) * smoothstep(.35, .55, fbm(uv, 30., 12.)) * step(.12, uv.x) * step(uv.x, .84); c = mix(c, vec3(.60, .24, .17), pt * .16);
  h = .5 + (br - .5) * .22 + (n2 - .5) * .16 - jt * .5 - ck * .2 - ag * .05; col = S(c); rough = .90 - wet * .42; metal = 0.;
}`],
    // concrete as the forms left it: panels 1.8 by 0.9 m, the fins between them, the four holes of the ties, air bubbles, rain down it (3.6 m)
    hrForm: [1024, 1.2, HD + `vec2 p = uv * vec2(2., 4.), k = mod(floor(p), vec2(2., 4.)), f = fract(p); float e = hash12(k + 3.), n1 = fbm(uv, 4., 1.), n2 = fbm(uv, 28., 2.), n3 = vnoise(uv * 400., 400., 3.), run = fbmA(uv, vec2(46., 3.), 4.), r2 = fbmA(uv, vec2(120., 4.), 5.);
  vec2 q = min(f, 1. - f) * vec2(1.8, .9); float d = min(q.x, q.y), fin = smoothstep(.018, .006, d), lip = smoothstep(.05, .0, d); vec2 t = abs(f - .5) * vec2(1.8, .9) - vec2(.60, .23); float td = length(t), tie = smoothstep(.036, .026, td), tr = smoothstep(.07, .035, td) - tie; float bub = smoothstep(.13, .07, voro(uv, 90., 6.).x) * smoothstep(.45, .7, fbm(uv, 7., 7.));
  float grain = fbmA(uv + vec2(e * .3, 0.), vec2(5., 90.), 8.), st = smoothstep(.52, .78, run) * (.5 + .5 * r2);
  vec3 c = mix(vec3(.50, .495, .49), vec3(.68, .67, .655), clamp(e * .42 + n1 * .5 + (n2 - .5) * .4, 0., 1.)) * (.93 + grain * .12 + (n3 - .5) * .07); c *= 1. - st * .50; c = mix(c, vec3(.44, .29, .18), smoothstep(.64, .86, run) * .55 * smoothstep(.36, .56, n1)); c = mix(c, vec3(.31, .32, .27), smoothstep(.50, .78, fbm(uv, 5., 12.) + (n2 - .5) * .3) * .40); c = mix(c, vec3(.78, .77, .75), fin * .45); c *= 1. - tie * .72; c *= 1. - tr * .18; c *= 1. - bub * .5; c *= 1. - lip * .10;
  h = .5 + fin * .24 + (e - .5) * .08 - tie * .5 - bub * .3 + (grain - .5) * .08 + (n2 - .5) * .08; col = S(c); rough = .88 - st * .2; metal = 0.;
}`],
    // steel in its red primer: brushed on, runs of it, rubbed to rust at the edges, dust on it (2 m)
    hrSteel: [1024, 0.8, HD + `float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 22., 2.), n3 = vnoise(uv * 380., 380., 3.), a = fbmA(uv, vec2(3., 60.), 4.), s = smoothstep(.48, .66, fbm(uv, 9., 5.) + (n2 - .5) * .35), b = smoothstep(.58, .72, fbm(uv, 16., 6.)), scr = smoothstep(.975, .995, 1. - abs(fbmA(uv, vec2(2., 24.), 7.) * 2. - 1.)) * step(.55, n1);
  vec3 c = mix(vec3(.50, .21, .14), vec3(.69, .34, .225), clamp(n1 * .6 + a * .4 + (n2 - .5) * .4, 0., 1.)) * (.92 + (n3 - .5) * .16); c = mix(c, vec3(.36, .20, .13), s * .66); c = mix(c, vec3(.25, .145, .10), b * .6); c = mix(c, vec3(.62, .58, .55), scr * .55); c = mix(c, vec3(.60, .53, .48), smoothstep(.5, .8, fbm(uv, 5., 8.)) * .22);
  h = .5 + (a - .5) * .16 - s * .12 + b * .10 + (n2 - .5) * .1 - scr * .2; col = S(c); rough = .70 + s * .2; metal = .12;
}`],
    // paint on sheet steel, white (its colour is given to it): rubbed at places, rust running from scratches, grime (2 m)
    hrPaint: [1024, 0.7, HD + `float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 26., 2.), n3 = vnoise(uv * 360., 360., 3.), run = fbmA(uv, vec2(38., 3.), 4.), ch = smoothstep(.71, .80, fbm(uv, 13., 5.) + (n2 - .5) * .2), scr = smoothstep(.98, .996, 1. - abs(fbmA(uv + .3, vec2(3., 20.), 6.) * 2. - 1.)) * smoothstep(.5, .6, n1);
  vec3 c = vec3(.86) * (.84 + n1 * .2 + (n3 - .5) * .05); c = mix(c, vec3(.44, .34, .26), smoothstep(.54, .80, run) * .60 * smoothstep(.3, .6, n1)); c = mix(c, vec3(.36, .22, .14), ch * .8); c = mix(c, vec3(.56), scr * .7); c *= 1. - smoothstep(.55, .8, fbm(uv, 6., 7.)) * .22;
  h = .6 - ch * .22 - scr * .2 + (n2 - .5) * .06; col = S(c); rough = .52 + n2 * .16 + ch * .3; metal = .05;
}`],
    // zinc: its spangle, white bloom, the scaffolds' pipes and plates (1.6 m)
    hrGalv: [512, 0.5, HD + `vec3 v = voro(uv, 34., 1.); float n1 = fbm(uv, 4., 2.), n2 = fbm(uv, 24., 3.), n3 = vnoise(uv * 300., 300., 4.); vec3 c = mix(vec3(.45, .46, .48), vec3(.68, .69, .71), v.z * .55 + n1 * .45) * (.94 + (n3 - .5) * .1); c = mix(c, vec3(.78, .78, .77), smoothstep(.56, .76, n2) * .35); c = mix(c, vec3(.38, .25, .17), smoothstep(.54, .74, fbm(uv, 8., 5.)) * .7);
  h = .5 + (v.z - .5) * .08 + (n2 - .5) * .12; col = S(c); rough = .46 + n2 * .2; metal = .55;
}`],
    // a scaffold board: zinc sheet pressed with rows of holes that grip, its turned edges (1 m: two boards, along u)
    hrPlank: [1024, 1.6, HD + `float n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 22., 2.), n3 = vnoise(uv * 380., 380., 3.); vec2 b = vec2(uv.x, fract(uv.y * 2.)); float ed = min(b.y, 1. - b.y) * .5, gp = smoothstep(.014, .004, ed), rim = smoothstep(.05, .035, ed) - smoothstep(.02, .012, ed); vec2 g = vec2(b.x * 16., b.y * 6.); g.x += step(.5, fract(g.y * .5)) * .5; vec2 q = (fract(g) - .5) * vec2(.0625, .0833); float d = length(q), in1 = step(.10, b.y) * step(b.y, .90), ho = smoothstep(.0155, .0135, d) * in1, li = (smoothstep(.026, .0165, d) - ho) * in1;
  vec3 c = mix(vec3(.46, .465, .47), vec3(.68, .685, .69), n1 * .6 + n2 * .4) * (.94 + (n3 - .5) * .1); c = mix(c, vec3(.37, .26, .18), smoothstep(.44, .70, fbm(uv, 5., 5.)) * .66); c = mix(c, c * 1.22, li * .6); c = mix(c, vec3(.05), ho * .92); c *= 1. - gp * .85; h = .45 + li * .35 - ho * .4 - gp * .4 + rim * .2; col = S(c); rough = .5 + n2 * .2; metal = .45 * (1. - ho);
}`],
    // ribbed sheet: decks under the slabs, the white hoarding round the site (1.2 m: four ribs along u)
    hrRib: [512, 2.2, HD + `float x = fract(uv.x * 4.), t = smoothstep(.10, .22, x) - smoothstep(.56, .68, x), sh = smoothstep(.06, .14, x) * smoothstep(.24, .16, x) + smoothstep(.52, .60, x) * smoothstep(.72, .64, x), n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 20., 2.), run = fbmA(uv, vec2(30., 2.), 3.); vec3 c = vec3(.80, .805, .81) * (.84 + n1 * .18 + (n2 - .5) * .12); c *= .80 + t * .22; c *= 1. - sh * .16; c = mix(c, vec3(.41, .29, .20), smoothstep(.52, .80, run) * .62); c *= 1. - smoothstep(.5, .8, fbm(uv, 4., 5.)) * .26; h = .2 + t * .6; col = S(c); rough = .5 + n2 * .18; metal = .22;
}`],
    // plywood for forms: orange-yellow, its grain, the black of its edge, splashed with cement (1.8 m by 1.8: two boards high)
    hrPly: [1024, 0.8, HD + `vec2 f = vec2(uv.x, fract(uv.y * 2.)); float k = floor(uv.y * 2.), w = (fbm(uv, 3., 1.) - .5) * .09, a = fbmA(uv + vec2(k * .37, w), vec2(2., 34.), 2.), b = fbmA(uv + vec2(k * .21, w), vec2(3., 120.), 3.), n1 = fbm(uv, 4., 4.), n3 = vnoise(uv * 340., 340., 5.), d = min(min(f.x, 1. - f.x) * 1.8, min(f.y, 1. - f.y) * .9), ed = smoothstep(.016, .006, d), sp = smoothstep(.60, .72, fbm(uv, 11., 6.)) * smoothstep(.40, .62, n1), lam = smoothstep(.45, .55, fract(a * 5.));
  vec3 c = mix(vec3(.64, .41, .18), vec3(.84, .61, .32), a * .5 + b * .3 + lam * .16 + k * .06) * (.90 + n1 * .16 + (n3 - .5) * .08); c = mix(c, vec3(.60, .585, .56), sp * .62); c = mix(c, vec3(.36, .22, .10), smoothstep(.12, .07, voro(uv, 6., 7.).x) * .6); c = mix(c, vec3(.92, .94, .96) * dot(c, vec3(.36)), .58); c *= 1. - smoothstep(.48, .78, fbm(uv, 5., 8.)) * .34; c *= 1. - ed * .7; h = .5 + (b - .5) * .18 + sp * .14 - ed * .4; col = S(c); rough = .74 + sp * .16; metal = 0.;
}`],
    // the sheets of a scaffold: woven mesh, a hem, creases (1 m)
    hrSheet: [512, 0.7, HD + `float a = .5 + .5 * sin(uv.x * 6.2832 * 60.), b = .5 + .5 * sin(uv.y * 6.2832 * 60.), n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 18., 2.), cr = 1. - abs(fbmA(uv, vec2(5., 2.), 3.) * 2. - 1.); vec3 c = vec3(.86) * (.80 + n1 * .2 + (n2 - .5) * .16) * (.80 + .22 * max(a, b)); c = mix(c, vec3(.50, .44, .37), smoothstep(.36, .80, fbm(uv, 5., 4.)) * .52); h = .4 + max(a, b) * .14 + smoothstep(.7, 1., cr) * .4; col = S(c); rough = .9; metal = 0.;
}`],
    // the finished storeys below: panes four metres high between bright ribs, the evening in them, a room lit here and there (8 m)
    hrGlass: [512, 0.5, HD + `vec2 p = uv * vec2(6., 2.), k = mod(floor(p), vec2(6., 2.)), f = fract(p); float e = hash12(k + 1.), e2 = hash12(k + 9.), n1 = fbm(uv, 4., 1.); vec2 q = min(f, 1. - f) * vec2(1.33, 4.); float mu = smoothstep(.07, .05, q.x), sl = smoothstep(.30, .26, min(f.y, 1. - f.y) * 4.); vec3 c = mix(vec3(.16, .20, .33), vec3(.56, .40, .42), clamp(f.y * .5 + e * .3 + n1 * .3, 0., 1.)) * (.75 + e2 * .4); c *= .80; c = mix(c, vec3(.05, .06, .08), step(.82, e2) * .7 * step(.1, f.y) * step(f.y, .75)); c = mix(c, vec3(.30, .30, .34), sl); c = mix(c, vec3(.62, .62, .65), mu); h = .4 + mu * .3 + sl * .2; col = S(c); rough = mix(.22, .6, max(mu, sl)); metal = .3;
}`],
    // a rubber mat laid down to walk on: green, studs (1 m)
    hrMat: [512, 1.0, HD + `vec2 q = fract(uv * 14.) - .5; float d = length(q), s = smoothstep(.34, .26, d), n1 = fbm(uv, 3., 1.), n2 = fbm(uv, 24., 2.), ed = smoothstep(.02, .01, min(uv.x, 1. - uv.x)); vec3 c = mix(vec3(.07, .33, .22), vec3(.13, .47, .32), n1 * .6 + s * .3) * (.86 + n2 * .24); c = mix(c, vec3(.40, .37, .32), smoothstep(.38, .68, fbm(uv, 4., 3.)) * .62); c *= 1. - ed * .4; h = .3 + s * .4; col = S(c); rough = .78; metal = 0.;
}`],
  };
  const regSurf = () => { const X = G.GFX; if (X && X.EXSRC) for (const k in SURF) if (!X.EXSRC[k]) X.EXSRC[k] = SURF[k]; };
  regSurf();

  const GC = {}, gk = (k, f) => GC[k] || (GC[k] = f());
  const canvasTex = (wd, ht, draw) => { const c = document.createElement('canvas'); c.width = wd; c.height = ht; const g = c.getContext('2d'); draw(g, wd, ht); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const haloTex = () => canvasTex(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.3, 'rgba(255,255,255,.42)'); q.addColorStop(0.65, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
  // boards with a sign or a word on them (oddscript.js): the cell i of eight across
  const SIGNS = ['down', 'up', 'left', 'right', 'ring', 'stop', 'gate', 'word'];
  const signTex = () => canvasTex(1024, 128, (g) => { SIGNS.forEach((k, i) => { const x = i * 128; g.fillStyle = i < 4 ? '#f4fff6' : i === 5 ? '#f2b41c' : '#f2f2ee'; g.fillRect(x, 0, 128, 128); g.fillStyle = i < 4 ? '#0f8a4c' : i === 5 ? '#17181a' : '#2a4a8a'; if (i < 4) g.fillRect(x + 7, 7, 114, 114); const O = G.Odd, c = i < 4 ? '#f4fff6' : i === 5 ? '#17181a' : '#2a4a8a'; if (!O) return; const T = { word: ['SITE', 'OFFICE'], gate: ['GATE', '7'] }[k]; if (T) { O.text(g, T[0], x + 64, 40, k === 'gate' ? 30 : 32, { max: 104, col: c }); O.text(g, T[1], x + 64, 88, k === 'gate' ? 44 : 26, { max: 104, col: c }); } else O.mark(g, k, x + 64, 64, 80, c); }); });

  // the sheets in the wind, by the time of the game: a sheet is held at its edges, its middle fills and falls
  const WT = { value: 0 };
  function billow(m) {
    m.onBeforeCompile = (q) => { q.uniforms.uWT = WT;
      q.vertexShader = 'uniform float uWT;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  { vec2 k = fract(uv * .9999); float a = sin(k.x * 3.14159) * sin(k.y * 3.14159), ph = dot(floor(position.xz * .3), vec2(1.7, 2.9)) + position.y * .4; transformed += normal * a * (.05 + .075 * sin(uWT * 1.9 + ph) + .03 * sin(uWT * 5.3 + ph * 2. + k.y * 4.)); }'); };
    m.customProgramCacheKey = () => 'hrBillow'; return m;
  }

  const MK = ['hrSlab', 'hrForm', 'hrSteel', 'hrPaint', 'hrGalv', 'hrPlank', 'hrRib', 'hrPly', 'hrSheet', 'hrGlass', 'hrMat', 'hrRebar', 'hrGlow', 'hrHalo', 'hrSign', 'hrBlack'];
  function mats(w) {
    const M = G.Tex.materials('highrise');
    if (!M.hrSlab) {
      regSurf();
      const X = G.GFX, t = G.Tex.tex || {};
      const tx = (n, fb) => { let r = null; try { r = X && X.tex ? X.tex(n) : null; } catch (e) { r = null; } return r || fb || {}; };
      const mat = (n, ns, extra) => { const q = tx(n, t.smooth), m = new THREE.MeshStandardMaterial(Object.assign({ map: q.map || null, normalMap: q.normalMap || null, color: new THREE.Color(0xffffff), roughness: 1, metalness: q.orm ? 1 : 0 }, q.orm ? { roughnessMap: q.orm, aoMap: q.orm, metalnessMap: q.orm } : null, extra || {})); m.normalScale.set(ns, ns); return m; };
      const bare = (o) => new THREE.MeshBasicMaterial(Object.assign({ color: 0xffffff }, o)), BS = { side: THREE.DoubleSide };
      const L = {
        hrSlab: mat('hrSlab', 0.75), hrForm: mat('hrForm', 1.2), hrSteel: mat('hrSteel', 0.9), hrPaint: mat('hrPaint', 0.7), hrGalv: mat('hrGalv', 0.6, { envMapIntensity: 0.8 }), hrPlank: mat('hrPlank', 1.2, { envMapIntensity: 0.7 }), hrRib: mat('hrRib', 1.1), hrPly: mat('hrPly', 0.8), hrSheet: mat('hrSheet', 0.6, BS), hrGlass: mat('hrGlass', 0.4, { envMapIntensity: 1.3 }), hrMat: mat('hrMat', 1.0),
        hrRebar: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.2 }), hrGlow: bare({}), hrHalo: bare({ map: gk('haloT', haloTex), blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide }), hrSign: bare({ map: gk('signT', signTex) }), hrBlack: new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.6, metalness: 0.1 }),
      };
      for (const k of MK) { const m = L[k]; m.name = k; if (m.isMeshStandardMaterial && m.envMapIntensity === 1) m.envMapIntensity = 0.45; M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; if (k === 'hrSheet') { billow(m); billow(c); } }
      // the stone, the metal and the timber of what every field shares in this field's own
      const as = (k, from, color) => { const m = L[from].clone(); if (color) m.color.set(color); M[k] = m; const c = m.clone(); c.vertexColors = true; M.vc[k] = c; };
      as('wall', 'hrForm'); as('block', 'hrForm', '#e8e4e0'); as('trim', 'hrForm', '#e6dccf'); as('rock', 'hrForm', '#b8b4b4'); as('floor', 'hrSlab'); as('cobble', 'hrSlab'); as('wood', 'hrPly'); as('woodDark', 'hrPly', '#a8988a');
    }
    if (w && w.mats && w.mats.vc && w.mats.vc !== M.vc) for (const k of MK) if (!w.mats.vc[k]) w.mats.vc[k] = M.vc[k];
    return M;
  }

  // ================================================================ drawing kit
  // What is built is set down first, its boxes at once and its look put off (K.q); what gives light says so (K.emit). Then K.flush draws it
  // all, every corner in the light that falls there: the sun and the sky are the scene's own; here the warmth of lamps, the shade under what stands over a place
  const I4 = new THREE.Matrix4();
  // what the years have left on a surface at a place: [how much of it there is at least, at most, the colour it takes on]
  const YEARS = { hrSlab: [0.0, 0.85, [0.62, 0.61, 0.57]], hrForm: [0.0, 0.85, [0.62, 0.61, 0.56]], hrSteel: [0.1, 0.9, [0.70, 0.66, 0.66]], hrPaint: [0.15, 0.9, [0.60, 0.46, 0.36]], hrGalv: [0.1, 0.9, [0.62, 0.49, 0.40]], hrPlank: [0.1, 0.9, [0.62, 0.50, 0.42]], hrRib: [0.1, 0.9, [0.66, 0.58, 0.50]], hrPly: [0.1, 0.8, [0.62, 0.62, 0.62]], hrMat: [0.1, 0.9, [0.62, 0.66, 0.60]] };
  const worn = (mk, x, y, z) => { const a = YEARS[mk]; if (!a) return null; const n = 0.5 + 0.35 * wav(x * 0.5 + y * 0.21, z * 0.5 - y * 0.17, 7) + 0.25 * wav(x * 1.9 - y * 0.8, z * 1.9 + y * 0.6, 11), t = a[0] + (a[1] - a[0]) * ss(0.28, 0.86, n), c = a[2]; return [1 - t * (1 - c[0]), 1 - t * (1 - c[1]), 1 - t * (1 - c[2])]; };
  const TUNE = { lo: [0.86, 0.87, 0.93], hi: [1.0, 0.97, 0.94], y0: -3, y1: 9 };
  function kit(w) {
    if (w._hr) return w._hr;
    const em = [], q = [], C = 9, cells = new Map(), key = (i, j) => (i + 500) * 4096 + j + 500;
    const K = { w, em, q, soft: new G.Batch(), dim: [] };
    K.emit = (x, y, z, c, k, r) => { em.push([x, y, z, c[0] * k, c[1] * k, c[2] * k, r || 5]); };
    // (a place under something: k of the open light is left there, out to r)
    K.shade = (x, z, r, k, y1) => { K.dim.push([x, z, r, k, y1 === undefined ? 99 : y1]); };
    K.draw = (fn) => { q.push(fn); };
    const SOFT = new Set(['hrHalo', 'hrSheet']);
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
        const x = at(i, j, 0), y = at(i, j, 1), z = at(i, j, 2), n = nrm(i, j) || nrm(i, j ? j - 1 : 1) || [0, out, 0], nx = n[0] * out, ny = n[1] * out, nz = n[2] * out, L = o.raw ? [1, 1, 1] : K.light(x + nx * 0.3, y + ny * 0.3, z + nz * 0.3, nx, ny, nz), c0 = cf ? o.c(i, j, x, y, z, ny) : o.c || [1, 1, 1], yr = o.raw ? null : worn(mk, x, y, z), c = yr ? tin(c0, yr) : c0, uv = o.uv(i, j, x, y, z);
        G0.p.push(x, y, z); G0.n.push(nx, ny, nz); G0.u.push(uv[0], uv[1]); G0.c.push(c[0] * L[0], c[1] * L[1], c[2] * L[2]);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (o.hole && o.hole(i, j)) continue; const p = b + j * N + i, r = p + 1, s = p + N, t = s + 1; if (out > 0) G0.i.push(p, r, t, p, t, s); else G0.i.push(p, t, r, p, s, t); }
    };
    // a flat face from O along U and W, seen from the side n looks to; uv [u0, v0, u1, v1]
    K.face = (mk, O, U, W, n, uv, c, o) => {
      const G0 = K.g(mk); if (!G0) return; const st = (o && o.st) || 2.5, lu = Math.hypot(...U), lv = Math.hypot(...W), nu = Math.max(1, Math.min(60, Math.ceil(lu / st))), nv = Math.max(1, Math.min(24, Math.ceil(lv / st))), b = G0.p.length / 3, k0 = (o && o.g0) || 0;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = i / nu, e = j / nv, x = O[0] + U[0] * a + W[0] * e, y = O[1] + U[1] * a + W[1] * e, z = O[2] + U[2] * a + W[2] * e, L = o && o.raw ? [1, 1, 1] : K.light(x + n[0] * 0.3, y + n[1] * 0.3, z + n[2] * 0.3, n[0], n[1], n[2]), s = k0 ? 1 - k0 * Math.max(0, 1 - Math.abs(y - (o.gy || 0)) / 0.9) : 1; G0.p.push(x, y, z); G0.n.push(n[0], n[1], n[2]); G0.u.push(uv[0] + (uv[2] - uv[0]) * a, uv[1] + (uv[3] - uv[1]) * e); const q = o && o.vc ? o.vc(x, y, z) * s : s, yr = o && o.raw ? null : worn(mk, x, y, z); if (yr) G0.c.push(c[0] * L[0] * q * yr[0], c[1] * L[1] * q * yr[1], c[2] * L[2] * q * yr[2]); else G0.c.push(c[0] * L[0] * q, c[1] * L[1] * q, c[2] * L[2] * q); }
      const cx = U[1] * W[2] - U[2] * W[1], cy = U[2] * W[0] - U[0] * W[2], cz = U[0] * W[1] - U[1] * W[0], up = cx * n[0] + cy * n[1] + cz * n[2] > 0, N = nu + 1;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = b + j * N + i, r = p + 1, s = p + N, t = s + 1; if (up) G0.i.push(p, r, t, p, t, s); else G0.i.push(p, t, r, p, s, t); }
    };
    K.box = (mk, x0, y0, z0, x1, y1, z1, o, m) => {
      o = o || {}; const s = 1 / (o.uv || 2), c = o.c || [1, 1, 1], sk = o.sk || '', X = x1 - x0, Y = y1 - y0, Z = z1 - z0, oo = { raw: o.raw, g0: o.g === undefined ? (y0 < 0.3 && Y > 0.5 ? 0.3 : 0) : o.g, st: o.st, vc: o.vc, gy: m ? m.elements[13] : 0 }, e = m && m.elements;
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
    K.halo = (x, y, z, n, s, c, k) => { const G0 = K.g('hrHalo'); if (!G0) return; quad(G0, n[1] ? [[x - s, y, z + s], [x + s, y, z + s], [x + s, y, z - s], [x - s, y, z - s]] : n[0] ? [[x, y - s, z + s], [x, y - s, z - s], [x, y + s, z - s], [x, y + s, z + s]] : [[x - s, y - s, z], [x + s, y - s, z], [x + s, y + s, z], [x - s, y + s, z]], n, [[0, 0], [1, 0], [1, 1], [0, 1]], mul(c, k)); };
    K.flush = () => { for (const f of q.splice(0)) f(); };
    w.deferred.push((grp) => { if (K.soft.g) for (const m of K.soft.build(w.mats, grp, false, null)) { m.receiveShadow = m.material.isMeshStandardMaterial; if (m.material.transparent) m.renderOrder = 3; } });
    Object.defineProperty(w, '_hr', { value: K, enumerable: false, configurable: true, writable: true });
    return K;
  }
  // a box that stops you: what is drawn on it is its own business (no fire laid on its top)
  const stop = (w, x0, y0, z0, x1, y1, z1, surf, o) => { const c = w.addCollider(x0, y0, z0, x1, y1, z1, { surf: surf || 'stone', tag: o && o.tag }); c.vis = true; c.noFire = true; c.mk = surf === 'wood' ? 'hrPly' : surf === 'metal' ? 'hrSteel' : 'hrForm'; return c; };
  const both = (w, mk, x0, y0, z0, x1, y1, z1, o) => { const K = kit(w), c = stop(w, x0, y0, z0, x1, y1, z1, (o && o.surf) || (mk === 'hrPly' ? 'wood' : mk === 'hrForm' || mk === 'hrSlab' ? 'stone' : 'metal'), o); K.draw(() => K.box(mk, x0, y0, z0, x1, y1, z1, o)); return c; };
  const silentB = new Proxy({}, { get: () => noop });
  // fn with nothing drawn: the shared builders (the gates of every field: levelgen.js perimeter) lay their boxes and set down what else
  // counts on them, and draw into nothing. Gives what they had put off to the end of the making
  function silent(w, fn) {
    const b = w.batch, df = w.deferred, vb = w.visBoxes.length, pv = w.paved ? w.paved.length : 0, ind = w.indoor, nd = LG._noDress;
    w.batch = silentB; w.deferred = []; w.indoor = true; LG._noDress = true;
    try { fn(); return w.deferred; } finally { w.batch = b; w.deferred = df; w.visBoxes.length = vb; if (w.paved) w.paved.length = pv; if (ind === undefined) delete w.indoor; else w.indoor = ind; LG._noDress = nd; delete w._mason; }
  }


  // ================================================================ floors
  // A floor: { x0, z0, x1, z1, y, mk, solid }. solid: no room under it (the forms of a pour still standing), else a slab TH thick on beams.
  // What is drawn and what stops you are both these rectangles; the edges are where no floor of the same height goes on
  const TH = 0.35, DEEP = -44, KILL = -13, FH = 5;
  const RED = [1, 1, 1], YEL = [1.0, 0.66, 0.05], WHT = [1.02, 1.02, 1.0], GRN = [0.10, 0.62, 0.36], BLU = [0.16, 0.36, 0.66], ORA = [1.0, 0.30, 0.05], GRY = [0.52, 0.54, 0.58], DRK = [0.16, 0.17, 0.19];
  const cutOut = (rs, h) => { const out = []; for (const r of rs) { if (h.x0 >= r.x1 || h.x1 <= r.x0 || h.z0 >= r.z1 || h.z1 <= r.z0) { out.push(r); continue; } const P = (a, b, c, d) => { if (c - a > 1e-3 && d - b > 1e-3) out.push(Object.assign({}, r, { x0: a, z0: b, x1: c, z1: d })); }; const za = Math.max(r.z0, h.z0), zb = Math.min(r.z1, h.z1); P(r.x0, r.z0, r.x1, za); P(r.x0, zb, r.x1, r.z1); P(r.x0, za, Math.max(r.x0, h.x0), zb); P(Math.min(r.x1, h.x1), za, r.x1, zb); } return out; };
  // a slow unevenness of a slab's colour (the picture comes again every 5 m), darker where much is walked
  const slabC = (x, y, z) => 0.94 + 0.11 * wav(x * 0.13, z * 0.13, 1) + 0.05 * wav(x * 0.6, z * 0.5, 4);
  const inR = (r, x, z) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
  // the runs of edge of all floors: { ax (the way it runs), at, n (the way out), a, b, y, f, lo: the ground beside it (null: the open well) }
  function edgesOf(fl) {
    const out = [], s = 0.5;
    for (const f of fl) for (const [ax, at, n, a, b] of [['z', f.x0, -1, f.z0, f.z1], ['z', f.x1, 1, f.z0, f.z1], ['x', f.z0, -1, f.x0, f.x1], ['x', f.z1, 1, f.x0, f.x1]]) {
      // (cut where another floor's corner lies on this side, so that a run is the same all along)
      const X = ax === 'x', cs = [a, b]; for (const g of fl) { const [p, q, u, v] = X ? [g.x0, g.x1, g.z0, g.z1] : [g.z0, g.z1, g.x0, g.x1]; if (at < u - 0.05 || at > v + 0.05) continue; for (const c of [p, q]) if (c > a + 1e-3 && c < b - 1e-3) cs.push(c); }
      const us = [...new Set(cs.map((c) => Math.round(c * 1000) / 1000))].sort((p, q) => p - q); let run = null; void s;
      for (let i = 0; i + 1 < us.length; i++) {
        const m = (us[i] + us[i + 1]) / 2, x = X ? m : at + n * 0.03, z = X ? at + n * 0.03 : m; let lo = null, on = false; for (const g of fl) { if (!inR(g, x, z)) continue; if (Math.abs(g.y - f.y) < 0.02 || (g.solid && g.y > f.y)) { on = true; break; } if (g.y < f.y && (lo === null || g.y > lo)) lo = g.y; }
        if (on) { run = null; continue; } if (run && run.lo === lo) run.b = us[i + 1]; else out.push(run = { ax, at, n, a: us[i], b: us[i + 1], y: f.y, f, lo });
      }
    }
    return out;
  }
  // a face along an edge or a wall: its ends a, b, from y0 to y1, standing at `at` and looking the way n
  const upright = (K, mk, ax, at, n, a, b, y0, y1, c, s, o) => { if (b - a < 1e-3 || y1 - y0 < 1e-3) return; const X = ax === 'x', f = X ? n > 0 : n < 0, u0 = f ? a : b, u1 = f ? b : a, q = 1 / (s || 2); K.face(mk, X ? [u0, y0, at] : [at, y0, u0], X ? [u1 - u0, 0, 0] : [0, 0, u1 - u0], [0, y1 - y0, 0], X ? [0, 0, n] : [n, 0, 0], [(f ? a : -b) * q, y0 * q, (f ? b : -a) * q, y1 * q], c, o); };
  // a box along ax: u0..u1 along it, v0..v1 across, y0..y1
  const along = (K, mk, ax, u0, u1, v0, v1, y0, y1, o) => (ax === 'x' ? K.box(mk, u0, y0, v0, u1, y1, v1, o) : K.box(mk, v0, y0, u0, v1, y1, u1, o));
  const stopA = (w, ax, u0, u1, v0, v1, y0, y1, surf, o) => (ax === 'x' ? stop(w, u0, y0, v0, u1, y1, v1, surf, o) : stop(w, v0, y0, u0, v1, y1, u1, surf, o));
  // a steel beam, its section an H: its top at y, h high, b wide
  function beamH(K, ax, u0, u1, v, y, h, b, c, sk) { const t = Math.min(0.045, h * 0.1), o = { c: c || RED, uv: 2, g: 0, st: 5, sk: sk || '' }; along(K, 'hrSteel', ax, u0, u1, v - b / 2, v + b / 2, y - t, y, o); along(K, 'hrSteel', ax, u0, u1, v - b / 2, v + b / 2, y - h, y - h + t, o); along(K, 'hrSteel', ax, u0, u1, v - 0.02, v + 0.02, y - h + t, y - t, Object.assign({}, o, { sk: 'tb' })); }
  function floors(w, fl, o) {
    const K = kit(w), ed = edgesOf(fl); o = o || {};
    for (const f of fl) { const c = stop(w, f.x0, f.solid ? (f.lo === undefined ? DEEP : f.lo) : f.y - (f.th || TH), f.z0, f.x1, f.y, f.z1, f.mk === 'hrPlank' ? 'metal' : 'stone', f.mk === 'hrPlank' ? { tag: 'bridge' } : null); c.mk = f.mk || 'hrSlab'; }
    K.draw(() => {
      const face = (f, mk, s, c, vc) => K.face(mk, [f.x0, f.y, f.z1], [f.x1 - f.x0, 0, 0], [0, 0, f.z0 - f.z1], [0, 1, 0], mk === 'hrPlank' && f.ax === 'z' ? [f.x0 / s, -f.z1 / s, f.x1 / s, -f.z0 / s] : [f.x0 / s, -f.z1 / s, f.x1 / s, -f.z0 / s], c, { st: 2.5, vc });
      for (const f of fl) {
        // (where the green mats lie, the floor is the mat)
        let rest = [f]; if (!f.mk && o.mats) for (const m of o.mats) { if (Math.abs((m.y || 0) - f.y) > 0.02) continue; for (const r of rest) { const q = { x0: Math.max(r.x0, m.x0), x1: Math.min(r.x1, m.x1), z0: Math.max(r.z0, m.z0), z1: Math.min(r.z1, m.z1), y: f.y }; if (q.x1 - q.x0 > 0.01 && q.z1 - q.z0 > 0.01) face(q, 'hrMat', 1, [1.1, 1.1, 1.1]); } rest = cutOut(rest, m); }
        for (const r of rest) { if (f.mk === 'hrPlank') planks(K, f); else face(r, 'hrSlab', 5, [1, 1, 1], slabC); }
        if (!f.solid && !f.mk) K.face('hrRib', [f.x0, f.y - TH, f.z0], [f.x1 - f.x0, 0, 0], [0, 0, f.z1 - f.z0], [0, -1, 0], [f.x0 / 1.2, f.z0 / 1.2, f.x1 / 1.2, f.z1 / 1.2], [0.62, 0.62, 0.66], { st: 4 });
      }
      for (const e of ed) edge(w, K, e);
      // (beams under what hangs free, every four metres)
      for (const f of fl) if (!f.solid && !f.mk && f.y > 1) { const X = f.x1 - f.x0 <= f.z1 - f.z0, a = X ? f.z0 : f.x0, b = X ? f.z1 : f.x1; for (let v = Math.ceil((a + 1) / 4) * 4; v < b - 0.6; v += 4) beamH(K, X ? 'x' : 'z', (X ? f.x0 : f.z0) + 0.1, (X ? f.x1 : f.z1) - 0.1, v, f.y - TH, 0.4, 0.2, [0.85, 0.85, 0.85], 't'); }
    });
    for (const f of fl) if (!f.solid && !f.mk && f.y > 1) { const X = f.x1 - f.x0 <= f.z1 - f.z0, a = X ? f.z0 : f.x0, b = X ? f.z1 : f.x1; for (let v = Math.ceil((a + 1) / 4) * 4; v < b - 0.6; v += 4) stopA(w, X ? 'x' : 'z', (X ? f.x0 : f.z0) + 0.1, (X ? f.x1 : f.z1) - 0.1, v - 0.1, v + 0.1, f.y - TH - 0.4, f.y - TH, 'metal').navIgnore = true; }
    return ed;
  }
  // scaffold boards side by side on two pipes
  function planks(K, f) {
    const X = (f.ax || (f.x1 - f.x0 > f.z1 - f.z0 ? 'x' : 'z')) === 'x', a = X ? f.x0 : f.z0, b = X ? f.x1 : f.z1, v0 = X ? f.z0 : f.x0, v1 = X ? f.z1 : f.x1, n = Math.max(1, Math.round((v1 - v0) / 0.5)), dv = (v1 - v0) / n, L = b - a, m = Math.max(1, Math.round(L / 3));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const u0 = a + L * j / m + 0.01, u1 = a + L * (j + 1) / m - 0.01, p = v0 + i * dv + 0.008, q = p + dv - 0.016, y = f.y, k = 0.86 + 0.26 * hsh(u0, p, 6), c = [k, k, k * 1.02]; K.face('hrPlank', X ? [u0, y, q] : [p, y, u1], X ? [u1 - u0, 0, 0] : [q - p, 0, 0], X ? [0, 0, p - q] : [0, 0, u0 - u1], [0, 1, 0], X ? [u0, 0, u1, 0.5] : [0, 0, 0.5, 1], c, { st: 3 }); along(K, 'hrGalv', X ? 'x' : 'z', u0, u1, p, q, y - 0.06, y - 0.002, { c, uv: 1.6, g: 0, sk: 't', st: 4 }); }
    for (const v of [v0 + 0.16, v1 - 0.16]) along(K, 'hrSteel', X ? 'x' : 'z', a, b, v - 0.05, v + 0.05, f.y - 0.3, f.y - 0.06, { c: [0.8, 0.8, 0.8], uv: 2, g: 0, st: 4 });
  }
  // the edge of a floor: the slab's end and the beam it lies on; of a solid one the forms it was poured in, props against them
  function edge(w, K, e) {
    const { ax, at, n, a, b, y, lo, f } = e; if (f.mk) return;
    if (!f.solid) { upright(K, 'hrForm', ax, at, n, a, b, y - TH, y, [1.02, 1.02, 1.02], 3.6); beamH(K, ax, a, b, at - n * 0.2, y - TH, 0.5, 0.24, null, 't'); return; }
    const y0 = lo === null ? Math.max(f.lo === undefined ? DEEP : f.lo, y - 9) : lo; upright(K, lo === null ? 'hrForm' : 'hrPly', ax, at, n, a, b, y0, y - 0.0, [1, 1, 1], lo === null ? 3.6 : 1.8, { g0: 0.35, gy: y0 });
    if (lo === null) { if (y0 > DEEP) upright(K, 'hrForm', ax, at, n, a, b, DEEP, y0, [0.9, 0.9, 0.95], 3.6, { st: 6 }); return; }
    const m = Math.max(1, Math.round((b - a) / 0.9)), q = [at + n * 0.01, at + n * 0.07], v0 = Math.min(...q), v1 = Math.max(...q); for (let i = 0; i <= m; i++) { const u = lerp(a + 0.06, b - 0.06, i / m); along(K, 'hrSteel', ax, u - 0.03, u + 0.03, v0, v1, y0, y - 0.02, { c: [0.9, 0.9, 0.9], uv: 2, g: 0, st: 5 }); } for (const yy of [y0 + 0.45, y0 + 1.5, y0 + 3.4]) if (yy < y - 0.3) along(K, 'hrGalv', ax, a, b, at + Math.min(0, n * 0.1), at + Math.max(0, n * 0.1), yy - 0.03, yy + 0.03, { c: [0.9, 0.9, 0.95], uv: 1.6, g: 0, st: 4 });
  }
  // a rail of pipe along an edge: posts, two pipes, a board at the foot. It stops a body, not a shot (c.bars), and one can jump it
  function rail(w, ax, at, n, a, b, y) {
    if (b - a < 0.5) return; const K = kit(w), v = at - n * 0.1, X = ax === 'x', c = stopA(w, ax, a, b, v - 0.05, v + 0.05, y, y + 1.08, 'metal'); c.bars = true; c.navIgnore = true; c.noGrapple = true;
    K.draw(() => { const m = Math.max(1, Math.round((b - a) / 1.8)), P = (u, h) => (X ? [u, y + h, v] : [v, y + h, u]), R = 0.026, cc = [1.0, 0.98, 0.95]; for (let i = 0; i <= m; i++) { const u = lerp(a + 0.04, b - 0.04, i / m); K.pipe('hrGalv', [[...P(u, -0.02), R], [...P(u, 1.12), R]], 5, cc, {}); } for (const h of [0.55, 1.05]) { const k = Math.max(1, Math.round((b - a) / 5)), L = []; for (let i = 0; i <= k; i++) L.push([...P(lerp(a, b, i / k), h), R]); K.pipe('hrGalv', L, 5, h > 1 ? [1.25, 0.86, 0.12] : cc, {}); } along(K, 'hrPly', ax, a, b, v - 0.012, v + 0.012, y, y + 0.15, { c: [0.95, 0.9, 0.85], uv: 1.8, g: 0, st: 4 }); });
  }
  // stairs cast in one piece: up from u0 (at y0) to u1 (at y1), c their middle, hw half their width. Steps a quarter of a metre, drawn and felt alike
  function stairs(w, ax, u0, u1, c, hw, y0, y1, side) {
    const K = kit(w), n = Math.round((y1 - y0) / 0.25), sg = u1 > u0 ? 1 : -1, d = (u1 - u0) / n;
    for (let i = 0; i < n; i++) { const a = u0 + d * i, b = a + d, y = y0 + (y1 - y0) * (i + 1) / n; stopA(w, ax, Math.min(a, b), Math.max(a, b), c - hw, c + hw, y0 - 0.1, y, 'stone'); }
    K.draw(() => {
      for (let i = 0; i < n; i++) { const a = u0 + d * i, b = a + d, y = y0 + (y1 - y0) * (i + 1) / n, h = (y1 - y0) / n, lo = Math.min(a, b), hi = Math.max(a, b), k = 0.94 + 0.1 * hsh(i, c, 7); upright(K, 'hrForm', ax === 'x' ? 'z' : 'x', a, -sg, c - hw, c + hw, y - h, y, [k * 0.86, k * 0.86, k * 0.86], 3.6); const X = ax === 'x'; K.face('hrSlab', X ? [lo, y, c + hw] : [c - hw, y, hi], X ? [hi - lo, 0, 0] : [2 * hw, 0, 0], X ? [0, 0, -2 * hw] : [0, 0, lo - hi], [0, 1, 0], X ? [lo / 5, -(c + hw) / 5, hi / 5, -(c - hw) / 5] : [(c - hw) / 5, -hi / 5, (c + hw) / 5, -lo / 5], [k, k, k]); along(K, 'hrPaint', ax, sg > 0 ? a - 0.004 : a - 0.05, sg > 0 ? a + 0.05 : a + 0.004, c - hw + 0.02, c + hw - 0.02, y - 0.03, y + 0.005, { c: YEL, uv: 2, g: 0, st: 4 }); for (const s of [-1, 1]) upright(K, 'hrForm', ax, c + s * hw, s, lo, hi, y0, y, [0.98, 0.98, 0.98], 3.6); }
      upright(K, 'hrForm', ax === 'x' ? 'z' : 'x', u1, sg, c - hw, c + hw, y0, y1, [1, 1, 1], 3.6);
    }); void side;
  }
  // a column of steel, an H upright on its plate; what stops you is the square about it
  function steelCol(w, x, z, y0, y1, r) { r = r || 0.2; const K = kit(w); stop(w, x - r, y0 - 0.1, z - r, x + r, y1, z + r, 'metal'); K.draw(() => { const o = { c: RED, uv: 2, g: y0 < 0.5 ? 0.3 : 0, st: 4 }, t = 0.04; K.box('hrSteel', x - r, y0, z - r, x + r, y1, z - r + t, o); K.box('hrSteel', x - r, y0, z + r - t, x + r, y1, z + r, o); K.box('hrSteel', x - 0.018, y0, z - r + t, x + 0.018, y1, z + r - t, Object.assign({}, o, { sk: 'ns' })); K.box('hrSteel', x - r - 0.06, y0, z - r - 0.06, x + r + 0.06, y0 + 0.05, z + r + 0.06, { c: [0.8, 0.8, 0.8], uv: 2, g: 0 }); for (const a of [-1, 1]) for (const b of [-1, 1]) K.box('hrGalv', x + a * (r - 0.06) - 0.022, y0 + 0.05, z + b * (r + 0.03) - 0.022, x + a * (r - 0.06) + 0.022, y0 + 0.1, z + b * (r + 0.03) + 0.022, { c: [0.7, 0.7, 0.7], uv: 1, g: 0 }); }); }
  // rods of reinforcement standing out of a pour, a little bent, no two alike; red caps on them
  function rods(K, x0, z0, x1, z1, y, h, st, cap) { const nx = Math.max(1, Math.round((x1 - x0) / st)), nz = Math.max(1, Math.round((z1 - z0) / st)); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { if (i && j && i < nx && j < nz) continue; const x = lerp(x0, x1, i / nx), z = lerp(z0, z1, j / nz), q = h * (0.8 + 0.3 * hsh(x, z, 8)), a = (hsh(x, z, 9) - 0.5) * 0.14, b = (hsh(z, x, 9) - 0.5) * 0.14; K.pipe('hrRebar', [[x, y - 0.1, z, 0.016], [x + a * 0.3, y + q * 0.5, z + b * 0.3, 0.016], [x + a, y + q, z + b, 0.016]], 4, [0.34, 0.17, 0.10], {}); if (cap) K.box('hrPaint', x + a - 0.035, y + q - 0.05, z + b - 0.035, x + a + 0.035, y + q + 0.03, z + b + 0.035, { c: ORA, uv: 1, g: 0 }); } }
  // a column of concrete, r half its breadth, rods out of its head
  function rcCol(w, x, z, y0, y1, r, rod) { const K = kit(w); stop(w, x - r, y0 - 0.1, z - r, x + r, y1, z + r, 'stone'); K.draw(() => { K.box('hrForm', x - r, y0, z - r, x + r, y1, z + r, { c: [1, 1, 1], uv: 3.6, g: y0 < 0.5 ? 0.35 : 0, sk: rod ? '' : 't' }); if (rod) { rods(K, x - r + 0.08, z - r + 0.08, x + r - 0.08, z + r - 0.08, y1, rod, 0.3); for (const h of [0.25, 0.6]) for (const s of [-1, 1]) { K.box('hrRebar', x - r + 0.06, y1 + h, z + s * (r - 0.08) - 0.01, x + r - 0.06, y1 + h + 0.02, z + s * (r - 0.08) + 0.01, { c: [0.34, 0.17, 0.1], g: 0, uv: 1 }); K.box('hrRebar', x + s * (r - 0.08) - 0.01, y1 + h, z - r + 0.06, x + s * (r - 0.08) + 0.01, y1 + h + 0.02, z + r - 0.06, { c: [0.34, 0.17, 0.1], g: 0, uv: 1 }); } } }); }

  // ================================================================ what stands on a site. Every box that stops you is what is drawn
  const PAL = [[0.16, 0.36, 0.66], [1.0, 0.62, 0.05], [0.88, 0.90, 0.90], [0.14, 0.46, 0.36], [0.90, 0.28, 0.08]];
  // steel beams laid one on another on squared timber: L long, n beside one another, r layers; its top can be stood on
  function beams(w, x, z, y, ax, L, n, r) {
    const K = kit(w), B = 0.34, hH = 0.42, W = n * B, h = 0.12 + r * hH, X = ax === 'x', u = X ? x : z, v = X ? z : x; stopA(w, ax, u - L / 2, u + L / 2, v - W / 2, v + W / 2, y, y + h, 'metal');
    K.draw(() => { for (const s of [-0.32, 0.32]) along(K, 'hrPly', ax, u + s * L - 0.07, u + s * L + 0.07, v - W / 2, v + W / 2, y, y + 0.12, { c: [0.7, 0.66, 0.6], uv: 1.8, g: 0 }); for (let j = 0; j < r; j++) for (let i = 0; i < n; i++) { const k = 0.84 + 0.28 * hsh(i + x, j + z, 10), e = (hsh(i + z, j + x, 11) - 0.5) * 0.24; beamH(K, ax, u - L / 2 + Math.max(0, e), u + L / 2 + Math.min(0, e), v - W / 2 + (i + 0.5) * B, y + 0.12 + (j + 1) * hH, hH, B - 0.012, [k, k, k]); } }); return h;
  }
  // rods in bundles on timbers, tied
  function rebar(w, x, z, y, ax, L) {
    const K = kit(w), X = ax === 'x', u = X ? x : z, v = X ? z : x; stopA(w, ax, u - L / 2, u + L / 2, v - 0.62, v + 0.62, y, y + 0.62, 'metal'); K.draw(() => { for (const s of [-0.34, 0, 0.34]) along(K, 'hrPly', ax, u + s * L - 0.06, u + s * L + 0.06, v - 0.6, v + 0.6, y, y + 0.1, { c: [0.7, 0.66, 0.6], uv: 1.8, g: 0 });
      for (const [dv, h, r] of [[-0.42, 0.27, 0.17], [0, 0.27, 0.18], [0.42, 0.27, 0.17], [-0.2, 0.48, 0.14], [0.22, 0.48, 0.14]]) for (let i = 0; i < 9; i++) { const a = i * 2.4, q = r * Math.sqrt(i / 9), e = 0.3 * hsh(i, dv + h, 12), pv = v + dv + Math.cos(a) * q, py = y + h + Math.sin(a) * q * 0.85, P = (t) => (X ? [t, py, pv] : [pv, py, t]), k = 0.8 + 0.4 * hsh(i, x + dv, 13); K.pipe('hrRebar', [[...P(u - L / 2 + e), 0.045], [...P(u + L / 2 - 0.3 + e), 0.045]], 5, [0.42 * k, 0.21 * k, 0.12 * k], {}); } for (const s of [-0.28, 0.24]) along(K, 'hrPaint', ax, u + s * L - 0.03, u + s * L + 0.03, v - 0.6, v + 0.6, y + 0.1, y + 0.625, { c: [0.10, 0.10, 0.11], uv: 2, g: 0 }); });
  }
  // plywood in a stack, its sheets a little askew
  function ply(w, x, z, y, ax, h) { const K = kit(w), X = ax === 'x', hx = X ? 0.93 : 0.48, hz = X ? 0.48 : 0.93; stop(w, x - hx, y, z - hz, x + hx, y + h, z + hz, 'wood'); K.draw(() => { for (const s of [-0.6, 0.6]) along(K, 'hrPly', ax === 'x' ? 'z' : 'x', (X ? z : x) - 0.46, (X ? z : x) + 0.46, (X ? x : z) + s - 0.05, (X ? x : z) + s + 0.05, y, y + 0.1, { c: [0.7, 0.66, 0.6], uv: 1.8, g: 0 }); const n = Math.round((h - 0.1) / 0.09); for (let i = 0; i < n; i++) { const e = (hsh(i, x, 14) - 0.5) * 0.05, f = (hsh(i, z, 15) - 0.5) * 0.05, k = 0.82 + 0.3 * hsh(x, i, 16); K.box('hrPly', x - hx + 0.03 + e, y + 0.1 + i * 0.09, z - hz + 0.03 + f, x + hx - 0.03 + e, y + 0.1 + (i + 1) * 0.09 - 0.012, z + hz - 0.03 + f, { c: i % 5 === 3 ? [0.5 * k, 0.56 * k, 0.5 * k] : [k, k, k], uv: 1.86, g: 0, sk: i < n - 1 ? 'tb' : 'b' }); } }); }
  // pipes in a rack
  function pipes(w, x, z, y, ax, L) {
    const K = kit(w), X = ax === 'x', u = X ? x : z, v = X ? z : x, H1 = 1.25, hw = 0.55; stopA(w, ax, u - L / 2, u + L / 2, v - hw, v + hw, y, y + H1, 'metal'); K.draw(() => { for (const s of [-0.38, 0.38]) { for (const t of [-1, 1]) along(K, 'hrPaint', ax, u + s * L - 0.05, u + s * L + 0.05, v + t * hw - (t > 0 ? 0.08 : 0), v + t * hw + (t > 0 ? 0 : 0.08), y, y + H1, { c: BLU, uv: 2, g: 0.2 }); along(K, 'hrPaint', ax, u + s * L - 0.05, u + s * L + 0.05, v - hw, v + hw, y + 0.02, y + 0.12, { c: BLU, uv: 2, g: 0 }); } for (let j = 0; j < 9; j++) for (let i = 0; i < 7; i++) { const pv = v - 0.39 + i * 0.13 + (j % 2) * 0.05, py = y + 0.19 + j * 0.115, e = (hsh(i, j + x, 17) - 0.5) * 0.3, k = 0.8 + 0.35 * hsh(i + z, j, 18), P = (t) => (X ? [t, py, pv] : [pv, py, t]); K.pipe('hrGalv', [[...P(u - L / 2 + 0.16 + e), 0.056], [...P(u + L / 2 - 0.16 + e), 0.056]], j > 6 || !i || i === 6 ? 6 : 4, [k, k, k], {}); } });
  }
  // a generator in its cabinet, its exhaust, a panel lit
  function genset(w, x, z, y, ax, k) {
    const K = kit(w), X = ax === 'x', c = PAL[k % 2 ? 1 : 0], m = MM(x, y, z, 0, X ? 0 : PI / 2, 0), B = (mk, a, b, d, e, f, g, cc, o) => K.box(mk, a, b, d, e, f, g, Object.assign({ c: cc, uv: 2, g: 0 }, o), m); stopA(w, ax, (X ? x : z) - 1.35, (X ? x : z) + 1.35, (X ? z : x) - 0.6, (X ? z : x) + 0.6, y, y + 1.55, 'metal');
    K.draw(() => { B('hrPaint', -1.35, 0, -0.6, 1.35, 0.2, 0.6, DRK); B('hrPaint', -1.3, 0.2, -0.56, 1.3, 1.5, 0.56, c); B('hrPaint', -1.35, 1.48, -0.6, 1.35, 1.55, 0.6, mul(c, 0.8)); for (const s of [-1, 1]) { const q = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)], p = q(0.55, 0.575); for (const a of [-1.1, -0.1]) { B('hrBlack', a, 0.4, p[0], a + 0.8, 1.3, p[1], [1, 1, 1]); for (let i = 0; i < 7; i++) B('hrPaint', a, 0.44 + i * 0.13, q(0.56, 0.6)[0], a + 0.8, 0.49 + i * 0.13, q(0.56, 0.6)[1], mul(c, 0.85)); } B('hrBlack', 0.82, 0.8, p[0], 1.2, 1.25, p[1], [1, 1, 1]); if (hsh(x, z, 95) < 0.3) B('hrGlow', 0.87, 1.05, q(0.57, 0.585)[0], 1.02, 1.18, q(0.57, 0.585)[1], [0.3, 1.5, 0.7], { raw: true }); if (hsh(x, z, 95) < 0.5) B('hrGlow', 1.08, 1.1, q(0.57, 0.585)[0], 1.14, 1.16, q(0.57, 0.585)[1], [2, 0.5, 0.2], { raw: true }); } });
  }
  // a hut for the crew, set down by a crane: white ribbed walls, a door, windows lit, a cooler on its side
  function cabin(w, x, z, y, ax, s, c) {
    const K = kit(w), X = ax === 'x', L = 2.7, B2 = 1.2, H1 = 2.42, m = MM(x, y, z, 0, X ? (s > 0 ? 0 : PI) : s > 0 ? PI / 2 : -PI / 2, 0), B = (mk, a, b, d, e, f, g, cc, o) => K.box(mk, a, b, d, e, f, g, Object.assign({ c: cc, uv: 2, g: 0 }, o), m); stopA(w, ax, (X ? x : z) - L, (X ? x : z) + L, (X ? z : x) - B2, (X ? z : x) + B2, y, y + H1, 'metal');
        K.draw(() => { B('hrPaint', -L, 0, -B2, L, 0.22, B2, DRK); B('hrRib', -L + 0.05, 0.22, -B2 + 0.05, L - 0.05, H1 - 0.16, B2 - 0.05, [1.08, 1.08, 1.05], { uv: 1.2, g: 0.3 }); B('hrPaint', -L, H1 - 0.16, -B2, L, H1, B2, c || BLU); for (const a of [-1, 1]) for (const b of [-1, 1]) B('hrPaint', a * L - (a > 0 ? 0.14 : 0), 0.2, b * B2 - (b > 0 ? 0.14 : 0), a * L + (a > 0 ? 0 : 0.14), H1 - 0.1, b * B2 + (b > 0 ? 0 : 0.14), c || BLU);
      const f = B2 - 0.05; B('hrPaint', 1.1, 0.22, f, 2.05, 2.2, f + 0.03, [0.62, 0.66, 0.72]); B('hrBlack', 1.9, 1.1, f + 0.03, 1.95, 1.3, f + 0.05, [1, 1, 1]); for (const a of [-2.2, -0.6]) for (const q of [1, -1]) { const z0 = q > 0 ? f : -f - 0.03, z1 = q > 0 ? f + 0.03 : -f; B('hrPaint', a - 0.06, 1.0, z0, a + 1.26, 2.1, z1, [0.55, 0.57, 0.6]); for (const [g, h] of [[a, a + 0.58], [a + 0.62, a + 1.2]]) B('hrPaint', g, 1.06, q > 0 ? f + 0.03 : -f - 0.036, h, 2.04, q > 0 ? f + 0.036 : -f - 0.03, hsh(x + g, z + q, 94) < 0.3 ? [0.02, 0.02, 0.025] : [0.15, 0.16, 0.19]); } B('hrPaint', L - 0.05, 0.9, -0.5, L - 0.001, 1.7, 0.4, [0.8, 0.8, 0.78]); B('hrBlack', L - 0.01, 1.0, -0.38, L + 0.002, 1.6, 0.22, [1, 1, 1]); });
  }
  // a bucket that pours concrete, in its frame
  function bucket(w, x, z, y) { const K = kit(w); stop(w, x - 0.72, y, z - 0.72, x + 0.72, y + 1.75, z + 0.72, 'metal'); K.draw(() => { K.skin('hrPaint', 16, 5, (i, j) => { const a = (i % 16) / 16 * TAU + 0.2, [h, r] = [[0.42, 0.14], [0.5, 0.22], [1.05, 0.7], [1.66, 0.7], [1.7, 0.66], [1.5, 0.6]][j]; return [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r]; }, { wrap: true, uv: (i, j) => [i / 8, j * 0.3], c: YEL }); K.skin('hrForm', 16, 1, (i, j) => { const a = (i % 16) / 16 * TAU + 0.2, r = j ? 0.02 : 0.62; return [x + Math.cos(a) * r, y + 1.52, z + Math.sin(a) * r]; }, { uv: (i, j, a, b, c) => [a / 2, c / 2], c: [0.8, 0.8, 0.8] }); for (const a of [-1, 1]) for (const b of [-1, 1]) { K.box('hrPaint', x + a * 0.68 - 0.04, y, z + b * 0.68 - 0.04, x + a * 0.68 + 0.04, y + 1.2, z + b * 0.68 + 0.04, { c: DRK, uv: 2, g: 0 }); } for (const s of [-1, 1]) for (const h of [0.04, 1.14]) { K.box('hrPaint', x - 0.72, y + h, z + s * 0.68 - 0.04, x + 0.72, y + h + 0.08, z + s * 0.68 + 0.04, { c: DRK, uv: 2, g: 0 }); K.box('hrPaint', x + s * 0.68 - 0.04, y + h, z - 0.72, x + s * 0.68 + 0.04, y + h + 0.08, z + 0.72, { c: DRK, uv: 2, g: 0 }); } }); }
  // sacks of cement on a pallet, a blue sheet half over them
  function sacks(w, x, z, y, k) { const K = kit(w), h = 0.14 + 5 * 0.16; stop(w, x - 0.6, y, z - 0.6, x + 0.6, y + h, z + 0.6, 'wood'); K.draw(() => { for (const s of [-0.5, 0, 0.5]) K.box('hrPly', x - 0.6, y, z + s - 0.06, x + 0.6, y + 0.1, z + s + 0.06, { c: [0.72, 0.68, 0.62], uv: 1.8, g: 0 }); K.box('hrPly', x - 0.6, y + 0.1, z - 0.6, x + 0.6, y + 0.14, z + 0.6, { c: [0.8, 0.76, 0.7], uv: 1.8, g: 0 }); for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) { const X = j % 2, a = X ? (i % 2 - 0.5) * 0.58 : (i % 3 - 1) * 0.39, b = X ? (Math.floor(i / 2) - 1) * 0.39 : (Math.floor(i / 3) - 0.5) * 0.58, rx = X ? 0.29 : 0.195, rz = X ? 0.195 : 0.29, q = 0.9 + 0.16 * hsh(i, j + k, 19), y0 = y + 0.14 + j * 0.16; K.skin('hrForm', 10, 3, (ii, jj) => { const t = (ii % 10) / 10 * TAU, e = [0.86, 1, 1, 0.8][jj], cx = Math.cos(t), cz = Math.sin(t), p = Math.pow(Math.abs(cx), 0.45) * Math.sign(cx), r = Math.pow(Math.abs(cz), 0.45) * Math.sign(cz); return [x + a + p * rx * e, y0 + [0, 0.04, 0.12, 0.16][jj], z + b + r * rz * e]; }, { wrap: true, uv: (ii, jj) => [ii / 10, jj * 0.1], c: [0.92 * q, 0.86 * q, 0.74 * q] }); if (j === 4) K.face('hrForm', [x + a - rx * 0.8, y0 + 0.158, z + b + rz * 0.8], [rx * 1.6, 0, 0], [0, 0, -rz * 1.6], [0, 1, 0], [0, 0, 0.1, 0.1], [0.92 * q, 0.86 * q, 0.74 * q]); } }); }
  // a wall half built: the pour with its rods, and on one side its form still on, braced
  function formWall(w, x, z, y, ax, L, h, s) {
    const K = kit(w), X = ax === 'x', u = X ? x : z, v = X ? z : x, t = 0.15, vo = v + s * t; stopA(w, ax, u - L / 2, u + L / 2, v - t, v + t, y - 0.05, y + h, 'stone'); stopA(w, ax, u - L / 2, u + L * 0.1, Math.min(vo, vo + s * 0.12), Math.max(vo, vo + s * 0.12), y, y + h + 0.1, 'wood'); if (h > 2) { const p = Math.min(v - t, vo + s * 0.12), q = Math.max(v + t, vo + s * 0.12); if (X) w.skyCap(u - L / 2, y + h, p, u + L / 2, q); else w.skyCap(p, y + h, u - L / 2, q, u + L / 2); }
    K.draw(() => { along(K, 'hrForm', ax, u - L / 2, u + L / 2, v - t, v + t, y, y + h, { c: [1, 1, 1], uv: 3.6, g: 0.35 }); rods(K, X ? u - L / 2 + 0.1 : v - 0.08, X ? v - 0.08 : u - L / 2 + 0.1, X ? u + L / 2 - 0.1 : v + 0.08, X ? v + 0.08 : u + L / 2 - 0.1, y + h, 0.9, 0.3, hsh(x, z, 20) < 0.5); const a = u - L / 2, b = u + L * 0.1, V2 = (p, q) => [Math.min(vo + s * p, vo + s * q), Math.max(vo + s * p, vo + s * q)], p = V2(0, 0.03), q = V2(0.03, 0.08), r = V2(0.08, 0.12); along(K, 'hrPly', ax, a, b, p[0], p[1], y, y + h + 0.1, { c: [1, 1, 1], uv: 1.8, g: 0.3 }); for (let i = 0; i <= 5; i++) { const e = lerp(a + 0.04, b - 0.04, i / 5); along(K, 'hrPly', ax, e - 0.03, e + 0.03, q[0], q[1], y, y + h + 0.1, { c: [0.8, 0.74, 0.66], uv: 1.8, g: 0 }); } for (const hh of [0.4, 1.3, 2.1]) if (hh < h) along(K, 'hrGalv', ax, a, b, r[0], r[1], y + hh, y + hh + 0.06, { c: [0.95, 0.95, 1], uv: 1.6, g: 0 }); });
  }
  // a floodlight on its three legs: two square lamps, looking the way (dx, dz)
  const WARM = [1, 0.80, 0.52], OUT = [0.09, 0.09, 0.10];   // (OUT: a lamp that is dead)
  function flood(w, x, z, y, dx, dz, o) {
    o = o || {}; const K = kit(w), h = o.h || 2.5, a = Math.atan2(dx, dz); stop(w, x - 0.14, y, z - 0.14, x + 0.14, y + h + 0.1, z + 0.14, 'metal').bars = true; const on = o.keep || hsh(x, z, 92) < 0.5, two = hsh(z, x, 93) < 0.4; if (on) { w.addLight(x + dx * 1.2, y + h, z + dz * 1.2, { flame: 0, emit: false, steady: true, intensity: o.I || 6.5, range: o.R || 15, color: '#ffe9c8', prio: o.prio || 1 }); K.emit(x + dx * 1.6, y + h * 0.8, z + dz * 1.6, WARM, o.k || 1.25, 5); }
    K.draw(() => { const m = MM(x, y, z, 0, a, 0), B = (mk, p, q, r, s, t, u, c, oo) => K.box(mk, p, q, r, s, t, u, Object.assign({ c, uv: 2, g: 0 }, oo), m); for (let i = 0; i < 3; i++) { const t = a + i * TAU / 3; K.pipe('hrPaint', [[x + Math.sin(t) * 0.5, y, z + Math.cos(t) * 0.5, 0.022], [x, y + 0.95, z, 0.022]], 5, YEL, {}); } K.pipe('hrPaint', [[x, y + 0.5, z, 0.035], [x, y + h - 0.1, z, 0.03]], 6, YEL, {}); B('hrPaint', -0.62, h - 0.14, -0.03, 0.62, h - 0.08, 0.03, DRK); for (const s of [-0.33, 0.33]) { B('hrPaint', s - 0.26, h - 0.08, -0.02, s + 0.26, h + 0.32, 0.1, DRK); B('hrGlow', s - 0.22, h - 0.04, 0.1, s + 0.22, h + 0.28, 0.115, on && (two || s < 0) ? [2.5, 2.3, 1.9] : OUT, { raw: true }); } if (on) K.halo(x + dx * 0.14, y + h + 0.12, z + dz * 0.14, [dx, 0, dz], 1.0, [1, 0.92, 0.78], 0.34); });
  }
  // lamps on a cable hung from p to q
  function lampLine(w, p, q, n, sag, lit) { const K = kit(w), at = (t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t) - sag * 4 * t * (1 - t), lerp(p[2], q[2], t)]; const on = []; for (let i = 0; i < n; i++) { const c = at((i + 0.5) / n); on[i] = hsh(c[0], c[2], 91) < (lit && i % lit === 0 ? 0.62 : 0.34); if (!on[i]) continue; K.emit(c[0], c[1] - 0.25, c[2], WARM, 0.85, 3.8); if (lit && i % lit === 0) w.addLight(c[0], c[1] - 0.4, c[2], { flame: 0, emit: false, steady: true, intensity: 6, range: 11, color: '#ffd8a0', prio: 0.9 }); } K.draw(() => { const P = []; for (let i = 0; i <= n * 2; i++) P.push([...at(i / (n * 2)), 0.014]); K.pipe('hrPaint', P, 4, DRK, {}); for (let i = 0; i < n; i++) { const c = at((i + 0.5) / n); K.box('hrPaint', c[0] - 0.05, c[1] - 0.16, c[2] - 0.05, c[0] + 0.05, c[1], c[2] + 0.05, { c: YEL, uv: 1, g: 0 }); K.box('hrGlow', c[0] - 0.06, c[1] - 0.32, c[2] - 0.06, c[0] + 0.06, c[1] - 0.16, c[2] + 0.06, { c: on[i] ? [2.6, 1.9, 1.0] : [0.10, 0.09, 0.08], raw: true, g: 0 }); } }); }
  // a cone; nobody is stopped by it
  const cone = (K, x, z, y) => { K.box('hrPaint', x - 0.19, y, z - 0.19, x + 0.19, y + 0.035, z + 0.19, { c: DRK, uv: 1, g: 0 }); K.skin('hrPaint', 10, 4, (i, j) => { const a = (i % 10) / 10 * TAU, [h, r] = [[0.03, 0.15], [0.3, 0.105], [0.301, 0.104], [0.46, 0.072], [0.68, 0.03]][j]; return [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r]; }, { wrap: true, uv: (i, j) => [i * 0.1, j * 0.1], c: (i, j) => (j === 2 || j === 3 ? WHT : ORA) }); };
  // a rag of a scaffold's sheet on the floor, in folds, its edge torn
  function rag(K, x, y, z, r, a, t, k) { const ca = Math.cos(a), sa = Math.sin(a), N = 6; K.skin('hrPly', N, N, (i, j) => { const e = (i === 0 || i === N || j === 0 || j === N) ? 0 : 1, u = (i / N - 0.5) * 2 * r * (0.82 + 0.3 * hsh(j, k, 87)), v = (j / N - 0.5) * 1.5 * r * (0.82 + 0.3 * hsh(i, k, 88)); return [x + ca * u - sa * v, y + 0.012 + e * (0.02 + 0.13 * hsh(i * 3 + j, k, 89)), z + sa * u + ca * v]; }, { uv: (i, j) => [i * 0.07, j * 0.07], flip: true, c: mul(t, 2.0) }); }
  // a board with a sign of shapes, on a wall or a frame: cell i, its middle at p, s half its size, turned to n (along x or z)
  function sign(w, i, p, s, n, k) { const K = kit(w); k = k || 1; K.draw(() => { const G0 = K.g('hrSign'); if (!G0) return; const [x, y, z] = p, r = n[2] ? [[x - s * n[2], y - s, z], [x + s * n[2], y - s, z], [x + s * n[2], y + s, z], [x - s * n[2], y + s, z]] : [[x, y - s, z + s * n[0]], [x, y - s, z - s * n[0]], [x, y + s, z - s * n[0]], [x, y + s, z + s * n[0]]], u = i / 8 + 0.002, v = (i + 1) / 8 - 0.002; quad(G0, r, n, [[u, 0.01], [v, 0.01], [v, 0.99], [u, 0.99]], [k, k, k]); }); }

  // ================================================================ the bounds of a place
  // A scaffold all along a side, its sheets in the wind, a white hoarding at its foot; or the wall of a core already poured. One flat face
  // stops you (at), HB high; over its head nobody gets (w.skyCap), shots and sight do
  const HB = 12, BAY_W = 4.9;
  const TINTS = [[0.27, 0.42, 0.56], [0.70, 0.69, 0.66], [0.38, 0.51, 0.45], [0.50, 0.53, 0.57]];
  function hoard(w, side, W, D, a, b, o) {
    if (b - a < 0.3) return; o = o || {}; const K = kit(w), X = side === 'N' || side === 'S', n = side === 'W' || side === 'N' ? 1 : -1, at = o.at !== undefined ? o.at : n > 0 ? 0 : X ? D : W, ax = X ? 'x' : 'z', back = o.back !== undefined ? o.back : at - n * 3, h = o.h || HB, lo = o.lo === undefined ? 0 : o.lo, sd = o.sd || 0;
    const v0 = Math.min(at, back), v1 = Math.max(at, back), segs = []; let u = a; for (const g of (o.doors || []).slice().sort((p, q) => p - q)) { if (g - BAY_W > u) segs.push([u, g - BAY_W]); u = Math.max(u, g + BAY_W); } if (b > u) segs.push([u, b]);
    for (const [p, q] of segs) { stopA(w, ax, p, q, v0, v1, lo - 0.5, h, o.kind === 'form' ? 'stone' : 'metal'); if (X) w.skyCap(p, h, v0, q, v1); else w.skyCap(v0, h, p, v1, q); }
    K.draw(() => { for (const [p, q] of segs) { const m = Math.max(1, Math.round((q - p) / 5.4)); for (let i = 0; i < m; i++) { const c = lerp(p, q, i / m), d = lerp(p, q, (i + 1) / m), r = hsh(c + sd, at, 50); if (o.kind === 'form' || (o.kind !== 'sheet' && r < 0.26)) core(K, ax, at, n, c, d, lo, h); else scaff(K, ax, at, n, c, d, lo, h, TINTS[Math.floor(hsh(Math.round(c / 11), at + sd, 51) * 4)]); } } });
  }
  function core(K, ax, at, n, a, b, lo, h) {
    if (lo < -2) upright(K, 'hrForm', ax, at, n, a, b, DEEP, 0, [0.9, 0.9, 0.95], 3.6, { st: 6 });
    upright(K, 'hrForm', ax, at, n, a, b, 0, h, [1, 1, 1], 3.6, { g0: 0.35, gy: 0 }); for (const y of [3.95, 7.95]) along(K, 'hrForm', ax, a, b, Math.min(at, at + n * 0.05), Math.max(at, at + n * 0.05), y, y + 0.1, { c: [1.08, 1.08, 1.06], uv: 3.6, g: 0, st: 4 });
    along(K, 'hrForm', ax, a, b, Math.min(at, at - n * 0.5), Math.max(at, at - n * 0.5), h - 0.02, h, { c: [1, 1, 1], uv: 3.6, g: 0, st: 5 }); for (let u = a + 0.3; u < b; u += 0.6) { const q = 0.9 + 0.5 * hsh(u, at, 52), P = (v, y) => (ax === 'x' ? [u, y, at - n * v] : [at - n * v, y, u]); K.pipe('hrRebar', [[...P(0.2, h - 0.1), 0.02], [...P(0.2 + 0.1 * (q - 1), h + q), 0.02]], 3, [0.34, 0.17, 0.1], {}); }
  }
  function scaff(K, ax, at, n, a, b, lo, h, tint, ys) {
    if (lo < -2) upright(K, 'hrForm', ax, at, n, a, b, DEEP, 0, [0.9, 0.9, 0.95], 3.6, { st: 6 });
    if (!ys) { upright(K, 'hrRib', ax, at, n, a, b, 0, 2.9, [1.02, 1.02, 1.0], 1.2, { g0: 0.35, gy: 0 }); along(K, 'hrPaint', ax, a, b, Math.min(at, at + n * 0.05), Math.max(at, at + n * 0.05), 2.84, 2.96, { c: BLU, uv: 2, g: 0, st: 4 }); }
    const m = Math.max(1, Math.round((b - a) / 1.8)), P = (u, v, y) => (ax === 'x' ? [u, y, at + n * v] : [at + n * v, y, u]), rows = ys ? [...ys, h] : [2.9, 5.15, 7.4, 9.65, h];
    // (the sheets: each from pipe to pipe, filled by the wind)
    // (where a sheet is torn or gone: the concrete a hand behind them, its hollow closed at the ends and below)
    if (!ys) { const t = [0.62, 0.61, 0.60], q = at - n * 0.12, o = ax === 'x' ? 'z' : 'x', c0 = Math.min(at, q), c1 = Math.max(at, q); upright(K, 'hrForm', ax, q, n, a, b, 2.9, h, t, 3.6, { st: 4 }); upright(K, 'hrForm', o, a, 1, c0, c1, 2.9, h, t, 3.6, { st: 4 }); upright(K, 'hrForm', o, b, -1, c0, c1, 2.9, h, t, 3.6, { st: 4 }); along(K, 'hrForm', ax, a, b, c0, c1, 2.86, 2.9, { c: t, uv: 3.6, g: 0, st: 4 }); }
    for (let i = 0; i < m; i++) for (let j = 0; j + 1 < rows.length; j++) { const gone = ys ? 1 : hsh(lerp(a, b, i / m), rows[j], 55), rip = gone < 0.30 ? 0.12 + 0.6 * hsh(rows[j], lerp(a, b, i / m), 57) : 0, lean = (hsh(rows[j], i + a, 58) - 0.5) * 1.5; if (gone < 0.11) continue; const u0 = lerp(a, b, i / m), u1 = lerp(a, b, (i + 1) / m), y0 = rows[j], y1 = rows[j + 1], k = 0.88 + 0.2 * hsh(u0, y0, 53), G0 = K.g('hrSheet'); if (!G0) return; const N = 4, tear = [0, 1, 2, 3, 4].map((p) => (rip ? cl(rip * (1 + lean * (p / 4 - 0.5)) + 0.07 * (hsh(u0 + p, y0, 56) - 0.5), 0.02, 0.9) : 0)), o = G0.p.length / 3, nn = ax === 'x' ? [0, 0, n] : [n, 0, 0]; for (let q = 0; q <= N; q++) for (let p = 0; p <= N; p++) { const c = P(lerp(u0, u1, p / N), -0.02, lerp(lerp(y0, y1, tear[p]), y1, q / N)), l = K.light(c[0] + nn[0] * 0.3, c[1], c[2] + nn[2] * 0.3, ...nn), e = k * (0.86 + 0.14 * Math.sin(PI * q / N)); G0.p.push(...c); G0.n.push(...nn); G0.u.push(p / N, lerp(tear[p], 1, q / N)); G0.c.push(tint[0] * l[0] * e, tint[1] * l[1] * e, tint[2] * l[2] * e); } for (let q = 0; q < N; q++) for (let p = 0; p < N; p++) { const s = o + q * (N + 1) + p; if ((ax === 'x') === (n > 0)) G0.i.push(s, s + 1, s + N + 2, s, s + N + 2, s + N + 1); else G0.i.push(s, s + N + 2, s + 1, s, s + N + 1, s + N + 2); } }
    for (let i = 0; i <= m; i++) { const u = lerp(a, b, i / m), t = h + 0.5 + 0.7 * hsh(u, at, 54); K.pipe('hrGalv', [[...P(u, 0.035, 0), 0.03], [...P(u, 0.035, h * 0.5), 0.03], [...P(u, 0.035, t), 0.03]], 5, [1, 1, 1], {}); }
    for (const y of [ys ? 0.3 : 4.0, ...rows.slice(1)]) K.pipe('hrGalv', [[...P(a, 0.085, y), 0.028], [...P(b, 0.085, y), 0.028]], 5, [0.95, 0.95, 0.95], {});
  }
  // ---- the gates: the boxes and the rules of every field's (perimeter), drawn as this field has them: a frame of yellow steel, green
  // boards with an arrow down, bright lamps to either side; the door a shutter of ribbed sheet; behind it a passage of hoarding
  function gates(w, rng, W, D, h, o) {
    const n0 = w.colliders.length, l0 = (w.lights || []).length, K = kit(w), got = silent(w, () => H.perimeter(w, rng, W, D, Object.assign({ beams: 0, walls: false, stub: 0, h: HB }, o)));
    for (let i = n0; i < w.colliders.length; i++) { const c = w.colliders[i]; c.vis = true; c.noFire = true; c.mk = 'hrPaint'; if (c.surf === 'stone' || !c.surf) c.surf = 'metal'; }
    for (const l of (w.lights || []).slice(l0)) if (l.intensity) l.intensity *= 0.4;
    const cx = W / 2, cove = w.arrCove, ex = w.exits.slice(), y = (o && o.southY) || 0, LIT = [0.82, 1, 0.88];
    const frame = (x, z, n, lit) => {
      const Z = (a, b) => (n > 0 ? [z + a, z + b] : [z - b, z - a]), B = (mk, x0, y0, d0, x1, y1, d1, c, oo) => { const q = Z(d0, d1); K.box(mk, x + x0, y + y0, q[0], x + x1, y + y1, q[1], Object.assign({ c, uv: 2 }, oo)); };
      for (const s of [-1, 1]) { const q = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)], p = q(2.6, 4.2), k = q(1.9, 2.6), e = q(2.5, 4.3); B('hrPaint', p[0], 0.5, 0, p[1], 7.2, 1.3, YEL); B('hrPaint', k[0], 6, 0, k[1], 7.2, 1.3, mul(YEL, 0.92), { g: 0 }); B('hrForm', e[0], 0, 0, e[1], 0.5, 1.4, [1, 1, 1], { uv: 3.6 });
        for (const u of [2.75, 3.9]) { const r = q(u, u + 0.15); B('hrPaint', r[0], 0.5, 1.3, r[1], 7.2, 1.36, mul(YEL, 0.8), { g: 0 }); } for (const v of [0.6, 2.2, 5.1, 6.9]) { const r = q(2.9, 3.9); B('hrPaint', r[0], v, 1.3, r[1], v + 0.14, 1.35, mul(YEL, 0.8), { g: 0 }); }
        if (lit) { const r = q(3.05, 3.75), t = q(3.11, 3.69); B('hrPaint', r[0], 2.55, 1.3, r[1], 4.85, 1.44, DRK, { g: 0 }); B('hrGlow', t[0], 2.62, 1.44, t[1], 4.78, 1.452, [1.5, 2.5, 1.85], { raw: true, g: 0 }); K.halo(x + s * 3.4, y + 3.7, Z(1.5, 1.5)[0], [0, 0, n], 1.7, LIT, 0.22); } }
      B('hrPaint', -4.9, 7.2, -0.1, 4.9, 8.0, 1.45, YEL, { g: 0 }); B('hrPaint', -4.4, 8.0, 0.05, 4.4, 8.3, 1.3, DRK, { g: 0 }); B('hrPaint', -5.1, 8.3, -0.15, 5.1, 8.9, 1.55, mul(YEL, 1.02), { g: 0 });
      if (lit) for (const u of [-3.9, -1.95, 0, 1.95, 3.9]) { const on = Math.abs(u) < 2 && u !== 0 || hsh(x + u, 3, 97) < 0.4; B('hrGlow', u - 0.55, 7.98, 1.3, u + 0.55, 8.26, 1.38, on ? [2.5, 2.4, 2.0] : OUT, { raw: true, g: 0 }); if (on) K.halo(x + u, y + 8.1, Z(1.5, 1.5)[0], [0, 0, n], 0.9, [1, 0.94, 0.8], 0.16); }
    };
    // (two masts of lamps by every gate, over everything that stands before them: seen from the far end)
    for (const e of ex) { const c = stop(w, e.x - 2.5, 6, -3, e.x + 2.5, h, 0); c.navIgnore = true; if (!o.plain) for (const s of [-1, 1]) mast(w, e.x + s * 4.66, 0.55, 0, 15.5); for (const s of [-1, 1]) K.emit(e.x + s * 2.6, 3.0, 4.2, LIT, 0.75, 4.6); for (const z of [-3, -8]) K.emit(e.x, 4.2, z, [1, 0.95, 0.84], 0.9, 4); for (const s of [-1, 1]) w.addLight(e.x + s * 2.4, 3.6, 3.6, { flame: 0, emit: false, steady: true, intensity: 6.5, range: 13, color: '#d4ffe2', prio: 1.1 }); }
    if (!cove) K.emit(cx, 4, D - 2.4, WARM, 0.9, 5);
    K.draw(() => {
      for (const e of ex) { frame(e.x, 0, 1, true); const x0 = e.x - 2.5, x1 = e.x + 2.5, dk = [0.9, 0.9, 0.9]; K.face('hrSlab', [x0, 0.004, 0], [5, 0, 0], [0, 0, -12], [0, 1, 0], [0, 0, 1, 2.4], [1, 1, 1]); K.face('hrRib', [x0, 0, 0], [0, 0, -12], [0, 6, 0], [1, 0, 0], [0, 0, 10, 5], dk); K.face('hrRib', [x1, 0, 0], [0, 0, -12], [0, 6, 0], [-1, 0, 0], [0, 0, 10, 5], dk); K.face('hrRib', [x0, 6, 0], [5, 0, 0], [0, 0, -12], [0, -1, 0], [0, 0, 4, 10], mul(dk, 0.7)); K.face('hrForm', [x0, 0, -12], [5, 0, 0], [0, 6, 0], [0, 0, 1], [0, 0, 1.4, 1.7], dk); }
      frame(cx, D, -1, false); if (!cove) shutter((mk, x0, y0, z0, x1, y1, z1, c) => K.box(mk, x0, y0, z0, x1, y1, z1, { c, g: 0.2, uv: mk === 'hrRib' ? 1.2 : 2 }, MM(cx, y, D - 0.1, 0, PI, 0)), 5, 6, BLU);
    });
    // (the board that says what lies behind a gate hangs over it: areas.js. The arrows are to either side of that)
    if (!o.plain) for (const e of ex) for (const s of [-1, 1]) sign(w, 0, [e.x + s * 6.3, 9.4, 0.14], 1.0, [0, 0, 1], 1.5);
    w.deferred.push((grp) => {
      const tmp = new THREE.Group(); for (const f of got) f(tmp);
      ex.forEach((e) => { const pc = e.portcullis; if (!pc) return; while (pc.children.length) pc.remove(pc.children[0]); const B = new G.Batch(), L = K.light(e.x, 2.4, 1.2); shutter((mk, x0, y0, z0, x1, y1, z1, c) => T0.bxm(B, I4, mk, x0, y0, z0, x1, y1, z1, { uv: mk === 'hrRib' ? 1.2 : 2, tint: tin(c, L), g: 0.6 }), 5, 6, GRN); B.build(w.mats, pc, true, null); grp.add(pc); if (e.glow) grp.add(e.glow); });
    });
    return ex;
  }
  // a door of ribbed sheet, wd by hd m, its foot at 0, its face at z = 0
  function shutter(bx, wd, hd, c) { const q = wd / 2; bx('hrRib', -q, 0, -0.1, q, hd, 0.02, c); for (const x of [-q, q - 0.14]) bx('hrPaint', x, 0, 0.02, x + 0.14, hd, 0.08, mul(c, 0.7)); for (const y of [0, hd * 0.5 - 0.08, hd - 0.16]) bx('hrPaint', -q + 0.14, y, 0.02, q - 0.14, y + 0.16, 0.08, mul(c, 0.7)); bx('hrPaint', -0.5, 1.0, 0.08, 0.5, 1.08, 0.14, DRK); }
  // a mast of steel with four lamps at its head; its foot in a block of concrete
  function mast(w, x, z, y, h) { const K = kit(w); stop(w, x - 0.34, y - 0.5, z - 0.5, x + 0.34, y + 0.7, z + 0.34, 'stone'); const c = stop(w, x - 0.1, y + 0.7, z - 0.1, x + 0.1, y + h, z + 0.1, 'metal'); c.navIgnore = true; K.draw(() => { K.box('hrForm', x - 0.34, y, z - 0.5, x + 0.34, y + 0.7, z + 0.34, { c: [1, 1, 1], uv: 3.6, g: 0 }); K.pipe('hrPaint', [[x, y + 0.6, z, 0.1], [x, y + h * 0.5, z, 0.09], [x, y + h, z, 0.07]], 8, WHT, {}); for (const [v, q] of [[h - 0.3, 0.7], [h - 1.3, 0.7]]) { K.box('hrPaint', x - q, y + v - 0.05, z - 0.04, x + q, y + v + 0.05, z + 0.04, { c: DRK, uv: 2, g: 0 }); for (const s of [-0.38, 0.38]) { K.box('hrPaint', x + s - 0.3, y + v - 0.3, z + 0.06, x + s + 0.3, y + v + 0.3, z + 0.2, { c: DRK, uv: 2, g: 0 }); const on = (s > 0) === (v > h - 1) || hsh(x + s, v, 96) < 0.3; K.box('hrGlow', x + s - 0.26, y + v - 0.26, z + 0.2, x + s + 0.26, y + v + 0.26, z + 0.21, { c: on ? [2.7, 2.6, 2.3] : OUT, raw: true, g: 0 }); if (on) K.halo(x + s, y + v, z + 0.24, [0, 0, 1], 1.5, [1, 0.97, 0.9], 0.3); } } }); }
  // the wall round a gate, flat for it
  function bay(w, x, z, n, h, open, lo) {
    const K = kit(w), T = 3, z0 = n > 0 ? z - T : z, z1 = n > 0 ? z : z + T; lo = lo === undefined ? 0 : lo; for (const s of [-1, 1]) { const a = Math.min(x + s * open, x + s * BAY_W), b = Math.max(x + s * open, x + s * BAY_W); stop(w, a, lo - 0.5, z0, b, h, z1); } w.skyCap(x - BAY_W, h, z0, x + BAY_W, z1);
    K.draw(() => { const f = (a, b, y0, y1, c) => upright(K, 'hrForm', 'x', z, n, a, b, y0, y1, c || [1, 1, 1], 3.6, { g0: 0.35, gy: 0 }); f(x - BAY_W, x - 2.5, 0, 6); f(x + 2.5, x + BAY_W, 0, 6); f(x - BAY_W, x + BAY_W, 6, h); if (lo < -1) upright(K, 'hrForm', 'x', z, n, x - BAY_W, x + BAY_W, DEEP, 0, [0.9, 0.9, 0.95], 3.6, { st: 6 }); K.box('hrForm', x - BAY_W, h - 0.02, Math.min(z, z - n * 0.5), x + BAY_W, h, Math.max(z, z - n * 0.5), { c: [1, 1, 1], uv: 3.6, g: 0 }); for (let u = x - BAY_W + 0.3; u < x + BAY_W; u += 0.6) { const q = 0.9 + 0.5 * hsh(u, z, 52); K.pipe('hrRebar', [[u, h - 0.1, z - n * 0.2, 0.02], [u, h + q, z - n * 0.24, 0.02]], 3, [0.34, 0.17, 0.1], {}); } });
  }
  // the north side with its gates, and the south one with the way in, sw either side of it; o.side: the other two as well
  function bounds(w, rng, W, D, gxs, o) {
    gates(w, rng, W, D, HB, { gates: o.gates }); const lo = o.lo; hoard(w, 'N', W, D, 0, W, { doors: gxs, lo, kind: o.north }); for (const g of gxs) bay(w, g, 0, 1, HB, 2.5, lo);
    const s0 = o.sw ? W / 2 - o.sw : 0, s1 = o.sw ? W / 2 + o.sw : W; hoard(w, 'S', W, D, s0, s1, { doors: [W / 2], lo, sd: 7 }); bay(w, W / 2, D, -1, HB, 4.6, lo); stop(w, W / 2 - 4.6, w.arrCove ? 8.4 : 6, D, W / 2 + 4.6, HB, D + 3).navIgnore = true;
    if (o.side) for (const s of ['W', 'E']) hoard(w, s, W, D, 0, D, { sd: s === 'W' ? 3 : 5 });
  }

  // ================================================================ beyond it: a sea of cloud, the heads of other towers
  // (drawn only, in colours of their own, the haze between counted in)
  const FAR_VS = 'attribute vec3 color; varying vec3 vC; varying vec3 vP; varying vec3 vN; void main(){ vC = color; vN = normal; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; if (gl_Position.w > 130.) gl_Position.z = gl_Position.w * (1. - .013 / gl_Position.w); }';   // (never cut off by how far this quality sees: behind everything else, in their own order)
  const NOISE = 'float h2(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }';
  // (vC: r how much light the face has, g whose tower, b how far off: 0 near, 1 lost in the haze. A face that looks up is its roof)
  const CITY_FS = NOISE + ' uniform vec3 uH, uL, uD, uK; uniform float uT; varying vec3 vC; varying vec3 vP; varying vec3 vN; void main(){ float s = vC.g * 97., sty = fract(vC.g * 7.3); vec3 c = mix(uD, uL, vC.r); if (abs(vN.y) < .5) { float u = abs(vN.x) > .5 ? vP.z : vP.x, W = sty < .4 ? 2.1 : sty < .7 ? 3.1 : 1.5; vec2 p = vec2(u / W, vP.y / 3.3), i = floor(p), f = fract(p); float near = 1. - smoothstep(.25, .8, vC.b), win = smoothstep(.06, .12, f.x) * smoothstep(.94, .88, f.x) * smoothstep(.22, .30, f.y) * smoothstep(.96, .88, f.y); if (sty > .7) win = smoothstep(.3, .38, f.y); float e = h2(i + s); c = mix(c, c * (.62 + .2 * h2(i + s + 5.)), win * near); float on = step(.975, e) * step(.30, vC.b * .4 + h2(vec2(i.y, s)) ) * win; c = mix(c, vec3(1.15, .78, .42), on * (.35 + .55 * near)); } c = mix(c, uH, clamp(vC.b * .82, 0., 1.)); c = mix(c, uK, smoothstep(-4., -30., vP.y) * .75); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
  const SEA_FS = NOISE + ' uniform float uT; uniform vec3 uA, uB, uH; uniform vec2 uC; varying vec3 vC; varying vec3 vP; float f3(vec2 p){ return vn(p) * .52 + vn(p * 2.1 + 3.) * .28 + vn(p * 4.7 + 7.) * .13 + vn(p * 11.) * .07; } void main(){ vec2 q = vP.xz * .022 + vec2(uT * .006, uT * .002); float a = f3(q), b = f3(q + vec2(-.34, .13)), l = clamp(.5 + (a - b) * 3.2, 0., 1.), d = length(vP.xz - uC); vec3 c = mix(uB, uA, l * (.45 + .55 * smoothstep(.25, .7, a))); c = mix(c, uH, smoothstep(60., 520., d)); float e = smoothstep(.16, .44, a + smoothstep(120., 20., d) * .12 + smoothstep(150., 260., d)); gl_FragColor = vec4(c, e);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
  const shMat = (k, fs, u, o) => gk(k, () => new THREE.ShaderMaterial(Object.assign({ uniforms: u, vertexShader: FAR_VS, fragmentShader: fs, fog: false }, o))), lin = (h) => new THREE.Color(h), HZ = '#c99a98';
  const cityMat = () => shMat('cityM', CITY_FS, { uT: { value: 0 }, uH: { value: lin(HZ) }, uL: { value: lin('#d39a80') }, uD: { value: lin('#4a4a78') }, uK: { value: lin('#b898ac') } }, {}), seaMat = () => shMat('seaM', SEA_FS, { uT: { value: 0 }, uA: { value: lin('#f6b79a') }, uB: { value: lin('#7468a4') }, uH: { value: lin(HZ) }, uC: { value: new THREE.Vector2() } }, { transparent: true, depthWrite: false });
  const blinkMat = () => gk('blinkM', () => new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, vertexShader: 'attribute float ph; varying float vA; uniform float uT; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vA = pow(.5 + .5 * sin(uT * 2.2 + ph), 6.); gl_Position = projectionMatrix * p; if (gl_Position.w > 130.) gl_Position.z = gl_Position.w * (1. - .0131 / gl_Position.w); gl_PointSize = clamp(900. / -p.z, 3., 9.); }', fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1.6, .18, .12), smoothstep(.5, .1, d) * vA); }', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  function beyond(w, W, D, o) {
    o = o || {}; w.deferred.push((grp) => {
      const S = V(...w.mats.biome.sunDir).normalize(), cx = W / 2, cz = D / 2, p = [], n = [], c = [], ix = [], bl = [], ph = [];
      const box = (x0, y0, z0, x1, y1, z1, k, d) => { const f = (q, nx, ny, nz) => { const b = p.length / 3, l = cl(0.34 + 0.75 * Math.max(0, nx * S.x + ny * S.y + nz * S.z), 0, 1); for (const v of q) { p.push(...v); n.push(nx, ny, nz); c.push(l, k, d); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }; f([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], 0, 0, 1); f([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], 0, 0, -1); f([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], 1, 0, 0); f([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], -1, 0, 0); f([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], 0, 1, 0); };
      const M = 74; for (let i = 0; i < M; i++) { const a = i * 2.39996 + hsh(i, 1, 60) * 0.5, t = i / M, R = 125 + 440 * Math.pow(t, 0.85), x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R, d = cl((R - 110) / 430, 0.06, 1), k = hsh(i, 2, 61), wd = lerp(9, 19, hsh(i, 3, 62)) * (1 + t * 0.6), wz = lerp(9, 19, hsh(i, 4, 63)) * (1 + t * 0.6), top = lerp(-12, 62, Math.pow(hsh(i, 5, 64), 1.5)) * (1 + t * 0.9);
        box(x - wd, -46, z - wz, x + wd, top, z + wz, k, d); const q = hsh(i, 6, 65); if (q < 0.5) { const e = 0.5 + 0.3 * q, h2 = 8 + 20 * hsh(i, 7, 66); box(x - wd * e, top, z - wz * e, x + wd * e, top + h2, z + wz * e, k, d); if (q < 0.25) { box(x - 0.7, top + h2, z - 0.7, x + 0.7, top + h2 + 18, z + 0.7, k, d); bl.push(x, top + h2 + 18.5, z); } else bl.push(x, top + h2 + 0.5, z); } else { for (const s of [-1, 1]) box(x + s * wd * 0.45 - 2, top, z - 3, x + s * wd * 0.45 + 2, top + 3.5, z + 3, k, d); bl.push(x + wd, top + 0.6, z + wz); } ph.push(i * 1.7);
        // (one in nine is being built as well: a crane stands on it)
        if (i % 9 === 2) { const y = top + 30, e = i % 2 ? 1 : -1; box(x - 1, top, z - 1, x + 1, y + 6, z + 1, k, d); box(x - (e > 0 ? 12 : 42), y, z - 0.8, x + (e > 0 ? 42 : 12), y + 1.6, z + 0.8, k, d); box(x - e * 12 - 2, y - 3, z - 1.5, x - e * 12 + 2, y, z + 1.5, k, d); bl.push(x, y + 6.5, z); ph.push(i); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); const cm = cityMat(), m = new THREE.Mesh(g, cm); m.name = 'hrCity'; m.userData.noAudit = true; m.castShadow = m.receiveShadow = false; m.frustumCulled = false; const now = () => (G.game && G.game.time || 0) % 7200; m.onBeforeRender = () => { WT.value = now(); }; grp.add(m);
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bl, 3)); bg.setAttribute('ph', new THREE.Float32BufferAttribute(ph.slice(0, bl.length / 3), 1)); const bm = blinkMat(), b = new THREE.Points(bg, bm); b.name = 'hrBlink'; b.frustumCulled = false; b.renderOrder = -1; b.userData.noAudit = true; b.onBeforeRender = () => { bm.uniforms.uT.value = now(); }; grp.add(b);
      // the cloud: three sheets of it, the top one thin
      const sg = gk('seaG', () => { const q = new THREE.RingGeometry(0.02, 1, 48, 1); q.rotateX(-PI / 2); q.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count * 3).fill(1), 3)); return q; }), sm = seaMat();
      for (const [y, r] of o.sea === false ? [] : [[-34, 720], [-27, 620], [-20.5, 560]]) { const s = new THREE.Mesh(sg, sm); s.name = 'hrSea'; s.position.set(cx, y, cz); s.scale.set(r, 1, r); s.rotation.y = y; s.renderOrder = -2 + y * 0.01; s.userData.noAudit = true; s.frustumCulled = false; s.castShadow = s.receiveShadow = false; s.onBeforeRender = () => { sm.uniforms.uT.value = now(); sm.uniforms.uC.value.set(cx, cz); sm.uniformsNeedUpdate = true; }; grp.add(s); }
    });
  }

  // ================================================================ the cranes' loads and the hoists (the field's one device)
  // A load: { col, x0, z0, x1, z1, y, dx, dy, dz, ox, oy, oz, t, period, mesh } (the shape every field's movers have: field_foundry.js). All of them
  // move over an open well only. What they do to whoever is there:
  //   on it ......................... carried; on a hoist one who leans out over its rim is drawn in to it while it moves
  //   beside it, pushed by its side .. pushed along; no room that way: under it, and down the well (never into a floor)
  //   its top under the knee ......... lifted onto it
  //   leaning out from a floor ....... put back on the floor
  //   flyers ......................... over it
  // Shots and what is thrown stop at it (an ordinary box); what lies on it goes with it (itemphys.js), machines cannot be set down (engineer.js)
  const LT = 0.5, ease = (k) => k * k * (3 - 2 * k), phase = (m, t) => { const p = ((t / m.period) % 1 + 1) % 1, r = m.rest; return p < r ? 0 : p < 0.5 ? ease((p - r) / (0.5 - r)) : p < 0.5 + r ? 1 : ease(1 - (p - 0.5 - r) / (0.5 - r)); };
  HR.at = (m, t) => phase(m, t === undefined ? m.t : t);
  function mover(w, x0, z0, x1, z1, y, dx, dy, dz, period, t, th) {
    const col = w.addCollider(Math.min(x0, x0 + dx), y - th, Math.min(z0, z0 + dz), Math.max(x1, x1 + dx), y + Math.max(0, dy), Math.max(z1, z1 + dz), { surf: 'metal' }); col.x0 = x0; col.x1 = x1; col.z0 = z0; col.z1 = z1; col.y0 = y - th; col.y1 = y; col.navIgnore = true; col.noFire = true; col.vis = true; col.tag = 'bridge'; col.mk = 'hrPlank';
    const m = { col, x0, z0, x1, z1, y, dx, dy, dz, ox: 0, oy: 0, oz: 0, t, period, rest: 3.2 / period, th, mesh: null }; col.follow = () => m.mesh; w.movers.push(m); return m;
  }
  const loose = (w, draw, K, x, y, z) => (grp, m) => { const g = new THREE.Group(), B = new G.Batch(), L = K.light(x, y + 1, z), bx = (mk, a, b, c, d, e, f, q, o) => T0.bxm(B, I4, mk, a, b, c, d, e, f, Object.assign({ uv: mk === 'hrPlank' ? 1 : 2, tint: o && o.raw ? q : tin(tin(q, L), mk === 'hrPaint' ? [0.82, 0.68, 0.58] : [0.88, 0.82, 0.78]), g: 0 }, o)), tb = (mk, a, b, r, q, s) => T0.tube(B, I4, mk, a, b, r, tin(q, L), s || 6); draw(bx, tb); for (const q of B.build(w.mats, g, true, null)) q.receiveShadow = !!q.material.isMeshStandardMaterial; g.position.set(x, y, z); grp.add(g); m.mesh = g; };
  // steel hung from a crane: along x, L by 2.2 m, boards laid over it; the crane itself stands outside (its jib at jy over the same line)
  function load(w, x0, x1, z, y, period, t, jy) {
    const K = kit(w), L = 7, sg = x1 > x0 ? 1 : -1, a = sg > 0 ? x0 : x0 - L, d = sg * (Math.abs(x1 - x0) - L), m = mover(w, a, z - 1.1, a + L, z + 1.1, y, d, 0, 0, period, t, LT), mk = loose(w, (bx, tb) => {
      const h = L / 2; for (let i = 0; i < 4; i++) { const v = -0.9 + i * 0.6, k = 0.9 + 0.15 * hsh(i, z, 70), c = [k, k, k], e = i % 2 ? 0 : 0.12; bx('hrSteel', -h + e, -0.10, v - 0.19, h - e, -0.06, v + 0.19, c); bx('hrSteel', -h + e, -LT, v - 0.19, h - e, -LT + 0.04, v + 0.19, c); bx('hrSteel', -h + e, -LT + 0.04, v - 0.02, h - e, -0.1, v + 0.02, c, { skip: 'tb' }); }
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const v = -1.1 + i * 0.55; bx('hrPlank', -h + j * h + 0.01, -0.06, v + 0.006, j * h - 0.01, 0, v + 0.544, [1, 1, 1]); } for (const s of [-1, 1]) { bx('hrPaint', -h, -0.07, s * 1.1 - (s > 0 ? 0.07 : 0), h, 0.004, s * 1.1 + (s > 0 ? 0 : 0.07), YEL); bx('hrPaint', s * h - (s > 0 ? 0.09 : 0), -0.07, -1.1, s * h + (s > 0 ? 0 : 0.09), 0.006, 1.1, YEL); bx('hrPaint', s * 2.3 - 0.06, -LT - 0.03, -1.1, s * 2.3 + 0.06, -0.08, 1.1, DRK); for (const e of [-1, 1]) { tb('hrPaint', [s * 2.3, 0, e * 1.06], [0, 4.6, 0], 0.018, [0.3, 0.3, 0.32], 5); bx('hrGlow', s * h - s * 0.12 - 0.05, 0.0, e * 1.0 - 0.05, s * h - s * 0.12 + 0.05, 0.05, e * 1.0 + 0.05, [2.6, 1.5, 0.3], { raw: true }); } }
      bx('hrPaint', -0.28, 4.5, -0.16, 0.28, 5.3, 0.16, YEL); bx('hrPaint', -0.1, 4.3, -0.05, 0.1, 4.6, 0.05, DRK); for (const s of [-1, 1]) tb('hrPaint', [s * 0.2, 5.2, 0], [s * 0.2, jy - y - 0.5, 0], 0.016, [0.3, 0.3, 0.32], 5); bx('hrPaint', -0.9, jy - y - 0.75, -0.5, 0.9, jy - y - 0.35, 0.5, YEL); for (const s of [-0.6, 0.6]) for (const e of [-0.4, 0.4]) tb('hrBlack', [s, jy - y - 0.3, e - 0.06], [s, jy - y - 0.3, e + 0.06], 0.14, [1, 1, 1], 10);
    }, K, a + L / 2, y, z); w.deferred.push((grp) => mk(grp, m)); return m;
  }
  // a hoist: 4 m square, up from y0 to y1, its mast on the side (mx, mz) that looks over the well
  function hoist(w, x0, z0, y0, y1, period, t, mx, mz) {
    const K = kit(w), S = 4, cx = x0 + S / 2, cz = z0 + S / 2, m = mover(w, x0, z0, x0 + S, z0 + S, y0, 0, y1 - y0, 0, period, t, 0.3), R = S / 2, mk = loose(w, (bx, tb) => {
      for (let i = 0; i < 8; i++) { const v = -R + i * 0.5; bx('hrPlank', -R + 0.02, -0.07, v + 0.006, R - 0.02, 0, v + 0.494, [1, 1, 1]); } for (const v of [-1.4, 0, 1.4]) bx('hrSteel', -R + 0.05, -0.3, v - 0.07, R - 0.05, -0.07, v + 0.07, [0.9, 0.9, 0.9]); for (const s of [-1, 1]) { const q = [Math.min(s * R, s * (R - 0.1)), Math.max(s * R, s * (R - 0.1))]; bx('hrPaint', -R, -0.3, q[0], R, 0.005, q[1], YEL); bx('hrPaint', q[0], -0.3, -R, q[1], 0.007, R, YEL); for (const e of [-1, 1]) { bx('hrGlow', s * (R - 0.16) - 0.07, 0, e * (R - 0.16) - 0.07, s * (R - 0.16) + 0.07, 0.06, e * (R - 0.16) + 0.07, [2.6, 1.5, 0.3], { raw: true }); } }
      // (the gear under it that runs on the mast's rack)
      bx('hrPaint', mx ? Math.min(mx * (R - 0.6), mx * (R + 0.02)) : -0.6, -1.0, mz ? Math.min(mz * (R - 0.6), mz * (R + 0.02)) : -0.6, mx ? Math.max(mx * (R - 0.6), mx * (R + 0.02)) : 0.6, -0.3, mz ? Math.max(mz * (R - 0.6), mz * (R + 0.02)) : 0.6, DRK); void tb;
    }, K, cx, y0, cz); w.deferred.push((grp) => mk(grp, m));
    const px = cx + mx * (R + 0.42), pz = cz + mz * (R + 0.42), top = y1 + 6.5; stop(w, px - 0.3, DEEP, pz - 0.3, px + 0.3, top, pz + 0.3, 'metal').bars = true; K.draw(() => { lattice(K, px, pz, -24, top, 0.27, 0.06, 1.1, YEL); K.box('hrPaint', px - 0.34, top - 0.05, pz - 0.34, px + 0.34, top + 0.05, pz + 0.34, { c: DRK, uv: 2, g: 0 }); K.box('hrGlow', px - 0.08, top + 0.05, pz - 0.08, px + 0.08, top + 0.22, pz + 0.08, { c: [2.8, 0.4, 0.2], raw: true, g: 0 }); });
    return m;
  }
  // a mast of four legs and the braces between them, r half its breadth, s m a bay
  const beam = (K, mk, p, q, a, c) => { const d = V(q[0] - p[0], q[1] - p[1], q[2] - p[2]), L = d.length(); d.normalize(); const m = new THREE.Matrix4().lookAt(V(0, 0, 0), d, Math.abs(d.y) > 0.98 ? V(1, 0, 0) : V(0, 1, 0)); m.setPosition((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2); K.box(mk, -a / 2, -a / 2, -L / 2, a / 2, a / 2, L / 2, { c, uv: 2, g: 0, st: 99, sk: 'ns' }, m); };
  function lattice(K, x, z, y0, y1, r, t, s, c) { for (const a of [-1, 1]) for (const b of [-1, 1]) K.box('hrPaint', x + a * r - t / 2, y0, z + b * r - t / 2, x + a * r + t / 2, y1, z + b * r + t / 2, { c, uv: 2, g: 0, st: 8 }); const n = Math.round((y1 - y0) / s), C4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const p = C4[k], q = C4[(k + 1) % 4], e = (i + k) % 2, ya = lerp(y0, y1, i / n), yb = lerp(y0, y1, (i + 1) / n); beam(K, 'hrPaint', [x + p[0] * r, e ? ya : yb, z + p[1] * r], [x + q[0] * r, e ? yb : ya, z + q[1] * r], t * 0.7, mul(c, 0.94)); } }
  // a tower crane outside the building at (x, z), its jib at jy over z, reaching L the way sg; the tail the other way
  function crane(w, x, z, sg, L, jy) {
    const K = kit(w); const c0 = stop(w, x - 0.9, DEEP, z - 0.9, x + 0.9, jy + 1, z + 0.9, 'metal'); c0.bars = true; c0.noGrapple = true; c0.navIgnore = true;
    K.draw(() => { const c = [1.0, 0.72, 0.10], top = jy + 7; lattice(K, x, z, -24, jy, 0.85, 0.16, 2.2, c); lattice(K, x, z, jy, top, 0.5, 0.12, 1.7, c); K.box('hrPaint', x - 1.1, jy - 0.5, z - 1.1, x + 1.1, jy, z + 1.1, { c: DRK, uv: 2, g: 0 });
      // (the cab beside the head, its panes dark)
      K.box('hrPaint', x + sg * 1.9 - 0.9, jy - 2.1, z + 1.0, x + sg * 1.9 + 0.9, jy - 0.1, z + 2.4, { c: WHT, uv: 2, g: 0 }); K.box('hrBlack', x + sg * 1.9 - 0.94, jy - 1.6, z + 1.1, x + sg * 1.9 + 0.94, jy - 0.5, z + 2.44, { c: [1, 1, 1], g: 0 });
      const arm = (d, len, h) => { const X = (u) => x + d * u, n = Math.round(len / 2), q = { c, uv: 2, g: 0, st: 8 }, a = Math.min(X(0.5), X(len)), b = Math.max(X(0.5), X(len)); for (const s of [-0.5, 0.5]) K.box('hrPaint', a, jy, z + s - 0.07, b, jy + 0.14, z + s + 0.07, q); K.box('hrPaint', a, jy + h, z - 0.07, b, jy + h + 0.14, z + 0.07, q); for (let i = 0; i < n; i++) { const u = lerp(0.5, len, i / n), v = lerp(0.5, len, (i + 1) / n), m = (u + v) / 2; for (const s of [-0.5, 0.5]) { beam(K, 'hrPaint', [X(u), jy + 0.07, z + s], [X(m), jy + h + 0.07, z], 0.08, c); beam(K, 'hrPaint', [X(m), jy + h + 0.07, z], [X(v), jy + 0.07, z + s], 0.08, c); } beam(K, 'hrPaint', [X(u), jy + 0.07, z - 0.5], [X(v), jy + 0.07, z + 0.5], 0.07, c); } };
      arm(sg, L, 1.15); arm(-sg, 13, 0.9); K.box('hrForm', x - sg * 12 - 1.6, jy - 2.2, z - 0.7, x - sg * 12 + 1.6, jy + 0.1, z + 0.7, { c: [0.95, 0.95, 0.95], uv: 3.6, g: 0 }); for (const u of [L * 0.45, L * 0.82]) beam(K, 'hrPaint', [x, top, z], [x + sg * u, jy + 1.25, z], 0.07, DRK); beam(K, 'hrPaint', [x, top, z], [x - sg * 11.5, jy + 0.9, z], 0.07, DRK); for (const p of [[x, top + 0.1], [x + sg * L, jy + 1.3]]) K.box('hrGlow', p[0] - 0.14, p[1], z - 0.14, p[0] + 0.14, p[1] + 0.28, z + 0.14, { c: [2.8, 0.35, 0.2], raw: true, g: 0 }); });
  }
  // ---- at work
  const _d = new THREE.Vector3(), hit = (c, p, r, h) => p.x + r > c.x0 && p.x - r < c.x1 && p.z + r > c.z0 && p.z - r < c.z1 && p.y < c.y1 - 1e-3 && p.y + h > c.y0 + 1e-3;
  // one body (its feet at p, r half its breadth, h high) against a load that has just moved by (dx, dy): fl, it flies
  function meet(w, m, p, r, h, dx, dy, dt, fl, me) {
    const c = m.col; if (!hit(c, p, r, h)) return 0; const free = (x, y, z) => w.query(x - r, y + 0.02, z - r, x + r, y + h, z + r).every((q) => q === c || q.ghost || q.y1 <= y + 0.55);
    const go = (x, y, z) => { if (me) { w.pp = true; try { w.moveBox(p, _d.set((x - p.x) / dt, 0, (z - p.z) / dt), dt, r, h, {}); } finally { w.pp = false; } } else if (free(x, y, z)) { p.x = x; p.z = z; } };
    if (fl) { if (free(p.x, c.y1 + 0.05, p.z)) { p.y = c.y1 + 0.05; return 1; } p.y = c.y0 - h - 0.02; return 3; }
    // (a toe's depth under its top: onto it whatever stands beside. A foe or a hired hand on the floor with no more than its side in the way,
    // and no room to give, by a rail, stays as it stands: it was pushed down into the well)
    const up = c.y1 - p.y, ins = p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1, stays = () => !me && !ins && Math.abs(w.floorBelow(p.x, p.y + 0.3, p.z) - p.y) < 0.25;
    if (dy) {
      // (a hoist: one leaning out over the well from the floor beside it goes back to where its middle is)
      if (!ins) { const L = [[c.x0 - r - 0.004 - p.x, 0], [c.x1 + r + 0.004 - p.x, 0], [0, c.z0 - r - 0.004 - p.z], [0, c.z1 + r + 0.004 - p.z]].sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); for (const q of me ? L.slice(0, 1) : L) { if (Math.hypot(...q) > 1.5) break; go(p.x + q[0], p.y, p.z + q[1]); if (!hit(c, p, r, h)) return 2; } }
      if (up < 0.35 || (up < 0.8 && free(p.x, c.y1, p.z))) { p.y = c.y1; return 1; } if (stays()) return 2; p.y = c.y0 - h - 0.02; return 3;
    }
    if (up <= 0.25 || (up <= 0.45 && free(p.x, c.y1, p.z))) { p.y = c.y1; return 1; }
    go(dx > 0 ? c.x1 + r + 0.004 : c.x0 - r - 0.004, p.y, p.z); if (!hit(c, p, r, h) || stays()) return 2; p.y = c.y0 - h - 0.02; return 3;
  }
  HR.meet = meet;
  const tick0 = F.tickMovers;
  F.tickMovers = function (w, dt) {
    if (!w.hrRigs) return tick0(w, dt);
    if (!(dt > 0)) return; const Pl = G.player, hw = Pl ? Pl.hw : 0.3, A = G.Rooms2 && G.Rooms2.mercAlly, me = A && !A.dead && A.ent && A.ent.pos, foes = G.enemies ? G.enemies.list : [];
    for (const m of w.movers) {
      m.t += dt; const k = phase(m, m.t), nx = m.dx * k, ny = m.dy * k, nz = m.dz * k, dx = nx - m.ox, dy = ny - m.oy, dz = nz - m.oz; if (!dx && !dy && !dz) continue;
      const c = m.col, top0 = c.y1, on = (p, r) => p.x > c.x0 - r && p.x < c.x1 + r && p.z > c.z0 - r && p.z < c.z1 + r && Math.abs(p.y - top0) < 0.22;
      const ride = Pl && !Pl.dead && Pl.grounded && on(Pl.pos, 0), fo = foes.filter((e) => e.alive && !e._rep && !(e.def && e.def.flyer) && on(e.pos, 0)), mr = me && on(me, 0);
      c.x0 = m.x0 + nx; c.x1 = m.x1 + nx; c.z0 = m.z0 + nz; c.z1 = m.z1 + nz; c.y0 = m.y - m.th + ny; c.y1 = m.y + ny; m.ox = nx; m.oy = ny; m.oz = nz; if (m.mesh) m.mesh.position.set((m.x0 + m.x1) / 2 + nx, m.y + ny + 0.006, (m.z0 + m.z1) / 2 + nz);
      const far = Math.abs(dx) + Math.abs(dy) > 3;   // (a game taken up again, or set right by the host's clock: only put where it now is)
      // (drawn in from the rim of a hoist under way, no faster than a walk)
      const inw = (p, r, v) => { if (!dy) return [0, 0]; const q = Math.min(r, 1.9), s = v * dt; return [cl(cl(p.x, c.x0 + q, c.x1 - q) - p.x, -s, s), cl(cl(p.z, c.z0 + q, c.z1 - q) - p.z, -s, s)]; };
      if (ride) { Pl.pos.y = c.y1; const q = inw(Pl.pos, hw + 0.02, 2.5); w.pp = true; try { w.moveBox(Pl.pos, _d.set((dx + q[0]) / dt, 0, (dz + q[1]) / dt), dt, hw, Pl.height, {}); } finally { w.pp = false; } }
      const take = (p, r) => { const q = inw(p, r, 2.5); p.x += dx + q[0]; p.z += dz + q[1]; p.y = c.y1; }; for (const e of fo) take(e.pos, (e.radius || 0.45) * 0.6); if (mr) take(me, 0.4);
      if (far) continue;
      if (Pl && !Pl.dead && !ride) { const r = meet(w, m, Pl.pos, hw, Pl.height, dx, dy, dt, false, true); if (r === 3 && Pl.vel && Pl.vel.y > -2) Pl.vel.y = -2; if (r === 1 && Pl.vel && Pl.vel.y < 0) Pl.vel.y = 0; }
      for (const e of foes) if (e.alive && !e._rep && !e.burrowed && !fo.includes(e)) meet(w, m, e.pos, Math.min(1.5, (e.radius || 0.45) * 0.8), e.height || 1.8, dx, dy, dt, !!(e.def && e.def.flyer)); if (me && !mr) meet(w, m, me, 0.4, 1.8, dx, dy, dt);
    }
  };

  // ================================================================ where people fight
  // A strip of floor before the gates, one where you come in, a broad floor between them down the middle (the way to the gates is always
  // open along it, green mats laid on it); what lies to either side of that is what the layouts differ in:
  //   court   wells on both sides with floors beyond them, a storey over one, two that stand alone over the other
  //   tiers   on one side the floor goes up in two steps, its forms still standing; on the other two floors over the well
  //   core    on one side a core of concrete with a storey round it, on the other a long floor beyond a well
  HR.LAYOUTS = ['court', 'tiers', 'core'];
  function plan(rng, layout, W, D) {
    const r = rng.fork('plan'), s = r.chance(0.5) ? 1 : -1, zs = D - 15, cx = W / 2, P = { fl: [], stairs: [], loads: [], hoists: [], cols: [], rc: [], cores: [], mats: [], open: [], up: [], ways: [], side: s, zs };
    const mx = (x0, x1) => (s > 0 ? [x0, x1] : [W - x1, W - x0]), X = (x) => (s > 0 ? x : W - x), add = (x0, z0, x1, z1, y, o) => { const [a, b] = mx(x0, x1), f = Object.assign({ x0: a, z0, x1: b, z1, y: y || 0 }, o); P.fl.push(f); return f; };
    add(2, 0, W - 2, 15); add(8, zs, W - 8, D); add(33, 15, 55, zs);
    const way = (x0, z0, x1, z1, o) => { const f = add(x0, z0, x1, z1, 0, Object.assign({ way: true }, o)); P.ways.push(f); return f; };
    const load = (x0, x1, z, side) => { const t = r.range(0, 30), L = Math.abs(x1 - x0) - 7.6; P.loads.push({ x0: X(x0 + (x1 > x0 ? 0.3 : -0.3)), x1: X(x1 + (x1 > x0 ? -0.3 : 0.3)), z, period: Math.max(14, 2 * (L / 1.9 + 3.2)), t, side: side * s, jy: 27 + 4.5 * P.loads.length }); for (const x of [x0, x1]) P.open.push({ x: X(x), z, y: 0, r: 1.25, ax: 'z' }); };
    const hoist = (x0, z0, mX, mZ, lands) => { const [a] = mx(x0, x0 + 4); P.hoists.push({ x: a, z: z0, mx: mX * s, mz: mZ, period: r.range(15, 17), t: r.range(0, 15) }); for (const [x, z, y, ax] of lands) P.open.push({ x: X(x), z, y, r: 2.0, ax }); };
    const stair = (ax, u0, u1, c, y0, y1) => { const q = ax === 'x' ? { ax, u0: X(u0), u1: X(u1), c, hw: 1.7, y0, y1 } : { ax, u0, u1, c: X(c), hw: 1.7, y0, y1 }; P.stairs.push(q); P.open.push(ax === 'x' ? { x: q.u1, z: q.c, y: y1, r: 1.7, ax: 'z' } : { x: q.c, z: q.u1, y: y1, r: 1.7, ax: 'x' }); };
    const cols = (x0, z0, x1, z1, y0, y1, nx, nz) => { for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) P.cols.push({ x: X(lerp(x0 + 0.5, x1 - 0.5, nx > 1 ? i / (nx - 1) : 0.5)), z: lerp(z0 + 0.5, z1 - 0.5, nz > 1 ? j / (nz - 1) : 0.5), y0, y1 }); };
    if (layout === 'court') {
      const u = r.int(-1, 2); add(3, 15, 15, zs); way(15, 52 + u, 33, 56.5 + u); load(15, 33, 24 + r.int(0, 2), -1); load(33, 15, 70 + r.int(-1, 1), -1);
      const f = add(3, 27, 15, 50, FH); P.up.push(f); cols(3, 27, 15, 50, 0, FH - TH - 0.4, 2, 4); stair('z', 50 + 8.4, 50, 6.0, 0, FH); hoist(15.3, 37, 1, 0, [[15, 39, 0, 'z'], [15, 39, FH, 'z']]);
      const a = 27 + r.int(0, 2); add(71, a, 85, a + 18); way(74, 15, 79, a); load(55, 71, a + 8, 1); const b = a + 29; add(67, b, 85, Math.min(b + 19, zs - 4)); way(55, b + 4, 67, b + 8.5); way(72, Math.min(b + 19, zs - 4), 77, zs); way(80, a + 18, 81.6, b, { mk: 'hrPlank', ax: 'z' });
    } else if (layout === 'tiers') {
      for (const h of cutOut([{ x0: 3, z0: 15, x1: 33, z1: zs }], { x0: 3, z0: 15, x1: 12, z1: 19.6 })) add(h.x0, h.z0, h.x1, h.z1);
      const top = add(3, 19.6, 19, 43, FH, { solid: true, lo: 0 }), mid = add(3, 43, 21, 65, FH / 2, { solid: true, lo: 0 }); P.up.push(top, mid); stair('z', 65 + 4.2, 65, 8 + r.int(0, 3), 0, FH / 2); stair('z', 43 + 4.2, 43, 14 + r.int(0, 2), FH / 2, FH); stair('x', 19 + 8.4, 19, 26, 0, FH); hoist(5.4, 15.3, 1, 0, [[7.4, 15, 0, 'x'], [7.4, 19.6, FH, 'x']]);
      const a = 24 + r.int(0, 2); add(71, a, 85, a + 26); way(74, 15, 79, a); way(55, a + 18, 71, a + 22.5); load(55, 71, a + 8, 1); const b = a + 37; add(70, b, 85, zs); way(80, a + 26, 81.6, b, { mk: 'hrPlank', ax: 'z' }); load(70, 55, b + 6, 1);
    } else {
      const hole = { x0: 23, z0: 37, x1: 28.6, z1: 47 }, h2 = { x0: 22, z0: 66, x1: 33, z1: zs - 3 }; for (const h of cutOut(cutOut([{ x0: 3, z0: 15, x1: 33, z1: zs }], hole), h2)) add(h.x0, h.z0, h.x1, h.z1);
      const c = { x0: 8.5, z0: 36, x1: 17.5, z1: 50 }; P.cores.push({ x0: mx(c.x0, c.x1)[0], x1: mx(c.x0, c.x1)[1], z0: c.z0, z1: c.z1, h: 13 }); for (const h of cutOut([{ x0: 3, z0: 27, x1: 23, z1: 60 }], c)) P.up.push(add(h.x0, h.z0, h.x1, h.z1, FH)); cols(3, 27, 23, 60, 0, FH - TH - 0.4, 2, 5); stair('z', 60 + 8.4, 60, 12, 0, FH); hoist(23.3, 40, 1, 0, [[23, 42, 0, 'z'], [23, 42, FH, 'z']]);
      add(71, 15, 85, zs); const a = 52 + r.int(0, 3); way(55, a, 71, a + 4.5); load(55, 71, 27 + r.int(0, 4), 1); load(71, 55, 71 + r.int(-1, 2), 1);
    }
    // (the frame of the next storey over the two sides of the middle floor)
    for (const x of [34.1, 53.9]) for (let z = 21; z < zs - 4; z += 12) if (!P.open.some((o) => o.y < 1 && Math.abs(o.x - x) < 2.2 && Math.abs(o.z - z) < o.r + 0.8) && !P.ways.some((f) => z > f.z0 - 0.8 && z < f.z1 + 0.8 && Math.abs((f.x0 + f.x1) / 2 - x) < (f.x1 - f.x0) / 2 + 2)) P.cols.push({ x, z, y0: 0, y1: 9, frame: true });
    return P;
  }
  // the floor at (x, z): the highest there no higher than y; null, the open well. whole: none of it is missing within m of it
  const floorAt = (fl, x, z, y) => { let h = null; for (const f of fl) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 && f.y <= (y === undefined ? 99 : y) + 0.05 && (h === null || f.y > h)) h = f.y; return h; };
  const firm = (fl, x, z, y, m) => [[m, 0], [-m, 0], [0, m], [0, -m]].every(([a, b]) => { const h = floorAt(fl, x + a, z + b, y); return h !== null && Math.abs(h - y) < 0.3; });

  function genHigh(area, seed, extraChests, gateN, kind) {
    hooks();
    const rng = new G.RNG(seed), layout = F.pickLayout(rng, 'highrise', HR.LAYOUTS), W = 88, D = 98 + rng.int(0, 3), gxs = LG.gateXs(W, gateN || 1), cx = W / 2;
    const w = new G.World(W, D, 'highrise'); mats(w); const K = kit(w);
    w._fmask = new Uint8Array(W * D).fill(1); w._floorDone = {}; w.platTops = []; w._dressed = true; w.layout = layout; w.navLayers = 2; w.noRim = true; w.killY = KILL; w.movers = []; w.hrRigs = true;
    const occ = H.Occ(W, D); FB.reserve(occ, W, D, gateN);
    const P = plan(rng, layout, W, D); w.hrPlan = P; P.gxs = gxs;
    // (green mats: from the way in up the middle, along before the gates, to each of them)
    P.mats = [{ x0: cx - 1.1, z0: 13.2, x1: cx + 1.1, z1: D - 6, y: 0 }, { x0: Math.min(cx, ...gxs) - 1.1, z0: 11, x1: Math.max(cx, ...gxs) + 1.1, z1: 13.2, y: 0 }, ...gxs.map((g) => ({ x0: g - 1.1, z0: 0, x1: g + 1.1, z1: 11, y: 0 }))];
    for (const e of P.mats) K.emit((e.x0 + e.x1) / 2, 2.4, (e.z0 + e.z1) / 2, WARM, 0.2, 9);
    bounds(w, rng, W, D, gxs, { gates: gateN, lo: -24 });
    const ed = floors(w, P.fl, { mats: P.mats }); bodies(w, P.fl);
    for (const q of P.stairs) stairs(w, q.ax, q.u0, q.u1, q.c, q.hw, q.y0, q.y1);
    for (const q of P.cols) steelCol(w, q.x, q.z, q.y0, q.y1, q.frame ? 0.2 : 0.17); frame(w, P); for (const c of P.cores) coreBox(w, c);
    rails(w, P, ed, D); screens(w, P, W, D);
    const sides = new Set(); P.loads.forEach((q) => { load(w, q.x0, q.x1, q.z, 0, q.period, q.t, q.jy); const X = q.side < 0 ? -9 : W + 9; crane(w, X, q.z, -q.side, 46, q.jy); sides.add(q.side); });
    for (const q of P.hoists) hoist(w, q.x, q.z, 0, FH, q.period, q.t, q.mx, q.mz);
    // (never the place you are put back on)
    w.unsafeGround = (x, z) => { const y = G.player ? G.player.pos.y : 0; for (const m of w.movers) { const c = m.col; if (x > c.x0 - 0.4 && x < c.x1 + 0.4 && z > c.z0 - 0.4 && z < c.z1 + 0.4 && Math.abs(y - c.y1) < 0.4 && floorAt(P.fl, x, z, y) === null) return true; } return false; };
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const h = floorAt(P.fl, x + 0.5, z + 0.5); if (h !== 0 || !firm(P.fl, x + 0.5, z + 0.5, 0, 0.9)) occ.mark(x, z, x + 1, z + 1, 2); } for (const m of P.mats) occ.mark(m.x0, m.z0, m.x1, m.z1, 2);
    for (const q of P.stairs) { const a = Math.min(q.u0, q.u1) - 2.5, b = Math.max(q.u0, q.u1) + 2.5, v = q.hw + 0.5; if (q.ax === 'x') occ.mark(a, q.c - v, b, q.c + v, 2); else occ.mark(q.c - v, a, q.c + v, b, 2); } for (const f of P.ways) occ.mark(f.x0 - 1.5, f.z0 - 1.5, f.x1 + 1.5, f.z1 + 1.5, 2); for (const o of P.open) occ.mark(o.x - 2.2, o.z - 2.2, o.x + 2.2, o.z + 2.2, 2); for (const c of P.cols) if (c.y0 < 0.5) occ.mark(c.x - 0.6, c.z - 0.6, c.x + 0.6, c.z + 0.6, 2); for (const c of P.cores) occ.mark(c.x0 - 1, c.z0 - 1, c.x1 + 1, c.z1 + 1, 2);
    between(w, rng.fork('between'), occ, P, { W, D, layout, gxs });
    beyond(w, W, D); K.flush();
    w.fireRects = w.fireRects || [];
    if (G.Fields) G.Fields.place(w, rng, occ, W, D, area);
    if (G.Graves) G.Graves.scatter(w, rng, occ, W, D, 1);
    H.placeChests(w, rng, occ, LG.chestCount(rng, area, kind, extraChests), area);
    w.miniSlots = [-6, -2.4, 2.4].map((dx) => ({ x: cx + dx, y: 1.15, z: 9, face: 1 })); w.miniHeal = V(cx + 6, 0, 9);
    w.spawn = { x: cx, y: 0, z: D - 4.5, yaw: 0 };
    spawnOnGround(w, P.fl);
    return w;
  }
  // what the floors stand on: the finished storeys under them, glass from edge to edge, down into the cloud
  function bodies(w, fl) { const K = kit(w), e = 1.2; for (const f of fl) { if (f.y > 0.1 || f.way || f.mk) continue; const y = -0.95, x0 = f.x0 + e, x1 = f.x1 - e, z0 = Math.max(f.z0, 0) + (f.z0 < 0.1 ? 0 : e), z1 = f.z1 - (f.z1 > w.D - 0.1 ? 0 : e); if (x1 - x0 < 1 || z1 - z0 < 1) continue; const c = stop(w, x0, DEEP, z0, x1, y, z1, 'metal'); c.navIgnore = true; K.draw(() => K.box('hrGlass', x0, DEEP, z0, x1, y, z1, { c: [1, 1, 1], uv: 8, g: 0, st: 6, sk: 'tb' })); } for (const f of fl) if (f.way && !f.mk) { const X = f.x1 - f.x0 > f.z1 - f.z0; K.draw(() => { for (const s of [0.14, 0.86]) beamH(K, X ? 'x' : 'z', (X ? f.x0 : f.z0) - 1, (X ? f.x1 : f.z1) + 1, X ? lerp(f.z0, f.z1, s) : lerp(f.x0, f.x1, s), -TH, 0.7, 0.3, [0.9, 0.9, 0.9], 't'); }); } }
  // beams from column to column over the sides of the middle floor; nobody stands on them
  function frame(w, P) {
    const K = kit(w), top = (ax, a, b, v, y, h) => { const c = stopA(w, ax, a, b, v - 0.11, v + 0.11, y - h, y, 'metal'); c.navIgnore = true; if (ax === 'x') w.skyCap(a, y, v - 0.11, b, v + 0.11); else w.skyCap(v - 0.11, y, a, v + 0.11, b); K.draw(() => beamH(K, ax, a, b, v, y, h, 0.22, RED)); }, rows = {}; for (const c of P.cols) if (c.frame) (rows[c.x] = rows[c.x] || []).push(c);
    for (const x in rows) { const L = rows[x].sort((a, b) => a.z - b.z); for (let i = 0; i + 1 < L.length; i++) if (L[i + 1].z - L[i].z < 13) { top('z', L[i].z + 0.2, L[i + 1].z - 0.2, +x, 9, 0.42); if (hsh(+x, L[i].z, 21) < 0.45) top('z', L[i].z + 0.2, L[i + 1].z - 0.2, +x, 5.3, 0.36); } for (const c of L) { w.skyCap(c.x - 0.2, 9, c.z - 0.2, c.x + 0.2, c.z + 0.2); K.draw(() => { for (const s of [-1, 1]) K.box('hrSteel', c.x + s * 0.24 - 0.02, 8.5, c.z - 0.16, c.x + s * 0.24 + 0.02, 9.02, c.z + 0.16, { c: RED, uv: 2, g: 0 }); }); } }
    const A = rows['34.1'] || [], B = rows['53.9'] || []; A.forEach((a, i) => { const b = B.find((q) => q.z === a.z); if (b && (i % 2 === 0)) top('x', a.x + 0.2, b.x - 0.2, a.z, 9, 0.5); });
  }
  // the core: a shaft of concrete going up ahead of the floors, a door cast in two of its sides and boarded shut
  function coreBox(w, c) { const K = kit(w); stop(w, c.x0, -0.1, c.z0, c.x1, c.h, c.z1, 'stone'); w.skyCap(c.x0, c.h, c.z0, c.x1, c.z1); K.draw(() => { K.box('hrForm', c.x0, 0, c.z0, c.x1, c.h, c.z1, { c: [1, 1, 1], uv: 3.6, g: 0.35 }); for (const y of [4.6, 9.6]) for (const [ax, at, n, a, b] of [['z', c.x0, -1, c.z0, c.z1], ['z', c.x1, 1, c.z0, c.z1], ['x', c.z0, -1, c.x0, c.x1], ['x', c.z1, 1, c.x0, c.x1]]) along(K, 'hrForm', ax, a, b, Math.min(at, at + n * 0.04), Math.max(at, at + n * 0.04), y, y + 0.09, { c: [1.08, 1.08, 1.06], uv: 3.6, g: 0, st: 4 }); rods(K, c.x0 + 0.2, c.z0 + 0.2, c.x1 - 0.2, c.z1 - 0.2, c.h, 1.2, 0.6); for (const [x, n] of [[c.x0, -1], [c.x1, 1]]) for (const y of [0, FH]) { const z = (c.z0 + c.z1) / 2 + (y ? 3 : -3), q = [x, x + n * 0.05]; K.box('hrPly', Math.min(...q), y, z - 0.9, Math.max(...q), y + 2.3, z + 0.9, { c: [1, 1, 1], uv: 1.8, g: 0.2 }); for (const s of [-0.9, 0.9]) K.box('hrSteel', Math.min(x, x + n * 0.08), y, z + s - 0.05, Math.max(x, x + n * 0.08), y + 2.36, z + s + 0.05, { c: RED, uv: 2, g: 0 }); } }); }
  // rails along every edge over the well and most edges of an upper storey, open where one steps across
  function rails(w, P, ed, D) {
    P.rails = []; for (const e of ed) {
      if (e.f.way && !e.f.mk && e.lo === null) { P.rails.push([e, e.a, e.b]); } else { if (e.f.mk ? e.b - e.a < 3 : false) continue; if (e.ax === 'x' && (e.at < 0.1 || e.at > D - 0.1)) continue; if (e.lo !== null && e.y - e.lo < 1) continue;
        let segs = [[e.a, e.b]]; const hole = (a, b) => { segs = segs.flatMap(([p, q]) => (b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]].filter(([u, v]) => v - u > 0.5))); };
        for (const o of P.open) { if (o.ax !== e.ax || Math.abs(o.y - e.y) > 0.1) continue; const u = e.ax === 'x' ? o.x : o.z, v = e.ax === 'x' ? o.z : o.x; if (Math.abs(v - e.at) < 0.4) hole(u - o.r - 0.1, u + o.r + 0.1); }
        // (an upper storey: here and there nothing yet, one can drop to the floor below)
        if (e.lo !== null) for (let u = e.a + 4 + 5 * hsh(e.at, e.a, 22); u < e.b - 3; u += 11) hole(u - 1.6, u + 1.6);
        for (const s of segs) P.rails.push([e, ...s]); }
    }
    for (const [e, a, b] of P.rails) rail(w, e.ax, e.at, e.n, a, b, e.y);
  }
  // scaffold with sheets along parts of the outer edges, a wall to what is shot; between them the city is seen
  function screens(w, P, W, D) {
    const K = kit(w); P.screens = []; for (const [e, a, b] of P.rails) { if (e.f.way || e.ax !== 'z' || (e.at > 4 && e.at < W - 4) || e.y > 0.1) continue; for (let u = a; u < b - 5; u += 10.8) { const v = Math.min(b, u + 10.8); if (v - u < 5 || hsh(u, e.at, 23) > 0.5) continue; const h = 7.4; stopA(w, 'z', u, v, Math.min(e.at, e.at + e.n * 0.3), Math.max(e.at, e.at + e.n * 0.3), -0.3, h, 'metal').navIgnore = true; w.skyCap(Math.min(e.at, e.at + e.n * 0.3), h, u, Math.max(e.at, e.at + e.n * 0.3), v); P.screens.push([e.at, u, v]); const t = TINTS[Math.floor(hsh(Math.round(u / 11), e.at, 51) * 4)]; K.draw(() => { scaff(K, 'z', e.at, -e.n, u, v, 0, h, t, [1.15, 3.3, 5.4]); scaff(K, 'z', e.at + e.n * 0.3, e.n, u, v, 0, h, t, [0.1, 2, 3.9, 5.7]); }); } }
  }
  // foes come in on firm ground, a step from its edge, clear of what stands on it
  function spawnOnGround(ww, fl) {
    const R = 0.5, ok = (w, x, y, z) => w.boxFree(x - R, y + 0.5, z - R, x + R, y + 1.9, z + R) && Math.abs(w.floorBelow(x, y + 0.5, z) - y) < 0.2 && (!fl || firm(fl, x, z, y, 1.1)), base = ww.randomOpenCell;
    ww.randomOpenCell = function (rng, filter) { return base.call(this, rng, (x, z, i) => (!filter || filter(x, z, i)) && this.nf[i] > -2 && ok(this, x, this.nf[i], z)); };
    ww.spawnClear = (x, y, z) => ok(ww, x, y, z);
  }
  // ---- what stands between: steel, rods, boards, huts, walls half built; what breaks; lamps
  function between(w, rng, occ, P, o) {
    const { W, D, gxs } = o, PR = G.Props, K = kit(w), cx = W / 2, put = (P.put = []), sd = (x, z) => Math.round(x * 13 + z * 29);
    const keep = []; for (const m of P.mats) keep.push([m.x0 - 0.5, m.z0 - 0.3, m.x1 + 0.5, m.z1 + 0.3, 0]); keep.push([cx - 7, D - 11, cx + 7, D, 0], [cx - 8, 6.5, cx + 8, 11, 0]); for (const g of gxs) keep.push([g - 5, 0, g + 5, 9, 0]);
    for (const q of P.stairs) for (const [u, y] of [[q.u0, q.y0], [q.u1, q.y1]]) { const s = Math.sign(q.u1 - q.u0) * (u === q.u1 ? 1 : -1), a = Math.min(u - s, u + s * 3), b = Math.max(u - s, u + s * 3); keep.push(q.ax === 'x' ? [a, q.c - 2.4, b, q.c + 2.4, y] : [q.c - 2.4, a, q.c + 2.4, b, y]); } for (const q of P.stairs) { const a = Math.min(q.u0, q.u1), b = Math.max(q.u0, q.u1); keep.push(q.ax === 'x' ? [a, q.c - 2.2, b, q.c + 2.2, q.y0] : [q.c - 2.2, a, q.c + 2.2, b, q.y0]); }
    for (const f of P.ways) keep.push([f.x0 - 2.5, f.z0 - 2.5, f.x1 + 2.5, f.z1 + 2.5, 0]); for (const c of P.open) keep.push([c.x - 2.8, c.z - 2.8, c.x + 2.8, c.z + 2.8, c.y]); for (const c of P.cols) keep.push([c.x - 0.5, c.z - 0.5, c.x + 0.5, c.z + 0.5, c.y0]); for (const c of P.cores) for (const y of [0, FH]) keep.push([c.x0 - 1, c.z0 - 1, c.x1 + 1, c.z1 + 1, y]);
    // (is the place free: floor under all of it at y, e m from its edges, g m from what stands there)
    const free = (x0, z0, x1, z1, y, g, e) => { for (const k of keep) if (Math.abs(k[4] - y) < 0.3 && x0 < k[2] && x1 > k[0] && z0 < k[3] && z1 > k[1]) return false; for (const k of put) if (Math.abs(k[4] - y) < 0.3 && x0 - g < k[2] && x1 + g > k[0] && z0 - g < k[3] && z1 + g > k[1]) return false; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const h = floorAt(P.fl, lerp(x0 - e, x1 + e, i / 4), lerp(z0 - e, z1 + e, j / 4), y); if (h === null || Math.abs(h - y) > 0.02) return false; } return y > 0.1 || floorAt(P.fl, x0, z0) < 0.1 || floorAt(P.fl, x0, z0) > 4; };
    const seen = (x, z, R) => z > 24 && gxs.some((g) => { const t = (D - 5 - z) / (D - 6); return Math.abs(x - lerp(cx, g, t)) < R + 1.5; });
    const KINDS = {
      beams: [3.1, 0.75, 1.6, (x, y, z, ax, q) => beams(w, x, z, y, ax, 6.2, 4, q < 0.5 ? 2 : 3)], rebar: [3.1, 0.65, 1.3, (x, y, z, ax) => rebar(w, x, z, y, ax, 6)], ply: [0.95, 0.5, 1.2, (x, y, z, ax, q) => ply(w, x, z, y, ax, 0.9 + 0.09 * Math.round(q * 6))], pipes: [2.5, 0.58, 1.4, (x, y, z, ax) => pipes(w, x, z, y, ax, 5)], genset: [1.4, 0.65, 1.5, (x, y, z, ax, q) => genset(w, x, z, y, ax, Math.round(q * 9))],
      cabin: [2.75, 1.3, 1.7, (x, y, z, ax, q) => cabin(w, x, z, y, ax, q < 0.5 ? 1 : -1, q < 0.3 ? [0.9, 0.28, 0.08] : q < 0.6 ? GRN : BLU), true], bucket: [0.75, 0.75, 1.4, (x, y, z) => bucket(w, x, z, y)], sacks: [0.62, 0.62, 1.1, (x, y, z, ax, q) => sacks(w, x, z, y, Math.round(q * 9))], wall: [2.3, 0.35, 1.6, (x, y, z, ax, q) => formWall(w, x, z, y, ax, 4.6, 2.1 + 0.3 * q, q < 0.5 ? 1 : -1), true], low: [2.0, 0.35, 1.5, (x, y, z, ax, q) => formWall(w, x, z, y, ax, 4, 1.15, q < 0.5 ? 1 : -1)],
    };
    const on = (f, kind, n, most) => { const k = KINDS[kind]; let c = 0; for (let t = 0; t < n && c < most; t++) { const X = rng.chance(0.5), hx = X ? k[0] : k[1], hz = X ? k[1] : k[0], x = Math.round(rng.range(f.x0 + hx + 0.8, f.x1 - hx - 0.8) * 2) / 2, z = Math.round(rng.range(f.z0 + hz + 0.8, f.z1 - hz - 0.8) * 2) / 2, q = rng.next(); if (f.x1 - f.x0 < 2 * hx + 2 || f.z1 - f.z0 < 2 * hz + 2) continue; if (f.y < 0.1 && k[4] && (seen(x, z, hx) || [[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([a, b]) => floorAt(P.fl, x + a * (hx + 1), z + b * (hz + 1)) > 0.1))) continue; if (!free(x - hx, z - hz, x + hx, z + hz, f.y, k[2], 1.0)) continue; put.push([x - hx, z - hz, x + hx, z + hz, f.y, kind]); if (f.y < 0.1) occ.mark(x - hx - 0.3, z - hz - 0.3, x + hx + 0.3, z + hz + 0.3); k[3](x, f.y, z, X ? 'x' : 'z', q); c++; } return c; };
    const big = P.fl.filter((f) => !f.way && !f.mk), mid = big[2], rest = big.filter((f, i) => i !== 2);
    for (const [k, n] of [['cabin', 1], ['wall', 2], ['beams', 3], ['pipes', 2], ['genset', 2], ['rebar', 2], ['low', 2], ['bucket', 1], ['ply', 4], ['sacks', 4]]) on(mid, k, 90, n);
    rest.forEach((f, i) => { const a = (f.x1 - f.x0) * (f.z1 - f.z0) * (i === 0 ? 0.6 : 1); if (a < 60) return; const L = i === 0 ? ['beams', 'pipes', 'sacks', 'ply', 'rebar', 'genset'] : f.y > 1 ? ['low', 'ply', 'genset', 'sacks', 'beams', 'rebar', 'ply'] : ['cabin', 'beams', 'wall', 'pipes', 'low', 'sacks', 'genset', 'rebar', 'bucket', 'ply', 'beams', 'wall']; const n = Math.max(1, Math.min(L.length, Math.round(a / 32))); for (let k = 0; k < n; k++) on(f, L[(k + i) % L.length], 50, 1); });
    for (const f of P.up) { const h = f; w.platTops.push({ x0: h.x0 + 1.2, z0: h.z0 + 1.2, x1: h.x1 - 1.2, z1: h.z1 - 1.2, y: h.y, cx: (h.x0 + h.x1) / 2, cz: (h.z0 + h.z1) / 2 }); } w.platTops = w.platTops.filter((q) => q.x1 - q.x0 > 2 && q.z1 - q.z0 > 2).map((q) => { for (let t = 0; t < 60; t++) { const x = rng.range(q.x0, q.x1), z = rng.range(q.z0, q.z1); if (free(x - 0.9, z - 0.9, x + 0.9, z + 0.9, q.y, 0.5, 0.3)) { put.push([x - 0.9, z - 0.9, x + 0.9, z + 0.9, q.y, 'chest']); return Object.assign(q, { cx: x, cz: z, x0: x - 0.8, x1: x + 0.8, z0: z - 0.8, z1: z + 0.8 }); } } return null; }).filter(Boolean);
    // what breaks, by the stacks and alone
    let n = 0, nx = 0; for (let t = 0; t < 420 && n < 26; t++) { const f = rng.pick(big), x = rng.range(f.x0 + 1.5, f.x1 - 1.5), z = rng.range(f.z0 + 1.5, f.z1 - 1.5); if (!free(x - 0.5, z - 0.5, x + 0.5, z + 0.5, f.y, 0.25, 0.5)) continue; const k = rng.next(); put.push([x - 0.5, z - 0.5, x + 0.5, z + 0.5, f.y, 'small']); if (f.y < 0.1) occ.mark(x - 0.5, z - 0.5, x + 0.5, z + 0.5); if (k < 0.55) PR.crate(w, x, z, f.y, rng); else if (k < 0.78 && nx < 5) { PR.barrel(w, x, z, f.y, rng, rng.chance(0.6)); nx++; } else PR.urn(w, x, z, f.y, rng); n++; }
    // light: where one comes in, before the gates, in the corners of the floors; lamps on cables under an upper storey
    for (const s of [-1, 1]) flood(w, cx + s * 8.2, D - 9, 0, -s * 0.8, -0.6, { k: 1.1, keep: s === P.side }); for (let i = 0; i + 1 < gxs.length; i++) flood(w, (gxs[i] + gxs[i + 1]) / 2, 3.4, 0, 0, 1, { h: 3, keep: true }); if (gxs.length === 1) for (const s of [-1, 1]) flood(w, gxs[0] + s * 8.5, 3.2, 0, -s * 0.5, 0.85, { h: 3, keep: true });
    for (const f of [...rest.slice(2), mid, mid]) { if ((f.x1 - f.x0) * (f.z1 - f.z0) < 90 || f.solid && f.y < 3) continue; for (let t = 0; t < 40; t++) { const x = rng.chance(0.5) ? f.x0 + 1.6 : f.x1 - 1.6, z = rng.range(f.z0 + 2, f.z1 - 2), s = x > (f.x0 + f.x1) / 2 ? -1 : 1; if (!free(x - 0.55, z - 0.55, x + 0.55, z + 0.55, f.y, 0.5, 0.6)) continue; put.push([x - 0.55, z - 0.55, x + 0.55, z + 0.55, f.y, 'flood']); if (f.y < 0.1) occ.mark(x - 0.6, z - 0.6, x + 0.6, z + 0.6); flood(w, x, z, f.y, s, 0, {}); break; } }
    for (const f of P.up) if (!f.solid && f.z1 - f.z0 > 8) for (const x of [f.x0 + 2.5, f.x1 - 2.5]) lampLine(w, [x, FH - 0.8, f.z0 + 0.6], [x, FH - 0.8, f.z1 - 0.6], Math.max(3, Math.round((f.z1 - f.z0) / 3.4)), 0.25, 4);
    // small things nobody is stopped by: cones along the edges, bits of timber and rod, lamps beside the mats
    K.draw(() => { for (const [e, a, b] of P.rails) if (!e.f.way && hsh(a, e.at, 24) < 0.4) { const u = lerp(a, b, 0.5), v = e.at - e.n * 0.8; cone(K, e.ax === 'x' ? u : v, e.ax === 'x' ? v : u, e.y); } for (let i = 0; i < 400; i++) { const f = big[i % big.length], x = lerp(f.x0 + 0.5, f.x1 - 0.5, hsh(i, 5, 81)), z = lerp(f.z0 + 0.5, f.z1 - 0.5, hsh(7, i, 82)), q = hsh(i, 9, 83); if (floorAt(P.fl, x, z, f.y) !== f.y || P.mats.some((m) => f.y < 0.1 && inR(m, x, z))) continue; const m = MM(x, f.y, z, 0, i * 1.3, 0); if (q < 0.4) K.box('hrPly', -0.2 - 0.3 * q, 0, -0.045, 0.2 + 0.3 * q, 0.04, 0.045, { c: [0.8, 0.74, 0.66], uv: 1.8, g: 0, st: 3 }, m); else if (q < 0.65) K.box('hrRebar', -0.45, 0, -0.012, 0.45, 0.024, 0.012, { c: [0.36, 0.18, 0.1], g: 0, uv: 1, st: 3 }, m); else K.box('hrForm', -0.07, 0, -0.06, 0.07 + 0.06 * q, 0.06 * q, 0.06, { c: [0.9, 0.9, 0.9], uv: 3.6, g: 0, st: 3 }, m); }
      for (let i = 0; i < 26; i++) { const f = big[i % big.length], x = lerp(f.x0 + 1.5, f.x1 - 1.5, hsh(i, 11, 84)), z = lerp(f.z0 + 1.5, f.z1 - 1.5, hsh(13, i, 85)), q = 0.5 + 0.7 * hsh(i, 15, 86), a = i * 1.7, t = TINTS[i % 4]; if (!free(x - q, z - q, x + q, z + q, f.y, 0, 0.1)) continue; rag(K, x, f.y, z, q, a, t, i); }
      for (let z = 17; z < D - 8; z += 6) for (const s of [-1, 1]) { const x = cx + s * 1.3; K.box('hrPaint', x - 0.07, 0, z - 0.07, x + 0.07, 0.05, z + 0.07, { c: DRK, uv: 1, g: 0 }); K.box('hrGlow', x - 0.05, 0.05, z - 0.05, x + 0.05, 0.09, z + 0.05, { c: hsh(x, z, 98) < 0.55 ? [0.5, 2.2, 1.1] : [0.08, 0.10, 0.09], raw: true, g: 0 }); } }); void sd;
  }

  // ================================================================ in place of what the other fields have (props.js), for the time a place of this
  // field is made: a barrel is a steel drum (it bursts: a red one), an urn two pails one in the other; a crate is plywood as it is
  const PR0 = {}, ID = new THREE.Matrix4(), one = (w, x, y, z, ry, fn) => { const B = new G.Batch(); fn(B, ID); const g = new THREE.Group(); for (const m of B.build(w.mats, g, true, null)) m.receiveShadow = true; g.position.set(x, y, z); g.rotation.y = ry || 0; return g; };
  const lathe = (k, pts, n) => gk('l:' + k, () => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), n));
  const own = (d, w0, n0, draw) => { w0.deferred.splice(n0); hookBreak(); d.hrThing = true; w0.deferred.push((grp) => { const g = draw(); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); grp.add(g); d.mesh = g; }); return d; };
  function hrBarrel(w0, x, z, y, rng, explosive) {
    const n0 = w0.deferred.length, d = PR0.barrel(w0, x, z, y, null, explosive), k = hsh(x, z, 81), R = (d.col.x1 - d.col.x0) / 2 * 0.98, h = 0.98; d.shards = 'hrPaint'; d.surf = d.col.surf = 'metal'; d.col.y1 = (y || 0) + h; const c = explosive ? [0.84, 0.10, 0.06] : [[0.16, 0.36, 0.62], [0.52, 0.55, 0.56], [0.90, 0.60, 0.08]][Math.floor(k * 3)];
    return own(d, w0, n0, () => one(w0, x, y || 0, z, k * 6, (B, m) => { B.geo('hrPaint', lathe('drum' + R.toFixed(2), [[0, 0.03], [R * 0.94, 0.03], [R * 0.97, 0], [R, 0.02], [R * 0.97, 0.05], [R * 0.97, 0.30], [R, 0.32], [R, 0.34], [R * 0.97, 0.36], [R * 0.97, 0.62], [R, 0.64], [R, 0.66], [R * 0.97, 0.68], [R * 0.97, h - 0.05], [R, h - 0.02], [R * 0.97, h], [R * 0.94, h - 0.03], [0, h - 0.03]], 22), m, { tint: c }); for (const [a, r] of [[0.5, 0.045], [3.4, 0.028]]) T0.tube(B, m, 'hrGalv', [Math.cos(a) * R * 0.66, h - 0.03, Math.sin(a) * R * 0.66], [Math.cos(a) * R * 0.66, h - 0.008, Math.sin(a) * R * 0.66], r, [0.8, 0.8, 0.8], 10); if (explosive) B.geo('hrPaint', lathe('drumB' + R.toFixed(2), [[R * 0.975, 0.42], [R * 0.985, 0.425], [R * 0.985, 0.555], [R * 0.975, 0.56]], 22), m, { tint: [1.05, 0.86, 0.1] }); }));
  }
  function hrUrn(w0, x, z, y, rng) {
    const n0 = w0.deferred.length, d = PR0.urn(w0, x, z, y, rng), k = hsh(x, z, 82), R = (d.col.x1 - d.col.x0) / 2 * 0.96, h = 0.52; d.shards = 'hrPaint'; d.col.y1 = (y || 0) + h; const c = [[0.92, 0.92, 0.9], [0.16, 0.34, 0.6], [0.95, 0.5, 0.08]][Math.floor(k * 3)];
    return own(d, w0, n0, () => one(w0, x, y || 0, z, k * 6, (B, m) => { B.geo('hrPaint', lathe('pail' + R.toFixed(2), [[0, 0], [R * 0.78, 0], [R * 0.93, 0.36], [R, 0.37], [R, 0.41], [R * 0.94, 0.42], [R * 0.97, 0.48], [R, 0.485], [R, h], [R * 0.93, h], [R * 0.90, 0.44]], 18), m, { tint: c }); B.geo('hrForm', lathe('pailF' + R.toFixed(2), [[0, 0.45], [R * 0.92, 0.45]], 18), m, { tint: [0.72, 0.72, 0.7] }); }));
  }
  const hookBreak = () => {
    const C = G.combat; if (!C || !C.breakDestructible || C.breakDestructible._hr) return; const b0 = C.breakDestructible;
    const fn = function (d) { if (!d || !d.hrThing || !d.alive || !G.world) return b0.apply(this, arguments); const M = G.world.mats, has = Object.prototype.hasOwnProperty.call(M, 'wood'), wd = M.wood; M.wood = M[d.shards] || wd; try { b0.apply(this, arguments); } finally { if (has) M.wood = wd; else delete M.wood; } };
    for (const k in b0) fn[k] = b0[k]; fn._hr = true; C.breakDestructible = fn;
  };
  const SWAP = { torch: noop, brazier: noop, candles: noop, chandelier: noop, chain: noop, banner: noop, web: noop, vines: noop, bones: noop, skull: noop, rug: noop, rubble: noop, barrel: hrBarrel, urn: hrUrn };
  let busy = false;
  const within = (fn) => { if (busy) return fn(); const PR = G.Props, was = {}; for (const k in SWAP) { was[k] = PR[k]; PR[k] = SWAP[k]; } PR0.barrel = was.barrel; PR0.urn = was.urn; busy = true; try { return fn(); } finally { busy = false; for (const k in was) PR[k] = was[k]; } };
  // what climbs out of the ground (graves.js): here out of a place where the slab has broken in. The same rules
  const hookGraves = () => {
    const Gr = G.Graves; if (!Gr || !Gr.build || Gr.build._hr) return; const b0 = Gr.build;
    const fn = function (w) {
      const r = b0.apply(this, arguments); if (!w || w.biome !== 'highrise') return r;
      for (const o of Gr.list || []) {
        for (const m of o.g.children) if (m !== o.ring && m !== o.glow) m.visible = false; if (Gr.bare) Gr.bare(o);
        const hg = one(w, 0, 0, 0, 0, (B, m) => { quad(B._grp('hrBlack'), [[-0.66, 0.012, 0.66], [0.66, 0.012, 0.66], [0.66, 0.012, -0.66], [-0.66, 0.012, -0.66]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], [0.15, 0.15, 0.15]); for (let i = 0; i < 14; i++) { const a = i * 0.4488 + (hsh(i, o.x, 90) - 0.5) * 0.3, rr = 0.66 + hsh(i, o.z, 91) * 0.18, q = m.clone().multiply(MM(Math.cos(a) * rr, 0.04 + hsh(i, o.x, 92) * 0.06, Math.sin(a) * rr, 0.2 + hsh(i, o.z, 93) * 0.5, -a + PI / 2, (hsh(i, 3, 94) - 0.5) * 0.4)), s = 0.12 + hsh(i, 5, 95) * 0.12; T0.bxm(B, q, 'hrForm', -s, -0.06, -s * 0.8, s, 0.03, s * 0.8, { uv: 3.6, tint: [0.95, 0.95, 0.95], g: 0 }); if (i % 3 === 0) T0.tube(B, m, 'hrRebar', [Math.cos(a) * 0.95, 0.05, Math.sin(a) * 0.95], [Math.cos(a + 0.2) * 0.3, 0.12 + 0.1 * hsh(i, 7, 96), Math.sin(a + 0.2) * 0.3], 0.014, [0.36, 0.18, 0.1], 5); } });
        hg.scale.setScalar(1 / 1.3); hg.position.set(0, 0, 0.15); o.g.add(hg); o.glow.visible = false; o.ring.position.z = 0.15; o.say = '🕳️ 床の穴で何かがうごめいている… 範囲にとどまると敵が湧く';
      }
      return r;
    };
    for (const k in b0) fn[k] = b0[k]; fn._hr = true; Gr.build = fn;
  };
  // the shrine set up in some areas (shrine.js) keeps its roof off the green mats and, where there is room for that, out of the lines from the
  // way in to the gates
  const hookShrine = () => {
    const SH = G.Shrine; if (!SH || !SH.findSpot || SH.findSpot._hr) return; const f0 = SH.findSpot;
    const fn = function (w) {
      const P = w && w.hrPlan; if (!P) return f0.apply(this, arguments); const was = w.iceTiles, m = P.mats.map((q) => ({ x0: q.x0 - 0.6, x1: q.x1 + 0.6, z0: q.z0 - 0.6, z1: q.z1 + 0.6 })), L = []; for (const g of P.gxs) for (let t = 0; t < 1; t += 0.03) { const x = lerp(w.W / 2, g, t), z = lerp(w.D - 5, 1, t); L.push({ x0: x - 1, x1: x + 1, z0: z - 1.5, z1: z + 1.5 }); }
      try { w.iceTiles = m.concat(L); const r = f0.apply(this, arguments); if (r) return r; w.iceTiles = m; return f0.apply(this, arguments); } finally { if (was === undefined) delete w.iceTiles; else w.iceTiles = was; }
    };
    fn._hr = true; SH.findSpot = fn;
  };
  F.gen.highrise = (...a) => within(() => genHigh(...a));

  // ================================================================ the other places of a run through this field
  const flatGround = (w, W, D, mt) => floors(w, [{ x0: 0, z0: 0, x1: W, z1: D, y: 0, solid: true, lo: -14 }], { mats: mt });
  // ---- the merchant's place and the rooms (LG.shop, LG.room: what stands in them is theirs): a bay of the floor with the scaffold round it
  function roomShell(w0, rng, RW0, RD, o) {
    const gxs = LG.gateXs(RW0, o.gates || 1), K = kit(w0); mats(w0); w0._dressed = true;
    bounds(w0, rng, RW0, RD, gxs, { gates: o.gates, side: true }); flatGround(w0, RW0, RD);
    ply(w0, 1.3, RD * 0.36, 0, 'z', 1.26); pipes(w0, RW0 - 1.3, RD * 0.66, 0, 'z', 3.6); sacks(w0, 1.3, RD * 0.80, 0, 2); genset(w0, RW0 - 1.3, RD * 0.24, 0, 'z', 1);
    for (const [x, z, s] of [[1.5, RD * 0.58, 1], [RW0 - 1.5, RD * 0.44, -1]]) flood(w0, x, z, 0, s, 0, { h: 2.8, keep: s > 0 });
    lampLine(w0, [0.3, 7.2, RD * 0.45], [RW0 - 0.3, 7.4, RD * 0.40], 8, 0.7); lampLine(w0, [RW0 - 0.3, 7.0, RD * 0.72], [0.3, 7.3, RD * 0.66], 8, 0.7);
    beyond(w0, RW0, RD, { sea: false }); K.draw(() => { for (const [x, z] of [[2.6, RD * 0.5], [RW0 - 2.4, RD * 0.8], [3.0, RD * 0.16]]) cone(K, x, z, 0); }); K.flush();
    for (const [x, z] of [[0.28, 0.4], [0.72, 0.4], [0.5, 0.7]]) w0.addLight(RW0 * x, 5.2, RD * z, { flame: 0, emit: false, steady: true, intensity: 5, range: 15, color: '#ffe2c0', prio: 1.2 });
  }

  // ---- the way to the guardian: a passage 11 m wide between scaffolds, a bay for the merchant half way; at its end a wall across it, a door
  // of ribbed sheet slides aside. The guardian's place: a whole floor of the tower with nothing in its middle, eight columns about it
  const GATE = 3.2, RHW = 5.5;
  F.SHELL.highrise = Object.assign({}, F.SHELL.hall, {
    outdoor: true, wallH: HB, shafts: false, perim: () => ({}),
    ring(w0, rng, RW0, AD) { const g = w0.exits.map((e) => e.x); hoard(w0, 'N', RW0, w0.D, 0, RW0, { doors: g }); for (const v of g) bay(w0, v, 0, 1, HB, 2.5); for (const s of ['W', 'E']) hoard(w0, s, RW0, w0.D, 0, AD, { sd: s === 'W' ? 3 : 5 }); },
    road(w0, rng, RW0, AD, RD) {
      const cx = RW0 / 2, gz0 = AD, gz1 = AD + 3, nz = gz1 + Math.round((RD - gz1) * 0.5), K = kit(w0), xw = cx - RHW, xe = cx + RHW, xb = xw - 6, hd = (s, a, b, o) => hoard(w0, s, RW0, w0.D, a, b, o);
      hd('E', gz1, RD, { at: xe, back: RW0, sd: 1 }); hd('W', gz1, nz - 5, { at: xw, back: 0, sd: 2 }); hd('W', nz + 5, RD, { at: xw, back: 0, sd: 4 }); hd('W', nz - 5, nz + 5, { at: xb, back: 0, kind: 'sheet' });
      hd('N', xb - 0.2, xw, { at: nz - 5, back: nz - 8, kind: 'form' }); hd('S', xb - 0.2, xw, { at: nz + 5, back: nz + 8, kind: 'form' });
      bay(w0, cx, RD, -1, HB, 4.6); for (const s of [-1, 1]) hd('S', s < 0 ? xw - 1 : cx + BAY_W, s < 0 ? cx - BAY_W : xe + 1, { at: RD, back: RD + 3, kind: 'form' }); for (const [a, b] of [[0, xw], [xe, RW0]]) { stop(w0, a, 0, RD - 0.01, b, HB, RD + 3); w0.skyCap(a, HB, RD - 0.01, b, RD + 3); } const ov = stop(w0, cx - 4.6, w0.arrCove ? 8.4 : 6, RD, cx + 4.6, HB, RD + 3); ov.navIgnore = true;
      K.emit(xw - 1.5, 4.2, nz, [1, 0.94, 0.84], 1.3, 8); w0.addLight(xw - 1.6, 4.0, nz, { flame: 0, emit: false, steady: true, intensity: 11, range: 12, color: '#ffdcae', prio: 1.2 });
      // the wall across, the door in it
      const dh = 4.2; for (const [a, b] of [[0, cx - GATE], [cx + GATE, RW0]]) stop(w0, a, 0, gz0, b, HB, gz1); stop(w0, cx - GATE, dh, gz0, cx + GATE, HB, gz1).navIgnore = true; w0.skyCap(0, HB, gz0, RW0, gz1);
      hd('S', 0, cx - BAY_W, { at: gz0, back: gz1 }); hd('S', cx + BAY_W, RW0, { at: gz0, back: gz1 });
      for (const z of [gz0 - 1.8, gz1 + 1.8]) for (const s of [-1, 1]) K.emit(cx + s * 3.6, 3, z, [1, 0.86, 0.6], 1.0, 4.5);
      K.draw(() => {
        for (const [z, n] of [[gz0, -1], [gz1, 1]]) { const q = n > 0 ? RHW : BAY_W, f = (a, b, y0, y1) => upright(K, 'hrForm', 'x', z, n, a, b, y0, y1, [1, 1, 1], 3.6, { g0: 0.35, gy: 0 }), Zb = (a, b) => [Math.min(z + n * a, z + n * b), Math.max(z + n * a, z + n * b)], zb = Zb(0, 0.24), zg = Zb(0.24, 0.3); f(cx - q, cx - GATE, 0, HB); f(cx + GATE, cx + q, 0, HB); f(cx - GATE, cx + GATE, dh, HB);
          for (const s of [-1, 1]) { const a = Math.min(cx + s * GATE, cx + s * (GATE + 0.5)), b = Math.max(cx + s * GATE, cx + s * (GATE + 0.5)); K.box('hrPaint', a, 0, zb[0], b, dh, zb[1], { c: YEL, uv: 2 }); K.box('hrGlow', a + 0.17, 0.8, zg[0], b - 0.17, 3.6, zg[1], { c: [2.5, 2.2, 1.7], raw: true, g: 0 }); } K.box('hrPaint', cx - GATE - 0.9, dh, zb[0], cx + GATE + 0.9, dh + 0.7, zb[1], { c: YEL, uv: 2, g: 0 }); }
        for (const s of [-1, 1]) K.face('hrForm', [cx + s * GATE, 0, s > 0 ? gz0 : gz1], [0, 0, s > 0 ? 3 : -3], [0, dh, 0], [-s, 0, 0], [0, 0, 0.83, 1.17], [0.95, 0.95, 0.95]); K.face('hrForm', [cx - GATE, dh, gz0], [2 * GATE, 0, 0], [0, 0, 3], [0, -1, 0], [0, 0, 1.78, 0.83], [0.7, 0.7, 0.7]);
      });
      sign(w0, 6, [cx, dh + 2.3, gz1 + 0.03], 1.2, [0, 0, 1], 1.3);
      const col = w0.addCollider(cx - GATE, 0, gz0 + 1.2, cx + GATE, dh, gz1 - 0.6, { surf: 'metal' }); col.vis = true; col.noFire = true;
      const door = { x: cx, gate: GATE, dh, z: (gz0 + gz1) / 2 + 0.3, col, k: 0, mesh: null, state: 'closed' }; col.follow = () => door.mesh; w0.slideDoor = door; w0.bossGate = { x: cx, z0: gz0, z1: gz1, w: GATE * 2, pc: null, slide: door };
      w0.deferred.push((grp) => { const g = new THREE.Group(), B = new G.Batch(), L = K.light(cx, 2, gz1 + 1), bx = (mk, ...q) => { const c = q.pop(); T0.bxm(B, I4, mk, ...q, { uv: mk === 'hrRib' ? 1.2 : 2, tint: tin(c, L), g: 0 }); }; bx('hrRib', -GATE, 0, -0.38, GATE, dh, 0.38, [0.2, 0.42, 0.72]); for (const s of [-1, 1]) { const q = [Math.min(s * 0.38, s * 0.48), Math.max(s * 0.38, s * 0.48)]; for (const y of [0, 1.9, dh - 0.24]) bx('hrPaint', -GATE, y, q[0], GATE, y + 0.24, q[1], DRK); for (const x of [-GATE, -0.1, GATE - 0.2]) bx('hrPaint', x, 0, q[0], x + 0.2, dh, q[1], DRK); } for (const m of B.build(w0.mats, g, true, null)) m.receiveShadow = true; g.position.set(cx, 0, door.z); grp.add(g); door.mesh = g; });
      // along the way: lamps by turns, stacks by the scaffolds, the middle always open
      const near = (z) => Math.abs(z - nz) < 7; let i = 0; for (let z = RD - 11; z > gz1 + 5; z -= 5.4, i++) { const s = i % 2 ? 1 : -1, k = hsh(z, i, 132), x = cx + s * (RHW - 0.9); if (near(z) && s < 0) continue; if (i % 2 === 0) flood(w0, x, z, 0, -s, 0, { h: 2.7, keep: i % 4 === 0 }); else if (k < 0.35) ply(w0, x, z, 0, 'z', 1.2); else if (k < 0.7) sacks(w0, x, z, 0, i); else ply(w0, x, z, 0, 'z', 0.93); }
      const bx = xb + 1.25; return { nz, side: -1, stands: [-3.2, -1.2, 0.8].map((dz) => [bx, nz + dz]), heal: [bx, nz + 3.6] };
    },
    dress(w0, rng, RW0, AD) {
      const K = kit(w0), cx = RW0 / 2, D = w0.D; for (let z = AD + 9, i = 0; z < D - 8; z += 9, i++) lampLine(w0, [cx - RHW, 7.5 + hsh(z, 1, 130), z], [cx + RHW, 7.5 + hsh(z, 2, 130), z + 2 * (hsh(z, 3, 130) - 0.5)], 5, 0.5);
      for (const q of [-1, 1]) crane(w0, q < 0 ? -12 : RW0 + 12, q < 0 ? 20 : 50, -q, 34, q < 0 ? 34 : 29); beyond(w0, RW0, D, { sea: false }); K.flush();
      for (const [x, z] of [[cx - 12, 22], [cx + 12, 22], [cx - 12, 50], [cx + 12, 50], [cx, 36]]) w0.addLight(x, 7, z, { flame: 0, emit: false, steady: true, intensity: 7, range: 24, color: '#ffe2c0', prio: 1.1 });
    },
    text: { sub: '— 頂上の階へ —', icon: '🏗️', obj: '工事中の階を進め' },
  });
  // from the middle of the place (38, 36): [dx, dz, half breadth, height]; nothing within 22 m of the middle
  HR.PILLARS = [[-22, -13, 0.75, 7.2], [22, -13, 0.75, 8.4], [-22, 13, 0.75, 8.0], [22, 13, 0.75, 6.6], [-9, -25, 0.75, 9.2], [9, -25, 0.75, 7.6], [-9, 25, 0.75, 6.8], [9, 25, 0.75, 8.8]];
  // the low cover along the sides: [kind, dx, dz, axis]
  HR.COVER = [['beams', -31, 0, 'z'], ['beams', 31, 2, 'z'], ['pipes', -30, -24, 'z'], ['genset', 30, -23, 'z'], ['rebar', -22, 29, 'x'], ['ply', 30, 21, 'z'], ['sacks', -31, 19, 'x'], ['low', 21, 30, 'x'], ['low', -20, -30, 'x'], ['sacks', 21, -30, 'x']];
  H.ARENA.highrise = function (w0, rng, RW0, AD, cx) {
    const cz = AD / 2 - 2, put = { beams: (x, z, ax) => beams(w0, x, z, 0, ax, 6.2, 4, 2), pipes: (x, z, ax) => pipes(w0, x, z, 0, ax, 5), genset: (x, z, ax) => genset(w0, x, z, 0, ax, 1), rebar: (x, z, ax) => rebar(w0, x, z, 0, ax, 6), ply: (x, z, ax) => ply(w0, x, z, 0, ax, 1.2), sacks: (x, z) => sacks(w0, x, z, 0, 3), low: (x, z, ax) => formWall(w0, x, z, 0, ax, 4, 1.15, z > cz ? -1 : 1) };
    for (const [dx, dz, r, h] of HR.PILLARS) { const x = cx + dx, z = cz + dz; rcCol(w0, x, z, 0, h, r, 1.1); w0.skyCap(x - r, h, z - r, x + r, z + r); w0.bossPillars.push(V(x, 0, z)); }
    for (const [k, dx, dz, ax] of HR.COVER) put[k](cx + dx, cz + dz, ax);
    for (const [x, z, a, b] of [[1.6, 10, 1, 0], [RW0 - 1.6, 10, -1, 0], [1.6, 48, 1, 0], [RW0 - 1.6, 48, -1, 0], [cx - 13, AD - 1.6, 0, -1], [cx + 13, AD - 1.6, 0, -1]]) flood(w0, x, z, 0, a, b, { h: 3.2, I: 10, R: 18, keep: (x < cx) === (z < 40) });
  };
  // (LG.boss in this field: the shared floor, walls, gates and dressing put aside for the time it is built)
  function bossHall(f0, self, args) {
    const fl = H.floors, pe = H.perimeter, ad = H.arenaDressing, st = LG.bossStyle;
    H.floors = (w0, W0) => { mats(w0); w0._dressed = true; w0._fmask.fill(1); const cx = W0 / 2; flatGround(w0, W0, w0.D, [{ x0: cx - 1.1, z0: 72, x1: cx + 1.1, z1: w0.D - 6, y: 0 }]); };
    const own1 = function (w0, rng, W0, D0, o) { H.perimeter = pe; try { gates(w0, rng, W0, D0, HB, { gates: o.gates, noExits: o.noExits }); } finally { H.perimeter = own1; } };
    H.perimeter = own1; H.arenaDressing = noop; LG.bossStyle = function () { return Object.assign({}, st.apply(this, arguments), { arena: 'highrise' }); };
    try { return f0.apply(self, args); } finally { H.floors = fl; H.perimeter = pe; H.arenaDressing = ad; LG.bossStyle = st; }
  }

  // ---------------------------------------------------------------- into the shared code (put in once, when the first place of this field is made:
  // what is wrapped is loaded after this file)
  let hooked = false;
  function hooks() {
    if (hooked) return; hooked = true; hookGraves(); hookBreak(); hookShrine();
    const A = G.Arrival; if (A && A.build) { const b0 = A.build; A.build = function (w0, ...r) { const v = b0.call(this, w0, ...r); if (w0 && w0.biome === 'highrise' && w0._hr) w0._hr.flush(); return v; }; }
  }
  for (const k of ['shop', 'room', 'boss']) { const f0 = LG[k]; if (!f0) continue; LG[k] = function (area, ...r) { if (!(G.Tex && G.Tex.biomeFor && G.Tex.biomeFor(area) === 'highrise') || r[1] === 'casino' || [].concat(r[1])[0] === 'sovereign') return f0.call(this, area, ...r);   // (the casino is a hall of its own, and so is the last king's: fieldgen.js finalArena)
    hooks(); const w0 = within(() => (k === 'boss' ? bossHall(f0, this, [area, ...r]) : f0.call(this, area, ...r))); if (w0 && w0._hr) w0._hr.flush(); return w0; }; }
  { const base = LG.shellFor; LG.shellFor = (w0) => (w0 && w0.biome === 'highrise' ? roomShell : base ? base(w0) : null); }
  // for what is built in this field elsewhere (the duel's cover, js/coop/cover.js; the guardian's), the same way and in the same light
  HR.T = { kit, stop, both, mats, beams, rebar, ply, pipes, genset, cabin, bucket, sacks, formWall, flood, lampLine, cone, rcCol, steelCol, rail, rods, lattice, beam, beamH, sign, floors, hsh, WT, floorAt, firm, YEL, RED, WHT, GRN, BLU, ORA, DRK };
})();
